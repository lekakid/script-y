import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATE, formatFilename } from '../src/features/downloader/filename';
import type { MediaItem, TweetMedia } from '../src/features/downloader/types';

const item: MediaItem = { type: 'photo', url: 'u', ext: 'jpg' };
const tweet: TweetMedia = { tweetId: '123', screenName: 'alice', createdAt: '2025-03-05T14:30:00.000Z', media: [item] };

describe('formatFilename', () => {
  it('기본 템플릿', () => {
    expect(formatFilename(DEFAULT_TEMPLATE, tweet, item, 2)).toBe('alice_123_2.jpg');
  });
  it('날짜 토큰은 YYYYMMDD', () => {
    expect(formatFilename('{date}-{id}.{ext}', tweet, item, 1)).toBe('20250305-123.jpg');
  });
  it('금지 문자는 치환', () => {
    const t = { ...tweet, screenName: 'a:b*c' };
    expect(formatFilename('{user}?x.{ext}', t, item, 1)).toBe('a_b_c_x.jpg');
  });
  it('템플릿의 /는 유지하고 값 안의 /는 치환', () => {
    const t = { ...tweet, screenName: 'a/b' };
    expect(formatFilename('X/{user}_{index}.{ext}', t, item, 1)).toBe('X/a_b_1.jpg');
  });
  it('알 수 없는 토큰은 그대로', () => {
    expect(formatFilename('{foo}.{ext}', tweet, item, 1)).toBe('{foo}.jpg');
  });
  it('결과가 비면 기본 템플릿으로 포맷', () => {
    expect(formatFilename('', tweet, item, 1)).toBe('alice_123_1.jpg');
    expect(formatFilename('/../', tweet, item, 1)).toBe('alice_123_1.jpg');
  });
  it('.., ., 빈 조각, 선행 /는 제거하고 하위 폴더는 유지', () => {
    expect(formatFilename('/../a/./b//{id}.{ext}', tweet, item, 1)).toBe('a/b/123.jpg');
    expect(formatFilename('..\\x/{id}.{ext}', tweet, item, 1)).toBe('.._x/123.jpg');
  });
  it('값이 ..인 user도 경로 조각이 되지 않는다', () => {
    const t = { ...tweet, screenName: '..' };
    expect(formatFilename('{user}/{id}.{ext}', t, item, 1)).toBe('123.jpg');
  });
});
