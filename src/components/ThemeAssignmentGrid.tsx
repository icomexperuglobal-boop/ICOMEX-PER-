"use client";

import { useState, useTransition } from "react";
import { toggleRecordTheme } from "@/app/actions/synthesis";
import { suggestSynthesisThemes } from "@/app/actions/ai";
import { cn } from "@/lib/utils";

export function ThemeAssignmentGrid({
  projectId,
  themes,
  rows,
}: {
  projectId: string;
  themes: { id: string; name: string; color: string }[];
  rows: { id: string; title: string; themeIds: string[] }[];
}) {
  const [assignments, setAssignments] = useState<Record<string, Set<string>>>(
    Object.fromEntries(rows.map((r) => [r.id, new Set(r.themeIds)]))
  );
  const [, startTransition] = useTransition();
  const [suggested, setSuggested] = useState<Record<string, Set<string>>>({});
  const [aiPending, setAiPending] = useState<string | null>(null);
  const [aiError, setAiError] = useState<Record<string, string>>({});

  async function suggestForRow(recordId: string) {
    setAiPending(recordId);
    setAiError((e) => ({ ...e, [recordId]: "" }));
    const res = await suggestSynthesisThemes({ projectId, recordId });
    if (res.error) {
      setAiError((e) => ({ ...e, [recordId]: res.error! }));
    } else {
      setSuggested((s) => ({ ...s, [recordId]: new Set(res.suggestions.map((x) => x.themeId)) }));
    }
    setAiPending(null);
  }

  function toggle(recordId: string, themeId: string) {
    setAssignments((a) => {
      const next = new Set(a[recordId]);
      const assign = !next.has(themeId);
      if (assign) next.add(themeId);
      else next.delete(themeId);
      startTransition(async () => {
        await toggleRecordTheme({ projectId, recordId, themeId, assign });
      });
      return { ...a, [recordId]: next };
    });
  }

  if (themes.length === 0) return <p className="text-sm text-slate-400">Define categorías temáticas arriba para poder clasificar los estudios.</p>;
  if (rows.length === 0) return <p className="text-sm text-slate-400">Aún no hay estudios incluidos definitivamente.</p>;

  return (
    <div className="overflow-x-auto card">
      <table className="table-base">
        <thead>
          <tr>
            <th className="sticky left-0 bg-slate-100 z-20">Estudio</th>
            {themes.map((t) => (
              <th key={t.id}>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
                  {t.name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="sticky left-0 bg-white z-10 max-w-sm">
                <div className="truncate" title={r.title}>{r.title}</div>
                <button
                  className="text-[11px] text-violet-600 hover:underline font-normal"
                  onClick={() => suggestForRow(r.id)}
                  disabled={aiPending === r.id}
                >
                  {aiPending === r.id ? "Consultando IA…" : "✨ Sugerir con IA"}
                </button>
                {aiError[r.id] && <div className="text-[11px] text-red-600 font-normal">{aiError[r.id]}</div>}
                {suggested[r.id] && suggested[r.id].size === 0 && <div className="text-[11px] text-slate-400 font-normal">IA: ningún tema aplica</div>}
              </td>
              {themes.map((t) => {
                const isSuggested = suggested[r.id]?.has(t.id) && !assignments[r.id]?.has(t.id);
                return (
                  <td key={t.id} className={cn("text-center", isSuggested && "bg-violet-50")} title={isSuggested ? "Sugerido por IA" : undefined}>
                    <input
                      type="checkbox"
                      checked={assignments[r.id]?.has(t.id) ?? false}
                      onChange={() => toggle(r.id, t.id)}
                      className={cn(isSuggested && "ring-2 ring-violet-400 rounded")}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
