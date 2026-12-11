import * as React from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ComplaintStatus } from "@/types/domain";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  ComplaintStatus,
  { label: string; variant: BadgeProps["variant"]; dotClass: string }
> = {
  submitted: { label: "Submitted", variant: "secondary", dotClass: "bg-slate-500" },
  under_review: { label: "Under Review", variant: "info", dotClass: "bg-blue-500" },
  assigned: { label: "Assigned", variant: "purple", dotClass: "bg-violet-500" },
  accepted: { label: "Accepted", variant: "info", dotClass: "bg-sky-500" },
  in_progress: { label: "In Progress", variant: "warning", dotClass: "bg-amber-500" },
  resolved: { label: "Resolved", variant: "success", dotClass: "bg-emerald-500" },
  verified: { label: "Verified", variant: "success", dotClass: "bg-emerald-600" },
  closed: { label: "Closed", variant: "outline", dotClass: "bg-slate-400" },
  rejected: { label: "Rejected", variant: "danger", dotClass: "bg-red-500" },
  reopened: { label: "Reopened", variant: "warning", dotClass: "bg-orange-500" },
};

interface StatusBadgeProps {
  status: ComplaintStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <Badge variant={meta.variant} className={cn("font-medium", className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}
