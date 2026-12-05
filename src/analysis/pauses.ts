/**
 * Классификация пауз: в конце фразы (хорошо — даёт слушателю время) или посреди фразы (рвёт мысль).
 * Знаков препинания у распознавания нет, поэтому используем признаки:
 *  — слово перед паузой — предлог, союз, частица → посреди фразы;
 *  — слово после паузы обычно начинает новую мысль («и», «но», «поэтому»…) → конец фразы;
 *  — тон перед паузой понижается (интонация точки) → конец фразы;
 *  — во фразе до паузы ≥ 4 слов → скорее конец, 1 слово → скорее посреди.
 */
import { PITCH_HOP, semitones, median } from './features';
import { normalizeToken } from './fillers';
import type { Pause, Segment, Word } from './types';

const FUNCTION_WORDS = new Set(
  (
    'в во на с со к ко по о об обо от до из у за над под при про без для через между перед ' +
    'и а но или либо что чтобы как когда если потому так же ли бы не ни то это этот эта эти тот та те ' +
    'который которая которое которые которых мой моя наш наша их его её ее очень более самый самая самое'
  ).split(' '),
);

const PHRASE_STARTERS = new Set(
  (
    'и а но однако поэтому итак во-первых во-вторых в-третьих наконец также кроме затем потом ' +
    'например сегодня теперь здесь давайте я мы вы они это'
  ).split(' '),
);

export interface PauseOptions {
  hangSec: number;
  /** Слова, которые уже признаны паразитами (индексы) — пауза после паразита считается «посреди». */
  fillerWordIdx?: Set<number>;
}

export function pitchFallBefore(pitch: Float32Array, phraseStart: number, pauseStart: number): number | null {
  const take = (a: number, b: number) => {
    const out: number[] = [];
    for (let i = Math.max(0, Math.floor(a / PITCH_HOP)); i < Math.min(pitch.length, Math.ceil(b / PITCH_HOP)); i++) {
      if (pitch[i] > 0) out.push(pitch[i]);
    }
    return out;
  };
  const phrase = take(phraseStart, pauseStart);
  const tail = take(Math.max(phraseStart, pauseStart - 0.35), pauseStart);
  if (phrase.length < 8 || tail.length < 3) return null;
  // положительное значение — тон упал к концу
  return semitones(median(phrase), median(tail));
}

export function classifyPauses(gaps: Segment[], words: Word[], pitch: Float32Array, opts: PauseOptions): Pause[] {
  const tokens = words.map((w) => normalizeToken(w.word));
  const result: Pause[] = [];
  let phraseStart = 0;
  let wordsInPhraseFrom = 0;
  for (const g of gaps) {
    // последнее слово, закончившееся до паузы
    let prev = -1;
    for (let i = 0; i < words.length; i++) {
      if (words[i].end <= g.start + 0.15) prev = i;
      else break;
    }
    const next = prev + 1 < words.length ? prev + 1 : -1;
    const phraseWords = prev >= 0 ? prev - wordsInPhraseFrom + 1 : 0;

    let score = 0;
    const fall = pitchFallBefore(pitch, phraseStart, g.start);
    if (fall !== null) {
      if (fall >= 1.5) score += 1.5;
      else if (fall < 0.3) score -= 0.5;
    }
    if (words.length > 0) {
      if (phraseWords >= 4) score += 1;
      if (phraseWords <= 1) score -= 1;
      if (prev >= 0 && FUNCTION_WORDS.has(tokens[prev])) score -= 2;
      if (prev >= 0 && opts.fillerWordIdx?.has(prev)) score -= 2;
      if (next >= 0 && PHRASE_STARTERS.has(tokens[next])) score += 0.5;
    }
    const position = score >= 1 ? 'end' : 'mid';
    result.push({ start: g.start, end: g.end, position, hang: g.end - g.start >= opts.hangSec, afterWord: prev });
    phraseStart = g.end;
    wordsInPhraseFrom = prev + 1;
  }
  return result;
}
