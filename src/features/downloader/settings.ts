import type { ScopedStorage } from '../../lib/storage';
import { DEFAULT_TEMPLATE } from './filename';

export const HISTORY_LIMIT = 10000;

export function getTemplate(storage: ScopedStorage): string {
  const v = storage.get<string>('template', DEFAULT_TEMPLATE);
  return typeof v === 'string' && v.trim() ? v : DEFAULT_TEMPLATE;
}

export function setTemplate(storage: ScopedStorage, template: string): void {
  storage.set('template', template);
}

export function getHistory(storage: ScopedStorage): string[] {
  const v = storage.get<string[]>('history', []);
  return Array.isArray(v) ? v : [];
}

/** 이미 받은 tweetId를 기록한다. 한도를 넘으면 오래된 것부터 제거. */
export function addHistory(storage: ScopedStorage, tweetId: string): void {
  const list = getHistory(storage);
  if (list.includes(tweetId)) return;
  list.push(tweetId);
  if (list.length > HISTORY_LIMIT) list.splice(0, list.length - HISTORY_LIMIT);
  storage.set('history', list);
}

export function clearHistory(storage: ScopedStorage): void {
  storage.set('history', []);
}
