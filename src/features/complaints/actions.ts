"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth, requireRole } from "@/server/auth/guards";
import {
  ALLOWED_IMAGE_MIMES,
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  MAX_COMPLAINT_IMAGE_BYTES,
  MAX_COMPLAINT_IMAGES,
  addCommentSchema,
  createComplaintSchema,
  feedbackSchema,
  reopenComplaintSchema,
} from "@/features/complaints/schemas";
import {
  calculateSlaDueAt,
  canCancelComplaint,
  canVerifyComplaint,
  isCriticalHazardText,
  validateStatusTransition,
} from "@/lib/workflow/state-machine";
import { getPrioritySlaConfig } from "@/server/settings/sla";
import { writeAuditLog } from "@/server/audit/log";
import {
  createNotification,
  notifyAllActiveAdmins,
} from "@/server/notifications/service";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_MAX_IN_WINDOW = 5;

function mapIssues(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const k = String(issue.path[0] ?? "form");
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}

const ALLOWED_IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);

function hasAllowedImageExtension(filename: string): boolean {
  const parts = filename.toLowerCase().split(".");
  if (parts.length < 2) return true; // blob/generated filenames without extension rely on MIME check
  return ALLOWED_IMAGE_EXTS.has(parts[parts.length - 1] ?? "");
}

