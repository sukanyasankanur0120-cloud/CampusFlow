# CampusFlow — Roles & Permissions Matrix

## 1. Role Definitions
| Role | Route Namespace | Account Creation | Default Approval |
|---|---|---|---|
| **Student** (`student`) | `/student/*` | Public signup (`/signup`) | `approved` immediately |
| **Pending Faculty** (`role='student'`, `requested_role='faculty'`, `approval_status='pending'`) | `/pending-approval` | Public signup (`/signup`) | `pending` until Admin approves |
| **Faculty** (`faculty`, `approval_status='approved'`) | `/faculty/*` | Admin approves pending faculty request | `approved` |
| **Staff** (`staff`) | `/staff/*` | Admin-provisioned only | `approved` |
| **Admin** (`admin`) | `/admin/*` | Admin-provisioned / Seeded | `approved` |

## 2. Capability Matrix

| Capability / Resource | Student | Pending Faculty | Approved Faculty | Staff | Admin |
|---|---|---|---|---|---|
| View public landing page (`/`) | Yes | Yes | Yes | Yes | Yes |
| Edit own profile (name, phone, avatar, roll/emp ID) | Yes | Yes | Yes | Yes | Yes |
| Change own `role` or `approval_status` | **No** | **No** | **No** | **No** | Yes (via admin tools) |
| Create complaint | Yes | **No** | Yes | **No** | Yes |
| View own complaints | Yes | **No** | Yes | **No** (assigned only) | Yes |
| View other students' complaints | **No** | **No** | Same department only | **No** (unless assigned) | Yes |
| View department complaints | **No** | **No** | Yes (own dept) | **No** | Yes |
| View assigned complaints | N/A | N/A | N/A | Yes (active assignments only) | Yes |
| View unassigned complaints | **No** | **No** | Same dept only | **No** | Yes |
| Assign / reassign staff | **No** | **No** | **No** | **No** | Yes |
| Accept / reject assignment | **No** | **No** | **No** | Yes (own active assignment; reject requires reason) | Yes |
| Update complaint status (work progress / resolve) | Cancel (`submitted`), Verify/Close (`resolved`), Reopen (<=7d) own | **No** | Same as Student + Verify/Close resolved complaints in own department | Assigned complaints only (`accepted`, `in_progress`, On Hold with reason, `resolved` with mandatory proof photo) | Any valid state-machine transition |
| Upload reporter evidence image | Own complaints | **No** | Own complaints | **No** | Any complaint |
| Upload resolution proof image | **No** | **No** | **No** | Assigned complaints only | Any complaint |
| Post public comment | Own complaints | **No** | Own + dept complaints | Assigned complaints | Any complaint |
| Post / read internal notes (`is_internal = true`) | **No** | **No** | **No** | Assigned complaints | Any complaint |
| Submit feedback (1–5 rating, 1 per complaint) | Own resolved/closed | **No** | Own resolved/closed | **No** | View all |
| Scan QR code to prefill location | Yes | **No** | Yes | Yes | Yes |
| Manage departments, locations, QR codes | **No** | **No** | **No** | **No** | Yes |
| Approve faculty / create staff & admin accounts | **No** | **No** | **No** | **No** | Yes |
| Publish announcements | **No** | **No** | **No** | **No** | Yes |
| View analytics & SLA reports | **No** | **No** | Dept summary (Phase 3) | Personal metrics | Full campus analytics |
| View `audit_logs` | **No** | **No** | **No** | **No** | Yes |

## 3. Route Access Rules
| Path Prefix | Allowed Roles | Unauthorized Behavior |
|---|---|---|
| `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/r/[token]` | Public (`/r/[token]` redirects unauthenticated visitors to `/login?redirect=/r/[token]`) | — |
| `/scan`, `/profile`, `/notifications` | Any authenticated active user | Redirect to `/login?redirect=<path>` |
| `/pending-approval` | Authenticated users with `approval_status = 'pending'` | Redirect to role home (or `/login`) |
| `/access-denied` | Any authenticated user | Redirect to `/login` if unauthenticated |
| `/student`, `/student/*` | `student` (`approval_status = 'approved'`) | Redirect to `/pending-approval` or `/access-denied` |
| `/faculty`, `/faculty/*` | `faculty` (`approval_status = 'approved'`) | Redirect to `/pending-approval` or `/access-denied` |
| `/staff`, `/staff/*` | `staff` (`is_active = true`) | Redirect to `/access-denied` |
| `/admin`, `/admin/*` | `admin` (`is_active = true`) | Redirect to `/access-denied` |
