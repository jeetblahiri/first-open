import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SCENES } from './deck/scenes';
import { CHAPTERS, type SceneDef } from './deck/types';
import { SOURCES } from './deck/sources';
import { NavContext, ThemeContext, type Theme } from './components/ui';
import { Mark } from './components/Mark';

const ICON = {
  grid: <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>,
  notes: <svg viewBox="0 0 24 24"><path d="M3 4.5h18v12H3zM8.5 20.5l3.5-4 3.5 4M7 8.5h10M7 12h6" /></svg>,
  full: <svg viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" /></svg>,
  sun: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></svg>,
  laser: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></svg>,
  help: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.4M12 17h.01" /></svg>,
  left: <svg viewBox="0 0 24 24"><path d="M19 12H5m6-6-6 6 6 6" /></svg>,
  right: <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>,
};

type Pos = { i: number; b: number };
const total = SCENES.length;
const clampPos = (p: Pos): Pos => { const i = Math.max(0, Math.min(total - 1, p.i)); return { i, b: Math.max(0, Math.min(SCENES[i].beats.length - 1, p.b)) }; };
export function parseHash(): Pos {
  const m = location.hash.match(/^#\/?([\w-]+)(?:\/(\d+))?/);
  if (!m) return { i: 0, b: 0 };
  const i = SCENES.findIndex(s => s.id === m[1]);
  return i < 0 ? { i: 0, b: 0 } : clampPos({ i, b: m[2] ? Number(m[2]) - 1 : 0 });
}
const postTarget = () => (location.protocol === 'file:' ? '*' : location.origin);
export type SyncMsg = { seminar: 'state'; i: number; b: number } | { seminar: 'go'; i: number; b: number } | { seminar: 'step'; dir: 1 | -1 } | { seminar: 'ready' };

export default function App() {
  const [pos, setPos] = useState<Pos>(parseHash);
  const [dir, setDir] = useState<1 | -1>(1);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('fos-theme') as Theme) || 'dark');
  const [overview, setOverview] = useState(false);
  const [help, setHelp] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [black, setBlack] = useState(false);
  const [laser, setLaser] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [reader, setReader] = useState(false);
  const notesWin = useRef<Window | null>(null);
  const laserRef = useRef<HTMLDivElement>(null);
  const scene = SCENES[pos.i];

  /* ------------------------------------------------------------ navigation */
  const go = useCallback((next: Pos, d?: 1 | -1) => {
    setPos(prev => {
      const p = clampPos(next);
      if (p.i !== prev.i) setDir(d ?? (p.i > prev.i ? 1 : -1));
      return p;
    });
  }, []);
  const step = useCallback((d: 1 | -1) => {
    setPos(prev => {
      const s = SCENES[prev.i];
      if (d > 0) {
        if (prev.b < s.beats.length - 1) return { i: prev.i, b: prev.b + 1 };
        if (prev.i < total - 1) { setDir(1); return { i: prev.i + 1, b: 0 }; }
        return prev;
      }
      if (prev.b > 0) return { i: prev.i, b: prev.b - 1 };
      if (prev.i > 0) { setDir(-1); return { i: prev.i - 1, b: SCENES[prev.i - 1].beats.length - 1 }; }
      return prev;
    });
  }, []);
  const goTo = useCallback((id: string, beat = 0) => { const i = SCENES.findIndex(s => s.id === id); if (i >= 0) { go({ i, b: beat }); setOverview(false); } }, [go]);
  const nav = useMemo(() => ({ goTo, openSource: (k: string) => setSource(k) }), [goTo]);

  /* ------------------------------------------------------- hash + presenter */
  useEffect(() => {
    const h = `#/${scene.id}/${pos.b + 1}`;
    if (location.hash !== h) { try { history.replaceState(null, '', h); } catch { /* file:// may refuse */ } }
    document.title = `${scene.name} · First Open Seminar`;
    const w = notesWin.current;
    if (w && !w.closed) w.postMessage({ seminar: 'state', i: pos.i, b: pos.b } satisfies SyncMsg, postTarget());
  }, [pos, scene]);
  useEffect(() => {
    const onHash = () => go(parseHash());
    const onMsg = (e: MessageEvent) => {
      if (!notesWin.current || e.source !== notesWin.current) return;
      const m = e.data as SyncMsg;
      if (m?.seminar === 'step' && (m.dir === 1 || m.dir === -1)) step(m.dir);
      else if (m?.seminar === 'go' && Number.isInteger(m.i)) go({ i: m.i, b: m.b });
      else if (m?.seminar === 'ready') notesWin.current.postMessage({ seminar: 'state', i: pos.i, b: pos.b } satisfies SyncMsg, postTarget());
    };
    addEventListener('hashchange', onHash); addEventListener('message', onMsg);
    return () => { removeEventListener('hashchange', onHash); removeEventListener('message', onMsg); };
  }, [go, step, pos]);
  const openNotes = useCallback(() => {
    const url = new URL(location.href); url.searchParams.set('presenter', '1');
    const w = window.open(url.href, 'fos-presenter', 'popup,width=1100,height=760');
    if (!w) { setToast('Pop-up blocked — allow pop-ups to open the presenter view'); return; }
    notesWin.current = w; w.focus();
  }, []);

  /* ------------------------------------------------------------------ theme */
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('fos-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a1517' : '#f4f3ec');
  }, [theme]);
  const fullscreen = useCallback(async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch { setToast('Use your browser’s full-screen command'); }
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);

  /* ------------------------------------------------------------------ layout */
  useLayoutEffect(() => {
    const fit = () => {
      const w = innerWidth, h = innerHeight, r = w < 760 || w / h < 0.95;
      setReader(r); document.body.classList.toggle('reader-mode', r);
      setScale(Math.min(w / 1600, h / 900));
    };
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, []);

  /* ---------------------------------------------------------------- keyboard */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      const inField = !!t.closest?.('input, select, textarea, [contenteditable="true"]');
      const k = e.key;
      if (k === 'Escape') { setOverview(false); setHelp(false); setSource(null); setBlack(false); return; }
      if (source || help) return;
      // Clicker keys always move the deck, even when a slider has focus.
      if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); if (!e.repeat) step(k === 'PageDown' ? 1 : -1); return; }
      if (inField) return;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ' || k === 'Enter' && !t.closest('button,a')) {
        if (k === ' ' && t.closest('button,a')) return;
        e.preventDefault(); if (!e.repeat) { setOverview(false); step(1); } return;
      }
      if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'Backspace') { e.preventDefault(); if (!e.repeat) { setOverview(false); step(-1); } return; }
      if (k === 'Home') { go({ i: 0, b: 0 }); return; }
      if (k === 'End') { go({ i: total - 1, b: 0 }); return; }
      const lk = k.toLowerCase();
      if (lk === 'o' || lk === 'g') setOverview(v => !v);
      else if (lk === 'n' || lk === 's') openNotes();
      else if (lk === 'f') fullscreen();
      else if (lk === 't') setTheme(v => (v === 'dark' ? 'light' : 'dark'));
      else if (lk === 'b' || k === '.') setBlack(v => !v);
      else if (lk === 'l') setLaser(v => !v);
      else if (k === '?' || lk === 'h') setHelp(v => !v);
      else if (/^[1-5]$/.test(k)) { const i = SCENES.findIndex(s => s.chapter === Number(k) - 1); if (i >= 0) go({ i, b: 0 }); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [step, go, openNotes, fullscreen, source, help]);

  /* ----------------------------------------------------- wheel / touch / mouse */
  useEffect(() => {
    if (reader) return;
    let acc = 0, locked = false, quiet: number | undefined;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || overview || source || help) return;
      const t = e.target as HTMLElement;
      if (t.closest?.('[data-wheel="local"]')) return;
      e.preventDefault();
      clearTimeout(quiet); quiet = window.setTimeout(() => { locked = false; acc = 0; }, 220);
      if (locked) return;
      acc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(acc) > 70) {
        // one step per gesture: stay locked until the wheel/trackpad (incl. inertia) goes quiet
        step(acc > 0 ? 1 : -1); acc = 0; locked = true;
      }
    };
    let start: [number, number] | null = null;
    const ts = (e: TouchEvent) => { const t = e.target as HTMLElement; start = e.touches.length === 1 && !t.closest('input,button,a,canvas,svg,[data-wheel="local"]') ? [e.touches[0].clientX, e.touches[0].clientY] : null; };
    const te = (e: TouchEvent) => {
      if (!start) return; const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1]; start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 60) step((Math.abs(dx) > Math.abs(dy) ? dx : dy) < 0 ? 1 : -1);
    };
    // Mouse clicks on buttons should not leave focus behind (a clicker's Space/Enter would re-trigger them).
    const md = (e: MouseEvent) => { const b = (e.target as HTMLElement).closest?.('button'); if (b && !b.closest('.dialog-card')) e.preventDefault(); };
    addEventListener('wheel', onWheel, { passive: false }); addEventListener('touchstart', ts, { passive: true }); addEventListener('touchend', te, { passive: true }); addEventListener('mousedown', md);
    return () => { removeEventListener('wheel', onWheel); removeEventListener('touchstart', ts); removeEventListener('touchend', te); removeEventListener('mousedown', md); };
  }, [step, overview, source, help, reader]);
  useEffect(() => {
    if (!laser) return;
    const mv = (e: PointerEvent) => { const el = laserRef.current; if (el) { el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; } };
    addEventListener('pointermove', mv); document.body.classList.add('laser-on');
    return () => { removeEventListener('pointermove', mv); document.body.classList.remove('laser-on'); };
  }, [laser]);
  useEffect(() => { if (!reader) return; window.scrollTo(0, 0); }, [pos.i, reader]);

  /* ------------------------------------------------------------------ render */
  const chapterScenes = CHAPTERS.map((_, c) => SCENES.map((s, i) => ({ s, i })).filter(x => x.s.chapter === c));
  const isLast = pos.i === total - 1 && pos.b === scene.beats.length - 1;
  const isFirst = pos.i === 0 && pos.b === 0;
  const nextLabel = pos.b < scene.beats.length - 1 ? 'Next step' : pos.i < total - 1 ? SCENES[pos.i + 1].name : 'End';

  return (
    <ThemeContext.Provider value={theme}>
      <NavContext.Provider value={nav}>
        <div className="viewport">
          <div className="stage" style={reader ? undefined : { transform: `translate(-50%, -50%) scale(${scale})` }}>
            <header className="topbar">
              <button type="button" className="brand" onClick={() => go({ i: 0, b: 0 })} title="Back to the title"><Mark size={38} />IIT Mandi<small>First Open Seminar</small></button>
              <nav className="chapters" aria-label="Chapters">
                {chapterScenes.map((list, c) => (
                  <button type="button" key={c} className={'chapter-seg' + (scene.chapter === c ? ' on' : '')} style={{ ['--n' as string]: list.length } as CSSProperties}
                    onClick={() => go({ i: list[0].i, b: 0 })} title={`${c + 1}. ${CHAPTERS[c]}`}>
                    <span>{c + 1} · {CHAPTERS[c]}</span>
                    <span className="ticks">{list.map(({ i }) => <i key={i} className={i < pos.i ? 'done' : i === pos.i ? 'now' : ''} />)}</span>
                  </button>
                ))}
              </nav>
              <div className="tools">
                <button type="button" className="icon-btn" onClick={() => setOverview(v => !v)} aria-pressed={overview} title="Overview (O)" aria-label="Overview">{ICON.grid}</button>
                <button type="button" className="icon-btn desk-only" onClick={openNotes} title="Presenter view (N)" aria-label="Presenter view">{ICON.notes}</button>
                <button type="button" className="icon-btn desk-only" onClick={() => setLaser(v => !v)} aria-pressed={laser} title="Laser pointer (L)" aria-label="Laser pointer">{ICON.laser}</button>
                <button type="button" className="icon-btn" onClick={() => setTheme(v => (v === 'dark' ? 'light' : 'dark'))} title="Projector (light) theme (T)" aria-label="Toggle theme">{ICON.sun}</button>
                <button type="button" className="icon-btn desk-only" onClick={fullscreen} title="Full screen (F)" aria-label="Full screen">{ICON.full}</button>
                <button type="button" className="icon-btn" onClick={() => setHelp(true)} title="Keyboard shortcuts (?)" aria-label="Help">{ICON.help}</button>
              </div>
            </header>

            <main className="scene-host">
              <SceneView key={scene.id} scene={scene} beat={pos.b} dir={dir} />
            </main>

            <footer className="bottombar">
              <span className="scene-label"><b>{String(pos.i + 1).padStart(2, '0')}</b> / {total} · {scene.name}</span>
              <span className="beat-dots" aria-label="Steps in this scene">
                {scene.beats.map((_, b) => <button type="button" key={b} aria-label={`Step ${b + 1}`} className={b === pos.b ? 'on' : b < pos.b ? 'past' : ''} onClick={() => go({ i: pos.i, b })} />)}
              </span>
              <span className="spacer" />
              <span className="hint"><kbd>←</kbd> <kbd>→</kbd> step · <kbd>O</kbd> overview · <kbd>N</kbd> notes · <kbd>?</kbd> help</span>
              <button type="button" className="nav-btn" onClick={() => step(-1)} disabled={isFirst} aria-label="Previous">{ICON.left}</button>
              <button type="button" className="nav-btn primary" onClick={() => step(1)} disabled={isLast}>{nextLabel}{ICON.right}</button>
            </footer>

            {overview && <Overview current={pos.i} onPick={i => { go({ i, b: 0 }); setOverview(false); }} onClose={() => setOverview(false)} />}
            {help && <Help onClose={() => setHelp(false)} />}
            {source && <SourceDialog k={source} onClose={() => setSource(null)} />}
            {black && <div className="blackout" onClick={() => setBlack(false)}>paused · press B</div>}
            {toast && <div className="toast" role="status">{toast}</div>}
          </div>
        </div>
        {laser && <div ref={laserRef} className="laser" />}
      </NavContext.Provider>
    </ThemeContext.Provider>
  );
}

