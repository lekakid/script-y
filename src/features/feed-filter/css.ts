import { SEL_FEED as S } from '../../x/selectors';

/** html에 붙는 속성 이름 */
export const ATTR = {
  hideAds: 'data-y-feed-hide-ads',
  hideWhoToFollow: 'data-y-feed-hide-wtf',
} as const;

/** 가려야 할 article에 붙는 속성(가상 스크롤이 li를 재활용하므로 li가 아니라 article에 붙인다) */
export const ARTICLE_ATTR = 'data-y-feed-hidden';

export interface FeedState {
  hideAds: boolean;
  hideWhoToFollow: boolean;
}

/** 상태 → html 속성(null이면 제거) */
export function feedAttrs(state: FeedState): Record<string, string | null> {
  return {
    [ATTR.hideAds]: state.hideAds ? '' : null,
    [ATTR.hideWhoToFollow]: state.hideWhoToFollow ? '' : null,
  };
}

/**
 * 타임라인 셀을 줄이는 선언. display:none·height:0은 가상 스크롤이 크기를 다시 재지 않아 빈 공간이 남으므로
 * 1px로 줄여 재측정시킨다.
 */
export const COLLAPSE = 'height:1px !important;overflow:hidden !important;visibility:hidden';

/** 고정 CSS 한 벌. 실제 적용 여부는 html·article 속성이 정한다. */
export function buildFeedCss(): string {
  return [
    `html[${ATTR.hideAds}] ${S.adCell}{${COLLAPSE}}`,
    `html[${ATTR.hideWhoToFollow}] ${S.whoToFollowCell}{${COLLAPSE}}`,
    `${S.cell}:has(article[${ARTICLE_ATTR}]){${COLLAPSE}}`,
  ].join('\n');
}
