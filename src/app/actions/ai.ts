"use server";

// ============================================================================
// Acciones de asistencia por IA (DeepSeek), una por etapa.
//
// Regla de oro de todas las funciones de este archivo: NUNCA escriben
// directamente sobre una tabla de decisión (screening1_decisions,
// quality_responses, extraction_values, record_themes, report_sections...).
// Solo calculan una sugerencia, la guardan en `ai_suggestions` para dejar
// constancia de que la propuso la IA (y cuándo, con qué modelo), y devuelven
// esa sugerencia al componente de cliente para que el revisor decida si la
// aplica — momento en el que se guarda con las mismas acciones normales que
// si la hubiera escrito a mano.
// ============================================================================

import { db } from "@/db/client";
import {
  records,
  protocols,
  researchQuestions,
  criteria,
  qualityCriteria,
  extractionFieldDefs,
  synthesisThemes,
  aiSuggestions,
  fullTextRetrievals,
  searchDatabases,
} from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { callAi, safeJsonParse, currentAiModel, isAiConfigured, AiNotConfiguredError } from "@/lib/ai";
import { parseQualityOptions } from "@/lib/quality";
import { getPrismaCounts } from "@/lib/prisma-counts";
import { generateMethodologyDraft, generateResultsDraft } from "@/app/actions/report";
import type { ReportSectionKey } from "@/types/domain";
import { revalidatePath } from "next/cache";

async function upsertSuggestion(input: {
  projectId: string;
  recordId: string;
  stage: string;
  targetKey?: string | null;
  value: string;
  reasoning?: string;
}) {
  const whereClause = input.targetKey
    ? and(eq(aiSuggestions.recordId, input.recordId), eq(aiSuggestions.stage, input.stage), eq(aiSuggestions.targetKey, input.targetKey))
    : and(eq(aiSuggestions.recordId, input.recordId), eq(aiSuggestions.stage, input.stage), isNull(aiSuggestions.targetKey));
  await db.delete(aiSuggestions).where(whereClause);
  await db.insert(aiSuggestions).values({
    projectId: input.projectId,
    recordId: input.recordId,
    stage: input.stage,
    targetKey: input.targetKey ?? null,
    value: input.value,
    reasoning: input.reasoning ?? "",
    model: currentAiModel(),
  });
}

// Nota: isAiConfigured() NO se reexporta desde aquí — un archivo "use server"
// solo puede exportar funciones async. Los componentes que necesiten saber si
// la IA está configurada deben importar isAiConfigured directamente desde
// "@/lib/ai".

// ----------------------------------------------------------------------------
// Cribado 1 (título / resumen)
// ----------------------------------------------------------------------------
export interface Screening1Suggestion {
  decision: "INCLUDE" | "EXCLUDE";
  reason: string;
}
// Next.js redacta el mensaje de cualquier error que se lance (throw) fuera de
// una Server Action en producción, así que estas funciones NUNCA lanzan: todo
// error se atrapa aquí mismo y se devuelve como campo `error` en el objeto de
// resultado, para que el mensaje amigable sí le llegue al usuario.
export interface Screening1SuggestionResult extends Partial<Screening1Suggestion> {
  error?: string;
}

