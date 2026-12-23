import { describe, expect, it } from 'vitest';
import { ARTICLE_ATTR, ATTR, buildFeedCss, COLLAPSE, feedAttrs } from '@/features/feed-filter/css';
import { LEGACY_VERIFIED, SEL_FEED } from '@/x/selectors';

describe('feedAttrs', () => {
  it('기본은 모두 null', () => {
    expect(Object.values(feedAttrs({ hideAds: false, hideWhoToFollow: false })).every((v) => v === null)).toBe(true);
  });
  it('켜면 빈 문자열', () => {
    const a = feedAttrs({ hideAds: true, hideWhoToFollow: true });
    expect(a['data-y-feed-hide-ads']).toBe('');
    expect(a['data-y-feed-hide-wtf']).toBe('');
  });
});

describe('buildFeedCss', () => {
  const css = buildFeedCss();
  it('광고·팔로우 추천 셀을 1px로 접는다', () => {
    expect(css).toContain(`html[${ATTR.hideAds}] ${SEL_FEED.adCell}{${COLLAPSE}}`);
    expect(css).toContain(`html[${ATTR.hideWhoToFollow}] ${SEL_FEED.whoToFollowCell}{${COLLAPSE}}`);
    expect(COLLAPSE).toContain('height:1px !important');
    expect(css).toContain('[id$="-promoted"]');
  });
  it('가린 article을 가진 li를 접는다', () => {
    expect(ARTICLE_ATTR).toBe('data-y-feed-hidden');
    expect(css).toContain(`${SEL_FEED.cell}:has(article[data-y-feed-hidden]){${COLLAPSE}}`);
  });
  it('인증 아이콘 셀렉터는 작성자 영역 안의 premium-color와 구버전 마크', () => {
    expect(SEL_FEED.verifiedBadge).toBe(`[id$="-author"] use[href="#icon-verified-premium-color"], ${LEGACY_VERIFIED}`);
  });
});
