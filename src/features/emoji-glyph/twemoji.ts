import twemoji from '@twemoji/api';
import { requestText } from './gm-request';

/** Twemoji 버전은 여기 한 곳에서 정한다(package.json의 @twemoji/api 버전과 같게 유지) */
export const TWEMOJI_VERSION = '17.0.3';
export const TWEMOJI_CLASS = 'y-twemoji';
export const TWEMOJI_CODE_ATTR = 'data-y-twemoji';

const BASE = `https://cdn.jsdelivr.net/gh/jdecked/twemoji@${TWEMOJI_VERSION}/assets/svg/`;
const REQUEST_TIMEOUT_MS = 15000;
/** 실제 이미지가 도착하기 전까지 쓰는 1x1 투명 GIF */
const PLACEHOLDER_SRC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** 네트워크 오류가 이 횟수만큼 쌓인 코드는 이 페이지에서 더 시도하지 않는다 */
const MAX_FAILURES = 2;

/** CDN에 해당 코드의 파일이 없을 때(404). 네트워크 오류와 구분한다 */
export class AssetMissingError extends Error {
  readonly missing = true;
  constructor(code: string) {
    super(`Twemoji asset not found: ${code}`);
    this.name = 'AssetMissingError';
  }
}

/** 코드 → data URL을 돌려주는 함수. 기본은 GM_xmlhttpRequest(테스트에서 setLoader로 바꾼다) */
export type DataUrlLoader = (code: string) => Promise<string>;

/** x.com CSP가 jsDelivr img를 막으므로 GM_xmlhttpRequest로 SVG를 받아 data URL로 만든다 */
const gmLoader: DataUrlLoader = async (code) => {
  let res: { status: number; text: string };
  try {
    res = await requestText(`${BASE}${code}.svg`, REQUEST_TIMEOUT_MS);
  } catch (e) {
    throw new Error(`Twemoji asset request failed: ${code} (${(e as Error).message})`);
  }
  if (res.status >= 200 && res.status < 300) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(res.text);
  if (res.status === 404) throw new AssetMissingError(code);
  throw new Error(`Twemoji asset request failed: ${code} (HTTP ${res.status})`);
};

let loader: DataUrlLoader = gmLoader;
/** 코드 → Promise. 404는 영구히 남기고 네트워크 오류는 지워 다시 시도할 수 있게 한다 */
const promises = new Map<string, Promise<string>>();
/** 이미 받아 둔 코드 → data URL */
const dataUrls = new Map<string, string>();
/** 요청 중인 코드 */
const resolving = new Set<string>();
/** CDN에 없거나 반복 실패한 코드(이모지 조각으로 만들지 않는다) */
const missingCodes = new Set<string>();
const failureCounts = new Map<string, number>();
const unavailableListeners = new Set<(code: string) => void>();

/** 상태를 비우고 로더를 바꾼다(테스트용). 인자가 없으면 기본 로더 */
export function setLoader(fn: DataUrlLoader = gmLoader): void {
  loader = fn;
  promises.clear();
  dataUrls.clear();
  resolving.clear();
  missingCodes.clear();
  failureCounts.clear();
}

/** 로딩이 실패한 코드를 알려 준다(404·실패 누적이면 missing). 받은 쪽이 해당 이모지를 글자로 되돌린다 */
export function onUnavailable(fn: (code: string) => void): () => void {
  unavailableListeners.add(fn);
  return () => unavailableListeners.delete(fn);
}

function loadDataUrl(code: string): Promise<string> {
  const cached = promises.get(code);
  if (cached) return cached;
  const p = loader(code);
  promises.set(code, p);
  p.catch((e: unknown) => {
    if (!(e as { missing?: boolean })?.missing && promises.get(code) === p) promises.delete(code);
  });
  return p;
}

export function imagesOfCode(code: string): HTMLImageElement[] {
  return Array.from(document.querySelectorAll<HTMLImageElement>(`img.${TWEMOJI_CLASS}[${TWEMOJI_CODE_ATTR}="${code}"]`));
}

function requestImage(code: string): void {
  if (resolving.has(code) || dataUrls.has(code)) return;
  resolving.add(code);
  loadDataUrl(code).then(
    (url) => {
      resolving.delete(code);
      dataUrls.set(code, url);
      for (const img of imagesOfCode(code)) if (img.src !== url) img.src = url;
    },
    (e: unknown) => {
      resolving.delete(code);
      const failures = (failureCounts.get(code) ?? 0) + 1;
      failureCounts.set(code, failures);
      if ((e as { missing?: boolean })?.missing || failures >= MAX_FAILURES) missingCodes.add(code);
      for (const fn of [...unavailableListeners]) fn(code);
    },
  );
}

export interface EmojiMatch {
  index: number;
  raw: string;
  /** twemoji 파일 이름(확장자 제외) */
  code: string;
}

/** twemoji의 icon 계산(parse의 callback으로 받는 iconId)을 그대로 쓴다. 재구현하지 않는다 */
function iconIdOf(raw: string): string {
  let id = '';
  twemoji.parse(raw, {
    callback: (icon) => {
      id = icon;
      return false;
    },
  });
  return id;
}

/** 텍스트 안의 이모지(twemoji.replace와 같은 판별)를 찾는다. 코드가 없는 조각(홀로 남은 VS16)과 missing 코드는 뺀다 */
export function findEmoji(text: string): EmojiMatch[] {
  const out: EmojiMatch[] = [];
  if (!twemoji.test(text)) return out;
  twemoji.replace(text, (raw: string, ...args: unknown[]) => {
    const index = args[args.length - 2] as number;
    const code = iconIdOf(raw);
    if (code && !missingCodes.has(code)) out.push({ index, raw, code });
    return raw;
  });
  return out;
}

/** 이모지가 하나라도 있는지(missing 코드 제외) */
export function hasEmoji(text: string): boolean {
  return twemoji.test(text) && findEmoji(text).length > 0;
}

/** 이모지 img를 만든다. 이미지가 아직 없으면 자리표시자를 넣고 받아 오는 대로 같은 코드의 모든 img를 갱신한다 */
export function createEmojiImg(raw: string, code: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = TWEMOJI_CLASS;
  img.alt = raw;
  img.setAttribute('draggable', 'false');
  img.setAttribute(TWEMOJI_CODE_ATTR, code);
  const url = dataUrls.get(code);
  img.src = url ?? PLACEHOLDER_SRC;
  if (!url) requestImage(code);
  return img;
}

/**
 * 복사할 때 이모지 이미지를 원래 글자로 되돌린다.
 * Chrome은 글만 복사할 때 img의 alt를 넣지 않아 이모지가 빠지기 때문이다.
 */
export function handleCopy(event: ClipboardEvent): void {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || !event.clipboardData) return;

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < selection.rangeCount; i++) fragment.appendChild(selection.getRangeAt(i).cloneContents());
  const images = fragment.querySelectorAll<HTMLImageElement>(`img.${TWEMOJI_CLASS}`);
  if (images.length === 0) return;
  images.forEach((img) => img.replaceWith(img.alt));

  // innerText로 줄바꿈을 살리려면 렌더링되어야 하므로 화면 밖에 잠시 붙였다 뗀다
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-99999px;top:0;white-space:normal;';
  container.appendChild(fragment);
  document.body.appendChild(container);
  const text = container.innerText;
  const html = container.innerHTML;
  container.remove();

  event.clipboardData.setData('text/plain', text);
  event.clipboardData.setData('text/html', html);
  event.preventDefault();
}
