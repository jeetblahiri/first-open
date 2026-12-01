import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Slider, Stat, alpha, label, trace, useColors, vline } from '../components/ui';
import { Dot, HBar, VBar } from '../components/chart';
import { CHANNELS, DEFAULT_MONTAGE, POS, REGIONS, montage, type Channel, type MontageParams } from '../lib/eeg';
import { computeICS, EFFECT_SIZE, FEATURES, type ICS } from '../lib/ics';
import { gaussian, linScale, logScale, mean, quantile, rng, std } from '../lib/dsp';

/* ================================================================== cohort */
export function Cohort({ beat }: SceneProps) {
  const [hov, setHov] = useState<string | null>(null);
  const W = 960, H = 340, cols = 22, r = 7, step = 19.5;
  const block = (x0: number, name: string, n: number, half: number, epochs: number) => (
    <g>
      <text x={x0} y={26} className="lbl" style={{ fontSize: 22, fontFamily: 'var(--serif)' }}>{name}</text>
      <text x={x0} y={46} className="tick">{n} people · {half} epilepsy / {half} mimickers{beat >= 2 ? ` · ${epochs.toLocaleString()} epochs` : ''}</text>
      {Array.from({ length: n }, (_, i) => {
        const epi = i < half, cx = x0 + (i % cols) * step + r, cy = 66 + Math.floor(i / cols) * step + r;
        return <circle key={i} cx={cx} cy={cy} r={r} fill={epi ? 'var(--s2)' : 'var(--s1)'} opacity={hov === null || hov === (epi ? 'e' : 'm') ? 0.95 : 0.25} style={{ transition: 'opacity .3s' }}
          onMouseEnter={() => setHov(epi ? 'e' : 'm')} onMouseLeave={() => setHov(null)} />;
      })}
    </g>
  );
  return (
    <Fig title="The clinical cohort · one dot per person" tag="J. Neural Eng. 2026 · Table 1" data
      controls={<Legend items={[['Epilepsy', 'var(--s2)', 'dot'], ['Mimicker', 'var(--s1)', 'dot']]} />}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: 'auto', flex: 'none', marginTop: 6 }} role="img" aria-label="448 participants across two centres">
        {block(10, 'IHBAS', 230, 115, 32440)}
        {block(W / 2 + 26, 'MAX', 218, 109, 106141)}
      </svg>
      {beat === 1 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div className="card"><h4 style={{ color: 'var(--ink)' }}>Epilepsy subtypes</h4><p>Generalised (tonic-clonic, absence, myoclonic) · focal from temporal, frontal, parietal or occipital regions · focal-to-bilateral tonic-clonic · combined · syndromes incl. JME, SHE, SSPE</p></div>
        <div className="card"><h4 style={{ color: 'var(--ink)' }}>Mimicker categories</h4><p>Functional/psychogenic seizures (PNES/FND) · cardiac & syncopal · cerebrovascular & metabolic (TIA, hypoglycaemia) · sleep, autonomic & movement disorders · mixed or uncertain</p></div>
      </div>}
      {beat >= 2 && <div className="fade-in stats" style={{ ['--cols' as string]: 4 }}>
        <Stat v="138,581" l="ten-second epochs in total" hl />
        <Stat v="137 ± 17" l="IHBAS epilepsy · epochs per person" s="mimickers 145 ± 14" />
        <Stat v="682 ± 1035" l="MAX epilepsy · epochs per person" s="mimickers 292 ± 454" />
        <Stat v="1 person" l="= one prediction and one side of every split" />
      </div>}
      {beat === 0 && <div className="note">Retrospective routine interictal EEG from two tertiary neurology centres in Delhi. Labels from comprehensive clinical evaluation — history, examination, home video when available, and video-EEG in selected cases.</div>}
    </Fig>
  );
}

