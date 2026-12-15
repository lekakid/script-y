import { describe, expect, it } from 'vitest';
import { buildLayoutCss, layoutAttrs } from '../src/features/layout/css';
import { ASIDE_ITEMS, NAV_ITEMS, type LayoutState } from '../src/features/layout/options';

const base: LayoutState = {
  width: '',
  hideRight: false,
  hideAside: [],
  hideNav: [],
  hideAction: [],
  hideAds: false,
  hideWhoToFollow: false,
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
    const a = layoutAttrs({ ...base, hideRight: true, hideAds: true, hideWhoToFollow: true });
    expect(a['data-y-layout-hide-right']).toBe('');
    expect(a['data-y-layout-hide-ads']).toBe('');
    expect(a['data-y-layout-hide-wtf']).toBe('');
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
      expect(css).toContain(`a[href="${n.href}"]`);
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
  it('셀 숨김은 1px 방식(display:none 아님)', () => {
    expect(css).toContain('height:1px !important');
    expect(css).toContain('[id$="-promoted"]');
  });

  it('숨김 규칙은 편집 중에는 꺼진다', () => {
    const ne = ':not([data-y-layout-editing])';
    expect(css).toContain(`html[data-y-layout-hide-ads]${ne} `);
    expect(css).toContain(`html[data-y-layout-hide-wtf]${ne} `);
    expect(css).toContain(`html[data-y-layout-hide-nav~="grok"]${ne} `);
    expect(css).toContain(`html[data-y-layout-hide-action~="like"]${ne} article [role="group"] [data-engagement-action="like"]{display:none`);
    expect(css).toContain(`html[data-y-layout-hide-right]${ne} [data-app-frame] aside{display:none`);
    // 폭 규칙은 편집 중에도 적용
    expect(css).toContain('html[data-y-layout-width] [data-app-frame] main{max-width:var(--y-w)');
  });
  it('편집 중에는 숨김 대상을 빗금으로 표시하고 대상 위 커서는 pointer', () => {
    expect(css).toContain('html[data-y-layout-editing][data-y-layout-hide-ads] ');
    expect(css).toContain('repeating-linear-gradient(45deg');
    expect(css).toContain('html[data-y-layout-editing][data-y-layout-hide-nav~="grok"] ');
    expect(css).toContain('cursor:pointer');
  });
});
