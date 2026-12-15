// 다운로드 버튼 클릭 검증: 새 탭에 스크립트를 주입해 타임라인의 사진/영상 트윗 버튼을 한 번씩 누른다.
// 결과 파일은 .samples/downloads/ 에 생긴다. 사용: node tools/browser/e2e.mjs [--url=https://x.com/home]
import fs from 'node:fs';
import { DOWNLOADS, cdpAlive, checkDevServer, connect, newTab, parseArgs, screenshot, wait } from './lib.mjs';

const args = parseArgs();
if (!(await cdpAlive())) {
  console.error('CDP가 없습니다. pnpm browser:open 후 로그인하세요.');
  process.exit(1);
}
if (!(await checkDevServer(() => {}))) {
  console.error('[e2e] dev 서버가 없습니다. 먼저 pnpm dev를 실행하세요');
  process.exit(1);
}
const browser = await connect();
const page = await newTab(browser); // 주입 포함 (dev 서버 필요)
try {
  await page.goto(args.url || 'https://x.com/home', { waitUntil: 'domcontentloaded' });
  await wait(8000);
  const info = await page.evaluate(() => {
    const outer = [...document.querySelectorAll('article')].filter((a) => !a.parentElement.closest('article'));
    return outer.map((a, i) => {
      a.setAttribute('data-e2e', String(i));
      const kind = a.querySelector('video') ? 'video' : a.querySelector('img[src*="/media/"]') ? 'photo' : 'none';
      return { i, kind, btn: !!a.querySelector('[data-y-slot="downloader"] button') };
    });
  });
  console.log(JSON.stringify(info));

  for (const kind of ['photo', 'video']) {
    const t = info.find((x) => x.kind === kind && x.btn);
    if (!t) {
      console.log(kind, '=> 대상 트윗 없음');
      continue;
    }
    const sel = `article[data-e2e="${t.i}"] [data-y-slot="downloader"] button`;
    await page.$eval(sel, (el) => el.scrollIntoView({ block: 'center' }));
    await wait(500);
    await page.click(sel);
    let state = '';
    for (let s = 0; s < 60; s++) {
      await wait(500);
      state = await page.$eval(sel, (el) => el.dataset.state + ' | ' + el.title).catch(() => 'gone');
      if (!state.startsWith('loading')) break;
    }
    console.log(kind, '=>', state);
  }
  console.log('png ->', await screenshot(page, 'e2e'));
} finally {
  await page.close().catch(() => {});
  browser.disconnect();
}
const list = fs.existsSync(DOWNLOADS) ? fs.readdirSync(DOWNLOADS) : [];
console.log(`다운로드 폴더 ${DOWNLOADS}\n` + list.map((f) => `${f} ${fs.statSync(`${DOWNLOADS}/${f}`).size}`).join('\n'));
