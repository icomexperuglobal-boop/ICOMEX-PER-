"use server";

import { db } from "@/db/client";
import { screening1Decisions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { recomputeRecordStatus } from "@/lib/status";
import { revalidatePath } from "next/cache";
import type { RecordStatus } from "@/types/domain";

export interface Screening1Input {
  projectId: string;
  recordId: string;
  abstractRead?: boolean;
  pdfAvailable?: boolean;
  fullTextCandidate?: boolean;
  decision?: "PENDING" | "INCLUDE" | "EXCLUDE";
  exclusionReason?: string;
}

export async function saveScreening1(input: Screening1Input): Promise<RecordStatus> {
  const existing = await db.query.screening1Decisions.findFirst({ where: eq(screening1Decisions.recordId, input.recordId) });

  const values: Record<string, unknown> = { updatedAt: new Date() };
  if (input.abstractRead !== undefined) values.abstractRead = input.abstractRead;
  if (input.pdfAvailable !== undefined) values.pdfAvailable = input.pdfAvailable;
  if (input.fullTextCandidate !== undefined) values.fullTextCandidate = input.fullTextCandidate;
  if (input.decision !== undefined) {
    values.decision = input.decision;
    values.decidedAt = input.decision === "PENDING" ? null : new Date();
  }
  if (input.exclusionReason !== undefined) values.exclusionReason = input.exclusionReason;

  if (existing) {
    await db.update(screening1Decisions).set(values).where(eq(screening1Decisions.recordId, input.recordId));
  } else {
    await db.insert(screening1Decisions).values({ recordId: input.recordId, ...values });
  }

  const status = await recomputeRecordStatus(input.recordId);
  revalidatePath(`/project/${input.projectId}/screening1`);
  revalidatePath(`/project/${input.projectId}/fulltext`);
  revalidatePath(`/project/${input.projectId}/prisma`);
  return status;
}
