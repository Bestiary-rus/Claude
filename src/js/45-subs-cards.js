/* ---------- подписки ---------- */
const subMonthly = s => toBase(Math.round(s.amount * SUB_PER_MONTH[s.period]), s.acc);
function subsSummary() {
  const list = state.subs.slice().sort((a, b) => a.next < b.next ? -1 : 1);
  return { list, monthly: list.reduce((s, x) => s + subMonthly(x), 0), nearest: list[0] || null };
}
function paySub(s) {
  const tag = state.tags.find(t => t.name.toLowerCase() === 'подписка');
  const cat = catById(s.cat) && catById(s.cat).type === 'expense' ? s.cat : (state.cats.find(c => c.type === 'expense') || {}).id || '';
  state.tx.push({ id: uid(), date: s.next <= todayStr() ? s.next : todayStr(), type: 'expense', amount: s.amount, acc: accById(s.acc) ? s.acc : state.accounts[0].id,
    toAcc: '', cat, title: s.name, note: '', tags: tag ? [tag.id] : [], receipts: [] });
  s.next = nextDate(s.next, s.period, s.anchor);
  commit(); toast('Оплата записана, следующая — ' + fmtDate(s.next));
}
function openSubForm(s) {
  const exp = state.cats.filter(c => c.type === 'expense');
  const f = s ? clone(s) : { name: '', icon: '🔁', amount: 0, period: 'month', next: todayStr(), acc: activeAccounts()[0].id, cat: (exp.find(c => /связь|подпис|развлеч/i.test(c.name)) || exp[0]).id };
  openSheet(s ? 'Изменить подписку' : 'Новая подписка', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: Яндекс Плюс, Netflix, спортзал', value: f.name });
    const amount = el('input', { inputMode: 'decimal', placeholder: '0', value: f.amount ? toInput(f.amount) : '' });
    const next = el('input', { type: 'date', value: f.next });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const a = parseAmount(amount.value);
      if (!name.value.trim()) { toast('Назовите подписку'); return; }
      if (!a) { toast('Введите сумму больше нуля'); return; }
      if (!next.value) { toast('Укажите дату следующей оплаты'); return; }
      if (s && a !== s.amount) { f.prev = s.amount; f.changed = todayStr(); }
      const r = { prev: f.prev || 0, changed: f.changed || '', name: name.value.trim(), icon: f.icon, amount: a, period: f.period, next: next.value, anchor: +next.value.slice(8, 10), acc: f.acc, cat: f.cat };
      if (s) Object.assign(s, r); else state.subs.push(Object.assign({ id: uid() }, r));
      close(); commit();
    } },
    el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Название', name))),
    el('div', { class: 'two' }, field('Сумма, ' + state.settings.currency, amount), field('Как часто', selectOf(Object.keys(SUB_PERIODS).map(k => [k, SUB_PERIODS[k]]), f.period, v => { f.period = v; }))),
    field('Следующая оплата', next),
    el('div', { class: 'two' }, field('С какого счёта', selectOf(activeAccounts().map(a => [a.id, a.icon + ' ' + a.name]), f.acc, v => { f.acc = v; })),
      field('Категория', selectOf(exp.map(c => [c.id, c.icon + ' ' + c.name]), f.cat, v => { f.cat = v; }))),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      s ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить подписку «' + s.name + '»?')) { state.subs = state.subs.filter(x => x.id !== s.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
