import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Award,
  Bell,
  CreditCard,
  Download,
  FolderKanban,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/projects", label: "Projects", icon: FolderKanban },
  { to: "/admin/projects/new", label: "Create Project", icon: PlusCircle },
  { to: "/admin/payments", label: "Payments", icon: CreditCard },
  { to: "/admin/deliveries", label: "Deliveries", icon: Link2 },
  { to: "/admin/downloads", label: "Download Activity", icon: Download },
  { to: "/admin/certificates", label: "Certificates", icon: Award },
  { to: "/admin/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, to: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (to === "/admin" || to === "/admin/projects/new") return path === to;
  if (to === "/admin/projects") return path.startsWith(to) && path !== "/admin/projects/new";
  return path.startsWith(to);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Administration">
      {NAV.map((item) => {
        const active = isActive(pathname, item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            {...(onNavigate ? { onClick: onNavigate } : {})}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-foreground"
                : "text-ink-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            )}
          >
            <item.icon className={cn("size-4 shrink-0", active && "text-sidebar-foreground")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

const NOTIFY_TYPES = [
  "payment_initiated",
  "payment_confirmed",
  "payment_failed",
  "project_unlocked",
  "link_accessed",
  "file_downloaded",
];
const SEEN_KEY = "rxd:notifications-seen";

function Notifications() {
  const [seen, setSeen] = useState(() => window.localStorage.getItem(SEEN_KEY) ?? "");
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("project_activity")
        .select("id, message, created_at, type, projects(name, reference)")
        .in("type", NOTIFY_TYPES)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return rows;
    },
    refetchInterval: 60_000,
  });
  const latest = data?.[0]?.created_at ?? "";
  const unread = latest !== "" && latest > seen;
  return (
    <Popover
      onOpenChange={(open) => {
        if (open && latest) {
          window.localStorage.setItem(SEEN_KEY, latest);
          setSeen(latest);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell />
          {unread ? <span className="absolute top-2 right-2 size-2 rounded-full bg-violet" /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-4 py-3 text-sm font-semibold">Notifications</p>
        {!data || data.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Payments, unlocks and downloads will appear here.
          </p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {data.map((n) => (
              <li key={n.id} className="px-4 py-3">
                <p className="text-sm text-foreground">{n.message}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {n.projects?.name ?? "Project"} · {formatDateTime(n.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function AdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  const account = (
    <div className="border-t border-sidebar-border pt-4">
      <p className="truncate px-3 text-xs text-ink-muted" title={email}>
        {email}
      </p>
      <button
        type="button"
        onClick={signOut}
        className="mt-2 flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
      >
        <LogOut className="size-4" />
        Sign out
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col justify-between bg-sidebar px-3 py-5 lg:flex">
        <div>
          <Link to="/admin" className="mb-7 block px-3" aria-label="Rexolve Drop overview">
            <Logo className="h-8" />
          </Link>
          <NavList />
        </div>
        {account}
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur-sm lg:justify-end lg:px-8">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col justify-between border-sidebar-border bg-sidebar px-3 py-5 text-sidebar-foreground">
              <div>
                <SheetTitle className="mb-7 px-3">
                  <Logo className="h-8" />
                </SheetTitle>
                <NavList onNavigate={() => setMobileOpen(false)} />
              </div>
              {account}
            </SheetContent>
          </Sheet>
          <Notifications />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
