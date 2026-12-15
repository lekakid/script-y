import { GM_addStyle } from '$';

/** 추가한 <style> 요소를 돌려준다(핫 교체 시 기능이 정리 때 제거할 수 있게). */
export function addStyle(css: string): HTMLStyleElement {
  return GM_addStyle(css);
}
