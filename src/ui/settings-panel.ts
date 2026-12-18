import type { Feature } from '@/core/feature';
import { isFeatureEnabled, setFeatureEnabled } from '@/core/registry';
import {
  getSettingsSections,
  onSettingsChange,
  readRange,
  readSelect,
  readText,
  readToggle,
  writeRange,
  writeSelect,
  writeText,
  writeToggle,
  type SettingsItem,
} from '@/core/settings';
import { getScriptInfo } from '@/lib/script-info';
import { toast } from '@/lib/toast';
import { checkSelectors, detectFrontend, type Frontend } from '@/x/diagnostics';
import { buildReport, isReportMode, setReportMode, startPicker } from './report-mode';
import { getRoot, refreshTheme } from './root';

type TextItem = Extract<SettingsItem, { kind: 'text' }>;
type ToggleItem = Extract<SettingsItem, { kind: 'toggle' }>;
type SelectItem = Extract<SettingsItem, { kind: 'select' }>;
type RangeItem = Extract<SettingsItem, { kind: 'range' }>;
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

function renderText(item: TextItem): HTMLElement {
  const box = el('div', 'y-row y-blk');
  box.append(el('div', 'y-label', item.label));

  const multiline = item.multiline === true;
  const line = el('div', multiline ? 'y-inline y-multi' : 'y-inline');
  let input: HTMLInputElement | HTMLTextAreaElement;
  if (multiline) {
    const area = el('textarea', 'y-input');
    area.rows = 5;
    input = area;
  } else {
    const field = el('input', 'y-input');
    field.type = 'text';
    input = field;
  }
  input.value = readText(item);
  input.spellcheck = false;
  const saved = el('span', 'y-saved', '저장됨');
  const reset = el('button', 'y-small', '기본값');
  reset.type = 'button';
  if (multiline) {
    // 여러 줄 입력은 입력란을 윗줄에 두고 저장됨·기본값을 아래 줄에 둔다
    const actions = el('div', 'y-multi-actions');
    actions.append(saved, reset);
    line.append(input, actions);
  } else line.append(input, saved, reset);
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
  (input as HTMLElement).addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    // 한 줄 입력은 Enter, 여러 줄 입력은 Ctrl/Meta+Enter로 저장(Enter는 줄바꿈)
    if (multiline && !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    save(input.value);
  });
  reset.addEventListener('click', () => save(item.default));
  return box;
}

function switchBtn(label: string, checked: boolean, small: boolean, onChange: (v: boolean) => void): HTMLButtonElement {
  const b = el('button', small ? 'y-sw y-sm' : 'y-sw');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', label);
  let on = checked;
  const apply = () => {
    b.setAttribute('aria-checked', String(on));
    b.classList.toggle('y-on', on);
  };
  apply();
  b.addEventListener('click', () => {
    on = !on;
    apply();
    onChange(on);
  });
  return b;
}

function renderToggle(item: ToggleItem, small: boolean, onToggle?: (v: boolean) => void): HTMLElement {
  const row = el('div', 'y-row');
  const t = el('div', 'y-t');
  t.append(el('div', undefined, item.label));
  if (item.hint) t.append(el('small', 'y-sub', item.hint));
  row.append(
    t,
    switchBtn(item.label, readToggle(item), small, (v) => {
      writeToggle(item, v);
      onToggle?.(v);
    }),
  );
  return row;
}

let selectSeq = 0;
let foldSeq = 0;

function renderSelect(item: SelectItem): HTMLElement {
  const cur = readSelect(item);
  if (item.display !== 'segmented') {
    // 드롭다운: 토글과 같은 줄 배치(왼쪽 라벨·설명, 오른쪽 드롭다운)
    const row = el('div', 'y-row');
    const id = `y-select-${selectSeq++}`;
    const t = el('div', 'y-t');
    const label = el('label', undefined, item.label);
    label.htmlFor = id;
    t.append(label);
    if (item.hint) t.append(el('small', 'y-sub', item.hint));
    const select = el('select', 'y-input');
    select.id = id;
    for (const o of item.options) {
      const opt = el('option', undefined, o.label);
      opt.value = o.value;
      select.append(opt);
    }
    select.value = cur;
    select.addEventListener('change', () => {
      select.value = writeSelect(item, select.value);
    });
    row.append(t, select);
    return row;
  }
  const box = el('div', 'y-row y-blk');
  const labelId = `y-select-${selectSeq++}`;
  const label = el('div', 'y-label', item.label);
  label.id = labelId;
  const seg = el('div', 'y-seg');
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-labelledby', labelId);
  const buttons: HTMLButtonElement[] = [];
  const paint = (value: string) => {
    buttons.forEach((b, i) => {
      const on = item.options[i].value === value;
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('y-on', on);
    });
  };
  for (const o of item.options) {
    const b = el('button', undefined, o.label);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => paint(writeSelect(item, o.value)));
    buttons.push(b);
    seg.append(b);
  }
  paint(cur);
  box.append(label, seg);
  if (item.hint) box.append(el('p', 'y-sub', item.hint));
  return box;
}

