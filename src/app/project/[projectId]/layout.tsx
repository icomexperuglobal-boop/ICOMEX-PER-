import { db } from "@/db/client";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Sidebar } from "@/components/Sidebar";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { projectId: string };
}) {
  const project = await db.query.projects.findFirst({ where: eq(projects.id, params.projectId) });
  if (!project) notFound();

  return (
    <div className="flex-1 flex min-h-0">
      <aside className="w-72 shrink-0 border-r border-slate-200 bg-white flex flex-col">
        <div className="p-4 border-b border-slate-200 bg-slate-50/60">
          <Link href="/" className="text-xs text-brand-600 hover:underline font-medium">
            ← Todos los proyectos
          </Link>
          <div className="mt-1.5 font-semibold text-slate-900 truncate" title={project.name}>
            {project.name}
          </div>
          <div className="text-xs text-slate-500 truncate" title={project.titleEs || project.titleEn || ""}>
            {project.titleEs || project.titleEn || "Sin título"}
          </div>
        </div>
        <div className="p-3 overflow-y-auto flex-1">
          <Sidebar projectId={project.id} />
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
    </div>
  );
}
