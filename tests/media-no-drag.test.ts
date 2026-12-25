// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FeatureContext } from '@/core/feature';
import { startMediaNoDrag } from '@/features/convenience/media-no-drag';

/** #t에서 dragstart를 일으켜 기본 동작이 막혔는지 */
function blocked(html: string, pick: (el: Element) => EventTarget = (el) => el): boolean {
  document.body.innerHTML = html;
  const e = new Event('dragstart', { bubbles: true, cancelable: true });
  pick(document.querySelector('#t')!).dispatchEvent(e);
  return e.defaultPrevented;
}

const PHOTO = 'src="https://pbs.twimg.com/media/AAAA1111?format=jpg&name=small"';

describe('미디어 끌어서 복사 막기', () => {
  let stop: () => void;
  beforeEach(() => {
    stop = startMediaNoDrag({} as FeatureContext);
  });
  afterEach(() => {
    stop();
    document.body.innerHTML = '';
  });

  it('사진·동영상·썸네일을 막는다', () => {
    expect(blocked(`<img id="t" ${PHOTO}>`)).toBe(true);
    expect(blocked('<video id="t"></video>')).toBe(true);
    for (const dir of ['tweet_video_thumb', 'ext_tw_video_thumb', 'amplify_video_thumb']) {
      expect(blocked(`<img id="t" src="https://pbs.twimg.com/${dir}/1/img/a.jpg">`)).toBe(true);
    }
  });

  it('미디어를 감싼 링크를 막는다', () => {
    expect(blocked(`<a id="t" href="/u/status/1/photo/1"><img ${PHOTO}></a>`)).toBe(true);
    expect(blocked(`<a href="/u/status/1/photo/1"><img ${PHOTO}><div id="t"></div></a>`)).toBe(true);
  });

  it('프로필 사진·일반 링크·첨부 이미지·선택한 글자는 그대로 둔다', () => {
    expect(blocked('<a href="/u"><img id="t" src="https://pbs.twimg.com/profile_images/1/x.jpg"></a>')).toBe(false);
    expect(blocked('<a id="t" href="https://example.com">링크</a>')).toBe(false);
    expect(blocked('<img id="t" src="blob:https://x.com/1">')).toBe(false);
    expect(blocked(`<p id="t">글자</p><img ${PHOTO}>`, (el) => el.firstChild!)).toBe(false);
  });

  it('정리하면 막지 않는다', () => {
    stop();
    expect(blocked(`<img id="t" ${PHOTO}>`)).toBe(false);
  });
});
