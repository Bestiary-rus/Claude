/* ---------- согласие, политика, условия, обратная связь ---------- */
const CONSENT_KEY = 'my-safe-consent', CONSENT_VER = '1';
function consented() { try { return localStorage.getItem(CONSENT_KEY) === CONSENT_VER; } catch (e) { return true; } }
function markConsent() { try { localStorage.setItem(CONSENT_KEY, CONSENT_VER); } catch (e) { /* не страшно */ } }

/* Тексты документов (приложение только на русском). */
const LEGAL = {
  privacy: {
    title: 'Политика конфиденциальности',
    ru: [
      ['Коротко', APP_NAME + ' не собирает ваши данные и не отправляет их в интернет. Всё хранится только на вашем устройстве и в копиях, которые вы сами сохраните (например, на флешке). У приложения нет сервера, автор не получает и не видит ваши записи.'],
      ['Какие данные и где', 'Операции, счета, пароли, документы, карты, люди, события, файлы и настройки хранятся локально на устройстве. Копия базы сохраняется в файл только по вашей кнопке и туда, куда вы сами укажете (флешка, папка на компьютере). Если стоит мастер-пароль, копия зашифрована им.'],
      ['Шифрование', 'Если вы поставите мастер-пароль, база шифруется AES-256; ключ закрывается вашим паролем. Пароль нигде не сохраняется и не передаётся. Автор не может восстановить ваши данные или пароль.'],
      ['Выход в сеть', 'Приложение не выходит в интернет: ни облака, ни серверов, ни проверок по сети. Единственное исключение — значки сайтов в паролях: по адресу сайта (например, vk.com) картинка берётся у сервиса значков Яндекса, туда не уходит ничего, кроме этого адреса; значки выключаются в настройках, и тогда приложение совсем не выходит в сеть. Все остальные запросы в сеть приложение блокирует само (и на Android, и в версии для Windows). Рекламы, аналитики и трекеров нет. Ссылки на сайты (например, у записи пароля) открываются во внешнем браузере только по вашему нажатию.'],
      ['Разрешения (Android)', 'Интернет не запрашивается. Отпечаток — для входа. Уведомления — для напоминаний о датах и сроках годности. Камера/файлы — чтобы прикрепить фото и сканы, считать QR-код (2FA, чек, квитанция ЖКХ). Все разрешения используются только по вашему действию.'],
      ['Камера и QR-коды', 'Кадры с камеры обрабатываются прямо на устройстве и никуда не отправляются. Данные чека и квитанции читаются из самого QR-кода, а у PDF-чека — из текста файла: приложение не обращается ни в налоговую, ни в банк, ни к поставщикам услуг.'],
      ['Фото незваного гостя', 'Выключено, пока вы сами не включите его в настройках безопасности. Тогда после нескольких неверных паролей фронтальная камера делает снимок без вашего нажатия. Снимок шифруется сразу, хранится только на этом устройстве (последние 10), в копию базы не попадает; посмотреть и удалить его можно только после входа вашим паролем.'],
      ['Медкарта на экране входа', 'Выключено, пока вы сами не отметите у медкарты «Показывать на экране входа». Тогда эта карта (имя, дата рождения, группа крови, аллергии, болезни, лекарства, полис ОМС, кому звонить) хранится на устройстве отдельной незашифрованной копией — чтобы врач или спасатель прочитал её без пароля. Остальные данные остаются зашифрованными. Копия хранится только на этом устройстве и удаляется, когда вы снимаете отметку или стираете данные.'],
      ['Дети', 'Приложение не предназначено для детей младше 13 лет без согласия родителей.'],
      ['Изменения', 'Политика может обновляться; дата и версия указываются в приложении.'],
      ['Контакт', 'Автор: Wandemin (Wandemin Company). Адрес для связи будет добавлен позже; пока — через кнопку «Предложить идею» в настройках.']
    ]
  },
  terms: {
    title: 'Условия использования',
    ru: [
      ['Принятие', 'Устанавливая и используя ' + APP_NAME + ', вы соглашаетесь с этими условиями и с Политикой конфиденциальности.'],
      ['Что это', APP_NAME + ' — личное приложение для учёта денег, хранения паролей и заметок о людях. Оно работает на вашем устройстве без интернета.'],
      ['Ваша ответственность', 'Вы отвечаете за свой мастер-пароль и за резервные копии. Если вы забудете мастер-пароль, восстановить зашифрованные данные будет невозможно. Регулярно сохраняйте копию базы на флешку (☰ → «Копия базы»).'],
      ['Без гарантий', 'Приложение предоставляется «как есть», без гарантий. Автор не несёт ответственности за утрату данных, упущенную выгоду или иной ущерб в пределах, допустимых законом.'],
      ['Допустимое использование', 'Не используйте приложение для незаконных целей и не храните чужие данные без права на это.'],
      ['Безопасность', 'Приложение использует стандартные методы шифрования, но не проходило независимый аудит безопасности. Оценивайте риски сами.'],
      ['Изменения', 'Условия могут меняться; продолжая пользоваться приложением, вы принимаете новую версию.']
    ]
  }
};
function legalDoc(kind) {
  const L = LEGAL[kind];
  return { title: L.title, sections: L.ru };
}
function legalScreen(kind) {
  return view => {
    const doc = legalDoc(kind);
    view.appendChild(header(doc.title));
    const c = el('div', { class: 'card' });
    doc.sections.forEach(sec => { c.appendChild(el('h2', { style: 'margin-top:12px' }, sec[0])); c.appendChild(el('p', { style: 'margin:4px 0 0;white-space:pre-wrap' }, sec[1])); });
    view.appendChild(c);
    view.appendChild(el('p', { class: 'muted', style: 'font-size:13px;text-align:center' }, APP_NAME + ' ' + APP_VERSION + ' · ' + APP_DATE));
  };
}
screens.privacy = legalScreen('privacy');
screens.terms = legalScreen('terms');

