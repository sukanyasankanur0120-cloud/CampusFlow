import "server-only";

interface WindowEntry {
  timestamps: number[];
}

const buckets = new Map<string, WindowEntry>();

/**
 * Lightweight sliding-window server-side rate limiter for auth actions
 * (login, signup, password recovery). Uses normalized keys without storing secrets.
 */
export function checkSlidingWindowRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxAttempts) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, entry);
    return { allowed: false, retryAfterSec };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return { allowed: true, retryAfterSec: 0 };
}

export function clearRateLimitKey(key: string): void {
  buckets.delete(key);
}
