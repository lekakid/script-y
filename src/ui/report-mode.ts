import type { Feature } from '../core/feature';
import { isFeatureEnabled } from '../core/registry';
import { getSettingsSections, readRange, readSelect, readText, readToggle } from '../core/settings';
import { createStorage } from '../lib/storage';
import { getScriptInfo } from '../lib/script-info';
import { ancestorPath, childSummary, describeElement, layerStack } from '../lib/selector-path';
import { toast } from '../lib/toast';
import { checkSelectors, detectFrontend, maskXPath, maskXValue } from '../x/diagnostics';
import { getRoot, isDarkTheme, refreshTheme } from './root';

/**
 * 리포트 모드: 사용자가 버그를 제보할 때 x.com DOM 구조·환경을 텍스트로 복사하게 한다.
 * 켜져 있으면 런처 위에 '선택자 복사' 버튼이 뜨고, 누르면 고르기 모드로 들어간다.
 * 본문 텍스트·aria-label 값·사용자 이름·트윗 id는 리포트에 싣지 않는다(selector-path·diagnostics가 마스킹).
 */

const storage = createStorage('app');
const KEY = 'reportMode';

let getFeatures: () => Feature[] = () => [];
let button: HTMLButtonElement | null = null;
let stopCurrentPicker: (() => void) | null = null;

const AIM_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';

export function isReportMode(): boolean {
  return storage.get<unknown>(KEY, false) === true;
}

/** 저장하고 즉시 반영(버튼 붙이기/떼기). 새로고침 불필요 */
export function setReportMode(on: boolean): void {
  storage.set(KEY, on);
  sync();
}

/** main.ts가 DOM 준비 후 한 번 호출. getter는 HMR로 바뀌는 현재 기능 배열을 읽는다 */
export function mountReportMode(getter: () => Feature[]): void {
  getFeatures = getter;
  sync();
}

function sync(): void {
  if (!isReportMode()) {
    stopCurrentPicker?.();
    button?.remove();
    button = null;
    return;
  }
  if (button?.isConnected) return;
  const root = getRoot();
  if (!root) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'y-report-btn';
  btn.setAttribute('aria-label', '선택자 복사');
  btn.title = '선택자 복사';
  btn.innerHTML = AIM_SVG;
  btn.addEventListener('click', () => startPicker());
  root.append(btn);
  button = btn;
  refreshTheme();
}

/** UA에서 브라우저 이름과 주 버전만 뽑는다 */
function browserSummary(ua: string): string {
  const pick = (re: RegExp, name: string): string | null => {
    const m = ua.match(re);
    return m ? `${name} ${m[1]}` : null;
  };
  return (
    pick(/Edg\/(\d+)/, 'Edge') ??
    pick(/OPR\/(\d+)/, 'Opera') ??
    pick(/Firefox\/(\d+)/, 'Firefox') ??
    pick(/(?:Chrome|CriOS)\/(\d+)/, 'Chrome') ??
    pick(/Version\/(\d+).*Safari/, 'Safari') ??
    '알 수 없는 브라우저'
  );
}

function changedSettings(): string[] {
  const out: string[] = [];
  for (const section of getSettingsSections()) {
    for (const item of section.items) {
      if (item.kind === 'action') continue;
      const id = `${section.featureId}.${item.key}`;
      try {
        if (item.kind === 'text') {
          const v = readText(item);
          if (v !== item.default) out.push(`${id}=(변경됨, ${v.length}자)`);
        } else if (item.kind === 'toggle') {
          const v = readToggle(item);
          if (v !== item.default) out.push(`${id}=${v}`);
        } else if (item.kind === 'select') {
          const v = readSelect(item);
          if (v !== item.default) out.push(`${id}=${v}`);
        } else {
          const v = readRange(item);
          if (v !== item.default) out.push(`${id}=${v}`);
        }
      } catch {
        // 읽지 못한 항목은 건너뛴다
      }
    }
  }
  return out;
}

/** 조상 경로를 ' > '로 잇되 한 줄이 120자를 넘으면 줄바꿈(이어지는 줄은 4칸 들여쓰기) */
function wrapPath(nodes: string[]): string[] {
  const lines: string[] = [];
  let line = '  ';
  nodes.forEach((n, i) => {
    const piece = i === 0 ? n : ` > ${n}`;
    if (line.trim() && line.length + piece.length > 120) {
      lines.push(`${line} >`);
      line = `    ${n}`;
    } else line += piece;
  });
  lines.push(line);
  return lines;
}

const skipOurUi = (el: Element): boolean => el.id === 'y-root' || el.closest('.y-toast-container') !== null;

