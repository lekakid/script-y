import { bus } from '../core/events';
import { extractSsrJson, hasSsrData } from './ssr-extract';

// 같은 script를 두 번 처리하지 않기 위한 표시
const seen = new WeakSet<Element>();

function handle(script: Element, mark = true): void {
  if (seen.has(script)) return;
  try {
    if ((script as HTMLScriptElement).src) return; // 외부 script는 데이터가 없다
    const text = script.textContent;
    if (!text || !hasSsrData(text)) return;
    if (mark) seen.add(script);
    for (const json of extractSsrJson(text)) {
      bus.emit('x:graphql', { url: location.href, operation: 'ssr', json });
    }
  } catch {
    // 조용히 무시
  }
}

function handleNode(n: Node): void {
  if (n.nodeType !== 1) return;
  const el = n as Element;
  if (el.localName === 'script') handle(el);
  else el.querySelectorAll('script').forEach((s) => handle(s));
}

/**
 * src 없는 인라인 script를 삭제 시점에 읽어 SSR 데이터를 emit하는 관찰자를 건다(중복 설치 방지는 호출자 몫). 반환값은 관찰 중단 함수(테스트용).
 * unsafeWindow('$')에 의존하지 않아 happy-dom 테스트가 가능하다.
 */
export function observeSsrScripts(): () => void {
  // 큰 script는 파서가 텍스트를 나중에 채우므로 추가 시점엔 일부만 있다.
  // 실행 직후 스스로 삭제되고, 삭제 시점에는 텍스트가 완전하므로 그때 읽는다.
  const mo = new MutationObserver((records) => {
    for (const r of records) r.removedNodes.forEach(handleNode);
  });
  mo.observe(document, { childList: true, subtree: true });

  // 설치 시 이미 문서에 있는 script도 읽는다. 아직 파싱 중이라 텍스트가 일부일 수 있으므로 seen에 표시하지 않아
  // 삭제 시점에 완전한 텍스트로 다시 읽게 한다(중복 emit은 mediaStore.put이 멱등이라 무해).
  document.querySelectorAll('script').forEach((s) => handle(s, false));
  return () => mo.disconnect();
}
