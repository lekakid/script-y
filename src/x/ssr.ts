import { unsafeWindow } from '$';
import { bus } from '../core/events';
import { SEL } from './selectors';
import { extractSsrJson } from './ssr-extract';

const FLAG = '__Y_SSR__';

function handle(script: Element): void {
  try {
    const text = script.textContent;
    if (!text) return;
    for (const json of extractSsrJson(text)) {
      bus.emit('x:graphql', { url: location.href, operation: 'ssr', json });
    }
  } catch {
    // 조용히 무시
  }
}

export function installSsrCollector(): void {
  const w = unsafeWindow as unknown as { [FLAG]?: boolean };
  if (w[FLAG]) return;
  w[FLAG] = true;

  // script는 실행 즉시 자기 삭제하므로 노드가 추가되는 순간 텍스트를 읽는다.
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of Array.from(r.addedNodes)) {
        if (n.nodeType !== 1) continue;
        const el = n as Element;
        if (el.matches(SEL.ssrStream)) handle(el);
        else el.querySelectorAll(SEL.ssrStream).forEach(handle);
      }
    }
  }).observe(document, { childList: true, subtree: true });

  document.querySelectorAll(SEL.ssrStream).forEach(handle); // 이미 있는 것
}
