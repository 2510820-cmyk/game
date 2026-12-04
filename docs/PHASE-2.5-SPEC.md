# SEOUL: GANGNAM · Phase 2.5 — Next-Generation Visual & Audio Overhaul

## 0. 인수
저장소 https://github.com/2510820-cmyk/game 의 최신 안정 개발 커밋에서 phase-2-5-nextgen-visual-audio-overhaul을 분기한다. 기존 phase-2-vehicle-gameplay, main, Phase 2.4 체험판 https://seoul-gangnam-24.glazeddeck64.chatgpt.site/ 및 이전 명세를 보존한다. 강제 push와 파괴적 변경 금지. 원격 HEAD, AGENTS, README, HANDOFF, PROGRESS, 2.4 명세·최종 검증을 대조한다. 2.4.7 미완은 기록하고 새 작업에 필수인 항목만 해결한다. 성공한 검증은 재사용한다.

## 1. 사용자가 체험판에서 발견한 품질 결함
그래픽이 일반 모바일 게임처럼 보인다. 차량의 선명도·곡면·광택·재질·반사·고급감이 부족하다. 건물·도로·식생·조명이 비현실적이다. 환경음은 크고 거슬리며 가속음은 연속 상승 대신 반복처럼 들린다. 캐릭터 움직임이 어색하고 도시는 밀도와 생동감이 낮다. PC가 고성능 하드웨어를 충분히 활용하지 못한다. 자동화 통과만으로 해결 판정하지 않는다.

## 2. 개발 환경
태블릿 Codex와 GitHub 클라우드, 링크로 직접 실행하는 브라우저 게임을 유지한다. Babylon.js, TypeScript, Vite, Havok, GLB/glTF, PBR, OSM, 청크 스트리밍·모바일 터치 유지. WebGPU 고급 경로 검토 및 WebGL 2 대체 경로 유지. PC/모바일 경로 분리. 필요한 CLI·Python·Node·에셋 변환 도구는 Codex가 설치한다. 사용자 PC의 Unreal·Unity·Blender 설치를 요구하지 않는다. 권한·네트워크·라이선스·GPU 제한을 보고한다.

## 3. 품질 목표
강남역 256m × 256m를 기준 구역으로 삼아 충분한 개선 전 확장을 보류한다. GTA V 차세대·GTA VI·실시간 자동차 렌더링의 현실감과 영상미는 장기 참고 기준이다. 보호 에셋 복제 금지. 모델·물리 재질·다층 셰이더·반사와 흡수·그림자·실제 건물과 도로·캐릭터 움직임·밀도·공간음·시네마틱 처리·안정적 실시간 성능을 함께 평가한다. 해상도·채도·블룸 증가만으로 완료하지 않는다.

## 4. PBR
물리 BRDF, metalness/roughness, IBL, HDR 환경광, Fresnel, 에너지 보존, normal/AO/height·parallax/detail normal, clear coat, emissive, 재질별 반사율·굴절률. Babylon PBRMaterial·Node Material·GLSL·WGSL·커스텀 셰이더 활용. 아스팔트·젖은 노면·균열·보도블록·콘크리트·외벽·건물 유리·금속·녹·차량 도장과 차창·타이어·가죽·피부·의류·머리카락·나무·식생의 채널과 텍셀 밀도를 구분한다. PC 주요 재질 2K~4K 검토, 모바일 저해상도·압축.

## 5. 차량
최우선 시각 대상. 형상·폴리곤·UV·노멀·재질·텍스처·조명·반사 분석 후 부족하면 적법한 고품질 GLB/glTF 우선 검토. 장난감 같은 도형 조합을 최종 모델로 쓰지 않는다. 비율·곡면·패널과 문/보닛 간격·휠·브레이크·트레드와 측벽·전후등·미러·차창 투명도/반사·하부 접촉 그림자를 개선한다.
도장은 base paint, metallic flake, clear coat, Fresnel, roughness variation, micro surface, 각도별 반사와 HDR specular를 결합해 곡면을 따라 하이라이트가 이동해야 한다. HDR·동적 probe·SSR·box projection 또는 지역 보정·등급별 반사·갱신 주기·경계와 화면 이탈 대체를 다룬다. 건물·도로·하늘·도시 조명을 반영한다. 실내 대시보드·핸들·시트·가죽·금속·플라스틱·계기·실내등·차창을 개선하고 물리·충돌·조향·기어·승하차·카메라를 보존한다.

