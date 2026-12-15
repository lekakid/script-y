// dev(HMR) 전용 선행 버퍼 계약.
//
// 개발 서버 모드에서는 본체가 <script type="module">로 비동기 로드되므로 document-start 시점을 놓친다.
// 그래서 하네스(tools/browser/preload.js)가 본체보다 먼저 동기로 실행돼, 그동안의 GraphQL 응답과
// SSR 데이터 script(삭제 시점의 완전한 텍스트)를 window.__yEarly에 모아 둔다. 본체는 기능 구독을 건 뒤 drainEarlyBuffer()로 재생한다.
// 운영 빌드(Tampermonkey)에서는 __yEarly가 없으므로 아무 일도 하지 않는다.

import { bus } from '../core/events';
import { GRAPHQL_PATH_RE } from './selectors';
import { extractSsrJson } from './ssr-extract';

/** 선행 스크립트가 기록한 GraphQL 응답 하나 */
export interface EarlyGraphql {
  /** 절대 URL (경로에 `/graphql/`이 들어간 요청만 기록) */
  url: string;
  /** 응답 본문 원문 텍스트 (JSON 파싱 전) */
  body: string;
}

export interface EarlyBuffer {
  /** 도착 순서대로 */
  graphql: EarlyGraphql[];
  /** 삭제 시점에 수집한, 미디어 키(media_entities2·extended_entities)가 든 인라인 script의 textContent. 발견 순서대로 */
  ssr: string[];
  /** 본체가 넘겨받으면 true. 선행 스크립트는 이 값이 true면 더 이상 기록하지 않는다. */
  claimed: boolean;
  /**
   * 넘겨받을 때 본체가 등록한다. 넘겨받기 전에 시작돼 넘겨받은 뒤에 도착한 GraphQL 응답(본체 가로채기가 보지 못한 요청)을
   * 선행 스크립트가 버리지 않고 이 함수로 넘긴다. 재생과 같은 방식으로 x:graphql을 발행한다.
   */
  late?: (url: string, body: string) => void;
}

declare global {
  interface Window {
    __yEarly?: EarlyBuffer;
  }
}

/** GraphQL 응답 원문 하나를 x:graphql로 발행한다(operation을 못 뽑거나 JSON이 아니면 무시) */
function emitGraphql(url: string, body: string): void {
  try {
    const operation = GRAPHQL_PATH_RE.exec(url)?.[1];
    if (!operation) return;
    bus.emit('x:graphql', { url, operation, json: JSON.parse(body) as unknown });
  } catch {
    // JSON이 아니면 무시
  }
}

/**
 * 선행 버퍼를 넘겨받아(claimed = true) 쌓인 항목을 bus.emit('x:graphql')으로 재생하고 비운다.
 * - graphql: GRAPHQL_PATH_RE로 operation을 뽑을 수 있는 것만, body를 JSON.parse해서 emit (실패는 무시)
 * - ssr: extractSsrJson(text)의 각 결과를 { url: location.href, operation: 'ssr', json }으로 emit
 * - 넘겨받은 뒤에 도착한 GraphQL 응답은 buf.late(= 같은 방식의 emit)로 이어서 받는다
 * main.ts에서 startFeatures() 직후에 호출한다. 버퍼가 없거나 이미 claimed면 아무것도 하지 않는다.
 */
export function drainEarlyBuffer(): void {
  const buf = window.__yEarly;
  if (!buf || buf.claimed) return;
  // 먼저 넘겨받아 선행 스크립트의 추가 기록을 막고, 지금까지 쌓인 것만 비워 재생한다
  buf.claimed = true;
  const graphql = buf.graphql.splice(0);
  const ssr = buf.ssr.splice(0);
  buf.late = emitGraphql;

  for (const { url, body } of graphql) emitGraphql(url, body);
  for (const text of ssr) {
    try {
      for (const json of extractSsrJson(text)) {
        bus.emit('x:graphql', { url: location.href, operation: 'ssr', json });
      }
    } catch {
      // 무시
    }
  }
}
