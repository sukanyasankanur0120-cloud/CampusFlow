"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bookmark, Briefcase, ExternalLink, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { OpportunitiesWorkspaceData } from "../queries";
import { createOpportunityAction, toggleOpportunityBookmarkAction } from "../actions";

export function OpportunitiesWorkspace({ data }: { data: OpportunitiesWorkspaceData }) {
  const router = useRouter();
  const [opportunityType, setOpportunityType] = React.useState<"internship" | "hackathon" | "scholarship" | "competition">("internship");
  const [title, setTitle] = React.useState("");
  const [organization, setOrganization] = React.useState("");
  const [eligibilityText, setEligibilityText] = React.useState("CSE/ECE · Sem 5+ · CGPA >= 7.5");
  const [applyUrl, setApplyUrl] = React.useState("");
  const [deadlineAt, setDeadlineAt] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0021 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0021_opportunities.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            the Opportunities Board.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {data.canPost ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4 text-brand-blue" />
              Post Internship, Hackathon, or Scholarship
            </CardTitle>
            <CardDescription>
              Bookmarked students receive automated 3-day and 1-day deadline reminders via pg_cron.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                try {
                  const res = await createOpportunityAction({
                    opportunityType,
                    title,
                    organization,
                    eligibilityText,
                    applyUrl,
                    deadlineAt,
                    description,
                  });
                  if (!res.ok) toast.error(res.error);
                  else {
                    toast.success("Opportunity published!");
                    setTitle("");
                    setOrganization("");
                    setDescription("");
                    router.refresh();
                  }
                } finally {
                  setSubmitting(false);
                }
              }}
              className="space-y-2.5"
            >
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={opportunityType}
                  onChange={(e) =>
                    setOpportunityType(
                      e.target.value as "internship" | "hackathon" | "scholarship" | "competition"
                    )
                  }
                  className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="internship">Internship</option>
                  <option value="hackathon">Hackathon</option>
                  <option value="scholarship">Scholarship</option>
                  <option value="competition">Competition</option>
                </select>
                <Input value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Company / Organization" required />
                <Input type="datetime-local" value={deadlineAt} onChange={(e) => setDeadlineAt(e.target.value)} required />
              </div>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Opportunity title" required />
              <div className="grid gap-2 sm:grid-cols-2">
                <Input value={eligibilityText} onChange={(e) => setEligibilityText(e.target.value)} placeholder="Eligibility (dept/sem/CGPA)" />
                <Input value={applyUrl} onChange={(e) => setApplyUrl(e.target.value)} placeholder="Apply URL or instructions" />
              </div>
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Role details & stipend..." />
              <Button type="submit" variant="brand" size="sm" disabled={submitting}>
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Post Opportunity
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {data.opportunities.map((o) => (
          <Card key={o.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="info" className="capitalize">
                  {o.opportunityType}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Due {new Date(o.deadlineAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                </span>
              </div>
              <CardTitle className="text-base">{o.title}</CardTitle>
              <CardDescription>
                {o.organization} · {o.eligibilityText}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-muted-foreground">{o.description}</p>
              <div className="flex flex-wrap items-center gap-2">
                {o.applyUrl.startsWith("http") ? (
                  <Button size="sm" variant="brand" asChild>
                    <a href={o.applyUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Apply Link
                    </a>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await toggleOpportunityBookmarkAction({ opportunityId: o.id });
                    toast.success(o.isBookmarked ? "Bookmark removed." : "Bookmarked! 3d & 1d reminders armed.");
                    router.refresh();
                  }}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  {o.isBookmarked ? "Bookmarked" : "Bookmark"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await toggleOpportunityBookmarkAction({
                      opportunityId: o.id,
                      interested: !o.isInterested,
                    });
                    router.refresh();
                  }}
                >
                  {o.isInterested ? "Interested ✓" : "Track Interest"} ({o.interestCount})
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
