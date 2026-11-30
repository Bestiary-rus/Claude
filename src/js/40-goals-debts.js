/* ---------- цели ---------- */
function openGoalForm(g) {
  const f = g ? clone(g) : { name: '', icon: '🎯', target: 0, deadline: '' };
  openSheet(g ? 'Изменить цель' : 'Новая цель', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: отпуск, машина, подушка', value: f.name });
    const target = el('input', { inputMode: 'decimal', placeholder: '0', value: f.target ? toInput(f.target) : '' });
    const dl = el('input', { type: 'date', value: f.deadline });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const t = parseAmount(target.value);
      if (!name.value.trim()) { toast('Назовите цель'); return; }
      if (!t) { toast('Укажите, сколько нужно накопить'); return; }
      if (g) Object.assign(g, { name: name.value.trim(), icon: f.icon, target: t, deadline: dl.value });
      else state.goals.push({ id: uid(), name: name.value.trim(), icon: f.icon, target: t, deadline: dl.value, ops: [] });
      close(); commit();
    } },
    el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Название', name))),
    el('div', { class: 'two' }, field('Сколько нужно, ' + state.settings.currency, target), field('К какой дате (необязательно)', dl)),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      g ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить цель «' + g.name + '»?')) { state.goals = state.goals.filter(x => x.id !== g.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
screens.goals = view => {
  view.appendChild(header('Цели', el('button', { class: 'primary small', onclick: () => openGoalForm() }, '＋ Цель')));
  if (!state.goals.length) { view.appendChild(el('div', { class: 'card empty' }, 'Поставьте цель — на что хотите накопить — и отмечайте, сколько уже отложили.')); return; }
  const t = todayStr();
  state.goals.forEach(g => {
    const saved = goalSaved(g), left = Math.max(0, g.target - saved), share = g.target ? saved / g.target : 0, done = saved >= g.target;
    let hint = done ? '🎉 Цель достигнута!' : 'Осталось ' + fmt(left);
    if (!done && g.deadline) {
      const days = daysBetween(t, g.deadline);
      hint += days < 0 ? ' · срок прошёл ' + fmtDate(g.deadline) : ' · до ' + fmtDate(g.deadline) + ' — по ' + fmt(Math.ceil(left / Math.max(1, Math.ceil(days / 30.44)))) + ' в месяц';
    }
    view.appendChild(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('span', { class: 'ic' }, g.icon),
        el('div', { class: 'grow' }, el('b', null, g.name), el('div', { class: 'muted num' }, fmt(saved) + ' из ' + fmt(g.target) + ' · ' + Math.floor(share * 100) + '%')),
        el('button', { class: 'ghost', 'aria-label': 'Изменить цель', onclick: () => openGoalForm(g) }, '✎')),
      el('div', { class: 'track', style: 'height:10px;margin:10px 0 6px' }, el('div', { class: 'fill good', style: 'width:' + Math.min(100, share * 100) + '%' })),
      el('div', { class: 'muted', style: 'font-size:13px;margin-bottom:10px' }, hint),
      el('div', { class: 'row' },
        el('button', { class: 'primary grow', onclick: () => askAmount('Пополнить «' + g.name + '»', 'Отложить', (v, d) => { g.ops.push({ id: uid(), date: d, amount: v }); commit(); }) }, 'Отложить'),
        saved > 0 ? el('button', { class: 'grow', onclick: () => askAmount('Забрать из «' + g.name + '»', 'Забрать', (v, d) => { g.ops.push({ id: uid(), date: d, amount: -Math.min(v, saved) }); commit(); }, 'Сейчас отложено ' + fmt(saved)) }, 'Забрать') : null)));
  });
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Цели — это отдельный учёт: остатки на счетах они не меняют.'));
};