export async function suggestScreening1(input: { projectId: string; recordId: string }): Promise<Screening1SuggestionResult> {
  try {
    const record = await db.query.records.findFirst({ where: eq(records.id, input.recordId) });
    if (!record) return { error: "Registro no encontrado." };
    const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, input.projectId) });
    const [rqs, allCriteria] = await Promise.all([
      protocol ? db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id) }) : Promise.resolve([]),
      protocol ? db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }) : Promise.resolve([]),
    ]);
    const inclusion = allCriteria.filter((c) => c.type === "INCLUSION").map((c) => c.text);
    const exclusion = allCriteria.filter((c) => c.type === "EXCLUSION").map((c) => c.text);

    const system = `Eres un asistente de revisión sistemática de literatura (metodología PRISMA 2020). Tu única tarea es sugerir si un registro debe incluirse o excluirse en el cribado por título y resumen (fase 1), aplicando estrictamente los criterios de inclusión/exclusión del protocolo. No decides por el investigador: solo propones una sugerencia razonada que él confirmará o corregirá. Responde EXCLUSIVAMENTE en JSON con este formato exacto: {"decision": "INCLUDE" o "EXCLUDE", "reason": "motivo breve en español, citando el criterio aplicado"}.`;

    const user = `PROTOCOLO
Objetivo: ${protocol?.objective || "(no especificado)"}
Preguntas de investigación: ${rqs.map((r) => `${r.code}: ${r.text}`).join(" | ") || "(no especificadas)"}
Criterios de inclusión:
${inclusion.map((c) => `- ${c}`).join("\n") || "(ninguno definido)"}
Criterios de exclusión:
${exclusion.map((c) => `- ${c}`).join("\n") || "(ninguno definido)"}

REGISTRO A EVALUAR
Título: ${record.title}
Año: ${record.year ?? "s/f"}
Tipo de documento: ${record.docType || "s/d"}
Palabras clave: ${record.keywords || "s/d"}
Resumen: ${record.abstract || "(sin resumen disponible: evalúa solo con el título si es posible, o indica la incertidumbre en el motivo)"}`;

    const raw = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { json: true, maxTokens: 300 });
    const parsed = safeJsonParse<{ decision?: string; reason?: string }>(raw, {});
    const decision: "INCLUDE" | "EXCLUDE" = parsed.decision === "INCLUDE" ? "INCLUDE" : "EXCLUDE";
    const reason = parsed.reason || "(la IA no proporcionó un motivo)";

    await upsertSuggestion({ projectId: input.projectId, recordId: input.recordId, stage: "SCREENING1", value: decision, reasoning: reason });
    revalidatePath(`/project/${input.projectId}/screening1`);
    return { decision, reason };
  } catch (err: any) {
    return { error: err?.message ?? "Error al consultar la IA." };
  }
}

export async function suggestScreening1Batch(projectId: string, limit = 20): Promise<{ processed: number; errors: number; error?: string }> {
  if (!isAiConfigured()) return { processed: 0, errors: 0, error: new AiNotConfiguredError().message };
  const pending = await db.query.records.findMany({
    where: and(eq(records.projectId, projectId), eq(records.status, "SCREENING1_PENDING")),
    limit,
  });
  let processed = 0;
  let errors = 0;
  for (const r of pending) {
    const res = await suggestScreening1({ projectId, recordId: r.id });
    if (res.error) errors++;
    else processed++;
  }
  revalidatePath(`/project/${projectId}/screening1`);
  return { processed, errors };
}

// ----------------------------------------------------------------------------
// Cribado 2 (elegibilidad a texto completo + rúbrica de calidad)
// ----------------------------------------------------------------------------
export interface Screening2Suggestion {
  criteria: { criterionId: string; met: "YES" | "PARTIAL" | "NO"; note: string }[];
  quality: { criterionId: string; selectedLabel: string; score: number; reasoning: string }[];
  error?: string;
}

