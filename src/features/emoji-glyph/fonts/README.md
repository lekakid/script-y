# 내장 폰트

폰트가 설치되지 않은 사용자도 대상 문자를 볼 수 있도록 스크립트에 data URL로 넣는 폰트입니다. `ranges.ts`가 `?inline`으로 가져오며, CSS에서는 설치된 폰트(`local()`)를 먼저 찾고 없을 때만 이 폰트를 씁니다.

## NotoSansSamaritan-subset.woff2

- 원본: [notofonts/samaritan](https://github.com/notofonts/samaritan) 릴리스 `NotoSansSamaritan-v2.001`의 `NotoSansSamaritan/hinted/ttf/NotoSansSamaritan-Regular.ttf`
- 라이선스: SIL Open Font License 1.1 (`OFL.txt`, 같은 릴리스의 원문). 예약 글꼴 이름이 없어 서브셋도 이름을 바꾸지 않았고, 폰트 안의 저작권·라이선스 필드(name ID 0, 13, 14)는 그대로 남겼습니다.
- 범위: U+0800-083F(Samaritan) 61자. 결합 부호 배치를 위해 레이아웃 기능은 모두 유지합니다.
- 도구: fonttools 4.69.1 (`pip install fonttools brotli`, 저장소 의존성 아님)

다시 만드는 명령:

```powershell
pyftsubset NotoSansSamaritan-Regular.ttf --unicodes=U+0800-083F --flavor=woff2 --layout-features='*' --name-IDs='*' --output-file=NotoSansSamaritan-subset.woff2
```
