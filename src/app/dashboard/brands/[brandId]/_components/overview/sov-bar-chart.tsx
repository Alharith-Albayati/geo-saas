"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngineId } from "@/lib/ai/types";
import { ENGINE_LABELS } from "./engine-labels";

export interface SovBarDatum {
  engine: EngineId;
  rate: number;
  mentioned: number;
  total: number;
}

export function SovBarChart({ data }: { data: SovBarDatum[] }) {
  const rows = data.map((d) => ({
    engine: ENGINE_LABELS[d.engine],
    percent: Math.round(d.rate * 1000) / 10,
    mentioned: d.mentioned,
    total: d.total,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={rows}>
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.1} />
        <XAxis dataKey="engine" stroke="currentColor" fontSize={12} />
        <YAxis
          stroke="currentColor"
          fontSize={12}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          formatter={(value: number, _name, entry) => {
            const p = entry.payload as (typeof rows)[number];
            return [`${value}% (${p.mentioned}/${p.total})`, "Mention rate"];
          }}
          cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
          contentStyle={{
            background: "var(--background)",
            border: "1px solid var(--border)",
            borderRadius: 6,
            fontSize: 12,
          }}
        />
        <Bar dataKey="percent" fill="#6366f1" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
