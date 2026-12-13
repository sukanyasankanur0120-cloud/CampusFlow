import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import { computeAttendancePercentage } from "./lib/token";
import type {
  ClassSessionRow,
  CourseSectionSummary,
  SessionRosterEntry,
  StudentAttendanceHistoryItem,
  StudentCourseAttendanceSummary,
} from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface AttendanceWorkspaceData {
  migrationRequired: boolean;
  sections: CourseSectionSummary[];
  sessions: ClassSessionRow[];
  activeSessionRoster: SessionRosterEntry[];
  studentSummaries: StudentCourseAttendanceSummary[];
  studentHistory: StudentAttendanceHistoryItem[];
  locations: Array<{ id: string; code: string; name: string; building: string }>;
}

export async function getAttendanceWorkspaceData(params: {
  userId: string;
  role: UserRole;
  selectedSessionId?: string | null;
}): Promise<AttendanceWorkspaceData> {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: locRows } = await supabase
    .from("locations")
    .select("id, code, name, building")
    .eq("is_active", true)
    .order("building", { ascending: true })
    .limit(100);

  const locations = locRows ?? [];

  // Probe sections table cleanly
  const { data: rawSections, error: secErr } = await admin
    .from("sections")
    .select("id, course_id, name, faculty_id, academic_term, min_attendance_pct")
    .order("created_at", { ascending: false })
    .limit(100);

  if (secErr && isMissingTableError(secErr.message)) {
    return {
      migrationRequired: true,
      sections: [],
      sessions: [],
      activeSessionRoster: [],
      studentSummaries: [],
      studentHistory: [],
      locations,
    };
  }

  const allSections = rawSections ?? [];
  const [{ data: courses }, { data: enrollments }, { data: profiles }] = await Promise.all([
    admin.from("courses").select("id, code, name"),
    admin.from("enrollments").select("section_id, student_id"),
    admin.from("profiles").select("id, full_name, email, roll_or_employee_id"),
  ]);

  const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));
  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const enrollCountBySection = new Map<string, number>();
  for (const e of enrollments ?? []) {
    enrollCountBySection.set(e.section_id, (enrollCountBySection.get(e.section_id) ?? 0) + 1);
  }

  const visibleSections =
    params.role === "admin"
      ? allSections
      : params.role === "faculty"
        ? allSections.filter((s) => s.faculty_id === params.userId)
        : allSections.filter((s) =>
            (enrollments ?? []).some((e) => e.section_id === s.id && e.student_id === params.userId)
          );

  const sections: CourseSectionSummary[] = visibleSections.map((s) => {
    const course = courseMap.get(s.course_id);
    const faculty = profileMap.get(s.faculty_id);
    return {
      sectionId: s.id,
      courseId: s.course_id,
      courseCode: course?.code ?? "COURSE",
      courseName: course?.name ?? "Untitled Course",
      sectionName: s.name,
      academicTerm: s.academic_term,
      facultyId: s.faculty_id,
      facultyName: faculty?.full_name ?? "Faculty",
      minAttendancePct: s.min_attendance_pct,
      enrolledCount: enrollCountBySection.get(s.id) ?? 0,
    };
  });

  const visibleSectionIds = new Set(sections.map((s) => s.sectionId));
  const { data: rawSessions } = await admin
    .from("class_sessions")
    .select(
      "id, section_id, faculty_id, location_id, session_date, starts_at, ends_at, status, require_single_device, topic"
    )
    .order("starts_at", { ascending: false })
    .limit(100);

  const filteredSessions = (rawSessions ?? []).filter((cs) => visibleSectionIds.has(cs.section_id));
  const sessionIds = filteredSessions.map((cs) => cs.id);

  const { data: allRecords } = sessionIds.length
    ? await admin
        .from("attendance_records")
        .select("id, session_id, student_id, status, marked_at, marked_via, override_reason")
        .in("session_id", sessionIds)
    : { data: [] };

  const records = allRecords ?? [];
  const presentBySession = new Map<string, number>();
  for (const r of records) {
    if (r.status === "present" || r.status === "excused") {
      presentBySession.set(r.session_id, (presentBySession.get(r.session_id) ?? 0) + 1);
    }
  }

  const sectionMap = new Map(sections.map((s) => [s.sectionId, s]));
  const locMap = new Map(locations.map((l) => [l.id, `${l.building} · ${l.name}`]));

  const sessions: ClassSessionRow[] = filteredSessions.map((cs) => {
    const sec = sectionMap.get(cs.section_id);
    return {
      id: cs.id,
      sectionId: cs.section_id,
      courseCode: sec?.courseCode ?? "COURSE",
      courseName: sec?.courseName ?? "",
      sectionName: sec?.sectionName ?? "",
      locationLabel: cs.location_id ? (locMap.get(cs.location_id) ?? null) : null,
      sessionDate: cs.session_date,
      startsAt: cs.starts_at,
      endsAt: cs.ends_at,
      status: cs.status,
      requireSingleDevice: cs.require_single_device,
      topic: cs.topic,
      presentCount: presentBySession.get(cs.id) ?? 0,
      enrolledCount: sec?.enrolledCount ?? 0,
    };
  });

  // Active session roster for faculty/admin
  const targetSessionId =
    params.selectedSessionId ??
    sessions.find((s) => s.status === "open")?.id ??
    sessions[0]?.id ??
    null;

  let activeSessionRoster: SessionRosterEntry[] = [];
  if (targetSessionId && (params.role === "faculty" || params.role === "admin")) {
    const targetSession = sessions.find((s) => s.id === targetSessionId);
    if (targetSession) {
      const enrolledStudents = (enrollments ?? []).filter(
        (e) => e.section_id === targetSession.sectionId
      );
      const recordByStudent = new Map(
        records
          .filter((r) => r.session_id === targetSessionId)
          .map((r) => [r.student_id, r])
      );
      activeSessionRoster = enrolledStudents.map((e) => {
        const p = profileMap.get(e.student_id);
        const rec = recordByStudent.get(e.student_id);
        return {
          studentId: e.student_id,
          fullName: p?.full_name ?? "Student",
          email: p?.email ?? "",
          rollOrEmployeeId: p?.roll_or_employee_id ?? null,
          status: rec?.status ?? "unmarked",
          markedAt: rec?.marked_at ?? null,
          markedVia: rec?.marked_via ?? null,
          overrideReason: rec?.override_reason ?? null,
        };
      });
    }
  }

  // Student summaries & history
  let studentSummaries: StudentCourseAttendanceSummary[] = [];
  let studentHistory: StudentAttendanceHistoryItem[] = [];
  if (params.role === "student") {
    const myRecords = records.filter((r) => r.student_id === params.userId);
    const myRecordBySession = new Map(myRecords.map((r) => [r.session_id, r]));

    studentSummaries = sections.map((sec) => {
      const secSessions = sessions.filter((s) => s.sectionId === sec.sectionId);
      const attended = secSessions.filter((s) => {
        const rec = myRecordBySession.get(s.id);
        return rec && (rec.status === "present" || rec.status === "excused");
      }).length;
      const pct = computeAttendancePercentage(attended, secSessions.length);
      return {
        sectionId: sec.sectionId,
        courseCode: sec.courseCode,
        courseName: sec.courseName,
        sectionName: sec.sectionName,
        facultyName: sec.facultyName,
        minAttendancePct: sec.minAttendancePct,
        totalSessions: secSessions.length,
        attendedSessions: attended,
        percentage: pct,
        isBelowThreshold: secSessions.length > 0 && pct < sec.minAttendancePct,
      };
    });

    studentHistory = myRecords
      .map((r) => {
        const sess = sessions.find((s) => s.id === r.session_id);
        if (!sess) return null;
        return {
          id: r.id,
          sessionId: r.session_id,
          sessionDate: sess.sessionDate,
          courseCode: sess.courseCode,
          courseName: sess.courseName,
          sectionName: sess.sectionName,
          topic: sess.topic,
          status: r.status,
          markedAt: r.marked_at,
          markedVia: r.marked_via,
        };
      })
      .filter((x): x is StudentAttendanceHistoryItem => x !== null)
      .sort((a, b) => b.markedAt.localeCompare(a.markedAt));
  }

  return {
    migrationRequired: false,
    sections,
    sessions,
    activeSessionRoster,
    studentSummaries,
    studentHistory,
    locations,
  };
}
