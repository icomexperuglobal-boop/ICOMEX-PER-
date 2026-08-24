"use client";

import { useState, useTransition } from "react";
import { searchRecordsForManualExclusion, addManualExclusion } from "@/app/actions/prescreen";

export function ManualExclusionPicker({ projectId, stepId }: { projectId: string; stepId: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ id: string; title: string; year: number | null }[]>([]);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSearch(q: string) {
    setQuery(q);
    if (q.trim().length < 3) {
      setResults([]);
      return;
    }
    startTransition(async () => {
      const res = await searchRecordsForManualExclusion(projectId, q);
      setResults(res.map((r) => ({ id: r.id, title: r.title, year: r.year })));
    });
  }

  function handleAdd(recordId: string) {
    const fd = new FormData();
    fd.append("projectId", projectId);
    fd.append("stepId", stepId);
    fd.append("recordId", recordId);
    fd.append("reason", reason);
    startTransition(async () => {
      await addManualExclusion(fd);
      setResults((r) => r.filter((x) => x.id !== recordId));
    });
  }

  return (
    <div className="mt-2 border-t border-slate-100 pt-2">
      <div className="flex gap-2 mb-2">
        <input className="input flex-1" placeholder="Motivo de exclusión" value={reason} onChange={(e) => setReason(e.target.value)} />
        <input className="input flex-1" placeholder="Buscar registro por título..." value={query} onChange={(e) => handleSearch(e.target.value)} />
      </div>
      {pending && <p className="text-xs text-slate-400">Buscando…</p>}
      {results.length > 0 && (
        <ul className="space-y-1 max-h-48 overflow-y-auto">
          {results.map((r) => (
            <li key={r.id} className="flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1">
              <span className="truncate flex-1">{r.title} {r.year ? `(${r.year})` : ""}</span>
              <button className="text-brand-600 hover:underline ml-2 shrink-0" onClick={() => handleAdd(r.id)} disabled={!reason.trim()}>
                Excluir
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
