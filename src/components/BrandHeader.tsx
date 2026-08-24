import Link from "next/link";

/**
 * Barra institucional fija en la parte superior de toda la aplicación
 * (aparece en el dashboard y en todas las páginas de un proyecto). Es el
 * único lugar donde se afirma la identidad de marca de forma persistente —
 * el resto de la interfaz se mantiene limpia y funcional.
 */
export function BrandHeader() {
  return (
    <header className="h-14 shrink-0 flex items-center gap-3 px-5 bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 text-white shadow-md relative z-30">
      <Link href="/" className="flex items-center gap-3 min-w-0 shrink-0">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/95 p-1 shadow-sm">
          <img src="/icomex-logo.png" alt="ICOMEX PERÚ" className="h-full w-full object-contain" />
        </span>
        <span className="leading-tight min-w-0">
          <span className="block text-sm font-semibold tracking-wide truncate">ICOMEX PERÚ</span>
          <span className="block text-[11px] text-brand-200 truncate">Sistema RSL · Metodología PRISMA 2020</span>
        </span>
      </Link>
      <div className="ml-auto hidden sm:flex items-center gap-2 text-[11px] font-medium text-brand-100/90 border border-white/15 bg-white/5 rounded-full px-3 py-1">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent-400 shadow-[0_0_6px_rgba(19,236,113,0.8)]" />
        Revisión Sistemática de Literatura
      </div>
    </header>
  );
}
