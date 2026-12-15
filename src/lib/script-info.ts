import { GM_info } from '$';

export interface ScriptInfo {
  name?: string;
  version?: string;
  /** 스크립트 관리자 이름(예: Tampermonkey) */
  handler?: string;
  /** 스크립트 관리자 버전 */
  handlerVersion?: string;
}

/** GM_info에서 스크립트·관리자 정보를 읽는다. 없거나 읽지 못한 값은 undefined. */
export function getScriptInfo(): ScriptInfo {
  const read = (get: () => unknown): string | undefined => {
    try {
      const v = get();
      const s = v === undefined || v === null ? '' : String(v).trim();
      return s || undefined;
    } catch {
      return undefined;
    }
  };
  return {
    name: read(() => GM_info.script.name),
    version: read(() => GM_info.script.version),
    handler: read(() => GM_info.scriptHandler),
    handlerVersion: read(() => GM_info.version),
  };
}
