# CampusFlow — Final Project Report

**Title:** CampusFlow: A Production-Style Campus Complaint & Facility Operations Platform  
**Tagline:** *"One Campus. One Platform. Everything Connected."*  
**Domain:** Full-Stack Web Engineering, Role-Based Security, Operations Analytics & Applied AI

---

## Abstract
University campuses manage hundreds of recurring infrastructure, IT, electrical, plumbing, hostel, and cleanliness issues across distributed buildings every semester. Traditional reporting relies on fragmented WhatsApp messages, paper registers, or ad-hoc emails, leading to lost complaints, unclear ownership, missed Service Level Agreements (SLAs), and zero visibility into recurring chronic problems. **CampusFlow** is a production-grade full-stack campus complaint and operations platform built with **Next.js (App Router, TypeScript strict)**, **Supabase (PostgreSQL, Auth, Storage, Realtime, Row-Level Security)**, and server-side **Google Gemini AI**. It unifies Students, Faculty, Operations Staff, and Campus Administration through QR-tagged campus locations, a strict 10-state audited complaint lifecycle, photographic proof of resolution, real-time notifications, Recharts operations analytics, and prompt-injection-safe AI assistance.

---

## 1. Introduction
Modern higher-education institutions operate like mini-cities with academic blocks, laboratories, libraries, residential hostels, canteens, and parking zones. Maintaining high uptime of classrooms, network access points, projectors, water coolers, and safety lighting directly impacts academic continuity and student well-being. CampusFlow replaces informal reporting channels with an accountable, auditable, mobile-first digital workflow.

## 2. Problem Statement
Existing campus maintenance workflows suffer from five systemic gaps:
1. **Friction & Ambiguous Locations**: Reporters write vague descriptions ("AC broken in Block 1") without exact floor/room identifiers.
2. **Lack of Transparency**: Students and faculty have no visibility into who is assigned, current progress, or expected SLA timelines.
3. **Unverified Closures**: Tickets are frequently marked "done" without photographic proof or reporter verification.
4. **Weak Access Controls**: Shared spreadsheets or ad-hoc portals expose private student/staff data and lack role isolation.
5. **No Operational Intelligence**: Administration cannot detect chronic hotspots (e.g., recurring plumbing leaks in a hostel wing) or measure department SLA compliance.

## 3. Objectives
- Provide a unified multi-role web platform (installable as a PWA) for Students, Faculty, Staff, and Administrators.
- Implement QR Smart Reporting using revocable opaque tokens mapped to physical campus locations.
- Enforce zero-trust data isolation at the PostgreSQL layer using Row-Level Security (RLS) and immutable audit trails.
- Enforce a strict server-side complaint state machine with mandatory resolution proof photos, 7-day reopen windows, and 1–5 star verification feedback.
- Deliver live Realtime notifications, Recharts analytics dashboards (Admin campus-wide & Faculty department-scoped) with CSV/PDF export, and safe server-only Gemini AI assistance.

## 4. Literature & Existing Systems Comparison

| Feature | Paper Registers / Email | Generic Helpdesk (e.g., osTicket) | CampusFlow (v1.0.0) |
|---|---|---|---|
| Physical Location QR Smart Reporting | No | No | Yes (opaque revocable tokens, PNG + printable A4 sheets, camera + manual fallback) |
| Database-Enforced Row-Level Security (RLS) | N/A | App-layer only | Yes (all 14 Postgres tables + 3 Storage buckets) |
| Mandatory Photographic Resolution Proof | No | Optional attachment | Enforced server-side before staff can mark `resolved` |
| Department Faculty Oversight & Verification | No | Limited | Yes (department view, department analytics, verify on behalf of dept) |
| Recurring Chronic Hotspot Detection | Manual | Manual | Automated (3+ complaints in 30d per location+category with suggested action) |
| Safe AI Triage & Whitelisted NL Analytics | No | Add-on / paid | Built-in server-only Gemini with Zod schemas, prompt-injection defense & graceful fallback |

## 5. Software Requirements Specification (SRS) Summary
- **Functional Requirements**: Role-based authentication & pending faculty approval (`FR-AUTH`), complaint submission with 4 compressed photos & draft autosave (`FR-COMP`), QR resolution & scanner (`FR-QR`), staff accept/reject/on-hold/resolve (`FR-STAFF`), admin triage/bulk actions/users/campus/SLA/announcements/audit (`FR-ADMIN`), live Realtime notifications (`FR-RT`), Recharts analytics & exports (`FR-ANLY`), and optional human-reviewed Gemini AI (`FR-AI`).
- **Non-Functional Requirements**: Strict TypeScript (`strict: true`), PostgreSQL RLS on 100% of tables, HTTP security headers (CSP, HSTS, `X-Frame-Options: DENY`), responsive mobile/desktop UI (`390px`–`1440px+`), light/dark theming, and graceful degradation when AI is disabled.

