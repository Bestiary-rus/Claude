/* ---------- «Меню»: всё приложение на одном экране ----------
   Открывается вкладкой «Меню» в нижней панели любого раздела и строкой «Все функции» в боковом меню.
   Сверху — поиск по всем функциям, быстрые действия и разделы; ниже — все экраны плитками по группам.
   Пункт: [экран или функция, значок, название, пояснение, слова для поиска, когда показывать]. */
let menuQ = '';
const normQ = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
/** Пароли и файлы живут под мастер-паролем: без него ведём в раздел, где его ставят. */
const withVault = fn => () => { if (dek) fn(); else { go('vault', true); toast('Сначала поставьте мастер-пароль'); } };
const MENU_QUICK = [
  ['scan', '🧾', 'Сканировать чек', 'или квитанцию ЖКХ', 'чек квитанция жкх qr куар кассовый скан камера коммуналка платёжка', () => openTxForm({ scan: true })],
  ['op', '➕', 'Новая операция', 'Расход, доход, перевод', 'добавить записать трата расход доход перевод покупка', () => openTxForm()],
  ['pw', '🔑', 'Новый пароль', 'Логин, документ, Wi‑Fi', 'добавить запись логин пароль документ паспорт wifi', () => newLogin()],
  ['otp', '📷', 'QR-код 2FA', 'Код подтверждения входа', '2fa totp authenticator двухфакторная код подтверждения аутентификатор', withVault(() => scanOtpAnywhere())]];
