import { describe, expect, it } from 'vitest';
import { extractSsrJson, hasSsrData } from '../src/x/ssr-extract';

/** 가짜 값으로 만든 스트림 script 텍스트: JSON을 문자열로 직렬화(1회)해 JS 리터럴로 한 번 더 감싼다. */
function stream(obj: unknown, before = 'self.$R=self.$R||[];$R[0]("a b");', after = ';$R[1]=1'): string {
  const lit = JSON.stringify(JSON.stringify(obj));
  return `${before}$R[2]=${lit}${after}`;
}

describe('extractSsrJson', () => {
  it('media_entities2가 든 리터럴을 두 번 풀어 객체로 돌려준다', () => {
    const obj = { tweet: { rest_id: '1', note: 'He said "hi"\n', media_entities2: [{ id: 'm' }] } };
    expect(extractSsrJson(stream(obj))).toEqual([obj]);
  });

  it('구 구조 extended_entities도 대상', () => {
    const obj = { legacy: { extended_entities: { media: [] } } };
    expect(extractSsrJson(stream(obj))).toEqual([obj]);
  });

  it('is_blue_verified가 든 리터럴(텍스트 전용 답글 작성자)도 대상', () => {
    const obj = { user: { __typename: 'User', verification: { is_blue_verified: true } } };
    expect(extractSsrJson(stream(obj))).toEqual([obj]);
  });

  it('키가 없는 리터럴, 깨진 리터럴, 빈 텍스트는 무시', () => {
    expect(extractSsrJson(stream({ a: 1 }))).toEqual([]);
    expect(extractSsrJson('x="\\"media_entities2\\" 깨짐"')).toEqual([]);
    expect(extractSsrJson('')).toEqual([]);
  });

  it('리터럴이 여러 개면 모두 반환', () => {
    const a = { media_entities2: 1 };
    const b = { extended_entities: 2 };
    expect(extractSsrJson(stream(a) + ';' + stream(b))).toEqual([a, b]);
  });

  it('큰 텍스트에서도 빠르다', () => {
    const big = 'x'.repeat(2_000_000).replace(/x{50}/g, '"abc\\"def" ');
    const t0 = Date.now();
    extractSsrJson(big);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe('hasSsrData', () => {
  it('미디어 키가 있으면 true, 없으면 false', () => {
    expect(hasSsrData('a "media_entities2" b')).toBe(true);
    expect(hasSsrData('x extended_entities y')).toBe(true);
    expect(hasSsrData('x is_blue_verified y')).toBe(true);
    expect(hasSsrData('아무 것도 없음')).toBe(false);
    expect(hasSsrData('')).toBe(false);
  });
});
