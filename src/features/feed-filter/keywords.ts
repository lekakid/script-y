/** 비교용 정규화: NFKC(전각·호환 문자 통일) + 소문자 */
export function normalizeText(s: string): string {
  return s.normalize('NFKC').toLowerCase();
}

/** 설정 문자열을 줄 단위 키워드로 나눈다. trim, 빈 줄 제거, 정규화 기준 중복 제거. 반환값은 정규화된 키워드. */
export function parseKeywords(raw: string): string[] {
  const out = new Set<string>();
  for (const line of raw.split(/\r\n|\r|\n/)) {
    const k = normalizeText(line.trim());
    if (k) out.add(k);
  }
  return [...out];
}

/** 정규화한 text에 부분 일치하는 첫 키워드(keywords는 parseKeywords 결과). 없으면 null. */
export function matchKeyword(text: string, keywords: string[]): string | null {
  if (!keywords.length) return null;
  const t = normalizeText(text);
  for (const k of keywords) if (t.includes(k)) return k;
  return null;
}
