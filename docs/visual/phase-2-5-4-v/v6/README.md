# 서초대로 v6 · 태블릿 검수 후보

[태블릿 Balanced 시운전](https://gangnam-seocho-v6.glazeddeck64.chatgpt.site/?mode=vehicle-trial&route=seocho&quality=balanced&seed=42019) · [도보 시작](https://gangnam-seocho-v6.glazeddeck64.chatgpt.site/) · [v5 비교 체험판](https://gangnam-lighting-drive.glazeddeck64.chatgpt.site/?mode=vehicle-trial&route=seocho&quality=balanced&seed=42019)

v6 실행 소스 e81044f, v5 실행 소스 7580cfc. v6는 이 계정의 소유자용 사이트다. 로그인하지 않은 HTTP 요청에는 401을 반환한다. 빌드 입력 256개를 Git 원본과 대조했고, Sites 아카이브의 정적 파일과 독립 작업 트리의 빌드 파일을 바이트 단위로 비교했다. 플레이 측정에는 로컬에서 서비스한 동일 프로덕션 빌드를 사용했다. [배포 기록](release.json) · [기존 전체 CI](https://github.com/2510820-cmyk/game/actions/runs/47757019774)

| 명세 항목 | 확인한 범위 | 남은 판단 |
|---|---|---|
| 저층 상권·재질 | 동일한 점포에서 유리 뒤 매장과 기둥, 수피가 보인다. 실내 사진 4종은 CC0 원본을 투영했다. | 실제 입점 업체와 실내의 일치 여부, 반복되는 상층 창호 |
| 포장·밀도 | 사선 조감에서 교차로 안쪽의 밝은 삼각형 틈이 줄었다. 접근 차로의 차량과 정류장 버스는 유지됐다. | 사거리 중심의 넓은 포장 면적, 강남역의 실제 시간대별 교통량과 밀도 |
| 첫 화면 | 수목 GLB 다운로드를 보류하는 CI 검사에서 시작 버튼이 잠기고 캔버스가 가려졌다. 모델 로딩과 최종 크기 첫 프레임 뒤 시작이 가능했다. | 실제 태블릿 네트워크의 첫 방문 대기 시간 |
| 물리·조작·음향 | 타입·단위 68건·Chromium 25건 통과. 포함 항목은 60Hz 물리, 승하차·가속·제동, 휴대기기 조작, 신호·횡단·회전·정류장·합류, 엔진 및 보행 음향이다. | 실기기 주행·청취·지속 성능 |
| 성능과 품질 | 같은 Chromium 156, 낮(day), 시드 42019, 고정 사진 위치. Balanced 주행은 같은 경로 42프레임. 12프레임 프리셋 표본의 1% Low는 최악의 한 프레임에 좌우된다. | 실제 GPU 30/60FPS·발열·장시간 메모리 추세와 사용자 시각 승인 |

[실제 화면 5쌍](comparison.jpg) · [프레임 분포](performance.json) · [삼성 서초사옥 설계 자료](https://www.samoo.com/en/project/50) · [강남대로 382 보도와 상권, 2019년](https://data.si.re.kr/photo/06a08707dc80030) · [재질 출처](../../../ASSET-LICENSES.md)

건물 위치는 OSM 외곽선을 따른다. 로비 캐노피와 상점의 세부 치수는 추정 모델이다. v5와 카메라를 맞춘 접근 차로에서는 차량 배치와 원경 실루엣의 차이가 작다. 태블릿 영상 914.mp4 원본은 현재 작업 공간에서 찾지 못했다. 사용자 시각 승인 및 실제 태블릿 검수는 보류한다.
