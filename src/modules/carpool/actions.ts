"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";

const createTripSchema = z.object({
  origin: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  departureAt: z.string().min(10),
  totalSeats: z.coerce.number().int().min(1).max(8),
  costShareNote: z.string().trim().max(120).default("Split fuel equally"),
  womenOnly: z.boolean().default(false),
  vehicleType: z.enum(["car", "bike", "auto_share", "cab_share"]).default("car"),
  isRecurring: z.boolean().default(false),
  recurrenceNote: z.string().trim().max(120).optional(),
});

export async function createCarpoolTripAction(input: z.infer<typeof createTripSchema>) {
  const ctx = await requireAuth();
  const parsed = createTripSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid trip." };

  const admin = createAdminClient();
  const { error } = await admin.from("carpool_trips").insert({
    driver_id: ctx.userId,
    origin: parsed.data.origin,
    destination: parsed.data.destination,
    departure_at: new Date(parsed.data.departureAt).toISOString(),
    total_seats: parsed.data.totalSeats,
    seats_available: parsed.data.totalSeats,
    cost_share_note: parsed.data.costShareNote,
    women_only: parsed.data.womenOnly,
    vehicle_type: parsed.data.vehicleType,
    is_recurring: parsed.data.isRecurring,
    recurrence_note: parsed.data.recurrenceNote || null,
    status: "open",
    is_seed: false,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/carpool");
  return { ok: true };
}

export async function requestCarpoolSeatAction(input: { tripId: string; note?: string }) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: trip } = await admin
    .from("carpool_trips")
    .select("id, driver_id, origin, destination, seats_available, status")
    .eq("id", input.tripId)
    .maybeSingle();

  if (!trip || trip.status !== "open" || trip.seats_available < 1) {
    return { ok: false, error: "This trip has no available seats." };
  }
  if (trip.driver_id === ctx.userId) return { ok: false, error: "You are the driver for this trip." };

  const { error } = await admin.from("carpool_requests").upsert(
    {
      trip_id: trip.id,
      rider_id: ctx.userId,
      seats_requested: 1,
      note: input.note?.trim() || "",
      status: "pending",
      is_seed: false,
    },
    { onConflict: "trip_id,rider_id" }
  );
  if (error) return { ok: false, error: error.message };

  await admin.from("notifications").insert({
    user_id: trip.driver_id,
    type: "announcement",
    title: `Carpool Request: ${trip.origin} → ${trip.destination}`,
    message: `${ctx.profile.full_name} requested 1 seat on your ride.`,
    link: "/carpool",
    is_seed: false,
  });

  revalidatePath("/carpool");
  return { ok: true };
}

export async function respondCarpoolRequestAction(input: {
  requestId: string;
  decision: "accepted" | "declined";
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: req } = await admin
    .from("carpool_requests")
    .select("id, trip_id, rider_id")
    .eq("id", input.requestId)
    .maybeSingle();
  if (!req) return { ok: false, error: "Request not found." };

  const { data: trip } = await admin
    .from("carpool_trips")
    .select("id, driver_id")
    .eq("id", req.trip_id)
    .maybeSingle();
  if (!trip || trip.driver_id !== ctx.userId) return { ok: false, error: "Forbidden." };

  if (input.decision === "accepted") {
    const { error } = await admin.rpc(
      "accept_carpool_request" as never,
      { p_request_id: req.id } as never
    );
    if (error) return { ok: false, error: error.message };
  } else {
    await admin.from("carpool_requests").update({ status: "declined" }).eq("id", req.id);
  }

  revalidatePath("/carpool");
  return { ok: true };
}

export async function cancelCarpoolRequestAction(requestId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: req } = await admin
    .from("carpool_requests")
    .select("id, rider_id")
    .eq("id", requestId)
    .maybeSingle();
  if (!req || (req.rider_id !== ctx.userId && ctx.profile.role !== "admin")) {
    return { ok: false, error: "Forbidden." };
  }

  const { error } = await admin.rpc(
    "cancel_carpool_request" as never,
    { p_request_id: req.id } as never
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/carpool");
  return { ok: true };
}
