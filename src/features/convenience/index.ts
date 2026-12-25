import { defineFeature, type FeatureContext } from '@/core/feature';
import { startFeedDrag } from './feed-drag';
import { startMediaDrag } from './media-drag';
import { startMediaNoDrag } from './media-no-drag';
import { startMediaPhoto } from './media-photo';
import { startShareCopy } from './share-copy';

export default defineFeature({
  id: 'convenience',
  name: '편의 기능',
  description: '링크 복사·미디어 탭 사진 먼저 보기 등 작은 편의 기능',
  defaultEnabled: true,
  setup(ctx) {
    const stops = new Map<string, () => void>();
    const readOn = (key: string): boolean => {
      const v = ctx.storage.get<unknown>(key, true);
      return typeof v === 'boolean' ? v : true;
    };

    const sub = (key: string, label: string, start: (ctx: FeatureContext, initial: boolean) => () => void): void => {
      let first = true;
      const apply = (on: boolean): void => {
        stops.get(key)?.();
        stops.delete(key);
        if (on) stops.set(key, start(ctx, first));
        first = false;
      };
      ctx.settings.toggle({ key, label, default: true, onChange: apply });
      apply(readOn(key));
    };

    sub('shareCopy', '공유 버튼을 우클릭하면 링크 복사', (c) => startShareCopy(c));
    sub('mediaPhotoFirst', '프로필 미디어 탭에서 사진 먼저 보기', (c, initial) => startMediaPhoto(c, { initial }));

    sub('mediaDrag', '미디어를 마우스로 끌어 넘기기', (c) => {
      const stops = [startMediaDrag(c), startFeedDrag(c)];
      return () => stops.forEach((stop) => stop());
    });
    sub('mediaNoDrag', '미디어를 끌 때 복사 막기', (c) => startMediaNoDrag(c, () => stops.has('mediaDrag')));

    return () => {
      for (const stop of stops.values()) stop();
      stops.clear();
    };
  },
});
