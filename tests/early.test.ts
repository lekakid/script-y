// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bus, type AppEvents } from '../src/core/events';
import { drainEarlyBuffer, type EarlyBuffer } from '../src/x/early';

type G = AppEvents['x:graphql'];

function ssrText(obj: unknown): string {
  return `$R[2]=${JSON.stringify(JSON.stringify(obj))};`;
}

describe('drainEarlyBuffer', () => {
  let got: G[];
  let off: () => void;
  beforeEach(() => {
    got = [];
    off = bus.on('x:graphql', (p) => got.push(p));
  });
  afterEach(() => {
    off();
    delete window.__yEarly;
  });

  it('버퍼가 없으면 아무 일도 하지 않는다', () => {
    drainEarlyBuffer();
    expect(got).toEqual([]);
  });

  it('claimed를 true로 하고 graphql·ssr을 순서대로 재생한 뒤 배열을 비운다', () => {
    const data = { media_entities2: [1] };
    const buf: EarlyBuffer = {
      graphql: [
        { url: 'https://api.x.com/graphql/abc/TweetDetail', body: '{"a":1}' },
        { url: 'https://api.x.com/graphql/abc/Broken', body: 'not json' },
        { url: 'https://x.com/other/path', body: '{"b":2}' },
      ],
      ssr: [ssrText(data), 'nothing here'],
      claimed: false,
    };
    window.__yEarly = buf;
    drainEarlyBuffer();
    expect(buf.claimed).toBe(true);
    expect(buf.graphql).toEqual([]);
    expect(buf.ssr).toEqual([]);
    expect(got).toEqual([
      { url: 'https://api.x.com/graphql/abc/TweetDetail', operation: 'TweetDetail', json: { a: 1 } },
      { url: location.href, operation: 'ssr', json: data },
    ]);
  });

  it('이미 claimed면 재생하지 않는다', () => {
    window.__yEarly = {
      graphql: [{ url: 'https://api.x.com/graphql/abc/Op', body: '{}' }],
      ssr: [],
      claimed: true,
    };
    drainEarlyBuffer();
    expect(got).toEqual([]);
  });

  it('넘겨받은 뒤 도착한 응답은 late로 이어서 발행한다', () => {
    const buf: EarlyBuffer = { graphql: [], ssr: [], claimed: false };
    window.__yEarly = buf;
    drainEarlyBuffer();
    expect(typeof buf.late).toBe('function');
    buf.late?.('https://api.x.com/graphql/abc/HomeLatestTimelineQuery', '{"c":3}');
    buf.late?.('https://api.x.com/graphql/abc/Broken', 'not json');
    expect(got).toEqual([{ url: 'https://api.x.com/graphql/abc/HomeLatestTimelineQuery', operation: 'HomeLatestTimelineQuery', json: { c: 3 } }]);
  });
});
