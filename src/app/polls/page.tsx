import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getPollsWorkspaceData } from "@/modules/polls/queries";
import { PollsWorkspace } from "@/modules/polls/components/polls-workspace";

export const metadata = { title: "Polls & Suggestion Box" };

export default async function PollsPage() {
  const ctx = await requireAuth();
  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getPollsWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Polls & Anonymous Suggestion Box"
          description="One-vote-per-user anonymous campus polls (ballots unlinked from voter identity) and an anonymous suggestion box with AI theme clustering."
        />
        <PollsWorkspace data={data} />
      </div>
    </AppShell>
  );
}
