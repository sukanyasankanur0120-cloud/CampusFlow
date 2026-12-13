"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  GitMerge,
  Loader2,
  Save,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminUpdateComplaintAction,
  assignStaffToComplaintAction,
  mergeDuplicateComplaintAction,
  revealAnonymousReporterAction,
} from "@/features/admin/actions";
import type { StaffWorkloadItem } from "@/server/complaints/queries";
import {
  ALLOWED_STATUS_TRANSITIONS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  pickLeastBusyStaff,
} from "@/lib/workflow/state-machine";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/shared/form-field";
import type { ComplaintPriority, ComplaintStatus } from "@/types/domain";

interface AdminComplaintActionPanelProps {
  complaintId: string;
  currentStatus: ComplaintStatus;
  currentPriority: ComplaintPriority;
  currentStaffId: string | null;
  departmentId: string | null;
  isAnonymous: boolean;
  staffList: StaffWorkloadItem[];
  otherComplaints: Array<{ id: string; ticket_id: string; title: string }>;
}

export function AdminComplaintActionPanel({
  complaintId,
  currentStatus,
  currentPriority,
  currentStaffId,
  departmentId,
  isAnonymous,
  staffList,
  otherComplaints,
}: AdminComplaintActionPanelProps) {
  const router = useRouter();
  const [staffId, setStaffId] = React.useState(currentStaffId ?? "");
  const [priority, setPriority] = React.useState<ComplaintPriority>(currentPriority);
  const [nextStatus, setNextStatus] = React.useState<ComplaintStatus>(currentStatus);
  const [duplicateTarget, setDuplicateTarget] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  const [revealOpen, setRevealOpen] = React.useState(false);
  const [revealReason, setRevealReason] = React.useState("");
  const [revealedIdentity, setRevealedIdentity] = React.useState<{
    fullName: string;
    email: string;
    rollOrEmployeeId: string | null;
    role: string;
  } | null>(null);

  const suggestedStaff = React.useMemo(
    () => pickLeastBusyStaff(staffList, departmentId),
    [departmentId, staffList]
  );

  const handleRevealReporter = async () => {
    setBusy(true);
    try {
      const res = await revealAnonymousReporterAction({
        complaintId,
        reason: revealReason,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setRevealedIdentity(res.reporter);
      setRevealOpen(false);
      setRevealReason("");
      toast.success("Reporter identity revealed and permanently logged in audit_logs.");
    } finally {
      setBusy(false);
    }
  };

  const allowedNextStatuses = React.useMemo(() => {
    const validTargets = ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
    return [currentStatus, ...validTargets.filter((s) => s !== "rejected")];
  }, [currentStatus]);

  const handleAssign = async () => {
    if (!staffId) return;
    setBusy(true);
    try {
      const res = await assignStaffToComplaintAction({ complaintId, staffId });
      if (!res.ok) {
        toast.error(res.error ?? "Assignment failed.");
        return;
      }
      toast.success("Technician assigned and notified.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateMeta = async () => {
    setBusy(true);
    try {
      const res = await adminUpdateComplaintAction({
        complaintId,
        priority,
        status: nextStatus !== currentStatus ? nextStatus : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Update failed.");
        return;
      }
      toast.success("Complaint updated.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      const res = await adminUpdateComplaintAction({
        complaintId,
        status: "rejected",
        reason: rejectReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Rejection failed.");
        return;
      }
      setRejectOpen(false);
      setRejectReason("");
      toast.success("Complaint rejected and reporter notified.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleMergeDuplicate = async () => {
    if (!duplicateTarget) return;
    setBusy(true);
    try {
      const res = await mergeDuplicateComplaintAction({
        complaintId,
        duplicateOfId: duplicateTarget,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Merge failed.");
        return;
      }
      setDuplicateTarget("");
      toast.success("Marked as duplicate and closed.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card className="border-brand-blue/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Admin Triage &amp; Dispatch</CardTitle>
          <CardDescription>
            Assign staff (live workload shown), update priority/status, or merge duplicates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Staff Assignment */}
          <div className="space-y-2.5">
            <FormField id="admin-assign-staff" label="Assign / Reassign Technician">
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger id="admin-assign-staff">
                  <SelectValue placeholder="Choose operations staff..." />
                </SelectTrigger>
                <SelectContent>
                  {staffList.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.full_name} ({staff.department_name ?? "Ops"} &middot;{" "}
                      {staff.activeCount} active)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="w-full"
              disabled={busy || !staffId}
              onClick={() => void handleAssign()}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              {currentStaffId ? "Reassign Technician" : "Assign Technician"}
            </Button>
            {suggestedStaff ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full text-xs"
                disabled={busy}
                onClick={() => {
                  setStaffId(suggestedStaff.id);
                  toast.info(
                    `Suggested least-busy eligible staff: ${suggestedStaff.full_name} (${suggestedStaff.activeCount} active).`
                  );
                }}
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-blue" />
                Auto-Suggest: {suggestedStaff.full_name} ({suggestedStaff.activeCount} active)
              </Button>
            ) : null}
          </div>

          {/* Explicit Audited Reveal for Anonymous Complaints */}
          {isAnonymous ? (
            <div className="space-y-2.5 border-t border-border pt-4">
              <p className="text-xs font-semibold text-foreground">
                Anonymous Reporter Protection
              </p>
              {revealedIdentity ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/40 space-y-1">
                  <p className="font-semibold text-foreground">
                    {revealedIdentity.fullName} ({revealedIdentity.role})
                  </p>
                  <p className="text-muted-foreground">{revealedIdentity.email}</p>
                  <p className="font-mono text-muted-foreground">
                    ID: {revealedIdentity.rollOrEmployeeId ?? "—"}
                  </p>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={busy}
                  onClick={() => setRevealOpen(true)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Reveal Reporter (Audit Logged)
                </Button>
              )}
            </div>
          ) : null}

          {/* Priority & Status */}
          <div className="space-y-3 border-t border-border pt-4">
            <FormField id="admin-priority" label="Priority">
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as ComplaintPriority)}
              >
                <SelectTrigger id="admin-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              id="admin-status"
              label="Status (State Machine)"
              hint="Only valid next transitions are permitted."
            >
              <Select
                value={nextStatus}
                onValueChange={(v) => setNextStatus(v as ComplaintStatus)}
              >
                <SelectTrigger id="admin-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allowedNextStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              disabled={
                busy || (priority === currentPriority && nextStatus === currentStatus)
              }
              onClick={() => void handleUpdateMeta()}
            >
              <Save className="h-3.5 w-3.5" />
              Save Status &amp; Priority
            </Button>
          </div>

          {/* Merge Duplicate */}
          {otherComplaints.length > 0 && currentStatus !== "closed" ? (
            <div className="space-y-2.5 border-t border-border pt-4">
              <FormField id="admin-dup" label="Merge as Duplicate Of">
                <Select value={duplicateTarget} onValueChange={setDuplicateTarget}>
                  <SelectTrigger id="admin-dup">
                    <SelectValue placeholder="Pick primary ticket..." />
                  </SelectTrigger>
                  <SelectContent>
                    {otherComplaints.slice(0, 25).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.ticket_id} — {c.title.slice(0, 42)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={busy || !duplicateTarget}
                onClick={() => void handleMergeDuplicate()}
              >
                <GitMerge className="h-3.5 w-3.5" />
                Merge &amp; Close Duplicate
              </Button>
            </div>
          ) : null}

          {/* Reject with Reason */}
          {(ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? []).includes("rejected") ? (
            <div className="border-t border-border pt-4">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="w-full"
                disabled={busy}
                onClick={() => setRejectOpen(true)}
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject Complaint (With Reason)
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={revealOpen} onOpenChange={setRevealOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reveal Anonymous Reporter Identity</DialogTitle>
            <DialogDescription>
              This action is permanently recorded in the immutable audit log along with
              your justification. Only reveal identity for safety or policy investigations.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={revealReason}
            onChange={(e) => setRevealReason(e.target.value)}
            placeholder="Mandatory investigative reason (min 10 characters)..."
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevealOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy || revealReason.trim().length < 10}
              onClick={() => void handleRevealReporter()}
            >
              {busy ? "Revealing..." : "Reveal & Log Audit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Complaint</DialogTitle>
            <DialogDescription>
              Provide a clear explanation for rejecting this complaint. The reporter will
              be notified.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection (min 5 characters)..."
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy || rejectReason.trim().length < 5}
              onClick={() => void handleReject()}
            >
              {busy ? "Rejecting..." : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
