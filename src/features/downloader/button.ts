import { addStyle } from '@/lib/style';
import { LEGACY_TWEET, LEGACY_VIEWER } from '@/x/selectors';

export type ButtonState = 'idle' | 'loading' | 'done' | 'error' | 'disabled';

export interface DownloadButton {
  el: HTMLElement;
  setState(state: ButtonState, progress?: { done: number; total: number }): void;
  /** 옆의 X 액션 버튼(예: 공유) 클래스를 빌려 크기·색·호버를 X와 똑같이 맞춘다. 구버전 UI에선 아이콘 색만 따른다. */
  adopt(ref: HTMLElement): void;
  /** 미디어 보기 모달용: 옆 버튼의 클래스만 빌리고 아이콘은 버튼에 직접 넣는다(span 구조 없음). 크기는 1em, 구버전 UI는 20px에 ref의 아이콘·배경·테두리 색. */
  adoptPlain(ref: HTMLElement): void;
}

const ICONS: Record<ButtonState, string> = {
  idle: '<path d="M12 3v12m0 0l-5-5m5 5l5-5M5 20h14" />',
  disabled: '<path d="M12 3v12m0 0l-5-5m5 5l5-5M5 20h14" />',
  loading: '<path d="M12 3a9 9 0 1 0 9 9" />',
  done: '<path d="M5 12.5l4.5 4.5L19 7.5" />',
  error: '<path d="M12 7v6m0 4h.01M12 3l10 18H2z" />',
};

const TITLES: Record<ButtonState, string> = {
  idle: '미디어 다운로드 (우클릭: 사진 복사)',
  disabled: '받을 미디어 없음',
  loading: '다운로드 중…',
  done: '다운로드 완료 (다시 받으려면 클릭, 우클릭: 사진 복사)',
  error: '다운로드 실패 (다시 시도하려면 클릭)',
};

let styleEl: HTMLStyleElement | null = null;
/** 기능 정리 때 호출: 추가한 스타일 제거(핫 교체 시 낡은 CSS가 남지 않게) */
export function removeButtonStyle(): void {
  styleEl?.remove();
  styleEl = null;
}
function ensureStyle(): void {
  if (styleEl) return;
  // .y-dl-native: X 클래스를 빌린 상태. X 유틸리티는 @layer 안에 있어 레이어 밖인 이 스타일이 항상 이기므로,
  // 크기·색·호버는 폴백(:not(.y-dl-native))에만 지정하고 상태 색만 공통으로 덮어쓴다.
  // .y-dl-legacy(구버전 UI): 폴백에 색·여백만 더한다. 상태 색 규칙과 특이성이 같으므로 그보다 앞에 두어야 상태 색이 이긴다.
  // .y-dl-legacy-viewer(구버전 확대 창): X의 색·정렬이 button에 있고 @layer 밖일 수 있어 클래스 2개 특이성으로 이긴다.
  // 상태 색 규칙과 특이성이 같으므로 그보다 앞에 두어야 상태 색이 이긴다.
  styleEl = addStyle(`
.y-dl-btn{cursor:pointer}
.y-dl-btn:not(.y-dl-native){display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:9999px;background:transparent;color:rgb(102,102,102);padding:0;transition:background-color .15s,color .15s}
.y-dl-btn:not(.y-dl-native):hover{background:rgba(29,155,240,.1);color:rgb(29,155,240)}
.y-dl-btn.y-dl-legacy{margin:-8px 0;color:var(--y-dl-color,rgb(102,102,102))}
.y-dl-btn svg{width:18.75px;height:18.75px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.y-dl-btn.y-dl-plain svg{width:1em;height:1em}
.y-dl-btn.y-dl-legacy-viewer{display:flex;align-items:center;justify-content:center;color:var(--y-dl-color,rgb(255,255,255))}
.y-dl-btn.y-dl-legacy-viewer svg{width:20px;height:20px}
.y-dl-btn[data-state="loading"]{color:rgb(29,155,240);cursor:progress}
.y-dl-btn[data-state="loading"] svg{animation:y-dl-spin 1s linear infinite}
.y-dl-btn[data-state="done"]{color:rgb(0,186,124)}
.y-dl-btn[data-state="error"]{color:rgb(244,33,46)}
.y-dl-btn[data-state="disabled"]{opacity:.4;cursor:default}
.y-dl-btn:not(.y-dl-native)[data-state="disabled"]:hover{background:transparent;color:rgb(102,102,102)}
.y-dl-btn.y-dl-legacy[data-state="disabled"]:hover{color:var(--y-dl-color,rgb(102,102,102))}
.y-dl-btn.y-dl-native[data-state="disabled"]>*{pointer-events:none}
@keyframes y-dl-spin{to{transform:rotate(360deg)}}
`);
}

export function createDownloadButton(opts: { state: ButtonState; onClick: () => void; onContextMenu?: () => void }): DownloadButton {
  ensureStyle();
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'y-dl-btn';
  el.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (el.dataset.state === 'loading' || el.dataset.state === 'disabled') return;
    opts.onClick();
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (el.dataset.state === 'loading' || el.dataset.state === 'disabled') return;
    opts.onContextMenu?.();
  });

  let iconHost: HTMLElement = el;

  const setState: DownloadButton['setState'] = (state, progress) => {
    el.dataset.state = state;
    let title = TITLES[state];
    if (state === 'loading' && progress && progress.total > 0) {
      title = `다운로드 중… (${progress.done}/${progress.total})`;
    }
    el.title = title;
    if (state === 'disabled') el.setAttribute('aria-disabled', 'true');
    else el.removeAttribute('aria-disabled');
    el.setAttribute('aria-label', title);
    iconHost.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[state]}</svg>`;
  };

  const adopt: DownloadButton['adopt'] = (ref) => {
    const pill = ref.querySelector<HTMLElement>(':scope > span');
    if (!pill && ref.closest(LEGACY_TWEET)) {
      const color = getComputedStyle(ref.querySelector('svg') ?? ref).color;
      if (color) el.style.setProperty('--y-dl-color', color);
      el.classList.add('y-dl-legacy');
      return;
    }
    if (!ref.className || !pill?.className) return; // 구조가 다르면 폴백 스타일 유지
    el.className = `${ref.className} y-dl-btn y-dl-native`;
    const span = document.createElement('span');
    span.className = pill.className;
    el.replaceChildren(span);
    iconHost = span;
    setState((el.dataset.state as ButtonState | undefined) ?? 'idle');
  };

  const adoptPlain: DownloadButton['adoptPlain'] = (ref) => {
    if (!ref.className) return;
    const legacy = !!ref.closest(LEGACY_VIEWER);
    if (legacy) {
      // 구버전은 button의 color가 어둡고 svg에만 흰색이 있다
      const color = getComputedStyle(ref.querySelector('svg') ?? ref).color;
      if (color) el.style.setProperty('--y-dl-color', color);
      // 배경·테두리 색은 X가 클래스가 아닌 인라인으로 줄 수 있어, 클래스만 빌리면 빠진다
      const look = getComputedStyle(ref);
      el.style.backgroundColor = look.backgroundColor;
      el.style.borderColor = look.borderTopColor;
      el.style.backdropFilter = look.backdropFilter;
    }
    el.className = `${ref.className} y-dl-btn y-dl-native ${legacy ? 'y-dl-legacy-viewer' : 'y-dl-plain'}`;
    iconHost = el;
    setState((el.dataset.state as ButtonState | undefined) ?? 'idle');
  };

  setState(opts.state);
  return { el, setState, adopt, adoptPlain };
}
