// ============================================================================
// Seed script — loads the reviewer's real dataset (seed-data/RSL_3.xlsx) as a
// demo project so every stage of the pipeline can be explored with real data
// on first run. Run with `npm run seed`.
//
// The mapping below was reverse-engineered from the actual workbook:
//  - "Verificación" (393 rows) = the screened pool (title/abstract phase),
//    already deduplicated and pre-filtered upstream in each database's UI.
//  - "¿Candidato a ser leído a texto completo?" SI/NO = the phase 1 decision
//    (112 SI / 281 NO).
//  - "Selección" (112 rows) = exactly the 112 phase-1-included candidates,
//    all successfully retrieved in full text, each with the reviewer's
//    6-question quality rubric answered (2 thematic + 4 methodological).
//  - "Documento seleccionado para el estudio?" SELECCIONADO/NO SELECCIONADO
//    is the phase 2 decision (83 SELECCIONADO / 29 NO SELECCIONADO), which
//    matches the 83 rows in "Artículos_final" exactly.
// ============================================================================
import path from "path";
import * as XLSX from "xlsx";
import { db, sqlite } from "./client";
import {
  projects,
  protocols,
  researchQuestions,
  criteria,
  searchDatabases,
  records,
  prescreenFilterSteps,
  screening1Decisions,
  fullTextRetrievals,
  qualityCriteria,
  qualityResponses,
  screening2Decisions,
  extractionFieldDefs,
  synthesisThemes,
  recordThemes,
  reportSections,
} from "./schema";
import { eq } from "drizzle-orm";
import { recomputeRecordStatus } from "@/lib/status";
import { generateMethodologyDraft, generateResultsDraft } from "@/app/actions/report";

const DEMO_PROJECT_NAME = "Inteligencia de mercado y exportación (demo)";
const XLSX_PATH = path.join(process.cwd(), "seed-data", "RSL_3.xlsx");

function scoreOf(raw: unknown): number {
  const v = String(raw ?? "").trim().toUpperCase();
  if (v === "SI") return 1;
  if (v === "PARCIAL") return 0.5;
  if (v === "NO") return 0;
  return 0;
}

