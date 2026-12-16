// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ancestorPath, childSummary, describeElement, layerStack } from '../src/lib/selector-path';

beforeEach(() => {
  document.body.innerHTML = '';
});

function html(s: string): Element {
  const d = document.createElement('div');
  d.innerHTML = s.trim();
  document.body.append(d);
  return d.firstElementChild!;
}

describe('describeElement', () => {
  it('값을 싣는 속성과 이름만 싣는 속성을 구분한다', () => {
    const e = html(
      '<div id="a" class="c1 c2" role="dialog" data-testid="t" data-slot="s" aria-modal="true" data-foo="사용자" aria-label="비밀"></div>',
    );
    const d = describeElement(e);
    expect(d).toBe('div#a.c1.c2[role="dialog"][data-testid="t"][data-slot="s"][aria-modal="true"][data-foo][aria-label]');
    expect(d).not.toContain('사용자');
    expect(d).not.toContain('비밀');
  });

  it('클래스는 maxClasses까지만', () => {
    const e = html('<p class="a b c d e f"></p>');
    expect(describeElement(e)).toBe('p.a.b.c.d');
    expect(describeElement(e, { maxClasses: 2 })).toBe('p.a.b');
  });

  it('같은 태그 형제가 둘 이상일 때만 nth-of-type', () => {
    const wrap = html('<ul><li></li><span></span><li></li></ul>');
    const [a, , c] = [...wrap.children];
    expect(describeElement(a)).toBe('li:nth-of-type(1)');
    expect(describeElement(c)).toBe('li:nth-of-type(2)');
    expect(describeElement(wrap.querySelector('span')!)).toBe('span');
  });

  it('href/src는 maskValue를 거치고 없으면 이름만', () => {
    const e = html('<a href="/alice/status/123456789">텍스트</a>');
    expect(describeElement(e)).toBe('a[href]');
    expect(describeElement(e, { maskValue: (_a, v) => v.replace('alice', '{user}') })).toBe(
      'a[href="/{user}/status/123456789"]',
    );
    expect(describeElement(e, { maskValue: () => null })).toBe('a[href]');
    expect(describeElement(e)).not.toContain('텍스트');
  });

  it('특수문자 클래스는 이스케이프한다', () => {
    const e = html('<div class="w-1/2"></div>');
    expect(describeElement(e)).toBe('div.w-1\\/2');
  });
});

describe('ancestorPath', () => {
  it('html부터 el까지', () => {
    const e = html('<section><p id="x"></p></section>').firstElementChild!;
    const path = ancestorPath(e);
    expect(path[0]).toBe('html');
    expect(path[1]).toBe('body');
    expect(path.at(-1)).toBe('p#x');
  });

  it('shadow 경계는 host로 건너가고 ::shadow 표시', () => {
    const host = html('<div id="h"></div>');
    const sr = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('span');
    sr.append(inner);
    const path = ancestorPath(inner);
    expect(path.at(-1)).toBe('::shadow span');
    expect(path.at(-2)).toBe('div#h');
  });
});

describe('childSummary', () => {
  // happy-dom은 레이아웃이 없어 크기가 0이므로 크기를 흉내 낸다
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const zero = this.hasAttribute('data-zero');
      return { width: zero ? 0 : 10, height: zero ? 0 : 10 } as DOMRect;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('크기 0이면 (hidden)', () => {
    const e = html('<div><p></p><p data-zero></p></div>');
    expect(childSummary(e, { depth: 1 })).toEqual(['p:nth-of-type(1)', 'p[data-zero]:nth-of-type(2) (hidden)']);
  });

  it('형제는 maxPerLevel까지, 넘으면 … +N', () => {
    const e = html('<div><i></i><i></i><i></i><i></i><i></i></div>');
    const lines = childSummary(e, { depth: 1, maxPerLevel: 3 });
    expect(lines).toEqual(['i:nth-of-type(1)', 'i:nth-of-type(2)', 'i:nth-of-type(3)', '… +2']);
  });

  it('depth만큼 들여쓰며 내려간다', () => {
    const e = html('<div><p><b></b></p></div>');
    expect(childSummary(e, { depth: 2 })).toEqual(['p', '  b']);
    expect(childSummary(e, { depth: 1 })).toEqual(['p']);
  });
});

describe('layerStack', () => {
  it('elementsFromPoint가 없으면 빈 배열', () => {
    const orig = document.elementsFromPoint;
    // @ts-expect-error 테스트용으로 제거
    document.elementsFromPoint = undefined;
    expect(layerStack(1, 1)).toEqual([]);
    document.elementsFromPoint = orig;
  });

  it('skip과 limit을 적용한다', () => {
    const a = html('<div id="a"></div>');
    const b = html('<div id="b"></div>');
    const c = html('<div id="c"></div>');
    const orig = document.elementsFromPoint;
    document.elementsFromPoint = () => [a, b, c];
    expect(layerStack(0, 0, { skip: (e) => e.id === 'a' })).toEqual(['div#b', 'div#c']);
    expect(layerStack(0, 0, { limit: 1 })).toEqual(['div#a']);
    document.elementsFromPoint = orig;
  });
});
