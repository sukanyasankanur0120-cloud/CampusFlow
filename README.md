# CampusFlow

**One Campus. One Platform. Everything Connected.**

CampusFlow is a production-style full-stack campus complaint and facility operations platform built with **Next.js 16 (App Router, TypeScript strict)**, **Tailwind CSS v4**, **Radix UI**, **Recharts**, **Supabase (PostgreSQL, Auth, Storage, Realtime, RLS)**, and server-side **Google Gemini AI (`@google/genai`)**.

---

## Key Capabilities
- **6 Role-Scoped Portals (Registry-Driven)**: Student, Faculty (admin-approved, department-scoped), Hostel Warden (block-scoped), Operations Staff (assignment-only), Campus Security (Digital ID verification, isolated from complaints), and Campus Administrator — enforced via Next.js 16 Proxy, server guards, and PostgreSQL RLS on all 16 tables + 3 Storage buckets.
- **Digital Campus ID (`/id` & `/api/id/verify`)**: Every authenticated user gets a verifiable campus ID card with an HMAC-SHA256 signed 5-minute QR token (`APP_SECRET`), live countdown, and audited verification endpoint for staff, wardens, security, and admins.
- **Anonymous Reporting & Crowd Support ("Me Too")**: Students/faculty can file anonymous complaints whose reporter identity is masked at both SQL view (`v_complaints_safe`) and server query layers (revealable only via an audited admin action with mandatory reason), plus one-click "Me too" upvoting with automatic priority escalation thresholds and critical hazard auto-elevation.
- **QR Smart Reporting**: Cryptographically random opaque QR tokens (`/r/[token]`), downloadable 512px PNGs, printable A4 poster sheets (`/admin/qr/print`), in-app camera scanner (`/scan`) with manual room-code fallback, and scan count tracking.
- **Accountable 10-State Workflow**: Auto-generated `CF-YYYY-NNNNNN` ticket IDs, priority + category SLA deadlines, client-side photo compression (up to 4 photos), `localStorage` draft autosave, mandatory resolution proof photos, 7-day reopen window, 1–5 star verification feedback, and append-only `status_history` & `audit_logs`.
- **Operations Analytics & Exports**: Server-aggregated Recharts dashboards (Admin campus-wide & Faculty department-scoped) covering volume over time, status/category/priority breakdowns, backlog aging (`0-2d`, `3-7d`, `8-14d`, `15d+`), peak hours/weekdays, satisfaction trend, department & staff performance, location hotspots, chronic **Recurring Problems (3+ in 30d)**, formula-safe CSV exports, and print-ready PDF reports.
- **Safe Server-Only CampusFlow AI**: Optional human-reviewed triage suggestions (with accuracy tracking), admin thread summarization, two-stage (`pg_trgm` + Gemini) duplicate detection, and a natural-language admin analytics assistant constrained to **6 whitelisted parameterized templates (never raw SQL)** with deterministic fallback if `GEMINI_API_KEY` is missing.
- **Realtime & PWA**: Supabase Realtime notifications bell + live toasts, dark/light themes, installable Web App Manifest (`/manifest.webmanifest`), and hardened CSP/HSTS/security headers.

---

## Setup in Under 10 Steps

1. **Clone the repository**
   ```bash
   git clone <your-repo-url> campusflow
   cd campusflow
   ```
2. **Install dependencies** (requires Node.js 20+ and npm 10+)
   ```bash
   npm install
   ```
3. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY` — Server-only secret/service-role key (never exposed to browser)
   - `GEMINI_API_KEY` — Optional server-only Gemini API key (app works fully without it via fallback)
   - `APP_SECRET` — Server-only random 32+ character secret used to HMAC-sign Digital Campus ID tokens (`/id` & `/api/id/verify`)
   - `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` (or production URL)
4. **Apply SQL migrations in Supabase**
   Open your Supabase Dashboard → **SQL Editor**, paste the entire contents of [`supabase/all_migrations.sql`](supabase/all_migrations.sql) (migrations `0001`–`0022`), and click **Run**.
5. **Seed development data** (`is_seed = true`)
   ```bash
   npm run seed
   ```
   *(To reset demo data later without touching real user records, run `npm run reset:demo`.)*
6. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
7. **Run verification suites**
   ```bash
   npm run typecheck
   npm run lint
   npm run test:unit
   npm run test:rls
   npm run build
   npm run test:e2e
   ```

---

## npm Scripts
| Script | Purpose |
|---|---|
| `npm run dev` | Start Next.js 16 Turbopack dev server on `http://localhost:3000` |
| `npm run build` / `npm run start` | Production build & server |
| `npm run typecheck` | TypeScript strict check (`tsc --noEmit`) |
| `npm run lint` | ESLint 9 + Next.js Core Web Vitals & React 19 checks |
| `npm run seed` | Idempotently seed 6 departments, 25 locations/QRs, 11 users, 60 complaints (`is_seed = true`) |
| `npm run reset:demo` | Purge only `is_seed = true` records and re-seed cleanly |
| `npm run db:bundle` | Regenerate `supabase/all_migrations.sql` from `supabase/migrations/*.sql` |
| `npm run test:unit` | Run Vitest unit tests (state machine, SLA, analytics, CSV, AI safety/fallbacks) |
| `npm run test:rls` | Run live PostgreSQL RLS security tests against Supabase |
| `npm run test:e2e` | Run Playwright end-to-end tests against real Next.js + Supabase |

