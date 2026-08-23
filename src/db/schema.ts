// ============================================================================
// RSL PRISMA System - Drizzle schema (SQLite)
//
// Pipeline: Protocol -> Identification -> Deduplication -> Prescreening ->
// Screening 1 (title/abstract) -> Full-text retrieval -> Screening 2
// (full-text + quality) -> Extraction -> Synthesis/Bibliometrics -> PRISMA
// diagram -> Report.
//
// "Enum-like" text columns are constrained by TS unions in src/types/domain.ts
// (no native enum type is used here), see the comment above each such column.
// ============================================================================
import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";

const id = () => text("id").primaryKey().$defaultFn(() => createId());
const boolean = (name: string) => integer(name, { mode: "boolean" });
const timestamp = (name: string, _config?: { mode?: "date" }) => integer(name, { mode: "timestamp" });
const now = () => timestamp("created_at", { mode: "date" }).notNull().$defaultFn(() => new Date());
const updated = () => timestamp("updated_at", { mode: "date" }).notNull().$defaultFn(() => new Date());

// ----------------------------------------------------------------------------
export const projects = sqliteTable("projects", {
  id: id(),
  name: text("name").notNull(),
  titleEn: text("title_en").default(""),
  titleEs: text("title_es").default(""),
  createdAt: now(),
  updatedAt: updated(),
});

export const projectsRelations = relations(projects, ({ one, many }) => ({
  protocol: one(protocols, { fields: [projects.id], references: [protocols.projectId] }),
  databases: many(searchDatabases),
  records: many(records),
  duplicateCandidates: many(duplicateCandidates),
  prescreenSteps: many(prescreenFilterSteps),
  extractionFields: many(extractionFieldDefs),
  themes: many(synthesisThemes),
  synthesisNotes: many(synthesisNotes),
  qualityCriteria: many(qualityCriteria),
  reportSections: many(reportSections),
}));

// ----------------------------------------------------------------------------
// Protocol
// ----------------------------------------------------------------------------
export const protocols = sqliteTable("protocols", {
  id: id(),
  projectId: text("project_id").notNull().unique().references(() => projects.id, { onDelete: "cascade" }),
  objective: text("objective").default(""),
  background: text("background").default(""),
  yearFrom: integer("year_from"),
  yearTo: integer("year_to"),
  updatedAt: updated(),
});

export const protocolsRelations = relations(protocols, ({ one, many }) => ({
  project: one(projects, { fields: [protocols.projectId], references: [projects.id] }),
  researchQuestions: many(researchQuestions),
  criteria: many(criteria),
}));

