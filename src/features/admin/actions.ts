"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/guards";
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  COMPLAINT_STATUS_VALUES,
} from "@/features/complaints/schemas";
import { validateStatusTransition } from "@/lib/workflow/state-machine";
import { savePrioritySlaConfig } from "@/server/settings/sla";
import { writeAuditLog } from "@/server/audit/log";
import {
  createNotification,
  notifyAnnouncementTargets,
} from "@/server/notifications/service";
import type { ComplaintStatus, LocationType, UserRole } from "@/types/domain";
import type { TablesUpdate } from "@/types/database";

const LOCATION_TYPES = [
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
] as const;

function revalidateAdminAll(complaintId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/complaints");
  revalidatePath("/admin/users");
  revalidatePath("/admin/campus");
  revalidatePath("/admin/qr");
  revalidatePath("/admin/announcements");
  revalidatePath("/admin/audit");
  revalidatePath("/staff");
  revalidatePath("/staff/tasks");
  revalidatePath("/student");
  revalidatePath("/faculty");
  revalidatePath("/notifications");
  if (complaintId) {
    revalidatePath(`/admin/complaints/${complaintId}`);
    revalidatePath(`/staff/tasks/${complaintId}`);
    revalidatePath(`/student/complaints/${complaintId}`);
    revalidatePath(`/faculty/complaints/${complaintId}`);
  }
}

// ============================================================================
// 1. Complaint Triage, Assignment, Bulk Actions, Merge Duplicate & Reject
// ============================================================================

export async function assignStaffToComplaintAction(input: {
  complaintId: string;
  staffId: string;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({ complaintId: z.string().uuid(), staffId: z.string().uuid() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Select a valid complaint and staff member." };

  const admin = createAdminClient();
  const [compRes, staffRes] = await Promise.all([
    admin
      .from("complaints")
      .select("id, ticket_id, status")
      .eq("id", parsed.data.complaintId)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("id, full_name, role, is_active")
      .eq("id", parsed.data.staffId)
      .maybeSingle(),
  ]);

  if (!compRes.data) return { ok: false, error: "Complaint not found." };
  if (!staffRes.data || staffRes.data.role !== "staff" || !staffRes.data.is_active) {
    return { ok: false, error: "Target user is not an active staff member." };
  }

  // Deactivate previous active assignment if reassigning
  await admin
    .from("assignments")
    .update({ is_active: false, status: "reassigned" })
    .eq("complaint_id", compRes.data.id)
    .eq("is_active", true);

  const { error: assignErr } = await admin.from("assignments").insert({
    complaint_id: compRes.data.id,
    staff_id: staffRes.data.id,
    assigned_by: ctx.userId,
    status: "pending",
    is_active: true,
    is_seed: false,
  });

  if (assignErr) return { ok: false, error: assignErr.message };

  if (compRes.data.status !== "assigned") {
    const { error: updErr } = await admin
      .from("complaints")
      .update({ status: "assigned" })
      .eq("id", compRes.data.id);
    if (updErr) return { ok: false, error: updErr.message };
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "assign_staff",
    entityType: "complaint",
    entityId: compRes.data.id,
    oldData: { status: compRes.data.status },
    newData: { status: "assigned", staff_id: staffRes.data.id, staff_name: staffRes.data.full_name },
  });

  revalidateAdminAll(compRes.data.id);
  return { ok: true };
}

export async function adminUpdateComplaintAction(input: {
  complaintId: string;
  status?: ComplaintStatus;
  priority?: (typeof COMPLAINT_PRIORITY_VALUES)[number];
  departmentId?: string | null;
  reason?: string;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      complaintId: z.string().uuid(),
      status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
      priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
      departmentId: z.string().uuid().nullable().optional(),
      reason: z.string().trim().max(1000).optional(),
    })
    .safeParse(input);

  if (!parsed.success) return { ok: false, error: "Invalid update payload." };

  const admin = createAdminClient();
  const { data: current } = await admin
    .from("complaints")
    .select("id, status, priority, department_id")
    .eq("id", parsed.data.complaintId)
    .maybeSingle();

  if (!current) return { ok: false, error: "Complaint not found." };

  if (parsed.data.status && parsed.data.status !== current.status) {
    if (parsed.data.status === "rejected" && (!parsed.data.reason || parsed.data.reason.length < 5)) {
      return { ok: false, error: "A rejection reason (at least 5 characters) is required." };
    }
    const check = validateStatusTransition(current.status, parsed.data.status, {
      actorRole: "admin",
      hasResolutionProof: true,
    });
    if (!check.allowed) {
      return { ok: false, error: check.reason };
    }
  }

  const updatePayload: TablesUpdate<"complaints"> = {};
  if (parsed.data.status) updatePayload.status = parsed.data.status;
  if (parsed.data.priority) updatePayload.priority = parsed.data.priority;
  if (parsed.data.departmentId !== undefined) {
    updatePayload.department_id = parsed.data.departmentId;
  }

  if (Object.keys(updatePayload).length === 0) {
    return { ok: true };
  }

  const { error } = await admin
    .from("complaints")
    .update(updatePayload)
    .eq("id", current.id);

  if (error) return { ok: false, error: error.message };

  if (parsed.data.reason && parsed.data.status) {
    await admin.from("comments").insert({
      complaint_id: current.id,
      author_id: ctx.userId,
      body:
        parsed.data.status === "rejected"
          ? `Complaint rejected: ${parsed.data.reason}`
          : `Admin status note: ${parsed.data.reason}`,
      is_internal: false,
      is_seed: false,
    });
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "admin_update_complaint",
    entityType: "complaint",
    entityId: current.id,
    oldData: {
      status: current.status,
      priority: current.priority,
      department_id: current.department_id,
    },
    newData: {
      status: parsed.data.status ?? current.status,
      priority: parsed.data.priority ?? current.priority,
      department_id:
        parsed.data.departmentId !== undefined
          ? parsed.data.departmentId
          : current.department_id,
      reason: parsed.data.reason ?? null,
    },
  });

  revalidateAdminAll(current.id);
  return { ok: true };
}