const kidMenu = ['tx', 'stats', 'goals', 'cats', 'trash', 'profiles'];
const MENU_GROUPS = [
  ['money', '💰 Деньги', 145, [
    ['tx', '📋', 'Операции', 'Все доходы и расходы', 'траты покупки история список'],
    ['stats', '📊', 'Аналитика', 'Графики по категориям', 'статистика диаграмма график структура'],
    ['plans', '🗓️', 'Планы', 'Будущие и повторяющиеся платежи', 'запланировать аренда зарплата платеж'],
    ['forecast', '🔮', 'Прогноз', 'Сколько денег будет через месяцы', 'будущее остаток хватит'],
    ['subs', '🔁', 'Подписки', 'Что списывается само', 'сервисы ежемесячно автоплатеж'],
    ['goals', '🎯', 'Цели', 'На что копим', 'копилка накопления мечта'],
    ['debts', '🤝', 'Долги', 'Кто кому должен', 'занял одолжил вернуть'],
    ['loans', '🏦', 'Кредиты и вклады', 'Графики платежей и проценты', 'ипотека депозит кредит вклад процент'],
    ['worth', '🏛️', 'Капитал', 'Всё, что есть, минус долги', 'имущество состояние активы'],
    ['cards', '💳', 'Мои карты', 'Банковские и бонусные', 'скидочные штрихкод карта лояльности'],
    ['splits', '🍕', 'Раздел счёта', 'Кто кому должен после ужина', 'поездка компания поделить скинуться']]],
  ['calc', '🧮 Расчёты', 265, [
    ['whatif', '🧮', 'Что будет, если…', 'Калькулятор целей, кредита, экономии', 'калькулятор посчитать'],
    ['timemachine', '🕰️', 'Машина времени', 'Если бы траты шли на вклад', 'вклад сэкономить привычки'],
    ['inflation', '📈', 'Личная инфляция', 'Как дорожают ваши покупки', 'цены подорожание'],
    ['report', '🖨️', 'Отчёт за месяц', 'Напечатать или сохранить в PDF', 'печать pdf распечатать']]],
  ['setup', '🛠️ Настройка бюджета', 215, [
    ['accounts', '👛', 'Счета', 'Наличные, карты, вклады', 'кошелек баланс счет'],
    ['cats', '🗂️', 'Категории и лимиты', 'Статьи доходов и расходов', 'лимит бюджет категория'],
    ['tags', '🏷️', 'Метки', 'Свои пометки к операциям', 'теги ярлыки'],
    ['profiles', '👥', 'Профили', 'Личный, семейный, детский', 'семья ребенок детский'],
    ['trash', '🗑️', 'Корзина операций', 'Удалённые за 30 дней', 'удаленные восстановить вернуть']]],
  ['vault', '🔑 Пароли', 38, [
    ['vault', '🔑', 'Записи', 'Логины, документы, Wi‑Fi', 'пароли логины сейф'],
    ['pwhealth', '🛡️', 'Проверка паролей', 'Слабые, повторы, старые', 'безопасность слабые повторы надежность'],
    [withVault(() => openGenerator()), '🎲', 'Генератор', 'Надёжный пароль за секунду', 'придумать сгенерировать'],
    ['crack', '🕹️', 'Взломай сам себя', 'Как подбирают ваши пароли', 'взлом игра подбор хакер'],
    [withVault(() => scanOtpAnywhere()), '📷', 'QR-код 2FA', 'Добавить код подтверждения', '2fa totp authenticator двухфакторная google'],
    [withVault(() => vaultMenu()), '📥', 'Импорт, экспорт', 'Bitwarden, Chrome, KeePass, автозаполнение', 'перенос автозаполнение принять поделиться bitwarden keepass chrome'],
    ['pwtrash', '🗑️', 'Корзина паролей', 'Удалённые записи', 'удаленные восстановить']]],
  ['people', '👥 Люди и даты', 205, [
    ['people', '👥', 'Люди', 'Знакомые и контакты', 'друзья контакты знакомые'],
    ['calendar', '📅', 'Календарь', 'Дни рождения, праздники, события', 'даты события праздники'],
    ['pdates', '🎂', 'Даты', 'Дни рождения и годовщины', 'юбилей годовщина день рождения знакомства'],
    ['countdowns', '⏳', 'Отсчёты', '«До отпуска 23 дня» — на главной', 'отсчет обратный сколько осталось дней отпуск свадьба ждать событие таймер'],
    ['skills', '🛠', 'Кто что умеет', 'Кто поможет с машиной, ремонтом, налогами', 'умения навыки помощь мастер специалист электрик юрист помочь'],
    ['remind', '🔔', 'Напоминания', 'Уведомления о датах', 'уведомления push'],
    ['ptrash', '🗑️', 'Корзина людей', 'Удалённые карточки', 'удаленные восстановить']]],
  ['files', '📁 Файлы', 175, [
    ['files', '📁', 'Все файлы', 'Любые файлы до 500 МБ', 'хранилище'],
    ['fmedia', '🖼️', 'Фото и видео', 'Сеткой, на весь экран', 'фотографии картинки видео галерея'],
    ['faudio', '🎵', 'Музыка', 'Встроенный плеер', 'песни аудио плеер'],
    ['fdocs', '📄', 'Документы', 'PDF, таблицы, архивы', 'pdf word excel архив']]],
  ['useful', '✨ Полезное', 330, [
    ['meds', '💊', 'Аптечка', 'Сроки годности лекарств', 'лекарства таблетки срок годности здоровье'],
    ['courses', '⏰', 'Курс лечения', 'Таблетки по расписанию с напоминаниями', 'курс прием приём таблетки антибиотик расписание лечение напоминание'],
    ['medcard', '🚑', 'Экстренная медкарта', 'Группа крови, аллергии, кому звонить', 'медкарта группа крови аллергия скорая экстренная врач резус'],
    ['recap', '🎁', 'Итоги года', 'Ваш год в ' + APP_NAME, 'итоги год статистика'],
    ['ach', '🏆', 'Достижения', 'Награды и секреты', 'награды ачивки']]],
  ['app', '⚙️ Приложение', 225, [
    ['settings', '⚙️', 'Настройки', 'Тема, защита, главный экран', 'тема пароль блокировка отпечаток мастер копия'],
    ['backup', '💾', 'Копия базы', 'Сохранить на флешку или загрузить', 'копия резервная бэкап флешка перенос восстановить сохранить выгрузить загрузить база'],
    ['journal', '📜', 'Журнал входов', 'Кто и когда открывал базу', 'история входы незваный гость фото'],
    ['changelog', '🆕', 'История версий', 'Что нового', 'обновление версия'],
    ['feedback', '✉️', 'Обратная связь', 'Идея или ошибка', 'отзыв идея ошибка'],
    ['about', 'ℹ️', 'О приложении', 'Что умеет ' + APP_NAME, 'помощь справка автор'],
    [() => lockNow(), '🔒', 'Заблокировать', 'Закрыть базу прямо сейчас', 'замок выйти', () => !!dek]]]];

