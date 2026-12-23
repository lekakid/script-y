/** 끌기 시작으로 보는 최소 이동(px) */
export const DRAG_START_PX = 5;
/** 폭 대비 이 비율 이상 끌면 넘긴다 */
export const DRAG_DISTANCE_RATIO = 0.2;
/** 빠르게 쓸어 넘길 때 필요한 속도(px/ms)와 최소 이동(px) */
export const DRAG_FLICK_VELOCITY = 0.5;
export const DRAG_FLICK_MIN_PX = 30;
/** 첫·마지막 장에서 바깥으로 끌 때의 저항 계수 */
export const DRAG_EDGE_RESISTANCE = 0.3;

/**
 * 놓았을 때 넘길 방향. 1 = 다음 장(왼쪽으로 끎), -1 = 이전 장(오른쪽으로 끎), 0 = 그대로.
 * velocity는 부호 있는 px/ms(왼쪽이 음수). 갈 수 없는 쪽이면 0.
 */
export function decideSlide(dx: number, width: number, velocity: number, hasPrev: boolean, hasNext: boolean): -1 | 0 | 1 {
  if (!(width > 0) || dx === 0) return 0;
  const dir = dx < 0 ? 1 : -1;
  if (dir === 1 && !hasNext) return 0;
  if (dir === -1 && !hasPrev) return 0;
  const far = Math.abs(dx) >= width * DRAG_DISTANCE_RATIO;
  // 속도 방향이 끈 방향과 같을 때만 쓸어 넘김으로 본다
  const flick = Math.abs(dx) >= DRAG_FLICK_MIN_PX && Math.abs(velocity) >= DRAG_FLICK_VELOCITY && Math.sign(velocity) === Math.sign(dx);
  return far || flick ? dir : 0;
}

/** 끄는 중 화면에 반영할 이동량. 갈 수 없는 쪽으로 끌면 저항을 준다 */
export function applyResistance(dx: number, hasPrev: boolean, hasNext: boolean): number {
  if (dx > 0 && !hasPrev) return dx * DRAG_EDGE_RESISTANCE;
  if (dx < 0 && !hasNext) return dx * DRAG_EDGE_RESISTANCE;
  return dx;
}

/** 끌기를 시작할지: 5px를 넘고 가로 이동이 세로 이동 이상일 때 */
export function isHorizontalDrag(dx: number, dy: number): boolean {
  return Math.abs(dx) > DRAG_START_PX && Math.abs(dx) >= Math.abs(dy);
}

/** 구버전 캐러셀 목록의 인라인 transform에서 x(px). `translate3d(…)` 꼴이 아니면 null */
export function parseTranslateX(transform: string): number | null {
  const m = /translate3d\(\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)(?:px)?\s*,/i.exec(transform);
  return m ? Number(m[1]) : null;
}

/**
 * 버튼으로 넘길 때 X 목록이 도착할 x. dir 1 = 다음(왼쪽으로 이동).
 * ongoing은 아직 끝나지 않은 넘기기의 목적지이고, 없으면 from을 폭의 배수로 맞춘 곳이 기준이다.
 */
export function slideTarget(from: number, width: number, dir: number, ongoing: number | null): number {
  return (ongoing ?? Math.round(from / width) * width) - dir * width;
}

/**
 * X가 from에서 to로 가는 중 x일 때 남겨 둘 translate. 진행률만큼 carry를 줄이므로
 * |carry| ≤ |to - from|이면 합(x + 결과)은 from + carry에서 to까지 단조롭게 가고 to를 지나치지 않는다.
 */
export function remainingTranslate(x: number, from: number, to: number, carry: number): number {
  const p = to === from ? 1 : Math.min(Math.max((x - from) / (to - from), 0), 1);
  return carry * (1 - p);
}

/**
 * 피드 스크롤 상자에서 놓은 뒤 갈 위치: 끌기 시작 위치(base)에서 방향으로 스냅 한 칸.
 * dir 1 = 다음(scrollLeft 증가, 왼쪽으로 끎), -1 = 이전. 끈 거리·속도와 상관없이 한 칸만 간다.
 * base는 가장 가까운 후보로 맞춘 뒤 한 칸 옮기며, 그쪽에 후보가 없으면(끝) 맞춘 위치에 머문다. 후보가 없으면 base 그대로.
 */
export function stepSnap(positions: number[], base: number, dir: 1 | -1): number {
  const sorted = [...new Set(positions.map((p) => Math.round(p)))].sort((a, b) => a - b);
  if (sorted.length === 0) return base;
  const cur = nearestSnap(sorted, base);
  const i = sorted.indexOf(cur);
  return sorted[Math.min(Math.max(i + dir, 0), sorted.length - 1)];
}

/**
 * 피드 스크롤 상자에서 놓을 때 갈 위치. 속도(튕김)는 보지 않는다.
 * 놓은 위치(current)에 가장 가까운 스냅으로 가되, 끈 방향으로 최소 한 칸(stepSnap)은 간다.
 * 천천히 끌어 두 칸 이상 지나갔으면 그 위치가 그대로 반영된다. 순이동이 0이면 base에 가장 가까운 스냅.
 */
export function releaseSnap(positions: number[], base: number, current: number): number {
  if (current === base) return nearestSnap(positions, base);
  const dir = current > base ? 1 : -1;
  const one = stepSnap(positions, base, dir);
  const near = Math.round(nearestSnap(positions, current));
  return dir === 1 ? Math.max(one, near) : Math.min(one, near);
}

/** 후보 스냅 위치 중 target에 가장 가까운 것. 후보가 없으면 target 그대로 */
export function nearestSnap(positions: number[], target: number): number {
  let best = target;
  let bestD = Infinity;
  for (const p of positions) {
    const d = Math.abs(p - target);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
