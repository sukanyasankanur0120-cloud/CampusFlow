import type { UserRole } from "@/types/domain";

export interface CampusIdTokenPayload {
  uid: string;
  role: UserRole;
  iat: number; // unix seconds
  exp: number; // unix seconds
  v: 1;
}

export interface VerifiedCampusIdentity {
  valid: boolean;
  reason?: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    departmentName: string | null;
    rollOrEmployeeId: string | null;
    hostelBlock: string | null;
    avatarUrl: string | null;
    isActive: boolean;
    expiresAt: string;
  };
}
