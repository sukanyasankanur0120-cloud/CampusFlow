"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  Search,
  Send,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import {
  submitComplaintAction,
  toggleComplaintSupportAction,
} from "@/features/complaints/actions";
import {
  aiSuggestTriageAction,
  findSimilarComplaintsAction,
} from "@/features/ai/actions";
import type { AiTriageSuggestion } from "@/lib/ai/schemas";
import { CATEGORY_LABELS, PRIORITY_LABELS } from "@/lib/workflow/state-machine";
import { compressImageFile } from "@/lib/image-compression";
import type {
  ReferenceCategory,
  ReferenceLocation,
} from "@/server/complaints/queries";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import type { ComplaintCategory, ComplaintPriority } from "@/types/domain";
import { cn } from "@/lib/utils";

const DRAFT_STORAGE_KEY = "campusflow_complaint_draft_v1";

interface ComplaintReportFormProps {
  roleBasePath: "/student" | "/faculty";
  locations: ReferenceLocation[];
  categories: ReferenceCategory[];
  prefilledLocationId?: string;
  qrToken?: string;
}

interface DraftData {
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  locationId: string;
  savedAt: string;
}

export function ComplaintReportForm({
  roleBasePath,
  locations,
  categories,
  prefilledLocationId,
  qrToken,
}: ComplaintReportFormProps) {
  const router = useRouter();
  const hasQrPrefill = Boolean(
    prefilledLocationId && locations.some((l) => l.id === prefilledLocationId)
  );

  const [locationLocked, setLocationLocked] = React.useState(hasQrPrefill);
  const [locationId, setLocationId] = React.useState(
    hasQrPrefill ? prefilledLocationId! : ""
  );
  const [locationQuery, setLocationQuery] = React.useState("");
  const [category, setCategory] = React.useState<ComplaintCategory>(
    categories[0]?.slug ?? "electrical"
  );
  const [priority, setPriority] = React.useState<ComplaintPriority>("medium");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [isAnonymous, setIsAnonymous] = React.useState(false);
  const [supportedIds, setSupportedIds] = React.useState<Set<string>>(new Set());
  const [files, setFiles] = React.useState<File[]>([]);
  const [previews, setPreviews] = React.useState<string[]>([]);
  const previewsRef = React.useRef<string[]>([]);

  const [draftRestored, setDraftRestored] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [compressing, setCompressing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  // AI triage suggestion + similar duplicate check state
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiSuggestion, setAiSuggestion] = React.useState<{
    data: AiTriageSuggestion;
    aiGenerated: boolean;
  } | null>(null);
  const [similarMatches, setSimilarMatches] = React.useState<
    Array<{
      id: string;
      ticket_id: string;
      title: string;
      likelihood: string;
      reason: string;
    }>
  >([]);
  const [checkingDupes, setCheckingDupes] = React.useState(false);

  // Restore saved draft from localStorage on mount (respecting QR prefilled location)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<DraftData>;
        let restoredAny = false;
        if (parsed.title) {
          setTitle(parsed.title);
          restoredAny = true;
        }
        if (parsed.description) {
          setDescription(parsed.description);
          restoredAny = true;
        }
        if (parsed.category) setCategory(parsed.category);
        if (parsed.priority) setPriority(parsed.priority);
        if (!hasQrPrefill && parsed.locationId) {
          setLocationId(parsed.locationId);
        }
        if (restoredAny) setDraftRestored(true);
      } catch {
        // ignore invalid localStorage data
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hasQrPrefill]);

  // Autosave draft to localStorage
  React.useEffect(() => {
    if (!title && !description && !locationId) return;
    const handle = window.setTimeout(() => {
      try {
        const draft: DraftData = {
          title,
          description,
          category,
          priority,
          locationId,
          savedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // ignore storage quota errors
      }
    }, 450);
    return () => window.clearTimeout(handle);
  }, [title, description, category, priority, locationId]);

  // Revoke any object URLs on unmount
  React.useEffect(() => {
    return () => {
      previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const selectedLocation = React.useMemo(
    () => locations.find((l) => l.id === locationId) ?? null,
    [locationId, locations]
  );

  const selectedCategory = React.useMemo(
    () => categories.find((c) => c.slug === category) ?? null,
    [categories, category]
  );

  const filteredLocations = React.useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return locations.slice(0, 12);
    return locations
      .filter((l) =>
        `${l.name} ${l.building} ${l.floor} ${l.room} ${l.code}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 15);
  }, [locationQuery, locations]);

  const handleFilesChange = async (incoming: File[]) => {
    setCompressing(true);
    try {
      const compressed = await Promise.all(
        incoming.map((f) => compressImageFile(f))
      );
      previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
      const nextUrls = compressed.map((f) => URL.createObjectURL(f));
      previewsRef.current = nextUrls;
      setFiles(compressed);
      setPreviews(nextUrls);
    } finally {
      setCompressing(false);
    }
  };

  const clearDraft = () => {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    setTitle("");
    setDescription("");
    if (!hasQrPrefill) setLocationId("");
    previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    previewsRef.current = [];
    setFiles([]);
    setPreviews([]);
    setDraftRestored(false);
    toast.info("Draft cleared.");
  };

  const handleAiSuggest = async () => {
    if (title.trim().length < 4) {
      toast.info("Type a short issue title first so AI can suggest a category and priority.");
      return;
    }
    setAiLoading(true);
    try {
      const res = await aiSuggestTriageAction({
        title,
        description,
        locationName: selectedLocation?.name,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAiSuggestion({ data: res.suggestion, aiGenerated: res.aiGenerated });
      if (res.rateLimited) {
        toast.info("AI rate limit reached; showing rule-based suggestion.");
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleCheckSimilar = async () => {
    if (!locationId || title.trim().length < 4) return;
    setCheckingDupes(true);
    try {
      const res = await findSimilarComplaintsAction({
        locationId,
        title,
        description,
      });
      if (res.ok) {
        setSimilarMatches(res.matches);
        if (res.matches.length === 0) {
          toast.success("No duplicate open complaints found at this location.");
        }
      }
    } finally {
      setCheckingDupes(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const fd = new FormData();
      fd.set("title", title);
      fd.set("description", description);
      fd.set("category", category);
      fd.set("priority", priority);
      fd.set("locationId", locationId);
      fd.set("isAnonymous", isAnonymous ? "true" : "false");
      if (aiSuggestion) {
        fd.set("aiSuggestedCategory", aiSuggestion.data.category);
        fd.set("aiSuggestedPriority", aiSuggestion.data.priority);
      }
      for (const file of files) {
        fd.append("photos", file);
      }

      const res = await submitComplaintAction(fd);
      if (!res.ok || !res.data) {
        setError(res.error ?? "Failed to submit complaint.");
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }

      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      toast.success(`Complaint ${res.data.ticketId} submitted!`, {
        description: "Your ticket has been routed and queued for review.",
      });
      router.push(`${roleBasePath}/complaints/${res.data.id}`);
      router.refresh();
    } catch {
      setError("Network error while submitting complaint. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {draftRestored ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
          <span>Restored your unsaved draft from this browser.</span>
          <button
            type="button"
            onClick={clearDraft}
            className="inline-flex items-center gap-1 font-medium underline cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Discard draft
          </button>
        </div>
      ) : null}

      <FormErrorBanner message={error} />

      {/* Section 1: Location */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">1. Campus Location</CardTitle>
              <CardDescription>
                Search by building, room, or code — or use a scanned location QR tag.
              </CardDescription>
            </div>
            {hasQrPrefill && qrToken ? (
              <Badge variant="info">
                <QrCode className="h-3 w-3" />
                Pre-filled via QR
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {selectedLocation && locationLocked ? (
            <div className="flex flex-col gap-3 rounded-xl border border-brand-blue/40 bg-accent/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue text-white">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {selectedLocation.name}
                    </p>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {selectedLocation.code}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selectedLocation.building} &middot; {selectedLocation.floor} &middot;{" "}
                    {selectedLocation.room}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLocationLocked(false)}
              >
                <Unlock className="h-3.5 w-3.5" />
                Change Location
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="Search building, lab, room, or code (e.g. Lab, Hostel, LH-101)..."
                  aria-label="Search campus locations"
                  className="pl-9"
                />
              </div>
              <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredLocations.map((loc) => {
                  const selected = loc.id === locationId;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        setLocationId(loc.id);
                        if (hasQrPrefill) setLocationLocked(true);
                      }}
                      className={cn(
                        "flex items-start justify-between gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer",
                        selected
                          ? "border-brand-blue bg-accent/60"
                          : "border-border bg-card hover:bg-secondary/50"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {loc.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {loc.building} &middot; {loc.floor} &middot; {loc.room}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {loc.code}
                        </p>
                      </div>
                      {selected ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {selectedLocation ? (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Selected:{" "}
                    <strong className="text-foreground">
                      {selectedLocation.name} ({selectedLocation.code})
                    </strong>
                  </span>
                  {hasQrPrefill ? (
                    <button
                      type="button"
                      onClick={() => setLocationLocked(true)}
                      className="inline-flex items-center gap-1 text-brand-blue hover:underline cursor-pointer"
                    >
                      <Lock className="h-3 w-3" /> Lock
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
          {fieldErrors.locationId ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {fieldErrors.locationId}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* Section 2: Issue Details */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">2. Issue Details</CardTitle>
          <CardDescription>
            Provide a clear summary so maintenance teams can bring the right tools on the
            first visit.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="report-category"
              label="Category"
              required
              hint={
                selectedCategory?.default_department_name
                  ? `Auto-routes to ${selectedCategory.default_department_name} (default SLA ${selectedCategory.default_sla_hours}h)`
                  : undefined
              }
              error={fieldErrors.category}
            >
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as ComplaintCategory)}
              >
                <SelectTrigger id="report-category">
                  <SelectValue placeholder="Choose category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.slug} value={c.slug}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              id="report-priority"
              label="Suggested Priority"
              required
              hint="Critical is reserved for electrical hazards, outages, or safety risks."
              error={fieldErrors.priority}
            >
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as ComplaintPriority)}
              >
                <SelectTrigger id="report-priority">
                  <SelectValue placeholder="Choose priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low — Minor inconvenience</SelectItem>
                  <SelectItem value="medium">Medium — Standard repair</SelectItem>
                  <SelectItem value="high">High — Disrupts classes or labs</SelectItem>
                  <SelectItem value="critical">
                    Critical — Safety hazard or major outage
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField
            id="report-title"
            label="Issue Title"
            required
            error={fieldErrors.title}
          >
            <Input
              id="report-title"
              name="title"
              placeholder="e.g. Overhead projector HDMI port not outputting video"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              maxLength={200}
              required
            />
          </FormField>

          <FormField
            id="report-description"
            label="Detailed Description"
            required
            hint={`${description.length}/5000 characters`}
            error={fieldErrors.description}
          >
            <Textarea
              id="report-description"
              name="description"
              rows={5}
              placeholder="Describe what happened, exact bench/seat or fixture affected, and when you first noticed it..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              maxLength={5000}
              required
            />
          </FormField>

          {/* Optional Human-Reviewed AI Triage & Duplicate Detection */}
          <div className="space-y-3 rounded-xl border border-border bg-secondary/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-brand-blue" />
                <span>Optional AI Assistance (human-reviewed)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={aiLoading || title.trim().length < 4}
                  onClick={() => void handleAiSuggest()}
                >
                  {aiLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Suggest Category &amp; Priority
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={checkingDupes || !locationId || title.trim().length < 4}
                  onClick={() => void handleCheckSimilar()}
                >
                  {checkingDupes ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Check Similar Tickets
                </Button>
              </div>
            </div>

            {aiSuggestion ? (
              <div className="flex flex-col gap-2.5 rounded-lg border border-brand-blue/30 bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={aiSuggestion.aiGenerated ? "info" : "secondary"}>
                      {aiSuggestion.aiGenerated
                        ? "AI-Generated Suggestion"
                        : "Rule-Based Suggestion"}
                    </Badge>
                    <span className="font-semibold text-foreground">
                      {CATEGORY_LABELS[aiSuggestion.data.category]} &middot;{" "}
                      {PRIORITY_LABELS[aiSuggestion.data.priority]}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{aiSuggestion.data.rationale}</p>
                </div>
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  onClick={() => {
                    setCategory(aiSuggestion.data.category);
                    setPriority(aiSuggestion.data.priority);
                    toast.success("Applied AI suggestion. You can still edit before submitting.");
                  }}
                >
                  Apply Suggestion
                </Button>
              </div>
            ) : null}

            {similarMatches.length > 0 ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/50">
                <p className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Possible similar open ticket(s) at this location — upvote with &quot;Me too&quot; instead of filing a duplicate:
                </p>
                <ul className="mt-2 space-y-2 text-amber-900/90 dark:text-amber-200/90">
                  {similarMatches.map((m) => {
                    const isSupported = supportedIds.has(m.id);
                    return (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200/70 bg-white/60 px-2.5 py-2 dark:border-amber-900/60 dark:bg-slate-900/40"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono font-semibold">{m.ticket_id}</span> —{" "}
                          {m.title} ({m.likelihood}: {m.reason})
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={isSupported ? "brand" : "outline"}
                          onClick={async () => {
                            const res = await toggleComplaintSupportAction(m.id);
                            if (!res.ok) {
                              toast.error(res.error ?? "Could not record support.");
                              return;
                            }
                            setSupportedIds((prev) => {
                              const next = new Set(prev);
                              if (res.data?.supported) next.add(m.id);
                              else next.delete(m.id);
                              return next;
                            });
                            toast.success(
                              res.data?.supported
                                ? `Added your "Me too" support to ${m.ticket_id} (${res.data.supportCount} total).`
                                : `Removed support from ${m.ticket_id}.`
                            );
                          }}
                        >
                          {isSupported ? "Supported ✓" : "Me too 👍"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {/* Anonymous Reporting Toggle */}
            <div className="rounded-lg border border-border bg-card p-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-brand-blue"
                />
                <div className="space-y-0.5 text-xs">
                  <span className="font-semibold text-foreground">
                    Submit Anonymously (Hide my identity from staff &amp; standard admin views)
                  </span>
                  <p className="text-muted-foreground">
                    Your name, email, and roll number are masked at the database view layer. Only
                    an administrator using an explicit, audit-logged &quot;Reveal Reporter&quot;
                    action with a mandatory reason can inspect it for safety investigations.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 3: Evidence Photos */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">3. Photo Evidence (Optional)</CardTitle>
          <CardDescription>
            Attach up to 4 photos. Large mobile photos are compressed automatically before
            uploading to encrypted Supabase Storage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileDropzone
            files={files}
            onChange={(next) => void handleFilesChange(next)}
            maxFiles={4}
            disabled={submitting || compressing}
            label={
              compressing
                ? "Optimizing image size..."
                : "Tap or drag up to 4 evidence photos"
            }
          />

          {previews.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {previews.map((url, index) => (
                <div
                  key={url}
                  className="overflow-hidden rounded-lg border border-border bg-secondary/40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Evidence preview ${index + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          Draft autosaves locally in your browser until submitted.
        </p>
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => router.back()}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="brand"
            disabled={submitting || compressing || !locationId}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting ticket...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Submit Complaint
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
