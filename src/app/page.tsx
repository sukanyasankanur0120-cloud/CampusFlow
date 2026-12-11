import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
} from "lucide-react";
import { getCurrentUserWithProfile } from "@/server/auth/guards";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPostLoginRoute } from "@/types/domain";

const PLATFORM_FEATURES = [
  {
    icon: QrCode,
    title: "QR-Tagged Campus Locations",
    description:
      "Every classroom, lab, hostel wing, library zone, and washroom carries a revocable QR tag that pre-fills building, floor, and room automatically.",
  },
  {
    icon: Sparkles,
    title: "Gemini-Assisted Triage",
    description:
      "Server-side AI recommends complaint categories and urgency levels while flagging likely duplicate open tickets at the same location.",
  },
  {
    icon: Clock,
    title: "SLA Deadlines & Audit Trail",
    description:
      "Every ticket gets a sequential CF-YYYY-NNNNNN ID, priority-weighted SLA due timestamp, and an append-only status history log.",
  },
  {
    icon: Camera,
    title: "Evidence & Resolution Proof",
    description:
      "Private, size-checked storage buckets separate reporter evidence photos from staff resolution proof with complaint-scoped access policies.",
  },
  {
    icon: Lock,
    title: "Database-Enforced RLS",
    description:
      "PostgreSQL Row Level Security isolates student, department faculty, assigned staff, and admin data even against direct API calls.",
  },
  {
    icon: BarChart3,
    title: "Campus Operations Analytics",
    description:
      "Track 90-day ticket volume, department turnaround times, SLA compliance, and recurring infrastructure hotspots from one command center.",
  },
];

const ROLES_OVERVIEW = [
  {
    icon: GraduationCap,
    role: "Students",
    access: "Self-Register · Instant Access",
    points: [
      "Scan location QR codes to report issues in under 30 seconds",
      "Attach photo evidence and follow live status milestones",
      "Verify completed repairs, reopen if needed, and rate service (1–5)",
    ],
  },
  {
    icon: UserCheck,
    role: "Faculty",
    access: "Self-Register · Admin Verified",
    points: [
      "Report lab, lecture hall, and departmental infrastructure issues",
      "Monitor all complaints routed to your academic department",
      "Collaborate directly with maintenance teams via ticket comments",
    ],
  },
  {
    icon: Wrench,
    role: "Operations Staff",
    access: "Admin Provisioned",
    points: [
      "Focused queue containing strictly your assigned work orders",
      "Accept or reject assignments (with required rejection reason)",
      "Advance ticket progress and upload photographic proof of repair",
    ],
  },
  {
    icon: ShieldCheck,
    role: "Campus Administration",
    access: "Full Campus Oversight",
    points: [
      "Approve pending faculty accounts and provision operations staff",
      "Assign technicians, manage departments, locations & QR posters",
      "Broadcast campus announcements and review immutable audit logs",
    ],
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Scan & Report",
    detail: "Scan the room QR poster or pick a location, add details, and attach evidence.",
  },
  {
    step: "02",
    title: "Triage & Route",
    detail: "Ticket ID CF-2026-XXXXXX and SLA deadline generate automatically with AI suggestions.",
  },
  {
    step: "03",
    title: "Assign & Fix",
    detail: "Assigned staff accept the ticket, update work status, and upload resolution proof.",
  },
  {
    step: "04",
    title: "Verify & Close",
    detail: "Reporters verify the fix and submit a 1–5 rating, closing the accountability loop.",
  },
];

