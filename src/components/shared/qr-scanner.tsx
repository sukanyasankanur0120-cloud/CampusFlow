"use client";

import * as React from "react";
import { Camera, CameraOff, Loader2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QRScannerProps {
  onScan: (decodedText: string) => void;
  elementId?: string;
  idleLabel?: string;
}

export function QRScanner({
  onScan,
  elementId = "campusflow-reusable-qr-scanner",
  idleLabel = "Ready to scan QR code",
}: QRScannerProps) {
  const [state, setState] = React.useState<
    "idle" | "starting" | "active" | "denied" | "unavailable"
  >("idle");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const scannerRef = React.useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null
  );

  const stop = React.useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    setState("idle");
  }, []);

  React.useEffect(() => {
    return () => {
      void stop();
    };
  }, [stop]);

  const start = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setState("unavailable");
      setErrorMsg("Camera API unavailable in this browser context. Use manual input instead.");
      return;
    }

    setState("starting");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        setState("unavailable");
        setErrorMsg("No camera detected. Use manual token/code input instead.");
        return;
      }

      const instance = new Html5Qrcode(elementId);
      scannerRef.current = instance;
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decoded) => {
          void stop();
          onScan(decoded);
        },
        () => {
          // ignore scan misses
        }
      );
      setState("active");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("denied")) {
        setState("denied");
        setErrorMsg("Camera permission denied. Allow camera access or use manual entry.");
      } else {
        setState("unavailable");
        setErrorMsg("Unable to start camera on this device. Use manual entry instead.");
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-border bg-secondary/40">
        <div id={elementId} className="min-h-56 w-full" />
        {state !== "active" ? (
          <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
            {state === "denied" || state === "unavailable" ? (
              <CameraOff className="h-9 w-9 text-muted-foreground" />
            ) : (
              <QrCode className="h-9 w-9 text-brand-blue" />
            )}
            <p className="mt-2.5 text-sm font-medium text-foreground">
              {state === "starting"
                ? "Starting camera..."
                : state === "denied"
                  ? "Camera Permission Denied"
                  : state === "unavailable"
                    ? "Camera Unavailable"
                    : idleLabel}
            </p>
            {errorMsg ? (
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">{errorMsg}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {state === "active" ? (
        <Button type="button" variant="outline" size="sm" onClick={() => void stop()}>
          <CameraOff className="h-4 w-4" />
          Stop Camera
        </Button>
      ) : (
        <Button
          type="button"
          variant="brand"
          size="sm"
          disabled={state === "starting"}
          onClick={() => void start()}
        >
          {state === "starting" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          Start Camera Scanner
        </Button>
      )}
    </div>
  );
}
