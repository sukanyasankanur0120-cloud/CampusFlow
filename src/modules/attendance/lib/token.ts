import "server-only";

import crypto from "node:crypto";
import type { AttendanceTokenPayload } from "../types";

export const ATTENDANCE_WINDOW_SECONDS = 30;
export const ATTENDANCE_WINDOW_MS = ATTENDANCE_WINDOW_SECONDS * 1000;

function getSigningSecret(): string {
  const secret = process.env.APP_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "campusflow-dev-fallback-secret";
  return crypto.createHash("sha256").update(`attendance:${fallback}`).digest("hex");
}

function hmacSign(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function getTimeWindow(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / ATTENDANCE_WINDOW_MS);
}

export function signAttendanceToken(
  sessionId: string,
  nowMs: number = Date.now()
): {
  token: string;
  window: number;
  windowEndsAt: string;
  secondsRemaining: number;
} {
  const win = getTimeWindow(nowMs);
  const payload: AttendanceTokenPayload = { sid: sessionId, win, v: 1 };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = hmacSign(payloadB64);
  const windowEndMs = (win + 1) * ATTENDANCE_WINDOW_MS;
  return {
    token: `cfatt1.${payloadB64}.${sig}`,
    window: win,
    windowEndsAt: new Date(windowEndMs).toISOString(),
    secondsRemaining: Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000)),
  };
}

export function verifyAttendanceToken(
  token: string,
  nowMs: number = Date.now()
):
  | { valid: true; payload: AttendanceTokenPayload }
  | { valid: false; reason: string } {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "cfatt1") {
    return { valid: false, reason: "Unrecognized attendance QR format." };
  }

  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) {
    return { valid: false, reason: "Malformed attendance QR token." };
  }

  const expectedSig = hmacSign(payloadB64);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Invalid QR signature. Do not use altered codes." };
  }

  let parsed: AttendanceTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as AttendanceTokenPayload;
  } catch {
    return { valid: false, reason: "Corrupted attendance QR payload." };
  }

  if (parsed.v !== 1 || typeof parsed.sid !== "string" || typeof parsed.win !== "number") {
    return { valid: false, reason: "Invalid attendance QR payload fields." };
  }

  // Strictly accept ONLY current and immediately preceding 30-second window
  const currentWin = getTimeWindow(nowMs);
  if (parsed.win !== currentWin && parsed.win !== currentWin - 1) {
    return {
      valid: false,
      reason: "QR code expired. Screenshots expire after 30 seconds — scan the live screen.",
    };
  }

  return { valid: true, payload: parsed };
}

export function computeAttendancePercentage(attended: number, total: number): number {
  if (total <= 0) return 100;
  return Math.round((attended / total) * 1000) / 10;
}

export interface ParsedEnrollmentCsv {
  identifiers: string[];
  errors: Array<{ line: number; value: string; reason: string }>;
}

export function parseEnrollmentCsv(csvText: string): ParsedEnrollmentCsv {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const identifiers: string[] = [];
  const seen = new Set<string>();
  const errors: Array<{ line: number; value: string; reason: string }> = [];

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    // Skip header row if detected
    if (lineNo === 1 && /^(email|student_email|roll|roll_or_employee_id)/i.test(rawLine)) {
      return;
    }
    const firstCell = rawLine.split(",")[0]?.trim().replace(/^"|"$/g, "") ?? "";
    if (!firstCell) {
      errors.push({ line: lineNo, value: rawLine, reason: "Empty row." });
      return;
    }
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(firstCell);
    const isRoll = /^[A-Za-z0-9_-]{4,30}$/.test(firstCell);
    if (!isEmail && !isRoll) {
      errors.push({
        line: lineNo,
        value: firstCell,
        reason: "Must be a valid student email or roll ID (4-30 alphanumeric characters).",
      });
      return;
    }
    const key = firstCell.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      identifiers.push(firstCell);
    }
  });

  return { identifiers, errors };
}
