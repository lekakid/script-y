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
