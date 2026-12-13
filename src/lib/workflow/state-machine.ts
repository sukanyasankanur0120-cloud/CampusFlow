import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  UserRole,
} from "@/types/domain";

export type PrioritySlaHours = Record<ComplaintPriority, number>;

export const DEFAULT_PRIORITY_SLA_HOURS: PrioritySlaHours = {
  critical: 6,
  high: 18,
  medium: 48,
  low: 72,
};

export const REOPEN_WINDOW_DAYS = 7;

export const ALLOWED_STATUS_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ["under_review", "assigned", "rejected", "closed"],
  under_review: ["assigned", "rejected", "closed"],
  assigned: ["accepted", "under_review", "in_progress", "rejected"],
  accepted: ["in_progress", "under_review", "rejected"],
  in_progress: ["resolved", "under_review"],
  resolved: ["verified", "closed", "reopened"],
  verified: ["closed", "reopened"],
  closed: ["reopened"],
  rejected: ["under_review"],
  reopened: ["under_review", "assigned", "in_progress", "resolved"],
};

export interface TransitionContext {
  actorRole: UserRole;
  isReporter?: boolean;
  isDepartmentFaculty?: boolean;
  isAssignedStaff?: boolean;
  hasResolutionProof?: boolean;
  resolvedAt?: string | null;
  now?: Date;
}

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Strict server-enforced complaint status state machine.
 */
export function validateStatusTransition(
  from: ComplaintStatus,
  to: ComplaintStatus,
  ctx: TransitionContext
): TransitionCheckResult {
  if (from === to) {
    return { allowed: false, reason: `Complaint is already in "${from}" status.` };
  }

  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[from] ?? [];
  if (!allowedTargets.includes(to)) {
    return {
      allowed: false,
      reason: `Invalid transition from "${from}" to "${to}".`,
    };
  }

  // Mandatory resolution proof when staff marks resolved
  if (to === "resolved" && ctx.actorRole === "staff" && !ctx.hasResolutionProof) {
    return {
      allowed: false,
      reason: "At least one resolution proof photo is required before marking resolved.",
    };
  }

  // Admin can execute any valid graph transition
  if (ctx.actorRole === "admin") {
    return { allowed: true };
  }

  // Staff rules: strictly assigned complaints only
  if (ctx.actorRole === "staff") {
    if (!ctx.isAssignedStaff) {
      return {
        allowed: false,
        reason: "Staff can only update complaints actively assigned to them.",
      };
    }

    if (
      (from === "assigned" && to === "accepted") ||
      (from === "assigned" && to === "under_review") ||
      (from === "accepted" && to === "in_progress") ||
      (from === "in_progress" && to === "resolved") ||
      (from === "reopened" && (to === "in_progress" || to === "resolved"))
    ) {
      return { allowed: true };
    }

    return {
      allowed: false,
      reason: `Staff cannot transition a complaint from "${from}" to "${to}".`,
    };
  }

  // Reporter (student/faculty) & Department Faculty rules
  if (ctx.actorRole === "student" || ctx.actorRole === "faculty") {
    // Cancel while still submitted (reporter only)
    if (from === "submitted" && to === "closed") {
      if (ctx.isReporter) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: "Only the original reporter can cancel a submitted complaint.",
      };
    }

    // Verify / close a resolved complaint (reporter OR department faculty)
    if (from === "resolved" && (to === "verified" || to === "closed")) {
      if (ctx.isReporter || (ctx.actorRole === "faculty" && ctx.isDepartmentFaculty)) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: "Only the reporter or department faculty can verify resolution.",
      };
    }

    // Reopen within 7 days of resolution (reporter only)
    if ((from === "resolved" || from === "verified" || from === "closed") && to === "reopened") {
      if (!ctx.isReporter) {
        return {
          allowed: false,
          reason: "Only the original reporter can reopen this complaint.",
        };
      }
      if (!canReopenWithinWindow(ctx.resolvedAt ?? null, ctx.now)) {
        return {
          allowed: false,
          reason: `Complaints can only be reopened within ${REOPEN_WINDOW_DAYS} days of resolution.`,
        };
      }
      return { allowed: true };
    }

    return {
      allowed: false,
      reason: `Role "${ctx.actorRole}" cannot transition from "${from}" to "${to}".`,
    };
  }

  return { allowed: false, reason: "Unauthorized status transition." };
}

export function canReopenWithinWindow(
  resolvedAt: string | Date | null,
  now: Date = new Date()
): boolean {
  if (!resolvedAt) return false;
  const resolvedDate = typeof resolvedAt === "string" ? new Date(resolvedAt) : resolvedAt;
  if (Number.isNaN(resolvedDate.getTime())) return false;
  const diffMs = now.getTime() - resolvedDate.getTime();
  const maxMs = REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return diffMs >= 0 && diffMs <= maxMs;
}

export function canCancelComplaint(
  status: ComplaintStatus,
  isReporter: boolean,
  actorRole: UserRole
): boolean {
  return status === "submitted" && (isReporter || actorRole === "admin");
}

export function canVerifyComplaint(
  status: ComplaintStatus,
  actorRole: UserRole,
  isReporter: boolean,
  isDepartmentFaculty: boolean
): boolean {
  if (status !== "resolved") return false;
  if (actorRole === "admin") return true;
  if (isReporter) return true;
  if (actorRole === "faculty" && isDepartmentFaculty) return true;
  return false;
}

