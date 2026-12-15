import { SEL, SEL_MEDIA_VIEWER } from './selectors';

const STATUS_RE = /^\/([^/]+)\/status\/(\d+)(?:\/|$)/;
const MEDIA_VIEWER_RE = /^\/([^/]+)\/status\/(\d+)\/(?:photo|video)\/(\d+)\/?$/;

/** 경로가 미디어 보기 화면(/<user>/status/<id>/photo|video/<n>)이면 그 트윗의 id·screen_name·n(index, 1부터). 아니면 null. */
export function getMediaViewerTweet(pathname: string = location.pathname): { id: string; screenName: string; index: number } | null {
  const m = pathname.match(MEDIA_VIEWER_RE);
  return m ? { id: m[2], screenName: m[1], index: Number(m[3]) } : null;
}

/** 현재 URL이 미디어 보기 화면이면 그 트윗 ID. */
export function getMediaViewerTweetId(): string | null {
  return getMediaViewerTweet()?.id ?? null;
}

/** 요소가 미디어 보기 모달 안에 있는지. */
export function isInMediaViewer(el: Element): boolean {
  return !!el.closest(SEL_MEDIA_VIEWER.surface);
}

function inQuote(el: Element): boolean {
  return !!el.closest(SEL.quoteFrame);
}

function pathOf(a: HTMLAnchorElement): string {
  return new URL(a.href, location.href).pathname;
}

/** 본문 트윗의 /<user>/status/<id> 링크 매치. 인용 프레임 안의 링크는 제외. */
function statusMatch(article: HTMLElement): RegExpMatchArray | null {
  // 1순위: 작성 시각 링크(타임라인). 2순위: 첫 status 링크(상세 화면 본문 등, 시각 링크 id가 없는 경우).
  // 실제 x.com 샘플 DOM으로 확인함(인용 프레임이 있는 샘플은 없어 설명에 근거).
  const times = Array.from(article.querySelectorAll<HTMLAnchorElement>(SEL.timeLink)).filter((a) => !inQuote(a));
  const links = Array.from(article.querySelectorAll<HTMLAnchorElement>(SEL.statusLink)).filter((a) => !inQuote(a));
  for (const a of [...times, ...links]) {
    const m = pathOf(a).match(STATUS_RE);
    if (m) return m;
  }
  return null;
}

/** 본문 트윗 ID. 못 얻으면 null. */
export function getTweetId(article: HTMLElement): string | null {
  return statusMatch(article)?.[2] ?? null;
}

/** screen_name(@ 없이). 못 얻으면 null. */
export function getTweetAuthor(article: HTMLElement): string | null {
  const authors = Array.from(article.querySelectorAll<HTMLElement>(SEL.author)).filter((a) => !inQuote(a));
  for (const el of authors) {
    const a = el.querySelector<HTMLAnchorElement>('a[href^="/"]');
    const name = a ? pathOf(a).split('/')[1] : '';
    if (name) return name;
  }
  return statusMatch(article)?.[1] ?? null;
}

/** 첫 인용 트윗(인용 프레임의 data-href, 없으면 프레임 안 첫 status 링크). 없으면 null. */
export function getQuotedTweet(article: HTMLElement): { id: string; screenName: string } | null {
  const frame = article.querySelector<HTMLElement>(SEL.quoteFrame);
  if (!frame) return null;
  const hrefs: string[] = [];
  const dataHref = frame.getAttribute('data-href');
  if (dataHref) hrefs.push(dataHref);
  for (const a of Array.from(frame.querySelectorAll<HTMLAnchorElement>(SEL.statusLink))) hrefs.push(pathOf(a));
  for (const h of hrefs) {
    let path = h;
    try {
      path = new URL(h, location.href).pathname;
    } catch {
      // 상대 경로 그대로 시도
    }
    const m = path.match(STATUS_RE);
    if (m) return { id: m[2], screenName: m[1] };
  }
  return null;
}

/** 답글·재게시·좋아요 등이 모인 액션 바(미디어 플레이어의 role=group은 제외). */
export function getActionBar(article: HTMLElement): HTMLElement | null {
  const groups = article.querySelectorAll<HTMLElement>(SEL.actionBar);
  for (const g of Array.from(groups)) {
    if (inQuote(g)) continue;
    if (g.querySelector(SEL.engagement)) return g;
  }
  return null;
}
