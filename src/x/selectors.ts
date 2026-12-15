/**
 * X(x.com) DOM 셀렉터·경로 상수. 사이트 마크업이 바뀌면 여기만 고친다.
 * 2026-12 새 프론트엔드 기준: data-testid·<time>은 거의 없고 id 접미사·data-slot·data-engagement-action을 쓴다.
 */
export const SEL = {
  /** 트윗 article. 인용 트윗은 이 안에 중첩된 article이므로 바깥 것만 쓴다(observer 참고). */
  tweet: 'article',
  /** 인용 트윗 프레임(role="link", data-href). 안의 링크·버튼은 본문 트윗의 것이 아니다. */
  quoteFrame: '[data-slot="embedded-tweet-frame"]',
  /** 작성 시각 링크 (href가 /<user>/status/<id>) */
  timeLink: 'a[id$="-time"]',
  statusLink: 'a[href*="/status/"]',
  /** 작성자 영역. 안의 첫 링크 href가 /<screen_name> */
  author: '[id$="-author"]',
  /** 액션 바 후보 */
  actionBar: '[role="group"]',
  /** 액션 바 안의 버튼 래퍼(reply/retweet/like/bookmark/share) */
  engagement: '[data-engagement-action]',
  /** SSR 스트리밍 데이터 script(TanStack Router). 실행 직후 스스로 삭제된다. */
  ssrStream: 'script[data-tsr-stream-part]',
} as const;

/** 구 경로 /i/api/graphql/<id>/<Op> 와 신 경로 api.x.com/graphql/<id>/<Op> 모두 */
export const GRAPHQL_PATH_RE = /\/graphql\/[^/?#]+\/([^/?#]+)/;
