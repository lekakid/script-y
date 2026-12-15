import { downloadFile } from './downloader';
import { formatFilename } from './filename';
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

async function run(url: string, name: string): Promise<void> {
  await acquire();
  try {
    await downloadFile(url, name);
  } finally {
    release();
  }
}

export async function downloadTweet(
  t: TweetMedia,
  template: string,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const total = t.media.length;
  let done = 0;
  onProgress?.(0, total);
  const results = await Promise.allSettled(
    t.media.map((item, i) =>
      run(item.url, formatFilename(template, t, item, i + 1)).then(() => {
        done++;
        onProgress?.(done, total);
      }),
    ),
  );
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed > 0) throw new Error(`${failed}/${total}개 다운로드 실패`);
}
