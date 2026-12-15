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
