# SEOUL: GANGNAM

서울 강남역 사거리 주변을 3인칭이나 1인칭으로 탐험하는 브라우저 3D 게임입니다. 첫 지역은 약 256m × 256m이며, OpenStreetMap의 도로 중심선과 건물 윤곽을 바탕으로 생성했습니다. 한글 상가 간판, 지하철 출입구, 중앙 차선과 횡단보도, 가로시설을 걸으며 살펴볼 수 있습니다.

## 로컬 실행

Node.js 24와 npm을 사용합니다. 데스크톱에서 마우스, 키보드와 WebGL 2를 지원하는 브라우저를 사용하세요.

```sh
npm ci
npm run dev
```

터미널에 표시되는 주소를 열고 탐색을 시작합니다.

탐험 메뉴의 그래픽 품질에서 Mobile, Balanced, High를 선택할 수 있습니다. 선택을 바꾸면 앱이 다시 로드됩니다. 기본 설정은 휴대폰에서 Mobile, 그 외 환경에서 Balanced입니다.

| 입력 | 동작 |
| --- | --- |
| W, A, S, D | 카메라 이동 |
| 마우스 | 시점 회전 |
| Shift | 달리기 또는 자유 시점에서 빠르게 이동 |
| C | 3인칭 → 1인칭 → 자유 시점 전환 |
| Space | 도보 점프 |
| Space, Ctrl | 자유 시점 상승 및 하강 |
| Esc | 포인터 잠금 해제 및 탐색 일시정지 |

## 휴대폰에서 열기

WebGL 2를 지원하는 모바일 브라우저에서 방향 버튼을 누르고 화면을 드래그해 탐험합니다. 방향 버튼과 **달리기**를 함께 누르면 달립니다. **시점**을 터치해 자유 시점으로 전환하면 **상승**과 **하강** 버튼이 표시됩니다.

컴퓨터와 휴대폰을 같은 Wi-Fi에 연결하세요. 컴퓨터에서 `npm run dev -- --host 0.0.0.0`을 실행한 뒤 휴대폰 브라우저에서 터미널에 표시된 **Network** 주소를 엽니다.

## 검증과 빌드

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

이미 설치한 Chromium으로 테스트하려면 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`에 실행 파일 경로를 지정합니다. 브라우저 검증은 빌드된 `dist/`를 대상으로 실행되며 스크린샷은 `test-results/`에 기록됩니다.

## GitHub Pages 준비

기본 빌드는 상대 경로를 사용합니다. 저장소 경로를 명시하는 경우 `VITE_BASE_PATH=/game/ npm run build`를 사용하고 `dist/`를 Pages에 올립니다. 워크플로는 타입 검사, 단위 테스트, 빌드와 브라우저 검증을 수행합니다.

- [단계별 진행 상태](docs/ROADMAP.md)
- [시스템과 지리 데이터](docs/ARCHITECTURE.md)
- [에셋과 출처](docs/ASSETS.md)
- [강남역 현장 참고 자료](docs/GANGNAM-REFERENCES.md)
- [Phase 1 시각 품질 검토와 에셋 규격](docs/VISUAL-QUALITY.md)
- [성능 검증](docs/PERFORMANCE.md)

지도 데이터 © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).

Phase 2 개발은 `phase-2-vehicle-gameplay` 브랜치에서 진행한다. 실행 환경과 인수 절차는 [개발 인수 문서](docs/HANDOFF.md), 단계별 결과는 [개발 기록](docs/PROGRESS.md)에 있다.

## Phase 2.2 차량 물리 시운전

시작 메뉴에서 **차량 물리 시운전 → 시운전 시작**을 선택한다. 테헤란로 서행 차로에서 출발하며 W로 가속하고 A와 D로 조향한다. S를 누르고 있으면 제동 후 후진하며 Space는 브레이크만 작동한다. Esc로 일시정지할 수 있다. 메뉴의 **도보 탐험**을 선택하면 캐릭터로 돌아간다. [실제 시운전 화면](docs/visual/phase-2/stages/2.2-sedan.jpg)
