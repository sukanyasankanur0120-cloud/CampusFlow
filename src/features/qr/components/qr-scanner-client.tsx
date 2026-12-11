"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  CameraOff,
  Keyboard,
  Loader2,
  MapPin,
  QrCode,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { lookupLocationCodeAction } from "@/features/qr/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import type { UserRole } from "@/types/domain";

interface QrScannerClientProps {
  userRole: UserRole;
}

export function QrScannerClient({ userRole }: QrScannerClientProps) {
  const router = useRouter();
  const [cameraState, setCameraState] = React.useState<
    "idle" | "starting" | "active" | "denied" | "unavailable"
  >("idle");
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualCode, setManualCode] = React.useState("");
  const [manualLoading, setManualLoading] = React.useState(false);
  const [manualError, setManualError] = React.useState<string | null>(null);

  const scannerRef = React.useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );

  const routeToLocation = React.useCallback(
    (locationId: string, token: string, locationName: string) => {
      toast.success(`Location matched: ${locationName}`);
      if (userRole === "faculty") {
        router.push(`/faculty/report?location=${locationId}&qr=${encodeURIComponent(token)}`);
      } else if (userRole === "admin") {
        router.push(`/admin/complaints?location=${locationId}`);
      } else if (userRole === "staff") {
        router.push(`/staff/tasks?location=${locationId}`);
      } else {
        router.push(`/student/report?location=${locationId}&qr=${encodeURIComponent(token)}`);
      }
    },
    [router, userRole]
  );

  const handleDecodedText = React.useCallback(
    (decodedText: string) => {
      const trimmed = decodedText.trim();
      // Extract /r/<token> if full URL or relative path
      const match = trimmed.match(/\/r\/([A-Za-z0-9_-]+)/);
      if (match?.[1]) {
        router.push(`/r/${match[1]}`);
        return;
      }
      // Fallback: treat decoded value as token or location code
      void (async () => {
        const res = await lookupLocationCodeAction(trimmed);
        if (res.ok && res.data) {
          routeToLocation(
            res.data.location.id,
            res.data.token,
            res.data.location.name
          );
        } else {
          toast.error(res.error ?? "Scanned QR is not a valid CampusFlow tag.");
        }
      })();
    },
    [routeToLocation, router]
  );

  const stopCamera = React.useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors on unmount
      }
      scannerRef.current = null;
    }
    setCameraState("idle");
  }, []);

  React.useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState("unavailable");
      setCameraError(
        "No camera API is available in this browser or context (requires HTTPS or localhost). Use manual location code entry below."
      );
      return;
    }

    setCameraState("starting");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        setCameraState("unavailable");
        setCameraError("No camera device detected. Enter the room code manually below.");
        return;
      }

      const qr = new Html5Qrcode("campusflow-qr-reader");
      scannerRef.current = qr;
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void stopCamera();
          handleDecodedText(decodedText);
        },
        () => {
          // ignore per-frame decode misses
        }
      );
      setCameraState("active");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("denied")) {
        setCameraState("denied");
        setCameraError(
          "Camera permission was denied. Enable camera access in your browser settings or enter the location code manually below."
        );
      } else {
        setCameraState("unavailable");
        setCameraError(
          "Unable to start camera scanner on this device. Use manual location code entry below."
        );
      }
    }
  };

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);
    setManualError(null);
    try {
      const res = await lookupLocationCodeAction(manualCode);
      if (!res.ok || !res.data) {
        setManualError(res.error ?? "Location not found.");
        return;
      }
      routeToLocation(res.data.location.id, res.data.token, res.data.location.name);
    } finally {
      setManualLoading(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Camera Scanner Card */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Camera className="h-4 w-4 text-brand-blue" />
            Camera QR Scanner
          </CardTitle>
          <CardDescription>
            Point your phone or laptop camera at any CampusFlow location QR poster.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-border bg-secondary/40">
            <div
              id="campusflow-qr-reader"
              className="min-h-64 w-full"
            />
            {cameraState !== "active" ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                {cameraState === "denied" || cameraState === "unavailable" ? (
                  <CameraOff className="h-10 w-10 text-muted-foreground" />
                ) : (
                  <QrCode className="h-10 w-10 text-brand-blue" />
                )}
                <p className="mt-3 text-sm font-medium text-foreground">
                  {cameraState === "starting"
                    ? "Starting camera..."
                    : cameraState === "denied"
                      ? "Camera Permission Denied"
                      : cameraState === "unavailable"
                        ? "Camera Unavailable"
                        : "Ready to scan a CampusFlow QR tag"}
                </p>
                {cameraError ? (
                  <p className="mt-1.5 max-w-md text-xs text-muted-foreground">
                    {cameraError}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Camera feed runs locally in your browser and never uploads video.
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {cameraState === "active" ? (
              <Button type="button" variant="outline" onClick={() => void stopCamera()}>
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </Button>
            ) : (
              <Button
                type="button"
                variant="brand"
                disabled={cameraState === "starting"}
                onClick={() => void startCamera()}
              >
                {cameraState === "starting" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                Start Camera Scanner
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Manual Fallback Card */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Keyboard className="h-4 w-4 text-brand-blue" />
            Manual Location Code Entry
          </CardTitle>
          <CardDescription>
            No camera or damaged poster? Type the room code printed below the QR tag.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManualLookup} className="space-y-4">
            <FormErrorBanner message={manualError} />
            <FormField
              id="manual-location-code"
              label="Location Code or QR Token"
              required
              hint="Examples: AB1-F2-LAB01, AB1-F1-LH101, LIB-G-READ, HB1-F2-CORR"
            >
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="manual-location-code"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="e.g. AB1-F2-LAB01"
                  className="pl-9 font-mono uppercase"
                  disabled={manualLoading}
                  required
                />
              </div>
            </FormField>
            <Button
              type="submit"
              variant="brand"
              className="w-full"
              disabled={manualLoading || !manualCode.trim()}
            >
              {manualLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Find Location &amp; Continue
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
