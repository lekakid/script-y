export interface AppEvents {
  'x:graphql': { url: string; operation: string; json: unknown };
  'x:tweet': { article: HTMLElement; tweetId: string };
  'x:route': { url: URL; prev: URL | null };
  /** 설정 패널 열기 요청(기능이 ui 모듈을 직접 부르지 않기 위함). featureId가 있으면 그 기능 탭을 연다. main.ts가 처리 */
  'ui:open-settings': { featureId?: string };
}

export class EventBus<E> {
  private listeners = new Map<keyof E, Set<(payload: never) => void>>();

  /** 리스너 등록. 해제 함수를 반환한다. */
  on<K extends keyof E>(type: K, fn: (payload: E[K]) => void): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    const handler = fn as (payload: never) => void;
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }

  /** 이벤트 발행. 리스너 예외는 잡아서 console.error로 남긴다. */
  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        (fn as (payload: E[K]) => void)(payload);
      } catch (e) {
        console.error(`[Y:events] '${String(type)}' 리스너 오류`, e);
      }
    }
  }
}

export const bus = new EventBus<AppEvents>();