export async function suggestEligibilityAndQuality(input: { projectId: string; recordId: string }): Promise<Screening2Suggestion> {
  try {
  const record = await db.query.records.findFirst({ where: eq(records.id, input.recordId) });
  if (!record) return { criteria: [], quality: [], error: "Registro no encontrado." };
  const fullText = await db.query.fullTextRetrievals.findFirst({ where: eq(fullTextRetrievals.recordId, input.recordId) });
  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, input.projectId) });
  const protocolCriteria = protocol ? await db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }) : [];
  const qCriteria = await db.query.qualityCriteria.findMany({ where: eq(qualityCriteria.projectId, input.projectId) });

  const textAvailable = fullText?.fullTextContent?.trim();
  const source = textAvailable
    ? `Texto completo (pegado manualmente por el investigador):\n${textAvailable.slice(0, 6000)}`
    : `Solo hay resumen disponible (no se pegó texto completo en la etapa de recuperación):\n${record.abstract || "(sin resumen)"}`;

  const system = `Eres un asistente de revisión sistemática (PRISMA 2020) en la fase de cribado 2 (elegibilidad a texto completo y evaluación de calidad metodológica). No decides por el investigador, solo propones. Si el texto disponible es insuficiente para juzgar un criterio con certeza, dilo en la nota y elige la opción más conservadora (NO / la de menor puntaje). Responde EXCLUSIVAMENTE en JSON con este formato:
{"criteria": [{"id": "<id del criterio>", "met": "YES"|"PARTIAL"|"NO", "note": "motivo breve"}], "quality": [{"id": "<id del criterio de calidad>", "label": "<una de las opciones dadas, EXACTA>", "reasoning": "motivo breve"}]}`;

  const user = `ESTUDIO
Título: ${record.title}
Año: ${record.year ?? "s/f"}
${source}

CRITERIOS DE ELEGIBILIDAD A EVALUAR (usa el mismo "id"):
${protocolCriteria.map((c) => `- id="${c.id}" [${c.type}]: ${c.text}`).join("\n") || "(ninguno definido)"}

CRITERIOS DE CALIDAD METODOLÓGICA A EVALUAR (usa el mismo "id", "label" debe coincidir EXACTO con una de las opciones listadas):
${
    qCriteria
      .map((c) => `- id="${c.id}" [${c.category}]: ${c.text} (opciones: ${parseQualityOptions(c.options ?? "[]").map((o) => o.label).join(" | ")})`)
      .join("\n") || "(ninguno definido)"
  }`;

  const raw = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { json: true, maxTokens: 1200 });
  const parsed = safeJsonParse<{ criteria?: { id: string; met?: string; note?: string }[]; quality?: { id: string; label?: string; reasoning?: string }[] }>(raw, {});

  const criteriaOut = (parsed.criteria ?? [])
    .filter((c) => protocolCriteria.some((pc) => pc.id === c.id))
    .map((c) => ({
      criterionId: c.id,
      met: (["YES", "PARTIAL", "NO"].includes(c.met ?? "") ? c.met : "NO") as "YES" | "PARTIAL" | "NO",
      note: c.note || "",
    }));

  const qualityOut: Screening2Suggestion["quality"] = [];
  for (const q of parsed.quality ?? []) {
    const crit = qCriteria.find((qc) => qc.id === q.id);
    if (!crit) continue;
    const opts = parseQualityOptions(crit.options ?? "[]");
    const match = opts.find((o) => o.label === q.label) ?? opts[0];
    if (!match) continue;
    qualityOut.push({ criterionId: q.id, selectedLabel: match.label, score: match.score, reasoning: q.reasoning || "" });
  }

  await Promise.all([
    ...criteriaOut.map((c) =>
      upsertSuggestion({ projectId: input.projectId, recordId: input.recordId, stage: "ELIGIBILITY_CRITERIA", targetKey: c.criterionId, value: c.met, reasoning: c.note })
    ),
    ...qualityOut.map((q) =>
      upsertSuggestion({ projectId: input.projectId, recordId: input.recordId, stage: "QUALITY_RUBRIC", targetKey: q.criterionId, value: q.selectedLabel, reasoning: q.reasoning })
    ),
  ]);

  revalidatePath(`/project/${input.projectId}/screening2`);
  return { criteria: criteriaOut, quality: qualityOut };
  } catch (err: any) {
    return { criteria: [], quality: [], error: err?.message ?? "Error al consultar la IA." };
  }
}

// ----------------------------------------------------------------------------
// Extracción de datos
// ----------------------------------------------------------------------------
export interface ExtractionSuggestion {
  fieldDefId: string;
  value: string;
}
export interface ExtractionSuggestionResult {
  suggestions: ExtractionSuggestion[];
  error?: string;
}

