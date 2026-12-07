# 에셋과 출처

| 에셋 | 출처 및 조건 |
| --- | --- |
| 도로 중심선, 건물 윤곽, 지도에 기록된 출입구 | © OpenStreetMap contributors. ODbL 1.0. 원본 취득 범위와 전처리 방법은 `scripts/import-osm/`에 기록한다. [저작권과 라이선스](https://www.openstreetmap.org/copyright) |
| 입면, 창호, 옥상, 상가와 한글 간판 | 프로젝트에서 생성한 원본 절차적 메시와 텍스처. 상점 이름은 가상의 문자열이다. |
| 보도, 가로시설, 식생 및 출입구 구조물 | 프로젝트 코드에서 생성한 원본 형상과 재질. 지도상 위치와 화면에 표현한 모델의 출처를 구분한다. |
| 세단과 승합차 | `src/rendering/TrafficProps.ts`에서 생성한 원본 정적 소품. 실제 브랜드나 차종의 디자인을 사용하지 않았다. |
| 상가 간판과 돌출 간판 아틀라스 | Pillow를 사용하는 `scripts/optimize-assets/generate-signage.py`의 원본 가상 점포 디자인이다. `storefront-signs.png`와 `storefront-blades.png`는 Noto Sans CJK KR로 래스터화했다. [Noto Sans CJK 라이선스 · SIL OFL 1.1](https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE) |
| 하늘 및 환경 반사 | 프로젝트에서 생성한 맑은 날 하늘 HDR과 OSM 건물 실루엣을 강남역 중앙·서쪽·동쪽에서 투영한 유리 HDR 세 벌. `scripts/optimize-assets/generate-environment.py`에서 재생성한다. |
| 아스팔트 | Charlotte Baglioni 촬영, Dario Barresi 처리. Poly Haven의 `asphalt_01` CC0 색상, OpenGL 노멀, 거칠기 맵을 2.1m 단위로 적용했다. 모바일은 512px, 그 외 프리셋은 공식 1024px 원본을 사용한다. [에셋](https://polyhaven.com/a/asphalt_01) · [공식 파일 목록](https://api.polyhaven.com/files/asphalt_01) · [CC0 배포 조건](https://polyhaven.com/license) |
| 보도블록, 광장 석재와 아스팔트의 광역 마모 | `src/rendering/PavementTextures.ts`에서 생성한 원본 타일. 보도 알베도는 sRGB이고 노멀과 ORM은 선형이다. 아스팔트 마모는 실측 월드 좌표로 이어지는 92m × 83m 타일로 적용한다. |
| 플레이어 3D 캐릭터와 이동 애니메이션 | Innerscene Corp의 Sam 캐릭터와 원본 Idle, Brisk Walk, Jog, Run 클립. 제작에 사용된 MakeHuman/MPFB 몸체, 스킨과 리그를 포함해 CC0 1.0으로 배포된다. [모델 원본과 배포 조건](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-sam-3d-person-animated-dc23800f) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

`public/assets/models/player-sam.glb`는 원본 GLB에서 휴대전화 소품과 미사용 클립을 제거하고 텍스처 크기를 줄인 버전이다. `scripts/optimize-assets/prepare-player-avatar.py`에 원본과 출력 경로를 전달해 재생성할 수 있다. 게임에서 1.75m 기준 크기를 적용하며, 각 클립의 디딤발 이동량에 캐릭터의 실제 수평 속도를 맞춰 재생한다.

`public/assets/textures/pavement/`의 `asphalt_01_*_1k.jpg` 세 파일은 Poly Haven에서 제공한 원본이다. `scripts/optimize-assets/resize-pavement.py`를 Pillow 환경에서 실행하면 512px 버전을 재생성한다. 색상은 sRGB로 읽으며, 노멀과 거칠기는 선형으로 읽는다. 거칠기는 금속 성분이 없는 재질에 단일 채널로 사용한다.

## Phase 1.5 건물용 스캔과 모델

| 에셋 | 적용 위치와 출처 |
| --- | --- |
| Concrete Wall 008 | 밝고 따뜻한 콘크리트 입면에 2.71m 단위로 적용했다. Charlotte Baglioni 촬영, Dario Barresi 처리. [Poly Haven](https://polyhaven.com/a/concrete_wall_008) |
| Granite Tile 03 | 석재 패널과 일부 랜드마크 석재 면에 1.802m 단위로 적용했다. Charlotte Baglioni 제작. [Poly Haven](https://polyhaven.com/a/granite_tile_03) |
| Brick Wall 07 | 상가 벽돌 외벽에 1.70m 단위로 적용했다. Dimitrios Savva 제작. [Poly Haven](https://polyhaven.com/a/brick_wall_07) |
| Blue Metal Plate | 금속 패널과 서비스 벽에 2.5m 단위로 적용했다. Rob Tuytel 제작. [Poly Haven](https://polyhaven.com/a/blue_metal_plate) |
| `retail-storefront.glb` | 원본 제작 상가 모듈. 아라타워 및 사거리 북동쪽 저층 상가에 배치했다. 10,756 삼각형, 603KiB. [Blender 생성 코드](../scripts/optimize-assets/generate-retail-storefront.py) |
| `parked-sedan.glb` | 원본 정적 세단. 6,476 삼각형, 412KiB. [Blender 생성 코드](../scripts/optimize-assets/generate-street-props.py) |
| `street-tree.glb`, `street-bench.glb` | 원본 느티나무 변형과 목재 벤치. 각 1,808·2,328 삼각형과 129·156KiB. [Blender 생성 코드](../scripts/optimize-assets/generate-street-props.py) |

Poly Haven 스캔은 [CC0](https://polyhaven.com/license)이다. `prepare-facade-scans.py`는 원본 2048px 알베도, OpenGL 노멀, Ambient Occlusion·Roughness·Metallic 패킹 맵을 받아 512·1024·2048px WebP로 만든다. 모든 런타임 에셋은 저장소에서 정적으로 제공한다.

## 모델 교체

실거리에 있는 건물의 입면, 높이와 세부 설비는 추가 조사 대상으로 둔다. 검증한 실측 치수나 재배포 가능한 원본 GLB를 확보하면 건물 ID를 기준으로 `src/rendering/Buildings.ts`의 절차적 에셋 경로에 모델 선택을 추가한다. 절차적 건물 키트를 기본 경로로 유지하면서 동일한 월드 좌표와 청크 소유권, 저해상도 대체 모델과 충돌 경계를 제공한다.

대로변과 골목 소품의 교체는 `src/rendering/Streets.ts`에서 처리한다. 모델에 실제 위치 오프셋, 회전, 미터 단위 스케일 및 원본 출처를 기록한다. 플레이어 모델 교체 시 `src/player/PlayerAvatar.ts`의 클립 이름, 원점, 방향과 디딤발 속도를 확인한다.

Phase 2의 물리 라이브러리와 WASM은 잠금 파일의 `@babylonjs/havok` 1.3.10 npm 배포본에서 가져온다. 배포 조건은 [패키지 라이선스](https://unpkg.com/@babylonjs/havok@1.3.10/LICENSE)를 따른다.

배포 빌드는 [Havok 저작권 및 MIT 허가문](../public/licenses/havok.txt)을 `licenses/havok.txt`에 포함한다.

### 주행 세단

`driving-sedan.glb`는 저장소의 원본 주차 세단 형상을 바탕으로 만들었다. 10,582개 삼각형과 14개 재질을 사용하며, 앞·뒤 네 바퀴에 각각 조향축과 회전축을 둔다. 런타임에서 서스펜션 변위와 각 바퀴 회전각을 적용한다. 번호판과 외형은 가상 차량용이다. Blender에서 저장소 루트 기준으로 재생성할 수 있다.

```sh
blender -b -t 2 --python-exit-code 1 --python scripts/optimize-assets/generate-driving-sedan.py
```

2.3의 주행 세단은 673,776바이트다. 좌석, 대시보드, 계기 마킹, 조향 핸들, 투명 유리와 사이드미러를 같은 생성 스크립트에서 제작한다. 사이드미러는 환경 재질을 사용한다. 문 열림 및 승하차 애니메이션은 후속 제작 항목이다. 정적 주차 차량은 기존 `parked-sedan.glb`를 공유한다.

모바일 핸들과 페달은 저장소에서 제작한 CSS 도형이다. 이번 단계에서 외부 이미지·음원·폰트 파일을 추가하지 않았다.

## Phase 2.4.3 세단 엔진 녹음

원저작자는 GGBotNet이며 휴대폰으로 녹음했다. 원본 팩의 CC0 1.0은 게임 내 사용·수정·재배포를 허용하며 저작자 표시 의무가 없다. 실제 차종·실린더 수·당시 RPM과 부하는 제공되지 않는다. 각 재생 대역과 부하 배분은 게임 세단을 위한 음향 보정이다. [원본과 라이선스](https://opengameart.org/content/car-sound-effects-pack-low-quality) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| public/audio/sedan 파일 | 원본 .ogg | 사용 구간(초) | 용도 |
| --- | --- | --- | --- |
| idle.wav | Car_Engine_Loop | 0.12–1.92 | 공회전·저회전 |
| cruise.wav | Car_Engine_Loop_2 | 0.15–3.65 | 저부하·순항·감속 |
| pull.wav | Car_Acceleration_2 | 0.38–0.84 | 가속 시 연소음 |
| intake.wav | Car_Acceleration | 0.21–1.05 | 고부하 흡기 질감 |
| start.wav | Car_Engine_Start_Up | 0.02–1.54 | 탑승 시 시동 |
| stop.wav | Car_Engine_Turning_Off | 0.02–1.58 | 하차 시 엔진 종료 |

24 kHz 모노 16비트 PCM으로 변환하고 DC·고역 잡음을 필터링했다. 루프는 앞뒤를 겹쳐 혼합하고 시동/종료 클립 가장자리에는 짧은 페이드를 넣었다. 멀티트랙 정속 RPM 실측 녹음은 후속 음질 개선 대상이다.

## Phase 2.4.4 차량 효과음

모든 파일은 `public/audio/effects/`의 24 kHz 모노 16비트 PCM이다. GGBotNet 녹음은 위와 같은 CC0 1.0 원본으로 상업 게임 내 수정·재배포가 가능하고 표시는 선택이다. 휴대전화 녹음의 대역폭과 차종 식별에는 한계가 있다.

| 파일 | 출처 · 제작자 | 편집 · 게임 용도 |
| --- | --- | --- |
| door-open.wav, door-close.wav | GGBotNet, Car_Door_Open.ogg / Car_Door_Close.ogg | 소음 필터, 절단·끝 페이드, 성공한 승하차의 래치와 닫힘 |
| horn.wav | GGBotNet, Car_Horn.ogg | 지속 구간의 파형 상관을 기준으로 교차 혼합한 루프, 누르는 동안 경적 |
| road.wav, wind.wav | 프로젝트 자체 합성 | 주파수 대역을 제한한 주기적 잡음, 포장 노면·주행풍 |
| scrub.wav, brake.wav | 프로젝트 자체 합성 | 변조 공진과 마찰 잡음, 타이어 미끄러짐·제동 |
| tap.wav, bump.wav, impact.wav, shift.wav | 프로젝트 자체 합성 | 충격 감쇠 잡음과 차체 공진, 약·중·강 충돌과 작게 들리는 변속 충격 |

이 프로젝트에서 생성한 위 합성 PCM 8개는 CC0 1.0으로 제공한다. 외부 녹음의 재편집본과 합성 PCM은 수정·재배포할 수 있다. 합성 노면과 차체 충격의 실차 유사도는 청취 검증과 교체용 실차 녹음이 필요하다. [원본 팩](https://opengameart.org/content/car-sound-effects-pack-low-quality) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## Phase 2.4.5 도시 및 캐릭터 음원

| 게임 파일 | 제작자·원본·라이선스 | 편집과 용도 |
| --- | --- | --- |
| `city/rooftop.ogg`, `city/distant.ogg` | ultradust, *Quiet City Ambiance 1*, CC BY 4.0 | 제작자가 강남 건물 옥상에서 Zoom H4n으로 녹음한 원거리 교통. 공개 HQ MP3의 27–50초를 중역 포함 20초 루프로, 2–18초를 48–260 Hz 저역 루프로 별도 편집했다. 필터·게인·크로스페이드·24 kHz Vorbis 변환. |
| `city/air.ogg` | SEOUL: GANGNAM 자체 합성, CC0 | 양 채널의 대역 제한 잡음과 완만한 변조를 사용한 18.5초 바람 루프. |
| `steps/sole-000.ogg`, `sole-001.ogg`, `sole-002.ogg` | Kenney, *Impact Sounds*, CC0 | 원본 footstep_concrete_000/001/002 파일을 그대로 사용한다. 재생 시 보행·착지·접촉면에 따라 음색과 강도를 조정한다. 각 표면별 별도 현장 녹음이나 원본의 녹음 기법은 확인하지 않았다. |

CC BY 4.0은 저작자·원본·라이선스·수정 표시를 조건으로 상업용 수정 및 재배포를 허용한다. CC0는 표시 의무가 없다. 게임 설정에서 배포 크레디트를 열 수 있다. [강남 녹음](https://freesound.org/people/ultradust/sounds/167457/) · [Kenney 원본 팩](https://kenney.nl/assets/impact-sounds) · [음원 사본과 CC0](https://github.com/Boyquotes/kenney-impact-sounds-for-godot/tree/999dd1684873f8b020a3aa5b26e713da21688924) · [배포 크레디트](../public/licenses/city-audio.txt)

## Phase 2.4.6 인터페이스 효과음

카메라 전환음은 프로젝트가 `GameAudio.cue()`에서 만든 65ms 길이의 540Hz 사인파에 짧은 음량 포락선을 적용한 소리다. 다운로드할 음원 파일이나 외부 녹음은 없다. 생성된 버퍼를 단일 AudioContext에서 재사용하고, 인터페이스 음량과 마스터 버스를 거친다. 도시·캐릭터·차량 음원의 기존 출처 및 표시 조건은 위 목록에 있다.

### Phase 2.5.2 세단 녹음 가공

GGBotNet의 CC0 엔진 녹음에서 idle, cruise, pull의 발화 주기를 맞춰 평균하고 녹음의 스펙트럼으로 만든 순환 잡음을 섞었다. intake는 녹음의 스펙트럼으로 재합성했다. 24 kHz 모노, 각각 3/3/3/4초다. 시동과 정지는 기존 단발 녹음이다. 네 루프의 RMS·발화 주파수·경계 수치는 docs/audio/phase-2-5-2/tuned.json에 있다. scripts/audio/build_sedan_loops.py는 Git 커밋 ad93a0b의 음원으로 같은 파일을 생성한다. 청취 평가와 실차 회전계 측정은 별도로 필요하다.

Phase 2.5.3 운전용 차체, 휠, 실내 모델과 계기 아틀라스의 출처·크기·재현 방법은 [에셋 라이선스 장부](ASSET-LICENSES.md#253-투어링-세단)에 있다.

서초대로 시범 구역의 신규 표면은 Poly Haven CC0 스캔이다. 제작자, 파일 구성 및 재생성 방법은 [라이선스 대장](ASSET-LICENSES.md)에 기록했다.

서초대로 보행자는 기존 Innerscene Sam(CC0)에서 파생한 거리용 리그다. 미세 얼굴 파츠를 제외하고 위치 격자로 정점을 결합한 후 두 보행·대기 클립과 최대 256px 텍스처를 보존했다. scripts/assets/seocho-commuter.py가 재생성한다. 출근복의 색과 키를 인스턴스별로 정한다. 움직이는 차량은 기존 자체 제작 세단을 재사용한다.

v6 서초대로 점포와 삼성 서초사옥 로비의 재투영 실내 촬영물 4개와 크기별 배포 파일은 [라이선스 장부](ASSET-LICENSES.md)에 기록했다.

v6 가로수는 Rico Cilliers의 CC0 [Tree Small 02](https://polyhaven.com/a/tree_small_02) 원본 glTF의 줄기와 가지 UV 및 컬러·노멀 이미지를 다시 사용한다. 가까이서는 원본 표면을 읽고 먼 거리에서는 수피 구조를 합친 단일 메시를 사용한다. 수관은 원본 잎의 알파 실루엣을 두 거리에서 공유한다.
