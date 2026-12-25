# 아키텍처 및 모듈 계약

x.com 전용 유저스크립트 하나에 여러 기능을 토글로 담는다. 빌드는 vite-plugin-monkey 단일 진입점(`src/main.ts`).

## 폴더와 의존 방향

```
src/
├─ main.ts            # 부트스트랩
├─ features/          # 기능 단위. 기능 폴더끼리 서로 import 금지
│  ├─ index.ts        # 기능 레지스트리 배열
│  ├─ downloader/
│  ├─ layout/         # 화면 폭·메뉴·사이드바·액션 바 숨김(css.ts, options.ts, edit-mode.ts)
│  ├─ feed-filter/    # 광고·팔로우 추천·인증 계정·키워드 게시물 거르기(css.ts, users.ts, verified.ts, keywords.ts, tweets.ts)
│  ├─ emoji-glyph/    # 이모지를 Twemoji 이미지(jsDelivr SVG를 GM_xmlhttpRequest로 받아 data URL)로 바꾸고, 두부로 나오는 특수 문자(사마리아 등)를 local() 폰트 span으로 감싸 표시(ranges.ts, css.ts, wrap.ts, twemoji.ts; fonts/는 설치 안 된 사용자용 내장 폰트 서브셋·OFL·출처 README)
│  └─ convenience/    # 편의 기능: 공유 버튼 우클릭 링크 복사, 프로필 미디어 탭 사진 먼저 보기, 미디어 마우스 끌어 넘기기(share-copy.ts, media-photo.ts, media-route.ts, media-drag.ts, feed-drag.ts, drag-common.ts, media-drag-math.ts; 테스트는 tests/media-drag-math.test.ts)
├─ core/              # 기능 시스템: feature, registry, events, settings
├─ x/                 # X 사이트 지식: 후킹, 옵저버, 라우터, 셀렉터, 트윗 DOM, 제보용 진단(diagnostics)
├─ lib/               # 사이트 무관 유틸: storage, menu, style, toast, log, script-info, selector-path
└─ ui/                # 공용 UI: action-bar-slot, launcher, settings-panel, report-mode
```

허용 방향: `features → x, ui, lib, core` / `ui → x, lib, core` / `x → lib, core` / `core → lib` / `lib → (없음)`.

GM API는 항상 `import { GM_xxx, unsafeWindow } from '$'`로 가져온다(`@grant` 자동 생성).

src 내부 모듈은 다른 폴더를 가리킬 때 `@/` 별칭으로 import한다(`@` = `src/`). 같은 폴더 안(`./`)은 상대경로를 쓴다.

## 공용 계약 (시그니처 고정 — 바꾸지 말 것)

### `src/core/events.ts`
```ts
export interface AppEvents {
  'x:graphql': { url: string; operation: string; json: unknown };
  'x:tweet': { article: HTMLElement; tweetId: string };
  'x:route': { url: URL; prev: URL | null };
  'ui:open-settings': { featureId?: string };  // 설정 패널 열기 요청. main.ts가 openSettingsPanel(features, featureId)로 처리
}
export class EventBus<E> {
  on<K extends keyof E>(type: K, fn: (payload: E[K]) => void): () => void; // 해제 함수 반환
  emit<K extends keyof E>(type: K, payload: E[K]): void;                     // 리스너 예외는 잡아서 console.error
}
export const bus: EventBus<AppEvents>;
```
- `operation`: graphql URL `…/graphql/<queryId>/<Operation>`의 `<Operation>` 부분. 서버 렌더링(SSR) 데이터에서 온 경우 `'ssr'`(이때 `url`은 페이지 주소).

### `src/core/feature.ts`
```ts
import type { ScopedStorage } from '@/lib/storage';
import type { Logger } from '@/lib/log';
import type { SettingsApi } from './settings';
import type { EventBus, AppEvents } from './events';

export interface FeatureContext {
  id: string;
  storage: ScopedStorage;          // createStorage(id)
  log: Logger;                     // createLogger(id)
  events: EventBus<AppEvents>;     // bus
  settings: SettingsApi;           // 설정 패널에 항목 등록 (createSettings)
}
export interface Feature {
  id: string;
  name: string;
  description?: string;                                // 설정 패널 탭 머리의 한 줄 설명
  defaultEnabled: boolean;
  match?: (url: URL) => boolean;                       // 없으면 모든 경로
  setup(ctx: FeatureContext): void | (() => void);     // 정리 함수 반환 가능
}
export function defineFeature(feature: Feature): Feature;
```

### `src/core/settings.ts`
```ts
// 기능별 설정 섹션 레지스트리. 기능은 setup에서 ctx.settings로 항목을 등록하고, 설정 패널이 읽어 그린다. 기능이 정리되면 섹션도 사라진다.
export interface TextSettingOptions { key: string; label: string; default: string; hint?: string; multiline?: boolean; preview?: (value: string) => string; onChange?: (value: string) => void; }
export interface ActionSettingOptions { label: string; confirm?: string; description?: string; prominent?: boolean; closePanel?: boolean; group?: string; badge?: () => string; tone?: 'default' | 'danger'; run: () => void | Promise<void>; }
export interface ToggleSettingOptions { key: string; label: string; default: boolean; hint?: string; group?: string; layout?: 'grid'; collapsesGroup?: boolean; onChange?: (value: boolean) => void; }
export interface SelectSettingOptions { key: string; label: string; default: string; options: { value: string; label: string }[]; hint?: string; group?: string; display?: 'list' | 'segmented'; onChange?: (value: string) => void; }
export interface RangeSettingOptions { key: string; label: string; default: number; values: number[]; format?: (value: number) => string; hint?: string; group?: string; onChange?: (value: number) => void; }
export interface SettingsApi { text(opts: TextSettingOptions): void; action(opts: ActionSettingOptions): void; toggle(opts: ToggleSettingOptions): void; select(opts: SelectSettingOptions): void; range(opts: RangeSettingOptions): void; }
// group: 같은 섹션 안에서 항목을 묶는 소제목. 패널은 직전 항목과 group이 다르고 group이 있으면 그 앞에 소제목을 그린다.
// toggle layout:'grid' — 같은 group 안에서 이어진 grid 토글끼리 2열로 배치(짧은 라벨용). select display:'segmented' — 이어 붙인 버튼 막대.
// toggle collapsesGroup — 켜져 있는 동안 같은 group에서 뒤따르는 항목(grid 포함)을 접는다(`div.y-fold.y-folded` + `inert`, 저장값은 그대로). 토글을 누르면 즉시 접고 펼친다. group이 바뀌거나 prominent action이 나오면 접기 범위도 끝난다.
// action prominent — 강조 카드(설명 + 버튼), closePanel — run 전에 패널을 닫음.
// range — values 목록(슬라이더 눈금 순서)에서 값 하나를 고르는 슬라이더. 저장은 값 자체(숫자). format이 없으면 String(value)로 표시.
// toggle/select/range는 바꾸는 즉시 저장하고 onChange를 부른다(저장 버튼 없음, 기능 켜기/끄기와 달리 새로고침 불필요).

export function createSettings(featureId: string, featureName: string, storage: ScopedStorage): { api: SettingsApi; dispose(): void }; // registry 전용
export function getSettingsSections(): SettingsSection[];            // 항목이 있는 섹션만, 등록 순서
export function onSettingsChange(fn: () => void): () => void;        // 구독, 해제 함수 반환
export function readText(item): string;                              // 현재 값(공백이면 default)
export function writeText(item, value: string): string;             // 저장(공백이면 default) 후 onChange
export function readToggle(item): boolean;                           // 저장값이 boolean이 아니면 default
export function writeToggle(item, value: boolean): boolean;          // 저장 후 onChange
export function readSelect(item): string;                            // 저장값이 options의 value가 아니면 default
export function writeSelect(item, value: string): string;           // options에 없으면 default로 저장, 저장 후 onChange
export function readRange(item): number;                            // 저장값이 number이고 values에 있으면 그 값, 아니면 default
export function writeRange(item, value: number): number;           // values에 없으면 default로 저장, 저장 후 onChange, 저장한 값 반환
```

### `src/core/registry.ts`
```ts
export function isFeatureEnabled(feature: Feature): boolean;           // features.<id>.enabled, 기본 defaultEnabled
export function setFeatureEnabled(id: string, enabled: boolean): void; // 저장만. 반영은 새로고침
export function startFeatures(features: Feature[]): void;
export function replaceFeatures(next: Feature[]): void; // HMR용: 실행 중인 기능 전부 정리(정리 함수·설정 섹션·x:route 구독) 후 next로 재시작
```
- 활성 기능만 대상. `match`가 있으면 `x:route`마다 판정해 setup / 정리 함수 호출을 전환.
- setup·정리는 try/catch로 격리(한 기능 실패가 다른 기능에 영향 없음).

