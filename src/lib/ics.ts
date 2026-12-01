// The 13 Interictal Clinical Signature (ICS) features, implemented from
// Section 2.4 of Lahiri et al., J. Neural Eng. 23 (2026) 036037:
// Welch PSD (Hann, 4 s, 50 % overlap), bands δ 1–4, θ 4–8, α 8–13, β 13–30 Hz,
// total 1–30 Hz, PDR search 7–14 Hz on O1+O2, permutation entropy m=3, τ=1,
// Pearson connectivity summaries.
import { welch, bandPower, permutationEntropy3, pearson } from './dsp';
import { CHANNELS, REGIONS, type Channel } from './eeg';

export const EPS = 1e-10;
export type ICS = {
  rDelta: number; rTheta: number; rAlpha: number; rBeta: number;
  gsi: number; rsiF: number; rsiT: number; rsiO: number;
  pdr: number; asym: number; pe: number; meanAbsR: number; sdStrength: number;
};
export type ICSDetail = ICS & {
  f: Float64Array;            // frequency grid
  psdOcc: Float64Array;       // mean O1/O2 PSD
  psdMean: Float64Array;      // mean PSD over channels
  R: number[][];              // 19×19 correlation matrix
  strengths: number[];
};

export const FEATURES: { key: keyof ICS; name: string; family: 'Spectral slowing' | 'Posterior rhythm' | 'Complexity' | 'Synchrony'; eq: string; unit?: string; digits: number }[] = [
  { key: 'rDelta', name: 'Relative δ power', family: 'Spectral slowing', eq: 'r_δ = mean_c P_c,δ / (P_c,total + ε)', digits: 3 },
  { key: 'rTheta', name: 'Relative θ power', family: 'Spectral slowing', eq: 'r_θ = mean_c P_c,θ / (P_c,total + ε)', digits: 3 },
  { key: 'rAlpha', name: 'Relative α power', family: 'Spectral slowing', eq: 'r_α = mean_c P_c,α / (P_c,total + ε)', digits: 3 },
  { key: 'rBeta', name: 'Relative β power', family: 'Spectral slowing', eq: 'r_β = mean_c P_c,β / (P_c,total + ε)', digits: 3 },
  { key: 'gsi', name: 'Global slowing index', family: 'Spectral slowing', eq: 'GSI = mean_c (P_δ + P_θ) / (P_α + P_β + ε)', digits: 2 },
  { key: 'rsiF', name: 'Frontal slowing index', family: 'Spectral slowing', eq: 'RSI over Fp1, Fp2, F3, Fz, F4, F7, F8', digits: 2 },
  { key: 'rsiT', name: 'Temporal slowing index', family: 'Spectral slowing', eq: 'RSI over T7, T8, P7, P8', digits: 2 },
  { key: 'rsiO', name: 'Occipital slowing index', family: 'Spectral slowing', eq: 'RSI over O1, O2', digits: 2 },
  { key: 'pdr', name: 'Occipital peak (PDR proxy)', family: 'Posterior rhythm', eq: 'argmax over 7–14 Hz of S_O1 + S_O2', unit: 'Hz', digits: 2 },
  { key: 'asym', name: 'Occipital α asymmetry', family: 'Posterior rhythm', eq: '(P_O1,α − P_O2,α) / (P_O1,α + P_O2,α + ε)', digits: 3 },
  { key: 'pe', name: 'Permutation entropy', family: 'Complexity', eq: 'H = −Σ p(π) ln p(π) / ln 3!, m = 3, τ = 1', digits: 3 },
  { key: 'meanAbsR', name: 'Mean |correlation|', family: 'Synchrony', eq: '|R̄| = 2/(C(C−1)) Σ_{i<j} |R_ij|', digits: 3 },
  { key: 'sdStrength', name: 'Node-strength SD', family: 'Synchrony', eq: 'σ_s, s_c = Σ_{j≠c} |R_cj|', digits: 3 },
];