/** 환경·프론트엔드·경로·기능·설정·선택자 점검을 담은 텍스트. picked가 있으면 고른 요소 정보를 덧붙인다 */
export function buildReport(picked?: { el: Element; x: number; y: number }): string {
  const info = getScriptInfo();
  const handler = info.handler ? `${info.handler}${info.handlerVersion ? ` ${info.handlerVersion}` : ''}` : '관리자 알 수 없음';
  const theme = isDarkTheme() ? 'dark' : 'light';
  const lines: string[] = [];
  lines.push(
    `[Y 리포트] ${info.name ?? 'Y'} v${info.version ?? '?'} · ${handler} · ${browserSummary(navigator.userAgent)} · ${window.innerWidth}×${window.innerHeight} · ${theme}`,
  );
  lines.push(`경로: ${maskXPath(location.pathname)}`);
  const fe = detectFrontend();
  lines.push(`프론트엔드: ${fe.kind} (${fe.signals.join(', ') || '신호 없음'})`);
  const features = getFeatures();
  lines.push(`기능: ${features.map((f) => `${f.id} ${isFeatureEnabled(f) ? '✓' : '✗'}`).join(', ') || '없음'}`);
  const changed = changedSettings();
  lines.push(`바꾼 설정: ${changed.join(', ') || '없음'}`);
  const checks = checkSelectors();
  const zero = checks.filter((c) => c.count === 0);
  lines.push(
    `선택자 점검: 0개 일치 ${zero.length}/${checks.length}${zero.length ? ` — ${zero.map((c) => `${c.group}.${c.name}${c.error ? '(오류)' : ''}`).join(', ')}` : ''}`,
  );

  if (picked) {
    const opts = { maskValue: maskXValue };
    lines.push('--- 고른 요소 ---');
    lines.push('조상 경로:');
    lines.push(...wrapPath(ancestorPath(picked.el, opts)));
    lines.push('겹친 레이어(위→아래):');
    const stack = layerStack(picked.x, picked.y, { ...opts, skip: skipOurUi });
    lines.push(...(stack.length ? stack.map((s) => `  ${s}`) : ['  (없음)']));
    lines.push('자식 요약(2단계):');
    const kids = childSummary(picked.el, { ...opts, depth: 2 });
    lines.push(...(kids.length ? kids.map((s) => `  ${s}`) : ['  (자식 없음)']));
  }
  return lines.join('\n');
}

const BLOCKED = ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'auxclick', 'contextmenu'] as const;

function inYui(e: Event): boolean {
  return e.composedPath().some((n) => n instanceof Element && n.id === 'y-root');
}

/** 고르기 모드 시작. 이미 고르는 중이면 취소한다 */
export function startPicker(): void {
  if (stopCurrentPicker) {
    stopCurrentPicker();
    return;
  }
  const root = getRoot();
  if (!root) return;
  refreshTheme();

  const box = document.createElement('div');
  box.className = 'y-pick-box';
  const tip = document.createElement('div');
  tip.className = 'y-pick-tip';
  const bar = document.createElement('div');
  bar.className = 'y-pick-bar';
  bar.textContent = '요소를 클릭하면 복사합니다 · Esc 취소';
  root.append(box, tip, bar);
  button?.classList.add('y-on');

  let px = -1;
  let py = -1;
  let raf = 0;
  let hover: Element | null = null;

  const targetAt = (x: number, y: number): Element | null => {
    const e = document.elementFromPoint(x, y);
    return e && e.id !== 'y-root' && !e.closest('#y-root') ? e : null;
  };

  const update = (): void => {
    raf = 0;
    if (px < 0) return;
    hover = targetAt(px, py);
    if (!hover) {
      box.style.display = 'none';
      tip.style.display = 'none';
      return;
    }
    const r = hover.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = `${r.left}px`;
    box.style.top = `${r.top}px`;
    box.style.width = `${r.width}px`;
    box.style.height = `${r.height}px`;
    tip.textContent = describeElement(hover, { maskValue: maskXValue });
    tip.style.display = 'block';
    tip.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - 200))}px`;
    tip.style.top = r.top > 28 ? `${r.top - 26}px` : `${Math.min(r.bottom + 4, window.innerHeight - 30)}px`;
  };
  const schedule = (): void => {
    if (!raf) raf = requestAnimationFrame(update);
  };

  const onMove = (e: Event): void => {
    if (inYui(e)) return;
    const p = e as PointerEvent;
    px = p.clientX;
    py = p.clientY;
    schedule();
  };
  const onBlocked = (e: Event): void => {
    if (inYui(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const p = e as MouseEvent;
    if (e.type === 'pointerdown') {
      // 터치에는 pointermove가 없으므로 누른 지점을 미리 보여 준다
      px = p.clientX;
      py = p.clientY;
      schedule();
      return;
    }
    if (e.type !== 'click') return;
    const el = targetAt(p.clientX, p.clientY);
    if (!el) return;
    let text: string;
    try {
      text = buildReport({ el, x: p.clientX, y: p.clientY });
    } catch (err) {
      console.error(err);
      toast('리포트를 만들지 못했습니다', { type: 'error' });
      stop();
      return;
    }
    stop();
    navigator.clipboard.writeText(text).then(
      () => toast('선택자를 복사했습니다', { type: 'success' }),
      () => toast('복사하지 못했습니다. 클립보드 권한을 확인하세요', { type: 'error' }),
    );
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  };

  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    document.removeEventListener('pointermove', onMove, true);
    for (const t of BLOCKED) document.removeEventListener(t, onBlocked, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', schedule, true);
    box.remove();
    tip.remove();
    bar.remove();
    button?.classList.remove('y-on');
    if (stopCurrentPicker === stop) stopCurrentPicker = null;
  }

  document.addEventListener('pointermove', onMove, true);
  for (const t of BLOCKED) document.addEventListener(t, onBlocked, true);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', schedule, true);
  stopCurrentPicker = stop;
}
