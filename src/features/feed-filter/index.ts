import { defineFeature } from '../../core/feature';
import { addStyle } from '../../lib/style';
import { createStorage } from '../../lib/storage';
import { SEL, SEL_FEED } from '../../x/selectors';
import { getTweetAuthor, getTweetId } from '../../x/tweet';
import { ARTICLE_ATTR, buildFeedCss, feedAttrs } from './css';
import { userStore } from './users';
import { LIMIT_ALL, formatFollowerLimit, shouldHide, type Verdict, type VerifiedOptions } from './verified';

/** 슬라이더 눈금: 0 = 꺼 둠, 양수 = 팔로워가 이보다 적으면 숨김, LIMIT_ALL(-1) = 모두 숨김. 오른쪽으로 갈수록 넓게 숨긴다 */
const LIMIT_VALUES = [0, 100, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, LIMIT_ALL];
const DETAIL_RE = /^\/[^/]+\/status\/(\d+)(?:\/|$)/;

/** 인용 프레임 밖의 작성자 영역에 파란 인증 마크가 있는지 */
function hasBlueBadge(article: HTMLElement): boolean {
  return Array.from(article.querySelectorAll(SEL_FEED.verifiedBadge)).some((el) => !el.closest(SEL.quoteFrame));
}

/** 상세 화면의 본문 게시물인지(URL의 status id와 같음) */
function isDetailBody(article: HTMLElement): boolean {
  const m = location.pathname.match(DETAIL_RE);
  return !!m && m[1] === getTweetId(article);
}

export default defineFeature({
  id: 'feedFilter',
  name: '피드 필터',
  description: '광고·추천·인증 계정 게시물을 타임라인에서 걸러냅니다',
  defaultEnabled: true,
  setup(ctx) {
    const { storage } = ctx;
    const html = document.documentElement;
    const applied = new Set<string>();
    /** 처리한 article(연결이 끊기면 버린다) */
    const tracked = new Set<HTMLElement>();
    /** 정보가 부족해 일단 보여 둔 article */
    const pending = new Set<HTMLElement>();

    // layout에 있던 설정을 한 번 옮긴다
    const legacy = createStorage('layout');
    for (const key of ['hideAds', 'hideWhoToFollow']) {
      if (storage.get<unknown>(key, undefined) === undefined && legacy.get<unknown>(key, false) === true) storage.set(key, true);
    }

    const readBool = (key: string, fallback: boolean): boolean => {
      const v = storage.get<unknown>(key, fallback);
      return typeof v === 'boolean' ? v : fallback;
    };

    function options(): VerifiedOptions {
      const raw = storage.get<unknown>('verifiedLimit', 0);
      const limit = typeof raw === 'number' && LIMIT_VALUES.includes(raw) ? raw : 0;
      return {
        enabled: limit !== 0,
        maxFollowers: limit > 0 ? limit : null,
        exceptFollowing: readBool('verifiedExceptFollowing', true),
      };
    }

    function applyAttrs(): void {
      const attrs = feedAttrs({ hideAds: readBool('hideAds', false), hideWhoToFollow: readBool('hideWhoToFollow', false) });
      for (const [name, value] of Object.entries(attrs)) {
        if (value === null) {
          html.removeAttribute(name);
          applied.delete(name);
        } else {
          html.setAttribute(name, value);
          applied.add(name);
        }
      }
    }

    function judge(article: HTMLElement, opts: VerifiedOptions): Verdict {
      if (!opts.enabled || isDetailBody(article)) return 'show';
      const author = getTweetAuthor(article);
      return shouldHide({ badge: hasBlueBadge(article), user: author ? userStore.get(author) : undefined, opts });
    }

    function evaluate(article: HTMLElement, opts: VerifiedOptions): void {
      const v = judge(article, opts);
      if (v === 'hide') article.setAttribute(ARTICLE_ATTR, '');
      else article.removeAttribute(ARTICLE_ATTR);
      if (v === 'unknown') pending.add(article);
      else pending.delete(article);
    }

    function reevaluate(set: Set<HTMLElement>): void {
      const opts = options();
      for (const a of [...set]) {
        if (!a.isConnected) {
          set.delete(a);
          pending.delete(a);
          continue;
        }
        evaluate(a, opts);
      }
    }

    const onChange = (): void => {
      applyAttrs();
      reevaluate(tracked);
    };

    const style = addStyle(buildFeedCss());

    ctx.settings.toggle({ key: 'hideAds', label: '광고 게시물 숨기기', default: false, group: '피드', onChange });
    ctx.settings.toggle({ key: 'hideWhoToFollow', label: '타임라인의 팔로우 추천 숨기기', default: false, group: '피드', onChange });
    ctx.settings.range({
      key: 'verifiedLimit',
      label: '인증 마크(파란색) 계정 게시물 숨기기',
      default: 0,
      values: LIMIT_VALUES,
      format: formatFollowerLimit,
      group: '인증 계정',
      hint: '팔로워가 기준보다 적은 계정을 숨깁니다. 기업·정부 계정과 상세 화면 본문은 제외하고, 팔로워 수를 모르면 보여 둡니다.',
      onChange,
    });
    ctx.settings.toggle({
      key: 'verifiedExceptFollowing',
      label: '팔로우 중인 계정은 제외',
      default: true,
      group: '인증 계정',
      onChange,
    });

    applyAttrs();

    const offTweet = ctx.events.on('x:tweet', ({ article }) => {
      tracked.add(article);
      evaluate(article, options());
    });
    const offGraphql = ctx.events.on('x:graphql', ({ json }) => {
      userStore.ingest(json);
      if (pending.size) reevaluate(pending);
    });
    const offRoute = ctx.events.on('x:route', () => reevaluate(tracked));

    return () => {
      offTweet();
      offGraphql();
      offRoute();
      style.remove();
      for (const name of applied) html.removeAttribute(name);
      applied.clear();
      for (const a of tracked) a.removeAttribute(ARTICLE_ATTR);
      tracked.clear();
      pending.clear();
    };
  },
});
