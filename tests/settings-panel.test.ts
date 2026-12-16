// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Feature } from '../src/core/feature';
import { createSettings } from '../src/core/settings';
import type { ScopedStorage } from '../src/lib/storage';

const enabled = new Map<string, boolean>();
vi.mock('../src/core/registry', () => ({
  isFeatureEnabled: (f: Feature) => enabled.get(f.id) ?? f.defaultEnabled,
  setFeatureEnabled: (id: string, v: boolean) => void enabled.set(id, v),
}));
vi.mock('../src/lib/toast', () => ({ toast: vi.fn() }));
vi.mock('../src/ui/report-mode', () => ({
  isReportMode: () => false,
  setReportMode: vi.fn(),
  startPicker: vi.fn(),
  buildReport: () => '',
}));
vi.mock('../src/lib/script-info', () => ({
  getScriptInfo: () => ({ name: 'Y', version: '0.0.1', handler: 'Tampermonkey', handlerVersion: '5.0' }),
}));

const { openSettingsPanel, closeSettingsPanel } = await import('../src/ui/settings-panel');

function memStorage(): ScopedStorage & { m: Map<string, unknown> } {
  const m = new Map<string, unknown>();
  return {
    m,
    get: <T>(k: string, d: T) => (m.has(k) ? (m.get(k) as T) : d),
    set: (k, v) => void m.set(k, v),
  };
}

const feat = (id: string, name: string, defaultEnabled = true): Feature => ({
  id,
  name,
  defaultEnabled,
  setup: () => {},
});

const shadow = () => document.getElementById('y-root')!.shadowRoot!;
const q = <T extends Element = HTMLElement>(sel: string) => shadow().querySelector<T>(sel)!;
const qa = (sel: string) => [...shadow().querySelectorAll<HTMLElement>(sel)];

