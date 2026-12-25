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
  let mediaDragOn: boolean;
  beforeEach(() => {
    mediaDragOn = true;
    stop = startMediaNoDrag({} as FeatureContext, () => mediaDragOn);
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

  const fire = (type: string, x = 0, y = 0): boolean =>
    document.querySelector('#t')!.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));

  /** (100, 100)에서 누르고 path를 거쳐 마지막 지점에서 놓은 뒤의 click이 막히는지 */
  function clickBlocked(html: string, ...path: [number, number][]): boolean {
    document.body.innerHTML = html;
    fire('pointerdown', 100, 100);
    fire('dragstart', 100, 100);
    for (const [x, y] of path) fire('pointermove', x, y);
    fire('pointerup', ...path[path.length - 1]!);
    return !fire('click');
  }
  const IMG = `<img id="t" ${PHOTO}>`;

  it('끌어 넘기기가 켜져 있으면 끈 직후 click 한 번만 막는다', () => {
    expect(clickBlocked(IMG, [160, 100])).toBe(true);
    expect(fire('click')).toBe(true);
  });

  it('데드존(10px) 안에서 흔들린 것은 클릭으로 둔다', () => {
    expect(clickBlocked(IMG, [106, 100])).toBe(false);
    expect(clickBlocked(IMG, [100, 110])).toBe(false);
    expect(clickBlocked(IMG, [108, 108])).toBe(true);
  });

  it('데드존을 벗어났다가 제자리로 돌아와도 끈 것으로 본다', () => {
    expect(clickBlocked(IMG, [160, 100], [100, 100])).toBe(true);
    expect(clickBlocked(IMG, [103, 100])).toBe(false);
  });

  it('끌어 넘기기가 꺼져 있으면 click을 막지 않는다', () => {
    mediaDragOn = false;
    expect(clickBlocked(IMG, [160, 100])).toBe(false);
  });

  it('미디어를 끌지 않았거나 새로 누른 click은 막지 않는다', () => {
    expect(clickBlocked('<a id="t" href="#">링크</a>', [160, 100])).toBe(false);
    document.body.innerHTML = IMG;
    fire('pointerdown', 100, 100);
    fire('dragstart', 100, 100);
    fire('pointermove', 160, 100);
    fire('pointerdown', 100, 100);
    fire('pointerup', 100, 100);
    expect(fire('click')).toBe(true);
  });

  it('정리하면 막지 않는다', () => {
    stop();
    expect(blocked(`<img id="t" ${PHOTO}>`)).toBe(false);
  });
});
