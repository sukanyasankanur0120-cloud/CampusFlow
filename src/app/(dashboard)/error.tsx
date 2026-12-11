"use client";

import * as React from "react";
import { ErrorState } from "@/components/shared/error-state";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-12">
      <ErrorState
        title="Unable to load workspace"
        message={error.message || "An unexpected error occurred while loading data."}
        onRetry={reset}
      />
    </div>
  );
}
