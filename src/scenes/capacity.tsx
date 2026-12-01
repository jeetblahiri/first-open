import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Seg, Slider, Stat, Tip, Toggle, hline, label, localPoint, trace, useColors, useTween } from '../components/ui';
import { XAxis, YAxis, Dot } from '../components/chart';
import sweepRaw from '../data/femto-sweep.json';
import { butterHP, fftFilter, linScale, logScale, fmtInt, fmtCompact } from '../lib/dsp';
import { spectralSynth, pink, peak } from '../lib/eeg';

type Model = { p: number; a: string; ch: number; g: number; s: number; cc: [number, number]; rrmse: [number, number]; sdr: [number, number] };
const SWEEP = sweepRaw as Model[];
const ARCH = ['3conv', '4conv', '5conv', '6conv'];
const ARCH_COL = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const FEOGC = SWEEP.findIndex(m => m.p === 2561);
const TABLE = [66721, 50689, 36353, 2561];
type Metric = 'cc' | 'rrmse' | 'sdr';
const MET: Record<Metric, { name: string; better: 'high' | 'low'; d: number }> = { cc: { name: 'Correlation (CC)', better: 'high', d: 4 }, rrmse: { name: 'T-RRMSE', better: 'low', d: 4 }, sdr: { name: 'SDR (dB)', better: 'high', d: 2 } };
const budgetOf = (u: number) => Math.round(41 * Math.pow(66721 / 41, u / 100));

