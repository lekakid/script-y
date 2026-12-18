import type { ScopedStorage } from '@/lib/storage';

/**
 * 기능별 설정 섹션 레지스트리. 기능은 setup에서 ctx.settings로 항목을 등록하고,
 * 설정 패널(ui/settings-panel)은 getSettingsSections()로 읽어 그린다.
 * 기능이 정리(stop)되면 그 기능의 섹션도 사라진다.
 */

export interface TextSettingOptions {
  /** ctx.storage 키 */
  key: string;
  label: string;
  /** 값이 없거나 공백뿐이면 이 값으로 취급·저장 */
  default: string;
  hint?: string;
  /** true면 여러 줄 입력(textarea). Enter는 줄바꿈, 저장은 blur·Ctrl+Enter. 저장값은 줄바꿈을 포함한 문자열 하나 */
  multiline?: boolean;
  /** 입력값에 대한 미리보기 문자열(예: 예시 파일명). 예외를 던지면 미리보기를 숨긴다. */
  preview?: (value: string) => string;
  /** 저장 직후 호출 */
  onChange?: (value: string) => void;
}

export interface ActionSettingOptions {
  label: string;
  /** 있으면 실행 전에 패널 안에서 이 문구로 한 번 더 확인 */
  confirm?: string;
  /** 버튼과 함께 보여 줄 설명 */
  description?: string;
  /** true면 강조 카드로 그린다(섹션의 주요 동작) */
  prominent?: boolean;
  /** true면 run 전에 설정 패널을 닫는다 */
  closePanel?: boolean;
  /** 같은 섹션 안에서 항목을 묶는 소제목 */
  group?: string;
  /** 버튼 옆 보조 정보(예: "1234개"). 패널을 그릴 때마다 호출 */
  badge?: () => string;
  /** danger면 위험 색으로 표시 */
  tone?: 'default' | 'danger';
  run: () => void | Promise<void>;
}

export interface ToggleSettingOptions {
  /** ctx.storage 키 */
  key: string;
  label: string;
  default: boolean;
  hint?: string;
  /** 같은 섹션 안에서 항목을 묶는 소제목. 직전 항목과 group이 다르면 패널이 소제목을 그린다. */
  group?: string;
  /** 'grid'면 같은 group 안에서 이어진 grid 항목끼리 2열로 배치(짧은 라벨용) */
  layout?: 'grid';
  /** true면 이 토글이 켜져 있는 동안 같은 group에서 뒤따르는 항목을 접는다(설정값은 그대로 둔다) */
  collapsesGroup?: boolean;
  /** 저장 직후 호출 */
  onChange?: (value: boolean) => void;
}

export interface SelectSettingOptions {
  /** ctx.storage 키 */
  key: string;
  label: string;
  default: string;
  options: { value: string; label: string }[];
  hint?: string;
  group?: string;
  /** 'segmented'면 이어 붙인 버튼 막대로, 기본('list')은 드롭다운으로 그린다 */
  display?: 'list' | 'segmented';
  /** 저장 직후 호출 */
  onChange?: (value: string) => void;
}

export interface RangeSettingOptions {
  /** ctx.storage 키 */
  key: string;
  label: string;
  default: number;
  /** 고를 수 있는 값 목록(슬라이더 눈금 순서). 저장은 값 자체를 한다. */
  values: number[];
  /** 현재 값 표시 문자열(없으면 String(value)) */
  format?: (value: number) => string;
  hint?: string;
  group?: string;
  /** 저장 직후 호출 */
  onChange?: (value: number) => void;
}

export type SettingsItem =
  | ({ kind: 'text'; storage: ScopedStorage } & TextSettingOptions)
  | ({ kind: 'toggle'; storage: ScopedStorage } & ToggleSettingOptions)
  | ({ kind: 'select'; storage: ScopedStorage } & SelectSettingOptions)
  | ({ kind: 'range'; storage: ScopedStorage } & RangeSettingOptions)
  | ({ kind: 'action' } & ActionSettingOptions);

export interface SettingsSection {
  featureId: string;
  featureName: string;
  items: SettingsItem[];
}

