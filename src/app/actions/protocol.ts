"use server";

import { db } from "@/db/client";
import { protocols, researchQuestions, criteria } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function updateProtocol(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const objective = String(formData.get("objective") || "");
  const background = String(formData.get("background") || "");
  const yearFromRaw = String(formData.get("yearFrom") || "");
  const yearToRaw = String(formData.get("yearTo") || "");

  await db
    .update(protocols)
    .set({
      objective,
      background,
      yearFrom: yearFromRaw ? Number(yearFromRaw) : null,
      yearTo: yearToRaw ? Number(yearToRaw) : null,
      updatedAt: new Date(),
    })
    .where(eq(protocols.projectId, projectId));

  revalidatePath(`/project/${projectId}/protocol`);
}

async function getProtocolId(projectId: string) {
  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
  if (!protocol) throw new Error("Protocol not found for project " + projectId);
  return protocol.id;
}

export async function addResearchQuestion(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const code = String(formData.get("code") || "");
  const text = String(formData.get("text") || "").trim();
  if (!text) return;
  const protocolId = await getProtocolId(projectId);
  const existing = await db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocolId) });
  await db.insert(researchQuestions).values({
    protocolId,
    code: code || `RQ${existing.length + 1}`,
    text,
    order: existing.length,
  });
  revalidatePath(`/project/${projectId}/protocol`);
}

export async function deleteResearchQuestion(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(researchQuestions).where(eq(researchQuestions.id, id));
  revalidatePath(`/project/${projectId}/protocol`);
}

export async function addCriterion(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const type = String(formData.get("type") || "INCLUSION");
  const text = String(formData.get("text") || "").trim();
  if (!text) return;
  const protocolId = await getProtocolId(projectId);
  const existing = await db.query.criteria.findMany({ where: eq(criteria.protocolId, protocolId) });
  await db.insert(criteria).values({ protocolId, type, text, order: existing.length });
  revalidatePath(`/project/${projectId}/protocol`);
}

export async function deleteCriterion(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(criteria).where(eq(criteria.id, id));
  revalidatePath(`/project/${projectId}/protocol`);
}
