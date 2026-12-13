import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { signGatePassToken, verifyGatePassToken } from "@/modules/gate-pass/lib/token";

describe("Module D — Signed Time-Windowed QR Gate Pass Token", () => {
  it("accepts tokens strictly inside [startsAt, endsAt] and rejects before/after/tampered", () => {
    process.env.APP_SECRET = "gatepass-unit-test-secret-32-chars-min";
    const start = "2026-04-10T10:00:00.000Z";
    const end = "2026-04-10T18:00:00.000Z";

    const token = signGatePassToken({
      requestId: "33333333-3333-4333-8333-333333333333",
      userId: "44444444-4444-4444-8444-444444444444",
      startsAtIso: start,
      endsAtIso: end,
    });
    expect(token.startsWith("cfgp1.")).toBe(true);

    // Inside window -> valid
    const inside = verifyGatePassToken(token, Date.parse("2026-04-10T12:30:00.000Z"));
    expect(inside.valid).toBe(true);

    // Before start -> invalid
    const early = verifyGatePassToken(token, Date.parse("2026-04-10T09:59:00.000Z"));
    expect(early.valid).toBe(false);

    // After expiry -> invalid
    const late = verifyGatePassToken(token, Date.parse("2026-04-10T18:01:00.000Z"));
    expect(late.valid).toBe(false);

    // Tampered -> invalid
    const tampered = verifyGatePassToken(`${token.slice(0, -4)}AAAA`, Date.parse("2026-04-10T12:30:00.000Z"));
    expect(tampered.valid).toBe(false);
  });
});
