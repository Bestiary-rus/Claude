/**
 * Распознавание на устройстве: Vosk (Kaldi, скомпилированный в WebAssembly) через vosk-browser.
 * — модель vosk-model-small-ru-0.22 (~45 МБ) лежит рядом с приложением в /models/;
 * — первая загрузка показывает прогресс, архив попадает в кеш service worker;
 * — vosk-browser распаковывает модель в IndexedDB и при следующих запусках берёт её оттуда (офлайн).
 */
import type { Word } from '../analysis/types';
import type { RecognitionSession, RecognizerStatus, SpeechRecognizer } from './SpeechRecognizer';

type VoskModel = import('vosk-browser').Model;

export const MODEL_FILE = 'vosk-model-small-ru-0.22.tar.gz';
export const MODEL_SIZE_MB = 45;
const READY_FLAG = 'vosk-model-ready:' + MODEL_FILE;
const SW_CACHE = 'speech-models-v1';

export function modelUrl(): string {
  return new URL('models/' + MODEL_FILE, document.baseURI).href;
}

interface VoskWord {
  word: string;
  start: number;
  end: number;
  conf: number;
}

export class VoskRecognizer implements SpeechRecognizer {
  readonly engine = 'vosk-small-ru-0.22';
  readonly offline = true;
  private model: VoskModel | null = null;
  private st: RecognizerStatus;
  private listeners = new Set<(s: RecognizerStatus) => void>();
  private preparing: Promise<void> | null = null;

  constructor() {
    // sizeMb = 0 — модель уже скачивалась, осталось только загрузить её в память
    this.st = { state: 'not-downloaded', sizeMb: localStorage.getItem(READY_FLAG) ? 0 : MODEL_SIZE_MB };
  }

  get downloadedBefore(): boolean {
    return !!localStorage.getItem(READY_FLAG);
  }

  status() {
    return this.st;
  }

  subscribe(cb: (s: RecognizerStatus) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private set(s: RecognizerStatus) {
    this.st = s;
    this.listeners.forEach((l) => l(s));
  }

  prepare(): Promise<void> {
    if (this.model) return Promise.resolve();
    if (!this.preparing) {
      this.preparing = this.doPrepare().finally(() => {
        this.preparing = null;
      });
    }
    return this.preparing;
  }

  private async doPrepare() {
    const url = modelUrl();
    try {
      if (!this.downloadedBefore) {
        await this.download(url);
      }
      this.set({ state: 'loading' });
      const { Model } = await import('vosk-browser');
      // createModel() из библиотеки не сообщает об ошибках — слушаем события сами
      const model = new Model(url, -1);
      await withTimeout(
        new Promise<void>((res, rej) => {
          model.on('load', (m) => ((m as { result?: boolean }).result ? res() : rej(new Error('модель не загрузилась'))));
          model.on('error', (m) => rej(new Error((m as { error?: string }).error ?? 'ошибка движка')));
        }),
        180_000,
        'модель грузится слишком долго',
      ).catch((e) => {
        model.terminate();
        throw e;
      });
      this.model = model;
      localStorage.setItem(READY_FLAG, '1');
      // Модель уже распакована в IndexedDB — архив в кеше больше не нужен (экономим ~45 МБ).
      caches?.open(SW_CACHE).then((c) => c.delete(url)).catch(() => {});
      navigator.storage?.persist?.().catch(() => {});
      this.set({ state: 'ready' });
    } catch (e) {
      const msg = (e as Error)?.message ?? String(e);
      this.set({
        state: 'error',
        message: navigator.onLine
          ? `Не удалось загрузить модель распознавания: ${msg}`
          : 'Нет сети. Модель распознавания нужно один раз скачать при подключении к интернету.',
      });
      throw e;
    }
  }

  /** Скачиваем сами, чтобы показать прогресс. Ответ кладёт в кеш service worker. */
  private async download(url: string) {
    this.set({ state: 'downloading', progress: 0 });
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(res.status === 404 ? 'файл модели не найден на сервере' : `HTTP ${res.status}`);
    if ((res.headers.get('Content-Type') ?? '').includes('text/html')) throw new Error('файл модели не найден на сервере');
    const total = Number(res.headers.get('Content-Length')) || MODEL_SIZE_MB * 1024 * 1024;
    const reader = res.body.getReader();
    let got = 0;
    let lastEmit = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.byteLength;
      const now = performance.now();
      if (now - lastEmit > 200) {
        lastEmit = now;
        this.set({ state: 'downloading', progress: Math.min(0.99, got / total) });
      }
    }
    // Повторный запрос из vosk возьмёт архив из кеша service worker или HTTP-кеша.
  }

  start(sampleRate: number, onPartial?: (partial: string, finalWords: number) => void): RecognitionSession {
    if (!this.model) throw new Error('Модель распознавания не загружена');
    const rec = new this.model.KaldiRecognizer(sampleRate);
    rec.setWords(true);
    const words: Word[] = [];
    let sent = 0;
    let answered = 0;
    let finalWaiter: (() => void) | null = null;
    let finalTarget = Infinity;

    const onAnswer = () => {
      answered++;
      if (answered >= finalTarget && finalWaiter) finalWaiter();
    };
    rec.on('result', (m) => {
      const r = (m as { result?: { result?: VoskWord[] } }).result;
      for (const w of r?.result ?? []) words.push({ word: w.word, start: w.start, end: w.end, conf: w.conf });
      onPartial?.('', words.length);
      onAnswer();
    });
    rec.on('partialresult', (m) => {
      const p = (m as { result?: { partial?: string } }).result?.partial ?? '';
      onPartial?.(p, words.length);
      onAnswer();
    });
    rec.on('error', () => onAnswer());

    return {
      feed(pcm) {
        sent++;
        // vosk-browser сам масштабирует и передаёт копию в свой воркер
        rec.acceptWaveformFloat(pcm, sampleRate);
      },
      finish(timeoutMs = 60_000) {
        return new Promise<Word[]>((resolve) => {
          const done = () => {
            clearTimeout(t);
            try {
              rec.remove();
            } catch {
              /* ignore */
            }
            resolve(words.sort((a, b) => a.start - b.start));
          };
          const t = setTimeout(done, timeoutMs);
          // Воркер отвечает ровно одним сообщением на каждый кусок и одним на финал.
          finalTarget = sent + 1;
          finalWaiter = done;
          rec.retrieveFinalResult();
          if (answered >= finalTarget) done();
        });
      },
      cancel() {
        try {
          rec.remove();
        } catch {
          /* ignore */
        }
      },
    };
  }

  async removeModel() {
    this.model?.terminate();
    this.model = null;
    localStorage.removeItem(READY_FLAG);
    await caches?.open(SW_CACHE).then((c) => c.delete(modelUrl())).catch(() => {});
    // vosk-browser хранит распакованную модель в IndexedDB «/vosk»
    await new Promise<void>((res) => {
      const r = indexedDB.deleteDatabase('/vosk');
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
    this.set({ state: 'not-downloaded', sizeMb: MODEL_SIZE_MB });
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(msg)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        res(v);
      },
      (e) => {
        clearTimeout(t);
        rej(e);
      },
    );
  });
}

let instance: SpeechRecognizer | null = null;
export function getRecognizer(): SpeechRecognizer {
  if (!instance) instance = new VoskRecognizer();
  return instance;
}
