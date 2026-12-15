---
name: x-browser
description: x.com에서 유저스크립트의 실제 동작을 확인하거나, 실제 DOM·GraphQL 응답을 조사하거나, 스크린샷이 필요할 때 사용한다. 전용 프로필 Chrome에 CDP로 붙어 Vite 개발 서버(HMR)의 스크립트를 주입하는 tools/browser 도구의 절차와 안전 규칙.
---

# x-browser: 실제 x.com에서 검증하기

도구 설명은 `tools/browser/README.md`. 이 문서는 절차와 안전 규칙입니다.

## 절차

1. **CDP 확인** — Chrome이 떠 있는지 본다.
   ```powershell
   curl.exe -s http://127.0.0.1:9333/json/version
   ```
   (포트는 `Y_CDP_PORT`로 바뀔 수 있다.) 응답이 있으면 4번으로.
2. **없으면 띄우기** — `pnpm browser:open`. 독립 프로세스라 명령이 끝나도 Chrome은 유지된다.
3. **로그인은 사용자가 직접** — 사용자에게 열린 Chrome 창에서 x.com에 로그인해 달라고 요청하고 끝났다는 답을 기다린다. **이때 `pnpm dev`를 실행하지 않는다.** puppeteer가 붙거나 스크립트가 주입된 상태에서는 X가 "로그인이 일시적으로 제한" 처리를 한다. (이미 로그인된 프로필이면 생략)
4. **dev 서버 + 주입** — `pnpm dev`를 **백그라운드**로 실행한다(장시간 실행). `[dev] ready`가 보이면 된다. 빌드는 필요 없다. 이미 다른 세션이 띄워 둔 서버가 있으면 "이미 실행 중"을 출력하고 끝나며, 그 서버를 함께 쓴다.
   - 소스를 저장하면 HMR로 바로 반영된다. `features/`·`ui/`는 새로고침 없이 교체되고, `core/`·`x/`·`lib/` 변경은 전체 새로고침된다.
   - 첫 GraphQL·SSR은 `window.__yEarly`로 선행 수집되어 본체 로드 후 재생된다.
5. **검증** — 주입은 이후 이동·새로고침부터 적용되므로 이미 열린 탭은 새로고침한다.
   - 주입 확인: 페이지에서 `window.__Y_INTERCEPTOR__`, `window.__yEarly.claimed`, `window.__yMenu.length`
   - 버튼·동작: `pnpm browser:e2e` (`pnpm dev`가 떠 있어야 한다. 결과 파일 `.samples/downloads/`, 스크린샷 `.samples/e2e.png`)
   - 응답·DOM 조사: `pnpm browser:capture [--ops=…] [--url=…] [--detail]` → `.samples/`
   - 임시 조사는 `tools/browser/lib.mjs`의 `connect()`·`newTab()`·`screenshot()`·`captureGraphQL()`·`domSample()`을 import한 일회용 스크립트로 한다. 결과물은 `.samples/`(gitignore)에 둔다.
6. **정리** — `pnpm dev`는 자신이 띄운 것만 작업 id로 중지한다(종료 시 Vite를 닫고 Chrome에는 `disconnect()`만 호출됨). 스크립트에서는 항상 `browser.disconnect()`로 끝낸다.

## 안전 규칙 (사용자의 실제 계정)

- 허용: 읽기, 스크롤, 페이지 이동, **우리 스크립트가 만든 버튼** 클릭.
- 금지: 좋아요·재게시·답글·게시·팔로우·북마크 변경·DM·로그아웃·설정 변경 등 계정 상태를 바꾸는 모든 조작. 로그인 정보 입력도 하지 않는다.
- 끝낼 때는 `disconnect()`만. `browser.close()`, Chrome 프로세스 종료 금지. 실행 중인 Chrome을 직접 끄지 않는다.
- 프로필 폴더 `%USERPROFILE%\.browser-test-profiles` 아래의 다른 하위 폴더는 다른 프로젝트 것이다. 건드리지 않는다.
- 캡처한 응답·DOM에는 계정 정보가 섞일 수 있다. `.samples/` 밖에 복사하거나 커밋하지 않는다.

## 여러 세션이 동시에 쓸 때

- 같은 Chrome을 여러 세션이 공유한다. 기존 탭에 손대지 말고 `newTab(browser, url)`로 **새 탭**을 열어 쓰고, **그 탭만** `page.close()`한다. (`capture`·`e2e`가 이미 그렇게 한다.)
- `pnpm dev`는 하나만 띄운다(포트 5173). 이미 떠 있으면 그대로 함께 쓴다. 다른 세션의 기존 탭까지 건드리지 않으려면 `pnpm dev -- --only-new`로 띄운다.
- 파일을 저장하면 HMR이 dev 서버에 붙은 모든 탭에 반영된다는 점을 기억한다.

## shim이라서 실제 Tampermonkey와 다른 점

- `GM_getValue/SetValue` = `localStorage`(`__ygm:` 접두), Tampermonkey 저장소와 별개.
- `GM_download`/`GM_xmlhttpRequest` = node `fetch`. 쿠키·CORS·`@connect` 없음, 다운로드는 브라우저 다운로드가 아니라 `.samples/downloads/`에 직접 저장.
- 메뉴는 `window.__yMenu[i].fn()`으로 실행(실제 메뉴 없음). `unsafeWindow === window`, 샌드박스 격리 없음.
- 최상위 문서·x.com 호스트에서만 실행(iframe 제외). 실제 Tampermonkey의 `@match`/`@run-at` 처리는 검증되지 않으므로 그 부분은 사용자 환경에서 확인한다.
