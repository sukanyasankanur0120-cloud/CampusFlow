import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getEventsWorkspaceData } from "@/modules/events/queries";
import { EventsWorkspace } from "@/modules/events/components/events-workspace";

export const metadata = {
  title: "Events & Clubs Hub",
};

export default async function EventsPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getEventsWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Events & Clubs Hub"
          description="Discover campus clubs, RSVP with automatic waitlist promotion, access your QR ticket wallet, and run door check-ins."
        />
        <EventsWorkspace data={data} />
      </div>
    </AppShell>
  );
}
