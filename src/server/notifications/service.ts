import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { NotificationType, UserRole } from "@/types/domain";

export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  complaintId?: string | null;
  link?: string | null;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("notifications").insert({
    user_id: input.userId,
    type: input.type,
    title: input.title.slice(0, 200),
    message: input.message.slice(0, 1000),
    complaint_id: input.complaintId ?? null,
    link: input.link ?? null,
    is_seed: false,
  });

  if (error) {
    console.error("[notifications] insert failed:", error.message);
  }
}

export async function notifyAllActiveAdmins(input: {
  type: NotificationType;
  title: string;
  message: string;
  complaintId?: string | null;
  link?: string | null;
  excludeUserId?: string;
}) {
  const admin = createAdminClient();
  const { data: admins } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .eq("is_active", true);

  const rows = (admins ?? [])
    .filter((a) => a.id !== input.excludeUserId)
    .map((a) => ({
      user_id: a.id,
      type: input.type,
      title: input.title.slice(0, 200),
      message: input.message.slice(0, 1000),
      complaint_id: input.complaintId ?? null,
      link: input.link ?? null,
      is_seed: false,
    }));

  if (rows.length > 0) {
    await admin.from("notifications").insert(rows);
  }
}

export async function notifyAnnouncementTargets(input: {
  createdBy: string;
  title: string;
  body: string;
  targetRole: UserRole | null;
  departmentId: string | null;
}) {
  const admin = createAdminClient();
  let query = admin
    .from("profiles")
    .select("id")
    .eq("is_active", true)
    .eq("approval_status", "approved")
    .neq("id", input.createdBy);

  if (input.targetRole) {
    query = query.eq("role", input.targetRole);
  }
  if (input.departmentId) {
    query = query.eq("department_id", input.departmentId);
  }

  const { data: users } = await query;
  if (!users || users.length === 0) return;

  await admin.from("notifications").insert(
    users.map((u) => ({
      user_id: u.id,
      type: "announcement" as const,
      title: `Announcement: ${input.title}`.slice(0, 200),
      message: input.body.slice(0, 300),
      link: "/notifications",
      is_seed: false,
    }))
  );
}
