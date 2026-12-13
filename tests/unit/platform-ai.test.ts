import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  ASSISTANT_REFUSAL,
  answerCampusAssistant,
  clusterAnonymousSuggestions,
  rankLostFoundMatches,
  summarizeStudyResource,
} from "@/server/ai/platform-ai";

describe("Part 1 — Shared Platform AI Module (Fallbacks, Grounding & Refusal)", () => {
  const actorId = "11111111-1111-4111-8111-111111111111";

  it("refuses cleanly when CampusFlow Assistant has no retrieved sources or personal facts", async () => {
    const res = await answerCampusAssistant({
      actorId,
      question: "What is the hostel curfew policy for Mars?",
      retrievedChunks: [],
      permittedPersonalFacts: [],
    });
    expect(res.answer).toBe(ASSISTANT_REFUSAL);
    expect(res.sources).toEqual([]);
    expect(res.aiGenerated).toBe(false);
  });

  it("falls back gracefully across Lost & Found, Suggestions, and Study Resources when GEMINI_API_KEY is missing", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "";
    try {
      const lf = await rankLostFoundMatches({
        actorId,
        sourceItem: {
          title: "Lost Blue Backpack",
          description: "Dell charger inside",
          category: "bags",
          building: "Central Library",
        },
        candidates: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            title: "Found Navy Backpack",
            description: "Found near reading hall",
            building: "Central Library",
            baseScore: 0.72,
          },
        ],
      });
      expect(lf.aiGenerated).toBe(false);
      expect(lf.matches).toHaveLength(1);
      expect(lf.matches[0]?.score).toBe(72);

      const clusters = await clusterAnonymousSuggestions({
        actorId,
        suggestions: [
          { id: "1", target: "mess", title: "Breakfast timing", body: "Extend till 9:30", upvotes: 12 },
          { id: "2", target: "mess", title: "More fruit", body: "Add bananas", upvotes: 8 },
        ],
      });
      expect(clusters.aiGenerated).toBe(false);
      expect(clusters.clusters[0]?.count).toBe(2);

      const summary = await summarizeStudyResource({
        actorId,
        title: "DBMS Unit 3 Notes",
        subject: "DBMS",
        description: "Covers BCNF, 3NF, and indexing.",
      });
      expect(summary.aiGenerated).toBe(false);
      expect(summary.summary).toContain("DBMS");
    } finally {
      process.env.GEMINI_API_KEY = origKey;
    }
  });
});
