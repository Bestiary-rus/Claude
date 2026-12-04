/* ---------- «Взломай сам себя»: приложение на глазах подбирает пароль так, как это делал бы злоумышленник ----------
   Всё считается на этом устройстве: пароль никуда не отправляется и не сохраняется. */
const KB_WALKS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1qaz2wsx3edc', '1q2w3e4r5t6y', 'qazwsxedc', 'zaq12wsx', 'qweasdzxc', '1234qwer', 'qwe123', '123qwe', 'asd123',
  'йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю', '0987654321', '!qaz@wsx', 'poiuytrewq', 'mnbvcxz', 'lkjhgfdsa'];
const PW_WORDS = ('love dragon sunshine princess football baseball master shadow monkey killer cheese flower summer winter hello freedom secret angel ' +
  'anna maria masha sasha dima vova natasha olga elena katya lena ira tanya andrey sergey alex alexander ivan nikita artem maxim denis misha kostya ' +
  'zenit spartak cska dinamo moscow moskva piter russia rossiya kotik zaika solnce solnyshko lubov privet parol mama papa batman nastya dasha vika ' +
  'пароль привет любовь солнышко котик зайка мама папа россия москва наташа максим саша маша лена оля катя дима андрей сергей спартак зенит динамо').split(' ');
const GPU_RATE = 1e10, WEB_RATE = 10;   // попыток в секунду: видеокарта по утёкшей базе / через форму входа
/** Сколько вариантов перебирает каждый этап — чтобы считать попытки с самого начала. */
const crackSizes = () => [COMMON_PW.length, KB_WALKS.length * 2000, 1.2e8, (COMMON_PW.length + PW_WORDS.length) * 50 * 1e4];
const unleet = s => s.replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't');