### `src/lib/*`
```ts
// storage.ts — GM_getValue/GM_setValue, 키는 `${namespace}.${key}`
export interface ScopedStorage { get<T>(key: string, fallback: T): T; set<T>(key: string, value: T): void; }
export function createStorage(namespace: string): ScopedStorage;

// log.ts — 접두 `[Y:<scope>]`
export interface Logger { debug(...a: unknown[]): void; info(...a: unknown[]): void; warn(...a: unknown[]): void; error(...a: unknown[]): void; }
export function createLogger(scope: string): Logger;

// menu.ts — GM_registerMenuCommand, 라벨 앞에 `[<scope>] `. main에서 `[Y] 설정 열기`(런처가 보이지 않을 때의 비상 진입로)와 `[Y] 선택자 복사(리포트 모드)` 두 개를 등록
export interface MenuApi { register(label: string, fn: () => void): void; }
export function createMenu(scope: string): MenuApi;

// style.ts
export function addStyle(css: string): HTMLStyleElement;   // GM_addStyle, 만든 <style>을 돌려줌(핫 교체 시 제거용)

// script-info.ts — GM_info를 감싼다. 없거나 읽지 못한 값은 undefined(설정 패널 '스크립트 정보' 탭이 사용)
export interface ScriptInfo { name?: string; version?: string; handler?: string; handlerVersion?: string; }
export function getScriptInfo(): ScriptInfo;

// toast.ts — 화면 하단 토스트, 자체 스타일 포함
export function toast(message: string, opts?: { type?: 'info' | 'success' | 'error'; duration?: number }): void;

// selector-path.ts — 요소를 선택자 모양 문자열로 설명(사이트 무관, 텍스트 내용은 절대 넣지 않음)
export interface DescribeOptions { maskValue?: (attr: string, value: string) => string | null; maxClasses?: number /* 기본 4 */; }
export function describeElement(el: Element, opts?: DescribeOptions): string;   // tag#id.cls[role][data-testid][data-slot][aria-modal][type]… 그 밖의 data-*·aria-*는 이름만, id·값 속성도 maskValue를 거침(바뀐 id는 [id="…"] 형태), href·data-href·src는 maskValue를 거쳐(없으면 이름만), 같은 태그 형제가 2개 이상이면 :nth-of-type
export function ancestorPath(el: Element, opts?: DescribeOptions): string[];     // html부터 el까지의 마디. shadow 경계는 host로 건너가고 shadow 안쪽 첫 마디 앞에 '::shadow '
export function childSummary(el: Element, opts?: DescribeOptions & { depth?: number; maxPerLevel?: number }): string[]; // 단계마다 형제 최대 maxPerLevel(기본 8, 넘으면 '… +N'), 2칸 들여쓰기, 숨은 요소는 ' (hidden)'
export function layerStack(x: number, y: number, opts?: DescribeOptions & { skip?: (el: Element) => boolean; limit?: number }): string[]; // elementsFromPoint 위→아래, 없으면 빈 배열
```

### `src/x/*`
```ts
// interceptor.ts — unsafeWindow의 XMLHttpRequest·fetch를 감싸 GraphQL 응답 JSON을 bus.emit('x:graphql')
//   2026-12 현재 경로: https://api.x.com/graphql/<queryId>/<Operation> (구 경로 x.com/i/api/graphql/ 도 계속 허용)
export function installInterceptor(): void;    // document-start에 즉시 호출, 중복 설치 방지

// ssr.ts — 상세 화면·검색 등 직접 진입한 SSR 페이지는 API 요청 없이 데이터가 HTML의 src 없는 인라인 <script>(data-tsr-stream-part 속성이
//   없는 것도 있다)에 JSON 문자열로 들어 있다. 이 script는 실행 직후 스스로 삭제되고, 추가 시점엔 텍스트가 일부만 있으며 삭제 시점에 완전하다.
//   그래서 document-start에 MutationObserver로 removedNodes의 script를 읽어, hasSsrData(미디어 키 `media_entities2`·`extended_entities` 또는 사용자 키 `is_blue_verified` 포함)일 때만 JSON을 꺼내
//   bus.emit('x:graphql', { operation: 'ssr', ... }). 설치 시 이미 문서에 있는 script도 한 번 훑는다. (관찰 로직은 ssr-observe.ts의 observeSsrScripts, 순수 함수는 ssr-extract.ts의 extractSsrJson·hasSsrData)
export function installSsrCollector(): void;   // document-start에 즉시 호출, 중복 설치 방지

// observer.ts — MutationObserver 하나로 article[data-testid="tweet"] 감지, 기사당 1회 bus.emit('x:tweet')
export function startTweetObserver(): void;
export function replayTweets(): void;         // HMR용: 이미 발행했고 문서에 붙어 있는 article에 x:tweet 재발행

// router.ts — history.pushState/replaceState/popstate 감지, 변경 시 bus.emit('x:route'), 시작 시 1회 발행
export function startRouter(): void;

// early.ts — dev(HMR) 전용. 하네스 선행 스크립트가 window.__yEarly(EarlyBuffer)에 모은 GraphQL 응답·SSR 데이터 script 텍스트(삭제 시점에 수집)를 재생
//   drainEarlyBuffer(): claimed=true로 넘겨받고 bus.emit('x:graphql')로 재생 후 배열을 비운다. 버퍼가 없으면(운영) 즉시 반환
//   넘겨받을 때 buf.late(url, body)를 등록한다. 넘겨받기 전에 시작돼 넘겨받은 뒤 도착한 응답(본체 가로채기가 못 본 요청, 예: 첫 홈 타임라인)을
//   선행 스크립트가 버리지 않고 late로 넘기면 같은 방식으로 x:graphql을 발행한다. 넘겨받은 뒤 새로 시작한 요청은 본체 가로채기만 맡아 중복되지 않는다
export function drainEarlyBuffer(): void;

// selectors.ts — 모든 DOM 셀렉터 상수. SEL_LAYOUT은 layout 기능용(두 UI. 앱 프레임·가운데 열·aside·사이드바 블록(검색창·Premium·트렌드·팔로우 추천·연관된 사람)·왼쪽 메뉴 링크(href 기준)·게시물 액션 바 버튼(actionItem(action)·actionBookmark(display:contents span을 감싼 div)·actionGrok(Grok 아이콘 svg의 `data-icon="icon-logo-grok"`을 가진 버튼))). `hrefIs(path)`: href가 path와 같거나 뒤에 `?`·`/`가 이어지는 링크 조건(`a` 바로 뒤에 붙여 씀, 스타일시트·`closest`·`querySelectorAll` 공용). `X_PATH`: 왼쪽 메뉴 등 X 자체 경로 상수(X가 경로를 바꾸면 UI 변경 시 여기서 재확인). navLink·asidePremium·asideTrends·asideWhoToFollow·asideRelated가 hrefIs를 쓴다. 두 UI를 합친 항목(aside·aside*·navLink·actionItem·actionBookmark·actionGrok)은 앞에 `html[속성]`을 붙이고 `closest`로도 쓰므로 `:is(…)`로 묶는다. 구버전은 사이드바 블록 목록의 직계 칸(검색은 뒤의 빈 자리 칸 포함)과 액션 바의 직계 칸을 고른다. 폭 규칙용 appFrame·main·columns는 새 UI 전용이고, 구버전은 legacyColumn(가운데 열), legacyHeader·legacyMain·legacyFrame·legacyPrimary·legacyListWrap(main에 `sidebarColumn`이 있는 화면만)을 따로 둔다.
//   SEL_FEED는 feed-filter용: cell(타임라인 셀, 구버전 `cellInnerDiv`)·adCell(구버전은 `placementTracking`이 게시물을 바로 감싼 셀)·whoToFollowCell(구버전은 제목·`UserCell`·'더 보기'가 각각 다른 셀이라, `/i/connect_people` 링크 셀과 그 앞의 계정·제목 셀을 함께 고른다)·verifiedBadge(작성자 영역 `[id$="-author"]` 안의 파란 인증 아이콘 `use[href="#icon-verified-premium-color"]`; 금색 business·회색 정부 아이콘은 대상 아님. 구버전은 `LEGACY_VERIFIED`(`User-Name` 안의 `icon-verified`)로, 파란색과 회색 표식이 같아 색을 가리지 않는다)
//   SEL은 새 UI와 구버전 UI(data-testid 기반) 선택자를 콤마 목록으로 함께 둔다(SEL_FEED의 cell·adCell·whoToFollowCell은 CSS에서 앞뒤로 이어 쓰므로 `:is(…)`로 묶는다. SEL_MEDIA_VIEWER도 두 UI를 지원하며 carousel은 `:is(…)`, 나머지는 콤마 목록. SEL_LAYOUT은 위 설명 참고). LEGACY_TWEET: 구버전 게시물 article(diagnostics 점검 대상 아님)
//     구버전: quoteFrame = 게시물 안에서 User-Name을 가진 `div[role="link"]`, timeLink·author = `[data-testid="User-Name"]` 기준, engagement = 하트(like/unlike; unlike는 미확인)
//   SEL.shareButton — 액션 바 공유 버튼(왼쪽 클릭은 X 공유 메뉴). 새 UI `button[data-engagement-action="share"]`, 구버전은 하트가 있는 액션 바의 `button[aria-haspopup]:not([data-testid])`
//   (SSR script는 셀렉터가 아니라 src 없는 script 전체를 보고 hasSsrData로 거른다)
//   SEL_MEDIA_VIEWER — 미디어 보기 모달: surface(모달 표면. 구버전은 `LEGACY_VIEWER`: `#layers`의 `aria-modal` 대화상자 중 `swipe-to-dismiss`를 품은 것), toolbar(오른쪽 위 » 버튼을 감싼 div. 새 UI는 클래스 기반, 구버전은 사진을 품은 div 뒤의 'button을 직계로 가진 div' 형제 중 두 번째이며 캐러셀 안 화살표는 제외. 접기 버튼이 없으면 고르지 않음), carousel(슬라이드 캐러셀 `[role="group"][aria-roledescription]`, 값은 언어별이라 보지 않음. 새 UI는 모달 표면 안, 구버전은 `#layers [role="dialog"][aria-modal="true"]` 안), carouselList(캐러셀 바로 아래 `[role="list"]`, 구버전은 div 하나를 사이에 둠. X가 transform으로 이동시키며 자식은 role=listitem)
// tweet.ts
export function getTweetId(article: HTMLElement): string | null;      // time을 감싼 a[href*="/status/"]
export function getTweetAuthor(article: HTMLElement): string | null;  // screen_name (@ 없이)
export function getQuotedTweet(article: HTMLElement): { id: string; screenName: string } | null; // 첫 인용 프레임(data-href, 없으면 프레임 안 status 링크). 없으면 null
export function getActionBar(article: HTMLElement): HTMLElement | null; // [role="group"]
export function getMediaViewerTweet(pathname?: string): { id: string; screenName: string; index: number } | null; // /<user>/status/<id>/(photo|video)/<n> 이면 id·screen_name·index(=n, 1부터)(기본 location.pathname)
export function getMediaViewerTweetId(): string | null; // 현재 URL 기준 getMediaViewerTweet(...).id
export function isInMediaViewer(el: Element): boolean; // 미디어 보기 모달 안인지

