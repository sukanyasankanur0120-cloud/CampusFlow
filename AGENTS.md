# AGENTS.md — Coding Conventions & Engineering Guide for CampusFlow

This file guides all future AI agents and human contributors working on CampusFlow across Prompt 2, Prompt 3, and beyond.

## 1. Tech Stack & Constraints
- **Framework**: Next.js (App Router), React 19, TypeScript (`strict: true`, no `any`, no `@ts-ignore`).
- **Styling**: Tailwind CSS + shadcn/ui (`src/components/ui`) + `lucide-react` + `next-themes`.
- **External Services**: **ONLY** Supabase (Postgres, Auth, Storage, Realtime, RLS) and Google Gemini API. Never introduce third-party auth, email services, Redis, or external state servers.
- **Validation**: Zod for every form, Server Action, and API route payload.
- **Testing**: Vitest + `@testing-library/react` (unit & RLS tests) and Playwright (E2E).

## 2. Architecture & Folder Rules
- `src/app/` — Route handlers, layouts, and thin page shells only. Keep business logic out of pages.
- `src/modules/<module-name>/{components,actions,queries,schemas,types}` — Modular platform feature folders (e.g., `src/modules/digital-id/`). Every new module added in Prompt 2 / Prompt 3 MUST follow this layout and register itself in `src/lib/modules.ts` (name, icon, routes, allowed roles, nav items) + add a numbered migration in `supabase/migrations/` without editing unrelated modules.
- `src/lib/modules.ts` — Central module registry consumed by `AppShell` to generate role-filtered navigation automatically for all 6 roles (`student`, `faculty`, `warden`, `staff`, `security`, `admin`).
- `src/features/<domain>/` — Core domain components, client hooks, Zod schemas, and feature helpers (`auth`, `complaints`, `staff`, `admin`, `qr`, `analytics`, `ai`, `notifications`).
- `src/server/` — **Server-only business logic**. Every file using secrets or privileged operations MUST start with `import "server-only";`.
- `src/components/ui/` — Reusable shadcn/ui primitives. Do not embed domain logic here.
- `src/components/layout/` & `src/components/shared/` — App-wide design system components (`AppShell`, `PageHeader`, `StatCard`, `DataTable`, badges, loaders, dropzone, dialogs).
- `src/lib/` — Pure utilities (`cn`, formatters, env config) and Supabase client factories (`src/lib/supabase/{client,server,proxy,admin}.ts`).
- `src/types/` — Database types (`database.ts`) and shared domain types (`domain.ts`).
- `supabase/migrations/` — Append-only numbered SQL migrations (`0007_...sql`, etc.). Whenever adding a migration, also regenerate `supabase/all_migrations.sql`.

## 3. Security Non-Negotiables
1. **Never import `src/lib/supabase/admin.ts` or read `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or `APP_SECRET` in Client Components or browser-reachable modules.**
2. **Always verify caller identity on the server** using `supabase.auth.getUser()` (never `getSession()` alone) and check `profiles.role` + `is_active` + `approval_status` before calling `createAdminClient()`.
3. **Never rely on frontend-only role checks.** Every route layout, Server Action, and Route Handler must enforce authorization server-side.
4. **Never disable RLS or add overly permissive `USING (true)` policies** on sensitive tables (`complaints`, `profiles`, `assignments`, `audit_logs`, `notifications`).
5. **Preserve seed flagging**: Real user operations must leave `is_seed = false` (default). Only `scripts/seed.ts` sets `is_seed = true`.

## 4. Design System Rules
- Brand tokens are defined in `src/app/globals.css`:
  - Primary Navy: `#101828`
  - Accent Blue: `#3B82F6`
  - Light Surface Background: `#F7F9FC`
  - Semantic: Success `#16A34A`, Warning `#F59E0B`, Danger `#DC2626`
- Always support both **light** and **dark** themes using semantic Tailwind tokens (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`). Avoid hard-coded white/black backgrounds that break dark mode.
- Use `Inter` font (`font-sans`) and `tabular-nums` for numbers, KPIs, and ticket IDs.
- Avoid gratuitous animations, flashy gradients, or generic boilerplate copy.

## 5. Quality Verification Commands
Run all checks before committing:
```bash
npm run typecheck
npm run lint
npm run build
npm run test:unit
npm run test:rls   # Requires migrations applied & seeded in Supabase
```

## 6. Keeping Documentation Accurate
Whenever you add a table, RLS policy, route, or feature in Prompt 2 or Prompt 3, update:
- `docs/DATABASE_SCHEMA.md`
- `docs/SECURITY.md`
- `docs/ROLES_PERMISSIONS.md`
- `docs/ASSUMPTIONS.md`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
