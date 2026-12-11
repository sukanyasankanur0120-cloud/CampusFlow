import * as React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { FilePlus2 } from "lucide-react";
import { requireRole } from "@/server/auth/guards";
import { listScopedComplaints } from "@/server/complaints/queries";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ComplaintsListClient } from "@/features/complaints/components/complaints-list-client";

export const metadata: Metadata = {
  title: "My & Department Complaints",
};

export default async function FacultyComplaintsPage() {
  const ctx = await requireRole(["faculty"]);
  const complaints = await listScopedComplaints(ctx);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My & Department Complaints"
        description={`Viewing your personal submissions and all complaints routed to ${ctx.departmentName ?? "your department"}.`}
        actions={
          <Button asChild variant="brand">
            <Link href="/faculty/report">
              <FilePlus2 className="h-4 w-4" />
              Report an Issue
            </Link>
          </Button>
        }
      />
      <ComplaintsListClient
        complaints={complaints}
        detailBasePath="/faculty/complaints"
        currentUserId={ctx.userId}
        showScopeFilter
        emptyTitle="No complaints found"
        emptyDescription="Switch scope or adjust filters to inspect department and personal complaints."
      />
    </div>
  );
}
