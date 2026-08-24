"use server";

import { db } from "@/db/client";
import { records, duplicateCandidates } from "@/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { normalizeDoi, normalizeTitle, titleSimilarity, TITLE_SIMILARITY_THRESHOLD } from "@/lib/dedup";
import { recomputeRecordStatus } from "@/lib/status";
import { revalidatePath } from "next/cache";

export async function scanForDuplicates(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");

  const active = await db.query.records.findMany({
    where: and(eq(records.projectId, projectId), eq(records.isDuplicate, false)),
  });

  const existingPairs = await db.query.duplicateCandidates.findMany({ where: eq(duplicateCandidates.projectId, projectId) });
  const seen = new Set(existingPairs.map((p) => pairKey(p.recordAId, p.recordBId)));

  const toInsert: { recordAId: string; recordBId: string; method: string; similarity: number }[] = [];

  // 1. Exact DOI matches
  const byDoi = new Map<string, typeof active>();
  for (const r of active) {
    const doi = normalizeDoi(r.doi);
    if (!doi) continue;
    if (!byDoi.has(doi)) byDoi.set(doi, []);
    byDoi.get(doi)!.push(r);
  }
  for (const group of byDoi.values()) {
    if (group.length < 2) continue;
    for (let i = 1; i < group.length; i++) {
      const key = pairKey(group[0].id, group[i].id);
      if (seen.has(key)) continue;
      seen.add(key);
      toInsert.push({ recordAId: group[0].id, recordBId: group[i].id, method: "DOI", similarity: 1 });
    }
  }

  // 2. Title similarity, blocked by first 4 normalized chars to keep it fast
  const buckets = new Map<string, typeof active>();
  for (const r of active) {
    const norm = normalizeTitle(r.title);
    if (!norm) continue;
    const key = norm.slice(0, 4);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(r);
  }
  for (const bucket of buckets.values()) {
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const a = bucket[i];
        const b = bucket[j];
        const key = pairKey(a.id, b.id);
        if (seen.has(key)) continue;
        const sim = titleSimilarity(a.title, b.title);
        if (sim >= TITLE_SIMILARITY_THRESHOLD) {
          seen.add(key);
          toInsert.push({ recordAId: a.id, recordBId: b.id, method: "TITLE_SIMILARITY", similarity: sim });
        }
      }
    }
  }

  for (const row of toInsert) {
    await db.insert(duplicateCandidates).values({ projectId, ...row });
  }

  revalidatePath(`/project/${projectId}/deduplication`);
}

function pairKey(a: string, b: string) {
  return [a, b].sort().join("|");
}

export async function confirmDuplicate(formData: FormData) {
  const candidateId = String(formData.get("candidateId") || "");
  const projectId = String(formData.get("projectId") || "");
  const keepId = String(formData.get("keepId") || "");
  const duplicateId = String(formData.get("duplicateId") || "");

  await db.update(records).set({ isDuplicate: true, duplicateOfId: keepId }).where(eq(records.id, duplicateId));
  await db.update(duplicateCandidates).set({ status: "CONFIRMED", decidedAt: new Date() }).where(eq(duplicateCandidates.id, candidateId));
  await recomputeRecordStatus(duplicateId);

  revalidatePath(`/project/${projectId}/deduplication`);
}

export async function rejectDuplicate(formData: FormData) {
  const candidateId = String(formData.get("candidateId") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.update(duplicateCandidates).set({ status: "REJECTED", decidedAt: new Date() }).where(eq(duplicateCandidates.id, candidateId));
  revalidatePath(`/project/${projectId}/deduplication`);
}
