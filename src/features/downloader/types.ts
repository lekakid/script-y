export interface MediaItem {
  type: 'photo' | 'video' | 'gif';
  url: string;
  ext: string;
  width?: number;
  height?: number;
}

export interface TweetMedia {
  tweetId: string;
  screenName: string;
  /** ISO 8601 */
  createdAt: string;
  media: MediaItem[];
}
