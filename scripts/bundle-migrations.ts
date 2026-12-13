import fs from "node:fs";
import path from "node:path";

const migrationsDir = path.resolve(process.cwd(), "supabase", "migrations");
const outputFile = path.resolve(process.cwd(), "supabase", "all_migrations.sql");

const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const header = `-- ============================================================================
-- CampusFlow — Combined SQL Migrations Bundle
-- Generated from supabase/migrations/ (${files.length} files)
-- Safe to run in Supabase Dashboard -> SQL Editor (idempotent)
-- Note: Not wrapped in a single BEGIN/COMMIT so ALTER TYPE ADD VALUE statements
-- commit cleanly before subsequent statements reference new enum values.
-- ============================================================================

`;

const body = files
  .map((file) => {
    const content = fs.readFileSync(path.join(migrationsDir, file), "utf8").trim();
    return `-- >>> BEGIN ${file}\n${content}\n-- <<< END ${file}\n`;
  })
  .join("\n");

const footer = `\n-- End of CampusFlow migrations bundle\n`;

fs.writeFileSync(outputFile, `${header}${body}${footer}`, "utf8");
console.log(`Bundled ${files.length} migration files into ${outputFile}`);
