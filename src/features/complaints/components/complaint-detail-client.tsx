"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  ImageIcon,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  PauseCircle,
  RotateCcw,
  Send,
  Star,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { ComplaintDetailData } from "@/server/complaints/queries";
import {
  addComplaintCommentAction,
  cancelComplaintAction,
  reopenComplaintAction,
  submitFeedbackAction,
  verifyAndCloseComplaintAction,
} from "@/features/complaints/actions";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  canCancelComplaint,
  canReopenWithinWindow,
  canVerifyComplaint,
  formatSlaCountdown,
} from "@/lib/workflow/state-machine";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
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
import { cn, formatRelativeDate } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

interface ComplaintDetailClientProps {
  detail: ComplaintDetailData;
  currentUserId: string;
  currentUserRole: UserRole;
  currentUserDepartmentId: string | null;
  backHref: string;
  extraSidePanel?: React.ReactNode;
}

export function ComplaintDetailClient({
  detail,
  currentUserId,
  currentUserRole,
  currentUserDepartmentId,
  backHref,
  extraSidePanel,
}: ComplaintDetailClientProps) {
  const router = useRouter();
  const { complaint } = detail;

  const isReporter = complaint.reporter_id === currentUserId;
  const isDepartmentFaculty =
    currentUserRole === "faculty" &&
    Boolean(currentUserDepartmentId) &&
    complaint.department_id === currentUserDepartmentId;

  const allowCancel = canCancelComplaint(complaint.status, isReporter, currentUserRole);
  const allowVerify = canVerifyComplaint(
    complaint.status,
    currentUserRole,
    isReporter,
    isDepartmentFaculty
  );
  const allowReopen =
    isReporter &&
    ["resolved", "verified", "closed"].includes(complaint.status) &&
    canReopenWithinWindow(complaint.resolved_at);
  const allowFeedback =
    isReporter &&
    ["resolved", "verified", "closed"].includes(complaint.status) &&
    !detail.feedback;
  const canPostInternal =
    currentUserRole === "admin" || currentUserRole === "staff";

  // Comment state
  const [commentBody, setCommentBody] = React.useState("");
  const [isInternal, setIsInternal] = React.useState(false);
  const [postingComment, setPostingComment] = React.useState(false);

  // Cancel / Verify / Reopen / Feedback state
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);

  const [verifyOpen, setVerifyOpen] = React.useState(false);
  const [verifying, setVerifying] = React.useState(false);

  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [reopenReason, setReopenReason] = React.useState("");
  const [reopening, setReopening] = React.useState(false);

  const [rating, setRating] = React.useState<number>(5);
  const [feedbackComment, setFeedbackComment] = React.useState("");
  const [submittingFeedback, setSubmittingFeedback] = React.useState(false);

  // Lightbox image preview
  const [lightboxUrl, setLightboxUrl] = React.useState<string | null>(null);
  const slaCountdown = formatSlaCountdown(complaint.sla_due_at, complaint.status);

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      const res = await addComplaintCommentAction({
        complaintId: complaint.id,
        body: commentBody,
        isInternal,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not post comment.");
        return;
      }
      setCommentBody("");
      setIsInternal(false);
      toast.success(isInternal ? "Internal note added." : "Comment posted.");
      router.refresh();
    } finally {
      setPostingComment(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const res = await cancelComplaintAction(complaint.id);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to cancel complaint.");
        return;
      }
      setCancelOpen(false);
      toast.success("Complaint cancelled.");
      router.refresh();
    } finally {
      setCancelling(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await verifyAndCloseComplaintAction({
        complaintId: complaint.id,
        rating: isReporter ? rating : undefined,
        comment: isReporter ? feedbackComment : undefined,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to verify complaint.");
        return;
      }
      setVerifyOpen(false);
      toast.success("Resolution verified and ticket closed.");
      router.refresh();
    } finally {
      setVerifying(false);
    }
  };

  const handleReopen = async () => {
    setReopening(true);
    try {
      const res = await reopenComplaintAction({
        complaintId: complaint.id,
        reason: reopenReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Could not reopen complaint.");
        return;
      }
      setReopenOpen(false);
      setReopenReason("");
      toast.success("Complaint reopened and returned to operations.");
      router.refresh();
    } finally {
      setReopening(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      const res = await submitFeedbackAction({
        complaintId: complaint.id,
        rating,
        comment: feedbackComment,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to submit feedback.");
        return;
      }
      toast.success("Thank you for rating this resolution!");
      router.refresh();
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to list
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold tabular-nums text-brand-blue">
              {complaint.ticket_id}
            </span>
            <StatusBadge status={complaint.status} />
            {detail.isOnHold ? (
              <Badge variant="warning">
                <PauseCircle className="h-3 w-3" />
                On Hold
              </Badge>
            ) : null}
            <PriorityBadge priority={complaint.priority} />
            {complaint.is_anonymous ? (
              <Badge variant="secondary">Anonymous Report</Badge>
            ) : null}
            {complaint.support_count > 0 ? (
              <Badge variant="outline">{complaint.support_count} Me Too</Badge>
            ) : null}
            {slaCountdown ? (
              <Badge variant={slaCountdown.breached ? "danger" : "info"}>
                <Clock className="h-3 w-3" />
                {slaCountdown.label}
              </Badge>
            ) : complaint.sla_breached ? (
              <Badge variant="danger">
                <AlertTriangle className="h-3 w-3" />
                SLA Overdue
              </Badge>
            ) : null}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {complaint.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allowVerify ? (
            <Button variant="brand" size="sm" onClick={() => setVerifyOpen(true)}>
              <CheckCircle2 className="h-4 w-4" />
              {isDepartmentFaculty && !isReporter
                ? "Verify for Department"
                : "Verify & Close"}
            </Button>
          ) : null}
          {allowReopen ? (
            <Button variant="outline" size="sm" onClick={() => setReopenOpen(true)}>
              <RotateCcw className="h-4 w-4" />
              Reopen
            </Button>
          ) : null}
          {allowCancel ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setCancelOpen(true)}
            >
              <XCircle className="h-4 w-4" />
              Cancel Ticket
            </Button>
          ) : null}
        </div>
      </div>

      {/* Hold or Duplicate Banners */}
      {detail.isOnHold && detail.holdReason ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          <PauseCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Work Temporarily On Hold</p>
            <p className="mt-0.5 text-xs">{detail.holdReason}</p>
          </div>
        </div>
      ) : null}

      {detail.duplicateParent ? (
        <div className="rounded-xl border border-border bg-secondary/60 px-4 py-3 text-xs text-muted-foreground">
          Marked as duplicate of{" "}
          <strong className="font-mono text-foreground">
            {detail.duplicateParent.ticket_id}
          </strong>{" "}
          — {detail.duplicateParent.title}
        </div>
      ) : null}

      {/* Main 2-Column Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Description */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Problem Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {complaint.description}
              </p>
            </CardContent>
          </Card>

          {/* Evidence & Resolution Galleries */}
          {(detail.evidenceImages.length > 0 || detail.resolutionImages.length > 0) ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ImageIcon className="h-4 w-4 text-brand-blue" />
                  {detail.evidenceImages.length > 0 && detail.resolutionImages.length > 0
                    ? "Before & After Photo Comparison"
                    : "Photo Documentation"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {detail.evidenceImages.length > 0 && detail.resolutionImages.length > 0 ? (
                  <div className="grid gap-4 rounded-xl border border-border bg-secondary/25 p-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Badge variant="secondary">Before (Reporter Evidence)</Badge>
                      {detail.evidenceImages[0]?.signedUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxUrl(detail.evidenceImages[0]!.signedUrl!)
                          }
                          className="block w-full overflow-hidden rounded-lg border border-border cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={detail.evidenceImages[0].signedUrl}
                            alt="Before repair"
                            className="aspect-video w-full object-cover"
                          />
                        </button>
                      ) : null}
                    </div>
                    <div className="space-y-1.5">
                      <Badge variant="success">After (Resolution Proof)</Badge>
                      {detail.resolutionImages[0]?.signedUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxUrl(detail.resolutionImages[0]!.signedUrl!)
                          }
                          className="block w-full overflow-hidden rounded-lg border border-emerald-400 cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={detail.resolutionImages[0].signedUrl}
                            alt="After repair"
                            className="aspect-video w-full object-cover"
                          />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {detail.evidenceImages.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Reporter Evidence ({detail.evidenceImages.length})
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {detail.evidenceImages.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => img.signedUrl && setLightboxUrl(img.signedUrl)}
                          className="group overflow-hidden rounded-lg border border-border bg-secondary/40 text-left cursor-pointer"
                        >
                          {img.signedUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img.signedUrl}
                              alt={img.caption ?? "Complaint evidence"}
                              className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                              Unavailable
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {detail.resolutionImages.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                      Resolution Proof ({detail.resolutionImages.length})
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {detail.resolutionImages.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => img.signedUrl && setLightboxUrl(img.signedUrl)}
                          className="group overflow-hidden rounded-lg border border-emerald-300 bg-emerald-50/40 text-left cursor-pointer dark:border-emerald-900"
                        >
                          {img.signedUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img.signedUrl}
                              alt={img.caption ?? "Resolution proof"}
                              className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                              Unavailable
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {/* Feedback Display or Submission Card */}
          {detail.feedback ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>Resolution Feedback</span>
                  <span className="inline-flex items-center gap-1 text-amber-500">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={cn(
                          "h-4 w-4",
                          idx < detail.feedback!.rating ? "fill-amber-400" : "opacity-30"
                        )}
                      />
                    ))}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-foreground">
                  {detail.feedback.comment ?? "No written comment provided."}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Submitted {formatRelativeDate(detail.feedback.created_at)}
                </p>
              </CardContent>
            </Card>
          ) : allowFeedback ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Rate Resolution Quality</CardTitle>
                <CardDescription>
                  Share a 1–5 rating and optional comment to help Campus Operations track
                  service quality.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        aria-label={`Rate ${starVal} out of 5`}
                        onClick={() => setRating(starVal)}
                        className="rounded p-1 transition-transform hover:scale-110 cursor-pointer"
                      >
                        <Star
                          className={cn(
                            "h-6 w-6",
                            starVal <= rating
                              ? "fill-amber-400 text-amber-500"
                              : "text-muted-foreground/40"
                          )}
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-medium text-muted-foreground">
                      {rating} / 5
                    </span>
                  </div>
                  <Textarea
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    placeholder="Optional comment about repair speed and quality..."
                    rows={3}
                  />
                  <Button type="submit" variant="brand" size="sm" disabled={submittingFeedback}>
                    {submittingFeedback ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving rating...
                      </>
                    ) : (
                      "Submit Feedback"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* Visual Status Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-brand-blue" />
                Status Timeline
              </CardTitle>
              <CardDescription>
                Append-only history recorded automatically on every milestone.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-5 border-l-2 border-border pl-5">
                {detail.timeline.map((step) => (
                  <li key={step.id} className="relative">
                    <span className="absolute -left-[27px] top-1 flex h-3 w-3 rounded-full border-2 border-card bg-brand-blue" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {STATUS_LABELS[step.to_status]}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        by {step.changed_by_name}
                      </span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        &middot; {new Date(step.created_at).toLocaleString("en-IN")}
                      </span>
                    </div>
                    {step.note ? (
                      <p className="mt-1 text-xs text-muted-foreground">{step.note}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* Comments Thread */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="h-4 w-4 text-brand-blue" />
                Updates &amp; Comments ({detail.comments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {detail.comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No updates posted yet. Add details or ask a question below.
                </p>
              ) : (
                <div className="space-y-3">
                  {detail.comments.map((cm) => (
                    <div
                      key={cm.id}
                      className={cn(
                        "rounded-xl border p-3.5 text-sm",
                        cm.is_internal
                          ? "border-amber-200 bg-amber-50/70 dark:border-amber-900/70 dark:bg-amber-950/40"
                          : "border-border bg-secondary/35"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {cm.author_name}
                          </span>
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px] capitalize">
                            {cm.author_role}
                          </Badge>
                          {cm.is_internal ? (
                            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                              <Lock className="h-2.5 w-2.5" />
                              Internal Note
                            </Badge>
                          ) : null}
                        </div>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {new Date(cm.created_at).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">
                        {cm.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleCommentSubmit} className="space-y-3 border-t border-border pt-4">
                <Textarea
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder={
                    isInternal
                      ? "Write an internal operations note (hidden from students & faculty)..."
                      : "Add additional details, follow-up info, or reply..."
                  }
                  rows={3}
                  disabled={postingComment}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {canPostInternal ? (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInternal}
                        onChange={(e) => setIsInternal(e.target.checked)}
                        className="h-4 w-4 rounded border-input accent-brand-blue"
                      />
                      Internal note (staff &amp; admin only)
                    </label>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Visible to operations staff &amp; admins handling this ticket.
                    </span>
                  )}
                  <Button
                    type="submit"
                    variant="brand"
                    size="sm"
                    disabled={postingComment || !commentBody.trim()}
                  >
                    {postingComment ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Post {isInternal ? "Internal Note" : "Comment"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Sidebar: Metadata + Role-specific Action Panel */}
        <div className="space-y-6 lg:col-span-4">
          {extraSidePanel}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Ticket Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                <div>
                  <p className="font-medium text-foreground">{complaint.location_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {complaint.building} &middot; {complaint.floor} &middot; {complaint.room}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Code: {complaint.location_code}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Category</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {CATEGORY_LABELS[complaint.category]}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Department</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {complaint.department_name ?? "General Operations"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Reported By</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {detail.reporter.full_name}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Submitted</p>
                  <p className="mt-0.5 font-medium tabular-nums text-foreground">
                    {formatRelativeDate(complaint.created_at)}
                  </p>
                </div>
              </div>

              <div className="border-t border-border pt-3 text-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Assigned Technician</span>
                </div>
                <p className="mt-1 font-medium text-foreground">
                  {detail.activeAssignment
                    ? detail.activeAssignment.staff_name
                    : "Unassigned — awaiting triage"}
                </p>
              </div>

              {complaint.sla_due_at ? (
                <div className="border-t border-border pt-3 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>SLA Target</span>
                  </div>
                  <p
                    className={cn(
                      "mt-1 font-medium tabular-nums",
                      complaint.sla_breached ? "text-destructive" : "text-foreground"
                    )}
                  >
                    {new Date(complaint.sla_due_at).toLocaleString("en-IN")}
                    {complaint.sla_breached ? " (Breached)" : ""}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cancel Confirm Dialog */}
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this complaint?"
        description="This closes the ticket immediately before review. You can always submit a new complaint later."
        confirmLabel="Cancel Ticket"
        destructive
        loading={cancelling}
        onConfirm={handleCancel}
      />

      {/* Verify & Close Dialog */}
      <Dialog open={verifyOpen} onOpenChange={setVerifyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify Resolution &amp; Close Ticket</DialogTitle>
            <DialogDescription>
              Confirm that the issue has been resolved satisfactorily.{" "}
              {isReporter ? "Optionally include a 1–5 service rating below." : ""}
            </DialogDescription>
          </DialogHeader>
          {isReporter ? (
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    aria-label={`Select ${starVal} stars`}
                    onClick={() => setRating(starVal)}
                    className="rounded p-1 cursor-pointer"
                  >
                    <Star
                      className={cn(
                        "h-6 w-6",
                        starVal <= rating
                          ? "fill-amber-400 text-amber-500"
                          : "text-muted-foreground/40"
                      )}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs text-muted-foreground">{rating} / 5</span>
              </div>
              <Textarea
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder="Optional feedback comment..."
                rows={3}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyOpen(false)} disabled={verifying}>
              Not yet
            </Button>
            <Button variant="brand" onClick={() => void handleVerify()} disabled={verifying}>
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Confirm & Close"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reopen Dialog */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen Complaint</DialogTitle>
            <DialogDescription>
              Explain what is still unresolved. Reopening notifies campus operations
              immediately (available within 7 days of resolution).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Describe why the issue is not resolved (min 10 characters)..."
            rows={4}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReopenOpen(false)}
              disabled={reopening}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleReopen()}
              disabled={reopening || reopenReason.trim().length < 10}
            >
              {reopening ? "Reopening..." : "Reopen Ticket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Photo Lightbox */}
      <Dialog open={Boolean(lightboxUrl)} onOpenChange={(o) => !o && setLightboxUrl(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogHeader className="sr-only">
            <DialogTitle>Photo Preview</DialogTitle>
          </DialogHeader>
          {lightboxUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={lightboxUrl}
              alt="Full-size complaint photo"
              className="max-h-[80vh] w-full rounded-lg object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