// diagnostics.ts — 제보용 진단(X 사이트 지식)
export interface SelectorCheck { group: string; name: string; selector: string; count: number; error?: string }
export function checkSelectors(root?: ParentNode): SelectorCheck[]; // SEL·SEL_MEDIA_VIEWER·SEL_LAYOUT·SEL_FEED의 문자열 선택자를 센다. 함수형은 navLink(<X_PATH 키>)·actionItem(reply|retweet|like|share)로 펼침. 잘못된 선택자는 count 0 + error
export type Frontend = 'new' | 'legacy' | 'mixed' | 'unknown';
export function detectFrontend(root?: ParentNode): { kind: Frontend; signals: string[] }; // new 신호 [data-app-frame]·[data-slot], legacy 신호 #react-root primaryColumn·#layers·swipe-to-dismiss·article[data-testid="tweet"]. 둘 다면 mixed
export function maskXPath(pathname: string): string;               // /<user>/status/<id>/photo/1 → /{user}/status/{id}/photo/1. X 고정 경로는 그대로, 쿼리·해시 버림
export function maskXValue(attr: string, value: string): string | null; // describeElement용: href·data-href·src는 경로만 마스킹(외부 도메인은 origin만), 그 외(id·data-testid 등)는 6자리 이상 숫자를 {id}로, data-testid의 UserAvatar-Container-<이름>은 {user}로
```

### `src/ui/*`
```ts
// action-bar-slot.ts — 같은 article에 같은 id 버튼은 한 번만. order 오름차순으로 액션 바 끝쪽에 배치. 첫 슬롯 앞에 세로 구분선(CSS ::before)으로 X 기본 액션과 나눔
export function addActionButton(article: HTMLElement, opts: { id: string; order: number; render: () => HTMLElement }): HTMLElement | null;
export function removeActionButtons(id: string): void; // 해당 id 버튼을 모든 article에서 제거(기능 정리 시 호출. 핫 교체 후 중복 방지)

// launcher.ts — 왼쪽 아래 고정 버튼, Shadow DOM, X 테마 추종, 항상 표시. 누르면 openSettingsPanel
export function mountLauncher(features: Feature[], onOpen: (features: Feature[]) => void): void; // 버튼이 settings-panel을 직접 import하지 않는다(HMR 경계 분리)
export function unmountLauncher(): void;     // 버튼 제거, 재마운트 가능 상태로

// settings-panel.ts — 탭형 대화상자: 왼쪽 탭(위 레이아웃 고정 · 가운데 `.y-tabscroll`만 스크롤하는 나머지 기능 탭(켜짐 표시) · 아래 '스크립트 정보' 탭 고정; 좁은 화면(≤499px)은 nav가 왼쪽 서랍이 되어 머리의 메뉴 버튼으로 열고 탭 선택·막 클릭·Esc로 닫음(서랍이 열려 있으면 Esc는 서랍만 닫음), 방향키 순서는 레이아웃→기능→정보). '스크립트 정보'는 Feature가 아닌 패널 자체 탭(켜짐 점·켜기 스위치 없음, 이름·버전·스크립트 관리자·기능 켜짐 수를 getScriptInfo/isFeatureEnabled로 표시, 모르는 값은 '알 수 없음'). 기능 탭의 오른쪽 머리에 이름·description·기능 켜기 스위치(setFeatureEnabled),
//   본문에 그 기능의 섹션(getSettingsSections). range 항목은 블록 배치(윗줄 라벨 + 오른쪽 현재 값, 아래 `<input type=range>`가 values 인덱스를 오감, aria-valuetext=표시 문자열; `input`은 표시만, `change`에서 writeRange 저장). text 항목은 기본이 한 줄 `<input>`(Enter로 저장)이고 `multiline: true`면 `<textarea rows=5>`(Enter는 줄바꿈, Ctrl/Meta+Enter·change·blur로 저장, '저장됨'·'기본값'은 입력란 아래 줄). 아래 막대에 "새로고침 후 반영" 안내 + 새로고침 버튼. 꺼진 기능 탭은 빈 상태 안내
export function openSettingsPanel(features: Feature[], featureId?: string): void; // featureId: 처음 열 탭(없으면 첫 기능, 'about'이면 스크립트 정보)
export function closeSettingsPanel(): void;  // 열린 패널 닫기
//   '스크립트 정보' 탭 아래에 '리포트 모드' 그룹(토글, setReportMode 호출 후 renderBody(true)). 켜져 있으면 프론트엔드(detectFrontend)·선택자 점검(0개 일치 수와 이름, '점검 결과 복사' = buildReport() 복사)·'선택자 복사 시작'(패널을 닫고 startPicker)을 추가로 보여 준다

// report-mode.ts — 제보용 선택자 복사. 전역 저장소 createStorage('app')의 'reportMode'(기본 false). 켜면 getRoot() 안 런처 위에 `.y-report-btn`이 뜬다
export function isReportMode(): boolean;
export function setReportMode(on: boolean): void;                  // 저장 + 버튼 붙이기/떼기 즉시 반영(끄면 고르기도 종료)
export function mountReportMode(getFeatures: () => Feature[]): void; // main이 DOM 준비 후 1회 호출
export function startPicker(): void;                               // 고르기 모드. 이미 고르는 중이면 취소
export function buildReport(picked?: { el: Element; x: number; y: number }): string; // 환경·프론트엔드·경로·기능·바꾼 설정·선택자 점검 머리 + (picked가 있으면) 조상 경로·겹친 레이어·자식 요약
//   고르기: 문서 캡처 단계에서 click·pointerdown·pointerup·mousedown·mouseup·auxclick·contextmenu를 막고(#y-root 안 이벤트는 통과), pointermove·scroll로 `.y-pick-box` 테두리·`.y-pick-tip`을 rAF로 갱신. 클릭하면 navigator.clipboard.writeText 후 종료, Esc 취소.
//   본문 텍스트·aria-label 값·사용자 이름·트윗 id는 싣지 않는다(text 설정은 `(변경됨, N자)`). report-mode는 HMR 경계가 아니라 바뀌면 전체 새로고침

// root.ts — Shadow DOM 호스트. unmountRoot()로 호스트·테마 감시 제거
// launcher/settings-panel/root는 import.meta.hot.dispose에서 스스로 정리한다
```

### `src/main.ts` 순서
1. document-start에 즉시: `installInterceptor()` → `installSsrCollector()` → `startRouter()` → `startFeatures(features)`
   (첫 GraphQL 응답이 DOM 준비 전에 올 수 있으므로 기능의 이벤트 구독을 먼저 걸어 둔다. 따라서 기능 `setup`은 DOM에 바로 접근하지 말고 이벤트 안에서 접근할 것)
2. DOM 준비 후 `startTweetObserver()`
3. DOM 준비 후 `mountLauncher(features, open)`, `mountReportMode(() => currentFeatures)`. 메뉴 `[Y] 설정 열기` → `openSettingsPanel(features)`, `[Y] 선택자 복사(리포트 모드)` → 리포트 모드가 켜져 있으면 `startPicker()`, 아니면 안내 토스트. `ui:open-settings` 이벤트 → `openSettingsPanel(features, featureId)`

`startFeatures` 직후 `drainEarlyBuffer()`(dev 전용 버퍼 재생)가 호출된다.

### HMR(dev 전용, `import.meta.hot`은 main.ts와 각 ui 모듈의 dispose에만 있고 운영 빌드에서 제거)
- accept 경계: `./features`, `./ui/launcher`, `./ui/settings-panel` (main.ts). 기능 변경 → `replaceFeatures` → `replayTweets` → 런처 재마운트. UI 모듈은 `hot.dispose`에서 스스로 정리(root 호스트 제거, 런처 버튼 제거, 패널 닫기).
- core/x/lib 변경은 accept하지 않아 전체 새로고침. 경계 모듈이 import하는 공유 모듈(core/registry, core/settings 등)을 바꾸면 main.ts(비수용 importer)까지 전파돼 역시 전체 새로고침.
- `features/downloader/store.ts`의 캐시는 `hot.data`로 보존한다.

## downloader 기능 내부 계약 (`src/features/downloader/`)

```ts
// types.ts
export interface MediaItem { type: 'photo' | 'video' | 'gif'; url: string; ext: string; width?: number; height?: number; }
export interface TweetMedia { tweetId: string; screenName: string; createdAt: string /* ISO */; media: MediaItem[]; }