/* ---------- экран согласия перед использованием ---------- */
function showConsent(done) {
  const box = el('div', { class: 'consent' });
  const lang = selectOf(Object.keys(LANGS).map(k => [k, LANGS[k]]), curLang(), v => { setLang(v); document.querySelector('.consent').remove(); showConsent(done); }, 'Язык / Language');
  const cb = el('input', { type: 'checkbox' });
  const ok = el('button', { class: 'primary', style: 'width:100%', disabled: true, onclick: () => { markConsent(); box.remove(); done(); } }, tr('Принять и продолжить'));
  cb.onchange = () => { ok.disabled = !cb.checked; };
  const openDoc = kind => {
    const doc = legalDoc(kind);
    const v = el('div', { class: 'viewer', style: 'background:var(--bg);color:var(--text);overflow:auto;padding:16px;z-index:80' },
      el('h1', { style: 'margin:6px 0 10px' }, doc.title),
      doc.sections.map(s => el('div', null, el('h2', { style: 'margin:12px 0 2px' }, s[0]), el('p', { style: 'margin:0;white-space:pre-wrap' }, s[1]))),
      el('button', { class: 'primary', style: 'width:100%;margin-top:14px', onclick: () => v.remove() }, tr('Закрыть')));
    document.body.appendChild(v);
  };
  box.appendChild(el('div', { class: 'cbox' },
    el('div', { style: 'font-size:48px;text-align:center' }, '🛡️'),
    el('h1', { style: 'text-align:center;margin:6px 0' }, APP_NAME),
    el('p', { class: 'muted', style: 'text-align:center;margin:0 0 14px' }, APP_TAGLINE),
    Object.keys(LANGS).length > 1 ? el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Язык / Language'), lang) : null,
    el('p', { style: 'margin:10px 0 0' }, tr('Добро пожаловать') + '! ' + APP_NAME + ' работает без интернета и хранит ваши данные только на устройстве. У приложения нет сервера, автор ничего о вас не собирает.'),
    el('div', { class: 'row', style: 'margin:12px 0;flex-wrap:wrap' },
      el('button', { onclick: () => openDoc('privacy') }, '📄 ' + tr('Политика конфиденциальности')),
      el('button', { onclick: () => openDoc('terms') }, '📄 ' + tr('Условия использования'))),
    el('label', { class: 'row', style: 'margin:8px 0 14px;align-items:flex-start' }, cb, el('span', null, tr('Я прочитал и согласен с условиями'))),
    ok));
  document.body.appendChild(box);
  i18nApply(box);
}

