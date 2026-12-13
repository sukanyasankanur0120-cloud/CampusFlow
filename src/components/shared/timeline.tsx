import * as React from "react";
import { cn } from "@/lib/utils";

export interface TimelineItem {
  id: string;
  title: string;
  actor?: string;
  timestamp: string;
  description?: string | null;
  tone?: "default" | "success" | "warning" | "danger";
}

const DOT_STYLES = {
  default: "bg-brand-blue",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

export function Timeline({
  items,
  className,
}: {
  items: TimelineItem[];
  className?: string;
}) {
  return (
    <ol className={cn("relative space-y-5 border-l-2 border-border pl-5", className)}>
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            className={cn(
              "absolute -left-[27px] top-1 flex h-3 w-3 rounded-full border-2 border-card",
              DOT_STYLES[item.tone ?? "default"]
            )}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-foreground">{item.title}</span>
            {item.actor ? (
              <span className="text-[11px] text-muted-foreground">by {item.actor}</span>
            ) : null}
            <span className="text-[11px] tabular-nums text-muted-foreground">
              &middot; {item.timestamp}
            </span>
          </div>
          {item.description ? (
            <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
