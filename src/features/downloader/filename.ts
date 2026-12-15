import type { MediaItem, TweetMedia } from './types';

export const DEFAULT_TEMPLATE = '{user}_{id}_{index}.{ext}';

// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f]/g;
// 템플릿 리터럴 부분은 '/'(하위 폴더)를 허용한다
// eslint-disable-next-line no-control-regex
const FORBIDDEN_LITERAL = /[\\:*?"<>|\u0000-\u001f]/g;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00000000';
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

/** index는 1부터 */
export function formatFilename(
  template: string,
  t: TweetMedia,
  item: MediaItem,
  index: number,
): string {
  const values: Record<string, string> = {
    user: t.screenName,
    id: t.tweetId,
    index: String(index),
    date: formatDate(t.createdAt),
    ext: item.ext,
  };
  const render = (tpl: string): string =>
    tpl
    .split(/(\{[a-z]+\})/)
    .map((part) => {
      const m = /^\{([a-z]+)\}$/.exec(part);
      if (m && m[1] in values) return values[m[1]].replace(FORBIDDEN, '_');
      return part.replace(FORBIDDEN_LITERAL, '_');
    })
    .join('')
    .split('/')
    .filter((seg) => seg !== '' && seg !== '.' && seg !== '..')
    .join('/');
  return render(template) || render(DEFAULT_TEMPLATE);
}

/** 여러 미디어를 묶어 받을 zip 파일명: {user}_{id}.zip */
export function formatZipName(t: TweetMedia): string {
  return `${t.screenName.replace(FORBIDDEN, '_')}_${t.tweetId.replace(FORBIDDEN, '_')}.zip`;
}
