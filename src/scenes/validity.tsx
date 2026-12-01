import { useEffect, useRef, useState } from 'react';
import type { SceneProps } from '../deck/types';
import { Fig, Legend, Seg, Stat, Tip, localPoint, svgPoint } from '../components/ui';
import { Dot, HBar } from '../components/chart';
import { linScale } from '../lib/dsp';

/* ================================================================== mimics */
const EVENTS = [21, 64, 118, 151]; // illustrative event days within a 180-day history
const DIFF = [
  { t: 'Epilepsy', d: 'An enduring tendency to unprovoked seizures. Antiseizure medication, driving and pregnancy advice follow.' },
  { t: 'Functional / dissociative seizures (PNES)', d: 'Involuntary events without epileptic discharges — the largest mimicker group in most epilepsy centres. Psychological therapy, not antiseizure drugs.' },
  { t: 'Syncope', d: 'Transient global hypoperfusion; brief jerks are common. Cardiac or autonomic work-up.' },
  { t: 'Other paroxysmal disorders', d: 'TIA, hypoglycaemia, sleep disorders, movement disorders, mixed or uncertain presentations.' },
];
export function Mimics({ beat }: SceneProps) {
  const [day, setDay] = useState(96);
  const [open, setOpen] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  useEffect(() => { setDay(96); setOpen(null); }, [beat]);
  const W = 960, H = 150, x = linScale(0, 180, 30, W - 30);
  const eegMin = 30, coverage = (eegMin / (180 * 24 * 60)) * 100;
  const move = (e: React.PointerEvent) => { if (!drag.current || !svg.current) return; const p = svgPoint(svg.current, e); setDay(Math.max(0, Math.min(180, x.invert(p.x)))); };
  const nearEvent = EVENTS.some(ev => Math.abs(ev - day) < 0.5);
  return (
    <Fig title="An illustrative referral: six months, four events, one routine EEG" tag="Schematic case">
      <svg ref={svg} className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: H, touchAction: 'none' }} role="img" aria-label="Timeline with events and a movable EEG window"
        onPointerDown={e => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={() => { drag.current = false; }}>
        <line className="axis" x1={30} x2={W - 30} y1={86} y2={86} />
        {[0, 30, 60, 90, 120, 150, 180].map(d => <text key={d} className="tick" x={x(d)} y={110} textAnchor="middle">{d === 0 ? 'day 0' : d}</text>)}
        {EVENTS.map((d, i) => <g key={i}><line x1={x(d)} x2={x(d)} y1={50} y2={86} stroke="var(--s4)" strokeWidth={3} strokeLinecap="round" /><text x={x(d)} y={42} textAnchor="middle" className="tick" style={{ fill: 'var(--s4)' }}>event</text></g>)}
        <g style={{ cursor: 'ew-resize' }}>
          <rect x={x(day) - 9} y={60} width={18} height={52} rx={4} fill="var(--accent)" opacity={0.25} />
          <line x1={x(day)} x2={x(day)} y1={60} y2={112} stroke="var(--accent)" strokeWidth={2.5} />
          <text x={x(day)} y={132} textAnchor="middle" className="lbl" style={{ fontSize: 13 }}>routine EEG · 30 min (drag)</text>
        </g>
        <text x={W - 30} y={20} textAnchor="end" className="tick">width of the EEG marker exaggerated ~1,000×</text>
      </svg>
      <div className="note" style={{ marginTop: -4 }}>A 30-minute recording covers <b className="tnum">{coverage.toFixed(3)} %</b> of this history{nearEvent ? '' : ' — and captures no event'}. Diagnosis rests on the history, examination, witness video and, when available, video-EEG.</div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12, marginTop: 6 }}>
        {beat >= 1 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {DIFF.map((d, i) => <button type="button" key={d.t} className="card" style={{ textAlign: 'left', cursor: 'pointer', borderColor: open === i ? 'var(--accent)' : undefined }} onClick={() => setOpen(open === i ? null : i)}>
            <h4>{d.t}</h4><p>{d.d}</p>
          </button>)}
        </div>}
        {beat >= 2 && <div className="stats fade-in" style={{ ['--cols' as string]: beat >= 3 ? 3 : 2 }}>
          <Stat v="5–30" unit="%" l="Reported misdiagnosis of epilepsy, even in tertiary centres" s="Benbadis 2007; LaFrance et al. 2013" />
          <Stat v="20–40" unit="%" l="Of epilepsy-monitoring-unit admissions reclassified as non-epileptic" s="as cited in JNE 2026" />
          {beat >= 3 && <Stat hl v="up to 50" unit="%" l="Of initial routine EEGs in people with epilepsy show no interictal epileptiform discharges; 10–20 % stay negative after repeat studies" s="Britton et al. 2016; Tatum et al. 2006" />}
        </div>}
      </div>
    </Fig>
  );
}

