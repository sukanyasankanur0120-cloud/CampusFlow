import * as React from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ComplaintPriority } from "@/types/domain";
import { cn } from "@/lib/utils";

const PRIORITY_META: Record<
  ComplaintPriority,
  { label: string; variant: BadgeProps["variant"]; Icon: React.ComponentType<{ className?: string }> }
> = {
  low: { label: "Low", variant: "secondary", Icon: ArrowDown },
  medium: { label: "Medium", variant: "info", Icon: Minus },
  high: { label: "High", variant: "warning", Icon: ArrowUp },
  critical: { label: "Critical", variant: "danger", Icon: AlertTriangle },
};

interface PriorityBadgeProps {
  priority: ComplaintPriority;
  className?: string;
}

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  const { label, variant, Icon } = PRIORITY_META[priority];
  return (
    <Badge variant={variant} className={cn("font-medium", className)}>
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}
