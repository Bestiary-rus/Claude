import { useState } from 'react';
import { billing, refreshEntitlement, useEntitlement } from '../billing/useBilling';
import { MockBilling } from '../billing/MockBilling';
import { DEFAULT_FILLERS, type FillerRule } from '../config/defaults';
import { PLANS, PRICES, type PriceOption } from '../config/plans';
import { useNav } from '../nav';
import { isTelegram } from '../platform/telegram';
import { getRecognizer } from '../speech/VoskRecognizer';
import { clearAll } from '../storage/db';
import { resetSettings, updateSettings, useSettings, type ThemePref } from '../storage/settings';
import { useRecognizerStatus } from '../ui/ModelCard';
import { TopBar, fmtDate } from '../ui/components';

export function MoreScreen() {
  const nav = useNav();
  const s = useSettings();
  const a = s.analysis;
  const { isPro, ent } = useEntitlement();
  const st = useRecognizerStatus();
  const setA = (patch: Partial<typeof a>) => updateSettings((cur) => ({ analysis: { ...cur.analysis, ...patch } }));
  const num = (v: string, fallback: number) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  };

  return (
    <div className="screen">
      <h1>Ещё</h1>

      <div className="card clickable" onClick={() => nav.push({ name: 'pro' })}>
        <b>Подписка: {isPro ? 'Pro' : 'Free'}</b>
        <div className="small muted">
          {isPro
            ? ent.expiresAt
              ? `Оплачено до ${new Date(ent.expiresAt).toLocaleDateString('ru-RU')}${ent.autoRenew ? ', автопродление включено' : ', без автопродления'}`
              : 'Тестовый режим'
            : 'Узнать о Pro'}
        </div>
      </div>

      <h2>Оформление</h2>
      <div className="chips">
        {(['auto', 'light', 'dark'] as ThemePref[]).map((t) => (
          <button key={t} className={`chip ${s.theme === t ? 'on' : ''}`} onClick={() => updateSettings({ theme: t })}>
            {t === 'auto' ? (isTelegram() ? 'Как в Telegram' : 'Как в системе') : t === 'light' ? 'Светлая' : 'Тёмная'}
          </button>
        ))}
      </div>

      <h2>Пороги анализа</h2>
      <div className="card">
        <div className="row">
          <label className="field grow">
            <span>Темп от, сл/мин</span>
            <input type="number" inputMode="numeric" value={a.tempoMin} onChange={(e) => setA({ tempoMin: num(e.target.value, a.tempoMin) })} />
          </label>
          <label className="field grow">
            <span>до, сл/мин</span>
            <input type="number" inputMode="numeric" value={a.tempoMax} onChange={(e) => setA({ tempoMax: num(e.target.value, a.tempoMax) })} />
          </label>
        </div>
        <div className="row">
          <label className="field grow">
            <span>Пауза от, с</span>
            <input type="number" inputMode="decimal" step="0.1" value={a.pauseMinSec} onChange={(e) => setA({ pauseMinSec: num(e.target.value, a.pauseMinSec) })} />
          </label>
          <label className="field grow">
            <span>«Зависание» от, с</span>
            <input type="number" inputMode="decimal" step="0.1" value={a.hangSec} onChange={(e) => setA({ hangSec: num(e.target.value, a.hangSec) })} />
          </label>
        </div>
        <label className="field">
          <span>«Слишком тихо», если громкость речи ниже, дБ</span>
          <input type="number" inputMode="numeric" value={a.quietDb} onChange={(e) => setA({ quietDb: num(e.target.value, a.quietDb) })} />
        </label>
        <p className="small muted">Новые пороги применяются к следующим записям.</p>
        <button className="btn secondary block" onClick={() => nav.push({ name: 'settings-fillers' })}>
          Слова-паразиты ({a.fillers.length})
        </button>
        <button className="btn ghost block" onClick={() => window.confirm('Вернуть пороги и список паразитов по умолчанию?') && resetSettings()}>
          Сбросить настройки
        </button>
      </div>

      <h2>Распознавание речи</h2>
      <div className="card">
        <div className="small">
          Движок: Vosk, модель small-ru (на устройстве, офлайн). Состояние:{' '}
          <b>
            {st.state === 'ready'
              ? 'готово'
              : st.state === 'downloading'
                ? 'скачивается'
                : st.state === 'loading'
                  ? 'загружается'
                  : st.state === 'error'
                    ? 'ошибка'
                    : st.sizeMb === 0
                      ? 'скачана'
                      : 'не скачана'}
          </b>
        </div>
        <button
          className="btn secondary block"
          style={{ marginTop: 10 }}
          onClick={async () => {
            if (!window.confirm('Удалить модель распознавания (~90 МБ на устройстве)? Её можно будет скачать снова.')) return;
            await getRecognizer().removeModel();
          }}
        >
          Удалить модель
        </button>
      </div>

      <h2>Данные</h2>
      <div className="card">
        <p className="small">
          Записи, отчёты и настройки хранятся только в браузере на этом телефоне. Если очистить данные браузера или удалить приложение — они
          пропадут.
        </p>
        <button
          className="btn danger block"
          onClick={async () => {
            if (!window.confirm('Удалить ВСЕ записи, отчёты и настройки? Это нельзя отменить.')) return;
            await clearAll();
            resetSettings();
            updateSettings({ consentAt: null });
            alert('Все данные удалены.');
            nav.tab({ name: 'home' });
          }}
        >
          Удалить все данные
        </button>
      </div>

      <h2>Документы</h2>
      <button className="btn secondary block" onClick={() => nav.push({ name: 'privacy' })}>
        Политика конфиденциальности
      </button>
      <button className="btn secondary block" onClick={() => nav.push({ name: 'consent' })}>
        Согласие на обработку данных
      </button>
      {s.consentAt && <p className="small muted">Согласие принято {fmtDate(s.consentAt)}.</p>}

      {billing instanceof MockBilling && (
        <>
          <h2>Для тестирования</h2>
          <div className="card">
            <span className="test-flag">ТЕСТОВЫЙ РЕЖИМ</span>
            <label className="check">
              <input
                type="checkbox"
                checked={isPro}
                onChange={async (e) => {
                  (billing as MockBilling).setTestPro(e.target.checked);
                  await refreshEntitlement();
                }}
              />
              <span>Включить Pro без оплаты (заглушка этапа 1)</span>
            </label>
          </div>
        </>
      )}
      <p className="small muted center">Версия {__APP_VERSION__} · без сторонней аналитики</p>
    </div>
  );
}

