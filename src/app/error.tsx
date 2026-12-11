"use client";

import * as React from "react";
import { ErrorState } from "@/components/shared/error-state";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-lg">
        <ErrorState
          title="Unexpected application error"
          message={
            error.digest
              ? `An internal error occurred (ref: ${error.digest}). Please retry.`
              : "Something went wrong while rendering this page. Please retry."
          }
          onRetry={reset}
        />
      </div>
    </div>
  );
}
