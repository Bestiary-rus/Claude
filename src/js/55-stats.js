/* ---------- графики (SVG) ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  for (let i = 2; i < arguments.length; i++) {
    const c = arguments[i];
    (Array.isArray(c) ? c : [c]).forEach(x => { if (x != null) e.appendChild(typeof x === 'object' ? x : document.createTextNode(String(x))); });
  }
  return e;
}
/** Короткая запись суммы для осей: 12 тыс, 1,5 млн. */
function shortNum(k) {
  const v = Math.abs(k) / 100, d = NUMFMTS[state.settings.numFmt].d, sign = k < 0 ? '−' : '';
  const f = (x, unit) => sign + String(Math.round(x * 10) / 10).replace('.', d) + unit;
  if (v >= 1e9) return f(v / 1e9, ' млрд');
  if (v >= 1e6) return f(v / 1e6, ' млн');
  if (v >= 1e4) return f(v / 1e3, ' тыс');
  return sign + Math.round(v);
}
/** «Круглая» верхняя граница оси. */
function niceMax(v) {
  if (v <= 0) return 100;
  const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function legend(series) {
  return el('div', { class: 'legend' }, series.map(s => el('span', null, el('i', { style: 'background:' + s.color + (s.dash ? ';opacity:.55' : '') }), s.name)));
}
/** Карточка графика: заголовок, сам график, легенда и строка, куда выводится значение под пальцем. */
function chartCard(title, hint, build) {
  const read = el('div', { class: 'readout' }, hint);
  const card = el('div', { class: 'card' }, el('h2', null, title));
  const parts = build(text => { read.textContent = text; });
  [].concat(parts).forEach(p => { if (p) card.appendChild(p); });
  card.appendChild(read);
  return card;
}
const CW = 340, CH = 170, PL = 40, PR = 8, PT = 10, PB = 20;
function axes(lo, hi, labels, step) {
  const g = sv('g', null), y = v => PT + (CH - PT - PB) * (1 - (v - lo) / (hi - lo));
  // делений столько, чтобы подписи были круглыми: у шкал «250» и «500» — пять (50, 100, 150…), иначе выходит «187,5 тыс»
  const p10 = Math.pow(10, Math.floor(Math.log10(hi > 0 ? hi : 1))), lead = Math.round(hi / p10 * 10) / 10;
  const div = lo === 0 && (lead === 2.5 || lead === 5) ? 5 : 4;
  for (let i = 0; i <= div; i++) {
    const v = lo + (hi - lo) * i / div, t = shortNum(v);
    g.appendChild(sv('line', { x1: PL, x2: CW - PR, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 1 }));
    const tx = sv('text', { x: PL - 5, y: y(v) + 3.5, 'text-anchor': 'end', class: 'ax' }, t);
    if (t.length > 8) tx.style.fontSize = '7.5px'; // длинная подпись не должна обрезаться левым краем графика
    g.appendChild(tx);
  }
  const band = (CW - PL - PR) / labels.length;
  labels.forEach((l, i) => { if (i % (step || 1) === 0) g.appendChild(sv('text', { x: PL + band * (i + 0.5), y: CH - 5, 'text-anchor': 'middle', class: 'ax' }, l)); });
  return { g, y, band };
}
/** Столбцы: одна или несколько серий рядом. opts: {labels, series:[{name,color,values}], say(i)} */
function barChart(o) {
  const hi = niceMax(Math.max.apply(null, o.series.map(s => Math.max.apply(null, s.values)).concat(1)));
  const a = axes(0, hi, o.labels, o.step), svg = sv('svg', { viewBox: '0 0 ' + CW + ' ' + CH, class: 'chart', role: 'img', 'aria-label': o.title }, a.g);
  const n = o.series.length, w = Math.min(24, Math.max(3, (a.band - 4) / n - 2));
  o.labels.forEach((l, i) => {
    const x0 = PL + a.band * i + (a.band - (w + 2) * n + 2) / 2;
    o.series.forEach((s, k) => {
      const v = s.values[i], y = a.y(v), h = a.y(0) - y, x = x0 + k * (w + 2), r = Math.min(4, w / 2, h);
      if (h > 0.3) svg.appendChild(sv('path', { fill: s.color, d: 'M' + x + ' ' + (y + h) + 'V' + (y + r) + 'q0 ' + (-r) + ' ' + r + ' ' + (-r) + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + (y + h) + 'z' }));
    });
    const hit = sv('rect', { x: PL + a.band * i, y: PT, width: a.band, height: CH - PT - PB, fill: 'transparent', class: 'hit' });
    const on = () => o.say(i);
    hit.addEventListener('click', on); hit.addEventListener('mouseenter', on);
    svg.appendChild(hit);
  });
  return svg;
}
/** Линии. opts: {labels, series:[{name,color,values,dash}], say(i)}; values могут содержать null (нет данных). */
function lineChart(o) {
  const all = [].concat.apply([], o.series.map(s => s.values)).filter(v => v != null);
  let lo = Math.min.apply(null, all.concat(0)), hi = Math.max.apply(null, all.concat(1));
  hi = niceMax(hi); lo = lo < 0 ? -niceMax(-lo) : 0;
  const a = axes(lo, hi, o.labels, o.step), svg = sv('svg', { viewBox: '0 0 ' + CW + ' ' + CH, class: 'chart', role: 'img', 'aria-label': o.title }, a.g);
  const x = i => PL + a.band * (i + 0.5);
  if (lo < 0) svg.appendChild(sv('line', { x1: PL, x2: CW - PR, y1: a.y(0), y2: a.y(0), stroke: 'var(--muted)', 'stroke-width': 1 }));
  const mark = sv('line', { y1: PT, y2: CH - PB, stroke: 'var(--muted)', 'stroke-width': 1, visibility: 'hidden' });
  svg.appendChild(mark);
  o.series.forEach(s => {
    let d = '', last = -1;
    s.values.forEach((v, i) => { if (v != null) { d += (d ? 'L' : 'M') + x(i) + ' ' + a.y(v); last = i; } });
    if (!d) return;
    svg.appendChild(sv('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash ? '5 4' : null, opacity: s.dash ? 0.6 : null }));
    svg.appendChild(sv('circle', { cx: x(last), cy: a.y(s.values[last]), r: 4, fill: s.color, stroke: 'var(--card)', 'stroke-width': 2 }));
  });
  o.labels.forEach((l, i) => {
    const hit = sv('rect', { x: PL + a.band * i, y: PT, width: a.band, height: CH - PT - PB, fill: 'transparent', class: 'hit' });
    const on = () => { mark.setAttribute('x1', x(i)); mark.setAttribute('x2', x(i)); mark.setAttribute('visibility', 'visible'); o.say(i); };
    hit.addEventListener('click', on); hit.addEventListener('mouseenter', on);
    svg.appendChild(hit);
  });
  return svg;
}
/** Кольцевая диаграмма. parts: [{name, value, color}] */
function donut(parts, total, say) {
  const R = 62, r = 40, C = 75, svg = sv('svg', { viewBox: '0 0 150 150', class: 'donut', role: 'img', 'aria-label': 'Структура по категориям' });
  const big = sv('text', { x: C, y: C - 2, 'text-anchor': 'middle', class: 'dn-big' });
  // длинная сумма («123,4 тыс») не должна вылезать на кольцо — уменьшаем шрифт под длину
  const fit = t => { big.textContent = t; big.style.fontSize = (t.length > 8 ? 13 : t.length > 6 ? 15 : 17) + 'px'; };
  fit(shortNum(total));
  const small = sv('text', { x: C, y: C + 14, 'text-anchor': 'middle', class: 'ax' }, 'всего');
  let ang = -Math.PI / 2;
  const pt = (rad, a) => (C + rad * Math.cos(a)) + ' ' + (C + rad * Math.sin(a));
  parts.forEach(p => {
    const da = p.value / total * Math.PI * 2, a0 = ang, a1 = ang + Math.min(da, Math.PI * 2 - 0.0001), lg = da > Math.PI ? 1 : 0;
    ang += da;
    const seg = sv('path', { fill: p.color, stroke: 'var(--card)', 'stroke-width': 2, class: 'hit',
      d: 'M' + pt(R, a0) + 'A' + R + ' ' + R + ' 0 ' + lg + ' 1 ' + pt(R, a1) + 'L' + pt(r, a1) + 'A' + r + ' ' + r + ' 0 ' + lg + ' 0 ' + pt(r, a0) + 'z' });
    const on = () => { fit(Math.round(p.value / total * 100) + '%'); small.textContent = p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name; say(p); };
    seg.addEventListener('click', on); seg.addEventListener('mouseenter', on);
    p.pick = on;
    svg.appendChild(seg);
  });
  svg.appendChild(big); svg.appendChild(small);
  return svg;
}

/* ---------- доп. виды графиков (переключаемые) ---------- */
/** Круговая (полная) диаграмма. */
function pieChart(parts, total, say) {
  const R = 70, C = 75, svg = sv('svg', { viewBox: '0 0 150 150', class: 'donut', role: 'img', 'aria-label': 'Круговая диаграмма' });
  let ang = -Math.PI / 2;
  const pt = (rad, a) => (C + rad * Math.cos(a)) + ' ' + (C + rad * Math.sin(a));
  parts.forEach(p => {
    const da = p.value / total * Math.PI * 2, a0 = ang, a1 = ang + Math.min(da, Math.PI * 2 - 0.0001), lg = da > Math.PI ? 1 : 0;
    ang += da;
    const seg = sv('path', { fill: p.color, stroke: 'var(--card)', 'stroke-width': 2, class: 'hit',
      d: 'M' + C + ' ' + C + 'L' + pt(R, a0) + 'A' + R + ' ' + R + ' 0 ' + lg + ' 1 ' + pt(R, a1) + 'z' });
    const on = () => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '%');
    seg.addEventListener('click', on); seg.addEventListener('mouseenter', on);
    p.pick = on; svg.appendChild(seg);
  });
  return svg;
}
/** Горизонтальные полосы (рейтинг категорий). HTML — чисто под тему. */
function hbars(parts, total, say) {
  const max = Math.max.apply(null, parts.map(p => p.value).concat(1));
  return el('div', { class: 'hbars' }, parts.map(p => el('button', { class: 'hbar', onclick: () => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '%') },
    el('div', { class: 'top' }, el('span', { class: 't' }, p.icon + ' ' + p.name), el('span', { class: 'num' }, fmt(p.value) + ' · ' + Math.round(p.value / total * 100) + '%')),
    el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + Math.max(1, p.value / max * 100) + '%;background:' + p.color })))));
}
/** Вертикальные столбцы с цветом каждой категории. */
function catBars(parts, total, say) {
  const labels = parts.map(p => p.icon), hi = niceMax(Math.max.apply(null, parts.map(p => p.value).concat(1)));
  const a = axes(0, hi, labels, 1), svg = sv('svg', { viewBox: '0 0 ' + CW + ' ' + CH, class: 'chart', role: 'img', 'aria-label': 'Столбцы по категориям' }, a.g);
  const w = Math.min(28, a.band - 8);
  parts.forEach((p, i) => {
    const y = a.y(p.value), h = a.y(0) - y, x = PL + a.band * i + (a.band - w) / 2, r = Math.min(4, w / 2, h);
    if (h > 0.3) svg.appendChild(sv('path', { fill: p.color, d: 'M' + x + ' ' + (y + h) + 'V' + (y + r) + 'q0 ' + (-r) + ' ' + r + ' ' + (-r) + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + (y + h) + 'z' }));
    const hit = sv('rect', { x: PL + a.band * i, y: PT, width: a.band, height: CH - PT - PB, fill: 'transparent', class: 'hit' });
    const on = () => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '%');
    hit.addEventListener('click', on); hit.addEventListener('mouseenter', on); svg.appendChild(hit);
  });
  return svg;
}
/** Плитки (treemap): площадь плитки пропорциональна сумме. */
function treemap(parts, total, say) {
  const W = CW, H = 150, svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Плитки по категориям' });
  const tile = (p, tx, ty, tw, th) => {
    const g = sv('g', { class: 'hit' });
    g.appendChild(sv('rect', { x: tx, y: ty, width: tw, height: th, rx: 4, fill: p.color, stroke: 'var(--card)', 'stroke-width': 2 }));
    if (tw > 40 && th > 18) g.appendChild(sv('text', { x: tx + 6, y: ty + 17, class: 'tmlabel' }, p.icon + (tw > 78 ? ' ' + p.name.slice(0, Math.floor((tw - 20) / 8)) : '')));
    if (tw > 40 && th > 34) g.appendChild(sv('text', { x: tx + 6, y: ty + 32, class: 'tmval' }, Math.round(p.value / total * 100) + '%'));
    const on = () => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '%');
    g.addEventListener('click', on); g.addEventListener('mouseenter', on);
    svg.appendChild(g);
  };
  // раскладываем по рядам: в каждом ряду плитки, пока их суммарная доля не достигнет ~ширины экрана
  const rows = [], perRow = Math.max(1, Math.round(Math.sqrt(parts.length)));
  for (let i = 0; i < parts.length; i += perRow) rows.push(parts.slice(i, i + perRow));
  const rowSum = r => r.reduce((a, p) => a + p.value, 0), grand = total || 1;
  let y = 0;
  rows.forEach(r => {
    const rh = H * rowSum(r) / grand, rs = rowSum(r) || 1;
    let x = 0;
    r.forEach(p => { const w = W * p.value / rs; tile(p, x, y, Math.max(1, w - 2), Math.max(1, rh - 2)); x += w; });
    y += rh;
  });
  return svg;
}
/** Радар (паутинка): сравнение категорий по величине. */
function radar(parts, total, say) {
  const C = 85, R = 66, n = parts.length, max = Math.max.apply(null, parts.map(p => p.value).concat(1));
  const svg = sv('svg', { viewBox: '0 0 170 185', class: 'chart', role: 'img', 'aria-label': 'Радар по категориям' });
  const ang = i => -Math.PI / 2 + i / n * Math.PI * 2, pt = (rad, i) => (C + rad * Math.cos(ang(i))) + ' ' + (C + rad * Math.sin(ang(i)));
  for (let g = 1; g <= 3; g++) { let d = ''; for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + pt(R * g / 3, i); svg.appendChild(sv('path', { d: d + 'z', fill: 'none', stroke: 'var(--line)', 'stroke-width': 1 })); }
  for (let i = 0; i < n; i++) svg.appendChild(sv('line', { x1: C, y1: C, x2: (C + R * Math.cos(ang(i))), y2: (C + R * Math.sin(ang(i))), stroke: 'var(--line)', 'stroke-width': 1 }));
  let d = '';
  parts.forEach((p, i) => { const rad = R * p.value / max; d += (i ? 'L' : 'M') + ((C + rad * Math.cos(ang(i))) + ' ' + (C + rad * Math.sin(ang(i)))); });
  svg.appendChild(sv('path', { d: d + 'z', fill: 'var(--accent)', 'fill-opacity': 0.22, stroke: 'var(--accent)', 'stroke-width': 2 }));
  parts.forEach((p, i) => {
    const rad = R * p.value / max, px = C + rad * Math.cos(ang(i)), py = C + rad * Math.sin(ang(i));
    const dot = sv('circle', { cx: px, cy: py, r: 8, fill: 'transparent', class: 'hit' });
    const on = () => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '%');
    dot.addEventListener('click', on); dot.addEventListener('mouseenter', on); svg.appendChild(dot);
    svg.appendChild(sv('circle', { cx: px, cy: py, r: 3, fill: 'var(--accent)' }));
    svg.appendChild(sv('text', { x: (C + (R + 10) * Math.cos(ang(i))), y: (C + (R + 10) * Math.sin(ang(i))) + 3, 'text-anchor': Math.cos(ang(i)) > 0.3 ? 'start' : Math.cos(ang(i)) < -0.3 ? 'end' : 'middle', class: 'ax' }, p.icon));
  });
  return svg;
}
/** Области: линии с заливкой под ними. */
function areaChart(o) {
  const all = [].concat.apply([], o.series.map(s => s.values)).filter(v => v != null);
  let hi = niceMax(Math.max.apply(null, all.concat(1)));
  const a = axes(0, hi, o.labels, o.step), svg = sv('svg', { viewBox: '0 0 ' + CW + ' ' + CH, class: 'chart', role: 'img', 'aria-label': o.title }, a.g);
  const x = i => PL + a.band * (i + 0.5);
  const mark = sv('line', { y1: PT, y2: CH - PB, stroke: 'var(--muted)', 'stroke-width': 1, visibility: 'hidden' }); svg.appendChild(mark);
  o.series.forEach(s => {
    let d = '', last = -1; s.values.forEach((v, i) => { if (v != null) { d += (d ? 'L' : 'M') + x(i) + ' ' + a.y(v); last = i; } });
    if (!d) return;
    svg.appendChild(sv('path', { d: d + 'L' + x(last) + ' ' + a.y(0) + 'L' + x(0) + ' ' + a.y(0) + 'z', fill: s.color, 'fill-opacity': 0.18, stroke: 'none' }));
    svg.appendChild(sv('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  });
  o.labels.forEach((l, i) => { const hit = sv('rect', { x: PL + a.band * i, y: PT, width: a.band, height: CH - PT - PB, fill: 'transparent', class: 'hit' });
    const on = () => { mark.setAttribute('x1', x(i)); mark.setAttribute('x2', x(i)); mark.setAttribute('visibility', 'visible'); o.say(i); };
    hit.addEventListener('click', on); hit.addEventListener('mouseenter', on); svg.appendChild(hit); });
  return svg;
}
/** Диверг. столбцы вокруг нуля (например остаток = доход − расход). */
function netBars(o) {
  const vals = o.values, lo0 = Math.min.apply(null, vals.concat(0)), hi0 = Math.max.apply(null, vals.concat(0));
  const hi = niceMax(hi0), lo = lo0 < 0 ? -niceMax(-lo0) : 0;
  const a = axes(lo, hi, o.labels, o.step), svg = sv('svg', { viewBox: '0 0 ' + CW + ' ' + CH, class: 'chart', role: 'img', 'aria-label': o.title }, a.g);
  svg.appendChild(sv('line', { x1: PL, x2: CW - PR, y1: a.y(0), y2: a.y(0), stroke: 'var(--muted)', 'stroke-width': 1 }));
  const w = Math.min(22, a.band - 6);
  vals.forEach((v, i) => {
    const y0 = a.y(0), y1 = a.y(v), top = Math.min(y0, y1), h = Math.abs(y1 - y0), x = PL + a.band * i + (a.band - w) / 2;
    if (h > 0.3) svg.appendChild(sv('rect', { x, y: top, width: w, height: h, rx: 3, fill: v >= 0 ? 'var(--inc)' : 'var(--exp)' }));
    const hit = sv('rect', { x: PL + a.band * i, y: PT, width: a.band, height: CH - PT - PB, fill: 'transparent', class: 'hit' });
    const on = () => o.say(i); hit.addEventListener('click', on); hit.addEventListener('mouseenter', on); svg.appendChild(hit);
  });
  return svg;
}
/** Переключатель вида графика: кнопки, запоминает выбор в настройках. */
function chartSwitch(options, key, def) {
  const cur0 = state.settings[key] && options.some(o => o.value === state.settings[key]) ? state.settings[key] : def;
  return seg(options, cur0, v => { state.settings[key] = v; commit(); });
}

/* ---------- аналитика ---------- */
let statType = 'expense';
const prevMonth = m => { let y = +m.slice(0, 4), k = +m.slice(5, 7) - 2; if (k < 0) { k = 11; y--; } return y + '-' + pad(k + 1); };
screens.stats = view => {
  view.appendChild(header('Аналитика'));
  view.appendChild(monthNav());
  const prev = prevMonth(cur), mtx = monthTx(), ptx = state.tx.filter(t => t.date.slice(0, 7) === prev);
  const inc = sumType(mtx, 'income'), exp = sumType(mtx, 'expense'), pexp = sumType(ptx, 'expense');
  const days = new Date(+cur.slice(0, 4), +cur.slice(5, 7), 0).getDate(), today = todayStr();
  const passed = cur === today.slice(0, 7) ? +today.slice(8, 10) : cur < today.slice(0, 7) ? days : 0;
  const kpi = (l, v, cls, sub) => el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, l), el('b', { class: 'num ' + (cls || '') }, v), sub ? el('small', { class: 'muted' }, sub) : null);
  const delta = pexp ? Math.round((exp - pexp) / pexp * 100) : null;
  view.appendChild(el('div', { class: 'kpis' },
    kpi('Доходы', fmt(inc)), kpi('Расходы', fmt(exp)),
    kpi('Остаток за месяц', fmt(inc - exp), inc - exp < 0 ? 'exp' : ''),
    kpi('Норма сбережений', inc ? Math.round((inc - exp) / inc * 100) + '%' : '—', '', 'доля дохода, которая осталась'),
    kpi('В среднем в день', passed ? fmt(Math.round(exp / passed)) : '—', '', 'расходы за прошедшие дни'),
    kpi('К прошлому месяцу', delta === null ? '—' : (delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : '') + delta + '%', '', delta === null ? 'нет данных' : delta > 0 ? 'тратите больше' : delta < 0 ? 'тратите меньше' : 'без изменений')));

  const dg = digest();
  if (dg.length) view.appendChild(el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '🗞️ Сводка'), el('button', { class: 'small', onclick: () => go('forecast') }, '🔮 Прогноз')),
    dg.map(l => el('div', { class: 'dline' }, el('span', null, l.icon), el('div', null, l.text)))));

  // структура по категориям
  const by = {};
  mtx.forEach(t => { if (t.type === statType) by[t.cat] = (by[t.cat] || 0) + bv(t); });
  const total = Object.keys(by).reduce((s, k) => s + by[k], 0);
  const sorted = Object.keys(by).sort((a, b) => by[b] - by[a]);
  const top = sorted.slice(0, 7), order = state.cats.map(c => c.id);
  const slot = {}; // цвет закрепляется за категорией по её месту в списке, а не по размеру доли
  top.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b)).forEach((id, i) => { slot[id] = 'var(--s' + (i + 1) + ')'; });
  const parts = top.map(id => { const c = catById(id) || { icon: '❔', name: 'Без категории' }; return { name: c.name, icon: c.icon, value: by[id], color: slot[id] }; });
  const rest = sorted.slice(7).reduce((s, k) => s + by[k], 0);
  if (rest) parts.push({ name: 'Остальное', icon: '…', value: rest, color: 'var(--muted)' });
  view.appendChild(chartCard('Структура: на что ' + (statType === 'expense' ? 'уходят деньги' : 'приходят деньги'), total ? 'Нажмите на сектор или строку' : '', say => {
    const sw = seg([{ value: 'expense', label: 'Расходы', cls: 'e' }, { value: 'income', label: 'Доходы', cls: 'i' }], statType, v => { statType = v; render(); });
    if (!total) return [sw, el('div', { class: 'empty' }, 'За этот месяц данных нет')];
    const tell = p => say(p.icon + ' ' + p.name + ': ' + fmt(p.value) + ' — ' + Math.round(p.value / total * 100) + '% от всех');
    const picker = chartSwitch([{ value: 'donut', label: '◎ Кольцо' }, { value: 'pie', label: '● Круг' }, { value: 'hbars', label: '▭ Полосы' }, { value: 'bars', label: '▮ Столбцы' }, { value: 'treemap', label: '▦ Плитки' }, { value: 'radar', label: '✦ Радар' }], 'catChart', 'donut');
    const kind = (state.settings.catChart && ['donut','pie','hbars','bars','treemap','radar'].indexOf(state.settings.catChart) >= 0) ? state.settings.catChart : 'donut';
    const list = el('div', { class: 'dlegend' }, parts.map(p => el('button', { class: 'item', onclick: () => tell(p) },
      el('i', { style: 'background:' + p.color }), el('span', { class: 't' }, p.icon + ' ' + p.name),
      el('span', { class: 'a num' }, fmt(p.value), el('small', null, Math.round(p.value / total * 100) + '%')))));
    const chart = kind === 'pie' ? pieChart(parts, total, tell) : kind === 'hbars' ? hbars(parts, total, tell) : kind === 'bars' ? catBars(parts, total, tell)
      : kind === 'treemap' ? treemap(parts, total, tell) : kind === 'radar' ? radar(parts, total, tell) : donut(parts, total, tell);
    const body = (kind === 'donut' || kind === 'pie' || kind === 'radar') ? el('div', { class: 'donutrow' }, chart, list) : el('div', null, chart, list);
    return [sw, picker, body];
  }));

  // темп трат: накопительно по дням, этот месяц и прошлый
  const cum = (list, upto) => { const a = []; let s = 0; for (let d = 1; d <= days; d++) { list.forEach(t => { if (t.type === 'expense' && +t.date.slice(8, 10) === d) s += bv(t); }); a.push(d <= upto ? s : null); } return a; };
  const cNow = cum(mtx, passed || days), cPrev = cum(ptx, days);
  const dl = []; for (let d = 1; d <= days; d++) dl.push(String(d));
  const sPace = [{ name: MONTHS[+cur.slice(5, 7) - 1], color: 'var(--s1)', values: cNow }, { name: MONTHS[+prev.slice(5, 7) - 1] + ' (прошлый)', color: 'var(--muted)', values: cPrev, dash: true }];
  view.appendChild(chartCard('Темп трат по дням', 'Нажмите на день', say => [
    lineChart({ title: 'Расходы нарастающим итогом', labels: dl, step: 5, series: sPace,
      say: i => say((i + 1) + '-е число: потрачено ' + (cNow[i] == null ? '—' : fmt(cNow[i])) + ', месяц назад к этому дню — ' + fmt(cPrev[i])) }),
    legend(sPace)]));

  // 12 месяцев
  const months = []; let m = cur;
  for (let i = 0; i < 12; i++) { months.unshift(m); m = prevMonth(m); }
  const mi = months.map(() => 0), me = months.map(() => 0);
  let base = state.accounts.reduce((s, a) => s + toBase(a.initial, a.id), 0);
  const worth = months.map(() => 0), deltaBy = {};
  state.tx.forEach(t => {
    const k = months.indexOf(t.date.slice(0, 7));
    if (t.type === 'transfer') return;
    const v = t.type === 'income' ? bv(t) : -bv(t);
    if (t.date.slice(0, 7) < months[0]) base += v;
    else if (k >= 0) { deltaBy[k] = (deltaBy[k] || 0) + v; if (t.type === 'income') mi[k] += bv(t); else me[k] += bv(t); }
  });
  months.forEach((x, i) => { base += deltaBy[i] || 0; worth[i] = base; });
  const ml = months.map(x => SHORT[+x.slice(5, 7) - 1]), full = i => MONTHS[+months[i].slice(5, 7) - 1] + ' ' + months[i].slice(0, 4);
  const sIE = [{ name: 'Доходы', color: 'var(--inc)', values: mi }, { name: 'Расходы', color: 'var(--exp)', values: me }];
  view.appendChild(chartCard('Доходы и расходы за 12 месяцев', 'Нажмите на месяц', say => {
    const kind = (state.settings.monthChart && ['bars','lines','area','net'].indexOf(state.settings.monthChart) >= 0) ? state.settings.monthChart : 'bars';
    const picker = chartSwitch([{ value: 'bars', label: '▮ Столбцы' }, { value: 'lines', label: '／ Линии' }, { value: 'area', label: '◣ Области' }, { value: 'net', label: '± Разница' }], 'monthChart', 'bars');
    const sayM = i => say(full(i) + ': доходы ' + fmt(mi[i]) + ', расходы ' + fmt(me[i]) + ', остаток ' + fmt(mi[i] - me[i]));
    let chart, leg = legend(sIE);
    if (kind === 'lines') chart = lineChart({ title: 'Доходы и расходы', labels: ml, series: sIE, say: sayM });
    else if (kind === 'area') chart = areaChart({ title: 'Доходы и расходы', labels: ml, series: sIE, say: sayM });
    else if (kind === 'net') { chart = netBars({ title: 'Остаток по месяцам', labels: ml, values: mi.map((v, i) => v - me[i]), say: i => say(full(i) + ': остаток ' + fmt(mi[i] - me[i])) }); leg = el('div', { class: 'legend' }, el('span', null, el('i', { style: 'background:var(--inc)' }), 'плюс'), el('span', null, el('i', { style: 'background:var(--exp)' }), 'минус')); }
    else chart = barChart({ title: 'Доходы и расходы по месяцам', labels: ml, series: sIE, say: sayM });
    return [picker, chart, leg];
  }));
  view.appendChild(chartCard('Сколько всего денег (на конец месяца)', 'Сейчас: ' + fmt(worth[11]), say => [
    lineChart({ title: 'Капитал по месяцам', labels: ml, series: [{ name: 'Все счета', color: 'var(--s1)', values: worth }], say: i => say(full(i) + ': ' + fmt(worth[i])) })]));

  // дни недели
  const wd = [0, 0, 0, 0, 0, 0, 0], names = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], fullWd = ['понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам', 'воскресеньям'];
  mtx.forEach(t => { if (t.type === 'expense') wd[(parseDate(t.date).getDay() + 6) % 7] += bv(t); });
  view.appendChild(chartCard('В какие дни недели тратите', 'Нажмите на столбик', say => [
    barChart({ title: 'Расходы по дням недели', labels: names, series: [{ name: 'Расходы', color: 'var(--s1)', values: wd }], say: i => say('По ' + fullWd[i] + ' за месяц: ' + fmt(wd[i]) + (exp ? ' — ' + Math.round(wd[i] / exp * 100) + '%' : '')) })]));

  // отчёт по категориям
  const pby = {}, rows = el('tbody');
  ptx.forEach(t => { if (t.type === 'expense') pby[t.cat] = (pby[t.cat] || 0) + bv(t); });
  const eby = {}; mtx.forEach(t => { if (t.type === 'expense') eby[t.cat] = (eby[t.cat] || 0) + bv(t); });
  Object.keys(Object.assign({}, eby, pby)).sort((a, b) => (eby[b] || 0) - (eby[a] || 0)).forEach(id => {
    const c = catById(id) || { icon: '❔', name: 'Без категории' }, a = eby[id] || 0, b = pby[id] || 0, d = a - b;
    rows.appendChild(el('tr', null, el('td', null, c.icon + ' ' + c.name), el('td', { class: 'num' }, num(a)), el('td', { class: 'num muted' }, num(b)),
      el('td', { class: 'num ' + (d > 0 ? 'exp' : d < 0 ? 'inc' : 'muted') }, (d > 0 ? '+' : d < 0 ? '−' : '') + num(d))));
  });
  rows.appendChild(el('tr', { style: 'font-weight:700' }, el('td', null, 'Итого'), el('td', { class: 'num' }, num(exp)), el('td', { class: 'num' }, num(pexp)),
    el('td', { class: 'num ' + (exp > pexp ? 'exp' : exp < pexp ? 'inc' : '') }, (exp > pexp ? '+' : exp < pexp ? '−' : '') + num(exp - pexp))));
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Отчёт по расходам, ' + state.settings.currency),
    el('div', { style: 'overflow-x:auto' }, el('table', null, el('thead', null, el('tr', null, el('th', null, 'Категория'), el('th', { class: 'num' }, 'Этот месяц'), el('th', { class: 'num' }, 'Прошлый'), el('th', { class: 'num' }, 'Разница'))), rows))));

  const biggest = mtx.filter(t => t.type === 'expense').sort((a, b) => bv(b) - bv(a)).slice(0, 5);
  if (biggest.length) { const c = el('div', { class: 'card' }, el('h2', null, 'Самые крупные траты месяца')); biggest.forEach(t => c.appendChild(txRow(t))); view.appendChild(c); }
};

