"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { answerCampusAssistant } from "@/server/ai/platform-ai";

const uploadKbSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.enum(["circular", "rules", "faq", "notice", "academic"]).default("circular"),
  content: z.string().trim().min(20).max(40_000),
});

export async function uploadKbDocumentAction(input: z.infer<typeof uploadKbSchema>) {
  const ctx = await requireAuth();
  if (ctx.profile.role !== "admin") {
    return { ok: false, error: "Only admins can upload campus circulars to the knowledge base." };
  }
  const parsed = uploadKbSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid document." };

  const admin = createAdminClient();
  const { data: doc, error } = await admin
    .from("kb_documents")
    .insert({
      title: parsed.data.title,
      category: parsed.data.category,
      uploaded_by: ctx.userId,
      is_active: true,
      is_seed: false,
    })
    .select("id")
    .single();
  if (error || !doc) return { ok: false, error: error?.message ?? "Failed to save document." };

  // Split into ~600-character overlapping chunks for Postgres FTS retrieval
  const text = parsed.data.content;
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += 550) {
    const slice = text.slice(i, i + 650).trim();
    if (slice) chunks.push(slice);
  }

  await admin.from("kb_chunks").insert(
    chunks.map((c, idx) => ({
      document_id: doc.id,
      chunk_index: idx,
      content: c,
      is_seed: false,
    }))
  );

  revalidatePath("/assistant");
  return { ok: true, chunks: chunks.length };
}

export async function askCampusAssistantAction(question: string) {
  const ctx = await requireAuth();
  const cleanQ = question.trim();
  if (cleanQ.length < 3) {
    return { ok: false as const, error: "Please enter a question." };
  }

  const admin = createAdminClient();
  const retrievedChunks: Array<{ docTitle: string; content: string }> = [];

  // 1. Retrieve matching KB chunks via Postgres Full-Text Search (no external vector DB)
  const { data: kbMatches } = await admin
    .from("kb_chunks")
    .select("document_id, content")
    .textSearch("fts", cleanQ, { type: "websearch", config: "english" })
    .limit(5);

  if (kbMatches && kbMatches.length > 0) {
    const docIds = [...new Set(kbMatches.map((m) => m.document_id))];
    const { data: docs } = await admin
      .from("kb_documents")
      .select("id, title")
      .in("id", docIds)
      .eq("is_active", true);
    const docMap = new Map((docs ?? []).map((d) => [d.id, d.title]));
    for (const m of kbMatches) {
      const title = docMap.get(m.document_id);
      if (title) retrievedChunks.push({ docTitle: title, content: m.content });
    }
  }

  // 2. Whitelisted, strictly permission-scoped personal query templates (NEVER AI-written SQL)
  const permittedPersonalFacts: string[] = [];
  const lower = cleanQ.toLowerCase();

  if (/complaint|ticket|issue|status/.test(lower)) {
    const { data: myComplaints } = await admin
      .from("complaints")
      .select("ticket_id, title, status, priority")
      .eq("reporter_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(5);
    if (myComplaints && myComplaints.length > 0) {
      permittedPersonalFacts.push(
        `Your latest complaints: ${myComplaints
          .map((c) => `${c.ticket_id} ("${c.title}" — ${c.status}, ${c.priority})`)
          .join("; ")}.`
      );
    }
  }

  if (/attendance|class|present|absent|dbms/.test(lower)) {
    const { count: attCount } = await admin
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("student_id", ctx.userId)
      .in("status", ["present", "excused"]);
    if (typeof attCount === "number") {
      permittedPersonalFacts.push(
        `You have ${attCount} recorded Present/Excused attendance session(s) in CampusFlow.`
      );
    }
  }

  if (/announcement|notice|news/.test(lower)) {
    const { data: anns } = await admin
      .from("announcements")
      .select("title")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(3);
    if (anns && anns.length > 0) {
      permittedPersonalFacts.push(
        `Latest campus announcements: ${anns.map((a) => `"${a.title}"`).join("; ")}.`
      );
    }
  }

  const res = await answerCampusAssistant({
    actorId: ctx.userId,
    question: cleanQ,
    retrievedChunks,
    permittedPersonalFacts,
  });

  return { ok: true as const, ...res };
}
