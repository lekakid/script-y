import { unsafeWindow } from '$';
import { observeSsrScripts } from './ssr-observe';

const FLAG = '__Y_SSR__';

export function installSsrCollector(): void {
  const w = unsafeWindow as unknown as { [FLAG]?: boolean };
  if (w[FLAG]) return;
  w[FLAG] = true;
  observeSsrScripts();
}