function SceneView({ scene, beat, dir }: { scene: SceneDef; beat: number; dir: 1 | -1 }) {
  const F = scene.Figure;
  if (scene.layout === 'full') return <div className={'scene full' + (dir < 0 ? ' back' : '')}><F beat={beat} dir={dir} /></div>;
  return (
    <div className={'scene split' + (scene.layout === 'wide' ? ' wide-fig' : '') + (dir < 0 ? ' back' : '')}>
      <div className="text-col">
        {scene.kicker && <div className="kicker">{scene.kicker}{scene.venue && <span className="venue">· {scene.venue}</span>}</div>}
        <h2 className={'scene-title' + (scene.titleSmall ? ' small' : '')}>{scene.title}</h2>
        <div className="beats" aria-live="polite">
          {scene.beats.map((b, i) => <p key={i} className={'beat ' + (i === beat ? 'now' : i < beat ? 'past' : 'future')}>{b.say}</p>)}
        </div>
        {scene.sources && <div className="text-foot">{scene.sources.map(k => <SourceButton key={k} k={k} />)}</div>}
      </div>
      <F beat={beat} dir={dir} />
    </div>
  );
}
function SourceButton({ k }: { k: string }) {
  return <NavContext.Consumer>{nav => <button type="button" className="cite-btn" onClick={() => nav.openSource(k)}><i />{SOURCES[k]?.short ?? k}</button>}</NavContext.Consumer>;
}

