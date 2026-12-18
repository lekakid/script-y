// @vitest-environment happy-dom
import twemoji from '@twemoji/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GLYPH_CLASS, GLYPH_FAMILY, buildGlyphCss } from '@/features/emoji-glyph/css';
import { GLYPH_RANGES, buildGlyphRegex, glyphRange } from '@/features/emoji-glyph/ranges';
import { AssetMissingError, TWEMOJI_CLASS, findEmoji, handleCopy, onUnavailable, setLoader } from '@/features/emoji-glyph/twemoji';
import { handleUnavailable, processText, processTree, restoreAll, setEmojiEnabled } from '@/features/emoji-glyph/wrap';

const requestText = vi.hoisted(() => vi.fn());
vi.mock('@/features/emoji-glyph/gm-request', () => ({ requestText }));

const SAM = 'ࠫ';
const SUP = '⸝';

describe('ranges', () => {
  it('range 문자열에서 start/end를 만든다', () => {
    const r = glyphRange('U+2E00-2E7F', ['x']);
    expect([r.start, r.end]).toEqual([0x2e00, 0x2e7f]);
    const s = glyphRange('U+2E1D', ['x']);
    expect([s.start, s.end]).toEqual([0x2e1d, 0x2e1d]);
    expect(() => glyphRange('2E00', [])).toThrow();
  });
  it('정규식은 범위 경계를 정확히 맞춘다', () => {
    const re = () => buildGlyphRegex(GLYPH_RANGES);
    for (const c of [0x2e00, 0x2e7f, 0x0800, 0x083f]) expect(re().test(String.fromCodePoint(c))).toBe(true);
    for (const c of [0x2dff, 0x2e80, 0x07ff, 0x0840, 0x41, 0xac00]) expect(re().test(String.fromCodePoint(c))).toBe(false);
  });
  it('run 모드는 연속 문자를 묶는다', () => {
    expect('aࠫࠫb'.match(buildGlyphRegex(GLYPH_RANGES, true))).toEqual(['ࠫࠫ']);
  });
});

describe('buildGlyphCss', () => {
  const css = buildGlyphCss(GLYPH_RANGES);
  it('local 이름과 unicode-range를 담는다', () => {
    expect(css).toContain(`font-family:"${GLYPH_FAMILY}"`);
    expect(css).toContain('local("Segoe UI Symbol"),local("SegoeUISymbol")');
    expect(css).toContain('unicode-range:U+2E00-2E7F');
    expect(css).toContain('local("Noto Sans Samaritan Regular"),local("NotoSansSamaritan-Regular")');
    expect(css).toContain('unicode-range:U+0800-083F');
  });
  it('내장 폰트는 local 뒤에 woff2 data URL로 붙는다', () => {
    expect(css).toMatch(/local\("NotoSansSamaritan-Regular"\),url\("data:font\/woff2;base64,[A-Za-z0-9+/=]+"\) format\("woff2"\);unicode-range:U\+0800-083F/);
    expect(css).toContain('local("SegoeUISymbol");unicode-range:U+2E00-2E7F');
  });
  it('embed가 없으면 local만 쓴다', () => {
    expect(buildGlyphCss([glyphRange('U+2E1D', ['A'])])).toContain('src:local("A");');
  });
  it('클래스 규칙은 굵기·기울임을 건드리지 않는다', () => {
    expect(css).toContain(`.${GLYPH_CLASS}{font-family:"${GLYPH_FAMILY}" !important}`);
    expect(css).not.toMatch(/font-(weight|style)/);
  });
});

describe('wrap', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    restoreAll();
    root.remove();
  });

  const text = `( ${SAM}a ${SUP}${SUP} )`;
  const spans = () => Array.from(root.querySelectorAll(`span.${GLYPH_CLASS}`));

  it('나눠도 부모 textContent가 같고 span 안에는 대상 문자만 있다', () => {
    root.innerHTML = `<p>${text}</p>`;
    processTree(root);
    const p = root.querySelector('p')!;
    expect(p.textContent).toBe(text);
    expect(spans().map((s) => s.textContent)).toEqual([SAM, `${SUP}${SUP}`]);
  });

  it('맨 앞이 대상 문자면 원래 노드는 빈 문자열이 된다', () => {
    root.innerHTML = `<p>${SAM}a</p>`;
    const t = root.querySelector('p')!.firstChild as Text;
    processTree(root);
    expect(root.querySelector('p')!.firstChild).toBe(t);
    expect(t.nodeValue).toBe('');
    expect(root.textContent).toBe(`${SAM}a`);
  });

  it('제외 요소와 contenteditable은 처리하지 않는다', () => {
    root.innerHTML = `<code>${SAM}</code><pre>${SAM}</pre><textarea>${SAM}</textarea><div contenteditable="true">${SAM}</div><svg><text>${SAM}</text></svg>`;
    processTree(root);
    expect(spans()).toHaveLength(0);
  });

  it('원래 노드 값이 바뀐 뒤 다시 처리해도 중복이 없다', () => {
    root.innerHTML = `<p>a${SAM}b</p>`;
    const p = root.querySelector('p')!;
    const t = p.firstChild as Text;
    processTree(root);
    processText(t); // 변화 없음: 그대로
    expect(spans()).toHaveLength(1);
    t.nodeValue = `x${SUP}y${SUP}z`;
    processText(t);
    expect(p.textContent).toBe(`x${SUP}y${SUP}z`);
    expect(spans()).toHaveLength(2);
    expect(p.childNodes).toHaveLength(5);
  });

  it('원래 노드가 떨어지면 붙인 노드도 지운다', () => {
    root.innerHTML = `<p>a${SAM}b</p>`;
    const p = root.querySelector('p')!;
    const t = p.firstChild as Text;
    processTree(root);
    p.removeChild(t);
    processText(t);
    expect(p.textContent).toBe('');
  });

  it('restoreAll 뒤 원래 구조로 돌아온다', () => {
    root.innerHTML = `<p>${text}</p>`;
    const p = root.querySelector('p')!;
    const t = p.firstChild as Text;
    processTree(root);
    restoreAll();
    expect(p.childNodes).toHaveLength(1);
    expect(p.firstChild).toBe(t);
    expect(t.nodeValue).toBe(text);
  });
});

