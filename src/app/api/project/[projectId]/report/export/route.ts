import { db } from "@/db/client";
import { projects, protocols, researchQuestions, criteria, searchDatabases, reportSections, records } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getPrismaCounts } from "@/lib/prisma-counts";
import { REPORT_SECTION_KEYS, REPORT_SECTION_LABEL } from "@/types/domain";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType } from "docx";
import { NextResponse } from "next/server";

export async function GET(_req: Request, { params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const project = await db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!project) return new NextResponse("Project not found", { status: 404 });

  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
  const [rqs, allCriteria, dbs, sections, counts, included] = await Promise.all([
    protocol ? db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id) }) : Promise.resolve([]),
    protocol ? db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }) : Promise.resolve([]),
    db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId) }),
    db.query.reportSections.findMany({ where: eq(reportSections.projectId, projectId) }),
    getPrismaCounts(projectId),
    db.query.records.findMany({ where: and(eq(records.projectId, projectId), eq(records.status, "INCLUDED_FINAL")), with: { database: true } }),
  ]);

  const sectionByKey = Object.fromEntries(sections.map((s) => [s.key, s.content]));
  const inclusion = allCriteria.filter((c) => c.type === "INCLUSION");
  const exclusion = allCriteria.filter((c) => c.type === "EXCLUSION");

  const children: (Paragraph | Table)[] = [];

  children.push(new Paragraph({ text: project.titleEs || project.titleEn || project.name, heading: HeadingLevel.TITLE }));
  children.push(new Paragraph({ text: "Revisión Sistemática de Literatura — Informe generado por el Sistema RSL (metodología PRISMA 2020)", spacing: { after: 300 } }));

  children.push(new Paragraph({ text: "1. Protocolo", heading: HeadingLevel.HEADING_1 }));
  if (protocol?.objective) children.push(new Paragraph({ children: [new TextRun({ text: "Objetivo: ", bold: true }), new TextRun(protocol.objective)] }));
  if (protocol?.background) children.push(new Paragraph({ children: [new TextRun({ text: "Justificación: ", bold: true }), new TextRun(protocol.background)] }));
  for (const rq of rqs) {
    children.push(new Paragraph({ text: `${rq.code}: ${rq.text}`, bullet: { level: 0 } }));
  }
  if (inclusion.length) {
    children.push(new Paragraph({ text: "Criterios de inclusión:", spacing: { before: 150 } }));
    for (const c of inclusion) children.push(new Paragraph({ text: c.text, bullet: { level: 0 } }));
  }
  if (exclusion.length) {
    children.push(new Paragraph({ text: "Criterios de exclusión:", spacing: { before: 150 } }));
    for (const c of exclusion) children.push(new Paragraph({ text: c.text, bullet: { level: 0 } }));
  }

  children.push(new Paragraph({ text: "2. Estrategia de búsqueda", heading: HeadingLevel.HEADING_1 }));
  for (const d of dbs) {
    children.push(new Paragraph({ children: [new TextRun({ text: `${d.name}: `, bold: true }), new TextRun(d.searchString || "(sin cadena de búsqueda registrada)")] }));
  }

  for (const key of REPORT_SECTION_KEYS) {
    children.push(new Paragraph({ text: `${REPORT_SECTION_KEYS.indexOf(key) + 3}. ${REPORT_SECTION_LABEL[key]}`, heading: HeadingLevel.HEADING_1 }));
    const content = sectionByKey[key] || "(sin contenido redactado aún)";
    for (const para of content.split("\n").filter(Boolean)) {
      children.push(new Paragraph({ text: para, spacing: { after: 120 } }));
    }
    if (key === "RESULTS") {
      children.push(prismaCountsTable(counts));
      children.push(new Paragraph({ text: "Estudios incluidos:", spacing: { before: 200 } }));
      children.push(includedStudiesTable(included));
    }
  }

  const doc = new Document({
    sections: [{ children: children as any }],
  });

  const buffer = await Packer.toBuffer(doc);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="informe_${project.name.replace(/[^a-z0-9]+/gi, "_")}.docx"`,
    },
  });
}

function prismaCountsTable(counts: Awaited<ReturnType<typeof getPrismaCounts>>) {
  const rows = [
    ["Registros identificados", String(counts.totalIdentified)],
    ["Duplicados eliminados", String(counts.duplicatesRemoved)],
    ["Excluidos en pre-cribado (automático)", String(counts.automationExcluded)],
    ["Excluidos en pre-cribado (otros motivos)", String(counts.otherReasonsExcluded)],
    ["Registros cribados", String(counts.recordsScreened)],
    ["Excluidos en cribado 1 (título/resumen)", String(counts.screening1Excluded)],
    ["Informes buscados para recuperación", String(counts.reportsSoughtForRetrieval)],
    ["Informes no recuperados", String(counts.reportsNotRetrieved)],
    ["Informes evaluados para elegibilidad", String(counts.reportsAssessedForEligibility)],
    ["Informes excluidos (cribado 2)", String(counts.screening2ExcludedTotal)],
    ["Estudios incluidos en la revisión", String(counts.studiesIncluded)],
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [cell("Métrica", true), cell("n", true)],
      }),
      ...rows.map(([label, value]) => new TableRow({ children: [cell(label), cell(value)] })),
    ],
  });
}

function includedStudiesTable(included: any[]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [cell("Título", true), cell("Autores", true), cell("Año", true), cell("Base de datos", true)] }),
      ...included.map(
        (r) => new TableRow({ children: [cell(r.title), cell(r.authors ?? ""), cell(r.year ? String(r.year) : ""), cell(r.database?.name ?? "")] })
      ),
    ],
  });
}

function cell(text: string, header = false) {
  return new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text, bold: header })] })],
  });
}
