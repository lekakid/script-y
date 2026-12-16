/**
 * 런처·패널이 함께 쓰는 Shadow DOM 호스트(#y-root).
 * X의 CSS와 서로 섞이지 않게 모든 UI를 이 shadow root 안에 그린다.
 */

import CSS from './root.css?inline';

let host: HTMLElement | null = null;
let wrap: HTMLElement | null = null;
let themeObserver: MutationObserver | null = null;

export function isDarkTheme(): boolean {
  const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
  if (!m || m.length < 3) return false;
  const [r, g, b] = m.map(Number);
  if (m.length >= 4 && Number(m[3]) === 0) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

export function refreshTheme(): void {
  if (wrap) wrap.dataset.theme = isDarkTheme() ? 'dark' : 'light';
}

/** 호스트·테마 감시를 제거한다(핫 교체·재마운트용). */
export function unmountRoot(): void {
  themeObserver?.disconnect();
  themeObserver = null;
  host?.remove();
  host = null;
  wrap = null;
}

/** shadow 안의 .y-wrap. body가 아직 없으면 null */
export function getRoot(): HTMLElement | null {
  if (wrap && host?.isConnected) return wrap;
  if (!document.body) return null;
  host?.remove();
  host = document.createElement('div');
  host.id = 'y-root';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  wrap = document.createElement('div');
  wrap.className = 'y-wrap';
  shadow.append(style, wrap);
  // 입력창 타이핑이 X 단축키(j/k 등)로 새지 않게 막는다
  for (const t of ['keydown', 'keyup', 'keypress'] as const) {
    host.addEventListener(t, (e) => e.stopPropagation());
  }
  document.body.append(host);
  refreshTheme();
  if (!themeObserver) {
    themeObserver = new MutationObserver(refreshTheme);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  return wrap;
}

// 이 모듈이 핫 교체되면 낡은 호스트를 치운다(새 평가에서 getRoot가 새로 만든다)
if (import.meta.hot) import.meta.hot.dispose(unmountRoot);
