// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScopedStorage } from '../src/lib/storage';

vi.mock('../src/ui/root', () => ({
  getRoot: () => {
    let host = document.getElementById('y-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'y-root';
      const w = document.createElement('div');
      w.className = 'y-wrap';
      host.append(w);
      document.body.append(host);
    }
    return host.firstElementChild as HTMLElement;
  },
}));

// happy-dom은 `:has(> div > form)`처럼 자식 결합자가 겹친 :has()를 잘못 매칭(항상 참)하므로
// 검색창 셀렉터만 속성 기반으로 바꿔 쓴다. 나머지 사이드바 셀렉터는 실제 값을 쓴다.
vi.mock('../src/x/selectors', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../src/x/selectors')>();
  return { ...orig, SEL_LAYOUT: { ...orig.SEL_LAYOUT, asideSearch: '[data-app-frame] aside [data-test-search]' } };
});

import { startEditMode } from '../src/features/layout/edit-mode';

function mkStorage(init: Record<string, unknown> = {}): ScopedStorage & { data: Record<string, unknown> } {
  const data = { ...init };
  return {
    data,
    get: <T,>(k: string, d: T): T => (k in data ? (data[k] as T) : d),
    set: <T,>(k: string, v: T): void => {
      data[k] = v;
    },
  };
}

function click(el: Element): MouseEvent {
  const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  el.dispatchEvent(e);
  return e;
}

describe('startEditMode', () => {
  let nav: HTMLAnchorElement;
  let tweetLink: HTMLAnchorElement;
  let outside: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = `
      <div data-app-frame>
        <div data-app-frame-nav><nav><a href="/explore"><span>탐색</span></a></nav></div>
        <main><a id="tw" href="/a/status/1">tweet</a></main>
      </div>
      <div id="outside">x</div>`;
    nav = document.querySelector('a[href="/explore"]') as HTMLAnchorElement;
    tweetLink = document.getElementById('tw') as HTMLAnchorElement;
    outside = document.getElementById('outside') as HTMLElement;
  });
  afterEach(() => {
    document.documentElement.removeAttribute('data-y-layout-editing');
    document.body.innerHTML = '';
  });

  it('대상 클릭은 값을 뒤집고 apply를 부르며 기본 동작을 막는다', () => {
    const storage = mkStorage();
    const apply = vi.fn();
    const stop = startEditMode({ storage, apply, onDone: vi.fn() });
    apply.mockClear();
    const e = click(nav.firstElementChild as Element);
    expect(e.defaultPrevented).toBe(true);
    expect(storage.data['nav.explore']).toBe(true);
    expect(apply).toHaveBeenCalledTimes(1);
    click(nav);
    expect(storage.data['nav.explore']).toBe(false);
    stop();
  });

  it('대상이 아닌 링크와 앱 프레임 밖(포털 메뉴 등) 클릭은 막기만 하고 값을 바꾸지 않는다', () => {
    const storage = mkStorage();
    const apply = vi.fn();
    const stop = startEditMode({ storage, apply, onDone: vi.fn() });
    apply.mockClear();
    try {
      expect(click(tweetLink).defaultPrevented).toBe(true);
      expect(click(outside).defaultPrevented).toBe(true);
      expect(apply).not.toHaveBeenCalled();
      expect(storage.data).toEqual({});
    } finally {
      stop();
    }
  });

  it('시작하면 editing 속성이 붙고 정리하면 사라지며 두 번 불러도 안전', () => {
    const stop = startEditMode({ storage: mkStorage(), apply: vi.fn(), onDone: vi.fn() });
    expect(document.documentElement.hasAttribute('data-y-layout-editing')).toBe(true);
    expect(document.getElementById('y-root')?.querySelector('.ye-bar')).not.toBeNull();
    stop();
    stop();
    expect(document.documentElement.hasAttribute('data-y-layout-editing')).toBe(false);
    expect(document.getElementById('y-root')?.querySelector('.ye-bar')).toBeNull();
  });

  it('정리 후에는 클릭을 막지 않고 값도 바꾸지 않는다', () => {
    const storage = mkStorage();
    const apply = vi.fn();
    const onDone = vi.fn();
    startEditMode({ storage, apply, onDone })();
    apply.mockClear();
    expect(click(nav).defaultPrevented).toBe(false);
    expect(storage.data['nav.explore']).toBeUndefined();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onDone).not.toHaveBeenCalled();
  });

  it('되돌리기는 시작 때의 값으로 복원하고 변경 수를 센다', async () => {
    const storage = mkStorage({ hideRight: true, width: '800' });
    const apply = vi.fn();
    const stop = startEditMode({ storage, apply, onDone: vi.fn() });
    click(nav);
    storage.set('hideRight', false);
    storage.set('width', 'max');
    const root = document.getElementById('y-root') as HTMLElement;
    const undo = [...root.querySelectorAll('button')].find((b) => b.textContent === '되돌리기') as HTMLButtonElement;
    apply.mockClear();
    undo.click();
    expect(storage.data['nav.explore']).toBe(false);
    expect(storage.data.hideRight).toBe(true);
    expect(storage.data.width).toBe('800');
    expect(apply).toHaveBeenCalled();
    stop();
  });

  it('Esc와 완료 버튼은 정리 후 onDone을 한 번 부른다', () => {
    const onDone = vi.fn();
    startEditMode({ storage: mkStorage(), apply: vi.fn(), onDone });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(document.documentElement.hasAttribute('data-y-layout-editing')).toBe(false);

    const onDone2 = vi.fn();
    startEditMode({ storage: mkStorage(), apply: vi.fn(), onDone: onDone2 });
    const done = [...(document.getElementById('y-root') as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent === '완료',
    ) as HTMLButtonElement;
    done.click();
    expect(onDone2).toHaveBeenCalledTimes(1);
  });

  it('사이드바 블록 위 클릭은 그 블록만, 블록 밖 빈 곳은 사이드바 전체를 토글하고 되돌리기로 원복', () => {
    document.querySelector('[data-app-frame]')!.insertAdjacentHTML(
      'beforeend',
      `<aside><div><section id="trends"><a href="/explore"><span id="more">더 보기</span></a></section><div id="gap">빈 곳</div></div></aside>`,
    );
    const storage = mkStorage();
    const stop = startEditMode({ storage, apply: vi.fn(), onDone: vi.fn() });
    click(document.getElementById('more') as Element);
    expect(storage.data['aside.trends']).toBe(true);
    expect(storage.data.hideRight).toBeUndefined();
    click(document.getElementById('gap') as Element);
    expect(storage.data.hideRight).toBe(true);
    expect(storage.data['aside.trends']).toBe(true);
    const undo = [...(document.getElementById('y-root') as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent === '되돌리기',
    ) as HTMLButtonElement;
    undo.click();
    expect(storage.data['aside.trends']).toBe(false);
    expect(storage.data.hideRight).toBe(false);
    stop();
  });

  it('Y UI 안의 클릭은 막지 않는다', () => {
    const stop = startEditMode({ storage: mkStorage(), apply: vi.fn(), onDone: vi.fn() });
    const btn = document.getElementById('y-root')!.querySelector('button') as HTMLButtonElement;
    expect(click(btn).defaultPrevented).toBe(false);
    stop();
  });
});
