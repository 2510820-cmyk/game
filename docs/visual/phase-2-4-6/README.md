# Phase 2.4.6 게임 화면

[세로형 휴대폰 운전 화면](local-portrait.jpg)은 구현 커밋 `bf97a4d`를 Chromium 156.0.8078.79의 터치 에뮬레이션에서 실행해 390 × 844로 캡처했다. 저장소 접근이 거부된 브라우저에서 568 × 320, 844 × 390, 390 × 844, 768 × 1024, 1024 × 768 순으로 회전·리사이즈했다. 각 크기에서 미니맵·계기판과 운전 버튼들의 경계·겹침을 검사했고, 미니맵을 숨긴 채 보조 지도 버튼으로 확대 지도를 열고 주행으로 복귀했다.

## 울트라와이드 PC

최종 구현 `52c9415`를 Chromium 156.0.8078.79의 2560 × 1080 데스크톱 뷰포트에서 확인했다. 운전 중 미니맵·방향·일시정지·계기판은 화면 안에서 서로 겹치지 않았다. 확대 지도에서 설정을 열고 닫아 같은 차량으로 복귀했고, 하차하면 계기판이 숨겨졌다. 데스크톱에서 터치 전용 조작은 숨겨졌고 페이지 오류는 0건이었다. 측정 환경은 SwiftShader, Mobile 그래픽 프리셋, DPR 1이다. [실제 게임 화면](ultrawide.jpg) · [HUD 경계 좌표](../../performance/phase-2-4-6/ultrawide.json)

## 최종 CI 게임 화면

구현 `52c9415`의 Chromium E2E가 생성한 원본 JPEG를 보존했다. [CI 아티팩트](https://github.com/2510820-cmyk/game/actions/runs/47047355406/artifacts/15691962691)

- 데스크톱에서 차량에 접근한 뒤 기본 후방 시점으로 전환했다. [도보](desktop-approach.jpg) · [운전](desktop-chase.jpg)
- 터치 주행에서 핸들·페달과 계기판 배치를 확인했다. [휴대폰 가로](mobile-wheel.jpg) · [태블릿 가로](tablet-drive.jpg)
- 태블릿에서 주행을 일시정지하고 설정 다섯 탭을 열었다. [그래픽](tablet-graphics.jpg) · [사운드](tablet-sound.jpg) · [카메라](tablet-camera.jpg) · [조작](tablet-control.jpg) · [인터페이스](tablet-interface.jpg)
