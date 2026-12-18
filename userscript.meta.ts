import { readFileSync } from 'node:fs';
import type { MonkeyUserScript } from 'vite-plugin-monkey';

/** 유저스크립트 메타데이터 (// ==UserScript== 블록) */
export const userscript: MonkeyUserScript = {
  name: 'Y',
  namespace: 'npm/vite-plugin-monkey',
  match: ['https://x.com/*', 'https://twitter.com/*'],
  'run-at': 'document-start',
  connect: ['pbs.twimg.com', 'video.twimg.com', 'cdn.jsdelivr.net'],
};

const RELEASES = 'https://github.com/lekakid/script-y/releases';

/**
 * 프리 릴리스 빌드 여부. CI(prerelease.yml)가 `Y_CHANNEL=dev`, `Y_BUILD=<run_number>`를 넘긴다.
 * dev 빌드는 고정 태그 `dev`에서 업데이트를 받고, 버전 끝에 빌드 번호를 붙여 매 푸시마다 올라가게 한다.
 */
const isDevChannel = process.env.Y_CHANNEL === 'dev';
const releaseBase = isDevChannel ? `${RELEASES}/download/dev` : `${RELEASES}/latest/download`;

function devVersion(): string {
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  };
  return `${version}.${process.env.Y_BUILD ?? '0'}`;
}

/** 배포 빌드에만 넣는 자동 업데이트 주소 (dev 설치본이 릴리스로 덮어써지지 않게 분리) */
export const releaseMeta: Pick<MonkeyUserScript, 'downloadURL' | 'updateURL' | 'version'> = {
  downloadURL: `${releaseBase}/y.user.js`,
  updateURL: `${releaseBase}/y.meta.js`,
  ...(isDevChannel ? { version: devVersion() } : {}),
};
