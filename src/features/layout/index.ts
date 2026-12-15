import { defineFeature } from '../../core/feature';
import { addStyle } from '../../lib/style';
import { buildLayoutCss, layoutAttrs } from './css';
import { switchToFollowing } from './for-you';
import { NAV_ITEMS, WIDTH_OPTIONS, type LayoutState } from './options';

export default defineFeature({
  id: 'layout',
  name: '레이아웃',
  defaultEnabled: true,
  setup(ctx) {
    const { storage } = ctx;
    const html = document.documentElement;
    const applied = new Set<string>();
    let cancelSwitch: (() => void) | null = null;
    let lastForYou = false;

    const read = (key: string, fallback: unknown): unknown => storage.get<unknown>(key, fallback);

    function state(): LayoutState {
      const w = read('width', '');
      return {
        width: typeof w === 'string' && WIDTH_OPTIONS.some((o) => o.value === w) ? w : '',
        hideRight: read('hideRight', false) === true,
        hideNav: NAV_ITEMS.filter((n) => read(`nav.${n.id}`, false) === true).map((n) => n.id),
        hideAds: read('hideAds', false) === true,
        hideWhoToFollow: read('hideWhoToFollow', false) === true,
        hideForYou: read('hideForYou', false) === true,
      };
    }

    function inHome(): boolean {
      return location.pathname === '/home';
    }

    function maybeSwitch(): void {
      cancelSwitch?.();
      cancelSwitch = null;
      if (lastForYou && inHome()) cancelSwitch = switchToFollowing();
    }

    function apply(): void {
      const s = state();
      for (const [name, value] of Object.entries(layoutAttrs(s))) {
        if (value === null) {
          html.removeAttribute(name);
          applied.delete(name);
        } else {
          html.setAttribute(name, value);
          applied.add(name);
        }
      }
      // 켜는 순간에만 전환을 시도한다(이미 켜져 있던 상태에서 다른 옵션을 바꿀 때는 건드리지 않음)
      const turnedOn = s.hideForYou && !lastForYou;
      lastForYou = s.hideForYou;
      if (turnedOn) maybeSwitch();
      if (!s.hideForYou) {
        cancelSwitch?.();
        cancelSwitch = null;
      }
    }

    const style = addStyle(buildLayoutCss());

    const onChange = (): void => apply();
    ctx.settings.select({
      key: 'width',
      label: '타임라인 폭',
      default: '',
      options: WIDTH_OPTIONS,
      group: '화면 폭',
      onChange,
    });
    ctx.settings.toggle({ key: 'hideRight', label: '오른쪽 사이드바 숨기기', default: false, group: '화면 폭', onChange });
    for (const n of NAV_ITEMS) {
      ctx.settings.toggle({ key: `nav.${n.id}`, label: `${n.label} 숨기기`, default: false, group: '왼쪽 메뉴', onChange });
    }
    ctx.settings.toggle({ key: 'hideAds', label: '광고 트윗 숨기기', default: false, group: '피드', onChange });
    ctx.settings.toggle({
      key: 'hideWhoToFollow',
      label: '타임라인의 팔로우 추천 숨기기',
      default: false,
      group: '피드',
      onChange,
    });
    ctx.settings.toggle({
      key: 'hideForYou',
      label: '홈의 ‘추천’ 탭 숨기기',
      default: false,
      hint: '홈에서 팔로잉 탭으로 바꿔 엽니다',
      group: '피드',
      onChange,
    });

    apply();
    // 경로 진입당 한 번: 홈에 들어올 때마다 추천 탭이 선택돼 있으면 팔로잉으로 전환
    const offRoute = ctx.events.on('x:route', ({ url, prev }) => {
      if (lastForYou && url.pathname === '/home' && prev?.pathname !== '/home') maybeSwitch();
    });

    return () => {
      offRoute();
      cancelSwitch?.();
      cancelSwitch = null;
      style.remove();
      for (const name of applied) html.removeAttribute(name);
      applied.clear();
    };
  },
});
