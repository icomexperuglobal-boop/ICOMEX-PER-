"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STAGES } from "@/types/domain";
import { cn } from "@/lib/utils";

export function Sidebar({ projectId }: { projectId: string }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-0.5">
      {STAGES.map((s, i) => {
        const href = `/project/${projectId}/${s.href}`;
        const active = pathname === href;
        return (
          <Link
            key={s.key}
            href={href}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
              active ? "bg-brand-700 text-white font-medium shadow-sm" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                active ? "bg-white/20" : "bg-slate-200 text-slate-600 group-hover:bg-slate-300"
              )}
            >
              {i + 1}
            </span>
            <span className="truncate">{s.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
