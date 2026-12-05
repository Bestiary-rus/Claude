import { describe, expect, it } from 'vitest';
import { classifyPauses } from '../pauses';
import { wordsIn } from './synth';

const noPitch = new Float32Array(0);

describe('классификация пауз', () => {
  it('после предлога — посреди фразы', () => {
    const words = [...wordsIn('мы поговорим о', 0, 1.2), ...wordsIn('стратегии компании', 2, 3)];
    const p = classifyPauses([{ start: 1.2, end: 2 }], words, noPitch, { hangSec: 2.5 });
    expect(p[0].position).toBe('mid');
    expect(p[0].hang).toBe(false);
  });

  it('после законченной длинной фразы — в конце', () => {
    const words = [...wordsIn('сегодня мы обсудим итоги квартала', 0, 2), ...wordsIn('начнём с продаж', 2.8, 3.8)];
    expect(classifyPauses([{ start: 2, end: 2.8 }], words, noPitch, { hangSec: 2.5 })[0].position).toBe('end');
  });

  it('пауза от 2,5 с — зависание', () => {
    const words = [...wordsIn('сегодня мы обсудим итоги квартала', 0, 2), ...wordsIn('продажи выросли', 5, 6)];
    expect(classifyPauses([{ start: 2, end: 5 }], words, noPitch, { hangSec: 2.5 })[0].hang).toBe(true);
  });

  it('понижение тона перед паузой без расшифровки → конец фразы', () => {
    const pitch = new Float32Array(150);
    for (let i = 0; i < 100; i++) pitch[i] = i < 80 ? 160 : 120; // в конце тон падает на ~5 полутонов
    expect(classifyPauses([{ start: 2.0, end: 2.6 }], [], pitch, { hangSec: 2.5 })[0].position).toBe('end');
    const flat = new Float32Array(150).fill(150);
    expect(classifyPauses([{ start: 2.0, end: 2.6 }], [], flat, { hangSec: 2.5 })[0].position).toBe('mid');
  });
});
