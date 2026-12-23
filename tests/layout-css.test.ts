import { describe, expect, it } from 'vitest';
import { buildLayoutCss, layoutAttrs } from '@/features/layout/css';
import { ASIDE_ITEMS, NAV_ITEMS, type LayoutState } from '@/features/layout/options';
import { SEL_LAYOUT } from '@/x/selectors';

const base: LayoutState = {
  width: '',
  hideRight: false,
  hideAside: [],
  hideNav: [],
  hideAction: [],
};

describe('layoutAttrs', () => {
  it('기본 상태는 모든 속성이 null', () => {
    expect(Object.values(layoutAttrs(base)).every((v) => v === null)).toBe(true);
  });
  it('폭: 유효한 값만 속성으로', () => {
    expect(layoutAttrs({ ...base, width: '800' })['data-y-layout-width']).toBe('800');
    expect(layoutAttrs({ ...base, width: 'max' })['data-y-layout-width']).toBe('max');
    expect(layoutAttrs({ ...base, width: '123' })['data-y-layout-width']).toBeNull();
  });
  it('불리언 속성은 빈 문자열', () => {
    const a = layoutAttrs({ ...base, hideRight: true });
    expect(a['data-y-layout-hide-right']).toBe('');
  });
  it('사이드바 블록은 공백 구분 id 목록(정의 순서, 모르는 id 제외, 비면 null)', () => {
    expect(layoutAttrs({ ...base, hideAside: ['related', 'wtf', 'bogus', 'search', 'trends'] })['data-y-layout-hide-aside']).toBe(
      'search trends wtf related',
    );
    expect(layoutAttrs({ ...base, hideAside: ['bogus'] })['data-y-layout-hide-aside']).toBeNull();
    expect(layoutAttrs(base)['data-y-layout-hide-aside']).toBeNull();
  });
  it('메뉴는 공백 구분 id 목록(정의 순서, 모르는 id 제외)', () => {
    expect(layoutAttrs({ ...base, hideNav: ['grok', 'bogus', 'explore'] })['data-y-layout-hide-nav']).toBe('explore grok');
  });
  it('게시물 액션 버튼도 공백 구분 id 목록(정의 순서, 모르는 id 제외)', () => {
    expect(layoutAttrs({ ...base, hideAction: ['grok', 'bogus', 'like'] })['data-y-layout-hide-action']).toBe('like grok');
  });
});

describe('buildLayoutCss', () => {
  const css = buildLayoutCss();
  it('모든 메뉴 href와 id가 들어 있다', () => {
    for (const n of NAV_ITEMS) {
      expect(css).toContain(SEL_LAYOUT.navLink(n.href));
      expect(css).toContain(`~="${n.id}"`);
    }
  });
  it('사이드바 블록별 숨김·편집 표시 규칙이 있다', () => {
    const ne = ':not([data-y-layout-editing])';
    for (const a of ASIDE_ITEMS) {
      expect(css).toContain(`html[data-y-layout-hide-aside~="${a.id}"]${ne} ${a.selector}{display:none !important}`);
      expect(css).toContain(`html[data-y-layout-editing][data-y-layout-hide-aside~="${a.id}"] ${a.selector}{opacity`);
      expect(css).toContain(a.selector);
    }
  });
  it('모든 폭 값이 들어 있다', () => {
    for (const px of ['700', '800', '900', '1000']) expect(css).toContain(`[data-y-layout-width="${px}"]{--y-w:${px}px}`);
    expect(css).toContain('[data-y-layout-width="max"]');
  });
  it('프레임 폭은 가운데 열 + 기본 나머지 폭(양쪽 열이 붙은 채 가운데 정렬)', () => {
    for (const extra of [424, 72, 680, 256]) expect(css).toContain(`max-width:calc(var(--y-w) + ${extra}px)`);
    expect(css).toContain('[data-y-layout-hide-right]:not([data-y-layout-editing]):not([data-y-layout-width]){--y-w:600px}');
    expect(css).not.toContain('justify-content:center');
  });
  it('숨김 규칙은 편집 중에는 꺼진다', () => {
    const ne = ':not([data-y-layout-editing])';
    expect(css).toContain(`html[data-y-layout-hide-nav~="grok"]${ne} `);
    expect(css).toContain(`html[data-y-layout-hide-action~="like"]${ne} ${SEL_LAYOUT.actionItem('like')}{display:none`);
    expect(css).toContain(`html[data-y-layout-hide-right]${ne} ${SEL_LAYOUT.aside}{display:none`);
    // 폭 규칙은 편집 중에도 적용
    expect(css).toContain('html[data-y-layout-width] [data-app-frame] main{max-width:var(--y-w)');
  });
  it('편집 중에는 숨김 대상을 빗금으로 표시하고 대상 위 커서는 pointer', () => {
    expect(css).toContain('html[data-y-layout-editing][data-y-layout-hide-right] ');
    expect(css).toContain('repeating-linear-gradient(45deg');
    expect(css).toContain('html[data-y-layout-editing][data-y-layout-hide-nav~="grok"] ');
    expect(css).toContain('cursor:pointer');
  });
});

