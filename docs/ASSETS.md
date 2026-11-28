# 에셋과 출처

| 에셋 | 출처 및 조건 |
| --- | --- |
| 도로 중심선, 건물 윤곽, 지도에 기록된 출입구 | © OpenStreetMap contributors. ODbL 1.0. 원본 취득 범위와 전처리 방법은 `scripts/import-osm/`에 기록한다. [저작권과 라이선스](https://www.openstreetmap.org/copyright) |
| 입면, 창호, 옥상, 상가와 한글 간판 | 프로젝트에서 생성한 원본 절차적 메시와 텍스처. 상점 이름은 가상의 문자열이다. |
| 아스팔트, 보도, 가로시설, 식생 및 출입구 구조물 | 프로젝트 코드에서 생성한 원본 형상과 재질. 지도상 위치와 화면에 표현한 모델의 출처를 구분한다. |
| 세단과 승합차 | `src/rendering/TrafficProps.ts`에서 생성한 원본 정적 소품. 실제 브랜드나 차종의 디자인을 사용하지 않았다. |
| 상가 간판과 돌출 간판 아틀라스 | Pillow를 사용하는 `scripts/optimize-assets/generate-signage.py`의 원본 가상 점포 디자인이다. `storefront-signs.png`와 `storefront-blades.png`는 Noto Sans CJK KR로 래스터화했다. [Noto Sans CJK 라이선스 · SIL OFL 1.1](https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE) |
| 하늘 및 환경 반사 | 프로젝트에서 생성한 하늘 HDR과 OSM 건물 경계·높이를 강남역 중앙에서 투영한 유리 전용 HDR. `scripts/optimize-assets/generate-environment.py`에서 두 맵을 생성한다. |
| 아스팔트, 보도블록과 광장 석재 | `src/rendering/PavementTextures.ts`에서 생성하는 원본 알베도, 노멀 및 ORM 타일. 알베도는 sRGB이고 노멀·ORM은 선형이다. |
| 플레이어 3D 캐릭터와 이동 애니메이션 | Innerscene Corp의 Sam 캐릭터와 원본 Idle, Brisk Walk, Jog, Run 클립. 제작에 사용된 MakeHuman/MPFB 몸체, 스킨과 리그를 포함해 CC0 1.0으로 배포된다. [모델 원본과 배포 조건](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-sam-3d-person-animated-dc23800f) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

`public/assets/models/player-sam.glb`는 원본 GLB에서 휴대전화 소품과 미사용 클립을 제거하고 텍스처 크기를 줄인 버전이다. `scripts/optimize-assets/prepare-player-avatar.py`에 원본과 출력 경로를 전달해 재생성할 수 있다. 게임에서 1.75m 기준 크기를 적용하며, 각 클립의 디딤발 이동량에 캐릭터의 실제 수평 속도를 맞춰 재생한다.

## 모델 교체

실거리에 있는 건물의 입면, 높이와 세부 설비는 추가 조사 대상으로 둔다. 검증한 실측 치수나 재배포 가능한 원본 GLB를 확보하면 건물 ID를 기준으로 `src/rendering/Buildings.ts`의 절차적 에셋 경로에 모델 선택을 추가한다. 절차적 건물 키트를 기본 경로로 유지하면서 동일한 월드 좌표와 청크 소유권, 저해상도 대체 모델과 충돌 경계를 제공한다.

대로변과 골목 소품의 교체는 `src/rendering/Streets.ts`에서 처리한다. 모델에 실제 위치 오프셋, 회전, 미터 단위 스케일 및 원본 출처를 기록한다. 플레이어 모델 교체 시 `src/player/PlayerAvatar.ts`의 클립 이름, 원점, 방향과 디딤발 속도를 확인한다.
