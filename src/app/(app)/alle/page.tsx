import { redirect } from "next/navigation";

/** „Alle Anträge“ ist jetzt Teil von „Meine Investitionen“ (unterhalb der eigenen Anträge). */
export default async function AllRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
  redirect(`/antraege${qs ? `?${qs}` : ""}#alle`);
}
