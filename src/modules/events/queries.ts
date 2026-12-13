import "server-only";

import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import type { ClubSummary, EventSummary } from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface EventsWorkspaceData {
  migrationRequired: boolean;
  clubs: ClubSummary[];
  events: EventSummary[];
  locations: Array<{ id: string; code: string; name: string; building: string }>;
  canOrganize: boolean;
}

export async function getEventsWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<EventsWorkspaceData> {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: locRows } = await supabase
    .from("locations")
    .select("id, code, name, building")
    .eq("is_active", true)
    .order("building", { ascending: true })
    .limit(100);

  const locations = locRows ?? [];

  const { data: rawClubs, error: clubErr } = await admin
    .from("clubs")
    .select("id, name, slug, description, category")
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (clubErr && isMissingTableError(clubErr.message)) {
    return {
      migrationRequired: true,
      clubs: [],
      events: [],
      locations,
      canOrganize: params.role === "admin" || params.role === "faculty",
    };
  }

  const [{ data: members }, { data: rawEvents }, { data: rsvps }, { data: tickets }, { data: checkins }] =
    await Promise.all([
      admin.from("club_members").select("club_id, user_id, role"),
      admin
        .from("events")
        .select(
          "id, club_id, title, description, location_id, venue_text, starts_at, ends_at, capacity, status, created_by"
        )
        .order("starts_at", { ascending: true })
        .limit(100),
      admin.from("event_rsvps").select("id, event_id, user_id, status"),
      admin
        .from("event_tickets")
        .select("event_id, user_id, qr_token, is_active")
        .eq("user_id", params.userId)
        .eq("is_active", true),
      admin.from("event_checkins").select("event_id, user_id"),
    ]);

  const memberCountByClub = new Map<string, number>();
  const myOrganizerClubs = new Set<string>();
  for (const m of members ?? []) {
    memberCountByClub.set(m.club_id, (memberCountByClub.get(m.club_id) ?? 0) + 1);
    if (m.user_id === params.userId && m.role === "organizer") {
      myOrganizerClubs.add(m.club_id);
    }
  }

  const clubs: ClubSummary[] = (rawClubs ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    category: c.category,
    memberCount: memberCountByClub.get(c.id) ?? 0,
    isOrganizer:
      params.role === "admin" || params.role === "faculty" || myOrganizerClubs.has(c.id),
  }));

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const locMap = new Map(locations.map((l) => [l.id, `${l.building} · ${l.name}`]));
  const myTicketByEvent = new Map((tickets ?? []).map((t) => [t.event_id, t.qr_token]));

  const visibleEvents = (rawEvents ?? []).filter(
    (e) =>
      e.status === "published" ||
      e.created_by === params.userId ||
      params.role === "admin" ||
      (e.club_id && myOrganizerClubs.has(e.club_id))
  );

  const events: EventSummary[] = await Promise.all(
    visibleEvents.map(async (e) => {
      const evRsvps = (rsvps ?? []).filter((r) => r.event_id === e.id);
      const confirmedCount = evRsvps.filter((r) => r.status === "confirmed").length;
      const waitlistedCount = evRsvps.filter((r) => r.status === "waitlisted").length;
      const checkedInCount = (checkins ?? []).filter((c) => c.event_id === e.id).length;
      const myRsvp = evRsvps.find((r) => r.user_id === params.userId) ?? null;
      const ticketToken = myTicketByEvent.get(e.id) ?? null;
      const qrDataUrl = ticketToken
        ? await QRCode.toDataURL(ticketToken, {
            width: 240,
            margin: 2,
            color: { dark: "#101828", light: "#FFFFFF" },
          })
        : null;

      return {
        id: e.id,
        clubId: e.club_id,
        clubName: e.club_id ? (clubMap.get(e.club_id)?.name ?? null) : null,
        title: e.title,
        description: e.description,
        venueLabel:
          (e.location_id ? locMap.get(e.location_id) : null) ??
          (e.venue_text || "Campus Main Venue"),
        startsAt: e.starts_at,
        endsAt: e.ends_at,
        capacity: e.capacity,
        status: e.status,
        confirmedCount,
        waitlistedCount,
        checkedInCount,
        myRsvpStatus: myRsvp?.status ?? null,
        myTicketToken: ticketToken,
        myTicketQrDataUrl: qrDataUrl,
        canManage:
          params.role === "admin" ||
          params.role === "faculty" ||
          params.role === "security" ||
          e.created_by === params.userId ||
          Boolean(e.club_id && myOrganizerClubs.has(e.club_id)),
      };
    })
  );

  return {
    migrationRequired: false,
    clubs,
    events,
    locations,
    canOrganize:
      params.role === "admin" || params.role === "faculty" || myOrganizerClubs.size > 0,
  };
}
