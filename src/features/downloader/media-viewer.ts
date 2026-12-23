import type { EventBus, AppEvents } from '@/core/events';
import { SEL_MEDIA_VIEWER } from '@/x/selectors';
import { getMediaViewerTweet } from '@/x/tweet';
import type { DownloadButton } from './button';

/** index.ts가 넘기는 연결부: 버튼·Entry 등록은 index.ts가 맡는다. */
export interface MediaViewerHost {
  attach(info: { tweetId: string; screenName: string }): { btn: DownloadButton; refresh(): void; detach(): void };
}

interface Mounted {
  toolbar: HTMLElement;
  prevStyle: string | null;
}

/**
 * 미디어 보기 화면(모달)의 오른쪽 위 툴바에 다운로드 버튼을 붙인다. 반환값은 정리 함수.
 * - 미디어 보기 URL일 때만 감시(rAF로 묶은 MutationObserver)를 켜고, 벗어나면 버튼을 지우고 끈다.
 * - 같은 트윗 안의 이동(/photo/1 → /photo/2)에서는 버튼을 유지한다. 툴바가 X 재렌더로 교체되면 다시 붙인다.
 */
export function startMediaViewer(events: EventBus<AppEvents>, host: MediaViewerHost): () => void {
  let cur: { id: string; screenName: string } | null = null;
  let handle: ReturnType<MediaViewerHost['attach']> | null = null;
  let mounted: Mounted | null = null;
  let observer: MutationObserver | null = null;
  let scheduled = false;
  let raf = 0;

  function unmount(): void {
    if (!mounted) return;
    handle?.btn.el.remove();
    // 우리가 바꾼 인라인 스타일 복원
    if (mounted.prevStyle === null || mounted.prevStyle === '') mounted.toolbar.removeAttribute('style');
    else mounted.toolbar.setAttribute('style', mounted.prevStyle);
    mounted = null;
  }

  function sync(): void {
    if (!cur || !handle) return;
    const toolbar = document.querySelector<HTMLElement>(SEL_MEDIA_VIEWER.toolbar);
    if (!toolbar) {
      unmount();
      return;
    }
    if (mounted?.toolbar === toolbar && toolbar.contains(handle.btn.el)) return;
    unmount();
    const ref = toolbar.querySelector<HTMLElement>('button:not(.y-dl-btn)');
    if (!ref) return; // » 버튼이 아직 없음: 다음 변이에서 재시도
    handle.btn.adoptPlain(ref);
    mounted = { toolbar, prevStyle: toolbar.getAttribute('style') };
    toolbar.style.display = 'flex';
    toolbar.style.flexDirection = 'row'; // 구버전 툴바는 column
    toolbar.style.gap = '8px';
    toolbar.insertBefore(handle.btn.el, ref);
    handle.refresh();
  }

  function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    raf = requestAnimationFrame(() => {
      scheduled = false;
      sync();
    });
  }

  function stop(): void {
    cancelAnimationFrame(raf);
    scheduled = false;
    observer?.disconnect();
    observer = null;
    unmount();
    handle?.detach();
    handle = null;
    cur = null;
  }

  function onUrl(url: URL): void {
    const next = getMediaViewerTweet(url.pathname);
    if (!next) {
      stop();
      return;
    }
    if (cur && cur.id === next.id) return; // 사진 번호만 바뀐 이동
    stop();
    cur = next;
    handle = host.attach({ tweetId: next.id, screenName: next.screenName });
    observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    sync();
  }

  const off = events.on('x:route', ({ url }) => onUrl(url));
  // 라우터는 기능 setup보다 먼저 첫 이벤트를 내보내므로 현재 URL을 직접 확인한다
  onUrl(new URL(location.href));

  return () => {
    off();
    stop();
  };
}
