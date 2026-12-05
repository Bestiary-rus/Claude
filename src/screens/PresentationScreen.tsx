import { useState } from 'react';
import { formatDur } from '../analysis/analyze';
import { useEntitlement } from '../billing/useBilling';
import { useNav } from '../nav';
import { TopBar } from '../ui/components';

const KEY = 'speech-trainer:presentation:v1';

export interface Presentation {
  text: string;
  targetSec: number;
}

export function loadPresentation(): Presentation {
  try {
    return { text: '', targetSec: 300, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Presentation>) };
  } catch {
    return { text: '', targetSec: 300 };
  }
}

export function PresentationScreen() {
  const nav = useNav();
  const { plan } = useEntitlement();
  const [p, setP] = useState(loadPresentation);
  const save = (np: Presentation) => {
    setP(np);
    localStorage.setItem(KEY, JSON.stringify(np));
  };
  const words = p.text.split(/\s+/).filter(Boolean).length;
  // ориентир: 130 слов в минуту
  const estimate = Math.round((words / 130) * 60);
  return (
    <div className="screen no-tabs">
      <TopBar title="Моя презентация" />
      <p className="small muted">Текст хранится только на этом телефоне. Во время прогона он показывается на экране как подсказка.</p>
      <label className="field">
        <span>Текст выступления</span>
        <textarea value={p.text} onChange={(e) => save({ ...p, text: e.target.value })} placeholder="Вставьте или напишите текст…" />
      </label>
      <p className="small muted">
        {words} слов · при темпе 130 сл/мин займёт ≈ {formatDur(estimate)}
      </p>
      <label className="field">
        <span>Время на выступление, минут</span>
        <input
          type="number"
          inputMode="decimal"
          value={p.targetSec / 60}
          onChange={(e) => {
            const v = parseFloat(e.target.value.replace(',', '.'));
            if (v > 0) save({ ...p, targetSec: Math.min(plan.maxRecordingSec, Math.round(v * 60)) });
          }}
        />
      </label>
      <button className="btn block" disabled={!p.text.trim()} onClick={() => nav.push({ name: 'record', exercise: 'presentation', targetSec: p.targetSec })}>
        Начать прогон
      </button>
    </div>
  );
}
