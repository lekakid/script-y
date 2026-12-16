/**
 * 요소를 선택자 모양의 짧은 문자열로 설명한다(사이트 무관).
 * 제보용이라 텍스트 내용·사용자 문구가 새지 않도록 값을 싣는 속성을 제한한다.
 */

export interface DescribeOptions {
  /** 속성 값을 출력 전에 바꾼다(마스킹). null이면 그 속성은 이름만 `[name]`으로 출력 */
  maskValue?: (attr: string, value: string) => string | null;
  /** 클래스는 앞에서 이만큼만(기본 4) */
  maxClasses?: number;
}

/** 값을 그대로 싣는 속성 */
const VALUE_ATTRS = ['role', 'data-testid', 'data-slot', 'aria-modal', 'type'] as const;
/** 값이 있으면 maskValue를 거쳐 싣는 속성(maskValue가 없으면 이름만) */
const URL_ATTRS = ['href', 'data-href', 'src'] as const;
/** 이름만 싣는 속성 접두 */
const NAME_ONLY = /^(data-|aria-)/;

function escapeIdent(s: string): string {
  const css = (globalThis as { CSS?: { escape?: (v: string) => string } }).CSS;
  if (css?.escape) return css.escape(s);
  return s.replace(/[^a-zA-Z0-9_ -￿-]/g, (c) => `\\${c}`);
}

function quote(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function describeElement(el: Element, opts: DescribeOptions = {}): string {
  const { maskValue, maxClasses = 4 } = opts;
  let out = el.tagName.toLowerCase();
  // id·값 속성도 maskValue를 거친다(id에 트윗 id, data-testid에 사용자 이름이 들어가는 경우가 있다)
  const mask = (name: string, v: string): string | null => (maskValue ? maskValue(name, v) : v);
  if (el.id) {
    const v = mask('id', el.id);
    // 바뀐 id는 '{id}' 같은 자리표시가 이스케이프로 읽기 어려워지지 않게 속성 형태로 쓴다
    out += v === null ? '[id]' : v === el.id ? `#${escapeIdent(v)}` : `[id=${quote(v)}]`;
  }
  const classes = [...el.classList].slice(0, maxClasses);
  for (const c of classes) out += `.${escapeIdent(c)}`;

  const valued = new Set<string>(VALUE_ATTRS);
  for (const name of VALUE_ATTRS) {
    const v = el.getAttribute(name);
    if (v === null) continue;
    const masked = mask(name, v);
    out += masked === null ? `[${name}]` : `[${name}=${quote(masked)}]`;
  }
  for (const name of URL_ATTRS) {
    const v = el.getAttribute(name);
    if (v === null) continue;
    valued.add(name);
    const masked = v && maskValue ? maskValue(name, v) : null;
    out += masked !== null ? `[${name}=${quote(masked)}]` : `[${name}]`;
  }
  for (const attr of [...el.attributes]) {
    const name = attr.name;
    if (valued.has(name) || name === 'id' || name === 'class') continue;
    if (!NAME_ONLY.test(name)) continue;
    out += `[${name}]`;
  }

  const parent = el.parentElement;
  if (parent) {
    let same = 0;
    let index = 0;
    for (const sib of parent.children) {
      if (sib.tagName === el.tagName) {
        same++;
        if (sib === el) index = same;
      }
    }
    if (same >= 2) out += `:nth-of-type(${index})`;
  }
  return out;
}

/** html부터 el까지의 마디 배열(shadow root 경계를 만나면 host로 건너가고, shadow 안쪽 첫 마디 앞에 '::shadow ' 표시) */
export function ancestorPath(el: Element, opts?: DescribeOptions): string[] {
  const nodes: string[] = [];
  let cur: Element | null = el;
  while (cur) {
    const text = describeElement(cur, opts);
    if (cur.parentElement) {
      nodes.push(text);
      cur = cur.parentElement;
      continue;
    }
    // 최상단: shadow root 안쪽 첫 마디면 host로 건너가고 이 마디에 표시한다
    const root = cur.getRootNode();
    if (root instanceof ShadowRoot) {
      nodes.push(`::shadow ${text}`);
      cur = root.host;
    } else {
      nodes.push(text);
      cur = null;
    }
  }
  return nodes.reverse();
}

function isHidden(el: Element): boolean {
  try {
    if (getComputedStyle(el).display === 'none') return true;
    const r = el.getBoundingClientRect();
    return r.width === 0 && r.height === 0;
  } catch {
    return false;
  }
}

/** el 아래 자식 요약. depth 단계, 단계마다 형제 최대 maxPerLevel개(넘으면 '… +N'), 줄마다 2칸 들여쓰기 */
export function childSummary(
  el: Element,
  opts: DescribeOptions & { depth?: number; maxPerLevel?: number } = {},
): string[] {
  const { depth = 2, maxPerLevel = 8 } = opts;
  const lines: string[] = [];
  const walk = (parent: Element, level: number): void => {
    if (level > depth) return;
    const kids = [...parent.children];
    const indent = '  '.repeat(level - 1);
    for (const kid of kids.slice(0, maxPerLevel)) {
      lines.push(`${indent}${describeElement(kid, opts)}${isHidden(kid) ? ' (hidden)' : ''}`);
      walk(kid, level + 1);
    }
    if (kids.length > maxPerLevel) lines.push(`${indent}… +${kids.length - maxPerLevel}`);
  };
  walk(el, 1);
  return lines;
}

/** (x, y) 지점에 겹친 요소들을 위→아래로 describeElement. skip(el)이 true인 요소는 뺀다 */
export function layerStack(
  x: number,
  y: number,
  opts: DescribeOptions & { skip?: (el: Element) => boolean; limit?: number } = {},
): string[] {
  const { skip, limit = 8 } = opts;
  if (typeof document.elementsFromPoint !== 'function') return [];
  let list: Element[];
  try {
    list = document.elementsFromPoint(x, y);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of list) {
    if (skip?.(e)) continue;
    out.push(describeElement(e, opts));
    if (out.length >= limit) break;
  }
  return out;
}
