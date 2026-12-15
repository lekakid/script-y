import { defineFeature } from '../../core/feature';
import { addStyle } from '../../lib/style';
import { buildLayoutCss, layoutAttrs } from './css';
import { startEditMode } from './edit-mode';
import { switchToFollowing } from './for-you';
import { ASIDE_ITEMS, NAV_ITEMS, WIDTH_OPTIONS, type LayoutState } from './options';

export default defineFeature({
  id: 'layout',
  name: '레이아웃',
  description: '타임라인 폭과 화면 요소를 정리합니다',
  defaultEnabled: true,
  setup(ctx) {
    const { storage } = ctx;
    const html = document.documentElement;
    const applied = new Set<string>();
    let cancelSwitch: (() => void) | null = null;
    let lastForYou = false;
    let stopEdit: (() => void) | null = null;

    const read = (key: string, fallback: unknown): unknown => storage.get<unknown>(key, fallback);

    function state(): LayoutState {
      const w = read('width', '');
      return {
        width: typeof w === 'string' && WIDTH_OPTIONS.some((o) => o.value === w) ? w : '',
        hideRight: read('hideRight', false) === true,
        hideAside: ASIDE_ITEMS.filter((a) => read(`aside.${a.id}`, false) === true).map((a) => a.id),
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
      // 편집 중에는 전환하지 않고, 편집이 끝날 때 한 번 시도한다
      const turnedOn = s.hideForYou && !lastForYou && !stopEdit;
      lastForYou = s.hideForYou;
      if (turnedOn) maybeSwitch();
      if (!s.hideForYou) {
        cancelSwitch?.();
        cancelSwitch = null;
      }
    }

    const style = addStyle(buildLayoutCss());

    const onChange = (): void => apply();
    ctx.settings.action({
      label: '편집 시작',
      description: '설정을 닫고 실제 화면에서 숨길 요소를 누르고, 타임라인 폭을 끌어서 정합니다.',
      prominent: true,
      closePanel: true,
      run: () => {
        if (stopEdit) return;
        stopEdit = startEditMode({
          storage,
          apply,
          onDone: () => {
            stopEdit = null;
            if (lastForYou && inHome()) maybeSwitch();
            ctx.events.emit('ui:open-settings', { featureId: 'layout' });
          },
        });
      },
    });
    ctx.settings.select({
      key: 'width',
      label: '타임라인 폭',
      default: '',
      options: WIDTH_OPTIONS,
      display: 'segmented',
      group: '화면 폭',
      onChange,
    });
    ctx.settings.toggle({ key: 'hideRight', label: '오른쪽 사이드바 숨기기', default: false, group: '화면 폭', onChange });
    for (const a of ASIDE_ITEMS) {
      ctx.settings.toggle({ key: `aside.${a.id}`, label: a.label, default: false, group: '오른쪽 사이드바에서 숨기기', layout: 'grid', onChange });
    }
    for (const n of NAV_ITEMS) {
      ctx.settings.toggle({ key: `nav.${n.id}`, label: n.label, default: false, group: '왼쪽 메뉴에서 숨기기', layout: 'grid', onChange });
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
      stopEdit?.();
      stopEdit = null;
      offRoute();
      cancelSwitch?.();
      cancelSwitch = null;
      style.remove();
      for (const name of applied) html.removeAttribute(name);
      applied.clear();
    };
  },
});
