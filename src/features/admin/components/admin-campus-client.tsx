"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Clock, Loader2, MapPin, Plus, QrCode, Save } from "lucide-react";
import { toast } from "sonner";
import {
  saveDepartmentAction,
  saveLocationAction,
  updateCategoryRoutingAction,
  updatePrioritySlaPolicyAction,
} from "@/features/admin/actions";
import type { PrioritySlaHours } from "@/lib/workflow/state-machine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormField } from "@/components/shared/form-field";
import type { ComplaintCategory, LocationType } from "@/types/domain";
import { cn } from "@/lib/utils";

interface DeptRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  contact_email: string | null;
  is_active: boolean;
}

interface LocRow {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
  type: LocationType;
  department_id: string | null;
  is_active: boolean;
  hasActiveQr: boolean;
}

interface CatRow {
  slug: ComplaintCategory;
  label: string;
  default_department_id: string | null;
  default_sla_hours: number;
  is_active: boolean;
}

interface AdminCampusClientProps {
  departments: DeptRow[];
  locations: LocRow[];
  categories: CatRow[];
  prioritySla: PrioritySlaHours;
}

export function AdminCampusClient({
  departments,
  locations,
  categories,
  prioritySla: initialSla,
}: AdminCampusClientProps) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"departments" | "locations" | "routing">(
    "departments"
  );
  const [busy, setBusy] = React.useState(false);

  // New Department form
  const [deptCode, setDeptCode] = React.useState("");
  const [deptName, setDeptName] = React.useState("");
  const [deptEmail, setDeptEmail] = React.useState("");

  // New Location form
  const [locCode, setLocCode] = React.useState("");
  const [locName, setLocName] = React.useState("");
  const [locBuilding, setLocBuilding] = React.useState("");
  const [locFloor, setLocFloor] = React.useState("");
  const [locRoom, setLocRoom] = React.useState("");
  const [locType, setLocType] = React.useState<LocationType>("classroom");
  const [locDeptId, setLocDeptId] = React.useState("");

  // Priority SLA form
  const [sla, setSla] = React.useState<PrioritySlaHours>(initialSla);

  // Category edits state
  const [catState, setCatState] = React.useState<Record<string, CatRow>>(() =>
    Object.fromEntries(categories.map((c) => [c.slug, c]))
  );

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await saveDepartmentAction({
        code: deptCode,
        name: deptName,
        contactEmail: deptEmail,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to save department.");
        return;
      }
      setDeptCode("");
      setDeptName("");
      setDeptEmail("");
      toast.success("Department created.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await saveLocationAction({
        code: locCode,
        name: locName,
        building: locBuilding,
        floor: locFloor,
        room: locRoom,
        type: locType,
        departmentId: locDeptId || null,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to create location.");
        return;
      }
      setLocCode("");
      setLocName("");
      setLocBuilding("");
      setLocFloor("");
      setLocRoom("");
      toast.success("Campus location added.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePrioritySla = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updatePrioritySlaPolicyAction(sla);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to save SLA hours.");
        return;
      }
      toast.success("Priority SLA hours saved and audit logged.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (slug: ComplaintCategory) => {
    const row = catState[slug];
    if (!row) return;
    setBusy(true);
    try {
      const res = await updateCategoryRoutingAction({
        slug: row.slug,
        label: row.label,
        defaultDepartmentId: row.default_department_id,
        defaultSlaHours: row.default_sla_hours,
        isActive: row.is_active,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to update category.");
        return;
      }
      toast.success(`Updated routing for ${row.label}.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {[
          { id: "departments", label: `Departments (${departments.length})`, icon: Building2 },
          { id: "locations", label: `Locations (${locations.length})`, icon: MapPin },
          { id: "routing", label: "Auto-Routing & SLA Policy", icon: Clock },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer",
                active
                  ? "bg-brand-blue text-white"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Departments */}
      {tab === "departments" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-base">Add Department</CardTitle>
              <CardDescription>
                Create an academic or operational unit for ticket routing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateDepartment} className="space-y-3">
                <FormField id="d-code" label="Code" required>
                  <Input
                    id="d-code"
                    placeholder="e.g. MECH"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="d-name" label="Department Name" required>
                  <Input
                    id="d-name"
                    placeholder="Mechanical Engineering"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="d-email" label="Contact Email">
                  <Input
                    id="d-email"
                    type="email"
                    placeholder="mech-ops@campusflow.edu"
                    value={deptEmail}
                    onChange={(e) => setDeptEmail(e.target.value)}
                  />
                </FormField>
                <Button type="submit" variant="brand" className="w-full" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Add Department
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader>
              <CardTitle className="text-base">Campus Departments</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border rounded-xl border border-border">
                {departments.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {d.code}
                        </Badge>
                        <span className="font-medium text-foreground">{d.name}</span>
                      </div>
                      {d.contact_email ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {d.contact_email}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant={d.is_active ? "success" : "secondary"}>
                      {d.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Tab 2: Locations */}
      {tab === "locations" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-base">Add Campus Location</CardTitle>
              <CardDescription>
                Add a room, lab, hostel wing, or facility — then generate its QR poster.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateLocation} className="space-y-3">
                <FormField id="l-code" label="Location Code" required>
                  <Input
                    id="l-code"
                    placeholder="AB3-F1-LAB02"
                    value={locCode}
                    onChange={(e) => setLocCode(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="l-name" label="Location Name" required>
                  <Input
                    id="l-name"
                    placeholder="Robotics & Control Lab"
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-2.5">
                  <FormField id="l-bldg" label="Building" required>
                    <Input
                      id="l-bldg"
                      placeholder="Academic Block 3"
                      value={locBuilding}
                      onChange={(e) => setLocBuilding(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="l-floor" label="Floor" required>
                    <Input
                      id="l-floor"
                      placeholder="1st Floor"
                      value={locFloor}
                      onChange={(e) => setLocFloor(e.target.value)}
                      required
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <FormField id="l-room" label="Room" required>
                    <Input
                      id="l-room"
                      placeholder="LAB-302"
                      value={locRoom}
                      onChange={(e) => setLocRoom(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="l-type" label="Type" required>
                    <Select
                      value={locType}
                      onValueChange={(v) => setLocType(v as LocationType)}
                    >
                      <SelectTrigger id="l-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "classroom",
                          "lab",
                          "hostel",
                          "library",
                          "canteen",
                          "washroom",
                          "parking",
                          "auditorium",
                          "office",
                          "corridor",
                          "sports",
                          "other",
                        ].map((t) => (
                          <SelectItem key={t} value={t} className="capitalize">
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <FormField id="l-dept" label="Owning Department">
                  <Select value={locDeptId} onValueChange={setLocDeptId}>
                    <SelectTrigger id="l-dept">
                      <SelectValue placeholder="Optional department" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <Button type="submit" variant="brand" className="w-full" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Add Location
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Campus Locations</CardTitle>
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/qr">
                  <QrCode className="h-3.5 w-3.5" />
                  Manage QR Posters
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="max-h-[34rem] divide-y divide-border overflow-y-auto rounded-xl border border-border">
                {locations.map((loc) => (
                  <div
                    key={loc.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {loc.code}
                        </Badge>
                        <span className="font-medium text-foreground">{loc.name}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {loc.building} &middot; {loc.floor} &middot; {loc.room} ({loc.type})
                      </p>
                    </div>
                    <Badge variant={loc.hasActiveQr ? "success" : "warning"}>
                      {loc.hasActiveQr ? "QR Linked" : "No Active QR"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Tab 3: Auto-Routing & Priority SLA Policy */}
      {tab === "routing" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">SLA Target Hours by Priority</CardTitle>
              <CardDescription>
                Applies immediately to all newly submitted complaints and updates SLA breach
                calculations.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSavePrioritySla}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end"
              >
                {(["critical", "high", "medium", "low"] as const).map((p) => (
                  <FormField
                    key={p}
                    id={`sla-${p}`}
                    label={`${p.charAt(0).toUpperCase() + p.slice(1)} (hours)`}
                    required
                  >
                    <Input
                      id={`sla-${p}`}
                      type="number"
                      min={1}
                      max={720}
                      value={sla[p]}
                      onChange={(e) =>
                        setSla((prev) => ({ ...prev, [p]: Number(e.target.value) }))
                      }
                    />
                  </FormField>
                ))}
                <Button type="submit" variant="brand" disabled={busy}>
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save SLA Policy
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Category &rarr; Department Auto-Routing
              </CardTitle>
              <CardDescription>
                Configure default routing department and category SLA cap for each complaint
                category.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border rounded-xl border border-border">
                {categories.map((c) => {
                  const row = catState[c.slug] ?? c;
                  return (
                    <div
                      key={c.slug}
                      className="grid gap-3 p-3.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-3">
                        <p className="text-sm font-medium text-foreground">{row.label}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {row.slug}
                        </p>
                      </div>
                      <div className="sm:col-span-5">
                        <Select
                          value={row.default_department_id ?? "__none__"}
                          onValueChange={(v) =>
                            setCatState((prev) => ({
                              ...prev,
                              [c.slug]: {
                                ...row,
                                default_department_id: v === "__none__" ? null : v,
                              },
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Default department" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Use location department</SelectItem>
                            {departments.map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.name} ({d.code})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min={1}
                          max={720}
                          value={row.default_sla_hours}
                          aria-label={`${row.label} default SLA hours`}
                          onChange={(e) =>
                            setCatState((prev) => ({
                              ...prev,
                              [c.slug]: {
                                ...row,
                                default_sla_hours: Number(e.target.value),
                              },
                            }))
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleSaveCategory(c.slug)}
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
