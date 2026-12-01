/* ---------- языки интерфейса ----------
   Русский — основной. Для других языков строки берутся из словаря; чего нет — остаётся по-русски.
   Перевод применяется к уже отрисованному экрану, поэтому не нужно трогать весь код. */
const LANGS = { ru: 'Русский' }; // другие языки добавляются только полностью переведёнными
const LANG_KEY = 'my-safe-lang';
function curLang() { try { const l = localStorage.getItem(LANG_KEY); return LANGS[l] ? l : 'ru'; } catch (e) { return 'ru'; } }
function setLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* не страшно */ } }
/* Базовый словарь (интерфейсные надписи). Пополняется; чего нет — показывается по-русски. */
const DICT = {};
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
