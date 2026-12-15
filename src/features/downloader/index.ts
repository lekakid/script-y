import { defineFeature } from '../../core/feature';
import { addActionButton, removeActionButtons } from '../../ui/action-bar-slot';
import { getActionBar, getQuotedTweet, getTweetAuthor } from '../../x/tweet';
import { toast } from '../../lib/toast';
import { createDownloadButton, removeButtonStyle, type ButtonState, type DownloadButton } from './button';
import { parseGraphQL } from './parser';
import { collectFromDom, hasMediaInDom, hasUnsupportedVideo, type MediaScope } from './dom-fallback';
import { mediaStore } from './store';
import { downloadTweet } from './queue';
import { DEFAULT_TEMPLATE } from './filename';
import { getTemplate, getZipOptions, previewFilename } from './settings';
import { closeTargetMenu, openTargetMenu } from './menu';

/** 받기 대상: 본 트윗(own) 또는 인용 트윗(quote). id는 대상 트윗의 ID. */
interface Target {
  scope: MediaScope;
  id: string;
  screenName: string | null;
  available: boolean;
}

/** 버튼 하나(= article 하나)의 상태. busy는 진행 중(loading)·실패(error) 표시로, refresh가 덮지 않는다. */
interface Entry {
  tweetId: string;
  article: HTMLElement;
  btn: DownloadButton;
  busy: 'loading' | 'error' | null;
  observer: MutationObserver | null;
}

export default defineFeature({
  id: 'downloader',
  name: '미디어 다운로더',
  description: '트윗의 사진·영상을 받는 버튼을 추가합니다',
  defaultEnabled: true,
  setup(ctx) {
    const { storage, log } = ctx;
    // 이번 페이지에서 실제로 받은 대상 트윗 ID(본 트윗 또는 인용 트윗)만 기억한다(저장하지 않음). 새로고침하면 비워진다.
    const done = new Set<string>();
    // 본 트윗 ID → 버튼들, 인용 트윗 ID → 그 인용을 가진 본 트윗 ID들
    const entries = new Map<string, Set<Entry>>();
    const quoteIndex = new Map<string, Set<string>>();

    function targetsOf(article: HTMLElement, tweetId: string): Target[] {
      const own: Target = {
        scope: 'own',
        id: tweetId,
        screenName: getTweetAuthor(article),
        available: (mediaStore.get(tweetId)?.media.length ?? 0) > 0 || hasMediaInDom(article, 'own'),
      };
      const q = getQuotedTweet(article);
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
      const q = getQuotedTweet(e.article);
      if (!q) return;
      let set = quoteIndex.get(q.id);
      if (!set) quoteIndex.set(q.id, (set = new Set()));
      set.add(e.tweetId);
    }

    function stateOf(e: Entry): ButtonState {
      const avail = targetsOf(e.article, e.tweetId).filter((t) => t.available);
      if (avail.length === 0) return 'disabled';
      return avail.every((t) => done.has(t.id)) ? 'done' : 'idle';
    }

    function unwatch(e: Entry): void {
      e.observer?.disconnect();
      e.observer = null;
    }

    /** 비활성인 동안 article을 지켜보다가(미디어가 늦게 렌더되는 경우) 활성화되면 해제한다. */
    function watch(e: Entry): void {
      if (e.observer) return;
      let scheduled = false;
      e.observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          refresh(e);
        });
      });
      e.observer.observe(e.article, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    }

    function refresh(e: Entry): void {
      if (!e.article.isConnected) {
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
          if (!e.article.isConnected) {
            unwatch(e);
            set.delete(e);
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
      const { article } = owner;
      let t = mediaStore.get(target.id);
      let partial = false;
      if (!t || t.media.length === 0) {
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
      try {
        const zipOpts = getZipOptions(storage);
        const res = await downloadTweet(t, getTemplate(storage), {
          ...zipOpts,
          onProgress: (d, total) => setBusy(ownerId, 'loading', { done: d, total }),
        });
        done.add(target.id);
        setBusy(ownerId, null);
        refreshTweet(target.id);
        refreshTweet(ownerId);
        const zipped = zipOpts.zip && t.media.length >= 2;
        toast(zipped ? `zip으로 다운로드 완료 (${res.saved}개)` : `다운로드 완료 (${t.media.length}개)`, { type: 'success' });
        if (res.failed > 0) toast(`${res.failed}개는 받지 못했어요.`, { type: 'error' });
        if (partial) toast('동영상은 받지 못했어요. 페이지를 새로고침하면 받을 수 있어요.', { type: 'info' });
      } catch (e) {
        log.error('download failed', target.id, e);
        setBusy(ownerId, 'error');
        toast('다운로드에 실패했어요.', { type: 'error' });
      }
    }

    function countOf(article: HTMLElement, target: Target): number | undefined {
      const cached = mediaStore.get(target.id)?.media.length;
      if (cached) return cached;
      return collectFromDom(article, target.scope, target.id, target.screenName)?.media.length;
    }

    function onClick(e: Entry): void {
      // 오류 표시는 다음 클릭에서 해제
      if (e.busy === 'error') {
        setBusy(e.tweetId, null);
        refreshTweet(e.tweetId);
      }
      const avail = targetsOf(e.article, e.tweetId).filter((t) => t.available);
      if (avail.length === 0) {
        refresh(e);
        return;
      }
      if (avail.length === 1) {
        void download(e, avail[0]);
        return;
      }
      const label = (name: string, t: Target) => {
        const n = countOf(e.article, t);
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

    const offGraphql = ctx.events.on('x:graphql', ({ json }) => {
      const ids: string[] = [];
      for (const t of parseGraphQL(json)) {
        mediaStore.put(t);
        ids.push(t.tweetId);
      }
      for (const id of ids) refreshTweet(id);
    });

    const offTweet = ctx.events.on('x:tweet', ({ article, tweetId }) => {
      addActionButton(article, {
        id: 'downloader',
        order: 100,
        render: () => {
          let e: Entry;
          const btn = createDownloadButton({ state: 'idle', onClick: () => onClick(e) });
          e = { tweetId, article, btn, busy: null, observer: null };
          const ref = getActionBar(article)?.querySelector<HTMLElement>('button[data-engagement-action="share"]');
          if (ref) e.btn.adopt(ref);
          let set = entries.get(tweetId);
          if (!set) entries.set(tweetId, (set = new Set()));
          set.add(e);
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
      offGraphql();
      offTweet();
      closeTargetMenu();
      for (const set of entries.values()) set.forEach(unwatch);
      removeActionButtons('downloader');
      removeButtonStyle();
      entries.clear();
      quoteIndex.clear();
    };
  },
});
