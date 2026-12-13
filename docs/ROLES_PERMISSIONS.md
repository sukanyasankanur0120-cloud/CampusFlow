# CampusFlow — Roles & Permissions Matrix (Unified 6-Role Platform)

## 1. Role Definitions
| Role | Route Namespace | Account Creation | Default Approval |
|---|---|---|---|
| **Student** (`student`) | `/student/*` | Public signup (`/signup`) | `approved` immediately |
| **Pending Faculty** (`role='student'`, `requested_role='faculty'`, `approval_status='pending'`) | `/pending-approval` | Public signup (`/signup`) | `pending` until Admin approves |
| **Faculty** (`faculty`, `approval_status='approved'`) | `/faculty/*` | Admin approves pending faculty request | `approved` |
| **Warden** (`warden`) | `/warden/*` | Admin-provisioned only (with `hostel_block`) | `approved` |
| **Staff** (`staff`) | `/staff/*` | Admin-provisioned only | `approved` |
| **Security** (`security`) | `/security/*` | Admin-provisioned only | `approved` |
| **Admin** (`admin`) | `/admin/*` | Admin-provisioned / Seeded | `approved` |

## 2. Core Platform Capability Matrix (Implemented)

| Capability / Resource | Student | Approved Faculty | Warden | Staff | Security | Admin |
|---|---|---|---|---|---|---|
| View public landing page (`/`) & `/offline` | Yes | Yes | Yes | Yes | Yes | Yes |
| Digital Campus ID card (`/id`) | View own | View own | View own + Verify | View own + Verify | View own + Verify | View own + Verify |
| Verify signed ID tokens (`/api/id/verify`) | **No** | **No** | Yes (audited) | Yes (audited) | Yes (audited) | Yes (audited) |
| Edit own profile (name, phone, avatar, roll/emp ID) | Yes | Yes | Yes | Yes | Yes | Yes |
| Change own `role` or `approval_status` | **No** | **No** | **No** | **No** | **No** | Yes (via admin tools) |
| Create complaint (incl. Anonymous toggle) | Yes | Yes | **No** | **No** | **No** | Yes |
| Upvote similar open complaint ("Me too") | Yes | Yes | Yes (block) | **No** | **No** | Yes |
| View own complaints | Yes | Yes | Yes | **No** (assigned only) | **No** | Yes |
| View department / hostel block complaints | **No** | Own department | Own `hostel_block` | **No** | **No** | All campus |
| View assigned complaints | N/A | N/A | N/A | Active assignments only | **No** | All campus |
| View anonymous reporter identity | Own only | Own only | **Masked** | **Masked** | **No access** | **Masked** by default; explicit audited Reveal action only |
| Assign / reassign / auto-suggest staff | **No** | **No** | **No** | **No** | **No** | Yes |
| Accept / reject assignment | **No** | **No** | **No** | Own active assignment (reject requires reason) | **No** | Yes |
| Update complaint status / upload resolution proof | Cancel/Verify/Reopen own | Same + Dept verify | Comment/Track block | Assigned only (`resolved` requires proof photo) | **No** | Any valid transition |
| Scan QR location (`/scan`, `/r/[token]`) | Yes | Yes | Yes | Yes | Yes | Yes |
| Manage departments, locations, QR codes, SLA, users | **No** | **No** | **No** | **No** | **No** | Yes |
| View analytics & AI assistant | **No** | Dept analytics | **No** | Personal metrics | **No** | Full analytics + NL AI |
| View `audit_logs` | **No** | **No** | **No** | **No** | **No** | Yes |

## 3. Planned Multi-Module Access Matrix (Prompt 2 & Prompt 3 Roadmap)

| Planned Module | Phase | Student | Faculty | Warden | Staff | Security | Admin |
|---|---|---|---|---|---|---|---|
| QR Attendance | Prompt 2 | Check-in & own history | Create sessions & export | **No** | **No** | **No** | Overview & audit |
| Events & Clubs | Prompt 2 | Browse, RSVP, QR check-in | Co-ordinate & check-in | View | Support | Gate check-in | Approve & manage |
| Room / Lab Booking & Timetable | Prompt 2 | Request & view timetable | Approve dept / book | **No** | Setup view | **No** | Full manage |
| Permissions & Gate Pass | Prompt 2 | Request & show pass QR | Approve academic leave | Approve hostel gate pass | **No** | Scan & log exit/entry | Audit & override |
| Visitor Management | Prompt 2 | Pre-register personal guest | Pre-register academic guest | Pre-register hostel guest | **No** | Check-in/out & badge | Full log |
| Emergency SOS | Prompt 2 | Trigger SOS | Trigger SOS | Receive hostel SOS | Receive facility SOS | Receive & dispatch SOS | Monitor & close |
| Lost & Found | Prompt 3 | Post & claim | Post & claim | Post & claim | Log found items | Security desk custody | Moderate |
| Campus Marketplace | Prompt 3 | List & browse | List & browse | **No** | **No** | **No** | Moderate |
| Campus Carpool | Prompt 3 | Offer & join rides | Offer & join rides | **No** | Offer & join | **No** | Moderate |
| Polls & Suggestion Box | Prompt 3 | Vote & submit | Vote & submit | View hostel | Vote | Vote | Create & moderate |
| Study Resources | Prompt 3 | Upload & download | Upload & verify | **No** | **No** | **No** | Moderate |
| Opportunities Board | Prompt 3 | Browse & bookmark | Post & browse | **No** | **No** | **No** | Post & approve |
| Daily Digest | Prompt 3 | Personal summary | Personal summary | Hostel summary | Task summary | Gate summary | Campus digest |

## 4. Route Access Rules
| Path Prefix | Allowed Roles | Unauthorized Behavior |
|---|---|---|
| `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/offline`, `/r/[token]` | Public (`/r/[token]` redirects unauthenticated visitors to `/login?redirect=/r/[token]`) | — |
| `/id`, `/scan`, `/profile`, `/notifications` | Any authenticated active user | Redirect to `/login?redirect=<path>` |
| `/pending-approval` | Authenticated users with `approval_status = 'pending'` | Redirect to role home (or `/login`) |
| `/access-denied` | Any authenticated user | Redirect to `/login` if unauthenticated |
| `/student`, `/student/*` | `student` (`approval_status = 'approved'`) | Redirect to `/pending-approval` or `/access-denied` |
| `/faculty`, `/faculty/*` | `faculty` (`approval_status = 'approved'`) | Redirect to `/pending-approval` or `/access-denied` |
| `/warden`, `/warden/*` | `warden` (`is_active = true`) | Redirect to `/access-denied` |
| `/staff`, `/staff/*` | `staff` (`is_active = true`) | Redirect to `/access-denied` |
| `/security`, `/security/*` | `security` (`is_active = true`) | Redirect to `/access-denied` |
| `/admin`, `/admin/*` | `admin` (`is_active = true`) | Redirect to `/access-denied` |