export const researchQuestions = sqliteTable("research_questions", {
  id: id(),
  protocolId: text("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  text: text("text").notNull(),
  order: integer("order").default(0),
});

export const researchQuestionsRelations = relations(researchQuestions, ({ one }) => ({
  protocol: one(protocols, { fields: [researchQuestions.protocolId], references: [protocols.id] }),
}));

// type: "INCLUSION" | "EXCLUSION"
export const criteria = sqliteTable("criteria", {
  id: id(),
  protocolId: text("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  text: text("text").notNull(),
  order: integer("order").default(0),
});

export const criteriaRelations = relations(criteria, ({ one, many }) => ({
  protocol: one(protocols, { fields: [criteria.protocolId], references: [protocols.id] }),
  assessments: many(criterionAssessments),
}));

// ----------------------------------------------------------------------------
// Search databases
// ----------------------------------------------------------------------------
export const searchDatabases = sqliteTable("search_databases", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  searchString: text("search_string").default(""),
  dateSearched: timestamp("date_searched", { mode: "date" }),
  recordsReported: integer("records_reported").default(0),
  notes: text("notes").default(""),
  order: integer("order").default(0),
}, (t) => ({
  projectIdx: index("search_databases_project_idx").on(t.projectId),
}));

export const searchDatabasesRelations = relations(searchDatabases, ({ one, many }) => ({
  project: one(projects, { fields: [searchDatabases.projectId], references: [projects.id] }),
  records: many(records),
  prescreenSteps: many(prescreenFilterSteps),
}));

// ----------------------------------------------------------------------------
// Records
// status: "IDENTIFIED" | "DUPLICATE" | "PRESCREEN_EXCLUDED" | "SCREENING1_EXCLUDED" |
//         "SCREENING1_INCLUDED" | "FULLTEXT_NOT_RETRIEVED" | "SCREENING2_EXCLUDED" | "INCLUDED_FINAL"
// openAccess: "Open" | "Closed" | ""
// ----------------------------------------------------------------------------
export const records = sqliteTable("records", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  databaseId: text("database_id").notNull().references(() => searchDatabases.id),

  title: text("title").notNull(),
  authors: text("authors").default(""),
  year: integer("year"),
  journal: text("journal").default(""),
  abstract: text("abstract").default(""),
  keywords: text("keywords").default(""),
  doi: text("doi").default(""),
  docType: text("doc_type").default(""),
  language: text("language").default(""),
  countryOfStudy: text("country_of_study").default(""),
  openAccess: text("open_access").default(""),
  publisher: text("publisher").default(""),
  url: text("url").default(""),
  externalId: text("external_id").default(""),

  status: text("status").notNull().default("IDENTIFIED"),
  createdAt: now(),

  isDuplicate: boolean("is_duplicate").default(false),
  duplicateOfId: text("duplicate_of_id"),
}, (t) => ({
  projectIdx: index("records_project_idx").on(t.projectId),
  databaseIdx: index("records_database_idx").on(t.databaseId),
  statusIdx: index("records_status_idx").on(t.status),
  doiIdx: index("records_doi_idx").on(t.doi),
}));

export const recordsRelations = relations(records, ({ one, many }) => ({
  project: one(projects, { fields: [records.projectId], references: [projects.id] }),
  database: one(searchDatabases, { fields: [records.databaseId], references: [searchDatabases.id] }),
  duplicateOf: one(records, { fields: [records.duplicateOfId], references: [records.id] }),
  prescreenExclusion: one(prescreenExclusions, { fields: [records.id], references: [prescreenExclusions.recordId] }),
  screening1: one(screening1Decisions, { fields: [records.id], references: [screening1Decisions.recordId] }),
  fullTextRetrieval: one(fullTextRetrievals, { fields: [records.id], references: [fullTextRetrievals.recordId] }),
  screening2: one(screening2Decisions, { fields: [records.id], references: [screening2Decisions.recordId] }),
  criterionAssessments: many(criterionAssessments),
  extractionValues: many(extractionValues),
  recordThemes: many(recordThemes),
  qualityResponses: many(qualityResponses),
  aiSuggestions: many(aiSuggestions),
}));

// ----------------------------------------------------------------------------
// Deduplication
// method: "DOI" | "TITLE_SIMILARITY"
// status: "PENDING" | "CONFIRMED" | "REJECTED"
// ----------------------------------------------------------------------------
export const duplicateCandidates = sqliteTable("duplicate_candidates", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  recordAId: text("record_a_id").notNull().references(() => records.id),
  recordBId: text("record_b_id").notNull().references(() => records.id),
  method: text("method").notNull(),
  similarity: real("similarity").default(0),
  status: text("status").notNull().default("PENDING"),
  decidedAt: timestamp("decided_at", { mode: "date" }),
}, (t) => ({
  projectIdx: index("duplicate_candidates_project_idx").on(t.projectId),
  statusIdx: index("duplicate_candidates_status_idx").on(t.status),
}));

export const duplicateCandidatesRelations = relations(duplicateCandidates, ({ one }) => ({
  project: one(projects, { fields: [duplicateCandidates.projectId], references: [projects.id] }),
  recordA: one(records, { fields: [duplicateCandidates.recordAId], references: [records.id] }),
  recordB: one(records, { fields: [duplicateCandidates.recordBId], references: [records.id] }),
}));