// parser.ts — GraphQL JSON 어디서든 트윗 노드의 미디어를 재귀 탐색. 인용·리트윗 포함.
//   2026-12 현재: 트윗 노드의 media_entities2 배열(구 구조 legacy.extended_entities.media 도 계속 허용)
//   photo: `${media_url_https}?format=<ext>&name=orig`, video/gif: mp4 variants 중 최고 bitrate
export function parseGraphQL(json: unknown): TweetMedia[];

// store.ts — 최대 5000개, 오래된 것부터 제거
export const mediaStore: { put(t: TweetMedia): void; get(tweetId: string): TweetMedia | undefined };

// filename.ts — 토큰 {user} {id} {index}(1부터) {date}(YYYYMMDD) {ext}, 파일명 금지 문자 치환
export const DEFAULT_TEMPLATE = '{user}_{id}_{index}.{ext}';
export function formatFilename(template: string, t: TweetMedia, item: MediaItem, index: number): string;

// filename.ts — formatZipName(t): `{user}_{id}.zip`(FORBIDDEN 치환)
export function formatZipName(t: TweetMedia): string;

// downloader.ts — GM_xmlhttpRequest(blob) + <a download>. GM_download은 브라우저 다운로드 API 권한을 요구하므로 쓰지 않는다.
export function fetchBlob(url: string): Promise<Blob>;            // 2xx 아니면 reject
export function saveBlob(blob: Blob, filename: string): void;     // objectURL은 10초 뒤 해제
export function downloadFile(url: string, filename: string): Promise<void>; // fetchBlob + saveBlob

// mp4.ts — 의존성 없는 최소 mp4 디먹서. demuxMp4(buf): Mp4Track { codec('avc1.PPCCLL'), description(avcC 내용), width, height, timescale, samples[{ data, timestamp(µs, ctts 반영), duration(µs), key }] }
//   첫 video 트랙(hdlr 'vide')의 stsd(avc1/avc3)·stts·stsz·stsc·stco|co64·stss·ctts를 해석. stss 없으면 모두 key. avc1/avc3 아님·fragmented(moof/mvex)·video 트랙 없음은 Error throw. 편집 목록(elst)은 무시
// gif.ts — canConvertGif(): VideoDecoder·EncodedVideoChunk 존재 여부. mp4ToGif(blob): Promise<Blob>(image/gif) — demuxMp4 → VideoDecoder → canvas RGBA → gifenc(quantize 256, 프레임별 팔레트, repeat 0).
//   디코더 출력(표시 순서)을 한 프레임씩 늦춰 쓰며 다음 프레임 timestamp로 지연을 구한다(10ms 단위 반올림, 최소 20ms). 해상도 원본 유지, VideoFrame은 항상 close, 몇 샘플마다 setTimeout 0으로 양보. 실패 시 throw
// queue.ts — 동시 3개
//   opts.zip && 미디어 2개 이상 → fetchBlob만 동시 3개로 받고(진행률=받은 개수) client-zip downloadZip으로 묶어 saveBlob(formatZipName).
//     zip 안 이름은 formatFilename 결과('/'는 폴더), 겹치면 확장자 앞에 ` (2)`, ` (3)`. 엔트리는 원래 미디어 순서.
//     zipPartial 'abort'(기본): 하나라도 실패하면 저장 없이 throw. 'partial': 성공분만 저장, 전부 실패면 throw.
//   그 외 → 파일마다 fetchBlob 후 끝나는 대로 saveBlob. 실패가 있으면 throw `${failed}/${total}개 다운로드 실패`.
//   opts.gifConvert && item.type==='gif' && canConvertGif() → 받은 mp4를 mp4ToGif로 변환하고 이름은 formatFilename({...item, ext:'gif'}). 변환 실패 시 mp4 Blob·mp4 이름으로 저장하고 gifFallback++ (단일·zip 공통)
export interface DownloadOptions { zip?: boolean; zipPartial?: 'abort' | 'partial'; gifConvert?: boolean; onProgress?: (done: number, total: number) => void; }
export function downloadTweet(t: TweetMedia, template: string, opts?: DownloadOptions): Promise<{ saved: number; failed: number; gifFallback: number }>;

