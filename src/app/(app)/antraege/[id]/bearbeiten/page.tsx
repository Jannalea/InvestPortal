import { hasRole } from "@/lib/roles";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getRequestForUser } from "@/lib/services/requests";
import { NotFoundError } from "@/lib/services/errors";
import { PageHeader } from "@/components/ui/Card";
import { RequestForm } from "@/components/request/RequestForm";
import { updateDraftAction } from "@/app/actions/requests";
import { toDateInput, toNumber } from "@/lib/format";
import { MAX_UPLOAD_MB } from "@/lib/storage";

export const metadata = { title: "Entwurf bearbeiten" };

export default async function EditDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const r = await getRequestForUser(id, user).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  if (r.status !== "ENTWURF" || r.applicantId !== user.id) redirect(`/antraege/${id}`);
  const price = toNumber(r.estimatedPrice);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow={r.number} title="Entwurf bearbeiten" />
      <RequestForm maxUploadMb={MAX_UPLOAD_MB}
        action={updateDraftAction}
        applicant={user}
        chooseDepartment={hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")}
        defaults={{ requestId: r.id, title: r.title, department: r.department, description: r.description, justification: r.justification, urgency: r.urgency, category: r.category, estimatedPrice: price ? price.toLocaleString("de-DE", { minimumFractionDigits: 2 }) : "", quantity: r.quantity ? String(r.quantity) : "1", desiredDeliveryDate: toDateInput(r.desiredDeliveryDate), costCenter: r.costCenter ?? "", requesterPhone: r.requesterPhone ?? "" }}
      />
    </div>
  );
}
