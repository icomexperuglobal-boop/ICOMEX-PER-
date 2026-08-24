"use server";

import { db } from "@/db/client";
import { searchDatabases } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function addSearchDatabase(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const name = String(formData.get("name") || "").trim();
  if (!name) return;
  const existing = await db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId) });
  await db.insert(searchDatabases).values({ projectId, name, order: existing.length });
  revalidatePath(`/project/${projectId}/protocol`);
  revalidatePath(`/project/${projectId}/identification`);
}

export async function updateSearchDatabase(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  const name = String(formData.get("name") || "").trim();
  const searchString = String(formData.get("searchString") || "");
  const notes = String(formData.get("notes") || "");
  const recordsReportedRaw = formData.get("recordsReported");
  const dateSearchedRaw = String(formData.get("dateSearched") || "");

  const values: Record<string, unknown> = { name, searchString, notes };
  if (recordsReportedRaw !== null) values.recordsReported = Number(recordsReportedRaw) || 0;
  if (dateSearchedRaw) values.dateSearched = new Date(dateSearchedRaw);

  await db.update(searchDatabases).set(values).where(eq(searchDatabases.id, id));
  revalidatePath(`/project/${projectId}/protocol`);
  revalidatePath(`/project/${projectId}/identification`);
}

export async function deleteSearchDatabase(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(searchDatabases).where(eq(searchDatabases.id, id));
  revalidatePath(`/project/${projectId}/protocol`);
  revalidatePath(`/project/${projectId}/identification`);
}
