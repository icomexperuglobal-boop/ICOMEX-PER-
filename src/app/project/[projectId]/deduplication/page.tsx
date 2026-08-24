import { db } from "@/db/client";
import { duplicateCandidates, records } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { scanForDuplicates, confirmDuplicate, rejectDuplicate } from "@/app/actions/dedup";

export const dynamic = "force-dynamic";

export default async function DeduplicationPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;

  const pending = await db.query.duplicateCandidates.findMany({
    where: and(eq(duplicateCandidates.projectId, projectId), eq(duplicateCandidates.status, "PENDING")),
    with: { recordA: { with: { database: true } }, recordB: { with: { database: true } } },
  });

  const [{ confirmed }] = await db
    .select({ confirmed: sql<number>`count(*)` })
    .from(duplicateCandidates)
    .where(and(eq(duplicateCandidates.projectId, projectId), eq(duplicateCandidates.status, "CONFIRMED")));
  const [{ removed }] = await db
    .select({ removed: sql<number>`count(*)` })
    .from(records)
    .where(and(eq(records.projectId, projectId), eq(records.isDuplicate, true)));

  return (
    <div>
      <PageHeader
        step={3}
        title="Deduplicación"
        description="Detecta automáticamente registros repetidos entre bases de datos (por DOI y similitud de título) y confirma manualmente cada caso antes de eliminarlo."
        actions={
          <form action={scanForDuplicates}>
            <input type="hidden" name="projectId" value={projectId} />
            <button className="btn-primary" type="submit">Buscar duplicados</button>
          </form>
        }
      />
      <div className="p-8 max-w-5xl space-y-6">
        <div className="card p-4 flex gap-8 text-sm">
          <div>
            <div className="text-2xl font-bold text-slate-900">{pending.length}</div>
            <div className="text-slate-500">Candidatos pendientes de revisión</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{Number(removed)}</div>
            <div className="text-slate-500">Duplicados confirmados y eliminados</div>
          </div>
        </div>

        {pending.length === 0 && (
          <div className="card p-5 text-sm text-slate-500">
            No hay candidatos pendientes. Pulsa "Buscar duplicados" para analizar los registros importados por DOI y similitud de título.
          </div>
        )}

        <div className="space-y-4">
          {pending.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="badge bg-amber-50 text-amber-700">
                  {c.method === "DOI" ? "Coincidencia por DOI" : `Similitud de título ${(c.similarity! * 100).toFixed(0)}%`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <RecordCard record={c.recordA} />
                <RecordCard record={c.recordB} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={confirmDuplicate}>
                  <input type="hidden" name="candidateId" value={c.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="keepId" value={c.recordAId} />
                  <input type="hidden" name="duplicateId" value={c.recordBId} />
                  <button className="btn-primary text-xs" type="submit">Es duplicado — conservar A, eliminar B</button>
                </form>
                <form action={confirmDuplicate}>
                  <input type="hidden" name="candidateId" value={c.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="keepId" value={c.recordBId} />
                  <input type="hidden" name="duplicateId" value={c.recordAId} />
                  <button className="btn-secondary text-xs" type="submit">Es duplicado — conservar B, eliminar A</button>
                </form>
                <form action={rejectDuplicate}>
                  <input type="hidden" name="candidateId" value={c.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <button className="btn-ghost text-xs" type="submit">No es duplicado</button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RecordCard({ record }: { record: any }) {
  return (
    <div className="border border-slate-200 rounded-md p-3 text-sm">
      <div className="font-medium text-slate-900">{record.title}</div>
      <div className="text-xs text-slate-500 mt-1">{record.authors}</div>
      <div className="text-xs text-slate-400 mt-1">
        {record.year ?? "s/f"} · {record.database?.name} · DOI: {record.doi || "—"}
      </div>
    </div>
  );
}
