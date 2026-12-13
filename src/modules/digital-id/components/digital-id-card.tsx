"use client";

import * as React from "react";
import { Copy, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { refreshDigitalIdAction } from "@/modules/digital-id/actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QRDisplay } from "@/components/shared/qr-display";
import { getInitials } from "@/lib/utils";
import { ROLE_LABELS, type UserRole } from "@/types/domain";

interface DigitalIdCardProps {
  fullName: string;
  email: string;
  role: UserRole;
  departmentName: string | null;
  rollOrEmployeeId: string | null;
  hostelBlock: string | null;
  avatarUrl: string | null;
  initialToken: string;
  initialExpiresAt: string;
  initialQrDataUrl: string;
}

export function DigitalIdCard({
  fullName,
  email,
  role,
  departmentName,
  rollOrEmployeeId,
  hostelBlock,
  avatarUrl,
  initialToken,
  initialExpiresAt,
  initialQrDataUrl,
}: DigitalIdCardProps) {
  const [token, setToken] = React.useState(initialToken);
  const [expiresAt, setExpiresAt] = React.useState(initialExpiresAt);
  const [qrDataUrl, setQrDataUrl] = React.useState(initialQrDataUrl);
  const [refreshing, setRefreshing] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState<number | null>(null);

  React.useEffect(() => {
    const syncRemaining = () => {
      const rem = Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
    };
    syncRemaining();
    const interval = window.setInterval(syncRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await refreshDigitalIdAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setToken(res.token);
      setExpiresAt(res.expiresAt);
      setQrDataUrl(res.qrDataUrl);
      toast.success("Fresh signed Campus ID QR generated (valid 5 min).");
    } finally {
      setRefreshing(false);
    }
  };

  const mins = secondsLeft === null ? 5 : Math.floor(secondsLeft / 60);
  const secs = secondsLeft === null ? "00" : String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
      {/* Navy Institutional Header */}
      <div className="bg-brand-navy px-6 py-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-blue text-xs font-bold text-white">
              CF
            </div>
            <div>
              <p className="text-sm font-semibold leading-none">CampusFlow</p>
              <p className="mt-0.5 text-[11px] text-slate-300">Digital Campus ID</p>
            </div>
          </div>
          <Badge variant="info" className="border-blue-400/30 bg-blue-500/20 text-blue-100">
            <ShieldCheck className="h-3 w-3" />
            HMAC Verified
          </Badge>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <Avatar className="h-16 w-16 border-2 border-white/25">
            {avatarUrl ? <AvatarImage src={avatarUrl} alt={fullName} /> : null}
            <AvatarFallback className="bg-brand-blue text-base text-white">
              {getInitials(fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-tight">{fullName}</h2>
            <p className="mt-0.5 truncate text-xs text-slate-300">{email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
                {ROLE_LABELS[role]}
              </span>
              {rollOrEmployeeId ? (
                <span className="rounded-full bg-brand-blue/30 px-2.5 py-0.5 font-mono text-[11px]">
                  {rollOrEmployeeId}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Body + Signed Short-Lived QR */}
      <div className="space-y-5 p-6 text-center">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-secondary/40 p-3 text-left text-xs">
          <div>
            <p className="text-muted-foreground">Department</p>
            <p className="mt-0.5 font-medium text-foreground">
              {departmentName ?? "Campus Operations"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Hostel / Unit</p>
            <p className="mt-0.5 font-medium text-foreground">
              {hostelBlock ?? "Day Scholar / Staff"}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <QRDisplay
            dataUrl={qrDataUrl}
            label="Present to Security, Staff, or Event Scanner"
            sublabel={
              secondsLeft === null
                ? "Signed token active (5 min TTL)"
                : secondsLeft > 0
                  ? `Valid for ${mins}:${secs}`
                  : "Token expired — tap Refresh QR"
            }
            size="md"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="brand"
            size="sm"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
          >
            {refreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh Signed QR
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-campus-id-token={token}
            onClick={() => {
              void navigator.clipboard?.writeText(token);
              toast.success("Signed ID token copied for manual verification.");
            }}
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Token
          </Button>
        </div>
      </div>
    </div>
  );
}
