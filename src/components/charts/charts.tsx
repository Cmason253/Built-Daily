"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AXIS = { stroke: "#6e6e6e", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = { background: "#232323", border: "1px solid #2c2c2c", borderRadius: 10, fontSize: 12, color: "#f5f5f5" };

/** Completion % per period. null = nothing scheduled yet (rendered as an empty slot, not zero). */
export function CompletionBars({ data, height = 160, ariaLabel }: { data: { label: string; pct: number | null }[]; height?: number; ariaLabel: string }) {
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke="#2c2c2c" />
          <XAxis dataKey="label" {...AXIS} interval={0} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} {...AXIS} tickFormatter={(v) => `${v}%`} />
          <Tooltip cursor={{ fill: "#ffffff08" }} contentStyle={tooltipStyle} formatter={(v) => (v === null || v === undefined ? "—" : `${v}%`)} labelStyle={{ color: "#9b9b9b" }} />
          <Bar dataKey="pct" name="Completion" fill="#c5a76d" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Net collected per month, in dollars. */
export function RevenueBars({ data, height = 200, ariaLabel }: { data: { label: string; cents: number }[]; height?: number; ariaLabel: string }) {
  const rows = data.map((d) => ({ label: d.label, dollars: Math.round(d.cents / 100) }));
  const fmt = (v: number) => (v >= 1000 ? `$${Math.round(v / 100) / 10}k` : `$${v}`);
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke="#2c2c2c" />
          <XAxis dataKey="label" {...AXIS} interval={0} />
          <YAxis {...AXIS} tickFormatter={fmt} width={48} allowDecimals={false} />
          <Tooltip cursor={{ fill: "#ffffff08" }} contentStyle={tooltipStyle} formatter={(v) => [`$${Number(v).toLocaleString("en-US")}`, "Collected"]} labelStyle={{ color: "#9b9b9b" }} />
          <Bar dataKey="dollars" name="Collected" fill="#c5a76d" radius={[4, 4, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Self-reported assessment comparison (non-clinical). */
export function AssessmentBars({ data, series, height = 260 }: { data: Record<string, string | number | null>[]; series: { key: string; label: string; color: string }[]; height?: number }) {
  return (
    <div role="img" aria-label="Self-assessment comparison" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }} barGap={2}>
          <CartesianGrid horizontal={false} stroke="#2c2c2c" />
          <XAxis type="number" domain={[0, 10]} ticks={[0, 5, 10]} {...AXIS} />
          <YAxis type="category" dataKey="area" width={128} {...AXIS} />
          <Tooltip cursor={{ fill: "#ffffff08" }} contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 11, color: "#9b9b9b" }} iconType="circle" iconSize={8} />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 3, 3, 0]} maxBarSize={10} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