describe('설정 패널', () => {
  const a = feat('pa', '기능 A');
  const b = feat('pb', '기능 B');
  const off = feat('pc', '기능 C', false);
  let sa: ScopedStorage & { m: Map<string, unknown> };
  let handles: { dispose(): void }[] = [];
  const run = vi.fn();
  const rangeChange = vi.fn();

  beforeEach(() => {
    enabled.clear();
    run.mockReset();
    rangeChange.mockReset();
    sa = memStorage();
    const ha = createSettings('pa', '기능 A', sa);
    ha.api.toggle({ key: 't1', label: 'T1', default: false, group: '메뉴', layout: 'grid' });
    ha.api.toggle({ key: 't2', label: 'T2', default: false, group: '메뉴', layout: 'grid' });
    ha.api.toggle({ key: 't3', label: 'T3', default: false, group: '메뉴', layout: 'grid' });
    ha.api.select({
      key: 's',
      label: '폭',
      default: 'a',
      display: 'segmented',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
    });
    ha.api.range({
      key: 'r',
      label: '기준',
      default: 0,
      values: [0, 100, 1000],
      format: (v) => (v === 0 ? '없음' : `${v} 미만`),
      hint: '범위 설명',
      onChange: rangeChange,
    });
    ha.api.action({ label: '편집 시작', prominent: true, closePanel: true, description: '설명', run });
    const hb = createSettings('pb', '기능 B', memStorage());
    hb.api.text({ key: 'x', label: 'X', default: 'd' });
    handles = [ha, hb];
  });

  afterEach(() => {
    closeSettingsPanel();
    handles.forEach((h) => h.dispose());
  });

  it('featureId 탭을 열고, 모르는 id면 첫 기능을 연다', () => {
    openSettingsPanel([a, b], 'pb');
    expect(q('.y-hinfo h3').textContent).toBe('기능 B');
    openSettingsPanel([a, b], 'nope');
    expect(q('.y-hinfo h3').textContent).toBe('기능 A');
    expect(qa('.y-overlay')).toHaveLength(1);
  });

  it('토글 스위치가 저장값을 바꾸고 grid는 한 2열 묶음이 된다', () => {
    openSettingsPanel([a, b], 'pa');
    expect(qa('.y-grid')).toHaveLength(1);
    expect(qa('.y-grid > .y-row')).toHaveLength(3);
    expect(qa('.y-gh').map((e) => e.textContent)).toEqual(['메뉴']);
    const sw = q('.y-grid .y-sw');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    sw.click();
    expect(sa.m.get('t1')).toBe(true);
    expect(sw.getAttribute('aria-checked')).toBe('true');
  });

  it('segmented 선택이 저장된다', () => {
    openSettingsPanel([a], 'pa');
    const radios = qa('.y-seg [role=radio]');
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    radios[1].click();
    expect(sa.m.get('s')).toBe('b');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
  });

  it('range는 라벨·값 표시·hint를 그리고, input은 표시만, change는 저장한다', () => {
    openSettingsPanel([a], 'pa');
    const input = q<HTMLInputElement>('input.y-range');
    expect(input.max).toBe('2');
    expect(input.value).toBe('0');
    expect(q('.y-rval').textContent).toBe('없음');
    expect(input.closest('.y-row')!.querySelector('.y-label')!.textContent).toBe('기준');
    expect(input.closest('.y-row')!.querySelector('p.y-sub')!.textContent).toBe('범위 설명');
    input.value = '2';
    input.dispatchEvent(new Event('input'));
    expect(q('.y-rval').textContent).toBe('1000 미만');
    expect(input.getAttribute('aria-valuetext')).toBe('1000 미만');
    expect(sa.m.has('r')).toBe(false);
    expect(rangeChange).not.toHaveBeenCalled();
    input.dispatchEvent(new Event('change'));
    expect(sa.m.get('r')).toBe(1000);
    expect(rangeChange).toHaveBeenCalledWith(1000);
  });

  it('range는 저장된 값 위치로 시작한다', () => {
    sa.m.set('r', 100);
    openSettingsPanel([a], 'pa');
    expect(q<HTMLInputElement>('input.y-range').value).toBe('1');
    expect(q('.y-rval').textContent).toBe('100 미만');
  });

  it('closePanel 액션은 패널을 닫고 run을 부른다', () => {
    openSettingsPanel([a], 'pa');
    q('.y-cta .y-btn').click();
    expect(run).toHaveBeenCalledTimes(1);
    expect(qa('.y-overlay')).toHaveLength(0);
  });

  it('기능 스위치는 저장하고 새로고침 안내를 보인다', () => {
    openSettingsPanel([a, off], 'pc');
    expect(q('.y-empty').textContent).toContain('꺼져 있습니다');
    expect(q('.y-reload').classList.contains('y-show')).toBe(false);
    q('.y-head .y-sw').click();
    expect(enabled.get('pc')).toBe(true);
    expect(q('.y-reload').classList.contains('y-show')).toBe(true);
    expect(qa('.y-dot')[1].classList.contains('y-off')).toBe(false);
  });

  it('Esc로 닫힌다', () => {
    openSettingsPanel([a]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(qa('.y-overlay')).toHaveLength(0);
  });
});

describe('설정 패널: collapsesGroup 접기', () => {
  const f = feat('pf', '기능 F');
  let s: ScopedStorage & { m: Map<string, unknown> };
  let h: ReturnType<typeof createSettings>;

  const setup = (stored?: boolean) => {
    s = memStorage();
    if (stored !== undefined) s.m.set('all', stored);
    h = createSettings('pf', '기능 F', s);
    h.api.toggle({ key: 'all', label: '전체', default: false, group: '사이드바', collapsesGroup: true });
    h.api.toggle({ key: 'b1', label: 'B1', default: false, group: '사이드바', layout: 'grid' });
    h.api.toggle({ key: 'b2', label: 'B2', default: false, group: '사이드바', layout: 'grid' });
    h.api.toggle({ key: 'other', label: '다른', default: false, group: '다른 그룹' });
  };

  afterEach(() => {
    closeSettingsPanel();
    h.dispose();
  });

  it('저장값이 켜져 있으면 처음부터 접히고 inert', () => {
    setup(true);
    openSettingsPanel([f], 'pf');
    const fold = q('.y-fold');
    expect(fold.classList.contains('y-folded')).toBe(true);
    expect(fold.hasAttribute('inert')).toBe(true);
    expect(fold.getAttribute('aria-hidden')).toBe('true');
  });

  it('스위치 클릭으로 접고 펼치며 저장한다', () => {
    setup(false);
    openSettingsPanel([f], 'pf');
    const fold = q('.y-fold');
    const sw = q('.y-body .y-sw');
    expect(sw.getAttribute('aria-controls')).toBe(fold.id);
    expect(fold.classList.contains('y-folded')).toBe(false);
    expect(fold.hasAttribute('inert')).toBe(false);
    sw.click();
    expect(s.m.get('all')).toBe(true);
    expect(fold.classList.contains('y-folded')).toBe(true);
    expect(fold.hasAttribute('inert')).toBe(true);
    sw.click();
    expect(s.m.get('all')).toBe(false);
    expect(fold.classList.contains('y-folded')).toBe(false);
    expect(fold.hasAttribute('inert')).toBe(false);
    expect(fold.hasAttribute('aria-hidden')).toBe(false);
  });

  it('group이 다른 다음 항목은 래퍼 밖에 있다', () => {
    setup(false);
    openSettingsPanel([f], 'pf');
    const fold = q('.y-fold');
    const labels = qa('.y-t > div').map((e) => e.textContent);
    expect(labels).toEqual(['전체', 'B1', 'B2', '다른']);
    const other = qa('.y-row').find((r) => r.textContent === '다른')!;
    expect(fold.contains(other)).toBe(false);
    expect(fold.querySelectorAll('.y-row')).toHaveLength(2);
  });

  it('래퍼 안 grid 토글도 저장한다', () => {
    setup(false);
    openSettingsPanel([f], 'pf');
    expect(qa('.y-fold .y-grid')).toHaveLength(1);
    q('.y-fold .y-grid .y-sw').click();
    expect(s.m.get('b1')).toBe(true);
  });
});
