/* ---------- разделы: боковое меню и нижняя панель раздела ----------
   Приложение состоит из разделов (бюджет, пароли, люди, файлы). Боковое меню (свайп вправо или кнопка ☰) переключает раздел,
   нижняя панель — главные экраны раздела, а справа в ней всегда «Меню» — все функции приложения на одном экране (51-menu.js).
   На широком экране (компьютер) боковое меню всегда открыто слева, нижней панели нет. */
const MENU_TAB = ['menu', '🧭', 'Меню', () => openMenu()];
const SECTIONS = {
  budget: {
    icon: '💰', name: 'Бюджет', sub: 'Счета, операции, аналитика',
    tabs: [['home', '🏠', 'Главная'], ['tx', '📋', 'Операции'], '+', ['stats', '📊', 'Аналитика'], MENU_TAB],
    add: () => openTxForm(), addLabel: () => 'Новая операция',
    screens: ['home', 'tx', 'stats', 'plans', 'forecast', 'whatif', 'timemachine', 'inflation', 'subs', 'goals', 'debts', 'loans', 'worth', 'cards', 'splits', 'split',
      'accounts', 'cats', 'tags', 'report', 'trash', 'profiles']
  },
  vault: {
    icon: '🔑', name: 'Пароли', sub: 'Логины, 2FA, документы',
    tabs: [['vault', '🔑', 'Записи'], ['pwhealth', '🛡️', 'Проверка'], '+', ['', '🎲', 'Генератор', () => { if (dek) openGenerator(); else go('vault', true); }], MENU_TAB],
    add: () => newLogin(), addLabel: () => 'Новая запись',
    extra: [['pwtrash', '🗑️', 'Корзина']],
    screens: ['vault', 'login', 'pwhealth', 'pwtrash', 'crack']
  },
  people: {
    icon: '👥', name: 'Люди и даты', sub: 'Знакомые, календарь, напоминания',
    tabs: [['people', '👥', 'Люди'], ['calendar', '📅', 'Календарь'], '+', ['pdates', '🎂', 'Даты'], MENU_TAB],
    add: () => { if (['calendar', 'remind'].indexOf(navStack[navStack.length - 1]) >= 0) calEventForm(todayStr()); else openPersonForm(); },
    addLabel: () => ['calendar', 'remind'].indexOf(navStack[navStack.length - 1]) >= 0 ? 'Памятная дата' : 'Новый человек',
    extra: [['countdowns', '⏳', 'Отсчёты'], ['remind', '🔔', 'Напоминания']],
    screens: ['people', 'person', 'pdates', 'ptrash', 'calendar', 'remind', 'skills', 'countdowns']
  },
  files: {
    icon: '📁', name: 'Файлы', sub: 'Фото, музыка, видео, документы',
    tabs: [['files', '📁', 'Все'], ['fmedia', '🖼️', 'Фото и видео'], '+', ['faudio', '🎵', 'Музыка'], MENU_TAB],
    add: () => pickDocs(), addLabel: () => 'Добавить файлы',
    extra: [['fdocs', '📄', 'Документы']],
    screens: ['files', 'fmedia', 'faudio', 'fdocs']
  }
};
/** Общие экраны — не относятся к разделу, нижняя панель остаётся от того раздела, где был человек. */
const MENU_EXTRA = [
  ['Полезное', [['meds', '💊', 'Аптечка'], ['courses', '⏰', 'Курс лечения'], ['medcard', '🚑', 'Медкарта'], ['recap', '🎁', 'Итоги года'], ['ach', '🏆', 'Достижения']]],
  ['Приложение', [['settings', '⚙️', 'Настройки'], ['backup', '💾', 'Копия базы'], ['journal', '📜', 'Журнал входов'], ['feedback', '✉️', 'Обратная связь'], ['about', 'ℹ️', 'О приложении']]]];
let section = 'budget', navDrawn = '';
const sectionOf = name => { for (const k in SECTIONS) if (SECTIONS[k].screens.indexOf(name) >= 0) return k; return ''; };
const sectionHome = k => SECTIONS[k].tabs[0][0];
const wideScreen = () => window.matchMedia('(min-width: 960px)').matches;

/** Нижняя панель текущего раздела и отметки в меню. Вызывается после каждой отрисовки экрана. */
function drawNav() {
  const top = navStack[0], name = navStack[navStack.length - 1];
  section = sectionOf(name) || sectionOf(top) || section;   // раздел — по открытому экрану (пароли могли открыть плиткой с главной)
  const S = SECTIONS[section], nav = $('nav');
  if (navDrawn !== section) {
    navDrawn = section;
    nav.textContent = '';
    S.tabs.forEach(t => {
      if (t === '+') { nav.appendChild(el('button', { id: 'navAdd', 'aria-label': 'Добавить', title: S.addLabel(), onclick: () => SECTIONS[section].add() }, '＋')); return; }
      const b = el('button', { 'data-go': t[0] || null, onclick: () => { if (t[3]) t[3](); else go(t[0], true); } }, el('span', null, t[1]), el('em', null, t[2]));
      nav.appendChild(b);
    });
  }
  const cur = S.tabs.some(t => t[0] === name) ? name : top;
  nav.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === cur));
  drawDrawer();
}

