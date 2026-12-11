# CampusFlow — Viva Preparation Guide (40 Questions & Strong Answers)

Prepared specifically around CampusFlow's real architecture, PostgreSQL schema, RLS policies, state machine, QR design, Realtime subscriptions, and server-side Gemini AI safety controls.

---

## Section A: Architecture & Tech Stack (Q1–Q7)

**Q1. Why did you choose Next.js App Router + Supabase instead of a separate Express/MongoDB backend?**
CampusFlow is strictly relational (users, departments, locations, complaints, assignments, immutable status history, audit logs) and requires ironclad row-level authorization. Next.js 16 App Router gives us Server Components, Server Actions, and edge/proxy route gating in one type-safe codebase, while Supabase provides managed PostgreSQL, Auth, Storage, Realtime, and native Row-Level Security (RLS) without introducing extra third-party services.

**Q2. How is business logic separated from UI in your repository?**
Pages under `src/app/` are thin route shells. Pure domain rules live in `src/lib/` (`state-machine.ts`, `analytics/metrics.ts`, `ai/schemas.ts`), privileged server-only services live in `src/server/` (guarded with `import "server-only"`), and domain UI/actions are sliced under `src/features/<domain>/`.

**Q3. Why does CampusFlow use `src/proxy.ts` instead of `src/middleware.ts`?**
Next.js 16 deprecated the `middleware.ts` convention in favor of `proxy.ts`. We verified this directly against the installed `node_modules/next/dist/docs` and implemented session refresh and role route gating in `src/proxy.ts` + `src/lib/supabase/proxy.ts`.

**Q4. Why do you maintain three separate Supabase client factories (`client.ts`, `server.ts`, `admin.ts`)?**
Browser components (`client.ts`) and Server Components/Actions (`server.ts`) use the publishable/anon key so every query executes under the caller's JWT and PostgreSQL RLS. `admin.ts` uses `SUPABASE_SERVICE_ROLE_KEY`, includes `import "server-only"`, and is invoked ONLY after server-side identity & role checks (`requireRole` / `requireAdmin`).

**Q5. Why must server-side auth always call `supabase.auth.getUser()` instead of `getSession()`?**
`getSession()` reads cookie payloads locally without re-validating JWT signatures or revocation status with Supabase Auth. `getUser()` contacts Supabase Auth server-side to confirm the token is authentic and unrevoked.

**Q6. What happens if someone accidentally imports `src/lib/supabase/admin.ts` into a Client Component?**
`import "server-only"` immediately fails the Next.js build at compile time. In addition, we audit `.next/static/` post-build to confirm zero occurrences of `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY`.

**Q7. How did you handle light/dark theming and accessibility?**
All brand and semantic colors (`#101828`, `#3B82F6`, `#F7F9FC`, `#16A34A`, `#F59E0B`, `#DC2626`) are CSS custom properties in `src/app/globals.css` paired with `next-themes`. Components use semantic Radix primitives (ARIA roles, keyboard focus rings, modal focus traps) and maintain contrast in both themes.

---

## Section B: Security, Authentication & PostgreSQL RLS (Q8–Q16)

**Q8. Why enforce Row-Level Security (RLS) in PostgreSQL if you already have Next.js route checks?**
App-level checks only guard your UI routes. Because Supabase exposes a PostgREST API reachable with the browser's anon key and user JWT, an attacker could bypass Next.js and call PostgREST directly. RLS makes the database itself the final zero-trust boundary.

**Q9. How do you prevent a student from escalating their own role to `admin`?**
Three layers: (1) Public `/signup` Zod schema only permits `student` or `faculty`; (2) the `handle_new_user()` trigger ALWAYS inserts `role = 'student'` and ignores any `role` claim in metadata; (3) both the `profiles_update_self_non_privileged` RLS `WITH CHECK` policy AND the `trg_prevent_profile_privilege_escalation` `BEFORE UPDATE` trigger raise SQLSTATE `42501` if any non-admin modifies `role`, `approval_status`, `is_active`, or `email`. This is proven live in `tests/rls/rls.test.ts`.

