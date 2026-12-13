# CampusFlow — Database Schema

All schema objects live in PostgreSQL under the `public` schema (linked to `auth.users` and `storage.objects`) and are managed via versioned, idempotent SQL migrations in `supabase/migrations/`.

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 id"
    DEPARTMENTS ||--o{ PROFILES : "has members"
    DEPARTMENTS ||--o{ LOCATIONS : "owns/manages"
    DEPARTMENTS ||--o{ COMPLAINT_CATEGORIES : "default routing"
    DEPARTMENTS ||--o{ COMPLAINTS : "assigned dept"
    DEPARTMENTS ||--o{ ANNOUNCEMENTS : "optional scope"

    LOCATIONS ||--o{ QR_CODES : "tagged by"
    LOCATIONS ||--o{ COMPLAINTS : "occurred at"

    COMPLAINT_CATEGORIES ||--o{ COMPLAINTS : "categorizes"

    PROFILES ||--o{ COMPLAINTS : "reports"
    COMPLAINTS ||--o{ COMPLAINTS : "duplicate_of"
    COMPLAINTS ||--o{ COMPLAINT_IMAGES : "has media"
    COMPLAINTS ||--o{ ASSIGNMENTS : "assigned via"
    COMPLAINTS ||--o{ STATUS_HISTORY : "audit trail"
    COMPLAINTS ||--o{ COMMENTS : "discussion"
    COMPLAINTS ||--o| FEEDBACK : "1:0..1 rating"
    COMPLAINTS ||--o{ NOTIFICATIONS : "triggers"

    PROFILES ||--o{ COMPLAINT_IMAGES : "uploads"
    PROFILES ||--o{ ASSIGNMENTS : "staff_id"
    PROFILES ||--o{ ASSIGNMENTS : "assigned_by"
    PROFILES ||--o{ STATUS_HISTORY : "changed_by"
    PROFILES ||--o{ COMMENTS : "author_id"
    PROFILES ||--o{ ANNOUNCEMENTS : "created_by"
    PROFILES ||--o{ NOTIFICATIONS : "user_id"
    PROFILES ||--o{ FEEDBACK : "submitted_by"
    PROFILES ||--o{ QR_CODES : "created_by"
    PROFILES ||--o{ AUDIT_LOGS : "actor_id"

    DEPARTMENTS {
        uuid id PK
        text code UK
        text name UK
        boolean is_active
        boolean is_seed
    }

    PROFILES {
        uuid id PK_FK
        text email UK
        user_role role
        user_role requested_role
        approval_status approval_status
        uuid department_id FK
        text full_name
        text roll_or_employee_id UK
        text phone
        text avatar_url
        boolean is_active
        boolean is_seed
    }

    LOCATIONS {
        uuid id PK
        text code UK
        text name
        text building
        text floor
        text room
        location_type type
        uuid department_id FK
        boolean is_active
        boolean is_seed
    }

    QR_CODES {
        uuid id PK
        text token UK
        uuid location_id FK
        boolean active
        int scan_count
        uuid created_by FK
        boolean is_seed
    }

    COMPLAINT_CATEGORIES {
        complaint_category slug PK
        text label UK
        uuid default_department_id FK
        int default_sla_hours
        boolean is_active
        boolean is_seed
    }

    COMPLAINTS {
        uuid id PK
        text ticket_id UK
        text title
        text description
        complaint_category category
        complaint_priority priority
        complaint_status status
        uuid location_id FK
        uuid reporter_id FK
        uuid department_id FK
        complaint_category ai_suggested_category
        complaint_priority ai_suggested_priority
        uuid duplicate_of FK
        timestamptz sla_due_at
        timestamptz resolved_at
        boolean is_seed
        timestamptz created_at
    }

    COMPLAINT_IMAGES {
        uuid id PK
        uuid complaint_id FK
        uuid uploaded_by FK
        complaint_image_type image_type
        text storage_bucket
        text storage_path UK
        text mime_type
        int file_size_bytes
        boolean is_seed
    }

    ASSIGNMENTS {
        uuid id PK
        uuid complaint_id FK
        uuid staff_id FK
        uuid assigned_by FK
        assignment_status status
        text rejection_reason
        boolean is_active
        timestamptz assigned_at
        timestamptz accepted_at
        timestamptz rejected_at
        timestamptz completed_at
        boolean is_seed
    }

    STATUS_HISTORY {
        uuid id PK
        uuid complaint_id FK
        complaint_status from_status
        complaint_status to_status
        uuid changed_by FK
        text note
        boolean is_seed
        timestamptz created_at
    }

    COMMENTS {
        uuid id PK
        uuid complaint_id FK
        uuid author_id FK
        text body
        boolean is_internal
        boolean is_seed
    }

    ANNOUNCEMENTS {
        uuid id PK
        text title
        text body
        uuid department_id FK
        user_role target_role
        uuid created_by FK
        boolean is_pinned
        boolean is_active
        timestamptz expires_at
        boolean is_seed
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        notification_type type
        text title
        text message
        uuid complaint_id FK
        text link
        boolean is_read
        timestamptz read_at
        boolean is_seed
    }

    FEEDBACK {
        uuid id PK
        uuid complaint_id UK_FK
        uuid submitted_by FK
        smallint rating
        text comment
        boolean is_seed
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text action
        text entity_type
        uuid entity_id
        jsonb old_data
        jsonb new_data
        boolean is_seed
        timestamptz created_at
    }
```

## 2. PostgreSQL Enums
- `user_role`: `'student' | 'faculty' | 'warden' | 'staff' | 'security' | 'admin'`
- `approval_status`: `'approved' | 'pending' | 'rejected'`
- `location_type`: `'classroom' | 'lab' | 'hostel' | 'library' | 'canteen' | 'washroom' | 'parking' | 'auditorium' | 'office' | 'corridor' | 'sports' | 'other'`
- `complaint_category`: `'electrical' | 'plumbing' | 'it_network' | 'cleanliness' | 'furniture' | 'hvac' | 'safety_security' | 'hostel' | 'academic_infra' | 'other'`
- `complaint_priority`: `'low' | 'medium' | 'high' | 'critical'`
- `complaint_status`: `'submitted' | 'under_review' | 'assigned' | 'accepted' | 'in_progress' | 'resolved' | 'verified' | 'closed' | 'rejected' | 'reopened'`
- `complaint_image_type`: `'reporter_evidence' | 'resolution_proof'`
- `assignment_status`: `'pending' | 'accepted' | 'rejected' | 'reassigned' | 'completed'`
- `notification_type`: `'complaint_created' | 'status_changed' | 'assigned' | 'assignment_accepted' | 'assignment_rejected' | 'comment_added' | 'announcement' | 'sla_warning' | 'feedback_received' | 'account_approved'`

## 3. Automated Database Triggers
| Trigger | Table | Timing | Behavior |
|---|---|---|---|
| `trg_set_updated_at` | All mutable tables | `BEFORE UPDATE` | Sets `NEW.updated_at = now()`. |
| `on_auth_user_created` | `auth.users` | `AFTER INSERT` | Creates `public.profiles` with `role = 'student'`. If `raw_user_meta_data->>'requested_role' = 'faculty'`, sets `requested_role = 'faculty'` and `approval_status = 'pending'`. Ignores any attempt to self-assign `staff` or `admin`. |
| `trg_prevent_profile_privilege_escalation` | `public.profiles` | `BEFORE UPDATE` | Blocks non-admin authenticated users from changing `role`, `approval_status`, `is_active`, or `email`. |
| `trg_complaints_before_insert` | `public.complaints` | `BEFORE INSERT` | Generates `ticket_id` (`CF-YYYY-NNNNNN` from `complaint_ticket_seq`), fills default `department_id` and `sla_due_at` from `complaint_categories` when omitted. |
| `trg_complaints_status_sync` | `public.complaints` | `BEFORE UPDATE` | Sets `resolved_at = now()` on transition to `resolved`, clears `resolved_at` on `reopened`. |
| `trg_complaints_after_insert` | `public.complaints` | `AFTER INSERT` | Appends initial `status_history` row (`NULL -> NEW.status`) and creates `complaint_created` notification for reporter. |
| `trg_complaints_status_history` | `public.complaints` | `AFTER UPDATE OF status` | Appends immutable `status_history` row (`OLD.status -> NEW.status`) and notifies reporter (and active assignee if applicable). |
| `trg_assignments_notify` | `public.assignments` | `AFTER INSERT OR UPDATE OF status` | Notifies assigned staff on creation; notifies `assigned_by` + reporter on acceptance/rejection. |
| `trg_comments_notify` | `public.comments` | `AFTER INSERT` | Notifies complaint reporter (for public comments) and active assignee when someone else comments. |
| `trg_status_history_immutable` | `public.status_history` | `BEFORE UPDATE OR DELETE` | Raises exception (`42501`) enforcing append-only integrity. |
| `trg_audit_logs_immutable` | `public.audit_logs` | `BEFORE UPDATE OR DELETE` | Raises exception (`42501`) enforcing append-only integrity. |
| `trg_complaint_supports_sync` | `public.complaint_supports` | `AFTER INSERT OR DELETE` | Maintains `complaints.support_count` and auto-bumps priority when thresholds in `app_settings` (`3 / 6 / 12`) are crossed. |
| `trg_complaints_auto_critical_hazard` | `public.complaints` | `BEFORE INSERT` | Detects fire/electrical hazard/water near wiring keywords and elevates priority to `critical` with a 2-hour SLA. |

## 4. Indexing Strategy
- **Every foreign key column** has a dedicated B-tree index to prevent sequential scans on joins and `ON DELETE` cascades.
- **High-frequency filter indexes** on `complaints`: `status`, `priority`, `category`, `created_at DESC`, `location_id`, `department_id`, `reporter_id`, `sla_due_at`, and composite `(status, priority, created_at DESC)`.
- **Partial unique indexes**:
  - `idx_qr_codes_active_location` on `qr_codes(location_id) WHERE active = true` (one active QR per location).
  - `idx_assignments_active_complaint` on `assignments(complaint_id) WHERE is_active = true` (one active staff assignee per complaint).
- **Unread notification index**: `idx_notifications_user_unread` on `notifications(user_id, created_at DESC) WHERE is_read = false`.

## 5. Migration Files
1. `supabase/migrations/0001_enums_and_extensions.sql`
2. `supabase/migrations/0002_core_tables.sql`
3. `supabase/migrations/0003_indexes.sql`
4. `supabase/migrations/0004_functions_and_triggers.sql`
5. `supabase/migrations/0005_rls_policies.sql`
6. `supabase/migrations/0006_storage_buckets_and_policies.sql`
7. `supabase/migrations/0007_realtime_and_workflow_enhancements.sql`
8. `supabase/migrations/0008_analytics_and_ai_trgm.sql`
9. `supabase/migrations/0009_unified_platform_core.sql` — adds `warden` & `security` roles, `profiles.hostel_block`, `profiles.campus_id_token`, `complaints.is_anonymous`, `complaints.support_count`, `complaints.sla_escalated_at`, `complaint_supports`, `app_settings`, `v_complaints_safe` (security_invoker view masking anonymous reporters), `escalate_breached_slas()` + optional `pg_cron` schedule.
10. `supabase/migrations/0010_qr_attendance.sql` — Module A: `courses`, `sections`, `enrollments`, `class_sessions`, `attendance_records`, daily `notify_low_attendance_students()` (`pg_cron`), Realtime publication.
11. `supabase/migrations/0011_events_clubs.sql` — Module B: `clubs`, `club_members`, `events`, `event_rsvps`, `event_tickets`, `event_checkins`, atomic `rsvp_to_event()` capacity/waitlist RPC, automatic `trg_event_rsvp_promote_waitlist` trigger, 24h reminder (`pg_cron`).
12. `supabase/migrations/0012_room_booking_timetable.sql` — Module C: `btree_gist` extension, `bookable_resources`, `bookings` with `EXCLUDE USING gist (resource_id WITH =, slot WITH &&) WHERE (status IN ('pending', 'approved'))`, `timetable_entries`.
13. `supabase/migrations/0013_permissions_gate_pass.sql` — Module D: `request_types`, `request_chains`, `requests`, `request_steps`, `gate_logs`, `notify_gate_pass_overstays()` (`pg_cron`).
14. `supabase/migrations/0014_visitor_management.sql` — Module E: `visitors` (with admin blacklist), `visitor_passes`, `visitor_logs`.
15. `supabase/migrations/0015_emergency_sos.sql` — Module F: `sos_events`, `sos_response_logs`, `trg_sos_purge_live_track` privacy trigger, strict responder-only RLS, Realtime publication.
16. `supabase/migrations/0016_lost_and_found.sql` — Module G: `lost_found_items` (with private `verification_secret`), `lost_found_matches`, `lost_found_claims`, 60-day auto-archive (`pg_cron`).
17. `supabase/migrations/0017_campus_marketplace.sql` — Module H: `marketplace_listings`, `marketplace_interests` (contact privacy gate), `marketplace_messages`, `marketplace_reports`.
18. `supabase/migrations/0018_carpool.sql` — Module I: `carpool_trips`, `carpool_requests`, atomic `accept_carpool_request()` & `cancel_carpool_request()` seat RPCs, hourly auto-expire (`pg_cron`).
19. `supabase/migrations/0019_polls_suggestions.sql` — Module J: `polls`, `poll_options`, `poll_participation` (voter uniqueness), `poll_ballots` (unlinked anonymous choices — NO `user_id`), `cast_anonymous_vote()` RPC, `anonymous_suggestions`, `suggestion_upvotes`.
20. `supabase/migrations/0020_study_resources.sql` — Module K: `study_resources` (faculty approval + AI summary/tags), `study_resource_bookmarks`, `study_resource_ratings`.
21. `supabase/migrations/0021_opportunities.sql` — Module L: `opportunities`, `opportunity_bookmarks`, 3-day & 1-day deadline reminders (`pg_cron`).
22. `supabase/migrations/0022_assistant_knowledge_base.sql` — Part 3: `kb_documents`, `kb_chunks` with generated PostgreSQL `tsvector` GIN index (`idx_kb_chunks_fts`) for zero-external-vector-DB RAG.
6. `supabase/migrations/0006_storage_buckets_and_policies.sql`
7. `supabase/migrations/0007_realtime_and_workflow_enhancements.sql` (Supabase Realtime publications for `notifications`, `complaints`, `assignments`, `comments`, `announcements`; reporter cancel & department-faculty verification RLS update; announcement fanout trigger)
8. `supabase/migrations/0008_analytics_pg_trgm.sql` (`pg_trgm` extension + GIN trigram indexes on `complaints.title`/`description`, composite analytics indexes, `v_recurring_problems` SQL view, `find_similar_open_complaints()` RPC)
9. Combined single-file bundle: `supabase/all_migrations.sql`
