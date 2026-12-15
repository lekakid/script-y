import { GM_download, GM_xmlhttpRequest } from '$';

function viaXhr(url: string, filename: string): Promise<void> {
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
        const blobUrl = URL.createObjectURL(res.response as Blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        resolve();
      },
      onerror: () => reject(new Error('request failed')),
      ontimeout: () => reject(new Error('request timeout')),
    });
  });
}

function viaGmDownload(url: string, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      GM_download({
        url,
        name: filename,
        onload: () => resolve(),
        onerror: (e) => reject(new Error(`GM_download: ${e.error}`)),
        ontimeout: () => reject(new Error('GM_download timeout')),
      });
    } catch (e) {
      reject(e);
    }
  });
}

export async function downloadFile(url: string, filename: string): Promise<void> {
  try {
    await viaGmDownload(url, filename);
  } catch {
    await viaXhr(url, filename);
  }
}