/* ==================================================================== bonn */
const SETS = [
  { k: 'A', who: 'Healthy', site: 'scalp', state: 'eyes open' },
  { k: 'B', who: 'Healthy', site: 'scalp', state: 'eyes closed' },
  { k: 'C', who: 'Epilepsy', site: 'intracranial', state: 'interictal · hippocampal formation, opposite hemisphere' },
  { k: 'D', who: 'Epilepsy', site: 'intracranial', state: 'interictal · within the epileptogenic zone' },
  { k: 'E', who: 'Epilepsy', site: 'intracranial', state: 'ictal (seizure)' },
];
export function Bonn({ beat }: SceneProps) {
  const [hov, setHov] = useState<{ s: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const W = 960, H = 300, cell = 13, gap = 3, colW = 10 * (cell + gap), x0 = 40, spacing = (W - 2 * x0 - 5 * colW) / 4;
  const color = (s: number) => beat === 0 ? 'var(--neutral)' : SETS[s].site === 'scalp' ? 'var(--s1)' : 'var(--s2)';
  const op = (s: number) => (beat >= 2 && s === 4 ? 0.18 : 1);
  return (
    <Fig title="Inside the Bonn benchmark (Andrzejak et al., 2001)" tag="Dataset design"
      foot="Single-channel segments of 23.6 s (4,097 samples at 173.61 Hz). Healthy sets were recorded with surface electrodes; epilepsy sets intracranially, in five people whose seizures were controlled after resection."
      controls={<Legend items={beat === 0 ? [['one 23.6-s segment', 'var(--neutral)', 'dot']] : [['scalp (surface) EEG', 'var(--s1)', 'dot'], ['intracranial EEG', 'var(--s2)', 'dot']]} />}>
      <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => setHov(null)}>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="500 Bonn segments in five sets">
          {SETS.map((s, si) => {
            const gx = x0 + si * (colW + spacing);
            return <g key={s.k} opacity={op(si)} style={{ transition: 'opacity .5s' }} onMouseMove={e => setHov({ s: si, ...localPoint(box.current!, e) })}>
              <text x={gx + colW / 2} y={24} textAnchor="middle" className="lbl" style={{ fontSize: 22, fontFamily: 'var(--serif)' }}>Set {s.k}</text>
              {Array.from({ length: 100 }, (_, i) => <rect key={i} x={gx + (i % 10) * (cell + gap)} y={40 + Math.floor(i / 10) * (cell + gap)} width={cell} height={cell} rx={2.5} fill={color(si)} style={{ transition: `fill .5s ${(i % 10) * 0.02}s` }} />)}
              <text x={gx + colW / 2} y={218} textAnchor="middle" className="lbl-2" style={{ fontSize: 13 }}>{s.who}</text>
              <text x={gx + colW / 2} y={236} textAnchor="middle" className="tick">{beat >= 1 ? s.site : '100 segments'}</text>
            </g>;
          })}
          {beat >= 2 && <g className="fade-in">
            <path d={`M${x0} 252 V262 H${x0 + 2 * colW + spacing} V252`} fill="none" stroke="var(--s1)" strokeWidth={2} />
            <text x={x0 + colW + spacing / 2} y={284} textAnchor="middle" className="lbl" style={{ fontSize: 14 }}>“healthy” = AB = all scalp</text>
            <path d={`M${x0 + 2 * (colW + spacing)} 252 V262 H${x0 + 4 * colW + 3 * spacing} V252`} fill="none" stroke="var(--s2)" strokeWidth={2} />
            <text x={x0 + 2 * (colW + spacing) + colW + spacing / 2} y={284} textAnchor="middle" className="lbl" style={{ fontSize: 14 }}>“interictal” = CD = all intracranial</text>
          </g>}
        </svg>
        {hov && <Tip x={hov.x} y={hov.y}><b>Set {SETS[hov.s].k}</b> · {SETS[hov.s].who}<div className="k">{beat >= 1 ? SETS[hov.s].site + ' · ' : ''}{SETS[hov.s].state}</div></Tip>}
      </div>
      {beat >= 2 && <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 18, alignItems: 'center' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 14, color: 'var(--ink-2)' }}>
          <thead><tr><th /><th style={{ padding: 6, fontWeight: 500 }}>scalp</th><th style={{ padding: 6, fontWeight: 500 }}>intracranial</th></tr></thead>
          <tbody>
            <tr><td style={{ padding: 6 }}>healthy (AB)</td><td className="tnum" style={{ padding: 6, textAlign: 'center', color: 'var(--ink)', fontWeight: 650 }}>200</td><td className="tnum" style={{ padding: 6, textAlign: 'center' }}>0</td></tr>
            <tr><td style={{ padding: 6 }}>epilepsy (CD)</td><td className="tnum" style={{ padding: 6, textAlign: 'center' }}>0</td><td className="tnum" style={{ padding: 6, textAlign: 'center', color: 'var(--ink)', fontWeight: 650 }}>200</td></tr>
          </tbody>
        </table>
        <div className="callout">Label and recording site are <b>the same variable</b>. Skull and scalp attenuate and blur the field (chapter 1), so a classifier can separate AB from CD by acquisition alone — and there are only five people per class, with no subject identifiers to prevent leakage.</div>
      </div>}
    </Fig>
  );
}

