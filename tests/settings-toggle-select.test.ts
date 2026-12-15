import { describe, expect, it, vi } from 'vitest';
import {
  createSettings,
  getSettingsSections,
  readRange,
  readSelect,
  readToggle,
  writeRange,
  writeSelect,
  writeToggle,
  type SettingsItem,
} from '../src/core/settings';
import type { ScopedStorage } from '../src/lib/storage';

function memStorage(init: Record<string, unknown> = {}): ScopedStorage {
  const m = new Map(Object.entries(init));
  return {
    get: <T>(k: string, d: T) => (m.has(k) ? (m.get(k) as T) : d),
    set: (k, v) => void m.set(k, v),
  };
}

type Toggle = Extract<SettingsItem, { kind: 'toggle' }>;
type Select = Extract<SettingsItem, { kind: 'select' }>;
type Range = Extract<SettingsItem, { kind: 'range' }>;

describe('toggle/select 등록', () => {
  it('섹션에 항목이 들어가고 dispose하면 사라진다', () => {
    const h = createSettings('t1', 'T', memStorage());
    h.api.toggle({ key: 'a', label: 'A', default: false, group: 'g' });
    h.api.select({ key: 'b', label: 'B', default: '', options: [{ value: '', label: '기본' }] });
    const sec = getSettingsSections().find((s) => s.featureId === 't1')!;
    expect(sec.items.map((i) => i.kind)).toEqual(['toggle', 'select']);
    h.dispose();
    expect(getSettingsSections().find((s) => s.featureId === 't1')).toBeUndefined();
  });
});

describe('toggle', () => {
  const mk = (stored?: unknown, onChange?: (v: boolean) => void): Toggle => {
    const h = createSettings('t2', 'T', memStorage(stored === undefined ? {} : { a: stored }));
    h.api.toggle({ key: 'a', label: 'A', default: true, onChange });
    const item = getSettingsSections().find((s) => s.featureId === 't2')!.items[0] as Toggle;
    h.dispose();
    return item;
  };
  it('저장값이 없거나 boolean이 아니면 default', () => {
    expect(readToggle(mk())).toBe(true);
    expect(readToggle(mk('yes'))).toBe(true);
    expect(readToggle(mk(false))).toBe(false);
  });
  it('write 후 저장되고 onChange 호출', () => {
    const fn = vi.fn();
    const item = mk(undefined, fn);
    expect(writeToggle(item, false)).toBe(false);
    expect(readToggle(item)).toBe(false);
    expect(fn).toHaveBeenCalledWith(false);
  });
});

describe('select', () => {
  const options = [
    { value: '', label: '기본' },
    { value: '700', label: '700' },
  ];
  const mk = (stored?: unknown, onChange?: (v: string) => void): Select => {
    const h = createSettings('t3', 'T', memStorage(stored === undefined ? {} : { w: stored }));
    h.api.select({ key: 'w', label: 'W', default: '', options, onChange });
    const item = getSettingsSections().find((s) => s.featureId === 't3')!.items[0] as Select;
    h.dispose();
    return item;
  };
  it('options에 없는 저장값은 default', () => {
    expect(readSelect(mk())).toBe('');
    expect(readSelect(mk('999'))).toBe('');
    expect(readSelect(mk(5))).toBe('');
    expect(readSelect(mk('700'))).toBe('700');
  });
  it('write: 유효하지 않은 값은 default로 저장, onChange 호출', () => {
    const fn = vi.fn();
    const item = mk(undefined, fn);
    expect(writeSelect(item, '700')).toBe('700');
    expect(fn).toHaveBeenLastCalledWith('700');
    expect(writeSelect(item, 'zzz')).toBe('');
    expect(readSelect(item)).toBe('');
    expect(fn).toHaveBeenLastCalledWith('');
  });
});

describe('range', () => {
  const values = [0, 100, 1000];
  const mk = (stored?: unknown, onChange?: (v: number) => void): Range => {
    const h = createSettings('t4', 'T', memStorage(stored === undefined ? {} : { r: stored }));
    h.api.range({ key: 'r', label: 'R', default: 0, values, onChange });
    const item = getSettingsSections().find((s) => s.featureId === 't4')!.items[0] as Range;
    h.dispose();
    return item;
  };
  it('number이고 values에 있는 저장값만 인정, 아니면 default', () => {
    expect(readRange(mk())).toBe(0);
    expect(readRange(mk('100'))).toBe(0);
    expect(readRange(mk(999))).toBe(0);
    expect(readRange(mk(1000))).toBe(1000);
  });
  it('write: values에 없는 값은 default로 저장, onChange 호출', () => {
    const fn = vi.fn();
    const item = mk(undefined, fn);
    expect(writeRange(item, 100)).toBe(100);
    expect(readRange(item)).toBe(100);
    expect(fn).toHaveBeenLastCalledWith(100);
    expect(writeRange(item, 7)).toBe(0);
    expect(readRange(item)).toBe(0);
    expect(fn).toHaveBeenLastCalledWith(0);
  });
});