// settings.ts — ctx.storage 사용. 키 'template'(공백이면 DEFAULT_TEMPLATE), 'zip'(boolean, 기본 true), 'zipPartial'('abort'|'partial', 기본 'abort'; 잘못된 값이면 기본값), 'gifConvert'(boolean, 기본 true). getZipOptions(storage): { zip, zipPartial }, getGifConvert(storage): boolean. 다운로드 기록은 저장하지 않는다
//   previewFilename(template): 고정 예시 트윗(XDevelopers, 사진 jpg)으로 formatFilename 결과를 돌려준다(패널 미리보기용)
// dom-fallback.ts — 범위 scope: 'own'(인용 프레임 밖) | 'quote'(첫 인용 프레임 안)
//   collectFromDom(article, scope, tweetId, screenName): TweetMedia | null  — 사진·GIF만 수집(캐시에 없을 때의 마지막 수단)
//   hasUnsupportedVideo(article, scope): boolean — GIF 아닌 video 또는 ext_tw_video_thumb/amplify_video_thumb 썸네일이 있으면 true
//   hasMediaInDom(article, scope): boolean — media·tweet_video_thumb·동영상 썸네일 img 또는 video가 있으면 true(프로필 사진 제외).
//     인용 프레임 안 동영상은 video 없이 썸네일 img만 렌더되므로 썸네일도 미디어로 친다
//   visibleRatio(rect, clips): number — rect가 clips 교집합 안에서 보이는 면적 비율(면적 0이면 0)
//   visiblePhotos(article, scope): VisiblePhoto[] — { index(/photo/N), url(orig), thumb(렌더된 img 주소), ratio }. 범위 안 `a[href*="/photo/"]` 중 media img가 있는 것만.
//     ratio = 링크 rect ∩ (overflow가 visible이 아닌 조상 rect들 ∩ 뷰포트) 면적 / 링크 면적. 0.5 이상만, index 오름차순·중복 제거. 가로 캐러셀에서 지금 보이는 사진을 고르는 용도
// clipboard.ts — copyImageToClipboard(url): Promise<void>. fetchBlob → createImageBitmap → canvas → PNG(Chrome은 image/png만 받음) → navigator.clipboard.write.
//   사용자 동작 활성화 유지를 위해 첫 await 전에 ClipboardItem({'image/png': Promise})로 write를 호출한다(호출자도 그 전에 await 금지)
// menu.ts — 앵커 근처 팝오버(getRoot()의 shadow 안, 자체 <style>). 한 번에 하나, 같은 앵커 재호출은 토글(닫기)
//   openTargetMenu(anchor, items: { label; done?; thumb?; onSelect }[]): void / closeTargetMenu(): void
//   thumb: 왼쪽 48px 정사각(cover) 섬네일. done을 넘긴 메뉴에만 받음 표시 칸(✓)을 둔다
//   바깥 pointerdown·Esc·스크롤·resize로 닫힘, 열릴 때 첫 항목 포커스
// button.ts — 액션 바 버튼 렌더, 상태: idle / loading / done / error / disabled
//   disabled: 흐리게, aria-disabled, 툴팁·aria-label "받을 미디어 없음", 클릭 무시. createDownloadButton({ state, onClick, onContextMenu? })
//   onContextMenu: 우클릭(contextmenu)에서 항상 preventDefault·stopPropagation, loading·disabled면 무시. 툴팁에 "우클릭: 사진 복사" 안내
//   adopt(ref): 액션 바 버튼 클래스·span 구조를 빌림. span이 없는 구버전 게시물이면 폴백 스타일에 y-dl-legacy(평상시 색은 ref 아이콘 색, 위아래 -8px 여백) / adoptPlain(ref): 모달 툴바용, 클래스만 빌리고 아이콘은 버튼에 직접 1em으로. 구버전 확대 창 안의 ref면 y-dl-legacy-viewer(배경·테두리 색은 ref의 계산 값을 인라인으로, 평상시 색은 ref 아이콘 색, 아이콘 20px 가운데)
// media-viewer.ts — startMediaViewer(events, host): () => void. 미디어 보기 URL(x:route + 시작 시 현재 URL)일 때만 body MutationObserver(rAF 묶음)를 켜서
//   모달 오른쪽 위 툴바(SEL_MEDIA_VIEWER.toolbar)의 » 버튼 앞에 다운로드 버튼을 넣는다(툴바는 인라인 flex row+gap 8px, 정리 시 복원). 같은 트윗 안 이동은 버튼 유지,
//   툴바가 교체되면 다시 붙이고 URL을 벗어나면 버튼·감시 제거. host.attach({tweetId, screenName})가 버튼·Entry 등록을 맡는다(index.ts)
// index.ts — defineFeature({ id: 'downloader', name: '미디어 다운로더', defaultEnabled: true, setup })
//   setup에서 ctx.settings.text('template', 미리보기=previewFilename), toggle('gifConvert', GIF는 .gif로 변환해 받기), toggle('zip'), select('zipPartial', 드롭다운)를 등록. 성공 토스트는 zip이면 `zip으로 다운로드 완료 (n개)`, partial 일부 실패면 `n개는 받지 못했어요.`, gifFallback>0이면 `GIF n개는 변환하지 못해 mp4로 저장했어요.` 추가. prompt/confirm 미사용
//   다운로드가 진행 중(downloadTweet 대기 중)이면 beforeunload로 새로고침·탭 닫기·외부 이동을 막는다(x.com 안 SPA 이동은 페이지가 유지되므로 막지 않음). 정리 시 리스너 제거
//   받기 대상은 본 트윗 / 인용 트윗(getQuotedTweet). 각각 "미디어 있음" = mediaStore 캐시 또는 hasMediaInDom.
//   대상 0개 → 버튼 disabled(article을 MutationObserver로 지켜보다 활성화되면 해제), 1개 → 바로 받기,
//   2개 → openTargetMenu로 선택("모두" 항목 없음). 인용 트윗은 자기 TweetMedia(자기 id·작성자)로 받아 파일명도 인용 트윗 기준
//   Entry는 region()(연결 여부·감시 대상)·scope()(미디어 탐색 범위)·ownOnly·screenName·persistent를 가진다. 액션 바 버튼은 article, 모달 버튼은 왼쪽 미디어 칸(툴바의 부모)이 범위이고(오른쪽 칸 본문 article엔 미디어가 없고 모달 전체는 답글 미디어가 섞임)
//   ownOnly라 인용 선택 메뉴 없이 URL의 status 트윗만 받는다. 같은 tweetId의 entries를 공유해 두 버튼의 상태가 일치한다.
//   x:tweet에서 미디어 보기 모달 안 article이 현재 URL의 미디어 보기 id와 같으면 액션 바 버튼을 붙이지 않는다(답글은 그대로)
//   우클릭 = 사진 클립보드 복사(상태·done·inflight 불변). 모달 버튼: 현재 URL의 getMediaViewerTweet().index 사진(캐시 media[index-1]이 photo가 아니면 '사진만 복사할 수 있어요.', 캐시 없으면 visiblePhotos의 같은 index→첫 번째).
//     액션 바 버튼: visiblePhotos(own + 인용) 후보 — 0개 안내 토스트, 1개 바로 복사, 2개 이상은 openTargetMenu('사진 N'/'인용 사진 N', 섬네일 포함). 성공/실패는 토스트
//   done Set은 "실제로 받은 대상 트윗 ID"(본 또는 인용)만 메모리에 둔다(저장 안 함, 새로고침하면 비워짐).
//   사용 가능한 대상이 모두 done이면 버튼 done. x:graphql로 캐시가 갱신되면 해당 트윗(본·인용 색인)의 버튼만 갱신. loading·error는 갱신이 덮지 않음
```

## layout 기능 내부 계약 (`src/features/layout/`)

`defineFeature({ id: 'layout', name: '레이아웃', defaultEnabled: true })`. 모든 항목의 기본값은 "변경 없음"이라 켜져 있어도 처음엔 화면이 그대로다.

- 동작: setup에서 `addStyle(buildLayoutCss())`로 고정 CSS 한 벌을 넣고, 설정값에 따라 `<html>`(document-start에도 존재)의 data 속성만 바꾼다. 설정 `onChange`마다 속성을 갱신하므로 새로고침 없이 반영된다. 정리 시 style 요소·붙인 속성·구독·타이머·옵저버를 모두 제거한다.
- `css.ts`: `buildLayoutCss(): string`, `layoutAttrs(state: LayoutState): Record<string, string | null>`(null이면 속성 제거). `options.ts`: `NAV_ITEMS`(메뉴 id·라벨·href), `ASIDE_ITEMS`(사이드바 블록 id·라벨·셀렉터: search/premium/trends/wtf/related), `ACTION_ITEMS`(게시물 액션 바 버튼 id·라벨·셀렉터: reply/retweet/like/bookmark/share/grok), `WIDTH_OPTIONS`, `LayoutState`.

| 속성 | 값 | 효과 |
|---|---|---|
| `data-y-layout-width` | `700`/`800`/`900`/`1000`/`max` (기본이면 없음) | 가운데 열 폭. 프레임 최대 폭을 `폭 + 기본 나머지 폭`(xl 680px, lg 424px)으로 맞춰 메뉴·가운데 열·사이드바가 붙은 채 가운데 정렬된다. max는 프레임 제한을 풀어 화면을 채우고 사이드바는 350px 고정 |
| `data-y-layout-hide-right` | (값 없음) | 오른쪽 `aside` 숨김. 프레임 최대 폭은 `폭(없으면 600px) + 메뉴 폭`(xl 256px, lg 72px) |
| `data-y-layout-hide-aside` | 공백 구분 블록 id 목록 | 오른쪽 사이드바의 해당 블록(검색창·Premium·트렌드·팔로우 추천·연관된 사람) 숨김 |
| `data-y-layout-hide-nav` | 공백 구분 메뉴 id 목록 | 해당 왼쪽 메뉴 링크(`a[href]`) 숨김 |
| `data-y-layout-hide-action` | 공백 구분 버튼 id 목록 | 게시물 액션 바의 해당 버튼(답글·재게시·마음에 들어요·북마크·공유·Grok 설명) 숨김 |

구버전 UI 폭(1024px 이상, main에 `sidebarColumn`이 있을 때만): 틀과 안쪽 래퍼를 `min(100%, 폭 + 450px)`로, 가운데 열을 최대 `폭`으로 두고 헤더와 main이 남는 공간을 나눠 가운데 정렬한다. 사이드바를 숨기면 틀 = 폭(없으면 600px). max는 헤더를 내용 폭으로 고정하고 틀을 100%로 편다. 폭을 고르면 가운데 열 안의 600px 제한 래퍼도 푼다. 편집 모드의 폭 손잡이는 `primaryColumn` 오른쪽 끝에 붙고, 사이드바가 없는 화면에서는 감춘다.

- 설정 저장 키(ctx.storage): `width`(select), `hideRight`, `aside.<id>`, `nav.<id>`, `action.<id>`.
- 설정 패널: 맨 위 강조 액션 '편집 시작'(closePanel), 폭은 segmented, 메뉴 토글은 라벨이 메뉴 이름뿐인 grid(그룹 '왼쪽 메뉴에서 숨기기'). 그룹 '오른쪽 사이드바'는 맨 위 '사이드바 전체 숨기기'(`hideRight`, collapsesGroup)와 그 아래 블록 토글 grid(`aside.<id>`)로 이루어지며, 전체 숨기기가 켜지면 블록 토글이 접힌다.

### 화면 편집 모드 (`edit-mode.ts`)
`startEditMode(opts): () => void` — 실제 x.com 화면에서 숨길 요소를 눌러 고르고 타임라인 폭을 끌어서 정한다. 반환값은 즉시 종료(정리) 함수. 부르기 전에 index.ts가 앱 프레임(`appFrame`) 또는 구버전 가운데 열(`legacyColumn`)을 확인하고, 없으면 시작하지 않고 오류 토스트를 띄운 뒤 설정 패널(`ui:open-settings { featureId: 'layout' }`)을 다시 연다.
- 시작하면 `<html>`에 `data-y-layout-editing`을 붙인다. 편집 중에는 숨김 규칙이 꺼지고(`:not([data-y-layout-editing])`), 숨긴 대상은 반투명 + 빨간 빗금으로 보인다. 셀도 1px로 접지 않는다.
- 대상 ↔ 설정 키: `nav.<id>` ↔ `navLink(href)`, `action.<id>` ↔ 액션 버튼 셀렉터(사이드바보다 우선), `aside.<id>` ↔ 블록 셀렉터(전체 aside보다 우선: 블록 위는 그 블록만, 블록 사이 빈 곳은 사이드바 전체), `hideRight` ↔ `aside`. 대상을 누르면 그 값을 뒤집어 저장하고 즉시 반영한다.
- 문서 캡처 단계에서 click·pointerdown·pointerup·mousedown·mouseup·auxclick을 페이지 전체에서 막아 x.com의 원래 동작(링크 이동 등)을 막는다. 앱 프레임 밖에 포털로 뜨는 메뉴·팝오버도 포함. Y UI(`#y-root`) 안의 이벤트는 건드리지 않는다. 숨김 토글은 왼쪽 클릭이고 대상이 Element일 때만 한다.
- 올려 둔 대상 표시, 폭 손잡이, 아래쪽 막대('변경 n개' · 되돌리기 · 완료)는 `getRoot()` shadow 안의 고정 레이어에 그린다(x.com DOM에 요소를 넣지 않음). 위치는 스크롤·resize에 rAF로 따라간다.
- 폭 손잡이: 가운데 열(새 UI `main`, 구버전 `legacyPrimary`) 오른쪽 끝. 끌면 가장 가까운 WIDTH_OPTIONS 단계로 붙고, 1000px 단계를 충분히 넘기면 `max`.
- 되돌리기: 편집 시작 때의 값으로 복원. 완료·Esc: 종료 후 `ui:open-settings { featureId: 'layout' }`.
- 기능 정리(stop)·HMR 때 편집 모드도 종료한다(이때는 설정을 다시 열지 않음).

