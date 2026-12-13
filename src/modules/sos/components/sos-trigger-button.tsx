"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertOctagon, Siren, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UserRole } from "@/types/domain";
import { triggerSosAction, updateSosStatusAction } from "../actions";

const HOLD_MS = 2000;

function playEmergencyBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function SosTopbarButton({ role }: { role: UserRole }) {
  const router = useRouter();
  const [openModal, setOpenModal] = React.useState(false);
  const [building, setBuilding] = React.useState("Academic Block 1");
  const [message, setMessage] = React.useState("");
  const [holdPct, setHoldPct] = React.useState(0);
  const [holding, setHolding] = React.useState(false);
  const [cancelWindow, setCancelWindow] = React.useState<{ eventId: string; secondsLeft: number } | null>(null);
  const holdTimerRef = React.useRef<number | null>(null);

  const canTrigger = role === "student" || role === "faculty" || role === "staff";

  React.useEffect(() => {
    if (!cancelWindow) return;
    const t = window.setTimeout(() => {
      setCancelWindow((prev) =>
        !prev || prev.secondsLeft <= 1
          ? null
          : { ...prev, secondsLeft: prev.secondsLeft - 1 }
      );
    }, 1000);
    return () => window.clearTimeout(t);
  }, [cancelWindow]);

  if (!canTrigger) return null;

  async function fireSos() {
    setHolding(false);
    setHoldPct(0);

    let lat: number | null = null;
    let lng: number | null = null;

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 4000,
          })
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        // Explicit fallback to manual/last building if permission denied
      }
    }

    const res = await triggerSosAction({
      buildingLabel: building.trim() || "Campus Location",
      lat,
      lng,
      message: message.trim(),
    });

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    setOpenModal(false);
    setCancelWindow({ eventId: res.sosEventId!, secondsLeft: 5 });
    toast.error("EMERGENCY SOS SENT to Campus Security, Admin & Warden! You have 5s to cancel if accidental.");
    router.refresh();
  }

  function startHold() {
    if (holding) return;
    setHolding(true);
    const started = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - started;
      const pct = Math.min(100, Math.round((elapsed / HOLD_MS) * 100));
      setHoldPct(pct);
      if (elapsed >= HOLD_MS) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        void fireSos();
      }
    }, 50);
  }

  function stopHold() {
    setHolding(false);
    setHoldPct(0);
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  async function cancelAccidental() {
    if (!cancelWindow) return;
    await updateSosStatusAction({
      sosEventId: cancelWindow.eventId,
      status: "cancelled",
      note: "Cancelled by user within 5-second grace window.",
    });
    setCancelWindow(null);
    toast.success("SOS alert cancelled and live location purged.");
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        className="h-8 gap-1.5 font-semibold"
        onClick={() => setOpenModal(true)}
        aria-label="Open Emergency SOS trigger"
      >
        <Siren className="h-3.5 w-3.5" />
        <span>SOS</span>
      </Button>

      {cancelWindow ? (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-xl border border-destructive bg-destructive px-4 py-3 text-sm text-white shadow-xl">
          <span>SOS Active — cancel within {cancelWindow.secondsLeft}s?</span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void cancelAccidental()}
          >
            Cancel SOS
          </Button>
        </div>
      ) : null}

      {openModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-destructive/40 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-destructive">
                <AlertOctagon className="h-5 w-5" />
                <h2 className="text-base font-bold">Emergency Campus SOS</h2>
              </div>
              <Button type="button" size="icon" variant="ghost" onClick={() => setOpenModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>Location Privacy Notice (Before Asking Permission):</strong> When you hold
              to trigger SOS, your browser will ask for GPS coordinates so Security can locate you.
              If you deny GPS, we fall back to your building selection below. Live location updates
              stop and are permanently deleted as soon as the SOS is resolved.
            </div>

            <div className="space-y-2">
              <Input
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="Building / Landmark (fallback if GPS denied)"
              />
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Optional short emergency note (e.g. Medical help needed)"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onPointerDown={startHold}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") startHold();
                }}
                onKeyUp={stopHold}
                className="relative w-full overflow-hidden rounded-xl bg-destructive px-4 py-3.5 text-sm font-bold text-white shadow-sm select-none"
              >
                <span
                  className="absolute inset-y-0 left-0 bg-black/25 transition-all"
                  style={{ width: `${holdPct}%` }}
                />
                <span className="relative z-10">
                  {holding
                    ? `Keep holding… ${holdPct}%`
                    : "HOLD FOR 2 SECONDS TO TRIGGER SOS"}
                </span>
              </button>
              <p className="text-center text-[11px] text-muted-foreground">
                You will still have a 5-second cancel window after triggering.{" "}
                <Link href="/sos" className="underline" onClick={() => setOpenModal(false)}>
                  Open SOS Center
                </Link>
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function SosResponderLiveBanner({ role }: { role: UserRole }) {
  const [liveAlert, setLiveAlert] = React.useState<{ id: string; building: string } | null>(null);
  const isResponder = role === "admin" || role === "security" || role === "warden";

  React.useEffect(() => {
    if (!isResponder) return;
    const supabase = createClient();
    const channel = supabase
      .channel("campusflow-sos-live-banner")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sos_events" },
        (payload) => {
          const row = payload.new as { id?: string; building_label?: string; status?: string };
          if (row.id && row.status === "triggered") {
            setLiveAlert({ id: row.id, building: row.building_label ?? "Campus" });
            playEmergencyBeep();
            toast.error(`LIVE EMERGENCY SOS at ${row.building_label ?? "Campus"}!`);
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isResponder]);

  if (!isResponder || !liveAlert) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-destructive px-4 py-2 text-xs font-semibold text-white">
      <div className="flex items-center gap-2">
        <Siren className="h-4 w-4 animate-pulse" />
        <span>ACTIVE EMERGENCY SOS REPORTED AT {liveAlert.building.toUpperCase()}</span>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href="/sos"
          className="rounded bg-white px-2.5 py-1 text-destructive hover:bg-white/90"
        >
          Respond Now
        </Link>
        <button
          type="button"
          onClick={() => setLiveAlert(null)}
          className="rounded p-1 hover:bg-white/20"
          aria-label="Dismiss SOS banner"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
