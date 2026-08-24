"use client";

import { useRef } from "react";
import type { DiagramLayout } from "@/lib/prisma-diagram";

export function PrismaDiagram({ layout, title }: { layout: DiagramLayout; title: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  function downloadSvg() {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = `<?xml version="1.0" standalone="no"?>\n` + serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "diagrama_prisma.svg";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPng() {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = layout.width * scale;
      canvas.height = layout.height * scale;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = "diagrama_prisma.png";
        a.click();
        URL.revokeObjectURL(pngUrl);
      });
    };
    img.src = url;
  }

  return (
    <div>
      <div className="flex gap-2 mb-3">
        <button className="btn-secondary text-xs" onClick={downloadSvg}>Descargar SVG</button>
        <button className="btn-secondary text-xs" onClick={downloadPng}>Descargar PNG</button>
      </div>
      <div className="card p-4 overflow-x-auto">
        <svg ref={svgRef} width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} xmlns="http://www.w3.org/2000/svg" fontFamily="Arial, sans-serif">
          <rect x={0} y={0} width={layout.width} height={layout.height} fill="#ffffff" />
          <text x={layout.width / 2} y={20} textAnchor="middle" fontSize={14} fontWeight={700} fill="#0f172a">
            {title}
          </text>
          <defs>
            <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#475569" />
            </marker>
          </defs>

          {layout.sectionLabels.map((s, i) => (
            <g key={i}>
              <rect x={4} y={s.y} width={20} height={s.height} fill="#f1f5f9" stroke="#cbd5e1" />
              <text
                x={14}
                y={s.y + s.height / 2}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="#334155"
                transform={`rotate(-90 14 ${s.y + s.height / 2})`}
              >
                {s.text}
              </text>
            </g>
          ))}

          {layout.arrows.map((a, i) => (
            <line key={i} x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} stroke="#475569" strokeWidth={1.5} markerEnd="url(#arrowhead)" />
          ))}

          {layout.boxes.map((b) => (
            <g key={b.id}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={b.fill} stroke={b.stroke} strokeWidth={1.5} rx={4} />
              <text x={b.x + b.w / 2} y={b.y + 20} textAnchor="middle" fontSize={12.5} fill="#0f172a">
                {b.lines.map((line, i) => (
                  <tspan key={i} x={b.x + b.w / 2} dy={i === 0 ? 0 : 16} fontWeight={i === 0 && b.bold?.[0] ? 700 : 400}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
