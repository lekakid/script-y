import type { FeatureContext } from '@/core/feature';
import { addStyle } from '@/lib/style';
import { SEL_MEDIA_VIEWER } from '@/x/selectors';
import { createClickGuard, DRAGGING_ATTR, DRAGGING_CSS, isVideoCover, pushSample, velocityOf, type Sample } from './drag-common';
import { applyResistance, decideSlide, isHorizontalDrag } from './media-drag-math';

/**
 * X 캐러셀 목록의 끌기 변수. 목록 transform이 `translateX(calc(-N*100% + var(--pager-drag-offset, 0px)))`라
 * 이 값을 바꾸면 끄는 위치가 반영되고, 버튼으로 넘길 때 X 자신의 전환(750ms)이 그 위치에서 그대로 이어진다.
 */
const DRAG_VAR = '--pager-drag-offset';
/** 넘기지 않고 제자리로 돌아올 때 쓰는 전환 */
const BACK_MS = 300;
const BACK_TRANSITION = `transform ${BACK_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
/** 버튼 클릭 뒤 X가 transform을 바꾸기를 기다리는 최대 시간(ms). 넘으면 변수만 0으로 되돌린다 */
const CLICK_WAIT_MS = 100;

/** 이 요소 위에서 시작한 누르기는 끌기로 보지 않는다(영상 덮개 버튼은 예외) */
const INTERACTIVE = 'button, a, input, textarea, select, video, [role="slider"], [role="button"], [role="menu"], [role="menuitem"]';
const ITEM = '[role="listitem"]';

interface Session {
  pointerId: number;
  startX: number;
  startY: number;
  carousel: HTMLElement;
  list: HTMLElement;
  width: number;
  dragging: boolean;
  dx: number;
  /** 끌기 시작 전 목록의 인라인 transition(끄는 동안 none으로 바꾸므로 복원용) */
  prevTransition: string;
  samples: Sample[];
}

/** 요소가 확대(scale ≠ 1)된 상태인지. none·단위 행렬은 아님 */
function isScaled(el: Element): boolean {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return false;
  try {
    const m = new DOMMatrixReadOnly(t);
    return Math.abs(m.a - 1) > 0.01 || Math.abs(m.d - 1) > 0.01;
  } catch {
    return false;
  }
}

/** 캐러셀 가운데에 가장 가까운 슬라이드 */
function currentSlide(carousel: HTMLElement, list: HTMLElement): HTMLElement | null {
  const c = carousel.getBoundingClientRect();
  const mid = c.left + c.width / 2;
  let best: HTMLElement | null = null;
  let bestD = Infinity;
  for (const item of list.querySelectorAll<HTMLElement>(`:scope > ${ITEM}`)) {
    const r = item.getBoundingClientRect();
    const d = Math.abs(r.left + r.width / 2 - mid);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/** 슬라이드 안에서 확대된 래퍼가 있는지(이미지·비디오부터 슬라이드까지 올라가며 검사) */
function isZoomed(slide: HTMLElement): boolean {
  for (const media of slide.querySelectorAll<HTMLElement>('img, video')) {
    for (let el: HTMLElement | null = media; el && el !== slide; el = el.parentElement) {
      if (isScaled(el)) return true;
    }
  }
  return false;
}

/** 이전·다음 버튼. aria-label은 언어마다 달라 캐러셀 안(슬라이드 밖) 버튼의 가로 위치로 가른다 */
function findNavButtons(carousel: HTMLElement): { prev: HTMLElement | null; next: HTMLElement | null } {
  const rect = carousel.getBoundingClientRect();
  const mid = rect.left + rect.width / 2;
  let prev: HTMLElement | null = null;
  let next: HTMLElement | null = null;
  for (const b of carousel.querySelectorAll<HTMLElement>('button')) {
    if (b.closest(ITEM)) continue;
    const r = b.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (getComputedStyle(b).visibility === 'hidden') continue; // 첫·마지막 장의 없는 쪽 버튼은 숨김 처리됨
    if (r.left + r.width / 2 < mid) prev ??= b;
    else next ??= b;
  }
  return { prev, next };
}

/** 미디어 보기 캐러셀을 마우스로 끌어 넘기는 기능 시작. 정리 함수를 반환한다 */
export function startMediaDrag(_ctx: FeatureContext): () => void {
  const carouselSel = SEL_MEDIA_VIEWER.carousel;
  const style = addStyle(`
