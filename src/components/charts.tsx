"use client";
// Small dependency-free SVG charts. Colors come from CSS variables so they follow light/dark.
import { useId, useState } from "react";
import type { DayPoint } from "@/lib/insights";

export const compactINR = (n: number) => {
  const a = Math.abs(n);
  const t = (v: number) => v.toFixed(1).replace(/\.0$/, "");
  if (a >= 1_00_00_000) return `₹${t(n / 1_00_00_000)}Cr`;
  if (a >= 1_00_000) return `₹${t(n / 1_00_000)}L`;
  if (a >= 1000) return `₹${t(n / 1000)}k`;
  return `₹${Math.round(n)}`;
};

const dayLabel = (ts: number) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** "nice" axis maximum so gridlines land on round numbers */
export function niceMax(v: number): number {
  if (v <= 0) return 100;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  const n = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return n * p;
}

/** Smooth monotone-ish path through points (Catmull-Rom to Bezier). */
function smooth(pts: [number, number][]): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Line + area chart of "how much people owe you" over time. Touch or hover to read a day. */
export function AreaChart({ series, color = "var(--red-fill)", label }: { series: DayPoint[]; color?: string; label: string }) {
  const id = useId().replace(/:/g, "");
  const [sel, setSel] = useState<number | null>(null);
  const W = 600, H = 230, L = 46, R = 14, T = 16, B = 30;
  const max = niceMax(Math.max(...series.map((p) => p.outstanding), 1));
  const x = (i: number) => L + (series.length <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (series.length - 1));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const pts = series.map((p, i) => [x(i), y(p.outstanding)] as [number, number]);
  const line = smooth(pts);
  const area = pts.length > 1 ? `${line} L${x(series.length - 1)},${H - B} L${x(0)},${H - B} Z` : "";
  const grid = [0, 0.5, 1].map((f) => f * max);
  const last = series[series.length - 1];
  const idx = sel ?? series.length - 1;
  const cur = series[idx];

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (series.length - 1));
    setSel(Math.min(series.length - 1, Math.max(0, i)));
  }

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. Now ${compactINR(last?.outstanding ?? 0)}.`}
      onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setSel(null)} style={{ touchAction: "pan-y" }}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.38" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {grid.map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--sep)" strokeWidth="1" strokeDasharray={g === 0 ? "0" : "3 4"} />
          <text x={L - 8} y={y(g) + 4} textAnchor="end">{compactINR(g)}</text>
        </g>
      ))}
      {area && <path d={area} fill={`url(#g${id})`} />}
      {line && <path d={line} fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />}
      {series.length === 1 && <circle cx={x(0)} cy={y(series[0].outstanding)} r="5" fill={color} />}
      <text x={L} y={H - 8}>{series[0] ? dayLabel(series[0].start) : ""}</text>
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle">{series[Math.floor(series.length / 2)] ? dayLabel(series[Math.floor(series.length / 2)].start) : ""}</text>
      <text x={W - R} y={H - 8} textAnchor="end">{last ? dayLabel(last.start) : ""}</text>
      {cur && (
        <g>
          <line x1={x(idx)} x2={x(idx)} y1={T} y2={H - B} stroke="var(--ink3)" strokeWidth="1" strokeDasharray="2 3" />
          <circle cx={x(idx)} cy={y(cur.outstanding)} r="6" fill="var(--card-solid)" stroke={color} strokeWidth="3.2" />
          <g transform={`translate(${Math.min(Math.max(x(idx), L + 52), W - R - 52)}, ${Math.max(y(cur.outstanding) - 30, 4)})`}>
            <rect x="-52" y="-14" width="104" height="26" rx="13" fill="var(--ink)" opacity="0.92" />
            <text x="0" y="4" textAnchor="middle" style={{ fill: "var(--card-solid)", fontWeight: 700, fontSize: 12 }}>
              {dayLabel(cur.start)} · {compactINR(cur.outstanding)}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

export interface Bucket { start: number; given: number; got: number }

/** Grouped bars: money given on udhaar vs money received, per day or per few days. */
export function BarsChart({ buckets, label }: { buckets: Bucket[]; label: string }) {
  const W = 600, H = 220, L = 46, R = 10, T = 12, B = 28;
  const max = niceMax(Math.max(...buckets.flatMap((b) => [b.given, b.got]), 1));
  const n = buckets.length;
  const slot = (W - L - R) / Math.max(n, 1);
  const bw = Math.min(26, slot * 0.34);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const total = buckets.reduce((s, b) => s + b.given + b.got, 0);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={y(f * max)} y2={y(f * max)} stroke="var(--sep)" strokeWidth="1" strokeDasharray={f === 0 ? "0" : "3 4"} />
          <text x={L - 8} y={y(f * max) + 4} textAnchor="end">{compactINR(f * max)}</text>
        </g>
      ))}
      {buckets.map((b, i) => {
        const cx = L + slot * i + slot / 2;
        const gh = Math.max(0, H - B - y(b.given));
        const rh = Math.max(0, H - B - y(b.got));
        return (
          <g key={b.start}>
            <rect x={cx - bw - 2} y={H - B - gh} width={bw} height={gh} rx={Math.min(7, bw / 2)} fill="var(--red-fill)">
              <title>{`${dayLabel(b.start)}: gave ${compactINR(b.given)}`}</title>
            </rect>
            <rect x={cx + 2} y={H - B - rh} width={bw} height={rh} rx={Math.min(7, bw / 2)} fill="var(--green-fill)">
              <title>{`${dayLabel(b.start)}: got ${compactINR(b.got)}`}</title>
            </rect>
            {(n <= 8 || i % Math.ceil(n / 6) === 0) && <text x={cx} y={H - 8} textAnchor="middle">{dayLabel(b.start)}</text>}
          </g>
        );
      })}
      {total === 0 && <text x={W / 2} y={H / 2} textAnchor="middle" style={{ fontSize: 14 }}>No entries in this period</text>}
    </svg>
  );
}

/** Percent ring (e.g. how much of the udhaar came back). */
export function Ring({ percent, size = 112, color = "var(--green-fill)", children }: { percent: number; size?: number; color?: string; children?: React.ReactNode }) {
  const r = 46, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }} role="img" aria-label={`${Math.round(p)} percent`}>
      <svg viewBox="0 0 112 112" width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx="56" cy="56" r={r} fill="none" stroke="var(--fill)" strokeWidth="12" />
        <circle cx="56" cy="56" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={`${(p / 100) * c} ${c}`} style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.25,0.8,0.25,1)" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{children}</div>
    </div>
  );
}

/** Tiny trend line for lists and customer pages. */
export function Spark({ values, width = 84, height = 30, color }: { values: number[]; width?: number; height?: number; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i * (width - 4)) / (values.length - 1) + 2, height - 4 - ((v - min) / span) * (height - 8)] as [number, number]);
  const up = values[values.length - 1] > values[0];
  const flat = values[values.length - 1] === values[0];
  const c = color ?? (flat ? "var(--ink3)" : up ? "var(--red-fill)" : "var(--green-fill)");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={smooth(pts)} fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.8" fill={c} />
    </svg>
  );
}
