import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchBlob = vi.fn();
const saveBlob = vi.fn();
const downloadFile = vi.fn();
vi.mock('../src/features/downloader/downloader', () => ({
  fetchBlob: (u: string) => fetchBlob(u),
  saveBlob: (b: Blob, n: string) => saveBlob(b, n),
  downloadFile: (u: string, n: string) => downloadFile(u, n),
}));

import { downloadTweet } from '../src/features/downloader/queue';
import { formatZipName } from '../src/features/downloader/filename';
import { getZipOptions } from '../src/features/downloader/settings';
import type { TweetMedia } from '../src/features/downloader/types';
import type { ScopedStorage } from '../src/lib/storage';

const mk = (n: number, ext = 'jpg'): TweetMedia => ({
  tweetId: '123',
  screenName: 'alice',
  createdAt: '2025-03-05T14:30:00.000Z',
  media: Array.from({ length: n }, (_, i) => ({ type: 'photo' as const, url: `u${i}`, ext })),
});

/** zip 바이너리에서 엔트리 이름을 순서대로 읽는다(local file header 시그니처 기준). */
async function entryNames(blob: Blob): Promise<string[]> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const names: string[] = [];
  for (let i = 0; i + 30 < buf.length; i++) {
    if (dv.getUint32(i, true) === 0x04034b50) {
      const len = dv.getUint16(i + 26, true);
      names.push(new TextDecoder().decode(buf.slice(i + 30, i + 30 + len)));
    }
  }
  return names;
}

beforeEach(() => {
  fetchBlob.mockReset().mockImplementation(async (u: string) => new Blob([u]));
  saveBlob.mockReset();
  downloadFile.mockReset().mockResolvedValue(undefined);
});

describe('formatZipName', () => {
  it('{user}_{id}.zip, 금지 문자 치환', () => {
    expect(formatZipName(mk(2))).toBe('alice_123.zip');
    expect(formatZipName({ ...mk(2), screenName: 'a:b' })).toBe('a_b_123.zip');
  });
});

describe('getZipOptions', () => {
  const st = (m: Record<string, unknown>) => ({ get: (k: string, d: unknown) => m[k] ?? d }) as unknown as ScopedStorage;
  it('기본값과 잘못된 값', () => {
    expect(getZipOptions(st({}))).toEqual({ zip: true, zipPartial: 'abort' });
    expect(getZipOptions(st({ zip: 'x', zipPartial: 'zzz' }))).toEqual({ zip: true, zipPartial: 'abort' });
    expect(getZipOptions(st({ zip: false, zipPartial: 'partial' }))).toEqual({ zip: false, zipPartial: 'partial' });
  });
});

describe('downloadTweet', () => {
  it('2개 이상 + zip → zip 1회 저장', async () => {
    const progress = vi.fn();
    const res = await downloadTweet(mk(3), '{user}_{id}_{index}.{ext}', { zip: true, onProgress: progress });
    expect(res).toEqual({ saved: 3, failed: 0 });
    expect(saveBlob).toHaveBeenCalledTimes(1);
    expect(saveBlob.mock.calls[0][1]).toBe('alice_123.zip');
    expect(downloadFile).not.toHaveBeenCalled();
    expect(progress).toHaveBeenLastCalledWith(3, 3);
    expect(await entryNames(saveBlob.mock.calls[0][0])).toEqual(['alice_123_1.jpg', 'alice_123_2.jpg', 'alice_123_3.jpg']);
  });

  it('1개면 개별 저장', async () => {
    await downloadTweet(mk(1), '{id}.{ext}', { zip: true });
    expect(downloadFile).toHaveBeenCalledTimes(1);
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('zip 꺼짐이면 개별 저장', async () => {
    await downloadTweet(mk(2), '{id}_{index}.{ext}', { zip: false });
    expect(downloadFile).toHaveBeenCalledTimes(2);
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('개별 모드 실패는 throw', async () => {
    downloadFile.mockRejectedValueOnce(new Error('x'));
    await expect(downloadTweet(mk(2), '{id}_{index}.{ext}', { zip: false })).rejects.toThrow('1/2개 다운로드 실패');
  });

  it('이름이 겹치면 (2), (3)으로 구분', async () => {
    await downloadTweet(mk(3), 'dir/{id}.{ext}', { zip: true });
    expect(await entryNames(saveBlob.mock.calls[0][0])).toEqual(['dir/123.jpg', 'dir/123 (2).jpg', 'dir/123 (3).jpg']);
  });

  it('abort: 일부 실패하면 저장 없이 throw', async () => {
    fetchBlob.mockImplementation(async (u: string) => {
      if (u === 'u1') throw new Error('x');
      return new Blob([u]);
    });
    await expect(downloadTweet(mk(3), '{id}_{index}.{ext}', { zip: true, zipPartial: 'abort' })).rejects.toThrow(
      '1/3개 다운로드 실패',
    );
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('partial: 일부 실패해도 성공분 저장', async () => {
    fetchBlob.mockImplementation(async (u: string) => {
      if (u === 'u1') throw new Error('x');
      return new Blob([u]);
    });
    const res = await downloadTweet(mk(3), '{id}_{index}.{ext}', { zip: true, zipPartial: 'partial' });
    expect(res).toEqual({ saved: 2, failed: 1 });
    expect(saveBlob).toHaveBeenCalledTimes(1);
    expect(await entryNames(saveBlob.mock.calls[0][0])).toEqual(['123_1.jpg', '123_3.jpg']);
  });

  it('partial: 전부 실패하면 throw', async () => {
    fetchBlob.mockRejectedValue(new Error('x'));
    await expect(downloadTweet(mk(2), '{id}_{index}.{ext}', { zip: true, zipPartial: 'partial' })).rejects.toThrow(
      '2/2개 다운로드 실패',
    );
    expect(saveBlob).not.toHaveBeenCalled();
  });
});
