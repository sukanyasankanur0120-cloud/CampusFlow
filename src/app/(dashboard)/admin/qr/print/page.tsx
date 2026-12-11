import * as React from "react";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import { getPublicEnv } from "@/lib/env";
import { PrintSheetToolbar } from "@/features/qr/components/print-sheet-button";

export const metadata: Metadata = {
  title: "Printable A4 QR Posters",
};

export default async function AdminQrPrintSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ locations?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const filterIds = params.locations
    ? params.locations.split(",").filter(Boolean)
    : null;

  const admin = createAdminClient();
  const { appUrl } = getPublicEnv();
  const baseUrl = appUrl.replace(/\/$/, "");

  let query = admin
    .from("qr_codes")
    .select(
      "id, token, location_id, locations(id, code, name, building, floor, room)"
    )
    .eq("active", true);

  if (filterIds && filterIds.length > 0) {
    query = query.in("location_id", filterIds);
  }

  const { data } = await query;

  const posters = await Promise.all(
    (data ?? []).map(async (row) => {
      const loc = Array.isArray(row.locations) ? row.locations[0] : row.locations;
      if (!loc) return null;
      const dataUrl = await QRCode.toDataURL(`${baseUrl}/r/${row.token}`, {
        width: 280,
        margin: 1,
        color: { dark: "#101828", light: "#FFFFFF" },
      });
      return {
        id: row.id,
        token: row.token,
        code: loc.code,
        name: loc.name,
        building: loc.building,
        floor: loc.floor,
        room: loc.room,
        dataUrl,
      };
    })
  );

  const validPosters = posters.filter(
    (p): p is NonNullable<typeof p> => p !== null
  );

  return (
    <div className="bg-background print:bg-white">
      <PrintSheetToolbar count={validPosters.length} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-5">
        {validPosters.map((poster) => (
          <div
            key={poster.id}
            className="break-inside-avoid rounded-xl border-2 border-slate-900 bg-white p-5 text-slate-900 shadow-xs print:shadow-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                  CF
                </div>
                <span className="text-sm font-bold tracking-tight">CampusFlow</span>
              </div>
              <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700">
                {poster.code}
              </span>
            </div>

            <div className="my-4 flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={poster.dataUrl}
                alt={`QR for ${poster.name}`}
                className="h-44 w-44"
              />
              <p className="mt-3 text-base font-bold leading-tight">{poster.name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {poster.building} &middot; {poster.floor} &middot; {poster.room}
              </p>
            </div>

            <div className="rounded-lg bg-slate-100 px-3 py-2 text-center text-[11px] text-slate-700">
              Scan to report a maintenance, electrical, IT, or cleanliness issue at this
              exact location.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
