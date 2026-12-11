# CampusFlow — Server Actions & Route Handlers API Documentation

All mutations are implemented as Next.js Server Actions validated with Zod and protected by server-side authentication (`requireAuth` / `requireRole` / `requireAdmin`) + PostgreSQL Row-Level Security (RLS).

## 1. Authentication (`src/features/auth/actions.ts` & `src/app/auth/callback/route.ts`)
| Action / Route | Auth Required | Input Validation | Behavior |
|---|---|---|---|
| `signInAction(input, requestedRedirect?)` | Public | `loginSchema` | Signs in via Supabase Auth, verifies profile status, returns role home or safe redirect (`/r/*`, `/scan`, `/profile`, `/notifications`, or own role prefix). |
| `signUpAction(input)` | Public | `signupSchema` (`student` or `faculty` only) | Creates user via Supabase Auth; DB trigger always sets `role = 'student'` and flags faculty with `approval_status = 'pending'`. |
| `forgotPasswordAction(input)` | Public | `forgotPasswordSchema` | Sends Supabase password recovery email linking to `/auth/callback?next=/reset-password`. |
| `resetPasswordAction(input)` | Recovery session | `resetPasswordSchema` | Updates authenticated user's password. |
| `GET /auth/callback` | Public (PKCE code) | Query `code`, `next` | Exchanges PKCE code for session cookie and redirects safely. |

## 2. Complaints (`src/features/complaints/actions.ts`)
| Action | Allowed Roles | Validation & Business Rules |
|---|---|---|
| `submitComplaintAction(formData)` | `student`, `faculty`, `admin` | `createComplaintSchema`, max 4 photos (JPEG/PNG/WebP, <= 5 MB each), DB rate limit (5 submissions / 15 min for non-admins), auto-routes department from `complaint_categories`, calculates `sla_due_at` using `calculateSlaDueAt`, uploads to private `complaint-evidence` bucket, notifies active admins, returns `{ id, ticketId }`. |
| `addComplaintCommentAction({ complaintId, body, isInternal })` | Any user with RLS complaint access | `addCommentSchema`. `isInternal = true` strictly enforced for `staff` and `admin` only. |
| `cancelComplaintAction(complaintId)` | Reporter (`student`/`faculty`) or `admin` | Allowed ONLY while `status === 'submitted'`. Transitions to `closed`, appends `status_history`, writes `audit_logs`. |
| `verifyAndCloseComplaintAction({ complaintId, rating?, comment? })` | Reporter, approved `faculty` in complaint's department, or `admin` | Allowed ONLY while `status === 'resolved'`. Transitions to `closed`, records verifier note, optionally upserts reporter 1–5 `feedback`. |
| `reopenComplaintAction({ complaintId, reason })` | Reporter or `admin` | `reopenComplaintSchema` (`reason >= 10 chars`). Strictly enforces 7-day reopen window from `resolved_at`. |
| `submitFeedbackAction({ complaintId, rating, comment })` | Reporter or `admin` | `feedbackSchema` (`rating` 1–5, 1 per complaint). Allowed when complaint is `resolved`, `verified`, or `closed`. |

## 3. Staff Operations (`src/features/staff/actions.ts`)
| Action | Allowed Roles | Validation & Business Rules |
|---|---|---|
| `acceptAssignmentAction(complaintId)` | `staff` (active assignee only) | Validates `assigned -> accepted` transition via state machine; updates assignment & complaint. |
| `rejectAssignmentAction({ complaintId, reason })` | `staff` (active assignee only) | Requires `reason >= 5 chars`. Deactivates assignment (`status = 'rejected'`), returns complaint to `under_review`, notifies all active admins. |
| `startWorkAction({ complaintId, note? })` | `staff` (active assignee only) | Transitions `accepted`/`reopened -> in_progress`, or records work resume note if currently on hold. |
| `putTaskOnHoldAction({ complaintId, reason })` | `staff` (active assignee only) | Requires `reason >= 5 chars` while `in_progress`. Logs `ON HOLD: <reason>` in `status_history`, posts public update, notifies reporter. |
| `resolveTaskWithProofAction(formData)` | `staff` (active assignee only) | **Mandatory** >= 1 resolution proof photo (JPEG/PNG/WebP, <= 5 MB) uploaded to private `resolution-proof` bucket. Transitions `in_progress -> resolved`, marks assignment `completed`. |

## 4. QR Smart Reporting (`src/features/qr/actions.ts`, `/r/[token]`, `/api/qr/[token]/png`)
| Action / Route | Allowed Roles | Behavior |
|---|---|---|
| `GET /r/[token]` | Public | Resolves opaque QR token server-side. Invalid/inactive renders error card; unauthenticated redirects to `/login?redirect=/r/[token]`; authenticated increments `scan_count` and redirects to role report form with `?location=<id>&qr=<token>`. |
| `lookupLocationCodeAction(code)` | Authenticated | Resolves QR token or room code (e.g. `AB1-F2-LAB01`) for `/scan` manual fallback and increments `scan_count`. |
| `GET /api/qr/[token]/png` | `admin` only | Generates 512×512 downloadable PNG QR poster image pointing to `<appUrl>/r/<token>`. |
| `generateQrForLocationAction(locationId)` | `admin` only | Deactivates previous QR for location, mints new cryptographically random opaque token (`cfq_...`), audit logged. |
| `bulkGenerateMissingQrCodesAction()` | `admin` only | Generates opaque QR codes for all active locations lacking an active QR, audit logged. |
| `toggleQrActiveAction(qrId, active)` | `admin` only | Activates or deactivates a QR poster, audit logged. |

