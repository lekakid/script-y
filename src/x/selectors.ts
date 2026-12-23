/**
 * X(x.com) DOM 셀렉터·경로 상수. 사이트 마크업이 바뀌면 여기만 고친다.
 * 두 프론트엔드를 지원한다. 새 UI(2026-12)는 data-testid·<time>이 거의 없어 id 접미사·data-slot·data-engagement-action을 쓰고,
 * 구버전 UI는 data-testid를 쓴다. SEL은 두 UI의 선택자를 콤마 목록으로 함께 둔다(클래스·id는 자동 생성이라 쓰지 않는다).
 * SEL_FEED·SEL_MEDIA_VIEWER·SEL_LAYOUT도 두 UI를 지원한다.
 */

/** 구버전 UI의 게시물 article */
export const LEGACY_TWEET = 'article[data-testid="tweet"]';

/** 구버전 UI의 인증 마크. 파란색과 회색(정부)의 표식이 같아 마크만으로는 종류를 알 수 없다 */
export const LEGACY_VERIFIED = '[data-testid="User-Name"] [data-testid="icon-verified"]';

export const SEL = {
  /** 트윗 article. 인용 트윗은 이 안에 중첩된 article이므로 바깥 것만 쓴다(observer 참고). */
  tweet: 'article',
  /** 인용 트윗 프레임(role="link"; 구버전은 data-href 없이 안에 User-Name이 있다). 안의 링크·버튼은 본문 트윗의 것이 아니다. */
  quoteFrame: `[data-slot="embedded-tweet-frame"], ${LEGACY_TWEET} div[role="link"]:has([data-testid="User-Name"])`,
  /** 작성 시각 링크 (href가 /<user>/status/<id>) */
  timeLink: 'a[id$="-time"], [data-testid="User-Name"] a[href*="/status/"]:has(> time)',
  statusLink: 'a[href*="/status/"]',
  /** 작성자 영역. 안의 첫 링크 href가 /<screen_name> */
  author: '[id$="-author"], [data-testid="User-Name"]',
  /** 액션 바 후보 */
  actionBar: '[role="group"]',
  /** 액션 바 안의 버튼 래퍼(reply/retweet/like/bookmark/share). 구버전은 하트 버튼(unlike는 리포트로 확인하지 못한 값) */
  engagement: '[data-engagement-action], [data-testid="like"], [data-testid="unlike"]',
  /**
   * 액션 바의 공유 버튼(button 자체, 왼쪽 클릭은 X 공유 메뉴).
   * 구버전은 표식이 없어, 하트가 있는 액션 바에서 메뉴를 여는 버튼 중 data-testid가 없는 것으로 고른다(칸 순서에 의존하지 않음)
   */
  shareButton: `[role="group"] button[data-engagement-action="share"], ${LEGACY_TWEET} [role="group"]:has([data-testid="like"], [data-testid="unlike"]) button[aria-haspopup]:not([data-testid])`,
} as const;

