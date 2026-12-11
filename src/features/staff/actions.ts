"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/server/auth/guards";
import { validateStatusTransition } from "@/lib/workflow/state-machine";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_COMPLAINT_IMAGE_BYTES,
  MAX_COMPLAINT_IMAGES,
} from "@/features/complaints/schemas";
import {
  createNotification,
  notifyAllActiveAdmins,
} from "@/server/notifications/service";

const rejectAssignmentSchema = z.object({
  complaintId: z.string().uuid(),
  reason: z
    .string()
    .trim()
    .min(5, "A rejection reason (at least 5 characters) is required.")
    .max(1000),
});

const holdSchema = z.object({
  complaintId: z.string().uuid(),
  reason: z
    .string()
    .trim()
    .min(5, "Please explain why work is placed on hold (min 5 chars).")
    .max(1000),
});

const progressNoteSchema = z.object({
  complaintId: z.string().uuid(),
  note: z.string().trim().max(1000).optional(),
});

function revalidateStaffPaths(complaintId: string) {
  revalidatePath("/staff");
  revalidatePath("/staff/tasks");
  revalidatePath(`/staff/tasks/${complaintId}`);
  revalidatePath("/admin");
  revalidatePath("/admin/complaints");
  revalidatePath(`/admin/complaints/${complaintId}`);
  revalidatePath("/student");
  revalidatePath(`/student/complaints/${complaintId}`);
  revalidatePath("/faculty");
  revalidatePath(`/faculty/complaints/${complaintId}`);
}

