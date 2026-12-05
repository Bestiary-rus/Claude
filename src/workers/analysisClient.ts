import type { AnalyzeInput } from '../analysis/analyze';
import type { Report } from '../analysis/types';

let worker: Worker | null = null;
let seq = 0;

export function analyzeInWorker(input: AnalyzeInput): Promise<Report> {
  if (!worker) worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.id !== id) return;
      w.removeEventListener('message', onMsg);
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.report as Report);
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', (ev) => reject(new Error(ev.message || 'Ошибка анализа')), { once: true });
    // PCM копируем: исходный буфер нужен для повторного анализа не будет, но так безопаснее
    w.postMessage({ id, input });
  });
}
