/* ---------- люди: местное время, годовщина знакомства, «кто что умеет» ---------- */

/* ----- часовые пояса ----- */
/** Пояса России по порядку и популярные пояса за границей: [IANA, подпись]. */
const TZ_RU = [['Europe/Kaliningrad', 'Калининград'], ['Europe/Moscow', 'Москва'], ['Europe/Samara', 'Самара, Ижевск, Саратов'], ['Asia/Yekaterinburg', 'Екатеринбург, Уфа, Пермь'],
  ['Asia/Omsk', 'Омск'], ['Asia/Novosibirsk', 'Новосибирск, Красноярск'], ['Asia/Irkutsk', 'Иркутск, Улан-Удэ'], ['Asia/Yakutsk', 'Якутск, Чита'],
  ['Asia/Vladivostok', 'Владивосток, Хабаровск'], ['Asia/Magadan', 'Магадан, Сахалин'], ['Asia/Kamchatka', 'Камчатка, Чукотка']];
const TZ_ABROAD = [['Europe/Minsk', 'Минск'], ['Asia/Almaty', 'Казахстан'], ['Asia/Tashkent', 'Узбекистан'], ['Asia/Bishkek', 'Киргизия'], ['Asia/Dushanbe', 'Таджикистан'],
  ['Asia/Ashgabat', 'Туркмения'], ['Asia/Yerevan', 'Армения'], ['Asia/Baku', 'Азербайджан'], ['Asia/Tbilisi', 'Грузия'], ['Europe/Istanbul', 'Турция'], ['Asia/Dubai', 'ОАЭ'],
  ['Africa/Cairo', 'Египет'], ['Asia/Tehran', 'Иран'], ['Asia/Kolkata', 'Индия'], ['Asia/Colombo', 'Шри-Ланка'], ['Indian/Maldives', 'Мальдивы'], ['Asia/Bangkok', 'Таиланд'],
  ['Asia/Ho_Chi_Minh', 'Вьетнам'], ['Asia/Shanghai', 'Китай'], ['Asia/Makassar', 'Бали']];
