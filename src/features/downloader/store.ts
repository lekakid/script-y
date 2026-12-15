import type { TweetMedia } from './types';

const MAX = 5000;
const map = new Map<string, TweetMedia>();

export const mediaStore = {
  put(t: TweetMedia): void {
    // 재삽입으로 최신 순서 유지, 초과 시 가장 오래된 것부터 제거
    map.delete(t.tweetId);
    map.set(t.tweetId, t);
    while (map.size > MAX) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  },
  get(tweetId: string): TweetMedia | undefined {
    return map.get(tweetId);
  },
};
