/* ---------- журнал входов ----------
   Кто и когда открывал базу. Журнал лежит внутри зашифрованной базы и попадает в её копию. */
const DEV_KEY = 'my-safe-device', FAILS_KEY = 'my-budget-fails' + SFX;
function guessDevice() {
  const ua = navigator.userAgent || '';
  const m = /Android [\d.]+; ([^;)]+?)(?: Build|\)|;)/.exec(ua);
  if (m && m[1] && !/^(wv|K)$/i.test(m[1].trim())) return 'Телефон ' + m[1].trim().slice(0, 24);
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Устройство';
  const br = onDesktop ? 'приложение для ПК' : bridge ? 'приложение' : /Edg\//.test(ua) ? 'Edge' : /YaBrowser/.test(ua) ? 'Яндекс Браузер' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'браузер';
  return os + ' · ' + br;
}
function thisDevice() {
  try {
    const d = JSON.parse(localStorage.getItem(DEV_KEY) || 'null');
    if (d && d.name) return d;
  } catch (e) { /* ниже */ }
  const d = { id: randomHex(4), name: guessDevice() };
  try { localStorage.setItem(DEV_KEY, JSON.stringify(d)); } catch (e) { /* не страшно */ }
  return d;
}
/** Добавляет запись в журнал. Сохраняет тот, кто вызвал. */
function addLog(kind, n) {
  if (!dek) return;
  const d = thisDevice();
  state.log.push({ id: uid(), t: Date.now(), dev: d.name, d: d.id, kind, n: n || 0 });
  if (state.log.length > 300) state.log = state.log.slice(-300);
}
/** Неверный пароль: база закрыта, поэтому попытка запоминается отдельно и попадёт в журнал при следующем входе. */
function noteFail() {
  try {
    const a = JSON.parse(localStorage.getItem(FAILS_KEY) || '[]');
    a.push(Date.now());
    localStorage.setItem(FAILS_KEY, JSON.stringify(a.slice(-50)));
  } catch (e) { /* не страшно */ }
}
let failsSeen = 0;
/** Вызывается при входе: записывает сам вход и накопившиеся неудачные попытки. true — журнал изменился. */
function logUnlock() {
  if (!dek || !unlockHow) return false;
  try {
    const a = JSON.parse(localStorage.getItem(FAILS_KEY) || '[]').filter(t => t > 0);
    if (a.length) { state.log.push({ id: uid(), t: a[a.length - 1], dev: thisDevice().name, d: thisDevice().id, kind: 'fail', n: a.length }); failsSeen = a.length; }
    localStorage.removeItem(FAILS_KEY);
  } catch (e) { /* не страшно */ }
  addLog(unlockHow);
  unlockHow = '';
  if (failsSeen) setTimeout(() => toast('⛔ Перед этим входом пароль вводили неверно: ' + failsSeen + ' раз'), 600);
  return true;
}
function logWhen(t) {
  const d = new Date(t);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}
