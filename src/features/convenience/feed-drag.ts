import type { FeatureContext } from '@/core/feature';
import { addStyle } from '@/lib/style';
import { SEL_MEDIA_VIEWER } from '@/x/selectors';
import { createClickGuard, DRAGGING_ATTR, DRAGGING_CSS, isLegacyVideoCover, isVideoCover } from './drag-common';
import { isHorizontalDrag, releaseSnap } from './media-drag-math';

/** 이 요소 위에서 시작한 누르기는 끌기로 보지 않는다(a 링크는 사진이라 허용, 영상 덮개 버튼은 예외) */
const INTERACTIVE = 'button, input, textarea, select, video, [role="slider"], [role="button"], [role="menu"], [role="menuitem"]';
/** scrollend가 오지 않을 때를 위한 복원 안전 시간(ms) */
const SETTLE_FALLBACK_MS = 1500;
const MEDIA_INSIDE = 'a[href*="/photo/"], img[src*="/media/"], video';

interface Session {
  pointerId: number;
  startX: number;
  startY: number;
  box: HTMLElement;
  startLeft: number;
  /** 한 칸 이동의 기준 위치(끌기 시작 위치, 정착 중에 다시 잡았으면 그 정착 목표) */
  base: number;
  dragging: boolean;
  /** 끌기 시작 전 인라인 값(복원용) */
  prevSnap: string;
  prevBehavior: string;
}

