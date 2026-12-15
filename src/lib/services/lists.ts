import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { RequestRow } from "@/components/request/RequestTable";
import { totalOf } from "./snapshot";

const listSelect = {
  id: true, number: true, title: true, department: true, status: true, submittedAt: true, createdAt: true, updatedAt: true, urgency: true, category: true,
  costInvestment: true, costExternalIt: true, costPlanning: true, costProcurement: true,
  costPositions: { select: { amount: true } },
  assignee: { select: { name: true } },
  applicant: { select: { name: true } },
} satisfies Prisma.InvestmentRequestSelect;

export async function listRequests(where: Prisma.InvestmentRequestWhereInput, orderBy: Prisma.InvestmentRequestOrderByWithRelationInput = { updatedAt: "desc" }): Promise<RequestRow[]> {
  const rows = await prisma.investmentRequest.findMany({ where, orderBy, select: listSelect, take: 500 });
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    title: r.title,
    department: r.department,
    status: r.status,
    submittedAt: r.submittedAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    urgency: r.urgency,
    category: r.category,
    assigneeName: r.assignee?.name ?? null,
    applicantName: r.applicant.name,
    total: totalOf(r),
  }));
}
