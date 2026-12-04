/* ---------- константы ---------- */
const APP_NAME = 'Warden';
const AUTHOR_EMAIL = '';  // автор добавит почту позже — тогда кнопка «Отправить» заработает
const APP_TAGLINE = 'Сейф для денег, паролей и людей';
const APP_VERSION = '2.2';
const APP_DATE = '4 декабря 2026';
/** История версий (новые сверху), без дат. items — коротко «что нового». */
const CHANGELOG = [
  { v: '2.2', items: ['Программа больше не отправляет данные в интернет: облако и проверка паролей по базе утечек убраны. Всё хранится только на устройстве', 'Копия базы на флешку: ☰ → «Копия базы». Один файл со всем сразу — операции, пароли, карты, люди, фото и файлы любого размера, зашифрован мастер-паролем', 'Копия пишется прямо туда, куда выберете: на компьютере — в окне «Сохранить как», на телефоне — на флешку через переходник или в «Загрузки»', 'Перенос на другое устройство — «Загрузить из копии» и мастер-пароль', 'Напоминание на главной, если копию давно не сохраняли', 'Настройки облаков, оставшиеся на устройстве, стираются сами', 'В сеть программа ходит только за значками сайтов в паролях (выключается в настройках) — любые другие запросы она блокирует сама, и на телефоне, и в версии для Windows'] },
  { v: '2.1.4', items: ['Если облако не пустило — в подсказке видно каждую попытку: с каким логином, какой запрос и что ответил сервер', 'Подсказка для Яндекс Диска: как проверить пароль приложения без Warden'] },
  { v: '2.1.3', items: ['Исправлено: Яндекс Диск отвечал «ошибкой 400», пока в нём не было папки сейфа — теперь приложение понимает, что облако пустое, и создаёт папку само', 'Если на логин без @yandex.ru Яндекс отвечает 400 — приложение пробует логин с @yandex.ru'] },
  { v: '2.1.2', items: ['Исправлено: Яндекс Диск мог отвечать «ошибкой 400» при записи базы — теперь запросы к нему идут так, как ждёт Яндекс', 'Если облако всё же отказало — в ошибке видно, на каком шаге и что ответил сервер'] },
  { v: '2.1.1', items: ['Яндекс Диск подключается надёжнее: логин можно писать и с @yandex.ru, и без, лишние пробелы в пароле приложения убираются сами', 'У пароля облака — кнопка 👁: видно, что вставилось', 'Если облако не пустило — подробная подсказка прямо в форме: какой нужен пароль и что проверить'] },
  { v: '2.1', items: ['Экстренная медкарта для себя и близких: группа крови, аллергии, болезни, лекарства, кому звонить. По желанию — кнопка «🚑 Экстренная медкарта» на экране входа без пароля, крупно для врача', 'Курс лечения: «по таблетке 2 раза в день, 10 дней» — напоминание о каждом приёме и галочка «выпил»; таблетки в аптечке убывают сами', 'Свои отсчёты на главной: «До отпуска 23 дня», «До свадьбы 120 дней», можно каждый год', 'Местное время знакомых: «У Пети сейчас 2 ночи — лучше не звонить», а ночью звонок переспросит', 'Годовщина знакомства: «вы знакомы 10 лет» — в карточке, в датах и календаре', '«Кто что умеет»: запишите умения людей и найдите, кто поможет с машиной, ремонтом или налогами', 'Две копии сразу: запасное облако — та же зашифрованная база, например, в Яндекс Диске и GitHub одновременно', 'Анимированные праздничные темы на весь год: Масленица с падающими блинами, 8 Марта с лепестками и мимозой, День космонавтики со звёздами и ракетой, День Победы с салютом, Золотая осень с листьями', 'Живой значок: в декабре — со снегом, в ваш день рождения — в праздничном колпаке'] },
  { v: '2.0.3', items: ['Поля в паролях — из готового списка: телефон, почта, имя, фамилия, отчество, дата создания, IP регистрации и другие', 'Свои названия полей запоминаются в «Моих полях» и потом выбираются в один тап', 'Поле в карточке: слева название, справа значение целиком; тап по значению копирует, у ссылки — кнопка «Открыть в браузере»', 'К операции можно прикрепить PDF-чек из банка через «Фото или PDF» — сумма, дата и получатель заполнятся сами', 'Понимает квитанции банков и кассовые чеки в PDF, в том числе защищённые от изменения; PDF открывается прямо в приложении', 'История версий — без дат, только номера версий'] },
  { v: '2.0.2', items: ['Новогодние темы: «Новогодняя ночь» с падающим снегом и мерцающей гирляндой и светлая «Зимняя сказка» со снегом', 'На главной — отсчёт до Нового года, а на карточке баланса лежит снег', 'Снег и гирлянду можно выключить в настройках темы; при «Уменьшить движение» в системе снег не идёт', 'Исправлено: при крупном шрифте в телефоне карточки «Быстрых действий» и плитки меню больше не вылезают за край'] },
  { v: '2.0.1', items: ['Новое «Меню» справа внизу в каждом разделе: все функции плитками, быстрые действия и поиск — «чек», «аптечка», «облако»', 'Чек или квитанцию можно сканировать прямо с главной: кнопка «Чек по QR» рядом с «Расход», «Доход», «Перевод»', 'В форме операции кнопка сканера стала крупной и заметной', 'Боковое меню: поиск функций, кнопка «🧾 Чек», группы «Разделы», «Полезное», «Приложение»', 'В «Файлах» — переключатель: все, фото и видео, музыка, документы'] },
  { v: '2.0', items: ['Чек и квитанция ЖКХ по QR-коду: наведите камеру — сумма, дата, магазин или получатель заполнятся сами', 'Финансовая погода на главной: солнце или гроза впереди и сколько можно тратить в день; подушка безопасности в днях', 'Цена покупки в часах вашей работы, «Машина времени» и личная инфляция — насколько подорожали именно ваши покупки', 'Аптечка: сроки годности с напоминанием за месяц, остаток, поиск по симптому, список покупок', '«Взломай сам себя»: приложение на глазах подбирает ваш пароль, как злоумышленник, и показывает, сколько он продержится', 'Фото незваного гостя: после нескольких неверных паролей фронтальная камера тихо снимает того, кто пытается войти (включается в настройках безопасности)', 'Итоги года «Ваш год в Warden» — карточки и картинка, которой можно поделиться (без сумм и имён)', 'Сканер QR-кодов 2FA: камерой, с картинки, из буфера или с экрана компьютера; перенос из Google Authenticator'] },
  { v: '1.9.1', items: ['Запись пароля открывается отдельным экраном: крупный значок сайта, логин, пароль и код 2FA с таймером и следующим кодом', 'Ярлыки для записей и фильтр по ярлыку в списке', 'Галочка «Использовать для автозаполнения» у каждой записи', 'Список паролей: крупные значки, звёздочка избранного, таймер 2FA — нажатие копирует код; долгое нажатие — быстрые действия'] },
  { v: '1.9', items: ['Новый раздел «Файлы»: фото, видео, музыка и документы до 500 МБ — шифруются мастер-паролем и синхронизируются через облако', 'Встроенный плеер: музыка играет прямо в приложении, по очереди', 'Боковое меню разделов — Бюджет, Пароли, Люди, Файлы: свайп вправо от края экрана или кнопка ☰. Внизу — экраны текущего раздела', 'Полноценная версия для компьютера: меню всегда слева, экраны на всю ширину в несколько колонок, окно открывается широким', 'Значки сайтов в паролях вместо букв (можно выключить в настройках)', 'Достижений теперь 100 — за пароли, людей, календарь и файлы. А ещё где-то спрятаны секреты 🤫', '«О приложении»: благодарности тем, кто помогал на старте, и ссылка на автора ВКонтакте'] },
  { v: '1.8.1', items: ['Версия для компьютера (Windows): установщик и переносная версия', 'На компьютере работает облако — Яндекс Диск и WebDAV', 'На компьютере буфер обмена очищается после копирования пароля, даже если окно свёрнуто', 'Меню «Вырезать / Копировать / Вставить» по правой кнопке мыши'] },
  { v: '1.8', items: ['Аналитика: переключение вида графика', 'Структура по категориям: кольцо, круг, полосы, столбцы, плитки (treemap), радар', 'Доходы и расходы: столбцы, линии, области, разница', 'Выбранный вид запоминается', 'Значок на рабочем столе больше не обрезается; сумма в центре кольца и подписи осей на графиках всегда помещаются'] },
  { v: '1.7.3', items: ['Новое имя и значок — Warden', 'Подготовлена поддержка языков интерфейса (добавляются полностью переведёнными)', 'Кнопка «Предложить идею или сообщить об ошибке» автору', 'Политика конфиденциальности и Условия использования, согласие при первом запуске'] },
  { v: '1.7.2', items: ['Списки, выбор даты и времени — свои, под тему (системные белые окна больше не слепят в тёмных темах)', 'Проверено: в базе сохраняется всё — карты, настройки и флаг входа по отпечатку, не только бюджет и пароли', 'Восстановление копии сохраняет и банковские карты'] },
  { v: '1.7.1', items: ['Важно: восстановление зашифрованной копии больше не теряет пароли — база сама шифруется паролем из копии', 'Системные окна (списки, выбор даты и времени) теперь под тёмную тему — не слепят', 'Отдельные праздники в календаре можно убирать и возвращать'] },
  { v: '1.7', items: ['Календарь: дни рождения, праздники и памятные даты', 'Памятные даты с гибким повтором и напоминаниями (на телефоне — push)', 'Кнопка «назад» крупнее', 'Показ бонусной карты теперь тёмный — не слепит ночью', 'Выгрузка операций в JSON и аккуратный CSV для Excel', 'Доработаны светлая и тёмная темы', 'Меню обновлений и история версий'] },
  { v: '1.6', items: ['Набор тёмных неоновых тем «Киберспорт» со свечением'] },
  { v: '1.5', items: ['Скрытый сейф: второй пароль-обманка открывает отдельный подставной сейф'] },
  { v: '1.4', items: ['Вложения до 1 ГБ, хранятся кусками', 'Копирование по тапу: логин, пароль, 2FA, поле', 'Тап по сайту открывает его в браузере'] },
  { v: '1.3', items: ['Папки и подпапки в паролях', 'Удаление счёта из меню на главной', 'Кнопка «Новая запись» в паролях'] },
  { v: '1.2', items: ['Новая программа «Люди» — личная база знакомых'] },
  { v: '1.1', items: ['Автозаполнение паролей (Android)', 'Вложения, документы по шаблонам, Wi-Fi с QR', 'Передача записи другому человеку', 'Журнал входов'] },
  { v: '1.0', items: ['Бюджет, менеджер паролей и синхронизация через своё облако'] }
];
const PROFILES_KEY = 'my-budget-profiles';
/** Профили — отдельные базы в одном приложении (личный, семейный, детский…). */
function loadProfiles() {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILES_KEY) || 'null');
    const list = (p && Array.isArray(p.list) ? p.list : []).filter(x => x && /^[a-z0-9]{0,12}$/.test(x.id))
      .map(x => ({ id: x.id, name: String(x.name || 'Профиль').slice(0, 30), icon: String(x.icon || '👤').slice(0, 8), kid: !!x.kid }));
    if (list.some(x => x.id === '')) return { cur: list.some(x => x.id === p.cur) ? p.cur : '', list };
  } catch (e) { /* ниже */ }
  return { cur: '', list: [{ id: '', name: 'Личный', icon: '👤', kid: false }] };
}
const profs = loadProfiles(), PID = profs.cur, SFX = PID ? ':' + PID : '';
const curProfile = profs.list.find(x => x.id === PID);
const saveProfiles = () => { try { localStorage.setItem(PROFILES_KEY, JSON.stringify(profs)); } catch (e) { /* не страшно */ } };
const keysOf = id => { const x = id ? ':' + id : ''; return { key: 'my-budget-v2' + x, enc: 'my-budget-enc' + x, draft: 'my-budget-draft' + x, db: 'my-budget-files' + x, sync: 'my-budget-sync' + x, kv: 'my-budget-kv' + x }; };
const KEY = keysOf(PID).key, OLD_KEY = 'my-budget-v1', DRAFT_KEY = keysOf(PID).draft, ENC_KEY = keysOf(PID).enc, DB_NAME = keysOf(PID).db, SYNC_KEY = keysOf(PID).sync, KV_NAME = keysOf(PID).kv;
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const NBSP = ' ';