function subWhen(s) {
  const d = daysBetween(todayStr(), s.next);
  return d < 0 ? 'просрочено на ' + (-d) + ' дн.' : d === 0 ? 'сегодня' : d === 1 ? 'завтра' : 'через ' + d + ' дн., ' + fmtDate(s.next);
}
screens.subs = view => {
  view.appendChild(header('Подписки', el('button', { class: 'primary small', onclick: () => openSubForm() }, '＋ Подписка')));
  const sm = subsSummary();
  if (!sm.list.length) { view.appendChild(el('div', { class: 'card empty' }, 'Добавьте сюда всё, что списывается регулярно: кино, музыку, облако, связь, спортзал. Увидите, сколько это съедает в месяц и когда ближайшая оплата.')); return; }
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'l' }, 'Подписки съедают в месяц'), el('div', { class: 'big num' }, fmt(sm.monthly)),
    el('div', { class: 'sub' }, el('div', null, el('span', { class: 'l' }, 'Сервисов'), el('b', null, sm.list.length)),
      el('div', null, el('span', { class: 'l' }, 'В год'), el('b', { class: 'num' }, fmt(sm.monthly * 12))),
      el('div', null, el('span', { class: 'l' }, 'Ближайшая оплата'), el('b', null, sm.nearest.name + ' — ' + subWhen(sm.nearest).split(',')[0])))));
  const c = el('div', { class: 'card' });
  sm.list.forEach(s => {
    const late = s.next <= todayStr();
    c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, s.icon),
      el('button', { class: 't ghost', style: 'padding:0;text-align:left;color:inherit', onclick: () => openSubForm(s) },
        el('b', null, s.name), el('small', { class: late ? 'exp' : '' }, SUB_PERIODS[s.period] + ' · ' + subWhen(s))),
      el('span', { class: 'a num' }, fmt(s.amount, accCur(s.acc)), s.period !== 'month' ? el('small', null, '≈ ' + fmt(subMonthly(s)) + '/мес') : null),
      el('button', { class: 'small' + (late ? ' primary' : ''), title: 'Оплачено', onclick: () => paySub(s) }, '✓')));
  });
  view.appendChild(c);
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Нажмите ✓, когда подписка списалась: расход запишется сам, а дата сдвинется на следующий срок.'));
};

