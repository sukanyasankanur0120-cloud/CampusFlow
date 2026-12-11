"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintSheetToolbar({ count }: { count: number }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 print:hidden">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/qr">
            <ArrowLeft className="h-4 w-4" />
            Back to QR Studio
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">
          Ready to print <strong className="text-foreground">{count}</strong> A4 QR poster cards.
        </p>
      </div>
      <Button type="button" variant="brand" onClick={() => window.print()}>
        <Printer className="h-4 w-4" />
        Print A4 Sheet
      </Button>
    </div>
  );
}
