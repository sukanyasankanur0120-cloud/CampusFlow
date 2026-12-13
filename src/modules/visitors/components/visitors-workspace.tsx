"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QRDisplay } from "@/components/shared/qr-display";
import { QRScanner } from "@/components/shared/qr-scanner";
import type { UserRole } from "@/types/domain";
import type { VisitorsWorkspaceData } from "../queries";
import {
  recordVisitorGateAction,
  registerVisitorPassAction,
  respondWalkInVisitorAction,
  toggleVisitorBlacklistAction,
} from "../actions";

interface VisitorsWorkspaceProps {
  userId: string;
  role: UserRole;
  data: VisitorsWorkspaceData;
}

export function VisitorsWorkspace({ userId, role, data }: VisitorsWorkspaceProps) {
  const router = useRouter();
  const isSecurityOrAdmin = role === "security" || role === "admin";

  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [vehicleNumber, setVehicleNumber] = React.useState("");
  const [hostId, setHostId] = React.useState(userId);
  const [expectedStart, setExpectedStart] = React.useState("");
  const [expectedEnd, setExpectedEnd] = React.useState("");
  const [passType, setPassType] = React.useState<"pre_registered" | "walk_in">(
    role === "security" ? "walk_in" : "pre_registered"
  );
  const [submitting, setSubmitting] = React.useState(false);

  const [scanToken, setScanToken] = React.useState("");
  const [scanning, setScanning] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0014 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0014_visitor_management.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to enable
            Visitor Management tables.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const currentlyInside = data.passes.filter((p) => p.status === "checked_in");

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await registerVisitorPassAction({
        fullName,
        phone,
        purpose,
        hostId: isSecurityOrAdmin ? hostId : userId,
        vehicleNumber: vehicleNumber || undefined,
        expectedStart,
        expectedEnd,
        passType,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Visitor pass generated!");
      setFullName("");
      setPhone("");
      setPurpose("");
      setVehicleNumber("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGate(qrOrPassId: string, action: "entry" | "exit") {
    setScanning(true);
    try {
      const res = await recordVisitorGateAction({ qrOrPassId, action });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        action === "entry"
          ? `Checked in ${res.visitorName}. Host notified.`
          : `Checked out ${res.visitorName}.`
      );
      setScanToken("");
      router.refresh();
    } finally {
      setScanning(false);
    }
  }

  async function handleRespond(passId: string, decision: "approved" | "denied") {
    const res = await respondWalkInVisitorAction({ passId, decision });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Walk-in visitor ${decision}.`);
    router.refresh();
  }

  async function handleBlacklist(visitorId: string, blacklisted: boolean) {
    const reason = blacklisted
      ? window.prompt("Enter blacklist reason (audit logged):") ?? "Admin restriction"
      : undefined;
    const res = await toggleVisitorBlacklistAction({ visitorId, blacklisted, reason });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(blacklisted ? "Visitor blacklisted." : "Visitor removed from blacklist.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCheck className="h-4 w-4 text-brand-blue" />
              {role === "security" ? "Register Walk-in / Pre-reg Visitor" : "Pre-Register a Campus Visitor"}
            </CardTitle>
            <CardDescription>
              Generates a time-windowed QR pass. Walk-in visitors notify their host for in-app approval.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Visitor full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                <Input
                  placeholder="Purpose of visit"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  required
                />
                <Input
                  placeholder="Vehicle number (optional)"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                />
              </div>
              {isSecurityOrAdmin ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Campus Host</Label>
                    <select
                      value={hostId}
                      onChange={(e) => setHostId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {data.hosts.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.fullName} ({h.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Pass Mode</Label>
                    <select
                      value={passType}
                      onChange={(e) => setPassType(e.target.value as "pre_registered" | "walk_in")}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="pre_registered">Pre-Registered</option>
                      <option value="walk_in">Walk-in (Requires Host Approval)</option>
                    </select>
                  </div>
                </div>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  type="datetime-local"
                  value={expectedStart}
                  onChange={(e) => setExpectedStart(e.target.value)}
                  required
                />
                <Input
                  type="datetime-local"
                  value={expectedEnd}
                  onChange={(e) => setExpectedEnd(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="brand" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Issue Visitor Pass
                </Button>
                {isSecurityOrAdmin ? (
                  <Button type="button" variant="outline" asChild>
                    <a href="/api/visitors/export">
                      <Download className="h-4 w-4" />
                      Export CSV
                    </a>
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        {isSecurityOrAdmin ? (
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-base">
                Gate Visitor Scanner · Currently Inside ({currentlyInside.length})
              </CardTitle>
              <CardDescription>
                Scan visitor QR pass to validate expected window, blacklist status, and record entry/exit.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <QRScanner
                elementId="campusflow-visitor-scanner"
                idleLabel="Scan visitor QR pass (cfvis_...)"
                onScan={(text) => {
                  setScanToken(text);
                  void handleGate(text, "entry");
                }}
              />
              <div className="flex gap-2 border-t border-border pt-3">
                <Input
                  value={scanToken}
                  onChange={(e) => setScanToken(e.target.value)}
                  placeholder="Paste cfvis_... visitor token"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="brand"
                  disabled={scanning || !scanToken.trim()}
                  onClick={() => void handleGate(scanToken, "entry")}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Entry
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={scanning || !scanToken.trim()}
                  onClick={() => void handleGate(scanToken, "exit")}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Exit
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-base">Currently Inside Campus</CardTitle>
              <CardDescription>Your active visitors currently checked in on campus.</CardDescription>
            </CardHeader>
            <CardContent>
              {currentlyInside.length === 0 ? (
                <p className="text-sm text-muted-foreground">No active visitors checked in right now.</p>
              ) : (
                <div className="space-y-2">
                  {currentlyInside.map((p) => (
                    <div key={p.id} className="rounded-lg border border-border p-3 text-sm">
                      <p className="font-semibold">{p.visitorName}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.purpose} · {p.visitorPhone}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Visitor Passes Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Visitor Passes &amp; Walk-in Approvals</CardTitle>
        </CardHeader>
        <CardContent>
          {data.passes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visitor passes yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {data.passes.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{p.visitorName}</span>
                      <span className="font-mono text-xs text-muted-foreground">{p.visitorPhone}</span>
                      <Badge
                        variant={
                          p.status === "checked_in"
                            ? "success"
                            : p.status === "denied"
                              ? "danger"
                              : "secondary"
                        }
                      >
                        {p.status}
                      </Badge>
                      {p.isBlacklisted ? <Badge variant="danger">Blacklisted</Badge> : null}
                      {p.hostApprovalStatus === "pending" ? (
                        <Badge variant="warning">Awaiting Host Approval</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Host: {p.hostName} · {p.purpose}
                      {p.vehicleNumber ? ` · Vehicle ${p.vehicleNumber}` : ""}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Window: {new Date(p.expectedStart).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} →{" "}
                      {new Date(p.expectedEnd).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {p.hostApprovalStatus === "pending" && (p.hostId === userId || role === "admin") ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={() => void handleRespond(p.id, "approved")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => void handleRespond(p.id, "denied")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Deny
                        </Button>
                      </>
                    ) : null}
                    {isSecurityOrAdmin && p.status === "scheduled" && p.hostApprovalStatus === "approved" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="brand"
                        onClick={() => void handleGate(p.id, "entry")}
                      >
                        Check In
                      </Button>
                    ) : null}
                    {isSecurityOrAdmin && p.status === "checked_in" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleGate(p.id, "exit")}
                      >
                        Check Out
                      </Button>
                    ) : null}
                    {role === "admin" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleBlacklist(p.visitorId, !p.isBlacklisted)}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {p.isBlacklisted ? "Unblacklist" : "Blacklist"}
                      </Button>
                    ) : null}
                    {p.qrDataUrl ? (
                      <QRDisplay dataUrl={p.qrDataUrl} size="sm" />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
