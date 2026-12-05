/**
 * Telegram Mini App. SDK подгружается только если приложение открыто внутри Telegram,
 * в обычном браузере никакого кода Telegram не выполняется.
 */
type TgWebApp = (typeof import('@twa-dev/sdk'))['default'];

let tg: TgWebApp | null = null;

export function looksLikeTelegram(): boolean {
  const h = window.location.hash + window.location.search;
  return /tgWebApp(Data|Platform|Version)/.test(h) || 'TelegramWebviewProxy' in window;
}

export async function initTelegram(onTheme: (dark: boolean, params: Record<string, string>) => void): Promise<TgWebApp | null> {
  if (!looksLikeTelegram()) return null;
  try {
    const mod = await import('@twa-dev/sdk');
    const app = mod.default;
    if (!app?.initData && app?.platform === 'unknown') return null;
    tg = app;
    app.ready();
    app.expand();
    if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes();
    const apply = () => onTheme(app.colorScheme === 'dark', app.themeParams as unknown as Record<string, string>);
    apply();
    app.onEvent('themeChanged', apply);
    return app;
  } catch {
    return null;
  }
}

export function telegram(): TgWebApp | null {
  return tg;
}

export function isTelegram(): boolean {
  return tg !== null;
}

export function haptic(kind: 'light' | 'medium' | 'success' | 'warning' | 'error') {
  if (tg?.HapticFeedback) {
    if (kind === 'light' || kind === 'medium') tg.HapticFeedback.impactOccurred(kind);
    else tg.HapticFeedback.notificationOccurred(kind);
  } else if ('vibrate' in navigator) {
    navigator.vibrate(kind === 'warning' ? [80, 60, 80] : kind === 'error' ? 200 : 30);
  }
}

/** Ссылка на это же приложение без параметров Telegram. */
export function selfUrl(): string {
  const u = new URL(window.location.href);
  u.hash = '';
  return u.toString();
}

/** Открыть приложение во внешнем браузере (из Telegram). */
export function openExternally() {
  const url = selfUrl();
  if (tg) tg.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Кнопка «Назад» Telegram: показываем на всех экранах, кроме главного. */
let backHandler: (() => void) | null = null;
export function setTelegramBack(visible: boolean, onBack: () => void) {
  if (!tg) return;
  if (backHandler) tg.BackButton.offClick(backHandler);
  backHandler = onBack;
  tg.BackButton.onClick(onBack);
  if (visible) tg.BackButton.show();
  else tg.BackButton.hide();
}

export function setClosingConfirmation(on: boolean) {
  if (!tg) return;
  if (on) tg.enableClosingConfirmation();
  else tg.disableClosingConfirmation();
}
