// Снимает экраны Warden с демо-данными для промо-картинок.
// Запуск: node promo/shoot.js  →  promo/build/assets/*.png  (нужны safe.html в корне и Playwright)
// Все данные выдуманные. «Сегодня» внутри приложения — 20-е число текущего месяца.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = __dirname, BUILD = path.join(ROOT, 'build'), OUT = path.join(BUILD, 'assets');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// та же сборка safe.html, но с доступом к внутренним функциям
let html = fs.readFileSync(path.join(ROOT, '..', 'safe.html'), 'utf8');
const cut = html.lastIndexOf('})();');
html = html.slice(0, cut) + 'window.__d={get state(){return state},uid,save,render,CARD_COLORS,todayStr,applyTheme,go};' + html.slice(cut);
fs.writeFileSync(path.join(BUILD, 'promo.html'), html);
const VERSION = (html.match(/APP_VERSION = '([^']+)'/) || [])[1] || '';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const A = await ctx.newPage();
  A.on('dialog', d => d.accept()); A.on('pageerror', e => console.log('PAGE ERROR', e.message));
  await A.addInitScript(ver => {
    try { localStorage.setItem('my-safe-consent', '1'); localStorage.setItem('my-safe-seen-version', ver); } catch (e) {}
    try {
      const _D = Date, base = new _D(), target = new _D(base.getFullYear(), base.getMonth(), 20, 12, 30, 0), delta = target - base;
      function M(...a) { return a.length ? new _D(...a) : new _D(_D.now() + delta); }
      M.now = () => _D.now() + delta; M.parse = _D.parse; M.UTC = _D.UTC; M.prototype = _D.prototype; window.Date = M;
    } catch (e) {}
    // строка состояния телефона — чтобы скрин выглядел как на устройстве
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = 'body{padding-top:28px!important}#sbar{position:fixed;top:0;left:0;right:0;height:28px;z-index:9999;display:flex;align-items:center;justify-content:space-between;padding:1px 20px 0 24px;background:var(--bg) var(--bg-image) no-repeat fixed;color:var(--text);font:600 12.5px/1 Inter,system-ui,sans-serif;pointer-events:none}#sbar .r{display:flex;gap:6px;align-items:center}#sbar svg{display:block}svg.chart,svg.donut,.hbars{pointer-events:none!important}';
      document.head.appendChild(st);
      const bar = document.createElement('div'); bar.id = 'sbar';
      bar.innerHTML = '<span>12:30</span><span class="r">' +
        '<svg width="16" height="11" viewBox="0 0 16 11"><rect x="0" y="7" width="3" height="4" rx=".7" fill="currentColor"/><rect x="4.3" y="5" width="3" height="6" rx=".7" fill="currentColor"/><rect x="8.6" y="2.5" width="3" height="8.5" rx=".7" fill="currentColor"/><rect x="12.9" y="0" width="3" height="11" rx=".7" fill="currentColor"/></svg>' +
        '<svg width="15" height="11" viewBox="0 0 15 11"><path d="M7.5 2.2c2.2 0 4.2.9 5.7 2.3l1-1.1C12.4 1.7 10.1.7 7.5.7S2.6 1.7.8 3.4l1 1.1C3.3 3.1 5.3 2.2 7.5 2.2zm0 3c1.4 0 2.6.5 3.6 1.4l1-1.1C10.9 4.4 9.3 3.7 7.5 3.7s-3.4.7-4.6 1.8l1 1.1c1-.9 2.2-1.4 3.6-1.4zm0 3c-.7 0-1.3.3-1.8.7l1.8 2 1.8-2c-.5-.4-1.1-.7-1.8-.7z" fill="currentColor"/></svg>' +
        '<svg width="24" height="11" viewBox="0 0 24 11"><rect x=".5" y=".5" width="20" height="10" rx="2.6" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="14.5" height="7" rx="1.4" fill="currentColor"/><rect x="21.7" y="3.5" width="1.8" height="4" rx=".9" fill="currentColor" opacity=".5"/></svg></span>';
      document.body.appendChild(bar);
    });
  }, VERSION);
  await A.goto('file://' + path.join(BUILD, 'promo.html')); await sleep(300);

  const fails = [];
  const tryDo = async (name, fn) => { try { await fn(); } catch (e) { fails.push(name + ': ' + String(e.message).split('\n')[0]); } };
  const hideToast = () => A.evaluate(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
  const shot = name => tryDo(name, async () => { await hideToast(); await A.screenshot({ path: path.join(OUT, name + '.png') }); });
  // вырезка одного элемента (PNG с прозрачностью): карточка остаётся со своим фоном, страница под ней прозрачная;
  // clear = true — прозрачна и сама карточка, остаётся только содержимое (график)
  // zoom — снять элемент крупнее (для маленьких графиков, чтобы на постере они были резкими)
  const crop = (sel, name, clear, zoom) => tryDo(name, async () => {
    await hideToast();
    const st = await A.addStyleTag({ content: '#nav,#sbar,#toast{display:none!important}html,body,#view,.sheetwrap{background:transparent!important}' +
      (clear ? '.card{background:transparent!important;box-shadow:none!important;border-color:transparent!important}' : '') });
    const loc = A.locator(sel).first();
    if (zoom) await loc.evaluate((n, z) => { n.style.zoom = z; }, zoom);
    await sleep(80);
    await loc.screenshot({ path: path.join(OUT, name + '.png'), omitBackground: true, timeout: 8000 });
    if (zoom) await loc.evaluate(n => { n.style.zoom = ''; });
    await st.evaluate(n => n.remove());
  });
  const nav = id => A.click('#nav [data-go="' + id + '"]');
  const go = async id => { await A.evaluate(id => __d.go(id), id); await sleep(220); };
  const top = y => A.evaluate(y => scrollTo(0, y || 0), y);
  const closed = () => A.waitForSelector('.sheet', { state: 'detached' });
  const theme = async id => { await A.evaluate(id => { __d.state.settings.theme = id; __d.applyTheme(); __d.save(); __d.render(); }, id); await sleep(160); };

  await theme('arena');
  // ---------- демо-данные ----------
  await A.evaluate(() => {
    const state = __d.state, uid = __d.uid;
    let seed = 20261220; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)];
    const rub = (a, b, step) => Math.round(ri(a, b) / (step || 10)) * (step || 10) * 100; // рубли → копейки
    const now = new Date(), Y = now.getFullYear(), Mo = now.getMonth(), today = now.getDate();
    const iso = (y, m, d) => { const x = new Date(y, m, d, 12); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const acc = state.accounts; acc[0].name = 'Наличные'; acc[0].initial = 0; acc[1].name = 'Карта'; acc[1].initial = 21400000;
    state.accounts.push({ id: uid(), name: 'Накопления', icon: '🐖', type: 'saving', initial: 42000000, archived: false, cur: '' });
    const cat = (n, type) => (state.cats.find(c => c.name === n && (!type || c.type === type)) || state.cats[0]).id;
    state.tx = [];
    const add = (date, type, amount, c, title, cash) => state.tx.push({ id: uid(), date, type, amount, acc: cash ? acc[0].id : acc[1].id, toAcc: '', cat: cat(c, type), title: title || '', note: '', tags: [], receipts: [] });
    for (let k = 11; k >= 0; k--) {
      const first = new Date(Y, Mo - k, 1, 12), y = first.getFullYear(), m = first.getMonth(), last = k === 0 ? today : new Date(y, m + 1, 0).getDate();
      const D = d => iso(y, m, Math.min(d, 28)), on = d => d <= last;
      const some = (n, fn) => { for (let i = 0; i < n; i++) { const d = ri(1, 28); if (on(d)) fn(D(d)); } };
      // доходы
      if (on(1)) add(D(1), 'income', rub(1200, 2900, 10), 'Проценты и кэшбэк', 'Кэшбэк');
      if (on(5)) add(D(5), 'income', (118000 + (11 - k) * 1000) * 100, 'Зарплата', 'Зарплата');
      if (on(20)) add(D(20), 'income', (52000 + (11 - k) * 500) * 100, 'Зарплата', 'Аванс');
      if ((k % 3 === 1 || k === 0) && on(16)) add(D(16), 'income', rub(14000, 31000, 500), 'Подработка', 'Проект');
      // постоянные расходы
      if (on(8)) add(D(8), 'expense', 2800000, 'Жильё и ЖКХ', 'Аренда');
      if (on(11)) add(D(11), 'expense', rub(5400, 7900, 10), 'Жильё и ЖКХ', 'Коммуналка');
      if (on(3)) add(D(3), 'expense', 75000, 'Связь и интернет', 'Интернет');
      if (on(17)) add(D(17), 'expense', 68000, 'Связь и интернет', 'Мобильная связь');
      // переменные расходы
      some(ri(12, 15), d => { const cash = rnd() < 0.18; add(d, 'expense', rub(900, 4900, 10), 'Продукты', cash ? 'Рынок' : pick(['Супермаркет', 'Продукты', 'Супермаркет', 'Доставка']), cash); });
      some(ri(7, 10), d => { const a = rub(290, 2900, 10); add(d, 'expense', a, 'Кафе и рестораны', a < 70000 ? 'Кофейня' : a < 160000 ? pick(['Обед', 'Пицца', 'Обед']) : pick(['Ужин', 'Ресторан'])); });
      some(ri(8, 12), d => { const a = rub(60, 780, 10); add(d, 'expense', a, 'Транспорт', a < 15000 ? pick(['Метро', 'Автобус']) : pick(['Такси', 'Такси', 'Каршеринг'])); });
      some(2, d => add(d, 'expense', rub(1800, 2700, 50), 'Транспорт', 'Заправка'));
      some(ri(0, 2), d => add(d, 'expense', rub(2400, 8900, 100), 'Одежда', pick(['Куртка', 'Кроссовки', 'Одежда', 'Джинсы'])));
      some(ri(2, 4), d => add(d, 'expense', rub(450, 2800, 10), 'Развлечения', pick(['Кино', 'Концерт', 'Игры', 'Боулинг', 'Книги'])));
      some(ri(1, 3), d => add(d, 'expense', rub(380, 3400, 10), 'Здоровье', pick(['Аптека', 'Стоматолог', 'Аптека', 'Анализы'])));
      some(ri(0, 2), d => add(d, 'expense', rub(1500, 5500, 50), 'Подарки', 'Подарок'));
      some(ri(1, 3), d => add(d, 'expense', rub(300, 2500, 10), 'Прочее', pick(['Хозтовары', 'Канцтовары', 'Ремонт обуви']), rnd() < 0.4));
      // события года — чтобы месяцы отличались
      if (k === 5 && on(14)) add(D(14), 'expense', 3850000, 'Развлечения', 'Отпуск');
      if (k === 3 && on(9)) add(D(9), 'expense', 8990000, 'Прочее', 'Ноутбук');
      if (k === 8 && on(22)) add(D(22), 'expense', 2200000, 'Жильё и ЖКХ', 'Ремонт');
      if (k === 0) {
        add(D(9), 'expense', 790000, 'Одежда', 'Куртка'); add(D(12), 'expense', 350000, 'Развлечения', 'Концерт'); add(D(13), 'expense', 450000, 'Здоровье', 'Стоматолог');
        add(D(18), 'expense', 349000, 'Подарки', 'Подарок сестре'); add(D(19), 'expense', 189000, 'Кафе и рестораны', 'Ужин'); add(D(20), 'expense', 46000, 'Кафе и рестораны', 'Кофейня');
      }
    }
    state.tx.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    // наличные: чтобы остаток был положительным и некруглым
    acc[0].initial = state.tx.filter(t => t.acc === acc[0].id && t.type === 'expense').reduce((s, t) => s + t.amount, 0) + 2365000;
    // планы — по ним строится прогноз
    const plan = (day, type, rubles, c, title) => ({ id: uid(), date: iso(Y, Mo + (day > today ? 0 : 1), day), type, amount: rubles * 100, acc: acc[1].id, toAcc: '', cat: cat(c, type), title, note: '', tags: [], repeat: 'month', anchor: day });
    state.plans = [plan(5, 'income', 129000, 'Зарплата', 'Зарплата'), plan(20, 'income', 57500, 'Зарплата', 'Аванс'), plan(8, 'expense', 28000, 'Жильё и ЖКХ', 'Аренда'), plan(11, 'expense', 6500, 'Жильё и ЖКХ', 'Коммуналка')];
    const md = n => { const x = new Date(Y, Mo, today + n, 12); return String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const cur = d => iso(Y, Mo, d);
    const P = o => Object.assign({ id: uid(), nick: '', group: '', tags: [], fav: false, photo: '', bd: '', by: 0, contacts: [], city: '', work: '', met: '', likes: [], dislikes: [], habits: '', character: '', food: '', sizes: '', note: '', gifts: [], dates: [], rel: [], log: [], every: 0, fields: [], files: [], created: cur(1) }, o);
    state.people = [
      P({ name: 'Алекс Громов', nick: 'Гром', group: 'Друзья', tags: ['зал', 'походы'], fav: true, bd: md(3), by: 1998, city: 'Москва', work: 'Инженер', contacts: [{ k: 'phone', v: '+7 900 000-00-01' }, { k: 'tg', v: '@grom_demo' }],
        likes: ['походы', 'настолки', 'кофе', 'велосипед'], dislikes: ['опоздания', 'острое'], habits: 'Встаёт в шесть, после девяти вечера не берёт трубку.', food: 'Любит плов, не ест грибы',
        gifts: [{ id: uid(), t: 'Термос для походов', done: false }, { id: uid(), t: 'Настольная игра', done: true }], dates: [{ id: uid(), t: 'Годовщина свадьбы', d: '06-14', y: 2021 }],
        log: [{ id: uid(), d: cur(14), k: 'meet', t: 'Обсудили поход на Алтай' }, { id: uid(), d: cur(6), k: 'call', t: 'Поздравил с повышением' }], every: 30 }),
      P({ name: 'Марина Ким', group: 'Семья', tags: ['сестра'], fav: true, bd: md(8), by: 1995, city: 'Казань', contacts: [{ k: 'phone', v: '+7 900 000-00-02' }], likes: ['цветы', 'йога', 'путешествия'] }),
      P({ name: 'Олег Соколов', group: 'Коллеги', bd: '03-11', by: 1990, work: 'Тимлид', contacts: [{ k: 'email', v: 'oleg@example.com' }], likes: ['шахматы', 'бег'], every: 90 }),
      P({ name: 'Дарья Лис', group: 'Друзья', tags: ['универ'], bd: '07-22', by: 1997, likes: ['фотография', 'кино'], contacts: [{ k: 'tg', v: '@dasha_demo' }] }),
      P({ name: 'Тимур Ахметов', group: 'Соседи', bd: '09-02', likes: ['рыбалка', 'футбол'], contacts: [{ k: 'phone', v: '+7 900 000-00-05' }] }),
      P({ name: 'Илья Воронов', group: 'Друзья', tags: ['зал'], bd: '02-17', by: 1996, likes: ['бокс', 'машины'], contacts: [{ k: 'phone', v: '+7 900 000-00-06' }] }),
      P({ name: 'Анна Белова', group: 'Семья', tags: ['мама'], fav: true, bd: '05-09', by: 1970, likes: ['сад', 'выпечка'], contacts: [{ k: 'phone', v: '+7 900 000-00-07' }], every: 7 })
    ];
    state.events = [
      { id: uid(), title: 'Тренировка', icon: '🏋️', date: cur(5), repeat: 'week', every: 1, weekdays: [1, 3, 5], remind: true, lead: 0, time: '19:00', note: '' },
      { id: uid(), title: 'Оплатить интернет', icon: '🌐', date: cur(25), repeat: 'month', every: 1, weekdays: [], remind: true, lead: 1, time: '10:00', note: '' },
      { id: uid(), title: 'ТО машины', icon: '🚗', date: cur(27), repeat: 'none', every: 1, weekdays: [], remind: true, lead: 3, time: '09:00', note: '' }
    ];
    const C = __d.CARD_COLORS;
    state.loyalty = [
      { id: uid(), name: 'Супермаркет', number: '4601234567890', format: 'auto', color: C[1], note: '' }, { id: uid(), name: 'Аптека', number: 'DEMO-2026-0042', format: 'QR', color: C[2], note: '' },
      { id: uid(), name: 'Спортзал', number: '2000000012345', format: 'auto', color: C[3 % C.length], note: '' }, { id: uid(), name: 'Кофейня', number: 'COFFEE-0777', format: 'QR', color: C[4 % C.length], note: '' }];
    state.goals = [
      { id: uid(), name: 'Отпуск', icon: '🏖️', target: 15000000, deadline: iso(Y, Mo + 6, 1), ops: [{ id: uid(), date: cur(2), amount: 6200000 }, { id: uid(), date: cur(16), amount: 1500000 }] },
      { id: uid(), name: 'Подушка безопасности', icon: '🛟', target: 60000000, deadline: '', ops: [{ id: uid(), date: cur(5), amount: 42000000 }] },
      { id: uid(), name: 'Машина', icon: '🚗', target: 120000000, deadline: iso(Y + 2, Mo, 1), ops: [{ id: uid(), date: cur(5), amount: 31000000 }] }];
    const sub = (name, icon, rubles, day) => ({ id: uid(), name, icon, amount: rubles * 100, period: 'month', next: cur(day), anchor: day, acc: acc[1].id, cat: cat('Развлечения', 'expense'), prev: 0, changed: '' });
    state.subs = [sub('Музыка', '🎵', 299, 24), sub('Кино', '🎬', 399, 26), sub('Облако', '☁️', 199, 28), sub('Спортзал', '🏋️', 2900, 27)];
    state.debts = [{ id: uid(), dir: 'lent', person: 'Олег Соколов', amount: 500000, date: cur(12), due: cur(28), note: '', pays: [] }];
    __d.save(); __d.render();
  });
  await sleep(300);

  // ---------- главная ----------
  await nav('home'); await sleep(260); await shot('home-arena'); await crop('.card.hero', 'el-hero-arena');
  await top(600); await sleep(120); await shot('home-arena-2'); await top(1250); await sleep(120); await shot('home-arena-3'); await top(0);
  // ---------- операции ----------
  await nav('tx'); await sleep(240); await shot('tx');
  // ---------- аналитика ----------
  await go('stats'); await shot('analytics-kpi');
  await crop('.kpis', 'el-kpis'); await crop('.card:has(h2:has-text("Сводка"))', 'el-digest');
  const CAT = '.card:has(h2:has-text("Структура"))', MON = '.card:has(h2:has-text("за 12 месяцев"))';
  for (const [label, key] of [['Кольцо', 'donut'], ['Круг', 'pie'], ['Полосы', 'hbars'], ['Столбцы', 'bars'], ['Плитки', 'treemap'], ['Радар', 'radar']]) {
    await tryDo('switch ' + key, async () => { await A.click(CAT + ' .seg button:has-text("' + label + '")'); await sleep(200); });
    await crop(CAT, 'el-cat-' + key);
    await crop(CAT + ' :is(svg.donut, svg.chart, .hbars)', 'ch-' + key, true, key === 'donut' || key === 'pie' ? 2.4 : 0);
    await tryDo('scroll ' + key, async () => { await A.locator(CAT).first().scrollIntoViewIfNeeded(); await A.evaluate(() => scrollBy(0, -60)); await sleep(100); });
    await shot('analytics-' + key);
  }
  await crop(CAT + ' .dlegend', 'el-cat-legend');
  for (const [label, key] of [['Столбцы', 'bars'], ['Линии', 'lines'], ['Области', 'area'], ['Разница', 'net']]) {
    await tryDo('switch m-' + key, async () => { await A.click(MON + ' .seg button:has-text("' + label + '")'); await sleep(200); });
    await crop(MON, 'el-months-' + key);
    await crop(MON + ' svg.chart', 'ch-m-' + key, true);
  }
  await tryDo('scroll months', async () => { await A.locator(MON).first().scrollIntoViewIfNeeded(); await A.evaluate(() => scrollBy(0, -200)); await sleep(100); });
  await shot('analytics-months');
  await crop('.card:has(h2:has-text("Темп трат"))', 'el-pace'); await crop('.card:has(h2:has-text("Темп трат")) svg.chart', 'ch-pace', true);
  await crop('.card:has(h2:has-text("Сколько всего денег"))', 'el-worth'); await crop('.card:has(h2:has-text("Сколько всего денег")) svg.chart', 'ch-worth', true);
  await crop('.card:has(h2:has-text("дни недели"))', 'el-weekdays'); await crop('.card:has(h2:has-text("дни недели")) svg.chart', 'ch-weekdays', true);
  // вернуть вид по умолчанию: кольцо и столбцы
  await tryDo('reset charts', async () => { await A.evaluate(() => { __d.state.settings.catChart = 'donut'; __d.state.settings.monthChart = 'bars'; __d.save(); __d.render(); }); });
  // ---------- прогноз, цели, подписки, капитал, достижения ----------
  await go('forecast'); await shot('forecast');
  await go('goals'); await shot('goals');
  await go('subs'); await shot('subs');
  await go('worth'); await shot('worth');
  // ---------- меню «Ещё» ----------
  await nav('more'); await sleep(220); await shot('more-1'); await top(560); await sleep(120); await shot('more-2'); await top(1120); await sleep(120); await shot('more-3'); await top(0);
  // ---------- люди ----------
  await nav('people'); await sleep(240); await shot('people-list');
  await tryDo('open person', async () => { await A.click('.item:has-text("Алекс Громов")'); await sleep(260); });
  await shot('person-top'); await top(540); await sleep(120); await shot('person-mid'); await top(1180); await sleep(120); await shot('person-bottom'); await top(0);
  await crop('#view .card >> nth=0', 'el-person-head');
  await crop('.card:has(h2:has-text("Даты"))', 'el-person-dates'); await crop('.card:has(h2:has-text("О человеке"))', 'el-person-about');
  await crop('.card:has(h2:has-text("Идеи подарков"))', 'el-person-gifts'); await crop('.card:has(h2:has-text("История общения"))', 'el-person-log');
  // ---------- календарь ----------
  await go('calendar'); await shot('calendar'); await crop('.cal', 'el-calendar-grid');
  await top(420); await sleep(120); await shot('calendar-2'); await top(0);
  // ---------- пароли ----------
  await go('settings'); await tryDo('set password', async () => {
    await A.click('text=Поставить пароль');
    const ins = A.locator('.sheet input[type=password]'); await ins.nth(0).fill('demo-pass-123'); await ins.nth(1).fill('demo-pass-123'); await A.click('.sheet button.primary'); await closed();
  });
  await A.evaluate(() => { const state = __d.state, uid = __d.uid, t = __d.todayStr();
    const mk = (n, u, p, url, folder, extra) => Object.assign({ id: uid(), type: 'login', kind: '', name: n, user: u, pass: p, urls: url ? [url] : [], totp: '', note: '', folder: folder || '', fav: false, fields: [], files: [], hist: [], created: t, changed: t }, extra || {});
    state.pwFolders = [{ id: uid(), name: 'Работа' }, { id: uid(), name: 'Работа/Почта' }, { id: uid(), name: 'Игры' }, { id: uid(), name: 'Банки' }, { id: uid(), name: 'Дом' }];
    state.logins = [
      mk('Госуслуги', 'demo@example.com', 'X9#kLm2!pQ-vT7', 'gosuslugi.ru', '', { fav: true, totp: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }),
      mk('Банк онлайн', 'demo', 'B4nk-Secure-19!', 'bank.example.com', 'Банки', { fav: true, totp: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
      mk('Рабочая почта', 'demo@work.example', 'Wk-2026-mail!x', 'mail.example.com', 'Работа/Почта'),
      mk('Корпоративный портал', 'demo', 'Portal#88-zz', 'portal.example.com', 'Работа'),
      mk('Игровой аккаунт', 'gamer_demo', 'G4me!pass-777', 'games.example.com', 'Игры'),
      mk('Маркетплейс', 'demo@example.com', 'qwerty123', 'shop.example.com', ''),
      mk('Облачный диск', 'demo@example.com', 'Cl0ud-Disk#2026', 'disk.example.com', 'Дом'),
      Object.assign(mk('Мой паспорт', '', '', '', ''), { type: 'doc', kind: 'Паспорт РФ', fields: [{ k: 'Серия и номер', v: '00 00 000000', hid: false }] }),
      Object.assign(mk('Домашний Wi‑Fi', 'Home_5G', 'wifi-demo-pass', '', 'Дом'), { type: 'wifi' })
    ];
    state.cards = [{ id: uid(), name: 'Основная карта', number: '2200123412341111', holder: 'WARDEN USER', exp: '12/29', cvv: '123', pin: '', acc: state.accounts[1].id, color: __d.CARD_COLORS[0], note: '' }];
    __d.save(); __d.render(); });
  await nav('vault'); await sleep(260); await shot('vault-tree');
  await tryDo('vault all', async () => { await A.click('.chip:has-text("Все")'); await sleep(160); });
  await shot('vault-all');
  await tryDo('vault item', async () => { await A.click('.rowbtn:has-text("Госуслуги")'); await A.waitForFunction(() => /\d{3} \d{3}/.test((document.querySelector('.sheet') || {}).textContent || ''), null, { timeout: 6000 }); await sleep(160); });
  await shot('vault-item-2fa'); await crop('.sheet', 'el-vault-item');
  await tryDo('close item', async () => { await A.click('.sheet header button'); await closed(); });
  await tryDo('generator', async () => { await A.click('button[aria-label="Генератор паролей"]'); await sleep(220); });
  await shot('vault-generator'); await crop('.sheet', 'el-vault-generator');
  await tryDo('close gen', async () => { await A.click('.sheet header button'); await closed(); });
  await tryDo('wifi qr', async () => { await A.click('button[aria-label="Показать QR-код сети"]'); await sleep(300); });
  await shot('vault-wifi-qr');
  await tryDo('close qr', async () => { await A.click('.codeview button.primary'); await sleep(150); });
  await go('pwhealth'); await shot('vault-health');
  // ---------- карты ----------
  await go('cards'); await shot('cards'); await crop('.paycard', 'el-paycard');
  await tryDo('barcode', async () => { await A.click('.loyal button:has-text("Супермаркет")'); await sleep(320); });
  await shot('card-barcode');
  await tryDo('close barcode', async () => { await A.click('.codeview button.primary'); await sleep(150); });
  // ---------- облако, журнал ----------
  await go('cloud'); await shot('cloud');
  await go('journal'); await shot('journal');
  // ---------- настройки ----------
  await go('settings'); await top(150); await sleep(100); await shot('settings-themes');
  await crop('.card:has(h2:has-text("Тема оформления"))', 'el-themes');
  await A.evaluate(() => { const h = [...document.querySelectorAll('#view h2, #view h3, #view b')].find(x => /Скрытый сейф/.test(x.textContent)); if (h) h.scrollIntoView({ block: 'center' }); }); await sleep(160); await shot('settings-hidden-vault');
  // ---------- главная в других темах ----------
  const THEMES = [['arenamag', 'turnir'], ['neoncyan', 'neon'], ['pitblack', 'predator'], ['gold', 'gold'], ['light', 'light'], ['cyber', 'cyber'], ['neotokyo', 'neotokyo'], ['moon', 'moon'], ['gamer', 'gamer'], ['ocean', 'ocean'], ['sakura', 'sakura'], ['racing', 'racing'], ['amoled', 'black'], ['graphite', 'graphite'], ['space', 'space'], ['business', 'business']];
  for (const [id, name] of THEMES) { await theme(id); await nav('home'); await sleep(200); await top(0); await shot('home-' + name); await crop('.card.hero', 'el-hero-' + name); }
  // ---------- экран блокировки ----------
  await theme('arena'); await sleep(300);
  await A.reload(); await tryDo('lock', async () => { await A.waitForSelector('#lock', { timeout: 6000 }); await sleep(350); });
  await shot('lock-screen');
  console.log('готово: ' + fs.readdirSync(OUT).filter(f => f.endsWith('.png')).length + ' файлов');
  if (fails.length) console.log('НЕ ПОЛУЧИЛОСЬ:\n  ' + fails.join('\n  '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
