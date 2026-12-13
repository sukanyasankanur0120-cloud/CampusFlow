"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  StopCircle,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QRDisplay } from "@/components/shared/qr-display";
import { QRScanner } from "@/components/shared/qr-scanner";
import { EmptyState } from "@/components/shared/empty-state";
import type { UserRole } from "@/types/domain";
import type { AttendanceWorkspaceData } from "../queries";
import {
  closeClassSessionAction,
  createClassSessionAction,
  createCourseSectionAction,
  getRotatingSessionQrAction,
  importEnrollmentsCsvAction,
  manualOverrideAttendanceAction,
  markAttendanceViaQrAction,
} from "../actions";

function getOrCreateDeviceFingerprint(): string {
  if (typeof window === "undefined") return "server";
  const key = "campusflow_device_fp_v1";
  let fp = window.localStorage.getItem(key);
  if (!fp) {
    fp =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `cfdev_${crypto.randomUUID()}`
        : `cfdev_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    window.localStorage.setItem(key, fp);
  }
  return fp;
}

interface AttendanceWorkspaceProps {
  role: UserRole;
  data: AttendanceWorkspaceData;
}

export function AttendanceWorkspace({ role, data }: AttendanceWorkspaceProps) {
  const router = useRouter();
  const isFacultyOrAdmin = role === "faculty" || role === "admin";

  // Faculty: active session & rotating QR state
  const openSession = data.sessions.find((s) => s.status === "open") ?? null;
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [qrToken, setQrToken] = React.useState<string>("");
  const [secondsLeft, setSecondsLeft] = React.useState<number>(30);
  const [liveDelta, setLiveDelta] = React.useState<number>(0);
  const liveCount = (openSession?.presentCount ?? 0) + liveDelta;

  // Faculty forms
  const [courseCode, setCourseCode] = React.useState("");
  const [courseName, setCourseName] = React.useState("");
  const [sectionName, setSectionName] = React.useState("Sec A");
  const [minPct, setMinPct] = React.useState("75");
  const [creatingCourse, setCreatingCourse] = React.useState(false);

  const [selectedSectionId, setSelectedSectionId] = React.useState(
    data.sections[0]?.sectionId ?? ""
  );
  const [selectedLocationId, setSelectedLocationId] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("60");
  const [startingSession, setStartingSession] = React.useState(false);

  const [csvText, setCsvText] = React.useState("");
  const [importingCsv, setImportingCsv] = React.useState(false);

  // Override state
  const [overrideStudentId, setOverrideStudentId] = React.useState<string | null>(null);
  const [overrideStatus, setOverrideStatus] = React.useState<"present" | "absent" | "excused">(
    "present"
  );
  const [overrideReason, setOverrideReason] = React.useState("");
  const [savingOverride, setSavingOverride] = React.useState(false);

  // Student scan state
  const [manualToken, setManualToken] = React.useState("");
  const [markingQr, setMarkingQr] = React.useState(false);

  // Rotating 30s QR refresh for open faculty session
  const fetchFreshQr = React.useCallback(async (sessionId: string) => {
    const res = await getRotatingSessionQrAction(sessionId);
    if (res.ok) {
      setQrDataUrl(res.qrDataUrl);
      setQrToken(res.token);
      setSecondsLeft(res.secondsRemaining);
    }
  }, []);

  React.useEffect(() => {
    if (!isFacultyOrAdmin || !openSession) return;
    let cancelled = false;
    const sessionId = openSession.id;

    const loadQr = () => {
      void getRotatingSessionQrAction(sessionId).then((res) => {
        if (!cancelled && res.ok) {
          setQrDataUrl(res.qrDataUrl);
          setQrToken(res.token);
          setSecondsLeft(res.secondsRemaining);
        }
      });
    };

    const kickoff = window.setTimeout(loadQr, 0);
    const tick = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          loadQr();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(kickoff);
      window.clearInterval(tick);
    };
  }, [isFacultyOrAdmin, openSession]);

  // Supabase Realtime subscription for live attendance counter during open session
  React.useEffect(() => {
    if (!isFacultyOrAdmin || !openSession) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`attendance-live-${openSession.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_records",
          filter: `session_id=eq.${openSession.id}`,
        },
        () => {
          setLiveDelta((c) => c + 1);
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isFacultyOrAdmin, openSession, router]);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCourse(true);
    try {
      const res = await createCourseSectionAction({
        courseCode,
        courseName,
        sectionName,
        minAttendancePct: Number(minPct) || 75,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Course section created.");
      setCourseCode("");
      setCourseName("");
      router.refresh();
    } finally {
      setCreatingCourse(false);
    }
  }

  async function handleStartSession(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSectionId) {
      toast.error("Create or choose a course section first.");
      return;
    }
    setStartingSession(true);
    try {
      const res = await createClassSessionAction({
        sectionId: selectedSectionId,
        locationId: selectedLocationId || null,
        topic: topic.trim() || undefined,
        durationMinutes: Number(durationMinutes) || 60,
        requireSingleDevice: true,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Class session opened with rotating 30s QR!");
      setTopic("");
      router.refresh();
    } finally {
      setStartingSession(false);
    }
  }

  async function handleCloseSession(sessionId: string) {
    const res = await closeClassSessionAction(sessionId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Session closed.");
    setQrDataUrl(null);
    router.refresh();
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSectionId) {
      toast.error("Select a section first.");
      return;
    }
    setImportingCsv(true);
    try {
      const res = await importEnrollmentsCsvAction({
        sectionId: selectedSectionId,
        csvText,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Enrolled ${res.enrolled} student(s).${
          res.unmatched && res.unmatched.length > 0
            ? ` Unmatched: ${res.unmatched.slice(0, 3).join(", ")}`
            : ""
        }`
      );
      setCsvText("");
      router.refresh();
    } finally {
      setImportingCsv(false);
    }
  }

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!openSession && !data.sessions[0]) return;
    if (!overrideStudentId) return;
    setSavingOverride(true);
    try {
      const targetSessionId = (openSession ?? data.sessions[0])!.id;
      const res = await manualOverrideAttendanceAction({
        sessionId: targetSessionId,
        studentId: overrideStudentId,
        status: overrideStatus,
        reason: overrideReason,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Manual attendance override recorded and audit-logged.");
      setOverrideStudentId(null);
      setOverrideReason("");
      router.refresh();
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleStudentMarkQr(tokenValue: string) {
    const trimmed = tokenValue.trim();
    if (!trimmed) return;
    setMarkingQr(true);
    try {
      const fp = getOrCreateDeviceFingerprint();
      const res = await markAttendanceViaQrAction({
        token: trimmed,
        deviceFingerprint: fp,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Attendance recorded!");
      setManualToken("");
      router.refresh();
    } finally {
      setMarkingQr(false);
    }
  }

  if (data.migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Database Migration 0010 Required
          </CardTitle>
          <CardDescription>
            Paste <code>supabase/migrations/0010_qr_attendance.sql</code> (or{" "}
            <code>supabase/all_migrations.sql</code>) into the Supabase SQL Editor and run{" "}
            <code>npm run seed:modules</code> to activate live QR Attendance tables.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  // ============================================================================
  // STUDENT VIEW
  // ============================================================================
  if (!isFacultyOrAdmin) {
    const lowAttendanceCourses = data.studentSummaries.filter((s) => s.isBelowThreshold);

    return (
      <div className="space-y-6">
        {lowAttendanceCourses.length > 0 ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Low Attendance Warning</p>
              <p className="mt-0.5 text-xs">
                You are below the minimum threshold in:{" "}
                {lowAttendanceCourses
                  .map((c) => `${c.courseCode} (${c.percentage}% / min ${c.minAttendancePct}%)`)
                  .join(", ")}
                .
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="h-4 w-4 text-brand-blue" />
                Scan Class Attendance QR
              </CardTitle>
              <CardDescription>
                Scan your instructor&apos;s rotating 30-second QR code. Screenshots expire quickly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <QRScanner
                elementId="campusflow-attendance-scanner"
                idleLabel="Scan live lecture attendance QR"
                onScan={(text) => {
                  setManualToken(text);
                  void handleStudentMarkQr(text);
                }}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleStudentMarkQr(manualToken);
                }}
                className="flex gap-2 border-t border-border pt-4"
              >
                <Input
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Or paste cfatt1.... token"
                  aria-label="Attendance QR token"
                  className="font-mono text-xs"
                />
                <Button type="submit" variant="brand" disabled={markingQr || manualToken.length < 16}>
                  {markingQr ? <Loader2 className="h-4 w-4 animate-spin" /> : "Mark"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheck className="h-4 w-4 text-brand-blue" />
                My Course Attendance
              </CardTitle>
              <CardDescription>
                Live percentage per enrolled course section against institutional thresholds.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.studentSummaries.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No course enrollments yet"
                  description="Once faculty enroll you in a course section, your attendance % will appear here."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.studentSummaries.map((item) => (
                    <div
                      key={item.sectionId}
                      className="rounded-xl border border-border bg-card p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-mono text-muted-foreground">
                            {item.courseCode} · {item.sectionName}
                          </p>
                          <p className="text-sm font-semibold text-foreground">{item.courseName}</p>
                        </div>
                        <Badge variant={item.isBelowThreshold ? "danger" : "success"}>
                          <span className="tabular-nums">{item.percentage}%</span>
                        </Badge>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={
                            item.isBelowThreshold
                              ? "h-full bg-destructive transition-all"
                              : "h-full bg-emerald-500 transition-all"
                          }
                          style={{ width: `${Math.min(100, item.percentage)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {item.attendedSessions}/{item.totalSessions} sessions · Min{" "}
                        {item.minAttendancePct}% · {item.facultyName}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attendance Calendar & History</CardTitle>
            <CardDescription>Recent lectures where your attendance was recorded.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.studentHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground">No attendance records yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.studentHistory.slice(0, 20).map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {row.courseCode} — {row.courseName}{" "}
                        <span className="text-xs text-muted-foreground">({row.sectionName})</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.sessionDate}
                        {row.topic ? ` · ${row.topic}` : ""} · via{" "}
                        {row.markedVia === "qr" ? "QR Scan" : "Manual Override"}
                      </p>
                    </div>
                    <Badge
                      variant={
                        row.status === "present"
                          ? "success"
                          : row.status === "excused"
                            ? "info"
                            : "danger"
                      }
                    >
                      {row.status}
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

  // ============================================================================
  // FACULTY / ADMIN VIEW
  // ============================================================================
  return (
    <div className="space-y-6">
      {/* Active Rotating QR Session Panel */}
      {openSession ? (
        <Card className="border-brand-blue/40 bg-card shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="success">Live Session Open</Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  {openSession.courseCode} · {openSession.sectionName}
                </span>
              </div>
              <CardTitle className="mt-1 text-lg">
                {openSession.courseName} {openSession.topic ? `— ${openSession.topic}` : ""}
              </CardTitle>
              <CardDescription>
                QR rotates automatically every 30 seconds. Server accepts current + previous window only.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="rounded-lg border border-border bg-secondary/50 px-3 py-1.5 text-right">
                <p className="text-[11px] text-muted-foreground">Live Present</p>
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {liveCount} / {openSession.enrolledCount}
                </p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void handleCloseSession(openSession.id)}
              >
                <StopCircle className="h-4 w-4" />
                Close Session
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4 py-4">
            {qrDataUrl ? (
              <QRDisplay
                dataUrl={qrDataUrl}
                label={`Scan for ${openSession.courseCode} (${openSession.sectionName})`}
                sublabel={`Rotates in ${secondsLeft}s · Single-device check ${openSession.requireSingleDevice ? "ON" : "OFF"}`}
                size="lg"
              />
            ) : (
              <div className="flex h-64 w-64 items-center justify-center rounded-xl border border-dashed border-border">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchFreshQr(openSession.id)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate Now
              </Button>
              {qrToken ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-attendance-token={qrToken}
                  onClick={() => {
                    void navigator.clipboard?.writeText(qrToken);
                    toast.success("Current 30s attendance token copied.");
                  }}
                >
                  Copy Current Token
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Start Class Session */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4 text-brand-blue" />
              Start Rotating QR Session
            </CardTitle>
            <CardDescription>
              Open a live lecture window to display a 30-second HMAC-signed QR code.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleStartSession} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="att-section">Course Section</Label>
                <select
                  id="att-section"
                  value={selectedSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select section…</option>
                  {data.sections.map((s) => (
                    <option key={s.sectionId} value={s.sectionId}>
                      {s.courseCode} — {s.courseName} ({s.sectionName}, {s.enrolledCount} enrolled)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="att-loc">Classroom / Lab (optional)</Label>
                  <select
                    id="att-loc"
                    value={selectedLocationId}
                    onChange={(e) => setSelectedLocationId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">Not specified</option>
                    {data.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.building} · {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="att-dur">Duration (minutes)</Label>
                  <Input
                    id="att-dur"
                    type="number"
                    min={10}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="att-topic">Lecture Topic (optional)</Label>
                <Input
                  id="att-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Unit 3: Indexing & Query Plans"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="brand" disabled={startingSession}>
                  {startingSession ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Start QR Session
                </Button>
                <Button type="button" variant="outline" asChild>
                  <a
                    href={
                      selectedSectionId
                        ? `/api/attendance/export?sectionId=${selectedSectionId}`
                        : "/api/attendance/export"
                    }
                  >
                    <Download className="h-4 w-4" />
                    Export CSV Report
                  </a>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Create Course Section + CSV Enrollment */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-brand-blue" />
              Manage Courses & CSV Enrollments
            </CardTitle>
            <CardDescription>
              Create a course section or bulk-enroll students by email or roll ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateCourse} className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Course code (e.g. CS301)"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                required
              />
              <Input
                placeholder="Course name"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                required
              />
              <Input
                placeholder="Section (e.g. Sec A)"
                value={sectionName}
                onChange={(e) => setSectionName(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={minPct}
                  onChange={(e) => setMinPct(e.target.value)}
                  placeholder="Min %"
                />
                <Button type="submit" size="sm" disabled={creatingCourse}>
                  {creatingCourse ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                </Button>
              </div>
            </form>

            <form onSubmit={handleImportCsv} className="space-y-2 border-t border-border pt-3">
              <Label htmlFor="att-csv">Bulk Enroll Students (CSV: one email or roll ID per line)</Label>
              <Textarea
                id="att-csv"
                rows={3}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={"student1@campusflow.edu\n23CSE014"}
                className="font-mono text-xs"
              />
              <Button type="submit" variant="outline" size="sm" disabled={importingCsv || !csvText.trim()}>
                {importingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Import Enrollments
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Live Session Roster + Manual Override */}
      {data.activeSessionRoster.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Session Roster & Audited Manual Override
            </CardTitle>
            <CardDescription>
              Every manual override requires an audit reason and notifies the student.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="divide-y divide-border">
              {data.activeSessionRoster.map((st) => (
                <div
                  key={st.studentId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {st.fullName}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {st.rollOrEmployeeId ?? st.email}
                      </span>
                    </p>
                    {st.overrideReason ? (
                      <p className="text-xs text-muted-foreground">Override: {st.overrideReason}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        st.status === "present"
                          ? "success"
                          : st.status === "excused"
                            ? "info"
                            : st.status === "absent"
                              ? "danger"
                              : "secondary"
                      }
                    >
                      {st.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOverrideStudentId(st.studentId);
                        setOverrideStatus("present");
                        setOverrideReason("");
                      }}
                    >
                      Override
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {overrideStudentId ? (
              <form
                onSubmit={handleSaveOverride}
                className="space-y-3 rounded-xl border border-border bg-secondary/40 p-4"
              >
                <p className="text-sm font-semibold">Manual Attendance Override (Audit Logged)</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={overrideStatus}
                    onChange={(e) =>
                      setOverrideStatus(e.target.value as "present" | "absent" | "excused")
                    }
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="present">Present</option>
                    <option value="excused">Excused</option>
                    <option value="absent">Absent</option>
                  </select>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Mandatory audit reason (e.g. Phone battery died, verified in class)"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="brand" disabled={savingOverride}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Save Override
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setOverrideStudentId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
