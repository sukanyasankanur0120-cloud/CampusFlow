"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, requireAuth } from "@/server/auth/guards";
import {
  generateOpaqueQrToken,
  resolveLocationByCode,
  resolveQrToken,
} from "@/server/qr/service";
import { writeAuditLog } from "@/server/audit/log";

export async function lookupLocationCodeAction(code: string) {
  await requireAuth();
  const parsed = z.string().trim().min(2, "Enter a location code (e.g. AB1-F2-LAB01).").safeParse(code);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid code." };
  }

  // First try as an opaque QR token, then as a location code
  const byToken = await resolveQrToken(parsed.data, { incrementScan: true });
  if (byToken.status === "ok") {
    return { ok: true, data: byToken.data };
  }

  const byCode = await resolveLocationByCode(parsed.data);
  if (!byCode) {
    return {
      ok: false,
      error: `No active campus location found for "${parsed.data}". Check the room code and try again.`,
    };
  }

  return { ok: true, data: byCode };
}

export async function generateQrForLocationAction(locationId: string) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(locationId).success) {
    return { ok: false, error: "Invalid location ID." };
  }

  const admin = createAdminClient();
  // Deactivate any previous active QR for this location (partial unique index)
  await admin
    .from("qr_codes")
    .update({ active: false })
    .eq("location_id", locationId)
    .eq("active", true);

  const token = generateOpaqueQrToken();
  const { data, error } = await admin
    .from("qr_codes")
    .insert({
      token,
      location_id: locationId,
      active: true,
      scan_count: 0,
      created_by: ctx.userId,
      is_seed: false,
    })
    .select("id, token")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Failed to generate QR code." };
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "generate_qr_code",
    entityType: "qr_code",
    entityId: data.id,
    newData: { location_id: locationId, token: data.token },
  });

  revalidatePath("/admin/qr");
  revalidatePath("/admin/campus");
  return { ok: true, token: data.token };
}

export async function bulkGenerateMissingQrCodesAction() {
  const ctx = await requireAdmin();
  const admin = createAdminClient();

  const [locsRes, activeQrsRes] = await Promise.all([
    admin.from("locations").select("id").eq("is_active", true),
    admin.from("qr_codes").select("location_id").eq("active", true),
  ]);

  const existing = new Set((activeQrsRes.data ?? []).map((q) => q.location_id));
  const missing = (locsRes.data ?? []).filter((l) => !existing.has(l.id));

  if (missing.length === 0) {
    return { ok: true, createdCount: 0 };
  }

  const rows = missing.map((loc) => ({
    token: generateOpaqueQrToken(),
    location_id: loc.id,
    active: true,
    scan_count: 0,
    created_by: ctx.userId,
    is_seed: false,
  }));

  const { error } = await admin.from("qr_codes").insert(rows);
  if (error) {
    return { ok: false, error: error.message };
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "bulk_generate_qr_codes",
    entityType: "qr_code",
    newData: { createdCount: rows.length },
  });

  revalidatePath("/admin/qr");
  return { ok: true, createdCount: rows.length };
}

export async function toggleQrActiveAction(qrId: string, active: boolean) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(qrId).success) {
    return { ok: false, error: "Invalid QR ID." };
  }

  const admin = createAdminClient();
  const { data: qr } = await admin
    .from("qr_codes")
    .select("id, location_id, active")
    .eq("id", qrId)
    .maybeSingle();

  if (!qr) return { ok: false, error: "QR code not found." };

  if (active) {
    await admin
      .from("qr_codes")
      .update({ active: false })
      .eq("location_id", qr.location_id)
      .eq("active", true)
      .neq("id", qrId);
  }

  const { error } = await admin
    .from("qr_codes")
    .update({ active })
    .eq("id", qrId);

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: active ? "activate_qr_code" : "deactivate_qr_code",
    entityType: "qr_code",
    entityId: qrId,
    oldData: { active: qr.active },
    newData: { active },
  });

  revalidatePath("/admin/qr");
  return { ok: true };
}
