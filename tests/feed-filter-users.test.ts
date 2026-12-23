import { describe, expect, it } from 'vitest';
import { parseUsers, UserStore } from '@/features/feed-filter/users';

const user = (name: string, extra: Record<string, unknown> = {}) => ({
  __typename: 'User',
  core: { name: 'n', screen_name: name },
  rest_id: '1',
  ...extra,
});

describe('parseUsers', () => {
  it('깊은 곳의 User 노드에서 정보를 뽑고 키는 소문자', () => {
    const json = {
      data: {
        tweet_results: {
          result: {
            core: {
              user_results: {
                result: user('ReiRuka87', {
                  relationship_counts: { followers: 162562, following: 265 },
                  relationship_perspectives: { blocking: false, following: true },
                  verification: { is_blue_verified: false },
                }),
              },
            },
          },
        },
      },
    };
    expect(parseUsers(json).get('reiruka87')).toEqual({ blue: false, type: null, followers: 162562, following: true });
  });

  it('기업 계정은 type을 담는다', () => {
    const m = parseUsers([user('corp', { verification: { is_blue_verified: true, verified_type: 'Business' } })]);
    expect(m.get('corp')).toMatchObject({ blue: true, type: 'Business', followers: null, following: false });
  });

  it('구버전 UI 프로필 응답의 정부 계정', () => {
    const m = parseUsers([
      user('gov', { relationship_counts: { followers: 111697880, following: 53 }, verification: { verified: false, verified_type: 'Government' } }),
    ]);
    expect(m.get('gov')).toMatchObject({ type: 'Government', followers: 111697880 });
  });

  it('relationship_counts가 없으면 followers null', () => {
    const m = parseUsers({ media_entities2: [{ source_user_results: { result: user('a', { verification: { is_blue_verified: true } }) } }] });
    expect(m.get('a')).toEqual({ blue: true, type: null, followers: null, following: false });
  });

  it('User가 아니거나 screen_name이 없으면 무시', () => {
    expect(parseUsers({ __typename: 'Tweet', core: { screen_name: 'x' } }).size).toBe(0);
    expect(parseUsers({ __typename: 'User', core: {} }).size).toBe(0);
    expect(parseUsers(null).size).toBe(0);
  });
});

describe('UserStore', () => {
  it('followers가 null인 새 정보는 기존 followers를 덮지 않는다', () => {
    const s = new UserStore();
    s.ingest(user('a', { relationship_counts: { followers: 500 }, verification: { is_blue_verified: true } }));
    s.ingest(user('a', { verification: { is_blue_verified: true } }));
    expect(s.get('A')?.followers).toBe(500);
    s.ingest(user('a', { relationship_counts: { followers: 700 } }));
    expect(s.get('a')?.followers).toBe(700);
  });

  it('verification·perspectives가 없는 새 정보는 기존 값을 보존', () => {
    const s = new UserStore();
    s.ingest(user('a', { verification: { is_blue_verified: true }, relationship_perspectives: { following: true } }));
    s.ingest(user('a'));
    expect(s.get('a')).toMatchObject({ blue: true, following: true });
    s.ingest(user('a', { relationship_perspectives: { following: false } }));
    expect(s.get('a')?.following).toBe(false);
  });

  it('상한을 넘으면 오래된 것부터 제거', () => {
    const s = new UserStore(3);
    for (const n of ['a', 'b', 'c']) s.ingest(user(n));
    s.ingest(user('a')); // a를 최근으로
    s.ingest(user('d'));
    expect(s.size).toBe(3);
    expect(s.get('b')).toBeUndefined();
    expect(s.get('a')).toBeDefined();
    expect(s.get('d')).toBeDefined();
  });
});
