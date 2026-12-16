// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { checkSelectors, detectFrontend, maskXPath, maskXValue } from '../src/x/diagnostics';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('checkSelectors', () => {
  it('함수형 선택자를 펼친다', () => {
    const r = checkSelectors();
    const names = r.map((c) => `${c.group}.${c.name}`);
    expect(names).toContain('SEL.tweet');
    expect(names).toContain('SEL_MEDIA_VIEWER.surface');
    expect(names).toContain('SEL_LAYOUT.navLink(explore)');
    expect(names).toContain('SEL_LAYOUT.actionItem(share)');
    expect(names).toContain('SEL_FEED.cell');
    expect(names).not.toContain('SEL_LAYOUT.navLink');
  });

  it('개수를 세고 DOM이 비면 0이다', () => {
    document.body.innerHTML = '<article></article><article></article>';
    const r = checkSelectors();
    expect(r.find((c) => c.name === 'tweet')!.count).toBe(2);
    expect(r.find((c) => c.name === 'surface')!.count).toBe(0);
  });

  it('잘못된 선택자는 count 0과 error', () => {
    const root = {
      querySelectorAll: () => {
        throw new Error('bad selector');
      },
    } as unknown as ParentNode;
    const r = checkSelectors(root);
    expect(r.every((c) => c.count === 0 && c.error === 'bad selector')).toBe(true);
  });
});

describe('detectFrontend', () => {
  it('unknown', () => {
    expect(detectFrontend().kind).toBe('unknown');
  });
  it('new', () => {
    document.body.innerHTML = '<div data-app-frame></div>';
    const r = detectFrontend();
    expect(r.kind).toBe('new');
    expect(r.signals).toContain('[data-app-frame]');
  });
  it('legacy', () => {
    document.body.innerHTML = '<div id="layers"></div>';
    const r = detectFrontend();
    expect(r.kind).toBe('legacy');
    expect(r.signals).toContain('#layers');
  });
  it('mixed', () => {
    document.body.innerHTML = '<div data-slot="x"></div><div data-testid="swipe-to-dismiss"></div>';
    expect(detectFrontend().kind).toBe('mixed');
  });
});

describe('maskXPath', () => {
  it('사용자·트윗 id를 가린다', () => {
    expect(maskXPath('/alice/status/1234567890/photo/1')).toBe('/{user}/status/{id}/photo/1');
    expect(maskXPath('/alice')).toBe('/{user}');
    expect(maskXPath('/alice/media')).toBe('/{user}/media');
    expect(maskXPath('/alice/media?filter=photo#x')).toBe('/{user}/media');
  });
  it('고정 경로는 그대로', () => {
    expect(maskXPath('/')).toBe('/');
    expect(maskXPath('/home')).toBe('/home');
    expect(maskXPath('/i/grok')).toBe('/i/grok');
    expect(maskXPath('/explore')).toBe('/explore');
    expect(maskXPath('/compose/articles')).toBe('/compose/articles');
    expect(maskXPath('/i/status/1234567890')).toBe('/i/status/{id}');
  });
});

describe('maskXValue', () => {
  it('href·src URL은 경로만 마스킹, 외부는 origin만', () => {
    expect(maskXValue('href', '/alice/status/1234567890')).toBe('/{user}/status/{id}');
    expect(maskXValue('href', 'https://x.com/alice?x=1')).toBe('/{user}');
    expect(maskXValue('src', 'https://pbs.twimg.com/media/abc.jpg')).toBe('https://pbs.twimg.com');
    expect(maskXValue('href', '#icon-verified-premium-color')).toBe('#icon-verified-premium-color');
  });
  it('그 밖의 속성은 그대로', () => {
    expect(maskXValue('role', 'dialog')).toBe('dialog');
  });
});

describe('describeElement + maskXValue', () => {
  it('id의 트윗 id와 예전 UI data-testid의 사용자 이름을 가린다', async () => {
    const { describeElement } = await import('../src/lib/selector-path');
    const a = document.createElement('a');
    a.id = '1234567890123-time';
    a.setAttribute('href', '/someone/status/1234567890123');
    expect(describeElement(a, { maskValue: maskXValue })).toBe('a[id="{id}-time"][href="/{user}/status/{id}"]');
    const d = document.createElement('div');
    d.setAttribute('data-testid', 'UserAvatar-Container-someone');
    d.setAttribute('data-href', 'https://x.com/someone');
    expect(describeElement(d, { maskValue: maskXValue })).toBe(
      'div[data-testid="UserAvatar-Container-{user}"][data-href="/{user}"]',
    );
  });
  it('고정 경로 마디 안의 긴 숫자도 가린다', () => {
    expect(maskXPath('/messages/1234567-7654321')).toBe('/messages/{id}-{id}');
  });
});
