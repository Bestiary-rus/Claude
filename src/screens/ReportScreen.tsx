import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDur } from '../analysis/analyze';
import type { Report, TimelineMarker } from '../analysis/types';
import { useEntitlement } from '../billing/useBilling';
import { useNav } from '../nav';
import { isTelegram, openExternally } from '../platform/telegram';
import { deleteRecording, getAudio, getRecording, type RecordingMeta } from '../storage/db';
import { LevelBadge, MetricCard, Sheet, TopBar, fmtDate, scoreLevel } from '../ui/components';

export function ReportScreen({ id, fresh }: { id: string; fresh?: boolean }) {
  const nav = useNav();
  const { isPro } = useEntitlement();
  const [meta, setMeta] = useState<RecordingMeta | null | undefined>(undefined);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [showFormula, setShowFormula] = useState(false);
  const [cur, setCur] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let url: string | null = null;
    getRecording(id).then(setMeta);
    getAudio(id).then((b) => {
      if (b) {
        url = URL.createObjectURL(b);
        setAudioUrl(url);
      }
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (meta === undefined) return <div className="screen no-tabs"><TopBar title="Отчёт" /></div>;
  if (meta === null)
    return (
      <div className="screen no-tabs">
        <TopBar title="Отчёт" />
        <p>Запись не найдена.</p>
      </div>
    );
  const r = meta.report;

  const seek = (t: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = Math.max(0, t - 0.15);
    a.play().catch(() => {});
  };

  const exportPdf = () => {
    if (isTelegram()) {
      if (window.confirm('Во встроенном браузере Telegram печать может не работать. Открыть приложение в браузере? Отчёт будет в разделе «Прогресс».')) openExternally();
      return;
    }
    window.print();
  };

  return (
    <div className="screen no-tabs">
      <TopBar title="Отчёт" />
      <div className="card">
        <div className="muted small">{fmtDate(meta.createdAt)} · {formatDur(r.durationSec)}</div>
        <div style={{ fontWeight: 600, margin: '2px 0 10px' }}>{meta.title}</div>
        <div className="score-ring">
          <div className="score-num">{r.score}</div>
          <div>
            <div className="muted small">из 100</div>
            <LevelBadge level={scoreLevel(r.score)} />
            <div>
              <button className="btn ghost" style={{ minHeight: 40, padding: 0 }} onClick={() => setShowFormula(true)}>
                Как считается оценка?
              </button>
            </div>
          </div>
        </div>
        {r.engine === 'none' && (
          <p className="small muted">Запись без расшифровки: темп и паразиты по тексту не оценивались.</p>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Что улучшить</h3>
        <ol style={{ margin: 0, paddingLeft: 22 }}>
          {r.tips.map((t, i) => (
            <li key={i} style={{ marginBottom: 8 }}>
              {t}
            </li>
          ))}
        </ol>
      </div>

      <div className="metrics">
        {r.metrics.map((m) => (
          <MetricCard
            key={m.key}
            m={m}
            locked={!isPro && m.key === 'expressiveness'}
            onUnlock={() => nav.push({ name: 'pro' })}
          />
        ))}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Запись</h3>
        {audioUrl ? <Player url={audioUrl} audioRef={audio} onTime={setCur} /> : <p className="muted small">Аудио не найдено.</p>}
        <Transcript r={r} cur={cur} onSeek={seek} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Шкала времени</h3>
        {isPro ? (
          <Timeline r={r} onSeek={seek} cur={cur} />
        ) : (
          <>
            <CoarseTimeline r={r} onSeek={seek} />
            <p className="small muted">
              Подробная шкала (темп каждые 2,5 с, все паузы и паразиты) — в{' '}
              <a href="#" onClick={(e) => (e.preventDefault(), nav.push({ name: 'pro' }))}>
                Pro
              </a>
              .
            </p>
          </>
        )}
      </div>

      <div className="no-print">
        <button className="btn block" onClick={() => nav.replace({ name: 'record', exercise: meta.exercise ?? undefined, targetSec: meta.targetSec })}>
          {fresh ? 'Ещё раз' : 'Записать снова'}
        </button>
        <button className="btn secondary block" onClick={() => (isPro ? exportPdf() : nav.push({ name: 'pro' }))}>
          {isPro ? 'Сохранить отчёт в PDF' : '🔒 Экспорт в PDF — в Pro'}
        </button>
        <button
          className="btn ghost block"
          style={{ color: 'var(--bad-ink)' }}
          onClick={async () => {
            if (!window.confirm('Удалить эту запись и отчёт?')) return;
            await deleteRecording(id);
            nav.back();
          }}
        >
          Удалить запись
        </button>
      </div>

      <Sheet open={showFormula} onClose={() => setShowFormula(false)}>
        <h2 style={{ marginTop: 0 }}>Как считается оценка</h2>
        <p className="small">
          Каждая метрика получает подоценку от 0 до 100. Итог — взвешенное среднее. Если метрику посчитать нельзя (например, не задана цель
          по времени), её вес делится между остальными.
        </p>
        {r.scoreTerms.map((t) => (
          <div className="formula" key={t.key}>
            <b>
              {t.title}: {t.score}
            </b>{' '}
            <span className="muted">× вес {t.weight}</span>
            <div className="muted">{t.formula}</div>
          </div>
        ))}
        <div className="formula">
          <b>
            Итог = Σ(подоценка × вес) / Σ(весов) ={' '}
            {r.scoreTerms.map((t) => `${t.score}×${t.weight}`).join(' + ')} / {r.scoreTerms.reduce((a, t) => a + t.weight, 0)} ≈ {r.score}
          </b>
        </div>
        <p className="small muted">Пороги (зелёная зона темпа, длина паузы и «зависания», порог «тихо», список паразитов) меняются в настройках.</p>
      </Sheet>
    </div>
  );
}

function Player({ url, audioRef, onTime }: { url: string; audioRef: React.RefObject<HTMLAudioElement | null>; onTime: (t: number) => void }) {
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    // У webm из MediaRecorder в Chrome бывает длительность Infinity — без этого не работает перемотка
    const fix = () => {
      if (a.duration === Infinity) {
        a.currentTime = 1e101;
        a.addEventListener(
          'timeupdate',
          () => {
            a.currentTime = 0;
          },
          { once: true },
        );
      }
    };
    let raf = 0;
    const tick = () => {
      onTime(a.currentTime);
      if (!a.paused) raf = requestAnimationFrame(tick);
    };
    const onPlay = () => (raf = requestAnimationFrame(tick));
    const onSeeked = () => onTime(a.currentTime);
    a.addEventListener('loadedmetadata', fix);
    a.addEventListener('play', onPlay);
    a.addEventListener('seeked', onSeeked);
    return () => {
      cancelAnimationFrame(raf);
      a.removeEventListener('loadedmetadata', fix);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('seeked', onSeeked);
    };
  }, [audioRef, onTime]);
  return <audio ref={audioRef} src={url} controls preload="metadata" />;
}

type Tok =
  | { k: 'w'; i: number; text: string; start: number; end: number; filler: boolean; low: boolean }
  | { k: 'p'; start: number; dur: number; cls: 'end' | 'mid' | 'hang' }
  | { k: 's'; start: number; label: string };

function Transcript({ r, cur, onSeek }: { r: Report; cur: number; onSeek: (t: number) => void }) {
  const toks = useMemo(() => {
    const fillerIdx = new Set(r.fillers.flatMap((f) => f.wordIdx));
    const out: Tok[] = [];
    const events: Tok[] = [
      ...r.pauses.map((p) => ({ k: 'p' as const, start: p.start, dur: p.end - p.start, cls: p.hang ? ('hang' as const) : p.position })),
      ...r.fillers.filter((f) => f.source === 'sound').map((f) => ({ k: 's' as const, start: f.start, label: f.phrase })),
    ].sort((a, b) => a.start - b.start);
    let e = 0;
    r.words.forEach((w, i) => {
      while (e < events.length && events[e].start < w.start) out.push(events[e++]);
      out.push({ k: 'w', i, text: w.word, start: w.start, end: w.end, filler: fillerIdx.has(i), low: (w.conf ?? 1) < 0.5 });
    });
    while (e < events.length) out.push(events[e++]);
    return out;
  }, [r]);

  if (r.words.length === 0 && toks.length === 0) return <p className="muted small">Расшифровки нет.</p>;
  return (
    <>
      <div className="legend">
        <span><i style={{ background: 'rgba(220,60,61,.3)' }} />паразит</span>
        <span><i style={{ background: 'var(--zone)' }} />пауза в конце фразы</span>
        <span><i style={{ background: 'rgba(251,179,21,.35)' }} />пауза посреди фразы</span>
        <span><i style={{ background: 'rgba(220,60,61,.3)' }} />зависание</span>
      </div>
      <p className="small muted">Нажмите на слово — запись перемотается к нему.</p>
      <div className="transcript">
        {toks.map((t, j) =>
          t.k === 'w' ? (
            <span
              key={j}
              className={`w ${t.filler ? 'filler' : ''} ${t.low ? 'lowconf' : ''} ${cur >= t.start && cur < t.end + 0.05 ? 'playing' : ''}`}
              onClick={() => onSeek(t.start)}
            >
              {t.text}{' '}
            </span>
          ) : t.k === 'p' ? (
            <span key={j} className={`p ${t.cls}`} onClick={() => onSeek(t.start)} title="пауза">
              {t.cls === 'hang' ? '⏸ ' : ''}
              {t.dur.toFixed(1).replace('.', ',')} с
            </span>
          ) : (
            <span key={j} className="s" onClick={() => onSeek(t.start)}>
              {t.label}
            </span>
          ),
        )}
      </div>
    </>
  );
}

const MARK_COLORS: Record<TimelineMarker['kind'], string> = {
  hang: 'var(--bad)',
  'mid-pause': 'var(--warn)',
  'end-pause': 'var(--good)',
  filler: 'var(--bad)',
  fast: 'var(--warn)',
  slow: 'var(--series)',
};

function Timeline({ r, onSeek, cur }: { r: Report; onSeek: (t: number) => void; cur: number }) {
  const [sel, setSel] = useState<string>('Нажмите на график или отметку — запись перемотается.');
  const W = 340;
  const H = 170;
  const L = 56;
  const R = 8;
  const T = 8;
  const plotB = 110;
  const dur = Math.max(r.durationSec, 1);
  const sx = (t: number) => L + (t / dur) * (W - L - R);
  const pts = r.timeline.points.filter((p) => p.wpm !== null) as { t: number; wpm: number }[];
  const { tempoMin, tempoMax } = zoneFrom(r);
  const hi = Math.max(200, ...pts.map((p) => p.wpm)) * 1.05;
  const sy = (v: number) => T + (1 - v / hi) * (plotB - T);
  const lanes: { kinds: TimelineMarker['kind'][]; y: number; label: string }[] = [
    { kinds: ['fast', 'slow'], y: 120, label: 'темп' },
    { kinds: ['hang', 'mid-pause', 'end-pause'], y: 136, label: 'паузы' },
    { kinds: ['filler'], y: 152, label: 'паразиты' },
  ];
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.t).toFixed(1)},${sy(p.wpm).toFixed(1)}`).join(' ');
  const onSvg = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    const t = Math.max(0, Math.min(dur, ((x - L) / (W - L - R)) * dur));
    const near = pts.reduce<{ t: number; wpm: number } | null>((b, p) => (!b || Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), null);
    setSel(`${formatDur(t)}${near ? ` · темп ≈ ${near.wpm} сл/мин` : ''}`);
    onSeek(t);
  };
  return (
    <>
      <div className="legend">
        <span><i style={{ background: 'var(--series)', height: 3 }} />темп, сл/мин</span>
        <span><i style={{ background: 'var(--zone)' }} />норма</span>
        <span><i style={{ background: 'var(--warn)' }} />ускорение / пауза посреди фразы</span>
        <span><i style={{ background: 'var(--bad)' }} />зависание / паразит</span>
        <span><i style={{ background: 'var(--good)' }} />пауза в конце фразы</span>
      </div>
      <div className="tip">{sel}</div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} onClick={onSvg} role="img" aria-label="Шкала времени">
        <rect x={L} width={W - L - R} y={sy(tempoMax)} height={sy(tempoMin) - sy(tempoMax)} fill="var(--zone)" />
        {[0, 100, 200].filter((v) => v < hi).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke="var(--line)" />
            <text x={L - 4} y={sy(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {pts.length > 1 && <path d={path} fill="none" stroke="var(--series)" strokeWidth={2} strokeLinejoin="round" />}
        {pts.length === 0 && (
          <text x={(L + W) / 2} y={60} textAnchor="middle">нет расшифровки — темп не показан</text>
        )}
        {lanes.map((ln) => (
          <g key={ln.label}>
            <text x={L - 4} y={ln.y + 4} textAnchor="end" style={{ fontSize: 9 }}>{ln.label}</text>
            <line x1={L} x2={W - R} y1={ln.y} y2={ln.y} stroke="var(--line)" />
            {r.timeline.markers
              .filter((m) => ln.kinds.includes(m.kind))
              .map((m, i) => (
                <rect
                  key={i}
                  x={sx(m.t)}
                  y={ln.y - 5}
                  width={Math.max(4, sx(m.t + m.dur) - sx(m.t))}
                  height={10}
                  rx={3}
                  fill={MARK_COLORS[m.kind]}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSel(`${formatDur(m.t)} · ${m.label}`);
                    onSeek(m.t);
                  }}
                />
              ))}
          </g>
        ))}
        <line x1={sx(cur)} x2={sx(cur)} y1={T} y2={160} stroke="var(--text-2)" strokeDasharray="3 3" />
        <text x={L} y={H - 1}>0:00</text>
        <text x={W - R} y={H - 1} textAnchor="end">{formatDur(dur)}</text>
      </svg>
    </>
  );
}

/** Упрощённая шкала для Free: блоки по 30 с — средний темп и зависания. */
function CoarseTimeline({ r, onSeek }: { r: Report; onSeek: (t: number) => void }) {
  const block = 30;
  const n = Math.max(1, Math.ceil(r.durationSec / block));
  const rows = Array.from({ length: n }, (_, i) => {
    const a = i * block;
    const b = Math.min(r.durationSec, a + block);
    const ps = r.timeline.points.filter((p) => p.t >= a && p.t < b && p.wpm !== null).map((p) => p.wpm!);
    const wpm = ps.length ? Math.round(ps.reduce((x, y) => x + y, 0) / ps.length) : null;
    const hangs = r.pauses.filter((p) => p.hang && p.start >= a && p.start < b).length;
    return { a, b, wpm, hangs };
  });
  const { tempoMin, tempoMax } = zoneFrom(r);
  return (
    <table className="cmp">
      <tbody>
        {rows.map((x) => (
          <tr key={x.a} onClick={() => onSeek(x.a)} style={{ cursor: 'pointer' }}>
            <td>{formatDur(x.a)}–{formatDur(x.b)}</td>
            <td>
              {x.wpm === null ? '—' : `${x.wpm} сл/мин`}{' '}
              {x.wpm !== null && (x.wpm > tempoMax ? '↑ быстро' : x.wpm < tempoMin ? '↓ медленно' : '✓')}
            </td>
            <td>{x.hangs ? `⏸ ${x.hangs}` : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function zoneFrom(r: Report) {
  return { tempoMin: r.tempoZone[0], tempoMax: r.tempoZone[1] };
}