export interface SettingsApi {
  text(opts: TextSettingOptions): void;
  action(opts: ActionSettingOptions): void;
  toggle(opts: ToggleSettingOptions): void;
  select(opts: SelectSettingOptions): void;
  range(opts: RangeSettingOptions): void;
}

const sections = new Map<string, SettingsSection>();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  });
}

/** registry 전용: 기능 setup마다 하나 만들고, 정리할 때 dispose */
export function createSettings(
  featureId: string,
  featureName: string,
  storage: ScopedStorage,
): { api: SettingsApi; dispose(): void } {
  const section: SettingsSection = { featureId, featureName, items: [] };
  sections.set(featureId, section);
  const api: SettingsApi = {
    text(opts) {
      section.items.push({ kind: 'text', storage, ...opts });
      notify();
    },
    action(opts) {
      section.items.push({ kind: 'action', ...opts });
      notify();
    },
    toggle(opts) {
      section.items.push({ kind: 'toggle', storage, ...opts });
      notify();
    },
    select(opts) {
      section.items.push({ kind: 'select', storage, ...opts });
      notify();
    },
    range(opts) {
      section.items.push({ kind: 'range', storage, ...opts });
      notify();
    },
  };
  return {
    api,
    dispose() {
      if (sections.get(featureId) === section) sections.delete(featureId);
      notify();
    },
  };
}

/** 항목이 하나 이상인 섹션만, 등록 순서대로 */
export function getSettingsSections(): SettingsSection[] {
  return [...sections.values()].filter((s) => s.items.length > 0);
}

/** 섹션 변경 구독. 해제 함수 반환 */
export function onSettingsChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** text 항목의 현재 값(공백이면 default) */
export function readText(item: Extract<SettingsItem, { kind: 'text' }>): string {
  const v = item.storage.get<string>(item.key, item.default);
  return typeof v === 'string' && v.trim() ? v : item.default;
}

/** text 항목 저장(공백이면 default 저장) 후 onChange */
export function writeText(item: Extract<SettingsItem, { kind: 'text' }>, value: string): string {
  const next = value.trim() ? value : item.default;
  item.storage.set(item.key, next);
  item.onChange?.(next);
  return next;
}

/** toggle 항목의 현재 값(저장값이 boolean이 아니면 default) */
export function readToggle(item: Extract<SettingsItem, { kind: 'toggle' }>): boolean {
  const v = item.storage.get<boolean>(item.key, item.default);
  return typeof v === 'boolean' ? v : item.default;
}

/** toggle 항목 저장 후 onChange */
export function writeToggle(item: Extract<SettingsItem, { kind: 'toggle' }>, value: boolean): boolean {
  item.storage.set(item.key, value);
  item.onChange?.(value);
  return value;
}

/** select 항목의 현재 값(저장값이 options에 없으면 default) */
export function readSelect(item: Extract<SettingsItem, { kind: 'select' }>): string {
  const v = item.storage.get<string>(item.key, item.default);
  return typeof v === 'string' && item.options.some((o) => o.value === v) ? v : item.default;
}

/** range 항목의 현재 값(저장값이 number이고 values에 있어야 하며, 아니면 default) */
export function readRange(item: Extract<SettingsItem, { kind: 'range' }>): number {
  const v = item.storage.get<unknown>(item.key, item.default);
  return typeof v === 'number' && item.values.includes(v) ? v : item.default;
}

/** range 항목 저장(values에 없으면 default 저장) 후 onChange */
export function writeRange(item: Extract<SettingsItem, { kind: 'range' }>, value: number): number {
  const next = item.values.includes(value) ? value : item.default;
  item.storage.set(item.key, next);
  item.onChange?.(next);
  return next;
}

/** select 항목 저장(options에 없으면 default 저장) 후 onChange */
export function writeSelect(item: Extract<SettingsItem, { kind: 'select' }>, value: string): string {
  const next = item.options.some((o) => o.value === value) ? value : item.default;
  item.storage.set(item.key, next);
  item.onChange?.(next);
  return next;
}
