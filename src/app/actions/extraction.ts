"use server";

import { db } from "@/db/client";
import { extractionFieldDefs, extractionValues } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function addExtractionField(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const label = String(formData.get("label") || "").trim();
  const fieldType = String(formData.get("fieldType") || "TEXT");
  const optionsRaw = String(formData.get("options") || "").trim();
  if (!label) return;
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const options = optionsRaw ? JSON.stringify(optionsRaw.split(",").map((s) => s.trim()).filter(Boolean)) : "[]";
  const existing = await db.query.extractionFieldDefs.findMany({ where: eq(extractionFieldDefs.projectId, projectId) });
  await db.insert(extractionFieldDefs).values({ projectId, key, label, fieldType, options, order: existing.length });
  revalidatePath(`/project/${projectId}/extraction`);
}

export async function deleteExtractionField(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(extractionFieldDefs).where(eq(extractionFieldDefs.id, id));
  revalidatePath(`/project/${projectId}/extraction`);
}

export async function saveExtractionValue(input: { projectId: string; recordId: string; fieldDefId: string; value: string }) {
  const existing = await db.query.extractionValues.findFirst({
    where: and(eq(extractionValues.recordId, input.recordId), eq(extractionValues.fieldDefId, input.fieldDefId)),
  });
  if (existing) {
    await db.update(extractionValues).set({ value: input.value }).where(eq(extractionValues.id, existing.id));
  } else {
    await db.insert(extractionValues).values({ recordId: input.recordId, fieldDefId: input.fieldDefId, value: input.value });
  }
}
