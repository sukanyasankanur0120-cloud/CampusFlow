import * as React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, QrCode } from "lucide-react";
import { getCurrentUserWithProfile } from "@/server/auth/guards";
import { resolveQrToken } from "@/server/qr/service";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Smart QR Location Report",
};

export default async function PublicQrRedirectPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ctx = await getCurrentUserWithProfile();

  // Only increment scan_count once authenticated (or when checking invalid state)
  const resolved = await resolveQrToken(token, { incrementScan: Boolean(ctx) });

  if (resolved.status !== "ok") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <Badge variant="danger" className="mt-2">
              {resolved.status === "inactive" ? "QR Deactivated" : "Invalid QR Code"}
            </Badge>
            <CardTitle className="mt-2 text-xl">
              {resolved.status === "inactive"
                ? "This Location QR Is No Longer Active"
                : "Unrecognized CampusFlow QR Tag"}
            </CardTitle>
            <CardDescription>
              {resolved.status === "inactive"
                ? "Campus Administration has rotated or deactivated this QR poster. Please scan the updated poster or enter the room code manually."
                : "The scanned QR token does not match any active campus location."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button asChild variant="brand">
              <Link href="/scan">
                <QrCode className="h-4 w-4" />
                Enter Room Code Manually
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Back to CampusFlow</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // If visitor is not logged in, redirect to /login and bounce back here after auth
  if (!ctx) {
    redirect(`/login?redirect=${encodeURIComponent(`/r/${token}`)}`);
  }

  if (ctx.profile.approval_status === "pending") {
    redirect("/pending-approval");
  }
  if (!ctx.profile.is_active || ctx.profile.approval_status === "rejected") {
    redirect("/access-denied");
  }

  const locId = resolved.data.location.id;
  if (ctx.profile.role === "faculty") {
    redirect(`/faculty/report?location=${locId}&qr=${encodeURIComponent(token)}`);
  }
  if (ctx.profile.role === "admin") {
    redirect(`/admin/complaints?location=${locId}`);
  }
  if (ctx.profile.role === "staff") {
    redirect(`/staff/tasks?location=${locId}`);
  }

  redirect(`/student/report?location=${locId}&qr=${encodeURIComponent(token)}`);
}
