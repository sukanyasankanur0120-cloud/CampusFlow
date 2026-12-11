import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUserWithProfile } from "@/server/auth/guards";
import { getScopedAnalytics } from "@/server/analytics/queries";
import { toCsv, type TimeGranularity } from "@/lib/analytics/metrics";

export async function GET(request: NextRequest) {
  const ctx = await getCurrentUserWithProfile();
  if (!ctx || !ctx.profile.is_active || ctx.profile.approval_status !== "approved") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.profile.role !== "admin" && ctx.profile.role !== "faculty") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") ?? "complaints";
  const rangeParam = sp.get("range");
  const range =
    rangeParam === "7d" || rangeParam === "30d" || rangeParam === "90d" || rangeParam === "all"
      ? rangeParam
      : "90d";
  const granParam = sp.get("granularity");
  const granularity: TimeGranularity | undefined =
    granParam === "daily" || granParam === "weekly" || granParam === "monthly"
      ? granParam
      : undefined;

  const data = await getScopedAnalytics(ctx, {
    range,
    granularity,
    departmentId: sp.get("departmentId"),
    locationId: sp.get("locationId"),
  });

  let csv = "";
  let filename = `campusflow-${type}-${range}.csv`;

  if (type === "departments") {
    csv = toCsv(
      [
        "Department Code",
        "Department Name",
        "Total",
        "Open",
        "Resolved",
        "Avg Resolution (h)",
        "SLA Compliance (%)",
        "Reopen Rate (%)",
      ],
      data.bundle.departmentPerformance.map((d) => [
        d.code,
        d.name,
        d.total,
        d.open,
        d.resolved,
        d.avgResolutionHours ?? "",
        d.slaCompliancePct ?? "",
        d.reopenRatePct,
      ])
    );
  } else if (type === "staff") {
    csv = toCsv(
      [
        "Staff Name",
        "Department",
        "Active Assigned",
        "Completed",
        "Avg Resolution (h)",
        "Avg Satisfaction (1-5)",
      ],
      data.bundle.staffPerformance.map((s) => [
        s.fullName,
        s.departmentName,
        s.activeAssigned,
        s.completed,
        s.avgResolutionHours ?? "",
        s.avgSatisfaction ?? "",
      ])
    );
  } else if (type === "locations") {
    csv = toCsv(
      ["Code", "Location", "Building", "Floor", "Room", "Total", "Open", "Top Category"],
      data.bundle.locationLeaderboard.map((l) => [
        l.code,
        l.name,
        l.building,
        l.floor,
        l.room,
        l.total,
        l.open,
        l.topCategory,
      ])
    );
  } else {
    filename = `campusflow-complaints-${range}.csv`;
    csv = toCsv(
      [
        "Ticket ID",
        "Title",
        "Category",
        "Priority",
        "Status",
        "Building",
        "Location",
        "Department",
        "Created At",
        "Resolved At",
        "SLA Due At",
      ],
      data.complaintsForExport.map((c) => [
        c.ticket_id,
        c.title,
        c.category,
        c.priority,
        c.status,
        c.building,
        c.location_name,
        c.department_name,
        c.created_at,
        c.resolved_at,
        c.sla_due_at,
      ])
    );
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
