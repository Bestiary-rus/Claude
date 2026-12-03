/* ---------- запуск ---------- */
// нижняя панель и боковое меню рисуются в drawNav() — у каждого раздела свои кнопки и своя ＋
$('scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawerOpen()) closeDrawer(); });
window.matchMedia('(min-width: 960px)').addEventListener('change', () => { closeDrawer(); if (!$('app').hidden) render(); });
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
