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
  title: "My Complaints",
};

export default async function StudentComplaintsPage() {
  const ctx = await requireRole(["student"]);
  const complaints = await listScopedComplaints(ctx, { onlyMine: true });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Complaints"
        description="Search, filter, and follow every ticket you have submitted."
        actions={
          <Button asChild variant="brand">
            <Link href="/student/report">
              <FilePlus2 className="h-4 w-4" />
              Report an Issue
            </Link>
          </Button>
        }
      />
      <ComplaintsListClient
        complaints={complaints}
        detailBasePath="/student/complaints"
        currentUserId={ctx.userId}
        emptyTitle="No complaints match your filters"
        emptyDescription="Submit a new issue or clear your active search and filters."
      />
    </div>
  );
}
