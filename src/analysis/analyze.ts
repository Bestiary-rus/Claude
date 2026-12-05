/** Сборка полного отчёта по записи. Чистая функция: на входе PCM и слова, на выходе Report. */
import type { AnalysisSettings } from '../config/defaults';
import { computeDb, computePitch, FRAME_HOP, median, semitones, std } from './features';
import { fillerStats, findTextFillers, hesitationKind } from './fillers';
import { DEFAULT_HES, findSoundHesitations } from './hesitations';
import {
  WEIGHTS,
  clamp,
  expressivenessScore,
  fillersScore,
  levelFromScore,
  pausesScore,
  tempoLevel,
  tempoScore,
  timeLevel,
  timeScore,
  totalScore,
  volumeScore,
} from './metrics';
import { classifyPauses } from './pauses';
import { buildTimeline } from './timeline';
import { buildTips } from './tips';
import type { FillerHit, MetricResult, Report, ScoreTerm, Word } from './types';
import { silenceGaps, speechSegments, speechThreshold } from './vad';

export interface AnalyzeInput {
  pcm: Float32Array;
  sampleRate: number;
  words: Word[];
  engine: string;
  targetSec: number | null;
  settings: AnalysisSettings;
}

const fmt1 = (v: number) => v.toFixed(1).replace('.', ',');

