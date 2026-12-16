import { hasRole } from "@/lib/roles";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/Card";
import { RequestForm } from "@/components/request/RequestForm";
import { createRequestAction } from "@/app/actions/requests";
import { MAX_UPLOAD_MB } from "@/lib/storage";
import { PortalNotice } from "@/components/request/PortalNotice";

export const metadata = { title: "Neue Investition beantragen" };

export default async function NewRequestPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Meine Investitionen" title="Neue Investition beantragen" description="Beschreiben Sie kurz, was benötigt wird und warum. Alle weiteren Angaben ergänzt die Technik / Medizintechnik / IT." />
      <div className="mb-6"><PortalNotice /></div>
      <RequestForm maxUploadMb={MAX_UPLOAD_MB} action={createRequestAction} applicant={user} chooseDepartment={hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")} />
    </div>
  );
}
