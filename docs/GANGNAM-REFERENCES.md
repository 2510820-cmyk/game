# 강남역 경관과 건축 참고자료

건물 위치와 지상 외곽선에 쓰는 데이터는 OpenStreetMap에서 가져온다. 아래 사진과 설계 자료는 건물과 거리의 시각적 특징을 확인하는 데 사용했다. 게임은 이 특징을 원본 절차적 메시와 재질로 표현한다. 사진, 실측 3D 모델 및 실제 상호 로고는 게임 에셋과 배포 파일에 포함하지 않는다.

## 교차로

- 2019년 4월 강남대로 382 앞에서 촬영한 서울연구원 사진에는 중앙 분리대가 있는 다차로 대로, 유리 외장의 업무동, 낮은 역 시설과 가로수가 한 시야에 담긴다. 차로 폭, 나무와 역 시설의 스케일은 거리 시점에서 비교한다. [서울연구데이터서비스 · 강남역사거리](https://data.si.re.kr/photo/06a08708dc40031)
- 2014년 11월 대각빌딩에서 촬영한 높은 시점에서는 강남대로의 방향과 GT타워와 아라타워의 이웃 관계가 보인다. 촬영 당시의 점포, 차량과 시설 배치는 현재 운영 상태를 나타내지 않는다. [서울연구데이터서비스 · 강남역 사거리](https://data.si.re.kr/photo/05a01008dc1000)

## 주요 건축물

| 건물 | 관찰과 적용 |
| --- | --- |
| GT타워 | 시공사 자료에서 130m 높이의 푸른 계열 곡면 커튼월을 확인했다. 분명한 물결 실루엣에 일정한 간격의 짙은 수직 핀을 더한다. 곡선과 핀 치수는 절차적 근사다. [DL이앤씨 · GT TOWER 준공](https://www.dlenc.co.kr/pr/InfoView.do?cd_mnu=KU082&no_ntc_plte_sral=7112), [CTBUH · Seocho Garak Tower East](https://www.skyscrapercenter.com/seoul/seocho-garak-tower-east/10696/) |
| 아라타워 | 서울연구원 사진에는 온색 석재처럼 보이는 넓은 면과 나란히 세로 유리 띠가 보인다. 거리 사진의 어두운 저층 테두리와 유리 입구를 참고해 상부를 석재와 유리로 나누고 저층 주출입면을 로비로 구성했다. [서울연구데이터서비스 · 아라타워와 강남대로](https://data.si.re.kr/photo/05a01008dc1000), [서초구청 · 영화관과 주소](https://www.seocho.go.kr/site/seocho/04/10404021000002015070703.jsp), [거리 사진](https://blog.naver.com/posunamerry/222900440441) |
| 메리츠타워 | 건축상 기록에 녹색 유리 업무동, 검은 화강석과 작은 창의 공용부, 경사 지붕 아래 열린 공간이 설명되어 있다. 게임에서도 유리 전면과 어두운 후면을 서로 다른 높이로 나누고 상부 캐노피 사이에 틈을 둔다. [건축도시정책정보센터 · 메리츠타워](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=94&page=1&tb=S) |
| 삼성전자 서초사옥 | 설계사 사진과 설명에서 각동의 수직·수평 창틀 대비와 밝은 유리 표면을 확인했다. 슬라이스에 걸친 본동과 저층부에 이 대비를 적용했다. 단지 전체와 세부 조경은 별도의 범위다. [삼우종합건축사사무소 · Samsung Town, Seocho](https://www.samoo.com/en/project/50), [KPF · Samsung Seocho](https://www.kpf.com/project/samsung-seocho) |

각 자료의 사진 이용 조건은 원본 사이트를 따른다. OpenStreetMap 출처 및 게임 에셋의 이용 조건은 [ASSETS.md](ASSETS.md)에 기록했다.

## 지하철 출입구와 도로 안내

- 8번과 12번 출입구 사진에서 푸른 아치형 골조와 투명 지붕, 독립형 안내판을 확인했다. 11번 출입구에는 유리와 금속 격자가 보인다. 게임은 이 특징을 자체 제작한 곡면 패널과 한영 안내 기둥으로 구현했다. 출입구 위치와 번호는 OpenStreetMap 자료를 사용하며 지붕 치수와 방향은 추정했다. [The Korea Times · 8번 출입구](https://www.koreatimes.co.kr/southkorea/globalcommunity/20250517/morning-calm-tales-gangnam-style) · [서울시 · 11번 출입구](https://mediahub.seoul.go.kr/archives/2013360) · [Wikimedia Commons · 12번 출입구](https://commons.wikimedia.org/wiki/File:Gangnam-station-entrance-12-20181121-143234.jpg)
- 서울시는 2023년 강남역 중앙 버스전용차로 정류소 주변에 횡단보도를 추가했다. 게임에서는 양방향 차로 사이 폭을 계산해 연석형 중앙분리대와 난간, 파란 버스전용 표지를 배치했다. 난간과 표지 위치는 게임용 추정이다. [서울시 · 중앙 버스전용차로 정류소](https://mediahub.seoul.go.kr/archives/2011255)
- 방향 표지는 실제 도로 연결에 따라 역삼역, 교대역, 신논현역, 양재역을 안내한다. 목적지 조합과 녹색 한영 표지 도안은 자체 제작했다. [강남구 · 강남역 사거리](https://www.gangnam.go.kr/board/photoarchives/6084/view.do?mid=id01_031201) · [서울연구데이터서비스 · 교차로 사진](https://data.si.re.kr/photo/05a01009dc2000)
