import { describe, expect, it } from 'vitest';
import type { UserInfo } from '@/features/feed-filter/users';
import { LIMIT_ALL, formatFollowerLimit, shouldHide, type VerifiedOptions } from '@/features/feed-filter/verified';

const opts = (o: Partial<VerifiedOptions> = {}): VerifiedOptions => ({ enabled: true, maxFollowers: null, exceptFollowing: false, ...o });
const u = (o: Partial<UserInfo> = {}): UserInfo => ({ blue: true, type: null, followers: 100, following: false, ...o });

describe('shouldHide', () => {
  it('꺼져 있으면 show', () => {
    expect(shouldHide({ badge: true, user: u(), opts: opts({ enabled: false }) })).toBe('show');
  });
  it('파란 배지가 없으면 show', () => {
    expect(shouldHide({ badge: false, user: u(), opts: opts() })).toBe('show');
    expect(shouldHide({ badge: false, opts: opts({ exceptFollowing: true, maxFollowers: 10 }) })).toBe('show');
  });
  it('type이 있으면(기업·정부) show', () => {
    expect(shouldHide({ badge: true, user: u({ type: 'Business' }), opts: opts() })).toBe('show');
  });
  it('조건이 없으면 사용자 정보 없이도 hide', () => {
    expect(shouldHide({ badge: true, opts: opts() })).toBe('hide');
    expect(shouldHide({ badge: true, user: u({ followers: null }), opts: opts() })).toBe('hide');
  });
  it('팔로우 중이고 제외가 켜져 있으면 show', () => {
    expect(shouldHide({ badge: true, user: u({ following: true }), opts: opts({ exceptFollowing: true }) })).toBe('show');
    expect(shouldHide({ badge: true, user: u({ following: true }), opts: opts({ exceptFollowing: false }) })).toBe('hide');
  });
  it('제외가 켜져 있고 사용자 정보가 없으면 unknown(팔로워 조건 무관)', () => {
    expect(shouldHide({ badge: true, opts: opts({ exceptFollowing: true }) })).toBe('unknown');
    expect(shouldHide({ badge: true, opts: opts({ exceptFollowing: true, maxFollowers: 1000 }) })).toBe('unknown');
  });
  it('팔로워 상한: 정보 없음 unknown, 미만 hide, 이상 show', () => {
    const o = opts({ maxFollowers: 1000 });
    expect(shouldHide({ badge: true, opts: o })).toBe('unknown');
    expect(shouldHide({ badge: true, user: u({ followers: null }), opts: o })).toBe('unknown');
    expect(shouldHide({ badge: true, user: u({ followers: 999 }), opts: o })).toBe('hide');
    expect(shouldHide({ badge: true, user: u({ followers: 1000 }), opts: o })).toBe('show');
    expect(shouldHide({ badge: true, user: u({ followers: 5000 }), opts: o })).toBe('show');
  });
  it('색을 알 수 없는 마크(구버전)는 사용자 정보가 있어야 숨긴다', () => {
    const base = { badge: true, colorUnknown: true, opts: opts() };
    expect(shouldHide(base)).toBe('unknown');
    expect(shouldHide({ ...base, user: u({ type: 'Government' }) })).toBe('show');
    expect(shouldHide({ ...base, user: u() })).toBe('hide');
    expect(shouldHide({ ...base, badge: false })).toBe('show');
  });
  it('제외와 상한 조합', () => {
    const o = opts({ maxFollowers: 1000, exceptFollowing: true });
    expect(shouldHide({ badge: true, user: u({ followers: 10 }), opts: o })).toBe('hide');
    expect(shouldHide({ badge: true, user: u({ followers: 10, following: true }), opts: o })).toBe('show');
    expect(shouldHide({ badge: true, user: u({ followers: null }), opts: o })).toBe('unknown');
  });
});

describe('formatFollowerLimit', () => {
  it('0은 꺼 둠, LIMIT_ALL은 모두, 그 외는 한국어 단위 미만', () => {
    expect(formatFollowerLimit(0)).toBe('꺼 둠');
    expect(formatFollowerLimit(LIMIT_ALL)).toBe('모두');
    expect(formatFollowerLimit(100)).toBe('100 미만');
    expect(formatFollowerLimit(500)).toBe('500 미만');
    expect(formatFollowerLimit(1000)).toBe('1천 미만');
    expect(formatFollowerLimit(5000)).toBe('5천 미만');
    expect(formatFollowerLimit(10000)).toBe('1만 미만');
    expect(formatFollowerLimit(200000)).toBe('20만 미만');
    expect(formatFollowerLimit(1000000)).toBe('100만 미만');
  });
});
