"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/cn";

export interface BellItem {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

const fmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

/** Glocke im Kopfbereich: Anzahl ungelesener Meldungen, klappt die neuesten Meldungen auf. */
export function NotificationBell({ unread, items, openAction, markAllAction }: { unread: number; items: BellItem[]; openAction: (fd: FormData) => Promise<void>; markAllAction: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const label = unread ? `Benachrichtigungen, ${unread} ungelesen` : "Benachrichtigungen";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={label} title={label} className={cn("relative rounded-lg p-2 text-ink-600 hover:bg-ink-100 hover:text-ink-900", open && "bg-ink-100")}>
        <Bell className="h-[22px] w-[22px]" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[11px] font-bold text-white ring-2 ring-white" data-testid="bell-count">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-16 z-50 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-raised sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96" role="dialog" aria-label="Neueste Benachrichtigungen">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
            <span className="font-semibold text-ink-900">Benachrichtigungen</span>
            {unread > 0 && (
              <form action={markAllAction}>
                <button className="text-xs font-medium text-brand-700 hover:underline">Alle als gelesen markieren</button>
              </form>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-500">Keine Benachrichtigungen</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-ink-100 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <form action={openAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <button className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-ink-50", !n.read && "bg-brand-50/40")}>
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-600")} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink-900">{n.title}</span>
                        <span className="line-clamp-2 block text-sm text-ink-600">{n.body}</span>
                        <span className="mt-0.5 block text-xs text-ink-400">{fmt.format(new Date(n.createdAt)).replace(",", "")}</span>
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <Link href="/benachrichtigungen" className="block border-t border-ink-100 px-4 py-3 text-center text-sm font-medium text-brand-700 hover:bg-ink-50">Alle anzeigen</Link>
        </div>
      )}
    </div>
  );
}
