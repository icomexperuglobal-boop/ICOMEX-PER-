"use client";

import { useState, useTransition } from "react";
import { saveExtractionValue } from "@/app/actions/extraction";
import { suggestExtraction } from "@/app/actions/ai";

export interface ExtractionFieldLite {
  id: string;
  label: string;
  fieldType: "TEXT" | "LONGTEXT" | "NUMBER" | "SELECT";
  options: string[];
}

export function ExtractionGrid({
  projectId,
  fields,
  rows,
}: {
  projectId: string;
  fields: ExtractionFieldLite[];
  rows: { id: string; title: string; authors: string; year: number | null; values: Record<string, string> }[];
}) {
  const [values, setValues] = useState<Record<string, Record<string, string>>>(
    Object.fromEntries(rows.map((r) => [r.id, r.values]))
  );
  const [, startTransition] = useTransition();
  const [aiRecordId, setAiRecordId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<Record<string, string>>({});

  function save(recordId: string, fieldDefId: string, value: string) {
    setValues((v) => ({ ...v, [recordId]: { ...v[recordId], [fieldDefId]: value } }));
    startTransition(async () => {
      await saveExtractionValue({ projectId, recordId, fieldDefId, value });
    });
  }

  async function suggestForRow(recordId: string) {
    setAiRecordId(recordId);
    setAiError((e) => ({ ...e, [recordId]: "" }));
    const res = await suggestExtraction({ projectId, recordId });
    if (res.error) {
      setAiError((e) => ({ ...e, [recordId]: res.error! }));
    } else {
      for (const s of res.suggestions) {
        if (s.value) save(recordId, s.fieldDefId, s.value);
      }
    }
    setAiRecordId(null);
  }

  if (fields.length === 0) {
    return <p className="text-sm text-slate-400">Define campos de extracción arriba para empezar a registrar datos.</p>;
  }
  if (rows.length === 0) {
    return <p className="text-sm text-slate-400">Todavía no hay estudios incluidos definitivamente (fase 2) para extraer.</p>;
  }

  return (
    <div className="overflow-x-auto card">
      <table className="table-base min-w-full">
        <thead>
          <tr>
            <th className="sticky left-0 bg-slate-100 z-20">Estudio</th>
            {fields.map((f) => (
              <th key={f.id} className="min-w-[180px]">{f.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="sticky left-0 bg-white z-10 font-medium max-w-xs">
                <div className="truncate" title={r.title}>{r.title}</div>
                <div className="text-xs text-slate-400 font-normal">{r.authors} · {r.year ?? "s/f"}</div>
                <button
                  className="text-[11px] text-violet-600 hover:underline font-normal mt-0.5"
                  onClick={() => suggestForRow(r.id)}
                  disabled={aiRecordId === r.id}
                >
                  {aiRecordId === r.id ? "Consultando IA…" : "✨ Sugerir con IA"}
                </button>
                {aiError[r.id] && <div className="text-[11px] text-red-600 font-normal max-w-[200px]">{aiError[r.id]}</div>}
              </td>
              {fields.map((f) => (
                <td key={f.id}>
                  {f.fieldType === "SELECT" ? (
                    <select
                      key={values[r.id]?.[f.id] ?? ""}
                      className="select text-xs"
                      defaultValue={values[r.id]?.[f.id] ?? ""}
                      onChange={(e) => save(r.id, f.id, e.target.value)}
                    >
                      <option value="">—</option>
                      {f.options.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : f.fieldType === "LONGTEXT" ? (
                    <textarea
                      key={values[r.id]?.[f.id] ?? ""}
                      className="textarea text-xs min-w-[220px]"
                      rows={2}
                      defaultValue={values[r.id]?.[f.id] ?? ""}
                      onBlur={(e) => save(r.id, f.id, e.target.value)}
                    />
                  ) : (
                    <input
                      key={values[r.id]?.[f.id] ?? ""}
                      type={f.fieldType === "NUMBER" ? "number" : "text"}
                      className="input text-xs min-w-[140px]"
                      defaultValue={values[r.id]?.[f.id] ?? ""}
                      onBlur={(e) => save(r.id, f.id, e.target.value)}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