export async function mergeDuplicateComplaintAction(input: {
  complaintId: string;
  duplicateOfId: string;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      complaintId: z.string().uuid(),
      duplicateOfId: z.string().uuid(),
    })
    .refine((v) => v.complaintId !== v.duplicateOfId, {
      message: "A complaint cannot be a duplicate of itself.",
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid duplicate link." };
  }

  const admin = createAdminClient();
  const { data: parent } = await admin
    .from("complaints")
    .select("id, ticket_id")
    .eq("id", parsed.data.duplicateOfId)
    .maybeSingle();

  if (!parent) return { ok: false, error: "Primary complaint not found." };

  const { error } = await admin
    .from("complaints")
    .update({ duplicate_of: parent.id, status: "closed" })
    .eq("id", parsed.data.complaintId);

  if (error) return { ok: false, error: error.message };

  await admin.from("comments").insert({
    complaint_id: parsed.data.complaintId,
    author_id: ctx.userId,
    body: `Merged as duplicate of ${parent.ticket_id} and closed.`,
    is_internal: false,
    is_seed: false,
  });

  await writeAuditLog({
    actorId: ctx.userId,
    action: "merge_duplicate",
    entityType: "complaint",
    entityId: parsed.data.complaintId,
    newData: { duplicate_of: parent.id, parent_ticket_id: parent.ticket_id },
  });

  revalidateAdminAll(parsed.data.complaintId);
  return { ok: true };
}

