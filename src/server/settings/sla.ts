import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_PRIORITY_SLA_HOURS,
  type PrioritySlaHours,
} from "@/lib/workflow/state-machine";
import { writeAuditLog } from "@/server/audit/log";

/**
 * Loads the current admin-configured SLA hours per priority.
 * Stored as append-only snapshots in audit_logs (entity_type = 'sla_policy'),
 * providing both persistent config and full historical auditability.
 */
export async function getPrioritySlaConfig(): Promise<PrioritySlaHours> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("audit_logs")
    .select("new_data")
    .eq("entity_type", "sla_policy")
    .eq("action", "update_sla_policy")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const raw = data?.new_data;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PRIORITY_SLA_HOURS };
  }

  const obj = raw as Record<string, unknown>;
  return {
    critical:
      typeof obj.critical === "number" && obj.critical >= 1
        ? obj.critical
        : DEFAULT_PRIORITY_SLA_HOURS.critical,
    high:
      typeof obj.high === "number" && obj.high >= 1
        ? obj.high
        : DEFAULT_PRIORITY_SLA_HOURS.high,
    medium:
      typeof obj.medium === "number" && obj.medium >= 1
        ? obj.medium
        : DEFAULT_PRIORITY_SLA_HOURS.medium,
    low:
      typeof obj.low === "number" && obj.low >= 1
        ? obj.low
        : DEFAULT_PRIORITY_SLA_HOURS.low,
  };
}

export async function savePrioritySlaConfig(
  actorId: string,
  nextConfig: PrioritySlaHours
): Promise<PrioritySlaHours> {
  const previous = await getPrioritySlaConfig();
  await writeAuditLog({
    actorId,
    action: "update_sla_policy",
    entityType: "sla_policy",
    oldData: previous,
    newData: nextConfig,
  });
  return nextConfig;
}
