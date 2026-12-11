import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/domain";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: Profile;
  departmentName: string | null;
}

/**
 * Fetches the verified Supabase auth user and corresponding public.profiles row.
 * Always calls `supabase.auth.getUser()` (server-verified), never `getSession()`.
 */
export async function getCurrentUserWithProfile(): Promise<AuthenticatedContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  let departmentName: string | null = null;
  if (profile.department_id) {
    const { data: dept } = await supabase
      .from("departments")
      .select("name")
      .eq("id", profile.department_id)
      .maybeSingle();
    departmentName = dept?.name ?? null;
  }

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile,
    departmentName,
  };
}

/**
 * Requires an authenticated user with an existing profile.
 */
export async function requireAuth(): Promise<AuthenticatedContext> {
  const ctx = await getCurrentUserWithProfile();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

/**
 * Server-side role gate. Never rely on frontend-only checks.
 * Redirects unauthenticated users to /login, pending accounts to /pending-approval,
 * and unauthorized roles to /access-denied.
 */
export async function requireRole(
  allowedRoles: UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth();

  if (!ctx.profile.is_active) {
    redirect("/access-denied?reason=inactive");
  }

  if (ctx.profile.approval_status === "pending") {
    redirect("/pending-approval");
  }

  if (ctx.profile.approval_status === "rejected") {
    redirect("/access-denied?reason=rejected");
  }

  if (!allowedRoles.includes(ctx.profile.role)) {
    redirect(`/access-denied?required=${allowedRoles.join(",")}`);
  }

  return ctx;
}

/**
 * Strict guard to call before any `createAdminClient()` privileged operation.
 */
export async function requireAdmin(): Promise<AuthenticatedContext> {
  return requireRole(["admin"]);
}
