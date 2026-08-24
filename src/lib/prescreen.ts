import { db } from "@/db/client";
import { records, prescreenExclusions } from "@/db/schema";
import { eq, and, isNull, notInArray, sql } from "drizzle-orm";
import type { PrescreenType } from "@/types/domain";

export interface PrescreenCriteria {
  min?: number;
  max?: number;
  excludeTypes?: string[];
  excludeLanguages?: string[];
  excludeTerms?: string[];
}

/** Records not yet removed before screening (not a duplicate, not already prescreen-excluded). */
export async function getActiveRecords(projectId: string, databaseId: string | null) {
  const alreadyExcludedIds = (
    await db
      .select({ recordId: prescreenExclusions.recordId })
      .from(prescreenExclusions)
      .innerJoin(records, eq(prescreenExclusions.recordId, records.id))
      .where(eq(records.projectId, projectId))
  ).map((r) => r.recordId);

  const conditions = [eq(records.projectId, projectId), eq(records.isDuplicate, false)];
  if (databaseId) conditions.push(eq(records.databaseId, databaseId));
  if (alreadyExcludedIds.length > 0) conditions.push(notInArray(records.id, alreadyExcludedIds));

  return db.query.records.findMany({ where: and(...conditions) });
}

export function matchesFilter(
  record: { year: number | null; docType: string | null; language: string | null; journal: string | null; keywords: string | null },
  type: PrescreenType,
  criteria: PrescreenCriteria
): boolean {
  switch (type) {
    case "YEAR_RANGE": {
      if (record.year == null) return false;
      if (criteria.min != null && record.year < criteria.min) return true;
      if (criteria.max != null && record.year > criteria.max) return true;
      return false;
    }
    case "DOC_TYPE": {
      const list = (criteria.excludeTypes ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
      return list.includes((record.docType || "").trim().toLowerCase());
    }
    case "LANGUAGE": {
      const list = (criteria.excludeLanguages ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
      return list.includes((record.language || "").trim().toLowerCase());
    }
    case "FIELD": {
      const terms = (criteria.excludeTerms ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
      if (terms.length === 0) return false;
      const haystack = `${record.journal} ${record.keywords}`.toLowerCase();
      return terms.some((t) => haystack.includes(t));
    }
    default:
      return false;
  }
}
