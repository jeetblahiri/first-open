// Synthetic EEG and artifact generators. All signals are teaching simulations:
// they have realistic spectra and amplitudes but are not patient recordings.
import { TAU, fft, ifft, rng, gaussian, nextPow2, rms, clamp } from './dsp';

/**
 * Frequency-domain synthesis: random phases, magnitudes sqrt(S(f)).
 * The output is circular (periodic over n samples), so it loops seamlessly.
 */
export function spectralSynth(n: number, fs: number, S: (f: number) => number, seed: number, targetRms = 1) {
  const N = nextPow2(n), re = new Float64Array(N), im = new Float64Array(N), r = rng(seed);
  for (let k = 1; k < N / 2; k++) {
    const f = k * fs / N, a = Math.sqrt(Math.max(0, S(f))), ph = TAU * r();
    // Rayleigh-distributed magnitude gives natural waxing/waning
    const mag = a * Math.sqrt(-Math.log(Math.max(1e-9, r())));
    re[k] = mag * Math.cos(ph); im[k] = mag * Math.sin(ph);
    re[N - k] = re[k]; im[N - k] = -im[k];
  }
  ifft(re, im);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = re[i];
  const s = rms(out) || 1;
  for (let i = 0; i < n; i++) out[i] *= targetRms / s;
  return out;
}

export const peak = (fc: number, bw: number) => (f: number) => Math.exp(-((f - fc) ** 2) / (2 * bw * bw));
export const pink = (beta = 1.6, knee = 1) => (f: number) => 1 / Math.pow(f + knee, beta);

/* ---------------------------------------------------- single-channel demo */
export const FS = 256;
export const LOOP_S = 16;                 // seamless loop length
export const LOOP_N = FS * LOOP_S;        // 4096 samples

export type ArtifactKey = 'blink' | 'muscle' | 'cardiac' | 'electrode' | 'mains';
export const ARTIFACTS: { key: ArtifactKey; label: string; band: string; color: string }[] = [
  { key: 'blink', label: 'Eye blink (EOG)', band: '< 4 Hz', color: 'var(--s2)' },
  { key: 'muscle', label: 'Muscle (EMG)', band: '20–100 Hz', color: 'var(--s4)' },
  { key: 'cardiac', label: 'Cardiac (ECG)', band: 'QRS, ~1.25 Hz rate', color: 'var(--s3)' },
  { key: 'electrode', label: 'Electrode pop', band: 'step + drift', color: 'var(--neutral)' },
  { key: 'mains', label: 'Mains 50 Hz', band: '50 Hz line', color: 'var(--s1)' },
];

/** Power-spectrum shape of the simulated background (arbitrary units). */
export const NEURAL_SPEC = (f: number) => 0.9 * pink(1.7, 1.5)(f) + 0.035 * peak(10, 1.1)(f) + 0.006 * peak(5.5, 1.2)(f) + 0.0012 * peak(19, 3)(f);
let cachedNeural: Float64Array | null = null;
/** ~20 µV RMS background with a 10 Hz alpha peak and a 1/f slope. */
export function neuralLoop() {
  if (!cachedNeural) cachedNeural = spectralSynth(LOOP_N, FS, NEURAL_SPEC, 11, 20);
  return cachedNeural;
}
/** One blink: positive frontal deflection, ~120 µV, fast rise / slower fall (d in seconds from the peak). */
export const blinkPulse = (d: number) => { const s = d < 0 ? 0.085 : 0.16; return 120 * Math.exp(-(d * d) / (2 * s * s)); };

const cachedArt = new Map<ArtifactKey, Float64Array>();
export function artifactLoop(key: ArtifactKey) {
  let a = cachedArt.get(key);
  if (a) return a;
  a = new Float64Array(LOOP_N);
  const t = (i: number) => i / FS;
  if (key === 'blink') {
    // Positive-going frontal deflections, ~120 µV, fast rise / slower fall.
    const events = [1.2, 4.7, 6.1, 10.3, 13.6];
    for (let i = 0; i < LOOP_N; i++) {
      let v = 0;
      for (const e of events) v += blinkPulse(t(i) - e);
      a[i] = v;
    }
  } else if (key === 'muscle') {
    const noise = spectralSynth(LOOP_N, FS, f => (f > 18 && f < 110 ? 1 : 0) * Math.exp(-((f - 55) ** 2) / (2 * 30 * 30)), 23, 1);
    const bursts = [[2.4, 3.6], [7.9, 9.4], [12.1, 12.9]];
    for (let i = 0; i < LOOP_N; i++) {
      let env = 0.06;
      for (const [s, e] of bursts) { const x = t(i); env += 1 / (1 + Math.exp(-(x - s) * 18)) * (1 - 1 / (1 + Math.exp(-(x - e) * 18))); }
      a[i] = 55 * env * noise[i];
    }
  } else if (key === 'cardiac') {
    const period = 0.8; // 75 bpm; 20 beats per 16 s loop keeps the loop seamless
    for (let i = 0; i < LOOP_N; i++) {
      const p = (t(i) % period) / period;
      const g = (c: number, w: number, h: number) => h * Math.exp(-((p - c) ** 2) / (2 * w * w));
      a[i] = g(0.18, 0.025, 2.2) - g(0.27, 0.008, 3) + g(0.3, 0.011, 22) - g(0.325, 0.01, 6) + g(0.55, 0.05, 4.5);
    }
  } else if (key === 'electrode') {
    const pops = [[3.1, 70], [9.7, -55]];
    const drift = spectralSynth(LOOP_N, FS, f => (f < 0.6 ? 1 : 0), 31, 9);
    for (let i = 0; i < LOOP_N; i++) {
      let v = drift[i];
      for (const [s, h] of pops) { const d = t(i) - s; if (d >= 0 && d < 4) v += h * Math.exp(-d / 0.45); }
      a[i] = v;
    }
  } else if (key === 'mains') {
    for (let i = 0; i < LOOP_N; i++) a[i] = 14 * Math.sin(TAU * 50 * t(i) + 0.4);
  }
  cachedArt.set(key, a);
  return a;
}

