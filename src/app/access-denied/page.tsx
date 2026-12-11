import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { getCurrentUserWithProfile } from "@/server/auth/guards";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ROLE_HOME_ROUTES, ROLE_LABELS } from "@/types/domain";

export const metadata: Metadata = {
  title: "Access Denied",
};

export default async function AccessDeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const ctx = await getCurrentUserWithProfile();

  const reasonText =
    params.reason === "inactive"
      ? "Your CampusFlow account has been deactivated by an administrator."
      : params.reason === "rejected"
        ? "Your faculty role request was declined by an administrator."
        : params.reason === "profile_missing"
          ? "Your account profile is missing in the database. Ensure migrations are applied."
          : params.required
            ? `This workspace requires ${params.required} permissions.`
            : "You do not have permission to view the requested workspace.";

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
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <Badge variant="danger" className="mt-2">
              403 &middot; Access Denied
            </Badge>
            <CardTitle className="mt-2 text-2xl">Restricted Workspace</CardTitle>
            <CardDescription className="max-w-md">{reasonText}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ctx ? (
              <div className="rounded-lg border border-border bg-secondary/50 px-4 py-3 text-center text-xs text-muted-foreground">
                Signed in as{" "}
                <strong className="font-semibold text-foreground">
                  {ctx.profile.full_name}
                </strong>{" "}
                ({ROLE_LABELS[ctx.profile.role]})
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              {ctx && ctx.profile.is_active && ctx.profile.approval_status === "approved" ? (
                <Button asChild variant="brand">
                  <Link href={ROLE_HOME_ROUTES[ctx.profile.role]}>
                    Go to my {ROLE_LABELS[ctx.profile.role]} Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="brand">
                  <Link href="/">Return to Home</Link>
                </Button>
              )}
              {ctx ? <SignOutButton /> : null}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