/* ================================================================ montage map */
export function HeadMap({ size = 260, highlight, onPick, regions = true, values }: { size?: number; highlight?: Channel | null; onPick?: (c: Channel) => void; regions?: boolean; values?: Partial<Record<Channel, number>> }) {
  const R = size * 0.4, cx = size / 2, cy = size / 2 + 6;
  const regionOf = (ch: Channel) => (REGIONS.frontal.includes(ch) ? 'var(--s2)' : REGIONS.temporal.includes(ch) ? 'var(--s3)' : REGIONS.occipital.includes(ch) ? 'var(--s1)' : 'var(--neutral)');
  return (
    <svg className="chart" viewBox={`0 0 ${size} ${size + 10}`} style={{ width: size, height: size + 10, flex: 'none' }} role="img" aria-label="19-channel 10–20 montage">
      <circle cx={cx} cy={cy} r={R + 18} fill="var(--bg-2)" stroke="var(--line-2)" />
      <path d={`M${cx - 12} ${cy - R - 16} L${cx} ${cy - R - 32} L${cx + 12} ${cy - R - 16}`} fill="none" stroke="var(--line-2)" />
      {CHANNELS.map(ch => {
        const [x, y] = POS[ch], px = cx + x * R, py = cy - y * R, on = highlight === ch, v = values?.[ch];
        return <g key={ch} onClick={() => onPick?.(ch)} style={{ cursor: onPick ? 'pointer' : 'default' }}>
          <circle cx={px} cy={py} r={on ? 15 : 13} fill={v !== undefined ? `color-mix(in oklab, var(--s2) ${Math.round(v * 100)}%, var(--panel))` : regions ? `color-mix(in oklab, ${regionOf(ch)} 35%, var(--panel))` : 'var(--panel)'} stroke={on ? 'var(--accent)' : regions ? regionOf(ch) : 'var(--line-2)'} strokeWidth={on ? 2.5 : 1.5} style={{ transition: 'all .3s' }} />
          <text x={px} y={py + 4} textAnchor="middle" style={{ fontSize: 9.5, fill: 'var(--ink)', fontWeight: 600 }}>{ch}</text>
        </g>;
      })}
    </svg>
  );
}

