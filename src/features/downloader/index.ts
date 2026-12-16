import { defineFeature } from '../../core/feature';
import { addActionButton, removeActionButtons } from '../../ui/action-bar-slot';
import { SEL_MEDIA_VIEWER } from '../../x/selectors';
import { getActionBar, getMediaViewerTweet, getMediaViewerTweetId, getQuotedTweet, getTweetAuthor, isInMediaViewer } from '../../x/tweet';
import { toast } from '../../lib/toast';
import { createDownloadButton, removeButtonStyle, type ButtonState, type DownloadButton } from './button';
import { parseGraphQL } from './parser';
import { collectFromDom, hasMediaInDom, hasUnsupportedVideo, visiblePhotos, type MediaScope, type VisiblePhoto } from './dom-fallback';
import { copyImageToClipboard } from './clipboard';
import { mediaStore } from './store';
import { downloadTweet } from './queue';
import { DEFAULT_TEMPLATE } from './filename';
import { getGifConvert, getTemplate, getZipOptions, previewFilename } from './settings';
import { closeTargetMenu, openTargetMenu } from './menu';
import { startMediaViewer } from './media-viewer';

/** 받기 대상: 본 트윗(own) 또는 인용 트윗(quote). id는 대상 트윗의 ID. */
interface Target {
  scope: MediaScope;
  id: string;
  screenName: string | null;
  available: boolean;
}

/**
 * 버튼 하나의 상태. busy는 진행 중(loading)·실패(error)·사진 복사 완료(done) 표시로, refresh가 덮지 않는다.
 * 액션 바 버튼은 article 하나가 범위, 미디어 보기 모달 버튼은 모달(본문 article이 있으면 그것)이 범위다.
 */
interface Entry {
  tweetId: string;
  /** 연결 여부·감시 대상. 연결이 끊겼으면 null */
  region: () => HTMLElement | null;
  /** 미디어를 찾는 범위. region 안에서 더 좁힐 수 있다 */
  scope: () => HTMLElement | null;
  /** true면 인용 트윗을 대상에서 제외(미디어 보기 모달 버튼) */
  ownOnly: boolean;
  /** 알고 있으면 작성자 screen_name(없으면 DOM에서 얻는다) */
  screenName: string | null;
  /** true면 region이 잠시 끊겨도 목록에서 지우지 않는다(모달이 재렌더되는 경우) */
  persistent: boolean;
  btn: DownloadButton;
  busy: 'loading' | 'error' | 'done' | null;
  observer: MutationObserver | null;
  observed: HTMLElement | null;
}

