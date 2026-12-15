/** 레이아웃 설정 항목 정의(메뉴·폭). 저장 키는 ctx.storage 기준. */

export interface NavItem {
  id: string;
  label: string;
  href: string;
}

/** 왼쪽 메뉴에서 숨길 수 있는 항목(홈·프로필·더 보기는 대상 아님) */
export const NAV_ITEMS: NavItem[] = [
  { id: 'explore', label: '탐색하기', href: '/explore' },
  { id: 'notifications', label: '알림', href: '/notifications' },
  { id: 'connect', label: '팔로우', href: '/i/connect_people' },
  { id: 'chat', label: '채팅', href: '/i/chat' },
  { id: 'calls', label: '통화', href: '/i/calls' },
  { id: 'grok', label: 'Grok', href: '/i/grok' },
  { id: 'history', label: '북마크', href: '/i/history' },
  { id: 'studio', label: '크리에이터 스튜디오', href: '/i/jf/creators/studio' },
  { id: 'articles', label: '아티클', href: '/compose/articles' },
  { id: 'premium', label: 'Premium', href: '/i/premium_sign_up' },
];

/** 타임라인 폭 선택지. ''은 기본(600px) */
export const WIDTH_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '기본 (600px)' },
  { value: '700', label: '700px' },
  { value: '800', label: '800px' },
  { value: '900', label: '900px' },
  { value: '1000', label: '1000px' },
  { value: 'max', label: '화면에 맞춤' },
];

/** px 값이 있는 폭 목록(max 제외) */
export const WIDTH_PX = ['700', '800', '900', '1000'] as const;

export interface LayoutState {
  width: string;
  hideRight: boolean;
  /** 숨길 메뉴 id 목록 */
  hideNav: string[];
  hideAds: boolean;
  hideWhoToFollow: boolean;
  hideForYou: boolean;
}
