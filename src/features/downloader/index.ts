import { defineFeature } from '../../core/feature';
import { addActionButton } from '../../ui/action-bar-slot';
import { getActionBar, getTweetAuthor } from '../../x/tweet';
import { toast } from '../../lib/toast';
import { createDownloadButton, type DownloadButton } from './button';
import { parseGraphQL } from './parser';
import { collectFromDom, hasUnsupportedVideo } from './dom-fallback';
import { mediaStore } from './store';
import { downloadTweet } from './queue';
import { DEFAULT_TEMPLATE } from './filename';
import { addHistory, clearHistory, getHistory, getTemplate, setTemplate } from './settings';

export default defineFeature({
  id: 'downloader',
  name: '미디어 다운로더',
  defaultEnabled: true,
  setup(ctx) {
    const { storage, log } = ctx;
    const done = new Set<string>(getHistory(storage));
    const added = new Set<HTMLElement>();
    const buttons = new Map<string, Set<DownloadButton>>();

    const setAll = (tweetId: string, state: Parameters<DownloadButton['setState']>[0], p?: { done: number; total: number }) => {
      buttons.get(tweetId)?.forEach((b) => b.setState(state, p));
    };

    async function onClick(tweetId: string, article: HTMLElement): Promise<void> {
      let t = mediaStore.get(tweetId);
      let partial = false;
      if (!t || t.media.length === 0) {
        // 캐시에 없으면 화면에 렌더된 사진·GIF로 마지막 수단 시도
        t = collectFromDom(article, tweetId, getTweetAuthor(article)) ?? undefined;
        partial = !!t && hasUnsupportedVideo(article);
      }
      if (!t || t.media.length === 0) {
        toast('이 트윗의 미디어 정보를 찾지 못했어요. 잠시 후 다시 시도하거나 새로고침해 주세요.', { type: 'error' });
        setAll(tweetId, done.has(tweetId) ? 'done' : 'idle');
        return;
      }
      setAll(tweetId, 'loading', { done: 0, total: t.media.length });
      try {
        await downloadTweet(t, getTemplate(storage), (d, total) => setAll(tweetId, 'loading', { done: d, total }));
        done.add(tweetId);
        addHistory(storage, tweetId);
        setAll(tweetId, 'done');
        toast(`다운로드 완료 (${t.media.length}개)`, { type: 'success' });
        if (partial) toast('동영상은 받지 못했어요. 페이지를 새로고침하면 받을 수 있어요.', { type: 'info' });
      } catch (e) {
        log.error('download failed', tweetId, e);
        setAll(tweetId, 'error');
        toast('다운로드에 실패했어요.', { type: 'error' });
      }
    }

    const offGraphql = ctx.events.on('x:graphql', ({ json }) => {
      for (const t of parseGraphQL(json)) mediaStore.put(t);
    });

    const offTweet = ctx.events.on('x:tweet', ({ article, tweetId }) => {
      const el = addActionButton(article, {
        id: 'downloader',
        order: 100,
        render: () => {
          const btn = createDownloadButton({ done: done.has(tweetId), onClick: () => void onClick(tweetId, article) });
          const ref = getActionBar(article)?.querySelector<HTMLElement>('button[data-engagement-action="share"]');
          if (ref) btn.adopt(ref);
          let set = buttons.get(tweetId);
          if (!set) buttons.set(tweetId, (set = new Set()));
          set.add(btn);
          return btn.el;
        },
      });
      if (el) added.add(el);
    });

    ctx.menu.register('파일명 템플릿 변경', () => {
      const cur = getTemplate(storage);
      const input = prompt(
        '파일명 템플릿\n토큰: {user} {id} {index} {date} {ext}\n비워 두면 기본값으로 되돌립니다.',
        cur,
      );
      if (input === null) return;
      const next = input.trim() || DEFAULT_TEMPLATE;
      setTemplate(storage, next);
      toast(`템플릿: ${next}`, { type: 'info' });
    });

    ctx.menu.register('다운로드 기록 초기화', () => {
      if (!confirm('다운로드 기록을 모두 지울까요?')) return;
      clearHistory(storage);
      done.clear();
      buttons.forEach((set) => set.forEach((b) => b.setState('idle')));
      toast('다운로드 기록을 초기화했어요.', { type: 'info' });
    });

    return () => {
      offGraphql();
      offTweet();
      added.forEach((el) => el.remove());
      added.clear();
      buttons.clear();
    };
  },
});
