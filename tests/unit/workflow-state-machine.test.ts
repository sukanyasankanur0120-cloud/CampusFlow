import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRIORITY_SLA_HOURS,
  REOPEN_WINDOW_DAYS,
  calculateSlaDueAt,
  canCancelComplaint,
  canReopenWithinWindow,
  canVerifyComplaint,
  isSlaBreached,
  validateStatusTransition,
} from "@/lib/workflow/state-machine";

describe("Complaint Status State Machine", () => {
  it("rejects invalid graph jumps (e.g. submitted -> resolved)", () => {
    const res = validateStatusTransition("submitted", "resolved", {
      actorRole: "admin",
      hasResolutionProof: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("Invalid transition");
  });

  it("requires resolution proof when staff transitions in_progress -> resolved", () => {
    const withoutProof = validateStatusTransition("in_progress", "resolved", {
      actorRole: "staff",
      isAssignedStaff: true,
      hasResolutionProof: false,
    });
    expect(withoutProof.allowed).toBe(false);

    const withProof = validateStatusTransition("in_progress", "resolved", {
      actorRole: "staff",
      isAssignedStaff: true,
      hasResolutionProof: true,
    });
    expect(withProof.allowed).toBe(true);
  });

  it("blocks unassigned staff from transitioning complaint status", () => {
    const res = validateStatusTransition("assigned", "accepted", {
      actorRole: "staff",
      isAssignedStaff: false,
    });
    expect(res.allowed).toBe(false);
  });

  it("allows student reporter to cancel only while submitted", () => {
    expect(canCancelComplaint("submitted", true, "student")).toBe(true);
    expect(canCancelComplaint("assigned", true, "student")).toBe(false);
    expect(canCancelComplaint("submitted", false, "student")).toBe(false);

    expect(
      validateStatusTransition("submitted", "closed", {
        actorRole: "student",
        isReporter: true,
      }).allowed
    ).toBe(true);
  });

  it("allows reporter or department faculty to verify a resolved complaint", () => {
    expect(canVerifyComplaint("resolved", "student", true, false)).toBe(true);
    expect(canVerifyComplaint("resolved", "student", false, false)).toBe(false);
    expect(canVerifyComplaint("resolved", "faculty", false, true)).toBe(true);
    expect(canVerifyComplaint("resolved", "faculty", false, false)).toBe(false);

    const deptVerify = validateStatusTransition("resolved", "closed", {
      actorRole: "faculty",
      isReporter: false,
      isDepartmentFaculty: true,
    });
    expect(deptVerify.allowed).toBe(true);
  });

  it("enforces the 7-day reopen window after resolution", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();

    expect(REOPEN_WINDOW_DAYS).toBe(7);
    expect(canReopenWithinWindow(threeDaysAgo, now)).toBe(true);
    expect(canReopenWithinWindow(tenDaysAgo, now)).toBe(false);

    const within = validateStatusTransition("resolved", "reopened", {
      actorRole: "student",
      isReporter: true,
      resolvedAt: threeDaysAgo,
      now,
    });
    expect(within.allowed).toBe(true);

    const expired = validateStatusTransition("resolved", "reopened", {
      actorRole: "student",
      isReporter: true,
      resolvedAt: tenDaysAgo,
      now,
    });
    expect(expired.allowed).toBe(false);
  });
});

describe("SLA Calculation & Breach Detection", () => {
  it("computes SLA deadlines using priority policy bounded by category SLA", () => {
    const start = new Date("2026-12-11T00:00:00Z");
    const criticalDue = calculateSlaDueAt(start, "critical", 24, DEFAULT_PRIORITY_SLA_HOURS);
    expect(criticalDue.getTime() - start.getTime()).toBe(6 * 60 * 60 * 1000);

    const highWithTightCategory = calculateSlaDueAt(start, "high", 8, DEFAULT_PRIORITY_SLA_HOURS);
    expect(highWithTightCategory.getTime() - start.getTime()).toBe(8 * 60 * 60 * 1000);
  });

  it("accurately flags breached open and late-resolved complaints", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(
      isSlaBreached(
        {
          status: "in_progress",
          sla_due_at: "2026-12-11T08:00:00Z",
          resolved_at: null,
        },
        now
      )
    ).toBe(true);

    expect(
      isSlaBreached(
        {
          status: "in_progress",
          sla_due_at: "2026-12-12T08:00:00Z",
          resolved_at: null,
        },
        now
      )
    ).toBe(false);

    expect(
      isSlaBreached(
        {
          status: "closed",
          sla_due_at: "2026-12-11T08:00:00Z",
          resolved_at: "2026-12-11T06:00:00Z",
        },
        now
      )
    ).toBe(false);

    expect(
      isSlaBreached(
        {
          status: "resolved",
          sla_due_at: "2026-12-11T08:00:00Z",
          resolved_at: "2026-12-11T10:00:00Z",
        },
        now
      )
    ).toBe(true);
  });
});
