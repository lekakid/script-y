import { SEL } from '../../x/selectors';
import type { MediaItem, TweetMedia } from './types';

const GIF_PREFIX = 'https://video.twimg.com/tweet_video/';
const VIDEO_THUMB_SEL = 'img[src*="pbs.twimg.com/ext_tw_video_thumb/"],img[src*="pbs.twimg.com/amplify_video_thumb/"]';
const MEDIA_IMG_SEL = `img[src*="pbs.twimg.com/media/"],img[src*="pbs.twimg.com/tweet_video_thumb/"],${VIDEO_THUMB_SEL}`;

/** 수집 범위: own = 인용 프레임 밖(본 트윗), quote = 첫 인용 프레임 안. */
export type MediaScope = 'own' | 'quote';

/** 범위에 속한 요소만 남긴다. */
function scopedElements<T extends Element>(article: HTMLElement, scope: MediaScope, selector: string): T[] {
  if (scope === 'quote') {
    const frame = article.querySelector(SEL.quoteFrame);
    return frame ? Array.from(frame.querySelectorAll<T>(selector)) : [];
  }
  return Array.from(article.querySelectorAll<T>(selector)).filter((el) => !el.closest(SEL.quoteFrame));
}

function parsePhoto(src: string): { key: string; ext: string } | null {
  let u: URL;
  try {
    u = new URL(src, 'https://pbs.twimg.com');
  } catch {
    return null;
  }
  const m = u.pathname.match(/^\/media\/([^/.?]+)(?:\.([a-z0-9]+))?$/i);
  if (!m) return null;
  const ext = (u.searchParams.get('format') ?? m[2] ?? 'jpg').toLowerCase();
  return { key: m[1], ext };
}

/**
 * 캐시에 없을 때의 마지막 수단: 화면에 렌더된 사진과 GIF만 모은다(scope로 본 트윗/인용 트윗 구분).
 * 쓸 만한 미디어가 없으면 null. 동영상(blob/m3u8)은 받을 수 없어 제외하며 hasUnsupportedVideo로 확인한다.
 */
export function collectFromDom(article: HTMLElement, scope: MediaScope, tweetId: string, screenName: string | null): TweetMedia | null {
  const media: MediaItem[] = [];
  const seen = new Set<string>();

  for (const img of scopedElements<HTMLImageElement>(article, scope, 'img[src*="pbs.twimg.com/media/"]')) {
    const p = parsePhoto(img.getAttribute('src') ?? '');
    if (!p || seen.has(p.key)) continue;
    seen.add(p.key);
    media.push({
      type: 'photo',
      url: `https://pbs.twimg.com/media/${p.key}?format=${p.ext}&name=orig`,
      ext: p.ext,
    });
  }

  for (const v of scopedElements<HTMLVideoElement>(article, scope, `video[src^="${GIF_PREFIX}"]`)) {
    const url = v.getAttribute('src') ?? '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    media.push({ type: 'gif', url, ext: 'mp4' });
  }

  if (media.length === 0) return null;
  return { tweetId, screenName: screenName ?? 'unknown', createdAt: '', media };
}

/**
 * 범위 안에 받을 수 없는 동영상이 있는지: GIF가 아닌 video 요소, 또는 동영상 썸네일 이미지.
 * 인용 프레임 안의 동영상은 video 없이 썸네일 img만 렌더된다.
 */
export function hasUnsupportedVideo(article: HTMLElement, scope: MediaScope): boolean {
  const video = scopedElements<HTMLVideoElement>(article, scope, 'video').some((v) => {
    const src = v.getAttribute('src') ?? v.querySelector('source')?.getAttribute('src') ?? '';
    return !src.startsWith(GIF_PREFIX);
  });
  return video || scopedElements(article, scope, VIDEO_THUMB_SEL).length > 0;
}

/** 범위 안에 미디어(사진·GIF·동영상 썸네일·video)가 렌더돼 있는지. 프로필 사진은 제외. */
export function hasMediaInDom(article: HTMLElement, scope: MediaScope): boolean {
  return scopedElements(article, scope, `${MEDIA_IMG_SEL},video`).length > 0;
}

export interface VisiblePhoto {
  /** 트윗 미디어 전체 순서(/photo/N의 N, 1부터) */
  index: number;
  /** orig URL */
  url: string;
  /** 화면에 렌더된 img의 주소(작은 크기, 메뉴 섬네일용) */
  thumb: string;
  /** 링크 면적 중 실제로 보이는 비율(0~1) */
  ratio: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** rect가 clips(모두 교집합) 안에서 보이는 면적 비율. rect 면적이 0이면 0. */
export function visibleRatio(rect: Box, clips: Box[]): number {
  const area = (rect.right - rect.left) * (rect.bottom - rect.top);
  if (!(area > 0)) return 0;
  let { left, top, right, bottom } = rect;
  for (const c of clips) {
    left = Math.max(left, c.left);
    top = Math.max(top, c.top);
    right = Math.min(right, c.right);
    bottom = Math.min(bottom, c.bottom);
  }
  if (right <= left || bottom <= top) return 0;
  return ((right - left) * (bottom - top)) / area;
}

/**
 * 범위 안에서 지금 화면에 보이는 사진(가로 캐러셀 포함). 링크의 보이는 비율이 0.5 이상인 것만,
 * index 오름차순·중복 제거. 보이는 영역은 overflow가 visible이 아닌 조상과 뷰포트로 자른다.
 */
export function visiblePhotos(article: HTMLElement, scope: MediaScope): VisiblePhoto[] {
  const out = new Map<number, VisiblePhoto>();
  const viewport: Box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  for (const a of scopedElements<HTMLAnchorElement>(article, scope, 'a[href*="/photo/"]')) {
    const img = a.querySelector<HTMLImageElement>('img[src*="pbs.twimg.com/media/"]');
    if (!img) continue;
    const m = (a.getAttribute('href') ?? '').match(/\/photo\/(\d+)/);
    const p = parsePhoto(img.getAttribute('src') ?? '');
    if (!m || !p) continue;
    const index = Number(m[1]);
    if (out.has(index)) continue;
    const clips: Box[] = [viewport];
    for (let el = a.parentElement; el; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') clips.push(el.getBoundingClientRect());
      if (el === article) break;
    }
    const ratio = visibleRatio(a.getBoundingClientRect(), clips);
    if (ratio < 0.5) continue;
    out.set(index, { index, url: `https://pbs.twimg.com/media/${p.key}?format=${p.ext}&name=orig`, thumb: img.currentSrc || img.src, ratio });
  }
  return [...out.values()].sort((x, y) => x.index - y.index);
}
