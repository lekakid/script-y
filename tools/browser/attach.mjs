// 떠 있는 Chrome의 모든 탭(새 탭 포함)에 shim + dist/y.user.js를 주입한다. 장시간 실행(백그라운드 권장).
// dist가 바뀌면 주입 스크립트를 교체한다. 종료 시 disconnect()만 하므로 Chrome은 유지된다.
// 옵션: --only-new  이미 열린 탭은 건드리지 않고 이후 생기는 탭에만 주입
import fs from 'node:fs';
import path from 'node:path';
import { DIST, PORT, cdpAlive, connect, inject, reinject, parseArgs } from './lib.mjs';

const args = parseArgs();

if (!(await cdpAlive())) {
  console.error(`[attach] CDP(${PORT})가 없습니다. 먼저 pnpm browser:open 으로 Chrome을 띄우세요.`);
  process.exit(1);
}
const browser = await connect();
const pages = new Set();

async function add(page) {
  if (!page || pages.has(page)) return;
  pages.add(page);
  await inject(page).catch((e) => console.log('[attach]', e.message));
}

browser.on('targetcreated', async (t) => {
  if (t.type() === 'page') await add(await t.page().catch(() => null));
});
if (!args['only-new']) for (const p of await browser.pages()) await add(p);

let timer;
fs.watch(path.dirname(DIST), () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!fs.existsSync(DIST)) return;
    await reinject(pages).catch((e) => console.log('[attach]', e.message));
    console.log('[attach] dist 변경 감지: 새로고침하면 반영됩니다');
  }, 300);
});

const bye = () => {
  browser.disconnect();
  process.exit(0);
};
process.on('SIGINT', bye);
process.on('SIGTERM', bye);
browser.on('disconnected', () => process.exit(0));

console.log(`[attach] ready. CDP http://127.0.0.1:${PORT} (탭 ${pages.size}개). 주입은 새로고침/이동부터 적용됩니다.`);
