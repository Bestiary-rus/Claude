import { describe, expect, it } from 'vitest';
import { DEFAULT_FILLERS } from '../../config/defaults';
import { fillerStats, findTextFillers, hesitationKind } from '../fillers';
import type { Word } from '../types';

/** Строка с «|» — пауза 0,6 с; слова по 0,3 с. */
function tr(text: string): Word[] {
  const out: Word[] = [];
  let t = 0;
  for (const tok of text.split(/\s+/)) {
    if (tok === '|') {
      t += 0.6;
      continue;
    }
    out.push({ word: tok, start: t, end: t + 0.3 });
    t += 0.32;
  }
  return out;
}
const find = (text: string) => findTextFillers(tr(text), DEFAULT_FILLERS, { pauseMinSec: 0.4 }).map((h) => h.phrase);

describe('слова-паразиты', () => {
  it('«ну», «типа», «короче» — всегда', () => {
    expect(find('ну мы типа сделали короче проект')).toEqual(['ну', 'типа', 'короче']);
  });

  it('многословные: «как бы», «в общем», «на самом деле», «так сказать»', () => {
    expect(find('это как бы важно | в общем на самом деле всё так сказать готово')).toEqual([
      'как бы',
      'в общем',
      'на самом деле',
      'так сказать',
    ]);
  });

  it('«вот» в середине фразы — не паразит, в начале фразы — паразит', () => {
    expect(find('мы получили вот такой результат')).toEqual([]);
    expect(find('мы закончили | вот и теперь идём дальше')).toEqual(['вот']);
    expect(find('вот мы начинаем')).toEqual(['вот']);
  });

  it('«значит»: «это значит что» — норма, «значит» после паузы — паразит', () => {
    expect(find('это значит что мы правы')).toEqual([]);
    expect(find('итак | значит | сегодня поговорим')).toEqual(['значит']);
  });

  it('«просто» — паразит при повторе', () => {
    expect(find('это было сделано просто и быстро')).toEqual([]);
    expect(find('мы просто просто сделали')).toEqual(['просто', 'просто']);
  });

  it('«это самое важное» — не паразит, «это самое» без продолжения — паразит', () => {
    expect(find('это самое важное в докладе')).toEqual([]);
    expect(find('возьмём это самое | отчёт')).toEqual(['это самое']);
  });

  it('«э-э» и «м-м» из расшифровки', () => {
    expect(hesitationKind('эээ')).toBe('э');
    expect(hesitationKind('мм')).toBe('м');
    expect(hesitationKind('мама')).toBeNull();
    expect(find('мы ээ решили м сделать')).toEqual(['э-э', 'м-м']);
  });

  it('регистр и ё не мешают', () => {
    expect(find('Ну КОРОЧЕ всё')).toEqual(['ну', 'короче']);
  });

  it('пользовательский список', () => {
    const hits = findTextFillers(tr('слушай ну давай'), [{ phrase: 'слушай', mode: 'always' }], { pauseMinSec: 0.4 });
    expect(hits.map((h) => h.phrase)).toEqual(['слушай']);
  });

  it('статистика по частоте', () => {
    const hits = findTextFillers(tr('ну ну типа ну'), DEFAULT_FILLERS, { pauseMinSec: 0.4 });
    expect(fillerStats(hits)[0]).toEqual({ phrase: 'ну', count: 3 });
  });
});
