import { defineFeature } from '@/core/feature';
import { addStyle } from '@/lib/style';
import { buildCss } from './css';
import { GLYPH_RANGES } from './ranges';
import { TWEMOJI_VERSION, handleCopy, onUnavailable } from './twemoji';
import { handleUnavailable, processTree, restoreAll, setEmojiEnabled, sweep } from './wrap';

export default defineFeature({
  id: 'emojiGlyph',
  name: '이모지·특수 문자',
  description: 'Twemoji로 이모지를 표시하고, 깨지는 특수 문자(카오모지 등)를 제대로 보여 줍니다',
  defaultEnabled: true,
  setup(ctx) {
    const style = addStyle(buildCss(GLYPH_RANGES));
    const pending = new Set<Node>();
    let removed = false;
    let raf = 0;
    let observer: MutationObserver | null = null;
    let stopped = false;
    let onReady: (() => void) | null = null;

    // 켜고 끌 때 처리한 것을 모두 되돌린 뒤 다시 처리한다(끄면 이모지 조각 없이, 켜면 이모지 포함)
    const applyEmoji = (on: boolean): void => {
      setEmojiEnabled(on);
      if (stopped || !document.body) return;
      restoreAll();
      processTree(document.body);
      observer?.takeRecords();
    };
    const saved = ctx.storage.get<unknown>('twemoji', true);
    setEmojiEnabled(typeof saved === 'boolean' ? saved : true);
    ctx.settings.toggle({
      key: 'twemoji',
      label: 'Twemoji로 이모지 표시',
      default: true,
      hint: `jsDelivr에서 jdecked/twemoji ${TWEMOJI_VERSION} 이미지를 받아 이모지를 바꿉니다`,
      onChange: applyEmoji,
    });
    const offUnavailable = onUnavailable((code) => {
      handleUnavailable(code);
      observer?.takeRecords();
    });
    document.addEventListener('copy', handleCopy);

    const flush = (): void => {
      raf = 0;
      for (const n of pending) if (n.isConnected) processTree(n);
      pending.clear();
      if (removed) sweep();
      removed = false;
      // 우리가 만든 변경 기록은 버려 루프를 막는다
      observer?.takeRecords();
    };

    const schedule = (): void => {
      if (!raf) raf = requestAnimationFrame(flush);
    };

    const start = (): void => {
      if (stopped || !document.body) return;
      processTree(document.body);
      observer = new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'characterData') {
            pending.add(r.target);
          } else {
            r.addedNodes.forEach((n) => pending.add(n));
            if (r.removedNodes.length) removed = true;
          }
        }
        if (pending.size || removed) schedule();
      });
      observer.observe(document.body, { childList: true, characterData: true, subtree: true });
      observer.takeRecords();
    };

    if (document.body) start();
    else {
      onReady = () => start();
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    }

    return () => {
      stopped = true;
      if (onReady) document.removeEventListener('DOMContentLoaded', onReady);
      document.removeEventListener('copy', handleCopy);
      offUnavailable();
      observer?.disconnect();
      if (raf) cancelAnimationFrame(raf);
      pending.clear();
      restoreAll();
      style.remove();
    };
  },
});