const THEMES = {
  light:    { name: 'Светлая',  light: 1, bg: '#f1f3f8', card: '#ffffff', text: '#171c27', muted: '#687083', line: '#e5e8f0', accent: '#3b6cf6', accentText: '#ffffff', accentSoft: '#e6edff', inc: '#12894f', exp: '#cf3a3a', warn: '#b97400', incSoft: '#e3f5ec', expSoft: '#fbe9e9', track: '#eceef5' },
  dark:     { name: 'Тёмная',   light: 0, bg: '#0f1219', card: '#1a1f2b', text: '#e9ecf4', muted: '#9aa3b7', line: '#2a3140', accent: '#6b90ff', accentText: '#0b1020', accentSoft: '#21305a', inc: '#4fd08e', exp: '#ff7b7b', warn: '#f0b24a', incSoft: '#163626', expSoft: '#3a1f22', track: '#262d3c' },
  amoled:   { name: 'Чёрная',   light: 0, bg: '#000000', card: '#0e0e10', text: '#f2f2f4', muted: '#9a9aa3', line: '#232327', accent: '#8ab4ff', accentText: '#001233', accentSoft: '#14213d', inc: '#5ad897', exp: '#ff8080', warn: '#f0b24a', incSoft: '#10291d', expSoft: '#331618', track: '#1c1c20' },
  ocean:    { name: 'Океан',    light: 0, bg: '#0b1d2a', card: '#12293a', text: '#e3f1f8', muted: '#8fb0c2', line: '#1f3d52', accent: '#35c2d6', accentText: '#04222a', accentSoft: '#12404d', inc: '#5fdc9c', exp: '#ff8f8f', warn: '#f5c063', incSoft: '#143a2c', expSoft: '#42242a', track: '#1a3547' },
  forest:   { name: 'Лес',      light: 1, bg: '#eef4ee', card: '#ffffff', text: '#1c2a1f', muted: '#62746a', line: '#d9e5db', accent: '#2f8f55', accentText: '#ffffff', accentSoft: '#dff2e6', inc: '#1b7f4b', exp: '#c9433a', warn: '#a86e00', incSoft: '#dff2e6', expSoft: '#fae6e4', track: '#e3ece4' },
  sunset:   { name: 'Закат',    light: 1, bg: '#fbf3ec', card: '#ffffff', text: '#33221b', muted: '#86695c', line: '#f0dfd2', accent: '#e2622b', accentText: '#ffffff', accentSoft: '#fde6d9', inc: '#1f8a55', exp: '#c7344a', warn: '#a86e00', incSoft: '#e1f4e9', expSoft: '#fbe4e8', track: '#f3e6dc' },
  lavender: { name: 'Сирень',   light: 1, bg: '#f4f1fb', card: '#ffffff', text: '#251f38', muted: '#6f6889', line: '#e4def3', accent: '#7a55e0', accentText: '#ffffff', accentSoft: '#ebe4fd', inc: '#16895a', exp: '#cc3a5c', warn: '#a86e00', incSoft: '#e1f4ea', expSoft: '#fbe5eb', track: '#ebe6f6' },
  rose:     { name: 'Роза',     light: 1, bg: '#fcf1f4', card: '#ffffff', text: '#35202a', muted: '#8a6876', line: '#f3dde4', accent: '#d6457c', accentText: '#ffffff', accentSoft: '#fde3ec', inc: '#17875a', exp: '#c2362f', warn: '#a86e00', incSoft: '#e1f4ea', expSoft: '#fbe6e4', track: '#f5e4ea' },
  graphite: { name: 'Графит',   light: 0, bg: '#1e1f22', card: '#2a2b2f', text: '#eceef1', muted: '#a2a6ae', line: '#3a3c42', accent: '#f0a742', accentText: '#2a1a00', accentSoft: '#45371f', inc: '#62d49a', exp: '#ff8a80', warn: '#f0b24a', incSoft: '#1f3a2d', expSoft: '#452826', track: '#35373c' }
};

