import { useContext } from 'react';
import type { SceneProps } from '../deck/types';
import { NavContext } from '../components/ui';
import { Mark } from '../components/Mark';

/* ============================================================== discussion */
const CHECKS: { t: string; d: string; id: string; done: boolean }[] = [
  { t: 'Know what the electrode records', d: 'Volume conduction, reference and contact type shape the trace before any model sees it.', id: 'volume', done: true },
  { t: 'Clean without erasing the brain', d: 'Every filter trades residual artifact against neural distortion; report what was removed.', id: 'fidelity', done: true },
  { t: 'Size the model to the task', d: '≈60k parameters for five artifact types; ≈2.6k for ocular artifacts alone.', id: 'femto-sweep', done: true },
  { t: 'Keep each person on one side of the split', d: 'Segment-wise splits inflated accuracy to 96 %; person-wise splits gave 41–53 %.', id: 'leakage', done: true },
  { t: 'Match acquisition across classes', d: 'Bonn’s labels are its recording sites; a valid cohort must compare like with like.', id: 'bonn', done: true },
  { t: 'Test at a centre the model never saw — and hunt confounds', d: 'Recording length inverted transfer (0.360); without it, 0.725 in both directions.', id: 'confound', done: true },
  { t: 'Prospective, multi-centre evaluation', d: 'The next test of clinical value.', id: 'discussion', done: false },
];
export function Discussion({ beat }: SceneProps) {
  const nav = useContext(NavContext);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, height: '100%' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="kicker">Discussion</div>
        <h2 style={{ fontSize: 78 }}>What can we trust in a <em>new patient</em>?</h2>
        <p style={{ fontSize: 22, color: 'var(--ink-2)', lineHeight: 1.45, maxWidth: 640 }}>
          Across two retrospective cohorts, a 13-feature interpretable signature kept its discrimination when moved between hospitals once recording length was controlled. Each item on the right was earned by one of the studies — click any to revisit it.
        </p>
        {beat >= 1 && <div className="card fade-in"><h4>What this does not show yet</h4><p>Two Indian tertiary centres; retrospective routine recordings with heterogeneous acquisition; no reliable eye-state or vigilance labels (the PDR is a proxy); residual artifacts after minimal preprocessing; subtype-level performance unexplored. AUC ≈ 0.72–0.79 supports decision support, not stand-alone diagnosis.</p></div>}
        {beat >= 2 && <div className="card fade-in" style={{ borderColor: 'color-mix(in oklab, var(--accent) 55%, transparent)' }}><h4>Next</h4><p>Prospective evaluation at additional centres with standardised acquisition and state annotations; calibrated probabilities reported alongside the clinical work-up; and compact, auditable components that can run where routine EEG is recorded.</p></div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
        {CHECKS.map((c, i) => (
          <button type="button" key={c.t} className="card" onClick={() => c.id !== 'discussion' && nav.goTo(c.id)}
            style={{ display: 'grid', gridTemplateColumns: '34px 1fr', gap: 12, textAlign: 'left', cursor: c.done ? 'pointer' : 'default', alignItems: 'start', animation: `fadeIn .45s ${i * 0.07}s both`, borderColor: c.done ? undefined : 'var(--s2)' }}>
            <span style={{ width: 26, height: 26, borderRadius: 7, display: 'grid', placeItems: 'center', fontWeight: 800, background: c.done ? 'var(--accent)' : 'transparent', color: c.done ? 'var(--accent-ink)' : 'var(--s2)', border: c.done ? 'none' : '2px dashed var(--s2)' }}>{c.done ? '✓' : '…'}</span>
            <span><h4 style={{ fontSize: 16 }}>{c.t}</h4><p>{c.d}</p></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================================================================== thanks */
const PUBS = [
  ['IEEE MLSP 2025', 'MicroWaveNet: lightweight CBAM-augmented wavelet-attentive networks for robust EEG denoising', '10.1109/MLSP62443.2025.11204235'],
  ['IEEE ICASSP 2026', 'Femtomodels for EEG artifact removal: a parameter lower-bound for generalisable EOG denoising', '10.1109/ICASSP55912.2026.11462844'],
  ['J. Neural Eng. 2025', 'Evaluating the clinical readiness of artificial intelligence in EEG-based epilepsy diagnosis', '10.1088/1741-2552/ae2714'],
  ['J. Neural Eng. 2026', 'Robust multi-centre interictal EEG biomarker for distinguishing epilepsy from mimickers', '10.1088/1741-2552/ae7906'],
];
export function Thanks(_: SceneProps) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 50, height: '100%', alignItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <Mark size={110} />
        <h1 style={{ fontSize: 140, lineHeight: 0.86 }}>Thank<br /><em>you.</em></h1>
        <p style={{ fontSize: 30, color: 'var(--ink)', letterSpacing: '-.02em', marginTop: 10 }}>Questions and discussion</p>
        <div style={{ borderLeft: '2px solid var(--accent)', paddingLeft: 18, display: 'grid', gap: 6, fontSize: 16, color: 'var(--ink-2)' }}>
          <span><b style={{ color: 'var(--ink)' }}>Jeet Bandhu Lahiri</b> · Ph.D. Scholar, SCEE, IIT Mandi</span>
          <span style={{ fontSize: 19 }}>Supervisor: <strong style={{ color: 'var(--ink)', fontSize: 22, fontWeight: 700 }}>Dr. Siddharth Panwar</strong></span>
          <span>Co-authors: Arvasu Kulkarni · Dr. Puneet Agarwal (Max Super Speciality Hospital, Saket) · Dr. Suman Kushwaha &amp; Dr. Mridula Singh (IHBAS, Delhi)</span>
          <span>With thanks to the patients and clinical teams at IHBAS and MAX.</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="kicker">Accepted work presented today</div>
        {PUBS.map(([v, t, doi]) => (
          <a key={doi} className="card" href={`https://doi.org/${doi}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'grid', gap: 4 }}>
            <span className="pill" style={{ justifySelf: 'start' }}>{v}</span>
            <span style={{ color: 'var(--ink)', fontSize: 15.5, fontWeight: 600, lineHeight: 1.35 }}>{t}</span>
            <span className="tick hint">doi:{doi}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
