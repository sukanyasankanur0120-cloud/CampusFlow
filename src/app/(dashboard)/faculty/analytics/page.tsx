import * as React from "react";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { getScopedAnalytics } from "@/server/analytics/queries";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { AnalyticsDashboardClient } from "@/features/analytics/components/analytics-dashboard-client";
import type { TimeGranularity } from "@/lib/analytics/metrics";

export const metadata: Metadata = {
  title: "Department Analytics",
};

export default async function FacultyAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    granularity?: string;
    locationId?: string;
  }>;
}) {
  const ctx = await requireRole(["faculty"]);
  const sp = await searchParams;
  const range =
    sp.range === "7d" || sp.range === "30d" || sp.range === "90d" || sp.range === "all"
      ? sp.range
      : "90d";
  const granularity: TimeGranularity | undefined =
    sp.granularity === "daily" || sp.granularity === "weekly" || sp.granularity === "monthly"
      ? sp.granularity
      : undefined;

  const data = await getScopedAnalytics(ctx, {
    range,
    granularity,
    locationId: sp.locationId ?? null,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Department Analytics"
        description={`Operational trends, SLA compliance, and recurring hotspots for ${ctx.departmentName ?? "your department"}.`}
        badge={<Badge variant="info">Department Scoped</Badge>}
      />
      <AnalyticsDashboardClient
        data={data}
        basePath="/faculty/analytics"
        isAdmin={false}
      />
    </div>
  );
}
