import { describe, expect, it } from "vitest";
import { canTriggerSos, formatCoordinatesSummary } from "@/modules/sos/lib/sos-rules";

describe("Module F — Emergency SOS Abuse Protection & Map-Free Coordinates", () => {
  it("rate-limits SOS triggers to max 2 within 15 minutes", () => {
    const now = Date.parse("2026-04-12T12:00:00.000Z");
    expect(canTriggerSos([], now).allowed).toBe(true);
    expect(canTriggerSos(["2026-04-12T11:55:00.000Z"], now).allowed).toBe(true);
    expect(
      canTriggerSos(
        ["2026-04-12T11:50:00.000Z", "2026-04-12T11:58:00.000Z"],
        now
      ).allowed
    ).toBe(false);
    // Older than 15 minutes does not block
    expect(
      canTriggerSos(
        ["2026-04-12T11:30:00.000Z", "2026-04-12T11:40:00.000Z"],
        now
      ).allowed
    ).toBe(true);
  });

  it("formats map-free coordinates and geo URI cleanly", () => {
    const c = formatCoordinatesSummary(12.9715987, 77.5945627);
    expect(c?.text).toBe("12.971599, 77.594563");
    expect(c?.geoUri).toBe("geo:12.971599,77.594563");
    expect(formatCoordinatesSummary(null, null)).toBeNull();
  });
});
