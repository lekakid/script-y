import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchBlob = vi.fn();
const saveBlob = vi.fn();
vi.mock('../src/features/downloader/downloader', () => ({
  fetchBlob: (u: string) => fetchBlob(u),
  saveBlob: (b: Blob, n: string) => saveBlob(b, n),
  downloadFile: vi.fn(),
}));
const canConvertGif = vi.fn();
const mp4ToGif = vi.fn();
vi.mock('../src/features/downloader/gif', () => ({
  canConvertGif: () => canConvertGif(),
  mp4ToGif: (b: Blob) => mp4ToGif(b),
}));

import { downloadTweet } from '../src/features/downloader/queue';
import type { TweetMedia } from '../src/features/downloader/types';

const tweet = (types: Array<'gif' | 'photo'>): TweetMedia => ({
  tweetId: '123',
  screenName: 'alice',
  createdAt: '2025-03-05T14:30:00.000Z',
  media: types.map((type, i) => ({ type, url: `u${i}`, ext: type === 'gif' ? 'mp4' : 'jpg' })),
});
const TPL = '{id}_{index}.{ext}';

beforeEach(() => {
  fetchBlob.mockReset().mockImplementation(async (u: string) => new Blob([u]));
  saveBlob.mockReset();
  canConvertGif.mockReset().mockReturnValue(true);
  mp4ToGif.mockReset().mockImplementation(async () => new Blob(['gif'], { type: 'image/gif' }));
});

describe('GIF 변환', () => {
  it('켜짐: 단일 GIF는 .gif로 저장', async () => {
    const res = await downloadTweet(tweet(['gif']), TPL, { gifConvert: true });
    expect(res).toEqual({ saved: 1, failed: 0, gifFallback: 0 });
    expect(mp4ToGif).toHaveBeenCalledTimes(1);
    expect(saveBlob.mock.calls[0][0].type).toBe('image/gif');
    expect(saveBlob.mock.calls[0][1]).toBe('123_1.gif');
  });

  it('꺼짐 또는 변환 불가: mp4 그대로', async () => {
    await downloadTweet(tweet(['gif']), TPL, { gifConvert: false });
    canConvertGif.mockReturnValue(false);
    await downloadTweet(tweet(['gif']), TPL, { gifConvert: true });
    expect(mp4ToGif).not.toHaveBeenCalled();
    expect(saveBlob.mock.calls.map((c) => c[1])).toEqual(['123_1.mp4', '123_1.mp4']);
  });

  it('GIF가 아니면 변환하지 않음', async () => {
    await downloadTweet(tweet(['photo']), TPL, { gifConvert: true });
    expect(mp4ToGif).not.toHaveBeenCalled();
    expect(saveBlob.mock.calls[0][1]).toBe('123_1.jpg');
  });

  it('변환 실패: mp4로 저장하고 gifFallback 집계', async () => {
    mp4ToGif.mockRejectedValue(new Error('x'));
    const res = await downloadTweet(tweet(['gif']), TPL, { gifConvert: true });
    expect(res).toEqual({ saved: 1, failed: 0, gifFallback: 1 });
    expect(saveBlob.mock.calls[0][1]).toBe('123_1.mp4');
    expect(await saveBlob.mock.calls[0][0].text()).toBe('u0');
  });

  it('zip: GIF만 .gif 이름, 사진은 그대로, 실패 폴백은 mp4', async () => {
    mp4ToGif.mockRejectedValueOnce(new Error('x'));
    const res = await downloadTweet(tweet(['gif', 'photo', 'gif']), TPL, { zip: true, gifConvert: true });
    expect(res).toEqual({ saved: 3, failed: 0, gifFallback: 1 });
    expect(saveBlob).toHaveBeenCalledTimes(1);
    const buf = new Uint8Array(await saveBlob.mock.calls[0][0].arrayBuffer());
    const text = new TextDecoder('latin1').decode(buf);
    expect(text).toContain('123_1.mp4');
    expect(text).toContain('123_2.jpg');
    expect(text).toContain('123_3.gif');
  });
});
