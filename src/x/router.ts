import { unsafeWindow } from '$';
import { bus } from '../core/events';

let started = false;
let prev: URL | null = null;

function check(): void {
  const cur = new URL(location.href);
  if (prev && prev.href === cur.href) return;
  const before = prev;
  prev = cur;
  bus.emit('x:route', { url: cur, prev: before });
}

export function startRouter(): void {
  if (started) return;
  started = true;

  const hist = unsafeWindow.history;
  for (const name of ['pushState', 'replaceState'] as const) {
    const orig = hist[name];
    hist[name] = function (this: History, ...args: Parameters<History['pushState']>) {
      const ret = orig.apply(this, args);
      try {
        check();
      } catch (e) {
        console.error('[Y:router]', e);
      }
      return ret;
    };
  }
  unsafeWindow.addEventListener('popstate', check);

  check(); // 시작 시 1회 발행
}
