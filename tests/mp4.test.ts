import { describe, expect, it } from 'vitest';
import { demuxMp4 } from '../src/features/downloader/mp4';

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const cat = (...parts: number[][]) => parts.flat();
const box = (type: string, ...payload: number[][]): number[] => {
  const body = cat(...payload);
  return cat(u32(8 + body.length), str(type), body);
};
const full = (type: string, ...payload: number[][]) => box(type, [0, 0, 0, 0], ...payload);

const AVCC = [1, 0x42, 0xc0, 0x1e, 0xff, 0xe1, 0, 0]; // profile 42, compat c0, level 1e

function avc1(w: number, h: number): number[] {
  const head = cat(new Array(6).fill(0), u16(1), new Array(16).fill(0), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Array(32).fill(0), u16(0x18), u16(0xffff));
  return box('avc1', head, box('avcC', AVCC));
}

interface Opts {
  handler?: string;
  sizes: number[];
  deltas: number[]; // 샘플별 duration (stts 한 항목씩)
  ctts?: number[];
  keys?: number[]; // 1-based, 없으면 stss 생략
  chunks?: number[]; // 청크별 샘플 수
  timescale?: number;
}

function build(o: Opts): { buf: ArrayBuffer; payloads: number[][] } {
  const timescale = o.timescale ?? 1000;
  const payloads = o.sizes.map((n, i) => new Array(n).fill(i + 1));
  const chunks = o.chunks ?? [o.sizes.length];
  const ftyp = box('ftyp', str('isom'), u32(0), str('isom'));
  const mdatBody = payloads.flat();
  // moov 크기는 stco 값과 무관하므로 오프셋을 0으로 한 번 만들어 크기를 잰다
  const make = (base: number) => {
    let off = base;
    let s = 0;
    const chunkOffsets = chunks.map((c) => {
      const at = off;
      for (let k = 0; k < c; k++) off += o.sizes[s++];
      return at;
    });
    const stsc = full('stsc', u32(chunks.length), ...chunks.map((c, i) => cat(u32(i + 1), u32(c), u32(1))));
    const stbl = box(
      'stbl',
      full('stsd', u32(1), avc1(320, 240)),
      full('stts', u32(o.deltas.length), ...o.deltas.map((d) => cat(u32(1), u32(d)))),
      ...(o.ctts ? [full('ctts', u32(o.ctts.length), ...o.ctts.map((c) => cat(u32(1), u32(c >>> 0))))] : []),
      full('stsz', u32(0), u32(o.sizes.length), ...o.sizes.map((n) => u32(n))),
      stsc,
      full('stco', u32(chunkOffsets.length), ...chunkOffsets.map((n) => u32(n))),
      ...(o.keys ? [full('stss', u32(o.keys.length), ...o.keys.map((k) => u32(k)))] : []),
    );
    return box(
      'moov',
      box('trak', full('tkhd', new Array(80).fill(0)), box('mdia', full('mdhd', u32(0), u32(0), u32(timescale), u32(0), u16(0), u16(0)), full('hdlr', u32(0), str(o.handler ?? 'vide'), new Array(12).fill(0), [0]), box('minf', stbl))),
    );
  };
  const moovLen = make(0).length;
  const moov = make(ftyp.length + moovLen + 8);
  const bytes = cat(ftyp, moov, u32(8 + mdatBody.length), str('mdat'), mdatBody);
  return { buf: new Uint8Array(bytes).buffer, payloads };
}

describe('demuxMp4', () => {
  it('샘플 수·타임스탬프·duration·key·데이터·codec', () => {
    const { buf, payloads } = build({ sizes: [5, 3, 4], deltas: [40, 40, 20], keys: [1, 3], chunks: [2, 1] });
    const t = demuxMp4(buf);
    expect(t.codec).toBe('avc1.42c01e');
    expect(t.width).toBe(320);
    expect(t.height).toBe(240);
    expect(t.timescale).toBe(1000);
    expect([...t.description]).toEqual(AVCC);
    expect(t.samples).toHaveLength(3);
    expect(t.samples.map((s) => s.timestamp)).toEqual([0, 40_000, 80_000]);
    expect(t.samples.map((s) => s.duration)).toEqual([40_000, 40_000, 20_000]);
    expect(t.samples.map((s) => s.key)).toEqual([true, false, true]);
    t.samples.forEach((s, i) => expect([...s.data]).toEqual(payloads[i]));
  });

  it('stss가 없으면 모두 키프레임', () => {
    const t = demuxMp4(build({ sizes: [2, 2], deltas: [10, 10] }).buf);
    expect(t.samples.map((s) => s.key)).toEqual([true, true]);
  });

  it('ctts(합성 오프셋)를 timestamp에 반영', () => {
    const t = demuxMp4(build({ sizes: [2, 2, 2], deltas: [10, 10, 10], ctts: [20, 0, 10] }).buf);
    expect(t.samples.map((s) => s.timestamp)).toEqual([20_000, 10_000, 30_000]);
  });

  it('video 트랙이 없으면(오디오만) 에러', () => {
    expect(() => demuxMp4(build({ handler: 'soun', sizes: [2], deltas: [10] }).buf)).toThrow('video 트랙');
  });

  it('moov가 없으면 에러', () => {
    expect(() => demuxMp4(new Uint8Array(box('ftyp', str('isom'))).buffer)).toThrow('moov');
  });
});