screens.journal = view => {
  view.appendChild(header('Журнал входов'));
  if (!dek) { needPassword(view, 'Журнал ведётся, когда база под мастер-паролем: тогда видно каждый вход, неверные попытки и важные действия.'); return; }
  const dev = thisDevice(), name = el('input', { maxLength: 40, value: dev.name, 'aria-label': 'Название этого устройства' });
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Это устройство'),
    el('div', { class: 'row' }, el('div', { class: 'grow' }, name), el('button', { onclick: () => {
      const v = name.value.trim();
      if (!v) return;
      try { localStorage.setItem(DEV_KEY, JSON.stringify({ id: dev.id, name: v })); } catch (e) { /* не страшно */ }
      toast('Так это устройство будет подписано в журнале');
    } }, 'Сохранить')),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'Назовите его понятно — «Мой телефон», «Ноутбук» — чтобы сразу видеть в журнале чужое устройство.')));
  const week = Date.now() - 7 * 864e5, fails = state.log.filter(x => x.kind === 'fail' && x.t > week).reduce((s, x) => s + (x.n || 1), 0);
  const devs = Array.from(new Set(state.log.filter(x => x.t > Date.now() - 30 * 864e5).map(x => x.d || x.dev)));
  view.appendChild(el('div', { class: 'kpis' },
    el('div', { class: 'card kpi' }, el('small', { class: 'muted' }, 'Неверных паролей за неделю'), el('b', { class: fails ? 'exp' : 'inc' }, fails)),
    el('div', { class: 'card kpi' }, el('small', { class: 'muted' }, 'Устройств за месяц'), el('b', null, devs.length))));
  intruderCard(view);
  if (!state.log.length) { view.appendChild(el('div', { class: 'card empty' }, 'Пока пусто. Первая запись появится при следующем входе по паролю или отпечатку.')); return; }
  const c = el('div', { class: 'card' });
  let day = '';
  state.log.slice().reverse().slice(0, 200).forEach(x => {
    const d = ymd(new Date(x.t)), k = LOG_KINDS[x.kind];
    if (d !== day) { day = d; c.appendChild(el('div', { class: 'day' }, el('span', null, dayLabel(d)))); }
    c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, k[0]),
      el('span', { class: 't' }, el('b', { class: x.kind === 'fail' ? 'exp' : '' }, k[1] + (x.kind === 'fail' && x.n > 1 ? ' ×' + x.n : '')), el('small', null, x.dev + (x.d === dev.id ? ' (это устройство)' : ''))),
      el('span', { class: 'muted num' }, logWhen(x.t))));
  });
  view.appendChild(c);
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Хранятся последние 300 событий. Если видите вход, которого не делали, или незнакомое устройство — сразу смените мастер-пароль в настройках.'));
};

/* ---------- автозаполнение (приложение на телефоне) ----------
   Службе автозаполнения Android передаётся зашифрованный список логинов. Открыть его она может только после отпечатка
   или мастер-пароля — так же, как само приложение. */
