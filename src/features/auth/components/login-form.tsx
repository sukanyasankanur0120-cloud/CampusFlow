"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { signInAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedRedirect = searchParams.get("redirect") ?? undefined;
  const justRegistered = searchParams.get("registered") === "1";

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const result = await signInAction({ email, password }, requestedRedirect);
      if (!result.ok) {
        setError(result.error ?? "Unable to sign in.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      toast.success("Signed in successfully.");
      router.push(result.redirectTo ?? "/");
      router.refresh();
    } catch {
      setError("Unexpected network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {justRegistered ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
          Registration received! Sign in below once your email is confirmed.
        </div>
      ) : null}

      <FormErrorBanner message={error} />

      <FormField id="login-email" label="Campus Email" required error={fieldErrors.email}>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@campusflow.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
          required
        />
      </FormField>

      <FormField
        id="login-password"
        label="Password"
        required
        error={fieldErrors.password}
      >
        <div className="relative">
          <Input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            className="pr-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </FormField>

      <div className="flex items-center justify-end">
        <Link
          href="/forgot-password"
          className="text-xs font-medium text-brand-blue hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" variant="brand" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Sign in to CampusFlow
          </>
        )}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        New student or faculty member?{" "}
        <Link href="/signup" className="font-medium text-brand-blue hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
