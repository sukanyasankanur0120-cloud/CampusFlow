"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyCampusIdToken } from "@/modules/digital-id/lib/token";
import { actOnStepSchema, scanGateSchema, submitPermissionRequestSchema } from "./schemas";
import { signGatePassToken, verifyGatePassToken } from "./lib/token";

export async function submitPermissionRequestAction(input: {
  requestTypeId: string;
  reason: string;
  startsAt: string;
  endsAt: string;
}) {
  const ctx = await requireAuth();
  const parsed = submitPermissionRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid permission request." };
  }

  const start = new Date(parsed.data.startsAt);
  const end = new Date(parsed.data.endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { ok: false, error: "End date/time must be on or after start date/time." };
  }

  const admin = createAdminClient();
  const { data: chain } = await admin
    .from("request_chains")
    .select("step_order, approver_role")
    .eq("request_type_id", parsed.data.requestTypeId)
    .order("step_order", { ascending: true });

  const steps = chain && chain.length > 0 ? chain : [{ step_order: 1, approver_role: "admin" as const }];
  const requestCode = `CF-REQ-${Date.now().toString().slice(-6)}`;

  const { data: reqRow, error: reqErr } = await admin
    .from("requests")
    .insert({
      request_code: requestCode,
      request_type_id: parsed.data.requestTypeId,
      requester_id: ctx.userId,
      reason: parsed.data.reason,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      status: "pending",
      current_step_order: steps[0]!.step_order,
      is_seed: false,
    })
    .select("id")
    .single();

  if (reqErr || !reqRow) return { ok: false, error: reqErr?.message ?? "Failed to submit request." };

  await admin.from("request_steps").insert(
    steps.map((s) => ({
      request_id: reqRow.id,
      step_order: s.step_order,
      approver_role: s.approver_role,
      status: "pending" as const,
      is_seed: false,
    }))
  );

  // Notify first-step approvers
  const { data: approvers } = await admin
    .from("profiles")
    .select("id")
    .eq("role", steps[0]!.approver_role)
    .eq("is_active", true)
    .limit(20);

  if (approvers && approvers.length > 0) {
    await admin.from("notifications").insert(
      approvers.map((a) => ({
        user_id: a.id,
        type: "permission_step" as const,
        title: `New Permission Request (${requestCode})`,
        message: `${ctx.profile.full_name} submitted a request awaiting ${steps[0]!.approver_role} approval.`,
        link: "/gate-pass",
        is_seed: false,
      }))
    );
  }

  revalidatePath("/gate-pass");
  return { ok: true, requestCode };
}

export async function actOnPermissionStepAction(input: {
  requestId: string;
  decision: "approved" | "rejected";
  comment?: string;
}) {
  const ctx = await requireAuth();
  const parsed = actOnStepSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid decision." };
  }

  const admin = createAdminClient();
  const { data: reqRow } = await admin
    .from("requests")
    .select("id, request_code, request_type_id, requester_id, starts_at, ends_at, status, current_step_order")
    .eq("id", parsed.data.requestId)
    .maybeSingle();

  if (!reqRow || !["pending", "in_review"].includes(reqRow.status)) {
    return { ok: false, error: "Request is no longer awaiting approval." };
  }

  const { data: allSteps } = await admin
    .from("request_steps")
    .select("id, step_order, approver_role, status")
    .eq("request_id", reqRow.id)
    .order("step_order", { ascending: true });

  const currentStep = (allSteps ?? []).find((s) => s.step_order === reqRow.current_step_order);
  if (!currentStep) return { ok: false, error: "Approval step not found." };

  if (ctx.profile.role !== "admin" && ctx.profile.role !== currentStep.approver_role) {
    return {
      ok: false,
      error: `This step requires "${currentStep.approver_role}" approval.`,
    };
  }

  await admin
    .from("request_steps")
    .update({
      status: parsed.data.decision,
      actor_id: ctx.userId,
      comment: parsed.data.comment ?? null,
      acted_at: new Date().toISOString(),
    })
    .eq("id", currentStep.id);

  if (parsed.data.decision === "rejected") {
    await admin
      .from("requests")
      .update({ status: "rejected" })
      .eq("id", reqRow.id);

    await admin.from("notifications").insert({
      user_id: reqRow.requester_id,
      type: "permission_step",
      title: `Request Rejected (${reqRow.request_code})`,
      message: `Rejected at step ${currentStep.step_order} (${currentStep.approver_role}): ${parsed.data.comment || "No comment."}`,
      link: "/gate-pass",
      is_seed: false,
    });

    revalidatePath("/gate-pass");
    return { ok: true };
  }

  // Approved: check if another step follows
  const nextStep = (allSteps ?? []).find((s) => s.step_order > currentStep.step_order);
  if (nextStep) {
    await admin
      .from("requests")
      .update({ status: "in_review", current_step_order: nextStep.step_order })
      .eq("id", reqRow.id);

    await admin.from("notifications").insert({
      user_id: reqRow.requester_id,
      type: "permission_step",
      title: `Step Approved (${reqRow.request_code})`,
      message: `Approved by ${currentStep.approver_role}. Forwarded to ${nextStep.approver_role}.`,
      link: "/gate-pass",
      is_seed: false,
    });
  } else {
    // Final approval! Generate HMAC gate pass token if request type generates a gate pass
    const { data: rt } = await admin
      .from("request_types")
      .select("generates_gate_pass")
      .eq("id", reqRow.request_type_id)
      .maybeSingle();

    const gatePassToken = rt?.generates_gate_pass
      ? signGatePassToken({
          requestId: reqRow.id,
          userId: reqRow.requester_id,
          startsAtIso: reqRow.starts_at,
          endsAtIso: reqRow.ends_at,
        })
      : null;

    await admin
      .from("requests")
      .update({ status: "approved", gate_pass_token: gatePassToken })
      .eq("id", reqRow.id);

    await admin.from("notifications").insert({
      user_id: reqRow.requester_id,
      type: "permission_step",
      title: `Request Approved (${reqRow.request_code})`,
      message: gatePassToken
        ? "Your QR Gate Pass is ready! Show it at the campus gate during your approved window."
        : "Your permission request received final approval. You can now print the approved letter.",
      link: "/gate-pass",
      is_seed: false,
    });
  }

  revalidatePath("/gate-pass");
  return { ok: true };
}

