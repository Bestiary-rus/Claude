/** Шкала времени: локальный темп и громкость по скользящему окну + отметки событий. */
import type { FillerHit, Pause, TimelineMarker, TimelinePoint, Word } from './types';

export const TL_WINDOW = 10;
export const TL_STEP = 2.5;

export function buildTimeline(
  duration: number,
  words: Word[],
  pauses: Pause[],
  fillers: FillerHit[],
  db: Float32Array,
  dbHop: number,
  speechOnDb: number,
  tempoMin: number,
  tempoMax: number,
): { windowSec: number; points: TimelinePoint[]; markers: TimelineMarker[] } {
  const points: TimelinePoint[] = [];
  const first = words.length ? words[0].start : 0;
  const last = words.length ? words[words.length - 1].end : 0;
  for (let c = TL_WINDOW / 2; c <= Math.max(TL_WINDOW / 2, duration - TL_WINDOW / 4); c += TL_STEP) {
    const a = c - TL_WINDOW / 2;
    const b = c + TL_WINDOW / 2;
    let wpm: number | null = null;
    if (words.length) {
      const sa = Math.max(a, first);
      const sb = Math.min(b, last);
      let speech = Math.max(0, sb - sa);
      for (const p of pauses) speech -= Math.max(0, Math.min(p.end, sb) - Math.max(p.start, sa));
      const n = words.filter((w) => {
        const m = (w.start + w.end) / 2;
        return m >= a && m < b;
      }).length;
      if (speech >= 2) wpm = Math.round((n / speech) * 60);
    }
    let sum = 0;
    let cnt = 0;
    for (let i = Math.max(0, Math.floor(a / dbHop)); i < Math.min(db.length, Math.ceil(b / dbHop)); i++) {
      if (db[i] >= speechOnDb) {
        sum += db[i];
        cnt++;
      }
    }
    points.push({ t: c, wpm, db: cnt > 20 ? sum / cnt : null });
  }

  const markers: TimelineMarker[] = [];
  for (const p of pauses) {
    const dur = p.end - p.start;
    if (p.hang) markers.push({ t: p.start, dur, kind: 'hang', label: `Зависание ${dur.toFixed(1)} с` });
    else if (p.position === 'mid') markers.push({ t: p.start, dur, kind: 'mid-pause', label: `Пауза посреди фразы ${dur.toFixed(1)} с` });
    else markers.push({ t: p.start, dur, kind: 'end-pause', label: `Пауза ${dur.toFixed(1)} с` });
  }
  for (const f of fillers) markers.push({ t: f.start, dur: f.end - f.start, kind: 'filler', label: `«${f.phrase}»` });

  // участки слишком быстрой/медленной речи (с запасом 10 %)
  let run: { kind: 'fast' | 'slow'; a: number; b: number } | null = null;
  const flush = () => {
    if (run && run.b - run.a >= TL_STEP) {
      markers.push({
        t: run.a,
        dur: run.b - run.a,
        kind: run.kind,
        label: run.kind === 'fast' ? 'Ускорение' : 'Замедление',
      });
    }
    run = null;
  };
  for (const p of points) {
    const kind = p.wpm === null ? null : p.wpm > tempoMax * 1.1 ? 'fast' : p.wpm < tempoMin * 0.9 ? 'slow' : null;
    const a = p.t - TL_STEP / 2;
    const b = p.t + TL_STEP / 2;
    if (kind && run && run.kind === kind) run.b = b;
    else {
      flush();
      if (kind) run = { kind, a, b };
    }
  }
  flush();
  markers.sort((x, y) => x.t - y.t);
  return { windowSec: TL_WINDOW, points, markers };
}
