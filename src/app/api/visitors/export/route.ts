import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toCsv } from "@/lib/analytics/metrics";

export async function GET() {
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

  if (!profile || !profile.is_active || !["admin", "security"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: passes }, { data: visitors }, { data: profiles }] = await Promise.all([
    admin
      .from("visitor_passes")
      .select("id, visitor_id, host_id, purpose, vehicle_number, expected_start, expected_end, pass_type, status")
      .order("expected_start", { ascending: false })
      .limit(500),
    admin.from("visitors").select("id, full_name, phone, is_blacklisted"),
    admin.from("profiles").select("id, full_name"),
  ]);

  const vMap = new Map((visitors ?? []).map((v) => [v.id, v]));
  const pMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const csv = toCsv(
    ["Visitor Name", "Phone", "Host", "Purpose", "Vehicle", "Type", "Status", "Expected Start", "Expected End"],
    (passes ?? []).map((p) => {
      const v = vMap.get(p.visitor_id);
      return [
        v?.full_name ?? "",
        v?.phone ?? "",
        pMap.get(p.host_id) ?? "",
        p.purpose,
        p.vehicle_number ?? "",
        p.pass_type,
        p.status,
        p.expected_start,
        p.expected_end,
      ];
    })
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campusflow-visitor-report.csv"`,
    },
  });
}
