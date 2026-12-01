// Small, dependency-free signal-processing toolkit used by the live figures.
// Everything here is deterministic (seeded) so a demonstration looks the same
// every time it is presented.

export const TAU = Math.PI * 2;
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };

/* ----------------------------------------------------------------- random */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gaussian(r: () => number) {
  let u = 0, v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}

/* ------------------------------------------------------------- statistics */
export const mean = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; return s / Math.max(1, x.length); };
export function std(x: ArrayLike<number>, ddof = 0) {
  const m = mean(x); let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
  return Math.sqrt(s / Math.max(1, x.length - ddof));
}
export const rms = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); };
export const power = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return s / Math.max(1, x.length); };
export function quantile(x: ArrayLike<number>, q: number) {
  // numpy's default 'linear' interpolation
  const a = Array.from(x).sort((p, r) => p - r);
  if (!a.length) return NaN;
  const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
export function pearson(a: ArrayLike<number>, b: ArrayLike<number>) {
  const ma = mean(a), mb = mean(b); let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return sab / Math.sqrt(saa * sbb || 1);
}
// Abramowitz–Stegun erf; accurate to ~1.5e-7.
export function erf(x: number) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
export const normPdf = (z: number) => Math.exp(-z * z / 2) / Math.sqrt(TAU);
// Acklam's inverse-normal approximation (|rel. error| < 1.2e-9).
export function normInv(p: number) {
  p = clamp(p, 1e-12, 1 - 1e-12);
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* -------------------------------------------------------------------- FFT */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TAU / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k], ai = im[i + k];
        const br = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const bi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ar + br; im[i + k] = ai + bi;
        re[i + k + len / 2] = ar - br; im[i + k + len / 2] = ai - bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
export function ifft(re: Float64Array, im: Float64Array) {
  for (let i = 0; i < im.length; i++) im[i] = -im[i];
  fft(re, im);
  const n = re.length;
  for (let i = 0; i < n; i++) { re[i] /= n; im[i] = -im[i] / n; }
}
export const nextPow2 = (n: number) => 1 << Math.ceil(Math.log2(Math.max(2, n)));

/** One-sided amplitude spectrum (Hann window), returns µV-scale magnitudes. */
export function amplitudeSpectrum(x: ArrayLike<number>, fs: number) {
  const n = nextPow2(x.length), re = new Float64Array(n), im = new Float64Array(n);
  const m = mean(x); let wsum = 0;
  for (let i = 0; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos(TAU * i / (x.length - 1)); wsum += w; re[i] = (x[i] - m) * w; }
  fft(re, im);
  const half = n / 2, mag = new Float64Array(half + 1), f = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) { mag[k] = 2 * Math.hypot(re[k], im[k]) / wsum; f[k] = k * fs / n; }
  return { f, mag };
}

/** Zero-phase filtering in the frequency domain with an arbitrary real gain H(f). */
export function fftFilter(x: ArrayLike<number>, fs: number, gain: (f: number) => number, padMode: 'reflect' | 'zero' = 'reflect') {
  const len = x.length, pad = padMode === 'reflect' ? Math.min(len - 1, Math.round(len / 2)) : 0;
  const total = len + 2 * pad, n = nextPow2(total);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < total; i++) {
    let j = i - pad;
    if (j < 0) j = -j; else if (j >= len) j = 2 * (len - 1) - j;
    re[i] = x[j];
  }
  fft(re, im);
  for (let k = 0; k < n; k++) {
    const f = (k <= n / 2 ? k : n - k) * fs / n;
    const g = gain(f); re[k] *= g; im[k] *= g;
  }
  ifft(re, im);
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = re[i + pad];
  return out;
}
/** Butterworth magnitude responses (applied zero-phase, i.e. squared like filtfilt). */
export const butterHP = (fc: number, order = 4) => (f: number) => f <= 0 ? 0 : 1 / (1 + Math.pow(fc / f, 2 * order));
export const butterLP = (fc: number, order = 4) => (f: number) => 1 / (1 + Math.pow(f / fc, 2 * order));
export const bandGauss = (fc: number, sigma: number) => (f: number) => Math.exp(-((f - fc) ** 2) / (2 * sigma * sigma));

