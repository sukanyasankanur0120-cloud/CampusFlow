import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between bg-brand-navy p-10 text-white lg:flex">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue text-sm font-bold text-white">
              CF
            </div>
            <span className="text-lg font-semibold tracking-tight">CampusFlow</span>
          </Link>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-300">
            Campus Operations Platform
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            One Campus. One Platform. Everything Connected.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Report classroom, lab, hostel, or IT issues in seconds via location QR codes.
            Every ticket is tracked against department SLAs with transparent status updates
            and role-scoped access control.
          </p>
          <ul className="space-y-3 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-blue" />
              <span>QR-tagged buildings, labs, classrooms &amp; hostels</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-blue" />
              <span>Role-isolated workspaces for Students, Faculty, Staff &amp; Admin</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-blue" />
              <span>Row-Level Security enforced at the PostgreSQL database layer</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          CampusFlow &copy; {new Date().getFullYear()} &middot; Secure Campus Operations
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to home</span>
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  );
}
