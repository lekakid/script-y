import type { FeatureContext } from '@/core/feature';

/** 게시물 미디어: 사진, 동영상·GIF와 그 썸네일. 프로필 사진·링크 카드·글쓰기 첨부(blob:)는 걸리지 않는다 */
const MEDIA = [
  'img[src*="pbs.twimg.com/media/"]',
  'img[src*="pbs.twimg.com/tweet_video_thumb/"]',
  'img[src*="pbs.twimg.com/ext_tw_video_thumb/"]',
  'img[src*="pbs.twimg.com/amplify_video_thumb/"]',
  'video',
].join(',');

/** 끌기 대상이 게시물 미디어이거나 미디어를 감싼 링크인지. 글자 선택을 끌면 대상이 텍스트 노드라 해당하지 않는다 */
export function isMediaDrag(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.matches(MEDIA) || !!target.closest('a')?.querySelector(MEDIA);
}

/** 미디어를 끌 때 브라우저의 기본 끌어서 복사(이미지·링크 드래그)를 막는다. 정리 함수를 반환한다 */
export function startMediaNoDrag(_ctx: FeatureContext): () => void {
  const onDragStart = (e: DragEvent): void => {
    if (isMediaDrag(e.target)) e.preventDefault();
  };
  document.addEventListener('dragstart', onDragStart, true);
  return () => document.removeEventListener('dragstart', onDragStart, true);
}