export async function bulkAdminComplaintsAction(input: {
  complaintIds: string[];
  operation: "mark_under_review" | "close" | "assign_staff";
  staffId?: string;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      complaintIds: z.array(z.string().uuid()).min(1, "Select at least one complaint."),
      operation: z.enum(["mark_under_review", "close", "assign_staff"]),
      staffId: z.string().uuid().optional(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid bulk action." };
  }

  let updated = 0;
  for (const id of parsed.data.complaintIds) {
    if (parsed.data.operation === "assign_staff") {
      if (!parsed.data.staffId) {
        return { ok: false, error: "Choose a staff member for bulk assignment." };
      }
      const res = await assignStaffToComplaintAction({
        complaintId: id,
        staffId: parsed.data.staffId,
      });
      if (res.ok) updated += 1;
    } else {
      const targetStatus: ComplaintStatus =
        parsed.data.operation === "mark_under_review" ? "under_review" : "closed";
      const res = await adminUpdateComplaintAction({
        complaintId: id,
        status: targetStatus,
      });
      if (res.ok) updated += 1;
    }
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: `bulk_${parsed.data.operation}`,
    entityType: "complaint",
    newData: { requested: parsed.data.complaintIds.length, updated },
  });

  revalidateAdminAll();
  return { ok: true, updated };
}

// ============================================================================
// 2. Users: Create Staff/Admin, Approve Faculty, Activate/Deactivate, Role Change
// ============================================================================

const createStaffAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  role: z.enum(["staff", "warden", "security", "admin"]),
  departmentId: z.string().uuid().optional().nullable(),
  hostelBlock: z.string().trim().max(100).optional().nullable(),
  rollOrEmployeeId: z.string().trim().min(2).max(40),
  phone: z.string().trim().max(20).optional(),
});

export async function createPrivilegedUserAction(input: {
  fullName: string;
  email: string;
  password: string;
  role: "staff" | "warden" | "security" | "admin";
  departmentId?: string | null;
  hostelBlock?: string | null;
  rollOrEmployeeId: string;
  phone?: string;
}) {
  const ctx = await requireAdmin();
  const parsed = createStaffAdminSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check user account fields.",
    };
  }

  const admin = createAdminClient();
  const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.fullName,
      roll_or_employee_id: parsed.data.rollOrEmployeeId,
      department_id: parsed.data.departmentId ?? null,
      phone: parsed.data.phone || null,
    },
  });

  if (authErr || !createdAuth.user) {
    return { ok: false, error: authErr?.message ?? "Failed to create auth user." };
  }

  const baseProfile = {
    id: createdAuth.user.id,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    role: parsed.data.role,
    requested_role: "student" as const,
    approval_status: "approved" as const,
    department_id: parsed.data.departmentId ?? null,
    roll_or_employee_id: parsed.data.rollOrEmployeeId,
    phone: parsed.data.phone || null,
    is_active: true,
    is_seed: false,
  };

  let { error: profErr } = await admin.from("profiles").upsert(
    {
      ...baseProfile,
      hostel_block: parsed.data.hostelBlock || null,
    },
    { onConflict: "id" }
  );

  if (profErr && /hostel_block/i.test(profErr.message)) {
    const retry = await admin.from("profiles").upsert(baseProfile, { onConflict: "id" });
    profErr = retry.error;
  }

  if (profErr) return { ok: false, error: profErr.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: "create_privileged_user",
    entityType: "profile",
    entityId: createdAuth.user.id,
    newData: {
      email: parsed.data.email,
      role: parsed.data.role,
      department_id: parsed.data.departmentId ?? null,
      hostel_block: parsed.data.hostelBlock ?? null,
    },
  });

  revalidateAdminAll();
  return { ok: true, userId: createdAuth.user.id };
}

