# CampusFlow — 7-Minute Live Viva / Project Demo Script

**Default password for all demo accounts:** `CampusFlow@2026!`
**Pre-Demo Check (2 minutes before presenting):**
1. Run `npm run dev` and confirm `http://localhost:3000` loads cleanly.
2. Have a small sample JPG/PNG photo on Desktop (for resolution proof upload).
3. Keep two browser windows (or one normal + one Incognito window) ready if you want to show live Realtime notifications.

---

## Minute 0:00–0:45 — Landing Page & Architecture Positioning
- **URL**: `http://localhost:3000`
- **Action**: Scroll briefly through the Hero ("One Campus. One Platform. Everything Connected."), Live Ticket Preview card, 4 Role Workspaces, and toggle **Light / Dark Mode** in the topbar.
- **Talking Point**: Explain that CampusFlow uses **only Next.js 16, Supabase (Postgres + Auth + Storage + Realtime + RLS), and server-side Gemini AI**, with zero third-party auth or external servers.

## Minute 0:45–2:15 — QR Smart Reporting & Student Submission
- **Account**: `student1@campusflow.edu` (Aarav Sharma, CSE)
- **Click Path**:
  1. Navigate directly to `http://localhost:3000/r/cf-qr-ab1-f2-lab01` (simulates scanning the QR poster in AI & Systems Lab).
  2. Note the automatic redirect to `/login?redirect=/r/cf-qr-ab1-f2-lab01`.
  3. Sign in as `student1@campusflow.edu` → automatically bounced to `/student/report` with **AI & Systems Lab (`AB1-F2-LAB01`) pre-filled and locked** via QR.
  4. Type Title: `"Projector HDMI port flickering in Lab 01"` and Description: `"Screen blanks out every 2 minutes during practical exams."`
  5. Click **"Suggest Category & Priority"** → highlight the **AI-Generated Suggestion** badge, click **Apply Suggestion**, and click **"Check Similar Tickets"** to show duplicate detection.
  6. Click **"Submit Complaint"** → show generated ticket ID (`CF-2026-XXXXXX`) and status timeline.
- **Live Fallback**: If Wi-Fi drops Gemini, note that the **Rule-Based Suggestion** fallback triggers automatically with zero crash.

## Minute 2:15–3:30 — Admin Triage, Workload Dispatch & AI Summary
- **Account**: `admin@campusflow.edu` (Dr. Arvind Kulkarni)
- **Click Path**:
  1. Sign out → sign in as `admin@campusflow.edu` → lands on `/admin` (**Command Center** with 6 KPI cards & Urgent Queue).
  2. Click **All Complaints** → open the newly submitted ticket.
  3. Point out **AI Thread Summary** card and **Internal Note** toggle (hidden from students).
  4. In **Assign / Reassign Technician**, show live active workload counts beside every staff name; assign to **Kavita Deshmukh (IT)**.

## Minute 3:30–4:45 — Staff Workbench & Proof-of-Resolution
- **Account**: `staff.it@campusflow.edu` (Kavita Deshmukh)
- **Click Path**:
  1. Sign out → sign in as `staff.it@campusflow.edu` → lands on `/staff` (mention RLS ensures she ONLY sees tickets assigned to her).
  2. Open the newly assigned ticket from **Active Work Orders**.
  3. Click **Accept Assignment** → click **Start Work (In Progress)**.
  4. Mention **Put On Hold (With Reason)** and **Reject Assignment (Mandatory Reason)** controls.
  5. Try clicking **Mark Resolved** without a photo → show it's disabled until proof is attached!
  6. Attach the sample JPG/PNG photo, enter resolution note (`"Replaced damaged HDMI cable and verified 1080p display"`), and click **Mark Resolved**.

## Minute 4:45–5:30 — Student Verification, Rating & Faculty Department View
- **Account 1**: `student1@campusflow.edu`
  1. Open the resolved ticket → show the **Resolution Proof** photo (loaded via private signed URL!) and append-only timeline.
  2. Click **Verify & Close**, select **5 stars**, write a short comment, and confirm.
- **Account 2** (quick 20s peek): `faculty.cse@campusflow.edu` (Prof. Meera Nair)
  1. Show `/faculty/complaints` (My Reports vs Department Reports) and `/faculty/analytics` (strictly department-scoped).

## Minute 5:30–7:00 — Admin Analytics, AI NL Assistant, QR Studio & Security Proof
- **Account**: `admin@campusflow.edu`
- **Click Path**:
  1. Open `/admin/analytics`: highlight **Recurring Problems (3+ in 30d)** chronic hotspots, Recharts graphs (Complaints Over Time, Backlog Aging, Peak Hours, Department & Staff Performance), and **Complaints CSV** / **Print PDF Report** buttons.
  2. In **CampusFlow AI Analytics Assistant**, click the sample prompt `"Which hostel block had the most plumbing issues in the last 90 days?"` → show the **whitelisted template ID** (`top_locations_by_category`), plain-English answer, chart, and table (emphasize: zero raw SQL!).
  3. Open `/admin/qr` → show opaque `cfq_*` tokens, scan counts, **PNG Download**, and **Print A4 Sheet**.
  4. Open `/admin/audit` → show immutable audit trail (including `assign_staff` and `ai_nl_analytics` with zero PII).

---

## Emergency Live Fallbacks
- **Internet/Supabase slow during viva**: Run `npm run test:rls` and `npm run test:unit` in terminal to prove live security and state-machine enforcement in <10 seconds.
- **Need clean demo data before presenting**: Run `npm run reset:demo` to purge only seeded records and re-seed cleanly.
- **Gemini quota/network hiccup**: Every AI feature gracefully falls back to deterministic local rules while displaying `"Rule-Based Fallback"` — explain this as an intentional reliability feature!