/* ================================================================ transfer */
// Table 2, JNE 2025: Bonn (reproduced) vs curated external test set.
const AUDIT = [
  { m: 'LBP features', bonn: [100, 100, 100], ext: [52, 92, 12] },
  { m: 'Time–frequency ANN', bonn: [96, 96.5, 95.5], ext: [42, 80, 4] },
  { m: 'Deep CNN (11-layer)', bonn: [98, 97.5, 98.5], ext: [42.27, 0.97, 97.14] },
  { m: 'SeizureNet', bonn: [96.25, 93.33, 100], ext: [53.27, 29.21, 85.24] },
  { m: 'CNN–LSTM', bonn: [94.25, 91.5, 97], ext: [50, 4, 96] },
];
export function Transfer({ beat }: SceneProps) {
  const [sel, setSel] = useState(2);
  useEffect(() => { if (beat === 2) setSel(2); }, [beat]);
  const W = 560, H = 350, x = linScale(0, 100, 150, W - 20), row = 56, top = 40;
  const d = AUDIT[sel];
  return (
    <Fig title="Experiment 1 · train on Bonn, test on a new scalp cohort" tag="J. Neural Eng. 2025 · Table 2" data
      controls={<Seg value={sel} onChange={setSel} label="Model" options={AUDIT.map((a, i) => [i, a.m.split(' (')[0]] as [number, string])} />}
      foot="Accuracy over 400 EEG segments (200 interictal from five people with epilepsy, 200 from five healthy controls), preprocessed 0.5–40 Hz like Bonn. Models frozen after ten-fold CV on Bonn AB vs CD.">
      <div style={{ display: 'grid', gridTemplateColumns: beat >= 2 ? '1fr 360px' : '1fr', gap: 18, flex: 1 }}>
        <div>
          <Legend items={[['Bonn (reproduced)', 'var(--s1)', 'dot'], ...(beat >= 1 ? [['New scalp cohort', 'var(--s2)', 'dot'] as [string, string, 'dot']] : [])]} />
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Accuracy dumbbell chart">
            {[0, 25, 50, 75, 100].map(v => <g key={v}><line className="grid" x1={x(v)} x2={x(v)} y1={top - 18} y2={top + row * 5 - 20} /><text className="tick" x={x(v)} y={top + row * 5} textAnchor="middle">{v}%</text></g>)}
            <line x1={x(50)} x2={x(50)} y1={top - 18} y2={top + row * 5 - 20} stroke="var(--ink-3)" strokeWidth={1.5} />
            <text x={x(50)} y={top + row * 5 + 18} textAnchor="middle" className="tick" style={{ fill: 'var(--ink-2)' }}>chance</text>
            {AUDIT.map((a, i) => {
              const y = top + i * row;
              return <g key={a.m} onClick={() => setSel(i)} style={{ cursor: 'pointer' }} opacity={beat >= 2 && i !== sel ? 0.45 : 1}>
                <text x={140} y={y + 5} textAnchor="end" className={i === sel && beat >= 2 ? 'lbl' : 'lbl-2'} style={{ fontSize: 13.5 }}>{a.m}</text>
                {beat >= 1 && <line x1={x(a.ext[0])} x2={x(a.bonn[0])} y1={y} y2={y} stroke="var(--line-2)" strokeWidth={3} />}
                <Dot cx={x(a.bonn[0])} cy={y} r={7} fill="var(--s1)" />
                {beat >= 1 && <Dot cx={x(a.ext[0])} cy={y} r={7} fill="var(--s2)" />}
                <text x={x(a.bonn[0])} y={y - 13} textAnchor="middle" className="tick">{a.bonn[0].toFixed(1)}</text>
                {beat >= 1 && <text x={x(a.ext[0])} y={y + 22} textAnchor="middle" className="tick">{a.ext[0].toFixed(1)}</text>}
              </g>;
            })}
          </svg>
        </div>
        {beat >= 2 && <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="hint">{d.m} on the new cohort</div>
          <Waffle label="Epilepsy segments detected (sensitivity)" pct={d.ext[1]} color="var(--s2)" />
          <Waffle label="Healthy segments correctly rejected (specificity)" pct={d.ext[2]} color="var(--s1)" />
          <div className="note">Rates shown per 100 segments of each class. A model with near-zero sensitivity and high specificity — or the reverse — has collapsed to one class.</div>
        </div>}
      </div>
    </Fig>
  );
}
function Waffle({ label, pct, color }: { label: string; pct: number; color: string }) {
  const k = Math.round(pct);
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--ink-2)', marginBottom: 6 }}><span>{label}</span><b className="tnum" style={{ color: 'var(--ink)' }}>{pct}%</b></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(20, 1fr)', gap: 3 }}>
        {Array.from({ length: 100 }, (_, i) => <span key={i} style={{ aspectRatio: '1', borderRadius: 2, background: i < k ? color : 'var(--line)', transition: `background .4s ${i * 0.004}s` }} />)}
      </div>
    </div>
  );
}

