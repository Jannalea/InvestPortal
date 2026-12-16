import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Sidebar, type NavGroup } from "@/components/layout/Sidebar";
import { ROLE_LABELS } from "@/lib/format";
import { logoutAction } from "@/app/actions/auth";
import { hasRole } from "@/lib/roles";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { markAllReadAction, openNotificationAction } from "@/app/actions/misc";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const isTechnik = hasRole(user, "TECHNIK");
  const isKm = hasRole(user, "KLINIKMANAGEMENT");
  const [unread, newCount, approvalCount, orderCount, openQuestions] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    isTechnik ? prisma.investmentRequest.count({ where: { status: "EINGEREICHT" } }) : 0,
    isKm ? prisma.investmentRequest.count({ where: { status: "ZUR_FREIGABE" } }) : 0,
    isKm || isTechnik ? prisma.investmentRequest.count({ where: { status: "FREIGEGEBEN" } }) : 0,
    prisma.investmentRequest.count({ where: { applicantId: user.id, status: "RUECKFRAGE_OFFEN" } }),
  ]);

  // „Neue Investition“ ist über den Button auf „Meine Investitionen“ erreichbar – kein eigener Menüpunkt.
  const groups: NavGroup[] = [{ title: "Meine Anträge", items: [{ href: "/antraege", label: "Meine Investitionen", icon: "inbox", badge: openQuestions }] }];

  // Arbeitsbereich: Klinikmanagement → Anträge zur Freigabe; Technik → Anträge zur Bearbeitung.
  // Administratoren sehen alle Bereiche.
  const work: NavGroup = { title: "Arbeitsbereich", items: [] };
  if (isKm) work.items.push({ href: "/freigaben", label: "Offene Freigaben", icon: "check", badge: approvalCount });
  if (isTechnik) work.items.push({ href: "/technik", label: "Technik / Medizintechnik / IT", icon: "wrench", badge: newCount });
  if (isKm || isTechnik) {
    work.items.push({ href: "/uebersicht", label: "Investitionsdashboard", icon: "gauge" });
    work.items.push({ href: "/einkauf", label: "Bestellstatus", icon: "cart", badge: orderCount });
  }
  if (work.items.length) groups.push(work);

  // Benachrichtigungen stehen als Glocke im Kopfbereich (nicht in der Navigation)
  const more: NavGroup = { title: "Allgemein", items: [] };
  if (isKm) more.items.push({ href: "/unterschrift", label: "Meine Unterschrift", icon: "pen" });
  if (user.isAdmin) more.items.push({ href: "/admin/benutzer", label: "Benutzerverwaltung", icon: "users" });
  if (more.items.length) groups.push(more);

  const latest = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 });
  const bell = (
    <NotificationBell
      unread={unread}
      items={latest.map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt.toISOString(), read: !!n.readAt }))}
      openAction={openNotificationAction}
      markAllAction={markAllReadAction}
    />
  );

  return (
    <div className="min-h-screen">
      <Sidebar bell={bell} groups={groups} user={{ name: user.name, email: user.email, roleLabel: `${ROLE_LABELS[user.role]}${user.isAdmin ? " · Admin" : ""}` }} logoutAction={logoutAction} />
      <main className="lg:pl-72">
        {/* Kopfbereich (Desktop) mit Glocke */}
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-end border-b border-ink-200 bg-white/95 px-10 backdrop-blur lg:flex">{bell}</header>
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