## 6. 빛·대기
아침·한낮·노을·밤의 태양 위치/고도/방향/색온도, 그림자 길이/강도, 하늘·산란, 건물 안팎·가로등·간판·헤드라이트를 연속 변화시킨다. Atmospheric scattering, height fog, volumetric fog 또는 근사, light shafts, aerial perspective, 구름·도시 원근·야간 빛 번짐. 안개·블룸으로 결함을 숨기지 않는다. CSM·접촉 그림자·SSAO 등 AO·필터링·간접광 근사·베이크와 실시간 조합·WebGPU 가능성 평가. 차량·유리·젖은 도로·물웅덩이에 SSR·동적/평면/HDR 반사·blending·ray marching 및 WebGPU compute 소프트웨어 광선추적 검토. 하드웨어 RT로 오표기 금지. 실험 기술은 안정성과 성능 실측 후 채택한다.

## 7. 서울 고증
주요 건물/구역 제작 전 접근 가능한 거리 사진·주행/도보 영상·항공·지도·건축 기사/외관 자료·서울시 공개 데이터·OSM·허용된 거리 이미지를 서로 다른 시기/방향에서 비교한다. URL·출처·촬영 시점·확인 사실·불확실성 기록. 접근하지 않은 자료 조사 주장 및 무단 텍스처 사용 금지. 강남역 랜드마크·테헤란로, 주요 건물 형태/높이/양식/외벽/유리, 도로 폭/차선·교차로·횡단보도·중앙분리대·지하철 출입구·버스정류장·신호·가로등·가로수·상가·간판·한국어 도로 표지·보도블록 우선. 작은 쓰레기통/소화기는 자연스러운 배치 허용. 건물별 창문·입구·상업 저층·옥상·내부 깊이·도로와 보도 단차·마모·시설물 다양성으로 반복 박스/패턴을 줄인다. 같은 위치/시점의 실제 사진과 게임 화면 비교.

## 8. 도시 밀도
다양한 주차/이동 차량·버스·택시·복장과 외형이 다른 보행자·가로수·풀·관목·상가 소품·도시 시설을 실제 거리의 분포에 맞게 구성. 제한적 움직임 검증, 대규모 교통 AI/NPC 행동은 후속 단계. GPU instancing·thin instances·LOD/HLOD·frustum/occlusion culling·pooling·청크·텍스처 압축·animation LOD·거리별 갱신 적용 검토.

## 9. 캐릭터
비율·얼굴·피부 PBR·머리카락·의류/주름·신발·그림자. idle/walk/jog/run/sprint, 출발·정지·제자리 회전·방향 전환·가감속·관성·무게중심, blending/state machine, foot IK/locking, 경사/계단·점프/착지·승하차. 발 미끄러짐과 이동/재생속도 불일치 해결. 적법한 고품질 모캡 검토. 1인칭·3인칭·자유 카메라 유지.

## 10. 음향
기존 엔진 소스·루프 경계·재생속도·게인·RPM/부하/기어 분석, 반복 가속 원인 확인 및 수정, 필요하면 교체. RPM 연속 pitch, 부하별 음색, 저·중·고회전 및 on/off throttle, seamless loop, equal-power crossfade, gain smoothing, 변속·엔진브레이크·공회전·감속·실내외 차이. 실제 변속 RPM 하락 유지, 인위적 초기화·급변·끊김·굉음 제거. 음량만 낮춰 완료 판정 금지.
환경음 반복·과다 레벨 완화, 거리 감쇠·방향성·크로스페이드·실내외 및 탑승 감쇠·바람·노면/타이어·발소리·독립 볼륨·피크/클리핑 방지. 초기 청취 후보 master 70%, engine 40%, environment 20%, tire/road 30%, footstep 35%, collision 50%, horn 60%. 확정값이 아니며 기존 저장값 호환, 주파수/실제 믹스/청취로 조정. 가감속·정차·보행·승하차 녹음 또는 재현 가능한 증거 확보. 자동 계측과 청취 구분.

## 11. 후처리
HDR·ACES/filmic·grading/LUT·auto exposure·TAA 또는 SMAA/FXAA·bloom·motion blur·DOF·contact shadow·sharpening·시간대 색감·시네마틱 카메라 검토. 일반 플레이 가독성/조작성 우선. 고속/시네마틱 장면에 역동성. 과포화·과도한 블러/블룸/샤프닝/렌즈효과 금지.

