import type { ScopedStorage } from '../../lib/storage';
import { DEFAULT_TEMPLATE, formatFilename } from './filename';
import type { MediaItem, TweetMedia } from './types';

export const HISTORY_LIMIT = 10000;

export function getTemplate(storage: ScopedStorage): string {
  const v = storage.get<string>('template', DEFAULT_TEMPLATE);
  return typeof v === 'string' && v.trim() ? v : DEFAULT_TEMPLATE;
}

const PREVIEW_ITEM: MediaItem = { type: 'photo', url: '', ext: 'jpg' };
const PREVIEW_TWEET: TweetMedia = {
  tweetId: '1234567890123456789',
  screenName: 'XDevelopers',
  createdAt: '2025-03-05T14:30:00.000Z',
  media: [PREVIEW_ITEM],
};

/** 설정 패널의 파일명 템플릿 미리보기: 고정 예시 트윗의 첫 번째 미디어 기준 */
export function previewFilename(template: string): string {
  return formatFilename(template, PREVIEW_TWEET, PREVIEW_ITEM, 1);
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