/** Собирает тему из основных цветов; мягкие оттенки считаются сами. */
function mixHex(a, b, k) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v * (1 - k) + y[i] * k).toString(16).padStart(2, '0')).join('');
}
function mkTheme(o) {
  const L = o.light, inc = L ? '#12894f' : '#4fd08e', exp = L ? '#cf3a3a' : '#ff7b7b';
  return Object.assign({ inc, exp, warn: L ? '#b97400' : '#f0b24a', accentSoft: mixHex(o.accent, o.card, 0.82), incSoft: mixHex(inc, o.card, 0.85),
    expSoft: mixHex(exp, o.card, 0.85), track: mixHex(o.text, o.card, 0.9) }, o);
}
Object.assign(THEMES, {
  sakura:   mkTheme({ name: 'Сакура', group: 'Аниме', light: 1, bg: '#fff5f8', card: '#ffffff', text: '#3a2230', muted: '#8c6477', line: '#f6dbe5', accent: '#cf3d75', accentText: '#ffffff', hero: 'linear-gradient(135deg,#e0558a,#a13c8f)', heroText: '#ffffff', deco: '🌸', bgImage: 'linear-gradient(180deg,#ffe3ee,#fff5f8 40%)' }),
  neotokyo: mkTheme({ name: 'Неон-город', group: 'Аниме', light: 0, bg: '#140f24', card: '#1e1735', text: '#efeaff', muted: '#a79cc9', line: '#33294f', accent: '#ff7ab8', accentText: '#2a0518', hero: 'linear-gradient(135deg,#c2337a,#5b3fd6)', heroText: '#ffffff', deco: '⛩️', bgImage: 'linear-gradient(180deg,#2a1447,#140f24 45%)' }),
  moon:     mkTheme({ name: 'Лунная ночь', group: 'Аниме', light: 0, bg: '#0e1430', card: '#172046', text: '#eef1ff', muted: '#9aa6d6', line: '#2a3568', accent: '#ffd76a', accentText: '#2a1e00', hero: 'linear-gradient(135deg,#34408f,#7a4fb5)', heroText: '#ffffff', deco: '🌙', bgImage: 'linear-gradient(180deg,#1c2460,#0e1430 45%)' }),
  business: mkTheme({ name: 'Деловая', group: 'Бизнес', light: 1, bg: '#f2f3f5', card: '#ffffff', text: '#14213d', muted: '#5c677d', line: '#dfe3ea', accent: '#1d3461', accentText: '#ffffff', hero: 'linear-gradient(135deg,#14213d,#2c4170)', heroText: '#ffffff', deco: '💼' }),
  gold:     mkTheme({ name: 'Чёрное золото', group: 'Бизнес', light: 0, bg: '#0f1115', card: '#181b21', text: '#ecebe6', muted: '#a09d94', line: '#2b2f38', accent: '#d9b545', accentText: '#1c1500', hero: 'linear-gradient(135deg,#e6c460,#b8922a)', heroText: '#1c1500', deco: '📈' }),
  gamer:    mkTheme({ name: 'Геймер', group: 'Геймерские', light: 0, bg: '#0a0a0f', card: '#14141c', text: '#eafff2', muted: '#8fa39a', line: '#262633', accent: '#39ff88', accentText: '#00210f', hero: 'linear-gradient(135deg,#39ff88,#00c2ff)', heroText: '#00210f', deco: '🎮', bgImage: 'linear-gradient(180deg,#101a2a,#0a0a0f 40%)' }),
  cyber:    mkTheme({ name: 'Киберпанк', group: 'Геймерские', light: 0, bg: '#0d0221', card: '#190b36', text: '#f6f0ff', muted: '#a694c9', line: '#32205c', accent: '#fcee0a', accentText: '#1a1700', hero: 'linear-gradient(135deg,#fcee0a,#ff5c8a)', heroText: '#1a1700', deco: '🕹️', bgImage: 'linear-gradient(180deg,#2a0845,#0d0221 45%)' }),
  street:   mkTheme({ name: 'Улица', group: 'Для пацанов', light: 0, bg: '#121212', card: '#1c1c1c', text: '#f0f0f0', muted: '#a0a0a0', line: '#2e2e2e', accent: '#ff8124', accentText: '#1f0c00', hero: 'linear-gradient(135deg,#3a3a3a,#0c0c0c)', heroText: '#ffffff', deco: '🥊' }),
  football: mkTheme({ name: 'Футбол', group: 'Для пацанов', light: 1, bg: '#eef6ee', card: '#ffffff', text: '#16281b', muted: '#5b7262', line: '#d6e8d9', accent: '#1b7f3a', accentText: '#ffffff', hero: 'linear-gradient(135deg,#1b7f3a,#0d4f24)', heroText: '#ffffff', deco: '⚽' }),
  racing:   mkTheme({ name: 'Гонки', group: 'Машины', light: 0, bg: '#101114', card: '#1a1c20', text: '#f2f2f2', muted: '#9da1a8', line: '#2c2f36', accent: '#ff5247', accentText: '#2a0300', hero: 'linear-gradient(135deg,#c20a00,#3a0000)', heroText: '#ffffff', deco: '🏎️' }),
  garage:   mkTheme({ name: 'Гараж', group: 'Машины', light: 1, bg: '#eef1f4', card: '#ffffff', text: '#1d232b', muted: '#5f6b78', line: '#d9dfe6', accent: '#b84a00', accentText: '#ffffff', hero: 'linear-gradient(135deg,#2b3440,#55616f)', heroText: '#ffffff', deco: '🚗' }),
  princess: mkTheme({ name: 'Принцесса', group: 'Для девочек', light: 1, bg: '#fff0f7', card: '#ffffff', text: '#4a1942', muted: '#8f5c86', line: '#f7d6ea', accent: '#c2338f', accentText: '#ffffff', hero: 'linear-gradient(135deg,#d9439a,#8b3fd1)', heroText: '#ffffff', deco: '👑', bgImage: 'linear-gradient(180deg,#ffdff0,#fff0f7 40%)' }),
  unicorn:  mkTheme({ name: 'Единорог', group: 'Для девочек', light: 1, bg: '#f5f0ff', card: '#ffffff', text: '#2e2a4f', muted: '#736d99', line: '#e6ddfb', accent: '#7653e6', accentText: '#ffffff', hero: 'linear-gradient(135deg,#5f72e8,#a852d1,#d94f95)', heroText: '#ffffff', deco: '🦄', bgImage: 'linear-gradient(180deg,#e8e0ff,#f5f0ff 40%)' }),
  kids:     mkTheme({ name: 'Детская', group: 'Для детей', light: 1, bg: '#fff9e0', card: '#ffffff', text: '#2b2a33', muted: '#6f6c7a', line: '#f3e7b3', accent: '#0b78c2', accentText: '#ffffff', hero: 'linear-gradient(135deg,#0f7fd0,#0a4f96)', heroText: '#ffffff', deco: '🎈', bgImage: 'linear-gradient(180deg,#ffefa8,#fff9e0 40%)' }),
  space:    mkTheme({ name: 'Космос', group: 'Для детей', light: 0, bg: '#0b1026', card: '#141a3a', text: '#eef1ff', muted: '#9aa3d1', line: '#26305e', accent: '#ffd24a', accentText: '#2a1e00', hero: 'linear-gradient(135deg,#4a35a8,#16226b)', heroText: '#ffffff', deco: '🚀', bgImage: 'linear-gradient(180deg,#1a1f55,#0b1026 45%)' }),
  dino:     mkTheme({ name: 'Динозаврик', group: 'Для детей', light: 1, bg: '#effaf0', card: '#ffffff', text: '#1f3324', muted: '#5e7a65', line: '#d5edd8', accent: '#2a8540', accentText: '#ffffff', hero: 'linear-gradient(135deg,#3aa655,#1f7a8c)', heroText: '#ffffff', deco: '🦖' })
});
Object.assign(THEMES, {
  arena:    mkTheme({ name: 'Арена', group: 'Киберспорт', light: 0, glow: 1, bg: '#06070a', card: '#10131a', text: '#eef3f0', muted: '#8a94a6', line: '#1d2230', accent: '#a6ff3d', accentText: '#0a1400', hero: 'linear-gradient(135deg,#a6ff3d,#18c98b)', heroText: '#06140a', deco: '🎮', bgImage: 'radial-gradient(130% 70% at 50% -20%,rgba(166,255,61,.14),transparent 60%)' }),
  arenamag: mkTheme({ name: 'Турнир', group: 'Киберспорт', light: 0, glow: 1, bg: '#0a0713', card: '#15101f', text: '#f1ecfb', muted: '#9b90b4', line: '#271d38', accent: '#b57bff', accentText: '#1a0033', hero: 'linear-gradient(135deg,#b57bff,#ff4fa3)', heroText: '#1a0012', deco: '🏆', bgImage: 'radial-gradient(130% 70% at 50% -20%,rgba(181,123,255,.16),transparent 60%)' }),
  neoncyan: mkTheme({ name: 'Неон', group: 'Киберспорт', light: 0, glow: 1, bg: '#04090d', card: '#0c141b', text: '#e6f6fb', muted: '#8097a6', line: '#15232e', accent: '#22d3ee', accentText: '#002430', hero: 'linear-gradient(135deg,#22d3ee,#3b82f6)', heroText: '#001a26', deco: '⚡', bgImage: 'radial-gradient(130% 70% at 50% -20%,rgba(34,211,238,.14),transparent 60%)' }),
  alliance: mkTheme({ name: 'Альянс', group: 'Секретные', secret: 1, light: 0, glow: 1, bg: '#060c1d', card: '#0e1830', text: '#eef2ff', muted: '#909cc0', line: '#1b2950', accent: '#f2c14e', accentText: '#1a1200', hero: 'linear-gradient(135deg,#1d3d9a,#0b1c4f 60%,#b8901f)', heroText: '#fff6dc', deco: '🦁', bgImage: 'radial-gradient(120% 70% at 50% -20%,rgba(242,193,78,.16),transparent 60%)' }),
  pitblack: mkTheme({ name: 'Хищник', group: 'Киберспорт', light: 0, glow: 1, bg: '#080808', card: '#121212', text: '#f4f4f5', muted: '#8f8f96', line: '#232326', accent: '#ff5a1f', accentText: '#1a0400', hero: 'linear-gradient(135deg,#ff5a1f,#ff2d55)', heroText: '#1a0400', deco: '🔥', bgImage: 'radial-gradient(130% 70% at 50% -20%,rgba(255,90,31,.13),transparent 60%)' })
});

// Праздничные: fx — анимация (снег), garland — мерцающая гирлянда сверху, ny — отсчёт до Нового года на главной
Object.assign(THEMES, {
  newyear:  mkTheme({ name: 'Новогодняя ночь', group: 'Праздничные', ny: 1, fx: 'snow', garland: 1, light: 0, bg: '#0a1428', card: '#121f3a', text: '#f2f5ff', muted: '#9fb0d0', line: '#22355a', accent: '#ff5d6c', accentText: '#2a0008', hero: 'linear-gradient(135deg,#c8182f,#7d0f26 55%,#0f5a3a)', heroText: '#fff8e8', deco: '🎄', bgImage: 'radial-gradient(140% 70% at 50% -15%,#1d3672,#0a1428 62%)' }),
  maslenitsa: mkTheme({ name: 'Масленица', group: 'Праздничные', hol: 'maslenitsa', fx: 'pancakes', light: 1, bg: '#fff6e8', card: '#ffffff', text: '#3b2412', muted: '#8a6a50', line: '#f2e0c8', accent: '#d2501b', accentText: '#ffffff', hero: 'linear-gradient(135deg,#f7a81c,#e2591f 58%,#b8341b)', heroText: '#ffffff', deco: '🥞', bgImage: 'radial-gradient(110% 55% at 88% -12%,#ffe07a,#fff6e8 58%)' }),
  march8:   mkTheme({ name: '8 Марта', group: 'Праздничные', hol: 'march8', fx: 'petals', light: 1, bg: '#fff2f6', card: '#ffffff', text: '#3a1d2a', muted: '#8b6374', line: '#f6dbe4', accent: '#d23c70', accentText: '#ffffff', hero: 'linear-gradient(135deg,#ff7ea6,#d23c70 60%,#9b2f8a)', heroText: '#ffffff', deco: '🌷', bgImage: 'linear-gradient(180deg,#ffdfea,#fff2f6 45%)' }),
  cosmos:   mkTheme({ name: 'День космонавтики', group: 'Праздничные', hol: 'cosmos', fx: 'stars', light: 0, bg: '#070b1f', card: '#10173a', text: '#eef1ff', muted: '#97a2d4', line: '#222c5c', accent: '#ff8a4c', accentText: '#2a0d00', hero: 'linear-gradient(135deg,#1d2c7e,#3c1f74 58%,#0b4a8a)', heroText: '#ffffff', deco: '🚀', bgImage: 'radial-gradient(130% 70% at 20% -10%,#27327e,#070b1f 60%)' }),
  victory:  mkTheme({ name: 'День Победы', group: 'Праздничные', hol: 'victory', fx: 'salute', light: 0, bg: '#130b0b', card: '#1f1414', text: '#fbf1e6', muted: '#bea392', line: '#3a2622', accent: '#ffb52e', accentText: '#2a1700', hero: 'linear-gradient(135deg,#a8171c,#650e12 60%,#2c0708)', heroText: '#fff3d6', deco: '⭐', bgImage: 'radial-gradient(130% 70% at 50% -15%,#3d1515,#130b0b 60%)' }),
  autumn:   mkTheme({ name: 'Золотая осень', group: 'Праздничные', hol: 'autumn', fx: 'leaves', light: 1, bg: '#fbf3e8', card: '#ffffff', text: '#33241a', muted: '#85705f', line: '#efdfcc', accent: '#c4511a', accentText: '#ffffff', hero: 'linear-gradient(135deg,#e88a26,#c4511a 55%,#7a3b12)', heroText: '#ffffff', deco: '🍁', bgImage: 'linear-gradient(180deg,#fde3bf,#fbf3e8 45%)' }),
  snowy:    mkTheme({ name: 'Зимняя сказка', group: 'Праздничные', ny: 1, fx: 'snow', light: 1, bg: '#eef5fc', card: '#ffffff', text: '#14233a', muted: '#5b6d87', line: '#d8e5f3', accent: '#1f6fd1', accentText: '#ffffff', hero: 'linear-gradient(135deg,#2f7fe6,#5a5fd8 60%,#8fc8ff)', heroText: '#ffffff', deco: '❄️', bgImage: 'linear-gradient(180deg,#d9eafb,#eef5fc 45%)' }),
});

