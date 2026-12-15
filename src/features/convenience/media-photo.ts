import { unsafeWindow } from '$';
import type { FeatureContext } from '../../core/feature';
import { photoUrl, shouldSwitchToPhoto } from './media-route';

const TAB_SELECTOR = '[role="tab"][aria-selected="true"][aria-haspopup]';
const WAIT_LIMIT_MS = 15000;

/** 페이지 쪽 라우터가 받도록 페이지 객체로 주소를 바꾸고 popstate를 발생시킨다 */
function switchToPhoto(url: URL): void {
  const win = unsafeWindow as unknown as Window & typeof globalThis;
  win.history.replaceState(win.history.state, '', photoUrl(url));
  win.dispatchEvent(new win.PopStateEvent('popstate', { state: win.history.state }));
}

/** 프로필 미디어 탭을 열면 사진 보기로 바꾸는 기능 시작. 정리 함수를 반환한다 */
export function startMediaPhoto(ctx: FeatureContext, opts: { initial: boolean }): () => void {
  let cancel: (() => void) | null = null;

  const clear = (): void => {
    cancel?.();
    cancel = null;
  };

  const run = (url: URL, prev: URL | null): void => {
    clear();
    if (!shouldSwitchToPhoto(url, prev)) return;
    const href = url.href;
    const stillHere = (): boolean => location.href === href;
    const apply = (): void => {
      if (stillHere()) switchToPhoto(url);
    };

    if (prev) {
      // router의 check가 재진입하지 않도록 다음 틱에 전환
      const t = setTimeout(() => {
        cancel = null;
        apply();
      }, 0);
      cancel = () => clearTimeout(t);
      return;
    }

    // 첫 로드: X 앱 하이드레이션 전이므로 선택된 드롭다운 탭이 나타날 때까지 기다린다
    let done = false;
    const mo = new MutationObserver(() => {
      if (done) return;
      if (!stillHere()) return stop();
      if (document.querySelector(TAB_SELECTOR)) {
        stop();
        setTimeout(apply, 0);
      }
    });
    const timer = setTimeout(() => {
      ctx.log.warn('미디어 탭 대기 시간 초과');
      stop();
    }, WAIT_LIMIT_MS);
    function stop(): void {
      done = true;
      mo.disconnect();
      clearTimeout(timer);
    }
    cancel = stop;
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
    if (document.querySelector(TAB_SELECTOR)) {
      stop();
      const t = setTimeout(apply, 0);
      cancel = () => clearTimeout(t);
    }
  };

  const off = ctx.events.on('x:route', ({ url, prev }) => run(url, prev));
  // 기능이 router 시작 뒤에 켜졌을 때 놓친 첫 로드 처리(설정에서 켠 경우는 현재 화면을 건드리지 않는다)
  if (opts.initial) run(new URL(location.href), null);

  return () => {
    off();
    clear();
  };
}
