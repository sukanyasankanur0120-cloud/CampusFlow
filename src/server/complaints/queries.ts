import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedContext } from "@/server/auth/guards";
import { isSlaBreached } from "@/lib/workflow/state-machine";
import type {
  AssignmentStatus,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  UserRole,
} from "@/types/domain";

export interface EnrichedComplaintSummary {
  id: string;
  ticket_id: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  location_id: string;
  location_name: string;
  location_code: string;
  building: string;
  floor: string;
  room: string;
  department_id: string | null;
  department_name: string | null;
  reporter_id: string;
  reporter_name: string;
  is_anonymous: boolean;
  support_count: number;
  assigned_staff_id: string | null;
  assigned_staff_name: string | null;
  assignment_status: AssignmentStatus | null;
  duplicate_of: string | null;
  sla_due_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  sla_breached: boolean;
}

export interface SignedComplaintImage {
  id: string;
  image_type: "reporter_evidence" | "resolution_proof";
  storage_path: string;
  caption: string | null;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
  signedUrl: string | null;
}

export interface ComplaintDetailData {
  complaint: EnrichedComplaintSummary;
  reporter: {
    id: string;
    full_name: string;
    roll_or_employee_id: string | null;
    role: UserRole;
  };
  activeAssignment: {
    id: string;
    staff_id: string;
    staff_name: string;
    status: AssignmentStatus;
    assigned_at: string;
    accepted_at: string | null;
    rejected_at: string | null;
    completed_at: string | null;
    rejection_reason: string | null;
  } | null;
  isOnHold: boolean;
  holdReason: string | null;
  evidenceImages: SignedComplaintImage[];
  resolutionImages: SignedComplaintImage[];
  timeline: Array<{
    id: string;
    from_status: ComplaintStatus | null;
    to_status: ComplaintStatus;
    note: string | null;
    changed_by_name: string;
    created_at: string;
  }>;
  comments: Array<{
    id: string;
    body: string;
    is_internal: boolean;
    author_id: string;
    author_name: string;
    author_role: UserRole;
    created_at: string;
  }>;
  feedback: {
    id: string;
    rating: number;
    comment: string | null;
    created_at: string;
  } | null;
  duplicateParent: {
    id: string;
    ticket_id: string;
    title: string;
  } | null;
}

export interface ReferenceLocation {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
  type: string;
  department_id: string | null;
}

export interface ReferenceCategory {
  slug: ComplaintCategory;
  label: string;
  description: string | null;
  default_department_id: string | null;
  default_department_name: string | null;
  default_sla_hours: number;
}

