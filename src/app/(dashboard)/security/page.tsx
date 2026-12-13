import * as React from "react";
import type { Metadata } from "next";
import { Shield, ShieldCheck } from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { IdVerifierClient } from "@/modules/digital-id/components/id-verifier-client";

export const metadata: Metadata = {
  title: "Campus Security Gate Portal",
};

export default async function SecurityDashboardPage() {
  const ctx = await requireRole(["security"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Campus Security Gate — ${ctx.profile.full_name}`}
        description="Verify student, faculty, and staff Digital Campus ID QR codes in real time. Gate passes, visitor check-in, and Emergency SOS plug in here in Prompt 2."
        badge={
          <Badge variant="default">
            <Shield className="h-3 w-3" />
            Security Portal
          </Badge>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
        <span>
          <strong>Role Isolation Enforced:</strong> Security accounts have zero access to
          private campus complaints at the PostgreSQL RLS layer and focus strictly on gate
          identity verification, visitor logs, and campus safety.
        </span>
      </div>

      <IdVerifierClient />
    </div>
  );
}
