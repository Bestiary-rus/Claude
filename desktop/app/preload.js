// Мост между страницей и программой: те же имена, что у AndroidBridge на телефоне,
// поэтому приложение пользуется им без отдельного кода для ПК.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DesktopBridge', {
  platform: 'windows',
  /** Копирует текст; seconds > 0 — через столько секунд буфер очистится (если там всё ещё этот текст). */
  copy: (text, seconds) => ipcRenderer.send('warden:copy', { text: String(text), seconds: Number(seconds) || 0 }),
  openUrl: url => ipcRenderer.send('warden:open', String(url)),
  /** Копия базы: окно «Сохранить как» → true/false; потом куски (base64) и закрытие файла. Всё возвращает Promise. */
  saveBegin: (name, mime) => ipcRenderer.invoke('warden:saveBegin', String(name || '')),
  saveChunk: b64 => ipcRenderer.invoke('warden:saveChunk', String(b64)),
  saveEnd: () => ipcRenderer.invoke('warden:saveEnd'),
  /** Снимки всех экранов (data:image/png) — чтобы найти на них QR-код 2FA. */
  screenShots: () => ipcRenderer.invoke('warden:screens'),
  /** «Живой значок» окна и панели задач: '' — обычный, 'snow', 'cap'. */
  setAppIcon: name => ipcRenderer.send('warden:icon', String(name || '')),
});
