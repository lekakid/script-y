import type { GlyphRange } from './ranges';
import { TWEMOJI_CLASS } from './twemoji';

export const GLYPH_CLASS = 'y-gf';
export const GLYPH_FAMILY = 'Y Glyph Fallback';

/**
 * 범위마다 @font-face 하나(같은 패밀리 이름에 unicode-range로 나뉨) + 클래스 규칙. 굵기·기울임은 상속값 그대로.
 * src는 설치된 폰트(local)를 먼저 찾고, 내장 폰트(embed)는 마지막에 둔다
 */
export function buildGlyphCss(ranges: GlyphRange[]): string {
  const faces = ranges.map((r) => {
    const srcs = r.local.map((n) => `local("${n.replace(/"/g, '\\"')}")`);
    if (r.embed) srcs.push(`url("${r.embed}") format("woff2")`);
    const src = srcs.join(',');
    return `@font-face{font-family:"${GLYPH_FAMILY}";src:${src};unicode-range:${r.range}}`;
  });
  return `${faces.join('')}.${GLYPH_CLASS}{font-family:"${GLYPH_FAMILY}" !important}`;
}

/** Twemoji img 규칙(사이트 스타일에 밀리지 않게 !important) */
export function buildEmojiCss(): string {
  return `img.${TWEMOJI_CLASS}{height:1em !important;width:1em !important;max-height:1em !important;max-width:1em !important;min-height:0 !important;min-width:0 !important;margin:0 .05em 0 .1em !important;vertical-align:-0.1em !important;display:inline !important;background:none !important;border:0 !important;padding:0 !important;box-shadow:none !important}`;
}

/** 특수 문자 + 이모지 CSS 전체 */
export function buildCss(ranges: GlyphRange[]): string {
  return buildGlyphCss(ranges) + buildEmojiCss();
}