function renderRange(item: RangeItem): HTMLElement {
  const box = el('div', 'y-row y-blk');
  const head = el('div', 'y-rhead');
  const labelId = `y-select-${selectSeq++}`;
  const label = el('span', 'y-label', item.label);
  label.id = labelId;
  const out = el('span', 'y-rval');
  head.append(label, out);

  const input = el('input', 'y-range');
  input.type = 'range';
  input.min = '0';
  input.max = String(Math.max(0, item.values.length - 1));
  input.step = '1';
  input.setAttribute('aria-labelledby', labelId);

  const show = (index: number) => {
    const v = item.values[index];
    if (v === undefined) return;
    const text = item.format ? item.format(v) : String(v);
    out.textContent = text;
    input.setAttribute('aria-valuetext', text);
    // webkit 트랙 채움 비율(root.ts의 .y-range 트랙이 --y-p로 칠한다)
    const last = item.values.length - 1;
    input.style.setProperty('--y-p', `${last > 0 ? (index / last) * 100 : 0}%`);
  };
  const start = Math.max(0, item.values.indexOf(readRange(item)));
  input.value = String(start);
  show(start);

  input.addEventListener('input', () => show(Number(input.value)));
  input.addEventListener('change', () => {
    const saved = writeRange(item, item.values[Number(input.value)]);
    const i = Math.max(0, item.values.indexOf(saved));
    input.value = String(i);
    show(i);
  });

  box.append(head, input);
  if (item.hint) box.append(el('p', 'y-sub', item.hint));
  return box;
}

function renderAction(item: ActionItem): HTMLElement {
  const prominent = item.prominent === true;
  const box = el('div', prominent ? 'y-cta' : 'y-row y-act');
  const text = el('div', 'y-t');
  if (prominent) text.append(el('b', undefined, item.label));
  if (item.description) {
    if (prominent) text.append(item.description);
    else text.append(el('span', undefined, item.description));
  }
  const badge = el('span', 'y-badge');
  const btn = el('button', prominent ? 'y-btn y-primary' : 'y-btn', item.label);
  btn.type = 'button';
  btn.dataset.tone = item.tone === 'danger' ? 'danger' : 'default';
  const refreshBadge = () => {
    try {
      badge.textContent = item.badge?.() ?? '';
    } catch {
      badge.textContent = '';
    }
  };
  refreshBadge();
  box.append(text, badge, btn);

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
  const start = () => {
    if (item.closePanel) closeSettingsPanel();
    void execute();
  };

  let confirmBox: HTMLElement | null = null;
  btn.addEventListener('click', () => {
    if (!item.confirm) {
      start();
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
      start();
    });
    cancel.addEventListener('click', dismiss);
    confirmBox.append(el('span', undefined, item.confirm), ok, cancel);
    box.append(confirmBox);
    cancel.focus();
  });
  return box;
}

