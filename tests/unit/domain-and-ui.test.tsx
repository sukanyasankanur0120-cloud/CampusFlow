import * as React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { getPostLoginRoute } from "@/types/domain";
import { loginSchema, signupSchema } from "@/features/auth/schemas";
import { StatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { StatCard } from "@/components/shared/stat-card";

describe("Domain routing helpers", () => {
  it("routes active approved roles to their dedicated dashboards", () => {
    expect(
      getPostLoginRoute({ role: "student", approval_status: "approved", is_active: true })
    ).toBe("/student");
    expect(
      getPostLoginRoute({ role: "faculty", approval_status: "approved", is_active: true })
    ).toBe("/faculty");
    expect(
      getPostLoginRoute({ role: "staff", approval_status: "approved", is_active: true })
    ).toBe("/staff");
    expect(
      getPostLoginRoute({ role: "admin", approval_status: "approved", is_active: true })
    ).toBe("/admin");
  });

  it("routes pending faculty signups to /pending-approval", () => {
    expect(
      getPostLoginRoute({ role: "student", approval_status: "pending", is_active: true })
    ).toBe("/pending-approval");
  });

  it("blocks inactive and rejected users", () => {
    expect(
      getPostLoginRoute({ role: "student", approval_status: "approved", is_active: false })
    ).toBe("/access-denied?reason=inactive");
    expect(
      getPostLoginRoute({ role: "student", approval_status: "rejected", is_active: true })
    ).toBe("/access-denied?reason=rejected");
  });
});

describe("Auth validation schemas", () => {
  it("rejects staff or admin self-registration in public signupSchema", () => {
    const res = signupSchema.safeParse({
      fullName: "Malicious User",
      email: "bad@campusflow.edu",
      requestedRole: "admin",
      rollOrEmployeeId: "ADM-999",
      password: "Password123!",
      confirmPassword: "Password123!",
    });
    expect(res.success).toBe(false);
  });

  it("validates login credentials", () => {
    expect(
      loginSchema.safeParse({ email: "student1@campusflow.edu", password: "Password123!" })
        .success
    ).toBe(true);
    expect(loginSchema.safeParse({ email: "not-an-email", password: "123" }).success).toBe(
      false
    );
  });
});

describe("Design system UI components", () => {
  it("renders StatusBadge, PriorityBadge, and StatCard accurately", () => {
    render(
      <div>
        <StatusBadge status="in_progress" />
        <PriorityBadge priority="critical" />
        <StatCard label="Open Tickets" value={14} helperText="Last 30 days" />
      </div>
    );

    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("Open Tickets")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
  });
});
