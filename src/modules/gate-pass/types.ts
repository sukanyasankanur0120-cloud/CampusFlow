import type { UserRole } from "@/types/domain";

export type PermissionRequestStatus =
  | "pending"
  | "in_review"
  | "approved"
  | "rejected"
  | "cancelled";

export interface RequestTypeSummary {
  id: string;
  slug: string;
  label: string;
  description: string;
  generatesGatePass: boolean;
  chainRoles: UserRole[];
}

export interface RequestStepSummary {
  id: string;
  stepOrder: number;
  approverRole: UserRole;
  status: "pending" | "approved" | "rejected";
  actorName: string | null;
  comment: string | null;
  actedAt: string | null;
}

export interface PermissionRequestSummary {
  id: string;
  requestCode: string;
  typeSlug: string;
  typeLabel: string;
  generatesGatePass: boolean;
  requesterId: string;
  requesterName: string;
  requesterRollId: string | null;
  reason: string;
  startsAt: string;
  endsAt: string;
  status: PermissionRequestStatus;
  currentStepOrder: number;
  gatePassToken: string | null;
  gatePassQrDataUrl: string | null;
  steps: RequestStepSummary[];
  createdAt: string;
}

export interface GateLogEntry {
  id: string;
  requestCode: string | null;
  studentName: string;
  studentRollId: string | null;
  direction: "exit" | "entry";
  method: "gate_pass_qr" | "digital_id";
  loggedAt: string;
  scannedByName: string;
}

export interface GatePassTokenPayload {
  rid: string; // requests.id
  uid: string; // requester_id
  nbf: number; // unix seconds (window start)
  exp: number; // unix seconds (window end)
  v: 1;
}
