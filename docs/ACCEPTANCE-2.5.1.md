# 2.5.1 기술 검증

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
