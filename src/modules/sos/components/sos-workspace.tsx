"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Flag,
  MapPin,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { UserRole } from "@/types/domain";
import type { SosWorkspaceData } from "../queries";
import { formatCoordinatesSummary } from "../lib/sos-rules";
import { updateSosStatusAction } from "../actions";

interface SosWorkspaceProps {
  role: UserRole;
  data: SosWorkspaceData;
}

export function SosWorkspace({ role, data }: SosWorkspaceProps) {
  const router = useRouter();

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0015 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0015_emergency_sos.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to enable
            live Emergency SOS &amp; response logs.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const activeEvents = data.events.filter((e) =>
    ["triggered", "acknowledged", "responding"].includes(e.status)
  );
  const pastEvents = data.events.filter(
    (e) => !["triggered", "acknowledged", "responding"].includes(e.status)
  );

  async function handleStatus(
    sosEventId: string,
    status: "acknowledged" | "responding" | "resolved" | "false_alarm"
  ) {
    const note =
      status === "false_alarm"
        ? window.prompt("Audit note for marking false alarm:") ?? "Verified false alarm"
        : undefined;
    const res = await updateSosStatusAction({ sosEventId, status, note });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`SOS updated to ${status}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Privacy & Retention Policy Card */}
      <Card className="border-border/80 bg-secondary/30">
        <CardHeader className="py-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldAlert className="h-4 w-4 text-destructive" />
            Privacy, Consent &amp; Live-Track Retention Policy
          </CardTitle>
          <CardDescription className="text-xs">
            GPS coordinates are requested only after explicit consent when triggering SOS. Live
            location updates run exclusively while an SOS is active and are automatically purged
            from the database upon resolution (retaining only the initial point and audit log).
            Coordinates are displayed map-free (building + lat/lng + copy link; no external Maps API).
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Active SOS Events */}
      <div className="space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-destructive">
          <Siren className="h-4 w-4" />
          Active SOS Alerts ({activeEvents.length})
        </h2>

        {activeEvents.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No active SOS emergencies right now. Use the red <strong>SOS</strong> button in the
              top bar (hold 2 seconds) if you need urgent campus security assistance.
            </CardContent>
          </Card>
        ) : (
          activeEvents.map((ev) => {
            const coords = formatCoordinatesSummary(
              ev.liveLat ?? ev.initialLat,
              ev.liveLng ?? ev.initialLng
            );
            return (
              <Card key={ev.id} className="border-destructive/50 shadow-md">
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="danger">{ev.status.toUpperCase()}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(ev.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                      </span>
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {ev.userName}{" "}
                      {ev.userRollId ? (
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          ({ev.userRollId})
                        </span>
                      ) : null}
                    </CardTitle>
                    <CardDescription>
                      {ev.buildingLabel}
                      {ev.userPhone ? ` · Phone: ${ev.userPhone}` : ""}
                      {ev.responderName ? ` · Responder: ${ev.responderName}` : ""}
                    </CardDescription>
                  </div>

                  {data.isResponder ? (
                    <div className="flex flex-wrap gap-2">
                      {ev.status === "triggered" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={() => void handleStatus(ev.id, "acknowledged")}
                        >
                          Acknowledge
                        </Button>
                      ) : null}
                      {ev.status !== "responding" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStatus(ev.id, "responding")}
                        >
                          En Route / Responding
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        onClick={() => void handleStatus(ev.id, "resolved")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Resolve &amp; Purge Live Track
                      </Button>
                      {role === "admin" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleStatus(ev.id, "false_alarm")}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          False Alarm
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {ev.message ? <p>{ev.message}</p> : null}

                  {/* Map-free Coordinates Display */}
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
                    <MapPin className="h-4 w-4 text-destructive" />
                    <span className="font-semibold">{ev.buildingLabel}</span>
                    {coords ? (
                      <>
                        <code className="font-mono">{coords.text}</code>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              `${ev.buildingLabel} (${coords.text}) ${coords.geoUri}`
                            );
                            toast.success("Coordinates copied to clipboard.");
                          }}
                        >
                          <Copy className="h-3 w-3" />
                          Copy Coords
                        </Button>
                      </>
                    ) : (
                      <span className="text-muted-foreground">(GPS not shared — manual building fallback)</span>
                    )}
                  </div>

                  {/* Response Log Timeline */}
                  <div className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                    {ev.logs.map((l) => (
                      <p key={l.id}>
                        <strong>{l.action.toUpperCase()}</strong> by {l.actorName} (
                        {new Date(l.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}): {l.note}
                      </p>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Resolved / Past SOS History */}
      {pastEvents.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resolved SOS History (Live Track Purged)</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {pastEvents.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">
                    {ev.userName} · {ev.buildingLabel}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(ev.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                    {ev.responderName ? ` · Handled by ${ev.responderName}` : ""}
                  </p>
                </div>
                <Badge variant={ev.isFalseAlarm ? "warning" : "secondary"}>{ev.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
