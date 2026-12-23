import { SEL_LAYOUT as S } from '@/x/selectors';
import type { ScopedStorage } from '@/lib/storage';
import { getRoot } from '@/ui/root';
import { ATTR } from './css';
import { ACTION_ITEMS, ASIDE_ITEMS, NAV_ITEMS } from './options';

export interface EditModeOptions {
  storage: ScopedStorage;
  /** 저장값을 화면(html 속성)에 반영 */
  apply: () => void;
  /** 완료·Esc로 끝났을 때(정리가 끝난 뒤) 호출 */
  onDone: () => void;
}

interface Target {
  /** 저장 키 */
  key: string;
  selector: string;
}

const TARGETS: Target[] = [
  ...NAV_ITEMS.map((n) => ({ key: `nav.${n.id}`, selector: S.navLink(n.href) })),
  // 게시물 액션 버튼은 사이드바보다 먼저 검사한다
  ...ACTION_ITEMS.map((a) => ({ key: `action.${a.id}`, selector: a.selector })),
  // 사이드바 블록은 aside 전체보다 먼저 검사한다(블록 위는 그 블록만, 빈 곳은 사이드바 전체)
  ...ASIDE_ITEMS.map((a) => ({ key: `aside.${a.id}`, selector: a.selector })),
  { key: 'hideRight', selector: S.aside },
];

/** 폭 단계: 값('' = 기본 600px) ↔ px */
const WIDTH_STEPS: { value: string; px: number }[] = [
  { value: '', px: 600 },
  { value: '700', px: 700 },
  { value: '800', px: 800 },
  { value: '900', px: 900 },
  { value: '1000', px: 1000 },
];
const MAX_THRESHOLD = 1000 + 120;
const BLOCKED = ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'auxclick'] as const;

const CSS = `
.ye-layer{position:fixed;inset:0;z-index:2147483646;pointer-events:none;font-size:12px}
.ye-box{position:fixed;display:none;border:2px solid var(--accent);border-radius:4px;background:rgba(29,155,240,.08)}
.ye-tag{position:absolute;left:-2px;top:-22px;padding:2px 7px;border-radius:4px;background:var(--accent);color:#fff;font-weight:600;white-space:nowrap}
.ye-box[data-near-top]>.ye-tag{top:auto;bottom:-22px}
.ye-handle{position:fixed;display:none;width:16px;pointer-events:auto;cursor:ew-resize;touch-action:none}
.ye-handle::before{content:"";position:absolute;left:6px;top:0;bottom:0;width:4px;border-radius:2px;background:var(--accent);opacity:.8}
.ye-handle:hover::before,.ye-handle[data-drag]::before{opacity:1}
.ye-wlabel{position:absolute;left:18px;top:50%;transform:translateY(-50%);padding:3px 8px;border-radius:9999px;background:var(--accent);color:#fff;font-weight:700;white-space:nowrap}
.ye-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;max-width:calc(100vw - 24px);padding:8px 8px 8px 16px;border-radius:9999px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 4px 20px rgba(0,0,0,.35);pointer-events:auto;font-size:13px}
.ye-msg{color:var(--sub)}
.ye-count{font-weight:700;white-space:nowrap}
.ye-b{padding:6px 14px;border-radius:9999px;border:1px solid var(--line);background:transparent;color:var(--fg);font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}
.ye-b:disabled{opacity:.5;cursor:default}
.ye-done{background:var(--btn);color:var(--btn-fg);border-color:transparent}
@media (max-width:640px){.ye-msg{display:none}}
`;

function isHidden(storage: ScopedStorage, key: string): boolean {
  return storage.get<unknown>(key, false) === true;
}

function widthIndex(px: number): string {
  if (px >= MAX_THRESHOLD) return 'max';
  let best = WIDTH_STEPS[0];
  for (const s of WIDTH_STEPS) if (Math.abs(s.px - px) < Math.abs(best.px - px)) best = s;
  return best.value;
}

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);

/** 폭 손잡이가 붙는 가운데 열. 구버전은 폭 규칙이 걸리는 화면(사이드바 있음)에서만 찾는다 */
function findColumn(): HTMLElement | null {
  return find(S.appFrame) ? (find(S.main) ?? find('main')) : find(S.legacyPrimary);
}

/** 가운데 정렬 여부를 재는 바깥 틀 */
function findFrame(): HTMLElement | null {
  return find(S.appFrame) ?? find(S.legacyFrame);
}

