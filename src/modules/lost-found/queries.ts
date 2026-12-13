import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface LostFoundItemView {
  id: string;
  itemType: "lost" | "found";
  category: string;
  title: string;
  description: string;
  building: string;
  locationDetail: string;
  itemDate: string;
  verificationQuestion: string | null;
  // Strictly masked unless viewer is reporter or admin
  verificationSecret: string | null;
  status: "open" | "matched" | "claimed" | "returned" | "archived";
  reporterId: string;
  reporterName: string;
  canManage: boolean;
}

export interface LostFoundMatchView {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostTitle: string;
  foundTitle: string;
  score: number;
  reason: string;
  aiGenerated: boolean;
  status: string;
}

export interface LostFoundClaimView {
  id: string;
  itemId: string;
  itemTitle: string;
  claimantName: string;
  verificationAnswer: string;
  status: "pending" | "approved" | "rejected";
  canReview: boolean;
}

export interface LostFoundWorkspaceData {
  migrationRequired: boolean;
  items: LostFoundItemView[];
  matches: LostFoundMatchView[];
  claims: LostFoundClaimView[];
}

export async function getLostFoundWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<LostFoundWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawItems, error } = await admin
    .from("lost_found_items")
    .select("*")
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error && isMissingTableError(error.message)) {
    return { migrationRequired: true, items: [], matches: [], claims: [] };
  }

  const [{ data: rawMatches }, { data: rawClaims }, { data: profiles }] = await Promise.all([
    admin.from("lost_found_matches").select("*").eq("status", "suggested").order("score", { ascending: false }).limit(30),
    admin.from("lost_found_claims").select("*").order("created_at", { ascending: false }).limit(40),
    admin.from("profiles").select("id, full_name"),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const items: LostFoundItemView[] = (rawItems ?? []).map((it) => {
    const canManage = it.reporter_id === params.userId || params.role === "admin";
    return {
      id: it.id,
      itemType: it.item_type,
      category: it.category,
      title: it.title,
      description: it.description,
      building: it.building,
      locationDetail: it.location_detail,
      itemDate: it.item_date,
      verificationQuestion: it.verification_question,
      verificationSecret: canManage ? it.verification_secret : null,
      status: it.status,
      reporterId: it.reporter_id,
      reporterName: profMap.get(it.reporter_id) ?? "Campus Member",
      canManage,
    };
  });

  const itemMap = new Map(items.map((i) => [i.id, i]));

  const matches: LostFoundMatchView[] = (rawMatches ?? [])
    .filter((m) => {
      const lost = itemMap.get(m.lost_item_id);
      const found = itemMap.get(m.found_item_id);
      return (
        params.role === "admin" ||
        lost?.reporterId === params.userId ||
        found?.reporterId === params.userId
      );
    })
    .map((m) => ({
      id: m.id,
      lostItemId: m.lost_item_id,
      foundItemId: m.found_item_id,
      lostTitle: itemMap.get(m.lost_item_id)?.title ?? "Lost Item",
      foundTitle: itemMap.get(m.found_item_id)?.title ?? "Found Item",
      score: m.score,
      reason: m.reason,
      aiGenerated: m.ai_generated,
      status: m.status,
    }));

  const claims: LostFoundClaimView[] = (rawClaims ?? [])
    .filter((c) => {
      const item = itemMap.get(c.item_id);
      return (
        c.claimant_id === params.userId ||
        item?.reporterId === params.userId ||
        params.role === "admin"
      );
    })
    .map((c) => {
      const item = itemMap.get(c.item_id);
      return {
        id: c.id,
        itemId: c.item_id,
        itemTitle: item?.title ?? "Item",
        claimantName: profMap.get(c.claimant_id) ?? "Claimant",
        verificationAnswer: c.verification_answer,
        status: c.status,
        canReview: Boolean(
          c.status === "pending" && (item?.reporterId === params.userId || params.role === "admin")
        ),
      };
    });

  return { migrationRequired: false, items, matches, claims };
}
