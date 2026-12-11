import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

export interface AuditLogInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldData?: Json | null;
  newData?: Json | null;
}

/**
 * Appends an immutable audit_logs record.
 * Call ONLY after verifying caller authorization in server code.
 */
export async function writeAuditLog(entry: AuditLogInput): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    old_data: entry.oldData ?? null,
    new_data: entry.newData ?? null,
    is_seed: false,
  });

  if (error) {
    console.error("[audit_logs] Failed to record audit entry:", error.message);
  }
}