/* ---------- банковские карты ---------- */
function cardBrand(n) {
  if (/^4/.test(n)) return 'VISA';
  if (/^220[0-4]/.test(n)) return 'МИР';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
  if (/^62/.test(n)) return 'UnionPay';
  if (/^3[47]/.test(n)) return 'AmEx';
  if (/^(50|5[6-9]|6)/.test(n)) return 'Maestro';
  return '';
}
function luhn(n) {
  let sum = 0;
  for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } sum += d; }
  return sum % 10 === 0;
}
const groupCard = n => n.replace(/(.{4})/g, '$1 ').trim();
function openCardForm(c) {
  const f = c ? clone(c) : { name: '', number: '', holder: '', exp: '', cvv: '', pin: '', acc: '', color: CARD_COLORS[state.cards.length % CARD_COLORS.length], note: '' };
  openSheet(c ? 'Изменить карту' : 'Новая карта', (body, close) => {
    const name = el('input', { maxLength: 40, placeholder: 'Например: Сбер зарплатная', value: f.name });
    const number = el('input', { inputMode: 'numeric', autocomplete: 'off', placeholder: '0000 0000 0000 0000', value: groupCard(f.number),
      oninput: () => { number.value = groupCard(number.value.replace(/\D/g, '').slice(0, 19)); } });
    const holder = el('input', { maxLength: 60, autocomplete: 'off', placeholder: 'IVAN IVANOV', value: f.holder, style: 'text-transform:uppercase' });
    const exp = el('input', { inputMode: 'numeric', autocomplete: 'off', placeholder: 'ММ/ГГ', maxLength: 5, value: f.exp,
      oninput: () => { const d = exp.value.replace(/\D/g, '').slice(0, 4); exp.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; } });
    const cvv = el('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, placeholder: 'Необязательно', value: f.cvv });
    const pin = el('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', maxLength: 8, placeholder: 'Необязательно', value: f.pin || '' });
    const note = el('input', { maxLength: 300, placeholder: 'Например: кодовое слово, лимиты, тариф', value: f.note });
    const colors = el('div', { class: 'chips' });
    CARD_COLORS.forEach(col => colors.appendChild(el('button', { type: 'button', class: 'swatch' + (col === f.color ? ' on' : ''), 'aria-label': 'Цвет карты',
      style: 'background:linear-gradient(135deg,' + col + ')', onclick: e => { f.color = col; [].forEach.call(colors.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on'); } })));
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      const n = number.value.replace(/\D/g, '');
      if (n.length < 12) { toast('Введите номер карты полностью'); return; }
      if (exp.value && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp.value)) { toast('Срок действия — в виде ММ/ГГ'); return; }
      if (!luhn(n) && !confirm('Похоже, в номере опечатка (не сходится контрольная цифра). Сохранить всё равно?')) return;
      const r = { name: name.value.trim() || 'Карта', number: n, holder: holder.value.trim().toUpperCase(), exp: exp.value, cvv: cvv.value.replace(/\D/g, ''), pin: pin.value.replace(/\D/g, ''), acc: f.acc, color: f.color, note: note.value.trim() };
      if (c) Object.assign(c, r); else state.cards.push(Object.assign({ id: uid() }, r));
      close(); commit();
    } },
    field('Название', name), field('Номер карты', number), field('Владелец (как на карте)', holder),
    el('div', { class: 'two' }, field('Срок действия', exp), field('CVV / CVC', cvv)),
    field('ПИН-код', pin),
    field('Привязать к счёту', selectOf([['', 'Не привязывать']].concat(state.accounts.map(a => [a.id, a.icon + ' ' + a.name])), f.acc, v => { f.acc = v; })),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Цвет'), colors), field('Заметка', note),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'ПИН и CVV хранятся зашифрованными и показываются только по кнопке «Показать».'),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить карту «' + c.name + '»?')) { state.cards = state.cards.filter(x => x.id !== c.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
/* ---------- бонусные карты: штрихкод для кассы ---------- */
function ean13ok(n) {
  if (!/^\d{13}$/.test(n)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += +n[i] * (i % 2 ? 3 : 1);
  return (10 - sum % 10) % 10 === +n[12];
}
function codeFormat(c) {
  if (c.format !== 'auto') return c.format;
  return ean13ok(c.number) ? 'EAN13' : 'CODE128';
}
/** Рисует код карты: QR на холсте, штрихкод — в SVG. Возвращает элемент или null, если номер не кодируется. */
function drawCode(c) {
  const fmtc = codeFormat(c);
  try {
    if (fmtc === 'QR') {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      const q = qrcode(0, 'M');
      q.addData(c.number); q.make();
      const n = q.getModuleCount(), k = Math.max(4, Math.floor(600 / (n + 8))), cv = el('canvas', { class: 'code qr' });
      cv.width = cv.height = (n + 8) * k;
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) if (q.isDark(r, x)) g.fillRect((x + 4) * k, (r + 4) * k, k, k);
      return cv;
    }
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'code');
    let ok = true;
    const opts = { displayValue: false, margin: 12, width: 3, height: 130, background: '#ffffff', lineColor: '#000000', valid: v => { ok = v; } };
    JsBarcode(svg, c.number, Object.assign({ format: fmtc }, opts));
    if (!ok && fmtc !== 'CODE128') { ok = true; JsBarcode(svg, c.number, Object.assign({ format: 'CODE128' }, opts)); }
    if (!ok) return null;
    // чтобы штрихкод растягивался по ширине экрана
    const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
    if (w && h) { svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.cssText = ''; }
    return svg;
  } catch (e) { return null; }
}
function setBright(on) { try { if (bridge && bridge.setBright) bridge.setBright(on); } catch (e) { /* нет оболочки */ } }
/** Карта на весь экран: белый фон и полная яркость, чтобы сканер на кассе считал код. */
function showLoyalty(c) {
  const code = drawCode(c);
  const card = el('div', { class: 'codecard' },
    code || el('p', { class: 'exp' }, 'Этот номер не получается показать в выбранном формате. Откройте карту на изменение и выберите другой.'),
    el('div', { class: 'codenum' }, c.number));
  const v = el('div', { class: 'viewer codeview' },
    el('h2', null, c.name),
    card,
    c.note ? el('div', { class: 'muted' }, c.note) : null,
    el('div', { class: 'bar2' },
      el('button', { onclick: () => copyText(c.number, 'Номер карты') }, '📋 Номер'),
      el('button', { onclick: () => { v.__close(); openLoyaltyForm(c); } }, '✎ Изменить'),
      el('button', { class: 'primary', onclick: () => v.__close() }, 'Закрыть')));
  v.__close = () => { setBright(false); v.remove(); };
  document.body.appendChild(v);
  setBright(true);
}
function openLoyaltyForm(c) {
  const f = c ? clone(c) : { name: '', number: '', format: 'auto', color: CARD_COLORS[(state.loyalty.length + 1) % CARD_COLORS.length], note: '' };
  openSheet(c ? 'Изменить бонусную карту' : 'Новая бонусная карта', (body, close) => {
    const name = el('input', { maxLength: 40, placeholder: 'Например: Пятёрочка, Лента, аптека', value: f.name });
    const number = el('input', { maxLength: 120, autocomplete: 'off', placeholder: 'Цифры под штрихкодом на карте', value: f.number, oninput: () => preview() });
    const note = el('input', { maxLength: 300, placeholder: 'Необязательно', value: f.note });
    const fsel = selectOf(Object.keys(CODE_FORMATS).map(k => [k, CODE_FORMATS[k]]), f.format, v => { f.format = v; preview(); });
    const prev = el('div', { class: 'codeprev' });
    const preview = () => {
      prev.textContent = '';
      const num = number.value.trim();
      if (!num) return;
      const code = drawCode({ number: num, format: f.format });
      prev.appendChild(code || el('small', { class: 'exp' }, 'В этом формате такой номер показать нельзя — выберите другой формат.'));
    };
    const colors = el('div', { class: 'chips' });
    CARD_COLORS.forEach(col => colors.appendChild(el('button', { type: 'button', class: 'swatch' + (col === f.color ? ' on' : ''), 'aria-label': 'Цвет карты',
      style: 'background:linear-gradient(135deg,' + col + ')', onclick: e => { f.color = col; [].forEach.call(colors.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on'); } })));
    // считывание кода с фото — там, где телефон это умеет
    let scan = null;
    if ('BarcodeDetector' in window) {
      const inp = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
        const file = inp.files[0]; inp.value = '';
        if (!file) return;
        try {
          const found = await new window.BarcodeDetector().detect(await createImageBitmap(file));
          if (!found.length) { toast('Код на фото не найден — попробуйте снять ближе и ровнее'); return; }
          number.value = found[0].rawValue;
          f.format = ({ qr_code: 'QR', ean_13: 'EAN13', ean_8: 'EAN8', code_128: 'CODE128' })[found[0].format] || 'auto';
          fsel.value = f.format; preview(); toast('Код считан');
        } catch (e) { toast('Не получилось считать код с фото'); }
      } });
      scan = el('div', { class: 'f' }, inp, el('button', { type: 'button', onclick: () => inp.click() }, '📷 Считать код с фото карты'));
    }
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const num = number.value.trim();
      if (!num) { toast('Введите номер карты'); return; }
      if (!drawCode({ number: num, format: f.format })) { toast('Этот номер нельзя показать в выбранном формате'); return; }
      const r = { name: name.value.trim() || 'Бонусная карта', number: num, format: f.format, color: f.color, note: note.value.trim() };
      if (c) Object.assign(c, r); else state.loyalty.push(Object.assign({ id: uid() }, r));
      close(); commit();
    } },
    field('Магазин или название', name), scan, field('Номер карты', number), field('Вид кода', fsel), prev,
    el('p', { class: 'muted', style: 'font-size:13px' }, 'Если на карте полоски — оставьте «Определить самому». Если квадратный код — выберите QR-код.'),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Цвет'), colors), field('Заметка', note),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить карту «' + c.name + '»?')) { state.loyalty = state.loyalty.filter(x => x.id !== c.id); close(); commit(); } } }, 'Удалить') : null)));
    preview();
  });
}