function sanitizeExt(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function revalidateComplaintPaths(complaintId?: string) {
  revalidatePath("/student");
  revalidatePath("/student/complaints");
  revalidatePath("/faculty");
  revalidatePath("/faculty/complaints");
  revalidatePath("/staff");
  revalidatePath("/staff/tasks");
  revalidatePath("/admin");
  revalidatePath("/admin/complaints");
  revalidatePath("/notifications");
  if (complaintId) {
    revalidatePath(`/student/complaints/${complaintId}`);
    revalidatePath(`/faculty/complaints/${complaintId}`);
    revalidatePath(`/staff/tasks/${complaintId}`);
    revalidatePath(`/admin/complaints/${complaintId}`);
  }
}

export async function submitComplaintAction(
  formData: FormData
): Promise<ActionResult<{ id: string; ticketId: string }>> {
  const ctx = await requireRole(["student", "faculty", "admin"]);

  const parsed = createComplaintSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    priority: formData.get("priority"),
    locationId: formData.get("locationId"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted fields before submitting.",
      fieldErrors: mapIssues(parsed.error.issues),
    };
  }

  // Validate uploaded files upfront before inserting complaint
  const rawFiles = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (rawFiles.length > MAX_COMPLAINT_IMAGES) {
    return {
      ok: false,
      error: `You can upload at most ${MAX_COMPLAINT_IMAGES} evidence photos.`,
    };
  }

  for (const file of rawFiles) {
    if (!ALLOWED_IMAGE_MIMES.has(file.type) || !hasAllowedImageExtension(file.name)) {
      return {
        ok: false,
        error: `Unsupported file type or extension for "${file.name}". Use JPEG, PNG, or WebP.`,
      };
    }
    if (file.size > MAX_COMPLAINT_IMAGE_BYTES) {
      return {
        ok: false,
        error: `"${file.name}" exceeds the 5 MB image size limit.`,
      };
    }
  }

  const supabase = await createClient();

  // Simple DB-based per-user rate limit (skip for admin)
  if (ctx.profile.role !== "admin") {
    const windowStart = new Date(
      Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000
    ).toISOString();
    const { count: recentCount, error: rlErr } = await supabase
      .from("complaints")
      .select("id", { count: "exact", head: true })
      .eq("reporter_id", ctx.userId)
      .gte("created_at", windowStart);

    if (!rlErr && (recentCount ?? 0) >= RATE_LIMIT_MAX_IN_WINDOW) {
      return {
        ok: false,
        error: `Rate limit reached: maximum ${RATE_LIMIT_MAX_IN_WINDOW} complaints every ${RATE_LIMIT_WINDOW_MINUTES} minutes. Please wait a few minutes and try again.`,
      };
    }
  }

  // Resolve auto-routing department (category default -> location department) + SLA deadline
  const [catRes, locRes, slaPolicy] = await Promise.all([
    supabase
      .from("complaint_categories")
      .select("default_department_id, default_sla_hours")
      .eq("slug", parsed.data.category)
      .maybeSingle(),
    supabase
      .from("locations")
      .select("id, department_id, name")
      .eq("id", parsed.data.locationId)
      .eq("is_active", true)
      .maybeSingle(),
    getPrioritySlaConfig(),
  ]);

  if (!locRes.data) {
    return { ok: false, error: "Selected campus location is no longer active." };
  }

  const targetDeptId =
    catRes.data?.default_department_id ?? locRes.data.department_id ?? null;
  const isCriticalHazard = isCriticalHazardText(
    parsed.data.title,
    parsed.data.description
  );
  const effectivePriority = isCriticalHazard ? "critical" : parsed.data.priority;
  const slaDueAt = isCriticalHazard
    ? new Date(Date.now() + 2 * 60 * 60 * 1000)
    : calculateSlaDueAt(
        new Date(),
        effectivePriority,
        catRes.data?.default_sla_hours ?? null,
        slaPolicy
      );

  const isAnonymous = String(formData.get("isAnonymous") ?? "false") === "true";

  const rawAiCat = formData.get("aiSuggestedCategory");
  const rawAiPri = formData.get("aiSuggestedPriority");
  const aiSuggestedCategory =
    typeof rawAiCat === "string" &&
    (COMPLAINT_CATEGORY_VALUES as readonly string[]).includes(rawAiCat)
      ? (rawAiCat as (typeof COMPLAINT_CATEGORY_VALUES)[number])
      : null;
  const aiSuggestedPriority =
    typeof rawAiPri === "string" &&
    (COMPLAINT_PRIORITY_VALUES as readonly string[]).includes(rawAiPri)
      ? (rawAiPri as (typeof COMPLAINT_PRIORITY_VALUES)[number])
      : null;

  // Insert via RLS-enforced user session client.
  // Pre-generate UUID and read back in a second RLS-enforced statement so
  // Postgres STABLE can_access_complaint() sees the committed row snapshot.
  const newComplaintId = crypto.randomUUID();
  const baseInsert = {
    id: newComplaintId,
    title: parsed.data.title,
    description: parsed.data.description,
    category: parsed.data.category,
    priority: effectivePriority,
    status: "submitted" as const,
    location_id: parsed.data.locationId,
    reporter_id: ctx.userId,
    department_id: targetDeptId,
    ai_suggested_category: aiSuggestedCategory,
    ai_suggested_priority: aiSuggestedPriority,
    sla_due_at: slaDueAt.toISOString(),
    is_seed: false,
  };

  let { error: insertErr } = await supabase
    .from("complaints")
    .insert({ ...baseInsert, is_anonymous: isAnonymous });

  // Graceful fallback if migration 0009 (is_anonymous column) hasn't been pasted yet
  if (insertErr && insertErr.message.includes("is_anonymous")) {
    const retry = await supabase.from("complaints").insert(baseInsert);
    insertErr = retry.error;
  }

  if (insertErr) {
    return {
      ok: false,
      error: insertErr.message ?? "Failed to create complaint.",
    };
  }

  const { data: created, error: fetchErr } = await supabase
    .from("complaints")
    .select("id, ticket_id")
    .eq("id", newComplaintId)
    .single();

  if (fetchErr || !created) {
    return {
      ok: false,
      error: fetchErr?.message ?? "Complaint created, but could not be loaded.",
    };
  }

  // Upload evidence photos to private Supabase Storage bucket
  for (const file of rawFiles) {
    const ext = sanitizeExt(file.type);
    const storagePath = `${created.id}/${ctx.userId}/${crypto.randomUUID()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await supabase.storage
      .from("complaint-evidence")
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      console.error("[storage] evidence upload failed:", uploadErr.message);
      continue;
    }

    await supabase.from("complaint_images").insert({
      complaint_id: created.id,
      uploaded_by: ctx.userId,
      image_type: "reporter_evidence",
      storage_bucket: "complaint-evidence",
      storage_path: storagePath,
      mime_type: file.type,
      file_size_bytes: file.size,
      caption: file.name.slice(0, 120),
      is_seed: false,
    });
  }

  // Notify admins of the new submission (masking reporter name if anonymous)
  const reporterDisplay = isAnonymous ? "Anonymous Reporter" : ctx.profile.full_name;
  await notifyAllActiveAdmins({
    type: effectivePriority === "critical" ? "sla_warning" : "complaint_created",
    title:
      effectivePriority === "critical"
        ? `CRITICAL ALERT: ${created.ticket_id}`
        : `New ticket ${created.ticket_id} (${effectivePriority.toUpperCase()})`,
    message: `${reporterDisplay} reported "${parsed.data.title}" at ${locRes.data.name}.`,
    complaintId: created.id,
    link: `/admin/complaints/${created.id}`,
    excludeUserId: ctx.userId,
  });

  revalidateComplaintPaths(created.id);
  return {
    ok: true,
    data: { id: created.id, ticketId: created.ticket_id },
  };
}

export async function addComplaintCommentAction(input: {
  complaintId: string;
  body: string;
  isInternal?: boolean;
}): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = addCommentSchema.safeParse({
    complaintId: input.complaintId,
    body: input.body,
    isInternal: Boolean(input.isInternal),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid comment.",
    };
  }

  const isInternalAllowed =
    ctx.profile.role === "admin" || ctx.profile.role === "staff";
  const isInternal = isInternalAllowed ? parsed.data.isInternal : false;

  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({
    complaint_id: parsed.data.complaintId,
    author_id: ctx.userId,
    body: parsed.data.body,
    is_internal: isInternal,
    is_seed: false,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateComplaintPaths(parsed.data.complaintId);
  return { ok: true };
}

export async function cancelComplaintAction(
  complaintId: string
): Promise<ActionResult> {
  const ctx = await requireRole(["student", "faculty", "admin"]);
  const supabase = await createClient();

  const { data: complaint, error } = await supabase
    .from("complaints")
    .select("id, ticket_id, status, reporter_id")
    .eq("id", complaintId)
    .maybeSingle();

  if (error || !complaint) {
    return { ok: false, error: "Complaint not found or inaccessible." };
  }

  const isReporter = complaint.reporter_id === ctx.userId;
  if (!canCancelComplaint(complaint.status, isReporter, ctx.profile.role)) {
    return {
      ok: false,
      error: "Only submitted complaints can be cancelled by the reporter.",
    };
  }

  const check = validateStatusTransition(complaint.status, "closed", {
    actorRole: ctx.profile.role,
    isReporter,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  // Verified server-side: update via service client so live DB works before/after 0007
  const admin = createAdminClient();
  const { error: updErr } = await admin
    .from("complaints")
    .update({ status: "closed" })
    .eq("id", complaint.id);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  await admin.from("status_history").insert({
    complaint_id: complaint.id,
    from_status: complaint.status,
    to_status: "closed",
    changed_by: ctx.userId,
    note: `Cancelled by ${ctx.profile.full_name} before review`,
    is_seed: false,
  });

  await writeAuditLog({
    actorId: ctx.userId,
    action: "cancel_complaint",
    entityType: "complaint",
    entityId: complaint.id,
    oldData: { status: complaint.status },
    newData: { status: "closed" },
  });

  revalidateComplaintPaths(complaint.id);
  return { ok: true };
}

export async function verifyAndCloseComplaintAction(input: {
  complaintId: string;
  rating?: number;
  comment?: string;
}): Promise<ActionResult> {
  const ctx = await requireRole(["student", "faculty", "admin"]);
  const supabase = await createClient();

  const { data: complaint, error } = await supabase
    .from("complaints")
    .select("id, ticket_id, title, status, reporter_id, department_id")
    .eq("id", input.complaintId)
    .maybeSingle();

  if (error || !complaint) {
    return { ok: false, error: "Complaint not found or inaccessible." };
  }

  const isReporter = complaint.reporter_id === ctx.userId;
  const isDeptFaculty =
    ctx.profile.role === "faculty" &&
    ctx.profile.approval_status === "approved" &&
    Boolean(ctx.profile.department_id) &&
    complaint.department_id === ctx.profile.department_id;

  if (
    !canVerifyComplaint(
      complaint.status,
      ctx.profile.role,
      isReporter,
      isDeptFaculty
    )
  ) {
    return {
      ok: false,
      error: "Only resolved complaints can be verified by the reporter or department faculty.",
    };
  }

  const check = validateStatusTransition(complaint.status, "closed", {
    actorRole: ctx.profile.role,
    isReporter,
    isDepartmentFaculty: isDeptFaculty,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const admin = createAdminClient();
  const { error: updErr } = await admin
    .from("complaints")
    .update({ status: "closed" })
    .eq("id", complaint.id);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  const verifierNote =
    isDeptFaculty && !isReporter
      ? `Verified and closed on behalf of department by ${ctx.profile.full_name}`
      : `Resolution verified and closed by ${ctx.profile.full_name}`;

  await admin.from("status_history").insert({
    complaint_id: complaint.id,
    from_status: complaint.status,
    to_status: "closed",
    changed_by: ctx.userId,
    note: verifierNote,
    is_seed: false,
  });

  // Optionally store feedback if provided by the reporter
  if (isReporter && input.rating !== undefined) {
    const fbParsed = feedbackSchema.safeParse({
      complaintId: complaint.id,
      rating: input.rating,
      comment: input.comment,
    });
    if (fbParsed.success) {
      await admin.from("feedback").upsert(
        {
          complaint_id: complaint.id,
          submitted_by: ctx.userId,
          rating: fbParsed.data.rating,
          comment: fbParsed.data.comment || null,
          is_seed: false,
        },
        { onConflict: "complaint_id" }
      );
    }
  }

  // Notify reporter if verified on their behalf by department faculty
  if (isDeptFaculty && !isReporter) {
    await createNotification({
      userId: complaint.reporter_id,
      type: "status_changed",
      title: `${complaint.ticket_id} verified by department faculty`,
      message: `${ctx.profile.full_name} verified and closed "${complaint.title}".`,
      complaintId: complaint.id,
      link: `/student/complaints/${complaint.id}`,
    });
  }

  revalidateComplaintPaths(complaint.id);
  return { ok: true };
}

export async function reopenComplaintAction(input: {
  complaintId: string;
  reason: string;
}): Promise<ActionResult> {
  const ctx = await requireRole(["student", "faculty", "admin"]);
  const parsed = reopenComplaintSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please provide a valid reopen reason.",
    };
  }

  const supabase = await createClient();
  const { data: complaint, error } = await supabase
    .from("complaints")
    .select("id, ticket_id, title, status, reporter_id, resolved_at")
    .eq("id", parsed.data.complaintId)
    .maybeSingle();

  if (error || !complaint) {
    return { ok: false, error: "Complaint not found or inaccessible." };
  }

  const isReporter = complaint.reporter_id === ctx.userId;
  const check = validateStatusTransition(complaint.status, "reopened", {
    actorRole: ctx.profile.role,
    isReporter,
    resolvedAt: complaint.resolved_at,
  });

  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const admin = createAdminClient();
  const { error: updErr } = await admin
    .from("complaints")
    .update({ status: "reopened", resolved_at: null })
    .eq("id", complaint.id);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  await admin.from("status_history").insert({
    complaint_id: complaint.id,
    from_status: complaint.status,
    to_status: "reopened",
    changed_by: ctx.userId,
    note: `Reopened: ${parsed.data.reason}`,
    is_seed: false,
  });

  await admin.from("comments").insert({
    complaint_id: complaint.id,
    author_id: ctx.userId,
    body: `Reopened complaint: ${parsed.data.reason}`,
    is_internal: false,
    is_seed: false,
  });

  await notifyAllActiveAdmins({
    type: "status_changed",
    title: `${complaint.ticket_id} reopened by reporter`,
    message: `Reason: ${parsed.data.reason}`,
    complaintId: complaint.id,
    link: `/admin/complaints/${complaint.id}`,
    excludeUserId: ctx.userId,
  });

  revalidateComplaintPaths(complaint.id);
  return { ok: true };
}

export async function submitFeedbackAction(input: {
  complaintId: string;
  rating: number;
  comment?: string;
}): Promise<ActionResult> {
  const ctx = await requireRole(["student", "faculty", "admin"]);
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid feedback.",
    };
  }

  const supabase = await createClient();
  const { data: complaint, error } = await supabase
    .from("complaints")
    .select("id, ticket_id, status, reporter_id")
    .eq("id", parsed.data.complaintId)
    .maybeSingle();

  if (error || !complaint) {
    return { ok: false, error: "Complaint not found." };
  }

  if (complaint.reporter_id !== ctx.userId && ctx.profile.role !== "admin") {
    return { ok: false, error: "Only the reporter can submit feedback." };
  }

  if (!["resolved", "verified", "closed"].includes(complaint.status)) {
    return {
      ok: false,
      error: "Feedback can only be submitted once a complaint is resolved or closed.",
    };
  }

  const { error: fbErr } = await supabase.from("feedback").upsert(
    {
      complaint_id: complaint.id,
      submitted_by: ctx.userId,
      rating: parsed.data.rating,
      comment: parsed.data.comment || null,
      is_seed: false,
    },
    { onConflict: "complaint_id" }
  );

  if (fbErr) {
    return { ok: false, error: fbErr.message };
  }

  // Notify assigned staff of rating received
  const admin = createAdminClient();
  const { data: assign } = await admin
    .from("assignments")
    .select("staff_id")
    .eq("complaint_id", complaint.id)
    .eq("is_active", true)
    .maybeSingle();

  if (assign?.staff_id) {
    await createNotification({
      userId: assign.staff_id,
      type: "feedback_received",
      title: `Rated ${parsed.data.rating}/5 on ${complaint.ticket_id}`,
      message: parsed.data.comment
        ? `Reporter feedback: "${parsed.data.comment.slice(0, 180)}"`
        : "The reporter submitted a satisfaction rating for your resolution.",
      complaintId: complaint.id,
      link: `/staff/tasks/${complaint.id}`,
    });
  }

  revalidateComplaintPaths(complaint.id);
  return { ok: true };
}

/**
 * "Me too" support toggle: 1 upvote per user per complaint.
 * DB trigger automatically updates support_count & bumps priority at thresholds.
 */
export async function toggleComplaintSupportAction(
  complaintId: string
): Promise<ActionResult<{ supported: boolean; supportCount: number }>> {
  const ctx = await requireRole(["student", "faculty", "warden", "admin"]);
  const supabase = await createClient();

  const { data: existing, error: selErr } = await supabase
    .from("complaint_supports")
    .select("id")
    .eq("complaint_id", complaintId)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  if (selErr && selErr.message.includes("complaint_supports")) {
    return {
      ok: false,
      error: "Apply migration 0009 in Supabase SQL Editor to activate 'Me too' supports.",
    };
  }

  let supported = false;
  if (existing) {
    const { error: delErr } = await supabase
      .from("complaint_supports")
      .delete()
      .eq("id", existing.id);
    if (delErr) return { ok: false, error: delErr.message };
    supported = false;
  } else {
    const { error: insErr } = await supabase.from("complaint_supports").insert({
      complaint_id: complaintId,
      user_id: ctx.userId,
      is_seed: false,
    });
    if (insErr) return { ok: false, error: insErr.message };
    supported = true;
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("complaint_supports")
    .select("id", { count: "exact", head: true })
    .eq("complaint_id", complaintId);

  revalidateComplaintPaths(complaintId);
  return { ok: true, data: { supported, supportCount: count ?? 0 } };
}
