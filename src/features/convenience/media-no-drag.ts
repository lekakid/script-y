import type { FeatureContext } from '@/core/feature';
import { createClickGuard } from './drag-common';

/** 게시물 미디어: 사진, 동영상·GIF와 그 썸네일. 프로필 사진·링크 카드·글쓰기 첨부(blob:)는 걸리지 않는다 */
const MEDIA = [
  'img[src*="pbs.twimg.com/media/"]',
  'img[src*="pbs.twimg.com/tweet_video_thumb/"]',
  'img[src*="pbs.twimg.com/ext_tw_video_thumb/"]',
  'img[src*="pbs.twimg.com/amplify_video_thumb/"]',
  'video',
].join(',');

/** 누른 지점에서 이만큼(px)을 넘게 움직여야 끈 것으로 본다. 누르다 손이 살짝 흔들린 것은 클릭으로 둔다 */
const CLICK_DEAD_ZONE = 10;

/** 끌기 대상이 게시물 미디어이거나 미디어를 감싼 링크인지. 글자 선택을 끌면 대상이 텍스트 노드라 해당하지 않는다 */
export function isMediaDrag(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.matches(MEDIA) || !!target.closest('a')?.querySelector(MEDIA);
}

/**
 * 미디어를 끌 때 브라우저의 기본 끌어서 복사(이미지·링크 드래그)를 막는다. 정리 함수를 반환한다.
 * 기본 드래그가 막히면 놓을 때 click이 생겨 사진이 열리므로, blockClick()이 true면 그 click 한 번도 막는다
 * (누른 지점에서 CLICK_DEAD_ZONE을 넘게 움직였을 때만).
 */
export function startMediaNoDrag(_ctx: FeatureContext, blockClick: () => boolean): () => void {
  const guard = createClickGuard();

  let start = { x: 0, y: 0 };
  let moved = false;

  const onMove = (e: PointerEvent): void => {
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_DEAD_ZONE) moved = true;
  };
  const onUp = (e: PointerEvent): void => {
    onMove(e);
    forget();
    if (moved) guard.arm();
  };
  const forget = (): void => {
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerup', onUp, true);
  };
  const onDown = (e: PointerEvent): void => {
    forget();
    start = { x: e.clientX, y: e.clientY };
    moved = false;
  };

  const onDragStart = (e: DragEvent): void => {
    if (!isMediaDrag(e.target)) return;
    e.preventDefault();
    // 여기서 등록해야 media-drag의 pointerup(이전·다음 버튼 합성 클릭)보다 뒤에 실행돼 그 클릭을 막지 않는다
    if (!blockClick()) return;
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
  };

  document.addEventListener('dragstart', onDragStart, true);
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('click', guard.onClick, true);
  return () => {
    document.removeEventListener('dragstart', onDragStart, true);
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('click', guard.onClick, true);
    forget();
    guard.dispose();
  };
}
