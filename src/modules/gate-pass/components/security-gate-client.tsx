"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, LogIn, LogOut, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QRScanner } from "@/components/shared/qr-scanner";
import { getInitials } from "@/lib/utils";
import type { GateLogEntry } from "../types";
import { scanGatePassOrIdAction } from "../actions";

interface SecurityGateClientProps {
  logs: GateLogEntry[];
}

export function SecurityGateClient({ logs }: SecurityGateClientProps) {
  const router = useRouter();
  const [direction, setDirection] = React.useState<"exit" | "entry">("exit");
  const [manualQr, setManualQr] = React.useState("");
  const [scanning, setScanning] = React.useState(false);
  const [lastResult, setLastResult] = React.useState<{
    valid: boolean;
    reason?: string;
    student?: {
      fullName: string;
      rollOrEmployeeId: string | null;
      avatarUrl: string | null;
      hostelBlock: string | null;
    };
    direction?: "exit" | "entry";
  } | null>(null);

  async function handleScan(payload: string) {
    if (!payload.trim()) return;
    setScanning(true);
    try {
      const res = await scanGatePassOrIdAction({ qrPayload: payload, direction });
      if (!res.ok) {
        setLastResult({ valid: false, reason: res.error });
        toast.error(res.error);
        return;
      }
      setLastResult({
        valid: true,
        student: res.student,
        direction: res.direction,
      });
      toast.success(`Logged ${res.direction.toUpperCase()} for ${res.student.fullName}.`);
      setManualQr("");
      router.refresh();
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base">Gate QR Scanner (Gate Pass or Digital ID)</CardTitle>
            <CardDescription>
              Select Exit or Entry, then scan a student&apos;s signed Gate Pass QR or Digital Campus ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={direction === "exit" ? "brand" : "outline"}
                onClick={() => setDirection("exit")}
              >
                <LogOut className="h-4 w-4" />
                Log Campus Exit
              </Button>
              <Button
                type="button"
                size="sm"
                variant={direction === "entry" ? "brand" : "outline"}
                onClick={() => setDirection("entry")}
              >
                <LogIn className="h-4 w-4" />
                Log Campus Return / Entry
              </Button>
            </div>
            <QRScanner
              elementId="campusflow-security-gate-scanner"
              idleLabel={`Ready to scan for ${direction.toUpperCase()}`}
              onScan={(text) => {
                setManualQr(text);
                void handleScan(text);
              }}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleScan(manualQr);
              }}
              className="flex gap-2 border-t border-border pt-3"
            >
              <Input
                value={manualQr}
                onChange={(e) => setManualQr(e.target.value)}
                placeholder="Paste cfgp1.... or cfid1.... token"
                className="font-mono text-xs"
              />
              <Button type="submit" variant="brand" disabled={scanning || manualQr.length < 10}>
                {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & Log"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base">Gate Verification Result</CardTitle>
          </CardHeader>
          <CardContent>
            {!lastResult ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                Scan a Gate Pass or Digital Campus ID to see student identity and log movement.
              </p>
            ) : lastResult.valid && lastResult.student ? (
              <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid — {lastResult.direction?.toUpperCase()} Logged
                </Badge>
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12">
                    {lastResult.student.avatarUrl ? (
                      <AvatarImage src={lastResult.student.avatarUrl} alt={lastResult.student.fullName} />
                    ) : null}
                    <AvatarFallback>{getInitials(lastResult.student.fullName)}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold text-foreground">{lastResult.student.fullName}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {lastResult.student.rollOrEmployeeId ?? "—"} ·{" "}
                      {lastResult.student.hostelBlock ?? "Day Scholar"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Gate Pass Invalid</p>
                  <p className="text-xs">{lastResult.reason}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Gate Exit / Entry Logs</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No gate logs recorded yet.</p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {logs.map((g) => (
                <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-foreground">
                      {g.studentName}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {g.studentRollId ?? ""}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(g.loggedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} · {g.method} · by {g.scannedByName}
                    </p>
                  </div>
                  <Badge variant={g.direction === "exit" ? "warning" : "success"}>
                    {g.direction.toUpperCase()}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
