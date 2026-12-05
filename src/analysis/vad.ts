/** Определение речи и тишины по громкости кадров (VAD). */
import { percentile, SILENCE_DB } from './features';
import type { Segment, Word } from './types';

/** Абсолютный порог: всё, что тише, — точно тишина, даже если вся запись тихая. */
export const ABS_SILENCE_DB = -62;

export interface Threshold {
  noiseDb: number;
  peakDb: number;
  /** Порог «речь есть». */
  onDb: number;
  /** Порог «речь закончилась» (гистерезис). */
  offDb: number;
}

export function speechThreshold(db: Float32Array): Threshold {
  const valid = Array.from(db).filter((v) => v > SILENCE_DB);
  if (valid.length === 0) return { noiseDb: SILENCE_DB, peakDb: SILENCE_DB, onDb: 0, offDb: 0 };
  const noise = percentile(valid, 10);
  const peak = percentile(valid, 95);
  const range = peak - noise;
  let onDb: number;
  let offDb: number;
  if (range < 8) {
    // нет контраста: либо одна тишина, либо сплошной звук
    onDb = offDb = peak < ABS_SILENCE_DB ? 0 : noise - 1;
  } else {
    onDb = Math.max(ABS_SILENCE_DB, noise + 0.4 * range);
    offDb = Math.max(ABS_SILENCE_DB - 3, noise + 0.3 * range);
  }
  return { noiseDb: noise, peakDb: peak, onDb, offDb };
}

/**
 * Отрезки речи. Короткие провалы (< bridgeSec, например смычка перед «п», «т»)
 * склеиваются, короткие всплески (< minSpeechSec, щелчки) отбрасываются.
 */
export function speechSegments(
  db: Float32Array,
  hop: number,
  th: Threshold,
  bridgeSec = 0.15,
  minSpeechSec = 0.08,
): Segment[] {
  const raw: Segment[] = [];
  let inSpeech = false;
  let start = 0;
  for (let i = 0; i < db.length; i++) {
    const v = db[i];
    if (!inSpeech && v >= th.onDb && th.onDb < 0) {
      inSpeech = true;
      start = i;
    } else if (inSpeech && v < th.offDb) {
      inSpeech = false;
      raw.push({ start: start * hop, end: i * hop });
    }
  }
  if (inSpeech) raw.push({ start: start * hop, end: db.length * hop });

  const merged: Segment[] = [];
  for (const s of raw) {
    const last = merged[merged.length - 1];
    if (last && s.start - last.end < bridgeSec) last.end = s.end;
    else merged.push({ ...s });
  }
  return merged.filter((s) => s.end - s.start >= minSpeechSec);
}

/**
 * Промежутки тишины между отрезками речи длиной от minSec.
 * Тишина до первого и после последнего слова паузой не считается.
 * Если слово расшифровки накрывает «тишину» больше чем наполовину — это не пауза
 * (тихий звук, который VAD не услышал).
 */
export function silenceGaps(segments: Segment[], minSec: number, words: Word[] = []): Segment[] {
  const gaps: Segment[] = [];
  for (let i = 1; i < segments.length; i++) {
    const g = { start: segments[i - 1].end, end: segments[i].start };
    if (g.end - g.start < minSec) continue;
    const covered = words.reduce((acc, w) => acc + Math.max(0, Math.min(w.end, g.end) - Math.max(w.start, g.start)), 0);
    if (covered > (g.end - g.start) / 2) continue;
    gaps.push(g);
  }
  return gaps;
}

export function totalDuration(segs: Segment[]): number {
  return segs.reduce((a, s) => a + (s.end - s.start), 0);
}
