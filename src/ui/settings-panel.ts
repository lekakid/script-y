import type { Feature } from '../core/feature';
import { isFeatureEnabled, setFeatureEnabled } from '../core/registry';
import {
  getSettingsSections,
  onSettingsChange,
  readSelect,
  readText,
  readToggle,
  writeSelect,
  writeText,
  writeToggle,
  type SettingsItem,
} from '../core/settings';
import { toast } from '../lib/toast';
import { getRoot, refreshTheme } from './root';

type TextItem = Extract<SettingsItem, { kind: 'text' }>;
type ToggleItem = Extract<SettingsItem, { kind: 'toggle' }>;
type SelectItem = Extract<SettingsItem, { kind: 'select' }>;
type ActionItem = Extract<SettingsItem, { kind: 'action' }>;

let current: { close(): void } | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function toggleRow(label: string, checked: boolean, onChange: (v: boolean) => void): HTMLElement {
  const row = el('label', 'y-row');
  const cb = el('input');
  cb.type = 'checkbox';
  cb.checked = checked;
  cb.addEventListener('change', () => onChange(cb.checked));
  row.append(cb, el('span', undefined, label));
  return row;
}

function renderText(item: TextItem): HTMLElement {
  const box = el('div', 'y-field');
  box.append(el('span', 'y-label', item.label));

  const line = el('div', 'y-inline');
  const input = el('input', 'y-input');
  input.type = 'text';
  input.value = readText(item);
  input.spellcheck = false;
  const saved = el('span', 'y-saved', '저장됨');
  const reset = el('button', 'y-small', '기본값');
  reset.type = 'button';
  line.append(input, saved, reset);
  box.append(line);

  if (item.hint) box.append(el('p', 'y-sub', item.hint));
  const preview = el('p', 'y-preview');
  box.append(preview);

  const updatePreview = (value: string) => {
    if (!item.preview) {
      preview.hidden = true;
      return;
    }
    try {
      preview.textContent = `미리보기: ${item.preview(value.trim() ? value : item.default)}`;
      preview.hidden = false;
    } catch {
      preview.hidden = true;
    }
  };
  updatePreview(input.value);
  input.addEventListener('input', () => updatePreview(input.value));

  let timer: number | undefined;
  const save = (value: string) => {
    const next = writeText(item, value);
    input.value = next;
    updatePreview(next);
    saved.classList.add('y-show');
    clearTimeout(timer);
    timer = window.setTimeout(() => saved.classList.remove('y-show'), 1500);
  };
  input.addEventListener('change', () => save(input.value));
  input.addEventListener('blur', () => {
    if (input.value !== readText(item)) save(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save(input.value);
    }
  });
  reset.addEventListener('click', () => save(item.default));
  return box;
}

function renderToggle(item: ToggleItem): HTMLElement {
  const box = el('div');
  box.append(
    toggleRow(item.label, readToggle(item), (v) => {
      writeToggle(item, v);
    }),
  );
  if (item.hint) box.append(el('p', 'y-sub', item.hint));
  return box;
}

let selectSeq = 0;

function renderSelect(item: SelectItem): HTMLElement {
  const box = el('div', 'y-field');
  const id = `y-select-${selectSeq++}`;
  const label = el('label', 'y-label', item.label);
  label.htmlFor = id;
  const select = el('select', 'y-input');
  select.id = id;
  for (const o of item.options) {
    const opt = el('option', undefined, o.label);
    opt.value = o.value;
    select.append(opt);
  }
  select.value = readSelect(item);
  select.addEventListener('change', () => {
    select.value = writeSelect(item, select.value);
  });
  box.append(label, select);
  if (item.hint) box.append(el('p', 'y-sub', item.hint));
  return box;
}

