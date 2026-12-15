/** 의존성 없는 최소 mp4 디먹서: 첫 video 트랙(H.264, avc1/avc3)의 샘플을 꺼낸다. fragmented mp4는 지원하지 않는다. */

export interface Mp4Track {
  /** 'avc1.PPCCLL' (avcC에서 생성) */
  codec: string;
  /** avcC 박스 내용 */
  description: Uint8Array;
  width: number;
  height: number;
  timescale: number;
  /** 디코드 순서. timestamp·duration은 µs */
  samples: { data: Uint8Array; timestamp: number; duration: number; key: boolean }[];
}

interface Box {
  type: string;
  /** 헤더 다음 내용의 시작·끝 */
  start: number;
  end: number;
}

function boxes(dv: DataView, start: number, end: number): Box[] {
  const out: Box[] = [];
  let p = start;
  while (p + 8 <= end) {
    let size = dv.getUint32(p);
    const type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
    let header = 8;
    if (size === 1) {
      if (p + 16 > end) break;
      size = Number(dv.getBigUint64(p + 8));
      header = 16;
    } else if (size === 0) {
      size = end - p;
    }
    if (size < header || p + size > end) break;
    out.push({ type, start: p + header, end: p + size });
    p += size;
  }
  return out;
}

function child(dv: DataView, parent: Box, type: string, from = parent.start): Box | undefined {
  return boxes(dv, from, parent.end).find((b) => b.type === type);
}

function need(b: Box | undefined, name: string): Box {
  if (!b) throw new Error(`mp4: ${name} 박스가 없어요`);
  return b;
}