## feed-filter 기능 내부 계약 (`src/features/feed-filter/`)

`defineFeature({ id: 'feedFilter', name: '피드 필터', defaultEnabled: true })`. 타임라인에서 광고·팔로우 추천·인증(파란 마크) 계정·키워드가 들어간 게시물을 걸러낸다. layout 코드는 import하지 않는다.

```ts
// css.ts
export const ATTR: { hideAds: 'data-y-feed-hide-ads'; hideWhoToFollow: 'data-y-feed-hide-wtf' };  // <html> 속성
export const ARTICLE_ATTR = 'data-y-feed-hidden';                                                  // 가릴 article 속성
export const COLLAPSE: string;                                    // height:1px !important;overflow:hidden !important;visibility:hidden
export function feedAttrs(state: { hideAds: boolean; hideWhoToFollow: boolean }): Record<string, string | null>; // null이면 제거
export function buildFeedCss(): string;
// users.ts
export interface UserInfo { blue: boolean; type: string | null; followers: number | null; following: boolean; }
export function parseUsers(json: unknown): Map<string, UserInfo>;   // 키: screen_name 소문자
export class UserStore { ingest(json): void; get(screenName): UserInfo | undefined; size; clear(); }  // 최대 5000명, 오래된 것부터 제거
export const userStore: UserStore;
// verified.ts
export interface VerifiedOptions { enabled: boolean; maxFollowers: number | null; exceptFollowing: boolean; }
export function shouldHide(input: { badge: boolean; user?: UserInfo; opts: VerifiedOptions }): 'hide' | 'show' | 'unknown';
export const LIMIT_ALL = -1;                                       // 슬라이더 '모두 숨김' 값(Infinity는 JSON 저장 불가)
export function formatFollowerLimit(n: number): string;   // 0 → '꺼 둠', LIMIT_ALL → '모두', 그 외 '<n> 미만'(만·천 단위 정수면 'N만'/'N천', 아니면 숫자)
// keywords.ts (순수 함수)
export function normalizeText(s: string): string;                  // NFKC + toLowerCase
export function parseKeywords(raw: string): string[];              // 줄(\r\n 포함) 단위, trim, 빈 줄 제거, 정규화 기준 중복 제거. 반환값은 정규화된 키워드
export function matchKeyword(text: string, keywords: string[]): string | null;  // 정규화한 text에 부분 일치하는 첫 키워드(keywords는 parseKeywords 결과), 없으면 null
// tweets.ts
export interface TweetText { text: string; quotedId: string | null; }
export function parseTweets(json: unknown): Map<string, TweetText>;  // 키: rest_id. 본문을 못 얻은 노드는 제외
export class TweetStore { ingest(json): void; get(id): TweetText | undefined; size; clear(); }  // 최대 5000개, 오래된 것부터 제거, 본문 없는 노드는 기존 값을 덮지 않음
export const tweetStore: TweetStore;
```

