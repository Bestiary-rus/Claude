import { useEffect, useMemo, useRef, useState } from 'react';
import type { Word } from '../analysis/types';
import { formatDur } from '../analysis/analyze';
import { MicError, PCM_RATE, Recorder } from '../audio/recorder';
import { useEntitlement } from '../billing/useBilling';
import { TARGET_PRESETS_SEC, TARGET_WARNING_SEC } from '../config/defaults';
import type { ExerciseId } from '../config/plans';
import { EXERCISES, PAUSE_TEXTS, READING_TEXTS, TONGUE_TWISTERS, randomTopic } from '../content/exercises';
import { useNav } from '../nav';
import { haptic, isTelegram, openExternally, setClosingConfirmation } from '../platform/telegram';
import type { RecognitionSession } from '../speech/SpeechRecognizer';
import { getRecognizer } from '../speech/VoskRecognizer';
import { countThisWeek, listRecordings, newId, saveRecording } from '../storage/db';
import { getSettings, updateSettings, useSettings } from '../storage/settings';
import { ModelCard, useRecognizerStatus } from '../ui/ModelCard';
import { ProgressBar, TopBar, plural } from '../ui/components';
import { analyzeInWorker } from '../workers/analysisClient';
import { loadPresentation } from './PresentationScreen';

type Phase = 'idle' | 'starting' | 'recording' | 'processing' | 'error';

