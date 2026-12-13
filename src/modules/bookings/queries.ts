import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import type { BookableResourceItem, BookingItem, TimetableItem } from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface BookingsWorkspaceData {
  migrationRequired: boolean;
  resources: BookableResourceItem[];
  bookings: BookingItem[];
  timetable: TimetableItem[];
  canApprove: boolean;
  canImportTimetable: boolean;
}

export async function getBookingsWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<BookingsWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawResources, error: resErr } = await admin
    .from("bookable_resources")
    .select(
      "id, code, name, resource_type, capacity, equipment, requires_approval, allowed_roles"
    )
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (resErr && isMissingTableError(resErr.message)) {
    return {
      migrationRequired: true,
      resources: [],
      bookings: [],
      timetable: [],
      canApprove: params.role === "admin",
      canImportTimetable: params.role === "admin" || params.role === "faculty",
    };
  }

  const [{ data: rawBookings }, { data: rawTimetable }, { data: profiles }] = await Promise.all([
    admin
      .from("bookings")
      .select(
        "id, resource_id, requester_id, title, purpose, starts_at, ends_at, status, rejection_reason, recurrence_group_id"
      )
      .order("starts_at", { ascending: true })
      .limit(200),
    admin
      .from("timetable_entries")
      .select("id, resource_id, weekday, start_time, end_time, course_code, section_name, faculty_name")
      .order("weekday", { ascending: true })
      .limit(300),
    admin.from("profiles").select("id, full_name"),
  ]);

  const resources: BookableResourceItem[] = (rawResources ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    resourceType: r.resource_type,
    capacity: r.capacity,
    equipment: r.equipment ?? [],
    requiresApproval: r.requires_approval,
    allowedRoles: r.allowed_roles ?? ["student", "faculty", "admin"],
  }));

  const resMap = new Map(resources.map((r) => [r.id, r]));
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const bookings: BookingItem[] = (rawBookings ?? [])
    .filter(
      (b) =>
        params.role === "admin" ||
        b.status === "approved" ||
        b.requester_id === params.userId
    )
    .map((b) => {
      const res = resMap.get(b.resource_id);
      return {
        id: b.id,
        resourceId: b.resource_id,
        resourceCode: res?.code ?? "ROOM",
        resourceName: res?.name ?? "Room",
        requesterId: b.requester_id,
        requesterName: profMap.get(b.requester_id) ?? "Campus User",
        title: b.title,
        purpose: b.purpose,
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        status: b.status,
        rejectionReason: b.rejection_reason,
        recurrenceGroupId: b.recurrence_group_id,
      };
    });

  const timetable: TimetableItem[] = (rawTimetable ?? []).map((t) => {
    const res = resMap.get(t.resource_id);
    return {
      id: t.id,
      resourceId: t.resource_id,
      resourceCode: res?.code ?? "ROOM",
      resourceName: res?.name ?? "Room",
      weekday: t.weekday,
      startTime: t.start_time.slice(0, 5),
      endTime: t.end_time.slice(0, 5),
      courseCode: t.course_code,
      sectionName: t.section_name,
      facultyName: t.faculty_name,
    };
  });

  return {
    migrationRequired: false,
    resources,
    bookings,
    timetable,
    canApprove: params.role === "admin",
    canImportTimetable: params.role === "admin" || params.role === "faculty",
  };
}