function renderAction(item: ActionItem): HTMLElement {
  const box = el('div', 'y-action');
  const line = el('div');
  const btn = el('button', 'y-btn', item.label);
  btn.type = 'button';
  btn.dataset.tone = item.tone === 'danger' ? 'danger' : 'default';
  const badge = el('span', 'y-badge');
  const refreshBadge = () => {
    try {
      badge.textContent = item.badge?.() ?? '';
    } catch {
      badge.textContent = '';
    }
  };
  refreshBadge();
  line.append(btn, badge);
  box.append(line);

  const execute = async () => {
    btn.disabled = true;
    try {
      await item.run();
    } catch (e) {
      console.error(e);
      toast(e instanceof Error ? e.message : String(e), { type: 'error' });
    } finally {
      btn.disabled = false;
      refreshBadge();
    }
  };

  let confirmBox: HTMLElement | null = null;
  btn.addEventListener('click', () => {
    if (!item.confirm) {
      void execute();
      return;
    }
    if (confirmBox) return;
    confirmBox = el('div', 'y-confirm');
    const ok = el('button', 'y-btn y-ok', '확인');
    const cancel = el('button', 'y-btn', '취소');
    ok.type = cancel.type = 'button';
    const dismiss = () => {
      confirmBox?.remove();
      confirmBox = null;
    };
    ok.addEventListener('click', () => {
      dismiss();
      void execute();
    });
    cancel.addEventListener('click', dismiss);
    confirmBox.append(el('span', undefined, item.confirm), ok, cancel);
    box.append(confirmBox);
    cancel.focus();
  });
  return box;
}

/** 열려 있는 설정 패널을 닫는다(없으면 아무 일도 하지 않음). */
export function closeSettingsPanel(): void {
  current?.close();
}

export function openSettingsPanel(features: Feature[]): void {
  const root = getRoot();
  if (!root) return;
  current?.close();
  refreshTheme();

  const overlay = el('div', 'y-overlay');
  const panel = el('div', 'y-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Y 설정');

  panel.append(el('h2', 'y-title', 'Y 설정'), el('p', 'y-note', '기능을 켜고 끌 수 있어요.'));

  // 섹션 1: 기능
  panel.append(el('h3', 'y-h', '기능'));
  const hint = el('p', 'y-hint', '변경 사항은 새로고침 후 반영됩니다.');
  for (const f of features) {
    panel.append(
      toggleRow(f.name, isFeatureEnabled(f), (v) => {
        setFeatureEnabled(f.id, v);
        hint.classList.add('y-show');
      }),
    );
  }
  panel.append(hint);

  // 기능별 설정 섹션
  const dynamic = el('div');
  panel.append(dynamic);
  const renderSections = () => {
    // 입력 중이면 입력 내용을 잃지 않도록 다시 그리지 않는다
    const active = (dynamic.getRootNode() as ShadowRoot).activeElement;
    if (active && dynamic.contains(active) && (active instanceof HTMLInputElement || active instanceof HTMLSelectElement)) return;
    dynamic.replaceChildren();
    for (const s of getSettingsSections()) {
      dynamic.append(el('h3', 'y-h', s.featureName));
      let prevGroup: string | undefined;
      for (const item of s.items) {
        const group = item.kind === 'toggle' || item.kind === 'select' ? item.group : undefined;
        if (group && group !== prevGroup) dynamic.append(el('h4', 'y-h', group));
        prevGroup = group;
        dynamic.append(
          item.kind === 'text'
            ? renderText(item)
            : item.kind === 'toggle'
              ? renderToggle(item)
              : item.kind === 'select'
                ? renderSelect(item)
                : renderAction(item),
        );
      }
    }
  };
  renderSections();
  const unsubscribe = onSettingsChange(renderSections);

  const closeBtn = el('button', 'y-close', '닫기');
  closeBtn.type = 'button';
  panel.append(closeBtn);
  overlay.append(panel);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  function close(): void {
    document.removeEventListener('keydown', onKey, true);
    unsubscribe();
    overlay.remove();
    if (current === handle) current = null;
  }
  const handle = { close };
  current = handle;

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', onKey, true);
  root.append(overlay);
  closeBtn.focus();
}

if (import.meta.hot) import.meta.hot.dispose(closeSettingsPanel);