const pick = <T,>(a: T[], not?: T) => {
  const pool = a.filter((x) => x !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};

export function RecordScreen({ exercise, targetSec: initialTarget }: { exercise?: ExerciseId; targetSec?: number | null }) {
  const nav = useNav();
  const settings = useSettings();
  const { plan, isPro } = useEntitlement();
  const info = exercise ? EXERCISES.find((e) => e.id === exercise) : undefined;
  const recognizer = getRecognizer();
  const recStatus = useRecognizerStatus();

  const presentation = useMemo(() => (exercise === 'presentation' ? loadPresentation() : null), [exercise]);
  const defaultTarget =
    initialTarget !== undefined ? initialTarget : presentation ? presentation.targetSec : info ? info.targetSec : settings.lastTargetSec;
  const [targetSec, setTargetSec] = useState<number | null>(defaultTarget);
  const [customMin, setCustomMin] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<MicError | Error | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [levelDb, setLevelDb] = useState(-90);
  const [quiet, setQuiet] = useState(false);
  const [partial, setPartial] = useState('');
  const [liveWpm, setLiveWpm] = useState<number | null>(null);
  const [procStep, setProcStep] = useState('');
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [noTranscript, setNoTranscript] = useState(false);

  // Контент упражнений
  const [topic, setTopic] = useState(() => randomTopic());
  const [twister, setTwister] = useState(() => pick(TONGUE_TWISTERS));
  const [readIdx, setReadIdx] = useState(0);
  const [pauseIdx, setPauseIdx] = useState(0);
  const [tempoTarget, setTempoTarget] = useState(130);

  const recorder = useRef<Recorder | null>(null);
  const session = useRef<RecognitionSession | null>(null);
  const backlog = useRef<Float32Array[]>([]);
  const wordHistory = useRef<{ t: number; n: number }[]>([]);
  const warned = useRef({ target: false, end: false, max: false, maxWarn: false });
  const quietHist = useRef<number[]>([]);

  const maxSec = plan.maxRecordingSec;
  const limitReached = plan.recordingsPerWeek !== null && weekCount !== null && weekCount >= plan.recordingsPerWeek;
  const needConsent = !settings.consentAt;

  useEffect(() => {
    listRecordings().then((l) => setWeekCount(countThisWeek(l)));
  }, []);

  // Модель уже скачивалась — загружаем её в память сразу
  useEffect(() => {
    const st = recognizer.status();
    if (st.state === 'not-downloaded' && st.sizeMb === 0) recognizer.prepare().catch(() => {});
  }, [recognizer]);

  // Как только модель готова — догоняем накопленный звук
  useEffect(() => {
    if (recStatus.state === 'ready' && phase === 'recording' && !session.current && !noTranscript) {
      startSession();
      for (const c of backlog.current) session.current!.feed(c);
      backlog.current = [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recStatus.state, phase]);

  // Защита от ухода во время записи
  useEffect(() => {
    const busy = phase === 'recording' || phase === 'processing';
    nav.setGuard(busy ? () => window.confirm('Остановить запись без сохранения?') && (cancel(), true) : null);
    setClosingConfirmation(busy);
    return () => nav.setGuard(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => {
    recorder.current?.cancel();
    session.current?.cancel();
  }, []);

  /** Модель уже скачана (или качается/грузится) — значит, можно ждать её без вопросов. */
  function modelDownloaded() {
    const st = recognizer.status();
    return !(st.state === 'not-downloaded' && st.sizeMb > 0) && st.state !== 'error';
  }

  function startSession() {
    session.current = recognizer.start(PCM_RATE, (p, finalWords) => {
      setPartial(p);
      const n = finalWords + (p ? p.split(/\s+/).filter(Boolean).length : 0);
      const t = recorder.current?.elapsedSec ?? 0;
      const h = wordHistory.current;
      h.push({ t, n });
      while (h.length > 2 && h[0].t < t - 10) h.shift();
      if (t > 4 && h.length > 1 && h[h.length - 1].t - h[0].t > 3) {
        setLiveWpm(Math.round(((h[h.length - 1].n - h[0].n) / (h[h.length - 1].t - h[0].t)) * 60));
      }
    });
  }

  async function start() {
    setError(null);
    setPhase('starting');
    warned.current = { target: false, end: false, max: false, maxWarn: false };
    backlog.current = [];
    wordHistory.current = [];
    quietHist.current = [];
    setPartial('');
    setLiveWpm(null);
    setElapsed(0);
    const r = new Recorder({
      onChunk: (pcm, rms) => {
        const db = rms > 1e-5 ? 20 * Math.log10(rms) : -100;
        setLevelDb(db);
        if (db > -55) {
          quietHist.current.push(db);
          if (quietHist.current.length > 30) quietHist.current.shift();
          const avg = quietHist.current.reduce((a, b) => a + b, 0) / quietHist.current.length;
          setQuiet(quietHist.current.length >= 15 && avg < getSettings().analysis.quietDb);
        }
        if (session.current) session.current.feed(pcm);
        else if (!noTranscript) backlog.current.push(pcm);
      },
    });
    try {
      await r.start();
    } catch (e) {
      setError(e as Error);
      setPhase('error');
      haptic('error');
      return;
    }
    recorder.current = r;
    if (!noTranscript && recognizer.status().state === 'ready') startSession();
    else if (!noTranscript && modelDownloaded()) recognizer.prepare().catch(() => {});
    if (targetSec) updateSettings({ lastTargetSec: exercise ? getSettings().lastTargetSec : targetSec });
    haptic('medium');
    setPhase('recording');
  }

  // Таймер
  useEffect(() => {
    if (phase !== 'recording') return;
    const id = setInterval(() => {
      const t = recorder.current?.elapsedSec ?? 0;
      setElapsed(t);
      if (targetSec && !warned.current.target && t >= targetSec - TARGET_WARNING_SEC && targetSec > TARGET_WARNING_SEC + 5) {
        warned.current.target = true;
        haptic('warning');
      }
      if (targetSec && !warned.current.end && t >= targetSec) {
        warned.current.end = true;
        haptic('success');
      }
      if (!warned.current.maxWarn && t >= maxSec - TARGET_WARNING_SEC) {
        warned.current.maxWarn = true;
        haptic('warning');
      }
      if (t >= maxSec && !warned.current.max) {
        warned.current.max = true;
        stop();
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, targetSec, maxSec]);

  function cancel() {
    recorder.current?.cancel();
    session.current?.cancel();
    recorder.current = null;
    session.current = null;
    setPhase('idle');
  }

  async function stop() {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    setPhase('processing');
    haptic('light');
    try {
      setProcStep('Сохраняем звук…');
      const rec = await r.stop();
      let words: Word[] = [];
      let engine = 'none';
      if (!noTranscript) {
        if (!session.current && (modelDownloaded() || recognizer.status().state === 'downloading')) {
          setProcStep('Готовим распознавание…');
          try {
            await recognizer.prepare();
            startSession();
            for (const c of backlog.current) session.current!.feed(c);
            backlog.current = [];
          } catch {
            /* без расшифровки */
          }
        }
        if (session.current) {
          setProcStep('Распознаём речь…');
          words = await session.current.finish(Math.max(30_000, rec.pcm.length / PCM_RATE * 1000));
          engine = recognizer.engine;
          session.current = null;
        }
      }
      setProcStep('Анализируем…');
      const report = await analyzeInWorker({
        pcm: rec.pcm,
        sampleRate: rec.sampleRate,
        words,
        engine,
        targetSec,
        settings: getSettings().analysis,
      });
      const id = newId();
      const title =
        exercise === 'topic-minute'
          ? `Тема: ${topic}`
          : exercise === 'diction'
            ? 'Дикция'
            : info
              ? info.title
              : 'Свободная запись';
      await saveRecording(
        { id, createdAt: Date.now(), title, exercise: exercise ?? null, targetSec, report, audioMime: rec.mime, audioBytes: rec.blob.size },
        rec.blob,
      );
      haptic('success');
      setPhase('idle');
      nav.replace({ name: 'report', id, fresh: true });
    } catch (e) {
      setError(e as Error);
      setPhase('error');
    }
  }

  // ---------- отрисовка ----------
  const over = targetSec !== null && elapsed > targetSec;
  const warnZone = targetSec !== null && !over && elapsed >= targetSec - TARGET_WARNING_SEC;
  const nearMax = elapsed >= maxSec - TARGET_WARNING_SEC;
  const levelPct = Math.max(0, Math.min(100, ((levelDb + 60) / 60) * 100));
  const recording = phase === 'recording';
  const modelMissing = recStatus.state === 'not-downloaded' && recStatus.sizeMb > 0;
  const canRecord = !needConsent && !limitReached && phase !== 'processing' && phase !== 'starting' && (!modelMissing || noTranscript);

  const presets = TARGET_PRESETS_SEC;
  const targetChips = (
    <div className="chips">
      {presets.map((s) => (
        <button
          key={s}
          className={`chip ${targetSec === s ? 'on' : ''}`}
          disabled={s > maxSec}
          onClick={() => setTargetSec(s)}
        >
          {s < 60 ? `${s} с` : `${s / 60} мин`}
          {s > maxSec ? ' 🔒' : ''}
        </button>
      ))}
      <button className={`chip ${targetSec === null ? 'on' : ''}`} onClick={() => setTargetSec(null)}>
        Без цели
      </button>
      <span className="row" style={{ gap: 6 }}>
        <input
          type="number"
          inputMode="decimal"
          placeholder="Своя, мин"
          style={{ width: 120 }}
          value={customMin}
          onChange={(e) => {
            setCustomMin(e.target.value);
            const v = parseFloat(e.target.value.replace(',', '.'));
            if (v > 0) setTargetSec(Math.min(maxSec, Math.round(v * 60)));
          }}
        />
      </span>
    </div>
  );

  return (
    <div className="screen no-tabs">
      <TopBar title={info ? info.title : 'Запись'} />

      {needConsent && <ConsentGate />}

      {limitReached && (
        <div className="banner warn">
          <b>Лимит Free: {plan.recordingsPerWeek} записи в неделю.</b>
          <p className="small">Новые записи станут доступны в понедельник. В Pro записи без ограничений.</p>
          <button className="btn block" onClick={() => nav.push({ name: 'pro' })}>
            Узнать о Pro
          </button>
        </div>
      )}

      {!recording && phase !== 'processing' && (
        <ModelCard noTranscript={noTranscript} setNoTranscript={setNoTranscript} />
      )}

      {info && phase !== 'processing' && <p className="muted small">{info.howTo}</p>}

      {/* Контент упражнения */}
      {exercise === 'topic-minute' && phase !== 'processing' && (
        <div className="card">
          <div className="muted small">Тема</div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '4px 0 8px' }}>{topic}</div>
          {!recording && (
            <button className="btn secondary" onClick={() => setTopic(randomTopic(topic))}>
              🎲 Другая тема
            </button>
          )}
        </div>
      )}
      {exercise === 'clean-speech' && phase !== 'processing' && (
        <div className="card tight">
          Цель: <b>0 слов-паразитов</b> за 90 секунд. Подсказка: о чём угодно — о своём дне, работе, планах.
        </div>
      )}
      {exercise === 'diction' && phase !== 'processing' && (
        <div className="card">
          <div style={{ fontSize: 22, fontWeight: 600 }}>{twister}</div>
          {!recording && (
            <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => setTwister(pick(TONGUE_TWISTERS, twister))}>
              Другая скороговорка
            </button>
          )}
        </div>
      )}
      {exercise === 'tempo' && phase !== 'processing' && (
        <>
          {!recording && (
            <>
              <div className="muted small">Скорость суфлёра, слов в минуту</div>
              <div className="chips" style={{ marginBottom: 10 }}>
                {[100, 120, 130, 140, 160].map((v) => (
                  <button key={v} className={`chip ${tempoTarget === v ? 'on' : ''}`} onClick={() => setTempoTarget(v)}>
                    {v}
                  </button>
                ))}
              </div>
              <div className="chips" style={{ marginBottom: 10 }}>
                {READING_TEXTS.map((t, i) => (
                  <button key={i} className={`chip ${readIdx === i ? 'on' : ''}`} onClick={() => setReadIdx(i)}>
                    {t.title}
                  </button>
                ))}
              </div>
            </>
          )}
          <Prompter text={READING_TEXTS[readIdx].text} wpm={tempoTarget} running={recording} elapsed={elapsed} />
          {recording && (
            <div className="card tight center">
              Ваш темп сейчас: <b style={{ fontSize: 22 }}>{liveWpm ?? '…'}</b> сл/мин · цель {tempoTarget}
              {liveWpm !== null && (
                <div className="small" style={{ color: Math.abs(liveWpm - tempoTarget) <= 15 ? 'var(--good-ink)' : 'var(--warn-ink)' }}>
                  {Math.abs(liveWpm - tempoTarget) <= 15 ? '✓ В темпе' : liveWpm > tempoTarget ? '↓ Медленнее' : '↑ Быстрее'}
                </div>
              )}
              {recStatus.state !== 'ready' && <div className="small muted">Живой темп появится, когда загрузится распознавание</div>}
            </div>
          )}
        </>
      )}
      {exercise === 'pauses' && phase !== 'processing' && (
        <>
          {!recording && (
            <div className="chips" style={{ marginBottom: 10 }}>
              {PAUSE_TEXTS.map((t, i) => (
                <button key={i} className={`chip ${pauseIdx === i ? 'on' : ''}`} onClick={() => setPauseIdx(i)}>
                  {t.title}
                </button>
              ))}
            </div>
          )}
          <div className="card prompter">
            {PAUSE_TEXTS[pauseIdx].text.split(/(\s*[|‖]\s*)/).map((part, i) =>
              /[|‖]/.test(part) ? (
                <span key={i} className="pause-mark">
                  {part.includes('‖') ? ' ‖ ' : ' | '}
                </span>
              ) : (
                <span key={i}>{part}</span>
              ),
            )}
          </div>
        </>
      )}
      {exercise === 'presentation' && phase !== 'processing' && (
        <div className="card prompter" style={{ fontSize: 18 }}>
          {presentation?.text ? presentation.text : <span className="muted">Текст не задан — вернитесь назад и вставьте текст.</span>}
        </div>
      )}

      {/* Цель по времени */}
      {phase === 'idle' && exercise !== 'diction' && exercise !== 'tempo' && exercise !== 'pauses' && (
        <>
          <h3>Цель по времени</h3>
          {targetChips}
          <p className="muted small">
            Максимум записи: {formatDur(maxSec)}
            {!isPro && ' (в Pro — до 20 минут)'}
          </p>
        </>
      )}

      {/* Запись */}
      {phase !== 'processing' && (
        <div className="rec-wrap">
          <div className={`timer ${over || nearMax ? 'over' : warnZone ? 'warn' : ''}`} aria-live="polite">
            {formatDur(elapsed)}
            {targetSec ? <span className="muted" style={{ fontSize: 20 }}> / {formatDur(targetSec)}</span> : null}
          </div>
          {recording && warnZone && <div className="badge warn">! Осталось {Math.ceil(targetSec! - elapsed)} с</div>}
          {recording && over && <div className="badge bad">✕ Время вышло — заканчивайте мысль</div>}
          {recording && nearMax && <div className="badge bad">Запись остановится через {Math.max(0, Math.ceil(maxSec - elapsed))} с (лимит)</div>}
          <button
            className={`rec-btn ${recording ? 'recording' : ''}`}
            disabled={!recording && !canRecord}
            onClick={recording ? stop : start}
            aria-label={recording ? 'Остановить запись' : 'Начать запись'}
          >
            {recording ? (
              <>
                <span className="sq" />
                Стоп
              </>
            ) : phase === 'starting' ? (
              'Включаем…'
            ) : (
              <>🎙️<br />Начать</>
            )}
          </button>
          <div className="meter" aria-label="Громкость">
            <i className={levelDb > -3 ? 'clip' : quiet ? 'quiet' : ''} style={{ width: `${recording ? levelPct : 0}%` }} />
          </div>
          {recording && quiet && <div className="badge warn">! Слишком тихо — говорите громче или поднесите телефон ближе</div>}
          {recording && partial && <div className="muted small center">«{partial.split(' ').slice(-8).join(' ')}»</div>}
        </div>
      )}

      {phase === 'processing' && (
        <div className="card center">
          <h2>Разбираем запись</h2>
          <p className="muted">{procStep}</p>
          <ProgressBar value={null} />
          <p className="small muted">Всё считается на телефоне, звук никуда не отправляется.</p>
        </div>
      )}

      {phase === 'error' && error && <MicErrorCard error={error} onRetry={start} />}

      {weekCount !== null && plan.recordingsPerWeek !== null && !limitReached && phase === 'idle' && (
        <p className="muted small center">
          На этой неделе: {weekCount} из {plan.recordingsPerWeek} {plural(plan.recordingsPerWeek, 'записи', 'записей', 'записей')}
        </p>
      )}
    </div>
  );
}

function Prompter({ text, wpm, running, elapsed }: { text: string; wpm: number; running: boolean; elapsed: number }) {
  const words = text.split(/\s+/);
  const ref = useRef<HTMLDivElement>(null);
  const cur = running ? Math.floor((elapsed * wpm) / 60) : -1;
  useEffect(() => {
    const el = ref.current?.querySelector('.cur') as HTMLElement | null;
    if (el && ref.current) ref.current.scrollTop = el.offsetTop - ref.current.offsetTop - 60;
  }, [cur]);
  return (
    <div className="card prompter" ref={ref}>
      {words.map((w, i) => (
        <span key={i} className={`w ${i < cur ? 'done' : i === cur ? 'cur' : ''}`}>
          {w}{' '}
        </span>
      ))}
    </div>
  );
}

function MicErrorCard({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const kind = error instanceof MicError ? error.kind : 'unknown';
  const tg = isTelegram();
  return (
    <div className="banner bad">
      <b>{error.message}</b>
      {kind === 'denied' && !tg && (
        <p className="small">
          Разрешите микрофон: нажмите на значок слева от адреса сайта → «Разрешения» → «Микрофон» → «Разрешить», затем обновите
          страницу.
        </p>
      )}
      {tg && (kind === 'denied' || kind === 'unsupported' || kind === 'unknown') && (
        <>
          <p className="small">
            Встроенный браузер Telegram не дал доступ к микрофону. Проверьте, что у Telegram есть разрешение «Микрофон» в настройках
            Android, или откройте приложение в обычном браузере — там всё работает так же, данные хранятся на этом телефоне.
          </p>
          <button className="btn block" onClick={openExternally}>
            Открыть в браузере
          </button>
        </>
      )}
      {kind === 'insecure' && <p className="small">Откройте приложение по адресу, начинающемуся с https://.</p>}
      <button className="btn secondary block" style={{ marginTop: 10 }} onClick={onRetry}>
        Попробовать снова
      </button>
    </div>
  );
}

function ConsentGate() {
  const nav = useNav();
  const [ok, setOk] = useState(false);
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Перед первой записью</h3>
      <p className="small">
        Запись и анализ происходят только на этом телефоне. Звук и расшифровка никуда не отправляются.
      </p>
      <label className="check">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span className="small">
          Я прочитал(а){' '}
          <a href="#" onClick={(e) => (e.preventDefault(), nav.push({ name: 'consent' }))}>
            согласие на обработку данных
          </a>{' '}
          и{' '}
          <a href="#" onClick={(e) => (e.preventDefault(), nav.push({ name: 'privacy' }))}>
            политику конфиденциальности
          </a>{' '}
          и принимаю их.
        </span>
      </label>
      <button className="btn block" disabled={!ok} onClick={() => updateSettings({ consentAt: Date.now() })}>
        Продолжить
      </button>
    </div>
  );
}