/* ---------- обратная связь автору ---------- */
screens.feedback = view => {
  view.appendChild(header(tr('Предложить идею или сообщить об ошибке')));
  const f = { kind: 'idea' };
  const text = el('textarea', { rows: 6, maxLength: 4000, placeholder: curLang() === 'ru' ? 'Опишите идею или проблему как можно подробнее' : 'Describe your idea or the problem in detail' });
  const subj = () => '[' + APP_NAME + ' ' + APP_VERSION + '] ' + ({ idea: 'Идея', bug: 'Ошибка', other: 'Сообщение' }[f.kind]);
  const body = () => text.value + '\n\n—\n' + APP_NAME + ' ' + APP_VERSION + ', ' + (onDesktop ? 'приложение для ПК' : bridge ? 'приложение' : 'браузер') + ', ' + (navigator.language || '');
  const card = el('div', { class: 'card' },
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, tr('Тип')), seg([{ value: 'idea', label: '💡 ' + tr('Идея') }, { value: 'bug', label: '🐞 ' + tr('Ошибка') }, { value: 'other', label: '✉️ ' + tr('Другое') }], f.kind, v => { f.kind = v; })),
    field(tr('Сообщение'), text));
  if (AUTHOR_EMAIL) {
    card.appendChild(el('button', { class: 'primary', style: 'width:100%', onclick: () => {
      if (!text.value.trim()) { toast(curLang() === 'ru' ? 'Напишите сообщение' : 'Write a message'); return; }
      location.href = 'mailto:' + AUTHOR_EMAIL + '?subject=' + encodeURIComponent(subj()) + '&body=' + encodeURIComponent(body());
    } }, '✉️ ' + tr('Отправить') + ' автору'));
  } else {
    card.appendChild(el('div', { class: 'banner' }, el('div', { class: 'grow' }, el('b', null, curLang() === 'ru' ? 'Почта автора пока не указана' : 'Author’s email not set yet'),
      el('div', { class: 'muted', style: 'font-size:13px' }, curLang() === 'ru' ? 'Автор добавит адрес для писем в одном из обновлений. Пока можно скопировать текст и отправить удобным способом.' : 'The author will add a contact address in a future update. For now, copy the text and send it any way you like.'))));
    card.appendChild(el('button', { class: 'primary', style: 'width:100%', onclick: () => { if (!text.value.trim()) { toast(curLang() === 'ru' ? 'Напишите сообщение' : 'Write a message'); return; } copyText(subj() + '\n\n' + body(), tr('Сообщение')); } }, '📋 ' + tr('Скопировать')));
  }
  view.appendChild(card);
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, curLang() === 'ru' ? 'Спасибо, что помогаете делать ' + APP_NAME + ' лучше!' : 'Thanks for helping make ' + APP_NAME + ' better!'));
};

/* ---------- выбор языка ---------- */
function langCard() {
  if (Object.keys(LANGS).length < 2) {
    return el('div', { class: 'card' }, el('h2', null, 'Язык / Language'),
      el('p', { class: 'muted', style: 'margin:0' }, 'Сейчас интерфейс только на русском. Другие языки будут добавлены полностью переведёнными.'));
  }
  return el('div', { class: 'card' }, el('h2', null, 'Язык / Language'),
    field('', selectOf(Object.keys(LANGS).map(k => [k, LANGS[k]]), curLang(), v => { setLang(v); applyLang(); })),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'Русский — основной язык.'));
}
