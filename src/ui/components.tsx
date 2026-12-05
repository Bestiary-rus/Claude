import { useState, type ReactNode } from 'react';
import type { Level, MetricResult } from '../analysis/types';
import { useNav } from '../nav';

export function TopBar({ title, right, noBack }: { title: string; right?: ReactNode; noBack?: boolean }) {
  const nav = useNav();
  return (
    <div className="topbar">
      {!noBack && nav.depth > 0 && (
        <button className="icon-btn" aria-label="Назад" onClick={nav.back}>
          ←
        </button>
      )}
      <div className="title">{title}</div>
      {right}
    </div>
  );
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        {children}
        <div className="spacer" />
        <button className="btn secondary block" onClick={onClose}>
          Закрыть
        </button>
      </div>
    </div>
  );
}

const LEVEL_TEXT: Record<Level, string> = { good: '✓ Норма', warn: '! Внимание', bad: '✕ Плохо', na: '— Нет данных' };

export function LevelBadge({ level }: { level: Level }) {
  return <span className={`badge ${level}`}>{LEVEL_TEXT[level]}</span>;
}

export function MetricCard({ m, locked, onUnlock }: { m: MetricResult; locked?: boolean; onUnlock?: () => void }) {
  return (
    <div className={`metric ${locked ? 'na' : m.level} ${locked ? 'locked' : ''}`} onClick={locked ? onUnlock : undefined}>
      <div className="t">{m.title}</div>
      <div className="v">{locked ? '•••' : m.value}</div>
      {!locked && <LevelBadge level={m.level} />}
      {!locked && <div className="d">{m.detail}</div>}
      {locked && <div className="lock">🔒 Доступно в Pro</div>}
    </div>
  );
}

export function scoreLevel(s: number): Level {
  return s >= 80 ? 'good' : s >= 55 ? 'warn' : 'bad';
}

export function ProgressBar({ value }: { value: number | null }) {
  return (
    <div className={`progress ${value === null ? 'indet' : ''}`}>
      <i style={{ width: `${Math.round((value ?? 0.3) * 100)}%` }} />
    </div>
  );
}

export interface ChartPoint {
  x: number; // мс времени
  y: number;
  label: string;
}

/**
 * Линейный график одной метрики во времени: одна серия → без легенды (название — в заголовке),
 * зелёная полоса — норма, нажатие на точку показывает значение.
 */
export function LineChart({
  points,
  zone,
  yMin,
  yMax,
  unit,
  onPick,
}: {
  points: ChartPoint[];
  zone?: [number, number];
  yMin?: number;
  yMax?: number;
  unit: string;
  onPick?: (i: number) => void;
}) {
  const [sel, setSel] = useState<number | null>(null);
  if (points.length === 0) return <p className="muted small">Пока нет данных.</p>;
  const W = 340;
  const H = 150;
  const L = 34;
  const R = 10;
  const T = 10;
  const B = 22;
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys, ...(zone ? [zone[0]] : []));
  let hi = Math.max(...ys, ...(zone ? [zone[1]] : []));
  if (yMin !== undefined) lo = Math.min(lo, yMin);
  if (yMax !== undefined) hi = Math.max(hi, yMax);
  if (hi - lo < 1e-6) {
    hi += 1;
    lo -= 1;
  }
  const pad = (hi - lo) * 0.1;
  lo -= pad;
  hi += pad;
  if (yMin !== undefined) lo = Math.max(lo, yMin);
  if (yMax !== undefined) hi = Math.min(hi, yMax);
  const n = points.length;
  const sx = (i: number) => (n === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const sy = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad].map((v) => Math.round(v));
  const pick = (i: number) => {
    setSel(i);
    onPick?.(i);
  };
  const s = sel !== null ? points[sel] : points[n - 1];
  return (
    <div>
      <div className="tip">
        {s.label}: <b>{Math.round(s.y)}</b> {unit}
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="График">
        {zone && <rect x={L} width={W - L - R} y={sy(zone[1])} height={Math.max(0, sy(zone[0]) - sy(zone[1]))} fill="var(--zone)" />}
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 6} y={sy(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--series)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={i} onClick={() => pick(i)} style={{ cursor: 'pointer' }}>
            <circle cx={sx(i)} cy={sy(p.y)} r={14} fill="transparent" />
            <circle
              cx={sx(i)}
              cy={sy(p.y)}
              r={i === (sel ?? n - 1) ? 6 : 4}
              fill="var(--series)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
          </g>
        ))}
        <text x={L} y={H - 6}>
          {points[0].label}
        </text>
        {n > 1 && (
          <text x={W - R} y={H - 6} textAnchor="end">
            {points[n - 1].label}
          </text>
        )}
      </svg>
    </div>
  );
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fmtDay(ts: number): string {
  return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
