import { db } from "@/db/client";
import { records } from "@/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { FullTextRow } from "@/components/FullTextRow";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FullTextPage({
  params,
  searchParams,
}: {
  params: { projectId: string };
  searchParams: { tab?: string };
}) {
  const { projectId } = params;
  const tab = searchParams.tab ?? "pending";

  const statusMap: Record<string, string[]> = {
    pending: ["SCREENING1_INCLUDED"],
    retrieved: ["FULLTEXT_RETRIEVED", "SCREENING2_EXCLUDED", "INCLUDED_FINAL"],
    notretrieved: ["FULLTEXT_NOT_RETRIEVED"],
    all: ["SCREENING1_INCLUDED", "FULLTEXT_RETRIEVED", "SCREENING2_EXCLUDED", "INCLUDED_FINAL", "FULLTEXT_NOT_RETRIEVED"],
  };
  const statuses = statusMap[tab] ?? statusMap.pending;

  const rows = await db.query.records.findMany({
    where: and(eq(records.projectId, projectId), inArray(records.status, statuses)),
    with: { fullTextRetrieval: true },
    orderBy: (t, { asc }) => [asc(t.title)],
  });

  const counts = await Promise.all(
    Object.entries(statusMap).map(async ([key, sts]) => {
      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(records).where(and(eq(records.projectId, projectId), inArray(records.status, sts)));
      return [key, Number(count)] as const;
    })
  );
  const countByTab = Object.fromEntries(counts);

  const tabs = [
    { key: "pending", label: `Por buscar (${countByTab.pending})` },
    { key: "retrieved", label: `Recuperados (${countByTab.retrieved})` },
    { key: "notretrieved", label: `No recuperados (${countByTab.notretrieved})` },
    { key: "all", label: `Todos (${countByTab.all})` },
  ];

  return (
    <div>
      <PageHeader
        step={6}
        title="Recuperación de texto completo"
        description="Para los artículos incluidos en la fase 1, consigue el PDF o el acceso al texto completo. Los que no logres conseguir quedan registrados como una limitación del proceso."
      />
      <div className="p-8 max-w-4xl space-y-4">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <Link key={t.key} href={`?tab=${t.key}`} className={cn("btn text-xs", tab === t.key ? "bg-slate-800 text-white" : "btn-secondary")}>
              {t.label}
            </Link>
          ))}
        </div>
        <div className="space-y-3">
          {rows.map((r) => (
            <FullTextRow
              key={r.id}
              projectId={projectId}
              record={{
                id: r.id,
                title: r.title,
                authors: r.authors ?? "",
                year: r.year,
                url: r.url ?? "",
                retrieved: r.fullTextRetrieval?.retrieved ?? null,
                notRetrievedReason: r.fullTextRetrieval?.notRetrievedReason ?? "",
                fullTextContent: r.fullTextRetrieval?.fullTextContent ?? "",
              }}
            />
          ))}
          {rows.length === 0 && <p className="text-sm text-slate-400">No hay registros en esta vista.</p>}
        </div>
      </div>
    </div>
  );
}
