# 브라우저 개발 도구 (tools/browser)

실제 x.com에서 유저스크립트를 검증하는 도구입니다. 전용 프로필 Chrome을 CDP(원격 디버깅) 포트로 띄우고, puppeteer-core로 붙어서 GM API 대체 구현(shim) + `dist/y.user.js`를 주입합니다. 사용 절차는 `.claude/skills/x-browser/SKILL.md`를 보세요.

## 스크립트

| 명령 | 역할 |
| --- | --- |
| `pnpm browser:open [URL]` | 전용 프로필로 Chrome을 독립 프로세스로 띄웁니다. 주입 없음(로그인용). 이미 CDP가 열려 있으면 아무것도 하지 않습니다. 기본 URL `https://x.com/` |
| `pnpm browser:attach [--only-new]` | 떠 있는 Chrome의 모든 탭(새 탭 포함)에 shim + `dist/y.user.js`를 주입합니다. `dist` 변경 시 주입본을 교체하고(새로고침하면 반영), `[Y` 콘솔 로그를 중계합니다. 장시간 실행이므로 백그라운드로 돌립니다. 종료 시 `disconnect()`만 합니다. |
| `pnpm browser:capture [--ops=A,B] [--url=…] [--wait=ms] [--detail]` | 새 탭(주입 없음)에서 GraphQL 응답과 DOM 샘플을 `.samples/`에 저장하고 그 탭만 닫습니다. |
| `pnpm browser:e2e [--url=…]` | 새 탭(주입 포함)에서 사진/영상 트윗의 다운로드 버튼을 한 번씩 클릭해 검증합니다. 파일은 `.samples/downloads/`. |

## 파일

- `lib.mjs` — 공용 헬퍼: `connect()`, `cdpAlive()`, `newTab()`, `inject()`, `screenshot()`, `captureGraphQL(page, ops)`, `domSample(page)`, `saveText()`, `parseArgs()`
- `shim.js` — GM API 대체 구현(아래 차이점 참고)
- `open.mjs` / `attach.mjs` / `capture.mjs` / `e2e.mjs` — 위 스크립트 본체

임시 조사 스크립트는 `lib.mjs`를 import해서 작성하면 됩니다. 결과물은 저장소의 `.samples/`(gitignore)에 둡니다.

## 환경 변수

| 변수 | 기본값 |
| --- | --- |
| `Y_CDP_PORT` | `9333` |
| `Y_BROWSER_EXE` | `C:\Program Files\Google\Chrome\Application\chrome.exe` |
| `Y_BROWSER_PROFILE` | `%USERPROFILE%\.browser-test-profiles\y-userscript` |

`.browser-test-profiles`의 다른 하위 폴더는 다른 프로젝트의 프로필입니다. 건드리지 마세요.

## 주의 (운영에서 알게 된 사실)

1. puppeteer가 붙어 있거나 스크립트가 주입된 상태에서는 X가 "로그인이 일시적으로 제한" 처리를 합니다. **로그인은 아무것도 붙지 않은 상태에서 사용자가 직접** 합니다. (`open` → 로그인 → 그다음 `attach`)
2. Chrome은 독립 프로세스입니다. 하네스는 `connect`만 하므로 하네스를 멈춰도 Chrome은 살아 있습니다. 브라우저 `close()`나 프로세스 종료는 하지 않습니다.
3. x.com 안의 iframe에서는 shim이 빠지므로 본문 전체를 최상위·x.com 호스트 조건으로 감쌉니다. 같은 문서에 다른 하네스가 이미 주입했어도 `window.__yHarness` 가드로 한 번만 실행됩니다.
4. Whale은 런처가 바로 종료돼 쓰지 않습니다. Chrome을 씁니다.
5. 주입(`evaluateOnNewDocument`)은 이후의 이동·새로고침부터 적용됩니다. 이미 열린 문서에는 새로고침이 필요합니다.

## shim이 실제 Tampermonkey와 다른 점

- `GM_getValue`/`GM_setValue`는 `localStorage`(`__ygm:` 접두) — 사이트 저장소와 같은 오리진이며 Tampermonkey 저장소와 분리됩니다.
- `GM_download`/`GM_xmlhttpRequest`는 node의 `fetch`입니다. 브라우저 쿠키·CORS·`@connect` 권한이 적용되지 않고, 다운로드는 브라우저 다운로드가 아니라 `.samples/downloads/`에 직접 저장됩니다. 지원하는 옵션은 `url`, `method`, `name`, `responseType`(`blob`/텍스트)뿐입니다.
- 메뉴(`GM_registerMenuCommand`)는 실제 메뉴가 없고 `window.__yMenu` 배열에 쌓입니다. `window.__yMenu[i].fn()`으로 실행합니다.
- `unsafeWindow === window`, `@run-at`/`@grant` 샌드박스 격리가 없습니다. CSP는 우회(`setBypassCSP`)합니다.
