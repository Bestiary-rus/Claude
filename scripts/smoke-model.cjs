// Проверка в CI: собранное приложение скачивает модель Vosk, загружает её
// и распознаёт запись (тестовый звук) без ошибок. Запуск: node scripts/smoke-model.cjs http://localhost:4173/
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://localhost:4173/';
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ permissions: ['microphone'], viewport: { width: 400, height: 860 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url);
  await p.getByRole('button', { name: 'Новая запись' }).click();
  await p.getByRole('checkbox').first().check();
  await p.getByRole('button', { name: 'Продолжить' }).click();
  await p.getByRole('button', { name: /Скачать \(/ }).click();
  const t0 = Date.now();
  // ждём, пока карточка модели исчезнет (state = ready) или появится ошибка
  await p.waitForFunction(() => !document.body.innerText.match(/Скачиваем модель|Загружаем модель|Готовим распознавание/) || document.querySelector('.banner.bad'), null, { timeout: 240000 });
  const bad = await p.$('.banner.bad');
  if (bad) throw new Error('Ошибка модели: ' + (await bad.innerText()));
  console.log(`::notice title=Smoke::model loaded in ${Math.round((Date.now() - t0) / 1000)} s`);
  await p.getByRole('button', { name: 'Начать запись' }).click();
  await p.waitForTimeout(5000);
  await p.getByRole('button', { name: 'Остановить запись' }).click();
  await p.waitForSelector('.score-num', { timeout: 120000 });
  const engineNote = await p.$$eval('.card', (els) => els.some((e) => e.innerText.includes('без расшифровки')));
  if (engineNote) throw new Error('Отчёт сделан без распознавания');
  console.log(`::notice title=Smoke::report built with recognition; page errors: ${errors.length ? errors.join(' / ').slice(0, 500) : 'none'}`);
  if (errors.length) process.exitCode = 1;
  await b.close();
})().catch((e) => {
  console.log(`::error title=Smoke::${String(e && e.message || e).replace(/\n/g, ' ').slice(0, 500)}`);
  process.exit(1);
});
