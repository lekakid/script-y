import type { Feature, FeatureContext } from './feature';
import { bus } from './events';
import { createStorage } from '../lib/storage';
import { createLogger } from '../lib/log';
import { createSettings } from './settings';

const settings = createStorage('features');
const log = createLogger('registry');

export function isFeatureEnabled(feature: Feature): boolean {
  return settings.get<boolean>(`${feature.id}.enabled`, feature.defaultEnabled);
}

/** 저장만 한다. 반영은 새로고침 후. */
export function setFeatureEnabled(id: string, enabled: boolean): void {
  settings.set(`${id}.enabled`, enabled);
}

function createContext(feature: Feature): { ctx: FeatureContext; dispose(): void } {
  const storage = createStorage(feature.id);
  const settingsHandle = createSettings(feature.id, feature.name, storage);
  return {
    ctx: {
      id: feature.id,
      storage,
      log: createLogger(feature.id),
      events: bus,
      settings: settingsHandle.api,
    },
    dispose: settingsHandle.dispose,
  };
}

/** 실행 중인 기능을 정리하는 함수들(정리 함수·설정 섹션 dispose·x:route 구독 해제). replaceFeatures가 쓴다. */
const teardowns: Array<() => void> = [];

export function startFeatures(features: Feature[]): void {
  for (const feature of features) {
    if (!isFeatureEnabled(feature)) continue;

    let active = false;
    let cleanup: void | (() => void);
    let disposeCtx: (() => void) | undefined;

    const start = (): void => {
      if (active) return;
      active = true;
      const { ctx, dispose } = createContext(feature);
      disposeCtx = dispose;
      try {
        cleanup = feature.setup(ctx);
      } catch (e) {
        log.error(`'${feature.id}' setup 실패`, e);
        // 일부만 등록된 설정 섹션이 패널에 남지 않게 정리
        dispose();
        disposeCtx = undefined;
      }
    };
    const stop = (): void => {
      if (!active) return;
      active = false;
      const fn = cleanup;
      cleanup = undefined;
      try {
        if (typeof fn === 'function') fn();
      } catch (e) {
        log.error(`'${feature.id}' 정리 실패`, e);
      }
      disposeCtx?.();
      disposeCtx = undefined;
    };
    const evaluate = (url: URL): void => {
      let matched = true;
      try {
        matched = feature.match ? feature.match(url) : true;
      } catch (e) {
        log.error(`'${feature.id}' match 실패`, e);
        matched = false;
      }
      if (matched) start();
      else stop();
    };

    if (!feature.match) {
      start();
      teardowns.push(stop);
      continue;
    }
    // startRouter가 먼저 호출돼 최초 x:route를 놓칠 수 있으므로 현재 URL로 먼저 판정
    evaluate(new URL(location.href));
    const offRoute = bus.on('x:route', ({ url }) => evaluate(url));
    teardowns.push(() => {
      offRoute();
      stop();
    });
  }
}

/** HMR용: 실행 중인 기능을 모두 정리하고 새 배열로 다시 시작한다. */
export function replaceFeatures(next: Feature[]): void {
  for (const fn of teardowns.splice(0)) {
    try {
      fn();
    } catch (e) {
      log.error('기능 정리 실패', e);
    }
  }
  startFeatures(next);
}
