import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  ATTENDANCE_WINDOW_MS,
  computeAttendancePercentage,
  parseEnrollmentCsv,
  signAttendanceToken,
  verifyAttendanceToken,
} from "@/modules/attendance/lib/token";

describe("Module A — Rotating 30s QR Attendance Token & Business Rules", () => {
  const sessionId = "22222222-2222-4222-8222-222222222222";

  it("accepts tokens from the current and immediately previous 30s window only", () => {
    process.env.APP_SECRET = "attendance-unit-test-secret-key-32-chars";
    const t0 = 1_760_000_000_000;
    const signed = signAttendanceToken(sessionId, t0);

    expect(signed.token.startsWith("cfatt1.")).toBe(true);
    // Same window -> valid
    const sameWin = verifyAttendanceToken(signed.token, t0 + 5_000);
    expect(sameWin.valid).toBe(true);
    if (sameWin.valid) expect(sameWin.payload.sid).toBe(sessionId);

    // Previous window (30s later) -> still valid (grace window for scanning right at rotation)
    const nextWin = verifyAttendanceToken(signed.token, t0 + ATTENDANCE_WINDOW_MS + 1_000);
    expect(nextWin.valid).toBe(true);

    // Two windows later (60s+) -> expired (blocks WhatsApp screenshot sharing)
    const expired = verifyAttendanceToken(signed.token, t0 + ATTENDANCE_WINDOW_MS * 2 + 1_000);
    expect(expired.valid).toBe(false);

    // Tampered signature -> rejected
    const tampered = verifyAttendanceToken(`${signed.token.slice(0, -4)}ZZZZ`, t0);
    expect(tampered.valid).toBe(false);
  });

  it("computes attendance percentages accurately", () => {
    expect(computeAttendancePercentage(0, 0)).toBe(100);
    expect(computeAttendancePercentage(3, 4)).toBe(75);
    expect(computeAttendancePercentage(2, 3)).toBe(66.7);
  });

  it("validates and deduplicates enrollment CSV rows with error reporting", () => {
    const csv = [
      "email",
      "student1@campusflow.edu",
      "23CSE014",
      "student1@campusflow.edu",
      "bad row !@#",
    ].join("\n");

    const result = parseEnrollmentCsv(csv);
    expect(result.identifiers).toEqual(["student1@campusflow.edu", "23CSE014"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.line).toBe(5);
  });
});
