/** Низкоуровневые признаки сигнала: громкость по кадрам и высота тона (YIN). */

export const FRAME_HOP = 0.01; // 10 мс
export const FRAME_WIN = 0.025; // 25 мс
export const PITCH_HOP = 0.02; // 20 мс
export const PITCH_MIN_HZ = 70;
export const PITCH_MAX_HZ = 400;
export const SILENCE_DB = -100;

/** Громкость по кадрам (дБ от полной шкалы, RMS). */
export function computeDb(pcm: Float32Array, sampleRate: number, hop = FRAME_HOP, win = FRAME_WIN): Float32Array {
  const hopN = Math.max(1, Math.round(hop * sampleRate));
  const winN = Math.max(1, Math.round(win * sampleRate));
  const n = Math.max(0, Math.floor((pcm.length - winN) / hopN) + 1);
  const out = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const off = f * hopN;
    let sum = 0;
    for (let i = 0; i < winN; i++) {
      const v = pcm[off + i];
      sum += v * v;
    }
    const rms = Math.sqrt(sum / winN);
    out[f] = rms > 1e-5 ? 20 * Math.log10(rms) : SILENCE_DB;
  }
  return out;
}

/** Грубое понижение частоты дискретизации усреднением (достаточно для поиска тона). */
export function decimate(pcm: Float32Array, factor: number): Float32Array {
  if (factor <= 1) return pcm;
  const n = Math.floor(pcm.length / factor);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const off = i * factor;
    for (let k = 0; k < factor; k++) s += pcm[off + k];
    out[i] = s / factor;
  }
  return out;
}

/**
 * Оценка основного тона алгоритмом YIN на одном окне.
 * Возвращает частоту в Гц или 0, если тона нет.
 */
export function yin(buf: Float32Array, offset: number, size: number, sampleRate: number, diff: Float32Array, threshold = 0.15): number {
  const tauMin = Math.max(2, Math.floor(sampleRate / PITCH_MAX_HZ));
  const tauMax = Math.min(Math.floor(size / 2), Math.ceil(sampleRate / PITCH_MIN_HZ));
  if (tauMax <= tauMin + 1) return 0;
  const W = size - tauMax;
  // разностная функция
  diff[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) {
      const d = buf[offset + i] - buf[offset + i + tau];
      s += d * d;
    }
    running += s;
    // кумулятивная нормированная разность
    diff[tau] = running > 0 ? (s * tau) / running : 1;
  }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (diff[t] < threshold) {
      while (t + 1 <= tauMax && diff[t + 1] < diff[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return 0;
  // параболическая интерполяция
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = diff[tau - 1];
    const b = diff[tau];
    const c = diff[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  const f = sampleRate / better;
  return f >= PITCH_MIN_HZ && f <= PITCH_MAX_HZ ? f : 0;
}

/**
 * Высота тона по кадрам с шагом PITCH_HOP.
 * Тон ищется только там, где громкость кадра выше gateDb (экономим время на тишине).
 */
export function computePitch(
  pcm: Float32Array,
  sampleRate: number,
  db: Float32Array,
  gateDb: number,
  dbHop = FRAME_HOP,
): Float32Array {
  const factor = Math.max(1, Math.floor(sampleRate / 8000));
  const x = decimate(pcm, factor);
  const sr = sampleRate / factor;
  const size = Math.round(0.04 * sr); // окно 40 мс
  const hopN = Math.round(PITCH_HOP * sr);
  const n = Math.max(0, Math.floor((x.length - size) / hopN) + 1);
  const out = new Float32Array(n);
  const diff = new Float32Array(size);
  for (let f = 0; f < n; f++) {
    const tCenter = (f * hopN + size / 2) / sr;
    const di = Math.min(db.length - 1, Math.max(0, Math.round(tCenter / dbHop)));
    if (db.length === 0 || db[di] < gateDb) continue;
    out[f] = yin(x, f * hopN, size, sr, diff);
  }
  return out;
}

/** Перевод частоты в полутоны относительно опорной. */
export function semitones(f: number, ref: number): number {
  return 12 * Math.log2(f / ref);
}

export function median(values: ArrayLike<number>): number {
  const a = Array.from(values).sort((p, q) => p - q);
  if (a.length === 0) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function percentile(values: ArrayLike<number>, p: number): number {
  const a = Array.from(values).sort((x, y) => x - y);
  if (a.length === 0) return NaN;
  const idx = Math.min(a.length - 1, Math.max(0, Math.round((p / 100) * (a.length - 1))));
  return a[idx];
}

export function std(values: ArrayLike<number>): number {
  const n = values.length;
  if (n < 2) return 0;
  let m = 0;
  for (let i = 0; i < n; i++) m += values[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (values[i] - m) ** 2;
  return Math.sqrt(s / (n - 1));
}