export async function getReportFormReferenceData(): Promise<{
  locations: ReferenceLocation[];
  categories: ReferenceCategory[];
}> {
  const supabase = await createClient();

  const [locRes, catRes, deptRes] = await Promise.all([
    supabase
      .from("locations")
      .select("id, code, name, building, floor, room, type, department_id")
      .eq("is_active", true)
      .order("building", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("complaint_categories")
      .select("slug, label, description, default_department_id, default_sla_hours")
      .eq("is_active", true)
      .order("label", { ascending: true }),
    supabase.from("departments").select("id, name").eq("is_active", true),
  ]);

  const deptMap = new Map((deptRes.data ?? []).map((d) => [d.id, d.name]));

  return {
    locations: locRes.data ?? [],
    categories: (catRes.data ?? []).map((c) => ({
      slug: c.slug,
      label: c.label,
      description: c.description,
      default_department_id: c.default_department_id,
      default_department_name: c.default_department_id
        ? (deptMap.get(c.default_department_id) ?? null)
        : null,
      default_sla_hours: c.default_sla_hours,
    })),
  };
}

/**
 * Fetches complaints strictly scoped by the caller's PostgreSQL RLS session,
 * then hydrates display names (strictly omitting sensitive fields like phone).
 */
export async function listScopedComplaints(
  ctx: AuthenticatedContext,
  options?: { onlyMine?: boolean; onlyDepartment?: boolean; limit?: number }
): Promise<EnrichedComplaintSummary[]> {
  const supabase = await createClient();

  let query = supabase
    .from("complaints")
    .select("*")
    .order("created_at", { ascending: false });

  if (options?.onlyMine) {
    query = query.eq("reporter_id", ctx.userId);
  } else if (options?.onlyDepartment && ctx.profile.department_id) {
    query = query.eq("department_id", ctx.profile.department_id);
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data: rows, error } = await query;
  if (error || !rows || rows.length === 0) {
    return [];
  }

  const admin = createAdminClient();
  const complaintIds = rows.map((r) => r.id);
  const locationIds = Array.from(new Set(rows.map((r) => r.location_id)));
  const deptIds = Array.from(
    new Set(rows.map((r) => r.department_id).filter((id): id is string => Boolean(id)))
  );
  const reporterIds = Array.from(new Set(rows.map((r) => r.reporter_id)));

  const [locRes, deptRes, assignRes] = await Promise.all([
    admin
      .from("locations")
      .select("id, code, name, building, floor, room")
      .in("id", locationIds),
    deptIds.length > 0
      ? admin.from("departments").select("id, name").in("id", deptIds)
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    admin
      .from("assignments")
      .select("complaint_id, staff_id, status")
      .in("complaint_id", complaintIds)
      .eq("is_active", true),
  ]);

  const staffIds = Array.from(
    new Set((assignRes.data ?? []).map((a) => a.staff_id))
  );
  const profileIds = Array.from(new Set([...reporterIds, ...staffIds]));

  // Project ONLY id & full_name (never expose staff phone/email to non-admins)
  const { data: profilesData } =
    profileIds.length > 0
      ? await admin.from("profiles").select("id, full_name").in("id", profileIds)
      : { data: [] as Array<{ id: string; full_name: string }> };

  const locMap = new Map((locRes.data ?? []).map((l) => [l.id, l]));
  const deptMap = new Map((deptRes.data ?? []).map((d) => [d.id, d.name]));
  const profileMap = new Map((profilesData ?? []).map((p) => [p.id, p.full_name]));
  const assignMap = new Map(
    (assignRes.data ?? []).map((a) => [a.complaint_id, a])
  );

  const now = new Date();
  return rows.map((r) => {
    const loc = locMap.get(r.location_id);
    const assign = assignMap.get(r.id);
    const rec = r as unknown as Record<string, unknown>;
    const isAnon = Boolean(rec.is_anonymous);
    const supportCount = typeof rec.support_count === "number" ? rec.support_count : 0;
    const hideIdentity = isAnon && r.reporter_id !== ctx.userId;
    return {
      id: r.id,
      ticket_id: r.ticket_id,
      title: r.title,
      description: r.description,
      category: r.category,
      priority: r.priority,
      status: r.status,
      location_id: r.location_id,
      location_name: loc?.name ?? "Unknown Location",
      location_code: loc?.code ?? "—",
      building: loc?.building ?? "—",
      floor: loc?.floor ?? "—",
      room: loc?.room ?? "—",
      department_id: r.department_id,
      department_name: r.department_id ? (deptMap.get(r.department_id) ?? null) : null,
      reporter_id: hideIdentity ? "" : r.reporter_id,
      reporter_name: hideIdentity
        ? "Anonymous Reporter"
        : (profileMap.get(r.reporter_id) ?? "Campus Member"),
      is_anonymous: isAnon,
      support_count: supportCount,
      assigned_staff_id: assign?.staff_id ?? null,
      assigned_staff_name: assign ? (profileMap.get(assign.staff_id) ?? "Assigned Staff") : null,
      assignment_status: assign?.status ?? null,
      duplicate_of: r.duplicate_of,
      sla_due_at: r.sla_due_at,
      resolved_at: r.resolved_at,
      created_at: r.created_at,
      updated_at: r.updated_at,
      sla_breached: isSlaBreached(r, now),
    };
  });
}

/**
 * Fetches full complaint detail AFTER verifying access through the caller's RLS session.
 * Returns null if the complaint does not exist or caller is unauthorized via RLS.
 */
export async function getComplaintDetail(
  complaintId: string,
  ctx: AuthenticatedContext
): Promise<ComplaintDetailData | null> {
  // Step 1: Enforce PostgreSQL RLS using the caller's session client
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .maybeSingle();

  if (error || !c) {
    return null;
  }

  // Step 2: Hydrate related records with safe field projections
  const admin = createAdminClient();
  const canSeeInternal = ctx.profile.role === "admin" || ctx.profile.role === "staff";

  const [locRes, deptRes, imgRes, assignRes, histRes, commentRes, fbRes, dupRes] =
    await Promise.all([
      admin
        .from("locations")
        .select("id, code, name, building, floor, room")
        .eq("id", c.location_id)
        .maybeSingle(),
      c.department_id
        ? admin.from("departments").select("id, name").eq("id", c.department_id).maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .from("complaint_images")
        .select("*")
        .eq("complaint_id", c.id)
        .order("created_at", { ascending: true }),
      admin
        .from("assignments")
        .select("*")
        .eq("complaint_id", c.id)
        .eq("is_active", true)
        .maybeSingle(),
      admin
        .from("status_history")
        .select("*")
        .eq("complaint_id", c.id)
        .order("created_at", { ascending: true }),
      canSeeInternal
        ? admin
            .from("comments")
            .select("*")
            .eq("complaint_id", c.id)
            .order("created_at", { ascending: true })
        : admin
            .from("comments")
            .select("*")
            .eq("complaint_id", c.id)
            .eq("is_internal", false)
            .order("created_at", { ascending: true }),
      admin.from("feedback").select("*").eq("complaint_id", c.id).maybeSingle(),
      c.duplicate_of
        ? admin
            .from("complaints")
            .select("id, ticket_id, title")
            .eq("id", c.duplicate_of)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const userIds = new Set<string>([c.reporter_id]);
  if (assignRes.data?.staff_id) userIds.add(assignRes.data.staff_id);
  for (const h of histRes.data ?? []) {
    if (h.changed_by) userIds.add(h.changed_by);
  }
  for (const cm of commentRes.data ?? []) {
    userIds.add(cm.author_id);
  }

  // Strictly project ONLY non-phone public display fields
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, roll_or_employee_id, role")
    .in("id", Array.from(userIds));

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  // Generate 1-hour signed URLs for private buckets
  const signedImages: SignedComplaintImage[] = await Promise.all(
    (imgRes.data ?? []).map(async (img) => {
      const { data: signed } = await admin.storage
        .from(img.storage_bucket)
        .createSignedUrl(img.storage_path, 3600);
      return {
        id: img.id,
        image_type: img.image_type,
        storage_path: img.storage_path,
        caption: img.caption,
        mime_type: img.mime_type,
        file_size_bytes: img.file_size_bytes,
        created_at: img.created_at,
        signedUrl: signed?.signedUrl ?? null,
      };
    })
  );

  const loc = locRes.data;
  const assign = assignRes.data;
  const reporterProfile = profileMap.get(c.reporter_id);

  // Detect "On Hold" state recorded by staff in status_history while status === 'in_progress'
  const historyRows = histRes.data ?? [];
  const latestHistory = historyRows[historyRows.length - 1];
  const isOnHold =
    c.status === "in_progress" &&
    Boolean(latestHistory?.note && latestHistory.note.startsWith("ON HOLD:"));
  const holdReason =
    isOnHold && latestHistory?.note
      ? latestHistory.note.replace(/^ON HOLD:\s*/i, "").trim()
      : null;

  const cRec = c as unknown as Record<string, unknown>;
  const isAnon = Boolean(cRec.is_anonymous);
  const supportCount = typeof cRec.support_count === "number" ? cRec.support_count : 0;
  const hideIdentity = isAnon && c.reporter_id !== ctx.userId;

  const summary: EnrichedComplaintSummary = {
    id: c.id,
    ticket_id: c.ticket_id,
    title: c.title,
    description: c.description,
    category: c.category,
    priority: c.priority,
    status: c.status,
    location_id: c.location_id,
    location_name: loc?.name ?? "Unknown Location",
    location_code: loc?.code ?? "—",
    building: loc?.building ?? "—",
    floor: loc?.floor ?? "—",
    room: loc?.room ?? "—",
    department_id: c.department_id,
    department_name: deptRes.data?.name ?? null,
    reporter_id: hideIdentity ? "" : c.reporter_id,
    reporter_name: hideIdentity
      ? "Anonymous Reporter"
      : (reporterProfile?.full_name ?? "Campus Member"),
    is_anonymous: isAnon,
    support_count: supportCount,
    assigned_staff_id: assign?.staff_id ?? null,
    assigned_staff_name: assign
      ? (profileMap.get(assign.staff_id)?.full_name ?? "Assigned Staff")
      : null,
    assignment_status: assign?.status ?? null,
    duplicate_of: c.duplicate_of,
    sla_due_at: c.sla_due_at,
    resolved_at: c.resolved_at,
    created_at: c.created_at,
    updated_at: c.updated_at,
    sla_breached: isSlaBreached(c),
  };

  return {
    complaint: summary,
    reporter: {
      id: hideIdentity ? "" : c.reporter_id,
      full_name: hideIdentity
        ? "Anonymous Reporter (Identity Masked)"
        : (reporterProfile?.full_name ?? "Campus Member"),
      roll_or_employee_id: hideIdentity
        ? null
        : (reporterProfile?.roll_or_employee_id ?? null),
      role: reporterProfile?.role ?? "student",
    },
    activeAssignment: assign
      ? {
          id: assign.id,
          staff_id: assign.staff_id,
          staff_name: profileMap.get(assign.staff_id)?.full_name ?? "Assigned Staff",
          status: assign.status,
          assigned_at: assign.assigned_at,
          accepted_at: assign.accepted_at,
          rejected_at: assign.rejected_at,
          completed_at: assign.completed_at,
          rejection_reason: assign.rejection_reason,
        }
      : null,
    isOnHold,
    holdReason,
    evidenceImages: signedImages.filter((i) => i.image_type === "reporter_evidence"),
    resolutionImages: signedImages.filter((i) => i.image_type === "resolution_proof"),
    timeline: historyRows.map((h) => ({
      id: h.id,
      from_status: h.from_status,
      to_status: h.to_status,
      note: h.note,
      changed_by_name: h.changed_by
        ? (profileMap.get(h.changed_by)?.full_name ?? "System")
        : "System",
      created_at: h.created_at,
    })),
    comments: (commentRes.data ?? []).map((cm) => ({
      id: cm.id,
      body: cm.body,
      is_internal: cm.is_internal,
      author_id: cm.author_id,
      author_name: profileMap.get(cm.author_id)?.full_name ?? "Campus User",
      author_role: profileMap.get(cm.author_id)?.role ?? "student",
      created_at: cm.created_at,
    })),
    feedback: fbRes.data
      ? {
          id: fbRes.data.id,
          rating: fbRes.data.rating,
          comment: fbRes.data.comment,
          created_at: fbRes.data.created_at,
        }
      : null,
    duplicateParent: dupRes.data ?? null,
  };
}

export async function getActiveAnnouncements() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("announcements")
    .select("id, title, body, is_pinned, target_role, department_id, expires_at, created_at")
    .eq("is_active", true)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(10);

  return data ?? [];
}

export async function getUserNotifications(limit = 20) {
  const supabase = await createClient();
  const [listRes, countRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, message, complaint_id, link, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("is_read", false),
  ]);

  return {
    notifications: listRes.data ?? [],
    unreadCount: countRes.count ?? 0,
  };
}

export interface StaffWorkloadItem {
  id: string;
  full_name: string;
  email: string;
  department_id: string | null;
  department_name: string | null;
  activeCount: number;
}

/**
 * Admin-only staff workload overview. Caller MUST have already passed `requireAdmin()`.
 */
export async function getStaffWorkloads(): Promise<StaffWorkloadItem[]> {
  const admin = createAdminClient();
  const [staffRes, assignRes, deptRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email, department_id")
      .eq("role", "staff")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    admin
      .from("assignments")
      .select("staff_id, status")
      .eq("is_active", true)
      .in("status", ["pending", "accepted"]),
    admin.from("departments").select("id, name"),
  ]);

  const deptMap = new Map((deptRes.data ?? []).map((d) => [d.id, d.name]));
  const counts = new Map<string, number>();
  for (const a of assignRes.data ?? []) {
    counts.set(a.staff_id, (counts.get(a.staff_id) ?? 0) + 1);
  }

  return (staffRes.data ?? []).map((s) => ({
    id: s.id,
    full_name: s.full_name,
    email: s.email,
    department_id: s.department_id,
    department_name: s.department_id ? (deptMap.get(s.department_id) ?? null) : null,
    activeCount: counts.get(s.id) ?? 0,
  }));
}
