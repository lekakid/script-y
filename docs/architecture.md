# 아키텍처 및 모듈 계약

x.com 전용 유저스크립트 하나에 여러 기능을 토글로 담는다. 빌드는 vite-plugin-monkey 단일 진입점(`src/main.ts`).

## 폴더와 의존 방향

```
src/
├─ main.ts            # 부트스트랩
├─ features/          # 기능 단위. 기능 폴더끼리 서로 import 금지
│  ├─ index.ts        # 기능 레지스트리 배열
│  └─ downloader/
├─ core/              # 기능 시스템: feature, registry, events, settings
├─ x/                 # X 사이트 지식: 후킹, 옵저버, 라우터, 셀렉터, 트윗 DOM
├─ lib/               # 사이트 무관 유틸: storage, menu, style, toast, log
└─ ui/                # 공용 UI: action-bar-slot, launcher, settings-panel
```

허용 방향: `features → x, ui, lib, core` / `ui → x, lib, core` / `x → lib, core` / `core → lib` / `lib → (없음)`.

GM API는 항상 `import { GM_xxx, unsafeWindow } from '$'`로 가져온다(`@grant` 자동 생성).

## 공용 계약 (시그니처 고정 — 바꾸지 말 것)

### `src/core/events.ts`
```ts
export interface AppEvents {
  'x:graphql': { url: string; operation: string; json: unknown };
  'x:tweet': { article: HTMLElement; tweetId: string };
  'x:route': { url: URL; prev: URL | null };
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
import type { ScopedStorage } from '../lib/storage';
import type { Logger } from '../lib/log';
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
  defaultEnabled: boolean;
  match?: (url: URL) => boolean;                       // 없으면 모든 경로
  setup(ctx: FeatureContext): void | (() => void);     // 정리 함수 반환 가능
}
export function defineFeature(feature: Feature): Feature;
```

### `src/core/settings.ts`
```ts
// 기능별 설정 섹션 레지스트리. 기능은 setup에서 ctx.settings로 항목을 등록하고, 설정 패널이 읽어 그린다. 기능이 정리되면 섹션도 사라진다.
export interface TextSettingOptions { key: string; label: string; default: string; hint?: string; preview?: (value: string) => string; onChange?: (value: string) => void; }
export interface ActionSettingOptions { label: string; confirm?: string; badge?: () => string; tone?: 'default' | 'danger'; run: () => void | Promise<void>; }
export interface SettingsApi { text(opts: TextSettingOptions): void; action(opts: ActionSettingOptions): void; }

export function createSettings(featureId: string, featureName: string, storage: ScopedStorage): { api: SettingsApi; dispose(): void }; // registry 전용
export function getSettingsSections(): SettingsSection[];            // 항목이 있는 섹션만, 등록 순서
export function onSettingsChange(fn: () => void): () => void;        // 구독, 해제 함수 반환
export function readText(item): string;                              // 현재 값(공백이면 default)
export function writeText(item, value: string): string;             // 저장(공백이면 default) 후 onChange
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

// menu.ts — GM_registerMenuCommand, 라벨 앞에 `[<scope>] `. main에서 `[Y] 설정 열기` 한 개만 등록(런처가 보이지 않을 때의 비상 진입로)
export interface MenuApi { register(label: string, fn: () => void): void; }
export function createMenu(scope: string): MenuApi;

// style.ts
export function addStyle(css: string): HTMLStyleElement;   // GM_addStyle, 만든 <style>을 돌려줌(핫 교체 시 제거용)

// toast.ts — 화면 하단 토스트, 자체 스타일 포함
export function toast(message: string, opts?: { type?: 'info' | 'success' | 'error'; duration?: number }): void;
```

