/**
 * ============================================================================
 * DEVELOPMENT SEED DATA — CampusFlow Prompt 2 Modules (A–F)
 * ============================================================================
 * Idempotent, flagged with `is_seed = true`. Safe to re-run after applying
 * migrations 0010–0015 in Supabase SQL Editor.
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
    console.warn(`⚠ Module A skipped (apply 0010_qr_attendance.sql first): ${cErr.message}`);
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
      {
        section_id: section.id,
        student_id: sid,
        enrolled_by: facultyCse,
        is_seed: true,
      },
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
        {
          session_id: sess.id,
          student_id: student1,
          status: "present",
          marked_via: "qr",
          is_seed: true,
        },
        { onConflict: "session_id,student_id" }
      );
    }
  }
  console.log("✓ Seeded Module A (QR Attendance: CS301 Sec A + enrollments + session)");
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
  console.log("\n✅ Prompt 2 module seed complete!");
}

main().catch((err) => {
  console.error("❌ Module seed failed:", err);
  process.exit(1);
});
