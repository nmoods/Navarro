import { CalendarDays, ChevronDown, Clapperboard, Dna, Film, FolderOpen, Images, LogOut, Menu, Mic, Settings, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Scene3D } from "@/components/common";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth";

/** What most visits need. Everything else sits under "More tools", closed until it is wanted. */
const PRIMARY = [
  { to: "/app", label: "Create", icon: Sparkles, end: true },
  { to: "/projects", label: "My videos", icon: FolderOpen },
  { to: "/characters", label: "Characters", icon: Users },
] as const;

const MORE = [
  { to: "/series", label: "Series Factory", icon: Film },
  { to: "/planner", label: "Content planner", icon: CalendarDays },
  { to: "/story-dna", label: "Story DNA", icon: Dna },
  { to: "/voices", label: "Voice studio", icon: Mic },
  { to: "/media", label: "Media library", icon: Images },
] as const;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-subtle hover:bg-raised hover:text-text",
    isActive && "bg-raised text-text shadow-[inset_2px_0_0_var(--color-uv)]",
  );

function Wordmark() {
  return (
    <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
      <Clapperboard className="size-5 text-uv" aria-hidden />
      NouVid
    </span>
  );
}

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(() => MORE.some((m) => pathname.startsWith(m.to)));
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Wordmark />
      <nav className="grid gap-0.5" aria-label="Main">
        {PRIMARY.map(({ to, label, icon: Icon, ...rest }) => (
          <NavLink key={to} to={to} end={"end" in rest} onClick={onNavigate} className={linkClass}>
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMoreOpen((x) => !x)} aria-expanded={moreOpen} aria-controls="more-tools"
          className="mt-3 flex items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-faint hover:text-text">
          More tools
          <ChevronDown className={cn("size-3.5 transition-transform", moreOpen && "rotate-180")} aria-hidden />
        </button>
        {moreOpen && (
          <div id="more-tools" className="grid gap-0.5">
            {MORE.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={onNavigate} className={linkClass}>
                <Icon className="size-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
      <div className="mt-auto grid gap-0.5 border-t border-line pt-4">
        <NavLink to="/settings" onClick={onNavigate} className={linkClass}>
          <Settings className="size-4" aria-hidden /> Settings
        </NavLink>
        <button
          type="button"
          onClick={async () => { await logout(); navigate("/"); }}
          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-subtle hover:bg-raised hover:text-text"
        >
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
        <p className="truncate px-2 pt-2 text-xs text-faint">{user?.email}</p>
      </div>
    </div>
  );
}

export function AppShell() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <Scene3D variant="ambient" className="pointer-events-none fixed inset-0 -z-10" />
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface/60 lg:block">
        <NavContent />
      </aside>
      <div className="flex items-center justify-between border-b border-line px-4 py-3 lg:hidden">
        <Wordmark />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open navigation"><Menu className="size-5" /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 border-line bg-surface p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <NavContent onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
      <main id="main" className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}

export function Page({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[1600px] px-4 py-5 md:px-6 md:py-6">{children}</div>;
}
