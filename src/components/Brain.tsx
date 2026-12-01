import { useEffect, useRef, useState } from 'react';
import mesh from '../data/cortex-mesh.json';
import { useColors, type Colors } from './ui';

// FreeSurfer fsaverage5 left pial surface + sulcal depth (Nilearn distribution).
// Positions are stored in hundredths of a millimetre.
const unpack = <T,>(b64: string, T: new (b: ArrayBuffer) => T) => new T(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
const xyz = unpack((mesh as Record<string, string>).position, Int16Array);
const faces = unpack((mesh as Record<string, string>).faces, Uint16Array);
const sulcRaw = unpack((mesh as Record<string, string>).sulc, Uint8Array);
const NV = xyz.length / 3;

// View-space vertex positions (mm): x = −(anterior), y = superior, z = toward a viewer on the left.
const P = new Float32Array(NV * 3), N = new Float32Array(NV * 3), S = new Float32Array(NV);
for (let i = 0; i < NV; i++) {
  P[3 * i] = -(xyz[3 * i + 1] / 100 + 17.9); P[3 * i + 1] = xyz[3 * i + 2] / 100 - 14.9; P[3 * i + 2] = -(xyz[3 * i] / 100 + 32);
  S[i] = sulcRaw[i] / 255;
}
for (let t = 0; t < faces.length; t += 3) {
  const a = faces[t] * 3, b = faces[t + 1] * 3, c = faces[t + 2] * 3;
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
  const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  for (const j of [a, b, c]) { N[j] += nx; N[j + 1] += ny; N[j + 2] += nz; }
}
for (let i = 0; i < NV; i++) { const j = 3 * i, l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; N[j] /= l; N[j + 1] /= l; N[j + 2] /= l; }
// Orientation check: most normals of the lateral surface should face the viewer (+z).
{ let s = 0; for (let i = 0; i < NV; i++) s += N[3 * i + 2] * (P[3 * i + 2] > 0 ? 1 : 0); if (s < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; }

export const SITES: { name: string; mm: [number, number, number]; note: string }[] = [
  { name: 'Marked patch · central region', mm: [-51, -12, 47], note: 'Gyral crown near the central sulcus' },
  { name: 'Frontal lobe', mm: [-40, 36, 24], note: 'Contributes to frontal slowing measures' },
  { name: 'Temporal lobe', mm: [-58, -22, -13], note: 'A common focus in focal epilepsy' },
  { name: 'Occipital lobe', mm: [-33, -86, 11], note: 'Source of the posterior dominant rhythm' },
];
const ANCHORS = SITES.map(({ mm: [x, y, z] }) => {
  let best = 0, min = Infinity;
  for (let i = 0; i < NV; i++) { const d = (xyz[3 * i] / 100 - x) ** 2 + (xyz[3 * i + 1] / 100 - y) ** 2 + (xyz[3 * i + 2] / 100 - z) ** 2; if (d < min) { min = d; best = i; } }
  return best;
});

const hex = (h: string): [number, number, number] => { const s = h.replace('#', ''); return [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255]; };

const VS = `attribute vec3 aP; attribute vec3 aN; attribute float aS;
uniform mat3 uR; uniform vec2 uScale; uniform vec2 uShift; uniform vec3 uMark;
varying vec3 vN; varying float vS; varying float vD; varying float vM;
void main(){ vec3 p = uR * aP; vN = uR * aN; vS = aS; vD = p.z;
  vM = length(aP - uMark);
  gl_Position = vec4((p.x - uShift.x) * uScale.x, (p.y - uShift.y) * uScale.y, -p.z / 160.0, 1.0); }`;
const FS = `precision mediump float;
varying vec3 vN; varying float vS; varying float vD; varying float vM;
uniform vec3 uLo; uniform vec3 uHi; uniform vec3 uAcc; uniform vec3 uGy; uniform vec3 uSu; uniform float uSulcMode; uniform float uMarkOn;
void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 L = normalize(vec3(-0.35, 0.55, 0.75));
  float diff = max(dot(n, L), 0.0); float rim = pow(1.0 - abs(n.z), 3.0);
  float depth = 1.0 - vS;
  float lum = clamp(0.08 + diff * (0.55 + 0.3 * depth) + 0.2 * depth + 0.18 * rim, 0.0, 1.0);
  vec3 base = mix(uLo, uHi, lum);
  vec3 sul = mix(uSu, uGy, smoothstep(0.25, 0.75, depth)) * (0.35 + 0.75 * diff) + 0.12 * rim;
  vec3 col = mix(base, sul, uSulcMode);
  float ring = uMarkOn * (smoothstep(7.5, 6.0, vM) - smoothstep(5.0, 3.5, vM));
  float dotc = uMarkOn * smoothstep(2.6, 1.6, vM);
  col = mix(col, uAcc, clamp(ring * 0.95 + dotc, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0); }`;

type View = { yaw: number; tilt: number; zoom: number; site: number; sulc: number; mark: boolean };

function rotation(yaw: number, tilt: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  // R = Rx(tilt) * Ry(yaw), column-major for GLSL
  return new Float32Array([cy, st * sy, -ct * sy, 0, ct, st, sy, -st * cy, ct * cy]);
}
const apply = (R: Float32Array, x: number, y: number, z: number) => [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z];

function makeGL(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = (data: Float32Array, name: string, size: number) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const loc = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
  buf(P, 'aP', 3); buf(N, 'aN', 3); buf(S, 'aS', 1);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = { R: u('uR'), scale: u('uScale'), shift: u('uShift'), mark: u('uMark'), lo: u('uLo'), hi: u('uHi'), acc: u('uAcc'), gy: u('uGy'), su: u('uSu'), sulc: u('uSulcMode'), markOn: u('uMarkOn') };
  return (w: number, h: number, v: View, c: Colors, shift: [number, number], scale: number) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(U.R, false, rotation(v.yaw, v.tilt));
    gl.uniform2f(U.scale, (2 * scale) / w, (2 * scale) / h);
    gl.uniform2f(U.shift, shift[0], shift[1]);
    const a = ANCHORS[v.site] * 3; gl.uniform3f(U.mark, P[a], P[a + 1], P[a + 2]);
    const dark = document.documentElement.dataset.theme !== 'light';
    gl.uniform3fv(U.lo, dark ? [0.04, 0.11, 0.12] : [0.36, 0.42, 0.41]);
    gl.uniform3fv(U.hi, dark ? [0.8, 0.9, 0.84] : [0.95, 0.96, 0.92]);
    gl.uniform3fv(U.acc, hex(c.s2)); gl.uniform3fv(U.gy, dark ? hex(c.accent) : hex(c.accent).map(x => x + (1 - x) * 0.5)); gl.uniform3fv(U.su, hex(c.s1).map(x => x * 0.55));
    gl.uniform1f(U.sulc, v.sulc); gl.uniform1f(U.markOn, v.mark ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
  };
}

/** Painter's-algorithm fallback for machines without WebGL. */
function drawSoftware(ctx: CanvasRenderingContext2D, w: number, h: number, v: View, scale: number, shift: [number, number]) {
  const R = rotation(v.yaw, v.tilt), px = new Float32Array(NV), py = new Float32Array(NV), pz = new Float32Array(NV), lum = new Float32Array(NV);
  for (let i = 0; i < NV; i++) {
    const [x, y, z] = apply(R, P[3 * i], P[3 * i + 1], P[3 * i + 2]); const [nx, ny, nz] = apply(R, N[3 * i], N[3 * i + 1], N[3 * i + 2]);
    px[i] = w / 2 + (x - shift[0]) * scale; py[i] = h / 2 - (y - shift[1]) * scale; pz[i] = z;
    lum[i] = Math.min(1, 0.08 + Math.max(0, -0.35 * nx + 0.55 * ny + 0.75 * nz) * 0.7 + 0.2 * (1 - S[i]));
  }
  const order = Array.from({ length: faces.length / 3 }, (_, k) => k).sort((a, b) => (pz[faces[3 * a]] + pz[faces[3 * a + 1]] + pz[faces[3 * a + 2]]) - (pz[faces[3 * b]] + pz[faces[3 * b + 1]] + pz[faces[3 * b + 2]]));
  ctx.clearRect(0, 0, w, h);
  for (const k of order) {
    const a = faces[3 * k], b = faces[3 * k + 1], c = faces[3 * k + 2], l = (lum[a] + lum[b] + lum[c]) / 3;
    ctx.fillStyle = `rgb(${10 + 190 * l * l | 0},${30 + 200 * l | 0},${34 + 170 * l | 0})`;
    ctx.beginPath(); ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]); ctx.lineTo(px[c], py[c]); ctx.closePath(); ctx.fill();
  }
}

