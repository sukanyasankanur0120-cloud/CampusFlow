"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  QrCode,
  Ticket,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QRDisplay } from "@/components/shared/qr-display";
import { QRScanner } from "@/components/shared/qr-scanner";
import { EmptyState } from "@/components/shared/empty-state";
import type { EventsWorkspaceData } from "../queries";
import {
  cancelRsvpAction,
  checkInAttendeeAction,
  createClubAction,
  createEventAction,
  rsvpEventAction,
} from "../actions";

interface EventsWorkspaceProps {
  data: EventsWorkspaceData;
}

export function EventsWorkspace({ data }: EventsWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"browse" | "wallet" | "organizer">("browse");

  // Create Club / Event states
  const [clubName, setClubName] = React.useState("");
  const [clubCategory, setClubCategory] = React.useState("Technical");
  const [creatingClub, setCreatingClub] = React.useState(false);

  const [evClubId, setEvClubId] = React.useState(data.clubs[0]?.id ?? "");
  const [evTitle, setEvTitle] = React.useState("");
  const [evDesc, setEvDesc] = React.useState("");
  const [evVenue, setEvVenue] = React.useState("");
  const [evStarts, setEvStarts] = React.useState("");
  const [evEnds, setEvEnds] = React.useState("");
  const [evCapacity, setEvCapacity] = React.useState("100");
  const [creatingEvent, setCreatingEvent] = React.useState(false);

  // Door scanner states
  const [scanEventId, setScanEventId] = React.useState(
    data.events.find((e) => e.canManage)?.id ?? ""
  );
  const [manualQr, setManualQr] = React.useState("");
  const [checkingIn, setCheckingIn] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0011 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0011_events_clubs.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor and run{" "}
            <code>npm run seed:modules</code> to activate Events &amp; Clubs Hub.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const myTickets = data.events.filter((e) => e.myRsvpStatus === "confirmed" && e.myTicketToken);
  const manageableEvents = data.events.filter((e) => e.canManage);

  async function handleRsvp(eventId: string) {
    const res = await rsvpEventAction(eventId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.status === "waitlisted"
        ? "Event full — you were added to the waitlist with auto-promotion."
        : "RSVP confirmed! Your QR ticket is in your Ticket Wallet."
    );
    router.refresh();
  }

  async function handleCancelRsvp(eventId: string) {
    const res = await cancelRsvpAction(eventId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("RSVP cancelled. Next waitlisted student (if any) was promoted automatically.");
    router.refresh();
  }

  async function handleCreateClub(e: React.FormEvent) {
    e.preventDefault();
    setCreatingClub(true);
    try {
      const res = await createClubAction({ name: clubName, category: clubCategory });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Campus club created.");
      setClubName("");
      router.refresh();
    } finally {
      setCreatingClub(false);
    }
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setCreatingEvent(true);
    try {
      const res = await createEventAction({
        clubId: evClubId || null,
        title: evTitle,
        description: evDesc,
        venueText: evVenue,
        startsAt: evStarts,
        endsAt: evEnds,
        capacity: Number(evCapacity) || 50,
        status: "published",
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Event published to campus calendar!");
      setEvTitle("");
      setEvDesc("");
      router.refresh();
    } finally {
      setCreatingEvent(false);
    }
  }

  async function handleCheckIn(qrPayload: string) {
    if (!scanEventId) {
      toast.error("Select an event to scan tickets for.");
      return;
    }
    setCheckingIn(true);
    try {
      const res = await checkInAttendeeAction({ eventId: scanEventId, qrPayload });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Checked in ${res.attendeeName} (${res.method === "digital_id" ? "Digital Campus ID" : "Event Ticket"})`
      );
      setManualQr("");
      router.refresh();
    } finally {
      setCheckingIn(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "browse" ? "brand" : "outline"}
          onClick={() => setActiveTab("browse")}
        >
          <CalendarDays className="h-4 w-4" />
          Events &amp; Clubs ({data.events.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "wallet" ? "brand" : "outline"}
          onClick={() => setActiveTab("wallet")}
        >
          <Ticket className="h-4 w-4" />
          My Ticket Wallet ({myTickets.length})
        </Button>
        {data.canOrganize || manageableEvents.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant={activeTab === "organizer" ? "brand" : "outline"}
            onClick={() => setActiveTab("organizer")}
          >
            <QrCode className="h-4 w-4" />
            Organizer &amp; Door Check-in
          </Button>
        ) : null}
      </div>

      {/* BROWSE TAB */}
      {activeTab === "browse" ? (
        <div className="space-y-6">
          {data.events.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No published campus events yet"
              description="Club organizers and faculty can publish workshops, hackathons, and cultural events here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.events.map((ev) => {
                const isFull = ev.confirmedCount >= ev.capacity;
                return (
                  <Card key={ev.id} className="flex flex-col justify-between">
                    <CardHeader className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline">{ev.clubName ?? "Campus Event"}</Badge>
                        <Badge variant={isFull ? "warning" : "success"}>
                          <span className="tabular-nums">
                            {ev.confirmedCount}/{ev.capacity} seats
                          </span>
                        </Badge>
                      </div>
                      <CardTitle className="text-base">{ev.title}</CardTitle>
                      <CardDescription className="line-clamp-2">{ev.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs text-muted-foreground">
                      <div className="space-y-1">
                        <p>
                          <strong className="text-foreground">When:</strong>{" "}
                          {new Date(ev.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                        </p>
                        <p>
                          <strong className="text-foreground">Venue:</strong> {ev.venueLabel}
                        </p>
                        {ev.waitlistedCount > 0 ? (
                          <p className="tabular-nums">Waitlist: {ev.waitlistedCount} waiting</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {ev.myRsvpStatus === "confirmed" ? (
                          <>
                            <Badge variant="success">
                              <CheckCircle2 className="h-3 w-3" />
                              Confirmed
                            </Badge>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setActiveTab("wallet")}
                            >
                              View Ticket
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleCancelRsvp(ev.id)}
                            >
                              Cancel RSVP
                            </Button>
                          </>
                        ) : ev.myRsvpStatus === "waitlisted" ? (
                          <>
                            <Badge variant="warning">Waitlisted</Badge>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleCancelRsvp(ev.id)}
                            >
                              Leave Waitlist
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="brand"
                            onClick={() => void handleRsvp(ev.id)}
                          >
                            {isFull ? "Join Waitlist" : "RSVP Now"}
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {data.clubs.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-brand-blue" />
                  Active Campus Clubs
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.clubs.map((c) => (
                  <div key={c.id} className="rounded-xl border border-border p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-foreground">{c.name}</p>
                      <Badge variant="secondary">{c.category}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{c.description}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
                      {c.memberCount} members
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* WALLET TAB */}
      {activeTab === "wallet" ? (
        myTickets.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No active event tickets"
            description="RSVP to any published event to generate your personal QR entry ticket."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {myTickets.map((ev) => (
              <Card key={ev.id}>
                <CardHeader>
                  <CardTitle className="text-base">{ev.title}</CardTitle>
                  <CardDescription>
                    {ev.venueLabel} · {new Date(ev.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center gap-3">
                  {ev.myTicketQrDataUrl ? (
                    <QRDisplay
                      dataUrl={ev.myTicketQrDataUrl}
                      label="Event Entry Ticket"
                      sublabel={ev.myTicketToken ?? ""}
                      size="md"
                    />
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Show this ticket QR or your Digital Campus ID at the event door.
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {/* ORGANIZER & DOOR CHECK-IN TAB */}
      {activeTab === "organizer" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="h-4 w-4 text-brand-blue" />
                Door Check-in Scanner
              </CardTitle>
              <CardDescription>
                Accepts Event QR tickets OR Digital Campus ID QR. Rejects duplicate scans.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ev-scan-select">Active Event</Label>
                <select
                  id="ev-scan-select"
                  value={scanEventId}
                  onChange={(e) => setScanEventId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select event…</option>
                  {manageableEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.checkedInCount}/{ev.confirmedCount} checked in)
                    </option>
                  ))}
                </select>
              </div>
              <QRScanner
                elementId="campusflow-event-door-scanner"
                idleLabel="Scan event ticket or Digital Campus ID"
                onScan={(text) => {
                  setManualQr(text);
                  void handleCheckIn(text);
                }}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCheckIn(manualQr);
                }}
                className="flex gap-2 border-t border-border pt-3"
              >
                <Input
                  value={manualQr}
                  onChange={(e) => setManualQr(e.target.value)}
                  placeholder="Paste cfevt_... or cfid1.... token"
                  className="font-mono text-xs"
                />
                <Button type="submit" variant="brand" disabled={checkingIn || manualQr.length < 8}>
                  {checkingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check In"}
                </Button>
              </form>
              {scanEventId ? (
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={`/api/events/export?eventId=${scanEventId}`}>
                    <Download className="h-3.5 w-3.5" />
                    Export Check-in CSV
                  </a>
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Plus className="h-4 w-4 text-brand-blue" />
                Publish Event / Register Club
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateEvent} className="space-y-2.5">
                <select
                  value={evClubId}
                  onChange={(e) => setEvClubId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Independent Campus Event</option>
                  {data.clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Input
                  placeholder="Event title"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  required
                />
                <Textarea
                  rows={2}
                  placeholder="Description & agenda"
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    placeholder="Venue (e.g. Main Auditorium)"
                    value={evVenue}
                    onChange={(e) => setEvVenue(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={1}
                    placeholder="Capacity"
                    value={evCapacity}
                    onChange={(e) => setEvCapacity(e.target.value)}
                    required
                  />
                  <Input
                    type="datetime-local"
                    value={evStarts}
                    onChange={(e) => setEvStarts(e.target.value)}
                    required
                  />
                  <Input
                    type="datetime-local"
                    value={evEnds}
                    onChange={(e) => setEvEnds(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" variant="brand" size="sm" disabled={creatingEvent}>
                  {creatingEvent ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Publish Event"}
                </Button>
              </form>

              <form onSubmit={handleCreateClub} className="space-y-2 border-t border-border pt-3">
                <Label>Register New Campus Club</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Club name (e.g. Robotics Society)"
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Category"
                    value={clubCategory}
                    onChange={(e) => setClubCategory(e.target.value)}
                    className="w-36"
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={creatingClub}>
                    Add
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