export function FillersScreen() {
  const s = useSettings();
  const list = s.analysis.fillers;
  const [phrase, setPhrase] = useState('');
  const save = (fillers: FillerRule[]) => updateSettings((cur) => ({ analysis: { ...cur.analysis, fillers } }));
  return (
    <div className="screen no-tabs">
      <TopBar title="Слова-паразиты" />
      <p className="small muted">
        «Всегда» — считается паразитом в любом месте. «По контексту» — только в начале фразы, отдельно (между паузами) или при повторе: так
        «это значит, что…» не считается ошибкой. «Э-э» и «м-м» дополнительно ищутся по звуку.
      </p>
      {list.map((f, i) => (
        <div key={f.phrase + i} className="card tight row">
          <div className="grow" style={{ fontWeight: 600 }}>
            {f.phrase}
          </div>
          <button
            className={`chip ${f.mode === 'context' ? 'on' : ''}`}
            style={{ minHeight: 36, fontSize: 14 }}
            onClick={() => save(list.map((x, j) => (j === i ? { ...x, mode: x.mode === 'always' ? 'context' : 'always' } : x)))}
          >
            {f.mode === 'always' ? 'Всегда' : 'По контексту'}
          </button>
          <button className="icon-btn" aria-label={`Удалить ${f.phrase}`} onClick={() => save(list.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <div className="card">
        <label className="field">
          <span>Добавить слово или фразу</span>
          <input type="text" value={phrase} placeholder="например: слушай" onChange={(e) => setPhrase(e.target.value)} />
        </label>
        <button
          className="btn block"
          disabled={!phrase.trim()}
          onClick={() => {
            const p = phrase.trim().toLowerCase();
            if (!list.some((x) => x.phrase === p)) save([...list, { phrase: p, mode: 'always' }]);
            setPhrase('');
          }}
        >
          Добавить
        </button>
        <button className="btn ghost block" onClick={() => save(DEFAULT_FILLERS)}>
          Вернуть список по умолчанию
        </button>
      </div>
    </div>
  );
}

export function ProScreen() {
  const nav = useNav();
  const { isPro, ent } = useEntitlement();
  const [sel, setSel] = useState<PriceOption['id']>('pro-month');
  const [autoRenew, setAutoRenew] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const price = PRICES.find((p) => p.id === sel)!;
  const period = (p: PriceOption) => (p.periodMonths === 1 ? 'месяц' : p.periodMonths === 12 ? 'год' : `${p.periodMonths} мес.`);
  const f = PLANS.free;
  const p = PLANS.pro;

  return (
    <div className="screen no-tabs">
      <TopBar title="Pro" />
      {billing.isMock && (
        <div className="banner warn small">
          <span className="test-flag">ТЕСТОВЫЙ РЕЖИМ</span> Оплата ещё не подключена: деньги не списываются, «покупка» просто включает Pro на
          этом телефоне. Цены — примерные.
        </div>
      )}
      <table className="cmp">
        <thead>
          <tr>
            <th />
            <th>Free</th>
            <th>Pro</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Записей</td>
            <td>{f.recordingsPerWeek} в неделю</td>
            <td>без лимита</td>
          </tr>
          <tr>
            <td>Длина записи</td>
            <td>до {f.maxRecordingSec / 60} мин</td>
            <td>до {p.maxRecordingSec / 60} мин</td>
          </tr>
          <tr>
            <td>Метрики</td>
            <td>темп, паузы, паразиты, громкость, время</td>
            <td>+ выразительность (тон и громкость)</td>
          </tr>
          <tr>
            <td>История</td>
            <td>последние {f.historyVisible}</td>
            <td>вся + графики по метрикам</td>
          </tr>
          <tr>
            <td>Шкала времени</td>
            <td>по 30 с</td>
            <td>подробная</td>
          </tr>
          <tr>
            <td>Упражнения</td>
            <td>{f.exercises.length} из 6</td>
            <td>все 6</td>
          </tr>
          <tr>
            <td>Экспорт PDF</td>
            <td>—</td>
            <td>есть</td>
          </tr>
        </tbody>
      </table>

      {isPro ? (
        <div className="card" style={{ marginTop: 16 }}>
          <b>У вас Pro</b>
          <p className="small">
            {ent.expiresAt ? `Оплачено до ${new Date(ent.expiresAt).toLocaleDateString('ru-RU')}.` : 'Включено в тестовом режиме.'}{' '}
            {ent.autoRenew
              ? 'Автопродление включено: в конце периода спишется та же сумма. Отключить можно в любой момент — доступ сохранится до конца оплаченного периода.'
              : 'Автопродление выключено: по окончании периода подписка просто закончится.'}
          </p>
          {ent.autoRenew && (
            <button
              className="btn secondary block"
              onClick={async () => {
                await billing.cancelAutoRenew();
                await refreshEntitlement();
              }}
            >
              Отключить автопродление
            </button>
          )}
        </div>
      ) : (
        <>
          <h2>Выберите срок</h2>
          {PRICES.map((o) => (
            <div key={o.id} className={`plan ${sel === o.id ? 'on' : ''}`} onClick={() => setSel(o.id)} role="radio" aria-checked={sel === o.id}>
              <div className="row">
                <b className="grow">{o.title}</b>
                <span className="price">{o.priceRub} ₽</span>
              </div>
              <div className="small muted">
                за {period(o)}
                {o.note ? ` · ${o.note}` : ''}
              </div>
            </div>
          ))}
          <label className="check">
            <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} />
            <span className="small">
              Продлевать автоматически: {price.priceRub} ₽ каждый {period(price)}, пока я не отключу. Отключить можно в любой момент в разделе
              «Ещё → Подписка». Если не отмечать — подписка закончится сама через {period(price)}.
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span className="small">
              Я понимаю, что плачу {price.priceRub} ₽ за {period(price)} доступа к Pro.
            </span>
          </label>
          <button
            className="btn block"
            disabled={!agree || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await billing.purchase({ productId: sel, autoRenewConsent: autoRenew });
                await refreshEntitlement();
              } finally {
                setBusy(false);
              }
            }}
          >
            Оформить за {price.priceRub} ₽
          </button>
          <p className="small muted">
            Как отменить: «Ещё → Подписка → Отключить автопродление». Доступ сохранится до конца оплаченного периода, повторных списаний не будет.
          </p>
          <button className="btn ghost block" onClick={nav.back}>
            Не сейчас
          </button>
        </>
      )}
    </div>
  );
}
