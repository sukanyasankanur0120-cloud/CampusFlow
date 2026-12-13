export const SOS_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const SOS_MAX_TRIGGERS_PER_WINDOW = 2;

export function canTriggerSos(
  recentTriggerTimestampsIso: string[],
  nowMs: number = Date.now()
): { allowed: boolean; reason?: string } {
  const cutoff = nowMs - SOS_RATE_LIMIT_WINDOW_MS;
  const recent = recentTriggerTimestampsIso.filter((ts) => Date.parse(ts) >= cutoff);
  if (recent.length >= SOS_MAX_TRIGGERS_PER_WINDOW) {
    return {
      allowed: false,
      reason: "Rate limit reached (max 2 SOS triggers per 15 minutes) to prevent abuse.",
    };
  }
  return { allowed: true };
}

/**
 * Map-free coordinates formatter (no external Maps API used).
 */
export function formatCoordinatesSummary(
  lat: number | null,
  lng: number | null
): { text: string; geoUri: string } | null {
  if (lat === null || lng === null) return null;
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return {
    text: `${latStr}, ${lngStr}`,
    geoUri: `geo:${latStr},${lngStr}`,
  };
}
