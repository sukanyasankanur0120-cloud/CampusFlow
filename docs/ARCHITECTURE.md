# CampusFlow — System Architecture

## 1. High-Level Overview
CampusFlow is a full-stack web application built on **Next.js (App Router)** and **Supabase**, augmented with server-side **Google Gemini API** intelligence. Business logic is isolated under `src/server/` and decoupled from React UI components under `src/features/` and `src/components/`.

```mermaid
flowchart TB
    Browser["Browser Client (React 19 + Tailwind + shadcn/ui)"]
    Middleware["Next.js Middleware (Session Refresh + Role Route Guard)"]
    RSC["Next.js Server Components & Route Handlers (src/app, src/server)"]
    SupaAuth["Supabase Auth (JWT Cookies via @supabase/ssr)"]
    SupaDB["Supabase Postgres + RLS + Triggers + Realtime"]
    SupaStorage["Supabase Storage (complaint-evidence, resolution-proof, avatars)"]
    Gemini["Google Gemini API (Server-Only AI Triage)"]

    Browser --> Middleware
    Middleware --> RSC
    Middleware <--> SupaAuth
    Browser <-->|"Anon/Publishable Key (RLS-Enforced)"| SupaDB
    Browser <-->|"Signed URLs / RLS Storage Policies"| SupaStorage
    RSC <-->|"User Session Client (RLS-Enforced)"| SupaDB
    RSC <-->|"Service-Role Client (Admin-Verified Only)"| SupaAuth
    RSC <-->|"Service-Role Client (Admin-Verified Only)"| SupaDB
    RSC -->|"GEMINI_API_KEY (Server-Only)"| Gemini
```

## 2. Folder Architecture
```text
CampusFlow/
├── docs/                        # Engineering specifications & living docs
├── scripts/                     # CLI utilities (seed.ts, generate-types, etc.)
├── supabase/
│   ├── migrations/              # Numbered, idempotent SQL migrations
│   └── all_migrations.sql       # Single-file combined SQL for SQL Editor fallback
├── tests/
│   ├── unit/                    # Vitest unit tests
│   ├── rls/                     # Vitest RLS security tests against Supabase
│   └── e2e/                     # Playwright end-to-end tests
└── src/
    ├── app/                     # Next.js App Router pages, layouts, API routes
    │   ├── (auth)/              # /login, /signup, /forgot-password, /reset-password
    │   ├── (dashboard)/         # Role-protected dashboards: /student, /faculty, /staff, /admin
    │   ├── access-denied/       # 403 unauthorized role page
    │   ├── pending-approval/    # Pending faculty verification page
    │   └── api/                 # Server route handlers (auth callback, future APIs)
    ├── components/
    │   ├── ui/                  # shadcn/ui primitives (Button, Card, Dialog, etc.)
    │   ├── layout/              # AppShell, Sidebar, Topbar, PageHeader, ThemeToggle
    │   └── shared/              # StatCard, DataTable, Badges, Empty/Error states, FileDropzone
    ├── features/                # Feature-sliced UI, hooks, schemas, client helpers
    │   ├── auth/
    │   ├── complaints/
    │   ├── staff/
    │   ├── admin/
    │   ├── qr/
    │   ├── analytics/
    │   ├── ai/
    │   └── notifications/
    ├── lib/                     # Pure utilities, env validation, Supabase client factories, tokens
    │   └── supabase/            # client.ts (browser), server.ts (RSC), proxy.ts, admin.ts
    ├── server/                  # Server-only business logic (`import "server-only"`)
    │   └── auth/                # Session lookup, role guards, admin-verified user ops
    └── types/                   # Generated Supabase Database types & shared domain types
```

## 3. Supabase Client Architecture
Three strictly separated Supabase clients prevent accidental privilege leaks:

| Client | File | Key Used | Environment | RLS |
|---|---|---|---|---|
| Browser Client | `src/lib/supabase/client.ts` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client Components | Enforced |
| Server Session Client | `src/lib/supabase/server.ts` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` + HTTP-only cookies | Server Components, Server Actions, Route Handlers | Enforced |
| Admin Service-Role Client | `src/lib/supabase/admin.ts` | `SUPABASE_SERVICE_ROLE_KEY` | `src/server/*` ONLY (`import "server-only"`) | Bypassed (must verify caller role first!) |

## 4. Defense-in-Depth Request Lifecycle
1. **Edge/Proxy (`src/proxy.ts`)**: Refreshes Supabase auth cookies on every request, redirects unauthenticated users away from protected routes to `/login?redirect=<path>`, redirects authenticated users away from `/login` and `/signup` to their role home, routes pending faculty to `/pending-approval`, and blocks cross-role route access to `/access-denied`.
2. **Server Component Layouts (`src/app/(dashboard)/*/layout.tsx`)**: Calls `requireRole(["student"])` (or corresponding role) on the server, re-validating the Supabase user via `supabase.auth.getUser()` (never trusting unverified JWT cookies alone) and fetching `profiles` from Postgres.
3. **Database RLS**: Even if an application route had a bug or a user queried PostgREST directly with their session token, PostgreSQL RLS policies strictly restrict rows by `auth.uid()`, role, department, and active assignment.

## 5. Design System Architecture
- **Tokens**: Defined as CSS custom properties in `src/app/globals.css` supporting `.light` (default) and `.dark` via `next-themes`.
- **Palette**:
  - Primary Navy: `#101828`
  - Accent Blue: `#3B82F6`
  - Light Surface Background: `#F7F9FC`
  - Semantic: Success `#16A34A`, Warning `#F59E0B`, Danger `#DC2626`
- **Typography**: `Inter` loaded via `next/font/google` with tabular numerals for metrics and ticket IDs.
