# SEOUL: GANGNAM 개발 인수

## Phase 2.4.6-A

de8ab62와 4751efb의 전체 CI(46/19), 전체 명세의 blob을 대조했다. 기존 프리셋 변경은 재로딩, 카메라 전환은 모든 입력 해제, HUD는 같은 DOM 속성을 반복 기록한다. 같은 Chromium·해상도에서 도보·차량·터치 주행 및 메뉴 왕복을 측정한다. 다음은 상태별 HUD와 모바일 입력, 실시간 설정, 변경값 갱신, 전체 회귀 순서다.

## 현재 인수 지점 · Phase 2.4.5 완료

- 브랜치는 `phase-2-vehicle-gameplay`, 마지막 전체 검증 소스는 `4751efbcf16b85620acb07c598271940717dbb73`이다. 이후 원격 변경은 문서와 브라우저 측정 자료다. 원자료 보존 커밋은 `0581e6b`, 측정표·파형 보존 커밋은 `1f41df1`이다. 실제 최신 문서 SHA는 `git ls-remote origin refs/heads/phase-2-vehicle-gameplay`로 확인한다. [최종 CI](https://github.com/2510820-cmyk/game/actions/runs/46921236907)
- 다음 승인 대상은 **Phase 2.4.6 HUD·설정 통합 및 최적화**다. 기존 `GameAudio` 마스터와 독립적인 엔진·차량·도시·캐릭터 버스, `gangnam:audio:v1` 설정, 모바일 핸들·페달·경적·멀티터치, 지도 및 계기판을 이어받는다. 음원 라이선스 표시는 게임 설정에서 열 수 있다. [전체 명세](PHASE-2.4-SPEC.md) · [구조](ARCHITECTURE.md#도시-환경음과-발걸음) · [에셋](ASSETS.md#phase-245-도시-및-캐릭터-음원)
- 도시음은 실제 강남 옥상 녹음과 합성 바람이다. 도로 노출도와 발소리 접촉 시점은 월드·이동 데이터를 바탕으로 산출한다. 상업시설별 음원에는 위치 데이터가 더 필요하다. 사람의 청취 평가, 실제 기기 오디오·화면 잠금 복귀, GPU·장시간 메모리·발열은 남은 검증 항목이다. [녹음·검증표](PERFORMANCE.md#phase-245-도시-환경음과-발소리)
- 재현 시 Node.js 24에서 `npm ci`, `npm run typecheck`, `npm test`, `VITE_BASE_PATH=/game/ npm run build`, `npx playwright install --with-deps chromium`, `VITE_BASE_PATH=/game/ npm run test:e2e` 순서로 실행한다. 구역·발소리만 검사하려면 마지막 명령에 `-- tests/e2e/district-audio.spec.ts`를 붙인다. 기존 성공 기준은 Vitest 46건과 Chromium 19건이다.
- 기존 Phase 2.3 체험판은 그대로 사용한다. 다음 체험판 배포는 2.4.7 일정이다. [기존 체험판](https://seoul-gangnam-drive.safecarp256.chatgpt.site/) · [후속 로드맵](ROADMAP.md)

## Phase 2.4.5 진행 당시 기록

### Phase 2.4.5-F 통합 검증 기록

원격 소스 `4751efbcf16b85620acb07c598271940717dbb73`에서 전체 CI가 성공했다. TypeScript, Vitest 46/46, `/game/` 프로덕션 빌드, Chromium E2E 19/19를 확인했다. 같은 실행에서 녹음한 도보·구역 전환·카메라·주행 출력과 PC·모바일 에뮬레이션 화면을 저장했다. [성공한 CI](https://github.com/2510820-cmyk/game/actions/runs/46921236907) · [원자료](audio/phase-2-4-5/ci-46921236907/)

### Phase 2.4.5-F

실제 Chromium에서 걷기와 달리기, 점프·착지·보행 복귀 및 독립 음량 저장을 확인했다. 발걸음 8회가 보도블록과 아스팔트에 닿았으며, 녹음과 원자료를 docs/audio/phase-2-4-5에 보존했다. 다른 시나리오와 전체 CI는 진행 중이다.

### Phase 2.4.5-F

399c005 이후 신규 단위 검사 5건과 타입 검사를 통과했다. 계측기는 차량 루프 상한과 도시 루프를 따로 검사한다. 기존 주행에서 카메라·승하차·모바일 회귀 및 도시 레이어 연속성을 검사한다. 구역 이동·발소리 브라우저 측정을 추가 진행한다.

### Phase 2.4.5-E

D는 66f7b41이다. 기존 사운드 설정 키에 도시·캐릭터 게인을 독립 추가했다. 구버전 값은 채널별로 복원한다. 중단 시 발소리를 지우고 도시 레이어는 컨텍스트와 함께 정지·복귀한다. 전체 통합 검증과 실제 게임 녹음은 F에서 수행한다.

### Phase 2.4.5-D

C는 dc33970이다. 기존 사용자 제스처로 시작하는 AudioContext와 디코딩 캐시에 도시·발소리를 연결했다. 카메라 위치를 기준으로 도시 노출도를 읽고, 발 접촉과 차량에는 같은 카메라 좌표 변환을 사용한다. 도시 배경은 스테레오로 확산되고, 실내에서는 별도 저역 통과 필터와 차음이 적용된다.

### Phase 2.4.5-C

B는 48d7e02다. 실제 충돌 후 수평 이동거리와 레이캐스트 접촉 메시를 보행 관찰값으로 사용한다. 발 접촉 이벤트가 없는 GLB에서 보폭을 누적하고, 충분한 체공 후 착지 직전 수직 속도를 한 번 읽는다. 차·자유 시점·중단 시 발소리 보이스를 해제한다. 믹서 연결 전 단계다.

### Phase 2.4.5-B

A는 a639bea다. 탐험 청크의 OSM 도로 중심선·폭·종류에서 대로 접근도와 교차로를 계산한다. 두 번 연속 관측한 구역을 채택하고 독립적인 스테레오 배경 세 층을 크로스페이드한다. 청크 단위 그래프는 생성하지 않는다. 게임 믹서 연동은 D에서 진행한다.

### Phase 2.4.5-A

원격 01a3cea에서 시작했다. 8f6eac9의 전체 CI 성공 및 6b04bc9 명세 동일성을 확인했다. 강남 옥상 현장 녹음, 자체 합성 바람, Kenney 발 접촉음 3종을 준비했다. 통합 전이며 다음 작업은 실제 OSM 청크 분류다.

## 재개 지점 · Phase 2.4.4 완료

개발 브랜치는 `phase-2-vehicle-gameplay`, 마지막 전체 검증 커밋은 `8f6eac9ac67aa45ce360407bb11bacfd55586790`이다. 이 커밋의 TypeScript·Vitest 41건·프로덕션 빌드·Chromium 14건이 성공했다. 기능과 검증 자료를 원격에 저장했다. 이후의 완료 문서 커밋은 같은 실행 코드와 테스트를 사용한다. 최신 원격 SHA는 `git ls-remote origin refs/heads/phase-2-vehicle-gameplay`로 확인한다. [성공한 CI](https://github.com/2510820-cmyk/game/actions/runs/46901435069) · [전체 명세](PHASE-2.4-SPEC.md) · [검증 결과와 제한](PROGRESS.md)

**다음 작업은 사용자 승인 후 Phase 2.4.5 도시 환경음 및 공간 음향이다.** GameAudio의 컨텍스트·마스터와 일시정지/지도 수명주기를 재사용한다. 차량용 엔진 버스와 효과음 버스는 독립 음량을 유지한다. RoadSound·VehicleEffects·HornInput, 성공한 승하차 상태, 실제 Havok 접지 및 충격 데이터를 사용한다. [구조](ARCHITECTURE.md) · [에셋 라이선스](ASSETS.md) · [실제 녹음과 측정 자료](PERFORMANCE.md#phase-244-차량-효과음과-경적)

재현 명령은 `npm ci`, `npm run typecheck`, `npm test`, `VITE_BASE_PATH=/game/ npm run build`, `VITE_BASE_PATH=/game/ npm run test:e2e`다. 실제 장치·사람의 청취·장시간 성능 평가는 별도로 남아 있다. Phase 2.3 [기존 체험판](https://seoul-gangnam-drive.safecarp256.chatgpt.site/)은 보존했다. 2.4.7에서 전체 체험판을 배포한다. 아래 항목들은 개발 중의 과거 체크포인트다.

## Phase 2.4.4-F · 최종 시운전 화면 저장

`f329038`의 운전석·보닛 실음원 게인 검사는 로컬 단독과 원격 모두 통과했다. [전체 CI](https://github.com/2510820-cmyk/game/actions/runs/46896631555)에서 단위 41건, Chromium 13/14건 통과. 유일한 시간 초과는 모든 주행·PCM 단언이 끝나고 WebGL 스크린샷을 저장하던 중 발생했다(캡처 22.77초). 화면 저장·일시정지·종료 검사를 별도 수명주기 후처리로 옮겼다. 주행 180초와 수치 기준은 동일하다. 녹음·측정 원격 커밋은 `d88f721`, 노면 대조 자료는 `65ed13b`다.

## Phase 2.4.4-F · 운전석 효과음 검증 재개

`bde3687`의 [CI](https://github.com/2510820-cmyk/game/actions/runs/46859355828)에서 타입 검사, 단위 41건, /game/ 빌드, Chromium 13/14건 통과. 유일한 실패 시점에 기록된 값은 운전석 필터 1260 Hz, 엔진 게인 0.296, 효과음 게인 0.8, 재생 중인 효과음 루프 0개였다. 실내·보닛 모두 같은 경적이 재생 중일 때 실제 게인을 비교하고 기존 수치 기준을 유지한다. 시운전 녹음·연속 PCM 측정·세 충격 강도의 CI 결과물을 복구했다. 단독 재검증과 전체 CI 완료 대기.

## 2026-12-02 · Phase 2.4.4-F 검증 체크포인트

원격 `b7a9c9c`의 효과음 11개와 A–E 구현을 인수했다. 중단된 단위 테스트 파일은 원격 이력에 없어 현재 구현으로 복원했다. 기준 CI의 실제 Havok 충돌 누락을 재현했다. 같은 물리 스텝에서 첫 접점의 충격량은 0이었고 다음 접점들은 4086, 2928, 5583 N·s였다. 초기 접점들의 최대 충격량을 한 번 전달한다. 노면 캐시가 같은 위치의 청크 해제를 반영하도록 수정했다. 단위·충돌 수정은 `874a561`, 실제 게임 벽 충돌·경적·음원 실패 검사는 `bce60ed`에 저장했다. 타입 검사와 Vitest 40건, 프로덕션 빌드가 통과했다. Chromium에서는 약·중 충돌과 지속 접촉을 확인했고 전체 검증은 진행 중이다. `6ab93cc`에서 PC·모바일 운전, 파일 실패·설정 복원, 세 충돌 강도와 중복 억제를 확인했다. 녹음 표본은 합성 보조음을 포함한 실제 게임의 마스터 출력이다. 후속 체크포인트는 저속·고속 제동, 효과음 버스의 실내 차음과 자유 시점의 공간 이동, 게임 종료 시 자원 해제를 추가 검사한다.

## Phase 2.4.4-E · 통합 검증 대기

A–D는 각각 `ee674ad`, `3a36d9f`, `6657b69`, `f10c733`이다. 효과음은 기존 GameAudio의 컨텍스트를 쓰며 RoadSound와 VehicleEffects가 접지·감속·충돌 텔레메트리를 소비한다. 설정과 카메라 연결을 마친 뒤 브라우저·Havok·녹음 검증을 진행한다. [진행 기록](PROGRESS.md)

## Phase 2.4.4-A · 차량 효과음 개발 중

기준은 원격 `6977498`과 성공한 [CI](https://github.com/2510820-cmyk/game/actions/runs/46822467856/attempts/2)다. 기존 녹음 팩에서 문·경적을 편집하고 일반 노면·바람·마찰·변속·충격용 합성 PCM을 준비했다. B부터 실제 차량 텔레메트리에 연결한다. 대상은 2.4.4까지다. [음원 내역](ASSETS.md) · [전체 명세](PHASE-2.4-SPEC.md)

## 재개 지점 · Phase 2.4.3 완료

`phase-2-vehicle-gameplay`에서 재개한다. 마지막 엔진 구현 및 전체 검증 커밋은 `ba9e66b216af08c484d23bd1f6a42f282addfcd0`다. 이 커밋 이후의 인수 문서 커밋은 녹음·측정 자료와 결과 보고를 포함한다. 원격 HEAD는 `git ls-remote origin refs/heads/phase-2-vehicle-gameplay`로 확인한다. 다음 단계는 **별도 승인 후 Phase 2.4.4 차량 효과음·경적**이다. [구현 CI](https://github.com/2510820-cmyk/game/actions/runs/46777423764) · [전체 명세](PHASE-2.4-SPEC.md) · [세부 진행 및 검증](PROGRESS.md)

`src/audio/GameAudio.ts`가 사용자 제스처, 컨텍스트·믹서, 위치·실내 차음, 일시정지·재개·종료를 담당한다. EngineVoice와 EngineProfile은 기존 VehicleTelemetry를 소비한다. 다음 작업에서도 같은 컨텍스트·버퍼와 물리 데이터를 재사용한다. 물리 모델의 점화 스위치는 없으며 초기 도보 세션의 세단은 공회전, 하차 2초 뒤 종료, 재탑승 시 시동으로 처리한다. 오디오 쪽 상태를 위해 차량 조작을 변경하지 않는다. [설계](ARCHITECTURE.md) · [제작자·라이선스와 편집 내역](ASSETS.md)

재현 명령은 `npm ci`, `npm run typecheck`, `npm test`, `VITE_BASE_PATH=/game/ npm run build`, `VITE_BASE_PATH=/game/ npm run test:e2e`다. Playwright Chromium 또는 설치된 Chromium의 `PLAYWRIGHT_CHROMIUM_EXECUTABLE` 경로를 사용한다. 시운전 테스트는 실제 게임의 마스터 버스 출력을 녹음하고 측정 JSON을 test-results에 남긴다. 음량·음소거는 운전 조작 설정 → 사운드에 있다. [브라우저 출력 녹음](audio/phase-2-4-3/sedan-drive.webm) · [측정 표본](audio/phase-2-4-3/telemetry.csv)

실기기·사람의 청취 평가는 미검증이다. Phase 2.3 체험판은 기존 배포 커밋 `884c17b`에 있으며 이번 단계에는 새 배포가 없다.

## Phase 2.4.3-D · 브라우저 검증 전

실차 녹음 `fb65a42`, RPM·부하 엔진 보이스 `ec41a65`, 카메라·승하차·일시정지 연동 `cd07e14`를 개발 브랜치에 저장했다. 최초 도보 탐험에서는 주차 세단이 공회전 중이다. 운전 후 하차하면 2초간 외부 공회전 후 시동을 끄고 재탑승 시 재시동한다. 차량에는 별도 점화 스위치가 없어 이 상태는 오디오가 관리한다. 전체·엔진 음량과 음소거를 로컬에 저장한다. 다음 검증은 실제 브라우저 출력, 녹음과 기존 주행 회귀다.

## Phase 2.4.3-A · 2026-12-02

기준 HEAD `9d12fa0`의 [CI](https://github.com/2510820-cmyk/game/actions/runs/46598358443)가 성공했다. 원본 명세는 `6b04bc9`와 동일하다. 기존 엔진 오디오 구현은 없었다. GGBotNet CC0 실차 녹음에서 루프 4개와 시동·종료 클립을 준비했다. 출처와 편집 내역은 [에셋 기록](ASSETS.md) 참조. 다음 작업은 공통 텔레메트리를 Web Audio 믹서에 연결하고 브라우저 출력을 검증하는 것이다.

## 이전 재개 지점 · Phase 2.4.2 검증 완료

개발 브랜치는 `phase-2-vehicle-gameplay`다. 원격 미니맵 `ed0c1ae`와 계기판 `97c0c2a`를 포함한 `480d4f6`에서 타입 검사, Vitest 31건, 프로덕션 빌드와 Chromium E2E 10건을 검증했다. 재개할 때는 이 브랜치의 최신 HEAD와 다음 문서를 확인한다. [전체 명세](PHASE-2.4-SPEC.md) · [검증 기록과 화면](PROGRESS.md) · [구현 CI](https://github.com/2510820-cmyk/game/actions/runs/46596419981)

미니맵은 `ChunkManager.loadedData`의 탐험용 청크와 기존 월드 좌표를 사용한다. `MapTiles.ts`는 정적 지형·도로를 청크별로 캐시하고, `DistrictMap.ts`는 캐릭터·차량 위치와 차체 방향, 확대 지도, 방향 설정을 담당한다. 확대 지도가 열려 있는 동안 게임이 정지하므로 확대·축소와 크기 변경은 즉시 다시 그려야 한다. 지도를 닫는 동작 안에서 도보·차량 입력을 복구한다.

검증 순서는 `npm ci`, `npm run typecheck`, `npm test`, `VITE_BASE_PATH=/game/ npm run build`, `npx playwright install chromium`, `VITE_BASE_PATH=/game/ npm run test:e2e`다. 지도만 재현하려면 마지막 명령에 `-- tests/e2e/district-map.spec.ts`를 붙인다. PC와 모바일 터치 에뮬레이션으로 검사했으며 실기기 성능과 장시간 플레이는 별도 검증 대상이다.

## 2026-12-01 인수 및 계기판 검증

최초 원격 HEAD는 `53be55f`였고 해당 [Actions](https://github.com/2510820-cmyk/game/actions/runs/46556419995)가 성공했다. 전체 명세는 `6b04bc9`, 계기판 통합 체크포인트는 `97c0c2a`로 개발 브랜치에 저장했다. 이전 계정의 로컬 작업 공간에는 접근할 수 없었다. 전체 원격 브랜치 이력과 GitHub 커밋 조회에서 `d871c475` 및 MapTiles·엔진 오디오 구현을 복구하지 못했다. 기존 instruments.css에는 지도 및 확대 지도 스타일이 있다.

계기판은 기존 Havok 텔레메트리를 그대로 소비한다. 속력은 수평 속도, 부하는 토크 곡선 기반 추정, 슬립은 접지점 횡속도 비율 추정이다. N은 실제 변속기의 중립 상태다. 첫 표시부터 물리 샘플을 읽고 하차 시 페이드 아웃한다. 타입 검사·Vitest 29건·프로덕션 빌드가 통과했다. Chromium 9건도 통과했다. PC·모바일 승하차, 네 카메라, 3점 터치, 청크 경계, 실제 D2 이상 변속·RPM·후진 표시 및 버튼 비중첩을 확인했다. 실기기와 하드웨어 GPU는 미측정이다. [구현 CI](https://github.com/2510820-cmyk/game/actions/runs/46565949151)

실제 서울의 도로와 건물 윤곽을 따라 강남역을 걷고 운전하는 WebGL 2 게임이다. 기준은 `phase-1-5-visual-overhaul`의 `158b1eb`, 개발 브랜치는 `phase-2-vehicle-gameplay`다. 새 세션에서는 이 브랜치를 체크아웃한 뒤 커밋과 작업 트리를 확인한다.

Vite·TypeScript·Babylon.js 8.56.2, Havok 1.3.10, 정적 OSM 청크, PBR과 GLB를 사용한다. 좌표는 동쪽 +X, 북쪽 +Z, 1단위 1m다. 현재 플레이 가능 범위는 256m 정사각형이다. 원거리 타일은 시각 전용이다. 지도 데이터 생성이나 외부 에셋 교체 시 출처와 추정 여부를 보존한다.

`src/core/Game.ts`가 입력, 카메라, 플레이어, 월드와 물리의 수명을 관리한다. `src/world/`는 정적 청크, `src/assets/`는 공유 GLB 템플릿, `src/player/`는 보행 충돌과 아바타, `src/physics/`는 Havok 세계를 담당한다. 기존 시각 자산, 원점, 음수 청크 인덱스와 OSM ID를 보존한다.

현재 단계와 다음 작업, 검증 이력은 [PROGRESS.md](PROGRESS.md)에 기록한다. 매 단계마다 타입 검사, 단위 테스트, 프로덕션 빌드 및 Chromium E2E를 실행하고 스크린샷과 커밋을 남긴다. CI는 Ubuntu 24.04와 Node 24를 사용한다. 사용자가 승인한 게임플레이 브랜치에서만 작업한다.

## Phase 2.3 검증 이력

개발 브랜치는 `phase-2-vehicle-gameplay`다. Phase 2.3은 원격 `6531377`의 이력을 이어 개발했다. Phase 2.3 통합 주행을 검증한 구현 커밋은 `884c17b`다. 최신 브랜치에는 이 커밋의 검증 자료와 인수 문서가 추가될 수 있다. [검증 실행](https://github.com/2510820-cmyk/game/actions/runs/46389315261)

| 체크포인트 | 커밋 | 재개 시 확인할 부분 |
| --- | --- | --- |
| 2.3.0 | `9b703a0` | 일시정지 직전 물리 상태 동기화, 이전 7개 E2E |
| 2.3.1 | `b621b9c` | 차체 방향 후방 추적, 월드 방향 자유 회전 |
| 2.3.2 | `4d4bbac` | 기본 도보 세션의 차량과 승하차 상태 전환 |
| 2.3.3 | `e28de04` | 가상 핸들·페달과 포인터 수명 |
| 2.3.4 | `5143459`, `de41fa0` | 세단 실내 GLB, 네 시점, 조작 설정 |
| 2.3.5 | `7aaae46`, `884c17b` | 양쪽 기기 구성의 통합 주행, 장애물과 리소스 회귀 |

## 게임과 배포

서초대로 보도에서 시작해 횡단보도 옆 세단의 운전석으로 접근한다. PC는 F, 모바일은 차량 탑승 버튼을 사용한다. 정차 후 동일 차량에서 하차·재탑승할 수 있다. 물리 회귀 전용 진입점은 `?mode=vehicle-trial`이다. 조작표는 [README](../README.md), 소유권과 충돌 책임은 [아키텍처](ARCHITECTURE.md)에 있다.

현재 계정 소유의 별도 비공개 Sites 체험판에 `884c17b`를 배포했다. 버전 1에 상대 경로 빌드를 사용했다. 배포 주소에서 데스크톱과 모바일 터치 에뮬레이션의 통합 주행이 모두 통과했다. 기존 계정의 체험판 관리 권한은 확인할 수 없었다. [Phase 2.3 체험판](https://seoul-gangnam-drive.safecarp256.chatgpt.site/)

## Phase 2.4.2 종료 당시 다음 작업

다음 구현 대상은 2.4.3 차량 엔진음이다. 별도 지시를 받으면 기존 차량 텔레메트리의 RPM·기어·부하를 사용한다. 2.4.4 이후 효과음·환경음·설정·최종 배포 요구사항은 전체 명세를 따른다. 실제 스마트폰·태블릿의 터치 감각·발열 및 하드웨어 GPU FPS는 미검증이다. 승하차 애니메이션과 실시간 후방 미러도 후속 개선 대상이다. 256m 구역에서의 청크 경계 검증 결과와 향후 1km 확장의 장거리 스트리밍 부하 검증을 구분한다.

## Phase 2.4 작업 중

기준은 `5327063`, 개발 브랜치는 `phase-2-vehicle-gameplay`다. 계기판, OSM 지도, 차량·도시 음향, 설정 및 통합 검증 순서로 진행한다. 이전 체험판은 기존 주소에 보존한다. 단계별 결과는 PROGRESS.md에서 확인한다.
