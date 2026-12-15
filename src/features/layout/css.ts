import { SEL_LAYOUT as S } from '../../x/selectors';
import { NAV_ITEMS, WIDTH_PX, type LayoutState } from './options';

/** html에 붙는 속성 이름 */
export const ATTR = {
  width: 'data-y-layout-width',
  hideRight: 'data-y-layout-hide-right',
  hideNav: 'data-y-layout-hide-nav',
  hideAds: 'data-y-layout-hide-ads',
  hideWhoToFollow: 'data-y-layout-hide-wtf',
  hideForYou: 'data-y-layout-hide-foryou',
} as const;

/** 상태 → html 속성(null이면 제거) */
export function layoutAttrs(state: LayoutState): Record<string, string | null> {
  const width = state.width === 'max' || (WIDTH_PX as readonly string[]).includes(state.width) ? state.width : null;
  const nav = NAV_ITEMS.filter((n) => state.hideNav.includes(n.id)).map((n) => n.id);
  return {
    [ATTR.width]: width,
    [ATTR.hideRight]: state.hideRight ? '' : null,
    [ATTR.hideNav]: nav.length ? nav.join(' ') : null,
    [ATTR.hideAds]: state.hideAds ? '' : null,
    [ATTR.hideWhoToFollow]: state.hideWhoToFollow ? '' : null,
    [ATTR.hideForYou]: state.hideForYou ? '' : null,
  };
}

/**
 * 타임라인 셀을 줄이는 선언. display:none·height:0은 가상 스크롤이 크기를 다시 재지 않아 빈 공간이 남으므로
 * 1px로 줄여 재측정시킨다.
 */
const COLLAPSE = 'height:1px !important;overflow:hidden !important;visibility:hidden';

/**
 * 기본 프레임 폭에서 가운데 열(600px)을 뺀 나머지 = 왼쪽 메뉴 + 오른쪽 사이드바 폭.
 * x.com 기본: lg(1024~1279px) 프레임 1024px = 메뉴 72 + 600 + 사이드바 352, xl(1280px~) 1280px = 메뉴 256 + 600 + 사이드바 424.
 */
const FRAME_EXTRA = {
  lg: { withAside: 424, navOnly: 72 },
  xl: { withAside: 680, navOnly: 256 },
} as const;

/** 고정 CSS 한 벌. 실제 적용 여부는 html 속성이 정한다. */
export function buildLayoutCss(): string {
  const w = `html[${ATTR.width}]`;
  const max = `html[${ATTR.width}="max"]`;
  const hide = `html[${ATTR.hideRight}]`;
  // 폭 또는 사이드바 숨김이 켜져 있고 '화면에 맞춤'이 아닐 때: 프레임 최대 폭을 '가운데 열 + 기본 나머지 폭'으로 맞춰
  // 메뉴·가운데 열·사이드바가 기본처럼 붙은 채 한 덩어리로 화면 가운데에 오게 한다.
  const sized = `html:is([${ATTR.width}],[${ATTR.hideRight}]):not([${ATTR.width}="max"])`;
  const sizedHide = `${hide}:not([${ATTR.width}="max"])`;
  const frameRules = (e: { withAside: number; navOnly: number }): string[] => [
    `${sized} ${S.appFrame}{max-width:calc(var(--y-w) + ${e.withAside}px) !important}`,
    `${sizedHide} ${S.appFrame}{max-width:calc(var(--y-w) + ${e.navOnly}px) !important}`,
  ];
  const rules: string[] = [];

  for (const px of WIDTH_PX) rules.push(`html[${ATTR.width}="${px}"]{--y-w:${px}px}`);
  rules.push(
    // 폭을 고르지 않고 사이드바만 숨기면 기본 폭(600px) 기준으로 프레임을 줄인다
    `${hide}:not([${ATTR.width}]){--y-w:600px}`,
    `${w} ${S.appFrame}{--x-main-column-width:var(--y-w) !important;--x-timeline-max-width:100%}`,
    `${w} ${S.main}{max-width:var(--y-w) !important}`,
    `${max} ${S.appFrame}{max-width:none !important;--x-main-column-width:100% !important}`,
    `${max} ${S.main}{max-width:none !important}`,
    `@media (min-width:1024px){`,
    ...frameRules(FRAME_EXTRA.lg),
    `${w} ${S.columns}{grid-template-columns:minmax(min(600px,100%),var(--y-w)) minmax(350px,1fr) !important}`,
    `${max} ${S.columns}{grid-template-columns:minmax(0,1fr) 350px !important}`,
    `${hide} ${S.columns}{grid-template-columns:minmax(0,1fr) !important}`,
    `}`,
    `@media (min-width:1280px){`,
    ...frameRules(FRAME_EXTRA.xl),
    `}`,
    `${hide} ${S.aside}{display:none !important}`,
  );

  for (const n of NAV_ITEMS) {
    rules.push(`html[${ATTR.hideNav}~="${n.id}"] ${S.navLink(n.href)}{display:none !important}`);
  }

  rules.push(
    `html[${ATTR.hideAds}] ${S.adCell}{${COLLAPSE}}`,
    `html[${ATTR.hideWhoToFollow}] ${S.whoToFollowCell}{${COLLAPSE}}`,
    `html[${ATTR.hideForYou}] ${S.forYouTab}{display:none !important}`,
  );
  return rules.join('\n');
}
