"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  DoorOpen,
  Loader2,
  Plus,
  Search,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { BookingsWorkspaceData } from "../queries";
import type { ResourceType } from "../types";
import { findFreeResources } from "../lib/schedule";
import {
  cancelBookingAction,
  createBookingAction,
  importTimetableCsvAction,
  reviewBookingAction,
} from "../actions";

interface BookingsWorkspaceProps {
  userId: string;
  data: BookingsWorkspaceData;
}

const WEEKDAY_LABELS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

export function BookingsWorkspace({ userId, data }: BookingsWorkspaceProps) {
  const router = useRouter();

  // Free Room Finder filters
  const [minCap, setMinCap] = React.useState("0");
  const [typeFilter, setTypeFilter] = React.useState<ResourceType | "all">("all");
  const [slotStartStr, setSlotStartStr] = React.useState("");
  const [slotEndStr, setSlotEndStr] = React.useState("");

  // Booking form
  const [resourceId, setResourceId] = React.useState(data.resources[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [startsAt, setStartsAt] = React.useState("");
  const [endsAt, setEndsAt] = React.useState("");
  const [repeatWeeks, setRepeatWeeks] = React.useState("1");
  const [submitting, setSubmitting] = React.useState(false);

  // Timetable CSV upload
  const [csvText, setCsvText] = React.useState("");
  const [uploadingCsv, setUploadingCsv] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0012 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0012_room_booking_timetable.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to enable
            GiST conflict-free Room Booking &amp; Timetable tables.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const freeSlotStart = slotStartStr ? new Date(slotStartStr) : new Date();
  const freeSlotEnd = slotEndStr
    ? new Date(slotEndStr)
    : new Date(freeSlotStart.getTime() + 60 * 60 * 1000);

  const freeRooms = findFreeResources({
    resources: data.resources,
    timetable: data.timetable,
    bookings: data.bookings,
    slotStart: freeSlotStart,
    slotEnd: freeSlotEnd,
    minCapacity: Number(minCap) || undefined,
    resourceType: typeFilter,
  });

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createBookingAction({
        resourceId,
        title,
        purpose,
        startsAt,
        endsAt,
        repeatWeeks: Number(repeatWeeks) || 1,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Created ${res.count} booking(s) (${res.status === "approved" ? "Approved" : "Pending Approval"}).`
      );
      setTitle("");
      setPurpose("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(bookingId: string, decision: "approved" | "rejected") {
    const reason =
      decision === "rejected"
        ? window.prompt("Enter rejection reason (min 3 chars):") ?? ""
        : undefined;
    if (decision === "rejected" && reason && reason.trim().length < 3) return;
    const res = await reviewBookingAction({ bookingId, decision, reason });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Booking ${decision}.`);
    router.refresh();
  }

  async function handleCancel(bookingId: string) {
    const res = await cancelBookingAction(bookingId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Booking cancelled.");
    router.refresh();
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setUploadingCsv(true);
    try {
      const res = await importTimetableCsvAction(csvText);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Imported ${res.imported} timetable slot(s).`);
      setCsvText("");
      router.refresh();
    } finally {
      setUploadingCsv(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Free Room Finder */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-brand-blue" />
            Free Room Finder (Timetable + Live Bookings)
          </CardTitle>
          <CardDescription>
            Shows rooms available right now or for any chosen time window, combining academic timetable &amp; active bookings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label>Slot Start (default: Now)</Label>
              <Input
                type="datetime-local"
                value={slotStartStr}
                onChange={(e) => setSlotStartStr(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Slot End (default: +1h)</Label>
              <Input
                type="datetime-local"
                value={slotEndStr}
                onChange={(e) => setSlotEndStr(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Room Type</Label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as ResourceType | "all")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">All Types</option>
                <option value="seminar_hall">Seminar Hall</option>
                <option value="lab">Lab</option>
                <option value="classroom">Classroom</option>
                <option value="sports">Sports</option>
                <option value="auditorium">Auditorium</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Min Capacity</Label>
              <Input
                type="number"
                min={0}
                value={minCap}
                onChange={(e) => setMinCap(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {freeRooms.map((room) => (
              <div
                key={room.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{room.code}</span>
                    <Badge variant="success">Free</Badge>
                  </div>
                  <p className="mt-1 font-semibold text-sm text-foreground">{room.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {room.resourceType.replace("_", " ")} · Capacity {room.capacity}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => setResourceId(room.id)}
                >
                  Select to Book
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Request Booking Form */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <DoorOpen className="h-4 w-4 text-brand-blue" />
              Request Room / Lab Booking
            </CardTitle>
            <CardDescription>
              Protected by PostgreSQL GiST exclusion constraint — concurrent double-bookings are impossible.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBook} className="space-y-3">
              <select
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                required
              >
                <option value="">Choose room / lab…</option>
                {data.resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name} (Cap {r.capacity})
                  </option>
                ))}
              </select>
              <Input
                placeholder="Booking title (e.g. Robotics Club Practice)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <Textarea
                rows={2}
                placeholder="Purpose / equipment notes"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  required
                />
                <Input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-center gap-3">
                <Label htmlFor="repeat-weeks" className="shrink-0 text-xs">
                  Repeat weekly (1–12 wks)
                </Label>
                <Input
                  id="repeat-weeks"
                  type="number"
                  min={1}
                  max={12}
                  value={repeatWeeks}
                  onChange={(e) => setRepeatWeeks(e.target.value)}
                  className="w-24"
                />
                <Button type="submit" variant="brand" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Book Slot
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Timetable CSV Import (Admin / Faculty) or Schedule List */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-brand-blue" />
              Academic Timetable ({data.timetable.length} slots)
            </CardTitle>
            <CardDescription>
              {data.canImportTimetable
                ? "Upload CSV: resource_code,weekday(1-7),HH:MM,HH:MM,course_code,section,faculty"
                : "Recurring weekly academic room occupancy."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.canImportTimetable ? (
              <form onSubmit={handleImportCsv} className="space-y-2">
                <Textarea
                  rows={3}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={"AB1-F1-LH101,1,09:00,10:00,CS301,Sec A,Prof. Meera Nair"}
                  className="font-mono text-xs"
                />
                <Button type="submit" variant="outline" size="sm" disabled={uploadingCsv || !csvText.trim()}>
                  {uploadingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  Upload Timetable CSV
                </Button>
              </form>
            ) : null}

            <div className="max-h-56 divide-y divide-border overflow-y-auto text-xs">
              {data.timetable.slice(0, 12).map((tt) => (
                <div key={tt.id} className="flex items-center justify-between py-2">
                  <span>
                    <strong>{WEEKDAY_LABELS[tt.weekday]}</strong> {tt.startTime}–{tt.endTime} ·{" "}
                    {tt.resourceCode}
                  </span>
                  <span className="text-muted-foreground">
                    {tt.courseCode} ({tt.sectionName})
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bookings List & Approvals */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bookings &amp; Approval Queue</CardTitle>
        </CardHeader>
        <CardContent>
          {data.bookings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No room bookings recorded yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {data.bookings.map((bk) => (
                <div
                  key={bk.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {bk.title}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        ({bk.resourceCode} · {bk.resourceName})
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(bk.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} → {new Date(bk.endsAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} · by{" "}
                      {bk.requesterName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        bk.status === "approved"
                          ? "success"
                          : bk.status === "pending"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {bk.status}
                    </Badge>
                    {data.canApprove && bk.status === "pending" ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={() => void handleReview(bk.id, "approved")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleReview(bk.id, "rejected")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {bk.requesterId === userId && (bk.status === "pending" || bk.status === "approved") ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleCancel(bk.id)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