/** Город → пояс. Сравнивается без «г.», регистра и буквы «ё». */
const TZ_CITIES = {
  'Europe/Kaliningrad': 'калининград|советск|черняховск|балтийск|светлогорск|зеленоградск',
  'Europe/Moscow': 'москва|мск|санкт-петербург|петербург|спб|питер|ленинград|казань|нижний новгород|воронеж|ростов-на-дону|ростов|краснодар|сочи|волгоград|ярославль|тула|рязань|тверь|калуга|брянск|смоленск|курск|белгород|орел|липецк|тамбов|иваново|владимир|кострома|вологда|архангельск|мурманск|петрозаводск|великий новгород|новгород|псков|сыктывкар|киров|чебоксары|йошкар-ола|саранск|пенза|ставрополь|махачкала|грозный|владикавказ|нальчик|майкоп|черкесск|элиста|новороссийск|анапа|геленджик|туапсе|симферополь|севастополь|ялта|керчь|евпатория|феодосия|подольск|химки|балашиха|королев|мытищи|люберцы|зеленоград|красногорск|одинцово|сергиев посад|коломна|серпухов|обнинск|дзержинск|череповец|северодвинск|набережные челны|нижнекамск|альметьевск|таганрог|шахты|новочеркасск|армавир|пятигорск|кисловодск|ессентуки|минеральные воды|ухта|воркута|донецк|луганск|мариуполь|мелитополь|херсон|запорожье',
  'Europe/Minsk': 'минск|гомель|брест|гродно|витебск|могилев|бобруйск|барановичи|борисов|пинск',
  'Europe/Samara': 'самара|тольятти|сызрань|ижевск|ульяновск|димитровград|саратов|энгельс|астрахань|балаково|сарапул|воткинск',
  'Asia/Yekaterinburg': 'екатеринбург|челябинск|магнитогорск|пермь|уфа|тюмень|оренбург|орск|курган|сургут|нижневартовск|ханты-мансийск|салехард|новый уренгой|ноябрьск|нефтеюганск|тобольск|златоуст|миасс|стерлитамак|нижний тагил|каменск-уральский|березники|когалым|копейск|первоуральск|надым',
  'Asia/Omsk': 'омск',
  'Asia/Novosibirsk': 'новосибирск|барнаул|томск|кемерово|новокузнецк|красноярск|норильск|абакан|кызыл|бийск|горно-алтайск|ачинск|бердск|прокопьевск|канск|рубцовск|северск',
  'Asia/Irkutsk': 'иркутск|улан-удэ|братск|ангарск|усть-илимск|усолье-сибирское',
  'Asia/Yakutsk': 'якутск|чита|благовещенск|нерюнгри|мирный|тында',
  'Asia/Vladivostok': 'владивосток|хабаровск|комсомольск-на-амуре|находка|уссурийск|биробиджан|артем',
  'Asia/Magadan': 'магадан|южно-сахалинск|сахалин|корсаков|холмск',
  'Asia/Kamchatka': 'петропавловск-камчатский|камчатка|анадырь|чукотка',
  'Asia/Almaty': 'алматы|алма-ата|астана|нур-султан|караганда|шымкент|актобе|павлодар|усть-каменогорск|семей|костанай|атырау|актау|уральск|петропавловск',
  'Asia/Tashkent': 'ташкент|самарканд|бухара|наманган|андижан|фергана',
  'Asia/Bishkek': 'бишкек|ош|каракол',
  'Asia/Dushanbe': 'душанбе|худжанд',
  'Asia/Ashgabat': 'ашхабад',
  'Asia/Yerevan': 'ереван|гюмри',
  'Asia/Baku': 'баку|гянджа',
  'Asia/Tbilisi': 'тбилиси|батуми|кутаиси',
  'Europe/Istanbul': 'стамбул|анкара|анталья|аланья|измир|кемер|бодрум|сиде|белек|мармарис|фетхие',
  'Asia/Dubai': 'дубай|абу-даби|шарджа|рас-эль-хайма',
  'Africa/Cairo': 'каир|хургада|шарм-эль-шейх|александрия|марса-алам',
  'Asia/Tehran': 'тегеран|исфахан',
  'Asia/Kolkata': 'дели|нью-дели|мумбаи|гоа|бангалор|ченнаи',
  'Asia/Colombo': 'шри-ланка|коломбо',
  'Indian/Maldives': 'мальдивы|мале',
  'Asia/Bangkok': 'бангкок|пхукет|паттайя|самуи|краби|чиангмай',
  'Asia/Ho_Chi_Minh': 'ханой|хошимин|нячанг|дананг|фукуок|фантьет|муйне',
  'Asia/Shanghai': 'пекин|шанхай|гуанчжоу|харбин|шэньчжэнь|санья|хайнань|гонконг|урумчи|чэнду|далянь',
  'Asia/Makassar': 'бали|денпасар|убуд'
};
const tzNorm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/^\s*(г\.|гор\.|город)\s*/, '').split(/[,(]/)[0].replace(/\s+/g, ' ').trim();
let tzCityMap = null;
/** Пояс по городу или ''. */
function tzByCity(city) {
  const c = tzNorm(city);
  if (!c) return '';
  if (!tzCityMap) { tzCityMap = {}; Object.keys(TZ_CITIES).forEach(z => TZ_CITIES[z].split('|').forEach(n => { tzCityMap[n] = z; })); }
  return tzCityMap[c] || tzCityMap[c.replace(/-/g, ' ')] || '';
}
const tzLabel = z => { const r = TZ_RU.concat(TZ_ABROAD).find(x => x[0] === z); if (r) return r[1]; const m = /^Etc\/GMT([+-])(\d+)$/.exec(z || ''); return m ? 'UTC' + (m[1] === '-' ? '+' : '−') + m[2] : z === 'Etc/UTC' ? 'UTC' : z; };
/** Смещение пояса от UTC в минутах на момент d (null — пояс неизвестен). */
function tzOffset(tz, d) {
  try {
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(d.getTime() / 60000) * 60000) / 60000);
  } catch (e) { return null; }
}
const fmtOff = min => { const s = min < 0 ? '−' : '+', a = Math.abs(min); return 'UTC' + s + Math.floor(a / 60) + (a % 60 ? ':' + pad(a % 60) : ''); };
const personTz = p => p.tz || tzByCity(p.city);
/** Сколько сейчас у человека: { h, m, text, diff (минуты к нашему времени), night, late } или null, если пояс тот же или неизвестен. */
function personTime(p, now) {
  const tz = personTz(p);
  if (!tz) return null;
  now = now || new Date();
  const off = tzOffset(tz, now);
  if (off === null) return null;
  const diff = off + now.getTimezoneOffset();
  if (!diff) return null;
  const t = new Date(now.getTime() + diff * 60000), h = t.getHours(), m = t.getMinutes();
  return { h, m, text: pad(h) + ':' + pad(m), diff, night: h >= 23 || h < 7, late: h >= 22 && h < 23, tz };
}
const diffWord = diff => { const a = Math.abs(diff), hrs = Math.floor(a / 60), mins = a % 60; return (diff > 0 ? '+' : '−') + (hrs ? hrs + ' ч' : '') + (mins ? (hrs ? ' ' : '') + mins + ' мин' : ''); };
/** Строка «🕑 Там сейчас 02:14 — ночь» для карточки. */
function personTimeLine(p) {
  const t = personTime(p);
  if (!t) return null;
  return el('div', { class: 'ptime' + (t.night ? ' night' : '') }, (t.night ? '🌙' : '🕑') + ' Там сейчас ' + t.text + (t.night ? ' — ночь, лучше не звонить' : t.late ? ' — уже поздно' : ''),
    el('small', null, ' · ' + diffWord(t.diff) + ' к вашему времени'));
}
/** Звонок ночью — сначала спросить. */
function callGuard(p, c, go_) {
  const t = c.k === 'phone' ? personTime(p) : null;
  if (t && t.night && !confirm((p.nick || p.name) + ': там сейчас ' + t.text + ' — ночь. Всё равно позвонить?')) return;
  go_();
}
/** Выбор пояса в форме: «по городу» или явно. */
function tzSelect(cur, cityInput) {
  const opts = [['', 'По городу']].concat(TZ_RU.map(z => [z[0], z[1]]), TZ_ABROAD.map(z => [z[0], z[1]]));
  for (let h = -12; h <= 14; h++) opts.push([h ? 'Etc/GMT' + (h > 0 ? '-' : '+') + Math.abs(h) : 'Etc/UTC', 'UTC' + (h > 0 ? '+' + h : h < 0 ? '−' + -h : '')]);
  const now = new Date();
  const withOff = opts.map(o => [o[0], o[0] ? o[1] + (/^UTC/.test(o[1]) ? '' : ' · ' + fmtOff(tzOffset(o[0], now) || 0)) : o[1]]);
  const hint = el('small', { class: 'muted tzhint' });
  let val = cur || '';
  const sel = selectOf(withOff, val, v => { val = v; upd(); });
  const upd = () => {
    const z = val || tzByCity(cityInput.value), off = z ? tzOffset(z, now) : null;
    hint.textContent = !val && !cityInput.value.trim() ? 'Укажите город — пояс определится сам' : z && off !== null ? (val ? '' : 'Определён по городу: ') + tzLabel(z) + ', ' + fmtOff(off) + (off + now.getTimezoneOffset() ? ' (' + diffWord(off + now.getTimezoneOffset()) + ' к вашему)' : ' — как у вас')
      : 'Город не узнали — выберите пояс из списка';
  };
  cityInput.addEventListener('input', upd);
  upd();
  return { box: el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Часовой пояс'), sel, hint), get: () => val };
}

/* ----- дата знакомства ----- */
/** «2016», «05.2016», «12.05.2016», «2016-05-12» → 'ГГГГ' | 'ГГГГ-ММ' | 'ГГГГ-ММ-ДД'; пусто → ''; ошибка → null. */
function parseSince(s) {
  s = String(s || '').trim();
  if (!s) return '';
  let m, y, mo = 0, d = 0;
  if ((m = /^(\d{4})$/.exec(s))) y = +m[1];
  else if ((m = /^(\d{1,2})[.\/-](\d{4})$/.exec(s))) { mo = +m[1]; y = +m[2]; }
  else if ((m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = m[3] ? +m[3] : 0; }
  else return null;
  if (y < 1900 || (mo && (mo < 1 || mo > 12)) || (d && d > new Date(y, mo, 0).getDate())) return null;
  const v = y + (mo ? '-' + pad(mo) + (d ? '-' + pad(d) : '') : '');
  return v > todayStr() ? null : v;
}
const sinceInput = v => !v ? '' : v.length === 4 ? v : v.length === 7 ? v.slice(5) + '.' + v.slice(0, 4) : v.slice(8) + '.' + v.slice(5, 7) + '.' + v.slice(0, 4);
const fmtSince = v => !v ? '' : v.length === 4 ? v + ' года' : (v.length === 10 ? +v.slice(8) + ' ' : '') + MONTHS_GEN[+v.slice(5, 7) - 1] + ' ' + v.slice(0, 4);
/** Полных лет знакомства (по году — приблизительно). */
function sinceYears(v, today) {
  if (!v) return null;
  const t = today || todayStr(), n = +t.slice(0, 4) - +v.slice(0, 4);
  if (v.length === 4) return n;
  return n - (t.slice(5, v.length) < v.slice(5) ? 1 : 0);
}
const sinceText = v => { const n = sinceYears(v); return n === null ? '' : (n < 1 ? 'меньше года' : years(n)) + ' — с ' + fmtSince(v); };

/* ----- умения: «кто поможет с машиной» ----- */
/** Слова одной темы: по любому из них находятся все остальные. Сравнивается начало слова. */
const SKILL_TOPICS = [
  'машин авто автомоб механик шиномонтаж автоэлектрик кузов двигател мотор ходов автосервис тачк права вожден инструктор',
  'компьютер ноутбук ноут программ айти it сисадмин админ windows виндовс телефон смартфон сайт интернет роутер 1с компьютерщ',
  'ремонт почин электрик проводк розетк сантехник труб кран унитаз плитк плиточ отделк строит стройк мебел сборк окн двер маляр штукатур мастер',
  'юрист юрид прав адвокат нотариус суд договор наследств развод',
  'врач медиц лечен стомат зуб терапевт педиатр хирург массаж медсест медбрат больниц здоров',
  'бухгалт налог декларац вычет финанс ипотек кредит банк страхов инвест',
  'англ английск язык перевод переводчик репетит учеб математ физик химия школ экзамен егэ огэ',
  'фото фотограф видео съемк монтаж дизайн рисова иллюстрац логотип',
  'кулинар готов торт выпеч повар кондитер',
  'сад огород дач растен цвет деревь газон',
  'перевоз груз переезд грузчик газел доставк',
  'животн собак кошк кот ветеринар грумин дрессир',
  'красот парикмах стрижк маникюр макияж косметолог бров ресниц',
  'спорт трен фитнес бег плаван зал йог',
  'музык гитар пианино вокал барабан',
  'дет нян воспита',
  'шить швея портн одежд вязан',
  'праздник ведущ тамад свадьб музыкант dj',
  'риелтор недвижим квартир аренд'
];
const STOP_WORDS = 'кто кого может поможет помочь помогает умеет умеющий нужен нужна нужно надо разбирается разбирающийся знает с со по в во на для и или мне нам а у к о об про спросить посоветует посоветовать'.split(' ');
const skNorm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
const skStem = w => w.length > 5 ? w.slice(0, Math.max(4, w.length - 2)) : w;
/** Какие корни искать по запросу: сами слова и слова их тем. */
function skillStems(q) {
  const words = skNorm(q).split(/[^a-zа-я0-9]+/).filter(w => w && STOP_WORDS.indexOf(w) < 0);
  return words.map(w => {
    const st = skStem(w), set = [st];
    SKILL_TOPICS.forEach(t => { const toks = t.split(' '); if (toks.some(k => k.indexOf(st) === 0 || (k.length >= 3 && st.indexOf(k) === 0))) toks.forEach(k => { if (set.indexOf(k) < 0) set.push(k); }); });
    return set;
  });
}
/** Насколько человек подходит под запрос по умениям: [очки, совпавшие умения]. */
function skillHits(p, groups) {
  const hit = [];
  let score = 0;
  groups.forEach(g => {
    const found = p.skills.filter(s => { const n = skNorm(s); return g.some(k => n.split(/[^a-zа-я0-9]+/).some(w => w.indexOf(k) === 0) || n.indexOf(k) >= 0 && k.length >= 4); });
    if (found.length) { score += found.length; found.forEach(s => { if (hit.indexOf(s) < 0) hit.push(s); }); }
  });
  return [score, hit];
}
let skillQ = '';
screens.skills = view => {
  view.appendChild(header('🛠 Кто что умеет'));
  const withSkills = state.people.filter(p => p.skills.length);
  if (!withSkills.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '🛠'),
      el('p', null, 'Запишите в карточках людей, что они умеют: электрик, юрист, чинит машины, знает английский. Когда понадобится помощь — найдёте нужного человека за секунду.'),
      state.people.length ? el('button', { class: 'primary', onclick: () => go('people', true) }, 'К людям') : el('button', { class: 'primary', onclick: () => openPersonForm() }, '＋ Добавить человека')));
    return;
  }
  const q = el('input', { type: 'search', class: 'skillq', placeholder: '🔍 Кто поможет с… машиной, ремонтом, налогами', value: skillQ, 'aria-label': 'Кто поможет',
    oninput: () => { skillQ = q.value; draw(); } });
  view.appendChild(q);
  const box = el('div');
  view.appendChild(box);
  const pRow = (p, hit) => el('button', { class: 'item', onclick: () => { curPerson = p.id; go('person'); } }, avatar(p, 40),
    el('span', { class: 't' }, el('b', null, p.name), el('small', null, (hit || p.skills).join(', '))), el('span', { class: 'muted' }, '›'));
  function draw() {
    box.textContent = '';
    if (skillQ.trim()) {
      const groups = skillStems(skillQ);
      const found = groups.length ? withSkills.map(p => ({ p, h: skillHits(p, groups) })).filter(x => x.h[0] > 0).sort((a, b) => b.h[0] - a.h[0] || a.p.name.localeCompare(b.p.name, 'ru')) : [];
      if (!found.length) { box.appendChild(el('div', { class: 'card empty' }, 'Никто не подходит. Попробуйте другое слово: «авто», «юрист», «компьютер».')); return; }
      const c = el('div', { class: 'card' }, el('h2', null, 'Могут помочь: ' + found.length));
      found.forEach(x => c.appendChild(pRow(x.p, x.h[1])));
      box.appendChild(c);
      return;
    }
    const idx = {};
    withSkills.forEach(p => p.skills.forEach(s => { const k = skNorm(s); (idx[k] = idx[k] || { s, list: [] }).list.push(p); }));
    const keys = Object.keys(idx).sort((a, b) => idx[b].list.length - idx[a].list.length || a.localeCompare(b, 'ru'));
    const c = el('div', { class: 'card' }, el('h2', null, 'Умения: ' + keys.length));
    keys.forEach(k => c.appendChild(el('div', { class: 'skrow' }, el('button', { class: 'chip skillchip', onclick: () => { skillQ = idx[k].s; q.value = skillQ; draw(); } }, '🛠 ' + idx[k].s),
      el('span', { class: 'sknames' }, idx[k].list.map((p, i) => [i ? ', ' : '', el('button', { class: 'linkbtn', onclick: () => { curPerson = p.id; go('person'); } }, p.name)])))));
    box.appendChild(c);
  }
  draw();
  if (skillQ) setTimeout(() => { if (document.activeElement !== q) q.focus(); }, 30);
};