export async function suggestExtraction(input: { projectId: string; recordId: string }): Promise<ExtractionSuggestionResult> {
  try {
  const record = await db.query.records.findFirst({ where: eq(records.id, input.recordId) });
  if (!record) return { suggestions: [], error: "Registro no encontrado." };
  const fullText = await db.query.fullTextRetrievals.findFirst({ where: eq(fullTextRetrievals.recordId, input.recordId) });
  const fields = await db.query.extractionFieldDefs.findMany({ where: eq(extractionFieldDefs.projectId, input.projectId) });
  if (fields.length === 0) return { suggestions: [] };

  const textAvailable = fullText?.fullTextContent?.trim();
  const source = textAvailable
    ? `Texto completo (pegado manualmente por el investigador):\n${textAvailable.slice(0, 8000)}`
    : `Solo hay resumen disponible (no se pegó texto completo en la etapa de recuperación):\n${record.abstract || "(sin resumen)"}`;

  const system = `Eres un asistente de extracción de datos para una revisión sistemática de literatura (PRISMA 2020). Extrae SOLO información que esté explícitamente presente en el texto dado; si un campo no se menciona, responde con cadena vacía "" para ese campo — nunca inventes datos ni los deduzcas de conocimiento externo. Responde EXCLUSIVAMENTE en JSON: {"campos": [{"id": "<id del campo>", "valor": "<texto extraído o vacío>"}]}`;

  const user = `ESTUDIO
Título: ${record.title}
Autores: ${record.authors || "s/d"}
Año: ${record.year ?? "s/f"}
${source}

CAMPOS A EXTRAER (usa el mismo "id"):
${fields
    .map((f) => `- id="${f.id}" "${f.label}" (tipo: ${f.fieldType}${f.fieldType === "SELECT" ? `, opciones: ${JSON.parse(f.options || "[]").join(" | ")}` : ""})`)
    .join("\n")}`;

  const raw = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { json: true, maxTokens: 1200 });
  const parsed = safeJsonParse<{ campos?: { id: string; valor?: string }[] }>(raw, {});

  const out: ExtractionSuggestion[] = [];
  for (const c of parsed.campos ?? []) {
    const field = fields.find((f) => f.id === c.id);
    if (!field) continue;
    const value = (c.valor ?? "").toString();
    out.push({ fieldDefId: field.id, value });
    await upsertSuggestion({ projectId: input.projectId, recordId: input.recordId, stage: "EXTRACTION", targetKey: field.id, value });
  }
  return { suggestions: out };
  } catch (err: any) {
    return { suggestions: [], error: err?.message ?? "Error al consultar la IA." };
  }
}

// ----------------------------------------------------------------------------
// Síntesis — asignación de categorías temáticas
// ----------------------------------------------------------------------------
export interface SynthesisThemeSuggestion {
  themeId: string;
  reasoning: string;
}
export interface SynthesisThemeSuggestionResult {
  suggestions: SynthesisThemeSuggestion[];
  error?: string;
}

export async function suggestSynthesisThemes(input: { projectId: string; recordId: string }): Promise<SynthesisThemeSuggestionResult> {
  try {
  const record = await db.query.records.findFirst({ where: eq(records.id, input.recordId) });
  if (!record) return { suggestions: [], error: "Registro no encontrado." };
  const themes = await db.query.synthesisThemes.findMany({ where: eq(synthesisThemes.projectId, input.projectId) });
  if (themes.length === 0) return { suggestions: [] };

  const system = `Eres un asistente de síntesis cualitativa para una revisión sistemática. Dado un estudio y una lista de categorías temáticas ya definidas por el investigador, sugiere a cuáles categorías pertenece este estudio (puede ser ninguna, una o varias). No inventes categorías nuevas. Responde EXCLUSIVAMENTE en JSON: {"temas": [{"id": "<id del tema>", "motivo": "frase breve"}]} — incluye solo los temas que SÍ aplican.`;

  const user = `ESTUDIO
Título: ${record.title}
Resumen: ${record.abstract || "(sin resumen disponible)"}

CATEGORÍAS TEMÁTICAS DISPONIBLES (usa el mismo "id"):
${themes.map((t) => `- id="${t.id}" "${t.name}"${t.description ? `: ${t.description}` : ""}`).join("\n")}`;

  const raw = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { json: true, maxTokens: 500 });
  const parsed = safeJsonParse<{ temas?: { id: string; motivo?: string }[] }>(raw, {});

  const out: SynthesisThemeSuggestion[] = [];
  for (const t of parsed.temas ?? []) {
    const theme = themes.find((th) => th.id === t.id);
    if (!theme) continue;
    out.push({ themeId: theme.id, reasoning: t.motivo || "" });
    await upsertSuggestion({ projectId: input.projectId, recordId: input.recordId, stage: "SYNTHESIS_THEME", targetKey: theme.id, value: "yes", reasoning: t.motivo || "" });
  }
  return { suggestions: out };
  } catch (err: any) {
    return { suggestions: [], error: err?.message ?? "Error al consultar la IA." };
  }
}