- CSS: `html[data-y-feed-hide-ads] <adCell>`, `html[data-y-feed-hide-wtf] <whoToFollowCell>`, `main ul > li[data-index]:has(article[data-y-feed-hidden])`에 `COLLAPSE`. 타임라인이 가상 스크롤(li가 absolute + translateY)이라 display:none/height:0이면 크기를 다시 재지 않아 빈 공간이 남고, 1px이면 재측정되어 빈자리가 사라진다. 가상 스크롤이 li를 재활용하므로 인증 숨김 표시는 li가 아니라 article에 붙인다. 편집 모드(빗금 표시)는 없다.
- 저장 키(ctx.storage): `hideAds`, `hideWhoToFollow`(toggle, 그룹 '피드'), `verifiedLimit`(range, 숫자, 기본 0, values `0·100·500·1000·2000·5000·10000·20000·50000·100000·200000·500000·1000000·-1`, 라벨 '인증 마크(파란색) 계정 게시물 숨기기'. 0 = 꺼 둠(enabled false), 양수 = 팔로워가 그보다 적으면 숨김(maxFollowers), -1(LIMIT_ALL) = 팔로워 수와 상관없이 모두 숨김(maxFollowers null). 오른쪽으로 갈수록 넓게 숨긴다. 저장값이 values에 없으면 0), `verifiedExceptFollowing`(toggle, 기본 true)(그룹 '인증 계정'). setup에서 `hideAds`/`hideWhoToFollow`가 아직 없으면 `createStorage('layout')`의 같은 키가 true일 때 복사한다(이전 버전 설정 이전).
- 사용자 정보: `x:graphql`(operation `'ssr'` 포함) json을 재귀 탐색해 `__typename === 'User'`이고 `core.screen_name`이 있는 노드에서 `verification.is_blue_verified`·`verification.verified_type`·`relationship_counts.followers`·`relationship_perspectives.following`을 뽑는다. 새 정보에 followers가 없으면 기존 값을 덮지 않고, verification·perspectives 객체가 없으면 기존 blue·type·following을 보존한다.
- 판정 규칙(`shouldHide`): enabled 아니면 show → DOM에 파란 배지 없으면 show → `user.type`이 있으면(기업·정부) show → 색을 알 수 없는 구버전 마크(colorUnknown)인데 user 없음이면 unknown → exceptFollowing이면 user 없음 unknown, following이면 show → maxFollowers null이면 hide → followers 모름 unknown → followers < maxFollowers면 hide, 아니면 show. unknown은 일단 보여 두고 정보가 오면 다시 판정한다.
- 동작: `x:tweet`마다 article 판정(작성자 = `getTweetAuthor`, 배지 = 인용 프레임 밖 작성자 영역의 `SEL_FEED.verifiedBadge`). 상세 화면 본문(URL의 status id == `getTweetId(article)`)은 제외. hide면 article에 `data-y-feed-hidden`. unknown은 pending에 두고 `x:graphql`로 사용자 정보가 갱신되면 pending(연결된 것만)을 다시 판정. 설정 `onChange`와 `x:route`는 처리한 article 전체를 다시 판정한다(연결이 끊긴 것은 버림). 정리 시 style·html 속성·article 속성·구독을 모두 제거한다.
- 키워드 설정(소제목 '키워드', 인증 계정 항목 뒤): `keywordsQuoted`(toggle, group '키워드', 기본 true, '인용된 게시물 본문도 검사'), `keywords`(text, `multiline`, 기본 ''. 한 줄에 키워드 하나). text 항목은 group이 없어 소제목을 그리지 않으므로 토글을 먼저 등록한다. 키워드 파싱은 저장 문자열이 바뀔 때만 다시 한다(캐시).
- 본문 수집: `x:graphql` json을 재귀 탐색해 `__typename === 'Tweet'`이고 `rest_id`가 숫자 문자열인 노드에서 본문을 뽑는다. 우선순위는 `note_tweet.note_tweet_results.result.text`(긴 글 전체) → `details.full_text` → `legacy.full_text`. `quoted_tweet_results.result`(TweetWithVisibilityResults면 `.tweet`)의 `rest_id`는 quotedId. 재게시 노드의 본문은 "RT @user: …"로 잘려 있지만 원 게시물이 `legacy.retweeted_status_results.result`에 별도 Tweet 노드로 있어 함께 수집되고, `getTweetId(article)`가 원 게시물 id를 돌려주므로 원 게시물 본문으로 판정된다.
- 키워드 판정: 키워드가 없으면 show → `tweetStore.get(getTweetId(article))`가 없으면 unknown → 본문 일치 hide → `keywordsQuoted`이면 인용 id(저장된 quotedId, 없으면 `getQuotedTweet(article)?.id`)가 있을 때 그 본문이 없으면 unknown, 일치하면 hide → show.
- 판정 합치기: 상세 화면 본문은 항상 show. 그 밖에는 인증 판정과 키워드 판정 중 하나라도 hide면 hide, 아니면 하나라도 unknown이면 unknown(pending), 아니면 show. `x:graphql`마다 `userStore`와 `tweetStore`를 갱신하고 pending을 다시 판정한다.
- 한계: 키워드는 본문을 모르면 보여 둔다. t.co 단축 주소는 원래 URL로 펼치지 않고(본문의 `https://t.co/…` 그대로 검사), 표시 이름·사용자 이름은 검사하지 않는다. 팔로워 수는 X 응답 데이터에서만 얻고 응답 시점의 값이며 메모리에만 최대 5000명을 둔다. 모르면 보여 둔다. 재게시는 원작자 기준으로 판정하고 인용 트윗 작성자는 판정하지 않는다. 광고 게시물은 작성 시각 링크가 없어 `x:tweet`이 발행되지 않으므로 인증 판정 대상이 아니다(광고 숨김으로 가린다).

## convenience 기능 내부 계약 (`src/features/convenience/`)

`defineFeature({ id: 'convenience', name: '편의 기능', defaultEnabled: true })`. 하위 기능마다 `start()`가 정리 함수를 반환하고, `index.ts`가 토글 `onChange`로 즉시 켜고 끈다. 기능 정리 시 둘 다 정리한다. 이전 `shareCopy` 저장값은 이전하지 않는다.

