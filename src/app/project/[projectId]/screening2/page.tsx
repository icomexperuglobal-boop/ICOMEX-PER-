import { db } from "@/db/client";
import { records, criteria, protocols, qualityCriteria } from "@/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { Screening2Panel } from "@/components/Screening2Panel";
import { addQualityCriterion, deleteQualityCriterion } from "@/app/actions/quality";
import { parseQualityOptions } from "@/lib/quality";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function Screening2Page({
  params,
  searchParams,
}: {
  params: { projectId: string };
  searchParams: { tab?: string };
}) {
  const { projectId } = params;
  const tab = searchParams.tab ?? "pending";

  const statusMap: Record<string, string[]> = {
    pending: ["FULLTEXT_RETRIEVED"],
    selected: ["INCLUDED_FINAL"],
    excluded: ["SCREENING2_EXCLUDED"],
    all: ["FULLTEXT_RETRIEVED", "INCLUDED_FINAL", "SCREENING2_EXCLUDED"],
  };
  const statuses = statusMap[tab] ?? statusMap.pending;

  const protocol = await db.query.protocols.findFirst({ where: eq(protocols.projectId, projectId) });
  const protocolCriteria = protocol ? await db.query.criteria.findMany({ where: eq(criteria.protocolId, protocol.id), orderBy: (t, { asc }) => [asc(t.order)] }) : [];
  const qCriteria = await db.query.qualityCriteria.findMany({ where: eq(qualityCriteria.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)] });

  const rows = await db.query.records.findMany({
    where: and(eq(records.projectId, projectId), inArray(records.status, statuses)),
    with: { criterionAssessments: true, qualityResponses: true, screening2: true },
    orderBy: (t, { asc }) => [asc(t.title)],
  });

  const counts = await Promise.all(
    Object.entries(statusMap).map(async ([key, sts]) => {
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(records).where(and(eq(records.projectId, projectId), inArray(records.status, sts)));
      return [key, Number(count)] as const;
    })
  );
  const countByTab = Object.fromEntries(counts);

  const qCriteriaLite = qCriteria.map((c) => ({ id: c.id, category: c.category, text: c.text, weight: c.weight ?? 1, options: parseQualityOptions(c.options ?? "[]") }));

  const tabs = [
    { key: "pending", label: `Por evaluar (${countByTab.pending})` },
    { key: "selected", label: `Seleccionados (${countByTab.selected})` },
    { key: "excluded", label: `Excluidos (${countByTab.excluded})` },
    { key: "all", label: `Todos (${countByTab.all})` },
  ];

  return (
    <div>
      <PageHeader
        step={7}
        title="Cribado — Fase 2 (texto completo y calidad)"
        description="Con el texto completo en mano, vuelve a aplicar los criterios con más profundidad y evalúa la calidad metodológica con una rúbrica puntuada."
      />
      <div className="p-8 max-w-4xl space-y-6">
        <details className="card p-4">
          <summary className="cursor-pointer font-semibold text-slate-800 text-sm">Configurar rúbrica de calidad ({qCriteria.length} preguntas)</summary>
          <div className="mt-3 space-y-3">
            <ul className="space-y-1">
              {qCriteria.map((c) => (
                <li key={c.id} className="flex items-center gap-2 text-sm">
                  <span className="badge bg-slate-100 text-slate-600 shrink-0">{c.category}</span>
                  <span className="flex-1">{c.text}</span>
                  <span className="text-xs text-slate-400">peso {c.weight}</span>
                  <form action={deleteQualityCriterion}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="projectId" value={projectId} />
                    <button className="text-xs text-red-600 hover:underline">Eliminar</button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={addQualityCriterion} className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input type="hidden" name="projectId" value={projectId} />
              <input name="category" placeholder="Categoría (p. ej. Evaluación Temática)" className="input" required />
              <input name="text" placeholder="Pregunta" className="input md:col-span-2" required />
              <input name="weight" type="number" step="0.1" defaultValue={1} placeholder="Peso" className="input" />
              <input name="options" placeholder='Opciones "SI:1, PARCIAL:0.5, NO:0" (opcional)' className="input md:col-span-4" />
              <button className="btn-secondary md:col-span-4" type="submit">Añadir pregunta</button>
            </form>
          </div>
        </details>

        <div className="flex gap-1">
          {tabs.map((t) => (
            <Link key={t.key} href={`?tab=${t.key}`} className={cn("btn text-xs", tab === t.key ? "bg-slate-800 text-white" : "btn-secondary")}>
              {t.label}
            </Link>
          ))}
        </div>

        <div className="space-y-3">
          {rows.map((r) => {
            const assessments = Object.fromEntries(r.criterionAssessments.map((a) => [a.criterionId, { met: a.met as any, note: a.note ?? "" }]));
            const responses = Object.fromEntries(r.qualityResponses.map((qr) => [qr.criterionId, { selectedLabel: qr.selectedLabel ?? "", score: qr.score ?? 0 }]));
            return (
              <Screening2Panel
                key={r.id}
                projectId={projectId}
                record={{ id: r.id, title: r.title, authors: r.authors ?? "", year: r.year, abstract: r.abstract ?? "" }}
                protocolCriteria={protocolCriteria.map((c) => ({ id: c.id, type: c.type as any, text: c.text }))}
                qualityCriteriaList={qCriteriaLite}
                initial={{
                  assessments,
                  responses,
                  decision: (r.screening2?.decision as any) ?? "PENDING",
                  exclusionReason: r.screening2?.exclusionReason ?? "",
                  totalScore: r.screening2?.totalScore ?? 0,
                }}
              />
            );
          })}
          {rows.length === 0 && <p className="text-sm text-slate-400">No hay registros en esta vista.</p>}
        </div>
      </div>
    </div>
  );
}
