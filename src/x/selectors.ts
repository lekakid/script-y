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
  /** 액션 바의 공유 버튼(button 자체, 왼쪽 클릭은 X 공유 메뉴) */
  shareButton: '[role="group"] button[data-engagement-action="share"]',
} as const;

/** 구 경로 /i/api/graphql/<id>/<Op> 와 신 경로 api.x.com/graphql/<id>/<Op> 모두 */
export const GRAPHQL_PATH_RE = /\/graphql\/[^/?#]+\/([^/?#]+)/;

/** 미디어 보기 화면(/<user>/status/<id>/photo|video/<n> 모달). aria-label은 언어마다 달라 쓰지 않는다 */
export const SEL_MEDIA_VIEWER = {
  /** 모달 표면 */
  surface: '[role="dialog"][data-slot="xds-modal-surface"]',
  /** 오른쪽 위 툴바: 오른쪽 칸을 접고 펴는 » 버튼을 감싼 div(클래스 기반) */
  toolbar: '[data-slot="xds-modal-surface"] div.absolute.end-0.top-0',
} as const;

/** layout 기능이 쓰는 레이아웃 셀렉터(2026-12 새 프론트엔드, Tailwind 기반) */
export const SEL_LAYOUT = {
  /** 앱 프레임. CSS 변수 --x-main-column-width, --x-timeline-max-width 로 폭이 정해진다 */
  appFrame: '[data-app-frame]',
  /** 가운데 열 */
  main: '[data-app-frame] main',
  /** 가운데 열의 부모(lg 이상에서 grid). 오른쪽 사이드바는 같은 부모의 aside */
  columns: '[data-app-frame] div:has(> main)',
  aside: '[data-app-frame] aside',
  /** 사이드바 블록(화면마다 순서·유무가 다르다). 검색창: form[role=search]을 감싼 div 묶음 */
  asideSearch: '[data-app-frame] aside div:has(> div > form[role="search"])',
  /** Premium 구독 카드 */
  asidePremium: '[data-app-frame] aside section:has(a[href="/i/premium_sign_up"])',
  /** 트렌드: 바깥 section의 직계 자식 '더 보기' 링크로 고른다(안쪽 section[aria-labelledby]와 구분) */
  asideTrends: '[data-app-frame] aside section:has(> a[href="/explore"])',
  /** 팔로우 추천 / 나를 위한 추천 */
  asideWhoToFollow: '[data-app-frame] aside section:has([data-who-to-follow])',
  /** 연관된 사람(트윗 상세): 사용자 카드가 section > div 바로 아래에 있다. 트렌드·팔로우 추천은 카드가 더 깊어 걸리지 않는다 */
  asideRelated: '[data-app-frame] aside section:has(> div > [role="link"][data-href])',
  /** 왼쪽 메뉴 영역. 항목은 aria-label이 언어마다 달라 href로 고른다 */
  navLink: (href: string) => `[data-app-frame-nav] nav a[href="${href}"]`,
  /**
   * 게시물 액션 바 항목. action: reply / retweet / like / share(북마크는 actionBookmark).
   * data-engagement-action="media"(본문 이미지 링크)는 [role="group"] 밖이라 걸리지 않는다
   */
  actionItem: (action: string) => `article [role="group"] [data-engagement-action="${action}"]`,
  /** 북마크: 타임라인에서는 display:contents인 span이라 크기가 없어, 바로 감싼 div를 고른다(상세 화면의 div도 같은 식으로 걸린다) */
  actionBookmark: 'article [role="group"] div:has(> [data-engagement-action="bookmark"])',
  /** 액션 바의 Grok 설명 버튼: 고정 속성이 없어, 바로 뒤 형제 div 안에 북마크가 있는 버튼으로 고른다(없는 게시물도 있다) */
  actionGrok:
    'article [role="group"] > div > button:not([data-engagement-action]):has(+ div [data-engagement-action="bookmark"])',
} as const;

/** feed-filter 기능이 쓰는 타임라인 셀렉터 */
export const SEL_FEED = {
  /** 가상 스크롤 타임라인 셀(position:absolute + translateY) */
  cell: 'main ul > li[data-index]',
  /** 광고 셀: article이 있고, promoted 표시가 있거나 작성 시각 링크가 없다 */
  adCell: 'main ul > li[data-index]:has([role="article"]):is(:has([id$="-promoted"]), :not(:has(a[id$="-time"])))',
  /** 팔로우 추천 셀: h2가 있고 article이 없다 */
  whoToFollowCell: 'main ul > li[data-index]:has(h2):not(:has([role="article"]))',
  /** 작성자 영역 안의 파란 인증 아이콘(금색 #icon-verified-business-color, 회색 정부 아이콘은 대상 아님) */
  verifiedBadge: '[id$="-author"] use[href="#icon-verified-premium-color"]',
} as const;
