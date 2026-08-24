import { db } from "@/db/client";
import { records, screening1Decisions, aiSuggestions } from "@/db/schema";
import { eq, and, like, sql, inArray } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { ScreeningRow } from "@/components/ScreeningRow";
import { AiBatchScreening1 } from "@/components/AiBatchScreening1";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const POOL_STATUSES = [
  "SCREENING1_PENDING",
  "SCREENING1_EXCLUDED",
  "SCREENING1_INCLUDED",
  "FULLTEXT_NOT_RETRIEVED",
  "FULLTEXT_RETRIEVED",
  "SCREENING2_EXCLUDED",
  "INCLUDED_FINAL",
];

export default async function Screening1Page({
  params,
  searchParams,
}: {
  params: { projectId: string };
  searchParams: { tab?: string; q?: string; page?: string };
}) {
  const { projectId } = params;
  const tab = searchParams.tab ?? "pending";
  const q = searchParams.q ?? "";
  const page = Math.max(1, Number(searchParams.page ?? "1") || 1);

  let statusFilter: string[] = POOL_STATUSES;
  if (tab === "pending") statusFilter = ["SCREENING1_PENDING"];
  if (tab === "include") statusFilter = ["SCREENING1_INCLUDED", "FULLTEXT_NOT_RETRIEVED", "FULLTEXT_RETRIEVED", "SCREENING2_EXCLUDED", "INCLUDED_FINAL"];
  if (tab === "exclude") statusFilter = ["SCREENING1_EXCLUDED"];

  const conditions = [eq(records.projectId, projectId), inArray(records.status, statusFilter)];
  if (q.trim()) conditions.push(like(records.title, `%${q.trim()}%`));

  const [{ count: total }] = await db.select({ count: sql<number>`count(*)` }).from(records).where(and(...conditions));

  const rows = await db.query.records.findMany({
    where: and(...conditions),
    with: { database: true, screening1: true },
    orderBy: (t, { asc }) => [asc(t.title)],
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  const suggestionRows = rows.length
    ? await db.query.aiSuggestions.findMany({
        where: and(inArray(aiSuggestions.recordId, rows.map((r) => r.id)), eq(aiSuggestions.stage, "SCREENING1")),
      })
    : [];
  const suggestionByRecord = new Map(suggestionRows.map((s) => [s.recordId, { decision: s.value as "INCLUDE" | "EXCLUDE", reason: s.reasoning ?? "" }]));

  const [poolTotal, pendingCount, includeCount, excludeCount] = await Promise.all([
    countByStatus(projectId, POOL_STATUSES),
    countByStatus(projectId, ["SCREENING1_PENDING"]),
    countByStatus(projectId, ["SCREENING1_INCLUDED", "FULLTEXT_NOT_RETRIEVED", "FULLTEXT_RETRIEVED", "SCREENING2_EXCLUDED", "INCLUDED_FINAL"]),
    countByStatus(projectId, ["SCREENING1_EXCLUDED"]),
  ]);

  const totalPages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));

  const tabs = [
    { key: "pending", label: `Pendientes (${pendingCount})` },
    { key: "include", label: `Incluidos (${includeCount})` },
    { key: "exclude", label: `Excluidos (${excludeCount})` },
    { key: "all", label: `Todos (${poolTotal})` },
  ];

  return (
    <div>
      <PageHeader
        step={5}
        title="Cribado — Fase 1 (título y resumen)"
        description="Lee el título y resumen de cada artículo y decide si lo incluyes o excluyes, dejando anotado el motivo cuando lo excluyas."
      />
      <div className="p-8 max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-1">
            {tabs.map((t) => (
              <Link
                key={t.key}
                href={`?tab=${t.key}`}
                className={cn("btn text-xs", tab === t.key ? "bg-slate-800 text-white" : "btn-secondary")}
              >
                {t.label}
              </Link>
            ))}
          </div>
          <form method="get" className="flex gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input name="q" defaultValue={q} placeholder="Buscar por título..." className="input w-56" />
            <button className="btn-secondary text-xs" type="submit">Buscar</button>
          </form>
        </div>

        {tab === "pending" && <AiBatchScreening1 projectId={projectId} pendingCount={pendingCount} />}

        <div className="space-y-3">
          {rows.map((r) => (
            <ScreeningRow
              key={r.id}
              projectId={projectId}
              initialSuggestion={suggestionByRecord.get(r.id) ?? null}
              record={{
                id: r.id,
                title: r.title,
                authors: r.authors ?? "",
                year: r.year,
                journal: r.journal ?? "",
                abstract: r.abstract ?? "",
                doi: r.doi ?? "",
                url: r.url ?? "",
                databaseName: r.database?.name ?? "",
                s1: {
                  abstractRead: r.screening1?.abstractRead ?? false,
                  pdfAvailable: r.screening1?.pdfAvailable ?? false,
                  fullTextCandidate: r.screening1?.fullTextCandidate ?? false,
                  decision: (r.screening1?.decision as any) ?? "PENDING",
                  exclusionReason: r.screening1?.exclusionReason ?? "",
                },
              }}
            />
          ))}
          {rows.length === 0 && <p className="text-sm text-slate-400">No hay registros en esta vista.</p>}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-2 pt-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <Link
                key={p}
                href={`?tab=${tab}&q=${encodeURIComponent(q)}&page=${p}`}
                className={cn("btn text-xs", p === page ? "bg-slate-800 text-white" : "btn-secondary")}
              >
                {p}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

async function countByStatus(projectId: string, statuses: string[]) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(records)
    .where(and(eq(records.projectId, projectId), inArray(records.status, statuses)));
  return Number(count);
}
