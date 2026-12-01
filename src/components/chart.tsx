import type { ReactNode } from 'react';
import { niceTicks } from '../lib/dsp';

type Scale = ((v: number) => number) & { invert?: (p: number) => number };

/** Horizontal gridlines + left tick labels. */
export function YAxis({ y, lo, hi, x0, x1, count = 5, fmt = (v: number) => String(v), title, ticks }: {
  y: Scale; lo: number; hi: number; x0: number; x1: number; count?: number; fmt?: (v: number) => string; title?: ReactNode; ticks?: number[];
}) {
  const t = ticks ?? niceTicks(lo, hi, count);
  return (
    <g>
      {t.map(v => <g key={v}><line className="grid" x1={x0} x2={x1} y1={y(v)} y2={y(v)} /><text className="tick" x={x0 - 8} y={y(v) + 4} textAnchor="end">{fmt(v)}</text></g>)}
      {title && <text className="axis-title" x={x0} y={y(hi) - 12}>{title}</text>}
    </g>
  );
}
/** Bottom tick labels (+ optional vertical gridlines). */
export function XAxis({ x, ticks, y0, y1, fmt = (v: number) => String(v), title, grid = false, x1 }: {
  x: Scale; ticks: number[]; y0: number; y1?: number; fmt?: (v: number) => string; title?: ReactNode; grid?: boolean; x1?: number;
}) {
  return (
    <g>
      {ticks.map(v => <g key={v}>{grid && y1 !== undefined && <line className="grid" x1={x(v)} x2={x(v)} y1={y1} y2={y0} />}<text className="tick" x={x(v)} y={y0 + 18} textAnchor="middle">{fmt(v)}</text></g>)}
      {title && <text className="axis-title" x={x1 ?? x(ticks[ticks.length - 1])} y={y0 + 38} textAnchor="end">{title}</text>}
    </g>
  );
}
/** Bar with a 4 px rounded data end and a square baseline (horizontal). */
export function HBar({ x0, x1, y, h, fill, opacity = 1 }: { x0: number; x1: number; y: number; h: number; fill: string; opacity?: number }) {
  const w = Math.max(0, x1 - x0), r = Math.min(4, w, h / 2);
  if (w <= 0) return null;
  const d = `M${x0},${y} H${x1 - r} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${x1 - r},${y + h} H${x0} Z`;
  return <path d={d} fill={fill} opacity={opacity} style={{ transition: 'all .5s' }} />;
}
/** Vertical column with a rounded top. */
export function VBar({ x, w, y0, y1, fill, opacity = 1 }: { x: number; w: number; y0: number; y1: number; fill: string; opacity?: number }) {
  const h = Math.max(0, y0 - y1), r = Math.min(4, h, w / 2);
  if (h <= 0) return null;
  const d = `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`;
  return <path d={d} fill={fill} opacity={opacity} style={{ transition: 'all .5s' }} />;
}
/** Dot with a 2 px surface ring. */
export function Dot({ cx, cy, r = 5, fill, ring = 'var(--panel)', opacity = 1, onMouseEnter, onMouseLeave, title }: {
  cx: number; cy: number; r?: number; fill: string; ring?: string; opacity?: number; onMouseEnter?: () => void; onMouseLeave?: () => void; title?: string;
}) {
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={ring} strokeWidth={2} opacity={opacity} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} style={{ transition: 'cx .6s, cy .6s, r .3s, opacity .4s' }}>{title && <title>{title}</title>}</circle>;
}
