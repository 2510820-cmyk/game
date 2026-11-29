# SEOUL: GANGNAM 개발 인수

실제 서울의 도로와 건물 윤곽을 따라 강남역을 걷고 운전하는 WebGL 2 게임이다. 기준은 `phase-1-5-visual-overhaul`의 `158b1eb`, 개발 브랜치는 `phase-2-vehicle-gameplay`다. 새 세션에서는 이 브랜치를 체크아웃한 뒤 커밋과 작업 트리를 확인한다.

Vite·TypeScript·Babylon.js 8.56.2, Havok 1.3.10, 정적 OSM 청크, PBR과 GLB를 사용한다. 좌표는 동쪽 +X, 북쪽 +Z, 1단위 1m다. 현재 플레이 가능 범위는 256m 정사각형이다. 원거리 타일은 시각 전용이다. 지도 데이터 생성이나 외부 에셋 교체 시 출처와 추정 여부를 보존한다.

`src/core/Game.ts`가 입력, 카메라, 플레이어, 월드와 물리의 수명을 관리한다. `src/world/`는 정적 청크, `src/assets/`는 공유 GLB 템플릿, `src/player/`는 보행 충돌과 아바타, `src/physics/`는 Havok 세계를 담당한다. 기존 시각 자산, 원점, 음수 청크 인덱스와 OSM ID를 보존한다.

현재 단계와 다음 작업, 검증 이력은 [PROGRESS.md](PROGRESS.md)에 기록한다. 매 단계마다 타입 검사, 단위 테스트, 프로덕션 빌드 및 Chromium E2E를 실행하고 스크린샷과 커밋을 남긴다. CI는 Ubuntu 24.04와 Node 24를 사용한다. 사용자가 승인한 게임플레이 브랜치에서만 작업한다.

2026-11-29 재개 기준은 원격 `640fd0d`다. Phase 2.1 CI 통과를 확인했다. 다음 작업은 동일 커밋의 Chromium 점프·착지 캡처를 보관한 뒤, Phase 2.2 세단의 바퀴별 접지와 타이어 힘을 기존 `PhysicsWorld.advance`의 고정 스텝에 연결하는 것이다.

로컬 Phase 2.1 재검증과 점프 캡처를 마쳤다. 다음 체크포인트는 세단 서스펜션, 가속·제동·후진과 자동 변속에 대한 실제 WASM 테스트다.

2.2 물리 모듈 이후에는 네 바퀴의 물리 상태를 주행용 GLB에 적용하고 스트리밍 청크와 정적 충돌체를 연결한다. 도보 입력과 분리된 시운전에서 실제 브라우저 검증을 수행한다.

주행용 GLB와 충돌 자원이 준비됐다. `SedanVisual.updateWheels(car.wheels)`와 `world.advance(dt, car.beforeStep, car.afterStep)`를 시운전 모드에서 호출한다. 도보 기본 모드 회귀 및 테헤란로 청크 횡단을 Chromium에서 확인한다.

2.2 시운전을 연다. 게임 시작 메뉴에서 **차량 물리 시운전**을 선택하거나 배포 경로에 `?mode=vehicle-trial`을 붙인다. 2.3에서는 같은 `SedanPhysics`와 `SedanVisual`을 도보 월드에 두고, 근접한 차량에 승차 후 정지 상태에서 안전하게 하차하는 흐름과 차량 카메라를 연결한다. 2.4의 전용 모바일 운전 UI·계기판과 실기기 성능 검증은 후속 항목이다.
