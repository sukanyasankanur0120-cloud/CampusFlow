import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/domain";

function isMissingTableError(msg?: string | null): boolean {
  return Boolean(msg && /could not find the table|does not exist/i.test(msg));
}

export interface StudyResourceView {
  id: string;
  title: string;
  subject: string;
  semester: string;
  resourceType: "notes" | "pyq" | "lab_manual" | "slides";
  description: string;
  fileUrl: string;
  aiSummary: string | null;
  aiTags: string[];
  aiGenerated: boolean;
  approvalStatus: "pending" | "approved" | "rejected";
  downloadCount: number;
  uploaderName: string;
  avgRating: number | null;
  isBookmarked: boolean;
}

export interface ResourcesWorkspaceData {
  migrationRequired: boolean;
  resources: StudyResourceView[];
  canApprove: boolean;
}

export async function getResourcesWorkspaceData(params: {
  userId: string;
  role: UserRole;
}): Promise<ResourcesWorkspaceData> {
  const admin = createAdminClient();
  const canApprove = params.role === "faculty" || params.role === "admin";
  const { data: raw, error } = await admin
    .from("study_resources")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error && isMissingTableError(error.message)) {
    return { migrationRequired: true, resources: [], canApprove };
  }

  const [{ data: bookmarks }, { data: ratings }, { data: profiles }] = await Promise.all([
    admin.from("study_resource_bookmarks").select("resource_id").eq("user_id", params.userId),
    admin.from("study_resource_ratings").select("resource_id, rating"),
    admin.from("profiles").select("id, full_name"),
  ]);

  const bmSet = new Set((bookmarks ?? []).map((b) => b.resource_id));
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const visible = (raw ?? []).filter(
    (r) => r.approval_status === "approved" || r.uploader_id === params.userId || canApprove
  );

  const resources: StudyResourceView[] = visible.map((r) => {
    const rRatings = (ratings ?? []).filter((x) => x.resource_id === r.id);
    const avg =
      rRatings.length > 0
        ? Math.round((rRatings.reduce((s, x) => s + x.rating, 0) / rRatings.length) * 10) / 10
        : null;
    return {
      id: r.id,
      title: r.title,
      subject: r.subject,
      semester: r.semester,
      resourceType: r.resource_type,
      description: r.description,
      fileUrl: r.file_url,
      aiSummary: r.ai_summary,
      aiTags: r.ai_tags ?? [],
      aiGenerated: r.ai_generated,
      approvalStatus: r.approval_status,
      downloadCount: r.download_count,
      uploaderName: profMap.get(r.uploader_id) ?? "Campus Member",
      avgRating: avg,
      isBookmarked: bmSet.has(r.id),
    };
  });

  return { migrationRequired: false, resources, canApprove };
}
