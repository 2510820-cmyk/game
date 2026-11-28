# 에셋과 출처

| 에셋 | 출처 및 조건 |
| --- | --- |
| 도로 중심선, 건물 윤곽, 지도에 기록된 출입구 | © OpenStreetMap contributors. ODbL 1.0. 원본 취득 범위와 전처리 방법은 `scripts/import-osm/`에 기록한다. [저작권과 라이선스](https://www.openstreetmap.org/copyright) |
| 입면, 창호, 옥상, 상가와 한글 간판 | 프로젝트에서 생성한 원본 절차적 메시와 텍스처. 상점 이름은 가상의 문자열이다. |
| 아스팔트, 보도, 가로시설, 식생 및 출입구 구조물 | 프로젝트 코드에서 생성한 원본 형상과 재질. 지도상 위치와 화면에 표현한 모델의 출처를 구분한다. |
| 세단과 승합차 | `src/rendering/TrafficProps.ts`에서 생성한 원본 정적 소품. 실제 브랜드나 차종의 디자인을 사용하지 않았다. |
| 표지판 글자 아틀라스 | Pillow를 사용하는 `scripts/optimize-assets/generate-signage.py`로 생성했다. 아틀라스는 Noto Sans CJK KR로 래스터화한 간판 이미지이며 글꼴 파일은 포함하지 않는다. [Noto Sans CJK 라이선스 · SIL OFL 1.1](https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE) |
| 하늘 및 환경 반사 | 프로젝트에서 생성한 절차적 하늘과 HDR 환경 맵. HDR 생성 도구는 `scripts/optimize-assets/generate-environment.py`에 있다. |

## 모델 교체

실거리에 있는 건물의 입면, 높이와 세부 설비는 추가 조사 대상으로 둔다. 검증한 실측 치수나 재배포 가능한 원본 GLB를 확보하면 건물 ID를 기준으로 `src/rendering/Buildings.ts`의 절차적 에셋 경로에 모델 선택을 추가한다. 절차적 건물 키트를 기본 경로로 유지하면서 동일한 월드 좌표와 청크 소유권, 저해상도 대체 모델과 충돌 경계를 제공한다.

대로변과 골목 소품의 교체는 `src/rendering/Streets.ts`에서 처리한다. 모델에 실제 위치 오프셋, 회전, 미터 단위 스케일 및 원본 출처를 기록한다. 오디오, 캐릭터, 조작 가능한 차량은 후속 단계의 에셋이다.