/** На компьютере экран — сетка колонок. Карточка без пары растягивается на свободное место в ряду, чтобы справа не оставалось пустоты. */
function fitGrid() {
  const v = $('view');
  [].forEach.call(v.querySelectorAll(':scope > [data-span]'), c => { c.style.gridColumn = ''; c.removeAttribute('data-span'); });
  if (!wideScreen()) return;
  const cols = getComputedStyle(v).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  if (cols < 2) return;
  let run = [];
  const flush = () => {
    const r = run.length % cols;
    if (r) { const last = run[run.length - 1]; last.style.gridColumn = 'span ' + (cols - r + 1); last.setAttribute('data-span', '1'); }
    run = [];
  };
  [].forEach.call(v.children, c => {
    if (c.matches('.card:not(.hero):not(.wide)')) run.push(c); else flush();
  });
  flush();
}
let fitTimer = 0;
window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitGrid, 120); });

/* ----- боковое меню ----- */
function drawDrawer() {
  const d = $('drawer');
  if (!d) return;
  const top = navStack[0];
  d.textContent = '';
  d.appendChild(el('div', { class: 'dhead' }, el('span', { class: 'dlogo', 'aria-hidden': 'true' }, '🛡️'),
    el('span', { class: 't' }, el('b', null, APP_NAME), el('small', null, 'Версия ' + APP_VERSION)),
    el('button', { class: 'ghost dclose', 'aria-label': 'Закрыть меню', onclick: closeDrawer }, '✕')));
  d.appendChild(el('button', { class: 'dsearch', onclick: () => { closeDrawer(); openMenu(true); } }, el('span', { 'aria-hidden': 'true' }, '🔍'), 'Найти функцию…'));
  const S = SECTIONS[section];
  d.appendChild(el('div', { class: 'dadds' },
    el('button', { class: 'primary dadd', onclick: () => { closeDrawer(); S.add(); } }, '＋ ' + S.addLabel()),
    section === 'budget' ? el('button', { class: 'dadd dscan', title: 'Сканировать чек или квитанцию', onclick: () => { closeDrawer(); openTxForm({ scan: true }); } }, '🧾 Чек') : null));
  d.appendChild(el('div', { class: 'dcap' }, 'Разделы'));
  Object.keys(SECTIONS).forEach(k => {
    const X = SECTIONS[k], on = k === section && !!(sectionOf(top) || sectionOf(navStack[navStack.length - 1]));
    d.appendChild(el('button', { class: 'ditem' + (on ? ' on' : ''), 'data-go': sectionHome(k), 'data-sec': k, onclick: () => { closeDrawer(); go(sectionHome(k), true); } },
      el('span', { class: 'ic' }, X.icon), el('span', { class: 't' }, el('b', null, X.name), el('small', null, X.sub))));
    if (k === section) {   // на компьютере под разделом — его экраны (на телефоне они в нижней панели)
      const sub = el('div', { class: 'dsub' });
      X.tabs.concat(X.extra || []).forEach(t => {
        if (t === '+' || t === MENU_TAB) return;
        sub.appendChild(el('button', { class: t[0] && (t[0] === navStack[navStack.length - 1] || t[0] === top) ? 'on' : '', 'data-go': t[0] || null, onclick: () => { closeDrawer(); if (t[3]) t[3](); else go(t[0], true); } }, el('span', null, t[1]), t[2]));
      });
      d.appendChild(sub);
    }
  });
  d.appendChild(el('button', { class: 'ditem dall' + (top === 'menu' ? ' on' : ''), 'data-go': 'menu', onclick: () => { closeDrawer(); openMenu(); } },
    el('span', { class: 'ic' }, '🧭'), el('span', { class: 't' }, el('b', null, 'Все функции'), el('small', null, 'Всё приложение на одном экране'))));
  MENU_EXTRA.forEach(g => {
    d.appendChild(el('div', { class: 'dcap' }, g[0]));
    g[1].forEach(x => d.appendChild(el('button', { class: 'ditem small' + (top === x[0] ? ' on' : ''), 'data-go': x[0], onclick: () => { closeDrawer(); go(x[0], true); } },
      el('span', { class: 'ic' }, x[1]), el('span', { class: 't' }, el('b', null, x[2])))));
  });
  if (dek) d.appendChild(el('button', { class: 'ditem small dlock', onclick: () => { closeDrawer(); lockNow(); } }, el('span', { class: 'ic' }, '🔒'), el('span', { class: 't' }, el('b', null, 'Заблокировать'))));
  if (typeof i18nApply === 'function') i18nApply(d);
}
function openDrawer() {
  if (wideScreen()) return;
  drawDrawer();
  document.body.classList.add('drawer-open');
  bump('drawer');
  $('scrim').hidden = false;
}
function closeDrawer() {
  document.body.classList.remove('drawer-open');
  const s = $('scrim'); if (s) s.hidden = true;
}
const drawerOpen = () => document.body.classList.contains('drawer-open');

/* ----- свайп: вправо — открыть меню, влево — закрыть ----- */
(function swipe() {
  let x0 = 0, y0 = 0, ok = false;
  const blocked = t => !!(t.closest && t.closest('.hscroll,.recapslides,.sheetwrap,.viewer,input,textarea,select,.chart,.donut,svg,.cal,#lock,.consent'));
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    ok = e.touches.length === 1 && !blocked(e.target) && ($('app') && !$('app').hidden);
    x0 = t.clientX; y0 = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!ok || wideScreen()) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    if (dx > 0 && !drawerOpen() && x0 < window.innerWidth * 0.45) openDrawer();
    else if (dx < 0 && drawerOpen()) closeDrawer();
  }, { passive: true });
})();
