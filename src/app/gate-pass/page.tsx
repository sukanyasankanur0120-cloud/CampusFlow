import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getGatePassWorkspaceData } from "@/modules/gate-pass/queries";
import { GatePassWorkspace } from "@/modules/gate-pass/components/gate-pass-workspace";

export const metadata = {
  title: "Permissions & Gate Pass",
};

export default async function GatePassPage() {
  const ctx = await requireAuth();
  if (!["student", "faculty", "warden", "admin"].includes(ctx.profile.role)) {
    redirect("/access-denied?required=student_faculty_warden_admin");
  }

  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getGatePassWorkspaceData({ userId: ctx.userId, role: ctx.profile.role }),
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
          title="Permissions & QR Gate Pass"
          description="Multi-step leave, outing gate pass, no-dues, and letter approvals with time-windowed HMAC QR passes."
        />
        <GatePassWorkspace userId={ctx.userId} role={ctx.profile.role} data={data} />
      </div>
    </AppShell>
  );
}