/* ================================================================ pipeline */
const STEPS = [
  { t: 'Harmonise', d: '19 common scalp channels; T3/T4/T5/T6 → T7/T8/P7/P8; non-EEG channels dropped', beat: 0 },
  { t: 'Re-reference', d: 'Average of the 19 retained channels', beat: 0 },
  { t: 'Band-pass', d: '0.5–40 Hz (MNE-Python)', beat: 1 },
  { t: 'Resample', d: 'IHBAS 256 Hz → 125 Hz (anti-aliased); MAX mostly 125 Hz', beat: 1 },
  { t: 'Epoch', d: 'Non-overlapping 10 s · 19 × 1,250 samples', beat: 2 },
  { t: 'No rejection', d: 'No ICA, no automated or manual epoch exclusion', beat: 1 },
];
export function Pipeline({ beat }: SceneProps) {
  const c = useColors();
  const fs = 125, secs = 60, n = fs * secs;
  const data = useMemo(() => montage({ ...DEFAULT_MONTAGE, seed: 11 }, n, fs), [n]);
  const [ch, setCh] = useState<Channel | null>('O1');
  const [ep, setEp] = useState(2);
  return (
    <Fig title="A single, reproducible pipeline for both centres" tag="J. Neural Eng. 2026 · §2.3"
      controls={<>
        <Slider wide label="Epoch" value={ep} min={0} max={secs / 10 - 1} onChange={setEp} format={v => `${v * 10}–${v * 10 + 10} s`} />
        <span className="hint">click an electrode to highlight its trace · colours = regions used by the slowing indices</span>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {STEPS.map((st, i) => <div key={st.t} className="card" style={{ padding: '8px 12px', transition: 'all .4s', opacity: beat >= st.beat ? 1 : 0.35, borderColor: beat === st.beat ? 'var(--accent)' : undefined }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}><span className="tick hint">{i + 1}</span><b style={{ fontSize: 14, color: 'var(--ink)' }}>{st.t}</b></div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.35, marginTop: 2 }}>{st.d}</div>
        </div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '270px 1fr', gap: 18, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <HeadMap highlight={ch} onPick={setCh} />
          <Legend items={[['Frontal RSI', 'var(--s2)', 'dot'], ['Temporal RSI', 'var(--s3)', 'dot'], ['Occipital RSI / PDR', 'var(--s1)', 'dot']]} />
        </div>
        <CanvasView deps={[c, ch, ep, beat]} label="19-channel EEG with 10-second epochs" draw={(ctx, w, h) => {
          const X0 = 42, rh = (h - 22) / CHANNELS.length, sx = (w - X0) / n;
          for (let e = 0; e <= secs / 10; e++) vline(ctx, X0 + e * 10 * fs * sx, 0, h - 20, beat >= 2 ? c.line2 : c.grid);
          if (beat >= 2) { ctx.fillStyle = alpha(c.accent, 0.12); ctx.fillRect(X0 + ep * 10 * fs * sx, 0, 10 * fs * sx, h - 20); ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.strokeRect(X0 + ep * 10 * fs * sx, 0.5, 10 * fs * sx, h - 21); }
          CHANNELS.forEach((name, i) => {
            const y = i * rh + rh / 2, on = name === ch;
            label(ctx, name, 2, y + 4, on ? c.ink : c.ink3, { mono: true, size: 10.5, weight: on ? 700 : 500 });
            const step = 3, d = new Float64Array(Math.floor(n / step)); for (let k = 0; k < d.length; k++) d[k] = data[i][k * step];
            trace(ctx, d, X0, y - rh * 0.95, w - X0, rh * 1.9, -75, 75, on ? c.accent : alpha(c.ink2, 0.7), on ? 1.4 : 0.7);
          });
          for (let s = 0; s <= secs; s += 10) label(ctx, s + ' s', X0 + s * fs * sx, h - 4, c.ink3, { mono: true, size: 10, align: 'center' });
        }} />
      </div>
    </Fig>
  );
}

/* ===================================================================== ICS */
const FAMILY_OF_BEAT = ['Spectral slowing', 'Posterior rhythm', 'Complexity|Synchrony', 'all'];
export function IcsScene({ beat }: SceneProps) {
  const [p, setP] = useState<MontageParams>({ ...DEFAULT_MONTAGE });
  const dp = useDeferredValue(p);
  const x = useMemo(() => montage(dp, 1250, 125), [dp]);
  const f = useMemo(() => computeICS(x, 125), [x]);
  const fam = FAMILY_OF_BEAT[beat] ?? 'all';
  const inFam = (fm: string) => fam === 'all' || fam.split('|').includes(fm);
  const set = (k: keyof MontageParams) => (v: number) => setP(o => ({ ...o, [k]: v }));
  return (
    <Fig title="All 13 features, computed live from one synthetic 10-s epoch" tag="Live computation"
      controls={<>
        <Slider label="Slowing" value={Math.round(p.slowing * 100)} min={0} max={100} onChange={v => set('slowing')(v / 100)} format={v => v + '%'} />
        <Slider label="Alpha peak" value={p.pdr} min={7} max={12.5} step={0.25} onChange={set('pdr')} format={v => v.toFixed(2) + ' Hz'} />
        <Slider label="O1/O2 asymmetry" value={p.asym} min={-0.5} max={0.5} step={0.05} onChange={set('asym')} format={v => v.toFixed(2)} />
        <Slider label="Coupling" value={Math.round(p.coupling * 100)} min={0} max={100} onChange={v => set('coupling')(v / 100)} format={v => v + '%'} />
        <Slider label="Irregularity" value={Math.round(p.fast * 100)} min={0} max={100} onChange={v => set('fast')(v / 100)} format={v => v + '%'} />
        <button type="button" className="toggle" onClick={() => setP(o => ({ ...o, seed: o.seed + 1 }))}>New epoch ↻</button>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 230px', gap: 14 }}>
        <Psd f={f} />
        <CorrMatrix R={f.R} hl={inFam('Synchrony')} />
      </div>
      <FeatureTable f={f} inFam={inFam} />
    </Fig>
  );
}
function Psd({ f }: { f: ReturnType<typeof computeICS> }) {
  const W = 640, H = 170, x = linScale(0, 32, 50, W - 10);
  const vals: number[] = []; for (let k = 0; k < f.f.length; k++) if (f.f[k] >= 0.5 && f.f[k] <= 32) vals.push(f.psdOcc[k], f.psdMean[k]);
  const ymax = Math.max(...vals) * 2, ymin = ymax / 3e3, y = logScale(ymin, ymax, H - 26, 8);
  const path = (s: Float64Array) => { let d = ''; for (let k = 0; k < f.f.length; k++) { if (f.f[k] < 0.5 || f.f[k] > 32) continue; d += (d ? 'L' : 'M') + x(f.f[k]).toFixed(1) + ' ' + y(Math.max(ymin, s[k])).toFixed(1); } return d; };
  const bands: [string, number, number][] = [['δ', 1, 4], ['θ', 4, 8], ['α', 8, 13], ['β', 13, 30]];
  return (
    <div>
      <Legend items={[['Mean over 19 channels', 'var(--ink-2)'], ['O1 + O2 (posterior)', 'var(--s1)']]} />
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label="Welch power spectral density">
        {bands.map(([n, a, b], i) => <g key={n}><rect x={x(a)} y={8} width={x(b) - x(a)} height={H - 34} fill={i % 2 ? 'var(--ink-3)' : 'var(--ink-2)'} opacity={0.06} /><text x={(x(a) + x(b)) / 2} y={22} textAnchor="middle" className="lbl-2" style={{ fontSize: 14 }}>{n}</text></g>)}
        <rect x={x(7)} y={H - 34} width={x(14) - x(7)} height={6} fill="var(--s1)" opacity={0.35} />
        {[0, 4, 8, 13, 20, 30].map(v => <text key={v} className="tick" x={x(v)} y={H - 8} textAnchor="middle">{v}</text>)}
        <text className="axis-title" x={W - 10} y={H - 8} textAnchor="end">Hz</text>
        <text className="axis-title" x={4} y={14}>PSD (log)</text>
        <path d={path(f.psdMean)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
        <path d={path(f.psdOcc)} fill="none" stroke="var(--s1)" strokeWidth={2} />
        <line x1={x(f.pdr)} x2={x(f.pdr)} y1={30} y2={H - 26} stroke="var(--accent)" strokeWidth={1.5} />
        <text x={x(f.pdr) + 6} y={42} className="lbl" style={{ fontSize: 12.5 }}>peak {f.pdr.toFixed(2)} Hz</text>
      </svg>
    </div>
  );
}
function CorrMatrix({ R, hl }: { R: number[][]; hl: boolean }) {
  const n = R.length, s = 11;
  return (
    <div style={{ opacity: hl ? 1 : 0.55, transition: 'opacity .4s' }}>
      <div className="hint" style={{ marginBottom: 4 }}>|R| · 19 × 19 Pearson</div>
      <svg className="chart" viewBox={`0 0 ${n * s + 30} ${n * s + 4}`} style={{ height: 176 }} role="img" aria-label="Inter-channel correlation matrix">
        {R.map((row, i) => row.map((v, j) => <rect key={i + '-' + j} x={30 + j * s} y={i * s} width={s - 1} height={s - 1} fill={`color-mix(in oklab, var(--s3) ${Math.round(Math.abs(v) * 100)}%, var(--bg-2))`} />))}
        {CHANNELS.map((c, i) => i % 3 === 0 ? <text key={c} x={26} y={i * s + 8} textAnchor="end" className="tick" style={{ fontSize: 8 }}>{c}</text> : null)}
      </svg>
    </div>
  );
}
function FeatureTable({ f, inFam }: { f: ICS; inFam: (fam: string) => boolean }) {
  const dmax = 0.5, bw = 110, cols = '1fr 84px 120px';
  const head = <div className="hint" style={{ display: 'grid', gridTemplateColumns: cols, gap: 8 }}><span>feature (hover for formula)</span><span style={{ textAlign: 'right' }}>this epoch</span><span>study |d|</span></div>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 26px', flex: 1, minHeight: 0, alignContent: 'start' }}>
      {head}{head}
      {FEATURES.map(ft => {
        const on = inFam(ft.family), [di, dm] = EFFECT_SIZE[ft.key];
        return (
          <div key={ft.key} title={`${ft.family}: ${ft.eq}`} style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, alignItems: 'center', height: 27, borderBottom: '1px solid var(--line)', opacity: on ? 1 : 0.3, transition: 'opacity .4s' }}>
            <span style={{ fontSize: 13.5, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ft.name}</span>
            <b className="tnum" style={{ textAlign: 'right', fontSize: 13.5, fontFamily: 'var(--mono)' }}>{(f[ft.key] as number).toFixed(ft.digits)}{ft.unit ? ' ' + ft.unit : ''}</b>
            <svg viewBox={`0 0 ${bw + 10} 18`} style={{ width: bw + 10, height: 18 }}>
              <HBar x0={0} x1={(di / dmax) * bw} y={1} h={7} fill="var(--s1)" />
              <HBar x0={0} x1={(dm / dmax) * bw} y={10} h={7} fill="var(--s2)" />
            </svg>
          </div>
        );
      })}
      <div className="note" style={{ gridColumn: '1 / -1', marginTop: 6 }}>Computed with the paper’s Eqs. 2–17 (Welch 4 s Hann, 50 % overlap; PE m = 3, τ = 1). Bars: epoch-level |Cohen’s d|, <span style={{ color: 'var(--s1)' }}>■</span> IHBAS <span style={{ color: 'var(--s2)' }}>■</span> MAX (0–0.5), read from the published Fig. 6.</div>
    </div>
  );
}

/* =============================================================== two-stage */
export function TwoStage({ beat }: SceneProps) {
  const c = useColors();
  const [frac, setFrac] = useState(0.25);
  const [n, setN] = useState(140);
  const [seed, setSeed] = useState(3);
  const [fold, setFold] = useState(0);
  useEffect(() => { if (beat !== 2) return; const t = setInterval(() => setFold(v => (v + 1) % 5), 1600); return () => clearInterval(t); }, [beat]);
  const probs = useMemo(() => {
    const r = rng(seed), out: number[] = [];
    for (let i = 0; i < n; i++) { const abn = r() < frac, z = abn ? 1.3 + 0.8 * gaussian(r) : -0.45 + 0.75 * gaussian(r); out.push(1 / (1 + Math.exp(-z))); }
    return out;
  }, [frac, n, seed]);
  const sorted = [...probs].sort((a, b) => b - a), topK = Math.max(1, Math.round(0.2 * n));
  const tail = { mean: mean(probs), sd: std(probs, 1), q90: quantile(probs, 0.9), q95: quantile(probs, 0.95), top20: mean(sorted.slice(0, topK)) };
  return (
    <Fig title={beat <= 1 ? 'One person, many epochs' : beat === 2 ? 'Five-fold subject-wise cross-validation' : 'Ablation: do the probability summaries add anything?'} tag={beat === 3 ? 'J. Neural Eng. 2026 · Table 4' : 'Illustrative values'} data={beat === 3}
      controls={beat <= 1 ? <>
        <Slider label="Abnormal-looking epochs" value={Math.round(frac * 100)} min={0} max={100} onChange={v => setFrac(v / 100)} format={v => v + '%'} />
        <Slider label="Epochs" value={n} min={60} max={700} step={10} onChange={setN} />
        <button type="button" className="toggle" onClick={() => setSeed(s => s + 1)}>Resample ↻</button>
      </> : undefined}>
      {beat <= 1 && <>
        <div className="hint">Stage 1 output · p(epilepsy) for each 10-s epoch of one person ({n} epochs ≈ {Math.round(n / 6)} min)</div>
        <CanvasView deps={[c, probs]} label="Epoch probabilities" style={{ flex: '0 0 64px' }} draw={(ctx, w, h) => {
          const cw = w / probs.length;
          probs.forEach((p, i) => { ctx.fillStyle = mixHex(c.s1, c.s2, p); ctx.fillRect(i * cw, 4, Math.max(1, cw - 0.5), h - 8); });
        }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, flex: 1, minHeight: 0 }}>
          <Histogram probs={probs} tail={tail} />
          {beat === 0 ? <div className="card fade-in" style={{ alignSelf: 'start' }}>
            <h4>Stage 1 · epoch level</h4>
            <math display="block"><mrow><msub><mi>p</mi><mi>j</mi></msub><mo>=</mo><mi>σ</mi><mo>(</mo><msubsup><mi>w</mi><mi>e</mi><mo>⊤</mo></msubsup><msub><mover><mi>x</mi><mo>~</mo></mover><mi>j</mi></msub><mo>+</mo><msub><mi>b</mi><mi>e</mi></msub><mo>)</mo><mo>,</mo><mspace width="6px" /><msub><mover><mi>x</mi><mo>~</mo></mover><mi>j</mi></msub><mo>∈</mo><msup><mi>ℝ</mi><mn>13</mn></msup></mrow></math>
            <p>ℓ2-regularised logistic regression (C = 1.0, lbfgs) on z-scored ICS features; class-balanced weights for MAX and pooled analyses. Hyperparameters fixed a priori — no tuning on held-out folds.</p>
          </div> : <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="hint">Stage 2 input · 31 numbers per person</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(31, 1fr)', gap: 2 }}>
              {Array.from({ length: 31 }, (_, i) => <span key={i} title={i < 13 ? 'mean of an ICS feature' : i < 26 ? 'SD of an ICS feature' : 'probability summary'} style={{ height: 30, borderRadius: 3, background: i < 13 ? 'var(--s1)' : i < 26 ? 'var(--s3)' : 'var(--s2)', opacity: 0.85 }} />)}
            </div>
            <Legend items={[['13 feature means', 'var(--s1)'], ['13 feature SDs', 'var(--s3)'], ['5 probability summaries', 'var(--s2)']]} />
            <div className="stats" style={{ ['--cols' as string]: 5 }}>
              {([['p̄', tail.mean], ['σ_p', tail.sd], ['q90', tail.q90], ['q95', tail.q95], ['top 20%', tail.top20]] as [string, number][]).map(([k, v]) => <Stat key={k} v={<span className="tnum" style={{ fontSize: 24 }}>{v.toFixed(2)}</span>} l={k} />)}
            </div>
            <div className="callout">→ second ℓ2 logistic regression (no class weighting) → <b>one probability per person</b>.</div>
          </div>}
        </div>
      </>}
      {beat === 2 && <Folds fold={fold} />}
      {beat === 3 && <Ablation />}
    </Fig>
  );
}
export function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
function Histogram({ probs, tail }: { probs: number[]; tail: { mean: number; q90: number; q95: number; top20: number } }) {
  const c = useColors();
  const W = 470, H = 250, bins = 20, counts = new Array(bins).fill(0);
  probs.forEach(p => counts[Math.min(bins - 1, Math.floor(p * bins))]++);
  const x = linScale(0, 1, 40, W - 10), y = linScale(0, Math.max(...counts) * 1.15, H - 30, 14);
  const marks: [string, number][] = [['p̄', tail.mean], ['q90', tail.q90], ['q95', tail.q95]];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Histogram of epoch probabilities">
      {counts.map((k, i) => <VBar key={i} x={x(i / bins) + 1} w={x(1 / bins) - x(0) - 2} y0={H - 30} y1={y(k)} fill={mixHex(c.s1, c.s2, (i + 0.5) / bins)} />)}
      <line className="axis" x1={40} x2={W - 10} y1={H - 30} y2={H - 30} />
      {[0, 0.25, 0.5, 0.75, 1].map(v => <text key={v} className="tick" x={x(v)} y={H - 12} textAnchor="middle">{v}</text>)}
      <text className="axis-title" x={W - 10} y={H - 12} dy={-16} textAnchor="end">epoch p(epilepsy)</text>
      {marks.map(([k, v], i) => <g key={k}><line x1={x(v)} x2={x(v)} y1={14} y2={H - 30} stroke="var(--ink)" strokeWidth={1.2} /><text x={x(v) + 4} y={24 + i * 14} className="tick" style={{ fill: 'var(--ink)' }}>{k}</text></g>)}
    </svg>
  );
}
function Folds({ fold }: { fold: number }) {
  const r = rng(5), people = Array.from({ length: 60 }, (_, i) => ({ epi: i % 2 === 0, f: Math.floor(r() * 5) }));
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {[0, 1, 2, 3, 4].map(k => <div key={k} className="card" style={{ borderColor: k === fold ? 'var(--accent)' : undefined, transition: 'border-color .4s' }}>
          <div className="hint" style={{ marginBottom: 8 }}>fold {k + 1} {k === fold ? '· held out' : '· training'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{people.filter(p => p.f === k).map((p, i) => <span key={i} style={{ width: 14, height: 14, borderRadius: '50%', background: p.epi ? 'var(--s2)' : 'var(--s1)', opacity: k === fold ? 1 : 0.45 }} />)}</div>
        </div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        <div className="card"><h4>1 · Split people, not epochs</h4><p>All epochs of a held-out person are set aside before any scaling or fitting.</p></div>
        <div className="card"><h4>2 · Fit on training people only</h4><p>Feature z-scoring, Stage 1 and Stage 2 are fitted on the four training folds; the held-out fold is scored once.</p></div>
        <div className="card"><h4>3 · Pool out-of-fold scores</h4><p>Concatenate the five held-out sets; AUC with 1,000 subject-level bootstrap resamples for the 95 % CI.</p></div>
      </div>
      <Legend items={[['epilepsy', 'var(--s2)', 'dot'], ['mimicker', 'var(--s1)', 'dot']]} />
    </div>
  );
}
function Ablation() {
  const rows = [{ c: 'IHBAS', full: 0.736, red: 0.734, d: 0.002, lo: -0.016, hi: 0.021 }, { c: 'MAX', full: 0.804, red: 0.812, d: -0.007, lo: -0.025, hi: 0.008 }];
  const W = 900, x = linScale(-0.04, 0.04, 160, W - 40);
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <svg className="chart" viewBox={`0 0 ${W} 190`} role="img" aria-label="Delta AUC with 95% CI">
        {[-0.04, -0.02, 0, 0.02, 0.04].map(v => <g key={v}><line className="grid" x1={x(v)} x2={x(v)} y1={20} y2={150} /><text className="tick" x={x(v)} y={170} textAnchor="middle">{v > 0 ? '+' : ''}{v.toFixed(2)}</text></g>)}
        <line x1={x(0)} x2={x(0)} y1={14} y2={150} stroke="var(--ink-2)" strokeWidth={1.5} />
        <text x={x(0)} y={12} textAnchor="middle" className="tick">no difference</text>
        {rows.map((r, i) => { const y = 60 + i * 56; return <g key={r.c}>
          <text x={150} y={y + 5} textAnchor="end" className="lbl" style={{ fontSize: 15 }}>{r.c}</text>
          <line x1={x(r.lo)} x2={x(r.hi)} y1={y} y2={y} stroke="var(--ink)" strokeWidth={2} />
          <Dot cx={x(r.d)} cy={y} r={8} fill="var(--accent)" />
          <text x={x(r.hi) + 10} y={y + 5} className="lbl-2" style={{ fontSize: 13 }}>ΔAUC {r.d > 0 ? '+' : ''}{r.d.toFixed(3)} ({r.lo.toFixed(3)} to {r.hi > 0 ? '+' : ''}{r.hi.toFixed(3)})</text>
        </g>; })}
        <text x={W - 40} y={186} textAnchor="end" className="axis-title">ΔAUC = 31-feature − 26-feature (paired bootstrap, 1,000 resamples)</text>
      </svg>
      <div className="stats" style={{ ['--cols' as string]: 4 }}>
        <Stat v="0.736" l="IHBAS · 31 features" s="26 features: 0.734" />
        <Stat v="0.804" l="MAX · 31 features" s="26 features: 0.812" />
        <Stat v="≈ 0" l="contribution of the five tail summaries" hl />
        <Stat v="redundant" l="Stage-1 posteriors are a linear function of the same features already summarised" />
      </div>
      <div className="note">AUCs in this dedicated ablation differ slightly from Table 2 because folds were reshuffled.</div>
    </div>
  );
}
