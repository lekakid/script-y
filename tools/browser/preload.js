// dev(HMR) 모드 선행 스크립트. shim 뒤, 본체(Vite 진입점 module script)보다 먼저 동기로 실행된다.
// 본체는 비동기 로드라 document-start를 놓치므로, 그동안의 GraphQL 응답과 SSR 데이터 script를
// window.__yEarly에 모아 둔다. 계약은 src/x/early.ts. 본체가 claimed = true로 넘겨받으면 기록을 멈춘다.
(() => {
  if (window.top !== window) return;
  if (!/(^|\.)(x|twitter)\.com$/.test(location.hostname)) return;
  const E = (window.__yEarly = window.__yEarly || { graphql: [], ssr: [], claimed: false });
  if (E.__hooked) return;
  Object.defineProperty(E, '__hooked', { value: true, enumerable: false });

  const MARKERS = ['media_entities2', 'extended_entities', 'is_blue_verified'];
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
  // 넘겨받은 뒤에 도착한 응답(넘겨받기 전에 시작한 요청)은 본체 가로채기가 보지 못하므로 E.late로 넘긴다
  const push = (url, body) => {
    if (typeof body !== 'string') return;
    if (!E.claimed) E.graphql.push({ url: abs(url), body });
    else if (typeof E.late === 'function') E.late(abs(url), body);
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

  // SSR 데이터 script: 실행 직후 스스로 삭제되고 추가 시점엔 텍스트가 일부뿐이므로, 삭제 시점(텍스트 완전)에 읽는다.
  const seen = new WeakSet();
  const collect = (el) => {
    if (E.claimed || seen.has(el) || el.src) return;
    const t = el.textContent;
    if (!t || !MARKERS.some((k) => t.includes(k))) return;
    seen.add(el);
    E.ssr.push(t);
  };
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.localName === 'script') collect(node);
    else node.querySelectorAll('script').forEach(collect);
  };
  try {
    document.querySelectorAll('script').forEach(collect); // 설치 시 이미 있는 것
    const mo = new MutationObserver((records) => {
      if (E.claimed) return mo.disconnect();
      for (const r of records) r.removedNodes.forEach(scan);
    });
    mo.observe(document, { childList: true, subtree: true });
  } catch {}
})();
