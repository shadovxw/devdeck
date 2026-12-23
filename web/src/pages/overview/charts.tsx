// The Overview page's graphs, on shadcn's chart component. The page loads this file only when it
// is opened, so Recharts stays out of the main bundle. Colours are theme tokens.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Pie, PieChart, ReferenceLine, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { HISTORY_SECONDS } from "../../lib/system";

/** One measure's share over the last few minutes, 0 to 100%. */
export function Trend({ label, points, compact = false }: Readonly<{ label: string; points: { ago: number; value: number }[]; /** A sparkline: short, with no grid and no axis. */ compact?: boolean }>) {
  // Until a few minutes are collected, the points spread across the width, so a short history
  // doesn't show as one sliver at the right edge.
  const sparse = points.length < 12;
  const start = sparse ? Math.min(-30, ...points.map((p) => p.ago)) : -HISTORY_SECONDS;
  return (
    <div role="img" aria-label={`${label} over the last ${HISTORY_SECONDS / 60} minutes`}>
      <ChartContainer config={{ value: { label } }} className={compact ? "aspect-auto h-14 w-full" : "aspect-auto h-36 w-full"}>
        <AreaChart data={points} margin={{ top: 6, right: 0, bottom: 8, left: 0 }}>
          {!compact && <CartesianGrid vertical={false} />}
          {/* A flat baseline, so an empty or short history still reads as a chart. */}
          {compact && <ReferenceLine y={0} stroke="var(--ink)" strokeOpacity={0.18} />}
          <XAxis dataKey="ago" type="number" domain={[start, 0]} hide />
          <YAxis hide={compact} domain={[0, 100]} ticks={[0, 50, 100]} interval={0} unit="%" width={compact ? 0 : 40} tickLine={false} axisLine={false} />
          <ChartTooltip
            content={<ChartTooltipContent hideIndicator labelFormatter={(_, payload) => `${-(payload[0]?.payload?.ago ?? 0)}s ago`} formatter={(v) => `${label} ${v}%`} />}
          />
          <Area dataKey="value" type="linear" stroke="var(--primary)" strokeWidth={2} fill="var(--primary)" fillOpacity={0.18} isAnimationActive={false} />
        </AreaChart>
      </ChartContainer>
      {sparse && (
        <p data-ui="usage-facts" className="m-0">
          Collecting…
        </p>
      )}
    </div>
  );
}

/** A ring: how much of a disk is used. The number inside says the same, so colour never carries it alone. */
export function Donut({ label, percent, size = 112 }: Readonly<{ label: string; percent: number; /** Side in pixels. */ size?: number }>) {
  const tone = percent >= 90 ? "bad" : percent >= 75 ? "warn" : undefined;
  const colour = tone === "bad" ? "var(--critical)" : tone === "warn" ? "var(--warning)" : "var(--primary)";
  const slices = [
    { name: "used", value: percent, fill: colour },
    { name: "free", value: 100 - percent, fill: "color-mix(in srgb, var(--ink) 10%, transparent)" },
  ];
  return (
    <div role="meter" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} data-tone={tone} data-ui="donut" className="relative shrink-0" style={{ width: size, height: size }}>
      <ChartContainer config={{}} className="aspect-square size-full" initialDimension={{ width: size, height: size }}>
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="name" innerRadius={size * 0.375} outerRadius={size * 0.48} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false} />
        </PieChart>
      </ChartContainer>
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        {percent}%
      </span>
    </div>
  );
}

/** A bar per container, longest first, with its memory and CPU written at its end. */
export function MemoryBars({ rows }: Readonly<{ rows: { name: string; bytes: number; text: string }[] }>) {
  return (
    <div aria-hidden>
      <ChartContainer config={{ bytes: { label: "Memory" } }} className="aspect-auto w-full" style={{ height: rows.length * 32 + 8 }}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 130, bottom: 0, left: 0 }}>
          <XAxis type="number" dataKey="bytes" hide />
          <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} tickFormatter={(n: string) => (n.length > 17 ? `${n.slice(0, 16)}…` : n)} />
          <Bar dataKey="bytes" fill="var(--primary)" barSize={12} radius={[0, 3, 3, 0]} isAnimationActive={false}>
            <LabelList dataKey="text" position="right" fill="var(--ink-2)" />
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  );
}