**Q10. How does faculty self-signup work without creating a privilege loophole?**
Faculty registrants pass `requested_role = 'faculty'`. The trigger keeps `role = 'student'` and sets `approval_status = 'pending'`. Middleware and `requireRole()` redirect pending users to `/pending-approval` until an administrator verifies their Employee ID and promotes them via `reviewFacultyApprovalAction` (logged in `audit_logs`).

**Q11. Why are RLS helper functions like `current_user_role()` and `can_access_complaint()` marked `SECURITY DEFINER`?**
If an RLS policy on `profiles` queried `profiles` directly as the caller, PostgreSQL would recurse infinitely. Marking small read-only helpers `SECURITY DEFINER SET search_path = public` safely breaks recursion while pinning `search_path` to prevent schema-shadowing attacks.

**Q12. Tell me about a real PostgreSQL RLS bug you caught during testing and how you fixed it.**
During Playwright golden-path testing, student complaint insertion with `.insert(...).select('id, ticket_id')` failed with `42501`. Because `can_access_complaint(id)` is `STABLE` and queries `public.complaints`, PostgreSQL evaluates `INSERT ... RETURNING` against the pre-insert statement snapshot where the new row isn't visible yet. We fixed it in both `submitComplaintAction` (pre-generated UUID + separate RLS `SELECT` statement) and migration `0007` (inlining `reporter_id = auth.uid()` in `complaints_select_scoped`).

**Q13. How do you ensure reporters see the assigned staff member's name but NEVER their phone number?**
`profiles` RLS hides staff profiles from students. In `src/server/complaints/queries.ts`, after verifying complaint access through the student's RLS session client, the server projects strictly `{ id, full_name, role }` — never selecting or serializing `phone` or `email` into the RSC payload.

**Q14. How are evidence and resolution proof photos secured in Supabase Storage?**
`complaint-evidence` and `resolution-proof` are **private** buckets capped at 5 MB and `image/jpeg | image/png | image/webp`. Paths follow `<complaint_id>/<uploader_id>/<uuid>.<ext>`. Storage RLS policies validate complaint ownership/assignment via `try_parse_uuid((storage.foldername(name))[1])`, and the server issues 1-hour signed URLs only after RLS verification.

