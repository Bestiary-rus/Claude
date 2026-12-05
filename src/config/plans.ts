/**
 * ЕДИНСТВЕННОЕ место, где задаются лимиты и цены подписки.
 * Поменяйте числа здесь — изменится всё приложение (экран Pro, проверки лимитов, README-таблица — вручную).
 */

export type PlanId = 'free' | 'pro';
export type ExerciseId = 'topic-minute' | 'clean-speech' | 'tempo' | 'pauses' | 'diction' | 'presentation';
export type ProFeature = 'expressiveness' | 'detailed-timeline' | 'full-history' | 'charts' | 'pdf-export';

export interface PlanLimits {
  /** Сколько записей можно сделать за календарную неделю (с понедельника). null — без лимита. */
  recordingsPerWeek: number | null;
  /** Максимальная длительность одной записи, секунды. */
  maxRecordingSec: number;
  /** Сколько последних записей видно в истории. null — все. */
  historyVisible: number | null;
  exercises: ExerciseId[];
  features: ProFeature[];
}

export const PLANS: Record<PlanId, PlanLimits> = {
  free: {
    recordingsPerWeek: 3,
    maxRecordingSec: 3 * 60,
    historyVisible: 5,
    exercises: ['topic-minute', 'clean-speech', 'diction'],
    features: [],
  },
  pro: {
    recordingsPerWeek: null,
    maxRecordingSec: 20 * 60,
    historyVisible: null,
    exercises: ['topic-minute', 'clean-speech', 'tempo', 'pauses', 'diction', 'presentation'],
    features: ['expressiveness', 'detailed-timeline', 'full-history', 'charts', 'pdf-export'],
  },
};

export interface PriceOption {
  id: 'pro-month' | 'pro-year';
  title: string;
  /** Цена в рублях за период. */
  priceRub: number;
  /** Длительность периода в месяцах. */
  periodMonths: number;
  /** Пояснение под ценой. */
  note?: string;
}

/** Цены — ПРИМЕРНЫЕ, для макета. Перед запуском утвердить. */
export const PRICES: PriceOption[] = [
  { id: 'pro-month', title: 'Pro на месяц', priceRub: 299, periodMonths: 1 },
  { id: 'pro-year', title: 'Pro на год', priceRub: 1990, periodMonths: 12, note: '≈166 ₽ в месяц' },
];

export function planOf(isPro: boolean): PlanLimits {
  return isPro ? PLANS.pro : PLANS.free;
}
