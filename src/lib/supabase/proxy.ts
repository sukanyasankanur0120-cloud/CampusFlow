import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getPublicEnv } from "@/lib/env";
import { getPostLoginRoute, ROLE_HOME_ROUTES, type UserRole } from "@/types/domain";

const AUTH_PAGES = new Set(["/login", "/signup"]);

const ROLE_ROUTE_PREFIXES: Array<{ prefix: string; role: UserRole }> = [
  { prefix: "/student", role: "student" },
  { prefix: "/faculty", role: "faculty" },
  { prefix: "/warden", role: "warden" },
  { prefix: "/staff", role: "staff" },
  { prefix: "/security", role: "security" },
  { prefix: "/admin", role: "admin" },
];

export async function updateSessionAndGuard(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always call getUser() so tokens are validated against Supabase Auth server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const matchedRoleRoute = ROLE_ROUTE_PREFIXES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  );
  const isProtectedStatusPage =
    pathname === "/pending-approval" ||
    pathname === "/access-denied" ||
    pathname === "/profile" ||
    pathname === "/notifications" ||
    pathname === "/scan" ||
    pathname === "/id" ||
    pathname.startsWith("/attendance") ||
    pathname.startsWith("/events") ||
    pathname.startsWith("/bookings") ||
    pathname.startsWith("/gate-pass") ||
    pathname.startsWith("/visitors") ||
    pathname.startsWith("/sos") ||
    pathname.startsWith("/lost-found") ||
    pathname.startsWith("/marketplace") ||
    pathname.startsWith("/carpool") ||
    pathname.startsWith("/polls") ||
    pathname.startsWith("/resources") ||
    pathname.startsWith("/opportunities") ||
    pathname.startsWith("/assistant") ||
    pathname.startsWith("/pulse");

  if (!user) {
    if (matchedRoleRoute || isProtectedStatusPage) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      const fullPath = request.nextUrl.search
        ? `${pathname}${request.nextUrl.search}`
        : pathname;
      loginUrl.searchParams.set("redirect", fullPath);
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  // Only query profile when hitting auth pages, role routes, or pending-approval
  if (!matchedRoleRoute && !AUTH_PAGES.has(pathname) && pathname !== "/pending-approval") {
    return supabaseResponse;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, approval_status, is_active")
    .eq("id", user.id)
    .maybeSingle();

  // If DB migrations haven't been run yet or profile missing, avoid crash loops on auth pages
  if (!profile) {
    if (matchedRoleRoute) {
      const deniedUrl = request.nextUrl.clone();
      deniedUrl.pathname = "/access-denied";
      deniedUrl.searchParams.set("reason", "profile_missing");
      return NextResponse.redirect(deniedUrl);
    }
    return supabaseResponse;
  }

  const homeRoute = getPostLoginRoute(profile);

  // Redirect already authenticated users away from /login or /signup
  if (AUTH_PAGES.has(pathname)) {
    const dest = request.nextUrl.clone();
    dest.pathname = homeRoute.split("?")[0] ?? "/";
    dest.search = homeRoute.includes("?") ? `?${homeRoute.split("?")[1]}` : "";
    return NextResponse.redirect(dest);
  }

  // Pending approval guard
  if (profile.approval_status === "pending") {
    if (pathname !== "/pending-approval") {
      const pendingUrl = request.nextUrl.clone();
      pendingUrl.pathname = "/pending-approval";
      pendingUrl.search = "";
      return NextResponse.redirect(pendingUrl);
    }
    return supabaseResponse;
  }

  // Approved users visiting /pending-approval go straight to their role dashboard
  if (pathname === "/pending-approval" && profile.approval_status === "approved") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = ROLE_HOME_ROUTES[profile.role];
    homeUrl.search = "";
    return NextResponse.redirect(homeUrl);
  }

  // Inactive or rejected accounts
  if (!profile.is_active || profile.approval_status === "rejected") {
    if (matchedRoleRoute) {
      const deniedUrl = request.nextUrl.clone();
      deniedUrl.pathname = "/access-denied";
      deniedUrl.searchParams.set(
        "reason",
        !profile.is_active ? "inactive" : "rejected"
      );
      return NextResponse.redirect(deniedUrl);
    }
    return supabaseResponse;
  }

  // Cross-role route protection (allow warden & admin on /security/gate scanner)
  const isSharedGateScanner =
    pathname === "/security/gate" &&
    (profile.role === "security" || profile.role === "warden" || profile.role === "admin");

  if (matchedRoleRoute && profile.role !== matchedRoleRoute.role && !isSharedGateScanner) {
    const deniedUrl = request.nextUrl.clone();
    deniedUrl.pathname = "/access-denied";
    deniedUrl.searchParams.set("required", matchedRoleRoute.role);
    return NextResponse.redirect(deniedUrl);
  }

  return supabaseResponse;
}
