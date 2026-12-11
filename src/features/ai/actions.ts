"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, requireAuth } from "@/server/auth/guards";
import {
  confirmDuplicateCandidates,
  planNaturalLanguageAnalyticsQuery,
  suggestComplaintTriage,
  summarizeComplaintThread,
} from "@/server/ai/gemini";
import { computeTextSimilarity } from "@/lib/ai/schemas";
import {
  CATEGORY_LABELS,
  isSlaBreached,
  isTerminalStatus,
} from "@/lib/workflow/state-machine";
import type { ComplaintStatus } from "@/types/domain";

export async function aiSuggestTriageAction(input: {
  title: string;
  description: string;
  locationName?: string;
}) {
  const ctx = await requireAuth();
  const parsed = z
    .object({
      title: z.string().trim().min(4, "Type a short title first (min 4 chars).").max(200),
      description: z.string().trim().max(3000).default(""),
      locationName: z.string().trim().max(160).optional(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const res = await suggestComplaintTriage({
    actorId: ctx.userId,
    title: parsed.data.title,
    description: parsed.data.description,
    locationName: parsed.data.locationName,
  });

  return { ok: true as const, ...res };
}

export async function findSimilarComplaintsAction(input: {
  locationId: string;
  title: string;
  description?: string;
}) {
  const ctx = await requireAuth();
  const parsed = z
    .object({
      locationId: z.string().uuid(),
      title: z.string().trim().min(4).max(200),
      description: z.string().trim().max(1500).default(""),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: true as const, matches: [], aiGenerated: false };
  }

  const admin = createAdminClient();
  const queryText = `${parsed.data.title} ${parsed.data.description}`.trim();

  // Step 1: Try Postgres pg_trgm RPC (from migration 0008); fall back cleanly to JS bigram similarity
  let candidates: Array<{
    id: string;
    ticket_id: string;
    title: string;
    category: string;
    status: ComplaintStatus;
    created_at: string;
    score: number;
  }> = [];

  const rpcRes = await admin.rpc(
    "find_similar_open_complaints" as never,
    {
      p_location_id: parsed.data.locationId,
      p_query: queryText.slice(0, 300),
      p_limit: 5,
    } as never
  );

  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    candidates = (
      rpcRes.data as Array<{
        id: string;
        ticket_id: string;
        title: string;
        category: string;
        status: ComplaintStatus;
        created_at: string;
        similarity_score: number;
      }>
    ).map((r) => ({
      id: r.id,
      ticket_id: r.ticket_id,
      title: r.title,
      category: r.category,
      status: r.status,
      created_at: r.created_at,
      score: r.similarity_score,
    }));
  } else {
    // Fallback query when pg_trgm RPC is not yet applied
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: openAtLoc } = await admin
      .from("complaints")
      .select("id, ticket_id, title, description, category, status, created_at")
      .eq("location_id", parsed.data.locationId)
      .not("status", "in", "(closed,rejected)")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20);

    candidates = (openAtLoc ?? [])
      .map((row) => ({
        id: row.id,
        ticket_id: row.ticket_id,
        title: row.title,
        category: row.category,
        status: row.status,
        created_at: row.created_at,
        score: Math.max(
          computeTextSimilarity(parsed.data.title, row.title),
          computeTextSimilarity(queryText, `${row.title} ${row.description}`)
        ),
      }))
      .filter((c) => c.score >= 0.22)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }

  if (candidates.length === 0) {
    return { ok: true as const, matches: [], aiGenerated: false };
  }

  // Step 2: Use Gemini ONLY to confirm semantic duplicates among pre-filtered candidates
  const confirmedRes = await confirmDuplicateCandidates({
    actorId: ctx.userId,
    draftTitle: parsed.data.title,
    draftDescription: parsed.data.description,
    candidates: candidates.map((c) => ({
      id: c.id,
      ticket_id: c.ticket_id,
      title: c.title,
      category: c.category,
    })),
  });

  const candMap = new Map(candidates.map((c) => [c.id, c]));
  const matches = confirmedRes.confirmed
    .map((m) => {
      const c = candMap.get(m.id);
      if (!c) return null;
      return {
        id: c.id,
        ticket_id: c.ticket_id,
        title: c.title,
        status: c.status,
        likelihood: m.likelihood,
        reason: m.reason,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    ok: true as const,
    matches,
    aiGenerated: confirmedRes.aiGenerated,
  };
}

export async function aiSummarizeComplaintAction(complaintId: string) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(complaintId).success) {
    return { ok: false as const, error: "Invalid complaint ID." };
  }

  const supabase = await createClient();
  const { data: c } = await supabase
    .from("complaints")
    .select("id, ticket_id, title, description, status")
    .eq("id", complaintId)
    .maybeSingle();

  if (!c) return { ok: false as const, error: "Complaint not found." };

  const admin = createAdminClient();
  const { data: comments } = await admin
    .from("comments")
    .select("body, author_id, profiles(role)")
    .eq("complaint_id", c.id)
    .order("created_at", { ascending: true });

  const formattedComments = (comments ?? []).map((cm) => {
    const prof = Array.isArray(cm.profiles) ? cm.profiles[0] : cm.profiles;
    return { role: prof?.role ?? "user", body: cm.body };
  });

  const res = await summarizeComplaintThread({
    actorId: ctx.userId,
    ticketId: c.ticket_id,
    title: c.title,
    description: c.description,
    status: c.status,
    comments: formattedComments,
  });

  return { ok: true as const, ...res };
}