${carouselSel}:has(> [role="list"] > ${ITEM} ~ ${ITEM}) :is(${ITEM}, ${ITEM} *) { cursor: grab; }
${DRAGGING_CSS}
`);

  let session: Session | null = null;
  const guard = createClickGuard();

  /** 놓은 뒤 진행 중인 마무리(클릭 뒤 X 반영 대기·제자리 전환 뒤 transition 복원). 다시 잡거나 정리할 때 즉시 끝낸다 */
  let pending: { finalize: () => void } | null = null;
  const endPending = (): void => {
    const p = pending;
    pending = null;
    p?.finalize();
  };

  /**
   * 버튼으로 넘긴다: transition을 원래대로 두고 버튼을 누른 뒤, X가 목록 transform을 바꾸는 순간(style 변경 감시)
   * 같은 틱에 끌기 변수를 0으로 맞춘다. 그러면 X의 전환이 끈 위치에서 다음 장까지 한 번에 이어진다.
   */
  const slideWithButton = (list: HTMLElement, btn: HTMLElement, prevTransition: string): void => {
    list.style.transition = prevTransition;
    const before = list.style.transform;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      if (list.style.transform !== before) endPending();
    });
    pending = {
      finalize: () => {
        observer.disconnect();
        if (timer) clearTimeout(timer);
        list.style.setProperty(DRAG_VAR, '0px');
      },
    };
    observer.observe(list, { attributes: true, attributeFilter: ['style'] });
    timer = setTimeout(endPending, CLICK_WAIT_MS);
    btn.click();
  };

  /** 제자리로 돌아온다: 짧은 전환을 잠깐 걸고 변수를 0으로, 끝나면 원래 transition 복원 */
  const slideBack = (list: HTMLElement, prevTransition: string): void => {
    list.style.transition = BACK_TRANSITION;
    list.style.setProperty(DRAG_VAR, '0px');
    const timer = setTimeout(endPending, BACK_MS + 50);
    pending = {
      finalize: () => {
        clearTimeout(timer);
        list.style.transition = prevTransition;
      },
    };
  };

  const detach = (): void => {
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', onUp, true);
    document.removeEventListener('selectstart', onSelectStart, true);
    window.removeEventListener('blur', onBlur);
    document.documentElement.removeAttribute(DRAGGING_ATTR);
  };

  const finish = (): void => {
    const s = session;
    if (!s) return;
    session = null;
    detach();
    if (!s.dragging) return;
    const { prev, next } = findNavButtons(s.carousel);
    const dir = decideSlide(s.dx, s.width, velocityOf(s.samples), !!prev, !!next);
    const btn = dir === 1 ? next : dir === -1 ? prev : null;
    if (btn) slideWithButton(s.list, btn, s.prevTransition);
    else slideBack(s.list, s.prevTransition);
    guard.arm(); // 합성 클릭이 지나간 뒤에 건다(안 그러면 합성 클릭이 가드를 소진한다)
  };

  function onMove(e: PointerEvent): void {
    const s = session;
    if (!s || e.pointerId !== s.pointerId) return;
    if (e.buttons === 0) {
      finish();
      return;
    }
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    pushSample(s.samples, e.timeStamp, e.clientX);
    if (!s.dragging) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 5) {
        // 세로로 움직이면 끌기가 아니다
        session = null;
        detach();
        return;
      }
      if (!isHorizontalDrag(dx, dy)) return;
      s.dragging = true;
      endPending();
      s.prevTransition = s.list.style.transition;
      s.list.style.transition = 'none'; // X가 남겨 둔 750ms 전환 때문에 손을 늦게 따라오지 않게
      document.documentElement.setAttribute(DRAGGING_ATTR, '');
      getSelection()?.removeAllRanges();
    }
    const { prev, next } = findNavButtons(s.carousel);
    s.dx = applyResistance(dx, !!prev, !!next);
    s.list.style.setProperty(DRAG_VAR, `${s.dx}px`);
    e.preventDefault();
  }

  function onUp(e: PointerEvent): void {
    if (session && e.pointerId === session.pointerId) finish();
  }

  function onBlur(): void {
    finish();
  }

  function onSelectStart(e: Event): void {
    if (session?.dragging) e.preventDefault();
  }

  const onDown = (e: PointerEvent): void => {
    if (session) finish();
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target instanceof Element ? e.target : null;
    const carousel = target?.closest<HTMLElement>(carouselSel);
    if (!target || !carousel) return;
    const control = target.closest(INTERACTIVE);
    if (control && !isVideoCover(control)) return;
    const list = carousel.querySelector<HTMLElement>(':scope > [role="list"]');
    if (!list || list.querySelectorAll(`:scope > ${ITEM}`).length < 2) return;
    const slide = currentSlide(carousel, list);
    if (!slide || isZoomed(slide)) return;
    session = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      carousel,
      list,
      width: carousel.getBoundingClientRect().width,
      dragging: false,
      dx: 0,
      prevTransition: '',
      samples: [{ t: e.timeStamp, x: e.clientX }],
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('selectstart', onSelectStart, true);
    window.addEventListener('blur', onBlur);
  };

  const onDragStart = (e: DragEvent): void => {
    const t = e.target;
    if (t instanceof Element && t.closest(carouselSel)) e.preventDefault();
  };

  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('click', guard.onClick, true);
  document.addEventListener('dragstart', onDragStart, true);

  return () => {
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('click', guard.onClick, true);
    document.removeEventListener('dragstart', onDragStart, true);
    if (session) {
      if (session.dragging) {
        session.list.style.setProperty(DRAG_VAR, '0px');
        session.list.style.transition = session.prevTransition;
      }
      session = null;
    }
    detach();
    endPending();
    guard.dispose();
    style.remove();
  };
}
