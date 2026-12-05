import { describe, expect, it } from 'vitest';
import { computeDb, computePitch, FRAME_HOP } from '../features';
import { DEFAULT_HES, findSoundHesitations } from '../hesitations';
import { concat, silence, speechLike, SR, tone, vowelE } from './synth';

const opts = { ...DEFAULT_HES, labelE: 'э-э', labelM: 'м-м' };
function run(x: Float32Array, words: { word: string; start: number; end: number }[] = []) {
  const db = computeDb(x, SR);
  const p = computePitch(x, SR, db, -45);
  return findSoundHesitations(x, SR, p, db, FRAME_HOP, words, opts);
}

describe('«э-э» по звуку', () => {
  it('тянущийся ровный звук без слов — «э-э»', () => {
    const x = concat(silence(0.5), vowelE(130, 0.8), silence(0.5));
    const hits = run(x);
    expect(hits).toHaveLength(1);
    expect(hits[0].phrase).toBe('э-э');
    expect(hits[0].start).toBeCloseTo(0.5, 0);
    expect(hits[0].source).toBe('sound');
  });

  it('носовой звук (почти чистый низкий тон) — «м-м»', () => {
    const x = concat(silence(0.5), tone(120, 0.8, 0.3, false), silence(0.5));
    expect(run(x).map((h) => h.phrase)).toEqual(['м-м']);
  });

  it('короткий звук (0,2 с) — не «э-э»', () => {
    expect(run(concat(silence(0.5), vowelE(130, 0.2), silence(0.5)))).toHaveLength(0);
  });

  it('живая речь с интонацией — не «э-э»', () => {
    expect(run(concat(silence(0.3), speechLike(3), silence(0.3)))).toHaveLength(0);
  });

  it('если на месте звука распознано обычное слово — не «э-э»', () => {
    const x = concat(silence(0.5), vowelE(130, 0.8), silence(0.5));
    expect(run(x, [{ word: 'да', start: 0.5, end: 1.3 }])).toHaveLength(0);
  });

  it('если пункта нет в списке — не ищем', () => {
    const x = concat(silence(0.5), vowelE(130, 0.8), silence(0.5));
    const db = computeDb(x, SR);
    const p = computePitch(x, SR, db, -45);
    expect(findSoundHesitations(x, SR, p, db, FRAME_HOP, [], { ...DEFAULT_HES, labelE: null, labelM: null })).toHaveLength(0);
  });
});
