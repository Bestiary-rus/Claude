/**
 * «Э-э» и «м-м» по звуку: распознавание их часто выбрасывает.
 * Признак: тянущийся звонкий звук (тон почти не меняется, громкость ровная)
 * дольше minSec, на месте которого в расшифровке нет обычного слова.
 */
import { PITCH_HOP, semitones, median, std } from './features';
import { hesitationKind } from './fillers';
import type { FillerHit, Segment, Word } from './types';

export interface HesitationOptions {
  minSec: number;
  /** Допустимый разброс тона внутри звука, полутоны. */
  maxPitchStdSt: number;
  /** Допустимый разброс громкости, дБ. */
  maxDbStd: number;
  /** Каким текстом подписывать: из списка пользователя (если пункта нет — не ищем). */
  labelE: string | null;
  labelM: string | null;
}

export const DEFAULT_HES: Omit<HesitationOptions, 'labelE' | 'labelM'> = {
  minSec: 0.35,
  maxPitchStdSt: 0.9,
  maxDbStd: 4,
};

/** Отношение энергии первой разности к энергии сигнала: у «м» (носовой) оно очень мало. */
export function brightness(pcm: Float32Array, sampleRate: number, seg: Segment): number {
  const a = Math.max(1, Math.floor(seg.start * sampleRate));
  const b = Math.min(pcm.length, Math.floor(seg.end * sampleRate));
  let e = 0;
  let d = 0;
  for (let i = a; i < b; i++) {
    e += pcm[i] * pcm[i];
    const df = pcm[i] - pcm[i - 1];
    d += df * df;
  }
  return e > 0 ? d / e : 0;
}

export function findSoundHesitations(
  pcm: Float32Array,
  sampleRate: number,
  pitch: Float32Array,
  db: Float32Array,
  dbHop: number,
  words: Word[],
  opts: HesitationOptions,
): FillerHit[] {
  if (!opts.labelE && !opts.labelM) return [];
  const runs: Segment[] = [];
  let s = -1;
  let gap = 0;
  for (let i = 0; i <= pitch.length; i++) {
    const voiced = i < pitch.length && pitch[i] > 0;
    if (voiced) {
      if (s < 0) s = i;
      gap = 0;
    } else if (s >= 0) {
      gap++;
      if (gap > 1 || i === pitch.length) {
        const endIdx = i - gap + 1;
        runs.push({ start: s * PITCH_HOP, end: endIdx * PITCH_HOP });
        s = -1;
        gap = 0;
      }
    }
  }

  const hits: FillerHit[] = [];
  for (const r of runs) {
    if (r.end - r.start < opts.minSec) continue;
    const i0 = Math.round(r.start / PITCH_HOP);
    const i1 = Math.round(r.end / PITCH_HOP);
    const f: number[] = [];
    for (let i = i0; i < i1; i++) if (pitch[i] > 0) f.push(pitch[i]);
    if (f.length < 5) continue;
    const ref = median(f);
    const st = f.map((x) => semitones(x, ref));
    if (std(st) > opts.maxPitchStdSt) continue;
    const d0 = Math.round(r.start / dbHop);
    const d1 = Math.min(db.length, Math.round(r.end / dbHop));
    const dbs = Array.from(db.subarray(d0, d1));
    if (std(dbs) > opts.maxDbStd) continue;

    // Накрыт ли звук обычными словами?
    let covered = 0;
    let hesWord = false;
    for (const w of words) {
      const ov = Math.max(0, Math.min(w.end, r.end) - Math.max(w.start, r.start));
      if (ov <= 0) continue;
      if (hesitationKind(w.word)) hesWord = true;
      else covered += ov;
    }
    if (hesWord) continue; // уже найдено по тексту
    if (covered > 0.3 * (r.end - r.start)) continue;

    const kind = brightness(pcm, sampleRate, r) < 0.02 ? 'м' : 'э';
    const label = kind === 'м' ? opts.labelM ?? opts.labelE : opts.labelE ?? opts.labelM;
    if (!label) continue;
    hits.push({ phrase: label, start: r.start, end: r.end, wordIdx: [], source: 'sound' });
  }
  return hits;
}
