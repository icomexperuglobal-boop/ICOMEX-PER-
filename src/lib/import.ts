import * as XLSX from "xlsx";

export interface ParsedFile {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseTabularFile(buffer: Buffer, filename: string): ParsedFile {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows: Record<string, string>[] = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { headers, rows };
}

// Canonical field -> list of header name variants seen across Scopus, Web of
// Science, Dimensions, and generic CSV/RIS exports (matched case-insensitively,
// ignoring surrounding whitespace).
const FIELD_ALIASES: Record<string, string[]> = {
  title: ["title", "título", "titulo", "article title", "document title", "ti"],
  authors: ["authors", "author", "autor", "autores", "author(s)", "au", "authors full names"],
  year: ["year", "año", "ano", "publication year", "pubyear", "py", "date"],
  journal: ["journal", "source title", "source", "revista", "fuente", "magazine/finder", "so"],
  abstract: ["abstract", "resumen", "ab"],
  keywords: ["keywords", "author keywords", "index keywords", "palabras clave", "de", "id"],
  doi: ["doi", "di"],
  docType: ["document type", "type of document", "tipo de documento", "publication type", "dt"],
  language: ["language", "language of original document", "idioma", "la"],
  countryOfStudy: ["country of study", "country", "país", "pais", "país de estudio"],
  openAccess: ["open access", "acceso abierto"],
  publisher: ["publisher", "publisher/editorial", "editorial", "pu"],
  url: ["link", "url", "enlace"],
  externalId: ["eid", "id", "accession number", "ut", "unique id"],
};

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

export function buildFieldMapping(headers: string[]): Record<string, string | null> {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));
  const mapping: Record<string, string | null> = {};
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    const match = normalized.find((h) => aliases.some((a) => h.norm === a));
    mapping[field] = match?.raw ?? null;
  }
  return mapping;
}

export interface CanonicalRecordInput {
  title: string;
  authors: string;
  year: number | null;
  journal: string;
  abstract: string;
  keywords: string;
  doi: string;
  docType: string;
  language: string;
  countryOfStudy: string;
  openAccess: string;
  publisher: string;
  url: string;
  externalId: string;
}

export function mapRowsToRecords(rows: Record<string, string>[], mapping: Record<string, string | null>): CanonicalRecordInput[] {
  return rows
    .map((row) => {
      const get = (field: string) => {
        const col = mapping[field];
        return col ? String(row[col] ?? "").trim() : "";
      };
      const yearStr = get("year").match(/\d{4}/)?.[0];
      return {
        title: get("title"),
        authors: get("authors"),
        year: yearStr ? Number(yearStr) : null,
        journal: get("journal"),
        abstract: get("abstract"),
        keywords: get("keywords"),
        doi: get("doi"),
        docType: get("docType"),
        language: get("language"),
        countryOfStudy: get("countryOfStudy"),
        openAccess: get("openAccess"),
        publisher: get("publisher"),
        url: get("url"),
        externalId: get("externalId"),
      };
    })
    .filter((r) => r.title.length > 0);
}
