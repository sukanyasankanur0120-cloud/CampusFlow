import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getBookingsWorkspaceData } from "@/modules/bookings/queries";
import { BookingsWorkspace } from "@/modules/bookings/components/bookings-workspace";

export const metadata = {
  title: "Room & Lab Booking",
};

export default async function BookingsPage() {
  const ctx = await requireAuth();
  if (!["student", "faculty", "admin"].includes(ctx.profile.role)) {
    redirect("/access-denied?required=student_faculty_admin");
  }

  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getBookingsWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Room & Lab Booking"
          description="Conflict-free reservations backed by PostgreSQL GiST exclusion constraints, weekly timetable import, and live Free Room Finder."
        />
        <BookingsWorkspace userId={ctx.userId} data={data} />
      </div>
    </AppShell>
  );
}
