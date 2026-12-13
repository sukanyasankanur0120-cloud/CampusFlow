/**
 * ============================================================================
 * DEVELOPMENT SEED DATA — CampusFlow Prompt 2 Modules (A–F)
 * ============================================================================
 * Idempotent, flagged with `is_seed = true`. Safe to re-run after applying
 * migrations 0010–0015 (or supabase/all_migrations.sql) in Supabase SQL Editor.
 * ============================================================================
 */
import dotenv from "dotenv";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function seedModuleA(
  userByEmail: Map<string, string>,
  deptByCode: Map<string, string>,
  locByCode: Map<string, string>
) {
  const facultyCse = userByEmail.get("faculty.cse@campusflow.edu");
  const student1 = userByEmail.get("student1@campusflow.edu");
  const student2 = userByEmail.get("student2@campusflow.edu");
  if (!facultyCse || !student1) return;

  const { data: course, error: cErr } = await supabase
    .from("courses")
    .upsert(
      {
        code: "CS301",
        name: "Database Management Systems",
        department_id: deptByCode.get("CSE") ?? null,
        credits: 4,
        semester: "Fall 2026",
        is_seed: true,
      },
      { onConflict: "code" }
    )
    .select("id")
    .single();

  if (cErr) {
    console.warn(`⚠ Module A skipped (apply 0010_qr_attendance.sql): ${cErr.message}`);
    return;
  }

  const { data: section } = await supabase
    .from("sections")
    .upsert(
      {
        course_id: course.id,
        name: "Sec A",
        faculty_id: facultyCse,
        academic_term: "2026-27",
        min_attendance_pct: 75,
        is_seed: true,
      },
      { onConflict: "course_id,name,academic_term" }
    )
    .select("id")
    .single();

  if (!section) return;

  for (const sid of [student1, student2].filter((x): x is string => Boolean(x))) {
    await supabase.from("enrollments").upsert(
      { section_id: section.id, student_id: sid, enrolled_by: facultyCse, is_seed: true },
      { onConflict: "section_id,student_id" }
    );
  }

  const { count: existingSess } = await supabase
    .from("class_sessions")
    .select("id", { count: "exact", head: true })
    .eq("section_id", section.id)
    .eq("is_seed", true);

  if ((existingSess ?? 0) === 0) {
    const now = Date.now();
    const { data: sess } = await supabase
      .from("class_sessions")
      .insert({
        section_id: section.id,
        faculty_id: facultyCse,
        location_id: locByCode.get("AB1-F1-LH101") ?? null,
        session_date: new Date(now - 24 * 3600 * 1000).toISOString().slice(0, 10),
        starts_at: new Date(now - 24 * 3600 * 1000).toISOString(),
        ends_at: new Date(now - 23 * 3600 * 1000).toISOString(),
        status: "closed",
        topic: "Normalization & BCNF",
        is_seed: true,
      })
      .select("id")
      .single();

    if (sess) {
      await supabase.from("attendance_records").upsert(
        { session_id: sess.id, student_id: student1, status: "present", marked_via: "qr", is_seed: true },
        { onConflict: "session_id,student_id" }
      );
    }
  }
  console.log("✓ Seeded Module A (QR Attendance)");
}

async function seedModuleB(userByEmail: Map<string, string>) {
  const facultyCse = userByEmail.get("faculty.cse@campusflow.edu");
  const adminId = userByEmail.get("admin@campusflow.edu");
  if (!facultyCse || !adminId) return;

  const { data: club, error } = await supabase
    .from("clubs")
    .upsert(
      {
        name: "ACM & Open Source Society",
        slug: "acm-open-source",
        description: "Weekly coding workshops, hackathons, and systems engineering talks.",
        category: "Technical",
        faculty_advisor_id: facultyCse,
        is_seed: true,
      },
      { onConflict: "slug" }
    )
    .select("id")
    .single();

  if (error) {
    console.warn(`⚠ Module B skipped (apply 0011_events_clubs.sql): ${error.message}`);
    return;
  }

  const { count } = await supabase
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("is_seed", true);

  if ((count ?? 0) === 0) {
    const start = new Date(Date.now() + 48 * 3600 * 1000);
    const end = new Date(start.getTime() + 3 * 3600 * 1000);
    await supabase.from("events").insert({
      club_id: club.id,
      title: "CampusFlow Full-Stack Hackathon Kickoff",
      description: "Team formation, architecture clinic, and live Supabase RLS workshop.",
      venue_text: "Main Auditorium",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      capacity: 120,
      status: "published",
      created_by: facultyCse,
      is_seed: true,
    });
  }
  console.log("✓ Seeded Module B (Events & Clubs)");
}

