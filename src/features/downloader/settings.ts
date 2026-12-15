import type { ScopedStorage } from '../../lib/storage';
import { DEFAULT_TEMPLATE, formatFilename } from './filename';
import type { MediaItem, TweetMedia } from './types';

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

export type ZipPartial = 'abort' | 'partial';
export interface ZipOptions {
  zip: boolean;
  zipPartial: ZipPartial;
}

export function getZipOptions(storage: ScopedStorage): ZipOptions {
  const zip = storage.get<boolean>('zip', true);
  const partial = storage.get<string>('zipPartial', 'abort');
  return {
    zip: typeof zip === 'boolean' ? zip : true,
    zipPartial: partial === 'partial' ? 'partial' : 'abort',
  };
}

export function getGifConvert(storage: ScopedStorage): boolean {
  const v = storage.get<boolean>('gifConvert', true);
  return typeof v === 'boolean' ? v : true;
}
