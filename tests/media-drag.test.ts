// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startMediaDrag } from '@/features/convenience/media-drag';

vi.mock('@/lib/style', () => ({ addStyle: () => document.createElement('style') }));
// happy-dom은 :is() 안의 조합자를 잘못 해석한다(실제 Chrome은 정상). 캐러셀 선택자만 조합자 없는 것으로 바꿔 동작을 본다
vi.mock('@/x/selectors', () => ({ SEL_MEDIA_VIEWER: { carousel: '[role="group"][aria-roledescription]' } }));

const WIDTH = 1000;
let stop: () => void;
let list: HTMLElement;
let img: HTMLElement;
let prevClick: ReturnType<typeof vi.fn<() => void>>;
let nextClick: ReturnType<typeof vi.fn<() => void>>;

const rect = (left: number, width: number) => ({ left, width, height: 100, top: 0, right: left + width, bottom: 100, x: left, y: 0 }) as DOMRect;

function setup(ui: 'legacy' | 'modern'): void {
  const slide = (i: number) => `<li role="listitem" data-left="${(i - 1) * WIDTH}"><div><img id="img${i}"><ul role="list"><li role="listitem"></li></ul></div></li>`;
  const ul = `<ul role="list" style="transform: translate3d(-1000px, 0px, 0px);">${slide(0)}${slide(1)}${slide(2)}</ul>`;
  document.body.innerHTML = `<div role="group" aria-roledescription="c">${ui === 'legacy' ? `<div>${ul}</div>` : ul}
    <button id="prev" data-left="0"></button><button id="next" data-left="950"></button></div>`;
  list = document.querySelector('ul')!;
  img = document.querySelector('#img1')!;
  prevClick = vi.fn<() => void>();
  nextClick = vi.fn<() => void>();
  document.querySelector('#prev')!.addEventListener('click', prevClick);
  document.querySelector('#next')!.addEventListener('click', nextClick);
  stop = startMediaDrag(undefined as never);
}

const fire = (target: EventTarget, type: string, x: number, buttons = 1) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: x, clientY: 0 }),
  );

/** 천천히(속도 판정에 걸리지 않게) dx만큼 끈다 */
function drag(dx: number, release = true): void {
  fire(img, 'pointerdown', 500);
  vi.advanceTimersByTime(200);
  fire(document, 'pointermove', 500 + dx);
  vi.advanceTimersByTime(200);
  fire(document, 'pointermove', 500 + dx);
  if (release) fire(document, 'pointerup', 500 + dx, 0);
}

