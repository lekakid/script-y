// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bus, type AppEvents } from '../src/core/events';
import { observeSsrScripts } from '../src/x/ssr-observe';

type G = AppEvents['x:graphql'];

const tick = () => new Promise((r) => setTimeout(r, 0));
const payload = (obj: unknown) => `($R=>$R[1].next($R[2]=${JSON.stringify(JSON.stringify(obj))}))($R["tsr"])`;

describe('observeSsrScripts', () => {
  let got: G[];
  let off: () => void;
  let stop: () => void;
  beforeEach(() => {
    got = [];
    off = bus.on('x:graphql', (p) => got.push(p));
    document.body.innerHTML = '';
    stop = observeSsrScripts();
  });
  afterEach(() => {
    off();
    stop();
  });

  it('텍스트를 나중에 채운 script는 삭제 시점의 완전한 텍스트로 한 번만 emit', async () => {
    const obj = { media_entities2: [{ id: 'm' }] };
    const s = document.createElement('script');
    s.textContent = '($R=>$R[1].next($R[2]="부분';
    document.body.append(s);
    await tick();
    expect(got).toEqual([]); // 추가 시점엔 읽지 않는다
    s.textContent = payload(obj);
    s.remove();
    await tick();
    expect(got).toHaveLength(1);
    expect(got[0].operation).toBe('ssr');
    expect(got[0].json).toEqual(obj);
  });

  it('상위 요소와 함께 삭제돼도 하위 script를 읽는다', async () => {
    const obj = { extended_entities: 1 };
    const div = document.createElement('div');
    const s = document.createElement('script');
    s.textContent = payload(obj);
    div.append(s);
    document.body.append(div);
    div.remove();
    await tick();
    expect(got.map((g) => g.json)).toEqual([obj]);
  });

  it('미디어 키가 없는 script와 src 있는 script는 무시', async () => {
    const a = document.createElement('script');
    a.textContent = payload({ a: 1 });
    const b = document.createElement('script');
    b.src = 'https://x.com/a.js';
    b.textContent = payload({ media_entities2: 1 });
    document.body.append(a, b);
    a.remove();
    b.remove();
    await tick();
    expect(got).toEqual([]);
  });
});
