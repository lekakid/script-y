import { GLYPH_CLASS } from './css';
import { GLYPH_RANGES, buildGlyphRegex } from './ranges';
import { TWEMOJI_CLASS, createEmojiImg, findEmoji, hasEmoji, imagesOfCode } from './twemoji';

const EXCLUDE =
  `input,textarea,select,option,script,style,noscript,iframe,code,pre,kbd,samp,svg,math,[contenteditable]:not([contenteditable="false"]),.${GLYPH_CLASS},img.${TWEMOJI_CLASS}`;

interface GlyphRecord {
  /** 처리 전 원문 */
  original: string;
  /** 원래 노드에 남겨 둔 첫 조각(사이트가 바꿨는지 가려내는 기준) */
  first: string;
  /** 우리가 붙인 노드(span·img와 나머지 텍스트) */
  added: Node[];
}

const testRe = buildGlyphRegex(GLYPH_RANGES);
const runRe = buildGlyphRegex(GLYPH_RANGES, true);

/** 이모지를 Twemoji 이미지로 바꿀지(꺼면 이모지 조각을 만들지 않는다) */
let emojiEnabled = true;

export function setEmojiEnabled(on: boolean): void {
  emojiEnabled = on;
}

const records = new WeakMap<Text, GlyphRecord>();
/** 이모지 img → 그 img를 만든 원래 텍스트 노드(이미지 로딩 실패 시 되돌릴 대상) */
const origins = new WeakMap<HTMLImageElement, Text>();
/** WeakMap은 순회할 수 없어 별도로 쥔다(sweep·restoreAll용) */
const live = new Set<Text>();
/** 우리가 붙인 텍스트 노드(span 안 포함) — 다시 처리하지 않는다 */
const ours = new WeakSet<Node>();

function hasGlyph(s: string): boolean {
  testRe.lastIndex = 0;
  return testRe.test(s);
}

/** 처리할 거리가 있는지(이모지가 켜져 있으면 이모지도 본다) */
function needsWork(s: string): boolean {
  return hasGlyph(s) || (emojiEnabled && hasEmoji(s));
}

function isExcluded(node: Node): boolean {
  const el = node.parentElement;
  if (!el) return true;
  if (el.isContentEditable) return true;
  return el.closest(EXCLUDE) !== null;
}

function dropAdded(rec: GlyphRecord): void {
  for (const n of rec.added) n.parentNode?.removeChild(n);
  rec.added = [];
}

type Part = { kind: 'text' | 'glyph'; text: string } | { kind: 'emoji'; text: string; code: string };

/** 특수 문자 덩어리를 기준으로 나눈다(이모지가 아닌 구간에만 쓴다) */
function splitGlyph(text: string, out: Part[]): void {
  let last = 0;
  runRe.lastIndex = 0;
  for (const m of text.matchAll(runRe)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ kind: 'text', text: text.slice(last, i) });
    out.push({ kind: 'glyph', text: m[0] });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
}

/**
 * 이모지 → 특수 문자 순으로 나눈다. 이모지를 먼저 잡고 남은 구간에서만 특수 문자를 찾으므로
 * 두 범위가 겹쳐도 이모지가 이긴다. missing 코드의 이모지는 findEmoji가 빼서 그냥 글자로 남는다.
 */
function split(text: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  if (emojiEnabled) {
    for (const m of findEmoji(text)) {
      if (m.index > last) splitGlyph(text.slice(last, m.index), out);
      out.push({ kind: 'emoji', text: m.raw, code: m.code });
      last = m.index + m.raw.length;
    }
  }
  if (last < text.length) splitGlyph(text.slice(last), out);
  return out;
}

/** 텍스트 노드 하나를 처리한다 */
export function processText(node: Text): void {
  if (ours.has(node)) return;
  const rec = records.get(node);
  if (rec) {
    if (!node.isConnected || !node.parentNode) {
      dropAdded(rec);
      records.delete(node);
      live.delete(node);
      return;
    }
    // 사이트가 바꾸지 않았고 붙인 노드도 온전하면 그대로 둔다
    if (node.nodeValue === rec.first && rec.added.every((n) => n.parentNode === node.parentNode)) return;
    dropAdded(rec);
    records.delete(node);
    live.delete(node);
  }
  if (!node.isConnected || isExcluded(node)) return;
  const value = node.nodeValue ?? '';
  if (!needsWork(value)) return;

  const parts = split(value);
  // 이모지가 모두 missing이라 특수 문자도 없으면 바꿀 것이 없다
  if (parts.every((p) => p.kind === 'text')) return;
  const parent = node.parentNode!;
  const ref = node.nextSibling;
  const first = parts[0].kind === 'text' ? parts[0].text : '';
  const rest = parts[0].kind === 'text' ? parts.slice(1) : parts;
  const added: Node[] = [];
  for (const p of rest) {
    let n: Node;
    if (p.kind === 'emoji') {
      const img = createEmojiImg(p.text, p.code);
      origins.set(img, node);
      n = img;
    } else if (p.kind === 'glyph') {
      const span = document.createElement('span');
      span.className = GLYPH_CLASS;
      const t = document.createTextNode(p.text);
      ours.add(t);
      span.appendChild(t);
      n = span;
    } else {
      const t = document.createTextNode(p.text);
      ours.add(t);
      n = t;
    }
    parent.insertBefore(n, ref);
    added.push(n);
  }
  node.nodeValue = first;
  records.set(node, { original: value, first, added });
  live.add(node);
}

/** 노드(텍스트 또는 요소 서브트리)를 처리한다 */
export function processTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    processText(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (!needsWork(el.textContent ?? '')) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n as Text);
  for (const t of texts) processText(t);
}

/** 문서에서 떨어진 원래 노드의 기록과 붙인 노드를 정리한다 */
export function sweep(): void {
  for (const node of [...live]) {
    if (node.isConnected) continue;
    const rec = records.get(node);
    if (rec) dropAdded(rec);
    records.delete(node);
    live.delete(node);
  }
}

/** 모든 처리를 되돌려 원문 그대로 만든다 */
export function restoreAll(): void {
  for (const node of [...live]) {
    const rec = records.get(node);
    if (rec) {
      dropAdded(rec);
      node.nodeValue = rec.original;
    }
    records.delete(node);
  }
  live.clear();
}

/** 이모지 이미지를 받지 못한 코드: 그 img를 만든 원래 노드를 되돌려 다시 처리한다(그 코드는 이제 글자로 남는다) */
export function handleUnavailable(code: string): void {
  const nodes = new Set<Text>();
  for (const img of imagesOfCode(code)) {
    const t = origins.get(img);
    if (t) nodes.add(t);
  }
  for (const node of nodes) {
    const rec = records.get(node);
    // 사이트가 이미 값을 바꿨다면 건드리지 않는다(변경 감시가 다시 처리한다)
    if (!rec || node.nodeValue !== rec.first) continue;
    dropAdded(rec);
    node.nodeValue = rec.original;
    records.delete(node);
    live.delete(node);
    processText(node);
  }
}
