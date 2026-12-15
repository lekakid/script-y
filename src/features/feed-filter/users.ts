/** x:graphql 응답에서 뽑은 사용자 정보(인증·팔로워 수·팔로우 여부). screen_name 소문자 키로 메모리에만 둔다. */
export interface UserInfo {
  /** is_blue_verified */
  blue: boolean;
  /** verification.verified_type(Business·Government 등). 없으면 null */
  type: string | null;
  /** relationship_counts.followers. 응답에 없으면 null */
  followers: number | null;
  /** relationship_perspectives.following */
  following: boolean;
}

export const MAX_USERS = 5000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

interface ParsedUser {
  key: string;
  /** verification 객체가 있었는지(없으면 기존 blue·type을 보존) */
  hasVerification: boolean;
  /** relationship_perspectives가 있었는지(없으면 기존 following을 보존) */
  hasPerspective: boolean;
  info: UserInfo;
}

function toUser(node: Obj): ParsedUser | null {
  if (node.__typename !== 'User') return null;
  const core = isObj(node.core) ? node.core : undefined;
  const name = core?.screen_name;
  if (typeof name !== 'string' || !name) return null;
  const ver = isObj(node.verification) ? node.verification : undefined;
  const counts = isObj(node.relationship_counts) ? node.relationship_counts : undefined;
  const persp = isObj(node.relationship_perspectives) ? node.relationship_perspectives : undefined;
  const followers = counts?.followers;
  return {
    key: name.toLowerCase(),
    hasVerification: !!ver,
    hasPerspective: !!persp,
    info: {
      blue: ver?.is_blue_verified === true,
      type: typeof ver?.verified_type === 'string' ? ver.verified_type : null,
      followers: typeof followers === 'number' && Number.isFinite(followers) ? followers : null,
      following: persp?.following === true,
    },
  };
}

function parseDetailed(json: unknown): ParsedUser[] {
  const out: ParsedUser[] = [];
  const walk = (v: unknown, depth: number): void => {
    if (depth > 60) return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    if (!isObj(v)) return;
    const u = toUser(v);
    if (u) out.push(u);
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(json, 0);
  return out;
}

/** GraphQL/SSR JSON 어디서든 User 노드를 재귀 탐색해 screen_name(소문자) → 정보. 같은 사용자가 여러 번이면 뒤의 것이 이긴다. */
export function parseUsers(json: unknown): Map<string, UserInfo> {
  const m = new Map<string, UserInfo>();
  for (const u of parseDetailed(json)) m.set(u.key, u.info);
  return m;
}

/** 최대 MAX_USERS명, 오래된 것부터 제거(Map 삽입 순서). */
export class UserStore {
  private map = new Map<string, UserInfo>();
  constructor(private max = MAX_USERS) {}

  /** 새 정보를 병합해 넣는다. followers가 null이면 기존 값을 덮지 않는다. 갱신된 사용자는 가장 최근으로 옮긴다. */
  private put(u: ParsedUser): void {
    const old = this.map.get(u.key);
    const info: UserInfo = { ...u.info };
    if (old) {
      if (info.followers === null) info.followers = old.followers;
      if (!u.hasVerification) {
        info.blue = old.blue;
        info.type = old.type;
      }
      if (!u.hasPerspective) info.following = old.following;
      this.map.delete(u.key);
    }
    this.map.set(u.key, info);
    while (this.map.size > this.max) {
      const first = this.map.keys().next().value;
      if (first === undefined) break;
      this.map.delete(first);
    }
  }

  /** JSON에서 사용자를 뽑아 저장한다. */
  ingest(json: unknown): void {
    for (const u of parseDetailed(json)) this.put(u);
  }

  get(screenName: string): UserInfo | undefined {
    return this.map.get(screenName.toLowerCase());
  }

  get size(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }
}

export const userStore = new UserStore();
