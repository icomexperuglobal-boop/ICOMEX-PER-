"use client";

import { useMemo, useState, useTransition } from "react";
import { saveScreening2Assessment } from "@/app/actions/screening2";
import { suggestEligibilityAndQuality, type Screening2Suggestion } from "@/app/actions/ai";
import { computeTotalScore } from "@/lib/quality";
import type { QualityOption } from "@/types/domain";
import { cn } from "@/lib/utils";

export interface ProtocolCriterionLite {
  id: string;
  type: "INCLUSION" | "EXCLUSION";
  text: string;
}
export interface QualityCriterionLite {
  id: string;
  category: string;
  text: string;
  weight: number;
  options: QualityOption[];
}

export function Screening2Panel({
  projectId,
  record,
  protocolCriteria,
  qualityCriteriaList,
  initial,
}: {
  projectId: string;
  record: { id: string; title: string; authors: string; year: number | null; abstract: string };
  protocolCriteria: ProtocolCriterionLite[];
  qualityCriteriaList: QualityCriterionLite[];
  initial: {
    assessments: Record<string, { met: "YES" | "PARTIAL" | "NO"; note: string }>;
    responses: Record<string, { selectedLabel: string; score: number }>;
    decision: "PENDING" | "SELECTED" | "EXCLUDED";
    exclusionReason: string;
    totalScore: number;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const [assessments, setAssessments] = useState(initial.assessments);
  const [responses, setResponses] = useState(initial.responses);
  const [decision, setDecision] = useState(initial.decision);
  const [exclusionReason, setExclusionReason] = useState(initial.exclusionReason);
  const [pending, startTransition] = useTransition();
  const [savedScore, setSavedScore] = useState(initial.totalScore);
  const [suggestion, setSuggestion] = useState<Screening2Suggestion | null>(null);
  const [aiPending, setAiPending] = useState(false);
  const [aiError, setAiError] = useState("");

  async function askAi() {
    setAiPending(true);
    setAiError("");
    const s = await suggestEligibilityAndQuality({ projectId, recordId: record.id });
    if (s.error) setAiError(s.error);
    else setSuggestion(s);
    setAiPending(false);
  }

  function applyAllSuggestions() {
    if (!suggestion) return;
    setAssessments((a) => {
      const next = { ...a };
      for (const c of suggestion.criteria) next[c.criterionId] = { met: c.met, note: c.note };
      return next;
    });
    setResponses((r) => {
      const next = { ...r };
      for (const q of suggestion.quality) next[q.criterionId] = { selectedLabel: q.selectedLabel, score: q.score };
      return next;
    });
  }

  const liveScore = useMemo(() => {
    const responseList = Object.entries(responses).map(([criterionId, r]) => ({ criterionId, score: r.score }));
    return computeTotalScore(qualityCriteriaList, responseList);
  }, [responses, qualityCriteriaList]);

  function save(nextDecision?: "PENDING" | "SELECTED" | "EXCLUDED") {
    const finalDecision = nextDecision ?? decision;
    if (nextDecision) setDecision(nextDecision);
    startTransition(async () => {
      const res = await saveScreening2Assessment({
        projectId,
        recordId: record.id,
        criterionAssessments: Object.entries(assessments).map(([criterionId, a]) => ({ criterionId, met: a.met, note: a.note })),
        qualityResponses: Object.entries(responses).map(([criterionId, r]) => ({ criterionId, selectedLabel: r.selectedLabel, score: r.score })),
        decision: finalDecision,
        exclusionReason,
      });
      setSavedScore(res.totalScore);
    });
  }

  const byCategory = useMemo(() => {
    const map = new Map<string, QualityCriterionLite[]>();
    for (const c of qualityCriteriaList) {
      if (!map.has(c.category)) map.set(c.category, []);
      map.get(c.category)!.push(c);
    }
    return map;
  }, [qualityCriteriaList]);

  return (
    <div className={cn("card p-4", decision === "SELECTED" && "border-l-4 border-l-green-500", decision === "EXCLUDED" && "border-l-4 border-l-red-400 opacity-80")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-medium text-slate-900">{record.title}</div>
          <div className="text-xs text-slate-500 mt-0.5">{record.authors} · {record.year ?? "s/f"}</div>
          <button className="text-xs text-brand-600 hover:underline mt-1" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "Ocultar evaluación" : "Evaluar"}
          </button>
        </div>
        <div className="text-right shrink-0">
          <div className="text-lg font-bold text-slate-900">{savedScore.toFixed(2)}</div>
          <div className="text-[11px] text-slate-400">puntaje total</div>
          <div className="flex gap-1.5 mt-1">
            <button className={cn("btn text-xs", decision === "SELECTED" ? "bg-green-600 text-white" : "btn-secondary")} onClick={() => save("SELECTED")} disabled={pending}>
              Seleccionar
            </button>
            <button className={cn("btn text-xs", decision === "EXCLUDED" ? "bg-red-600 text-white" : "btn-secondary")} onClick={() => save("EXCLUDED")} disabled={pending}>
              Excluir
            </button>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-600">{record.abstract || "(sin resumen disponible)"}</p>

          <div className="flex items-center gap-2">
            <button className="text-xs text-violet-600 hover:underline" onClick={askAi} disabled={aiPending}>
              {aiPending ? "Consultando IA…" : "✨ Sugerir con IA (elegibilidad y calidad)"}
            </button>
            {suggestion && (
              <button className="btn-secondary text-xs" onClick={applyAllSuggestions}>
                Usar todas las sugerencias
              </button>
            )}
          </div>
          {aiError && <p className="text-xs text-red-600">{aiError}</p>}
          {suggestion && (
            <p className="text-xs text-violet-700 bg-violet-50 border border-violet-200 rounded-md p-2">
              La IA propuso valores para {suggestion.criteria.length} criterio(s) de elegibilidad y {suggestion.quality.length} de calidad, basándose{" "}
              {`en el texto completo pegado (si lo agregaste) o en el resumen`}. Revísalos abajo (quedaron precargados si usaste "Usar todas") antes de guardar.
            </p>
          )}

          <div>
            <h4 className="text-xs font-semibold text-slate-600 uppercase mb-2">Criterios de inclusión / exclusión (revisión a texto completo)</h4>
            <div className="space-y-2">
              {protocolCriteria.map((c) => (
                <div key={c.id} className="flex items-center gap-2 text-sm">
                  <span className={cn("badge shrink-0", c.type === "INCLUSION" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700")}>
                    {c.type === "INCLUSION" ? "Inclusión" : "Exclusión"}
                  </span>
                  <span className="flex-1">{c.text}</span>
                  <select
                    className="select text-xs w-28 shrink-0"
                    value={assessments[c.id]?.met ?? "NO"}
                    onChange={(e) => setAssessments((a) => ({ ...a, [c.id]: { met: e.target.value as any, note: a[c.id]?.note ?? "" } }))}
                  >
                    <option value="YES">Sí</option>
                    <option value="PARTIAL">Parcial</option>
                    <option value="NO">No</option>
                  </select>
                </div>
              ))}
              {protocolCriteria.length === 0 && <p className="text-xs text-slate-400">Define criterios en el protocolo para poder evaluarlos aquí.</p>}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-600 uppercase mb-2">Evaluación de calidad metodológica</h4>
            <div className="space-y-3">
              {[...byCategory.entries()].map(([category, items]) => (
                <div key={category}>
                  <div className="text-xs font-medium text-slate-500 mb-1">{category} (peso {items[0].weight})</div>
                  {items.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 text-sm mb-1">
                      <span className="flex-1">{c.text}</span>
                      <select
                        className="select text-xs w-32 shrink-0"
                        value={responses[c.id]?.selectedLabel ?? ""}
                        onChange={(e) => {
                          const opt = c.options.find((o) => o.label === e.target.value);
                          setResponses((r) => ({ ...r, [c.id]: { selectedLabel: e.target.value, score: opt?.score ?? 0 } }));
                        }}
                      >
                        <option value="">—</option>
                        {c.options.map((o) => (
                          <option key={o.label} value={o.label}>{o.label} ({o.score})</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ))}
              {qualityCriteriaList.length === 0 && <p className="text-xs text-slate-400">Aún no configuras preguntas de calidad. Ve a la sección de configuración arriba.</p>}
            </div>
            <div className="text-sm mt-2 text-slate-700">
              Puntaje calculado en vivo: <strong>{liveScore.toFixed(2)}</strong>
            </div>
          </div>

          <div>
            <label className="label">Motivo (si se excluye)</label>
            <input className="input" value={exclusionReason} onChange={(e) => setExclusionReason(e.target.value)} />
          </div>

          <button className="btn-primary" onClick={() => save()} disabled={pending}>
            Guardar evaluación
          </button>
        </div>
      )}
    </div>
  );
}
