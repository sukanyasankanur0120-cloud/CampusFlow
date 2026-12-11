import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  isSlaBreached,
  isTerminalStatus,
} from "@/lib/workflow/state-machine";
import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
} from "@/types/domain";

export type TimeGranularity = "daily" | "weekly" | "monthly";

export interface AnalyticsComplaintRow {
  id: string;
  ticket_id: string;
  title: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  location_id: string;
  department_id: string | null;
  ai_suggested_category: ComplaintCategory | null;
  ai_suggested_priority: ComplaintPriority | null;
  sla_due_at: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface AnalyticsAssignmentRow {
  complaint_id: string;
  staff_id: string;
  is_active: boolean;
  status: string;
}

export interface AnalyticsFeedbackRow {
  complaint_id: string;
  rating: number;
  created_at: string;
}

export interface AnalyticsHistoryRow {
  complaint_id: string;
  to_status: ComplaintStatus;
}

export interface AnalyticsDepartmentRef {
  id: string;
  code: string;
  name: string;
}

export interface AnalyticsLocationRef {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
}

export interface AnalyticsStaffRef {
  id: string;
  full_name: string;
  department_id: string | null;
}

export interface RecurringProblemItem {
  key: string;
  locationId: string;
  locationCode: string;
  locationName: string;
  building: string;
  room: string;
  category: ComplaintCategory;
  categoryLabel: string;
  count30d: number;
  openCount: number;
  latestAt: string;
  suggestedAction: string;
}

export interface AnalyticsBundle {
  kpis: {
    total: number;
    open: number;
    resolved: number;
    slaCompliancePct: number | null;
    avgResolutionHours: number | null;
    reopenRatePct: number;
    avgSatisfaction: number | null;
    feedbackCount: number;
    aiCategoryAccuracyPct: number | null;
    aiTrackedCount: number;
  };
  overTime: Array<{ bucket: string; total: number; resolved: number }>;
  statusDistribution: Array<{ status: ComplaintStatus; label: string; count: number }>;
  categoryDistribution: Array<{ category: ComplaintCategory; label: string; count: number }>;
  priorityBreakdown: Array<{ priority: ComplaintPriority; label: string; count: number }>;
  departmentPerformance: Array<{
    departmentId: string;
    code: string;
    name: string;
    total: number;
    open: number;
    resolved: number;
    avgResolutionHours: number | null;
    slaCompliancePct: number | null;
    reopenRatePct: number;
  }>;
  staffPerformance: Array<{
    staffId: string;
    fullName: string;
    departmentName: string;
    activeAssigned: number;
    completed: number;
    avgResolutionHours: number | null;
    avgSatisfaction: number | null;
  }>;
  locationLeaderboard: Array<{
    locationId: string;
    code: string;
    name: string;
    building: string;
    floor: string;
    room: string;
    total: number;
    open: number;
    topCategory: string;
  }>;
  recurringProblems: RecurringProblemItem[];
  peakHours: Array<{ hour: string; count: number }>;
  peakWeekdays: Array<{ day: string; count: number }>;
  satisfactionTrend: Array<{ bucket: string; avgRating: number; responses: number }>;
  backlogAging: Array<{ bucket: "0-2d" | "3-7d" | "8-14d" | "15d+"; count: number }>;
}

const RECURRING_ACTION_HINTS: Record<ComplaintCategory, string> = {
  electrical: "Schedule a full circuit load & panel inspection for this room.",
  plumbing: "Inspect main supply valves, traps, and drainage lines for recurring leaks.",
  it_network: "Audit Wi-Fi AP density, switch ports, and cabling in this zone.",
  cleanliness: "Increase daily housekeeping frequency and restocking checks here.",
  furniture: "Conduct a batch furniture safety audit and replace aging units.",
  hvac: "Perform preventive HVAC coil/compressor servicing and drainage flush.",
  safety_security: "Escalate immediately to Campus Security for permanent hardware fix.",
  hostel: "Coordinate with Hostel Warden for preventive wing-wide maintenance.",
  academic_infra: "Inspect AV/projector rack and schedule preventive lab calibration.",
  other: "Review repeated incident notes and assign an estate supervisor walk-through.",
};

function formatTimeBucket(date: Date, granularity: TimeGranularity): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (granularity === "monthly") return `${y}-${m}`;
  if (granularity === "daily") return `${y}-${m}-${d}`;
  // Weekly: ISO Monday start date
  const day = date.getUTCDay();
  const diff = (day + 6) % 7;
  const monday = new Date(Date.UTC(y, date.getUTCMonth(), date.getUTCDate() - diff));
  return `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, "0")}-${String(monday.getUTCDate()).padStart(2, "0")}`;
}

