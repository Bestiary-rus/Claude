/* ---------- форма операции (и запланированной операции) ---------- */
function blankOp() {
  const a = activeAccounts();
  return { type: 'expense', amountStr: '', toAmountStr: '', title: '', acc: a[0] ? a[0].id : state.accounts[0].id, toAcc: '', cat: '', date: todayStr(), note: '', tags: [], receipts: [], repeat: 'none' };
}
/** opts: {mode:'tx'|'plan', rec — редактируемая запись, preset — начальные значения, scan — сразу открыть сканер чека} */
function openTxForm(opts) {
  opts = opts || {};
  const mode = opts.mode || 'tx', rec = opts.rec, isPlan = mode === 'plan';
  const useDraft = !isPlan && !rec && !opts.preset;
  let f = blankOp(), restored = false;
  if (rec) Object.assign(f, clone(rec), { amountStr: toInput(rec.amount), toAmountStr: rec.toAmount ? toInput(rec.toAmount) : '' });
  else if (opts.preset) Object.assign(f, opts.preset);
  else if (useDraft) {
    const d = loadDraft();
    if (d) {
      restored = true;
      ['type', 'amountStr', 'title', 'acc', 'toAcc', 'cat', 'date', 'note'].forEach(k => { if (typeof d[k] === 'string') f[k] = d[k]; });
      f.tags = (d.tags || []).filter(tagById); f.receipts = (d.receipts || []).filter(x => typeof x === 'string');
      if (!accById(f.acc)) f.acc = blankOp().acc;
      if (['expense', 'income', 'transfer'].indexOf(f.type) < 0) f.type = 'expense';
    }
  }
  const original = rec ? (rec.receipts || []).slice() : [];
  const changed = () => { if (useDraft) saveDraft(f); };
  const title = rec ? (isPlan ? 'Запланированная операция' : 'Изменить операцию') : (isPlan ? 'Запланировать' : 'Новая операция');

  openSheet(title, (body, close) => {
    function draw() {
      body.textContent = '';
      if (restored) body.appendChild(el('div', { class: 'banner' }, el('div', { class: 'grow' }, '📝 Восстановлен черновик'),
        el('button', { class: 'small', type: 'button', onclick: () => { clearDraft(); f = blankOp(); restored = false; cleanReceipts(); draw(); } }, 'Очистить')));
      body.appendChild(seg([{ value: 'expense', label: 'Расход', cls: 'e' }, { value: 'income', label: 'Доход', cls: 'i' }, { value: 'transfer', label: 'Перевод' }],
        f.type, v => { f.type = v; f.cat = ''; changed(); draw(); }));

      if (!rec) body.appendChild(el('button', { type: 'button', class: 'scanbtn', onclick: scanReceipt },
        el('span', { class: 'qi', 'aria-hidden': 'true' }, '📷'),
        el('span', { class: 't' }, el('b', null, 'Сканировать чек или квитанцию'), el('small', null, 'Сумма, дата и магазин заполнятся сами')),
        el('span', { class: 'chev', 'aria-hidden': 'true' }, '›')));
      if (!rec && !isPlan) body.appendChild(el('button', { type: 'button', class: 'pdfbtn', onclick: pickPdf },
        el('span', { class: 'pi', 'aria-hidden': 'true' }, '📄'),
        el('span', { class: 't' }, el('b', null, 'PDF-чек из банка'), el('small', null, 'Сумма, дата и получатель заполнятся сами'))));
      const work = el('div', { class: 'muted workhint' });
      const showWork = () => { work.textContent = f.type === 'expense' ? workText(toBase(parseAmount(f.amountStr) || 0, f.acc)) : ''; };
      const amount = el('input', { class: 'amount', inputMode: 'decimal', placeholder: '0 ' + accCur(f.acc), value: f.amountStr, 'aria-label': 'Сумма',
        oninput: () => { f.amountStr = amount.value; changed(); showWork(); } });
      body.appendChild(el('label', { class: 'f' }, amount, work));
      showWork();
      const title = el('input', { maxLength: 60, placeholder: 'Например: Пятёрочка, такси домой, подарок маме', value: f.title, oninput: () => { f.title = title.value; changed(); } });
      body.appendChild(field('Название (необязательно)', title));

      const accs = state.accounts.filter(a => !a.archived || a.id === f.acc || a.id === f.toAcc).map(a => [a.id, a.icon + ' ' + a.name]);
      const accSel = selectOf(accs, f.acc, v => { f.acc = v; changed(); draw(); });
      if (f.type === 'transfer') {
        if (!accById(f.toAcc) || f.toAcc === f.acc) { const o = accs.find(a => a[0] !== f.acc); f.toAcc = o ? o[0] : ''; }
        body.appendChild(el('div', { class: 'two' }, field('Со счёта', accSel), field('На счёт', selectOf(accs, f.toAcc, v => { f.toAcc = v; changed(); draw(); }))));
        if (accCur(f.acc) !== accCur(f.toAcc)) {
          const ta = el('input', { inputMode: 'decimal', placeholder: '0 ' + accCur(f.toAcc), value: f.toAmountStr, oninput: () => { f.toAmountStr = ta.value; } });
          body.appendChild(field('Сколько зачислится, ' + accCur(f.toAcc) + ' (счета в разных валютах)', ta));
        }
      } else {
        body.appendChild(field(f.type === 'income' ? 'На счёт' : 'Со счёта', accSel));
        const cats = state.cats.filter(c => c.type === f.type);
        if (!cats.some(c => c.id === f.cat)) f.cat = cats[0] ? cats[0].id : '';
        const grid = el('div', { class: 'catgrid' });
        cats.forEach(c => grid.appendChild(el('button', { type: 'button', class: c.id === f.cat ? 'on' : '', onclick: e => {
          f.cat = c.id; changed();
          [].forEach.call(grid.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on');
        } }, el('span', null, c.icon), c.name)));
        grid.appendChild(el('button', { type: 'button', class: 'newcat', onclick: () => openCatForm(null, f.type, c => { f.cat = c.id; changed(); draw(); }) }, el('span', null, '＋'), 'Своя'));
        body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Категория'), grid));
      }

      const date = dateInput(f.date, v => { f.date = v; changed(); });
      if (isPlan) body.appendChild(el('div', { class: 'two' }, field('Дата', date),
        field('Повтор', selectOf(Object.keys(REPEATS).map(k => [k, REPEATS[k]]), f.repeat, v => { f.repeat = v; }))));
      else body.appendChild(field('Дата', date));

      const note = el('textarea', { maxLength: 500, placeholder: 'Например: что купили и где', value: f.note, oninput: () => { f.note = note.value; changed(); } });
      body.appendChild(field('Описание', note));

      if (state.tags.length) {
        const chips = el('div', { class: 'chips' });
        state.tags.forEach(t => chips.appendChild(el('button', { type: 'button', class: 'chip' + (f.tags.indexOf(t.id) >= 0 ? ' on' : ''), onclick: e => {
          const i = f.tags.indexOf(t.id);
          if (i >= 0) f.tags.splice(i, 1); else f.tags.push(t.id);
          e.currentTarget.classList.toggle('on', i < 0); changed();
        } }, t.icon + ' ' + t.name)));
        body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Метки'), chips));
      }

      if (!isPlan) {
        const thumbs = el('div', { class: 'thumbs' });
        const drawThumbs = () => {
          thumbs.textContent = '';
          f.receipts.forEach(id => {
            const drop = () => { f.receipts = f.receipts.filter(x => x !== id); changed(); drawThumbs(); };
            if (isPdfId(id)) {
              const size = el('small', null, '…');
              const b = el('button', { type: 'button', class: 'pdfth', title: 'PDF-чек', onclick: () => viewPdf(id, 'Чек ' + (f.date || todayStr()) + '.pdf', drop) }, el('b', null, 'PDF'), size);
              getAttachment(id).then(x => { size.textContent = x ? fileSize(x.size) : 'в облаке'; });
              pdfThumb(id).then(src => { if (src) { b.style.backgroundImage = 'url(' + src + ')'; b.classList.add('pic'); } });
              thumbs.appendChild(b);
              return;
            }
            const img = el('img', { alt: 'Чек' });
            rget(id).then(src => { if (src) { img.src = src; img.onclick = () => viewImage(src, drop); } });
            thumbs.appendChild(img);
          });
          if (f.receipts.length < 10) {
            const inp = el('input', { type: 'file', accept: 'image/*,' + PDF_ACCEPT, multiple: true, hidden: true, onchange: async () => {
              const list = [].slice.call(inp.files, 0, 10 - f.receipts.length);
              inp.value = '';
              for (const file of list) {
                if (isPdfFile(file)) { await addPdf(file, false); continue; }
                try {
                  const id = uid();
                  await rput(id, await shrinkImage(file));
                  if (await rget(id)) f.receipts.push(id); else toast('Не удалось сохранить фото');
                } catch (e) { toast('Этот файл не похож на фото'); }
              }
              changed(); drawThumbs();
            } });
            thumbs.appendChild(inp);
            thumbs.appendChild(el('button', { type: 'button', class: 'addph', onclick: () => inp.click() }, el('span', null, '📎'), 'Фото или PDF'));
          }
        };
        drawThumbs();
        body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Чеки: фото и PDF'), thumbs));
      }

      body.appendChild(el('div', { class: 'row' },
        el('button', { class: 'primary grow', type: 'button', onclick: submit }, rec ? 'Сохранить' : (isPlan ? 'Запланировать' : 'Добавить')),
        rec ? el('button', { class: 'danger', type: 'button', onclick: remove }, 'Удалить') : null));
    }

    // QR-код кассового чека или квитанции ЖКХ: сумма, дата, магазин узнаётся по кассе, фото чека прикрепляется
    function scanReceipt() {
      scanQr('QR-код чека или квитанции', 'Наведите камеру на QR-код внизу кассового чека или в углу квитанции ЖКХ. Чек из банковского приложения — кнопкой «PDF-чек из банка».', async (text, blob) => {
        const r = receiptFromText(text);
        if (!r) { alert('Это не QR-код с кассового чека или квитанции. На чеке он обычно внизу, на квитанции ЖКХ — в углу или рядом с суммой.'); return; }
        const a = applyReceipt(r, false);
        if (!a) return;
        const seen = a.seen;
        if (blob && !isPlan && f.receipts.length < 10) {
          try { const id = uid(); await rput(id, await shrinkImage(blob)); if (await rget(id)) f.receipts.push(id); } catch (e) { /* без фото */ }
        }
        changed(); draw();
        toast(r.kind === 'bill' ? '🧾 Квитанция распознана' + (r.amount ? '' : ' — впишите сумму') : seen ? '🧾 Чек распознан. Магазин узнан по кассе: «' + (seen.title || catView(seen).name) + '»'
          : '🧾 Чек распознан. Впишите название магазина и выберите категорию — в следующий раз узнаю его сам');
      }, { photo: !isPlan, onPdf: file => addPdf(file, true) });
    }
    /** Применяет распознанный чек к форме. soft — PDF прикрепили к уже заполненной операции: трогаем только пустые поля. */
    function applyReceipt(r, soft) {
      const dup = r.chk && state.tx.find(t => t.chk && t.chk === r.chk && (!rec || t.id !== rec.id));
      if (dup && !confirm((r.kind === 'bill' ? 'Эта квитанция уже записана' : 'Этот чек уже записан') + ': ' + fmt(dup.amount, accCur(dup.acc)) + ', ' + dayLabel(dup.date).toLowerCase() + '. Записать ещё раз?')) return null;
      const fill = !soft || !parseAmount(f.amountStr), seen = r.kind === 'pdf' ? null : receiptMemory(r), empty = k => !String(f[k] || '').trim();
      if (fill) {
        const type = r.kind === 'pdf' && f.type === 'transfer' ? 'transfer' : r.type; // свой перевод между счетами — не трогаем
        if (type !== f.type) { f.type = type; f.cat = ''; }
        if (r.amount) f.amountStr = toInput(r.amount);
        if (r.date) f.date = r.date;
      }
      if (r.chk && (fill || !f.chk)) f.chk = r.chk;
      if (r.note && (!soft || empty('note'))) f.note = r.note;
      if (r.title && (!soft || empty('title'))) f.title = r.title;
      if (seen) {
        if (seen.title && (!soft || empty('title'))) f.title = seen.title;
        if (fill && seen.type === f.type) f.cat = seen.cat;
        if (fill && accById(seen.acc) && !accById(seen.acc).archived) f.acc = seen.acc;
      } else if (fill && r.catRe) { const c = state.cats.find(x => x.type === f.type && r.catRe.test(x.name)); if (c) f.cat = c.id; }
      return { seen, fill };
    }
    /** PDF-чек: прикрепляется к операции (в плане — только разбирается) и, если получится, заполняет сумму, дату и получателя. */
    async function addPdf(file, fill) {
      if (file.size > PDF_MAX) { toast('PDF больше 25 МБ — для чека это слишком много'); return; }
      const blob = file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' });
      let attached = false;
      if (!isPlan && f.receipts.length < 10) {
        const id = 'pdf-' + uid();
        try { await putAttachment(id, blob); attached = !!(await files.get(id)); } catch (e) { attached = false; }
        if (attached) f.receipts.push(id); else toast('Не удалось сохранить PDF');
      }
      const r = await receiptFromPdf(blob).catch(() => null), a = r ? applyReceipt(r, !fill) : null;
      changed(); draw();
      if (a) {
        const bits = [];
        if (a.fill && r.amount) bits.push(fmt(r.amount, accCur(f.acc)));
        if (a.fill && r.date) bits.push(dayLabel(r.date).toLowerCase());
        if (f.title) bits.push('«' + f.title + '»');
        toast((bits.length ? '📄 Из PDF: ' + bits.join(', ') : '📄 PDF прикреплён') + (a.fill && !r.amount ? ' — впишите сумму' : ''));
      } else if (attached) toast(fill && !r ? '📄 PDF прикреплён. Сумму в нём найти не удалось — впишите её' : '📄 PDF прикреплён');
      else if (fill && !r) toast('В этом PDF не нашлось суммы чека');
    }
    function pickPdf() {
      document.querySelectorAll('input.pdfpick').forEach(x => x.remove());
      const inp = el('input', { type: 'file', class: 'pdfpick', accept: PDF_ACCEPT, hidden: true, onchange: () => { const file = inp.files[0]; inp.remove(); if (file) addPdf(file, true); } });
      document.body.appendChild(inp);
      inp.click();
    }
    function submit() {
      const amount = parseAmount(f.amountStr);
      if (!amount) { toast('Введите сумму больше нуля'); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { toast('Укажите дату'); return; }
      if (f.type === 'transfer' && (!accById(f.toAcc) || f.toAcc === f.acc)) { toast('Для перевода нужны два разных счёта'); return; }
      let toAmount = 0;
      if (f.type === 'transfer' && accCur(f.acc) !== accCur(f.toAcc)) { toAmount = parseAmount(f.toAmountStr); if (!toAmount) { toast('Укажите, сколько зачислится на второй счёт'); return; } }
      const r = { toAmount, id: rec ? rec.id : uid(), date: f.date, type: f.type, amount, acc: f.acc, toAcc: f.type === 'transfer' ? f.toAcc : '',
        cat: f.type === 'transfer' ? '' : f.cat, title: f.title.trim(), note: f.note.trim(), tags: f.tags.slice() };
      if (f.chk && !isPlan) r.chk = f.chk;
      if (isPlan) {
        r.repeat = f.repeat; r.anchor = +f.date.slice(8, 10);
        state.plans = rec ? state.plans.map(x => x.id === r.id ? r : x) : state.plans.concat(r);
      } else {
        r.receipts = f.receipts.slice();
        state.tx = rec ? state.tx.map(x => x.id === r.id ? r : x) : state.tx.concat(r);
        original.filter(x => r.receipts.indexOf(x) < 0).forEach(x => delAttachment(x));
        cur = r.date.slice(0, 7);
        if (useDraft) clearDraft();
        if (opts.onSaved) opts.onSaved(r);
      }
      close(); commit();
      toast(rec ? 'Сохранено' : (isPlan ? 'Запланировано' : 'Операция добавлена'));
    }
    function remove() {
      if (!confirm(isPlan ? 'Удалить запланированную операцию?' : 'Удалить эту операцию?')) return;
      if (isPlan) state.plans = state.plans.filter(x => x.id !== rec.id);
      else { state.tx = state.tx.filter(x => x.id !== rec.id); state.trash.push(Object.assign({}, rec, { deletedAt: todayStr() })); }
      close(); commit();
      if (!isPlan) toast('Операция в корзине — её можно вернуть: Меню → «Корзина операций»');
    }
    draw();
    if (opts.scan && !rec) scanReceipt();   // «Сканировать чек» с главной или из меню — сразу камера
    else if (!rec && !restored) setTimeout(() => { const a = body.querySelector('.amount'); if (a) a.focus(); }, 50);
  }, () => { if (!rec) render(); });
}

/* ---------- строка операции ---------- */
function opAmount(t) {
  const cls = t.type === 'income' ? 'inc' : t.type === 'expense' ? 'exp' : '';
  return el('span', { class: 'num ' + cls }, (t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '') + fmt(t.amount, accCur(t.acc)));
}
function opTitle(t) {
  if (t.title) return t.title;
  if (t.type !== 'transfer') return catView(t).name;
  const a = accById(t.acc), b = accById(t.toAcc);
  return (a ? a.name : '?') + ' → ' + (b ? b.name : '?');
}
function txRow(t) {
  const acc = accById(t.acc), bits = [];
  if (t.title) bits.push(t.type === 'transfer' ? (acc ? acc.name : '?') + ' → ' + ((accById(t.toAcc) || {}).name || '?') : catView(t).name);
  if (t.type !== 'transfer' && acc) bits.push(acc.icon + ' ' + acc.name);
  if (t.type === 'transfer') bits.push('Перевод');
  t.tags.forEach(id => { const g = tagById(id); if (g) bits.push(g.icon); });
  if (t.receipts && t.receipts.length) bits.push('📎' + t.receipts.length);
  if (t.note) bits.push(t.note.split('\n')[0]);
  return el('button', { class: 'item', onclick: () => openTxForm({ rec: t }) },
    el('span', { class: 'ic' }, catView(t).icon),
    el('span', { class: 't' }, el('b', null, opTitle(t)), el('small', null, bits.join(' · '))),
    el('span', { class: 'a' }, opAmount(t)));
}

/* ---------- экран «Операции» ---------- */
const flt = { type: '', acc: '', tag: '', q: '' };
screens.tx = view => {
  view.appendChild(header('Операции'));
  view.appendChild(monthNav());
  const search = el('input', { type: 'search', placeholder: 'Поиск по названию, описанию, категории', value: flt.q, oninput: () => { flt.q = search.value; drawList(); } });
  const filters = el('div', { class: 'two', style: 'margin:8px 0' },
    selectOf([['', 'Все счета']].concat(state.accounts.map(a => [a.id, a.icon + ' ' + a.name])), flt.acc, v => { flt.acc = v; drawList(); }),
    selectOf([['', 'Все метки']].concat(state.tags.map(t => [t.id, t.icon + ' ' + t.name])), flt.tag, v => { flt.tag = v; drawList(); }));
  const box = el('div', { class: 'card' });
  view.appendChild(seg([{ value: '', label: 'Все' }, { value: 'expense', label: 'Расходы', cls: 'e' }, { value: 'income', label: 'Доходы', cls: 'i' }, { value: 'transfer', label: 'Переводы' }],
    flt.type, v => { flt.type = v; drawList(); }));
  view.appendChild(search); view.appendChild(filters); view.appendChild(box);
  function drawList() {
    box.textContent = '';
    const q = flt.q.trim().toLowerCase();
    const rows = state.tx.filter(t => t.date.slice(0, 7) === cur
      && (!flt.type || t.type === flt.type)
      && (!flt.acc || t.acc === flt.acc || t.toAcc === flt.acc)
      && (!flt.tag || t.tags.indexOf(flt.tag) >= 0)
      && (!q || (opTitle(t) + ' ' + catView(t).name + ' ' + t.note).toLowerCase().indexOf(q) >= 0))
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1));
    if (!rows.length) { box.appendChild(el('div', { class: 'empty' }, 'Здесь пока пусто. Нажмите ＋ внизу, чтобы добавить операцию.')); return; }
    let day = '';
    rows.forEach(t => {
      if (t.date !== day) {
        day = t.date;
        const sum = rows.filter(x => x.date === day).reduce((s, x) => s + (x.type === 'income' ? bv(x) : x.type === 'expense' ? -bv(x) : 0), 0);
        box.appendChild(el('div', { class: 'day' }, el('span', null, dayLabel(day)), el('span', { class: 'num' }, sum ? (sum > 0 ? '+' : '') + fmt(sum) : '')));
      }
      box.appendChild(txRow(t));
    });
  }
  drawList();
};
