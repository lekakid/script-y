// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { getQuotedTweet } from '../src/x/tweet';

function article(html: string): HTMLElement {
  const el = document.createElement('article');
  el.innerHTML = html;
  return el;
}

describe('getQuotedTweet', () => {
  it('data-href에서 id·screen_name 파싱', () => {
    const a = article('<div data-slot="embedded-tweet-frame" data-href="/someone/status/123"></div>');
    expect(getQuotedTweet(a)).toEqual({ id: '123', screenName: 'someone' });
  });

  it('data-href가 없으면 프레임 안 status 링크', () => {
    const a = article('<div data-slot="embedded-tweet-frame"><a href="/u2/status/456/photo/1">x</a></div>');
    expect(getQuotedTweet(a)).toEqual({ id: '456', screenName: 'u2' });
  });

  it('인용 프레임이 없거나 id를 못 얻으면 null', () => {
    expect(getQuotedTweet(article('<a href="/u/status/1">x</a>'))).toBeNull();
    expect(getQuotedTweet(article('<div data-slot="embedded-tweet-frame"></div>'))).toBeNull();
  });
});
