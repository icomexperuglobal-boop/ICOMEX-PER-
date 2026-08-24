"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { generateProtocolDraft, applyProtocolDraft, type ProtocolDraft } from "@/app/actions/ai";

export function ProtocolAiGenerator({ projectId, aiReady }: { projectId: string; aiReady: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [extra, setExtra] = useState("");
  const [draft, setDraft] = useState<ProtocolDraft | null>(null);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);
  const [genPending, startGen] = useTransition();
  const [applyPending, startApply] = useTransition();

  function handleGenerate() {
    setError("");
    setApplied(false);
    if (!topic.trim()) {
      setError("Escribe el tema de investigación antes de generar el protocolo.");
      return;
    }
    startGen(async () => {
      const res = await generateProtocolDraft({ projectId, topic, extra });
      if (res.error) {
        setError(res.error);
        setDraft(null);
      } else if (res.draft) {
        setDraft(res.draft);
      }
    });
  }

  function handleApply() {
    if (!draft) return;
    setError("");
    startApply(async () => {
      const res = await applyProtocolDraft({ projectId, draft });
      if (res.error) {
        setError(res.error);
      } else {
        setApplied(true);
        router.refresh();
      }
    });
  }

  function updateDraft(patch: Partial<ProtocolDraft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
  }

  return (
    <section className="card p-5 border-brand-200 bg-gradient-to-br from-brand-50/70 to-white">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge bg-brand-700 text-white">✨ PROTOCOLOGO</span>
            <h2 className="font-semibold text-slate-800">Generador de protocolo con IA</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Indica el tema de tu revisión y la IA propone un protocolo completo — objetivo, justificación, preguntas de
            investigación, criterios de inclusión/exclusión y ecuaciones de búsqueda booleanas adaptadas a Scopus, Web of
            Science, Dimensions, SciELO, Redalyc, EBSCO/ProQuest y otras fuentes. Tú revisas y editas todo antes de aplicarlo:
            nada se guarda sin tu confirmación.
          </p>
        </div>
        {!open && (
          <button className="btn-primary shrink-0" onClick={() => setOpen(true)}>
            Generar protocolo con IA
          </button>
        )}
      </div>

      {!aiReady && open && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2 mt-3">
          La generación con IA no está configurada. Añade <code>DEEPSEEK_API_KEY</code> en el archivo <code>.env</code> y
          reinicia <code>npm run dev</code> para activar el Protocologo.
        </p>
      )}

      {open && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="label">Tema de investigación</label>
              <input
                className="input"
                placeholder="p. ej. Las exportaciones peruanas de arándanos hacia la Unión Europea"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={!aiReady}
              />
            </div>
            <div>
              <label className="label">Enfoque o contexto adicional (opcional)</label>
              <textarea
                className="textarea"
                rows={2}
                placeholder="p. ej. enfocar en barreras no arancelarias y competitividad 2015-2025"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                disabled={!aiReady}
              />
            </div>
            <div className="flex items-center gap-3">
              <button className="btn-primary" onClick={handleGenerate} disabled={!aiReady || genPending}>
                {genPending ? "Generando protocolo…" : draft ? "Regenerar protocolo" : "Generar protocolo"}
              </button>
              <button className="btn-ghost text-xs" onClick={() => setOpen(false)} disabled={genPending}>
                Cerrar
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2">{error}</p>}
          {applied && (
            <p className="text-xs text-accent-700 bg-accent-50 border border-accent-200 rounded-md p-2">
              ✓ Protocolo aplicado. Las preguntas, criterios y bases de datos se añadieron abajo — revísalos igual que
              cualquier otro dato del proyecto.
            </p>
          )}

          {draft && (
            <div className="border-t border-brand-100 pt-4 space-y-4">
              <p className="text-xs text-slate-500">
                Borrador propuesto por la IA — edítalo libremente antes de aplicarlo. Al aplicar, las preguntas, criterios y
                bases de datos se <strong>añaden</strong> a lo que ya tengas (no se borra nada existente).
              </p>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="label">Objetivo</label>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={draft.objective}
                    onChange={(e) => updateDraft({ objective: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Justificación / antecedentes</label>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={draft.background}
                    onChange={(e) => updateDraft({ background: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 max-w-xs">
                  <div>
                    <label className="label">Año desde</label>
                    <input
                      type="number"
                      className="input"
                      value={draft.yearFrom ?? ""}
                      onChange={(e) => updateDraft({ yearFrom: e.target.value ? Number(e.target.value) : null })}
                    />
                  </div>
                  <div>
                    <label className="label">Año hasta</label>
                    <input
                      type="number"
                      className="input"
                      value={draft.yearTo ?? ""}
                      onChange={(e) => updateDraft({ yearTo: e.target.value ? Number(e.target.value) : null })}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="label mb-1.5">Preguntas de investigación</label>
                <div className="space-y-1.5">
                  {draft.researchQuestions.map((rq, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        className="input w-20 shrink-0"
                        value={rq.code}
                        onChange={(e) => {
                          const next = [...draft.researchQuestions];
                          next[i] = { ...next[i], code: e.target.value };
                          updateDraft({ researchQuestions: next });
                        }}
                      />
                      <input
                        className="input flex-1"
                        value={rq.text}
                        onChange={(e) => {
                          const next = [...draft.researchQuestions];
                          next[i] = { ...next[i], text: e.target.value };
                          updateDraft({ researchQuestions: next });
                        }}
                      />
                      <button
                        className="text-xs text-red-600 hover:underline shrink-0"
                        onClick={() => updateDraft({ researchQuestions: draft.researchQuestions.filter((_, j) => j !== i) })}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                  <button
                    className="text-xs text-brand-600 hover:underline"
                    onClick={() =>
                      updateDraft({ researchQuestions: [...draft.researchQuestions, { code: `RQ${draft.researchQuestions.length + 1}`, text: "" }] })
                    }
                  >
                    + Añadir pregunta
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="label mb-1.5">Criterios de inclusión</label>
                  <div className="space-y-1.5">
                    {draft.inclusionCriteria.map((text, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          className="input flex-1"
                          value={text}
                          onChange={(e) => {
                            const next = [...draft.inclusionCriteria];
                            next[i] = e.target.value;
                            updateDraft({ inclusionCriteria: next });
                          }}
                        />
                        <button
                          className="text-xs text-red-600 hover:underline shrink-0"
                          onClick={() => updateDraft({ inclusionCriteria: draft.inclusionCriteria.filter((_, j) => j !== i) })}
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                    <button
                      className="text-xs text-brand-600 hover:underline"
                      onClick={() => updateDraft({ inclusionCriteria: [...draft.inclusionCriteria, ""] })}
                    >
                      + Añadir criterio
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label mb-1.5">Criterios de exclusión</label>
                  <div className="space-y-1.5">
                    {draft.exclusionCriteria.map((text, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          className="input flex-1"
                          value={text}
                          onChange={(e) => {
                            const next = [...draft.exclusionCriteria];
                            next[i] = e.target.value;
                            updateDraft({ exclusionCriteria: next });
                          }}
                        />
                        <button
                          className="text-xs text-red-600 hover:underline shrink-0"
                          onClick={() => updateDraft({ exclusionCriteria: draft.exclusionCriteria.filter((_, j) => j !== i) })}
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                    <button
                      className="text-xs text-brand-600 hover:underline"
                      onClick={() => updateDraft({ exclusionCriteria: [...draft.exclusionCriteria, ""] })}
                    >
                      + Añadir criterio
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="label mb-1.5">Ecuaciones de búsqueda por base de datos</label>
                <div className="space-y-3">
                  {draft.databases.map((d, i) => (
                    <div key={i} className="border border-slate-200 rounded-md p-3">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <input
                          className="input font-medium flex-1"
                          value={d.name}
                          onChange={(e) => {
                            const next = [...draft.databases];
                            next[i] = { ...next[i], name: e.target.value };
                            updateDraft({ databases: next });
                          }}
                        />
                        <button
                          className="text-xs text-red-600 hover:underline shrink-0"
                          onClick={() => updateDraft({ databases: draft.databases.filter((_, j) => j !== i) })}
                        >
                          Quitar
                        </button>
                      </div>
                      <textarea
                        className="textarea font-mono text-xs"
                        rows={2}
                        value={d.searchString}
                        onChange={(e) => {
                          const next = [...draft.databases];
                          next[i] = { ...next[i], searchString: e.target.value };
                          updateDraft({ databases: next });
                        }}
                      />
                      <input
                        className="input mt-1.5 text-xs"
                        placeholder="Notas de sintaxis / adaptación"
                        value={d.notes}
                        onChange={(e) => {
                          const next = [...draft.databases];
                          next[i] = { ...next[i], notes: e.target.value };
                          updateDraft({ databases: next });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button className="btn-primary" onClick={handleApply} disabled={applyPending}>
                  {applyPending ? "Aplicando…" : "Aplicar al protocolo"}
                </button>
                <button className="btn-ghost text-xs" onClick={() => setDraft(null)}>
                  Descartar borrador
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