/** 괄호·따옴표 밖의 콤마가 있으면 true(html 속성을 앞에 붙이면 뒤쪽 항목이 조건 없이 적용된다) */
function hasTopLevelComma(s: string): boolean {
  let depth = 0;
  let quote = '';
  for (const c of s) {
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"') quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) return true;
  }
  return false;
}

// 실제 DOM 매칭은 happy-dom이 :is() 안의 조합자를 잘못 해석해 문자열로만 검사한다(Chrome에서 확인)
describe('구버전 UI 레이아웃', () => {
  const css = buildLayoutCss();
  const values = Object.values(SEL_LAYOUT).flatMap((v) =>
    typeof v === 'string' ? [v] : ['reply', 'retweet', 'like', 'share', '/explore'].map((a) => v(a)),
  );

  it('모든 선택자는 최상위 콤마 없이 묶여 있다', () => {
    for (const s of values) expect(hasTopLevelComma(s), s).toBe(false);
  });
  it('두 UI를 :is로 묶는다', () => {
    for (const s of [SEL_LAYOUT.navLink('/explore'), SEL_LAYOUT.aside, SEL_LAYOUT.actionBookmark, SEL_LAYOUT.actionGrok]) {
      expect(s.startsWith(':is(')).toBe(true);
    }
    for (const a of ASIDE_ITEMS) {
      expect(a.selector.startsWith(':is([data-app-frame] aside ')).toBe(true);
      expect(a.selector).toContain('[data-testid="sidebarColumn"] div[aria-label] > div > div:has(');
    }
    expect(SEL_LAYOUT.navLink('/explore')).toContain('header[role="banner"] nav a');
    expect(SEL_LAYOUT.actionItem('retweet')).toContain('[data-testid="unretweet"]');
    expect(SEL_LAYOUT.actionItem('share')).toContain('button[aria-haspopup]:not([data-testid])');
  });
  it('폭 규칙은 사이드바가 있는 main에만 걸린다', () => {
    for (const s of [SEL_LAYOUT.legacyHeader, SEL_LAYOUT.legacyMain, SEL_LAYOUT.legacyFrame, SEL_LAYOUT.legacyPrimary, SEL_LAYOUT.legacyListWrap]) {
      expect(s).toContain('[data-testid="sidebarColumn"]');
      expect(css).toContain(s);
    }
  });
  it('틀 폭은 가운데 열 + 450px, 사이드바를 숨기면 가운데 열 폭', () => {
    expect(css).toContain(`${SEL_LAYOUT.legacyFrame}{width:min(100%,calc(var(--y-w) + 450px)) !important`);
    expect(css).toContain(`${SEL_LAYOUT.legacyMain}{flex:1 1 calc(var(--y-w) + 450px) !important;min-width:0 !important}`);
    expect(css).toContain(`${SEL_LAYOUT.legacyFrame}{width:min(100%,var(--y-w)) !important}`);
    expect(css).toContain(`html[data-y-layout-width="max"] ${SEL_LAYOUT.legacyHeader}{flex:0 0 auto !important}`);
    expect(css).toContain(`html[data-y-layout-width="max"] ${SEL_LAYOUT.legacyFrame}{width:100% !important`);
    expect(css).toContain(`html[data-y-layout-width] ${SEL_LAYOUT.legacyListWrap}{max-width:100% !important}`);
  });
  it('새 UI 폭 규칙은 새 UI 선택자만 쓴다', () => {
    expect(css).toContain('html[data-y-layout-width] [data-app-frame] main{max-width:var(--y-w) !important}');
    for (const s of [SEL_LAYOUT.appFrame, SEL_LAYOUT.main, SEL_LAYOUT.columns]) expect(s).not.toContain('data-testid');
  });
});
