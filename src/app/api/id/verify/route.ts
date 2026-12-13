import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserWithProfile } from "@/server/auth/guards";
import { verifyCampusIdSchema } from "@/modules/digital-id/schemas";
import { verifyCampusIdToken } from "@/modules/digital-id/lib/token";
import { writeAuditLog } from "@/server/audit/log";
import type { VerifiedCampusIdentity } from "@/modules/digital-id/types";

const VERIFIER_ROLES = new Set(["staff", "security", "warden", "admin"]);

export async function POST(request: NextRequest) {
  const ctx = await getCurrentUserWithProfile();
  if (!ctx || !ctx.profile.is_active) {
    return NextResponse.json<VerifiedCampusIdentity>(
      { valid: false, reason: "Authentication required." },
      { status: 401 }
    );
  }

  if (!VERIFIER_ROLES.has(ctx.profile.role)) {
    return NextResponse.json<VerifiedCampusIdentity>(
      { valid: false, reason: "Only Security, Staff, Wardens, or Admins may verify Campus IDs." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<VerifiedCampusIdentity>(
      { valid: false, reason: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = verifyCampusIdSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json<VerifiedCampusIdentity>(
      { valid: false, reason: parsed.error.issues[0]?.message ?? "Invalid token." },
      { status: 400 }
    );
  }

  const verification = verifyCampusIdToken(parsed.data.token);
  if (!verification.valid) {
    return NextResponse.json<VerifiedCampusIdentity>(
      { valid: false, reason: verification.reason },
      { status: 200 }
    );
  }

  const admin = createAdminClient();
  const { data: holder } = await admin
    .from("profiles")
    .select("id, full_name, email, role, department_id, roll_or_employee_id, avatar_url, is_active, approval_status")
    .eq("id", verification.payload.uid)
    .maybeSingle();

  if (!holder || !holder.is_active || holder.approval_status !== "approved") {
    return NextResponse.json<VerifiedCampusIdentity>(
      {
        valid: false,
        reason: "Account is inactive, unapproved, or no longer exists.",
      },
      { status: 200 }
    );
  }

  let departmentName: string | null = null;
  if (holder.department_id) {
    const { data: dept } = await admin
      .from("departments")
      .select("name")
      .eq("id", holder.department_id)
      .maybeSingle();
    departmentName = dept?.name ?? null;
  }

  await writeAuditLog({
    actorId: ctx.userId,
    action: "verify_campus_id",
    entityType: "digital_id",
    entityId: holder.id,
    newData: {
      verifier_role: ctx.profile.role,
      holder_role: holder.role,
    },
  });

  const holderRecord = holder as unknown as Record<string, unknown>;
  const hostelBlock =
    typeof holderRecord.hostel_block === "string" ? holderRecord.hostel_block : null;

  return NextResponse.json<VerifiedCampusIdentity>(
    {
      valid: true,
      user: {
        id: holder.id,
        fullName: holder.full_name,
        email: holder.email,
        role: holder.role,
        departmentName,
        rollOrEmployeeId: holder.roll_or_employee_id,
        hostelBlock,
        avatarUrl: holder.avatar_url,
        isActive: holder.is_active,
        expiresAt: new Date(verification.payload.exp * 1000).toISOString(),
      },
    },
    { status: 200 }
  );
}
