/**
 * AudioWorklet: принимает звук микрофона, понижает частоту до 16 кГц
 * и отправляет в главный поток пачки по ~100 мс вместе с уровнем громкости.
 * Работает в отдельном аудиопотоке — интерфейс не тормозит запись.
 */
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: unknown);
}
declare function registerProcessor(name: string, ctor: unknown): void;

const TARGET_SR = 16000;
const CHUNK = 1600; // 100 мс при 16 кГц

class CaptureProcessor extends AudioWorkletProcessor {
  private ratio = sampleRate / TARGET_SR;
  private pos = 0; // позиция следующего выходного отсчёта во входном потоке (дробная)
  private prev = 0; // последний сглаженный входной отсчёт (для интерполяции)
  private boxLen = Math.max(1, Math.round(sampleRate / TARGET_SR));
  private box: Float32Array = new Float32Array(Math.max(1, Math.round(sampleRate / TARGET_SR)));
  private boxIdx = 0;
  private boxSum = 0;
  private out = new Float32Array(CHUNK);
  private outIdx = 0;
  private sumSq = 0;
  private peak = 0;
  private running = true;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      if (e.data === 'stop') {
        this.flush();
        this.running = false;
        this.port.postMessage({ type: 'stopped' });
      }
    };
  }

  private flush() {
    if (this.outIdx === 0) return;
    const pcm = this.out.slice(0, this.outIdx);
    const rms = Math.sqrt(this.sumSq / this.outIdx);
    this.port.postMessage({ type: 'chunk', pcm, rms, peak: this.peak }, [pcm.buffer]);
    this.outIdx = 0;
    this.sumSq = 0;
    this.peak = 0;
  }

  private push(v: number) {
    this.out[this.outIdx++] = v;
    this.sumSq += v * v;
    const a = v < 0 ? -v : v;
    if (a > this.peak) this.peak = a;
    if (this.outIdx === CHUNK) this.flush();
  }

  process(inputs: Float32Array[][]): boolean {
    if (!this.running) return false;
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch = input[0];
    if (this.ratio === 1) {
      for (let i = 0; i < ch.length; i++) this.push(ch[i]);
      return true;
    }
    for (let i = 0; i < ch.length; i++) {
      // скользящее среднее как простой фильтр от наложения частот
      this.boxSum += ch[i] - this.box[this.boxIdx];
      this.box[this.boxIdx] = ch[i];
      this.boxIdx = (this.boxIdx + 1) % this.boxLen;
      const cur = this.boxSum / this.boxLen;
      // выходные отсчёты, попадающие между prev (индекс -1) и cur (индекс 0)
      while (this.pos <= 0) {
        const frac = this.pos + 1; // 0..1 между prev и cur
        this.push(this.prev + (cur - this.prev) * frac);
        this.pos += this.ratio;
      }
      this.pos -= 1;
      this.prev = cur;
    }
    return true;
  }
}

registerProcessor('capture-processor', CaptureProcessor);