const U400 = Math.round(100 * Math.log(400 / 41) / Math.log(66721 / 41));
export function FemtoSweep({ beat }: SceneProps) {
  const [dom, setDom] = useState<0 | 1>(beat === 2 ? 1 : 0);
  const [met, setMet] = useState<Metric>('cc');
  const [u, setU] = useState(beat === 0 ? U400 : 100);
  const [best, setBest] = useState(true);
  const [hov, setHov] = useState<{ i: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (beat === 0) { setU(U400); setDom(0); setMet('cc'); }
    if (beat === 1) { setU(100); setDom(0); setMet('cc'); }
    if (beat === 2) { setU(100); setDom(1); setMet('cc'); }
    if (beat === 3) { setU(100); setDom(0); setMet('cc'); }
  }, [beat]);
  const ut = useTween(u, 3.5), budget = budgetOf(ut);
  const W = 980, H = 380, x = logScale(30, 1e5, 64, W - 20);
  const vals = SWEEP.map(m => m[met][dom]);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = (hi0 - lo0) * 0.08;
  const lo = lo0 - pad, hi = hi0 + pad;
  const y = MET[met].better === 'low' ? linScale(lo, hi, 20, H - 46) : linScale(lo, hi, H - 46, 20);
  const visible = SWEEP.map((m, i) => ({ m, i })).filter(({ m }) => m.p <= budget);
  let bestPath = '', cur = MET[met].better === 'high' ? -Infinity : Infinity;
  visible.forEach(({ m }, k) => {
    const v = m[met][dom], improved = MET[met].better === 'high' ? v > cur : v < cur; if (improved) cur = v;
    bestPath += (k ? `H${x(m.p).toFixed(1)}V${y(cur).toFixed(1)}` : `M${x(m.p).toFixed(1)} ${y(cur).toFixed(1)}`);
  });
  if (visible.length) bestPath += `H${x(Math.min(budget, 1e5)).toFixed(1)}`;
  const f = SWEEP[FEOGC];
  return (
    <Fig title={`${MET[met].name} vs trainable parameters · ${dom ? 'external BCI-IV 2a' : 'EEGDenoiseNet holdout'}`} tag="143 trained models" data
      controls={<>
        <Seg value={dom} onChange={setDom} options={[[0, 'EEGDenoiseNet'], [1, 'BCI-IV (external)']]} />
        <Seg value={met} onChange={setMet} options={[['cc', 'CC ↑'], ['rrmse', 'T-RRMSE ↓'], ['sdr', 'SDR ↑']]} />
        <Slider wide label="Budget ≤" value={u} min={0} max={100} onChange={setU} format={() => fmtInt(budgetOf(u))} />
        <Toggle on={best} onChange={setBest} color="var(--accent)">Best-so-far</Toggle>
      </>}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <Legend items={[...ARCH.map((a, i) => [a, ARCH_COL[i], 'dot'] as [string, string, 'dot']), ['best model within budget', 'var(--accent)']]} />
        <span className="hint tnum">{visible.length}/143 models ≤ {fmtInt(budget)} parameters</span>
      </div>
      <div ref={box} style={{ position: 'relative', flex: 1, minHeight: 0 }} onMouseLeave={() => setHov(null)}>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Model sweep scatterplot">
          <YAxis y={y} lo={lo} hi={hi} x0={64} x1={W - 20} count={6} fmt={v => v.toFixed(met === 'sdr' ? 0 : 2)} title={`${MET[met].name} · ${MET[met].better === 'high' ? 'higher' : 'lower'} is better`} />
          <XAxis x={x} ticks={[100, 1000, 10000, 100000]} y0={H - 46} fmt={v => fmtCompact(v)} title="trainable parameters (log scale)" x1={W - 20} />
          <line x1={x(2000)} x2={x(2000)} y1={20} y2={H - 46} stroke="var(--line-2)" strokeWidth={1} />
          <text x={x(2000) + 6} y={34} className="tick">≈2k · elbow reported in the paper</text>
          {best && <path d={bestPath} fill="none" stroke="var(--accent)" strokeWidth={2} opacity={0.9} />}
          {SWEEP.map((m, i) => {
            const vis = m.p <= budget, sel = i === FEOGC || (beat === 3 && TABLE.includes(m.p));
            return <circle key={i} cx={x(m.p)} cy={y(vals[i])} r={sel ? 7 : 4.6} fill={ARCH_COL[ARCH.indexOf(m.a)]} stroke={sel ? 'var(--ink)' : 'var(--panel)'} strokeWidth={sel ? 2 : 1.5}
              opacity={vis ? 0.92 : 0} style={{ transition: 'opacity .35s, cy .6s', cursor: 'pointer' }}
              onMouseEnter={e => { const p = localPoint(box.current!, e); setHov({ i, ...p }); }} />;
          })}
          {f.p <= budget && <g>
            <circle cx={x(f.p)} cy={y(vals[FEOGC])} r={13} fill="none" stroke="var(--accent)" strokeWidth={2} />
            <line x1={x(f.p) - 9} y1={y(vals[FEOGC]) + (MET[met].better === 'high' ? 10 : -10)} x2={x(f.p) - 60} y2={MET[met].better === 'high' ? H - 70 : 60} stroke="var(--accent)" strokeWidth={1} />
            <text x={x(f.p) - 64} y={MET[met].better === 'high' ? H - 64 : 56} textAnchor="end" className="lbl" style={{ fontSize: 13 }}>FemtoEOGClean · 2,561 params · {vals[FEOGC].toFixed(MET[met].d)}</text>
          </g>}
        </svg>
        {hov && (() => { const m = SWEEP[hov.i]; return <Tip x={hov.x} y={hov.y}><b>{fmtInt(m.p)} parameters</b> · {m.a}<div className="k">ch {m.ch} · groups {m.g} · scale {m.s}</div><div className="k">CC {m.cc[dom].toFixed(4)} · T-RRMSE {m.rrmse[dom].toFixed(4)} · SDR {m.sdr[dom].toFixed(2)} dB</div></Tip>; })()}
      </div>
      {beat === 3 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {TABLE.map(p => { const m = SWEEP.find(q => q.p === p)!; return <Stat key={p} hl={p === 2561} v={<span className="tnum">{m.cc[0].toFixed(4)}</span>} l={<><b>{fmtInt(p)}</b> params{p === 2561 ? ' · FemtoEOGClean' : ''}</>} s={`${m.a} · ch ${m.ch} · g ${m.g} · s ${m.s} · BCI-IV ${m.cc[1].toFixed(4)}`} />; })}
      </div>}
    </Fig>
  );
}

