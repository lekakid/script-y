import { defineFeature } from '../../core/feature';
import { addStyle } from '../../lib/style';
import { buildLayoutCss, layoutAttrs } from './css';
import { startEditMode } from './edit-mode';
import { ACTION_ITEMS, ASIDE_ITEMS, NAV_ITEMS, WIDTH_OPTIONS, type LayoutState } from './options';

export default defineFeature({
  id: 'layout',
  name: '레이아웃',
  description: '타임라인 폭과 화면 요소를 정리합니다',
  defaultEnabled: true,
  setup(ctx) {
    const { storage } = ctx;
    const html = document.documentElement;
    const applied = new Set<string>();
    let stopEdit: (() => void) | null = null;

    const read = (key: string, fallback: unknown): unknown => storage.get<unknown>(key, fallback);

    function state(): LayoutState {
      const w = read('width', '');
      return {
        width: typeof w === 'string' && WIDTH_OPTIONS.some((o) => o.value === w) ? w : '',
        hideRight: read('hideRight', false) === true,
        hideAside: ASIDE_ITEMS.filter((a) => read(`aside.${a.id}`, false) === true).map((a) => a.id),
        hideNav: NAV_ITEMS.filter((n) => read(`nav.${n.id}`, false) === true).map((n) => n.id),
        hideAction: ACTION_ITEMS.filter((a) => read(`action.${a.id}`, false) === true).map((a) => a.id),
        hideAds: read('hideAds', false) === true,
        hideWhoToFollow: read('hideWhoToFollow', false) === true,
      };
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
    for (const a of ACTION_ITEMS) {
      ctx.settings.toggle({ key: `action.${a.id}`, label: a.label, default: false, group: '게시물 메뉴에서 숨기기', layout: 'grid', onChange });
    }
    ctx.settings.toggle({ key: 'hideAds', label: '광고 트윗 숨기기', default: false, group: '피드', onChange });
    ctx.settings.toggle({
      key: 'hideWhoToFollow',
      label: '타임라인의 팔로우 추천 숨기기',
      default: false,
      group: '피드',
      onChange,
    });

    apply();

    return () => {
      stopEdit?.();
      stopEdit = null;
      style.remove();
      for (const name of applied) html.removeAttribute(name);
      applied.clear();
    };
  },
});