## 12. 플랫폼
Mobile Low는 WebGL 2·기본 PBR·저해상도·단순 그림자·환경맵·제한 밀도·동적 해상도·낮은 메모리. Mobile High는 가능한 WebGPU·개선 PBR/그림자/반사/텍스처·성능별 밀도. PC Medium은 고품질 PBR/텍스처·그림자·고밀도·중간 후처리. PC High는 WebGPU 우선·고급 PBR·SSR·동적 probe·고품질 그림자·대기·높은 밀도·고급 후처리. PC Ultra는 최고 지원 경로·다층 셰이더·주요 2K~4K·복합 반사·간접광 근사·대기·고품질 캐릭터/차량·식생과 도시 밀도·시네마틱 처리.
기능 감지·자동 추천/수동 설정·동적 해상도·프레임 시간 기반 최적화·메모리 예산·텍스처 스트리밍·GPU 해제·장시간 안정성·WebGPU 실패 시 안전한 WebGL 2. 모바일 30FPS 이상/적합한 PC 60FPS 이상 목표. 하드웨어·해상도·환경을 명시하며 소프트웨어 결과로 실기기 성능을 보장하지 않는다.

## 13. 에셋
코드·절차 모델에만 의존하지 않는다. Poly Haven·ambientCG·Kenney·적법한 Sketchfab 등 개별 품질/라이선스 확인. 출처 불명/게임 배포 불가 에셋 제외. 유료 구매·사용자 인증 사전 승인. 원본 출처·제작자·라이선스·다운로드 경로·사용 위치·수정·해상도·파일 크기·폴리곤·최적화/변환 기록. KTX2/Basis·Meshopt·Draco 검토 및 GitHub/웹 대용량 예산 관리.

## 14. 개발 순서
[Phase 2.5 로드맵](PHASE-2.5-ROADMAP.md)을 따른다. 기존 서울 고증/그래픽 목표는 보존하며 이번 원본의 단계 순서를 적용한다.

## 15. 영구 문서
이 명세와 NEXTGEN-QUALITY-STANDARDS, PHASE-2.5-ROADMAP, RENDERING-CAPABILITY-MATRIX, SEOUL-VISUAL-REFERENCES, ASSET-LICENSES, ACCEPTANCE-2.5.1을 docs에 저장한다. HANDOFF·PROGRESS·AGENTS에서 연결하고 기존 명세를 보존한다.

## 16. 이번 세션의 체크포인트
A 원격·2.4.7 인수, 독립 브랜치·영구 명세·기준화면·렌더링/에셋/결함 원인 및 미구현 목록. B Babylon 버전, WebGPU 가능성 및 WebGL 2 fallback, 기능 감지, Havok/게임 호환·초기화 실패 복구 검사. C 차량 모델, 다층 도장, HDR/주변 반사, 아스팔트·유리·콘크리트·금속·보도·자연스러운 그림자·젖은 노면/물웅덩이·톤매핑을 포함한 카메라 조작 가능한 실시간 씬. 동일 구도 전후 비교와 효과별 스위치. 임시 모델의 한계 명시. D PC/모바일 경로·품질·기능 감지·FPS/프레임 시간·draw calls·렌더 해상도·텍스처/메모리 예산·셰이더 오류·백엔드 비교. E 이동·운전·물리·승하차·카메라·지도·HUD·설정·터치·음향·스트리밍·브라우저 회귀, TypeScript·기존 테스트·빌드·브라우저 검사, 전후·차량 확대·반사·도로/건물·WebGPU/WebGL 2·프리셋·측정 증거. F 태블릿에서 열 수 있는 별도 기술 검증 체험판 실배포 또는 권한/필요 조치 보고. 각 단계 커밋·push. 최종 보고에 원격 SHA·브랜치·구현·적용/미지원 기술·한계·에셋/라이선스·비교 자료·검사·성능/환경·URL·사용자 확인 항목·다음 음향 작업 포함.

## 17. 인수 기준
Technical Implementation Complete, Visual/Audio Quality Verified, User Accepted를 독립 기록. 장난감 같은 차·박스 도시·부자연스러운 반사·저품질 모바일 인상·어색한 움직임·엔진음 반복·거슬리는 환경음·빈 도시·서울 특징 부족·PC 품질 제한이 남으면 해당 품질 최종 승인 불가. 후속 범위를 완료로 표시하지 않는다.

## 18–19. 저장·재개·승인
최신 원격과 인수 문서로 재개하고 동시 수정 충돌 방지. 5~15분 규모 논리 단위마다 즉시 일반 커밋/push, 장시간 테스트 전 저장, 증거는 저장소에 보존한다. 사용량 잔여량을 알 수 없어도 중단 대비. HANDOFF·PROGRESS·NEXT-TASK(작업/완료 조건)·DEVELOPMENT-STATE.json(단계/완료/미완/테스트/배포)을 갱신하고 최신 원격 SHA 대조. A부터 실제 구현·검증·비교·배포까지 진행하고 태블릿 평가 대기. 승인 없이 2.5.2 이후 착수 금지.

Phase 2.5.4-V의 사용자 재검수 및 보행·드론·시범 교차로 필수 인수 조건은 [재작업 명세](visual/phase-2-5-4-v/REWORK.md)를 따른다.
