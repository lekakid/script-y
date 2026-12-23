// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDownloadButton, removeButtonStyle } from '@/features/downloader/button';
import { startMediaViewer } from '@/features/downloader/media-viewer';
import { LEGACY_VIEWER, SEL_MEDIA_VIEWER } from '@/x/selectors';

const css = vi.hoisted(() => ({ text: '' }));
vi.mock('@/lib/style', () => ({
  addStyle: (s: string) => {
    css.text = s;
    return document.createElement('style');
  },
}));

// happy-dom은 :has()의 자식 조합자를 잘못 해석한다(실제 Chrome에서는 정상). 붙이기 동작은 픽스처의 id로 툴바를 고르고,
// 제품 선택자는 아래에서 문자열로 확인한다.
vi.mock('@/x/selectors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/x/selectors')>();
  return { ...actual, SEL_MEDIA_VIEWER: { ...actual.SEL_MEDIA_VIEWER, toolbar: '#collapse-cell' } };
});

const cell = (id: string, style: string) =>
  `<div id="${id}-cell" style="${style}"><button type="button" class="x-round" id="${id}"><div><svg style="color: rgb(255, 255, 255)"></svg></div></button></div>`;

/** 구버전 사진 확대 창 */
function legacy(): void {
  document.body.innerHTML = `<div id="layers"><div role="dialog"><div role="group">
    <div role="dialog" aria-modal="true" aria-labelledby="t"><div><div id="pane">
      <div><div><div role="group" aria-roledescription="carousel">
        <div><ul role="list"><li role="listitem"><div data-testid="swipe-to-dismiss"><img></div></li></ul></div>
      </div></div></div>
      ${cell('close', 'flex-direction: column;')}
      ${cell('collapse', 'flex-direction: column;')}
    </div></div></div>
  </div></div></div>`;
}

const q = (s: string) => document.querySelector<HTMLElement>(s)!;
const newButton = () => createDownloadButton({ state: 'idle', onClick: () => {} });

beforeEach(() => {
  removeButtonStyle();
  document.body.innerHTML = '';
});

describe('구버전 확대 창 툴바', () => {
  it('접기 버튼 앞에 가로로 붙이고, 정리하면 style을 되돌린다', () => {
    legacy();
    (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL('https://x.com/u/status/1/photo/1');
    const before = q('#collapse-cell').getAttribute('style');
    const btn = newButton();
    const stop = startMediaViewer({ on: () => () => {} } as never, {
      attach: () => ({ btn, refresh: () => {}, detach: () => {} }),
    });
    const toolbar = q('#collapse-cell');
    expect(btn.el.parentElement).toBe(toolbar);
    expect(btn.el.nextElementSibling).toBe(q('#collapse'));
    expect(toolbar.style.flexDirection).toBe('row');
    expect(q('#close-cell').children).toHaveLength(1);
    stop();
    expect(btn.el.isConnected).toBe(false);
    expect(toolbar.getAttribute('style')).toBe(before);
  });
});

describe('adoptPlain', () => {
  it('구버전: 클래스를 빌리고 svg 색·전용 클래스를 쓰며, 상태가 바뀌어도 아이콘이 남는다', () => {
    legacy();
    const btn = newButton();
    q('#collapse-cell').prepend(btn.el);
    btn.adoptPlain(q('#collapse'));
    expect(btn.el.className).toBe('x-round y-dl-btn y-dl-native y-dl-legacy-viewer');
    expect(btn.el.style.getPropertyValue('--y-dl-color')).toBe('rgb(255, 255, 255)');
    for (const state of ['loading', 'done', 'error', 'idle'] as const) {
      btn.setState(state);
      expect(btn.el.querySelector(':scope > svg')).not.toBeNull();
      expect(btn.el.classList.contains('y-dl-legacy-viewer')).toBe(true);
    }
  });

  it('구버전: 인라인으로 준 배경색도 따라간다', () => {
    legacy();
    q('#collapse').style.backgroundColor = 'rgba(0, 0, 0, 0.75)';
    const btn = newButton();
    btn.adoptPlain(q('#collapse'));
    expect(btn.el.style.backgroundColor).toBe('rgba(0, 0, 0, 0.75)');
  });

  it('새 UI: 기존처럼 y-dl-plain만 쓰고 색 변수를 두지 않는다', () => {
    document.body.innerHTML = `<div role="dialog" data-slot="xds-modal-surface"><button class="x-new" id="ref"><svg></svg></button></div>`;
    const btn = newButton();
    btn.adoptPlain(q('#ref'));
    expect(btn.el.className).toBe('x-new y-dl-btn y-dl-native y-dl-plain');
    expect(btn.el.style.getPropertyValue('--y-dl-color')).toBe('');
    expect(btn.el.style.backgroundColor).toBe('');
    expect(btn.el.querySelector(':scope > svg')).not.toBeNull();
  });

  it('상태 색 규칙이 평상시 색보다 뒤에 있다(특이성이 같다)', () => {
    newButton();
    const idle = css.text.indexOf('.y-dl-btn.y-dl-legacy-viewer{');
    expect(idle).toBeGreaterThan(-1);
    for (const state of ['loading', 'done', 'error']) {
      expect(css.text.indexOf(`.y-dl-btn[data-state="${state}"]{`)).toBeGreaterThan(idle);
    }
  });
});

describe('선택자', () => {
  it('surface는 두 UI의 콤마 목록', () => {
    expect(SEL_MEDIA_VIEWER.surface).toBe(`[role="dialog"][data-slot="xds-modal-surface"], ${LEGACY_VIEWER}`);
  });

  it("구버전 툴바는 button 칸 형제 중 두 번째부터이고 캐러셀 안 화살표를 뺀다", async () => {
    const { toolbar } = (await vi.importActual<typeof import('@/x/selectors')>('@/x/selectors')).SEL_MEDIA_VIEWER;
    expect(toolbar).toContain(
      'div:has([data-testid="swipe-to-dismiss"]) ~ div:has(> button) ~ div:has(> button):not([aria-roledescription] *)',
    );
  });
});
