import { addStyle } from '../lib/style';
import { getActionBar } from '../x/tweet';

const ATTR_ID = 'data-y-slot';
const ATTR_ORDER = 'data-y-order';

interface Slot {
  id: string;
  wrap: HTMLElement;
  order: number;
}

interface ArticleSlots {
  slots: Map<string, Slot>;
  observer: MutationObserver;
}

/** article별 등록 슬롯. X(React)가 액션 바를 다시 그리며 우리 래퍼를 지우면 복구하기 위해 보관한다. */
const registry = new WeakMap<HTMLElement, ArticleSlots>();
/** removeActionButtons가 순회할 수 있게 슬롯이 있는 article을 따로 추적(약한 참조 아님: 슬롯이 비면 제거) */
const tracked = new Set<HTMLElement>();

let styleEl: HTMLStyleElement | null = null;
/** 우리 슬롯 묶음의 첫 슬롯 앞에 세로 구분선을 그려 X 기본 액션과 나눈다. 글자색 기반이라 테마를 따라간다. */
function ensureStyle(): void {
  if (styleEl?.isConnected) return;
  styleEl = addStyle(`
:not([${ATTR_ID}]) + [${ATTR_ID}]::before{content:"";align-self:center;width:1px;height:20px;margin:0 1px;background:currentColor;opacity:.2;pointer-events:none}
`);
}

function place(bar: HTMLElement, slot: Slot): void {
  const next = Array.from(bar.querySelectorAll<HTMLElement>(`:scope > [${ATTR_ORDER}]`)).find(
    (el) => el !== slot.wrap && Number(el.getAttribute(ATTR_ORDER)) > slot.order,
  );
  bar.insertBefore(slot.wrap, next ?? null);
}

function restore(article: HTMLElement): void {
  const slots = registry.get(article)?.slots;
  if (!slots) return;
  const bar = getActionBar(article);
  if (!bar) return;
  for (const slot of slots.values()) {
    if (slot.wrap.parentElement !== bar) place(bar, slot);
  }
}

function watch(article: HTMLElement): MutationObserver {
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      restore(article);
    });
  });
  observer.observe(article, { childList: true, subtree: true });
  return observer;
}

/** 문서에서 떨어진 article의 추적·감시를 정리한다(가상 스크롤로 article이 계속 교체되므로). */
function pruneDetached(): void {
  for (const a of [...tracked]) {
    if (a.isConnected) continue;
    registry.get(a)?.observer.disconnect();
    registry.delete(a);
    tracked.delete(a);
  }
}

/**
 * 액션 바 끝쪽에 버튼 슬롯을 추가한다. 같은 article·같은 id는 한 번만.
 * 새로 추가했으면 래퍼 div를, 이미 있거나 액션 바가 없으면 null을 반환한다.
 */
export function addActionButton(
  article: HTMLElement,
  opts: { id: string; order: number; render: () => HTMLElement },
): HTMLElement | null {
  const bar = getActionBar(article);
  if (!bar) return null;
  ensureStyle();
  let entry = registry.get(article);
  if (entry?.slots.has(opts.id)) return null;

  const wrap = document.createElement('div');
  wrap.setAttribute(ATTR_ID, opts.id);
  wrap.setAttribute(ATTR_ORDER, String(opts.order));
  wrap.style.cssText =
    'display:flex;align-items:center;justify-content:center;flex:0 0 auto;';
  wrap.appendChild(opts.render());

  const slot: Slot = { id: opts.id, wrap, order: opts.order };
  if (!entry) {
    entry = { slots: new Map(), observer: watch(article) };
    registry.set(article, entry);
  }
  entry.slots.set(opts.id, slot);
  tracked.add(article);
  if (tracked.size > 300) pruneDetached();
  place(bar, slot);
  return wrap;
}

/** 해당 id로 붙인 버튼을 모든 article에서 제거한다(기능 정리·핫 교체용). 복구 감시도 함께 해제. */
export function removeActionButtons(id: string): void {
  for (const article of [...tracked]) {
    const entry = registry.get(article);
    if (!entry) {
      tracked.delete(article);
      continue;
    }
    const slot = entry.slots.get(id);
    if (!slot) continue;
    slot.wrap.remove();
    entry.slots.delete(id);
    if (entry.slots.size === 0) {
      entry.observer.disconnect();
      registry.delete(article);
      tracked.delete(article);
    }
  }
  if (tracked.size === 0) {
    styleEl?.remove();
    styleEl = null;
  }
}
