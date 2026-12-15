import { SEL_LAYOUT as S } from '../../x/selectors';

const WAIT_MS = 10_000;

/**
 * 홈에서 '추천' 탭이 선택돼 있으면 '팔로잉' 탭을 한 번 누른다.
 * 탭이 나타날 때까지 최대 10초 기다린다. 반환값은 취소 함수.
 * 사용자가 이후 직접 탭을 바꾸는 것은 막지 않는다(호출당 한 번만 시도).
 */
export function switchToFollowing(): () => void {
  let done = false;
  let observer: MutationObserver | null = null;
  let timer: number | undefined;
  let poll: number | undefined;

  const stop = (): void => {
    done = true;
    observer?.disconnect();
    observer = null;
    clearTimeout(timer);
    clearInterval(poll);
  };

  const attempt = (): void => {
    if (done) return;
    const forYou = document.querySelector<HTMLElement>(S.forYouTab);
    const following = document.querySelector<HTMLElement>(S.followingTab);
    if (!forYou || !following) return;
    stop();
    if (forYou.getAttribute('aria-selected') === 'true') following.click();
  };

  attempt();
  if (!done) {
    observer = new MutationObserver(attempt);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    poll = window.setInterval(attempt, 500);
    timer = window.setTimeout(stop, WAIT_MS);
  }
  return stop;
}
