// 브라우저 도구 공용 헬퍼. 설명은 tools/browser/README.md 참고.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..', '..');
export const SAMPLES = path.join(REPO, '.samples');
export const DOWNLOADS = path.join(SAMPLES, 'downloads');

export const PORT = Number(process.env.Y_CDP_PORT || 9333);
export const BROWSER_EXE = process.env.Y_BROWSER_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const PROFILE = process.env.Y_BROWSER_PROFILE || path.join(os.homedir(), '.browser-test-profiles', 'y-userscript');
export const DEV_URL = (process.env.Y_DEV_URL || 'http://localhost:5173').replace(/\/+$/, '');
export const BROWSER_URL = `http://127.0.0.1:${PORT}`;

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** CDP가 열려 있는지 확인한다. */
export async function cdpAlive() {
  try {
    const res = await fetch(`${BROWSER_URL}/json/version`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** 떠 있는 Chrome에 붙는다. 끝낼 때는 browser.disconnect()만 부른다 (close 금지). */
export function connect() {
  return puppeteer.connect({ browserURL: BROWSER_URL, defaultViewport: null });
}

// ---------- 주입 ----------

/**
 * 주입 번들: shim → preload → Vite 개발 서버(pnpm dev) 진입점 순서. 이미 주입된 문서에서는 한 번만 실행되도록 가드한다.
 * 진입점은 module script로 비동기 로드되므로, 그 전의 GraphQL·SSR은 preload가 window.__yEarly에 모은다.
 * (vite-plugin-monkey의 serverInjectFn과 같은 방식)
 */
export function bundle() {
  const shim = fs.readFileSync(path.join(HERE, 'shim.js'), 'utf8');
  const preload = fs.readFileSync(path.join(HERE, 'preload.js'), 'utf8');
  const entry = JSON.stringify(`${DEV_URL}/__vite-plugin-monkey.entry.js`);
  return (
    `if (window.top === window && /(^|\\.)(x|twitter)\\.com$/.test(location.hostname) && !window.__yHarness) {\n` +
    `window.__yHarness = true;\n${shim}\n;try{\n${preload}\n}catch(e){console.error('[Y:harness] preload error', e)}\n` +
    `;try{\nconst entrySrc = ${entry};\nconst s = document.createElement('script');\ns.type = 'module';\n` +
    `s.src = window.trustedTypes ? window.trustedTypes.createPolicy('y-harness-dev', { createScriptURL: (u) => u }).createScriptURL(entrySrc) : entrySrc;\n` +
    // document-start에는 <html>조차 없을 수 있어, 생길 때까지 기다렸다가 붙인다
    `const put = () => (document.head || document.documentElement).append(s);\n` +
    `if (document.documentElement) put();\n` +
    `else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); put(); } }).observe(document, { childList: true });\n` +
    `}catch(e){console.error('[Y:harness] dev entry error', e)}\n}`
  );
}

/** dev 서버가 떠 있는지 확인하고 꺼져 있으면 경고만 출력한다. */
export async function checkDevServer(log = console.warn) {
  try {
    await fetch(`${DEV_URL}/__vite-plugin-monkey.entry.js`, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    log(`[dev] ${DEV_URL} 에 응답이 없습니다. 먼저 pnpm dev 로 Vite 서버를 띄우세요.`);
    return false;
  }
}

function safeName(name) {
  const parts = String(name).split(/[\\/]+/).filter((s) => s && s !== '.' && s !== '..');
  return path.join(DOWNLOADS, ...parts.map((s) => s.replace(/[:*?"<>|]/g, '_')));
}

/** shim의 GM_download / GM_xmlhttpRequest가 호출하는 node 쪽 처리. */
async function nodeOp(op, args) {
  try {
    const res = await fetch(args.url, { method: args.method ?? 'GET' });
    const buf = Buffer.from(await res.arrayBuffer());
    if (op === 'download') {
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const file = safeName(args.name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      console.log(`[download] ${file} (${buf.length} bytes)`);
      return { ok: true };
    }
    return { ok: true, status: res.status, type: res.headers.get('content-type') ?? '', body: buf.toString('base64') };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

const injected = new WeakMap(); // page -> evaluateOnNewDocument identifier

/**
 * 페이지에 shim + dev 서버 진입점을 document-start로 주입하고 콘솔 로그를 중계한다.
 * 이미 주입한 페이지에는 아무것도 하지 않는다. 주입은 이후 이동·새로고침부터 적용된다.
 */
export async function inject(page, { log = console.log } = {}) {
  if (!page || injected.has(page)) return;
  injected.set(page, null);
  await checkDevServer();
  fs.mkdirSync(DOWNLOADS, { recursive: true });
  await page.setBypassCSP(true);
  await page.exposeFunction('__yNode', nodeOp).catch(() => {});
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('[Y')) log(`[page] ${t}`);
  });
  page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  const { identifier } = await page.evaluateOnNewDocument(bundle());
  injected.set(page, identifier);
}

// ---------- 탭·스크린샷 ----------

/**
 * 새 탭을 열어 반환한다. 사용 후 그 탭만 page.close()로 닫는다.
 * inject: 스크립트 주입 여부 (기본 true). url을 주면 이동까지 한다.
 */
export async function newTab(browser, url, { inject: doInject = true } = {}) {
  const page = await browser.newPage();
  if (doInject) await inject(page);
  if (url) await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

/** 스크린샷을 .samples/ 아래에 저장하고 경로를 반환한다. */
export async function screenshot(page, name = 'shot') {
  fs.mkdirSync(SAMPLES, { recursive: true });
  const file = path.join(SAMPLES, name.endsWith('.png') ? name : `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

// ---------- 조사 ----------

/**
 * GraphQL 응답을 .samples/ 아래에 저장한다. 반환된 객체의 files에 저장 경로가 쌓인다.
 * ops: 오퍼레이션 이름 배열 (예: ['HomeTimeline', 'TweetDetail']). 이동 전에 호출할 것.
 */
export function captureGraphQL(page, ops, { dir = SAMPLES } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const seen = {};
  const files = [];
  page.on('response', async (res) => {
    const m = res.url().match(/graphql\/[^/]+\/([^/?]+)/);
    if (!m || !ops.includes(m[1])) return;
    try {
      const txt = await res.text();
      const n = (seen[m[1]] = (seen[m[1]] || 0) + 1);
      const file = path.join(dir, `${m[1]}-${n}.json`);
      fs.writeFileSync(file, txt);
      files.push(file);
      console.log(`captured ${m[1]} ${txt.length}B -> ${path.relative(REPO, file)}`);
    } catch (e) {
      console.log('capture fail', m[1], e.message);
    }
  });
  return { files, seen };
}

/** 최상위 article의 HTML(svg 생략)을 반환한다. */
export function domSample(page, { limit = 4 } = {}) {
  return page.evaluate((limit) => {
    const outer = [...document.querySelectorAll('article')].filter((a) => !a.parentElement.closest('article'));
    return outer.slice(0, limit).map((a) => a.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>'));
  }, limit);
}

export function saveText(name, text) {
  fs.mkdirSync(SAMPLES, { recursive: true });
  const file = path.join(SAMPLES, name);
  fs.writeFileSync(file, text);
  return file;
}

/** 간단한 --key=value / --flag 인자 파서. */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (const a of argv) {
    if (a === '--') continue; // pnpm dev -- --only-new
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) out[m[1]] = m[2] ?? true;
    else out._.push(a);
  }
  return out;
}
