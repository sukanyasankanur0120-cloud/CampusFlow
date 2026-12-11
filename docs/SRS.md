# CampusFlow — Software Requirements Specification (SRS)

## 1. Purpose & Scope
CampusFlow digitizes campus facility maintenance, IT support, hostel upkeep, and academic infrastructure issue resolution into a unified, accountable workflow for students, faculty, maintenance staff, and campus administrators.

## 2. User Classes & Characteristics
1. **Student**: Reports campus issues, scans QR codes at locations, uploads evidence photos, tracks personal complaint status, comments on own complaints, verifies resolution, and submits ratings/feedback.
2. **Faculty**: Performs all student capabilities plus monitors and collaborates on complaints belonging to their academic/administrative department. New faculty signups require admin verification before faculty privileges activate.
3. **Staff (Maintenance / IT / Facilities)**: Views only complaints explicitly assigned to them, accepts or rejects assignments (with mandatory reason), updates work progress, uploads resolution proof photos, and posts internal or public updates.
4. **Admin (Campus Operations / Estate Office)**: Full visibility across all campus complaints, locations, departments, users, and audit logs. Approves faculty signups, creates staff/admin accounts, assigns/reassigns staff, generates location QR codes, broadcasts announcements, and reviews analytics/SLAs.

## 3. Functional Requirements

### 3.1 Authentication & Identity (FR-AUTH)
- **FR-AUTH-01**: Users can sign up with email, password, full name, roll/employee ID, optional department, and account type (`student` or `faculty`).
- **FR-AUTH-02**: Every signup automatically creates a `profiles` record with `role = 'student'`. Faculty signups are flagged `requested_role = 'faculty'` and `approval_status = 'pending'`.
- **FR-AUTH-03**: Staff and Admin accounts can only be created by an authenticated Admin via server-side privileged APIs.
- **FR-AUTH-04**: Users can log in, log out, and request/complete password resets using Supabase Auth.
- **FR-AUTH-05**: Post-login routing directs users to `/student`, `/faculty`, `/staff`, `/admin`, or `/pending-approval` based on their verified database profile.
- **FR-AUTH-06**: Unauthorized route access renders `/access-denied` with clear recovery navigation.

### 3.2 Complaint Management (FR-COMP — Phase 2)
- **FR-COMP-01**: Reporters submit complaints with title, description, category, priority, location (manual select or QR scan), and optional evidence images.
- **FR-COMP-02**: Every complaint receives a unique sequential ticket ID (`CF-YYYY-NNNNNN`) and automatic SLA deadline (`sla_due_at`).
- **FR-COMP-03**: Complaints follow a structured lifecycle: `submitted` → `under_review` → `assigned` → `accepted` → `in_progress` → `resolved` → `verified` → `closed`, with branches for `rejected` and `reopened`.
- **FR-COMP-04**: Every status transition appends an immutable row to `status_history`.
- **FR-COMP-05**: Duplicate complaints can be linked via `duplicate_of`.

### 3.3 AI Assistance via Gemini (FR-AI — Phase 2)
- **FR-AI-01**: Server-side Gemini analysis suggests `ai_suggested_category` and `ai_suggested_priority` from the title/description.
- **FR-AI-02**: Server-side duplicate detection flags likely open duplicates at the same location.

### 3.4 Staff Assignments & Proof of Work (FR-STAFF — Phase 2)
- **FR-STAFF-01**: Admins assign complaints to active staff members, creating an `assignments` record and notifying the staff member.
- **FR-STAFF-02**: Staff accept or reject assignments; rejecting requires a non-empty `rejection_reason`.
- **FR-STAFF-03**: Staff upload `resolution_proof` images before/when marking a complaint `resolved`.

### 3.5 QR Location Tagging (FR-QR — Phase 2/3)
- **FR-QR-01**: Each campus location maps to a revocable QR token (`qr_codes`).
- **FR-QR-02**: Scanning a QR code opens the complaint form pre-populated with that building, floor, and room.

### 3.6 Communication, Feedback & Analytics (FR-COMM / FR-ANLY — Phase 2/3)
- **FR-COMM-01**: Threaded comments support public replies and internal staff/admin notes (`is_internal = true`).
- **FR-COMM-02**: Key lifecycle events auto-generate rows in `notifications`.
- **FR-COMM-03**: Reporters submit one 1–5 star rating + comment per resolved/closed complaint.
- **FR-COMM-04**: Admins publish campus-wide or department/role-targeted announcements.
- **FR-ANLY-01**: Admin analytics visualize trends, SLA adherence, category distribution, and department/staff performance.

## 4. Non-Functional Requirements
- **NFR-SEC-01 (Zero Trust DB)**: Row Level Security enabled on 100% of application tables and storage buckets.
- **NFR-SEC-02 (No Privilege Escalation)**: Non-admins cannot mutate `profiles.role`, `approval_status`, or `is_active` via API or direct PostgREST calls.
- **NFR-SEC-03 (Secret Isolation)**: `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` never enter client-side bundles or browser network requests.
- **NFR-PERF-01 (Indexing)**: All foreign keys and high-frequency filters (`status`, `priority`, `created_at`, `location_id`, `department_id`) are indexed.
- **NFR-UX-01 (Responsiveness)**: All pages and dashboards function cleanly from 360px mobile to 1440px+ desktop viewports.
- **NFR-UX-02 (Theming & Accessibility)**: Light and dark modes maintain WCAG AA contrast; interactive controls support keyboard navigation and ARIA labels.
- **NFR-MAINT-01 (Type Safety)**: TypeScript `strict: true`, Zod validation for all inputs, ESLint + Prettier enforced.
