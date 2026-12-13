export type EventStatus = "draft" | "published" | "cancelled";
export type RsvpStatus = "confirmed" | "waitlisted" | "cancelled";

export interface ClubSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  memberCount: number;
  isOrganizer: boolean;
}

export interface EventSummary {
  id: string;
  clubId: string | null;
  clubName: string | null;
  title: string;
  description: string;
  venueLabel: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  status: EventStatus;
  confirmedCount: number;
  waitlistedCount: number;
  checkedInCount: number;
  myRsvpStatus: RsvpStatus | null;
  myTicketToken: string | null;
  myTicketQrDataUrl: string | null;
  canManage: boolean;
}
