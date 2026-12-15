import { GM_getValue, GM_setValue } from '$';

export interface ScopedStorage {
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
}

export function createStorage(namespace: string): ScopedStorage {
  return {
    get<T>(key: string, fallback: T): T {
      return GM_getValue<T>(`${namespace}.${key}`, fallback);
    },
    set<T>(key: string, value: T): void {
      GM_setValue(`${namespace}.${key}`, value);
    },
  };
}
