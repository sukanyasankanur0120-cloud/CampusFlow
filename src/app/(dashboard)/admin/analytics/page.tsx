import * as React from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/guards";
import { getScopedAnalytics } from "@/server/analytics/queries";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { AnalyticsDashboardClient } from "@/features/analytics/components/analytics-dashboard-client";
import { AdminNlAssistant } from "@/features/ai/components/admin-nl-assistant";
import type { TimeGranularity } from "@/lib/analytics/metrics";

export const metadata: Metadata = {
  title: "Campus Analytics & AI Assistant",
};

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    granularity?: string;
    departmentId?: string;
    locationId?: string;
  }>;
}) {
  const ctx = await requireAdmin();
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
    departmentId: sp.departmentId ?? null,
    locationId: sp.locationId ?? null,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Operations Analytics & AI"
        description="End-to-end SLA compliance, department & staff performance, chronic hotspots, exports, and natural-language insights."
        badge={<Badge variant="default">Admin Analytics</Badge>}
      />
      <AnalyticsDashboardClient
        data={data}
        basePath="/admin/analytics"
        isAdmin
        aiAssistantSlot={<AdminNlAssistant />}
      />
    </div>
  );
}
