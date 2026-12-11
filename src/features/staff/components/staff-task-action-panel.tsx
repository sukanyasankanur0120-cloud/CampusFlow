"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Loader2,
  PauseCircle,
  Play,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  acceptAssignmentAction,
  putTaskOnHoldAction,
  rejectAssignmentAction,
  resolveTaskWithProofAction,
  startWorkAction,
} from "@/features/staff/actions";
import { compressImageFile } from "@/lib/image-compression";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import type { ComplaintStatus } from "@/types/domain";

interface StaffTaskActionPanelProps {
  complaintId: string;
  status: ComplaintStatus;
  isOnHold: boolean;
  existingResolutionProofCount: number;
}

export function StaffTaskActionPanel({
  complaintId,
  status,
  isOnHold,
  existingResolutionProofCount,
}: StaffTaskActionPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  // Reject assignment dialog
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  // On hold dialog
  const [holdOpen, setHoldOpen] = React.useState(false);
  const [holdReason, setHoldReason] = React.useState("");

  // Start / resume note
  const [workNote, setWorkNote] = React.useState("");

  // Resolution proof form
  const [proofFiles, setProofFiles] = React.useState<File[]>([]);
  const [compressing, setCompressing] = React.useState(false);
  const [resolutionNotes, setResolutionNotes] = React.useState("");
  const [resolveError, setResolveError] = React.useState<string | null>(null);

  const handleAccept = async () => {
    setBusy(true);
    try {
      const res = await acceptAssignmentAction(complaintId);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to accept assignment.");
        return;
      }
      toast.success("Assignment accepted. Ready to begin work.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      const res = await rejectAssignmentAction({
        complaintId,
        reason: rejectReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to reject assignment.");
        return;
      }
      setRejectOpen(false);
      toast.success("Assignment rejected and returned to admin triage queue.");
      router.push("/staff/tasks");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleStartOrResume = async () => {
    setBusy(true);
    try {
      const res = await startWorkAction({ complaintId, note: workNote });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to update task status.");
        return;
      }
      setWorkNote("");
      toast.success(isOnHold ? "Work resumed." : "Task marked In Progress.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handlePutOnHold = async () => {
    setBusy(true);
    try {
      const res = await putTaskOnHoldAction({
        complaintId,
        reason: holdReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to place task on hold.");
        return;
      }
      setHoldOpen(false);
      setHoldReason("");
      toast.success("Task placed on hold and reporter notified.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleProofChange = async (incoming: File[]) => {
    setCompressing(true);
    try {
      const compressed = await Promise.all(incoming.map((f) => compressImageFile(f)));
      setProofFiles(compressed);
    } finally {
      setCompressing(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    setResolveError(null);

    if (proofFiles.length === 0 && existingResolutionProofCount === 0) {
      setResolveError("Please attach at least one resolution proof photo.");
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("complaintId", complaintId);
      fd.set("notes", resolutionNotes);
      for (const file of proofFiles) {
        fd.append("photos", file);
      }

      const res = await resolveTaskWithProofAction(fd);
      if (!res.ok) {
        setResolveError(res.error ?? "Could not mark task resolved.");
        return;
      }
      setProofFiles([]);
      setResolutionNotes("");
      toast.success("Task marked Resolved with proof photo!");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card className="border-brand-blue/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Staff Actions</CardTitle>
          <CardDescription>
            Follow the required workflow steps for this assigned work order.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status === "assigned" ? (
            <div className="space-y-2.5">
              <p className="text-xs text-muted-foreground">
                Review the location, priority, and evidence photos, then accept or return
                this task to Campus Administration.
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="brand"
                  disabled={busy}
                  onClick={() => void handleAccept()}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ThumbsUp className="h-4 w-4" />
                  )}
                  Accept Assignment
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setRejectOpen(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <XCircle className="h-4 w-4" />
                  Reject Assignment
                </Button>
              </div>
            </div>
          ) : null}

          {status === "accepted" || status === "reopened" ? (
            <div className="space-y-3">
              <FormField id="start-work-note" label="Start Note (optional)">
                <Textarea
                  id="start-work-note"
                  rows={2}
                  value={workNote}
                  onChange={(e) => setWorkNote(e.target.value)}
                  placeholder="e.g. Heading to lab with replacement cable..."
                />
              </FormField>
              <Button
                type="button"
                variant="brand"
                className="w-full"
                disabled={busy}
                onClick={() => void handleStartOrResume()}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Start Work (In Progress)
              </Button>
            </div>
          ) : null}

          {status === "in_progress" ? (
            <div className="space-y-5">
              {isOnHold ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void handleStartOrResume()}
                >
                  <Play className="h-4 w-4" />
                  Resume Work
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => setHoldOpen(true)}
                >
                  <PauseCircle className="h-4 w-4" />
                  Put On Hold (With Reason)
                </Button>
              )}

              <form
                onSubmit={handleResolve}
                className="space-y-3 border-t border-border pt-4"
              >
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  <Camera className="h-4 w-4" />
                  Mark Resolved (Photo Proof Required)
                </div>

                <FormErrorBanner message={resolveError} />

                <FileDropzone
                  files={proofFiles}
                  onChange={(next) => void handleProofChange(next)}
                  maxFiles={4}
                  disabled={busy || compressing}
                  label={
                    compressing
                      ? "Compressing proof photo..."
                      : "Upload resolution proof photo(s)"
                  }
                  helperText="At least 1 photo required (JPEG, PNG, WebP up to 5 MB)"
                />

                <FormField id="resolve-notes" label="Resolution Notes">
                  <Textarea
                    id="resolve-notes"
                    rows={3}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Summarize what was repaired or replaced..."
                    disabled={busy}
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={
                    busy ||
                    compressing ||
                    (proofFiles.length === 0 && existingResolutionProofCount === 0)
                  }
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Uploading proof &amp; resolving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Resolved
                    </>
                  )}
                </Button>
              </form>
            </div>
          ) : null}

          {["resolved", "verified", "closed", "rejected"].includes(status) ? (
            <div className="rounded-lg bg-secondary/60 p-3 text-xs text-muted-foreground">
              This work order is currently <strong className="text-foreground">{status}</strong>.
              No further staff action is required unless reopened by the reporter.
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Reject Assignment Dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Assignment</DialogTitle>
            <DialogDescription>
              Provide a clear reason (e.g. outside skill trade, wrong building, or
              unavailable). The ticket will return to Campus Administration immediately.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejecting assignment (min 5 characters)..."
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
              {busy ? "Returning..." : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Put On Hold Dialog */}
      <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Place Task On Hold</DialogTitle>
            <DialogDescription>
              Explain why work is paused (e.g. awaiting replacement part from campus store).
              The reporter will be notified.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
            placeholder="Reason for hold (min 5 characters)..."
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setHoldOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="brand"
              disabled={busy || holdReason.trim().length < 5}
              onClick={() => void handlePutOnHold()}
            >
              {busy ? "Saving..." : "Place On Hold"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
