import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface CarpoolTripView {
  id: string;
  driverId: string;
  driverName: string;
  // Safety privacy: driver phone visible ONLY to driver/admin OR accepted rider
  driverPhone: string | null;
  origin: string;
  destination: string;
  departureAt: string;
  totalSeats: number;
  seatsAvailable: number;
  costShareNote: string;
  womenOnly: boolean;
  vehicleType: string;
  isRecurring: boolean;
  recurrenceNote: string | null;
  status: string;
  myRequestId: string | null;
  myRequestStatus: string | null;
  isDriver: boolean;
}

export interface CarpoolRequestView {
  id: string;
  tripId: string;
  tripLabel: string;
  riderName: string;
  riderPhone: string | null;
  seatsRequested: number;
  note: string;
  status: string;
  canRespond: boolean;
}

export interface CarpoolWorkspaceData {
  migrationRequired: boolean;
  trips: CarpoolTripView[];
  requests: CarpoolRequestView[];
}

export async function getCarpoolWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<CarpoolWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawTrips, error } = await admin
    .from("carpool_trips")
    .select("*")
    .in("status", ["open", "full"])
    .order("departure_at", { ascending: true })
    .limit(60);

  if (error && isMissingTableError(error.message)) {
    return { migrationRequired: true, trips: [], requests: [] };
  }

  const [{ data: rawReqs }, { data: profiles }] = await Promise.all([
    admin.from("carpool_requests").select("*").order("created_at", { ascending: false }).limit(80),
    admin.from("profiles").select("id, full_name, phone"),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const trips: CarpoolTripView[] = (rawTrips ?? []).map((t) => {
    const driver = profMap.get(t.driver_id);
    const myReq = (rawReqs ?? []).find((r) => r.trip_id === t.id && r.rider_id === params.userId);
    const canSeePhone =
      t.driver_id === params.userId || params.role === "admin" || myReq?.status === "accepted";

    return {
      id: t.id,
      driverId: t.driver_id,
      driverName: driver?.full_name ?? "Driver",
      driverPhone: canSeePhone ? (driver?.phone ?? null) : null,
      origin: t.origin,
      destination: t.destination,
      departureAt: t.departure_at,
      totalSeats: t.total_seats,
      seatsAvailable: t.seats_available,
      costShareNote: t.cost_share_note,
      womenOnly: t.women_only,
      vehicleType: t.vehicle_type,
      isRecurring: t.is_recurring,
      recurrenceNote: t.recurrence_note,
      status: t.status,
      myRequestId: myReq?.id ?? null,
      myRequestStatus: myReq?.status ?? null,
      isDriver: t.driver_id === params.userId,
    };
  });

  const tripMap = new Map(trips.map((t) => [t.id, t]));
  const requests: CarpoolRequestView[] = (rawReqs ?? [])
    .filter((r) => {
      const t = tripMap.get(r.trip_id);
      return r.rider_id === params.userId || t?.driverId === params.userId || params.role === "admin";
    })
    .map((r) => {
      const t = tripMap.get(r.trip_id);
      const rider = profMap.get(r.rider_id);
      const showRiderPhone = r.status === "accepted" || r.rider_id === params.userId || params.role === "admin";
      return {
        id: r.id,
        tripId: r.trip_id,
        tripLabel: t ? `${t.origin} → ${t.destination}` : "Trip",
        riderName: rider?.full_name ?? "Rider",
        riderPhone: showRiderPhone ? (rider?.phone ?? null) : null,
        seatsRequested: r.seats_requested,
        note: r.note,
        status: r.status,
        canRespond: Boolean(r.status === "pending" && t?.driverId === params.userId),
      };
    });

  return { migrationRequired: false, trips, requests };
}