/** 가로 스냅 스크롤 상자인지: overflow-x auto|scroll + scroll-snap-type에 x/both/inline + 실제로 넘침 + 안에 미디어 */
function isMediaScrollBox(el: HTMLElement): boolean {
  const cs = getComputedStyle(el);
  if (cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') return false;
  if (!/\b(x|both|inline)\b/.test(cs.scrollSnapType)) return false;
  if (el.scrollWidth <= el.clientWidth + 1) return false;
  return !!el.querySelector(MEDIA_INSIDE);
}

/** 대상에서 위로 올라가며 article 경계 안의 첫 미디어 스크롤 상자 */
function findBox(target: Element): HTMLElement | null {
  const article = target.closest('article');
  if (!article) return null;
  for (let el: Element | null = target; el && el !== article; el = el.parentElement) {
    if (el instanceof HTMLElement && isMediaScrollBox(el)) return el;
  }
  return null;
}

/** 상자 직계 자식들의 스냅 위치(scrollLeft 값). scroll-snap-align의 가로 값(start|center|end)을 따른다 */
function snapPositions(box: HTMLElement): number[] {
  const boxRect = box.getBoundingClientRect();
  const max = box.scrollWidth - box.clientWidth;
  const out: number[] = [];
  for (const child of box.children) {
    const r = child.getBoundingClientRect();
    const align = getComputedStyle(child).scrollSnapAlign.split(' ').pop();
    const left = r.left - boxRect.left + box.scrollLeft;
    const pos = align === 'center' ? left + r.width / 2 - box.clientWidth / 2 : align === 'end' ? left + r.width - box.clientWidth : align === 'start' ? left : NaN;
    if (Number.isFinite(pos)) out.push(Math.min(Math.max(pos, 0), Math.max(max, 0)));
  }
  return out;
}

/** 대상이 속한 슬라이드(상자의 직계 자식)가 동영상을 품고 있는지 */
function inVideoSlide(box: HTMLElement, target: Element): boolean {
  let slide: Element = target;
  while (slide.parentElement && slide.parentElement !== box) slide = slide.parentElement;
  return slide.parentElement === box && !!slide.querySelector('video');
}

/** 피드·상세·인용의 여러 장 미디어 가로 스크롤 상자를 마우스로 끌어 스크롤하는 기능 시작. 정리 함수를 반환한다 */
export function startFeedDrag(_ctx: FeatureContext): () => void {
  const style = addStyle(DRAGGING_CSS);
  const guard = createClickGuard();
  let session: Session | null = null;

  /** 놓은 뒤 스무스 스크롤 중인 상자. 끝나면 인라인 snap·behavior를 원래대로 되돌린다 */
  let settling: { box: HTMLElement; snap: string; behavior: string; target: number; off: () => void } | null = null;

  const restoreInline = (box: HTMLElement, snap: string, behavior: string): void => {
    box.style.scrollSnapType = snap;
    box.style.scrollBehavior = behavior;
  };

  /** 정착 대기를 끝내고 인라인 값을 복원한다 */
  const endSettle = (): void => {
    const st = settling;
    if (!st) return;
    settling = null;
    st.off();
    restoreInline(st.box, st.snap, st.behavior);
  };

  /** 같은 상자를 다시 잡으면 복원하지 않고 원래 값만 넘겨받는다(복원하면 snap이 즉시 다시 맞춰져 튄다) */
  const takeSettling = (box: HTMLElement): { snap: string; behavior: string; target: number } | null => {
    if (!settling) return null;
    if (settling.box !== box) {
      endSettle();
      return null;
    }
    const { snap, behavior, target } = settling;
    settling.off();
    settling = null;
    return { snap, behavior, target };
  };

  const startSettle = (box: HTMLElement, snap: string, behavior: string, snapped: number): void => {
    // snap이 꺼진 채로 가장 가까운 사진 위치까지 스무스 스크롤하고, 도착한 뒤에 복원한다.
    // 복원을 먼저 하면 snap이 현재 위치 기준으로 즉시 다시 맞춰져 관성이 사라지고 화면이 튄다
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = (): void => {
      box.removeEventListener('scrollend', endSettle);
      if (timer) clearTimeout(timer);
      timer = null;
    };
    settling = { box, snap, behavior, target: snapped, off };
    box.addEventListener('scrollend', endSettle);
    timer = setTimeout(endSettle, SETTLE_FALLBACK_MS);
    box.scrollTo({ left: snapped, behavior: 'smooth' });
    if (box.scrollLeft === snapped) endSettle(); // 이동할 거리가 없으면 scrollend가 오지 않을 수 있다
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
    // 튕김(속도)은 무시: 놓은 위치에 가장 가까운 사진, 단 끈 방향으로 최소 한 칸
    const target = releaseSnap(snapPositions(s.box), s.base, s.box.scrollLeft);
    startSettle(s.box, s.prevSnap, s.prevBehavior, target);
    guard.arm();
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
    if (!s.dragging) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 5) {
        session = null;
        detach();
        return;
      }
      if (!isHorizontalDrag(dx, dy)) return;
      s.dragging = true;
      const orig = takeSettling(s.box);
      s.prevSnap = orig ? orig.snap : s.box.style.scrollSnapType;
      s.prevBehavior = orig ? orig.behavior : s.box.style.scrollBehavior;
      s.box.style.scrollSnapType = 'none';
      s.box.style.scrollBehavior = 'auto';
      s.startLeft = s.box.scrollLeft; // 진행 중이던 스무스 스크롤 위치에서 이어 받음
      s.base = orig ? orig.target : s.startLeft;
      document.documentElement.setAttribute(DRAGGING_ATTR, '');
      getSelection()?.removeAllRanges();
    }
    s.box.scrollLeft = s.startLeft - dx;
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
    if (!target || target.closest(SEL_MEDIA_VIEWER.surface)) return;
    const control = target.closest(INTERACTIVE);
    const onCover = control ? isVideoCover(control) : isLegacyVideoCover(target);
    if (control && !onCover) return;
    const box = findBox(target);
    if (!box) return;
    // 영상 칸에서는 덮개·링크에서만 시작한다(컨트롤 막대의 빈틈에서 끌리지 않게)
    if (!onCover && !target.closest('a') && inVideoSlide(box, target)) return;
    session = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      box,
      startLeft: box.scrollLeft,
      dragging: false,
      base: box.scrollLeft,
      prevSnap: '',
      prevBehavior: '',
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('selectstart', onSelectStart, true);
    window.addEventListener('blur', onBlur);
  };

  const onDragStart = (e: DragEvent): void => {
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('a, img')) return;
    if (t.closest(SEL_MEDIA_VIEWER.surface)) return;
    // 끄는 중에는 상자의 snap이 none이라 findBox로는 못 찾으므로 세션의 상자로 먼저 판단한다
    if (session?.box.contains(t) || findBox(t)) e.preventDefault();
  };

  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('click', guard.onClick, true);
  document.addEventListener('dragstart', onDragStart, true);

  return () => {
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('click', guard.onClick, true);
    document.removeEventListener('dragstart', onDragStart, true);
    if (session) {
      if (session.dragging) restoreInline(session.box, session.prevSnap, session.prevBehavior);
      session = null;
    }
    detach();
    endSettle();
    guard.dispose();
    style.remove();
  };
}
