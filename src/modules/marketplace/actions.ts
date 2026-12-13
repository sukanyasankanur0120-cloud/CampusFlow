"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/server/audit/log";

const PROHIBITED_RE = /\b(weapon|alcohol|vape|tobacco|drug|fake\s+id|exam\s+paper\s+leak)\b/i;

const createListingSchema = z.object({
  listingType: z.enum(["sell", "lend", "free"]),
  category: z.enum(["books", "lab_coats", "calculators", "electronics", "other"]),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(800).default(""),
  priceInr: z.coerce.number().int().min(0).max(200000).default(0),
  condition: z.enum(["new", "like_new", "good", "fair"]).default("good"),
  tags: z.array(z.string().trim().max(30)).max(6).default([]),
});

export async function createMarketplaceListingAction(input: z.infer<typeof createListingSchema>) {
  const ctx = await requireAuth();
  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid listing." };

  if (PROHIBITED_RE.test(`${parsed.data.title} ${parsed.data.description}`)) {
    return { ok: false, error: "Listing rejected by CampusFlow prohibited-item policy." };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("marketplace_listings").insert({
    seller_id: ctx.userId,
    listing_type: parsed.data.listingType,
    category: parsed.data.category,
    title: parsed.data.title,
    description: parsed.data.description,
    price_inr: parsed.data.listingType === "free" ? 0 : parsed.data.priceInr,
    condition: parsed.data.condition,
    tags: parsed.data.tags,
    status: "active",
    is_seed: false,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function requestListingInterestAction(input: { listingId: string; message: string }) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("marketplace_listings")
    .select("id, seller_id, title")
    .eq("id", input.listingId)
    .maybeSingle();

  if (!listing) return { ok: false, error: "Listing not found." };
  if (listing.seller_id === ctx.userId) return { ok: false, error: "You own this listing." };

  const { error } = await admin.from("marketplace_interests").upsert(
    {
      listing_id: listing.id,
      buyer_id: ctx.userId,
      message: input.message.trim() || "Interested in this item!",
      status: "pending",
      is_seed: false,
    },
    { onConflict: "listing_id,buyer_id" }
  );
  if (error) return { ok: false, error: error.message };

  await admin.from("notifications").insert({
    user_id: listing.seller_id,
    type: "comment_added",
    title: `New Interest on "${listing.title}"`,
    message: `${ctx.profile.full_name} sent an interest request. Accept to share contact details.`,
    link: "/marketplace",
    is_seed: false,
  });

  revalidatePath("/marketplace");
  return { ok: true };
}

export async function respondMarketplaceInterestAction(input: {
  interestId: string;
  decision: "accepted" | "declined";
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: interest } = await admin
    .from("marketplace_interests")
    .select("id, listing_id, buyer_id")
    .eq("id", input.interestId)
    .maybeSingle();
  if (!interest) return { ok: false, error: "Interest request not found." };

  const { data: listing } = await admin
    .from("marketplace_listings")
    .select("id, seller_id, title")
    .eq("id", interest.listing_id)
    .maybeSingle();
  if (!listing || listing.seller_id !== ctx.userId) return { ok: false, error: "Forbidden." };

  await admin
    .from("marketplace_interests")
    .update({ status: input.decision })
    .eq("id", interest.id);

  await admin.from("notifications").insert({
    user_id: interest.buyer_id,
    type: "status_changed",
    title: `Marketplace Request ${input.decision === "accepted" ? "Accepted" : "Declined"}`,
    message:
      input.decision === "accepted"
        ? `Seller accepted your request for "${listing.title}". Contact info is now unlocked.`
        : `Seller declined your request for "${listing.title}".`,
    link: "/marketplace",
    is_seed: false,
  });

  revalidatePath("/marketplace");
  return { ok: true };
}

export async function markListingStatusAction(input: {
  listingId: string;
  status: "active" | "reserved" | "sold" | "hidden";
}) {
  const ctx = await requireAuth();
  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("marketplace_listings")
    .select("id, seller_id")
    .eq("id", input.listingId)
    .maybeSingle();

  if (!listing || (listing.seller_id !== ctx.userId && ctx.profile.role !== "admin")) {
    return { ok: false, error: "Forbidden." };
  }

  await admin.from("marketplace_listings").update({ status: input.status }).eq("id", listing.id);
  if (input.status === "hidden" && ctx.profile.role === "admin") {
    await writeAuditLog({
      actorId: ctx.userId,
      action: "marketplace_hide_listing",
      entityType: "marketplace_listing",
      entityId: listing.id,
    });
  }
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function reportMarketplaceListingAction(input: { listingId: string; reason: string }) {
  const ctx = await requireAuth();
  if (input.reason.trim().length < 5) return { ok: false, error: "Provide a clear report reason." };
  const admin = createAdminClient();
  await admin.from("marketplace_reports").insert({
    listing_id: input.listingId,
    reporter_id: ctx.userId,
    reason: input.reason.trim(),
    is_seed: false,
  });
  revalidatePath("/marketplace");
  return { ok: true };
}
