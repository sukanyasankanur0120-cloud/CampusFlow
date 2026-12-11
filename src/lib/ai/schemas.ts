import { z } from "zod";
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
} from "@/features/complaints/schemas";
import type { ComplaintCategory, ComplaintPriority } from "@/types/domain";

/**
 * Sanitizes untrusted user text before embedding inside XML data delimiters.
 * Strips control characters and neutralizes closing tag breakouts.
 */
export function sanitizeUntrustedText(raw: string, maxLength = 2000): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/<\/?untrusted_user_data>/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export const aiTriageOutputSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORY_VALUES),
  priority: z.enum(COMPLAINT_PRIORITY_VALUES),
  confidence: z.enum(["low", "medium", "high"]),
  rationale: z.string().trim().min(5).max(300),
});
export type AiTriageSuggestion = z.infer<typeof aiTriageOutputSchema>;

export const aiThreadSummaryOutputSchema = z.object({
  summary: z.string().trim().min(10).max(800),
  keyPoints: z.array(z.string().trim().min(3).max(200)).min(1).max(5),
  suggestedNextStep: z.string().trim().min(5).max(300),
});
export type AiThreadSummary = z.infer<typeof aiThreadSummaryOutputSchema>;

export const aiDuplicateConfirmationSchema = z.object({
  matches: z
    .array(
      z.object({
        id: z.string().uuid(),
        reason: z.string().trim().min(3).max(240),
        likelihood: z.enum(["possible", "likely"]),
      })
    )
    .max(5),
});
export type AiDuplicateConfirmation = z.infer<typeof aiDuplicateConfirmationSchema>;

/**
 * STRICT WHITELIST of parameterized analytics templates.
 * Gemini can ONLY pick one of these template IDs and bounded parameters —
 * NEVER raw SQL or arbitrary column names.
 */
export const NL_TEMPLATE_IDS = [
  "top_locations_by_category",
  "department_sla_summary",
  "category_volume_breakdown",
  "staff_performance_leaderboard",
  "overdue_open_complaints",
  "recurring_hotspots",
] as const;

export const nlQueryPlanSchema = z.object({
  template: z.enum(NL_TEMPLATE_IDS),
  category: z.enum(COMPLAINT_CATEGORY_VALUES).nullable().default(null),
  priority: z.enum(COMPLAINT_PRIORITY_VALUES).nullable().default(null),
  buildingKeyword: z.string().trim().max(60).nullable().default(null),
  days: z.coerce.number().int().min(1).max(365).default(30),
  limit: z.coerce.number().int().min(1).max(20).default(8),
  explanation: z.string().trim().min(5).max(300),
});
export type NlQueryPlan = z.infer<typeof nlQueryPlanSchema>;

/**
 * Deterministic keyword fallback when GEMINI_API_KEY is missing or API is unreachable.
 */
export function fallbackTriageSuggestion(
  title: string,
  description: string
): AiTriageSuggestion {
  const text = `${title} ${description}`.toLowerCase();

  let category: ComplaintCategory = "other";
  if (/(wifi|wi-fi|network|internet|router|lan|ethernet|workstation|git|dns|dhcp|computer)/.test(text)) {
    category = "it_network";
  } else if (/(projector|mic|microphone|podium|smart board|whiteboard|lab instrument|oscilloscope)/.test(text)) {
    category = "academic_infra";
  } else if (/(spark|socket|switch|light|led|power|breaker|mcb|electric|outage|ups)/.test(text)) {
    category = "electrical";
  } else if (/(tap|leak|drain|pipe|water|toilet|flush|clog|plumb|sink|handwash)/.test(text)) {
    category = "plumbing";
  } else if (/(ac|air condition|fan|cooling|hvac|ventilat|exhaust|heat)/.test(text)) {
    category = "hvac";
  } else if (/(clean|dirty|soap|trash|bin|waste|sanit|hygiene|spill|sweep|washroom)/.test(text)) {
    category = "cleanliness";
  } else if (/(hostel|geyser|mess|common room|cooler|warden|dorm)/.test(text)) {
    category = "hostel";
  } else if (/(street ?light|cctv|gate|barrier|fire|hazard|dark|secur|safety)/.test(text)) {
    category = "safety_security";
  } else if (/(chair|desk|bench|table|door|lock|hinge|stool|furniture)/.test(text)) {
    category = "furniture";
  }

  let priority: ComplaintPriority = "medium";
  if (/(spark|shock|fire|outage|hazard|dark|security|overflow|urgent|emergency)/.test(text)) {
    priority = "critical";
  } else if (/(broken|not working|flicker|leak|clog|trip|cannot|down|dead|blocked)/.test(text)) {
    priority = "high";
  } else if (/(minor|tray|squeak|chair|cosmetic|loose)/.test(text)) {
    priority = "low";
  }

  return {
    category,
    priority,
    confidence: "medium",
    rationale: "Rule-based keyword suggestion (AI service unavailable or skipped).",
  };
}