### `src/x/*`
```ts
// interceptor.ts — unsafeWindow의 XMLHttpRequest·fetch를 감싸 GraphQL 응답 JSON을 bus.emit('x:graphql')
//   2026-12 현재 경로: https://api.x.com/graphql/<queryId>/<Operation> (구 경로 x.com/i/api/graphql/ 도 계속 허용)
export function installInterceptor(): void;    // document-start에 즉시 호출, 중복 설치 방지

// ssr.ts — 상세 화면·검색 등 직접 진입한 SSR 페이지는 API 요청 없이 데이터가 HTML의 src 없는 인라인 <script>(data-tsr-stream-part 속성이
//   없는 것도 있다)에 JSON 문자열로 들어 있다. 이 script는 실행 직후 스스로 삭제되고, 추가 시점엔 텍스트가 일부만 있으며 삭제 시점에 완전하다.
//   그래서 document-start에 MutationObserver로 removedNodes의 script를 읽어, hasSsrData(미디어 키 포함)일 때만 JSON을 꺼내
//   bus.emit('x:graphql', { operation: 'ssr', ... }). 설치 시 이미 문서에 있는 script도 한 번 훑는다. (관찰 로직은 ssr-observe.ts의 observeSsrScripts, 순수 함수는 ssr-extract.ts의 extractSsrJson·hasSsrData)
export function installSsrCollector(): void;   // document-start에 즉시 호출, 중복 설치 방지

// observer.ts — MutationObserver 하나로 article[data-testid="tweet"] 감지, 기사당 1회 bus.emit('x:tweet')
export function startTweetObserver(): void;
export function replayTweets(): void;         // HMR용: 이미 발행했고 문서에 붙어 있는 article에 x:tweet 재발행

// router.ts — history.pushState/replaceState/popstate 감지, 변경 시 bus.emit('x:route'), 시작 시 1회 발행
export function startRouter(): void;

// early.ts — dev(HMR) 전용. 하네스 선행 스크립트가 window.__yEarly(EarlyBuffer)에 모은 GraphQL 응답·SSR 데이터 script 텍스트(삭제 시점에 수집)를 재생
//   drainEarlyBuffer(): claimed=true로 넘겨받고 bus.emit('x:graphql')로 재생 후 배열을 비운다. 버퍼가 없으면(운영) 즉시 반환
export function drainEarlyBuffer(): void;

// selectors.ts — 모든 DOM 셀렉터 상수(SSR script는 셀렉터가 아니라 src 없는 script 전체를 보고 hasSsrData로 거른다)
// tweet.ts
export function getTweetId(article: HTMLElement): string | null;      // time을 감싼 a[href*="/status/"]
export function getTweetAuthor(article: HTMLElement): string | null;  // screen_name (@ 없이)
export function getQuotedTweet(article: HTMLElement): { id: string; screenName: string } | null; // 첫 인용 프레임(data-href, 없으면 프레임 안 status 링크). 없으면 null
export function getActionBar(article: HTMLElement): HTMLElement | null; // [role="group"]
```

### `src/ui/*`
```ts
// action-bar-slot.ts — 같은 article에 같은 id 버튼은 한 번만. order 오름차순으로 액션 바 끝쪽에 배치
export function addActionButton(article: HTMLElement, opts: { id: string; order: number; render: () => HTMLElement }): HTMLElement | null;
export function removeActionButtons(id: string): void; // 해당 id 버튼을 모든 article에서 제거(기능 정리 시 호출. 핫 교체 후 중복 방지)

// launcher.ts — 왼쪽 아래 고정 버튼, Shadow DOM, X 테마 추종, 항상 표시. 누르면 openSettingsPanel
export function mountLauncher(features: Feature[], onOpen: (features: Feature[]) => void): void; // 버튼이 settings-panel을 직접 import하지 않는다(HMR 경계 분리)
export function unmountLauncher(): void;     // 버튼 제거, 재마운트 가능 상태로

// settings-panel.ts — 기능 토글(setFeatureEnabled) + 기능별 섹션(getSettingsSections), "새로고침 후 반영" 안내
export function openSettingsPanel(features: Feature[]): void;
export function closeSettingsPanel(): void;  // 열린 패널 닫기

// root.ts — Shadow DOM 호스트. unmountRoot()로 호스트·테마 감시 제거
// launcher/settings-panel/root는 import.meta.hot.dispose에서 스스로 정리한다
```