## 5. Admin Operations (`src/features/admin/actions.ts`)
| Action | Allowed Roles | Behavior |
|---|---|---|
| `assignStaffToComplaintAction({ complaintId, staffId })` | `admin` | Deactivates prior assignment, creates new active assignment, moves complaint to `assigned`, notifies staff, audit logged. |
| `adminUpdateComplaintAction({ complaintId, status?, priority?, departmentId?, reason? })` | `admin` | Enforces state machine (`reject` requires reason >= 5 chars), updates complaint, audit logged. |
| `mergeDuplicateComplaintAction({ complaintId, duplicateOfId })` | `admin` | Sets `duplicate_of`, closes duplicate complaint, posts comment, audit logged. |
| `bulkAdminComplaintsAction({ complaintIds, operation, staffId? })` | `admin` | Bulk assign, mark `under_review`, or `close` selected complaints, audit logged. |
| `createPrivilegedUserAction(input)` | `admin` | Verifies `requireAdmin()`, creates confirmed `staff` or `admin` account via `createAdminClient()`, audit logged. |
| `reviewFacultyApprovalAction({ userId, approve })` | `admin` | Promotes pending faculty to `role = 'faculty'`, `approval_status = 'approved'` (or rejects), notifies user, audit logged. |
| `adminUpdateUserRoleOrStatusAction({ userId, role?, isActive?, departmentId? })` | `admin` | Changes role/active status (prevents self-deactivation), audit logged. |
| `saveDepartmentAction` / `saveLocationAction` | `admin` | Create/update campus departments and locations, audit logged. |
| `updateCategoryRoutingAction` / `updatePrioritySlaPolicyAction` | `admin` | Configures category->department auto-routing and priority SLA hours (`critical`, `high`, `medium`, `low`), audit logged. |
| `createAnnouncementAction` / `toggleAnnouncementAction` / `deleteAnnouncementAction` | `admin` | Full announcements lifecycle with role/department targeting and notification fanout, audit logged. |

## 6. Notifications & Profile (`src/features/notifications/actions.ts`, `src/features/profile/actions.ts`)
- `markNotificationReadAction(id)` / `markAllNotificationsReadAction()` — owner-scoped via RLS.
- `updateProfileAction({ fullName, phone })` — updates non-privileged profile fields only.
- `uploadAvatarAction(formData)` — uploads avatar (<= 2 MB, JPEG/PNG/WebP + extension check) to `avatars/<userId>/...`.
- `changePasswordAction({ currentPassword, newPassword, confirmPassword })` — verifies current password then updates via Supabase Auth.

## 7. Analytics & CSV Export (`src/app/api/analytics/export/route.ts`, `src/server/analytics/queries.ts`)
| Route / Function | Allowed Roles | Behavior |
|---|---|---|
| `GET /api/analytics/export` | `admin`, `faculty` (403 for `student`/`staff`) | Streams RFC-4180 CSV (`type=complaints\|departments\|staff\|locations`, `range`, `granularity`, `departmentId`, `locationId`) with spreadsheet formula-injection escaping (`escapeCsvCell`). Faculty exports are strictly locked to their own `department_id`. |

## 8. CampusFlow AI (`src/features/ai/actions.ts`, `src/server/ai/gemini.ts`)
All AI calls run exclusively on the server via `@google/genai` (`gemini-3.5-flash-lite`), sanitize untrusted text into `<untrusted_user_data>` XML delimiters, validate JSON output via Zod, enforce 12s timeout + 1 retry + 25 calls/15 min rate limit, log PII-free telemetry to `audit_logs` (`entity_type = 'ai_usage'`), and fall back gracefully if `GEMINI_API_KEY` is missing or unreachable.

| Action | Allowed Roles | Behavior |
|---|---|---|
| `aiSuggestTriageAction({ title, description, locationName? })` | Authenticated | Suggests `category`, `priority`, `confidence`, and `rationale` (user confirms before applying; saved to `ai_suggested_category`/`ai_suggested_priority`). |
| `findSimilarComplaintsAction({ locationId, title, description? })` | Authenticated | Stage 1 queries recent open complaints at same `locationId` via `pg_trgm` RPC (or JS bigram fallback); Stage 2 asks Gemini only to confirm likely duplicates. |
| `aiSummarizeComplaintAction(complaintId)` | `admin` | Summarizes complaint description & comments into executive summary, key points, and suggested next step. |
| `askAnalyticsAssistantAction(question)` | `admin` | Maps plain-English question strictly into ONE of 6 whitelisted parameterized templates (`NL_TEMPLATE_IDS`) — never raw SQL — and returns table, chart data, and plain-English answer. |
