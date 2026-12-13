import type { UserRole } from "@/types/domain";

export type ModuleIconName =
  | "LayoutDashboard"
  | "ClipboardList"
  | "FilePlus2"
  | "QrCode"
  | "Wrench"
  | "Users"
  | "Building2"
  | "Megaphone"
  | "ShieldCheck"
  | "BarChart3"
  | "Bell"
  | "User"
  | "IdCard"
  | "Shield"
  | "Home"
  | "CalendarCheck"
  | "CalendarDays"
  | "DoorOpen"
  | "FileCheck2"
  | "UserCheck"
  | "Siren"
  | "Search"
  | "ShoppingBag"
  | "Car"
  | "Vote"
  | "BookOpen"
  | "Briefcase";

export interface ModuleNavItem {
  label: string;
  href: string;
  icon: ModuleIconName;
  roles: UserRole[];
  comingSoon?: boolean;
}

export interface PlatformModule {
  id: string;
  name: string;
  description: string;
  phase: "core" | "prompt2" | "prompt3";
  icon: ModuleIconName;
  allowedRoles: UserRole[];
  routes: string[];
  navItems: ModuleNavItem[];
}

export const MODULE_REGISTRY: PlatformModule[] = [
  {
    id: "dashboard",
    name: "Role Workspaces",
    description: "Role-specific command centers and KPI dashboards.",
    phase: "core",
    icon: "LayoutDashboard",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: ["/student", "/faculty", "/warden", "/staff", "/security", "/admin"],
    navItems: [
      { label: "Dashboard", href: "/student", icon: "LayoutDashboard", roles: ["student"] },
      { label: "Dashboard", href: "/faculty", icon: "LayoutDashboard", roles: ["faculty"] },
      { label: "Hostel Desk", href: "/warden", icon: "Home", roles: ["warden"] },
      { label: "Workbench", href: "/staff", icon: "LayoutDashboard", roles: ["staff"] },
      { label: "Security Gate", href: "/security", icon: "Shield", roles: ["security"] },
      { label: "Command Center", href: "/admin", icon: "LayoutDashboard", roles: ["admin"] },
    ],
  },
  {
    id: "complaints",
    name: "Campus Complaints",
    description: "Issue reporting, anonymous mode, Me-Too supports, SLA tracking, and proof of resolution.",
    phase: "core",
    icon: "ClipboardList",
    allowedRoles: ["student", "faculty", "warden", "staff", "admin"],
    routes: [
      "/student/report",
      "/student/complaints",
      "/faculty/report",
      "/faculty/complaints",
      "/staff/tasks",
      "/admin/complaints",
    ],
    navItems: [
      { label: "Report Issue", href: "/student/report", icon: "FilePlus2", roles: ["student"] },
      { label: "My Complaints", href: "/student/complaints", icon: "ClipboardList", roles: ["student"] },
      { label: "Report Issue", href: "/faculty/report", icon: "FilePlus2", roles: ["faculty"] },
      { label: "Complaints & Dept", href: "/faculty/complaints", icon: "ClipboardList", roles: ["faculty"] },
      { label: "Assigned Tasks", href: "/staff/tasks", icon: "Wrench", roles: ["staff"] },
      { label: "All Complaints", href: "/admin/complaints", icon: "ClipboardList", roles: ["admin"] },
    ],
  },
  {
    id: "qr-reporting",
    name: "QR Smart Reporting",
    description: "Opaque revocable QR location tags, camera scanner, PNG & printable A4 sheets.",
    phase: "core",
    icon: "QrCode",
    allowedRoles: ["student", "faculty", "warden", "staff", "admin"],
    routes: ["/scan", "/r/[token]", "/admin/qr", "/admin/qr/print"],
    navItems: [
      { label: "Scan Location QR", href: "/scan", icon: "QrCode", roles: ["student", "faculty", "warden", "staff"] },
      { label: "QR Studio", href: "/admin/qr", icon: "QrCode", roles: ["admin"] },
    ],
  },
  {
    id: "digital-id",
    name: "Digital Campus ID",
    description: "HMAC-signed short-lived digital ID card and staff/security verification scanner.",
    phase: "core",
    icon: "IdCard",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: ["/id", "/api/id/verify"],
    navItems: [
      {
        label: "Digital Campus ID",
        href: "/id",
        icon: "IdCard",
        roles: ["student", "faculty", "warden", "staff", "security", "admin"],
      },
    ],
  },
  {
    id: "admin-ops",
    name: "Campus Administration",
    description: "User provisioning, faculty approvals, departments, locations, SLA policy, announcements & audit logs.",
    phase: "core",
    icon: "Building2",
    allowedRoles: ["admin"],
    routes: ["/admin/users", "/admin/campus", "/admin/announcements", "/admin/audit"],
    navItems: [
      { label: "Users & Approvals", href: "/admin/users", icon: "Users", roles: ["admin"] },
      { label: "Campus & SLA", href: "/admin/campus", icon: "Building2", roles: ["admin"] },
      { label: "Announcements", href: "/admin/announcements", icon: "Megaphone", roles: ["admin"] },
      { label: "Audit Logs", href: "/admin/audit", icon: "ShieldCheck", roles: ["admin"] },
    ],
  },
  {
    id: "analytics-ai",
    name: "Analytics & CampusFlow AI",
    description: "Recharts SLA & hotspot dashboards, CSV/PDF exports, and safe Gemini NL assistant.",
    phase: "core",
    icon: "BarChart3",
    allowedRoles: ["faculty", "admin"],
    routes: ["/faculty/analytics", "/admin/analytics", "/api/analytics/export"],
    navItems: [
      { label: "Dept Analytics", href: "/faculty/analytics", icon: "BarChart3", roles: ["faculty"] },
      { label: "Analytics & AI", href: "/admin/analytics", icon: "BarChart3", roles: ["admin"] },
    ],
  },
  {
    id: "notifications-profile",
    name: "Notifications & Profile",
    description: "Realtime alerts center, announcements feed, and personal account settings.",
    phase: "core",
    icon: "Bell",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: ["/notifications", "/profile"],
    navItems: [
      {
        label: "Notifications",
        href: "/notifications",
        icon: "Bell",
        roles: ["student", "faculty", "warden", "staff", "security"],
      },
      {
        label: "Profile",
        href: "/profile",
        icon: "User",
        roles: ["student", "faculty", "warden", "staff", "security"],
      },
    ],
  },
  // Planned modules for Prompt 2 & Prompt 3 (registered centrally so later prompts plug in cleanly)
  {
    id: "attendance",
    name: "QR Attendance",
    description: "Rotating 30s HMAC QR lecture attendance and student percentage tracking.",
    phase: "prompt2",
    icon: "CalendarCheck",
    allowedRoles: ["student", "faculty", "admin"],
    routes: ["/attendance", "/api/attendance/export"],
    navItems: [
      {
        label: "QR Attendance",
        href: "/attendance",
        icon: "CalendarCheck",
        roles: ["student", "faculty", "admin"],
      },
    ],
  },
  {
    id: "events-clubs",
    name: "Events & Clubs",
    description: "Campus clubs, event RSVPs with waitlist auto-promotion, QR tickets, and Digital ID check-in.",
    phase: "prompt2",
    icon: "CalendarDays",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: ["/events", "/api/events/export"],
    navItems: [
      {
        label: "Events & Clubs",
        href: "/events",
        icon: "CalendarDays",
        roles: ["student", "faculty", "warden", "security", "admin"],
      },
    ],
  },
  {
    id: "room-booking",
    name: "Room & Lab Booking",
    description: "Conflict-free classroom/lab reservations, timetable CSV import, and Free Room Finder.",
    phase: "prompt2",
    icon: "DoorOpen",
    allowedRoles: ["student", "faculty", "admin"],
    routes: ["/bookings"],
    navItems: [
      {
        label: "Room Booking",
        href: "/bookings",
        icon: "DoorOpen",
        roles: ["student", "faculty", "admin"],
      },
    ],
  },
  {
    id: "gate-pass",
    name: "Permissions & Gate Pass",
    description: "Multi-step leave & hostel gate pass approvals and campus gate QR exit/entry logging.",
    phase: "prompt2",
    icon: "FileCheck2",
    allowedRoles: ["student", "faculty", "warden", "security", "admin"],
    routes: ["/gate-pass", "/security/gate"],
    navItems: [
      {
        label: "Permissions & Pass",
        href: "/gate-pass",
        icon: "FileCheck2",
        roles: ["student", "faculty", "warden", "admin"],
      },
      {
        label: "Gate Scanner",
        href: "/security/gate",
        icon: "QrCode",
        roles: ["security", "warden", "admin"],
      },
    ],
  },
  {
    id: "visitors",
    name: "Visitor Management",
    description: "Campus visitor pre-registration, walk-in host approvals, QR passes, and security check-in/out.",
    phase: "prompt2",
    icon: "UserCheck",
    allowedRoles: ["student", "faculty", "warden", "security", "admin"],
    routes: ["/visitors", "/api/visitors/export"],
    navItems: [
      {
        label: "Visitors",
        href: "/visitors",
        icon: "UserCheck",
        roles: ["student", "faculty", "warden", "security", "admin"],
      },
    ],
  },
  {
    id: "emergency-sos",
    name: "Emergency SOS",
    description: "Hold-to-confirm campus emergency alerts routed live to Security, Admin & Wardens.",
    phase: "prompt2",
    icon: "Siren",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: ["/sos"],
    navItems: [
      {
        label: "Emergency SOS",
        href: "/sos",
        icon: "Siren",
        roles: ["student", "faculty", "warden", "staff", "security", "admin"],
      },
    ],
  },
  {
    id: "community-hub",
    name: "Campus Community Hub",
    description: "Lost & Found (AI match), Marketplace, Carpool, Anonymous Polls & Suggestions, Study Resources, and Opportunities.",
    phase: "prompt3",
    icon: "ShoppingBag",
    allowedRoles: ["student", "faculty", "warden", "staff", "security", "admin"],
    routes: [
      "/lost-found",
      "/marketplace",
      "/carpool",
      "/polls",
      "/resources",
      "/opportunities",
      "/assistant",
      "/pulse",
    ],
    navItems: [
      { label: "Lost & Found", href: "/lost-found", icon: "Search", roles: ["student", "faculty", "warden", "staff", "security", "admin"] },
      { label: "Marketplace", href: "/marketplace", icon: "ShoppingBag", roles: ["student", "faculty", "admin"] },
      { label: "Carpool", href: "/carpool", icon: "Car", roles: ["student", "faculty", "staff", "admin"] },
      { label: "Polls & Box", href: "/polls", icon: "Vote", roles: ["student", "faculty", "warden", "staff", "security", "admin"] },
      { label: "Resources", href: "/resources", icon: "BookOpen", roles: ["student", "faculty", "admin"] },
      { label: "Opportunities", href: "/opportunities", icon: "Briefcase", roles: ["student", "faculty", "admin"] },
      { label: "AI Assistant", href: "/assistant", icon: "ShieldCheck", roles: ["student", "faculty", "warden", "staff", "security", "admin"] },
      { label: "Campus Pulse", href: "/pulse", icon: "BarChart3", roles: ["admin", "faculty", "warden"] },
    ],
  },
];

export function getNavItemsForRole(role: UserRole): ModuleNavItem[] {
  return MODULE_REGISTRY.flatMap((mod) =>
    mod.navItems.filter((item) => item.roles.includes(role))
  );
}

export function getModulesForRole(role: UserRole): PlatformModule[] {
  return MODULE_REGISTRY.filter((mod) => mod.allowedRoles.includes(role));
}