/** 항목을 group·grid·prominent 규칙에 따라 상자로 묶어 body에 그린다. */
function renderItems(body: HTMLElement, items: SettingsItem[]): void {
  let box: HTMLElement | null = null;
  let grid: HTMLElement | null = null;
  let prevGroup: string | undefined;
  // collapsesGroup 토글 뒤 같은 상자의 후속 항목을 담는 접기 래퍼의 내부 요소
  let foldInner: HTMLElement | null = null;
  for (const item of items) {
    if (item.kind === 'action' && item.prominent) {
      box = null;
      grid = null;
      foldInner = null;
      body.append(renderAction(item));
      continue;
    }
    const group = item.kind === 'text' ? undefined : item.group;
    if (!box || group !== prevGroup) {
      if (group && group !== prevGroup) body.append(el('h4', 'y-gh', group));
      box = el('div', 'y-grp');
      body.append(box);
      grid = null;
      foldInner = null;
    }
    prevGroup = group;
    const parent: HTMLElement = foldInner ?? box;
    if (item.kind === 'toggle' && item.layout === 'grid') {
      if (!grid) {
        grid = el('div', 'y-grid');
        parent.append(grid);
      }
      grid.append(renderToggle(item, true));
      continue;
    }
    grid = null;
    if (item.kind === 'toggle' && item.collapsesGroup) {
      const fold = el('div', 'y-fold');
      fold.id = `y-fold-${foldSeq++}`;
      const inner = el('div');
      fold.append(inner);
      const setFolded = (on: boolean) => {
        fold.classList.toggle('y-folded', on);
        if (on) {
          fold.setAttribute('inert', '');
          fold.setAttribute('aria-hidden', 'true');
        } else {
          fold.removeAttribute('inert');
          fold.removeAttribute('aria-hidden');
        }
      };
      setFolded(readToggle(item));
      const row = renderToggle(item, false, setFolded);
      row.querySelector('.y-sw')?.setAttribute('aria-controls', fold.id);
      parent.append(row, fold);
      foldInner = inner;
      continue;
    }
    parent.append(
      item.kind === 'text'
        ? renderText(item)
        : item.kind === 'toggle'
          ? renderToggle(item, false)
          : item.kind === 'select'
            ? renderSelect(item)
            : item.kind === 'range'
              ? renderRange(item)
              : renderAction(item),
    );
  }
}

/** 열려 있는 설정 패널을 닫는다(없으면 아무 일도 하지 않음). */
export function closeSettingsPanel(): void {
  current?.close();
}

/** 설정할 항목이 없는 기능 화면을 채우는 고양이 */
const CAT_SVG = `<svg class="y-cat" viewBox="0 0 160 140" aria-hidden="true">
<path class="y-cat-tail" d="M112 112c22 2 34-12 30-30-2-9-10-12-14-6" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
<ellipse cx="80" cy="110" rx="36" ry="25" fill="currentColor"/>
<g stroke-linejoin="round"><polygon points="46,56 49,24 72,40" fill="currentColor" stroke="currentColor" stroke-width="7"/><polygon points="114,56 111,24 88,40" fill="currentColor" stroke="currentColor" stroke-width="7"/>
<polygon points="53,48 54,32 66,41" fill="#f7a8b8" stroke="#f7a8b8" stroke-width="3"/><polygon points="107,48 106,32 94,41" fill="#f7a8b8" stroke="#f7a8b8" stroke-width="3"/></g>
<ellipse cx="80" cy="70" rx="42" ry="35" fill="currentColor"/>
<g class="y-cat-eye"><circle cx="62" cy="68" r="8.8" fill="#fff"/><circle cx="63.6" cy="69.6" r="5.6" fill="#0f1419"/><circle cx="66" cy="66.4" r="2.1" fill="#fff"/></g>
<g class="y-cat-eye"><circle cx="98" cy="68" r="8.8" fill="#fff"/><circle cx="96.4" cy="69.6" r="5.6" fill="#0f1419"/><circle cx="102" cy="66.4" r="2.1" fill="#fff"/></g>
<ellipse cx="50" cy="83" rx="6" ry="3.4" fill="#f7a8b8" opacity=".75"/><ellipse cx="110" cy="83" rx="6" ry="3.4" fill="#f7a8b8" opacity=".75"/>
<path d="M77 78h6l-3 3.5Z" fill="#f7a8b8"/>
<path d="M80 81.5q-3 5-7 3M80 81.5q3 5 7 3" fill="none" stroke="var(--bg)" stroke-width="1.8" stroke-linecap="round"/>
<ellipse cx="66" cy="132" rx="10" ry="6" fill="currentColor"/><ellipse cx="94" cy="132" rx="10" ry="6" fill="currentColor"/>
</svg>`;

/** 좁은 화면에서 서랍을 여는 메뉴 버튼 아이콘 */
const MENU_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

/** 맨 위에 고정하고 아래에 구분선을 두는 기능. 나머지는 이름 가나다순. */
const PINNED_FEATURE_ID = 'layout';

