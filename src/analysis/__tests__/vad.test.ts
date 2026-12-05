import { describe, expect, it } from 'vitest';
import { computeDb, FRAME_HOP } from '../features';
import { silenceGaps, speechSegments, speechThreshold } from '../vad';
import { concat, silence, speechLike, SR, tone } from './synth';

describe('VAD', () => {
  it('одна тишина — речи нет', () => {
    const db = computeDb(silence(3, 0.0005), SR);
    expect(speechSegments(db, FRAME_HOP, speechThreshold(db))).toHaveLength(0);
  });

  it('речь — тишина 1 с — речь: одна пауза ~1 с', () => {
    const x = concat(silence(0.5, 0.001), tone(150, 2), silence(1, 0.001), tone(150, 2), silence(0.5, 0.001));
    const db = computeDb(x, SR);
    const segs = speechSegments(db, FRAME_HOP, speechThreshold(db));
    expect(segs).toHaveLength(2);
    const gaps = silenceGaps(segs, 0.4);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].end - gaps[0].start).toBeCloseTo(1, 1);
    expect(gaps[0].start).toBeCloseTo(2.5, 1);
  });

  it('короткая тишина 0,3 с паузой не считается', () => {
    const x = concat(tone(150, 1), silence(0.3), tone(150, 1));
    const db = computeDb(x, SR);
    const segs = speechSegments(db, FRAME_HOP, speechThreshold(db));
    expect(silenceGaps(segs, 0.4)).toHaveLength(0);
  });

  it('провалы громкости между слогами не рвут речь', () => {
    const x = concat(silence(0.5), speechLike(3), silence(0.5));
    const db = computeDb(x, SR);
    const segs = speechSegments(db, FRAME_HOP, speechThreshold(db));
    expect(silenceGaps(segs, 0.4)).toHaveLength(0);
  });

  it('тишина под словом расшифровки — не пауза', () => {
    const x = concat(tone(150, 1), silence(0.8), tone(150, 1));
    const db = computeDb(x, SR);
    const segs = speechSegments(db, FRAME_HOP, speechThreshold(db));
    expect(silenceGaps(segs, 0.4, [{ word: 'тихо', start: 1.0, end: 1.8 }])).toHaveLength(0);
  });
});
