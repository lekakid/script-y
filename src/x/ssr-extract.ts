// 스트림 script 안의 JS 문자열 리터럴 하나. 선형 시간(백트래킹 없음)으로 큰 텍스트도 안전하다.
const STRING_LITERAL_RE = /"((?:[^"\\]|\\.)*)"/g;
const MARKERS = ['media_entities2', 'extended_entities', 'is_blue_verified'];

/** 텍스트에 미디어 키가 들어 있는지 빠르게 확인한다(파싱 없이 includes만). 수집할 script를 거르는 데 쓴다. */
export function hasSsrData(text: string): boolean {
  return MARKERS.some((k) => text.includes(k));
}

/**
 * 스트림 script 텍스트에서 미디어 키가 든 JSON 문자열 리터럴을 찾아 두 번 풀어(리터럴 → 문자열 → 객체) 반환한다.
 * 데이터는 `\"media_entities2\"`처럼 이스케이프된 JSON이 JS 문자열 리터럴로 들어 있다. DOM 없이 테스트 가능한 순수 함수.
 * 파싱에 실패한 리터럴은 조용히 건너뛴다.
 */
export function extractSsrJson(text: string): unknown[] {
  const out: unknown[] = [];
  for (const m of text.matchAll(STRING_LITERAL_RE)) {
    const lit = m[1];
    if (!hasSsrData(lit)) continue;
    try {
      const str = JSON.parse(`"${lit}"`) as unknown;
      if (typeof str === 'string') out.push(JSON.parse(str));
    } catch {
      // 무시
    }
  }
  return out;
}