let afLast = '', afTimer = 0;
const afCan = () => !!(bridge && bridge.autofillPut && bridge.autofillEnabled);
function afOn() { try { return afCan() && bridge.autofillEnabled(); } catch (e) { return false; } }
function autofillLabel() { return !afCan() ? 'Работает в приложении на телефоне (Android 8+)' : afOn() ? 'Включено — «' + APP_NAME + '» подставляет пароли' : 'Выключено — нажмите, чтобы включить'; }
function autofillSoon() { clearTimeout(afTimer); afTimer = setTimeout(autofillSync, 1500); }
async function autofillSync() {
  if (!afCan()) return;
  try {
    if (!dek || locked || !afOn()) { if (afLast !== '-') { bridge.autofillClear(); afLast = '-'; } return; }
    const list = JSON.stringify(state.logins.filter(x => x.type === 'login' && !x.noaf && (x.user || x.pass)).map(x => ({ i: x.id, n: x.name, u: x.user, p: x.pass, l: x.urls })));
    if (list + encHead.wrapped === afLast) return;
    afLast = list + encHead.wrapped;
    const e = await aesEnc(dek, utf8.encode(list));
    bridge.autofillPut(JSON.stringify(Object.assign({ v: 1 }, encHead, { iv: b64(e.iv), ct: b64(e.ct) })));
  } catch (e) { /* в другой раз */ }
}
/** Служба запомнила, к каким приложениям и сайтам человек вручную подобрал запись, — дописываем их в записи. */
function autofillLinks() {
  if (!afCan() || !bridge.autofillLinks || !dek || locked) return;
  let list = [];
  try { list = JSON.parse(bridge.autofillLinks() || '[]'); } catch (e) { return; }
  let n = 0;
  list.forEach(l => {
    const x = state.logins.find(i => i.id === l.id), u = String(l.url || '').slice(0, 500);
    if (!x || !u || x.urls.indexOf(u) >= 0 || x.urls.length >= 10) return;
    x.urls.push(u); touch(x); n++;
  });
  if (n) commit();
}
function openAutofill() {
  openSheet('Автозаполнение', (body, close) => {
    const on = afOn();
    body.appendChild(el('p', { style: 'margin-top:0' }, '«' + APP_NAME + '» сам предложит логин и пароль, когда вы нажмёте на поле входа в другом приложении или на сайте в браузере.'));
    if (!afCan()) { body.appendChild(el('p', { class: 'warn', style: 'margin-bottom:0' }, 'Автозаполнение работает в приложении на телефоне с Android 8 и новее. В браузере на компьютере пароль копируется кнопкой 📋.')); return; }
    body.appendChild(el('div', { class: 'banner' + (on ? '' : ' bad') }, el('div', { class: 'grow' }, el('b', null, on ? '✅ Включено' : 'Сейчас выключено'),
      el('div', null, on ? 'Телефон использует «' + APP_NAME + '» для подстановки паролей.' : 'Нажмите кнопку ниже и выберите «' + APP_NAME + '» в списке служб автозаполнения.'))));
    body.appendChild(el('button', { class: on ? '' : 'primary', style: 'width:100%;margin-bottom:12px', onclick: () => { try { bridge.autofillSettings(); } catch (e) { toast('Откройте: Настройки телефона → Пароли → Автозаполнение'); } close(); } },
      on ? 'Открыть настройки телефона' : '⚡ Включить автозаполнение'));
    body.appendChild(el('div', null,
      el('div', { class: 'dline' }, el('span', null, '👆'), el('div', null, 'Перед подстановкой телефон спросит отпечаток (если вход по отпечатку включён в настройках) или мастер-пароль.')),
      el('div', { class: 'dline' }, el('span', null, '🌐'), el('div', null, 'Запись подбирается по адресу сайта из поля «Сайт». Если ничего не подошло — выберите запись из списка, и «' + APP_NAME + '» запомнит её для этого приложения.')),
      el('div', { class: 'dline' }, el('span', null, '🧭'), el('div', null, 'В Chrome дополнительно включите: Настройки → Автозаполнение → «Использовать другой сервис». В Яндекс Браузере и Firefox обычно работает сразу.')),
      el('div', { class: 'dline' }, el('span', null, '🔐'), el('div', null, 'Список логинов для автозаполнения хранится на телефоне зашифрованным тем же ключом, что и база.'))));
  });
}

/* ---------- что нового / история версий ---------- */
const SEEN_KEY = 'my-safe-seen-version';
function seenVersion() { try { return localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; } }
function markSeen() { try { localStorage.setItem(SEEN_KEY, APP_VERSION); } catch (e) { /* не страшно */ } }
/** Ненавязчивый баннер на главной: показывается один раз после обновления, потом закрывается навсегда. */
function updateBanner(view) {
  if (seenVersion() === APP_VERSION) return;
  const cur = CHANGELOG[0];
  if (!cur || cur.v !== APP_VERSION) { markSeen(); return; }
  const b = el('div', { class: 'banner', style: 'align-items:flex-start' },
    el('div', { class: 'grow' }, el('b', null, '🎉 Обновление ' + APP_VERSION), el('div', { class: 'muted clamp2', style: 'font-size:13px' }, cur.items.slice(0, 2).join(' · ') + (cur.items.length > 2 ? '…' : ''))),
    el('button', { class: 'small primary', onclick: () => { markSeen(); bump('changelog'); go('changelog'); } }, 'Что нового'),
    el('button', { class: 'small', 'aria-label': 'Скрыть', onclick: () => { markSeen(); render(); } }, '✕'));
  view.appendChild(b);
}
screens.changelog = view => {
  view.appendChild(header('История версий'));
  view.appendChild(el('div', { class: 'card' }, el('div', { class: 'row' }, el('span', { class: 'ic' }, '🛡️'),
    el('span', { class: 't' }, el('b', null, '' + APP_NAME + ' ' + APP_VERSION)))));
  CHANGELOG.forEach((r, i) => {
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Версия ' + r.v + (i === 0 ? ' · сейчас' : ''))));
    r.items.forEach(it => c.appendChild(el('div', { class: 'dline' }, el('span', null, '•'), el('div', null, it))));
    view.appendChild(c);
  });
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px;text-align:center' }, '© 2026 ', wandeminTap()));
};