const NUMFMTS = {
  'space-comma': { g: NBSP, d: ',', ex: '1 234,56' },
  'space-dot':   { g: NBSP, d: '.', ex: '1 234.56' },
  'comma-dot':   { g: ',', d: '.', ex: '1,234.56' },
  'dot-comma':   { g: '.', d: ',', ex: '1.234,56' },
  'apos-dot':    { g: "'", d: '.', ex: "1'234.56" },
  'apos-comma':  { g: "'", d: ',', ex: "1'234,56" },
  'none-comma':  { g: '', d: ',', ex: '1234,56' },
  'none-dot':    { g: '', d: '.', ex: '1234.56' },
  'indian':      { g: ',', d: '.', indian: 1, ex: '12,34,567.89' }
};
const CLIP_OPTS = { 0: 'Не очищать', 15: 'Через 15 секунд', 30: 'Через 30 секунд', 60: 'Через минуту', 120: 'Через 2 минуты' };
const LOCK_OPTS = { 1: 'Через минуту', 5: 'Через 5 минут', 15: 'Через 15 минут', 60: 'Через час' };
const CONTACT_KINDS = { phone: ['📞', 'Телефон'], email: ['✉️', 'Почта'], tg: ['✈️', 'Telegram'], wa: ['💬', 'WhatsApp'], vk: ['🅥', 'ВКонтакте'], ig: ['📷', 'Instagram'], web: ['🌐', 'Сайт'], addr: ['📍', 'Адрес'], other: ['🔗', 'Другое'] };
const MEET_KINDS = { meet: ['🤝', 'Встреча'], call: ['📞', 'Звонок'], msg: ['💬', 'Переписка'], gift: ['🎁', 'Подарок'], note: ['📝', 'Заметка'] };
const EVERY_OPTS = { 0: 'Не напоминать', 7: 'Раз в неделю', 14: 'Раз в 2 недели', 30: 'Раз в месяц', 90: 'Раз в 3 месяца', 180: 'Раз в полгода', 365: 'Раз в год' };
/** Путь папки: «Работа/Почта». Убирает лишние пробелы и пустые части, не глубже 5 уровней. */
const cleanPath = s => String(s == null ? '' : s).split('/').map(x => x.trim().slice(0, 40)).filter(Boolean).slice(0, 5).join('/');
const REC_TYPES = { login: ['🔑', 'Логин'], note: ['📝', 'Заметка'], doc: ['🪪', 'Документ'], wifi: ['📶', 'Wi‑Fi'], key: ['🗝️', 'Ключ'] };
const LOG_KINDS = { open: ['🔓', 'Вход по паролю'], bio: ['👆', 'Вход по отпечатку'], fail: ['⛔', 'Неверный пароль'], pw: ['🔐', 'Сменён мастер-пароль'], cloud: ['☁️', 'Подключено облако'],
  adopt: ['📥', 'База загружена из облака'], backup: ['💾', 'Сохранена копия базы'], exp: ['📤', 'Пароли выгружены в открытый файл'], share: ['🤝', 'Запись передана'], restore: ['♻️', 'База восстановлена из копии'] };
const KOP = { auto: 'Только когда есть', always: 'Всегда', never: 'Не показывать (округлять)' };
const CURRENCIES = ['₽', '$', '€', '₸', '₴', 'Br', '£', '¥', '₺', '₾', '֏', 'сом', 'сум', 'zł', '₹', '₩'];
const PREFIX_CUR = ['$', '€', '£', '¥', '₹', '₩'];
const ACC_TYPES = { cash: 'Наличные', card: 'Дебетовая карта', credit: 'Кредитная карта', bank: 'Банковский счёт', saving: 'Накопления / вклад', wallet: 'Электронный кошелёк', other: 'Другое' };
const ACC_ICONS = { cash: '💵', card: '💳', credit: '🏧', bank: '🏦', saving: '🐖', wallet: '📲', other: '👛' };
const REPEATS = { none: 'Один раз', week: 'Каждую неделю', month: 'Каждый месяц', year: 'Каждый год' };
const SUB_PERIODS = { week: 'Каждую неделю', month: 'Каждый месяц', quarter: 'Раз в 3 месяца', year: 'Раз в год' };
const SUB_PER_MONTH = { week: 52 / 12, month: 1, quarter: 1 / 3, year: 1 / 12 };
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const CODE_FORMATS = { auto: 'Определить самому', CODE128: 'Штрихкод Code 128', EAN13: 'Штрихкод EAN-13', EAN8: 'Штрихкод EAN-8', QR: 'QR-код' };
const CARD_COLORS = ['#1f3b73,#3b6cf6', '#14532d,#2f8f55', '#4a1d6b,#9b5de5', '#7a1f1f,#d6453d', '#1f2937,#4b5563', '#7a4a00,#e2962b', '#0b4f5c,#35c2d6', '#6b1d47,#d6457c'];
/** Аптечка: формы лекарств (значок, название) и единицы остатка. */
const MED_FORMS = { pill: ['💊', 'Таблетки'], caps: ['💊', 'Капсулы'], syrup: ['🧴', 'Сироп'], drops: ['💧', 'Капли'], spray: ['🌬️', 'Спрей'], cream: ['🧴', 'Мазь, крем'],
  powder: ['🥄', 'Порошок'], amp: ['💉', 'Ампулы'], band: ['🩹', 'Перевязка'], device: ['🌡️', 'Прибор'], other: ['📦', 'Другое'] };
const MED_UNITS = ['шт', 'уп', 'мл', 'г', 'доз'];
const HOME_SECTIONS = { quick: 'Быстрые действия: расход, доход, перевод, чек по QR', accounts: 'Счета', weather: 'Финансовая погода', cushion: 'Подушка безопасности в днях', due: 'Ближайшие платежи', subs: 'Подписки', digest: 'Сводка', month: 'Расходы и доходы по категориям', tags: 'Расходы по меткам', people: 'Люди: дни рождения и встречи', meds: 'Аптечка: приём лекарств и сроки годности', tiles: 'Плитки разделов', recent: 'Последние операции' };
const ICONS = ('🛒 🏠 🚌 🚗 ⛽ 🚕 ✈️ 🍽️ ☕ 🍔 🍕 🍺 💊 🏥 🦷 👕 👟 💄 💇 🎬 🎮 🎵 📚 🎓 📱 💻 🌐 🎁 🎉 🐶 🐱 👶 🧸 🏋️ ⚽ 🧹 🛠️ 🔧 💡 🚿 🧾 📦 💼 💰 💵 💳 🏦 🏧 🐖 📈 📉 🪙 💎 👛 📲 🏖️ 🏡 🚲 🛋️ 📺 ⚡ 😬 ✅ 🔁 💸 ⭐ ❤️ 🔥 ⚠️ 🎯 🙈 🍀 🧠 🤝 👤 👨‍👩‍👧 🚬 🌿 🧴 🧺 🅿️ 🚆').split(' ');

/* ---------- мелочи ---------- */
const $ = id => document.getElementById(id);
const pad = n => (n < 10 ? '0' : '') + n;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => JSON.parse(JSON.stringify(o));
// оболочка приложения: на телефоне — AndroidBridge, на компьютере (Windows) — DesktopBridge; в браузере её нет
const bridge = window.AndroidBridge || window.DesktopBridge || null;
const onDesktop = !!window.DesktopBridge;

function el(tag, props) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  const add = c => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  };
  for (let i = 2; i < arguments.length; i++) add(arguments[i]);
  return e;
}

/* ---------- даты ---------- */
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function todayStr() { return ymd(new Date()); }
function parseDate(s) { return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); }
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return ymd(d); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 864e5); }
function fmtDate(s, withYear) {
  if (!s) return '';
  const y = +s.slice(0, 4);
  return +s.slice(8, 10) + ' ' + MONTHS_GEN[+s.slice(5, 7) - 1] + (withYear || y !== new Date().getFullYear() ? ' ' + y : '');
}
function dayLabel(s) {
  const t = todayStr();
  if (s === t) return 'Сегодня';
  if (s === addDays(t, -1)) return 'Вчера';
  if (s === addDays(t, 1)) return 'Завтра';
  return fmtDate(s);
}
/** Следующая дата повторяющейся операции; anchor — исходный день месяца. */
function nextDate(s, repeat, anchor) {
  if (repeat === 'week') return addDays(s, 7);
  let y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + (repeat === 'year' ? 12 : repeat === 'quarter' ? 3 : 1);
  y += Math.floor(m / 12); m %= 12;
  const last = new Date(y, m + 1, 0).getDate();
  return y + '-' + pad(m + 1) + '-' + pad(Math.min(anchor || +s.slice(8, 10), last));
}

/* ---------- данные ---------- */
function defaults() {
  const c = (name, icon, type) => ({ id: uid(), name, icon, type, limit: 0 });
  return {
    v: 2,
    settings: { clip: 30, autoLock: 1, secure: true, theme: 'auto', numFmt: 'space-comma', kop: 'auto', currency: '₽', rates: {}, home: Object.keys(HOME_SECTIONS).map(id => ({ id, on: true })), decoy: false, favicons: true, eggs: false, holidays: true, hiddenHolidays: [], push: false, pushDetails: false, catChart: 'donut', monthChart: 'bars', lock: { enabled: false, enc: false, bio: false, salt: '', hash: '' } },
    accounts: [
      { id: uid(), name: 'Наличные', icon: '💵', type: 'cash', initial: 0, archived: false, cur: '' },
      { id: uid(), name: 'Карта', icon: '💳', type: 'card', initial: 0, archived: false, cur: '' }
    ],
    cats: [
      c('Продукты', '🛒', 'expense'), c('Жильё и ЖКХ', '🏠', 'expense'), c('Транспорт', '🚌', 'expense'),
      c('Кафе и рестораны', '🍽️', 'expense'), c('Здоровье', '💊', 'expense'), c('Одежда', '👕', 'expense'),
      c('Развлечения', '🎬', 'expense'), c('Связь и интернет', '📱', 'expense'), c('Подарки', '🎁', 'expense'), c('Прочее', '📦', 'expense'),
      c('Зарплата', '💼', 'income'), c('Подработка', '🛠️', 'income'), c('Подарки', '🎁', 'income'),
      c('Проценты и кэшбэк', '🏦', 'income'), c('Прочее', '💰', 'income')
    ],
    tags: [
      { id: uid(), name: 'Импульсивная покупка', icon: '⚡' }, { id: uid(), name: 'Нежданная трата', icon: '😬' },
      { id: uid(), name: 'Необходимое', icon: '✅' }, { id: uid(), name: 'Подписка', icon: '🔁' },
      { id: uid(), name: 'Можно было дешевле', icon: '💸' }
    ],
    tx: [], plans: [], goals: [], debts: [], subs: [], cards: [], loyalty: [], loans: [], deposits: [], assets: [], splits: [], challenges: [], trash: [], logins: [], pwTrash: [], pwFolders: [], people: [], peopleTrash: [], events: [], docs: [], meds: [], medcards: [], courses: [], countdowns: [], log: [], worthLog: {},
    ach: {}, counters: { posted: 0, backups: 0, themes: 0, docsAdded: 0, gens: 0, syncs: 0, alliance: 0, wandemin: 0, thanks: 0, drawer: 0, night: 0, holiday: 0, f13: 0, changelog: 0, pwlong: 0 }
  };
}