// ----------------------------------------------------------------------------
// Prescreening filters
// type: "YEAR_RANGE" | "DOC_TYPE" | "LANGUAGE" | "FIELD" | "MANUAL"
// ----------------------------------------------------------------------------
export const prescreenFilterSteps = sqliteTable("prescreen_filter_steps", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  databaseId: text("database_id").references(() => searchDatabases.id),
  order: integer("order").default(0),
  label: text("label").notNull(),
  type: text("type").notNull(),
  criteria: text("criteria").default("{}"),
  comment: text("comment").default(""),
  articlesBefore: integer("articles_before").default(0),
  articlesAfter: integer("articles_after").default(0),
  excludedCount: integer("excluded_count").default(0),
  appliedAt: timestamp("applied_at", { mode: "date" }),
}, (t) => ({
  projectIdx: index("prescreen_filter_steps_project_idx").on(t.projectId),
}));

export const prescreenFilterStepsRelations = relations(prescreenFilterSteps, ({ one, many }) => ({
  project: one(projects, { fields: [prescreenFilterSteps.projectId], references: [projects.id] }),
  database: one(searchDatabases, { fields: [prescreenFilterSteps.databaseId], references: [searchDatabases.id] }),
  exclusions: many(prescreenExclusions),
}));

export const prescreenExclusions = sqliteTable("prescreen_exclusions", {
  id: id(),
  recordId: text("record_id").notNull().unique().references(() => records.id, { onDelete: "cascade" }),
  filterStepId: text("filter_step_id").notNull().references(() => prescreenFilterSteps.id, { onDelete: "cascade" }),
  reason: text("reason").default(""),
}, (t) => ({
  filterStepIdx: index("prescreen_exclusions_filter_step_idx").on(t.filterStepId),
}));

export const prescreenExclusionsRelations = relations(prescreenExclusions, ({ one }) => ({
  record: one(records, { fields: [prescreenExclusions.recordId], references: [records.id] }),
  filterStep: one(prescreenFilterSteps, { fields: [prescreenExclusions.filterStepId], references: [prescreenFilterSteps.id] }),
}));

// ----------------------------------------------------------------------------
// Screening phase 1
// decision: "INCLUDE" | "EXCLUDE" | "PENDING"
// ----------------------------------------------------------------------------
export const screening1Decisions = sqliteTable("screening1_decisions", {
  id: id(),
  recordId: text("record_id").notNull().unique().references(() => records.id, { onDelete: "cascade" }),
  abstractRead: boolean("abstract_read").default(false),
  pdfAvailable: boolean("pdf_available").default(false),
  fullTextCandidate: boolean("full_text_candidate").default(false),
  decision: text("decision").notNull().default("PENDING"),
  exclusionReason: text("exclusion_reason").default(""),
  reviewer: text("reviewer").default("Revisor 1"),
  decidedAt: timestamp("decided_at", { mode: "date" }),
  updatedAt: updated(),
});

export const screening1DecisionsRelations = relations(screening1Decisions, ({ one }) => ({
  record: one(records, { fields: [screening1Decisions.recordId], references: [records.id] }),
}));

// ----------------------------------------------------------------------------
// Full-text retrieval
// retrieved: null=pending, true/false
// ----------------------------------------------------------------------------
export const fullTextRetrievals = sqliteTable("full_text_retrievals", {
  id: id(),
  recordId: text("record_id").notNull().unique().references(() => records.id, { onDelete: "cascade" }),
  retrieved: boolean("retrieved"),
  notRetrievedReason: text("not_retrieved_reason").default(""),
  // Optional pasted full-text content (copiado manualmente del PDF). No es
  // obligatorio: sirve para dar más contexto a las sugerencias de IA en
  // cribado 2 y extracción. Si está vacío, la IA solo usa título/resumen.
  fullTextContent: text("full_text_content").default(""),
  retrievedAt: timestamp("retrieved_at", { mode: "date" }),
  updatedAt: updated(),
});

export const fullTextRetrievalsRelations = relations(fullTextRetrievals, ({ one }) => ({
  record: one(records, { fields: [fullTextRetrievals.recordId], references: [records.id] }),
}));

