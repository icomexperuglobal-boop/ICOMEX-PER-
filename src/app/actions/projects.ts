"use server";

import { db } from "@/db/client";
import { projects, protocols } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createProject(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const titleEs = String(formData.get("titleEs") || "").trim();
  const titleEn = String(formData.get("titleEn") || "").trim();
  if (!name) throw new Error("El nombre del proyecto es obligatorio");

  const [project] = await db.insert(projects).values({ name, titleEs, titleEn }).returning();
  await db.insert(protocols).values({ projectId: project.id });

  revalidatePath("/");
  redirect(`/project/${project.id}/protocol`);
}

export async function deleteProject(formData: FormData) {
  const id = String(formData.get("id") || "");
  if (!id) return;
  await db.delete(projects).where(eq(projects.id, id));
  revalidatePath("/");
}

export async function updateProjectMeta(formData: FormData) {
  const id = String(formData.get("id") || "");
  const name = String(formData.get("name") || "").trim();
  const titleEs = String(formData.get("titleEs") || "").trim();
  const titleEn = String(formData.get("titleEn") || "").trim();
  if (!id || !name) return;
  await db.update(projects).set({ name, titleEs, titleEn, updatedAt: new Date() }).where(eq(projects.id, id));
  revalidatePath(`/project/${id}`);
}
