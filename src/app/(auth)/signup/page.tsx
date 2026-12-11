import * as React from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { SignupForm } from "@/features/auth/components/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Create Account",
};

export default async function SignupPage() {
  let departments: Array<{ id: string; name: string; code: string }> = [];

  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("departments")
      .select("id, name, code")
      .eq("is_active", true)
      .order("name", { ascending: true });
    departments = data ?? [];
  } catch {
    // Gracefully degrade if database migrations haven't been applied yet
    departments = [];
  }

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl">Create your CampusFlow account</CardTitle>
        <CardDescription>
          Register as a Student for immediate access, or request a Faculty account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm departments={departments} />
      </CardContent>
    </Card>
  );
}