**Q15. What HTTP security headers did you add in `next.config.ts`?**
`Content-Security-Policy` (scoped to `'self'` and our Supabase HTTPS/WSS origin, `object-src 'none'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and `Strict-Transport-Security`, plus `poweredByHeader: false`.

**Q16. How do you prevent CSV formula injection in analytics exports?**
In `escapeCsvCell()` (`src/lib/analytics/metrics.ts`), any exported value starting with `=`, `+`, `-`, or `@` is prefixed with a single quote (`'`) before RFC-4180 quoting so Excel/Sheets cannot execute attacker-crafted complaint titles as formulas.

---

## Section C: Database Design, Normalization, Indexing & Triggers (Q17–Q24)

**Q17. What normal form is your database schema in?**
Third Normal Form (3NF). Repeating entities (`departments`, `locations`, `complaint_categories`, `profiles`, `qr_codes`) are separated into canonical tables with UUID PKs and foreign keys; multi-valued relationships (`complaint_images`, `assignments`, `status_history`, `comments`) live in child tables with no transitive non-key dependencies.

**Q18. Why did you keep BOTH a `complaint_category` PostgreSQL enum AND a `complaint_categories` table?**
The enum guarantees strict type safety on `complaints.category`, while `complaint_categories` (keyed by that enum) stores mutable operational metadata: display labels, configurable `default_department_id` auto-routing, and `default_sla_hours`.

**Q19. How are human-readable ticket IDs (`CF-2026-000123`) generated without race conditions?**
A PostgreSQL `SEQUENCE` (`complaint_ticket_seq`) called inside a `BEFORE INSERT` trigger (`complaints_before_insert`) guarantees strictly monotonic, concurrency-safe IDs even under simultaneous submissions.

**Q20. How is immutability enforced on `status_history` and `audit_logs`?**
Dual enforcement: (1) zero `UPDATE` or `DELETE` RLS policies exist on either table, and (2) a `BEFORE UPDATE OR DELETE` trigger (`enforce_append_only()`) raises `42501` even against privileged roles.

**Q21. Explain your indexing strategy and partial unique indexes.**
Every foreign key has a B-tree index (preventing sequential scans on joins/cascades), plus composite analytics indexes (`(status, priority, created_at DESC)`, `(location_id, category, created_at DESC)`, `(department_id, status, created_at DESC)`), GIN `pg_trgm` indexes on `complaints.title` and `description` for duplicate search, and two partial unique indexes: `idx_qr_codes_active_location` (at most 1 active QR per location) and `idx_assignments_active_complaint` (at most 1 active assignee per complaint).

**Q22. Why flag development seed data with `is_seed = true`?**
It cleanly separates demo/analytics seed records from real user data. `npm run reset:demo` deletes ONLY `is_seed = true` rows and re-seeds without risking real production complaints.

**Q23. How does your database enforce one feedback rating per complaint?**
`public.feedback.complaint_id` has a `UNIQUE` constraint plus `CHECK (rating >= 1 AND rating <= 5)` and an RLS `INSERT` policy verifying the submitter is the complaint reporter and status is `resolved`, `verified`, or `closed`.

**Q24. How is the staff "On Hold" state persisted without breaking existing enum migrations?**
Placing an `in_progress` ticket on hold appends an immutable `status_history` entry with note `ON HOLD: <reason>`, posts a public comment, and notifies the reporter. The detail query reads the latest history note to surface the **On Hold** badge and Resume action cleanly.

---

## Section D: Workflow State Machine, QR & Realtime (Q25–Q32)

**Q25. How is the complaint status state machine enforced?**
`src/lib/workflow/state-machine.ts` defines `ALLOWED_STATUS_TRANSITIONS` and `validateStatusTransition()`. Every server action (student cancel/verify/reopen, staff accept/reject/start/resolve, admin triage) validates the transition server-side, rejecting illegal jumps like `submitted -> resolved` or staff resolution without mandatory proof photos.

**Q26. How do you enforce the 7-day reopen window?**
`canReopenWithinWindow(resolvedAt, now)` checks `0 <= now - resolvedAt <= 7 days`. It is enforced in `reopenComplaintAction` on the server and tested in `tests/unit/workflow-state-machine.test.ts`.

**Q27. What happens when a staff member rejects an assignment?**
`rejectAssignmentAction` validates a mandatory reason (`>= 5 chars`), sets the assignment to `status = 'rejected'`, `is_active = false`, `rejected_at = now()`, returns the complaint to `under_review`, logs the reason in `status_history`, and notifies all active admins.

**Q28. Why use opaque QR tokens (`cfq_...`) instead of embedding the raw `location.id` UUID in `/r/[id]`?**
Opaque random tokens (`crypto.randomBytes(18).toString('base64url')`) prevent location enumeration and allow admins to **deactivate or rotate** a damaged/abused poster without changing the underlying location record or breaking historical complaint foreign keys.

**Q29. How does `/r/[token]` handle unauthenticated users scanning a poster on their phone?**
`/r/[token]` validates the token server-side. If invalid/inactive, it renders a clear error card. If valid and unauthenticated, it redirects to `/login?redirect=/r/<token>`. After login, `signInAction` honors the safe `/r/*` redirect, bounces back to `/r/[token]` (which increments `scan_count`), and lands on `/student/report?location=<id>&qr=<token>` with the location pre-filled and locked.

**Q30. How does `/scan` handle phones that deny camera permission or laptops without a camera?**
`QrScannerClient` checks `navigator.mediaDevices` and catches permission-denied errors gracefully, displaying a clear status message while keeping the **Manual Location Code Entry** card (`AB1-F2-LAB01`) immediately accessible on the same screen.

**Q31. How does Supabase Realtime respect RLS and prevent memory leaks?**
`NotificationBell` subscribes to `postgres_changes` on `notifications` (`filter: user_id=eq.${userId}`), `complaints`, and `assignments` using the browser session client (so Supabase Realtime evaluates each table's RLS policies before delivering events). Its `useEffect` cleanup calls `supabase.removeChannel(channel)` on unmount.

**Q32. How do you rate-limit complaint submissions without Redis?**
`submitComplaintAction` runs a lightweight indexed Postgres `COUNT` query on `complaints` where `reporter_id = ctx.userId AND created_at >= now() - 15 min`, capping non-admins at 5 submissions per 15 minutes. Auth login/forgot-password use a server-side sliding-window limiter (`src/server/auth/rate-limit.ts`).

---

## Section E: Analytics & CampusFlow AI Safety (Q33–Q40)

**Q33. Why compute analytics on the server rather than sending all rows to the browser?**
Server-side aggregation (`src/server/analytics/queries.ts`) enforces strict role scoping (locking Faculty to their own `department_id` and blocking Students/Staff entirely), avoids shipping raw PII to the browser, and prepares compact Recharts-ready series.

**Q34. How does the Recurring Problems detector identify chronic campus issues?**
It groups non-rejected complaints from the last 30 days by `(location_id, category)` (backed by both `v_recurring_problems` SQL view and `computeAnalyticsBundle`) and flags any pair with **3+ complaints in 30 days**, pairing each with a category-specific preventive action recommendation.

**Q35. How do you protect CampusFlow against AI prompt injection?**
Every complaint title, description, comment, and question is passed through `sanitizeUntrustedText()` (stripping control chars and closing tag breakouts) and wrapped in `<untrusted_user_data>...</untrusted_user_data>` XML delimiters. The system instruction explicitly directs Gemini to treat delimited text as untrusted data only, and every response is parsed strictly through a Zod JSON schema.

**Q36. Why did you forbid Gemini from generating SQL in the Natural-Language Analytics Assistant?**
LLM-generated SQL creates severe SQL-injection, data-exfiltration, and DoS risks. Instead, Gemini maps the admin's English question to ONE of **6 strictly whitelisted template IDs** (`NL_TEMPLATE_IDS`) validated by `nlQueryPlanSchema`, and our TypeScript server executes the corresponding parameterized Supabase query.

**Q37. What happens if `GEMINI_API_KEY` is missing, rate-limited, or Gemini returns a 500 error?**
`src/server/ai/gemini.ts` enforces a 12-second timeout, 1 retry, and a 25-call/15-min per-user rate limit. On any failure or missing key, every AI feature gracefully degrades to deterministic rule-based/keyword fallbacks (`fallbackTriageSuggestion`, `fallbackNlQueryPlan`, bigram similarity) and badges the result as `"Rule-Based Fallback"` — the platform remains 100% functional without AI.

**Q38. How do you detect duplicate complaints efficiently without calling Gemini on every ticket?**
Two-stage funnel: Stage 1 filters to open complaints at the **exact same `location_id`** within 30 days using PostgreSQL `pg_trgm` trigram similarity (`find_similar_open_complaints`, with a JS bigram fallback). Stage 2 calls Gemini ONLY on the top <=5 matching candidates to confirm semantic duplication.

**Q39. How do you track whether AI suggestions are actually accurate and audit AI usage safely?**
When a reporter uses AI triage, `ai_suggested_category` and `ai_suggested_priority` are saved alongside the user's confirmed final `category` and `priority`, letting Admin Analytics display **AI Triage Agreement %**. Every AI call writes an `audit_logs` record (`entity_type = 'ai_usage'`) containing only `{ feature, model, used_fallback, latency_ms, outcome }` — zero PII or complaint text.

**Q40. How do you prove your application actually works end-to-end before submitting?**
Every release passes `tsc --noEmit`, `eslint .`, `vitest` unit tests (21 tests), live Supabase `test:rls` tests (4 tests), `next build` (34 routes), client-bundle secret grep (0 matches), and live Playwright E2E tests across all 4 roles (including the full QR → submit → assign → accept → proof upload → resolve → verify & rate golden path, analytics access control, AI assistant, and desktop/mobile responsive checks).