---

## Development Demo Accounts
All seeded development accounts below are live in Supabase after running `npm run seed`:

| Role | Email | Password | Name | Department / Unit |
|---|---|---|---|---|
| **Admin** | `admin@campusflow.edu` | `CampusFlow@2026!` | Dr. Arvind Kulkarni | Estate & Facilities Maintenance |
| **Faculty** | `faculty.cse@campusflow.edu` | `CampusFlow@2026!` | Prof. Meera Nair | Computer Science & Engineering |
| **Faculty** | `faculty.ece@campusflow.edu` | `CampusFlow@2026!` | Prof. Rajeshwar Rao | Electronics & Communication |
| **Warden** | `warden.hostelA@campusflow.edu` | `CampusFlow@2026!` | Mr. Prakash Joshi | Hostel Block A (Boys) |
| **Security** | `security.gate@campusflow.edu` | `CampusFlow@2026!` | Inspector Vikram Singh | Housekeeping & Campus Security |
| **Staff** | `staff.maint@campusflow.edu` | `CampusFlow@2026!` | Suresh Verma | Estate & Facilities Maintenance |
| **Staff** | `staff.it@campusflow.edu` | `CampusFlow@2026!` | Kavita Deshmukh | IT & Campus Network |
| **Staff** | `staff.hk@campusflow.edu` | `CampusFlow@2026!` | Ramesh Yadav | Housekeeping & Campus Security |
| **Student** | `student1@campusflow.edu` | `CampusFlow@2026!` | Aarav Sharma (`23CSE001`) | Computer Science & Engineering |
| **Student** | `student2@campusflow.edu` | `CampusFlow@2026!` | Diya Patel (`23CSE014`) | Computer Science & Engineering |
| **Student** | `student3@campusflow.edu` | `CampusFlow@2026!` | Rohan Iyer (`23ECE022`) | Electronics & Communication |
| **Student** | `student4@campusflow.edu` | `CampusFlow@2026!` | Ananya Krishnan (`24CSE045`) | Computer Science & Engineering |
| **Student** | `student5@campusflow.edu` | `CampusFlow@2026!` | Kabir Menon (`24ECE067`) | Electronics & Communication |
| **Student** | `student6@campusflow.edu` | `CampusFlow@2026!` | Neha Deshpande (`24CSE078`) | Computer Science & Engineering |
| **Student** | `student7@campusflow.edu` | `CampusFlow@2026!` | Siddharth Kulkarni (`25ECE019`) | Electronics & Communication |
| **Student** | `student8@campusflow.edu` | `CampusFlow@2026!` | Ishita Banerjee (`25CSE033`) | Computer Science & Engineering |

---

## Documentation Index
- [Project Plan](docs/PROJECT_PLAN.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Software Requirements Specification (SRS)](docs/SRS.md)
- [Database Schema & ER Diagram](docs/DATABASE_SCHEMA.md)
- [Server Actions & API Documentation](docs/API_DOCUMENTATION.md)
- [Security Architecture, RLS Matrix & Threat Model](docs/SECURITY.md)
- [Roles & Permissions Matrix](docs/ROLES_PERMISSIONS.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
- [Assumptions Log](docs/ASSUMPTIONS.md)
- [Viva Preparation (40 Q&A)](docs/VIVA_PREP.md)
- [Complete Final Project Report](docs/FINAL_REPORT.md)
- [7-Minute Live Demo Script](docs/DEMO_SCRIPT.md)
- [Future Scope](docs/FUTURE_SCOPE.md)
- [Coding Conventions (`AGENTS.md`)](AGENTS.md)
