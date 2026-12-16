import { describe, expect, it } from 'vitest';
import { TweetStore, parseTweets } from '@/features/feed-filter/tweets';

const tw = (id: string, extra: Record<string, unknown> = {}) => ({ __typename: 'Tweet', rest_id: id, ...extra });

describe('parseTweets', () => {
  it('details.full_text', () => {
    const m = parseTweets({ a: [tw('1', { details: { full_text: '새 구조' } })] });
    expect(m.get('1')).toEqual({ text: '새 구조', quotedId: null });
  });
  it('legacy.full_text 폴백', () => {
    const m = parseTweets(tw('2', { legacy: { full_text: '구 구조' } }));
    expect(m.get('2')?.text).toBe('구 구조');
  });
  it('details가 있으면 legacy보다 우선', () => {
    const m = parseTweets(tw('2', { details: { full_text: 'new' }, legacy: { full_text: 'old' } }));
    expect(m.get('2')?.text).toBe('new');
  });
  it('note_tweet 본문이 우선', () => {
    const m = parseTweets(
      tw('3', {
        details: { full_text: '잘린…' },
        note_tweet: { note_tweet_results: { result: { text: '긴 글 전체' } } },
      }),
    );
    expect(m.get('3')?.text).toBe('긴 글 전체');
  });
  it('재게시 중첩 노드를 함께 수집', () => {
    const m = parseTweets(
      tw('10', {
        details: { full_text: 'RT @u: 잘…' },
        legacy: { retweeted_status_results: { result: tw('11', { details: { full_text: '원문 전체' } }) } },
      }),
    );
    expect(m.get('10')?.text).toBe('RT @u: 잘…');
    expect(m.get('11')?.text).toBe('원문 전체');
  });
  it('quotedId', () => {
    const m = parseTweets(
      tw('20', {
        details: { full_text: '인용함' },
        quoted_tweet_results: { result: tw('21', { details: { full_text: '인용됨' } }) },
      }),
    );
    expect(m.get('20')?.quotedId).toBe('21');
    expect(m.get('21')?.text).toBe('인용됨');
  });
  it('TweetWithVisibilityResults 안의 Tweet', () => {
    const m = parseTweets({
      result: { __typename: 'TweetWithVisibilityResults', tweet: tw('30', { details: { full_text: '가려짐' } }) },
    });
    expect(m.get('30')?.text).toBe('가려짐');
  });
  it('인용이 TweetWithVisibilityResults여도 quotedId', () => {
    const m = parseTweets(
      tw('31', {
        details: { full_text: 'q' },
        quoted_tweet_results: { result: { __typename: 'TweetWithVisibilityResults', tweet: tw('32') } },
      }),
    );
    expect(m.get('31')?.quotedId).toBe('32');
  });
  it('본문이 없거나 id가 숫자가 아닌 노드는 제외', () => {
    const m = parseTweets([tw('40'), tw('abc', { details: { full_text: 'x' } }), { __typename: 'User', rest_id: '5' }]);
    expect(m.size).toBe(0);
  });
});

describe('TweetStore', () => {
  it('본문 없는 노드는 기존 값을 덮지 않음', () => {
    const s = new TweetStore();
    s.ingest(tw('1', { details: { full_text: '원래' } }));
    s.ingest(tw('1'));
    expect(s.get('1')?.text).toBe('원래');
  });
  it('새 본문은 덮어씀', () => {
    const s = new TweetStore();
    s.ingest(tw('1', { details: { full_text: 'a' } }));
    s.ingest(tw('1', { details: { full_text: 'b' } }));
    expect(s.get('1')?.text).toBe('b');
    expect(s.size).toBe(1);
  });
  it('최대 개수를 넘으면 오래된 것부터 제거', () => {
    const s = new TweetStore(3);
    for (const id of ['1', '2', '3', '4']) s.ingest(tw(id, { details: { full_text: id } }));
    expect(s.size).toBe(3);
    expect(s.get('1')).toBeUndefined();
    expect(s.get('4')?.text).toBe('4');
  });
  it('clear', () => {
    const s = new TweetStore();
    s.ingest(tw('1', { details: { full_text: 'a' } }));
    s.clear();
    expect(s.size).toBe(0);
  });
});
