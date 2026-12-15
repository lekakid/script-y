import { fetchBlob } from './downloader';

async function toPng(url: string): Promise<Blob> {
  const blob = await fetchBlob(url);
  const bitmap = await createImageBitmap(blob);
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas unavailable');
      ctx.drawImage(bitmap, 0, 0);
      return await canvas.convertToBlob({ type: 'image/png' });
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
    );
  } finally {
    bitmap.close();
  }
}

/**
 * 사진을 PNG로 바꿔 클립보드에 복사한다. 사용자 동작의 활성화가 유지되도록
 * 첫 await 전에 clipboard.write를 호출하고 PNG는 Promise로 넘긴다(호출자도 그 전에 await하지 말 것).
 */
export function copyImageToClipboard(url: string): Promise<void> {
  try {
    const png = toPng(url);
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  } catch (e) {
    return Promise.reject(e);
  }
}
