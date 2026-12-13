"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/server/audit/log";
import {
  triggerSosSchema,
  updateSosLiveLocationSchema,
  updateSosStatusSchema,
} from "./schemas";
import { canTriggerSos } from "./lib/sos-rules";

export async function triggerSosAction(input: {
  buildingLabel?: string;
  lat?: number | null;
  lng?: number | null;
  message?: string;
}) {
  const ctx = await requireAuth();
  const parsed = triggerSosSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid SOS payload." };
  }

  const admin = createAdminClient();

  // Abuse protection: rate limit recent SOS triggers per user
  const { data: recentEvents, error: probeErr } = await admin
    .from("sos_events")
    .select("created_at")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(5);

  if (probeErr && /could not find the table|does not exist/i.test(probeErr.message)) {
    return {
      ok: false,
      error: "Apply migration 0015_emergency_sos.sql in Supabase SQL Editor to activate live SOS.",
    };
  }

  const limitCheck = canTriggerSos((recentEvents ?? []).map((r) => r.created_at));
  if (!limitCheck.allowed) {
    return { ok: false, error: limitCheck.reason };
  }

  const { data: sos, error } = await admin
    .from("sos_events")
    .insert({
      user_id: ctx.userId,
      status: "triggered",
      building_label: parsed.data.buildingLabel,
      initial_lat: parsed.data.lat ?? null,
      initial_lng: parsed.data.lng ?? null,
      live_lat: parsed.data.lat ?? null,
      live_lng: parsed.data.lng ?? null,
      message: parsed.data.message,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !sos) return { ok: false, error: error?.message ?? "Failed to trigger SOS." };

  await admin.from("sos_response_logs").insert({
    sos_event_id: sos.id,
    actor_id: ctx.userId,
    action: "triggered",
    note: parsed.data.message || `SOS triggered at ${parsed.data.buildingLabel}`,
    is_seed: false,
  });

  // Notify ALL admins, security, and relevant hostel warden in real time
  const { data: responders } = await admin
    .from("profiles")
    .select("id, role, hostel_block")
    .in("role", ["admin", "security", "warden"])
    .eq("is_active", true);

  const relevantResponders = (responders ?? []).filter(
    (r) =>
      r.role === "admin" ||
      r.role === "security" ||
      (r.role === "warden" &&
        (!r.hostel_block || !ctx.profile.hostel_block || r.hostel_block === ctx.profile.hostel_block))
  );

  if (relevantResponders.length > 0) {
    await admin.from("notifications").insert(
      relevantResponders.map((r) => ({
        user_id: r.id,
        type: "sos_alert" as const,
        title: `EMERGENCY SOS — ${ctx.profile.full_name}`,
        message: `Location: ${parsed.data.buildingLabel}.${
          parsed.data.lat && parsed.data.lng
            ? ` Coords: ${parsed.data.lat.toFixed(5)}, ${parsed.data.lng.toFixed(5)}.`
            : ""
        } ${parsed.data.message}`,
        link: "/sos",
        is_seed: false,
      }))
    );
  }

  revalidatePath("/sos");
  return { ok: true, sosEventId: sos.id };
}

export async function updateSosLiveLocationAction(input: {
  sosEventId: string;
  lat: number;
  lng: number;
}) {
  const ctx = await requireAuth();
  const parsed = updateSosLiveLocationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid coordinates." };

  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("sos_events")
    .select("id, user_id, status")
    .eq("id", parsed.data.sosEventId)
    .maybeSingle();

  if (!ev || ev.user_id !== ctx.userId) return { ok: false, error: "Forbidden." };
  if (!["triggered", "acknowledged", "responding"].includes(ev.status)) {
    return { ok: false, error: "Live location sharing stops automatically once SOS is closed." };
  }

  await admin
    .from("sos_events")
    .update({ live_lat: parsed.data.lat, live_lng: parsed.data.lng })
    .eq("id", ev.id);

  return { ok: true };
}

export async function updateSosStatusAction(input: {
  sosEventId: string;
  status: "acknowledged" | "responding" | "resolved" | "cancelled" | "false_alarm";
  note?: string;
}) {
  const ctx = await requireAuth();
  const parsed = updateSosStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid status update." };

  const admin = createAdminClient();
  const { data: ev } = await admin
    .from("sos_events")
    .select("id, user_id, status")
    .eq("id", parsed.data.sosEventId)
    .maybeSingle();

  if (!ev) return { ok: false, error: "SOS event not found." };

  if (parsed.data.status === "cancelled") {
    if (ev.user_id !== ctx.userId && ctx.profile.role !== "admin") {
      return { ok: false, error: "Only the triggering user or admin can cancel." };
    }
  } else if (parsed.data.status === "false_alarm") {
    if (ctx.profile.role !== "admin") {
      return { ok: false, error: "Only admins can mark an SOS as a false alarm." };
    }
  } else if (!["admin", "security", "warden"].includes(ctx.profile.role)) {
    return { ok: false, error: "Only Security, Wardens, or Admins can respond to SOS alerts." };
  }

  const isClosing = ["resolved", "cancelled", "false_alarm"].includes(parsed.data.status);

  await admin
    .from("sos_events")
    .update({
      status: parsed.data.status,
      responder_id: parsed.data.status !== "cancelled" ? ctx.userId : undefined,
      is_false_alarm: parsed.data.status === "false_alarm" ? true : undefined,
      live_lat: isClosing ? null : undefined,
      live_lng: isClosing ? null : undefined,
      resolved_at: isClosing ? new Date().toISOString() : undefined,
    })
    .eq("id", ev.id);

  await admin.from("sos_response_logs").insert({
    sos_event_id: ev.id,
    actor_id: ctx.userId,
    action: parsed.data.status,
    note: parsed.data.note ?? `Status changed to ${parsed.data.status}`,
    is_seed: false,
  });

  if (parsed.data.status === "false_alarm") {
    await writeAuditLog({
      actorId: ctx.userId,
      action: "sos_marked_false_alarm",
      entityType: "sos_event",
      entityId: ev.id,
      newData: { note: parsed.data.note ?? "" },
    });
  }

  if (ev.user_id !== ctx.userId) {
    await admin.from("notifications").insert({
      user_id: ev.user_id,
      type: "sos_alert",
      title: `SOS Update: ${parsed.data.status.toUpperCase()}`,
      message: `${ctx.profile.full_name} updated your SOS alert to "${parsed.data.status}". ${
        isClosing ? "Live location tracking has been purged." : ""
      }`,
      link: "/sos",
      is_seed: false,
    });
  }

  revalidatePath("/sos");
  return { ok: true };
}
