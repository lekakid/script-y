import { describe, expect, it } from 'vitest';
import { matchKeyword, normalizeText, parseKeywords } from '@/features/feed-filter/keywords';

describe('parseKeywords', () => {
  it('줄 나누기·trim·빈 줄 제거(CRLF 포함)', () => {
    expect(parseKeywords('  foo \r\n\r\nbar\n   \nbaz')).toEqual(['foo', 'bar', 'baz']);
  });
  it('정규화 기준으로 중복 제거', () => {
    expect(parseKeywords('Foo\nfoo\nＦＯＯ')).toEqual(['foo']);
  });
  it('빈 문자열은 빈 배열', () => {
    expect(parseKeywords('')).toEqual([]);
    expect(parseKeywords('\n \r\n')).toEqual([]);
  });
});

describe('normalizeText', () => {
  it('NFKC와 소문자', () => {
    expect(normalizeText('ＡＢＣ Test')).toBe('abc test');
  });
});

describe('matchKeyword', () => {
  const kws = parseKeywords('Spam\n광고\nＡＢＣ');
  it('대소문자 무시', () => {
    expect(matchKeyword('This is SPAM!', kws)).toBe('spam');
  });
  it('전각 키워드와 반각 본문', () => {
    expect(matchKeyword('xx abc yy', kws)).toBe('abc');
    expect(matchKeyword('ＡＢＣ', parseKeywords('a'))).toBe('a');
  });
  it('한국어 부분 일치', () => {
    expect(matchKeyword('오늘의 광고성 게시물', kws)).toBe('광고');
  });
  it('일치 없음·키워드 없음', () => {
    expect(matchKeyword('hello world', kws)).toBeNull();
    expect(matchKeyword('hello', [])).toBeNull();
  });
  it('여럿이면 키워드 순서상 첫 번째', () => {
    expect(matchKeyword('광고 spam', kws)).toBe('spam');
  });
});
