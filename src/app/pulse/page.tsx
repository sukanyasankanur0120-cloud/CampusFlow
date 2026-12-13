import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Car,
  DoorOpen,
  FileCheck2,
  Search,
  ShoppingBag,
  Siren,
  Vote,
} from "lucide-react";

export const metadata = { title: "Campus Pulse — Cross-Module Analytics" };

async function safeCount(
  fn: () => PromiseLike<{ count: number | null; error: { message: string } | null }>
): Promise<number> {
  try {
    const res = await fn();
    return res.error ? 0 : (res.count ?? 0);
  } catch {
    return 0;
  }
}

export default async function CampusPulsePage() {
  const ctx = await requireAuth();
  if (!["admin", "faculty", "warden"].includes(ctx.profile.role)) {
    redirect("/access-denied?required=admin_faculty_warden");
  }

  const admin = createAdminClient();
  const [
    notif,
    totalComplaints,
    aiMatches,
    attendanceTotal,
    eventsTotal,
    bookingsTotal,
    gatePassTotal,
    sosTotal,
    lfReturned,
    marketplaceTotal,
    carpoolTotal,
    pollBallotsTotal,
  ] = await Promise.all([
    getUserNotifications(10),
    safeCount(() => admin.from("complaints").select("id", { count: "exact", head: true })),
    safeCount(() =>
      admin
        .from("complaints")
        .select("id", { count: "exact", head: true })
        .not("ai_suggested_category", "is", null)
    ),
    safeCount(() => admin.from("attendance_records").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("events").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("bookings").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("requests").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("sos_events").select("id", { count: "exact", head: true })),
    safeCount(() =>
      admin
        .from("lost_found_items")
        .select("id", { count: "exact", head: true })
        .eq("status", "returned")
    ),
    safeCount(() => admin.from("marketplace_listings").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("carpool_trips").select("id", { count: "exact", head: true })),
    safeCount(() => admin.from("poll_ballots").select("id", { count: "exact", head: true })),
  ]);

  return (
    <AppShell
      profile={ctx.profile}
      departmentName={ctx.departmentName}
      unreadNotifications={notif.unreadCount}
      recentNotifications={notif.notifications}
    >
      <div className="space-y-6">
        <PageHeader
          title="Campus Pulse — Cross-Module Overview"
          description={
            ctx.profile.role === "warden"
              ? `Hostel & cross-campus operations pulse (${ctx.profile.hostel_block ?? "Hostel Operations"}).`
              : "Unified real-time telemetry across Complaints, Attendance, Events, Room Bookings, Gate Pass, SOS, and Community Hub."
          }
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Complaints" value={totalComplaints} icon={Activity} helperText={`${aiMatches} AI-triaged`} />
          <StatCard label="Attendance Marks" value={attendanceTotal} icon={CalendarCheck} helperText="Rotating QR + overrides" />
          <StatCard label="Published Events" value={eventsTotal} icon={CalendarDays} helperText="Clubs & campus calendar" />
          <StatCard label="Room Bookings" value={bookingsTotal} icon={DoorOpen} helperText="GiST conflict-free" />
          <StatCard label="Permission & Gate Passes" value={gatePassTotal} icon={FileCheck2} helperText="Multi-step approvals" />
          <StatCard label="Emergency SOS Events" value={sosTotal} icon={Siren} helperText="Live-track purged on close" />
          <StatCard label="Lost & Found Returned" value={lfReturned} icon={Search} helperText="AI-assisted recovery" />
          <StatCard label="Marketplace Listings" value={marketplaceTotal} icon={ShoppingBag} helperText="Privacy-protected contact" />
          <StatCard label="Carpool Trips" value={carpoolTotal} icon={Car} helperText="Atomic seat management" />
          <StatCard label="Anonymous Poll Ballots" value={pollBallotsTotal} icon={Vote} helperText="Unlinked voter privacy" />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-brand-blue" />
              Deep-Dive Complaint &amp; SLA Analytics
            </CardTitle>
            <CardDescription>
              Use <strong>Analytics &amp; AI</strong> (Admin) or <strong>Dept Analytics</strong>{" "}
              (Faculty) for time-series Recharts dashboards, Recurring Problems (3+ in 30d),
              backlog aging buckets, CSV exports, and natural-language analytics queries.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tip: Press <kbd className="rounded border border-border px-1.5 py-0.5">Ctrl+P</kbd> to
            print this Campus Pulse snapshot using the built-in print stylesheet.
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
