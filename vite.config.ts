import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import { userscript } from './userscript.meta';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript,
      server: { open: false }, // dev 서버 시작 시 Tampermonkey 설치 페이지를 열지 않는다
    }),
  ],
});