/**
 * Computes SLA due timestamp using priority-level SLA policy (when configured)
 * bounded by category default SLA hours.
 */
export function calculateSlaDueAt(
  createdAt: string | Date,
  priority: ComplaintPriority,
  categoryDefaultHours?: number | null,
  priorityPolicy: PrioritySlaHours = DEFAULT_PRIORITY_SLA_HOURS
): Date {
  const start = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  const policyHours = priorityPolicy[priority] ?? DEFAULT_PRIORITY_SLA_HOURS[priority];
  let effectiveHours = policyHours;

  if (categoryDefaultHours && categoryDefaultHours > 0) {
    // Blend category urgency with priority policy while honoring strict critical/high windows
    effectiveHours =
      priority === "critical" || priority === "high"
        ? Math.min(policyHours, categoryDefaultHours)
        : Math.max(2, Math.round((policyHours + categoryDefaultHours) / 2));
  }

  const clampedHours = Math.max(2, Math.min(720, effectiveHours));
  return new Date(start.getTime() + clampedHours * 60 * 60 * 1000);
}

const TERMINAL_STATUSES = new Set<ComplaintStatus>([
  "resolved",
  "verified",
  "closed",
  "rejected",
]);

export function isSlaBreached(
  complaint: {
    status: ComplaintStatus;
    sla_due_at: string | null;
    resolved_at: string | null;
  },
  now: Date = new Date()
): boolean {
  if (!complaint.sla_due_at) return false;
  const dueMs = new Date(complaint.sla_due_at).getTime();
  if (Number.isNaN(dueMs)) return false;

  if (complaint.status === "rejected") return false;

  if (TERMINAL_STATUSES.has(complaint.status)) {
    if (!complaint.resolved_at) return false;
    return new Date(complaint.resolved_at).getTime() > dueMs;
  }

  return now.getTime() > dueMs;
}

export function isTerminalStatus(status: ComplaintStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  electrical: "Electrical & Power",
  plumbing: "Plumbing & Water",
  it_network: "IT & Wi-Fi Network",
  cleanliness: "Cleanliness & Sanitation",
  furniture: "Furniture & Fixtures",
  hvac: "HVAC & Cooling",
  safety_security: "Safety & Security",
  hostel: "Hostel Facilities",
  academic_infra: "Academic Infrastructure",
  other: "Other Campus Issues",
};

export const PRIORITY_LABELS: Record<ComplaintPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  submitted: "Submitted",
  under_review: "Under Review",
  assigned: "Assigned",
  accepted: "Accepted",
  in_progress: "In Progress",
  resolved: "Resolved",
  verified: "Verified",
  closed: "Closed",
  rejected: "Rejected",
  reopened: "Reopened",
};

export interface SupportPriorityThresholds {
  medium: number;
  high: number;
  critical: number;
}

export const DEFAULT_SUPPORT_THRESHOLDS: SupportPriorityThresholds = {
  medium: 3,
  high: 6,
  critical: 12,
};

/**
 * Pure priority auto-bump rule when "Me too" support_count crosses thresholds.
 * Never downgrades an existing higher priority.
 */
export function computeAutoPriorityFromSupport(
  current: ComplaintPriority,
  supportCount: number,
  thresholds: SupportPriorityThresholds = DEFAULT_SUPPORT_THRESHOLDS
): ComplaintPriority {
  if (supportCount >= thresholds.critical) return "critical";
  if (supportCount >= thresholds.high && (current === "low" || current === "medium")) {
    return "high";
  }
  if (supportCount >= thresholds.medium && current === "low") {
    return "medium";
  }
  return current;
}

const CRITICAL_HAZARD_REGEX =
  /(fire|smoke|electrical hazard|water near wiring|short circuit|electric shock|gas leak|live wire)/i;

export function isCriticalHazardText(title: string, description: string): boolean {
  return CRITICAL_HAZARD_REGEX.test(`${title} ${description}`);
}

export function pickLeastBusyStaff<
  T extends { id: string; department_id: string | null; activeCount: number },
>(staffList: T[], preferredDepartmentId: string | null): T | null {
  if (staffList.length === 0) return null;
  const deptMatched = preferredDepartmentId
    ? staffList.filter((s) => s.department_id === preferredDepartmentId)
    : [];
  const pool = deptMatched.length > 0 ? deptMatched : staffList;
  return [...pool].sort((a, b) => a.activeCount - b.activeCount)[0] ?? null;
}

export function formatSlaCountdown(
  slaDueAt: string | null,
  status: ComplaintStatus,
  now: Date = new Date()
): { label: string; breached: boolean } | null {
  if (!slaDueAt || isTerminalStatus(status)) return null;
  const diffMs = new Date(slaDueAt).getTime() - now.getTime();
  if (Number.isNaN(diffMs)) return null;

  const absHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
  const absMins = Math.floor((Math.abs(diffMs) % (1000 * 60 * 60)) / (1000 * 60));
  const days = Math.floor(absHours / 24);
  const remHours = absHours % 24;
  const span = days > 0 ? `${days}d ${remHours}h` : `${absHours}h ${absMins}m`;

  if (diffMs < 0) {
    return { label: `Overdue by ${span}`, breached: true };
  }
  return { label: `${span} remaining`, breached: false };
}