/** 화면 편집 모드를 시작한다. 반환값은 조용한 종료(정리) 함수(onDone을 부르지 않음). 화면 구조 확인은 호출하는 쪽(index.ts)이 한다. */
export function startEditMode(opts: EditModeOptions): () => void {
  const { storage, apply, onDone } = opts;
  const html = document.documentElement;
  const wrap = getRoot();

  const snapKeys = [
    'width',
    'hideRight',
    ...ASIDE_ITEMS.map((a) => `aside.${a.id}`),
    ...NAV_ITEMS.map((n) => `nav.${n.id}`),
    ...ACTION_ITEMS.map((a) => `action.${a.id}`),
  ];
  const read = (k: string): unknown => (k === 'width' ? storage.get<unknown>(k, '') : isHidden(storage, k));
  const snapshot = new Map<string, unknown>(snapKeys.map((k) => [k, read(k)]));

  html.setAttribute(ATTR.editing, '');
  apply();

  let closed = false;
  let raf = 0;
  const cleanups: (() => void)[] = [];

  // ----- 레이어 -----
  let box: HTMLElement | null = null;
  let tag: HTMLElement | null = null;
  let handle: HTMLElement | null = null;
  let wlabel: HTMLElement | null = null;
  let countEl: HTMLElement | null = null;
  let undoBtn: HTMLButtonElement | null = null;
  let hoverEl: Element | null = null;
  let hoverKey = '';

  function findTarget(node: EventTarget | null): { el: Element; key: string } | null {
    if (!(node instanceof Element)) return null;
    for (const t of TARGETS) {
      const el = node.closest(t.selector);
      if (el) return { el, key: t.key };
    }
    return null;
  }

  function inYui(e: Event): boolean {
    return e.composedPath().some((n) => n instanceof Element && n.id === 'y-root');
  }

  function changedCount(): number {
    let n = 0;
    for (const k of snapKeys) if (read(k) !== snapshot.get(k)) n++;
    return n;
  }

  function widthText(): string {
    const w = storage.get<unknown>('width', '');
    if (w === 'max') return '화면 맞춤';
    return `폭 ${w === '' || typeof w !== 'string' ? 600 : w}px`;
  }

  function update(): void {
    raf = 0;
    if (closed) return;
    // 호버 상자
    if (box && tag) {
      if (hoverEl && hoverEl.isConnected) {
        const r = hoverEl.getBoundingClientRect();
        box.style.display = 'block';
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${r.height}px`;
        if (r.top < 26) box.setAttribute('data-near-top', '');
        else box.removeAttribute('data-near-top');
        tag.textContent = isHidden(storage, hoverKey) ? '숨김 · 눌러서 표시' : '숨기기';
      } else {
        box.style.display = 'none';
      }
    }
    // 폭 손잡이
    if (handle && wlabel) {
      const column = findColumn();
      if (column && window.innerWidth >= 1024) {
        const r = column.getBoundingClientRect();
        handle.style.display = 'block';
        handle.style.left = `${r.right - 8}px`;
        handle.style.top = `${Math.max(r.top, 0)}px`;
        handle.style.height = `${Math.max(Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0), 0)}px`;
        wlabel.textContent = widthText();
      } else {
        handle.style.display = 'none';
      }
    }
    if (countEl) {
      const n = changedCount();
      countEl.textContent = `변경 ${n}개`;
      if (undoBtn) undoBtn.disabled = n === 0;
    }
  }

  function schedule(): void {
    if (closed || raf) return;
    raf = requestAnimationFrame(update);
  }

  function setValue(key: string, value: unknown): void {
    storage.set(key, value);
    apply();
    schedule();
  }

  function cleanup(): void {
    if (closed) return;
    closed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    for (const fn of cleanups.splice(0)) fn();
    html.removeAttribute(ATTR.editing);
  }

  function finish(): void {
    if (closed) return;
    cleanup();
    onDone();
  }

  function listen<K extends keyof DocumentEventMap>(
    type: K,
    fn: (e: DocumentEventMap[K]) => void,
    o: AddEventListenerOptions = { capture: true },
  ): void {
    document.addEventListener(type, fn, o);
    cleanups.push(() => document.removeEventListener(type, fn, o));
  }

  // ----- 이벤트 가로채기 -----
  for (const type of BLOCKED) {
    listen(type, (e) => {
      if (inYui(e)) return;
      // 앱 프레임 밖(body에 포털로 뜨는 메뉴·팝오버 등)도 막는다. Y UI만 예외
      e.preventDefault();
      e.stopImmediatePropagation();
      // 대상 판정은 Element일 때만(문서·윈도 같은 비요소 target은 막기만 하고 토글하지 않는다)
      const t = e.target;
      if (type === 'click' && (e as MouseEvent).button === 0 && t instanceof Element) {
        const hit = findTarget(t);
        if (hit) {
          const key = hit.key;
          setValue(key, !isHidden(storage, key));
        }
      }
    });
  }

  listen('pointermove', (e) => {
    if (inYui(e)) return;
    const hit = findTarget(e.target);
    const el = hit?.el ?? null;
    if (el !== hoverEl || (hit && hit.key !== hoverKey)) {
      hoverEl = el;
      hoverKey = hit?.key ?? '';
      schedule();
    }
  }, { capture: true, passive: true });

  listen('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    finish();
  });

  const onViewport = (): void => schedule();
  window.addEventListener('scroll', onViewport, { capture: true, passive: true });
  window.addEventListener('resize', onViewport);
  cleanups.push(() => {
    window.removeEventListener('scroll', onViewport, { capture: true });
    window.removeEventListener('resize', onViewport);
  });

  // ----- shadow 레이어 -----
  if (wrap) {
    const style = document.createElement('style');
    style.textContent = CSS;
    const layer = document.createElement('div');
    layer.className = 'ye-layer';

    box = document.createElement('div');
    box.className = 'ye-box';
    tag = document.createElement('div');
    tag.className = 'ye-tag';
    box.append(tag);

    handle = document.createElement('div');
    handle.className = 'ye-handle';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-label', '타임라인 폭 조절');
    wlabel = document.createElement('div');
    wlabel.className = 'ye-wlabel';
    handle.append(wlabel);

    const bar = document.createElement('div');
    bar.className = 'ye-bar';
    const msg = document.createElement('span');
    msg.className = 'ye-msg';
    msg.textContent = '화면 편집 중 · 요소를 눌러 숨기거나 되살리세요';
    countEl = document.createElement('span');
    countEl.className = 'ye-count';
    undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'ye-b';
    undoBtn.textContent = '되돌리기';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'ye-b ye-done';
    doneBtn.textContent = '완료';
    bar.append(msg, countEl, undoBtn, doneBtn);

    layer.append(box, handle, bar);
    wrap.append(style, layer);
    cleanups.push(() => {
      layer.remove();
      style.remove();
    });

    undoBtn.addEventListener('click', () => {
      for (const [k, v] of snapshot) storage.set(k, v);
      apply();
      schedule();
    });
    doneBtn.addEventListener('click', finish);

    // 폭 끌기
    const h = handle;
    let dragging = false;
    // 끌기 시작 시점 기준으로 계산한다. 화면이 가운데 정렬이면 폭이 d 늘 때 오른쪽 끝은 d/2만 움직이므로
    // 이동량을 2배로 친다(현재 위치 기준으로 다시 재면 왼쪽 끝도 함께 움직여 값이 계속 커진다).
    let startX = 0;
    let startPx = 600;
    let factor = 1;
    const widthFrom = (clientX: number): void => {
      const next = widthIndex(startPx + (clientX - startX) * factor);
      if (storage.get<unknown>('width', '') !== next) setValue('width', next);
    };
    h.addEventListener('pointerdown', (e) => {
      const cur = storage.get<unknown>('width', '');
      startX = e.clientX;
      startPx =
        cur === 'max' ? (findColumn()?.getBoundingClientRect().width ?? MAX_THRESHOLD) : typeof cur === 'string' && cur ? Number(cur) : 600;
      const fr = findFrame()?.getBoundingClientRect();
      // innerWidth는 스크롤바 폭을 포함해, 화면을 꽉 채운 틀도 가운데 정렬로 보이므로 clientWidth와 비교한다
      factor = fr && fr.left > 1 && fr.right < html.clientWidth - 1 ? 2 : 1;
      dragging = true;
      h.setAttribute('data-drag', '');
      try {
        h.setPointerCapture(e.pointerId);
      } catch {
        /* 합성 이벤트 등 */
      }
      e.preventDefault();
    });
    h.addEventListener('pointermove', (e) => {
      if (dragging) widthFrom(e.clientX);
    });
    const end = (): void => {
      dragging = false;
      h.removeAttribute('data-drag');
    };
    h.addEventListener('pointerup', end);
    h.addEventListener('pointercancel', end);
  }

  schedule();
  return cleanup;
}
