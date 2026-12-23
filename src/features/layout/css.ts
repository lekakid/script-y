import { SEL_LAYOUT as S } from '@/x/selectors';
import { ACTION_ITEMS, ASIDE_ITEMS, NAV_ITEMS, WIDTH_PX, type LayoutState } from './options';

/** html에 붙는 속성 이름 */
export const ATTR = {
  width: 'data-y-layout-width',
  hideRight: 'data-y-layout-hide-right',
  hideAside: 'data-y-layout-hide-aside',
  hideNav: 'data-y-layout-hide-nav',
  hideAction: 'data-y-layout-hide-action',
  /** 화면 편집 모드 중에만 붙는다. 있으면 숨김 규칙이 꺼진다 */
  editing: 'data-y-layout-editing',
} as const;

/** 상태 → html 속성(null이면 제거) */
export function layoutAttrs(state: LayoutState): Record<string, string | null> {
  const width = state.width === 'max' || (WIDTH_PX as readonly string[]).includes(state.width) ? state.width : null;
  const nav = NAV_ITEMS.filter((n) => state.hideNav.includes(n.id)).map((n) => n.id);
  const aside = ASIDE_ITEMS.filter((a) => state.hideAside.includes(a.id)).map((a) => a.id);
  const action = ACTION_ITEMS.filter((a) => state.hideAction.includes(a.id)).map((a) => a.id);
  return {
    [ATTR.width]: width,
    [ATTR.hideRight]: state.hideRight ? '' : null,
    [ATTR.hideAside]: aside.length ? aside.join(' ') : null,
    [ATTR.hideNav]: nav.length ? nav.join(' ') : null,
    [ATTR.hideAction]: action.length ? action.join(' ') : null,
  };
}

/**
 * 기본 프레임 폭에서 가운데 열(600px)을 뺀 나머지 = 왼쪽 메뉴 + 오른쪽 사이드바 폭.
 * x.com 기본: lg(1024~1279px) 프레임 1024px = 메뉴 72 + 600 + 사이드바 352, xl(1280px~) 1280px = 메뉴 256 + 600 + 사이드바 424.
 */
const FRAME_EXTRA = {
  lg: { withAside: 424, navOnly: 72 },
  xl: { withAside: 680, navOnly: 256 },
} as const;

/** 구버전 UI: 오른쪽 사이드바 열의 몫(기본 틀 1050px - 가운데 열 600px) */
const LEGACY_ASIDE_EXTRA = 450;

/** 구버전 UI 폭 규칙. 사이드바가 있는 화면만 걸리고, 헤더와 main이 남는 공간을 나눠 전체가 가운데 정렬된다 */
function legacyWidthRules(c: { w: string; max: string; sized: string; sizedHide: string }): string[] {
  const full = `calc(var(--y-w) + ${LEGACY_ASIDE_EXTRA}px)`;
  const column = 'flex:1 1 0 !important;width:auto !important;min-width:0 !important';
  return [
    `@media (min-width:1024px){`,
    `${c.sized} ${S.legacyMain}{flex:1 1 ${full} !important;min-width:0 !important}`,
    `${c.sized} ${S.legacyFrame}{width:min(100%,${full}) !important;min-width:0 !important}`,
    `${c.sized} ${S.legacyPrimary}{${column};max-width:var(--y-w) !important}`,
    `${c.sizedHide} ${S.legacyMain}{flex-basis:var(--y-w) !important}`,
    `${c.sizedHide} ${S.legacyFrame}{width:min(100%,var(--y-w)) !important}`,
    `${c.max} ${S.legacyHeader}{flex:0 0 auto !important}`,
    `${c.max} ${S.legacyMain}{flex:1 1 auto !important;min-width:0 !important}`,
    `${c.max} ${S.legacyFrame}{width:100% !important;min-width:0 !important}`,
    `${c.max} ${S.legacyPrimary}{${column};max-width:none !important}`,
    `${c.w} ${S.legacyListWrap}{max-width:100% !important}`,
    `}`,
  ];
}

/** 고정 CSS 한 벌. 실제 적용 여부는 html 속성이 정한다. */
export function buildLayoutCss(): string {
  const w = `html[${ATTR.width}]`;
  const max = `html[${ATTR.width}="max"]`;
  const ne = `:not([${ATTR.editing}])`;
  const hide = `html[${ATTR.hideRight}]${ne}`;
  // 폭 또는 사이드바 숨김이 켜져 있고 '화면에 맞춤'이 아닐 때: 프레임 최대 폭을 '가운데 열 + 기본 나머지 폭'으로 맞춰
  // 메뉴·가운데 열·사이드바가 기본처럼 붙은 채 한 덩어리로 화면 가운데에 오게 한다.
  const sized = `html:is([${ATTR.width}],[${ATTR.hideRight}]${ne}):not([${ATTR.width}="max"])`;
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
    ...legacyWidthRules({ w, max, sized, sizedHide }),
  );

  for (const a of ASIDE_ITEMS) {
    rules.push(`html[${ATTR.hideAside}~="${a.id}"]${ne} ${a.selector}{display:none !important}`);
  }
  for (const n of NAV_ITEMS) {
    rules.push(`html[${ATTR.hideNav}~="${n.id}"]${ne} ${S.navLink(n.href)}{display:none !important}`);
  }
  for (const a of ACTION_ITEMS) {
    rules.push(`html[${ATTR.hideAction}~="${a.id}"]${ne} ${a.selector}{display:none !important}`);
  }

  // 편집 모드: 숨김 대상은 지우지 않고 반투명 + 빨간 빗금으로 표시, 대상 위에서는 손가락 커서
  const ed = `html[${ATTR.editing}]`;
  const mark =
    'opacity:.45 !important;background:repeating-linear-gradient(45deg,rgba(244,33,46,.18) 0 6px,transparent 6px 12px) !important;outline:1px dashed rgba(244,33,46,.6) !important;outline-offset:-1px !important';
  const targets = [
    S.aside,
    ...ASIDE_ITEMS.map((a) => a.selector),
    ...NAV_ITEMS.map((n) => S.navLink(n.href)),
    ...ACTION_ITEMS.map((a) => a.selector),
  ];
  rules.push(
    `${ed}[${ATTR.hideRight}] ${S.aside}{${mark}}`,
  );
  for (const a of ASIDE_ITEMS) rules.push(`${ed}[${ATTR.hideAside}~="${a.id}"] ${a.selector}{${mark}}`);
  for (const n of NAV_ITEMS) rules.push(`${ed}[${ATTR.hideNav}~="${n.id}"] ${S.navLink(n.href)}{${mark}}`);
  for (const a of ACTION_ITEMS) rules.push(`${ed}[${ATTR.hideAction}~="${a.id}"] ${a.selector}{${mark}}`);
  rules.push(`${ed} :is(${targets.join(',')}){cursor:pointer !important}`);
  return rules.join('\n');
}
