"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QRDisplay } from "@/components/shared/qr-display";
import type { UserRole } from "@/types/domain";
import type { GatePassWorkspaceData } from "../queries";
import {
  actOnPermissionStepAction,
  cancelPermissionRequestAction,
  submitPermissionRequestAction,
} from "../actions";

interface GatePassWorkspaceProps {
  userId: string;
  role: UserRole;
  data: GatePassWorkspaceData;
}

export function GatePassWorkspace({ userId, role, data }: GatePassWorkspaceProps) {
  const router = useRouter();
  const [requestTypeId, setRequestTypeId] = React.useState(data.requestTypes[0]?.id ?? "");
  const [reason, setReason] = React.useState("");
  const [startsAt, setStartsAt] = React.useState("");
  const [endsAt, setEndsAt] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0013 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0013_permissions_gate_pass.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor to enable
            Permission Workflows &amp; QR Gate Pass tables.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await submitPermissionRequestAction({
        requestTypeId,
        reason,
        startsAt,
        endsAt,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Submitted request ${res.requestCode}.`);
      setReason("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAct(requestId: string, decision: "approved" | "rejected") {
    const comment =
      decision === "rejected"
        ? window.prompt("Enter rejection reason:") ?? ""
        : window.prompt("Optional approval note:") ?? "";
    const res = await actOnPermissionStepAction({ requestId, decision, comment });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Step ${decision}.`);
    router.refresh();
  }

  async function handleCancel(requestId: string) {
    const res = await cancelPermissionRequestAction(requestId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Permission request cancelled.");
    router.refresh();
  }

  const isApprover = ["faculty", "warden", "admin"].includes(role);

  return (
    <div className="space-y-6">
      {role === "student" || role === "admin" ? (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-4 w-4 text-brand-blue" />
              New Permission / Gate Pass Request
            </CardTitle>
            <CardDescription>
              Submit leave, hostel gate pass (outing), no-dues, or official letter requests through the configured approval chain.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Request Type</Label>
                  <select
                    value={requestTypeId}
                    onChange={(e) => setRequestTypeId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    required
                  >
                    {data.requestTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.label} ({rt.chainRoles.join(" → ")})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Valid From</Label>
                  <Input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Valid Until</Label>
                  <Input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Textarea
                rows={2}
                placeholder="Reason, destination, and contact notes..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
              <Button type="submit" variant="brand" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit Request
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Requests & Approval Queue */}
      <div className="space-y-4">
        {data.requests.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No permission requests found.
            </CardContent>
          </Card>
        ) : (
          data.requests.map((req) => {
            const activeStep = req.steps.find((s) => s.stepOrder === req.currentStepOrder);
            const canActNow =
              isApprover &&
              ["pending", "in_review"].includes(req.status) &&
              activeStep &&
              (role === "admin" || role === activeStep.approverRole);

            return (
              <Card key={req.id} className="break-inside-avoid">
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {req.requestCode}
                      </span>
                      <Badge variant="outline">{req.typeLabel}</Badge>
                      <Badge
                        variant={
                          req.status === "approved"
                            ? "success"
                            : req.status === "rejected" || req.status === "cancelled"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {req.requesterName}{" "}
                      {req.requesterRollId ? (
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          ({req.requesterRollId})
                        </span>
                      ) : null}
                    </CardTitle>
                    <CardDescription>
                      {new Date(req.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} → {new Date(req.endsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2 print:hidden">
                    {req.status === "approved" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => window.print()}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print Approved Pass
                      </Button>
                    ) : null}
                    {canActNow ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={() => void handleAct(req.id, "approved")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Step
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => void handleAct(req.id, "rejected")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {req.requesterId === userId && ["pending", "in_review"].includes(req.status) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleCancel(req.id)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-foreground">{req.reason}</p>

                  {/* Approval Chain Timeline */}
                  <div className="flex flex-wrap gap-2">
                    {req.steps.map((st) => (
                      <div
                        key={st.id}
                        className="rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs"
                      >
                        <span className="font-semibold capitalize">
                          Step {st.stepOrder}: {st.approverRole}
                        </span>{" "}
                        — <span className="capitalize">{st.status}</span>
                        {st.actorName ? ` (${st.actorName})` : ""}
                        {st.comment ? ` · "${st.comment}"` : ""}
                      </div>
                    ))}
                  </div>

                  {/* Signed QR Gate Pass */}
                  {req.gatePassQrDataUrl ? (
                    <div className="flex justify-center pt-2">
                      <QRDisplay
                        dataUrl={req.gatePassQrDataUrl}
                        label={`Approved Gate Pass — ${req.requestCode}`}
                        sublabel={`Valid until ${new Date(req.endsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`}
                        size="md"
                      />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
