"use client";

import * as React from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  askAnalyticsAssistantAction,
  type NlAnalyticsAnswer,
} from "@/features/ai/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const SAMPLE_QUESTIONS = [
  "Which hostel block had the most plumbing issues in the last 90 days?",
  "Which department has the lowest SLA compliance?",
  "Show overdue critical complaints",
  "Top staff performance leaderboard",
];

export function AdminNlAssistant() {
  const [question, setQuestion] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<NlAnalyticsAnswer | null>(null);

  const runQuery = async (promptText: string) => {
    if (!promptText.trim()) return;
    setLoading(true);
    try {
      const res = await askAnalyticsAssistantAction(promptText);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-brand-blue/30">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-brand-blue" />
              CampusFlow AI Analytics Assistant
            </CardTitle>
            <CardDescription>
              Ask operational questions in plain English. Queries execute strictly against
              whitelisted, parameterized templates (never raw SQL).
            </CardDescription>
          </div>
          <Badge variant="info">Gemini Server-Only &middot; Safe Whitelist</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runQuery(question);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder='e.g. "Which hostel block had the most plumbing issues last month?"'
            aria-label="Ask CampusFlow AI analytics assistant"
            disabled={loading}
          />
          <Button
            type="submit"
            variant="brand"
            disabled={loading || question.trim().length < 5}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Ask AI
          </Button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuestion(sample);
                void runQuery(sample);
              }}
              className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {result ? (
          <div className="space-y-4 rounded-xl border border-border bg-secondary/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant={result.aiGenerated ? "info" : "secondary"}>
                <Sparkles className="h-3 w-3" />
                {result.aiGenerated
                  ? "AI-Generated Query Plan"
                  : "Rule-Based Fallback Plan"}
              </Badge>
              <span className="font-mono text-[11px] text-muted-foreground">
                template: {result.template}
              </span>
            </div>

            <p className="text-sm font-medium text-foreground">{result.answerText}</p>
            <p className="text-xs text-muted-foreground">{result.explanation}</p>

            {result.chartData && result.chartData.length > 0 ? (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="value" fill="#3B82F6" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : null}

            {result.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-border bg-secondary/50 font-semibold text-muted-foreground">
                    <tr>
                      {result.columns.map((col) => (
                        <th key={col} className="px-3 py-2">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.rows.map((row, idx) => (
                      <tr key={idx}>
                        {result.columns.map((col) => (
                          <td key={col} className="px-3 py-2 tabular-nums">
                            {row[col] ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
