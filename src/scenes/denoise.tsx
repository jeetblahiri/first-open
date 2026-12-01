import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Seg, Slider, Stat, Tip, Toggle, alpha, hline, label, trace, useColors, vline } from '../components/ui';
import { YAxis, XAxis, Dot } from '../components/chart';
import { ARTIFACTS, FS, LOOP_N, artifactLoop, neuralLoop, readLoop, snrScale, type ArtifactKey } from '../lib/eeg';
import { amplitudeSpectrum, bandGauss, fftFilter, linScale, logScale, power, fmtCompact } from '../lib/dsp';
import ex1 from '../assets/figures/mlsp-example-1.png';
import ex2 from '../assets/figures/mlsp-example-2.png';

/* =============================================================== artifacts */
const BANDS: [string, number, number][] = [['δ', 1, 4], ['θ', 4, 8], ['α', 8, 13], ['β', 13, 30], ['γ', 30, 100]];
export function Artifacts({ beat }: SceneProps) {
  const c = useColors();
  const [on, setOn] = useState<Record<ArtifactKey, boolean>>({ blink: false, muscle: false, cardiac: false, electrode: false, mains: false });
  const [snrMode, setSnrMode] = useState(false);
  const [snr, setSnr] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const all = beat >= 2;
    setOn({ blink: beat >= 1, muscle: all, cardiac: all, electrode: all, mains: all });
    setSnrMode(beat === 3); if (beat === 3) setSnr(0);
  }, [beat]);
  const neural = neuralLoop();
  const art = useMemo(() => {
    const a = new Float64Array(LOOP_N);
    for (const k of ARTIFACTS) if (on[k.key]) { const b = artifactLoop(k.key); for (let i = 0; i < LOOP_N; i++) a[i] += b[i]; }
    return a;
  }, [on]);
  const k = snrMode ? snrScale(neural, art, snr) : 1;
  const anyOn = Object.values(on).some(Boolean);
  const globalSnr = anyOn ? 10 * Math.log10(power(neural) / (power(art) * k * k)) : Infinity;
  const tRef = useRef(0), last = useRef(performance.now());
  const win = FS * 4, buf = useRef({ n: new Float64Array(win), a: new Float64Array(win), m: new Float64Array(win) });
  return (
    <Fig title="Build a contaminated recording" tag="Simulation · 256 Hz"
      controls={<>
        {ARTIFACTS.map(a => <Toggle key={a.key} on={on[a.key]} color={a.color} onChange={v => setOn(o => ({ ...o, [a.key]: v }))} title={a.band}>{a.label}</Toggle>)}
        <span className="grow" />
        <Toggle on={snrMode} onChange={setSnrMode}>Fix SNR</Toggle>
        <Slider label="SNR" value={snr} min={-7} max={7} step={0.5} onChange={v => { setSnr(v); setSnrMode(true); }} format={v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'} />
        <Toggle on={paused} onChange={setPaused}>Pause</Toggle>
      </>}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Legend items={[['Neural reference (known)', 'var(--sig)'], ['Recorded mixture', 'var(--ink)']]} />
        <span className="hint tnum">SNR = 10·log₁₀(P<sub>brain</sub>/P<sub>artifact</sub>) = <b style={{ color: 'var(--ink)' }}>{Number.isFinite(globalSnr) ? globalSnr.toFixed(1) + ' dB' : '∞ (clean)'}</b>{snrMode && <span> · MicroWaveNet trained on −3…+3 dB</span>}</span>
      </div>
      <CanvasView animate deps={[c, art, k, paused]} label="Time-domain mixture" style={{ flex: '1.25 1 0' }} draw={(ctx, w, h) => {
        const now = performance.now(); if (!paused) tRef.current += (now - last.current) / 1000; last.current = now;
        const start = tRef.current * FS, { n, a, m } = buf.current;
        readLoop(neural, start, win, n); readLoop(art, start, win, a);
        for (let i = 0; i < win; i++) m[i] = n[i] + k * a[i];
        const lo = -150, hi = 190, X0 = 46, ph = h - 22;
        const y = linScale(lo, hi, ph, 6);
        for (const v of [-100, 0, 100]) { hline(ctx, X0, w, y(v), v === 0 ? c.line2 : c.grid); label(ctx, String(v), X0 - 6, y(v) + 4, c.ink3, { mono: true, size: 10.5, align: 'right' }); }
        for (let s = 0; s <= 4; s++) { vline(ctx, X0 + (s / 4) * (w - X0), 6, ph, c.grid); label(ctx, s + ' s', X0 + (s / 4) * (w - X0), h - 6, c.ink3, { mono: true, size: 10.5, align: 'center' }); }
        label(ctx, 'µV', 8, 14, c.ink3, { mono: true, size: 10.5 });
        trace(ctx, m, X0, 6, w - X0, ph - 6, lo, hi, c.ink, 1.5);
        trace(ctx, n, X0, 6, w - X0, ph - 6, lo, hi, c.sig, 1.6, 6);
      }} />
      <CanvasView animate deps={[c, art, k, paused]} label="Amplitude spectrum" style={{ flex: '1 1 0' }} draw={(ctx, w, h) => {
        const { n, m } = buf.current, X0 = 46, ph = h - 22;
        const half = FS * 2, sm = amplitudeSpectrum(m.subarray(win - half), FS), sn = amplitudeSpectrum(n.subarray(win - half), FS);
        const x = linScale(0, 100, X0, w), y = logScale(0.03, 60, ph, 8);
        BANDS.forEach(([nm, a, b], i) => { ctx.fillStyle = alpha(i % 2 ? c.ink3 : c.ink2, 0.06); ctx.fillRect(x(a), 8, x(Math.min(b, 100)) - x(a), ph - 8); label(ctx, nm, (x(a) + x(Math.min(b, 100))) / 2, 22, c.ink3, { size: 13, align: 'center', weight: 600 }); });
        for (const v of [0.1, 1, 10]) { hline(ctx, X0, w, y(v), c.grid); label(ctx, String(v), X0 - 6, y(v) + 4, c.ink3, { mono: true, size: 10.5, align: 'right' }); }
        for (const f of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) label(ctx, String(f), x(f), h - 6, c.ink3, { mono: true, size: 10.5, align: 'center' });
        label(ctx, 'Hz', w - 2, h - 6, c.ink3, { mono: true, size: 10.5, align: 'right' }); label(ctx, 'µV', 8, 14, c.ink3, { mono: true, size: 10.5 });
        const lim = (s: { f: Float64Array; mag: Float64Array }) => { const out: number[] = []; for (let i = 0; i < s.f.length && s.f[i] <= 100; i++) out.push(Math.log10(Math.max(0.03, s.mag[i]))); return out; };
        const LM = lim(sm), LN = lim(sn), ylo = Math.log10(0.03), yhi = Math.log10(60);
        const wspan = x(sm.f[LM.length - 1]) - X0;
        trace(ctx, LM, X0, 8, wspan, ph - 8, ylo, yhi, c.ink, 1.4);
        trace(ctx, LN, X0, 8, wspan, ph - 8, ylo, yhi, c.sig, 1.4);
      }} />
    </Fig>
  );
}

