import { downloadZip } from 'client-zip';
import { fetchBlob, saveBlob } from './downloader';
import { formatFilename, formatZipName } from './filename';
import { canConvertGif, mp4ToGif } from './gif';
import type { MediaItem, TweetMedia } from './types';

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
  /** GIF(mp4)를 .gif로 변환해 받기. 변환 실패 시 mp4로 저장한다 */
  gifConvert?: boolean;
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

export interface DownloadResult {
  saved: number;
  failed: number;
  /** 변환에 실패해 mp4로 저장한 GIF 개수 */
  gifFallback: number;
}

export async function downloadTweet(
  t: TweetMedia,
  template: string,
  opts: DownloadOptions = {},
): Promise<DownloadResult> {
  const { onProgress } = opts;
  const total = t.media.length;
  let done = 0;
  let gifFallback = 0;
  onProgress?.(0, total);
  const single = !opts.zip || total < 2;
  const wantGif = !!opts.gifConvert && canConvertGif();

  /** 받아서 필요하면 GIF로 변환한다. 이름은 변환 결과에 맞춘다. */
  async function fetchItem(item: MediaItem, index: number): Promise<{ blob: Blob; name: string }> {
    const blob = await fetchBlob(item.url);
    if (wantGif && item.type === 'gif') {
      try {
        return { blob: await mp4ToGif(blob), name: formatFilename(template, t, { ...item, ext: 'gif' }, index + 1) };
      } catch {
        gifFallback++;
      }
    }
    return { blob, name: formatFilename(template, t, item, index + 1) };
  }

  const fetched = await Promise.allSettled(
    t.media.map((item, i) =>
      limited(() => fetchItem(item, i)).then((r) => {
        if (single) saveBlob(r.blob, r.name); // 개별 저장은 끝나는 대로
        done++;
        onProgress?.(done, total);
        return r;
      }),
    ),
  );
  const failed = fetched.filter((r) => r.status === 'rejected').length;

  if (single) {
    if (failed > 0) throw new Error(`${failed}/${total}개 다운로드 실패`);
    return { saved: total, failed: 0, gifFallback };
  }

  const saved = total - failed;
  if (failed > 0 && (opts.zipPartial !== 'partial' || saved === 0)) {
    throw new Error(`${failed}/${total}개 다운로드 실패`);
  }
  const unique = uniqueNames(fetched.map((r, i) => (r.status === 'fulfilled' ? r.value.name : `#${i}`)));
  const created = new Date(t.createdAt);
  const lastModified = Number.isNaN(created.getTime()) ? undefined : created;
  const files: { name: string; input: Blob; lastModified?: Date }[] = [];
  fetched.forEach((r, i) => {
    if (r.status === 'fulfilled') files.push({ name: unique[i], input: r.value.blob, lastModified });
  });
  const blob = await downloadZip(files).blob();
  saveBlob(blob, formatZipName(t));
  return { saved, failed, gifFallback };
}
