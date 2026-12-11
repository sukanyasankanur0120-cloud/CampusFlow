"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Info, Loader2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { signUpAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import { cn } from "@/lib/utils";

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

interface SignupFormProps {
  departments: DepartmentOption[];
}

export function SignupForm({ departments }: SignupFormProps) {
  const router = useRouter();
  const [requestedRole, setRequestedRole] = React.useState<"student" | "faculty">(
    "student"
  );
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [rollOrEmployeeId, setRollOrEmployeeId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const result = await signUpAction({
        fullName,
        email,
        requestedRole,
        rollOrEmployeeId,
        departmentId: departmentId || undefined,
        phone: phone || undefined,
        password,
        confirmPassword,
      });

      if (!result.ok) {
        setError(result.error ?? "Could not complete registration.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      toast.success(result.message ?? "Account created.");
      router.push(result.redirectTo ?? "/login");
      router.refresh();
    } catch {
      setError("Unexpected network error during registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormErrorBanner message={error} />

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">Account Type</span>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setRequestedRole("student")}
            className={cn(
              "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors cursor-pointer",
              requestedRole === "student"
                ? "border-brand-blue bg-accent/60 text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-secondary/60"
            )}
          >
            <GraduationCap className="h-4 w-4 text-brand-blue" />
            <span className="text-sm font-semibold text-foreground">Student</span>
            <span className="text-[11px] text-muted-foreground">
              Instant portal access
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRequestedRole("faculty")}
            className={cn(
              "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors cursor-pointer",
              requestedRole === "faculty"
                ? "border-brand-blue bg-accent/60 text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-secondary/60"
            )}
          >
            <UserCheck className="h-4 w-4 text-brand-blue" />
            <span className="text-sm font-semibold text-foreground">Faculty</span>
            <span className="text-[11px] text-muted-foreground">
              Pending admin approval
            </span>
          </button>
        </div>

        {requestedRole === "faculty" ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Faculty accounts start in a pending review state until an administrator
              verifies your employee ID and department.
            </span>
          </div>
        ) : null}
      </div>

      <FormField id="signup-name" label="Full Name" required error={fieldErrors.fullName}>
        <Input
          id="signup-name"
          name="fullName"
          autoComplete="name"
          placeholder="Aarav Sharma"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={submitting}
          required
        />
      </FormField>

      <FormField id="signup-email" label="Campus Email" required error={fieldErrors.email}>
        <Input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="student@campusflow.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
          required
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="signup-roll"
          label={requestedRole === "faculty" ? "Employee ID" : "Roll Number"}
          required
          error={fieldErrors.rollOrEmployeeId}
        >
          <Input
            id="signup-roll"
            name="rollOrEmployeeId"
            placeholder={requestedRole === "faculty" ? "FAC-CSE-204" : "24CSE088"}
            value={rollOrEmployeeId}
            onChange={(e) => setRollOrEmployeeId(e.target.value)}
            disabled={submitting}
            required
          />
        </FormField>

        <FormField id="signup-phone" label="Phone (optional)" error={fieldErrors.phone}>
          <Input
            id="signup-phone"
            name="phone"
            type="tel"
            placeholder="+91-9800000000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={submitting}
          />
        </FormField>
      </div>

      {departments.length > 0 ? (
        <FormField
          id="signup-dept"
          label="Department"
          hint={
            requestedRole === "faculty"
              ? "Required for department-level complaint visibility once approved."
              : "Optional — helps route academic lab reports."
          }
          error={fieldErrors.departmentId}
        >
          <Select value={departmentId} onValueChange={setDepartmentId}>
            <SelectTrigger id="signup-dept">
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent>
              {departments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="signup-password"
          label="Password"
          required
          error={fieldErrors.password}
        >
          <Input
            id="signup-password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="Min 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            required
          />
        </FormField>

        <FormField
          id="signup-confirm"
          label="Confirm Password"
          required
          error={fieldErrors.confirmPassword}
        >
          <Input
            id="signup-confirm"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
            required
          />
        </FormField>
      </div>

      <Button type="submit" variant="brand" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            {requestedRole === "faculty"
              ? "Request Faculty Account"
              : "Create Student Account"}
          </>
        )}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Operations staff and administrator accounts are provisioned by Campus Administration.
      </p>

      <p className="text-center text-sm text-muted-foreground">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-brand-blue hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
