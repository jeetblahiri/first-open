import { useEffect, useLayoutEffect, useState } from 'react';
import { SCENES } from './scenes';
import { CHAPTERS } from './types';
import { parseHash, type SyncMsg } from '../App';

const target = () => (location.protocol === 'file:' ? '*' : location.origin);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Presenter window: notes, elapsed time, what comes next. Drives the audience window. */
export default function Presenter() {
  const [pos, setPos] = useState(parseHash);
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [linked, setLinked] = useState(false);
  useLayoutEffect(() => { document.documentElement.dataset.theme = localStorage.getItem('fos-theme') || 'dark'; document.body.style.overflow = 'auto'; }, []);
  useEffect(() => {
    const opener = window.opener as Window | null;
    const onMsg = (e: MessageEvent) => {
      if (!opener || e.source !== opener) return;
      const m = e.data as SyncMsg;
      if (m?.seminar === 'state') { setPos({ i: m.i, b: m.b }); setLinked(true); }
    };
    addEventListener('message', onMsg);
    opener?.postMessage({ seminar: 'ready' } satisfies SyncMsg, target());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => { removeEventListener('message', onMsg); clearInterval(t); };
  }, []);
  const send = (m: SyncMsg) => {
    const o = window.opener as Window | null;
    if (o && !o.closed) o.postMessage(m, target());
    else if (m.seminar === 'step') setPos(p => {
      const s = SCENES[p.i];
      if (m.dir > 0) return p.b < s.beats.length - 1 ? { i: p.i, b: p.b + 1 } : { i: Math.min(SCENES.length - 1, p.i + 1), b: 0 };
      return p.b > 0 ? { i: p.i, b: p.b - 1 } : { i: Math.max(0, p.i - 1), b: 0 };
    });
    else if (m.seminar === 'go') setPos({ i: m.i, b: m.b });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) send({ seminar: 'step', dir: 1 }); }
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); if (!e.repeat) send({ seminar: 'step', dir: -1 }); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const s = SCENES[pos.i];
  const beat = s.beats[pos.b];
  const next = pos.b < s.beats.length - 1 ? { label: `Next step in “${s.name}”`, text: s.beats[pos.b + 1].say } : SCENES[pos.i + 1] ? { label: `Next scene · ${SCENES[pos.i + 1].name}`, text: SCENES[pos.i + 1].beats[0].say } : null;
  const elapsed = (now - start) / 1000;
  const clock = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="presenter">
      <div>
        <div className="kicker">{CHAPTERS[s.chapter]} · scene {pos.i + 1} of {SCENES.length} · step {pos.b + 1} of {s.beats.length}</div>
        <h1>{s.name}</h1>
        <div className="p-note">{beat.note}</div>
        <ol className="p-beats" style={{ paddingLeft: 20, marginTop: 18 }}>
          {s.beats.map((b, i) => <li key={i} className={i === pos.b ? 'on' : ''}>{b.say}</li>)}
        </ol>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><div className="hint">elapsed</div><div className="p-clock">{fmt(elapsed)}</div></div>
          <div><div className="hint">clock</div><div className="p-clock" style={{ color: 'var(--ink-2)' }}>{clock}</div></div>
          <button type="button" className="nav-btn" onClick={() => setStart(Date.now())}>Reset timer</button>
        </div>
        <div className="row">
          <button type="button" className="nav-btn" onClick={() => send({ seminar: 'step', dir: -1 })}>← Previous</button>
          <button type="button" className="nav-btn primary" onClick={() => send({ seminar: 'step', dir: 1 })}>Next →</button>
          <span className="hint">{linked ? 'linked to the audience window' : 'not linked — open with N from the main window'}</span>
        </div>
        {next && <div className="p-next"><div className="hint" style={{ marginBottom: 6 }}>{next.label}</div><div style={{ fontSize: 17 }}>{next.text}</div></div>}
        <div>
          <div className="hint" style={{ marginBottom: 8 }}>Jump to</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {SCENES.map((sc, i) => <button type="button" key={sc.id} className="nav-btn" style={{ justifyContent: 'flex-start', height: 30, fontSize: 13, borderColor: i === pos.i ? 'var(--accent)' : undefined }} onClick={() => send({ seminar: 'go', i, b: 0 })}>{i + 1}. {sc.name}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
