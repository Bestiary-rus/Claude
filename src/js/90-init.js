/* ---------- запуск ---------- */
document.querySelectorAll('#nav [data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go, true)));
$('navAdd').addEventListener('click', () => { if (navStack[0] === 'vault' && dek) openLoginForm(); else if (navStack[0] === 'people') openPersonForm(); else openTxForm(); });
applyTheme();
files.open().then(() => {
  const legacy = state.settings.lock.enabled && !!state.settings.lock.hash;
  if (!vaultRecord() && !legacy) state.settings.lock = noLock();
  if (vaultRecord() || legacy) showLock(); else enterApp();
});
