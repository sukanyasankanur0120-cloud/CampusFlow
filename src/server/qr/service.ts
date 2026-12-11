import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Generates an opaque, URL-safe, cryptographically random QR token
 * (never exposes raw database location UUIDs).
 */
export function generateOpaqueQrToken(): string {
  return `cfq_${crypto.randomBytes(18).toString("base64url")}`;
}

export interface ResolvedQrLocation {
  qrId: string;
  token: string;
  scanCount: number;
  location: {
    id: string;
    code: string;
    name: string;
    building: string;
    floor: string;
    room: string;
    type: string;
    department_id: string | null;
  };
}

/**
 * Resolves an opaque QR token server-side and increments scan_count.
 * Returns null if token does not exist, is deactivated, or location is inactive.
 */
export async function resolveQrToken(
  token: string,
  options: { incrementScan?: boolean } = { incrementScan: true }
): Promise<
  | { status: "ok"; data: ResolvedQrLocation }
  | { status: "not_found" | "inactive" }
> {
  const cleaned = token.trim();
  if (!cleaned || cleaned.length > 128) {
    return { status: "not_found" };
  }

  const admin = createAdminClient();
  const { data: qrRow, error } = await admin
    .from("qr_codes")
    .select(
      "id, token, active, scan_count, location_id, locations(id, code, name, building, floor, room, type, department_id, is_active)"
    )
    .eq("token", cleaned)
    .maybeSingle();

  if (error || !qrRow) {
    return { status: "not_found" };
  }

  const loc = Array.isArray(qrRow.locations) ? qrRow.locations[0] : qrRow.locations;
  if (!qrRow.active || !loc || !loc.is_active) {
    return { status: "inactive" };
  }

  let nextCount = qrRow.scan_count;
  if (options.incrementScan) {
    nextCount = qrRow.scan_count + 1;
    await admin
      .from("qr_codes")
      .update({ scan_count: nextCount })
      .eq("id", qrRow.id);
  }

  return {
    status: "ok",
    data: {
      qrId: qrRow.id,
      token: qrRow.token,
      scanCount: nextCount,
      location: {
        id: loc.id,
        code: loc.code,
        name: loc.name,
        building: loc.building,
        floor: loc.floor,
        room: loc.room,
        type: loc.type,
        department_id: loc.department_id,
      },
    },
  };
}

/**
 * Manual location code lookup for /scan when camera is unavailable.
 */
export async function resolveLocationByCode(code: string): Promise<ResolvedQrLocation | null> {
  const cleaned = code.trim().toUpperCase();
  if (!cleaned) return null;

  const admin = createAdminClient();
  const { data: loc } = await admin
    .from("locations")
    .select("id, code, name, building, floor, room, type, department_id, is_active")
    .ilike("code", cleaned)
    .eq("is_active", true)
    .maybeSingle();

  if (!loc) return null;

  const { data: qr } = await admin
    .from("qr_codes")
    .select("id, token, scan_count")
    .eq("location_id", loc.id)
    .eq("active", true)
    .maybeSingle();

  let scanCount = qr?.scan_count ?? 0;
  if (qr) {
    scanCount = qr.scan_count + 1;
    await admin.from("qr_codes").update({ scan_count: scanCount }).eq("id", qr.id);
  }

  return {
    qrId: qr?.id ?? "",
    token: qr?.token ?? "",
    scanCount,
    location: {
      id: loc.id,
      code: loc.code,
      name: loc.name,
      building: loc.building,
      floor: loc.floor,
      room: loc.room,
      type: loc.type,
      department_id: loc.department_id,
    },
  };
}
