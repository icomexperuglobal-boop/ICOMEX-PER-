import { db } from "@/db/client";
import { protocols, researchQuestions, criteria, searchDatabases } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import {
  updateProtocol,
  addResearchQuestion,
  deleteResearchQuestion,
  addCriterion,
  deleteCriterion,
} from "@/app/actions/protocol";
import { addSearchDatabase, deleteSearchDatabase, updateSearchDatabase } from "@/app/actions/search-databases";
import { ProtocolAiGenerator } from "@/components/ProtocolAiGenerator";
import { isAiConfigured } from "@/lib/ai";

export const dynamic = "force-dynamic";

export default async function ProtocolPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
  if (!protocol) return <div className="p-8">Protocolo no encontrado.</div>;

  const [rqs, allCriteria, dbs] = await Promise.all([
    db.query.researchQuestions.findMany({ where: eq(researchQuestions.protocolId, protocol.id), orderBy: (t, { asc }) => [asc(t.order)] }),
    db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id), orderBy: (t, { asc }) => [asc(t.order)] }),
    db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)] }),
  ]);

  const inclusion = allCriteria.filter((c) => c.type === "INCLUSION");
  const exclusion = allCriteria.filter((c) => c.type === "EXCLUSION");

  return (
    <div>
      <PageHeader
        step={1}
        title="Protocolo"
        description="Objetivo, preguntas de investigación, criterios de inclusión/exclusión y estrategia de búsqueda — todo definido antes de buscar, para no sesgar los resultados."
      />
      <div className="p-8 max-w-4xl space-y-8">
        <ProtocolAiGenerator projectId={projectId} aiReady={isAiConfigured()} />

        <section className="card p-5">
          <h2 className="font-semibold text-slate-800 mb-3">Objetivo y alcance</h2>
          <form action={updateProtocol} className="space-y-3">
            <input type="hidden" name="projectId" value={projectId} />
            <div>
              <label className="label">Objetivo de la revisión</label>
              <textarea name="objective" defaultValue={protocol.objective ?? ""} className="textarea" rows={3} placeholder="¿Qué busca lograr esta revisión sistemática?" />
            </div>
            <div>
              <label className="label">Justificación / antecedentes</label>
              <textarea name="background" defaultValue={protocol.background ?? ""} className="textarea" rows={3} placeholder="¿Por qué es relevante esta revisión?" />
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-xs">
              <div>
                <label className="label">Año desde</label>
                <input type="number" name="yearFrom" defaultValue={protocol.yearFrom ?? ""} className="input" />
              </div>
              <div>
                <label className="label">Año hasta</label>
                <input type="number" name="yearTo" defaultValue={protocol.yearTo ?? ""} className="input" />
              </div>
            </div>
            <button className="btn-primary" type="submit">Guardar</button>
          </form>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold text-slate-800 mb-3">Preguntas de investigación</h2>
          <ul className="space-y-2 mb-3">
            {rqs.map((rq) => (
              <li key={rq.id} className="flex items-start gap-2 text-sm">
                <span className="badge bg-brand-50 text-brand-700 shrink-0">{rq.code}</span>
                <span className="flex-1">{rq.text}</span>
                <form action={deleteResearchQuestion}>
                  <input type="hidden" name="id" value={rq.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <button className="text-xs text-red-600 hover:underline">Eliminar</button>
                </form>
              </li>
            ))}
            {rqs.length === 0 && <li className="text-sm text-slate-400">Aún no hay preguntas de investigación.</li>}
          </ul>
          <form action={addResearchQuestion} className="flex gap-2">
            <input type="hidden" name="projectId" value={projectId} />
            <input name="code" placeholder="RQ1" className="input w-20" />
            <input name="text" placeholder="Redacta la pregunta de investigación..." className="input flex-1" required />
            <button className="btn-secondary shrink-0" type="submit">Añadir</button>
          </form>
        </section>

        <section className="grid grid-cols-2 gap-5">
          <div className="card p-5">
            <h2 className="font-semibold text-slate-800 mb-3">Criterios de inclusión</h2>
            <ul className="space-y-2 mb-3">
              {inclusion.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-sm">
                  <span className="text-green-600">✓</span>
                  <span className="flex-1">{c.text}</span>
                  <form action={deleteCriterion}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-red-600 hover:underline">Eliminar</button>
                  </form>
                </li>
              ))}
              {inclusion.length === 0 && <li className="text-sm text-slate-400">Ninguno aún.</li>}
            </ul>
            <form action={addCriterion} className="flex gap-2">
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="type" value="INCLUSION" />
              <input name="text" placeholder="Nuevo criterio de inclusión..." className="input flex-1" required />
              <button className="btn-secondary shrink-0" type="submit">Añadir</button>
            </form>
          </div>
          <div className="card p-5">
            <h2 className="font-semibold text-slate-800 mb-3">Criterios de exclusión</h2>
            <ul className="space-y-2 mb-3">
              {exclusion.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-sm">
                  <span className="text-red-600">✕</span>
                  <span className="flex-1">{c.text}</span>
                  <form action={deleteCriterion}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-red-600 hover:underline">Eliminar</button>
                  </form>
                </li>
              ))}
              {exclusion.length === 0 && <li className="text-sm text-slate-400">Ninguno aún.</li>}
            </ul>
            <form action={addCriterion} className="flex gap-2">
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="type" value="EXCLUSION" />
              <input name="text" placeholder="Nuevo criterio de exclusión..." className="input flex-1" required />
              <button className="btn-secondary shrink-0" type="submit">Añadir</button>
            </form>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold text-slate-800 mb-1">Bases de datos y estrategia de búsqueda</h2>
          <p className="text-xs text-slate-500 mb-3">
            Define en qué bases vas a buscar y la cadena de búsqueda adaptada a la sintaxis de cada una, para que cualquier persona pueda repetir exactamente tu búsqueda.
          </p>
          <div className="space-y-4 mb-4">
            {dbs.map((d) => (
              <div key={d.id} className="border border-slate-200 rounded-md p-3">
                <div className="flex items-center justify-end gap-2 mb-2">
                  <form action={deleteSearchDatabase}>
                    <input type="hidden" name="id" value={d.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-red-600 hover:underline">Eliminar base</button>
                  </form>
                </div>
                <form action={updateSearchDatabase} className="space-y-2">
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <input name="name" defaultValue={d.name} className="input font-medium w-64" />
                  <div>
                    <label className="label">Cadena de búsqueda</label>
                    <textarea name="searchString" defaultValue={d.searchString ?? ""} className="textarea font-mono text-xs" rows={2} />
                  </div>
                  <div>
                    <label className="label">Notas de sintaxis / adaptación</label>
                    <input name="notes" defaultValue={d.notes ?? ""} className="input" />
                  </div>
                  <button className="btn-secondary" type="submit">Guardar</button>
                </form>
              </div>
            ))}
            {dbs.length === 0 && <p className="text-sm text-slate-400">Aún no has añadido bases de datos.</p>}
          </div>
          <form action={addSearchDatabase} className="flex gap-2">
            <input type="hidden" name="projectId" value={projectId} />
            <input name="name" placeholder="Nombre de la base (p. ej. Scopus)" className="input flex-1" required />
            <button className="btn-secondary shrink-0" type="submit">Añadir base de datos</button>
          </form>
        </section>
      </div>
    </div>
  );
}
