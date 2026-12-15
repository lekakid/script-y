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

// menu.ts — GM_registerMenuCommand, 라벨 앞에 `[<scope>] `. main에서 `[Y] 설정 열기` 한 개만 등록(런처를 숨겼을 때 비상 진입로)
export interface MenuApi { register(label: string, fn: () => void): void; }
export function createMenu(scope: string): MenuApi;

// style.ts
export function addStyle(css: string): void;   // GM_addStyle

// toast.ts — 화면 하단 토스트, 자체 스타일 포함
export function toast(message: string, opts?: { type?: 'info' | 'success' | 'error'; duration?: number }): void;
```

### `src/x/*`
```ts
// interceptor.ts — unsafeWindow의 XMLHttpRequest·fetch를 감싸 GraphQL 응답 JSON을 bus.emit('x:graphql')
//   2026-12 현재 경로: https://api.x.com/graphql/<queryId>/<Operation> (구 경로 x.com/i/api/graphql/ 도 계속 허용)
export function installInterceptor(): void;    // document-start에 즉시 호출, 중복 설치 방지

// ssr.ts — 상세 화면 직접 진입 등 SSR 페이지는 API 요청 없이 데이터가 HTML의 <script data-tsr-stream-part>(실행 즉시 자기 삭제)에
//   JSON 문자열로 들어 있다. document-start에 MutationObserver로 이 script를 읽어 JSON을 꺼내 bus.emit('x:graphql', { operation: 'ssr', ... })
export function installSsrCollector(): void;   // document-start에 즉시 호출, 중복 설치 방지

// observer.ts — MutationObserver 하나로 article[data-testid="tweet"] 감지, 기사당 1회 bus.emit('x:tweet')
export function startTweetObserver(): void;

// router.ts — history.pushState/replaceState/popstate 감지, 변경 시 bus.emit('x:route'), 시작 시 1회 발행
export function startRouter(): void;

// selectors.ts — 모든 DOM 셀렉터 상수
// tweet.ts
export function getTweetId(article: HTMLElement): string | null;      // time을 감싼 a[href*="/status/"]
export function getTweetAuthor(article: HTMLElement): string | null;  // screen_name (@ 없이)
export function getActionBar(article: HTMLElement): HTMLElement | null; // [role="group"]
```

### `src/ui/*`
```ts
// action-bar-slot.ts — 같은 article에 같은 id 버튼은 한 번만. order 오름차순으로 액션 바 끝쪽에 배치
export function addActionButton(article: HTMLElement, opts: { id: string; order: number; render: () => HTMLElement }): HTMLElement | null;

// launcher.ts — 왼쪽 아래 고정 버튼, Shadow DOM, X 테마 추종. 설정 `ui.launcher.visible`로 숨김. 누르면 openSettingsPanel
export function mountLauncher(features: Feature[]): void;

// settings-panel.ts — 기능 토글(setFeatureEnabled) + 화면 설정 + 기능별 섹션(getSettingsSections), "새로고침 후 반영" 안내
export function openSettingsPanel(features: Feature[]): void;
```

### `src/main.ts` 순서
1. document-start에 즉시: `installInterceptor()` → `installSsrCollector()` → `startRouter()` → `startFeatures(features)`
   (첫 GraphQL 응답이 DOM 준비 전에 올 수 있으므로 기능의 이벤트 구독을 먼저 걸어 둔다. 따라서 기능 `setup`은 DOM에 바로 접근하지 말고 이벤트 안에서 접근할 것)
2. DOM 준비 후 `startTweetObserver()`
3. DOM 준비 후 `mountLauncher(features)`, 메뉴 `[Y] 설정 열기` → `openSettingsPanel(features)`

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

// settings.ts — ctx.storage 사용. 키 'template'(공백이면 DEFAULT_TEMPLATE), 'history'(받은 tweetId 목록, 최대 10000)
//   previewFilename(template): 고정 예시 트윗(XDevelopers, 사진 jpg)으로 formatFilename 결과를 돌려준다(패널 미리보기용)
// button.ts — 액션 바 버튼 렌더, 상태: idle / loading / done / error
// index.ts — defineFeature({ id: 'downloader', name: '미디어 다운로더', defaultEnabled: true, setup })
//   setup에서 ctx.settings.text('template', 미리보기=previewFilename)와 ctx.settings.action('다운로드 기록 초기화', confirm·danger·badge)를 등록. prompt/confirm 미사용
```

## 메타데이터
`userscript.meta.ts`: `match` x.com·twitter.com, `'run-at': 'document-start'`, `connect: ['pbs.twimg.com', 'video.twimg.com']`.
