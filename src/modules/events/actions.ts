"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyCampusIdToken } from "@/modules/digital-id/lib/token";
import { checkInAttendeeSchema, createClubSchema, createEventSchema } from "./schemas";

export async function createClubAction(input: {
  name: string;
  category?: string;
  description?: string;
}) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin" && ctx.profile.role !== "faculty") {
    return { ok: false, error: "Only faculty advisors or admins can create clubs." };
  }

  const parsed = createClubSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid club fields." };
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const admin = createAdminClient();
  const { data: club, error } = await admin
    .from("clubs")
    .insert({
      name: parsed.data.name,
      slug,
      category: parsed.data.category,
      description: parsed.data.description,
      faculty_advisor_id: ctx.userId,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !club) return { ok: false, error: error?.message ?? "Failed to create club." };

  await admin.from("club_members").upsert(
    {
      club_id: club.id,
      user_id: ctx.userId,
      role: "organizer",
      is_seed: false,
    },
    { onConflict: "club_id,user_id" }
  );

  revalidatePath("/events");
  return { ok: true, clubId: club.id };
}

export async function createEventAction(input: {
  clubId?: string | null;
  title: string;
  description?: string;
  locationId?: string | null;
  venueText?: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  status?: "draft" | "published";
}) {
  const ctx = await requireAuth();
  const parsed = createEventSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid event fields." };
  }

  const admin = createAdminClient();
  const canCreate =
    ctx.profile.role === "admin" ||
    ctx.profile.role === "faculty" ||
    (parsed.data.clubId
      ? Boolean(
          (
            await admin
              .from("club_members")
              .select("id")
              .eq("club_id", parsed.data.clubId)
              .eq("user_id", ctx.userId)
              .eq("role", "organizer")
              .maybeSingle()
          ).data
        )
      : false);

  if (!canCreate) {
    return { ok: false, error: "Only club organizers, faculty, or admins can create events." };
  }

  const { data: event, error } = await admin
    .from("events")
    .insert({
      club_id: parsed.data.clubId || null,
      title: parsed.data.title,
      description: parsed.data.description,
      location_id: parsed.data.locationId || null,
      venue_text: parsed.data.venueText,
      starts_at: new Date(parsed.data.startsAt).toISOString(),
      ends_at: new Date(parsed.data.endsAt).toISOString(),
      capacity: parsed.data.capacity,
      status: parsed.data.status,
      created_by: ctx.userId,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !event) return { ok: false, error: error?.message ?? "Failed to create event." };
  revalidatePath("/events");
  return { ok: true, eventId: event.id };
}

export async function rsvpEventAction(eventId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();

  // Call atomic DB RPC rsvp_to_event which locks event row & enforces capacity/waitlist
  const { data, error } = await admin.rpc(
    "rsvp_to_event" as never,
    { p_event_id: eventId, p_user_id: ctx.userId } as never
  );

  if (error) {
    // Graceful fallback if 0023_fix_rsvp_rpc.sql has not been applied yet (42702 ambiguous rsvp_id)
    if (error.code === "42702") {
      const { data: ev } = await admin
        .from("events")
        .select("id, title, capacity, status")
        .eq("id", eventId)
        .maybeSingle();
      if (!ev || ev.status !== "published") {
        return { ok: false, error: "Event is not open for RSVP." };
      }
      const { count } = await admin
        .from("event_rsvps")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "confirmed");
      const status = (count ?? 0) < ev.capacity ? "confirmed" : "waitlisted";
      const { data: rsvp, error: rErr } = await admin
        .from("event_rsvps")
        .upsert(
          { event_id: eventId, user_id: ctx.userId, status, is_seed: false },
          { onConflict: "event_id,user_id" }
        )
        .select("id")
        .single();
      if (rErr || !rsvp) return { ok: false, error: rErr?.message ?? "RSVP failed." };
      if (status === "confirmed") {
        await admin.from("event_tickets").upsert(
          {
            event_id: eventId,
            rsvp_id: rsvp.id,
            user_id: ctx.userId,
            qr_token: `cfevt_${crypto.randomUUID().replace(/-/g, "")}`,
            is_active: true,
            is_seed: false,
          },
          { onConflict: "rsvp_id" }
        );
      }
      revalidatePath("/events");
      return { ok: true, status };
    }
    return { ok: false, error: error.message };
  }
  const row = Array.isArray(data) ? (data[0] as { rsvp_status?: string } | undefined) : undefined;
  revalidatePath("/events");
  return {
    ok: true,
    status: row?.rsvp_status ?? "confirmed",
  };
}

