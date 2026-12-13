import { describe, expect, it } from "vitest";
import { validateVisitorEntryWindow } from "@/modules/visitors/lib/pass";

describe("Module E — Visitor Gate Validation Rules", () => {
  const start = "2026-04-12T10:00:00.000Z";
  const end = "2026-04-12T14:00:00.000Z";

  it("blocks blacklisted visitors immediately", () => {
    const res = validateVisitorEntryWindow({
      isBlacklisted: true,
      hostApprovalStatus: "approved",
      status: "scheduled",
      expectedStart: start,
      expectedEnd: end,
      nowMs: Date.parse("2026-04-12T11:00:00.000Z"),
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/blacklist/i);
  });

  it("blocks walk-in visitors awaiting host approval and expired windows", () => {
    const pending = validateVisitorEntryWindow({
      isBlacklisted: false,
      hostApprovalStatus: "pending",
      status: "scheduled",
      expectedStart: start,
      expectedEnd: end,
      nowMs: Date.parse("2026-04-12T11:00:00.000Z"),
    });
    expect(pending.allowed).toBe(false);

    const expired = validateVisitorEntryWindow({
      isBlacklisted: false,
      hostApprovalStatus: "approved",
      status: "scheduled",
      expectedStart: start,
      expectedEnd: end,
      nowMs: Date.parse("2026-04-12T15:00:00.000Z"),
    });
    expect(expired.allowed).toBe(false);

    const valid = validateVisitorEntryWindow({
      isBlacklisted: false,
      hostApprovalStatus: "approved",
      status: "scheduled",
      expectedStart: start,
      expectedEnd: end,
      nowMs: Date.parse("2026-04-12T11:00:00.000Z"),
    });
    expect(valid.allowed).toBe(true);
  });
});
