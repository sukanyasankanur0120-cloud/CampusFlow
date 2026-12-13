export interface WaitlistCandidate {
  id: string;
  userId: string;
  waitlistPosition: number | null;
  createdAt: string;
}

/**
 * Pure deterministic selector mirroring the DB trigger promotion order.
 */
export function selectNextWaitlistCandidate(
  candidates: WaitlistCandidate[]
): WaitlistCandidate | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => {
    const posA = a.waitlistPosition ?? Number.MAX_SAFE_INTEGER;
    const posB = b.waitlistPosition ?? Number.MAX_SAFE_INTEGER;
    if (posA !== posB) return posA - posB;
    return a.createdAt.localeCompare(b.createdAt);
  })[0]!;
}

export function determineRsvpOutcome(
  confirmedCount: number,
  capacity: number
): "confirmed" | "waitlisted" {
  return confirmedCount < capacity ? "confirmed" : "waitlisted";
}
