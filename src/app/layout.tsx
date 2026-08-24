import type { Metadata } from "next";
import "./globals.css";
import { BrandHeader } from "@/components/BrandHeader";

export const metadata: Metadata = {
  title: "Sistema RSL · ICOMEX PERÚ",
  description:
    "ICOMEX PERÚ — Herramienta para conducir revisiones sistemáticas de literatura siguiendo la metodología PRISMA 2020.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen flex flex-col font-sans antialiased bg-slate-50">
        <BrandHeader />
        <div className="flex-1 flex flex-col min-h-0">{children}</div>
      </body>
    </html>
  );
}
