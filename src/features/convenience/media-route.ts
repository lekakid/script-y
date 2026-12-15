/** 사용자 이름이 아닌 최상위 경로 */
const RESERVED = new Set([
  'i', 'home', 'explore', 'notifications', 'messages', 'settings', 'search', 'compose',
  'login', 'logout', 'signup', 'intent', 'share', 'hashtag', 'tos', 'privacy', 'about',
  'jobs', 'download', 'account', 'support', 'lists', 'topics', 'communities',
]);

const MEDIA_RE = /^\/([A-Za-z0-9_]{1,15})\/media\/?$/;

/** 프로필 미디어 탭 경로(`/<user>/media`, 끝 슬래시 허용)인지 */
export function isProfileMediaPath(pathname: string): boolean {
  const m = MEDIA_RE.exec(pathname);
  return !!m && !RESERVED.has(m[1].toLowerCase());
}

/** 사진 보기로 바꿔야 하는 이동인지: 미디어 탭이고 filter가 없고 경로가 바뀐(또는 첫 로드) 경우 */
export function shouldSwitchToPhoto(url: URL, prev: URL | null): boolean {
  if (!isProfileMediaPath(url.pathname)) return false;
  if (url.searchParams.has('filter')) return false;
  return !prev || prev.pathname !== url.pathname;
}

/** 기존 search·hash를 보존하고 filter=photo를 붙인 경로 */
export function photoUrl(url: URL): string {
  const next = new URL(url.href);
  next.searchParams.set('filter', 'photo');
  return next.pathname + next.search + next.hash;
}