/**
 * Deterministic fallback planner for NL analytics queries when Gemini is unavailable.
 */
export function fallbackNlQueryPlan(question: string): NlQueryPlan {
  const q = question.toLowerCase();
  const days = /week|7\s*day/.test(q)
    ? 7
    : /90\s*day|quarter|3\s*month/.test(q)
      ? 90
      : /year|all/.test(q)
        ? 365
        : 30;

  let category: ComplaintCategory | null = null;
  if (/plumb|water|leak|drain|tap/.test(q)) category = "plumbing";
  else if (/electr|power|light|socket/.test(q)) category = "electrical";
  else if (/wifi|network|internet|it/.test(q)) category = "it_network";
  else if (/clean|washroom|hygiene|trash/.test(q)) category = "cleanliness";
  else if (/hostel/.test(q)) category = "hostel";
  else if (/hvac|ac|fan/.test(q)) category = "hvac";
  else if (/safety|security|parking|cctv/.test(q)) category = "safety_security";

  let buildingKeyword: string | null = null;
  if (/hostel/.test(q)) buildingKeyword = "Hostel";
  else if (/library/.test(q)) buildingKeyword = "Library";
  else if (/canteen/.test(q)) buildingKeyword = "Student Center";
  else if (/block 1|ab1/.test(q)) buildingKeyword = "Academic Block 1";
  else if (/block 2|ab2/.test(q)) buildingKeyword = "Academic Block 2";

  if (/overdue|breach|late/.test(q)) {
    return {
      template: "overdue_open_complaints",
      category: null,
      priority: /critical/.test(q) ? "critical" : /high/.test(q) ? "high" : null,
      buildingKeyword: null,
      days,
      limit: 10,
      explanation: "Matched overdue/SLA-breached open complaints template (fallback).",
    };
  }
  if (/staff|technician|worker|performance/.test(q)) {
    return {
      template: "staff_performance_leaderboard",
      category: null,
      priority: null,
      buildingKeyword: null,
      days,
      limit: 10,
      explanation: "Matched staff performance leaderboard template (fallback).",
    };
  }
  if (/department|sla/.test(q)) {
    return {
      template: "department_sla_summary",
      category: null,
      priority: null,
      buildingKeyword: null,
      days,
      limit: 10,
      explanation: "Matched department SLA summary template (fallback).",
    };
  }
  if (/recurring|chronic|repeat/.test(q)) {
    return {
      template: "recurring_hotspots",
      category: null,
      priority: null,
      buildingKeyword: null,
      days,
      limit: 10,
      explanation: "Matched recurring problem hotspots template (fallback).",
    };
  }
  if (/category|type|breakdown/.test(q) && !buildingKeyword) {
    return {
      template: "category_volume_breakdown",
      category: null,
      priority: null,
      buildingKeyword: null,
      days,
      limit: 10,
      explanation: "Matched category volume breakdown template (fallback).",
    };
  }

  return {
    template: "top_locations_by_category",
    category,
    priority: null,
    buildingKeyword,
    days,
    limit: 8,
    explanation: "Matched location complaint leaderboard template (fallback).",
  };
}

/**
 * Simple bigram Dice similarity helper used as fallback when pg_trgm RPC is unavailable.
 */
export function computeTextSimilarity(a: string, b: string): number {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const s1 = norm(a);
  const s2 = norm(b);
  if (s1.length < 2 || s2.length < 2) return 0;

  const bigrams = (str: string) => {
    const map = new Map<string, number>();
    for (let i = 0; i < str.length - 1; i += 1) {
      const bg = str.slice(i, i + 2);
      map.set(bg, (map.get(bg) ?? 0) + 1);
    }
    return map;
  };

  const b1 = bigrams(s1);
  const b2 = bigrams(s2);
  let overlap = 0;
  for (const [k, count] of b1.entries()) {
    const other = b2.get(k);
    if (other) overlap += Math.min(count, other);
  }
  return (2 * overlap) / (s1.length - 1 + (s2.length - 1));
}
