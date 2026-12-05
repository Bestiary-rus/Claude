import { useEffect, useMemo, useState } from 'react';
import { formatDur } from '../analysis/analyze';
import type { MetricKey } from '../analysis/types';
import { useEntitlement } from '../billing/useBilling';
import { EXERCISES } from '../content/exercises';
import { useNav } from '../nav';
import { countThisWeek, deleteRecording, listRecordings, streakDays, type RecordingMeta } from '../storage/db';
import { useSettings } from '../storage/settings';
import { ModelCard } from '../ui/ModelCard';
import { LineChart, TopBar, fmtDate, fmtDay, plural, scoreLevel } from '../ui/components';

function useRecordings() {
  const [list, setList] = useState<RecordingMeta[] | null>(null);
  const reload = () => listRecordings().then(setList);
  useEffect(() => {
    reload();
  }, []);
  return { list, reload };
}

export function HomeScreen() {
  const nav = useNav();
  const { list } = useRecordings();
  const { plan, isPro } = useEntitlement();
  const last = list?.[0];
  const streak = list ? streakDays(list) : 0;
  const week = list ? countThisWeek(list) : 0;
  return (
    <div className="screen">
      <h1>Тренажёр выступлений</h1>
      <p className="muted">Говорите — приложение разберёт темп, паузы, слова-паразиты и интонацию. Всё на телефоне.</p>

      <div className="rec-wrap">
        <button className="rec-btn" onClick={() => nav.push({ name: 'record' })} aria-label="Новая запись">
          🎙️
          <br />
          Записать
        </button>
      </div>

      <ModelCard />

      <div className="stat-row" style={{ marginBottom: 12 }}>
        <div className="stat">
          <b>{streak}</b>
          <span>{plural(streak, 'день', 'дня', 'дней')} подряд</span>
        </div>
        <div className="stat">
          <b>{last ? last.report.score : '—'}</b>
          <span>последняя оценка</span>
        </div>
        <div className="stat">
          <b>
            {week}
            {plan.recordingsPerWeek !== null ? `/${plan.recordingsPerWeek}` : ''}
          </b>
          <span>за неделю</span>
        </div>
      </div>

      {last && (
        <div className="card clickable" onClick={() => nav.push({ name: 'report', id: last.id })}>
          <div className="muted small">Последняя запись · {fmtDate(last.createdAt)}</div>
          <div style={{ fontWeight: 600 }}>{last.title}</div>
          <div className="small">{last.report.tips[0]}</div>
        </div>
      )}

      <div className="card clickable" onClick={() => nav.tab({ name: 'exercises' })}>
        <b>Упражнения</b>
        <div className="small muted">Минута на тему, чистая речь, темп, паузы, дикция, своя презентация</div>
      </div>
      {!isPro && (
        <div className="card clickable" onClick={() => nav.push({ name: 'pro' })}>
          <b>Pro</b>
          <div className="small muted">Без лимитов, записи до 20 минут, выразительность, вся история и графики, PDF</div>
        </div>
      )}
    </div>
  );
}

