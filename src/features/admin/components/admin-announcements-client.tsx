"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Megaphone, Pin, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  toggleAnnouncementAction,
} from "@/features/admin/actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRelativeDate } from "@/lib/utils";
import type { Announcement, UserRole } from "@/types/domain";

interface AdminAnnouncementsClientProps {
  announcements: Announcement[];
  departments: Array<{ id: string; name: string }>;
}

export function AdminAnnouncementsClient({
  announcements,
  departments,
}: AdminAnnouncementsClientProps) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [targetRole, setTargetRole] = React.useState<string>("__all__");
  const [departmentId, setDepartmentId] = React.useState<string>("__all__");
  const [isPinned, setIsPinned] = React.useState(false);
  const [expiresAt, setExpiresAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<Announcement | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createAnnouncementAction({
        title,
        body,
        targetRole: targetRole === "__all__" ? null : (targetRole as UserRole),
        departmentId: departmentId === "__all__" ? null : departmentId,
        isPinned,
        expiresAt: expiresAt || null,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to publish announcement.");
        return;
      }
      setTitle("");
      setBody("");
      setIsPinned(false);
      setExpiresAt("");
      toast.success("Announcement published and targeted users notified.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (
    id: string,
    patch: { isPinned?: boolean; isActive?: boolean }
  ) => {
    setBusy(true);
    try {
      const res = await toggleAnnouncementAction({ id, ...patch });
      if (!res.ok) {
        toast.error(res.error ?? "Update failed.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await deleteAnnouncementAction(deleteTarget.id);
      if (!res.ok) {
        toast.error(res.error ?? "Delete failed.");
        return;
      }
      setDeleteTarget(null);
      toast.success("Announcement deleted.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="text-base">Publish Announcement</CardTitle>
          <CardDescription>
            Target campus-wide or specific roles/departments. Creates live notifications.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <FormField id="ann-title" label="Title" required>
              <Input
                id="ann-title"
                placeholder="e.g. Water Tank Cleaning — Hostel Block A"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </FormField>

            <FormField id="ann-body" label="Message Body" required>
              <Textarea
                id="ann-body"
                rows={4}
                placeholder="Include affected buildings, time window, and contact info..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="ann-role" label="Target Role">
                <Select value={targetRole} onValueChange={setTargetRole}>
                  <SelectTrigger id="ann-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Roles</SelectItem>
                    <SelectItem value="student">Students Only</SelectItem>
                    <SelectItem value="faculty">Faculty Only</SelectItem>
                    <SelectItem value="staff">Staff Only</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="ann-dept" label="Target Department">
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger id="ann-dept">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Departments</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <FormField id="ann-expires" label="Expiry Date (optional)">
                <Input
                  id="ann-expires"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </FormField>

              <label className="inline-flex h-10 items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-brand-blue"
                />
                Pin to top of feeds
              </label>
            </div>

            <Button type="submit" variant="brand" className="w-full" disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
              Publish Announcement
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-base">
            All Announcements ({announcements.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements published"
              description="Create your first campus notice on the left."
            />
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-xl border border-border bg-secondary/30 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-foreground">
                          {ann.title}
                        </h3>
                        {ann.is_pinned ? (
                          <Badge variant="info" className="text-[10px]">
                            <Pin className="h-2.5 w-2.5" />
                            Pinned
                          </Badge>
                        ) : null}
                        <Badge
                          variant={ann.is_active ? "success" : "secondary"}
                          className="text-[10px]"
                        >
                          {ann.is_active ? "Active" : "Inactive"}
                        </Badge>
                        {ann.target_role ? (
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {ann.target_role}s
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {ann.body}
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground/80">
                        Created {formatRelativeDate(ann.created_at)}
                        {ann.expires_at
                          ? ` · Expires ${formatRelativeDate(ann.expires_at)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void handleToggle(ann.id, { isPinned: !ann.is_pinned })
                      }
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {ann.is_pinned ? "Unpin" : "Pin"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void handleToggle(ann.id, { isActive: !ann.is_active })
                      }
                    >
                      <Power className="h-3.5 w-3.5" />
                      {ann.is_active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => setDeleteTarget(ann)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete announcement?"
        description={`Permanently remove "${deleteTarget?.title ?? ""}" from CampusFlow?`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={handleDelete}
      />
    </div>
  );
}
