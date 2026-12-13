import type { BookableResourceItem, BookingItem, ResourceType, TimetableItem } from "../types";

export function generateWeeklyOccurrences(
  startsAtIso: string,
  endsAtIso: string,
  repeatWeeks: number
): Array<{ startsAt: string; endsAt: string }> {
  const start = new Date(startsAtIso);
  const end = new Date(endsAtIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return [];
  }
  const weeks = Math.max(1, Math.min(12, Math.floor(repeatWeeks)));
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  return Array.from({ length: weeks }, (_, idx) => ({
    startsAt: new Date(start.getTime() + idx * weekMs).toISOString(),
    endsAt: new Date(end.getTime() + idx * weekMs).toISOString(),
  }));
}

export interface ParsedTimetableRow {
  resourceCode: string;
  weekday: number;
  startTime: string;
  endTime: string;
  courseCode: string;
  sectionName: string;
  facultyName: string;
}

export function parseTimetableCsv(csvText: string): {
  rows: ParsedTimetableRow[];
  errors: Array<{ line: number; reason: string }>;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedTimetableRow[] = [];
  const errors: Array<{ line: number; reason: string }> = [];
  const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;

  lines.forEach((rawLine, idx) => {
    const line = idx + 1;
    if (line === 1 && /^resource_code/i.test(rawLine)) return;

    const cols = rawLine.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 5) {
      errors.push({
        line,
        reason: "Expected at least 5 columns: resource_code,weekday(1-7),start_time,end_time,course_code[,section,faculty]",
      });
      return;
    }

    const [resourceCode, weekdayStr, startTime, endTime, courseCode, sectionName = "Sec A", facultyName = ""] = cols;
    const weekday = Number(weekdayStr);
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
      errors.push({ line, reason: `Invalid weekday "${weekdayStr}" (use 1=Mon .. 7=Sun).` });
      return;
    }
    if (!timeRe.test(startTime ?? "") || !timeRe.test(endTime ?? "") || (endTime ?? "") <= (startTime ?? "")) {
      errors.push({ line, reason: `Invalid time range "${startTime}-${endTime}" (use HH:MM with end > start).` });
      return;
    }
    if (!resourceCode || !courseCode) {
      errors.push({ line, reason: "Missing resource_code or course_code." });
      return;
    }

    rows.push({
      resourceCode,
      weekday,
      startTime: startTime!,
      endTime: endTime!,
      courseCode,
      sectionName: sectionName || "Sec A",
      facultyName,
    });
  });

  return { rows, errors };
}

function toMinutes(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * Finds all resources free during [slotStart, slotEnd] by checking BOTH:
 * 1) Academic timetable entries on that weekday
 * 2) Active (approved or pending) bookings overlapping the interval
 */
export function findFreeResources(params: {
  resources: BookableResourceItem[];
  timetable: TimetableItem[];
  bookings: BookingItem[];
  slotStart: Date;
  slotEnd: Date;
  minCapacity?: number;
  resourceType?: ResourceType | "all";
}): BookableResourceItem[] {
  const jsDay = params.slotStart.getDay(); // 0=Sun..6=Sat
  const isoWeekday = jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun
  const slotStartMin = params.slotStart.getHours() * 60 + params.slotStart.getMinutes();
  const slotEndMin = params.slotEnd.getHours() * 60 + params.slotEnd.getMinutes();
  const startMs = params.slotStart.getTime();
  const endMs = params.slotEnd.getTime();

  return params.resources.filter((res) => {
    if (params.minCapacity && res.capacity < params.minCapacity) return false;
    if (params.resourceType && params.resourceType !== "all" && res.resourceType !== params.resourceType) {
      return false;
    }

    const timetableConflict = params.timetable.some((tt) => {
      if (tt.resourceId !== res.id || tt.weekday !== isoWeekday) return false;
      const ttStart = toMinutes(tt.startTime);
      const ttEnd = toMinutes(tt.endTime);
      return ttStart < slotEndMin && ttEnd > slotStartMin;
    });
    if (timetableConflict) return false;

    const bookingConflict = params.bookings.some((bk) => {
      if (bk.resourceId !== res.id) return false;
      if (bk.status !== "approved" && bk.status !== "pending") return false;
      const bStart = new Date(bk.startsAt).getTime();
      const bEnd = new Date(bk.endsAt).getTime();
      return bStart < endMs && bEnd > startMs;
    });
    return !bookingConflict;
  });
}
