"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck, Megaphone, Pin } from "lucide-react";
import { toast } from "sonner";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import type { NotificationItem } from "@/features/notifications/components/notification-bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  is_pinned: boolean;
  target_role: UserRole | null;
  expires_at: string | null;
  created_at: string;
}

interface NotificationsCenterClientProps {
  userRole: UserRole;
  notifications: NotificationItem[];
  announcements: AnnouncementRow[];
}

function getHref(item: NotificationItem, role: UserRole): string | null {
  if (item.complaint_id) {
    if (role === "admin") return `/admin/complaints/${item.complaint_id}`;
    if (role === "staff") return `/staff/tasks/${item.complaint_id}`;
    if (role === "faculty") return `/faculty/complaints/${item.complaint_id}`;
    return `/student/complaints/${item.complaint_id}`;
  }
  return item.link;
}

export function NotificationsCenterClient({
  userRole,
  notifications: initialNotifications,
  announcements,
}: NotificationsCenterClientProps) {
  const router = useRouter();
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());
  const [allRead, setAllRead] = React.useState(false);
  const [markingAll, setMarkingAll] = React.useState(false);

  const items = React.useMemo(
    () =>
      initialNotifications.map((n) =>
        allRead || readIds.has(n.id) ? { ...n, is_read: true } : n
      ),
    [allRead, initialNotifications, readIds]
  );

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markOne = async (id: string) => {
    setReadIds((prev) => new Set(prev).add(id));
    await markNotificationReadAction(id);
    router.refresh();
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      const res = await markAllNotificationsReadAction();
      if (res.ok) {
        setAllRead(true);
        toast.success("All notifications marked as read.");
        router.refresh();
      }
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-brand-blue" />
              Notifications
              {unreadCount > 0 ? (
                <Badge variant="danger">{unreadCount} unread</Badge>
              ) : null}
            </CardTitle>
            <CardDescription>
              Live alerts for ticket milestones, assignments, comments, and approvals
            </CardDescription>
          </div>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={markingAll}
              onClick={() => void markAll()}
            >
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications yet"
              description="Status changes, assignments, and comments on your complaints will appear here automatically."
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {items.map((item) => {
                const href = getHref(item, userRole);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-start justify-between gap-3 p-4 transition-colors",
                      !item.is_read && "bg-accent/35"
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.is_read ? (
                          <span className="h-2 w-2 rounded-full bg-brand-blue" />
                        ) : null}
                        {href ? (
                          <Link
                            href={href}
                            onClick={() => !item.is_read && void markOne(item.id)}
                            className="text-sm font-semibold text-foreground hover:text-brand-blue hover:underline"
                          >
                            {item.title}
                          </Link>
                        ) : (
                          <p className="text-sm font-semibold text-foreground">
                            {item.title}
                          </p>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {item.message}
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground/80">
                        {new Date(item.created_at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    {!item.is_read ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void markOne(item.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Read
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4 text-brand-blue" />
            Campus Announcements
          </CardTitle>
          <CardDescription>
            Official notices broadcast by Campus Administration
          </CardDescription>
        </CardHeader>
        <CardContent>
          {announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No active announcements"
              description="Scheduled maintenance and campus notices will be posted here."
            />
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-xl border border-border bg-secondary/35 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{ann.title}</h3>
                    {ann.is_pinned ? (
                      <Badge variant="info" className="shrink-0">
                        <Pin className="h-3 w-3" />
                        Pinned
                      </Badge>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                    {ann.body}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground/80">
                    <span>Posted {formatRelativeDate(ann.created_at)}</span>
                    {ann.target_role ? (
                      <span className="capitalize">For {ann.target_role}s</span>
                    ) : (
                      <span>Campus-wide</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