export default defineFeature({
  id: 'downloader',
  name: '미디어 다운로더',
  description: '트윗의 사진·영상을 받는 버튼을 추가합니다',
  defaultEnabled: true,
  setup(ctx) {
    const { storage, log } = ctx;
    // 방금 받은 대상 트윗 ID(본 트윗 또는 인용 트윗). 완료 표시는 DONE_MS 동안만 보이고 원래대로 돌아간다.
    const DONE_MS = 3000;
    const done = new Set<string>();
    const doneTimers = new Map<string, number>();

    function markDone(targetId: string, ownerId: string): void {
      done.add(targetId);
      const prev = doneTimers.get(targetId);
      if (prev !== undefined) clearTimeout(prev);
      doneTimers.set(
        targetId,
        window.setTimeout(() => {
          doneTimers.delete(targetId);
          done.delete(targetId);
          refreshTweet(targetId);
          refreshTweet(ownerId);
        }, DONE_MS),
      );
    }
    // 본 트윗 ID → 버튼들, 인용 트윗 ID → 그 인용을 가진 본 트윗 ID들
    const entries = new Map<string, Set<Entry>>();
    const quoteIndex = new Map<string, Set<string>>();
    // 진행 중인 다운로드 수. 받기·GIF 변환·zip 묶기는 페이지 안에서 돌아서 새로고침·탭 닫기·외부 이동이면 끊긴다
    let inflight = 0;
    const onBeforeUnload = (ev: BeforeUnloadEvent) => {
      if (inflight === 0) return;
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    function targetsOf(e: Entry): Target[] {
      const article = e.scope();
      if (!article) return [];
      const tweetId = e.tweetId;
      const own: Target = {
        scope: 'own',
        id: tweetId,
        screenName: e.screenName ?? getTweetAuthor(article),
        available: (mediaStore.get(tweetId)?.media.length ?? 0) > 0 || hasMediaInDom(article, 'own'),
      };
      const q = e.ownOnly ? null : getQuotedTweet(article);
      if (!q) return [own];
      const quote: Target = {
        scope: 'quote',
        id: q.id,
        screenName: q.screenName,
        available: (mediaStore.get(q.id)?.media.length ?? 0) > 0 || hasMediaInDom(article, 'quote'),
      };
      return [own, quote];
    }

    function indexQuote(e: Entry): void {
      const article = e.scope();
      if (!article || e.ownOnly) return;
      const q = getQuotedTweet(article);
      if (!q) return;
      let set = quoteIndex.get(q.id);
      if (!set) quoteIndex.set(q.id, (set = new Set()));
      set.add(e.tweetId);
    }

    function stateOf(e: Entry): ButtonState {
      const avail = targetsOf(e).filter((t) => t.available);
      if (avail.length === 0) return 'disabled';
      return avail.every((t) => done.has(t.id)) ? 'done' : 'idle';
    }

    function unwatch(e: Entry): void {
      e.observer?.disconnect();
      e.observer = null;
      e.observed = null;
    }

    /** 비활성인 동안 article을 지켜보다가(미디어가 늦게 렌더되는 경우) 활성화되면 해제한다. */
    function watch(e: Entry): void {
      const root = e.region();
      if (!root) return;
      if (e.observer && e.observed === root) return;
      e.observer?.disconnect();
      e.observed = root;
      let scheduled = false;
      e.observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          refresh(e);
        });
      });
      e.observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    }

    function refresh(e: Entry): void {
      if (!e.region()) {
        unwatch(e);
        return;
      }
      if (e.busy) return;
      indexQuote(e);
      const state = stateOf(e);
      // 같은 상태면 다시 그리지 않는다(아이콘 교체가 article 변이로 잡혀 watch가 무한 반복되는 것 방지)
      if (e.btn.el.dataset.state !== state) e.btn.setState(state);
      if (state === 'disabled') watch(e);
      else unwatch(e);
    }

    /** 이 트윗 ID를 본 트윗 또는 인용으로 가진 버튼들을 갱신한다. */
    function refreshTweet(id: string): void {
      const owners = new Set<string>([id, ...(quoteIndex.get(id) ?? [])]);
      for (const owner of owners) {
        const set = entries.get(owner);
        if (!set) continue;
        for (const e of [...set]) {
          if (!e.region()) {
            unwatch(e);
            if (!e.persistent) set.delete(e);
          } else refresh(e);
        }
      }
    }

    function setBusy(tweetId: string, busy: Entry['busy'], p?: { done: number; total: number }): void {
      entries.get(tweetId)?.forEach((e) => {
        e.busy = busy;
        if (busy) e.btn.setState(busy, p);
      });
    }

    async function download(owner: Entry, target: Target): Promise<void> {
      const ownerId = owner.tweetId;
      const article = owner.scope();
      let t = mediaStore.get(target.id);
      let partial = false;
      if ((!t || t.media.length === 0) && article) {
        // 캐시에 없으면 화면에 렌더된 사진·GIF로 마지막 수단 시도
        t = collectFromDom(article, target.scope, target.id, target.screenName) ?? undefined;
        partial = !!t && hasUnsupportedVideo(article, target.scope);
      }
      if (!t || t.media.length === 0) {
        toast('이 트윗의 미디어 정보를 찾지 못했어요. 잠시 후 다시 시도하거나 새로고침해 주세요.', { type: 'error' });
        setBusy(ownerId, null);
        refreshTweet(ownerId);
        return;
      }
      setBusy(ownerId, 'loading', { done: 0, total: t.media.length });
      inflight++;
      try {
        const zipOpts = getZipOptions(storage);
        const res = await downloadTweet(t, getTemplate(storage), {
          ...zipOpts,
          gifConvert: getGifConvert(storage),
          onProgress: (d, total) => setBusy(ownerId, 'loading', { done: d, total }),
        });
        markDone(target.id, ownerId);
        setBusy(ownerId, null);
        refreshTweet(target.id);
        refreshTweet(ownerId);
        const zipped = zipOpts.zip && t.media.length >= 2;
        toast(zipped ? `zip으로 다운로드 완료 (${res.saved}개)` : `다운로드 완료 (${t.media.length}개)`, { type: 'success' });
        if (res.failed > 0) toast(`${res.failed}개는 받지 못했어요.`, { type: 'error' });
        if (res.gifFallback > 0) toast(`GIF ${res.gifFallback}개는 변환하지 못해 mp4로 저장했어요.`, { type: 'info' });
        if (partial) toast('동영상은 받지 못했어요. 페이지를 새로고침하면 받을 수 있어요.', { type: 'info' });
      } catch (e) {
        log.error('download failed', target.id, e);
        setBusy(ownerId, 'error');
        toast('다운로드에 실패했어요.', { type: 'error' });
      } finally {
        inflight--;
      }
    }

    function countOf(article: HTMLElement | null, target: Target): number | undefined {
      const cached = mediaStore.get(target.id)?.media.length;
      if (cached) return cached;
      if (!article) return undefined;
      return collectFromDom(article, target.scope, target.id, target.screenName)?.media.length;
    }

    function onClick(e: Entry): void {
      // 오류 표시는 다음 클릭에서 해제
      if (e.busy === 'error') {
        setBusy(e.tweetId, null);
        refreshTweet(e.tweetId);
      }
      const avail = targetsOf(e).filter((t) => t.available);
      if (avail.length === 0) {
        refresh(e);
        return;
      }
      if (avail.length === 1) {
        void download(e, avail[0]);
        return;
      }
      const label = (name: string, t: Target) => {
        const n = countOf(e.scope(), t);
        return n ? `${name} 미디어 (${n}개)` : `${name} 미디어`;
      };
      openTargetMenu(
        e.btn.el,
        avail.map((t) => ({
          label: label(t.scope === 'own' ? '본 트윗' : '인용 트윗', t),
          done: done.has(t.id),
          onSelect: () => void download(e, t),
        })),
      );
    }

    const copyTimers = new Map<string, number>();

    /** 복사 완료 표시만 걷어낸다(그 사이 시작한 다운로드 표시는 건드리지 않는다). */
    function clearCopyDone(tweetId: string): void {
      copyTimers.delete(tweetId);
      entries.get(tweetId)?.forEach((e) => {
        if (e.busy === 'done') e.busy = null;
      });
      refreshTweet(tweetId);
    }

    function copyPhoto(url: string, tweetId: string): void {
      const prev = copyTimers.get(tweetId);
      if (prev !== undefined) clearTimeout(prev);
      copyTimers.delete(tweetId);
      setBusy(tweetId, 'loading');
      copyImageToClipboard(url).then(
        () => {
          setBusy(tweetId, 'done');
          copyTimers.set(tweetId, window.setTimeout(() => clearCopyDone(tweetId), DONE_MS));
          toast('클립보드에 복사했어요.', { type: 'success' });
        },
        (err) => {
          log.error('copy image failed', url, err);
          setBusy(tweetId, null);
          refreshTweet(tweetId);
          toast('클립보드에 복사하지 못했어요.', { type: 'error' });
        },
      );
    }

    /** 우클릭: 지금 보이는 사진을 클립보드로. 사용자 동작 활성화 유지를 위해 대상 결정까지 모두 동기로 한다. */
    function onContextMenu(e: Entry): void {
      const article = e.scope();
      const none = () => toast('화면에 보이는 사진이 없어요.', { type: 'info' });
      if (e.ownOnly) {
        const index = getMediaViewerTweet()?.index;
        const cached = index ? mediaStore.get(e.tweetId)?.media[index - 1] : undefined;
        if (index && cached) {
          if (cached.type === 'photo') copyPhoto(cached.url, e.tweetId);
          else toast('사진만 복사할 수 있어요.', { type: 'info' });
          return;
        }
        const vis = article ? visiblePhotos(article, 'own') : [];
        const pick = vis.find((p) => p.index === index) ?? vis[0];
        if (pick) copyPhoto(pick.url, e.tweetId);
        else none();
        return;
      }
      if (!article) return none();
      const cands: { label: string; url: string; thumb: string }[] = [];
      const add = (list: VisiblePhoto[], id: string, prefix: string) => {
        for (const p of list) {
          const c = mediaStore.get(id)?.media[p.index - 1];
          cands.push({ label: `${prefix} ${p.index}`, url: c?.type === 'photo' ? c.url : p.url, thumb: p.thumb });
        }
      };
      add(visiblePhotos(article, 'own'), e.tweetId, '사진');
      const q = getQuotedTweet(article);
      if (q) add(visiblePhotos(article, 'quote'), q.id, '인용 사진');
      if (cands.length === 0) return none();
      if (cands.length === 1) {
        copyPhoto(cands[0].url, e.tweetId);
        return;
      }
      openTargetMenu(
        e.btn.el,
        cands.map((c) => ({ label: c.label, thumb: c.thumb, onSelect: () => copyPhoto(c.url, e.tweetId) })),
      );
    }

    const offGraphql = ctx.events.on('x:graphql', ({ json }) => {
      const ids: string[] = [];
      for (const t of parseGraphQL(json)) {
        mediaStore.put(t);
        ids.push(t.tweetId);
      }
      for (const id of ids) refreshTweet(id);
    });

    function register(e: Entry): () => void {
      let set = entries.get(e.tweetId);
      if (!set) entries.set(e.tweetId, (set = new Set()));
      set.add(e);
      return () => {
        unwatch(e);
        entries.get(e.tweetId)?.delete(e);
      };
    }

    // 미디어 보기 모달 버튼: 범위는 큰 미디어가 렌더되는 왼쪽 미디어 칸(툴바의 부모).
    // 오른쪽 칸의 본문 article에는 미디어가 없고, 모달 전체는 답글 미디어까지 섞이므로 쓰지 않는다. 본문 트윗만 대상
    const stopViewer = startMediaViewer(ctx.events, {
      attach: ({ tweetId, screenName }) => {
        const surface = () => document.querySelector<HTMLElement>(SEL_MEDIA_VIEWER.surface);
        const body = (): HTMLElement | null =>
          document.querySelector<HTMLElement>(SEL_MEDIA_VIEWER.toolbar)?.parentElement ?? null;
        let e: Entry;
        const btn = createDownloadButton({ state: 'idle', onClick: () => onClick(e), onContextMenu: () => onContextMenu(e) });
        e = { tweetId, region: surface, scope: body, ownOnly: true, screenName, persistent: true, btn, busy: null, observer: null, observed: null };
        const detach = register(e);
        refresh(e);
        return { btn, refresh: () => refresh(e), detach };
      },
    });

    const offTweet = ctx.events.on('x:tweet', ({ article, tweetId }) => {
      // 미디어 보기 모달의 본문 게시물은 좁은 칸이라 액션 바 대신 모달 툴바 버튼을 쓴다
      if (isInMediaViewer(article) && tweetId === getMediaViewerTweetId()) return;
      addActionButton(article, {
        id: 'downloader',
        order: 100,
        render: () => {
          let e: Entry;
          const btn = createDownloadButton({ state: 'idle', onClick: () => onClick(e), onContextMenu: () => onContextMenu(e) });
          const region = () => (article.isConnected ? article : null);
          e = { tweetId, region, scope: region, ownOnly: false, screenName: null, persistent: false, btn, busy: null, observer: null, observed: null };
          const ref = getActionBar(article)?.querySelector<HTMLElement>('button[data-engagement-action="share"]');
          if (ref) e.btn.adopt(ref);
          register(e);
          refresh(e);
          return e.btn.el;
        },
      });
    });

    ctx.settings.text({
      key: 'template',
      label: '파일명 템플릿',
      default: DEFAULT_TEMPLATE,
      hint: '토큰: {user} {id} {index} {date} {ext}',
      preview: previewFilename,
    });
    ctx.settings.toggle({ key: 'gifConvert', label: 'GIF는 .gif로 변환해 받기', default: true });
    ctx.settings.toggle({ key: 'zip', label: '2개 이상이면 zip으로 묶어 받기', default: true });
    ctx.settings.select({
      key: 'zipPartial',
      label: 'zip 일부 실패 시',
      default: 'abort',
      options: [
        { value: 'abort', label: '저장하지 않기' },
        { value: 'partial', label: '받은 것만 묶어 저장' },
      ],
    });

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      for (const id of doneTimers.values()) clearTimeout(id);
      doneTimers.clear();
      for (const id of copyTimers.values()) clearTimeout(id);
      copyTimers.clear();
      offGraphql();
      offTweet();
      stopViewer();
      closeTargetMenu();
      for (const set of entries.values()) set.forEach(unwatch);
      removeActionButtons('downloader');
      removeButtonStyle();
      entries.clear();
      quoteIndex.clear();
    };
  },
});
