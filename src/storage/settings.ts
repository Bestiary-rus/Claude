/** Настройки пользователя (localStorage — маленькие и нужны синхронно). */
import { useSyncExternalStore } from 'react';
import { DEFAULT_ANALYSIS, type AnalysisSettings } from '../config/defaults';

export type ThemePref = 'auto' | 'light' | 'dark';

export interface Settings {
  analysis: AnalysisSettings;
  theme: ThemePref;
  consentAt: number | null; // когда принято согласие на обработку данных
  lastTargetSec: number | null;
}

const KEY = 'speech-trainer:settings:v1';
const DEFAULTS: Settings = { analysis: DEFAULT_ANALYSIS, theme: 'auto', consentAt: null, lastTargetSec: 60 };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULTS, ...p, analysis: { ...DEFAULT_ANALYSIS, ...(p.analysis ?? {}) } };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const subs = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  const p = typeof patch === 'function' ? patch(current) : patch;
  current = { ...current, ...p };
  localStorage.setItem(KEY, JSON.stringify(current));
  subs.forEach((f) => f());
}

export function resetSettings() {
  localStorage.removeItem(KEY);
  current = { ...DEFAULTS, consentAt: current.consentAt };
  localStorage.setItem(KEY, JSON.stringify(current));
  subs.forEach((f) => f());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
}
