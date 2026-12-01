import { useEffect, useMemo, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Seg, Slider, Stat, hline, label, trace, useColors, vline, alpha } from '../components/ui';
import { HBar, VBar, Dot, YAxis } from '../components/chart';
import { linScale, logScale, normCdf, normInv, fftFilter, butterLP } from '../lib/dsp';
import { spectralSynth, peak, pink } from '../lib/eeg';
import rocIhbas from '../assets/figures/roc-ihbas.png';
import rocMax from '../assets/figures/roc-max.png';

/* ================================================================ confound */
// Table 1 (epochs per subject, mean ± SD) and Table 3 (AUC), JNE 2026.
const GROUPS = [
  { c: 'IHBAS', g: 'epilepsy', m: 137, sd: 17, min: 22.9, col: 'var(--s2)' },
  { c: 'IHBAS', g: 'mimickers', m: 145, sd: 14, min: 24.1, col: 'var(--s1)' },
  { c: 'MAX', g: 'epilepsy', m: 682, sd: 1035, min: 113.6, col: 'var(--s2)' },
  { c: 'MAX', g: 'mimickers', m: 292, sd: 454, min: 48.7, col: 'var(--s1)' },
];
const logn = (m: number, sd: number) => { const s2 = Math.log(1 + (sd / m) ** 2); return { mu: Math.log(m) - s2 / 2, s: Math.sqrt(s2) }; };
const pGreater = (a: { mu: number; s: number }, b: { mu: number; s: number }) => normCdf((a.mu - b.mu) / Math.hypot(a.s, b.s));
const CONDS = ['With length', 'Without length', 'Fixed 10 min', 'Fixed 20 min', 'Fixed 30 min'];
const SERIES: { k: string; v: number[]; col: string }[] = [
  { k: 'Within IHBAS', v: [0.76, 0.723, 0.724, 0.744, 0.729], col: 'var(--s1)' },
  { k: 'Within MAX', v: [0.79, 0.79, 0.769, 0.758, 0.755], col: 'var(--s2)' },
  { k: 'MAX → IHBAS', v: [0.716, 0.725, 0.721, 0.721, 0.722], col: 'var(--s3)' },
  { k: 'IHBAS → MAX', v: [0.36, 0.725, 0.725, 0.703, 0.711], col: 'var(--s4)' },
];
export function Confound({ beat }: SceneProps) {
  const [cond, setCond] = useState(0);
  useEffect(() => setCond(beat >= 2 ? 1 : 0), [beat]);
  const L = GROUPS.map(g => logn(g.m, g.sd));
  const ihbasRule = pGreater(L[1], L[0]);        // within IHBAS: longer → mimicker
  const transferRule = 1 - pGreater(L[2], L[3]); // same rule applied at MAX
  return (
    <Fig title={beat === 0 ? 'Recording duration by centre and diagnosis' : beat === 1 ? 'Cross-centre AUC with and without recording length' : 'Robustness checks across conditions'} tag="J. Neural Eng. 2026 · Tables 1 & 3" data
      controls={beat === 1 ? <Seg value={cond} onChange={setCond} options={[[0, 'Length included'], [1, 'Length excluded']]} /> : undefined}>
      {beat === 0 && <Durations />}
      {beat === 1 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 18, flex: 1 }}>
        <AucBars cond={cond} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card"><h4>Why it inverts</h4><p>At IHBAS mimickers are recorded slightly <b>longer</b>; at MAX people with epilepsy are recorded much longer. A rule learned in one place points the wrong way in the other.</p></div>
          <div className="stats" style={{ ['--cols' as string]: 2 }}>
            <Stat v={ihbasRule.toFixed(2)} l="AUC of “longer ⇒ mimicker” at IHBAS" />
            <Stat v={transferRule.toFixed(2)} l="the same rule applied at MAX" hl />
          </div>
          <div className="note">Teaching calculation, not a study result: recording lengths modelled as log-normal with the published means and SDs (Table 1); AUC = Φ(Δμ / √(σ₁² + σ₂²)). The published model with length included scored 0.360.</div>
        </div>
      </div>}
      {beat === 2 && <Slope />}
    </Fig>
  );
}
function Durations() {
  const W = 940, H = 210, x = linScale(0, 120, 190, W - 60);
  const D = logScale(20, 6000, 60, W - 20);
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label="Mean recording duration">
        {[0, 30, 60, 90, 120].map(v => <g key={v}><line className="grid" x1={x(v)} x2={x(v)} y1={8} y2={H - 26} /><text className="tick" x={x(v)} y={H - 8} textAnchor="middle">{v} min</text></g>)}
        {GROUPS.map((g, i) => { const y = 14 + i * 44 + (i >= 2 ? 10 : 0); return <g key={i}>
          <text x={180} y={y + 16} textAnchor="end" className="lbl" style={{ fontSize: 14 }}>{g.c} · {g.g}</text>
          <HBar x0={x(0)} x1={x(g.min)} y={y + 2} h={20} fill={g.col} />
          <text x={x(g.min) + 8} y={y + 17} className="lbl" style={{ fontSize: 14 }}>{g.min} min</text>
        </g>; })}
      </svg>
      <div className="hint">Shape of epochs-per-person distributions · log-normal with the published mean ± SD, each curve scaled to its own peak (teaching model)</div>
      <svg className="chart" viewBox={`0 0 ${W} 150`} style={{ height: 150 }} role="img" aria-label="Recording length distributions">
        {[30, 100, 300, 1000, 3000].map(v => <g key={v}><line className="grid" x1={D(v)} x2={D(v)} y1={6} y2={124} /><text className="tick" x={D(v)} y={142} textAnchor="middle">{v} epochs</text></g>)}
        {GROUPS.map((g, i) => { const p = logn(g.m, g.sd); const pts: string[] = []; let mx = 0; const ys: number[] = [];
          for (let k = 0; k <= 200; k++) { const v = 20 * Math.pow(300, k / 200), z = (Math.log(v) - p.mu) / p.s, dens = Math.exp(-z * z / 2) / p.s; ys.push(dens); mx = Math.max(mx, dens); }
          ys.forEach((d, k) => { const v = 20 * Math.pow(300, k / 200); pts.push(`${k ? 'L' : 'M'}${D(v).toFixed(1)} ${(124 - (d / mx) * 100).toFixed(1)}`); });
          return <path key={i} d={pts.join('')} fill="none" stroke={g.col} strokeWidth={2} strokeDasharray={g.c === 'MAX' ? undefined : '6 4'} />; })}
      </svg>
      <Legend items={[['epilepsy', 'var(--s2)'], ['mimickers', 'var(--s1)'], ['IHBAS (dashed): narrow', 'var(--ink-3)', 'dash'], ['MAX (solid): wide, long tail', 'var(--ink-3)']]} />
    </div>
  );
}
function AucBars({ cond }: { cond: number }) {
  const W = 560, H = 330, y = linScale(0.3, 0.85, H - 40, 16), bw = 70;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="AUC by validation direction">
      <YAxis y={y} lo={0.3} hi={0.85} x0={44} x1={W - 10} ticks={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8]} fmt={v => v.toFixed(1)} title="subject-level ROC AUC" />
      <line x1={44} x2={W - 10} y1={y(0.5)} y2={y(0.5)} stroke="var(--ink-2)" strokeWidth={1.5} />
      <text x={W - 12} y={y(0.5) - 6} textAnchor="end" className="tick">chance</text>
      {SERIES.map((s, i) => { const xx = 70 + i * 122, v = s.v[cond]; return <g key={s.k}>
        <VBar x={xx} w={bw} y0={y(0.3)} y1={y(v)} fill={s.col} />
        <text x={xx + bw / 2} y={y(v) - 8} textAnchor="middle" className="lbl" style={{ fontSize: 15 }}>{v.toFixed(3)}</text>
        <text x={xx + bw / 2} y={H - 18} textAnchor="middle" className="lbl-2" style={{ fontSize: 12.5 }}>{s.k}</text>
      </g>; })}
    </svg>
  );
}
function Slope() {
  const [hov, setHov] = useState<number | null>(null);
  const W = 940, H = 330, x = linScale(0, 4, 120, W - 140), y = linScale(0.3, 0.82, H - 34, 14);
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
      <Legend items={SERIES.map(s => [s.k, s.col] as [string, string])} />
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="AUC across recording-length conditions">
        <YAxis y={y} lo={0.3} hi={0.82} x0={120} x1={W - 140} ticks={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8]} fmt={v => v.toFixed(1)} />
        <line x1={120} x2={W - 140} y1={y(0.5)} y2={y(0.5)} stroke="var(--ink-3)" strokeWidth={1} />
        {CONDS.map((c, i) => <text key={c} className="tick" x={x(i)} y={H - 10} textAnchor="middle" style={{ fill: i === 0 ? 'var(--bad)' : undefined }}>{c}</text>)}
        {SERIES.map((s, si) => <g key={s.k} opacity={hov === null || hov === si ? 1 : 0.2} onMouseEnter={() => setHov(si)} onMouseLeave={() => setHov(null)} style={{ transition: 'opacity .3s' }}>
          <path d={s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')} fill="none" stroke={s.col} strokeWidth={2.2} />
          {s.v.map((v, i) => <Dot key={i} cx={x(i)} cy={y(v)} r={5} fill={s.col} />)}
          {hov === si && s.v.map((v, i) => <text key={'t' + i} x={x(i)} y={y(v) - 12} textAnchor="middle" className="lbl" style={{ fontSize: 12.5 }}>{v.toFixed(3)}</text>)}
          {si === 3 && <text x={x(0) + 10} y={y(0.36) + 4} className="lbl" style={{ fontSize: 13 }}>0.360 · inverted ranking</text>}
        </g>)}
      </svg>
      <div className="note">Hover a line for its values. Without recording length, or with every recording truncated to its first 10, 20 or 30 minutes, cross-centre AUC stays at 0.70–0.73 in both directions.</div>
    </div>
  );
}

