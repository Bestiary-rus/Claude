/**
 * Запись с микрофона: getUserMedia → AudioWorklet (PCM 16 кГц для анализа и распознавания)
 * + MediaRecorder (сжатое аудио для прослушивания).
 */
import workletUrl from './capture-processor.ts?worker&url';
import { encodeWav } from './wav';

export const PCM_RATE = 16000;

export type MicErrorKind = 'insecure' | 'unsupported' | 'denied' | 'no-device' | 'busy' | 'unknown';

export class MicError extends Error {
  constructor(public kind: MicErrorKind, message: string) {
    super(message);
  }
}

export interface RecorderCallbacks {
  /** Каждые ~100 мс: кусок PCM 16 кГц и уровень (RMS 0..1). */
  onChunk?: (pcm: Float32Array, rms: number, peak: number) => void;
}

export interface RecordingResult {
  pcm: Float32Array;
  sampleRate: number;
  blob: Blob;
  mime: string;
}

function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const m of opts) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return '';
}

export function micSupport(): MicErrorKind | null {
  if (!window.isSecureContext) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  if (typeof AudioWorkletNode === 'undefined') return 'unsupported';
  return null;
}

function mapError(e: unknown): MicError {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return new MicError('denied', 'Доступ к микрофону запрещён.');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new MicError('no-device', 'Микрофон не найден.');
  if (name === 'NotReadableError' || name === 'AbortError')
    return new MicError('busy', 'Микрофон занят другим приложением (звонок, диктофон?).');
  return new MicError('unknown', `Не удалось включить микрофон: ${(e as Error)?.message ?? e}`);
}

export class Recorder {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private mr: MediaRecorder | null = null;
  private mrChunks: Blob[] = [];
  private pcmChunks: Float32Array[] = [];
  private mime = '';
  private wakeLock: { release(): Promise<void> } | null = null;
  startedAt = 0;

  constructor(private cb: RecorderCallbacks = {}) {}

  async start(): Promise<void> {
    const unsupported = micSupport();
    if (unsupported === 'insecure') throw new MicError('insecure', 'Микрофон доступен только по HTTPS.');
    if (unsupported) throw new MicError('unsupported', 'Этот браузер не умеет записывать звук.');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: true,
          // автоусиление выключено, иначе нельзя честно мерить громкость и её перепады
          autoGainControl: false,
        },
      });
    } catch (e) {
      throw mapError(e);
    }
    try {
      const Ctx: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      await this.ctx.audioWorklet.addModule(workletUrl);
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.node = new AudioWorkletNode(this.ctx, 'capture-processor', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      this.node.port.onmessage = (e) => {
        if (e.data?.type === 'chunk') {
          const pcm = e.data.pcm as Float32Array;
          this.pcmChunks.push(pcm);
          this.cb.onChunk?.(pcm, e.data.rms, e.data.peak);
        }
      };
      const mute = this.ctx.createGain();
      mute.gain.value = 0;
      src.connect(this.node).connect(mute).connect(this.ctx.destination);

      const mime = pickMime();
      if (mime !== null) {
        try {
          this.mr = mime ? new MediaRecorder(this.stream, { mimeType: mime, audioBitsPerSecond: 32000 }) : new MediaRecorder(this.stream);
          this.mime = this.mr.mimeType || mime || 'audio/webm';
          this.mr.ondataavailable = (ev) => ev.data.size && this.mrChunks.push(ev.data);
          this.mr.start(1000);
        } catch {
          this.mr = null;
        }
      }
      this.startedAt = performance.now();
      try {
        this.wakeLock = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null;
      } catch {
        /* экран может погаснуть — не критично */
      }
    } catch (e) {
      this.cleanup();
      throw e instanceof MicError ? e : new MicError('unknown', `Ошибка аудио: ${(e as Error).message}`);
    }
  }

  get elapsedSec(): number {
    return this.startedAt ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  async stop(): Promise<RecordingResult> {
    // забираем остаток из ворклета
    if (this.node) {
      const node = this.node;
      await new Promise<void>((res) => {
        const t = setTimeout(res, 500);
        const prev = node.port.onmessage;
        node.port.onmessage = (e) => {
          prev?.call(node.port, e);
          if (e.data?.type === 'stopped') {
            clearTimeout(t);
            res();
          }
        };
        node.port.postMessage('stop');
      });
    }
    let blob: Blob | null = null;
    if (this.mr && this.mr.state !== 'inactive') {
      const mr = this.mr;
      blob = await new Promise<Blob>((res) => {
        mr.onstop = () => res(new Blob(this.mrChunks, { type: this.mime }));
        mr.stop();
      });
    }
    const n = this.pcmChunks.reduce((a, c) => a + c.length, 0);
    const pcm = new Float32Array(n);
    let o = 0;
    for (const c of this.pcmChunks) {
      pcm.set(c, o);
      o += c.length;
    }
    if (!blob || blob.size === 0) {
      blob = encodeWav(pcm, PCM_RATE);
      this.mime = 'audio/wav';
    }
    const mime = this.mime;
    this.cleanup();
    return { pcm, sampleRate: PCM_RATE, blob, mime };
  }

  cancel() {
    try {
      if (this.mr && this.mr.state !== 'inactive') this.mr.stop();
    } catch {
      /* ignore */
    }
    this.cleanup();
  }

  private cleanup() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node?.disconnect();
    this.ctx?.close().catch(() => {});
    this.wakeLock?.release().catch(() => {});
    this.stream = null;
    this.node = null;
    this.ctx = null;
    this.mr = null;
    this.wakeLock = null;
  }
}

/** Проверка разрешения без записи (если браузер умеет). */
export async function micPermissionState(): Promise<PermissionState | 'unknown'> {
  try {
    const st = await navigator.permissions?.query({ name: 'microphone' as PermissionName });
    return st?.state ?? 'unknown';
  } catch {
    return 'unknown';
  }
}
