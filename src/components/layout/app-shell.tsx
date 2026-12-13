"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  Car,
  ClipboardList,
  DoorOpen,
  FileCheck2,
  FilePlus2,
  Home,
  IdCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Siren,
  User,
  UserCheck,
  Users,
  Vote,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { getNavItemsForRole, type ModuleIconName } from "@/lib/modules";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  SosResponderLiveBanner,
  SosTopbarButton,
} from "@/modules/sos/components/sos-trigger-button";
import {
  NotificationBell,
  type NotificationItem,
} from "@/features/notifications/components/notification-bell";
import { cn, getInitials } from "@/lib/utils";
import { ROLE_LABELS, type Profile } from "@/types/domain";

const ICON_MAP: Partial<Record<ModuleIconName, LucideIcon>> = {
  LayoutDashboard,
  ClipboardList,
  FilePlus2,
  QrCode,
  Wrench,
  Users,
  Building2,
  Megaphone,
  ShieldCheck,
  BarChart3,
  Bell,
  User,
  IdCard,
  Shield,
  Home,
  CalendarCheck,
  CalendarDays,
  DoorOpen,
  FileCheck2,
  UserCheck,
  Siren,
  Search,
  ShoppingBag,
  Car,
  Vote,
  BookOpen,
  Briefcase,
};

interface AppShellProps {
  profile: Pick<
    Profile,
    "id" | "full_name" | "email" | "role" | "avatar_url" | "roll_or_employee_id"
  >;
  departmentName?: string | null;
  unreadNotifications?: number;
  recentNotifications?: NotificationItem[];
  children: React.ReactNode;
}

export function AppShell({
  profile,
  departmentName,
  unreadNotifications = 0,
  recentNotifications = [],
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const navItems = React.useMemo(
    () =>
      getNavItemsForRole(profile.role).map((item) => ({
        ...item,
        IconComponent: ICON_MAP[item.icon] ?? LayoutDashboard,
      })),
    [profile.role]
  );

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Signed out cleanly.");
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavLinks = (isMobile = false) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
      {navItems.map((item) => {
        const Icon = item.IconComponent;
        const isRootRoleLink = [
          "/student",
          "/faculty",
          "/warden",
          "/staff",
          "/security",
          "/admin",
        ].includes(item.href);
        const isActive =
          !item.comingSoon &&
          (isRootRoleLink
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`));
        const showLabel = isMobile || !collapsed;

        if (item.comingSoon) {
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                toast.info(`${item.label} arrives in Prompt 3.`);
                if (isMobile) setMobileOpen(false);
              }}
              title={collapsed && !isMobile ? `${item.label} (Phase 3)` : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-active/60 hover:text-sidebar-fg cursor-pointer",
                !showLabel && "justify-center px-2"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {showLabel ? (
                <>
                  <span className="flex-1 truncate text-left">{item.label}</span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-300">
                    Soon
                  </span>
                </>
              ) : null}
            </button>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-brand-blue text-white shadow-xs"
                : "text-sidebar-muted hover:bg-sidebar-active hover:text-sidebar-fg",
              !showLabel && "justify-center px-2"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {showLabel ? <span className="truncate">{item.label}</span> : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar-bg text-sidebar-fg transition-all duration-200 lg:flex print:hidden",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
          <Link
            href={`/${profile.role}`}
            className={cn(
              "flex items-center gap-2.5 overflow-hidden",
              collapsed && "mx-auto"
            )}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue text-sm font-bold text-white">
              CF
            </div>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-none text-white">
                  CampusFlow
                </p>
                <p className="mt-1 truncate text-[11px] text-sidebar-muted">
                  {ROLE_LABELS[profile.role]}
                </p>
              </div>
            ) : null}
          </Link>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-sidebar-border p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-sidebar-muted transition-colors hover:bg-sidebar-active hover:text-sidebar-fg cursor-pointer",
              collapsed && "justify-center px-2"
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-sidebar-bg text-sidebar-fg shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue text-sm font-bold text-white">
                  CF
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">CampusFlow</p>
                  <p className="text-[11px] text-sidebar-muted">
                    {ROLE_LABELS[profile.role]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-sidebar-muted hover:bg-sidebar-active hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <SosResponderLiveBanner role={profile.role} />
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2">
              <Badge variant="info" className="capitalize">
                {ROLE_LABELS[profile.role]}
              </Badge>
              {departmentName ? (
                <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                  {departmentName}
                </span>
              ) : null}
            </div>
          </div>

          <div className="hidden max-w-xs flex-1 md:block">
            <button
              type="button"
              onClick={() =>
                toast.info("Global cross-module search activates as Prompt 2/3 modules launch.")
              }
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-secondary/50 px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="truncate">Search campus modules, tickets, rooms...</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <SosTopbarButton role={profile.role} />
            <NotificationBell
              userId={profile.id}
              userRole={profile.role}
              initialUnreadCount={unreadNotifications}
              initialItems={recentNotifications}
            />
            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <Avatar className="h-8 w-8">
                    {profile.avatar_url ? (
                      <AvatarImage src={profile.avatar_url} alt={profile.full_name} />
                    ) : null}
                    <AvatarFallback>{getInitials(profile.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left sm:block">
                    <p className="max-w-36 truncate text-xs font-semibold leading-none text-foreground">
                      {profile.full_name}
                    </p>
                    <p className="mt-1 max-w-36 truncate text-[11px] leading-none text-muted-foreground">
                      {profile.roll_or_employee_id ?? profile.email}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-xs font-semibold text-foreground">
                    {profile.full_name}
                  </p>
                  <p className="truncate text-[11px] font-normal text-muted-foreground">
                    {profile.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile">
                    <User className="h-4 w-4" />
                    <span>My Profile</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/notifications">
                    <Bell className="h-4 w-4" />
                    <span>Notifications</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={signingOut}
                  onSelect={() => {
                    void handleSignOut();
                  }}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{signingOut ? "Signing out..." : "Sign out"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <div className="mx-auto w-full max-w-7xl print:max-w-none">{children}</div>
        </main>
      </div>
    </div>
  );
}
