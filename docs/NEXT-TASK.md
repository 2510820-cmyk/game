## 서초대로 v6 검수 후보

배포된 구현은 e81044f, 기준 실행은 v5 7580cfc다. 동일 경로의 첫 42프레임과 보행·드론의 12프레임 분포를 확인한다. 실제 태블릿에서 같은 해상도로 시작 지연, 가속·회전과 265m 조감의 순간 정지를 측정하고, 눈높이 상가·포장·수목을 비교한다. [체험판 및 근거](visual/phase-2-5-4-v/v6/README.md)

## 2026-12-07 · 서초대로 v6 인수

v5의 기술 구현을 사용자가 인정했고 시각 품질 승인은 보류했다. 실행 기준은 7580cfc, 인수 원격은 24571be다. [v6 명세](PHASE-2.5.4-V-V6.md)에 따라 거리 입면, 포장, 식생, 초기 로딩과 별도 배포를 진행한다. 914.mp4 원본과 실제 태블릿 성능 재측정은 대기 중이다.

## v5-C 최종 기술 검증 · 2026-12-06

[태블릿 서초대로 시운전](https://gangnam-lighting-drive.glazeddeck64.chatgpt.site/?mode=vehicle-trial&route=seocho&quality=balanced) · [전후 화면](visual/phase-2-5-4-v/v4-v5/comparison.jpg) · [프리셋 화면](visual/phase-2-5-4-v/v4-v5/tier-eye-comparison.jpg).

실행 소스 7580cfca635046573eeea0116ad2927e045620f9, Sites 8a9ffa55f23def2061b7ccd168931f5662e9684f 버전 4. [CI 47651696162](https://github.com/2510820-cmyk/game/actions/runs/47651696162)에서 타입·단위 68건·빌드·Chromium 24건(9+3+6+6)이 통과했다. 전체 CI의 dddcc932056edddaed2679d9102122cf34307721과 배포된 게임의 런타임 소스가 같다. 공개 호스트 파일 397개 일치, 실제 페이지에서 승차·가속·회전 확인.

새 게임 5회는 모두 다른 배치, 시드 42019의 2회는 동일한 배치였다. 서초대로 Balanced 주행 평균 2116→1630ms, P95 2483→1800ms. [이동 모드별 원본 비교](visual/phase-2-5-4-v/v4-v5/movement.json) · [주행 프레임](visual/phase-2-5-4-v/v4-v5/frames.json) · [프리셋별 주행](visual/phase-2-5-4-v/v4-v5/tiers.json). 모바일 터치 에뮬레이션에서 드론 상승·수평 이동·핀치·265m 조감·도보 복귀 통과. 소프트웨어 렌더러의 짧은 표본으로 태블릿 장시간 성능과 발열을 판단할 수 없다.

다음 인수 조건은 실제 태블릿 Balanced 주행 안정성과 시각적 현실감이다. 가방·화물칸 실루엣, 반복 원경 입면, 사거리 내부의 생활감, 실제 점포별 외관은 개선 후보로 남는다. 256m 범위 유지, 다음 단계는 별도 승인 대기.

## v5-C 체험판 배포

[서초대로 체험판](https://gangnam-lighting-drive.glazeddeck64.chatgpt.site/) 버전 4의 실행 소스는 7580cfc다. Sites 8a9ffa5와 GitHub의 실행·빌드 입력 252개 및 배포 파일 397개를 대조했다. [배포 기록](visual/phase-2-5-4-v/v4-v5/hosted/release.json) · [파일별 SHA-256](visual/phase-2-5-4-v/v4-v5/hosted/assets.json). 사용자 태블릿 주행과 시각 승인 대기.

## v5-C 소스 후보

최종 소스에서 검증·출판하고 5회 새 세션 및 동일 시드 재현 점검

<!-- latest v4-v5 -->
## v3 검수 재개 위치

비교 원본은 visual/phase-2-5-4-v/v3 아래에 있다. 이전 버전 cbf742a와 v3 c5f3761을 Chromium Balanced, 같은 해상도·시간·카메라로 비교한다. CI 47538148642와 배포본 HUD 교차 검사 결과를 기록하고 실제 태블릿 재승인을 기다린다. 현재 체험판은 gangnam-lighting-drive 버전 3이다.

## 2.5.4-V 재검수 · 실제 태블릿 불합격

현재 기준은 [필수 재작업 A–E](visual/phase-2-5-4-v/REWORK.md)이다. 사용자 승인 대기.

# Phase 2.5.4 검증
**현재 2.5.4-V** · 서초대로 시범 거리 기준 41e8a3c. 비교 절차 및 진행 상황은 [실제 화면과 측정 기록](visual/phase-2-5-4-v/README.md)에 기록한다. 태블릿 끊김은 사용자 보고로 확인되었고 개선판 승인이 남아 있다.

02de872까지 태양 주기, 대기, CSM, 습윤 코트, SSR/SSAO, 차량 프로브와 평면 미러가 원격에 있다. 이전 임시 검증 스크립트 두 개는 현재 환경에서 찾지 못해 scripts/verify/lighting-drive.mjs로 대체했다. CI 47282697040은 타입·단위 54건·빌드를 통과했고 Chromium 21/24였다. 구역 환경음, 통합 주행, 세단 검사에서 실패했다. 기록된 Sites 프로젝트는 현재 계정에서 조회되지 않았다.

WebGPU Ultra와 모바일 WebGL 2에서 동일 정차 구도와 주행을 검증하고 배포 상태를 확정한다. 실제 태블릿 평가를 받은 후 차기 단계의 승인을 기다린다.