async function main() {
  console.log("Reading", XLSX_PATH);
  const wb = XLSX.readFile(XLSX_PATH);
  const verificacion = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets["Verificación"], { defval: "" });
  const seleccion = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets["Selección"], { defval: "" });

  const selectionByTitle = new Map(seleccion.map((r) => [String(r["Title"]).trim().toLowerCase(), r]));

  // --- Clean up any previous run of the demo project (idempotent seeding) ---
  const existing = await db.query.projects.findFirst({ where: eq(projects.name, DEMO_PROJECT_NAME) });
  if (existing) {
    console.log("Removing previous demo project...");
    await db.delete(projects).where(eq(projects.id, existing.id));
  }

  // --- Project + protocol ---
  const [project] = await db
    .insert(projects)
    .values({
      name: DEMO_PROJECT_NAME,
      titleEs:
        "La exploración del uso de la inteligencia de mercados para la comercialización de productos agrícolas con el mercado exterior desde la perspectiva del análisis bibliométrico con prisma",
      titleEn:
        "Exploring the use of market intelligence for the commercialization of agricultural products in foreign markets from the perspective of bibliometric analysis with a prism",
    })
    .returning();

  const [protocol] = await db
    .insert(protocols)
    .values({
      projectId: project.id,
      objective:
        "Analizar el uso de la inteligencia de mercado en la comercialización de productos agrícolas hacia mercados exteriores, caracterizando el campo mediante análisis bibliométrico.",
      background:
        "Proyecto de demostración cargado automáticamente a partir de un caso real de revisión sistemática sobre inteligencia de mercado y desempeño exportador, para mostrar el sistema funcionando de punta a punta con datos reales.",
      yearFrom: 1999,
      yearTo: 2024,
    })
    .returning();

  await db.insert(researchQuestions).values({
    protocolId: protocol.id,
    code: "RQ1",
    text: "¿En qué medida la implementación de inteligencia de mercado por parte de empresas exportadoras agrícolas ha sido efectiva para mejorar su competitividad en mercados internacionales?",
    order: 0,
  });

  const inclusionCriteria = [
    "Estudios publicados entre 1999 y 2024.",
    "Artículos científicos revisados por pares (research articles).",
    "Estudios cuyo objetivo esté centrado en la inteligencia de mercado y su vínculo con la comercialización o el desempeño exportador.",
  ];
  const exclusionCriteria = [
    "Actas de congresos, capítulos de libro, notas editoriales y artículos de revisión.",
    "Estudios fuera del rango temporal 1999-2024.",
    "Estudios en campos de investigación no pertinentes (p. ej. Ciencia de los Materiales, Ingeniería Química, Física, Medicina).",
  ];
  for (const [i, text] of inclusionCriteria.entries()) {
    await db.insert(criteria).values({ protocolId: protocol.id, type: "INCLUSION", text, order: i });
  }
  for (const [i, text] of exclusionCriteria.entries()) {
    await db.insert(criteria).values({ protocolId: protocol.id, type: "EXCLUSION", text, order: i });
  }

  // --- Search databases (recordsReported = the real search yield logged by the reviewer) ---
  const dbDefs = [
    { name: "Scopus", recordsReported: 99, searchString: '("market intelligence" OR "competitive intelligence") AND (export* OR "foreign market*" OR commerciali#ation)' },
    { name: "Dimensions", recordsReported: 39680, searchString: '"market intelligence" AND (export OR "international market")' },
    { name: "Web of Science", recordsReported: 188, searchString: 'TS=("market intelligence" AND (export* OR "foreign market*"))' },
  ];
  const dbByName = new Map<string, string>();
  for (const [i, d] of dbDefs.entries()) {
    const [row] = await db
      .insert(searchDatabases)
      .values({ projectId: project.id, name: d.name, recordsReported: d.recordsReported, searchString: d.searchString, order: i, notes: "Cadena de búsqueda reconstruida a modo de ejemplo." })
      .returning();
    dbByName.set(d.name, row.id);
  }

  // --- Documentary prescreen filter log (applied upstream, in each database's own UI, before export) ---
  const historicalSteps: { db: string; label: string; before: number; after: number; excluded: number; comment: string }[] = [
    { db: "Scopus", label: "Registros iniciales de la búsqueda", before: 99, after: 99, excluded: 0, comment: "Totalidad de documentos recuperados en la búsqueda inicial en Scopus." },
    { db: "Scopus", label: "Filtro por periodo (1999-2024)", before: 99, after: 95, excluded: 4, comment: "Se excluyeron publicaciones fuera del período 1999-2024." },
    { db: "Scopus", label: "Filtro por tipo de documento", before: 95, after: 80, excluded: 15, comment: "Se excluyeron actas de congresos, artículos de revisión, capítulos de libro, notas y libros." },
    { db: "Scopus", label: "Filtro por campos de investigación", before: 80, after: 46, excluded: 34, comment: "Se excluyeron campos no pertinentes: Ciencia de los Materiales, Ingeniería Química, Ciencias Agrícolas y Biológicas, Ingeniería general, Ciencias de la Tierra y Planetarias, Física, Astronomía y Medicina." },
    { db: "Dimensions", label: "Registros iniciales de la búsqueda", before: 39680, after: 39680, excluded: 0, comment: "Totalidad de publicaciones resultantes de la búsqueda general en Dimensions AI." },
    { db: "Dimensions", label: "Filtro por periodo (1899-2024)", before: 39680, after: 37632, excluded: 2048, comment: "Filtro temporal para delimitar publicaciones entre 1899 y 2024." },
    { db: "Dimensions", label: "Filtro por tipo de documento", before: 37632, after: 20514, excluded: 17118, comment: "Se excluyeron capítulos de libro, monografías, actas de conferencias, procedimientos y preprints." },
    { db: "Dimensions", label: "Filtro por ODS", before: 20514, after: 18498, excluded: 2016, comment: "Se excluyeron artículos asociados a ODS no pertinentes (ODS 3, 4, 7, 10, 11, 13, 16)." },
    { db: "Dimensions", label: "Filtro por campos de investigación / revista", before: 18498, after: 1387, excluded: 17111, comment: "Se descartaron revistas fuera de los índices de calidad considerados para la revisión." },
    { db: "Web of Science", label: "Registros iniciales de la búsqueda", before: 188, after: 188, excluded: 0, comment: "Totalidad de registros obtenidos en la búsqueda inicial en WoS." },
    { db: "Web of Science", label: "Filtro por periodo (1976-2024)", before: 188, after: 176, excluded: 12, comment: "Se excluyeron publicaciones fuera del marco temporal definido." },
    { db: "Web of Science", label: "Filtro por tipo de documento", before: 176, after: 108, excluded: 68, comment: "Se excluyeron actas de reuniones, artículos de revisión y artículos de acceso anticipado." },
    { db: "Web of Science", label: "Filtro por campos de investigación", before: 108, after: 37, excluded: 71, comment: "Se excluyeron campos no directamente relevantes para el estudio (Transporte, Farmacología, Educación, Psicología, entre otros)." },
  ];
  for (const [i, s] of historicalSteps.entries()) {
    await db.insert(prescreenFilterSteps).values({
      projectId: project.id,
      databaseId: dbByName.get(s.db),
      order: i,
      label: `[Histórico — aplicado en ${s.db}] ${s.label}`,
      type: "MANUAL",
      comment: s.comment,
      articlesBefore: s.before,
      articlesAfter: s.after,
      excludedCount: s.excluded,
      appliedAt: new Date(),
    });
  }

  // --- Import the 393 screened records with their real metadata ---
  console.log(`Importing ${verificacion.length} records...`);
  let s1IncludeCount = 0;
  let s2SelectedCount = 0;
  for (const row of verificacion) {
    const dbName = String(row["Base de datos"] || "").trim();
    const databaseId = dbByName.get(dbName) ?? dbByName.get("Scopus")!;
    const yearRaw = String(row["Year"] || "").match(/\d{4}/)?.[0];

    const [record] = await db
      .insert(records)
      .values({
        projectId: project.id,
        databaseId,
        title: String(row["Title"] || "").trim(),
        authors: String(row["Authors"] || ""),
        year: yearRaw ? Number(yearRaw) : null,
        journal: String(row["Journal"] || ""),
        abstract: String(row["Abstract"] || ""),
        keywords: String(row["Keywords"] || ""),
        doi: String(row["DOI"] || ""),
        docType: String(row["Document Type"] || ""),
        language: String(row["Language"] || ""),
        countryOfStudy: String(row["Country of study"] || ""),
        openAccess: String(row["Open Access"] || ""),
        publisher: String(row["Publisher/Editorial"] || ""),
        url: String(row["Link"] || ""),
        status: "IDENTIFIED",
      })
      .returning();

    const candidato = String(row["¿Candidato a ser leído a texto completo?"] || "").trim().toUpperCase() === "SI";
    const abstractRead = String(row["¿Resumen leído?"] || "").trim().toUpperCase() === "SI";
    const pdfAvailable = String(row["¿PDF Descargado?"] || "").trim().toUpperCase() === "SI";

    await db.insert(screening1Decisions).values({
      recordId: record.id,
      abstractRead,
      pdfAvailable,
      fullTextCandidate: candidato,
      decision: candidato ? "INCLUDE" : "EXCLUDE",
      exclusionReason: candidato ? "" : "No calificó como candidato a texto completo tras la lectura del título y resumen.",
      decidedAt: new Date(),
    });
    if (candidato) s1IncludeCount++;

    if (candidato) {
      await db.insert(fullTextRetrievals).values({
        recordId: record.id,
        retrieved: true,
        retrievedAt: new Date(),
      });

      const selRow = selectionByTitle.get(String(row["Title"]).trim().toLowerCase());
      if (selRow) {
        const decisionRaw = String(selRow["Documento seleccionado para el estudio? "] || "").trim().toUpperCase();
        const selected = decisionRaw === "SELECCIONADO";
        await db.insert(screening2Decisions).values({
          recordId: record.id,
          totalScore: 0, // filled in below once quality criteria exist
          decision: selected ? "SELECTED" : "EXCLUDED",
          exclusionReason: selected ? "" : "No superó el puntaje mínimo de pertinencia temática y calidad metodológica.",
          decidedAt: new Date(),
        });
        if (selected) s2SelectedCount++;
      }
    }

    await recomputeRecordStatus(record.id);
  }
  console.log(`Screening 1 → INCLUDE: ${s1IncludeCount}, Screening 2 → SELECTED: ${s2SelectedCount}`);

  // --- Quality rubric (reconstructed from the reviewer's own 6-question sheet) ---
  const qc1 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Temática",
    text: "¿Están los objetivos centrados en la inteligencia de mercado y comercialización?",
    weight: 0.6,
    order: 0,
  }).returning();
  const qc2 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Temática",
    text: "¿Se encuentra el vínculo entre la inteligencia de mercado y comercialización?",
    weight: 0.6,
    order: 1,
  }).returning();
  const qc3 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Metodológica",
    text: "¿El estudio fue diseñado para lograr estos objetivos?",
    weight: 0.4,
    order: 2,
    options: '[{"label":"SI","score":1},{"label":"NO","score":0}]',
  }).returning();
  const qc4 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Metodológica",
    text: "¿Se presentan datos empíricos que respaldan resultados?",
    weight: 0.4,
    order: 3,
    options: '[{"label":"SI","score":1},{"label":"NO","score":0}]',
  }).returning();
  const qc5 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Metodológica",
    text: "¿Las preguntas de investigación realizadas se resuelven adecuadamente?",
    weight: 0.4,
    order: 4,
    options: '[{"label":"SI","score":1},{"label":"NO","score":0}]',
  }).returning();
  const qc6 = await db.insert(qualityCriteria).values({
    projectId: project.id,
    category: "Evaluación Metodológica",
    text: "¿Los resultados tienen una discusión adecuada?",
    weight: 0.4,
    order: 5,
    options: '[{"label":"SI","score":1},{"label":"NO","score":0}]',
  }).returning();

  const q1Key = "1. ¿Están los objetivos centrados en la inteligencia artificial  y toma de decisiones gerenciales?";
  const q2Key = "2. ¿Se encuentra el vínculo entre la inteligencia artificial  y toma de decisiones gerenciales?";
  const q3Key = "3. ¿El estudio fue diseñado para lograr estos objetivos?";
  const q4Key = "4. ¿Se presentan datos empíricos que respaldan resultados?";
  const q5Key = "5. ¿Las preguntas de investigación realizadas se resuelven adecuadamente? \r\n";
  const q6Key = "6. ¿Los resultados tienen una discusión adecuada? \r\n";

  const allImported = await db.query.records.findMany({ where: eq(records.projectId, project.id) });
  for (const record of allImported) {
    const selRow = selectionByTitle.get(record.title.trim().toLowerCase());
    if (!selRow) continue;

    const answers: { def: typeof qc1[0]; key: string }[] = [
      { def: qc1[0], key: q1Key },
      { def: qc2[0], key: q2Key },
      { def: qc3[0], key: q3Key },
      { def: qc4[0], key: q4Key },
      { def: qc5[0], key: q5Key },
      { def: qc6[0], key: q6Key },
    ];
    let total = 0;
    const byCategory = new Map<string, number>();
    for (const { def, key } of answers) {
      const raw = String(selRow[key] ?? "").trim().toUpperCase();
      const score = scoreOf(raw);
      await db.insert(qualityResponses).values({ recordId: record.id, criterionId: def.id, selectedLabel: raw || "NO", score });
      byCategory.set(def.category, (byCategory.get(def.category) ?? 0) + score);
    }
    total = (byCategory.get("Evaluación Temática") ?? 0) * 0.6 + (byCategory.get("Evaluación Metodológica") ?? 0) * 0.4;
    total = Math.round(total * 100) / 100;
    await db.update(screening2Decisions).set({ totalScore: total }).where(eq(screening2Decisions.recordId, record.id));
  }

  // --- Extraction field placeholders (topic-specific, left empty for the user to fill in) ---
  const extractionFields = [
    { label: "Metodología", fieldType: "TEXT" },
    { label: "Tamaño de muestra", fieldType: "TEXT" },
    { label: "Resultados clave", fieldType: "LONGTEXT" },
    { label: "Limitaciones", fieldType: "LONGTEXT" },
  ];
  for (const [i, f] of extractionFields.entries()) {
    await db.insert(extractionFieldDefs).values({ projectId: project.id, key: f.label.toLowerCase().replace(/\s+/g, "_"), label: f.label, fieldType: f.fieldType, order: i });
  }

  // --- Synthesis themes with a light heuristic assignment ---
  const themeDefs = [
    { name: "Inteligencia de mercado y desempeño exportador", color: "#2a78d6", terms: ["export", "market intelligence"] },
    { name: "Orientación al mercado en PYMEs", color: "#1baf7a", terms: ["sme", "market orientation"] },
    { name: "Inteligencia competitiva e innovación", color: "#eda100", terms: ["competitive intelligence", "innovation"] },
  ];
  const includedRecords = await db.query.records.findMany({ where: eq(records.projectId, project.id) });
  for (const t of themeDefs) {
    const [theme] = await db.insert(synthesisThemes).values({ projectId: project.id, name: t.name, color: t.color }).returning();
    for (const r of includedRecords) {
      if (r.status !== "INCLUDED_FINAL") continue;
      const haystack = `${r.title} ${r.keywords}`.toLowerCase();
      if (t.terms.some((term) => haystack.includes(term))) {
        await db.insert(recordThemes).values({ recordId: r.id, themeId: theme.id }).onConflictDoNothing();
      }
    }
  }

  // --- Report sections ---
  await db.insert(reportSections).values([
    {
      projectId: project.id,
      key: "INTRODUCTION",
      content:
        "La inteligencia de mercado se ha consolidado como un recurso estratégico para las empresas que buscan expandirse hacia mercados internacionales. Esta revisión sistemática examina la evidencia disponible sobre su relación con el desempeño exportador, siguiendo la metodología PRISMA 2020 para garantizar la trazabilidad y reproducibilidad del proceso.",
    },
    {
      projectId: project.id,
      key: "DISCUSSION",
      content: "(Pendiente de redacción — completa esta sección a partir de los hallazgos de la síntesis.)",
    },
    {
      projectId: project.id,
      key: "LIMITATIONS",
      content:
        "Este proyecto se cargó como demostración a partir de datos reales de un proceso de revisión ya ejecutado; algunos motivos de exclusión específicos por artículo no quedaron documentados en el archivo original y se completaron con una redacción genérica.",
    },
    {
      projectId: project.id,
      key: "CONCLUSIONS",
      content: "(Pendiente de redacción — completa esta sección a partir de los hallazgos de la síntesis.)",
    },
  ]);

  const methodologyDraft = await generateMethodologyDraft(project.id);
  const resultsDraft = await generateResultsDraft(project.id);
  await db.insert(reportSections).values([
    { projectId: project.id, key: "METHODOLOGY", content: methodologyDraft },
    { projectId: project.id, key: "RESULTS", content: resultsDraft },
  ]);

  console.log("Seed complete. Project id:", project.id);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    sqlite.close();
  });