export async function reviewFacultyApprovalAction(input: {
  userId: string;
  approve: boolean;
}) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(input.userId).success) {
    return { ok: false, error: "Invalid user ID." };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("id, role, approval_status, full_name")
    .eq("id", input.userId)
    .maybeSingle();

  if (!existing) return { ok: false, error: "User not found." };

  const nextUpdate = input.approve
    ? { role: "faculty" as UserRole, approval_status: "approved" as const }
    : { approval_status: "rejected" as const };

  const { error } = await admin
    .from("profiles")
    .update(nextUpdate)
    .eq("id", existing.id);

  if (error) return { ok: false, error: error.message };

  await createNotification({
    userId: existing.id,
    type: "account_approved",
    title: input.approve ? "Faculty account approved" : "Faculty request declined",
    message: input.approve
      ? "Your faculty account is now active. You have full access to the Faculty workspace."
      : "Your faculty access request was declined by Campus Administration.",
    link: input.approve ? "/faculty" : "/access-denied",
  });

  await writeAuditLog({
    actorId: ctx.userId,
    action: input.approve ? "approve_faculty" : "reject_faculty",
    entityType: "profile",
    entityId: existing.id,
    oldData: { role: existing.role, approval_status: existing.approval_status },
    newData: nextUpdate,
  });

  revalidateAdminAll();
  return { ok: true };
}

export async function adminUpdateUserRoleOrStatusAction(input: {
  userId: string;
  role?: UserRole;
  isActive?: boolean;
  departmentId?: string | null;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      userId: z.string().uuid(),
      role: z.enum(["student", "faculty", "warden", "staff", "security", "admin"]).optional(),
      isActive: z.boolean().optional(),
      departmentId: z.string().uuid().nullable().optional(),
    })
    .safeParse(input);

  if (!parsed.success) return { ok: false, error: "Invalid user update." };

  if (parsed.data.userId === ctx.userId && parsed.data.isActive === false) {
    return { ok: false, error: "You cannot deactivate your own admin account." };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("id, role, is_active, department_id")
    .eq("id", parsed.data.userId)
    .maybeSingle();

  if (!existing) return { ok: false, error: "User not found." };

  const update: TablesUpdate<"profiles"> = {};
  if (parsed.data.role !== undefined) {
    update.role = parsed.data.role;
    update.approval_status = "approved";
  }
  if (parsed.data.isActive !== undefined) update.is_active = parsed.data.isActive;
  if (parsed.data.departmentId !== undefined) update.department_id = parsed.data.departmentId;

  const { error } = await admin
    .from("profiles")
    .update(update)
    .eq("id", existing.id);

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action:
      parsed.data.role !== undefined && parsed.data.role !== existing.role
        ? "change_user_role"
        : "update_user_status",
    entityType: "profile",
    entityId: existing.id,
    oldData: {
      role: existing.role,
      is_active: existing.is_active,
      department_id: existing.department_id,
    },
    newData: {
      role: parsed.data.role ?? existing.role,
      is_active: parsed.data.isActive ?? existing.is_active,
      department_id:
        parsed.data.departmentId !== undefined
          ? parsed.data.departmentId
          : existing.department_id,
    },
  });

  revalidateAdminAll();
  return { ok: true };
}

// ============================================================================
// 3. Departments, Locations, Categories & Priority SLA Settings
// ============================================================================

export async function saveDepartmentAction(input: {
  id?: string;
  code: string;
  name: string;
  description?: string;
  contactEmail?: string;
  isActive?: boolean;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      id: z.string().uuid().optional(),
      code: z.string().trim().min(2).max(20).transform((s) => s.toUpperCase()),
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(500).optional(),
      contactEmail: z
        .string()
        .trim()
        .refine((v) => v === "" || v.includes("@"), "Enter a valid contact email.")
        .optional(),
      isActive: z.boolean().default(true),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid department." };
  }

  const admin = createAdminClient();
  const payload = {
    code: parsed.data.code,
    name: parsed.data.name,
    description: parsed.data.description || null,
    contact_email: parsed.data.contactEmail || null,
    is_active: parsed.data.isActive,
  };

  if (parsed.data.id) {
    const { error } = await admin
      .from("departments")
      .update(payload)
      .eq("id", parsed.data.id);
    if (error) return { ok: false, error: error.message };
    await writeAuditLog({
      actorId: ctx.userId,
      action: "update_department",
      entityType: "department",
      entityId: parsed.data.id,
      newData: payload,
    });
  } else {
    const { data, error } = await admin
      .from("departments")
      .insert({ ...payload, is_seed: false })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await writeAuditLog({
      actorId: ctx.userId,
      action: "create_department",
      entityType: "department",
      entityId: data.id,
      newData: payload,
    });
  }

  revalidateAdminAll();
  return { ok: true };
}

