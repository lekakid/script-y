// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { hrefIs } from '../src/x/selectors';

describe('hrefIs', () => {
  const matches = (href: string): boolean => {
    const a = document.createElement('a');
    a.setAttribute('href', href);
    return a.matches(`a${hrefIs('/explore')}`);
  };

  it('같은 경로와, 쿼리·하위 경로가 붙은 경로를 잡는다', () => {
    expect(matches('/explore')).toBe(true);
    expect(matches('/explore?src=nav')).toBe(true);
    expect(matches('/explore/tabs/trending')).toBe(true);
  });

  it('이름만 앞이 같은 다른 경로는 잡지 않는다', () => {
    expect(matches('/explorer')).toBe(false);
    expect(matches('/i/explore')).toBe(false);
  });
});
