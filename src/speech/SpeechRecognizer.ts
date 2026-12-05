/**
 * Интерфейс распознавания речи. Сейчас реализация одна — Vosk на устройстве.
 * На этапе 2 можно добавить ServerRecognizer (отправка на свой сервер) с тем же интерфейсом.
 */
import type { Word } from '../analysis/types';

export type RecognizerStatus =
  | { state: 'not-downloaded'; sizeMb: number }
  | { state: 'downloading'; progress: number | null }
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'error'; message: string };

export interface RecognitionSession {
  /** Кусок PCM (моно, Float32 −1..1) с частотой, указанной при start(). */
  feed(pcm: Float32Array): void;
  /** Закончить и получить все слова со временем. */
  finish(timeoutMs?: number): Promise<Word[]>;
  cancel(): void;
}

export interface SpeechRecognizer {
  readonly engine: string;
  /** Работает ли без сети (после подготовки). */
  readonly offline: boolean;
  status(): RecognizerStatus;
  subscribe(cb: (s: RecognizerStatus) => void): () => void;
  /** Скачать/загрузить модель. Можно вызывать повторно. */
  prepare(): Promise<void>;
  /** Начать распознавание потока. onPartial — промежуточный текст текущей фразы и число уже готовых слов. */
  start(sampleRate: number, onPartial?: (partial: string, finalWords: number) => void): RecognitionSession;
  /** Удалить скачанную модель. */
  removeModel(): Promise<void>;
}

/** Заглушка: распознавания нет (анализ без темпа и паразитов по тексту). */
export class NullRecognizer implements SpeechRecognizer {
  readonly engine = 'none';
  readonly offline = true;
  status(): RecognizerStatus {
    return { state: 'error', message: 'Распознавание недоступно' };
  }
  subscribe() {
    return () => {};
  }
  async prepare() {}
  start(): RecognitionSession {
    return { feed() {}, finish: async () => [], cancel() {} };
  }
  async removeModel() {}
}
