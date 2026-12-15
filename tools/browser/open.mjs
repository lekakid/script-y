// 전용 프로필 Chrome을 독립 프로세스로 띄운다. 스크립트 주입 없음 (로그인용).
// 이미 CDP가 열려 있으면 아무것도 하지 않는다. 사용: node tools/browser/open.mjs [시작 URL]
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { BROWSER_EXE, PORT, PROFILE, cdpAlive, wait } from './lib.mjs';

const url = process.argv[2] || 'https://x.com/';

if (await cdpAlive()) {
  console.log(`[open] 이미 CDP(${PORT})가 열려 있습니다. 아무것도 하지 않습니다.`);
  process.exit(0);
}
if (!fs.existsSync(BROWSER_EXE)) {
  console.error(`[open] 브라우저를 찾을 수 없습니다: ${BROWSER_EXE} (Y_BROWSER_EXE로 지정)`);
  process.exit(1);
}

fs.mkdirSync(PROFILE, { recursive: true });
// 하네스와 수명을 분리하려고 detached + unref. 하네스(node)가 죽어도 Chrome은 유지된다.
spawn(
  BROWSER_EXE,
  [
    `--user-data-dir=${PROFILE}`,
    `--remote-debugging-port=${PORT}`,
    '--disable-blink-features=AutomationControlled',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1400,1000',
    url,
  ],
  { detached: true, stdio: 'ignore' },
).unref();

for (let i = 0; i < 40; i++) {
  await wait(500);
  if (await cdpAlive()) {
    console.log(`[open] Chrome 실행됨. CDP http://127.0.0.1:${PORT}\n[open] 프로필: ${PROFILE}`);
    console.log('[open] x.com에 로그인하세요. 로그인이 끝나기 전에는 pnpm dev를 실행하지 마세요.');
    process.exit(0);
  }
}
console.error('[open] 20초 안에 CDP가 열리지 않았습니다.');
process.exit(1);
