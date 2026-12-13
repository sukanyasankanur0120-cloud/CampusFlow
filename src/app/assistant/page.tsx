import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuth } from "@/server/auth/guards";
import { getUserNotifications } from "@/server/complaints/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { AssistantWorkspace } from "@/modules/assistant/components/assistant-workspace";

export const metadata = { title: "Daily Digest & CampusFlow Assistant" };

export default async function AssistantPage() {
  const ctx = await requireAuth();
  const admin = createAdminClient();

  const [notif, { count: openComplaints }, { data: anns }, { data: kbDocs }] = await Promise.all([
    getUserNotifications(10),
    admin
      .from("complaints")
      .select("id", { count: "exact", head: true })
      .eq("reporter_id", ctx.userId)
      .not("status", "in", "(closed,verified,rejected)"),
    admin
      .from("announcements")
      .select("title")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(3),
    admin
      .from("kb_documents")
      .select("id, title, category, created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(20),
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
          title="Daily Digest & CampusFlow Assistant"
          description="Your personalized campus briefing plus a grounded, prompt-injection-resistant Q&A assistant backed by PostgreSQL Full-Text Search."
        />
        <AssistantWorkspace
          digest={{
            openComplaints: openComplaints ?? 0,
            unreadNotifications: notif.unreadCount,
            recentAnnouncements: (anns ?? []).map((a) => a.title),
            kbDocuments: (kbDocs ?? []).map((d) => ({
              id: d.id,
              title: d.title,
              category: d.category,
              createdAt: d.created_at,
            })),
            isAdmin: ctx.profile.role === "admin",
          }}
        />
      </div>
    </AppShell>
  );
}
