import { SEL_LAYOUT as S } from '../../x/selectors';

/** 레이아웃 설정 항목 정의(메뉴·사이드바 블록·폭). 저장 키는 ctx.storage 기준. */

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

export interface AsideItem {
  id: string;
  label: string;
  selector: string;
}

/** 오른쪽 사이드바에서 숨길 수 있는 블록 */
export const ASIDE_ITEMS: AsideItem[] = [
  { id: 'search', label: '검색창', selector: S.asideSearch },
  { id: 'premium', label: 'Premium 구독', selector: S.asidePremium },
  { id: 'trends', label: '트렌드', selector: S.asideTrends },
  { id: 'wtf', label: '팔로우 추천', selector: S.asideWhoToFollow },
  { id: 'related', label: '연관된 사람', selector: S.asideRelated },
];

/** 게시물 액션 바에서 숨길 수 있는 버튼 */
export const ACTION_ITEMS: AsideItem[] = [
  { id: 'reply', label: '답글', selector: S.actionItem('reply') },
  { id: 'retweet', label: '재게시', selector: S.actionItem('retweet') },
  { id: 'like', label: '마음에 들어요', selector: S.actionItem('like') },
  { id: 'bookmark', label: '북마크', selector: S.actionBookmark },
  { id: 'share', label: '공유', selector: S.actionItem('share') },
  { id: 'grok', label: 'Grok 설명', selector: S.actionGrok },
];

/** 타임라인 폭 선택지. ''은 기본(600px) */
export const WIDTH_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '기본' },
  { value: '700', label: '700' },
  { value: '800', label: '800' },
  { value: '900', label: '900' },
  { value: '1000', label: '1000' },
  { value: 'max', label: '화면 맞춤' },
];

/** px 값이 있는 폭 목록(max 제외) */
export const WIDTH_PX = ['700', '800', '900', '1000'] as const;

export interface LayoutState {
  width: string;
  hideRight: boolean;
  /** 숨길 사이드바 블록 id 목록 */
  hideAside: string[];
  /** 숨길 메뉴 id 목록 */
  hideNav: string[];
  /** 숨길 게시물 액션 버튼 id 목록 */
  hideAction: string[];
  hideAds: boolean;
  hideWhoToFollow: boolean;
}