const tick = () => new Promise((r) => setTimeout(r, 0));
/** img는 alt로 바꿔 읽은 텍스트 */
function textWithAlt(el: Node): string {
  let out = '';
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) out += n.nodeValue;
    else if ((n as Element).tagName === 'IMG') out += (n as HTMLImageElement).alt;
    else out += textWithAlt(n);
  });
  return out;
}

describe('이모지 나누기', () => {
  let root: HTMLElement;
  beforeEach(() => {
    setLoader(() => new Promise<string>(() => {})); // 끝나지 않는 로더: 자리표시자 상태 유지
    setEmojiEnabled(true);
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    restoreAll();
    root.remove();
    setLoader();
  });
  const imgs = () => Array.from(root.querySelectorAll<HTMLImageElement>(`img.${TWEMOJI_CLASS}`));
  const run = (text: string) => {
    root.innerHTML = `<p>${text}</p>`;
    processTree(root);
    return root.querySelector('p')!;
  };

  it.each([
    ['😀', '1f600'],
    ['👍🏽', '1f44d-1f3fd'],
    ['👨‍👩‍👧', '1f468-200d-1f469-200d-1f467'],
    ['🇰🇷', '1f1f0-1f1f7'],
    ['❤️', '2764'],
    ['1️⃣', '31-20e3'],
  ])('%s 하나가 img 하나가 된다(코드 %s)', (emoji, code) => {
    const p = run(`a${emoji}b`);
    expect(imgs()).toHaveLength(1);
    expect(imgs()[0].alt).toBe(emoji);
    expect(imgs()[0].getAttribute('data-y-twemoji')).toBe(code);
    expect(imgs()[0].getAttribute('draggable')).toBe('false');
    expect(textWithAlt(p)).toBe(`a${emoji}b`);
  });

  it('숫자·#·©·™는 twemoji.parse와 같은 결과다', () => {
    // 같은 판별: 기준은 twemoji.replace가 잡는 조각 중 parse가 코드를 만들어 주는 것
    const expected = (t: string): string[] => {
      const found: string[] = [];
      twemoji.parse(t, (id) => {
        if (id) found.push(id);
        return false;
      });
      return found;
    };
    for (const t of ['1 # * © ™ 0', '©️ ™️ #️⃣ 1️⃣', 'a\uFE0Fb', '❤ ❤️ ☺ ☺️']) {
      expect(findEmoji(t).map((m) => m.code)).toEqual(expected(t));
    }
    run('1 # * © ™ 0');
    expect(imgs()).toHaveLength(0);
    run('©️ ™️');
    expect(imgs()).toHaveLength(2);
  });

  it('여러 이모지·글자가 섞여도 alt를 합치면 원문이고 되돌리면 원래 노드가 복원된다', () => {
    const text = '가😀나👍🏽다🇰🇷';
    root.innerHTML = `<p>${text}</p>`;
    const p = root.querySelector('p')!;
    const t = p.firstChild as Text;
    processTree(root);
    expect(imgs()).toHaveLength(3);
    expect(textWithAlt(p)).toBe(text);
    restoreAll();
    expect(p.childNodes).toHaveLength(1);
    expect(p.firstChild).toBe(t);
    expect(t.nodeValue).toBe(text);
    expect(imgs()).toHaveLength(0);
  });

  it('이모지와 특수 문자가 섞인 문자열을 모두 나눈다', () => {
    const text = `(${SAM}😀${SUP}${SUP}👍)`;
    const p = run(text);
    expect(imgs()).toHaveLength(2);
    expect(Array.from(root.querySelectorAll(`span.${GLYPH_CLASS}`)).map((s) => s.textContent)).toEqual([SAM, `${SUP}${SUP}`]);
    expect(textWithAlt(p)).toBe(text);
  });

  it('이모지를 끄면 img를 만들지 않고 특수 문자는 그대로 처리한다', () => {
    setEmojiEnabled(false);
    const p = run(`😀${SAM}`);
    expect(imgs()).toHaveLength(0);
    expect(root.querySelectorAll(`span.${GLYPH_CLASS}`)).toHaveLength(1);
    expect(p.textContent).toBe(`😀${SAM}`);
  });

  it('제외 요소 안의 이모지는 처리하지 않는다', () => {
    root.innerHTML = '<code>😀</code><textarea>😀</textarea><div contenteditable="true">😀</div>';
    processTree(root);
    expect(imgs()).toHaveLength(0);
  });

  it('우리가 만든 img는 다시 처리해도 늘지 않는다', () => {
    run('😀😀');
    processTree(root);
    processTree(root);
    expect(imgs()).toHaveLength(2);
  });

  it('이미지가 도착하면 같은 코드의 모든 img src를 data URL로 바꾼다', async () => {
    setLoader(async (code) => `data:image/svg+xml;charset=utf-8,${code}`);
    run('😀 a 😀');
    expect(imgs().every((i) => i.src.startsWith('data:image/gif'))).toBe(true);
    await tick();
    expect(imgs().map((i) => i.src)).toEqual(['data:image/svg+xml;charset=utf-8,1f600', 'data:image/svg+xml;charset=utf-8,1f600']);
    // 캐시 뒤에 만든 img는 처음부터 data URL
    run('😀');
    expect(imgs()[0].src).toContain('1f600');
  });

  it('로더는 코드마다 한 번만 호출한다', async () => {
    const loader = vi.fn(async () => 'data:image/svg+xml,x');
    setLoader(loader);
    run('😀😀👍');
    await tick();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('missing(404)이면 해당 이모지를 글자로 되돌리고 다시 이모지로 만들지 않는다', async () => {
    setLoader(async (code) => {
      if (code === '1f600') throw new AssetMissingError(code);
      return 'data:image/svg+xml,ok';
    });
    const off = onUnavailable(handleUnavailable);
    const text = `가😀나👍${SAM}`;
    const p = run(text);
    await tick();
    expect(imgs().map((i) => i.alt)).toEqual(['👍']);
    expect(textWithAlt(p)).toBe(text);
    expect(root.querySelectorAll(`span.${GLYPH_CLASS}`)).toHaveLength(1);
    // 같은 코드는 이후에도 글자로 남는다
    run('😀');
    expect(imgs()).toHaveLength(0);
    expect(root.textContent).toBe('😀');
    off();
  });

  it('네트워크 오류는 한 번 다시 시도하고 두 번 실패하면 글자로 남는다', async () => {
    const loader = vi.fn(async () => {
      throw new Error('network');
    });
    setLoader(loader);
    const off = onUnavailable(handleUnavailable);
    const p = run('a😀b');
    await tick();
    await tick();
    await tick();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(imgs()).toHaveLength(0);
    expect(p.textContent).toBe('a😀b');
    off();
  });
});

describe('handleCopy', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    restoreAll();
  });
  function copyEvent() {
    const data: Record<string, string> = {};
    const ev = { clipboardData: { setData: (k: string, v: string) => (data[k] = v) }, preventDefault: vi.fn() } as unknown as ClipboardEvent;
    return { ev, data };
  }
  it('선택 안에 우리 img가 없으면 아무것도 하지 않는다', () => {
    document.body.innerHTML = '<p id="a">hello</p>';
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('a')!);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    const { ev, data } = copyEvent();
    handleCopy(ev);
    expect(ev.preventDefault).not.toHaveBeenCalled();
    expect(data).toEqual({});
  });
  it('선택 안의 img는 alt 텍스트로 바꿔 text/plain, text/html에 넣는다', () => {
    document.body.innerHTML = `<p id="a">x<img class="${TWEMOJI_CLASS}" alt="😀" src="data:,">y</p>`;
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('a')!);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    const { ev, data } = copyEvent();
    handleCopy(ev);
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(data['text/html']).toBe('x😀y');
    expect(data['text/plain']).toContain('😀');
  });
});

describe('기본 로더(GM 요청)', () => {
  afterEach(() => {
    restoreAll();
    document.body.innerHTML = '';
    setLoader();
    requestText.mockReset();
  });
  it('200이면 SVG를 data URL로, 404면 missing으로 처리한다', async () => {
    requestText.mockImplementation(async (url: string) =>
      url.endsWith('/1f600.svg') ? { status: 200, text: '<svg a="1"/>' } : { status: 404, text: '' },
    );
    setEmojiEnabled(true);
    const off = onUnavailable(handleUnavailable);
    document.body.innerHTML = '<p>😀👍</p>';
    processTree(document.body);
    await tick();
    expect(requestText).toHaveBeenCalledWith('https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg/1f600.svg', 15000);
    const imgs = document.querySelectorAll<HTMLImageElement>(`img.${TWEMOJI_CLASS}`);
    expect(imgs).toHaveLength(1);
    expect(imgs[0].src).toBe('data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg a="1"/>'));
    expect(document.body.textContent).toContain('👍');
    off();
  });
});