// ----------------------------------------------------------------------------
// Informe final — borrador de secciones con IA
// ----------------------------------------------------------------------------
export interface SectionDraftResult {
  content: string;
  usedAi: boolean;
  error?: string;
}

const SECTION_INSTRUCTIONS: Record<ReportSectionKey, string> = {
  INTRODUCTION:
    "la INTRODUCCIÓN Y JUSTIFICACIÓN de la revisión: por qué es relevante el tema, qué vacío de conocimiento aborda y qué aporta esta revisión sistemática.",
  METHODOLOGY:
    "la METODOLOGÍA: resume el protocolo, las bases de datos consultadas, los criterios de inclusión/exclusión y el proceso de cribado en dos fases siguiendo PRISMA 2020.",
  RESULTS:
    "los RESULTADOS: describe el proceso de selección usando las cifras del diagrama PRISMA dadas, y caracteriza brevemente el conjunto final de estudios incluidos (periodo, distribución temática).",
  DISCUSSION:
    "la DISCUSIÓN: interpreta los hallazgos principales agrupados por las categorías temáticas dadas y su relación con las preguntas de investigación del protocolo. No inventes hallazgos específicos de estudios individuales que no estén en el contexto — mantente en un nivel de síntesis general del campo.",
  LIMITATIONS:
    "las LIMITACIONES del estudio: menciona los informes no recuperados, el alcance de las bases de datos usadas y las restricciones de un proceso de cribado con un solo revisor (sin resolución de conflictos entre revisores independientes).",
  CONCLUSIONS:
    "las CONCLUSIONES: cierre breve que retoma el objetivo y las preguntas de investigación, y qué responde la revisión a partir de lo encontrado.",
};

