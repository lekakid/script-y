// pnpm dev의 본체: Vite 개발 서버(HMR)를 띄우고, 떠 있는 Chrome의 탭(새 탭 포함)에 shim + 진입점을 주입한다.
// 장시간 실행(백그라운드 권장). 종료 시 Vite를 닫고 Chrome에는 disconnect()만 호출한다.
// 이미 dev 서버가 떠 있으면(다른 세션) 아무것도 붙지 않고 끝난다.
// 옵션: --only-new  이미 열린 탭은 건드리지 않고 이후 생기는 탭에만 주입 (pnpm dev -- --only-new)
import { createServer } from 'vite';
import { DEV_URL, PORT, REPO, cdpAlive, checkDevServer, connect, inject, parseArgs } from './lib.mjs';

const args = parseArgs();

if (await checkDevServer(() => {})) {
  console.log(`[dev] 이미 실행 중: ${DEV_URL}`);
  process.exit(0);
}

const server = await createServer({
  root: REPO,
  server: { port: Number(new URL(DEV_URL).port) || 5173, strictPort: true },
});
await server.listen();

let browser = null;
const pages = new Set();

async function add(page) {
  if (!page || pages.has(page)) return;
  pages.add(page);
  await inject(page).catch((e) => console.log('[dev]', e.message));
}

if (await cdpAlive()) {
  browser = await connect();
  browser.on('targetcreated', async (t) => {
    if (t.type() === 'page') await add(await t.page().catch(() => null));
  });
  if (!args['only-new']) for (const p of await browser.pages()) await add(p);
  browser.on('disconnected', () => console.warn('[dev] Chrome 연결이 끊어졌습니다. Vite는 계속 실행합니다.'));
} else {
  console.warn(`[dev] CDP(${PORT})가 없어 주입 없이 Vite만 실행합니다. pnpm browser:open → 로그인 후 pnpm dev를 다시 실행하세요`);
}

const bye = async () => {
  await server.close().catch(() => {});
  browser?.disconnect();
  process.exit(0);
};
process.on('SIGINT', bye);
process.on('SIGTERM', bye);

console.log(
  `[dev] ready. ${DEV_URL} (HMR) / ` +
    (browser ? `CDP http://127.0.0.1:${PORT} (탭 ${pages.size}개). 주입은 새로고침/이동부터 적용됩니다.` : 'CDP 없음'),
);