export function Brain({ site, zoom, sulc, autoRotate, onSite }: { site: number; zoom: number; sulc: boolean; autoRotate: boolean; onSite?: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), markEl = useRef<HTMLDivElement>(null);
  const colors = useColors();
  const state = useRef({ yaw: -0.05, tilt: 0.1, zoom, sulc: sulc ? 1 : 0, drag: null as null | [number, number, number, number], idle: 0, site });
  const [fallback, setFallback] = useState(false);
  state.current.site = site;
  useEffect(() => {
    const el = box.current!, canvas = cv.current!;
    let render: ReturnType<typeof makeGL> = null;
    try { render = makeGL(canvas); } catch { render = null; }
    if (!render) setFallback(true);
    const ctx2d = render ? null : canvas.getContext('2d');
    let raf = 0, last = performance.now(), dirty = true;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; const s = state.current;
      const w = el.offsetWidth || 1, h = el.offsetHeight || 1, rect = el.getBoundingClientRect();
      const k = Math.min(2.5, (rect.width / w) * (devicePixelRatio || 1));
      if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); dirty = true; }
      // ease zoom & sulcal colouring toward targets
      const tz = targetZoom.current, ts = targetSulc.current;
      if (Math.abs(s.zoom - tz) > 1e-3) { s.zoom += (tz - s.zoom) * Math.min(1, dt * 3.2); dirty = true; }
      if (Math.abs(s.sulc - ts) > 1e-3) { s.sulc += (ts - s.sulc) * Math.min(1, dt * 4); dirty = true; }
      if (autoRef.current && !s.drag && render) { s.idle += dt; if (s.idle > 1.2) { s.yaw = -0.05 + 0.32 * Math.sin((now / 1000) * 0.22); dirty = true; } }
      const base = Math.min((w * 0.86) / 174, (h * 0.8) / 126);
      const scale = base * (1 + 2.6 * s.zoom);
      const R = rotation(s.yaw, s.tilt), a = ANCHORS[s.site] * 3;
      const [mx, my, mz] = apply(R, P[a], P[a + 1], P[a + 2]);
      const shift: [number, number] = [mx * s.zoom * 0.92, my * s.zoom * 0.92];
      if (dirty) {
        if (render) render(w, h, { ...s, site: s.site, mark: true }, colorsRef.current, shift, scale);
        else if (ctx2d) { ctx2d.setTransform(k, 0, 0, k, 0, 0); drawSoftware(ctx2d, w, h, { ...s, mark: true }, scale, shift); }
        dirty = false;
      }
      const m = markEl.current;
      if (m) {
        const [nx, , nz] = apply(R, N[a], N[a + 1], N[a + 2]);
        m.style.left = w / 2 + (mx - shift[0]) * scale + 'px'; m.style.top = h / 2 - (my - shift[1]) * scale + 'px';
        m.style.opacity = nz > -0.2 || mz > 20 ? '1' : '0';
        void nx;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const down = (e: PointerEvent) => { state.current.drag = [e.clientX, e.clientY, state.current.yaw, state.current.tilt]; canvas.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { const d = state.current.drag; if (!d) return; const r = el.getBoundingClientRect(), s = el.offsetWidth / r.width; state.current.yaw = d[2] + (e.clientX - d[0]) * s * 0.008; state.current.tilt = Math.max(-0.9, Math.min(0.9, d[3] + (e.clientY - d[1]) * s * 0.006)); state.current.idle = 0; dirty = true; };
    const up = () => { state.current.drag = null; state.current.idle = -2; };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    redraw.current = () => { dirty = true; };
    return () => { cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); };
  }, []);
  const targetZoom = useRef(zoom), targetSulc = useRef(sulc ? 1 : 0), autoRef = useRef(autoRotate), colorsRef = useRef(colors), redraw = useRef(() => {});
  targetZoom.current = zoom; targetSulc.current = sulc ? 1 : 0; autoRef.current = autoRotate; colorsRef.current = colors;
  useEffect(() => { redraw.current(); }, [colors, site, zoom, sulc]);
  return (
    <div ref={box} className="canvas-box" style={{ cursor: 'grab' }}>
      <canvas ref={cv} role="img" aria-label="Rotatable left cortical surface (fsaverage5) with a marked landmark" style={{ touchAction: 'none' }} />
      <div ref={markEl} style={{ position: 'absolute', pointerEvents: 'none', transform: 'translate(14px, -50%)', transition: 'opacity .3s' }}>
        <button type="button" className="pill" style={{ pointerEvents: 'auto', background: 'var(--panel-2)', color: 'var(--ink)', borderColor: 'var(--s2)' }} onClick={() => onSite?.((site + 1) % SITES.length)}>{SITES[site].name}</button>
      </div>
      {fallback && <div className="note" style={{ position: 'absolute', left: 8, bottom: 6 }}>WebGL unavailable · software rendering</div>}
    </div>
  );
}
