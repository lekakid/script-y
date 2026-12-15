import { describe, expect, it } from 'vitest';
import { parseGraphQL } from '../src/features/downloader/parser';
import photos from './fixtures/photos.json';
import video from './fixtures/video.json';
import gif from './fixtures/gif.json';
import quote from './fixtures/quote.json';
import retweet from './fixtures/retweet.json';
import v2Photos from './fixtures/v2-photos.json';
import v2Video from './fixtures/v2-video.json';
import v2Gif from './fixtures/v2-gif.json';
import v2Retweet from './fixtures/v2-retweet.json';
import v2Quote from './fixtures/v2-quote.json';
import noMedia from './fixtures/no-media.json';

describe('parseGraphQL', () => {
  it('사진 여러 장: ext는 media_url_https 확장자, name=orig', () => {
    const [t] = parseGraphQL(photos);
    expect(t.tweetId).toBe('1001');
    expect(t.screenName).toBe('alice_test');
    expect(t.createdAt).toBe('2025-03-05T14:30:00.000Z');
    expect(t.media).toEqual([
      { type: 'photo', url: 'https://pbs.twimg.com/media/AAA111.jpg?format=jpg&name=orig', ext: 'jpg', width: 1200, height: 800 },
      { type: 'photo', url: 'https://pbs.twimg.com/media/BBB222.png?format=png&name=orig', ext: 'png', width: 640, height: 640 },
    ]);
  });

  it('동영상: TweetWithVisibilityResults 언랩, core.screen_name, 최고 bitrate mp4', () => {
    const r = parseGraphQL(video);
    expect(r).toHaveLength(1);
    expect(r[0].screenName).toBe('bob_test');
    expect(r[0].media[0]).toMatchObject({ type: 'video', ext: 'mp4', url: 'https://video.twimg.com/v/1280x720.mp4' });
  });

  it('GIF: 트윗 core.screen_name도 처리', () => {
    const r = parseGraphQL(gif);
    expect(r[0].screenName).toBe('carol_test');
    expect(r[0].media[0]).toMatchObject({ type: 'gif', ext: 'mp4', url: 'https://video.twimg.com/tweet_video/g.mp4' });
  });

  it('인용 트윗: 미디어는 인용된 트윗 것만 반환', () => {
    const r = parseGraphQL(quote);
    expect(r.map((t) => t.tweetId)).toEqual(['4005']);
    expect(r[0].screenName).toBe('quoted_test');
  });

  it('리트윗: 원본 트윗을 한 번만 반환(중복 제거)', () => {
    const r = parseGraphQL(retweet);
    expect(r.map((t) => t.tweetId)).toEqual(['5006']);
  });

  it('미디어 없는 트윗과 잘못된 입력은 빈 배열', () => {
    expect(parseGraphQL(noMedia)).toEqual([]);
    expect(parseGraphQL(null)).toEqual([]);
    expect(parseGraphQL('x')).toEqual([]);
    expect(parseGraphQL([1, { a: [] }])).toEqual([]);
  });
});

describe('parseGraphQL (신 구조: media_entities2 / details.created_at_ms)', () => {
  it('사진 여러 장, 작성자·시각', () => {
    const [t] = parseGraphQL(v2Photos);
    expect(t).toMatchObject({ tweetId: '7001', screenName: 'fake_alice', createdAt: '2026-12-14T20:48:25.000Z' });
    expect(t.media.map((m) => m.url)).toEqual([
      'https://pbs.twimg.com/media/FAKEaaa.jpg?format=jpg&name=orig',
      'https://pbs.twimg.com/media/FAKEbbb.png?format=png&name=orig',
    ]);
  });
  it('동영상: m3u8 제외, 최고 bitrate mp4', () => {
    const r = parseGraphQL(v2Video);
    expect(r).toHaveLength(1);
    expect(r[0].media[0]).toMatchObject({ type: 'video', ext: 'mp4', url: 'https://video.twimg.com/amplify_video/1/vid/avc1/1280x720/hi.mp4?tag=14' });
  });
  it('GIF(animated_gif)', () => {
    expect(parseGraphQL(v2Gif)[0].media[0]).toMatchObject({ type: 'gif', ext: 'mp4' });
  });
  it('리트윗: 래퍼와 원본 모두 각자 id로 반환', () => {
    const r = parseGraphQL(v2Retweet);
    expect(r.map((t) => [t.tweetId, t.screenName]).sort()).toEqual([['7004', 'fake_rter'], ['7005', 'fake_origin']]);
  });
  it('인용: 미디어 없는 인용 트윗은 빠지고 인용된 트윗만', () => {
    expect(parseGraphQL(v2Quote).map((t) => t.tweetId)).toEqual(['7007']);
  });
});
