"use client";

import { useState } from "react";

/* ------------------------------------------------------------ helpers */

const TONES: Record<string, string> = {
  primary: "#1D4ED8",
  success: "#16A34A",
  warning: "#D97706",
  danger: "#DC2626",
  accent: "#0F766E",
};

function formatLabel(v: number, max: number): string {
  if (max >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

function niceMax(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const normalized = max / magnitude;
  let step: number;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 5) step = 5;
  else step = 10;
  const nice = step * magnitude;
  return nice >= max ? nice : nice * 2;
}

/* ------------------------------------------------------------- ChartCard */

export function ChartCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${className ?? ""}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            {title}
          </h3>
          {description && (
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-slate-400">
              {description}
            </p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------ BarChart */

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

export function BarChart({
  data,
  height = 220,
  tone = "primary",
  valueSuffix = "%",
}: {
  data: BarDatum[];
  height?: number;
  tone?: string;
  valueSuffix?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(data.map((d) => d.value));
  const padL = 34;
  const padR = 10;
  const padT = 14;
  const padB = 26;
  const W = 560;
  const H = height;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const bw = data.length ? innerW / data.length : innerW;
  const barW = Math.min(44, bw * 0.56);

  return (
    <div className="relative w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Bar chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + innerH - f * innerH;
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#94A3B8"
              >
                {formatLabel(max * f, max)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = innerH * (d.value / max);
          const x = padL + i * bw + (bw - barW) / 2;
          const y = padT + innerH - h;
          const color = d.color ?? TONES[tone] ?? TONES.primary;
          return (
            <g
              key={i}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              <rect
                x={padL + i * bw}
                y={padT}
                width={bw}
                height={innerH}
                fill="transparent"
              />
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx="4"
                fill={color}
                opacity={active === null || active === i ? 1 : 0.35}
                className="transition-opacity"
              />
              {active === i && (
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#0F172A"
                >
                  {Math.round(d.value)}
                  {valueSuffix}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={H - 8}
                textAnchor="middle"
                fontSize="10"
                fill="#64748B"
              >
                {d.label.length > 10 ? `${d.label.slice(0, 10)}…` : d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------ LineChart */

export interface LineDatum {
  label: string;
  value: number;
}

export function LineChart({
  data,
  height = 220,
  tone = "primary",
  valueSuffix = "%",
}: {
  data: LineDatum[];
  height?: number;
  tone?: string;
  valueSuffix?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(data.map((d) => d.value));
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const W = 560;
  const H = height;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const color = TONES[tone] ?? TONES.primary;

  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;
  const pts = data.map((d, i) => ({
    x: padL + (data.length > 1 ? i * stepX : innerW / 2),
    y: padT + innerH - innerH * (d.value / max),
  }));

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const areaPath = `${linePath} L${pts[pts.length - 1]?.x ?? padL},${
    padT + innerH
  } L${pts[0]?.x ?? padL},${padT + innerH} Z`;

  const id = `spip-area-${tone}`;

  return (
    <div className="relative w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Line chart"
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + innerH - f * innerH;
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#94A3B8"
              >
                {formatLabel(max * f, max)}
              </text>
            </g>
          );
        })}
        {data.length > 1 && (
          <path d={areaPath} fill={`url(#${id})`} />
        )}
        {data.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {pts.map((p, i) => (
          <g
            key={i}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          >
            <circle
              cx={padL + (data.length > 1 ? i * stepX : innerW / 2)}
              cy={padT}
              r={innerH}
              fill="transparent"
            />
            <circle cx={p.x} cy={p.y} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
            <text
              x={p.x}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              fill="#64748B"
            >
              {data[i].label.length > 10
                ? `${data[i].label.slice(0, 10)}…`
                : data[i].label}
            </text>
            {active === i && (
              <g>
                <line
                  x1={p.x}
                  x2={p.x}
                  y1={padT + 2}
                  y2={padT + innerH - 2}
                  stroke={color}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <rect
                  x={p.x - 26}
                  y={Math.max(p.y - 26, 2)}
                  width="52"
                  height="18"
                  rx="4"
                  fill="#0F172A"
                />
                <text
                  x={p.x}
                  y={Math.max(p.y - 13, 13)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#fff"
                >
                  {Math.round(data[i].value)}
                  {valueSuffix}
                </text>
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------ HorizontalBars */

export function HorizontalBars({
  data,
  tone = "primary",
  valueSuffix = "%",
}: {
  data: BarDatum[];
  tone?: string;
  valueSuffix?: string;
}) {
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={i}>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-zinc-700 dark:text-slate-200">
              {d.label}
            </span>
            <span className="shrink-0 font-medium text-zinc-900 dark:text-white">
              {Math.round(d.value)}
              {valueSuffix}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-slate-700">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, Math.max(0, d.value))}%`,
                background: d.color ?? TONES[tone] ?? TONES.primary,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ PieChart */

export interface PieSegment {
  label: string;
  value: number;
  color: string;
}

export function PieChart({
  segments,
  size = 180,
  showPercentages = true,
}: {
  segments: PieSegment[];
  size?: number;
  showPercentages?: boolean;
}) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 6;

  let angle = -Math.PI / 2;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const frac = total > 0 ? s.value / total : 0;
      const a2 = angle + frac * 2 * Math.PI;
      const largeArc = frac > 0.5 ? 1 : 0;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(a2);
      const y2 = cy + r * Math.sin(a2);
      const path =
        frac >= 1
          ? undefined
          : `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${largeArc} 1 ${x2},${y2} Z`;
      const mid = angle + (frac * Math.PI) / 2;
      const labelX = cx + (r * 0.62) * Math.cos(mid);
      const labelY = cy + (r * 0.62) * Math.sin(mid);
      angle = a2;
      return { s, frac, path, labelX, labelY };
    });

  return (
    <div className="flex items-center justify-center gap-6">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Pie chart"
        >
          {total === 0 ? (
            <circle cx={cx} cy={cy} r={r} fill="#F1F5F9" />
          ) : (
            arcs.map((a, i) =>
              a.path ? (
                <path
                  key={i}
                  d={a.path}
                  fill={a.s.color}
                  stroke="#fff"
                  strokeWidth="1.5"
                >
                  <title>{`${a.s.label}: ${a.s.value}`}</title>
                </path>
              ) : (
                <circle key={i} cx={cx} cy={cy} r={r} fill={a.s.color} stroke="#fff" />
              ),
            )
          )}
          {total > 0 &&
            showPercentages &&
            arcs.map((a, i) =>
              a.frac >= 0.06 ? (
                <text
                  key={i}
                  x={a.labelX}
                  y={a.labelY + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#fff"
                >
                  {Math.round(a.frac * 100)}%
                </text>
              ) : null,
            )}
        </svg>
      </div>
      <ul className="space-y-1.5">
        {segments.map((s, i) => (
          <li
            key={i}
            className="flex items-center gap-2 text-xs text-zinc-600 dark:text-slate-300"
          >
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: s.color }}
            />
            <span className="truncate">{s.label}</span>
            <span className="ml-auto pl-3 font-medium text-zinc-900 dark:text-white">
              {s.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------- Histogram */

export function Histogram({
  values,
  buckets = 8,
  height = 220,
  tone = "primary",
  valueSuffix = "",
}: {
  values: number[];
  buckets?: number;
  height?: number;
  tone?: string;
  valueSuffix?: string;
}) {
  if (values.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-zinc-500">No data yet.</p>
    );
  }
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const width = Math.max((hi - lo) / buckets, 1);
  const counts = new Array<number>(buckets).fill(0);
  values.forEach((v) => {
    const idx = Math.min(buckets - 1, Math.floor((v - lo) / width));
    counts[idx] += 1;
  });
  const maxCount = Math.max(...counts);
  const color = TONES[tone] ?? TONES.primary;

  const padL = 10;
  const padR = 10;
  const padT = 14;
  const padB = 26;
  const W = 560;
  const H = height;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const bw = innerW / buckets;

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Histogram"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + innerH - f * innerH;
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padL + 4}
                y={y + 4}
                fontSize="10"
                fill="#94A3B8"
              >
                {formatLabel(maxCount * f, maxCount)}
              </text>
            </g>
          );
        })}
        {counts.map((c, i) => {
          const h = maxCount > 0 ? (c / maxCount) * innerH : 0;
          const x = padL + i * bw;
          const y = padT + innerH - h;
          return (
            <g key={i}>
              <rect
                x={x + 1}
                y={y}
                width={Math.max(bw - 2, 1)}
                height={h}
                rx="3"
                fill={color}
                opacity={c === 0 ? 0.15 : 0.85}
              >
                <title>{`${c} in range ${Math.round(lo + i * width)}–${Math.round(lo + (i + 1) * width)}${valueSuffix}`}</title>
              </rect>
              <text
                x={x + bw / 2}
                y={H - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#64748B"
              >
                {Math.round(lo + i * width)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}


/* ----------------------------------------------------------- DonutChart */

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  segments,
  size = 160,
  centerLabel,
  centerValue,
}: {
  segments: DonutSegment[];
  size?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center justify-center gap-6">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Donut chart">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            className="text-zinc-100 dark:text-zinc-800"
            strokeWidth={stroke}
          />
          {total > 0 &&
            segments.map((s, i) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${len} ${c - len}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                >
                  <title>{`${s.label}: ${s.value}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-zinc-900 dark:text-white">
            {centerValue}
          </span>
          {centerLabel && (
            <span className="text-[10px] uppercase tracking-wide text-zinc-400">
              {centerLabel}
            </span>
          )}
        </div>
      </div>
      <ul className="space-y-1.5">
        {segments.map((s, i) => (
          <li key={i} className="flex items-center gap-2 text-xs text-zinc-600 dark:text-slate-300">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: s.color }}
            />
            {s.label}
            <span className="font-medium text-zinc-900 dark:text-white">
              {s.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