/** Приводит любые загруженные данные к корректному виду: всё лишнее и битое отбрасывается. */
function normalize(d) {
  const def = defaults();
  const S = (v, n) => String(v == null ? '' : v).slice(0, n);
  const I = v => { v = Math.round(Number(v)); return isFinite(v) ? v : 0; };
  const D = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(parseDate(v))) ? v : '';
  const ID = v => S(v, 40).replace(/[^\w-]/g, '') || uid();
  const A = v => Array.isArray(v) ? v : [];
  const out = { v: 2, settings: def.settings, accounts: [], cats: [], tags: [], tx: [], plans: [], goals: [], debts: [], subs: [], cards: [], loyalty: [], loans: [], deposits: [], assets: [], splits: [], challenges: [], trash: [], logins: [], pwTrash: [], pwFolders: [], people: [], peopleTrash: [], events: [], docs: [], meds: [], medcards: [], courses: [], countdowns: [], log: [], worthLog: {}, ach: {}, counters: def.counters };
  const s = d.settings || {};
  if (s.theme === 'auto' || THEMES[s.theme]) out.settings.theme = s.theme;
  if (NUMFMTS[s.numFmt]) out.settings.numFmt = s.numFmt;
  if (KOP[s.kop]) out.settings.kop = s.kop;
  if (CLIP_OPTS[s.clip]) out.settings.clip = +s.clip;
  if (LOCK_OPTS[s.autoLock]) out.settings.autoLock = +s.autoLock;
  if (s.secure === false) out.settings.secure = false;
  if (s.currency) out.settings.currency = S(s.currency, 4).trim() || '₽';
  if (s.rates && typeof s.rates === 'object') Object.keys(s.rates).slice(0, 40).forEach(k => { const v = Number(s.rates[k]); if (k.length <= 4 && v > 0 && isFinite(v)) out.settings.rates[k] = v; });
  if (Array.isArray(s.home)) {
    const seen = {}, list = [];
    s.home.forEach(h => { if (h && HOME_SECTIONS[h.id] && !seen[h.id]) { seen[h.id] = 1; list.push({ id: h.id, on: h.on !== false }); } });
    // новые блоки встают на своё место по умолчанию, а не в самый конец
    const order = Object.keys(HOME_SECTIONS);
    out.settings.home.filter(h => !seen[h.id]).forEach(h => {
      const k = order.indexOf(h.id), at = list.findIndex(x => order.indexOf(x.id) > k);
      list.splice(at < 0 ? list.length : at, 0, { id: h.id, on: true });
    });
    out.settings.home = list;
  }
  if (s.decoy) out.settings.decoy = true;
  if (s.favicons === false) out.settings.favicons = false;
  if (s.eggs) out.settings.eggs = true;
  if (s.workHours === false) out.settings.workHours = false;
  if (s.medPush === false) out.settings.medPush = false;
  if (s.fx === false) out.settings.fx = false;
  if (s.liveIcon === false) out.settings.liveIcon = false;
  if (D(s.backupAt)) out.settings.backupAt = s.backupAt;
  if (D(s.backupNag)) out.settings.backupNag = s.backupNag;
  if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(s.myBd || ''))) out.settings.myBd = s.myBd;
  if (Array.isArray(s.myFields)) { const seen = {}; out.settings.myFields = s.myFields.map(x => ({ k: S(x && x.k, 60).trim(), hid: !!(x && x.hid) })).filter(x => x.k && !seen[x.k.toLowerCase()] && (seen[x.k.toLowerCase()] = 1)).slice(0, 100); }
  if (I(s.nyOffer) >= 2000 && I(s.nyOffer) <= 2100) out.settings.nyOffer = I(s.nyOffer);
  out.settings.holSeen = A(s.holSeen).filter(k => /^[a-z0-9]{2,20}\d{4}$/.test(String(k))).slice(-12);
  if (I(s.recapSeen) >= 2000 && I(s.recapSeen) <= 2100) out.settings.recapSeen = I(s.recapSeen);
  if (+s.workWeek >= 1 && +s.workWeek <= 100) out.settings.workWeek = Math.round(+s.workWeek);
  if (I(s.salary) > 0) out.settings.salary = I(s.salary);
  if (+s.tmRate > 0 && +s.tmRate <= 100) out.settings.tmRate = Math.round(+s.tmRate * 10) / 10;
  if (s.holidays === false) out.settings.holidays = false;
  if (Array.isArray(s.hiddenHolidays)) out.settings.hiddenHolidays = s.hiddenHolidays.filter(x => /^\d{2}-\d{2}$/.test(x)).slice(0, 60);
  if (s.push) out.settings.push = true;
  if (s.pushDetails) out.settings.pushDetails = true;
  if (['donut','pie','hbars','bars','treemap','radar'].indexOf(s.catChart) >= 0) out.settings.catChart = s.catChart;
  if (['bars','lines','area','net'].indexOf(s.monthChart) >= 0) out.settings.monthChart = s.monthChart;
  const l = s.lock || {};
  if (l.enabled && l.enc === true) out.settings.lock = { enabled: true, enc: true, bio: !!l.bio, salt: '', hash: '' };
  else if (l.enabled && /^[0-9a-f]{16,64}$/.test(l.salt) && /^[0-9a-f]{64}$/.test(l.hash)) // замок старой версии, без шифрования
    out.settings.lock = { enabled: true, enc: false, bio: false, salt: l.salt, hash: l.hash };

  A(d.accounts).forEach(a => {
    const name = S(a && a.name, 40).trim(); if (!name) return;
    const type = ACC_TYPES[a.type] ? a.type : 'other';
    out.accounts.push({ id: ID(a.id), name, icon: S(a.icon, 8) || ACC_ICONS[type], type, initial: I(a.initial), archived: !!a.archived, cur: S(a.cur, 4).trim() === out.settings.currency ? '' : S(a.cur, 4).trim() });
  });
  if (!out.accounts.length) out.accounts = def.accounts;
  A(d.cats).forEach(c => {
    const name = S(c && c.name, 40).trim(); if (!name) return;
    out.cats.push({ id: ID(c.id), name, icon: S(c.icon, 8) || '📦', type: c.type === 'income' ? 'income' : 'expense', limit: Math.max(0, I(c.limit)) });
  });
  ['expense', 'income'].forEach(t => {
    if (!out.cats.some(c => c.type === t)) out.cats.push({ id: uid(), name: 'Прочее', icon: t === 'income' ? '💰' : '📦', type: t, limit: 0 });
  });
  A(d.tags).forEach(t => {
    const name = S(t && t.name, 40).trim(); if (!name) return;
    out.tags.push({ id: ID(t.id), name, icon: S(t.icon, 8) || '🏷️' });
  });
  const accIds = out.accounts.map(a => a.id), tagIds = out.tags.map(t => t.id);
  const op = t => {
    if (!t) return null;
    const type = ['income', 'transfer'].indexOf(t.type) >= 0 ? t.type : 'expense';
    const amount = I(t.amount), date = D(t.date);
    if (!(amount > 0) || !date) return null;
    const acc = accIds.indexOf(t.acc) >= 0 ? t.acc : accIds[0];
    const r = { id: ID(t.id), date, type, amount, acc, toAcc: '', cat: '', title: S(t.title, 60).trim(), note: S(t.note, 500), tags: A(t.tags).filter(x => tagIds.indexOf(x) >= 0) };
    if (type === 'transfer') {
      if (accIds.indexOf(t.toAcc) < 0 || t.toAcc === acc) return null;
      r.toAcc = t.toAcc;
      if (I(t.toAmount) > 0) r.toAmount = I(t.toAmount);
    } else r.cat = S(t.cat, 40);
    if (t.chk) r.chk = S(t.chk, 120);
    return r;
  };
  A(d.tx).forEach(t => {
    const r = op(t); if (!r) return;
    r.receipts = A(t.receipts).slice(0, 10).map(x => S(x, 40).replace(/[^\w-]/g, '')).filter(Boolean);
    out.tx.push(r);
  });
  A(d.trash).slice(-500).forEach(t => {
    const r = op(t); if (!r || !D(t.deletedAt)) return;
    r.receipts = A(t.receipts).slice(0, 10).map(x => S(x, 40).replace(/[^\w-]/g, '')).filter(Boolean);
    r.deletedAt = t.deletedAt;
    out.trash.push(r);
  });
  A(d.plans).forEach(p => {
    const r = op(p); if (!r) return;
    r.repeat = REPEATS[p.repeat] ? p.repeat : 'none';
    r.anchor = Math.min(31, Math.max(1, I(p.anchor) || +r.date.slice(8, 10)));
    out.plans.push(r);
  });
  A(d.goals).forEach(g => {
    const name = S(g && g.name, 60).trim(); if (!name) return;
    out.goals.push({
      id: ID(g.id), name, icon: S(g.icon, 8) || '🎯', target: Math.max(0, I(g.target)), deadline: D(g.deadline),
      ops: A(g.ops).map(o => ({ id: ID(o && o.id), date: D(o && o.date) || todayStr(), amount: I(o && o.amount) })).filter(o => o.amount)
    });
  });
  A(d.debts).forEach(x => {
    const person = S(x && x.person, 60).trim(), amount = I(x && x.amount);
    if (!person || !(amount > 0)) return;
    out.debts.push({
      id: ID(x.id), dir: x.dir === 'lent' ? 'lent' : 'owe', person, amount, date: D(x.date) || todayStr(), due: D(x.due), note: S(x.note, 300),
      pays: A(x.pays).map(o => ({ id: ID(o && o.id), date: D(o && o.date) || todayStr(), amount: I(o && o.amount) })).filter(o => o.amount > 0)
    });
  });
  A(d.subs).forEach(x => {
    const name = S(x && x.name, 60).trim(), amount = I(x && x.amount), next = D(x && x.next);
    if (!name || !(amount > 0) || !next) return;
    out.subs.push({ id: ID(x.id), name, icon: S(x.icon, 8) || '🔁', amount, period: SUB_PERIODS[x.period] ? x.period : 'month', next,
      anchor: Math.min(31, Math.max(1, I(x.anchor) || +next.slice(8, 10))), acc: accIds.indexOf(x.acc) >= 0 ? x.acc : accIds[0], cat: S(x.cat, 40),
      prev: Math.max(0, I(x.prev)), changed: D(x.changed) });
  });
  A(d.cards).forEach(c => {
    const number = S(c && c.number, 40).replace(/\D/g, '').slice(0, 19);
    if (number.length < 12) return;
    out.cards.push({ id: ID(c.id), name: S(c.name, 40).trim() || 'Карта', number, holder: S(c.holder, 60).trim(),
      exp: /^\d{2}\/\d{2}$/.test(c.exp) ? c.exp : '', cvv: S(c.cvv, 4).replace(/\D/g, ''), pin: S(c.pin, 8).replace(/\D/g, ''), acc: accIds.indexOf(c.acc) >= 0 ? c.acc : '',
      color: CARD_COLORS.indexOf(c.color) >= 0 ? c.color : CARD_COLORS[0], note: S(c.note, 300) });
  });
  A(d.loyalty).forEach(c => {
    const number = S(c && c.number, 120).trim();
    if (!number) return;
    out.loyalty.push({ id: ID(c.id), name: S(c.name, 40).trim() || 'Бонусная карта', number, format: CODE_FORMATS[c.format] ? c.format : 'auto',
      color: CARD_COLORS.indexOf(c.color) >= 0 ? c.color : CARD_COLORS[1], note: S(c.note, 300) });
  });
  A(d.loans).forEach(x => {
    const name = S(x && x.name, 60).trim(); if (!name) return;
    out.loans.push({ id: ID(x.id), name, balance: Math.max(0, I(x.balance)), rate: Math.min(100000, Math.max(0, I(x.rate))), payment: Math.max(0, I(x.payment)),
      next: D(x.next) || todayStr(), anchor: Math.min(31, Math.max(1, I(x.anchor) || 1)), acc: accIds.indexOf(x.acc) >= 0 ? x.acc : accIds[0], cat: S(x.cat, 40),
      pays: A(x.pays).slice(-600).map(o => ({ date: D(o && o.date) || todayStr(), amount: Math.max(0, I(o && o.amount)), interest: Math.max(0, I(o && o.interest)) })) });
  });
  A(d.deposits).forEach(x => {
    const name = S(x && x.name, 60).trim(), amount = I(x && x.amount);
    if (!name || !(amount > 0)) return;
    out.deposits.push({ id: ID(x.id), name, amount, rate: Math.min(100000, Math.max(0, I(x.rate))), start: D(x.start) || todayStr(), end: D(x.end), cap: x.cap !== false });
  });
  A(d.assets).forEach(x => {
    const name = S(x && x.name, 60).trim(); if (!name) return;
    out.assets.push({ id: ID(x.id), name, icon: S(x.icon, 8) || '🏠', value: Math.max(0, I(x.value)) });
  });
  A(d.splits).forEach(x => {
    const name = S(x && x.name, 60).trim(), people = A(x && x.people).map(n => S(n, 30).trim()).filter(Boolean).slice(0, 20);
    if (!name || people.length < 2) return;
    out.splits.push({ id: ID(x.id), name, people, items: A(x.items).map(i => ({ id: ID(i && i.id), title: S(i && i.title, 60), amount: I(i && i.amount), payer: I(i && i.payer),
      who: A(i && i.who).map(I).filter(k => k >= 0 && k < people.length) })).filter(i => i.amount > 0 && i.payer >= 0 && i.payer < people.length && i.who.length) });
  });
  A(d.challenges).forEach(x => {
    const name = S(x && x.name, 60).trim(), start = D(x && x.start);
    if (!name || !start) return;
    out.challenges.push({ id: ID(x.id), name, kind: x.kind === 'max' ? 'max' : 'no', cat: S(x.cat, 40), limit: Math.max(0, I(x.limit)), days: Math.min(366, Math.max(1, I(x.days))), start });
  });
  const MD = v => /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : '';
  const YR = v => { v = I(v); return v >= 1900 && v <= 2100 ? v : 0; };
  const L = (v, n, len) => A(v).map(s => S(s, len).trim()).filter(Boolean).slice(0, n);
  const FILES = v => A(v).slice(0, 10).map(f => ({ id: S(f && f.id, 40).replace(/[^\w-]/g, ''), name: S(f && f.name, 120).trim() || 'файл', size: Math.max(0, I(f && f.size)), mime: S(f && f.mime, 80) })).filter(f => f.id);
  const person = x => {
    const name = S(x && x.name, 80).trim(); if (!name) return null;
    return { id: ID(x.id), name, nick: S(x.nick, 40).trim(), group: S(x.group, 30).trim(), tags: L(x.tags, 20, 30), fav: !!x.fav, photo: S(x.photo, 40).replace(/[^\w-]/g, ''),
      bd: MD(x.bd), by: MD(x.bd) ? YR(x.by) : 0,
      contacts: A(x.contacts).slice(0, 20).map(c => ({ k: CONTACT_KINDS[c && c.k] ? c.k : 'other', v: S(c && c.v, 300).trim() })).filter(c => c.v),
      city: S(x.city, 60).trim(), tz: /^(?:[A-Z][\w+-]*\/[\w+-]+(?:\/[\w+-]+)?|Etc\/UTC)$/.test(String(x.tz || '')) ? S(x.tz, 40) : '', work: S(x.work, 120).trim(), met: S(x.met, 300).trim(),
      since: /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(String(x.since || '')) ? x.since : '', skills: L(x.skills, 30, 40),
      likes: L(x.likes, 40, 40), dislikes: L(x.dislikes, 40, 40), habits: S(x.habits, 2000), character: S(x.character, 2000), food: S(x.food, 1000), sizes: S(x.sizes, 300), note: S(x.note, 5000),
      gifts: A(x.gifts).slice(0, 50).map(g => ({ id: ID(g && g.id), t: S(g && g.t, 120).trim(), done: !!(g && g.done) })).filter(g => g.t),
      dates: A(x.dates).slice(0, 20).map(g => ({ id: ID(g && g.id), t: S(g && g.t, 60).trim(), d: MD(g && g.d), y: YR(g && g.y) })).filter(g => g.t && g.d),
      rel: A(x.rel).slice(0, 30).map(r => ({ p: S(r && r.p, 40).replace(/[^\w-]/g, ''), t: S(r && r.t, 40).trim() })).filter(r => r.p),
      log: A(x.log).slice(-200).map(o => ({ id: ID(o && o.id), d: D(o && o.d) || todayStr(), k: MEET_KINDS[o && o.k] ? o.k : 'note', t: S(o && o.t, 1000) })),
      every: EVERY_OPTS[x.every] ? +x.every : 0,
      fields: A(x.fields).slice(0, 20).map(f => ({ k: S(f && f.k, 60), v: S(f && f.v, 1000) })).filter(f => f.k || f.v), files: FILES(x.files),
      created: D(x.created) || todayStr(), upd: Math.max(0, Number(x.upd) || 0) };
  };
  A(d.events).slice(0, 500).forEach(x => {
    const title = S(x && x.title, 80).trim(), date = D(x && x.date); if (!title || !date) return;
    const repeat = ['none', 'day', 'week', 'month', 'year'].indexOf(x.repeat) >= 0 ? x.repeat : 'none';
    out.events.push({ id: ID(x.id), title, icon: S(x.icon, 8) || '📌', date, repeat, every: Math.min(365, Math.max(1, I(x.every) || 1)),
      weekdays: A(x.weekdays).map(I).filter(n => n >= 0 && n <= 6).filter((n, i, a) => a.indexOf(n) === i).slice(0, 7),
      remind: !!x.remind, lead: [0, 1, 3, 7].indexOf(I(x.lead)) >= 0 ? I(x.lead) : 0, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? x.time : '09:00',
      note: S(x.note, 500), upd: Math.max(0, Number(x.upd) || 0) });
  });
  A(d.docs).slice(0, 20000).forEach(x => {
    const id = S(x && x.id, 40).replace(/[^\w-]/g, ''), name = S(x && x.name, 160).trim();
    if (!id || !name) return;
    const kind = ['image', 'video', 'audio', 'doc'].indexOf(x.kind) >= 0 ? x.kind : 'doc';
    out.docs.push({ id, name, size: Math.max(0, I(x.size)), mime: S(x.mime, 80), kind, thumb: S(x.thumb, 40).replace(/[^\w-]/g, ''),
      added: D(x.added) || todayStr(), fav: !!x.fav, upd: Math.max(0, Number(x.upd) || 0) });
  });
  A(d.meds).slice(0, 1000).forEach(x => {
    const name = S(x && x.name, 80).trim(); if (!name) return;
    out.meds.push({ id: ID(x.id), name, form: MED_FORMS[x.form] ? x.form : 'pill', qty: Math.max(0, Math.min(100000, Math.round(Number(x.qty) * 10) / 10 || 0)),
      unit: MED_UNITS.indexOf(x.unit) >= 0 ? x.unit : 'шт', exp: D(x.exp), for: S(x.for, 120).trim(), who: S(x.who, 60).trim(), place: S(x.place, 60).trim(),
      note: S(x.note, 1000), min: Math.max(0, Math.min(100000, I(x.min))), buy: !!x.buy, upd: Math.max(0, Number(x.upd) || 0) });
  });
  A(d.people).forEach(x => { const r = person(x); if (r) out.people.push(r); });
  const TM = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
  A(d.medcards).slice(0, 30).forEach(x => {
    const me = !!(x && x.me), pid = S(x && x.pid, 40).replace(/[^\w-]/g, ''), name = S(x && x.name, 80).trim();
    if (!me && !pid && !name) return;
    out.medcards.push({ id: ID(x.id), me, pid, name, bd: D(x.bd), blood: ['O(I)', 'A(II)', 'B(III)', 'AB(IV)'].indexOf(x.blood) >= 0 ? x.blood : '', rh: x.rh === '+' || x.rh === '−' ? x.rh : '',
      allergy: S(x.allergy, 1000), chronic: S(x.chronic, 1000), meds: S(x.meds, 1000), notes: S(x.notes, 1000), oms: S(x.oms, 40),
      contacts: A(x.contacts).slice(0, 4).map(c => ({ n: S(c && c.n, 60).trim(), v: S(c && c.v, 40).trim() })).filter(c => c.v), lock: !!x.lock, upd: Math.max(0, Number(x.upd) || 0) });
  });
  if (out.medcards.filter(c => c.me).length > 1) out.medcards.forEach((c, i) => { if (c.me && out.medcards.findIndex(z => z.me) !== i) c.me = false; });
  A(d.courses).slice(0, 200).forEach(x => {
    const name = S(x && x.name, 80).trim(), start = D(x && x.start), times = Array.from(new Set(A(x && x.times).map(TM).filter(Boolean))).sort().slice(0, 6);
    if (!name || !start || !times.length) return;
    const done = {};
    if (x.done && typeof x.done === 'object') Object.keys(x.done).sort().slice(-400).forEach(k => { const v = String(x.done[k] || ''); if (D(k) && /^[01]{1,6}$/.test(v) && /1/.test(v)) done[k] = v.slice(0, times.length); });
    out.courses.push({ id: ID(x.id), name, med: S(x.med, 40).replace(/[^\w-]/g, ''), who: S(x.who, 60).trim(), dose: Math.max(0, Math.min(1000, Math.round(Number(x.dose) * 10) / 10 || 0)),
      unit: MED_UNITS.indexOf(x.unit) >= 0 ? x.unit : 'шт', times, start, days: Math.min(365, Math.max(1, I(x.days) || 1)), note: S(x.note, 200), remind: x.remind !== false, done, upd: Math.max(0, Number(x.upd) || 0) });
  });
  A(d.countdowns).slice(0, 50).forEach(x => {
    const t = S(x && x.t, 60).trim(), date = D(x && x.d);
    if (!t || !date) return;
    out.countdowns.push({ id: ID(x.id), t, e: S(x.e, 8) || '⏳', d: date, y: !!x.y, home: x.home !== false, upd: Math.max(0, Number(x.upd) || 0) });
  });
  A(d.peopleTrash).slice(-200).forEach(x => { const r = person(x); if (r && D(x.deletedAt)) { r.deletedAt = x.deletedAt; out.peopleTrash.push(r); } });
  const login = x => {
    const name = S(x && x.name, 80).trim(); if (!name) return null;
    return { id: ID(x.id), type: REC_TYPES[x.type] ? x.type : 'login', kind: S(x.kind, 40).trim(), name, user: S(x.user, 200), pass: S(x.pass, 1000),
      urls: A(x.urls).map(u => S(u, 500).trim()).filter(Boolean).slice(0, 10), totp: S(x.totp, 500).trim(), note: S(x.note, 5000), folder: cleanPath(x.folder), fav: !!x.fav, tags: L(x.tags, 20, 30), noaf: !!x.noaf,
      fields: A(x.fields).slice(0, 40).map(f => ({ k: S(f && f.k, 60), v: S(f && f.v, 1000), hid: !!(f && f.hid) })).filter(f => f.k || f.v),
      files: A(x.files).slice(0, 10).map(f => ({ id: S(f && f.id, 40).replace(/[^\w-]/g, ''), name: S(f && f.name, 120).trim() || 'файл', size: Math.max(0, I(f && f.size)), mime: S(f && f.mime, 80) })).filter(f => f.id),
      hist: A(x.hist).slice(-10).map(h => ({ p: S(h && h.p, 1000), d: D(h && h.d) || todayStr() })).filter(h => h.p),
      created: D(x.created) || todayStr(), changed: D(x.changed) || D(x.created) || todayStr(), upd: Math.max(0, Number(x.upd) || 0) };
  };
  A(d.logins).forEach(x => { const r = login(x); if (r) out.logins.push(r); });
  const seenF = {};
  A(d.pwFolders).slice(0, 300).forEach(x => { const name = cleanPath(x && x.name); if (name && !seenF[name]) { seenF[name] = 1; out.pwFolders.push({ id: ID(x.id), name }); } });
  A(d.pwTrash).slice(-200).forEach(x => { const r = login(x); if (r && D(x.deletedAt)) { r.deletedAt = x.deletedAt; out.pwTrash.push(r); } });
  A(d.log).slice(-300).forEach(x => { const t = Number(x && x.t); if (t > 0 && isFinite(t) && LOG_KINDS[x.kind]) out.log.push({ id: ID(x.id), t, dev: S(x.dev, 40), d: S(x.d, 12).replace(/[^\w]/g, ''), kind: x.kind, n: Math.max(0, I(x.n)) }); });
  out.log.sort((a, b) => a.t - b.t);
  if (d.worthLog && typeof d.worthLog === 'object') Object.keys(d.worthLog).sort().slice(-120).forEach(k => { if (/^\d{4}-\d{2}$/.test(k)) out.worthLog[k] = I(d.worthLog[k]); });
  if (d.ach && typeof d.ach === 'object') Object.keys(d.ach).slice(0, 300).forEach(k => { if (/^\w{1,30}$/.test(k) && D(d.ach[k])) out.ach[k] = d.ach[k]; });
  if (d.counters && typeof d.counters === 'object') Object.keys(out.counters).forEach(k => { out.counters[k] = Math.max(0, I(d.counters[k])); });
  return out;
}

