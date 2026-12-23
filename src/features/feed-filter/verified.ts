import type { UserInfo } from './users';

export interface VerifiedOptions {
  enabled: boolean;
  /** 이 값보다 팔로워가 적을 때만 숨김. null이면 상관없음 */
  maxFollowers: number | null;
  /** 팔로우 중인 계정은 제외 */
  exceptFollowing: boolean;
}

export type Verdict = 'hide' | 'show' | 'unknown';

/**
 * 인증 계정 게시물을 숨길지 판정한다. unknown(정보 부족)은 호출자가 일단 보여 두고 정보가 오면 다시 판정한다.
 * - badge: DOM의 작성자 영역에 파란 인증 마크가 있는지. 없으면 대상 아님.
 * - colorUnknown: 마크만으로 색을 알 수 없는 구버전 UI. 사용자 정보가 올 때까지 판정을 미룬다.
 * - user.type이 있으면(기업·정부 등) 파란 마크가 아니므로 대상 아님.
 */
export function shouldHide(input: { badge: boolean; colorUnknown?: boolean; user?: UserInfo; opts: VerifiedOptions }): Verdict {
  const { badge, colorUnknown, user, opts } = input;
  if (!opts.enabled) return 'show';
  if (!badge) return 'show';
  if (user?.type) return 'show';
  if (colorUnknown && !user) return 'unknown';
  if (opts.exceptFollowing) {
    if (!user) return 'unknown';
    if (user.following) return 'show';
  }
  if (opts.maxFollowers === null) return 'hide';
  if (!user || user.followers === null) return 'unknown';
  return user.followers < opts.maxFollowers ? 'hide' : 'show';
}

/** 슬라이더의 '모두 숨김' 값(Infinity는 JSON으로 저장되지 않아 -1로 표시) */
export const LIMIT_ALL = -1;

/** 인증 계정 숨김 슬라이더의 값 표시: 0은 '꺼 둠', LIMIT_ALL은 '모두', 그 외 '<n> 미만'(n은 한국어 단위) */
export function formatFollowerLimit(n: number): string {
  if (n === LIMIT_ALL) return '모두';
  if (n <= 0) return '꺼 둠';
  if (n >= 10000 && n % 10000 === 0) return `${n / 10000}만 미만`;
  if (n >= 1000 && n % 1000 === 0) return `${n / 1000}천 미만`;
  return `${n} 미만`;
}
