import { describe, expect, it } from 'vitest';
import { isProfileMediaPath, photoUrl, shouldSwitchToPhoto } from '@/features/convenience/media-route';

const u = (s: string): URL => new URL(s, 'https://x.com');

describe('isProfileMediaPath', () => {
  it('프로필 미디어 경로', () => {
    expect(isProfileMediaPath('/jack/media')).toBe(true);
    expect(isProfileMediaPath('/jack/media/')).toBe(true);
  });
  it('그 밖의 경로와 예약 경로 제외', () => {
    expect(isProfileMediaPath('/jack')).toBe(false);
    expect(isProfileMediaPath('/jack/with_replies')).toBe(false);
    expect(isProfileMediaPath('/jack/media/extra')).toBe(false);
    expect(isProfileMediaPath('/i/media')).toBe(false);
    expect(isProfileMediaPath('/settings/media')).toBe(false);
    expect(isProfileMediaPath('/Home/media')).toBe(false);
  });
});

describe('shouldSwitchToPhoto', () => {
  it('첫 로드', () => expect(shouldSwitchToPhoto(u('/jack/media'), null)).toBe(true));
  it('다른 경로에서 진입', () => expect(shouldSwitchToPhoto(u('/jack/media'), u('/jack'))).toBe(true));
  it('같은 경로 안 변경은 건드리지 않음', () => {
    expect(shouldSwitchToPhoto(u('/jack/media'), u('/jack/media?filter=photo'))).toBe(false);
  });
  it('filter가 있으면 제외', () => {
    expect(shouldSwitchToPhoto(u('/jack/media?filter=live'), u('/jack'))).toBe(false);
  });
});

describe('photoUrl', () => {
  it('search·hash 보존', () => {
    expect(photoUrl(u('/jack/media'))).toBe('/jack/media?filter=photo');
    expect(photoUrl(u('/jack/media?a=1#h'))).toBe('/jack/media?a=1&filter=photo#h');
  });
});
