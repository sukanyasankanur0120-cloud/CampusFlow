/**
 * Live PostgreSQL Row-Level Security (RLS) verification suite against Supabase.
 *
 * Prerequisites:
 *  1. Apply `supabase/all_migrations.sql` to your Supabase project.
 *  2. Run `npm run seed` to create seeded roles & sample complaints.
 *  3. Execute `npm run test:rls`.
 */

import dotenv from "dotenv";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const SEED_PASSWORD = "CampusFlow@2026!";

function createAnonClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function signInAs(email: string) {
  const client = createAnonClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password: SEED_PASSWORD,
  });
  if (error || !data.user) {
    throw new Error(`Failed to sign in as ${email}: ${error?.message ?? "unknown"}`);
  }
  return { client, userId: data.user.id };
}

describe("Supabase PostgreSQL RLS Security Guarantees", () => {
  let adminService: SupabaseClient<Database>;
  let student1ComplaintId: string;
  let student2ComplaintId: string;
  let unassignedComplaintId: string;
  let staffMaintAssignedComplaintId: string;

  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Missing Supabase env vars in .env.local");
    }

    adminService = createServiceClient();

    // Verify migrations + seed data exist before running assertions
    const { data: profiles, error: schemaErr } = await adminService
      .from("profiles")
      .select("id, email, role")
      .in("email", [
        "student1@campusflow.edu",
        "student2@campusflow.edu",
        "staff.maint@campusflow.edu",
        "admin@campusflow.edu",
      ]);

    if (schemaErr) {
      throw new Error(
        `Database migrations are not applied yet (${schemaErr.message}). Paste supabase/all_migrations.sql in Supabase SQL Editor and run 'npm run seed' first.`
      );
    }

    const byEmail = new Map(profiles.map((p) => [p.email, p.id]));
    const student1Id = byEmail.get("student1@campusflow.edu");
    const student2Id = byEmail.get("student2@campusflow.edu");
    const staffMaintId = byEmail.get("staff.maint@campusflow.edu");

    if (!student1Id || !student2Id || !staffMaintId) {
      throw new Error("Seed users missing. Run 'npm run seed' before 'npm run test:rls'.");
    }

    const { data: s1Comp } = await adminService
      .from("complaints")
      .select("id")
      .eq("reporter_id", student1Id)
      .limit(1)
      .single();

    const { data: s2Comp } = await adminService
      .from("complaints")
      .select("id")
      .eq("reporter_id", student2Id)
      .limit(1)
      .single();

    const { data: unassignedComp } = await adminService
      .from("complaints")
      .select("id")
      .eq("status", "submitted")
      .limit(1)
      .single();

    const { data: staffAssign } = await adminService
      .from("assignments")
      .select("complaint_id")
      .eq("staff_id", staffMaintId)
      .eq("is_active", true)
      .limit(1)
      .single();

    if (!s1Comp || !s2Comp || !unassignedComp || !staffAssign) {
      throw new Error("Seed complaints/assignments missing. Run 'npm run seed'.");
    }

    student1ComplaintId = s1Comp.id;
    student2ComplaintId = s2Comp.id;
    unassignedComplaintId = unassignedComp.id;
    staffMaintAssignedComplaintId = staffAssign.complaint_id;
  });

  it("1. A student can read their own complaint but CANNOT read another student's complaint", async () => {
    const { client: student1, userId: student1Id } = await signInAs(
      "student1@campusflow.edu"
    );

    const { data: ownRow, error: ownErr } = await student1
      .from("complaints")
      .select("id, reporter_id")
      .eq("id", student1ComplaintId)
      .maybeSingle();

    expect(ownErr).toBeNull();
    expect(ownRow?.id).toBe(student1ComplaintId);
    expect(ownRow?.reporter_id).toBe(student1Id);

    const { data: otherRow, error: otherErr } = await student1
      .from("complaints")
      .select("id")
      .eq("id", student2ComplaintId)
      .maybeSingle();

    expect(otherErr).toBeNull();
    expect(otherRow).toBeNull();

    // Bulk query must ONLY return rows where reporter_id === student1Id
    const { data: allVisible } = await student1
      .from("complaints")
      .select("id, reporter_id");
    expect((allVisible ?? []).length).toBeGreaterThan(0);
    expect((allVisible ?? []).every((c) => c.reporter_id === student1Id)).toBe(true);
  });

  it("2. A student CANNOT escalate their own role to admin", async () => {
    const { client: student1, userId: student1Id } = await signInAs(
      "student1@campusflow.edu"
    );

    const { error: updateErr } = await student1
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", student1Id);

    // Must fail via RLS WITH CHECK and/or trigger exception (42501)
    expect(updateErr).not.toBeNull();

    // Double check DB value remains strictly 'student'
    const { data: verifiedProfile } = await adminService
      .from("profiles")
      .select("role")
      .eq("id", student1Id)
      .single();

    expect(verifiedProfile?.role).toBe("student");
  });

  it("3. Staff CANNOT read unassigned complaints and CAN read assigned complaints", async () => {
    const { client: staffMaint, userId: staffMaintId } = await signInAs(
      "staff.maint@campusflow.edu"
    );

    // Cannot read submitted/unassigned complaint
    const { data: unassignedRow, error: unassignedErr } = await staffMaint
      .from("complaints")
      .select("id")
      .eq("id", unassignedComplaintId)
      .maybeSingle();

    expect(unassignedErr).toBeNull();
    expect(unassignedRow).toBeNull();

    // Can read actively assigned complaint
    const { data: assignedRow, error: assignedErr } = await staffMaint
      .from("complaints")
      .select("id")
      .eq("id", staffMaintAssignedComplaintId)
      .maybeSingle();

    expect(assignedErr).toBeNull();
    expect(assignedRow?.id).toBe(staffMaintAssignedComplaintId);

    // Every complaint visible to staff must have an active assignment to staffMaintId
    const { data: visibleComplaints } = await staffMaint
      .from("complaints")
      .select("id");
    const { data: myAssignments } = await adminService
      .from("assignments")
      .select("complaint_id")
      .eq("staff_id", staffMaintId)
      .eq("is_active", true);

    const assignedSet = new Set((myAssignments ?? []).map((a) => a.complaint_id));
    expect((visibleComplaints ?? []).every((c) => assignedSet.has(c.id))).toBe(true);
  });

  it("4. Admin CAN read all seeded complaints across students and departments", async () => {
    const { client: adminClient } = await signInAs("admin@campusflow.edu");

    const { count, error } = await adminClient
      .from("complaints")
      .select("id", { count: "exact", head: true });

    expect(error).toBeNull();
    expect(count ?? 0).toBeGreaterThanOrEqual(60);
  });
});
