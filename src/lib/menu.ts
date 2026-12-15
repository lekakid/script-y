import { GM_registerMenuCommand } from '$';

export interface MenuApi {
  register(label: string, fn: () => void): void;
}

export function createMenu(scope: string): MenuApi {
  return {
    register(label, fn) {
      GM_registerMenuCommand(`[${scope}] ${label}`, fn);
    },
  };
}
