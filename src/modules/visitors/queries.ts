import "server-only";

import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import type { VisitorPassSummary } from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface VisitorsWorkspaceData {
  migrationRequired: boolean;
  passes: VisitorPassSummary[];
  hosts: Array<{ id: string; fullName: string; role: UserRole }>;
}

export async function getVisitorsWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<VisitorsWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawPasses, error: err } = await admin
    .from("visitor_passes")
    .select(
      "id, visitor_id, host_id, purpose, vehicle_number, expected_start, expected_end, pass_type, host_approval_status, qr_token, status"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (err && isMissingTableError(err.message)) {
    return { migrationRequired: true, passes: [], hosts: [] };
  }

  const [{ data: visitors }, { data: profiles }] = await Promise.all([
    admin.from("visitors").select("id, full_name, phone, is_blacklisted"),
    admin.from("profiles").select("id, full_name, role").eq("is_active", true).order("full_name"),
  ]);

  const visitorMap = new Map((visitors ?? []).map((v) => [v.id, v]));
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const visiblePasses = (rawPasses ?? []).filter(
    (p) =>
      params.role === "admin" ||
      params.role === "security" ||
      p.host_id === params.userId
  );

  const passes: VisitorPassSummary[] = await Promise.all(
    visiblePasses.map(async (p) => {
      const v = visitorMap.get(p.visitor_id);
      const h = profMap.get(p.host_id);
      const qrDataUrl =
        p.status === "scheduled" || p.status === "checked_in"
          ? await QRCode.toDataURL(p.qr_token, {
              width: 180,
              margin: 2,
              color: { dark: "#101828", light: "#FFFFFF" },
            })
          : null;

      return {
        id: p.id,
        visitorId: p.visitor_id,
        visitorName: v?.full_name ?? "Visitor",
        visitorPhone: v?.phone ?? "",
        isBlacklisted: v?.is_blacklisted ?? false,
        hostId: p.host_id,
        hostName: h?.full_name ?? "Campus Host",
        purpose: p.purpose,
        vehicleNumber: p.vehicle_number,
        expectedStart: p.expected_start,
        expectedEnd: p.expected_end,
        passType: p.pass_type,
        hostApprovalStatus: p.host_approval_status,
        qrToken: p.qr_token,
        qrDataUrl,
        status: p.status,
      };
    })
  );

  return {
    migrationRequired: false,
    passes,
    hosts: (profiles ?? []).map((p) => ({
      id: p.id,
      fullName: p.full_name,
      role: p.role,
    })),
  };
}
