"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/server/audit/log";
import {
  createClassSessionSchema,
  createCourseSectionSchema,
  importEnrollmentsCsvSchema,
  manualOverrideAttendanceSchema,
  markAttendanceQrSchema,
} from "./schemas";
import {
  parseEnrollmentCsv,
  signAttendanceToken,
  verifyAttendanceToken,
} from "./lib/token";

export async function createCourseSectionAction(input: {
  courseCode: string;
  courseName: string;
  sectionName: string;
  academicTerm?: string;
  minAttendancePct?: number;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only faculty or admins can create course sections." };
  }

  const parsed = createCourseSectionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid course details." };
  }

  const admin = createAdminClient();
  const { data: course, error: courseErr } = await admin
    .from("courses")
    .upsert(
      {
        code: parsed.data.courseCode,
        name: parsed.data.courseName,
        department_id: ctx.profile.department_id,
        is_seed: false,
      },
      { onConflict: "code" }
    )
    .select("id")
    .single();

  if (courseErr || !course) {
    return { ok: false, error: courseErr?.message ?? "Failed to create course." };
  }

  const { data: section, error: secErr } = await admin
    .from("sections")
    .insert({
      course_id: course.id,
      name: parsed.data.sectionName,
      faculty_id: ctx.userId,
      academic_term: parsed.data.academicTerm,
      min_attendance_pct: parsed.data.minAttendancePct,
      is_seed: false,
    })
    .select("id")
    .single();

  if (secErr || !section) {
    return { ok: false, error: secErr?.message ?? "Failed to create section." };
  }

  revalidatePath("/attendance");
  return { ok: true, sectionId: section.id };
}

export async function createClassSessionAction(input: {
  sectionId: string;
  locationId?: string | null;
  topic?: string;
  durationMinutes?: number;
  requireSingleDevice?: boolean;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only faculty or admins can start class sessions." };
  }

  const parsed = createClassSessionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid session fields." };
  }

  const admin = createAdminClient();
  const { data: section } = await admin
    .from("sections")
    .select("id, faculty_id")
    .eq("id", parsed.data.sectionId)
    .maybeSingle();

  if (!section) return { ok: false, error: "Section not found." };
  if (ctx.profile.role === "faculty" && section.faculty_id !== ctx.userId) {
    return { ok: false, error: "You can only start sessions for your own sections." };
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + parsed.data.durationMinutes * 60 * 1000);

  const { data: session, error } = await admin
    .from("class_sessions")
    .insert({
      section_id: section.id,
      faculty_id: ctx.userId,
      location_id: parsed.data.locationId || null,
      session_date: startsAt.toISOString().slice(0, 10),
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      status: "open",
      require_single_device: parsed.data.requireSingleDevice,
      topic: parsed.data.topic || null,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !session) {
    return { ok: false, error: error?.message ?? "Failed to create class session." };
  }

  revalidatePath("/attendance");
  return { ok: true, sessionId: session.id };
}

export async function getRotatingSessionQrAction(sessionId: string) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false as const, error: "Unauthorized." };
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("class_sessions")
    .select("id, faculty_id, status")
    .eq("id", sessionId)
    .maybeSingle();

  if (!session) return { ok: false as const, error: "Session not found." };
  if (ctx.profile.role === "faculty" && session.faculty_id !== ctx.userId) {
    return { ok: false as const, error: "Forbidden." };
  }
  if (session.status !== "open") {
    return { ok: false as const, error: "Session is closed." };
  }

  const signed = signAttendanceToken(session.id);
  const qrDataUrl = await QRCode.toDataURL(signed.token, {
    width: 320,
    margin: 2,
    color: { dark: "#101828", light: "#FFFFFF" },
  });

  return {
    ok: true as const,
    token: signed.token,
    qrDataUrl,
    windowEndsAt: signed.windowEndsAt,
    secondsRemaining: signed.secondsRemaining,
  };
}

export async function closeClassSessionAction(sessionId: string) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false, error: "Unauthorized." };
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("class_sessions")
    .select("id, faculty_id, status")
    .eq("id", sessionId)
    .maybeSingle();

  if (!session) return { ok: false, error: "Session not found." };
  if (ctx.profile.role === "faculty" && session.faculty_id !== ctx.userId) {
    return { ok: false, error: "Forbidden." };
  }

  const { error } = await admin
    .from("class_sessions")
    .update({ status: "closed", closed_at: new Date().toISOString() })
    .eq("id", sessionId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/attendance");
  return { ok: true };
}

