import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/* ----------------------------------------------------------------- theme */
export type Theme = 'dark' | 'light';
export const ThemeContext = createContext<Theme>('dark');
export type Colors = Record<'bg' | 'surface' | 'panel' | 'panel2' | 'ink' | 'ink2' | 'ink3' | 'line' | 'line2' | 'grid' | 'accent' | 's1' | 's2' | 's3' | 's4' | 'sig' | 'neutral' | 'good' | 'bad', string>;
const VARS: [keyof Colors, string][] = [['bg', '--bg'], ['surface', '--surface'], ['panel', '--panel'], ['panel2', '--panel-2'], ['ink', '--ink'], ['ink2', '--ink-2'], ['ink3', '--ink-3'], ['line', '--line'], ['line2', '--line-2'], ['grid', '--grid'], ['accent', '--accent'], ['s1', '--s1'], ['s2', '--s2'], ['s3', '--s3'], ['s4', '--s4'], ['sig', '--sig'], ['neutral', '--neutral'], ['good', '--good'], ['bad', '--bad']];
export function readColors(): Colors {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(VARS.map(([k, v]) => [k, cs.getPropertyValue(v).trim() || '#888'])) as Colors;
}
/** Resolved CSS colour tokens for canvas drawing; refreshes when the theme changes. */
export function useColors() {
  const theme = useContext(ThemeContext);
  const [c, setC] = useState<Colors>(() => readColors());
  // Child layout effects run before the App's, so apply the theme attribute here before reading tokens.
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme; setC(readColors()); }, [theme]);
  return c;
}
export const alpha = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
};

/* ------------------------------------------------------------- navigation */
export const NavContext = createContext<{ goTo: (id: string, beat?: number) => void; openSource: (key: string) => void }>({ goTo: () => {}, openSource: () => {} });