---

## 6. System Design

### 6.1 Data Flow Diagram — Level 0 (Context Diagram)
```mermaid
flowchart LR
    Student["Student"] -->|"Submit Complaint / QR Scan / Verify & Rate"| CF(("CampusFlow Platform"))
    CF -->|"Ticket ID, Status Timeline, Notifications"| Student

    Faculty["Faculty"] -->|"Report Issue / Dept Verification / Dept Analytics"| CF
    CF -->|"Dept Complaints, Dept KPIs, Alerts"| Faculty

    Staff["Operations Staff"] -->|"Accept/Reject, Progress, Resolution Proof"| CF
    CF -->|"Assigned Work Orders, SLA Deadlines"| Staff

    Admin["Campus Admin"] -->|"Assign Staff, Approvals, QR Studio, NL Queries"| CF
    CF -->|"Command Center KPIs, Analytics, Audit Logs"| Admin

    CF <-->|"Structured JSON Prompts / Safe Responses"| Gemini["Google Gemini API (Server-Only)"]
```

### 6.2 Data Flow Diagram — Level 1 (Core Complaint Lifecycle)
```mermaid
flowchart TB
    U["Student / Faculty"] -->|"1. Scan /r/token or Pick Location"| P1["1.0 Complaint Intake & Rate Limit"]
    P1 -->|"Optional AI Triage / Duplicate Check"| AI["5.0 Gemini AI Service"]
    P1 -->|"Store Evidence Photos"| S1[("Supabase Storage: complaint-evidence")]
    P1 -->|"Insert (RLS) + Auto Ticket ID & SLA"| D1[("DB: complaints + status_history")]

    D1 -->|"Trigger Notification"| P2["2.0 Admin Triage & Dispatch"]
    Admin["Administrator"] --> P2
    P2 -->|"Create Active Assignment + Audit Log"| D2[("DB: assignments + audit_logs")]

    D2 -->|"Realtime Alert"| P3["3.0 Staff Execution"]
    Staff["Operations Staff"] --> P3
    P3 -->|"Reject w/ Reason -> Return to Admin"| P2
    P3 -->|"Upload Mandatory Proof"| S2[("Supabase Storage: resolution-proof")]
    P3 -->|"Mark Resolved"| D1

    D1 -->|"Realtime Alert"| P4["4.0 Verification, Feedback & Analytics"]
    U -->|"Verify & Close (1-5 Rating) or Reopen (<=7d)"| P4
    P4 --> D3[("DB: feedback + Analytics Views")]
    D3 -->|"Recharts / CSV / Print PDF"| Admin
```

### 6.3 Use-Case Diagram
```mermaid
flowchart LR
    subgraph Actors
        A1["Student"]
        A2["Faculty"]
        A3["Operations Staff"]
        A4["Administrator"]
    end

    subgraph CampusFlow System
        UC1(("Scan QR / Submit Complaint"))
        UC2(("Track Timeline & Comment"))
        UC3(("Verify, Rate & Reopen <=7d"))
        UC4(("View Dept Complaints & Analytics"))
        UC5(("Accept/Reject & Resolve w/ Proof"))
        UC6(("Triage, Assign & Bulk Manage"))
        UC7(("Approve Faculty & Provision Users"))
        UC8(("Manage Campus, SLA & QR Studio"))
        UC9(("Campus Analytics & AI NL Assistant"))
    end

    A1 --> UC1
    A1 --> UC2
    A1 --> UC3

    A2 --> UC1
    A2 --> UC2
    A2 --> UC3
    A2 --> UC4

    A3 --> UC2
    A3 --> UC5

    A4 --> UC6
    A4 --> UC7
    A4 --> UC8
    A4 --> UC9
```

### 6.4 Entity-Relationship Diagram (Summary)
*(Full column-level Mermaid ER diagram is maintained in `docs/DATABASE_SCHEMA.md`.)*
```mermaid
erDiagram
    DEPARTMENTS ||--o{ PROFILES : "belongs to"
    DEPARTMENTS ||--o{ LOCATIONS : "owns"
    DEPARTMENTS ||--o{ COMPLAINTS : "routed to"
    LOCATIONS ||--o{ QR_CODES : "tagged by"
    LOCATIONS ||--o{ COMPLAINTS : "occurred at"
    PROFILES ||--o{ COMPLAINTS : "reports"
    COMPLAINTS ||--o{ COMPLAINT_IMAGES : "evidence/proof"
    COMPLAINTS ||--o{ ASSIGNMENTS : "assigned via"
    COMPLAINTS ||--o{ STATUS_HISTORY : "append-only log"
    COMPLAINTS ||--o{ COMMENTS : "thread"
    COMPLAINTS ||--o| FEEDBACK : "1:0..1 rating"
    COMPLAINTS ||--o{ NOTIFICATIONS : "alerts"
    PROFILES ||--o{ AUDIT_LOGS : "audited actions"
```