### `src/main.ts` 순서
1. document-start에 즉시: `installInterceptor()` → `installSsrCollector()` → `startRouter()` → `startFeatures(features)`
   (첫 GraphQL 응답이 DOM 준비 전에 올 수 있으므로 기능의 이벤트 구독을 먼저 걸어 둔다. 따라서 기능 `setup`은 DOM에 바로 접근하지 말고 이벤트 안에서 접근할 것)
2. DOM 준비 후 `startTweetObserver()`
3. DOM 준비 후 `mountLauncher(features, open)`, 메뉴 `[Y] 설정 열기` → `openSettingsPanel(features)`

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

// downloader.ts — GM_download 우선, 실패 시 GM_xmlhttpRequest(blob) + <a download>
export function downloadFile(url: string, filename: string): Promise<void>;

// queue.ts — 동시 3개
export function downloadTweet(t: TweetMedia, template: string, onProgress?: (done: number, total: number) => void): Promise<void>;

// settings.ts — ctx.storage 사용. 키 'template'(공백이면 DEFAULT_TEMPLATE). 다운로드 기록은 저장하지 않는다
//   previewFilename(template): 고정 예시 트윗(XDevelopers, 사진 jpg)으로 formatFilename 결과를 돌려준다(패널 미리보기용)
// dom-fallback.ts — 범위 scope: 'own'(인용 프레임 밖) | 'quote'(첫 인용 프레임 안)
//   collectFromDom(article, scope, tweetId, screenName): TweetMedia | null  — 사진·GIF만 수집(캐시에 없을 때의 마지막 수단)
//   hasUnsupportedVideo(article, scope): boolean — GIF 아닌 video 또는 ext_tw_video_thumb/amplify_video_thumb 썸네일이 있으면 true
//   hasMediaInDom(article, scope): boolean — media·tweet_video_thumb·동영상 썸네일 img 또는 video가 있으면 true(프로필 사진 제외).
//     인용 프레임 안 동영상은 video 없이 썸네일 img만 렌더되므로 썸네일도 미디어로 친다
// menu.ts — 앵커 근처 팝오버(getRoot()의 shadow 안, 자체 <style>). 한 번에 하나, 같은 앵커 재호출은 토글(닫기)
//   openTargetMenu(anchor, items: { label; done?; onSelect }[]): void / closeTargetMenu(): void
//   바깥 pointerdown·Esc·스크롤·resize로 닫힘, 열릴 때 첫 항목 포커스
// button.ts — 액션 바 버튼 렌더, 상태: idle / loading / done / error / disabled
//   disabled: 흐리게, aria-disabled, 툴팁·aria-label "받을 미디어 없음", 클릭 무시. createDownloadButton({ state, onClick })
// index.ts — defineFeature({ id: 'downloader', name: '미디어 다운로더', defaultEnabled: true, setup })
//   setup에서 ctx.settings.text('template', 미리보기=previewFilename)를 등록. prompt/confirm 미사용
//   받기 대상은 본 트윗 / 인용 트윗(getQuotedTweet). 각각 "미디어 있음" = mediaStore 캐시 또는 hasMediaInDom.
//   대상 0개 → 버튼 disabled(article을 MutationObserver로 지켜보다 활성화되면 해제), 1개 → 바로 받기,
//   2개 → openTargetMenu로 선택("모두" 항목 없음). 인용 트윗은 자기 TweetMedia(자기 id·작성자)로 받아 파일명도 인용 트윗 기준
//   done Set은 "실제로 받은 대상 트윗 ID"(본 또는 인용)만 메모리에 둔다(저장 안 함, 새로고침하면 비워짐).
//   사용 가능한 대상이 모두 done이면 버튼 done. x:graphql로 캐시가 갱신되면 해당 트윗(본·인용 색인)의 버튼만 갱신. loading·error는 갱신이 덮지 않음
```

## 메타데이터
`userscript.meta.ts`: `match` x.com·twitter.com, `'run-at': 'document-start'`, `connect: ['pbs.twimg.com', 'video.twimg.com']`.
