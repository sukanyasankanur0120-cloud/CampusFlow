/**
 * ============================================================================
 * DEVELOPMENT DEMO DATA RESET — CampusFlow
 * ============================================================================
 * Safely removes ONLY seeded records (`is_seed = true`) without touching any
 * real production user records (`is_seed = false`), then re-runs scripts/seed.ts.
 *
 * Usage:
 *   npm run reset:demo              # Purge seed rows & re-seed cleanly
 *   npm run reset:demo -- --purge   # Purge seed rows only
 * ============================================================================
 */

import dotenv from "dotenv";
import path from "node:path";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient<Database>(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function resetDemoData() {
  const purgeOnly = process.argv.includes("--purge");
  console.log("Resetting CampusFlow DEVELOPMENT SEED DATA (`is_seed = true` only)...\n");

  // Delete child rows in FK-safe order (only where is_seed = true)
  const tables: Array<
    | "notifications"
    | "feedback"
    | "comments"
    | "assignments"
    | "complaint_images"
    | "complaints"
    | "announcements"
  > = [
    "notifications",
    "feedback",
    "comments",
    "assignments",
    "complaint_images",
    "complaints",
    "announcements",
  ];

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("is_seed", true);
    if (error) {
      console.warn(`  Warning deleting ${table}: ${error.message}`);
    } else {
      console.log(`  ✓ Purged seeded rows from ${table}`);
    }
  }

  if (purgeOnly) {
    console.log("\n✅ Seeded demo records purged (real `is_seed = false` records untouched).");
    return;
  }

  console.log("\nRe-seeding fresh 90-day CampusFlow demo dataset...\n");
  execSync("npx tsx scripts/seed.ts", { stdio: "inherit" });
}

resetDemoData().catch((err) => {
  console.error("❌ Reset failed:", err);
  process.exit(1);
});