/* ================================================================ capacity */
export function Capacity({ beat }: SceneProps) {
  const [r, setR] = useState(1), [C, setC] = useState(1), [L, setL] = useState(128), [k, setK] = useState(16), [n, setN] = useState(30000);
  const tied = r * C + r * r * L, untied = 2 * r * C + r * r * L, psat = k * tied;
  const W = 900, x = logScale(10, 1e6, 30, W - 30);
  const eq = (i: number) => ({ opacity: beat >= i ? 1 : 0.28, transition: 'opacity .5s', borderLeft: `2px solid ${beat === i ? 'var(--accent)' : 'transparent'}`, paddingLeft: 12 });
  return (
    <Fig title="A capacity bound for ocular denoising" tag="Theory · IEEE ICASSP 2026"
      controls={beat >= 2 ? <>
        <Slider label="r sources" value={r} min={1} max={4} onChange={setR} />
        <Slider label="C channels" value={C} min={1} max={64} onChange={v => { setC(v); if (r > v) setR(v); }} />
        <Slider label="L taps" value={L} min={8} max={512} step={8} onChange={setL} />
        <Slider label="κ overhead" value={k} min={1} max={40} onChange={setK} />
        {beat >= 3 && <Slider label="n train" value={Math.round(Math.log10(n) * 10)} min={30} max={60} onChange={v => setN(Math.round(Math.pow(10, v / 10)))} format={() => fmtCompact(n)} />}
      </> : undefined}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card" style={eq(0)}>
          <div className="hint">Signal model</div>
          <math display="block"><mrow><mi>x</mi><mo>=</mo><mi>s</mi><mo>+</mo><mi>B</mi><mi>u</mi><mo>,</mo><mspace width="8px" /><mi>x</mi><mo>∈</mo><msup><mi>ℝ</mi><mrow><mi>C</mi><mo>×</mo><mi>T</mi></mrow></msup><mo>,</mo><mspace width="6px" /><mi>u</mi><mo>∈</mo><msup><mi>ℝ</mi><mrow><mi>r</mi><mo>×</mo><mi>T</mi></mrow></msup><mo>,</mo><mspace width="6px" /><mi>B</mi><mo>∈</mo><msup><mi>ℝ</mi><mrow><mi>C</mi><mo>×</mo><mi>r</mi></mrow></msup></mrow></math>
          <p>Clean EEG s plus a few (r) latent ocular sources u, mixed across C channels.</p>
        </div>
        <div className="card" style={eq(1)}>
          <div className="hint">Optimal linear (Wiener) denoiser, via Woodbury</div>
          <math display="block"><mrow><msup><mi>H</mi><mo>⋆</mo></msup><mo>(</mo><mi>ω</mi><mo>)</mo><mo>=</mo><mi>I</mi><mo>−</mo><mi>B</mi><msup><mrow><mo>(</mo><msubsup><mi>S</mi><mrow><mi>u</mi><mi>u</mi></mrow><mrow><mo>−</mo><mn>1</mn></mrow></msubsup><mo>+</mo><msup><mi>B</mi><mo>⊤</mo></msup><msubsup><mi>S</mi><mrow><mi>s</mi><mi>s</mi></mrow><mrow><mo>−</mo><mn>1</mn></mrow></msubsup><mi>B</mi><mo>)</mo></mrow><mrow><mo>−</mo><mn>1</mn></mrow></msup><msup><mi>B</mi><mo>⊤</mo></msup><msubsup><mi>S</mi><mrow><mi>s</mi><mi>s</mi></mrow><mrow><mo>−</mo><mn>1</mn></mrow></msubsup></mrow></math>
          <p>Identity minus a rank-≤ r correction, confined to the ocular band. Realised as <i>T</i>(x) = x − U h ∗ (Uᵀx): a spatial projector and an r×r FIR filter of L taps.</p>
        </div>
        <div className="card" style={eq(2)}>
          <div className="hint">Degrees of freedom → sufficient CNN size</div>
          <math display="block"><mrow><mtext>DoF</mtext><mo>≤</mo><mi>r</mi><mi>C</mi><mo>+</mo><msup><mi>r</mi><mn>2</mn></msup><mi>L</mi><mspace width="14px" /><msub><mi>P</mi><mtext>sat</mtext></msub><mo>=</mo><mi>κ</mi><mo>(</mo><mi>r</mi><mi>C</mi><mo>+</mo><msup><mi>r</mi><mn>2</mn></msup><mi>L</mi><mo>)</mo></mrow></math>
          <p>Tied form; an untied form needs 2rC + r²L. L = O(1/Δf) for transition bandwidth Δf; κ ≥ 1 is CNN overhead (grouping, depth).</p>
        </div>
        <div className="card" style={eq(3)}>
          <div className="hint">Plateau law (Theorem 1)</div>
          <math display="block"><mrow><mi>P</mi><mo>≥</mo><msub><mi>P</mi><mtext>sat</mtext></msub><mspace width="6px" /><mo>⇒</mo><mspace width="6px" /><msub><mi>E</mi><mtext>test</mtext></msub><mo>(</mo><mi>P</mi><mo>)</mo><mo>≤</mo><mi>ε</mi><mo>+</mo><mover><mi>O</mi><mo>~</mo></mover><mo>(</mo><msqrt><mrow><mi>P</mi><mo>/</mo><mi>n</mi></mrow></msqrt><mo>)</mo></mrow></math>
          <p>Past P<sub>sat</sub>, approximation error is negligible and estimation error grows with P: more parameters stop paying.</p>
        </div>
      </div>
      {beat >= 2 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 18, alignItems: 'center', marginTop: 4 }}>
        <div className="stats" style={{ ['--cols' as string]: 2 }}>
          <Stat v={fmtInt(tied)} l="DoF, tied (rC + r²L)" s={`untied ${fmtInt(untied)}`} />
          <Stat v={fmtInt(psat)} l="P_sat = κ · DoF" hl />
        </div>
        {beat === 2 ? <svg className="chart" viewBox={`0 0 ${W} 120`} style={{ height: 120 }} role="img" aria-label="P_sat on a log axis">
          <line className="axis" x1={30} x2={W - 30} y1={70} y2={70} />
          {[10, 100, 1e3, 1e4, 1e5, 1e6].map(v => <text key={v} className="tick" x={x(v)} y={94} textAnchor="middle">{fmtCompact(v)}</text>)}
          <rect x={x(41)} y={58} width={x(66721) - x(41)} height={24} rx={4} fill="var(--s1)" opacity={0.25} />
          <text x={x(41)} y={50} className="tick">143-model sweep · 41 – 66,721</text>
          <line x1={x(2000)} x2={x(2000)} y1={52} y2={88} stroke="var(--ink-2)" strokeWidth={1.5} />
          <text x={x(2000)} y={112} className="tick" textAnchor="middle">empirical elbow ≈2k</text>
          <circle cx={x(Math.max(10, Math.min(1e6, psat)))} cy={70} r={8} fill="var(--accent)" stroke="var(--panel)" strokeWidth={2} style={{ transition: 'cx .3s' }} />
          <text x={x(Math.max(10, Math.min(1e6, psat)))} y={42} className="lbl" textAnchor="middle" style={{ fontSize: 13 }}>P_sat</text>
        </svg> : <ErrorCurves psat={psat} n={n} />}
      </div>}
      {beat >= 2 && <div className="note">Illustrative settings: r = 1 ocular source and C = 1 (the femtomodels denoise single-channel segments), L ≈ f<sub>s</sub>/Δf = 256/2 = 128 taps, κ = 16. The paper states only that P<sub>sat</sub> lands in the low thousands; slide to see how each term moves it.</div>}
    </Fig>
  );
}
function ErrorCurves({ psat, n }: { psat: number; n: number }) {
  const W = 900, H = 150, x = logScale(10, 1e6, 40, W - 20), y = linScale(0, 1, H - 22, 10);
  const eps = 0.08, approx = (P: number) => eps + 0.75 * Math.exp(-2.6 * P / psat), est = (P: number) => 0.9 * Math.sqrt(P / n) / Math.sqrt(1e6 / 3e4);
  const pts = (fn: (P: number) => number) => Array.from({ length: 121 }, (_, i) => { const P = 10 * Math.pow(1e5, i / 120); return `${i ? 'L' : 'M'}${x(P).toFixed(1)} ${y(Math.min(1, fn(P))).toFixed(1)}`; }).join('');
  return (
    <div>
      <Legend items={[['approximation', 'var(--s1)'], ['estimation ∝ √(P/n)', 'var(--s2)'], ['total (schematic)', 'var(--accent)']]} />
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label="Schematic error decomposition">
        <line className="axis" x1={40} x2={W - 20} y1={H - 22} y2={H - 22} />
        {[10, 100, 1e3, 1e4, 1e5, 1e6].map(v => <text key={v} className="tick" x={x(v)} y={H - 6} textAnchor="middle">{fmtCompact(v)}</text>)}
        <path d={pts(approx)} fill="none" stroke="var(--s1)" strokeWidth={2} />
        <path d={pts(est)} fill="none" stroke="var(--s2)" strokeWidth={2} />
        <path d={pts(P => approx(P) + est(P))} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
        <line x1={x(psat)} x2={x(psat)} y1={10} y2={H - 22} stroke="var(--ink-3)" strokeWidth={1} />
        <text x={x(psat) + 6} y={22} className="tick">P_sat</text>
      </svg>
    </div>
  );
}

