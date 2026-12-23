import { LEGACY_VIDEO_PLAYER } from '@/x/selectors';

/** 미디어 보기·피드 끌기가 함께 쓰는 부분 */

/** 끄는 중 html에 거는 속성(커서 grabbing·선택 방지 스타일의 기준) */
export const DRAGGING_ATTR = 'data-y-media-dragging';
/** 끄는 중 커서·선택 방지 CSS */
export const DRAGGING_CSS = `html[${DRAGGING_ATTR}], html[${DRAGGING_ATTR}] * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }`;

/** 속도 계산에 쓰는 최근 구간(ms) */
const VELOCITY_WINDOW_MS = 100;
/** 끌기 직후 클릭 차단을 거는 안전 시간(ms) */
const CLICK_GUARD_MS = 50;
const MAX_SAMPLES = 30;

export interface Sample {
  t: number;
  x: number;
}

/** 샘플을 쌓는다(오래된 것부터 버림) */
export function pushSample(samples: Sample[], t: number, x: number): void {
  samples.push({ t, x });
  if (samples.length > MAX_SAMPLES) samples.shift();
}

/** 최근 100ms 구간의 가로 속도(px/ms, 오른쪽이 양수) */
export function velocityOf(samples: Sample[]): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  let first = last;
  for (const smp of samples) {
    if (last.t - smp.t <= VELOCITY_WINDOW_MS) {
      first = smp;
      break;
    }
  }
  const dt = last.t - first.t;
  return dt > 0 ? (last.x - first.x) / dt : 0;
}

/** 덮개로 보는 최소 비율(영상 가로·세로 대비) */
const COVER_RATIO = 0.9;
/** 덮개에서 같은 플레이어의 video를 찾아 올라가는 최대 단계 */
const COVER_MAX_DEPTH = 5;

/** 같은 플레이어의 video를 가로·세로 모두 거의 다 덮는지 */
function coversVideo(el: Element): boolean {
  let p = el.parentElement;
  for (let i = 0; p && i < COVER_MAX_DEPTH; i++, p = p.parentElement) {
    const video = p.querySelector('video');
    if (!video) continue;
    const b = el.getBoundingClientRect();
    const v = video.getBoundingClientRect();
    return v.width > 0 && v.height > 0 && b.width >= v.width * COVER_RATIO && b.height >= v.height * COVER_RATIO;
  }
  return false;
}

/**
 * 영상 전체를 덮는 X의 투명 재생/일시정지 버튼인지. aria-label은 언어마다 다르고 DOM 구조도 화면마다 달라
 * 같은 플레이어의 video를 거의 다 덮는지로 가른다(재생 바·음량·가운데 재생 버튼은 작아서 걸리지 않는다).
 */
export function isVideoCover(el: Element): boolean {
  return el.tagName === 'BUTTON' && coversVideo(el);
}

/** 구버전 UI에서 영상 전체를 덮는 투명 요소인지(button이 아니며, 상태에 따라 이름이 달라 크기로 가른다) */
export function isLegacyVideoCover(el: Element): boolean {
  return !!el.closest(LEGACY_VIDEO_PLAYER) && coversVideo(el);
}

export interface ClickGuard {
  /** 끌기를 마친 직후 호출: 다음 click 한 번을 막는다 */
  arm(): void;
  /** 문서 캡처 click 리스너로 등록 */
  onClick(e: MouseEvent): void;
  /** 타이머·상태 정리 */
  dispose(): void;
}

/** 끈 직후 click 한 번을 캡처 단계에서 막는 가드 */
export function createClickGuard(): ClickGuard {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    armed = false;
  };
  return {
    arm() {
      clear();
      armed = true;
      timer = setTimeout(clear, CLICK_GUARD_MS);
    },
    onClick(e) {
      if (!armed) return;
      clear();
      e.preventDefault();
      e.stopPropagation();
    },
    dispose: clear,
  };
}
