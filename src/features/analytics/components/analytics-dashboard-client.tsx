"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  MapPin,
  Printer,
  RotateCcw,
  Sparkles,
  Star,
} from "lucide-react";
import type { AnalyticsPayload } from "@/server/analytics/queries";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PRIORITY_COLORS: Record<string, string> = {
  critical: "#DC2626",
  high: "#F59E0B",
  medium: "#3B82F6",
  low: "#64748B",
};

interface AnalyticsDashboardClientProps {
  data: AnalyticsPayload;
  basePath: "/admin/analytics" | "/faculty/analytics";
  isAdmin: boolean;
  aiAssistantSlot?: React.ReactNode;
}

export function AnalyticsDashboardClient({
  data,
  basePath,
  isAdmin,
  aiAssistantSlot,
}: AnalyticsDashboardClientProps) {
  const router = useRouter();
  const { bundle, filters, departments, locations } = data;

  const updateFilter = (patch: Partial<typeof filters>) => {
    const next = { ...filters, ...patch };
    const sp = new URLSearchParams();
    sp.set("range", next.range);
    sp.set("granularity", next.granularity);
    if (isAdmin && next.departmentId) sp.set("departmentId", next.departmentId);
    if (next.locationId) sp.set("locationId", next.locationId);
    router.push(`${basePath}?${sp.toString()}`);
  };

  const buildExportUrl = (type: "complaints" | "departments" | "staff" | "locations") => {
    const sp = new URLSearchParams();
    sp.set("type", type);
    sp.set("range", filters.range);
    sp.set("granularity", filters.granularity);
    if (isAdmin && filters.departmentId) sp.set("departmentId", filters.departmentId);
    if (filters.locationId) sp.set("locationId", filters.locationId);
    return `/api/analytics/export?${sp.toString()}`;
  };

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: "var(--card)",
    borderColor: "var(--border)",
    borderRadius: "0.75rem",
    color: "var(--foreground)",
    fontSize: "12px",
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            value={filters.range}
            onValueChange={(v) =>
              updateFilter({ range: v as typeof filters.range })
            }
          >
            <SelectTrigger aria-label="Date range">
              <SelectValue placeholder="Date range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 Days</SelectItem>
              <SelectItem value="30d">Last 30 Days</SelectItem>
              <SelectItem value="90d">Last 90 Days</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={filters.granularity}
            onValueChange={(v) =>
              updateFilter({ granularity: v as typeof filters.granularity })
            }
          >
            <SelectTrigger aria-label="Time granularity">
              <SelectValue placeholder="Granularity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily Buckets</SelectItem>
              <SelectItem value="weekly">Weekly Buckets</SelectItem>
              <SelectItem value="monthly">Monthly Buckets</SelectItem>
            </SelectContent>
          </Select>

          {isAdmin ? (
            <Select
              value={filters.departmentId ?? "__all__"}
              onValueChange={(v) =>
                updateFilter({ departmentId: v === "__all__" ? null : v })
              }
            >
              <SelectTrigger aria-label="Filter department">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Departments</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="flex h-10 items-center rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-muted-foreground">
              Scope: {departments[0]?.name ?? "Your Department"}
            </div>
          )}

          <Select
            value={filters.locationId ?? "__all__"}
            onValueChange={(v) =>
              updateFilter({ locationId: v === "__all__" ? null : v })
            }
          >
            <SelectTrigger aria-label="Filter location">
              <SelectValue placeholder="All Locations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Locations</SelectItem>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name} ({l.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={buildExportUrl("complaints")}>
                <Download className="h-3.5 w-3.5" />
                Complaints CSV
              </a>
            </Button>
            {isAdmin ? (
              <>
                <Button asChild variant="outline" size="sm">
                  <a href={buildExportUrl("departments")}>
                    <Download className="h-3.5 w-3.5" />
                    Departments CSV
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={buildExportUrl("staff")}>
                    <Download className="h-3.5 w-3.5" />
                    Staff CSV
                  </a>
                </Button>
              </>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <a href={buildExportUrl("locations")}>
                <Download className="h-3.5 w-3.5" />
                Locations CSV
              </a>
            </Button>
          </div>
          <Button type="button" variant="brand" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF Report
          </Button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <h2 className="text-xl font-bold">CampusFlow Operations Analytics Report</h2>
        <p className="text-xs text-slate-600">
          Window: {filters.range.toUpperCase()} &middot; Granularity: {filters.granularity} &middot;
          Generated: {new Date().toLocaleString("en-IN")}
        </p>
      </div>

      {/* Natural Language AI Analytics Assistant Slot (Admin only) */}
      {aiAssistantSlot ? <div className="print:hidden">{aiAssistantSlot}</div> : null}

      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Complaints"
          value={bundle.kpis.total}
          helperText={`${bundle.kpis.open} open · ${bundle.kpis.resolved} resolved`}
          icon={BarChart3}
          tone="info"
        />
        <StatCard
          label="SLA Compliance"
          value={
            bundle.kpis.slaCompliancePct !== null
              ? `${bundle.kpis.slaCompliancePct}%`
              : "—"
          }
          helperText="Resolved or open within target SLA"
          icon={CheckCircle2}
          tone={
            bundle.kpis.slaCompliancePct !== null && bundle.kpis.slaCompliancePct < 70
              ? "warning"
              : "success"
          }
        />
        <StatCard
          label="Avg Resolution Time"
          value={
            bundle.kpis.avgResolutionHours !== null
              ? `${bundle.kpis.avgResolutionHours}h`
              : "—"
          }
          helperText="Created to resolved average"
          icon={Clock}
        />
        <StatCard
          label="Reopen Rate"
          value={`${bundle.kpis.reopenRatePct}%`}
          helperText="Tickets reopened after resolution"
          icon={RotateCcw}
          tone={bundle.kpis.reopenRatePct > 15 ? "danger" : "default"}
        />
        <StatCard
          label="Avg Satisfaction"
          value={
            bundle.kpis.avgSatisfaction !== null
              ? `${bundle.kpis.avgSatisfaction} / 5`
              : "—"
          }
          helperText={`${bundle.kpis.feedbackCount} verified ratings`}
          icon={Star}
          tone="success"
        />
        <StatCard
          label="AI Triage Agreement"
          value={
            bundle.kpis.aiCategoryAccuracyPct !== null
              ? `${bundle.kpis.aiCategoryAccuracyPct}%`
              : "—"
          }
          helperText={`${bundle.kpis.aiTrackedCount} AI-assisted submissions`}
          icon={Sparkles}
          tone="info"
        />
      </div>

      {/* Recurring / Chronic Problems Alert Panel */}
      <Card className="border-amber-300/70 dark:border-amber-900">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Flame className="h-4 w-4 text-amber-500" />
                Recurring Problems &amp; Chronic Hotspots
              </CardTitle>
              <CardDescription>
                Location + category pairs with 3 or more complaints in the last 30 days
              </CardDescription>
            </div>
            <Badge variant={bundle.recurringProblems.length > 0 ? "warning" : "success"}>
              {bundle.recurringProblems.length} Chronic Flagged
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {bundle.recurringProblems.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No location + category combinations exceeded the chronic threshold (3+ in 30
              days) for the current filter scope.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {bundle.recurringProblems.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.locationName} &middot; {item.categoryLabel}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.building} ({item.room}) &middot;{" "}
                        <span className="font-mono">{item.locationCode}</span>
                      </p>
                    </div>
                    <Badge variant="danger">{item.count30d} in 30d</Badge>
                  </div>
                  <p className="mt-2 text-xs text-foreground">
                    <strong>Suggested Action:</strong> {item.suggestedAction}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Row 1: Complaints Over Time + Priority Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Complaints Over Time</CardTitle>
            <CardDescription>
              Total submissions vs resolved tickets ({filters.granularity})
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {bundle.overTime.length === 0 ? (
              <EmptyState
                title="No data in selected range"
                description="Expand your date range or clear filters."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bundle.overTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Submitted"
                    stroke="#3B82F6"
                    fill="#3B82F6"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="resolved"
                    name="Resolved / Closed"
                    stroke="#16A34A"
                    fill="#16A34A"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Priority Breakdown</CardTitle>
            <CardDescription>Distribution by severity level</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {bundle.kpis.total === 0 ? (
              <EmptyState title="No priority data" description="No matching complaints." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={bundle.priorityBreakdown}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {bundle.priorityBreakdown.map((entry) => (
                      <Cell
                        key={entry.priority}
                        fill={PRIORITY_COLORS[entry.priority] ?? "#3B82F6"}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Category Distribution + Status Distribution */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Category Distribution</CardTitle>
            <CardDescription>Volume by maintenance / IT category</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {bundle.categoryDistribution.length === 0 ? (
              <EmptyState title="No categories" description="No complaints in range." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bundle.categoryDistribution} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={130}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Complaints" fill="#3B82F6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Status Distribution</CardTitle>
            <CardDescription>Current lifecycle stage breakdown</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {bundle.statusDistribution.length === 0 ? (
              <EmptyState title="No status data" description="No complaints in range." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bundle.statusDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Tickets" fill="#101828" className="dark:fill-blue-400" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Backlog Aging + Satisfaction Trend */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Open Backlog Aging</CardTitle>
            <CardDescription>Age buckets for unresolved tickets (0-2d, 3-7d, 8-14d, 15d+)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bundle.backlogAging}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Open Tickets" radius={[6, 6, 0, 0]}>
                  {bundle.backlogAging.map((entry) => (
                    <Cell
                      key={entry.bucket}
                      fill={
                        entry.bucket === "15d+"
                          ? "#DC2626"
                          : entry.bucket === "8-14d"
                            ? "#F59E0B"
                            : entry.bucket === "3-7d"
                              ? "#3B82F6"
                              : "#16A34A"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Satisfaction Trend</CardTitle>
            <CardDescription>Average reporter feedback rating (1–5) over time</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {bundle.satisfactionTrend.length === 0 ? (
              <EmptyState
                title="No ratings in window"
                description="Feedback ratings submitted after resolution will plot here."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bundle.satisfactionTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis domain={[1, 5]} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="avgRating"
                    name="Avg Rating"
                    stroke="#16A34A"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 4: Peak Weekdays + Peak Hours */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Peak Reporting Weekdays</CardTitle>
            <CardDescription>Complaints submitted by day of week (UTC)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bundle.peakWeekdays}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Reports" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Peak Reporting Hours</CardTitle>
            <CardDescription>24-hour distribution of ticket submissions (UTC)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bundle.peakHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="hour" interval={2} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Reports" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Department Performance Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Department Performance</CardTitle>
          <CardDescription>
            Volume, average turnaround, SLA compliance %, and reopen rate by department
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Open</th>
                  <th className="px-4 py-3">Resolved</th>
                  <th className="px-4 py-3">Avg Resolution</th>
                  <th className="px-4 py-3">SLA Compliance</th>
                  <th className="px-4 py-3">Reopen Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bundle.departmentPerformance.map((d) => (
                  <tr key={d.departmentId}>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {d.name}{" "}
                      <span className="font-mono text-muted-foreground">({d.code})</span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{d.total}</td>
                    <td className="px-4 py-3 tabular-nums">{d.open}</td>
                    <td className="px-4 py-3 tabular-nums">{d.resolved}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {d.avgResolutionHours !== null ? `${d.avgResolutionHours}h` : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {d.slaCompliancePct !== null ? `${d.slaCompliancePct}%` : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{d.reopenRatePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Staff Performance + Location Heatmap Leaderboard */}
      <div className="grid gap-6 lg:grid-cols-2">
        {isAdmin ? (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Staff Performance</CardTitle>
              <CardDescription>Completed work orders, speed, and satisfaction</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-border bg-secondary/50 font-semibold uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5">Staff Member</th>
                      <th className="px-3.5 py-2.5">Active</th>
                      <th className="px-3.5 py-2.5">Done</th>
                      <th className="px-3.5 py-2.5">Avg Time</th>
                      <th className="px-3.5 py-2.5">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bundle.staffPerformance.map((s) => (
                      <tr key={s.staffId}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-foreground">{s.fullName}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {s.departmentName}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums">{s.activeAssigned}</td>
                        <td className="px-3.5 py-2.5 tabular-nums font-medium">{s.completed}</td>
                        <td className="px-3.5 py-2.5 tabular-nums">
                          {s.avgResolutionHours !== null ? `${s.avgResolutionHours}h` : "—"}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums">
                          {s.avgSatisfaction !== null ? `${s.avgSatisfaction} / 5` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card className={isAdmin ? "" : "lg:col-span-2"}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-brand-blue" />
              Location Hotspot Leaderboard
            </CardTitle>
            <CardDescription>Most complaint-prone campus spaces in selected period</CardDescription>
          </CardHeader>
          <CardContent>
            {bundle.locationLeaderboard.length === 0 ? (
              <p className="text-xs text-muted-foreground">No location hotspots in window.</p>
            ) : (
              <div className="space-y-2.5">
                {bundle.locationLeaderboard.map((loc, idx) => {
                  const maxCount = bundle.locationLeaderboard[0]?.total ?? 1;
                  const pct = Math.max(8, Math.round((loc.total / maxCount) * 100));
                  return (
                    <div key={loc.locationId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {idx + 1}. {loc.name}{" "}
                          <span className="text-muted-foreground">
                            ({loc.building}, {loc.room})
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-foreground">
                          {loc.total}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({loc.open} open &middot; {loc.topCategory})
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-brand-blue"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Warning note if zero complaints */}
      {bundle.kpis.total === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
          <AlertTriangle className="h-4 w-4" />
          <span>No complaints matched the active filter criteria.</span>
        </div>
      ) : null}
    </div>
  );
}
