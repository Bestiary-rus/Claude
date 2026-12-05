import { useEffect, useState } from 'react';
import type { RecognizerStatus } from '../speech/SpeechRecognizer';
import { getRecognizer, MODEL_SIZE_MB } from '../speech/VoskRecognizer';
import { ProgressBar } from './components';

export function useRecognizerStatus(): RecognizerStatus {
  const r = getRecognizer();
  const [st, setSt] = useState(r.status());
  useEffect(() => {
    setSt(r.status());
    return r.subscribe(setSt);
  }, [r]);
  return st;
}

/** Состояние распознавания речи: скачать модель / идёт загрузка / ошибка. */
export function ModelCard({ noTranscript, setNoTranscript }: { noTranscript?: boolean; setNoTranscript?: (v: boolean) => void }) {
  const st = useRecognizerStatus();
  const r = getRecognizer();
  if (st.state === 'ready') return null;
  if (st.state === 'not-downloaded' && st.sizeMb === 0) {
    return (
      <div className="banner">
        <span className="small">Готовим распознавание речи…</span>
        <ProgressBar value={null} />
      </div>
    );
  }
  if (st.state === 'not-downloaded') {
    if (noTranscript)
      return (
        <div className="banner">
          <span className="small">Запись без расшифровки: темп и паразиты по тексту не посчитаются. </span>
          <button className="btn ghost" onClick={() => setNoTranscript?.(false)}>
            Скачать модель
          </button>
        </div>
      );
    return (
      <div className="card">
        <b>Нужна модель распознавания речи</b>
        <p className="small">
          Один раз скачайте модель (~{MODEL_SIZE_MB} МБ, лучше по Wi-Fi). Дальше расшифровка работает без интернета, прямо на телефоне — звук
          никуда не отправляется.
        </p>
        <button className="btn block" onClick={() => r.prepare().catch(() => {})}>
          Скачать ({MODEL_SIZE_MB} МБ)
        </button>
        {setNoTranscript && (
          <button className="btn ghost block" onClick={() => setNoTranscript(true)}>
            Записать без расшифровки
          </button>
        )}
      </div>
    );
  }
  if (st.state === 'downloading')
    return (
      <div className="banner">
        <span className="small">
          Скачиваем модель распознавания… {st.progress !== null ? `${Math.round(st.progress * 100)} %` : ''} Можно уже записывать — расшифровка
          догонит.
        </span>
        <ProgressBar value={st.progress} />
      </div>
    );
  if (st.state === 'loading')
    return (
      <div className="banner">
        <span className="small">Загружаем модель в память (10–30 с при первом запуске)… Можно уже записывать.</span>
        <ProgressBar value={null} />
      </div>
    );
  return (
    <div className="banner bad">
      <span className="small">{st.message}</span>
      <button className="btn secondary block" style={{ marginTop: 8 }} onClick={() => r.prepare().catch(() => {})}>
        Повторить
      </button>
      {setNoTranscript && (
        <button className="btn ghost block" onClick={() => setNoTranscript(true)}>
          Записать без расшифровки
        </button>
      )}
    </div>
  );
}
