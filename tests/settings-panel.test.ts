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

  beforeEach(() => {
    enabled.clear();
    run.mockReset();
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
