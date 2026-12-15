import { GM_xmlhttpRequest } from '$';

export function fetchBlob(url: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      url,
      method: 'GET',
      responseType: 'blob',
      onload: (res) => {
        if (res.status < 200 || res.status >= 300) {
          reject(new Error(`HTTP ${res.status}`));
          return;
        }
        resolve(res.response as Blob);
      },
      onerror: () => reject(new Error('request failed')),
      ontimeout: () => reject(new Error('request timeout')),
    });
  });
}

export function saveBlob(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
}

// GM_download은 매니저의 브라우저 다운로드 API 권한을 요구하므로 쓰지 않는다.
export async function downloadFile(url: string, filename: string): Promise<void> {
  saveBlob(await fetchBlob(url), filename);
}