/* ---------- долги ---------- */
function openDebtForm(d, dir) {
  const f = d ? clone(d) : { dir: dir || 'owe', person: '', amount: 0, date: todayStr(), due: '', note: '' };
  openSheet(d ? 'Изменить долг' : 'Новый долг', (body, close) => {
    const person = el('input', { maxLength: 60, placeholder: 'Имя или название банка', value: f.person });
    const amount = el('input', { inputMode: 'decimal', placeholder: '0', value: f.amount ? toInput(f.amount) : '' });
    const date = el('input', { type: 'date', value: f.date }), due = el('input', { type: 'date', value: f.due });
    const note = el('input', { maxLength: 300, placeholder: 'Необязательно', value: f.note });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const a = parseAmount(amount.value);
      if (!person.value.trim()) { toast('Укажите, кто'); return; }
      if (!a) { toast('Введите сумму больше нуля'); return; }
      const r = { dir: f.dir, person: person.value.trim(), amount: a, date: date.value || todayStr(), due: due.value, note: note.value.trim() };
      if (d) Object.assign(d, r); else state.debts.push(Object.assign({ id: uid(), pays: [] }, r));
      close(); commit();
    } },
    seg([{ value: 'owe', label: 'Я должен', cls: 'e' }, { value: 'lent', label: 'Мне должны', cls: 'i' }], f.dir, v => { f.dir = v; }),
    field('Кто', person), field('Сумма, ' + state.settings.currency, amount),
    el('div', { class: 'two' }, field('Когда взяли', date), field('Вернуть до (необязательно)', due)),
    field('Комментарий', note),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      d ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить этот долг?')) { state.debts = state.debts.filter(x => x.id !== d.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
screens.debts = view => {
  view.appendChild(header('Долги', el('button', { class: 'primary small', onclick: () => openDebtForm() }, '＋ Долг')));
  const t = todayStr();
  const section = (dir, title, cls) => {
    const open = state.debts.filter(d => d.dir === dir && debtLeft(d) > 0).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1);
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, title),
      el('b', { class: 'num ' + cls }, fmt(open.reduce((s, d) => s + debtLeft(d), 0)))));
    if (!open.length) c.appendChild(el('div', { class: 'empty' }, dir === 'owe' ? 'Вы никому не должны' : 'Вам никто не должен'));
    open.forEach(d => {
      const left = debtLeft(d), late = d.due && d.due < t;
      c.appendChild(el('div', { style: 'padding:9px 0;border-bottom:1px solid var(--line)' },
        el('div', { class: 'row' }, el('span', { class: 'ic' }, '👤'),
          el('div', { class: 'grow' }, el('b', null, d.person),
            el('div', { class: 'muted', style: 'font-size:13px' }, [d.due ? (late ? 'Просрочено: ' : 'До ') + fmtDate(d.due) : 'с ' + fmtDate(d.date), d.note].filter(Boolean).join(' · '))),
          el('div', { class: 'a num', style: 'text-align:right' }, el('b', { class: cls }, fmt(left)), left !== d.amount ? el('div', { class: 'muted', style: 'font-size:12px' }, 'из ' + fmt(d.amount)) : null)),
        left !== d.amount ? el('div', { class: 'track' }, el('div', { class: 'fill good', style: 'width:' + (100 - left / d.amount * 100) + '%' })) : null,
        el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'small grow', onclick: () => askAmount(dir === 'owe' ? 'Я вернул: ' + d.person : 'Мне вернули: ' + d.person, 'Записать',
            (v, dt) => { d.pays.push({ id: uid(), date: dt, amount: Math.min(v, left) }); commit(); if (v >= left) toast('Долг закрыт 🎉'); }, 'Осталось ' + fmt(left)) }, dir === 'owe' ? 'Вернул часть' : 'Вернули часть'),
          el('button', { class: 'small grow', onclick: () => { if (confirm('Закрыть долг полностью?')) { d.pays.push({ id: uid(), date: t, amount: left }); commit(); } } }, 'Закрыть полностью'),
          el('button', { class: 'small ghost', 'aria-label': 'Изменить долг', onclick: () => openDebtForm(d) }, '✎'))));
    });
    c.appendChild(el('button', { class: 'small ghost', style: 'margin-top:8px', onclick: () => openDebtForm(null, dir) }, '＋ Добавить'));
    view.appendChild(c);
  };
  section('owe', 'Я должен', 'exp');
  section('lent', 'Мне должны', 'inc');
  const closed = state.debts.filter(d => debtLeft(d) === 0);
  if (closed.length) {
    const c = el('div', { class: 'card' }, el('h2', null, 'Закрытые'));
    closed.forEach(d => c.appendChild(el('button', { class: 'item', onclick: () => openDebtForm(d) }, el('span', { class: 'ic' }, '✅'),
      el('span', { class: 't' }, el('b', null, d.person), el('small', null, d.dir === 'owe' ? 'Я был должен' : 'Мне были должны')),
      el('span', { class: 'a num muted' }, fmt(d.amount)))));
    view.appendChild(c);
  }
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Долги — это отдельный учёт: остатки на счетах они не меняют.'));
};
