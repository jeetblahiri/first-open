import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Seg, Slider, Stat, Tip, Toggle, hline, label, localPoint, trace, useColors, useTween } from '../components/ui';
import { XAxis, YAxis, Dot } from '../components/chart';
import sweepRaw from '../data/femto-sweep.json';
import { TAU, butterHP, fftFilter, linScale, logScale, fmtInt, fmtCompact, pearson, power } from '../lib/dsp';
import { spectralSynth, pink, peak, neuralLoop, artifactLoop, snrScale, blinkPulse, NEURAL_SPEC, FS as WFS } from '../lib/eeg';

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

/* ================================================================== wiener */
// Single-channel oracle Wiener filter for the simulated blink and its best L-tap FIR.
// Spectra are analytic (the synthesis spectrum of the background and |P(f)|² of one
// blink pulse), each scaled to the measured power of the simulated signal.
const WG_DF = 0.0625, WG_NF = Math.round(WFS / 2 / WG_DF) + 1; // 0 … 128 Hz
const L_SET = [3, 5, 9, 15, 25, 41, 65, 97, 129, 193, 255];
const KAPPA = 16;
type WienerBase = { Sss: Float64Array; Sbb: Float64Array; s: Float64Array; b: Float64Array };
let wienerBase: WienerBase | null = null;
const trapW = (k: number) => (k === 0 || k === WG_NF - 1 ? 0.5 : 1);
function getWienerBase(): WienerBase {
  if (wienerBase) return wienerBase;
  const s = neuralLoop(), b = artifactLoop('blink');
  const Sss = new Float64Array(WG_NF), Sbb = new Float64Array(WG_NF), half = 2 * WFS;
  for (let k = 0; k < WG_NF; k++) {
    const f = k * WG_DF;
    Sss[k] = NEURAL_SPEC(Math.max(f, WG_DF / 2));
    let re = 0, im = 0;
    for (let i = -half; i <= half; i++) { const v = blinkPulse(i / WFS), a = (TAU * f * i) / WFS; re += v * Math.cos(a); im -= v * Math.sin(a); }
    Sbb[k] = re * re + im * im;
  }
  const integ = (a: Float64Array) => { let t = 0; for (let k = 0; k < WG_NF; k++) t += a[k] * trapW(k); return t * WG_DF; };
  const ks = power(s) / integ(Sss), kb = power(b) / integ(Sbb);
  for (let k = 0; k < WG_NF; k++) { Sss[k] *= ks; Sbb[k] *= kb; }
  return (wienerBase = { Sss, Sbb, s, b });
}
/** Linear interpolation of a 0…128 Hz grid. */
const at = (a: Float64Array, f: number) => { const x = Math.min(WG_NF - 1, Math.abs(f) / WG_DF), i = Math.floor(x), t = x - i; return i >= WG_NF - 1 ? a[WG_NF - 1] : a[i] * (1 - t) + a[i + 1] * t; };
/** Truncated ideal impulse response (least-squares-best symmetric L-tap FIR) and its zero-phase response. */
function firResponse(H: Float64Array, L: number) {
  const out = new Float64Array(WG_NF);
  for (let j = 0; j < L; j++) {
    const n = j - (L - 1) / 2, th = (TAU * WG_DF * n) / WFS, c2 = 2 * Math.cos(th);
    let c = 1, cp = Math.cos(th), h = 0;
    for (let k = 0; k < WG_NF; k++) { h += H[k] * c * trapW(k); const nx = c2 * c - cp; cp = c; c = nx; }
    h *= (2 * WG_DF) / WFS;
    c = 1; cp = Math.cos(th);
    for (let k = 0; k < WG_NF; k++) { out[k] += h * c; const nx = c2 * c - cp; cp = c; c = nx; }
  }
  return out;
}
export function Wiener({ beat }: SceneProps) {
  const c = useColors();
  const [snr, setSnr] = useState(-3), [fir, setFir] = useState(false), [L, setL] = useState(129);
  useEffect(() => {
    setSnr(beat === 1 ? -7 : -3);
    setFir(beat >= 2);
    setL(beat === 2 ? 15 : 129);
  }, [beat]);
  const base = useMemo(getWienerBase, []);
  const k = useMemo(() => snrScale(base.s, base.b, snr), [base, snr]);
  const H = useMemo(() => { const o = new Float64Array(WG_NF); for (let i = 0; i < WG_NF; i++) o[i] = base.Sss[i] / (base.Sss[i] + k * k * base.Sbb[i]); return o; }, [base, k]);
  const mix = useMemo(() => { const m = new Float64Array(base.s.length); for (let i = 0; i < m.length; i++) m[i] = base.s[i] + k * base.b[i]; return m; }, [base, k]);
  const wOut = useMemo(() => fftFilter(mix, WFS, f => at(H, f)), [mix, H]);
  const HL = useMemo(() => firResponse(H, L), [H, L]);
  const lOut = useMemo(() => fftFilter(mix, WFS, f => at(HL, f)), [mix, HL]);
  const curve = useMemo(() => L_SET.map(l => { const R = firResponse(H, l); return { l, cc: pearson(fftFilter(mix, WFS, f => at(R, f)), base.s) }; }), [H, mix, base]);
  const ccMix = pearson(mix, base.s), ccW = pearson(wOut, base.s), ccL = pearson(lOut, base.s);
  // 10 → 90 % rise of the gain, and the tap count it implies
  const f10 = (H.findIndex(v => v >= 0.1) * WG_DF), f90 = (H.findIndex(v => v >= 0.9) * WG_DF), dF = Math.max(WG_DF, f90 - Math.max(0, f10));
  const out = fir ? lOut : wOut, outCol = fir ? c.s3 : c.accent;
  const FMAX = 40, X0 = 46;
  // chart: CC vs L
  const CW = 330, CH = 210, cx = logScale(3, 255, 44, CW - 14);
  const ccLo = Math.floor(Math.min(ccMix, ...curve.map(p => p.cc)) * 20) / 20, ccHi = Math.ceil((ccW + 0.01) * 20) / 20;
  const cy = linScale(ccLo, ccHi, CH - 40, 22);
  return (
    <Fig title="Oracle Wiener filter for one channel · blink + background" tag="Simulation · 256 Hz"
      controls={<>
        <Slider label="Blink SNR" value={snr} min={-7} max={2} step={0.5} onChange={setSnr} format={v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'} />
        <Toggle on={fir} onChange={setFir} color="var(--s3)">Finite filter</Toggle>
        <Slider label="L taps" value={L} min={3} max={255} onChange={v => { setL(v); setFir(true); }} />
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 330px', gap: 18, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
          <Legend items={[['brain spectrum', 'var(--sig)'], ['blink spectrum', 'var(--s2)'], ['Wiener gain H(f)', 'var(--accent)'], ...(fir ? [[`${L}-tap FIR`, 'var(--s3)'] as [string, string]] : [])]} />
          <CanvasView deps={[c, H, HL, fir, k]} label="Power spectra and the Wiener gain" style={{ flex: '1.25 1 0' }} draw={(ctx, w, h) => {
            const x = linScale(0, FMAX, X0, w - 8), gap = 14, h1 = (h - 22 - gap) * 0.45, top2 = h1 + gap, h2 = h - 22 - top2;
            // spectra (dB)
            const db = (v: number) => 10 * Math.log10(Math.max(1e-12, v));
            let mx = -Infinity; for (let i = 0; i * WG_DF <= FMAX; i++) mx = Math.max(mx, db(base.Sss[i]), db(k * k * base.Sbb[i]));
            const hi = Math.ceil(mx / 10) * 10, lo = hi - 60, y1 = linScale(lo, hi, h1, 4);
            for (const v of [lo, lo + 20, lo + 40, hi]) { hline(ctx, X0, w - 8, y1(v), c.grid); label(ctx, String(v), X0 - 6, y1(v) + 4, c.ink3, { mono: true, size: 10.5, align: 'right' }); }
            label(ctx, 'dB', 6, 12, c.ink3, { mono: true, size: 10.5 });
            const nF = Math.round(FMAX / WG_DF) + 1, sp = new Float64Array(nF), bp = new Float64Array(nF);
            for (let i = 0; i < nF; i++) { sp[i] = Math.max(lo - 10, db(base.Sss[i])); bp[i] = Math.max(lo - 10, db(k * k * base.Sbb[i])); } // below the axis: clipped, not flattened
            ctx.save(); ctx.beginPath(); ctx.rect(X0, 0, w - 8 - X0, h1 + 2); ctx.clip();
            trace(ctx, bp, X0, 4, w - 8 - X0, h1 - 4, lo, hi, c.s2, 2);
            trace(ctx, sp, X0, 4, w - 8 - X0, h1 - 4, lo, hi, c.sig, 2);
            ctx.restore();
            label(ctx, 'power spectra', w - 10, 14, c.ink3, { mono: true, size: 11, align: 'right' });
            // gain
            const gy = linScale(-0.25, 1.2, top2 + h2, top2);
            for (const v of [0, 0.5, 1]) { hline(ctx, X0, w - 8, gy(v), v === 0 ? c.line2 : c.grid); label(ctx, v.toFixed(1), X0 - 6, gy(v) + 4, c.ink3, { mono: true, size: 10.5, align: 'right' }); }
            label(ctx, 'gain', 6, top2 + 12, c.ink3, { mono: true, size: 10.5 });
            const gs = H.subarray(0, nF), gl = HL.subarray(0, nF);
            ctx.save(); ctx.beginPath(); ctx.rect(X0, top2, w - 8 - X0, h2); ctx.clip();
            if (fir) trace(ctx, gl, X0, gy(1.2), w - 8 - X0, gy(-0.25) - gy(1.2), -0.25, 1.2, c.s3, 1.8);
            trace(ctx, gs, X0, gy(1.2), w - 8 - X0, gy(-0.25) - gy(1.2), -0.25, 1.2, c.accent, 2.5);
            ctx.restore();
            label(ctx, '← eye dominates: gain → 0', x(5.2), gy(0.12), c.ink2, { size: 13 });
            label(ctx, 'brain dominates: gain ≈ 1, signal passes ↑', w - 10, gy(0.55), c.ink2, { size: 13, align: 'right' });
            for (const f of [0, 5, 10, 15, 20, 25, 30, 35]) label(ctx, String(f), x(f), h - 6, c.ink3, { mono: true, size: 10.5, align: 'center' });
            label(ctx, '40 Hz', w - 8, h - 6, c.ink3, { mono: true, size: 10.5, align: 'right' });
          }} />
          <CanvasView deps={[c, out, mix, outCol]} label="Recorded trace and denoised output" style={{ flex: '1 1 0' }} draw={(ctx, w, h) => {
            const N = WFS * 8, rh = h / 2, pad = 20;
            const rows: [string, [ArrayLike<number>, string, number][]][] = [
              ['recorded (brain + blink)', [[mix.subarray(0, N), c.ink2, 1.3]]],
              [fir ? `output of the ${L}-tap filter (violet) vs true brain (teal)` : 'Wiener output (green) vs true brain (teal)', [[base.s.subarray(0, N), c.sig, 1.4], [out.subarray(0, N), outCol, 1.8]]],
            ];
            rows.forEach(([nm, ds], i) => {
              let lo = Infinity, hi = -Infinity; for (const [d] of ds) for (let j = 0; j < d.length; j++) { lo = Math.min(lo, d[j]); hi = Math.max(hi, d[j]); }
              const m = (hi - lo) * 0.08 || 1, top = i * rh + pad, hh = rh - pad - 4;
              ds.forEach(([d, col, lw]) => trace(ctx, d, 0, top, w, hh, lo - m, hi + m, col, lw));
              if (i) hline(ctx, 0, w, i * rh, c.line);
              label(ctx, nm, 0, i * rh + 13, c.ink3, { mono: true, size: 11 });
            });
            label(ctx, '8 s', w - 4, h - 2, c.ink3, { mono: true, size: 10, align: 'right' });
          }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div className="stats" style={{ ['--cols' as string]: 2 }}>
            <Stat v={ccMix.toFixed(3)} l="CC with true brain · recorded" />
            <Stat v={(fir ? ccL : ccW).toFixed(3)} l={fir ? `CC · ${L}-tap filter` : 'CC · Wiener optimum'} hl />
          </div>
          <svg className="chart" viewBox={`0 0 ${CW} ${CH}`} style={{ height: CH }} role="img" aria-label="Correlation with the true brain signal versus filter length">
            <YAxis y={cy} lo={ccLo} hi={ccHi} x0={44} x1={CW - 14} count={4} fmt={v => v.toFixed(2)} title="CC with true brain" />
            <XAxis x={cx} ticks={[3, 9, 25, 65, 129, 255]} y0={CH - 40} title="FIR length L (taps, log)" x1={CW - 14} />
            <line x1={44} x2={CW - 14} y1={cy(ccW)} y2={cy(ccW)} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={50} y={cy(ccW) - 6} className="lbl-2" style={{ fontSize: 12 }}>Wiener optimum</text>
            <path d={curve.map((p, i) => `${i ? 'L' : 'M'}${cx(p.l).toFixed(1)} ${cy(p.cc).toFixed(1)}`).join('')} fill="none" stroke="var(--s3)" strokeWidth={2} />
            {fir && <Dot cx={cx(L)} cy={cy(ccL)} r={7} fill="var(--s3)" />}
          </svg>
          {beat < 3 ? (
            <div className="card" style={{ opacity: fir ? 1 : 0.45, transition: 'opacity .4s' }}>
              <h4>How many taps?</h4>
              <p>The gain rises from 10 % to 90 % over <b className="tnum">Δf ≈ {dF.toFixed(1)} Hz</b>, so the filter needs about f<sub>s</sub>/Δf ≈ <b className="tnum">{Math.round(WFS / dF)}</b> taps. Shorter filters cannot follow the transition and leave blink energy behind.</p>
            </div>
          ) : (
            <div className="card fade-in" style={{ borderColor: 'color-mix(in oklab, var(--accent) 55%, transparent)' }}>
              <h4>From taps to parameters</h4>
              <p>C = 1 channel, r = 1 source: DoF = rC + r²L = <b className="tnum">{fmtInt(1 + L)}</b>. With an illustrative CNN overhead κ = {KAPPA}: <b className="tnum">≈ {fmtInt(KAPPA * (1 + L))} parameters</b>.</p>
            </div>
          )}
        </div>
      </div>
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
