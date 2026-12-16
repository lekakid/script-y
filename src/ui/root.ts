/**
 * 런처·패널이 함께 쓰는 Shadow DOM 호스트(#y-root).
 * X의 CSS와 서로 섞이지 않게 모든 UI를 이 shadow root 안에 그린다.
 */

const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.y-wrap{--bg:#fff;--fg:#0f1419;--sub:#536471;--line:rgba(128,128,128,.28);--btn:#0f1419;--btn-fg:#fff;--field:#f7f9f9;--accent:#1d9bf0;--danger:#f4212e;--soft:rgba(29,155,240,.1);--ok:#00ba7c;
font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--fg)}
.y-wrap[data-theme=dark]{--bg:#16181c;--fg:#e7e9ea;--sub:#8b98a5;--line:rgba(255,255,255,.2);--btn:#eff3f4;--btn-fg:#0f1419;--field:#202327;--soft:rgba(29,155,240,.16)}
button{font:inherit;color:inherit}
.y-launcher{position:fixed;left:16px;bottom:16px;z-index:2147483645;width:40px;height:40px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1px solid var(--line);background:var(--bg);color:var(--fg);opacity:.75;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);transition:opacity .15s}
.y-launcher:hover,.y-launcher:focus-visible{opacity:1}
.y-launcher svg{width:20px;height:20px}
@media (max-width:499px){.y-launcher{bottom:calc(72px + env(safe-area-inset-bottom,0px));left:12px}}
.y-report-btn{position:fixed;left:20px;bottom:64px;z-index:2147483645;width:32px;height:32px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1px solid var(--line);background:var(--bg);color:var(--fg);opacity:.75;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);transition:opacity .15s}
.y-report-btn:hover,.y-report-btn:focus-visible,.y-report-btn.y-on{opacity:1}
.y-report-btn.y-on{border-color:var(--accent);color:var(--accent)}
.y-report-btn svg{width:16px;height:16px}
@media (max-width:499px){.y-report-btn{bottom:calc(120px + env(safe-area-inset-bottom,0px));left:16px}}
.y-pick-box{position:fixed;display:none;z-index:2147483646;border:2px solid var(--accent);border-radius:2px;background:rgba(29,155,240,.1);pointer-events:none}
.y-pick-tip{position:fixed;display:none;z-index:2147483646;max-width:min(560px,calc(100vw - 16px));padding:3px 8px;border-radius:4px;background:var(--accent);color:#fff;font:600 11px/1.4 ui-monospace,Consolas,monospace;pointer-events:none;word-break:break-all}
.y-pick-bar{position:fixed;left:50%;bottom:16px;z-index:2147483646;transform:translateX(-50%);max-width:calc(100vw - 24px);padding:8px 16px;border-radius:9999px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 4px 20px rgba(0,0,0,.35);font-size:13px;pointer-events:none}
.y-overlay{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)}
.y-panel{display:flex;width:min(720px,calc(100vw - 32px));height:min(600px,85vh);overflow:hidden;border-radius:16px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 8px 32px rgba(0,0,0,.35)}
.y-nav{width:200px;flex:none;display:flex;flex-direction:column;gap:2px;padding:16px 10px;border-right:1px solid var(--line);overflow:hidden}
.y-title{margin:4px 10px 14px;font-size:18px;font-weight:700}
.y-tabs{display:flex;flex-direction:column;gap:2px;flex:1;min-height:0}
.y-tabscroll{display:flex;flex-direction:column;gap:2px;flex:1;min-height:0;overflow-y:auto;padding:4px;margin:-4px}
.y-tabs>.y-tab{flex:none}
.y-tab{display:flex;align-items:center;gap:10px;padding:10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:14px;cursor:pointer}
.y-tab:hover{background:var(--field)}
.y-tab.y-on{background:var(--soft);font-weight:700}
.y-tab>span:first-child{flex:1;min-width:0}
.y-tabsep{flex:none;height:1px;margin:4px 10px;background:var(--line)}
.y-dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--ok)}
.y-dot.y-off{background:#8b98a5}
.y-main{flex:1;min-width:0;display:flex;flex-direction:column}
.y-head{display:flex;align-items:center;gap:14px;min-height:20px;padding:18px 22px;border-bottom:1px solid var(--line)}
.y-menu{display:none;flex:none;align-items:center;justify-content:center;width:36px;height:36px;margin:-6px 0 -6px -8px;padding:0;border:0;border-radius:50%;background:transparent;cursor:pointer}
.y-menu:hover{background:var(--field)}
.y-menu:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.y-scrim{display:none}
.y-hinfo{flex:1;min-width:0}
.y-hinfo h3{margin:0;font-size:17px;font-weight:700}
.y-hinfo p{margin:2px 0 0;font-size:13px;color:var(--sub)}
.y-body{flex:1;overflow:auto;padding:6px 22px 22px}
.y-empty{margin:28px 0;text-align:center;font-size:14px;color:var(--sub)}
.y-catbox{display:flex;justify-content:center;margin-top:36px;color:var(--fg)}
.y-catbox+.y-empty{margin-top:12px}
.y-cat{width:140px;height:auto;overflow:visible}
.y-cat-tail{transform-origin:112px 112px;animation:y-cat-tail 2.4s ease-in-out infinite}
.y-cat-eye{transform-box:fill-box;transform-origin:center;animation:y-cat-blink 4s infinite}
@keyframes y-cat-tail{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}
@keyframes y-cat-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@media (prefers-reduced-motion:reduce){.y-cat-tail,.y-cat-eye{animation:none}}
.y-gh{margin:18px 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--sub)}
.y-grp{margin-top:12px;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.y-gh+.y-grp{margin-top:0}
.y-grp>*+*{border-top:1px solid var(--line)}
.y-fold{display:grid;grid-template-rows:1fr;transition:grid-template-rows .2s ease}
.y-fold>div{overflow:hidden;min-height:0}
.y-fold>div>*+*{border-top:1px solid var(--line)}
.y-fold.y-folded{grid-template-rows:0fr}
.y-grp>.y-fold.y-folded{border-top-color:transparent}
@media (prefers-reduced-motion:reduce){.y-fold{transition:none}}
.y-row{display:flex;align-items:center;gap:12px;padding:11px 14px;font-size:14px}
.y-row.y-blk{display:block}
.y-val{flex:none;max-width:60%;color:var(--sub);text-align:right;word-break:break-all}
.y-t{flex:1;min-width:0}
.y-sub{display:block;margin:2px 0 0;font-size:12px;color:var(--sub);word-break:break-all}
.y-blk>.y-sub{margin-top:6px}
.y-grid{display:grid;grid-template-columns:1fr 1fr}
.y-grid>.y-row:nth-child(n+3){border-top:1px solid var(--line)}
.y-grid>.y-row:nth-child(odd){border-right:1px solid var(--line)}
.y-grid>.y-row:last-child:nth-child(odd){grid-column:1/-1;border-right:0}
.y-sw{position:relative;flex:none;width:40px;height:22px;padding:0;border:0;border-radius:11px;background:#8b98a5;cursor:pointer;transition:background .15s}
.y-sw::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s}
.y-sw.y-on{background:var(--accent)}
.y-sw.y-on::after{transform:translateX(18px)}
.y-sw.y-sm{width:32px;height:18px}
.y-sw.y-sm::after{width:14px;height:14px}
.y-sw.y-sm.y-on::after{transform:translateX(14px)}
.y-sw:focus-visible,.y-tab:focus-visible,.y-seg button:focus-visible,.y-btn:focus-visible,.y-close:focus-visible,.y-small:focus-visible,.y-reload button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.y-seg{display:flex;gap:2px;padding:3px;border-radius:10px;border:1px solid var(--line);background:var(--field)}
.y-seg button{flex:1;padding:6px 4px;border:0;border-radius:7px;background:transparent;font-size:13px;color:var(--sub);white-space:nowrap;cursor:pointer}
.y-seg button.y-on{background:var(--bg);color:var(--fg);font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.y-label{display:block;margin-bottom:8px;font-size:14px}
.y-rhead{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:8px}
.y-rhead .y-label{margin-bottom:0}
.y-rval{font-size:13px;font-weight:700;color:var(--accent);white-space:nowrap}
.y-range{display:block;width:100%;height:20px;margin:0;padding:0;background:transparent;accent-color:var(--accent);-webkit-appearance:none;appearance:none;cursor:pointer}
.y-range::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,var(--accent) var(--y-p,0%),var(--line) var(--y-p,0%))}
.y-range::-moz-range-track{height:4px;border-radius:2px;background:var(--line)}
.y-range::-moz-range-progress{height:4px;border-radius:2px;background:var(--accent)}
.y-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;margin-top:-6px;border:0;border-radius:50%;background:var(--accent);box-shadow:0 1px 3px rgba(0,0,0,.3)}
.y-range::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--accent);box-shadow:0 1px 3px rgba(0,0,0,.3)}
.y-range:focus{outline:none}
.y-range:focus-visible::-webkit-slider-thumb{outline:2px solid var(--accent);outline-offset:2px}
.y-range:focus-visible::-moz-range-thumb{outline:2px solid var(--accent);outline-offset:2px}
.y-inline{display:flex;gap:6px;align-items:center}
.y-input{width:100%;flex:1;min-width:0;padding:9px 11px;border-radius:8px;border:1px solid var(--line);background:var(--field);color:var(--fg);font:inherit;font-size:14px}
select.y-input{width:auto;flex:none;max-width:60%}
.y-input:focus{outline:2px solid var(--accent);outline-offset:-1px}
.y-preview{margin:8px 0 0;padding:8px 10px;border-radius:8px;background:var(--soft);font-size:12px;font-family:ui-monospace,Consolas,monospace;word-break:break-all}
.y-saved{font-size:12px;color:var(--ok);opacity:0;transition:opacity .2s;white-space:nowrap}
.y-saved.y-show{opacity:1}
.y-small{padding:6px 10px;border-radius:9999px;border:1px solid var(--line);background:transparent;font-size:12px;cursor:pointer;white-space:nowrap}
.y-act{flex-wrap:wrap}
.y-btn{padding:7px 14px;border-radius:9999px;border:1px solid var(--line);background:transparent;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.y-btn[data-tone=danger]{color:var(--danger);border-color:var(--danger)}
.y-btn:disabled,.y-small:disabled{opacity:.5;cursor:default}
.y-badge{font-size:13px;color:var(--sub)}
.y-badge:empty{display:none}
.y-confirm{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px}
.y-confirm span{flex:1 1 100%}
.y-ok{background:var(--btn);color:var(--btn-fg);border-color:transparent}
.y-cta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:14px;padding:14px;border-radius:12px;border:1px solid var(--accent);background:var(--soft);font-size:13px}
.y-cta .y-t b{display:block;margin-bottom:2px;font-size:14px}
.y-btn.y-primary{border:0;background:var(--accent);color:#fff;font-weight:700}
.y-bottom{display:flex;align-items:center;gap:10px;padding:12px 22px;border-top:1px solid var(--line)}
.y-reload{display:none;flex:1;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;background:var(--soft);color:var(--accent);font-size:13px}
.y-reload.y-show{display:flex}
.y-reload b{flex:1;font-weight:600}
.y-reload button{padding:5px 12px;border:0;border-radius:9999px;background:var(--accent);color:#fff;font-size:12px;font-weight:700;cursor:pointer}
.y-close{margin-left:auto;padding:8px 18px;border:0;border-radius:9999px;background:var(--btn);color:var(--btn-fg);font-size:14px;font-weight:700;cursor:pointer}
@media (max-width:499px){
.y-panel{position:relative;width:calc(100vw - 16px);height:calc(100vh - 16px)}
.y-nav{position:absolute;top:0;bottom:0;left:0;z-index:2;width:min(240px,80%);background:var(--bg);box-shadow:4px 0 16px rgba(0,0,0,.25);transform:translateX(-100%);visibility:hidden;transition:transform .2s ease,visibility 0s .2s}
.y-drawer-open .y-nav{transform:none;visibility:visible;transition:transform .2s ease,visibility 0s}
.y-scrim{position:absolute;inset:0;z-index:1;background:rgba(0,0,0,.4)}
.y-drawer-open .y-scrim{display:block}
.y-menu{display:flex}
@media (prefers-reduced-motion:reduce){.y-nav{transition:none}}
.y-head,.y-bottom{padding:12px 14px}
.y-body{padding:6px 14px 18px}
}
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
