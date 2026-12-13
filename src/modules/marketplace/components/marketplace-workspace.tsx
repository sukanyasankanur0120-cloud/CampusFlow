"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Flag, Loader2, Plus, ShoppingBag, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { MarketplaceWorkspaceData } from "../queries";
import {
  createMarketplaceListingAction,
  markListingStatusAction,
  reportMarketplaceListingAction,
  requestListingInterestAction,
  respondMarketplaceInterestAction,
} from "../actions";

export function MarketplaceWorkspace({ data }: { data: MarketplaceWorkspaceData }) {
  const router = useRouter();
  const [listingType, setListingType] = React.useState<"sell" | "lend" | "free">("sell");
  const [category, setCategory] = React.useState<"books" | "lab_coats" | "calculators" | "electronics" | "other">("books");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priceInr, setPriceInr] = React.useState("300");
  const [search, setSearch] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0017 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0017_campus_marketplace.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            Campus Marketplace.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const filtered = data.listings.filter(
    (l) =>
      !search.trim() ||
      `${l.title} ${l.description} ${l.category}`.toLowerCase().includes(search.toLowerCase())
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createMarketplaceListingAction({
        listingType,
        category,
        title,
        description,
        priceInr: listingType === "free" ? 0 : Number(priceInr) || 0,
        condition: "good",
        tags: [],
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Listing published to Campus Marketplace!");
      setTitle("");
      setDescription("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingBag className="h-4 w-4 text-brand-blue" />
            Post Campus Listing (Sell / Lend / Free)
          </CardTitle>
          <CardDescription>
            Your phone number stays hidden until you explicitly accept a buyer&apos;s interest request.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={listingType}
                onChange={(e) => setListingType(e.target.value as "sell" | "lend" | "free")}
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="sell">Sell</option>
                <option value="lend">Lend</option>
                <option value="free">Free Giveaway</option>
              </select>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(
                    e.target.value as "books" | "lab_coats" | "calculators" | "electronics" | "other"
                  )
                }
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="books">Books &amp; Textbooks</option>
                <option value="lab_coats">Lab Coats</option>
                <option value="calculators">Calculators</option>
                <option value="electronics">Electronics</option>
                <option value="other">Other</option>
              </select>
              <Input
                type="number"
                min={0}
                disabled={listingType === "free"}
                value={listingType === "free" ? "0" : priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                placeholder="Price (INR)"
              />
            </div>
            <Input
              placeholder="Listing title (e.g. CLRS Algorithms 4th Ed)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Textarea
              rows={2}
              placeholder="Condition, edition, semester tags..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Button type="submit" variant="brand" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Publish Listing
            </Button>
          </form>
        </CardContent>
      </Card>

      {data.interests.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Interest Requests &amp; Contact Unlocks</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {data.interests.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">
                    {i.listingTitle} — {i.buyerName}
                  </p>
                  <p className="text-xs text-muted-foreground">&ldquo;{i.message}&rdquo;</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={i.status === "accepted" ? "success" : i.status === "declined" ? "danger" : "warning"}>
                    {i.status}
                  </Badge>
                  {i.canRespond ? (
                    <>
                      <Button
                        size="sm"
                        variant="brand"
                        onClick={async () => {
                          await respondMarketplaceInterestAction({ interestId: i.id, decision: "accepted" });
                          toast.success("Accepted! Contact shared with buyer.");
                          router.refresh();
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await respondMarketplaceInterestAction({ interestId: i.id, decision: "declined" });
                          router.refresh();
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Decline
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-center gap-2">
        <Input
          placeholder="Search textbooks, calculators, lab coats..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((l) => (
          <Card key={l.id} className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className="capitalize">
                  {l.listingType} · {l.category.replace("_", " ")}
                </Badge>
                <Badge variant={l.status === "active" ? "success" : "secondary"}>{l.status}</Badge>
              </div>
              <CardTitle className="text-base">{l.title}</CardTitle>
              <CardDescription>
                {l.priceInr === 0 ? "Free" : `₹${l.priceInr}`} · {l.sellerName}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">{l.description}</p>
              {l.sellerPhone ? (
                <p className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-mono text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Contact unlocked: {l.sellerPhone}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {!l.canManage && l.status === "active" && !l.myInterestStatus ? (
                  <Button
                    size="sm"
                    variant="brand"
                    onClick={async () => {
                      const msg = window.prompt("Send a quick message to the seller:") ?? "Interested!";
                      const res = await requestListingInterestAction({ listingId: l.id, message: msg });
                      if (res.ok) toast.success("Interest request sent!");
                      else toast.error(res.error);
                      router.refresh();
                    }}
                  >
                    Express Interest
                  </Button>
                ) : null}
                {l.canManage && l.status === "active" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await markListingStatusAction({ listingId: l.id, status: "sold" });
                      toast.success("Marked as sold.");
                      router.refresh();
                    }}
                  >
                    Mark Sold
                  </Button>
                ) : null}
                {!l.canManage ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const reason = window.prompt("Report reason (min 5 chars):");
                      if (!reason || reason.trim().length < 5) return;
                      await reportMarketplaceListingAction({ listingId: l.id, reason });
                      toast.success("Listing reported for admin moderation.");
                    }}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Report
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
