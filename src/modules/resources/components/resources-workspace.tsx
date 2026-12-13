"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bookmark, BookOpen, CheckCircle2, ExternalLink, Loader2, Plus, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ResourcesWorkspaceData } from "../queries";
import {
  createStudyResourceAction,
  reviewStudyResourceAction,
  toggleResourceBookmarkAction,
} from "../actions";

export function ResourcesWorkspace({ data }: { data: ResourcesWorkspaceData }) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [subject, setSubject] = React.useState("DBMS");
  const [semester, setSemester] = React.useState("Sem 5");
  const [resourceType, setResourceType] = React.useState<"notes" | "pyq" | "lab_manual" | "slides">("notes");
  const [description, setDescription] = React.useState("");
  const [fileUrl, setFileUrl] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0020 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0020_study_resources.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to activate
            Study Resources Hub.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const filtered = data.resources.filter(
    (r) =>
      !search.trim() ||
      `${r.title} ${r.subject} ${r.semester} ${r.aiTags.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4 text-brand-blue" />
            Upload Notes or PYQ Resource
          </CardTitle>
          <CardDescription>
            Gemini extracts a suggested summary and topic tags on upload. Student uploads require faculty/admin approval before publishing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await createStudyResourceAction({
                  title,
                  subject,
                  semester,
                  resourceType,
                  description,
                  fileUrl,
                });
                if (!res.ok) toast.error(res.error);
                else {
                  toast.success(
                    res.approved
                      ? "Study resource published!"
                      : "Uploaded and queued for faculty approval."
                  );
                  setTitle("");
                  setDescription("");
                  setFileUrl("");
                  router.refresh();
                }
              } finally {
                setSubmitting(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid gap-2 sm:grid-cols-3">
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" required />
              <Input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Semester" required />
              <select
                value={resourceType}
                onChange={(e) =>
                  setResourceType(e.target.value as "notes" | "pyq" | "lab_manual" | "slides")
                }
                className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="notes">Lecture Notes</option>
                <option value="pyq">Previous Year Questions (PYQ)</option>
                <option value="lab_manual">Lab Manual</option>
                <option value="slides">Slides</option>
              </select>
            </div>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Resource title" required />
            <Input value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} placeholder="PDF / document URL (https://...)" required />
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Topics covered..." />
            <Button type="submit" variant="brand" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Upload Resource
            </Button>
          </form>
        </CardContent>
      </Card>

      <Input
        placeholder="Filter by subject, semester, or topic tag..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="outline">
                  {r.subject} · {r.semester} · {r.resourceType.toUpperCase()}
                </Badge>
                <Badge variant={r.approvalStatus === "approved" ? "success" : "warning"}>
                  {r.approvalStatus}
                </Badge>
              </div>
              <CardTitle className="text-base">{r.title}</CardTitle>
              <CardDescription>Uploaded by {r.uploaderName}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {r.aiSummary ? (
                <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
                  <div className="mb-1 flex items-center gap-1.5">
                    <span className="font-semibold text-foreground">Summary</span>
                    {r.aiGenerated ? <Badge variant="info">AI-generated</Badge> : null}
                  </div>
                  <p className="text-muted-foreground">{r.aiSummary}</p>
                </div>
              ) : null}
              {r.aiTags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {r.aiTags.map((t) => (
                    <Badge key={t} variant="secondary">
                      #{t}
                    </Badge>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="brand" asChild>
                  <a href={r.fileUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open File
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await toggleResourceBookmarkAction(r.id);
                    router.refresh();
                  }}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  {r.isBookmarked ? "Bookmarked" : "Bookmark"}
                </Button>
                {data.canApprove && r.approvalStatus === "pending" ? (
                  <>
                    <Button
                      size="sm"
                      variant="brand"
                      onClick={async () => {
                        await reviewStudyResourceAction({ resourceId: r.id, decision: "approved" });
                        toast.success("Resource approved.");
                        router.refresh();
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        await reviewStudyResourceAction({ resourceId: r.id, decision: "rejected" });
                        router.refresh();
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