/* ------------------------------------------------------------------ hooks */
export function useReducedMotion() {
  const [r, setR] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => { const m = matchMedia('(prefers-reduced-motion: reduce)'); const f = () => setR(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return r;
}
/** requestAnimationFrame loop delivering elapsed seconds; pauses when the tab is hidden. */
export function useFrame(cb: (t: number, dt: number) => void, running = true) {
  const ref = useRef(cb); ref.current = cb;
  useEffect(() => {
    if (!running) return;
    let id = 0, last = performance.now(); const t0 = last;
    const loop = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!document.hidden) ref.current((now - t0) / 1000, dt); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [running]);
}
/** Animate a number towards a target (critically damped), for smooth preset changes. */
export function useTween(target: number, speed = 6) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  const [running, setRunning] = useState(false);
  useEffect(() => { if (Math.abs(cur.current - target) > 1e-6) setRunning(true); }, [target]);
  useFrame((_, dt) => {
    const d = target - cur.current;
    if (Math.abs(d) < Math.max(1e-4, Math.abs(target) * 1e-4)) { cur.current = target; setV(target); setRunning(false); return; }
    cur.current += d * Math.min(1, dt * speed); setV(cur.current);
  }, running);
  return v;
}

/* ----------------------------------------------------------------- canvas */
type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
/**
 * A canvas sized to its box at device resolution. Drawing uses layout (CSS) pixels,
 * and stays sharp when the whole stage is scaled to fit a projector.
 */
export function CanvasView({ draw, animate = false, deps = [], className, style, onPointer, label }: {
  draw: DrawFn; animate?: boolean; deps?: unknown[]; className?: string; style?: CSSProperties; label?: string;
  onPointer?: (e: PointerEvent, x: number, y: number, w: number, h: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw); drawRef.current = draw;
  const size = useRef({ w: 1, h: 1, k: 1 });
  const t0 = useRef(performance.now());
  const paint = () => {
    const c = cv.current; if (!c) return; const ctx = c.getContext('2d'); if (!ctx) return;
    const { w, h, k } = size.current;
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, w, h);
    drawRef.current(ctx, w, h, (performance.now() - t0.current) / 1000);
  };
  useLayoutEffect(() => {
    const el = box.current, c = cv.current; if (!el || !c) return;
    const resize = () => {
      const w = el.offsetWidth || 1, h = el.offsetHeight || 1, rect = el.getBoundingClientRect();
      const k = Math.max(1, (rect.width / w) * (window.devicePixelRatio || 1));
      size.current = { w, h, k };
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      paint();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    window.addEventListener('resize', resize);
    return () => { ro.disconnect(); window.removeEventListener('resize', resize); };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(paint, deps);
  useFrame(paint, animate);
  useEffect(() => {
    const c = cv.current; if (!c || !onPointer) return;
    const h = (e: PointerEvent) => {
      const el = box.current!; const r = el.getBoundingClientRect(); const sx = el.offsetWidth / r.width;
      onPointer(e, (e.clientX - r.left) * sx, (e.clientY - r.top) * sx, el.offsetWidth, el.offsetHeight);
    };
    c.addEventListener('pointerdown', h); c.addEventListener('pointermove', h); c.addEventListener('pointerup', h); c.addEventListener('pointerleave', h);
    return () => { c.removeEventListener('pointerdown', h); c.removeEventListener('pointermove', h); c.removeEventListener('pointerup', h); c.removeEventListener('pointerleave', h); };
  }, [onPointer]);
  return <div ref={box} className={'canvas-box ' + (className ?? '')} style={style}><canvas ref={cv} role="img" aria-label={label} /></div>;
}

/** Draw a polyline of samples into a rectangle. */
export function trace(ctx: CanvasRenderingContext2D, data: ArrayLike<number>, x: number, y: number, w: number, h: number, lo: number, hi: number, color: string, width = 1.6, glow = 0) {
  const n = data.length; if (n < 2) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const px = x + (i / (n - 1)) * w, py = y + h - ((data[i] - lo) / (hi - lo)) * h;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  ctx.stroke();
  ctx.restore();
}
export function hline(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, color: string, width = 1, dash?: number[]) {
  ctx.save(); ctx.beginPath(); ctx.moveTo(x0, Math.round(y) + 0.5); ctx.lineTo(x1, Math.round(y) + 0.5);
  ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
}
export function vline(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, color: string, width = 1, dash?: number[]) {
  ctx.save(); ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, y0); ctx.lineTo(Math.round(x) + 0.5, y1);
  ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
}
export function label(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, opts: { size?: number; align?: CanvasTextAlign; base?: CanvasTextBaseline; mono?: boolean; weight?: number } = {}) {
  ctx.save();
  ctx.font = `${opts.weight ?? 500} ${opts.size ?? 12}px ${opts.mono ? 'ui-monospace, Menlo, monospace' : "'DM Sans', system-ui, sans-serif"}`;
  ctx.fillStyle = color; ctx.textAlign = opts.align ?? 'left'; ctx.textBaseline = opts.base ?? 'alphabetic';
  ctx.fillText(s, x, y); ctx.restore();
}

/* --------------------------------------------------------------- controls */
const blurOnPointerUp = (e: React.PointerEvent<HTMLElement>) => { (e.currentTarget as HTMLElement).blur(); };
export function Slider({ label: lab, value, min, max, step = 1, onChange, format, wide, title }: {
  label: ReactNode; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; wide?: boolean; title?: string;
}) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <label className={'slider' + (wide ? ' wide' : '')} title={title}>
      <span className="lab">{lab}</span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: p + '%' }}
        onChange={e => onChange(Number(e.target.value))} onPointerUp={blurOnPointerUp} />
      <output>{format ? format(value) : value}</output>
    </label>
  );
}
export function Toggle({ on, onChange, children, color, title }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; color?: string; title?: string }) {
  return (
    <button type="button" className="toggle" aria-pressed={on} title={title} style={color ? ({ ['--c' as string]: color } as CSSProperties) : undefined}
      onClick={() => onChange(!on)}>
      <span className="sw" />{children}
    </button>
  );
}
export function Seg<T extends string | number>({ value, options, onChange, label: lab }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      {lab && <span className="seg-label">{lab}</span>}
      <span className="seg" role="group" aria-label={lab}>
        {options.map(([v, l]) => <button type="button" key={String(v)} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
      </span>
    </span>
  );
}
export function Fig({ title, tag, data, children, controls, foot, className, style }: {
  title: ReactNode; tag?: string; data?: boolean; children: ReactNode; controls?: ReactNode; foot?: ReactNode; className?: string; style?: CSSProperties;
}) {
  return (
    <figure className={'fig ' + (className ?? '')} style={{ margin: 0, ...style }}>
      <div className="fig-head"><div className="fig-title">{title}</div>{tag && <span className={'fig-tag' + (data ? ' data' : '')}>{tag}</span>}</div>
      <div className="fig-body">{children}</div>
      {foot && <div className="fig-foot">{foot}</div>}
      {controls && <div className="controls">{controls}</div>}
    </figure>
  );
}
export function Legend({ items }: { items: [string, string, ('line' | 'dot' | 'dash')?][] }) {
  return <div className="legend">{items.map(([l, c, k]) => <span key={l}><i className={k === 'dot' ? 'dot' : k === 'dash' ? 'dash' : ''} style={{ ['--c' as string]: c } as CSSProperties} />{l}</span>)}</div>;
}
export function Stat({ v, unit, l, s, hl, dim, style }: { v: ReactNode; unit?: string; l: ReactNode; s?: ReactNode; hl?: boolean; dim?: boolean; style?: CSSProperties }) {
  return <div className={'stat' + (hl ? ' hl' : '') + (dim ? ' dim' : '')} style={style}><div className="v">{v}{unit && <small>{unit}</small>}</div><div className="l">{l}</div>{s && <div className="s">{s}</div>}</div>;
}
export function Cite({ k, children }: { k: string; children?: ReactNode }) {
  const nav = useContext(NavContext);
  return <button type="button" className="cite-btn" onClick={() => nav.openSource(k)}><i />{children ?? 'Source'}</button>;
}
/** Hover tooltip positioned in a relative container (coordinates in layout px). */
export function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return <div className="tip" style={{ left: x, top: y }}>{children}</div>;
}
/** Convert a pointer event to SVG user coordinates (works under CSS scaling). */
export function svgPoint(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 };
  const p = pt.matrixTransform(m.inverse()); return { x: p.x, y: p.y };
}
/** Container-relative layout coordinates for an HTML tooltip (works under CSS scaling). */
export function localPoint(el: HTMLElement, e: { clientX: number; clientY: number }) {
  const r = el.getBoundingClientRect(), s = el.offsetWidth / r.width;
  return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s };
}
