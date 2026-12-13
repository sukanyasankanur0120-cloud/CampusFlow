"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { rankLostFoundMatches } from "@/server/ai/platform-ai";

const postItemSchema = z.object({
  itemType: z.enum(["lost", "found"]),
  category: z.string().trim().min(2).max(40),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(800),
  building: z.string().trim().min(2).max(100),
  locationDetail: z.string().trim().max(120).default(""),
  itemDate: z.string().min(8),
  verificationQuestion: z.string().trim().max(200).optional(),
  verificationSecret: z.string().trim().max(200).optional(),
});

function keywordOverlapScore(a: string, b: string): number {
  const tokA = new Set(a.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const tokB = new Set(b.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  if (tokA.size === 0 || tokB.size === 0) return 0.2;
  let shared = 0;
  for (const w of tokA) if (tokB.has(w)) shared += 1;
  return Math.min(1, shared / Math.max(2, Math.min(tokA.size, tokB.size)));
}

export async function postLostFoundItemAction(input: z.infer<typeof postItemSchema>) {
  const ctx = await requireAuth();
  const parsed = postItemSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid item fields." };
  }

  const admin = createAdminClient();
  const { data: created, error } = await admin
    .from("lost_found_items")
    .insert({
      item_type: parsed.data.itemType,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description,
      building: parsed.data.building,
      location_detail: parsed.data.locationDetail,
      item_date: parsed.data.itemDate,
      verification_question:
        parsed.data.itemType === "found"
          ? parsed.data.verificationQuestion || "Describe a unique mark or item inside."
          : null,
      verification_secret:
        parsed.data.itemType === "found" ? parsed.data.verificationSecret || null : null,
      reporter_id: ctx.userId,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !created) return { ok: false, error: error?.message ?? "Failed to post item." };

  // Candidate narrowing (opposite type, open, same category or same building) + Gemini ranking
  const oppositeType = parsed.data.itemType === "lost" ? "found" : "lost";
  const { data: pool } = await admin
    .from("lost_found_items")
    .select("id, title, description, category, building, reporter_id")
    .eq("item_type", oppositeType)
    .eq("status", "open")
    .neq("reporter_id", ctx.userId)
    .limit(20);

  const candidates = (pool ?? [])
    .map((c) => {
      const catBoost = c.category === parsed.data.category ? 0.35 : 0;
      const bldBoost = c.building.toLowerCase() === parsed.data.building.toLowerCase() ? 0.25 : 0;
      const kw = keywordOverlapScore(`${parsed.data.title} ${parsed.data.description}`, `${c.title} ${c.description}`) * 0.4;
      return { ...c, baseScore: Math.min(1, catBoost + bldBoost + kw) };
    })
    .filter((c) => c.baseScore >= 0.35)
    .sort((a, b) => b.baseScore - a.baseScore)
    .slice(0, 5);

  if (candidates.length > 0) {
    const ranked = await rankLostFoundMatches({
      actorId: ctx.userId,
      sourceItem: {
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        building: parsed.data.building,
      },
      candidates: candidates.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        building: c.building,
        baseScore: c.baseScore,
      })),
    });

    for (const m of ranked.matches) {
      const lostId = parsed.data.itemType === "lost" ? created.id : m.id;
      const foundId = parsed.data.itemType === "found" ? created.id : m.id;
      await admin.from("lost_found_matches").upsert(
        {
          lost_item_id: lostId,
          found_item_id: foundId,
          score: Math.round(m.score),
          reason: m.reason,
          ai_generated: ranked.aiGenerated,
          status: "suggested",
          is_seed: false,
        },
        { onConflict: "lost_item_id,found_item_id" }
      );
      const other = candidates.find((c) => c.id === m.id);
      if (other) {
        await admin.from("notifications").insert({
          user_id: other.reporter_id,
          type: "announcement",
          title: "Possible Lost & Found Match Found",
          message: `Suggested match (${Math.round(m.score)}%) for "${other.title}". Review and verify before confirming.`,
          link: "/lost-found",
          is_seed: false,
        });
      }
    }
  }

  revalidatePath("/lost-found");
  return { ok: true, id: created.id };
}

export async function submitLostFoundClaimAction(input: {
  itemId: string;
  verificationAnswer: string;
}) {
  const ctx = await requireAuth();
  if (input.verificationAnswer.trim().length < 3) {
    return { ok: false, error: "Provide an answer to the finder's verification question." };
  }
  const admin = createAdminClient();
  const { error } = await admin.from("lost_found_claims").insert({
    item_id: input.itemId,
    claimant_id: ctx.userId,
    verification_answer: input.verificationAnswer.trim(),
    status: "pending",
    is_seed: false,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/lost-found");
  return { ok: true };
}

export async function reviewLostFoundClaimAction(input: {
  claimId: string;
  decision: "approved" | "rejected";
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: claim } = await admin
    .from("lost_found_claims")
    .select("id, item_id, claimant_id")
    .eq("id", input.claimId)
    .maybeSingle();
  if (!claim) return { ok: false, error: "Claim not found." };

  const { data: item } = await admin
    .from("lost_found_items")
    .select("id, reporter_id, title")
    .eq("id", claim.item_id)
    .maybeSingle();
  if (!item || (item.reporter_id !== ctx.userId && ctx.profile.role !== "admin")) {
    return { ok: false, error: "Only the finder or admin can review this claim." };
  }

  await admin
    .from("lost_found_claims")
    .update({ status: input.decision, reviewed_by: ctx.userId })
    .eq("id", claim.id);

  if (input.decision === "approved") {
    await admin.from("lost_found_items").update({ status: "returned" }).eq("id", item.id);
  }

  await admin.from("notifications").insert({
    user_id: claim.claimant_id,
    type: "status_changed",
    title: `Lost & Found Claim ${input.decision === "approved" ? "Approved" : "Rejected"}`,
    message: `Your claim for "${item.title}" was ${input.decision}.`,
    link: "/lost-found",
    is_seed: false,
  });

  revalidatePath("/lost-found");
  return { ok: true };
}
