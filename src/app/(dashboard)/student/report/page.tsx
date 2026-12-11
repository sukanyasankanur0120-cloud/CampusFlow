import * as React from "react";
import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { getReportFormReferenceData } from "@/server/complaints/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ComplaintReportForm } from "@/features/complaints/components/complaint-report-form";

export const metadata: Metadata = {
  title: "Report an Issue",
};

export default async function StudentReportPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; qr?: string }>;
}) {
  await requireRole(["student"]);
  const params = await searchParams;
  const refData = await getReportFormReferenceData();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Report a Campus Issue"
        description="Submit a maintenance, IT, hostel, or safety complaint with location details and optional photo evidence."
      />
      <ComplaintReportForm
        roleBasePath="/student"
        locations={refData.locations}
        categories={refData.categories}
        prefilledLocationId={params.location}
        qrToken={params.qr}
      />
    </div>
  );
}
