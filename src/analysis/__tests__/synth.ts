/** Синтетические сигналы для тестов. */
export const SR = 16000;

export function silence(sec: number, noise = 0): Float32Array {
  const out = new Float32Array(Math.round(sec * SR));
  if (noise > 0) {
    let seed = 12345;
    for (let i = 0; i < out.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      out[i] = ((seed / 0x7fffffff) * 2 - 1) * noise;
    }
  }
  return out;
}

/** Чистый тон (модель тянущегося «э-э»). */
export function tone(freq: number, sec: number, amp = 0.3, harmonics = true): Float32Array {
  const out = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    let v = Math.sin(2 * Math.PI * freq * t);
    if (harmonics) v += 0.5 * Math.sin(2 * Math.PI * 2 * freq * t) + 0.3 * Math.sin(2 * Math.PI * 3 * freq * t);
    out[i] = (amp * v) / (harmonics ? 1.8 : 1);
  }
  return out;
}

/**
 * Похоже на речь: слоги ~5 в секунду (громкость то растёт, то падает почти до нуля),
 * тон гуляет в пределах ±spreadSt полутонов.
 */
export function speechLike(sec: number, opts: { f0?: number; spreadSt?: number; amp?: number; syllHz?: number } = {}): Float32Array {
  const f0 = opts.f0 ?? 140;
  const spread = opts.spreadSt ?? 4;
  const amp = opts.amp ?? 0.3;
  const syll = opts.syllHz ?? 5;
  const out = new Float32Array(Math.round(sec * SR));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const st = spread * Math.sin(2 * Math.PI * 0.7 * t) + 0.5 * spread * Math.sin(2 * Math.PI * 1.9 * t + 1);
    const f = f0 * Math.pow(2, st / 12);
    phase += (2 * Math.PI * f) / SR;
    const env = 0.15 + 0.85 * Math.max(0, Math.sin(Math.PI * syll * t)) ** 2;
    const v = Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase);
    out[i] = (amp * env * v) / 1.8;
  }
  return out;
}

export function concat(...parts: Float32Array[]): Float32Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Слова расшифровки из строки: равномерно раскладываем по отрезку [start, end]. */
export function wordsIn(text: string, start: number, end: number) {
  const ws = text.split(/\s+/).filter(Boolean);
  const step = (end - start) / ws.length;
  return ws.map((w, i) => ({ word: w, start: start + i * step, end: start + (i + 1) * step - 0.02, conf: 1 }));
}

/** Гласный «э»: гармоники основного тона с усилением около формант 500 и 1700 Гц. */
export function vowelE(f0: number, sec: number, amp = 0.3): Float32Array {
  const out = new Float32Array(Math.round(sec * SR));
  const gains: number[] = [];
  for (let k = 1; k * f0 < 3500; k++) {
    const f = k * f0;
    gains.push(Math.exp(-(((f - 500) / 150) ** 2)) + 0.6 * Math.exp(-(((f - 1700) / 200) ** 2)) + 0.05);
  }
  const norm = gains.reduce((a, b) => a + b, 0);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    let v = 0;
    for (let k = 0; k < gains.length; k++) v += gains[k] * Math.sin(2 * Math.PI * (k + 1) * f0 * t);
    out[i] = (amp * v) / norm * 2;
  }
  return out;
}
