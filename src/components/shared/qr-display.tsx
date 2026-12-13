import * as React from "react";
import { cn } from "@/lib/utils";

interface QRDisplayProps {
  dataUrl: string;
  label?: string;
  sublabel?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-28 w-28",
  md: "h-44 w-44",
  lg: "h-56 w-56",
};

export function QRDisplay({
  dataUrl,
  label,
  sublabel,
  size = "md",
  className,
}: QRDisplayProps) {
  return (
    <div
      className={cn(
        "inline-flex flex-col items-center rounded-xl border border-border bg-white p-4 text-slate-900 shadow-xs",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt={label ?? "CampusFlow QR code"}
        className={cn("object-contain", SIZE_CLASSES[size])}
      />
      {label ? (
        <p className="mt-2.5 text-center text-xs font-semibold text-slate-900">
          {label}
        </p>
      ) : null}
      {sublabel ? (
        <p className="mt-0.5 text-center font-mono text-[11px] text-slate-500">
          {sublabel}
        </p>
      ) : null}
    </div>
  );
}
