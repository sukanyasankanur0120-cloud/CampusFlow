export type AttendanceStatus = "present" | "absent" | "excused";
export type SessionStatus = "open" | "closed";

export interface CourseSectionSummary {
  sectionId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  sectionName: string;
  academicTerm: string;
  facultyId: string;
  facultyName: string;
  minAttendancePct: number;
  enrolledCount: number;
}

export interface ClassSessionRow {
  id: string;
  sectionId: string;
  courseCode: string;
  courseName: string;
  sectionName: string;
  locationLabel: string | null;
  sessionDate: string;
  startsAt: string;
  endsAt: string;
  status: SessionStatus;
  requireSingleDevice: boolean;
  topic: string | null;
  presentCount: number;
  enrolledCount: number;
}

export interface SessionRosterEntry {
  studentId: string;
  fullName: string;
  email: string;
  rollOrEmployeeId: string | null;
  status: AttendanceStatus | "unmarked";
  markedAt: string | null;
  markedVia: "qr" | "manual_override" | null;
  overrideReason: string | null;
}

export interface StudentCourseAttendanceSummary {
  sectionId: string;
  courseCode: string;
  courseName: string;
  sectionName: string;
  facultyName: string;
  minAttendancePct: number;
  totalSessions: number;
  attendedSessions: number;
  percentage: number;
  isBelowThreshold: boolean;
}

export interface StudentAttendanceHistoryItem {
  id: string;
  sessionId: string;
  sessionDate: string;
  courseCode: string;
  courseName: string;
  sectionName: string;
  topic: string | null;
  status: AttendanceStatus;
  markedAt: string;
  markedVia: "qr" | "manual_override";
}

export interface AttendanceTokenPayload {
  sid: string; // class_sessions.id
  win: number; // Math.floor(nowMs / 30000)
  v: 1;
}