// ----------------------------------------------------------------------------
// Screening phase 2 (full text + quality)
// met: "YES" | "PARTIAL" | "NO"
// decision: "SELECTED" | "EXCLUDED" | "PENDING"
// ----------------------------------------------------------------------------
export const criterionAssessments = sqliteTable("criterion_assessments", {
  id: id(),
  recordId: text("record_id").notNull().references(() => records.id, { onDelete: "cascade" }),
  criterionId: text("criterion_id").notNull().references(() => criteria.id, { onDelete: "cascade" }),
  met: text("met").default("NO"),
  note: text("note").default(""),
}, (t) => ({
  uniq: uniqueIndex("criterion_assessments_record_criterion_idx").on(t.recordId, t.criterionId),
}));

export const criterionAssessmentsRelations = relations(criterionAssessments, ({ one }) => ({
  record: one(records, { fields: [criterionAssessments.recordId], references: [records.id] }),
  criterion: one(criteria, { fields: [criterionAssessments.criterionId], references: [criteria.id] }),
}));

export const qualityCriteria = sqliteTable("quality_criteria", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  text: text("text").notNull(),
  order: integer("order").default(0),
  weight: real("weight").default(1),
  options: text("options").default('[{"label":"SI","score":1},{"label":"PARCIAL","score":0.5},{"label":"NO","score":0}]'),
});

export const qualityCriteriaRelations = relations(qualityCriteria, ({ one, many }) => ({
  project: one(projects, { fields: [qualityCriteria.projectId], references: [projects.id] }),
  responses: many(qualityResponses),
}));

export const qualityResponses = sqliteTable("quality_responses", {
  id: id(),
  recordId: text("record_id").notNull().references(() => records.id, { onDelete: "cascade" }),
  criterionId: text("criterion_id").notNull().references(() => qualityCriteria.id, { onDelete: "cascade" }),
  selectedLabel: text("selected_label").default(""),
  score: real("score").default(0),
}, (t) => ({
  uniq: uniqueIndex("quality_responses_record_criterion_idx").on(t.recordId, t.criterionId),
}));

export const qualityResponsesRelations = relations(qualityResponses, ({ one }) => ({
  record: one(records, { fields: [qualityResponses.recordId], references: [records.id] }),
  criterion: one(qualityCriteria, { fields: [qualityResponses.criterionId], references: [qualityCriteria.id] }),
}));

export const screening2Decisions = sqliteTable("screening2_decisions", {
  id: id(),
  recordId: text("record_id").notNull().unique().references(() => records.id, { onDelete: "cascade" }),
  totalScore: real("total_score").default(0),
  decision: text("decision").notNull().default("PENDING"),
  exclusionReason: text("exclusion_reason").default(""),
  reviewer: text("reviewer").default("Revisor 1"),
  decidedAt: timestamp("decided_at", { mode: "date" }),
  updatedAt: updated(),
});

export const screening2DecisionsRelations = relations(screening2Decisions, ({ one }) => ({
  record: one(records, { fields: [screening2Decisions.recordId], references: [records.id] }),
}));

// ----------------------------------------------------------------------------
// Extraction
// fieldType: "TEXT" | "LONGTEXT" | "NUMBER" | "SELECT"
// ----------------------------------------------------------------------------
export const extractionFieldDefs = sqliteTable("extraction_field_defs", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  fieldType: text("field_type").notNull().default("TEXT"),
  options: text("options").default("[]"),
  order: integer("order").default(0),
});

export const extractionFieldDefsRelations = relations(extractionFieldDefs, ({ one, many }) => ({
  project: one(projects, { fields: [extractionFieldDefs.projectId], references: [projects.id] }),
  values: many(extractionValues),
}));

export const extractionValues = sqliteTable("extraction_values", {
  id: id(),
  recordId: text("record_id").notNull().references(() => records.id, { onDelete: "cascade" }),
  fieldDefId: text("field_def_id").notNull().references(() => extractionFieldDefs.id, { onDelete: "cascade" }),
  value: text("value").default(""),
}, (t) => ({
  uniq: uniqueIndex("extraction_values_record_field_idx").on(t.recordId, t.fieldDefId),
}));

