import samaritanWoff2 from './fonts/NotoSansSamaritan-subset.woff2?inline';

export interface GlyphRange {
  /** unicode-range 표기. 예: 'U+2E00-2E7F' (단일 코드포인트는 'U+2E1D') */
  range: string;
  /** 시작 코드포인트(range에서 파생) */
  start: number;
  /** 끝 코드포인트(포함, range에서 파생) */
  end: number;
  /** @font-face의 local() 이름들(앞이 우선) */
  local: string[];
  /** 설치된 폰트가 없을 때 쓸 내장 woff2 data URL(fonts/README.md 참고) */
  embed?: string;
  note?: string;
}

/** range 문자열 하나에서 start/end를 만들어 어긋남을 막는다 */
export function glyphRange(range: string, local: string[], opts: { note?: string; embed?: string } = {}): GlyphRange {
  const m = /^U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?$/.exec(range);
  if (!m) throw new Error(`잘못된 unicode-range: ${range}`);
  const start = parseInt(m[1], 16);
  const end = m[2] ? parseInt(m[2], 16) : start;
  if (end < start) throw new Error(`범위 끝이 시작보다 작음: ${range}`);
  return { range, start, end, local, ...opts };
}

/** 범위를 추가하려면 이 표에 한 줄만 더하면 된다 */
export const GLYPH_RANGES: GlyphRange[] = [
  glyphRange('U+2E00-2E7F', ['Segoe UI Symbol', 'SegoeUISymbol'], { note: 'Supplemental Punctuation' }),
  // 패밀리 이름("Noto Sans Samaritan")은 local()에 매칭되지 않는다(x.com 실측). 전체 이름·PostScript 이름만 된다.
  // Windows 기본 폰트가 아니라서 설치되지 않은 사용자를 위해 서브셋(OFL)을 내장한다
  glyphRange('U+0800-083F', ['Noto Sans Samaritan Regular', 'NotoSansSamaritan-Regular'], { note: 'Samaritan', embed: samaritanWoff2 }),
];

const hex = (n: number): string => `\\u{${n.toString(16)}}`;

/**
 * 대상 문자 정규식(전역, u 플래그: 코드포인트 기준).
 * run이 true면 연속한 대상 문자를 한 덩어리로 잡는다.
 */
export function buildGlyphRegex(ranges: GlyphRange[], run = false): RegExp {
  if (!ranges.length) return /(?!)/gu;
  const cls = ranges.map((r) => (r.start === r.end ? hex(r.start) : `${hex(r.start)}-${hex(r.end)}`)).join('');
  return new RegExp(run ? `[${cls}]+` : `[${cls}]`, 'gu');
}
