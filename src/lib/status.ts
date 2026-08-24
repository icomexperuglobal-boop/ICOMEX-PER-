import { db } from "@/db/client";
import {
  records,
  prescreenExclusions,
  screening1Decisions,
  fullTextRetrievals,
  screening2Decisions,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import type { RecordStatus } from "@/types/domain";

/**
 * Single source of truth for a record's pipeline stage. Every mutation that
 * touches a decision related to a record should call this afterwards instead
 * of setting `records.status` by hand, so the denormalized status column can
 * never drift from the underlying decisions.
 */
export async function recomputeRecordStatus(recordId: string): Promise<RecordStatus> {
  const record = await db.query.records.findFirst({ where: eq(records.id, recordId) });
  if (!record) throw new Error("Record not found: " + recordId);

  let status: RecordStatus = "IDENTIFIED";

  if (record.isDuplicate) {
    status = "DUPLICATE";
  } else {
    const prescreen = await db.query.prescreenExclusions.findFirst({ where: eq(prescreenExclusions.recordId, recordId) });
    if (prescreen) {
      status = "PRESCREEN_EXCLUDED";
    } else {
      const s1 = await db.query.screening1Decisions.findFirst({ where: eq(screening1Decisions.recordId, recordId) });
      if (!s1 || s1.decision === "PENDING") {
        status = "SCREENING1_PENDING";
      } else if (s1.decision === "EXCLUDE") {
        status = "SCREENING1_EXCLUDED";
      } else {
        // s1.decision === "INCLUDE"
        const ft = await db.query.fullTextRetrievals.findFirst({ where: eq(fullTextRetrievals.recordId, recordId) });
        if (!ft || ft.retrieved === null || ft.retrieved === undefined) {
          status = "SCREENING1_INCLUDED";
        } else if (ft.retrieved === false) {
          status = "FULLTEXT_NOT_RETRIEVED";
        } else {
          const s2 = await db.query.screening2Decisions.findFirst({ where: eq(screening2Decisions.recordId, recordId) });
          if (!s2 || s2.decision === "PENDING") {
            status = "FULLTEXT_RETRIEVED";
          } else if (s2.decision === "EXCLUDED") {
            status = "SCREENING2_EXCLUDED";
          } else {
            status = "INCLUDED_FINAL";
          }
        }
      }
    }
  }

  await db.update(records).set({ status }).where(eq(records.id, recordId));
  return status;
}
