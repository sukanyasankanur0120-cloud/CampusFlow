# CampusFlow — Project Plan

**Tagline:** *"One Campus. One Platform. Everything Connected."*

## 1. Vision & Objectives
CampusFlow is a production-grade campus complaint, maintenance, and facility operations platform built for universities and colleges. It connects Students, Faculty, Maintenance/Operations Staff, and Campus Administrators through QR-tagged locations, structured ticket workflows, SLA tracking, AI-assisted triage (Gemini), and role-scoped visibility enforced at the database layer via PostgreSQL Row Level Security (RLS).

## 2. Three-Prompt Execution Roadmap

### Phase 1 — Foundation, Database, Auth & Design System (Prompt 1)
- **Planning & Documentation**: Project plan, architecture, SRS, ER schema, security model, RBAC matrix, assumptions, and `AGENTS.md`.
- **Project Scaffold**: Next.js (App Router, TypeScript strict), Tailwind CSS, shadcn/ui, ESLint, Prettier, Vitest, Playwright, feature-based architecture (`src/features/*`, `src/server/*`).
- **Database & Security**:
  - 14 PostgreSQL tables, enums, sequences, constraints, indexes, and 6 trigger suites in versioned `supabase/migrations/`.
  - Strict RLS enabled on every table plus privilege-escalation protection.
  - 3 Supabase Storage buckets (`complaint-evidence`, `resolution-proof`, `avatars`) with MIME/size caps and RLS policies.
  - Idempotent development seed script (`scripts/seed.ts`) with 6 departments, 25 locations, 10 categories, 11 users across all 4 roles, and ~60 complaints across 90 days.
- **Authentication & Authorization**:
  - Signup (student & pending-approval faculty), login, logout, forgot/reset password.
  - Session middleware + server-side role guards redirecting to `/student`, `/faculty`, `/staff`, `/admin`, `/pending-approval`, or `/access-denied`.
- **Design System & UI Kit**:
  - Navy `#101828`, Blue `#3B82F6`, Background `#F7F9FC`, semantic status tokens, Inter font, light/dark themes.
  - Reusable `AppShell`, `PageHeader`, `StatCard`, `DataTable`, `StatusBadge`, `PriorityBadge`, `EmptyState`, `ErrorState`, `Skeleton`, `ConfirmDialog`, `Toaster`, `FormField`, `FileDropzone`, `ThemeToggle`.
  - Polished responsive landing page (`/`) and styled dashboard shells for each role.
- **Verification**: Build, lint, typecheck, Vitest RLS tests, browser visual verification across roles.

### Phase 2 — Core Complaint Lifecycle, QR & AI Triage (Prompt 2)
- Student & Faculty complaint submission with `FileDropzone` evidence upload and QR code scanning (`html5-qrcode`) to auto-populate location.
- Server-only Gemini AI triage service: category suggestion, priority recommendation, description summarization, and near-duplicate detection against open complaints at the same location.
- Complaint detail workspace: status timeline (`status_history`), evidence vs. resolution proof galleries, threaded comments (with internal staff/admin notes), and post-resolution 1–5 star feedback.
- Staff workbench: assigned tickets queue, accept/reject assignment (with mandatory rejection reason), status transitions (`accepted` → `in_progress` → `resolved`), and resolution proof upload.
- Realtime notifications bell and notifications feed powered by Supabase Realtime.

### Phase 3 — Admin Operations, Analytics & Hardening (Prompt 3)
- Admin operations center: faculty approval queue, staff/admin account provisioning, department & location CRUD, QR code generator/printable poster sheets (`qrcode`), announcement broadcasting, and audit log explorer.
- Analytics & SLA dashboard (Recharts): complaint volume over 90 days, category/priority breakdown, department turnaround time, SLA compliance rate, staff workload, and hotspot buildings/rooms.
- End-to-end Playwright test suite covering student, faculty, staff, and admin journeys.
- Performance optimization, accessibility audit, and deployment checklist.

## 3. Quality Gates (Every Phase)
1. `npm run typecheck` passes with zero TypeScript errors (`strict: true`).
2. `npm run lint` passes with zero ESLint errors.
3. `npm run build` produces a clean production Next.js build.
4. Security boundaries verified: no service-role or Gemini key in client bundles; RLS tested against Supabase.
5. Responsive visual verification in a real browser across desktop and mobile viewports.
