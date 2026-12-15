import features from './features';
import { startFeatures } from './core/registry';
import { installInterceptor } from './x/interceptor';
import { installSsrCollector } from './x/ssr';
import { startRouter } from './x/router';
import { startTweetObserver } from './x/observer';
import { openSettingsPanel } from './ui/settings-panel';
import { createMenu } from './lib/menu';
import { mountLauncher } from './ui/launcher';

// document-start에서 즉시: 첫 GraphQL 응답을 놓치지 않도록 구독자까지 먼저 준비한다
installInterceptor();
installSsrCollector();
startRouter();
startFeatures(features);

createMenu('Y').register('설정 열기', () => openSettingsPanel(features));

// DOM이 필요한 것(옵저버·런처)은 DOM 준비 후 시작
function onDomReady(): void {
  startTweetObserver();
  mountLauncher(features);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
} else {
  onDomReady();
}
