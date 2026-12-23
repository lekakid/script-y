// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { createDownloadButton } from '@/features/downloader/button';
import { collectFromDom } from '@/features/downloader/dom-fallback';
import { LEGACY_TWEET, SEL, SEL_FEED } from '@/x/selectors';
import { getActionBar, getQuotedTweet, getTweetAuthor, getTweetId } from '@/x/tweet';

vi.mock('@/lib/style', () => ({ addStyle: () => document.createElement('style') }));

const userName = (inner: string) => `<div data-testid="User-Name">${inner}</div>`;

/** 구버전 인용 영역. 작성자 이름은 링크가 아니고, 사진이 있으면 사진 링크만 status 주소를 가진다 */
const quote = (photo: boolean) => `
  <div id="q-wrap" aria-labelledby="q"><div id="q-inner"><div role="link">
    ${userName('<div><span>Quoted</span></div><div><span>@quoted_user</span><time>1d</time></div>')}
    ${
      photo
        ? `<a role="link" href="/quoted_user/status/222/photo/1"><div><div><div data-testid="tweetPhoto">
             <img src="https://pbs.twimg.com/media/QUOTE001?format=jpg&name=small"></div></div></div></a>`
        : ''
    }
  </div></div></div>`;

const actionBar = (heart = 'like') => `
  <div role="group" aria-label="x">
    <div><button role="button" data-testid="reply"></button></div>
    <div><button role="button" data-testid="retweet" aria-haspopup="menu" aria-expanded="false"></button></div>
    <div><button role="button" data-testid="${heart}" type="button"><div></div></button></div>
    <div><a href="/main_user/status/111/analytics"></a></div>
    <div><button role="button" data-testid="bookmark"></button></div>
    <div><div><button id="share" class="x-share" role="button" type="button" aria-expanded="false" aria-haspopup="menu" aria-label="s"><div><div><svg></svg></div></div></button></div></div>
    <div data-y-slot="downloader"><button class="y-dl-btn" type="button"></button></div>
  </div>`;

/** 인용이 본문보다 앞에 와도 본문 값을 골라야 하므로 quoteFirst로 순서를 바꿀 수 있다 */
function legacy(opts: { photo?: boolean; heart?: string; quoteFirst?: boolean } = {}): HTMLElement {
  const { photo = true, heart = 'like', quoteFirst = false } = opts;
  const head = userName(`
    <div><div><a role="link" href="/main_user"><span>Main</span></a></div></div>
    <div><div><div><a role="link" href="/main_user"><span>@main_user</span></a></div>
      <div><a role="link" href="/main_user/status/111" aria-label="t"><time>1h</time></a></div></div></div>`);
  const own = `${head}<a role="link" href="/main_user/status/111/photo/1"><div data-testid="tweetPhoto">
      <img src="https://pbs.twimg.com/media/OWN00001?format=jpg&name=small"></div></a>`;
  document.body.innerHTML = `<div data-testid="cellInnerDiv"><article role="article" data-testid="tweet">
    ${quoteFirst ? quote(photo) + own : own + quote(photo)}${actionBar(heart)}
  </article></div>`;
  return document.querySelector('article')!;
}

function modern(): HTMLElement {
  document.body.innerHTML = `<article>
    <div id="a-author"><a href="/new_user">New</a></div>
    <a id="a-time" href="/new_user/status/333">1h</a>
    <div data-slot="embedded-tweet-frame" data-href="/nq/status/444"></div>
    <div role="group">
      <div data-engagement-action="like"></div>
      <button aria-haspopup="menu" id="other"></button>
      <button class="x-new" data-engagement-action="share" aria-haspopup="menu" id="share"><span class="x-pill"></span></button>
    </div>
  </article>`;
  return document.querySelector('article')!;
}

