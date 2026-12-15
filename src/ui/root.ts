import { createStorage } from '../lib/storage';

/**
 * 런처·패널이 함께 쓰는 Shadow DOM 호스트(#y-root).
 * X의 CSS와 서로 섞이지 않게 모든 UI를 이 shadow root 안에 그린다.
 */

const ui = createStorage('ui');

const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.y-wrap{--bg:#fff;--fg:#0f1419;--sub:#536471;--line:rgba(128,128,128,.28);--btn:#0f1419;--btn-fg:#fff;--field:#f7f9f9;--accent:#1d9bf0;--danger:#f4212e;
font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--fg)}
.y-wrap[data-theme=dark]{--bg:#16181c;--fg:#e7e9ea;--sub:#8b98a5;--line:rgba(255,255,255,.2);--btn:#eff3f4;--btn-fg:#0f1419;--field:#202327}
button{font:inherit;color:inherit}
.y-launcher{position:fixed;left:16px;bottom:16px;z-index:2147483645;width:40px;height:40px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1px solid var(--line);background:var(--bg);color:var(--fg);opacity:.75;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);transition:opacity .15s}
.y-launcher:hover,.y-launcher:focus-visible{opacity:1}
.y-launcher[hidden]{display:none}
.y-launcher svg{width:20px;height:20px}
@media (max-width:499px){.y-launcher{bottom:calc(72px + env(safe-area-inset-bottom,0px));left:12px}}
.y-overlay{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)}
.y-panel{width:min(440px,calc(100vw - 32px));max-height:85vh;overflow:auto;padding:20px;border-radius:16px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 8px 32px rgba(0,0,0,.35)}
.y-title{margin:0 0 4px;font-size:18px;font-weight:700}
.y-note{margin:0 0 6px;font-size:13px;color:var(--sub)}
.y-h{margin:18px 0 4px;font-size:13px;font-weight:700;color:var(--sub);letter-spacing:.02em}
.y-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line);font-size:15px;cursor:pointer}
.y-row input{width:18px;height:18px;margin:0;accent-color:var(--accent)}
.y-hint{display:none;margin:10px 0 0;font-size:13px;color:var(--accent)}
.y-hint.y-show{display:block}
.y-field{padding:10px 0;border-top:1px solid var(--line)}
.y-label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
.y-inline{display:flex;gap:6px;align-items:center}
.y-input{flex:1;min-width:0;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--field);color:var(--fg);font:inherit;font-size:14px}
.y-input:focus{outline:2px solid var(--accent);outline-offset:-1px}
.y-sub{margin:6px 0 0;font-size:12px;color:var(--sub);word-break:break-all}
.y-preview{margin:6px 0 0;font-size:12px;color:var(--fg);word-break:break-all;font-family:ui-monospace,Consolas,monospace}
.y-saved{font-size:12px;color:#1a7f37;opacity:0;transition:opacity .2s;white-space:nowrap}
.y-saved.y-show{opacity:1}
.y-small{padding:6px 10px;border-radius:9999px;border:1px solid var(--line);background:transparent;font-size:12px;cursor:pointer;white-space:nowrap}
.y-action{padding:10px 0;border-top:1px solid var(--line)}
.y-btn{padding:8px 14px;border-radius:9999px;border:1px solid var(--line);background:transparent;font-size:14px;font-weight:600;cursor:pointer}
.y-btn[data-tone=danger]{color:var(--danger);border-color:var(--danger)}
.y-btn:disabled,.y-small:disabled{opacity:.5;cursor:default}
.y-badge{margin-left:10px;font-size:13px;color:var(--sub)}
.y-confirm{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;font-size:13px}
.y-confirm span{flex:1 1 100%}
.y-ok{background:var(--btn);color:var(--btn-fg);border-color:transparent}
.y-close{margin-top:16px;padding:8px 18px;border:0;border-radius:9999px;background:var(--btn);color:var(--btn-fg);font-size:14px;font-weight:700;cursor:pointer}
`;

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

// 런처 표시 여부
const visListeners = new Set<(v: boolean) => void>();
export function isLauncherVisible(): boolean {
  return ui.get<boolean>('launcher.visible', true) !== false;
}
export function setLauncherVisible(v: boolean): void {
  ui.set('launcher.visible', v);
  visListeners.forEach((fn) => fn(v));
}
export function onLauncherVisibility(fn: (v: boolean) => void): void {
  visListeners.add(fn);
}
