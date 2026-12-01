import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { CanvasView, Fig, Legend, NavContext, Seg, Slider, Toggle, alpha, label, trace, useColors, hline, vline } from '../components/ui';
import { Brain, SITES } from '../components/Brain';
import { CHANNELS, DEFAULT_MONTAGE, montage } from '../lib/eeg';
import { TAU, clamp, linScale, logScale, rng } from '../lib/dsp';
import { Mark } from '../components/Mark';

/* =================================================================== cover */
export function Cover(_: SceneProps) {
  const c = useColors();
  const nav = useContext(NavContext);
  const fs = 125, n = fs * 32;
  const data = useMemo(() => montage({ ...DEFAULT_MONTAGE, slowing: 0.18, coupling: 0.3, fast: 0.12, seed: 3 }, n, fs), [n]);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '780px 1fr', gap: 40, height: '100%', alignItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}><Mark size={92} /><div className="kicker" style={{ margin: 0 }}>School of Computing and Electrical Engineering · IIT Mandi</div></div>
        <h1 style={{ fontSize: 132, lineHeight: 0.86 }}>First Open<br /><em>Seminar</em></h1>
        <p style={{ fontSize: 34, lineHeight: 1.22, letterSpacing: '-.02em', color: 'var(--ink)', maxWidth: 700, marginTop: 8 }}>
          Towards deployable EEG tools for diagnosing epilepsy from its mimickers
        </p>
        <div style={{ borderLeft: '2px solid var(--accent)', paddingLeft: 18, display: 'grid', gap: 4 }}>
          <span className="hint">Presented by</span>
          <strong style={{ fontSize: 24, fontWeight: 650 }}>Jeet Bandhu Lahiri <span style={{ color: 'var(--ink-3)', fontWeight: 500, fontSize: 18 }}>· D23146</span></strong>
          <span style={{ color: 'var(--ink-2)', fontSize: 17 }}>Ph.D. Scholar, School of Computing and Electrical Engineering, IIT Mandi</span>
          <span style={{ color: 'var(--ink-2)', fontSize: 20, marginTop: 6 }}>Supervisor: <strong style={{ color: 'var(--ink)', fontSize: 24, fontWeight: 700 }}>Dr. Siddharth Panwar</strong></span>
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
          <button type="button" className="nav-btn primary" style={{ height: 44, padding: '0 20px', fontSize: 16 }} onClick={() => nav.goTo('question')}>Begin the seminar →</button>
          <span className="hint">or press <kbd>→</kbd> · <kbd>N</kbd> opens presenter notes</span>
        </div>
      </div>
      <div style={{ position: 'relative', height: 700, borderRadius: 18, border: '1px solid var(--line)', background: 'color-mix(in oklab, var(--panel) 70%, transparent)', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 14, left: 18, right: 18, display: 'flex', justifyContent: 'space-between', zIndex: 2 }}>
          <span className="fig-tag">19-channel scalp EEG · simulated · 125 Hz</span>
          
        </div>
        <CanvasView animate deps={[c]} label="Animated 19-channel EEG" style={{ position: 'absolute', inset: 0 }} draw={(ctx, w, h, t) => {
          const top = 56, rows = CHANNELS.length, rh = (h - top - 26) / rows, win = fs * 7, off = Math.floor(t * fs * 0.8);
          for (let s = 0; s <= 7; s++) vline(ctx, 64 + (s / 7) * (w - 84), top - 6, h - 20, alpha(c.ink3, 0.18));
          CHANNELS.forEach((ch, i) => {
            const y = top + i * rh + rh / 2, seg = new Float64Array(win);
            for (let k = 0; k < win; k++) seg[k] = data[i][(off + k) % n];
            label(ctx, ch, 18, y + 4, c.ink3, { mono: true, size: 11 });
            const col = ch.startsWith('O') || ch.startsWith('P') ? c.sig : alpha(c.ink2, 0.85);
            trace(ctx, seg, 64, y - rh * 1.1, w - 84, rh * 2.2, -75, 75, col, 1.1);
          });
          const sx = 64 + ((t * 0.8 * fs) % win) / win * (w - 84);
          vline(ctx, sx, top - 6, h - 20, alpha(c.accent, 0.25), 1);
          label(ctx, '1 s', w - 20, h - 6, c.ink3, { mono: true, size: 10, align: 'right' });
        }} />
      </div>
    </div>
  );
}

