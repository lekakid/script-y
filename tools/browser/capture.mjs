// GraphQL 응답과 DOM 샘플을 .samples/ 에 저장한다. 새 탭을 열어 쓰고 그 탭만 닫는다.
// 사용: node tools/browser/capture.mjs [--ops=HomeTimeline,TweetDetail,UserMedia,UserTweets] [--url=https://x.com/home]
//       [--wait=8000] [--detail]  (--detail: 홈에서 미디어 트윗을 찾아 상세 페이지도 캡처)
import { captureGraphQL, connect, domSample, newTab, parseArgs, saveText, screenshot, wait, cdpAlive } from './lib.mjs';

const args = parseArgs();
const ops = (args.ops || 'HomeTimeline,TweetDetail,UserMedia,UserTweets').split(',');
const url = args.url || 'https://x.com/home';
const ms = Number(args.wait || 8000);

if (!(await cdpAlive())) {
  console.error('CDP가 없습니다. pnpm browser:open 후 로그인하세요.');
  process.exit(1);
}
const browser = await connect();
const page = await newTab(browser, undefined, { inject: false }); // 조사용: 스크립트 주입 없이 원본 DOM을 본다
try {
  captureGraphQL(page, ops);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await wait(ms);
  console.log('dom ->', saveText('timeline-articles.html', (await domSample(page)).join('\n\n<!-- ===== -->\n\n')));
  console.log('png ->', await screenshot(page, 'capture'));

  if (args.detail) {
    const href = await page.evaluate(() => {
      const a = [...document.querySelectorAll('a[id$="-time"][href*="/status/"]')].find(
        (x) => x.closest('article') && x.closest('article').querySelector('img[src*="/media/"], video'),
      );
      return a?.getAttribute('href');
    });
    console.log('detail', href);
    if (href) {
      await page.goto('https://x.com' + href, { waitUntil: 'domcontentloaded' });
      await wait(ms);
      console.log('dom ->', saveText('detail-articles.html', (await domSample(page, { limit: 2 })).join('\n\n<!-- ===== -->\n\n')));
    }
  }
} finally {
  await page.close().catch(() => {});
  browser.disconnect();
}
