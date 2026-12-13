import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";
import type { SosEventItem } from "./types";

function isMissingTableError(msg?: string | null): boolean {
  if (!msg) return false;
  return /could not find the table|does not exist|relation .* does not exist/i.test(msg);
}

export interface SosWorkspaceData {
  migrationRequired: boolean;
  events: SosEventItem[];
  locations: Array<{ id: string; building: string; name: string }>;
  isResponder: boolean;
}

export async function getSosWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<SosWorkspaceData> {
  const supabase = await createClient();
  const admin = createAdminClient();
  const isResponder = ["admin", "security", "warden"].includes(params.role);

  const { data: locs } = await supabase
    .from("locations")
    .select("id, building, name")
    .eq("is_active", true)
    .order("building")
    .limit(60);

  const { data: rawEvents, error } = await admin
    .from("sos_events")
    .select(
      "id, user_id, status, building_label, initial_lat, initial_lng, live_lat, live_lng, message, responder_id, is_false_alarm, created_at, resolved_at"
    )
    .order("created_at", { ascending: false })
    .limit(50);

  if (error && isMissingTableError(error.message)) {
    return {
      migrationRequired: true,
      events: [],
      locations: locs ?? [],
      isResponder,
    };
  }

  // Strictly enforce responder vs own-event scoping
  const visible = (rawEvents ?? []).filter((e) => isResponder || e.user_id === params.userId);
  const eventIds = visible.map((e) => e.id);

  const [{ data: logs }, { data: profiles }] = await Promise.all([
    eventIds.length
      ? admin
          .from("sos_response_logs")
          .select("id, sos_event_id, actor_id, action, note, created_at")
          .in("sos_event_id", eventIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    admin.from("profiles").select("id, full_name, phone, roll_or_employee_id, hostel_block"),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const events: SosEventItem[] = visible.map((e) => {
    const u = profMap.get(e.user_id);
    const resp = e.responder_id ? profMap.get(e.responder_id) : null;
    return {
      id: e.id,
      userId: e.user_id,
      userName: u?.full_name ?? "Campus User",
      userPhone: u?.phone ?? null,
      userRollId: u?.roll_or_employee_id ?? null,
      hostelBlock: u?.hostel_block ?? null,
      status: e.status,
      buildingLabel: e.building_label,
      initialLat: e.initial_lat,
      initialLng: e.initial_lng,
      liveLat: e.live_lat,
      liveLng: e.live_lng,
      message: e.message,
      responderName: resp?.full_name ?? null,
      isFalseAlarm: e.is_false_alarm,
      createdAt: e.created_at,
      resolvedAt: e.resolved_at,
      logs: (logs ?? [])
        .filter((l) => l.sos_event_id === e.id)
        .map((l) => ({
          id: l.id,
          actorName: profMap.get(l.actor_id)?.full_name ?? "System",
          action: l.action,
          note: l.note,
          createdAt: l.created_at,
        })),
    };
  });

  return {
    migrationRequired: false,
    events,
    locations: locs ?? [],
    isResponder,
  };
}
