"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CheckCircle2, ClipboardList, FilePlus2, Gauge, Inbox, LayoutList, LogOut, Mail, Menu, PenLine, ShoppingCart, Users, Wrench, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Logo } from "./Logo";
import { brand } from "@/config/brand";

const ICONS = { inbox: Inbox, plus: FilePlus2, wrench: Wrench, check: CheckCircle2, gauge: Gauge, cart: ShoppingCart, bell: Bell, mail: Mail, users: Users, list: LayoutList, clipboard: ClipboardList, pen: PenLine };
export type IconName = keyof typeof ICONS;

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
}
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

export function Sidebar({ groups, user, logoutAction, bell }: { bell?: React.ReactNode; groups: NavGroup[]; user: { name: string; roleLabel: string; email: string }; logoutAction: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => {
    const path = href.split("?")[0];
    if (path === "/antraege") return pathname === "/antraege";
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-6">
        <Logo />
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.title && <div className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">{g.title}</div>}
            <ul className="space-y-1">
              {g.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                        active ? "bg-brand-700 text-white shadow-sm" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                      )}
                    >
                      <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-white" : "text-ink-400")} aria-hidden />
                      <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
                      {!!item.badge && (
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", active ? "bg-white/20 text-white" : "bg-brand-100 text-brand-800")}>{item.badge}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-ink-100 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
            {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink-900">{user.name}</div>
            <div className="text-xs leading-snug text-ink-500">{user.roleLabel}</div>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-ink-700" title="Abmelden" aria-label="Abmelden">
              <LogOut className="h-[18px] w-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Mobile Kopfzeile */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <Logo compact />
          <span className="border-l border-ink-200 pl-3 text-sm font-bold text-brand-700">{brand.appName}</span>
        </div>
        <div className="flex items-center gap-1">
          {bell}
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-600 hover:bg-ink-100" aria-label="Navigation öffnen">
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </div>
      {/* Mobile Drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-raised">
            <button type="button" onClick={() => setOpen(false)} className="absolute top-4 right-3 rounded-lg p-2 text-ink-500 hover:bg-ink-100" aria-label="Navigation schließen">
              <X className="h-5 w-5" />
            </button>
            {nav}
          </div>
        </div>
      )}
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 border-r border-ink-200 bg-white lg:block">{nav}</aside>
    </>
  );
}
