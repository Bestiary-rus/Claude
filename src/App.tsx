import { useEffect, useState } from 'react';
import { ConsentScreen, PrivacyScreen } from './legal/LegalScreens';
import { NavProvider, TABS, useNav, type Route } from './nav';
import { initTelegram, isTelegram, setTelegramBack } from './platform/telegram';
import { ExercisesScreen, HomeScreen, ProgressScreen } from './screens/MainScreens';
import { PresentationScreen } from './screens/PresentationScreen';
import { RecordScreen } from './screens/RecordScreen';
import { ReportScreen } from './screens/ReportScreen';
import { FillersScreen, MoreScreen, ProScreen } from './screens/SettingsScreens';
import { useSettings } from './storage/settings';

const TG_VARS: [string, string][] = [
  ['bg_color', '--bg'],
  ['secondary_bg_color', '--surface-2'],
  ['section_bg_color', '--surface'],
  ['text_color', '--text'],
  ['hint_color', '--text-2'],
  ['button_color', '--accent'],
  ['button_text_color', '--accent-text'],
  ['link_color', '--series'],
];

function useTheme() {
  const { theme } = useSettings();
  const [tgDark, setTgDark] = useState<boolean | null>(null);
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq?.addEventListener?.('change', on);
    initTelegram((dark, params) => {
      setTgDark(dark);
      const root = document.documentElement;
      for (const [k, v] of TG_VARS) if (params[k]) root.style.setProperty(v, params[k]);
    });
    return () => mq?.removeEventListener?.('change', on);
  }, []);

  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'auto' && (tgDark ?? sysDark));
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    // Цвета Telegram применяем только в режиме «как в Telegram»
    if (theme !== 'auto') for (const [, v] of TG_VARS) root.style.removeProperty(v);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#12141a' : '#f4f5f7');
  }, [theme, tgDark, sysDark]);
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <HomeScreen />;
    case 'exercises':
      return <ExercisesScreen />;
    case 'progress':
      return <ProgressScreen />;
    case 'more':
      return <MoreScreen />;
    case 'record':
      return <RecordScreen exercise={route.exercise} targetSec={route.targetSec} />;
    case 'report':
      return <ReportScreen id={route.id} fresh={route.fresh} />;
    case 'pro':
      return <ProScreen />;
    case 'settings-fillers':
      return <FillersScreen />;
    case 'presentation':
      return <PresentationScreen />;
    case 'privacy':
      return <PrivacyScreen />;
    case 'consent':
      return <ConsentScreen />;
    default:
      return <HomeScreen />;
  }
}

function Shell() {
  const nav = useNav();
  useTheme();
  const showTabs = TABS.includes(nav.route.name);
  useEffect(() => {
    if (isTelegram()) setTelegramBack(nav.depth > 0 && !showTabs, nav.back);
  }, [nav.depth, showTabs, nav.back, nav.route]);

  const tabs: { r: Route; ico: string; label: string }[] = [
    { r: { name: 'home' }, ico: '🎙️', label: 'Главная' },
    { r: { name: 'exercises' }, ico: '🏋️', label: 'Упражнения' },
    { r: { name: 'progress' }, ico: '📈', label: 'Прогресс' },
    { r: { name: 'more' }, ico: '⚙️', label: 'Ещё' },
  ];
  return (
    <div className="app">
      <Screen key={JSON.stringify(nav.route)} route={nav.route} />
      {showTabs && (
        <nav className="tabbar">
          <div className="tabbar-inner">
            {tabs.map((t) => (
              <button key={t.r.name} className={`tab ${nav.route.name === t.r.name ? 'on' : ''}`} onClick={() => nav.tab(t.r)}>
                <span className="ico" aria-hidden>
                  {t.ico}
                </span>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

export default function App() {
  return (
    <NavProvider>
      <Shell />
    </NavProvider>
  );
}
