import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export const userBrief = { select: { id: true, name: true, email: true, role: true, jobTitle: true, department: true, phone: true } } as const;

export const requestInclude = {
  applicant: userBrief,
  assignee: userBrief,
  costPositions: { orderBy: { sortOrder: "asc" } },
  offers: { orderBy: { createdAt: "asc" }, include: { document: true } },
  documents: { orderBy: { createdAt: "asc" }, include: { uploadedBy: userBrief, offer: { select: { id: true } }, approval: { select: { id: true } } } },
  comments: { orderBy: { createdAt: "asc" }, include: { author: userBrief } },
  statusChanges: { orderBy: { createdAt: "asc" }, include: { user: userBrief } },
  approvals: { orderBy: { decidedAt: "asc" } },
  emails: { orderBy: { createdAt: "desc" } },
  auditEntries: { orderBy: { createdAt: "desc" }, take: 100, include: { user: userBrief } },
} satisfies Prisma.InvestmentRequestInclude;

export type FullRequest = Prisma.InvestmentRequestGetPayload<{ include: typeof requestInclude }>;