const style = (name: string) => list.style.getPropertyValue(name);
/** X가 목록을 옮기는 것처럼 transform을 바꾸고 MutationObserver가 돌게 한다 */
async function moveByX(px: number): Promise<void> {
  list.style.transform = `translate3d(${px}px, 0px, 0px)`;
  await vi.advanceTimersByTimeAsync(1);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const left = this.getAttribute('data-left');
    if (this.tagName === 'BUTTON') return rect(Number(left), 50);
    return rect(Number(left ?? 0), WIDTH);
  });
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('구버전 UI 끌기', () => {
  it('끄는 동안 translate만 바꾸고 X의 transform은 그대로', () => {
    setup('legacy');
    drag(-300, false);
    expect(style('translate')).toBe('-300px');
    expect(style('transition')).toBe('none');
    expect(list.style.transform).toBe('translate3d(-1000px, 0px, 0px)');
  });

  it('넘기기: X가 움직이기 전에는 유지, 진행률만큼 줄이고, 도착하면 인라인 값 제거', async () => {
    setup('legacy');
    drag(-300);
    expect(nextClick).toHaveBeenCalledTimes(1);
    expect(prevClick).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    expect(style('translate')).toBe('-300px');
    await moveByX(-1500);
    expect(style('translate')).toBe('-150px');
    expect(style('transition')).toBe('none');
    await moveByX(-2000);
    expect(style('translate')).toBe('');
    expect(style('transition')).toBe('');
    expect(list.style.transform).toBe('translate3d(-2000px, 0px, 0px)');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('X가 도중에 멈추면 300ms 뒤 남은 translate를 복귀', async () => {
    setup('legacy');
    drag(-300);
    await moveByX(-1500);
    vi.advanceTimersByTime(298);
    expect(style('translate')).toBe('-150px');
    vi.advanceTimersByTime(2);
    expect(style('translate')).toBe('0px');
    expect(style('transition')).toMatch(/^translate 300ms/);
    vi.advanceTimersByTime(400);
    expect(style('translate')).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('transform 형식을 읽지 못하면 복귀 전환으로 마무리', async () => {
    setup('legacy');
    drag(-300);
    list.style.transform = 'translateX(-2000px)';
    await vi.advanceTimersByTimeAsync(1);
    expect(style('translate')).toBe('0px');
    expect(style('transition')).toMatch(/^translate 300ms/);
  });

  it('짧은 끌기는 버튼 없이 제자리로', () => {
    setup('legacy');
    drag(-50);
    expect(nextClick).not.toHaveBeenCalled();
    expect(style('translate')).toBe('0px');
    expect(style('transition')).toMatch(/^translate 300ms/);
    vi.advanceTimersByTime(400);
    expect(style('translate')).toBe('');
    expect(style('transition')).toBe('');
  });

  it('X가 700ms 안에 움직이지 않으면 부드럽게 복원', () => {
    setup('legacy');
    drag(-300);
    vi.advanceTimersByTime(699);
    expect(style('translate')).toBe('-300px');
    vi.advanceTimersByTime(1);
    expect(style('translate')).toBe('0px');
    expect(style('transition')).toMatch(/^translate 300ms/);
    vi.advanceTimersByTime(400);
    expect(style('translate')).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('X가 움직이기 전에 다시 잡으면 따라가기를 유지한 채 dx를 합침', async () => {
    setup('legacy');
    drag(-300);
    vi.advanceTimersByTime(100);
    drag(-30, false);
    expect(style('translate')).toBe('-330px');
    await moveByX(-1500); // 남은 -150 + dx -30
    expect(style('translate')).toBe('-180px');
    vi.advanceTimersByTime(2000); // 끄는 동안에는 복귀하지 않는다
    expect(style('translate')).toBe('-180px');
    await moveByX(-2000); // 도착: dx만 남는다
    expect(style('translate')).toBe('-30px');
    expect(style('transition')).toBe('none');
    fire(document, 'pointerup', 470, 0); // 짧은 끌기라 복귀
    expect(nextClick).toHaveBeenCalledTimes(1);
    expect(style('translate')).toBe('0px');
    vi.advanceTimersByTime(400);
    expect(style('translate')).toBe('');
    expect(style('transition')).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('다시 잡아 또 넘기면 합계를 이어받아 두 칸 앞이 목적지', async () => {
    setup('legacy');
    drag(-300);
    await moveByX(-1500); // 남은 -150
    drag(-300);
    expect(nextClick).toHaveBeenCalledTimes(2);
    expect(style('translate')).toBe('-450px');
    await moveByX(-2250); // -1500 → -3000의 절반
    expect(style('translate')).toBe('-225px');
    await moveByX(-3000);
    expect(style('translate')).toBe('');
    vi.advanceTimersByTime(100); // 클릭 차단 타이머
    expect(vi.getTimerCount()).toBe(0);
  });

  it('X가 움직이기 전에 반대로 넘기면 튀지 않고 복귀 전환', () => {
    setup('legacy');
    drag(-300);
    drag(400);
    expect(prevClick).toHaveBeenCalledTimes(1);
    expect(style('translate')).toBe('0px');
    expect(style('transition')).toMatch(/^translate 300ms/);
  });

  it('복귀 전환 중 다시 잡으면 계산된 translate를 이어받음', () => {
    setup('legacy');
    drag(-50);
    // happy-dom은 translate 계산값이 없어 전환 중인 값을 흉내 낸다
    const original = window.getComputedStyle.bind(window);
    vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((el) =>
      el === list ? ({ getPropertyValue: () => '-20px', transform: 'none' } as unknown as CSSStyleDeclaration) : original(el),
    );
    drag(-30, false);
    expect(style('translate')).toBe('-50px');
    vi.advanceTimersByTime(1000);
    expect(style('translate')).toBe('-50px');
  });

  it('단순 누르기는 진행 중인 마무리를 방해하지 않음', async () => {
    setup('legacy');
    drag(-300);
    vi.advanceTimersByTime(100);
    fire(img, 'pointerdown', 500);
    fire(document, 'pointerup', 500, 0);
    await moveByX(-1500);
    expect(style('translate')).toBe('-150px');
  });

  it('끈 직후 클릭 한 번은 차단', () => {
    setup('legacy');
    drag(-50);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    img.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });

  it('정리하면 끄는 중·대기 중의 인라인 값과 타이머를 되돌림', async () => {
    for (const release of [false, true]) {
      setup('legacy');
      drag(-300, release);
      stop();
      expect(style('translate')).toBe('');
      expect(style('transition')).toBe('');
      await moveByX(-2000);
      expect(style('translate')).toBe('');
      vi.advanceTimersByTime(100);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('넘기는 도중 목록이 DOM에서 사라져도 오류 없음', () => {
    setup('legacy');
    drag(-300);
    document.body.innerHTML = '';
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
  });
});

describe('새 UI 끌기', () => {
  it('기존처럼 변수를 쓰고 translate는 건드리지 않음', async () => {
    setup('modern');
    drag(-300, false);
    expect(style('--pager-drag-offset')).toBe('-300px');
    expect(style('translate')).toBe('');
    fire(document, 'pointerup', 200, 0);
    expect(nextClick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(style('--pager-drag-offset')).toBe('0px');
    expect(style('translate')).toBe('');
  });
});
