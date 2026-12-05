import { describe, expect, it } from 'vitest';
import { DEFAULT_ANALYSIS } from '../../config/defaults';
import { analyzeRecording } from '../analyze';
import { concat, silence, speechLike, SR, vowelE, wordsIn } from './synth';

describe('полный отчёт', () => {
  it('тишина — отчёт без падений, речь не найдена', () => {
    const r = analyzeRecording({ pcm: silence(5, 0.0003), sampleRate: SR, words: [], engine: 'none', targetSec: 60, settings: DEFAULT_ANALYSIS });
    expect(r.durationSec).toBeCloseTo(5);
    expect(r.raw.wpm).toBeNull();
    expect(r.pauses).toHaveLength(0);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.metrics.find((m) => m.key === 'volume')!.level).toBe('na');
  });

  it('речь с паузой, «э-э» и паразитами', () => {
    // 0–0.3 тишина, 0.3–6.3 речь, 6.3–7.3 пауза, 7.3–8.1 «э-э», 8.1–8.6 тишина, 8.6–14.6 речь, 14.6–15 тишина
    const pcm = concat(silence(0.3, 0.001), speechLike(6), silence(1, 0.001), vowelE(130, 0.8), silence(0.5, 0.001), speechLike(6), silence(0.4, 0.001));
    const words = [
      ...wordsIn('ну сегодня мы поговорим о том как типа улучшить продажи нашей компании в следующем году', 0.3, 6.3),
      ...wordsIn('вот первый шаг это анализ клиентов и короче их потребностей и ожиданий от продукта', 8.6, 14.6),
    ];
    const r = analyzeRecording({ pcm, sampleRate: SR, words, engine: 'test', targetSec: 15, settings: DEFAULT_ANALYSIS });

    // 29 слов за ~12 с чистой речи (паузы и «э-э» не считаются)
    expect(r.raw.wpm).toBeGreaterThan(135);
    expect(r.raw.wpm).toBeLessThan(160);
    const phrases = r.fillers.map((f) => f.phrase);
    expect(phrases).toEqual(expect.arrayContaining(['ну', 'типа', 'вот', 'короче', 'э-э']));
    expect(r.fillers.find((f) => f.phrase === 'э-э')!.source).toBe('sound');
    expect(r.pauses.length).toBeGreaterThanOrEqual(1);
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
    expect(r.scoreTerms.map((t) => t.key)).toEqual(expect.arrayContaining(['tempo', 'fillers', 'pauses', 'volume', 'time']));
    expect(r.tips.length).toBeGreaterThanOrEqual(1);
    expect(r.tips.length).toBeLessThanOrEqual(3);
    expect(r.timeline.points.length).toBeGreaterThan(0);
    expect(r.metrics.find((m) => m.key === 'time')!.level).toBe('good');
  });

  it('монотонная речь хуже живой по выразительности', () => {
    const live = analyzeRecording({ pcm: speechLike(8, { spreadSt: 4 }), sampleRate: SR, words: [], engine: 'none', targetSec: null, settings: DEFAULT_ANALYSIS });
    const flat = analyzeRecording({ pcm: speechLike(8, { spreadSt: 0.3 }), sampleRate: SR, words: [], engine: 'none', targetSec: null, settings: DEFAULT_ANALYSIS });
    expect(live.raw.pitchStdSt!).toBeGreaterThan(flat.raw.pitchStdSt! + 1.5);
    const e = (r: typeof live) => r.metrics.find((m) => m.key === 'expressiveness')!.score!;
    expect(e(live)).toBeGreaterThan(e(flat));
  });

  it('тихий голос даёт предупреждение', () => {
    const r = analyzeRecording({ pcm: concat(silence(0.5, 0.0001), speechLike(4, { amp: 0.01 }), silence(0.5, 0.0001)), sampleRate: SR, words: [], engine: 'none', targetSec: null, settings: DEFAULT_ANALYSIS });
    expect(r.metrics.find((m) => m.key === 'volume')!.level).toBe('bad');
  });
});
