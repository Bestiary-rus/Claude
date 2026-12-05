import { describe, expect, it } from 'vitest';
import { expressivenessScore, fillersScore, pausesScore, tempoScore, timeScore, totalScore, volumeScore } from '../metrics';

describe('формулы подоценок', () => {
  it('темп', () => {
    expect(tempoScore(130, 110, 150)).toBe(100);
    expect(tempoScore(170, 110, 150)).toBe(50);
    expect(tempoScore(50, 110, 150)).toBe(0);
  });
  it('паразиты', () => {
    expect(fillersScore(0)).toBe(100);
    expect(fillersScore(3)).toBe(70);
    expect(fillersScore(15)).toBe(0);
  });
  it('паузы', () => {
    expect(pausesScore(0, 0, false)).toBe(100);
    expect(pausesScore(1, 2, false)).toBe(64);
    expect(pausesScore(0, 0, true)).toBe(60);
  });
  it('выразительность', () => {
    expect(expressivenessScore(3.5, 6).score).toBe(100);
    expect(expressivenessScore(1, 2).score).toBe(0);
  });
  it('громкость', () => {
    expect(volumeScore(-20, -38)).toBe(100);
    expect(volumeScore(-38, -38)).toBe(50);
    expect(volumeScore(-50, -38)).toBe(0);
  });
  it('время', () => {
    expect(timeScore(0.05)).toBe(100);
    expect(timeScore(-0.3)).toBeCloseTo(50);
    expect(timeScore(0.6)).toBe(0);
  });
  it('итог — взвешенное среднее, пропуски не учитываются', () => {
    expect(totalScore([{ score: 100, weight: 25 }, { score: 50, weight: 25 }, { score: null, weight: 50 }])).toBe(75);
    expect(totalScore([])).toBe(0);
  });
});