describe('구버전 UI 선택자', () => {
  it('id·작성자는 인용이 아니라 본문 값', () => {
    for (const quoteFirst of [false, true]) {
      const a = legacy({ quoteFirst });
      expect(getTweetId(a)).toBe('111');
      expect(getTweetAuthor(a)).toBe('main_user');
    }
  });

  it('인용 id는 사진 링크에서 얻고, 사진 없는 인용은 null', () => {
    expect(getQuotedTweet(legacy())).toEqual({ id: '222', screenName: 'quoted_user' });
    expect(getQuotedTweet(legacy({ photo: false }))).toBeNull();
  });

  it('본문과 인용 사진을 섞지 않는다', () => {
    const a = legacy();
    const urls = (scope: 'own' | 'quote') => collectFromDom(a, scope, '1', 'u')!.media.map((m) => m.url);
    expect(urls('own')).toEqual(['https://pbs.twimg.com/media/OWN00001?format=jpg&name=orig']);
    expect(urls('quote')).toEqual(['https://pbs.twimg.com/media/QUOTE001?format=jpg&name=orig']);
  });

  it('like·unlike 액션 바를 찾고 하트 없는 role=group은 제외', () => {
    for (const heart of ['like', 'unlike']) {
      const a = legacy({ heart });
      a.insertAdjacentHTML('afterbegin', '<div role="group" id="player"><button aria-haspopup="menu"></button></div>');
      expect(getActionBar(a)?.getAttribute('aria-label')).toBe('x');
      expect([...a.querySelectorAll(SEL.shareButton)].map((b) => b.id)).toEqual(['share']);
    }
    const none = legacy({ heart: 'other' });
    expect(getActionBar(none)).toBeNull();
    expect(none.querySelector(SEL.shareButton)).toBeNull();
  });

  it('공유 버튼 하나만 고르고, querySelector·closest 모두 동작', () => {
    const a = legacy();
    expect([...document.querySelectorAll(SEL.shareButton)].map((b) => b.id)).toEqual(['share']);
    // 액션 바에서의 querySelector(downloader)는 여기서 확인하지 않는다. happy-dom은 조상 조건을 기준 요소 안에서만 찾는다(브라우저는 문서 전체)
    expect(a.querySelector(SEL.shareButton)?.id).toBe('share');
    expect(a.querySelector('#share svg')!.closest(SEL.shareButton)?.id).toBe('share');
  });
});

// happy-dom은 :is() 안의 조합자와 :has()의 자식 조합자를 잘못 해석해 요소 매칭으로 확인할 수 없다(실제 Chrome에서는 정상).
describe('피드 셀·광고 선택자', () => {
  it('앞뒤로 이어 붙여도 두 UI에 모두 적용되게 :is(…) 하나로 묶는다', () => {
    // 콤마 목록이면 설정을 꺼도 뒤쪽(구버전) 선택자가 항상 적용된다
    for (const selector of [SEL_FEED.cell, SEL_FEED.adCell, SEL_FEED.whoToFollowCell]) {
      expect(selector.startsWith(':is(main ul > li[data-index]')).toBe(true);
      let depth = 0;
      const closedAt = [...selector].findIndex((c) => {
        if (c === '(') depth++;
        else if (c === ')') return --depth === 0;
        return false;
      });
      expect(closedAt).toBe(selector.length - 1);
    }
  });

  it("구버전 팔로우 추천은 뒤에 '더 보기' 링크가 있는 제목·계정 칸만 고른다", () => {
    const more = '[data-testid="cellInnerDiv"] a:is([href="/i/connect_people"]';
    expect(SEL_FEED.whoToFollowCell).toContain(`:has([data-testid="UserCell"]):has(~ ${more}`);
    expect(SEL_FEED.whoToFollowCell).toContain(`:has(h2):has(+ [data-testid="cellInnerDiv"] [data-testid="UserCell"]):has(~ ${more}`);
  });

  it('구버전 광고는 게시물을 바로 감싼 placementTracking으로 고른다', () => {
    expect(SEL_FEED.adCell).toContain(`[data-testid="cellInnerDiv"]:has([data-testid="placementTracking"] > ${LEGACY_TWEET})`);
  });
});

describe('새 UI 선택자', () => {
  it('기존 구조가 그대로 동작하고, data-testid 없는 다른 버튼은 공유로 고르지 않는다', () => {
    const a = modern();
    expect(getTweetId(a)).toBe('333');
    expect(getTweetAuthor(a)).toBe('new_user');
    expect(getQuotedTweet(a)).toEqual({ id: '444', screenName: 'nq' });
    expect(getActionBar(a)).not.toBeNull();
    expect([...a.querySelectorAll(SEL.shareButton)].map((b) => b.id)).toEqual(['share']);
  });
});

describe('adopt', () => {
  const adopted = (article: HTMLElement) => {
    const btn = createDownloadButton({ state: 'idle', onClick: () => {} });
    btn.adopt(article.querySelector<HTMLElement>('#share')!);
    return btn.el;
  };

  it('구버전: 폴백에 y-dl-legacy와 아이콘 색을 더한다', () => {
    const a = legacy();
    a.querySelector<SVGElement>('#share svg')!.style.color = 'rgb(83, 100, 113)';
    const el = adopted(a);
    expect(el.classList.contains('y-dl-legacy')).toBe(true);
    expect(el.classList.contains('y-dl-native')).toBe(false);
    expect(el.classList.contains('x-share')).toBe(false);
    expect(el.style.getPropertyValue('--y-dl-color')).toBe('rgb(83, 100, 113)');
    expect(el.querySelector(':scope > svg')).not.toBeNull();
  });

  it('새 UI: 클래스와 span 알약을 빌린다', () => {
    const el = adopted(modern());
    expect(el.className).toBe('x-new y-dl-btn y-dl-native');
    expect(el.querySelector(':scope > span.x-pill > svg')).not.toBeNull();
  });
});
