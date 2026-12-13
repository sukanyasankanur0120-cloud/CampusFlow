import type { Enums, Tables } from "./database";

export type UserRole = Enums<"user_role">;
export type ApprovalStatus = Enums<"approval_status">;
export type ComplaintStatus = Enums<"complaint_status">;
export type ComplaintPriority = Enums<"complaint_priority">;
export type ComplaintCategory = Enums<"complaint_category">;
export type LocationType = Enums<"location_type">;
export type AssignmentStatus = Enums<"assignment_status">;
export type NotificationType = Enums<"notification_type">;

export type Profile = Tables<"profiles">;
export type Department = Tables<"departments">;
export type LocationRecord = Tables<"locations">;
export type Complaint = Tables<"complaints">;
export type Assignment = Tables<"assignments">;
export type Announcement = Tables<"announcements">;
export type NotificationRecord = Tables<"notifications">;

export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  student: "/student",
  faculty: "/faculty",
  warden: "/warden",
  staff: "/staff",
  security: "/security",
  admin: "/admin",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  student: "Student",
  faculty: "Faculty",
  warden: "Hostel Warden",
  staff: "Operations Staff",
  security: "Campus Security",
  admin: "Administrator",
};

export function getPostLoginRoute(profile: Pick<Profile, "role" | "approval_status" | "is_active">): string {
  if (!profile.is_active) {
    return "/access-denied?reason=inactive";
  }
  if (profile.approval_status === "pending") {
    return "/pending-approval";
  }
  if (profile.approval_status === "rejected") {
    return "/access-denied?reason=rejected";
  }
  return ROLE_HOME_ROUTES[profile.role];
}
