/**
 * Простая навигация на стеке экранов без URL-маршрутов: адрес не меняется,
 * поэтому не конфликтует с параметрами Telegram в #hash и работает на любом пути.
 * Системная кнопка «Назад» Android работает через history.pushState.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExerciseId } from './config/plans';

export type Route =
  | { name: 'home' }
  | { name: 'exercises' }
  | { name: 'progress' }
  | { name: 'more' }
  | { name: 'record'; exercise?: ExerciseId; targetSec?: number | null }
  | { name: 'report'; id: string; fresh?: boolean }
  | { name: 'pro' }
  | { name: 'settings-fillers' }
  | { name: 'presentation' }
  | { name: 'privacy' }
  | { name: 'consent' }
  | { name: 'about-score' };

export const TABS: Route['name'][] = ['home', 'exercises', 'progress', 'more'];

interface Nav {
  route: Route;
  depth: number;
  push(r: Route): void;
  replace(r: Route): void;
  back(): void;
  tab(r: Route): void;
  /** Запретить уход с экрана (например, во время записи): вернуть false из обработчика. */
  setGuard(g: (() => boolean) | null): void;
}

const Ctx = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const guard = useRef<(() => boolean) | null>(null);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  useEffect(() => {
    history.replaceState({ depth: 0 }, '');
    const onPop = () => {
      const s = stackRef.current;
      if (s.length <= 1) return;
      if (guard.current && !guard.current()) {
        history.pushState({ depth: s.length - 1 }, '');
        return;
      }
      setStack(s.slice(0, -1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const push = useCallback((r: Route) => {
    history.pushState({ depth: stackRef.current.length }, '');
    setStack((s) => [...s, r]);
    window.scrollTo(0, 0);
  }, []);
  const replace = useCallback((r: Route) => {
    setStack((s) => [...s.slice(0, -1), r]);
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => {
    if (stackRef.current.length > 1) history.back();
  }, []);
  const tab = useCallback((r: Route) => {
    // Записей в истории браузера должно быть не меньше, чем экранов в стеке,
    // иначе «Назад» закроет приложение раньше времени. Лишние записи безвредны.
    if (r.name !== 'home' && stackRef.current.length === 1) history.pushState({ depth: 1 }, '');
    setStack([{ name: 'home' }, ...(r.name === 'home' ? [] : [r])]);
    window.scrollTo(0, 0);
  }, []);
  const setGuard = useCallback((g: (() => boolean) | null) => {
    guard.current = g;
  }, []);

  const route = stack[stack.length - 1];
  return <Ctx.Provider value={{ route, depth: stack.length - 1, push, replace, back, tab, setGuard }}>{children}</Ctx.Provider>;
}

export function useNav(): Nav {
  const n = useContext(Ctx);
  if (!n) throw new Error('NavProvider missing');
  return n;
}
