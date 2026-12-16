import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, EmptyState, PageHeader } from "@/components/ui/Card";
import { formatDateTime } from "@/lib/format";
import { markAllReadAction } from "@/app/actions/misc";
import { cn } from "@/lib/cn";

export const metadata = { title: "Benachrichtigungen" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((i) => !i.readAt).length;
  return (
    <>
      <PageHeader title="Benachrichtigungen" description="Alle Hinweise zu deinen Anträgen und Aufgaben." actions={unread > 0 ? <form action={markAllReadAction}><button className="rounded-xl border border-ink-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-ink-50">Alle als gelesen markieren</button></form> : null} />
      <Card>
        {items.length === 0 ? <EmptyState icon={<Bell className="h-7 w-7" />} title="Keine Benachrichtigungen" /> : (
          <ul className="divide-y divide-ink-100">
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.requestId ? `/antraege/${n.requestId}` : "#"} className={cn("flex gap-3 px-5 py-4 hover:bg-ink-50 sm:px-6", !n.readAt && "bg-brand-50/40")}>
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-600")} />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink-900">{n.title}</div>
                    <div className="text-sm text-ink-600">{n.body}</div>
                    <div className="mt-0.5 text-xs text-ink-400">{formatDateTime(n.createdAt)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
