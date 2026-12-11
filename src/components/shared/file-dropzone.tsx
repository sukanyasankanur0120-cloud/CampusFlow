"use client";

import * as React from "react";
import { FileImage, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatFileSize } from "@/lib/utils";

const DEFAULT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface FileDropzoneProps {
  files: File[];
  onChange: (files: File[]) => void;
  accept?: string[];
  maxFiles?: number;
  maxSizeBytes?: number;
  disabled?: boolean;
  label?: string;
  helperText?: string;
  className?: string;
}

export function FileDropzone({
  files,
  onChange,
  accept = DEFAULT_MIME_TYPES,
  maxFiles = 4,
  maxSizeBytes = 5 * 1024 * 1024,
  disabled = false,
  label = "Upload evidence photos",
  helperText = "JPEG, PNG, or WebP up to 5 MB each",
  className,
}: FileDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleFiles = React.useCallback(
    (incoming: FileList | null) => {
      if (!incoming || disabled) return;
      setError(null);

      const nextFiles = [...files];
      const rejected: string[] = [];

      for (const file of Array.from(incoming)) {
        if (!accept.includes(file.type)) {
          rejected.push(`${file.name} (unsupported type)`);
          continue;
        }
        if (file.size > maxSizeBytes) {
          rejected.push(`${file.name} (exceeds ${formatFileSize(maxSizeBytes)})`);
          continue;
        }
        if (nextFiles.length >= maxFiles) {
          rejected.push(`Maximum ${maxFiles} files allowed`);
          break;
        }
        nextFiles.push(file);
      }

      if (rejected.length > 0) {
        setError(rejected.join("; "));
      }
      onChange(nextFiles);
    },
    [accept, disabled, files, maxFiles, maxSizeBytes, onChange]
  );

  const removeFile = (index: number) => {
    const next = files.filter((_, i) => i !== index);
    onChange(next);
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
          isDragging
            ? "border-brand-blue bg-accent/60"
            : "border-border bg-card hover:border-brand-blue/50 hover:bg-secondary/40",
          disabled && "cursor-not-allowed opacity-60"
        )}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-brand-blue">
          <UploadCloud className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-foreground">{label}</p>
        <p className="mt-1 text-xs text-muted-foreground">{helperText}</p>
        <input
          ref={inputRef}
          type="file"
          multiple={maxFiles > 1}
          accept={accept.join(",")}
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="space-y-2">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${file.size}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileImage className="h-4 w-4 shrink-0 text-brand-blue" />
                <span className="truncate font-medium text-foreground">
                  {file.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatFileSize(file.size)}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${file.name}`}
                onClick={() => removeFile(idx)}
                className="h-7 w-7 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
