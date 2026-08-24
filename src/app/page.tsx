import { db } from "@/db/client";
import { records } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import Link from "next/link";
import { createProject, deleteProject } from "./actions/projects";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const allProjects = await db.query.projects.findMany({ orderBy: (p, { desc }) => [desc(p.updatedAt)] });

  const counts = await Promise.all(
    allProjects.map(async (p) => {
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(records).where(eq(records.projectId, p.id));
      const [{ included }] = await db
        .select({ included: sql<number>`count(*)` })
        .from(records)
        .where(sql`${records.projectId} = ${p.id} and ${records.status} = 'INCLUDED_FINAL'`);
      return { id: p.id, total: Number(count), included: Number(included) };
    })
  );
  const countsById = Object.fromEntries(counts.map((c) => [c.id, c]));

  const totalRecords = counts.reduce((sum, c) => sum + c.total, 0);
  const totalIncluded = counts.reduce((sum, c) => sum + c.included, 0);

  return (
    <div>
      <section className="bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 text-white">
        <div className="mx-auto max-w-5xl px-6 py-12">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-400">ICOMEX PERÚ · Investigación aplicada</div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Sistema de Revisión Sistemática de Literatura</h1>
          <p className="mt-3 text-sm text-brand-100/90 max-w-2xl leading-relaxed">
            Conduce revisiones sistemáticas siguiendo la metodología PRISMA 2020 de punta a punta: protocolo, identificación,
            deduplicación, cribado en dos fases, extracción, síntesis y bibliometría, diagrama de flujo e informe final — cada
            decisión queda registrada para que el proceso sea trazable y reproducible.
          </p>
          <div className="mt-7 grid grid-cols-3 gap-6 max-w-md">
            <Stat label="Proyectos" value={allProjects.length} />
            <Stat label="Registros gestionados" value={totalRecords} />
            <Stat label="Estudios incluidos" value={totalIncluded} />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-6 py-10">
        <section className="card p-5 mb-8">
          <h2 className="text-sm font-semibold text-slate-800 mb-0.5">Nuevo proyecto de revisión</h2>
          <p className="text-xs text-slate-500 mb-4">Crea un espacio de trabajo independiente para una nueva revisión sistemática.</p>
          <form action={createProject} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="label">Nombre corto (identificador interno)</label>
              <input name="name" required className="input" placeholder="p. ej. Inteligencia de mercado 2025" />
            </div>
            <div>
              <label className="label">Título (español)</label>
              <input name="titleEs" className="input" placeholder="Título completo de la revisión" />
            </div>
            <div>
              <label className="label">Título (inglés)</label>
              <input name="titleEn" className="input" placeholder="Full review title" />
            </div>
            <div className="md:col-span-3">
              <button type="submit" className="btn-primary">Crear proyecto</button>
            </div>
          </form>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-slate-800 mb-3">Proyectos ({allProjects.length})</h2>
          {allProjects.length === 0 && (
            <p className="text-sm text-slate-500">Todavía no hay proyectos. Crea el primero arriba.</p>
          )}
          <ul className="space-y-2.5">
            {allProjects.map((p) => {
              const c = countsById[p.id] ?? { total: 0, included: 0 };
              const pct = c.total > 0 ? Math.round((c.included / c.total) * 100) : 0;
              return (
                <li key={p.id} className="card p-4 flex items-center gap-4 hover:shadow-md hover:border-brand-200 transition-all">
                  <Link href={`/project/${p.id}/protocol`} className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                    <div className="text-sm text-slate-500 truncate">{p.titleEs || p.titleEn || "Sin título aún"}</div>
                    <div className="text-xs text-slate-400 mt-1.5 flex items-center gap-2">
                      <span>{c.total} registros</span>
                      <span className="text-slate-300">·</span>
                      <span>{c.included} incluidos definitivamente</span>
                      <span className="text-slate-300">·</span>
                      <span>actualizado {formatDate(p.updatedAt)}</span>
                    </div>
                    {c.total > 0 && (
                      <div className="mt-2 h-1 w-full max-w-xs rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-accent-500" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </Link>
                  <form action={deleteProject}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn-ghost text-red-600 text-xs shrink-0" title="Eliminar proyecto">Eliminar</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-2xl font-bold tracking-tight">{value.toLocaleString("es-PE")}</div>
      <div className="text-[11px] uppercase tracking-wide text-brand-200 mt-0.5">{label}</div>
    </div>
  );
}
