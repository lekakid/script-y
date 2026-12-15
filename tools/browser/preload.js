// dev(HMR) 모드 선행 스크립트. shim 뒤, 본체(Vite 진입점 module script)보다 먼저 동기로 실행된다.
// 본체는 비동기 로드라 document-start를 놓치므로, 그동안의 GraphQL 응답과 SSR 스트림 script를
// window.__yEarly에 모아 둔다. 계약은 src/x/early.ts. 본체가 claimed = true로 넘겨받으면 기록을 멈춘다.
(() => {
  if (window.top !== window) return;
  if (!/(^|\.)(x|twitter)\.com$/.test(location.hostname)) return;
  const E = (window.__yEarly = window.__yEarly || { graphql: [], ssr: [], claimed: false });
  if (E.__hooked) return;
  Object.defineProperty(E, '__hooked', { value: true, enumerable: false });

  const SSR_SEL = 'script[data-tsr-stream-part]';
  const isGql = (u) => {
    try {
      return new URL(u, location.href).pathname.includes('/graphql/');
    } catch {
      return false;
    }
  };
  const abs = (u) => {
    try {
      return new URL(u, location.href).href;
    } catch {
      return String(u);
    }
  };
  const push = (url, body) => {
    if (E.claimed || typeof body !== 'string') return;
    E.graphql.push({ url: abs(url), body });
  };

  // fetch
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      const p = origFetch.apply(this, arguments);
      try {
        if (!E.claimed) {
          const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
          if (url && isGql(url)) {
            p.then((res) => {
              try {
                if (E.claimed) return;
                res.clone().text().then((t) => push(res.url || url, t)).catch(() => {});
              } catch {}
            }).catch(() => {});
          }
        }
      } catch {}
      return p;
    };
  }

  // XMLHttpRequest
  const XP = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XP) {
    const origOpen = XP.open;
    const origSend = XP.send;
    XP.open = function (method, url) {
      try {
        this.__yUrl = url;
      } catch {}
      return origOpen.apply(this, arguments);
    };
    XP.send = function () {
      try {
        if (!E.claimed && this.__yUrl != null && isGql(String(this.__yUrl))) {
          this.addEventListener('load', () => {
            try {
              if (E.claimed) return;
              const rt = this.responseType;
              let body = null;
              if (rt === '' || rt === 'text') body = this.responseText;
              else if (rt === 'json') body = JSON.stringify(this.response);
              if (body != null) push(this.responseURL || this.__yUrl, body);
            } catch {}
          });
        }
      } catch {}
      return origSend.apply(this, arguments);
    };
  }

  // SSR 스트림 script (실행 후 스스로 삭제되므로 추가 즉시 수집)
  const seen = new WeakSet();
  const collect = (el) => {
    // 파서가 요소를 먼저 넣고 텍스트를 나중에 붙일 수 있어, 비어 있으면 표시하지 않고 텍스트 노드 추가 때 다시 본다.
    if (E.claimed || seen.has(el)) return;
    const t = el.textContent;
    if (!t) return;
    seen.add(el);
    E.ssr.push(t);
  };
  const scan = (node) => {
    if (node.nodeType === 3) {
      const el = node.parentElement;
      if (el && el.matches(SSR_SEL)) collect(el);
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.matches(SSR_SEL)) collect(node);
    node.querySelectorAll(SSR_SEL).forEach(collect);
  };
  try {
    document.querySelectorAll(SSR_SEL).forEach(collect);
    const mo = new MutationObserver((records) => {
      if (E.claimed) return mo.disconnect();
      for (const r of records) r.addedNodes.forEach(scan);
    });
    mo.observe(document, { childList: true, subtree: true });
  } catch {}
})();
