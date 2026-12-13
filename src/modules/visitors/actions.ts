"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/server/audit/log";
import { registerVisitorSchema, toggleBlacklistSchema } from "./schemas";
import { validateVisitorEntryWindow } from "./lib/pass";

export async function registerVisitorPassAction(input: {
  fullName: string;
  phone: string;
  purpose: string;
  hostId?: string;
  vehicleNumber?: string;
  expectedStart: string;
  expectedEnd: string;
  passType?: "pre_registered" | "walk_in";
}) {
  const ctx = await requireAuth();
  const parsed = registerVisitorSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid visitor fields." };
  }

  const admin = createAdminClient();
  const { data: existingVisitor } = await admin
    .from("visitors")
    .select("id, is_blacklisted, blacklist_reason")
    .eq("phone", parsed.data.phone)
    .maybeSingle();

  if (existingVisitor?.is_blacklisted) {
    return {
      ok: false,
      error: `Registration blocked: this phone number is blacklisted (${existingVisitor.blacklist_reason ?? "Security restriction"}).`,
    };
  }

  let visitorId = existingVisitor?.id;
  if (!visitorId) {
    const { data: createdVisitor, error: vErr } = await admin
      .from("visitors")
      .insert({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        is_seed: false,
      })
      .select("id")
      .single();
    if (vErr || !createdVisitor) return { ok: false, error: vErr?.message ?? "Failed to create visitor." };
    visitorId = createdVisitor.id;
  }

  const hostId = parsed.data.hostId ?? ctx.userId;
  const isWalkIn = parsed.data.passType === "walk_in";
  const hostApprovalStatus = isWalkIn && hostId !== ctx.userId ? "pending" : "approved";
  const qrToken = `cfvis_${crypto.randomBytes(12).toString("hex")}`;

  const { error: pErr } = await admin.from("visitor_passes").insert({
    visitor_id: visitorId,
    host_id: hostId,
    purpose: parsed.data.purpose,
    vehicle_number: parsed.data.vehicleNumber || null,
    expected_start: new Date(parsed.data.expectedStart).toISOString(),
    expected_end: new Date(parsed.data.expectedEnd).toISOString(),
    pass_type: parsed.data.passType,
    host_approval_status: hostApprovalStatus,
    qr_token: qrToken,
    status: "scheduled",
    created_by: ctx.userId,
    is_seed: false,
  });

  if (pErr) return { ok: false, error: pErr.message };

  if (hostApprovalStatus === "pending") {
    await admin.from("notifications").insert({
      user_id: hostId,
      type: "visitor_approval_request",
      title: `Walk-in Visitor Waiting: ${parsed.data.fullName}`,
      message: `${parsed.data.fullName} (${parsed.data.purpose}) is at the gate awaiting your approval.`,
      link: "/visitors",
      is_seed: false,
    });
  }

  revalidatePath("/visitors");
  return { ok: true, qrToken };
}

export async function respondWalkInVisitorAction(input: {
  passId: string;
  decision: "approved" | "denied";
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: pass } = await admin
    .from("visitor_passes")
    .select("id, host_id")
    .eq("id", input.passId)
    .maybeSingle();

  if (!pass) return { ok: false, error: "Visitor pass not found." };
  if (pass.host_id !== ctx.userId && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only the host or admin can approve/deny this walk-in visitor." };
  }

  await admin
    .from("visitor_passes")
    .update({
      host_approval_status: input.decision,
      status: input.decision === "denied" ? "denied" : "scheduled",
    })
    .eq("id", pass.id);

  revalidatePath("/visitors");
  return { ok: true };
}

export async function recordVisitorGateAction(input: {
  qrOrPassId: string;
  action: "entry" | "exit";
}) {
  const ctx = await requireAuth();
  if (!["security", "admin"].includes(ctx.profile.role)) {
    return { ok: false, error: "Only Security or Admins can check visitors in or out." };
  }

  const admin = createAdminClient();
  const key = input.qrOrPassId.trim();
  const { data: pass } = key.startsWith("cfvis_")
    ? await admin
        .from("visitor_passes")
        .select("id, visitor_id, host_id, expected_start, expected_end, host_approval_status, status")
        .eq("qr_token", key)
        .maybeSingle()
    : await admin
        .from("visitor_passes")
        .select("id, visitor_id, host_id, expected_start, expected_end, host_approval_status, status")
        .eq("id", key)
        .maybeSingle();

  if (!pass) return { ok: false, error: "Visitor pass not found." };

  const { data: visitor } = await admin
    .from("visitors")
    .select("id, full_name, is_blacklisted")
    .eq("id", pass.visitor_id)
    .maybeSingle();

  if (!visitor) return { ok: false, error: "Visitor profile not found." };

  if (input.action === "entry") {
    const check = validateVisitorEntryWindow({
      isBlacklisted: visitor.is_blacklisted,
      hostApprovalStatus: pass.host_approval_status,
      status: pass.status,
      expectedStart: pass.expected_start,
      expectedEnd: pass.expected_end,
    });
    if (!check.allowed) return { ok: false, error: check.reason };
  }

  await admin.from("visitor_logs").insert({
    pass_id: pass.id,
    visitor_id: visitor.id,
    action: input.action,
    recorded_by: ctx.userId,
    is_seed: false,
  });

  await admin
    .from("visitor_passes")
    .update({ status: input.action === "entry" ? "checked_in" : "checked_out" })
    .eq("id", pass.id);

  if (input.action === "entry") {
    await admin.from("notifications").insert({
      user_id: pass.host_id,
      type: "visitor_arrival",
      title: `Visitor Arrived: ${visitor.full_name}`,
      message: `${visitor.full_name} has checked in at the campus security gate.`,
      link: "/visitors",
      is_seed: false,
    });
  }

  revalidatePath("/visitors");
  return { ok: true, visitorName: visitor.full_name };
}

export async function toggleVisitorBlacklistAction(input: {
  visitorId: string;
  blacklisted: boolean;
  reason?: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin") {
    return { ok: false, error: "Only admins can manage the visitor blacklist." };
  }
  const parsed = toggleBlacklistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid blacklist input." };

  const admin = createAdminClient();
  const { error } = await admin
    .from("visitors")
    .update({
      is_blacklisted: parsed.data.blacklisted,
      blacklist_reason: parsed.data.blacklisted ? parsed.data.reason ?? "Admin restriction" : null,
      blacklisted_by: parsed.data.blacklisted ? ctx.userId : null,
    })
    .eq("id", parsed.data.visitorId);

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: parsed.data.blacklisted ? "blacklist_visitor" : "unblacklist_visitor",
    entityType: "visitor",
    entityId: parsed.data.visitorId,
    newData: { is_blacklisted: parsed.data.blacklisted, reason: parsed.data.reason ?? null },
  });

  revalidatePath("/visitors");
  return { ok: true };
}
