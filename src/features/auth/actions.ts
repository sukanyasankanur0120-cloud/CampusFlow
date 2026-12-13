"use server";

import { createClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import {
  checkSlidingWindowRateLimit,
  clearRateLimitKey,
} from "@/server/auth/rate-limit";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
  type SignupInput,
} from "@/features/auth/schemas";
import { getPostLoginRoute } from "@/types/domain";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  message?: string;
}

function mapZodIssues(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) {
      out[key] = issue.message;
    }
  }
  return out;
}

export async function signInAction(
  input: LoginInput,
  requestedRedirect?: string
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check your credentials and try again.",
      fieldErrors: mapZodIssues(parsed.error.issues),
    };
  }

  const rateKey = `login:${parsed.data.email.toLowerCase()}`;
  const rl = checkSlidingWindowRateLimit(rateKey, 15, 10 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Too many sign-in attempts. Please wait ${rl.retryAfterSec}s and try again.`,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      error: "Invalid email or password.",
    };
  }

  clearRateLimitKey(rateKey);

  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("role, approval_status, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileErr || !profile) {
    return {
      ok: false,
      error:
        "Signed in, but your profile could not be loaded. Ensure database migrations have been applied.",
    };
  }

  const roleHome = getPostLoginRoute(profile);

  // Respect safe internal redirect if it stays within the user's own role prefix or shared routes
  const isSafeSharedRedirect =
    requestedRedirect !== undefined &&
    (requestedRedirect.startsWith("/r/") ||
      requestedRedirect === "/scan" ||
      requestedRedirect === "/id" ||
      requestedRedirect === "/profile" ||
      requestedRedirect === "/notifications");

  if (
    requestedRedirect &&
    requestedRedirect.startsWith("/") &&
    !requestedRedirect.startsWith("//") &&
    profile.approval_status === "approved" &&
    profile.is_active &&
    (requestedRedirect.startsWith(`/${profile.role}`) || isSafeSharedRedirect)
  ) {
    return { ok: true, redirectTo: requestedRedirect };
  }

  return { ok: true, redirectTo: roleHome };
}

export async function signUpAction(input: SignupInput): Promise<AuthActionResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: mapZodIssues(parsed.error.issues),
    };
  }

  const forgotRl = checkSlidingWindowRateLimit(
    `forgot:${parsed.data.email.toLowerCase()}`,
    5,
    15 * 60 * 1000
  );
  if (!forgotRl.allowed) {
    return {
      ok: false,
      error: `Too many reset requests. Please try again in ${forgotRl.retryAfterSec}s.`,
    };
  }

  const supabase = await createClient();
  const { appUrl } = getPublicEnv();

  // Security: Public signup ONLY forwards requested_role ('student' | 'faculty').
  // The Postgres handle_new_user() trigger ALWAYS initializes role = 'student'
  // and flags faculty requests with approval_status = 'pending'.
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback`,
      data: {
        full_name: parsed.data.fullName,
        requested_role: parsed.data.requestedRole,
        roll_or_employee_id: parsed.data.rollOrEmployeeId,
        department_id: parsed.data.departmentId || null,
        phone: parsed.data.phone || null,
      },
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data.session) {
    return {
      ok: true,
      message:
        parsed.data.requestedRole === "faculty"
          ? "Account created! Confirm your email if prompted — your faculty account will remain pending until an administrator approves it."
          : "Account created! Please check your email inbox to confirm your address before signing in.",
      redirectTo: "/login?registered=1",
    };
  }

  const destination =
    parsed.data.requestedRole === "faculty" ? "/pending-approval" : "/student";

  return {
    ok: true,
    message:
      parsed.data.requestedRole === "faculty"
        ? "Faculty request submitted. Waiting for administrator approval."
        : "Welcome to CampusFlow!",
    redirectTo: destination,
  };
}

export async function forgotPasswordAction(
  input: ForgotPasswordInput
): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: mapZodIssues(parsed.error.issues),
    };
  }

  const forgotRl = checkSlidingWindowRateLimit(
    `forgot:${parsed.data.email.toLowerCase()}`,
    5,
    15 * 60 * 1000
  );
  if (!forgotRl.allowed) {
    return {
      ok: false,
      error: `Too many reset requests. Please try again in ${forgotRl.retryAfterSec}s.`,
    };
  }

  const supabase = await createClient();
  const { appUrl } = getPublicEnv();

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    message:
      "If an account exists for that email, a password reset link has been dispatched.",
  };
}

export async function resetPasswordAction(
  input: ResetPasswordInput
): Promise<AuthActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: mapZodIssues(parsed.error.issues),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    message: "Password updated successfully. You can now sign in.",
    redirectTo: "/login",
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
