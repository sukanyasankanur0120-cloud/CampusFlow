import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  computeAutoPriorityFromSupport,
  formatSlaCountdown,
  isCriticalHazardText,
  pickLeastBusyStaff,
} from "@/lib/workflow/state-machine";
import { getModulesForRole, getNavItemsForRole } from "@/lib/modules";
import {
  signCampusIdToken,
  verifyCampusIdToken,
} from "@/modules/digital-id/lib/token";

describe("Unified Platform Core — Support Priority Bump & Critical Hazard", () => {
  it("auto-bumps priority monotonically as support_count crosses thresholds", () => {
    expect(computeAutoPriorityFromSupport("low", 2)).toBe("low");
    expect(computeAutoPriorityFromSupport("low", 3)).toBe("medium");
    expect(computeAutoPriorityFromSupport("low", 6)).toBe("high");
    expect(computeAutoPriorityFromSupport("low", 12)).toBe("critical");
    // Never downgrades an already higher priority
    expect(computeAutoPriorityFromSupport("high", 1)).toBe("high");
    expect(computeAutoPriorityFromSupport("critical", 3)).toBe("critical");
  });

  it("detects critical safety hazards in complaint text", () => {
    expect(isCriticalHazardText("Smoke and fire near lab panel", "")).toBe(true);
    expect(isCriticalHazardText("Water near wiring in corridor", "Live sparks")).toBe(true);
    expect(isCriticalHazardText("Electrical hazard on 2nd floor", "")).toBe(true);
    expect(isCriticalHazardText("Short circuit in projector switchboard", "")).toBe(true);
    expect(isCriticalHazardText("Projector HDMI cable missing", "Need replacement")).toBe(false);
  });

  it("picks least busy eligible staff preferring matching department", () => {
    const staff = [
      { id: "s1", department_id: "d-it", activeCount: 5 },
      { id: "s2", department_id: "d-maint", activeCount: 1 },
      { id: "s3", department_id: "d-it", activeCount: 2 },
    ];
    expect(pickLeastBusyStaff(staff, "d-it")?.id).toBe("s3");
    expect(pickLeastBusyStaff(staff, "d-unknown")?.id).toBe("s2");
    expect(pickLeastBusyStaff([], "d-it")).toBeNull();
  });

  it("formats SLA countdown accurately for upcoming and breached deadlines", () => {
    const now = new Date("2026-04-01T10:00:00.000Z");
    const dueSoon = new Date("2026-04-01T15:30:00.000Z").toISOString();
    const overdue = new Date("2026-04-01T07:00:00.000Z").toISOString();

    const soon = formatSlaCountdown(dueSoon, "in_progress", now);
    expect(soon).not.toBeNull();
    expect(soon!.breached).toBe(false);
    expect(soon!.label).toContain("5h");

    const late = formatSlaCountdown(overdue, "in_progress", now);
    expect(late).not.toBeNull();
    expect(late!.breached).toBe(true);
    expect(late!.label).toMatch(/overdue|breached|3h/i);
  });
});

describe("Unified Platform Core — Central Module Registry (6 Roles)", () => {
  it("gives every role access to Digital Campus ID (/id)", () => {
    const roles = ["student", "faculty", "warden", "staff", "security", "admin"] as const;
    for (const role of roles) {
      const nav = getNavItemsForRole(role);
      expect(nav.some((item) => item.href === "/id")).toBe(true);
    }
  });

  it("strictly isolates Security from complaint navigation items", () => {
    const securityNav = getNavItemsForRole("security");
    expect(securityNav.some((item) => item.href.includes("complaints"))).toBe(false);
    expect(securityNav.some((item) => item.href === "/security")).toBe(true);
  });

  it("routes Warden to /warden and Admin to /admin modules", () => {
    expect(getNavItemsForRole("warden").some((item) => item.href === "/warden")).toBe(true);
    expect(getModulesForRole("admin").length).toBeGreaterThanOrEqual(5);
  });
});

describe("Digital Campus ID — HMAC-SHA256 Signed Token", () => {
  it("signs and verifies a valid token and rejects tampering or expiry", () => {
    process.env.APP_SECRET = "test-campusflow-secret-32-chars-minimum-key";

    const signed = signCampusIdToken({
      userId: "11111111-1111-4111-8111-111111111111",
      role: "student",
      ttlSeconds: 300,
    });

    expect(signed.token.startsWith("cfid1.")).toBe(true);

    const verified = verifyCampusIdToken(signed.token);
    expect(verified.valid).toBe(true);
    if (verified.valid) {
      expect(verified.payload.uid).toBe("11111111-1111-4111-8111-111111111111");
      expect(verified.payload.role).toBe("student");
    }

    // Tampered signature must fail
    const tampered = `${signed.token.slice(0, -4)}AAAA`;
    const tamperedRes = verifyCampusIdToken(tampered);
    expect(tamperedRes.valid).toBe(false);

    // Expired token must fail
    const expired = signCampusIdToken({
      userId: "11111111-1111-4111-8111-111111111111",
      role: "student",
      ttlSeconds: -10,
    });
    const expiredRes = verifyCampusIdToken(expired.token);
    expect(expiredRes.valid).toBe(false);
  });
});
