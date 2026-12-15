import type { MediaItem, TweetMedia } from './types';

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function extOf(url: string, fallback: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(url.split(/[?#]/)[0]);
  return m ? m[1].toLowerCase() : fallback;
}

function screenNameOf(tweet: Obj): string {
  const core = isObj(tweet.core) ? tweet.core : undefined;
  if (!core) return 'unknown';
  if (typeof core.screen_name === 'string') return core.screen_name;
  const ur = isObj(core.user_results) ? core.user_results : undefined;
  const user = ur && isObj(ur.result) ? ur.result : undefined;
  if (user) {
    if (isObj(user.core) && typeof user.core.screen_name === 'string') return user.core.screen_name;
    if (isObj(user.legacy) && typeof user.legacy.screen_name === 'string') return user.legacy.screen_name;
  }
  return 'unknown';
}

function toItem(m: unknown): MediaItem | null {
  if (!isObj(m)) return null;
  const orig = isObj(m.original_info) ? m.original_info : undefined;
  const width = typeof orig?.width === 'number' ? orig.width : undefined;
  const height = typeof orig?.height === 'number' ? orig.height : undefined;
  const dims = { ...(width !== undefined && { width }), ...(height !== undefined && { height }) };
  const base = typeof m.media_url_https === 'string' ? m.media_url_https : '';

  if (m.type === 'photo') {
    if (!base) return null;
    const ext = extOf(base, 'jpg');
    return { type: 'photo', url: `${base}?format=${ext}&name=orig`, ext, ...dims };
  }
  if (m.type === 'video' || m.type === 'animated_gif') {
    const info = isObj(m.video_info) ? m.video_info : undefined;
    const variants = Array.isArray(info?.variants) ? (info.variants as unknown[]) : [];
    let best: { url: string; bitrate: number } | null = null;
    for (const v of variants) {
      if (!isObj(v) || v.content_type !== 'video/mp4' || typeof v.url !== 'string') continue;
      const bitrate = typeof v.bitrate === 'number' ? v.bitrate : 0;
      if (!best || bitrate > best.bitrate) best = { url: v.url, bitrate };
    }
    if (!best) return null;
    return { type: m.type === 'video' ? 'video' : 'gif', url: best.url, ext: 'mp4', ...dims };
  }
  return null;
}

function mediaListOf(node: Obj): unknown[] {
  // 신 구조(2026-12): 트윗 노드의 media_entities2. 구 구조: legacy.extended_entities.media
  if (Array.isArray(node.media_entities2) && node.media_entities2.length > 0) return node.media_entities2;
  const legacy = isObj(node.legacy) ? node.legacy : undefined;
  const ee = legacy && isObj(legacy.extended_entities) ? legacy.extended_entities : undefined;
  return ee && Array.isArray(ee.media) ? ee.media : [];
}

function createdAtOf(node: Obj): string {
  // 신 구조: details.created_at_ms, 구 구조: legacy.created_at
  const details = isObj(node.details) ? node.details : undefined;
  const legacy = isObj(node.legacy) ? node.legacy : undefined;
  const ms = details?.created_at_ms;
  const raw = typeof ms === 'number' ? ms : typeof ms === 'string' && /^\d+$/.test(ms) ? Number(ms) : legacy?.created_at;
  if (typeof raw === 'number' || typeof raw === 'string') {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date(0).toISOString();
}

function toTweetMedia(node: Obj): TweetMedia | null {
  if (typeof node.rest_id !== 'string') return null;
  const media = mediaListOf(node).map(toItem).filter((x): x is MediaItem => x !== null);
  if (media.length === 0) return null;
  return { tweetId: node.rest_id, screenName: screenNameOf(node), createdAt: createdAtOf(node), media };
}

/** GraphQL 응답 어디서든 트윗 노드를 재귀 탐색(인용·리트윗 포함). 같은 트윗은 한 번만. */
export function parseGraphQL(json: unknown): TweetMedia[] {
  const found = new Map<string, TweetMedia>();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 60) return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    if (!isObj(v)) return;
    const t = toTweetMedia(v);
    if (t && !found.has(t.tweetId)) found.set(t.tweetId, t);
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(json, 0);
  return [...found.values()];
}
