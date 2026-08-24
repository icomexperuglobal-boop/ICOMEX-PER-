import { db } from "@/db/client";
import { records, synthesisThemes, synthesisNotes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { addTheme, deleteTheme, addNote, updateNote, deleteNote } from "@/app/actions/synthesis";
import { ThemeAssignmentGrid } from "@/components/ThemeAssignmentGrid";
import { BibliometricsCharts } from "@/components/BibliometricsCharts";
import { countBy, countByMultiValue, topN } from "@/lib/bibliometrics";
import { SYNTHESIS_NOTE_TYPE } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SynthesisPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;

  const [themes, notes, included] = await Promise.all([
    db.query.synthesisThemes.findMany({ where: eq(synthesisThemes.projectId, projectId) }),
    db.query.synthesisNotes.findMany({ where: eq(synthesisNotes.projectId, projectId), orderBy: (t, { asc }) => [asc(t.order)] }),
    db.query.records.findMany({
      where: and(eq(records.projectId, projectId), eq(records.status, "INCLUDED_FINAL")),
      with: { database: true, recordThemes: true },
    }),
  ]);

  const byYear = countBy(included.map((r) => (r.year ? String(r.year) : "s/f"))).sort((a, b) => a.key.localeCompare(b.key));
  const byDatabase = countBy(included.map((r) => r.database?.name ?? "—"));
  const byDocType = countBy(included.map((r) => r.docType || "Sin especificar"));
  const byCountry = topN(countByMultiValue(included.map((r) => r.countryOfStudy || "")), 8);

  const qualitativeNotes = notes.filter((n) => n.noteType === "QUALITATIVE");
  const quantitativeNotes = notes.filter((n) => n.noteType === "QUANTITATIVE");

  return (
    <div>
      <PageHeader
        step={9}
        title="Síntesis y bibliometría"
        description="Organiza los hallazgos por categorías temáticas, redacta la síntesis cualitativa/cuantitativa y caracteriza el campo con bibliometría descriptiva."
      />
      <div className="p-8 max-w-6xl space-y-8">
        <section>
          <h2 className="font-semibold text-slate-800 mb-3">Bibliometría ({included.length} estudios incluidos)</h2>
          {included.length === 0 ? (
            <p className="text-sm text-slate-400">Aún no hay estudios incluidos definitivamente.</p>
          ) : (
            <BibliometricsCharts byYear={byYear} byDatabase={byDatabase} byDocType={byDocType} byCountry={byCountry} />
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold text-slate-800 mb-3">Categorías temáticas (síntesis cualitativa)</h2>
          <ul className="flex flex-wrap gap-2 mb-3">
            {themes.map((t) => (
              <li key={t.id} className="badge" style={{ background: `${t.color ?? "#2563eb"}20`, color: t.color ?? "#2563eb" }}>
                {t.name}
                <form action={deleteTheme} className="inline ml-1">
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="projectId" value={projectId} />
                  <button className="ml-1">✕</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addTheme} className="flex gap-2 mb-4">
            <input type="hidden" name="projectId" value={projectId} />
            <input name="name" placeholder="Nombre de la categoría" className="input flex-1" required />
            <input name="description" placeholder="Descripción (opcional)" className="input flex-1" />
            <input name="color" type="color" defaultValue="#2563eb" className="w-10 h-9 rounded border border-slate-300" />
            <button className="btn-secondary shrink-0" type="submit">Añadir</button>
          </form>
          <ThemeAssignmentGrid
            projectId={projectId}
            themes={themes.map((t) => ({ id: t.id, name: t.name, color: t.color ?? "#2563eb" }))}
            rows={included.map((r) => ({ id: r.id, title: r.title, themeIds: r.recordThemes.map((rt) => rt.themeId) }))}
          />
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <NotesColumn projectId={projectId} type="QUALITATIVE" title="Notas de síntesis cualitativa" notes={qualitativeNotes} />
          <NotesColumn projectId={projectId} type="QUANTITATIVE" title="Notas de síntesis cuantitativa / meta-análisis" notes={quantitativeNotes} />
        </section>
      </div>
    </div>
  );
}

function NotesColumn({ projectId, type, title, notes }: { projectId: string; type: string; title: string; notes: any[] }) {
  return (
    <div className="card p-5">
      <h2 className="font-semibold text-slate-800 mb-3">{title}</h2>
      <div className="space-y-3 mb-4">
        {notes.map((n) => (
          <div key={n.id} className="border border-slate-200 rounded-md p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-sm">{n.title}</span>
              <form action={deleteNote}>
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="projectId" value={projectId} />
                <button className="text-xs text-red-600 hover:underline">Eliminar</button>
              </form>
            </div>
            <form action={updateNote}>
              <input type="hidden" name="id" value={n.id} />
              <input type="hidden" name="projectId" value={projectId} />
              <textarea name="content" defaultValue={n.content} className="textarea text-sm" rows={4} />
              <button className="btn-ghost text-xs mt-1" type="submit">Guardar</button>
            </form>
          </div>
        ))}
        {notes.length === 0 && <p className="text-sm text-slate-400">Sin notas todavía.</p>}
      </div>
      <form action={addNote} className="flex gap-2">
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="noteType" value={type} />
        <input name="title" placeholder="Título de la nota" className="input flex-1" required />
        <button className="btn-secondary shrink-0" type="submit">Añadir</button>
      </form>
    </div>
  );
}
