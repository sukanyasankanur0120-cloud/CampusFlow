"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, MessageSquarePlus, Sparkles, ThumbsUp, Vote } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PollsWorkspaceData } from "../queries";
import {
  castAnonymousVoteAction,
  clusterSuggestionsAiAction,
  createPollAction,
  respondSuggestionAction,
  submitAnonymousSuggestionAction,
  upvoteSuggestionAction,
} from "../actions";

export function PollsWorkspace({ data }: { data: PollsWorkspaceData }) {
  const router = useRouter();
  const [pollTitle, setPollTitle] = React.useState("");
  const [pollOptionsText, setPollOptionsText] = React.useState("Option A\nOption B\nOption C");
  const [pollCloses, setPollCloses] = React.useState("");
  const [creatingPoll, setCreatingPoll] = React.useState(false);

  const [sugTarget, setSugTarget] = React.useState<"admin" | "mess" | "department" | "hostel">("mess");
  const [sugTitle, setSugTitle] = React.useState("");
  const [sugBody, setSugBody] = React.useState("");
  const [submittingSug, setSubmittingSug] = React.useState(false);

  const [clusters, setClusters] = React.useState<{
    aiGenerated: boolean;
    items: Array<{ theme: string; count: number; summary: string }>;
  } | null>(null);
  const [clustering, setClustering] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0019 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0019_polls_suggestions.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            Anonymous Polls &amp; Suggestion Box.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Anonymous Polls Column */}
        <div className="space-y-4 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Vote className="h-4 w-4 text-brand-blue" />
            Campus Polls (Strictly Anonymous Ballots)
          </h2>

          {data.canCreatePoll ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Create Poll</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCreatingPoll(true);
                    try {
                      const opts = pollOptionsText.split(/\r?\n/).map((o) => o.trim()).filter(Boolean);
                      const res = await createPollAction({
                        title: pollTitle,
                        description: "",
                        allowMultiple: false,
                        closesAt: pollCloses,
                        options: opts,
                      });
                      if (!res.ok) toast.error(res.error);
                      else {
                        toast.success("Poll published!");
                        setPollTitle("");
                        router.refresh();
                      }
                    } finally {
                      setCreatingPoll(false);
                    }
                  }}
                  className="space-y-2.5"
                >
                  <Input
                    placeholder="Poll question"
                    value={pollTitle}
                    onChange={(e) => setPollTitle(e.target.value)}
                    required
                  />
                  <Textarea
                    rows={3}
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    placeholder="One option per line"
                  />
                  <div className="flex gap-2">
                    <Input
                      type="datetime-local"
                      value={pollCloses}
                      onChange={(e) => setPollCloses(e.target.value)}
                      required
                    />
                    <Button type="submit" size="sm" variant="brand" disabled={creatingPoll}>
                      {creatingPoll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Create"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {data.polls.map((poll) => (
            <Card key={poll.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{poll.title}</CardTitle>
                  <Badge variant={poll.isClosed ? "secondary" : "success"}>
                    {poll.isClosed ? "Closed" : "Open"}
                  </Badge>
                </div>
                <CardDescription>
                  {poll.totalVotes} anonymous vote(s) · Closes {new Date(poll.closesAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {poll.options.map((opt) => (
                  <div key={opt.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{opt.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {opt.votes} ({opt.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-brand-blue transition-all"
                        style={{ width: `${opt.percentage}%` }}
                      />
                    </div>
                    {!poll.isClosed && !poll.hasVoted ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={async () => {
                          const res = await castAnonymousVoteAction({
                            pollId: poll.id,
                            optionIds: [opt.id],
                          });
                          if (!res.ok) toast.error(res.error);
                          else {
                            toast.success("Anonymous vote recorded!");
                            router.refresh();
                          }
                        }}
                      >
                        Vote
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Anonymous Suggestion Box Column */}
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <MessageSquarePlus className="h-4 w-4 text-brand-blue" />
              Anonymous Suggestion Box
            </h2>
            {data.canRespondSuggestions ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={clustering}
                onClick={async () => {
                  setClustering(true);
                  try {
                    const res = await clusterSuggestionsAiAction();
                    if (res.ok) setClusters({ aiGenerated: res.aiGenerated, items: res.clusters });
                  } finally {
                    setClustering(false);
                  }
                }}
              >
                {clustering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Cluster Themes
              </Button>
            ) : null}
          </div>

          {clusters ? (
            <Card className="border-brand-blue/40">
              <CardHeader className="py-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  Suggestion Clusters{" "}
                  {clusters.aiGenerated ? <Badge variant="info">AI-generated</Badge> : null}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {clusters.items.map((c, idx) => (
                  <div key={idx} className="rounded-lg border border-border p-2.5">
                    <p className="font-semibold">
                      {c.theme} ({c.count})
                    </p>
                    <p className="text-muted-foreground">{c.summary}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Submit Anonymous Suggestion</CardTitle>
              <CardDescription>
                Your identity is never stored with the suggestion.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSubmittingSug(true);
                  try {
                    const res = await submitAnonymousSuggestionAction({
                      targetGroup: sugTarget,
                      title: sugTitle,
                      body: sugBody,
                    });
                    if (!res.ok) toast.error(res.error);
                    else {
                      toast.success("Anonymous suggestion submitted!");
                      setSugTitle("");
                      setSugBody("");
                      router.refresh();
                    }
                  } finally {
                    setSubmittingSug(false);
                  }
                }}
                className="space-y-2.5"
              >
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={sugTarget}
                    onChange={(e) =>
                      setSugTarget(e.target.value as "admin" | "mess" | "department" | "hostel")
                    }
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="mess">Mess Committee</option>
                    <option value="admin">Administration</option>
                    <option value="department">Department</option>
                    <option value="hostel">Hostel Committee</option>
                  </select>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Suggestion title"
                    value={sugTitle}
                    onChange={(e) => setSugTitle(e.target.value)}
                    required
                  />
                </div>
                <Textarea
                  rows={2}
                  placeholder="Describe your improvement idea..."
                  value={sugBody}
                  onChange={(e) => setSugBody(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" variant="brand" disabled={submittingSug}>
                  Submit Anonymously
                </Button>
              </form>
            </CardContent>
          </Card>

          {data.suggestions.map((s) => (
            <Card key={s.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline" className="capitalize">
                    To: {s.targetGroup}
                  </Badge>
                  <Badge variant={s.status === "implemented" ? "success" : "secondary"}>
                    {s.status.replace("_", " ")}
                  </Badge>
                </div>
                <CardTitle className="text-sm">{s.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="text-muted-foreground">{s.body}</p>
                {s.officialResponse ? (
                  <p className="rounded bg-secondary/60 p-2 text-foreground">
                    <strong>Official Response:</strong> {s.officialResponse}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={s.hasUpvoted}
                    onClick={async () => {
                      const res = await upvoteSuggestionAction(s.id);
                      if (res.ok) router.refresh();
                    }}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{s.upvoteCount}</span>
                  </Button>
                  {data.canRespondSuggestions ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const resp = window.prompt("Official public response:");
                        if (!resp) return;
                        await respondSuggestionAction({
                          suggestionId: s.id,
                          status: "under_consideration",
                          officialResponse: resp,
                        });
                        toast.success("Official response published.");
                        router.refresh();
                      }}
                    >
                      Post Official Response
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