---

## 7. Implementation Highlights
- **Frontend & Design System**: Next.js 16.5.1 App Router, React 19, Tailwind CSS v4 with `#101828` Navy, `#3B82F6` Blue, `#F7F9FC` surface tokens, Inter font, light/dark modes, collapsible `AppShell`, `DataTable`, `FileDropzone`, `ConfirmDialog`, loading skeletons, error boundaries, and installable PWA manifest.
- **Database & Security**: 8 versioned SQL migrations (`0001`–`0008`), 14 RLS-enabled tables, 3 Storage buckets, `pg_trgm` trigram similarity search, strict status state machine, sliding-window auth rate limiting, DB complaint rate limiting, CSP/HSTS headers, and zero secrets in browser bundles.
- **Analytics & AI**: Server-aggregated Recharts visualizations (Over Time, Status, Category, Priority, Backlog Aging, Peak Hours/Weekdays, Satisfaction Trend, Department & Staff tables, Location Leaderboard, Recurring Problems), formula-safe CSV export, print-ready PDF stylesheet, and `@google/genai` (`gemini-3.5-flash-lite`) with XML prompt-injection delimiters, Zod output schemas, whitelisted NL query templates, and deterministic fallbacks.

## 8. Testing & Verification Results
- **TypeScript (`npm run typecheck`)**: Passed (0 errors, `strict: true`).
- **ESLint (`npm run lint`)**: Passed (0 errors, 0 warnings).
- **Production Build (`npm run build`)**: Passed (34/34 routes compiled).
- **Unit Tests (`npm run test:unit`)**: **21/21 passed** (state machine, SLA, reopen window, analytics math, CSV injection defense, AI sanitization/fallback/whitelist, UI components).
- **Live PostgreSQL RLS Tests (`npm run test:rls`)**: **4/4 passed** against live Supabase (student isolation, anti-privilege-escalation, staff isolation, admin full read).
- **Playwright End-to-End Tests (`npm run test:e2e`)**: **7/7 passed** against real Next.js + live Supabase (public flows, full QR-to-resolution-to-5-star-rating golden path with real PNG upload, all 4 roles at 1280×800 desktop & 390×844 mobile with <=4px overflow, cross-role `/access-denied`, analytics access control & CSV export, live Gemini AI triage & NL assistant, security headers, and staff rejection returning ticket to admin queue).

## 9. Captured Verification Screenshots
1. `student-desktop.png` & `student-mobile.png` — Student Portal KPIs, recent tickets, announcements, responsive mobile view.
2. `student-report-ai.png` — Complaint submission form with AI-Generated category & priority suggestion applied.
3. `faculty-desktop.png`, `faculty-mobile.png`, & `faculty-analytics-desktop.png` — Faculty workspace and department-scoped Recharts analytics.
4. `staff-desktop.png` & `staff-mobile.png` — Staff Workbench with active work orders, SLA overdue badges, and avg completion time.
5. `admin-desktop.png`, `admin-mobile.png`, & `admin-analytics-ai-desktop.png` — Admin Command Center KPIs and Analytics + live AI NL Assistant response.

## 10. Limitations
- Physical smartphone camera scanning on `/scan` requires HTTPS on mobile browsers (manual room-code fallback and `/r/[token]` are fully verified in automated browser tests).
- Supabase Realtime live cross-tab pushes and `pg_trgm` RPC require applying migrations `0007` and `0008` in the Supabase SQL Editor (the app includes clean server fallbacks before they are applied).
- Auth sliding-window rate limiting uses in-memory storage per Node process; multi-region serverless deployments would migrate this to a Postgres rate-limit table.

## 11. Future Scope
Detailed in `docs/FUTURE_SCOPE.md`: Web Push notifications, IndexedDB offline photo queue, asset-level QR tracking, `pg_cron` SLA escalation rules, preventive maintenance scheduling, multilingual staff UI, institutional SAML SSO, and IoT sensor telemetry.

## 12. Conclusion
CampusFlow demonstrates that a solo CSE developer can deliver a security-first, production-caliber campus operations platform using modern web primitives, zero-trust PostgreSQL RLS, real-time updates, actionable operations analytics, and responsibly engineered AI.

## 13. References
1. Next.js 16 App Router Documentation — https://nextjs.org/docs
2. Supabase PostgreSQL Row-Level Security & Storage Guides — https://supabase.com/docs
3. Google Gen AI TypeScript SDK (`@google/genai`) — https://ai.google.dev/gemini-api/docs
4. OWASP Top 10 & Cheat Sheet Series (Access Control, CSV Injection, Prompt Injection) — https://owasp.org
5. Recharts & Radix UI Accessibility Primitives — https://recharts.org, https://www.radix-ui.com