export const extractionValuesRelations = relations(extractionValues, ({ one }) => ({
  record: one(records, { fields: [extractionValues.recordId], references: [records.id] }),
  fieldDef: one(extractionFieldDefs, { fields: [extractionValues.fieldDefId], references: [extractionFieldDefs.id] }),
}));

// ----------------------------------------------------------------------------
// Synthesis
// noteType: "QUALITATIVE" | "QUANTITATIVE"
// ----------------------------------------------------------------------------
export const synthesisThemes = sqliteTable("synthesis_themes", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").default(""),
  color: text("color").default("#2563eb"),
});

export const synthesisThemesRelations = relations(synthesisThemes, ({ one, many }) => ({
  project: one(projects, { fields: [synthesisThemes.projectId], references: [projects.id] }),
  records: many(recordThemes),
}));

export const recordThemes = sqliteTable("record_themes", {
  recordId: text("record_id").notNull().references(() => records.id, { onDelete: "cascade" }),
  themeId: text("theme_id").notNull().references(() => synthesisThemes.id, { onDelete: "cascade" }),
}, (t) => ({
  pk: primaryKey({ columns: [t.recordId, t.themeId] }),
}));

export const recordThemesRelations = relations(recordThemes, ({ one }) => ({
  record: one(records, { fields: [recordThemes.recordId], references: [records.id] }),
  theme: one(synthesisThemes, { fields: [recordThemes.themeId], references: [synthesisThemes.id] }),
}));

export const synthesisNotes = sqliteTable("synthesis_notes", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  noteType: text("note_type").notNull(),
  title: text("title").default(""),
  content: text("content").default(""),
  order: integer("order").default(0),
  updatedAt: updated(),
});

export const synthesisNotesRelations = relations(synthesisNotes, ({ one }) => ({
  project: one(projects, { fields: [synthesisNotes.projectId], references: [projects.id] }),
}));

// ----------------------------------------------------------------------------
// Report
// key: "INTRODUCTION" | "METHODOLOGY" | "RESULTS" | "DISCUSSION" | "LIMITATIONS" | "CONCLUSIONS"
// ----------------------------------------------------------------------------
export const reportSections = sqliteTable("report_sections", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  content: text("content").default(""),
  updatedAt: updated(),
}, (t) => ({
  uniq: uniqueIndex("report_sections_project_key_idx").on(t.projectId, t.key),
}));

export const reportSectionsRelations = relations(reportSections, ({ one }) => ({
  project: one(projects, { fields: [reportSections.projectId], references: [projects.id] }),
}));

// ----------------------------------------------------------------------------
// Sugerencias de IA (capa de trazabilidad)
//
// La IA NUNCA escribe directamente sobre una decisión, respuesta de calidad,
// valor de extracción o tema asignado: solo propone, queda registrado aquí
// con su propio texto y motivo, y el revisor humano decide si lo aplica (y
// entonces se guarda con las acciones normales de cada etapa, exactamente
// igual que si lo hubiera escrito a mano). Así el origen de cada valor sigue
// siendo trazable: "quién/qué lo propuso" nunca se confunde con "quién
// decidió".
//
// stage: "SCREENING1" | "ELIGIBILITY_CRITERIA" | "QUALITY_RUBRIC" |
//        "EXTRACTION" | "SYNTHESIS_THEME"
// targetKey: null para SCREENING1; id de criterio/campo/tema para el resto.
// ----------------------------------------------------------------------------
export const aiSuggestions = sqliteTable("ai_suggestions", {
  id: id(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  recordId: text("record_id").notNull().references(() => records.id, { onDelete: "cascade" }),
  stage: text("stage").notNull(),
  targetKey: text("target_key"),
  value: text("value").default(""),
  reasoning: text("reasoning").default(""),
  model: text("model").default(""),
  createdAt: now(),
}, (t) => ({
  recordStageIdx: index("ai_suggestions_record_stage_idx").on(t.recordId, t.stage),
}));

export const aiSuggestionsRelations = relations(aiSuggestions, ({ one }) => ({
  project: one(projects, { fields: [aiSuggestions.projectId], references: [projects.id] }),
  record: one(records, { fields: [aiSuggestions.recordId], references: [records.id] }),
}));