/* ------------------------------------------------------------------ Welch */
const dftCache = new Map<number, { cos: Float64Array; sin: Float64Array }>();
function dftTables(n: number) {
  let t = dftCache.get(n);
  if (!t) {
    const half = Math.floor(n / 2) + 1, cos = new Float64Array(half * n), sin = new Float64Array(half * n);
    for (let k = 0; k < half; k++) for (let j = 0; j < n; j++) { const a = TAU * k * j / n; cos[k * n + j] = Math.cos(a); sin[k * n + j] = Math.sin(a); }
    t = { cos, sin }; dftCache.set(n, t);
  }
  return t;
}
/**
 * Welch PSD matching scipy.signal.welch(x, fs, window='hann', nperseg, noverlap=nperseg/2,
 * detrend='constant', scaling='density'). Exact DFT, so non-power-of-two segment
 * lengths keep the 1/(nperseg/fs) frequency resolution (0.25 Hz for 4 s windows).
 */
export function welch(x: ArrayLike<number>, fs: number, nperseg: number) {
  nperseg = Math.min(nperseg, x.length);
  const step = Math.floor(nperseg / 2), half = Math.floor(nperseg / 2) + 1;
  const w = new Float64Array(nperseg); let u = 0;
  for (let i = 0; i < nperseg; i++) { w[i] = 0.5 - 0.5 * Math.cos(TAU * i / nperseg); u += w[i] * w[i]; } // periodic Hann (scipy default)
  const { cos, sin } = dftTables(nperseg);
  const psd = new Float64Array(half), seg = new Float64Array(nperseg);
  let count = 0;
  for (let start = 0; start + nperseg <= x.length; start += step) {
    let m = 0; for (let i = 0; i < nperseg; i++) m += x[start + i]; m /= nperseg;
    for (let i = 0; i < nperseg; i++) seg[i] = (x[start + i] - m) * w[i];
    for (let k = 0; k < half; k++) {
      let re = 0, im = 0; const o = k * nperseg;
      for (let j = 0; j < nperseg; j++) { re += seg[j] * cos[o + j]; im -= seg[j] * sin[o + j]; }
      let p = (re * re + im * im) / (fs * u);
      if (k > 0 && !(nperseg % 2 === 0 && k === half - 1)) p *= 2;
      psd[k] += p;
    }
    count++;
  }
  const f = new Float64Array(half);
  for (let k = 0; k < half; k++) { psd[k] /= Math.max(1, count); f[k] = k * fs / nperseg; }
  return { f, psd };
}
/** Trapezoidal integral of the PSD over [lo, hi). */
export function bandPower(f: ArrayLike<number>, psd: ArrayLike<number>, lo: number, hi: number) {
  let s = 0;
  for (let k = 1; k < f.length; k++) {
    const a = f[k - 1], b = f[k];
    if (a >= lo && b <= hi) s += (psd[k - 1] + psd[k]) * (b - a) / 2;
  }
  return s;
}

/* ----------------------------------------------------- permutation entropy */
/** Normalised permutation entropy, m = 3, tau = 1 (Bandt & Pompe, 2002). */
export function permutationEntropy3(x: ArrayLike<number>, tau = 1) {
  const counts = new Float64Array(6); let n = 0;
  for (let i = 0; i + 2 * tau < x.length; i++) {
    const a = x[i], b = x[i + tau], c = x[i + 2 * tau];
    let k: number;
    if (a <= b) k = b <= c ? 0 : a <= c ? 1 : 2; else k = a <= c ? 3 : b <= c ? 4 : 5;
    counts[k]++; n++;
  }
  let h = 0;
  for (const c of counts) if (c > 0) { const p = c / n; h -= p * Math.log(p); }
  return h / Math.log(6);
}

/* ---------------------------------------------------------------- scales */
export function linScale(d0: number, d1: number, r0: number, r1: number) {
  const k = (r1 - r0) / ((d1 - d0) || 1);
  const s = (v: number) => r0 + (v - d0) * k;
  s.invert = (p: number) => d0 + (p - r0) / k;
  return s;
}
export function logScale(d0: number, d1: number, r0: number, r1: number) {
  const l0 = Math.log10(d0), l1 = Math.log10(d1), k = (r1 - r0) / (l1 - l0);
  const s = (v: number) => r0 + (Math.log10(Math.max(v, 1e-12)) - l0) * k;
  s.invert = (p: number) => Math.pow(10, l0 + (p - r0) / k);
  return s;
}
export function niceTicks(lo: number, hi: number, count = 5) {
  const span = hi - lo, step0 = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(step0))), err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}
export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export const fmtCompact = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : n % 1000 === 0 ? 0 : 1) + 'k' : String(Math.round(n));
