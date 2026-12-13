export function validateVisitorEntryWindow(params: {
  isBlacklisted: boolean;
  hostApprovalStatus: "approved" | "pending" | "denied";
  status: string;
  expectedStart: string;
  expectedEnd: string;
  nowMs?: number;
}): { allowed: boolean; reason?: string } {
  if (params.isBlacklisted) {
    return { allowed: false, reason: "Entry blocked: visitor is on the campus blacklist." };
  }
  if (params.hostApprovalStatus === "pending") {
    return { allowed: false, reason: "Walk-in visitor is still awaiting host approval." };
  }
  if (params.hostApprovalStatus === "denied" || params.status === "denied") {
    return { allowed: false, reason: "Host denied this visitor request." };
  }
  if (params.status === "cancelled" || params.status === "checked_out") {
    return { allowed: false, reason: `Pass is already ${params.status}.` };
  }
  const now = params.nowMs ?? Date.now();
  const start = Date.parse(params.expectedStart);
  const end = Date.parse(params.expectedEnd);
  if (now < start - 15 * 60 * 1000) {
    return { allowed: false, reason: "Visitor arrived more than 15 minutes before expected window." };
  }
  if (now > end) {
    return { allowed: false, reason: "Visitor pass window has expired." };
  }
  return { allowed: true };
}
