"use client";

import { useState, useTransition } from "react";
import { saveFullTextRetrieval, saveFullTextContent } from "@/app/actions/fulltext";
import { cn } from "@/lib/utils";

export function FullTextRow({
  projectId,
  record,
}: {
  projectId: string;
  record: {
    id: string;
    title: string;
    authors: string;
    year: number | null;
    url: string;
    retrieved: boolean | null;
    notRetrievedReason: string;
    fullTextContent: string;
  };
}) {
  const [retrieved, setRetrieved] = useState(record.retrieved);
  const [reason, setReason] = useState(record.notRetrievedReason);
  const [fullText, setFullText] = useState(record.fullTextContent);
  const [showFullText, setShowFullText] = useState(false);
  const [pending, startTransition] = useTransition();

  function mark(value: boolean) {
    setRetrieved(value);
    startTransition(async () => {
      await saveFullTextRetrieval({ projectId, recordId: record.id, retrieved: value, notRetrievedReason: value ? "" : reason });
    });
  }

  return (
    <div className={cn("card p-4 flex items-start justify-between gap-3", retrieved === false && "border-l-4 border-l-amber-400")}>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-slate-900">{record.title}</div>
        <div className="text-xs text-slate-500 mt-0.5">{record.authors} · {record.year ?? "s/f"}</div>
        {record.url && (
          <a href={record.url} target="_blank" rel="noreferrer" className="text-xs text-brand-600 hover:underline">
            Abrir enlace ↗
          </a>
        )}
        {retrieved === false && (
          <input
            className="input text-xs mt-2"
            placeholder="Motivo por el que no se pudo recuperar (acceso, paywall, etc.)"
            defaultValue={reason}
            onBlur={(e) => {
              setReason(e.target.value);
              startTransition(async () => {
                await saveFullTextRetrieval({ projectId, recordId: record.id, retrieved: false, notRetrievedReason: e.target.value });
              });
            }}
          />
        )}
        <button className="text-xs text-brand-600 hover:underline mt-2 block" onClick={() => setShowFullText((s) => !s)}>
          {showFullText ? "Ocultar texto completo" : fullText ? "Ver/editar texto completo pegado" : "Pegar texto completo (opcional, para IA)"}
        </button>
        {showFullText && (
          <div className="mt-1">
            <textarea
              className="textarea text-xs"
              rows={4}
              placeholder="Pega aquí el texto del PDF (o las secciones relevantes: método, muestra, resultados). Es opcional — si lo dejas vacío, las sugerencias de IA en cribado 2 y extracción usarán solo el resumen."
              defaultValue={fullText}
              onBlur={(e) => {
                setFullText(e.target.value);
                startTransition(async () => {
                  await saveFullTextContent({ projectId, recordId: record.id, fullTextContent: e.target.value });
                });
              }}
            />
          </div>
        )}
      </div>
      <div className="flex gap-1.5 shrink-0">
        <button className={cn("btn text-xs", retrieved === true ? "bg-green-600 text-white" : "btn-secondary")} onClick={() => mark(true)} disabled={pending}>
          Recuperado
        </button>
        <button className={cn("btn text-xs", retrieved === false ? "bg-amber-600 text-white" : "btn-secondary")} onClick={() => mark(false)} disabled={pending}>
          No recuperado
        </button>
      </div>
    </div>
  );
}