/* ---------- о приложении ---------- */
screens.about = view => {
  view.appendChild(header('О приложении'));
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'big' }, el('span', { class: 'eggtap', role: 'presentation', onclick: tapper(10, allianceEgg, n => '⚔️ ' + n + '…') }, '🛡️'), ' ' + APP_NAME), el('div', { class: 'l', style: 'margin-top:4px' }, 'Версия ' + APP_VERSION + ' · ' + APP_DATE),
    el('div', { class: 'sub' }, el('div', null, el('span', { class: 'l' }, 'Автор'), el('b', null, 'wandemin')), el('div', null, el('span', { class: 'l' }, 'Компания'), el('b', null, 'Wandemin Company')))));
  const sec = (title, ...lines) => view.appendChild(el('div', { class: 'card' }, el('h2', null, title), lines.map(l => typeof l === 'string' ? el('p', { style: 'margin:0 0 8px' }, l) : l)));
  const li = (ic, b, t) => el('div', { class: 'dline' }, el('span', null, ic), el('div', null, el('b', null, b), t ? ' — ' + t : ''));
  sec('Что это',
    '«' + APP_NAME + '» — личное приложение Wandemin Company, которое заменяет сразу несколько программ: домашнюю бухгалтерию, менеджер паролей с хранилищем документов, личную базу знакомых и зашифрованное хранилище файлов. Всё лежит в одной зашифрованной базе под одним мастер-паролем и одинаково работает на телефоне и в браузере на компьютере.',
    'Приложение сделано «под себя»: без рекламы, без подписок, без регистрации и без собственного сервера. Программа работает без интернета: данные лежат только на вашем устройстве и в копиях, которые вы сами сохраните — например, на флешке.',
    el('p', { class: 'vkline' }, 'Я ВКонтакте: ', el('a', { href: 'https://vk.com/warderss', onclick: e => { e.preventDefault(); openUrl('https://vk.com/warderss'); } }, 'vk.com/warderss')));
  view.appendChild(thanksCard());
  sec('💰 Деньги',
    li('📋', 'Операции', 'доходы, расходы и переводы между счетами, с категориями, метками, заметками и фото чеков'),
    li('👛', 'Счета и валюты', 'наличные, карты, кредитки, вклады; у счёта может быть своя валюта'),
    li('🗓️', 'Планы и подписки', 'регулярные платежи, напоминание о ближайших списаниях'),
    li('🎯', 'Цели, долги, кредиты и вклады', 'копилки, графики платежей, переплата, проценты'),
    li('📊', 'Аналитика и прогноз', 'графики по категориям, лимиты, прогноз остатка на месяцы вперёд, калькулятор «что будет, если…»'),
    li('🧾', 'Чек и квитанция по QR', 'наведите камеру на QR-код чека или квитанции ЖКХ — сумма, дата, магазин или получатель заполнятся сами'),
    li('📄', 'PDF-чеки из банка', 'прикрепляются к операции через «Фото или PDF»; сумма, дата и получатель берутся из самого PDF, даже защищённого от изменения'),
    li('⏳', 'Цена в часах жизни', 'сколько часов вашей работы стоит покупка'),
    li('🌤️', 'Финансовая погода', 'солнце или гроза впереди и сколько можно тратить в день, чтобы дотянуть; подушка безопасности в днях'),
    li('🕰️', 'Машина времени и личная инфляция', 'сколько было бы сейчас, если бы траты на привычное шли на вклад; насколько подорожали именно ваши покупки'),
    li('💳', 'Карты', 'банковские под шифрованием и бонусные со штрихкодом для кассы'),
    li('👥', 'Профили', 'личный, семейный, детский — отдельные бюджеты в одном приложении'));
  sec('🔑 Пароли и документы',
    li('🔑', 'Логины', 'сайт, логин, пароль, одноразовые коды 2FA, поля из готового списка и свои, история прежних паролей'),
    li('🪪', 'Документы', 'паспорт, загранпаспорт, СНИЛС, ИНН, права, полис, документы на машину — с напоминанием об окончании срока'),
    li('📶', 'Wi‑Fi', 'пароль от сети и QR-код, по которому гость подключается одним наведением камеры'),
    li('🗝️', 'Ключи и заметки', 'лицензии программ, коды восстановления, любые секретные тексты'),
    li('📎', 'Вложения', 'сканы и фото документов, PDF — зашифрованы вместе с базой'),
    li('⚡', 'Автозаполнение', 'на телефоне приложение само подставляет логин и пароль в других приложениях и в браузере'),
    li('📷', 'QR-коды 2FA', 'сканер камерой, с картинки, из буфера или с экрана компьютера; перенос из Google Authenticator'),
    li('🎲', 'Генератор и проверка', 'случайные и запоминаемые пароли; поиск слабых, повторяющихся и давно не менявшихся'),
    li('🕵️', 'Взломай сам себя', 'приложение на глазах подбирает пароль, как злоумышленник, и показывает, сколько он продержится'),
    li('🤝', 'Передача', 'поделиться одной записью: она шифруется одноразовым кодом и живёт ограниченное время'),
    li('📥', 'Перенос', 'импорт из Bitwarden, Chrome, Firefox, LastPass, KeePass и экспорт обратно'));
  sec('📅 Календарь и напоминания',
    'Единый календарь с днями рождения, праздниками и памятными датами.',
    li('🗓️', 'Памятные даты', 'с повтором: раз в год, каждый месяц этого числа, по дням недели, каждые N дней'),
    li('🎂', 'Дни рождения и праздники', 'подтягиваются из «Людей» и встроенного списка праздников'),
    li('🔔', 'Напоминания', 'на телефоне — системные push; текст можно обезличить, чтобы названия не были видны на блокировке'));
  sec('👥 Люди',
    'Личная база знакомых — третья программа внутри «' + APP_NAME + '». О каждом человеке можно записать всё, что обычно забывается.',
    li('📇', 'Контакты', 'телефоны, почта, Telegram, WhatsApp, ВКонтакте, адрес — открываются одним нажатием'),
    li('💡', 'Что за человек', 'увлечения, привычки, характер, что любит и чего не любит, аллергии, еда, размеры одежды'),
    li('🎂', 'Даты', 'дни рождения с возрастом и знаком зодиака, годовщины, календарь на год и напоминания на главном экране'),
    li('🎁', 'Подарки', 'идеи записываются заранее, подаренное отмечается и попадает в историю'),
    li('🕓', 'История общения', 'встречи, звонки, переписка с заметками; напоминание, если давно не связывались'),
    li('🔗', 'Связи', 'кто кому жена, брат или начальник; долги этого человека из бюджета'),
    li('📥', 'Перенос', 'импорт и экспорт телефонной книги в формате vCard (.vcf)'));
  sec('📁 Файлы',
    'Любые файлы до 500 МБ: фото, видео, музыка, документы, архивы. Каждый файл шифруется тем же мастер-паролем и попадает в копию базы вместе со всем остальным.',
    li('🖼️', 'Фото и видео', 'сеткой, с превью; открываются на весь экран'),
    li('🎵', 'Музыка', 'встроенный плеер с очередью — слушайте прямо в приложении'),
    li('📄', 'Документы', 'PDF, таблицы, архивы — открыть или сохранить обычную копию на устройство'));
  sec('💊 Аптечка',
    'Домашние лекарства со сроками годности и остатком.',
    li('⏰', 'Сроки', 'напоминание за месяц до окончания срока; просроченное — сверху'),
    li('🔎', 'Поиск по симптому', '«от головы», «от температуры» — найдёт подходящее из того, что есть дома'),
    li('🛒', 'Список покупок', 'что закончилось, просрочено и чего не хватает в базовой аптечке'));
  sec('🎁 Итоги года',
    'В декабре — ваш год в «' + APP_NAME + '» карточками: главные траты, лучший месяц, сколько удалось отложить, сейф и люди. Картинкой можно поделиться — на ней нет сумм, имён и названий.');
  sec('💾 Без интернета, копия на флешке',
    'Программа не отправляет данные в интернет: ни облака, ни серверов, ни проверок по сети. Всё хранится только на этом устройстве. В сеть она ходит лишь за значками сайтов в паролях (это выключается в настройках).',
    'Чтобы не потерять базу и перенести её на другое устройство — ☰ → «Копия базы» → «Сохранить копию». Получится один файл со всем сразу: операции, пароли, карты, люди, фото и файлы. Он зашифрован мастер-паролем — его можно спокойно носить на флешке.',
    'Переносная версия для Windows работает прямо с флешки: и программа, и база лежат на ней.',
    'В журнале входов видно, когда и с какого устройства открывали базу и сколько раз пароль вводили неверно.');
  sec('🔐 Как защищены данные',
    li('🧱', 'Шифрование', 'AES-256-GCM; ключ базы случайный и закрыт мастер-паролем через PBKDF2-SHA256 (250 000 итераций)'),
    li('🙈', 'Мастер-пароль', 'нигде не хранится и никуда не передаётся. Восстановить его нельзя — запишите его на бумаге и храните в надёжном месте'),
    li('👆', 'Отпечаток', 'ключ базы лежит в защищённом хранилище телефона и выдаётся только после отпечатка'),
    li('🫥', 'Скрытый сейф', 'второй пароль-обманка открывает отдельный подставной сейф — на случай, когда телефон заставляют разблокировать'),
    li('📸', 'Фото незваного гостя', 'если включить, после нескольких неверных паролей фронтальная камера тихо фотографирует того, кто пытается войти; снимок зашифрован и виден только вам'),
    li('⏱️', 'Автоблокировка', 'база закрывается в фоне; буфер обмена очищается после копирования пароля; снимки экрана можно запретить'),
    li('🔌', 'Сеть', 'данные никуда не уходят: в сеть программа ходит только за значками сайтов (уходит лишь адрес сайта, выключается в настройках), все остальные запросы она блокирует сама — и на телефоне, и в версии для Windows'));
  sec('Если что-то случилось',
    li('💾', 'Запасная копия', '☰ → «Копия базы» → «Сохранить копию» — зашифрованный файл, из которого восстанавливается всё. Храните его на флешке'),
    li('📱', 'Новый телефон или компьютер', 'установите приложение, откройте ☰ → «Копия базы» → «Загрузить из копии», выберите файл с флешки и введите мастер-пароль'),
    li('❓', 'Забыт мастер-пароль', 'расшифровать базу не сможет никто, включая автора приложения. Остаётся только стереть данные и начать заново'));
  view.appendChild(el('div', { class: 'card' }, el('button', { class: 'item', onclick: () => { bump('changelog'); go('changelog'); } }, el('span', { class: 'ic' }, '🆕'), el('span', { class: 't' }, el('b', null, 'История версий'), el('small', null, 'Что менялось по версиям')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('feedback') }, el('span', { class: 'ic' }, '✉️'), el('span', { class: 't' }, el('b', null, 'Обратная связь')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('privacy') }, el('span', { class: 'ic' }, '📄'), el('span', { class: 't' }, el('b', null, 'Политика конфиденциальности')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('terms') }, el('span', { class: 'ic' }, '📄'), el('span', { class: 't' }, el('b', null, 'Условия использования')), el('span', { class: 'muted' }, '›'))));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:12px;text-align:center;margin-bottom:4px' }, 'Открытые библиотеки внутри: QR Code Generator (Kazuhiko Arase, MIT), JsBarcode (Johan Lindell, MIT), jsQR (Cosmo Wolfe, Apache 2.0).'));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px;text-align:center' }, '© ' + new Date().getFullYear() + ' ', wandeminTap(), ' · автор wandemin', el('br'), '' + APP_NAME + ' ' + APP_VERSION + (onDesktop ? ' · приложение для Windows' : bridge ? ' · приложение для Android' : ' · версия для браузера')));
};