/* ============================================================ MicroWaveNet */
type Node = { id: string; x: number; y: number; w: number; h: number; t: string; s?: string; tip: string; g: 'io' | 'wav' | 'enc' | 'dec' | 'lat' };
const NODES: Node[] = [
  { id: 'in', x: 10, y: 170, w: 96, h: 56, t: 'Input EEG', s: '1 × 512', g: 'io', tip: 'One channel, 2 s at 256 Hz, z-scored per segment' },
  { id: 'pre', x: 130, y: 170, w: 100, h: 56, t: 'Conv1D 1→3', s: '3 × 512', g: 'wav', tip: 'Learnable expansion into three frequency regimes (BN + LeakyReLU)' },
  { id: 'w1', x: 256, y: 92, w: 110, h: 44, t: 'Wavelet · low', s: '1→2→4', g: 'wav', tip: 'Depth-wise wavelet-inspired stream; centre frequency is learned' },
  { id: 'w2', x: 256, y: 176, w: 110, h: 44, t: 'Wavelet · mid', s: '1→2→4', g: 'wav', tip: 'Depth-wise wavelet-inspired stream' },
  { id: 'w3', x: 256, y: 260, w: 110, h: 44, t: 'Wavelet · high', s: '1→2→4', g: 'wav', tip: 'Depth-wise wavelet-inspired stream' },
  { id: 'cat', x: 388, y: 170, w: 108, h: 56, t: 'Wavelet tensor', s: '12 × 512', g: 'wav', tip: 'Concatenated streams; also matched to a complex-Morlet CWT target by Soft-DTW' },
  { id: 'ee', x: 520, y: 70, w: 148, h: 70, t: 'EEG encoder', s: '32×64 → 64×32 → 128×16', g: 'enc', tip: 'Grouped Conv1D, BN, LeakyReLU and CBAM channel + spatial attention per stage' },
  { id: 'ae', x: 520, y: 256, w: 148, h: 70, t: 'Artifact encoder', s: '32×64 → 64×32 → 128×16', g: 'enc', tip: 'Mirror path that encodes the artifact' },
  { id: 'ze', x: 690, y: 82, w: 74, h: 46, t: 'Z_eeg', s: '128 × 8', g: 'lat', tip: 'Latent for clean EEG after max-pooling' },
  { id: 'za', x: 690, y: 268, w: 74, h: 46, t: 'Z_art', s: '128 × 8', g: 'lat', tip: 'Latent for the artifact' },
  { id: 'de', x: 792, y: 70, w: 120, h: 70, t: 'EEG decoder', s: 'ConvT ↑ · CBAM', g: 'dec', tip: 'Transposed convolutions with U-Net-like skips; learnable temporal re-weighting x̂·W(x − x̂)' },
  { id: 'da', x: 792, y: 256, w: 120, h: 70, t: 'Artifact decoder', s: 'ConvT ↑ · CBAM', g: 'dec', tip: 'Reconstructs the artifact estimate' },
  { id: 'oe', x: 936, y: 82, w: 92, h: 46, t: 'Clean EEG', s: '1 × 512', g: 'io', tip: 'Estimated neural signal' },
  { id: 'oa', x: 936, y: 268, w: 92, h: 46, t: 'Artifact', s: '1 × 512', g: 'io', tip: 'Estimated artifact — exposes what was removed' },
];
const EDGES: [string, string, string?][] = [['in', 'pre'], ['pre', 'w1'], ['pre', 'w2'], ['pre', 'w3'], ['w1', 'cat'], ['w2', 'cat'], ['w3', 'cat'], ['cat', 'ee'], ['cat', 'ae'], ['ee', 'ze'], ['ae', 'za'], ['ze', 'de'], ['za', 'da'], ['de', 'oe'], ['da', 'oa'], ['ee', 'de', 'skip'], ['ae', 'da', 'skip']];
const HL: Record<number, Node['g'][]> = { 0: ['io'], 1: ['wav'], 2: ['enc', 'dec', 'lat'], 3: ['io', 'wav'] };

