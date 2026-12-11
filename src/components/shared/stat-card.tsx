import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  trend?: {
    label: string;
    tone: "positive" | "negative" | "neutral";
  };
  icon?: LucideIcon;
  tone?: "default" | "info" | "success" | "warning" | "danger";
  className?: string;
}

const TONE_ICON_STYLES: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "bg-secondary text-foreground",
  info: "bg-blue-50 text-brand-blue dark:bg-blue-950/60 dark:text-blue-300",
  success: "bg-emerald-50 text-success dark:bg-emerald-950/60 dark:text-emerald-300",
  warning: "bg-amber-50 text-warning dark:bg-amber-950/60 dark:text-amber-300",
  danger: "bg-red-50 text-destructive dark:bg-red-950/60 dark:text-red-300",
};

const TREND_STYLES = {
  positive: "text-success",
  negative: "text-destructive",
  neutral: "text-muted-foreground",
};

export function StatCard({
  label,
  value,
  helperText,
  trend,
  icon: Icon,
  tone = "default",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("transition-colors", className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              {value}
            </p>
          </div>
          {Icon ? (
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                TONE_ICON_STYLES[tone]
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
          ) : null}
        </div>
        {helperText || trend ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            {helperText ? (
              <span className="text-muted-foreground">{helperText}</span>
            ) : (
              <span />
            )}
            {trend ? (
              <span className={cn("font-medium", TREND_STYLES[trend.tone])}>
                {trend.label}
              </span>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