/* ---------- достижения ---------- */
function achStats() {
  const now = todayStr().slice(0, 7), s = { tx: state.tx.length, receipts: 0, tagged: 0 };
  const dates = {}, mon = {};
  state.tx.forEach(t => {
    dates[t.date] = 1; s.receipts += t.receipts.length; if (t.tags.length) s.tagged++;
    if (t.type === 'transfer') return;
    const m = mon[t.date.slice(0, 7)] = mon[t.date.slice(0, 7)] || { inc: 0, exp: 0, by: {} };
    if (t.type === 'income') m.inc += bv(t); else { m.exp += bv(t); m.by[t.cat] = (m.by[t.cat] || 0) + bv(t); }
  });
  let best = 0, run = 0, prev = '';
  Object.keys(dates).sort().forEach(d => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
  s.streak = best;
  const limits = state.cats.filter(c => c.type === 'expense' && c.limit);
  s.plusMonths = 0; s.plusRun = 0; s.limitMonths = 0; s.rate20 = 0;
  let pr = 0;
  Object.keys(mon).sort().forEach(k => {
    if (k >= now) return; // считаются только завершённые месяцы
    const m = mon[k];
    if (m.inc > m.exp) { s.plusMonths++; pr++; s.plusRun = Math.max(s.plusRun, pr); } else pr = 0;
    if (m.inc && (m.inc - m.exp) / m.inc >= 0.2) s.rate20++;
    if (limits.length && m.exp && limits.every(c => (m.by[c.id] || 0) <= c.limit)) s.limitMonths++;
  });
  s.goals = state.goals.length; s.goalsDone = state.goals.filter(g => g.target && goalSaved(g) >= g.target).length;
  s.debtsClosed = state.debts.filter(d => debtLeft(d) === 0).length;
  s.debtFree = state.debts.length && s.debtsClosed === state.debts.length ? 1 : 0;
  s.lock = state.settings.lock.enc ? 1 : 0;
  s.subs = state.subs.length; s.accounts = state.accounts.length; s.cards = state.cards.length;
  const bal = balances();
  s.total = Math.floor(state.accounts.reduce((a, x) => a + toBase(bal[x.id], x.id), 0) / 100);
  s.chalWon = state.challenges.filter(c => chalStatus(c).state === 'won').length;
  s.loansPaid = state.loans.filter(l => l.balance === 0 && l.pays.length).length;
  Object.assign(s, state.counters);
  return s;
}
const ACH = [
  ['first', '🌱', 'Начало положено', 'Записать первую операцию', 'tx', 1],
  ['tx10', '✍️', 'Вхожу во вкус', '10 операций', 'tx', 10],
  ['tx100', '📒', 'Бухгалтер-любитель', '100 операций', 'tx', 100],
  ['tx500', '📚', 'Главбух', '500 операций', 'tx', 500],
  ['tx1000', '🏛️', 'Министр финансов', '1000 операций', 'tx', 1000],
  ['streak3', '🔥', 'Три дня подряд', 'Записывать операции 3 дня подряд', 'streak', 3],
  ['streak7', '📆', 'Неделя дисциплины', '7 дней подряд с записями', 'streak', 7],
  ['streak30', '🏅', 'Железная привычка', '30 дней подряд с записями', 'streak', 30],
  ['plus1', '💚', 'Месяц в плюсе', 'Закончить месяц, потратив меньше, чем заработали', 'plusMonths', 1],
  ['plus3', '📈', 'Три месяца в плюсе', 'Три месяца подряд в плюсе', 'plusRun', 3],
  ['rate20', '🐖', 'Копилка', 'Отложить за месяц 20% дохода или больше', 'rate20', 1],
  ['limits', '🎯', 'В рамках', 'Месяц без превышения лимитов', 'limitMonths', 1],
  ['goal', '🗺️', 'Есть цель', 'Поставить цель накопления', 'goals', 1],
  ['goaldone', '🏆', 'Мечта сбылась', 'Накопить на цель полностью', 'goalsDone', 1],
  ['debt', '🤝', 'Долг платежом красен', 'Закрыть долг', 'debtsClosed', 1],
  ['debtfree', '🕊️', 'Никому не должен', 'Закрыть все долги', 'debtFree', 1],
  ['receipts', '🧾', 'Собиратель чеков', 'Прикрепить 10 чеков', 'receipts', 10],
  ['tags', '🏷️', 'Всё по полочкам', '20 операций с метками', 'tagged', 20],
  ['plans', '🗓️', 'Планировщик', 'Провести 5 запланированных операций', 'posted', 5],
  ['subs', '🔁', 'Ревизор подписок', 'Внести 3 подписки', 'subs', 3],
  ['accounts', '👛', 'Всё под контролем', 'Завести 3 счёта', 'accounts', 3],
  ['lock', '🔐', 'Сейф', 'Поставить пароль и зашифровать базу', 'lock', 1],
  ['backup', '💾', 'Предусмотрительный', 'Сохранить резервную копию', 'backups', 1],
  ['theme', '🎨', 'Дизайнер', 'Сменить тему оформления', 'themes', 1],
  ['chal1', '💪', 'Сила воли', 'Выиграть челлендж', 'chalWon', 1],
  ['chal5', '🥇', 'Чемпион', 'Выиграть 5 челленджей', 'chalWon', 5],
  ['loan', '🎉', 'Свободен от кредита', 'Полностью погасить кредит', 'loansPaid', 1],
  ['k100', '💰', 'Первая сотня', '100 000 на счетах', 'total', 100000],
  ['m1', '💎', 'Миллионер', '1 000 000 на счетах', 'total', 1000000]
].map(a => ({ id: a[0], icon: a[1], name: a[2], desc: a[3], key: a[4], goal: a[5] }));
/** Проверяет, не открылись ли новые достижения. */
function checkAch(silent) {
  const s = achStats(), fresh = [];
  ACH.forEach(a => { if (!state.ach[a.id] && s[a.key] >= a.goal) { state.ach[a.id] = todayStr(); fresh.push(a); } });
  if (fresh.length && !silent) toast('🏆 Достижение: ' + fresh[0].name + (fresh.length > 1 ? ' и ещё ' + (fresh.length - 1) : ''));
  return fresh.length > 0;
}
screens.ach = view => {
  view.appendChild(header(curProfile.kid ? 'Мои награды' : 'Достижения'));
  const s = achStats(), got = ACH.filter(a => state.ach[a.id]).length;
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'l' }, 'Открыто'), el('div', { class: 'big' }, got + ' из ' + ACH.length),
    el('div', { class: 'track', style: 'background:rgba(255,255,255,.3);margin-top:10px' }, el('div', { class: 'fill', style: 'background:var(--hero-text);width:' + got / ACH.length * 100 + '%' }))));
  if (!curProfile.kid || state.challenges.length) view.appendChild(challengesCard());
  const grid = el('div', { class: 'achs' });
  ACH.slice().sort((a, b) => (state.ach[b.id] ? 1 : 0) - (state.ach[a.id] ? 1 : 0)).forEach(a => {
    const done = state.ach[a.id], v = Math.max(0, Math.min(a.goal, s[a.key] || 0));
    grid.appendChild(el('div', { class: 'card ach' + (done ? ' done' : '') }, el('div', { class: 'i' }, done ? a.icon : '🔒'), el('b', null, a.name), el('small', { class: 'muted' }, a.desc),
      done ? el('small', { class: 'inc' }, '✓ ' + fmtDate(done)) : (a.goal > 1 ? [el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + v / a.goal * 100 + '%' })), el('small', { class: 'muted num' }, v + ' из ' + a.goal)] : null)));
  });
  view.appendChild(grid);
};
