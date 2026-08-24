export function PageHeader({
  step,
  title,
  description,
  actions,
}: {
  step: number;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const pct = Math.round((step / 11) * 100);
  return (
    <header className="relative border-b border-slate-200 bg-white px-8 py-5 flex items-start justify-between gap-4">
      <div className="absolute top-0 left-0 h-[3px] w-full bg-slate-100">
        <div className="h-full bg-accent-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-700">
          <span>Etapa {step} de 11</span>
          <span className="text-slate-300 font-normal normal-case">·</span>
          <span className="text-slate-400 font-medium normal-case tracking-normal">{pct}% del proceso</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900 mt-0.5 tracking-tight">{title}</h1>
        {description && <p className="text-sm text-slate-500 mt-1 max-w-3xl">{description}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  );
}
