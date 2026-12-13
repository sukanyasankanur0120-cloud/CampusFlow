import { z } from "zod";

export const createCourseSectionSchema = z.object({
  courseCode: z.string().trim().min(2).max(20).toUpperCase(),
  courseName: z.string().trim().min(3).max(120),
  sectionName: z.string().trim().min(1).max(30),
  academicTerm: z.string().trim().min(3).max(30).default("2026-27"),
  minAttendancePct: z.coerce.number().int().min(1).max(100).default(75),
});

export const createClassSessionSchema = z.object({
  sectionId: z.string().uuid("Select a valid course section."),
  locationId: z.string().uuid().optional().nullable(),
  topic: z.string().trim().max(160).optional(),
  durationMinutes: z.coerce.number().int().min(10).max(240).default(60),
  requireSingleDevice: z.boolean().default(true),
});

export const markAttendanceQrSchema = z.object({
  token: z.string().trim().min(16, "Invalid attendance QR token."),
  deviceFingerprint: z.string().trim().min(8).max(128).optional(),
});

export const manualOverrideAttendanceSchema = z.object({
  sessionId: z.string().uuid(),
  studentId: z.string().uuid(),
  status: z.enum(["present", "absent", "excused"]),
  reason: z.string().trim().min(5, "Provide a clear audit reason (min 5 characters).").max(300),
});

export const importEnrollmentsCsvSchema = z.object({
  sectionId: z.string().uuid(),
  csvText: z.string().trim().min(5, "Paste CSV rows with student emails or roll IDs.").max(100_000),
});