export function ExercisesScreen() {
  const nav = useNav();
  const { plan } = useEntitlement();
  return (
    <div className="screen">
      <h1>Упражнения</h1>
      {EXERCISES.map((e) => {
        const locked = !plan.exercises.includes(e.id);
        return (
          <div
            key={e.id}
            className="card clickable list-item"
            onClick={() =>
              locked ? nav.push({ name: 'pro' }) : nav.push(e.id === 'presentation' ? { name: 'presentation' } : { name: 'record', exercise: e.id })
            }
          >
            <div className="score-sm" aria-hidden>
              {e.icon}
            </div>
            <div className="grow">
              <b>{e.title}</b> {locked && <span className="badge na">🔒 Pro</span>}
              <div className="small muted">{e.short}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CHART_METRICS: { key: MetricKey | 'score'; title: string; unit: string }[] = [
  { key: 'score', title: 'Итоговая оценка', unit: 'из 100' },
  { key: 'tempo', title: 'Темп', unit: 'сл/мин' },
  { key: 'fillers', title: 'Паразиты на 100 слов', unit: 'на 100 слов' },
  { key: 'pauses', title: 'Зависания', unit: 'шт.' },
  { key: 'expressiveness', title: 'Разброс тона', unit: 'полутона' },
  { key: 'volume', title: 'Громкость', unit: 'дБ' },
  { key: 'time', title: 'Отклонение от цели', unit: '%' },
];

function metricValue(r: RecordingMeta, key: MetricKey | 'score'): number | null {
  const raw = r.report.raw;
  switch (key) {
    case 'score':
      return r.report.score;
    case 'tempo':
      return raw.wpm;
    case 'fillers':
      return raw.fillersPer100;
    case 'pauses':
      return raw.hangs;
    case 'expressiveness':
      return raw.pitchStdSt;
    case 'volume':
      return raw.meanDb;
    case 'time':
      return raw.timeDeviation === null ? null : raw.timeDeviation * 100;
  }
}

export function ProgressScreen() {
  const nav = useNav();
  const { list, reload } = useRecordings();
  const { plan, isPro } = useEntitlement();
  const settings = useSettings();
  const [metric, setMetric] = useState<MetricKey | 'score'>('score');
  const visible = useMemo(() => (list ? (plan.historyVisible === null ? list : list.slice(0, plan.historyVisible)) : []), [list, plan]);
  const hidden = list ? list.length - visible.length : 0;
  const series = useMemo(
    () =>
      [...visible]
        .reverse()
        .map((r) => ({ r, v: metricValue(r, metric) }))
        .filter((x) => x.v !== null)
        .map((x) => ({ x: x.r.createdAt, y: x.v!, label: fmtDay(x.r.createdAt) })),
    [visible, metric],
  );
  if (!list) return <div className="screen"><h1>Прогресс</h1></div>;
  const m = CHART_METRICS.find((c) => c.key === metric)!;
  const chartLocked = !isPro && metric !== 'score';
  return (
    <div className="screen">
      <h1>Прогресс</h1>
      <div className="stat-row" style={{ marginBottom: 12 }}>
        <div className="stat">
          <b>{streakDays(list)}</b>
          <span>{plural(streakDays(list), 'день', 'дня', 'дней')} подряд</span>
        </div>
        <div className="stat">
          <b>{list.length}</b>
          <span>{plural(list.length, 'запись', 'записи', 'записей')} всего</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card center">
          <p>Здесь появятся ваши записи и графики.</p>
          <button className="btn" onClick={() => nav.push({ name: 'record' })}>
            Сделать первую запись
          </button>
        </div>
      ) : (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{m.title}</h3>
            <div className="chips" style={{ marginBottom: 8 }}>
              {CHART_METRICS.map((c) => (
                <button key={c.key} className={`chip ${metric === c.key ? 'on' : ''}`} style={{ minHeight: 36, fontSize: 14 }} onClick={() => setMetric(c.key)}>
                  {c.title}
                  {!isPro && c.key !== 'score' ? ' 🔒' : ''}
                </button>
              ))}
            </div>
            {chartLocked ? (
              <div className="banner">
                Графики по каждой метрике — в Pro.{' '}
                <a href="#" onClick={(e) => (e.preventDefault(), nav.push({ name: 'pro' }))}>
                  Подробнее
                </a>
              </div>
            ) : (
              <LineChart
                points={series}
                unit={m.unit}
                zone={
                  metric === 'tempo'
                    ? [settings.analysis.tempoMin, settings.analysis.tempoMax]
                    : metric === 'score'
                      ? [80, 100]
                      : metric === 'time'
                        ? [-10, 10]
                        : undefined
                }
                yMin={metric === 'score' || metric === 'fillers' || metric === 'pauses' ? 0 : undefined}
                yMax={metric === 'score' ? 100 : undefined}
                onPick={(i) => {
                  const rec = [...visible].reverse().filter((r) => metricValue(r, metric) !== null)[i];
                  if (rec) nav.push({ name: 'report', id: rec.id });
                }}
              />
            )}
            <p className="small muted">Зелёная полоса — норма. Нажмите на точку, чтобы открыть отчёт.</p>
          </div>

          <h2>История</h2>
          {visible.map((r) => (
            <div key={r.id} className="card tight clickable list-item" onClick={() => nav.push({ name: 'report', id: r.id })}>
              <div className={`score-sm`} style={{ color: `var(--${scoreLevel(r.report.score)}-ink)` }}>
                {r.report.score}
              </div>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{r.title}</div>
                <div className="small muted">
                  {fmtDate(r.createdAt)} · {formatDur(r.report.durationSec)}
                  {r.report.raw.wpm ? ` · ${r.report.raw.wpm} сл/мин` : ''}
                </div>
              </div>
              <button
                className="icon-btn"
                aria-label="Удалить"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (!window.confirm(`Удалить «${r.title}»?`)) return;
                  await deleteRecording(r.id);
                  reload();
                }}
              >
                🗑
              </button>
            </div>
          ))}
          {hidden > 0 && (
            <div className="banner">
              Ещё {hidden} {plural(hidden, 'запись', 'записи', 'записей')} скрыто: в Free видны последние {plan.historyVisible}. Записи не удалены —
              они появятся в Pro.{' '}
              <a href="#" onClick={(e) => (e.preventDefault(), nav.push({ name: 'pro' }))}>
                Подробнее
              </a>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function TopBarScreen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="screen no-tabs">
      <TopBar title={title} />
      {children}
    </div>
  );
}
