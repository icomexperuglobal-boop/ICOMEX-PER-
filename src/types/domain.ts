// Central place for every "enum-like" string union used across the schema
// (SQLite/Drizzle store these as plain text columns).

export const RECORD_STATUS = [
  "IDENTIFIED",
  "DUPLICATE",
  "PRESCREEN_EXCLUDED",
  "SCREENING1_PENDING",
  "SCREENING1_EXCLUDED",
  "SCREENING1_INCLUDED",
  "FULLTEXT_NOT_RETRIEVED",
  "FULLTEXT_RETRIEVED",
  "SCREENING2_EXCLUDED",
  "INCLUDED_FINAL",
] as const;
export type RecordStatus = (typeof RECORD_STATUS)[number];

export const RECORD_STATUS_LABEL: Record<RecordStatus, string> = {
  IDENTIFIED: "Identificado (sin depurar)",
  DUPLICATE: "Duplicado (eliminado)",
  PRESCREEN_EXCLUDED: "Excluido en pre-cribado",
  SCREENING1_PENDING: "Pendiente de cribado 1",
  SCREENING1_EXCLUDED: "Excluido en cribado 1 (título/resumen)",
  SCREENING1_INCLUDED: "Incluido en cribado 1 (pendiente de texto completo)",
  FULLTEXT_NOT_RETRIEVED: "Texto completo no recuperado",
  FULLTEXT_RETRIEVED: "Texto completo recuperado (pendiente cribado 2)",
  SCREENING2_EXCLUDED: "Excluido en cribado 2 (texto completo)",
  INCLUDED_FINAL: "Incluido en la revisión final",
};

export const CRITERION_TYPE = ["INCLUSION", "EXCLUSION"] as const;
export type CriterionType = (typeof CRITERION_TYPE)[number];

export const DUP_METHOD = ["DOI", "TITLE_SIMILARITY", "MANUAL"] as const;
export type DupMethod = (typeof DUP_METHOD)[number];

export const DUP_STATUS = ["PENDING", "CONFIRMED", "REJECTED"] as const;
export type DupStatus = (typeof DUP_STATUS)[number];

export const PRESCREEN_TYPE = ["YEAR_RANGE", "DOC_TYPE", "LANGUAGE", "FIELD", "MANUAL"] as const;
export type PrescreenType = (typeof PRESCREEN_TYPE)[number];

export const PRESCREEN_TYPE_LABEL: Record<PrescreenType, string> = {
  YEAR_RANGE: "Filtro por periodo (años)",
  DOC_TYPE: "Filtro por tipo de documento",
  LANGUAGE: "Filtro por idioma",
  FIELD: "Filtro por campo / área temática",
  MANUAL: "Exclusión manual (otros motivos)",
};

export const SCREENING1_DECISION = ["PENDING", "INCLUDE", "EXCLUDE"] as const;
export type Screening1DecisionValue = (typeof SCREENING1_DECISION)[number];

export const CRITERION_MET = ["YES", "PARTIAL", "NO"] as const;
export type CriterionMet = (typeof CRITERION_MET)[number];

export const SCREENING2_DECISION = ["PENDING", "SELECTED", "EXCLUDED"] as const;
export type Screening2DecisionValue = (typeof SCREENING2_DECISION)[number];

export const EXTRACTION_FIELD_TYPE = ["TEXT", "LONGTEXT", "NUMBER", "SELECT"] as const;
export type ExtractionFieldType = (typeof EXTRACTION_FIELD_TYPE)[number];

export const SYNTHESIS_NOTE_TYPE = ["QUALITATIVE", "QUANTITATIVE"] as const;
export type SynthesisNoteType = (typeof SYNTHESIS_NOTE_TYPE)[number];

export const REPORT_SECTION_KEYS = [
  "INTRODUCTION",
  "METHODOLOGY",
  "RESULTS",
  "DISCUSSION",
  "LIMITATIONS",
  "CONCLUSIONS",
] as const;
export type ReportSectionKey = (typeof REPORT_SECTION_KEYS)[number];

export const REPORT_SECTION_LABEL: Record<ReportSectionKey, string> = {
  INTRODUCTION: "Introducción y justificación",
  METHODOLOGY: "Metodología",
  RESULTS: "Resultados",
  DISCUSSION: "Discusión",
  LIMITATIONS: "Limitaciones",
  CONCLUSIONS: "Conclusiones",
};

export const OPEN_ACCESS = ["", "Open", "Closed"] as const;

export interface QualityOption {
  label: string;
  score: number;
}

export const STAGES = [
  { key: "protocol", label: "Protocolo", href: "protocol" },
  { key: "identification", label: "Identificación", href: "identification" },
  { key: "deduplication", label: "Deduplicación", href: "deduplication" },
  { key: "prescreening", label: "Pre-cribado", href: "prescreening" },
  { key: "screening1", label: "Cribado 1 (título/resumen)", href: "screening1" },
  { key: "fulltext", label: "Recuperación de texto completo", href: "fulltext" },
  { key: "screening2", label: "Cribado 2 (texto completo + calidad)", href: "screening2" },
  { key: "extraction", label: "Extracción de datos", href: "extraction" },
  { key: "synthesis", label: "Síntesis y bibliometría", href: "synthesis" },
  { key: "prisma", label: "Diagrama PRISMA", href: "prisma" },
  { key: "report", label: "Informe final", href: "report" },
] as const;
