import { defineFeature } from '@/core/feature';
import { addStyle } from '@/lib/style';
import { toast } from '@/lib/toast';
import { SEL_LAYOUT } from '@/x/selectors';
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
        // 새 UI의 앱 프레임도 구버전의 가운데 열도 못 찾으면(화면 구조가 바뀌었거나 아직 안 그려짐) 시작하지 않고, 이미 닫힌 설정 패널을 다시 연다
        if (!document.querySelector(`${SEL_LAYOUT.appFrame}, ${SEL_LAYOUT.legacyColumn}`)) {
          toast('화면 구조를 찾지 못해 편집 모드를 시작할 수 없어요.', { type: 'error' });
          ctx.events.emit('ui:open-settings', { featureId: 'layout' });
          return;
        }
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
    ctx.settings.toggle({ key: 'hideRight', label: '사이드바 전체 숨기기', default: false, group: '오른쪽 사이드바', collapsesGroup: true, onChange });
    for (const a of ASIDE_ITEMS) {
      ctx.settings.toggle({ key: `aside.${a.id}`, label: a.label, default: false, group: '오른쪽 사이드바', layout: 'grid', onChange });
    }
    for (const n of NAV_ITEMS) {
      ctx.settings.toggle({ key: `nav.${n.id}`, label: n.label, default: false, group: '왼쪽 메뉴에서 숨기기', layout: 'grid', onChange });
    }
    for (const a of ACTION_ITEMS) {
      ctx.settings.toggle({ key: `action.${a.id}`, label: a.label, default: false, group: '게시물 메뉴에서 숨기기', layout: 'grid', onChange });
    }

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
