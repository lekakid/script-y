import type { Feature } from '../core/feature';
import { getRoot, refreshTheme } from './root';

const GEAR =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

let mounted = false;
let button: HTMLButtonElement | null = null;
let waiter: MutationObserver | null = null;

/** 런처 버튼을 제거하고 재마운트할 수 있게 상태를 되돌린다. */
export function unmountLauncher(): void {
  waiter?.disconnect();
  waiter = null;
  button?.remove();
  button = null;
  mounted = false;
}

/** 화면 왼쪽 아래 설정 버튼을 한 번만 붙인다. body가 생길 때까지 기다린다. 누르면 onOpen(features) (보통 openSettingsPanel). */
export function mountLauncher(features: Feature[], onOpen: (features: Feature[]) => void): void {
  if (mounted) return;
  const root = getRoot();
  if (!root) {
    if (waiter) return;
    waiter = new MutationObserver(() => {
      if (document.body) {
        waiter?.disconnect();
        waiter = null;
        mountLauncher(features, onOpen);
      }
    });
    waiter.observe(document.documentElement, { childList: true });
    return;
  }
  mounted = true;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'y-launcher';
  btn.setAttribute('aria-label', 'Y 설정');
  btn.title = 'Y 설정';
  btn.innerHTML = GEAR;
  btn.addEventListener('click', () => onOpen(features));
  root.append(btn);
  button = btn;

  refreshTheme();
}

if (import.meta.hot) import.meta.hot.dispose(unmountLauncher);
