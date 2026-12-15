import type { Feature } from '../core/feature';
import { isFeatureEnabled, setFeatureEnabled } from '../core/registry';
import { addStyle } from '../lib/style';

let styled = false;
function ensureStyle(): void {
  if (styled) return;
  styled = true;
  addStyle(`
.y-panel-overlay{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.y-panel{box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:80vh;overflow:auto;padding:20px;border-radius:16px;background:#fff;color:#0f1419;border:1px solid rgba(128,128,128,.35);box-shadow:0 8px 32px rgba(0,0,0,.35)}
.y-panel-title{margin:0 0 4px;font-size:18px;font-weight:700}
.y-panel-note{margin:0 0 14px;font-size:13px;color:#536471}
.y-panel-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid rgba(128,128,128,.25);font-size:15px;cursor:pointer}
.y-panel-row input{width:18px;height:18px;margin:0;accent-color:#1d9bf0}
.y-panel-hint{display:none;margin:12px 0 0;font-size:13px;color:#1d9bf0}
.y-panel-hint.y-panel-show{display:block}
.y-panel-close{margin-top:16px;padding:8px 18px;border:0;border-radius:9999px;background:#0f1419;color:#fff;font-size:14px;font-weight:700;cursor:pointer}
@media (prefers-color-scheme:dark){
.y-panel{background:#16181c;color:#e7e9ea;border-color:rgba(255,255,255,.2)}
.y-panel-note{color:#8b98a5}
.y-panel-close{background:#eff3f4;color:#0f1419}
}
`);
}

let current: { close(): void } | null = null;

export function openSettingsPanel(features: Feature[]): void {
  current?.close();
  ensureStyle();

  const overlay = document.createElement('div');
  overlay.className = 'y-panel-overlay';
  const panel = document.createElement('div');
  panel.className = 'y-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  const title = document.createElement('h2');
  title.className = 'y-panel-title';
  title.textContent = 'Y 설정';
  const note = document.createElement('p');
  note.className = 'y-panel-note';
  note.textContent = '기능을 켜고 끌 수 있어요.';
  panel.append(title, note);

  const hint = document.createElement('p');
  hint.className = 'y-panel-hint';
  hint.textContent = '변경 사항은 새로고침 후 반영됩니다.';

  for (const f of features) {
    const row = document.createElement('label');
    row.className = 'y-panel-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = isFeatureEnabled(f);
    cb.addEventListener('change', () => {
      setFeatureEnabled(f.id, cb.checked);
      hint.classList.add('y-panel-show');
    });
    const name = document.createElement('span');
    name.textContent = f.name;
    row.append(cb, name);
    panel.append(row);
  }
  panel.append(hint);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'y-panel-close';
  closeBtn.textContent = '닫기';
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
  document.body.append(overlay);
  closeBtn.focus();
}
