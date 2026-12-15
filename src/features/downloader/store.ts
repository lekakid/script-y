import type { TweetMedia } from './types';

const MAX = 5000;
// 핫 교체로 모듈이 다시 평가돼도 수집한 캐시를 잃지 않게 hot.data로 넘긴다(운영 빌드에서는 제거됨)
const map: Map<string, TweetMedia> = import.meta.hot
  ? ((import.meta.hot.data.map as Map<string, TweetMedia> | undefined) ??= new Map())
  : new Map();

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
