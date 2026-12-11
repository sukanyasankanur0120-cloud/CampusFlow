# CampusFlow

**One Campus. One Platform. Everything Connected.**

CampusFlow is a production-grade full-stack campus complaint and facility operations platform built with Next.js (App Router, TypeScript strict), Tailwind CSS, shadcn/ui-inspired Radix primitives, Supabase (Postgres, Auth, Storage, Realtime, RLS), and server-side Google Gemini AI.

## Documentation
- [Project Plan](docs/PROJECT_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Software Requirements Specification (SRS)](docs/SRS.md)
- [Database Schema & ER Diagram](docs/DATABASE_SCHEMA.md)
- [Security & RLS Policy Matrix](docs/SECURITY.md)
- [Roles & Permissions Matrix](docs/ROLES_PERMISSIONS.md)
- [Assumptions](docs/ASSUMPTIONS.md)
- [Coding Conventions (`AGENTS.md`)](AGENTS.md)

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env.local` and supply your Supabase and Gemini credentials:
```bash
cp .env.example .env.local
```

> **Security:** Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` to client code.

### 2. Install Dependencies
```bash
npm install
```

### 3. Apply Database Migrations to Supabase
All versioned SQL migrations live in `supabase/migrations/` (`0001` through `0006`) and are bundled into a single idempotent file at `supabase/all_migrations.sql`.

**Option A — Supabase SQL Editor (recommended when CLI is not linked):**
1. Open your Supabase Dashboard: `https://supabase.com/dashboard/project/gqomyonxomlnpwohegqn/sql/new`
2. Open [`supabase/all_migrations.sql`](supabase/all_migrations.sql) and copy its entire contents.
3. Paste into the SQL Editor and click **Run**.
4. Verify all 14 tables appear under **Table Editor** and all 3 buckets (`complaint-evidence`, `resolution-proof`, `avatars`) appear under **Storage**.

**Option B — Supabase CLI (if you have a PAT and DB password):**
```bash
npx supabase login
npx supabase link --project-ref gqomyonxomlnpwohegqn
npx supabase db push
```

### 4. Seed Development Data
After applying migrations, run the idempotent seed script (all seeded records are marked `is_seed = true`):
```bash
npm run seed
```

This creates:
- **6 departments** (`CSE`, `ECE`, `IT`, `MAINT`, `HOSTEL`, `HKSEC`)
- **10 complaint categories** with default routing & SLA hours
- **25 campus locations** across academic blocks, labs, hostels, library, canteen, washrooms, parking, and sports complex — each with an active QR token
- **11 user accounts** (1 admin, 2 faculty, 3 staff, 5 students)
- **60 sample complaints** distributed across the last 90 days with varied statuses, assignments, comments, feedback, and announcements

### 5. Development Seed Account Credentials
**Default password for all seeded accounts:** `CampusFlow@2026!`

| Role | Email | Name | ID | Department |
|---|---|---|---|---|
| **Admin** | `admin@campusflow.edu` | Dr. Arvind Kulkarni | `ADM-001` | Estate & Facilities Maintenance |
| **Faculty** | `faculty.cse@campusflow.edu` | Prof. Meera Nair | `FAC-CSE-101` | Computer Science & Engineering |
| **Faculty** | `faculty.ece@campusflow.edu` | Prof. Rajeshwar Rao | `FAC-ECE-102` | Electronics & Communication |
| **Staff** | `staff.maint@campusflow.edu` | Suresh Verma | `STF-MNT-201` | Estate & Facilities Maintenance |
| **Staff** | `staff.it@campusflow.edu` | Kavita Deshmukh | `STF-IT-202` | IT & Campus Network |
| **Staff** | `staff.hk@campusflow.edu` | Ramesh Yadav | `STF-HK-203` | Housekeeping & Campus Security |
| **Student** | `student1@campusflow.edu` | Aarav Sharma | `23CSE001` | Computer Science & Engineering |
| **Student** | `student2@campusflow.edu` | Diya Patel | `23CSE014` | Computer Science & Engineering |
| **Student** | `student3@campusflow.edu` | Rohan Iyer | `23ECE022` | Electronics & Communication |
| **Student** | `student4@campusflow.edu` | Ananya Krishnan | `24CSE045` | Computer Science & Engineering |
| **Student** | `student5@campusflow.edu` | Kabir Menon | `24ECE067` | Electronics & Communication |

### 6. Run Locally & Verify
```bash
npm run dev          # http://localhost:3000
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint
npm run build        # Production build
npm run test:unit    # Unit tests (Vitest)
npm run test:rls     # Live Supabase RLS security tests (requires migrations + seed)
```
