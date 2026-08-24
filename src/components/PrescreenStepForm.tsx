"use client";

import { useState } from "react";
import { PRESCREEN_TYPE, PRESCREEN_TYPE_LABEL, type PrescreenType } from "@/types/domain";

export function PrescreenStepForm({
  projectId,
  databases,
  action,
}: {
  projectId: string;
  databases: { id: string; name: string }[];
  action: (formData: FormData) => void;
}) {
  const [type, setType] = useState<PrescreenType>("YEAR_RANGE");

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="label">Base de datos</label>
          <select name="databaseId" className="select">
            <option value="">Todas las bases</option>
            {databases.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Tipo de filtro</label>
          <select name="type" className="select" value={type} onChange={(e) => setType(e.target.value as PrescreenType)}>
            {PRESCREEN_TYPE.map((t) => (
              <option key={t} value={t}>{PRESCREEN_TYPE_LABEL[t]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Etiqueta / motivo</label>
          <input name="label" required className="input" placeholder='p. ej. "Filtro por periodo (1999-2024)"' />
        </div>
      </div>

      {type === "YEAR_RANGE" && (
        <div className="grid grid-cols-2 gap-3 max-w-xs">
          <div>
            <label className="label">Año mínimo</label>
            <input type="number" name="min" className="input" />
          </div>
          <div>
            <label className="label">Año máximo</label>
            <input type="number" name="max" className="input" />
          </div>
        </div>
      )}
      {(type === "DOC_TYPE" || type === "LANGUAGE" || type === "FIELD") && (
        <div>
          <label className="label">
            {type === "DOC_TYPE" && "Tipos de documento a excluir (separados por coma)"}
            {type === "LANGUAGE" && "Idiomas a excluir (separados por coma)"}
            {type === "FIELD" && "Términos / campos a excluir de revista o palabras clave (separados por coma)"}
          </label>
          <input name="values" className="input" placeholder={type === "DOC_TYPE" ? "Conference Paper, Book Chapter, Review" : type === "LANGUAGE" ? "Chinese, French" : "Materials Science, Chemical Engineering"} />
        </div>
      )}
      {type === "MANUAL" && (
        <p className="text-xs text-slate-500">
          Este tipo crea un registro vacío en el que luego podrás buscar y excluir manualmente artículos específicos, uno por uno, cada uno con su propio motivo.
        </p>
      )}

      <div>
        <label className="label">Comentario (justificación, se usará también en el informe)</label>
        <textarea name="comment" className="textarea" rows={2} />
      </div>

      <button className="btn-primary" type="submit">Aplicar filtro</button>
    </form>
  );
}
