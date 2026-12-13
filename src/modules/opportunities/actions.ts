"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";

const createOppSchema = z.object({
  opportunityType: z.enum(["internship", "hackathon", "scholarship", "competition"]),
  title: z.string().trim().min(3).max(140),
  organization: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(""),
  eligibilityText: z.string().trim().max(240).default("Open to all students"),
  applyUrl: z.string().trim().max(300).default(""),
  deadlineAt: z.string().min(10),
});

export async function createOpportunityAction(input: z.infer<typeof createOppSchema>) {
  const ctx = await requireAuth();
  if (!["faculty", "admin"].includes(ctx.profile.role)) {
    return { ok: false, error: "Only faculty, placement cell, or admins can post opportunities." };
  }
  const parsed = createOppSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid opportunity." };

  const admin = createAdminClient();
  const { error } = await admin.from("opportunities").insert({
    posted_by: ctx.userId,
    opportunity_type: parsed.data.opportunityType,
    title: parsed.data.title,
    organization: parsed.data.organization,
    description: parsed.data.description,
    eligibility_text: parsed.data.eligibilityText,
    apply_url: parsed.data.applyUrl,
    deadline_at: new Date(parsed.data.deadlineAt).toISOString(),
    is_active: true,
    is_seed: false,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/opportunities");
  return { ok: true };
}

export async function toggleOpportunityBookmarkAction(input: {
  opportunityId: string;
  interested?: boolean;
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("opportunity_bookmarks")
    .select("opportunity_id, interested")
    .eq("opportunity_id", input.opportunityId)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  if (existing && input.interested === undefined) {
    await admin
      .from("opportunity_bookmarks")
      .delete()
      .eq("opportunity_id", input.opportunityId)
      .eq("user_id", ctx.userId);
  } else {
    await admin.from("opportunity_bookmarks").upsert(
      {
        opportunity_id: input.opportunityId,
        user_id: ctx.userId,
        interested: input.interested ?? existing?.interested ?? false,
      },
      { onConflict: "opportunity_id,user_id" }
    );
  }
  revalidatePath("/opportunities");
  return { ok: true };
}