export function demuxMp4(buf: ArrayBuffer): Mp4Track {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const top = boxes(dv, 0, buf.byteLength);
  if (top.some((b) => b.type === 'moof')) throw new Error('mp4: fragmented mp4는 지원하지 않아요');
  const moov = need(top.find((b) => b.type === 'moov'), 'moov');
  if (child(dv, moov, 'mvex')) throw new Error('mp4: fragmented mp4는 지원하지 않아요');

  let trak: Box | undefined;
  let mdia: Box | undefined;
  for (const t of boxes(dv, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const m = child(dv, t, 'mdia');
    const hdlr = m && child(dv, m, 'hdlr');
    if (m && hdlr && String.fromCharCode(...u8.subarray(hdlr.start + 8, hdlr.start + 12)) === 'vide') {
      trak = t;
      mdia = m;
      break;
    }
  }
  if (!trak || !mdia) throw new Error('mp4: video 트랙이 없어요');

  const mdhd = need(child(dv, mdia, 'mdhd'), 'mdhd');
  const timescale = dv.getUint8(mdhd.start) === 1 ? dv.getUint32(mdhd.start + 20) : dv.getUint32(mdhd.start + 12);
  if (!timescale) throw new Error('mp4: timescale이 0이에요');

  const minf = need(child(dv, mdia, 'minf'), 'minf');
  const stbl = need(child(dv, minf, 'stbl'), 'stbl');

  // stsd: avc1/avc3 + avcC
  const stsd = need(child(dv, stbl, 'stsd'), 'stsd');
  const entry = boxes(dv, stsd.start + 8, stsd.end)[0];
  if (!entry || (entry.type !== 'avc1' && entry.type !== 'avc3')) {
    throw new Error(`mp4: 지원하지 않는 코덱이에요(${entry?.type ?? '없음'})`);
  }
  const width = dv.getUint16(entry.start + 24);
  const height = dv.getUint16(entry.start + 26);
  const avcC = need(child(dv, entry, 'avcC', entry.start + 78), 'avcC');
  const description = u8.slice(avcC.start, avcC.end);
  if (description.length < 4) throw new Error('mp4: avcC가 너무 짧아요');
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  const codec = `avc1.${hex(description[1])}${hex(description[2])}${hex(description[3])}`;

  // stsz
  const stsz = need(child(dv, stbl, 'stsz'), 'stsz');
  const fixedSize = dv.getUint32(stsz.start + 4);
  const count = dv.getUint32(stsz.start + 8);
  if (count === 0) throw new Error('mp4: 샘플이 없어요');
  const sizes: number[] = new Array(count);
  for (let i = 0; i < count; i++) sizes[i] = fixedSize || dv.getUint32(stsz.start + 12 + i * 4);

  // stts → 샘플별 duration
  const stts = need(child(dv, stbl, 'stts'), 'stts');
  const durations: number[] = [];
  const sttsN = dv.getUint32(stts.start + 4);
  for (let i = 0; i < sttsN && durations.length < count; i++) {
    const c = dv.getUint32(stts.start + 8 + i * 8);
    const d = dv.getUint32(stts.start + 12 + i * 8);
    for (let k = 0; k < c && durations.length < count; k++) durations.push(d);
  }
  while (durations.length < count) durations.push(durations[durations.length - 1] ?? 0);

  // ctts → 샘플별 composition offset
  const offsets: number[] = new Array(count).fill(0);
  const ctts = child(dv, stbl, 'ctts');
  if (ctts) {
    const n = dv.getUint32(ctts.start + 4);
    let s = 0;
    for (let i = 0; i < n && s < count; i++) {
      const c = dv.getUint32(ctts.start + 8 + i * 8);
      const o = dv.getInt32(ctts.start + 12 + i * 8);
      for (let k = 0; k < c && s < count; k++) offsets[s++] = o;
    }
  }

  // stss → 키프레임(없으면 전부)
  const stss = child(dv, stbl, 'stss');
  let keys: Set<number> | null = null;
  if (stss) {
    keys = new Set();
    const n = dv.getUint32(stss.start + 4);
    for (let i = 0; i < n; i++) keys.add(dv.getUint32(stss.start + 8 + i * 4) - 1);
  }

  // 청크 오프셋
  const stco = child(dv, stbl, 'stco');
  const co64 = child(dv, stbl, 'co64');
  const chunkBox = stco ?? co64;
  if (!chunkBox) throw new Error('mp4: stco/co64 박스가 없어요');
  const chunkCount = dv.getUint32(chunkBox.start + 4);
  const chunkOffsets: number[] = new Array(chunkCount);
  for (let i = 0; i < chunkCount; i++) {
    chunkOffsets[i] = stco ? dv.getUint32(chunkBox.start + 8 + i * 4) : Number(dv.getBigUint64(chunkBox.start + 8 + i * 8));
  }

  // stsc → 청크별 샘플 수
  const stsc = need(child(dv, stbl, 'stsc'), 'stsc');
  const stscN = dv.getUint32(stsc.start + 4);
  const runs: { first: number; per: number }[] = [];
  for (let i = 0; i < stscN; i++) {
    runs.push({ first: dv.getUint32(stsc.start + 8 + i * 12), per: dv.getUint32(stsc.start + 12 + i * 12) });
  }

  const us = (v: number) => Math.round((v * 1_000_000) / timescale);
  const samples: Mp4Track['samples'] = [];
  let s = 0;
  let dts = 0;
  let run = 0;
  for (let c = 0; c < chunkCount && s < count; c++) {
    while (run + 1 < runs.length && runs[run + 1].first <= c + 1) run++;
    let pos = chunkOffsets[c];
    for (let k = 0; k < (runs[run]?.per ?? 0) && s < count; k++, s++) {
      if (pos + sizes[s] > buf.byteLength) throw new Error('mp4: 샘플이 파일 범위를 벗어나요');
      samples.push({
        data: u8.subarray(pos, pos + sizes[s]),
        timestamp: us(dts + offsets[s]),
        duration: us(durations[s]),
        key: keys ? keys.has(s) : true,
      });
      pos += sizes[s];
      dts += durations[s];
    }
  }
  if (samples.length !== count) throw new Error('mp4: 샘플 표가 맞지 않아요');
  return { codec, description, width, height, timescale, samples };
}
