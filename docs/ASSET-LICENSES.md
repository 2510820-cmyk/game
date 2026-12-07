# Phase 2.5 에셋 출처 및 사용 기록

Phase 2.4 기준 커밋 `f59be22`에서 재사용할 수 있는 자산을 조사했다. 아래 크기는 저장소 파일의 바이트 수다. GPU 메모리는 이미지 디코딩, 포맷, 밉맵, 큐브맵 변환과 백엔드에 따라 다르다. 게임 전체 에셋 및 오디오 권리는 [기존 자산 장부](ASSETS.md)를 따른다.

| 파일 또는 디렉터리 (public/assets 기준) | 제작·이용 조건 | 구현 및 측정 |
| --- | --- | --- |
| models/driving-sedan.glb | 프로젝트 제작 가상 세단. 재사용은 본 프로젝트 범위. 별도 외부 모델 사용권이나 브랜드 라이선스 없음. [생성 소스](../scripts/optimize-assets/generate-driving-sedan.py) | 673,776 B. GLB JSON의 인덱스 접근자 기준 10,582 삼각형, 메시 정의 24개, 노드 34개, 재질 14개, 내장 텍스처 0개. 검증용 모델. 실측 상용차의 고해상도 스캔 자산은 미확보. |
| textures/gangnam-afternoon.hdr | 프로젝트 자체 생성 하늘. [생성 소스](../scripts/optimize-assets/generate-environment.py) | Radiance RGBE 256 × 128, 132,657 B. 시간과 강남 구역 조건을 근사한 주광 하늘. |
| textures/gangnam-reflections{,-west,-east}.hdr | 프로젝트 자체 생성 하늘과 OpenStreetMap 건물 윤곽. 지도 기여자 표시와 지리 데이터 ODbL 준수. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | RGBE 512 × 256, 각 529,457 B. 중앙·서·동의 세 위치에서 계획된 실루엣을 투영했다. 현장 HDR 사진이나 매 프레임 재촬영한 프로브와 구별한다. |
| textures/pavement/asphalt_01_*.jpg | Charlotte Baglioni 촬영, Dario Barresi 처리. Poly Haven CC0. 상업 이용·재배포·수정 가능. [에셋](https://polyhaven.com/a/asphalt_01) · [다운로드 목록](https://api.polyhaven.com/files/asphalt_01) · [권리](https://polyhaven.com/license) | 공식 1024 정사각 JPEG와 저장소 Pillow 스크립트로 축소한 512 정사각 JPEG. 색상·OpenGL 노멀·거칠기 순으로 1024는 739,513 / 1,237,059 / 344,964 B, 512는 47,262 / 137,207 / 7,114 B. 기존 게임 타일 간격 2.1m. |
| textures/facades/concrete/*.webp | Concrete Wall 008. Charlotte Baglioni 촬영, Dario Barresi 처리, CC0. [에셋](https://polyhaven.com/a/concrete_wall_008) · [다운로드 목록](https://api.polyhaven.com/files/concrete_wall_008) | 원본 알베도, OpenGL 노멀 및 채널 패킹 ORM을 WebP로 변환. 색상·노멀·ORM 순으로 512는 15,650 / 7,254 / 38,790 B, 1024는 93,156 / 75,334 / 165,946 B, 2048은 497,824 / 470,638 / 553,590 B. 기존 게임 타일 간격 2.71m. |

모델의 기본 도장 재질은 `Satin titanium paint`이며 금속도 0.56, 거칠기 0.29의 균일한 인자값을 사용한다. `Clear laminated glazing`, `Tire and molded trim`, `Brushed wheel alloy`가 별도 재질이다. 이 인벤토리는 원본의 속성을 기록하며, 최종 차량의 재질 해상도와 실차 유사도는 후속 평가 대상이다.

새 에셋을 추가하는 체크포인트는 원본 제공자·작성자·다운로드 URL·라이선스·수정·사용 위치·실제 해상도·파일 크기·삼각형 수·압축 도구를 기록한다. 유료 구매와 계정 인증은 사용자 승인이 필요하다. 배포량과 기기별 디코딩/업로드 비용을 측정한 뒤 KTX2/Basis, Meshopt, Draco의 도입을 결정한다.

## 2.5.3 투어링 세단

차체와 실내는 VeTi의 Mitsubishi Lancer Evo 9 모델을 사용한다. Stunt Rally 버전의 휠 및 아틀라스 가공자는 scrawl이다. 원작자, 고정 소스와 CC BY-SA 조건은 게임 시작 화면의 [차량 라이선스](../public/licenses/touring-sedan.txt)에서 확인할 수 있다. 차량의 제조사 공식 모델 또는 제조사 제공 자료로 표기하지 않는다.

| 배포 모델 | GLB 크기 | 메시 정의의 삼각형 합 | 휠 아틀라스 | 계기 인쇄면 |
| --- | ---: | ---: | --- | --- |
| touring-high.glb | 13,875,840 B | 364,701 | 1024 × 1024 | 1024 × 512 |
| touring-mobile.glb | 4,156,412 B | 107,281 | 512 × 512 | 512 × 256 |

차체와 광학 하우징에 미터 변환, 재질 재배정과 표면 세분화를 적용했다. 기존 프로젝트 핸들, 새 계기 인쇄면, 동적 바늘을 결합했다. 새 계기 무늬는 프로젝트에서 작성했고 숫자와 단위는 DejaVu Sans로 래스터화했다. 원본과 휠 이미지 해시 확인, 계기 이미지 생성, Blender 내보내기를 순서대로 재현할 수 있다. [원본 확보](../scripts/vehicles/fetch-sedan253.py) · [계기 제작](../scripts/vehicles/draw-instruments.py) · [GLB 제작](../scripts/vehicles/prepare-sedan253.py)

### 서초대로 스캔 재질
Poly Haven CC0 1.0. Dimitrios Savva의 [Rectangular Paving](https://polyhaven.com/a/rectangular_paving), Amal Kumar의 [Worn Asphalt](https://polyhaven.com/a/worn_asphalt), Charlotte Baglioni의 [Japanese Zelkova Bark](https://polyhaven.com/a/japanese_zelkova_bark). 색·OpenGL 노멀·AO/거칠기/금속 채널을 512 및 1024 WebP로 변환했다. 원본 해시 대조 및 재생성은 scripts/assets/seocho-surfaces.py. 각 표면은 시각 재현에 사용한 재질 견본이다. 실제 서울에서 채집한 스캔으로 확인된 자료는 없다. [이용 조건](https://polyhaven.com/license)

서초대로 가로수에는 Rico Cilliers의 [tree_small_02](https://polyhaven.com/a/tree_small_02) 원본 GLTF 1K (CC0)를 사용한다. 원본 2,062,487개 삼각형의 목질부를 공간 병합하고 잎의 실측 형상과 알베도를 수직 12개·수평 4개 수관 단면으로 구웠다. 조감에서 수관이 비어 보이는 문제와 축소 시의 검은 테두리를 줄이도록 수평 단면과 투명 영역 색상 확장을 적용했다. 배포용 GLB는 4,980삼각형, 715,504바이트이며 scripts/assets/seocho-canopy.py로 재생성한다. 식재 위치 및 개체 회전은 게임용 배치이며 개별 나무의 현장 조사 위치가 아니다.

서초대로 건물 입면에 ambientCG의 Facade018A 및 Facade019A를 사용한다. 제작자는 ambientCG이며 라이선스는 CC0이다. 2K JPG 원본에서 색상과 OpenGL 노멀을 추출하고 AO·거칠기·금속성을 한 장에 합쳐 WebP 512/1024/2048로 저장했다. 제작 스크립트에 원본 URL과 SHA-256을 기록했다. 창호 재질은 제작된 PBR 견본이며 건물의 현장 촬영 자료는 별도로 관리한다. [Facade018A](https://ambientcg.com/view?id=Facade018A) · [Facade019A](https://ambientcg.com/view?id=Facade019A) · [라이선스](https://docs.ambientcg.com/license/)

2.5.4-V 태블릿 세단은 기존 출처·라이선스의 동일 차체와 아틀라스를 사용한다. Blender 4.3.2 재생성 스크립트에서 큰 부품만 개별 단순화했다. 모바일 GLB는 107,281 → 60,150삼각형, 4,156,412 → 2,577,436바이트. 계기판, 바퀴 피벗, 광학 부품은 기존 토폴로지를 유지한다.

서초 시범 구간의 seocho-driver.hdr는 기존 OSM 건물 외곽선과 높이를 운전자 눈높이 1.5m에서 투영해 구운 원본 반사 맵이다. 실제 촬영 HDR은 아니다. 원본 거리 데이터의 OSM 크레디트를 유지한다. 모바일 차체의 그림자 전용 저해상도 볼록 껍질도 동일 차량으로부터 생성한다.

태블릿 플레이어는 기존 Innerscene 캐릭터의 파생 GLB다. scripts/assets/seocho-commuter.py --player-mobile로 재생성한다. 원본과 동일한 4개 보행 클립, 얼굴·의상·관절·스킨을 유지하고 91,234에서 33,139삼각형으로 줄였다. 도로 점선 커버리지 맵은 실제 선폭과 주기를 인자로 직접 생성한다.

GT타워의 곡선형 상층부와 모바일 업무시설 상층 창호에 ambientCG의 Facade006을 사용한다. 원본 2K의 색·노멀·거칠기·금속성 지도를 512/1024/2048 WebP로 가공했다. 별도 AO 채널은 중립값이며 실제 건물의 사진 측량 자료는 없다. 각 층의 UV를 연속시켜 원본의 14열·8층 창호 비례를 유지한다. [원본](https://ambientcg.com/view?id=Facade006) · [CC0 사용 조건](https://docs.ambientcg.com/license/)

서초대로 신호 대기 차량의 `traffic-touring.glb`는 기존 VeTi/scrawl 모델의 외장 전용 파생본이다. 6,264삼각형, 7개 재질, 540,552바이트다. Blender 4.3.2로 용접과 재질별 감면을 적용했다. 재생성 스크립트는 `scripts/vehicles/prepare-traffic-lod.py`이며 휠 아틀라스와 모델에 기존 CC BY-SA 4.0을 적용한다. [게임 내 출처와 라이선스](../public/licenses/touring-sedan.txt)

v4 PC High·Ultra의 서초대로 도로와 보도는 Poly Haven의 CC0 원본 2K 사진측량 스캔 2종에서 제작했다. 두 소재 각각 색·OpenGL 노멀·ARM 3채널이고 모바일은 기존 512/1024px 자산을 로드한다. 회색 노면 알베도를 보정했다. 원본 API 체크섬을 검증하는 스크립트는 scripts/assets/street-scans-high.py이다. [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) · [Rectangular Paving](https://polyhaven.com/a/rectangular_paving) · [CC0](https://polyhaven.com/license)

### v5 배경차와 보행자

기존 VeTi/scrawl Touring 외에 hatch, crossover, coupe, fastback, van, boxtruck, citybus GLB 7종은 프로젝트에서 직접 제작했다. 독립 차체 치수, 객실 단면·창호, 트럭 화물칸 및 버스 출입문을 사용한다. 각 모델은 색과 금속·거칠기 조회표를 포함한 단일 프리미티브다. 브랜드 이미지는 사용하지 않았다. 생성 및 재배포는 프로젝트에서 관리한다. [차체 제작 소스](../scripts/vehicles/build-city-fleet.py)

Sam 외에 Innerscene의 Maya(여성·묶은 머리) 및 Harper(정장) 원본 GLB를 내려받았다. 둘 다 MakeHuman 기반 CC0 모델이며 제작자의 보행·대기 클립을 사용한다. 원본 SHA-256은 Maya fabac991096e806f87ac71013865d4e4fac38d041dd64337c0173859b8249b15, Harper 90c1d54e35b2ee91f337fa7a5fdc3e49fc7b3798525d1aaf43f06644c12e6fc7이다. 원본을 내려받아 seocho-commuter.py --crowd SOURCE commuter-maya.glb 또는 commuter-harper.glb로 거리용 스킨·텍스처를 만들고, crowd-wardrobe.py에 각 GLB 경로를 전달한다. 캐주얼 백팩·모자, 안경·서류 가방, 니트 모자·사첼, 배달 헬멧·배낭을 직접 제작해 원본 관절에 결합했다. 3개 체형 × 4개 장착 구성 × 3개 의류 색상이다. [Maya 및 라이선스](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-maya-3d-person-animated-1499b2fd) · [Harper 및 라이선스](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-harper-3d-person-animated-797e1e2a)

세 보행자 GLB에 원본 관절 가중치와 피부·의상 텍스처에서 구운 정점색을 가진 단일 원거리 메시를 추가했다. 거리 메시당 Sam 1,358, Maya 1,268, Harper 1,543삼각형이다. 기존 근거리 모델 및 CC0 조건을 따른다. [제작 스크립트](../scripts/assets/crowd-distance.py)

## v6 · 서초대로 진열창과 로비

Poly Haven의 CC0 2K HDR 실내 촬영물 4개를 사용했다. Comfy Cafe와 Decor Shop은 Sergej Majboroda, Reading Room은 Greg Zaal, Newman Lobby는 Savva Zakharov 작품이다. 이용·수정·재배포가 허용된다. 촬영된 실내는 한국의 해당 건물 내부를 고증한 자료가 아니다. 측벽·천장·후벽의 원근 투영과 노출 압축 후 512/1024/2048px WebP 한 장씩으로 묶었다. 원본 다운로드는 각 페이지의 2K HDR이며 재생성 도구는 scripts/assets/seocho-interiors.py다. [Comfy Cafe](https://polyhaven.com/a/comfy_cafe) · [Reading Room](https://polyhaven.com/a/reading_room) · [Newman Lobby](https://polyhaven.com/a/newman_lobby) · [Decor Shop](https://polyhaven.com/a/decor_shop) · [이용 조건](https://polyhaven.com/license)
