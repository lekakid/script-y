/** x:graphql 응답에서 뽑은 게시물 본문. rest_id 키로 메모리에만 둔다. */
export interface TweetText {
  /** 본문(긴 글이면 note_tweet 전체 본문) */
  text: string;
  /** 인용한 게시물의 rest_id. 없으면 null */
  quotedId: string | null;
}

export const MAX_TWEETS = 5000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

interface ParsedTweet {
  id: string;
  /** 본문을 얻지 못했으면 null(기존 값을 덮지 않는다) */
  text: string | null;
  quotedId: string | null;
}

function pathObj(root: unknown, ...keys: string[]): unknown {
  let cur = root;
  for (const k of keys) {
    if (!isObj(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

function toTweet(node: Obj): ParsedTweet | null {
  if (node.__typename !== 'Tweet') return null;
  const id = node.rest_id;
  if (typeof id !== 'string' || !/^\d+$/.test(id)) return null;
  const legacy = isObj(node.legacy) ? node.legacy : undefined;
  const long = pathObj(node, 'note_tweet', 'note_tweet_results', 'result', 'text');
  const detail = pathObj(node, 'details', 'full_text');
  const old = legacy?.full_text;
  const text =
    typeof long === 'string' && long
      ? long
      : typeof detail === 'string'
        ? detail
        : typeof old === 'string'
          ? old
          : null;
  const q = pathObj(node, 'quoted_tweet_results', 'result');
  let quotedId: string | null = null;
  if (isObj(q)) {
    // TweetWithVisibilityResults는 .tweet 안에 본 노드가 있다
    const inner = isObj(q.tweet) ? q.tweet : q;
    if (typeof inner.rest_id === 'string' && inner.rest_id) quotedId = inner.rest_id;
  }
  return { id, text, quotedId };
}

function parseDetailed(json: unknown): ParsedTweet[] {
  const out: ParsedTweet[] = [];
  const walk = (v: unknown, depth: number): void => {
    if (depth > 60) return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    if (!isObj(v)) return;
    const t = toTweet(v);
    if (t) out.push(t);
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(json, 0);
  return out;
}

/** GraphQL/SSR JSON 어디서든 Tweet 노드를 재귀 탐색해 rest_id → 본문. 본문을 못 얻은 노드는 제외한다. 같은 id가 여러 번이면 뒤의 것이 이긴다. */
export function parseTweets(json: unknown): Map<string, TweetText> {
  const m = new Map<string, TweetText>();
  for (const t of parseDetailed(json)) if (t.text !== null) m.set(t.id, { text: t.text, quotedId: t.quotedId });
  return m;
}

/** 최대 MAX_TWEETS개, 오래된 것부터 제거(Map 삽입 순서). */
export class TweetStore {
  private map = new Map<string, TweetText>();
  constructor(private max = MAX_TWEETS) {}

  /** JSON에서 게시물을 뽑아 저장한다. 본문이 없는 노드는 기존 값을 덮지 않는다. 갱신된 것은 가장 최근으로 옮긴다. */
  ingest(json: unknown): void {
    for (const t of parseDetailed(json)) {
      if (t.text === null) continue;
      this.map.delete(t.id);
      this.map.set(t.id, { text: t.text, quotedId: t.quotedId });
      while (this.map.size > this.max) {
        const first = this.map.keys().next().value;
        if (first === undefined) break;
        this.map.delete(first);
      }
    }
  }

  get(id: string): TweetText | undefined {
    return this.map.get(id);
  }

  get size(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }
}

export const tweetStore = new TweetStore();
