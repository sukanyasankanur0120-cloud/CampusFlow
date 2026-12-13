"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Plus, Search, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LostFoundWorkspaceData } from "../queries";
import {
  postLostFoundItemAction,
  reviewLostFoundClaimAction,
  submitLostFoundClaimAction,
} from "../actions";

export function LostFoundWorkspace({ data }: { data: LostFoundWorkspaceData }) {
  const router = useRouter();
  const [itemType, setItemType] = React.useState<"lost" | "found">("lost");
  const [category, setCategory] = React.useState("electronics");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [building, setBuilding] = React.useState("Central Library");
  const [verificationQuestion, setVerificationQuestion] = React.useState("");
  const [verificationSecret, setVerificationSecret] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0016 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0016_lost_and_found.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            Lost &amp; Found with AI Matching.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await postLostFoundItemAction({
        itemType,
        category,
        title,
        description,
        building,
        locationDetail: "",
        itemDate: new Date().toISOString().slice(0, 10),
        verificationQuestion: itemType === "found" ? verificationQuestion : undefined,
        verificationSecret: itemType === "found" ? verificationSecret : undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Item posted and checked for potential matches.");
      setTitle("");
      setDescription("");
      setVerificationQuestion("");
      setVerificationSecret("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaim(itemId: string, question: string | null) {
    const ans = window.prompt(question || "Describe a unique identifying detail:");
    if (!ans || ans.trim().length < 3) return;
    const res = await submitLostFoundClaimAction({ itemId, verificationAnswer: ans });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Claim submitted for finder verification.");
    router.refresh();
  }

  async function handleReviewClaim(claimId: string, decision: "approved" | "rejected") {
    const res = await reviewLostFoundClaimAction({ claimId, decision });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Claim ${decision}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-brand-blue" />
            Post Lost or Found Item
          </CardTitle>
          <CardDescription>
            Found items support a hidden verification secret known only to the finder &amp; admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePost} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as "lost" | "found")}
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="lost">Lost Item</option>
                <option value="found">Found Item</option>
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="electronics">Electronics</option>
                <option value="id_cards">ID / Keys / Wallet</option>
                <option value="bags">Bags &amp; Bottles</option>
                <option value="books">Books &amp; Notes</option>
                <option value="other">Other</option>
              </select>
              <Input
                placeholder="Building / Location"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                required
              />
            </div>
            <Input
              placeholder="Item title (e.g. Black Casio fx-991EX Calculator)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Textarea
              rows={2}
              placeholder="Public description (color, brand, approximate time)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
            {itemType === "found" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Verification question for claimants (e.g. What sticker is on the back?)"
                  value={verificationQuestion}
                  onChange={(e) => setVerificationQuestion(e.target.value)}
                />
                <Input
                  placeholder="Hidden verification answer (never shown publicly)"
                  value={verificationSecret}
                  onChange={(e) => setVerificationSecret(e.target.value)}
                />
              </div>
            ) : null}
            <Button type="submit" variant="brand" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Post Item
            </Button>
          </form>
        </CardContent>
      </Card>

      {data.matches.length > 0 ? (
        <Card className="border-brand-blue/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-brand-blue" />
              Suggested Matches (Human-Verified Only)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {data.matches.map((m) => (
              <div key={m.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {m.lostTitle} ↔ {m.foundTitle}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {m.aiGenerated ? <Badge variant="info">AI-generated</Badge> : null}
                    <Badge variant="success">{m.score}% match</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{m.reason}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {data.claims.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Verification Claims</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {data.claims.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">
                    {c.itemTitle} — claimed by {c.claimantName}
                  </p>
                  <p className="text-xs text-muted-foreground">Answer: &ldquo;{c.verificationAnswer}&rdquo;</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "warning"}>
                    {c.status}
                  </Badge>
                  {c.canReview ? (
                    <>
                      <Button size="sm" variant="brand" onClick={() => void handleReviewClaim(c.id, "approved")}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleReviewClaim(c.id, "rejected")}>
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {data.items.map((it) => (
          <Card key={it.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <Badge variant={it.itemType === "lost" ? "danger" : "success"}>
                  {it.itemType.toUpperCase()}
                </Badge>
                <Badge variant="outline">{it.status}</Badge>
              </div>
              <CardTitle className="text-base">{it.title}</CardTitle>
              <CardDescription>
                {it.building} · {it.itemDate} · by {it.reporterName}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">{it.description}</p>
              {it.verificationSecret ? (
                <p className="rounded bg-secondary/60 px-2.5 py-1 text-xs">
                  <strong>Your private verification secret:</strong> {it.verificationSecret}
                </p>
              ) : null}
              {it.itemType === "found" && it.status === "open" && !it.canManage ? (
                <Button
                  size="sm"
                  variant="brand"
                  onClick={() => void handleClaim(it.id, it.verificationQuestion)}
                >
                  Claim This Item
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
