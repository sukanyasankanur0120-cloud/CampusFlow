import "server-only";

import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import type {
  GateLogEntry,
  PermissionRequestSummary,
  RequestTypeSummary,
} from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface GatePassWorkspaceData {
  migrationRequired: boolean;
  requestTypes: RequestTypeSummary[];
  requests: PermissionRequestSummary[];
  gateLogs: GateLogEntry[];
}

export async function getGatePassWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<GatePassWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawTypes, error: typeErr } = await admin
    .from("request_types")
    .select("id, slug, label, description, generates_gate_pass")
    .eq("is_active", true)
    .order("label", { ascending: true });

  if (typeErr && isMissingTableError(typeErr.message)) {
    return { migrationRequired: true, requestTypes: [], requests: [], gateLogs: [] };
  }

  const [{ data: chains }, { data: rawRequests }, { data: rawSteps }, { data: rawLogs }, { data: profiles }] =
    await Promise.all([
      admin.from("request_chains").select("request_type_id, step_order, approver_role").order("step_order"),
      admin
        .from("requests")
        .select(
          "id, request_code, request_type_id, requester_id, reason, starts_at, ends_at, status, current_step_order, gate_pass_token, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("request_steps")
        .select("id, request_id, step_order, approver_role, status, actor_id, comment, acted_at")
        .order("step_order"),
      admin
        .from("gate_logs")
        .select("id, request_id, student_id, direction, scanned_by, method, logged_at")
        .order("logged_at", { ascending: false })
        .limit(50),
      admin.from("profiles").select("id, full_name, roll_or_employee_id"),
    ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const requestTypes: RequestTypeSummary[] = (rawTypes ?? []).map((t) => ({
    id: t.id,
    slug: t.slug,
    label: t.label,
    description: t.description,
    generatesGatePass: t.generates_gate_pass,
    chainRoles: (chains ?? [])
      .filter((c) => c.request_type_id === t.id)
      .map((c) => c.approver_role),
  }));

  const typeMap = new Map(requestTypes.map((t) => [t.id, t]));
  const reqCodeMap = new Map((rawRequests ?? []).map((r) => [r.id, r.request_code]));

  const visibleRequests = (rawRequests ?? []).filter(
    (r) =>
      r.requester_id === params.userId ||
      ["admin", "faculty", "warden", "security"].includes(params.role)
  );

  const requests: PermissionRequestSummary[] = await Promise.all(
    visibleRequests.map(async (r) => {
      const rt = typeMap.get(r.request_type_id);
      const requester = profMap.get(r.requester_id);
      const steps = (rawSteps ?? [])
        .filter((s) => s.request_id === r.id)
        .map((s) => ({
          id: s.id,
          stepOrder: s.step_order,
          approverRole: s.approver_role,
          status: s.status,
          actorName: s.actor_id ? (profMap.get(s.actor_id)?.full_name ?? "Approver") : null,
          comment: s.comment,
          actedAt: s.acted_at,
        }));

      const qrDataUrl =
        r.status === "approved" && r.gate_pass_token
          ? await QRCode.toDataURL(r.gate_pass_token, {
              width: 240,
              margin: 2,
              color: { dark: "#101828", light: "#FFFFFF" },
            })
          : null;

      return {
        id: r.id,
        requestCode: r.request_code,
        typeSlug: rt?.slug ?? "leave",
        typeLabel: rt?.label ?? "Permission Request",
        generatesGatePass: rt?.generatesGatePass ?? false,
        requesterId: r.requester_id,
        requesterName: requester?.full_name ?? "Student",
        requesterRollId: requester?.roll_or_employee_id ?? null,
        reason: r.reason,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        status: r.status,
        currentStepOrder: r.current_step_order,
        gatePassToken: r.gate_pass_token,
        gatePassQrDataUrl: qrDataUrl,
        steps,
        createdAt: r.created_at,
      };
    })
  );

  const gateLogs: GateLogEntry[] = (rawLogs ?? []).map((g) => {
    const st = profMap.get(g.student_id);
    const scanner = profMap.get(g.scanned_by);
    return {
      id: g.id,
      requestCode: g.request_id ? (reqCodeMap.get(g.request_id) ?? null) : null,
      studentName: st?.full_name ?? "Student",
      studentRollId: st?.roll_or_employee_id ?? null,
      direction: g.direction,
      method: g.method,
      loggedAt: g.logged_at,
      scannedByName: scanner?.full_name ?? "Security",
    };
  });

  return { migrationRequired: false, requestTypes, requests, gateLogs };
}
