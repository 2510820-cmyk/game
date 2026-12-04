# Phase 2.5.3 투어링 세단 검증

## 2.5.3 사용자 최종 승인 · 2.5.4 착수

사용자가 실제 태블릿 Chrome 가로 화면에서 10/10 통과, 추가 개선 의견 없음으로 2.5.3을 승인했다. 외관, 실내, 가속·제동·조향, 바퀴 회전·조향, 실내 핸들, 속도계·RPM, 승하차·시점, 반사·도장, 엔진음·환경음, 심각한 프레임 저하 없이 주행을 확인했다. 실제 PC GPU 성능, 태블릿 FPS, 장시간 발열 및 최종 실사 수준은 미검증이다. [검증 CI](https://github.com/2510820-cmyk/game/actions/runs/47262714688)

[신규 차량 시운전](https://gangnam-touring-drive.glazeddeck64.chatgpt.site/?mode=vehicle-trial) · [PC 고품질](https://gangnam-touring-drive.glazeddeck64.chatgpt.site/?mode=vehicle-trial&quality=high). 소유자 계정으로 접속한다.

## 외관과 운전석

왼쪽은 3c4d936의 프로덕션 빌드, 오른쪽은 c791dea의 실제 Sites 배포본이다. 1024 × 600, Chromium WebGL 2/SwiftShader, High, 동일 출발점·시간대·카메라 설정이다. 두 세션의 캡처 프레임과 움직인 거리는 조금 다르다.

![기존과 신규 차체 및 전방 램프](visual/phase-2-5-3/orbit-comparison.jpg)

![기존과 신규 운전석](visual/phase-2-5-3/cabin-comparison.jpg)

앞쪽 렌즈 일부가 후미등의 붉은 재질을 공유했다. 방향지시등을 호박색으로 분리하고 반사경은 금속 재질로 유지했다. 기존 계기 메시의 발광만으로는 운전석에서 눈금이 읽히지 않았다. 속도와 회전수 눈금 두 벌을 따로 그려 인쇄면을 만들고 바늘은 차의 실제 속도와 엔진 RPM에 연결했다. 하차 안내는 운전대 오른쪽으로 옮겼다. 조향 휠 테두리가 계기 상단 일부와 겹치며 모바일에서는 작은 숫자를 읽기 어렵다. 우측 상단 디지털 계기에도 속도와 RPM이 표시된다.

## 재현 및 측정

| 배포본 | 자동차 | 입력 | 주행 중 표본 | 접지 | 카메라 | JS 예외 |
| --- | --- | --- | --- | --- | --- | --- |
| 1024 × 600 High | touring-high.glb HTTP 200 | 키보드 W | 2.386 m/s, D1 | 4/4 | 후방 → 자유 → 운전석 | 0 |
| 844 × 390 Mobile | touring-mobile.glb HTTP 200 | Chromium CDP 터치 페달 | 2.258 m/s, D1 | 4/4 | 터치 버튼으로 3시점 | 0 |

[키보드 기록](visual/phase-2-5-3/hosted/high.json) · [모바일 터치 기록](visual/phase-2-5-3/hosted/mobile.json) · [모바일 운전석](visual/phase-2-5-3/hosted/mobile-cabin.jpg) · [검사 스크립트](../scripts/verify/drive-touring.mjs)

게임 소스 c791deaa1ac2617ba4fc7a6a7a46345f20fdf948, Sites 소스 8c19e13d2a3e4d72baa130c48853c3807d8921e4. 기존 2.5.2 전체 [회귀 CI](https://github.com/2510820-cmyk/game/actions/runs/47243403061) 성공. [2.5.3 회귀 CI](https://github.com/2510820-cmyk/game/actions/runs/47262714688).

## 품질 평가 범위

차체는 다층 PBR 도장과 구역별 사전 생성 HDR 환경 반사를 사용한다. 움직이는 주변 물체의 SSR, 실시간 후방 미러, 실내 가죽의 미세 노멀과 물리적 문 개폐는 남아 있다. 다른 차종의 데이터 계약과 현재 4륜 솔버 범위는 [아키텍처](ARCHITECTURE.md#신규-차량-등록), 모델별 예산과 라이선스는 [에셋 장부](ASSET-LICENSES.md#253-투어링-세단)에 기록했다. 실제 모바일 GPU 프레임률, 발열과 실기기 계기 가독성은 사용자 평가 대기 상태다.

### 운전석 계기의 가속 응답

최종 배포본 운전석에서 정차 시 0 m/s·830 RPM, 가속 중 8.743 m/s(31.5 km/h)·2,782 RPM을 샘플링했다. 같은 주행의 캡처에서 속도 바늘과 회전수 바늘이 각각 더 높은 눈금으로 이동했다. 화면 캡처는 텔레메트리를 읽은 직후라 프레임이 약간 다를 수 있다. [정차 화면](visual/phase-2-5-3/hosted/gauges-idle.png) · [가속 화면](visual/phase-2-5-3/hosted/gauges-accelerating.png) · [주행 데이터](visual/phase-2-5-3/hosted/gauge-run.json)

## 최종 회귀

최종 배포 소스 `c791deaa1ac2617ba4fc7a6a7a46345f20fdf948`의 타입 검사·Vitest 52/52·Chromium E2E 23/23·프로덕션 빌드가 모두 통과했다. [CI 47262714688](https://github.com/2510820-cmyk/game/actions/runs/47262714688). 배포 뒤의 커밋은 검증 스크립트, 캡처와 문서를 갱신했다.
