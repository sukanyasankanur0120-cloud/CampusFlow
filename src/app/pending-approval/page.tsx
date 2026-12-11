import * as React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Clock, ShieldCheck } from "lucide-react";
import { requireAuth } from "@/server/auth/guards";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_HOME_ROUTES } from "@/types/domain";

export const metadata: Metadata = {
  title: "Pending Approval",
};

export default async function PendingApprovalPage() {
  const ctx = await requireAuth();

  if (ctx.profile.approval_status === "approved") {
    redirect(ROLE_HOME_ROUTES[ctx.profile.role]);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-blue text-xs font-bold text-white">
            CF
          </div>
          <span className="text-base font-semibold">CampusFlow</span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <Card className="w-full max-w-lg">
          <CardHeader className="items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <Clock className="h-7 w-7" />
            </div>
            <Badge variant="warning" className="mt-2">
              Verification Pending
            </Badge>
            <CardTitle className="mt-2 text-2xl">Faculty Approval Required</CardTitle>
            <CardDescription className="max-w-md">
              Your faculty registration for{" "}
              <strong className="text-foreground">{ctx.profile.full_name}</strong> is
              queued for administrator review. Once approved, you&apos;ll unlock the
              Faculty &amp; Department workspace automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-secondary/50 p-4 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center justify-between">
                <span>Email</span>
                <span className="font-medium text-foreground">{ctx.profile.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Employee ID</span>
                <span className="font-medium text-foreground">
                  {ctx.profile.roll_or_employee_id ?? "Not provided"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Requested Role</span>
                <span className="font-medium capitalize text-foreground">
                  {ctx.profile.requested_role}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Department</span>
                <span className="font-medium text-foreground">
                  {ctx.departmentName ?? "Unassigned"}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                For campus security, elevated faculty roles cannot be self-assigned and
                are verified by Campus Administration.
              </span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Button asChild variant="brand">
                <Link href="/pending-approval">Refresh Approval Status</Link>
              </Button>
              <SignOutButton />
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
