/* ---------- запуск ---------- */
document.querySelectorAll('#nav [data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go, true)));
$('navAdd').addEventListener('click', () => openTxForm());
applyTheme();
files.open().then(cleanReceipts);
if (state.settings.lock.enabled) lockNow(); else unlock();
