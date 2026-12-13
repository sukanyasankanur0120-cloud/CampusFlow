import { describe, expect, it } from "vitest";
import {
  determineRsvpOutcome,
  selectNextWaitlistCandidate,
} from "@/modules/events/lib/waitlist";

describe("Module B — Events Capacity & Waitlist Promotion", () => {
  it("confirms RSVPs below capacity and waitlists at or above capacity", () => {
    expect(determineRsvpOutcome(0, 50)).toBe("confirmed");
    expect(determineRsvpOutcome(49, 50)).toBe("confirmed");
    expect(determineRsvpOutcome(50, 50)).toBe("waitlisted");
    expect(determineRsvpOutcome(60, 50)).toBe("waitlisted");
  });

  it("promotes the earliest waitlist position first", () => {
    const next = selectNextWaitlistCandidate([
      { id: "r2", userId: "u2", waitlistPosition: 2, createdAt: "2026-04-01T10:00:00Z" },
      { id: "r1", userId: "u1", waitlistPosition: 1, createdAt: "2026-04-01T10:05:00Z" },
      { id: "r3", userId: "u3", waitlistPosition: null, createdAt: "2026-04-01T09:00:00Z" },
    ]);
    expect(next?.id).toBe("r1");
    expect(selectNextWaitlistCandidate([])).toBeNull();
  });
});
