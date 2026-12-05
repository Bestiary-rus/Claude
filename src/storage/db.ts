/** IndexedDB: записи (отчёты) и аудио отдельно, чтобы список грузился быстро. */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Report } from '../analysis/types';
import type { ExerciseId } from '../config/plans';

export interface RecordingMeta {
  id: string;
  createdAt: number; // мс
  title: string;
  exercise: ExerciseId | null;
  targetSec: number | null;
  report: Report;
  audioMime: string;
  audioBytes: number;
}

interface Schema extends DBSchema {
  recordings: { key: string; value: RecordingMeta; indexes: { byDate: number } };
  audio: { key: string; value: { id: string; blob: Blob } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
function db() {
  if (!dbp) {
    dbp = openDB<Schema>('speech-trainer', 1, {
      upgrade(d) {
        const r = d.createObjectStore('recordings', { keyPath: 'id' });
        r.createIndex('byDate', 'createdAt');
        d.createObjectStore('audio', { keyPath: 'id' });
      },
    });
  }
  return dbp;
}

export async function saveRecording(meta: RecordingMeta, blob: Blob) {
  const d = await db();
  const tx = d.transaction(['recordings', 'audio'], 'readwrite');
  await tx.objectStore('recordings').put(meta);
  await tx.objectStore('audio').put({ id: meta.id, blob });
  await tx.done;
}

/** Все записи, новые сверху. */
export async function listRecordings(): Promise<RecordingMeta[]> {
  const all = await (await db()).getAllFromIndex('recordings', 'byDate');
  return all.reverse();
}

export async function getRecording(id: string) {
  return (await db()).get('recordings', id);
}

export async function getAudio(id: string): Promise<Blob | null> {
  return (await (await db()).get('audio', id))?.blob ?? null;
}

export async function deleteRecording(id: string) {
  const d = await db();
  const tx = d.transaction(['recordings', 'audio'], 'readwrite');
  await tx.objectStore('recordings').delete(id);
  await tx.objectStore('audio').delete(id);
  await tx.done;
}

export async function renameRecording(id: string, title: string) {
  const d = await db();
  const m = await d.get('recordings', id);
  if (m) await d.put('recordings', { ...m, title });
}

export async function clearAll() {
  const d = await db();
  const tx = d.transaction(['recordings', 'audio'], 'readwrite');
  await tx.objectStore('recordings').clear();
  await tx.objectStore('audio').clear();
  await tx.done;
}

/** Начало текущей недели (понедельник 00:00, местное время). */
export function weekStart(now = new Date()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // пн = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function countThisWeek(list: RecordingMeta[], now = new Date()): number {
  const ws = weekStart(now);
  return list.filter((r) => r.createdAt >= ws).length;
}

/** Серия дней подряд с хотя бы одной записью (сегодня или вчера — серия жива). */
export function streakDays(list: { createdAt: number }[], now = new Date()): number {
  const days = new Set(list.map((r) => dayKey(new Date(r.createdAt))));
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function newId(): string {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}