export function analyzeRecording(input: AnalyzeInput): Report {
  const { pcm, sampleRate, settings } = input;
  const words = [...input.words].filter((w) => w.word.trim()).sort((a, b) => a.start - b.start);
  const duration = pcm.length / sampleRate;

  // 1. Громкость, речь/тишина
  const db = computeDb(pcm, sampleRate);
  const th = speechThreshold(db);
  const segments = speechSegments(db, FRAME_HOP, th);
  const gaps = silenceGaps(segments, settings.pauseMinSec, words);

  // 2. Высота тона
  const pitch = computePitch(pcm, sampleRate, db, th.offDb);

  // 3. Паразиты (текст + звук)
  const textFillers = findTextFillers(words, settings.fillers, { pauseMinSec: settings.pauseMinSec, pauses: gaps });
  const hasRule = (k: 'э' | 'м') =>
    settings.fillers.find((r) => {
      const p = r.phrase.replace(/[\s-]/g, '');
      return k === 'э' ? /^э+$/.test(p) : /^м+$/.test(p);
    })?.phrase ?? null;
  const soundFillers = findSoundHesitations(pcm, sampleRate, pitch, db, FRAME_HOP, words, {
    ...DEFAULT_HES,
    labelE: hasRule('э'),
    labelM: hasRule('м'),
  }).filter((s) => !textFillers.some((t) => t.start < s.end && t.end > s.start));
  const fillers: FillerHit[] = [...textFillers, ...soundFillers].sort((a, b) => a.start - b.start);
  const fillerWordIdx = new Set(textFillers.flatMap((f) => f.wordIdx));

  // 4. Паузы
  const pauses = classifyPauses(gaps, words, pitch, { hangSec: settings.hangSec, fillerWordIdx });
  const hangs = pauses.filter((p) => p.hang).length;
  const midPauses = pauses.filter((p) => !p.hang && p.position === 'mid').length;
  const endPauses = pauses.filter((p) => !p.hang && p.position === 'end').length;

  // 5. Темп по чистому времени речи
  const contentWords = words.filter((w) => !hesitationKind(w.word));
  let wpm: number | null = null;
  let speechSec = segments.reduce((a, s) => a + s.end - s.start, 0);
  if (contentWords.length >= 3) {
    const a = words[0].start;
    const b = words[words.length - 1].end;
    let t = b - a;
    for (const p of pauses) t -= Math.max(0, Math.min(p.end, b) - Math.max(p.start, a));
    // тянущиеся «э-э» без слов — тоже не речь
    for (const f of soundFillers) t -= Math.max(0, Math.min(f.end, b) - Math.max(f.start, a));
    speechSec = Math.max(t, 0.5);
    wpm = Math.round((contentWords.length / speechSec) * 60);
  }

  // 6. Выразительность
  const voiced = Array.from(pitch).filter((f) => f > 0);
  let pitchStdSt: number | null = null;
  if (voiced.length >= 50) {
    const ref = median(voiced);
    const st = voiced.map((f) => semitones(f, ref)).filter((s) => Math.abs(s) <= 12); // отсекаем октавные ошибки
    pitchStdSt = std(st);
  }
  const speechDb: number[] = [];
  for (let i = 0; i < db.length; i++) if (db[i] >= th.onDb && th.onDb < 0) speechDb.push(db[i]);
  const loudStdDb = speechDb.length >= 50 ? std(speechDb) : null;
  const meanDb = speechDb.length >= 20 ? speechDb.reduce((a, b) => a + b, 0) / speechDb.length : null;

  // 7. Время
  const targetSec = input.targetSec && input.targetSec > 0 ? input.targetSec : null;
  const timeDeviation = targetSec ? (duration - targetSec) / targetSec : null;

  // ---- метрики ----
  const metrics: MetricResult[] = [];
  const terms: ScoreTerm[] = [];
  // Для коротких записей считаем «на минуту» как минимум от 1 минуты, иначе одна пауза в 20-секундном ролике обнуляет оценку.
  const minutes = Math.max(duration / 60, 1);

  {
    const s = wpm === null ? null : tempoScore(wpm, settings.tempoMin, settings.tempoMax);
    metrics.push({
      key: 'tempo',
      title: 'Темп',
      value: wpm === null ? '—' : `${wpm} сл/мин`,
      detail:
        wpm === null
          ? 'Нет расшифровки — темп не посчитан'
          : `Норма ${settings.tempoMin}–${settings.tempoMax}. Считается по чистому времени речи (${fmt1(speechSec)} с)`,
      level: wpm === null ? 'na' : tempoLevel(wpm, settings.tempoMin, settings.tempoMax),
      score: s,
      weight: WEIGHTS.tempo,
    });
    if (s !== null)
      terms.push({
        key: 'tempo',
        title: 'Темп',
        score: s,
        weight: WEIGHTS.tempo,
        formula: `${wpm} сл/мин; в зоне ${settings.tempoMin}–${settings.tempoMax} → 100, за каждое слово/мин вне зоны −2,5`,
      });
  }
  {
    const hpm = hangs / minutes;
    const mpm = midPauses / minutes;
    const noPauses = duration >= 30 && pauses.length === 0 && segments.length > 0;
    const s = segments.length === 0 ? null : pausesScore(hpm, mpm, noPauses);
    metrics.push({
      key: 'pauses',
      title: 'Паузы',
      value: `${pauses.length}`,
      detail: `В конце фраз: ${endPauses} · посреди: ${midPauses} · зависаний: ${hangs}`,
      level: levelFromScore(s),
      score: s,
      weight: WEIGHTS.pauses,
    });
    if (s !== null)
      terms.push({
        key: 'pauses',
        title: 'Паузы',
        score: s,
        weight: WEIGHTS.pauses,
        formula: `100 − 20 × ${fmt1(hpm)} зависаний/мин − 8 × ${fmt1(mpm)} пауз посреди фразы/мин${noPauses ? '; без пауз больше 30 с → не выше 60' : ''}`,
      });
  }
  let fillersPer100: number | null = null;
  {
    let s: number | null = null;
    let formula = '';
    if (contentWords.length >= 10) {
      fillersPer100 = (fillers.length / contentWords.length) * 100;
      s = fillersScore(fillersPer100);
      formula = `${fillers.length} паразитов на ${contentWords.length} слов = ${fmt1(fillersPer100)} на 100 слов; 100 − 10 × ${fmt1(fillersPer100)}`;
    } else if (segments.length > 0 && words.length === 0) {
      // без расшифровки — только «э-э» по звуку, на минуту
      const perMin = fillers.length / minutes;
      s = clamp(100 - 10 * perMin);
      formula = `Нет расшифровки: ${fillers.length} «э-э» по звуку, ${fmt1(perMin)} в минуту; 100 − 10 × ${fmt1(perMin)}`;
    }
    const top = fillerStats(fillers)
      .slice(0, 3)
      .map((x) => `«${x.phrase}» ×${x.count}`)
      .join(', ');
    metrics.push({
      key: 'fillers',
      title: 'Слова-паразиты',
      value: `${fillers.length}`,
      detail: fillers.length ? `${fillersPer100 !== null ? fmt1(fillersPer100) + ' на 100 слов. ' : ''}${top}` : 'Не найдено — отлично',
      level: levelFromScore(s),
      score: s,
      weight: WEIGHTS.fillers,
    });
    if (s !== null) terms.push({ key: 'fillers', title: 'Слова-паразиты', score: s, weight: WEIGHTS.fillers, formula });
  }
  {
    let s: number | null = null;
    let formula = '';
    if (pitchStdSt !== null && loudStdDb !== null) {
      const e = expressivenessScore(pitchStdSt, loudStdDb);
      s = e.score;
      formula = `0,7 × тон (${fmt1(pitchStdSt)} полутона → ${Math.round(e.pitch)}) + 0,3 × громкость (${fmt1(loudStdDb)} дБ → ${Math.round(e.loud)}); тон: 1→0, 3,5→100; громкость: 2→0, 6→100`;
    }
    metrics.push({
      key: 'expressiveness',
      title: 'Выразительность',
      value: pitchStdSt === null ? '—' : `${fmt1(pitchStdSt)} пт`,
      detail:
        pitchStdSt === null
          ? 'Слишком мало звонкой речи для оценки'
          : `Разброс тона ${fmt1(pitchStdSt)} полутона, громкости ${fmt1(loudStdDb ?? 0)} дБ. Меньше 2 полутонов — монотонно`,
      level: levelFromScore(s),
      score: s,
      weight: WEIGHTS.expressiveness,
    });
    if (s !== null) terms.push({ key: 'expressiveness', title: 'Выразительность', score: s, weight: WEIGHTS.expressiveness, formula });
  }
  {
    const s = meanDb === null ? null : volumeScore(meanDb, settings.quietDb);
    metrics.push({
      key: 'volume',
      title: 'Громкость',
      value: meanDb === null ? '—' : `${Math.round(meanDb)} дБ`,
      detail: meanDb === null ? 'Речь не обнаружена' : meanDb < settings.quietDb ? 'Слишком тихо' : 'Хорошо слышно',
      level: meanDb === null ? 'na' : meanDb < settings.quietDb ? 'bad' : meanDb < settings.quietDb + 4 ? 'warn' : 'good',
      score: s,
      weight: WEIGHTS.volume,
    });
    if (s !== null && meanDb !== null)
      terms.push({
        key: 'volume',
        title: 'Громкость',
        score: s,
        weight: WEIGHTS.volume,
        formula: `средняя громкость речи ${Math.round(meanDb)} дБ; порог «тихо» ${settings.quietDb} дБ → 50; на 8 дБ выше → 100; на 7 дБ ниже → 0`,
      });
  }
  {
    const s = timeDeviation === null ? null : timeScore(timeDeviation);
    metrics.push({
      key: 'time',
      title: 'Время',
      value: formatDur(duration),
      detail:
        targetSec === null
          ? 'Цель не задана'
          : `Цель ${formatDur(targetSec)}, ${timeDeviation! >= 0 ? 'дольше' : 'короче'} на ${Math.abs(Math.round(timeDeviation! * 100))} %`,
      level: timeDeviation === null ? 'na' : timeLevel(timeDeviation),
      score: s,
      weight: WEIGHTS.time,
    });
    if (s !== null)
      terms.push({
        key: 'time',
        title: 'Время',
        score: s,
        weight: WEIGHTS.time,
        formula: `отклонение ${Math.round(Math.abs(timeDeviation!) * 100)} %; до 10 % → 100, к 50 % → 0`,
      });
  }

  for (const t of terms) t.score = Math.round(t.score);
  for (const m of metrics) if (m.score !== null) m.score = Math.round(m.score);
  const score = totalScore(terms);

  const raw: Report['raw'] = {
    wpm,
    wordCount: contentWords.length,
    pauseCount: pauses.length,
    endPauses,
    midPauses,
    hangs,
    fillerCount: fillers.length,
    fillersPer100,
    pitchStdSt,
    loudStdDb,
    meanDb,
    timeDeviation,
  };

  return {
    version: 1,
    durationSec: duration,
    speechSec,
    targetSec,
    tempoZone: [settings.tempoMin, settings.tempoMax],
    words,
    engine: input.engine,
    pauses,
    fillers,
    metrics,
    score,
    scoreTerms: terms,
    tips: buildTips(metrics, raw, fillers, settings.tempoMin, settings.tempoMax, settings.quietDb),
    timeline: buildTimeline(duration, words, pauses, fillers, db, FRAME_HOP, th.onDb, settings.tempoMin, settings.tempoMax),
    raw,
  };
}

export function formatDur(sec: number): string {
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
