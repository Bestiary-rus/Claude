/// <reference lib="webworker" />
/** Тяжёлый анализ вне главного потока: интерфейс не подвисает даже на 20-минутной записи. */
import { analyzeRecording, type AnalyzeInput } from '../analysis/analyze';

self.onmessage = (e: MessageEvent<{ id: number; input: AnalyzeInput }>) => {
  const { id, input } = e.data;
  try {
    const report = analyzeRecording(input);
    (self as unknown as Worker).postMessage({ id, report });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message ?? String(err) });
  }
};
