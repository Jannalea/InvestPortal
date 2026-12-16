import { ShoppingCart } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { listRequests } from "@/lib/services/lists";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/Card";
import { RequestTable } from "@/components/request/RequestTable";
import { SENT_TO_PURCHASING_STATUSES } from "@/lib/workflow/status";
import { purchasingAddress } from "@/lib/services/requests";

export const metadata = { title: "Bestellstatus" };

/**
 * Bestellstatus: Der Prozess im Portal endet mit „An Einkauf übermittelt“.
 * Die Beauftragung erfolgt durch den Einkauf außerhalb des Portals.
 */
export default async function PurchasingPage() {
  await requireRole("TECHNIK", "KLINIKMANAGEMENT");
  const [approved, sent] = await Promise.all([
    listRequests({ status: "FREIGEGEBEN" }, { updatedAt: "asc" }),
    listRequests({ status: { in: [...SENT_TO_PURCHASING_STATUSES] } }),
  ]);
  const cols = ["number", "title", "category", "department", "status", "total", "updatedAt"] as const;
  return (
    <>
      <PageHeader title="Bestellstatus" description={`Freigegebene Anträge werden per E-Mail aus Outlook an den Einkauf (${purchasingAddress()}) übermittelt. Öffnen Sie dazu den Antrag und klicken Sie auf „E-Mail an Einkauf in Outlook öffnen“.`} />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Freigegeben – an den Einkauf zu übermitteln" description="Die E-Mail an den Einkauf wurde noch nicht geöffnet." />
          {approved.length ? <RequestTable rows={approved} columns={[...cols]} /> : <EmptyState icon={<ShoppingCart className="h-7 w-7" />} title="Keine offenen Übermittlungen" />}
        </Card>
        <Card>
          <CardHeader title="An Einkauf übermittelt" description="Die Beauftragung erfolgt durch den Einkauf." />
          {sent.length ? <RequestTable rows={sent} columns={[...cols]} /> : <EmptyState title="Noch keine Anträge übermittelt" />}
        </Card>
      </div>
    </>
  );
}