async function seedModuleC(locByCode: Map<string, string>, userByEmail: Map<string, string>) {
  const adminId = userByEmail.get("admin@campusflow.edu");
  if (!adminId) return;

  const resources = [
    { code: "AB1-SEM301", name: "CSE Seminar Hall 301", resource_type: "seminar_hall" as const, capacity: 120, location_id: locByCode.get("AB1-F3-SEM01") ?? null },
    { code: "AB1-AILAB", name: "AI & Systems Lab 01", resource_type: "lab" as const, capacity: 60, location_id: locByCode.get("AB1-F2-LAB01") ?? null },
    { code: "SPT-COURT02", name: "Indoor Badminton Court 2", resource_type: "sports" as const, capacity: 12, location_id: locByCode.get("SPT-G-COURT") ?? null },
  ];

  let semId: string | null = null;
  for (const r of resources) {
    const { data, error } = await supabase
      .from("bookable_resources")
      .upsert({ ...r, owner_id: adminId, is_seed: true }, { onConflict: "code" })
      .select("id, code")
      .single();
    if (error) {
      console.warn(`⚠ Module C skipped (apply 0012_room_booking_timetable.sql): ${error.message}`);
      return;
    }
    if (data.code === "AB1-SEM301") semId = data.id;
  }

  if (semId) {
    const { count } = await supabase
      .from("timetable_entries")
      .select("id", { count: "exact", head: true })
      .eq("is_seed", true);
    if ((count ?? 0) === 0) {
      await supabase.from("timetable_entries").insert({
        resource_id: semId,
        weekday: 1,
        start_time: "09:00",
        end_time: "10:00",
        course_code: "CS301",
        section_name: "Sec A",
        faculty_name: "Prof. Meera Nair",
        is_seed: true,
      });
    }
  }
  console.log("✓ Seeded Module C (Bookable Resources & Timetable)");
}

async function seedModuleE(userByEmail: Map<string, string>) {
  const facultyCse = userByEmail.get("faculty.cse@campusflow.edu");
  if (!facultyCse) return;

  const { data: visitor, error } = await supabase
    .from("visitors")
    .upsert(
      { full_name: "Dr. Sanjay Deshpande (Guest Speaker)", phone: "+91-9811122233", is_seed: true },
      { onConflict: "phone" }
    )
    .select("id")
    .single();

  if (error) {
    console.warn(`⚠ Module E skipped (apply 0014_visitor_management.sql): ${error.message}`);
    return;
  }

  const start = new Date(Date.now() + 2 * 3600 * 1000);
  const end = new Date(start.getTime() + 4 * 3600 * 1000);
  await supabase.from("visitor_passes").upsert(
    {
      visitor_id: visitor.id,
      host_id: facultyCse,
      purpose: "Guest Lecture on Distributed Databases",
      expected_start: start.toISOString(),
      expected_end: end.toISOString(),
      pass_type: "pre_registered",
      host_approval_status: "approved",
      qr_token: "cfvis_seed_guest_speaker_01",
      status: "scheduled",
      created_by: facultyCse,
      is_seed: true,
    },
    { onConflict: "qr_token" }
  );
  console.log("✓ Seeded Module E (Visitor Management)");
}

async function main() {
  console.log("Seeding CampusFlow Prompt 2 Modules (DEVELOPMENT SEED DATA)...\n");
  const [{ data: profiles }, { data: depts }, { data: locs }] = await Promise.all([
    supabase.from("profiles").select("id, email"),
    supabase.from("departments").select("id, code"),
    supabase.from("locations").select("id, code"),
  ]);

  const userByEmail = new Map((profiles ?? []).map((p) => [p.email, p.id]));
  const deptByCode = new Map((depts ?? []).map((d) => [d.code, d.id]));
  const locByCode = new Map((locs ?? []).map((l) => [l.code, l.id]));

  await seedModuleA(userByEmail, deptByCode, locByCode);
  await seedModuleB(userByEmail);
  await seedModuleC(locByCode, userByEmail);
  await seedModuleE(userByEmail);
  console.log("\n✅ Prompt 2 module seed complete!");
}

main().catch((err) => {
  console.error("❌ Module seed failed:", err);
  process.exit(1);
});
