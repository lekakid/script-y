// GM API 대체 구현. dist/y.user.js 앞에 붙여 페이지에 주입한다 (lib.mjs의 bundle() 참고).
// - 최상위 문서이고 x.com / twitter.com 호스트일 때만 실행한다. (iframe에서는 shim이 빠지므로 본문도 실행하지 않는다)
// - GM_download / GM_xmlhttpRequest는 node 쪽 fetch로 처리한다. (window.__yNode는 lib.mjs의 exposeFunction)
(() => {
  if (window.top !== window) return;
  if (!/(^|\.)(x|twitter)\.com$/.test(location.hostname)) return;
  const P = '__ygm:';
  window.unsafeWindow = window;
  window.GM_getValue = (k, d) => {
    const v = localStorage.getItem(P + k);
    return v === null ? d : JSON.parse(v);
  };
  window.GM_setValue = (k, v) => localStorage.setItem(P + k, JSON.stringify(v));
  window.GM_addStyle = (css) => {
    const s = document.createElement('style');
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
    return s;
  };
  // 메뉴 명령은 실제 메뉴가 없으므로 배열에 모아 둔다: window.__yMenu[i].fn()
  window.__yMenu = [];
  window.GM_registerMenuCommand = (label, fn) => {
    window.__yMenu.push({ label, fn });
    return window.__yMenu.length;
  };
  window.GM_download = (o) => {
    window.__yNode('download', { url: o.url, name: o.name }).then(
      (r) => (r.ok ? o.onload?.() : o.onerror?.({ error: r.error })),
      (e) => o.onerror?.({ error: String(e) }),
    );
  };
  window.GM_xmlhttpRequest = (o) => {
    window.__yNode('xhr', { url: o.url, method: o.method || 'GET' }).then(
      (r) => {
        if (!r.ok) return o.onerror?.({ error: r.error });
        const bytes = Uint8Array.from(atob(r.body), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: r.type });
        const text = o.responseType === 'blob' ? '' : new TextDecoder().decode(bytes);
        o.onload?.({ status: r.status, response: o.responseType === 'blob' ? blob : text, responseText: text });
      },
      (e) => o.onerror?.({ error: String(e) }),
    );
  };
})();
