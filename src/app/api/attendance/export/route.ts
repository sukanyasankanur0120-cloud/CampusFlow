import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toCsv } from "@/lib/analytics/metrics";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, approval_status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    !profile.is_active ||
    profile.approval_status !== "approved" ||
    (profile.role !== "faculty" && profile.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const sectionId = request.nextUrl.searchParams.get("sectionId");
  const admin = createAdminClient();

  const { data: sessions, error } = await admin
    .from("class_sessions")
    .select("id, section_id, session_date, topic, status")
    .order("session_date", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const filteredSessions = sectionId
    ? (sessions ?? []).filter((s) => s.section_id === sectionId)
    : (sessions ?? []);

  const sessionIds = filteredSessions.map((s) => s.id);
  const [{ data: records }, { data: profiles }] = await Promise.all([
    sessionIds.length
      ? admin
          .from("attendance_records")
          .select("session_id, student_id, status, marked_at, marked_via, override_reason")
          .in("session_id", sessionIds)
      : Promise.resolve({ data: [] }),
    admin.from("profiles").select("id, full_name, email, roll_or_employee_id"),
  ]);

  const sessMap = new Map(filteredSessions.map((s) => [s.id, s]));
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  const headers = [
    "Session Date",
    "Topic",
    "Student Name",
    "Roll ID",
    "Email",
    "Status",
    "Marked Via",
    "Marked At",
    "Override Reason",
  ];

  const rows = (records ?? []).map((r) => {
    const sess = sessMap.get(r.session_id);
    const prof = profMap.get(r.student_id);
    return [
      sess?.session_date ?? "",
      sess?.topic ?? "",
      prof?.full_name ?? "",
      prof?.roll_or_employee_id ?? "",
      prof?.email ?? "",
      r.status,
      r.marked_via,
      r.marked_at,
      r.override_reason ?? "",
    ];
  });

  const csv = toCsv(headers, rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campusflow-attendance-report.csv"`,
    },
  });
}
