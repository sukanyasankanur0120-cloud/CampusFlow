import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const admin = createAdminClient();

  // Complaints searched strictly via caller's RLS-enforced Supabase client!
  const [{ data: complaints }, { data: events }, { data: resources }, { data: listings }, { data: opps }] =
    await Promise.all([
      supabase
        .from("complaints")
        .select("id, ticket_id, title, status")
        .or(`title.ilike.${pattern},ticket_id.ilike.${pattern}`)
        .limit(5),
      admin
        .from("events")
        .select("id, title, venue_text")
        .eq("status", "published")
        .ilike("title", pattern)
        .limit(5),
      admin
        .from("study_resources")
        .select("id, title, subject")
        .eq("approval_status", "approved")
        .ilike("title", pattern)
        .limit(5),
      admin
        .from("marketplace_listings")
        .select("id, title, category")
        .eq("status", "active")
        .ilike("title", pattern)
        .limit(5),
      admin
        .from("opportunities")
        .select("id, title, organization")
        .eq("is_active", true)
        .ilike("title", pattern)
        .limit(5),
    ]);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const complaintHref = (id: string) => {
    if (profile?.role === "admin") return `/admin/complaints/${id}`;
    if (profile?.role === "faculty") return `/faculty/complaints/${id}`;
    if (profile?.role === "staff") return `/staff/tasks/${id}`;
    return `/student/complaints/${id}`;
  };

  const results = [
    ...(complaints ?? []).map((c) => ({
      type: "Complaint",
      title: `${c.ticket_id}: ${c.title}`,
      href: complaintHref(c.id),
    })),
    ...(events ?? []).map((e) => ({
      type: "Event",
      title: e.title,
      href: "/events",
    })),
    ...(resources ?? []).map((r) => ({
      type: "Resource",
      title: `${r.subject} — ${r.title}`,
      href: "/resources",
    })),
    ...(listings ?? []).map((l) => ({
      type: "Marketplace",
      title: l.title,
      href: "/marketplace",
    })),
    ...(opps ?? []).map((o) => ({
      type: "Opportunity",
      title: `${o.title} (${o.organization})`,
      href: "/opportunities",
    })),
  ];

  return NextResponse.json({ results });
}
