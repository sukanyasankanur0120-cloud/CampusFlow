"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createBookingSchema,
  importTimetableCsvSchema,
  reviewBookingSchema,
} from "./schemas";
import { generateWeeklyOccurrences, parseTimetableCsv } from "./lib/schedule";

export async function createBookingAction(input: {
  resourceId: string;
  title: string;
  purpose?: string;
  startsAt: string;
  endsAt: string;
  repeatWeeks?: number;
}) {
  const ctx = await requireAuth();
  if (!["student", "faculty", "admin"].includes(ctx.profile.role)) {
    return { ok: false, error: "Your role is not permitted to book rooms." };
  }

  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid booking fields." };
  }

  const occurrences = generateWeeklyOccurrences(
    parsed.data.startsAt,
    parsed.data.endsAt,
    parsed.data.repeatWeeks
  );
  if (occurrences.length === 0) {
    return { ok: false, error: "End time must be after start time." };
  }

  const admin = createAdminClient();
  const { data: resource } = await admin
    .from("bookable_resources")
    .select("id, name, requires_approval, allowed_roles")
    .eq("id", parsed.data.resourceId)
    .maybeSingle();

  if (!resource) return { ok: false, error: "Room/lab not found." };
  if (!resource.allowed_roles.includes(ctx.profile.role)) {
    return { ok: false, error: `Role "${ctx.profile.role}" cannot book ${resource.name}.` };
  }

  const initialStatus =
    !resource.requires_approval || ctx.profile.role === "admin" ? "approved" : "pending";
  const recurrenceGroupId = occurrences.length > 1 ? crypto.randomUUID() : null;

  const rows = occurrences.map((occ) => ({
    resource_id: resource.id,
    requester_id: ctx.userId,
    title: parsed.data.title,
    purpose: parsed.data.purpose,
    starts_at: occ.startsAt,
    ends_at: occ.endsAt,
    status: initialStatus as "pending" | "approved",
    approved_by: initialStatus === "approved" ? ctx.userId : null,
    recurrence_group_id: recurrenceGroupId,
    is_seed: false,
  }));

  const { error } = await admin.from("bookings").insert(rows);
  if (error) {
    if (
      error.code === "23P01" ||
      error.code === "40P01" ||
      /bookings_no_overlap_active|conflicting key|deadlock/i.test(error.message)
    ) {
      return {
        ok: false,
        error:
          "Double-booking blocked by database constraint: one or more requested slots overlap an existing active booking.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/bookings");
  return { ok: true, count: rows.length, status: initialStatus };
}

export async function reviewBookingAction(input: {
  bookingId: string;
  decision: "approved" | "rejected";
  reason?: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin") {
    return { ok: false, error: "Only admins can approve or reject bookings." };
  }

  const parsed = reviewBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid review input." };
  }
  if (parsed.data.decision === "rejected" && (!parsed.data.reason || parsed.data.reason.length < 3)) {
    return { ok: false, error: "Provide a rejection reason." };
  }

  const admin = createAdminClient();
  const { data: booking } = await admin
    .from("bookings")
    .select("id, requester_id, title")
    .eq("id", parsed.data.bookingId)
    .maybeSingle();

  if (!booking) return { ok: false, error: "Booking not found." };

  const { error } = await admin
    .from("bookings")
    .update({
      status: parsed.data.decision,
      rejection_reason: parsed.data.decision === "rejected" ? parsed.data.reason ?? null : null,
      approved_by: ctx.userId,
    })
    .eq("id", booking.id);

  if (error) return { ok: false, error: error.message };

  await admin.from("notifications").insert({
    user_id: booking.requester_id,
    type: "booking_status",
    title: `Room Booking ${parsed.data.decision === "approved" ? "Approved" : "Rejected"}`,
    message:
      parsed.data.decision === "approved"
        ? `Your booking "${booking.title}" has been approved.`
        : `Your booking "${booking.title}" was rejected: ${parsed.data.reason}`,
    link: "/bookings",
    is_seed: false,
  });

  revalidatePath("/bookings");
  return { ok: true };
}

export async function cancelBookingAction(bookingId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();

  const { data: booking } = await admin
    .from("bookings")
    .select("id, requester_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking) return { ok: false, error: "Booking not found." };
  if (booking.requester_id !== ctx.userId && ctx.profile.role !== "admin") {
    return { ok: false, error: "You can only cancel your own bookings." };
  }

  const { error } = await admin
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("id", booking.id);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/bookings");
  return { ok: true };
}

export async function importTimetableCsvAction(csvText: string) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin" && ctx.profile.role !== "faculty") {
    return { ok: false, error: "Only faculty or admins can upload the timetable." };
  }

  const parsed = importTimetableCsvSchema.safeParse({ csvText });
  if (!parsed.success) return { ok: false, error: "Provide valid timetable CSV content." };

  const { rows, errors } = parseTimetableCsv(parsed.data.csvText);
  if (rows.length === 0) {
    return { ok: false, error: "No valid timetable rows found.", errors };
  }

  const admin = createAdminClient();
  const { data: resources } = await admin.from("bookable_resources").select("id, code");
  const codeMap = new Map((resources ?? []).map((r) => [r.code.toLowerCase(), r.id]));

  const toInsert: Array<{
    resource_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
    course_code: string;
    section_name: string;
    faculty_name: string;
    is_seed: boolean;
  }> = [];
  const unmatchedCodes: string[] = [];

  for (const r of rows) {
    const resourceId = codeMap.get(r.resourceCode.toLowerCase());
    if (!resourceId) {
      unmatchedCodes.push(r.resourceCode);
      continue;
    }
    toInsert.push({
      resource_id: resourceId,
      weekday: r.weekday,
      start_time: r.startTime,
      end_time: r.endTime,
      course_code: r.courseCode,
      section_name: r.sectionName,
      faculty_name: r.facultyName,
      is_seed: false,
    });
  }

  if (toInsert.length > 0) {
    const { error } = await admin.from("timetable_entries").insert(toInsert);
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/bookings");
  return { ok: true, imported: toInsert.length, unmatchedCodes, errors };
}
