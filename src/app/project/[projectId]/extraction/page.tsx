import { db } from "@/db/client";
import { extractionFieldDefs, records } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { addExtractionField, deleteExtractionField } from "@/app/actions/extraction";
import { ExtractionGrid } from "@/components/ExtractionGrid";

export const dynamic = "force-dynamic";

export default async function ExtractionPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const fields = await db.query.extractionFieldDefs.findMany({ where: eq(extractionFieldDefs.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)] });
  const included = await db.query.records.findMany({
    where: and(eq(records.projectId, projectId), eq(records.status, "INCLUDED_FINAL")),
    with: { extractionValues: true },
    orderBy: (t, { asc }) => [asc(t.title)],
  });

  const fieldsLite = fields.map((f) => ({
    id: f.id,
    label: f.label,
    fieldType: f.fieldType as any,
    options: JSON.parse(f.options || "[]"),
  }));

  const rows = included.map((r) => ({
    id: r.id,
    title: r.title,
    authors: r.authors ?? "",
    year: r.year,
    values: Object.fromEntries(r.extractionValues.map((v) => [v.fieldDefId, v.value ?? ""])),
  }));

  return (
    <div>
      <PageHeader
        step={8}
        title="Extracción de datos"
        description="Define los campos que necesitas según el tema de tu revisión y regístralos de forma sistemática para cada estudio incluido."
      />
      <div className="p-8 max-w-6xl space-y-6">
        <details className="card p-4" open={fields.length === 0}>
          <summary className="cursor-pointer font-semibold text-slate-800 text-sm">Campos de extracción ({fields.length})</summary>
          <div className="mt-3 space-y-3">
            <ul className="space-y-1">
              {fields.map((f) => (
                <li key={f.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">{f.label}</span>
                  <span className="badge bg-slate-100 text-slate-600">{f.fieldType}</span>
                  <form action={deleteExtractionField}>
                    <input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-red-600 hover:underline">Eliminar</button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={addExtractionField} className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input type="hidden" name="projectId" value={projectId} />
              <input name="label" placeholder="Nombre del campo (p. ej. Tamaño de muestra)" className="input md:col-span-2" required />
              <select name="fieldType" className="select">
                <option value="TEXT">Texto corto</option>
                <option value="LONGTEXT">Texto largo</option>
                <option value="NUMBER">Número</option>
                <option value="SELECT">Lista (opciones)</option>
              </select>
              <input name="options" placeholder="Opciones separadas por coma (solo para lista)" className="input" />
              <button className="btn-secondary md:col-span-4" type="submit">Añadir campo</button>
            </form>
          </div>
        </details>

        <ExtractionGrid projectId={projectId} fields={fieldsLite} rows={rows} />
      </div>
    </div>
  );
}
