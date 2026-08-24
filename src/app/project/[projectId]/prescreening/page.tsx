import { db } from "@/db/client";
import { prescreenFilterSteps, searchDatabases } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { addPrescreenStep, deletePrescreenStep } from "@/app/actions/prescreen";
import { PRESCREEN_TYPE_LABEL } from "@/types/domain";
import { ManualExclusionPicker } from "@/components/ManualExclusionPicker";
import { PrescreenStepForm } from "@/components/PrescreenStepForm";

export const dynamic = "force-dynamic";

export default async function PrescreeningPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const [steps, dbs] = await Promise.all([
    db.query.prescreenFilterSteps.findMany({ where: eq(prescreenFilterSteps.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)], with: { database: true } }),
    db.query.searchDatabases.findMany({ where: eq(searchDatabases.projectId, projectId) }),
  ]);

  const totalExcluded = steps.reduce((s, st) => s + (st.excludedCount ?? 0), 0);

  return (
    <div>
      <PageHeader
        step={4}
        title="Pre-cribado"
        description="Filtra automáticamente por año, tipo de documento, idioma o campo temático antes del cribado manual — cada exclusión queda registrada con su motivo."
      />
      <div className="p-8 max-w-5xl space-y-6">
        <div className="card p-4 flex gap-8 text-sm">
          <div>
            <div className="text-2xl font-bold text-slate-900">{steps.length}</div>
            <div className="text-slate-500">Filtros aplicados</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{totalExcluded}</div>
            <div className="text-slate-500">Registros excluidos en esta etapa</div>
          </div>
        </div>

        <section className="card p-5">
          <h2 className="font-semibold text-slate-800 mb-3">Registrar un nuevo filtro</h2>
          <PrescreenStepForm projectId={projectId} databases={dbs.map((d) => ({ id: d.id, name: d.name }))} action={addPrescreenStep} />
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold text-slate-800">Historial de filtros (por orden de aplicación)</h2>
          {steps.length === 0 && <p className="text-sm text-slate-400">Aún no se ha aplicado ningún filtro.</p>}
          {steps.map((s) => (
            <div key={s.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900">{s.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {PRESCREEN_TYPE_LABEL[s.type as keyof typeof PRESCREEN_TYPE_LABEL]} · {s.database?.name ?? "Todas las bases"}
                  </div>
                  {s.comment && <p className="text-sm text-slate-600 mt-2">{s.comment}</p>}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm">
                    <span className="text-slate-400">{s.articlesBefore}</span>
                    <span className="mx-1 text-slate-300">→</span>
                    <span className="font-semibold text-slate-900">{s.articlesAfter}</span>
                  </div>
                  <div className="text-xs text-red-600">−{s.excludedCount} excluidos</div>
                  <form action={deletePrescreenStep} className="mt-1">
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-slate-400 hover:text-red-600 hover:underline">Deshacer filtro</button>
                  </form>
                </div>
              </div>
              {s.type === "MANUAL" && <ManualExclusionPicker projectId={projectId} stepId={s.id} />}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
