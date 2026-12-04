// Мост между страницей и программой: те же имена, что у AndroidBridge на телефоне,
// поэтому приложение пользуется им без отдельного кода для ПК.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DesktopBridge', {
  platform: 'windows',
  /** Запрос в сеть; ответ приходит в window.__http(id, status, headersJson, bodyBase64). */
  http: (id, method, url, headers, body) => ipcRenderer.send('warden:http', {
    id: Number(id), method: String(method), url: String(url), headers: String(headers || '{}'), body: body == null ? null : String(body),
  }),
  /** Копирует текст; seconds > 0 — через столько секунд буфер очистится (если там всё ещё этот текст). */
  copy: (text, seconds) => ipcRenderer.send('warden:copy', { text: String(text), seconds: Number(seconds) || 0 }),
  openUrl: url => ipcRenderer.send('warden:open', String(url)),
  /** Снимки всех экранов (data:image/png) — чтобы найти на них QR-код 2FA. */
  screenShots: () => ipcRenderer.invoke('warden:screens'),
  /** «Живой значок» окна и панели задач: '' — обычный, 'snow', 'cap'. */
  setAppIcon: name => ipcRenderer.send('warden:icon', String(name || '')),
});
