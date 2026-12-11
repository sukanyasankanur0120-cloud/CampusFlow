"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  complaint_id: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

interface NotificationBellProps {
  userId: string;
  userRole: UserRole;
  initialUnreadCount: number;
  initialItems: NotificationItem[];
}

function resolveNotificationHref(
  item: Pick<NotificationItem, "complaint_id" | "link">,
  role: UserRole
): string {
  if (item.complaint_id) {
    if (role === "admin") return `/admin/complaints/${item.complaint_id}`;
    if (role === "staff") return `/staff/tasks/${item.complaint_id}`;
    if (role === "faculty") return `/faculty/complaints/${item.complaint_id}`;
    return `/student/complaints/${item.complaint_id}`;
  }
  return item.link ?? "/notifications";
}

export function NotificationBell({
  userId,
  userRole,
  initialUnreadCount,
  initialItems,
}: NotificationBellProps) {
  const router = useRouter();
  const [liveItems, setLiveItems] = React.useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());
  const [markedAll, setMarkedAll] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const items = React.useMemo(() => {
    const merged = new Map<string, NotificationItem>();
    for (const row of liveItems) merged.set(row.id, row);
    for (const row of initialItems) {
      if (!merged.has(row.id)) merged.set(row.id, row);
    }
    return Array.from(merged.values())
      .map((n) => (markedAll || readIds.has(n.id) ? { ...n, is_read: true } : n))
      .slice(0, 12);
  }, [initialItems, liveItems, markedAll, readIds]);

  const unreadCount = React.useMemo(() => {
    if (markedAll) {
      return liveItems.filter((n) => !n.is_read && !readIds.has(n.id)).length;
    }
    const newlyAddedUnread = liveItems.filter(
      (n) =>
        !n.is_read &&
        !readIds.has(n.id) &&
        !initialItems.some((init) => init.id === n.id)
    ).length;
    const locallyReadFromInitial = initialItems.filter(
      (n) => !n.is_read && readIds.has(n.id)
    ).length;
    return Math.max(0, initialUnreadCount + newlyAddedUnread - locallyReadFromInitial);
  }, [initialItems, initialUnreadCount, liveItems, markedAll, readIds]);

  // Supabase Realtime subscription respecting RLS, cleaned up on unmount
  React.useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`campusflow-live-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as NotificationItem;
          setLiveItems((prev) => [row, ...prev.filter((i) => i.id !== row.id)].slice(0, 12));
          toast.info(row.title, {
            description: row.message,
          });
          router.refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "complaints",
        },
        () => {
          router.refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "assignments",
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router, userId]);

  const handleMarkOne = async (id: string) => {
    setReadIds((prev) => new Set(prev).add(id));
    await markNotificationReadAction(id);
    router.refresh();
  };

  const handleMarkAll = async () => {
    setBusy(true);
    try {
      const res = await markAllNotificationsReadAction();
      if (res.ok) {
        setMarkedAll(true);
        setLiveItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
        toast.success("All notifications marked as read.");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Notifications (${unreadCount} unread)`}
          className="relative h-9 w-9"
        >
          <Bell className="h-4 w-4 text-muted-foreground" />
          {unreadCount > 0 ? (
            <span
              data-testid="unread-notification-badge"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold tabular-nums text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <DropdownMenuLabel className="p-0 text-sm font-semibold text-foreground">
            Notifications
          </DropdownMenuLabel>
          {unreadCount > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleMarkAll()}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline cursor-pointer disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          ) : null}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-80 overflow-y-auto divide-y divide-border">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              You&apos;re all caught up. No notifications yet.
            </div>
          ) : (
            items.slice(0, 8).map((item) => {
              const href = resolveNotificationHref(item, userRole);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex items-start justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-secondary/50",
                    !item.is_read && "bg-accent/35"
                  )}
                >
                  <Link
                    href={href}
                    onClick={() => {
                      if (!item.is_read) void handleMarkOne(item.id);
                    }}
                    className="min-w-0 flex-1 space-y-0.5"
                  >
                    <p className="truncate text-xs font-semibold text-foreground">
                      {item.title}
                    </p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {item.message}
                    </p>
                    <p className="text-[11px] text-muted-foreground/80">
                      {formatRelativeDate(item.created_at)}
                    </p>
                  </Link>
                  {!item.is_read ? (
                    <button
                      type="button"
                      aria-label="Mark as read"
                      onClick={() => void handleMarkOne(item.id)}
                      className="mt-0.5 rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="p-2">
          <Button asChild variant="ghost" size="sm" className="w-full text-xs">
            <Link href="/notifications">View all notifications &amp; announcements</Link>
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
