/* ---------- запуск ---------- */
document.querySelectorAll('#nav [data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go, true)));
/** Кнопка ＋ добавляет то, что относится к открытому экрану: запись в паролях, человека в людях, иначе операцию. */
$('navAdd').addEventListener('click', () => {
  const scr = navStack[navStack.length - 1];
  if (['vault', 'pwhealth', 'pwtrash'].indexOf(scr) >= 0) newLogin();
  else if (['people', 'person', 'pdates', 'ptrash'].indexOf(scr) >= 0) openPersonForm();
  else if (['calendar', 'remind'].indexOf(scr) >= 0) calEventForm(todayStr());
  else openTxForm();
});
cleanLang();
try { document.title = APP_NAME; } catch (e) { /* ignore */ }
applyTheme();
function startApp() {
  const legacy = state.settings.lock.enabled && !!state.settings.lock.hash;
  if (!vaultRecord() && !legacy) state.settings.lock = noLock();
  if (vaultRecord() || legacy) showLock(); else enterApp();
}
files.open().then(() => {
  if (!consented()) showConsent(startApp); else startApp();
});
