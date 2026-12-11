# CampusFlow — Security Architecture & RLS Policy Specification

## 1. Core Security Principles
1. **Zero-Trust Database Layer**: Every application table in `public` has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` (where appropriate; bypassed only by `service_role` in audited server code).
2. **Defense-in-Depth Auth**: Route protection is enforced in Next.js 16 Proxy (`src/proxy.ts`), re-verified in Server Component layouts (`src/server/auth/guards.ts`) via `supabase.auth.getUser()`, and backed by Postgres RLS.
3. **Zero Privilege Escalation**:
   - `handle_new_user()` ALWAYS sets `role = 'student'`.
   - `profiles` UPDATE policy checks `id = auth.uid()` AND `role = current_user_role()`.
   - `trg_prevent_profile_privilege_escalation` raises SQLSTATE `42501` if any non-admin authenticated user attempts to alter `role`, `approval_status`, `is_active`, or `email`.
4. **Strict Secret Isolation**:
   - `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are never prefixed with `NEXT_PUBLIC_`.
   - `src/lib/supabase/admin.ts` includes `import "server-only"` so Next.js fails the build if imported into any Client Component.
   - Any server function calling `createAdminClient()` MUST first call `requireAdmin()` (verifying the session user via `auth.getUser()` and `profiles.role === 'admin' && profiles.is_active`).

## 2. Helper Functions (SECURITY DEFINER, `SET search_path = public`)
Used by RLS policies to evaluate caller identity cleanly without recursive RLS evaluation on `profiles`:
- `public.current_user_role() RETURNS user_role`
- `public.current_user_approval_status() RETURNS approval_status`
- `public.current_user_department_id() RETURNS uuid`
- `public.is_admin() RETURNS boolean`
- `public.is_approved_faculty() RETURNS boolean`
- `public.is_staff() RETURNS boolean`
- `public.is_staff_assigned_to_complaint(uuid) RETURNS boolean`
- `public.can_access_complaint(uuid) RETURNS boolean`

## 3. Policy-by-Policy RLS Matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `departments` | Active rows for authenticated & anon (for signup form dropdown); all rows for admin | Admin only | Admin only | Admin only |
| `complaint_categories` | Active rows for authenticated; all rows for admin | Admin only | Admin only | Admin only |
| `profiles` | Self; Admin (all); Approved Faculty (same department + admins/staff names for complaints); Staff (own + reporters/assigners on assigned complaints) | System trigger (`auth.users`) / Admin only | Self (non-privileged fields only; trigger + RLS block `role`/`approval_status`/`is_active`/`email`); Admin (all) | Admin only |
| `locations` | Active rows for authenticated; all rows for admin | Admin only | Admin only | Admin only |
| `qr_codes` | Active rows for authenticated (to resolve scanned token); all rows for admin | Admin only | Admin only | Admin only |
| `complaints` | **Student**: `reporter_id = auth.uid()`. **Approved Faculty**: `reporter_id = auth.uid()` OR `department_id = current_user_department_id()`. **Staff**: active assignee only (`is_staff_assigned_to_complaint(id)`). **Admin**: all. | Approved Student, Approved Faculty, or Admin (`reporter_id = auth.uid()`) | **Admin**: all. **Staff**: assigned complaints only (status/resolved_at transitions). **Student/Faculty reporter**: own complaint only for verification/reopen/edit while `submitted` or `resolved`. | Admin only |
| `complaint_images` | Anyone passing `can_access_complaint(complaint_id)` | Reporter (`reporter_evidence` on own complaint); Assigned Staff (`resolution_proof` on assigned complaint); Admin (any) | Admin only | Uploader (if complaint still `submitted`) or Admin |
| `assignments` | Admin (all); Staff (`staff_id = auth.uid()`); Reporter/Dept Faculty via `can_access_complaint(complaint_id)` | Admin only | Admin (all); Assigned Staff (`staff_id = auth.uid() AND is_active = true` to accept/reject/complete) | Admin only |
| `status_history` | Anyone passing `can_access_complaint(complaint_id)` | Trigger (SECURITY DEFINER) or Admin | **DENIED (append-only trigger + no policy)** | **DENIED (append-only trigger + no policy)** |
| `comments` | Anyone passing `can_access_complaint(complaint_id)` AND (`is_internal = false` OR role IN (`'staff'`, `'admin'`)) | Anyone passing `can_access_complaint(complaint_id)` with `author_id = auth.uid()` (only staff/admin may set `is_internal = true`) | Author (body only, within own comment) or Admin | Admin only |
| `announcements` | Active, non-expired rows matching caller's role/department (or campus-wide); Admin sees all | Admin only | Admin only | Admin only |
| `notifications` | Owner (`user_id = auth.uid()`) or Admin | System triggers (SECURITY DEFINER) or Admin | Owner (`user_id = auth.uid()`, marking `is_read`/`read_at`) or Admin | Owner or Admin |
| `feedback` | Anyone passing `can_access_complaint(complaint_id)` | Complaint reporter (`submitted_by = auth.uid()`) on own `resolved`/`verified`/`closed` complaint (unique 1 per complaint) | Submitter (`submitted_by = auth.uid()`) or Admin | Admin only |
| `audit_logs` | Admin only | Admin or SECURITY DEFINER triggers | **DENIED (append-only trigger + no policy)** | **DENIED (append-only trigger + no policy)** |

## 4. Storage Bucket Security (`storage.objects`)
| Bucket | Visibility | Size Limit | Allowed MIME Types | Read Policy | Write/Delete Policy |
|---|---|---|---|---|---|
| `complaint-evidence` | Private | 5 MB | `image/jpeg`, `image/png`, `image/webp` | Authenticated users passing `can_access_complaint((storage.foldername(name))[1]::uuid)` | Authenticated users uploading under `<complaint_id>/<auth.uid()>/<file>` for a complaint they reported (or Admin) |
| `resolution-proof` | Private | 5 MB | `image/jpeg`, `image/png`, `image/webp` | Authenticated users passing `can_access_complaint((storage.foldername(name))[1]::uuid)` | Staff actively assigned to `<complaint_id>` under `<complaint_id>/<auth.uid()>/<file>` (or Admin) |
| `avatars` | Public | 2 MB | `image/jpeg`, `image/png`, `image/webp` | Public read | Authenticated user under `<auth.uid()>/<file>` (or Admin) |

## 5. Additional Hardening
- **Input Validation**: Every form and API handler validates payloads with strict Zod schemas.
- **No Raw SQL Interpolation**: All queries use Supabase typed PostgREST builders or parameterized RPCs.
- **Environment Hygiene**: `.env.local` is `.gitignore`d; `.env.example` documents required keys without secrets.
- **Audit Logging**: Sensitive admin operations (role changes, faculty approvals, staff creation, complaint reassignment) are logged to `audit_logs`.
