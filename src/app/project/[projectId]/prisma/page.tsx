import { db } from "@/db/client";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { getPrismaCounts } from "@/lib/prisma-counts";
import { computeLayout } from "@/lib/prisma-diagram";
import { PrismaDiagram } from "@/components/PrismaDiagram";

export const dynamic = "force-dynamic";

export default async function PrismaPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const project = await db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  const counts = await getPrismaCounts(projectId);
  const layout = computeLayout(counts);

  return (
    <div>
      <PageHeader
        step={10}
        title="Diagrama de flujo PRISMA"
        description="Se genera automáticamente a partir de los registros y decisiones ya guardadas en el sistema, por lo que la aritmética siempre es consistente y trazable."
      />
      <div className="p-8 max-w-5xl space-y-6">
        <div className="grid grid-cols-4 gap-3 text-sm">
          <StatCard label="Identificados" value={counts.totalIdentified} />
          <StatCard label="Cribados" value={counts.recordsScreened} />
          <StatCard label="Evaluados a texto completo" value={counts.reportsAssessedForEligibility} />
          <StatCard label="Incluidos finalmente" value={counts.studiesIncluded} highlight />
        </div>

        <PrismaDiagram layout={layout} title={project?.titleEs || project?.name || "Diagrama PRISMA"} />

        <div className="card p-4 text-xs text-slate-500">
          <p>
            Los conteos usan como base los registros efectivamente importados al sistema por cada base de datos. Si el número que reportó la búsqueda original difiere del número importado, revisa la etapa de{" "}
            <a className="text-brand-600 hover:underline" href={`/project/${projectId}/identification`}>Identificación</a> — allí se documentan ambos valores.
          </p>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`card p-3 ${highlight ? "border-green-300 bg-green-50" : ""}`}>
      <div className="text-xl font-bold text-slate-900">{value}</div>
      <div className="text-slate-500 text-xs">{label}</div>
    </div>
  );
}
