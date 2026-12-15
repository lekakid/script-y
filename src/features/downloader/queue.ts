import { downloadZip } from 'client-zip';
import { downloadFile, fetchBlob, saveBlob } from './downloader';
import { formatFilename, formatZipName } from './filename';
import type { TweetMedia } from './types';

const CONCURRENCY = 3;

let active = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
  if (active < CONCURRENCY) {
    active++;
    return;
  }
  await new Promise<void>((r) => waiting.push(r));
}

function release(): void {
  const next = waiting.shift();
  if (next) next(); // 슬롯을 그대로 넘겨준다
  else active--;
}

async function limited<T>(fn: () => Promise<T>): Promise<T> {
  await acquire();
  try {
    return await fn();
  } finally {
    release();
  }
}

export interface DownloadOptions {
  zip?: boolean;
  zipPartial?: 'abort' | 'partial';
  onProgress?: (done: number, total: number) => void;
}

/** 이름이 겹치면 확장자 앞에 ` (2)`, ` (3)` …을 붙인다. */
function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    if (used.has(candidate)) {
      const slash = name.lastIndexOf('/');
      const dot = name.lastIndexOf('.');
      const hasExt = dot > slash + 1;
      const base = hasExt ? name.slice(0, dot) : name;
      const ext = hasExt ? name.slice(dot) : '';
      let n = 2;
      while (used.has((candidate = `${base} (${n})${ext}`))) n++;
    }
    used.add(candidate);
    return candidate;
  });
}

export async function downloadTweet(
  t: TweetMedia,
  template: string,
  opts: DownloadOptions = {},
): Promise<{ saved: number; failed: number }> {
  const { onProgress } = opts;
  const total = t.media.length;
  let done = 0;
  onProgress?.(0, total);
  const names = t.media.map((item, i) => formatFilename(template, t, item, i + 1));

  if (!opts.zip || total < 2) {
    const results = await Promise.allSettled(
      t.media.map((item, i) =>
        limited(() => downloadFile(item.url, names[i])).then(() => {
          done++;
          onProgress?.(done, total);
        }),
      ),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) throw new Error(`${failed}/${total}개 다운로드 실패`);
    return { saved: total, failed: 0 };
  }

  const results = await Promise.allSettled(
    t.media.map((item) =>
      limited(() => fetchBlob(item.url)).then((blob) => {
        done++;
        onProgress?.(done, total);
        return blob;
      }),
    ),
  );
  const failed = results.filter((r) => r.status === 'rejected').length;
  const saved = total - failed;
  if (failed > 0 && (opts.zipPartial !== 'partial' || saved === 0)) {
    throw new Error(`${failed}/${total}개 다운로드 실패`);
  }
  const unique = uniqueNames(names);
  const created = new Date(t.createdAt);
  const lastModified = Number.isNaN(created.getTime()) ? undefined : created;
  const files: { name: string; input: Blob; lastModified?: Date }[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') files.push({ name: unique[i], input: r.value, lastModified });
  });
  const blob = await downloadZip(files).blob();
  saveBlob(blob, formatZipName(t));
  return { saved, failed };
}
