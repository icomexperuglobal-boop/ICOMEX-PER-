import { db } from "@/db/client";
import { searchDatabases, records } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { ImportPanel } from "@/components/ImportPanel";
import { updateSearchDatabase, addSearchDatabase } from "@/app/actions/search-databases";
import { deleteRecordsForDatabase } from "@/app/actions/import";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function IdentificationPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const dbs = await db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)] });

  const importedCounts = await Promise.all(
    dbs.map(async (d) => {
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(records).where(eq(records.databaseId, d.id));
      return Number(count);
    })
  );

  const totalReported = dbs.reduce((s, d) => s + (d.recordsReported ?? 0), 0);
  const totalImported = importedCounts.reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHeader
        step={2}
        title="Identificación"
        description="Ejecuta la búsqueda en cada base de datos, registra cuántos registros arrojó y carga sus resultados con todos los metadatos."
      />
      <div className="p-8 max-w-5xl space-y-6">
        <div className="card p-4 flex gap-8 text-sm">
          <div>
            <div className="text-2xl font-bold text-slate-900">{totalReported}</div>
            <div className="text-slate-500">Registros reportados por las búsquedas</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{totalImported}</div>
            <div className="text-slate-500">Registros importados al sistema</div>
          </div>
          {totalReported !== totalImported && (
            <div className="flex-1 text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-xs self-center">
              Estos números difieren: es normal si aún no importas todos los resultados reportados, o si exportaste solo una muestra. El diagrama PRISMA usará los registros efectivamente importados como base de todo el cálculo, para que la aritmética sea siempre consistente.
            </div>
          )}
        </div>

        {dbs.length === 0 && (
          <div className="card p-5 text-sm text-slate-500">
            Aún no has definido bases de datos. Ve al <a className="text-brand-600 hover:underline" href={`/project/${projectId}/protocol`}>protocolo</a> para añadirlas.
          </div>
        )}

        {dbs.map((d, i) => (
          <section key={d.id} className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-slate-800">{d.name}</h2>
              <span className="badge bg-slate-100 text-slate-600">{importedCounts[i]} registros importados</span>
            </div>

            <form action={updateSearchDatabase} className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <input type="hidden" name="id" value={d.id} />
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="name" value={d.name} />
              <input type="hidden" name="searchString" value={d.searchString ?? ""} />
              <div>
                <label className="label">Registros que arrojó la búsqueda</label>
                <input type="number" name="recordsReported" defaultValue={d.recordsReported ?? 0} className="input" />
              </div>
              <div>
                <label className="label">Fecha de búsqueda</label>
                <input type="date" name="dateSearched" defaultValue={d.dateSearched ? new Date(d.dateSearched).toISOString().slice(0, 10) : ""} className="input" />
              </div>
              <div>
                <label className="label">Notas</label>
                <input name="notes" defaultValue={d.notes ?? ""} className="input" />
              </div>
              <div className="md:col-span-3">
                <button className="btn-secondary" type="submit">Guardar</button>
              </div>
            </form>

            <div className="border-t border-slate-100 pt-4">
              <ImportPanel projectId={projectId} databaseId={d.id} databaseName={d.name} />
              {importedCounts[i] > 0 && (
                <form action={deleteRecordsForDatabase} className="mt-2">
                  <input type="hidden" name="databaseId" value={d.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <button className="text-xs text-red-600 hover:underline">Eliminar los {importedCounts[i]} registros importados de esta base y volver a empezar</button>
                </form>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
