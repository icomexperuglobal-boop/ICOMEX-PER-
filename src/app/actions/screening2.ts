"use server";

import { db } from "@/db/client";
import { criterionAssessments, qualityResponses, screening2Decisions, qualityCriteria } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { recomputeRecordStatus } from "@/lib/status";
import { computeTotalScore } from "@/lib/quality";
import { revalidatePath } from "next/cache";
import type { RecordStatus } from "@/types/domain";

export interface Screening2Payload {
  projectId: string;
  recordId: string;
  criterionAssessments: { criterionId: string; met: "YES" | "PARTIAL" | "NO"; note?: string }[];
  qualityResponses: { criterionId: string; selectedLabel: string; score: number }[];
  decision: "PENDING" | "SELECTED" | "EXCLUDED";
  exclusionReason?: string;
}

export async function saveScreening2Assessment(payload: Screening2Payload): Promise<{ status: RecordStatus; totalScore: number }> {
  for (const ca of payload.criterionAssessments) {
    const existing = await db.query.criterionAssessments.findFirst({
      where: and(eq(criterionAssessments.recordId, payload.recordId), eq(criterionAssessments.criterionId, ca.criterionId)),
    });
    if (existing) {
      await db.update(criterionAssessments).set({ met: ca.met, note: ca.note ?? "" }).where(eq(criterionAssessments.id, existing.id));
    } else {
      await db.insert(criterionAssessments).values({ recordId: payload.recordId, criterionId: ca.criterionId, met: ca.met, note: ca.note ?? "" });
    }
  }

  for (const qr of payload.qualityResponses) {
    const existing = await db.query.qualityResponses.findFirst({
      where: and(eq(qualityResponses.recordId, payload.recordId), eq(qualityResponses.criterionId, qr.criterionId)),
    });
    if (existing) {
      await db.update(qualityResponses).set({ selectedLabel: qr.selectedLabel, score: qr.score }).where(eq(qualityResponses.id, existing.id));
    } else {
      await db.insert(qualityResponses).values({ recordId: payload.recordId, criterionId: qr.criterionId, selectedLabel: qr.selectedLabel, score: qr.score });
    }
  }

  const allCriteriaRaw = await db.query.qualityCriteria.findMany({ where: eq(qualityCriteria.projectId, payload.projectId) });
  const allCriteria = allCriteriaRaw.map((c) => ({ id: c.id, category: c.category, weight: c.weight ?? 1 }));
  const totalScore = computeTotalScore(allCriteria, payload.qualityResponses);

  const existingDecision = await db.query.screening2Decisions.findFirst({ where: eq(screening2Decisions.recordId, payload.recordId) });
  const values = {
    totalScore,
    decision: payload.decision,
    exclusionReason: payload.exclusionReason ?? "",
    decidedAt: payload.decision === "PENDING" ? null : new Date(),
    updatedAt: new Date(),
  };
  if (existingDecision) {
    await db.update(screening2Decisions).set(values).where(eq(screening2Decisions.recordId, payload.recordId));
  } else {
    await db.insert(screening2Decisions).values({ recordId: payload.recordId, ...values });
  }

  const status = await recomputeRecordStatus(payload.recordId);
  revalidatePath(`/project/${payload.projectId}/screening2`);
  revalidatePath(`/project/${payload.projectId}/prisma`);
  revalidatePath(`/project/${payload.projectId}/extraction`);
  return { status, totalScore };
}
