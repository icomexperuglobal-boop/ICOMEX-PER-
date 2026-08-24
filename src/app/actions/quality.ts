"use server";

import { db } from "@/db/client";
import { qualityCriteria } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function addQualityCriterion(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const category = String(formData.get("category") || "").trim();
  const text = String(formData.get("text") || "").trim();
  const weight = Number(formData.get("weight") || 1);
  const optionsRaw = String(formData.get("options") || "").trim();
  if (!category || !text) return;

  let options = '[{"label":"SI","score":1},{"label":"PARCIAL","score":0.5},{"label":"NO","score":0}]';
  if (optionsRaw) {
    // format: "SI:1, PARCIAL:0.5, NO:0"
    const parsed = optionsRaw.split(",").map((pair) => {
      const [label, score] = pair.split(":").map((s) => s.trim());
      return { label, score: Number(score) || 0 };
    }).filter((o) => o.label);
    if (parsed.length > 0) options = JSON.stringify(parsed);
  }

  const existing = await db.query.qualityCriteria.findMany({ where: eq(qualityCriteria.projectId, projectId) });
  await db.insert(qualityCriteria).values({ projectId, category, text, weight, options, order: existing.length });
  revalidatePath(`/project/${projectId}/screening2`);
}

export async function deleteQualityCriterion(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(qualityCriteria).where(eq(qualityCriteria.id, id));
  revalidatePath(`/project/${projectId}/screening2`);
}
