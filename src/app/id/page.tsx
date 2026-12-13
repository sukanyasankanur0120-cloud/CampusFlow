import * as React from "react";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { signCampusIdToken } from "@/modules/digital-id/lib/token";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { DigitalIdCard } from "@/modules/digital-id/components/digital-id-card";
import { IdVerifierClient } from "@/modules/digital-id/components/id-verifier-client";

export const metadata: Metadata = {
  title: "Digital Campus ID",
};

export default async function DigitalCampusIdPage() {
  const ctx = await requireAuth();
  const notif = await getUserNotifications(10);

  const { token, expiresAt } = signCampusIdToken({
    userId: ctx.userId,
    role: ctx.profile.role,
  });

  const qrDataUrl = await QRCode.toDataURL(token, {
    width: 280,
    margin: 2,
    color: { dark: "#101828", light: "#FFFFFF" },
  });

  const profileRec = ctx.profile as unknown as Record<string, unknown>;
  const hostelBlock =
    typeof profileRec.hostel_block === "string" ? profileRec.hostel_block : null;

  const canVerifyOthers = ["staff", "security", "warden", "admin"].includes(
    ctx.profile.role
  );

  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications}
    >
      <div className="space-y-8">
        <PageHeader
          title="Digital Campus ID"
          description="Cryptographically signed, short-lived CampusFlow identity card for gates, labs, and campus events."
        />

        <DigitalIdCard
          fullName={ctx.profile.full_name}
          email={ctx.profile.email}
          role={ctx.profile.role}
          departmentName={ctx.departmentName}
          rollOrEmployeeId={ctx.profile.roll_or_employee_id}
          hostelBlock={hostelBlock}
          avatarUrl={ctx.profile.avatar_url}
          initialToken={token}
          initialExpiresAt={expiresAt}
          initialQrDataUrl={qrDataUrl}
        />

        {canVerifyOthers ? (
          <div className="space-y-3 border-t border-border pt-6">
            <h2 className="text-lg font-semibold text-foreground">
              Staff &amp; Security ID Verification Scanner
            </h2>
            <IdVerifierClient />
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
