/** Пороги анализа по умолчанию. Часть из них пользователь меняет в настройках. */

export interface FillerRule {
  /** Слово или фраза в нижнем регистре, через пробел: «как бы», «в общем». */
  phrase: string;
  /**
   * always — паразит всегда;
   * context — только в начале фразы, отдельно (между паузами) или при повторе.
   */
  mode: 'always' | 'context';
}

export interface AnalysisSettings {
  tempoMin: number; // слов/мин
  tempoMax: number;
  pauseMinSec: number; // тишина от этого значения — пауза
  hangSec: number; // от этого значения — «зависание»
  quietDb: number; // средняя громкость речи ниже — «тихо»
  fillers: FillerRule[];
}

export const DEFAULT_FILLERS: FillerRule[] = [
  { phrase: 'ну', mode: 'always' },
  { phrase: 'вот', mode: 'context' },
  { phrase: 'как бы', mode: 'always' },
  { phrase: 'типа', mode: 'always' },
  { phrase: 'короче', mode: 'always' },
  { phrase: 'в общем', mode: 'always' },
  { phrase: 'значит', mode: 'context' },
  { phrase: 'это самое', mode: 'always' },
  { phrase: 'так сказать', mode: 'always' },
  { phrase: 'собственно', mode: 'always' },
  { phrase: 'на самом деле', mode: 'always' },
  { phrase: 'просто', mode: 'context' },
  { phrase: 'э-э', mode: 'always' },
  { phrase: 'м-м', mode: 'always' },
];

export const DEFAULT_ANALYSIS: AnalysisSettings = {
  tempoMin: 110,
  tempoMax: 150,
  pauseMinSec: 0.4,
  hangSec: 2.5,
  quietDb: -38,
  fillers: DEFAULT_FILLERS,
};

/** Предупреждение за N секунд до конца цели по времени. */
export const TARGET_WARNING_SEC = 10;

export const TARGET_PRESETS_SEC = [30, 60, 120, 300];
