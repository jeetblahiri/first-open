import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, Slider, Toggle, alpha, hline, label, trace, useColors, vline } from '../components/ui';
import { ARTIFACTS, FS, LOOP_N, artifactLoop, neuralLoop, readLoop, snrScale, type ArtifactKey } from '../lib/eeg';
import { amplitudeSpectrum, linScale, logScale, power } from '../lib/dsp';

/* =============================================================== artifacts */
const BANDS: [string, number, number][] = [['δ', 1, 4], ['θ', 4, 8], ['α', 8, 13], ['β', 13, 30], ['γ', 30, 100]];
export function Artifacts({ beat }: SceneProps) {
  const c = useColors();
  const [on, setOn] = useState<Record<ArtifactKey, boolean>>({ blink: false, muscle: false, cardiac: false, electrode: false, mains: false });
  const [snrMode, setSnrMode] = useState(false);
  const [snr, setSnr] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    // Beat 2 shows every artifact together; beat 3 narrows to the ocular case studied next.
    const all = beat === 2;
    setOn({ blink: beat >= 1, muscle: all, cardiac: all, electrode: all, mains: all });
    setSnrMode(beat === 3); if (beat === 3) setSnr(-3);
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
        <span className="hint tnum">SNR = 10·log₁₀(P<sub>brain</sub>/P<sub>artifact</sub>) = <b style={{ color: 'var(--ink)' }}>{Number.isFinite(globalSnr) ? globalSnr.toFixed(1) + ' dB' : '∞ (clean)'}</b>{snrMode && <span> · ICASSP benchmark: −7…+2 dB</span>}</span>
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
