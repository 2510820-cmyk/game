# 2.5.1 기술 검증

## 사용자 태블릿 인수 · 기술 기반 조건부 승인

사용자가 배포 비교실에서 실시간 렌더링, 원본·시험 재질 전환, 드래그 회전, 두 손가락 확대·축소, 다층 도장 전환, 주변 반사 전환에 따른 차체 변화, 젖은 노면 전환을 직접 확인했다. 기존 로그인 대기 항목 중 이 조작 검증은 종료한다. 기기 모델·해상도·FPS·실제 백엔드와 하드웨어 GPU 성능은 미측정이다.

사용자는 명암과 도장에서 일부 개선을 관찰했다. 각진 형상, 단순한 헤드라이트, 곡면·패널 디테일 부족, 차창과 실내, 주변 반사, 건물과 노면 재질의 개선이 필요하다. 2.5.3 차량 재구축과 이후 도시·조명 단계의 인수 항목이다. 최종 실사 품질 승인은 보류됐다. 기존 전체 CI의 두 실패와 동일 소스 선별 재검 두 건의 통과는 아래 기록에 유지한다.

경로는 lab.html이다. 기본 게임은 index.html을 유지한다. 실제 2.4 배포 기준은 [도보 화면](visual/phase-2-4-7/approach.jpg)과 [최종 CI](https://github.com/2510820-cmyk/game/actions/runs/47099110787)다. 실험실의 원본 모드는 같은 차체와 카메라에서 GLB 도장을 사용한다. 전체 2.4 도시 장면을 재현하는 비교는 아니다.

자동 검사에서는 GPU 어댑터 부재를 주입해 WebGL 2로 복구한 뒤 원본·시험·근접·노면 장면과 프리셋별 프레임 시간을 저장한다. 별도 실행은 브라우저가 실제 제공하는 GPU 경로 또는 대체 이유를 기록한다. 실기기에서 외관, 반사의 방향, 모바일 터치 조작성과 프레임 시간을 평가해야 한다.

## 실제 실행 (게임 소스 b10daa97a7d9da95e8c6b12713e0b775841dcc2d)

[원본 도장](visual/phase-2-5-1/before.png) · [다층 도장과 국소 반사·젖은 노면](visual/phase-2-5-1/after.png) · [차량 확대](visual/phase-2-5-1/paint.png) · [도로·입면](visual/phase-2-5-1/street.png). 같은 세단 GLB와 고정 카메라다. 환경광·주변 반사·도장·젖은 표면·차체 그림자·톤 매핑을 개별 변경할 수 있다. 영상에서 모서리와 패널 경계가 드러나며 원본 메시의 각진 실루엣과 단순한 실내가 남는다. 사용자가 지적한 실차 외형과 음향의 최종 품질은 승인 전이다.

| Chromium 156, Linux, ANGLE/SwiftShader, DPR 1 | 렌더 버퍼 | 20프레임 평균 ms | P95 ms | FPS | 마지막 프레임 draw calls |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGL 2 Mobile Low | 330 × 440 | 294.84 | 816.50 | 3.39 | 69 |
| WebGL 2 PC Medium | 465 × 601 | 371.94 | 773.20 | 2.69 | 69 |
| WebGPU PC Medium, 소프트웨어 어댑터 | 465 × 601 | 586.40 | 1017.50 | 1.71 | 69 |
| WebGL 2 PC Ultra | 602 × 778 | 559.63 | 1247.80 | 1.79 | 69 |

프리셋 전환·초기 렌더를 포함할 수 있는 짧은 표본이다. 각 표본의 Babylon 텍스처 객체 수는 17개다. 기본 브라우저 설정은 WebGPU 어댑터가 없어 WebGL 2로 복구했다. 별도 실행 시 Chromium에 --enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan --use-vulkan=swiftshader를 추가해 실제 WebGPU 경로를 실행했다. 실기기·VRAM·지속 FPS는 미측정이다. [원자료](visual/phase-2-5-1/comparison.json) · [기본 장치](visual/phase-2-5-1/webgl.json) · [소프트웨어 WebGPU](visual/phase-2-5-1/webgpu.json)

소유자 전용 Sites 별도 배포가 성공했다. Sites 소스 87d68d4d620c9ef20bd9b12658dd0ac5b1a24392, 배포 appgdep_6b118ec593e881919f8b1b027074b9f5. [태블릿 체험판](https://gangnam-material-lab.alluringspruce33.chatgpt.site)

## 2026-12-04 실배포 접근 및 외관 검토

소유자 전용 비교실 루트는 현재 계정에서 HTTP 401을 반환했다. 실제 Cloud Chrome에서도 “Log in to access”와 로그인 버튼까지 확인했다. 이 계정의 Sites 연결은 저장된 프로젝트 ID 조회에 NOT_FOUND를 반환했다. 기존 배포 성공 기록은 유지한다. 이번 계정에서는 인증 후 첫 3D 프레임, 재질 전환, 태블릿 터치를 확인하려면 소유자 세션이 필요하다.

동일 구도의 기존 캡처를 다시 비교했다. 시험 도장에서는 측면이 어두워지고 지붕에 주변 입면의 명암이 비친다. 확대 화면에서 지붕 옆선이 몇 개의 직선으로 꺾이고 뒤 기둥은 단순 원통에 가깝다. 좌석 머리받침과 후미등도 단순해 재질 전환만으로 실차의 곡면과 내부 디테일을 얻을 수 없다. 비교실 반사는 고정 장면을 캡처한 국소 프로브다. 움직이는 도시의 반사·SSR·하드웨어 레이 트레이싱은 검증 범위 밖이다. [동일 구도 원본](visual/phase-2-5-1/before.png) · [변경 후](visual/phase-2-5-1/after.png) · [차체 확대](visual/phase-2-5-1/paint.png)

## 회귀 검사 최종 대조

CI [47142078649](https://github.com/2510820-cmyk/game/actions/runs/47142078649)는 실패로 종료됐다. b10daa9에서 타입 검사, Vitest 49/49, /game/ 빌드, Chromium 21/23이 통과했다. 발소리 검사에서 달리기 음원 3회 중 2회만 관측됐고, 주행 중 하차 검사에서는 정차 안내 대신 기본 하차 안내가 관측됐다. 두 사례만 게임 및 테스트 코드가 동일한 e254dd9에서 Chromium 156.0.8078.79 · Linux SwiftShader로 재실행했고 2/2 통과(6.2분)했다. 원격 실패 원인은 확정할 수 없다. 동일 소스의 선별 재검이며 전체 CI의 성공 기록은 아니다. [발소리 이벤트](visual/phase-2-5-1/verification/footstep-events.json) · [주행 텔레메트리](visual/phase-2-5-1/verification/driving.json) · [재탑승](visual/phase-2-5-1/verification/boarding-resources.json) · [선별 실행 결과](visual/phase-2-5-1/verification/last-run.json)

재현 명령은 아래와 같다. 먼저 /game/ 경로의 프로덕션 빌드를 준비한다.

```sh
VITE_BASE_PATH=/game/ npm run build
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium CI=1 VITE_BASE_PATH=/game/ npm run test:e2e -- --grep "records idle, walking|walks to the door"
```
