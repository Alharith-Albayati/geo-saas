"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngineId } from "@/lib/ai/types";
import { ENGINE_COLORS, ENGINE_LABELS } from "./engine-labels";

export interface SovLineDatum {
  day: string;
  engine: EngineId;
  rate: number;
}

export function SovLineChart({
  data,
  engines,
}: {
  data: SovLineDatum[];
  engines: EngineId[];
}) {
  const byDay = new Map<string, Record<string, number | string>>();
  for (const row of data) {
    const existing = byDay.get(row.day) ?? { day: row.day };
    existing[row.engine] = Math.round(row.rate * 1000) / 10;
    byDay.set(row.day, existing);
  }
  const rows = Array.from(byDay.values()).sort((a, b) =>
    String(a.day).localeCompare(String(b.day))
  );

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={rows}>
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.1} />
        <XAxis dataKey="day" stroke="currentColor" fontSize={11} />
        <YAxis
          stroke="currentColor"
          fontSize={11}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          cursor={{ stroke: "currentColor", strokeOpacity: 0.1 }}
          contentStyle={{
            background: "var(--background)",
            border: "1px solid var(--border)",
            borderRadius: 6,
            fontSize: 12,
          }}
          formatter={(value: number) => [`${value}%`, "Mention rate"]}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {engines.map((e) => (
          <Line
            key={e}
            type="monotone"
            dataKey={e}
            name={ENGINE_LABELS[e]}
            stroke={ENGINE_COLORS[e]}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
