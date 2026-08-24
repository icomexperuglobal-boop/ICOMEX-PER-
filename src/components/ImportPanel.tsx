"use client";

import { useRef, useState, useTransition } from "react";
import { previewImport, commitImport, type PreviewImportResult } from "@/app/actions/import";

const FIELD_LABELS: Record<string, string> = {
  title: "Título",
  authors: "Autores",
  year: "Año",
  journal: "Revista / Fuente",
  abstract: "Resumen",
  keywords: "Palabras clave",
  doi: "DOI",
  docType: "Tipo de documento",
  language: "Idioma",
  countryOfStudy: "País",
  openAccess: "Acceso abierto",
  publisher: "Editorial",
  url: "Enlace",
  externalId: "ID externo",
};

export function ImportPanel({ projectId, databaseId, databaseName }: { projectId: string; databaseId: string; databaseName: string }) {
  const [preview, setPreview] = useState<PreviewImportResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    const fd = new FormData();
    fd.append("file", file);
    startTransition(async () => {
      try {
        const res = await previewImport(fd);
        setPreview(res);
        setMapping(res.mapping);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al leer el archivo");
      }
    });
  }

  function handleConfirm() {
    if (!preview) return;
    const fd = new FormData();
    fd.append("projectId", projectId);
    fd.append("databaseId", databaseId);
    fd.append("token", preview.token);
    fd.append("mapping", JSON.stringify(mapping));
    startTransition(async () => {
      try {
        const res = await commitImport(fd);
        setResult(`Se importaron ${res.imported} registros de ${preview.totalRows} filas leídas.`);
        setPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al importar");
      }
    });
  }

  return (
    <div className="space-y-3">
      {!preview && (
        <div>
          <label className="label">Cargar archivo CSV o XLSX exportado de {databaseName}</label>
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFileChange} className="text-sm" disabled={pending} />
        </div>
      )}
      {pending && <p className="text-sm text-slate-500">Procesando…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {result && <p className="text-sm text-green-700">{result}</p>}

      {preview && (
        <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
          <p className="text-sm text-slate-700 mb-2">
            Se leyeron <strong>{preview.totalRows}</strong> filas con <strong>{preview.headers.length}</strong> columnas. Revisa el mapeo de campos antes de confirmar:
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-3">
            {Object.keys(FIELD_LABELS).map((field) => (
              <div key={field}>
                <label className="text-[11px] text-slate-500">{FIELD_LABELS[field]}</label>
                <select
                  className="select text-xs"
                  value={mapping[field] ?? ""}
                  onChange={(e) => setMapping((m) => ({ ...m, [field]: e.target.value || null }))}
                >
                  <option value="">— sin mapear —</option>
                  {preview.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={pending} onClick={handleConfirm}>
              Confirmar e importar {preview.totalRows} registros
            </button>
            <button className="btn-ghost" disabled={pending} onClick={() => setPreview(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
