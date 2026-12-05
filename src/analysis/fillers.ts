/** Слова-паразиты в расшифровке с учётом контекста. */
import type { FillerRule } from '../config/defaults';
import type { FillerHit, Segment, Word } from './types';

export function normalizeToken(w: string): string {
  return w
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9-]/g, '')
    .replace(/^-+|-+$/g, '');
}

const HES_E = /^(э+|э(-э+)+|эм+|ам+|а(-а+)+)$/;
const HES_M = /^(м+|м(-м+)+|хм+|мгм)$/;

/** Это «э-э», «м-м» и т. п.? Возвращает 'э' | 'м' | null. */
export function hesitationKind(token: string): 'э' | 'м' | null {
  const t = normalizeToken(token);
  if (HES_E.test(t)) return 'э';
  if (HES_M.test(t)) return 'м';
  return null;
}

function ruleHesitationKind(rule: FillerRule): 'э' | 'м' | null {
  const p = normalizeToken(rule.phrase.replace(/\s+/g, ''));
  if (/^э+(-?э+)*$/.test(p)) return 'э';
  if (/^м+(-?м+)*$/.test(p)) return 'м';
  return null;
}

const ADJ_ENDING = /(ое|ый|ий|ая|ой|ее|ые|ие|ую|ого|ему|ому|ым|им|ых|их)$/;

/** Для фраз, где следующее слово меняет смысл: «это самое важное» — не паразит. */
function exceptionByNext(phrase: string, next: string | undefined): boolean {
  if (!next) return false;
  if (phrase === 'это самое' && ADJ_ENDING.test(next)) return true;
  return false;
}

export interface FillerOptions {
  pauseMinSec: number;
  /** Паузы, найденные по звуку, — тоже границы фраз. */
  pauses?: Segment[];
}

/**
 * Находит паразитов в расшифровке.
 * Правило mode = 'context' срабатывает, только если слово
 *  — стоит в начале фразы (первое или после паузы),
 *  — стоит отдельно (паузы с обеих сторон),
 *  — или повторяется подряд («вот вот»).
 */
export function findTextFillers(words: Word[], rules: FillerRule[], opts: FillerOptions): FillerHit[] {
  const tokens = words.map((w) => normalizeToken(w.word));
  const pauses = opts.pauses ?? [];

  const boundaryBefore = (i: number): boolean => {
    if (i <= 0) return true;
    const a = words[i - 1].end;
    const b = words[i].start;
    if (b - a >= opts.pauseMinSec) return true;
    return pauses.some((p) => p.start >= a - 0.05 && p.end <= b + 0.05);
  };
  const boundaryAfter = (j: number): boolean => (j >= words.length - 1 ? true : boundaryBefore(j + 1));

  const prepared = rules
    .map((r) => ({
      rule: r,
      hes: ruleHesitationKind(r),
      parts: r.phrase
        .split(/\s+/)
        .map(normalizeToken)
        .filter(Boolean),
    }))
    .filter((r) => r.parts.length > 0)
    .sort((a, b) => b.parts.length - a.parts.length);

  const hits: FillerHit[] = [];
  let i = 0;
  while (i < tokens.length) {
    let matched = false;
    for (const pr of prepared) {
      if (pr.hes) {
        if (hesitationKind(tokens[i]) === pr.hes) {
          hits.push({ phrase: pr.rule.phrase, start: words[i].start, end: words[i].end, wordIdx: [i], source: 'text' });
          i += 1;
          matched = true;
          break;
        }
        continue;
      }
      const L = pr.parts.length;
      if (i + L > tokens.length) continue;
      let ok = true;
      for (let k = 0; k < L; k++) if (tokens[i + k] !== pr.parts[k]) ok = false;
      if (!ok) continue;
      const j = i + L - 1;
      const phrase = pr.parts.join(' ');
      if (exceptionByNext(phrase, tokens[j + 1])) continue;
      if (pr.rule.mode === 'context') {
        const startOfPhrase = boundaryBefore(i);
        const alone = startOfPhrase && boundaryAfter(j);
        const prevSame = i - L >= 0 && pr.parts.every((p, k) => tokens[i - L + k] === p);
        const nextSame = j + L < tokens.length && pr.parts.every((p, k) => tokens[j + 1 + k] === p);
        if (!(startOfPhrase || alone || prevSame || nextSame)) continue;
      }
      const idx = Array.from({ length: L }, (_, k) => i + k);
      hits.push({ phrase: pr.rule.phrase, start: words[i].start, end: words[j].end, wordIdx: idx, source: 'text' });
      i += L;
      matched = true;
      break;
    }
    if (!matched) i += 1;
  }
  return hits;
}

/** Сколько раз встретился каждый паразит, по убыванию. */
export function fillerStats(hits: FillerHit[]): { phrase: string; count: number }[] {
  const m = new Map<string, number>();
  for (const h of hits) m.set(h.phrase, (m.get(h.phrase) ?? 0) + 1);
  return [...m.entries()].map(([phrase, count]) => ({ phrase, count })).sort((a, b) => b.count - a.count);
}
