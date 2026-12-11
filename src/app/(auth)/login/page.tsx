import * as React from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl">Sign in to CampusFlow</CardTitle>
        <CardDescription>
          Enter your campus credentials to access your role workspace.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <React.Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-muted" />}>
          <LoginForm />
        </React.Suspense>
      </CardContent>
    </Card>
  );
}