export async function acceptAssignmentAction(complaintId: string) {
  const ctx = await requireRole(["staff"]);
  const supabase = await createClient();

  const [compRes, assignRes] = await Promise.all([
    supabase
      .from("complaints")
      .select("id, ticket_id, status")
      .eq("id", complaintId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id, status, staff_id, is_active")
      .eq("complaint_id", complaintId)
      .eq("staff_id", ctx.userId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!compRes.data || !assignRes.data) {
    return { ok: false, error: "Active assignment not found for your account." };
  }

  const check = validateStatusTransition(compRes.data.status, "accepted", {
    actorRole: "staff",
    isAssignedStaff: true,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const now = new Date().toISOString();
  const { error: aErr } = await supabase
    .from("assignments")
    .update({ status: "accepted", accepted_at: now })
    .eq("id", assignRes.data.id);

  if (aErr) return { ok: false, error: aErr.message };

  const { error: cErr } = await supabase
    .from("complaints")
    .update({ status: "accepted" })
    .eq("id", complaintId);

  if (cErr) return { ok: false, error: cErr.message };

  revalidateStaffPaths(complaintId);
  return { ok: true };
}

export async function rejectAssignmentAction(input: {
  complaintId: string;
  reason: string;
}) {
  const ctx = await requireRole(["staff"]);
  const parsed = rejectAssignmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Rejection reason is required.",
    };
  }

  const supabase = await createClient();
  const [compRes, assignRes] = await Promise.all([
    supabase
      .from("complaints")
      .select("id, ticket_id, title, status")
      .eq("id", parsed.data.complaintId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id, status, assigned_by, staff_id, is_active")
      .eq("complaint_id", parsed.data.complaintId)
      .eq("staff_id", ctx.userId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!compRes.data || !assignRes.data) {
    return { ok: false, error: "Active assignment not found." };
  }

  const check = validateStatusTransition(compRes.data.status, "under_review", {
    actorRole: "staff",
    isAssignedStaff: true,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  // Verified server-side: deactivate rejected assignment & return complaint to admin queue
  const admin = createAdminClient();
  const now = new Date().toISOString();

  const { error: aErr } = await admin
    .from("assignments")
    .update({
      status: "rejected",
      rejection_reason: parsed.data.reason,
      rejected_at: now,
      is_active: false,
    })
    .eq("id", assignRes.data.id);

  if (aErr) return { ok: false, error: aErr.message };

  const { error: cErr } = await admin
    .from("complaints")
    .update({ status: "under_review" })
    .eq("id", compRes.data.id);

  if (cErr) return { ok: false, error: cErr.message };

  await admin.from("status_history").insert({
    complaint_id: compRes.data.id,
    from_status: compRes.data.status,
    to_status: "under_review",
    changed_by: ctx.userId,
    note: `Assignment rejected by ${ctx.profile.full_name}: ${parsed.data.reason}`,
    is_seed: false,
  });

  await notifyAllActiveAdmins({
    type: "assignment_rejected",
    title: `${compRes.data.ticket_id} returned to admin queue`,
    message: `${ctx.profile.full_name} rejected assignment: ${parsed.data.reason}`,
    complaintId: compRes.data.id,
    link: `/admin/complaints/${compRes.data.id}`,
  });

  revalidateStaffPaths(compRes.data.id);
  return { ok: true };
}

export async function startWorkAction(input: {
  complaintId: string;
  note?: string;
}) {
  const ctx = await requireRole(["staff"]);
  const parsed = progressNoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid request." };
  }

  const supabase = await createClient();
  const [compRes, assignRes] = await Promise.all([
    supabase
      .from("complaints")
      .select("id, status")
      .eq("id", parsed.data.complaintId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id")
      .eq("complaint_id", parsed.data.complaintId)
      .eq("staff_id", ctx.userId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!compRes.data || !assignRes.data) {
    return { ok: false, error: "Active assignment not found." };
  }

  // If resuming from ON HOLD while already 'in_progress', record resume note
  if (compRes.data.status === "in_progress") {
    const admin = createAdminClient();
    await admin.from("status_history").insert({
      complaint_id: compRes.data.id,
      from_status: "in_progress",
      to_status: "in_progress",
      changed_by: ctx.userId,
      note: parsed.data.note
        ? `Resumed work: ${parsed.data.note}`
        : `Work resumed by ${ctx.profile.full_name}`,
      is_seed: false,
    });
    if (parsed.data.note) {
      await supabase.from("comments").insert({
        complaint_id: compRes.data.id,
        author_id: ctx.userId,
        body: `Work resumed: ${parsed.data.note}`,
        is_internal: false,
        is_seed: false,
      });
    }
    revalidateStaffPaths(compRes.data.id);
    return { ok: true };
  }

  const check = validateStatusTransition(compRes.data.status, "in_progress", {
    actorRole: "staff",
    isAssignedStaff: true,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const { error: updErr } = await supabase
    .from("complaints")
    .update({ status: "in_progress" })
    .eq("id", compRes.data.id);

  if (updErr) return { ok: false, error: updErr.message };

  if (parsed.data.note) {
    await supabase.from("comments").insert({
      complaint_id: compRes.data.id,
      author_id: ctx.userId,
      body: parsed.data.note,
      is_internal: false,
      is_seed: false,
    });
  }

  revalidateStaffPaths(compRes.data.id);
  return { ok: true };
}

export async function putTaskOnHoldAction(input: {
  complaintId: string;
  reason: string;
}) {
  const ctx = await requireRole(["staff"]);
  const parsed = holdSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Hold reason is required.",
    };
  }

  const supabase = await createClient();
  const [compRes, assignRes] = await Promise.all([
    supabase
      .from("complaints")
      .select("id, ticket_id, status, reporter_id")
      .eq("id", parsed.data.complaintId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id")
      .eq("complaint_id", parsed.data.complaintId)
      .eq("staff_id", ctx.userId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!compRes.data || !assignRes.data) {
    return { ok: false, error: "Active assignment not found." };
  }

  if (compRes.data.status !== "in_progress") {
    return {
      ok: false,
      error: "Only tasks currently in progress can be placed on hold.",
    };
  }

  const admin = createAdminClient();
  await admin.from("status_history").insert({
    complaint_id: compRes.data.id,
    from_status: "in_progress",
    to_status: "in_progress",
    changed_by: ctx.userId,
    note: `ON HOLD: ${parsed.data.reason}`,
    is_seed: false,
  });

  await supabase.from("comments").insert({
    complaint_id: compRes.data.id,
    author_id: ctx.userId,
    body: `Task placed on hold: ${parsed.data.reason}`,
    is_internal: false,
    is_seed: false,
  });

  await createNotification({
    userId: compRes.data.reporter_id,
    type: "status_changed",
    title: `${compRes.data.ticket_id} placed on hold`,
    message: `Staff update: ${parsed.data.reason}`,
    complaintId: compRes.data.id,
    link: `/student/complaints/${compRes.data.id}`,
  });

  revalidateStaffPaths(compRes.data.id);
  return { ok: true };
}

export async function resolveTaskWithProofAction(formData: FormData) {
  const ctx = await requireRole(["staff"]);
  const complaintId = String(formData.get("complaintId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!z.string().uuid().safeParse(complaintId).success) {
    return { ok: false, error: "Invalid complaint ID." };
  }

  const files = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  const supabase = await createClient();
  const [compRes, assignRes, existingProofRes] = await Promise.all([
    supabase
      .from("complaints")
      .select("id, ticket_id, status")
      .eq("id", complaintId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id")
      .eq("complaint_id", complaintId)
      .eq("staff_id", ctx.userId)
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("complaint_images")
      .select("id", { count: "exact", head: true })
      .eq("complaint_id", complaintId)
      .eq("image_type", "resolution_proof"),
  ]);

  if (!compRes.data || !assignRes.data) {
    return { ok: false, error: "Active assignment not found." };
  }

  const totalProofPhotos = (existingProofRes.count ?? 0) + files.length;
  if (totalProofPhotos === 0) {
    return {
      ok: false,
      error: "At least one resolution proof photo is mandatory to mark this task resolved.",
    };
  }
  if (files.length > MAX_COMPLAINT_IMAGES) {
    return { ok: false, error: `Maximum ${MAX_COMPLAINT_IMAGES} photos per upload.` };
  }

  const allowedExts = new Set(["jpg", "jpeg", "png", "webp"]);
  for (const file of files) {
    const extParts = file.name.toLowerCase().split(".");
    const extOk = extParts.length < 2 || allowedExts.has(extParts[extParts.length - 1] ?? "");
    if (!ALLOWED_IMAGE_MIMES.has(file.type) || !extOk) {
      return {
        ok: false,
        error: `"${file.name}" must be JPEG, PNG, or WebP.`,
      };
    }
    if (file.size > MAX_COMPLAINT_IMAGE_BYTES) {
      return { ok: false, error: `"${file.name}" exceeds 5 MB limit.` };
    }
  }

  const check = validateStatusTransition(compRes.data.status, "resolved", {
    actorRole: "staff",
    isAssignedStaff: true,
    hasResolutionProof: totalProofPhotos > 0,
  });
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  // Upload resolution proof photos to private 'resolution-proof' bucket
  for (const file of files) {
    const ext =
      file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const storagePath = `${complaintId}/${ctx.userId}/${crypto.randomUUID()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: upErr } = await supabase.storage
      .from("resolution-proof")
      .upload(storagePath, buffer, { contentType: file.type, upsert: false });

    if (upErr) {
      return { ok: false, error: `Photo upload failed: ${upErr.message}` };
    }

    const { error: imgErr } = await supabase.from("complaint_images").insert({
      complaint_id: complaintId,
      uploaded_by: ctx.userId,
      image_type: "resolution_proof",
      storage_bucket: "resolution-proof",
      storage_path: storagePath,
      mime_type: file.type,
      file_size_bytes: file.size,
      caption: notes ? notes.slice(0, 200) : "Resolution proof",
      is_seed: false,
    });

    if (imgErr) {
      return { ok: false, error: `Failed to link photo: ${imgErr.message}` };
    }
  }

  const now = new Date().toISOString();
  const { error: compErr } = await supabase
    .from("complaints")
    .update({ status: "resolved", resolved_at: now })
    .eq("id", complaintId);

  if (compErr) return { ok: false, error: compErr.message };

  await supabase
    .from("assignments")
    .update({ status: "completed", completed_at: now })
    .eq("id", assignRes.data.id);

  if (notes) {
    await supabase.from("comments").insert({
      complaint_id: complaintId,
      author_id: ctx.userId,
      body: `Resolution summary: ${notes}`,
      is_internal: false,
      is_seed: false,
    });
  }

  revalidateStaffPaths(complaintId);
  return { ok: true };
}
