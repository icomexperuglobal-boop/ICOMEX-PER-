"use server";

import { db } from "@/db/client";
import { synthesisThemes, recordThemes, synthesisNotes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function addTheme(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "");
  const color = String(formData.get("color") || "#2563eb");
  if (!name) return;
  await db.insert(synthesisThemes).values({ projectId, name, description, color });
  revalidatePath(`/project/${projectId}/synthesis`);
}

export async function deleteTheme(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(synthesisThemes).where(eq(synthesisThemes.id, id));
  revalidatePath(`/project/${projectId}/synthesis`);
}

export async function toggleRecordTheme(input: { projectId: string; recordId: string; themeId: string; assign: boolean }) {
  if (input.assign) {
    const existing = await db.query.recordThemes.findFirst({
      where: and(eq(recordThemes.recordId, input.recordId), eq(recordThemes.themeId, input.themeId)),
    });
    if (!existing) await db.insert(recordThemes).values({ recordId: input.recordId, themeId: input.themeId });
  } else {
    await db.delete(recordThemes).where(and(eq(recordThemes.recordId, input.recordId), eq(recordThemes.themeId, input.themeId)));
  }
  revalidatePath(`/project/${input.projectId}/synthesis`);
}

export async function addNote(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const noteType = String(formData.get("noteType") || "QUALITATIVE");
  const title = String(formData.get("title") || "").trim();
  const content = String(formData.get("content") || "");
  if (!title) return;
  const existing = await db.query.synthesisNotes.findMany({ where: eq(synthesisNotes.projectId, projectId) });
  await db.insert(synthesisNotes).values({ projectId, noteType, title, content, order: existing.length });
  revalidatePath(`/project/${projectId}/synthesis`);
}

export async function updateNote(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  const content = String(formData.get("content") || "");
  await db.update(synthesisNotes).set({ content, updatedAt: new Date() }).where(eq(synthesisNotes.id, id));
  revalidatePath(`/project/${projectId}/synthesis`);
}

export async function deleteNote(formData: FormData) {
  const id = String(formData.get("id") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(synthesisNotes).where(eq(synthesisNotes.id, id));
  revalidatePath(`/project/${projectId}/synthesis`);
}
