"use client";

import * as React from "react";
import { Search, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Json } from "@/types/database";

export interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_name: string;
  old_data: Json | null;
  new_data: Json | null;
  created_at: string;
}

export function AdminAuditClient({ logs }: { logs: AuditLogRow[] }) {
  const [search, setSearch] = React.useState("");
  const [entityFilter, setEntityFilter] = React.useState("__all__");

  const entityTypes = React.useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity_type))).sort(),
    [logs]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== "__all__" && l.entity_type !== entityFilter) return false;
      if (q) {
        const hay =
          `${l.action} ${l.entity_type} ${l.actor_name} ${JSON.stringify(l.new_data ?? {})}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entityFilter, logs, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, actor, or payload..."
            className="pl-9"
          />
        </div>
        <div className="w-48">
          <Select value={entityFilter} onValueChange={setEntityFilter}>
            <SelectTrigger aria-label="Filter by entity type">
              <SelectValue placeholder="Entity type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Entities</SelectItem>
              {entityTypes.map((et) => (
                <SelectItem key={et} value={et}>
                  {et}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No audit entries found"
          description="Immutable administrative actions appear here automatically."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Change Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="align-top hover:bg-secondary/30">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                      {new Date(entry.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {entry.actor_name}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-brand-blue">
                      {entry.action}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="text-[10px]">
                        {entry.entity_type}
                      </Badge>
                    </td>
                    <td className="max-w-md px-4 py-3">
                      <pre className="max-h-24 overflow-auto rounded bg-secondary/60 p-2 font-mono text-[11px] text-muted-foreground">
                        {JSON.stringify(
                          entry.old_data
                            ? { old: entry.old_data, new: entry.new_data }
                            : entry.new_data ?? {},
                          null,
                          2
                        )}
                      </pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