/* =========================================================== discrimination */
const PRESETS: [string, number][] = [['Chance', 0.5], ['IHBAS 0.723', 0.723], ['MAX 0.790', 0.79], ['IHBAS→MAX with length 0.360', 0.36]];
export function Discrimination({ beat }: SceneProps) {
  const [auc, setAuc] = useState(0.723);
  const [tau, setTau] = useState(0.4);
  const [roc, setRoc] = useState<'ihbas' | 'max'>('ihbas');
  useEffect(() => { if (beat === 0) setAuc(0.723); }, [beat]);
  const d = Math.SQRT2 * normInv(auc);
  const tpr = 1 - normCdf(tau - d), fpr = 1 - normCdf(tau);
  const W = 520, H = 260, sx = linScale(-4, 5, 20, W - 20), dens = (z: number) => Math.exp(-z * z / 2);
  const curve = (mu: number) => Array.from({ length: 181 }, (_, i) => { const z = -4 + i * 0.05; return `${i ? 'L' : 'M'}${sx(z).toFixed(1)} ${(H - 40 - dens(z - mu) * 150).toFixed(1)}`; }).join('');
  const R = 250, rx = linScale(0, 1, 40, R - 10), ry = linScale(0, 1, R - 30, 10);
  const rocPath = Array.from({ length: 121 }, (_, i) => { const t = 6 - i * 0.1; return `${i ? 'L' : 'M'}${rx(1 - normCdf(t)).toFixed(1)} ${ry(1 - normCdf(t - d)).toFixed(1)}`; }).join('');
  return (
    <Fig title={beat === 1 ? 'Within-centre ROC curves (published, five-fold subject-wise CV)' : 'What an AUC means — equal-variance binormal model'} tag={beat === 1 ? 'J. Neural Eng. 2026 · Fig. 1' : 'Interactive explainer'} data={beat === 1}
      controls={beat === 1 ? <Seg value={roc} onChange={setRoc} options={[['ihbas', 'IHBAS · 0.723'], ['max', 'MAX · 0.790']]} /> : <>
        <Seg value={auc} onChange={setAuc} options={PRESETS.map(([l, v]) => [v, l] as [number, string])} />
        <Slider label="Threshold" value={tau} min={-3} max={4} step={0.05} onChange={setTau} format={v => v.toFixed(2)} />
      </>}>
      {beat !== 1 ? <div style={{ display: 'grid', gridTemplateColumns: '1fr 270px', gap: 18, flex: 1 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Legend items={[['mimickers · score distribution', 'var(--s1)'], ['epilepsy · score distribution', 'var(--s2)']]} />
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Two score distributions with a threshold">
            <line className="axis" x1={20} x2={W - 20} y1={H - 40} y2={H - 40} />
            <path d={curve(0) + `L${sx(5)} ${H - 40}L${sx(-4)} ${H - 40}Z`} fill="var(--s1)" opacity={0.18} />
            <path d={curve(d) + `L${sx(5)} ${H - 40}L${sx(-4)} ${H - 40}Z`} fill="var(--s2)" opacity={0.18} />
            <path d={curve(0)} fill="none" stroke="var(--s1)" strokeWidth={2} />
            <path d={curve(d)} fill="none" stroke="var(--s2)" strokeWidth={2} style={{ transition: 'd .5s' }} />
            <line x1={sx(tau)} x2={sx(tau)} y1={20} y2={H - 40} stroke="var(--ink)" strokeWidth={2} />
            <text x={sx(tau) + 6} y={22} className="lbl" style={{ fontSize: 12.5 }}>threshold: above → call “epilepsy”</text>
            <text x={20} y={H - 14} className="tick">model score (lower ← → higher p(epilepsy))</text>
          </svg>
          {beat === 2 && <div className="stats fade-in" style={{ ['--cols' as string]: 3 }}>
            <Stat v={<span style={{ fontSize: 26 }}>0.661 · 0.716</span>} l="Accuracy at τ = 0.5 · IHBAS · MAX" />
            <Stat v={<span style={{ fontSize: 26 }}>0.591 · 0.679</span>} l="Sensitivity · IHBAS · MAX" />
            <Stat v={<span style={{ fontSize: 26 }}>0.730 · 0.752</span>} l="Specificity · IHBAS · MAX" />
          </div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <svg className="chart" viewBox={`0 0 ${R} ${R}`} style={{ height: R }} role="img" aria-label="ROC curve">
            <rect x={40} y={10} width={R - 50} height={R - 40} fill="none" stroke="var(--line-2)" />
            <line x1={rx(0)} y1={ry(0)} x2={rx(1)} y2={ry(1)} stroke="var(--ink-3)" strokeWidth={1} />
            <path d={rocPath} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
            <Dot cx={rx(fpr)} cy={ry(tpr)} r={6} fill="var(--ink)" />
            <text x={rx(0.5)} y={R - 6} textAnchor="middle" className="tick">false-positive rate</text>
            <text x={12} y={ry(0.5)} textAnchor="middle" className="tick" transform={`rotate(-90 12 ${ry(0.5)})`}>true-positive rate</text>
          </svg>
          <div className="stats" style={{ ['--cols' as string]: 2 }}>
            <Stat v={auc.toFixed(3)} l="AUC = Φ(d′/√2)" hl />
            <Stat v={d.toFixed(2)} l="separation d′ (SD units)" />
          </div>
          <div className="note tnum">At this threshold: sensitivity {(tpr * 100).toFixed(0)} %, specificity {((1 - fpr) * 100).toFixed(0)} %.</div>
        </div>
      </div> : <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 18, flex: 1, minHeight: 0 }}>
        <div className="paper-img" style={{ minHeight: 0 }}><img src={roc === 'ihbas' ? rocIhbas : rocMax} alt={`Published ROC curve for ${roc.toUpperCase()}`} style={{ maxHeight: 420 }} /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Stat v={roc === 'ihbas' ? '0.723' : '0.790'} l={`${roc === 'ihbas' ? 'IHBAS' : 'MAX'} AUC`} s={roc === 'ihbas' ? '95 % CI 0.655–0.783' : '95 % CI 0.722–0.845'} hl />
          <div className="note">Out-of-fold subject-level predictions, recording length excluded. Feature-level separation was actually larger at IHBAS (mean |d| 0.162 vs 0.143), so MAX’s higher AUC is not because its cases are easier at the feature level.</div>
        </div>
      </div>}
      {beat === 2 && <div className="note">Decision-curve analysis showed positive net benefit for threshold probabilities of roughly 0.15–0.75; calibration was reasonable with mild under-confidence mid-range. A decision-support signal — not a stand-alone diagnosis.</div>}
    </Fig>
  );
}

/* ============================================================== robustness */
// AUC vs sampling rate, read from the published sampling-rate figure (≈ ±0.005).
const RATES = [125, 100, 80, 60, 40, 20, 10, 5, 4, 3, 2, 1];
const SR: { k: string; v: number[]; col: string }[] = [
  { k: 'IHBAS', v: [0.736, 0.734, 0.734, 0.724, 0.721, 0.725, 0.656, 0.613, 0.594, 0.577, 0.592, 0.593], col: 'var(--s1)' },
  { k: 'MAX', v: [0.804, 0.804, 0.805, 0.806, 0.805, 0.808, 0.808, 0.773, 0.777, 0.786, 0.765, 0.679], col: 'var(--s2)' },
  { k: 'Pooled', v: [0.762, 0.761, 0.759, 0.757, 0.755, 0.76, 0.735, 0.713, 0.699, 0.698, 0.687, 0.621], col: 'var(--s3)' },
];
export function Robustness({ beat }: SceneProps) {
  const c = useColors();
  const [ri, setRi] = useState(0);
  useEffect(() => setRi(beat === 0 ? 0 : 5), [beat]);
  const rate = RATES[ri];
  const W = 600, H = 320, x = logScale(125, 1, 50, W - 20), y = linScale(0.55, 0.85, H - 36, 14);
  const sig = useMemo(() => spectralSynth(375, 125, f => 0.3 * pink(1.5, 1)(f) + 1.0 * peak(10, 0.8)(f) + 0.25 * peak(5.5, 1)(f) + 0.08 * peak(20, 3)(f), 21, 20), []);
  const bands: [string, number, number][] = [['δ', 1, 4], ['θ', 4, 8], ['α', 8, 13], ['β', 13, 30]];
  return (
    <Fig title="Subject-level AUC after resampling every epoch" tag="J. Neural Eng. 2026 · sampling-rate analysis" data
      controls={<Slider wide label="Sampling rate" value={ri} min={0} max={RATES.length - 1} onChange={setRi} format={() => rate + ' Hz'} />}
      foot="Curves read from the published figure (≈ ±0.005). This analysis used fixed fold assignments, so its 125 Hz baselines (0.736 / 0.804) differ slightly from Table 2. Features were recomputed at each rate with adjusted spectral parameters.">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 18, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Legend items={SR.map(s => [s.k, s.col, 'dot'] as [string, string, 'dot'])} />
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="AUC versus sampling rate">
            <YAxis y={y} lo={0.55} hi={0.85} x0={50} x1={W - 20} ticks={[0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]} fmt={v => v.toFixed(2)} title="ROC AUC" />
            {[125, 60, 20, 10, 5, 2, 1].map(v => <text key={v} className="tick" x={x(v)} y={H - 16} textAnchor="middle">{v}</text>)}
            <text className="axis-title" x={W - 20} y={H - 2} textAnchor="end">sampling rate (Hz, log)</text>
            <rect x={x(125)} y={14} width={x(20) - x(125)} height={H - 50} fill="var(--accent)" opacity={0.06} />
            <text x={x(50)} y={30} textAnchor="middle" className="tick">stable within ≈0.03</text>
            <line x1={x(rate)} x2={x(rate)} y1={14} y2={H - 36} stroke="var(--ink)" strokeWidth={1.5} />
            {SR.map(s => <g key={s.k}>
              <path d={s.v.map((v, i) => `${i ? 'L' : 'M'}${x(RATES[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke={s.col} strokeWidth={2} />
              <Dot cx={x(rate)} cy={y(s.v[ri])} r={6} fill={s.col} />
              <text x={x(rate) + (ri > 8 ? -10 : 10)} y={y(s.v[ri]) + 4} textAnchor={ri > 8 ? 'end' : 'start'} className="lbl" style={{ fontSize: 12.5 }}>{s.v[ri].toFixed(3)}</text>
            </g>)}
          </svg>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="hint">3 s of posterior EEG resampled to {rate} Hz (Nyquist {rate / 2} Hz)</div>
          <CanvasView deps={[c, rate]} label="Resampled trace" style={{ flex: '0 0 170px' }} draw={(ctx, w, h) => {
            const filt = fftFilter(sig, 125, butterLP(Math.max(0.3, rate / 2) * 0.9, 8));
            hline(ctx, 0, w, h / 2, c.grid);
            trace(ctx, sig, 0, 6, w, h - 12, -70, 70, alpha(c.ink3, 0.6), 1);
            const nS = Math.max(2, Math.round(3 * rate)), pts: number[] = [];
            for (let k = 0; k < nS; k++) { const t = (k / rate) * 125; const i = Math.min(374, Math.floor(t)); pts.push(filt[i]); }
            ctx.save(); ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.beginPath();
            pts.forEach((v, k) => { const px = (k / rate / 3) * w, py = h / 2 - (v / 70) * (h / 2 - 6); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.stroke();
            if (rate <= 40) pts.forEach((v, k) => { ctx.beginPath(); ctx.arc((k / rate / 3) * w, h / 2 - (v / 70) * (h / 2 - 6), 3, 0, Math.PI * 2); ctx.fillStyle = c.accent; ctx.fill(); });
            ctx.restore();
            label(ctx, 'original 125 Hz', 6, 14, c.ink3, { size: 11 }); vline(ctx, w - 1, 0, h, c.grid);
          }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {bands.map(([n, a, b]) => { const kept = rate / 2 >= b ? 'kept' : rate / 2 > a ? 'partly' : 'lost'; return <div key={n} className="card" style={{ padding: '8px 10px', opacity: kept === 'lost' ? 0.4 : 1, borderColor: kept === 'partly' ? 'var(--s2)' : undefined }}>
              <b style={{ fontFamily: 'var(--serif)', fontSize: 24 }}>{n}</b><div className="tick hint">{a}–{b} Hz · {kept}</div></div>; })}
          </div>
          <div className="note">At 20 Hz the Nyquist limit (10 Hz) already removes β and cuts into α — yet AUC holds. Whatever separates the groups at the subject level does not depend on fast activity.</div>
        </div>
      </div>
    </Fig>
  );
}
