"use server";

import { db } from "@/db/client";
import { records, searchDatabases } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parseTabularFile, buildFieldMapping, mapRowsToRecords } from "@/lib/import";
import { recomputeRecordStatus } from "@/lib/status";
import { revalidatePath } from "next/cache";
import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";

const TMP_DIR = path.join(os.tmpdir(), "rsl-imports");

export interface PreviewImportResult {
  token: string;
  headers: string[];
  mapping: Record<string, string | null>;
  sampleRows: Record<string, string>[];
  totalRows: number;
}

export async function previewImport(formData: FormData): Promise<PreviewImportResult> {
  const file = formData.get("file") as File | null;
  if (!file) throw new Error("No se seleccionó ningún archivo");

  const buffer = Buffer.from(await file.arrayBuffer());
  const { headers, rows } = parseTabularFile(buffer, file.name);
  const mapping = buildFieldMapping(headers);

  if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });
  const token = randomUUID();
  fs.writeFileSync(path.join(TMP_DIR, `${token}.json`), JSON.stringify(rows));

  return { token, headers, mapping, sampleRows: rows.slice(0, 5), totalRows: rows.length };
}

export interface CommitImportResult {
  imported: number;
}

export async function commitImport(formData: FormData): Promise<CommitImportResult> {
  const projectId = String(formData.get("projectId") || "");
  const databaseId = String(formData.get("databaseId") || "");
  const token = String(formData.get("token") || "");
  const mappingJson = String(formData.get("mapping") || "{}");
  const mapping = JSON.parse(mappingJson) as Record<string, string | null>;

  const tmpPath = path.join(TMP_DIR, `${token}.json`);
  if (!fs.existsSync(tmpPath)) throw new Error("La sesión de importación expiró, vuelve a cargar el archivo.");
  const rows = JSON.parse(fs.readFileSync(tmpPath, "utf-8")) as Record<string, string>[];
  fs.unlinkSync(tmpPath);

  const mapped = mapRowsToRecords(rows, mapping);

  let imported = 0;
  for (const r of mapped) {
    const [inserted] = await db
      .insert(records)
      .values({
        projectId,
        databaseId,
        title: r.title,
        authors: r.authors,
        year: r.year,
        journal: r.journal,
        abstract: r.abstract,
        keywords: r.keywords,
        doi: r.doi,
        docType: r.docType,
        language: r.language,
        countryOfStudy: r.countryOfStudy,
        openAccess: r.openAccess,
        publisher: r.publisher,
        url: r.url,
        externalId: r.externalId,
        status: "IDENTIFIED",
      })
      .returning({ id: records.id });
    await recomputeRecordStatus(inserted.id);
    imported++;
  }

  revalidatePath(`/project/${projectId}/identification`);
  revalidatePath(`/project/${projectId}/deduplication`);
  return { imported };
}

export async function deleteRecordsForDatabase(formData: FormData) {
  const databaseId = String(formData.get("databaseId") || "");
  const projectId = String(formData.get("projectId") || "");
  await db.delete(records).where(eq(records.databaseId, databaseId));
  revalidatePath(`/project/${projectId}/identification`);
}