/** Read n samples of a loop starting at fractional sample index `start` (wraps). */
export function readLoop(buf: Float64Array, start: number, n: number, out?: Float64Array) {
  const o = out ?? new Float64Array(n), L = buf.length;
  const s0 = Math.floor(((start % L) + L) % L);
  for (let i = 0; i < n; i++) o[i] = buf[(s0 + i) % L];
  return o;
}

/** Scale factor so that 10·log10(P_signal / P_noise·k²) equals snrDb. */
export function snrScale(signal: ArrayLike<number>, noise: ArrayLike<number>, snrDb: number) {
  const ps = rms(signal) ** 2, pn = rms(noise) ** 2;
  if (pn <= 0) return 0;
  return Math.sqrt(ps / (pn * Math.pow(10, snrDb / 10)));
}

/* ------------------------------------------------------- 19-channel montage */
export const CHANNELS = ['Fp1', 'Fp2', 'F7', 'F3', 'Fz', 'F4', 'F8', 'T7', 'C3', 'Cz', 'C4', 'T8', 'P7', 'P3', 'Pz', 'P4', 'P8', 'O1', 'O2'] as const;
export type Channel = (typeof CHANNELS)[number];
/** Approximate 2-D projections of the 10–20 positions (x: right, y: anterior), unit head radius. */
export const POS: Record<Channel, [number, number]> = {
  Fp1: [-0.31, 0.95], Fp2: [0.31, 0.95], F7: [-0.81, 0.59], F3: [-0.4, 0.52], Fz: [0, 0.48], F4: [0.4, 0.52], F8: [0.81, 0.59],
  T7: [-1, 0], C3: [-0.5, 0], Cz: [0, 0], C4: [0.5, 0], T8: [1, 0],
  P7: [-0.81, -0.59], P3: [-0.4, -0.52], Pz: [0, -0.48], P4: [0.4, -0.52], P8: [0.81, -0.59], O1: [-0.31, -0.95], O2: [0.31, -0.95],
};
/** Regions used by the regional slowing indices in the JNE 2026 study (Eq. 8). */
export const REGIONS = {
  frontal: ['Fp1', 'Fp2', 'F3', 'Fz', 'F4', 'F7', 'F8'] as Channel[],
  temporal: ['T7', 'T8', 'P7', 'P8'] as Channel[],
  occipital: ['O1', 'O2'] as Channel[],
};

export type MontageParams = { slowing: number; pdr: number; asym: number; coupling: number; fast: number; seed: number };
export const DEFAULT_MONTAGE: MontageParams = { slowing: 0.25, pdr: 10, asym: 0, coupling: 0.35, fast: 0.25, seed: 7 };

/**
 * Generate a 19-channel recording (µV) sampled at fs, average-referenced.
 * Sources: independent 1/f background per channel, a posterior alpha generator
 * at the PDR frequency, diffuse theta/delta 'slowing' generators, a spatially
 * graded shared generator (coupling) and broadband fast activity.
 */
export function montage(p: MontageParams, n: number, fs = 125): Float64Array[] {
  const base = 1000 * p.seed;
  const bg = CHANNELS.map((_, c) => spectralSynth(n, fs, pink(1.5, 1.2), base + 13 + c * 7, 9));
  const alpha = spectralSynth(n, fs, peak(p.pdr, 0.55), base + 3, 1);
  const theta = spectralSynth(n, fs, peak(6, 1.1), base + 5, 1);
  const delta = spectralSynth(n, fs, peak(2.2, 0.8), base + 9, 1);
  const shared = spectralSynth(n, fs, f => pink(1.2, 1)(f) * (f > 1 && f < 25 ? 1 : 0.2), base + 17, 1);
  const r = rng(base + 99);
  const out = CHANNELS.map((ch, c) => {
    const [x, y] = POS[ch];
    const post = clamp((0.25 - y) / 1.15);                 // 0 frontal … 1 occipital
    const side = x < -0.05 ? 1 + p.asym : x > 0.05 ? 1 - p.asym : 1;
    const wAlpha = 24 * post * post * side;
    const wSlow = p.slowing * (16 + 6 * Math.abs(x) + 4 * Math.max(0, y));
    const grad = 0.6 * y + 0.5 * x + 0.25 * Math.sin(3 * x + 2 * y); // spatial pattern survives average reference
    const wShared = 26 * p.coupling * grad;
    const nb = 1 - 0.55 * p.coupling;
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      v[i] = nb * bg[c][i] + wAlpha * alpha[i] + wSlow * (theta[i] + 0.9 * delta[i]) + wShared * shared[i] + p.fast * 7 * gaussian(r);
    }
    return v;
  });
  // average reference over the 19 retained scalp channels
  for (let i = 0; i < n; i++) {
    let m = 0; for (let c = 0; c < out.length; c++) m += out[c][i]; m /= out.length;
    for (let c = 0; c < out.length; c++) out[c][i] -= m;
  }
  return out;
}

/* ------------------------------------------------------------- utilities */
export function fill(n: number, f: (i: number) => number) { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = f(i); return a; }
export { fft };
