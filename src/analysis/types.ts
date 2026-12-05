/** Типы модуля анализа. Модуль не зависит от интерфейса и браузерных API. */

export interface Word {
  word: string;
  /** Секунды от начала записи. */
  start: number;
  end: number;
  /** Уверенность распознавания 0..1 (если есть). */
  conf?: number;
}

export interface Transcript {
  words: Word[];
  /** Чем распознано: 'vosk', 'server', 'none'… */
  engine: string;
}

export interface Frames {
  /** Шаг кадра, секунды. */
  hop: number;
  /** Громкость кадра в дБ относительно полной шкалы (0 дБ = максимум). */
  db: Float32Array;
  /** Шаг кадров высоты тона, секунды. */
  pitchHop: number;
  /** Высота тона, Гц; 0 — нет тона (глухой звук или тишина). */
  pitch: Float32Array;
}

export interface Segment {
  start: number;
  end: number;
}

export type PausePosition = 'end' | 'mid';

export interface Pause extends Segment {
  position: PausePosition;
  hang: boolean;
  /** Индекс слова перед паузой (-1, если неизвестно). */
  afterWord: number;
}

export type FillerSource = 'text' | 'sound';

export interface FillerHit {
  phrase: string;
  start: number;
  end: number;
  /** Индексы слов расшифровки (для звуковых — пусто). */
  wordIdx: number[];
  source: FillerSource;
}

export type Level = 'good' | 'warn' | 'bad' | 'na';

export interface MetricResult {
  key: MetricKey;
  title: string;
  /** Главное число для карточки, уже отформатированное. */
  value: string;
  /** Пояснение под числом. */
  detail: string;
  level: Level;
  /** Подоценка 0..100 (null — метрика не участвует). */
  score: number | null;
  weight: number;
}

export type MetricKey = 'tempo' | 'pauses' | 'fillers' | 'expressiveness' | 'volume' | 'time';

export interface TimelinePoint {
  t: number; // центр окна, с
  wpm: number | null;
  db: number | null;
}

export interface TimelineMarker {
  t: number;
  dur: number;
  kind: 'hang' | 'mid-pause' | 'end-pause' | 'filler' | 'fast' | 'slow';
  label: string;
}

export interface ScoreTerm {
  key: MetricKey;
  title: string;
  score: number;
  weight: number;
  /** Как получена подоценка, человеческим языком. */
  formula: string;
}

export interface Report {
  version: 1;
  durationSec: number;
  speechSec: number;
  targetSec: number | null;
  /** Зелёная зона темпа на момент анализа. */
  tempoZone: [number, number];
  words: Word[];
  engine: string;
  pauses: Pause[];
  fillers: FillerHit[];
  metrics: MetricResult[];
  score: number;
  scoreTerms: ScoreTerm[];
  tips: string[];
  timeline: { windowSec: number; points: TimelinePoint[]; markers: TimelineMarker[] };
  raw: {
    wpm: number | null;
    wordCount: number;
    pauseCount: number;
    endPauses: number;
    midPauses: number;
    hangs: number;
    fillerCount: number;
    fillersPer100: number | null;
    pitchStdSt: number | null;
    loudStdDb: number | null;
    meanDb: number | null;
    timeDeviation: number | null; // (факт − цель) / цель
  };
}
