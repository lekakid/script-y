import { getRoot } from '../../ui/root';

export interface TargetMenuItem {
  label: string;
  /** 이번 페이지에서 이미 받음(체크 표시) */
  done?: boolean;
  /** 왼쪽에 띄울 섬네일 이미지 URL(48px 정사각, cover) */
  thumb?: string;
  onSelect: () => void;
}

const CSS = `
.y-tm{position:fixed;z-index:2147483646;min-width:200px;max-width:calc(100vw - 16px);padding:4px;border-radius:12px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 4px 16px rgba(0,0,0,.35)}
.y-tm-item{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;border:0;border-radius:8px;background:transparent;font-size:14px;text-align:left;cursor:pointer;white-space:nowrap}
.y-tm-item:hover,.y-tm-item:focus-visible{background:var(--field);outline:none}
.y-tm-check{width:14px;flex:0 0 14px;color:var(--accent);font-weight:700}
.y-tm-item.y-tm-has-thumb{padding:6px 12px 6px 6px;gap:12px}
.y-tm-thumb{display:block;width:48px;height:48px;flex:0 0 48px;border-radius:6px;object-fit:cover;background:var(--field)}
`;

let menuEl: HTMLElement | null = null;
let menuAnchor: HTMLElement | null = null;
let cleanup: (() => void) | null = null;
let styleEl: HTMLStyleElement | null = null;

export function closeTargetMenu(): void {
  cleanup?.();
  cleanup = null;
  menuEl?.remove();
  menuEl = null;
  menuAnchor = null;
}

function ensureStyle(wrap: HTMLElement): void {
  if (styleEl?.isConnected) return;
  styleEl = document.createElement('style');
  styleEl.textContent = CSS;
  wrap.append(styleEl);
}

/** 앵커 버튼 근처에 선택 메뉴를 띄운다. 한 번에 하나만, 같은 앵커를 다시 열면 닫힌다. */
export function openTargetMenu(anchor: HTMLElement, items: TargetMenuItem[]): void {
  const toggleOff = menuAnchor === anchor && menuEl !== null;
  closeTargetMenu();
  if (toggleOff) return;
  const wrap = getRoot();
  if (!wrap || items.length === 0) return;
  ensureStyle(wrap);

  const menu = document.createElement('div');
  menu.className = 'y-tm';
  menu.setAttribute('role', 'menu');
  const buttons: HTMLButtonElement[] = [];
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'y-tm-item';
    b.setAttribute('role', 'menuitem');
    const label = document.createElement('span');
    label.textContent = it.label;
    if (it.thumb) {
      b.classList.add('y-tm-has-thumb');
      const img = document.createElement('img');
      img.className = 'y-tm-thumb';
      img.src = it.thumb;
      img.alt = '';
      img.decoding = 'async';
      b.append(img);
    }
    // 받음 표시는 done을 넘긴 메뉴(받기 대상 선택)에만 둔다
    if (it.done !== undefined) {
      const check = document.createElement('span');
      check.className = 'y-tm-check';
      check.textContent = it.done ? '✓' : '';
      b.append(check);
    }
    b.append(label);
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeTargetMenu();
      it.onSelect();
    });
    buttons.push(b);
    menu.append(b);
  }
  // 메뉴 안 이벤트가 X로 새지 않게 막는다
  for (const t of ['pointerdown', 'mousedown', 'click'] as const) {
    menu.addEventListener(t, (e) => e.stopPropagation());
  }
  wrap.append(menu);

  // 위치: 앵커 아래쪽, 화면 아래로 넘치면 위쪽. 가로도 화면 안으로.
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let top = r.bottom + 4;
  if (top + mh > vh - 8 && r.top - 4 - mh >= 8) top = r.top - 4 - mh;
  const left = Math.max(8, Math.min(r.left, vw - mw - 8));
  menu.style.top = `${Math.max(8, top)}px`;
  menu.style.left = `${left}px`;

  menuEl = menu;
  menuAnchor = anchor;

  const onPointerDown = (e: Event) => {
    const path = e.composedPath();
    if (path.includes(menu)) return;
    // 앵커 클릭은 앵커의 토글 동작(openTargetMenu 재호출)에 맡긴다
    if (path.includes(anchor)) return;
    closeTargetMenu();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const a = menuAnchor;
      closeTargetMenu();
      a?.focus();
    }
  };
  const onClose = () => closeTargetMenu();
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('scroll', onClose, true);
  window.addEventListener('resize', onClose);
  cleanup = () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', onClose, true);
    window.removeEventListener('resize', onClose);
  };
  buttons[0]?.focus();
}
