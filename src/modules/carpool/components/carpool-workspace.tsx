"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Car, CheckCircle2, Loader2, Plus, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CarpoolWorkspaceData } from "../queries";
import {
  cancelCarpoolRequestAction,
  createCarpoolTripAction,
  requestCarpoolSeatAction,
  respondCarpoolRequestAction,
} from "../actions";

export function CarpoolWorkspace({ data }: { data: CarpoolWorkspaceData }) {
  const router = useRouter();
  const [origin, setOrigin] = React.useState("Hostel Block A");
  const [destination, setDestination] = React.useState("City Railway Station");
  const [departureAt, setDepartureAt] = React.useState("");
  const [totalSeats, setTotalSeats] = React.useState("3");
  const [costShare, setCostShare] = React.useState("₹100/seat fuel split");
  const [vehicleType, setVehicleType] = React.useState<"car" | "bike" | "auto_share" | "cab_share">("cab_share");
  const [womenOnly, setWomenOnly] = React.useState(false);
  const [isRecurring, setIsRecurring] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0018 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0018_carpool.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            Ride &amp; Carpool Board.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createCarpoolTripAction({
        origin,
        destination,
        departureAt,
        totalSeats: Number(totalSeats) || 3,
        costShareNote: costShare,
        womenOnly,
        vehicleType,
        isRecurring,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Carpool trip posted!");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Car className="h-4 w-4 text-brand-blue" />
            Post a Campus Ride / Carpool
          </CardTitle>
          <CardDescription>
            Seats decrement atomically in PostgreSQL when accepted. Safety contact info is unlocked only after acceptance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePost} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="From" required />
              <Input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="To" required />
              <Input type="datetime-local" value={departureAt} onChange={(e) => setDepartureAt(e.target.value)} required />
              <Input type="number" min={1} max={8} value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} placeholder="Seats" required />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as "car" | "bike" | "auto_share" | "cab_share")}
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="cab_share">Shared Cab</option>
                <option value="car">Personal Car</option>
                <option value="auto_share">Auto Share</option>
                <option value="bike">Two-Wheeler</option>
              </select>
              <Input value={costShare} onChange={(e) => setCostShare(e.target.value)} placeholder="Cost-share note" />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={womenOnly} onChange={(e) => setWomenOnly(e.target.checked)} />
                Women-only ride
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
                Recurring weekly route
              </label>
              <Button type="submit" size="sm" variant="brand" disabled={submitting}>
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Post Ride
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {data.requests.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ride Requests</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {data.requests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">
                    {r.tripLabel} — {r.riderName}
                    {r.riderPhone ? <span className="ml-2 font-mono text-xs">{r.riderPhone}</span> : null}
                  </p>
                  {r.note ? <p className="text-xs text-muted-foreground">{r.note}</p> : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={r.status === "accepted" ? "success" : r.status === "pending" ? "warning" : "secondary"}>
                    {r.status}
                  </Badge>
                  {r.canRespond ? (
                    <>
                      <Button
                        size="sm"
                        variant="brand"
                        onClick={async () => {
                          const res = await respondCarpoolRequestAction({ requestId: r.id, decision: "accepted" });
                          if (res.ok) toast.success("Rider accepted — seat decremented atomically.");
                          else toast.error(res.error);
                          router.refresh();
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await respondCarpoolRequestAction({ requestId: r.id, decision: "declined" });
                          router.refresh();
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Decline
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {data.trips.map((t) => (
          <Card key={t.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={t.seatsAvailable > 0 ? "success" : "secondary"}>
                  <span className="tabular-nums">
                    {t.seatsAvailable}/{t.totalSeats} seats left
                  </span>
                </Badge>
                <div className="flex gap-1.5">
                  {t.womenOnly ? <Badge variant="info">Women-Only</Badge> : null}
                  {t.isRecurring ? <Badge variant="outline">Recurring</Badge> : null}
                </div>
              </div>
              <CardTitle className="text-base">
                {t.origin} → {t.destination}
              </CardTitle>
              <CardDescription>
                {new Date(t.departureAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} · {t.vehicleType.replace("_", " ")} · {t.driverName}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">{t.costShareNote}</p>
              {t.driverPhone ? (
                <p className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-mono text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Safety contact unlocked: {t.driverPhone}
                </p>
              ) : null}
              <div className="flex gap-2 pt-1">
                {!t.isDriver && !t.myRequestStatus && t.seatsAvailable > 0 ? (
                  <Button
                    size="sm"
                    variant="brand"
                    onClick={async () => {
                      const res = await requestCarpoolSeatAction({ tripId: t.id });
                      if (res.ok) toast.success("Seat requested!");
                      else toast.error(res.error);
                      router.refresh();
                    }}
                  >
                    Request Seat
                  </Button>
                ) : null}
                {t.myRequestId && ["pending", "accepted"].includes(t.myRequestStatus ?? "") ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const res = await cancelCarpoolRequestAction(t.myRequestId!);
                      if (res.ok) toast.success("Ride request cancelled (seat restored).");
                      else toast.error(res.error);
                      router.refresh();
                    }}
                  >
                    Cancel Request
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