/** 구 경로 /i/api/graphql/<id>/<Op> 와 신 경로 api.x.com/graphql/<id>/<Op> 모두 */
export const GRAPHQL_PATH_RE = /\/graphql\/[^/?#]+\/([^/?#]+)/;

/** 미디어 보기 캐러셀. 새 UI의 모달 표면 안, 또는 구버전 UI의 #layers 안 모달 */
const VIEWER_CAROUSEL = '[data-slot="xds-modal-surface"] [role="group"][aria-roledescription]';
const LEGACY_VIEWER_CAROUSEL = '#layers [role="dialog"][aria-modal="true"] [role="group"][aria-roledescription]';

/** 구버전 UI의 영상 플레이어. 영상을 덮는 투명 요소가 button이 아닌 div다 */
export const LEGACY_VIDEO_PLAYER = '[data-testid="videoPlayer"]';

/** 구버전 UI의 사진 확대 창. 다른 모달과 구분하려고 사진 슬라이드(swipe-to-dismiss)를 품은 것만 고른다 */
export const LEGACY_VIEWER = '#layers [role="dialog"][aria-modal="true"]:has([data-testid="swipe-to-dismiss"])';

/**
 * 구버전의 오른쪽 위 » 버튼 칸. 표식이 없어, 사진을 품은 div 뒤에 오는 'button을 직계로 가진 div' 형제 중 두 번째로 고른다
 * (첫 번째는 닫기). 캐러셀 안의 이전·다음 화살표는 제외한다
 */
const LEGACY_VIEWER_TOOLBAR =
  '#layers [role="dialog"][aria-modal="true"] div:has([data-testid="swipe-to-dismiss"]) ~ div:has(> button) ~ div:has(> button):not([aria-roledescription] *)';

/** 미디어 보기 화면(/<user>/status/<id>/photo|video/<n> 모달). aria-label은 언어마다 달라 쓰지 않는다 */
export const SEL_MEDIA_VIEWER = {
  /** 모달 표면. 두 UI */
  surface: `[role="dialog"][data-slot="xds-modal-surface"], ${LEGACY_VIEWER}`,
  /** 오른쪽 위 툴바: 오른쪽 칸을 접고 펴는 » 버튼을 감싼 div. 두 UI(새 UI는 클래스 기반, 구버전은 구조 기반) */
  toolbar: `[data-slot="xds-modal-surface"] div.absolute.end-0.top-0, ${LEGACY_VIEWER_TOOLBAR}`,
  /**
   * 슬라이드 캐러셀(role=group, aria-roledescription은 언어별이라 값은 보지 않음). 두 UI.
   * CSS에서 뒤에 :has(…)와 자손을 이어 쓰므로 콤마 목록이 아니라 :is(…)로 묶는다
   */
  carousel: `:is(${VIEWER_CAROUSEL}, ${LEGACY_VIEWER_CAROUSEL})`,
  /** 캐러셀의 슬라이드 목록(X가 transform으로 이동시킴, 자식은 role=listitem). 구버전은 캐러셀과 목록 사이에 div가 하나 있다 */
  carouselList: `${VIEWER_CAROUSEL} > [role="list"], ${LEGACY_VIEWER_CAROUSEL} > div > [role="list"]`,
} as const;

/**
 * href가 path와 같거나, 그 뒤에 `?`(쿼리) 또는 `/`(하위 경로)가 이어지는 링크 조건.
 * 접두 일치(^=path)는 /explore가 /explorer까지 잡으므로 쓰지 않는다. `a` 바로 뒤에 붙여 쓴다.
 */
export const hrefIs = (path: string): string => `:is([href="${path}"],[href^="${path}?"],[href^="${path}/"])`;

/**
 * 왼쪽 메뉴 등에서 쓰는 X 자체 경로. X가 정한 값이라 바뀔 수 있다.
 * hrefIs가 쿼리·하위 경로가 붙는 정도는 견디지만, X가 경로 이름을 바꾸면 UI가 바뀔 때 여기서 다시 확인해야 한다.
 */
export const X_PATH = {
  explore: '/explore',
  notifications: '/notifications',
  connect: '/i/connect_people',
  chat: '/i/chat',
  calls: '/i/calls',
  grok: '/i/grok',
  history: '/i/history',
  studio: '/i/jf/creators/studio',
  articles: '/compose/articles',
  premium: '/i/premium_sign_up',
} as const;

const LEGACY_COLUMN = '[data-testid="primaryColumn"]';
const LEGACY_SIDEBAR = '[data-testid="sidebarColumn"]';
/** 구버전 사이드바 블록 목록의 직계 칸. 칸째 숨겨야 여백이 남지 않는다 */
const LEGACY_BLOCK = `${LEGACY_SIDEBAR} div[aria-label] > div > div`;
const LEGACY_SEARCH_BLOCK = `${LEGACY_BLOCK}:has(form[role="search"])`;
/** 구버전 main 중 오른쪽 사이드바가 있는 화면(설정·채팅 등은 제외) */
const LEGACY_MAIN = `main[role="main"]:has(${LEGACY_SIDEBAR})`;
/** 구버전의 전체 폭 틀(main 바로 아래 div) */
const LEGACY_FRAME = `${LEGACY_MAIN} > div:has(${LEGACY_SIDEBAR})`;
/** 구버전 액션 바의 직계 칸(버튼 하나씩). 카드 등의 다른 role="group"과 구분하려고 하트가 있는 것만 본다 */
const LEGACY_ACTION_CELL = `${LEGACY_TWEET} [role="group"]:has([data-testid="like"], [data-testid="unlike"]) > div`;
const LEGACY_ACTIONS: Record<string, string> = {
  reply: '[data-testid="reply"]',
  retweet: '[data-testid="retweet"], [data-testid="unretweet"]',
  like: '[data-testid="like"], [data-testid="unlike"]',
  share: 'button[aria-haspopup]:not([data-testid])',
};

/**
 * layout 기능이 쓰는 레이아웃 셀렉터. 새 프론트엔드(2026-12, Tailwind 기반)와 구버전 UI(legacy*).
 * CSS에서 앞에 html[속성]을 붙이고 closest로도 쓰므로 두 UI를 합칠 때 콤마 목록이 아니라 :is(…)로 묶는다.
 * 폭 규칙용 appFrame·main·columns는 새 UI 전용, legacy*는 구버전 전용이다.
 */
export const SEL_LAYOUT = {
  /** 앱 프레임. CSS 변수 --x-main-column-width, --x-timeline-max-width 로 폭이 정해진다 */
  appFrame: '[data-app-frame]',
  /** 가운데 열 */
  main: '[data-app-frame] main',
  /** 가운데 열의 부모(lg 이상에서 grid). 오른쪽 사이드바는 같은 부모의 aside */
  columns: '[data-app-frame] div:has(> main)',
  /** 구버전 가운데 열(화면 종류와 상관없이) */
  legacyColumn: LEGACY_COLUMN,
  /** 구버전 왼쪽 헤더(사이드바가 있는 화면) */
  legacyHeader: `header[role="banner"]:has(~ main[role="main"] ${LEGACY_SIDEBAR})`,
  /** 구버전 main(사이드바가 있는 화면) */
  legacyMain: LEGACY_MAIN,
  /** 구버전 틀과 그 안쪽 래퍼. querySelector의 첫 결과는 바깥 틀이다 */
  legacyFrame: `:is(${LEGACY_FRAME}, ${LEGACY_FRAME} > div:has(${LEGACY_SIDEBAR}), ${LEGACY_FRAME} > div > div:has(${LEGACY_SIDEBAR}))`,
  /** 구버전 가운데 열(폭 규칙이 걸리는 화면) */
  legacyPrimary: `${LEGACY_MAIN} ${LEGACY_COLUMN}`,
  /** 구버전 가운데 열 안에서 최대 600px이 걸리는 래퍼(직계·손자 div, 타임라인 목록을 감싼 div) */
  legacyListWrap: `:is(${LEGACY_MAIN} ${LEGACY_COLUMN} > div, ${LEGACY_MAIN} ${LEGACY_COLUMN} > div > div, ${LEGACY_MAIN} ${LEGACY_COLUMN} div:has(> section > div > div > [data-testid="cellInnerDiv"]))`,
  aside: `:is([data-app-frame] aside, ${LEGACY_SIDEBAR})`,
  /** 사이드바 블록(화면마다 순서·유무가 다르다). 검색창: form[role=search]을 감싼 div 묶음. 구버전은 바로 뒤의 빈 자리 칸도 함께 */
  asideSearch: `:is([data-app-frame] aside div:has(> div > form[role="search"]), ${LEGACY_SEARCH_BLOCK}, ${LEGACY_SEARCH_BLOCK} + div:not(:has(a, button, section, aside, nav, h1, h2)))`,
  /** Premium 구독 카드 */
  asidePremium: `:is([data-app-frame] aside section:has(a${hrefIs(X_PATH.premium)}), ${LEGACY_BLOCK}:has(aside a${hrefIs(X_PATH.premium)}))`,
  /** 트렌드: 새 UI는 바깥 section의 직계 자식 '더 보기' 링크로 고른다(안쪽 section[aria-labelledby]와 구분) */
  asideTrends: `:is([data-app-frame] aside section:has(> a${hrefIs(X_PATH.explore)}), ${LEGACY_BLOCK}:has(section a${hrefIs(X_PATH.explore)}))`,
  /** 팔로우 추천 / 나를 위한 추천 */
  asideWhoToFollow: `:is([data-app-frame] aside section:has([data-who-to-follow]), ${LEGACY_BLOCK}:has(aside a${hrefIs(X_PATH.connect)}))`,
  /**
   * 연관된 사람(트윗 상세): 새 UI는 사용자 카드가 section > div 바로 아래에 있다. 트렌드·팔로우 추천은 카드가 더 깊어 걸리지 않는다.
   * 구버전은 '더 보기'(connect_people) 링크가 없는 UserCell aside
   */
  asideRelated: `:is([data-app-frame] aside section:has(> div > [role="link"][data-href]), ${LEGACY_BLOCK}:has(aside [data-testid="UserCell"]):not(:has(a${hrefIs(X_PATH.connect)})))`,
  /** 왼쪽 메뉴 영역. 항목은 aria-label이 언어마다 달라 href로 고른다 */
  navLink: (href: string) => `:is([data-app-frame-nav] nav a${hrefIs(href)}, header[role="banner"] nav a${hrefIs(href)})`,
  /**
   * 게시물 액션 바 항목. action: reply / retweet / like / share(북마크는 actionBookmark).
   * data-engagement-action="media"(본문 이미지 링크)는 [role="group"] 밖이라 걸리지 않는다. 구버전은 버튼을 감싼 칸
   */
  actionItem: (action: string) => {
    const modern = `article [role="group"] [data-engagement-action="${action}"]`;
    const legacy = LEGACY_ACTIONS[action];
    return legacy ? `:is(${modern}, ${LEGACY_ACTION_CELL}:has(${legacy}))` : modern;
  },
  /** 북마크: 새 UI 타임라인에서는 display:contents인 span이라 크기가 없어, 바로 감싼 div를 고른다(상세 화면의 div도 같은 식으로 걸린다) */
  actionBookmark: `:is(article [role="group"] div:has(> [data-engagement-action="bookmark"]), ${LEGACY_ACTION_CELL}:has([data-testid="bookmark"], [data-testid="removeBookmark"]))`,
  /**
   * 액션 바의 Grok 설명 버튼(없는 게시물도 있다). 새 UI는 Grok 아이콘 svg의 data-icon 표식,
   * 구버전은 표식이 없어 아이콘 path의 시작 값으로 고른다
   */
  actionGrok: `:is(article [role="group"] button:has(svg[data-icon="icon-logo-grok"]), ${LEGACY_ACTION_CELL}:has(path[d^="M12.745 20.54"]))`,
} as const;

const LEGACY_CELL = '[data-testid="cellInnerDiv"]';
/** 구버전 팔로우 추천 끝의 '더 보기' 링크. 추천 묶음을 알아보는 기준 */
const LEGACY_WTF_MORE = `a${hrefIs(X_PATH.connect)}`;

/**
 * feed-filter 기능이 쓰는 타임라인 셀렉터.
 * CSS에서 앞에 html[속성], 뒤에 :has(…)를 붙여 쓰므로 두 UI를 합칠 때 콤마 목록이 아니라 :is(…)로 묶는다.
 */
export const SEL_FEED = {
  /** 가상 스크롤 타임라인 셀(position:absolute + translateY). 구버전은 cellInnerDiv */
  cell: ':is(main ul > li[data-index], [data-testid="cellInnerDiv"])',
  /**
   * 광고 셀: article이 있고, promoted 표시가 있거나 작성 시각 링크가 없다.
   * 구버전은 게시물을 placementTracking이 바로 감싼다(게시물 안쪽의 placementTracking은 광고 표식으로 보지 않는다)
   */
  adCell: `:is(main ul > li[data-index]:has([role="article"]):is(:has([id$="-promoted"]), :not(:has(a[id$="-time"]))), [data-testid="cellInnerDiv"]:has([data-testid="placementTracking"] > ${LEGACY_TWEET}))`,
  /**
   * 팔로우 추천 셀: h2가 있고 article이 없다.
   * 구버전은 제목·계정·'더 보기'가 각각 다른 셀이라 셋을 모두 고른다. UserCell·h2는 팔로워 목록 등에도 쓰이므로 뒤에 '더 보기' 셀이 있을 때만 본다
   */
  whoToFollowCell: `:is(${[
    'main ul > li[data-index]:has(h2):not(:has([role="article"]))',
    `${LEGACY_CELL}:has(${LEGACY_WTF_MORE}):not(:has(article))`,
    `${LEGACY_CELL}:has([data-testid="UserCell"]):has(~ ${LEGACY_CELL} ${LEGACY_WTF_MORE})`,
    `${LEGACY_CELL}:has(h2):has(+ ${LEGACY_CELL} [data-testid="UserCell"]):has(~ ${LEGACY_CELL} ${LEGACY_WTF_MORE})`,
  ].join(', ')})`,
  /** 작성자 영역 안의 파란 인증 아이콘(금색 #icon-verified-business-color, 회색 정부 아이콘은 대상 아님). 구버전은 색을 가리지 않는다(LEGACY_VERIFIED) */
  verifiedBadge: `[id$="-author"] use[href="#icon-verified-premium-color"], ${LEGACY_VERIFIED}`,
} as const;