/** Feature가 아닌 '스크립트 정보' 탭의 내부 id(기능 id와 겹치지 않게 한다). openSettingsPanel의 featureId는 'about'. */
const ABOUT_TAB = '__about';
const UNKNOWN = '알 수 없음';
const FRONTEND_LABEL: Record<Frontend, string> = { new: '새 UI', legacy: '예전 UI', mixed: '섞임', unknown: UNKNOWN };

export function openSettingsPanel(allFeatures: Feature[], featureId?: string): void {
  const root = getRoot();
  if (!root) return;
  current?.close();
  refreshTheme();

  const pinned = allFeatures.filter((f) => f.id === PINNED_FEATURE_ID);
  const features = [
    ...pinned,
    ...allFeatures.filter((f) => f.id !== PINNED_FEATURE_ID).sort((a, b) => a.name.localeCompare(b.name, 'ko')),
  ];

  // 활성 탭: 기능 id 또는 ABOUT_TAB. 기능이 하나도 없으면 정보 탭이 기본이다.
  let activeId: string =
    featureId === 'about' ? ABOUT_TAB : (features.find((f) => f.id === featureId) ?? features[0])?.id ?? ABOUT_TAB;
  const activeFeature = (): Feature | undefined => features.find((f) => f.id === activeId);
  const touched = new Set<string>();

  const overlay = el('div', 'y-overlay');
  const panel = el('div', 'y-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Y 설정');

  // 왼쪽 nav
  const nav = el('nav', 'y-nav');
  const tablist = el('div', 'y-tabs');
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-orientation', 'vertical');
  const tabs = new Map<string, { btn: HTMLButtonElement; dot: HTMLElement | null }>();
  const makeSep = () => {
    const sep = el('div', 'y-tabsep');
    sep.setAttribute('role', 'separator');
    return sep;
  };
  const makeTab = (id: string, name: string, withDot: boolean) => {
    const btn = el('button', 'y-tab');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    const dot = withDot ? el('span', 'y-dot') : null;
    btn.append(el('span', undefined, name));
    if (dot) btn.append(dot);
    btn.addEventListener('click', () => {
      select(id);
      if (drawerOpen) setDrawer(false);
    });
    tabs.set(id, { btn, dot });
    return btn;
  };
  // 위: 고정(레이아웃) / 가운데: 스크롤(나머지 기능) / 아래: 고정(스크립트 정보)
  const scrollArea = el('div', 'y-tabscroll');
  for (const f of features) {
    const btn = makeTab(f.id, f.name, true);
    if (f.id === PINNED_FEATURE_ID) {
      tablist.append(btn);
      if (features.length > pinned.length) tablist.append(makeSep());
    } else scrollArea.append(btn);
  }
  tablist.append(scrollArea, makeSep(), makeTab(ABOUT_TAB, '스크립트 정보', false));
  // 방향키 순환 순서: 레이아웃 → 나머지 기능 → 스크립트 정보
  const tabOrder = [...features.map((f) => f.id), ABOUT_TAB];
  nav.id = 'y-settings-nav';
  nav.append(el('h2', 'y-title', 'Y 설정'), tablist);

  // 좁은 화면: nav는 왼쪽 서랍이 되고 머리의 메뉴 버튼으로 연다(넓은 화면에서는 버튼을 숨김)
  const narrow = window.matchMedia('(max-width:499px)');
  const menuBtn = el('button', 'y-menu');
  menuBtn.type = 'button';
  menuBtn.setAttribute('aria-label', '메뉴');
  menuBtn.setAttribute('aria-controls', nav.id);
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.innerHTML = MENU_SVG;
  const scrim = el('div', 'y-scrim');
  let drawerOpen = false;
  function setDrawer(open: boolean): void {
    drawerOpen = open;
    panel.classList.toggle('y-drawer-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      const btn = tabs.get(activeId)?.btn;
      if (btn) {
        reveal(btn);
        btn.focus({ preventScroll: true });
      }
    } else if (narrow.matches) menuBtn.focus({ preventScroll: true });
  }
  menuBtn.addEventListener('click', () => setDrawer(!drawerOpen));
  scrim.addEventListener('click', () => setDrawer(false));

  /** 가운데 스크롤 목록 안의 탭이면 보이도록 그 목록만 스크롤한다(패널·서랍은 건드리지 않음). */
  function reveal(btn: HTMLElement): void {
    if (!scrollArea.contains(btn)) return;
    const a = scrollArea.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    if (b.top < a.top) scrollArea.scrollTop -= a.top - b.top;
    else if (b.bottom > a.bottom) scrollArea.scrollTop += b.bottom - a.bottom;
  }

  // 오른쪽
  const main = el('div', 'y-main');
  const head = el('div', 'y-head');
  const body = el('div', 'y-body');
  body.setAttribute('role', 'tabpanel');
  const bottom = el('div', 'y-bottom');
  const reload = el('div', 'y-reload');
  const reloadBtn = el('button', undefined, '새로고침');
  reloadBtn.type = 'button';
  reloadBtn.addEventListener('click', () => location.reload());
  reload.append(el('b', undefined, '기능을 켜고 끈 내용은 새로고침 후 반영됩니다'), reloadBtn);
  const closeBtn = el('button', 'y-close', '닫기');
  closeBtn.type = 'button';
  bottom.append(reload, closeBtn);
  main.append(head, body, bottom);
  panel.append(nav, scrim, main);
  overlay.append(panel);

  const paintTabs = () => {
    for (const [id, t] of tabs) {
      const sel = id === activeId;
      t.btn.classList.toggle('y-on', sel);
      t.btn.setAttribute('aria-selected', String(sel));
      t.btn.tabIndex = sel ? 0 : -1;
      const f = features.find((x) => x.id === id);
      if (f && t.dot) {
        const on = isFeatureEnabled(f);
        t.dot.classList.toggle('y-off', !on);
        t.dot.title = on ? '켜짐' : '꺼짐';
      }
    }
  };

  const renderAbout = () => {
    const info = getScriptInfo();
    const enabled = features.filter((f) => isFeatureEnabled(f)).length;
    const box = el('div', 'y-grp');
    const row = (label: string, value: string) => {
      const r = el('div', 'y-row');
      r.append(el('div', 'y-t', label), el('span', 'y-val', value));
      box.append(r);
    };
    row('이름', info.name ?? UNKNOWN);
    row('버전', info.version ?? UNKNOWN);
    row(
      '스크립트 관리자',
      info.handler ? (info.handlerVersion ? `${info.handler} ${info.handlerVersion}` : info.handler) : UNKNOWN,
    );
    row('기능', `켜짐 ${enabled} / 전체 ${features.length}`);
    body.append(box);
    renderReport();
  };

  /** 정보 탭의 리포트 모드 영역: 켜면 프론트엔드·선택자 점검·선택자 복사 시작이 아래에 붙는다 */
  const renderReport = () => {
    const on = isReportMode();
    const box = el('div', 'y-grp');
    const toggleRow = el('div', 'y-row');
    const t = el('div', 'y-t');
    t.append(el('div', undefined, '리포트 모드'), el('small', 'y-sub', '제보용 선택자 복사 버튼을 화면에 띄웁니다'));
    toggleRow.append(
      t,
      switchBtn('리포트 모드', on, false, (v) => {
        setReportMode(v);
        renderBody(true);
      }),
    );
    box.append(toggleRow);
    body.append(box);
    if (!on) return;

    const detail = el('div', 'y-grp');
    const fe = detectFrontend();
    const feRow = el('div', 'y-row');
    feRow.append(el('div', 'y-t', '프론트엔드'), el('span', 'y-val', FRONTEND_LABEL[fe.kind]));
    detail.append(feRow);

    const checks = checkSelectors();
    const zero = checks.filter((c) => c.count === 0);
    const chk = el('div', 'y-row');
    const ct = el('div', 'y-t');
    ct.append(el('div', undefined, '선택자 점검'), el('small', 'y-sub', `0개 일치 ${zero.length} / 전체 ${checks.length}`));
    if (zero.length) ct.append(el('small', 'y-sub', zero.map((c) => `${c.group}.${c.name}`).join(', ')));
    const copy = el('button', 'y-btn', '점검 결과 복사');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(buildReport()).then(
        () => toast('점검 결과를 복사했습니다', { type: 'success' }),
        () => toast('복사하지 못했습니다. 클립보드 권한을 확인하세요', { type: 'error' }),
      );
    });
    chk.append(ct, copy);
    detail.append(chk);

    const pickRow = el('div', 'y-row');
    const pick = el('button', 'y-btn', '선택자 복사 시작');
    pick.type = 'button';
    pick.addEventListener('click', () => {
      closeSettingsPanel();
      startPicker();
    });
    pickRow.append(el('div', 'y-t', '화면에서 요소를 골라 선택자와 환경 정보를 복사합니다'), pick);
    detail.append(pickRow);
    body.append(detail);
  };

  const renderBody = (force: boolean) => {
    if (!force) {
      // 입력 중이면 입력 내용을 잃지 않도록 다시 그리지 않는다
      const a = (body.getRootNode() as Document | ShadowRoot).activeElement;
      if (a && body.contains(a) && (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement)) return;
    }
    const top = body.scrollTop;
    body.replaceChildren();
    const f = activeFeature();
    const items = f ? (getSettingsSections().find((s) => s.featureId === f.id)?.items ?? []) : [];
    const empty = (msg: string) => body.append(el('p', 'y-empty', msg));
    if (activeId === ABOUT_TAB) renderAbout();
    else if (!f) empty('등록된 기능이 없습니다.');
    else if (!isFeatureEnabled(f)) empty('이 기능은 꺼져 있습니다. 켜고 새로고침하면 설정이 나타납니다.');
    else if (items.length === 0) {
      if (touched.has(f.id)) empty('새로고침하면 설정이 나타납니다.');
      else {
        const cat = el('div', 'y-catbox');
        cat.innerHTML = CAT_SVG;
        body.append(cat);
        empty('설정할 항목이 없어요. 대신 고양이를 보고 가세요.');
      }
    } else renderItems(body, items);
    body.scrollTop = top;
  };

  const renderHead = () => {
    head.replaceChildren(menuBtn);
    if (activeId === ABOUT_TAB) {
      const about = el('div', 'y-hinfo');
      about.append(el('h3', undefined, '스크립트 정보'), el('p', undefined, '설치된 스크립트와 실행 환경 정보입니다.'));
      head.append(about);
      return;
    }
    const f = activeFeature();
    if (!f) return;
    const info = el('div', 'y-hinfo');
    info.append(el('h3', undefined, f.name));
    if (f.description) info.append(el('p', undefined, f.description));
    head.append(
      info,
      switchBtn(`${f.name} 켜기`, isFeatureEnabled(f), false, (v) => {
        setFeatureEnabled(f.id, v);
        touched.add(f.id);
        reload.classList.add('y-show');
        paintTabs();
        renderBody(true);
      }),
    );
  };

  function select(id: string, focus = false): void {
    activeId = id;
    paintTabs();
    renderHead();
    renderBody(true);
    body.scrollTop = 0;
    const btn = tabs.get(id)?.btn;
    if (!btn) return;
    reveal(btn);
    if (focus) btn.focus({ preventScroll: true });
  }

  tablist.addEventListener('keydown', (e) => {
    const delta =
      e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const i = Math.max(0, tabOrder.indexOf(activeId));
    select(tabOrder[(i + delta + tabOrder.length) % tabOrder.length], true);
  });

  paintTabs();
  renderHead();
  renderBody(true);
  const unsubscribe = onSettingsChange(() => renderBody(false));

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      // 서랍이 열려 있으면 서랍만 닫는다
      if (drawerOpen && narrow.matches) setDrawer(false);
      else close();
    }
  };
  // 열려 있는 동안 페이지 스크롤을 막는다. 스크롤바 자리는 남겨 레이아웃이 밀리지 않게 한다.
  const html = document.documentElement;
  const prevOverflow = html.style.overflow;
  const prevGutter = html.style.scrollbarGutter;
  html.style.overflow = 'hidden';
  html.style.scrollbarGutter = 'stable';

  function close(): void {
    html.style.overflow = prevOverflow;
    html.style.scrollbarGutter = prevGutter;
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
  const first = tabs.get(activeId)?.btn;
  if (first) reveal(first);
  // 좁은 화면에서는 탭이 닫힌 서랍 안에 있으므로 메뉴 버튼에 초점을 둔다
  (narrow.matches ? menuBtn : (first ?? closeBtn)).focus();
}

if (import.meta.hot) import.meta.hot.dispose(closeSettingsPanel);
