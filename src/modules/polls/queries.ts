import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface PollView {
  id: string;
  title: string;
  description: string;
  allowMultiple: boolean;
  closesAt: string;
  isClosed: boolean;
  hasVoted: boolean;
  totalVotes: number;
  options: Array<{ id: string; label: string; votes: number; percentage: number }>;
}

export interface SuggestionView {
  id: string;
  targetGroup: "admin" | "mess" | "department" | "hostel";
  title: string;
  body: string;
  status: "received" | "under_consideration" | "implemented" | "declined";
  officialResponse: string | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  createdAt: string;
}

export interface PollsWorkspaceData {
  migrationRequired: boolean;
  polls: PollView[];
  suggestions: SuggestionView[];
  canCreatePoll: boolean;
  canRespondSuggestions: boolean;
}

export async function getPollsWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<PollsWorkspaceData> {
  const admin = createAdminClient();
  const { data: rawPolls, error } = await admin
    .from("polls")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(40);

  if (error && isMissingTableError(error.message)) {
    return {
      migrationRequired: true,
      polls: [],
      suggestions: [],
      canCreatePoll: params.role === "admin" || params.role === "faculty",
      canRespondSuggestions: params.role === "admin" || params.role === "warden",
    };
  }

  const [{ data: options }, { data: ballots }, { data: myPart }, { data: rawSugs }, { data: myUpvotes }] =
    await Promise.all([
      admin.from("poll_options").select("*").order("sort_order"),
      admin.from("poll_ballots").select("poll_id, option_id"),
      admin.from("poll_participation").select("poll_id").eq("user_id", params.userId),
      admin.from("anonymous_suggestions").select("*").order("upvote_count", { ascending: false }).limit(50),
      admin.from("suggestion_upvotes").select("suggestion_id").eq("user_id", params.userId),
    ]);

  const votedPollIds = new Set((myPart ?? []).map((p) => p.poll_id));
  const upvotedSugIds = new Set((myUpvotes ?? []).map((u) => u.suggestion_id));
  const nowMs = Date.now();

  const polls: PollView[] = (rawPolls ?? []).map((p) => {
    const pOpts = (options ?? []).filter((o) => o.poll_id === p.id);
    const pBallots = (ballots ?? []).filter((b) => b.poll_id === p.id);
    const totalVotes = pBallots.length;
    return {
      id: p.id,
      title: p.title,
      description: p.description,
      allowMultiple: p.allow_multiple,
      closesAt: p.closes_at,
      isClosed: Date.parse(p.closes_at) <= nowMs,
      hasVoted: votedPollIds.has(p.id),
      totalVotes,
      options: pOpts.map((o) => {
        const votes = pBallots.filter((b) => b.option_id === o.id).length;
        return {
          id: o.id,
          label: o.label,
          votes,
          percentage: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0,
        };
      }),
    };
  });

  const suggestions: SuggestionView[] = (rawSugs ?? []).map((s) => ({
    id: s.id,
    targetGroup: s.target_group,
    title: s.title,
    body: s.body,
    status: s.status,
    officialResponse: s.official_response,
    upvoteCount: s.upvote_count,
    hasUpvoted: upvotedSugIds.has(s.id),
    createdAt: s.created_at,
  }));

  return {
    migrationRequired: false,
    polls,
    suggestions,
    canCreatePoll: params.role === "admin" || params.role === "faculty",
    canRespondSuggestions: params.role === "admin" || params.role === "warden",
  };
}
