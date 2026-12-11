"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  ExternalLink,
  Loader2,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkGenerateMissingQrCodesAction,
  generateQrForLocationAction,
  toggleQrActiveAction,
} from "@/features/qr/actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface AdminQrLocationItem {
  locationId: string;
  code: string;
  name: string;
  building: string;
  floor: string;
  room: string;
  qrId: string | null;
  token: string | null;
  active: boolean;
  scanCount: number;
  qrDataUrl: string | null;
}

interface AdminQrStudioClientProps {
  items: AdminQrLocationItem[];
}

export function AdminQrStudioClient({ items }: AdminQrStudioClientProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [actionBusyId, setActionBusyId] = React.useState<string | null>(null);
  const [confirmRegen, setConfirmRegen] = React.useState<AdminQrLocationItem | null>(null);
  const [confirmToggle, setConfirmToggle] = React.useState<AdminQrLocationItem | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      `${item.name} ${item.building} ${item.floor} ${item.room} ${item.code} ${item.token ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [items, search]);

  const missingCount = items.filter((i) => !i.qrId || !i.active).length;

  const toggleSelect = (locationId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(locationId)) next.delete(locationId);
      else next.add(locationId);
      return next;
    });
  };

  const handleBulkGenerate = async () => {
    setBulkBusy(true);
    try {
      const res = await bulkGenerateMissingQrCodesAction();
      if (!res.ok) {
        toast.error(res.error ?? "Bulk generation failed.");
        return;
      }
      toast.success(
        res.createdCount === 0
          ? "Every active campus location already has an active QR code."
          : `Generated ${res.createdCount} new opaque QR codes.`
      );
      router.refresh();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleGenerateOrRegen = async (item: AdminQrLocationItem) => {
    setActionBusyId(item.locationId);
    try {
      const res = await generateQrForLocationAction(item.locationId);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to generate QR.");
        return;
      }
      setConfirmRegen(null);
      toast.success(`QR code generated for ${item.name}.`);
      router.refresh();
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleActive = async (item: AdminQrLocationItem) => {
    if (!item.qrId) return;
    setActionBusyId(item.locationId);
    try {
      const res = await toggleQrActiveAction(item.qrId, !item.active);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to update QR status.");
        return;
      }
      setConfirmToggle(null);
      toast.success(
        item.active ? `Deactivated QR for ${item.code}.` : `Activated QR for ${item.code}.`
      );
      router.refresh();
    } finally {
      setActionBusyId(null);
    }
  };

  const printHref =
    selectedIds.size > 0
      ? `/admin/qr/print?locations=${Array.from(selectedIds).join(",")}`
      : "/admin/qr/print";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search building, room, or code..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={bulkBusy}
            onClick={() => void handleBulkGenerate()}
          >
            {bulkBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Generate Missing ({missingCount})
          </Button>
          <Button asChild variant="brand">
            <Link href={printHref}>
              <Printer className="h-4 w-4" />
              Print A4 Sheet {selectedIds.size > 0 ? `(${selectedIds.size})` : "(All Active)"}
            </Link>
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={QrCode}
          title="No locations matched your search"
          description="Try a different building name or room code."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const busy = actionBusyId === item.locationId;
            return (
              <Card key={item.locationId} className="flex flex-col">
                <CardContent className="flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(item.locationId)}
                          onChange={() => toggleSelect(item.locationId)}
                          aria-label={`Select ${item.name} for A4 sheet`}
                          className="h-4 w-4 rounded border-input accent-brand-blue"
                        />
                        <p className="truncate text-sm font-semibold text-foreground">
                          {item.name}
                        </p>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.building} &middot; {item.floor} &middot; {item.room}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {item.code}
                        </Badge>
                        {item.qrId ? (
                          <Badge variant={item.active ? "success" : "secondary"}>
                            {item.active ? "Active" : "Inactive"}
                          </Badge>
                        ) : (
                          <Badge variant="warning">No QR</Badge>
                        )}
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {item.scanCount} scans
                        </span>
                      </div>
                    </div>

                    {item.qrDataUrl ? (
                      <div className="shrink-0 overflow-hidden rounded-lg border border-border bg-white p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.qrDataUrl}
                          alt={`QR code for ${item.code}`}
                          className="h-20 w-20"
                        />
                      </div>
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 text-muted-foreground">
                        <QrCode className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                  </div>

                  {item.token ? (
                    <div className="rounded-lg bg-secondary/50 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground truncate">
                      /r/{item.token}
                    </div>
                  ) : null}

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                    {item.token ? (
                      <>
                        <Button asChild variant="outline" size="sm">
                          <a href={`/api/qr/${encodeURIComponent(item.token)}/png`}>
                            <Download className="h-3.5 w-3.5" />
                            PNG
                          </a>
                        </Button>
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/r/${item.token}`} target="_blank">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Test
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmToggle(item)}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {item.active ? "Disable" : "Enable"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmRegen(item)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Rotate
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="brand"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleGenerateOrRegen(item)}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <QrCode className="h-3.5 w-3.5" />
                        )}
                        Generate QR
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmRegen)}
        onOpenChange={(o) => !o && setConfirmRegen(null)}
        title="Rotate & regenerate QR token?"
        description={`Generating a new opaque token for ${confirmRegen?.name ?? "this location"} will immediately deactivate the old printed poster.`}
        confirmLabel="Regenerate Token"
        destructive
        loading={Boolean(actionBusyId)}
        onConfirm={() => {
          if (confirmRegen) return handleGenerateOrRegen(confirmRegen);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onOpenChange={(o) => !o && setConfirmToggle(null)}
        title={confirmToggle?.active ? "Deactivate this QR code?" : "Activate this QR code?"}
        description={
          confirmToggle?.active
            ? "Scanning this poster will show a clear deactivated notice until re-enabled."
            : "This QR poster will resolve again and route reporters to the complaint form."
        }
        confirmLabel={confirmToggle?.active ? "Deactivate" : "Activate"}
        destructive={Boolean(confirmToggle?.active)}
        loading={Boolean(actionBusyId)}
        onConfirm={() => {
          if (confirmToggle) return handleToggleActive(confirmToggle);
        }}
      />
    </div>
  );
}
