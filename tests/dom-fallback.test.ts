// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { collectFromDom, hasMediaInDom, hasUnsupportedVideo, visibleRatio } from '../src/features/downloader/dom-fallback';

function article(html: string): HTMLElement {
  const el = document.createElement('article');
  el.innerHTML = html;
  return el;
}

describe('collectFromDom', () => {
  it('사진을 orig URL로 바꾸고 중복 제거, 순서 유지', () => {
    const a = article(`
      <img src="https://pbs.twimg.com/media/AAAA1111?format=jpg&name=small">
      <img src="https://pbs.twimg.com/media/BBBB2222?format=png&name=medium">
      <img src="https://pbs.twimg.com/media/AAAA1111?format=jpg&name=360x360">
      <img src="https://pbs.twimg.com/profile_images/1/x.jpg">`);
    const r = collectFromDom(a, 'own', '100', 'fakeuser')!;
    expect(r.tweetId).toBe('100');
    expect(r.screenName).toBe('fakeuser');
    expect(r.createdAt).toBe('');
    expect(r.media.map((m) => m.url)).toEqual([
      'https://pbs.twimg.com/media/AAAA1111?format=jpg&name=orig',
      'https://pbs.twimg.com/media/BBBB2222?format=png&name=orig',
    ]);
    expect(r.media.map((m) => m.ext)).toEqual(['jpg', 'png']);
  });

  it('확장자 형식 URL도 처리', () => {
    const a = article('<img src="https://pbs.twimg.com/media/CCCC3333.jpg">');
    expect(collectFromDom(a, 'own', '1', null)!.media[0].url).toBe(
      'https://pbs.twimg.com/media/CCCC3333?format=jpg&name=orig',
    );
  });

  it('인용 프레임 안의 미디어는 제외', () => {
    const a = article(`
      <img src="https://pbs.twimg.com/media/OWN00001?format=jpg&name=small">
      <div data-slot="embedded-tweet-frame">
        <img src="https://pbs.twimg.com/media/QUOTE001?format=jpg&name=small">
        <video src="https://video.twimg.com/tweet_video/QGIF.mp4"></video>
      </div>`);
    const r = collectFromDom(a, 'own', '1', 'u')!;
    expect(r.media).toHaveLength(1);
    expect(r.media[0].url).toContain('OWN00001');
  });

  it('GIF는 mp4 src 그대로, blob 동영상은 제외하고 플래그로 알림', () => {
    const a = article(`
      <video src="https://video.twimg.com/tweet_video/GIFX.mp4"></video>
      <video src="blob:https://x.com/1234"></video>`);
    const r = collectFromDom(a, 'own', '1', 'u')!;
    expect(r.media).toEqual([{ type: 'gif', url: 'https://video.twimg.com/tweet_video/GIFX.mp4', ext: 'mp4' }]);
    expect(hasUnsupportedVideo(a, 'own')).toBe(true);
  });

  it('동영상만 있으면 null, 플래그 true', () => {
    const a = article('<video src="blob:https://x.com/1"></video>');
    expect(collectFromDom(a, 'own', '1', 'u')).toBeNull();
    expect(hasUnsupportedVideo(a, 'own')).toBe(true);
  });

  it('미디어 없으면 null, 플래그 false', () => {
    const a = article('<p>text</p>');
    expect(collectFromDom(a, 'own', '1', 'u')).toBeNull();
    expect(hasUnsupportedVideo(a, 'own')).toBe(false);
  });

  it('인용 안의 동영상은 플래그에 영향 없음', () => {
    const a = article('<div data-slot="embedded-tweet-frame"><video src="blob:x"></video></div>');
    expect(hasUnsupportedVideo(a, 'own')).toBe(false);
  });
});

describe('scope: quote / hasMediaInDom', () => {
  const quoted = `
    <img src="https://pbs.twimg.com/media/OWN00001?format=jpg&name=small">
    <div data-slot="embedded-tweet-frame" data-href="/q/status/9">
      <img src="https://pbs.twimg.com/media/QUOTE001?format=png&name=small">
      <img src="https://pbs.twimg.com/profile_images/1/x.jpg">
    </div>`;

  it('quote 범위는 인용 프레임 안만 수집', () => {
    const r = collectFromDom(article(quoted), 'quote', '9', 'q')!;
    expect(r.tweetId).toBe('9');
    expect(r.media.map((m) => m.url)).toEqual(['https://pbs.twimg.com/media/QUOTE001?format=png&name=orig']);
  });

  it('인용 프레임이 없으면 quote는 null/false', () => {
    const a = article('<img src="https://pbs.twimg.com/media/OWN00001?format=jpg">');
    expect(collectFromDom(a, 'quote', '9', 'q')).toBeNull();
    expect(hasMediaInDom(a, 'quote')).toBe(false);
    expect(hasMediaInDom(a, 'own')).toBe(true);
  });

  it('프로필 사진만 있으면 미디어 없음', () => {
    const a = article(`<img src="https://pbs.twimg.com/profile_images/1/x.jpg">
      <div data-slot="embedded-tweet-frame"><img src="https://pbs.twimg.com/profile_images/2/y.jpg"></div>`);
    expect(hasMediaInDom(a, 'own')).toBe(false);
    expect(hasMediaInDom(a, 'quote')).toBe(false);
  });

  it('인용 안 동영상 썸네일은 미디어이자 미지원 동영상', () => {
    const a = article(`<div data-slot="embedded-tweet-frame"><img src="https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg"></div>`);
    expect(hasMediaInDom(a, 'quote')).toBe(true);
    expect(hasUnsupportedVideo(a, 'quote')).toBe(true);
    expect(hasMediaInDom(a, 'own')).toBe(false);
    expect(hasUnsupportedVideo(a, 'own')).toBe(false);
    expect(collectFromDom(a, 'quote', '1', 'u')).toBeNull();
  });

  it('GIF 썸네일·amplify 썸네일 판단', () => {
    expect(hasMediaInDom(article('<img src="https://pbs.twimg.com/tweet_video_thumb/g.jpg">'), 'own')).toBe(true);
    const a = article('<img src="https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg">');
    expect(hasUnsupportedVideo(a, 'own')).toBe(true);
  });
});

describe('visibleRatio', () => {
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
  it('클립 안에 완전히 있으면 1, 반쯤 잘리면 0.5, 밖이면 0', () => {
    expect(visibleRatio(box(0, 0, 100, 100), [box(0, 0, 200, 200)])).toBe(1);
    expect(visibleRatio(box(50, 0, 150, 100), [box(0, 0, 100, 100)])).toBe(0.5);
    expect(visibleRatio(box(200, 0, 300, 100), [box(0, 0, 100, 100)])).toBe(0);
    expect(visibleRatio(box(0, 0, 0, 100), [])).toBe(0);
  });
});
