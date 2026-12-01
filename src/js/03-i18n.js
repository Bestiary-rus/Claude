/* ---------- языки интерфейса ----------
   Русский — основной. Для других языков строки берутся из словаря; чего нет — остаётся по-русски.
   Перевод применяется к уже отрисованному экрану, поэтому не нужно трогать весь код. */
const LANGS = { ru: 'Русский', en: 'English', uk: 'Українська', es: 'Español', de: 'Deutsch', fr: 'Français', tr: 'Türkçe', uz: 'Oʻzbekcha', kk: 'Қазақша' };
const LANG_KEY = 'my-safe-lang';
function curLang() { try { const l = localStorage.getItem(LANG_KEY); return LANGS[l] ? l : 'ru'; } catch (e) { return 'ru'; } }
function setLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* не страшно */ } }
/* Базовый словарь (интерфейсные надписи). Пополняется; чего нет — показывается по-русски. */
const DICT = {
  en: {
    'Главная': 'Home', 'Операции': 'Operations', 'Пароли': 'Passwords', 'Люди': 'People', 'Ещё': 'More',
    'Сохранить': 'Save', 'Удалить': 'Delete', 'Закрыть': 'Close', 'Отмена': 'Cancel', 'Готово': 'Done', 'Назад': 'Back', 'Вернуть': 'Restore', 'Открыть': 'Open', 'Выбрать': 'Choose', 'Выбор': 'Choose',
    'Настройки': 'Settings', 'О приложении': 'About', 'История версий': 'What’s new', 'Календарь': 'Calendar', 'Планы': 'Plans', 'Цели': 'Goals', 'Долги': 'Debts', 'Подписки': 'Subscriptions',
    'Аналитика': 'Analytics', 'Прогноз': 'Forecast', 'Мои карты': 'My cards', 'Профили': 'Profiles', 'Журнал входов': 'Sign-in log', 'Корзина': 'Trash', 'Облако': 'Cloud',
    'Тема оформления': 'Theme', 'Суммы': 'Amounts', 'Главный экран': 'Home screen', 'Валюта': 'Currency', 'Язык': 'Language', 'Язык / Language': 'Language',
    'Пароль и шифрование': 'Password & encryption', 'Данные': 'Data', 'Сохранить копию': 'Save backup', 'Восстановить из копии': 'Restore from backup',
    'Всего на счетах': 'Total balance', 'Доходы за месяц': 'Income this month', 'Расходы за месяц': 'Spending this month', 'Расход': 'Expense', 'Доход': 'Income', 'Перевод': 'Transfer',
    'Новая операция': 'New transaction', 'Новая запись': 'New entry', 'Новый человек': 'New person', 'Новая папка': 'New folder', 'Памятная дата': 'Reminder date',
    'Название': 'Name', 'Заметка': 'Note', 'Сумма': 'Amount', 'Дата': 'Date', 'Повтор': 'Repeat', 'Категория': 'Category', 'Счёт': 'Account', 'Тип': 'Type',
    'Поставить пароль': 'Set password', 'Сменить пароль': 'Change password', 'Убрать пароль': 'Remove password', 'Войти': 'Unlock', 'Пароль': 'Password',
    'Напоминания': 'Reminders', 'Скрытый сейф': 'Hidden vault', 'Автозаполнение паролей': 'Password autofill',
    'Предложить идею или сообщить об ошибке': 'Send feedback or report a bug', 'Политика конфиденциальности': 'Privacy Policy', 'Условия использования': 'Terms of Use',
    'Отправить': 'Send', 'Скопировать': 'Copy', 'Принять и продолжить': 'Accept and continue', 'Я прочитал и согласен с условиями': 'I have read and agree to the terms',
    'Сейф для денег, паролей и людей': 'A vault for money, passwords and people',
    'Всего на счетах': 'Total balance', 'В моей копилке': 'In my piggy bank', 'Получил за месяц': 'Received this month', 'Потратил за месяц': 'Spent this month',
    'Сводка': 'Summary', 'Ближайшие платежи': 'Upcoming payments', 'Последние операции': 'Recent transactions', 'Расходы': 'Expenses', 'Доходы': 'Income',
    'Расходы и доходы по категориям': 'Spending and income by category', 'Расходы по меткам': 'Spending by tag', 'Плитки разделов': 'Section tiles',
    'Счета': 'Accounts', 'Наличные': 'Cash', 'Карта': 'Card', 'Дебетовая карта': 'Debit card', 'Кредитная карта': 'Credit card', 'Банковский счёт': 'Bank account',
    'Накопления / вклад': 'Savings / deposit', 'Электронный кошелёк': 'E-wallet', 'Графики и прогноз': 'Charts and forecast',
    'Кредиты и вклады': 'Loans and deposits', 'Капитал': 'Net worth', 'Раздел счёта': 'Split the bill', 'Достижения': 'Achievements', 'Достижения и челленджи': 'Achievements & challenges',
    'Категории и лимиты': 'Categories and limits', 'Метки': 'Tags', 'Отчёт за месяц': 'Monthly report', 'Что будет, если…': 'What if…',
    'Темы, главный экран, формат сумм, пароль, копии': 'Themes, home screen, number format, password, backups',
    'Обратная связь': 'Feedback', 'Предложить идею или сообщить об ошибке': 'Send feedback or report a bug', 'Написать автору': 'Write to the author',
    'Темы, главный экран, формат сумм, пароль, копии': 'Themes, home, format, password, backups',
    'Дни рождения, праздники, памятные даты, напоминания': 'Birthdays, holidays, reminders', 'Запланированные и повторяющиеся операции': 'Planned and recurring transactions',
    'Логины, пароли, коды 2FA, заметки': 'Logins, passwords, 2FA codes, notes', 'Личная база знакомых: контакты, увлечения, подарки, встречи': 'Personal address book: contacts, interests, gifts, meetings',
    'На что копим': 'What you save for', 'Кому должен я и кто должен мне': 'Who owes whom', 'Что списывается регулярно': 'Recurring charges',
    'Бонусные со штрихкодом и банковские под паролем': 'Loyalty cards and bank cards', 'Личный, семейный, детский — отдельные бюджеты': 'Personal, family, kids — separate budgets',
    'Когда и с какого устройства открывали базу': 'When and from which device the vault was opened', 'Удалённые операции за 30 дней': 'Deleted items for 30 days',
    'Графики, диаграммы, отчёт по категориям': 'Charts, diagrams, category report', 'Сколько денег будет через 1–6 месяцев': 'Balance forecast for 1–6 months',
    'Калькулятор целей, подписок, экономии, кредита': 'Calculator for goals, subscriptions, savings, loans', 'Что менялось по версиям': 'Changes by version',
    'Новая операция': 'New transaction', 'Сохранить копию': 'Save backup', 'Восстановить из копии': 'Restore from backup', 'Выгрузить в Excel (CSV)': 'Export to Excel (CSV)', 'Выгрузить в JSON': 'Export to JSON',
    'Тема оформления': 'Theme', 'Суммы': 'Amounts', 'Главный экран': 'Home screen', 'Что показывать и в каком порядке.': 'What to show and in what order.',
    'О программе и поддержка': 'About and support', 'Разделители': 'Separators', 'Копейки': 'Cents',
    'Операция добавлена': 'Transaction added', 'Данные восстановлены': 'Data restored', 'Готово': 'Done', 'Сегодня': 'Today', 'Вчера': 'Yesterday', 'Завтра': 'Tomorrow',
    'Избранное': 'Favorites', 'Заметки': 'Notes', 'Документ': 'Document', 'Код подтверждения (2FA)': 'Verification code (2FA)', 'Логин': 'Login',
    'Напоминать связаться': 'Remind to get in touch', 'Ближайшие события': 'Upcoming events', 'Все': 'All', 'Изменить': 'Edit', 'Поделиться': 'Share',
    'Пора связаться': 'Time to reach out', 'Дни рождения и даты': 'Birthdays and dates', 'Расходов в этом месяце пока нет': 'No expenses this month yet', 'Доходов в этом месяце пока нет': 'No income this month yet', 'Что нового': 'What\u2019s new', 'Подробнее': 'Details',
    'Добро пожаловать': 'Welcome', 'Идея': 'Idea', 'Ошибка': 'Bug', 'Другое': 'Other', 'Поиск': 'Search'
  },
  uk: { 'Главная': 'Головна', 'Операции': 'Операції', 'Пароли': 'Паролі', 'Люди': 'Люди', 'Ещё': 'Ще', 'Сохранить': 'Зберегти', 'Удалить': 'Видалити', 'Закрыть': 'Закрити', 'Отмена': 'Скасувати', 'Назад': 'Назад', 'Настройки': 'Налаштування', 'Календарь': 'Календар', 'Валюта': 'Валюта', 'Язык': 'Мова', 'Язык / Language': 'Мова', 'Принять и продолжить': 'Прийняти та продовжити', 'Политика конфиденциальности': 'Політика конфіденційності', 'Условия использования': 'Умови використання' },
  es: { 'Главная': 'Inicio', 'Операции': 'Operaciones', 'Пароли': 'Contraseñas', 'Люди': 'Personas', 'Ещё': 'Más', 'Сохранить': 'Guardar', 'Удалить': 'Eliminar', 'Закрыть': 'Cerrar', 'Отмена': 'Cancelar', 'Назад': 'Atrás', 'Настройки': 'Ajustes', 'Календарь': 'Calendario', 'Язык': 'Idioma', 'Язык / Language': 'Idioma', 'Принять и продолжить': 'Aceptar y continuar', 'Политика конфиденциальности': 'Política de privacidad', 'Условия использования': 'Términos de uso' },
  de: { 'Главная': 'Start', 'Операции': 'Buchungen', 'Пароли': 'Passwörter', 'Люди': 'Personen', 'Ещё': 'Mehr', 'Сохранить': 'Speichern', 'Удалить': 'Löschen', 'Закрыть': 'Schließen', 'Отмена': 'Abbrechen', 'Назад': 'Zurück', 'Настройки': 'Einstellungen', 'Календарь': 'Kalender', 'Язык': 'Sprache', 'Язык / Language': 'Sprache', 'Принять и продолжить': 'Annehmen und fortfahren', 'Политика конфиденциальности': 'Datenschutz', 'Условия использования': 'Nutzungsbedingungen' },
  fr: { 'Главная': 'Accueil', 'Операции': 'Opérations', 'Пароли': 'Mots de passe', 'Люди': 'Personnes', 'Ещё': 'Plus', 'Сохранить': 'Enregistrer', 'Удалить': 'Supprimer', 'Закрыть': 'Fermer', 'Отмена': 'Annuler', 'Назад': 'Retour', 'Настройки': 'Réglages', 'Календарь': 'Calendrier', 'Язык': 'Langue', 'Язык / Language': 'Langue', 'Принять и продолжить': 'Accepter et continuer', 'Политика конфиденциальности': 'Confidentialité', 'Условия использования': 'Conditions d’utilisation' },
  tr: { 'Главная': 'Ana sayfa', 'Операции': 'İşlemler', 'Пароли': 'Parolalar', 'Люди': 'Kişiler', 'Ещё': 'Daha', 'Сохранить': 'Kaydet', 'Удалить': 'Sil', 'Закрыть': 'Kapat', 'Отмена': 'İptal', 'Назад': 'Geri', 'Настройки': 'Ayarlar', 'Календарь': 'Takvim', 'Язык': 'Dil', 'Язык / Language': 'Dil', 'Принять и продолжить': 'Kabul et ve devam et', 'Политика конфиденциальности': 'Gizlilik Politikası', 'Условия использования': 'Kullanım Şartları' },
  uz: { 'Главная': 'Bosh sahifa', 'Операции': 'Amallar', 'Пароли': 'Parollar', 'Люди': 'Odamlar', 'Ещё': 'Yana', 'Сохранить': 'Saqlash', 'Удалить': 'Oʻchirish', 'Закрыть': 'Yopish', 'Отмена': 'Bekor qilish', 'Назад': 'Orqaga', 'Настройки': 'Sozlamalar', 'Календарь': 'Taqvim', 'Язык': 'Til', 'Язык / Language': 'Til', 'Принять и продолжить': 'Qabul qilish va davom etish', 'Политика конфиденциальности': 'Maxfiylik siyosati', 'Условия использования': 'Foydalanish shartlari' },
  kk: { 'Главная': 'Басты бет', 'Операции': 'Операциялар', 'Пароли': 'Құпиясөздер', 'Люди': 'Адамдар', 'Ещё': 'Тағы', 'Сохранить': 'Сақтау', 'Удалить': 'Жою', 'Закрыть': 'Жабу', 'Отмена': 'Бас тарту', 'Назад': 'Артқа', 'Настройки': 'Баптаулар', 'Календарь': 'Күнтізбе', 'Язык': 'Тіл', 'Язык / Language': 'Тіл', 'Принять и продолжить': 'Қабылдап, жалғастыру', 'Политика конфиденциальности': 'Құпиялылық саясаты', 'Условия использования': 'Пайдалану шарттары' }
};
/** Перевод одной надписи на текущий язык (нет перевода — по-русски). */
function tr(s) {
  const l = curLang();
  if (l === 'ru' || s == null) return s;
  const d = DICT[l];
  return d && d[s] != null ? d[s] : s;
}
/** Применяет перевод к уже построенному узлу: текст, placeholder, aria-label, title. */
function i18nApply(root) {
  if (!root || curLang() === 'ru') return;
  try {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(n => { const raw = n.nodeValue, k = raw.trim(); if (k) { const v = tr(k); if (v !== k) n.nodeValue = raw.replace(k, v); } });
    root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(e => ['placeholder', 'aria-label', 'title'].forEach(a => {
      const t = e.getAttribute(a); if (t) { const v = tr(t.trim()); if (v !== t.trim()) e.setAttribute(a, v); }
    }));
  } catch (e) { /* перевод не критичен */ }
}
/** Перерисовывает интерфейс под текущий язык. */
function applyLang() {
  try { document.querySelectorAll('#nav [data-go] span + *, #nav [data-go]').forEach(() => {}); } catch (e) { /* ignore */ }
  if (typeof render === 'function') render();
  const nav = document.getElementById('nav'); if (nav) i18nApply(nav);
}