export async function generateSectionDraft(projectId: string, sectionKey: ReportSectionKey): Promise<SectionDraftResult> {
  if (!isAiConfigured()) {
    if (sectionKey === "METHODOLOGY") return { content: await generateMethodologyDraft(projectId), usedAi: false };
    if (sectionKey === "RESULTS") return { content: await generateResultsDraft(projectId), usedAi: false };
    return {
      content: "",
      usedAi: false,
      error: "Configura DEEPSEEK_API_KEY en el archivo .env para generar esta sección con IA (no tiene plantilla automática sin IA).",
    };
  }

  try {
    const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
    const [rqs, allCriteria, counts, included, themes] = await Promise.all([
      protocol ? db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id) }) : Promise.resolve([]),
      protocol ? db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }) : Promise.resolve([]),
      getPrismaCounts(projectId),
      db.query.records.findMany({ where: and(eq(records.projectId, projectId), eq(records.status, "INCLUDED_FINAL")) }),
      db.query.synthesisThemes.findMany({ where: eq(synthesisThemes.projectId, projectId), with: { records: true } }),
    ]);

    const inclusion = allCriteria.filter((c) => c.type === "INCLUSION").map((c) => c.text);
    const exclusion = allCriteria.filter((c) => c.type === "EXCLUSION").map((c) => c.text);
    const years = included.map((r) => r.year).filter((y): y is number => !!y);
    const minYear = years.length ? Math.min(...years) : null;
    const maxYear = years.length ? Math.max(...years) : null;

    const system = `Eres un asistente académico que ayuda a redactar el informe de una revisión sistemática de literatura siguiendo PRISMA 2020. Escribe en español, en tono académico, en prosa corrida (sin viñetas ni listas numeradas), basándote ESTRICTAMENTE en los datos proporcionados. No inventes cifras, estudios ni hallazgos que no estén en el contexto. Si falta información para alguna afirmación, formúlala en términos generales o dilo explícitamente. Devuelve solo el texto de la sección, sin título ni encabezado.`;

    const user = `Redacta ${SECTION_INSTRUCTIONS[sectionKey]}

CONTEXTO DEL PROYECTO
Objetivo: ${protocol?.objective || "(no especificado)"}
Justificación registrada: ${protocol?.background || "(no especificada)"}
Preguntas de investigación: ${rqs.map((r) => `${r.code}: ${r.text}`).join(" | ") || "(no especificadas)"}
Periodo del protocolo: ${protocol?.yearFrom ?? "s/f"}–${protocol?.yearTo ?? "actualidad"}
Criterios de inclusión: ${inclusion.join("; ") || "(ninguno)"}
Criterios de exclusión: ${exclusion.join("; ") || "(ninguno)"}

CIFRAS DEL DIAGRAMA PRISMA
Identificados: ${counts.totalIdentified} | Duplicados eliminados: ${counts.duplicatesRemoved} | Excluidos en pre-cribado: ${counts.automationExcluded + counts.otherReasonsExcluded}
Cribados (título/resumen): ${counts.recordsScreened} | Excluidos en cribado 1: ${counts.screening1Excluded}
Buscados a texto completo: ${counts.reportsSoughtForRetrieval} | No recuperados: ${counts.reportsNotRetrieved}
Evaluados a texto completo: ${counts.reportsAssessedForEligibility} | Excluidos en cribado 2: ${counts.screening2ExcludedTotal}
Incluidos finalmente: ${counts.studiesIncluded}
Motivos de exclusión en cribado 2: ${counts.screening2ExclusionReasons.map((r) => `${r.reason} (n=${r.count})`).join("; ") || "(no registrados)"}

ESTUDIOS INCLUIDOS
Rango de años: ${minYear ?? "s/f"}–${maxYear ?? "s/f"}
Total: ${included.length} estudios

CATEGORÍAS TEMÁTICAS DE SÍNTESIS
${themes.map((t) => `- ${t.name} (${t.records.length} estudios)${t.description ? `: ${t.description}` : ""}`).join("\n") || "(no se han definido categorías temáticas todavía)"}`;

    const draft = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 900, temperature: 0.4 });
    return { content: draft.trim(), usedAi: true };
  } catch (err: any) {
    if (sectionKey === "METHODOLOGY") return { content: await generateMethodologyDraft(projectId), usedAi: false, error: err?.message };
    if (sectionKey === "RESULTS") return { content: await generateResultsDraft(projectId), usedAi: false, error: err?.message };
    return { content: "", usedAi: false, error: err?.message ?? String(err) };
  }
}

// ----------------------------------------------------------------------------
// Protocolo — generador de protocolo de búsqueda ("PROTOCOLOGO")
//
// A diferencia de las funciones anteriores (que sugieren decisiones sobre un
// registro puntual), esta genera un borrador de PROTOCOLO COMPLETO para
// cualquier tema de investigación que indique el usuario: objetivo,
// justificación, preguntas de investigación, criterios de inclusión/exclusión
// y ecuaciones de búsqueda booleanas adaptadas a la sintaxis de cada base de
// datos académica. El borrador se muestra en el cliente para que el
// investigador lo revise y edite libremente; solo se escribe en las tablas
// reales del protocolo cuando el investigador confirma con "Aplicar al
// protocolo" (applyProtocolDraft). No usa la tabla ai_suggestions porque esa
// tabla está pensada para sugerencias ligadas a un registro (`recordId`
// obligatorio) y el protocolo no es un registro — la trazabilidad aquí es la
// propia revisión humana del borrador antes de aplicarlo, igual que ya ocurre
// con el resto de esta etapa (updateProtocol, addCriterion, etc., que también
// escriben directo porque el propio investigador es quien los llena).
// ----------------------------------------------------------------------------
export interface ProtocolDraftDatabase {
  name: string;
  searchString: string;
  notes: string;
}
export interface ProtocolDraftRQ {
  code: string;
  text: string;
}
export interface ProtocolDraft {
  objective: string;
  background: string;
  yearFrom: number | null;
  yearTo: number | null;
  researchQuestions: ProtocolDraftRQ[];
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  databases: ProtocolDraftDatabase[];
}
export interface ProtocolDraftResult {
  draft?: ProtocolDraft;
  error?: string;
}

