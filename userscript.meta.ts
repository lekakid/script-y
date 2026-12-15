import type { MonkeyUserScript } from 'vite-plugin-monkey';

/** 유저스크립트 메타데이터 (// ==UserScript== 블록) */
export const userscript: MonkeyUserScript = {
  name: 'Y',
  namespace: 'npm/vite-plugin-monkey',
  match: ['https://x.com/*', 'https://twitter.com/*'],
  'run-at': 'document-start',
  connect: ['pbs.twimg.com', 'video.twimg.com'],
};
