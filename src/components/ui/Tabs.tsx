import Link from "next/link";
import { cn } from "@/lib/cn";

export function Tabs({ tabs, active, basePath, param = "ansicht", keep = {} }: { tabs: { key: string; label: string; count?: number }[]; active: string; basePath: string; param?: string; keep?: Record<string, string | undefined> }) {
  return (
    <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <nav className="flex min-w-max gap-1 rounded-2xl border border-ink-200 bg-white p-1 shadow-card" aria-label="Ansichten">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`${basePath}?${new URLSearchParams({ [param]: t.key, ...Object.fromEntries(Object.entries(keep).filter((e): e is [string, string] => !!e[1])) })}`}
            className={cn("flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition", active === t.key ? "bg-brand-700 text-white shadow-sm" : "text-ink-600 hover:bg-ink-100")}
            aria-current={active === t.key ? "page" : undefined}
          >
            {t.label}
            {t.count !== undefined && <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-bold", active === t.key ? "bg-white/20" : "bg-ink-100 text-ink-600")}>{t.count}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}
