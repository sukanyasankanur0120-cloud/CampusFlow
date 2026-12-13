"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bot, FileText, Loader2, Send, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { askCampusAssistantAction, uploadKbDocumentAction } from "../actions";

interface DigestSummary {
  openComplaints: number;
  unreadNotifications: number;
  recentAnnouncements: string[];
  kbDocuments: Array<{ id: string; title: string; category: string; createdAt: string }>;
  isAdmin: boolean;
}

export function AssistantWorkspace({ digest }: { digest: DigestSummary }) {
  const router = useRouter();
  const [question, setQuestion] = React.useState("");
  const [asking, setAsking] = React.useState(false);
  const [messages, setMessages] = React.useState<
    Array<{ role: "user" | "assistant"; text: string; sources?: string[]; aiGenerated?: boolean }>
  >([]);

  const [docTitle, setDocTitle] = React.useState("");
  const [docCategory, setDocCategory] = React.useState<"circular" | "rules" | "faq" | "notice" | "academic">("circular");
  const [docContent, setDocContent] = React.useState("");
  const [uploading, setUploading] = React.useState(false);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const q = question.trim();
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuestion("");
    setAsking(true);
    try {
      const res = await askCampusAssistantAction(q);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          sources: res.sources,
          aiGenerated: res.aiGenerated,
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Personalized Daily Digest */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-brand-blue" />
            Personalized Daily Digest
          </CardTitle>
          <CardDescription>
            Live server-assembled summary of your campus activity (always works with or without AI).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
            <p className="text-xs text-muted-foreground">Your Open Complaints</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{digest.openComplaints}</p>
          </div>
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
            <p className="text-xs text-muted-foreground">Unread Notifications</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{digest.unreadNotifications}</p>
          </div>
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
            <p className="text-xs text-muted-foreground">Latest Announcements</p>
            <p className="mt-1 text-xs font-medium text-foreground line-clamp-2">
              {digest.recentAnnouncements[0] ?? "No active announcements."}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chat Widget */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-brand-blue" />
              CampusFlow Assistant (Grounded Postgres FTS RAG)
            </CardTitle>
            <CardDescription>
              Answers strictly from uploaded campus circulars &amp; your permitted records. Refuses when no source exists.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="min-h-56 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-border bg-secondary/20 p-4">
              {messages.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Ask about fee deadlines, hostel rules, your open complaint statuses, or recent campus announcements.
                </p>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={
                      m.role === "user"
                        ? "ml-auto max-w-[85%] rounded-xl bg-brand-blue px-3.5 py-2 text-xs text-white"
                        : "mr-auto max-w-[90%] space-y-1.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs text-foreground"
                    }
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.role === "assistant" ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {m.aiGenerated ? <Badge variant="info">AI-generated</Badge> : null}
                        {(m.sources ?? []).map((src) => (
                          <Badge key={src} variant="outline">
                            Source: {src}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAsk} className="flex gap-2">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask CampusFlow Assistant..."
                aria-label="Ask CampusFlow Assistant"
              />
              <Button type="submit" variant="brand" disabled={asking || question.trim().length < 3}>
                {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Knowledge Base Panel */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-brand-blue" />
              Campus Knowledge Base ({digest.kbDocuments.length})
            </CardTitle>
            <CardDescription>
              {digest.isAdmin
                ? "Upload circulars, rules, and FAQs indexed with PostgreSQL Full-Text Search."
                : "Official documents indexed for the CampusFlow Assistant."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {digest.isAdmin ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setUploading(true);
                  try {
                    const res = await uploadKbDocumentAction({
                      title: docTitle,
                      category: docCategory,
                      content: docContent,
                    });
                    if (!res.ok) toast.error(res.error);
                    else {
                      toast.success(`Indexed document into ${res.chunks} searchable chunk(s).`);
                      setDocTitle("");
                      setDocContent("");
                      router.refresh();
                    }
                  } finally {
                    setUploading(false);
                  }
                }}
                className="space-y-2"
              >
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={docCategory}
                    onChange={(e) =>
                      setDocCategory(
                        e.target.value as "circular" | "rules" | "faq" | "notice" | "academic"
                      )
                    }
                    className="flex h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="circular">Circular</option>
                    <option value="rules">Rules</option>
                    <option value="faq">FAQ</option>
                    <option value="notice">Notice</option>
                    <option value="academic">Academic</option>
                  </select>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Document title"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    required
                  />
                </div>
                <Textarea
                  rows={4}
                  placeholder="Paste official circular / FAQ text..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" variant="outline" disabled={uploading}>
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  Index Document
                </Button>
              </form>
            ) : null}

            <div className="divide-y divide-border text-xs">
              {digest.kbDocuments.length === 0 ? (
                <p className="text-muted-foreground">No circulars uploaded yet.</p>
              ) : (
                digest.kbDocuments.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2">
                    <span className="font-medium text-foreground">{d.title}</span>
                    <Badge variant="outline" className="capitalize">
                      {d.category}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
