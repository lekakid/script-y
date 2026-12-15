import type { ScopedStorage } from '../lib/storage';
import type { Logger } from '../lib/log';
import type { SettingsApi } from './settings';
import type { EventBus, AppEvents } from './events';

export interface FeatureContext {
  id: string;
  storage: ScopedStorage;
  log: Logger;
  events: EventBus<AppEvents>;
  /** 설정 패널에 이 기능의 섹션 항목 등록 */
  settings: SettingsApi;
}

export interface Feature {
  id: string;
  name: string;
  /** 설정 패널 탭 머리에 쓰는 한 줄 설명 */
  description?: string;
  defaultEnabled: boolean;
  /** 없으면 모든 경로 */
  match?: (url: URL) => boolean;
  /** 정리 함수를 반환할 수 있다 */
  setup(ctx: FeatureContext): void | (() => void);
}

export function defineFeature(feature: Feature): Feature {
  return feature;
}