const PROTOCOL_DATABASES: { name: string; hint: string }[] = [
  { name: "Scopus", hint: "Usa el campo TITLE-ABS-KEY(...) de Scopus." },
  { name: "Web of Science", hint: "Usa el campo TS=(...) (Topic) de Web of Science." },
  { name: "Dimensions", hint: "Dimensions no exige operadores de campo estrictos: usa una cadena booleana clara sin etiquetas de campo." },
  {
    name: "SciELO",
    hint: "SciELO tiene soporte limitado de operadores anidados: usa una cadena booleana simple (evita paréntesis muy anidados) e incluye también términos equivalentes en español y/o portugués, porque es una base predominantemente latinoamericana.",
  },
  {
    name: "Redalyc",
    hint: "Al igual que SciELO, Redalyc funciona mejor con una cadena booleana simple; incluye términos en español.",
  },
  {
    name: "EBSCO / ProQuest",
    hint: "Usa los campos TI (título), AB (resumen) y SU (materia), p. ej. TI(\"término\") OR AB(\"término\").",
  },
  {
    name: "Otros (Google Scholar / genérico)",
    hint: "Cadena genérica simple, sin operadores de campo avanzados, compatible con buscadores académicos generales.",
  },
];

export async function generateProtocolDraft(input: { projectId: string; topic: string; extra?: string }): Promise<ProtocolDraftResult> {
  if (!isAiConfigured()) return { error: new AiNotConfiguredError().message };
  const topic = (input.topic || "").trim();
  if (!topic) return { error: "Indica el tema de investigación." };

  try {
    const currentYear = new Date().getFullYear();
    const system = `Eres un especialista senior en revisiones sistemáticas de literatura (metodología PRISMA 2020) con dominio avanzado de estrategias de búsqueda bibliométrica en bases de datos académicas. Se te dará un tema de investigación — de CUALQUIER disciplina — y debes generar un protocolo de búsqueda completo, riguroso y profesional, listo para que el investigador lo revise y ajuste antes de aplicarlo. Construye las ecuaciones de búsqueda por bloques de concepto (estilo PICO/SPIDER: sinónimos combinados con OR dentro de cada concepto entre comillas cuando sea una frase, y los bloques de concepto combinados con AND), y adapta la sintaxis EXACTA de cada ecuación a la base de datos correspondiente según las instrucciones dadas para cada una. Responde EXCLUSIVAMENTE con un objeto JSON, sin texto adicional, con este formato exacto:
{
  "objective": "objetivo de la revisión, 2-3 frases, en español",
  "background": "justificación y antecedentes, 2-4 frases, en español",
  "yearFrom": <año entero>,
  "yearTo": <año entero>,
  "researchQuestions": [{"code": "RQ1", "text": "..."}],
  "inclusionCriteria": ["..."],
  "exclusionCriteria": ["..."],
  "databases": [{"name": "<nombre EXACTO tal como se indica>", "searchString": "<ecuación booleana adaptada a esa base>", "notes": "<nota breve de sintaxis/adaptación>"}]
}
Genera entre 3 y 5 preguntas de investigación, entre 4 y 6 criterios de inclusión y entre 4 y 6 de exclusión, y una entrada en "databases" por CADA base de datos listada en el mensaje del usuario, en el mismo orden y con el mismo "name".`;

    const user = `TEMA DE INVESTIGACIÓN: ${topic}
${input.extra?.trim() ? `CONTEXTO / ENFOQUE ADICIONAL INDICADO POR EL INVESTIGADOR: ${input.extra.trim()}` : ""}

BASES DE DATOS A CUBRIR (una entrada de "databases" por cada una, EXACTAMENTE en este orden y con este "name"):
${PROTOCOL_DATABASES.map((d, i) => `${i + 1}. "${d.name}" — ${d.hint}`).join("\n")}

El año actual es ${currentYear}. Si el tema no exige otra cosa, usa como periodo razonable los últimos 10 años hasta ${currentYear}.`;

    const raw = await callAi([{ role: "system", content: system }, { role: "user", content: user }], { json: true, maxTokens: 2600, temperature: 0.3 });
    const parsed = safeJsonParse<Partial<ProtocolDraft>>(raw, {});

    const draft: ProtocolDraft = {
      objective: parsed.objective ? String(parsed.objective) : "",
      background: parsed.background ? String(parsed.background) : "",
      yearFrom: typeof parsed.yearFrom === "number" ? parsed.yearFrom : null,
      yearTo: typeof parsed.yearTo === "number" ? parsed.yearTo : null,
      researchQuestions: Array.isArray(parsed.researchQuestions)
        ? parsed.researchQuestions
            .filter((r): r is ProtocolDraftRQ => Boolean(r && (r as any).text))
            .map((r, i) => ({ code: r.code ? String(r.code) : `RQ${i + 1}`, text: String(r.text) }))
        : [],
      inclusionCriteria: Array.isArray(parsed.inclusionCriteria) ? parsed.inclusionCriteria.filter(Boolean).map(String) : [],
      exclusionCriteria: Array.isArray(parsed.exclusionCriteria) ? parsed.exclusionCriteria.filter(Boolean).map(String) : [],
      databases: Array.isArray(parsed.databases)
        ? parsed.databases
            .filter((d): d is ProtocolDraftDatabase => Boolean(d && (d as any).name))
            .map((d) => ({ name: String(d.name), searchString: d.searchString ? String(d.searchString) : "", notes: d.notes ? String(d.notes) : "" }))
        : [],
    };

    if (!draft.objective && draft.researchQuestions.length === 0 && draft.databases.length === 0) {
      return { error: "La IA no devolvió un protocolo interpretable. Intenta de nuevo o reformula el tema de investigación." };
    }

    return { draft };
  } catch (err: any) {
    return { error: err?.message ?? "Error al consultar la IA." };
  }
}

