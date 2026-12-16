import features from './features';
import { replaceFeatures, startFeatures } from './core/registry';
import { installInterceptor } from './x/interceptor';
import { installSsrCollector } from './x/ssr';
import { drainEarlyBuffer } from './x/early';
import { startRouter } from './x/router';
import { replayTweets, startTweetObserver } from './x/observer';
import { openSettingsPanel } from './ui/settings-panel';
import { createMenu } from './lib/menu';
import { mountLauncher } from './ui/launcher';
import { bus } from './core/events';
import { isReportMode, mountReportMode, startPicker } from './ui/report-mode';
import { toast } from './lib/toast';

// 핫 교체 시 바뀔 수 있는 현재 참조(운영에서는 처음 값 그대로)
let currentFeatures = features;
let openPanel = openSettingsPanel;
let mountLauncherFn = mountLauncher;
// 런처·메뉴는 인자로 받은 배열 대신 항상 현재 배열로 연다(features만 교체돼 런처가 재마운트되지 않아도 최신 목록)
const open = (featureId?: string): void => openPanel(currentFeatures, featureId);

// document-start에서 즉시: 첫 GraphQL 응답을 놓치지 않도록 구독자까지 먼저 준비한다
installInterceptor();
installSsrCollector();
startRouter();
startFeatures(features);
drainEarlyBuffer(); // dev(HMR) 전용: 모듈 로드 전에 선행 스크립트가 모아 둔 응답을 재생

const menu = createMenu('Y');
menu.register('설정 열기', () => open());
menu.register('선택자 복사(리포트 모드)', () => {
  if (isReportMode()) startPicker();
  else toast('스크립트 정보 탭에서 리포트 모드를 켜세요');
});
// 기능이 설정 패널을 다시 열어 달라고 할 때(예: layout 화면 편집 완료)
bus.on('ui:open-settings', ({ featureId }) => open(featureId));

// DOM이 필요한 것(옵저버·런처)은 DOM 준비 후 시작
function onDomReady(): void {
  startTweetObserver();
  mountLauncher(features, () => open());
  mountReportMode(() => currentFeatures);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
} else {
  onDomReady();
}

// HMR(dev 전용, 운영 빌드에서는 통째로 제거). 경계는 features / ui/launcher / ui/settings-panel 뿐이고,
// core·x·lib 변경은 accept하지 않아 전체 새로고침된다.
if (import.meta.hot) {
  import.meta.hot.accept(
    ['./features', './ui/launcher', './ui/settings-panel'],
    ([f, l, p]) => {
      if (p) openPanel = (p as unknown as typeof import('./ui/settings-panel')).openSettingsPanel;
      if (l) mountLauncherFn = (l as unknown as typeof import('./ui/launcher')).mountLauncher;
      if (f) {
        currentFeatures = (f as unknown as typeof import('./features')).default;
        replaceFeatures(currentFeatures);
        replayTweets();
      }
      // 낡은 모듈은 dispose에서 스스로 정리했다. 런처는 새 모듈·새 배열로 다시 붙인다.
      mountLauncherFn(currentFeatures, () => open());
    },
  );
}
