import { GM_xmlhttpRequest } from '$';

/**
 * GM_xmlhttpRequest로 텍스트를 받는다. '$'(유저스크립트 매니저 API)를 쓰는 부분만 따로 둬서 테스트에서 모듈째 바꿀 수 있게 한다.
 * HTTP 상태는 그대로 돌려주고, 네트워크 오류·시간 초과만 reject한다.
 */
export function requestText(url: string, timeoutMs: number): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      timeout: timeoutMs,
      onload: (response) => resolve({ status: response.status, text: response.responseText }),
      onerror: () => reject(new Error('network error')),
      ontimeout: () => reject(new Error('timeout')),
    });
  });
}