/* ================================================================= leakage */
// Tables 3 & 4, JNE 2025: [acc, sens, spec] in %, AUC; each [value, lo, hi].
type CI = [number, number, number];
const LEAK: { m: string; with: CI[]; without: CI[] }[] = [
  { m: 'LBP features', with: [[59.2, 57, 61.4], [64.7, 61.4, 67.8], [53.6, 50.6, 56.7], [0.655, 0.63, 0.679]], without: [[52.4, 50.3, 54.7], [47.4, 44.2, 50.6], [57.5, 54.6, 60.5], [0.538, 0.513, 0.564]] },
  { m: 'Time–frequency ANN', with: [[74.4, 72.5, 76.3], [71.3, 68.4, 74.2], [77.4, 74.8, 79.9], [0.817, 0.798, 0.837]], without: [[53.5, 51.6, 55.8], [51.4, 48.5, 54.7], [55.7, 52.7, 58.6], [0.568, 0.545, 0.592]] },
  { m: 'Deep CNN', with: [[91.6, 90.35, 92.8], [91.74, 89.96, 93.52], [91.47, 89.6, 93.2], [0.964, 0.956, 0.972]], without: [[41.84, 39.7, 43.9], [36.69, 33.6, 39.7], [46.98, 44, 50.2], [0.402, 0.377, 0.428]] },
  { m: 'SeizureNet', with: [[96.49, 96.46, 96.51], [94.86, 94.82, 94.91], [98.11, 98.08, 98.14], [0.993, 0.9928, 0.993]], without: [[41.07, 41, 41.14], [24.43, 24.35, 24.52], [57.69, 57.6, 57.79], [0.364, 0.363, 0.364]] },
  { m: 'CNN–LSTM', with: [[91.85, 90.6, 93.05], [86.8, 84.65, 88.83], [96.9, 95.78, 97.94], [0.977, 0.9716, 0.9817]], without: [[46.9, 44.9, 49], [13.8, 11.82, 16.03], [80, 77.66, 82.37], [0.417, 0.393, 0.442]] },
];
const PEOPLE = Array.from({ length: 30 }, (_, i) => ({ id: i < 15 ? `E${i + 1}` : `H${i - 14}`, epi: i < 15, k: i % 15 }));
export function Leakage({ beat }: SceneProps) {
  const [mode, setMode] = useState<'seg' | 'subj'>('seg');
  const [sel, setSel] = useState(3);
  useEffect(() => { setMode(beat === 0 ? 'seg' : 'subj'); if (beat === 2) setSel(3); }, [beat]);
  const d = LEAK[sel];
  const W = 980, H = 175;
  // Segment-wise: 10+10 people contribute to train and to the holdout. Subject-wise: 10+10 train, 5+5 new people test.
  const inTrain = (p: typeof PEOPLE[number]) => p.k < 10;
  const inTest = (p: typeof PEOPLE[number]) => (mode === 'seg' ? p.k < 10 : p.k >= 10);
  const MET = ['Accuracy', 'Sensitivity', 'Specificity', 'AUC'];
  return (
    <Fig title="Experiment 2 · retrain and test on the scalp cohort" tag="J. Neural Eng. 2025 · Tables 3–4" data
      controls={<>
        <Seg value={mode} onChange={setMode} label="Split" options={[['seg', 'By segment (overlap)'], ['subj', 'By person (independent)']]} />
        <Seg value={sel} onChange={setSel} label="Model" options={LEAK.map((a, i) => [i, a.m.split(' ')[0] === 'Time–frequency' ? 'TF' : a.m.split(' (')[0]] as [number, string])} />
      </>}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label="Train and test assignment of 30 people">
        <text x={10} y={18} className="axis-title">TRAIN · 13,000 segments per class</text>
        <text x={W / 2 + 20} y={18} className="axis-title">TEST · 1,000 segments per class</text>
        <line x1={W / 2} x2={W / 2} y1={8} y2={H - 6} stroke="var(--line-2)" />
        {PEOPLE.map((p, i) => {
          const row = p.epi ? 0 : 1, tx = 10 + p.k * 30, ty = 40 + row * 64;
          const sx = W / 2 + 20 + (mode === 'seg' ? p.k : p.k - 10 + 2) * 30 + (mode === 'subj' ? 60 : 0);
          const col = p.epi ? 'var(--s2)' : 'var(--s1)';
          return <g key={p.id}>
            {inTrain(p) && <g><rect x={tx} y={ty} width={24} height={34} rx={5} fill={col} opacity={0.9} /><text x={tx + 12} y={ty + 22} textAnchor="middle" style={{ fontSize: 10.5, fill: 'var(--bg)', fontWeight: 700 }}>{p.id}</text></g>}
            {inTest(p) && <g style={{ transition: 'all .6s' }}><rect x={sx} y={ty} width={24} height={34} rx={5} fill={col} opacity={0.9} stroke={mode === 'seg' ? 'var(--bad)' : 'none'} strokeWidth={2} /><text x={sx + 12} y={ty + 22} textAnchor="middle" style={{ fontSize: 10.5, fill: 'var(--bg)', fontWeight: 700 }}>{p.id}</text></g>}
            {i === 0 && null}
          </g>;
        })}
        <text x={W / 2 + 20} y={H - 10} className="tick" style={{ fill: mode === 'seg' ? 'var(--bad)' : 'var(--good)' }}>{mode === 'seg' ? 'same 20 people on both sides → the model can memorise individuals' : '10 people never seen in training → a genuine test of new patients'}</text>
      </svg>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, flex: 1, minHeight: 0 }}>
        {MET.map((m, j) => {
          const isAuc = j === 3, lo = isAuc ? 0.3 : 0, hi = isAuc ? 1 : 100, sw = 210, x = linScale(lo, hi, 10, sw - 10);
          const rows: [string, CI, string][] = [['overlap', d.with[j], 'var(--s3)'], ['independent', d.without[j], 'var(--accent)']];
          return <div key={m} className="card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><b style={{ fontSize: 14 }}>{m}</b><span className="tick hint">95% CI</span></div>
            <svg className="chart" viewBox={`0 0 ${sw} 200`} style={{ flex: 1, minHeight: 0 }} preserveAspectRatio="xMidYMid meet">
              <line x1={x(isAuc ? 0.5 : 50)} x2={x(isAuc ? 0.5 : 50)} y1={24} y2={170} stroke="var(--ink-3)" strokeWidth={1} />
              <text x={x(isAuc ? 0.5 : 50)} y={190} textAnchor="middle" className="tick">chance</text>
              {rows.map(([nm, [v, a, b], col], k) => {
                const y = 56 + k * 74, show = k === 0 || mode === 'subj' || beat >= 1;
                return <g key={nm} opacity={show ? (k === 0 && mode === 'subj' ? 0.45 : 1) : 0.12} style={{ transition: 'opacity .5s' }}>
                  <HBar x0={x(lo)} x1={x(v)} y={y - 8} h={16} fill={col} />
                  <line x1={x(a)} x2={x(b)} y1={y} y2={y} stroke="var(--ink)" strokeWidth={1.5} />
                  <text x={x(lo)} y={y - 14} className="tick">{nm}</text>
                  <text x={sw - 4} y={y - 14} textAnchor="end" className="lbl" style={{ fontSize: 14 }}>{isAuc ? v.toFixed(3) : v.toFixed(1) + '%'}</text>
                </g>;
              })}
            </svg>
          </div>;
        })}
      </div>
      <div className="note">{d.m}: {d.with[0][0]}% → {d.without[0][0]}% accuracy; AUC {d.with[3][0]} → {d.without[3][0]}. Segment-level metrics with bootstrap 95% CIs (B = 1000).</div>
    </Fig>
  );
}