export default async function LandingPage() {
  const ctx = await getCurrentUserWithProfile();
  const dashboardHref = ctx ? getPostLoginRoute(ctx.profile) : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-navy text-sm font-bold text-white dark:bg-brand-blue">
              CF
            </div>
            <span className="text-base font-semibold tracking-tight">CampusFlow</span>
          </Link>

          <nav
            aria-label="Landing sections"
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex"
          >
            <a href="#platform" className="transition-colors hover:text-foreground">
              Platform
            </a>
            <a href="#roles" className="transition-colors hover:text-foreground">
              Roles
            </a>
            <a href="#workflow" className="transition-colors hover:text-foreground">
              Workflow
            </a>
            <a href="#security" className="transition-colors hover:text-foreground">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {dashboardHref ? (
              <Button asChild variant="brand" size="sm">
                <Link href={dashboardHref}>
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button asChild variant="brand" size="sm">
                  <Link href="/signup">Get Started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border bg-card">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
            <div className="space-y-6 lg:col-span-7">
              <Badge variant="info" className="px-3 py-1 text-xs">
                <Building2 className="h-3.5 w-3.5" />
                Campus Complaint &amp; Operations Platform
              </Badge>

              <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight text-foreground sm:text-5xl">
                One Campus. One Platform.{" "}
                <span className="text-brand-blue">Everything Connected.</span>
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Replace scattered WhatsApp messages, paper registers, and lost emails with a
                structured campus operations hub. CampusFlow connects students, faculty,
                maintenance staff, and administrators from QR scan to verified resolution.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {dashboardHref ? (
                  <Button asChild variant="brand" size="lg">
                    <Link href={dashboardHref}>
                      Go to your Workspace
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild variant="brand" size="lg">
                      <Link href="/signup">
                        Create Campus Account
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="lg">
                      <Link href="/login">Sign In to Portal</Link>
                    </Button>
                  </>
                )}
              </div>

              <div className="grid max-w-xl grid-cols-3 gap-4 border-t border-border pt-6">
                <div>
                  <p className="text-xl font-semibold tabular-nums text-foreground">4 Roles</p>
                  <p className="text-xs text-muted-foreground">Strict RBAC + RLS</p>
                </div>
                <div>
                  <p className="text-xl font-semibold tabular-nums text-foreground">10 States</p>
                  <p className="text-xs text-muted-foreground">Audited lifecycle</p>
                </div>
                <div>
                  <p className="text-xl font-semibold tabular-nums text-foreground">QR + AI</p>
                  <p className="text-xs text-muted-foreground">Location &amp; triage</p>
                </div>
              </div>
            </div>

            {/* Operations Ticket Snapshot Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-border bg-brand-navy p-5 text-white shadow-lg">
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Live Ticket Preview
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                      CF-2026-000142
                    </p>
                  </div>
                  <StatusBadge status="in_progress" />
                </div>

                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-base font-semibold leading-snug text-white">
                      Six workstations unable to reach campus git server
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Academic Block 1 &middot; 2nd Floor &middot; CSE-Lab-01
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority="critical" />
                    <Badge
                      variant="outline"
                      className="border-white/20 bg-white/5 text-slate-200"
                    >
                      IT &amp; Wi-Fi Network
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-blue-400/30 bg-blue-500/15 text-blue-200"
                    >
                      <QrCode className="h-3 w-3" />
                      AB1-F2-LAB01
                    </Badge>
                  </div>

                  <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs">
                    <div className="flex items-center justify-between text-slate-300">
                      <span>Assigned Technician</span>
                      <span className="font-medium text-white">Kavita Deshmukh (IT)</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span>SLA Target</span>
                      <span className="font-medium text-amber-300">4h 30m remaining</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span>AI Triage Match</span>
                      <span className="font-medium text-emerald-300">
                        IT Network &middot; Critical
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                    <span>Append-only status history</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      RLS Verified
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Capabilities */}
        <section id="platform" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Platform Capabilities
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Engineered for real campus operations
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Built end-to-end on Next.js, Supabase PostgreSQL, and server-side Gemini AI —
              with clean separation between UI, business logic, and database security.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} className="h-full">
                  <CardHeader>
                    <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-brand-blue">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base">{feature.title}</CardTitle>
                    <CardDescription className="leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Role-Scoped Workspaces */}
        <section
          id="roles"
          className="border-y border-border bg-card py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
                Role-Scoped Workspaces
              </p>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Every stakeholder gets the exact tools they need
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Route guards and PostgreSQL RLS guarantee each role only views and acts on
                authorized campus data.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ROLES_OVERVIEW.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.role} className="flex flex-col bg-background">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-navy text-white dark:bg-brand-blue">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {item.access}
                        </span>
                      </div>
                      <CardTitle className="pt-2 text-base">{item.role}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                        {item.points.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Resolution Workflow */}
        <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Accountable Lifecycle
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              From broken fixture to verified sign-off in four steps
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-border bg-card p-5"
              >
                <span className="font-mono text-xs font-semibold text-brand-blue">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Security Banner & Final CTA */}
        <section id="security" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-brand-navy p-8 text-white sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
                <ShieldCheck className="h-4 w-4" />
                Security-First Architecture
              </div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Ready to connect your entire campus?
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                Sign in with a campus role account or register as a student/faculty member
                to explore your protected CampusFlow workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="brand" size="lg">
                <Link href="/signup">
                  Create Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-white/20 bg-white/5 text-white hover:bg-white/15 hover:text-white"
              >
                <Link href="/login">Sign In</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">CampusFlow</span>
            <span>&middot;</span>
            <span>One Campus. One Platform. Everything Connected.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign In
            </Link>
            <Link href="/signup" className="hover:text-foreground">
              Register
            </Link>
            <Link href="/forgot-password" className="hover:text-foreground">
              Reset Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
