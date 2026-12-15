# Y — x.com 전용 유저스크립트

Vite + vite-plugin-monkey, TypeScript, pnpm.

- 구조와 모듈 계약: `docs/architecture.md`
- 실제 x.com에서 동작 확인·DOM/API 조사·스크린샷: `.claude/skills/x-browser/SKILL.md` (도구: `tools/browser/`)

## 작업 규칙
- 공용 계약(`src/core/*`, `src/lib/*`, `src/x/*`, `src/ui/*`의 공개 시그니처)을 바꾸면 `docs/architecture.md`를 같은 변경에서 함께 갱신한다.
- x-browser로 검증할 때 `attach`는 띄운 세션이 작업 id로 끄고, 테스트 중 바꾼 shim 저장값(`localStorage`의 `__ygm:` 키)은 원래대로 되돌린다.