export function computeAnalyticsBundle(input: {
  complaints: AnalyticsComplaintRow[];
  assignments: AnalyticsAssignmentRow[];
  feedback: AnalyticsFeedbackRow[];
  reopenedHistory: AnalyticsHistoryRow[];
  departments: AnalyticsDepartmentRef[];
  locations: AnalyticsLocationRef[];
  staff: AnalyticsStaffRef[];
  granularity: TimeGranularity;
  now?: Date;
}): AnalyticsBundle {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;

  const deptMap = new Map(input.departments.map((d) => [d.id, d]));
  const locMap = new Map(input.locations.map((l) => [l.id, l]));
  const complaintMap = new Map(input.complaints.map((c) => [c.id, c]));
  const feedbackByComplaint = new Map(input.feedback.map((f) => [f.complaint_id, f]));
  const reopenedComplaintIds = new Set(
    input.reopenedHistory
      .filter((h) => h.to_status === "reopened")
      .map((h) => h.complaint_id)
  );
  for (const c of input.complaints) {
    if (c.status === "reopened") reopenedComplaintIds.add(c.id);
  }

  // 1. Overall KPIs
  const total = input.complaints.length;
  const openList = input.complaints.filter((c) => !isTerminalStatus(c.status));
  const resolvedList = input.complaints.filter((c) =>
    ["resolved", "verified", "closed"].includes(c.status)
  );

  const durations = resolvedList
    .filter((c) => c.resolved_at)
    .map(
      (c) =>
        (new Date(c.resolved_at!).getTime() - new Date(c.created_at).getTime()) /
        (1000 * 60 * 60)
    )
    .filter((h) => h >= 0);

  const avgResolutionHours =
    durations.length > 0
      ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1))
      : null;

  const slaEligible = input.complaints.filter(
    (c) => c.sla_due_at !== null && c.status !== "rejected"
  );
  const slaWithinTarget = slaEligible.filter((c) => !isSlaBreached(c, now)).length;
  const slaCompliancePct =
    slaEligible.length > 0
      ? Number(((slaWithinTarget / slaEligible.length) * 100).toFixed(1))
      : null;

  const reopenedCount = input.complaints.filter((c) =>
    reopenedComplaintIds.has(c.id)
  ).length;
  const reopenRatePct =
    total > 0 ? Number(((reopenedCount / total) * 100).toFixed(1)) : 0;

  const relevantFeedback = input.feedback.filter((f) =>
    complaintMap.has(f.complaint_id)
  );
  const avgSatisfaction =
    relevantFeedback.length > 0
      ? Number(
          (
            relevantFeedback.reduce((sum, f) => sum + f.rating, 0) /
            relevantFeedback.length
          ).toFixed(2)
        )
      : null;

  const aiTracked = input.complaints.filter((c) => c.ai_suggested_category !== null);
  const aiMatched = aiTracked.filter(
    (c) => c.ai_suggested_category === c.category
  ).length;
  const aiCategoryAccuracyPct =
    aiTracked.length > 0
      ? Number(((aiMatched / aiTracked.length) * 100).toFixed(1))
      : null;

  // 2. Over time
  const overTimeMap = new Map<string, { total: number; resolved: number }>();
  for (const c of input.complaints) {
    const key = formatTimeBucket(new Date(c.created_at), input.granularity);
    const cur = overTimeMap.get(key) ?? { total: 0, resolved: 0 };
    cur.total += 1;
    if (["resolved", "verified", "closed"].includes(c.status)) cur.resolved += 1;
    overTimeMap.set(key, cur);
  }
  const overTime = Array.from(overTimeMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, vals]) => ({ bucket, ...vals }));

  // 3. Distributions
  const statusCounts = new Map<ComplaintStatus, number>();
  const categoryCounts = new Map<ComplaintCategory, number>();
  const priorityCounts = new Map<ComplaintPriority, number>();

  for (const c of input.complaints) {
    statusCounts.set(c.status, (statusCounts.get(c.status) ?? 0) + 1);
    categoryCounts.set(c.category, (categoryCounts.get(c.category) ?? 0) + 1);
    priorityCounts.set(c.priority, (priorityCounts.get(c.priority) ?? 0) + 1);
  }

  const statusDistribution = (
    Object.keys(STATUS_LABELS) as ComplaintStatus[]
  )
    .map((status) => ({
      status,
      label: STATUS_LABELS[status],
      count: statusCounts.get(status) ?? 0,
    }))
    .filter((s) => s.count > 0);

  const categoryDistribution = (
    Object.keys(CATEGORY_LABELS) as ComplaintCategory[]
  )
    .map((category) => ({
      category,
      label: CATEGORY_LABELS[category],
      count: categoryCounts.get(category) ?? 0,
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  const priorityBreakdown = (
    ["critical", "high", "medium", "low"] as ComplaintPriority[]
  ).map((priority) => ({
    priority,
    label: PRIORITY_LABELS[priority],
    count: priorityCounts.get(priority) ?? 0,
  }));

  // 4. Department Performance
  const deptBuckets = new Map<string, AnalyticsComplaintRow[]>();
  for (const c of input.complaints) {
    if (!c.department_id) continue;
    const arr = deptBuckets.get(c.department_id) ?? [];
    arr.push(c);
    deptBuckets.set(c.department_id, arr);
  }
  const departmentPerformance = input.departments
    .map((dept) => {
      const list = deptBuckets.get(dept.id) ?? [];
      const open = list.filter((c) => !isTerminalStatus(c.status)).length;
      const res = list.filter((c) =>
        ["resolved", "verified", "closed"].includes(c.status)
      );
      const durs = res
        .filter((c) => c.resolved_at)
        .map(
          (c) =>
            (new Date(c.resolved_at!).getTime() - new Date(c.created_at).getTime()) /
            (1000 * 60 * 60)
        )
        .filter((h) => h >= 0);
      const elig = list.filter((c) => c.sla_due_at && c.status !== "rejected");
      const within = elig.filter((c) => !isSlaBreached(c, now)).length;
      const reop = list.filter((c) => reopenedComplaintIds.has(c.id)).length;
      return {
        departmentId: dept.id,
        code: dept.code,
        name: dept.name,
        total: list.length,
        open,
        resolved: res.length,
        avgResolutionHours:
          durs.length > 0
            ? Number((durs.reduce((a, b) => a + b, 0) / durs.length).toFixed(1))
            : null,
        slaCompliancePct:
          elig.length > 0 ? Number(((within / elig.length) * 100).toFixed(1)) : null,
        reopenRatePct:
          list.length > 0 ? Number(((reop / list.length) * 100).toFixed(1)) : 0,
      };
    })
    .filter((d) => d.total > 0)
    .sort((a, b) => b.total - a.total);

  // 5. Staff Performance
  const activeAssignByStaff = new Map<string, AnalyticsComplaintRow[]>();
  for (const a of input.assignments) {
    if (!a.is_active) continue;
    const comp = complaintMap.get(a.complaint_id);
    if (!comp) continue;
    const arr = activeAssignByStaff.get(a.staff_id) ?? [];
    arr.push(comp);
    activeAssignByStaff.set(a.staff_id, arr);
  }
  const staffPerformance = input.staff
    .map((member) => {
      const list = activeAssignByStaff.get(member.id) ?? [];
      const activeAssigned = list.filter((c) => !isTerminalStatus(c.status)).length;
      const completedRows = list.filter((c) =>
        ["resolved", "verified", "closed"].includes(c.status)
      );
      const durs = completedRows
        .filter((c) => c.resolved_at)
        .map(
          (c) =>
            (new Date(c.resolved_at!).getTime() - new Date(c.created_at).getTime()) /
            (1000 * 60 * 60)
        )
        .filter((h) => h >= 0);
      const ratings = completedRows
        .map((c) => feedbackByComplaint.get(c.id)?.rating)
        .filter((r): r is number => typeof r === "number");
      return {
        staffId: member.id,
        fullName: member.full_name,
        departmentName: member.department_id
          ? (deptMap.get(member.department_id)?.name ?? "Operations")
          : "Operations",
        activeAssigned,
        completed: completedRows.length,
        avgResolutionHours:
          durs.length > 0
            ? Number((durs.reduce((a, b) => a + b, 0) / durs.length).toFixed(1))
            : null,
        avgSatisfaction:
          ratings.length > 0
            ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
            : null,
      };
    })
    .sort((a, b) => b.completed - a.completed || b.activeAssigned - a.activeAssigned);

  // 6. Location Leaderboard
  const locBuckets = new Map<string, AnalyticsComplaintRow[]>();
  for (const c of input.complaints) {
    const arr = locBuckets.get(c.location_id) ?? [];
    arr.push(c);
    locBuckets.set(c.location_id, arr);
  }
  const locationLeaderboard = Array.from(locBuckets.entries())
    .map(([locId, list]) => {
      const loc = locMap.get(locId);
      const catCounts = new Map<ComplaintCategory, number>();
      for (const item of list) {
        catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
      }
      const topCat =
        Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "other";
      return {
        locationId: locId,
        code: loc?.code ?? "—",
        name: loc?.name ?? "Unknown Location",
        building: loc?.building ?? "—",
        floor: loc?.floor ?? "—",
        room: loc?.room ?? "—",
        total: list.length,
        open: list.filter((c) => !isTerminalStatus(c.status)).length,
        topCategory: CATEGORY_LABELS[topCat],
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  // 7. Recurring Problems (3+ non-rejected complaints in last 30 days at same location+category)
  const recurringMap = new Map<string, AnalyticsComplaintRow[]>();
  for (const c of input.complaints) {
    if (c.status === "rejected") continue;
    if (new Date(c.created_at).getTime() < thirtyDaysAgoMs) continue;
    const key = `${c.location_id}::${c.category}`;
    const arr = recurringMap.get(key) ?? [];
    arr.push(c);
    recurringMap.set(key, arr);
  }
  const recurringProblems: RecurringProblemItem[] = Array.from(recurringMap.entries())
    .filter(([, list]) => list.length >= 3)
    .map(([key, list]) => {
      const sample = list[0]!;
      const loc = locMap.get(sample.location_id);
      const latestAt = list.reduce(
        (max, cur) => (cur.created_at > max ? cur.created_at : max),
        sample.created_at
      );
      return {
        key,
        locationId: sample.location_id,
        locationCode: loc?.code ?? "—",
        locationName: loc?.name ?? "Unknown Location",
        building: loc?.building ?? "—",
        room: loc?.room ?? "—",
        category: sample.category,
        categoryLabel: CATEGORY_LABELS[sample.category],
        count30d: list.length,
        openCount: list.filter((c) => !isTerminalStatus(c.status)).length,
        latestAt,
        suggestedAction: RECURRING_ACTION_HINTS[sample.category],
      };
    })
    .sort((a, b) => b.count30d - a.count30d);

  // 8. Peak Hours (0–23) & Weekdays (Mon–Sun)
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const weekdayCounts = Array.from({ length: 7 }, () => 0);
  for (const c of input.complaints) {
    const dt = new Date(c.created_at);
    const h = dt.getUTCHours();
    hourCounts[h] = (hourCounts[h] ?? 0) + 1;
    const wd = (dt.getUTCDay() + 6) % 7;
    weekdayCounts[wd] = (weekdayCounts[wd] ?? 0) + 1;
  }
  const peakHours = hourCounts.map((count, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    count,
  }));
  const peakWeekdays = weekdayNames.map((day, idx) => ({
    day,
    count: weekdayCounts[idx] ?? 0,
  }));

  // 9. Satisfaction Trend
  const satMap = new Map<string, { sum: number; count: number }>();
  for (const fb of relevantFeedback) {
    const bucket = formatTimeBucket(
      new Date(fb.created_at),
      input.granularity === "daily" ? "weekly" : input.granularity
    );
    const cur = satMap.get(bucket) ?? { sum: 0, count: 0 };
    cur.sum += fb.rating;
    cur.count += 1;
    satMap.set(bucket, cur);
  }
  const satisfactionTrend = Array.from(satMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, v]) => ({
      bucket,
      avgRating: Number((v.sum / v.count).toFixed(2)),
      responses: v.count,
    }));

  // 10. Backlog Aging Buckets (for currently open complaints)
  const aging = { "0-2d": 0, "3-7d": 0, "8-14d": 0, "15d+": 0 };
  for (const c of openList) {
    const ageDays = Math.max(
      0,
      (nowMs - new Date(c.created_at).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (ageDays <= 2) aging["0-2d"] += 1;
    else if (ageDays <= 7) aging["3-7d"] += 1;
    else if (ageDays <= 14) aging["8-14d"] += 1;
    else aging["15d+"] += 1;
  }
  const backlogAging: AnalyticsBundle["backlogAging"] = [
    { bucket: "0-2d", count: aging["0-2d"] },
    { bucket: "3-7d", count: aging["3-7d"] },
    { bucket: "8-14d", count: aging["8-14d"] },
    { bucket: "15d+", count: aging["15d+"] },
  ];

  return {
    kpis: {
      total,
      open: openList.length,
      resolved: resolvedList.length,
      slaCompliancePct,
      avgResolutionHours,
      reopenRatePct,
      avgSatisfaction,
      feedbackCount: relevantFeedback.length,
      aiCategoryAccuracyPct,
      aiTrackedCount: aiTracked.length,
    },
    overTime,
    statusDistribution,
    categoryDistribution,
    priorityBreakdown,
    departmentPerformance,
    staffPerformance,
    locationLeaderboard,
    recurringProblems,
    peakHours,
    peakWeekdays,
    satisfactionTrend,
    backlogAging,
  };
}

/**
 * Escapes CSV values safely and mitigates spreadsheet formula injection.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const headLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headLine, ...bodyLines].join("\r\n");
}