function Overview({ current, onPick, onClose }: { current: number; onPick: (i: number) => void; onClose: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-label="Seminar overview">
      <div className="overlay-head"><h2>Seminar <em>map</em></h2><button type="button" className="nav-btn" onClick={onClose}>Close · Esc</button></div>
      <div className="overview-grid" data-wheel="local">
        {CHAPTERS.map((c, ci) => [
          <div key={'c' + ci} className="ov-chapter">{ci + 1} · {c}</div>,
          ...SCENES.map((s, i) => ({ s, i })).filter(x => x.s.chapter === ci).map(({ s, i }) => (
            <button type="button" key={s.id} className={'ov-card' + (i === current ? ' on' : '')} onClick={() => onPick(i)}>
              <span className="n">{String(i + 1).padStart(2, '0')} · {s.beats.length} step{s.beats.length > 1 ? 's' : ''}</span>
              <span className="t">{s.name}</span>
              {s.kicker && <span className="k">{s.kicker}{s.venue ? ' · ' + s.venue : ''}</span>}
            </button>
          )),
        ])}
      </div>
    </div>
  );
}
function Help({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['→  ↓  Space  PageDown', 'Next step (clickers work)'], ['←  ↑  PageUp', 'Previous step'], ['Scroll / swipe', 'Step through the seminar'],
    ['O', 'Overview of all scenes'], ['N', 'Presenter view in a second window (notes, timer, next)'], ['1 – 5', 'Jump to a chapter'],
    ['F', 'Full screen'], ['T', 'Light “projector” theme'], ['L', 'Laser pointer'], ['B  or  .', 'Black screen'], ['Home / End', 'First / last scene'], ['Esc', 'Close panels'],
  ];
  return (
    <div className="dialog" onClick={onClose}>
      <div className="dialog-card" onClick={e => e.stopPropagation()} role="dialog" aria-label="Keyboard shortcuts">
        <button type="button" className="nav-btn close" onClick={onClose}>Close</button>
        <h3>Presenting</h3>
        <div className="keys">{rows.map(([k, v]) => [<span key={k} className="kbd" style={{ justifySelf: 'start' }}>{k}</span>, <span key={v}>{v}</span>])}</div>
        <p style={{ marginTop: 18 }}>Every figure is live: drag, toggle and slide freely. Moving to the next step re-applies that step’s preset, so you can always recover the planned view. Sliders release keyboard focus after a mouse drag, so a clicker keeps advancing the talk.</p>
      </div>
    </div>
  );
}
function SourceDialog({ k, onClose }: { k: string; onClose: () => void }) {
  const s = SOURCES[k]; if (!s) return null;
  return (
    <div className="dialog" onClick={onClose}>
      <div className="dialog-card" onClick={e => e.stopPropagation()} role="dialog" aria-label="Source">
        <button type="button" className="nav-btn close" onClick={onClose}>Close</button>
        <div className="kicker">Source &amp; context</div>
        <h3 style={{ fontSize: 30 }}>{s.title}</h3>
        <p><b>{s.cite}</b></p>
        <p>{s.detail}</p>
        {s.links.map(([n, u]) => <p key={u}><a href={u} target="_blank" rel="noopener noreferrer">{n}</a></p>)}
      </div>
    </div>
  );
}
