import { describe, expect, it } from 'vitest';
import { computeDb, computePitch, SILENCE_DB, std, yin } from '../features';
import { silence, SR, speechLike, tone } from './synth';

describe('громкость кадров', () => {
  it('тишина — минимальный уровень', () => {
    const db = computeDb(silence(1), SR);
    expect(db.length).toBeGreaterThan(90);
    expect(Math.max(...db)).toBe(SILENCE_DB);
  });
  it('синус амплитуды 0,5 ≈ −9 дБ', () => {
    const db = computeDb(tone(200, 1, 0.5, false), SR);
    expect(db[50]).toBeCloseTo(-9.03, 0);
  });
});

describe('высота тона (YIN)', () => {
  it.each([100, 150, 220, 330])('тон %i Гц', (f) => {
    const x = tone(f, 0.2, 0.3);
    const diff = new Float32Array(1000);
    expect(yin(x, 0, 640, SR, diff)).toBeCloseTo(f, -0.5);
  });
  it('в тишине тона нет', () => {
    const x = silence(0.5);
    const db = computeDb(x, SR);
    const p = computePitch(x, SR, db, -60);
    expect(p.every((v) => v === 0)).toBe(true);
  });
  it('ровный тон — разброс почти ноль, «речь» — заметный', () => {
    const flat = tone(150, 2, 0.3);
    const pf = Array.from(computePitch(flat, SR, computeDb(flat, SR), -40)).filter((v) => v > 0);
    const st = pf.map((f) => 12 * Math.log2(f / 150));
    expect(std(st)).toBeLessThan(0.2);
    const sp = speechLike(4, { spreadSt: 4 });
    const ps = Array.from(computePitch(sp, SR, computeDb(sp, SR), -40)).filter((v) => v > 0);
    const st2 = ps.map((f) => 12 * Math.log2(f / 140));
    expect(std(st2)).toBeGreaterThan(2);
  });
});
