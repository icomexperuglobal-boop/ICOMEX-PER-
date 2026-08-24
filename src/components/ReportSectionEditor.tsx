"use client";

import { useState, useTransition } from "react";
import { updateReportSection } from "@/app/actions/report";
import { generateSectionDraft } from "@/app/actions/ai";
import type { ReportSectionKey } from "@/types/domain";

export function ReportSectionEditor({
  projectId,
  sectionKey,
  label,
  initialContent,
}: {
  projectId: string;
  sectionKey: ReportSectionKey;
  label: string;
  initialContent: string;
}) {
  const [content, setContent] = useState(initialContent);
  const [pending, startTransition] = useTransition();
  const [genNote, setGenNote] = useState("");

  function handleGenerate() {
    setGenNote("");
    startTransition(async () => {
      const res = await generateSectionDraft(projectId, sectionKey);
      if (res.content) setContent(res.content);
      if (res.error) {
        setGenNote(res.error);
      } else if (res.usedAi) {
        setGenNote("✨ Borrador generado con IA — revísalo y ajústalo antes de darlo por definitivo.");
      } else {
        setGenNote("Borrador generado a partir de las cifras del proyecto (sin IA).");
      }
    });
  }

  function handleSave() {
    const fd = new FormData();
    fd.append("projectId", projectId);
    fd.append("key", sectionKey);
    fd.append("content", content);
    startTransition(async () => {
      await updateReportSection(fd);
    });
  }

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold text-slate-800">{label}</h2>
        <button className="text-xs text-violet-600 hover:underline" onClick={handleGenerate} disabled={pending}>
          {pending ? "Generando…" : "✨ Generar borrador (IA)"}
        </button>
      </div>
      {genNote && <p className="text-xs text-slate-500 mb-2">{genNote}</p>}
      <textarea className="textarea" rows={7} value={content} onChange={(e) => setContent(e.target.value)} />
      <button className="btn-secondary mt-2" onClick={handleSave} disabled={pending}>Guardar</button>
    </section>
  );
}
