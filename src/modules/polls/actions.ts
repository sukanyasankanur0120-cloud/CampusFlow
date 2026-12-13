"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { clusterAnonymousSuggestions } from "@/server/ai/platform-ai";

const createPollSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().max(400).default(""),
  allowMultiple: z.boolean().default(false),
  closesAt: z.string().min(10),
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(10),
});

export async function createPollAction(input: z.infer<typeof createPollSchema>) {
  const ctx = await requireAuth();
  if (!["admin", "faculty"].includes(ctx.profile.role)) {
    return { ok: false, error: "Only faculty or admins can create campus polls." };
  }
  const parsed = createPollSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid poll." };

  const admin = createAdminClient();
  const { data: poll, error } = await admin
    .from("polls")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description,
      allow_multiple: parsed.data.allowMultiple,
      closes_at: new Date(parsed.data.closesAt).toISOString(),
      created_by: ctx.userId,
      is_seed: false,
    })
    .select("id")
    .single();
  if (error || !poll) return { ok: false, error: error?.message ?? "Failed to create poll." };

  await admin.from("poll_options").insert(
    parsed.data.options.map((label, idx) => ({
      poll_id: poll.id,
      label,
      sort_order: idx,
      is_seed: false,
    }))
  );

  revalidatePath("/polls");
  return { ok: true };
}

export async function castAnonymousVoteAction(input: { pollId: string; optionIds: string[] }) {
  const ctx = await requireAuth();
  if (input.optionIds.length === 0) return { ok: false, error: "Choose at least one option." };

  const admin = createAdminClient();
  const { error } = await admin.rpc(
    "cast_anonymous_vote" as never,
    {
      p_poll_id: input.pollId,
      p_user_id: ctx.userId,
      p_option_ids: input.optionIds,
    } as never
  );

  if (error) {
    if (/duplicate key|poll_participation_pkey/i.test(error.message)) {
      return { ok: false, error: "You have already voted in this poll (one vote per user)." };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/polls");
  return { ok: true };
}

export async function submitAnonymousSuggestionAction(input: {
  targetGroup: "admin" | "mess" | "department" | "hostel";
  title: string;
  body: string;
}) {
  await requireAuth(); // Verified authenticated campus member, but user_id is intentionally NOT stored!
  if (input.title.trim().length < 4 || input.body.trim().length < 10) {
    return { ok: false, error: "Provide a clear suggestion title and details." };
  }
  const admin = createAdminClient();
  const { error } = await admin.from("anonymous_suggestions").insert({
    target_group: input.targetGroup,
    title: input.title.trim(),
    body: input.body.trim(),
    status: "received",
    is_seed: false,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/polls");
  return { ok: true };
}

export async function upvoteSuggestionAction(suggestionId: string) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { error } = await admin.from("suggestion_upvotes").insert({
    suggestion_id: suggestionId,
    user_id: ctx.userId,
  });
  if (error) return { ok: false, error: "Already upvoted." };

  const { count } = await admin
    .from("suggestion_upvotes")
    .select("user_id", { count: "exact", head: true })
    .eq("suggestion_id", suggestionId);

  await admin
    .from("anonymous_suggestions")
    .update({ upvote_count: count ?? 1 })
    .eq("id", suggestionId);

  revalidatePath("/polls");
  return { ok: true };
}

export async function respondSuggestionAction(input: {
  suggestionId: string;
  status: "under_consideration" | "implemented" | "declined";
  officialResponse: string;
}) {
  const ctx = await requireAuth();
  if (!["admin", "warden"].includes(ctx.profile.role)) return { ok: false, error: "Forbidden." };
  const admin = createAdminClient();
  await admin
    .from("anonymous_suggestions")
    .update({
      status: input.status,
      official_response: input.officialResponse.trim(),
      responded_by: ctx.userId,
    })
    .eq("id", input.suggestionId);
  revalidatePath("/polls");
  return { ok: true };
}

export async function clusterSuggestionsAiAction() {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin") return { ok: false as const, error: "Admin only." };
  const admin = createAdminClient();
  const { data } = await admin
    .from("anonymous_suggestions")
    .select("id, target_group, title, body, upvote_count")
    .order("upvote_count", { ascending: false })
    .limit(30);

  const res = await clusterAnonymousSuggestions({
    actorId: ctx.userId,
    suggestions: (data ?? []).map((s) => ({
      id: s.id,
      target: s.target_group,
      title: s.title,
      body: s.body,
      upvotes: s.upvote_count,
    })),
  });
  return { ok: true as const, ...res };
}
