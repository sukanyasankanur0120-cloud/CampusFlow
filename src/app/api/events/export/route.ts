import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toCsv } from "@/lib/analytics/metrics";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || !["admin", "faculty"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const eventId = request.nextUrl.searchParams.get("eventId");
  const admin = createAdminClient();
  let query = admin
    .from("event_checkins")
    .select("event_id, user_id, method, checked_in_at")
    .order("checked_in_at", { ascending: false })
    .limit(500);
  if (eventId) query = query.eq("event_id", eventId);

  const [{ data: checkins }, { data: events }, { data: profiles }] = await Promise.all([
    query,
    admin.from("events").select("id, title"),
    admin.from("profiles").select("id, full_name, email, roll_or_employee_id"),
  ]);

  const evMap = new Map((events ?? []).map((e) => [e.id, e.title]));
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const csv = toCsv(
    ["Event", "Attendee", "Roll/Emp ID", "Email", "Check-in Method", "Checked In At"],
    (checkins ?? []).map((c) => {
      const p = profMap.get(c.user_id);
      return [
        evMap.get(c.event_id) ?? c.event_id,
        p?.full_name ?? "",
        p?.roll_or_employee_id ?? "",
        p?.email ?? "",
        c.method,
        c.checked_in_at,
      ];
    })
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campusflow-event-checkins.csv"`,
    },
  });
}