export interface ApplyProtocolDraftResult {
  applied: boolean;
  error?: string;
}

export async function applyProtocolDraft(input: { projectId: string; draft: ProtocolDraft }): Promise<ApplyProtocolDraftResult> {
  try {
    const { projectId, draft } = input;
    const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
    if (!protocol) return { applied: false, error: "Protocolo no encontrado para este proyecto." };

    await db
      .update(protocols)
      .set({
        objective: draft.objective || protocol.objective,
        background: draft.background || protocol.background,
        yearFrom: draft.yearFrom ?? protocol.yearFrom,
        yearTo: draft.yearTo ?? protocol.yearTo,
        updatedAt: new Date(),
      })
      .where(eq(protocols.id, protocol.id));

    const [existingRqs, existingCriteria, existingDbs] = await Promise.all([
      db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id) }),
      db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id) }),
      db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId) }),
    ]);

    let rqOrder = existingRqs.length;
    for (const rq of draft.researchQuestions) {
      if (!rq.text?.trim()) continue;
      await db.insert(researchQuestions).values({ protocolId: protocol.id, code: rq.code || `RQ${rqOrder + 1}`, text: rq.text, order: rqOrder++ });
    }

    let critOrder = existingCriteria.length;
    for (const text of draft.inclusionCriteria) {
      if (!text?.trim()) continue;
      await db.insert(criteria).values({ protocolId: protocol.id, type: "INCLUSION", text, order: critOrder++ });
    }
    for (const text of draft.exclusionCriteria) {
      if (!text?.trim()) continue;
      await db.insert(criteria).values({ protocolId: protocol.id, type: "EXCLUSION", text, order: critOrder++ });
    }

    let dbOrder = existingDbs.length;
    for (const d of draft.databases) {
      if (!d.name?.trim()) continue;
      const match = existingDbs.find((e) => e.name.trim().toLowerCase() === d.name.trim().toLowerCase());
      if (match) {
        await db.update(searchDatabases).set({ searchString: d.searchString, notes: d.notes }).where(eq(searchDatabases.id, match.id));
      } else {
        await db.insert(searchDatabases).values({ projectId, name: d.name, searchString: d.searchString, notes: d.notes, order: dbOrder++ });
      }
    }

    revalidatePath(`/project/${projectId}/protocol`);
    revalidatePath(`/project/${projectId}/identification`);
    return { applied: true };
  } catch (err: any) {
    return { applied: false, error: err?.message ?? "Error al aplicar el protocolo." };
  }
}