const shownCards = {};
screens.cards = view => {
  view.appendChild(header('Мои карты'));
  // бонусные
  view.appendChild(el('div', { class: 'cardhead' }, el('h2', null, 'Бонусные и скидочные'), el('button', { class: 'primary small', onclick: () => openLoyaltyForm() }, '＋ Бонусная')));
  if (!state.loyalty.length) view.appendChild(el('div', { class: 'card empty' }, 'Добавьте карты магазинов — на кассе откроете нужную, и продавец считает штрихкод прямо с экрана.'));
  else view.appendChild(el('div', { class: 'loyal' }, state.loyalty.map(c => el('button', { style: 'background:linear-gradient(135deg,' + c.color + ')', onclick: () => showLoyalty(c) },
    el('b', null, c.name), el('small', null, c.number.length > 16 ? '…' + c.number.slice(-12) : c.number), el('span', null, codeFormat(c) === 'QR' ? '▦' : '⦀⦀⦀')))));

  // банковские
  view.appendChild(el('div', { class: 'cardhead', style: 'margin-top:18px' }, el('h2', null, 'Банковские'),
    dek ? el('button', { class: 'primary small', onclick: () => openCardForm() }, '＋ Банковская') : null));
  if (!dek) {
    view.appendChild(el('div', { class: 'card' }, el('p', { style: 'margin-top:0' }, '🔐 Данные банковских карт хранятся только в зашифрованном виде. Поставьте пароль — и здесь можно будет сохранить номер, срок, владельца, CVV и ПИН.'),
      subtle ? el('button', { class: 'primary', onclick: openPasswordForm }, 'Поставить пароль') : el('p', { class: 'exp' }, 'В этом браузере шифрование недоступно.')));
    return;
  }
  if (!state.cards.length) view.appendChild(el('div', { class: 'card empty' }, 'Банковских карт пока нет. Добавьте — и данные всегда будут под рукой, под защитой пароля.'));
  const bal = balances();
  state.cards.forEach(c => {
    const show = !!shownCards[c.id], acc = accById(c.acc);
    const masked = groupCard(c.number.replace(/\d(?=\d{4})/g, '•'));
    view.appendChild(el('div', { class: 'paycard', style: 'background:linear-gradient(135deg,' + c.color + ')' },
      el('div', { class: 'row' }, el('b', { class: 'grow' }, c.name), el('span', null, cardBrand(c.number))),
      el('div', { class: 'pn num' }, show ? groupCard(c.number) : masked),
      el('div', { class: 'row', style: 'align-items:flex-end' },
        el('div', { class: 'grow' }, el('small', null, 'Владелец'), el('div', null, c.holder || '—')),
        el('div', null, el('small', null, 'Срок'), el('div', { class: 'num' }, c.exp || '—')),
        el('div', null, el('small', null, 'CVV'), el('div', { class: 'num' }, c.cvv ? (show ? c.cvv : '•••') : '—')),
        c.pin ? el('div', null, el('small', null, 'ПИН'), el('div', { class: 'num' }, show ? c.pin : '••••')) : null),
      acc ? el('div', { style: 'margin-top:8px' }, el('small', null, acc.icon + ' ' + acc.name + ': '), el('b', { class: 'num' }, fmt(bal[acc.id]))) : null,
      show && c.note ? el('div', { style: 'margin-top:6px;font-size:13px' }, c.note) : null));
    view.appendChild(el('div', { class: 'row', style: 'margin:-4px 0 14px' },
      el('button', { class: 'small grow', onclick: () => { shownCards[c.id] = !show; render(); } }, show ? '🙈 Скрыть' : '👁 Показать'),
      el('button', { class: 'small grow', onclick: () => copyText(c.number, 'Номер карты') }, '📋 Номер'),
      el('button', { class: 'small', 'aria-label': 'Изменить карту', onclick: () => openCardForm(c) }, '✎')));
  });
  if (state.cards.length) view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Данные банковских карт зашифрованы вместе со всей базой и не попадают в выгрузку для Excel.'));
};
