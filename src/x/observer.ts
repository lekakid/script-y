import { bus } from '../core/events';
import { SEL } from './selectors';
import { getActionBar, getTweetId } from './tweet';

const done = new WeakSet<HTMLElement>();
let started = false;
let scheduled = false;

function scan(): void {
  scheduled = false;
  document.querySelectorAll<HTMLElement>(SEL.tweet).forEach((article) => {
    if (done.has(article)) return;
    // 인용 트윗은 바깥 article 안에 중첩된 article: 바깥 트윗만 발행
    if (article.parentElement?.closest(SEL.tweet)) return;
    const tweetId = getTweetId(article);
    if (!tweetId) return; // 아직 렌더 전: 다음 변이 때 재시도
    // 상세 화면 본문 트윗은 액션 바가 늦게 렌더되므로, 바가 생길 때까지 발행을 미룬다(UI 기능이 버튼을 못 붙이는 것 방지).
    if (!getActionBar(article)) return;
    done.add(article);
    try {
      bus.emit('x:tweet', { article, tweetId });
    } catch (e) {
      console.error('[Y:observer]', e);
    }
  });
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(scan);
}

/** HMR용: 이미 발행했고 아직 문서에 붙어 있는 article에 x:tweet을 다시 발행한다. */
export function replayTweets(): void {
  document.querySelectorAll<HTMLElement>(SEL.tweet).forEach((article) => {
    if (!done.has(article)) return;
    const tweetId = getTweetId(article);
    if (!tweetId) return;
    try {
      bus.emit('x:tweet', { article, tweetId });
    } catch (e) {
      console.error('[Y:observer]', e);
    }
  });
}

export function startTweetObserver(): void {
  if (started) return;
  started = true;
  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  scan(); // 이미 있는 기사 처리
}