/* ================================================================ fidelity */
const FID_FS = 256, FID_N = 2048;
export function Fidelity({ beat }: SceneProps) {
  const c = useColors();
  const [fc, setFc] = useState(2);
  useEffect(() => { if (beat === 0) setFc(0.1); if (beat === 1) setFc(3); if (beat === 2) setFc(0.5); }, [beat]);
  const { clean, blink } = useMemo(() => {
    const cl = spectralSynth(FID_N, FID_FS, f => 0.25 * pink(1.4, 1)(f) + 0.9 * peak(1.4, 0.35)(f) + 0.06 * peak(10, 1)(f), 77, 16);
    const bl = new Float64Array(FID_N), ev = [1.6, 4.4, 6.7];
    for (let i = 0; i < FID_N; i++) { const t = i / FID_FS; let v = 0; for (const e of ev) { const d = t - e, s = d < 0 ? 0.09 : 0.17; v += 110 * Math.exp(-(d * d) / (2 * s * s)); } bl[i] = v; }
    return { clean: cl, blink: bl };
  }, []);
  const energy = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return s; };
  const measure = (f: number) => {
    const hc = fftFilter(clean, FID_FS, butterHP(f, 4)), hb = fftFilter(blink, FID_FS, butterHP(f, 4));
    let lost = 0; for (let i = 0; i < FID_N; i++) lost += (clean[i] - hc[i]) ** 2;
    return { lost: (100 * lost) / energy(clean), resid: (100 * energy(hb)) / energy(blink), hc, hb };
  };
  const curve = useMemo(() => Array.from({ length: 36 }, (_, i) => { const f = 0.05 * Math.pow(400, i / 35); const m = measure(f); return { f, lost: m.lost, resid: m.resid }; }), []);
  const cur = useMemo(() => measure(fc), [fc]);
  const mix = useMemo(() => { const m = new Float64Array(FID_N); for (let i = 0; i < FID_N; i++) m[i] = clean[i] + blink[i]; return m; }, [clean, blink]);
  const W = 360, H = 300, x = linScale(0, 100, 46, W - 12), y = linScale(0, 100, H - 36, 14);
  const at05 = useMemo(() => measure(0.5), []);
  return (
    <Fig title="Cleaning by high-pass filtering · ground truth known" tag="Simulation · 256 Hz"
      controls={<>
        <Slider wide label="High-pass cutoff" value={Math.round(Math.log10(fc / 0.05) / Math.log10(400) * 100)} min={0} max={100} onChange={v => setFc(+(0.05 * Math.pow(400, v / 100)).toPrecision(2))} format={() => fc.toPrecision(2) + ' Hz'} />
        <span className="hint">4th-order Butterworth magnitude, applied zero-phase</span>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 370px', gap: 18, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
          <Legend items={[['recorded (brain + blink)', 'var(--ink-2)'], ['true brain signal', 'var(--sig)'], ['after filtering', 'var(--accent)'], ['removed', 'var(--s2)']]} />
          <CanvasView deps={[c, cur]} label="Mixture, cleaned and removed traces" draw={(ctx, w, h) => {
            const rh = h / 3, pad = 22;
            const removed = new Float64Array(FID_N), cleaned = new Float64Array(FID_N);
            for (let i = 0; i < FID_N; i++) { cleaned[i] = cur.hc[i] + cur.hb[i]; removed[i] = mix[i] - cleaned[i]; }
            const rows: [string, [Float64Array, string, number][]][] = [
              ['recorded', [[mix, c.ink2, 1.3]]],
              ['after filtering (green) vs true brain (teal)', [[clean, c.sig, 1.4], [cleaned, c.accent, 1.8]]],
              ['removed (amber) vs true blink (grey)', [[blink, c.ink3, 1.2], [removed, c.s2, 1.8]]],
            ];
            const span = (ds: [Float64Array, string, number][]) => { let lo = Infinity, hi = -Infinity; for (const [d] of ds) for (let i = 0; i < d.length; i++) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } const m = (hi - lo) * 0.08 || 1; return [lo - m, hi + m]; };
            rows.forEach(([nm, ds], i) => {
              const top = i * rh + pad, hh = rh - pad - 6, [lo, hi] = span(ds);
              ctx.save(); ctx.beginPath(); ctx.rect(0, top - 2, w, hh + 4); ctx.clip();
              ds.forEach(([d, col, lw]) => trace(ctx, d, 0, top, w, hh, lo, hi, col, lw));
              ctx.restore();
              if (i) hline(ctx, 0, w, i * rh, c.line);
              label(ctx, nm, 0, i * rh + 14, c.ink3, { mono: true, size: 11 });
            });
            label(ctx, '8 s', w - 4, h - 2, c.ink3, { mono: true, size: 10, align: 'right' });
          }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="stats" style={{ ['--cols' as string]: 2 }}>
            <Stat v={cur.resid.toFixed(0)} unit="%" l="blink energy left in" />
            <Stat v={cur.lost.toFixed(0)} unit="%" l="brain-signal energy distorted" hl={cur.lost > 20} />
          </div>
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ flex: 1 }} role="img" aria-label="Trade-off curve">
            <YAxis y={y} lo={0} hi={100} x0={46} x1={W - 12} count={4} fmt={v => v + '%'} title="brain signal distorted" />
            <XAxis x={x} ticks={[0, 25, 50, 75, 100]} y0={H - 36} fmt={v => v + '%'} title="blink energy remaining" x1={W - 12} />
            <text x={W - 14} y={30} className="tick" textAnchor="end">no free lunch</text>
            <path d={curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.resid).toFixed(1)} ${y(p.lost).toFixed(1)}`).join('')} fill="none" stroke="var(--s1)" strokeWidth={2} />
            {beat >= 2 && <g><Dot cx={x(at05.resid)} cy={y(at05.lost)} r={6} fill="var(--s3)" /><text x={x(at05.resid) + 10} y={y(at05.lost) - 8} className="lbl-2" style={{ fontSize: 12 }}>0.5 Hz · clinical pipeline edge</text></g>}
            <Dot cx={x(cur.resid)} cy={y(cur.lost)} r={8} fill="var(--accent)" />

          </svg>
        </div>
      </div>
    </Fig>
  );
}
