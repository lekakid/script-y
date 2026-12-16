import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import { releaseMeta, userscript } from './userscript.meta';

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript: command === 'build' ? { ...userscript, ...releaseMeta } : userscript,
      server: { open: false }, // dev 서버 시작 시 Tampermonkey 설치 페이지를 열지 않는다
      build: { metaFileName: true }, // 업데이트 확인용 y.meta.js
    }),
  ],
}));