export async function cancelRsvpAction(eventId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();

  const { error } = await admin
    .from("event_rsvps")
    .update({ status: "cancelled" })
    .eq("event_id", eventId)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/events");
  return { ok: true };
}

export async function checkInAttendeeAction(input: { eventId: string; qrPayload: string }) {
  const ctx = await requireAuth();
  const parsed = checkInAttendeeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid QR payload." };
  }

  const admin = createAdminClient();
  const { data: event } = await admin
    .from("events")
    .select("id, club_id, created_by, title")
    .eq("id", parsed.data.eventId)
    .maybeSingle();

  if (!event) return { ok: false, error: "Event not found." };

  const canScan =
    ctx.profile.role === "admin" ||
    ctx.profile.role === "faculty" ||
    ctx.profile.role === "security" ||
    event.created_by === ctx.userId;

  if (!canScan) {
    return { ok: false, error: "Only event organizers, faculty, security, or admins can check in attendees." };
  }

  const payload = parsed.data.qrPayload.trim();
  let attendeeUserId: string | null = null;
  let ticketId: string | null = null;
  let method: "event_ticket" | "digital_id" = "event_ticket";

  if (payload.startsWith("cfid1.")) {
    // Digital Campus ID fallback check-in
    const idCheck = verifyCampusIdToken(payload);
    if (!idCheck.valid) return { ok: false, error: idCheck.reason };
    attendeeUserId = idCheck.payload.uid;
    method = "digital_id";

    const { data: rsvp } = await admin
      .from("event_rsvps")
      .select("id, status")
      .eq("event_id", event.id)
      .eq("user_id", attendeeUserId)
      .maybeSingle();

    if (!rsvp || rsvp.status !== "confirmed") {
      return { ok: false, error: "Campus ID verified, but this user has no confirmed RSVP for this event." };
    }
  } else {
    // Standard event QR ticket
    const { data: ticket } = await admin
      .from("event_tickets")
      .select("id, event_id, user_id, is_active")
      .eq("qr_token", payload)
      .maybeSingle();

    if (!ticket || !ticket.is_active) {
      return { ok: false, error: "Invalid or inactive event ticket QR." };
    }
    if (ticket.event_id !== event.id) {
      return { ok: false, error: "This ticket belongs to a different event." };
    }
    attendeeUserId = ticket.user_id;
    ticketId = ticket.id;
  }

  // Duplicate scan check
  const { data: existing } = await admin
    .from("event_checkins")
    .select("id, checked_in_at")
    .eq("event_id", event.id)
    .eq("user_id", attendeeUserId)
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      error: `Duplicate scan rejected — attendee already checked in at ${new Date(existing.checked_in_at).toLocaleTimeString()}.`,
    };
  }

  const { error: insErr } = await admin.from("event_checkins").insert({
    event_id: event.id,
    user_id: attendeeUserId,
    ticket_id: ticketId,
    checked_in_by: ctx.userId,
    method,
    is_seed: false,
  });

  if (insErr) return { ok: false, error: insErr.message };

  const { data: attendee } = await admin
    .from("profiles")
    .select("full_name, roll_or_employee_id")
    .eq("id", attendeeUserId)
    .maybeSingle();

  revalidatePath("/events");
  return {
    ok: true,
    attendeeName: attendee?.full_name ?? "Attendee",
    method,
  };
}
