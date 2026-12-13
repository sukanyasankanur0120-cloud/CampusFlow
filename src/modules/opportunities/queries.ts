import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface OpportunityView {
  id: string;
  opportunityType: "internship" | "hackathon" | "scholarship" | "competition";
  title: string;
  organization: string;
  description: string;
  eligibilityText: string;
  applyUrl: string;
  tags: string[];
  deadlineAt: string;
  postedByName: string;
  isBookmarked: boolean;
  isInterested: boolean;
  interestCount: number;
}

export interface OpportunitiesWorkspaceData {
  migrationRequired: boolean;
  opportunities: OpportunityView[];
  canPost: boolean;
}

export async function getOpportunitiesWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<OpportunitiesWorkspaceData> {
  const admin = createAdminClient();
  const canPost = params.role === "faculty" || params.role === "admin";
  const nowIso = new Date().toISOString();

  const { data: raw, error } = await admin
    .from("opportunities")
    .select("*")
    .eq("is_active", true)
    .gte("deadline_at", nowIso) // Auto-hide expired items
    .order("deadline_at", { ascending: true })
    .limit(60);

  if (error && isMissingTableError(error.message)) {
    return { migrationRequired: true, opportunities: [], canPost };
  }

  const [{ data: bookmarks }, { data: profiles }] = await Promise.all([
    admin.from("opportunity_bookmarks").select("opportunity_id, user_id, interested"),
    admin.from("profiles").select("id, full_name"),
  ]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const opportunities: OpportunityView[] = (raw ?? []).map((o) => {
    const oppBms = (bookmarks ?? []).filter((b) => b.opportunity_id === o.id);
    const mine = oppBms.find((b) => b.user_id === params.userId);
    return {
      id: o.id,
      opportunityType: o.opportunity_type,
      title: o.title,
      organization: o.organization,
      description: o.description,
      eligibilityText: o.eligibility_text,
      applyUrl: o.apply_url,
      tags: o.tags ?? [],
      deadlineAt: o.deadline_at,
      postedByName: profMap.get(o.posted_by) ?? "Placement / Faculty",
      isBookmarked: Boolean(mine),
      isInterested: Boolean(mine?.interested),
      interestCount: oppBms.filter((b) => b.interested).length,
    };
  });

  return { migrationRequired: false, opportunities, canPost };
}
