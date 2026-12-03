# Phase 2.4.7 인수 체크리스트

## F · 배포 환경 검증 상태 (2026-12-03 UTC)

| 판정 대상 | 저장된 증거 | 상태 |
| --- | --- | --- |
| 배포된 코드 | GitHub 구현 `c11e3ae0be1b6270e731796fdd92be0acb2163c1`, Sites 소스 `ab17b243b39f2d963d6310d96cb57a3a869ae6b4`, 버전 1 | 별도 소유자 전용 사이트에 배포 완료. [빌드 명세](performance/phase-2-4-7/production-build.json) · [체험판](https://seoul-gangnam-24.glazeddeck64.chatgpt.site/) |
| 전체 회귀 | 타입 검사, Vitest 49/49, 프로덕션 빌드, Chromium 21/21 | 구현 SHA에서 성공. [GitHub Actions](https://github.com/2510820-cmyk/game/actions/runs/47099110787) |
| 배포 파일·최초 진입 | 이전 소유자 세션의 파일 259개 모두 HTTP 200, SHA-256 일치, 합계 30,296,931바이트. 배포본의 시작·도보 화면 2장 | 원격 커밋 `226ce0d`에 저장. [파일별 결과](performance/phase-2-4-7/hosted/files.json) · [시작](visual/phase-2-4-7/start.jpg) · [도보](visual/phase-2-4-7/approach.jpg) |
| 배포 주소의 PC·모바일 연속 플레이 | 현재 체크아웃에 해당 주소의 최종 테스트 결과와 양쪽 세션의 네트워크 보고서가 없다. CI 세션 결과는 별도 보관돼 있다. | 판정 대기. 재개 환경의 HTTP 요청은 401이었고 공유 Chromium에는 “Log in to access”가 표시됐다. |

남은 검증은 소유자 인증 상태에서 실행한 배포 주소의 키보드·마우스 및 모바일 터치 시나리오 두 건이다. 이전 실행의 종료 상태, 각 `release-network.json`, PC `driving.json`·`release-resources.json`, 모바일 `mobile-acceptance.json`, 화면이 있으면 먼저 확인한다. 통과한 시나리오는 재사용하고 증거가 없는 쪽만 다음 설정의 테스트 대상으로 지정한다. `--grep "walks to the door"`는 PC, `--grep "boards from the sidewalk"`는 모바일이다.

```sh
PHASE247_URL=https://seoul-gangnam-24.glazeddeck64.chatgpt.site/ \
  npx playwright test -c scripts/verify/phase247.config.ts integrated-driving \
  --workers=1 --output=/tmp/seoul-247-hosted-resume
```

기존 인증 세션은 `PHASE247_STORAGE_STATE` 또는 해당 사이트 전용 실행 환경을 이용한다. 공개 저장소에는 테스트 결과와 화면만 보관한다. 게임 기능, 음향·라이선스 요청, 새로고침 후 설정 복원까지 성공한 경우에만 F를 완료 처리한다.

## A · 개발 브랜치의 검증 기준

2026-12-03, `phase-2-vehicle-gameplay`의 시작 HEAD는 `9e8136655773a001ec012d2d9b06575d33c0dc1f`였다. 마지막 전체 검증 SHA는 `52c9415595dd3e97bdd3d5bf8308e405ebdba5d8`이다. 두 커밋 사이의 변경은 문서·스크린샷·측정 자료다. 타입 검사, Vitest 49/49, `/game/` 프로덕션 빌드와 Chromium E2E 21/21의 성공 기록을 재사용한다. [검증 커밋](https://github.com/2510820-cmyk/game/commit/52c9415595dd3e97bdd3d5bf8308e405ebdba5d8) · [CI 로그](https://github.com/2510820-cmyk/game/actions/runs/47047355406/job/144050442092) · [변경 대조](https://github.com/2510820-cmyk/game/compare/52c9415...9e81366)

최초 명세 커밋 `6b04bc9fcf0077943dad098ad333d7c2351adcb7`과 시작 HEAD의 명세 Git blob은 모두 `55e37ca2c96e114b75a851e15d87e2cdcd926e00`이다. §§21–22는 기능과 연속 플레이, §23은 체크포인트, §24는 별도 체험판과 현장 검증, §25는 결과·증거·한계 보고에 적용한다. [전체 명세](PHASE-2.4-SPEC.md) · [기존 인수 이력](HANDOFF.md)

## 시스템별 구현과 증거

25개 항목 모두 시작 HEAD에 구현되어 있다. 아래 “검증”은 해당 행에 적힌 조건과 관측 결과를 뜻한다. 별도 표기가 없는 테스트의 검증 SHA는 위의 `52c9415`다. 음향 녹음은 이전 검증 SHA `4751efbcf16b85620acb07c598271940717dbb73`의 마스터 출력이다. 물리 스마트폰·태블릿, 하드웨어 GPU, 사람의 청취 평가는 이 표 전체에서 **미검증**이다. [녹음 CI](https://github.com/2510820-cmyk/game/actions/runs/46921236907) · [녹음·측정 원본](audio/phase-2-4-5/ci-46921236907/)

| 시스템 | 검증한 동작과 범위 | 근거 |
| --- | --- | --- |
| 캐릭터 이동·물리 | 걷기·달리기, 점프·착지 후 보행 재개, 장애물 접촉 | [도보 E2E](../tests/e2e/city.spec.ts), [충돌 후 발소리](../tests/e2e/district-audio.spec.ts) |
| 차량 물리·충돌 | 로컬 Havok WASM, 실제 가속·좌우 조향·제동·후진·4륜 접지, 강도별 벽 충돌 | [시운전](../tests/e2e/sedan.spec.ts), [충돌 E2E](../tests/e2e/vehicle-effects.spec.ts) |
| 차량 승하차 | 문 접근, 주행 중 하차 차단, 정차·하차·동일 차량 재탑승 | [PC·터치 연속 세션](../tests/e2e/integrated-driving.spec.ts) |
| 자동 후방 추적 | 회전 뒤 차량 및 카메라의 방위 변화 | [실제 주행](../tests/e2e/integrated-driving.spec.ts), [카메라 단위 검사](../tests/vehicle-camera.test.ts) |
| 360도 자유 시점 | 실제 주행 중 마우스·터치 드래그로 카메라 방위 변화, 회전 계산 | [통합](../tests/e2e/integrated-driving.spec.ts), [카메라](../tests/vehicle-camera.test.ts) |
| 운전석·보닛 시점 | 네 시점 순환, 실내 진입·이탈 시 오디오 필터 변화 | [카메라 E2E](../tests/e2e/district-audio.spec.ts), [실내외 원자료](audio/phase-2-4-5/ci-46921236907/cameras.json) |
| 모바일 회전 핸들 | 좌우 회전 입력값과 실제 차속, 손을 뗀 후 복원 | [터치 주행](../tests/e2e/integrated-driving.spec.ts), [입력 단위 검사](../tests/wheel-input.test.ts) |
| 가속·브레이크 페달 | 실제 전진·후진 속도와 두 페달 동시 정차 | [터치 주행](../tests/e2e/integrated-driving.spec.ts) |
| 모바일 멀티터치 | 핸들·페달·카메라 드래그·경적 4점, 취소·화면 회전 시 입력 해제. 핸들·가속을 모두 유지한 시점 버튼 전환은 B에서 추가 검증 | [터치 주행](../tests/e2e/integrated-driving.spec.ts), [화면 회전](../tests/e2e/hud-layout.spec.ts) |
| 속도계·RPM·기어 | 주행 텔레메트리·계기판의 정지, 가속, 자동변속, 후진 | [시운전](../tests/e2e/sedan.spec.ts), [실제 계기판](visual/phase-2-4-6/desktop-chase.jpg) |
| 미니맵·확대 지도 | 현재 차량 좌표 대조, 지도 방향 저장, 확대 지도에서 조작 차단·복귀 | [지도](../tests/e2e/district-map.spec.ts), [좌표 관측](../tests/e2e/map-observer.ts) |
| 엔진음·변속음 | 사용자 입력 후 시동·공회전, RPM/부하 기반 믹싱, 기어 변경과 효과음 | [엔진 E2E](../tests/e2e/sedan.spec.ts), [믹싱](../tests/engine-mix.test.ts), [출력](audio/phase-2-4-5/ci-46921236907/sedan-drive.webm) |
| 타이어·제동·충돌음 | 조향 노면음, 제동 강도, 벽 충돌 효과음과 연속 접촉 시 중복 방지 | [충돌](../tests/e2e/vehicle-effects.spec.ts), [주행](../tests/e2e/sedan.spec.ts) |
| 경적 | 키·터치 누름, 주행 중 다른 입력과 동시 발생, 해제·취소·하차 시 종료 | [통합](../tests/e2e/integrated-driving.spec.ts) |
| 도시 환경음 | 탐험 시작 후 세 레이어, 골목·대로 게인 변화, 하차 후 유지 | [구역 이동 E2E](../tests/e2e/district-audio.spec.ts), [녹음](audio/phase-2-4-5/ci-46921236907/district.webm) |
| 공간 음향 | 카메라 회전에 따른 차량 패닝, 운전석 필터 900 Hz와 외부 5,320 Hz 관측 | [통합](../tests/e2e/integrated-driving.spec.ts), [측정](audio/phase-2-4-5/ci-46921236907/measurements.json) |
| 지면별 발소리 | 실제 보도블록·아스팔트 접촉 및 출력, 콘크리트 태그는 단위 검사 범위 | [재질·주기](../tests/district-audio.test.ts), [실제 보행](audio/phase-2-4-5/ci-46921236907/walk.json) |
| 점프·착지 음향 | 공중에서 반복 발소리 억제, 접지 때 착지음 1회, 이후 보행 재개. 구현 이벤트는 걷기·달리기·착지다 | [발소리 구현](../src/audio/FootstepAudio.ts), [도보 E2E](../tests/e2e/district-audio.spec.ts) |
| 도보·운전 HUD | 보행/주행 전환 시 조작부와 계기판 전환, 전화·태블릿·울트라와이드 레이아웃 | [HUD 모드](../tests/hud-mode.test.ts), [브라우저 화면](visual/phase-2-4-6/README.md) |
| 통합 설정 메뉴 | 다섯 탭 조작, 지도 → 설정 → 지도 → 같은 차량으로 복귀 | [태블릿 설정](../tests/e2e/hud-settings.spec.ts), [세션](../tests/e2e/integrated-driving.spec.ts) |
| 그래픽 프리셋 | Mobile·Balanced·High 설정 구현, 실제 브라우저에서 High·그림자·해상도 등 적용. 프리셋별 실기기 프레임 시간 미측정 | [설정](../tests/presentation.test.ts), [High 적용](../tests/e2e/hud-settings.spec.ts) |
| 설정 저장·복원 | 재로딩 후 설정 복원, 기본값 복구, 저장소 접근 거부 상태의 조작 | [저장 거부](../tests/e2e/hud-layout.spec.ts), [믹서 복원](../tests/e2e/engine-audio.spec.ts), [설정](../tests/e2e/hud-settings.spec.ts) |
| 청크 스트리밍 | 실제 도보·주행의 X=0 경계 통과, 4륜 접지·지도 좌표 유지. 현재 256m 구역 안에서 장거리 퇴출 횟수 측정은 제한됨 | [청크 검사](../tests/chunks.test.ts), [경계 원자료](performance/phase-2-4-6/README.md) |
| 일시정지·복귀 | 메뉴에서 위치 유지 및 입력 해제, 브라우저 포커스·합성 visibility 이벤트 복귀. 실제 OS 화면 잠금은 미검증 | [지도·주행](../tests/e2e/integrated-driving.spec.ts), [오디오 중단·복귀](../tests/e2e/sedan.spec.ts) |
| 오디오·게임 리소스 관리 | 음원·AudioContext 실패 시 조작 지속, 반복 승하차의 렌더/물리/오디오 계수, 종료 후 연결 오디오 노드·루프 0. 타이머 수 등은 C에서 보완 | [오류 경로](../tests/e2e/engine-audio.spec.ts), [반복 승하차](performance/phase-2-4-6/desktop-boarding-resources.json), [연속 기록](performance/phase-2-4-6/live-session.json) |

## §§21–25에서 추가로 판정할 항목

| 구분 | 재사용할 증거 | 이 자료만으로 확인할 수 없는 항목 |
| --- | --- | --- |
| B · 단일 연속 세션 | PC·터치용 통합 E2E는 도보 접근, 승차, 주행, 청크, 시점·지도·설정, 정차, 하차와 재탑승을 담는다. 별도 시운전은 RPM, D2, 후진, 제동과 오디오 표본을 담는다. [통합](../tests/e2e/integrated-driving.spec.ts) · [시운전](../tests/e2e/sedan.spec.ts) | 인수 요청 1–31번을 같은 페이지 수명에서 연결한다. 시작 도보 지도·발소리, 주행 중 변속·RPM·오디오, 메뉴 전후 차의 동일성, 하차 후 도보와 지도·소리, 재탑승을 기록한다. 터치에서는 핸들+가속을 누른 채 시점 버튼을 바꿔 물리 입력이 유지되는지 확인한다. |
| C · 안정성·성능 | 563초·8회 지도/설정 왕복은 `bf97a4d`, 최종 CI의 2회 재탑승 자원수는 `52c9415`다. 평균/P95/P99와 GC 후 힙은 표본별 환경과 함께 제공한다. [측정·해석](performance/phase-2-4-6/README.md) | 배포 후보의 초기 게임/오디오 시간, 타이머·청크 수명, 빌드/추가 에셋 용량을 기존 값과 구분한다. 실제 장치 성능·발열·배터리·장시간 힙·사람 청취는 실기기 측정 전까지 미검증이다. |
| D · 빌드와 CI | 변경 경로와 명세 blob 대조, 확정된 49/21과 전체 CI. [실행](https://github.com/2510820-cmyk/game/actions/runs/47047355406) | 최종 배포 소스/빌드, 서버 루트의 실제 Vite base와 검증 소스를 연결한다. 실행 코드 변경 시 해당 후보의 회귀 검증이 필요하다. |
| E/F · 배포와 인수 | 기존 2.3 배포 이력, 오디오·모델·지도 출처. [안정판](https://seoul-gangnam-drive.safecarp256.chatgpt.site/) · [라이선스](ASSETS.md) | 별도 사이트의 실제 URL·배포 SHA, 첫 로드와 새로고침, 네트워크/콘솔, WASM·모델·세계·지도·음원, 데스크톱/터치 게임 플레이를 확인한 뒤 기록한다. |
| §23·§25 · 재개 자료 | 개발 브랜치와 기존 로그·화면·녹음. [진행 기록](PROGRESS.md) · [로드맵](ROADMAP.md) | 최종 보고에서 배포·검증·문서 SHA를 구분하고 체크포인트 원격 저장 여부, 미검증 항목, 사용자가 열 수 있는 URL 및 인수인계 경로를 제공한다. |
