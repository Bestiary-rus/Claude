/** 1–3 конкретных совета по самым слабым метрикам. */
import { fillerStats } from './fillers';
import type { FillerHit, MetricResult, Report } from './types';

export function buildTips(
  metrics: MetricResult[],
  raw: Report['raw'],
  fillers: FillerHit[],
  tempoMin: number,
  tempoMax: number,
  quietDb: number,
): string[] {
  const weak = metrics
    .filter((m) => m.score !== null && m.score < 85)
    .sort((a, b) => (a.score ?? 100) - (b.score ?? 100))
    .slice(0, 3);
  const tips: string[] = [];
  for (const m of weak) {
    switch (m.key) {
      case 'tempo':
        if (raw.wpm !== null && raw.wpm > tempoMax) {
          tips.push(
            `Вы говорите быстро (${raw.wpm} сл/мин при норме ${tempoMin}–${tempoMax}). Делайте короткую паузу после каждой мысли и выделяйте голосом ключевые слова — темп выровняется сам.`,
          );
        } else if (raw.wpm !== null) {
          tips.push(
            `Темп медленный (${raw.wpm} сл/мин). Перед выступлением проговорите план из 3 пунктов — когда знаешь, что дальше, речь ускоряется. Попробуйте упражнение «Темп».`,
          );
        }
        break;
      case 'fillers': {
        const top = fillerStats(fillers)[0];
        tips.push(
          top
            ? `Чаще всего звучит «${top.phrase}» (${top.count} раз). Когда хочется его сказать — сделайте паузу и вдох: тишина звучит увереннее. Тренируйтесь в упражнении «Чистая речь».`
            : 'Замечены слова-паразиты. Заменяйте их паузой.',
        );
        break;
      }
      case 'pauses':
        if (raw.hangs > 0) {
          tips.push(
            `Было ${raw.hangs} зависани${raw.hangs === 1 ? 'е' : raw.hangs < 5 ? 'я' : 'й'} дольше 2,5 с. Держите перед глазами 3–5 опорных слов, чтобы быстро находить следующую мысль.`,
          );
        } else if (raw.midPauses > raw.endPauses) {
          tips.push('Паузы чаще стоят посреди фразы, чем в конце. Договаривайте фразу до конца, а паузу делайте после точки — так мысль звучит законченной.');
        } else {
          tips.push('Вы почти не делаете пауз. Останавливайтесь на полсекунды после каждой мысли — слушателю нужно время, чтобы её понять.');
        }
        break;
      case 'expressiveness':
        tips.push(
          `Речь звучит ровно (разброс тона ${raw.pitchStdSt?.toFixed(1) ?? '—'} полутона). Выделяйте голосом главное слово в каждой фразе и меняйте громкость: тише — для важного, громче — для призыва.`,
        );
        break;
      case 'volume':
        tips.push(
          `Голос тихий (в среднем ${raw.meanDb?.toFixed(0) ?? '—'} дБ, порог ${quietDb} дБ). Держите телефон в 20–30 см и говорите так, будто обращаетесь к последнему ряду.`,
        );
        break;
      case 'time':
        if (raw.timeDeviation !== null) {
          tips.push(
            raw.timeDeviation > 0
              ? `Вы вышли за время на ${Math.round(raw.timeDeviation * 100)} %. Сократите текст: уберите один пример или объединяйте похожие мысли.`
              : `Вы закончили на ${Math.round(-raw.timeDeviation * 100)} % раньше. Добавьте пример или вывод, а не ускоряйтесь.`,
          );
        }
        break;
    }
  }
  if (tips.length === 0) tips.push('Отличная запись! Попробуйте усложнить задачу: возьмите незнакомую тему в упражнении «Минута на тему».');
  return tips;
}
