import { ShoppingCart } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { listRequests } from "@/lib/services/lists";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/Card";
import { RequestTable } from "@/components/request/RequestTable";

export const metadata = { title: "Einkauf" };

export default async function PurchasingPage() {
  const user = await requireRole("EINKAUF", "TECHNIK", "KLINIKMANAGEMENT");
  const [toOrder, ordered, done] = await Promise.all([
    listRequests({ status: { in: ["FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT"] } }, { updatedAt: "asc" }),
    listRequests({ status: { in: ["BESTELLT", "LIEFERUNG_AUSSTEHEND"] } }),
    listRequests({ status: { in: ["GELIEFERT", "ABGESCHLOSSEN"] } }),
  ]);
  const cols = ["number", "title", "department", "status", "total", "updatedAt"] as const;
  return (
    <>
      <PageHeader eyebrow={user.role === "EINKAUF" ? "Einkauf" : "Bestellstatus"} title={user.role === "EINKAUF" ? "Freigegebene Investitionen" : "Bestellstatus"} description={user.role === "EINKAUF" ? "Bestellungen bestätigen, Bestellnummern und Liefertermine erfassen, Lieferungen bestätigen." : "Solange der Einkauf das Portal nicht nutzt, kann die Technik / Medizintechnik / IT den Bestellstatus stellvertretend und nachvollziehbar erfassen."} />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Bestellung ausstehend" description="Freigegeben bzw. an den Einkauf übermittelt – noch nicht bestellt." />
          {toOrder.length ? <RequestTable rows={toOrder} columns={[...cols]} /> : <EmptyState icon={<ShoppingCart className="h-7 w-7" />} title="Keine offenen Bestellungen" />}
        </Card>
        <Card>
          <CardHeader title="Bestellt – Lieferung ausstehend" />
          {ordered.length ? <RequestTable rows={ordered} columns={[...cols]} /> : <EmptyState title="Keine laufenden Bestellungen" />}
        </Card>
        <Card>
          <CardHeader title="Geliefert / abgeschlossen" />
          {done.length ? <RequestTable rows={done} columns={[...cols]} /> : <EmptyState title="Noch keine Lieferungen" />}
        </Card>
      </div>
    </>
  );
}
