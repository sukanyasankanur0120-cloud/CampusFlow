"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/server/auth/guards";

export async function markNotificationReadAction(notificationId: string) {
  const ctx = await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", ctx.userId);

  if (error) {
    return { ok: false, error: error.message };
  }
  revalidatePath("/notifications");
  return { ok: true };
}

export async function markAllNotificationsReadAction() {
  const ctx = await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  if (error) {
    return { ok: false, error: error.message };
  }
  revalidatePath("/notifications");
  return { ok: true };
}
