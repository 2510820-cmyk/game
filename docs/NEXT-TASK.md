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