/** Перенос данных из первой версии приложения. */
function migrateV1(old) {
  const d = defaults();
  const find = (name, type) => {
    let c = d.cats.find(x => x.type === type && x.name === name);
    if (!c) { c = { id: uid(), name: String(name).slice(0, 40) || 'Прочее', icon: type === 'income' ? '💰' : '📦', type, limit: 0 }; d.cats.push(c); }
    return c;
  };
  ['expense', 'income'].forEach(t => {
    const names = (old.cats && old.cats[t]) || [];
    d.cats = d.cats.filter(c => c.type !== t || names.indexOf(c.name) >= 0);
    names.forEach(n => find(n, t));
  });
  Object.keys(old.limits || {}).forEach(n => { find(n, 'expense').limit = old.limits[n]; });
  d.tx = (old.tx || []).map(t => {
    const type = t.type === 'income' ? 'income' : 'expense';
    return { id: t.id, date: t.date, type, amount: t.amount, acc: d.accounts[0].id, cat: find(t.cat, type).id, title: '', note: t.note, tags: [], receipts: [] };
  });
  return d;
}

let storeOk = true;
/** Запись зашифрованной базы (если она есть): её нельзя прочитать без пароля. */
function vaultRecord() {
  try {
    const r = JSON.parse(localStorage.getItem(ENC_KEY) || 'null');
    return r && r.salt && r.wrapped && r.ct ? r : null;
  } catch (e) { return null; }
}
function load() {
  try {
    const rec = vaultRecord();
    if (rec) { // до ввода пароля знаем только тему оформления
      const d = defaults();
      if (rec.meta && (rec.meta.theme === 'auto' || THEMES[rec.meta.theme])) d.settings.theme = rec.meta.theme;
      return d;
    }
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
    const old = localStorage.getItem(OLD_KEY);
    if (old) return normalize(migrateV1(JSON.parse(old)));
  } catch (e) { storeOk = false; }
  return defaults();
}
let state = load();
let saveChain = Promise.resolve();
/** Сохраняет базу. С паролем — только в зашифрованном виде. */
function save() {
  if (dek) {
    const json = JSON.stringify(state), head = encHead, key = dek, decoy = decoyMode, meta = { theme: state.settings.theme, bio: state.settings.lock.bio };
    saveChain = saveChain.then(async () => {
      const e = await aesEnc(key, utf8.encode(json));
      const rec = vaultRecord() || {}; // второй слот не трогаем — пишем только свой
      if (decoy) Object.assign(rec, { salt2: head.salt, iter2: head.iter, wrapIv2: head.wrapIv, wrapped2: head.wrapped, iv2: b64(e.iv), ct2: b64(e.ct) });
      else { Object.assign(rec, { v: 1, salt: head.salt, iter: head.iter, wrapIv: head.wrapIv, wrapped: head.wrapped, iv: b64(e.iv), ct: b64(e.ct), meta }); if (!rec.salt2) Object.assign(rec, noiseSlot2()); }
      localStorage.setItem(ENC_KEY, JSON.stringify(rec));
      storeOk = true;
    }).catch(() => { storeOk = false; });
    if (typeof autofillSoon === 'function') autofillSoon();
    return;
  }
  try { localStorage.setItem(KEY, JSON.stringify(state)); storeOk = true; } catch (e) { storeOk = false; }
}

