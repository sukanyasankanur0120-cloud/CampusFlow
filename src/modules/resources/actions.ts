"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { summarizeStudyResource } from "@/server/ai/platform-ai";

const uploadResourceSchema = z.object({
  title: z.string().trim().min(3).max(140),
  subject: z.string().trim().min(2).max(80),
  semester: z.string().trim().min(2).max(30),
  resourceType: z.enum(["notes", "pyq", "lab_manual", "slides"]),
  description: z.string().trim().max(1000).default(""),
  fileUrl: z.string().trim().url("Provide a valid PDF/image URL or uploaded storage link."),
});

export async function createStudyResourceAction(input: z.infer<typeof uploadResourceSchema>) {
  const ctx = await requireAuth();
  const parsed = uploadResourceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid resource." };

  const aiMeta = await summarizeStudyResource({
    actorId: ctx.userId,
    title: parsed.data.title,
    subject: parsed.data.subject,
    description: parsed.data.description,
  });

  const autoApproved = ctx.profile.role === "faculty" || ctx.profile.role === "admin";
  const admin = createAdminClient();
  const { error } = await admin.from("study_resources").insert({
    uploader_id: ctx.userId,
    department_id: ctx.profile.department_id,
    title: parsed.data.title,
    subject: parsed.data.subject,
    semester: parsed.data.semester,
    resource_type: parsed.data.resourceType,
    description: parsed.data.description,
    file_url: parsed.data.fileUrl,
    ai_summary: aiMeta.summary,
    ai_tags: aiMeta.tags,
    ai_generated: aiMeta.aiGenerated,
    approval_status: autoApproved ? "approved" : "pending",
    approved_by: autoApproved ? ctx.userId : null,
    is_seed: false,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/resources");
  return { ok: true, approved: autoApproved };
}

export async function reviewStudyResourceAction(input: {
  resourceId: string;
  decision: "approved" | "rejected";
}) {
  const ctx = await requireAuth();
  if (!["faculty", "admin"].includes(ctx.profile.role)) return { ok: false, error: "Forbidden." };
  const admin = createAdminClient();
  await admin
    .from("study_resources")
    .update({ approval_status: input.decision, approved_by: ctx.userId })
    .eq("id", input.resourceId);
  revalidatePath("/resources");
  return { ok: true };
}

export async function toggleResourceBookmarkAction(resourceId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("study_resource_bookmarks")
    .select("resource_id")
    .eq("resource_id", resourceId)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  if (existing) {
    await admin
      .from("study_resource_bookmarks")
      .delete()
      .eq("resource_id", resourceId)
      .eq("user_id", ctx.userId);
  } else {
    await admin.from("study_resource_bookmarks").insert({
      resource_id: resourceId,
      user_id: ctx.userId,
    });
  }
  revalidatePath("/resources");
  return { ok: true };
}
