import type { FeatureContext } from '@/core/feature';
import { addStyle } from '@/lib/style';
import { SEL_MEDIA_VIEWER } from '@/x/selectors';
import { createClickGuard, DRAGGING_ATTR, DRAGGING_CSS, isVideoCover, pushSample, velocityOf, type Sample } from './drag-common';
import { applyResistance, decideSlide, isHorizontalDrag, parseTranslateX, remainingTranslate, slideTarget } from './media-drag-math';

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

/*
 * 구버전 UI: 목록 인라인 transform이 `translate3d(-N*폭px, 0px, 0px)`이고 X가 JS로 매 프레임 바꾼다(변수·CSS 전환 없음).
 * transform은 쓰지 않고 독립 속성 `translate`를 얹어 두 이동이 합쳐지게 한다.
 */
/** 제자리로 돌아올 때 쓰는 전환 */
const LEGACY_BACK_TRANSITION = `translate ${BACK_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
/** 버튼 클릭 뒤 X가 움직이기를 기다리는 최대 시간(ms). 측정한 지연은 170~275ms */
const LEGACY_CLICK_WAIT_MS = 700;
/** X가 움직이다가 이 시간(ms) 동안 더 바뀌지 않으면 남은 translate를 거둔다 */
const LEGACY_IDLE_MS = 300;

/** 이 요소 위에서 시작한 누르기는 끌기로 보지 않는다(영상 덮개 버튼은 예외) */
const INTERACTIVE = 'button, a, input, textarea, select, video, [role="slider"], [role="button"], [role="menu"], [role="menuitem"]';
const ITEM = '[role="listitem"]';

interface Session {
  pointerId: number;
  startX: number;
  startY: number;
  carousel: HTMLElement;
  list: HTMLElement;
  /** 구버전 UI 구조(목록이 캐러셀의 손자) */
  legacy: boolean;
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

/** 인라인 값을 원래대로(원래 없었으면 제거) */
function restoreStyle(el: HTMLElement, name: string, value: string): void {
  if (value) el.style.setProperty(name, value);
  else el.style.removeProperty(name);
}

/** 구버전에서 translate를 얹어 둔 목록의 상태. 화면에 쓰는 값은 rest + dx */
interface Glide {
  list: HTMLElement;
  /** 손대기 전 인라인 값(복원용) */
  prevTranslate: string;
  prevTransition: string;
  /** 지난 끌기에서 남은 translate(px). X가 움직인 만큼 줄어든다 */
  rest: number;
  /** 지금 끌기의 이동량(px) */
  dx: number;
  held: boolean;
  /** 0으로 돌아가는 전환 중 */
  returning: boolean;
  /** X의 넘기기를 따라가는 중이면 그 구간과, 진행률 0에서의 translate */
  follow: { from: number; to: number; carry: number } | null;
  /** 마지막으로 본 X의 인라인 transform */
  seen: string;
}

/**
 * 구버전 목록의 translate 관리. 버튼으로 넘긴 뒤에는 CSS 전환 대신 X의 진행률에 맞춰 translate를 줄인다
 * (X가 한 프레임에 크게 건너뛰어도 합친 위치가 목적지를 지나치지 않음). MutationObserver 콜백은 페인트 전에 돈다.
 */
function createLegacyGlide() {
  let g: Glide | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stopTimer = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const stopFollow = (): void => {
    observer.disconnect();
    if (g) g.follow = null;
  };
  const paint = (): void => {
    g?.list.style.setProperty('translate', `${g.rest + g.dx}px`);
  };

  /** 감시·타이머를 끝내고 인라인 값 복원 */
  const end = (): void => {
    stopTimer();
    stopFollow();
    if (!g) return;
    restoreStyle(g.list, 'translate', g.prevTranslate);
    restoreStyle(g.list, 'transition', g.prevTransition);
    g = null;
  };

  /** translate를 0으로 전환하고 끝나면 마무리 */
  const back = (): void => {
    if (!g) return;
    stopTimer();
    stopFollow();
    g.returning = true;
    g.list.style.transition = LEGACY_BACK_TRANSITION;
    g.list.style.setProperty('translate', '0px');
    timer = setTimeout(end, BACK_MS + 50);
  };

  /** X가 transform을 바꿨을 때. 우리가 style을 바꿔도 불리므로 transform 값을 비교한다 */
  const observer = new MutationObserver(() => {
    if (!g?.follow) return;
    const transform = g.list.style.transform;
    if (transform === g.seen) return;
    g.seen = transform;
    const x = parseTranslateX(transform);
    if (x === null) {
      // 진행률을 알 수 없다. 끄는 중이면 놓을 때까지 지금 값을 둔다
      if (g.held) stopFollow();
      else back();
      return;
    }
    const { from, to, carry } = g.follow;
    const arrived = Math.abs(to - x) < 0.5;
    g.rest = arrived ? 0 : remainingTranslate(x, from, to, carry);
    paint();
    if (arrived) {
      stopFollow();
      if (!g.held) end();
    } else if (!g.held) {
      stopTimer();
      timer = setTimeout(back, LEGACY_IDLE_MS);
    }
  });

  return {
    /** 끌기 시작. 마무리 중이면 감시를 유지한 채(복귀 전환 중이면 지금 보이는 값을) 이어받는다 */
    grab(list: HTMLElement): void {
      if (g && g.list !== list) end();
      if (!g) {
        g = {
          list,
          prevTranslate: list.style.getPropertyValue('translate'),
          prevTransition: list.style.transition,
          rest: 0,
          dx: 0,
          held: true,
          returning: false,
          follow: null,
          seen: '',
        };
      } else if (g.returning) {
        g.rest = parseFloat(getComputedStyle(list).getPropertyValue('translate')) || 0;
      }
      stopTimer(); // 끄는 동안에는 복귀 전환이 걸리지 않게
      g.held = true;
      g.returning = false;
      g.dx = 0;
      list.style.transition = 'none';
      paint();
    },

    drag(dx: number): void {
      if (!g) return;
      g.dx = dx;
      paint();
    },

    /** 놓음. btn이 있으면 누르고 dir 방향(1 = 다음)의 X 이동을 따라가고, 없으면 제자리로 */
    release(btn: HTMLElement | null, dir: -1 | 0 | 1, width: number): void {
      if (!g) return;
      g.held = false;
      g.rest += g.dx;
      g.dx = 0;
      if (!btn) {
        back();
        return;
      }
      const transform = g.list.style.transform;
      const from = parseTranslateX(transform);
      const to = from === null ? null : slideTarget(from, width, dir, g.follow?.to ?? null);
      // x를 읽지 못하거나, X가 움직이기 전에 반대로 넘겨 갈 거리가 없으면 진행률을 셀 수 없다
      if (from === null || to === null || Math.abs(to - from) < 1) {
        btn.click();
        back();
        return;
      }
      g.follow = { from, to, carry: g.rest };
      g.seen = transform;
      observer.observe(g.list, { attributes: true, attributeFilter: ['style'] });
      timer = setTimeout(back, LEGACY_CLICK_WAIT_MS);
      btn.click();
    },

    dispose: end,
  };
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
${carouselSel}:has(> [role="list"] > ${ITEM} ~ ${ITEM}, > div > [role="list"] > ${ITEM} ~ ${ITEM}) :is(${ITEM}, ${ITEM} *) { cursor: grab; }
${DRAGGING_CSS}
`);

  let session: Session | null = null;
  const guard = createClickGuard();
  const legacy = createLegacyGlide();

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
    if (s.legacy) legacy.release(btn, dir, s.width);
    else if (btn) slideWithButton(s.list, btn, s.prevTransition);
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
      if (s.legacy) legacy.grab(s.list);
      else {
        s.prevTransition = s.list.style.transition;
        s.list.style.transition = 'none'; // X가 남겨 둔 750ms 전환 때문에 손을 늦게 따라오지 않게
      }
      document.documentElement.setAttribute(DRAGGING_ATTR, '');
      getSelection()?.removeAllRanges();
    }
    const { prev, next } = findNavButtons(s.carousel);
    s.dx = applyResistance(dx, !!prev, !!next);
    if (s.legacy) legacy.drag(s.dx);
    else s.list.style.setProperty(DRAG_VAR, `${s.dx}px`);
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
    // 새 UI는 목록이 캐러셀 바로 아래, 구버전은 div 하나를 사이에 둔다(슬라이드 안의 다른 list는 더 깊어 걸리지 않음)
    const direct = carousel.querySelector<HTMLElement>(':scope > [role="list"]');
    const list = direct ?? carousel.querySelector<HTMLElement>(':scope > div > [role="list"]');
    if (!list || list.querySelectorAll(`:scope > ${ITEM}`).length < 2) return;
    const slide = currentSlide(carousel, list);
    if (!slide || isZoomed(slide)) return;
    session = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      carousel,
      list,
      legacy: !direct,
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
      if (session.dragging && !session.legacy) {
        session.list.style.setProperty(DRAG_VAR, '0px');
        session.list.style.transition = session.prevTransition;
      }
      session = null;
    }
    detach();
    endPending();
    legacy.dispose();
    guard.dispose();
    style.remove();
  };
}