export function MicroWaveNet({ beat }: SceneProps) {
  const c = useColors();
  const [tab, setTab] = useState(0);
  const [hover, setHover] = useState<Node | null>(null);
  useEffect(() => setTab(beat), [beat]);
  const nd = (id: string) => NODES.find(n => n.id === id)!;
  const path = (a: Node, b: Node, skip?: boolean) => {
    if (skip) { const x0 = a.x + a.w / 2, x1 = b.x + b.w / 2, y = a.y + (a.y < 200 ? 0 : a.h); const dy = a.y < 200 ? -34 : 34; return `M${x0} ${y} C${x0} ${y + dy} ${x1} ${y + dy} ${x1} ${y}`; }
    const x0 = a.x + a.w, y0 = a.y + a.h / 2, x1 = b.x, y1 = b.y + b.h / 2, mx = (x0 + x1) / 2;
    return `M${x0} ${y0} C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
  };
  const hl = HL[tab] ?? [];
  const mix = useMemo(() => {
    const n = neuralLoop(), out = new Float64Array(LOOP_N), parts: ArtifactKey[] = ['blink', 'muscle', 'mains'];
    const a = new Float64Array(LOOP_N); for (const p of parts) { const b = artifactLoop(p); for (let i = 0; i < LOOP_N; i++) a[i] += b[i]; }
    const k = snrScale(n, a, 0); for (let i = 0; i < LOOP_N; i++) out[i] = n[i] + k * a[i];
    return out;
  }, []);
  const bands = [{ n: 'low', f: bandGauss(2.5, 2.2), col: 'var(--s2)' }, { n: 'mid', f: bandGauss(10, 4.5), col: 'var(--s1)' }, { n: 'high', f: bandGauss(48, 20), col: 'var(--s4)' }];
  const t0 = useRef(performance.now());
  return (
    <Fig title="MicroWaveNet, simplified" tag="IEEE MLSP 2025 · Fig. 2"
      controls={<Seg value={tab} onChange={setTab} options={[[0, 'Constraints'], [1, 'Three-band split'], [2, 'Dual encoder–decoder'], [3, 'Loss']]} />}>
      <div style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
        <svg className="chart" viewBox="0 0 1040 372" style={{ height: 316 }} role="img" aria-label="MicroWaveNet architecture">
          <defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--line-2)" /></marker></defs>
          {EDGES.map(([a, b, s]) => {
            const A = nd(a), B = nd(b), d = path(A, B, !!s), on = hl.includes(A.g) || hl.includes(B.g);
            return <g key={a + b}>
              <path d={d} fill="none" stroke={s ? 'var(--s3)' : on ? 'var(--accent)' : 'var(--line-2)'} strokeWidth={on ? 2 : 1.4} strokeDasharray={s ? '5 5' : undefined} markerEnd={s ? undefined : 'url(#arr)'} opacity={on || !hl.length ? 1 : 0.5} style={{ transition: 'all .4s' }} />
              {on && !s && <circle r={3.5} fill="var(--accent)"><animateMotion dur="1.6s" repeatCount="indefinite" path={d} /></circle>}
            </g>;
          })}
          <text x={730} y={22} className="tick" textAnchor="middle" style={{ fill: 'var(--s3)' }}>skip connections (encoder → decoder)</text>
          {NODES.map(n => {
            const on = hl.includes(n.g);
            return <g key={n.id} onMouseEnter={() => setHover(n)} style={{ cursor: 'help' }}>
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={8} fill={on ? 'color-mix(in oklab, var(--accent) 16%, var(--panel))' : 'var(--bg-2)'} stroke={on ? 'var(--accent)' : 'var(--line-2)'} strokeWidth={on ? 1.6 : 1} style={{ transition: 'all .4s' }} />
              <text x={n.x + n.w / 2} y={n.y + (n.s ? n.h / 2 - 3 : n.h / 2 + 5)} textAnchor="middle" className="lbl" style={{ fontSize: 13 }}>{n.t}</text>
              {n.s && <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 14} textAnchor="middle" className="tick" style={{ fontSize: n.s.length > 16 ? 10 : 11 }}>{n.s}</text>}
            </g>;
          })}
        </svg>
        {hover && <Tip x={((hover.x + hover.w / 2) / 1040) * 100 + '%' as unknown as number} y={(hover.y / 372) * 316}><b>{hover.t}</b><div className="k">{hover.tip}</div></Tip>}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {tab === 0 && <div className="stats fade-in" style={{ ['--cols' as string]: 5 }}>
          <Stat v="1" unit="ch" l="Single channel, 2 s × 256 Hz = 512 samples" />
          <Stat v="5" l="Artifact types, possibly simultaneous: EOG, EMG, ECG, electrode, line" />
          <Stat v="≈60k" l="Trainable parameters" hl />
          <Stat v="1.1M" l="Training pairs (of 1.2 M generated from EEGDenoiseNet)" />
          <Stat v="−3…+3" unit="dB" l="Mixing SNR, uniform" />
        </div>}
        {tab === 1 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 250px', gap: 14, flex: 1, minHeight: 0 }}>
          <CanvasView animate deps={[c]} label="Three-band decomposition of a contaminated segment" draw={(ctx, w, h) => {
            const t = (performance.now() - t0.current) / 1000, seg = readLoop(mix, t * FS * 0.25, 512);
            const rows: [string, Float64Array, string][] = [['input', seg, c.ink], ...bands.map((b, i) => [b.n, fftFilter(seg, FS, b.f), [c.s2, c.s1, c.s4][i]] as [string, Float64Array, string])];
            const rh = h / rows.length;
            rows.forEach(([nm, d, col], i) => { const lim = i === 0 ? 160 : 90; hline(ctx, 50, w, i * rh + rh / 2, c.grid); trace(ctx, d, 50, i * rh + 3, w - 50, rh - 6, -lim, lim, col, 1.4); label(ctx, nm, 4, i * rh + rh / 2 + 4, c.ink2, { mono: true, size: 11 }); });
          }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="hint">Band responses (Morlet-shaped, fixed here; learned in the network)</span>
            <svg className="chart" viewBox="0 0 250 150" style={{ height: 150 }}>
              {(() => { const x = logScale(0.5, 128, 10, 240), y = linScale(0, 1, 130, 10); return <>
                {[1, 4, 13, 30, 100].map(f => <g key={f}><line className="grid" x1={x(f)} x2={x(f)} y1={10} y2={130} /><text className="tick" x={x(f)} y={146} textAnchor="middle">{f}</text></g>)}
                {bands.map(b => { let d = ''; for (let i = 0; i <= 120; i++) { const f = 0.5 * Math.pow(256, i / 120); d += (i ? 'L' : 'M') + x(f).toFixed(1) + ' ' + y(b.f(f)).toFixed(1); } return <path key={b.n} d={d} fill="none" stroke={b.col} strokeWidth={2} />; })}
              </>; })()}
            </svg>
            <div className="note">Low ≈ blink & delta, mid ≈ theta–beta, high ≈ muscle & mains. Training also aligns the internal 12-channel tensor with complex-Morlet CWT coefficients (Soft-DTW).</div>
          </div>
        </div>}
        {tab === 2 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="card"><h4>Convolutional Block Attention (CBAM)</h4>
            <math display="block"><mrow><msub><mi>M</mi><mi>c</mi></msub><mo>(</mo><mi>X</mi><mo>)</mo><mo>=</mo><mi>σ</mi><mo>(</mo><mi>f</mi><mo>(</mo><mtext>AvgPool</mtext><mo>(</mo><mi>X</mi><mo>)</mo><mo>)</mo><mo>+</mo><mi>f</mi><mo>(</mo><mtext>MaxPool</mtext><mo>(</mo><mi>X</mi><mo>)</mo><mo>)</mo><mo>)</mo></mrow></math>
            <math display="block"><mrow><msub><mi>M</mi><mi>s</mi></msub><mo>(</mo><mi>X</mi><mo>)</mo><mo>=</mo><mi>σ</mi><mo>(</mo><msub><mi>f</mi><mi>s</mi></msub><mo>[</mo><mtext>Avg</mtext><mo>(</mo><mi>X</mi><mo>)</mo><mo>,</mo><mtext>Max</mtext><mo>(</mo><mi>X</mi><mo>)</mo><mo>]</mo><mo>)</mo></mrow></math>
            <p>Channel attention picks which bands matter; spatial (temporal) attention picks where in the 2 s window.</p></div>
          <div className="card"><h4>Two outputs, by design</h4><p>Separate decoders estimate the clean EEG <b>and</b> the artifact from latents Z<sub>eeg</sub>, Z<sub>art</sub> ∈ ℝ<sup>128×8</sup>. Exposing the removed component makes the model inspectable: you can see what it took out.</p><p style={{ marginTop: 8 }}>Size is kept small by depth-wise separable convolutions and no dense layers.</p></div>
        </div>}
        {tab === 3 && <div className="fade-in card" style={{ display: 'grid', gap: 6 }}>
          <math display="block"><mrow><msub><mi>L</mi><mtext>rec</mtext></msub><mo>(</mo><mi>x</mi><mo>,</mo><mover><mi>x</mi><mo>^</mo></mover><mo>)</mo><mo>=</mo><munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mn>3</mn></munderover><msup><mi>e</mi><mrow><mo>−</mo><mn>2</mn><mi>log</mi><msub><mi>σ</mi><mi>i</mi></msub></mrow></msup><msub><mi>L</mi><mi>i</mi></msub><mo>+</mo><mi>log</mi><msub><mi>σ</mi><mi>i</mi></msub></mrow></math>
          <math display="block"><mrow><msub><mi>L</mi><mtext>total</mtext></msub><mo>=</mo><msubsup><mi>L</mi><mtext>rec</mtext><mtext>eeg</mtext></msubsup><mo>+</mo><msubsup><mi>L</mi><mtext>rec</mtext><mtext>art</mtext></msubsup><mo>+</mo><mi>λ</mi><mspace width="2px" /><mtext>SoftDTW</mtext><mo>(</mo><msub><mi>W</mi><mtext>pred</mtext></msub><mo>,</mo><msub><mi>W</mi><mtext>target</mtext></msub><mo>)</mo></mrow></math>
          <p><b>L₁</b> Soft-DTW (elastic temporal alignment) · <b>L₂</b> MSE (amplitude) · <b>L₃</b> MAE (robust to outliers). The log-variance weights σ<sub>i</sub> are learned, so the balance adapts during training (Kendall &amp; Cipolla). W<sub>target</sub> are grouped complex-Morlet CWT magnitudes.</p>
        </div>}
      </div>
    </Fig>
  );
}

/* ======================================================= MicroWaveNet results */
const T2: { m: string; hold: number; bci: number; better: 'low' | 'high'; unit?: string }[] = [
  { m: 'MSE', hold: 0.1275, bci: 0.605, better: 'low' }, { m: 'RMSE', hold: 0.357, bci: 0.7778, better: 'low' },
  { m: 'RRMSE', hold: 0.3574, bci: 0.7786, better: 'low' }, { m: 'S-RRMSE', hold: 0.3123, bci: 0.853, better: 'low' },
  { m: 'SDR', hold: 11.0525, bci: 2.4582, better: 'high', unit: ' dB' }, { m: 'CC', hold: 0.932, bci: 0.6555, better: 'high' },
  { m: 'PSD KLD', hold: 0.1463, bci: 0.7402, better: 'low' }, { m: 'PSD WD', hold: 0.0727, bci: 0.1398, better: 'low' },
];
// Table 1, MLSP 2025. [name, params, T-RRMSE EOG, T-RRMSE EMG, CC EOG, CC EMG]
const T1: { p: 'A' | 'B'; name: string; params: number; tr: [number, number]; cc: [number, number]; ours?: boolean }[] = [
  { p: 'A', name: 'EEGDN (CNN)', params: 8.4e6, tr: [0.336, 0.632], cc: [0.923, 0.786] },
  { p: 'A', name: 'EEGDN (RNN)', params: 787e3, tr: [0.411, 0.561], cc: [0.9, 0.816] },
  { p: 'A', name: 'CT-DCENet', params: 38.1e6, tr: [0.246, 0.304], cc: [0.947, 0.933] },
  { p: 'A', name: 'DeepSeparator', params: 32e3, tr: [0.705, 0.712], cc: [0.769, 0.734] },
  { p: 'A', name: 'MicroWaveNet', params: 60e3, tr: [0.378, 0.467], cc: [0.91, 0.83], ours: true },
  { p: 'B', name: 'FLANet', params: 9.6e6, tr: [0.239, 0.284], cc: [0.954, 0.94] },
  { p: 'B', name: 'GCTNet', params: 30.9e6, tr: [0.262, 0.287], cc: [0.948, 0.939] },
  { p: 'B', name: 'AUNet', params: 4.7e6, tr: [0.231, 0.292], cc: [0.951, 0.929] },
  { p: 'B', name: 'MicroWaveNet', params: 60e3, tr: [0.344, 0.389], cc: [0.928, 0.886], ours: true },
];
export function MwnResults({ beat }: SceneProps) {
  const [ex, setEx] = useState(1);
  const [view, setView] = useState(0);
  const [art, setArt] = useState<0 | 1>(0);
  const [met, setMet] = useState<'cc' | 'tr'>('cc');
  useEffect(() => setView(Math.min(beat, 2)), [beat]);
  return (
    <Fig title={view === 0 ? 'Held-out inference (published)' : view === 1 ? 'Holdout vs external BCI-IV (Table 2)' : 'Accuracy vs size on EEGDenoiseNet (Table 1)'} tag="IEEE MLSP 2025" data
      controls={<>
        <Seg value={view} onChange={setView} options={[[0, 'Example'], [1, 'Generalisation'], [2, 'vs. larger models']]} />
        {view === 0 && <Seg value={ex} onChange={setEx} options={[[1, 'Holdout 1'], [2, 'Holdout 2']]} />}
        {view === 2 && <><Seg value={art} onChange={setArt} options={[[0, 'EOG'], [1, 'EMG']]} /><Seg value={met} onChange={setMet} options={[['cc', 'CC ↑'], ['tr', 'T-RRMSE ↓']]} /></>}
      </>}>
      {view === 0 && <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        <div className="paper-img" style={{ flex: 1, minHeight: 0 }}><img src={ex === 1 ? ex1 : ex2} alt={`MicroWaveNet holdout example ${ex}: clean, contaminated and reconstructed waveforms`} style={{ maxHeight: 330 }} /></div>
        <Legend items={[['Clean target', '#7a7a7a'], ['Contaminated input', '#59b85e'], ['Reconstruction', '#1f77b4']]} />
        <div className="note">Fig. 3 of the paper: standardised amplitude over 2 s. The reconstruction (blue) tracks the clean target (grey) through the muscle burst and the slow transient, where the contaminated input (green) departs from it.</div>
      </div>}
      {view === 1 && <Dumbbell />}
      {view === 2 && <SizeScatter art={art} met={met} />}
    </Fig>
  );
}
function Dumbbell() {
  const W = 940, rowH = 50, top = 34, left = 120;
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
      <Legend items={[['Holdout · 50,000 unseen synthetic mixtures', 'var(--s1)', 'dot'], ['BCI Competition IV 2a · real ocular contamination', 'var(--s2)', 'dot']]} />
      <svg className="chart" viewBox={`0 0 ${W} ${top + rowH * T2.length + 10}`} role="img" aria-label="Metric comparison between holdout and BCI-IV">
        {T2.map((r, i) => {
          const max = Math.max(r.hold, r.bci) * 1.18, x = linScale(0, max, left, W - 90), y = top + i * rowH;
          const worse = r.better === 'low' ? r.bci > r.hold : r.bci < r.hold;
          return <g key={r.m}>
            <text x={left - 14} y={y + 5} textAnchor="end" className="lbl" style={{ fontSize: 14 }}>{r.m}</text>
            <text x={left - 14} y={y + 20} textAnchor="end" className="tick">{r.better === 'low' ? 'lower is better' : 'higher is better'}</text>
            <line className="grid" x1={left} x2={W - 90} y1={y} y2={y} />
            <line x1={x(r.hold)} x2={x(r.bci)} y1={y} y2={y} stroke="var(--line-2)" strokeWidth={3} />
            <Dot cx={x(r.hold)} cy={y} r={7} fill="var(--s1)" />
            <Dot cx={x(r.bci)} cy={y} r={7} fill="var(--s2)" />
            <text x={x(r.hold)} y={y - 12} textAnchor="middle" className="tick">{r.m === 'SDR' ? r.hold.toFixed(2) + ' dB' : r.hold.toFixed(4)}</text>
            <text x={x(r.bci)} y={y - 12} textAnchor="middle" className="tick">{r.m === 'SDR' ? r.bci.toFixed(2) + ' dB' : r.bci.toFixed(4)}</text>
            <text x={W - 4} y={y + 5} textAnchor="end" className="tick" style={{ fill: worse ? 'var(--bad)' : 'var(--good)' }}>{worse ? 'worse' : 'better'} on BCI-IV</text>
          </g>;
        })}
      </svg>
      <div className="note">Each row has its own scale. The holdout shares the training distribution; BCI-IV is a different dataset with ocular contamination only. The drop (CC 0.932 → 0.656, SDR 11.1 → 2.5 dB) is the cost of dataset shift.</div>
    </div>
  );
}
function SizeScatter({ art, met }: { art: 0 | 1; met: 'cc' | 'tr' }) {
  const [hov, setHov] = useState<number | null>(null);
  const W = 470, H = 380, x = logScale(2e4, 1e8, 50, W - 14);
  // label placement per model: [dx, dy, anchor]
  const place = (name: string, p: 'A' | 'B'): [number, number, 'start' | 'end' | 'middle'] => {
    if (p === 'B') return name === 'GCTNet' ? [0, 22, 'middle'] : name === 'FLANet' ? [0, -13, 'middle'] : name === 'AUNet' ? [-6, 22, 'end'] : [12, 4, 'start'];
    return name === 'CT-DCENet' || name === 'EEGDN (CNN)' ? [-12, 4, 'end'] : [12, 4, 'start'];
  };
  const vals = T1.map(d => (met === 'cc' ? d.cc : d.tr)[art]);
  const lo = met === 'cc' ? 0.7 : 0.2, hi = met === 'cc' ? 0.97 : 0.75;
  const y = met === 'cc' ? linScale(lo, hi, H - 40, 20) : linScale(lo, hi, 20, H - 40);
  const panel = (p: 'A' | 'B') => (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Protocol ${p} scatter`}>
      <YAxis y={y} lo={lo} hi={hi} x0={50} x1={W - 14} count={5} fmt={v => v.toFixed(2)} title={met === 'cc' ? 'CC (higher is better)' : 'T-RRMSE (lower is better)'} />
      <XAxis x={x} ticks={[1e5, 1e6, 1e7, 1e8]} y0={H - 40} fmt={v => fmtCompact(v)} title="parameters (log)" x1={W - 14} />
      {T1.map((d, i) => d.p !== p ? null : (
        <g key={i} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}>
          <Dot cx={x(d.params)} cy={y(vals[i])} r={d.ours ? 9 : 7} fill={d.ours ? 'var(--accent)' : 'var(--s1)'} />
          {(() => { const [dx, dy, an] = place(d.name, p); return <text x={x(d.params) + dx} y={y(vals[i]) + dy} textAnchor={an} className={d.ours ? 'lbl' : 'lbl-2'} style={{ fontSize: 12.5 }}>{d.name}{hov === i ? ` · ${vals[i].toFixed(3)} · ${fmtCompact(d.params)}` : ''}</text>; })()}
        </g>
      ))}
    </svg>
  );
  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minHeight: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div><div className="hint">SNR protocol −7 to +2 dB</div>{panel('A')}</div>
        <div><div className="hint">SNR protocol −5 to +5 dB</div>{panel('B')}</div>
      </div>
      <div className="note">Compare only within a protocol: baseline values are as listed in Table 1, with MicroWaveNet trained on EEGDenoiseNet for this comparison. MicroWaveNet: ≈60k parameters vs 0.8–38 M for the stronger baselines; only the 32k DeepSeparator is smaller, and it is markedly less accurate.</div>
    </div>
  );
}
