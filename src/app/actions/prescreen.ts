"use server";

import { db } from "@/db/client";
import { prescreenFilterSteps, prescreenExclusions, records } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getActiveRecords, matchesFilter, type PrescreenCriteria } from "@/lib/prescreen";
import { recomputeRecordStatus } from "@/lib/status";
import { revalidatePath } from "next/cache";
import type { PrescreenType } from "@/types/domain";

export async function addPrescreenStep(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const databaseId = String(formData.get("databaseId") || "") || null;
  const type = String(formData.get("type") || "MANUAL") as PrescreenType;
  const label = String(formData.get("label") || "").trim();
  const comment = String(formData.get("comment") || "");

  const criteria: PrescreenCriteria = {};
  if (type === "YEAR_RANGE") {
    const min = formData.get("min");
    const max = formData.get("max");
    if (min) criteria.min = Number(min);
    if (max) criteria.max = Number(max);
  } else if (type === "DOC_TYPE") {
    criteria.excludeTypes = String(formData.get("values") || "").split(",").map((s) => s.trim()).filter(Boolean);
  } else if (type === "LANGUAGE") {
    criteria.excludeLanguages = String(formData.get("values") || "").split(",").map((s) => s.trim()).filter(Boolean);
  } else if (type === "FIELD") {
    criteria.excludeTerms = String(formData.get("values") || "").split(",").map((s) => s.trim()).filter(Boolean);
  }

  const existing = await db.query.prescreenFilterSteps.findMany({ where: eq(prescreenFilterSteps.projectId, projectId) });
  const active = await getActiveRecords(projectId, databaseId);
  const articlesBefore = active.length;

  const matched = type === "MANUAL" ? [] : active.filter((r) => matchesFilter(r, type, criteria));

  const [step] = await db
    .insert(prescreenFilterSteps)
    .values({
      projectId,
      databaseId,
      order: existing.length,
      label: label || "(sin etiqueta)",
      type,
      criteria: JSON.stringify(criteria),
      comment,
      articlesBefore,
      articlesAfter: articlesBefore - matched.length,
      excludedCount: matched.length,
      appliedAt: new Date(),
    })
    .returning();

  for (const r of matched) {
    await db.insert(prescreenExclusions).values({ recordId: r.id, filterStepId: step.id, reason: label });
    await recomputeRecordStatus(r.id);
  }

  revalidatePath(`/project/${projectId}/prescreening`);
}

export async function deletePrescreenStep(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");

  const affected = await db.query.prescreenExclusions.findMany({ where: eq(prescreenExclusions.filterStepId, id) });
  await db.delete(prescreenFilterSteps).where(eq(prescreenFilterSteps.id, id));
  for (const ex of affected) {
    await recomputeRecordStatus(ex.recordId);
  }
  revalidatePath(`/project/${projectId}/prescreening`);
}

export async function searchRecordsForManualExclusion(projectId: string, query: string) {
  if (!query.trim()) return [];
  const active = await getActiveRecords(projectId, null);
  const q = query.toLowerCase();
  return active.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 10);
}

export async function addManualExclusion(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const stepId = String(formData.get("stepId") || "");
  const recordId = String(formData.get("recordId") || "");
  const reason = String(formData.get("reason") || "");

  await db.insert(prescreenExclusions).values({ recordId, filterStepId: stepId, reason });
  await recomputeRecordStatus(recordId);

  const step = await db.query.prescreenFilterSteps.findFirst({ where: eq(prescreenFilterSteps.id, stepId) });
  if (step) {
    await db
      .update(prescreenFilterSteps)
      .set({ excludedCount: (step.excludedCount ?? 0) + 1, articlesAfter: (step.articlesAfter ?? 0) - 1 })
      .where(eq(prescreenFilterSteps.id, stepId));
  }

  revalidatePath(`/project/${projectId}/prescreening`);
}