const accById = id => state.accounts.find(a => a.id === id);
const catById = id => state.cats.find(c => c.id === id);
const tagById = id => state.tags.find(t => t.id === id);
const activeAccounts = () => state.accounts.filter(a => !a.archived);
function catView(t) {
  if (t.type === 'transfer') return { icon: '🔄', name: 'Перевод' };
  return catById(t.cat) || { icon: '❔', name: 'Без категории' };
}
function balances() {
  const b = {};
  state.accounts.forEach(a => { b[a.id] = a.initial; });
  state.tx.forEach(t => {
    if (t.type === 'income') b[t.acc] += t.amount;
    else if (t.type === 'expense') b[t.acc] -= t.amount;
    else { b[t.acc] -= t.amount; b[t.toAcc] += t.toAmount || t.amount; }
  });
  return b;
}
/* ---------- валюты: у счёта может быть своя валюта, итоги считаются в основной по курсу из настроек ---------- */
const accCur = id => { const a = accById(id); return (a && a.cur) || state.settings.currency; };
const rateOf = cur => (!cur || cur === state.settings.currency) ? 1 : (state.settings.rates[cur] || 1);
const toBase = (amount, accId) => { const a = accById(accId); return a && a.cur ? Math.round(amount * rateOf(a.cur)) : amount; };
/** Сумма операции в основной валюте — для всех итогов и графиков. */
const bv = t => toBase(t.amount, t.acc);
const goalSaved = g => g.ops.reduce((s, o) => s + o.amount, 0);
const debtLeft = d => Math.max(0, d.amount - d.pays.reduce((s, o) => s + o.amount, 0));