/* ================================================================ question */
const STAGES = [
  { k: 'Source', t: 'Cortex', d: 'Synchronous pyramidal currents' },
  { k: 'Record', t: 'Scalp EEG', d: 'Volume-conducted, referenced voltages' },
  { k: 'Clean', t: 'Artifact removal', d: 'Separate brain from blink, muscle, mains' },
  { k: 'Validate', t: 'Evaluation', d: 'Who is held out, and from where?' },
  { k: 'Decide', t: 'One person', d: 'Epilepsy or a mimicker?' },
];
const PAPERS = [
  { stage: 2, id: 'microwavenet', venue: 'IEEE MLSP 2025', t: 'MicroWaveNet', fact: '≈60k parameters · five co-occurring artifact types', chip: '60k params' },
  { stage: 2, id: 'femto-sweep', venue: 'IEEE ICASSP 2026', t: 'Femtomodels', fact: '143 models · plateau near 2k parameters', chip: '2,561 params' },
  { stage: 3, id: 'transfer', venue: 'J. Neural Eng. 2025', t: 'Clinical readiness audit', fact: 'Bonn 94–100 % → 42–53 % on new people', chip: 'patient-wise splits' },
  { stage: 4, id: 'cohort', venue: 'J. Neural Eng. 2026', t: 'Two-centre biomarker', fact: '448 people · AUC 0.725 across hospitals', chip: 'cross-centre test' },
];
export function Question({ beat }: SceneProps) {
  const nav = useContext(NavContext);
  return (
    <Fig title="One recording, followed through the pipeline" tag="Seminar roadmap"
      foot={<div className="callout" style={{ opacity: beat >= 2 ? 1 : 0, transition: 'opacity .5s' }}><b>Deployable</b> here means two things: small enough to run where the EEG is recorded, and evaluated on people — and hospitals — the model has never seen.</div>}>
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, marginTop: 8 }}>
        <svg style={{ position: 'absolute', left: 0, right: 0, top: 46, width: '100%', height: 12, overflow: 'visible' }} viewBox="0 0 1000 12" preserveAspectRatio="none" aria-hidden="true">
          <line x1="40" x2="960" y1="6" y2="6" stroke="var(--line-2)" strokeWidth="2" />
          <circle r="5" fill="var(--accent)"><animateMotion dur="4.5s" repeatCount="indefinite" path="M40 6 H960" /></circle>
        </svg>
        {STAGES.map((s, i) => (
          <div key={s.k} style={{ position: 'relative', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span className="hint" style={{ letterSpacing: '.1em', textTransform: 'uppercase' }}>{s.k}</span>
            <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--panel)', border: `2px solid ${beat >= 1 && PAPERS.some(p => p.stage === i) ? 'var(--accent)' : 'var(--line-2)'}`, transition: 'border-color .5s' }} />
            <b style={{ fontSize: 19, letterSpacing: '-.02em' }}>{s.t}</b>
            <span style={{ fontSize: 13.5, color: 'var(--ink-3)', lineHeight: 1.35, maxWidth: 170 }}>{s.d}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginTop: 18, flex: 1, minHeight: 0, alignContent: 'start' }}>
        {STAGES.map((_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {i < 2 && beat >= 1 && <div className="card fade-in" style={{ borderStyle: 'dashed', opacity: 0.8, padding: '10px 12px' }}><h4>Teaching models</h4><p>{i === 0 ? 'fsaverage cortex and a population of current dipoles' : 'Head layers, references and contacts'}</p></div>}
            {PAPERS.filter(p => p.stage === i).map((p, k) => (
              <button type="button" key={p.id} className="card" onClick={() => nav.goTo(p.id)}
                style={{ textAlign: 'left', opacity: beat >= 1 ? 1 : 0, transform: beat >= 1 ? 'none' : 'translateY(8px)', transition: `all .5s ${k * 0.12}s`, cursor: 'pointer', padding: '10px 12px', borderColor: beat >= 2 ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : undefined }}>
                <span className="pill">{p.venue}</span>
                <h4 style={{ marginTop: 6 }}>{p.t}</h4>
                <p>{p.fact}</p>
                {beat >= 2 && <span className="pill fade-in" style={{ marginTop: 8, color: 'var(--accent)', borderColor: 'var(--accent)' }}>✓ {p.chip}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      <JourneyStrip beat={beat} />
    </Fig>
  );
}

function JourneyStrip({ beat }: { beat: number }) {
  const c = useColors();
  const fs = 128, n = fs * 8;
  const sig = useMemo(() => { const m = montage({ ...DEFAULT_MONTAGE, seed: 5 }, n, fs); return m[CHANNELS.indexOf('O1')]; }, [n]);
  return (
    <CanvasView animate deps={[c, beat]} label="One recording flowing through the pipeline" style={{ flex: '0 0 104px' }} draw={(ctx, w, h, t) => {
      const cols = 5, cw = w / cols, mid = h / 2, off = Math.floor(t * fs * 0.6);
      for (let k = 1; k < cols; k++) vline(ctx, k * cw, 8, h - 8, alpha(c.ink3, 0.2));
      const blinkAt = (x: number) => { const u = (x - 1.45 * cw) / (0.11 * cw); return 140 * Math.exp(-(u * u)); };
      const pts = 600, d = new Float64Array(pts), clean = new Float64Array(pts);
      for (let i = 0; i < pts; i++) { const x = (i / (pts - 1)) * w; const v = sig[(off + Math.floor((i / pts) * n * 0.6)) % n]; clean[i] = v; d[i] = v + (x < 2.15 * cw ? blinkAt(x) * Math.min(1, Math.max(0, (2.15 * cw - x) / (0.3 * cw))) : 0); }
      ctx.save(); ctx.beginPath(); ctx.rect(cw, 0, w - cw, h); ctx.clip();
      trace(ctx, d, 0, 10, w, h - 20, -120, 160, beat >= 1 ? c.ink : alpha(c.ink, 0.8), 1.4);
      ctx.restore();
      // source column: synchronous dipoles
      for (let k = 0; k < 7; k++) { const x = cw * 0.2 + k * cw * 0.1, a = 0.5 + 0.5 * Math.sin(t * 6.28); ctx.strokeStyle = alpha(c.s2, 0.3 + 0.6 * a); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, mid + 26); ctx.lineTo(x, mid - 26); ctx.stroke(); }
      // validate column: epoch boxes
      for (let k = 0; k < 3; k++) { ctx.strokeStyle = alpha(c.accent, 0.7); ctx.lineWidth = 1.2; ctx.strokeRect(3 * cw + 8 + k * (cw - 16) / 3, 14, (cw - 16) / 3 - 4, h - 28); }
      // decide column: one probability
      ctx.fillStyle = alpha(c.panel2, 0.92); ctx.fillRect(4 * cw + 6, 10, cw - 12, h - 20);
      label(ctx, 'p(epilepsy | person)', 4 * cw + cw / 2, mid - 6, c.ink2, { align: 'center', size: 13 });
      label(ctx, '?', 4 * cw + cw / 2, mid + 22, c.accent, { align: 'center', size: 26, weight: 700 });
      label(ctx, 'dipoles', cw / 2, h - 4, c.ink3, { align: 'center', mono: true, size: 10.5 });
      label(ctx, 'raw + blink', 1.5 * cw, h - 4, c.ink3, { align: 'center', mono: true, size: 10.5 });
      label(ctx, 'cleaned', 2.5 * cw, h - 4, c.ink3, { align: 'center', mono: true, size: 10.5 });
      label(ctx, '10-s epochs', 3.5 * cw, h - 4, c.ink3, { align: 'center', mono: true, size: 10.5 });
    }} />
  );
}

/* ================================================================== cortex */
export function Cortex({ beat }: SceneProps) {
  const [site, setSite] = useState(0);
  const [sulc, setSulc] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [spin, setSpin] = useState(true);
  useEffect(() => { setSulc(beat === 1); setZoom(beat >= 2 ? 1 : 0); if (beat >= 1) setSite(0); }, [beat]);
  return (
    <Fig title="Left hemisphere · lateral view" tag="fsaverage5 pial surface" data
      foot={<>FreeSurfer fsaverage5 template ({(10242).toLocaleString()} vertices, 20,480 faces) with sulcal depth. Drag to rotate; click the label to move between landmarks.</>}
      controls={<>
        <Seg label="Landmark" value={site} onChange={setSite} options={SITES.map((s, i) => [i, s.name.split(' · ')[0]] as [number, string])} />
        <Toggle on={sulc} onChange={setSulc} color="var(--accent)">Gyri / sulci</Toggle>
        <Toggle on={zoom > 0.5} onChange={v => setZoom(v ? 1 : 0)} color="var(--s2)">Magnify</Toggle>
        <Toggle on={spin} onChange={setSpin}>Auto-rotate</Toggle>
      </>}>
      <div style={{ position: 'relative', flex: 1, display: 'flex' }}>
        <Brain site={site} zoom={zoom} sulc={sulc} autoRotate={spin} onSite={setSite} />
        <div className="overlay-chip" style={{ left: 6, top: 4, display: 'grid', gap: 4 }}>
          <span className="hint">ANTERIOR ← → POSTERIOR</span>
          {sulc && <span className="fade-in"><Legend items={[['Gyral crown (shallow)', 'var(--accent)', 'dot'], ['Sulcal wall / fundus (deep)', 'var(--s1)', 'dot']]} /></span>}
        </div>
        <div className="card" style={{ position: 'absolute', right: 6, bottom: 6, width: 300, opacity: 0.96 }}>
          <h4>{SITES[site].name}</h4><p>{SITES[site].note}</p>
        </div>
      </div>
    </Fig>
  );
}

/* ================================================================== dipole */
export function Dipole({ beat }: SceneProps) {
  const c = useColors();
  const [n, setN] = useState(24);
  const [sync, setSync] = useState(0.1);
  useEffect(() => { if (beat === 0) { setN(1); setSync(1); } if (beat === 1) { setN(24); setSync(0); } if (beat === 2) { setN(24); setSync(0.92); } }, [beat]);
  const phases = useMemo(() => { const r = rng(42); return Array.from({ length: 100 }, () => (r() * 2 - 1) * Math.PI); }, []);
  const th = phases.slice(0, n).map(p => (1 - sync) * p);
  const re = th.reduce((s, t) => s + Math.cos(t), 0), im = th.reduce((s, t) => s + Math.sin(t), 0);
  const amp = Math.hypot(re, im); // |Σ e^{iθ}| = population RMS / single-cell RMS
  const W = 330, H = 230, x = logScale(1, 100, 46, W - 12), y = logScale(1, 100, H - 30, 14);
  return (
    <Fig title="A population of aligned pyramidal cells" tag="Simulation" style={{ minHeight: 0 }}
      controls={<>
        <Slider label="Cells N" value={n} min={1} max={100} onChange={setN} />
        <Slider label="Synchrony" value={Math.round(sync * 100)} min={0} max={100} onChange={v => setSync(v / 100)} format={v => v + ' %'} />
        <span className="spacer grow" />
        <span className="hint">time slowed ×10 (10 Hz shown at 1 Hz)</span>
      </>}>
      <CanvasView animate deps={[c, n, sync]} label="Pyramidal cells with synaptic currents" style={{ flex: '1.15 1 0' }} draw={(ctx, w, h, t) => {
        const ph = TAU * 1 * t, cols = n, gap = Math.min(46, (w - 80) / Math.max(1, cols)), x0 = w / 2 - ((cols - 1) * gap) / 2;
        const base = h - 26, top = 34, sz = clamp(gap / 30, 0.45, 1.25);
        hline(ctx, 20, w - 20, base + 12, alpha(c.ink3, 0.35));
        label(ctx, 'cortical surface ↑', 22, top - 14, c.ink3, { mono: true, size: 11 });
        for (let i = 0; i < cols; i++) {
          const I = Math.sin(ph + th[i]), cx = x0 + i * gap;
          const col = I >= 0 ? c.s2 : c.s1, a = 0.25 + 0.75 * Math.abs(I);
          ctx.save(); ctx.lineCap = 'round';
          ctx.strokeStyle = alpha(col, a); ctx.lineWidth = 2.2 * sz;
          ctx.beginPath(); ctx.moveTo(cx, base - 10 * sz); ctx.lineTo(cx, top + 10); ctx.stroke();
          ctx.lineWidth = 1.2 * sz; ctx.strokeStyle = alpha(c.ink3, 0.6);
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx, top + 22); ctx.lineTo(cx + s * 9 * sz, top + 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, base - 4); ctx.lineTo(cx + s * 12 * sz, base + 8); ctx.stroke(); }
          ctx.fillStyle = c.ink2; ctx.beginPath(); ctx.moveTo(cx, base - 18 * sz); ctx.lineTo(cx - 7 * sz, base + 2); ctx.lineTo(cx + 7 * sz, base + 2); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // population dipole arrow (normalised by N)
        const Pnow = th.reduce((s, t2) => s + Math.sin(ph + t2), 0) / n, ax = w - 34, mid = (top + base) / 2, L = Pnow * (base - top) * 0.45;
        ctx.save(); ctx.strokeStyle = c.accent; ctx.fillStyle = c.accent; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ax, mid); ctx.lineTo(ax, mid - L); ctx.stroke();
        if (Math.abs(L) > 6) { const s = Math.sign(L); ctx.beginPath(); ctx.moveTo(ax, mid - L - s * 2); ctx.lineTo(ax - 7, mid - L + s * 10); ctx.lineTo(ax + 7, mid - L + s * 10); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        label(ctx, 'mean dipole', ax, top - 14, c.ink3, { mono: true, size: 10.5, align: 'center' });
      }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 16, flex: '1 1 0', minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Legend items={[['Single-cell currents (first 6)', 'var(--ink-3)'], ['Population sum ÷ N', 'var(--accent)']]} />
          <CanvasView animate deps={[c, n, sync]} label="Current traces" draw={(ctx, w, h, t) => {
            const m = 300, xs = 0, span = 3;
            hline(ctx, 0, w, h / 2, c.grid);
            for (let i = 0; i < Math.min(6, n); i++) { const d = new Float64Array(m); for (let k = 0; k < m; k++) d[k] = Math.sin(TAU * (t - span + (k / m) * span) + th[i]); trace(ctx, d, xs, 8, w, h - 16, -1.25, 1.25, alpha(c.ink3, 0.45), 1); }
            const s = new Float64Array(m); for (let k = 0; k < m; k++) { let v = 0; for (let i = 0; i < n; i++) v += Math.sin(TAU * (t - span + (k / m) * span) + th[i]); s[k] = v / n; }
            trace(ctx, s, xs, 8, w, h - 16, -1.25, 1.25, c.accent, 2.4, 8);
          }} />
        </div>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Population amplitude versus number of cells, log-log">
          {[1, 10, 100].map(v => <g key={v}><line className="grid" x1={x(1)} x2={x(100)} y1={y(v)} y2={y(v)} /><text className="tick" x={38} y={y(v) + 4} textAnchor="end">{v}</text><text className="tick" x={x(v)} y={H - 10} textAnchor="middle">{v}</text></g>)}
          <line x1={x(1)} y1={y(1)} x2={x(100)} y2={y(100)} stroke="var(--s2)" strokeWidth={2} />
          <line x1={x(1)} y1={y(1)} x2={x(100)} y2={y(10)} stroke="var(--s1)" strokeWidth={2} />
          <text x={x(1.6)} y={y(30)} className="lbl-2" style={{ fontSize: 12 }}><tspan fill="var(--s2)">━</tspan> ∝ N (synchronous)</text>
          <text x={x(1.6)} y={y(30) + 18} className="lbl-2" style={{ fontSize: 12 }}><tspan fill="var(--s1)">━</tspan> ∝ √N (random phase)</text>
          <circle cx={x(Math.max(1, n))} cy={y(Math.max(1, amp))} r={6} fill="var(--accent)" stroke="var(--panel)" strokeWidth={2} style={{ transition: 'all .3s' }} />
          <text className="axis-title" x={x(1)} y={10}>population amplitude (× one cell)</text>
          <text className="axis-title" x={x(100)} y={H - 10} textAnchor="end" dy={-14}>N cells</text>
        </svg>
      </div>
      <div className="note">This draw: |Σ e<sup>iθ</sup>| = <b className="tnum">{amp.toFixed(1)}</b> × one cell for N = {n} (√N = {Math.sqrt(n).toFixed(1)}, N = {n}). Phases are fixed random draws scaled by (1 − synchrony).</div>
    </Fig>
  );
}

/* ================================================================== volume */
// Qualitative 2-D head model: shells at the classical three-shell radii plus CSF.
const SHELLS = [
  { name: 'Scalp', r: 1.0, sigma: 0.33 },
  { name: 'Skull', r: 0.92, sigma: 0.0042 },
  { name: 'CSF', r: 0.87, sigma: 1.79 },
  { name: 'Brain', r: 0.85, sigma: 0.33 },
];
const ELEC = ['T7', 'C5', 'C3', 'C1', 'Cz', 'C2', 'C4', 'C6', 'T8'].map((name, i) => ({ name, th: Math.PI - (i * Math.PI) / 8 }));
const EARS = [{ name: 'A1', th: Math.PI + 0.42 }, { name: 'A2', th: -0.42 }];
type Ref = 'Cz' | 'ears' | 'avg';
function dipoleV(px: number, py: number, x0: number, y0: number, ang: number) {
  const dx = px - x0, dy = py - y0, r2 = dx * dx + dy * dy + 0.0016;
  return (Math.cos(ang) * dx + Math.sin(ang) * dy) / Math.pow(r2, 1.5);
}
const RING = 180;
const headGeom = (w: number, h: number) => { const R = Math.min(w * 0.4, h * 0.44); return { R, cx: Math.max(R + 40, w * 0.58), cy: h / 2 }; };
function scalpProfile(x0: number, y0: number, ang: number) {
  const inner = new Float64Array(RING), out = new Float64Array(RING), sig = 0.3, att = 0.32;
  for (let k = 0; k < RING; k++) { const a = (k / RING) * TAU; inner[k] = dipoleV(0.85 * Math.cos(a), 0.85 * Math.sin(a), x0, y0, ang); }
  for (let k = 0; k < RING; k++) {
    let s = 0, wsum = 0;
    for (let j = 0; j < RING; j++) { let d = Math.abs(j - k) * TAU / RING; d = Math.min(d, TAU - d); const wgt = Math.exp(-(d * d) / (2 * sig * sig)); s += wgt * inner[j]; wsum += wgt; }
    out[k] = att * s / wsum;
  }
  return { inner, out };
}
const at = (prof: Float64Array, th: number) => { const f = ((((th / TAU) % 1) + 1) % 1) * RING, k = Math.floor(f), u = f - k; return prof[k % RING] * (1 - u) + prof[(k + 1) % RING] * u; };

export function Volume({ beat }: SceneProps) {
  const c = useColors();
  const [pos, setPos] = useState<[number, number]>([-0.27, 0.64]);
  const [ang, setAng] = useState(Math.atan2(0.64, -0.27));
  const [ref, setRef] = useState<Ref>('Cz');
  const [ch, setCh] = useState(2);
  const [ieeg, setIeeg] = useState(false);
  const drag = useRef(false);
  useEffect(() => {
    if (beat <= 1) { setPos([-0.27, 0.64]); setAng(Math.atan2(0.64, -0.27)); }
    setIeeg(beat === 3); if (beat === 2) setRef('ears'); if (beat < 2) setRef('Cz');
  }, [beat]);
  const prof = useMemo(() => scalpProfile(pos[0], pos[1], ang), [pos, ang]);
  const vE = ELEC.map(e => at(prof.out, e.th));
  const refV = ref === 'Cz' ? vE[4] : ref === 'ears' ? (at(prof.out, EARS[0].th) + at(prof.out, EARS[1].th)) / 2 : vE.reduce((a, b) => a + b, 0) / vE.length;
  const rel = vE.map(v => v - refV);
  const thDip = Math.atan2(pos[1], pos[0]);
  const ctxV = dipoleV(0.83 * Math.cos(thDip), 0.83 * Math.sin(thDip), pos[0], pos[1], ang);
  const vmax = Math.max(1e-6, ...rel.map(Math.abs));
  const field = useMemo(() => {
    // potential image inside the brain + blurred scalp band
    const N = 150, img = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * 2 - 1, y = 1 - (j / (N - 1)) * 2, r = Math.hypot(x, y);
      img[j * N + i] = r < 0.85 ? dipoleV(x, y, pos[0], pos[1], ang) : r >= 0.92 && r <= 1 ? at(prof.out, Math.atan2(y, x)) / 0.32 : NaN;
    }
    return { N, img };
  }, [pos, ang, prof]);
  const hexToRgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const onPointer = (e: PointerEvent, x: number, y: number, w: number, h: number) => {
    const { R, cx, cy } = headGeom(w, h), hx = (x - cx) / R, hy = (cy - y) / R;
    if (e.type === 'pointerdown') { if (Math.hypot(hx - pos[0], hy - pos[1]) < 0.16) { drag.current = true; (e.target as Element).setPointerCapture(e.pointerId); } else if (Math.hypot(hx, hy) < 0.85) { setAng(Math.atan2(hy - pos[1], hx - pos[0])); } }
    else if (e.type === 'pointermove' && drag.current) { const r = Math.hypot(hx, hy), k = r > 0.7 ? 0.7 / r : 1; setPos([hx * k, hy * k]); }
    else if (e.type === 'pointerup' || e.type === 'pointerleave') drag.current = false;
  };
  const W = 360, H = 250, bx = linScale(0, ELEC.length, 30, W - 6), by = linScale(-1.1, 1.1, H - 34, 20);
  return (
    <Fig title="A dipole in a layered head (coronal slice)" tag="Qualitative model"
      controls={<>
        <Seg label="Reference" value={ref} onChange={setRef} options={[['Cz', 'Cz'], ['ears', 'Linked ears'], ['avg', 'Average']]} />
        <Slider label="Orientation" value={Math.round(((ang * 180) / Math.PI + 360) % 360)} min={0} max={359} onChange={v => setAng((v * Math.PI) / 180)} format={v => v + '°'} />
        <Toggle on={ieeg} onChange={setIeeg} color="var(--s3)">Intracranial contact</Toggle>
      </>}
      foot="Homogeneous-medium current dipole with angular smoothing to mimic skull blurring (not a boundary-element solution). Drag the source; click inside the brain to point it.">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 18, flex: 1, minHeight: 0 }}>
        <CanvasView deps={[c, field, ieeg, ref, ch, beat]} onPointer={onPointer} label="Head cross-section with potential field" draw={(ctx, w, h) => {
          const { R, cx, cy } = headGeom(w, h), { N, img } = field;
          const neg = hexToRgb(c.s1), pos2 = hexToRgb(c.s2), mid = hexToRgb(c.panel2);
          const off = document.createElement('canvas'); off.width = N; off.height = N; const o = off.getContext('2d')!; const id = o.createImageData(N, N);
          for (let k = 0; k < N * N; k++) {
            const v = img[k]; if (Number.isNaN(v)) { id.data[k * 4 + 3] = 0; continue; }
            const u = Math.tanh(v / 14), col = u >= 0 ? pos2 : neg, a = Math.abs(u);
            for (let q = 0; q < 3; q++) id.data[k * 4 + q] = mid[q] + (col[q] - mid[q]) * a;
            id.data[k * 4 + 3] = 255;
          }
          o.putImageData(id, 0, 0);
          // layers
          SHELLS.forEach((s, i) => { ctx.beginPath(); ctx.arc(cx, cy, s.r * R, 0, TAU); ctx.fillStyle = [alpha(c.ink3, 0.18), alpha(c.ink2, 0.28), alpha(c.s1, 0.3), c.panel][i]; ctx.fill(); });
          ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 0.85 * R, 0, TAU); ctx.arc(cx, cy, 0.92 * R, 0, TAU, true); ctx.clip('evenodd');
          ctx.restore();
          ctx.save(); ctx.imageSmoothingEnabled = true;
          ctx.beginPath(); ctx.arc(cx, cy, 0.85 * R, 0, TAU); ctx.arc(cx, cy, R, 0, TAU); ctx.moveTo(cx + 0.92 * R, cy); ctx.arc(cx, cy, 0.92 * R, 0, TAU, true); ctx.clip('evenodd');
          ctx.drawImage(off, cx - R, cy - R, 2 * R, 2 * R); ctx.restore();
          SHELLS.forEach(s => { ctx.beginPath(); ctx.arc(cx, cy, s.r * R, 0, TAU); ctx.strokeStyle = alpha(c.ink3, 0.5); ctx.lineWidth = 1; ctx.stroke(); });
          // layer key (top-left), emphasised on the first step
          SHELLS.forEach((s, i) => {
            const y0 = 18 + i * 20, on = beat === 0;
            ctx.fillStyle = [alpha(c.ink3, 0.5), alpha(c.ink2, 0.6), alpha(c.s1, 0.7), c.panel2][i]; ctx.fillRect(6, y0 - 10, 12, 12);
            ctx.strokeStyle = alpha(c.ink3, 0.6); ctx.strokeRect(6.5, y0 - 9.5, 11, 11);
            label(ctx, `${s.name}`, 26, y0, on ? c.ink : c.ink2, { size: 12.5, weight: on ? 650 : 500 });
            label(ctx, `σ ≈ ${s.sigma} S/m`, 78, y0, on ? c.ink : c.ink3, { size: 12, mono: true });
          });
          if (beat === 0) label(ctx, 'scalp : skull ≈ 80 : 1', 6, 18 + 4 * 20 + 4, c.accent, { size: 12.5, weight: 650 });
          // electrodes
          const elec = (th: number, name: string, on: boolean, isRef: boolean) => {
            const ex = cx + R * 1.0 * Math.cos(th), ey = cy - R * Math.sin(th);
            ctx.beginPath(); ctx.arc(ex, ey, on ? 8 : 6, 0, TAU); ctx.fillStyle = on ? c.accent : isRef ? c.ink2 : c.panel2; ctx.fill(); ctx.strokeStyle = c.ink2; ctx.lineWidth = 1.5; ctx.stroke();
            label(ctx, name, cx + R * 1.12 * Math.cos(th), cy - R * 1.12 * Math.sin(th) + 4, on ? c.ink : c.ink3, { mono: true, size: 11, align: 'center' });
          };
          ELEC.forEach((e, i) => elec(e.th, e.name, i === ch, ref === 'Cz' && i === 4));
          EARS.forEach(e => elec(e.th, e.name, false, ref === 'ears'));
          // dipole
          const dx = cx + pos[0] * R, dy = cy - pos[1] * R, L = 34;
          ctx.save(); ctx.strokeStyle = c.ink; ctx.fillStyle = c.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(dx - Math.cos(ang) * L * 0.4, dy + Math.sin(ang) * L * 0.4); ctx.lineTo(dx + Math.cos(ang) * L, dy - Math.sin(ang) * L); ctx.stroke();
          const tx = dx + Math.cos(ang) * L, ty = dy - Math.sin(ang) * L;
          ctx.beginPath(); ctx.moveTo(tx + Math.cos(ang) * 4, ty - Math.sin(ang) * 4); ctx.lineTo(tx - Math.cos(ang - 0.5) * 12, ty + Math.sin(ang - 0.5) * 12); ctx.lineTo(tx - Math.cos(ang + 0.5) * 12, ty + Math.sin(ang + 0.5) * 12); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(dx, dy, 7, 0, TAU); ctx.fillStyle = c.accent; ctx.fill(); ctx.restore();
          if (ieeg) {
            const ix = cx + 0.83 * R * Math.cos(thDip), iy = cy - 0.83 * R * Math.sin(thDip);
            ctx.beginPath(); ctx.arc(ix, iy, 7, 0, TAU); ctx.fillStyle = c.s3; ctx.fill(); ctx.strokeStyle = c.ink; ctx.stroke();
            const lx = cx + 0.45 * R * Math.cos(thDip), ly = cy - 0.45 * R * Math.sin(thDip) + 4;
            ctx.font = "600 12px 'DM Sans', sans-serif"; const tw = ctx.measureText('cortical contact').width;
            ctx.fillStyle = alpha(c.panel, 0.9); ctx.fillRect(lx - tw / 2 - 6, ly - 13, tw + 12, 19);
            label(ctx, 'cortical contact', lx, ly, c.s3, { size: 12, weight: 600, align: 'center' });
          }
          label(ctx, '+', 16, h - 30, c.s2, { size: 16, weight: 700 }); label(ctx, '−', 16, h - 12, c.s1, { size: 16, weight: 700 });
          label(ctx, 'potential (sharp inside the brain, blurred at the scalp)', 32, h - 18, c.ink3, { size: 11.5 });
        }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div className="hint">Scalp potential relative to {ref === 'Cz' ? 'Cz' : ref === 'ears' ? 'linked ears' : 'the average'} · click a bar to record it</div>
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: 230 }} role="img" aria-label="Electrode potentials">
            <line className="axis" x1={30} x2={W - 6} y1={by(0)} y2={by(0)} />
            {rel.map((v, i) => {
              const u = v / vmax, x = bx(i) + 4, wB = (W - 36) / ELEC.length - 8, y0 = by(0), y1 = by(u);
              return <g key={i} onClick={() => setCh(i)} style={{ cursor: 'pointer' }}>
                <rect x={x - 3} y={20} width={wB + 6} height={H - 40} fill="transparent" />
                <rect x={x} y={Math.min(y0, y1)} width={wB} height={Math.abs(y1 - y0)} rx={3} fill={u >= 0 ? 'var(--s2)' : 'var(--s1)'} opacity={i === ch ? 1 : 0.55} style={{ transition: 'all .25s' }} />
                <text className="tick" x={x + wB / 2} y={H - 12} textAnchor="middle" style={{ fill: i === ch ? 'var(--ink)' : undefined }}>{ELEC[i].name}</text>
              </g>;
            })}
          </svg>
          <div className="hint">Channel {ELEC[ch].name} − {ref === 'Cz' ? 'Cz' : ref === 'ears' ? '(A1+A2)/2' : 'avg'}{ieeg ? ' (green) vs cortical contact (violet), same scale' : ''}</div>
          <CanvasView animate deps={[c, rel[ch], ieeg, ctxV]} label="Recorded channel trace" style={{ minHeight: 170 }} draw={(ctx, w, h, t) => {
            const m = 400, s = new Float64Array(m), q = new Float64Array(m);
            const src = (tt: number, fastGain: number) => Math.sin(TAU * 1.1 * tt) + 0.45 * Math.sin(TAU * 2.7 * tt + 1) + fastGain * 0.35 * Math.sin(TAU * 24 * tt);
            for (let k = 0; k < m; k++) { const tt = t - 4 + (k / m) * 4; s[k] = (rel[ch] / vmax) * src(tt, 0.25); q[k] = (ctxV / vmax) * src(tt, 1); }
            hline(ctx, 0, w, h / 2, c.grid);
            // with the contact shown, both traces share one vertical scale (fitted to the contact)
            const lim = ieeg ? Math.max(1.4, Math.abs(ctxV / vmax) * 1.5) : 1.4;
            if (ieeg) trace(ctx, q, 0, 18, w, h - 24, -lim, lim, c.s3, 1.4);
            trace(ctx, s, 0, 18, w, h - 24, -lim, lim, c.accent, 2.2);
            if (!ieeg) label(ctx, 'scalp channel · last 4 s', 2, 11, c.ink3, { size: 11.5 });
          }} />
        </div>
      </div>
    </Fig>
  );
}
