import * as React from "react";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { getReportFormReferenceData } from "@/server/complaints/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ComplaintReportForm } from "@/features/complaints/components/complaint-report-form";

export const metadata: Metadata = {
  title: "Report Academic or Campus Issue",
};

export default async function FacultyReportPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; qr?: string }>;
}) {
  await requireRole(["faculty"]);
  const params = await searchParams;
  const refData = await getReportFormReferenceData();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Report an Academic or Facility Issue"
        description="Log lab, classroom, IT, or campus facility problems with automatic SLA tracking."
      />
      <ComplaintReportForm
        roleBasePath="/faculty"
        locations={refData.locations}
        categories={refData.categories}
        prefilledLocationId={params.location}
        qrToken={params.qr}
      />
    </div>
  );
}
