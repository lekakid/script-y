import { addStyle } from './style';

type ToastType = 'info' | 'success' | 'error';

let styled = false;
let container: HTMLElement | null = null;

const CSS = `
.y-toast-container{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.y-toast{max-width:80vw;padding:10px 16px;border-radius:8px;font:14px/1.4 system-ui,sans-serif;color:#fff;background:#333;box-shadow:0 2px 10px rgba(0,0,0,.4);opacity:0;transition:opacity .2s}
.y-toast.y-show{opacity:1}
.y-toast-success{background:#1a7f37}
.y-toast-error{background:#c62828}
`;

function getContainer(): HTMLElement {
  if (!styled) {
    addStyle(CSS);
    styled = true;
  }
  if (!container || !container.isConnected) {
    container = document.createElement('div');
    container.className = 'y-toast-container';
    document.body.appendChild(container);
  }
  return container;
}

export function toast(
  message: string,
  opts?: { type?: ToastType; duration?: number },
): void {
  const { type = 'info', duration = 3000 } = opts ?? {};
  const el = document.createElement('div');
  el.className = `y-toast y-toast-${type}`;
  el.textContent = message;
  getContainer().appendChild(el);
  requestAnimationFrame(() => el.classList.add('y-show'));
  setTimeout(() => {
    el.classList.remove('y-show');
    setTimeout(() => el.remove(), 250);
  }, duration);
}