export async function cancelPermissionRequestAction(requestId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: reqRow } = await admin
    .from("requests")
    .select("id, requester_id, status")
    .eq("id", requestId)
    .maybeSingle();

  if (!reqRow) return { ok: false, error: "Request not found." };
  if (reqRow.requester_id !== ctx.userId && ctx.profile.role !== "admin") {
    return { ok: false, error: "Forbidden." };
  }
  if (!["pending", "in_review"].includes(reqRow.status)) {
    return { ok: false, error: "Only pending requests can be cancelled." };
  }

  await admin.from("requests").update({ status: "cancelled" }).eq("id", reqRow.id);
  revalidatePath("/gate-pass");
  return { ok: true };
}

export async function scanGatePassOrIdAction(input: {
  qrPayload: string;
  direction: "exit" | "entry";
}) {
  const ctx = await requireAuth();
  if (!["security", "warden", "admin"].includes(ctx.profile.role)) {
    return { ok: false as const, error: "Only Security, Wardens, or Admins can log gate scans." };
  }

  const parsed = scanGateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid QR payload." };
  }

  const admin = createAdminClient();
  const payload = parsed.data.qrPayload.trim();
  let studentId: string;
  let requestId: string | null = null;
  let method: "gate_pass_qr" | "digital_id" = "gate_pass_qr";

  if (payload.startsWith("cfid1.")) {
    const idCheck = verifyCampusIdToken(payload);
    if (!idCheck.valid) return { ok: false as const, error: idCheck.reason };
    studentId = idCheck.payload.uid;
    method = "digital_id";
  } else {
    const passCheck = verifyGatePassToken(payload);
    if (!passCheck.valid) return { ok: false as const, error: passCheck.reason };
    studentId = passCheck.payload.uid;
    requestId = passCheck.payload.rid;

    const { data: reqRow } = await admin
      .from("requests")
      .select("id, status")
      .eq("id", requestId)
      .maybeSingle();
    if (!reqRow || reqRow.status !== "approved") {
      return { ok: false as const, error: "Gate pass is not in approved state." };
    }
  }

  const { data: student } = await admin
    .from("profiles")
    .select("id, full_name, roll_or_employee_id, avatar_url, hostel_block, is_active")
    .eq("id", studentId)
    .maybeSingle();

  if (!student || !student.is_active) {
    return { ok: false as const, error: "Student account not found or inactive." };
  }

  const { error: logErr } = await admin.from("gate_logs").insert({
    request_id: requestId,
    student_id: student.id,
    direction: parsed.data.direction,
    scanned_by: ctx.userId,
    method,
    is_seed: false,
  });

  if (logErr) return { ok: false as const, error: logErr.message };

  revalidatePath("/security/gate");
  revalidatePath("/gate-pass");
  return {
    ok: true as const,
    student: {
      fullName: student.full_name,
      rollOrEmployeeId: student.roll_or_employee_id,
      avatarUrl: student.avatar_url,
      hostelBlock: student.hostel_block ?? null,
    },
    direction: parsed.data.direction,
    method,
  };
}