export function computeICS(x: Float64Array[], fs = 125): ICSDetail {
  const C = x.length, nper = Math.round(4 * fs);
  const spectra = x.map(ch => welch(ch, fs, nper));
  const f = spectra[0].f;
  const bands = spectra.map(({ psd }) => ({
    d: bandPower(f, psd, 1, 4), t: bandPower(f, psd, 4, 8), a: bandPower(f, psd, 8, 13), b: bandPower(f, psd, 13, 30), tot: bandPower(f, psd, 1, 30),
  }));
  const avg = (sel: (i: number) => number) => { let s = 0; for (let i = 0; i < C; i++) s += sel(i); return s / C; };
  const rDelta = avg(i => bands[i].d / (bands[i].tot + EPS));
  const rTheta = avg(i => bands[i].t / (bands[i].tot + EPS));
  const rAlpha = avg(i => bands[i].a / (bands[i].tot + EPS));
  const rBeta = avg(i => bands[i].b / (bands[i].tot + EPS));
  const slow = (i: number) => (bands[i].d + bands[i].t) / (bands[i].a + bands[i].b + EPS);
  const gsi = avg(slow);
  const idx = (ch: Channel) => CHANNELS.indexOf(ch);
  const rsi = (set: Channel[]) => set.reduce((s, ch) => s + slow(idx(ch)), 0) / set.length;
  const o1 = idx('O1'), o2 = idx('O2');
  const psdOcc = new Float64Array(f.length);
  for (let k = 0; k < f.length; k++) psdOcc[k] = (spectra[o1].psd[k] + spectra[o2].psd[k]) / 2;
  let pdr = 7, best = -Infinity;
  for (let k = 0; k < f.length; k++) if (f[k] >= 7 && f[k] <= 14 && psdOcc[k] > best) { best = psdOcc[k]; pdr = f[k]; }
  const asym = (bands[o1].a - bands[o2].a) / (bands[o1].a + bands[o2].a + EPS);
  const pe = avg(i => permutationEntropy3(x[i], 1));
  const R: number[][] = Array.from({ length: C }, () => new Array(C).fill(1));
  for (let i = 0; i < C; i++) for (let j = i + 1; j < C; j++) { const r = pearson(x[i], x[j]); R[i][j] = R[j][i] = r; }
  let sumAbs = 0; for (let i = 0; i < C; i++) for (let j = i + 1; j < C; j++) sumAbs += Math.abs(R[i][j]);
  const meanAbsR = (2 * sumAbs) / (C * (C - 1));
  const strengths = R.map((row, i) => row.reduce((s, v, j) => s + (j === i ? 0 : Math.abs(v)), 0));
  const ms = strengths.reduce((a, b) => a + b, 0) / C;
  const sdStrength = Math.sqrt(strengths.reduce((s, v) => s + (v - ms) ** 2, 0) / C);
  const psdMean = new Float64Array(f.length);
  for (let k = 0; k < f.length; k++) { let s = 0; for (let i = 0; i < C; i++) s += spectra[i].psd[k]; psdMean[k] = s / C; }
  return {
    rDelta, rTheta, rAlpha, rBeta, gsi,
    rsiF: rsi(REGIONS.frontal), rsiT: rsi(REGIONS.temporal), rsiO: rsi(REGIONS.occipital),
    pdr, asym, pe, meanAbsR, sdStrength, f, psdOcc, psdMean, R, strengths,
  };
}

/**
 * Epoch-level |Cohen's d| per feature, read from the published effect-size figure
 * (Fig. 6, JNE 2026). Values are digitised to ≈ ±0.01; their means reproduce the
 * published mean |d| (IHBAS 0.162, MAX 0.143).
 */
export const EFFECT_SIZE: Record<keyof ICS, [number, number]> = {
  rDelta: [0.259, 0.194], rTheta: [0.456, 0.29], rAlpha: [0.091, 0.097], rBeta: [0.089, 0.019],
  gsi: [0.07, 0.014], rsiF: [0.069, 0.039], rsiT: [0.081, 0.017], rsiO: [0.029, 0.051],
  pdr: [0.432, 0.414], asym: [0.038, 0.034], pe: [0.329, 0.481], meanAbsR: [0.069, 0.008], sdStrength: [0.086, 0.19],
};