export interface NlAnalyticsAnswer {
  ok: true;
  aiGenerated: boolean;
  template: string;
  explanation: string;
  answerText: string;
  columns: string[];
  rows: Array<Record<string, string | number>>;
  chartData?: Array<{ label: string; value: number }>;
}

/**
 * Admin Natural-Language Analytics Assistant.
 * Gemini maps the prompt ONLY to a strict whitelist of parameterized templates;
 * NEVER executes raw SQL.
 */
export async function askAnalyticsAssistantAction(
  question: string
): Promise<NlAnalyticsAnswer | { ok: false; error: string }> {
  const ctx = await requireAdmin();
  const parsed = z
    .string()
    .trim()
    .min(5, "Ask a question about campus complaints, departments, locations, or SLAs.")
    .max(400)
    .safeParse(question);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid question." };
  }

  const { plan, aiGenerated } = await planNaturalLanguageAnalyticsQuery({
    actorId: ctx.userId,
    question: parsed.data,
  });

  const admin = createAdminClient();
  const since = new Date(Date.now() - plan.days * 24 * 60 * 60 * 1000).toISOString();

  if (plan.template === "top_locations_by_category") {
    let query = admin
      .from("complaints")
      .select("id, category, status, location_id, locations(code, name, building, room)")
      .gte("created_at", since);
    if (plan.category) query = query.eq("category", plan.category);

    const { data } = await query;
    const counts = new Map<
      string,
      { location: string; building: string; code: string; total: number; open: number }
    >();

    for (const row of data ?? []) {
      const loc = Array.isArray(row.locations) ? row.locations[0] : row.locations;
      if (!loc) continue;
      if (
        plan.buildingKeyword &&
        !`${loc.building} ${loc.name}`
          .toLowerCase()
          .includes(plan.buildingKeyword.toLowerCase())
      ) {
        continue;
      }
      const cur = counts.get(row.location_id) ?? {
        location: loc.name,
        building: loc.building,
        code: loc.code,
        total: 0,
        open: 0,
      };
      cur.total += 1;
      if (!isTerminalStatus(row.status)) cur.open += 1;
      counts.set(row.location_id, cur);
    }

    const sorted = Array.from(counts.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, plan.limit);

    const top = sorted[0];
    const catName = plan.category ? CATEGORY_LABELS[plan.category] : "all categories";
    const answerText = top
      ? `${top.location} (${top.building}) had the highest volume for ${catName} in the last ${plan.days} days with ${top.total} complaint(s) (${top.open} currently open).`
      : `No matching complaints were found for ${catName}${plan.buildingKeyword ? ` matching "${plan.buildingKeyword}"` : ""} in the last ${plan.days} days.`;

    return {
      ok: true,
      aiGenerated,
      template: plan.template,
      explanation: plan.explanation,
      answerText,
      columns: ["Location", "Building", "Code", "Total", "Open"],
      rows: sorted.map((r) => ({
        Location: r.location,
        Building: r.building,
        Code: r.code,
        Total: r.total,
        Open: r.open,
      })),
      chartData: sorted.map((r) => ({ label: r.code, value: r.total })),
    };
  }

  if (plan.template === "department_sla_summary") {
    const [deptsRes, compsRes] = await Promise.all([
      admin.from("departments").select("id, code, name"),
      admin
        .from("complaints")
        .select("department_id, status, sla_due_at, resolved_at")
        .gte("created_at", since),
    ]);
    const now = new Date();
    const deptMap = new Map((deptsRes.data ?? []).map((d) => [d.id, d]));
    const stats = new Map<
      string,
      { name: string; total: number; breached: number }
    >();

    for (const c of compsRes.data ?? []) {
      if (!c.department_id) continue;
      const d = deptMap.get(c.department_id);
      if (!d) continue;
      const cur = stats.get(d.id) ?? { name: d.name, total: 0, breached: 0 };
      cur.total += 1;
      if (isSlaBreached(c, now)) cur.breached += 1;
      stats.set(d.id, cur);
    }

    const rows = Array.from(stats.values())
      .map((s) => ({
        Department: s.name,
        Total: s.total,
        Breached: s.breached,
        "SLA Compliance %":
          s.total > 0 ? Number((((s.total - s.breached) / s.total) * 100).toFixed(1)) : 100,
      }))
      .sort((a, b) => a["SLA Compliance %"] - b["SLA Compliance %"]);

    const lowest = rows[0];
    return {
      ok: true,
      aiGenerated,
      template: plan.template,
      explanation: plan.explanation,
      answerText: lowest
        ? `${lowest.Department} currently has the lowest SLA compliance (${lowest["SLA Compliance %"]}%, ${lowest.Breached} breached of ${lowest.Total} tickets) over the last ${plan.days} days.`
        : `No department complaints found in the last ${plan.days} days.`,
      columns: ["Department", "Total", "Breached", "SLA Compliance %"],
      rows,
      chartData: rows.map((r) => ({
        label: String(r.Department).slice(0, 14),
        value: Number(r["SLA Compliance %"]),
      })),
    };
  }

  if (plan.template === "overdue_open_complaints") {
    let q = admin
      .from("complaints")
      .select("ticket_id, title, priority, status, sla_due_at, locations(name)")
      .not("status", "in", "(resolved,verified,closed,rejected)")
      .lt("sla_due_at", new Date().toISOString())
      .order("sla_due_at", { ascending: true })
      .limit(plan.limit);
    if (plan.priority) q = q.eq("priority", plan.priority);

    const { data } = await q;
    const rows = (data ?? []).map((r) => {
      const loc = Array.isArray(r.locations) ? r.locations[0] : r.locations;
      return {
        Ticket: r.ticket_id,
        Title: r.title,
        Priority: r.priority,
        Status: r.status,
        Location: loc?.name ?? "—",
      };
    });

    return {
      ok: true,
      aiGenerated,
      template: plan.template,
      explanation: plan.explanation,
      answerText:
        rows.length > 0
          ? `Found ${rows.length} overdue open complaint(s)${plan.priority ? ` with ${plan.priority} priority` : ""}, ordered by oldest SLA breach first.`
          : "Great news — there are zero overdue open complaints matching those criteria.",
      columns: ["Ticket", "Title", "Priority", "Status", "Location"],
      rows,
    };
  }

  if (plan.template === "staff_performance_leaderboard") {
    const [staffRes, assignRes, fbRes] = await Promise.all([
      admin.from("profiles").select("id, full_name").eq("role", "staff"),
      admin
        .from("assignments")
        .select("staff_id, complaint_id, complaints(status, created_at, resolved_at)")
        .eq("is_active", true),
      admin.from("feedback").select("complaint_id, rating"),
    ]);

    const fbMap = new Map((fbRes.data ?? []).map((f) => [f.complaint_id, f.rating]));
    const byStaff = new Map<
      string,
      { name: string; completed: number; active: number; ratings: number[] }
    >();
    for (const s of staffRes.data ?? []) {
      byStaff.set(s.id, { name: s.full_name, completed: 0, active: 0, ratings: [] });
    }
    for (const a of assignRes.data ?? []) {
      const entry = byStaff.get(a.staff_id);
      const comp = Array.isArray(a.complaints) ? a.complaints[0] : a.complaints;
      if (!entry || !comp) continue;
      if (["resolved", "verified", "closed"].includes(comp.status)) {
        entry.completed += 1;
        const r = fbMap.get(a.complaint_id);
        if (r) entry.ratings.push(r);
      } else if (comp.status !== "rejected") {
        entry.active += 1;
      }
    }

    const rows = Array.from(byStaff.values())
      .map((s) => ({
        Staff: s.name,
        Completed: s.completed,
        Active: s.active,
        "Avg Rating":
          s.ratings.length > 0
            ? Number((s.ratings.reduce((x, y) => x + y, 0) / s.ratings.length).toFixed(2))
            : "—",
      }))
      .sort((a, b) => b.Completed - a.Completed);

    const top = rows[0];
    return {
      ok: true,
      aiGenerated,
      template: plan.template,
      explanation: plan.explanation,
      answerText: top
        ? `${top.Staff} leads completed work orders with ${top.Completed} resolved ticket(s) and ${top.Active} currently active.`
        : "No staff performance records found.",
      columns: ["Staff", "Completed", "Active", "Avg Rating"],
      rows,
      chartData: rows.map((r) => ({ label: r.Staff, value: r.Completed })),
    };
  }

  if (plan.template === "recurring_hotspots") {
    const { data } = await admin
      .from("complaints")
      .select("location_id, category, status, locations(code, name, building)")
      .neq("status", "rejected")
      .gte("created_at", since);

    const grouped = new Map<
      string,
      { location: string; building: string; category: string; count: number }
    >();
    for (const r of data ?? []) {
      const loc = Array.isArray(r.locations) ? r.locations[0] : r.locations;
      if (!loc) continue;
      const key = `${r.location_id}::${r.category}`;
      const cur = grouped.get(key) ?? {
        location: loc.name,
        building: loc.building,
        category: CATEGORY_LABELS[r.category],
        count: 0,
      };
      cur.count += 1;
      grouped.set(key, cur);
    }

    const hotspots = Array.from(grouped.values())
      .filter((h) => h.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, plan.limit);

    return {
      ok: true,
      aiGenerated,
      template: plan.template,
      explanation: plan.explanation,
      answerText:
        hotspots.length > 0
          ? `Detected ${hotspots.length} repeating location+category hotspot(s) in the last ${plan.days} days — led by ${hotspots[0]!.location} (${hotspots[0]!.category}: ${hotspots[0]!.count} reports).`
          : `No repeated location+category hotspots found in the last ${plan.days} days.`,
      columns: ["Location", "Building", "Category", "Reports"],
      rows: hotspots.map((h) => ({
        Location: h.location,
        Building: h.building,
        Category: h.category,
        Reports: h.count,
      })),
      chartData: hotspots.map((h) => ({
        label: h.location.slice(0, 14),
        value: h.count,
      })),
    };
  }

  // category_volume_breakdown (default)
  const { data } = await admin
    .from("complaints")
    .select("category, status")
    .gte("created_at", since);

  const byCat = new Map<string, { total: number; open: number }>();
  for (const r of data ?? []) {
    const label = CATEGORY_LABELS[r.category];
    const cur = byCat.get(label) ?? { total: 0, open: 0 };
    cur.total += 1;
    if (!isTerminalStatus(r.status)) cur.open += 1;
    byCat.set(label, cur);
  }
  const rows = Array.from(byCat.entries())
    .map(([Category, v]) => ({ Category, Total: v.total, Open: v.open }))
    .sort((a, b) => b.Total - a.Total);

  return {
    ok: true,
    aiGenerated,
    template: plan.template,
    explanation: plan.explanation,
    answerText: rows[0]
      ? `${rows[0].Category} generated the highest volume in the last ${plan.days} days (${rows[0].Total} tickets, ${rows[0].Open} open).`
      : `No complaints recorded in the last ${plan.days} days.`,
    columns: ["Category", "Total", "Open"],
    rows,
    chartData: rows.map((r) => ({ label: r.Category.slice(0, 14), value: r.Total })),
  };
}
