import { db } from "@/db/client";
import {
  records,
  searchDatabases,
  prescreenExclusions,
  prescreenFilterSteps,
  screening1Decisions,
  fullTextRetrievals,
  screening2Decisions,
} from "@/db/schema";
import { eq, and, sql, inArray } from "drizzle-orm";

export interface PrismaCounts {
  perDatabase: {
    databaseId: string;
    name: string;
    recordsReported: number; // manually logged count from running the search
    recordsImported: number; // actually imported into the system (basis for the diagram math)
  }[];
  totalReported: number;
  totalIdentified: number; // = sum(recordsImported), the number the diagram box uses
  duplicatesRemoved: number;
  automationExcluded: number; // prescreen filters of type != MANUAL
  otherReasonsExcluded: number; // prescreen filters of type == MANUAL
  totalRemovedBeforeScreening: number;
  recordsScreened: number; // identified - removed before screening
  screening1Excluded: number;
  reportsSoughtForRetrieval: number; // screening1 INCLUDE
  reportsNotRetrieved: number;
  reportsAssessedForEligibility: number; // full text retrieved
  screening2ExcludedTotal: number;
  screening2ExclusionReasons: { reason: string; count: number }[];
  studiesIncluded: number;
}

export async function getPrismaCounts(projectId: string): Promise<PrismaCounts> {
  const dbs = await db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId) });

  const perDatabase = await Promise.all(
    dbs.map(async (d) => {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(records)
        .where(eq(records.databaseId, d.id));
      return {
        databaseId: d.id,
        name: d.name,
        recordsReported: d.recordsReported ?? 0,
        recordsImported: Number(count),
      };
    })
  );

  const totalReported = perDatabase.reduce((s, d) => s + d.recordsReported, 0);
  const totalIdentified = perDatabase.reduce((s, d) => s + d.recordsImported, 0);

  const [{ count: duplicatesRemoved }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(records)
    .where(and(eq(records.projectId, projectId), eq(records.isDuplicate, true)));

  const prescreenRows = await db
    .select({ type: prescreenFilterSteps.type, count: sql<number>`count(*)` })
    .from(prescreenExclusions)
    .innerJoin(prescreenFilterSteps, eq(prescreenExclusions.filterStepId, prescreenFilterSteps.id))
    .where(eq(prescreenFilterSteps.projectId, projectId))
    .groupBy(prescreenFilterSteps.type);

  let automationExcluded = 0;
  let otherReasonsExcluded = 0;
  for (const row of prescreenRows) {
    if (row.type === "MANUAL") otherReasonsExcluded += Number(row.count);
    else automationExcluded += Number(row.count);
  }

  const totalRemovedBeforeScreening = Number(duplicatesRemoved) + automationExcluded + otherReasonsExcluded;
  const recordsScreened = totalIdentified - totalRemovedBeforeScreening;

  const [{ count: screening1Excluded }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(screening1Decisions)
    .innerJoin(records, eq(screening1Decisions.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(screening1Decisions.decision, "EXCLUDE")));

  const [{ count: reportsSoughtForRetrieval }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(screening1Decisions)
    .innerJoin(records, eq(screening1Decisions.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(screening1Decisions.decision, "INCLUDE")));

  const [{ count: reportsNotRetrieved }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(fullTextRetrievals)
    .innerJoin(records, eq(fullTextRetrievals.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(fullTextRetrievals.retrieved, false)));

  const [{ count: reportsAssessedForEligibility }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(fullTextRetrievals)
    .innerJoin(records, eq(fullTextRetrievals.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(fullTextRetrievals.retrieved, true)));

  const [{ count: screening2ExcludedTotal }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(screening2Decisions)
    .innerJoin(records, eq(screening2Decisions.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(screening2Decisions.decision, "EXCLUDED")));

  const reasonRows = await db
    .select({ reason: screening2Decisions.exclusionReason, count: sql<number>`count(*)` })
    .from(screening2Decisions)
    .innerJoin(records, eq(screening2Decisions.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(screening2Decisions.decision, "EXCLUDED")))
    .groupBy(screening2Decisions.exclusionReason);

  const screening2ExclusionReasons = reasonRows.map((r) => ({
    reason: r.reason && r.reason.trim() ? r.reason : "(sin motivo especificado)",
    count: Number(r.count),
  }));

  const [{ count: studiesIncluded }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(screening2Decisions)
    .innerJoin(records, eq(screening2Decisions.recordId, records.id))
    .where(and(eq(records.projectId, projectId), eq(screening2Decisions.decision, "SELECTED")));

  return {
    perDatabase,
    totalReported,
    totalIdentified,
    duplicatesRemoved: Number(duplicatesRemoved),
    automationExcluded,
    otherReasonsExcluded,
    totalRemovedBeforeScreening,
    recordsScreened,
    screening1Excluded: Number(screening1Excluded),
    reportsSoughtForRetrieval: Number(reportsSoughtForRetrieval),
    reportsNotRetrieved: Number(reportsNotRetrieved),
    reportsAssessedForEligibility: Number(reportsAssessedForEligibility),
    screening2ExcludedTotal: Number(screening2ExcludedTotal),
    screening2ExclusionReasons,
    studiesIncluded: Number(studiesIncluded),
  };
}
