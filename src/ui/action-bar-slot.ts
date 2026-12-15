import { getActionBar } from '../x/tweet';

const ATTR_ID = 'data-y-slot';
const ATTR_ORDER = 'data-y-order';

interface Slot {
  wrap: HTMLElement;
  order: number;
}

/** article별 등록 슬롯. X(React)가 액션 바를 다시 그리며 우리 래퍼를 지우면 복구하기 위해 보관한다. */
const registry = new WeakMap<HTMLElement, Map<string, Slot>>();

function place(bar: HTMLElement, slot: Slot): void {
  const next = Array.from(bar.querySelectorAll<HTMLElement>(`:scope > [${ATTR_ORDER}]`)).find(
    (el) => el !== slot.wrap && Number(el.getAttribute(ATTR_ORDER)) > slot.order,
  );
  bar.insertBefore(slot.wrap, next ?? null);
}

function restore(article: HTMLElement): void {
  const slots = registry.get(article);
  if (!slots) return;
  const bar = getActionBar(article);
  if (!bar) return;
  for (const slot of slots.values()) {
    if (slot.wrap.parentElement !== bar) place(bar, slot);
  }
}

function watch(article: HTMLElement): void {
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      restore(article);
    });
  }).observe(article, { childList: true, subtree: true });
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
  let slots = registry.get(article);
  if (slots?.has(opts.id)) return null;

  const wrap = document.createElement('div');
  wrap.setAttribute(ATTR_ID, opts.id);
  wrap.setAttribute(ATTR_ORDER, String(opts.order));
  wrap.style.cssText =
    'display:flex;align-items:center;justify-content:center;flex:0 0 auto;';
  wrap.appendChild(opts.render());

  const slot: Slot = { wrap, order: opts.order };
  if (!slots) {
    registry.set(article, (slots = new Map()));
    watch(article);
  }
  slots.set(opts.id, slot);
  place(bar, slot);
  return wrap;
}
