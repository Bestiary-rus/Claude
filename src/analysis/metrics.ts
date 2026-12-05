/** Подоценки метрик 0..100 и уровни (норма / внимание / плохо). Все формулы — здесь. */
import type { Level } from './types';

export const WEIGHTS = {
  tempo: 25,
  fillers: 25,
  pauses: 15,
  expressiveness: 15,
  volume: 10,
  time: 10,
} as const;

export const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const lerp = (x: number, x0: number, x1: number, y0: number, y1: number) =>
  x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);

export function levelFromScore(s: number | null): Level {
  if (s === null) return 'na';
  if (s >= 80) return 'good';
  if (s >= 55) return 'warn';
  return 'bad';
}

/** Темп: в зелёной зоне — 100, за каждое слово/мин за её пределами −2,5. */
export function tempoScore(wpm: number, min: number, max: number): number {
  if (wpm >= min && wpm <= max) return 100;
  const dist = wpm < min ? min - wpm : wpm - max;
  return clamp(100 - 2.5 * dist);
}
export function tempoLevel(wpm: number, min: number, max: number): Level {
  if (wpm >= min && wpm <= max) return 'good';
  const dist = wpm < min ? min - wpm : wpm - max;
  return dist <= 15 ? 'warn' : 'bad';
}

/** Паузы: −20 за каждое зависание в минуту, −8 за каждую паузу посреди фразы в минуту. */
export function pausesScore(hangsPerMin: number, midPerMin: number, noPausesLongTalk: boolean): number {
  let s = 100 - 20 * hangsPerMin - 8 * midPerMin;
  if (noPausesLongTalk) s = Math.min(s, 60);
  return clamp(s);
}

/** Паразиты: −10 за каждый паразит на 100 слов. */
export function fillersScore(per100: number): number {
  return clamp(100 - 10 * per100);
}

/** Выразительность: 70 % — разброс тона (1 → 3,5 полутона = 0 → 100), 30 % — разброс громкости (2 → 6 дБ). */
export function expressivenessScore(pitchStdSt: number, loudStdDb: number): { score: number; pitch: number; loud: number } {
  const pitch = clamp(lerp(pitchStdSt, 1, 3.5, 0, 100));
  const loud = clamp(lerp(loudStdDb, 2, 6, 0, 100));
  return { score: 0.7 * pitch + 0.3 * loud, pitch, loud };
}

/** Громкость: на 8 дБ громче порога «тихо» и выше — 100, на пороге — 50, на 7 дБ тише порога — 0. */
export function volumeScore(meanDb: number, quietDb: number): number {
  if (meanDb >= quietDb + 8) return 100;
  if (meanDb >= quietDb) return lerp(meanDb, quietDb, quietDb + 8, 50, 100);
  return clamp(lerp(meanDb, quietDb - 7, quietDb, 0, 50));
}

/** Время: отклонение до 10 % — 100, дальше линейно до 0 при 50 %. */
export function timeScore(deviation: number): number {
  const d = Math.abs(deviation);
  if (d <= 0.1) return 100;
  return clamp(lerp(d, 0.1, 0.5, 100, 0));
}
export function timeLevel(deviation: number): Level {
  const d = Math.abs(deviation);
  return d <= 0.1 ? 'good' : d <= 0.25 ? 'warn' : 'bad';
}

/** Итог: взвешенное среднее доступных подоценок (веса недоступных метрик перераспределяются). */
export function totalScore(terms: { score: number | null; weight: number }[]): number {
  let sw = 0;
  let s = 0;
  for (const t of terms) {
    if (t.score === null) continue;
    s += t.score * t.weight;
    sw += t.weight;
  }
  return sw > 0 ? Math.round(s / sw) : 0;
}
