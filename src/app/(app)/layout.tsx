import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Sidebar, type NavGroup } from "@/components/layout/Sidebar";
import { ROLE_LABELS } from "@/lib/format";
import { logoutAction } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const [unread, newCount, approvalCount, orderCount, openQuestions] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    user.role === "TECHNIK" ? prisma.investmentRequest.count({ where: { status: "EINGEREICHT" } }) : 0,
    user.role === "KLINIKMANAGEMENT" ? prisma.investmentRequest.count({ where: { status: "ZUR_FREIGABE" } }) : 0,
    user.role === "EINKAUF" || user.role === "TECHNIK" ? prisma.investmentRequest.count({ where: { status: { in: ["FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT"] } } }) : 0,
    prisma.investmentRequest.count({ where: { applicantId: user.id, status: "RUECKFRAGE_OFFEN" } }),
  ]);

  const groups: NavGroup[] = [
    {
      title: "Meine Anträge",
      items: [
        { href: "/antraege", label: "Meine Investitionen", icon: "inbox", badge: openQuestions },
        { href: "/antraege/neu", label: "Neue Investition", icon: "plus" },
      ],
    },
  ];

  const work: NavGroup = { title: "Arbeitsbereich", items: [] };
  if (user.role === "TECHNIK") {
    work.items.push({ href: "/technik", label: "Technik / Medizintechnik", icon: "wrench", badge: newCount });
    work.items.push({ href: "/einkauf", label: "Bestellstatus", icon: "cart", badge: orderCount });
    work.items.push({ href: "/uebersicht", label: "Investitionsdashboard", icon: "gauge" });
  }
  if (user.role === "KLINIKMANAGEMENT") {
    work.items.push({ href: "/freigaben", label: "Offene Freigaben", icon: "check", badge: approvalCount });
    work.items.push({ href: "/uebersicht", label: "Investitionsdashboard", icon: "gauge" });
    work.items.push({ href: "/alle", label: "Alle Anträge", icon: "list" });
  }
  if (user.role === "EINKAUF") {
    work.items.push({ href: "/einkauf", label: "Einkauf", icon: "cart", badge: orderCount });
  }
  if (work.items.length) groups.push(work);

  const more: NavGroup = { title: "Allgemein", items: [{ href: "/benachrichtigungen", label: "Benachrichtigungen", icon: "bell", badge: unread }] };
  if (user.role === "TECHNIK" || user.role === "KLINIKMANAGEMENT" || user.isAdmin) more.items.push({ href: "/email-protokoll", label: "E-Mail-Protokoll", icon: "mail" });
  if (user.isAdmin) more.items.push({ href: "/admin/benutzer", label: "Benutzerverwaltung", icon: "users" });
  groups.push(more);

  return (
    <div className="min-h-screen">
      <Sidebar groups={groups} user={{ name: user.name, email: user.email, roleLabel: `${ROLE_LABELS[user.role]}${user.isAdmin ? " · Admin" : ""}` }} logoutAction={logoutAction} />
      <main className="lg:pl-72">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
