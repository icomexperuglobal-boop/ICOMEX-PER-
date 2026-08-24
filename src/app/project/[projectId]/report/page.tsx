import { db } from "@/db/client";
import { reportSections } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { ReportSectionEditor } from "@/components/ReportSectionEditor";
import { isAiConfigured } from "@/lib/ai";
import { REPORT_SECTION_KEYS, REPORT_SECTION_LABEL } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: { projectId: string } }) {
  const { projectId } = params;
  const sections = await db.query.reportSections.findMany({ where: eq(reportSections.projectId, projectId) });
  const byKey = Object.fromEntries(sections.map((s) => [s.key, s.content]));
  const aiReady = isAiConfigured();

  return (
    <div>
      <PageHeader
        step={11}
        title="Informe final"
        description="Redacta cada sección del informe. La metodología y los resultados pueden partir de un borrador generado automáticamente a partir de los datos ya registrados."
        actions={
          <a className="btn-primary" href={`/api/project/${projectId}/report/export`}>
            Descargar informe (.docx)
          </a>
        }
      />
      <div className="p-8 max-w-4xl space-y-6">
        {!aiReady && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2">
            La generación de borradores con IA no está configurada. Añade <code>DEEPSEEK_API_KEY</code> en el archivo <code>.env</code> y reinicia <code>npm run dev</code> para activarla
            (Metodología y Resultados igual pueden generarse a partir de las cifras del proyecto, sin IA).
          </p>
        )}
        {REPORT_SECTION_KEYS.map((key) => (
          <ReportSectionEditor
            key={key}
            projectId={projectId}
            sectionKey={key}
            label={REPORT_SECTION_LABEL[key]}
            initialContent={byKey[key] ?? ""}
          />
        ))}
        <p className="text-xs text-slate-400">
          El diagrama PRISMA no se incrusta automáticamente en el .docx — descárgalo como PNG desde la etapa anterior e insértalo manualmente donde corresponda dentro del documento.
        </p>
      </div>
    </div>
  );
}
