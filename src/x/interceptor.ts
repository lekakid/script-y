import { unsafeWindow } from '$';
import { bus } from '../core/events';
import { GRAPHQL_PATH_RE } from './selectors';

const FLAG = '__Y_INTERCEPTOR__';

function resolveUrl(u: string): string {
  try {
    return new URL(u, location.href).href;
  } catch {
    return u;
  }
}

function operationOf(url: string): string | null {
  try {
    return new URL(url).pathname.match(GRAPHQL_PATH_RE)?.[1] ?? null;
  } catch {
    return null;
  }
}

function emitJson(url: string, operation: string, parse: () => unknown): void {
  try {
    const json = parse();
    bus.emit('x:graphql', { url, operation, json });
  } catch {
    // 파싱 실패는 조용히 무시
  }
}

export function installInterceptor(): void {
  const w = unsafeWindow as unknown as typeof globalThis & { [FLAG]?: boolean };
  if (w[FLAG]) return;
  w[FLAG] = true;

  // --- XMLHttpRequest: 페이지 컨텍스트(unsafeWindow)의 프로토타입을 감싼다 ---
  const XHR = w.XMLHttpRequest;
  const urls = new WeakMap<XMLHttpRequest, string>();
  const origOpen = XHR.prototype.open;
  const origSend = XHR.prototype.send;

  XHR.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    try {
      urls.set(this, resolveUrl(String(args[1])));
    } catch {
      /* 무시 */
    }
    return (origOpen as (...a: unknown[]) => void).apply(this, args);
  } as typeof XHR.prototype.open;

  XHR.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const url = urls.get(this);
    const op = url ? operationOf(url) : null;
    if (url && op) {
      this.addEventListener('load', () => {
        emitJson(url, op, () => {
          const type = this.responseType;
          if (type === 'json') return this.response;
          if (type === '' || type === 'text') return JSON.parse(this.responseText);
          throw new Error('unsupported responseType');
        });
      });
    }
    return origSend.call(this, body);
  };

  // --- fetch ---
  const origFetch = w.fetch;
  w.fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const p = origFetch.call(this ?? w, input, init);
    let url = '';
    try {
      url = resolveUrl(
        typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url,
      );
    } catch {
      /* 무시 */
    }
    const op = operationOf(url);
    if (op) {
      p.then((res) => {
        try {
          const clone = res.clone();
          clone
            .json()
            .then((json) => emitJson(url, op, () => json))
            .catch(() => {});
        } catch {
          /* 무시 */
        }
      }).catch(() => {});
    }
    return p;
  } as typeof fetch;
}
