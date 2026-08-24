"use server";

import { db } from "@/db/client";
import { reportSections, protocols, researchQuestions, criteria, records } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getPrismaCounts } from "@/lib/prisma-counts";
import type { ReportSectionKey } from "@/types/domain";

export async function updateReportSection(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const key = String(formData.get("key") || "") as ReportSectionKey;
  const content = String(formData.get("content") || "");

  const existing = await db.query.reportSections.findFirst({ where: and(eq(reportSections.projectId, projectId), eq(reportSections.key, key)) });
  if (existing) {
    await db.update(reportSections).set({ content, updatedAt: new Date() }).where(eq(reportSections.id, existing.id));
  } else {
    await db.insert(reportSections).values({ projectId, key, content });
  }
  revalidatePath(`/project/${projectId}/report`);
}

export async function generateMethodologyDraft(projectId: string): Promise<string> {
  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
  if (!protocol) return "";
  const [rqs, allCriteria] = await Promise.all([
    db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id) }),
    db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }),
  ]);
  const inclusion = allCriteria.filter((c) => c.type === "INCLUSION");
  const exclusion = allCriteria.filter((c) => c.type === "EXCLUSION");
  const counts = await getPrismaCounts(projectId);

  const lines: string[] = [];
  lines.push("Esta revisión sistemática se condujo siguiendo la metodología PRISMA 2020.");
  if (protocol.objective) lines.push(`Objetivo: ${protocol.objective}`);
  if (rqs.length) lines.push(`Preguntas de investigación: ${rqs.map((r) => `${r.code}: ${r.text}`).join(" | ")}`);
  if (protocol.yearFrom || protocol.yearTo) lines.push(`Periodo considerado: ${protocol.yearFrom ?? "s/f"}–${protocol.yearTo ?? "actualidad"}.`);
  lines.push(`Se realizaron búsquedas en ${counts.perDatabase.length} bases de datos (${counts.perDatabase.map((d) => d.name).join(", ")}), identificando un total de ${counts.totalIdentified} registros.`);
  if (inclusion.length) lines.push(`Criterios de inclusión: ${inclusion.map((c) => c.text).join("; ")}.`);
  if (exclusion.length) lines.push(`Criterios de exclusión: ${exclusion.map((c) => c.text).join("; ")}.`);
  lines.push(`Tras eliminar duplicados (n=${counts.duplicatesRemoved}) y aplicar filtros de pre-cribado (n=${counts.automationExcluded + counts.otherReasonsExcluded}), se cribaron ${counts.recordsScreened} registros por título y resumen.`);
  lines.push(`Se evaluaron a texto completo ${counts.reportsAssessedForEligibility} informes, resultando en ${counts.studiesIncluded} estudios incluidos en la revisión final.`);

  return lines.join("\n\n");
}

export async function generateResultsDraft(projectId: string): Promise<string> {
  const counts = await getPrismaCounts(projectId);
  const included = await db.query.records.findMany({ where: and(eq(records.projectId, projectId), eq(records.status, "INCLUDED_FINAL")) });

  const years = included.map((r) => r.year).filter((y): y is number => !!y);
  const minYear = years.length ? Math.min(...years) : null;
  const maxYear = years.length ? Math.max(...years) : null;

  const lines: string[] = [];
  lines.push(`El proceso de selección identificó ${counts.studiesIncluded} estudios que cumplieron todos los criterios de inclusión (ver diagrama PRISMA).`);
  if (minYear && maxYear) lines.push(`Los estudios incluidos abarcan el periodo ${minYear}-${maxYear}.`);
  lines.push(`De los ${counts.reportsSoughtForRetrieval} informes buscados para su recuperación, ${counts.reportsNotRetrieved} no pudieron recuperarse.`);
  if (counts.screening2ExclusionReasons.length) {
    lines.push(`Los principales motivos de exclusión en la evaluación a texto completo fueron: ${counts.screening2ExclusionReasons.map((r) => `${r.reason} (n=${r.count})`).join("; ")}.`);
  }

  return lines.join("\n\n");
}