export async function saveLocationAction(input: {
  id?: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
  type: LocationType;
  departmentId?: string | null;
  isActive?: boolean;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      id: z.string().uuid().optional(),
      code: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
      name: z.string().trim().min(2).max(160),
      building: z.string().trim().min(1).max(100),
      floor: z.string().trim().min(1).max(40),
      room: z.string().trim().min(1).max(60),
      type: z.enum(LOCATION_TYPES),
      departmentId: z.string().uuid().nullable().optional(),
      isActive: z.boolean().default(true),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid location." };
  }

  const admin = createAdminClient();
  const payload = {
    code: parsed.data.code,
    name: parsed.data.name,
    building: parsed.data.building,
    floor: parsed.data.floor,
    room: parsed.data.room,
    type: parsed.data.type,
    department_id: parsed.data.departmentId ?? null,
    is_active: parsed.data.isActive,
  };

  if (parsed.data.id) {
    const { error } = await admin
      .from("locations")
      .update(payload)
      .eq("id", parsed.data.id);
    if (error) return { ok: false, error: error.message };
    await writeAuditLog({
      actorId: ctx.userId,
      action: "update_location",
      entityType: "location",
      entityId: parsed.data.id,
      newData: payload,
    });
  } else {
    const { data, error } = await admin
      .from("locations")
      .insert({ ...payload, is_seed: false })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await writeAuditLog({
      actorId: ctx.userId,
      action: "create_location",
      entityType: "location",
      entityId: data.id,
      newData: payload,
    });
  }

  revalidateAdminAll();
  return { ok: true };
}

export async function updateCategoryRoutingAction(input: {
  slug: (typeof COMPLAINT_CATEGORY_VALUES)[number];
  label: string;
  defaultDepartmentId: string | null;
  defaultSlaHours: number;
  isActive: boolean;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      slug: z.enum(COMPLAINT_CATEGORY_VALUES),
      label: z.string().trim().min(2).max(120),
      defaultDepartmentId: z.string().uuid().nullable(),
      defaultSlaHours: z.coerce.number().int().min(1).max(720),
      isActive: z.boolean(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid category settings." };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("complaint_categories")
    .update({
      label: parsed.data.label,
      default_department_id: parsed.data.defaultDepartmentId,
      default_sla_hours: parsed.data.defaultSlaHours,
      is_active: parsed.data.isActive,
    })
    .eq("slug", parsed.data.slug);

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: "update_category_routing",
    entityType: "complaint_category",
    newData: parsed.data,
  });

  revalidateAdminAll();
  return { ok: true };
}

export async function updatePrioritySlaPolicyAction(input: {
  critical: number;
  high: number;
  medium: number;
  low: number;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      critical: z.coerce.number().int().min(1).max(168),
      high: z.coerce.number().int().min(2).max(336),
      medium: z.coerce.number().int().min(4).max(720),
      low: z.coerce.number().int().min(8).max(720),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid SLA hours." };
  }

  await savePrioritySlaConfig(ctx.userId, parsed.data);
  revalidateAdminAll();
  return { ok: true };
}

// ============================================================================
// 4. Announcements CRUD
// ============================================================================

