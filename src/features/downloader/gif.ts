import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { demuxMp4 } from './mp4';

export function canConvertGif(): boolean {
  return typeof VideoDecoder !== 'undefined' && typeof EncodedVideoChunk !== 'undefined';
}

const yieldToMain = () => new Promise<void>((r) => setTimeout(r, 0));

type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): { ctx: Ctx2D } {
  if (typeof OffscreenCanvas !== 'undefined') {
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    if (ctx) return { ctx };
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d 컨텍스트를 만들 수 없어요');
  return { ctx };
}

/** GIF 지연은 10ms 단위, 최소 20ms */
function gifDelay(ms: number): number {
  return Math.max(20, Math.round(ms / 10) * 10);
}

/** X의 GIF(mp4, H.264)를 실제 .gif로 재인코딩한다. 실패하면 throw. */
export async function mp4ToGif(blob: Blob): Promise<Blob> {
  const track = demuxMp4(await blob.arrayBuffer());
  const { width, height } = track;
  const support = await VideoDecoder.isConfigSupported({
    codec: track.codec,
    description: track.description,
    codedWidth: width,
    codedHeight: height,
  });
  if (!support.supported) throw new Error(`지원하지 않는 코덱이에요(${track.codec})`);

  const { ctx } = makeCanvas(width, height);
  const gif = GIFEncoder();
  // 디코더 출력은 표시 순서라, 한 프레임 늦춰 쓰며 다음 프레임의 timestamp로 지연을 구한다.
  let pending: { index: Uint8Array; palette: number[][]; ts: number } | null = null;
  let frames = 0;
  let error: unknown = null;

  const flush = (delayMs: number) => {
    if (!pending) return;
    gif.writeFrame(pending.index, width, height, { palette: pending.palette, delay: gifDelay(delayMs), repeat: 0 });
    pending = null;
  };

  const decoder = new VideoDecoder({
    output: (frame) => {
      try {
        if (error) return;
        ctx.drawImage(frame, 0, 0, width, height);
        const rgba = ctx.getImageData(0, 0, width, height).data;
        const palette = quantize(rgba, 256);
        const index = applyPalette(rgba, palette);
        if (pending) flush((frame.timestamp - pending.ts) / 1000);
        pending = { index, palette, ts: frame.timestamp };
        frames++;
      } catch (e) {
        error = e;
      } finally {
        frame.close();
      }
    },
    error: (e) => {
      error = e;
    },
  });

  try {
    decoder.configure({ codec: track.codec, description: track.description, codedWidth: width, codedHeight: height });
    let n = 0;
    for (const s of track.samples) {
      if (error) break;
      decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: s.timestamp, duration: s.duration, data: s.data }));
      // 디코드 대기열이 쌓이면 출력이 처리되도록 양보한다
      if (++n % 4 === 0 || decoder.decodeQueueSize > 8) await yieldToMain();
      while (decoder.decodeQueueSize > 8 && !error) await yieldToMain();
    }
    if (!error) await decoder.flush();
  } catch (e) {
    error ??= e;
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
  if (error) throw error instanceof Error ? error : new Error(String(error));
  if (frames === 0) throw new Error('디코드된 프레임이 없어요');

  const last = track.samples[track.samples.length - 1];
  flush(last.duration / 1000);
  gif.finish();
  return new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: 'image/gif' });
}
