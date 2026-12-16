import { SEL, SEL_FEED, SEL_LAYOUT, SEL_MEDIA_VIEWER, X_PATH } from './selectors';

/**
 * 제보용 진단: 선택자 점검, 프론트엔드 판별, 경로·속성 값 마스킹.
 * X가 DOM을 바꾸면 어떤 선택자가 깨졌는지 한눈에 보이게 하는 것이 목적이다.
 */

export interface SelectorCheck {
  group: string;
  name: string;
  selector: string;
  count: number;
  error?: string;
}

const ACTIONS = ['reply', 'retweet', 'like', 'share'] as const;

function entries(): { group: string; name: string; selector: string }[] {
  const list: { group: string; name: string; selector: string }[] = [];
  const add = (group: string, obj: Record<string, unknown>) => {
    for (const [name, v] of Object.entries(obj)) {
      if (typeof v === 'string') list.push({ group, name, selector: v });
      else if (typeof v === 'function') {
        if (group === 'SEL_LAYOUT' && name === 'navLink') {
          for (const [key, path] of Object.entries(X_PATH)) {
            list.push({ group, name: `navLink(${key})`, selector: SEL_LAYOUT.navLink(path) });
          }
        } else if (group === 'SEL_LAYOUT' && name === 'actionItem') {
          for (const a of ACTIONS) list.push({ group, name: `actionItem(${a})`, selector: SEL_LAYOUT.actionItem(a) });
        }
      }
    }
  };
  add('SEL', SEL);
  add('SEL_MEDIA_VIEWER', SEL_MEDIA_VIEWER);
  add('SEL_LAYOUT', SEL_LAYOUT);
  add('SEL_FEED', SEL_FEED);
  return list;
}

/** 모든 문자열 선택자를 센다. 함수형 선택자는 대표 인자로 펼친다. 잘못된 선택자는 count 0 + error */
export function checkSelectors(root: ParentNode = document): SelectorCheck[] {
  return entries().map((e) => {
    try {
      return { ...e, count: root.querySelectorAll(e.selector).length };
    } catch (err) {
      return { ...e, count: 0, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

export type Frontend = 'new' | 'legacy' | 'mixed' | 'unknown';

/** new 신호: [data-app-frame], [data-slot]. legacy 신호: 예전 UI 구조. 둘 다 있으면 mixed, 없으면 unknown */
export function detectFrontend(root: ParentNode = document): { kind: Frontend; signals: string[] } {
  const has = (sel: string): boolean => {
    try {
      return root.querySelector(sel) !== null;
    } catch {
      return false;
    }
  };
  const newSel = ['[data-app-frame]', '[data-slot]'];
  const legacySel = [
    '#react-root [data-testid="primaryColumn"]',
    '#layers',
    '[data-testid="swipe-to-dismiss"]',
    'article[data-testid="tweet"]',
  ];
  const n = newSel.filter(has);
  const l = legacySel.filter(has);
  const kind: Frontend = n.length && l.length ? 'mixed' : n.length ? 'new' : l.length ? 'legacy' : 'unknown';
  return { kind, signals: [...n, ...l] };
}

/** X 고정 경로의 첫 마디(사용자 이름이 아님) */
const FIXED_FIRST = new Set([
  'i',
  'home',
  'explore',
  'search',
  'notifications',
  'settings',
  'compose',
  'messages',
  'hashtag',
  'intent',
  'login',
  'logout',
  'signup',
  'tos',
  'privacy',
  'jobs',
  ...Object.values(X_PATH).map((p) => p.split('/')[1]),
]);

/** 6자리 이상 숫자(트윗·사용자·대화 id)를 '{id}'로 */
const maskDigits = (s: string): string => s.replace(/\d{6,}/g, '{id}');

/** 경로의 사용자 이름·트윗 id를 가린다. 쿼리·해시는 버린다 */
export function maskXPath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0];
  const segs = path.split('/').filter(Boolean);
  if (segs.length === 0) return '/';
  const out: string[] = [];
  const fixed = FIXED_FIRST.has(segs[0]);
  segs.forEach((seg, i) => {
    if (fixed) {
      // /i/status/123, /messages/123-456 같은 고정 경로 속 긴 숫자 id만 가린다
      out.push(maskDigits(seg));
    } else if (i === 0) out.push('{user}');
    else if (segs[i - 1] === 'status') out.push('{id}');
    else out.push(maskDigits(seg));
  });
  return `/${out.join('/')}`;
}

const X_HOST = /(^|\.)(x|twitter)\.com$/;
const MASKED_ATTRS = new Set(['href', 'data-href', 'src']);

/**
 * describeElement용 maskValue: href·data-href·src는 URL이면 경로만 마스킹, 외부 도메인은 origin만.
 * 그 밖의 값(id, data-testid 등)은 긴 숫자 id를 가리고, 예전 UI의 `UserAvatar-Container-<사용자 이름>`은 이름을 가린다
 */
export function maskXValue(attr: string, value: string): string | null {
  if (!MASKED_ATTRS.has(attr)) {
    const v = maskDigits(value);
    return attr === 'data-testid' ? v.replace(/^(UserAvatar-Container-).+$/, '$1{user}') : v;
  }
  if (value.startsWith('#') || value.startsWith('data:') || value.startsWith('blob:')) {
    return value.startsWith('#') ? value : value.split(',')[0];
  }
  try {
    const u = new URL(value, 'https://x.com');
    if (!X_HOST.test(u.hostname)) return u.origin;
    return maskXPath(u.pathname);
  } catch {
    return null;
  }
}