export async function createAnnouncementAction(input: {
  title: string;
  body: string;
  targetRole?: UserRole | null;
  departmentId?: string | null;
  isPinned?: boolean;
  expiresAt?: string | null;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      title: z.string().trim().min(3).max(200),
      body: z.string().trim().min(5).max(5000),
      targetRole: z.enum(["student", "faculty", "staff", "admin"]).nullable().optional(),
      departmentId: z.string().uuid().nullable().optional(),
      isPinned: z.boolean().default(false),
      expiresAt: z.string().trim().nullable().optional(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid announcement." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("announcements")
    .insert({
      title: parsed.data.title,
      body: parsed.data.body,
      target_role: parsed.data.targetRole ?? null,
      department_id: parsed.data.departmentId ?? null,
      created_by: ctx.userId,
      is_pinned: parsed.data.isPinned,
      is_active: true,
      expires_at: parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null,
      is_seed: false,
    })
    .select("id")
    .single();

  if (error || !data) return { ok: false, error: error?.message ?? "Failed to create." };

  // Fan out notifications server-side so it works regardless of whether 0007 trigger is applied
  await notifyAnnouncementTargets({
    createdBy: ctx.userId,
    title: parsed.data.title,
    body: parsed.data.body,
    targetRole: parsed.data.targetRole ?? null,
    departmentId: parsed.data.departmentId ?? null,
  });

  await writeAuditLog({
    actorId: ctx.userId,
    action: "create_announcement",
    entityType: "announcement",
    entityId: data.id,
    newData: {
      title: parsed.data.title,
      target_role: parsed.data.targetRole ?? null,
      is_pinned: parsed.data.isPinned,
    },
  });

  revalidateAdminAll();
  return { ok: true };
}

export async function toggleAnnouncementAction(input: {
  id: string;
  isPinned?: boolean;
  isActive?: boolean;
}) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(input.id).success) {
    return { ok: false, error: "Invalid announcement ID." };
  }

  const update: TablesUpdate<"announcements"> = {};
  if (input.isPinned !== undefined) update.is_pinned = input.isPinned;
  if (input.isActive !== undefined) update.is_active = input.isActive;

  const admin = createAdminClient();
  const { error } = await admin
    .from("announcements")
    .update(update)
    .eq("id", input.id);

  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: "update_announcement",
    entityType: "announcement",
    entityId: input.id,
    newData: update as { is_pinned?: boolean; is_active?: boolean },
  });

  revalidateAdminAll();
  return { ok: true };
}

export async function deleteAnnouncementAction(id: string) {
  const ctx = await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "Invalid announcement ID." };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("announcements").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  await writeAuditLog({
    actorId: ctx.userId,
    action: "delete_announcement",
    entityType: "announcement",
    entityId: id,
  });

  revalidateAdminAll();
  return { ok: true };
}

// ============================================================================
// 5. Explicit Audited Anonymous Reporter Reveal (Admin Only)
// ============================================================================

export async function revealAnonymousReporterAction(input: {
  complaintId: string;
  reason: string;
}) {
  const ctx = await requireAdmin();
  const parsed = z
    .object({
      complaintId: z.string().uuid(),
      reason: z
        .string()
        .trim()
        .min(10, "A clear investigative reason (min 10 characters) is required for audit logging.")
        .max(500),
    })
    .safeParse(input);

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid reveal request.",
    };
  }

  const admin = createAdminClient();
  const { data: comp } = await admin
    .from("complaints")
    .select("id, ticket_id, reporter_id")
    .eq("id", parsed.data.complaintId)
    .maybeSingle();

  if (!comp) {
    return { ok: false as const, error: "Complaint not found." };
  }

  const { data: reporter } = await admin
    .from("profiles")
    .select("full_name, email, roll_or_employee_id, role")
    .eq("id", comp.reporter_id)
    .maybeSingle();

  if (!reporter) {
    return { ok: false as const, error: "Reporter profile not found." };
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "reveal_anonymous_reporter",
    entityType: "complaint",
    entityId: comp.id,
    newData: {
      ticket_id: comp.ticket_id,
      reason: parsed.data.reason,
    },
  });

  revalidatePath("/admin/audit");
  return {
    ok: true as const,
    reporter: {
      fullName: reporter.full_name,
      email: reporter.email,
      rollOrEmployeeId: reporter.roll_or_employee_id,
      role: reporter.role,
    },
  };
}
