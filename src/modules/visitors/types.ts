export type VisitorPassStatus = "scheduled" | "checked_in" | "checked_out" | "denied" | "cancelled";

export interface VisitorPassSummary {
  id: string;
  visitorId: string;
  visitorName: string;
  visitorPhone: string;
  isBlacklisted: boolean;
  hostId: string;
  hostName: string;
  purpose: string;
  vehicleNumber: string | null;
  expectedStart: string;
  expectedEnd: string;
  passType: "pre_registered" | "walk_in";
  hostApprovalStatus: "approved" | "pending" | "denied";
  qrToken: string;
  qrDataUrl: string | null;
  status: VisitorPassStatus;
}