- 저장 키(ctx.storage, toggle, 기본 true): `shareCopy`('공유 버튼을 우클릭하면 링크 복사'), `mediaPhotoFirst`('프로필 미디어 탭에서 사진 먼저 보기'), `mediaDrag`('미디어를 마우스로 끌어 넘기기', 미디어 보기와 피드 둘 다 켜고 끔), `mediaNoDrag`('미디어를 끌 때 복사 막기').
- `shareCopy`(`share-copy.ts`): 문서 캡처 단계 `contextmenu` 리스너 하나. 대상이 `SEL.shareButton` 안이고 인용 프레임 밖이면 `closest(SEL.tweet)` 게시물의 `tweetUrl(article)`(`https://x.com/<getTweetAuthor>/status/<getTweetId>`, 못 얻으면 null)을 구한다. 주소가 있으면 `preventDefault`·`stopPropagation` 후 `navigator.clipboard.writeText`, 결과 토스트('링크를 복사했어요.' / '링크를 복사하지 못했어요.'). 주소가 없으면 브라우저 기본 메뉴를 그대로 둔다. 재게시는 원 게시물 링크. 정리 시 리스너만 제거.
- `mediaPhotoFirst`(`media-photo.ts`, 경로 판정은 순수 함수 `media-route.ts`): X 프로필 미디어 탭은 주소로 보기를 구분한다(동영상 `/<user>/media`, 사진 `?filter=photo`, 생방송 `?filter=live`; 선택은 저장되지 않음). `x:route`에서 `pathname`이 `/<user>/media`(끝 슬래시 허용, 예약 경로 `i`·`home`·`explore`·`notifications`·`messages`·`settings`·`search`·`compose` 등 제외)이고 `filter`가 없고 `prev`가 없거나 `prev.pathname`과 다를 때만 사진으로 전환한다. 같은 경로 안의 변경(드롭다운에서 동영상 재선택)은 건드리지 않는다.
- 전환: `unsafeWindow.history.replaceState(state, '', 기존 search·hash 보존 + filter=photo)` 후 `unsafeWindow.dispatchEvent(new PopStateEvent('popstate'))`로 X 라우터가 새로고침 없이 전환하게 한다. `router.ts` check 재진입을 피하려고 다음 틱(`setTimeout 0`)에 실행하고, 그 사이 주소가 바뀌었거나 정리됐으면 취소한다. 첫 로드(`prev` null)는 하이드레이션 전이라 선택된 드롭다운 탭(`[role="tab"][aria-selected="true"][aria-haspopup]`)이 DOM에 나타날 때까지 MutationObserver로 기다린 뒤 전환한다(최대 15초, 대기 중 주소가 바뀌거나 정리되면 취소). 정리 시 구독·타이머·옵저버를 모두 해제.
- 한계: 탭을 클릭해 들어가면 X가 동영상 목록을 먼저 한 번 요청한 뒤 전환되므로 잠깐 보일 수 있다. 동영상을 골라 본 뒤 다른 페이지에 갔다 오면 다시 사진으로 열린다.
- `mediaDrag`(`media-drag.ts`, 순수 함수 `media-drag-math.ts`의 `decideSlide`·`applyResistance`·`isHorizontalDrag`): 미디어 보기 캐러셀(`SEL_MEDIA_VIEWER.carousel`)을 마우스로 끌어 넘긴다. 문서 캡처 `pointerdown`(mouse·왼쪽 버튼, 슬라이드 2장 이상, button·a·input·video·slider 위가 아님(영상 덮개 버튼은 예외), 현재 슬라이드가 확대 상태가 아님)에서 시작해 document 캡처 `pointermove`로 추적한다(`setPointerCapture` 미사용). 가로로 5px를 넘고 가로 이동이 세로 이상일 때 끌기가 시작되며 X 목록의 끌기 변수 `--pager-drag-offset`(목록 transform이 `translateX(calc(-N*100% + var(--pager-drag-offset, 0px)))`)에 dx를 넣는다(X가 관리하는 `transform`은 건드리지 않음). 끄는 동안 목록 인라인 `transition`을 `none`으로 두고(X가 버튼 이동 뒤 남기는 750ms 전환 때문에 늦게 따라오지 않게) 원래 값을 기억한다. 갈 수 없는 쪽은 dx*0.3 저항. 놓을 때(`pointerup`·`pointercancel`·창 blur) |dx| ≥ 폭*0.2, 또는 최근 100ms 속도 ≥ 0.5px/ms이고 |dx| ≥ 30px면 방향의 이전·다음 버튼을 `.click()`한다. 이전·다음 버튼은 aria-label 대신 캐러셀 안·슬라이드 밖 button의 가로 중심(왼쪽/오른쪽 절반)으로 가르며, `visibility: hidden`인 버튼(첫·마지막 장)은 없는 것으로 본다. 넘길 때는 transition을 원래 값으로 돌리고 버튼을 누른 뒤, 목록 style을 MutationObserver로 지켜보다 X가 transform을 바꾸는 순간 같은 틱에 변수를 `0px`로 맞춘다(100ms 안에 바뀌지 않으면 변수만 0). 그러면 X 자신의 전환(750ms)이 끈 위치에서 다음 장까지 한 번에 이어져 되돌아감·지나침이 없다(우리 쪽에서 화면 위치를 보간·상쇄하면 X의 CSS 전환과 한 프레임씩 어긋나 튄다). 넘기지 않을 때는 `transform 300ms` 전환을 잠깐 걸고 변수를 0으로 돌린 뒤 끝나면 원래 transition을 복원한다. 다시 잡거나 정리하면 진행 중인 마무리를 즉시 끝낸다. 끌기 직후 첫 `click`은 캡처 단계에서 `preventDefault`·`stopPropagation`(모달 닫힘·확대 방지, 50ms 타이머 안전장치, 합성 버튼 클릭 뒤에 건다). 캐러셀 안 `dragstart`는 막는다. 커서는 addStyle로 `grab`, 끄는 중 `html[data-y-media-dragging]`로 `grabbing`·선택 방지. 터치·펜은 건드리지 않는다. 정리 시 리스너·style·속성·타이머·감시를 제거하고 변수(0px)·transition을 원래대로 둔다. 위의 변수·전환 방식은 새 UI 것이고, 구버전(목록이 `캐러셀 > div > [role="list"]`, 끌기 시작 시 구조로 판정)은 다음 항목을 따른다.
- `mediaDrag` 구버전 UI: X가 목록 인라인 `transform: translate3d(…)`를 JS로 매 프레임 바꾸므로 `transform`은 쓰지 않고 CSS 독립 속성 `translate`를 얹는다(전환 대상도 `translate`만). 끄는 동안 `transition: none`, `translate: dx`. 놓아 넘길 때는 CSS 전환 없이 X의 진행률에 맞춘다(시간 곡선은 X가 한 프레임에 크게 건너뛰면 지나쳤다 돌아옴). 지금 보이는 translate(carry), 인라인 `transform`의 x(from), 목적지(to = 진행 중인 목적지 또는 폭의 배수로 맞춘 from에서 dir*폭을 뺀 값, `slideTarget`)를 기록하고 버튼을 `.click()`한 뒤, MutationObserver(페인트 전에 실행, `transform` 값 비교)에서 `translate = carry*(1-p)`, p = clamp((x-from)/(to-from), 0, 1)(`remainingTranslate`)로 둔다. |to-x| < 0.5px면 마무리한다. 클릭 뒤 700ms 동안 안 바뀌거나, 움직이다 300ms 멈추거나, x를 읽지 못하거나(`parseTranslateX`, `translate3d`가 아님), 갈 거리가 없거나(X가 움직이기 전에 반대로 넘김), 넘기지 않을 때는 `translate 300ms` 전환으로 0에 보낸다. 끝나면 인라인 `translate`·`transition`을 원래 값으로 되돌린다(없었으면 제거). 마무리 전에 다시 끌면 감시를 유지한 채 남은 translate에 dx를 더하고(끄는 동안 안전 시간은 멈춤), 복귀 전환 중이었으면 계산된 `translate` 값을 이어받는다.
- `mediaDrag` 구버전 한계: 목적지는 캐러셀 폭과 `translate3d(Npx, …)` 형식을 가정한다. 다르면 도중에 남은 translate를 복귀 전환으로 거둔다. 넘기는 중에 다시 잡았다가 넘기지 않고 놓으면 합계를 시간 전환으로 0에 보내므로, X가 그때 크게 움직이면 잠깐 지나쳐 보일 수 있다.
- `mediaDrag` 한계: X가 `--pager-drag-offset` 이름을 바꾸면 끄는 중 따라오는 효과가 사라진다(넘김은 버튼이라 계속 동작). 영상은 X가 전체를 덮는 투명 재생/일시정지 버튼(덮개) 위에서만 끌 수 있고, 재생 바·음량·전체 화면·가운데 재생 버튼에서는 시작하지 않는다. 덮개는 `drag-common.ts`의 `isVideoCover`가 가른다: button이 가까운 조상(5단계 이내) 안의 video를 가로·세로 90% 이상 덮으면 덮개(aria-label은 언어별, DOM 구조는 화면별로 달라 쓰지 않음). 커서 `grab`은 확대 중에도 표시된다.
- `mediaDrag` 공용(`drag-common.ts`): 끄는 중 html 속성·CSS(`DRAGGING_ATTR`, `DRAGGING_CSS`), 속도 샘플(`pushSample`, `velocityOf` 최근 100ms px/ms), 끈 직후 click 한 번 차단 가드(`createClickGuard`, 50ms 안전 타이머). 미디어 보기·피드가 함께 쓴다.
- `mediaDrag` 피드(`feed-drag.ts`, `startFeedDrag`, 순수 함수 `releaseSnap`·`stepSnap`·`nearestSnap`): 피드·상세·인용 게시물의 여러 장 미디어 가로 스크롤 상자를 끈다. 선택자 없이 계산된 스타일로 찾는다: `pointerdown` 대상에서 `article` 경계까지 올라가며 overflowX가 auto|scroll, `scroll-snap-type`에 x·both·inline, scrollWidth > clientWidth+1, 안에 `a[href*="/photo/"]`·`img[src*="/media/"]`·video가 있는 첫 조상. 미디어 보기 모달(`SEL_MEDIA_VIEWER.surface`) 안은 무시. mouse·왼쪽 버튼, button·input·video·slider·role=button 위가 아닐 때(a 링크와 영상 덮개 버튼 `isVideoCover`는 허용)만 시작. 동영상 슬라이드에서는 덮개 버튼·a 링크 위에서만 시작(구버전 UI는 덮개가 div라, `LEGACY_VIDEO_PLAYER` 안에서 video를 가로·세로 90% 이상 덮는 요소면 덮개로 본다. `isLegacyVideoCover`). 가로 5px 초과·가로≥세로면 끌기 시작(세로가 먼저 크면 포기, 시작 전엔 preventDefault 안 함). 끄는 중 상자에 인라인 `scroll-snap-type: none`·`scroll-behavior: auto`를 걸고 `scrollLeft = 시작값 − dx`. 놓으면(`pointerup`·`pointercancel`·blur·buttons==0) 속도(튕김)는 보지 않고 스냅 위치를 정한다(`releaseSnap`): 직계 자식의 `scroll-snap-align`(start|center|end) 위치 중 놓은 위치에 가장 가까운 곳으로 가되, 기준(끌기 시작 위치, 정착 중에 다시 잡았으면 그 정착 목표)에서 끈 방향으로 최소 한 칸(`stepSnap`, 끝이면 머묾)은 간다. 천천히 두 칸 이상 끌었으면 그만큼 반영되고, 순이동 0이면 기준 위치. 그 위치로 `scrollTo({behavior:'smooth'})`하고, `scrollend`(안전 1.5초)에서 인라인 값을 원복한다(복원을 먼저 하면 snap이 즉시 다시 맞춰져 튄다. 같은 상자를 다시 잡으면 복원 없이 원래 값을 넘겨받는다). 끈 직후 click 한 번은 캡처 단계에서 차단하고, 상자 안 a·img의 `dragstart`는 항상 막는다. 그냥 클릭은 막지 않는다. 커서는 X의 `cursor-zoom-in`을 덮지 않고 끄는 중에만 `grabbing`. 정리 시 리스너·인라인 값·속성·타이머·style을 모두 원복.
- `mediaNoDrag`(`media-no-drag.ts`, 판정 `isMediaDrag`): 문서 캡처 `dragstart`에서 대상이 게시물 미디어(`pbs.twimg.com`의 `media`·`tweet_video_thumb`·`ext_tw_video_thumb`·`amplify_video_thumb` 이미지, `video`)이거나 이를 감싼 `a` 안이면 `preventDefault`한다. 한 장짜리 사진·미디어 탭 썸네일까지 화면을 가리지 않고 막는다. 프로필 사진·일반 링크·선택한 글자·글쓰기 첨부(`blob:`)는 그대로 둔다. `mediaDrag`의 `dragstart` 차단은 넘기기에 필요하므로 이 토글과 무관하게 동작한다. 기본 드래그를 막으면 놓을 때 click이 생겨 사진이 열리므로, `mediaDrag`가 켜져 있을 때만 누른 지점에서 10px(`CLICK_DEAD_ZONE`, 끄는 동안의 최대 거리)을 넘게 움직인 경우에 한해 놓은 직후 click 한 번을 `createClickGuard`로 막는다(그 이하는 누르다 흔들린 것으로 보고 클릭으로 둔다. 꺼져 있으면 그대로 열림). 이 `pointerup` 리스너는 `media-drag`의 합성 버튼 클릭을 막지 않도록 `dragstart` 때 등록한다. 정리 시 리스너·타이머 제거.
- `mediaDrag` 피드 한계: 스크롤 상자·스냅 정렬을 계산된 스타일로 추정하므로 X가 가로 스냅을 쓰지 않는 구조로 바꾸면 동작하지 않는다.

## 메타데이터
`userscript.meta.ts`: `match` x.com·twitter.com, `'run-at': 'document-start'`, `connect: ['pbs.twimg.com', 'video.twimg.com']`.
