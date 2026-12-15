import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { RequestStatus } from "@/generated/prisma/enums";
import { ApplicantStatusBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { CATEGORY_LABELS, formatDate, formatEuro } from "@/lib/format";
import { ClickableRow } from "./ClickableRow";

export interface RequestRow {
  id: string;
  number: string;
  title: string;
  department: string;
  status: RequestStatus;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assigneeName?: string | null;
  applicantName?: string | null;
  total?: number | null;
  urgency?: string;
  category?: string;
}

export type Column = "number" | "title" | "category" | "department" | "submittedAt" | "status" | "updatedAt" | "assignee" | "applicant" | "total";

const HEAD: Record<Column, string> = {
  number: "Antragsnummer",
  title: "Investitionsgegenstand",
  category: "Fachbereich",
  department: "Abteilung",
  submittedAt: "Antragsdatum",
  status: "Aktueller Status",
  updatedAt: "Letzte Aktualisierung",
  assignee: "Bearbeiter",
  applicant: "Antragsteller",
  total: "Investitionssumme",
};

export function RequestTable({ rows, columns, simplifiedStatus = false, submittedLabel }: { rows: RequestRow[]; columns: Column[]; simplifiedStatus?: boolean; submittedLabel?: string }) {
  const status = (s: RequestStatus) => (simplifiedStatus ? <ApplicantStatusBadge status={s} /> : <StatusBadge status={s} />);
  const cell = (r: RequestRow, c: Column) => {
    switch (c) {
      case "number":
        return <Link href={`/antraege/${r.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{r.number}</Link>;
      case "title":
        return <span className="font-medium text-ink-900">{r.title}</span>;
      case "category":
        return <span className="text-ink-600">{r.category ? CATEGORY_LABELS[r.category as keyof typeof CATEGORY_LABELS] : "–"}</span>;
      case "department":
        return <span className="text-ink-600">{r.department}</span>;
      case "submittedAt":
        return <span className="text-ink-600 tabular-nums">{formatDate(r.submittedAt ?? r.createdAt)}</span>;
      case "status":
        return status(r.status);
      case "updatedAt":
        return <span className="text-ink-500 tabular-nums">{formatDate(r.updatedAt)}</span>;
      case "assignee":
        return r.assigneeName ? <span className="text-ink-700">{r.assigneeName}</span> : <span className="text-ink-400 italic">nicht zugewiesen</span>;
      case "applicant":
        return <span className="text-ink-700">{r.applicantName}</span>;
      case "total":
        return <span className="font-medium text-ink-900 tabular-nums">{r.total ? formatEuro(r.total) : "–"}</span>;
    }
  };
  const head = (c: Column) => (c === "submittedAt" && submittedLabel ? submittedLabel : HEAD[c]);

  return (
    <>
      {/* Desktop / Tablet */}
      <div className="hidden overflow-x-auto md:block">
        <table className="table-base">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} className={c === "total" ? "text-right" : undefined}>{head(c)}</th>
              ))}
              <th className="w-8" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <ClickableRow key={r.id} href={`/antraege/${r.id}`}>
                {columns.map((c) => (
                  <td key={c} className={c === "total" ? "text-right" : undefined}>{cell(r, c)}</td>
                ))}
                <td className="text-ink-300"><ChevronRight className="h-4 w-4" /></td>
              </ClickableRow>
            ))}
          </tbody>
        </table>
      </div>
      {/* Smartphone */}
      <ul className="divide-y divide-ink-100 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/antraege/${r.id}`} className="block px-5 py-4 active:bg-ink-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-brand-700">{r.number}</div>
                  <div className="mt-0.5 truncate font-semibold text-ink-900">{r.title}</div>
                  <div className="mt-0.5 text-xs text-ink-500">{r.department} · {formatDate(r.submittedAt ?? r.createdAt)}{columns.includes("total") && r.total ? ` · ${formatEuro(r.total)}` : ""}</div>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-ink-300" />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                {status(r.status)}
                <span className="text-xs text-ink-400">aktualisiert {formatDate(r.updatedAt)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
