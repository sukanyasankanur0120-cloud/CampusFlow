# CampusFlow — Testing Strategy & Coverage Report

## 1. Testing Pyramid
CampusFlow uses a 3-layer automated verification strategy backed by manual mobile/print walkthroughs:

| Layer | Tool | Scope | Command |
|---|---|---|---|
| **Unit Tests** | Vitest + `@testing-library/react` | Pure domain state machine, SLA calculation, 7-day reopen rules, permissions helpers, analytics aggregations, recurring problem detection, CSV injection escaping, AI input sanitization, NL query whitelist & fallback logic, core UI badges/cards | `npm run test:unit` |
| **Database Security (RLS) Tests** | Vitest against live Supabase Postgres | Real authenticated JWT calls proving student isolation, anti-privilege-escalation (`role = 'admin'` blocked), staff unassigned complaint isolation, and admin full visibility | `npm run test:rls` |
| **End-to-End (E2E) Browser Tests** | Playwright (Chromium) against real Next.js + live Supabase | Public landing/signup, unauthenticated redirects, full QR-to-resolution-to-rating golden path with real PNG Storage upload, cross-role `/access-denied` blocking, desktop (1280×800) & mobile (390×844) overflow checks, analytics access control, CSV export, live Gemini AI triage & NL assistant, staff assignment rejection with reason, and HTTP security headers | `npm run test:e2e` |

## 2. Static Analysis & Build Verification
- `npm run typecheck`: TypeScript 6 `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`
- `npm run lint`: ESLint 9 + `eslint-config-next/core-web-vitals` + `eslint-config-next/typescript` (including React 19 compiler purity & effect rules)
- `npm run build`: Production Next.js 16 Turbopack compilation of all 34 routes
- Post-build secret audit: Verifies zero occurrences of `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` inside `.next/static/`

## 3. Test Suites Inventory
1. `tests/unit/domain-and-ui.test.tsx` (6 tests): Post-login role routing, pending faculty & inactive/rejected routing, signup role restriction, login schema validation, UI badge & StatCard rendering.
2. `tests/unit/workflow-state-machine.test.ts` (8 tests): Invalid graph jump rejection, mandatory proof photo enforcement on staff resolution, unassigned staff rejection, reporter-only cancel while `submitted`, reporter & department-faculty verification, 7-day reopen window enforcement, priority+category SLA math, SLA breach detection.
3. `tests/unit/analytics-and-ai.test.ts` (7 tests): Analytics KPIs / backlog aging / recurring problems (3+ in 30d) / AI accuracy tracking, CSV formula-injection neutralization, XML delimiter prompt-injection sanitization, deterministic AI triage fallback, strict NL query template whitelist rejection of raw SQL, NL fallback planning, bigram similarity scoring.
4. `tests/rls/rls.test.ts` (4 live Postgres tests): Student read isolation, student role escalation prevention, staff unassigned isolation + assigned visibility, admin campus-wide visibility.
5. `tests/e2e/foundation.spec.ts` (3 tests): Landing page, signup pending-faculty UI, unauthenticated redirects for all 4 role prefixes.
6. `tests/e2e/golden-path.spec.ts` (1 full multi-role journey): `/r/cf-qr-ab1-f2-lab01` → login bounce → QR prefilled submit → admin assign → staff accept + start + real PNG proof upload + resolve → student verify + close + 5-star rating.
7. `tests/e2e/role-views.spec.ts` (1 multi-role matrix): All 4 roles at 1280×800 desktop and 390×844 mobile (overflow <= 4px, zero page errors, cross-role `/access-denied`).
8. `tests/e2e/analytics-and-ai.spec.ts` (2 tests): Student blocked from `/admin/analytics`, `/faculty/analytics`, and `/api/analytics/export` (403); student AI triage suggestion; faculty department-scoped analytics & CSV (200); admin AI NL analytics assistant; security headers; staff rejection with mandatory reason returning ticket to admin queue.

## 4. Honest Coverage Boundaries (What Requires Manual Testing)
- **Physical device camera QR scanning** (`/scan`): Verified manual fallback + `/r/[token]` in headless Chromium; physical rear camera scanning requires a real smartphone over HTTPS/localhost.
- **Physical A4 printer layout** (`/admin/qr/print` & analytics PDF print): Styled with `@media print` and visually verified in Chromium; physical margin calibration depends on printer drivers.
- **Multi-tab live Supabase Realtime push**: Channel subscriptions and cleanup are implemented and mounted in `AppShell`; requires `0007_realtime_and_workflow_enhancements.sql` applied in Supabase SQL Editor for live Postgres Changes delivery across open tabs.