export async function markAttendanceViaQrAction(input: {
  token: string;
  deviceFingerprint?: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "student") {
    return { ok: false, error: "Only enrolled students can mark attendance via QR." };
  }

  const parsed = markAttendanceQrSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid QR payload." };
  }

  const verified = verifyAttendanceToken(parsed.data.token);
  if (!verified.valid) {
    return { ok: false, error: verified.reason };
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("class_sessions")
    .select("id, section_id, status, ends_at, require_single_device")
    .eq("id", verified.payload.sid)
    .maybeSingle();

  if (!session) return { ok: false, error: "Class session not found." };
  if (session.status !== "open" || new Date(session.ends_at).getTime() < Date.now()) {
    return { ok: false, error: "This attendance session is closed or has ended." };
  }

  // Verify student enrollment in this section
  const { data: enrollment } = await admin
    .from("enrollments")
    .select("id")
    .eq("section_id", session.section_id)
    .eq("student_id", ctx.userId)
    .maybeSingle();

  if (!enrollment) {
    return { ok: false, error: "You are not enrolled in this course section." };
  }

  // Check duplicate marking
  const { data: existing } = await admin
    .from("attendance_records")
    .select("id")
    .eq("session_id", session.id)
    .eq("student_id", ctx.userId)
    .maybeSingle();

  if (existing) {
    return { ok: false, error: "Attendance already recorded for this session." };
  }

  // Optional one-device-per-session check
  if (session.require_single_device && parsed.data.deviceFingerprint) {
    const { data: sameDevice } = await admin
      .from("attendance_records")
      .select("id, student_id")
      .eq("session_id", session.id)
      .eq("device_fingerprint", parsed.data.deviceFingerprint)
      .neq("student_id", ctx.userId)
      .maybeSingle();

    if (sameDevice) {
      return {
        ok: false,
        error:
          "This browser/device was already used to mark another student's attendance in this session.",
      };
    }
  }

  const { error } = await admin.from("attendance_records").insert({
    session_id: session.id,
    student_id: ctx.userId,
    status: "present",
    marked_via: "qr",
    device_fingerprint: parsed.data.deviceFingerprint ?? null,
    is_seed: false,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath("/attendance");
  return { ok: true, message: "Attendance marked Present!" };
}

export async function manualOverrideAttendanceAction(input: {
  sessionId: string;
  studentId: string;
  status: "present" | "absent" | "excused";
  reason: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only faculty or admins can override attendance." };
  }

  const parsed = manualOverrideAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid override input." };
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("class_sessions")
    .select("id, faculty_id")
    .eq("id", parsed.data.sessionId)
    .maybeSingle();

  if (!session) return { ok: false, error: "Session not found." };
  if (ctx.profile.role === "faculty" && session.faculty_id !== ctx.userId) {
    return { ok: false, error: "You can only override attendance for your own sessions." };
  }

  const { error } = await admin.from("attendance_records").upsert(
    {
      session_id: parsed.data.sessionId,
      student_id: parsed.data.studentId,
      status: parsed.data.status,
      marked_via: "manual_override",
      override_reason: parsed.data.reason,
      overridden_by: ctx.userId,
      marked_at: new Date().toISOString(),
      is_seed: false,
    },
    { onConflict: "session_id,student_id" }
  );

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: "attendance_manual_override",
    entityType: "attendance_record",
    entityId: parsed.data.sessionId,
    newData: {
      student_id: parsed.data.studentId,
      status: parsed.data.status,
      reason: parsed.data.reason,
    },
  });

  await admin.from("notifications").insert({
    user_id: parsed.data.studentId,
    type: "status_changed",
    title: "Attendance Updated by Faculty",
    message: `Your attendance was manually marked "${parsed.data.status}" (${parsed.data.reason}).`,
    link: "/attendance",
    is_seed: false,
  });

  revalidatePath("/attendance");
  return { ok: true };
}

export async function importEnrollmentsCsvAction(input: {
  sectionId: string;
  csvText: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "faculty" && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only faculty or admins can enroll students." };
  }

  const parsed = importEnrollmentsCsvSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid CSV input." };
  }

  const csvResult = parseEnrollmentCsv(parsed.data.csvText);
  if (csvResult.identifiers.length === 0) {
    return {
      ok: false,
      error: "No valid student emails or roll IDs found in CSV.",
      errors: csvResult.errors,
    };
  }

  const admin = createAdminClient();
  const { data: students } = await admin
    .from("profiles")
    .select("id, email, roll_or_employee_id")
    .eq("role", "student");

  const byKey = new Map<string, string>();
  for (const st of students ?? []) {
    byKey.set(st.email.toLowerCase(), st.id);
    if (st.roll_or_employee_id) {
      byKey.set(st.roll_or_employee_id.toLowerCase(), st.id);
    }
  }

  let enrolled = 0;
  const unmatched: string[] = [];
  for (const idf of csvResult.identifiers) {
    const studentId = byKey.get(idf.toLowerCase());
    if (!studentId) {
      unmatched.push(idf);
      continue;
    }
    const { error } = await admin.from("enrollments").upsert(
      {
        section_id: parsed.data.sectionId,
        student_id: studentId,
        enrolled_by: ctx.userId,
        is_seed: false,
      },
      { onConflict: "section_id,student_id" }
    );
    if (!error) enrolled += 1;
  }

  revalidatePath("/attendance");
  return {
    ok: true,
    enrolled,
    unmatched,
    parseErrors: csvResult.errors,
  };
}
