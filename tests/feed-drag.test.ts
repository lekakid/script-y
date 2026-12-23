// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startFeedDrag } from '@/features/convenience/feed-drag';

vi.mock('@/lib/style', () => ({ addStyle: () => document.createElement('style') }));

/** 여러 장 목록의 영상 칸. player: 플레이어를 감싼 div의 속성(구버전은 data-testid="videoPlayer") */
function page(player: string): HTMLElement {
  document.body.innerHTML = `<article><div id="list" style="overflow-x: scroll; scroll-snap-type: x mandatory">
    <div><div ${player}><div>
      <div data-size="400x300"><video data-size="400x300"></video></div>
      <div>
        <div><div id="cover" data-size="400x300"></div></div>
        <div id="bar" data-size="400x40"><button id="mute" data-size="30x30"></button></div>
      </div>
    </div></div></div>
    <div><a href="/u/status/1/photo/2"><img></a></div>
  </div></article>`;
  const list = document.querySelector<HTMLElement>('#list')!;
  Object.defineProperty(list, 'scrollWidth', { value: 900 });
  Object.defineProperty(list, 'clientWidth', { value: 400 });
  return list;
}

/** 누르고 왼쪽으로 40px 끈 뒤의 목록 scrollLeft */
function drag(list: HTMLElement, id: string): number {
  const fire = (type: string, x: number, target: EventTarget): void => {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: 100 }),
    );
  };
  fire('pointerdown', 200, document.getElementById(id)!);
  fire('pointermove', 160, document);
  return list.scrollLeft;
}

describe('피드 끌기: 영상 칸', () => {
  let stop: () => void;
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [w, h] = (this.getAttribute('data-size') ?? '0x0').split('x').map(Number);
      return new DOMRect(0, 0, w, h);
    });
    stop = startFeedDrag({} as never);
  });
  afterEach(() => {
    stop();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('구버전: 영상을 덮는 div 위에서 끌린다', () => {
    expect(drag(page('data-testid="videoPlayer"'), 'cover')).toBe(40);
  });

  it('구버전: 컨트롤 막대의 빈틈과 버튼에서는 끌리지 않는다', () => {
    const list = page('data-testid="videoPlayer"');
    expect(drag(list, 'bar')).toBe(0);
    expect(drag(list, 'mute')).toBe(0);
  });

  it('새 UI: 덮개가 button이 아니면 끌리지 않는다(기존 동작)', () => {
    expect(drag(page(''), 'cover')).toBe(0);
  });
});