/** Как злоумышленник подобрал бы пароль: этап, попыток на этом этапе (attempts) и всего с начала (total), объяснение. */
function crackAnalyze(pw) {
  const a = crackStage(pw), sz = crackSizes();
  a.total = sz.slice(0, a.stage).reduce((x, y) => x + y, 0) + a.attempts;
  return a;
}
function crackStage(pw) {
  const low = pw.toLowerCase().replace(/ё/g, 'е'), bits = strength(pw).bits;
  const brute = Math.max(1, Math.pow(2, bits) / 2);
  let i = COMMON_PW.indexOf(low);
  if (i >= 0) return { stage: 0, attempts: i + 1, bits, how: 'Это один из самых популярных паролей в мире — он в начале любого списка для подбора (№ ' + (i + 1) + ').' };
  const core = low.replace(/[\d!@#$%^&*._\-]{1,4}$/, '');
  const walk = KB_WALKS.findIndex(w => (core.length >= 4 && w.indexOf(core) >= 0) || (low.length >= 4 && w.indexOf(low) >= 0));
  if (walk >= 0) return { stage: 1, attempts: 100 + (walk + 1) * 2000, bits, how: 'Это клавиатурная «дорожка» — соседние клавиши подряд. Такие сочетания перебирают сразу после популярных паролей.' };
  if (/^\d+$/.test(pw)) return { stage: 2, attempts: Math.max(1, (Math.pow(10, pw.length) - 1) / 9 + +pw), bits, how: 'Только цифры: всех вариантов из ' + pw.length + ' цифр — ' + fmtBig(Math.pow(10, pw.length)) + ', это перебирается за доли секунды.' };
  if (/^\d{1,2}[./-]?\d{1,2}[./-]?(19|20)?\d{2}$/.test(pw))
    return { stage: 2, attempts: 150000, bits, how: 'Похоже на дату — дни рождения и годовщины перебирают одними из первых.' };
  // слово или имя: заглавная буква, замены вроде @ → a, 0 → o, цифры и знаки по краям (год, дата, «!»)
  const m = /^(\d{0,4})(.*?)([\d!@#$%^&*._\-]{0,8})$/.exec(low), mid = m ? m[2] : '', base = unleet(mid), suffix = m ? m[1] + m[3] : '';
  const w = base.length >= 3 ? (COMMON_PW.indexOf(base) >= 0 ? COMMON_PW.indexOf(base) : PW_WORDS.indexOf(base) >= 0 ? COMMON_PW.length + PW_WORDS.indexOf(base) : -1) : -1;
  if (w >= 0) return { stage: 3, attempts: (w + 1) * 50 * Math.pow(10, suffix.length) + 1, bits, how: 'В основе — слово «' + base + '»' + (m[3] ? ' с «' + m[3] + '» в конце' : '') + (m[1] ? ' и «' + m[1] + '» в начале' : '') + (base !== mid ? ', буквы заменены на похожие знаки' : '') + '. Такие варианты есть в каждом словаре для подбора.' };
  return { stage: 4, attempts: brute, bits, how: pw.length < 10 ? 'Простых закономерностей нет, но пароль короткий: ' + pw.length + ' ' + plural(pw.length, 'символ', 'символа', 'символов') + ' перебираются полностью.' : 'Словари не помогли — остаётся только полный перебор всех вариантов.' };
}
const fmtBig = n => n < 1e6 ? Math.round(n).toLocaleString('ru-RU') : n < 1e9 ? String(Math.round(n / 1e5) / 10).replace('.', ',') + ' млн' : n < 1e12 ? String(Math.round(n / 1e8) / 10).replace('.', ',') + ' млрд' : n < 1e15 ? Math.round(n / 1e12) + ' трлн' : '10^' + Math.floor(Math.log10(n));
/** Сколько времени займёт подбор: «мгновенно», «3 часа», «2 тыс. лет», «дольше, чем существует Вселенная». */
function crackTime(sec) {
  const r = n => String(Math.round(n * 10) / 10).replace('.', ','), Y = 31557600;
  if (sec < 1) return 'мгновенно';
  if (sec < 60) return Math.round(sec) + ' ' + plural(Math.round(sec), 'секунда', 'секунды', 'секунд');
  if (sec < 3600) { const v = Math.round(sec / 60); return v + ' ' + plural(v, 'минута', 'минуты', 'минут'); }
  if (sec < 86400) { const v = Math.round(sec / 3600); return v + ' ' + plural(v, 'час', 'часа', 'часов'); }
  if (sec < Y) { const v = Math.round(sec / 86400); return v + ' ' + plural(v, 'день', 'дня', 'дней'); }
  const y = sec / Y;
  if (y < 1000) { const v = Math.round(y); return v + ' ' + plural(v, 'год', 'года', 'лет'); }
  if (y < 1e6) return r(y / 1000) + ' тыс. лет';
  if (y < 1e9) return r(y / 1e6) + ' млн лет';
  if (y < 1.38e10) return r(y / 1e9) + ' млрд лет';
  return 'дольше, чем существует Вселенная';
}
const CRACK_TIERS = [[1, '🥚', 'Очень слабый — падает сразу'], [3600, '🐣', 'Слабый — минуты перебора'], [86400, '🐥', 'Так себе — хватит одной ночи'], [31557600, '🦊', 'Средний — недели и месяцы перебора'],
  [1e4 * 31557600, '🦅', 'Хороший — века перебора'], [Infinity, '🐉', 'Неприступный']];
const crackTier = sec => CRACK_TIERS.find(t => sec < t[0]);

let crackMode = 'own', crackRec = '', crackAuto = '';
/** Открыть игру сразу на записи из сейфа. */
function crackLogin(x) { crackMode = 'rec'; crackRec = x.id; crackAuto = x.id; go('crack'); }
screens.crack = view => {
  view.appendChild(header('🕹️ Взломай сам себя'));
  view.appendChild(el('p', { class: 'muted', style: 'margin:0 2px 12px' }, 'Приложение подберёт пароль на ваших глазах — тем же способом, что и злоумышленник: сначала популярные пароли, потом слова, даты и клавиатурные дорожки, в конце — полный перебор. Всё считается здесь, пароль никуда не уходит.'));
  const recs = dek ? state.logins.filter(x => x.type === 'login' && x.pass) : [];
  if (crackRec && !recs.some(x => x.id === crackRec)) crackRec = '';
  if (recs.length) view.appendChild(seg([{ value: 'own', label: '⌨️ Свой пароль' }, { value: 'rec', label: '🔑 Из моих записей' }], crackMode, v => { crackMode = v; render(); }));
  const stage = el('div');
  if (crackMode === 'own' || !recs.length) {
    const inp = el('input', { type: 'password', autocomplete: 'off', placeholder: 'Введите любой пароль', 'aria-label': 'Пароль для проверки', class: 'mono' });
    const eye = el('button', { type: 'button', class: 'small', 'aria-label': 'Показать пароль', onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; } }, '👁');
    view.appendChild(el('form', { class: 'card', onsubmit: e => { e.preventDefault(); if (!inp.value) { toast('Введите пароль'); inp.focus(); return; } crackRun(stage, inp.value, false); } },
      el('div', { class: 'row' }, el('div', { class: 'grow' }, inp), eye),
      el('button', { class: 'primary', style: 'width:100%;margin-top:10px' }, '💥 Взломать'),
      el('p', { class: 'muted', style: 'font-size:12px;margin:8px 0 0' }, 'Пароль не сохраняется и не отправляется в сеть.')));
    setTimeout(() => inp.focus(), 50);
  } else {
    const rows = recs.map(x => { const a = crackAnalyze(x.pass); return { x, a, sec: a.total / GPU_RATE }; }).sort((p, q) => p.sec - q.sec);
    const c = el('div', { class: 'card' }, el('h2', null, 'Сколько продержится каждый пароль'),
      el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Если база сайта утечёт и пароль будут подбирать на видеокарте. Нажмите на запись — и смотрите, как её взламывают.'));
    rows.forEach(r => { const t = crackTier(r.sec); c.appendChild(el('button', { class: 'item' + (crackRec === r.x.id ? ' on' : ''), onclick: () => { crackRec = r.x.id; crackRun(stage, r.x.pass, true, r.x); stage.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
      loginIcon(r.x), el('span', { class: 't' }, el('b', null, r.x.name), el('small', null, t[2])),
      el('span', { class: 'a ' + (r.sec < 3600 ? 'exp' : r.sec < 100 * 31557600 ? 'warn' : 'inc') }, t[1] + ' ' + crackTime(r.sec)))); });
    view.appendChild(c);
  }
  view.appendChild(stage);
  const auto = crackAuto && recs.find(x => x.id === crackAuto);
  crackAuto = '';
  if (auto) setTimeout(() => crackRun(stage, auto.pass, true, auto), 0);
};

/** Анимация подбора. secret — пароль из записи: на экране он скрыт. */
function crackRun(box, pw, secret, rec) {
  const a = crackAnalyze(pw), found = a.total / GPU_RATE < 86400;   // меньше суток на видеокарте — считаем взломанным
  const STAGES = ['Самые популярные пароли', 'Клавиатурные дорожки', 'Даты и числа', 'Слова с цифрами и заменами', 'Полный перебор'];
  box.textContent = '';
  const term = el('div', { class: 'crackterm', role: 'log', 'aria-live': 'off' }), lines = el('div', { class: 'lines' });
  const cnt = el('b', { class: 'num' }, '0'), tm = el('b', { class: 'num' }, '0 с'), bar = el('div', { class: 'fill' });
  const skip = el('button', { class: 'small ghost', type: 'button' }, 'Пропустить ⏭');
  const stg = el('span', { class: 'stg' }, 'Этап 1 из 5: ' + STAGES[0]);
  term.appendChild(el('div', { class: 'top' }, el('span', null, '💻 ', stg), skip));
  term.appendChild(lines);
  term.appendChild(el('div', { class: 'stat' }, el('span', null, 'Попыток: ', cnt), el('span', null, 'Время у взломщика: ', tm)));
  term.appendChild(el('div', { class: 'track' }, bar));
  box.appendChild(term);
  const res = el('div');
  box.appendChild(res);
  const say = (t, cls) => { lines.appendChild(el('div', { class: cls || '' }, t)); while (lines.children.length > 11) lines.firstChild.remove(); };
  const mask = s => secret ? '•'.repeat(Math.min(16, s.length)) : s;
  const rnd = n => { const cs = /[^a-zа-яё\d]/i.test(pw) ? 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*' : /[A-ZА-ЯЁ]/.test(pw) ? 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ0123456789' : /[a-zа-яё]/i.test(pw) ? 'abcdefghijklmnopqrstuvwxyz0123456789' : '0123456789'; let s = ''; for (let i = 0; i < n; i++) s += cs[Math.floor(Math.random() * cs.length)]; return s; };
  const words = COMMON_PW.concat(PW_WORDS), suf = ['1', '12', '123', '2024', '2025', '!', '77', '1990', '01', '2010'];
  const gen = [
    k => COMMON_PW[k % COMMON_PW.length],
    k => { const w = KB_WALKS[k % KB_WALKS.length]; return w.slice(0, 5 + k % 5) + (k % 3 ? '' : suf[k % suf.length]); },
    k => k % 2 ? pad(1 + k * 7 % 28) + pad(1 + k % 12) + (1960 + k * 13 % 60) : String(Math.floor(Math.random() * 1e8)),
    k => { const w = words[k * 7 % words.length]; const m = k % 4 === 0 ? w[0].toUpperCase() + w.slice(1) : k % 4 === 1 ? w.replace(/a/g, '@').replace(/o/g, '0') : w; return m + suf[k % suf.length]; },
    () => rnd(Math.max(4, pw.length))
  ];
  const sizes = crackSizes().concat(a.attempts);
  const last = found ? a.stage : 4;
  let st = 0, k = 0, done = 0, timer = 0, ended = false;
  const total = () => done + Math.min(1, k / ticks(st)) * (st === last ? a.attempts : sizes[st]);
  const ticks = s => s === last ? (s === 0 ? Math.max(3, a.attempts) : s === 4 ? 70 : 30) : s === 0 ? COMMON_PW.length : 18;
  const paint = () => { const n = total(); cnt.textContent = fmtBig(n); tm.textContent = crackTime(n / GPU_RATE).replace('мгновенно', '< 1 с'); bar.style.width = Math.min(100, (st + k / ticks(st)) / (last + 1) * 100) + '%'; };
  say('> Цель: ' + mask(pw).replace(/./g, (c, i) => i < 2 || secret ? c : '•').slice(0, 24) + ' (' + pw.length + ' ' + plural(pw.length, 'символ', 'символа', 'символов') + ')', 'muted');
  say('[1/5] ' + STAGES[0] + '…', 'hd');
  const finish = () => {
    if (ended) return;
    ended = true; clearInterval(timer);
    if (!box.isConnected) return;
    k = ticks(st); paint(); bar.style.width = '100%';
    const sec = a.total / GPU_RATE, t = crackTier(sec);
    if (found) { say('🔓 НАЙДЕН: ' + mask(pw), 'bad'); term.classList.add('broken'); }
    else { say('⛔ Перебор остановлен: понадобится ' + crackTime(sec), 'good'); term.classList.add('held'); }
    skip.remove();
    const tips = [];
    if (a.stage < 4) tips.push('Не берите слова, имена, даты и популярные пароли — их перебирают первыми.');
    if (pw.length < 12) tips.push('Сделайте пароль длиннее — от 12 символов: каждый символ умножает время перебора в десятки раз.');
    if (!(/[a-zа-яё]/.test(pw) && /[A-ZА-ЯЁ]/.test(pw) && /\d/.test(pw))) tips.push('Смешайте строчные и заглавные буквы, цифры и знаки.');
    tips.push('Проще всего — фраза из 4 случайных слов: её легко запомнить и почти невозможно подобрать.');
    res.appendChild(el('div', { class: 'card crackres ' + (found ? 'bad' : 'good') },
      el('div', { class: 'tier' }, el('span', { class: 'ti', 'aria-hidden': 'true' }, t[1]), el('div', null, el('b', null, found ? '🔓 Взломан' + (sec < 1 ? ' мгновенно' : ' за ' + crackTime(sec)) : '🔒 Устоял'), el('small', { class: 'muted' }, t[2]))),
      el('p', null, a.how),
      el('div', { class: 'kv' }, el('span', null, 'Если база сайта утечёт (видеокарта, 10 млрд паролей в секунду)'), el('b', null, crackTime(sec))),
      el('div', { class: 'kv' }, el('span', null, 'Через форму входа на сайте (10 попыток в секунду)'), el('b', null, crackTime(a.total / WEB_RATE))),
      el('div', { class: 'kv' }, el('span', null, 'Вариантов придётся перебрать'), el('b', null, fmtBig(a.total))),
      found || pw.length < 12 ? el('ul', { class: 'cracktips' }, tips.map(s => el('li', null, s))) : el('p', { class: 'muted', style: 'margin-bottom:0' }, 'Отличный пароль. Главное — не используйте его больше нигде.'),
      el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:10px' },
        el('button', { onclick: () => crackRun(box, pw, secret, rec) }, '↻ Ещё раз'),
        rec && found ? el('button', { class: 'primary', onclick: () => openLoginForm(rec) }, '✎ Сменить пароль') : null,
        el('button', { onclick: () => openGenerator() }, '🎲 Придумать надёжный'))));
  };
  skip.onclick = finish;
  timer = setInterval(() => {
    if (!box.isConnected) { clearInterval(timer); return; }
    const n = st === 0 ? Math.max(1, Math.ceil(ticks(0) / 30)) : 1;
    for (let j = 0; j < n && !ended; j++) {
      if (k >= ticks(st)) {
        if (st >= last) { finish(); return; }
        done += sizes[st]; st++; k = 0;
        say('[' + (st + 1) + '/5] ' + STAGES[st] + '…', 'hd');
        stg.textContent = 'Этап ' + (st + 1) + ' из 5: ' + STAGES[st];
      }
      const tryS = st === last && k === ticks(st) - 1 && found ? mask(pw) : gen[st](k + st * 31);
      say('  ' + (secret && tryS.toLowerCase() === pw.toLowerCase() ? mask(tryS) : tryS));
      k++;
    }
    paint();
  }, 45);
  box.scrollIntoView && setTimeout(() => box.isConnected && box.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
}
