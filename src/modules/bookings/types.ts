export type ResourceType = "seminar_hall" | "lab" | "classroom" | "sports" | "auditorium";
export type BookingStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface BookableResourceItem {
  id: string;
  code: string;
  name: string;
  resourceType: ResourceType;
  capacity: number;
  equipment: string[];
  requiresApproval: boolean;
  allowedRoles: string[];
}

export interface BookingItem {
  id: string;
  resourceId: string;
  resourceCode: string;
  resourceName: string;
  requesterId: string;
  requesterName: string;
  title: string;
  purpose: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  rejectionReason: string | null;
  recurrenceGroupId: string | null;
}

export interface TimetableItem {
  id: string;
  resourceId: string;
  resourceCode: string;
  resourceName: string;
  weekday: number;
  startTime: string;
  endTime: string;
  courseCode: string;
  sectionName: string;
  facultyName: string;
}
