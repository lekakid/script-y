import type { MonkeyUserScript } from 'vite-plugin-monkey';

/** 유저스크립트 메타데이터 (// ==UserScript== 블록) */
export const userscript: MonkeyUserScript = {
  name: 'Y',
  namespace: 'npm/vite-plugin-monkey',
  match: ['https://x.com/*', 'https://twitter.com/*'],
  'run-at': 'document-start',
  connect: ['pbs.twimg.com', 'video.twimg.com'],
};

const RELEASE_BASE = 'https://github.com/lekakid/script-y/releases/latest/download';

/** 배포 빌드에만 넣는 자동 업데이트 주소 (dev 설치본이 릴리스로 덮어써지지 않게 분리) */
export const releaseMeta: Pick<MonkeyUserScript, 'downloadURL' | 'updateURL'> = {
  downloadURL: `${RELEASE_BASE}/y.user.js`,
  updateURL: `${RELEASE_BASE}/y.meta.js`,
};
