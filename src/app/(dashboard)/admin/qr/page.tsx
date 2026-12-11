import * as React from "react";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { getPublicEnv } from "@/lib/env";
import { PageHeader } from "@/components/layout/page-header";
import {
  AdminQrStudioClient,
  type AdminQrLocationItem,
} from "@/features/qr/components/admin-qr-studio-client";

export const metadata: Metadata = {
  title: "QR Smart Reporting Studio",
};

export default async function AdminQrPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const { appUrl } = getPublicEnv();
  const baseUrl = appUrl.replace(/\/$/, "");

  const [locsRes, qrsRes] = await Promise.all([
    admin
      .from("locations")
      .select("id, code, name, building, floor, room")
      .eq("is_active", true)
      .order("building", { ascending: true })
      .order("name", { ascending: true }),
    admin
      .from("qr_codes")
      .select("id, token, location_id, active, scan_count, updated_at")
      .order("active", { ascending: false })
      .order("updated_at", { ascending: false }),
  ]);

  // Prefer active QR for each location, else most recently updated QR
  const qrByLoc = new Map<
    string,
    { id: string; token: string; active: boolean; scan_count: number }
  >();
  for (const qr of qrsRes.data ?? []) {
    if (!qrByLoc.has(qr.location_id)) {
      qrByLoc.set(qr.location_id, qr);
    }
  }

  const items: AdminQrLocationItem[] = await Promise.all(
    (locsRes.data ?? []).map(async (loc) => {
      const qr = qrByLoc.get(loc.id);
      const qrDataUrl = qr
        ? await QRCode.toDataURL(`${baseUrl}/r/${qr.token}`, {
            width: 200,
            margin: 1,
            color: { dark: "#101828", light: "#FFFFFF" },
          })
        : null;

      return {
        locationId: loc.id,
        code: loc.code,
        name: loc.name,
        building: loc.building,
        floor: loc.floor,
        room: loc.room,
        qrId: qr?.id ?? null,
        token: qr?.token ?? null,
        active: qr?.active ?? false,
        scanCount: qr?.scan_count ?? 0,
        qrDataUrl,
      };
    })
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="QR Smart Reporting Studio"
        description="Generate opaque location QR tokens, track scan counts, download PNG posters, or print A4 sheets."
      />
      <AdminQrStudioClient items={items} />
    </div>
  );
}
