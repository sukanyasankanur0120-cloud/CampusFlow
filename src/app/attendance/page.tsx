import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { getAttendanceWorkspaceData } from "@/modules/attendance/queries";
import { AttendanceWorkspace } from "@/modules/attendance/components/attendance-workspace";

export const metadata = {
  title: "QR Attendance",
};

export default async function AttendancePage() {
  const ctx = await requireAuth();
  if (!["student", "faculty", "admin"].includes(ctx.profile.role)) {
    redirect("/access-denied?required=student_faculty_admin");
  }

  const [notif, data] = await Promise.all([
    getUserNotifications(10),
    getAttendanceWorkspaceData({
      userId: ctx.userId,
      role: ctx.profile.role,
    }),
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
          title="QR Attendance"
          description={
            ctx.profile.role === "student"
              ? "Scan your instructor's rotating 30-second QR code and track per-course attendance."
              : "Run rotating 30-second HMAC QR sessions, manage enrollments, and export CSV reports."
          }
        />
        <AttendanceWorkspace role={ctx.profile.role} data={data} />
      </div>
    </AppShell>
  );
}
