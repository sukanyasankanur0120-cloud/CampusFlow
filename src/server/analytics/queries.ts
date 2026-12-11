import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedContext } from "@/server/auth/guards";
import {
  computeAnalyticsBundle,
  type AnalyticsBundle,
  type TimeGranularity,
} from "@/lib/analytics/metrics";

export interface AnalyticsFilterParams {
  range?: "7d" | "30d" | "90d" | "all";
  granularity?: TimeGranularity;
  departmentId?: string | null;
  locationId?: string | null;
}

export interface AnalyticsPayload {
  bundle: AnalyticsBundle;
  filters: {
    range: "7d" | "30d" | "90d" | "all";
    granularity: TimeGranularity;
    departmentId: string | null;
    locationId: string | null;
  };
  departments: Array<{ id: string; code: string; name: string }>;
  locations: Array<{ id: string; code: string; name: string; building: string }>;
  complaintsForExport: Array<{
    ticket_id: string;
    title: string;
    category: string;
    priority: string;
    status: string;
    building: string;
    location_name: string;
    department_name: string;
    created_at: string;
    resolved_at: string;
    sla_due_at: string;
  }>;
}

/**
 * Server-side analytics loader strictly enforcing role scoping:
 *  - admin: full campus visibility with optional department/location filters
 *  - approved faculty: ALWAYS restricted to their own department_id
 *  - student / staff: rejected
 */
export async function getScopedAnalytics(
  ctx: AuthenticatedContext,
  rawFilters: AnalyticsFilterParams = {}
): Promise<AnalyticsPayload> {
  if (ctx.profile.role !== "admin" && ctx.profile.role !== "faculty") {
    throw new Error("Forbidden: analytics access requires admin or faculty role.");
  }

  const range = rawFilters.range ?? "90d";
  const granularity: TimeGranularity =
    rawFilters.granularity ?? (range === "7d" ? "daily" : range === "30d" ? "daily" : "weekly");

  // Faculty CANNOT escape their own department
  const effectiveDepartmentId =
    ctx.profile.role === "faculty"
      ? (ctx.profile.department_id ?? "__none__")
      : rawFilters.departmentId || null;
  const effectiveLocationId = rawFilters.locationId || null;

  const admin = createAdminClient();
  let compQuery = admin
    .from("complaints")
    .select(
      "id, ticket_id, title, category, priority, status, location_id, department_id, ai_suggested_category, ai_suggested_priority, sla_due_at, resolved_at, created_at"
    )
    .order("created_at", { ascending: false });

  if (range !== "all") {
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    compQuery = compQuery.gte("created_at", since);
  }
  if (effectiveDepartmentId && effectiveDepartmentId !== "__none__") {
    compQuery = compQuery.eq("department_id", effectiveDepartmentId);
  } else if (effectiveDepartmentId === "__none__") {
    compQuery = compQuery.eq("reporter_id", ctx.userId);
  }
  if (effectiveLocationId) {
    compQuery = compQuery.eq("location_id", effectiveLocationId);
  }

  const [compRes, deptRes, locRes, staffRes] = await Promise.all([
    compQuery,
    admin.from("departments").select("id, code, name").order("name", { ascending: true }),
    admin
      .from("locations")
      .select("id, code, name, building, floor, room")
      .order("building", { ascending: true })
      .order("name", { ascending: true }),
    admin
      .from("profiles")
      .select("id, full_name, department_id")
      .eq("role", "staff")
      .order("full_name", { ascending: true }),
  ]);

  const complaints = compRes.data ?? [];
  const complaintIds = complaints.map((c) => c.id);

  const [assignRes, fbRes, histRes] =
    complaintIds.length > 0
      ? await Promise.all([
          admin
            .from("assignments")
            .select("complaint_id, staff_id, is_active, status")
            .in("complaint_id", complaintIds),
          admin
            .from("feedback")
            .select("complaint_id, rating, created_at")
            .in("complaint_id", complaintIds),
          admin
            .from("status_history")
            .select("complaint_id, to_status")
            .in("complaint_id", complaintIds)
            .eq("to_status", "reopened"),
        ])
      : [
          { data: [] },
          { data: [] },
          { data: [] },
        ];

  const departments = deptRes.data ?? [];
  const locations = locRes.data ?? [];
  const staff =
    ctx.profile.role === "faculty" && ctx.profile.department_id
      ? (staffRes.data ?? []).filter(
          (s) => s.department_id === ctx.profile.department_id
        )
      : (staffRes.data ?? []);

  const bundle = computeAnalyticsBundle({
    complaints,
    assignments: assignRes.data ?? [],
    feedback: fbRes.data ?? [],
    reopenedHistory: histRes.data ?? [],
    departments,
    locations,
    staff,
    granularity,
  });

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const locMap = new Map(locations.map((l) => [l.id, l]));

  const complaintsForExport = complaints.map((c) => {
    const loc = locMap.get(c.location_id);
    return {
      ticket_id: c.ticket_id,
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      building: loc?.building ?? "",
      location_name: loc?.name ?? "",
      department_name: c.department_id ? (deptMap.get(c.department_id) ?? "") : "",
      created_at: c.created_at,
      resolved_at: c.resolved_at ?? "",
      sla_due_at: c.sla_due_at ?? "",
    };
  });

  return {
    bundle,
    filters: {
      range,
      granularity,
      departmentId:
        effectiveDepartmentId === "__none__" ? null : effectiveDepartmentId,
      locationId: effectiveLocationId,
    },
    departments:
      ctx.profile.role === "faculty"
        ? departments.filter((d) => d.id === ctx.profile.department_id)
        : departments,
    locations: locations.map((l) => ({
      id: l.id,
      code: l.code,
      name: l.name,
      building: l.building,
    })),
    complaintsForExport,
  };
}
