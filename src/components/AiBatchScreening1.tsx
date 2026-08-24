"use client";

import { useState, useTransition } from "react";
import { suggestScreening1Batch } from "@/app/actions/ai";

export function AiBatchScreening1({ projectId, pendingCount }: { projectId: string; pendingCount: number }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ processed: number; errors: number } | null>(null);
  const [error, setError] = useState("");

  function run() {
    setError("");
    setResult(null);
    startTransition(async () => {
      const r = await suggestScreening1Batch(projectId, 20);
      if (r.error) setError(r.error);
      else setResult(r);
    });
  }

  if (pendingCount === 0) return null;

  return (
    <div className="card p-3 flex items-center justify-between gap-3 border-violet-200 bg-violet-50">
      <div className="text-xs text-violet-900">
        <span className="font-semibold">✨ Asistencia de IA:</span> genera sugerencias de incluir/excluir para hasta 20 registros pendientes a la vez.
        Cada una se muestra en su tarjeta para que la revises y confirmes — nunca se aplica sola.
        {result && (
          <span className="block mt-1">
            Listo: {result.processed} sugerencias generadas{result.errors > 0 ? `, ${result.errors} con error` : ""}. Recarga la página o cambia de pestaña para verlas.
          </span>
        )}
        {error && <span className="block mt-1 text-red-700">{error}</span>}
      </div>
      <button className="btn-secondary text-xs shrink-0" onClick={run} disabled={pending}>
        {pending ? "Generando…" : `Sugerir para pendientes (máx. 20 de ${pendingCount})`}
      </button>
    </div>
  );
}
