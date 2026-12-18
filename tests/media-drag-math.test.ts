import { describe, expect, it } from 'vitest';
import { applyResistance, decideSlide, isHorizontalDrag, nearestSnap, releaseSnap, stepSnap } from '@/features/convenience/media-drag-math';

describe('decideSlide', () => {
  it('폭의 20% 이상 왼쪽으로 끌면 다음', () => {
    expect(decideSlide(-210, 1000, 0, true, true)).toBe(1);
  });
  it('폭의 20% 이상 오른쪽으로 끌면 이전', () => {
    expect(decideSlide(210, 1000, 0, true, true)).toBe(-1);
  });
  it('짧고 느리면 그대로', () => {
    expect(decideSlide(-100, 1000, -0.1, true, true)).toBe(0);
  });
  it('짧아도 빠르면 넘김', () => {
    expect(decideSlide(-60, 1000, -0.8, true, true)).toBe(1);
  });
  it('너무 짧으면 빨라도 그대로', () => {
    expect(decideSlide(-20, 1000, -2, true, true)).toBe(0);
  });
  it('속도 방향이 반대면 쓸어 넘김이 아님', () => {
    expect(decideSlide(-60, 1000, 0.8, true, true)).toBe(0);
  });
  it('갈 수 없는 쪽이면 그대로', () => {
    expect(decideSlide(300, 1000, 1, false, true)).toBe(0);
    expect(decideSlide(-300, 1000, -1, true, false)).toBe(0);
  });
  it('폭 0이나 이동 0은 그대로', () => {
    expect(decideSlide(-100, 0, 0, true, true)).toBe(0);
    expect(decideSlide(0, 1000, 0, true, true)).toBe(0);
  });
});

describe('applyResistance', () => {
  it('갈 수 있는 쪽은 그대로', () => {
    expect(applyResistance(100, true, true)).toBe(100);
    expect(applyResistance(-100, true, true)).toBe(-100);
  });
  it('첫 장에서 오른쪽, 마지막 장에서 왼쪽은 저항', () => {
    expect(applyResistance(100, false, true)).toBeCloseTo(30);
    expect(applyResistance(-100, true, false)).toBeCloseTo(-30);
  });
  it('첫 장에서 왼쪽은 그대로', () => {
    expect(applyResistance(-100, false, true)).toBe(-100);
  });
});

describe('isHorizontalDrag', () => {
  it('5px 이하는 아님', () => {
    expect(isHorizontalDrag(5, 0)).toBe(false);
  });
  it('가로가 더 크면 시작', () => {
    expect(isHorizontalDrag(-8, 3)).toBe(true);
  });
  it('세로가 더 크면 아님', () => {
    expect(isHorizontalDrag(8, 20)).toBe(false);
  });
});

describe('stepSnap', () => {
  const pos = [0, 400, 857, 1300];
  it('방향으로 한 칸만', () => {
    expect(stepSnap(pos, 400, 1)).toBe(857);
    expect(stepSnap(pos, 400, -1)).toBe(0);
  });
  it('기준이 스냅 사이면 가까운 스냅에서 한 칸', () => {
    expect(stepSnap(pos, 420, 1)).toBe(857);
    expect(stepSnap(pos, 650, 1)).toBe(1300);
  });
  it('끝에서는 머문다', () => {
    expect(stepSnap(pos, 1300, 1)).toBe(1300);
    expect(stepSnap(pos, 0, -1)).toBe(0);
  });
  it('후보 순서·중복·소수점과 무관', () => {
    expect(stepSnap([857.4, 0, 400.2, 400], 0, 1)).toBe(400);
  });
  it('후보가 없으면 기준 그대로', () => {
    expect(stepSnap([], 123, 1)).toBe(123);
  });
});

describe('releaseSnap', () => {
  const pos = [0, 400, 857, 1300, 1750];
  it('조금만 끌어도 끈 방향으로 한 칸', () => {
    expect(releaseSnap(pos, 400, 420)).toBe(857);
    expect(releaseSnap(pos, 400, 380)).toBe(0);
  });
  it('두 칸 이상 지나가면 놓은 위치에 가장 가까운 사진', () => {
    expect(releaseSnap(pos, 0, 900)).toBe(857);
    expect(releaseSnap(pos, 0, 1250)).toBe(1300);
    expect(releaseSnap(pos, 1750, 380)).toBe(400);
  });
  it('되돌아와 순이동이 0이면 기준 위치', () => {
    expect(releaseSnap(pos, 400, 400)).toBe(400);
  });
  it('끝에서는 머문다', () => {
    expect(releaseSnap(pos, 1750, 1750.5)).toBe(1750);
  });
});

describe('nearestSnap', () => {
  it('가장 가까운 후보', () => {
    expect(nearestSnap([0, 400, 857], 500)).toBe(400);
    expect(nearestSnap([0, 400, 857], 700)).toBe(857);
  });
  it('후보가 없으면 그대로', () => {
    expect(nearestSnap([], 123)).toBe(123);
  });
});