/** Открыть меню; search — сразу поставить курсор в поиск. */
function openMenu(search) {
  menuQ = '';
  go('menu', true);
  if (search) setTimeout(() => { const q = document.querySelector('#view .menuq'); if (q) q.focus(); }, 60);
}
const tabScreen = id => Object.keys(SECTIONS).some(k => SECTIONS[k].tabs.some(t => t[0] === id));
function menuRun(go_) {
  if (typeof go_ === 'function') go_();
  else go(go_, tabScreen(go_));
}
/** Пункты, которые сейчас имеет смысл показать (детский профиль видит только простое). */
function menuGroups() {
  return MENU_GROUPS.map(g => [g[0], g[1], g[2], g[3].filter(it => (!it[5] || it[5]()) && (!curProfile.kid || ['money', 'calc', 'setup'].indexOf(g[0]) < 0 || kidMenu.indexOf(it[0]) >= 0))])
    .filter(g => g[3].length);
}
/** Метка «требует внимания» на плитке. */
function menuBadge(id) {
  if (id === 'meds') { const n = state.meds.filter(m => medStatus(m) === 'expired').length; return n ? ['⚠️ ' + n, 'Просрочено: ' + n] : null; }
  if (id === 'plans') { const n = state.plans.filter(p => p.date < todayStr()).length; return n ? [String(n), 'Просрочено платежей: ' + n] : null; }
  if (id === 'recap') { const y = recapYear(), mo = +todayStr().slice(5, 7); return (mo === 12 || mo === 1) && state.settings.recapSeen !== y && recapWorth(recapData(y)) ? ['новое', 'Итоги года готовы'] : null; }
  return null;
}
screens.menu = view => {
  view.appendChild(header('Меню'));
  const q = el('input', { type: 'search', class: 'menuq', placeholder: '🔍 Найти: чек, пароль, аптечка, копия…', value: menuQ, 'aria-label': 'Поиск по всем функциям',
    oninput: () => { menuQ = q.value; draw(); } });
  view.appendChild(el('div', { class: 'card wide menusearch' }, q));
  const icon = (ic, hue) => el('span', { class: 'fic', style: '--h:' + hue, 'aria-hidden': 'true' }, ic);
  function draw() {
    while (view.lastChild && !view.lastChild.classList.contains('menusearch')) view.removeChild(view.lastChild);
    const groups = menuGroups(), s = normQ(menuQ).trim();
    if (s) { drawFound(groups, s); fitGrid(); return; }
    // быстрые действия
    view.appendChild(el('div', { class: 'card wide' }, el('h2', null, 'Быстрые действия'),
      el('div', { class: 'mquick' }, MENU_QUICK.map(a => el('button', { class: 'mqa' + (a[0] === 'scan' ? ' hot' : ''), 'data-act': a[0], onclick: () => a[5]() },
        el('span', { class: 'qi', 'aria-hidden': 'true' }, a[1]), el('span', { class: 't' }, el('b', null, a[2]), el('small', null, a[3])))))));
    // разделы
    view.appendChild(el('div', { class: 'card wide' }, el('h2', null, 'Разделы'),
      el('div', { class: 'msecs' }, Object.keys(SECTIONS).map(k => {
        const X = SECTIONS[k];
        return el('button', { class: 'msec' + (k === section ? ' on' : ''), 'data-sec': k, onclick: () => go(sectionHome(k), true) },
          el('span', { class: 'qi', 'aria-hidden': 'true' }, X.icon), el('span', { class: 't' }, el('b', null, X.name), el('small', null, X.sub)));
      }))));
    // все экраны по группам
    groups.forEach(g => view.appendChild(el('div', { class: 'card mgroup', 'data-group': g[0] }, el('h2', null, g[1]),
      el('div', { class: 'ftiles' }, g[3].map(it => {
        const b = menuBadge(it[0]);
        return el('button', { class: 'ftile', title: it[3], 'data-go': typeof it[0] === 'string' ? it[0] : null, 'aria-label': it[2] + (b ? ' — ' + b[1] : ''), onclick: () => menuRun(it[0]) },
          icon(it[1], g[2]), el('span', { class: 'flab' }, it[2]), b ? el('span', { class: 'fbadge' }, b[0]) : null);
      })))));
    if (!wideScreen()) view.appendChild(el('p', { class: 'muted', style: 'font-size:13px;text-align:center' }, 'Разделы также открываются кнопкой ☰ вверху или свайпом вправо.'));
    fitGrid();
  }
  function drawFound(groups, s) {
    const words = s.split(/\s+/).filter(Boolean);
    const hit = (label, sub, kw) => { const t = normQ(label + ' ' + sub + ' ' + kw); return words.every(w => t.indexOf(w) >= 0); };
    const rows = [];
    MENU_QUICK.forEach(a => { if (hit(a[2], a[3], a[4])) rows.push([a[1], a[2], a[3], 'Быстрое действие', a[5], 145]); });
    groups.forEach(g => g[3].forEach(it => { if (hit(it[2], it[3], it[4] + ' ' + g[1])) rows.push([it[1], it[2], it[3], g[1].replace(/^\S+\s/, ''), () => menuRun(it[0]), g[2]]); }));
    const c = el('div', { class: 'card wide mfound' }, el('h2', null, rows.length ? 'Нашлось: ' + rows.length : 'Ничего не нашлось'));
    if (!rows.length) c.appendChild(el('p', { class: 'muted', style: 'margin:0' }, 'Попробуйте другое слово: например, «чек», «пароль», «лекарства», «копия».'));
    rows.forEach(r => c.appendChild(el('button', { class: 'item', onclick: r[4] }, icon(r[0], r[5]),
      el('span', { class: 't' }, el('b', null, r[1]), el('small', null, r[3] + ' · ' + r[2])), el('span', { class: 'muted' }, '›'))));
    view.appendChild(c);
  }
  draw();
};
screens.more = screens.menu;   // старое имя экрана «Ещё»
