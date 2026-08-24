"use server";

import { db } from "@/db/client";
import { fullTextRetrievals } from "@/db/schema";
import { eq } from "drizzle-orm";
import { recomputeRecordStatus } from "@/lib/status";
import { revalidatePath } from "next/cache";
import type { RecordStatus } from "@/types/domain";

export interface FullTextInput {
  projectId: string;
  recordId: string;
  retrieved: boolean;
  notRetrievedReason?: string;
  fullTextContent?: string;
}

export async function saveFullTextRetrieval(input: FullTextInput): Promise<RecordStatus> {
  const existing = await db.query.fullTextRetrievals.findFirst({ where: eq(fullTextRetrievals.recordId, input.recordId) });
  const values: Record<string, unknown> = {
    retrieved: input.retrieved,
    notRetrievedReason: input.notRetrievedReason ?? "",
    retrievedAt: new Date(),
    updatedAt: new Date(),
  };
  if (input.fullTextContent !== undefined) values.fullTextContent = input.fullTextContent;
  if (existing) {
    await db.update(fullTextRetrievals).set(values).where(eq(fullTextRetrievals.recordId, input.recordId));
  } else {
    await db.insert(fullTextRetrievals).values({ recordId: input.recordId, ...values });
  }
  const status = await recomputeRecordStatus(input.recordId);
  revalidatePath(`/project/${input.projectId}/fulltext`);
  revalidatePath(`/project/${input.projectId}/screening2`);
  revalidatePath(`/project/${input.projectId}/prisma`);
  return status;
}

/**
 * Guarda solo el texto completo pegado manualmente, sin tocar el estado de
 * "recuperado / no recuperado". Sirve para dar contexto a las sugerencias de
 * IA en cribado 2 y extracción, de forma independiente a esa decisión.
 */
export async function saveFullTextContent(input: { projectId: string; recordId: string; fullTextContent: string }): Promise<void> {
  const existing = await db.query.fullTextRetrievals.findFirst({ where: eq(fullTextRetrievals.recordId, input.recordId) });
  if (existing) {
    await db.update(fullTextRetrievals).set({ fullTextContent: input.fullTextContent, updatedAt: new Date() }).where(eq(fullTextRetrievals.recordId, input.recordId));
  } else {
    await db.insert(fullTextRetrievals).values({ recordId: input.recordId, fullTextContent: input.fullTextContent });
  }
  revalidatePath(`/project/${input.projectId}/fulltext`);
}
