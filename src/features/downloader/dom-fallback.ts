import { SEL } from '../../x/selectors';
import type { MediaItem, TweetMedia } from './types';

const GIF_PREFIX = 'https://video.twimg.com/tweet_video/';

/** 인용 프레임 밖(본문 트윗)의 요소만 남긴다. */
function ownElements<T extends Element>(article: HTMLElement, selector: string): T[] {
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
 * 캐시에 없을 때의 마지막 수단: 화면에 렌더된 사진과 GIF만 모은다(인용 트윗 제외).
 * 쓸 만한 미디어가 없으면 null. 동영상(blob/m3u8)은 받을 수 없어 제외하며 hasUnsupportedVideo로 확인한다.
 */
export function collectFromDom(article: HTMLElement, tweetId: string, screenName: string | null): TweetMedia | null {
  const media: MediaItem[] = [];
  const seen = new Set<string>();

  for (const img of ownElements<HTMLImageElement>(article, 'img[src*="pbs.twimg.com/media/"]')) {
    const p = parsePhoto(img.getAttribute('src') ?? '');
    if (!p || seen.has(p.key)) continue;
    seen.add(p.key);
    media.push({
      type: 'photo',
      url: `https://pbs.twimg.com/media/${p.key}?format=${p.ext}&name=orig`,
      ext: p.ext,
    });
  }

  for (const v of ownElements<HTMLVideoElement>(article, `video[src^="${GIF_PREFIX}"]`)) {
    const url = v.getAttribute('src') ?? '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    media.push({ type: 'gif', url, ext: 'mp4' });
  }

  if (media.length === 0) return null;
  return { tweetId, screenName: screenName ?? 'unknown', createdAt: '', media };
}

/** 본문 트윗에 받을 수 없는 일반 동영상(blob·m3u8 등)이 있는지. */
export function hasUnsupportedVideo(article: HTMLElement): boolean {
  return ownElements<HTMLVideoElement>(article, 'video').some((v) => {
    const src = v.getAttribute('src') ?? v.querySelector('source')?.getAttribute('src') ?? '';
    return !src.startsWith(GIF_PREFIX);
  });
}
