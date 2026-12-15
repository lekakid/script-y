// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { getMediaViewerTweet } from '../src/x/tweet';

describe('getMediaViewerTweet', () => {
  it('photo/video 경로에서 id·screen_name', () => {
    expect(getMediaViewerTweet('/user/status/123/photo/2')).toEqual({ id: '123', screenName: 'user', index: 2 });
    expect(getMediaViewerTweet('/user/status/123/video/1/')).toEqual({ id: '123', screenName: 'user', index: 1 });
  });

  it('그 밖의 경로는 null', () => {
    expect(getMediaViewerTweet('/user/status/123')).toBeNull();
    expect(getMediaViewerTweet('/user/status/123/analytics')).toBeNull();
    expect(getMediaViewerTweet('/home')).toBeNull();
  });
});
