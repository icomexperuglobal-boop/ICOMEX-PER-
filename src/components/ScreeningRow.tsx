"use client";

import { useState, useTransition } from "react";
import { saveScreening1, type Screening1Input } from "@/app/actions/screening1";
import { suggestScreening1, type Screening1Suggestion } from "@/app/actions/ai";
import { cn } from "@/lib/utils";

export interface ScreeningRowRecord {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  journal: string;
  abstract: string;
  doi: string;
  url: string;
  databaseName: string;
  s1: {
    abstractRead: boolean;
    pdfAvailable: boolean;
    fullTextCandidate: boolean;
    decision: "PENDING" | "INCLUDE" | "EXCLUDE";
    exclusionReason: string;
  };
}

export function ScreeningRow({
  projectId,
  record,
  initialSuggestion,
}: {
  projectId: string;
  record: ScreeningRowRecord;
  initialSuggestion?: Screening1Suggestion | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [state, setState] = useState(record.s1);
  const [pending, startTransition] = useTransition();
  const [suggestion, setSuggestion] = useState<Screening1Suggestion | null>(initialSuggestion ?? null);
  const [aiPending, setAiPending] = useState(false);
  const [aiError, setAiError] = useState("");

  function save(partial: Partial<Screening1Input>) {
    const next = { ...state, ...partial };
    setState(next as any);
    startTransition(async () => {
      await saveScreening1({ projectId, recordId: record.id, ...partial });
    });
  }

  async function askAi() {
    setAiPending(true);
    setAiError("");
    const res = await suggestScreening1({ projectId, recordId: record.id });
    if (res.error) {
      setAiError(res.error);
    } else {
      setSuggestion({ decision: res.decision!, reason: res.reason! });
    }
    setAiPending(false);
  }

  function applySuggestion() {
    if (!suggestion) return;
    if (suggestion.decision === "EXCLUDE") {
      save({ decision: "EXCLUDE", exclusionReason: suggestion.reason });
    } else {
      save({ decision: "INCLUDE" });
    }
  }

  return (
    <div className={cn("card p-4", state.decision === "INCLUDE" && "border-l-4 border-l-green-500", state.decision === "EXCLUDE" && "border-l-4 border-l-red-400 opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-medium text-slate-900">{record.title}</div>
          <div className="text-xs text-slate-500 mt-0.5">{record.authors}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            {record.year ?? "s/f"} · {record.journal} · {record.databaseName} {record.doi && <>· DOI: {record.doi}</>}
          </div>
          <button className="text-xs text-brand-600 hover:underline mt-1" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "Ocultar resumen" : "Ver resumen"}
          </button>
          {expanded && <p className="text-sm text-slate-600 mt-2 leading-relaxed">{record.abstract || "(sin resumen disponible)"}</p>}

          <button className="text-xs text-violet-600 hover:underline mt-1 block" onClick={askAi} disabled={aiPending}>
            {aiPending ? "Consultando IA…" : "✨ Sugerir con IA"}
          </button>
          {aiError && <p className="text-xs text-red-600 mt-1 max-w-md">{aiError}</p>}
          {suggestion && (
            <div className="mt-2 max-w-md rounded-md border border-violet-200 bg-violet-50 p-2 text-xs text-violet-900">
              <div className="font-semibold">
                Sugerencia IA: {suggestion.decision === "INCLUDE" ? "Incluir" : "Excluir"}
              </div>
              <div className="mt-0.5">{suggestion.reason}</div>
              <button className="btn-secondary text-xs mt-1.5" onClick={applySuggestion}>
                Usar esta sugerencia
              </button>
            </div>
          )}
        </div>
        <div className="shrink-0 flex flex-col items-end gap-2">
          <div className="flex gap-1.5">
            <button
              className={cn("btn text-xs", state.decision === "INCLUDE" ? "bg-green-600 text-white" : "btn-secondary")}
              onClick={() => save({ decision: "INCLUDE" })}
            >
              Incluir
            </button>
            <button
              className={cn("btn text-xs", state.decision === "EXCLUDE" ? "bg-red-600 text-white" : "btn-secondary")}
              onClick={() => save({ decision: "EXCLUDE" })}
            >
              Excluir
            </button>
            {state.decision !== "PENDING" && (
              <button className="btn-ghost text-xs" onClick={() => save({ decision: "PENDING" })}>
                Reiniciar
              </button>
            )}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={state.abstractRead} onChange={(e) => save({ abstractRead: e.target.checked })} />
            Resumen leído
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={state.pdfAvailable} onChange={(e) => save({ pdfAvailable: e.target.checked })} />
            PDF / acceso disponible
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={state.fullTextCandidate} onChange={(e) => save({ fullTextCandidate: e.target.checked })} />
            Candidato a texto completo
          </label>
        </div>
      </div>
      {state.decision === "EXCLUDE" && (
        <div className="mt-2">
          <input
            className="input text-xs"
            placeholder="Motivo de exclusión"
            defaultValue={state.exclusionReason}
            onBlur={(e) => save({ exclusionReason: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
