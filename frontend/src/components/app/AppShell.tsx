import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, ChevronsLeft, ChevronsRight, History, LayoutGrid, Map, Moon, ScanEye, Settings, Sun, Table2, UserCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand/Logo";
import { useTheme } from "@/hooks/use-theme";
import { IS_DEMO } from "@/lib/api";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/app", label: "Vue d'ensemble", icon: LayoutGrid },
  { to: "/app/studio", label: "Analyse vidéo", icon: ScanEye },
  { to: "/app/carte", label: "Plan intelligent", icon: Map },
  { to: "/app/tables", label: "Gestion des tables", icon: Table2 },
  { to: "/app/statistiques", label: "Statistiques", icon: BarChart3 },
  { to: "/app/historique", label: "Historique", icon: History },
  { to: "/app/corrections", label: "Corrections", icon: UserCheck },
  { to: "/app/parametres", label: "Paramètres", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const { dark, toggle } = useTheme();
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (window.innerWidth < 900) setCollapsed(true);
  }, []);
  return (
    <div className="control-surface flex min-h-screen bg-background">
      <aside className={cn("sticky top-0 flex h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-300", collapsed ? "w-16" : "w-64")}>
        <div className="flex h-20 items-center border-b border-sidebar-border px-4">
          <Link to="/" aria-label="Accueil RestauAI">{collapsed ? <LogoMark className="h-9 w-9" /> : <Logo onDark className="h-10" />}</Link>
        </div>
        {!collapsed && <div className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-sidebar-foreground/50">Centre de contrôle</div>}
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV.map((n) => {
            const active = n.to === "/app" ? path === "/app" || path === "/app/" : path.startsWith(n.to);
            return (
              <Link key={n.to} to={n.to} title={n.label} aria-label={n.label} className={cn("relative flex items-center gap-3 rounded-lg border px-3 py-3 text-sm transition-colors", active ? "border-sidebar-primary/25 bg-sidebar-accent text-sidebar-accent-foreground" : "border-transparent hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground")}>
                {active && <span className="signal-glow absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-sidebar-primary" />}
                <n.icon className={cn("h-4 w-4 shrink-0", active && "text-sidebar-primary")} />
                {!collapsed && <span className="truncate">{n.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-sidebar-border p-2">
          <button onClick={toggle} aria-label={dark ? "Mode clair" : "Mode sombre"} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent/60">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{!collapsed && (dark ? "Mode clair" : "Mode sombre")}
          </button>
          <button onClick={() => setCollapsed((c) => !c)} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent/60" aria-label={collapsed ? "Déplier le menu" : "Replier le menu"}>
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" />Replier</>}
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {IS_DEMO && (
          <div className="border-b border-uncertain/30 bg-uncertain/10 px-6 py-2 text-xs text-foreground">
            <strong className="font-semibold">Mode démonstration</strong> — backend Python non connecté. Les valeurs affichées sont simulées et ne constituent pas des résultats réels.
          </div>
        )}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow: string; title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="control-surface flex flex-col gap-4 border-b bg-card/40 px-6 py-7 md:flex-row md:items-end md:justify-between lg:px-8">
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-signal"><span className="h-1.5 w-1.5 rotate-45 bg-signal" aria-hidden />{eyebrow}</div>
        <h1 className="mt-1 text-2xl font-bold md:text-3xl">{title}</h1>
        {desc && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{desc}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn("control-panel rounded-xl border bg-card p-5", className)}>
      {title && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, title, desc, children }: { icon: React.ComponentType<{ className?: string }>; title: string; desc: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-10 text-center">
      <div className="relative flex h-14 w-14 items-center justify-center rotate-45 border-2 border-primary/40"><Icon className="h-6 w-6 -rotate-45 text-primary" /></div>
      <h3 className="mt-5 font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{desc}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
