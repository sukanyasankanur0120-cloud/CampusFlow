import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface MarketplaceListingView {
  id: string;
  sellerId: string;
  sellerName: string;
  // Privacy rule: sellerPhone is ONLY populated when viewer is seller/admin OR has an ACCEPTED interest!
  sellerPhone: string | null;
  listingType: "sell" | "lend" | "free";
  category: "books" | "lab_coats" | "calculators" | "electronics" | "other";
  title: string;
  description: string;
  priceInr: number;
  condition: string;
  tags: string[];
  status: "active" | "reserved" | "sold" | "hidden";
  myInterestStatus: "pending" | "accepted" | "declined" | null;
  canManage: boolean;
}

export interface MarketplaceInterestView {
  id: string;
  listingId: string;
  listingTitle: string;
  buyerName: string;
  message: string;
  status: "pending" | "accepted" | "declined";
  canRespond: boolean;
}

export interface MarketplaceWorkspaceData {
  migrationRequired: boolean;
  listings: MarketplaceListingView[];
  interests: MarketplaceInterestView[];
  openReports: Array<{ id: string; listingId: string; listingTitle: string; reason: string }>;
}

export async function getMarketplaceWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<MarketplaceWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawListings, error } = await admin
    .from("marketplace_listings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error && isMissingTableError(error.message)) {
    return { migrationRequired: true, listings: [], interests: [], openReports: [] };
  }

  const [{ data: rawInterests }, { data: rawReports }, { data: profiles }] = await Promise.all([
    admin.from("marketplace_interests").select("*").order("created_at", { ascending: false }).limit(80),
    params.role === "admin"
      ? admin.from("marketplace_reports").select("*").eq("status", "open").limit(30)
      : Promise.resolve({ data: [] }),
    admin.from("profiles").select("id, full_name, phone"),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const visibleListings = (rawListings ?? []).filter(
    (l) => l.status !== "hidden" || l.seller_id === params.userId || params.role === "admin"
  );

  const listings: MarketplaceListingView[] = visibleListings.map((l) => {
    const seller = profMap.get(l.seller_id);
    const myInterest = (rawInterests ?? []).find(
      (i) => i.listing_id === l.id && i.buyer_id === params.userId
    );
    const canSeePhone =
      l.seller_id === params.userId ||
      params.role === "admin" ||
      myInterest?.status === "accepted";

    return {
      id: l.id,
      sellerId: l.seller_id,
      sellerName: seller?.full_name ?? "Campus Seller",
      sellerPhone: canSeePhone ? (seller?.phone ?? null) : null,
      listingType: l.listing_type,
      category: l.category,
      title: l.title,
      description: l.description,
      priceInr: l.price_inr,
      condition: l.condition,
      tags: l.tags ?? [],
      status: l.status,
      myInterestStatus: myInterest?.status ?? null,
      canManage: l.seller_id === params.userId || params.role === "admin",
    };
  });

  const listingMap = new Map(listings.map((l) => [l.id, l]));
  const interests: MarketplaceInterestView[] = (rawInterests ?? [])
    .filter((i) => {
      const l = listingMap.get(i.listing_id);
      return i.buyer_id === params.userId || l?.sellerId === params.userId || params.role === "admin";
    })
    .map((i) => {
      const l = listingMap.get(i.listing_id);
      return {
        id: i.id,
        listingId: i.listing_id,
        listingTitle: l?.title ?? "Listing",
        buyerName: profMap.get(i.buyer_id)?.full_name ?? "Buyer",
        message: i.message,
        status: i.status,
        canRespond: Boolean(i.status === "pending" && l?.sellerId === params.userId),
      };
    });

  const openReports = (rawReports ?? []).map((r) => ({
    id: r.id,
    listingId: r.listing_id,
    listingTitle: listingMap.get(r.listing_id)?.title ?? "Listing",
    reason: r.reason,
  }));

  return { migrationRequired: false, listings, interests, openReports };
}
