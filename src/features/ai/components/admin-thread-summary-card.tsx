"use client";

import * as React from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { aiSummarizeComplaintAction } from "@/features/ai/actions";
import type { AiThreadSummary } from "@/lib/ai/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminThreadSummaryCard({ complaintId }: { complaintId: string }) {
  const [loading, setLoading] = React.useState(false);
  const [summary, setSummary] = React.useState<AiThreadSummary | null>(null);
  const [aiGenerated, setAiGenerated] = React.useState(false);

  const handleSummarize = async () => {
    setLoading(true);
    try {
      const res = await aiSummarizeComplaintAction(complaintId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setSummary(res.summary);
      setAiGenerated(res.aiGenerated);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-brand-blue" />
            AI Thread Summary
          </CardTitle>
          {summary ? (
            <Badge variant={aiGenerated ? "info" : "secondary"} className="text-[10px]">
              {aiGenerated ? "AI-Generated" : "Fallback"}
            </Badge>
          ) : null}
        </div>
        <CardDescription>
          Generate an operational digest of the description and comment history.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!summary ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={loading}
            onClick={() => void handleSummarize()}
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Summarizing thread...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Summarize Complaint Thread
              </>
            )}
          </Button>
        ) : (
          <div className="space-y-3 text-xs">
            <p className="leading-relaxed text-foreground">{summary.summary}</p>
            <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
              {summary.keyPoints.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
            <div className="rounded-lg bg-accent/50 p-2.5 text-foreground">
              <strong>Suggested Next Step:</strong> {summary.suggestedNextStep}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={loading}
              onClick={() => void handleSummarize()}
            >
              Refresh Summary
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
