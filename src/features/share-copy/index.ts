import { defineFeature } from '../../core/feature';
import { toast } from '../../lib/toast';
import { SEL } from '../../x/selectors';
import { getTweetAuthor, getTweetId } from '../../x/tweet';

/** 게시물 주소. 재게시는 getTweetId·getTweetAuthor가 원 게시물을 돌려주므로 원 게시물 링크가 된다 */
export function tweetUrl(article: HTMLElement): string | null {
  const id = getTweetId(article);
  const user = getTweetAuthor(article);
  return id && user ? `https://x.com/${user}/status/${id}` : null;
}

export default defineFeature({
  id: 'shareCopy',
  name: '링크 복사',
  description: '공유 버튼을 우클릭하면 게시물 링크를 바로 복사합니다',
  defaultEnabled: true,
  setup(ctx) {
    const onContextMenu = (e: MouseEvent): void => {
      const target = e.target instanceof Element ? e.target : null;
      const button = target?.closest<HTMLElement>(SEL.shareButton);
      // 인용 프레임 안 버튼은 없지만, 혹시 있으면 바깥 게시물 링크가 복사되지 않도록 건너뛴다
      if (!button || button.closest(SEL.quoteFrame)) return;
      const article = button.closest<HTMLElement>(SEL.tweet);
      const url = article ? tweetUrl(article) : null;
      if (!url) return; // 주소를 모르면 브라우저 기본 메뉴를 그대로 둔다
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard.writeText(url).then(
        () => toast('링크를 복사했어요.', { type: 'success' }),
        (err) => {
          ctx.log.warn('링크 복사 실패', err);
          toast('링크를 복사하지 못했어요.', { type: 'error' });
        },
      );
    };
    document.addEventListener('contextmenu', onContextMenu, true);
    return () => document.removeEventListener('contextmenu', onContextMenu, true);
  },
});