/* ---------- числа ---------- */
function groupInt(s, f) {
  if (f.indian) return s.length <= 3 ? s : s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3);
  return f.g ? s.replace(/\B(?=(\d{3})+(?!\d))/g, f.g) : s;
}
function num(k) {
  const st = state.settings, f = NUMFMTS[st.numFmt];
  let a = Math.abs(k);
  if (st.kop === 'never') a = Math.round(a / 100) * 100;
  const c = a % 100;
  let s = groupInt(String(Math.floor(a / 100)), f);
  if (st.kop === 'always' || (st.kop === 'auto' && c)) s += f.d + pad(c);
  return s;
}
function fmt(k, c) {
  const cur = c || state.settings.currency, s = num(k);
  return (k < 0 ? '−' : '') + (PREFIX_CUR.indexOf(cur) >= 0 ? cur + s : s + NBSP + cur);
}
/** Сумма для поля ввода: без разделителей тысяч, с выбранным знаком копеек. */
function toInput(k) {
  const a = Math.abs(k), c = a % 100;
  return (k < 0 ? '-' : '') + Math.floor(a / 100) + (c ? NUMFMTS[state.settings.numFmt].d + pad(c) : '');
}
/** Понимает и запятую, и точку: «1 234,56», «1,234.56», «349.9». Возвращает копейки или null. */
function parseAmount(str, allowNeg) {
  let s = String(str == null ? '' : str).trim().replace(/[\s '’]/g, ''), neg = false;
  if (/^[-−]/.test(s)) { neg = true; s = s.slice(1); }
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) {
    const dec = Math.max(lc, ld);
    s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
  } else if (lc >= 0 || ld >= 0) {
    const ch = lc >= 0 ? ',' : '.', parts = s.split(ch), f = NUMFMTS[state.settings.numFmt];
    const thousands = parts.length > 2 || (ch === f.g && parts[1].length === 3 && parts[0] !== '0' && parts[0] !== '');
    s = thousands ? parts.join('') : parts[0] + '.' + parts[1];
  }
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null;
  const n = Math.round(Number(s) * 100);
  if (!isFinite(n) || n > 1e13) return null;
  if (neg && !allowNeg) return null;
  return neg ? -n : n;
}

/* ---------- чеки (фото хранятся отдельно, в IndexedDB) ---------- */
const files = {
  db: null, name: '',
  open(name) {
    name = name || DB_NAME;
    if (files.db && files.name === name) return Promise.resolve();
    if (files.db) { try { files.db.close(); } catch (e) { /* и так закрыта */ } files.db = null; }
    return new Promise(res => {
      try {
        const r = indexedDB.open(name, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('receipts');
        r.onsuccess = () => { files.db = r.result; files.name = name; res(); };
        r.onerror = () => res();
      } catch (e) { res(); }
    });
  },
  run(mode, fn) {
    return new Promise(res => {
      if (!files.db) return res(null);
      try {
        const tx = files.db.transaction('receipts', mode), rq = fn(tx.objectStore('receipts'));
        tx.oncomplete = () => res(rq ? rq.result : null);
        tx.onerror = tx.onabort = () => res(null);
      } catch (e) { res(null); }
    });
  },
  put(id, data) { return files.run('readwrite', s => s.put(data, id)); },
  get(id) { return files.run('readonly', s => s.get(id)); },
  del(id) { return files.run('readwrite', s => s.delete(id)); },
  keys() { return files.run('readonly', s => s.getAllKeys()).then(k => k || []); },
  clear() { return files.run('readwrite', s => s.clear()); }
};
const DATA_RE = /^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/=]*$/;
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Уменьшает фото до разумного размера и возвращает data-URL. */
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}
/** Чек из хранилища: с паролем фото лежат зашифрованными. */
async function rget(id) {
  const v = await files.get(id);
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (!dek || !v.iv || !v.ct) return null;
  try { return utf8d.decode(await aesDec(dek, v.iv, v.ct)); } catch (e) { return null; }
}
async function rput(id, data) {
  if (!dek) return files.put(id, data);
  const e = await aesEnc(dek, utf8.encode(data));
  return files.put(id, { iv: e.iv, ct: e.ct });
}
/** Все файлы, на которые ссылается база: чеки операций и вложения записей (включая корзины). */
function usedFiles(st) {
  const u = {};
  st.tx.concat(st.trash).forEach(t => t.receipts.forEach(r => { u[r] = 1; }));
  st.logins.concat(st.pwTrash, st.people, st.peopleTrash).forEach(x => x.files.forEach(f => { u[f.id] = 1; }));
  st.people.concat(st.peopleTrash).forEach(p => { if (p.photo) u[p.photo] = 1; });
  (st.docs || []).forEach(d => { u[d.id] = 1; if (d.thumb) u[d.thumb] = 1; });
  return Object.keys(u);
}
const pendingFiles = {}; // вложения из ещё не сохранённой формы
/* ---------- вложения: до 1 ГБ, хранятся кусками, сырые байты шифруются без base64 ---------- */
const CHUNK = 4 * 1048576;           // размер куска открытого текста
const INLINE_MAX = 2 * 1048576;      // мелкие файлы лежат одним data-URL, как раньше
function dataUrlToBlob(u) {
  const m = /^data:([^;]*);base64,(.*)$/.exec(u || '');
  if (!m) return null;
  try { return new Blob([unb64(m[2])], { type: m[1] || 'application/octet-stream' }); } catch (e) { return null; }
}
/** Кладёт файл в хранилище. Крупный — кусками (каждый кусок шифруется отдельно). onProgress(0..1). */
async function putAttachment(id, file, onProgress) {
  if (file.size <= INLINE_MAX) {
    const url = await readDataUrl(file);
    if (!DATA_RE.test(url)) throw new Error('read');
    await rput(id, url);
    if (onProgress) onProgress(1);
    return;
  }
  if (!dek) { await files.put(id, file); if (onProgress) onProgress(1); return; } // без пароля — целым Blob
  const n = Math.max(1, Math.ceil(file.size / CHUNK));
  for (let i = 0; i < n; i++) {
    const buf = new Uint8Array(await file.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer());
    const e = await aesEnc(dek, buf);
    await files.put(id + '#' + i, { iv: e.iv, ct: e.ct });
    if (onProgress) onProgress((i + 1) / n);
  }
  await files.put(id, { v: 2, n, mime: file.type || 'application/octet-stream' });
}
/** Возвращает вложение как Blob, собирая и расшифровывая куски. Понимает все форматы хранения. */
async function getAttachment(id) {
  const head = await files.get(id);
  if (head == null) return null;
  if (head instanceof Blob) return head;
  if (typeof head === 'string') return dataUrlToBlob(head);
  if (head.v === 2) {
    if (!dek) return null;
    const parts = [];
    for (let i = 0; i < head.n; i++) {
      const c = await files.get(id + '#' + i);
      if (!c || !c.iv) return null;
      try { parts.push(await aesDec(dek, c.iv, c.ct)); } catch (e) { return null; }
    }
    return new Blob(parts, { type: head.mime || 'application/octet-stream' });
  }
  if (head.iv && head.ct) { if (!dek) return null; try { return dataUrlToBlob(utf8d.decode(await aesDec(dek, head.iv, head.ct))); } catch (e) { return null; } }
  return null;
}
async function delAttachment(id) {
  const head = await files.get(id);
  await files.del(id);
  if (head && head.v === 2) for (let i = 0; i < head.n; i++) await files.del(id + '#' + i);
}
/** Удаляет файлы, на которые больше никто не ссылается (куски привязаны к своему id через «#»). */
async function cleanReceipts() {
  const used = Object.assign({}, pendingFiles);
  usedFiles(state).forEach(r => { used[r] = 1; });
  const d = loadDraft();
  if (d) (d.receipts || []).forEach(r => { used[r] = 1; });
  (await files.keys()).forEach(k => { if (!used[String(k).replace(/#\d+$/, '')]) files.del(k); });
}

/* ---------- черновик новой операции ---------- */
let draftCache = null;
/** Читает черновик из хранилища (с паролем он зашифрован). Вызывается при входе. */
async function loadDraftStore() {
  draftCache = null;
  try {
    const d = JSON.parse(localStorage.getItem(aDraft()) || 'null');
    if (d && d.enc) { if (dek) draftCache = JSON.parse(utf8d.decode(await aesDec(dek, unb64(d.iv), unb64(d.ct)))); }
    else if (d && !dek) draftCache = d;
  } catch (e) { draftCache = null; }
}
function loadDraft() {
  const d = draftCache;
  if (!d || typeof d !== 'object') return null;
  if (!String(d.amountStr || '').trim() && !String(d.note || '').trim() && !(d.receipts || []).length) return null;
  return clone(d);
}
let draftSeq = 0;
function saveDraft(f) {
  draftCache = clone(f);
  const json = JSON.stringify(draftCache), seq = ++draftSeq;
  try {
    if (!dek) { localStorage.setItem(aDraft(), json); return; }
    aesEnc(dek, utf8.encode(json)).then(e => {
      if (seq === draftSeq) localStorage.setItem(aDraft(), JSON.stringify({ enc: 1, iv: b64(e.iv), ct: b64(e.ct) }));
    }).catch(() => { /* не страшно */ });
  } catch (e) { /* не страшно */ }
}
function clearDraft() { draftCache = null; draftSeq++; try { localStorage.removeItem(aDraft()); } catch (e) { /* не страшно */ } }

/* ---------- SHA-256: нужен только чтобы открыть замок старой версии ---------- */
function sha256(bytes) {
  const K = sha256.K || (sha256.K = (() => {
    const k = [], isP = n => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
    for (let n = 2; k.length < 64; n++) if (isP(n)) k.push((Math.cbrt(n) % 1) * 4294967296 | 0);
    return k;
  })());
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = bytes.length, total = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(total), w = new Int32Array(64);
  m.set(bytes); m[l] = 0x80;
  const bits = l * 8;
  m[total - 4] = bits >>> 24; m[total - 3] = bits >>> 16; m[total - 2] = bits >>> 8; m[total - 1] = bits;
  m[total - 5] = Math.floor(l / 536870912);
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  const out = new Uint8Array(32);
  H.forEach((x, i) => { out[i * 4] = x >>> 24; out[i * 4 + 1] = x >>> 16; out[i * 4 + 2] = x >>> 8; out[i * 4 + 3] = x; });
  return out;
}
const hex = b => Array.prototype.map.call(b, x => (x < 16 ? '0' : '') + x.toString(16)).join('');
function randomHex(n) {
  const b = new Uint8Array(n);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < n; i++) b[i] = Math.random() * 256;
  return hex(b);
}
/** Хеш пароля: соль + многократное SHA-256, чтобы пароль нельзя было быстро подобрать. */
function passHash(password, salt) {
  const enc = new TextEncoder(), s = enc.encode(salt);
  let h = sha256(enc.encode(salt + ':' + password));
  const buf = new Uint8Array(32 + s.length);
  buf.set(s, 32);
  for (let i = 0; i < 20000; i++) { buf.set(h, 0); h = sha256(buf); }
  return hex(h);
}
