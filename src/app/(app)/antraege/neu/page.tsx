import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/Card";
import { RequestForm } from "@/components/request/RequestForm";
import { createRequestAction } from "@/app/actions/requests";

export const metadata = { title: "Neue Investition beantragen" };

export default async function NewRequestPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Meine Investitionen" title="Neue Investition beantragen" description="Beschreiben Sie kurz, was benötigt wird und warum. Alle weiteren Angaben ergänzt die Technik / Medizintechnik." />
      <RequestForm action={createRequestAction} applicant={user} />
    </div>
  );
}
