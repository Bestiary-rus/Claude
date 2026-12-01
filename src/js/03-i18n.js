/* ---------- языки интерфейса ----------
   Русский — основной. Другие языки добавляются ТОЛЬКО полностью переведёнными.
   Перевод применяется к уже отрисованному экрану и обратим: у каждого изменённого узла
   хранится исходный русский текст, поэтому при возврате на русский всё восстанавливается. */
const LANGS = { ru: 'Русский' };
const LANG_KEY = 'my-safe-lang';
function curLang() { try { const l = localStorage.getItem(LANG_KEY); return LANGS[l] ? l : 'ru'; } catch (e) { return 'ru'; } }
function setLang(l) { try { if (LANGS[l]) localStorage.setItem(LANG_KEY, l); else localStorage.removeItem(LANG_KEY); } catch (e) { /* не страшно */ } }
/** Если сохранён недоступный язык (например, удалённый) — убираем, чтобы интерфейс был русским. */
function cleanLang() { try { const l = localStorage.getItem(LANG_KEY); if (l && !LANGS[l]) localStorage.removeItem(LANG_KEY); } catch (e) { /* не страшно */ } }
const DICT = {};
function tr(s) {
  const l = curLang();
  if (l === 'ru' || s == null) return s;
  const d = DICT[l];
  return d && d[s] != null ? d[s] : s;
}
/** Переводит узел на текущий язык; на русском — восстанавливает исходный текст. Обратимо. */
function i18nApply(root) {
  if (!root) return;
  const lang = curLang(), d = DICT[lang];
  try {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(n => {
      const orig = n.__ru != null ? n.__ru : n.nodeValue, k = orig.trim();
      if (!k) return;
      const v = (lang !== 'ru' && d && d[k] != null) ? orig.replace(k, d[k]) : orig;
      if (lang !== 'ru' && d && d[k] != null && n.__ru == null) n.__ru = n.nodeValue;
      if (n.nodeValue !== v) n.nodeValue = v;
    });
    root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(e => ['placeholder', 'aria-label', 'title'].forEach(a => {
      const key = '__ru_' + a, stored = e.getAttribute(key), cur = e.getAttribute(a);
      if (cur == null && stored == null) return;
      const orig = stored != null ? stored : cur, k = (orig || '').trim();
      const v = (lang !== 'ru' && d && d[k] != null) ? orig.replace(k, d[k]) : orig;
      if (lang !== 'ru' && d && d[k] != null && stored == null) e.setAttribute(key, cur == null ? '' : cur);
      if (v != null && e.getAttribute(a) !== v) e.setAttribute(a, v);
    }));
  } catch (e) { /* перевод не критичен */ }
}
/** Переключение языка: перерисовываем экран и переводим статичные части (меню, экран блокировки). */
function applyLang() {
  if (typeof render === 'function') render();
  i18nApply(document.getElementById('nav'));
  i18nApply(document.getElementById('lock'));
}
