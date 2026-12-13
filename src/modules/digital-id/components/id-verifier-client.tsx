"use client";

import * as React from "react";
import { CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { QRScanner } from "@/components/shared/qr-scanner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getInitials } from "@/lib/utils";
import { ROLE_LABELS } from "@/types/domain";
import type { VerifiedCampusIdentity } from "@/modules/digital-id/types";

export function IdVerifierClient() {
  const [manualToken, setManualToken] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [result, setResult] = React.useState<VerifiedCampusIdentity | null>(null);

  const verifyToken = async (tokenValue: string) => {
    if (!tokenValue.trim()) return;
    setVerifying(true);
    try {
      const resp = await fetch("/api/id/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenValue.trim() }),
      });
      const json = (await resp.json()) as VerifiedCampusIdentity;
      setResult(json);
    } catch {
      setResult({ valid: false, reason: "Network error while verifying ID." });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-brand-blue" />
            Scan Digital Campus ID
          </CardTitle>
          <CardDescription>
            Verify student, faculty, or staff HMAC-signed QR tokens at gates, labs, or events.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <QRScanner
            elementId="campusflow-id-verifier-scanner"
            idleLabel="Scan a CampusFlow Digital ID QR"
            onScan={(text) => {
              setManualToken(text);
              void verifyToken(text);
            }}
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyToken(manualToken);
            }}
            className="flex gap-2 border-t border-border pt-4"
          >
            <Input
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Or paste cfid1.... signed ID token"
              aria-label="Campus ID token"
              className="font-mono text-xs"
            />
            <Button
              type="submit"
              variant="brand"
              disabled={verifying || manualToken.trim().length < 10}
            >
              {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="text-base">Verification Result</CardTitle>
          <CardDescription>
            Checks cryptographic HMAC signature, expiry, and live active status in Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!result ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              Scan a QR code or paste a signed ID token to verify campus identity.
            </div>
          ) : result.valid && result.user ? (
            <div className="space-y-4 rounded-xl border border-emerald-300 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
              <div className="flex items-center justify-between">
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid Active Campus Member
                </Badge>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {result.user.rollOrEmployeeId ?? "—"}
                </span>
              </div>
              <div className="flex items-center gap-3.5">
                <Avatar className="h-14 w-14">
                  {result.user.avatarUrl ? (
                    <AvatarImage src={result.user.avatarUrl} alt={result.user.fullName} />
                  ) : null}
                  <AvatarFallback>{getInitials(result.user.fullName)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-base font-semibold text-foreground">
                    {result.user.fullName}
                  </p>
                  <p className="text-xs text-muted-foreground">{result.user.email}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge variant="info">{ROLE_LABELS[result.user.role]}</Badge>
                    {result.user.departmentName ? (
                      <Badge variant="outline">{result.user.departmentName}</Badge>
                    ) : null}
                    {result.user.hostelBlock ? (
                      <Badge variant="secondary">{result.user.hostelBlock}</Badge>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Verification Failed</p>
                <p className="mt-0.5 text-xs">{result.reason ?? "Invalid Campus ID."}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
