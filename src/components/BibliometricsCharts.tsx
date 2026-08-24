"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const CATEGORICAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
const SEQUENTIAL = "#2a78d6";

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <h3 className="text-sm font-semibold text-slate-700 mb-3">{title}</h3>
      <div style={{ width: "100%", height: 260 }}>{children}</div>
    </div>
  );
}

function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm px-2.5 py-1.5 text-xs">
      <div className="font-medium text-slate-700">{label}</div>
      <div className="text-slate-500">{payload[0].value} estudios</div>
    </div>
  );
}

export function BibliometricsCharts({
  byYear,
  byDatabase,
  byDocType,
  byCountry,
}: {
  byYear: { key: string; count: number }[];
  byDatabase: { key: string; count: number }[];
  byDocType: { key: string; count: number }[];
  byCountry: { key: string; count: number }[];
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <ChartCard title="Estudios incluidos por año">
        <ResponsiveContainer>
          <BarChart data={byYear} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="key" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip content={<Tip />} cursor={{ fill: "#f1f5f9" }} />
            <Bar dataKey="count" fill={SEQUENTIAL} radius={[3, 3, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Estudios incluidos por base de datos">
        <ResponsiveContainer>
          <BarChart data={byDatabase} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="key" width={100} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip />} cursor={{ fill: "#f1f5f9" }} />
            <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={22}>
              {byDatabase.map((_, i) => (
                <Cell key={i} fill={CATEGORICAL[i % CATEGORICAL.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Estudios incluidos por tipo de documento">
        <ResponsiveContainer>
          <BarChart data={byDocType} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="key" width={140} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip />} cursor={{ fill: "#f1f5f9" }} />
            <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={22}>
              {byDocType.map((_, i) => (
                <Cell key={i} fill={CATEGORICAL[i % CATEGORICAL.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Top países (por estudio)">
        <ResponsiveContainer>
          <BarChart data={byCountry} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="key" width={110} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip />} cursor={{ fill: "#f1f5f9" }} />
            <Bar dataKey="count" fill={SEQUENTIAL} radius={[0, 3, 3, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
