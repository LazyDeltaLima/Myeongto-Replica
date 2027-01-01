# 보드·유닛 렌더링·연출

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.

## 공식 맵 렌더링 (2026-10-07)
관리자 제보(공식 KR 화면 캡처 7장, 비공개 조사 기록). 근거는 EN 클라이언트
(`battle/prefabs/effects/map.ab`·`common.ab`·`tile.ab`, 셰이더 `[uc]shaders.ab` 바이트코드, `ui/autochess/[uc]autochessbattle.ab`)와 캡처 numpy 측정.
- **활성 오리지늄**(`tile_infection`, act1 m04의 8칸): 바닥은 보통 모래 칸이고 데칼(테두리·점선 원호·결정·WARNING 스티커)은 씬의 `S_patch_hide*` 쿼드라
  이미 그려지고 있었다 → 공식 씬에서는 원본의 절차 크러스트(`infectionMaterial`)를 덧그리지 않는다(`board3d/scene.js _buildTerrain({ infection: false })`).
  - 타일 이펙트 `map_promote_01`(Tile `_effect`): 칸 둘레에 선 쿼드 4장, 머티리얼 `map_promote_04`(Dissolve 셰이더: 붉은 줄 `flow_26`이 벽을 타고 흐름,
    `mask_123`로 위가 사라짐) → `board3d/infection.js`(수치는 파일 머리말). [추정] 늘 켜져 있음(게이트처럼 Tile `_effect`).
  - 버프 표시 `common_acute_infection_buff_01`(타일 버프의 overrideEffectKey): 머리 위 붉은 「!!!」(`kuangre_01` + `star_02` 빛, 0.667초 맥동) →
    `render/infectionMark.js`(Pixi, 유닛 위 `layers.bars`). 관리자 제보. 시뮬레이션은 이 버프를 클라이언트에 알리지
    않으므로 화면이 위치로 정한다: 정비 = 그 칸에 놓인 기물, 전투 = 이번 전투에 그 칸을 밟은 지상 유닛(버프가 마지막 접촉 뒤 300초 — 전투 끝까지).
    전투 화면이 바뀌면(다음 전투·연합 방어·다른 플레이어 필드) 밟은 유닛 목록을 비운다(2026-11-03, 관리자 제보 「전투 중에 칸을 지나간 적이 연합 방어에서도
    계속 표시」 — 전투마다 유닛 번호가 1부터 다시 매겨져, 정비 없이 이어진 다음 전투의 같은 번호 유닛에 표시가 붙었음; `createInfectionTouches`,
    테스트 `test/render/infection-touches.test.js`). 관전석·다른 플레이어 보드 정찰의 정비 시간(전투 화면 `prep: true`)은 정비와 같이 지금 그 칸에 선 기물만
    (같은 날 관리자 제보 「관전으로 볼 때 한 번이라도 장판 위에 있었던 오퍼레이터는 계속 표식」 — 전투 규칙을 따랐음).
    [추정] `_spawnLocation 4` = 유닛 머리 위, 크리스탈 같은 반짝임은 데이터에 없어 오퍼레이터 스킬로 봄.
  - 텍스처 추출: `.venv-extract/bin/python -I tools/local-extract/boardfx_extract.py` → `public/assets/local/board/fx/`(4장) + manifest `board/fx`.
- **외곽 하늘색 점선**(`_buildEdges`): 클라이언트에 해당 오브젝트가 없고 캡처에도 없다 → 공식 씬에서는 그리지 않는다(절차 보드는 원본 그대로).
- **공격·방어 포인트**: 클라이언트가 쓰는 건 `tile.ab`의 `tile_start`/`tile_end`(우리가 읽는 `[pack]map.ab` start_box/end_box는 그림만). tile_start는
  Start_up을 가산 + 알파 블렌드로 두 번, tile_end는 Start_up1을 둘 다, 둘 다 _TintColor 1·색 애니메이션 없음 → 알파 블렌드 패스 추가, 맥동 제거
  (`GATE_ADD` start 0.2 / end 0.5 [추정 — 캡처에 맞춤]). 캡처의 시작 상자는 경고 삼각형·모서리 점선까지 빨강이라(텍스처 변형은 모두 흰색) 붉은 틴트
  `GATE_START_TINT` (1, .22, .25) [추정]. 이전: 시작 = 분홍빛 흰색 255,180,200, 끝 = 진한 파랑 53,162,254 / 공식 229,63,60 · 136,226,249.
- **밝기**: 같은 스테이지 영역 비교에서 중간 톤은 같고(모래 0.964) 밝은 모래 윗면이 하얗게 날아감(R ≥ 250 픽셀 13.6 % vs 공식 5 %) →
  `official.js OFFICIAL_LIGHTING` directGain 0.9·lmGain 0.97 [추정·미조사: 씬의 `AE_Survivaloasis` 프로필을 아직 안 읽음]. 내 캡처 기준 날아간 픽셀 7.9 → 3.9 %.
- **드래그 중 벤치 틴트** (공식 클라에서 확인 2026-12-27): 무엇을 끌든 벤치 아홉 칸이 모두 켜진다 — `AutoChessGameMode.TrySetTileHighlightType`이 놓을 수 있는지 보지 않고 손 칸을 `CUSTOM`으로 둔다
  (`screens/game.js` 드래그 시작, `app.js legalTiles`). 색은 `AUTOCHESS_VALID_HANDTILE_CUSTOM_HIGHLIGHT`·`_EMISSION` 둘 다 `#40847C`: 곱하고, 같은 색을 더해 맥동시킨다(`tileOverlay.js BENCH_TINT`,
  방식은 ui.md 「배치 UI」의 배치 가능 칸과 같음). KR 캡처(판자 245,198,138 → 140,215,177)는 맥동이 거의 가득한 순간이다. `app.js syncOverlay3d`가 7·8행(일반 정비)을 벤치 틴트로 보낸다.
- **장비 장착 팝업** (`ui/equipHover.js`, `css/equip-hover.css`): 아이템을 장착 가능한 오퍼레이터 위로 끌면 뜨는 2칸 알약 — 프리팹
  `act1autochess_equip_slot_panel`(UIAutoChessDragEquipPanel; 두 시즌의 `act2`·`act3autochess_equip_slot_panel`도 CN 클라에서 같은 값) 그대로: 루트 배율 .8, 알약 334×152가 기준점 120단위 위, 칸마다 #1e1e1e 상자·아이템 아이콘·
  흰 테두리(`img_EquipSlot_frame2` 9-slice), 아이템이 들어갈 칸(= 장착 수 번째)은 `frame3` + `SlotGlow` × #55ffeb 가산 맥동(1 ↔ .4, .7초), 두 칸 다
  차면 빨간 괄호(`frame1_red`) + 붉은 막(`img_EquipSlot_glow` α.71) + 교체 아이콘 + 「장비 교체」(문구는 실행 중에 정해져 데이터에 없음 [추정]) → 놓으면
  기존 교체 창. 등장(.333초)·닫힘(.4초)·장착 플래시(칸 1.333배 튐 + 청록 채움, .417초)는 프리팹 클립 값. [추정] 기준점 = 칸 화면 깊이의 .7(캡처: 알약 아래 ≈ 칸 뒤쪽 가장자리).
  크기(2026-11-11): 공식 CN 1080p 캡처(장비를 필드 오퍼레이터 위로 끄는 장면)에서 칸 간격(108단위)이 83 px — 1080p에서 1단위 ≈ 1 px, HUD 단위(`--ui-u`, 기본 UI 크기에서 공식 HUD와 같음)의 .72배다. 그래서 `--eh` = `--ui-u` × .72 × .8(전에는 × .8만이라 1.4배 컸다). 다른 해상도·UI 크기에서도 HUD 단위를 따라간다 [추정·화면: 패널이 실행 중에 붙는 캔버스의 배율은 클라에서 안 읽음, 1080p 캡처 하나로 맞춤].
  그림은 `ui/battle` 그룹(extract.py 기존 추출)이고 없으면 팝업 없음(원본 그대로). 정비 중 기물 위 장비 바(`hud-bars.js EquipBar`, `ui.md` 「전투 화면 UI」)와는 별개.
  장비 칸이 둘보다 많은 기물(규정 레이지 아이언하이드 4·6칸)은 알약을 칸 하나(108단위)씩 넓히고 칸마다 테두리를 두어 칸 수만큼 그리며, 다 찬 상태도 그 칸 수로 판단한다
  (관리자 결정 2026-11-12). 교체 창은 「(n/n)」으로 칸 수를 쓰고, 고를 장비가 5·6개면 3열이다 [추정·화면: CN 클라의 규정 팝업 프리팹은 여전히 2칸이고, 따로 「가득 참」
  알약(`act3autochess_spequip_slot_panel`)과 카드 격자 교체 창(`equip_multi_slot_replace_dialog`·`spequipment_item`)이 있어 칸 많은 기물은 그쪽을 쓰는 것으로 보이나
  어느 때 쓰는지는 공식 화면을 못 봄].
- 확인: Chrome `public/dev/game-mock.html?stage=act1autochess_m04`(대기·오퍼레이터 드래그·아이템 드래그 4가지 대상·놓기·「!!!」), 테스트
  `test/local-patch-map.test.js`. 미확인: 전투 중 「!!!」(실제 대전), 시작 상자 삼각형·점선 색(캡처 해상도 한계), 공식 「장비 교체」 문구.
- git 밖 생성물: `public/assets/local/board/fx/`, `data/local-assets.json`(바뀌면 `node tools/build-browser-resources.mjs`).

## 공식 스테이지 3D 씬 (2026-10-06)
- 3D 보드는 원래 시즌 1 아틀라스(`map_autochess`)로 모든 스테이지를 그렸다. 지금 클라이언트는 스테이지마다 완성된 씬(`scenes/activities/act*autochess/level_*`)과 라이트맵을 갖고 있고, 테마는 사막(`map_autochesssand`), 카시미어(`map_kxmr`), 시라쿠사 지하철(`map_syracuse_metro`)이다. 자세한 내용은 docs/local/official-scenes.md.
- 추출: `.venv-extract/bin/python tools/local-extract/scene_extract.py` (클라이언트 위치는 `tools/local-extract/client_path.py` — `SP_CLIENT`·`.env`·`.client`, 또는 `--client`; `--stage`로 일부만) → `public/assets/local/scene/**`, `data/local-assets.json`의 `scene/*` 그룹. CAB 색인은 `.cache/scene-cab-index.json`에 캐시(`--rebuild-index`).
- WebP (2026-10-06, upstream #186과 같은 방식): 텍스처·라이트맵마다 PNG 옆에 WebP를 쓰고 manifest가 WebP를 가리킨다. 컬러 맵(머티리얼의 `_MainTex`)만 손실 q95, 노멀·러프니스·발광·RGBM 라이트맵·섀도마스크는 무손실(43MB → 26MB). 클라이언트 없이 기존 PNG에서 만들려면 `scene_extract.py --webp`, 끄려면 `--no-webp`.
- 지오메트리 압축 (2026-10-06, `geom.bin` 버전 2): 위치는 씬 하나에 공통 격자 u16(`quant.pos`, 축 하나의 span이라 메시 행렬이 균일 배율 → 법선 그대로, 그룹 사이 같은 정점은 같은 점 → 틈 없음), 법선 i8×4, uv0·uv1은 그룹별 범위 u16(`q.uv0`·`q.uv1`, 그룹 재질의 `uMainST`·`uUv1ST`에 합침), 색이 하나인 그룹은 `colConst`, 정점 65,536개 이하면 인덱스 u16. pos·uv1·idx는 델타+지그재그+바이트 셔플(`quant.dzs`, `official.js unDzs`)이라 크기는 같고 gzip이 잘 줄인다. 11개 스테이지 37.2 → 18.2MB, gzip 10.8 → 3.8MB(act2 m01 8.1 → 4.1MB, gzip 2.1 → 0.71MB). 디코드 오차 위치 ≤ 0.0006칸·법선 0.4°·uv 5e-5, 시간 고정 headless 비교에서 평균 픽셀 차이 0.16~0.49(가장자리 1px·비스듬한 줄무늬 샘플링만). 읽는 쪽은 버전 1(f32·u32)도 그대로 읽는다. 기존 추출물 변환은 클라이언트 없이 `python3 tools/local-extract/scene_extract.py --requantize`(버전 1만 다시 쓰고 manifest `geom` bytes 갱신). act2 m01이 큰 것은 지하철 씬이 정점 157k로 원래 촘촘해서다(LOD 없음, 중복 정점 0.5% 미만).
- 그리기: `public/js/render/board3d/official.js`. 공식 씬이 있으면 절차 타일·배경·물 대신 그리고, 게이트·기기·지형 효과는 그대로 쓴다(필드 테두리와 활성 오리지늄 크러스트는 2026-10-07부터 안 그림 — 「공식 맵 렌더링」). 필드별 숨김 세트(HIDDEN@1/2/3)는 현재 영역에 맞춰 켠다. `?officialBoard=0`이면 예전 보드.
- 색 (2026-10-06, 관리자 제보: 사막 모래가 어둡고 주황·물이 너무 청록): 클라이언트는 **Gamma 색공간** 프로젝트다(globalgamemanagers PlayerSettings `m_ActiveColorSpace` 0). 그래서 셰이더도 텍스처·재질 색·빛 색을 저장된 값 그대로 쓰고(sRGB→선형 변환 없음) 결과를 변환 없이 쓴다. 라이트맵은 LightmapRGBM(`m_LightmapFormat` 2)이라 감마식 5·a·rgb로 푼다(선형식 34.49·a^2.2였음). 씬 셰이더(`Torappu/Scene/StandardRealtimeShadow` 등)는 Unity Standard 속성 세트라 BRDF1 감마판을 따른다: 확산 ×0.779, 유전체 정반사 0.2209, 직접광 정반사, 반사 프로브. 반사는 `scene.json reflection`이다(섬의 ReflectionProbe, 없으면 생성된 스카이박스 반사 × `m_ReflectionIntensity`, 면별 평균색). `_HG_VERTEX_COLOR_BLEND_ON`은 정점색만큼 `_BlendColor`로 **덮는다**(× 2 틴트였음): 정점에 칠한 모래라서 바닥 무늬 타일이 반쯤 모래에 덮인다. 물은 `_DeepWaterColor` × `_WaterColor` × `_WaterColorIntensity`, 알파는 깊은 색의 a(0.672). act1 m03을 같은 카메라의 한국 서버 전투 화면(관리자 캡처)과 비교한 평균 RGB: 보도 191/180/167(공식 191/179/166), 바닥 216/186/139(208/176/132), 바위 블록 192/149/103(200/153/106), 먼 바다 34/61/71(38/61/73). 수정 전에는 바위 150/108/64, 보도 143/134/123, 물 43/106/100이었다. 기존 추출물에 반사를 넣으려면 `scene_extract.py --reflections`(클라이언트 필요, 지오메트리·텍스처는 그대로, scene.json만 바뀜). 반사가 없는 예전 scene.json은 주변광 하늘색으로 대신한다.
- 높이: 공식 씬의 `highlandHeight`(사막 0.4, 카시미어 0.3)를 HIGH 타일 전부에 쓴다(`style.js tileTop`). 공식 씬이 없으면 예전 `TILE_H`.
- 기기 모델 (2026-10-06, 관리자 제보: act1 m03의 사격대 칸이 펜스 친 지상 칸·배치 불가 칸처럼 보임): 씬에는 기기의 자리(빈 틀, 지그재그 표시)만 있고,
  클라이언트는 레벨의 함정 기기를 실행 중에 프리팹으로 올린다(`pkgrps/btl_pfb_tokens_*.ab`의 `trap_1106_achplat` 射击台·`trap_1105_accrate` 阻隔工事,
  메시·텍스처는 `arts/maps/common/trap`). 공식 씬을 그릴 때는 절차 보드 메시(사격대 판이 들어 있던)를 그리지 않아서 사격대가 빠져 있었다.
  `scene_extract.py --devices` → `scene/devices/scene.json`·`geom.bin` + `scene/tex/TX_trap_*`(전체 추출 때도 함께), `official.js`가 모든 스테이지와 함께
  읽어 `built.devices`로 만들고, `board3d/scene.js`가 활성 사격대 칸마다 사격대 모델, 정적·전투 阻隔工事에 공식 상자 모델을 놓는다. 조명은
  Torappu/Scene/Trap/Shadow 머티리얼 값(`_Ambient`·`_Diffuse` × 주광 N·L, 라이트맵 없음 — 셰이더 원문은 못 읽어 [추정]). 사격대 위 유닛은 판 높이
  0.393에 선다(`stage.platformHeight` → `style.js tileTop('platform')`). 공식 캡처와 같은 회색 금속 판 + 2×2 격자 모양, 판 평균색 공식 128,124,112 ↔ 우리 129,130,124.
  알려진 차이: “双眼皮” 포탑은 절차 상자 그대로. 土石结构(act1 m06 `trap_032_mound`)는 2026-10-18부터 공식 모델 — `fx.md` 「战场#06 沙尘暴 연출」.
- 받기 (2026-10-17, 관리자 제보: 기기 모델을 다시 추출한 뒤 공식 씬 맵에서 `unDzs` RangeError): `scene.json`과 `geom.bin`은 둘 다 `cache: 'no-cache'`로
  받는다(`official.js fetchJson`·`fetchBin`). 서버는 `geom.bin`을 `max-age=86400`으로 보내고 서비스 워커는 `.bin`을 다루지 않아, `geom.bin`만 HTTP 캐시에서
  오면 새 `scene.json`의 범위가 옛 버퍼 밖을 가리켰다(`scene/devices`에 배 모델이 더해져 2 → 3기기). 바뀌지 않았으면 304 한 번.
- **联防 화면** (2026-10-09, 관리자 제보): 0.2.0(upstream `8a436249`)부터
  联防은 템플릿 레벨 `act1autochess_escaped_single/_multi`에서 진행되는데, 클라이언트에 이 레벨의 씬이 없어(`scenes/activities/…/level_*`은 일반 11개뿐)
  절차 보드로 떨어졌다. **관리자 결정 2026-10-09**: 공식 联防 화면은 그 판 맵 그대로(장애물·물 포함).
  처음(`187ec1bf`)에는 템플릿 맵에 `sceneId` = 라운드 맵을 붙여 씬만 바꿨다(칸·경로는 템플릿 그대로라 유닛이 장애물 그림 위에 설 수 있었다).
  지금은 联防 자체가 그 라운드 전장에서 진행된다(upstream `75202776`, 이식 `f5293092` — 지형·상자·물·기기 포함, `sim.md`
  「upstream 0.2.1·0.2.2 이식」): 필드 meta의 stageId가 경기 stageId라 보드는 일반 판과 같은 `ownStage`/`baseStage`·공식 씬을 그리고, 칸·경로·배치도 그 맵의 것이다.
  그래서 이식(2026-10-09)에서 우회를 걷어냈다 — `screens/game.js` `fieldStage`(upstream 75202776의 game.js hunk 그대로), `render/app.js setStage`의
  `roundSceneId`, `board3d/scene.js`의 `sceneId` 키·`_officialFor`, 그 테스트. 실제 경기 경로: `test/match/feedback5-unite-map.test.js`
  (필드 meta·spec·`publicView()` 모두 경기 stageId), 브라우저 `test/e2e/coop.e2e.mjs`(`SP_E2E=1`, 联防 필드가 경기 맵을 그림) [실제 판 이상 없음 2026-10-28].
- 알려진 차이: 공식 물 셰이더는 근사(깊은 색 하나 — 공식은 해안 근처가 깊이에 따라 청록으로 얕아짐, 거품·커스틱·하늘 반사 없음), m04 밀물 연출 미구현, `_HG_VERTEX_COLOR_BLEND`의 노이즈 항(`_BlendNoiseStrength`·`_BlendMaskNoiseSkew`)은 읽지 않음.

## 규정 전장 공식 씬 (2026-11-11, 공식 클라에서 확인)

- **구조**: 규정(`act3autochess`)의 스테이지 씬(`scenes/activities/act3autochess/level_<전장>.ab`)에는 36×55 논리 맵의 칸 오브젝트와 렌더러 하나뿐이다. 전투가 그리는 지형은 하위 레벨마다 하나인 레벨 프리팹 셋(`battle/prefabs/levelprefabs/activities/act3autochess/level_<전장>/level_<전장>_sub_01…03`)에 있다: 테마 메시, 프리팹 자신의 라이트맵·섀도마스크(`PrefabLightmapData` — 렌더러마다 라이트맵 번호와 배율·오프셋), 주광, `MapGraphic`(테마, `highlandHeight` 0.4). 프리팹 공간은 그 하위 레벨의 칸 좌표다(칸 (r, c) = 루트에서 (c, r, −높이)).
- **지형의 높이** (2026-12-30): 규정 스테이지 씬 열둘 모두 지형을 거는 노드 `Map/Anchor/StaticObjects/GraphicHolder`(`Map._graphicContainer`)가 `Anchor`에서 z +0.02, 곧 0.02 아래에 있다. 유닛은 `Anchor` 기준 칸 높이에 선다(`Character._BuildAtInternal` → `Tile.get_locateHeight`, 규정 칸은 `_locateHeightOffset` 모두 0 — 공식 클라에서 확인). 그래서 **그려진 바닥은 유닛 점보다 0.02칸 아래**다. 맹약 씬은 메시에 이미 들어 있어 바닥이 −0.02인데, 규정은 프리팹을 루트 0으로 뽑아 바닥이 0이었고 유닛 전체(모델·HP 바·방향 표시)가 공식보다 약 1.3 px(1920×1080) 낮아 보였다. `scene_extract.py holder_anchor`가 씬에서 그 자리를 읽는다. 규정 프리팹을 거는 코드는 CN 클라에만 있어 못 읽었다 — 공식 화면이 뒷받침한다: 네 자리(m05 (9,5)·(11,7), m03 (9,3)·(10,3))의 유닛 점 → HP 중심이 51단위(ui.md)와 0.3단위 안에서 맞고, 맞춘 카메라 높이가 −1.5로 떨어진다.
  재발 방지: 원인 제거 — `scene_extract.py holder_anchor`가 씬의 노드를 읽고, 없으면 멈춘다(`test/render/board3d-official.test.js`).
- **붙이기**: 시뮬이 읽는 19×21 틀에 칸을 놓는 방식(`tools/level-fields.mjs` `STAGE_PIECES`, sim.md 「규정 전장을 19×21 틀로」)과 똑같이 프리팹 지형을 잘라 옮긴다(`scene_extract.py` `FRAME_PIECES`): `sub_03`의 6행 이하(보스 판과 그 아래)는 그대로, 7행 이상(적 대기 칸과 그 위)은 7행 위로, `sub_01`의 10열 이하(자기 판·정비 줄과 그 왼쪽 섬)는 7행 위로, `sub_02`의 11열 이상(오른쪽 판과 그 오른쪽 섬, 정비 줄 아래 한 줄 포함)은 8행 위로. 자르는 선을 지나는 삼각형은 잘라서 속성을 보간한다. 그래서 자른 선을 가로지르는 바위·턱이 선에서 끊겨 보인다. 공식 클라는 판마다 그 하위 레벨 하나만 보여 준다 — 판 하나를 볼 때는 `sub_01`이라, 틀의 오른쪽 판 자리에 `sub_01`의 적 대기 바닥을 그린다(아래 「판 하나를 볼 때」).
- **테마**: 사막 `map_autochesssand`(m01–m04·m06), 도시 `map_survivaloasis_city`(m05), 얼음 `map_icewild`(m09·m11, `Torappu/Scene/Standard-Ice`), `map_ltny2`(m10·m12, `StandardBloom`). 얼음·블룸 셰이더도 `official.js`의 Standard 길로 그린다(얼음 반사·블룸 [추정·화면: 공식 화면과 나란히 보지 않음]). 불투명 재질은 알파 1을 쓴다(얼음 텍스처의 알파는 투명도가 아니라 데이터라, 알파가 있는 캔버스인 맵 미리보기에 구멍이 났다).
- **CN 텍스처는 따로**: CN 클라에서 뽑은 텍스처는 `scene/tex/cn/`에 둔다(`scene_extract.py --cn`, CAB 색인 `.cache/scene-cab-index-cn.json`). 두 클라가 같은 이름의 테마 텍스처를 다르게 싣고 있어서다(압축이 달라 픽셀이 최대 74/255 다르고, `TX_Survivaloasis_E`는 한 영역의 내용이 다름) — 한 쪽 추출이 다른 쪽 씬이 확인받은 텍스처를 바꾸면 안 된다.
- **새 타일**: 가속 칸(`tile_speedup`, 기호 `u`)·초원(`tile_duel_grassland`, `G`)·임시 정비 칸(`tile_acbag`)·늪(`tile_mire`)·벽(`tile_wall`)의 클라 타일 프리팹에는 렌더러가 없다 — 그림은 레벨 프리팹 지형에 들어 있어 공식 씬과 함께 그려진다. 공식 씬이 없을 때의 절차 판에서는 `u`·`G`를 보통 길(`r`)로 그린다(`style.js TILEKEY_GLYPH`; 모르는 기호의 줄무늬 길 대신). 초원·늪 타일 프리팹의 `_effect`(타일 위 맵 이펙트 `mapeff_079_dikuai_01`·`mapeff_mud_ground_01`)는 이펙트 층이 칸마다 깐다(2026-11-12, 늪은 프리팹을 뽑은 뒤) — fx.md 「규정 전장의 화면·맵 이펙트」.
- **염괴포 모델**(`trap_196_cnnon`, m10): 시뮬 역할 없이 키로 도는 적 편 장치라 3D 보드가 키로 찾아(`layout.js DEVICE_KEY_KINDS` → `cannon`) 공식 모델(EN `pkgrps/btl_pfb_tokens_2.ab`의 `Graphic/Mesh/trap_196_cnnon`, `scene_extract.py --devices`)을 그 칸에 세운다. 모델은 포신이 아래(−행)를 보는 방향으로 나오고 m10의 넷도 모두 DOWN이다. 이펙트(대기·등장·발사·포탄·착탄·승객 표시)는 fx.md 「규정 대포 「염괴포」」.
- **증식 갑각 모델**(`trap_156_dsshell`, 2026-11-12): 소핵의 퇴적자가 쓰러진 칸에 전투 중 생기는 장치라 3D 보드의 전투 장치 손잡이(`scene.js _createOfficialDevice`)가 장치 키(`units.js DeviceView`의 `key`)로 공식 모델을 고른다 — EN `pkgrps/btl_pfb_tokens_1.ab`의 `Graphic/Mesh/trap_156_dsshell/group1/Part1~10`(`MultiMeshTileGraphic`, `scene_extract.py --devices`). 다른 전투 장치는 전처럼(`crateTop` 상자만 阻隔工事 모델, 나머지는 절차 상자). **클립**(2026-11-12, 공식 클라에서 확인): 프리팹 `MeshAnimator` `_animations`가 `Born` = 레거시 클립 `Appear`, `Die` = `Break`(둘 다 1.25초, 24fps, `Animation` 컴포넌트는 `Graphic/Mesh/trap_156_dsshell`). `Appear`는 `group1`이 크기 0.001에서 1로 자라며 위에서 떨어져 튀고, `Break`는 조각 10개 중 8개(Part4·Part9 빼고)가 위치·회전·크기 곡선으로 흩어져 떨어진다(일부는 바닥 아래 0.18칸까지). `scene_extract.py`가 두 클립의 에르미트 곡선을 30fps로 뽑아 조각마다 쉬는 자세에서의 보드 공간 변화 행렬(3×4)로 `devices.trap_156_dsshell.clips`에 적고, 움직이는 렌더러는 서 있는 모델(재질마다 메시 하나) 옆에 조각별 그룹(`part`)으로 따로 둔다. 화면은 장치 손잡이가 클립 동안만 조각 메시로 바꿔 그리고(`official.js pose` — 프레임 사이 보간, 서 있을 때는 전과 같은 메시 하나), `DeviceView`가 생길 때 `Born`을 튼다. 쓰러질 때는 공식 `Character.States.DeadState`대로(공식 클라에서 확인): `_useSpecificDeadAnim`이 꺼져 있어 `m_delayToRecycle`은 기본 1초 그대로이고 `Die`를 클립 길이 ÷ 1초 배속(1.25배)으로 그 1초에 맞춰 튼 뒤 거둔다; `_showDeadTweenColor` 1이라 그 1초를 셋으로 나눈 색 트윈 — 기다림, 색 × 1→0(검게), 알파 1→0(`units.js deviceDeath`, 셰이더 `uTint`). 크기는 줄지 않고 일반 장치 부서짐(줄어듦 + `crateBreak` 파편)은 클립이 없는 장치에만. [추정·엔진: 세 토막의 ease — DOTween 기본값 OutQuad로 둠] [화면 미확인]
- **맵 미리보기**: 브리핑 카드의 미리보기는 지금까지처럼 우리 3D 보드로 찍는다(`tools/map-previews.mjs --season act3autochess`, 1024×448). 공식 클라에도 이번 시즌부터 하위 레벨마다 512×512 미리보기(`arts/ui/stage/mappreviews/act3autochess_<전장>_sub_0N`)가 있지만, 카드 모양(넓은 띠, 관리자 결정 2026-10-11)과 달라 쓰지 않았다.
- **판 하나를 볼 때** (2026-12-05, 관리자가 공식 화면에서 확인 — 규정 m10 정비 화면): 공식은 판 하나가 화면에 있을 때 조각 `sub_01`을 보여 준다. 자기 판 오른쪽(12–18열)이 다음 라운드 적이 서 있는 적 대기 바닥이고, 옆 판은 없다. 시뮬이 읽는 19×21 틀은 그 자리에 `sub_02`의 오른쪽 판을 두므로(sim.md 「규정 전장을 19×21 틀로」 — 틀과 시뮬은 그대로), 화면만 바꿔 그린다.
  - 자료: 생성기가 `sub_01`의 자기 판 옆 부분(0–6행 11열부터 → 틀 7–13행 같은 열)을 전장의 `soloSide` `{ row0, col0, rows, pen }`로 싣는다(`tools/level-fields.mjs SOLO_SIDE` → `build-data.mjs`). `pen`은 그 칸 중 통행 불가가 아닌 칸의 상자다. 전장 10개 모두 `((8,12),(12,18))`이고 틀의 적 대기 칸(14–18행 7–13열)과 칸마다 같다(문 둘, 아무도 안 서는 가운데 줄) — 6행 아래·5열 오른쪽으로 옮긴 것이다. 그 부분에 장치나 캐릭터가 서 있으면 생성기가 멈춘다(틀이 싣지 않는 것이라서).
  - 지형: 추출기가 `sub_01`의 10.5열 오른쪽도 같은 자리로 잘라(`scene_extract.py FRAME_PIECES`의 넷째 값 `solo`) `sub_02` 오른쪽 판(`pair`)과 따로 그룹에 담고, 두 그룹은 숨김 키 `side:solo`·`side:pair`(`scene.json hidden`의 `{ side }`)를 단다. 3D 보드는 둘 중 하나만 그린다(`board3d/official.js setSide`, 전장의 `_side`).
  - 화면: 연합 방어 전투(두 판을 나란히 씀)만 틀 그대로 그리고, 정비·판 하나짜리 전투·정찰 판·보스 필드는 `soloSide`를 틀의 오른쪽 판 자리에 넣은 전장으로 그린다(`render/app/view.js soloSideStage`, `render/app.js showStage`·`soloShown`): 칸은 `sub_01`의 것, 오른쪽 판의 장치·캐릭터는 빠지고, 적 미리보기는 그 바닥에 선다(`config.enemy_place_rect` = `pen` — 자리 고르기는 `pen.js` 그대로라 틀의 자리에서 6행 아래·5열 오른쪽). 적 대기 바닥이 정비 카메라에도 걸리므로 미리보기 적은 정비 화면에서도 보이고(`penShown`), 그 구역은 판과 함께 짓는다(`boardArea`).
  - 적 보기 카메라: 공식도 단추로 카메라를 적 쪽으로 옮긴다(관리자 확인 2026-12-05). 단추는 그대로 두고 카메라가 적 대기 바닥을 따라간다 — 레벨의 `enemy_camera_param`을 적 대기 칸이 옮겨진 만큼 옮긴 값(`projection.js presetCamera`의 `pen`). [추정·화면: 규정 레벨은 지난 시즌의 `enemy_camera_param`을 그대로 싣고 있고 이 시즌의 카메라 설정값은 프리팹에 없어, 공식 적 보기 화면과 나란히 맞추지 않음]
  - 전투의 적은 전처럼 자기 판 오른쪽 입구((9,10)·(12,10))에서 나온다 — 적 대기 바닥의 문((9,12)·(12,12)) 바로 옆이다.
  - 시험: `test/render/solo-side.test.js`(자료·바꿔 넣은 전장·미리보기 자리·구역·카메라), `test/render/board3d-official.test.js` 「a scene with two sides…」·「extracted 规程 scenes」. **화면은 안 봄**. 재발 방지: `test/render/solo-side.test.js`
- 시험: `test/render/board3d-official.test.js` 「clip_rect…」·「규정 (act3autochess) board」·「extracted 规程 scenes」.

## 배치 낙하 (2026-10-07)
- 관리자 제보(공식 화면 캡처 프레임 시트·Start 클립 조사, 비공개 조사 기록). 낙하는 코드가 아니라 각 모델의 Spine `Start` 클립이다(143명 중 103명: 몸 높이 0.6–7배 위에서, 착지 중앙값 0.2초, 가속·튐 없음,
  `OnStart` 이벤트 = 착지). 나머지 40명(赤刃明霄陈·蕾缪安 등)은 자기 등장 동작.
- 원본도 배치 때 `Start`를 틀었지만 가려졌다: 0.25초 투명도 페이드, 전투 시작처럼 모델이 로드되기 전에 'deploy'가 오면 `Start`를 건너뜀(그냥 Idle로
  서 있음), 새 모델 0.2초 크로스페이드, impostor 슬롯이 서 있는 자세 크기, `fx.deploy` 민트 기둥·링·입자.
- 고친 것(아군 + Spine 모델이 있는 유닛만, `UnitView.onDeploy`가 true를 돌려줌 → `bornOfficial`): 페이드 없음, 기둥 없음, 로드 전 배치는 로드되면 그만큼
  지난 시점부터 `Start` 재생(크로스페이드 없이), 클리핑 없는 모델은 낙하 중 impostor를 쓰지 않음(클리핑 모델은 위로 7배 넓힌 슬롯), 첫 0.1초 RGB×0.6
  [추정: 캡처 첫 프레임이 어둡다(≤66ms) — 근거는 캡처뿐. 예전에 든 클라 `_disableBornTweenColor`는 적(`Enemy`)·적 소환 노드에만 있는 필드라 오퍼 근거가 못 된다
  (공식 클라 2026-10-10: `Character`에는 born 색 트윈 필드가 없고 `_showDeadTweenColor`·`_useRealBornTimeFromAnim`만; `Consts.CHARACTER_BORN_TIME` = 1초)]. 정비 단계: 보드 배치·벤치 도착(구매·반환)·보드→벤치 복귀 모두 낙하, 목표 칸으로
  미끄러지지 않고 그 자리에서. 보드→보드 이동·맞바꾸기·제 칸에서 방향 바꾸기·제자리 정예화도 새 칸에서 낙하(2026-11-28, 공식 클라: 끈 더미는 처음 칸으로 돌아가고 서버 상태가 오면 `MainGameInPrepare._UpdateDummyOnTile`이 칸·방향·기물 id가 다른 기물의 더미를 새로 만든다 — `audio.md` 「합성 정예의 배치음」; 예전에는 미끄러졌고, 캡처에서 높은 낙하가 안 보인 것은 카메라 이동 중이라 불확실했다). 손 안에서 칸만 옮기기(맞바꾸기·임시 칸에서 손으로 포함)도 새 칸에서 낙하(관리자 결정 2026-11-28 「공식처럼」, 공식 클라는 손 칸에도 새 더미 — 같은 곳; 예전에는 미끄러졌다). 적·모델 없는 마름모는 원본 그대로.
- 확인: Chrome 디버그 아레나(재시작 직후 연속 캡처) — 텍사스가 타일 위에서 떨어짐, 품질 high·low 모두. 원본은 같은 자리에 민트 기둥 + 이미 선 모델. 단위 테스트 `test/render/local-deploy-drop.test.js`.
- 라운드 시작 (2026-10-07 후속): 실제 솔로 판 1라운드를 재 보니(autoplay, CDP 스크린캐스트,
  UnitView 훅 로그) 전투 시작 때 'deploy'가 온 뒤 모델이 0.17–0.31초 늦게 들어왔고(뷰마다 SpineActor를 새로 만듦), 클립을 그만큼 따라잡아 대부분 이미
  착지한 채 나타났다(낙하 안 보임). → 모델이 없을 때 배치되면 링(방향 표시)·그림자만 먼저, 몸·마름모·바는 감춘 채 최소 `BORN_LEAD_S` 0.1초 + 모델이
  들어올 때까지 기다렸다가 `Start`를 처음부터(1초 안에 안 오면 예전처럼 마름모). 모델이 이미 보이는 배치(정비 배치·재배치)는 바로 떨어진다.
  다시 잰 결과: 그림자 0.09초, 몸 0.23–0.41초(클립 0.02–0.07초 지점부터) — 공식 캡처(링 → 약 0.1초 뒤 몸)보다 링이 먼저 보이는 시간이 모델 준비만큼
  길다. 공식 캡처의 0.1초도 실제로는 배너 뒤·화면 밖의 낙하 앞부분일 수 있다(링 → 착지 170ms ≈ 클립 착지 시간).
- 전투 시작 낙하 (관리자 제보 2026-10-08): 여기서는 재현 안 됨 — 솔로·협동 봇 3, 1·2라운드, 품질 high·low, 1280×720·1920×1080에서
  모두 몸이 클립 0.01초 지점부터 보이고 프레임에 낙하가 찍힘. 낙하를 삼킬 수 있는 길을 막음 [추정: 관리자 화면의 원인]: 긴 프레임(전투 전환)이 기다림(`_bornWait`, 한 프레임 최대
  0.25초)을 다 쓰거나 `Start`를 건너뛰지 않게 낙하 중에는 한 프레임 최대 1/30초(`DEPLOY_MAX_STEP_S`), 화면 밖에 있던 시간(`_offDt`)도 낙하 중에는 더하지 않음.
  단위 테스트 「a long frame (the battle switch) …」(수정 전 실패 확인).
- 처음 나타날 때 검은 실루엣인 오퍼레이터(아스카론·赤刃明霄陈 등)는 `Start` 클립 자체의 슬롯 색이 검정 → 원래 색이다(0초 0.0, 0.3초 0.78) — 공식 등장 연출.
- 작전 시작 낙하가 한 명씩 (관리자 제보 2026-10-08: 낙하는 보이지만 공식보다 빠름; 관리자 결정 2026-10-08: 화면만):
  공식 플레이 녹화(비공개 녹화, 30fps 실시간 — 전투 카운트다운이 정확히 30프레임마다 바뀜)의 전투 시작에서
  오퍼레이터는 **차례로** 내려온다: 링이 나타나는 프레임 204·207·211·215·219·222·…·230 = **약 0.12초 간격**, 9명에 약 0.9초, 한 명의 낙하는
  약 0.17–0.2초. 우리는 모두 같은 순간에 배치되고 `Start`가 전투 배속으로 정확히 2배(실제 판 계측:
  6.25ms 프레임마다 클립 0.0125초) → 낙하 전체가 약 0.1초에 끝났다. 클립 배속 자체는 공식 望(검은 실루엣 → 색 0.69–0.83초)으로 재면 약 1.6배지만
  녹화에 같은 프레임이 최대 4장 반복돼(게임 끊김) 1.3–2.0배까지 범위가 넓어 판정 못 함 → **2배 그대로**.
  고친 것: `render/app.js` 전투 'deploy'가 전투 시계 1초 안(`OPENING_DROP_GT`)의 아군(정탐 보드·장치 제외)에 차례 번호(`openingDrops`)를 매기고,
  `units.js onDeploy({ order })`가 번호 × `BORN_STAGGER_S` 0.12초 동안 링·그림자·몸·바를 모두 숨겼다가(`_bornHold`, 긴 프레임은 한 번에 최대 0.25초)
  보통 낙하를 시작한다. 배치 효과음도 같은 간격으로 미룬다(행동출발은 위수협약에서 나오지 않음 — `audio.md` 「오퍼레이터 음성」)(`audio.js OPENING_DEPLOY_STAGGER_MS`; 필드의 첫 deploy부터
  0.4초 안, 첫 전투 이벤트 atk·dmg·heal·die·leak 전까지 — 한 번에 들어오는 따라잡기 묶음의 나중 소환은 미루지 않음; 새 필드면 남은 차례 취소).
  시뮬레이션은 그대로라 숨어 있는 동안(최대 약 1초) 유닛이 이미 행동할 수 있다 — 시뮬레이션 차례 배치는 별도 항목. 차례 = 시뮬레이션의 배치 순서
  [추정: 공식 순서는 놓은 순서도 왼쪽→오른쪽도 아닌 것으로 보였다]. 확인: 실제 솔로 판 COMBAT:2에서
  말 4개의 몸이 배치 후 +96/+114/+233/+353ms, 차례 낙하가 프레임에 찍힘. 단위 `test/render/local-deploy-drop.test.js` 「one by one」,
  `test/local-patch-audio.test.js` 「opening deployment sounds one by one」.
  **2026-10-10 저녁: 화면 차례는 뺐다** — 시뮬레이션이 공식대로 0.2게임초마다 한 개씩 배치한다(`sim.md` 「작전 시작 차례 배치」, 관리자 결정
  2026-10-10). 그대로 두면 지연이 두 번 걸리므로 `openingDrops`·`OPENING_DROP_GT`·`BORN_STAGGER_S`·`_bornHold`를 지우고, 'deploy' 이벤트마다 그 말이
  바로 떨어진다(`units.js onDeploy()`). 녹화의 약 0.12초(실시간) 간격은 공식 클라의 0.2게임초와 맞는다 — 전투 배속 `GAME_SPEED` 2라 0.2게임초 = 0.1실시간초(오디오 담당 확인). 배치
  효과음·部署 대사의 시점은 `audio.md`(오디오 담당).
  착지 이펙트(2026-10-11, 공식 클라 확인): 'deploy'마다 공식 배치 이펙트(프리팹 `_startEffect`, 없으면 `common_char_birth_01`·토큰 `common_call_start_01`)를
  그 말 위에 튼다 — `fx.md` 「입력 대상·루프 타격·클립별 이펙트·배치 이펙트」 ⑤. 낙하 중이면 말을 따라간다 [추정: 공식은 착지 자리].
- 알려진 차이: 착지 전에 시뮬레이션이 이미 공격하는 것(텍사스가 공중에서 첫 공격 — 공식은 `CHARACTER_BORN_TIME` 동안 못 하는 듯 [추정], 시뮬레이션
  변경이라 따로 — 위 차례 배치도 시뮬레이션에서 하면 같이), 배치 효과음 시점(캡처에 소리 없음).

## 유닛 모델 크기 (2026-10-08, 관리자 제공 공식 PC 캡처)
- 근거(클라이언트 EN): 오퍼레이터 전투 스킨 `chararts/<char>.ab defaultskin.prefab` FaceSwitcher 스케일 0.27 × SkeletonDataAsset 0.01(호시구마·첸 등
  확인), 적도 같은 0.27 표준(아래 「적」), 타일 = Unity 1단위. 캐릭터 프리팹 `Graphic`이 X축 −30°로 기울어 30° 카메라(`projection.js OFFICIAL`)를 정면으로
  보므로 화면에서 스켈레톤 1단위 = 발 위치의 타일당 px × 0.0027. 원본은 `UNIT.modelScale` 1/320(≈ 16 % 큼) → **0.0027**(`style.js`),
  머리 높이 `UNIT.headroom` 1.18 → 1.02(같은 비율; 이펙트 head/body 앵커·숫자 위치가 따라감).
- 적(2026-12-14, 공식 클라에서 확인): 그림 크기는 프리팹 뿌리 아래 스켈레톤 렌더러까지의 Transform 크기 곱(Graphic × FaceSwitcher × Spine, 부호 있음)을
  `tools/local-extract/enemy_bindings.py`가 프리팹마다 `skeletons`로 싣고 `tools/build-data.mjs enemyModelSize`가 `enemies.json` `modelScale`(|sx| ÷ 0.27)·
  `modelScaleY`(sy ÷ |sx|, 帝国炮火先兆者 둘)·`mirrorX`(sx < 0, 木制瑞印)로 낸다. 전에는 손 표 `MODEL_SCALES`·`MODEL_STRETCH_Y`·`MIRRORED_PREFABS`(2026-10-01
  스윕)였고 그 뒤에 들어온 적 29개가 0.27로 그려졌다(예 `enemy_1064_snsbr` 0.24, `enemy_1104_lfkght` 0.28, 다수 0.25). 렌더러가 켜진 것만 셈(모두 꺼져 있으면
  전부 — `enemy_1183_mlasrt`), 크기가 다른 스켈레톤이 둘 이상이거나 표에 행이 없으면 build-data가 멈춘다. [화면 미확인]
  재발 방지: 원인 제거 — build-data가 추출 표 `skeletons`를 읽음(손 표 삭제).
- 소환물(2026-12-16, 공식 클라에서 확인): 프리팹(`pkgrps/btl_pfb_tokens_*.ab`)마다 스켈레톤 틀의 크기가 달라 적처럼 기록의 `modelScale`(틀 크기 ÷ 0.27)로 그린다 —
  `tools/build-data.mjs tokenModelSize`가 `tools/assets/local-char-points.json`의 피격 점(`hit`) 틀 크기 `sc`(없으면 0.27; 피격 점은 얼굴 스위처 아래 스켈레톤
  옆이나 한쪽 애니메이터 자신에 있어 그 틀이 곧 스켈레톤의 틀 — 소환물 프리팹 43개 모두 `model_place.py`의 노드 `scale`과 같음)에서 `tokens.json`·`backups.json`
  `tokens`에 싣는다: 医疗探机·诅咒娃娃·`token_10008_cqbw_box` 0.4, 香槟炸弹·실버애쉬 더 레인프로스트(`char_1055_svash2`) 독수리 셋·`token_10029_slent2_protrb` 0.25,
  나머지 0.27. 틀이 고르지 않거나 두 얼굴이 다르면 build-data가 멈춘다. 炎佑는 적 기록의 `modelScale`을 옮긴다. 전에는 손 표 `units.js TOKEN_MODEL_K`(2026-10-08)가
  `places.json`이 없을 때만 쓰였고 그 표 밖의 둘(`cqbw_box`·`slent2_protrb`)은 그때 0.27로 그려졌다. 오퍼레이터의 크기는 `places.json` 노드 배율(아래 절)대로.
  재발 방지: 원인 제거 — build-data가 추출 표를 읽음(손 표 삭제); `test/render/model-place.test.js`.
- 화면 대조(타일 폭 대비 키, 머리 끝~발): 琳琅诗怀雅 공식(공식 PC 캡처, 공격 중) 1.14 · 수정 전 1.24 · 수정 후 1.08;
  赤刃明霄陈 S3 공식 녹화 1.07 · 수정 전 아레나 1.35 · 수정 후 ≈ 1.17(계산). 자세가 달라 ±8 % 오차 [추정] — 판단은 클라이언트 수치로 했다.
  공식 이펙트(월드 단위)는 바뀌지 않으므로 모델 대비 이펙트 크기도 공식에 가까워진다(첸 S3 용 머리가 몸에 가리던 것).
- 확인: Chrome 디버그 아레나(m03)·game-mock 정비 화면 캡처, `unitview.test.js` 머리 높이 기대값 1.02.

## 모델 위치값·그림자 — 望 놓은 棋子 (2026-10-22, 관리자 결정 2026-10-17 「바둑돌 먼저, 다음에 오퍼레이터·토큰 전부」)
- 계기: 관리자 확인 2026-10-22 「이펙트 작업 뒤 재능(跟子) 바둑돌이 낮아진 것 같다」. 跟子는 바뀌지 않았다 — 같은 추출 프리팹을 1.4.9·10-22 이펙트
  커밋 전·지금의 재생기로 돌려도 공(`wang_passive_01_buff`의 `qizi (1)`)은 칸 점(+0–0.04칸 흔들림), 그림자 `andi`는 화면 0.155칸 아래로 같고,
  다시 뽑은 추출물도 위치값은 같다(`face.hold`만 더해짐). 낮아 보인 것은 놓은 棋子와 나란히 볼 때다: 놓은 棋子는 공이 칸 점 위 0.18칸에 떠 있었다.
- 근거(EN 클라 토큰 프리팹 `pkgrps/btl_pfb_tokens_4.ab` `token_10064_wang_stone1`): 모델 `Graphic/DefaultSkin/FaceSwitcher` 위치 (0, −0.16, −0.1)·
  배율 0.27, 그림자 `Others/Shadow/Sprite` 위치 (0, −0.17, 0)·배율 0.12(`sprite_shadow` 507×162 px, 100 px = 1단위 → 판 위 0.608 × 0.194칸, 알파 0.5).
  `Graphic`은 X축 −30°(「캐릭터 그림의 기울기」, fx.md)라 FaceSwitcher 값은 기운 판 기준이고, `Others`는 안 기울어 판 위 값이다. 왕 본인
  (`chararts/char_2027_wang.ab`)과 같은 묶음의 다른 토큰·장치도 같은 값이다. 우리 렌더러는 어느 유닛에도 이 위치값을 안 쓰고(모델 뿌리 = 유닛 점),
  그림자는 모든 유닛 폭 0.95칸(보스 1.6)이었다 — upstream 첫 코드부터의 값, 공식 근거 없음.
- 공식 캡처(비공개 조사 기록 2026-10-07, 바둑돌 둘): 공 중심이 칸 중심 근처, 그림자 진한 폭 0.55–0.59칸·세로/가로 약 0.25 — 위 값으로 계산한 모습과 맞다.
- 적용: `fxpoints.js` 표(처음엔 바둑돌 하나, 2026-10-23부터 `STANDARD_PLACE`·`modelPlace` — 아래 절)·`modelOffset`(−30° 기울기를 풀어 판 위 열·행·높이로:
  (0, −0.16, −0.1) → 카메라 쪽 0.189행, 0.007 위). `units.js`가 몸을 그 자리에(`modelDY`·`modelDZ`, `MODEL_SHIFT`의 `modelDX`와 같은 길), 그림자를
  프리팹 자리·크기로(가로 0.608칸, 세로는 판 위 0.194칸을 카메라로 투영 — 화면 비율 약 0.28) 그린다. 跟子가 품질 낮음에서 모델로 돌아와도 같은 키라 같이 맞는다.
  바둑돌 이펙트의 공(`fxgame.js ballAt`: 활성 이펙트·연결선 끝)은 옮긴 모델 뿌리에서 `STONE_BALL` 0.18칸 위 — 하드코딩 0.18을 바꾸지 않고 뿌리를 옮겼다.
- 화면: 기운 판 안의 −0.16은 화면에서도 0.16칸이고, 카메라 쪽 −0.1은 원근 시차를 더해 모델이 가까운 줄 약 0.21칸 ~ 먼 줄 0.15칸 내려간다(같은 공식 카메라라
  공식도 같다). 그래서 공은 칸 점 ±0.05칸 — 跟子의 `qizi (1)`과 같은 높이다. 덤: 바둑돌 활성 이펙트 `token_wang_01_buff`와 탄생 `token_wang_birth_01_buff`는
  클라에서 `_spawnLocation` 5(GROUND_CENTER, 엔티티 땅 점)인데 공식 캡처에선 공을 감쌌다 — 공이 땅 점에 있으니 둘 다 맞았던 것이다.
- 그대로 둔 것: 유닛 점 기준인 선택 영역(`bounds`)·충전 표시·HUD(바둑돌은 HP 바 없음), 발·땅 이펙트(FOOT·GROUND_CENTER는 `Graphic`·엔티티 점이라 맞음).
  다른 오퍼레이터·토큰은 다음 절(「오퍼레이터·토큰 전부」).
- 확인: `test/render/model-place.test.js`(프리팹 값, −30° 변환, 바둑돌 뷰의 몸·그림자 자리·크기와 다른 유닛은 그대로, 공이 칸 점 ±0.05칸),
  `model-shift.test.js`. Windows Chrome 디버그 아레나(望 S1, 자동 棋子, 전·후 서버 나란히): 전 — 놓은 棋子 몸·그림자 0·폭 0.95, 공이 같은 줄 跟子보다 약
  0.18칸 위; 후 — 몸 0.155–0.168칸·그림자 0.138–0.154칸 아래, 그림자 0.61 × 0.16–0.18칸, 같은 줄 두 돌의 공이 같은 높이. [화면 미확인: 실제 판]

## 모델 위치값·그림자 — 오퍼레이터·토큰 전부 (2026-10-23, 위 절의 다음 단계)
- 근거(EN 클라 + EN에 없는 셋은 CN 클라, 오퍼레이터 146(풀·선발·预备) + 소환물 24 전수): 오퍼레이터는 `chararts/<charId>.ab` `DefaultSkin/FaceSwitcher`, 그림자는
  `charpack/<charId>.ab` `Others/Shadow/Sprite`; 토큰은 `pkgrps/btl_pfb_tokens_*.ab` 프리팹의 `Graphic` 아래 스켈레톤 노드(FaceSwitcher·`Spine`)와 같은
  그림자. 대부분 바둑돌과 같은 값 — 모델 (0, −0.16, −0.1)·배율 0.27, 그림자 (0, −0.17)·배율 0.12 — 이고 다른 것은 27(아래 25 + 다음 항목의 CN·적 프리팹 소환물 둘):
  좌우 위치 −0.06(5명)·−0.03(3명)·+0.03(2명), 배율 0.26(3명), 锏 그림자가 발밑 (0, 0); 토큰은 医疗探机·诅咒娃娃 배율 0.4·
  `Graphic` 자체가 0.2 위·그림자 배율 0.06, 沙之碑·迷迭香的战术装备 그림자 (0, −0.2)·세로 0.06, “小自在” 모델 −0.15·그림자 −0.16·0.10,
  香槟炸弹·风雪之眼 배율 0.25, 风雪之眼은 그림자 `Sprite`에 SpriteRenderer가 없어 그림자를 안 그림, 스켈레톤 없는 둘(`EmptyAnimator`:
  `token_10039_ulpia_block`·`token_10058_sbell2_icetgt`)은 노드 (0, −0.2, −0.06)이고 앞의 것은 그림자도 없음. 스킨 루트(`DefaultSkin`)의 자기 위치는 쓰지 않는다
  (阿罗玛 −1.895처럼 저장값이 있어도 게임 화면은 칸에 있음 [ASSUMED: 스킨을 붙일 때 루트를 원점에 둠]).
- 적용: 표준값은 `fxpoints.js STANDARD_PLACE`, 유닛별 값은 로컬 추출 표 `tools/local-extract/model_place.py` → `public/assets/local/fx/places.json`(git 밖,
  배포 서버에도 같은 파일; 관리자 결정 2026-10-22 「클라 전용 추출 표는 공개 저장소에 새로 두지 않음」). `modelPlace`가 키(`diy.charId`·`spine`·`defId`)로
  표를 찾고 없으면 표준값(표가 없는 컴퓨터도). EN 클라에 없는 予愿安洁莉娜·克莱门莎·予愿安洁莉娜의 소환물은 CN 클라에서 읽음(앞 둘은 표준값,
  소환물은 스켈레톤 없는 노드·그림자 없음); 적 프리팹인 “炎佑”는 `battle/enm_pfb_*.ab`에서 — 위치값 (0, −0.2, −0.06)과 배율 0.27이 `Graphic` 자체에
  있고(판 위 값, 비행 적과 같은 꼴) 그림자는 `Shadow/Sprite`. 표가 늦게 오면 뷰가
  다시 읽는다(`placesVersion`). `units.js`가 몸을 그 자리(`faceDX`·`modelDY`·`modelDZ`: 몸만, `modelDX`는 유닛 전체)에, 오퍼레이터는 배율을 노드 배율/0.27(`modelK`;
  소환물은 기록의 `modelScale` — 「유닛 모델 크기」)로, 그림자를 프리팹 자리·크기로 그리고, 그림자 없는 프리팹은 그림자를 끈다. 적은 다음 절(2026-10-24).
- 따라가는 것과 아닌 것(공식 기준):
  - HP 바·HUD는 **유닛 점에 그대로**: 공식 `UIUnitHUD.Attach`가 `hud_unit`을 유닛의 `_uiMountPoint`에 붙이는데 오퍼레이터 프리팹은 비어 있어
    `Unit.OnAwake`가 유닛 자신의 transform으로 채운다(ui.md 「뜨는 높이」) — 모델 노드가 아니다. 그래서 `hud_unit` 중심도 **유닛 점 위 0**
    (`units.js hudAnchor`): 처음(77c99b5a)엔 `HUD_ANCHOR`(점 위 24.5)를 남겨 두었는데, 그 24.5는 모델이 점에 서 있을 때 캡처의 「신발 아래 약 30단위」에
    맞춘 값이라 내려간 모델과 이중 보정이 되어 바가 신발에 붙었다(관리자 제보 2026-10-23, 배포 서버). 공식 PC 캡처(관리자 제공 2026-10-23, 赤刃明霄陈):
    HP 바 225px = 125단위, 신발 밑 → HP 중심 약 29단위; 우리 점 위 0이면 54.5 − 모델 내려감(공식 카메라 약 0.16칸 ≈ 26단위) ≈ 28단위(두 줄인 오퍼레이터의 HP는 51 — `ui.md` 「전투 화면 UI」 ① 「위치」).
    `HUD_ANCHOR`는 모델이 점에 서 있는 유닛(장치)에만 남는다 — 적은 모델 위치값을 그리며 함께 0으로(다음 절, ui.md 「① 아군 바」).
  - 충전 표시는 모델을 따라감: 공식 `_FollowPosition`이 `FaceSwitcher/HeadPoint`를 따르고, 우리 `headPointY`가 `root`(옮긴 몸)에서 잰다.
    좌우 위치(±0.06)는 표식 x에 안 넣었다(머리 점의 x도 안 씀).
  - 모델 점 이펙트(총구·피격·머리·특수 점, `points.json`)는 `root`에서 재므로 따라감. 점 표가 없는 유닛의 몸·머리 높이(`fx/camera.js bodyZ`: 투사체 출발·조준,
    `SPAWN_FRAC`)는 `modelDrop`(모델 발이 유닛 점보다 화면에서 내려간 칸)만큼 내려 모델을 따라감. 0 NONE·바닥(GROUND_CENTER 5·7 = 엔티티 점)
    이펙트는 유닛 점 그대로.
  - **발 이펙트(1 FOOT_POINT)도 모델을 따라감** (2026-10-23, 공식 클라에서 확인 + 공식 녹화): 위치는 `Entity.footMountPoint` = `Unit.get_footPoint`
    → 애니메이터의 `footTransform`이고, 이것이 `CharacterAnimator`·`MultiSpineAnimator`는 활성 얼굴의 `skeleton` 노드, `SingleSpineAnimator`는
    `_skeleton` 노드, `EmptyAnimator`는 자기 노드 — 곧 프리팹 위치값으로 옮겨진 모델 자체다(회전만 `graphicFootTransform` = `Graphic`, fx.md
    「캐릭터 그림의 기울기」). 처음(77c99b5a)엔 FOOT를 `Graphic` 점으로 보아 유닛 점에 두었고, 그래서 '위'(余) S3 버프 `yu_skill3_buff_01`(FOOT,
    붙들림)이 내려간 발보다 약 0.16칸 위에 떠 보였다(관리자 제보 2026-10-23). 공식 녹화(관리자 제공 2026-10-23)는 그 구체가 몸 전체를 감싸고 아래 불꽃
    고리가 신발 높이다. → `fxgame.js followed`의 발 갈래가 몸과 같은 오프셋(`faceDX`·`modelDY`·`modelDZ`)을 더함(이륙·비행 갈래 포함; 적도
    2026-10-24부터 같은 오프셋이라 이 갈래로 따라감 — 다음 절). 확인: `test/render/model-place.test.js`, Windows Chrome 디버그 아레나 '위' S3 「지금 발동」
    전·후(전: 구체 밑으로 발이 나옴, 후: 발까지 감쌈).
    상태 이펙트(`fxstatus.js`)의 높이 0 항목도 프리팹이 FOOT(1)이면 같은 갈래를 탄다(2026-10-24, 관리자 제보): `playStatus`가 0을 유닛 점에 두어
    머드락(泥岩) 재능 층 `mudrok_buff_0N_start`가 '위'와 똑같이 떠 보였다. 같은 경로였던 것: 니어 더 래디언트 나이트 S2 층, 엑시아 더 뉴 커버넌트·
    실버애쉬 더 레인프로스트 배리어, 아군 은신, 둔화·냉동 같은 공용 상태(오퍼레이터에 걸릴 때). 바닥 프리팹(5, `common_levitate_01`)은 유닛 점 그대로.
  - 그대로 둔 것: 툴팁 사각형(`bounds`), 바둑돌 이펙트의 공 올림(`STONE_BALL` — 땅 점으로 둘지는 화면 비교 뒤).
- 확인: `test/render/model-place.test.js`(표준값·−30° 변환·`Graphic` 올림, 표 항목·키 순서·그림자 없음, 오퍼레이터·토큰 몸·그림자 자리, HUD는 유닛 점,
  표가 늦게 와도 다시 읽음, `bodyZ`가 모델을 따라감), `feedback3-shot-height`·`model-shift`. Windows Chrome 디버그 아레나: 薄绿(char_388_mint) 몸 0.068칸 왼쪽·
  0.161칸 아래, 그림자 0.148칸 아래·0.61 × 0.17칸; 赫默의 医疗探机 몸 0.081칸 아래(0.2 올림 − 0.16)·그림자 0.31칸·배율 ×1.48; 발이 칸 앞쪽 끝·HP 바가 바로 밑으로
  공식 PC 캡처(관리자 제공 2026-10-07, 8라운드)와 같은 모양. [화면 미확인: 실제 판에서 공식 캡처와 나란히 — 오퍼레이터 발·HP 바·그림자, 风雪之眼 그림자 없음]

## 모델 위치값·그림자 — 적 전부 (2026-10-24, 위 절의 다음 단계)
- 근거(EN 클라 `battle/enm_pfb_*.ab`, `data/enemies.json`의 249 프리팹(`spine`) 전수): 적 프리팹은 자리와 크기를 **`Graphic` 자체**에 둔다 — `Graphic`은
  X −30°로 기울었고 그 위치는 루트 기준(안 기울어짐, 판 위 값), 그 아래 `FaceSwitcher`·`Spine`은 모두 위치 0·배율 1이다. 그림자는 `Shadow/Sprite`
  (몇은 `Others/Shadow/Sprite`, 부모의 위치·배율을 더하고 곱함). 값: `Graphic` 위치 (0, −0.2, −0.06) 184 · (0, −0.2016, 0) 25 · (0, −0.2, 0) 17 ·
  0 11(비행 적 전부) · 크게 내려선 장식 적(铜矛头·铁灯盘 등 −0.33 넷, 青铜镜·茶器 등 −0.45 넷) · 源石虫 무리 셋 x +0.01; 그림자 배율 0.12가 가장 많고
  0.14 · 0.10 · 0.16–0.2, 장식 적 0.05, 비행 적 0.06(先兆者 둘 0.15)·자리 (0, 0), 扎罗 0.3 × 0.2, “越长尘” 0.3 × 0.14. `Graphic` 없는 刺胄之弹
  (`enemy_9016_acstmr`)은 루트의 `EmptyAnimator`가 (0, −0.2, −0.06)이고 그림자가 없다. 비행 적의 `Shadow`는 루트에서 1.2 아래 — 그림자가 땅에
  있다는 뜻이라 높이는 안 쓰고 지금처럼 밑 칸 위에 눕힌다(`shadowZ`).
- 적용: 표준값 `fxpoints.js ENEMY_PLACE`(걷는 적·비행 적 둘), 적마다의 값은 오퍼레이터와 같은 로컬 추출 표 `model_place.py` → `places.json`
  (프리팹 이름이 키; 표가 없으면 표준값). `units.js`가 몸을 `Graphic` 위치(`modelOffset`의 `graphic` — 안 기울여 판 위 열·행·높이)에, 그림자를
  프리팹 자리·크기로 그린다(예전 폭 0.95칸, 보스 1.6칸 — 근거 없던 값). 크기는 그대로 `enemies.json modelScale`(같은 `Graphic` 배율에서 나온 값;
  표의 `scale`은 안 씀 — 木制瑞印의 음수 x는 `mirrorX`). 화면에서 걷는 적은 약 0.15칸, 장식 적(−0.45)은 약 0.37칸 내려선다.
- 따라가는 것: 앞 절과 같다 — HUD는 유닛 점(`hudAnchor` 0: 공식 적 프리팹도 `_uiMountPoint`가 비어 유닛 transform — 몸에 둔 두 적, 스카이브레이크 탄산음료·스카이베일 토스트기는 몸 원점: 기록 `uiPoint`, ui.md 「뜨는 높이」), 발 이펙트
  (`fxgame.js followed` 발 갈래), 점 표 없는 몸·머리 높이(`modelDrop`). 거대 보스 패널(enemies.json `giantBoss`의 칸 오프셋, 프리팹 `_bossHudOffset`)과
  `MODEL_SHIFT`(유닛 전체)는 유닛 점 기준이라 그대로.
- 확인: `test/render/model-place.test.js`(표준값·표 항목·그림자 없음, 적 몸·그림자 자리, HUD 점, `modelScale` 유지), `local-extract.test.js`
  (`shadow_of`), `local-patch-hud.test.js`(적 바가 점 아래 55.3단위). Windows Chrome 디버그 아레나 전·후(텍사스 옆 샌드백): 源石虫 몸 0.145칸·그림자
  0.148칸 아래·폭 0.51칸, HP 바가 텍사스 바와 같은 높이(점 아래 0.40칸, 전에는 0.23칸); 妖怪 그림자 0.28칸(전 0.95); 扎罗 그림자 1.53 × 0.28칸;
  青铜镜 몸 0.37칸 아래·그림자 0.26칸. [화면 미확인: 실제 판에서 공식 캡처와 나란히 — 적 발·HP 바·그림자]

## 끝난 유닛의 그림자 (2026-12-09)
- 증상: 제시카 더 리버레이티드(선발 `char_1034_jesca2`)의 기동 방패(`token_10032_jesca2_jckshd`)가 퇴장하고 0.9초 뒤에도 그 칸에 그림자만 남았다.
  시험 스크립트가 `battle.retreat`를 직접 부른 탓이 아니다: 방패 키트도 수명이 끝나면 같은 호출(`reason: 'expired'`)로 내보낸다. 원인은 뷰 —
  방패의 `Die` 클립(1초)이 0.33초 만에 모든 슬롯 알파를 0으로 내리는데, 그림자는 몸의 알파를 따라 `Die` 클립 + 사라짐 꼬리 0.55초 동안 남았다.
- 공식(클라에서 확인): `Unit.OnFinish`가 유닛이 끝나는 순간(죽음·퇴각·만료·도달, `Die` 클립을 틀기 전) 그림자(`ShadowController`의 GameObject)를
  끈다. 프리팹이 `_hideShadowOnRecycle`을 켜면 대신 회수 때(`Unit.OnRecycle`) 끄는데, 이 값을 켠 프리팹은 없다(EN 클라 오퍼레이터 214·소환물 40·적 318
  전수, 2026-12-09). `Character`·`Enemy`의 `OnFinish`는 모두 `Unit.OnFinish`를 부른다. 방패의 퇴장은 `jesca2_jckshd_t[suicide]`의
  `Withdraw`(`_switchToDeadState`)라 죽음 상태로 `Die` 클립을 튼다.
- 그래서 `units.js`는 살아 있지 않은 유닛의 그림자를 그 프레임부터 그리지 않는다(`shadowKept`). 예외 둘: 쓰러져 재배치를 기다리는 몸(`setDown`)과
  `stands` 형태(체리 3호의 전술 포인트 자세)는 그림자를 그대로 둔다 — 앞의 것은 공식에서 새로 만든 더미라 제 그림자가
  켜져 있다(아래 「쓰러진 오퍼레이터의 몸」).
- 재발 방지: `test/render/dead-shadow.test.js`(끝난 방패·도달한 적·쓰러진 몸·재배치), `stands-form.test.js`(자세의 그림자).

## 쓰러진 오퍼레이터의 몸 (2026-12-10, 공식 클라에서 확인)
- 공식: 전투 중 오퍼레이터 기물이 끝나면 그 자리에서 회수되고 같은 카드로 새로 만든 더미가 선다(`AutoChessBattleUtil.DestroyEntityToDummy` →
  `AutoChessDummyManager.CreateDeadLikeDummy`). 더미는 제 첫 모드라 쓰러질 때의 형태·스킬 모드의 `Die` 짝은 나오지 않는다. `_FadeDeadDummy`가
  `Stun` 클립이 있으면 그것을, 없으면 `Die`를 1배로 틀고, 그 클립 길이의 앞 절반은 그대로, 뒤 절반에 몸 색을
  ×1 → ×0.5로 내린다. 알파와 그림자는 안 건드린다. 더미가 떠날 때(`FinishDummy` → `FinishWithNoReason`)는 흐려지지 않고 몸과 그림자가 곧바로 사라진다.
- 그래서: `SpineActor.fall`, `units.js _actorDie`·`downTint`·`fallClipDur`. 전에는 `Die`(또는 형태·스킬의 짝)에 처음부터 회색 0.71·알파 0.92였고,
  떠날 때 0.55초 흐려졌다. 시빌라이트 에테르나(`char_4134_cetsyr`)는 `Stun`으로 누워 빈 `Die`를 쓰지 않는다(`holdBody`는 지움).
- `Stun_Begin`은 앞에 나오지 않는다: 그것은 스킨 믹스 표(`_mixSettings`)가 `Idle`·스킬 클립에서 `Stun`으로 갈 때 끼우는 클립인데, 새 더미는 자세를 처음으로 돌린
  `Default` 클립에서(`SpineAnimator.ResetSkeletonToDefaultPose`; 전투 중 놓인 더미는 `Born`·`Idle`을 틀지 않는다) 곧바로 `Stun`을 튼다. 스카디 더 커럽팅 하트·
  시빌라이트 에테르나의 `Stun`은 그대로 반복(`loop` 1).
- 어느 면으로 눕는지: `CharacterAnimator.PlayAnimationInternal`은 지금 면의 스켈레톤에 그 클립이 없으면 반대 면으로 돌려(`FaceToFront`·`FaceToBack`, 강제) 튼다. 클립은
  키 표에 `Stun`이 있으면 `Stun`, 없으면 `Die`다. 위를 보는 오퍼레이터는 뒷모습에 그 클립이 있으면 뒷모습 그대로 — W(`char_113_cqbw`, `Stun`)와 `Die`가 있는 리·민트·
  무에나·토가와 사키코·파인콘·예비 오퍼레이터 - 디펜더 —, 나머지는 모두 앞모습으로 눕는다(`units.js _wantsBack`; 스킨 272개도 같은 규칙으로 어긋남 없음).
- [추정·엔진: 색이 내려가는 곡선 — DOTween 기본 OutQuad] [화면 미확인]
- 재발 방지: `test/render/dead-dummy.test.js`, `feedback2-doll.test.js`, `stun-fall.test.js`.

## 로컬 추출 Spine 페이지의 알파 — bleed 페이지 (2026-10-23, upstream PR #668의 증상)
- 계기: upstream PR #668(「추출 페이지를 straight alpha로, atlas에 `pma` 안 씀」)이 반투명 가장자리가 칙칙하다고 보고. 우리 추출(`extract.py`)도
  8모델에서 같은 증상이었으나 원인과 고칠 곳이 PR과 다르다.
- 근거(EN 클라): 추출하는 토큰·적 모델 머티리얼은 모두 셰이더 `Torappu/Spine/Skeleton-AlphaSplit (Z-Distorted)`(블렌드 One, OneMinusSrcAlpha → 출력은
  premultiplied). 이 셰이더는 키워드 `_USEBLEED_ON`(머티리얼 `_UseBleed 1`)일 때만 RGB에 A를 곱하고, 없으면 텍스처 RGB를 그대로 낸다. 즉
  `_USEBLEED_ON` 페이지 = straight(투명 텍셀에 색이 번져 있음), 나머지(`[alpha]` 분리 페이지) = 이미 premultiplied. 예전 판정에 쓰던
  `_StraightAlphaInput`은 이 셰이더의 속성이 아니라(남은 직렬화 값, 늘 0이거나 없음) 아무것도 가르지 못했다.
- 증상: straight 페이지도 분리 페이지처럼 `min(RGB, A)`로 잘라, 어두운 채널은 그대로 두고 밝은 채널만 A로 잘린 반투명 가장자리가 밝고 회색이었다
  (风雪之眼 파란 가장자리가 회색·약 4배 밝음, 战术锚点 반투명 평균 오차 54).
- 적용: `extract.py material_straight` — `_USEBLEED_ON`(유효 키워드 목록·문자열) 또는 `_UseBleed 1`이면 straight → 페이지 RGB × A. 모든 페이지가
  premultiplied + `pma: true`로 남아 atlas·메타데이터 형식은 그대로다. 다시 뽑은 것: 그 8모델 — 魂灵之影 `token_10035_wisdel_wward`·防护单元
  `token_10041_cathy_catsld`·风雪之眼 3종 `token_10057_svash2_eagle1–3`·棋子 `token_10064_wang_stone1`·战术锚点 `token_10068_kalts2_mtship`·
  `trap_185_vtlntw`(페이지만 바뀌고 skel·atlas·manifest는 같음). 분리 페이지 둘(香槟炸弹·`trap_039_dstnta`)과 적 원석충은 바이트까지 같다.
- PR #668을 그대로 받지 않은 까닭: 분리 페이지는 이미 premultiplied라 `pma`를 빼면 업로드 때 한 번 더 곱해져 가장자리가 어두워진다(원석충·香槟炸弹이
  틀어짐). PR의 「알파를 두 번 곱한다」는 설명은 이때 우리 코드에 맞지 않는다고 봤으나, 게임의 로더 경로에서는 `pma: true` 페이지도 두 번
  곱해지고 있었다(2026-11-01, 다음 절 「로더」).
- 그대로 둔 것: 분리 페이지의 `min` 클램프(클라는 RGB > A를 그대로 더해 발광처럼 보임; 원석충 0.6 % 픽셀, 최대 63 차이) — 압축 번짐인지 의도된
  발광인지 모름 [ASSUMED].
- 확인: `test/local-extract.test.js`(`material_straight`, `merge_alpha` straight 곱하기), 다시 뽑은 페이지의 반투명 픽셀 중 RGB = A(잘린 흔적)
  风雪之眼 66 → 1.9 %·战术锚点 90 → 2.7 %, 香槟炸弹 2.8 % 그대로. [화면 미확인: 风雪之眼·战术锚点 가장자리가 회색 테 없이 원래 색, 원석충은 그대로]

## 오퍼레이터·소환물 Spine 페이지의 알파 (2026-11-01, 관리자 제보 「스즈란·수르트 얼굴 눈 주변에 외곽선이 보인다」)
- 증상: 스즈란(`char_358_lisa`)·수르트(`char_350_surtr`)의 눈 둘레에 어두운 고리. 두 모델은 흰자(`F_Face_Default_l`·`m`) 위에 구멍 뚫린
  피부 조각 메시(`F_Face_Default_h`·`i`)를 덮어 눈 모양을 만드는데, 그 조각의 반투명 가장자리가 어둡게 그려졌다.
- 원인: 웹에서 받는 오퍼레이터·소환물 모델(atlas에 `pma` 줄 없음)을 모두 straight로 읽었다(`tools/assets/plan.mjs` `pma: false`). 페이지는 두 종류다 — 앞 절의
  셰이더 규칙 그대로 `_UseBleed` 페이지는 straight(투명 텍셀에 색이 번져 있음), 나머지(`[alpha]` 분리 페이지를 합친 것)는 이미 premultiplied(A가 0인
  곳은 검정, 반투명 가장자리는 RGB ≤ A). premultiplied 페이지를 straight로 올리면 업로드 때 A를 한 번 더 곱해 반투명 가장자리가 A²로 어두워진다.
  흰자 위에 놓인 피부색 가장자리라 이 두 모델에서 눈에 띄었을 뿐, 같은 종류의 페이지를 쓰는 모델 전부가 그랬다.
- 판정(페이지 픽셀): 오퍼레이터 295쪽 중 170쪽이 premultiplied(색 있는 투명 텍셀 ≤ 0.5 %, A보다 밝은 반투명 텍셀 ≤ 5.5 % — 엑시아 `char_103_angel`의 빛),
  125쪽이 straight(색 있는 투명 텍셀 ≥ 9.8 %). 한 모델 안에서 두 종류가 섞인 것은 없다. 소환물은 8모델이 premultiplied(메딕프로브 `token_10000_silent_healrb`·저주인형·종이 인형·늑대 무리 등). `tools/assets/spine.mjs premultipliedPage`가 경계
  2 %·10 %로 가르고, premultiplied 페이지만 atlas에 `pma: true`를 붙인다(pixi-spine이 `ALPHA_MODES.PMA`로 올림). manifest `pma`는 모든 페이지가
  `pma: true`인지.
- 로더(같은 날, 관리자 재제보 「로컬 디버그 아레나와 인게임에서 이전과 똑같다」): atlas의 `pma: true`만으로는 게임에서 아무것도 바뀌지 않았다.
  게임은 모델을 `PIXI.Assets.load(skel)`로 올리고(`public/js/assets.js loadSpineData`), pixi-spine의 atlas 파서가 페이지를 PIXI 로더에 맡기는데,
  PIXI 이미지 로더(`loadTextures`)는 모든 페이지를 옵션 없는 `createImageBitmap`으로 디코드한다 — 브라우저가 이때 A를 곱하고, WebGL은
  ImageBitmap에 언팩 플래그를 쓰지 않는다. 그래서 `ALPHA_MODES.PMA`는 블렌드만 바꾸고, premultiplied 페이지는 그대로 두 번 곱해졌다. 이는 적
  (모든 적 페이지가 premultiplied: 243쪽)과 클라에서 뽑은 모델에도 처음부터 그랬다. 고침: `loadSpineData`가 manifest `pma` 모델을 pixi-spine
  `imageMetadata`에 표시해 올리고, 그 표시가 붙은 페이지는 전용 로드 파서(`PMA_PAGE_PARSER`, `loadTextures`보다 앞)가 `ImageBitmapResource`
  (`alphaMode` PMA → `premultiplyAlpha: 'none'`)로 있는 그대로 디코드한다. 한 atlas 안에서 페이지 종류가 섞인 것은 없어(309개 atlas) 모델 단위 표시로 충분하다.
- 확인: `test/assets.test.js`(페이지 판정, 페이지별 `pma`, 디스크의 모든 오퍼레이터·소환물 atlas가 픽셀 판정과 같은지), `test/render/assets.test.js`
  (`pma` 모델의 로드 인자, 파서 한 번 등록·고르는 조건·`alphaMode`). 얼굴 메시를 CPU로 그려 비교 — A를 두 번 곱하면 두 모델 모두 눈 둘레에 어두운
  고리, 한 번이면 없음. Windows Chrome(GPU): 게임 로더(`loadSpineData`)로 그린 얼굴이 고치기 전에는 straight로 읽은 그림과 같고(최대 차 1–3/255),
  고친 뒤에는 `pma: true`를 지킨 그림과 같다(최대 차 1). 게임 로더 고치기 전·후(Idle 첫 프레임): 스즈란 1223픽셀·수르트 285·W(`enemy_1504_cqbw`)
  1520이 8 넘게 다름(눈·볼 둘레 어두운 선이 사라짐), 원석충은 1픽셀. `RENDER_E2E` `eyemask.browser.test.js`(에이야퍄들라 더 크비트 아스카, `pma`
  모델을 실제 서버 페이지에서) 통과. 관리자가 디버그 아레나와 실제 판에서 스즈란·수르트 눈 둘레를 확인(2026-11-01, 다음 절까지 적용한 뒤).
  [화면 미확인: 실제 판에서 적과 다른 오퍼레이터·소환물의 반투명 가장자리]

## 오퍼레이터 전투 텍스처는 로컬 클라이언트 것 (2026-11-01, 관리자 재제보 「파이어폭스로 보는데 여전히 똑같다」 → 관리자 결정 「클라이언트 텍스처로 바꾼다」)
- 증상: 앞 절의 로더 수정 뒤에도 스즈란·수르트 눈 둘레에 옅은 외곽선이 남았다 — 어두운 고리는 사라졌지만, 눈 모양을 만드는 피부 조각
  (`F_Face_Default_h`·`i`) 테두리를 따라 밝은 선과 점.
- 원인: 웹 오퍼레이터 모델(fexli/ArknightsResource)의 페이지는 클라이언트 텍스처를 따로 다시 압축한 사본이라, 반투명 가장자리의 색·알파가
  클라와 어긋난다(스즈란 앞면: 반투명 텍셀 중 RGB > A + 12가 웹 78 / 클라 11, 피부 조각 가장자리 알파가 클라 86에 웹 107처럼 최대 ~80 차이).
  공식 클라에서 확인: 스즈란의 전투 머티리얼은 `_UseAlphaTex 1`·`_UseBleed 0`(색 텍스처 + `[alpha]` 텍스처, 이미 premultiplied), 셰이더는
  RGB × 정점색, A는 `[alpha]`에서 — 다시 곱하지 않고 알파 컷오프도 없다(`discard`는 `_UseDither`일 때의 화면 디더뿐). 즉 앞 절 수정 뒤 우리 그리기는
  공식과 같고, 차이는 데이터뿐이다. 같은 얼굴을 클라 텍스처로 그리면 외곽선이 없다(Windows Firefox, 8배·1.2배). 웹 페이지의 RGB를 A로
  깎아 봐도(`min(RGB, A)`) 점만 줄고 선은 남았다. skel은 클라와 바이트까지 같고 atlas는 우리가 붙이는 머리 줄만 다르다.
- 적용: 페이지만 클라 것으로 — `tools/local-extract/extract.py OP_PAGE_SUB`가 `data/assets.json` chars의 웹 모델마다 전투 번들
  (`chararts/<charId>.ab` `defaultskin.prefab`의 Front·Back 렌더러, 방향이 없는 모델은 `Spine` 하나)에서 페이지를 적 모델처럼 합쳐(premultiplied)
  `public/assets/local/spine/op/<charId>/<side>/`에 웹 atlas의 페이지 이름으로 쓴다 — 두 atlas의 페이지·영역이 같고 크기가 맞을 때만.
  `assets.js spineEntry`(`localPagesEntry`)는 웹 skel·atlas를 그대로 쓰고 페이지만 그것으로(`pages`, 전용 로드 파서가 premultiplied로 디코드), 한
  페이지가 안 오면 그 페이지만 웹 것으로. 첫 추출(EN 클라): 149명 중 145명·289쪽·32.8 MB(웹 42.0 MB). 탈룰라(`char_4247_oxi`)·토스카
  (`char_4244_tocka`)·`char_1015_aglna2`·`char_4231_clemnt`는 EN 클라에 전투 번들이 없어 웹 페이지 그대로였다.
- CN 클라에서 (2026-11-10): EN에 전투 번들이 없는 넷은 CN 클라의 `chararts/<charId>.ab`에서 같은 방법으로 뽑는다(`--game`을 CN의 번들 폴더로,
  `--only spine/op/<charId>`) — 토스카·안젤리나 더 멜로우 위시·클레멘티아는 기본 설치본(`StreamingAssets`), 레이지 아이언하이드(`char_618_acrbot`, 규정 숨김
  기물)는 핫업데이트본에만 있어 그것으로, 올가(`char_4245_alga`, 규정 기물)는 핫업데이트본으로. 탈룰라는 핫업데이트본(11-08) 앞면 atlas의 영역이 웹 것과 달라(웹 모델은 그 전 판) 앞뒤 모두 기본 설치본에서 —
  웹 skel에 맞는 페이지여야 하므로 영역이 같은 판을 쓴다. 여섯 모두 앞뒤 페이지가 맞음. 레이지 아이언하이드의 `chararts` 번들에는 전투 모델만 있고 일러스트
  (`<charId>_1`·`_2`)가 없어(공식 클라에서 확인) 카드 그림은 웹 초상 그대로.
- 소재 경로: 클라 페이지는 로컬 추출물이라 늘 이 서버가 내준다(배포 때 `deploy.sh`가 복사). 같은 날 함께 고친 다운로드 기록(fetch-assets가 디스크에
  있던 파일의 원천을 기록하지 않아 GitHub 소재 대부분도 이 서버가 내주던 것)은 docs/ASSETS.md(유지되는 파일의 기록) 참고.
- 확인: `test/render/assets.test.js`(`localPagesEntry`, 로컬 페이지·실패 시 웹 페이지 종류별 디코드), `test/local-extract.test.js`(`atlas_regions`·
  `atlas_page_sizes`·작업 목록, 이 컴퓨터의 추출물이 웹 모델 페이지와 이름·개수가 같은지). Windows Firefox 디버그 아레나(직접 띄운 서버): 스즈란·수르트
  페이지가 `/assets/local/spine/op/…`에서 전용 파서로 올라오고, 스즈란 눈·볼 둘레 선이 고치기 전 코드보다 사라짐. 관리자가 디버그 아레나와
  실제 판에서 스즈란·수르트 눈 둘레의 선이 모두 사라진 것을 확인(2026-11-01). [화면 미확인: 실제 판에서 다른 오퍼레이터의 얼굴·반투명 가장자리]

## 적 경로 미리보기 (2026-10-10, 관리자 결정 「공식 卫戍协议에서는 라운드 작전이 시작될 때 적 경로가 실제로 표시됐다」 → 공식대로)
- 공식(EN 공식 클라 — 레벨 데이터 액션이 아니라 SPAWN 액션의 플래그):
  - `Scheduler._DealAction`: SPAWN 액션에 `autoPreviewRoute`(ActionData)가 있으면 PREVIEW_CURSOR(ActionType 1) 액션을 새로 만들어
    같은 경로(`routeIndex`, `useExtraRoute` = 분기에서 왔는지)에 건다 — 시각 = SPAWN 시각(조각 preDelay + 액션 preDelay − 적 `delayToBorn`, 0 미만이면 0)
    − 3초(`PREVIEW_CURSOR_PRE_DELAY`), `count` 2 · `interval` 0.3초(`PREVIEW_CURSOR_COUNT`·`_INTERVAL`) → 아이템 하나 = 커서 하나.
  - 조각의 액션 큐는 시각순 정렬(`_DealFragment` MoveNext, `LegacySort`)되고 `DefaultWaveHandler.ExecuteActionQueue`(MoveNext)가
    「지금까지 지난 시각보다 늦으면 그만큼 기다렸다가」 실행 → 0 이하인 커서는 전투 시작에 바로(두 커서가 겹침).
  - 실행: `Scheduler._DoPreviewCursor`(MoveNext, 커서를 만들고 바로 끝남 — 큐를 막지 않음) → `BattleController.CreatePreviewCursor`:
    경로의 이동 방식으로 `BattleFactory.CreatePreviewCursor`(WalkPreviewCursor/FlyPreviewCursor 프리팹) → `PreviewCursor.Spawn` → 이벤트 `ON_PREVIEW_CURSOR_SPAWND`(24).
    커서는 한 번 달리고 끝(프리팹 `_times` 1) — 반복 없음.
  - 卫戍协议: 라운드 액션은 서버가 보낸 적 목록으로 클라가 만든다(`AutoChessLevelEnemyManager.GenerateSelfBattleEnemyData`,
    `_GenerateActionFromEnemyInfo`, 보스전 `GenerateBossBattleEnemyData`, 联防 `GenerateHelpBattleEnemyData`):
    적 한 마리 = 액션 하나(count 1), 레벨 액션(같은 actionIndex)마다 **처음 만든 액션만** 원래 액션의 `autoPreviewRoute`를 복사 → 표시된 레벨 액션마다
    미리보기 한 번, 그 액션의 첫 유닛 3초 전. 플래그가 있는 레벨: 일반 라운드 `act1autochess_01·03–07·h01–h06`(액션 1–4개), `tr01`, 联防 2인 `escaped_multi`(7개);
    `02`, 1인 `escaped_single`, 보스·숨겨진 핵심 템플릿(h07·h08, act2)은 없음 → 그 전투에는 커서가 없다. 웨이브 액션 종류는 51개 레벨 모두 SPAWN뿐이라
    PREVIEW_CURSOR 액션·`ROUTE_SHOWN_INTERVAL`(1.2초, 다른 모드 `GameCityModeConsts`)은 卫戍协议과 무관.
  - 핫픽스: en_US·zh_CN `DefinedFix.lua`에 `Scheduler`·`AutoChessLevelEnemyManager`·`BattleController.CreatePreviewCursor` 없음
    (zh_CN `SchedulerHotfixer.lua`는 목록에 없는 꺼진 패치, DIALOG만).
- 우리: `tools/build-data.mjs`가 `autoPreviewRoute`를 `data/waves.json spawns[i].previewRoute`로 옮기고, 스폰 명세는 레벨 액션을 `actionIndex`로 가리킨다
  (`server/match/waves.js` — 현상금 유닛도 붙는 액션의 번호). `server/sim/routePreview.js routePreviewPlan(battle, spec)`: 표시된 액션마다 가장 이른 유닛의
  시각 t·경로로 커서 `max(0, t − 3)`·`max(0, t − 2.7)`, 선은 그 경로를 이 전투의 격자에서 적이 걷는 길(`ai.js planLeg`와 같은 흐름장 사슬, 비행은 체크포인트 직선).
  전투 상태를 읽기만 해서(흐름장은 격자 버전별 캐시·순수) 결정성·golden은 그대로 — 서버·프로토콜 변경 없음. 브라우저 `battle/runner.js`가 전투를 만든 직후
  (첫 스텝 전) 한 번 계산해 m.field `routeCursors`로 넘기고 `render/fxroute.js createBattleCursors`가 전투 시계(게임 시간 — 배속이 커서도 빠르게)로 각 커서를
  한 번 달린다(속도 8칸/초, 높이 0.3/1.2, 끝나면 트레일이 사라짐). 중간에 들어온 화면(관전·다시 그린 화면)은 이미 끝난 커서를 건너뛰고 달리는 중인 것은 그 자리부터.
- 커서가 생길 때마다 `onSpawn` → `'routePreview'` → `screens/game.js`(자기가 낀 필드일 때만) → `voice.js voiceForRoutePreview`. 클라는 이때 행동개시를 말하지만
  카드 목록(CARD_LIST)이 켜져 있을 때만이고 위수협약은 그것을 끄므로 나오지 않는다(2026-10-10 `6f88741e`) — `audio.md` 「오퍼레이터 음성」.
- [추정] 남김: ① 플레이스홀더가 다른 이동 방식이라 유닛이 하나도 안 나오는 표시된 액션은 미리보기도 없음(클라가 그 액션을 안 만듦 — 클라 쪽 미리보기 계산
  `_DoReplaceLevelDataClient`가 같은 LevelData의 isValid를 끄는 경우까지는 안 봄). ② 적 `delayToBorn`(프리팹 `_delayToBorn`, 0이 아닌 적 5종)은
  우리 스폰 시각에 없으므로 커서도 SPAWN 시각 기준. ③ DISAPPEAR/APPEAR가 있는 경로에서 커서가 어떻게 가는지(보스 경로뿐이라 卫戍协议 일반 라운드엔 없음) —
  선을 거기서 끊는다. ④ 전투의 0초 = 공식 웨이브·조각 시작(둘 다 preDelay 0).
- 확인: `test/match/route-preview.test.js` — 데이터 표시, 커서 시각, 실제 매치 경로(4라운드 `act1autochess_04`: 액션 3 → 0·0.3초, 액션 0 → 9·9.3초)에서 적의 매 틱
  위치가 미리보기 선에서 0.02칸 안, 계획을 읽은 전투와 안 읽은 전투가 매 틱 같음; 联防 1인/2인; 브라우저 커서(한 번씩, 늦게 들어온 화면).
  [실제 판 이상 없음 2026-10-28]

## 보스 경로 미리보기 (2026-10-08, 관리자 제보 → 관리자 요청 「실제 루트를 알 수 없으니 준비기간에 경로를 표시」)
- 2026-10-15부터 **캐주얼 규칙 모드에서만**(관리자 결정, `ui.md` 「규칙 모드 — 클래식·캐주얼」): 클래식 판은 서버가 리더 항목에 `paths`를 싣지 않는다(`server/match/match/views.js nextEnemiesFor`).
- 조사(공식 데이터): 걷는 보스는 가상적: 총(boss_2·9)과 루시안(boss_5)뿐(나머지는 自缚). 경로는 보스 레벨 파일의 체크포인트뿐이고
  (`level_act1autochess_h07_02`·`h08_02` route 6/0, `act2autochess_h07_05` route 8: 출발 (4,10) → 순찰 (3,9) → (2,3) → (5,9), 2인 복제본 (3,11) → (2,17) → (5,11);
  루시안은 같은 세 점 ×5 사이에 MOVE (5,9)), **전장마다 같다**. 칸 사이 길은 그 판 전장의 보스 구역 지형(울타리·벽·늪·상자·토석·나무…) 위에서 클라이언트
  길찾기가 계산한다 — 맵별 경로 표는 클라이언트 표·레벨 파일·PRTS(「卫戍协议：盟约/战场一览」은 전장 그림뿐) 어디에도 없다. 순찰 반복 규칙(PATROL_MOVE)은
  2026-11-20 공식 클라에서 확인(`PatrolMoveCheckpoint.NextCursor` — `sim.md` 「적이 걷는 법」 순찰 체크포인트): 총은 세 지점을 끝없이, 루시안은 첫 세 지점만 돈다
  (한 바퀴 = 아래 경로 계산의 「가는 길 + 순찰 한 바퀴」와 같음). 원본 커뮤니티 제보 29번(`docs/history/0.2.0.md` §25.18.9)은 걸을 수 있는 칸·순서만 확인했다.
- 경로: `server/match/bossPath.js` — 조작원 없이 그 필드의 지도자 출현만 넣은 헤드리스 보스전을 돌려(2인 필드는 분기 `boss_battle_multi_player`의 복제본도)
  매 틱 위치를 기록, 첫 체크포인트에 두 번째 도착하면 끝(가는 길 + 순찰 한 바퀴 — 루시안도 공식대로 첫 바퀴만 돈다). Douglas–Peucker 0.02칸. 10초 동안 출발점을 못 벗어나면
  걷지 않는 보스로 보고 제외. 전장 × 템플릿 × 인원 × 장치 덮어쓰기로 캐시(64개). 매치의 전투 팩토리(`Match.newBattle`)가 아니라 시뮬 `Battle`을 직접 만든다
  (테스트가 가짜 전투를 넣고 개수를 센다). `nextEnemiesFor`가 보스 항목에 `paths`(복제본마다 [[row, col], …], 필드 좌표)를 붙인다 — 2인이면 두 사람 모두 두 경로.
  계산 비용: 루시안 2인 필드 ≈ 50 ms(처음 한 번), 55판 전부 0.6초.
- 표시: `render/fxroute.js` — 공식 경로 미리보기 커서(일반 스테이지에서 적 출현 전 경로를 달리는 표시; 메타데이터 `CreatePreviewCursor`·`ShowRoutePreviewCursor`,
  프리팹 `WalkPreviewCursor`·`FlyPreviewCursor` = EN `battle/[pack]common.ab`, `fx_extract.py --bundle route_cursor --pack 'battle/[pack]common.ab' --match 'PreviewCursor$'`).
  컨트롤러 값 `_moveSpeed` 8칸/초, `_height` 0.3(지상)/1.2(공중), `_times` 1, `_delayToRecycle` 0.5초. 모양은 빨간 리본 트레일(0.25초, 폭 0.4, AlphaBlend 틴트 α 0.178)
  + 가는 가산 트레일(0.5초, 폭 0.1) + 불티(`lizi`); `weiyi` 노드의 파티클은 방출·렌더러가 꺼진 운반 노드(데이터). 보스 구역 준비 카메라에서 지도자가 보일 때만
  경로마다 커서를 달리고, 끝나면 0.5초 + `ROUTE_GAP_S` 1.5초 뒤 다시 — **공식에 없는 관리자 편의 기능**(관리자 말 2026-10-10: 보스 준비 화면의 경로 표시는
  공식이 아니라 관리자가 원한 기능)이라 간격은 우리 값이고 맞출 공식 값이 없다(공식 클라 2026-10-10: `ROUTE_SHOWN_INTERVAL` 1.2는 다른 게임 모드
  `GameCityModeConsts`의 C# 상수, 공식 전투 시작 커서는 위 「적 경로 미리보기」 — 보스 템플릿에는 표시된 액션이 없다). 커서 프리팹·속도·높이만 공식 것.
  행동개시 대사는 붙이지 않는다(관리자 결정 (2026-10-10): 「보스 경로 미리보기에는 행동개시 음성을 넣지 마」 — 공식 대사는 전투 시작 커서에만). 공식 이펙트를 못 쓰면(품질 낮음·미추출·WebP 없음)
  `render/fx.js`의 빨간 입자 꼬리로 같은 길을 달린다. `fxgame.js playFree` = 호출자가 움직이는 점에 붙는 자유 인스턴스(`alive()`로 clear·개수 상한 탈락 확인).
- `fx_extract.py --pack` 버그: 의존 번들 중 같은 이름(`[pack]common.ab`)이 있으면 마지막 것을 본 번들로 잡아 루트 0개 → 이름이 맞는 **첫** 파일.
- 경로 지도: `node tools/boss-route-map.mjs` → `.cache/boss-routes-<날짜>/index.html`(인자로 바꿀 수 있음; 전장 11개 × 총(최종 공세·숨겨진 핵심)·루시안, 2인 두 복제본,
  보스 구역 타일·장치). 1인 템플릿 경로 = 2인 왼쪽 복제본(33/33). 인게임 영상과 대조할 때 쓴다.
- 확인(2026-10-08, Chrome, 실제 서버 + 보스 라운드를 2라운드로 당긴 테스트 서버(`SP_START_ROUND`), 전장 #01·루시안): 준비 화면에서 `WalkPreviewCursor`가 약 4.9초마다
  재생되고 경로(상자를 피해 5행으로 돌아 (2,3)까지, 다시 (5,9) → (3,9))를 달림. 공식 리본은 옅고 빨라 한눈에 잘 안 띈다(데이터대로) — 대체 입자 꼬리가 더 잘 보임.
  **관리자 결정 2026-10-08: 공식 그대로**(고정 경로선 추가·속도/진하기 조절 안 함).
  미확인: 인게임 경로 대조(영상). 숨겨진 핵심의 '총을 부수는 리드'(부속, 순찰 경로)는 **표시하지 않는다 — 보스 경로만(관리자 결정 2026-10-08)**.

## upstream 0.2.1·0.2.2 이식 — 렌더 (2026-10-09)

upstream v0.2.0 이후 렌더 수정(비공개 비교 기록). 근거는 upstream 커밋이고
(재현·측정은 upstream 몫), 우리 코드의 같은 줄을 읽어 같은 버그를 확인했다. 우리 규칙과 맞물리는 것만 적는다.
- 눈꺼풀(`e4006998` ← `1e78648a`), 비행 적 고도(`4bae8cc6` ← `14df10a5`, 적 비행체는 늘 z 0 위 `FLY_HOVER`, 그림자만 아래 칸 높이 — 그림자 쪽은 upstream도 [ASSUMED]),
  가상적: 골극(적) 폼(`2f9a8b6d` ← `bfef34ff`), impostor 갱신 순번(`9ee0096d` ← `bc11c0d6`), 쉐라그(맹약) 寒风 눈보라(`187f1dee` ← `7c56335c`)는 그대로.
  쉐라그 寒风은 절차 이펙트지만 장치에 공식 이펙트가 없어 `fx.md` 「공용(절차) 이펙트 제거」(공식 번들 있는 오퍼레이터만 절차 대체 금지)과 충돌하지 않는다. 노시스(오퍼레이터) S3의 자기 냉기(`id` 있음)는 가벼운 그대로.
- 늦게 본 공격의 와인드업(`24651207` ← `6326dd4d`, 중범죄수 철구): upstream 조건 `per`는 우리에게 로컬 strike 스킬 클립(머드락 S2 `Skill_1`, sim.md
  「스킬 클립·스킬 모드 번호 교정」)도 포함하므로 `this.clipPerAttack &&`로 좁혔다 — 적만 전체 클립, strike 스킬 클립은 타격 프레임부터(`test/local-patch-skill-clips.test.js`).
- 샴페인 폭탄(스와이어 디 엘리건트 위트의 소환물) HP 바 숨김(`c5672804` ← `dd23572b`, **관리자 결정 2026-10-09**): PRTS 香槟炸弹 备注
  「即使自身生命值未满，模型下方也不会显示生命值槽」. `shared/trap-tokens.js NO_HP_TOKENS`에 한 줄 — HP 바만 숨기고 피해·치유는 그대로
  (2026-12-16부터 손 표가 아니라 프리팹 `_alwaysHideHp`를 읽은 기록의 `hideHp` — 「규정 새 적 모델」 모델 없는 유닛).
  upstream의 무적 `5f98baec`은 2026-10-11에 받았다가 2026-12-11에 걷었다(`sim.md` 「upstream 0.2.3 이식」 — 무적이 아니라 분류 TRAP_OR_ITEM이라 아무것도 안 닿는다).
- 드래그 중 놓을 수 있는 칸에 서기(`18c6fa79` ← `9405aae6`, **관리자 결정 2026-10-09**): 끄는 오퍼레이터는 놓을 수 있는 칸(보드·대기석) 위에서는 그 칸에
  서고(`render/drag.js dragStandTile` → `boardWorld`, 드롭 트윈과 같은 점), 그 밖(놓을 수 없는 칸·상점 띠)에서는 포인터 아래 `DRAG_HOLD_TILES`.
  근거는 upstream 주인의 공식 녹화(2026-10-09, upstream PR #403 제보). 픽·강조·`tileHover`·방향 선택·드롭은 여전히 포인터 칸.
  끄는 기물은 불투명이고 원래 자리에 회색·외곽선 그림이 남는다(ui.md 「배치 UI」, 2026-11-16 — 전의 반투명 `GHOST_ALPHA`는 뺐다). 아이템 판은 늘 포인터 위.
- 위 항목들은 [실제 판 이상 없음 2026-10-28].

### sim 수정에 기대는 렌더 수정
근거는 upstream 커밋(재현·측정은 upstream 몫).
- 공격 후딜 서 있기(`511b9db6` ← `8a64edc9`, PR #381): 스냅샷 `stand`·`standCut`(표시용, golden 그대로), `interp.js`가 후딜 끝까지 위치를 잡고 남은 구간만 보간.
  sim 부분(events.js·ai.js·deploy.js·displacement.js·spawns.js)도 같은 커밋 — `_unbalance`에 `_cutAttackStand` 복귀.
  우리에게 온디(温蒂) 키트가 없어 테스트의 밀어 죽이기는 같은 移动创伤 메커니즘을 테스트 안에 둠.
- 밀림 슬라이드·비행 적 사망·긴 Die(`8f76a2d0` ← `2669b6ab`, `795b5e85` ← `7a33bc7e`) → 슬라이드 시간 = sim 失衡 시간(`f989dc29` ← `cdf2bd5c` 렌더 hunk,
  fx `dur` ÷ `ctx.animRate`; `dur` 없는 옛 녹화만 √D 대체 [ASSUMED]). `syncBattle`의 미리보기는 우리 개시 낙하 카운터(「배치 낙하」) 위에 둠.
- 적 애니메이션(`49247223` ← `76a2db7d`, PR #275): 빠른 적(moveSpeed > 1 [ASSUMED])의 Run 순환, `Stun_1`·`Dizzy_*` 기절 클립, 거대하고 못생긴 것(적)·
  自在(적) 重生의 Revive. **`cast`는 안 받음** — upstream·우리 sim 모두 `cast` 이벤트가 없어 `case 'cast'`·`setSkillSlot`·적 `anims.skills`(numberedSkills)는
  읽는 곳이 없다. `data/assets.json` 오프라인 재생성(적 6 run·3 stun, 그 밖 변화 없음).
- 联防 sceneId 우회 정리(`640ddd93`): 위 「공식 스테이지 3D 씬」의 「联防 화면」.
- 렌더러 타임아웃(`0f6b25b9` ← `030d0a29`, PR #302): `createFieldView({signal})`·`mountFieldView`. 우리 자원 중 빌드 중에 만들어지는
  공식 이펙트 층(`fxGame`)·보스 준비 경로 커서(`routeCursors`)도 중단 정리(`setupCleanup`)에 등록. 보드 아트·3D 보드 대기는 view 객체 뒤로 옮겨졌지만
  여전히 `return` 전이라 호출자(공식 씬 `setStage`, 개시 낙하)가 보는 순서는 같다 [코드 읽기로 확인, 화면 미확인].
- 위 항목들은 [실제 판 이상 없음 2026-10-28]. 브라우저 테스트 `RENDER_E2E=1 test/render/initialization.browser.test.js`·`SP_E2E=1 test/e2e/coop.e2e.mjs`(联防 필드가 경기 맵을 그림)로 확인한다.

## 공격 모션 (2026-10-10, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
근거: 공식 클라 `AbstractAnimatedAbility.UpdatePlaybackSpeed`(재생 속도 = 1 / 클립 배율, 배율 ∈ [0.1, `_maxAnimScale`]) — 규칙과 sim 쪽은 `sim.md` 「일반 공격 타이밍」.
- sim이 휘두름을 시작하는 틱에 `['swing', id, windup, kind]`를 낸다. `render/app.js`가 받으면 `units.js onSwing` → `spine.js swing(windup)`: 공격 클립을
  **첫 프레임부터 한 번** 재생하고, 속도 = 클립의 OnAttack 프레임 ÷ windup(`swingSpeed`, OnAttack이 없는 클립은 클립 끝 ÷ windup) — 곧 공식 1/배율이라 타격
  프레임이 'atk' 이벤트와 같은 때 온다. 그 타격의 'atk'(대상이 여럿이면 여러 개)와 휘두름 중의 다른 공격은 클립을 건드리지 않는다(`_swinging`). 클립이 끝나면 0.1
  게임 초(`SWING_HOLD`) 마지막 프레임을 쥐고 쉬는 상태로 — 상한 1인 클립은 제 속도로 휘두르고 간격의 나머지는 대기(이전: 오퍼레이터는 클립을 간격에 맞춰 0.35×까지
  늘려 반복 재생 — 그레이·레온하르트·와파린·미즈키 등이 느린 동작으로 보였다).
- 이전 방식(보간 지연 ≈0.2 게임 초 앞을 보는 'atk' 미리보기 → `windUpPlan`, 전딜을 `MAX_WIND_SPEEDUP` 2.5배속까지 감음)은 'swing'이 없거나 windup이 0인
  공격(클립 모르는 유닛, 강제 공격, 적 치유)에만 남는다 — `app.js windUpAttacks`는 'swing'이 예고한 타격의 'atk'를 미리보기에서 뺀다(`swingStrikes`).
- **'swing' 없는 공격도 공격마다 클립 한 번** (upstream #506, upstream `221e6b8d`의 `render/spine.js` 부분을 손으로 이식, 2026-10-15): 위 'atk' 길
  (`windUp`·`attack`, 모델이 늦게 떠서 'swing'을 못 받은 때·늦어 버려진 'swing'도 여기로)에서 오퍼레이터 클립이 마지막 공격 뒤에도 간격 ×1.4(최소 0.45초)
  동안 반복돼 공격 없는 휘두름이 한 번 더 보였다. 이제 적처럼 공격마다 클립을 한 번만 틀고 끝나면(남은 클립 길이 = `attackUntil`) end 클립·쉬는 상태로.
  오퍼레이터의 리듬 배속(`loopDur / interval`, 0.35–4)과 감아 둔 클립의 타격 프레임 맞추기(re-phase)는 그대로, 반복 재생만 없앴다. 앞 공격의 회복 중에 온
  다음 공격은 새 와인드업·새 클립으로 시작하고, 차례 클립 역할(`alts`)은 감지 않은 공격마다 다음 클립(감은 공격은 `windUp`에서 이미 넘김). 스킬 전용 idle
  (그 idle로 바로)·`clipPerAttack`(적)·`once` 캐스트·strike 스킬 클립 규칙은 그대로.
  - 근거: upstream 관리자의 재현(upstream #506 「공격 뒤 한 번 더 휘두름」). **[ASSUMED]** 공식에서 연속 공격 사이에 대기 자세로 돌아가는지는 공식 녹화로 확인
    필요 — 우리 'swing' 길(위)도 클립이 끝나고 0.1초 뒤 쉬는 상태라 같은 가정이다.
  - 확인: `test/render/feedback2-enemy-attack-clip.test.js`(upstream 판 — 오퍼레이터 한 번·회복 중 다음 공격·프로방스 간격 0.08/1.6/8·실제 Spine 런타임의 묶음
    갱신), `test/render/attack-alts.test.js`(아스카론 'swing' 없는 차례 클립). [실제 판 이상 없음 2026-10-28]
- 'swing'은 `interp.js COSMETIC_EVENTS`(늦으면 버림), `shared/protocol.js EV.SWING`. 칸: `['swing', id, windup, kind, base?, face?, combat?]`(docs/SIM.md).
- 테스트: `test/render/attack-swing.test.js`(가짜 PIXI). [실제 판 이상 없음 2026-10-28]
- **요새 근접·원거리 클립** (관리자 제보 2026-10-10: 号角이 원거리 공격에도 저지 시 모션을 씀): 클라 프리팹 `<id>/Modes/<mode>/Body/Attack/`의
  MeleeAttack·BlockedMeleeAttack·BlockedRangedAttack과 RangedAttack은 다른 클립 — 号角 Default `Attack_A`/`Attack_B`, S2 `Skill_2_A_Loop`/`Skill_2_B_Loop`,
  S3 `Skill_3_A_Loop`/`Skill_3_B_Loop`(아래로 배치하면 S3(D) 모드의 원거리 `Skill_Down_3_Loop` — 아래 「아래 방향」), 灰毫 Default `Attack02`/`Attack01`
  (반대로 저지 중에도 원거리 Attack01이었음). 역할 추출(`anim-roles.mjs`)은 첫 클립 하나만 고르므로 `units.js FORTRESS_CLIPS`([근접, 원거리] 쌍)를
  두고, 'swing'·'atk'의 kind(sim `ai.js`: 저지 중이면 'none')로 `spine.js _loopOf`가 고른다. 시뮬의 타격 시점도 같은 구분을 따른다(2026-11-05, `sim.md` 「일반 공격 타이밍」). 혼 S1도 같은 나눔이다(2026-11-05, 공식 클라에서 확인): 스킬 프리팹 `skchr_horn_1`의 MeleeAttack·BlockedMeleeAttack `Skill_1_A`, `RangedAttackGroup/RangedAttack` `Skill_1_B`(아래를 보면 `Skill_Down_1`).
  테스트 `test/render/fortress-clips.test.js`. [실제 판 이상 없음 2026-10-28]

## 모바일 3D 보드 복구 (2026-10-10, 관리자 제보 「모바일에서 간헐적으로 3D 렌더링이 안 된다」 → 관리자 요청 「진단 정보에 3D 상태를 넣고 1·2번부터」)
- 진단(코드): 한 번의 실패가 그 판(또는 페이지) 끝까지 2D로 남겼다 — ① 판을 띄울 때 GPU 검사(`webgl2Available`)를 한 번만 하고, 실패하면 three.js를
  안 불러 복구 경로가 없었다 ② `loadBoardPack`·`loadThree`·`assets.image()`·`assets.local()`이 실패(null)를 페이지 끝까지 캐시 — 모바일 통신에서
  요청 하나가 끊기면 새로고침 전까지 2D ③ 컨텍스트 소실 복구가 `[1200, 4000, 12000]` 3번 뒤 영구 포기(10초 안에 다시 잃으면 실패로 셈 — 메모리 부족
  으로 잃은 휴대폰은 다시 만들자마자 또 잃기 쉽다). 휴대폰 공통(iPhone만이 아님): 기기 판별 없이 모든 브라우저가 같은 경로.
- 처리: 3D를 띄우는 모든 시도(시작 GPU 검사, three.js·보드 아트 받기, 소실 뒤 재구성)가 한 일정(`render/app/retry3d.js`, `app.js try3d`)을 탄다.
  지연은 그대로 `BOARD3D_RETRY_MS`; 다 쓰면 페이지가 다시 보일 때(`visibilitychange` → `retry3d.wake`) 처음부터 다시 — 다른 앱에 갔다 온 휴대폰이
  그 판 끝까지 2D로 남지 않는다. 숨은 동안 돌아온 시도는 보일 때까지 기다렸다가 첫 지연 뒤에(복귀 직후 GPU가 아직 재시작 중일 수 있음).
  다시 받기: `loadBoard3d(assets, { retry })`(`board3d/load.js`) — 실패한 것만 다시(`loadThree` 다른 URL `?retry=N`, `loadBoardPack`, `assets.image(u,
  { retry: true })`, `assets.local({ retry: true })`); 인자 없는 호출은 실패를 그대로 캐시(없는 그림을 매 프레임 요청하지 않게). 보드 아트가 없는 서버
  (매니페스트에 아틀라스 없음)는 `never` — 재시도 안 함.
- 진단 정보(`diag.js`): `render:` 줄(보기 종류 engine/fallback, 3D 켜짐·꺼짐과 이유, 재시도 대기, 컨텍스트 소실 횟수)과 `render events:` 줄(최근
  12개: `3d on`·`3d failed (이유)`·`3d lost`·`3d waits`·`3d retry`·`simplified view`) — `noteRender`, `renderStatus`(`__SP_VIEW__`).
- 확인: `test/render/board3d-retry.test.js`(일정·다시 받기·진단 줄). Windows Chrome `dev/render-demo.html`(실제 `createFieldView`): 10초 안에
  4번 연달아 잃음 → 3번 재구성 뒤 2D·「waits」 → `visibilitychange` → 3D 복귀; 처음 `TX_autochessi_D` 요청 하나 차단 → 「board art failed to load」 2D
  → 재시도로 3D. `[ASSUMED]` 실제 휴대폰(iOS·Android)에서의 효과는 미확인 — 다음 제보의 진단 정보로 원인(소실·받기 실패·GPU 검사·간이 보기)을 가른다.
- 안 한 것(관리자 결정 대기): 휴대폰 GPU 메모리 상한(무대 텍스처 ~90 MB·품질 기본 high). (`fxgame.js destroy`의 `forceContextLoss`는
  아래 「이펙트 렌더러 정리」에서 넣음.)
- 간이 보기 재시도(upstream 0.2.4 `6bfc0827`, 관리자 결정 2026-10-11): `ui/fieldHost.js`가 12초 시간 초과·엔진 오류로 간이 보기(DOM)에 떨어진 뒤,
  `online`·`visibilitychange`(페이지가 다시 보일 때)에 엔진을 처음부터 다시 띄운다 — 연달아 최대 2번(엔진이 뜨면 횟수 0으로), 오프라인·숨김·
  `?render=fallback`이면 안 함. 위 3D 재시도(`retry3d`)는 **엔진 안에서** 보드만 다시 시도하는 것이라 겹치지 않는다(이쪽은 엔진 자체가 실패했을 때).
  새 엔진은 새 view 객체라 `screens/game.js`가 그 view에서 정비 카메라·전투를 다시 들어간다(`enteredViewRef` — 판을 다시 시작하지 않음: 로컬 전투는
  `battleRunner.reshow()`, 서버 전투·관전은 `g.watch`로 새 메타를 받아 버퍼된 재진입 경로로). 진단 `render events:`에 `engine retry n/2`.
  [화면 미확인] 실제 휴대폰에서 간이 보기 → 복귀.
- 시간 초과 예산·시간 재시도 (2026-10-12, 관리자 제보 「iOS Safari 탭에서 필드가 2D, 홈 화면 앱은 정상」 → 관리자 요청 「1·2번 같이」):
  진단 정보 `render: view fallback`·`simplified view (createFieldView timed out)` — 3D 보드가 아니라 엔진 전체가 12초 경쟁에서 졌다. 원인(코드):
  `createFieldView`의 선택 대기(매니페스트 4초·폰트 1.5초·보드 아트 2.5초·3D 보드 6초 = 14초 + Pixi 받기)가 바깥 12초보다 길어, 빈 캐시에서 3D
  보드가 느리면 멀쩡한 엔진까지 버렸다. Safari 탭만인 이유(추정): iOS 홈 화면 앱은 Safari와 저장소(서비스 워커 캐시)가 따로라 탭 쪽이 빈 캐시.
  처리: ① `fieldHost.js`가 `deadline`(epoch ms)을 넘기고 `createFieldView`의 선택 대기는 모두 `capWait`(`render/app/host.js`)로 마감 500 ms
  전까지로 줄인다 — 늦은 보드 아트·3D 보드는 엔진이 뜬 뒤 붙는다 ② 간이 보기로 떨어진 뒤 페이지가 보이는 중이면 5초 뒤(`FALLBACK_RETRY_MS`)
  엔진을 다시 띄운다(연달아 2번 한도를 같이 씀; 진단 `engine retry n/2 timer|online|visibilitychange`).
  확인: `test/render/mount-deadline.test.js`, `test/ui/fieldHost-lifecycle.test.js`; Windows Chrome 하네스(관리자 노트의 mount-deadline.mjs, 서비스
  워커 우회 + 요청 지연): Pixi 6초·보드 아트·three.js 8초 → 11.8초에 엔진, 31초에 3D 붙음(이전 코드라면 6 + 2.5 + 6초 > 12초로 간이 보기);
  첫 Pixi 14초 → 12.2초 간이 보기 → 17.3초 시간 재시도 → 18.1초 엔진 + 3D. [화면 미확인] 실제 iPhone Safari 탭.
- 필드 로딩 단계 시간 (2026-10-12, 관리자 질문 「모바일은 wifi인데도 필드 진입이 느림 — 기기 성능?」 → 관리자 요청 「추가해」): 진단 정보에
  `mount:` 줄(최근 4번) — `diag.js mountTimer`를 `fieldHost`가 만들어 `createFieldView`에 `timing`으로 넘긴다. 단계: `store`·`engine`(모듈
  import)·`pixi`·`manifests`·`fonts`·`setup`·`art`·`3d`(초; 마감으로 끊긴 대기는 `cut`), 결과 `engine`/`fallback`/`cancelled`, `arrived:`(판 그림·
  3D 보드·공식 씬이 도착한 시각, 마운트 시작부터), `net`(그 구간의 Resource Timing: 파일 수·전송 MB·전송 0인 캐시 파일 수). `device:` 줄에
  `home-screen app`(iOS standalone)·`resource worker`(서비스 워커가 페이지를 맡음). 받기 대 디코딩·설정을 가르는 용도 — 측정 기능이지 동작 변경 없음.
  확인: `test/diag.test.js` 3, lifecycle 1; Windows Chrome 하네스에서 slow3d `engine in 11.7 s | … pixi 6.1, … art 2.5 cut, 3d 2.8 cut | arrived: art
  14.6 s, 3d 31.3 s | net 99 files, 3.1 MB`, slowpixi `fallback in 12.2 s | store 0.0, engine 0.2` 다음 줄 `engine in 1.0 s`.

## 필드 진입 미리 받기·늦은 엔진 이어받기 (2026-10-14, 관리자 제보 「모바일에서 인게임 진입 시 3D 불러오기가 2번 실패해 로딩 이미지가 2번 뜬 뒤 3D가 뜸」 → 관리자 결정 「개선안 A–C 모두」)
- 진단 정보·서버 접근 기록(iPhone 홈 화면 앱, Wi‑Fi, 배포 뒤 첫 접속): `simplified view (render engine import timed out)` → 재시도 →
  `simplified view (createFieldView timed out)` → 재시도 → 3D, 첫 시도부터 약 65초. 서버는 모든 파일을 바로 보냈고 같은 시각 다른 접속자는
  정상 — 그 회선이 요청마다 몇 초씩 멈췄다. 회선 탓만이 아니라 구조가 그 느림을 실패로 바꿨다(원인, 코드):
  ① 렌더 엔진·브라우저 전투 시뮬·three.js·Pixi를 경기 화면이 마운트될 때에야 받기 시작했다. 모듈은 앞 모듈이 와야 다음 import가 보여 약
  15단계로 차례차례 요청되고, 회선이 단계마다 0.5–3.5초 멈추자 단계만으로 12초를 넘겼다. index.html의 `rel="prefetch"`(Pixi·three.js)는
  Safari가 무시한다.
  ② 12초를 넘기면 엔진 시도를 버리고 5초 뒤 처음부터 다시 — 그때마다 로딩 화면이 다시 떴다.
  ③ 브라우저 전투 시뮬(`battle/runner.js loadBrowserSim`)이 경기 화면이 이미 받은 데이터 11개(약 350 KB)를 따로 다시 받아 엔진과 회선을
  다퉜다(2차 시도는 이 받기 뒤에 밀린 Pixi 때문에 넘김).
- 처리:
  A. `GET /preload.json`(`server/http/preload.js`): 엔진·시뮬·three.js의 모듈 그래프를 서버가 디스크에서 한 번 따라가 평탄한 목록으로 준다
  (`public/js/` 기준 상대 경로 — `/shared/`는 버전 URL `/b/<tag>/`에서 한 단계 위, 페이지의 import와 같은 URL; 실행 중 경로를 만드는 import는
  `RUNTIME_DIRS`). Pixi 두 클래식 스크립트는 따로. `public/js/preload.js`가 로비 진입 때(방 입장 때도, 페이지당 한 번) 모듈을 모두
  `<link rel="modulepreload">`로 한꺼번에 요청하고(받고 파싱만, 실행은 안 함), 그것을 모르는 브라우저와 Pixi는 `fetch`로 HTTP 캐시만 데운다
  (버전 URL은 immutable). 방 입장 때 미리 받는 데이터에 시뮬 전용 파일(`waves`)도 넣었다.
  B. `ui/fieldHost.js mountFieldView({ late: true })`(경기 화면의 `useFieldView`만): 12초 시간 초과(엔진 오류가 아님)면 간이 보기를 띄우되
  엔진 시도는 계속한다 — 간이 보기는 위 층(`.fh-fallback`), 그동안 엔진의 캔버스·이펙트 층은 숨김(`.fh-late`, `css/screens/game.css`).
  엔진이 오면 새 view로 바꾸고(`screens/game.js`가 새 view로 다시 들어감; 간이 보기는 `SWAP_HOLD_MS` 150 ms 더 위에 있다가 제거) 로딩 화면은
  다시 뜨지 않는다. 엔진이 실패하거나 `LATE_MAX_MS` 60초 안에 오지 않으면 위의 재시도(5초 뒤, 연달아 2번)로. `[ASSUMED]` 60초. 이어받는
  동안은 「간이 보기로 전환」 토스트를 띄우지 않는다. 진단: `render events:`에 `simplified view (…; the engine keeps loading)` → `engine late`,
  `mount:` 줄 `arrived: engine n s`(경쟁에서 진 뒤의 엔진 단계는 단계 시간에 넣지 않음).
  C. `loadBrowserSim`이 데이터를 `data.js` 저장소에서 받아 자기 사본은 `structuredClone` 뒤 얼린다(저장소의 기록은 얼리지 않음). 저장소가
  앞서 포기한 파일만 다시 받는다(`invalidate`).
- 안 한 것: 모듈 묶기(번들러). 빌드 단계, 공유 모듈 한 벌 보장, 브라우저 테스트를 다시 맞춰야 하는 데 비해 효과는 회선이 나쁠 때뿐이고, 그
  단계 대기는 평탄한 목록 미리 받기로 대부분 사라진다(관리자 결정 2026-10-14).
- 확인: `test/preload.test.js`(목록 범위, 모든 항목이 버전·일반 URL 모두에서 200, 링크를 한꺼번에), `test/ui/fieldHost-lifecycle.test.js`
  (늦은 엔진 넘겨받기, 시간 초과된 import 뒤 새 예산, 취소·실패 4종), `test/match/clientCombat-review.test.js`(시뮬이 저장소 사본을 씀, 다시
  요청 0). [화면 미확인] 느린 회선: 로비에서 기다린 뒤 진입 → 바로 엔진; 진입 직후 → 간이 보기 → 엔진(로딩 화면 한 번).

## 공식 스테이지 씬 텍스처 받기 실패 (2026-10-11, 관리자 제보 「일부 유저가 게임 중 3D 렌더링이 제대로 안 된다」)
- 원인(코드): `board3d/official.js loadOfficialScene`이 스테이지마다 이미지 약 21장(텍스처 17 + 라이트맵 4, act1autochess_m01)을 받는데,
  한 장이 실패해도 씬을 성공으로 페이지 끝까지 캐시했고(`assets.image`도 실패를 캐시), 그 재질의 텍스처 자리는 three.js의 빈 텍스처
  (0,0,0,0)를 읽었다 — 불투명 부분은 검게, 알파 테스트·반투명 부분은 사라지고, 라이트맵이 빠지면 구운 조명 없이 그려진다. 컨텍스트 소실 뒤
  보드를 다시 만들어도 같은 캐시라 그대로. 휴대폰 통신에서 요청 하나만 끊겨도 생긴다.
- 처리: `loadOfficialScene(assets, id, { retry, partial })`은 하나라도 빠지면(scene.json·geom.bin·이미지·`scene/devices`) reject하고
  `retry`면 실패한 것만 다시 받는다(받은 이미지는 캐시 그대로). `scene.js _loadOfficial`은 그동안 절차형 보드를 그리고
  `OFFICIAL_RETRY_MS`(2·6·15·30초) 뒤 다시 시도, 마지막 시도는 `partial`(매니페스트에는 있는데 서버에 없는 파일은 영영 안 오므로 예전처럼
  받은 것만으로 그림). 진단 `render events:`에 `3d scene retry`(스테이지·몇 번째·빠진 것).
- 확인: `test/render/board3d-official-retry.test.js`. [실제 판 이상 없음 2026-10-28] 실제 휴대폰에서 요청 차단 → 절차형 보드 → 공식 씬 복귀.
- 관리자 제보의 「2D 판으로 뜬다」는 이 결함이 아니다(이건 3D 보드 안에서 섬 일부가 검게·빠지게 그려짐). 2D 판이 되는 경로는 위
  「모바일 3D 보드 복구」의 GPU 검사(`failIfMajorPerformanceCaveat`: 하드웨어 가속 꺼짐·소프트웨어 GPU면 의도대로 2D)·보드 아트 받기 실패·
  컨텍스트 연속 소실(휴대폰 메모리 — 상한은 보류) — 진단 정보 `render:` 줄로 가른다.

## 이펙트 렌더러 정리 (2026-10-10, 관리자 요청 「측정 후 고치기」)
- 측정(Windows Chrome render-demo, 공속 +0/+100/+200 녹화, WebGL 호출 집계 — 자세한 표는 관리자 노트): 판 끝 `view.destroy()` 뒤 이펙트 컨텍스트 2개가
  끊기지 않고 텍스처를 쥔 채 남았다 — 후반 R13 약 45 MB(156~167장), 보스 135~171 MB(362~461장), 강제 GC 3번에도 그대로(옛 view → fxGame의
  `lib` → THREE.Texture 'dispose' 리스너 → 렌더러 → 컨텍스트). 보드(`scene.js destroy` `forceContextLoss`)·Pixi(`releaseGl` + `loseContext`)는 바로 끊김.
  공격속도는 양을 거의 안 바꿈(텍스처는 프리팹 이름별 캐시, 동시 이펙트 24개 상한).
- 처리: `fxgame.js destroy` — `lib.dispose()`(`fxplayer.js FxLibrary.dispose`: 텍스처·메시 dispose, 캐시 비움; `lib` 자체는 남겨 늦게 끝난 로드가
  오류를 내지 않음), 가림 메시(occluder) geometry·material dispose, 그다음 렌더러 2개 `dispose()` + `forceContextLoss()`. 기기 구분 없음(데스크탑 포함).
- 확인: 같은 측정으로 destroy 직후 이펙트 컨텍스트 2개 모두 lost, 남은 텍스처 0(보스·후반 × 공속 3단계, 페이지 오류 없음). `test/render/board3d-retry.test.js`
  FxLibrary.dispose.

## 이펙트 셰이더 유지 (2026-10-27, 관리자 제보 「전투 중 끊김」, Windows Firefox · GTX 980 · 품질 높음)
- 증상: `?perf=1` 로그에서 평균 fps는 120–160인데 거의 모든 구간에 한 프레임 JS 255–319 ms(`peak js`), 그 몫이 이펙트 층(`fx`). Firefox 프로파일러:
  30초 기록의 100 ms 넘는 멈춤 8번 모두 three.js `onFirstUse`의 `getProgramInfoLog` — 방금 링크한 셰이더 프로그램을 기다림(88–98%).
- 원인: 이펙트는 끝날 때 재질을 dispose하고(`fxplayer.js FxInstance.dispose`), three.js는 마지막 재질이 사라진 프로그램(`WebGLPrograms.releaseProgram`)과
  셰이더 소스 항목(`WebGLShaderCache.remove` — 다음 재질은 새 id를 받아 프로그램 키가 바뀜)을 지운다. 그래서 화면에 이펙트가 없던 순간 다음의 이펙트는
  같은 이펙트 셰이더를 다시 컴파일·링크했다. Chrome은 GPU 프로세스의 프로그램 캐시로 거의 공짜지만 Firefox(ANGLE / D3D11)는 매번 100–300 ms.
- 처리: `fxgame.js ensure` — 변형 목록(`fxplayer.js programVariants`)의 첫 장면(양면 사각형: 빌보드·꼬리·선)을 렌더러 2개가 `compile()`(링크만
  걸어 둠, 기다리지 않음)하고 그 재질들은 버리지 않음(소스 항목 id 유지); `keepPrograms` — 층이 쓴 프로그램마다 사용 횟수를 하나 더해 렌더러가 끝날 때까지 남김.
- 변형: three.js는 재질의 면(`meshSide`: 양면·앞면·뒷면)·스킨 메시(`SkinnedMesh`)·노멀 있는 지오메트리(Rim 셰이더 — `useMeshAttrs`, 정의 `HAS_NORMAL`)마다
  프로그램을 따로 만든다 — 조합은 12개지만 추출된 이펙트가 쓰는 것은 6개(`fxplayer.js PROGRAM_VARIANTS`; 2026-11-16 여섯째 — 테리토리야 범위 구의
  `AlphaBlend(ZWrite)` 림, 양면 + 노멀, 판정 `fxplayer.js meshNormals`): 양면 사각형(197묶음 3,052 프리팹),
  앞면만(21묶음 56 — 적 `pfx_enemy_4·7·11·13·16`, 맵 효과 `pfx_mapeff_7`, 공용 `common_darkdamage_hit` 포함), 뒷면만(9묶음 36), 양면 스킨 메시(6묶음 9:
  글래디아·호시구마·스즈란·미즈키·스카디·스카디 더 커럽팅 하트), Rim 앞면(11묶음 20, 다섯 묶음에 실린 공용 `common_ignite_defense` 포함). 메시 입자도 센 수
  (렌더러 `mode` 4). 처음 쓸 때마다 링크(Chrome 아레나 138–181 ms, 빈 캐시). `test/render/fx-program-variants.test.js`가 추출물 전부를 이 목록과 대조 —
  새 추출에서 다른 조합이 나오면 실패(목록에 더하면 링크 둘 더).
- 준비 단계 미리 링크(`fxgame.js prewarm`, `app.js enterPrepMode`): 층을 준비 단계에서 만들고 나머지 10개(변형 5 × 렌더러 2, 2026-11-16부터)를 0.4 s마다 하나씩 링크
  (`gl.flush()`로 바로 보냄). 전투 중 새 링크 0(Chrome·Firefox; 스킨·Rim·앞면·뒷면 이펙트 각각 확인). **Firefox는 링크 하나가 곧 화면 한 번 멈춤**: WebGL을
  한 스레드에서 처리해 판(Pixi·3D 보드)이 링크를 기다림 — 간격을 둬도 링크당 110–140 ms 프레임, `flush` 없이는 링크가 몰려 540 ms로 뭉침. 그래서 첫 준비
  단계에서 약 3 s 동안 8번 끊김(12개 전부일 때는 9 s 동안 22번) → 배치한 기물·다음 적이 쓰는 변형만 링크하도록 더 좁힐지는 §11 ③. 모두 미리 하면 첫 이펙트가
  그 줄 끝까지 기다림(아레나 로드 1.2 s) — 준비 단계에 둔 까닭.
- 가림 메시도 미리 링크(2026-10-28): 3D 보드의 가림 메시(`fxgame.js makeOccluders`, 깊이만 쓰는 `MeshBasicMaterial`)는 이펙트 셰이더와 다른 프로그램인데
  미리 링크 목록에 없어, 높은 타일·장치 상자가 있는 판에서 층의 첫 이펙트 때(대개 첫 전투, 정예 기물 빛이나 보스 경로 미리보기가 있으면 준비 단계) 렌더러마다
  한 번 링크됐다. 이제 변형 다음 단계 둘(렌더러마다 하나)로 링크(`programs` 12). three.js는 지오메트리에 `position`이 있는지를 프로그램 키에 넣으므로, 만든
  직후의 빈 지오메트리에 자리표시 `position`을 넣어 둔다 — 없으면 미리 링크한 것이 상자가 생긴 뒤 첫 그리기와 키가 달라 한 번 더 링크(측정). 확인: Windows
  Chrome D3D11, 진짜 `createFxLayer`에 높은 타일 하나인 3D 보드 호스트(조사 노트의 `fixcheck.mjs`) — 고치기 전 미리 링크 10 뒤 이펙트 첫 그리기에 새 링크 1,
  고친 뒤 미리 링크 12 뒤 0. 이 링크의 Chrome 비용은 링크당 1–4 ms(이펙트 셰이더 115–138 ms)라 Firefox 끊김도 작을 것으로 보지만 재지 않음 **[화면 미확인]**.
- 스킨 메시 첫 그리기(2026-10-27 고침): 변형을 다 링크해 둬도 스킨 메시 이펙트 첫 그리기가 렌더러마다 한 번 175–188 ms(Firefox; Chrome 144–150)였다.
  원인은 뼈 번호 속성 `skinIndex`가 정수 버퍼(`Uint16BufferAttribute`)인데 three.js 셰이더는 `vec4`(실수)로 읽는 것 — 메시 로더(`FxLibrary.mesh`)가
  `Float32BufferAttribute`로 주자 같은 그리기가 Firefox 11 ms·Chrome 7–8 ms(같은 날 같은 측정으로 되돌려 188 ms 재현). 뼈 번호는 작은 정수라 실수로 정확.
  [추정·엔진: 브라우저 내부라 측정으로 원인 속성만 확정] ANGLE(D3D11)이 정수 입력을 실수로 바꾸는 정점 셰이더를 첫 그리기 때 따로 만드는 것으로 보임 —
  그래서 이펙트 메시 속성은 모두 실수로 둔다(`test/render/fx-program-variants.test.js`가 확인).
- 확인: Windows Chrome·Firefox(puppeteer, 디버그 아레나) `linkProgram` 횟수 — 고치기 전 같은 이펙트를 다시 틀 때마다 +5–10, Firefox 최악 프레임 125–131 ms /
  고친 뒤 +0, 6–13 ms. 실제 판 확인 2026-10-27(관리자 로컬 Firefox 프로파일: 셰이더 대기가 30초에 8번 → 전투 진입 2번(166·157 ms), 그 뒤 없음; 진입 몫은
  준비 단계 미리 링크 전). 미리 링크·5개 변형·실수 뼈 번호 뒤 실제 판(관리자 Firefox 프로파일 89 s, 전투 둘·준비 단계 둘): 셰이더 대기 0, 전투 진입 끊김 없음,
  50 ms 넘는 프레임은 준비 단계로 넘어갈 때 GC 67 ms 하나, 평균 131–151 fps. 스킨 메시 이펙트 실제 판(관리자 Firefox 프로파일 95 s, 스즈란·미즈키·스카디·
  스카디 더 커럽팅 하트, 전투 둘): 스킨 이펙트가 18번 이상 만들어지고 그려졌는데 그 둘레 최악 프레임 6–22 ms, 기록 전체에 50 ms 넘는 프레임 0, 평균
  153–159 fps. 첫 준비 단계(미리 링크 8번)는 두 기록 모두 버퍼 앞부분이 잘려 없음(아레나 측정만).

## 블레이즈 디 이그나이팅 스파크(烛煌) S3 자세 (2026-10-10, 사용자 제보 「S3 켜진 동안 지금의 공격 모션을 계속 유지」)
- 원인: S3 클립 묶음(Skill_3_Begin / Skill_3_Loop / Skill_3_End, 자기 Idle 없음)에서 렌더가 Skill_3_Loop을 공격 클립으로 써서 공격마다 처음부터
  한 번 틀고, 공격 사이(`attackUntil` 뒤)는 기본 Idle로, 클립 끝(`clip.end` = Skill_3_End)도 공격마다 틀었다 — 첫 공격 뒤 S3 자세가 사라짐.
- 공식(클라 charpack `char_1040_blaze2/Modes/S3`): `_replaceAnimPairs` Idle → Skill_3_Loop, 공격 능력 `_animKey ""`(`local-attack-timing.json` S3 anim "",
  wait 0) — S3 동안 Skill_3_Loop이 자세로 계속 돌고 공격은 클립을 바꾸지 않는다.
- 고친 것: `spine.js _stance()`: 스킬이 켜져 있으면 쉬는 클립 = 스킬 루프, 공격 클립 없음
  (swing / windUp / attack이 클립을 안 건드림). 시작 Skill_3_Begin, 끝 Skill_3_End는 그대로. 테스트 `test/render/stance-skill.test.js`. [실제 판 이상 없음 2026-10-28]
- 2026-10-22: 손 목록 `units.js STANCE_SKILLS`는 없어지고 클라 데이터 규칙(아래 「스킬 중 공격 클립」)이 烛煌 S3를 포함한 18개 스킬에 `stance`를 단다.

## 스킬 중 공격 클립 (2026-10-22, upstream `2b461767` `60d182c3` `ad9aa983` `72cb65a6`의 증상 — 우리 방식)
- 증상(가짜 PIXI 실행, upstream 대조 2026-10-21 기록): ① begin/loop/end에 자기 idle 없는 지속 스킬이 공격(치유)마다 Loop → End → Idle로 일어섬
  (프틸롭시스 S2·사리아 S3·인디고 S1/S2 …), ② 클립 하나뿐인 지속 스킬이 공격마다 그 스킬 클립을 틂(블레미샤인 S2 `Skill_2`, 스펙터 디 언체인드 S1
  `Skill_1`, 리드 더 플레임 섀도우 S2 `Skill_2`), ③ 니어 더 래디언트 나이트 S2의 스킬 클립이 이름 추측으로 `Skill_2_Die`(죽는 클립)였음.
- 공식(클라 charpack 직접, 2026-10-22): 스킬이 바꾸는 모드의 공격 능력 `Body/Attack`(또는 `Body/Heal`) `_animKey`(모드의 `_replaceAnimPairs` 적용 뒤,
  `tools/assets/local-attack-timing.json`)를 Default 모드와 비교.
  - 모드 `""` + Default에 키 있음 + 그 아래·옆에 키 가진 능력 없음 → 공격은 클립을 안 틀고 스킬 루프(모드가 Idle을 짝지으면 그 클립)가 자세로 계속:
    프틸롭시스 S2(`Body/Heal`), 사리아 S3, 인디고 S1·S2, 블레이즈 디 이그나이팅 스파크 S3,
    쿠오라 S2, 프라마닉스 S1·S2(모드 S1-2), 어스스피릿 S2, 시 S2, 노시스 S3, 안젤리나 S2·S3, 버블 S2, 로즈몬티스 S3, 파피루스 S2, 필라에 S2,
    르무엔 S3(Idle → Skill_3_Idle). 민트 S2도(모드 `""`, Default는 공격이 없어 비교 불가 — 관리자 확인 2026-10-22 「S2 중에는 공격 클립 재생이 원래 안 됨」,
    키의 `stance`). 산크타 믹사파라토 S3도(관리자 제보 2026-10-22 「공격 받을 때마다 대기모션으로 돌아갔다가 스킬 자세로 돌아옴」:
    반격마다 `Skill_3_Idle`을 공격 클립으로 틀고 `Skill_3_End` → Idle; 모드 Sk3 / Sk3_Zero의 반격 능력은 `Body/Attack`이 아닌
    `Body/S3Attack` / `Body/S3Attack_Zero` `_animKey ""`라 타이밍 표에 없음 — 키의 `stance`). 그레인버즈 S2도 같은 틈(수면 뒤 공격 = 모드 S2의
    `Body/S2`, 투사체 `projectile_chr_grabds_s2`, `_animKey ""` — 공격마다 Skill_2_Loop → Skill_2_End로 빠졌음, 키의 `stance`).
  - 타이밍 표에 `Body/Attack`이 없는 다른 스킬 점검(2026-10-22, 실제 시뮬 이벤트를 가짜 PIXI 액터에 이벤트 순서대로 재생): 스카디 더 커럽팅 하트 S1–3·
    첸 더 던스트릭 S2·왕 S3·비르투오사 S3·산탈라 S2·스즈란 S3·엔텔레키아 S2·시빌라이트 에테르나 S1–3·캐서린 S2·글래디아 S3는 스킬 중 공격 이벤트가 없음
    (공격 중지 스킬이거나 평타 없음), 노시스 S2는 충전형(시전마다 `Skill_2` 한 번), 스와이어 디 엘리건트 위트 S1·S2는 상시 스킬이라 렌더에서 스킬이 안 켜지고
    공격은 평타 `Attack`(클라 모드도 공격 `Attack`). 자세가 깨지는 것은 위 둘뿐.
  - 스와이어 디 엘리건트 위트 S1·S2의 치유·샴페인 폭탄 클립(관리자 요청 2026-10-22): 모드의 `Body/Trigger` 묶음이 Attack 대신 `HealAlly`
    `_animKey "Skill_1"`(동전 치유) / `SpawnToken` `_animKey "Skill_2"`(폭탄 던지기)를 고름 → 키트가 fx 'swire2Heal' `{ signal: 'healAlly', t }`
    / 'swire2Throw' `{ signal: 'spawnToken', t }`을 보내고 평타 역할 `signals`(`SIGNAL_CLIPS`)가 그 클립을 틂.
    치유는 그 공격 차례 전체(관리자 결정 2026-10-22 「공식대로 변경」, 클라 근거·시뮬은 rules/sim.md 「스와이어 디 엘리건트 위트 S1 동전 치유 = 그 공격
    차례」) — fx 'swire2Heal' `{ signal: 'healAlly', t }`로 `Skill_1`을 처음부터 한 번. `signalSwing`은 타격이 지난 스윙의 꼬리를 끊고 들어감(새 스윙처럼; 그 전엔 거절해 평타 직후 던진
    폭탄이 클립 없이 지나감). 테스트 `test/render/swire2-signal-clips.test.js`. [실제 판 이상 없음 2026-10-28]
  - 실버애쉬 더 레인프로스트 S3의 새가 다른 오퍼에게 붙을 때(2026-12-14, 공식 클라에서 확인 — 스킬 프리팹 `skchr_svash2_3` `BirdAura`의 `AnimationEmitBehaviour`):
    그가 IDLE일 때만 `Skill_3_Deploy`를 **속도 1로** 한 번 — 키트가 fx 'svashBird' `{ signal: 'birdAura', own: 1, t: 1.1 }`, S3 역할 `signals`(`SIGNAL_CLIPS`).
    `own`이면 `SpineActor.signalSwing`이 공격 간격에 맞춰 늘이지 않고 `t`(그 뒤 `IdleAnim`이 `Idle`을 트는 1.1초)까지만 둠. 그 오퍼가 1.1초 안에 떠나면
    (2026-12-14, 공식 클라에서 확인 — `BuffDuringCastingFixed.OnCastFinish`가 `svash2_s_3[idle_anim]`을 지우고 그 끝 처리 `Buff.OnFinish`가 ON_BUFF_FINISH의 `IdleAnim`을 바로 시전)
    그때 `Idle`이 온다 → 새가 떠나는 fx 'svashBird' `on` 0에 그가 IDLE이면 `{ signal: 'birdAura', own: 1 }`, `SpineActor.signalOver`가 아직 도는 그 클립을 다음 프레임에 끝냄
    (다른 클립이 이미 덮었으면 그대로). 이 fx의 `on`은 새의 것이라 `UnitView.onSignal`은 역할이 그 신호의 채널을 가질 때만 `on`을 채널로 읽는다 — 전에는 늘 채널로 읽어 이 클립이 실제 판에서 안 틀렸다.
    S3 시작의 `BirdAura_Self`는 같은 클립을 가졌지만 안 튼다(2026-12-14, 공식 클라에서 확인 — CastSkill `_switchToState` 1 → `SwitchToSkillState`; 스킬 상태의 `_StartSkill`이 건 끝 콜백만
    IDLE로 돌리는데, 그 버프는 뿌리 능력 `ActiveBuffAbility.DoOnSpellStart`의 `AddBuff` 안에서 ON_BUFF_START로 `BirdAura_Self`를 시전하고 그 ON_CAST_START(`_DoCast` 첫 단계, 코루틴의 첫 `MoveNext`는 바로 돎)의
    `AnimationEmitBehaviour._DoPlayAnimation`이 `currentStateId` ≠ 1이라 돌아감). 시뮬·방향은 rules/sim.md 「凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새」.
    재발 방지: `test/render/svash2-bird-aura-clip.test.js`(실제 시뮬 fx를 `UnitView.onSignalFx`로). [화면 미확인]
  - 모드 키 = Default 키(평타 클립) + 스킬 클립이 Begin·idle 없는 한 개 → 그 클립은 시전 한 번(스킬 프리팹 시전 능력 `local-skill-cast.json`:
    블레미샤인 S2 `Skill_2`, 스펙터 S1 `Skill_1`, 치우바이 S2 `Skill_2`, 데겐블레허 S1 `Skill_1`(ReplacementSkill), 필라에 S1 `Skill_1`), 공격은 평타 클립.
  - 리드 더 플레임 섀도우 S2는 모드가 없음(공격 = Default `Attack`); 스킬 프리팹 능력이 `Skill_2`를 지속마다 한 번(`cd 20`, `cdKey duration`) — 손 목록.
  - 니어 더 래디언트 나이트 S2: 모드 공격 `Attack_Loop`(Default와 같음), `_replaceAnimPairs` Die → Skill_2_Die(Stun → Die는 안 그림), 스킬 프리팹에
    시전 클립 없음 → 스킬 클립 = 평타(`via: 'attack'`) + `die: 'Skill_2_Die'`.
- 뺀 것: 歌蕾蒂娅(글래디아) S2(모드 `""`이지만 자기 공격 채널 Skill_2_Begin/_Loop/_End로 침, `FIRST_ATTACK_BEGIN`), 모드 키가 평타인 Begin/Loop/End 스킬(울피아누스 S3, 이그제큐터 S1, 우타게 S1) [ASSUMED: 스킬 프리팹이 루프를 채널로 잡음 — 제보 때 확인],
  키 이름이 스킨 키 표로 바뀌는 모드(시 S3 `Skill_3_Attack` → 클립 `Skill3_Attack` 등)는 지금 역할 그대로.
- 구현: `tools/assets/anim-overrides.mjs applyModeAttacks`(fetch-assets가 `data/assets.json` 스킬 역할에 `stance` / `plainAttack`을 닮;
  `MODE_ATTACK_KEEP` 뺄 것, `PLAIN_ATTACK` 모드 없는 것) → `render/spine.js _stance` / `_attackClip`. 테스트 `test/render/stance-skill.test.js`.
  [실제 판 이상 없음 2026-10-28]
- **Default 모드의 클립 없는 공격도 자세다**(2026-12-13, 공식 클라에서 확인 — 공격 타이밍 표의 Default 공격 `_animKey ""`): 민트(`char_388_mint`)·비즈왁스
  (`char_344_beewax`)·카넬리안(`char_426_billro`)·프라마닉스 더 프레리타(`char_1046_sbell2`)는 Default 공격 동안 `Idle`에 서 있다(시뮬도 그렇게 잼 —
  `sim.md` 「일반 공격 타이밍」 클립을 틀지 않는 능력). 이제 `applyModeAttacks`가 공격 역할을 `{ loop: null, stance: true }`로 바꿔 `_attackClip`이 없음을
  돌려주고 휘두름·타격이 클립을 틀지 않는다(스킬 중엔 스킬 클립 그대로). 전에는 골격에 `Attack`이 없어 `anim-roles.mjs`가 스킬 클립을 빌렸다(`via: 'skill'`:
  `Skill_1_Loop`·`Skill_Loop`·`Skill_2_Attack`). 그 공격 역할을 베끼는 스킬(`via: 'attack'`)이 있으면 생성기가 멈춘다(어떻게 치는지 모름).
  공격 묶음의 클립 없는 자식(`_animKey ""`, 경로 끝 이름)은 모델의 `clipless`(`anim-keys.mjs cliplessChildren`)이고, 시뮬이 'atk' 5번째 칸으로 그 이름을 대면
  (토가와 사키코 `RangedAlways` 음표 — 모든 모드) `attack`·`windUp`이 트랙의 클립을 그대로 둔다. 전에는 그 음표에 공격 클립을 휘둘렀다. 한 모드에서는 클립을
  틀고 다른 모드에서는 안 트는 이름이면 생성기가 멈춘다. 재발 방지: `test/sim/attack-clip-view.test.js`(전 오퍼레이터 쓸기 + 「Default attack that plays no
  clip」·「RangedAlways」).
- 평타 클립으로 치는 스킬이 공격 중에 끝날 때(2026-11-03, 관리자 제보 「엑시아 S1 사용 시 스탠딩 모션으로 돌아간다」): 엑시아 S1은 다음 공격 한 번이
  스킬인 즉발 스킬이라 그 공격의 타격과 같은 묶음에서 스킬이 꺼진다. 스킬 역할이 평타 `Attack`(`via: 'attack'`)이고 End 클립이 없는데도 `setSkill(false)`가
  기본 클립을 틀어 공격이 타격 순간 Idle로 잘렸다. 지금은 공격 클립을 끝까지 틀고 쉰다(`render/spine.js setSkill`); 자기 End가 있는 스킬은 그대로 End로 닫는다.
  테스트 `test/render/plain-attack-skill-end.test.js`.

## 가상적: 관(假想敌：管) 숨겨진 핵심 모델 위치 (2026-10-10, 사용자 제보 「일반 관은 맞는데 숨겨진 핵심의 관은 왼쪽으로 치우쳐 보인다」, 공식 캡처 없음)
- 찾은 것: 숨겨진 핵심 레벨(act1autochess_h08_03 / _s)은 관(`enemy_9021_acduml_2`)과 가상적: 현을 둘 다 (행 3, 열 9)에 세운다 — 일반 관(h07_03)은 열 10(필드 가운데).
  숨겨진 관 프리팹(enm_pfb_29)은 피격 상자 BoxCollider2D `m_Offset` x 1(일반 0)과 보스 HP 바 `_bossHudOffset` x 1.4(일반 0)만 다르고, Spine 데이터
  (같은 skeletonDataAsset), Graphic 노드(0, −0.2, −0.06 / 0.27), 루트 EnemyGiantBoss의 나머지 값, 레벨 지도(19×21)·카메라 플러그인(없음)은 같다.
  클라에서 모델을 옮기는 장치는 못 찾음(EnemyGiantBoss `_bossHudOffset`은 HUD만).
- [ASSUMED] 사용자 관찰대로 숨겨진 관의 몸·그림자를 한 열 오른쪽(피격 상자 자리, 열 10)에 그린다 — `units.js MODEL_SHIFT`(적 키 → 열 수, 지금 이 하나).
  유닛 위치·HP 바(자기 1.4 오프셋)·선택 영역은 그대로. 현은 같은 경우가 아님(오프셋 없음) — 그대로. 이 모델에 붙는 이펙트·그 모델에서 나가고
  들어오는 궤적·버프 선 끝도 그린 열을 따른다(`fxgame.js mx`; 모델 점 `specialPoint`는 원래 그린 몸을 따름). 테스트 `test/render/model-shift.test.js`. [실제 판 이상 없음 2026-10-28]

## upstream 0.2.3 이식 — 렌더 (2026-10-11)
- **외근 의료(外勤医疗, 전략)의 예비 오퍼레이터-메딕(预备干员-医疗)을 준비 단계에 표시** (upstream PR #451 by @YinqiMargatroid, `9db9f3ce`·`996fede8`; v0.2.4
  `6bfc0827`도 같은 코드): 살아 있는 플레이어 누구든 외근 의료를 가지면 모든 살아 있는 플레이어의 준비 화면·보스전 짝 화면·정찰 화면에 스테이지 자리의
  예비 메딕을 읽기 전용으로 그린다(`m.private.prepMapChars` — `server/match/match/views.js prepMapChars`, `_prepBoardUnits`; 끌기·판매 불가인 `m:<uid>` 뷰,
  `render/app.js`는 그 목록을 보스전 짝 말과 함께 `syncMates`로 넘기기만 함 — app.js 변경 최소, DOM 대체 화면은 `ui/fallbackField.js`). Touch로 바뀌는 것은 전투
  시작 때뿐. 클라 근거: `aceffect_band_61` = `auto_chess_change_map` 두 개(정예 ≤1 → `char_605_cmedic#*` 켬, ≥2 → `char_613_acmedc#*`)가 스테이지의 미리 놓인
  캐릭터(predefine)를 켜고 끄고, `AutoChessBattleDataModel.PrepareForPrepareState`가 말 목록을 비운 뒤 효과를 적용하므로 준비 화면은 늘 예비 메딕,
  `_PrepareForBattleState`가 실제 출전 말로 다시 센다(관리자 노트). 어그로 순서는 `sim.md` 「upstream 0.2.3 이식」. 테스트
  `test/match/touch-prep.test.js`(PR). **[실제 판 이상 없음 2026-10-28]** 준비·보스전 준비(오른쪽 플레이어 거울)·정찰·대체 화면에서 예비 메딕 위치·방향.
- **멈춘 자세는 다시 계산·다시 그리지 않음 + 재배치 링 글자 공유** (upstream PR #434 by @Cloudnyco, `2fdc565c` cherry-pick, 브라우저 테스트 후속 `584cedc1`·
  `6036e6a4`; 관리자 결정 2026-10-11 전부 이식): `SpineActor.poseHeld()`(render/spine.js)는 얼어붙은 모델(`frozen`)이나 죽은 모델의 track 0 하나가 반복·믹스
  없이 끝까지 재생됐을 때(Die 마지막 프레임, Die 없는 골격은 timeScale 0의 Idle) 참 — 단 `update()`가 현재 클립·현재 tint를 한 번 반영한 뒤에만, 폼 마무리 클립·
  윈드업 대기 중엔 거짓. 그동안 `render/units.js`는 골격을 다시 계산하지 않고(`clock`만 감) impostor 슬롯도 다시 그리지 않는다(새 클립·재배치·눈꺼풀 마스크
  켜짐↔꺼짐·12% 넘는 확대·축소면 다시). 링 숫자·`DP`·`!`는 링마다 `PIXI.Text` 대신 (글자·색·해상도)별 공유 텍스처(`render/textures.js downLabel`, 웹 폰트가 늦게
  오면 `refreshDownLabels`). 공식 동작과는 무관한 성능 변경(같은 픽셀). 충돌 해결: 우리 「낙하 중 클리핑 없는 모델은 impostor 안 씀」(`a8277c09`, 위 「배치 낙하」)
  조건을 그대로 두고 upstream `held`를 더함 — 낙하 중엔 `mode 'deploy'`라 `poseHeld()`가 어차피 거짓. upstream의 `_wolfPips`·`ammoCuts`(R22-HUD, 우리 미이식)는
  넣지 않음. 우리 쪽 보강 2개(upstream에 없음): ① 跃跃(回环射手, 오퍼레이터)의 손 부메랑(`render/heldWheel.js syncHeldWeapon`)이 스킨을 바꾸면
  `_applied = false` — 쓰러져 Die가 끝난 뒤 날던 부메랑이 돌아와도 손의 바퀴가 다시 그려진다(pixi-spine은 스킨 변경을 update에서 반영; 얼어붙은 모델은
  `update()`가 골격을 안 움직이므로 전과 같이 안 보임). ② 멈춘 자세의 impostor 슬롯도 `HELD_REDRAW_FRAMES`(240프레임, 60 fps에서 ~4초)마다 한 번은 다시 그림 —
  슬롯 픽셀은 RenderTexture에 있어 WebGL 컨텍스트를 잃었다 되찾으면(휴대폰 메모리 부족·탭 전환) 비어 돌아오는데, 우리 Pixi 쪽엔 복구 처리가 없어 쓰러진
  오퍼가 재배치까지 빈 칸으로 남을 수 있었다. 테스트 `test/render/held-pose.test.js`(upstream 9건 + 보강 2건), `test/render/downring.test.js`,
  `test/render/held-pose.browser.test.js`(RENDER_E2E). **[실제 판 이상 없음 2026-10-28]** 쓰러짐·재배치·빙결·확대·마스크 전환·跃跃 부메랑·DPR 변경·컨텍스트 소실 복구.

## 이륙 높이 (2026-10-11, 관리자 결정 「이륙 중 모델을 띄움」)
- 이륙(起飞, 시뮬 플래그 `liftoff`: 안젤리나 더 멜로우 위시 S1~S3, 켈시 에스페란타 재능(배치 내내), 蒂比 등)한 오퍼레이터를 비행 적과 같은 높이(`FLY_HOVER` 1.3칸)로
  그린다 — 몸·HP 바·발밑 이펙트가 함께 뜨고, 그림자와 방향 표시는 칸에 남는다. 내려앉으면(이륙 해제) 다시 내려온다.
- (2026-10-12, 관리자 제보 「안젤리나 더 멜로우 위시가 돌아왔을 때 이륙 고도가 지금보다 낮다」) 캐릭터 데이터가 자기 이륙 높이를 가진 오퍼레이터는 그 값을 쓴다
  (2026-12-16부터 기록 `lift` — 아래 2026-12-16 줄): 안젤리나 더 멜로우 위시 = 특성 블랙보드 `height_offset` 0.8칸(character_table; 버프 노드 ModifyGraphicHolderHeight가
  그림 높이를 그 값으로 옮김 — `aglna2_s_2[chant_end]`; 고지대 0.4는 S3의 【移动】이 내려놓은 곳에서만, 아래 2026-12-16 둘째 줄). [추정·미조사] 그 값이 칸(월드) 단위. 아레나에서
  S3 범위 원이 그녀 칸에 그대로 있음. 켈시 에스페란타 = 0(관리자 요청 「인게임 데이터와 같은지」 2026-10-12): 그녀의 charpack·`kalts2_*` 버프 템플릿 28개 어디에도
  ModifyGraphicHolderHeight가 없고 `_motionMode` 0(지상) — 재능의 이륙(`kalts2_t_1`)은 저지 모드만 바꾼다 → 클라는 그녀를 칸 위에 그린다(떠 보이는 것은 Spine
  그림 자체). 아레나에서 발이 칸 중심. 티피 = 0.8(관리자 결정 2026-10-12): `tippi_height_ctrl[tween]`이 두 스킬 블랙보드의 `attack@height_offset` 0.8로 그림 높이를
  올림(고지대 분기 없음), 아레나 S1에서 확인. (2026-12-15부터) 높이 기록이 없는 이륙 오퍼레이터는 칸 위(0) — 공식도 높이 노드가 없으면 그래픽 홀더를 옮기지 않는다.
- (2026-12-15, 공식 클라에서 확인) 레이즈 더 썬더브링어(`char_1043_leizi2`)는 스킬이 돌지 않는 동안 이륙해 있고 높이는 0.4칸(1.3으로 떴었다). 값은 표가 아니라
  캐릭터 팩의 버프 블랙보드에 있다: 재능 -1의 `leizi2_t_0`(`height_offset` 0.4, `height_duration` 0.8)이 배치 때 만드는 `leizi2_t_0[height]`(0.2초)가 끝날 때
  올림(`Nodes.CreateBuff`가 새 버프에 도는 버프의 블랙보드 사본을 줌); 스킬의 착지 모드(`S1_Landing`·`S2_Landing`·`S3_Landing`)는 능력의 ON_SPELL_ON(`_preDelay`
  S1 0.1333초, S2·S3 없음)에 `leizi2_height_ctrl_sN[tween]`으로 0까지(S1 0.1667·S2 0.1333·S3 0.1667초), 스킬 끝의 이륙 모드(`SN_TakeOff`)는 ON_SPELL_ON(S1 0.1초,
  S2·S3 0.1333초)에 `leizi2_height_ctrl[tween]`으로 0.4까지(S1 0.3·S2·S3 0.2667초); ON_CAST_END의 `[finish]`·`[finish_sN_takeOff]`는 같은 높이를 곧바로(트윈이 끝난
  뒤). `Unit.SetGraphicHolderHeightOffset`은 지금 높이에서 「원래 + offset」까지 게임 시간 트윈, `Interpolator` easeOutQuad(길이 0이면 곧바로). 그래서 화면
  (기록 `lift`의 `born`·`start`·`end`, `UnitView._liftTween`)은 시뮬의 이륙 플래그 대신 스킬 플래그(`UF.SKILL`)를 신호로 그 시계대로 옮긴다 — 시뮬의 이륙
  플래그는 이륙 클립(0.933·0.833초)이 끝나야 돌아오지만 높이는 그 안에서 오른다. 배치를 못 본 화면(관전 중 들어옴)은 곧바로 그 높이. 재발 방지:
  `test/render/unitview.test.js` 「司霆惊蛰 rises and lands」.
- (2026-12-16, 공식 클라에서 확인) 높이와 시계는 손 표가 아니라 추출에서 온다(손 표 `LIFTOFF_HEIGHT` 지움). `tools/local-extract/char_modes.py height_moves`가 캐릭터 팩에서
  버프 템플릿에 `ModifyGraphicHolderHeight`가 있는 버프를 모드마다 적는다(`local-char-modes.json` `height`): 그 버프를 도는 능력의 사건(`_runActionOnEvent` 2
  ON_CAST_START·4 ON_SPELL_ON — 4면 능력 `_preDelay`를 기다림), 높이·길이(버프 블랙보드의 `_OffsetKey`·`_durationKey` 값 — 값 없는 키는 0, 키가 없으면 키 이름),
  모드 밖 버프(배치 때, `Buff.Event` ON_OWNER_BORN 12)와 그것이 만드는 버프(`CreateBuff`)의 끝(ON_BUFF_FINISH, 그 버프 `lifeTime`만큼 뒤). ON_CAST_END의 `[finish]`는
  같은 높이를 다시 놓을 뿐이라 뺀다. 스킬 템플릿의 고지대 분기(`CheckHeightTypeOfRootTile` HIGHLAND)는 `heightHigh`. `tools/build-data.mjs opLift`가 빈 값을
  스킬 블랙보드 `<능력>@<키>`(티피·콘트레일 `attack@height_offset` 0.8, 타락사쿰 `attack@fly_height` 0.4·`fly_duration` 0.5·`fly_end_duration` 0.35)나, 템플릿이
  `<코드>_tr`에서 채우는 키면 특성 블랙보드(안젤리나 `height_offset` 0.8)로 채워 기록 `lift`에 싣는다(`chess.json`·`backups.json` 유닛, 조립 기록도). 모든 스킬이
  시작(이륙·착지 모드)과 끝(`skillEnd` 모드)에 높이를 옮기면 `start`·`end`(스킬마다 [높이, 대기, 길이])와 `born`으로 시계를 싣고, 화면은 스킬 플래그를 신호로
  그 시계대로 옮긴다 — 티피·콘트레일은 스킬 시작에 0.8까지 0.8333초, 끝에 0까지 0.8333초(콘트레일 이륙은 ON_SPELL_ON, `_preDelay` 0), 타락사쿰은 0.4까지
  0.5초·0까지 0.35초. 전에는 이 셋이 시뮬의 이륙 플래그를 따라 지수 감쇠로 오르내려 착지가 착지 클립이 끝난 뒤에야 시작했다. 안젤리나 더 멜로우 위시: 다음 줄.
  켈시 에스페란타는 높이 이동이 없어 기록이 없고 칸 위. 값이 표·블랙보드 어디에도 없거나 한 스킬에 둘이면 build-data가 멈춘다. 재발 방지: 원인 제거 —
  `opLift`가 추출을 읽음; `test/render/unitview.test.js` 「蒂比 takes off and lands」.
- (2026-12-16, 공식 클라에서 확인 — CN 템플릿 `aglna2_height_ctrl[tween]`·`[finish]`·`aglna2_s_2[chant_end]`·`aglna2_s_3[mode]`, 스킬 프리팹
  `skchr_aglna2_1`~`3`) 안젤리나 더 멜로우 위시도 시계로 오르내린다(기록 `lift` `start`·`end`·`chant`; 전엔 높이만 싣고 이륙 플래그를 지수 감쇠로 따름).
  S1: 스킬 프리팹 `_defaultModeIndex` 5 — S1을 고르면 배치부터 S1_TakeOff 모드라 그 능력이 출생 상태가 끝날 때(BORN_TIME 1초) 트윈을 튼다 → 추출
  `defaultMode`, `opLift`가 대기에 1초를 더함(S1은 배치 때 켜지는 스킬이라 화면은 배치 때 이미 켜진 스킬의 시작 걸음을 배치부터 셈). S2: 오름은 영창의 끝
  클립 뒤 `_buffOnAfterEndAnim` `aglna2_s_2[chant_end]`(블랙보드 `height_duration` 1, 높이는 특성 0.8)에 있다 → `char_modes.py skill_lift_moves`가 `at`
  'chant'로 싣고 기록 `chant`; 화면은 글라이드(`UnitView.glide`)가 끝난 때부터 1초 easeOutQuad(전엔 손 값 `rise` 1로 직선). S3: 보통 시작은 S3_TakeOff →
  `aglna2_height_ctrl[tween]` — 스킬 3이면 뿌리 칸이 스킬의 located 칸(`aglna2_located_col/row`, 배치 칸)일 때만 옮기고 고지대 분기는 없다 → 고지대에서도
  0.8(전엔 S3+고지대면 늘 0.4). 0.4는 `aglna2_s_3[mode]`의 재배치 갈래(공유 블랙보드 `aglna2_respawn` > 0, 곧 【移动】이 내려놓아 다시 태어난 때)에만
  있고, 스킬 블랙보드에 `height_duration`이 없어 곧바로 — 화면은 S3 동안 시작 칸을 벗어났다가 한 칸 위에 멈추면 곧바로 고지대 0.4·아니면 0.8. S3가 시작
  칸 밖에서 끝나면 S3_Landing의 트윈도 located 검사로 아무것도 안 해, 화면은 그 칸으로 돌아와 멈출 때까지 높이를 잡았다가 내린다 [추정·CN: 돌아와 다시
  태어날 때 착지 트윈이 도는지 — 재배치 클래스가 CN 전용이라 못 읽음]. 재발 방지: `test/render/unitview.test.js` 「予愿安洁莉娜 takes off and lands」,
  `test/render/aglna2-s2-glide.test.js` 「UnitView.glide」.
- 근거: 클라는 이륙을 비행 단위처럼 다룬다 [추정·미조사: 비행 높이 로직을 아직 안 읽음]. 안젤리나 더 멜로우 위시 S3 범위 원(`aglna2_skill_03_range_01`,
  발밑 FOOT 마운트)의 `static_offset`이 (0, −0.414, +0.666) — 발밑에서 0.666칸 아래(바닥 밑), 0.414칸 앞 — 으로, 발이 땅에 있으면 원이 한 칸 아래에 보이고
  (관리자 제보 「원형 이펙트가 약 한 칸 아래 타일에」), 비행 높이에서 시작하면 그녀 칸에 온다(디버그 아레나 확인). 다른 발밑 이펙트의 오프셋은 거의 0이다.
- 코드: 스냅숏 비트 `shared/constants.js UF.LIFTOFF`(2048, `server/sim/snapshot.js flagsOf`), `render/units.js` `liftoff` → `hover`, `render/fxgame.js lifted()`의
  발밑 기준점이 이륙한 오퍼레이터면 그 높이를 탄다. (2026-10-21) 비행 적(`units.js flying`: UnitInfo `motion` FLY 또는 스냅숏 UF.FLYING)도 같다 —
  클라의 FOOT·NONE은 엔티티 자리라 비행 높이를 포함하는데 우리는 그 아래 길에 두었다(`test/render/fly-feet-fx.test.js`). [실제 판 이상 없음 2026-10-28]
- golden: 결과는 그대로, 이륙 유닛이 있는 시나리오의 스냅숏 해시만(roster-004·006·025, diy-009·011).

## upstream 0.2.4 이식 — 렌더 (2026-10-11)
- **琳琅诗怀雅(오퍼레이터) 스킬 금화 = 공식 탄환 칸** (upstream PR #450 by @IceCodeNew, `6bfc0827`의 금화 표시를 공식대로 바꿈; 관리자 결정 2026-10-11 「공식대로」):
  1차 이식의 금색 숫자 줄(`CoinPurse`, `[ASSUMED]` 모양)은 걷어냈다. 금화는 그녀의 SP이고 클라는 그 SP를 HP 바 아래 탄환 칸(`char_bullet_bar`)으로 그린다
  (스킬 프리팹 `_showSpAsBulletMode`) — 규칙·근거·칸 수는 `docs/rules/ui.md` 「탄환형 스킬」. upstream의 숫자 줄은 두지 않는다(클라에 그런 표시 없음).
- **샴페인 폭탄(香槟炸弹, 琳琅诗怀雅의 소환물) 원래 스킨 모델** (upstream `6bfc0827`; 관리자 결정 2026-10-11 「받음」): 웹 자료에는 스킨
  `ambienceSynesthesia_4`뿐이라 그동안 그 스킨으로 그렸다. 로컬 클라의 전투 소환물 팩(`pkgrps/btl_pfb_tokens_0.ab`, Front 렌더러)에서 원래 모델을 뽑아
  `tools/local-extract/extract.py TOKEN_SPINES`에 더하고(`--only spine/token/token_10031_swire2_gdtrap`, EN 클라), `fetch-assets --local-spines`로
  `tools/assets/local-token-spines.json`·`data/assets.json tokens[id].spineLocal`에 실음(메타데이터는 upstream 것과 같음). 웹 스킨은 그대로 두어
  `spineEntry`의 `fallback` — 로컬 그림이 없거나 못 읽으면 지금처럼 웹 스킨. 크기는 전과 같이 `TOKEN_MODEL_K` 0.25/0.27. 테스트
  `test/local-token-models.test.js`·`test/local-extract.test.js`(8개). **[실제 판 이상 없음 2026-10-28]** 설치·공격·소멸 클립과 크기.
  - 웹 자료에 스킨 변형만 있는 소환물 11개도 같은 길이다(관리자 결정 2026-11-16 「기본 모델 추출」): 저주인형·사막의 오벨리스크·로즈몬티스의 전술 장비·'작은 즈자이'·
    스카디의 시본·'눈 부신 태양'·종이 인형·늑대 무리·유동체·황금의 맹세·배달 좌표
    (`token_10006`·`10011`·`10012`·`10015`·`10017`·`10019`·`10022`·`10028`·`10030`·`10040`·`10056`, EN 클라 `pkgrps/btl_pfb_tokens_0.ab`).
    로컬 소재가 있으면 스킨이 아니라 공식 기본 모습으로 그리고, 시간은 이 모델로만 잰다(`sim.md` 「일반 공격 타이밍」). [화면 미확인]

## Spine 클립 커버리지 (2026-10-12, 관리자 결정 「선발뿐 아니라 기존 오퍼레이터의 누락도 잡게」)
- 배경: 안젤리나 더 멜로우 위시 S2의 `Skill_2_Takeoff_*`가 한 번도 안 틀렸다(`diy.md` 「S2 활공 모션」). 렌더는 모델의 역할(`anims`)과 아래 표에 이름으로
  적힌 클립만 틀고, 그 밖의 클립은 누가 코드에 적기 전에는 영영 안 나온다. 키트 체크리스트(`diy.md` 「연출 대조」, kits README 12번)는 키트를 만지는
  사람만 보므로, 모든 오퍼레이터 모델을 테스트로 전수 대조한다.
- 테스트 `test/render/clip-coverage.test.js`: `data/assets.json chars`의 **모든 오퍼레이터**(상점 기물·예비 오퍼레이터·선발, 146명) 앞·뒤 모델의 클립마다
  렌더가 트는지 본다. 트는 것 = 역할 `idle`·`deploy`·`die`·`attack`·`move`·`stun`·`run`·`skill`/`skills[i]`의 begin·loop·end·idle(`tools/assets/anim-roles.mjs`
  + `anim-overrides.mjs`, 대체 `Idle`·`Die`) + `render/units.js`의 `FORMS[charId]`(형태 전환·替身)·`FORTRESS_CLIPS[charId]`(要塞 근접/원거리 짝).
  나머지는 `test/render/clip-coverage-list.js UNPLAYED`에 상태와 함께 있어야 통과하고, 목록에 있는데 이제 틀거나 없어진 클립도 실패한다(지울 것).
  - 상태: `render: <public/js 아래 파일> <방법>`(역할 밖에서 이름으로 틂 — 그 파일에 클립 이름이 있어야 함, 예: 안젤리나 S2 `UnitView.glide`),
    `none: <근거>`(공식이 이 모드에서 안 틂 / 그릴 필요 없음 — 프리팹 필드·클라 메서드·녹화를 적음), `todo: <묶음> — <자리>`(공식은 트는데 렌더가 아직 안 틂, 아래 묶음 글자).
  - 새 모델·새 키트·매니페스트 재생성(`fetch-assets`)으로 새 클립이 생기면 실패한다 → 공식에서 언제 트는지 찾아 연결하거나(역할·`anim-overrides.mjs`·
    `FORMS`·키트 연출), 근거와 함께 `none`으로 적는다. 찾는 곳과 필드는 `diy.md` 「새 선발 오퍼레이터 키트 체크리스트」 **연출 대조**(선발이 아니어도 같음).
  - 「어느 키도 안 부름」을 생성기가 적어 자동 예외로 두지 않는다(관리자 결정 2026-11-15): 목록의 `none: no client key names it` 45줄은 키 표(능력·모드 짝·스킬 프리팹·스킨 키 표)에
    실제로 없지만, 이 시험을 만든 안젤리나 S2 `Skill_2_Takeoff_*` 셋도 키 표에 없는데 공식은 튼다(吟唱 끝 클립 — 키 표가 공식이 클립을 트는 길을 다 담지 않음). 자동으로 빼면
    그 버그를 숨긴다. 그래서 새 클립은 사람이 근거를 읽고 적는다.
  - **아래 방향** 클립(이름에 `Down`: `Attack_Down`, `Skill_Down_2_Loop`, `Skill_1_Loop_Down` …, 앞모델 41명 129개, 2026-10-23): 전엔 렌더가 하나도 안 그려
    목록에서 통째로 뺐다(`DOWN_FAMILY`, 이제 없음). 공식 클라가 고르는 곳 넷(공식 클라에서 확인):
    - 능력의 `_downAnimKey`·`_downEndAnimKey`: `AbstractAnimatedAbility.GetAnimKey`가 아래·위·기본 키 순으로, 끝은 `OnCastEnd`가 같은 순으로(`_endAnimKey`가 있을 때).
      아래 판정 `CheckDownAttack` = `_faceToTarget`이면 지금 바라보는 4방향(`Entity.faceDirection`)이 아래, 아니면 배치 방향(`Entity.direction`)이 아래; 그 밖에
      `_faceToFirstCastTarget`+`_checkFaceToFirstCastTargetDownAttack`이면 바라보는 방향도(켈시 에스페란타 S3).
    - ThreePart 공격(`ThreePartOneshotAnimation._GetAnimBundle`): `_overrideDownAnimation`이면 `_down` 묶음(begin·oneshot·end), 판정은 그 컴포넌트의 `_faceToTarget`으로 위와 같음.
      ThreePart 채널(`ThreePartChannelingAnimation._GetAnimBundle`): `_overrideDownAnimation`이고 배치 방향이 아래면 `_down`(울피아누스 S1·호시구마 S3).
    - 스킬 시작 클립: `BasicSkill.get_beginAnim` — `_beginAnimDown`이 있고 배치 방향이 아래면 그것.
    - 스킬 버프가 아래 모드로 바꿈: 버프 템플릿의 IfElse(`CheckCharacterDefaultDirection` = 배치 방향, `CheckFaceDirection` = 버프 시작 때 바라보는 방향, `_direction` DOWN)
      → `SwitchMode` — 엑시아 더 뉴 커버넌트 S2(배치)·S3(바라봄), 혼 S3 `S3(D)`, 케이퍼 S2·언더플로우 S2·클레멘티아 S2/S3(배치), 불피스폴리아 S3(바라봄), 애쉬락 S2 `S2(D)`.
      그 모드의 공격·Idle 짝·믹스가 스킬 클립이 된다.
    - 세 번째 면(`ThreeFaceAnimator._down`)은 아님: 이 서버의 오퍼레이터 chararts 애니메이터는 모두 `_front`/`_back` 둘뿐이다(EN 전부, CN 전용 둘 포함).
    구현: 추출(`anim_keys.py`)이 능력 `dby`('face'/'deploy'/'deploy+face')·`three.down`·`chan.down`·스킬 `downMode`/`downBy`(공개 버프 템플릿에서)를 읽고, `anim-keys.mjs`가
    역할에 `down: { by, map: { 클립: 아래 클립 } }`(그 모드·스킬 능력 전부, 아래 루프의 Idle 믹스까지)·스킬 `beginDown`·`downMode`(아래 모드로 다시 계산한 역할 필드 +
    능력 경로별 `swap` — 혼 S3(D) 원거리처럼 역할이 이름 안 부르는 要塞 짝)를 단다. `spine.js _dn`이 클립을 틀 때(휘두름·첫 begin·끝·스킬 idle·시전·끝) 그 유닛의
    `downs()`(`units.js`: 배치 방향 `dir`, 지금 `face.dir4` — 휘두름 전에 돈 방향)로 바꾸고, `setSkill`이 시전 순간 `downMode` 조건을 보고 역할에 겹친다(다음 시전까지).
    클라 데이터가 그대로라 그대로 따른 것: 엑시아 더 뉴 커버넌트 S2 아래 모드의 끝은 스킨 믹스가 `Skill_Down_3_End`(`Skill_Down_2_End`는 안 틂), 클레멘티아 S3 아래
    모드의 끝은 `Skill_3_End`. 아무 키도 안 부르는 12개는 목록 `none`(스킨 키 표에 이름만 있거나 그마저 없음). 뒷모델(위를 볼 때)엔 아래 클립이 없어 그대로. [화면 미확인]
    - **아래 대기 클립은 공격 끝에만**(2026-12-30, 공식 클라에서 확인): 위셔델(`char_1035_wisdel`) S3, 클로저(`char_4228_closur`) S2·S3의 `Skill_Down_n_Idle`은 모드의 대기 짝이 아니라 공격 능력의
      `_downEndAnimKey`다. 아래를 보고 한 공격이 끝날 때만 틀고, IDLE 상태에 들어가면(`IdleState.OnEnter`) 언제나 모드의 `Skill_n_Idle`이다 — 스킬 시작 뒤 첫 공격까지, 공격이 준비됐는데 대상이 없을 때,
      기절이 풀린 뒤. 아래로 배치해 아래를 보고 있어도 같다. 클로저의 `Skill_Down_n_End`도 아래 클립에서만 이어지는 스킨 줄이라, 트랙이 `Skill_n_Idle`이면 끝 클립이 없다. 구현: `spine.js` `downIdle`(공격이
      끝날 때 정함)·`enterIdle`(시뮬의 방향 없는 'face'). 재발 방지: `test/render/facing-down.test.js`, `test/render/skill-down-clips.test.js`. [화면 미확인]
- 착지·이륙 모드의 차례 (2026-12-14, 공식 클라에서 확인 — 레이즈 더 썬더브링어 `char_1043_leizi2` 선발): 스킬 모드 곁의 `<모드>_TakeOff`·`_Landing`·`_End`
  모드는 한 번 공격해 스킬을 열거나 닫는 클립이다. 어느 쪽이 끝인지는 스킬 자기 버프가 끝날 때(ON_BUFF_FINISH) `SwitchMode`로 가는 모드
  (`local-char-modes.json skillEnd`, `char_modes.py skill_end_modes`)가 정한다 — 티피·클라우드 트레일·안젤리나 더 멜로우 위시는 이륙해서 스킬을 쓰고
  `_Landing`으로 끝나고(이륙이 시작), 레이즈는 공중에 있다가 스킬마다 내려앉아 싸우고 `_TakeOff`로 끝난다(`skillEnd` [2,5,8]: S2·S3는 시작 `Skill_N_Begin`
  착지 0.5초·끝 `Skill_N_End` 이륙). 레이즈 S1은 제 모드가 없이 `S1_Landing`(공격 = 타격 `Skill_1_Begin`)·`S1_TakeOff`(`Skill_1_End`)뿐이라 착지의 공격이
  시작 클립(모드 공격으로도 남음 — 시뮬이 S1 공격 시간을 그 클립으로 잼), 끝 모드의 공격이 끝 클립이다(스킬 0.5초 = 클립 길이). 시작과 같은 루프는
  시작 뒤에 걸지 않는다(`spine.js _afterBegin`): 시작이 끝나면 쉬고, 끄기가 늦게 와도 타격을 다시 틀지 않는다.
  구현: `fetch-assets`가 `keyRoles`에 그 오퍼레이터의 `local-char-modes.json` 항목을 넘기고(`spine.mjs modelAnims`), `anim-keys.mjs`가 `skillEnd`가
  `<모드>_TakeOff`면 `_Landing`을 시작·`_TakeOff`를 끝으로, 짝만 있는 스킬은 위처럼 잡는다. `skillEnd`가 없으면 전과 같다(이륙이 시작).
  재발 방지: `test/render/anim-keys.test.js`(「the mode a skill ends in」 — 옛 생성기로 되돌리면 실패), `test/render/skill-mode-clips.test.js`(실제 역할로
  S1·S2 차례), `test/render/clip-coverage.test.js`(S1 `Skill_1_End`), `test/sim/attack-clip-view.test.js`(S1 공격 클립). [화면 미확인]
- 도중 모드 전환 (2026-11-04, 관리자 제보 「Mon3tr S3는 모델이 바뀌는데 그대로」): Mon3tr S3는 【이동】 착지 때 `monstr_s_3[route]`가 모드 4 `S3_Reborn`
  (`_replaceAnimPairs` Born → `Skill_3_ReStart`, Idle → `Skill_3_Idle`, Die → `Skill_3_End`; 공격·`_combat` `Skill_3_Loop`)으로 바꾸고
  `ForceCharacterAnimatorFaceFront`로 앞모델을 쓴다(뒷모델엔 그 클립이 없음). 키 해석(`anim-keys.mjs`)은 `<모드>_Respawn…`만 이동 뒤 모드로 알아 S3 역할이
  `Skill_3_End`(시작)·`Skill_3_Begin`(공격)이었다 → `<모드>_Reborn…`도 같은 규칙, 이동 뒤 모드의 Born·Die·Stun 짝이 스킬 `deploy`·`die`(스킬 모드가 프리팹
  기본 모드라 `held`여도). 복귀는 같은 버프의 `ModifyAnimatorHookerReplacePair` Born → `Skill_3_Back`(모드 3 `S3_Restore`, 키에 없음 → `SKILL_STATE_CLIPS`
  `deploys.back`). 시뮬은 두 이동에 배치 키 `reborn`·`back`을 붙이고, `units.js FACE_FRONT_DEPLOYS`가 `reborn` 배치부터 스킬이 끝날 때까지 앞모델.
  같은 점검에서 벨로네 S3도: 프리팹 `demetr_s3[switch_mode]`가 모드 3 `S3_Resapwn`(클라 철자)을 고르는데 이름 규칙은 `S3`라 공격이 FlyToTarget의
  `Skill_3_ReStart_Begin`이었다 → 스킬 프리팹의 모드가 `<이름 규칙 모드>_…`(끝·착지·복귀·아래 모드 말고)이면 그것이 이동 뒤 모드, 스킬 능력 클립이
  이동 동작이면 공격 아님(`cast = move`) → 착지 `Skill_3_ReStart_End`, 공격 `Skill_3_Loop_A`/`_B`(직전과 다르게), 대기 `Skill_3_Idle`. 【복귀】 클립은 키의
  `<모드>_Restore` Born 짝이 스킬 `deploys.back`(벨로네·울피아누스 `Skill_3_Back`; 시뮬 배치 키 `back` — 벨로네에 새로).
  시험 `anim-keys.test.js`·`skill-mode-clips.test.js` Mon3tr·벨로네 줄, 목록에서 Mon3tr `Skill_3_Back`·`_Idle`·`_Loop`·`_ReStart`, 벨로네 `Skill_3_Back`·
  `_Idle`·`_Loop_A`·`_Loop_B`·`_ReStart_End` 지움(이 검사는 스킬 역할의 `deploy`도 트는 것으로 셈). 이펙트 쪽과 재발 방지 검사는 fx.md 「선발 벨로네·비이·
  Mon3tr 키트 순간 이펙트」. [화면 미확인]
- 첫 목록(2026-10-12): 46명·105개 `todo`. 힌트는 10-07 EN 클라 추출(스킬 프리팹 anim 컴포넌트·`_animKey`, charpack 모드별 클립 — 관리자 노트)로 붙였다:
  `official <스킬 id | 모드>` 58개(공식이 그 클립을 가리킴 — 누락 가능성 높음, 먼저 볼 것), `no official reference` 38개(버프 템플릿·공식 클라로 찾을 것),
  `CN only` 9개(EN에 없는 오퍼레이터 — CN 필드만, [추정]). 처음부터 `none`으로 확정한 것은 없다.
- 판정(2026-10-14, 관리자 노트 — EN·CN 클라 프리팹·버프 템플릿·클라 메서드): 105개 = 연결 94·`none` 11. `none`은 근거와 함께 목록에 적었고, 역할이 다른
  스킬의 클립을 틀던 다섯 명은 `anim-overrides.mjs`로 고쳤다 — 灵知 S3 `Skill_4_*`(그동안 S2 충전 모드의 `Skill_3`), 歌蕾蒂娅 S2 시작 `Skill_2_Startup`
  (`Skill_2_Begin`은 S2 모드 공격 채널의 시작), 伊内丝 S3 시작 `Start_Skill`(→ 공식은 배치 뒤 안 나와 목록 `todo` 보류, 아래 E), 缄默德克萨斯 S2·S3 시작 `Start_2`·`Start_3`(배치 일격, 모드 Born 짝), 银灰 S2 공격
  `Combat`(그동안 S3의 `Skill`). [화면 미확인] 남은 `todo`는 클립을 트는 클라 구조로 묶었다(묶음 하나 = 렌더 고칠 자리 하나):
  - **A** 저지 대상 공격: 모드 `UnitMode._combat` — `Character._FetchCombatTarget`이 저지 중인 적 중 첫 적을 고를 때(要塞 `FORTRESS_CLIPS`의 일반형). 구현(같은 날):
    시뮬 `ai.js`가 주 대상이 자기가 저지한 적이면 'swing' 7번째 칸 1 → `units.js onSwing` → `spine.js combatHit`, 역할 클립의 `combat`(`anim-overrides.mjs COMBAT_CLIPS`,
    `{loop, alts?, pick?}`)을 `_swingClip`이 고른다. 拉普兰德(기본·S2)·银灰·断崖·伊内丝(S2는 `Skill_2_Combat`)·丰川祥子(기본)·仇白(`Combat_A/B` 무작위)·予愿安洁莉娜 S3·
    领主·Sharp. 领主·Sharp는 클립만 — 저지 중 근접 공격이라는 판정(시뮬 `professions.js` lord)은 그대로. 테스트 `test/render/attack-alts.test.js`·`test/sim/attack-timing.test.js`. [화면 미확인]
  - **B** 대체 공격 클립: `AbilityRandomGroup`(무작위/차례)·`UberAnimationEffectEmitter._replaceGroup`·순차 묶음 — 휘두를 때마다 고름. 구현(같은 날):
    `anim-overrides.mjs putAlts`(줄은 `anim-keys.mjs keyTables`) → 역할 클립 `alts`·`pick`(차례 `loop`·무작위 `random`·「직전과 다르게」 `other` = `_diffFromLastOneIfNotFirst`), `spine.js _nextAlt`가
    휘두름마다 고르고 모델이 바뀌어도(앞/뒤) 그 휘두름의 클립을 잇는다. 11명(维什戴尔·迷迭香·阿斯卡纶·隐德来希 S3·望 기본·S3·维娜·维多利亚·凛御银灰·
    圣聆初雪 S3·伺夜 S3·山). 'swing' 이벤트는 뷰가 이펙트보다 먼저 받는다(`app.js processEvents`, 이펙트 묶음이 고른 클립을 따름). [화면 미확인]
    2026-10-21 고르는 법 공식 클라 확인(fx.md 「능력 묶음의 자식·COMBAT 상태 공격」): 维什戴尔·迷迭香은 `_diffFromLastOneIfNotFirst`라 `other`(전엔 `random`),
    AbilityRandomGroup Loop(阿斯卡纶·隐德来希 S3)는 `m_loopIndex`를 먼저 +1 해 읽고 붙을 때마다 0으로 돌아가므로 두 번째 클립부터(`from: 1`), 스킬이
    켜지거나 꺼질 때(모드 전환) 차례를 처음부터 [추정: 모드를 안 바꾸는 스킬도 처음부터]. 伺夜 S3(AbilitySelectableGroup 순차)는 첫 클립부터 그대로;
    望·圣聆初雪 S3(UberAnimationEffectEmitter LOOP)는 2026-10-21 공식 클라: `_CalculatePlayIndex`가 `m_currentIndex`를
    먼저 +1 하고 묶음 수에 닿으면 0, 생성자·`SetData`가 −1로 두므로 첫 시전은 첫 묶음 — 지금 `loop`(`from` 없음) 그대로 맞음. `SetData`가
    언제 다시 불리는지(스킬마다?)는 안 봄 [추정: 렌더처럼 역할 클립이 바뀔 때 처음부터].
  - **C** 첫 공격 begin·공격 end: `ThreePartOneshotAnimation`(`_onlyPlayBeginAnimWhenFirstAttack`, `_endAnimKey`). 공식 클라(2026-10-14, 관리자 노트):
    `InitAnimation`이 배율 = 공격 시간 ÷ (begin(첫 공격일 때만) + oneshot + end)로 셋을 함께 늘이고(`UpdatePlaybackSpeed`가 그 재생 속도를 능력에 줌), 코루틴
    `DoPlayAnimation`이 begin → oneshot 순으로 틀며, 타격은 oneshot 클립의 OnAttack 이벤트를 기다린다 → **첫 공격의 타격은 begin만큼 늦다**. 로스터의 ThreePart
    공격 12명은 모두 첫 공격만 begin(EN charpack 전수, 관리자 노트 `three_part.py`). 구현(같은 날, 렌더만): `anim-overrides.mjs FIRST_ATTACK_BEGIN` → 공격 역할 `firstBegin`
    (斯卡蒂·伺夜는 begin·end도 채움), 스킬 역할 `attackBegin`/`attackEnd`(歌蕾蒂娅 S2 모드의 공격 채널 `Skill_2_Begin`/`_End`, 伺夜 S3 `Skill3_ABC_Idle_Into`).
    `spine.js swing`이 begin을 앞에 붙여 둘을 시뮬의 전딜 안에 함께 압축한다. 첫 공격인지는 시뮬이 정한다(2026-10-14, 관리자 결정 「공식대로 늦춰」):
    시뮬이 그 휘두름의 전딜에 begin을 더하고 'swing' 이벤트 8번째 칸 1로 알린다(`sim.md` 「일반 공격 타이밍」 첫 공격 begin) → `units.js onSwing` → `swing(…, first)`.
    알림이 있으면 스킬 클립의 `firstAttackBegin`(送葬人 S2 모드 `Skill_Right_Begin`), 공격 역할의 `firstBegin` begin, `attackBegin` 순. 공격
    채널(歌蕾蒂娅 S2 `attackBegin`, 역할 표시 `chanBegin` — `anim-overrides.mjs putFirst`·`anim-keys.mjs`의 모드 채널)은 휘두름마다 begin → 루프 → 시뮬의 'endScale'에 end다(2026-12-14, `spine.js _chanOf`, `sim.md` 「투사체를 기다리는 시전」 공격의 채널 화면; 전: 공격 모드가 끝난 지 `FIRST_ATTACK_GAP` 0.35 s 넘은 휘두름에만 begin, 추정). 켈시 에스페란타(CN) Default도 목록에. [화면 미확인]
    雪猎 장전(charpack `Attack/Reload` `Reload_Begin`→`Reload_Loop`, 장전 중 공격은 `ReloadAttack` `Reload_Break`→`Attack_Loop`, 다 차면 스킨 믹스 `Reload_End`):
    시뮬의 猎手 장전 상태(`professions.js installHunter`, sim.md 「사냥꾼 장전」)를 형태 `reload`로(fx 'hunterReload', 덜 찬 채 끝나면 `cut` — 猎手 전원,
    골든 fx 개수만 움직임) → `FORMS.char_4211_snhunt`(대기 `Reload_Loop`, 나갈 때 `Reload_End`, 공격 역할의 첫 공격 begin `Reload_Break`). [화면 미확인]
  - **D** 스킬이 켜는 하위 모드의 `_replaceAnimPairs`(크루스 S2_Sub, 위셔델 과부하, 사키코 음색 등). **E** 장착 스킬의 기본 모드: `Character._GetDefaultModeIndex`
    (전투에 든 스킬의 `_defaultModeIndex`가 재능 값을 덮음) → `Unit.OnInit` `SwitchMode` — 배치부터 그 모드(Born→`Start_n`·Idle 짝). 구현(같은 날):
    `anim-overrides.mjs putEquip`(줄은 `anim-keys.mjs keyTables`) → `anims.equip[스킬]` `{deploy, idle, attack}`, `spine.js setSkillIndex`가 그 스킬을 들면 쉬는 클립으로 — 引星棘刺 S3
    (`Start_2`·`Skill_3_Idle`), 望 S2(`Start_2`·`Idle_2`·공격 `Attack_2_A/B` 차례), 安洁莉娜 S2·S3(`Idle_Charge`). 予愿安洁莉娜 S1 시작 `Start_2`(스킨 키 `Skill_1_Begin`)는
    스킬 클립 덮어쓰기. [화면 미확인] 배치하자마자 시전되는 스킬(spType `ON_DEPLOY`)은 시전과 함께 그 모드에 들어가 모드의 Born 짝이 배치 클립이 된다(2026-10-14,
    관리자 제보 「이격 텍사스 S2는 사선으로 배치」): 缄默德克萨斯 S2 `Start_2`(뒤 위에서 사선으로 — 클립 첫 프레임 몸 위치 뒤 −638·위 −425)·S3 `Start_3`(제자리 도약) —
    `skchr_texas2_2/Damage`·`_3/AppearSwordRain`이 시전 시작에 `Start_n`을 처음부터 틀고(`forceFromStart`), 모드 S2·S3이 Born→`Start_n`. `_defaultModeIndex` −1이라
    시전 전(정비 판)은 `Start`. 구현: `anim-overrides.mjs SKILL_STATE_CLIPS`의 `deploy` → 스킬 역할 `deploy`, `spine.js deploy`가 스킬이 켜져 있으면 그것(시뮬은 시전이
    'deploy' 이벤트보다 먼저지만 순서가 바뀌어도 같은 클립). **그 클립은 두 프레임 뒤 처음부터 다시 시작한다**(2026-12-25, 공식 클라에서 확인): 스킬 버프
    (`switch_mode_restart_fsm`)가 모드를 바꾸며 상태 기계를 지금 상태로 다시 시작하므로(`Unit.OnSwitchMode`) 배치 순간 `BornState`가 모드의 `Start_n`을 틀고, 차례 묶음의 첫 단계 `1Frame`
    (두 프레임)이 끝나 폭발 능력이 시전될 때 `AnimationEmitBehaviour`(ON_CAST_START, `forceFromStart`)가 다시 튼다(기절이면 안 틂 — `checkCanUseAbilityFlag`). BORN은 배치 1초에
    끝나 대기 클립으로 간다. 폭발 시전이 끝날 때(두 프레임 + 1초)도 같은 behaviour가 `Idle`을 처음부터 틀어, 그 앞에 시작한 공격의 클립을 끊는다(sim.md 「다른 능력이 공격 클립을 끊을 때」). 시전 이펙트(`_castEffects`)도 그때다. 재시전은 배치가 아니라서 두 프레임은 모드의 대기 클립이고 그다음 `Start_2`·`Start_3_2`. 구현: `fxmap.js STEP_CASTS`
    (이런 차례 묶음은 스킬 프리팹 전체에서 이 둘뿐), 키트의 fx `'swordStorm'`이 그 순간 → `spine.js castStep`·`fxgame.js kitFx`. 전: 둘 다 스킬이 켜질 때. [화면 미확인]
    재발 방지: `test/render/texas2-skill-fx.test.js`·`skill-mode-clips.test.js`. 디버그 아레나(Windows Chrome, 0.25배속)로 S2 사선·S3 도약 확인. 歌蕾蒂娅의 뒤에서 미끄러져 들어오는 배치는
    `Start` 클립 자체(첫 프레임 뒤 −975, 높이 0)라 원래 그렇게 그려진다(같은 아레나로 확인). 전수(같은 날, 관리자 노트): 오퍼레이터 146명의 `Start`는 수직 95·사선 11·수평 13·제자리 27이고
    렌더가 그대로 틀며, 스킨 키 표 Born은 전원 `Start`, 모드 Born 짝은 위 E의 여섯 명뿐. 배치 발동 스킬 중 시전 클립이 있는 다른 하나 伊内丝 S3
    `Start_Skill`(`skchr_ines_3/First _animKey`)은 공식에서 배치 뒤에 안 나온다(관리자 확인 2026-10-14). S3는 배치 때만 시전되므로
    S3 역할을 클립 없음(`'attack'`)으로 바꾸고 `Start_Skill`은 목록 `todo` 보류(관리자 2026-10-14 「로직을 확실히 아는 건 아니니」 — 클라가 언제 트는지 미확인) — 그동안 시뮬이 배치 다음에 시전하면 낙하를 끊고 `Start_Skill`이 나왔다(한때 착지 뒤에 잇게 했다가 되돌림). 予愿安洁莉娜 S1은 기본 모드
    S1_TakeOff(`_defaultModeIndex` 5)로 배치부터 이륙(관리자 결정 2026-10-14) — E `equip` 배치 클립 `Start_2`(위에서 내려와 떠 있음; 땅 배치 `Start`는 뒤에서 휘어 들어옴).
    아레나로 둘 다 확인. 스킬이 일으킨 【移动】의 배치 클립(같은 날): `Battle.moveRedeploy({ clip })` → 'deploy' 이벤트 4번째 칸 → 역할 `deploys`
    (`anim-overrides.mjs SKILL_STATE_CLIPS`, `spine.js deploy(key)`) — 乌尔比安 S3 닻으로 `Skill_3_ReStart_A`, 【返回】 `Skill_3_Back`, 닻이 자기 칸이거나 옮길 칸이 없으면
    제자리 【이동】의 `here` → `Skill_3_ReStart_B`(2026-11-07부터 시전 끝의 'deploy' 이벤트로, 전에는 닻을 던질 때 'anchor' fx의 `redeploy`; 어느 노드가 트는지 [추정·미조사: 클라 노드 안 읽음]). 赤刃明霄陈 S2(`_animKey "Skill_2_Begin"`·`_endAnimKey "Skill_2_Disappear"`, 재등장 모드
    S2Respawn Born→`Start_2`): 키트 새 fx 'chen3Vanish'·'chen3Respawn'의 `form` → `FORMS` `vanish`(`Skill_2_Begin` 뒤 마지막 프레임 유지 `hold`, 나갈 때 `Start_2`; 2026-12-25부터 — 끝 클립 `Skill_2_Disappear`는 능력의 시전이 끝날 때 트는 것이라 베는 동안이 아니고, 두 클립 모두 그 동안 그려지는 것이 없다. 전에는 `Skill_2_Disappear`까지 이어 틀고 그 끝 자세로 서 있었다),
    S2 역할은 평소 `Attack`(그동안 재등장 뒤 6초 공격이 `Skill_2_Disappear`였음). 새 fx 두 종은 골든 fx 개수만 움직임. [화면 미확인]
  - **F** 모드의 `Die` 짝: 스킬이 바꾼 모드가 `Die`를 제 클립과 짝지음 → 그 스킬 중 쓰러지면 그 클립. 구현(2026-10-14): `anim-overrides.mjs SKILL_STATE_CLIPS` →
    스킬 역할의 `die`, `spine.js dieClip`이 스킬 모드 중(켜짐·吟唱·End 클립, 그리고 시뮬이 'die' 바로 앞에 스킬을 끄므로 같은 프레임에 꺼진 것)이면 그것.
    위를 보던 오퍼레이터가 앞 모델로 바뀌어 쓰러질 때는 `units.js _dieSkill`이 넘김. 予愿安洁莉娜 S1·S2·S3 `Skill_n_Die`, 乌尔比安 S2 `Skill_2_Die`, 缇比 S1·S2 `Die_2`.
    같은 표의 `stun`: 迷迭香 S3 중 기절 = `Stun_Skill_3`(모드 S3의 animator hooker만 Stun을 바꿈). [화면 미확인]
  - **D** 구현(2026-10-14): 스킬 도중 바뀌는 모드는 키트가 그 순간 fx에 `form`을 싣고(`unit.form`도) `FORMS`가 스킬 역할을 그 모드의 클립으로 바꾸며, `endsWithSkill`이면
    스킬이 꺼질 때 뷰가 형태를 지운다(End 클립은 그 모드 것으로 고른 뒤; 시뮬은 fx 없이 `unit.form`만 지움). 寒芒克洛丝 S2 40타 뒤 4연사(기존 'quadShot' → 모드 S2_Sub
    `Skill_Loop_2`), 维什戴尔 S2 과부하(새 fx 'wisdelOverload': 모드 S2_Overload — `Skill_2_Overload_Begin`을 전환 클립으로, `_Idle`·`_Loop`, 스킬 끝은 `_End` — I의 믹스 두 줄을 이렇게
    대신함), 佩佩 S3 사거리 최대(새 fx 'rangeMax': `Skill_3_Loop_A`→`_B`, 버프 `pepe_s3_range_max`의 `_hookSettings`). 새 fx 두 종은 골든의 fx 개수만 움직임.
    시전 순간에 정해지는 변형은 'skill' 이벤트 4번째 칸(키트 `castVariant`, `skills.js _evOn`) → 역할 `variants`(`anim-overrides.mjs SKILL_VARIANTS`): 灵知 S2를 충전을
    다 모아 쓰면 `Skill_3`(모드 S2+), 缄默德克萨斯 S3 재시전(德克萨斯传统)은 `Start_3_2`. 丰川祥子 S2: 장착하면 피아노 모드 S2_Atk(`_defaultModeIndex` 2, E의 `equip`:
    `Skill_2_Start`·`_Idle_A`·`_Loop_A`, 저지 공격도 그것), 오르간은 키트 'spGain' fx의 `form` `'organ'`(`_Idle_B`·`_Loop_B`), 시전 클립은 `_beginAnim "Skill_2_Trans_B"` —
    피아노 모드가 `Trans_A`로 바꾸므로 피아노에서 `Trans_A`, 오르간에서(변형 `fromOrgan`) `Trans_B`. [화면 미확인]
    모드의 재능 능력: 시뮬이 'atk' 5번째 칸으로 알리는 다른 능력의 공격(`Battle.forceAttack({ signal })`, 재능 'T.1') → 역할 `signals`(`anim-overrides.mjs SIGNAL_CLIPS`,
    `spine.js _signalStrike`: 그 클립을 타격 프레임부터 한 번, 휘두름 위에) — 圣约送葬人 受选之人 추가 사격 `Attack_B`(S2·S3 `Skill_n_Attack_B`, charpack
    `Modes/*/Body/Talents/1`). [화면 미확인]
  - **H** 深靛 秘术师 저장(대상이 없어 공격 대신 에너지 하나): 기본 모드 공격 행동의 `Attack_Charge` — 시뮬이 저장마다 fx 'mysticStore' `{ signal: 'store' }`(秘术师 전원,
    골든 fx 개수만 움직임) → `units.js onSignal` → `spine.js signalSwing`(역할 `signals.store` 클립을 공격 간격에 맞춰 한 번). [화면 미확인]
  - **H+J** 焰尾 S3 중 前锋剑术(회피 뒤 강화 일격): 모드 S3 공격 트리거 묶음의 재능 공격 키 `Skill_3_Attack_2` = 스킨 키 표의 클립 `Skill_2_Attack_2` — 키트 'riposte' fx에
    `signal: 'riposte', strike: 1`(타격 순간, 이벤트 수 그대로) → 그 클립을 타격 프레임부터(`_signalStrike`). 기본 모드의 같은 공격은 `Attack`이라 그대로. [화면 미확인]
  - **H** 무에나(char_4064_mlynar) 해방자: 기본 모드의 공격 능력이 피해 없는 `Body/AnimAttack`(`_animKey "Idle_2"`)이지만, 공식 판에서는 스킬 밖이면 사거리에 적이
    들어와도 서 있는 `Idle` 그대로다(관리자 제보 2026-10-30). 그래서 스킬 밖 대상 유무로 `Idle_2`를 되풀이하던 형태 `watch`(`ai.js watchForm`, fx 'watch')를
    지웠다 — `Idle_2`는 `clip-coverage-list.js`의 `none`. 이 모드에서 그 능력이 왜 돌지 않는지는 클라에서 보지 않았다.
  - **G** 新约能天使 S3 시작 포격 `Skill_3_Skill`(모드 S3 공격 트리거 묶음의 S3FireToToken): 키트 'airstrike' fx에 `signal: 'fireToToken'`(이벤트 수 그대로) →
    같은 `signalSwing`, 스킬 begin이 끝난 뒤. `Skill_1_Close`(S1 수동 정지 뒤의 몰아 쏘기)는 `none` — 이 모드엔 수동 정지가 없음(스킬을 멈추는 클라 메시지 없음,
    `skills.js stop()` 호출처 없음). [화면 미확인]
  - **G** 凯尔希·思衡托 S3 운반(CN 클라): 이륙 `Skill_3_Restart_Begin`(1 s)의 OnAttack(0.667 s)에서 비행 투사체가 나간다 → 시뮬도 운반 시작 뒤 `TAKEOFF_PRE` 0.667 s
    동안 제자리(공격 없음 — 공식 클라에서 확인 2026-11-17, rules/diy.md 「켈시 에스페란타 S3 운반 이륙」)에서 이륙 클립(fx 'kalts2Takeoff' `{ signal: 'takeoff', t: 1 }` — fx의 `t`는 그 행동 시간, 여기선 클립 제 속도), 그 뒤 숨고 비행
    (그동안은 즉시 숨었음, 키트 [ASSUMED]였던 부분). 착지는 【移动】 클립 키 `land` → `Skill_3_Restart_End`. 골든 변화 없음(코퍼스에 닻과 함께 S3 쓰는 시나리오 없음). [화면 미확인]
  - **G** 予愿安洁莉娜 S3가 처음 칸 밖에서 끝나면 복귀 비행(Comback)이 `Skill_3_Restart_Begin`으로 시작 [추정: 어느 노드가 트는지] — 키트 'aglnaFlight' 켜짐 fx의
    `signal: 'comeback'`, 스킬이 끝나는 그 프레임의 신호 클립이 `Skill_3_End`를 대신한다(`spine.js setSkill`). [화면 미확인]
    2026-10-23(르무엔 S2 채널)부터 2026-12-14까지 실제 판에서는 안 틀었다: `app.js`가 fx의 `on`을 늘 채널 잡기(`holdSignal`)로 넘겨 채널 없는 신호가 버려졌다 —
    이제 fx는 `UnitView.onSignalFx` 한 곳으로 넘어가고 `on`은 역할이 그 신호의 채널을 가질 때만 채널이다(아래 「스킬 중 공격 클립」 실버애쉬 더 레인프로스트).
    재발 방지: `test/render/skill-mode-clips.test.js` 「予愿安洁莉娜 S3 ending away」(fx를 그대로 넘김).
  - **G** 스킬 프리팹 연출. 泥岩 S3 휴면(`skchr_mudrok_3/SleepAura` `_default {Skill_2_Begin, Skill_2_Sleep, Skill_2_Awake}`): 키트 'stone'·'rockfall' fx에
    `form`(`'dormant'`/null) → `FORMS.char_311_mudrok`(뒤 모델엔 세 클립이 없어 `Skill_2_Idle`로 잠듦 — 형태 `idle`은 클립 목록 중 그 골격에 있는 첫 것).
    歌蕾蒂娅 S3(`skchr_glady_3` 순차 능력: Chant `Skill_3_Startup` → 모드 S3 Idle→`Skill_3_Chant` → FinalAttack `_default {Skill_3_Begin, _Loop, _End}`):
    역할 begin `Skill_3_Startup`·idle `Skill_3_Chant`·공격은 평소 `Attack`(`via: 'attack'`)·end는 FinalAttack 세 클립을 차례로(`spine.js _skillEnd`, 역할 `end`가
    배열 — 2026-11-16부터 손 표가 아니라 키에서, 아래 「스킬 끝 채널의 루프」). 끝의 당김은 시뮬이 스킬 끝 순간에 하고 렌더는 그때 세 클립을 시작한다
    [추정·화면: 끝 묶음이 스킬 끝 순간에 시작하는지 공식 화면과 나란히 안 봄]. S3 중엔 일반 공격이 없다(2026-10-14 관리자 결정, `sim.md` 「歌蕾蒂娅 S3」) —
    `Skill_3_Startup` 뒤 `Skill_3_Chant`가 스킬 끝까지. [화면 미확인]
  - **H** 재능·특성 상태. 风丸 傀儡师: 替身으로 바뀔 때 `Die_2`→`Start_B`, 돌아올 때 `Die_B`→`Start`(charpack `CommonAbilities` `kazema[switch2stand]`·
    `[switch2normal]` 순차 묶음) — `FORMS`의 `change`·`leave`가 클립 배열이면 차례로 튼다(`spine.js _change`). 시뮬 전환(`professions.js DOLL_SWITCH`)도 두 클립 길이인
    2 s(`sim.md` 「傀儡师 전환 2 s」). 归溟幽灵鲨도 같은 모양(2026-10-22): 바뀔 때 `Die`→`Start_B`, 돌아올 때 `Die_B`→`Start_2`(charpack `CommonAbilities` `ghost2[switch2stand]` Die2Stand·StandBorn, `[switch2normal]` Die2Normal·StandBorn의 `_animKey`) — 전엔 `Start_B` 하나에 `Die_B`를 替身 끝 1초에 뒀다(GitHub #44 때 모양). 늦게 받은 전환 fx는 이미 끝났을 클립을 앞에서부터 뺀다(`units.js setForm`). 부활로 替身이 끝날 때도 `Die_B`→`Start_2` [추정]. 烛煌 绝处重燃: 쓰러짐 `Revive_Begin`→`Revive_Idle`, 일어남 `Revive_End` — 키트의 'downed'·'revive' fx에
    `form`(`'downed'`/null)을 실어 `FORMS.char_1040_blaze2`로(이벤트 수는 그대로), 쓰러진 채 쓰러지면(`endsOnDeath`) 형태가 끝나고 `Die`. [화면 미확인]
  - **I** 믹스 전환: chararts `SpineAnimator._mixSettings` — 클립 A→B 사이에 끼우는 클립.
    트는 법(2026-12-09, 공식 클라에서 확인): `SpineAnimator.PlayAnimation`이 새 클립을 틀 때 `TryApplyCustomMixAnimSettings`가 표를 훑어 지금 트랙의
    클립 이름이 줄의 `sourceAnimName`(`acceptAllSource`면 아무것)이고 새 클립이 `targetAnimName`이면 그 줄의 클립을 틀고(`SetAnimation`, 반복 없음) 새 클립을
    그 뒤에 잇는다(`AddAnimation`, 지연 0) — 돌려주는 시간은 새 클립의 것 그대로. 그래서 쉬는 클립에서 공격 클립으로 가는 줄은 「쉬다가 하는 공격」의 시작,
    공격 클립에서 쉬는 클립으로 가는 줄은 공격이 그칠 때의 끝이다(공격 클립이 이어지면 원천이 공격 클립이라 안 틂). 구현: `anim-keys.mjs`가 ThreePart가 아닌
    공격의 Idle → 공격 줄을 공격 역할의 `attackBegin`(+ 비어 있던 `begin`·`end`를 채움, 이름 짐작이 맨 `Attack`을 고른 골든글로우 `char_377_gdglow`
    `Attack_Start`·`Attack_End`), 스킬 모드의 Idle 짝 ↔ 공격 줄을 스킬 역할의 `attackBegin`·`attackEnd`(골든글로우 S1 `Skill_Start`·`Skill_End`)로 주고,
    `spine.js _firstBegin`이 시뮬이 쉬다가 한다고 알린 휘두름(아래)에 begin을 앞에 붙이며, 공격 모드가 끝날 때
    `end`·`attackEnd`를 튼다. 같은 줄로 맨 공격의 믹스 begin을 휘두름에 안 틀던 니어 더 래디언트 나이트(`char_1014_nearl2`)·파투스(`char_430_fartth`)
    `Attack_Begin`도 쉬다가 하는 공격에 나온다. 시뮬도 믹스로 늦어지는 타격을 센다(2026-12-12, `sim.md` 「일반 공격 타이밍」 스킨 믹스 클립): 쉬다가 하는 첫 휘두름의 전딜이
    (믹스 + `OnAttack`) × 배율이고 'swing' 8번째 칸 1로 알려, `_firstBegin`이 그 알림으로만 begin을 붙인다(이 셋은 공격 상태 안의 휘두름에 믹스가 없음 — `_endAnimKey`가 없어 Idle로 안 돌아감;
    전에는 공격 모드 밖에서 `FIRST_ATTACK_GAP` 넘게 쉰 휘두름에도 붙여, 배율 상한이 없어 휘두름이 이어지는 이 셋에도 알림 없는 begin이 나올 수 있었다).
    모드 전환 뒤 첫 휘두름의 믹스(2026-12-12, `sim.md` 같은 절 「모드 전환도」): 시뮬이 'swing' 14번째 칸에 믹스가 나온 트랙의 클립 이름을 싣고, 화면은
    매니페스트 `anims.mix`(`anim-keys.mjs mixTable`: 스킨 표의 줄 중 세 클립이 스켈레톤에 있고 대상에 `OnAttack`이 있는 것, { 대상: { 원천: 믹스 클립 } })에서
    그 믹스 클립을 찾아 begin처럼 앞에 붙인다(`spine.js _mixBegin`, 아래 방향 클립은 제 줄 먼저 — 아코르트 S2 `Attack` → `Skill_2_Begin` → `Skill_2_Loop`, 끝나면 `Skill_2_End` → `Attack`).
    대체 시전의 휘두름은 13번째 칸의 클립 이름(시전 기록 `cast.clip`·`cast.full.clip`)을 역할 클립 대신 튼다(스켈레톤에 없으면 — 다른 키 표의 스킨 — 역할의 것).
    시험 `test/render/mix-attack-begin.test.js`, `attack-swing.test.js`, `anim-keys.test.js` 「澄闪」. 재발 방지: `test/render/clip-coverage.test.js`(목록에서 지운 넷),
    `test/render/mix-attack-begin.test.js` 「every mix the sim times」(데이터 `mixFrom` 전수 ↔ 매니페스트 `anims.mix`), `test/render/attack-swing.test.js` 「every clip a 'replace' cast names」. [화면 미확인]
  - **J** 스킨 키 표: chararts `SpineAnimator._animations`(키 → 클립 이름). 클라는 능력·모드의 **키**로만 튼다(`PlayAnimationInternal` → `GetAnimationData`).
    역할 추출(`anim-roles.mjs`, 이름 추측)은 이 표를 안 읽는다. 안젤리나·焰尾(`skills[]`가 한 칸 밀려 주 스킬 S3가 일반 공격 클립)·塞雷娅(S1·S2가 S3 钙质化
    클립)는 `anim-overrides.mjs`로 고쳤다 [화면 미확인]. 전 오퍼레이터 EN 표에서 `Born`→`Start` 말고 이름이 바뀌는 모델은 18명인데, 이름 추측을 키 이름에 돌리고 표로 바꾸는
    방식은 焰尾만 맞고 德克萨斯·雷蛇·艾丝黛尔·幽灵鲨·望 등을 틀리게 해(키 자체가 스킬 번호와 어긋난 모델도 있음 — 안젤리나 S2 키 `Skill_1_*`) 버렸다.
    근본 해결은 역할을 클라의 키(스킬 `_default`·`_animKey`·모드 짝)에서 읽고 이 표로 클립 이름을 얻는 추출이다(관리자 노트 2026-10-14).
    추출(2026-10-23, 진행 중): `tools/local-extract/anim_keys.py`가 오퍼레이터마다 스킨 키 표·믹스, 모드의 짝·`_combat`·능력 키(`_animKey`·`_endAnimKey`·위/아래,
    ThreePart begin/oneshot/end, 채널 `_default`, `AnimationEmitBehaviour`), 스킬 프리팹의 `_beginAnim`·`_defaultModeIndex`·switch_mode를 읽어
    `.cache/anim-keys.json`에 쓴다 — 클라 전용 표라 추적하지 않는다(관리자 결정 2026-10-22). `tools/assets/anim-keys.mjs keyRoles`가 그 키로 역할을 만든다(규칙은
    파일 머리, 테스트 `test/render/anim-keys.test.js`). 지금 역할과 대조(146명 289모델): 대기·배치·쓰러짐·공격은 거의 같고, 차이는 스킬에 몰린다 — 가장 큰
    무리는 클라 프리팹에 클립을 트는 능력이 없는 공용·버프 스킬(白面鸮 S1 `skcom_heal_up`·德克萨斯 S1 `skcom_charge_cost`·星熊 S1/S2·蛇屠箱 S1 `skcom_def_up` 등)에
    이름 추측이 다른 스킬의 클립을 준 것이다.
    매니페스트 첫 단계(2026-10-23): `spine.mjs`가 오퍼레이터 모델에 `overlayKeyRoles`를 얹는다 — 대기·배치·쓰러짐, 그리고 **클립이 확실히 없는 스킬**(시작 클립·클립 있는
    자기 능력이 없고, 모드가 없거나 평타 키로 공격하며 Idle 짝이 없음)을 평타 역할(`via: 'attack'`)로. 22명이 바뀜: 德克萨斯·雷蛇·白面鸮·星熊(S1·S2)·拉普兰德·蛇屠箱·
    银灰·地灵·莫斯提马·风笛·送葬人·泥岩·寒檀·莱恩哈特·泡泡·耶拉·洛洛·跃跃·录武官·灰毫·水月·刺玫의 S1 — 모두 지금까지 다른 스킬(대개 S2·S3)의 클립을 틀었다
    (관리자 결정: 차이가 나면 클라 데이터 기준). 그 밖의 스킬은 이름 추측 + 손 표 그대로이고, 손 표가 그 뒤에 적용된다. 판정하며 고친 하나: 水月은 모드가
    [Default, T1, S1, S2]라 S2 = 모드 `S1`의 공격 `Skill_1`(공격마다, `strike`), S3 = 모드 `S2`(`Skill_2_Start`·`_Loop`·`_Idle`·`_End`) — 그동안 S2가 `Skill_2_*`, S3가
    클립 없음이었다(`anim-overrides.mjs`). 키 표가 없는 곳(클라 없는 클라우드·기여자)에서는 `fetch-assets`가 오퍼레이터 역할을 커밋된 `data/assets.json`에서 그대로
    가져와 같은 바이트를 만든다(관리자 결정 2026-10-23) — 그래서 손 표·키 규칙의 변경은 키 표가 있는 곳에서 다시 만들어야 매니페스트에 들어간다. [화면 미확인]
    둘째 단계(2026-10-23): 모든 스킬을 키로 얹는다(`KEY_ROLE_HOLD`만 이름 추측 + 손 표: 乌尔比安 S3 부활 모드, 予愿安洁莉娜 S3 `RestoreAbility`, 卡涅利安 충전 단계별
    `_Enhance` 모드). 키 규칙에 더한 것: 모드 ThreePart의 begin은 첫 공격에만(`firstAttackBegin`), 그 `_endAnimKey`는 스킬 idle이 있으면 공격 묶음 끝(`attackEnd`)·
    없으면 `end`; 스킬 자신의 ThreePart begin이 시전 begin(信仰搅拌机 S1·雪猎 S2); 이름이 `…End…`인 능력이 스킬 끝(锏 S3 `EndAttack`); 모드 Idle 짝으로 끝나는 한 번
    시전 뒤 자기 클립으로 공격하는 모드면 시전이 begin(余 S3 `CastAnimation`); 모드 Idle 짝을 붙드는 채널 + 클립 있는 다른 능력이면 채널이 자세·그 능력이 공격(望 S3
    `SpawnAnim`); `_defaultModeIndex`가 자기 모드인 스킬은 그 모드가 배치부터의 상태(E `equip`)라 스킬 클립이 아님(望 S2·琳琅诗怀雅 S1/S2·引星棘刺 S3) — 단 스킬 버프가 끝에 모드 0으로 돌리면(스킬 `mode` 0: 레싱 S2 `lessng_s2[switch_mode]` ON_BUFF_FINISH) 그 모드는 스킬의 창이라 스킬 역할(Born→`Start_2`·`Skill_2_Idle`·`Skill_2_Loop`, 끝 = 스킨 믹스 `Skill_2_End`; `anim-keys.mjs modeEndsWithSkill`, 2026-12-14 — 시뮬이 그 창을 스킬로 돌림: `sim.md` 「배치 뒤 지속 패시브의 창」; 재발 방지: `test/render/lessng-s2-window.test.js`);
    `AnimationEmitBehaviour`가 시작에 트는 클립이 begin(缄默德克萨斯 `Start_n`); 방향별 모드(灰毫 `S2(U)/(D)/(LR)`)는 이 뼈대에 공격 클립이 있는 것 — 앞 `(LR)`·뒤 `(U)`;
    모드의 `FirstAttack`(베토치키 S2, 통째로 다른 첫 공격)은 역할의 `signals`로, 시뮬이 그 신호로 알린 휘두름 전체가 그 클립이다(`spine.js swing`, 2026-11-07; 시전 begin 없음, 신호 클립을 휘두름 처음부터 트는 것은 무스 재능 `Attack_2`도 같음, `sim.md` 「일반 공격 타이밍」); `_animKey ""`인 공격 능력이 모드에 그것뿐이면 자세(信仰搅拌机 Sk3).
    시전 begin도 고유 Idle도 없이 모드 공격 클립으로 공격하는 스킬(역할 `modeAttack`, 34개 — 에벤홀츠 S3 `Skill_3_A`·실버애쉬 S3 `Skill` 등)은 시전 순간 클립을 틀지 않고 첫 공격을 기다린다(2026-11-07, `spine.js setSkill`; 전에는 적이 없어도 공격 클립을 한 번 틂. 공식 클라에서 확인: 그 모드 프리팹에 시작 클립 없음, 공식 화면 대조 안 함). 즉발 스킬이 자기 클립을 한 번 트는 것은 그대로.
    이걸로 바뀐 것(앞·뒤 각 9~10모델, 클라 기준 — 관리자 결정): 风笛 S2 = `Skill` 한 번·S3 = 모드 공격 `Skill_2_Loop`(그동안 뒤바뀜, `Skill_2_Begin/End`는 어떤 키도
    부르지 않음); 琳琅诗怀雅 S1·S2 시전 클립 없음(치유·소환 때 `Skill_1`·`Skill_2`는 공격 신호 그대로); 送葬人 S2 시전 begin 없음(첫 공격만 `Skill_Right_Begin`);
    어떤 키도 부르지 않는 begin/end를 지움 — 维什戴尔 S2 end·海霓 S2·哈洛德 S2 end·异客 S2·菲莱 S2 begin(뒤)(버프 템플릿 `PlayUnitAnimation` 13개도 Idle·Default뿐);
    引星棘刺 S3 스킬 idle(배치부터의 equip idle과 같은 클립). 키와 같아진 손 표 `SKILL_CLIP_OVERRIDES` 줄 — 宴 S2·莫斯提马·灵知 S3·焰影苇草 S3·缄默德克萨斯·银灰 S2·
    安洁莉娜·焰尾·予愿安洁莉娜 S1·塞雷娅·耀骑士临光 S2·水月 S3 — 과 `FIRST_ATTACK_BEGIN` 送葬人 줄은 지웠다(지워도 매니페스트 같음). [화면 미확인]
    셋째 단계(2026-10-23): 나머지 손 표도 키에서(`anim-keys.mjs keyTables` → `anim-overrides.mjs`의 같은 적용 함수 `put*`, 손 줄은 그 뒤). 추출이 능력 묶음을 더
    읽는다 — `AbilityRandomGroup`(`_abilities`·`_selectMethod`·`_diffFromLastOneIfNotFirst`), 순차 `AbilitySelectableGroup`(`_abilityConfigs`·`_selectAbilitySequentially`),
    `UberAnimationEffectEmitter._replaceGroup`·`_loopType`(0 LOOP·1 RANDOM). 규칙: B 차례 = 공격 능력이 든 묶음(무작위 0 → `random`, 「직전과 다르게」면 `other`;
    Loop 1 → `loop` `from: 1`; 순차 → `loop`) 또는 그 능력의 `_replaceGroup`(같은 클립이 두 번이면 한 번으로 — 山); A `combat` = 모드 `_combat` 능력의 클립이 그 모드
    공격과 다를 때(묶음이면 자식들 — 仇白); U `up` = 공격·스킬 능력의 `_upAnimKey`; E `equip` = `_defaultModeIndex` 모드의 Born·Idle 짝과 공격(이륙 모드 `…_TakeOff`면
    그 한 번 공격이 배치 클립 — 予愿安洁莉娜 S1); F = 스킬 모드의 Die·Stun·Born 짝(Stun→Die 짝은 안 그림 — 耀骑士临光 S2); C 공격 역할 `firstBegin` = 기본 모드
    ThreePart의 첫 공격 begin; 자세 = 스킬 자신의 채널 옆에서도 모드 공격이 `_animKey ""`이면(薄绿 S2·小满 S2 — `MODE_STANCE`가 하던 것). 공격 역할 쪽 줄은 키의
    공격이 이름 추측과 같은 클립일 때만 얹는다 — 다른 것은 기본 모드에 공격이 없는 阵法术师 6명(키는 공격 없음, 역할은 스킬 클립 대체)·玛恩纳 `Idle_2`(공식은 `Idle` 그대로,
    위 H)·丰川祥子 `Combat`(그래서 `COMBAT_CLIPS` 그 줄은 남김)·灰毫 근접/원거리 짝(FORTRESS)뿐이고, 같은 곳은 begin·loop·end가 모두 같다.
    손 표에서 지운 것: `ATTACK_ALTS` 11명·`UP_CLIPS` 3명·`EQUIP_ROLES` 6줄·`MODE_STANCE` 3명 전부(빈 표 넷은 없앴다), `COMBAT_CLIPS` 丰川祥子 말고 전부, `SKILL_STATE_CLIPS`의
    die·stun·deploy(남은 것은 시뮬 키의 【移动】 `deploys` — 乌尔比安 S3·凯尔希·思衡托 S3), `FIRST_ATTACK_BEGIN` 歌蕾蒂娅 S2 말고 전부(그 S2는 `SKILL_CLIP_OVERRIDES`
    손 줄이 키 역할을 통째로 바꾸므로). 지운 뒤 매니페스트에서 바뀐 것(클라 기준, 결정 4): 引星棘刺 S3를 들면 배치부터 공격이 `Skill_3_Loop`(모드 S3 `Body/Attack`
    — 스킬 밖에서도), 予愿安洁莉娜 S1 스킬 역할 `deploy` `Start_2`(S1 모드 Born 짝, 배치 클립은 전부터 equip `Start_2`), 평타 대체 스킬 伊内丝 S3·蕾缪安 S2가
    공격 역할의 `combat`·`firstBegin`을 복사로 함께 가짐(렌더는 `via: 'attack'`을 공격 역할로 그리므로 화면 같음). [화면 미확인]
    `KEY_ROLE_HOLD`도 비웠다(같은 날): 이름이 `Restore…`인 능력은 시전이 아니다(予愿安洁莉娜 S3 `RestoreAbility` = 복귀 비행, G의 신호 클립) — 모드 S3 공격과 이륙·착지
    모드로 지금 클립 그대로; 스킬 모드 옆 `<모드>_Respawn…` 모드(乌尔比安 S3 `S3_Respawn_A`, 스킬의 【移动】이 넣는 모드 — 어느 스킬도 이름으로 부르지 않음)가 그 스킬의
    공격·Idle 모드이고 그 앞의 한 번 시전(`AOEAttack`)이 begin — 역시 지금 클립 그대로. 卡涅利安: 스킬 버프 `billro_s_N`이 `billro_talent_enhance_mark`가 있으면
    모드 `SN_Enhance`, 없으면 `SN`으로 바꾸고, 그 표식은 `billro_talent_enhance_judge`가 쓸 수 있는 충전 ≥ 2(`maxChargeTime` 2 — 다 모음)일 때 준다 = 시뮬의 「충전
    다 모아 시전」(키트 `isCharged`). 키트가 그 시전에 `castVariant` `'charged'`를 내고(이벤트 칸만 — 골든 그대로), 역할은 키의 `SN`(`Skill_Idle`·`Skill_Loop`·
    `Skill_End`) + `anim-overrides.mjs SKILL_VARIANTS` `charged`(`Skill_2_Idle`·`_Loop`·`_End`). 그동안은 S1·S3 = `Skill_*`, S2 = `Skill_2_*`로 충전과 상관없었고,
    `Skill_Begin`·`Skill_2_Begin`(어떤 키도 안 부름, 믹스는 Idle로 가는 것뿐)을 시전에 틀었다 — 이제 목록 `none`. [화면 미확인]
    유넥티스(선발, 2026-11-04, 공식 클라에서 확인): S3 `skchr_zumama_3`는 `Hensin`(`Skill_2_Begin` 1.5초)을 시작 동작으로 한 번, 공격은 모드 S3의 `Skill_2_Loop`(아래쪽 `Skill_2_Loop_Down`). 전에는 `Skill_2_Begin`을 공격마다 틀었다(`anim-keys.mjs`: `_endAnimKey` 없는 시전도 시작 동작). 평소·S1·S2는 기본 `Idle`(본인)로 쉬고, 로봇 클립(`Skill_2_Idle`·`Skill_2_Loop`, 로봇 `S_*` 슬롯만 보임)은 S3 `Hensin` 뒤에만 — 모드 S3의 애니메이터 훅이 `Idle`→`Skill_2_Idle`, 끝은 스킨 전환 `Skill_2_Idle`→`Idle` = `Skill_2_End`. 2026-11-14 CN 플레이 제보(필드에서 “레이지 아이언하이드” 모습)로 고침: 기본 모드 오브젝트에도 `Idle`→`Skill_2_Idle` 훅 컴포넌트가 있지만 `UnitMode._animatorHooker`가 비어 있어 안 쓰인다 — 공식 클라에서 확인(`Unit.get_animatorHooker`는 지금 모드의 그 필드만 읽음). 추출이 모드 오브젝트의 모든 훅을 읽어 평소 쉬기가 로봇이었다; 이제 모드가 가리키는 훅만(산 `char_264_f12yin` 기본 모드의 빈 `_excludeAnimKeys`도 같은 꼴, 그림은 그대로). 시험 `test/render/spine-idle-slots.test.js`(모든 오퍼레이터·소환물의 쉬는 클립이 배치·공격 클립과 슬롯 절반 이상을 같이 그리는지). [화면 미확인]
    뮤엘시스(`char_249_mlyss`)의 유동체(`token_10030_mlyss_wtrman`, 소환물, 2026-11-14, 공식 클라에서 확인): 토큰 프리팹의 모드 여섯 — 0 Recharge(쓰러진 뒤의 물웅덩이, `Idle`→`Idle_2`) · 1 Default(`Idle`→`Idle_1`, `Die`→`Stun`) · 2 Melee(`A_Idle`·`A_Attack`·저지한 적 `A_Combat`·`A_Stun`) · 3 Range(`B_Idle`·`B_Attack`·`B_Combat`·`B_Stun`·`B_Die`) · 4 Range_S2(공격만 `B_Attack_2`) · 5 Melee_S3(Melee와 같음). 배치는 Recharge에서 나서 `mlyss_wtrman_t_1[trigger]`가 `mlyss_wtrman_switch`(`ReBorn` = 스킨 표 `Start`, 1초)를 시전하고 그 버프가 블랙보드 `mode` 1로 Default로 바꾼다 — 그래서 복사 전에는 `Start` 뒤 `Idle_1`로 쉬고 `Attack`으로 공격한다. 전투 중 복사는 `SwitchToMelee`·`SwitchToRange`(`Change_A`·`Change_B` 0.667초) 뒤 모드 2·3(그녀가 S3·S2 버프를 가지고 있으면 5·4, `mlyss_wtrman_switch_melee`·`_range`), 분열 복제는 `mlyss_wtrman_range[mark]`를 받고 나서 Recharge의 `mlyss_wtrman_switch_range`(`B_Start`)로 Range에 든다. 기다리러 쓰러짐은 스킨 전환(`_mixSettings`)의 그 모드 쉬기 → `Idle_2` 클립(`Die`·`A_Die`·`B_Die`), 아주 죽을 때는 모드의 `Die` 키(「소환물의 쓰러짐」). 전에는 클립 이름 추측이 Melee의 `A_Idle`을 평소 쉬기로 골라 배치·공격(`Start`·`Attack`, 물 모습)과 다른 몸을 그렸고 복사 뒤에도 클립이 그대로였다. 이제 `anim_keys.py`가 소환물 프리팹의 모드·훅 짝·공격/저지 키·모드 전환 능력과 스킨 표를 읽고(`tokens`), `anim-keys.mjs tokenKeyRoles`가 기본 모드의 `idle`과 나머지 모드의 클립 묶음(`anims.tmodes`: 전환 클립 `change`, 처음 모드에서 드는 클립 `deploy`, 쓰러짐 `die`)을 만들어, `units.js setTokenMode`가 사건 `copy`(전환 클립 뒤)·`split`(곧바로, 태어나는 클립 `B_Start`)에 그 모드를 폼으로 그리고 그녀의 스킬이 도는 동안 `<모드>_S<n>`이 있으면 그것으로(전환 클립 없이) 바꾼다. 분열 복제의 공격 이펙트도 원본 모드로(`fxgame.js copyMode`). 모델이 있는 소환물 13개 중 나머지 12개는 모드가 없거나 모드끼리 그림이 같아 그대로. 키가 없는 기계(클라우드)는 커밋된 `tmodes`를 그대로 둔다. 시험 `test/render/token-modes.test.js`, `spine-idle-slots.test.js`(모드마다 쉬기 ↔ 태어나는·공격 클립). 쓰러져 기다리는 동안(2026-12-08, 공식 클라에서 확인 — 시뮬은 2026-11-16부터 칸에 남겨 같은 복사로 다시 세움: rules/sim.md 「뮤엘시스 유동체의 쓰러짐」, 이펙트는 rules/fx.md 「뮤엘시스 유동체의 쓰러짐·모습 바뀜」): 모드 0 Recharge의 물웅덩이 몸(`Idle`→`Idle_2`)으로 그 칸에 남는다. 들어가는 클립은 스킨 `_mixSettings`의 쓰러진 순간 클립 → `Idle_2` 짝 — `Idle_1`·`Attack` → `Die`, `A_Idle`·`A_Attack`·`A_Combat` → `A_Die`, `B_Idle`·`B_Attack`·`B_Combat` → `B_Die`, 기절 중이거나 `B_Attack_2`(그녀 S2의 원거리)에서는 짝이 없어 곧바로 `Idle_2`. 다시 설 때는 Recharge의 전환 시전(`_preDelay` 1초) 클립 — `mlyss_wtrman_switch` `ReBorn`(= `Start`)·`_switch_melee` `A_Start`·`_switch_range` `B_Start` — 이 복귀 동작이라 배치 클립·낙하를 다시 안 틀고, 선 뒤 복사한 모드(그녀 스킬 중이면 `<모드>_S<n>`)로 곧바로 돌아간다. 키트가 'manifoldDown'에 형태 `Recharge`, 다시 서는 'manifoldUp'에 `rise_Default`·`rise_Melee`·`rise_Range`를 싣고(`unit.form`도 — 나중에 만든 뷰), 아래 「쓰러져 칸에서 기다리는 소환물」의 길이 그린다. 다른 유동체가 서서 기다림이 끝나면(키트 `endDown`) 'manifoldGone'(형태 null)으로 사라진다. 그동안은 쓰러질 때 사라졌다가 다시 설 때 배치처럼 나타났다. 시험 `test/render/token-modes.test.js`(쓰러짐·부활·끝), `test/content/tokens_summons.test.js`(사건의 형태). [화면 미확인]
    비비아나(선발, 2026-11-04, 공식 클라에서 확인): S1 `skchr_vvana_1`은 시작 클립이 없고(`_playSkillBeginAnim` 0), 보통 시전 `S1_Attack2`는 공격 클립(`Attack`, 아래쪽 `Attack_Down`), 충전 둘을 쓰는 시전 `S1_Attack`은 `Skill_1_Attack`(변형 `charged`, 공격이 틂). 모드 `S1`의 `Idle`→`Skill_1_Idle`은 蓄力 상태라 키트 fx `vvanaCharge`의 형태 `charged`로 그린다(들어갈 때 `Skill_1_Begin`). 길이·타격은 세 클립이 같아 전투는 그대로. [화면 미확인]
    비비아나(선발, 2026-11-03): S3의 `vvana_s_3`가 배치 뒤 둘째 시전부터(`vvana_s_3[check]`의 `vvana_s_3_enhance_mark`) 모드 4 S3_2(Attack→`Skill_3_Attack_B`,
    Idle→`Skill_3_Idle_B`, 스킨 믹스로 끝 `Skill_3_End_B`)로, 그 시전은 교체 짝 `Skill_3_Begin_A`→`Skill_3_Begin_B` — 키트 `castVariant` `'later'` + `SKILL_VARIANTS`
    `later`(D의 `_B` 넷 todo를 지움). 이펙트는 `fx.md` 「선발 페넌스·로고스·비비아나 키트 순간 이펙트」. [화면 미확인]
  - 로컬 클라에서 뽑은 소환물 모델(`spineLocal`)도 프리팹 모드의 클립(`tmodes`)을 갖는다(2026-12-10): 전에는 `anim_keys.py tokens_of`와 `localSpineMeta`가 웹 모델만 봐서, 로컬 모델을 쓰는 서버에서 유동체가 늘 `A_Idle`로 쉬고 복제 뒤 모드도 안 그려졌으며 네크라스의 「비탄의 하인」 특수 형태가 일반 형태로 그려졌다. 재발 방지: `test/render/token-modes.test.js`, `test/local-token-models.test.js`(커밋된 메타데이터 = 키 표로 다시 만든 것). 공격이 3단 채널 하나인 모드는 `channel` 역할을 갖고, 이름으로 짐작한 `skill` 역할이 그 클립이면 지운다(네크라스의 「비탄의 하인」 Skill 모드 — `fx.md` 「선발 네크라스의 소환물·S1·S2 이펙트」).
  - **쓰러져 칸에서 기다리는 소환물**(`RallyPoint`, 2026-12-10, 공식 클라에서 확인 — 토큰 프리팹·스킨 표): 비질의 늑대 무리(`token_10028_vigil_wolf`)·뮤엘시스 유동체·체리 3호(`token_10037_mitm_trshrb`)는 프리팹의 첫 모드(Recharge, 체리 3호는 Reborn)로 칸에 남는다. 그 모드의 `Idle`(셋 다 `Idle_2`)로 쉬고, 들어가는 클립은 스킨 `_mixSettings`의 쓰러진 순간 클립 → `Idle_2` 짝(늑대 무리는 `Idle_1`·`Attack` → `Die`, 기절에서는 짝이 없어 곧바로), 다시 설 때는 그 모드에서 나가는 전환 능력의 클립(늑대 무리 `vigil_wolf_switch` `ReBorn` = `Start`, `_preDelay` 1초)이 복귀 동작이라 낙하·배치 클립을 다시 안 튼다. 늑대 무리의 첫 배치도 같은 시전이고 클립이 배치 클립과 같은 `Start`라 전부터 맞았다. 클립은 손으로 적지 않는다: `anim-keys.mjs tokenKeyRoles`가 키 표에서 `anims.wait`(`idle`·`mix`·돌아올 모드별 `rise`)를 만들고 `units.js waitForms`가 형태 `<첫 모드>`·`rise_<모드>`(`stands`·`quiet`)로 편다; 시뮬은 그 이름을 `unit.form`과 사건의 `form`에 싣는다(늑대 무리는 `tokens.js WOLF_FORMS` — 'wolfShadowLost'·'wolfSwitch'·'wolfTacEnd'). 전에는 늑대 무리가 쓰러지면 사라졌다가 배치처럼 다시 나타났고, 유동체·체리 3호는 `FORMS`에 손으로 적은 표였다(체리 3호는 기절 중에 쓰러져도 `Die`를 틀었다). 비질이 떠나면(형태 null) 기다리던 몸이 그 모드의 `Die`(늑대 무리 `Idle_2`)로 쓰러진다(「소환물의 쓰러짐」). 재발 방지: 원인 제거(키 표가 정함), `test/render/token-modes.test.js` 「the summons that wait on their tile」·「狼群 fallen」, `test/content/kits_alt_t3.test.js` 「狼群 战术点形态」. [화면 미확인]
  - **G** 蕾缪安 S2 조준(2026-10-23, 클라 `skchr_lemuen_2` `_playSkillBeginAnim` 0·charpack `Modes/S2/Body/M2Attack` = `Normal` ThreePart `Attack_Begin`/`Attack_Loop` +
    `Aim` 채널 `_default {Skill_2_Begin, Skill_2_Idle, Skill_2_End}`): 시전 클립 없음, 공격은 평소 클립(`'attack'`), 조준 동안만 채널 — 키트가 조준 시작·끝(사격이든 대상을
    잃었든)에 그리지 않는 fx 'lemuenAim' `{ signal: 'aim', on: 1 | 0 }`(골든 fx 개수만 움직임) → `units.js onSignal` → `spine.js holdSignal`(켜면 begin 뒤 loop 유지, 끄면
    end를 스킬 End처럼 끝까지). 역할은 `anim-overrides.mjs SIGNAL_CLIPS`의 값이 `{ begin, loop, end }`인 신호. 그동안은 시전에 `Skill_2_Begin`, 공격마다 `Skill_2_Idle`이었다. [화면 미확인]
  - 평타로 싸우는 스킬(`via: 'attack'`)은 시전·끝 클립이 없다(2026-10-23): 역할이 평타 역할에서 물려받은 begin/end(`Attack_Begin`·`Attack_End`)를 `spine.js _castOf`가
    시전·끝 클립으로 치지 않는다 — 耀骑士临光 S2·远牙 S1/S2·凯尔希·思衡托 S1·蕾缪安 S2가 시전 순간 `Attack_Begin`, 끝에 `Attack_End`를 틀었다(넷 다 스킬 프리팹에
    클립을 트는 능력·`_beginAnim`이 없음). 자기 begin이 따로 있는 `via: 'attack'`(歌蕾蒂娅 S3 `Skill_3_Startup`)은 그대로. [화면 미확인]
  - 데겐블레허 S3 베기 중 모델이 사라지는 것(2026-11-05 확인): 렌더 오류가 아니라 클립 자료다. 클라 능력 `MultiAttack/Damage`·`Pull`이 부르는 `Skill_3_Loop`는 앞·뒤 모델 모두 몸 슬롯을 전부 숨기고 `C_EX_Skill` 슬롯 하나만 남긴다. 디버그 아레나 2배속에서 재생 중 보이는 슬롯을 세면 앞 모델 `Skill_3_Begin` 61~65개, `Skill_3_Loop` 0~1개, `Skill_3_End`에서 다시 65개까지다(뒤 모델 42개 → 0~1개 → 42개). [화면 미확인: 공식 화면과 나란히]
  - **U** 위 방향 `*_Up`: `AbstractAnimatedAbility.GetAnimKey` — 아래·위·기본 순(`_faceToTarget`이면 바라보는 방향, 아니면 배치 방향). 아래 방향 공백과 같은 계열.
    구현(2026-10-14): `*_Up`은 뒷모델에만 있고 렌더는 위를 볼 때만 뒷모델을 쓰므로, `anim-overrides.mjs putUp`(줄은 `anim-keys.mjs keyTables`)이 뒷모델 역할에 `up`을 달고 `spine.js _loopOf`
    (즉발 스킬 클립도)가 그것을 튼다 — 送葬人·诗怀雅 `Attack_Up`, 松果 S1 `Skill_1_Up`·S2 `Skill_2_Up`. 아래 방향(`*_Down`, 앞모델)은 위 「아래 방향」(2026-10-23). [화면 미확인]
  - 첫 목록의 `todo`는 2026-10-14에 모두 정리됐다(연결 또는 근거 있는 `none`). 아래 방향 공백도 2026-10-23에 닫음. C의 시뮬 첫 타격 지연은 같은 날 들어감.
- **선발 클립 판정**(2026-11-06): 키트를 더할 때 `todo`로 남긴 18개를 공식 클라의 키(능력·모드 짝·스킬 프리팹·스킨 키 표·믹스·버프 템플릿)로 판정했다. 남은 `todo`는 이네스 `Start_Skill`(보류)뿐이다.
- **필드에 남는 소환물 모드**(2026-11-07, 공식 클라에서 확인, 새 시즌 미틈·로베르타): 체리 3호의 `FORMS`(잔해·S2; 전술 포인트와 복귀는 2026-12-10부터 매니페스트 `wait` — 「쓰러져 칸에서 기다리는 소환물」). 전술 포인트(Reborn)는 `Idle` → `Idle_2`, 스킨의 믹스대로 `Die`를 거쳐 들어가며 모델이 그 칸에 남는다(`stands`: 사라지지 않고, 그 모드가 복귀 없이 끝나면 그때 사라짐). 복귀는 `ReBorn` = `Start` 1초이고 그것이 복귀 동작이라 배치 클립을 다시 안 튼다(`quiet`). 잔해(Trash)는 `Idle`·`Start` → `Waste`, `Stun` → `Stun_3`, `Die` 없음. S2(Skill)는 `Idle` → `Skill_Loop`, 믹스 `Skill_Begin`·`Skill_End`. 전자동 스타일러는 평소 `Idle` → `Default`, 대상에게 방어력 버프가 있는 동안 `Idle`(Running), `Die` = `End`. 시험 `test/render/stands-form.test.js`.
- **스킬 끝·대기 클립 추가 판정**(2026-11-06, 공식 클라에서 확인):
  - 체르니 S2 `Skill_2_End`는 스킬 끝이 아니라 `FinalAttack`의 클립이다. `interval`(18.6)초에 키트 신호 `final`(`SIGNAL_CLIPS`)로 튼다. 역할의 `end`는 비운다.
  - 브리지드 S2 `Skill_2_Idle`은 모드 표가 아니라 버프 `brigid_m2_a[init_animation]`의 교체 쌍이다. 아래 방향 `Skill_Down_2_Idle`은 배치 방향(`CheckCharacterDefaultDirection`)으로 고르고, 공격 클립은 바라보는 방향으로 고른다(`down.deployClips`).
  - 클로저 S2·S3 끝은 스킨 전환 표에 아래 방향 쌍(`Skill_Down_2_Idle → Idle = Skill_Down_2_End` 등)만 있다. 아래 클립이 트랙에 있을 때만 튼다(역할 `endDown`, `anim-keys.mjs`). 오른쪽 `Skill_2_End`·`Skill_3_End`는 어느 키에도 없어 `none`이다.
  - W `Attack_Down`은 어느 키에도 없어 `none`이다.
  - **없는 클립을 찾으면**(공식 클라에서 확인): 클립은 키 표의 이름 그대로 찾는다(`SkeletonData.FindAnimation`은 대소문자까지 같아야 함). 그 모델에 없으면 `SpineAnimator.UpdateAnimationData`가 그 키를 무효로 두고 `PlayAnimation`은 아무것도 안 튼다. 앞·뒷모델은 키 표 하나를 함께 쓴다. 그래서 뒷모델의 다른 철자 `Skill_2_start`(리)·`Skill_3_Restart_Begin`·`_End`(벨로네)는 어느 키도 안 부르고, 그 키를 뒷모델에서 부르면 클립이 안 바뀐다. 렌더의 `has`도 같다.
  - **연결 5명**:
    - 쏜즈: 키 `Attack`이 `Attack_2`, 저지한 적의 `Combat`이 `Attack_1`. 이름 규칙이 번호 순서로 `Attack_1`을 골라 원거리에도 저지 클립을 틀었다. 키에 `Combat` 줄이 있고 이름 규칙이 `attackAny`이면 키의 공격을 쓴다(`anim-keys.mjs overlayKeyRoles`; 시간은 둘 다 1.2초·타격 0.5초로 같아 전투는 안 움직임).
    - 아이린 S3: 순차 묶음 `StartAttack` `Skill_3_Start`(0.267초, 키트의 첫 타격) → `MultiAttack` `Skill_3_Attack`(3.833초). 시뮬의 스킬은 3.5초라 `Skill_3_Attack`은 마지막 타격(3초 프레임) 뒤에 끊긴다.
    - 에벤홀츠: 모드별 `_chargeAnimKey` `Attack_Charge`·`Skill_1_Charge`·`Skill_3_Charge`를 `mysticStore` 신호로(비이와 같은 길).
    - 슈 S3: 적이 없을 때의 공격은 `Heal` 능력 `Skill_3_Attack_2`. 키트의 `performAttack`이 `atk` 신호 `Heal`을 보내고, 렌더는 미리 감기(`windUp`)부터 그 클립을 튼다.
    - 제시카 더 리버레이티드 S3: 포탄 `ExtraBomb` `Skill_3_Skill`(모드 `S3[D]`는 `Skill_Down_3_Skill`). `bombardShell`의 `t`는 비행 시간이라 `attackTurn`을 달아 공격 간격에 맞춘다. 키트가 포탄 뒤 공격 대기를 바로 비우므로 적이 있으면 다음 휘두름이 곧 이 클립을 끊는다. 공식도 그런지는 화면으로 안 봤다. [화면 미확인]
  - **`none` 8개**: 스킨 키 표에만 있고 아무것도 안 부름 — 지마 더 레이징 타이드 `Skill_2_Die`, Mon3tr `Skill_2_End`, 리 `Skill_2_Attack`·`Skill_3_End`(믹스는 모델에 없는 `Skill_End`를 부르고 S3는 퇴장 때까지 감), 유넥티스 `Attack_Down`. 키 표에도 없음 — 쏜즈 `Skill2_1`, 파죰카 `Skill_1_End`(뒷모델 전용). 믹스만 부름 — 벨로네 `Skill_3_End`(S3는 `RespawnEnd`로 날아가 `S3_Restore`의 `Skill_3_Back`으로 돌아오므로 `Skill_3_Idle`에서 `Idle`로 바로 가지 않음). 쏜즈 S3 `Skill2_2`는 앞모델에만 있으나 공격이 `_faceToFront`라 뒷모델을 안 그린다. 시험 `test/render/pick-signal-clips.test.js`. 아레나 2배속으로 쏜즈 원거리·아이린·에벤홀츠 셋·슈 치유·제시카 포탄을 봄. 쏜즈 저지 `Attack_1`은 아레나에서 못 만들어 실제 사건 재생 시험으로만 봄. [화면 미확인]

## 공격 방향 (2026-10-12, 관리자 요청 「공격·스킬 범위 안의 적을 향해 돌아서 공격, 최대 저지 수를 넘겨 뒤에 걸린 적은 뒤를 보며 공격 — 공식 로직대로」)
- 이전: 오퍼레이터는 배치 방향만 봤다(`units.js onAttack` 「operators keep their deploy direction」, research 09 §1.2의 배치 모습을 전투 내내 적용).
  뒤에 걸려 저지된 적도 등을 진 채 쳤고, 이펙트도 배치 방향으로 나갔다.
- 공식(EN 공식 클라, 관리자 노트):
  - 공격 능력이 시전을 시작할 때 `AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`: 능력 프리팹의 플래그를 이 순서로 본다 —
    `_faceToTarget` 주 대상(`Entity.FaceToTarget` → `FaceTo(대상 − 자기 위치)`, 0.2칸 안이면 안 돎), `_faceToDefault` 배치 방향(`FaceToDirection`),
    `_faceToFront` 앞(`FaceToFront` = 지금 좌우(`faceLOrR`, `FaceSwitcher.m_currentLOrR`)×0.5 + 아래 — 배치 방향이 아니라 지금 보는 쪽이라 좌우 반전은 그대로이고
    앞 모델이 됨, 2026-12-10 공식 클라에서 확인; 전에는 배치 방향×0.5 + 아래로 돌아 대상 쪽으로 반전된 오퍼레이터가 배치 쪽으로 되돌았다, 재발 방지:
    `test/render/face-turn.test.js` 적 `faceEvent` 시험의 오퍼레이터 'F'), `_faceToFirstCastTarget` 첫 시전 대상. 넷 다 0이면 돌지 않는다. `Entity.FaceTo`는 기절·빙결·부유 중엔 안 돎.
  - 모델: `CharacterAnimator.OnFaceChanged` → `FaceSwitcher.StartSwitch(lOrR, fourDir)` — 좌우 반전은 `MapUtil.ParseDirection(방향, 0)`이 좌/우면 그쪽,
    아니면 x가 ±0.2(`TOLERANCE_L_OR_R_DIRECTION`)를 넘는 쪽, 아니면 그대로. 앞/뒤 모델은 fourDir = `ParseDirection(방향, 0.25)`(좌우에 +0.25,
    `ADDON_TO_L_OR_R_DIRECTION`)로 `_TryUpdateDirection`: 위면 Back, 공격이 아래면 Front, 좌우면 그대로(돌아갈 때 idle은 위가 아니면 Front).
  - 공격 상태는 공격이 다시 준비됐을 때 대상을 찾아 없으면 IDLE로 간다(`AttackState.OnTick` → `_NextAttackOrExit`) — 쿨다운 중에 대상을 잃어도 아직 돌아서지 않는다. 저지 공격 상태는 저지한 적이
    없어지고 시전이 끝나면 바로(`CombatState.OnTick`), 공격할 수 없게 되면(무장 해제) 바로, 기절과 스킬 상태는 끝날 때 IDLE로 간다(2026-12-30, 공식 클라에서 확인) — 스킬이 공격을 멈추는 것이어도, 버프만 거는 시전의 곧 끝나는 스킬 상태여도 같고, 시작 클립이 도는 동안은 아직 스킬 상태다. `IdleState.OnEnter` → `Character.TryFaceToIdleDirection`: **저지 중인 적이 없을 때만**
    `FaceToDirection(idle)`로 배치 방향. 저지 중이면 돈 채로 둔다.
  - 이펙트가 쓰는 4방향 = `Entity.faceDirection` = `ParseDirection(faceTo, 0)`.
  - 도는 모습(2차, 같은 날 관리자 요청 「즉시 도는 것·스킬 능력 플래그·공격 대신 스킬의 도는 시점도 공식대로」): `FaceSwitcher._DoSwitchFaceInternal` — 모델을
    세로축으로 `_switchTime`의 절반 동안 0°→±90°(선형, `SetEase` 1), 옆으로 선 그 순간 `onSwitchFace`로 반전·앞/뒤 모델을 바꾸고, ∓90°→0°로 나머지 절반.
    `_switchTime` = 0.15초(클래스 기본값이자 EN 오퍼레이터 모델 143개 `chararts` 전부). 전투 시간 기준(`BattleUtil.Deprecated_PlayTweenInBattle`).
    이 모드는 결정론 모드라(`AutoChessUtil._StartBattle`의 GameModeMeta `isDeterministic`) 배속과 상관없이 늘 전투 트윈판(`FaceSwitcher.HardCoded_InternalSwitchAnimation_BattleTweenVersion`)으로 돈다: 0→1 직선 트윈 위의 `Quaternion.Lerp`라 각도가 정규화 보간을 따른다(`turnWidth`). 2배속 이상 + `BattleOptions.IS_LIMIT_FPS`에서 끝으로 건너뛰는 분기는 결정론이 아닌 모드에만 있어 여기서는 돌지 않는다(2026-11-05, 공식 클라에서 확인).
    강제(`StartSwitch(immediately)` = `OnFaceChanged(force)`, 배치 때)와 첫 번째는 즉시, 도는 중에 새로 돌면 앞의 것을 끝까지 보낸 뒤(`_KillLastTween` → `Kill(true)`) 새로 돈다.
  - 스킬 능력도 같은 `DealWithFaceDirection`: 공격을 대신하는 스킬(`ReplacementSkill`)은 그 공격이 스킬 능력으로 나가므로 **휘두르기 시작할 때** 그 능력의 플래그로,
    `CastSkill`은 능력을 바로 시전하므로 **발동할 때** 돈다.
- 데이터: `tools/local-extract/attack_timing.py`가 공격 능력의 네 플래그를 `face`(1 대상·2 배치 방향·3 앞·4 첫 시전 대상·0 없음)로 읽고
  (EN 143명 + CN 3명 — 켈시 에스페란타·클레멘티아·안젤리나 더 멜로우 위시는 CN 실행에서 합침), `build-data.mjs abilityFace`가 1이 아닐 때만
  `attackAnim.base/skills[i].face`로 싣는다(chess 128·backups 7). 대상(1): 대부분. 없음(0): 범위 전체를 치는 공격 — 莫斯提马·诗怀雅·白面鸮 등 43모드.
  배치 방향(2): 赤刃明霄陈 S3, 丰川祥子 전 모드, 史尔特尔 S2 등 43모드. 첫 시전 대상(4): 焰尾·凯尔希·思衡托 5모드.
  스킬 능력: `tools/local-extract/skill_cast.py`가 같은 네 플래그를 `ability.face`로 읽고(EN, 293개 중 능력 있는 113개), `build-data.mjs skillCast`가 1이 아닐 때
  스킬 기록의 `cast.face`로 싣는다(chess 70). 없음(0) 15개(德克萨斯 S2, 泥岩 S2, 阿罗玛 S1 등), 배치 방향(2) 10개(余 S3, 莫斯提马 S2, 凛御银灰 S2·S3,
  锏 S1·S2 등), 첫 시전 대상(4) 1개(归溟幽灵鲨 S1).
- 구현:
  - sim `ai.js updateAlly`: 'swing'에 여섯째 값 — 주 대상 id(`face` 1·4, 값이 없는 능력도 [추정] 대상), `'D'`(2), `'F'`(3), 없음(0). 다섯째 값은 기본 클립
    플래그(0/1). IDLE에 들어설 때(위) 저지 중이 아니면 `['face', id]`(`faceIdle`, 기절·스킬 상태의 끝은 `idleNext`). 스킬 내내 공격을 멈추고 제 클립으로 도는 'state' 시전은 스킬이 끝날 때까지 스킬 상태로 본다(`castGoesOn`). 해당하는 9개는 스킬 프리팹의 뿌리 능력이 스킬 내내 시전 중이다(공식 클라에서 확인: 모두 `CastSkill` `_switchToState` 1) — 채널(`ChannelingMeleeAttack`) 모스티마 S2·호시구마 S3·이프리트 S3·아프리사 S2, 한 클립의 여러 타격(`MultiMeleeAttackWithSplashDmg`) 지마 더 레이징 타이드 S3, 투사체를 기다리는 `RangedAttack` 네크라스 S2, 순차 묶음(`AbilitySequenceGroup`) 아이린 S3·데겐블레허 S3·글래디아 S3. 재발 방지: `test/sim/swing-clip-cut.test.js`. 대상 고르기에는 영향 없음 — 다만 보는 쪽이 탄이 떠나는 자리와 도착 시각을 정하므로(sim.md 「투사체의 출발·도착 점」) 돌아서는 때가 바뀌면 원거리 공격이 닿는 틱이 바뀐다.
    스킬 능력(`ai.js castFace`): 'replace' 시전의 공격이 시작될 때(`startReplacement`, 공격 덮어쓰기 키트는 `swingFace`가 스킬 능력 플래그를 씀)와
    `CastSkill`이 능력을 시전할 때(`skills.js activate`, 능력 없는 버프 시전은 안 돎) `['face', id, 돌 곳]`(값은 'swing'의 여섯째와 같음).
    `_faceToTarget`(1)이 보는 곳은 능력의 입력 대상 `m_inputTarget`이다(2026-11-17, 공식 클라에서 확인): `CastSkill.DoCast`는 스킬 프리팹의 `_trigger`가
    있고 그것이 대상을 잡았을 때만 `CastToTarget(_trigger.target)`, 아니면 `CastDirectly` — 입력 대상이 `GetCastDirectlyMapPosition` = 자기 위치라
    `Entity.FaceToTarget`의 0.2칸 문턱에 걸려 **돌지 않는다**(순차·병렬 묶음도 자식을 `CastDirectly`로 시전, 이 풀의 능력 중 위치를 덮어쓰는 클래스는 없음).
    스킬 시작 버프가 트는 덧 능력(`Nodes.TriggerAbility`: `_castDirectly`거나 `_targetType` BUFF_OWNER — 자기)도 같다. 데이터: `skill_cast.py`가
    `aim` 0(`_trigger` 없는 CastSkill의 뿌리·묶음 능력, 자기에게 트는 덧 능력)을 읽고 `build-data.mjs skillCast`가 `cast.aimSelf`로 싣는다(chess 90·backups 33,
    규정 chess 96·backups 6; 벤델라 S2·위셔델 S3·필라에 S1 등). `castFace`는 `aimSelf`이고 `face` 1이면 돌리지 않는다.
    `_trigger`가 있으면 입력 대상은 `_trigger.target`이다(2026-11-17, 공식 클라에서 확인): `SelectorTrigger.target`은 마지막 `Search`가 찾은 선택자
    `FindTargets`의 첫째(`_minTargetNum`보다 적으면 없음), 순차·병렬 묶음은 `CastToTarget`으로 받은 대상을 자식에게 그대로 넘긴다(순차의 다음 자식도). 첫째는
    선택자의 `_postFilter`(`FilterUtil.Filter`: (앞 무게, 무게)가 작은 순)로 정해진다 — HATRED_DES 4(−위협도 = 도발 단계 × 큰 상수 − 남은 경로),
    DIST_TO_SOURCE_DES 10·ASC 11(유닛과의 거리 제곱 ∓), HP_DES 15(−HP, 다음 −위협도), HATRED_DES_BLOCKED_FIRST 33(누가 저지한 적 먼저, 다음 −위협도),
    ALL 0(정렬 없음); `BlockedOrAdvancedSelector`는 자기가 저지한 적이 먼저. 데이터: `skill_cast.py`가 `trig.post`를 읽고, 시뮬 `skills.js trigTarget`이
    `_trigFound`와 같은 범위 상자에서 `targeting.js trigFirst`로 첫째를 고른다(`build-data.mjs`는 적 범위 선택자의 모르는 `_postFilter`에서 멈춤). 자기
    선택자(`SelfSelector`)면 입력 대상이 자기라 돌지 않는다. 뿌리 아래 경로로 찾은 스킬 능력 17개도 시전하는 길을 읽었다(`skill_cast.py path_route`):
    뿌리 순차·병렬 묶음의 자식(텍사스 디 오메르토사 S2·S3 `1Frame`, 엑시아 더 뉴 커버넌트 S2, 비즈왁스 S2, 엔텔레키아 S2, 카제마루 S2, 로즈몬티스 S3, 왕 S3)과
    `AbilitySelectableGroup` 뿌리의 `_trigger` 없는 시전(토가와 사키코 S1)은 `CastDirectly`로 내려가 돌지 않고, 스킬 시작 버프가 자기에게 트는 능력(클로저 S1
    `ApplyShield`, 티티 S2 `GlobalUnique` — `_castDirectly`)도 같다(모두 `aimSelf`). `_trigger`가 있는 `AbilitySelectableGroup` 뿌리(홈바운드 S1·S2, 틴맨 S2, 쏜즈 더
    로드스타 S2)는 `_DoCastInternal` → `AbilityConfigs.TryCastToTarget`이 준비된 첫 설정 중 자기 `_trigger`가 대상을 잡은 것을 그 대상에게 시전한다
    (`_useInputTarget` 0) — 데이터 `cast.aimBy`(설정의 트리거 순서: `HitEnemy`·`Token`의 적 선택자, 없으면 `HitTile`·`Mark`의 자기 선택자 → 돌지 않음).
    뿌리 아래 능력 중 뿌리의 묶음이 닿지 않고 시작 버프도 트지 않는 것은 스킬이 시전하지 않으니 스킬 능력이 아니다(2026-11-18, 프리팹·버프 템플릿·공식 클라에서 확인):
    안젤리나 더 멜로우 위시 S3 `RestoreAbility`는 스킬의 `MoveLikeRespawnByProjectileBehaviour._restoreAbility`라 귀환 때 시전되고(EN의 같은 꼴
    `DemetrS3CastSkill`·`UlpiaS3CastSkill._RespawnToLocatedPos`는 `_restoreAbility`를 `CastDirectly` — 안젤리나의 클래스는 CN에만 있어 같다고 둠 [추정·CN]),
    켈시 에스페란타 S2 `S3_Spawn`은 위셔델 S3의 것과 같은 컴포넌트(같은 클래스·별칭)인데 어느 노드도 부르지 않는다(두 클라의 버프 템플릿·charpack·스킬 프리팹에서
    `S3_Spawn`을 트는 것은 위셔델의 `wisdel_s_3[trigger_spawn]`뿐). 두 스킬의 스킬 능력은 뿌리의 클립 없는 버프 능력(애니 능력이 아니라 `DealWithFaceDirection`이
    없음)이라 시전 때 돌지 않는다 — 데이터 `cast`에 `time` 없음, `castFace`를 부르지 않음. 같은 까닭으로 실버애쉬 더 레인프로스트 S3는 시작 버프가 자기에게 트는
    `BirdAura_Self`로 읽혀 돌지 않는다(`aimSelf`; 전에는 시작에 시전되지 않는 `BirdAttack`의 `_faceToDefault`로 배치 방향으로 돌았음). 남은 근사:
    선택자를 엔진이 안 다루는 트리거(묶음 선택자, 읽지 않은 필터, 정렬을 모르는 아군 `_postFilter` 3·39)는 그 순간 공격이 잡을 대상으로 돈다 — sim.md
    「스킬 프리팹의 대상 트리거」에서 아직 안 읽은 선택자와 같은 것으로, 그 선택자를 `skills.js trigTarget`에 넣으면 몸 돌리기도 따라간다. 아군 선택자(2026-11-18)는
    그 아군 쪽으로 돈다(블레이즈 디 이그나이팅 스파크 S1 = 최대 HP 오퍼레이터, 체스트넛 S1 = 치료할 아군), Miss.Christine S2의 타일 선택자는 HATRED_DES 적 쪽. 점수가 같은 후보의 순서(`FilterUtil`의 작은 차이 묶음은 넣은 순서)는 남은
    경로·생성 순서로 둔다 [추정·엔진: 범위 질의의 후보 순서]. `_faceToFirstCastTarget`(4, 스펙터 디 언체인드 S1)은
    시전 대상 `m_castTargets`의 첫째라 그대로 둔다. `CastOnTileAbility._faceToTile`(첫 시전 칸)은 이 풀의 스킬 능력에 켜진 것이 없다.
  - 렌더 `render/face-turn.js`(위 규칙 그대로; 돌림 자체는 `shared/faceTurn.js allyTurn`·`turnFace` — 시뮬레이션도 같은 사건으로 같은 함수를 불러 탄이 나가는 면을 든다, rules/sim.md 「투사체의 출발·도착 점」 모델의 앞·뒤와 좌우), `units.js turnToward/turnTo/faceDeploy`, 상태 `view.face {lr, ud, dir4}`: 반전 = `lr`,
    Back 모델 = `ud === 'UP'`(`_wantsBack`), 재배치 때 배치 방향으로 초기화. `app.js faceEvent`가 이벤트의 **이펙트보다 먼저** 돌린다(시전 이펙트가 돈
    방향을 씀 — `fxgame.js facingDir`이 `face.dir4`). 'swing'·시전 'face' 없이 온 'atk'(키트가 따로 내는 공격)는 타격 때 그 대상으로 돈다. 키트의 공격은 시전과 타격이 같은 틱이라, `_faceToTarget`인 능력(모든 키트 공격의 대부분)은 공식과 같다(2026-11-07, 공식 클라에서 확인: `forceAttack`의 능력과 풀 전체 재능·`GeneralAbilities`·`Trigger` 능력 플래그를 훑음). 다른 것은 `forceAttack`의 `face`로 알린다: 이그제큐터 디 엑스 포에데레 재능 1 `Body/Talents/1`과 산크타 믹사파라토 S3 반격 `S3Attack`은 배치 방향, 호시구마 S3 `ChannelingMeleeAttack`은 돌지 않음. 재능 능력 중 나머지 하나 카넬리안 `Talents/1`은 플래그가 모두 0이지만 키트가 'atk'을 내지 않는다. 앞/뒤 모델 교체는 비동기라 휘두르던 클립을 새 모델이 이어 받는다(`spine.js swingElapsed`).
    도는 모습: `units.js turnTo` → `turnS`, `update`가 전투 시간(`animRate`)으로 진행하며 반전 배율에 `face-turn.js turnWidth`(각도의 cos)를 곱하고 절반에서
    `_showFace`(반전·`faceUd` → `_wantsBack`). 논리 방향 `face`(이펙트의 `dir4`)는 공식 `Entity.faceDirection`처럼 돌기 시작할 때 바뀐다. 모델이 아직 안 그려졌으면 즉시.
- 남은 차이: `Entity.FaceTo`는 `isStunned`·`UNMOVABLE`(13)·`UNMOVABLE_PRIVATE`(22)·`isFrozen`·`isLevitate`면 돌지 않는다(2026-11-07, 공식 클라에서 확인). 기절·빙결은 공격이 끊겨 돌 일이 없고 부유는 적만 받는다. `UNMOVABLE`·`UNMOVABLE_PRIVATE`가 오퍼레이터에 걸리는 경우는 이 모드에 없다(2026-11-17 훑기,
  공식 클라에서 확인): 두 시즌 버프 템플릿에서 이 깃발을 세우는 `CreateBuff` 노드(약 70개) 중 이 풀의 것은 모두 적에게 건다(시빌라이트 에테르나 S2·이네스 재능·
  치우바이 재능·뮤엘시스 S3 소환물은 `MODIFIER_TARGET`·`TARGET`·`MAIN_TARGET`, 규정 사르곤 유대의 모래 칸은 칸 위의 적; `aglina_a`는 적 쪽 템플릿); 프리팹(EN·CN 스킬 프리팹, 풀 오퍼레이터 charpack,
  토큰 묶음, 풀 적 프리팹)에서는 자기에게 거는 `_buffs`가 적의 것뿐이고, 오퍼레이터 쪽은 시전 대상(`_activeBuffs`·`BuffToCastTargets`: 미즈키 S1, 지마 더 레이징 타이드 S3
  `Headb2S3HighlandAOE`는 고지 칸의 적)에만 건다. 그래서 시뮬은 이 깃발로 돌기를 막지 않는다. 반전 방향 이펙트(`U_OR_D`·`UD_OR_LR`·`FOUR_DIR_FIXED`)는 2026-11-07부터 공식처럼 보이는 모델(`faceToBack`)로 고른다 → fx.md 「이펙트 방향」. 스킬 시전의 대상은 위 스킬 능력 줄의 표시대로다.
  알고 둔 근사: 도는 모습은 세로축 회전을 2D에서 너비(cos)로만 그린다(원근 차이 없음).
- 연결된 일: 아래 방향 클립 — `_faceToTarget`인 능력은 돈 방향(`view.face.dir4`), 아니면 배치 방향으로 고른다(「Spine 클립 커버리지」 아래 방향, 2026-10-23).
- 테스트: `test/render/face-turn.test.js`(도는 너비·절반에서 바뀜·도는 중 새로 돌기), `test/sim/attack-timing.test.js`(대상 id·뒤에 저지된 적·`face` 이벤트·'D'/없음·
  스킬 능력 시전의 `face`), `test/sim/instant-cast.test.js`(시전 `face`의 `aimSelf`, 트리거 대상의 `_postFilter` 순서·자기 선택자·`aimBy`, 풀 데이터의 `cast.aimSelf`·`aimBy`·`trig.post`,
  시전 대상을 모르는 풀 스킬 훑기 — 예외 없음, 시전하지 않는 경로 능력을 고르지 않음). **[화면 미확인]**
  재발 방지: 원인 제거 — `_trigger` 유무·선택자 순서·경로 능력의 시전 길은 `skill_cast.py`(`aim`·`trig.post`·`path_route`)가 읽고, `build-data.mjs`가 모르는
  `_postFilter`에서 멈춘다; 스킬이 시작에 시전하지 않는 경로 능력은 `skill_cast.py skill_entry`가 거른다(`start_triggered`).

## 모델 점 위치·임포스터 상자 (2026-10-12, 관리자 제보 「안젤리나 더 멜로우 위시 S2 무기 이펙트가 오퍼 본인에 겹쳐 나오고, 오른쪽 위 언덕 타일에 무기가 잘린다 — 디버그 아레나에선 재현 안 됨」)
- 실제 판(솔로 판 정비에 디버그로 넣고 전투, Windows Chrome)에서 재현. 둘 다 공식 동작이 아니라 우리 렌더 코드의 계산 오류다.
- **무기 이펙트 위치**: `aglna2_skill_02_buff_weapon_01/02`(FollowMountPoint SPECIAL_2·3 = `F_Wepaon_I`·`F_Wepaon_Bb`, 지팡이)는 본을 제대로 찾고 있었다.
  틀린 것은 화면 위치 → 월드 위치 변환(`fxgame.js specialPoint`): 높이는 `liftFor`로 정확히 풀면서 가로는 **발 위치의 배율**로 나눴다. 카메라가 원근이라
  들린 점은 화면 가운데에서 바깥으로 밀린다 — 아레나는 오퍼레이터가 화면 가운데라 거의 0, 실제 판은 화면 왼쪽 끝(본은 몸에서 84 px 오른쪽인데 이펙트는 23 px)이라
  얼굴 위에 떴다. 고침: `fxpoints.js liftedPoint` — 푼 높이에서 그 점 자체의 투영·배율로 가로를 푼다(이 카메라에서 정확: 같은 행·높이에서 화면 x는 열에 대해 선형).
  모델 점(`_spawnLocation` 3·6·8~25, FollowMountPoint)을 쓰는 모든 이펙트·투사체 출발점·선 이펙트 끝에 같이 적용된다.
- 같이 고친 것: 임포스터로 그릴 때(클리핑 마스크가 있는 모델은 늘, 붐비는 판은 모두) `ImpostorAtlas.draw`가 스켈레톤 배율을 좌우 반전 없이(개인 렌더 타깃이면 1로)
  덮어써서, 본 위치에 곱하던 `spine.scale`이 틀릴 수 있었다 → 뷰가 그리는 배율을 `units.js modelSX`·`modelSY`(반전 포함)로 남기고 그것을 쓴다.
- **무기가 잘림**: 3D 보드는 유닛 캔버스 **아래**라 타일이 모델 위에 그려질 수는 없다. 잘린 것은 임포스터 슬롯 — 상자(`_impBox`)를 첫 자세의 경계로 한 번만 정해서,
  그보다 멀리 뻗는 자세(그녀의 S2 지팡이, `Skill_2_Takeoff_End` 경계 x 275~703 vs 상자 끝 292)가 상자 끝에서 곧은 선으로 잘렸다. 그 선이 타일 모서리와 겹쳐
  「타일이 위에 그려진다」로 보였다(다른 오퍼레이터에게 보였던 같은 증상도 이것으로 본다 [추정·화면: 그 제보들의 화면은 다시 안 봄]).
  고침: 클립마다 첫 재생 동안(최대 6초) 임포스터를 다시 그릴 때 경계를 재서 상자를 넓힌다(줄이지 않음, 모델이 바뀌면 처음부터). 낙하 `Start`는 안 잼(낙하 높이는
  `_renderImpostor`의 배치 여유). 비용: 클립당 첫 재생 동안만 `getLocalBounds`.
- 확인: `test/render/model-point-impostor.test.js`(화면 끝에서도 점이 그 자리로 돌아옴·옛 변환은 0.1칸 넘게 어긋남, 상자가 스킬 자세로 넓어짐·같은 클립은 다시 안 잼·낙하는 안 넓힘),
  실제 판 화면(사막 스테이지, 화면 왼쪽): 청록 불꽃이 얼굴 → 지팡이 머리, 이륙 자세도 상자 안. 디버그 아레나 왼쪽 보기도 지팡이 쪽.

## 아군 기절 모션 (2026-10-14, 관리자 제보 「아군 오퍼레이터가 기절하면 기절 이펙트만 뜨고 모션이 멈춘다」)
근거: 공식 클라 `Character.States.StunState.OnEnter` — 모델에 `"Stun"` 클립이 있으면(`Unit.ContainsAnimation`) 그것을, 없으면 `"Die"`를
`Unit.PlayAnimation`(속도 1, 처음부터 강제 아님)으로 튼다. `OnExit`은 클립을 안 틀고 다음 상태(대기 등)가 제 클립을 튼다 — 일어나는 클립은 따로 없다.
적(`Enemy.States.StunState.OnEnter`)은 `"Stun"`만 보고 `"Die"`로 대신 틀지 않는다. 빙결·수면은 다른 상태(`FreezeState`·`DozeState`)다.
- 이전: 기절 클립이 없으면 지금 클립을 멈췄다(`frozen`). 오퍼레이터 모델 앞모습 145개 중 `Stun` 클립이 있는 것은 7개(浊心斯卡蒂·维什戴尔·引星棘刺·
  凯尔希·思衡托·泡泡·迷迭香·魔王)뿐이라 거의 모두가 멈춰 보였다.
- 지금: 오퍼레이터의 기절(스냅숏 `UF.STUNNED` — 빙결·수면이 아님, `units.js _stunPose`)은 `spine.js _enterStun`에서 `Stun` 클립(돌고 있는 스킬 모드의 것이 먼저),
  없으면 `Die` 클립(스킬 모드의 Die 짝이 먼저, `dieClip`)을 한 번 틀고 마지막 프레임에 누워 있다가, 기절이 풀리면 바로 기본 클립으로 돌아간다.
  빙결·수면·적은 아래 「이상 상태가 겹칠 때」.
- 위를 보는 오퍼레이터는 쓰러진 오퍼레이터(「Front/Back」, `_wantsBack`)와 같이 기절 동안 앞모습 모델로 눕고 일어나면 뒷모습으로 돌아온다
  (면을 고르는 규칙은 「쓰러진 오퍼레이터의 몸」과 같고, `IdleState.OnEnter`가 배치 방향으로 다시 돌린다 — 공식 클라에서 확인).
- 기절해 누운 채 쓰러지면 처음부터 다시 눕는다(새 더미, 「쓰러진 오퍼레이터의 몸」).
- 이상 상태가 겹칠 때(2026-12-10, 공식 클라에서 확인: `BasicState.ShouldSwitchToAbnormalState`·각 상태의 `CheckSwitchOut`): 아군은 小睡(`DOZE`) > 기절 > 빙결 차례로
  한 상태만 보인다. `FreezeState`는 어느 모델이든 클립을 그 자리에서 멈춘다(`Stun` 클립이 있어도 안 틂). `DozeState`는 `Idle`(모드의 짝 — 티티 S2는 `Skill_2_Idle`)을
  0.65배로 튼다(공개 표 `battle_misc_table` `defaultDozeAnim`·`defaultDozeAnimPlaybackSpeed`). 그래서 기절 중 빙결이 겹치면 그대로 누워 있고, 기절만 풀리면 누운 자세로
  멈추며, 그 뒤 다시 기절하면 처음부터 다시 넘어진다(`Stun_Begin` 없이). 우리 엔진에서 아군의 수면은 티티(`char_4056_titi`)의 小睡뿐이다(S2 버프 `doze[inf]`).
  적은 부유 > 기절 > 빙결: `LevitateState`는 `Idle`을 틀고, 수면(콤보 `SLEEPING`)은 기절로 센다(`STUNNED_NO_AMPLIFY_DAMAGE`) — `Stun` 클립이 있으면 그것, 없으면 멈춤.
  - 그래서: `units.js _stunPose`·`lies`, `spine.js _enterStun`. 스냅숏의 `UF.STUNNED`는 빙결과 겹친 기절에도 선다(`buffs.js ownStun`). 전에는 잠든 아군이 멈춰 섰고,
    `Stun` 클립이 있는 모델은 빙결·수면에도 그것을 틀었으며, 부유한 적은 클립이 멈췄다. [화면 미확인]
  - 재발 방지: `test/render/stun-fall.test.js` 「the other control states」.
- 자기 `Stun` 클립의 반복(2026-11-03, 관리자 제보 「버블이 기절하면 특정 모션을 반복한다」): `Unit.PlayAnimation`은 반복 여부를 인자로 받지 않고
  모델 프리팹 `SpineAnimator._animations`의 클립 항목 `loop`을 따른다. 공식 클라에서 확인한 값: `Stun_Begin`이 없는 `Stun`은 `loop` 0 — 버블·위셔델·
  쏜즈 더 로드스타·켈시 에스페란타·로즈몬티스(`Stun`·`Stun_Skill_3`), `Stun_Begin` 뒤의 `Stun`은 `loop` 1 — 스카디 더 커럽팅 하트·시빌라이트 에테르나.
  이전에는 오퍼레이터의 `Stun`을 늘 반복해 버블은 0.87초짜리 쓰러지는 동작을 되풀이했다. 지금 오퍼레이터의 기절은 Begin 없는 `Stun`을 한 번 틀고
  마지막 프레임에 머문다(`spine.js _stunLoops`). 적의 기절 클립은 그대로 반복한다(적 프리팹 값은 안 읽음).
- 자세는 그 상태에 들어갈 때부터(2026-12-31, 공식 클라에서 확인: `BornState.OnTick`·`SkillState.OnTick`·`StunState.OnEnter`): 아군이 기절·빙결·小睡에 걸려도 상태 기계가
  그 상태로 가기 전에는 하던 클립이 이어진다. ① 배치 뒤 등장 상태 — 끝날 때에만 이상 상태를 물으므로 `Start` 클립이 끝까지 돈다. ② 주문 전에는 안 끊기는 스킬
  시전(`cast.keepPre`, `sim.md` 「주문 전에는 안 끊기는 시전」 — 예: 실버애쉬 더 레인프로스트 S2의 타격까지). 이전에는 걸린 순간 누웠다.
  - 그래서: 스냅숏의 애니메이션 코드 `ANIM.STUN`이 「그 상태에 있음」이다(`snapshot.js animOf`, 두 경우는 `stunWaits`). 화면은 그 코드로만 자세를 정하고(`units.js _baseFromAnim`·
    `_stunPose`), 상태 비트(`UF.STUNNED`·`FROZEN`·`SLEEP`)는 어떤 상태인지와 이펙트·아이콘·방향 전환·시전 단계 클립(`checkCanUseAbilityFlag`)에 쓴다 — 이펙트와 아이콘은 버프가 붙은
    순간 뜬다. 적 모델로 걷는 아군(`walks`)과 적은 걸리자마자다. [화면 미확인]
  - 등장 상태의 길이는 `bornUntil`이다. 소환물은 자료 `bornTime`(없으면 1초, 등장 클립이 없으면 0)을 읽는다 → `sim.md` 「스킬 범위 발동」.
  - 재발 방지: `test/render/stun-fall.test.js` 「a stun the state machine has not taken yet」.
- 테스트: `test/render/stun-fall.test.js`(가짜 PIXI). 화면: 렌더 데모(Windows Chrome)에서 오른쪽을 보는 오퍼레이터 3명이 기절 동안 Die 끝 자세로
  눕고 풀리면 Idle로 섬. 위를 보는 오퍼레이터(앞모습 모델로 바꿈)와 실제 판의 기절은 [실제 판 이상 없음 2026-10-28].

## 심해 구역 잠김 (2026-10-14, 관리자 제보 「심해 구역에 들어가면 z축이 상당히 아래로 내려가야 하는데 일반 타일과 똑같다」)
근거: 공식 버프 템플릿 `trap_sea_drown[enemy]`(buff_template_data — 涨潮控制 장치의 `sea_drown[enemy]` 버프, 이 포크의 深水区 수몰 `devices.js`)가
ON_BUFF_START에 `AddHeightOffsetToSpine`(그래픽 홀더 높이 이동, `_instant` 거짓)으로 −0.7칸, 대상에 `buff_swim`이 있으면 −0.2칸을 옮기고,
ON_BUFF_FINISH에 대상이 살아 있을 때만(`IfTarget _checkTargetAlive`) +0.7 / +0.2로 되돌린다. 칸 자체는 내려가지 않는다: 스테이지 씬
(act2 m04·act1 m05)의 `tile_deepsea` 타일 `_height`·`_locateHeightOffset`은 0, 타일 그래픽은 지면 바로 아래(0.02)의 물 평면이고 타일이 주는
버프 `under_sea[tile]`(템플릿 empty)은 모터보트류 적 4종의 헤엄 이펙트 조건으로만 쓰인다.
- 이전: 적은 어느 칸에서든 도로 높이(z 0)에 그렸다.
- 지금: 지상 적이 반올림한 칸이 심해 구역이면(시뮬의 수몰 판정 `devices.js terrainFor`와 같은 규칙 — 비행·이륙·아군은 제외) 몸을 0.7칸, 잠수원
  (`buff_swim` — enemy_database에서 Swim 재능을 가진 적은 잠수원 두 종뿐 [추정·미조사: 그 재능이 `buff_swim`을 붙이는지 클라에서 아직 안 봄])은 0.2칸 내려 그린다. 누가 헤엄치는지는 적 자료의 Swim 재능 하나가 정한다: 시뮬 키트
  (`content/enemies/element.js kitDeepsea`)와 유닛 정보 `swim`(`sim/snapshot.js unitInfo` → `render/app/info.js`)이 그것을 읽고, 화면은 `swim`만 본다
  (시뮬의 `ab:swim` 버프는 0.2초마다의 검사로 붙어 깊이가 늦게 바뀌므로 읽지 않는다). 육지로 나오면
  다시 올라오고, 심해에서 쓰러진 적은 잠긴 채 사라진다. 그림자는 잠긴 동안 숨긴다(아래). 코드: `render/units.js deepSink`·`DEEP_SINK`,
  타일 재질은 `render/app.js` ctx `terrainAt`.
- [추정·미조사: 클라 값을 아직 안 읽음] 내려가고 올라오는 속도(발 높이 보간과 같게), HP 바와 몸에 붙는 이펙트도 함께 내려감(비행 `hover`와 같은 처리).
- 물빛 칠(2026-10-14, 관리자 요청 「물빛 칠까지 넣어」): 심해 씬의 모든 Spine은 `Torappu/Spine/Skeleton-AlphaSplit-Water (Z-Distorted)`로 그려진다
  (씬 `HGSceneWaterEffect`, 프로필 `WE_Static_WEProfiles` — act2 m04·act1 m05 같음). 픽셀 셰이더(클라 셰이더): 픽셀의 월드 깊이 z를 모델 기준선 쪽으로
  `spineHeightTeak` 0.8배 눌러(z' = 기준 + (z − 기준) × 0.8) 수면(`_waterSurfaceTransform` z 0.1409 − `spineHeightOffset` 0)보다 깊으면 색을
  mix(색, 물빛 × α, 물빛.a) — 물빛 (0, 0.543, 0.772, a 0.547) — 로, 그중 수면 바로 아래 0.03 × 0.8 띠는 수면선의 (0.7, 0.8, 0.9) × α에서 물빛으로 흐려진다.
  알파는 그대로. 우리: `units.js _updateWater`가 잠긴 몸(`body`)에 화면 공간 필터(`WATER_FRAG`)를 걸고, 수면선은 발에서
  `waterLineAbove(깊이)` = (깊이 − 0.1409) / 0.8 위 지점을 투영한 화면 높이 — 0.7칸 잠긴 적이면 0.699칸 위, 즉 화면에서 도로·수면 높이에 온다
  (잠수원은 0.074칸, 발목). 띠는 그 아래 0.03칸. [추정] 기준선이 잠긴 발(AddHeightOffsetToSpine이 「스파인 셰이더를 다시 맞춤」), 깊이를 화면에 곧게 선
  모델 위로 잰다(우리 모델은 2D로 서 있음), 수면 높이는 `_HGWaterSurfaceZ` 전역이 그 변환의 z라는 것(설정하는 코드는 안 읽음).
- 그림자(2026-10-14, 관리자 결정 「그림자는 숨기게」): 물 위(z 0)에 두면 잠긴 몸보다 화면 위쪽에 떠 보여서, 가라앉는 첫 0.1칸 동안 흐려져 사라지고
  올라올 때 다시 나타난다(`DEEP_SHADOW_FADE`, 잠수원 0.2칸도 숨김). 클라가 그림자를 어떻게 두는지는 안 읽음.
- 테스트: `test/render/deep-sink.test.js`(가짜 PIXI — 필터 자체는 안 돎). 실제 판 확인 2026-10-14: 로컬 서버에서 솔로 일반 act2 m04, 보드를 비우고
  전투 — 적(원석충·평범한 죄수)이 (10,6)·(11,6) 심해 칸에서 z −0.7·그림자 0·필터 켜짐, (11,5)로 나오면 z 0·필터 꺼짐. Windows Chrome 캡처에서 수면선 아래 몸이
  물빛, 수면 위로 나온 가시 끝은 원래 색(필터 끔/켬 비교), 그림자 알파 0(같은 판 다시). 잠수원은 화면 미확인.

## 성능 표시 `?perf=1` (2026-10-15, 관리자 제보 「iPhone 12 Pro로 숨겨진 핵심까지 해 보니 중후반에 프레임이 밀린다」 → 관리자 요청 「측정 표시 추가」)
- 측정 기능이지 동작 변경 없음. 주소에 `?perf=1`이면 켜지고 기억한다(`sp.pref.perf`: 홈 화면 앱은 주소를 못 바꾸므로), `?perf=0`이면 끄고 잊는다.
  꺼져 있으면 아무것도 설치하지 않는다(`public/js/ui/perfHud.js`, `main.js` boot에서 한 줄).
- 왼쪽 위 글자 표시(입력은 통과, 1초마다): 자체 animation frame 간격으로 fps·p95·최악·긴 프레임 수(34 ms 이상 = 60 Hz에서 한 프레임 이상 놓침),
  전투 실행기 `stats()` 차이로 실행기 프레임당 시뮬레이션 ms·초당 틱, 필드 보기 `stats()`의 프레임 JS(`cpuMs`)·PIXI 그리기(`renderMs`)·
  이펙트 층(`fxGame` update+render ms, 드로우콜, 입자, 살아 있는 수)·3D 보드(드로우콜, ms, 텍스처 수)·유닛 수·부하 단계·임포스터 간격·품질·DPR,
  라운드·단계·페이지 연 뒤 시간(Chrome이면 JS 힙).
- 필드가 화면에 있는 동안 10초마다 표본(최대 2시간)을 남기고, 진단 정보(`diag.js setPerfSource`)에 같은 라운드·단계끼리 묶은 `perf:` 줄(최근 40개:
  시각 구간, 평균·최저 fps, 평균 p95, 긴 프레임 합, 평균 비용, 최대 드로우콜·유닛, 부하 단계 범위)을 붙인다. 한 판 전체의 추이로 「화면에 그릴 것이
  늘어서」(유닛·드로우콜이 같이 오름)와 「기기가 달아서」(일은 같은데 프레임 시간만 오름)를 가르는 용도.
- 측정 배경(관리자 노트의 WebAssembly 포팅 검토): 봇 대전을 숨겨진 핵심까지 돌린 데스크톱 Node 측정에서 시뮬레이션은 틱당 평균 0.01–0.06 ms
  (4인 협동 ABYSS 숨겨진 핵심 0.058, 최대 1.57)라 휴대폰에서도 프레임 예산의 몇 %다. WASM 전환 판단은 이 표시로 실기기 수치를 받은 뒤.
  → **판단 (관리자 결정 2026-10-28): WASM으로 옮기지 않는다.** iPhone 12 Pro 솔로 초월 두 판(아래 「진단 보강 2·3」의 로그)에서 시뮬은 실행기
  프레임당 식었을 때 0.1–0.3 ms, 뜨거운 보스전 1.4–2.4 ms로 프레임 간격의 1–5 %다. 나머지(유닛 갱신·이펙트·Pixi 그리기·UI·GPU)는 WebGL·DOM을
  부르는 일이라 WASM으로 옮길 수 없고, 시뮬을 옮기면 서버의 결과 검증(같은 시뮬을 JS로 다시 돌림)과 golden이 JS·WASM 부동소수 결과의 비트 단위
  일치에 걸린다. 메인 스레드에서 시뮬을 빼야 할 때는 같은 JS 코드를 Web Worker에서 돌린다(우선순위는 UI 다시 그리기·유닛 갱신 뒤).
- 확인: `test/ui/perf-hud.test.js` 4, `test/diag.test.js` 1; Windows Chrome(844×390 @3x) 실제 솔로 대전: 제목 화면부터 표시, 전투 중
  `sim … (60 t/s) · js 0.9 · draw 0.3`, `3d 20 calls`, 진단에 `perf: R1 COMBAT …` 줄, 주소 없이 다시 열어도 켜짐, `?perf=0`으로 꺼짐.
  실제 iPhone Safari 확인 2026-10-16(관리자의 홈 화면 앱 관전 로그 두 개에 `perf:` 줄 18개).
- **보고서 보강** (2026-10-16, 관리자 제공 iPhone 12 Pro 관전 로그 두 개: 품질 높음 → 중간에 중, 어느 쪽이 병목인지 로그만으로 가를 수
  없었음): `perf:` 줄의 시각은 다른 줄과 같은 UTC 벽시계(`15:31:07–15:32:19`) — 휴대폰은 앱이 멈춘 동안 `performance.now()`가 서서
  페이지 기준 시계가 `mount:`·`render events:`와 2분 넘게 어긋났다. 품질·렌더 해상도(`q high res 2/2` = PIXI/3D 보드, 3D 없으면 `-`)가
  바뀌면 줄을 나눈다. `worst`(가장 긴 프레임 간격), `stalls N (max X s)`(페이지가 보이는 채로 1초 넘게 프레임이 없던 것 — 숨은 페이지와
  구분, fps에서 뺌), `no frames N`(프레임 없는 표본, fps·p95에서 뺌), `js X (3d …, fx …)`(js 안의 3D 보드 CPU·이펙트 몫),
  `other X ms`(55 fps 밑 표본에서 프레임 − js − draw − sim: GPU·합성 또는 프레임 밖 메인 스레드 일), `peak js …, draw …, 3d … ms`(한 프레임
  최대값: 보기 `takePeaks()`, 1초마다 비움). 테스트 `test/ui/perf-hud.test.js`.
- **진단 보강 2** (2026-10-28, 관리자 iPhone 12 Pro 1.5.7 솔로 초월 R1–R15 로그: 준비 단계 `js`가 유닛 수 그대로인데 R10 → R15 3배, `other`가
  R6부터 14–23 ms로 평평 — 무엇이 늘었는지 로그로 못 가름): `perf:` 줄에 넷을 더한다. ① `parts …`: 필드 프레임 JS를 구간별로(보기
  `stats().parts`, `cpuMs`와 같은 이동 평균) — `misc`(카메라·HUD 확대·경로 커서), `b3`(3D 보드 그리기), `tiles`(타일 투영·배경·타일 애니메이션),
  `ev`(전투 이벤트·스냅숏 동기화), `units`(유닛 보기 갱신, 임포스터 그리기 포함), `inf`(活性源石 「!!!」 표시), `hud`(피해 숫자), `status`
  (`syncStatusFx`+`syncGoldenFx`), `fx`(`fxGame.update` 전체), `imp`(임포스터 아틀라스 flush); 합이 `js`보다 작은 몫은 그 앞의 일.
  ② `ui X ms/s (N/s)`: UI 다시 그리기(Preact 묶음 렌더, 켜져 있을 때만 `options.debounceRendering`을 감싸 잼)의 초당 메인 스레드 시간.
  ③ `msg X ms/s (N/s, K kB/s)`: 서버 메시지 처리(`net.js` `rx`: 파싱과 저장소의 동기 리스너)의 초당 시간·개수·크기. 브라우저의 스타일·
  배치·칠하기는 여전히 `other`. ④ `held …`(줄의 마지막 표본, 10초마다): 페이지가 들고 있는 것 — PIXI 표시 객체 수(그려지는 것), 텍스처
  캐시(Texture/BaseTexture), ticker 리스너, 문서 요소 수, 보기 맵(유닛/적 미리 보기/전투에서 사라진 것), 이펙트 층(살아 있는 것/노트/궤적);
  판 동안 줄지 않고 늘기만 하면 누수(보기 `census()`). 그리고 `imp a–b`(임포스터 간격 범위). 글자 표시엔 `ui …ms/s · msg …ms/s` 한 줄.
  측정 기능이지 동작 변경 없음(프레임당 `performance.now()` 12번 더). 테스트 `test/ui/perf-hud.test.js`.
- **진단 보강 3** (2026-10-28, 같은 iPhone의 보강 2 로그: 보스전 마지막 공세 js 28.8 ms 중 이펙트 층 12.6·유닛 갱신 9.6, UI가 전투 중 초당
  13–18번 다시 그림, `other`가 일이 거의 없는 프레임에서도 15 ms 안팎): ① `lost X ms/f @NHz` — 평균 프레임 간격 − 화면 주기(페이지가 열린 뒤
  본 꾸준한 10초 창 — p95 < 중앙값 × 1.25 — 의 중앙값 중 가장 짧은 것; 처음엔 10백분위를 썼는데 iPhone의 프레임 시각이 15·17 ms로 흔들려
  60 Hz를 63–71 Hz로 읽어 `lost`가 1–3 ms 부풀었다, 2026-10-28 2차 로그). `other`는 화면 주기를 기다린 시간까지 포함하므로(60 Hz에서 일이 2 ms인 프레임도 16.7 ms),
  화면이 새 그림을 못 받은 시간은 `lost`로 읽는다. ② `js … (fx X: upd U draw D)` — 이펙트 층을 플레이어 갱신(입자 계산)과 three.js 그리기로
  나눔(`fxGame.stats()`의 두 값, 0.5 ms 미만이면 생략). ③ `ui …: 이름 ms/s/회/s, …` — 다시 그리기 묶음의 뿌리 컴포넌트(자기 상태가 바뀌어 다시
  그려진 컴포넌트, 하위 포함 시간) 상위 3개: Preact의 `options.__b`(내장본의 `_diff`)·`diffed` 훅을 기존 훅(preact/hooks) 앞뒤로 이어 깊이 0의
  컴포넌트를 잼. ④ `top units id [boss] [imp] ms, …` — 10초 동안 `update()`가 가장 오래 걸린 유닛 보기 3개(프레임당 ms, 보스·impostor로 그림 여부),
  `top fx 이름 ms ×개수` — 플레이어 갱신이 가장 오래 걸린 이펙트 3개(프레임당 ms, 프레임당 인스턴스 수; `fxGame.perfTop()`). 측정 기능이지 동작
  변경 없음(유닛·이펙트마다 `performance.now()` 두 번). Windows Chrome 솔로 R1–R2 확인: `ui …: MatchScreen 8.1/4.7, GameScreen 2.4/0.4,
  Countdown 0.7/4`, `top units chess_char_1_12_a 0.2, …`, `top fx … ×0.6`, `lost 0.4 ms/f @161Hz`. 테스트 `test/ui/perf-hud.test.js`.
- **진단 보강 4** (2026-10-30, 관리자 제보: PC 「높음」에서 협동 보스전 이펙트가 기본(절차) 이펙트로 보이고 유닛 움직임이 끊김 — 적응 부하 단계
  2·3(유닛 2프레임에 한 번, 이펙트 「중간」 경로, 단계 3은 일반 공격 공식 이펙트 생략·궤적 절차 탄)과 맞는데 단계가 왜·언제 올랐는지, 공식
  이펙트가 무엇 때문에 빠졌는지 로그로 못 가름): 보기 `census()`(10초마다)에 셋을 더하고 `perf:` 줄에 찍는다. ① `lod a–b (s 0/1/2/3)` — 단계별로
  머문 초(`adaptLoad`가 세는 프레임만: 숨은 페이지·250 ms 넘는 프레임 제외). ② `lod steps 0→1 hh:mm:ss (M ms, worst W ms, N views, battle), …` —
  단계가 바뀐 시각(UTC), 그때의 평균 간격(올림은 약 1초·내림은 약 2초 평균, 「적응 부하 단계」)·올릴 때의 보기의 일 평균(`work`), 올린 느린 구간의 가장 긴 프레임(내릴 때는 없음), 보기 수, 준비/전투; 줄마다 6개까지(`+n`),
  10초에 12개까지. 긴 프레임 몇 개로 오른 것(이펙트 파일·텍스처 첫 올리기)과 계속 느려서 오른 것을 가른다. ③ `fx skip off B, trail C ·
  files F (wait S ms, max X) · lost L · first R · layer 상태 (n tries)`(`first`는 2026-10-31: 꼬리 프리팹이 아직 안 받아져 절차 탄으로 쏜 수 — 일반 공격·스킬
  탄·적, 0이면 안 찍음; rules/fx.md 「보스 정비 때 미리 받기」) — 공식 이펙트가 있는 유닛(오퍼레이터 묶음·적)의 일반 공격 중 이펙트 층이 아직 없을 때 온 것(불러오는 중이면 늦게, 실패·컨텍스트 잃음이면 절차), `MAX_TRAILS`(12) 때문에 절차 탄이 된 궤적,
  처음 받은 이펙트 파일 수와 기다린 시간 합·최대, 잃은 WebGL 컨텍스트, 줄 끝의 층 상태(`on`·`loading`·`off`·`nowebp`·`none`)와 이 페이지의 불러오기
  시도 수(`fxGame.perfSkips()`). 측정 기능이지 동작 변경 없음(궤적 상한 검사가 `trailFull()`로 셈, 공격 이벤트마다 비교 몇 번). Windows Chrome 1600×900
  솔로 R4 전투 CPU ×12 확인: `lod 0–3 (s 15/1/1/14) | lod steps 0→1 … (59 ms, worst 88 ms, 14 views, battle), 1→2 … , 2→3 … | fx skip lod3 17, off 0,
  trail 0 · files 7 (wait 1393 ms, max 303) · layer on (1 tries)`. 테스트 `test/ui/perf-hud.test.js`.
- **진단 보강 5** (2026-10-31, 관리자 iPhone 12 Pro 1.5.10 솔로 「높음」 고정 한 판 로그: 후반 `other` 14–23 ms, 46분 쉬고 이어 해도 그대로 —
  관리자 질문 「GC가 안 돼 쌓이는 이펙트 데이터가 프레임을 떨어뜨리나」를 `held`로는 못 가림): `held`가 세지 않는 GPU 메모리를 `census()`에 더하고
  `perf:` 줄에 `gpu 3d T/G (drawn P %), fx T/G, fxlib T/M/D, spine N (W MB, idle I)`로 찍는다 — 3D 보드 renderer의 GL 텍스처·지오메트리 수와 그 줄
  동안 실제로 그린 프레임 비율(아래 「3D 보드 그대로면 다시 그리지 않기」), 이펙트 층 두 renderer의 GL 텍스처·지오메트리(라이브러리 텍스처 하나가
  두 층에 올라가면 둘), 이펙트 라이브러리(`FxLibrary`: 텍스처·메시·정의 — 판 동안 쌓이고 보기를 부술 때 비움), 스파인 LRU의 골격 수와 추정 무게
  (`spineDataWeight`, idle = 놓았지만 다시 쓸까 남긴 것). `held`처럼 판 동안 한 방향으로만 늘면 누수. 그 판 로그 판단: `held`의 표시 객체·이펙트
  인스턴스·보기·DOM은 단계마다 돌아오고(누수 없음), `other`가 프레임마다 고르게 커서 GC 멈춤(튀는 긴 프레임)이 아니라 GPU 몫 [추정·화면: Safari는
  JS 힙·GPU 시간을 못 읽음]. 측정 기능이지 동작 변경 없음. 테스트 `test/ui/perf-hud.test.js`.

## 3D 보드 첫 그리기 미리 준비 (2026-10-16, 관리자 제공 iPhone 12 Pro 로그 「필드가 뜬 직후 한 표본이 프레임 0, PIXI 그리기 평균 277 ms」)
- 측정 기능의 `perf:` 줄로 본 멈춤은 필드 진입 직후(엔진 마운트가 끝나고 3D 보드·공식 씬이 막 도착한 구간)였다. Windows Chrome에서 같은
  순간을 재면(렌더 데모, 844×390 @3x) 두 프레임이 길었다: ① 새 3D 보드의 첫 그리기 160–250 ms — 게임은 마운트 **뒤에** 스테이지를 넣으므로
  (`screens/game.js`) 보드 메시의 셰이더 7–8개가 그 프레임에 한꺼번에 컴파일됨 ② 공식 씬이 도착해 절차적 보드를 바꾸는 프레임 260–290 ms —
  섬 전체의 셰이더 컴파일·텍스처 업로드·그림자 맵이 한 프레임에.
- 이제 둘 다 화면에 넣기 전에 준비한다(`board3d/scene.js`): `_prepare`가 `renderer.compileAsync`(브라우저에 KHR_parallel_shader_compile이
  있으면 메인 스레드를 막지 않음)로 프로그램을 컴파일하고 텍스처를 프레임당 하나씩 `initTexture`, 최대 `WARM_MAX_MS`(8초) 뒤엔 그대로 진행.
  공식 씬은 화면 밖에서 지어 준비한 뒤 바꾸고(`_warmOfficial`, 그동안 절차적 보드 유지·다시 받지 않음), 새 3D 보드(`render/app.js` `warm3d`)는
  캔버스를 숨기고 그리지 않은 채 2D 보드를 보이다가 **스테이지가 들어와 그 스테이지로 준비가 끝나면** 3D로 바꾼다(스테이지 없는 보드는 숨긴 채
  기다림, `setStage`가 다시 준비). 그래서 진입 직후 2D 보드가 잠깐(준비 시간만큼) 보일 수 있다 — 멈춘 화면 대신.
- 측정(Windows Chrome, 같은 장면 A/B): 3D 보드 첫 그리기 160–250 → 8–13 ms, 공식 씬 교체 프레임 260–290 → 11–28 ms. 남은 긴 프레임은 3D 보드를
  만드는 순간(로딩 중)뿐. 테스트 `test/render/board3d-official-retry.test.js`(준비 중엔 절차적 보드·한 번만 받음·준비 끝나면 교체, compileAsync
  없는 렌더러는 바로 교체, 준비 중 파기). [화면 미확인] iPhone Safari에서 진입 직후 멈춤이 사라졌는지(`perf:` 줄 `stalls`·`peak draw`),
  Safari의 KHR_parallel_shader_compile 지원 여부(없으면 `compileAsync`도 준비 단계에서 메인 스레드를 막는다 — 멈춤이 3D가 보이기 전으로 옮겨질 뿐이고,
  텍스처를 나눠 올리는 몫만 남음).

## 3D 보드 그대로면 다시 그리지 않기 (2026-10-31, 관리자 iPhone 12 Pro 「높음」 고정 로그: 후반 준비·전투가 GPU 몫(`other`)으로 31–45 fps)
- 3D 보드는 매 프레임 화면 전체(높음: 배율 2, 그림자·환경광·안개)를 다시 그렸다. 이제 `board3d/scene.js render()`가 보드가 보여 주는 것이 바뀔 수
  있을 때만 그리고, 아니면 캔버스가 마지막 그림을 그대로 보인다(WebGL 캔버스는 다시 그리지 않으면 마지막으로 낸 그림을 계속 보임). 그리는 때:
  카메라(`version`)·크기 변화, 다시 짓기(`setStage`·`setArea`·`setBattleRect`·`setQuality`·공식 씬 교체 → `_touch`), 초점 밝기 이동(목표에
  0.002칸 안이면 목표로 맞추고 멈춤), 누출 깜빡임(0으로 돌아온 한 프레임 포함), 그림자 맵 다시 그리기, 전투 장치(`createDevice` 상자 — 매 프레임
  움직임), 배치 색·범위 줄무늬 변화(`TileOverlay.rev`)·활성 오리지늄 이펙트 변화(`InfectionFx.rev`), 그리고 움직이는 재질이 화면에 있을 때(물·늪·
  감염·연무 타일, 공식 씬의 물 `StylizedWater` — `official.js animated`, 범위 줄무늬, 활성 오리지늄 이펙트) 매 프레임. 그래도 1초(`BOARD_REDRAW_MAX_S`,
  그리기 시계)마다 한 번은 그린다 — 검사가 놓친 변화가 있어도 늦어야 1초.
- 효과는 스테이지에 달림: 움직이는 재질이 없는 스테이지(렌더 데모에선 act2autochess_m01)에서 보드 GPU 일이 거의 없어지고, 공식 씬에 물이 있는
  스테이지(act1 전부·act2 m02·m04)와 움직이는 타일이 있는 스테이지(데모의 act2 m03)는 그대로 매 프레임. 같은 그림이 목표: Windows Chrome(GPU) 렌더 데모 act2autochess_m01 준비 1280×720에서 1초에
  1번 그림(나머지 약 150프레임은 그대로). 배율 1(데스크톱)에선 남긴 그림과 새로 그린 그림이 게이트 상자에서 6–17 픽셀·1단계 다르지만, 같은 시각으로 두 번 그려도
  그만큼 다름 — 보드의 MSAA(배율 < 2에서만 켬, `render/app.js` antialias)가 게이트 상자의 겹친 투명 면(가산·알파)을 그릴 때마다 조금 다르게 섞음(MSAA 없는
  배율 2에선 매번 같고, 디더링을 꺼도 그대로). 배율 2(폰과 같은 조건, MSAA 없음)에선 남긴 그림 = 새로 그린 그림(바이트까지 같음).
  보고서 `gpu 3d … (drawn P %)`로 폰에서 비율을 본다. 테스트 `test/render/board3d.test.js`(그대로면 안 그림·바뀌면 그림, 움직이는 재질은 매 프레임).
  [화면 미확인] iPhone Safari에서 `other`가 줄었는지(물 없는 스테이지 준비 단계).

## 필드 첫 프레임 미리 올리기·튕긴 페이지 기록 (2026-10-17, 관리자 제공 iPhone 홈 화면 앱 관전 로그 두 개, 품질 중, 4인 협동 ABYSS)
- 로그: 8라운드까지 관전하다 페이지가 통째로 다시 열렸다(`page open 0m 37s` — 소켓만 끊긴 게 아님). 성능 표본·오류 기록은 메모리에만 있어
  그 전 라운드의 수치가 모두 사라졌다. 남은 37초: `mount:` `engine in 12.5 s`(그중 `setup` 9.5 s — 동기 구간이라 안쪽을 몰랐음), 이어
  `stalls`가 두 표본에 걸친 하나의 멈춤(14 s + 11.2 s: 그 사이 프레임 하나, 그 프레임의 PIXI 그리기 11 s — `draw 1107.5` = 지수 평균 0.1 × 11075)
  — 로딩 화면은 DOM이지만 지우는 것도 다음 화면 갱신이라 약 25초 그대로 떠 있었다. 다시 관전한 R8–R10은 품질 중에서 57–60 fps(js 3–5 ms).
  JS가 짧은데 그리기가 길어 GPU 쪽(첫 그리기의 텍스처 업로드·셰이더 컴파일)으로 봤으나, 같은 때 3D 보드도 준비 중이라 그 GPU 일을 기다린
  몫일 수도 있다 — 아래 계측으로 가른다.
- 처리 ① 필드 첫 프레임(`render/app.js` 「first frame」): 마운트가 끝나도 view가 준비될 때까지 world 층을 그리지 않고(`renderable`), 프레임마다
  화면에 걸린 base texture 중 아직 GPU에 없는 것을 `UPLOAD_MS` 6 ms 안에서(최소 하나) `renderer.texture.bind`로 올린다. 스테이지나 모드가
  들어오고, 불러오는 유닛 모델(`_spineBusy`)이 없고, 올릴 텍스처가 두 프레임 연속 없으면 world를 한 프레임 그리고 그 뒤 `ready`를 낸다
  (`view.isReady()`). 마운트 뒤 `READY_MAX_MS` 6초면 그대로 연다(남은 것은 예전처럼 그 프레임에). `[ASSUMED]` 6 ms·6초. 경기 화면
  (`screens/game.js`)은 `ready`까지 로딩 화면·`LOADING FIELD`를 유지한다 — 멈춘 필드 대신 움직이는 로딩 화면, 대신 유닛 모델이 다 올 때까지
  (최대 6초) 로딩 화면이 더 길 수 있다. 간이 보기(DOM)는 바로 준비, 간이 보기에서 넘겨받는 늦은 엔진도 로딩 화면을 다시 띄우지 않는다.
- 미리 만든 필드(2026-11-28, `view.park`): BATTLE_CHECK 앞 단계에서 미리 만든 view(`ui/fieldHost.js prewarmField`, 관리자 노트 「협의
  가동(VS) 화면 시안」 「끊김 측정」 — `ui.md` 「협의 가동 VS 화면」 「끊김 없이 열기」)는 `parked`로 태어난다: 위 문이 열리지 않은 채(6초 시계도
  안 돎) 프레임마다 텍스처를 올리다 두 프레임 연속 올릴 것이 없으면 ticker를 멈춘다(그 뒤 보드 그림·3D 보드·무대 씬이 오면 다시 돌려 올림),
  부하 단계·자동 품질은 그동안 재지 않는다(다른 화면의 프레임이다). `park(false)`에서 ticker가 돌고 문의 시계가 시작돼, 경기 화면은 갓 마운트한
  view처럼 손·보드 기물이 올라올 때까지 로딩 화면을 지킨다. 보고서 `mount:`의 시각은 미리 만든 때부터라 `arrived:`의 `unparked`가 화면이 받은
  때다. 재발 방지: `test/ui/fieldHost-lifecycle.test.js` 「made ahead」(브라우저의 멈춤·다시 돎은 `SP_REAL_E2E` 실제 판).
  세운 view에는 앞 단계의 손·보드 기물도 넣는다(`prewarmField` → `setPrep(m.private, { editable: false })`, m.private가 바뀔 때마다 다시 —
  기물의 Spine 파싱이 VS 첫 0.3초에서 앞 단계로 옮겨감). 세운 동안 받은 prep은 「페이지의 첫 상태」다(`render/app.js` `quietPrep`): 떨어지는
  연출·배치 소리(`pieceDeploy`)·정예 합성음(`eliteGained`)·합성 연출이 없고 기물은 제자리에 선다 — 갓 마운트한 view가 첫 setPrep에서 그러듯.
  화면에 보인 뒤 경기 화면의 첫 `setPrep`도 같다(그때 마운트했다면 그것이 첫 상태였다; 안에서 다시 넣는 것 — prep 필드·늦은 자원·데이터 —
  은 그 조용함을 끝내지 않음), 그다음 상태부터 새 기물이 소리와 함께 떨어진다. 세운 동안 모델을 받는 중이면 ticker를 멈추지 않고(받은 모델의
  텍스처까지 올림), `setPrep`은 멈춘 ticker를 다시 돌린다. 보인 뒤 첫 `setCamera`는 곧바로 선다(갓 마운트한 view는 mode `idle`이라 그랬다 —
  미리 만든 view는 이미 `prep`이라 날아가던 것). `view.setStage`에 지금 보드의 레코드를 다시 주면 아무것도 안 한다(전엔 같은 레코드에도 보드를
  다시 깔고 적 미리보기 칸의 모델을 다 다시 만들었다 — 미리 만든 view에서는 그것이 VS 첫 프레임에 왔음); 전투 진입이 다른 무대로 바꾸면 그
  기억은 지운다. 재발 방지: `test/render/made-ahead.browser.test.js`(`RENDER_E2E`), `test/ui/fieldHost-lifecycle.test.js` 「made ahead: the
  player's pieces」.
- 처리 ② 계측: `mount:` 줄의 `setup`이 부분을 나열한다(`setup 9.5 (app …, fx layer …, backdrop …, tiles …, effects …, 3d …, fonts …, input …,
  layout …, rest …)`, 0.05초 미만은 생략; `diag.js mountTimer` `part`). `arrived:`에 `frame n s (js, draw ms)`(마운트 시작 뒤 첫 PIXI 그리기 —
  world는 아직 안 그림)와 `shown n s (텍스처 n개 n s, 가장 긴 한 개 ms, 보인 프레임 js·draw ms[, cut at 6 s][, 3d still warming])`.
  이펙트 층 비용(`fx`)의 지수 평균이 이펙트 없는 프레임에서 서 있던 것도 고쳤다 — 이제 그 프레임은 0으로 섞인다(이전 로그의 `js 3 (fx 24.6)`처럼
  js보다 큰 값이 나왔음).
- 처리 ③ 앞 페이지 기록(`diag.js installPageRecord`, `main.js` boot): 이 페이지의 보고서 줄(`render events:`·`mount:`·`perf:`·최근 오류 10개)을
  localStorage `sp.diag.page`에 둔다 — 보이는 동안 10초마다, 오류·렌더 사건·마운트 단계 1초 뒤, 숨김·닫힘 때 바로. 다음 페이지의 진단 정보 끝에
  `previous page:` 줄(열린 구간, 버전, 끝난 방식: `closed`(pagehide) / `ended in the background, hidden since …` / `on screen at its last record`
  (튕김 또는 화면에 있는 채 시스템이 끝냄))과 `prev …` 줄. 6시간 넘은 기록은 안 붙인다. 브라우저당 한 기록이라 탭 둘이면 서로 덮어쓴다.
  이름 가리기는 보고서 전체에 그대로 적용.
- 확인: `test/diag.test.js`(부분·도착 설명, 앞 페이지 줄 3종, 이름 가리기), `test/diag-page.test.js`(읽기·쓰기·숨김·닫힘·뒤로 가기 캐시),
  `test/render/fieldview.browser.test.js` 「first frame」(Windows Chrome 렌더 데모: 텍스처 51개를 올린 뒤 2.6 s에 보임, 상한 안 닿음).
  iPhone 홈 화면 앱(1.4.6 관전 로그, 2026-10-17): 11 s 멈춤은 줄지 않고 텍스처 한 개의 bind로 옮겨 갔고(아래 「2D 판 타일 아틀라스」),
  `setup`의 부분은 `tiles 7.3`, 앞 페이지 `previous page:`·`prev perf:`는 붙었다.

## 2D 판 타일 아틀라스·첫 텍스처 이름 (2026-10-17, 관리자 제공 iPhone 홈 화면 앱 관전 로그, 1.4.6, 품질 높음)
- 로그: 진입이 간이 보기 → 늦은 엔진 → 3D(마운트 41.8 s 뒤) 순서라 그동안 2D 판이 화면에 있었다. `setup 7.6 (tiles 7.3, …)`,
  `frame 12.6 s (js 7, draw 4501 ms)`, `shown … 2 textures up in 11.1 s, longest 11075 ms, cut at 6 s` — 위 「필드 첫 프레임」의 미리 올리기는
  멈춤을 없애지 못하고 텍스처 하나의 `bind` 안으로 옮겼다(6초 상한은 bind가 돌아온 뒤에야 본다). 같은 로그의 앞 페이지는 3D가 먼저 떠
  `5 textures up in 0.0 s`. 앞 로그(위 절)도 11075 ms였다(지수 평균 1107.5) — 같은 값이 두 번이라 실제 일보다 고정된 대기 시간 초과처럼 보인다.
- `tiles` 7.3 s는 `TileField` 생성자의 `tileAtlas()`(2048² 캔버스에 재질 칸 64개)다. 칸마다 거터를 늘리는 `drawImage`가 아틀라스 캔버스를
  **자기 자신에** 그렸고(칸당 4번, 256번), WebKit은 캔버스를 자기에게 그릴 때 원본 버퍼 전체(16 MB)를 복사한다 [추정: WebKit 소스 기억, iPhone
  실측 없음]. 이제 칸을 CELL²(256²) 작업 캔버스에 그리고 거터를 늘린 뒤 아틀라스에 한 번 복사한다(`textures.js tileAtlas`). Windows Chrome A/B:
  픽셀은 반투명 픽셀의 반올림 ±1(절차적 840바이트·판 그림 34바이트 / 16 MB)만 다르고 UV 같음; 시간은 Chrome에선 차이 없음(자기 복사가 싸다).
- 11 s 텍스처가 무엇인지는 아직 모른다 [추정: 이 2D 판 아틀라스]. 보고서에 이름을 남긴다: `shown`의 `longest n ms (canvas 2048×2048)`(원본 종류
  `canvas`/`img`/`bitmap`/`other`와 크기), `frame`의 `n new textures, largest …`(첫 PIXI 그리기 직전에 그 그리기가 올릴 텍스처, world 층 제외).
- 확인: `test/render/fieldview.browser.test.js` 「first frame」(두 메모 형식), `test/render/originium-cell.e2e.test.js`,
  `test/render/feedback1f-down-tile.browser.test.js`. [화면 미확인] iPhone 관전 진단에서 `tiles`가 줄었는지, `shown`·`frame`이 이름 짓는 텍스처.

## upstream 버그 이슈 이식 — 렌더 (2026-10-15)
upstream 새 버그 이슈의 수정 PR 중 sim 수정에 기대는 렌더 쪽(관리자 결정 2026-10-15). sim 쪽 근거는 `sim.md` 「upstream 버그 이슈 이식 (2026-10-15)」.
- **假想敌：镜膜 멈춘 팬**(upstream #481, upstream PR #613): sim이 첫 침묵에 폼 `stopped`를 낸다 → `units.js FORMS.enemy_9011_acrefr.stopped` =
  `B_Idle`/`B_Move`/`B_Die`/`B_Attack`(모델의 A_*·B_* 두 클립 묶음 중 B, 전환 클립 없음). 늦게 들어온 관전자는 UnitInfo `form`으로 처음부터 B 모델.
  **[추정]**(PR 그대로): B 묶음이 팬이 멈춘 모습이라는 것은 클립 이름과 upstream PR뿐(클라 Graphic 표는 대조 안 함).
  그 순간의 fx `phase`(kind `stopped`)는 `fx/kinds.js SILENT_PHASES`에 넣어 대체 이펙트(보라색 사라짐)를 그리지 않는다 — 모델이 바뀌는 것으로 보이고,
  공식에 그 순간 이펙트가 있다는 근거가 없다 **[추정]**(upstream은 대체 이펙트를 그림).
  테스트 `test/render/forms.test.js`(PR: A_Idle → setForm 뒤 B_Idle·B_Move·B_Attack·B_Die, 늦은 관전자는 처음부터 B). [실제 판 이상 없음 2026-10-28] 침묵 뒤 B 모델·침묵이 끝나도
  HP 바 상한 그대로·늦은 관전자.
- **假想敌：淤困 부착 闪现**(upstream #600, upstream PR #559): sim이 부착 순간 적을 접촉 지점(저지자 앞 약 0.7칸)에서 저지자 칸 중심으로 옮기고 fx `teleport`
  `{ id, fromX, fromY, kind: 'parasite' }`를 낸다. `interp.js SnapshotBuffer`는 이 fx(`kind: 'parasite'`, 유닛 id 있음)만 거리와 상관없이 위치 끊기로 쓴다 — 그 사이
  구간은 fx 시각까지 접촉 지점에 있다가 끊고, 그 구간에서 걸음 외삽도 안 한다. fx가 연출용으로 소비·폐기돼도 시각 목록(`parasiteBlinkTimes`, 가장 오래된 스냅샷
  뒤만 남김, `reset`에서 비움)으로 남는다. 다른 teleport fx는 기존 규칙(2.5칸 넘으면 끊기, 아니면 보간) 그대로.
  그 순간의 모습은 클라 프리팹대로(관리자 결정 2026-10-15 「공식대로」): `enemy_9007_acelem` 프리팹에는 闪现 이펙트가 없고, 천부(`Talents/1`)의
  `enemy_acelem[to_parasitic]`이 모드 Parasitic으로 바꾼다 — 그 모드의 Anim 능력이 `Parasitic`(1.2 s)을 한 번, `_replaceAnimPairs` Idle → `Idle_2`(부착 동안).
  그래서 sim은 부착 때 폼 `parasitic`(teleport fx에 `form`), 막기가 끝나면 폼 `detached`(조용한 `phase` kind `detached`, 2026-12-13까지 null — 「적 프리팹 모드의 클립」 가상적: 정체)를 내고, `units.js FORMS.enemy_9007_acelem.parasitic`
  = change `Parasitic`, idle `Idle_2`; `fx/kinds.js`는 teleport kind `parasite`와 phase `detached`에 대체 이펙트를 그리지 않는다. 막기가 끝나면 Default 모드로
  돌아가는 것은 **[ASSUMED]**(부착 버프가 막기와 함께 풀림, PRTS 「附着效果在解除阻挡时解除」). 프리팹의 `_attachOffset`·`_easeType`은 그림자(ShadowController) 값이라
  붙는 움직임과 무관하다. 클라 프리팹은 EN 번들 `battle/enm_pfb_28.ab`에서 읽음. golden: roster-019의 fx 수만(`detached` 13개).
  테스트 `test/render/interp.test.js`(PR 두 개: 짧은 parasite blink는 끊기·외삽 없음, 다른 짧은 teleport는 보간; + 실제 sim 스냅샷·fx를 버퍼에 넣는 경우). PR의
  `test/render/browser.test.js` 브라우저 경우는 충돌·브라우저 필요로 안 가져왔다. `test/render/forms.test.js` 「淤困」(Parasitic → Idle_2 → Idle, 늦은 관전자, 대체 이펙트 없음).
  [실제 판 이상 없음 2026-10-28] 淤困이 막은 오퍼레이터 칸 중심에 미끄러지지 않고 붙으며 Parasitic 동작 뒤 Idle_2, 막기가 끝나면 Idle·Move.

## upstream 0.2.5–0.3.1 버그 수정 이식 — 렌더 (2026-10-17, 관리자 결정)
upstream v0.2.4 → 0.3.1 사이 버그 수정 커밋 중 우리에게도 있던 렌더 결함.
- **원점이 몸 가운데인 적의 HP바** (upstream `7b4f512c`): 적 HP바·이름표 높이를 setup-pose 상자의 높이(`actor.height` = `bounds.height`)로 잡아, 원점이
  몸 가운데인 모델은 보이는 머리보다 한참 위에 바가 떴다. 이제 원점 위로 뻗은 길이(`bounds.y + bounds.height`, 20…900으로 자름)로 잡는다
  (`render/units.js headTilesForUnit`). 발 기준 모델(y ≈ 0, 대부분)은 거의 안 바뀐다. 우리 `UNIT.modelScale`은 0.0027(upstream 1/320)이라 칸 수가
  upstream 숫자의 0.864배: 롯체이서(逐腐兽)·광기의 롯체이서 1.60 → 0.70칸, 데겐블레허(锏, 보스) 2.20 → 0.96칸, 사냥개 Pro·빅 밥은 변화 0.01칸 미만.
  확인: `test/render/bar-head.test.js`(upstream 판을 실제 `assets.json` 상자·우리 배율로), `test/render/playtest6-enemies.test.js`(합성 상자 높이 390 → 520:
  우리 배율로는 위 240단위면 모든 바가 하한 0.55에 걸려 비교가 안 됨). [실제 판 이상 없음 2026-10-28] 롯체이서의 HP바가 머리 바로 위.
- **처음 그리기 전 기물의 화면 사각형** (upstream `1df530f2`): `view.pieceScreenRect`가 이번 프레임에 만든 유닛의 아직 투영 안 된 (0, 0) 기록으로 사각형을 돌려줘,
  보충(替补) 표시(`screens/game/standInTags.js`)가 한 프레임 캔버스 모서리에 뜰 수 있고 브라우저 시험이 그 자리를 잡았다. 이제 뷰마다 첫 `update`의 투영에서
  `placed`를 켜고(`render/units.js` UnitView·ItemView·DeviceView), 그 전에는 `null`(`render/app.js`). 시험 쪽 `piecePoint`(`test/e2e/client.mjs`,
  `test/ui/real.e2e.test.js`)는 그려지고 멈춘 기물을 2.5 s까지 기다린다. 확인: `test/render/unitview.test.js` 「no screen rect before the first draw」.
  [실제 판 이상 없음 2026-10-28] 보충 오퍼레이터를 사서 벤치에 놓는 순간 「替补」 표시가 모서리에 깜빡이지 않음.
- **공식 씬 위 특제 수상 플랫폼** (upstream `205f3bb7`의 장치 부분): 공식 씬은 절차 보드 메시(장치 판이 들어 있던)를 대신하는데, 공식 장치 모델은 사격대
  (`trap_1106_achplat`, 위 「공식 스테이지 3D 씬」 기기 모델)만 놓아 전장 #05(`act1autochess_m05`)의 특제 수상 플랫폼 64칸이 빈 물로 보였다. upstream은 절차 판을
  씬 위에 다시 그리지만, 우리는 사격대와 같은 방식으로 클라 프리팹을 하나만 추출해 놓는다: `scene_extract.py` `DEVICE_KEYS`에 `trap_040_canoe`
  (`pkgrps/btl_pfb_tokens_0.ab`, 배 + 반투명 그림자 판 `MT_shadow_boat`, 갑판 0.133·테두리 0.153·선체 바닥 −0.079 — 물 위 0.1409가 심해 씬 수면),
  `official.js OFFICIAL_DEVICE.waterPlatform`, `board3d/scene.js _buildDevices`가 활성 수상 플랫폼 칸마다. 그 위 유닛은 갑판에 선다
  (`scene.js waterPlatformFor` → `app.js` 스테이지 `waterPlatformHeight` → `tiles.js` devH; 절차 판은 그대로 0.2) [ASSUMED: 공식 유닛 높이는 안 읽음 — 사격대처럼 판 위].
  봉인된 지면(`trap_1107_acblock`, 전장 #06)은 클라 프리팹에 렌더러가 없다(Graphic이 비어 있고 칸 옵션만 정한 뒤 스스로 사라짐 — EN 클라 `btl_pfb_tokens_4.ab`
  확인 2026-10-17) — 공식 씬에서도 장치가 그리는 것이 없으므로 안 그린다(upstream은 절차 판). 추출하지 않은 서버(모델 없음)는 예전처럼 수상 플랫폼을 안 그린다.
  확인: `test/render/board3d-official-devices.test.js`(배치·한 칸 한 번·갑판 높이·2D 칸 높이; 실제 추출물 사례는 추출이 있을 때만). 추출 확인 2026-10-17:
  EN 클라에서 `--devices`를 임시 폴더로 돌려 장치 3개·그룹 4개·텍스처 2개(`TX_boat_trap`, `TX_supplyshadow`), 배 메시는 불투명 표준 재질, 그림자는 UNLIT 반투명.
  [실제 판 이상 없음 2026-10-28] 전장 #05 공식 씬에서 수상 플랫폼 배가 물에 떠 있고 그 위 오퍼레이터의 발이 갑판에 닿음; 전장 #06의 봉인된 지면 4칸이 공식 씬에 어떻게 보이는지
  (씬 자체 표시가 있는지).
- **스텐실 없을 때 영역 눈알·가는 눈꺼풀** (upstream `43a5b571`, upstream #647): 스텐실 마스크가 꺼지면(붐비는 판·고화질 미만, `render/app.js pickClipping`) 눈꺼풀
  대체 처리(`render/spine.js SpineActor._eyeMaskFallback`, upstream #177 이식 — 위 「upstream 0.2.1·0.2.2 이식 — 렌더」 눈꺼풀)가 가린 슬롯의 중심이 클립 다각형 밖일 때만
  숨겼는데, 영역(region) 눈알은 pixi-spine 본에 없는 `bone.a…d`·`worldX`를 읽어 아예 못 쟀고, 틈처럼 닫히는 눈꺼풀은 중심을 지나 메시 눈알도 남았다 — 에이야퍄들라
  더 크비트 아스카의 깜빡임·S3에서 감은 눈 위로 눈알이 비쳤다. 이제 그린 면적 중 다각형 안 몫으로 정한다(`clipHides`: 1/4 미만이면 숨김, 1/2 이상이면 둠, 그 사이는
  중심; 영역은 `bone.matrix`로 잼; 오목한 클립 안에 통째로 든 슬롯은 둠 — 안젤리나 더 멜로우 위시의 무기 빛). [ASSUMED] 두 몫(1/4·1/2)은 upstream 값, 슬롯
  단위 전부/전무도 그대로 근사. 페페 쓰러짐은 0.13 s → 0.10 s부터 숨김(upstream 기대값 그대로 통과). 확인: `test/render/eyemask.test.js`(합성 골격 — 늘 돎 —, 실제 골격:
  에이야퍄들라 더 크비트 아스카·페페 등, 16건 통과), `test/render/eyemask.browser.test.js`(RENDER_E2E, 스텐실 켬/끔 픽셀 비교 — 안 돌림).
  [실제 판 이상 없음 2026-10-28] 고화질 미만에서 에이야퍄들라 더 크비트 아스카가 깜빡일 때와 S3 동안 눈이 감겨 보임.

## 8인 넓은 연합 방어 필드 그리기 (관리자 결정 2026-10-19, 공식에 없는 기능)

도우미 3명(29열)·4명(37열)의 넓은 연합 방어 필드(`sim.md` 「8인 협동 모드」)를 브라우저가 그린다. 공식에 없는 화면이라 모양은 모두 **[추정]**.
- **무대**: 전투 메타 `m.field.wide`(3 | 4, `Battle.fieldMeta`, 넓은 필드에서만)가 있으면 `render/app.js`가 무대 기록을 넓혀 그린다
  (`shared/wideField.js widenStageData` — 시뮬과 같은 열 규칙: 연합 방어 줄 6–13만 넓히고 나머지 줄(벤치·보스 필드·적 대기 칸)은 금지 칸으로 채워 대기 칸이
  두 번 안 그려짐, 되풀이 열의 장치는 둘(`~w`)). 정비·다른 필드로 가면 원래 무대로. 2D 타일(`tiles.js`)·3D 보드(`board3d/layout.js`)의 격자 폭은 무대 줄
  길이를 따름(21 / 29 / 37), 지어지는 3D 영역은 그 줄의 끝 열까지(`app/view.js boardArea`, 대기 칸 없음). 칸 집기·화면 사각형(`projection.js normRect`)·투사체
  끝·余 S3 벽·沙尘暴 표시도 전투 격자 37열 안.
- **공식 3D 씬**: 섬 한 벌을 오른쪽으로 8열(3명)·16열(4명) 옮긴 사본을 더해 그린다(`board3d/official.js setWide`: 지오메트리는 같이 쓰고 재질은 자르기
  값만 따로). 원래 씬은 x ≤ 18.5(옛 오른쪽 스폰, 붙인 절반이 끝나는 곳)까지, 사본은 그 오른쪽만(셰이더 `uClipX` discard). 사본의 숨김 묶음(HIDDEN@n)은
  사본 아래 무대 칸 기준. 섬 둘레 배경까지 그 선에서 자르면 바위 더미·절벽이 반쪽씩 붙어 어색했다(관리자 화면 확인 2026-10-20) → 씬을 삼각형이
  이어진 덩어리(같은 정점이나 같은 위치)로 나눠, 연합 방어 줄(8.5–12.5)에 안 걸치고 폭 14칸 이하인 덩어리는 중심이 이음매 어느 쪽이냐로 한쪽이 통째로
  그린다(`official.js WIDE_KEY`·`wideKeys`, 정점 속성 `aKey`, 사본은 `uKeyShift`). 필드·벽·모래 바닥·바다는 그대로 18.5에서 자름. **[ASSUMED]**
  덩어리 기준은 우리가 정함(한쪽 덩어리가 이음매 너머로 조금 겹치거나 빈자리가 날 수 있음).
- **카메라**: 넓은 필드의 全景은 필드 전체에 맞춘 카메라(공식 mid 카메라는 21열용 — `presetCamera`가 c1 > 20인 연합 방어 사각형을 맞춤 경로로),
  절반 보기는 공식 왼쪽 절반 카메라(`left_battle_camera_param`)를 그 절반의 열 오프셋(0·8·16·24)만큼 옮긴 것(`halfOffset`). 세로 화면은 그 절반 11열에 맞춤.
- **‹ › 전환**: 도우미마다 절반 하나 — 왼쪽부터 `H0`…`H3`(열 오프셋 ÷ 8; 첫 도우미가 맨 오른쪽), 가운데에 全景(4명 H0 H1 全景 H2 H3, 3명 H0 全景 H1 H2;
  `battle/observe.js cameraLayers·halfSide·layerCamera`). 前往查看·맹약 줄도 그 절반을 따름(`ui/watchBonds.js`). 2명 필드는 L / 全景 / R 그대로.
- **유닛 HUD 크기**: 공식 HUD(HP·SP 막대, 적 HP, 원소 고리 — `render/hud-bars.js`)는 카메라와 상관없이 화면에 고정된 크기라, 全景처럼 카메라가
  멀어지면 작아진 유닛에 비해 너무 크다(관리자 화면 확인 2026-10-20). 넓은 필드가 화면에 있는 동안 `render/app.js updateHudZoom`이 지금 카메라의 타일
  크기를 공식 2인 연합 방어 카메라의 타일 크기로 나눈 비율(최대 1, 최소 0.45)만큼 HUD 단위를 줄인다(`units.js hudU`). 절반 보기는 공식 배율이라 1.
  피해 숫자(`num-official.js`)는 그대로. **[ASSUMED]** 공식에 넓은 필드가 없어 비율 기준은 우리가 정함.
- **간이 보기**(`ui/fallbackField.js`): 같은 넓힌 무대, 타일은 12 px까지 줄여 화면 안에.
- 확인: `test/render/wide-field.test.js`(넓힌 무대 기록·장치 사본, 2D·3D 격자 폭, 3D 영역, 全景이 양 끝을 담음·절반 카메라 = 공식 왼쪽 절반 + 오프셋,
  ‹ › 층, 前往查看·맹약 줄, `fieldMeta.wide`, 공식 씬 사본의 위치·자르기·숨김 묶음 — 합성 지오메트리). 클라우드 헤드리스 Chromium으로는 간이 보기만 봄
  (3·4명 필드의 출구 하나·스폰 셋/넷이 8열 간격으로 나옴; Pixi 2D와 3D 보드는 그림 자산이 없어 안 그려짐).
- **[화면 미확인]**: Pixi 2D 판·절차형 3D 보드·全景/절반 카메라 구도·휴대폰 가로에서 37열이 읽히는지 — 로컬 Windows Chrome에서(공식 3D 씬 이음매와 全景의 유닛 HUD 크기는 2026-10-20 관리자 화면 확인).

## 제보 #10 조사 중 찾은 이펙트 계층·리소스 캐시 버그 (2026-10-28, 관리자 요청 「원인과 별개로 확정된 버그 수정」)
제보 #10(보스 전투 흰 화면, 1.5.7)의 원인을 찾다 확정된 버그들. 흰 화면 원인은 아직 모름 — 아래는 그와 별개로 코드·재현으로 확정된 것만.
- **리소스 워커가 캐시의 옛 판을 내줌**: `resource-worker.js answer()`는 캐시에 있으면 목록 해시와 비교하지 않고 내줬고, 옛 항목을 지우는 것은 페이지의
  `resources.js reconcile()`(페이지 시작 뒤 비동기)뿐이었다 → 추출물이 바뀐 배포 뒤 첫 로드에 옛 이펙트 JSON이 나갈 수 있었다. 워커는 새로고침에도
  살아 있고 목록 사본은 최대 5분 옛것이라, 목록 해시를 보는 것만으로도 모자랐다. 이제: 캐시 항목의 `X-SP-Hash`가 목록의 해시와 같을 때만 캐시로
  답하고(다르면 목록대로 다시 받아 캐시를 바꿈, 목록에 없으면 서버로), 페이지 로드(내비게이션)마다 목록을 다시 확인하며 그 확인이 끝날 때까지 캐시 답을
  기다린다(같은 ETag면 다시 읽지 않음). 목록이 없을 때(오프라인·서버에 목록 없음)는 예전처럼 캐시를 내준다. 확인: `test/local-patch.test.js`
  「resource worker: …」(워커를 vm에서 돌림: 옛 판 → 새로 받음, 목록 유효 시간 안엔 마지막 목록, 페이지 로드 뒤 다음 배포의 파일).
- **끝난 이펙트가 공용 버퍼를 지움**(르무엔 일반 공격 꼬리부터 WebGL `INVALID_OPERATION: drawElementsInstanced: no buffer is bound to enabled attribute`,
  S3 중 수백 번 — 그 그리기는 건너뜀 = 이펙트 일부가 안 보임): 입자 시스템의 인스턴스 지오메트리는 공용 사각형 `QUAD`(또는 라이브러리 메시)의 인덱스·위치·uv를
  빌려 쓰는데, three.js는 지오메트리를 dispose하면 그 모든 속성의 GL 버퍼를 지운다 → 시스템 하나가 끝날 때마다 살아 있는 다른 이펙트의 정점 배열 객체가 지워진
  버퍼를 가리켰다. 10-05부터 있던 구조라 1.5.7만의 것은 아님. 이제 `fxplayer.js disposeOwn`이 빌린 속성을 떼고 dispose한다(입자 시스템·추가 메시, 그리고
  dispose하지 않아 새던 메시 노드 지오메트리도). 확인: `test/render/fx-shared-buffers.test.js`, Windows Chrome D3D11 디버그 아레나 르무엔 S3 96 s — WebGL 경고
  515건(고치기 전, Chrome이 「too many errors」로 끊음) → 0건(셰이더 컴파일 경고 1건만).
- **이펙트 계층 내리기 한 곳으로**(`fxgame.js teardown`: 살아 있는 이펙트·텍스처·메시·가림 메시를 풀고 두 컨텍스트를 끊고 캔버스를 뺌). 아래 넷이 이것을 쓴다.
  - **로드 중 `destroy()` → 캔버스 2개·WebGL2 컨텍스트 2개가 샘**: 모듈 로드가 끝나면 계층이 이미 없어도 만들었다(1.5.7부터 준비 단계 `prewarm`이
    `ensure()`를 불러 창이 넓어짐). 이제 내릴 때마다 세대(`gen`)가 바뀌고, 끝난 로드는 세대가 다르면 아무것도 만들지 않는다.
  - **품질 「낮음」이 만든 계층을 안 끔**: `ensure()`가 `if (mod) return true`를 `q() === 'low'`보다 먼저 봤고, 이미 뜬 이펙트·캔버스도 남았다 → 새로고침
    해야 꺼졌다. 이제 「낮음」을 먼저 보고, `update()`가 「낮음」인 동안 계층을 내린다(컨텍스트까지). 다시 높이면 다음 이펙트·준비 단계가 새로 만든다.
  - **이펙트 컨텍스트 손실 처리 없음**(3D 보드만 있었음): 잃은 컨텍스트는 three.js가 복원을 기다리며 아무것도 안 그렸다. 이제 두 캔버스 중 하나라도
    `webglcontextlost`면 계층을 내리고 절차형 이펙트(`render/fx.js`)로 — 3D 보드가 2D 보드로 가는 것과 같은 방향. 복원을 기다리지 않고 다음 준비 단계에
    새로 만드는 쪽은 구현 선택(복원이 안 오는 손실 — 브라우저 컨텍스트 한도 — 도 같은 길로).
  - **로드 한 번 실패 → 그 판 내내 공식 이펙트 꺼짐**(`failed = true`): 이제 실패한 로드는 만든 것을 내리고, 다음 준비 단계(`prewarm`)가 다시 해 본다 —
    컨텍스트 손실과 함께 페이지당 로드 3번까지(`MAX_TRIES`). WebP 없는 브라우저는 그대로 끔. 렌더러가 만들어지기 전에는 캔버스를 DOM에 넣지 않는다.
  - 확인: Windows Chrome D3D11, 빈 호스트에 `createFxLayer`(조사 노트의 `fxfix10.mjs`) — 고치기 전/뒤: `prewarm` 뒤 400 ms에 `destroy()` 남은 컨텍스트 2 → 0
    (300–700 ms 12점 모두 0), 「낮음」 뒤 캔버스 2 → 0(다시 「높음」이면 2), 컨텍스트 하나를 잃게 하면 계속 `loaded`(산 컨텍스트 1) → 내려가고 다음
    준비 단계에 2개 새로, 첫 로드 실패 뒤 다음 준비 단계 다시 시도 안 함 → 됨. `test/render/*.test.js` 1196 통과.
- **관전석은 이펙트 셰이더 미리 링크가 없었음**: 미리 링크(`prewarm`)는 `setPrep` → `enterPrepMode`에서만 불렸는데, 관전석은 `m.private`가 없어 `setPrep`이
  안 불리고 준비 단계를 첫 플레이어의 정찰 보드(`enterBattle`의 `meta.prep`)로 본다 → 전투마다 첫 이펙트 때 링크(Firefox에서 끊김, 184 ms 관찰). 이제
  정찰 보드에 들어갈 때도 `fxGame.prewarm()`(이미 끝났으면 바로 끝남). 판 중간 합류·새로고침은 그대로 첫 사용 때 링크. `stats().fxGame.programs` = 두 렌더러가
  링크한 프로그램 수. 확인: Windows Chrome, 협동 방(나 + AI) + 다른 브라우저 컨텍스트의 관전석(조사 노트의 `spec10.mjs`) — 고치기 전 R1 준비 단계 내내
  `programs` 0, 고친 뒤 라운드 시작~준비 단계에 10(변형 5 × 렌더러 2)까지 400 ms 간격(가림 메시가 더해진 뒤로는 12). Windows Firefox 끊김 재측정은 안 함 **[화면 미확인]**.

## 배포 직후 리소스 캐시 정리·다시 받기와 판 진입 (2026-10-28, 관리자 제공 iPhone 12 Pro 캐시 전환 시험 로그)
관찰: 이펙트 추출물이 바뀐 배포(1.5.6 → 1.5.7, 바뀐 항목 2,961개) 직후 새로고침하고 11 s 뒤 판에 들어가자 그림 도착 14.7 s·필드 표시 15.1 s
(캐시가 따뜻한 판은 2.6 s·6.7 s). 그 판 진입에서 페이지가 받은 것은 0.5 MB뿐이고 오퍼레이터 그림은 두 판이 같은 파일 — 내려받기 크기가 아니라 같은 때 돌던
`resources.js reconcile()`(캐시 키 1만 7천여 개를 대조하며 바뀐 항목을 하나씩 `cache.delete`)과 다시 받기가 같은 Cache Storage를 쓴 탓으로 보인다.
iOS에서 그 경합이 얼마인지는 이 로그로 못 가른다 — 그래서 진단을 먼저 넣고, 화질과 상관없는 쪽만 바꾼다.
- **삭제를 대조에서 뗌**: `reconcile()`은 지울 항목(목록에서 해시가 바뀌었거나 빠진 것)만 모으고, 지우기는 `cleanup()`이 뒤에서 50개씩 100 ms 쉬어 가며 한다.
  판 화면(`selectRoute` = `game`) 동안은 멈춘다. 늦게 지워도 옛 판이 나가지 않는 것은 워커가 목록 해시와 같은 항목만 캐시로 답하기 때문(위 「리소스 워커가
  캐시의 옛 판을 내줌」). 지우기 직전에 다시 본다: 그새 다시 받기가 목록 해시로 바꿨거나(`state`) 워커가 목록 해시로 새로 넣은 항목(`X-SP-Hash`)은 지우지 않고
  받아들인다 — 예전에는 워커가 새로 받은 항목을 옛 `state`만 보고 지워 다시 받았다. 다 못 지운 채 페이지가 닫히면 다음 방문의 대조가 다시 모은다.
- **목록이 그대로면 대조 건너뜀**(2026-10-28 — 2026-11-26에 걷음: 저장소가 IndexedDB가 되어 대조가 해시만 한 번에 읽으므로, 아래 「리소스 저장소는 IndexedDB」)
  (관리자 제공 iPhone 12 Pro 재측정 로그: 지울 것이 없는데 키 15,207개 대조에 27.5 s): 대조는 페이지를 열 때마다
  캐시 키를 전부 훑는다. 정리가 그 대조의 지울 항목을 다 지우면 목록 판(`browser-resources.json`의 `version` = 목록 전체의 해시)과 음성 언어를 캐시의 표시 항목
  (`/__sp_res_clean__`)에 적고, 다음 로드의 목록 판·음성 언어가 같으면 훑기 없이 `state`만으로 받을 목록을 만든다 — 그새 생길 수 있는 지울 항목이 없으므로.
  대조를 새로 할 때 표시를 먼저 지우므로 정리가 다 못 끝난 채 닫힌 페이지는 다음에 다시 훑는다. 워커가 그때그때 받아 둔 항목은 다시 받기의 첫 확인
  (`fetchOne`의 `X-SP-Hash`)이 받아들인다. `version`이 없는 목록(예전 서버)은 늘 훑는다. 보고서는 `reconcile … (list unchanged)`.
- **원본이 바뀐 외부 파일은 다시 시도하지 않음**(2026-11-15, 관리자 제보: Firefox에서 리소스를 지우고 다시 받자 `[resources] … hash mismatch` 경고 9줄 —
  `ui/bondBoardIcon/4_1.png`, 탈룰라 `char_4247_oxi` 정면·뒷면 등. 목록의 `u`는 브랜치 머리(`@cn`, `main`)라 원본 저장소가 그 경로의 파일을 바꾸면 우리 파일과
  달라진다; 무작위 300개는 모두 같았다). 목록에 `u`가 있는 파일은 미리 받기가 이 서버에서 받지 않는다(그대로). 그 대신 모든 원본이 응답했는데 바이트가 다른
  파일은 캐시 항목 `/__sp_res_differ__`에 목록 해시와 시각을 적고, 목록이 그 파일에 다른 해시를 적거나 7일이 지날 때까지 받을 목록에서 뺀다 — 예전에는 방문마다
  외부에서 받았다 버리고 경고를 다시 찍었다. 한 원본이라도 네트워크로 실패했거나 이 서버 파일(`u` 없음)이 다르면 적지 않고 다음 방문에 다시 시도한다. 게임이 그 파일을
  쓰면 워커가 jsDelivr → GitHub raw → 이 서버 순으로 받아 캐시에 넣는다(그대로). 보고서 `resources:` 줄에 `N changed in asset repo (skipped)`.
  확인: `test/local-patch.test.js` 「resources: an upstream file every source serves with other bytes …」.
- **다시 받기 동시 개수**: 필드를 불러오는 동안 0(`diag.js fieldLoading()`: 가장 최근 필드 마운트가 시작된 지 60 s 안이고, 필드가 아직 안 보였고, 취소되지
  않음 — 간이 보기로 진 경주도 엔진을 계속 받으니 포함), 판 화면의 나머지 1(예전 2), 그 밖 4. 판에 필요한 파일은 어차피 워커가 그때그때 받는다.
- **서버 출처 파일은 미리 받기만 받아 씀**(2026-11-17, 미리 받기 측정): 페이지의 미리 받기가 이 서버 파일(`u` 없음)을 그냥 경로로 fetch하면 그 요청을
  서비스 워커가 맡아 받고·해시하고·캐시에 넣은 뒤 페이지에 주고, 페이지가 같은 바이트를 또 해시하고 넣었다(운영 30 s에 워커가 받은 것 1,291 = 페이지가
  워커로 보낸 요청 수, 캐시로 답 0). 이제 `fetchOne`이 이 서버 파일에 `?sp-res`(`PAST_WORKER`)를 붙여 받는다 — 워커는 쿼리가 붙은 요청을 맡지 않으므로
  해시·put은 페이지에서 한 번. 서버는 쿼리를 무시하고 같은 파일을 내준다(`?v=`가 아니라 캐시 헤더도 그대로, 어차피 `no-store`). 게임이 같은 파일을 같은
  때 요청하면 워커와 페이지가 따로 받는다(드묾). 외부 파일(jsDelivr·raw)은 원래 다른 출처라 워커를 거치지 않았다.
  재발 방지: `test/local-patch.test.js` 「resources: an upstream file every source serves …」(이 서버 파일의 요청 주소)·「resource worker: …」(쿼리 붙은 요청은 안 맡음).
- **`u`는 페이지가 받을 수 있는 주소일 때만**(2026-11-17, 미리 받기 측정): 목록 생성기가 `fetch-assets`의 원장 주소를 그대로 `u`로 적어, 성과 통계 창 그림
  `ui/statistics/*` 36개(`data:` URL 28개·`web.hycdn.cn` 8개)는 페이지 `validEntry`가 받을 곳이 없다고 버렸다(미리 받기 안 됨, 목록만 큼). 이제 생성기가
  `sourcesOf`로 jsDelivr·GitHub raw 주소일 때만 `u`를 적고, 나머지는 이 서버에서(디스크에 있는 파일) — 묶음에도 들어감. 생성기는 페이지가
  버릴 항목이 하나라도 있으면 목록을 쓰기 전에 멈춘다. 재발 방지: 원인 제거 — `tools/build-browser-resources.mjs`가 페이지의 `sourcesOf`·`validEntry`를 읽음.
  두 함수는 아무것도 import하지 않는 `public/js/resource-entries.js`에 있다(`resources.js`가 다시 내보냄): 배포 서버는 저장소 체크아웃 위의 맨 Node
  컨테이너에서 이 생성기를 돌려 `node_modules`·`public/vendor`가 없고, 처음에 `resources.js`(→ UI → `public/vendor/preact`)를 읽었을 때 배포가
  그 단계에서 멈췄다. 재발 방지: `test/browser-resources-imports.test.js`(생성기가 따라가는 import가 Node 내장 모듈과 저장소 파일뿐인지).
- **오디오 둘째 출처 PRTS**(2026-12-03, 관리자 결정 — CN 새 오퍼레이터 모피어스 `char_4152_morphs`의 소리·음성이 ArknightsAssets2 `voice` 가지에
  아직 없음): 소리·BGM·음성은 그 가지 다음에 PRTS 소재 서버 `https://torappu.prts.wiki/assets/audio/<sound_beta_2 아래 같은 경로>`에서 받는다
  (`resource-entries.js PRTS_AUDIO`, `tools/assets/plan.mjs audioUrls`; 일본어 짝 음성은 제 경로로 다시 만든 출처 — `voice.mjs voiceTwin`의 `urlsOf`).
  첫 출처로는 안 둔다: 소리는 같아도(PCM 같음) 인코더 헤더 몇 바이트가 달라, 새로 깐 서버가 오디오를 모두 PRTS에서 받아 GitHub `u`를 잃는다. 한국어·영어
  음성은 PRTS에 묻지 않는다(일본어·중국어만 있고, PRTS가 대신하는 CN 새 오퍼레이터는 한국어 음성이 아직 없음 — 묻는 것은 돌릴 때마다 CN 전용 오퍼레이터의 한국어
  줄 수만큼 헛요청). 브라우저도 PRTS에서 직접 받는다: 페이지는 그 주소만(`sourcesOf` → `[u]`, GitHub raw처럼 이 서버로 물러나지 않음), 워커는 PRTS → 이 서버
  (`resource-worker.js`의 같은 패턴 사본). PRTS는 CORS `*`다. 그 CDN은 요청이 몰리면 파일 대신 다시 불러오기 스크립트 페이지(`text/html`, 200)를 준다
  (2026-12-03: `fetch-assets`를 16개 동시로 돌린 뒤 같은 IP의 요청이 모두 이것을 받았다 — 몇 개부터인지, 얼마 동안인지는 모름) — 받기 도구는 잘못된 내용으로 보고 다음 실행에 다시, 페이지는 해시가 달라 「원본이 바뀐 외부 파일」로, 워커는
  이 서버로 물러난다. 재발 방지: `test/local-patch.test.js` 「resources: download sources …」(페이지·워커의 PRTS 주소)·「pipeline: the Japanese twin …」(출처 순서·한국어 제외·짝 음성).
- **진단**(설정 → 문제 보고의 보고서):
  - `resources:` 줄 — 마지막 대조의 시각·걸린 시간·키 수·지울 항목·받아들인 항목, 다시 받기 상태(`held (field loading)` / `1 at a time (match)`), 정리(지운 수·남은 수·판 동안 멈춤),
    워커가 답한 수(캐시로 / 캐시에 다른 해시가 있어 다시 받음 / 받음과 MB / 서버로 넘김, 마지막으로 물은 시각). 워커 수는 페이지가 `sp-res-stats` 메시지로
    묻는다(`resources.js askWorker`, 워커가 처음 뜬 뒤 누적). 튕긴 페이지 기록(`prev …`)에도 같은 줄.
  - `mount:` 줄 끝 `res …` — 마운트 시작 때 대조 중인지·다시 받기 대기 수·지울 항목 수, 그리고 시작부터 필드가 보일 때까지(엔진이 지면 그때까지) 워커가 답한 수의
    차이. 예전 `net`은 페이지의 Resource Timing이라 워커가 대신 받은 것은 안 잡혔다.
- 확인: `test/diag.test.js` 「the resource cache …」(줄 모양, 마운트 앞뒤 차이, `fieldLoading`), `test/local-patch.test.js` 「resources: reconcile lists the stale
  entries …」(가짜 Cache Storage: 대조는 안 지움, 판 동안 정리 멈춤, 바뀐·빠진 항목만 지우고 워커가 바꾼 항목은 받아들임), 「resources: a load with the list …」
  (같은 목록은 안 훑음, 배포로 목록이 바뀌면 훑고 정리가 끝날 때까지 표시 없음, `version` 없는 목록은 늘 훑음)와 「resource worker …」 끝의 응답 수.
- **[화면 미확인]**: 폰에서 배포 직후 첫 판 진입의 그림 도착이 줄었는지 — 이펙트 추출물이 바뀐 다음 배포(또는 시험 주소의 판 전환) 뒤 같은 경로(새로고침 → 바로 판)로
  보고서의 `resources:`·`mount: … res` 줄과 `arrived: art` 시간을 본다.

## 리소스 묶음 받기 (2026-11-17, 관리자 요청 「작고 많은 파일을 하나씩 받아 미리 받기가 오래 걸린다」 → 관리자 결정 「수정안 전부 권장대로」)
작은 파일은 하나씩 받으면 큰 파일 한 개 속도의 1/3–1/30밖에 안 나온다(운영 측정 none 2.02 MB/s·weak 0.39 MB/s). 그래서 목록 생성기가 이 서버 파일(`u` 없음)을
약 8 MB 묶음으로 이어 붙여 두고(`tools/assets/resource-bundles.mjs`, 목록 `bundles: [{ p, s, m }]`, `m` = 목록 `files`의 원래 인덱스, 오름차순 = 이어 붙인 순서),
페이지의 미리 받기(`public/js/resources.js`)가 그것을 읽는다. 캐시 모양은 바뀌지 않는다 — 구성원마다 자기 경로로 넣으므로 워커·정리·`STATE`·스킨 게이트는 그대로.
- **어떤 묶음을 읽나**: 받을 파일 가운데 그 묶음의 구성원이 2개 이상이고 그 바이트가 묶음 크기의 절반 이상일 때만(`worth`). 그보다 적으면 묶음을 받는 쪽이 더 많이
  받으므로 파일별. 판정은 내려받기를 시작할 때 하고, 묶음을 실제로 읽기 직전에 다시 한다(그새 워커가 받아 둔 구성원은 `X-SP-Hash`로 받아들인 뒤 다시 잼).
  목록의 묶음은 경로가 `/assets/bundles/*.pack`, 구성원이 모두 이 서버의 올바른 항목, 크기 합이 `s`일 때만 쓴다(`sanitizeBundles`, 아니면 그 묶음은 없는 셈 — 파일별).
- **읽는 법**: 받는 대로 목록의 크기로 잘라 구성원 하나의 바이트가 다 오면 바로 크기·SHA-256을 확인하고 자기 경로로 `cache.put`(파일 하나를 받을 때와 같은 확인·헤더).
  중간에 끊겨도 이미 넣은 구성원은 남는다. 묶음은 `cache: 'no-store'`(HTTP 캐시에 8 MB를 또 두지 않음), 워커는 `.pack`을 맡지 않는다 — `SERVED`에 없는 파일 종류는
  `respondWith` 없이 그대로 통과(`resource-worker.js candidatesOf`가 빈 목록이면 처리기가 손대지 않음). 처음엔 그런 요청도 `respondWith(fetch(req))`로 워커가 대신 받아
  로컬 측정에서 `page:server(via sw)`가 543개 나왔다(2026-11-17). `readBundle`에 `PAST_WORKER`를 붙이는 대신 워커 쪽을 고친 것은, 캐시가 답하지 않는 종류는 오프라인에도
  워커가 줄 것이 없어 `respondWith`가 돌려 가기만 하고, 다른 그런 경로의 같은 돌림도 함께 없어지기 때문(이 서버 파일 단건은 `SERVED` 종류라 계속 `PAST_WORKER`).
  60 s 동안 아무 바이트도 안 오면 끊는다(묶음 전체 시간이 아니라 — 느린 회선에서 8 MB는 1분을 넘을 수 있다).
- **동시 수와 판**: 묶음은 판 밖에서 동시 2개, 필드를 불러오는 동안(`fieldLoading()`)과 판 화면(`selectRoute` = `game`)에서는 0. 읽는 중에 그렇게 되면 1 s 안에 끊고
  그 묶음은 줄 앞으로 돌아간다 — 판이 끝나면 남은 구성원으로 다시 판정해 읽는다. 판 동안 다른 받을 파일이 다 떨어지면 기다리던 묶음을 하나씩 풀어 그 구성원을
  지금처럼 파일 1개씩 받는다(판 중 파일 동시 1, 그대로). 파일별 내려받기(판 밖 동시 8 = `FILE_SLOTS`, jsDelivr·GitHub raw 포함)는 묶음과 같이 돈다.
  8은 4·6·12와 같은 조건으로 재서 골랐다(2026-11-17: 브라우저에서 초당 파일 수가 가장 많거나 같았고 12는 오히려 느렸다; GitHub raw는 왕복 시간에 묶여 동시 수에 비례).
- **실패하면 파일별**: 묶음이 실패하면(HTTP 오류, 목록보다 길거나 짧음, 시간 초과) 아직 못 넣은 구성원은, 바이트가 목록 해시와 다른 구성원은 그 하나만, 우선순위 순서로
  파일 줄에 돌아가 `fetchOne`이 받는다. 같은 방문에서 그 묶음을 다시 읽지 않는다. 할당량 초과(`QuotaExceededError`)는 파일과 같이 내려받기를 멈춘다.
- **진단**: `resourceStatus().download.bundles` = `{ listed, fetched, stopped, failed, members }`(목록의 묶음 수, 끝까지 읽음 / 판·필드로 끊김 / 실패, 묶음에서 넣은 파일 수).
  보고서의 `resources:` 줄이 내려받기 다음에 `bundles <끝까지 읽음>/<목록의 묶음> read, <n> cut short, <n> failed, <n> files`로 싣는다(`diag.js bundlesPart`,
  끊김·실패는 0이면 뺌, 목록에 묶음이 없으면 이 부분 없음; 시험 `test/diag.test.js`).
- 재발 방지: `test/resource-bundles-page.test.js`(묶음을 한 번 읽어 구성원별 저장·다른 바이트의 구성원만 파일로, 절반 미만·실패한 묶음은 파일별, 판이 끊은 묶음은
  넣은 것을 남기고 나머지를 파일로, 판 밖 파일 `FILE_SLOTS`개 동시·판 중 1개), 생성·서버 쪽은 `test/resource-bundles.test.js`, 워커가 `.pack`을 통과시키는 것은
  `test/local-patch.test.js` 「resource worker: …」.
- **[화면 미확인]**: 실제 브라우저(gzip 텍스트 묶음의 스트림, 휴대폰)에서 빨라졌는지 — 고치기 전 기준선과 같은 조건(운영·none·lte·weak)으로 다시 잰다.

## 리소스 캐시는 여러 개로 나눔 (2026-11-17, 관리자 전달 사용자 제보: 2.0.4 배포 뒤 Chrome에서 설정의 「리소스」 탭과 스킨 선택 창이 안 보임 — 같은 PC의 Edge·Firefox·Chrome 시크릿 창은 보임)
2026-11-26부터는 역사다: 파일은 Cache Storage가 아니라 IndexedDB에 둔다(아래 「리소스 저장소는 IndexedDB」). 나눈 캐시 16개는 옮기기 동안만 읽는다.
원인: 대조(`resources.js reconcile()`)가 캐시 `sp-res` 하나의 키를 `Cache.keys()`로 한 번에 읽는데, Chrome은 항목이 많은 캐시의 `keys()`를
`AbortError: Operation too large`로 거절한다. Windows Chrome에서 잰 경계는 응답 크기 기준이다 — 목록 경로(평균 74자) 18,000개는 되고 20,000개는 거절,
400자 경로는 10,000개는 되고 14,000개는 거절, 응답 헤더 크기는 거의 상관없음. 목록이 스킨 자료까지 3만 6천여 개가 되자 다 받은 브라우저는 배포로 목록 판이 바뀐
첫 로드에서 대조가 예외로 끝났고, `install()`이 단계를 정하기 전에 `catch`로 빠져 `resStore.phase`가 `off`에 남았다 — 「리소스」 탭(`settings.js`)과 스킨 선택 창
(`skinPicker.js`)은 `off`면 그리지 않는다. 정리가 끝나야 표시(CLEAN)가 다시 적히므로 그 브라우저는 열 때마다 같은 곳에서 멈췄다. 빈 캐시(시크릿 창, 새 브라우저)는
괜찮고, Firefox에는 이 제한이 없다.
- **파일은 캐시 16개**(`sp-res-0`…`sp-res-f`)에 경로의 해시(`resource-entries.js shardOf`, FNV-1a)로 나눠 넣고, 기록 항목(`state`·`clean`·`differ`)은
  `sp-res-meta`에 둔다. 워커(`resource-worker.js`, 모듈이 아닌 스크립트라 같은 함수를 따로 가짐)도 같은 캐시에서 찾고 같은 캐시에 넣는다. 지금 목록이면 캐시마다
  2,100~2,400개다.
- **목록 생성기가 멈춤**: 한 캐시가 `SHARD_MAX_FILES`(8,000)를 넘을 목록이면 `tools/build-browser-resources.mjs`가 오류로 멈춘다 — 그때는 `CACHE_SHARDS`를
  늘린다(페이지·워커 둘 다). 8,000은 지금 가장 긴 경로(152자)로도 경계의 절반 아래다.
- **한 캐시가 키를 거절해도 대조는 계속**: 그 캐시의 지울 항목만 이번에 못 모으고(보고서 `N caches refused their keys`), 표시를 적지 않아 다음 로드가 다시 훑는다.
- **예전 캐시 옮기기**: 예전 판의 `sp-res`가 있으면 대조 뒤 백그라운드에서 그 파일을 각 캐시로 옮기고(목록 해시와 같은 것만; 나머지는 버림) 다 옮기면 캐시째
  지운다. 키를 거절하는 큰 캐시는 키 대신 페이지가 아직 원하는 경로(목록·기록)를 하나씩 찾는다 — 그 밖의 항목은 캐시와 함께 지워진다. 50개씩 100 ms 쉬며,
  판 화면 동안은 멈춘다. 그동안 워커는 새 캐시에 없으면 예전 캐시에서 내주고, 다시 받기의 첫 확인(`fetchOne`)도 예전 캐시의 같은 해시 파일을 옮겨 받아들이므로
  이미 받은 것을 다시 받지 않는다. 첫 로드의 기록은 예전 캐시에서 읽어 `sp-res-meta`로 옮긴다. 보고서 `old cache N moved, M left`.
  확인(Windows Chrome): 예전 캐시에 목록 3만 개(키 거절) → 고친 페이지가 3.2 s 만에 `phase idle`, 원하는 26,859개를 옮기고 예전 캐시 삭제(내용 1바이트 파일로
  1분 53초), 다시 로드 1.7 s, 모든 캐시의 `keys()` 정상.
재발 방지: `test/resource-shards.test.js`(크기를 넘으면 `keys()`를 거절하는 가짜 Cache Storage — 페이지·워커의 캐시 일치, 예전 캐시 옮기기 두 경우, 키를 거절한
캐시), 생성기의 `SHARD_MAX_FILES` 멈춤. 다른 리소스 시험의 가짜 캐시는 `test/helpers/fake-cache-storage.js`로 여러 캐시를 흉내 낸다.

## 리소스 저장소는 IndexedDB (2026-11-26, 관리자 제보: Firefox에서 배포 사이트에 들어올 때마다 리소스를 전부 다시 받음)
원인: 광고 차단 프로그램 AdGuard for Windows는 필터링하는 사이트의 서비스 워커 스크립트 앞에 자기 코드를 붙인다. 그 코드는 워커가 켜질 때와 1분에
한 번 AdGuard의 재시작 시각을 읽어 자기가 적어 둔 값과 비교하고, 못 읽거나 달라지면 그 사이트의 Cache Storage 캐시를 자기 것 빼고 전부
`caches.delete()`로 지운다(필터가 바뀐 뒤 서비스 워커 캐시에 남은 광고 응답을 비우려는 기능). 그래서 AdGuard가 재시작할 때마다 — 못 읽는 경우는 워커가
새로 뜰 때마다 — 받아 둔 1~2 GB가 통째로 사라졌다. IndexedDB·localStorage는 건드리지 않는다. 같은 프록시를 지나는 Windows Chrome에서도 같았다
(옛 판으로 45초 동안 16,879개를 받은 프로필에 캐시마다 1~2개만 남음, 프로필에 `adguard-sw-cache-state` 캐시). AdGuard 예외에 넣어도 이미 설치된
워커는 그 코드가 붙은 판이라 등록을 해제해야 풀렸다.
- **파일은 IndexedDB `sp-res`**(`resource-entries.js` `DB_NAME`, 버전 1): 저장소 셋, 키는 모두 파일 경로 — `files`(`{ h: sha256, t: Content-Type,
  b: ArrayBuffer }`), `hashes`(같은 경로의 해시만), `meta`(페이지 기록 `differ`). 파일과 해시는 한 트랜잭션으로 같이 쓰고 같이 지운다. 페이지의 호출은
  `resource-db.js`, 워커(모듈이 아닌 스크립트)는 같은 스키마(`upgradeResourceDb`)와 몇 호출을 따로 가진다. 본문은 `Blob`이 아니라 `ArrayBuffer`로 둔다 —
  iOS Safari에 IndexedDB의 Blob을 읽으면 프로세스가 죽는 회귀가 보고돼 있고, Chrome·Firefox는 큰 값을 어차피 따로 파일로 둔다. 아이폰(iOS 18.7, 홈 화면 앱)과 Windows Firefox는 2026-11-27 배포 전 시험 서버에서 옛 판으로 일부 받은 뒤
  새 판으로 바꿔 옛 캐시 옮기기·받기·판 진입을 관리자가 확인했다(아이폰은 한 페이지에서 4,408개를 옮김). [화면 미확인: Android Chrome]
  Windows Chrome에서 같은 파일을 두 방식으로 재 보았다(2026-11-27, 같은 커밋의 서버 둘): 판 진입은 같다(필드가 보이기까지 둘 다 0.32–0.43 s, 워커가
  67개를 내줌). `Blob`은 파일마다 디스크 파일 하나라 23,412개가 23,412개 파일·할당량 942 MB, `ArrayBuffer`는 큰 값 2,685개만 파일로 빠지고 747 MB.
  16 KB 미만 3,000개 쓰기가 `ArrayBuffer` 0.55 s, `Blob` 4.0–4.2 s, 그 170개 읽기도 11 ms 대 37–40 ms. `Blob`이 나은 것은 1 MB 넘는 파일(쓰기·읽기
  15–25% 빠름)과 워커 메모리 정점(판 진입 동안 `ArrayBuffer` 본문이 약 11 MB 더 — 18–19.5 MB 대 7.4 MB)뿐이라, 1 MB 넘는 것만 `Blob`으로 섞지도
  않는다(iOS 위험을 들일 만큼이 아님). 바꾼다면 쓰는 쪽(`putFiles`·워커 `store`)과 함께 워커 `safe()`의 `Content-Length`(`byteLength`만 읽음)를 고친다.
- **대조는 해시만 한 번에**: `hashes`를 `getAllKeys`+`getAll`로 읽어 목록과 다른 것을 지울 목록에 넣는다. 워커가 받은 파일도 해시와 함께 들어가므로
  예전의 「받아들이기」(`X-SP-Hash`를 보려고 항목마다 열기)와 `state` 기록, 「목록이 그대로면 대조 건너뜀」 표시는 없앴다. Windows Chrome에서 23,412개
  대조 0.18–0.23 s. 지우기는 50개씩 한 트랜잭션, 트랜잭션 안에서 해시를 다시 보고 그새 목록 해시로 바뀐 것은 남긴다(`dropFiles`). 보고서 `reconcile`의
  `keys`는 대조를 시작할 때 저장돼 있던 파일 수(그 페이지가 옮긴 것은 다음 로드부터), `adopted`는 늘 0. 대조가 1초 이상이면 시간이 어디서 들었는지를
  붙인다(`; open … s, read … s, old caches … s` — 데이터베이스 열기, 해시 읽기, 옛 캐시 보기), 도는 중이면 그 단계(`running (open)`). 아이폰의 새 판 첫
  대조가 저장된 것 0개에 12.7 s였는데(바로 앞 페이지가 데이터베이스를 처음 여는 도중에 앱 종료로 닫힘) 보고서로는 어느 단계인지 가를 수 없었다.
- **옛 캐시 옮기기**: 옛 판의 캐시(`sp-res-0`…`f`, `sp-res-meta`, 그 전의 `sp-res`)가 있으면 대조 뒤 백그라운드에서 캐시마다 키(거절하면 목록 경로)를 50개씩
  읽어 목록 해시와 같은 것을 한 트랜잭션으로 옮기고 옛 항목을 바로 지운다 — 저장 공간에 목록이 두 벌 있는 순간이 없다. 필드를 불러오거나 판 화면인
  동안은 멈추고, 그동안 워커는 IndexedDB → 옛 캐시 순으로 찾는다. 옛 기록(`/__sp_res_state__`)에 목록 해시로 적힌 파일은 받을 목록에서 빠지고(옮겨질
  것이므로), 옛 캐시에 없었던 것(옮기기 전에 지워진 것)은 다 옮긴 뒤 다시 대조해 받는다. 받기의 첫 확인(`holds`)도 옛 캐시의 같은 해시 파일을 옮겨 받는다.
  배포 뒤 첫 로드의 요청은 아직 옛 워커가 받아 옛 캐시에 넣을 수 있다(서비스 워커 갱신 차례) — 다음 로드의 옮기기가 가져온다. Windows Chrome 확인: 옛 판
  프로필에서 새 판으로 옮겨 옛 캐시가 모두 지워지고, 모든 캐시를 지운 뒤 다시 로드해도 저장 19,249개 그대로, 남은 것만 받음.
- **묶음 구성원은 자기 바이트만**: 묶음에서 자른 구성원은 묶음 버퍼의 뷰(`subarray`)라 그대로 넣으면 구조화 복제가 묶음 전체(약 8 MB)를 구성원마다
  저장한다 — `bytes.slice().buffer`로 넣는다.
- **워커가 데이터베이스를 못 열 때**(백그라운드에서 깨어난 iOS 서비스 워커에 `indexedDB`가 없는 버그가 보고돼 있음): 옛 캐시나 네트워크로 답하고 저장은
  하지 않는다. 워커의 `sp-res-stats` 답에 `db`(`open`, 아직 안 엶 `unopened`, 또는 마지막 오류)와 `unstored`(받았지만 못 넣은 수)가 있고, 보고서의 `worker` 부분이
  보인다(`worker db open, …`, 못 넣은 것이 있으면 `, N not stored`). 보고서는 복사하는 순간 한 번에 만들어지므로 페이지가 대조 뒤·받기가 끝난 뒤·옛 캐시를
  다 옮긴 뒤 워커에 미리 물어 둔다(`resources.js noteWorker`) — 2026-11-27 전에는 판 진입 때만 물어 필드를 안 연 페이지의 보고서에 `worker`가 없었다. 페이지가 IndexedDB를 못 열면 미리 받기는
  꺼진 채(`phase off`)다.
- 목록 생성기의 `SHARD_MAX_FILES` 멈춤은 없앴다(나눌 캐시가 없음).
- **워커가 되풀이하는 값**: 클래식 스크립트라 가져오기를 못 해 음향 확장자(`AUDIO_EXTS` — `/media/…` 요청을 파일 경로로 푸는 차례)·경로와 출처 규칙·스키마를
  제 글에 다시 적는다. 출처는 `shared/media.js`와 `resource-entries.js`이고 시험이 값을 하나씩 견준다. `sourcesOf`만 일부러 다르다 — 워커는 끝에 이 서버를 덧붙인다.
재발 방지: `test/resource-store.test.js`(워커가 되풀이하는 값이 출처와 같은지, 페이지·워커 스키마와 옛 캐시 규칙 일치, 워커의 찾는 차례와 IndexedDB에만 저장, `indexedDB` 없는 워커, 옛 캐시
옮기기 두 경우, 바깥 코드가 모든 캐시를 지워도 다음 로드가 아무것도 다시 받지 않음 — 그 시험의 Cache Storage는 옛 캐시 정리 말고는 쓰기를 거절한다),
`test/resource-bundles-page.test.js`(구성원이 자기 바이트만 저장), `test/diag.test.js` 「the resource cache」(보고서의 대조 단계·워커 `db`·`not stored`). 가짜 IndexedDB는 `test/helpers/fake-indexeddb.js`.

## 적응 부하 단계 (2026-10-30, 관리자 제보: PC Firefox 「높음」 협동 보스전에서 이펙트가 기본 이펙트로, 유닛 움직임이 끊김)
필드 보기가 프레임을 못 따라갈 때 일을 줄이는 단계 0–3(`render/app.js adaptLoad`, 판정은 `render/load-level.js`). 단계 ≥ 1: 작고 먼 유닛 2프레임에 한 번,
≥ 2: Spine 유닛 impostor 기준이 낮아지고(`pickImpostorInterval`, 기준 = 품질 기준 ÷ (1 + 단계), 간격 최대 6) 이펙트 「높음」이 「중간」 경로,
3: impostor 기준이 한 번 더 낮아지고 절차 입자 상한이 품질 상한의 40 %(`render/fx/particles.js LOAD_PARTICLES`), 이펙트 층을 두 프레임에 한 번 갱신·그리기
(아래 「단계 3 = 이펙트 층 격프레임」), 20 s 이어지면 자동 화면 품질이 「중간」(아래).
어느 단계도 공식 이펙트를 빼지 않는다(관리자 결정 2026-11-14, 아래 「단계 3도 공식 이펙트를 빼지 않음」 — 그 전의 단계 3은 일반 공격의 공식 이펙트를
건너뛰고 공식 궤적 대신 절차 탄을 쏘았다). 공식에 없는 우리 장치다.
- **판정을 시간 기준으로**(2026-10-30): 예전엔 보기의 프레임 간격 이동 평균(프레임 10개, `frameMs`)이 19.5 ms를 넘는 시간이 1초면 올리고, 17.6 ms 밑이
  `6 × 단계`초 끊김 없이 이어지면 내렸다. 프레임 10개는 60 Hz에서 0.17 s지만 160 Hz에서 0.06 s라 긴 프레임 몇 개로도 넘고, 넘을 때마다 내림 셈이 0으로
  돌아갔다 — 관리자 PC(2560×1307 @1.5x, 160 Hz) Firefox에서 카시미어(맹약) 최대 협동 보스전이 전투 시작 4–5초에 3초 만에 0 → 3, 그 뒤 평균 86–108 fps인데도
  결과 화면까지 3·간격 3(64–86 fps에서 애니메이션 초당 약 21–29번), 일반 공격 141번이 기본 이펙트였다(같은 판 Chrome은 가장 느린 1초 77 fps로 단계 0).
  이제 올림은 최근 약 1초의 평균 간격(`meanWindow(1)`: 프레임마다 개수와 길이를 e^(−dt/τ)로 잊는 프레임 평균 — 긴 프레임도 한 번만 셈)이 19.5 ms를 넘는
  시간이 `upAfter[단계]` = 1·2·3초, 내림은 최근 약 2초 평균(`meanWindow(2)`)이 17.6 ms 밑인 시간이 `6 × 단계`초(보기 8개 이하면 2초)일 때다. 짧은 튐은 1초
  평균을 19.5 ms 위로 못 올리므로 내림 셈을 지우지 않는다. 숨은 페이지·250 ms 넘는 프레임은 예전처럼 안 셈. 숫자는 우리가 정한 값(관리자 결정 2026-10-30).
- **보기 자신의 일이 느림의 몫일 때만 올림**(2026-10-30, 같은 PC Firefox 재측정: 마지막 공세는 단계 0이었는데, 끝난 직후 R15 시작과 결과 화면에서
  프레임 26–43 ms인데 필드 JS 2.8–3.7 ms뿐인 구간이 단계를 2·3으로 올림 — 브라우저 가비지 수거로 보임 [추정·화면]): 단계는 보기의 일(유닛 갱신·일반 공격
  이펙트·impostor)만 줄이므로, 느린 구간은 최근 약 1초의 「보기의 일」 평균(직전 프레임의 필드 JS + PIXI 그리기, `meanOf(1)`)이 평균 간격의
  `workShare` = 40 % 이상일 때만 센다. 느린데 보기의 일이 그보다 작으면 셈을 처음부터(관리자 결정 2026-10-30). 숨은 핵심 첫 몰림(JS 16.9 / 34 ms)처럼
  우리 일이 큰 느림은 그대로 올린다. 뜨거운 폰은 JS 몫이 커서 그대로; GPU에 묶인 폰(JS 4–5 ms에 `other` 12–15 ms)은 덜 오른다 — 그 경우는 원래 단계가
  효과가 없었다(관리자 iPhone 联防 관전 측정: 부하 단계 3 고정에도 GPU 몫 그대로). 보고서 `lod steps`의 올림에 `work M ms`.
- **폰에서 달라지는 것**: 계속 느린 기기(60 Hz 30 fps)는 단계 1까지 약 1–1.5초(예전 1초), 3까지 약 6–7초(예전 3초). 자동 화면 품질(아래)의 판정은 그대로
  보기의 `frameMs`·`cpuMs`와 이 단계를 쓴다.
- 확인: `test/render/load-level.test.js`(60·160 Hz 같은 평균, 30 fps 폰 1·2·3초 간격, 160 Hz 86–108 fps + 초당 긴 프레임 3개는 단계 0, 전투 시작 3초 몰림은 1단계 뒤
  복귀, 단계 3에서 86 fps로 회복하면 0까지 내려옴, 유닛 적은 필드). Windows Chrome 협동 보스(카시미어 최대) 판 단계 0 유지. **[화면 미확인]**: 관리자 PC
  Firefox의 같은 판 — `lod steps`가 몰림에서 1단계 이하, 숨은 핵심·결과 화면에서 단계 0인지(A만 넣은 재측정: 마지막 공세 0,
  R15 시작·결과 화면 2–3 → 위 「보기 자신의 일」로 고침).
- **단계 3이 빼는 것은 일반 공격 것뿐 — 오퍼레이터 관문 전수**(2026-11-14, [#13](https://github.com/LazyDeltaLima/Myeongto-Replica/issues/13) 뒤; 같은 날 아래 줄로 관문이 모두 없어짐): 이펙트
  층(`fxgame.js`)에 처음 단계 3을 넣을 때(일반 공격의 시작·타격만)와 달리, 그 뒤 붙은 스킬 경로 여럿이 `level() >= 3`만 보고 스킬 것까지 건너뛰었다 —
  길고 붐비는 보스 라운드는 단계 3에 머물러 그때의 시전이 안 보인다(탈룰라 S3 簇火가 #13). 오퍼레이터 쪽 관문을 전부 보고 나눴다:
  스킬 전용이라 관문을 뺀 곳 — `svashBird`(실버애쉬 더 레인프로스트 S3 독수리), `chainFx`(패신저 S3 폭풍의 사슬 `'lightning'`), `skillShotOut`(스킬 자신의
  탄: 메테오 S2 `'volley'` 등), `caperSecond`(케이퍼 S2의 두 번째 부메랑), `planShots`(키트 계획의 날아가는 탄: 토스카 S3·로고스 S1·
  비이 저장 에너지 — 특성·재능 것도 있으나 절차 대체가 없어 빼면 아무것도 안 보이므로 늘 그림); 일반 공격과 스킬 공격이 같이 지나가 스킬 중(`_fxSkillOn`)이면
  그리게 한 곳 — `beginCast`(공격의 시전 이펙트, 스킬 모드 것과 `skillCastTgtFx`가 여기 `skip`을 따름), `trailShot`(공격 탄의 공식 궤적), `droneShot`(드론 탄·
  고정 드론 타격: 쉐라 S2 등), 연쇄 공격의 줄(`chainHop`). 처음부터 맞던 곳: `attackHit`·`shotHitFx`·`shotStartFx`·`countSkip`. 확인:
  `test/render/lod3-skill-fx.test.js`(단계 0과 3이 같은 프리팹 — 고치기 전 코드에서 여섯 다 실패 확인).
- **단계 3도 공식 이펙트를 빼지 않음**(관리자 결정 2026-11-14, 관리자의 부하 측정): 단계 3에서 일반 공격의 공식 이펙트를 빼서 얻는 것이 거의 없었다.
  렌더 데모의 붐비는 보스전 녹화(살아 있는 이펙트 약 55개·그리기 약 275번, Windows Chrome 휴대폰 화면 844×390 @3x, 품질 「높음」)에서 빼면 새로 생기는
  이펙트는 31 % 줄지만(초당 36 → 25개) 살아 있는 이펙트 5 %·그리기 호출 3 %·입자 4 %만 줄고, CPU에 묶인 조건(CPU 스로틀 ×3)에서 이펙트 층 −3 %, 프레임 JS
  80.5 대 80.7 ms(차이 없음) — 일반 공격 이펙트는 짧고 가벼우며 무거운 것은 스킬 이펙트다. 일반 공격이 많은 일반 라운드도 프레임 JS 0.1 ms. 그래서 이펙트 층
  (`fxgame.js`)의 단계 관문을 오퍼레이터·적 모두 없앴다: 오퍼레이터의 `beginCast`·`trailShot`·`droneShot`·`chainHop`·`attackHit`·`shotHitFx`·`shotStartFx`·
  토가와 사키코의 음표(`notesOn`), 적의 일반 공격 타격(`a.epart`)·탄(`eshotFx`·`eshotBlast`·`elineFx`·`emortarFx`·`dshellFx`·`beam` 대체)·능력(`eskillHit`·
  `espellBlast`·`eblinkFx`·`ebreathFx`·`eshellRide`·`soulFx`·`acBossFx`·`eprojTelegraph`·`ekitHitFx`·`esplitFx`·쓰러짐 `FORM_HELD_SKILLS`), 스테이지 장치
  (`cannonBlast`·대포 탄). 이제 이펙트 층이 단계를 보는 곳은 단계 ≥ 2의 「중간」 경로 하나다. 절차 탄은 꼬리 파일을 받는 동안과 `MAX_TRAILS` 초과 때만 남는다.
  `perf:` 줄의 `fx skip`에서 `lod3` 수가 빠졌다(늘 0). 확인: `test/render/lod3-skill-fx.test.js`(일반 공격도 단계 0과 3이 같은 프리팹·같은 꼬리, 이펙트 층이
  단계를 「중간」 경로에만 씀)·`test/render/cannon-fx.test.js`(대포의 시전·탄·폭발·타격이 단계 0과 3에서 같음) — 고치기 전 코드에서 셋 다 실패 확인.
  [화면 미확인] 휴대폰 보스전 `perf:` 줄의 `fx upd/draw`가 늘었는지(측정으로는 이펙트 층 +3 % 안팎).

- **단계 3 = 이펙트 층 격프레임**(관리자 결정 2026-11-14, 잠정 — 관리자가 화면을 본 뒤 정함): 이펙트 층 시간의 약 70 %가 three.js의 그리기 제출이라
  (붐비는 보스전 한 프레임에 이펙트 그리기 약 275번, 프레임 전체 그리기의 88 %) 그림을 빼지 않고 줄일 길은 그리는 횟수다. 단계 3이면 이펙트 층
  (`fxgame.js update`: 단계 함수·입자 갱신·그리기)이 두 프레임에 한 번 돌고, 건너뛴 프레임의 시간을 합쳐 한 번에 나아간다(`fxFrameGate`) — 이펙트는 전부
  나오고 입자 수도 그대로, 움직임만 화면 주사율의 절반(60 Hz 폰이면 30번). 건너뛴 프레임엔 이펙트 캔버스가 직전 그림을 그대로 보인다(WebGL 캔버스는
  다시 그리지 않으면 마지막 그림을 유지). 그래서 걷는 유닛에 붙은 이펙트가 한 프레임 늦게 따라간다. 카메라(`Camera.version`)나 화면 크기가 바뀐 프레임은
  바로 그린다 — 끌어 옮기거나 확대하는 동안 이펙트가 보드와 미끄러지지 않게. 이펙트 층의 시계(`clockS`)는 건너뛴 프레임에도 나아간다: 두 그림 사이에 온
  사건이 제 틱을 갖도록(폭발 틱의 'dmg', 같은 틱의 탄생). `clear()`가 판정을 새로 만들고, 시험용 `dry` 층은 늘 매 프레임. 성능 표시의 `fx upd/draw`는
  건너뛴 프레임을 0으로 세는 프레임 평균. 측정(Windows Chrome, 렌더 데모 보스전 녹화 `boss-m02` 게임 시각 20–36 s, 휴대폰 화면 844×390 @3x, 「높음」,
  CPU 스로틀 ×3, 같은 사본 두 벌을 번갈아 두 바퀴 — 바퀴마다 PC 부하가 달라 같은 바퀴의 단계 0과 견줌): 단계 3 ÷ 단계 0이 이펙트 층 0.82·0.76 → 0.41·0.41
  (약 −48 %), 프레임 JS 0.78·0.69 → 0.50·0.47(약 −34 %), fps 배수 1.47·1.71 → 2.22·2.31. 확인: `test/render/fx-frame-gate.test.js`(단계 0–2는 매 프레임,
  단계 3은 둘에 하나를 합친 시간으로·잃는 시간 없음, 카메라·크기 변화는 바로, 단계가 내려가도 건너뛴 시간 유지, 시계는 판정 전에 매 프레임).
  [화면 미확인] 탄 궤적·빠른 타격이 끊겨 보이는지 — 끊겨 보이면 갱신만 격프레임(그리기는 매 프레임)이나 단계 3이 20초 이어질 때만으로 좁힐 수 있다.

## 이펙트 그리기 전용 경로 (2026-11-15, 관리자 요청 「그림을 빼지 않고 부하 줄이기」의 부하 연구 C, 공식에 없는 우리 장치)
이펙트 캔버스 둘(`fxgame.js`의 아래·위 층)의 그리기를 three.js의 범용 경로(`renderer.render`) 대신 `render/fxsubmit.js FxSubmit`이 제출한다. 그림은 같다
(아래 확인 — 픽셀 0 차이가 조건). 붐비는 보스전에서 이펙트 층은 한 프레임에 약 300번 그리고 그리기마다 재질이 따로라, three.js가 그리기마다 재질의 uniform
약 55개를 훑고(`WebGLUniforms.upload`, `setProgram` 시간의 75 %) 프로그램 키·정점 묶음을 다시 확인했다 — 이펙트 층 시간의 약 70 %, 그중 WebGL 호출 자체는 13 %.
- **프로그램**: three.js가 이 렌더러에 컴파일한 이펙트 프로그램(`PROGRAM_VARIANTS`)의 원문을 컨텍스트에서 읽어(`getShaderSource`) 재질의 일반 uniform
  (행렬 빼고)만 std140 블록 `FxDraw` 하나로 옮겨 다시 링크(`blockSource`). 한 패스가 모든 그리기의 블록을 버퍼 하나에 채워 올리고, 그리기는 제 범위만 묶는다.
  샘플러는 고정 단위의 uniform, **행렬(`modelMatrix`·`modelViewMatrix`·`normalMatrix`·재질 `uSys`)은 일반 uniform**으로 그리기마다(값이 바뀔 때만) —
  블록에 넣으면 셰이더 계산이 달라졌다(Windows Chrome ANGLE/D3D11: 프레임마다 몇 픽셀 1–4/255; 블록 없이 같은 원문이면 0, 행렬만 빼면 0, 물체 mat4 둘을
  다시 넣으면 다시 1/255). 면(`FLIP_SIDED`·`DOUBLE_SIDED`)은 셰이더가 읽지 않아(원문으로 확인, 읽게 되면 three.js로) 프로그램 둘(노멀 없음·있음) + 가림 메시용 하나.
- **그리기 목록은 three.js의 것 그대로**: 같은 순회(visible·layers·frustum), 같은 정렬(`WebGLRenderList`의 `painterSortStable`·`reversePainterSortStable`,
  깊이 `z`는 물체 자신의 경계구가 있으면 그것(스킨 메시) 아니면 지오메트리의 것), 불투명(가림 메시) 다음 투명, 양면 투명 재질은 뒷면 패스 → 앞면 패스
  (`renderObject`), `onBeforeRender`도 같은 때. 정점 버퍼·VAO는 이 모듈 것(three.js는 제 것을 감춤)이고 올리는 규칙은 `WebGLAttributes`대로(통째, 또는 합친
  `updateRanges`), 텍스처는 three.js 것(`properties`·`initTexture`), GL 상태는 three.js의 상태 캐시(`state.setMaterial`·`useProgram`·`bindTexture`)로.
- **스킨 메시**는 three.js가 그 자리에서 혼자 그린다(`drawThree`: 자식을 잠시 떼고 `renderer.render(object)`), 앞뒤로 상태 캐시를 맞춤. 이 모듈이 못 그리는
  것(다른 재질·선·인스턴스 메시·아직 링크 안 된 프로그램)이 있는 패스는 그 프레임만 통째로 three.js. 이 모듈이 그린 뒤 three.js를 부를 때는 먼저
  `resetState`(three.js는 여기서 묶은 VAO를 모름).
- **미리 링크**: `prewarm`이 three.js 변형·가림 메시 다음에 이 모듈의 프로그램을 렌더러마다 한 단계에 하나씩(Firefox는 링크 하나 = 화면 한 번 멈춤, 위 「이펙트
  셰이더 유지」). 준비 단계 없이 들어온 판은 첫 그리기 때 링크하고 그동안 three.js로 그린다(Chrome은 병렬 링크라 안 멈춤; Firefox는 three.js 자신의 첫 사용과 같음).
- **개발 스위치** `globalThis.__SP_FX_SUBMIT__`: `false` = three.js로(예전 그대로, 비교용), `'check'` = 패스마다 three.js와 이 모듈로 각각 지운 캔버스에 그려
  픽셀 비교(`view.stats().fxGame.submit[].checks`). `stats().fxGame.submit`에 캔버스별 직접 그린 패스·three.js로 간 패스와 까닭.
- **재발 방지**: `test/render/fx-submit.browser.test.js`(RENDER_E2E, Windows Chrome) — 추출 기본 스킨 이펙트 전부를 세 프레임씩 three.js와 이 모듈로 그려 픽셀
  0 차이, 실제로 이 모듈이 그렸는지·스킨 메시가 제자리 경로로 갔는지도 확인. 2026-11-15 이펙트 3,866개·포착 11,598번 0 차이(스킨 메시의 깊이를 지오메트리
  경계구로 잡았을 때는 호시구마 S3·미즈키 S2·에단 공격 버프의 포착 11번이 달랐다 — 이 시험이 잡음). `test/render/fx-submit.test.js`(원문 고쳐 쓰기).
  게임 경로: 렌더 데모 보스전(`boss-m02` 게임 시각 20–28 s, 휴대폰 화면 @3x 「높음」) `'check'`로 캔버스마다 약 350–550 패스 0 차이.
- **절약**(같은 장면, Windows Chrome, 데스크톱 CPU, 스위치로 번갈아 3바퀴 평균): CPU에 묶인 조건(CPU 스로틀 ×3)에서 이펙트 층 단계 0 −24 %, 단계 3 −26 %
  (13.0 → 9.7 ms, 프레임 JS −18 %, fps +21 %); 스로틀 없이 −15 ~ −17 %. 연구의 어림(−40 ~ −48 %)에 못 미친다 — 남은 몫은 그리기마다 블록 채우기·행렬
  uniform·VAO 확인·버퍼 올리기와 장면 행렬 갱신(three.js도 하던 것), 그리고 입자 갱신(그리기 밖, 이펙트 층의 약 30 %).
  위 「단계 3 = 이펙트 층 격프레임」과 함께(같은 측정): 단계 3 이펙트 층 13.0(둘 다 없음) → 7.3(격프레임만) → 5.3 ms(둘 다, −59 %; 격프레임만보다 −27 %),
  프레임 JS 20.9 → 14.2 → 11.8 ms, fps 42.7 → 61.5 → 72.7; 스로틀 없이 2.42 → 1.37 → 1.15 ms.
- [화면 미확인] 휴대폰(iOS Metal·안드로이드 GL 드라이버)에서도 0 차이인지 — 확인은 D3D11뿐. 행렬처럼 다른 백엔드에서 블록이 계산을 바꾸면 그림이 몇 픽셀
  1–4/255 다를 수 있다(폰에서 원격 개발자 도구로 `__SP_FX_SUBMIT__ = 'check'`).

## 프레임 상한 (관리자 결정 2026-11-06, 공식에 없는 설정)

- 설정 → 화면 「帧率上限」(없음·30·60·120, 기본 없음; `FRAME_LIMITS`, `frameLimit`). 필드 보기의 `app.ticker.maxFPS`만 바꾼다(`render/app.js setFrameLimit`). 전투는 자기 시계로 돌므로(`battle/runner.js`) 그려지는 횟수만 달라지고 결과는 같다.
- 60 미만 상한은 판정선을 함께 옮긴다(`render/load-level.js frameScale`: 30이면 2배): 적응 부하 단계의 `slowMs`·`fastMs`, 자동 화면 품질의 `calmFrameMs`. 이것이 없으면 30을 잘 지키는 기기가 「느린 기기」가 되어 단계가 오르고, 자동 품질이 `높음`으로 돌아오지 못한다. 60 이상은 그대로. `calmJsMs`는 옮기지 않는다(프레임의 JS 시간은 상한과 무관).
- 측정(Windows Chrome GPU, 160 Hz 모니터): 없음 약 160 fps, 30 → 29.5–29.8, 60 → 58.1–59.6. 30 상한의 정비와 전투 모두 부하 단계 0 유지.
- 출처: xinhai 포크 `frameRate.js`의 생각(ticker.maxFPS, 60 기준 예산). 코드는 새로 썼다.

## 자동 화면 품질 (관리자 결정 2026-10-28, 공식에 없는 설정)
계기: 관리자 제공 iPhone 12 Pro 로그 — 솔로 한 판 35분에서 판 24분쯤부터 기기가 뜨거워져 UI까지 전부 약 3배 느려졌다(「성능 표시」의 보고서). 일 줄이기와 함께
쓰는 발열 대책으로, 설정 → 화면 「画面质量」에 `自动`(자동)을 더했다(`QUALITIES` = auto·high·medium·low, `auto-quality.js`).
- **동작**: 자동은 `높음`으로 시작한다. 필드의 적응 부하 단계(`render/app.js adaptLoad`, 위 「성능 표시」의 `lod`)가 3에 20 s 이어지면 `중간` **설정 전체**로
  내린다 — Pixi 배율 2 → 1.5, 3D 보드 2 → 1.25(`app/host.js QUALITY_RES`·`BOARD_RES`), 이펙트 「중간」 경로, 유닛 impostor 기준·눈꺼풀 clip(`pickImpostorInterval`·
  `pickClipping`). 「한가한」 프레임이 120 s 쌓이면 `높음`으로 돌아온다. 다시 내려갈 때마다 돌아오는 기다림이 두 배(최대 600 s): 바꿀 때마다 캔버스를 다시 잡아 잠깐
  멈추므로 오르내림을 되풀이하지 않게. `낮음`까지는 내리지 않는다(관리자 결정: 중간 설정 전체로).
- **「한가함」 = 부하가 있는데 여유가 있는 프레임**(관리자 결정 2026-10-28, 아래 실제 판 확인의 복귀 문제): 보기가 8개 넘고(`adaptLoad`의 `busy`) 부하 단계 0이며
  프레임 간격 이동 평균 < 17.6 ms(약 57 fps)이고 필드 프레임 JS 이동 평균(`cpuMs`) ≤ 8 ms(60 Hz 예산의 절반)일 때만 센다. 보기가 많은데 이 중 하나라도
  어기면 처음부터, 보기가 8개 이하인 동안은 쌓지도 비우지도 않는다 — 유닛이 적으면 느린 프레임도 부하 0이 되어 여유를 말해 주지 않고, 뜨거운 폰은 `중간`에서
  fps가 나와도 같은 JS가 몇 배로 느려져 있으므로. 판정은 이미 매 프레임 재는 이동 평균을 비교만 한다. 숫자 20·120·600 s·17.6·8 ms는 우리가 정한 값이다(`AUTO_STEP`).
- 단계는 페이지가 열려 있는 동안 공유된다: 다음 판은 지난 판이 끝난 단계에서 시작한다(뜨거운 폰은 그대로 뜨겁다). 판 중에 자동을 고르면 그 단계로 바로 바뀐다.
- **기본값**: 터치 전용 기기(굵은 포인터만 있고 정밀 포인터 없음 — 단축키 탭의 `touchUi`와 같은 판정)는 `자동`, 컴퓨터는 `높음`. 설정은 통째로 저장되어
  예전 기본값으로 남은 `높음`과 고른 `높음`을 가를 수 없으므로, 터치 전용 기기의 저장된 `높음`은 한 번만 `자동`으로 옮긴다(`sp.pref.qualityAuto` 표시,
  `ui/settings.js initialSettings`). 그 뒤 고른 `높음`·`중간`·`낮음`은 그대로 둔다.
- **표시**: 자동을 고르면 그 줄 밑에 「현재: 중간 · 자동: 화면이 계속 끊기면 …」(지금 쓰는 단계가 앞, 굵게). 보고서(`settings:` 줄, `perf:` 줄의 `q`)는
  `auto:medium`처럼 고른 것과 쓰는 단계를 같이 적는다(`qualityInEffect`).
- 확인: `test/ui/auto-quality.test.js`(내림·올림 시간, 기다림 두 배와 상한, 「한가함」 조건 — 유닛 적은 판 초반·JS가 부푼 59 fps·57 fps 밑, 판 사이 공유, 보고서 표기, 저장값 옮기기 6경우). Windows Chrome 844×390 @3x
  솔로 자동 진행 R3 전투에서 CPU ×12로 부하 단계 3 → 25 s 뒤 `중간`(캔버스 1688 → 1266 / 보드 1688 → 1055), 풀고 144 s 뒤 `높음`; 설정 화면 폰·데스크톱.
- **실제 판 확인 2026-10-28**(아이폰 12 Pro 솔로 초월 한 판 + 이어서 새 판, `?perf=1`): 판 16분 전투에서 부하 단계 3이 20 s → `중간`, 판 끝까지 유지,
  보스전 말고는 후반도 50–60 fps. 같은 페이지의 새 판에선 유닛이 적은 R1–R2(부하 단계 0)로 120 s를 채워 `높음`으로 돌아갔다가 R3 전투에서 ~30 s 뒤
  다시 `중간` — 보기가 8개 이하면 느린 프레임도 부하 0이라 뜨거운 폰에서도 복귀함(→ 위 「한가함」으로 고침). 바꿀 때의 멈칫은 따로 안 보임.
- **[화면 미확인]**: 「한가함」 조건으로 바꾼 뒤의 폰 — 뜨거운 폰으로 이어 한 새 판 초반에 `중간`에 머무는지, 식은 폰 긴 판에서 `높음`으로 돌아오는지.

## 빈 Die로 끝나는 쓰러짐 — 시빌라이트 에테르나 (2026-10-31, 관리자 제보 「시빌라이트 에테르나가 퇴각했을 때 아무런 모델링이 안 나온다」)

- **원인**: 쓰러져 재배치를 기다리는 오퍼레이터는 Die 클립의 마지막 프레임을 쥔다(위 「멈춘 자세」). 시빌라이트 에테르나(오퍼레이터, `char_4134_cetsyr`)의
  `Die`(1 s)는 0.13 s에 몸 슬롯을 모두 끄고 먼지(`C_Eff_*`)만 남겼다가 1 s에 그것도 끈다 — 마지막 프레임에 그리는 슬롯이 0개라 재배치 링만 남았다.
  `data/assets.json`의 오퍼레이터·소환물 모델 152개(앞·뒤)를 Die 끝 프레임에서 세어 보면 이런 것은 이 하나뿐.
- **지금**(2026-12-10): 공식 더미는 `Stun` 클립이 있으면 그것으로 눕는다(위 「쓰러진 오퍼레이터의 몸」). 이 오퍼레이터는 `Stun`이 있어 몸이 보인다. 2026-10-31의
  임시 처리(`holdBody`: 빈 끝 프레임이면 Idle 첫 프레임을 쥠)는 지웠다. 확인: `test/render/dead-dummy.test.js`(실제 골격의 `Stun` 처음·끝에 몸이 있음).

## 규정 새 적 모델 (2026-11-10, 공식 클라에서 확인)

새 시즌 「규정」의 적 중 지금 `data/assets.json`에 없던 96종(시즌 표 `data/seasons/act3autochess/enemies.json`)을 넣었다. `fetch-assets.mjs`가 시즌마다의 적 표도 읽고(`seasonEnemyIds`), 78종은 다른 적처럼 웹 모델(Ark-Models). 규정 자신의 적 18종(`enemy_9024`–`9040`)은 웹에 없고 EN 클라에도 없어 CN 클라 핫업데이트본의 `refs/arts/enm_art_30.ab`에서 뽑는다(`extract.py ENEMY_SPINES`, 15종) — 로컬 추출물이 없으면 아이콘. 가상적: 기계(`enemy_9029_acfnc_2`)·지느러미 숨은 핵심(`enemy_9037_aceel_2`)은 프리팹의 Spine이 바탕 적의 스켈레톤을 읽어 바탕 적의 로컬 모델을 쓴다(`plan.mjs`). 정체의 고치(`enemy_9036_acweb`)는 프리팹에 Spine이 없다(CN `battle/enm_pfb_37.ab`: `EmptyAnimator`). 그림은 묶인 오퍼레이터 위 거미줄 이펙트(fx.md 「규정 보스 고치·지느러미의 이펙트」)이고, 모델도 아이콘 마름모도 그리지 않는다(2026-11-12; 2026-12-15부터 손 표 `EMPTY_BODY_UNITS`가 아니라 데이터 `noModel` — 아래 「모델 없는 유닛」). 안젤리나 더 멜로우 위시 S3의 표식(`token_10071_aglna2_agairp`)·'갑주를 꿰뚫는 탄환'과 달리 프리팹에 그림자(켜진 SpriteRenderer, 알파 0.5)와 UI 자리(`UIMountPoint`, `_alwaysHideHp` 없음)가 있어 그림자와 체력 바는 다른 적처럼 둔다 [추정·엔진: `ShadowController`가 몸 없는 적의 그림자 크기를 어떻게 정하는지 안 읽음 — 다른 적의 기본 크기]. 시험 `test/render/empty-body.test.js`.
- '가상적: 주'의 '갑주를 꿰뚫는 탄환'(`enemy_9016_acstmr`, 2026-12-13, 공식 클라에서 확인 — EN `battle/enm_pfb_28.ab`): `BObjectFollowerEnemy`에 `EmptyAnimator`뿐, Spine도 `Shadow` 노드도 없고 UI 자리(`UIMountPoint`, `_alwaysHideHp` 없음)는 있다. 보이는 것은 그것을 태운 투사체의 꼬리 `enemy_acstmr_move`(fx.md 「투사체 꼬리 방향」)뿐 — 그래서 모델·아이콘 마름모·그림자 없음, 체력 바는 다른 적처럼(그때는 손 표 `BODYLESS_TOKENS`, 2026-12-15부터 아래 「모델 없는 유닛」). 전에는 모델이 없어 아이콘 마름모(오른쪽을 향한 미사일 그림)가 탄과 같이 날아, 왼쪽으로 날 때도 오른쪽을 보는 미사일이 그려졌다(사용자 제보 2026-11-26 「미사일이 위아래가 뒤집혀 날아감」의 원인으로 봄 — 추론, 화면으로 맞대지 않음). 시험 `test/render/empty-body.test.js`. [화면 미확인]
- 모델 없는 유닛(2026-12-15, 공식 클라에서 확인 — 프리팹 사실을 손으로 다시 적은 `shared/trap-tokens.js` `EMPTY_BODY_UNITS`·`BODYLESS_TOKENS`를 지움): 프리팹이 스켈레톤을 하나도 그리지 않으면(`skeletonDataAsset`을 든 컴포넌트가 없음 — `EmptyAnimator`) 데이터에 `noModel: true` — 적은 `tools/local-extract/enemy_bindings.py`의 `skeletons` `[]`(`build-data.mjs enemyModelSize`: '갑주를 꿰뚫는 탄환'·정체의 고치), 소환물은 `attack_timing.py no_model`(`summonRecord`: 안젤리나 더 멜로우 위시 S3의 표식과 `token_10039_ulpia_block`·`token_10055_phatm2_mndclv`·`token_10058_sbell2_icetgt`·`token_10065_demetr_dmtpos` — 다섯 모두 `EmptyAnimator`; 넷은 전에 모델이 없어 아이콘 마름모로 그려졌다). 화면(`render/units.js noModel`)은 모델도 아이콘 마름모도 그리지 않는다. 그림자는 프리팹의 것(`model_place.py` `places.json` `shadow` — 없으면 null: 탄환·표식은 그림자 없음, 고치는 있음), 체력·SP 바는 프리팹의 뿌리 `Token` `_alwaysHideHp`·`_alwaysHideSp`대로 — `attack_timing.py token_bars`가 소환물 행에 `hideHp`·`hideSp`를, `build-data.mjs tokenBars`가 기록에 싣고 `render/units.js`(`noHp`·`noSp`)가 읽는다(2026-12-16, 공식 클라에서 확인 — 소환물 프리팹 43개: 香槟炸弹·표식(SP도)·독수리 셋·`token_10029_slent2_protrb`·`token_10054_phatm2_encdool`·`token_10056_angel2_target`·`token_10068_kalts2_mtship`; 전에는 손 표 `NO_HP_TOKENS`에 香槟炸弹·표식만 있어 나머지 일곱의 바가 그려졌다). 모드가 제 값을 정하는 것(`modeHide` — 重构体 `token_10050_monstr_prosts`의 S3 路标形态, 우리 시뮬은 그 유닛을 만들지 않음)은 build-data가 `MODE_BARS_NOT_DRAWN`에 없으면 멈춘다. 적 프리팹 뿌리 `Enemy._alwaysHideHp`는 두 시즌 341개 모두 꺼져 있다(2026-12-16 스윕, `attack_timing.py enemy_bars` — 켜지면 기록 `hideHp`로 같은 `noHp`; 언제 보이는지는 ui.md 「전투 화면 UI」 ② 적 HP). 왕의 바둑돌은 프리팹이 숨기지 않지만(`_alwaysHideHp` 0) 피해를 안 받아 HP가 늘 가득이라 바가 안 보인다(소환물 HP 바를 언제 보이는지: ui.md 「전투 화면 UI」 ①, 2026-12-27). 재발 방지: 원인 제거 — 추출이 읽음; `test/render/empty-body.test.js`. 염괴포(`trap_196_cnnon`)는 메시를 3D 판이 그려 유닛 층이 막대만 그린다(`shared/stage-cannon.js CANNON_KEY`). 재발 방지: 원인 제거 — 추출이 읽음; `test/render/empty-body.test.js`(커밋된 데이터의 `noModel`로 그림). [화면 미확인]
- 확인: `test/feedback1d-models.test.js`(커밋된 메타데이터·`_2`의 바탕 모델·웹 모델 없음). [화면 미확인: 클립 역할(`anims` — `A_`/`B_` 형태가 있는 적, 공격 클립이 `Idle`로 잡힌 `acfnca`·`achest`)과 크기·위치는 아레나·실제 판에서 안 봄]

## 손 칸 장비 모델 (2026-11-11, 관리자 요청 「장비를 2D 아이콘 대신 모델로, 두 시즌 같이」)

손 칸·임시 칸·관전 판의 장비는 아이콘 판 대신 공식 클라의 장비 모델을 그린다. 공식 클라는 장비를 장치(trap) 캐릭터로 만들고, 그 전투 프리팹(소환물과 같은 `pkgrps/btl_pfb_tokens_*.ab`)은 `Graphic/DefaultSkin` → `FaceSwitcher/Front`의 SkeletonAnimation 하나로 Spine 모델을 그린다(공식 클라에서 확인).
- 목록은 두 시즌 장비 표의 `trapId` 전부(`extract.py item_spine_ids`, 91개). 지금 시즌 59개는 EN 클라, 규정 32개는 CN 클라 핫업데이트본 `btl_pfb_tokens_6.ab`에만 있어 `--game` 루트에 없는 것은 CN 클라(`SP_CLIENT_CN`)에서 찾는다. 프리팹이 다른 장비의 스켈레톤을 그리는 경우가 많다(빅토리아 해머 `trap_1041_acarm041` → `trap_1024_acarm024`의 것, 같은 묶음 안 사본) — 장치 ID가 아니라 프리팹의 SkeletonDataAsset을 따른다.
- 마법 아이템 '신비한 고객'(`chess_item_6_01_m`)·두루마리(`_6_02_m`)·교편(`_6_03_m`)은 프리팹에 Spine이 없다(빈 Graphic) → 아이콘 판 그대로.
- 모델 88개는 모두 클립이 하나(`Default`, 하나는 `animation`)이고 길이 0초다: 프리팹의 SkeletonAnimation도 `Default`를 반복 없이 튼다 → 정지 자세. 그래서 장비마다 살아 있는 스켈레톤을 두지 않고, 모델마다 한 번 공유 렌더 텍스처 칸(`render/item-models.js`, 128 CSS px 칸, 1 타일 = 128 px로 그림)에 그려 같은 모델의 장비는 그 칸의 Sprite로 그린다. WebGL 컨텍스트가 돌아오면 칸을 다시 그린다.
- 크기는 프리팹의 표준 캐릭터 배율 0.27(`FaceSwitcher` scale) = `UNIT.modelScale`, 소환물과 같은 규칙. 칸보다 큰 모델은 칸에 맞춰 작게 그리고 그만큼 키워 보인다(지금 시즌 56개 중 4개).
- 재기(`bench/draw` 장면 `items`·`items-live`, Windows Chrome GPU): 장비 40개 — 아이콘 판 3회·0.026–0.046 ms, 스냅숏 1회·0.039–0.046 ms, 장비마다 스켈레톤 3회·0.077 ms; 80개 — 판 5회·0.052 ms, 스냅숏 1회·0.060 ms, 스켈레톤 5회·0.133 ms.
- 높이·움직임: 모델은 칸 바닥에 서고(프리팹의 그림이 바닥 높이 0) 위아래로 흔들리지 않는다 — 공식 CN 정비 화면 캡처에서 손 칸 장비가 바닥에 섬, 정지는 관리자 확인 2026-11-11.
- 끌 때(2026-11-11, 공식 CN 정비 화면 캡처 둘): 원래 장비는 제자리에 남아 청록 윤곽선(`COLORS.heldOutline` = 102,240,212, 캡처 ≈ 100,225,200)이 둘리고, 윤곽선 없는 사본이 포인터를 따라간다 — 포인터 끝이 사본 모델 상자의 오른쪽 아래(오른쪽 끝·바닥)에 오고, 사본 밑 바닥 점에 그림자, 사본은 다른 유닛 위에 그린다(`ItemView.holdAt`·`endHold`, `render/app.js moveDragVisual`). 놓을 칸에 놓으면 장비가 사본 자리에서 그 칸으로 날아가고, 아니면 사본만 사라진다. 윤곽선은 모델마다 처음 끌 때 한 번 그리는 작은 텍스처(`item-models.js outline`: 스냅숏을 원 둘레 12곳에 2 px 밀어 그린 뒤 색을 SRC_IN으로 채움 — 필터·매 프레임 다시 그리기 없음). 아이콘 판(마법 아이템 셋)은 윤곽선 없이 사본만. 장비를 끄는 동안 필드는 오퍼레이터가 선 칸만 초록이고 손 칸 줄은 청록 — 원래 그렇게 그리고 있었다(실제 판 화면에서 확인). 공식 끌기 설정 `AutoChessDragState._touchOffset` (0, 0.03)·`_overlapOffset` (0, 0, −0.45)가 있지만 어디에 쓰이는지는 확인하지 않았다 — 사본 자리는 캡처에 맞춤 [추정·화면: 캡처 두 장의 포인터 자리로 맞춤, 공식 클라에서 사본을 놓는 곳은 미확인].
- 확인: `test/item-models.test.js`(두 시즌 장비 전부 모델 또는 마법 아이템 셋, 0초 클립, 공유 스켈레톤, `itemSpines` = 커밋된 메타데이터, 스냅숏 칸 공유·가득 찬 칸 넘겨주기·컨텍스트 복구, `ItemView` 모델·판, EN 다음 CN 찾기). 렌더 데모(손·임시 칸에 15개씩)에서 지금 시즌 56개·규정 27개(황금 아닌 것)가 모두 모델로 그려짐을 봄. 끌기는 `test/item-models.test.js`(윤곽선 텍스처, 제자리·사본·포인터 오른쪽 아래), `test/render/unitview.test.js`(아이콘 판)와 Windows Chrome 실제 판(1920×1080, 규정·맹약: 손 칸에 윤곽선, 사본이 포인터 왼쪽 위, 오퍼레이터 위에서 장착 칸 팝업).

## 유키 마코토 페르소나 클립 (2026-11-12, 공식 클라에서 확인)

선발 유키 마코토(`char_4217_makoto`)의 <대역>은 스펙터 디 언체인드·카제마루의 `*_B` 클립이 아니라 고른 스킬의 페르소나 모드 클립이다(CN charpack 각
모드의 `SimpleUnitAnimatorHooker` `_replaceAnimPairs`, `makoto[switch*]` 순서의 `_animKey`). `units.js FORMS` `char_4217_makoto`: form 'doll'은 스킬
번호(`UnitInfo skillIndex`)로 고르는 `bySkill`, S3 치명상 뒤의 form 'orpheus'(키트 fx `persona`).

- 들어갈 때: 본체 `SwitchOut`(1초) → `Doll_Skill_<n>_SwitchIn`(S3은 `Doll_Skill_3_P1_SwitchIn`, 1초) — 공용 교체 2초와 같다.
- 페르소나: S1 오르페우스 `Doll_Skill_1_Idle`·`_Attack`(치료·공격 같은 클립)·`_Die`·`_Stun`; S2 타나토스 `Doll_Skill_2_Loop`(그 `MeleeAttack`에는
  `_animKey`가 없어 대기 클립 위에서 `_preDelay` 0.8초 뒤 침 — 공격 클립 없음)·`_Die`·`_Stun`; S3 타나토스 `Doll_Skill_3_P1_Idle`·`_Stun`, 공격은
  `Doll_Skill_3_P1_Attack_A`/`_B` 차례(본체 공격처럼 `_replaceGroup`); S3 오르페우스 `ChangeBegin`(0.5초) → `ChangeEnd`(1초) → `Doll_Skill_3_P2_Loop`
  (공격 없음)·`_Die`·`_Stun`.
- 돌아올 때: `makoto[switch2normal_allout]` — 그 페르소나의 `SwitchOut`(모드의 짝 `Doll_Skill_<n>_SwitchOut`, 1초) → `Switch2Normal` 모드(Idle →
  `Skill_AllOutAttack_Loop`) → `Allout_LoopEnd` `Skill_AllOutAttack_End`(1.433초) → 본체. [추정·CN: 그 모드를 잡는 길이(`enter_normal_duration`)에
  값이 없어 루프는 한 번 — 마무리 클립이 1.6초째 총공격에 걸침; 시뮬의 돌아오는 교체는 공용 2초라 그 뒤 공격하면 마무리가 끊김]
- 뒤쪽 스켈레톤에는 대기·공격 클립뿐이라 나머지는 건너뛴다(앞 모델의 쓰러짐은 스펙터와 같은 길).
- 확인: `test/render/makoto-persona.test.js`(스킬별 교체·공격·복귀·쓰러짐, 실제 S3 키트 → 뷰), `clip-coverage`(todo 26줄 지움). [화면 미확인]

## 규정 전투 중 정비 구역 (2026-11-12, 관리자 제공 공식 CN 화면)

규정(`act3autochess`)의 공식 전투는 정비 구역에서 기다리는 오퍼레이터를 맹약과 상관없이 모두 정비 줄에 제자리에 선 정지 모션으로 그린다 — 자기 전투도, 관전하는 남의 전투도 같다(관리자 제공 공식 화면, 2026-11-12: 9라운드 전투 중 정비 구역 4명, 카시미어 아님). 지난 시즌(맹약)은 공식도 전투 중 정비 구역이 비어 있어 그대로 둔다(관리자 확인 2026-11-12).
- **시즌 스위치**: `shared/seasons.js` `benchInBattle`(규정만 켬).
- **서버**: 필드가 시작할 때 그 필드 플레이어들의 정비 구역 기물을 `b.start`(서버가 돌리는 필드는 `m.field`)의 `bench`로 보낸다(`server/match/match/views.js battleBench`). 준비 단계 정찰이 보내는 정비 구역 기물과 같은 UnitInfo(`_benchUnit` — 정비 줄 7행, 열 = 정비 칸 번호, `area` 'hand')라 관전석에도 같은 것이 간다. 장비(장비 구역)는 싣지 않는다. 전투 중에는 정비 구역이 바뀌지 않으므로 필드마다 한 번 만들어 다시 보낼 때도 같은 목록이다. 보스·숨겨진 핵심 필드에서는 보스 준비 정찰처럼 그 플레이어의 반쪽으로 옮긴다(`_onBossHalf`), 연합 방어 필드에는 없다.
- **그리기**: 3D 보드(`render/app.js setBattleBench`)는 기물마다 `b:<uid>` 뷰를 전투 뷰 옆에 두고 스냅숏 밖에서 산다(`syncBattle`이 지우지 않음) — 대기 자세만 도는 저부하 뷰(`lod: 'idle'`), 체력 막대·티어 표시 없음(`UnitView` `chip: false`). 쓰러진 오퍼레이터처럼 회색(`DOWN_LOOK.tint`)으로 그리고, 대기 클립을 돌리지 않고 첫 프레임에 멈춰 세운다(`still` → `SpineActor.standStill`, 다시 포즈를 잡지 않음 — 관리자 제보 2026-11-13: 공식은 퇴각한 것처럼 음영, 스탠딩에서 멈춤; 그 전에는 대기 클립이 원래 색으로 계속 돌았다). 시험: `test/render/held-pose.test.js` 「a still bench view」(고치기 전 실패 확인). 대체 필드(`ui/fallbackField.js`)는 보통 필드 아래에 정비 줄을 한 줄 더 그린다.
- **교대**: 카시미어 6명 교대·정비 구역 교대 특질·소멸 공간으로 필드에 나간 기물은 그 전투 유닛의 `spawn`이 같은 `uid`를 실어 오므로 그때 정비 줄에서 뺀다(`dropBenchOf`). 전투 도중 들어온 화면은 이미 필드에 있는 uid를 빼고 그린다. 교대 순간의 공식 연출은 아직 없다(쓰러짐 'die'와 배치 'deploy'만 — 묶음 sim-K).
- [추정·화면: 보스 필드의 자리는 맞음(아래 「규정 전투 카메라」) — 숨겨진 핵심 필드, 정비 구역의 소환물 묶음, 정비 구역 기물이 보는 방향(오른쪽으로 둠), 정예 기물의 빛은 미확인]
- **카메라**: 맹약의 전투 카메라로는 정비 줄이 화면 아래에 걸려 머리만 보인다 — 규정은 공식 화면에 맞춘 전투 카메라를 쓴다(아래 「규정 전투 카메라」).
- 시험: `test/match/battle-bench.test.js`(규정 `b.start`의 `bench` — 칸·행·비공개 키 없음·다시 보낼 때 같은 목록, 맹약은 없음; 스위치를 끄면 실패 확인). 화면: Windows Chrome 실제 규정 판(1600×900) — 3D 보드·대체 필드에 정비 구역 5명, 교대 `spawn`을 넣으면 그 기물만 빠짐.

## 규정 전투 카메라 (2026-11-12, 관리자 제공 공식 CN 화면에 맞춤)

공식 규정 전투는 정비 줄까지 다 보이게 비춘다(관리자 제공 공식 화면 둘: 일반 전투 m03, 보스 필드 「전경」 m02 — 보스는 가상적: 갑주). 이 카메라는 오퍼레이터를 고른 동안만 그 칸 위로 옮겨 간다(maintainer decision 2026-12-30 → `ui.md` 「전투 중 고른 오퍼레이터의 카메라」). 규정 레벨의 카메라 값은 맹약 레벨과 모두 같고(`left_battle_camera_param` (−4, 1.91, −0.6, 1) 등), 공식 클라는 규정에서 카메라 플러그인의 설정 방식을 바꿨지만 그 값은 프리팹에 없다(공식 클라에서 확인). 그래서 그 화면들에 맞춘 컨트롤러 위치를 쓴다.
- `render/projection.js SEASON_CAMERA_PARAMS`: 규정(`act3autochess_`로 시작하는 전장)의 `left_battle_camera_param` **(−5.4, 0.8, −1.5, 1)**(맹약 값 (−4, 1.91, −0.6))과 `mid_boss_battle_camera_param` **(0, −7.49, −3.99, 1)**(맹약 값 (0, −7.95, −4.22)). 숨겨진 핵심 필드는 보스 필드라 같은 「전경」 키를 쓴다. 보스 반쪽(‹ ›)도 공식 화면 둘(m02, 자기 반쪽·관전 반쪽)에 맞춤: 왼쪽 `left_boss_battle_camera_param` **(−5.4, −6.2, −1.5, 1)**·오른쪽 `right_boss_battle_camera_param` **(5.6, −6.2, −1.5, 1)**(맹약 값 (∓4, −5.54, −0.6)) — 거울이 아니라 행·높이가 같고 x만 −5.4 / 5.6, 왼쪽은 일반 전투와 x·높이가 같다. 연합 방어 반쪽(‹ ›)은 공식 화면(m05, 오른쪽 반쪽 관전)에 맞추니 **(5.6, 1.8, −1, 1)**로 일반 전투 값의 거울과 다르다(98 px) — 그래서 반쪽은 키를 따로 둔다(`right_unite_camera_param`·`left_unite_camera_param`, 레벨에 없으니 레벨의 `right/left_battle_camera_param`으로 물러남: `CAMERA_KEY_FALLBACK`); 왼쪽 반쪽은 보스 반쪽의 짝처럼 **(−5.4, 1.8, −1, 1)**. 연합 방어 「전경」은 화면 없이 레벨 값의 짝을 따라 옮김(관리자 판단 2026-11-12 「연합 방어 가운데·숨겨진 핵심은 보스와 같을 것」): `mid_battle_camera_param` **(0, 0.46, −3.99, 1)**(레벨 값은 보스 「전경」 + (0, 7.95, 0)이라 보스 맞춤의 보정 (0, +0.46, +0.23)을 그대로). 나머지 키(준비·상점·적 미리보기)는 레벨 값 그대로(`stageCameraConfig` — 3D 보드의 카메라가 레벨 설정 대신 이것을 읽음).
- 높이 값은 바닥을 유닛 점보다 0.02 아래에 둔 씬으로 맞춘 것이다(위 「규정 전장 공식 씬」 「지형의 높이」, 2026-12-30). 전에는 바닥을 0에 두고 맞춰 −1.52·−4.01·−1.02였다: 바닥이 보이는 자리는 같고 유닛만 옮는다. 새 씬으로 m03을 다시 맞추면 (−5.400, 0.800, −1.501), 대응점 478개, rms 0.71 px.
- 맞춤: 같은 전장을 우리 카메라로 찍은 화면과 공식 화면의 바닥 대응점(일반 305개, 보스 「전경」 402개, 보스 반쪽 240·170개, 연합 방어 오른쪽 751개)으로 공식 카메라 모형(X −30°, 화각 40°)의 컨트롤러 위치를 맞춤 — 새 값으로 다시 찍은 화면과의 오차는 둘 다 약 1 px, 각도·화각까지 풀어도 30.0~30.1°·39.9~40.0°라 모형은 공식 그대로 맞다. 맹약 값과의 오차는 일반 205 px·보스 37 px.
- 보스 필드 정비 줄: 공식 「전경」 화면의 정비 구역 오퍼레이터 한 명(발 ≈ (830, 915))이 우리 보스 필드의 왼쪽 정비 줄 9번 칸 자리(`bossFieldPlacement` 7행 → 0행, 투영 (835, 920))에 선다 — 보스 필드에서도 정비 구역을 그 플레이어의 반쪽 정비 줄에 세우는 것이 맞다.
- [추정·화면: 일반·보스 「전경」·보스 반쪽 좌우·연합 방어 오른쪽 반쪽은 화면 하나씩(보스 오른쪽은 조금 흐린 프레임); 연합 방어 왼쪽 반쪽·「전경」은 화면 없이 짝으로 옮김; 레벨의 `battle_pos_x/y`·`battle_size` 키와 이 값들의 관계는 모름]
- 시험: `test/render/season-camera.test.js`(규정 전장만 바뀜, 일반 전투 정비 줄 발 ≈ 공식 화면의 1020 px, 보스 「전경」 정비 줄 9번 칸 ≈ (830, 915), 맹약 값으로는 둘 다 어긋남 — 덮어쓰기를 빼면 실패 확인). 맞춤 도구·화면 → 관리자 노트. 화면: Windows Chrome 실제 규정 판 1920×1080.

## 적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자 (2026-11-14, GitHub #14, 공식 클라에서 확인)

적의 프리팹 모드가 바뀌면(`Unit.SwitchMode`) 그 모드의 `SimpleUnitAnimatorHooker` `_replaceAnimPairs`가 대기·이동·사망 클립을 바꾸고, 공격 클립은 그 모드의 능력이 정한다. 시뮬은 모드를 바꾸지만(`content/enemies/*` `mode`) 화면은 키트가 형태를 알릴 때(`setForm` → fx `phase` `form`)만 `render/units.js FORMS`의 클립 세트로 바뀐다. 둘 중 하나가 빠지면 모델은 첫 모드 클립을 계속 튼다.
- **액젓 추천자**(`enemy_10044_wintun`): 막히면 M2로 영구 전환(시뮬은 전부터 맞음). M2의 훅은 `Idle`·`Move`·`Die`·`Default` → `B_*`, 첫 공격은 스킬 `Skills/BlockedBoom`(클립 `Attack`, 통 내려찍기), 그 뒤는 `Combat`(`B_Attack`, 맨손). 이전에는 형태를 안 알려 통을 든 `Idle`·`Move`와 매 공격 `Attack`을 틀었다(제보 「내려찍은 뒤 공격할 때마다 통이 리필됨」). 이제 형태 `M2boom`(`B_*` 대기·이동·사망 + 공격 `Attack`)으로 막힌 순간부터, 내려찍기의 타격(통이 사라짐) 뒤 `M2`(공격 `B_Attack`). 침묵이면 `BlockedBoom`을 못 써서 `Combat`의 `B_Attack`(형태 `M2`, 내려찍기는 남음), 침묵이 끝나면 다시 `M2boom`. 휘두르던 클립은 형태가 바뀌어도 끝까지 간다(전환 클립 없음).
  통 이동 속도(2026-12-07, 공식 클라에서 확인 — 프리팹): 속도 버프 `wintun_m0_t[move_speed]`는 첫 모드 M1의 패시브(`Modes/M1/Body/Talents/1`)라 `Unit.ActivateMode`로 붙고 M2 전환(`InactiveMode`) 때 모드와 함께 떨어진다 — 이동 이펙트 `enemy_wintun_move`(M1의 `aura`)와 같은 때. 시뮬 `special.js`의 `ab:barrel`(`moveMul`)도 이제 M2 전환 때 지운다. 이전: 내려찍기 타격까지 남아, 그 전에 막은 자가 사라지면(침묵이면 더 오래) 빠르게 걸었다. 전투 golden은 그대로(그 경우가 없음). 재발 방지: `test/content/enemies_bosses.test.js` 액젓 추천자 「fast with its barrel」·「plain while silenced」(키트를 되돌리면 둘 다 실패).
- **수둔 닌자**(`enemy_10116_ymgtop`): 회전(M1)은 `Skills/BeginAnim`의 `Skill_Begin`(→ 끝 `Skill_Loop`)으로 시작하고, M1의 훅이 `Idle`·`Move`·`Default` → `Skill_Loop`(공격 능력 없음), 첫 모드로 돌아올 때 `Default`의 `Skills/EndAnim` `Skill_End`. 형태 `M1`(전환 `Skill_Begin`, 나갈 때 `Skill_End`). 이전에는 회전 중에도 평소 `Idle`·`Move`로 걸었다.
- **같은 꼴 아홉**(2026-11-14, 다중 모드 프리팹 전수에서 시뮬은 바꾸는데 화면이 안 따라가던 것): 형태 이름은 프리팹 모드 이름, 클립은 그 모드 훅의 `_replaceAnimPairs`를 Graphic 표(animKey → 클립)로 푼 것.
  - **양배추 씨앗**(`enemy_10065_ftzlc`): 불타는 덩굴의 첫 공격에 붙으면 `OnFire` — 전환 `Skills/onfire`의 `Skill` = `1to2`, 그 뒤 `2_Idle`·`2_Move`·`2_Die`·`2_Attack`(형태는 점화 fx `ignite`에 실림).
  - **서리를 품은 파울비스트**(`enemy_10141_xdpeng_2`): 처음 失衡되면 `Speed` — 전환 `Skills/switch`의 `Skill` = `Die_3`(알이 깨짐), 그 뒤 `Idle_2`·`Move_2`·`Die_2`(공격 없음).
  - **블러드보일 정예 기사단원**(`enemy_1103_wdkght_2`): 쓰러진 적 10명을 채운 뒤 다음 공격부터 `Rage` — 그 모드 `Combat`의 `_animKey` `Skill`.
  - **잠수부**(`enemy_1158_divman`): 깊은 물에서 `Swim` — `Attack02`·`Idle02`·`Move02`(사망은 그대로), 나오면 첫 모드.
  - **머드락**(`enemy_1511_mdrock`): 충전 5·6중첩에서 `Tier 4`·`Tier 5` — 그 모드 `Combat`의 `Attack_2`(`Tier 1`–`3`은 `Attack_1` 그대로). 전환은 공격 직전(ON_BEFORE_ATTACK)이고 그 공격을 새 모드의 것으로 바꾸므로(sim.md 「적의 모드 전환」) 여섯째 휘두름부터 `Attack_2`.
  - **제트맨**(`enemy_2004_balloon`): 이륙한 동안 `Fly` — `Move`→`Move_02`, `Die`→`Die_02`(대기는 그대로). 모델의 `Take off`·`Land`는 트는 곳이 없다(`enemy_balloon_s[trigger]`·`[fly]`는 모드 전환과 이펙트만).
  - **눈의 아이**(`enemy_10138_xdsnow`): 失衡 동안 `Unbalanced` — `Die`→`Die_2`.
  - **간이 사육 원석충**(`enemy_10001_trslim`): 체력 절반 아래에서 영구히 `Run` — 전환 스킬 `Skills/StartRun`의 `Skill_Begin`(이 스킬 클립은 형태의 전환 클립으로 틂), 그 뒤 `Idle_B`·`Move_B`·`Die_B`·`Attack_B`.
  - **죄악의 키메라·모독의 키메라**(`enemy_1425_lrcmra`·`_2`): 원석 오염 지대(源石污染区)에 닿아 깨어나면 `Originium` — `Skills/triggerAnim`의 `Skill`, 그 뒤 `Idle_2`·`Move_2`·`Die_2`·`Attack_2`.
- **시뮬도 모드를 안 바꾸던 둘**(2026-11-26, 공식 클라에서 확인): 키트가 효과만 내고 모드는 그대로라 화면도 첫 모드 클립이었다. 이제 키트가 모드를 바꾸고(`mode`) 형태를 알린다.
  - **덕로드**(`enemy_2001_duckmi`, 전략 '신비한 고객'의 `_2`도 같은 모델): 재능 `enemy_duckmi_t`의 `ON_TAKE_DAMAGE` `SwitchMode` 1(`_restartFSM`)로 처음 맞으면 영구히 `Run` — 그 모드 훅은 `Move` → `Run`(대기·사망 그대로), 속도 버프 `duckmi_speed_up`은 그 모드의 패시브(`archetypes.js runWhenHit`).
  - **메마른 씨앗**(`enemy_1269_nhfly`): 공격 능력의 `enemy_nhfly_t[switch_to_die]`가 부유·동결·기절·수면이 아니면 `SwitchMode` 1(`DieMode`) → 면역 버프 → `InstantKill`. `DieMode`의 훅은 `Die` → `Die_2`라 스스로 쓰러질 때만 `Die_2`, 그 전에 다른 것에 쓰러지면 `Die`(`fly.js`).
  - 형태 신호(fx `phase`)만 늘어 전투 결과는 그대로(golden은 fx 개수만). 시험 `test/render/enemy-mode-forms.test.js` 「鸭爵 hurt once」·「枯朽之种 killing itself」 — 키트 둘·`units.js`를 각각 되돌리면 실패. [화면 미확인]
- **시뮬은 바꾸는데 형태를 안 알리던 셋**(2026-11-26, 공식 클라에서 확인 — 프리팹 모드의 `_animatorHooker`·공격 능력의 채널, `UnitAnimator.PlayAnimation`): 모드의 훅은 그 모드 `UnitMode`의 `_animatorHooker`가 가리키는 것뿐이다(어느 오브젝트에 붙었든). 훅이 `_excludeAnimKeys`의 키를 받으면 아무 클립도 안 튼다(`TryHookAnimation`이 빈 키를 돌려주고 `PlayAnimation`이 그대로 끝남 — 돌던 클립이 이어짐), 바꾼 키가 키 표에 없어도 아무것도 안 튼다.
  - **스컬슈레더**(`enemy_1500_skulsr`) `Ignite`: 체력 절반 아래(`archetypes.js lowHpMode`의 `form`)에 형태 `Ignite` — 그 모드 훅(`Graphic`에 붙어 있음) `Move` → `Move_Ignite`, 키 표의 `Move_01`. 첫 모드 `Default`는 훅이 없어 `Move`는 키 표의 `Move_02`다 — 매니페스트의 걷기가 이름 짐작으로 `Move_01`이라 두 모드 모두 점화 걷기로 걷던 것을 2026-12-07에 고침(「적 공격 클립은 키 표로」 대기·걷기·쓰러짐).
  - **'툼스톤'**(`enemy_2008_flking`) `Ignite`: `Graphic`에 같은 꼴의 훅(`Move` → `Move_Ignite`, 키 표에 없는 키)이 있지만 어느 모드도 그것을 가리키지 않아 안 쓰인다 — 형태 없이 `Move` 그대로(공식과 같음). W `T1`도 훅이 없다.
  - **검은 뿔의 루울**(`enemy_10144_xdelk_2`) `Fail`/`Fail_stun`: 그 모드의 공격·저지 능력이 늘 켜진 3단 채널 — `Fail`은 `Skill_Break` → `Stun` → `Stun_End`, `Fail_stun`은 시작 없이 `Stun` → `Stun_End` — 이고, 모드 훅은 `Move`·`Attack`·`Idle`을 빼서 그 셋은 아무것도 안 튼다. 키트(`leaders.js kitElk`)가 그 채널이 시작될 때(움직일 수 있게 된 때) 형태 `Fail`/`Fail_stun`을 `dur`(`fail_duration` 5초 / `fail_duration2` 4초)와 함께, 끝날 때(끝까지든 끊기든) `null`을 알린다. `render/units.js FORMS`가 시작 클립을 전환 클립으로, `Stun`을 대기·걷기로, `Stun_End`를 `dur`에 맞춰 끝나는 끝 클립으로 튼다. 채널이 시작되기 전(기절·빙결·失衡 동안)은 그 상태의 클립 그대로.
  - **'어벤져'**(`enemy_1539_reid`) 【돌격】: 돌진 모드 `Default_Rush`/`Reborn_Rush`의 훅이 `Move` → `Skill_Loop`. 키트가 형태 `Default_Rush`/`Reborn_Rush`를 알리고, 돌진이 끝나면 `null`/부활 뒤 형태 `form2`로 돌아간다. 돌진 스킬의 한 클립 `Skill_Begin`은 한 클립 적 스킬 줄의 것이라 여기서 안 튼다.
  - **'즈자이'**(`enemy_1517_xi`) 부활 뒤(형태 `form2`, `fxgame.js FORM_MODES` → 모드 `Reborn`, 2026-12-07 공식 클라에서 확인): 그 모드는 훅이 없고 공격·저지 능력 `DuoRangedAttack`의 `_animKey`가 `Attack_02`(시뮬도 `attackAnim.modes.Reborn`으로 잼) — 형태 `form2`의 공격 역할이 비어 `Attack_01`을 틀던 것을 `Attack_02`로. 재발 방지: `test/render/forms.test.js` 「“巨大的丑东西” / “自在”」(데이터의 `Reborn` 클립과 견줌).
  - **가상적: 기계**(`enemy_9029_acfnc`·`_2`)·**충격지계**(`enemy_9027_acfnca`)(2026-12-07, 공식 클라에서 확인 — CN 프리팹의 모드 훅과 규정 버프 템플릿 `acfnc*`·`acfnca*`의 `SwitchMode`): 보스의 `WithArmor`(충격지계를 부를 때 `acfnc[summon_armor]` 모드 1, 띄우거나 잃으면 `Default`) 훅은 `Idle`·`Die`·`Skill_1` → `B_*`, 공격·저지 능력의 `_animKey` `B_Attack`(첫 모드는 `Attack` → 키 표 `A_Attack`; 시뮬도 `attackAnim.modes.WithArmor`로 잼) — 키트(`bosses.js kitMachine`)가 형태 `WithArmor`/`null`을 알리고 `FORMS`가 `B_Idle`·`B_Die`·`B_Attack`(걷기 없음). 충격지계의 모드는 `Default`·`MoveMode`·`SpecialDie`·`AfterFalldown` 차례다: 띄우면 `Launch` 시전이 끝날 때 `MoveMode`(훅 `Idle` → `Move_A_Loop`, 걷기는 매니페스트도 `Move_A_Loop`), 내려와 `FalldownImpl` 시전이 끝날 때 `AfterFalldown`(훅이 비어 첫 모드 클립 — 형태 `null`), 숨은 핵심의 `KillArmorAura`에 닿은 것은 `acfnc[kill-too-close-armor]`가 그것을 `SpecialDie`(모드 2, 훅 `Die` → `Die_2`)로 바꾼 뒤 보스가 충격지계를 모두 없앤다 — 닿은 것은 `Die_2`, 나머지는 제 모드의 `Die`. `Launch`의 `Move_A_Begin`·`FalldownImpl`의 `Move_A_End`는 한 클립 적 스킬이라 여기서 안 튼다(한 클립 적 스킬은 아직 렌더가 안 튼다, 남은 일은 관리자 노트 — 그동안 띄우는 0.833초는 `Idle`, 내려찍는 3초는 `MoveMode`의 `Move_A_Loop`). 두 시전의 시간은 시뮬도 고침(sim.md 「규정 적·보스」 가상적: 기계). 두 시전의 이펙트(2026-12-09, 공식 클라에서 확인 — CN 프리팹 `Launch`·`FalldownImpl`의 `BuffToOwner`): `Launch`는 시전 시작(`_runActionOnEvent` 2)에 버프 `acfnca[vfx]`(`overrideEffectKey` `enemy_acfnca_move_01`, 무한)를 주고 `FalldownImpl`의 시전 끝(3)이 `acfnca[finish-vfx]`로 거둔다 — 키트가 그 동안 그 버프를 이름으로 단 상태(`fxTag` `buff:acfnca[vfx]`)를 들고 렌더가 `buffFx`로 그린다. 두 시전은 시작에 fx `enemySkill`(`content/enemies.js castView`의 `spell`·`len`)을 내 `FalldownImpl`의 시전 이펙트 `enemy_acfnca_skill_02_start_01`(ON_CAST_START)이 뜬다. 시전의 자기 버프 이펙트(`skills.*.buff`)라도 그 버프를 이름으로 단 상태가 이미 있으면 `fxgame.js eskillFx`가 다시 틀지 않는다(`statusHeldFx` — 같은 이펙트가 두 번 겹쳐 뜨던 “碎铳之簧” 원소 방패 `enemy_actrpb_shield`도, fx golden에서 빠짐). 키트가 fx `enemySkill`을 낸 뒤에 그 상태를 다는 적(2026-12-10 — '즈자이' `enemy_1517_xi` `ShieldBurst`·`ShieldBurstReborn`: 시전의 `fire`가 방벽 세 층 `enemy_xi_s2[shield][a/b/c]`를 닮)은 상태가 시전 동안(시전 끝까지 — 붙잡는 시전은 그 `until`까지 —, 적어도 시작 1초 안 [추정·자료 없음: 공식은 한 버프라 이런 창이 없고, 시뮬이 한 버프를 두 사건으로 내는 것을 렌더가 묶는 우리 값 — 1초는 키트가 `enemySkill` 뒤 상태를 다는 몇 틱보다 넉넉히 잡은 것]) 켜지는 순간 `fxgame.js statusOn`이 시전이 튼 그 이펙트를 바로 거두고(아직 로드 중인 것은 `addLive`가 안 붙임) 상태의 것만 남긴다 — 공식은 한 버프라 이펙트가 하나다. 키트마다 상태를 먼저 달게 하지 않고 렌더 한 곳에서 푼다(시뮬 차례 그대로). `enemy-modes.json`에서 시전 `buff`·`attach`와 `buffFx`가 같은 이펙트인 쌍은 153개(적 80), 그중 시뮬 소스에 `buff:<그 키>` 문자열이 있는 것이 20쌍(층 이름을 조합하는 '즈자이' 같은 것은 따로) — 렌더가 한 곳에서 푸므로 쌍마다 따로 손대지 않는다. 재발 방지: `test/render/eskill-own-buff-fx.test.js`, `test/render/acfnca-fx.test.js`, `test/seasons-act3-enemies.test.js` 「its two casts are fx enemySkill」. 렌더의 모드(`fxgame.js emodeOf`)는 `FORM_MODES` 없이 공격 클립 `B_Attack`으로 `WithArmor`를 찾는다(두 모드의 공격 이펙트는 같음). 재발 방지: `test/render/enemy-mode-forms.test.js` 「假想敌：械 隐秘核心 and its 冲击之械」, `test/seasons-act3-enemies.test.js` 「冲击之械 touching the hidden 械」 — `units.js`·`bosses.js`를 하나씩 되돌리면 실패. [화면 미확인]
  - 형태 신호(fx `phase`)만 늘어 전투 결과는 그대로(골든은 fx 개수만: roster-010·014·030·031, act3-roster-014·049). 재발 방지: `test/render/enemy-mode-forms.test.js` 「碎骨 at half HP」·「“墓碑”'s Ignite points at no hooker」·「乌顶巨角卢鲁 cut short」·「复仇者's 【冲锋】」 — `units.js`·`leaders.js`·`archetypes.js`를 하나씩 되돌리면 실패. [화면 미확인]
- **두 적의 스킬 이펙트·소리**(2026-11-26, 공식 클라에서 확인 — 프리팹 능력·버프 템플릿·zh_CN 소리 표): 클립만 바뀌고 이펙트·소리는 안 났다(시뮬이 그 능력을 fx `enemySkill`로 안 알림).
  - **액젓 추천자** 내려찍기 `Skills/BlockedBoom`: 그 휘두름이 시작될 때 키트가 fx `enemySkill` { ability: 'BlockedBoom', `swing`: 1, `tgt`: 막은 자 } → 시전 이펙트 `enemy_wintun_attack_1_start`, START `e_atk_bales_n`. `swing`이면 그 휘두름의 타격은 일반 공격이 아니라 그 시전 것: 렌더는 그 타격에 M2 `Combat`의 타격(`enemy_wintun_attack_2_hit`)을 안 그리고 그 피해에 능력의 hit도 안 그림, 소리는 일반 공격음·타격음 없이 스킬 피해 길(`_skillImpact`)로 투사체 REACH `e_imp_berxplvbrl`. 막은 자의 피해는 `wintun_m1_s1[damage_to_blockee]`(ON_SPELL_ON의 BuffToOwner) → `CreateBuffToBlockee` `wintun_m1_s1[real_damage]`의 `CreateEffect` → 시뮬이 그 피해에 순간 'buff:wintun_m1_s1[real_damage]'(`damage.js hitFx`)를 실어 `enemy_wintun_attack_1_hit`. 통 구역 'zone'은 `id`·`ability`를 실어 투사체 `projectile_enemy_wintun_range`의 닿음 이펙트 `enemy_wintun_range`(`fxgame.js eprojAreaFx`, 대체 고리 없음). 렌더의 모드는 형태 `M2boom`·`M2` 모두 M2(`fxgame.js FORM_MODES` — `M2boom`의 공격 클립 `Attack`은 어느 모드 표에도 없어 첫 모드로 읽혔다).
  - **액젓 추천자** 통 구역의 버프(2026-11-27, 공식 클라에서 확인 — `BlockedBoom`의 `_activeBuffs`): 투사체 `projectile_enemy_wintun_range`의 구역이 제 편 지상 적에게 `wintun_t[evade_physical]`·`wintun_t[attack_speed]`를 거는데, 뒤의 것의 `fx`(`overrideEffectKey`가 아님) `enemy_wintun_range_buff`가 구역 안에 있는 동안 그 적 위에 붙는다. 시뮬 `ab:barrelZone`은 이제 보이는 상태로 `fxTag` 'buff:wintun_t[attack_speed]'와 출처(그 적)를 싣고(0.5초마다 새로 걸어도 사건은 처음 한 번), 렌더 `fxstatus.js wantedStatusFx`는 적의 상태 키를 그 적 자신의 바인딩에서 못 찾으면 출처 적의 바인딩에서 찾는다(`bySrc` — 전에는 오퍼레이터에게만). 구역은 그 적이 쓰러진 뒤에도 남으므로(`fixed_duration` 30초) 출처는 뷰가 아니라 상태 사건 때의 `defId`로도 찾는다: `statusSource`의 `def`, 그 id로 마지막에 본 `defId`(`APPLIER_DEF`) — 쓰러진 뒤에 걸어 들어온 적에게도. 상태 사건 수만 늘어 전투 결과는 그대로. [화면 미확인]
  - **수둔 닌자** 회전: `SwitchModeTrigger` 시전에 fx `enemySkill`(그 START `e_atk_spngtptrnd`는 반복 뱅크 — `audio.js`가 `<id>:esk` 반복으로 붙잡음), 첫 모드로 돌아올 때 fx `enemySkillEnd`(공식 `ymgtop_m1_a[end_loop_audio]`의 `ymgtop_rotate_finish` = 그 반복의 ctrlStop 0.2초). 회전 이펙트: M1 재능 `RotateEffect`(`ymgtop_m1_t[rotate_effect]`, 0.1초마다 `timer_count` +0.1, `timer_threshold` 0.5 이상이고 `CheckCanUseAtkOrCbt`면 `ymgtop_m1_t[rotate_effect_core]` — `overrideEffectKey` `enemy_ymgtop_skill_01_buff_01`, 못 치는 동안은 끔, 모드와 함께 사라짐) → 시뮬 상태 `ab:spinFx`(`fxTag` 그 키, 회전 0.5초부터, 기절·수면·무장 해제 동안 없음). 회전 타격: 맞은 유닛마다 `ymgtop_m1_t[rotate_attack]`의 `CreateEffect` `enemy_ymgtop_attack_hit_01` → 순간 'buff:ymgtop_m1_t[rotate_attack]'.
  - 남에게 주는 버프의 이펙트는 바인딩 추출이 읽는다: `enemy_bindings.py template_info`의 `given`(노드 `CreateBuffToBlockee`·`CreateBuffUseAbilitySelector`가 주는 버프 키 → 그 버프의 `overrideEffectKey`·템플릿 시작 이펙트) → 기록의 `buffFx`. 두 시즌 348종 중 이 둘만 늘었다. 형태·fx 신호만 늘어 전투 결과는 그대로(골든은 fx 개수만). [화면 미확인]
  - 재발 방지: `test/render/wintun-ymgtop-fx.test.js`(실제 키트의 전투 → 시뮬 신호, 추출 바인딩의 렌더, `data/assets.json`의 소리 — `special.js`·`fxgame.js`·`audio.js`를 하나씩 되돌리면 실패; 통 구역 버프는 「its barrel zone's buff」 둘 — `special.js`·`fxstatus.js`를 하나씩 되돌리면 실패).
- **형태가 필요 없는 모드**(2026-11-20, 공식 클라에서 확인): 변종 맹글러비스트 α `M1`(`B_*`·`Trans`), 주인공 진영 캐릭터 `Shooting`(`Attack_2`), '완구 외발자전거' `Global`(`Attack2`), 길조의 비린 `Fly2`(`*_B`)는 이 모드에서 전환 계기가 없어 붙지 않는다 — 계기와 근거는 sim.md 「일반 공격 타이밍」 「적의 모드 전환」 잇지 않은 적. 길조의 비린 `Stun`은 아래 줄.
- **길조의 비린**(`enemy_10045_parrot`) `Stun`(2026-11-26, 공식 클라에서 확인): 기절·수면·속박으로 내려앉으면 시뮬이 모드 `Stun`으로 바꾸고(`special.js kitParrot`), 이제 그 fx `phase` `grounded`에 형태 `Stun`을 싣고(다시 뜨는 `float`에 `null`) `e.form`도 둔다. 그 모드 훅은 `Die` → `Stun_Die`이고 `Idle`·`Move`·`Default`(·`_B`)는 `_excludeAnimKeys`다 — 내려앉은 채 쓰러지면 `Stun_Die`, 다시 뜬 뒤면 `Die_A`. 뺀 키는 아무 클립도 안 튼다(위 「시뮬은 바꾸는데 형태를 안 알리던 셋」, 2026-11-26 확인 — 이 줄을 처음 쓸 때는 「그대로 튼다」로 읽었다): 돌던 클립이 이어지는데, 내려앉으면 모드 재능 `parrot_stun`(`abnormalFlags` 0 STUNNED, `Stun.duration` 8초)의 기절로 `Enemy.States.StunState`가 `Stun`을 트므로, 8초 뒤에도 속박(缚地)·수면이 붙잡고 있으면 `Stun`이 그대로 이어진다(2026-12-07, 공식 클라에서 확인 — 프리팹 모드 `Stun`의 `_animatorHooker`·재능). 이제 형태 `Stun`의 대기·배치·걷기는 `Stun`, 공격·스킬은 없음(그 모드에 공격 능력 없음 — 이전에는 첫 모드의 `Idle_A`·`Move_A`). 기절이 끝나 쉬는 상태로 돌아갈 때 쉬는 클립이 지금 도는 반복 기절 클립과 같으면 다시 틀지 않고 잇는다(`render/spine.js _leaveStun`). 알려진 형태의 전환이라 `fxgame.js formSwitchOnly`가 내려앉고 뜰 때의 대체 이펙트(보라 `phase`)를 더 안 띄운다. fx 신호의 필드만 늘어 golden 그대로. 재발 방지: `test/render/enemy-mode-forms.test.js` 「吉兆飞鳞 grounded by a stun」·「held down by 缚地 past its 8 s stun」·「running after its first hit」 — `units.js`·`special.js`·`spine.js`를 각각 되돌리면 실패. [화면 미확인]
  - 내려앉고 뜰 때·달릴 때의 이펙트(2026-12-07, 공식 클라에서 확인): 재능 `Talents/StateController`의 패시브 버프 `parrot_fly`(템플릿 `parrot_a[fly]`)는 `ON_BUFF_DISABLE`(25)에 `CreateEffect` `enemy_parrot_land`를, `ON_BUFF_ENABLE`(24)에 — 처음(태어날 때)은 표식 버프 `parrot_a[takeoff_effect]`만 만들고 그 뒤부터 — `enemy_parrot_takeoff`(와 소리 `parrot_fly`)를 주인에게 한 번 띄운다. 추출이 패시브 버프 템플릿의 그 두 사건을 렌더 표 `buffEnable`·`buffDisable`(버프 키별, `enemy_bindings.py render_entry`)에 싣고, 시뮬이 그 순간의 fx `phase`(`grounded`·`float`)에 `buff: 'parrot_fly'`·`on`을 실어, `fxgame.js ebuffSwitch`가 그 이펙트를 틀고 대체 이펙트는 안 띄운다. 내려앉을 때의 소리 `parrot_land`는 `audio_data`에 없다(공식도 무음). 첫 피격의 달리기 `parrot_m0_t[speed_up]`의 `ON_TAKE_DAMAGE` → `parrot_m0_t[speed_up_core]`(`overrideEffectKey` `enemy_parrot_move_1`)는 시뮬 상태 `ab:parrotRun`이 `fxTag`로 그 버프를 가리켜 이펙트가 달리는 동안 붙는다(상태 사건이 늘어 golden `roster`·`act3-roster`·`standins`의 사건 수만 움직임). 같은 버프의 `ON_BUFF_START` `ModifyAnimatorHookerReplacePair`(`Move` → `Move_2_A`, 지금 모드 = `Fly`, 끝나면 `_isOverwrite`로 비움)는 형태로 그린다(2026-12-07): 키트가 달리기를 걸 때 형태 `Run`(fx `phase`), 그 상태가 끝나면 `null`을 알리고(내려앉으면 달리기가 떨어지고 형태 `Stun`이 덮음) `FORMS` `Run`이 걷기를 `Move_2_A`로 튼다(이전에는 달리는 동안에도 `Move_A`). 형태 신호만 늘어 전투 결과는 그대로(골든은 fx 개수만). 재발 방지: `test/render/parrot-fx.test.js`(실제 키트의 전투 → 시뮬 신호, 추출 바인딩의 렌더 — `special.js`·`fxgame.js`를 각각 되돌리면 실패). [화면 미확인]
- **가상적: 정체**(`enemy_9007_acelem`)의 시전: 막히면 기본 모드 `Combat`(`_animKey` `Parasitic`, 1.2초)을 시전하는 동안 형태 `cast`로 `Parasitic`을 틀고(끊기면 형태를 되돌림), 부착 때 모드 `Parasitic`의 `Anim`이 `Parasitic`을 한 번 더 튼 뒤 `Idle_2`(형태 `parasitic`). 이전에는 시전 중에는 `Idle`이고 부착 때 한 번만 틀었다.
  부착이 끝날 때(2026-12-13, 공식 클라에서 확인 — 버프 템플릿 `enemy_acelem[to_parasitic]` ON_BUFF_FINISH: `SwitchMode` 0(`_restartFSM`) 뒤 `TriggerAbility` `Reborn`; `AbstractAnimatedAbility.OnCastStart`가 `_animKey`를 처음부터 틀고(`Unit.PlayAnimation`은 쓰러지는 중에만 막음, 트랙 우선 없음), `Enemy.States.MoveState`는 `OnTick`에서 클립을 안 틀고 들어설 때(`OnEnter` → `PlayMoveAnim`)와 이동 속도·감속 속성이 바뀔 때(`Enemy.OnAttributeDirty` → `UpdateMoveAnimation`)만 `Move`를 다시 튼다 — 모드 전환의 상태 기계 재시작은 시전 앞이라, 막히지 않은 적은 `Combat` 상태에서도 그 자리에서 `Move`로 들어선 뒤 `Start`가 덮음): 걸으면서 `Reborn`의 `Start`(1초)를 한 번 틀고 `Move`. 시뮬은 형태 `detached`(조용한 `phase`)를 내고, `FORMS` `detached` = change `Start`, 기본 클립. 이전에는 형태 null로 바로 걷기 클립.
  그 `Start`가 끊기는 때(2026-12-14, 공식 클라에서 확인 — `Enemy.States.StunState.OnEnter`·`AbilityStandard.OnCastStart`·`OnStunnedChanged`·`OnFrozenChanged`·`OnCastEnd`·`EasyToStartAbility`·`AbstractAnimatedAbility.OnCastEnd`, 프리팹의 `Reborn`(`EmptyAnimatedAbility`)과 `BuffToOwner`, 템플릿 `to_parasitic`): `Start`는 상태 기계가 아니라 능력이 튼 클립이라, 그동안 상태 기계가 제 클립을 틀면 끊긴다 — 기절에 들어서면 `StunState`가 `Stun` 클립이 없는 이 모델의 애니메이터를 멈추고(`UnitAnimator.Stop` → 트랙 비움: 그 자리에서 멈춤), 빙결은 `FreezeState`가 멈추고, 부유는 `LevitateState`가 `Idle`을 틀며, 풀려 MOVE로 다시 들어서면 `Move`; 걷는 동안 이동 속도·감속 속성(6·36)이 바뀌면 `Enemy.OnAttributeDirty` → `MoveState.UpdateMoveAnimation`이 `Move`를 다시 튼다. 기절은 `Reborn` 시전을 끊지 않고(`OnStunnedChanged`·`OnFrozenChanged`는 풀릴 때 재생 속도만 다시 셈) 끝 사건 ON_CAST_END(3)는 `OnCastEnd`가 끝난 까닭과 상관없이 내므로 `acelem_reborn`의 끝 전환은 늘 1초 뒤에 온다 — 시뮬 `rebornEnd` 그대로. 부착이 끝날 때 이미 기절해 있으면 `TriggerAbility`(`_checkCanUseAblityFlag` 0)가 그래도 시전해 `Start`가 기절 위에서 끝까지 돈다. 이제 `FORMS` `detached`의 `castOver`로 `spine.js`가 이 change 클립을 새 기절·빙결·부유(`setBase`)와 걷는 중의 걷기 속도 변화(`setWalkScale` — 시뮬은 걷는 적에게만 속도를 보내므로 멈췄다 걷기 시작할 때의 첫 값은 변화로 안 침)에서 끊는다. 막혀서 COMBAT에 들어서는 때(`CombatState.OnEnter`의 `Idle` 뒤 `Combat` 시전)는 전부터 형태 `cast`가 끊었다. 이전에는 `Start`가 기절 중에도, 감속이 걸려도 끝까지 돌았다. 재발 방지: `test/render/enemy-mode-forms.test.js` 「its Start gives way to a stun」(`castOver`를 끄면 실패)·「stunned as the attachment ends」. [화면 미확인]
- **갑주 칼날·해머의 돌진 클립**(2026-12-17, 공식 클라에서 확인 — 프리팹 `enemy_9014_acstma`·`9015_acstmb`의 모드 `Skill`·`CommonAbilities/Launch_End`, 버프 템플릿 `acstma_s_1`·`acstmb_s_1`): 가상적: 주의 '칼날'·'방패'('갑주를 베는 검'·'갑주를 부수는 해머', 적)의 【掷剑】/【掷锤】 돌진(모드 `Skill`, sim.md 「刺胄之弹 도착 장판」 돌진 줄)은 시전 끝에 붙는 돌진 버프의 `ON_BUFF_START` 끝 노드 `TriggerAbility` `Launch_End`(`_castDirectly` 0, `_targetType` BUFF_OWNER — 정체의 `Reborn`과 같은 길: 상태 기계를 안 거치고 걸으면서 틂, 입력 대상이 자기라 돌지 않음)가 공용 능력 `Launch_End`(`EmptyAnimatedAbility`, `_animKey` Launch_End, `_timeMode` 1, 이펙트·소리 없음)의 클립 0.733초를 한 번 틀고, 그 뒤는 모드 `Skill`의 클립이다 — 그 모드의 훅은 `Die` → `Back_Begin`뿐이라 걷기는 `Move`(첫 모드·`Back_End`의 `Move` → `Idle_B`가 아님), 쓰러짐(【瘫痪】 끝 `InstantKill`)은 `Back_Begin`. 시뮬 `bosses.js kitBlade` 掷 `fire`가 돌진 fx `charge`(kind `bladeDive`)에 형태 `dive`를 싣고(`setForm` — 새 사건 없음), 렌더 `units.js FORMS` `dive` = change `Launch_End`(`castOver`: 기절·걷기 속도 변화가 끊음 — 정체 `detached`와 같은 꼴), 걷기 `Move`, 쓰러짐 `Back_Begin`; `fxgame.js FORM_MODES` `dive` → `Skill`(능력·이펙트 없는 모드). 전에는 돌진 내내 첫 모드의 `Idle_B`를 틀었다. 재발 방지: `test/render/enemy-mode-forms.test.js` 「its dive plays Launch_End once」(`FORMS` `dive`를 지우면 실패), `test/content/enemies_bosses.test.js` 「初始模式 invulnerable; 掷 blinks …」(형태를 안 실으면 실패). [화면 미확인]
- 근거: 모드별 능력·클립(적 바인딩 추출 `tools/assets/local-enemy-bindings.json`), 모드의 `_replaceAnimPairs`·능력 `_animKey`(공격 시간 조사의 프리팹 필드), 모델 클립은 `data/assets.json`. 첫 내려찍기 시간도 공식대로 `BlockedBoom`의 `Attack`(1.467초 중 0.7초 타격, 공격 시간에 맞춰 늘고 줆; 2026-11-14 — 이전: 시뮬이 M2 `B_Attack` 1.2초 중 0.467초로 재고 화면이 `Attack`의 타격 프레임을 그 시각에 맞춤): 키트가 그 휘두름의 클립을 `profile.swingClip`으로 엔진에 넘긴다(`ai.js attackClipOf`, sim.md 「적 스킬 = 일반 공격 차례」). 수둔 닌자의 다음 회전은 돌아온 뒤 쿨 60초 전체(sim.md 같은 절 「모드가 꺼진 스킬의 쿨」).
- 시험 `test/render/enemy-mode-forms.test.js`(실제 키트의 사건을 실제 `UnitView`에: 막힘·첫 내려찍기·맨손, 침묵, 회전 시작·회전·失衡으로 끝) — `units.js`·`special.js`를 각각 되돌리면 셋 다 실패. 같은 꼴 아홉과 정체 시전 12건도 같은 파일(수정 전 코드에서 모두 실패). [화면 미확인]

## 적 스킬의 한 클립 (2026-12-10, 공식 클라에서 확인)

채널(`ThreePartChannelingAnimation`)이 아닌 적 스킬은 그 능력(`AbstractAnimatedAbility`)의 클립 하나를 시전 시작부터 튼다 — `UpdatePlaybackSpeed`가 클립을 시전 길이(클립 × clamp(공격 시간 ÷ 클립, 0.1, `_maxAnimScale`))에 맞춘다(sim.md 「적 스킬 = 일반 공격 차례」 시전 길이). 렌더 `units.js onEnemySkill`은 시뮬의 fx `enemySkill`에서 데이터 `skillCast.*`의 그 기록(묶음 능력이면 첫 자식, `clipRec`)의 `clip`을 `SpineActor.chant`로 한 번, 시전의 `len`(`castView`, 묶음 자식이면 `clipLen`, 없으면 클립 길이)에 맞춘 속도로 튼다 — 그동안 공격은 공격 클립을 다시 틀지 않고 기절·쓰러짐·`enemySkillEnd`가 끊는다. 전에는 손 표 `ESKILL_CLIPS`의 넷(포트브레이커 `SkyProjectile`, 살카즈 후예 처벌자·징벌자 `StunAttack`, 복핵의 해류사자 `1`)만 틀고 나머지 적은 시전 동안 서 있었다(손 표 지움).
- 전수(2026-12-10, 큰 확인 — 관리자 승인 2026-12-09): 데이터의 채널 아닌 한 클립 스킬 140개 중 시뮬이 능력을 만드는 것 74개, 그중 시험 마당(막는 벽 넷, 60초)에서 시전한 것 52개와 키트가 직접 내는 것 4개를 사건 차례로 보았다 — 시전 동안 그 적의 휘두름·타격·형태 사건이 겹치는 것은 셋: 포트브레이커(미사일 `atk`, 클립 안이라 그대로), 액젓 추천자 `BlockedBoom`(키트가 `swing` 1을 실음: 그 휘두름이 `FORMS` M2boom의 `Attack`으로 그리므로 렌더가 안 틂), “碎铳之簧”(총을 부수는 리드 `enemy_9019_actrpb`·`enemy_9020_actrpc`) 스킬 `1`(그때 키트가 일반 휘두름의 타격에 얹어 예외 목록 `ESKILL_SWUNG`으로 뺐다 — 같은 날 엔진의 공격 칸 시전으로 옮겨 제 클립 `Skill_b`·`Skill_c`를 틀고 목록을 지움, sim.md 「“碎铳之簧” 저지·조준·스킬·피해 전달」). 형태가 바뀌는 시전(`enemy_1040_bombd` `Boomb`의 `bombed`, 가상적: 기계 `SommonSquad`의 `WithArmor`)은 전환 클립이 없어 `setForm`이 `chant`를 끊지 않는다.
- 능력이 없는 한 클립 스킬의 분류(2026-12-10, 공식 클라에서 확인 — 프리팹 `Skills/<이름>`의 능력 클래스·트리거·`_animKey`와 데이터 `skills`): 140개 중 키트가 그 이름의 능력을 안 만드는 64개를 모두 나눴다(2026-12-13 SP 스킬 아홉과 가상적: 군생 `Critical`을, 이어 아래 `OPEN`의 아홉을 시전하게 해 45개). 키트가 fx `enemySkill`을 직접 내는 것 10(`enemy-not-cast.test.js` `KIT_CAST` — 2026-12-13부터 맹약 소환물 「한 악부」 `Sk1`: 우리 편 걷는 유닛이라 적 능력이 아니라 걷는 아군의 공격 차례(`attackTurn`)로 시전하고, 렌더 `onEnemySkill`이 걷는 아군(`enemyModel`)의 것도 튼다 — 「不眠雪山」 `PowerAttack`은 제 휘두름이 그리므로 `swing` 1), 시뮬이 적 스킬로 시전하지 않는 것(`test/content/enemy-not-cast-list.js` `NOT_CAST`) — 키트가 일반 공격으로 치는데 스킬의 클립·길이·타격이 그 공격의 것과 같아 휘두름이 그리는 것(악단 탱크 `pollutedrangedatk` 등 7 — 분쇄돌격병·선원 `stuncombat` 넷은 2026-12-13부터 시전, sim.md 「적 스킬 = 일반 공격 차례」 공격으로 차는 SP 스킬), 키트가 바꾸는 형태의 전환 클립(units.js FORMS `change`)이 스킬의 클립인 것(양배추 씨앗 `onfire`, 불씨 셋의 `bornanim` 등 13), 이 모드에서 안 쓰는 것(악단의 激昂 모드 스킬, 가교 일꾼 다리, 머드락 `occupy`(sim.md 「머드락(적) 공격 스택」) 등 15 — '거대하고 못생긴 것' `cuttree`의 `TileSelector`는 `ONLY_CERTAIN_TILE_KEY`라 `trap_015_tree`·`tile_wooden_wall` 칸만 고르고 이 모드엔 둘 다 없어 트리거가 안 켜짐) —, 아직 시전하지 않는 것(`OPEN`) — 2026-12-13에 남은 아홉(시전 없이 효과만 내던 성당 검사 `ForeverEnhance`·가상적: 지느러미 둘 `ShieldGen`·알리스테어, 제국의 여광 `store`·`storeA`, 갑주 셋의 등장 시전)을 시전하게 해 지금은 없다(sim.md 「적 스킬 = 일반 공격 차례」 재능이 강제로 시전하는 스킬·등장 시전; 그 전 공격 칸 스킬 일곱 — 숙청소대·집착의 넝쿨·미오·제셀톤 윌리엄스 둘·가상적: 군생 `Critical`·「한 악부」 `Sk1` — 도 2026-12-13부터 시전). 시험이 데이터의 모든 한 클립 기록을 이 넷 중 하나로 요구한다.
  - 불씨의 쓰러짐과 시작(더블린 불꽃 전사 둘·불꽃 가디언, 2026-12-10, 공식 클라에서 확인 — `Enemy.States.RebornState._PlayAnimation`·키 표·`Prop` 훅): 재생 상태는 키 `Reborn`을 재생 시간에 맞춰(클립 ÷ 시간) 튼다. 전사 모드의 키 표는 `Reborn` → `Die`라 먼저 `Die` 1초, 이어 `Prop`의 `BornAnim` `Start` 1초, 끝의 둘째 재생은 `Prop` 훅이 `Reborn` → `Revive`(불꽃 가디언은 1.2초 클립을 1초에). units.js `EMBER` `fallen`(`Die`, 끝 프레임을 붙듦) → `husk`(`change: 'Start'`, `end: 'Revive'`, `endLen` 1). 시험 `test/render/forms.test.js`, `test/render/form-switch-fx.test.js`. [화면 미확인]
- 묶음의 한 클립(2026-12-10, 공식 클라에서 확인 — `AbilitySequenceGroup._MoveToNextActiveAbility`, sim.md 「적 스킬 = 일반 공격 차례」 시전 길이): 시퀀스(`seq`)는 자식을 차례로 시전하므로 한 클립 기록이 뒤 자식이면 그 클립은 앞 자식들의 시전 길이(`castLength`)가 지난 뒤 시작하고, 그 기록 자신의 시전 길이에 맞춘 속도로 돈다. 시뮬 `content/enemies/helpers.js castClip`이 그 때와 길이를 재고(렌더 `clipRec`과 같은 기록 — 깊이 우선 첫 한 클립 기록) `castView`가 fx `enemySkill`에 `clipAt`(0보다 클 때)·`clipLen`(자식의 것일 때)으로 싣고, `onEnemySkill`이 `SpineActor.chant`의 `delay`로 늦춰 튼다 — 그동안 모드는 `chant`(공격은 기다림)이고 모델은 돌던 클립을 잇는다(2026-12-13, 공식 클라에서 확인 — `Enemy.States.AttackState.OnEnter`는 `AttackWrapper.Cast` 뒤 `Unit.OnStartAttack`(핫픽스 없으면 빈 함수)만, `AttackWrapper.Cast`·`EnemySkill.CastToTarget`·`AbilitySequenceGroup.CastToTarget`·`Enemy.OnBeforeAttack`과 `MoveState.OnExit`·`AttackState.OnTick`은 클립을 안 틀고, 앞 자식 `ActiveBuffAbility`는 `OnCastStart`를 덮지 않아 `EasyToStartAbility.OnCastStart` → `AbilityStandard.OnCastStart`(능력의 재생 속도 값만 잼)라 클립이 없음; 두 스킬의 앞 자식 노드에는 다른 컴포넌트가 없고 그 버프 `uareap_s[assign_addition_cnt]`·`enemy_acfort[reset_ammo]`는 칠판·SP 노드뿐). 두 시즌에 둘: 포트브레이커(`enemy_10123_uareap`) `SkyProjectile`의 `F_Skill`, 가상적: 흑운(`enemy_9009_acfort`) `FireWeapon`의 `Skill_2` — 둘 다 앞 자식이 버프(2틱, 0.067초). 전에는 시전 시작에 틀었고, 자식의 클립은 클립 1배로 돌았다(흑운의 `Skill_2`는 `_timeMode` 0이라 공격 간격이 2초보다 짧으면 빨라야 함). 투사체가 끝나야 다음 자식이 시작하는 시퀀스(`proj`)는 때를 몰라 늦추지 않는다(두 시즌에 그런 한 클립 기록 없음). 재발 방지: `test/render/eskill-clip.test.js` 「the sim times the one clip the view plays」(두 시즌 모든 기록에서 `castClip`과 `clipRec`이 같은 기록)·「破城者 (real kit)」(늦춤을 되돌리면 실패).
- 모드 훅(2026-12-10, 공식 클라에서 확인 — `UnitAnimator.GetAnimationTime`·재생은 지금 모드의 훅 `Unit.get_animatorHooker`를 먼저 지난다): 스킬의 키도 시전하는 모드의 훅(`_replaceAnimPairs`·`_excludeAnimKeys`)을 지나 키 표로 간다. 추출 `tools/local-extract/attack_timing.py hooked_skill`이 모드 오브젝트 밑의 스킬은 그 모드의 훅으로 `anim`을 바꾸고, 모드 밖의 스킬(모든 모드에서 시전)은 첫 모드의 것을 `anim`·`clip`으로, 다른 모드가 다른 클립을 틀면 `modeClips` {모드 이름: 클립, `''` = 안 틂}로 싣는다; 빌드 `enemySkillCast`가 그대로 넘기고, `onEnemySkill`은 형태 이름이 그 모드 이름일 때 그 클립을 튼다(손 표 `FORMS` `eskill`은 지움). 두 시즌에 하나: 가상적: 기계(`enemy_9029_acfnc`·`_2`) `WithArmor`의 `SommonSquad` `Skill_1` → `B_Skill_1`(첫 모드 `A_Skill_1`) — 전수(두 클라의 모든 적 × 모드 훅 × 스킬 키): 그 밖에 훅이 스킬 키를 건드리는 것은 '갑주를 베는 검'(`enemy_9014_acstma`) `Back_End`의 `_excludeAnimKeys` `Born`뿐인데 그 스킬 `2`는 `Default` 모드 밑이라 `Back_End`에서 시전되지 않는다. 시뮬은 모드와 상관없이 첫 클립의 길이·타격으로 재므로, 모드 클립의 길이나 타격이 다르면 빌드가 멈춘다(`B_Skill_1`은 `A_Skill_1`과 같은 3.467초·2초). 채널 키를 훅이 건드리거나 제 모드의 훅이 키를 빼는 스킬은 추출이 멈춘다(없음). 재발 방지: 원인 제거 — 추출이 모드 훅을 읽음(`test/render/eskill-clip.test.js` 「假想敌：械 in WithArmor」).
- 아래·위 방향 클립(2026-12-16, 공식 클라에서 확인 — `AbstractAnimatedAbility.GetAnimKey`: `_faceToTarget`이면 몸의 방향이 아래면 `_downAnimKey`, 위면 `_upAnimKey`): 데이터 `skillCast.*`의 `down`·`up`('속사 경량·파워 석궁병' `CrossAttack`, '마테오의 근위병' `CrossBomb`, '거대하고 못생긴 것' `CutTree`)이 있으면 `onEnemySkill`이 시전 시작의 돌기 뒤 `moveWay`가 DOWN·UP일 때 그 클립을, 아니면 `clip`을 튼다(`modeClips`가 있으면 그것이 먼저). 시뮬 탄의 총구(`helpers.js fixedShotFrom`)가 같은 방향으로 고른다. 시험 `test/render/eskill-clip.test.js`.
- 좌우 돌기: 그 기록의 `face`(빌드 `enemySkillCast`의 `abilityFace`, 이제 채널 아닌 클립 기록에도 — 0이면 안 돎: 툼스톤 `enemy_2008_flking`·머드락 `enemy_1511_mdrock` `RefreshShield` 등)가 1(기본)이면 시전 시작에 `aim`(fx의 `face ?? tgt`) 쪽으로 `enemyTurnToward`. 포트브레이커·살카즈 후예 처벌자의 키트는 이제 `{ faceTo }`를, 복핵의 해류사자 키트는 `face`(먹을 갑각)를 싣는다. 2026-12-10: W(`enemy_1504_cqbw`) `C4`·'래트킹'(`enemy_1509_mousek`) `Mark`(첫 자식 `MaxHpAsc`의 대상, 최대 HP가 가장 낮은 유닛)·쇠퇴한 기사(`enemy_1513_dekght_2`) `TripleAttack`·'어벤져'(`enemy_1539_reid`) `Rush`(트리거 `_postFilter` 11, 가장 가까운 대상 — 돌진은 그대로 주문 때라 `faceTo` 훅으로, 늑대 군주 `FearCage`와 같음)·길을 잃은 거대 석상(`enemy_2003_rockman`) `StunAttack`도 그 능력의 입력 대상(트리거 선택자의 첫째)을 `{ faceTo }`로 싣는다. 입력 대상은 `EnemySkill`의 `_trigger`가 고른 첫째, `_trigger`가 없으면 일반 공격 트리거의 대상이다(2026-12-10, 공식 클라에서 확인 — `Enemy.AttackWrapper.SearchTarget`이 고른 스킬의 트리거, 없으면 `mainTrigger`의 대상을 `m_curTarget`으로). 같은 날 폭탄새 `Boomb`·'즈자이' `CrossAttack`·데겐블레허 `CircleAttack`·루시안, '블러드 다이아몬드'와 불길한 환영 `Aoe`(HATRED_DES 첫째)·'갑주를 베는 검'·'갑주를 부수는 해머' `1`(전장 HATRED_DES 첫 오퍼레이터, `faceTo` 훅)·잔당 악단 호르니스트 `attackTwoTarget`·블레이드헬멧 견습 기사단원과 '좌완의 기사' 타이터스 토폴라 `AtkDesWeaken`·고정밀 런디니움 방위군 자주포 `Cannon`·가상적: 지느러미 `Discharge`·가상적: 기계(隐秘核心) `LaunchArmor`(자기 충격지계, `faceTo` 훅)·`_trigger` 없는 살비엔토 주교 퀸투스 `Rockfall`·`Tidewater`(일반 공격의 첫째 — 방어력이 가장 높은 유닛)·알리스테어, 제국의 여광 `equip`(이미 고르는 입력 대상)도 싣는다. 나머지 다섯(2026-12-10): 가상적: 갑주(`enemy_9013_acstmk`·`_2`) `1`·`2`는 `_trigger`가 없어 일반 공격 트리거(`_postFilter` 14)가 공격 차례에 무작위로 고른 하나 — 키트가 시전 시작에 그 뽑기를 하나 더 한다(`faceTo` 훅; 전투 golden이 움직임: fields boss_1·boss_8, matches coop4-ABYSS-7·coop2-NORMAL-8-serverrun, act3-matches solo-ABYSS-2·solo-HARD-9-boosted); 가상적: 고치(`enemy_9035_acspider`·`_2`) `Net`은 트리거의 `ParallelGroupSelector`(필드마다 무작위, 필드 순서)의 첫째 — 그물 대상은 공식도 주문 직전에 다시 뽑으므로(`_selectTargetSource` INPUT_TARGET·`_selectTargetTiming` BEFORE_SPELL_START: `AbilityStandard.UpdateTargets`가 선택자를 다시 돌림, 공식 클라에서 확인) 키트의 주문 때 뽑기는 그대로, 시전 시작에 한 번 더 뽑아 첫째를 알린다; 가상적: 현(`enemy_9022_acdumm`) `1`은 자기 편 `AdvancedSelectorWithEnemyOptions`가 남기는 데이터 키 `enemy_9023_acdums`(`_filterEnemyKeyMode` Include)·모드 번호 `_enemyMode` 0(`_filterByEnemiesMode`는 모드로 거르기 켬 — `OnPostFilter`가 `currentModeIndex`를 견줌, 공식 클라에서 확인) 곧 금빛 메아리 중 HATRED_DES 첫째; '제국의 갑옷'(`enemy_10027_vtsk`) `MultiCombat`(COMBAT 가족)은 막은 유닛(`Enemy.CombatWrapper.StartCombat`이 `get_blocker`에게 `_DoCast` → `EnemySkill.CastToTarget`, 공식 클라에서 확인); 쥐서우(`enemy_2124_dyjsfg`) `CombatAoe`는 자신 — `enemy_dyjsfg_t[trigger_aoe]`의 `TriggerEnemySkill`이 `_targetType` BUFF_SOURCE로 시전하고 그 버프의 출처는 주인(`ToggleablePassiveBuffAbility.AddPassiveBuffs`, 공식 클라에서 확인)이라 안 돈다. 대상을 안 알리는 키트는 돌지 않는다: 입력 대상이 없거나 자신인 것(`AlwaysTrigger`·자기 선택자 — 시험의 `NO_FACE`). 시험: `test/content/enemy-cast-target.test.js` 한 클립 전수(마당 60초, `NO_FACE` 예외)·`FACES`(채널). 얼굴 3(정면: 충격지계 `Launch`, `enemy_1509_mousek` `Mark` 둘째)은 렌더가 안 읽음.
- 시험: `test/render/eskill-clip.test.js`(데이터의 한 클립·`len` 속도·`face` 0·`swing`·“碎铳之簧” `1`의 제 클립·`WithArmor`의 `modeClips` `B_Skill_1`·실제 키트의 `face`), `test/render/act3-shell-fx.test.js`. [화면 미확인]
- 재발 방지: `test/render/eskill-clip.test.js`

## 적 공격 클립은 키 표로 (2026-11-14, 공식 클라에서 확인)

적 능력의 `_animKey`는 키이고, 적 프리팹 뿌리 유닛 `_animator`의 `_animations` 표가 그것을 모델 클립 이름으로 바꾼다(sim.md 「일반 공격 타이밍」 「적 클립의 키 표」 — 시뮬은 이 클립으로 휘두름을 잰다). 화면의 적 모델 역할은 클립 이름으로 짐작했다(`tools/assets/anim-roles.mjs`). 그래서 두 시즌의 적 모델 302개 중 14종이 시뮬과 다른 클립을 틀었고, 막힘 공격(`_combat`)의 클립은 어느 적도 따로 틀지 않았다.
- 이제 `tools/fetch-assets.mjs`가 매니페스트를 만들 때 `data/enemies.json`(두 시즌)의 `attackAnim.clip`·`attackAnim.combat.clip`을 그 적의 자기 모델(대역이 아닌 웹 모델, 로컬 공식 모델)에 얹는다(`tools/assets/spine.mjs overlayEnemyAttackKeys` → `anim-overrides.mjs putEnemyAttackKeys`). 주 클립이 다르면 공격 역할의 루프를 바꾸고 짐작의 시작·끝·대체 표시(`via`)는 버린다. 막힘 클립이 다르면 역할의 `combat`에 넣는다. 골격에 없는 클립은 얹지 않는다. 데이터의 클립 이름은 이 역할에 기대지 않으므로(골격에 그 클립이 없을 때만 렌더 역할로 대신함) 순서를 바꿔 다시 만들어도 같다.
- 막힘 공격: 시뮬의 적 `swing`이 막힘 능력(`atkCombat`)으로 휘두를 때 아군처럼 7번째 칸에 1을 싣고(`ai.js enemyAttack`), 화면은 역할의 `combat` 클립을 튼다(`render/spine.js _swingClip`). 적이 나온 틱에 시작한 첫 휘두름은 막힘이 잡히기 전이라 공격 능력 것이다(시뮬도 그렇게 잰다).
- 바뀐 것: 빅 밥 `Attack` → `Attack2`(1.9초 휘두름에 1초 클립을 틀었다), 신생 혈족(근접) `Attack` → `Combat`, 폭주 식인꽃 `Attack_Begin`(짐작은 `Attack_Begin`+`Attack_Die`+`Attack_End`로 휘두를 때마다 쓰러지는 클립을 틀었다), 원거리·막힘이 다른 셋 — 살카즈 본가드 고문관 `Attack_2`/막힘 `Attack`, '거대하고 못생긴 것' `Attack_2`/`Attack_1`, '제국의 갑옷' `Attack_B`/`Attack_A` —, 막힘 클립만 다른 여덟 — 살카즈 부패의 전차 둘 `Attack2`, 스컬슈레더 `Combat_NoPre`, '버림받은 자' `Attack_2`, '툼스톤' `Attack_3`, '데몬의 칼날' `Combat`, 패스파인더 스나이퍼 `Attack_2`, 포트브레이커 `F_Combat`.
- **'단현지음'/'열관지음'**(`enemy_9023_acdums`)의 어두운 형태: 프리팹 모드 `Depression`의 훅이 `Idle`·`Move`·`Die` → `Idle_2`·`Move_2`·`Die_2`, `Combat`의 `_animKey` `Attack_2`, 키 표가 이것을 `Idle_B`·`Move_B`·`Die_B`·`Attack_B`로 튼다. 키트 `bosses.js setEchoForm`이 이미 내던 `phase` fx에 형태 `Depression`(금빛이면 `null`)을 실어 `render/units.js FORMS`의 그 세트로 바뀐다. 이전에는 어두운 형태에서도 `*_A`를 틀었다. 표의 `A-B`(0.033초)를 트는 노드는 읽지 않았고 틀지 않는다. 시뮬의 모드 전환(`enemyMode`)은 아직 안 하지만 두 모드의 공격 클립은 길이·타격(1초·0.2초)이 같다(묶음 sim-D 「모드 클립 ②」 줄).
- **대기·걷기·쓰러짐**(2026-12-07, 공식 클라에서 확인 — 프리팹 첫 모드의 `_animatorHooker`·키 표): 적 상태가 트는 키 `Idle`·`Move`(`Enemy.PlayMoveAnim`)·`Die`도 첫 모드 훅을 지나 키 표가 클립으로 바꾼다. 매니페스트의 이 세 역할은 이름 짐작(`anim-roles.mjs`)이었다. 이제 `tools/local-extract/attack_timing.py base_roles`가 첫 모드의 세 키를 행의 `roles` {idle, move, die}에 적고(훅은 `UnitMode._animatorHooker`가 가리키는 것 — `mode_hooker`, 모드 오브젝트에 그냥 붙은 훅은 안 읽음; 이 고침 전 `mode_renamer`는 모드 오브젝트 위의 훅을 읽었는데 공격·사망 기록은 바뀌지 않았다), `spine.mjs loadEnemyAttackClips`가 적 기록의 `spine`(프리팹 키) 행에서 읽어 `putEnemyAttackKeys`가 역할을 바꾼다(골격에 없는 클립은 두고, 대체 배치가 대기였으면 대기를 따름). 바뀐 것 10모델: 스컬슈레더 걷기 `Move_01` → `Move_02`, '갑주를 베는 검'·'갑주를 부수는 해머'(`enemy_9014_acstma`·`9015_acstmb`) 걷기 `Move` → `Idle_B`(첫 모드 훅 `Move` → `Idle_B`), 제셀톤 윌리엄스(`enemy_1516_jakill`) 쓰러짐 `C1_Die` → `C2_Die`(`C1_Die`는 `Reborn` 키), 가상적: 재생(`enemy_9010_acpupp`) 쓰러짐 `A_Die` → `B_Die`(`A_Die`는 `Reborn` 키 — 일어선 뒤 쓰러져도 `B_Die`), 자로, '늑대 군주' 쓰러짐 `B_Die` → `A_revive_1`(첫 모드의 `Die`; 부활하는 첫 쓰러짐은 `FORMS` 전환이 그림), `enemy_1111_ucommd_2` 대기 `Default` → `Idile`(골격의 철자), 걷기 역할이 없던 셋(살비엔토 주교 퀸투스·알리스테어, 제국의 여광·'사미의 의지') 걷기 `Idle`. 형태(`FORMS`)는 자기 모드의 클립을 손으로 적은 세트라 그대로 덮는다. 키 표에 없는 키(`''`: 공식은 아무것도 안 틂): 쓰러짐은 역할 `die`를 `''`로 둔다(2026-12-10, 아래 「적의 쓰러짐」 — 이름 짐작 `Die_A` 등을 지움; `enemy_10001_trslim` 첫 모드 `Die` → `Die_A`가 표에 없음 등 4건), 걷기 2건(가상적: 기계 둘, 걷지 않음)은 짐작을 둔다. 공격 능력이 없어 행이 없던 적 21종(2026-12-10, sim.md 「일반 공격 타이밍」 「적 클립의 키 표」)도 `roles`를 실었다: 미장착 칼날·방호 조끼·충격식 아츠 유닛(`enemy_10028_vtswd`·`10029_vtshld`·`10030_vtwand`)은 키 표가 `Move`·`Die`를 둘 다 `Idle`로 틀어(골격은 `Default`·`Idle`뿐) 걷기·쓰러짐 역할이 없던 데서 `Idle`이 되고, “모의 보물”(`enemy_9038_achest`) 걷기 `Idle`. 문진 무리 13(`enemy_1196_msfyin` … `enemy_1210_msfden_2`)은 홍목 문진처럼 `Die`가 표에 없어(`''`) 쓰러짐 역할이 `''`, 블러드 앰버(`enemy_1367_dseed`)는 `Move`가 표에 없어(걷지 않음) 짐작을 둔다.
- **무작위 저지 공격**(2026-12-29, 공식 클라에서 확인 — 프리팹): '툼스톤'(두 모드 다 `Attack_3`·`Attack_2`)과 테스트용 기동 장갑(`Attack_A`·`Attack_B`)의 `_combat`은 `AbilityRandomGroup`(`_selectMethod` 0, `_diffFromLastOneIfNotFirst` 0)이라 휘두를 때마다 두 자식 중 하나를 무작위로 시전한다. 전에는 첫째 클립만 틀었다. `attack_timing.py random_turns`가 `alts`·`pick`을 적고, `build-data.mjs enemyAttackAnim`이 `attackAnim`에, `putEnemyAttackKeys`가 역할에 싣고, `spine.js _nextAlt`가 고른다(오퍼레이터의 「Spine 클립 커버리지」 B와 같은 길). 두 클립의 길이·타격 프레임이 같아 전투 박자는 그대로다. 다르면 시뮬이 골라야 하므로 `build-data`가 멈추고, 자식이 클립 말고도 다르거나 고르는 법이 다르면 추출기가 멈춘다. 재발 방지: 원인 제거 — 묶음을 추출기가 읽음, 화면은 `test/render/enemy-attack-clip-keys.test.js` 「random group」. [화면 미확인]
- 대조 밖: 이름이 프리팹 모드와 다른 형태(죄수의 `warning`·`liberty` 등)의 공격 클립은 시험이 모드와 짝을 모른다 — 모드 이름 형태만 본다. '즈자이' `ShieldBurst`의 시작 키 `Skill_02`가 표에 없는 것은 채널 클립 줄(sim.md 같은 절)에 그대로 둔다.
- 재발 방지: `test/render/enemy-attack-clip-keys.test.js`(두 시즌 모든 적 × 자기 모델의 공격·막힘 클립, 첫 모드의 대기·걷기·쓰러짐, 모드 이름 형태, 막힌 스컬슈레더의 `swing`, '단현지음' 형태) — 옛 `data/assets.json`·`ai.js`·`units.js`로 되돌리면 각각 실패. [화면 미확인]
### 스킬 끝 채널의 루프 (2026-11-16, 공식 클라에서 확인)

- 글래디아 S3 `skchr_glady_3/FinalAttack`: 끝 묶음의 채널(`ThreePartChannelingAnimation`)이 `_waitForAttachFinishEvent`이면 루프 클립을 `m_loopTime`이 아니라 주인의 공격 끝 사건(엔티티 사건 ON_ATTACK_FINISH)까지 튼다(`DoPlayAnimation`: 시작 클립 → 사건까지 최대 360초 → 끝 클립 → `_fireAnimEndEvent`면 애니 끝 사건). 같은 오브젝트의 `RangedAttack`이 `_waitForProjectileInvalid`·`_fireAttackFinishWhenProjectileInvalid`이면 그 사건은 투사체가 끝날 때 난다(`OnWaitForPostDelay`). 글래디아: `Skill_3_Begin`의 `OnAttack`(0.367초)에 捕网 `projectile_chr_glady_s3_3`(LIMITED 수명 1.3초 = `_firstPartTime` 0.3 + `_secondPartTime` 1, `_stopAfterSecondPulledBack`)을 던지므로 끝까지 당기면 `Skill_3_Loop`는 0.633초부터 약 1.8초까지, 그 뒤 `Skill_3_End`. 전에는 루프를 클립 길이 1.333초 틀어 끝 동작이 0.3초 늦었다.
  - 추출·생성: `anim_keys.py`가 채널에 `wait`, 그 옆 `RangedAttack`의 투사체를 `fin { proj, life }`(수명은 투사체 프리팹의 `_lifeTime`, `enemy_projectiles.projectiles`)로 적고, `anim-keys.mjs keyRoles`가 이름이 끝 능력(`FinalAttack`·`…End…`)인 채널을 스킬 역할 `end` 세 클립 + `endProj`(초)로 만든다. 손 표 `SKILL_CLIP_OVERRIDES` 글래디아 줄의 `end`는 지움(`end`를 안 적은 줄은 키의 `end`·`endProj`를 그대로 둠). 기다리는데 투사체 수명을 모르면 추출도 생성도 멈춘다. 채널은 끝 능력만 이렇게 읽는다 — 같은 `wait`인 다른 채널(글래디아 S1·S2, 울피아누스 S1, 클리프하트 S1·S2, Miss.Christine S2, 르무엔 조준)은 스킬·신호 사건이 루프를 끝내므로 그대로.
  - **루프의 끝은 시뮬이 알린다**(2026-12-11): 捕网은 적마다 다르게 끝나므로(못 움직이는 적, 일찍 멈춤, 침묵) `['endScale', id, k, 남은 시간]`(`server/sim/linkcast.js`)이 올 때 `spine.js setEndScale`이 루프를 끝내고 끝 클립을 튼다. 시작 클립이 아직 돌면 그 뒤에 루프 없이 끝 클립. k가 0이면(기절 등으로 시전이 끊김) 세 클립을 버린다. `endProj` + 0.5초는 사건이 안 왔을 때의 상한. 끝 클립 하나짜리 스킬(네크라스 S2 `Skill_2_End`)에는 같은 사건이 스킬 끄기 바로 뒤에 와 남은 시간에 끊기만 한다. 전에는 늘 `OnAttack` + `endProj`까지.
  - 능력은 투사체가 끝난 뒤 애니 끝 사건을 max(남은 시간, `_minPostDelayWhenProjectileInvalid` 1초)만 기다리고(`sim.md` 「즉발 스킬의 시전」), 끝나면 `IdleState.OnEnter`가 바로 `Idle`을 튼다(2026-12-11, 공식 클라에서 확인) — 끝 클립(1.167초)은 1초에 끊긴다(「남은 시간」). 전에는 다음 공격이 끊을 때까지 틀었다.
  - 공격 속도(2026-12-04, 공식 클라에서 확인): 공격 시간이 1.8초(시작 + 끝 클립)보다 짧으면 채널의 `UpdatePlaybackSpeed`가 시작·끝 클립을 배율 k = 공격 시간 ÷ 1.8로 맞춰 1/k 배로 튼다(`_timeMode` 0, 루프는 1배; 시뮬 쪽과 능력 길이는 `sim.md` 「글래디아 S3 끝 `FinalAttack`」). 시뮬이 k를 스킬 끄기 사건의 4번째 칸에 싣고(`['skill', id, 0, k]`, k < 1일 때만), `app.js skillEvent` → `UnitView.setSkill` → `SpineActor.setSkill(false, null, k)`가 받아 `_skillEnd`가 시작·끝 클립을 1/k 배·k배 길이로, 루프는 1배로 튼다. 스냅숏 깃발이 사건보다 먼저 스킬을 끄면 1배로 튼다(사건은 같은 프레임의 스냅숏보다 먼저 처리됨). 채널 도중 공속이 바뀌면 끝 클립만 捕网이 사라질 때의 배율 k′로 돈다(2026-12-06, `sim.md` 「글래디아 S3 끝 `FinalAttack`」): 위 `endScale`의 k′(`test/render/close-channel-scale.test.js`). 재발 방지: `test/render/anim-keys.test.js` 「a closing channel …」(생성기 멈춤 포함), `test/sim/attack-clip-view.test.js` 「歌蕾蒂娅 S3 …」(배율 0.5의 시작·끝 클립 속도와 루프 길이 포함). [화면 미확인]

## 적의 쓰러짐 (2026-12-10, 공식 클라에서 확인)

적이 죽으면 공식 `Enemy.States.DeadState.OnEnter`가 `GetAnimationTime("Die")`로 클립을 찾는다(키는 지금 모드의 훅과 키 표를 지남 — 「적 공격 클립은 키 표로」). 찾으면 `PlayAnimation("Die", 처음부터, 속도)`: 프리팹 뿌리 유닛의 `_useSpecificDeadAnim`이면 속도 1이고 회수 지연(`m_delayToRecycle`)이 그 클립 길이가 되며(데이터 `recycle`, 시뮬 `battle/deploy.js recycleDelay`), 아니면 속도 = 클립 ÷ 회수 지연(엔진 기본 1초)이라 클립이 1초에 맞춰 돈다. 못 찾으면(키 표에 `Die`가 없음) 아무 클립도 요청하지 않는다 — 돌던 클립이 그대로 돈다(`MoveState.OnExit`·`SingleSpineAnimator.OnFinish`는 트랙을 건드리지 않음). 이어 `_PlayAnimation`이 사망 이펙트를 내고, `_useSpecificDeadAnim`이 아니면 DOTween 시퀀스를 회수 지연에 걸쳐 셋으로 돈다: 기다림 → 색 × 1→0(검게) → 알파 1→0. 플래그가 있으면 이 시퀀스가 없어 회수될 때 그대로 사라진다. 두 시즌에 플래그가 있는 적은 20종(W·'래트킹'·머드락 …, 모두 `Die`가 있음).
- 렌더: `render/units.js UnitView._deadLook`이 적(쓰러져 기다리지 않는 유닛)의 죽음을 이 꼴로 둔다 — 플래그(데이터 `recycle`)면 `Die`를 1배로 `recycle`초, 아니면 `SpineActor.die`의 `fit`으로 `Die`를 1초에 맞추고 장치와 같은 색 시퀀스(`deviceDeath`: 셋째마다, ease는 [추정·엔진] OutQuad)를 틴트·알파에 얹는다. 클립이 없으면(매니페스트 역할 `die` `''` — `anim-overrides.mjs putEnemyAttackKeys`가 키 표 행 `roles.die` `''`에서 넣음, 이름 짐작으로 `Die`를 찾지도 않음) 돌던 클립(대기·걷기)이 그대로 돈다. 전에는 모든 적이 `Die`를 끝까지 1배로 틀고(최대 8초) 0.55초 흐려졌으며, `Die`가 없으면 대기 첫 자세로 멈췄다(간이 사육 원석충·변형의 베이스 α·가상적: 경막은 이름 짐작 `Die_A`·`B_Die`·`A_Die`를 틀었다). 소환물은 다음 절; 오퍼레이터·판 기물·강제 퇴장·누출은 그대로(클립 뒤 `DIE_FADE_TAIL`).
- 비행: 죽은 적은 회수될 때까지 떠 있다(2026-12-10, 공식 클라에서 확인): 적 몸의 높이는 `Enemy.HeightController`가 프리팹 `Enemy._height`를 목표로 들고 있고(죽은 뒤에도 매 틱 돎), 목표를 바꾸는 것은 부양과 높이를 바꾸는 버프 노드뿐이며 쓰러짐의 어떤 함수도 건드리지 않는다. 높이 자체는 아래 「적 몸의 높이」.
- 공격 도중 죽으면(2026-12-10, 공식 클라에서 확인): `AttackState.OnExit`가 시전 중 능력에 `InterruptIfNot`을 부르고, 능력의 끝(`AbstractAnimatedAbility.OnCastEnd`)이 `_endAnimKey`를 처음부터 1배로 튼다(기절·빙결·부양·마비·수면이면 안 틂). `Die`가 있으면 쓰러짐 클립이 바로 덮고, `Die`가 없는 17종 중 공격이 있는 셋(간이 사육 원석충·변형의 베이스 α·가상적: 경막)은 공격 능력의 `_endAnimKey`가 모두 `Idle`이라 대기 클립으로 돌아가 사라진다. 렌더 `spine.js die`의 `endIdle`(적만; 클립 없는 소환물은 공격 클립이 없음). 전에는 공격 클립을 끝까지 틀고 그 끝에 머물렀다.
- 재발 방지: `test/render/unitview.test.js` 「an enemy dies as the client DeadState shows it」(1초 맞춤·색 시퀀스·플래그의 1배·클립 없는 적의 걷기 유지·공격 중이면 대기), `test/render/enemy-attack-clip-keys.test.js`(키 표에 `Die`가 없는 적의 역할 `''`). [화면 미확인]

## 적 몸의 높이 (2026-12-15, 공식 클라에서 확인)

적의 몸은 프리팹 뿌리 `Enemy._height`(칸, 위로)만큼 떠서 그려진다: `Enemy.HeightController.OnInit`이 그 값을 목표로 잡고, `_UpdateHeight`가 그림 높이(`VisualObject.height`)를 틱마다 `DELTA_OFFSET` 0.1칸씩 목표로 곧게 옮긴다(30틱 = 초당 3칸; `Enemy.OnTick`이 alive 검사 앞에서 부르므로 죽은 뒤에도 돎). 부양(`LevitateState._PlayAnimation`)은 `SetEnemyLevitateOffset(RAISE_HEIGHT_OFFSET 0.65)`로 목표를 올리고(풀리거나 죽으면 같은 속도로 내려옴) 0.2초(`SHAKE_DELAY_TIME`) 뒤부터 모델을 흔든다 — `DOShakePosition(5초, (0.02, 0.02, 0), 10, 90°, snapping 끔, fadeOut 켬)`, 되풀이, 상태가 끝나면 제자리(`m_beforePos`). 두 시즌 338개 전수: 비행 1.2가 19(요괴 `enemy_1005_yokai` 등), 1.0이 넷(가상적: 흑운 `enemy_9009_acfort` 등), 1.5가 둘(가상적: 주의 '칼날'·'방패' `enemy_9014_acstma`·`9015_acstmb`), 0.8·0.6 하나씩, 0이 다섯(비행인데 땅 높이 — `enemy_10028_vtswd` 등), 걷는 적은 0이고 `enemy_2124_dyjsfg`만 −0.3. 근거 주소는 연구 메모 「적의 높이」.
- 데이터: `tools/local-extract/attack_timing.py root_height`가 적 행에 `height`(0이면 없음), `tools/build-data.mjs enemyHeightOf`가 `enemies.json` `height`에, 염의 가호(`enemy_9012_acloon`, 아군 소환물)의 기록에도 같은 값.
- 렌더(`render/units.js` `_enemyHeight`·`_ownHeight`, `HEIGHT_SPEED`·`LEVITATE`): 적 프리팹이 그리는 유닛(적·걷는 아군·염의 가호)은 그 높이로 곧게 초당 3칸(게임 시간), 부양이면 +0.65와 흔들림(몸만, 화면 x·높이로). 전에는 모든 비행 유닛이 `FLY_HOVER` 1.3칸(`CharacterAnimator`의 0.35/0.27에서 낸 옛 추정)으로 지수 보간해 올랐고, 땅 높이의 비행 적도 떴으며, 부양한 적은 뜨지 않았다. 발밑 이펙트도 그 높이를 탄다(`fxgame.js followed`: `hover`가 0이 아니면). `FLY_HOVER`는 적 프리팹이 아닌 비행 유닛(이륙·비행 소환물)에만 남는다.
- 움직임·모드가 바뀌어도 높이는 그대로다(2026-12-16, 공식 클라에서 확인): 목표 높이를 쓰는 것은 `HeightController`의 `OnInit`·`SetEnemyHeight`(엔티티의 가상 `SetHeight`)·`SetEnemyHeightOffset`(노드 `AddHeightOffsetToSpine`)·`AdjustEnemyHeightByInitial`(노드 `AdjustEnemyHeightToRootTile`: 프리팹 높이 + 뿌리 칸의 높이)·부양뿐이고(`ChangeEnemyLevitateHeightImmediately`·`MarkEnemyHeightChanged`는 다음 틱을 곧바로 옮기라는 표시만), 노드 `ChangeMotionMode`(블랙보드 `motion`이 있으면 그 값) → `Entity.set_changeableMotionMode` → `Enemy.OnMotionModeChanged`(버프 상자·뿌리 칸에 알림)와 `Unit.SwitchMode`(`ActivateMode`·`Enemy.OnSwitchMode`)는 그것을 안 건드린다. 가상적: 주의 '칼날'·'방패'(`enemy_9014_acstma`·`9015_acstmb`)의 격추(`acstma_s_1[special_stun]` ON_BUFF_START `ChangeMotionMode` WALK)와 무덤지기 석상·성난 무덤지기 석상(`enemy_1172_dugago`·`_2`)의 비행(`enemy_dugago_t[fly]`: 모드 2, 블랙보드 `motion` 1 = FLY)의 템플릿에는 높이 노드가 없다 → '칼날'·'방패'는 쓰러져서도 1.5, 석상은 날면서도 0(`_ownHeight`: 적 프리팹이 그리는 유닛은 움직임과 상관없이 `prefabH`). 틱마다 목표에서 빼는 `_GetRootTileDeltaHeight`는 뿌리 칸의 움직이는 칸 변위(`Tile.GetDynamicPositionDelta`, 걷는 적만)라 이 모드엔 없다. 전에는 추정으로 비행이면 `FLY_HOVER`, 땅이면 0이었다. [화면 미확인] [추정·엔진] 나올 때의 그림 높이는 0(첫 틱 전 `VisualObject.height`를 안 읽음)이라 초당 3칸으로 오름; 흔들림의 경로는 보통 DOTween의 것(점 50개·임의 방향·줄어듦·뒤로 갈수록 긴 구간). 몸 기울기는 아래 줄.
- 몸 기울기(2026-12-16, 공식 클라에서 확인): 프리팹 뿌리 `Enemy._useSpineLikeHeightUpdate`가 켜진 적(두 시즌 340개 중 스카이브레이크 탄산음료 `enemy_10146_nscola` 0.6·스카이베일 토스트기 `enemy_10147_nsbomb` 1.2 둘)은 높이를 모델 면을 따라 선다. `HeightController.OnInit`이 첫 틱을 곧바로 옮기라고 표시하므로(`SetHeightImmediatelyChange`) 뿌리는 나오자마자 그 높이(초당 3칸으로 오르지 않음). `OnTick`은 `_UpdateHeight` 앞에서 `_UpdateSpineHeightControl(−m_curHeight, m_changeHeightImmediately)`를 부르는데, 이것은 뿌리와 `Graphic` 사이에 클라가 끼운 transform(`Enemy.get_extraSpineControl`: 처음 부를 때 새 GameObject를 뿌리 밑에 만들고 `graphicTransform`을 그 밑으로 옮김)을 움직인다: 움직임이 비행(`changeableMotionMode` 1)이면 목표 = (0, cos θ·h′, sin θ·h′ − d + R) — θ = `graphicTransform.localEulerAngles.x`(프리팹 `Graphic` X −30°), h′ = `_height` − d, d = `_GetRootTileDeltaHeight` × `_spineLikeHeightUpdateRatio`(0.25; 움직이는 칸 변위라 이 모드엔 0), R = 뿌리의 지금 그림 높이 —, 아니면 0; 첫 틱은 곧바로, 그 뒤는 틱마다 남은 거리의 `DELTA_OFFSET` 0.1(지수로 다가감). Unity의 z는 아래쪽이라 뿌리의 들림 R이 상쇄되어, 몸은 h를 제 위쪽(h·cos 30° 뒤로, h·sin 30° 위로)으로 선다 — 30° 카메라에서 곧게 h 든 다른 비행 적보다 화면에서 두 배 높다. 그림자는 `ShadowController._simplyUseTileHeight`로 칸 위(지금과 같음). 데이터: `attack_timing.py spine_like` → 적 행 `spineLike` 1 → `build-data.mjs enemySpineLikeOf`가 `enemies.json` `spineLike: true`(1 아닌 값이면 멈춤). 렌더: `units.js SPINE_LIKE`·`_spineLift`가 몸만(`spineDY`·`spineDZ`, HUD·발 이펙트는 뿌리) 옮김. [추정·엔진] 첫 화면은 자리 잡은 채: `HeightController.Reset`이 `m_curHeight`를 안 지우고 적은 풀에서 다시 쓰이므로(`BObject.OnAllocate`) 다시 쓰인 것은 그대로, 새것은 첫 틱에 R = 0으로 잡혀 h만큼 높았다가 내려옴 — 어느 쪽인지는 안 읽음. 근거 주소는 연구 메모 「적의 높이를 옮기는 것과 안 옮기는 것」. [화면 미확인]
- 고지대에 떨어진 王权号令의 장비(2026-12-16, 공식 클라에서 확인): 未装配刀片·防护背心·冲击式施术单元(`enemy_10028_vtswd`·`10029_vtshld`·`10030_vtwand`, 프리팹 높이 0의 비행 적)의 공통 패시브 `enemy_vtmstr_equip_tr` ON_BUFF_START가 `IfElse`(`CheckHeightTypeOfRootTile` HIGHLAND)로 — 고지대면 `AdjustEnemyHeightToRootTile`(`_instant` 참: `Enemy.AdjustEnemyHeightByInitial`, 목표 = 프리팹 `_height` + `Tile.get_height`(기본 높이 + 소환물 겹침 높이 + 움직이는 칸 변위), 첫 틱에 곧바로), 아니면 `ChangeMotionMode` WALK(블랙보드에 `motion` 없음). 데이터: `tools/local-extract/enemy_bindings.py height_nodes`가 템플릿 요약에 높이 노드 넷(`AdjustEnemyHeightToRootTile`·`AddHeightOffsetToSpine`·`ChangeEnemyLevitateHeightImmediately`·`MarkEnemyHeightChanged`)을 `height`로(IfElse의 칸 높이 조건은 `if`·`else`, 안의 템플릿 것은 `via`) 싣고, `tools/build-data.mjs enemyTileLiftOf`가 패시브 버프의 그 꼴만 `enemies.json` `tileLift` { low: 'WALK' }로 — 다른 노드·사건·갈래·버프면 멈춤(두 시즌에서 그 셋뿐). 시뮬: `battle/spawns.js spawnEnemy`가 나는 칸이 LOW면 움직임을 `low`로(땅 칸의 장비는 땅 유닛 — 전에는 늘 비행) — 그래도 모드에 `_combat`이 없어 막히지 않음: rules/sim.md 「누가 막나」. 렌더: `units.js`가 `tileLift`인 유닛이 첫 샘플에 비행이면(고지대) `tileZ` = 그 칸 윗면을 높이 목표에 더해 곧바로 둠(`_ownHeight` = `prefabH` + `tileZ`; 전에는 금지 칸·고지대의 장비가 블록 속 길 높이에). [추정·엔진] 렌더의 칸 높이는 장치 판 높이를 포함한 `groundZ`(공식 `Tile.get_height`의 소환물 겹침 높이와 같은 뜻으로 봄); 고지대인지는 시뮬의 움직임으로 읽음. [화면 미확인]
- 재발 방지: `test/render/unitview.test.js` 「an enemy body stands at its prefab height」(데이터 높이·곧은 속도·키트가 땅에 내린 비행 적도 그 높이·0인 비행 적·−0.3·부양과 흔들림·죽음·염의 가호·몸 기울기·王权号令의 장비가 고지대 칸 위에), `test/content/enemies_bosses.test.js` 「dropped equipment is inert」·「a piece drops on a tile no operator can stand on」(땅 칸 WALK, 고지대 FLY), `test/render/fly-feet-fx.test.js`, 생성기 멈춤(`enemyTileLiftOf`). [화면 미확인]

## 소환물의 쓰러짐 (2026-12-10, 공식 클라에서 확인)

소환물(`Character`)이 죽으면 `Character.States.DeadState`가 적과 같은 꼴로 돈다(「적의 쓰러짐」): `Die` 클립을 찾으면 회수 지연 1초에 맞춘 속도로, 뿌리 유닛 `_useSpecificDeadAnim`이면 1배로 그 길이만큼; `_showDeadTweenColor`이고 앞의 플래그가 없으면 지연에 걸쳐 기다림·검게·투명. 이 모드 소환물 프리팹 45개는 모두 `_showDeadTweenColor`가 켜져 있고(추출 `attack_timing.py token_die`가 꺼진 것을 보면 멈춤), `_useSpecificDeadAnim`은 넷 — 에벤홀츠(`char_4046_ebnhlz`)의 `token_10024_ebnhlz_rcube`, 네크라스의 `token_10043_necras_skeltn`, 메커니스트의 `token_10069_mcnist_mcgraf`, 칼튼(`token_10073_morphs_ghost`).
- 클립은 이름 짐작이 아니라 `Die` 키다: 그 순간 모드의 훅(`_replaceAnimPairs`, `_excludeAnimKeys`면 클립 없음) → 스킨 키 표. `anim_keys.py`가 모드마다 적고(`tokens[id].die`) `anim-keys.mjs tokenKeyRoles`가 역할 `die`(모드는 `tmodes[모드].roles.die`)로 싣는다; 표나 골격에 없으면 `''`(돌던 클립이 그대로 돎). 바뀐 것: 늑대 무리·뮤엘시스 유동체 Default `Die` → `Stun`, 유동체 Melee `A_Die` → `Die`(앞 것은 기다리는 몸으로 가는 믹스), 칼튼 `Die` → 0초 `Default`(곧바로 회수), 체리 3호 잔해·지휘 센터(`token_10066_closur_ourbase`) Default는 없음, '눈 부신 태양'(`token_10019_nearl2_sword`)·전자동 스타일러·`token_10027_ironmn_pile1`·`pile2`는 없던 데서 `End`, 쉬기 첫 자세로 멈추던 시본·바둑돌·`token_10009_weedy_cannon` 등은 `Idle`. 战术锚点(`token_10068_kalts2_mtship`)만 손 표(`spine.mjs LOCAL_SPINE_ROLES`) 그대로.
- 쓰러져 칸에서 기다리던 소환물이 주인과 함께 떠나면(`die_to_kill_token` → `KillTokens` → `Entity.Suicide`, 다시 서기 없이 HP 0) 기다리던 모드의 `Die`로 같은 죽음 상태를 돈다(`anims.wait[모드].die`: 늑대 무리 `Idle_2`, 유동체·체리 3호 `Die`). 전에는 0.55초 흐려졌다.
- 비나 빅토리아의 '황금의 맹세'(`token_10040_siege2_vlion`)는 S3가 끝나거나 그녀가 떠나 함께 죽을 때만 `Die_2`다: `siege2_s_3[kill_token]`이 `KillTokens` 앞에 `siege2_s_3[die]`(`Die` → `Die_2`)를 건다. 시뮬 'lionFall'의 `form` `KillToken`이 알리고 `units.js FORMS`가 튼다; 적에게 쓰러지면 `Die_1` 그대로(2026-12-10, `test/sim/owner-exit.test.js`). [화면 미확인]
- 렌더: `render/units.js UnitView._deadLook`·`_dieIn`. 적 기록으로 만든 걷는 아군(`walks`)은 적의 것을 따른다. 판 소환물 기물(`uid`)도 같다(2026-12-10, 공식 클라에서 확인: 죽은 듯한 더미는 오퍼레이터 카드만).
- 죽음이 아닌 퇴장(`SILENT_WITHDRAW`)은 공식대로 `Die`도 흐려짐도 사망 이펙트도 없이 다음 프레임에 사라진다(`UnitView.die`의 `quiet`; 어느 퇴장이 어느 쪽인지는 시뮬이 사건에 실음 — rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). 왕의 跟子를 따로 지우던 `app.js followerIds`도 이것으로 대신한다. 전에는 모든 퇴장을 죽음 상태로 그렸다.
- 재발 방지: 원인 제거(키 표가 정함, 옛 키 캐시면 생성이 멈춤), `test/render/token-modes.test.js` 「every summon model's Die」·「a summon's death」, `test/render/anim-keys.test.js`. [화면 미확인]

## 적 키 표의 재생 배율 (2026-11-27, 공식 클라에서 확인)

적 프리팹 애니메이터의 키 표(`_animations`, 「적 공격 클립은 키 표로」)는 줄마다 재생 배율 `speed`를 갖는다. 두 시즌에서 1이 아닌 줄은 38개다: 걷기 키 `Move` 33개(빅 밥 0.45, 덕로드 0.7, 고에너지 원석충 2.7 …)와 공격 키 `Attack` 5개(더블린 불꽃 전사 둘·더블린 불꽃 가디언·블레이드헬멧 견습 기사단원 둘, 모두 1.4). 그 밖의 키(대기·쓰러짐·등장·스킬·채널)에는 없다. 전에는 추출기도 렌더도 이 값을 읽지 않아 모두 1배로 틀었다.
- 공식 클라: `SpineAnimator.PlayAnimation`은 스켈레톤의 timeScale을 「요청한 속도 × 그 줄의 `speed`」로 둔다(`UpdateTimeScale`도 같다. 굽은 총구 제어 `BakeMuzzleController`도 같은 값으로 OnAttack을 낸다). `GetAnimationTimeInternal`은 클립 길이를 「클립 ÷ `speed`」로 돌려주고, 그 꼴은 `speed`도 함께 내준다. 공격 능력의 `AbstractAnimatedAbility.UpdatePlaybackSpeed`는 이 길이로 배율 k(= 공격 간격 ÷ 길이, [0.1, `_maxAnimScale`])를 잡고, 받은 `speed`를 `m_spineAnimSpeed`에 둔다. `OnCastStart`는 「1/k × `m_spineAnimSpeed`」를 요청하므로 공격 클립에는 `speed`가 두 번 곱해진다. 정리하면 휘두름(능력 시간)은 k × 클립 ÷ `speed`, 타격(OnAttack)은 k × 프레임 ÷ `speed`²이다. 걷기는 `Enemy.PlayMoveAnim`이 요청한 속도(이동 속도 비, 아래)에 `speed`가 곱해진다.
- 공격: `tools/local-extract/attack_timing.py anim_speeds`가 1이 아닌 줄을 행의 `animSpeed` {키: {clip, speed}}에 적는다. 공격 능력이 없는 적(유령 리더·홍목 문진)도 걷기는 있으므로 적는다. `tools/build-data.mjs enemyAttackAnim`은 공격·막힘 능력의 키에 배율이 있으면 `attackAnim`의 `dur`를 클립 ÷ `speed`, `hit`를 프레임 ÷ `speed`²로 하고 `speed`도 남긴다. 그래서 시뮬은 그대로 이 수로 잰다. 더블린 불꽃 전사 1.5초·0.533 → 1.071초·0.272, 더블린 불꽃 가디언 1.5초·0.467 → 1.071초·0.238, 블레이드헬멧 견습 기사단원 2초·0.967 → 1.429초·0.493. 화면은 모델의 OnAttack 프레임을 시뮬의 타격에 맞춰 트므로(`render/spine.js swing`) 클립이 공식처럼 `speed`²/k로 돈다.
- 걷기: build-data가 `Move` 키의 것을 `data/…/enemies.json` `moveAnim` {clip, speed}에 싣고, `tools/fetch-assets.mjs`(`spine.mjs overlayEnemyAttackKeys` → `anim-overrides.mjs putEnemyAttackKeys`)가 모델의 이동 역할에 `speed`를 얹는다. 역할의 루프가 키의 클립과 다르면 그 클립으로 바꾼다(사냥개 Pro: 이름 짐작 `Move_Loop` → 키 표 `Run_Loop`). `render/spine.js _walkSpeed`가 걷기 루프를 그 배율로 튼다. 형태(`FORMS`)가 이동 역할을 바꾸면 그 형태의 키 배율(덕로드 `Run` 1)을 따른다.
- 생성기 멈춤: build-data `checkEnemyKeySpeeds`는 배율이 공격·막힘 능력의 키나 `Move`가 아닌 키(스킬 시전·채널·대기·쓰러짐 …)에 붙으면 멈춘다. 그 클립들은 다른 길로 시간을 재므로(채널 `ThreePartChannelingAnimation`, 시전 `castOf`), 그때 읽고 넣는다.
- 걷기와 이동 속도(2026-12-07, 공식 클라에서 확인): 공식 `Enemy.PlayMoveAnim`은 `Move` 키를 「요청 속도 × 키 표 `speed`」로 튼다. 요청 속도는 `animSlowDown`(SLOW_DOWN 속성, [0.03, 4]) × (프리팹 루트 `Enemy`의 `_keepMoveAnimScale`이면 1, 아니면 이동 속도 속성 값 ÷ 원래 값, `_scaleMoveBySpeed`면 이동 속도 값 그대로)이고, `_scaleMoveAnimationRange`가 (0, 0)이 아니면 그 안으로 자른다. 걷는 동안 속성이 바뀌면 `Enemy.OnAttributeDirty` → `MoveState.UpdateMoveAnimation`이 다시 튼다. 그래서 감속된 적은 걸음도 느리다. 두 시즌에서 기본과 다른 프리팹은 11개다: `_keepMoveAnimScale` 6(덕로드·제트맨·가상적: 총·`enemy_10073_mpcar`·`10146_nscola`·`10147_nsbomb`), `_scaleMoveBySpeed` 5(크라운슬레이어·W·살카즈 랜서·`enemy_1413_mmstck`·와일드 트리케라비스트 — 마지막만 범위 [0, 4]). `attack_timing.py move_scale`이 행의 `moveScale`에 적고, build-data(`moveScaleOf`, 모르는 필드에서 멈춤)가 `data/…/enemies.json` `moveScale` {keep | bySpeed, range}로 싣는다. 시뮬 `snapshot.js walkScale`이 요청 속도를 셈하고(시뮬에는 SLOW_DOWN 속성이 없어 `animSlowDown`은 1, 원래 값은 적 기록의 이동 속도 — 라운드 이동 속도 배율은 안 듦(2026-12-10, 공식 클라에서 확인: 그 배율은 라운드 효과의 `env_gbuff_new`가 붙이는 전역 버프 `enemy_move_speed_mul`, 이동 속도 속성의 MULTIPLIER 수정자이고 `GetRawValue`는 수정자를 안 봄). 그래서 초월 ×1.15·규정 ×1.3 라운드의 적은 걸음도 그만큼 빠르다; 전에는 배율을 뺀 걸음이었다), 걷는 적(`moving`, 안 막힘) 중 1이 아닌 것만 스냅숏 `walk` [[id, k]]에 실린다. 렌더 `interp.js`가 표본의 `walk`로, `units.js`가 `spine.js setWalkScale`로 넘기고, `_walkSpeed`가 걷기 루프를 k × 키 배율로 튼다. 돌던 걷기 루프도 바로 바뀐다.
- 오퍼레이터(2026-12-07, 공식 클라에서 확인): 오퍼레이터 기본 스킨의 키 표(chararts `DefaultSkin` `_animations`)도 줄마다 `speed`를 갖고, 1이 아닌 줄은 두 시즌 5개다 — 수르트(`char_350_surtr`) S3 모드 공격 `Skill_3_Attack`(클립 `Skill_3_Loop`)·스즈란(`char_358_lisa`) S2 모드 공격 `Skill2` 1.3, 클리프하트(`char_173_slchan`) S1·S2 채널 `Skill_Begin`(클립 `Skill_Start`)·`Skill_End` 2, 안드레아나(`char_218_cuttle`) S2 시작 클립 `Skill2_Begin` 2. 오퍼레이터 애니메이터 `CharacterAnimator`는 `SpineAnimator`를 잇고, 클립이 없을 때 앞·뒤 모델을 바꾸는 것 말고는 `SpineAnimator.PlayAnimationInternal`을 그대로 부르며 `GetAnimationTimeInternal`을 덮어쓰지 않는다. 그래서 길은 적과 같다: 공격 능력(`AbstractAnimatedAbility`)은 휘두름 k × 클립 ÷ `speed`, 타격 k × 프레임 ÷ `speed`². 3단 채널(`ThreePartChannelingAnimation.UpdatePlaybackSpeed`)은 시작·끝 길이를 「클립 ÷ 그 줄의 `speed`」로 받아 배율 k = min(1, 능력 시간 ÷ (시작 + 끝))을 잡고, `DoPlayAnimation`이 두 클립을 1/k로 요청한다 — `speed`는 키 표에서 한 번만 곱해져 시작은 k × 클립 ÷ `speed`, 그 OnAttack은 k × 프레임 ÷ `speed`. 스킬 시작 클립(`BasicSkill.PlayBeginAnimation`)은 1배로 요청해 `PlayAnimation`이 돌려준 「클립 ÷ `speed`」만큼 기다린다. `anim_keys.py skin_of`가 `skin.speed`에 적고, `attack_timing.py`가 오퍼레이터 행의 `animSpeed` {키: {clip, speed}}로 싣는다. `build-data.mjs opAttackAnim`은 공격 기록의 `dur`를 클립 ÷ `speed`, `hit`를 프레임 ÷ `speed`²로 하고 `speed`를 남긴다(반올림 안 함: 투사체 마운트 자세는 `mount-poses.mjs shotClipAt`이 hit × `speed`²의 클립 시각에서 찾는다). `skillCast`는 채널 기록의 `dur`를 시작 ÷ `speed` + 끝 ÷ `speed`, `hit`를 시작 프레임 ÷ `speed`, 'state' 시전의 `begin`을 클립 ÷ `speed`로 한다. 그래서 수르트 S3 1.333초·0.4 → 1.025초·0.237, 스즈란 S2 1.733초·0.8 → 1.333초·0.473, 클리프하트 S1·S2 채널 2.2초·1.167 → 1.1초·0.584, 안드레아나 S2 시작 0.667초 → 0.334초. 생성기 멈춤: `checkOpKeySpeeds`는 배율이 공격 능력의 키도, 스킬 시전 기록의 채널 시작·끝·시작 클립도 아닌 키(스킬 능력 자체 클립·3단 단발·첫 공격 시작·대기 …)에 붙으면 멈춘다. 화면: 공격 휘두름은 `spine.js swing`이 OnAttack 프레임을 시뮬의 타격에 맞춰 이미 맞다. 스킬의 시작·끝 클립(2026-12-10)은 `tools/assets/anim-keys.mjs`가 키 표 `skin.speed`를 클립 이름별 배율(`keyRoles` `clipSpeed`)로 바꿔, 스킬 역할의 시작·끝·아래쪽 시작·끝 클립에 걸린 것을 역할의 `speeds` {클립: 배율}에 싣는다(`skillClipSpeeds`; 스킨 모델도 그 스킨의 키 표로 — `fetch-skin-models.mjs`가 `skins[…].speed`를 넘김, 9벌 중 시작·끝 클립이 걸린 것은 클리프하트 둘·안드레아나 하나). 한 클립을 배율이 다른 두 키가 틀면 빌드가 멈춘다(역할은 키가 아니라 클립을 적으므로). `spine.js setSkill`은 시작 클립을 그 배율로 틀고 그 길이 ÷ 배율만큼 시작 창을 잡으며, `_skillEnd`·`setEndScale`은 클립마다 배율 ÷ `endScale`로 튼다. 그래서 클리프하트 S1·S2는 `Skill_Start` 0.7초 → `Skill_End` 0.4초(시뮬의 시전 1.1초), 안드레아나 S2 시작은 0.334초다. 같은 때 고친 것: 즉발 시전의 'skill' 끔은 타격(시작 클립의 OnAttack 프레임, 시뮬 `skills.js _instantStrike`)에 오는데, 렌더는 그때 시작 클립을 끊고 끝 클립을 틀었다 — 공식 `ThreePartChannelingAnimation.DoPlayAnimation`은 시작을 끝까지 튼 뒤 끝을 튼다. 이제 시작 클립이 도는 동안 온 끔은 시작이 끝난 뒤 끝 클립을 튼다(한 클립 스킬의 `skillEndPending`과 같은 길).
- 공식과 다른 점: 막혔다 풀린 뒤 휘두름 밖의 `windUp` 길(사건 'atk'만 오는 공격)은 클립 자체 속도로 둔다.
- 재발 방지: 원인 제거 — `attack_timing.py anim_speeds`·`move_scale`·오퍼레이터 `animSpeed`(`anim_keys.py` `skin.speed`)가 키 표와 루트 필드를 읽고 `build-data.mjs`가 적용하며 모르는 키·필드에서 멈춤. 남은 손 쓴 곳(`spine.js _walkSpeed`·`setWalkScale`, `snapshot.js walkScale`)은 `test/render/enemy-key-speed.test.js`가 지킨다: 두 시즌 모든 배율 줄 × 시뮬 기록·모델 이동 역할, 두 시즌 모든 `moveScale`, 막힌 더블린 불꽃 전사의 첫 타격, 빅 밥 걷기, 감속된 빅 밥·크라운슬레이어·덕로드의 스냅숏 `walk`와 걷기 루프; 오퍼레이터는 `test/sim/op-key-speed.test.js`(두 시즌 모든 오퍼레이터 배율 줄 × 공격·시전 기록, 스즈란 S2의 휘두름·타격)와 `test/render/op-skill-key-speed.test.js`(모든 오퍼레이터 배율 줄 × 앞·뒤 모델의 스킬 역할 `speeds`, 클리프하트 S2·안드레아나 S2의 클립 배율·길이와 타격 때 끔). [화면 미확인]

## 스킨 모델 소재 (2026-11-16, 관리자 결정 「스킨 소재는 전부」)

- 무엇: 우리 오퍼레이터(`data/assets.json chars`, 전투 모델이 있는 221명)와 소환물(`tokens`, 그리고 오퍼레이터 스킨의 `tokenSkinMap`이 입히는
  소환물)의 공식 스킨 전부의 전투 Spine 모델. `chars`에는 표에서 빠졌지만 키트가 남은 오퍼레이터(`data/kit-only.json`, docs/DATA.md §20 — 쥐
  `char_4221_ju`·우요우 `char_455_nothin`)도 든다(관리자 결정 2026-12-08: 키트가 남으면 그 자료도). 전에는 12-02 표 뒤 `fetch-assets.mjs`가 우요우의
  기본 모델을 빼서 `fetch-skin-models.mjs`가 그 스킨에서 멈췄고, 그 뒤의 스킨(골든글로우 셋·니어 더 래디언트 나이트 `epoque#17`·파투스
  `whirlwind#5`의 믹스 클립 역할)이 실리지 않았다. 재발 방지: 원인 제거 — 오퍼레이터 목록을 데이터 기록과 `data/kit-only.json`에서 읽음
  (`tools/fetch-assets.mjs dataExtras`). 목록은 공식 스킨 표(`excel/skin_table.json` `charSkins`)에서 `battleSkin.skinOrPrefabId`가 자기 프리팹인
  것이다(`DefaultSkin`·null은 기본 모델). 2026-11-16 기준 오퍼레이터 스킨 266벌(178명), 소환물 스킨 49벌. 오퍼레이터 스킨은 `tokenSkinMap`(소환물 →
  소환물 스킨 키)을 같이 적는다.
- 스킨의 주인(2026-11-20): 기록의 `tmplId`가 있으면 그것, 없으면 `charId`(`skin_extract.py skin_owner`, 이름 번역의 `build-i18n.mjs skinOwner`도 같음).
  아미야의 다른 형태는 `charId`가 기본 아미야 `char_002_amiya`이고 형태는 `tmplId`에만 있다 — 주술 메딕 아미야 스킨 「우주에 울리는 독주」
  `char_1037_amiya3@sale#13`, 근위 아미야 `char_1001_amiya2`의 `sale#16`·`casc#1`. 그 스킨의 `skinpack`·프리팹 폴더·프리팹 ID는 형태의 것이다
  (`skinpack/char_1037_amiya3.ab`, 두 클라 같음). 전에는 `charId`로만 골라 주술 메딕 아미야(규정 시즌)의 스킨이 목록에도 `missing`에도 없이 빠졌다.
  공식 표에서 `tmplId`가 `charId`와 다른 기록은 이 아미야 둘의 5개뿐이다.
- 어디서: `skinpack/<주인 ID>.ab`의 `dyn/battle/prefabs/skins/character/<주인 ID>/<프리팹 ID 소문자>.prefab`. EN 클라(핫 업데이트 묶음 먼저) → 없으면 CN
  클라. 오퍼레이터는 Front·Back 렌더러(방향 없는 모델은 `Spine` 하나 = 앞), 소환물은 기본 소환물 모델처럼 Front(또는 하나뿐인) 렌더러와 그 다른 면(「소환물의 뒷모습·아랫모습」). 페이지는 적·소환물 모델처럼
  premultiplied로 합친다.
- 파일 이름: 공식 ID에 `#`이 있다(`char_202_demkni_boc#1`). URL에서 `#`은 조각(fragment)의 시작이라 그 경로로는 파일을 받을 수 없고, 리소스 목록도 그런
  경로를 거부한다(`public/js/resources.js` `PATH_RE`, 그대로 둠). 그래서 추출기의 이름 함수 하나(`file_name`)가 모든 폴더·파일 이름을 만든다: `#` → `-`.
  공식 스킨·골격·페이지 이름에는 `-`가 없어 두 이름이 하나로 겹치지 않는다. 그 밖에 `[A-Za-z0-9_.]` 아닌 글자는 추출을 멈춘다. 아틀라스의 페이지 줄도 바꾼
  이름으로 고쳐 쓴다(영역 이름은 파일이 아니라 그대로).
- 어디에: `public/assets/local/spine/skin/<주인>/<프리팹>/<front|back>/<프리팹>.skel|.atlas|<페이지>.png`, 목록은 같은 폴더의 `skins.json`
  (`{ skins: { <스킨 키>: { owner, prefab, client, front, back?, tokens? } }, missing }`). `data/local-assets.json`에 넣지 않는다 — 그 목록은 모든
  페이지가 받고, 스킨은 스킨 데이터를 고른 사람만 받는다. 이 추출 모델은 클립 길이·키 표 대조용이고 브라우저에는 가지 않는다(아래 「받는 곳」).
- 받는 곳(2026-11-16, 관리자 결정): 스킨 전투 모델은 이 서버가 보내지 않고 `fexli/ArknightsResource`에서 받는다. `tools/fetch-skin-models.mjs`가
  `skins.json`의 스킨마다 그 저장소의 `spine/<주인>/<프리팹, # → _>/`(대소문자 무시, `Front`·`Back` 또는 한 면 `Spine`)를 찾아 skel·atlas·atlas가 적은
  페이지를 한 번 받아 `.cache/skin-models/`에 두고(저장소 트리의 git blob id로 확인, 바뀐 것만 다시 받음), 목록 항목 `{ p, s, h, u }`를 `models.json`
  (같은 폴더)에 쓴다. `h`·`s`는 그 저장소 파일의 것, `u`는 그때의 커밋에 고정한 GitHub raw 주소(jsDelivr가 먼저, `resources.js sourcesOf`) — 저장소가
  나중에 파일을 바꿔도 해시가 어긋나지 않는다. 목록 경로는 `/assets/spine/skin/<주인>/<저장소 폴더>/<front|back>/<저장소 파일 이름>`이라 atlas가 적은 페이지
  이름이 옆 파일과 맞고, 그 경로에는 서버에 아무 파일도 없다. 저장소가 다른 이름으로 둔 스킨(2026-11-16에 4벌: 사일런스 소환물 메딕 드론 `winter#1` →
  `winter_2`, 실버애쉬 더 레인프로스트 소환물 셋의 `sale#20` → 한 폴더 `token_10057_svash2_eagle_sale_20`)은 주인 폴더 안에서 글자(숫자·`_`·`#` 뺌)와 skel
  크기가 추출 모델과 같은 폴더로 찾고(주인의 기본 모델 폴더는 빼고), 그런 폴더가 둘이면 멈춘다. 못 찾은 스킨은 `missing`에 적고 기본 모습으로 그린다
  (2026-11-16에 1벌: 메딕 드론 `sweep#1`). 결과 311벌·1,713파일·275 MB.
- 리소스 목록의 묶음(2026-11-16): 스킨 데이터는 `browser-resources.json`의 `packs.skin`(경로 머리 `/assets/spine/skin/`·`/assets/local/spine/skin/`·`/assets/local/fx/skin/`(2026-11-17, 스킨 이펙트),
  시즌 구분 없음)이다. `tools/build-browser-resources.mjs`가 `models.json`·`art.json`의 항목을 싣고 추출본(`local/spine/skin/<주인>/<프리팹>/
  front|back|avatar|portrait/`)은 빼며, 일러스트·`skins.json`·`models.json`·`art.json`은 이 서버 것으로 싣는다. 두 색인이 같은 경로를 적으면 멈춘다. `resources.js`는 받을 목록과 지울 목록을 나눈다: 묶음 파일은 그 묶음을 고른 사람만 받고
  (`resourceWanted`, 선택은 `sp.pref.resourcePacks`, 미리 받기 동의 없이도 고른 묶음은 받음), 캐시에서 지우는 것은 사용자가 그 묶음을 껐을 때뿐이다
  (`resourceKept`, `setResourcePack(name, false)`). 고른 적 없는 묶음의 파일이 목록 해시대로 캐시에 있으면 그대로 둔다 — 받기 필터를 지우기에도 쓰면 게임이
  그때그때 받아 둔 파일을 매번 지운다. 받는 중에 끄면 남은 차례는 건너뛰고 끝난 뒤 다시 맞춘다. 배포에서도 추출 모델 폴더(`front/`·`back/`)는 서버에
  올리지 않는다(아바타·초상화 폴더도). 워커는 목록에 있으면 무엇이든 받으므로 남의 스킨을 막는 것은 렌더 쪽이다(아래 「스킨 렌더 게이트」).
- 그림(2026-11-16): 스킨 고르기 타일·미리 보기용으로 스킨 기록의 `avatarId`(1:1, 180 px)·`portraitId`(1:2, 180×360)·`illustId`(일러스트)를 같은
  추출기가 뽑는다(`--only art`는 그림만). 아바타·초상화는 클라의 이름 → 경로 표(`arts/charavatars/avatar_hub.ab`·`arts/charportraits/portraits_hub.ab`,
  대소문자 무시)가 가리키는 스프라이트 묶음(`spritepack/ui_char_avatar_*`·`char_portrait_*`)에서, 일러스트는 주인 `skinpack`의 `illust_<스킨>` 프리팹에서
  읽는다 — Image 스프라이트의 텍스처 캔버스 전체와 RectTransform 틀(기본 일러스트 `chararts`와 같은 틀). 알파는 대개 스프라이트에 없고 Image의
  재질(`illust_<스킨>_material`)의 `_AlphaTex`에 있다(불투명 텍스처 위에 그 알파를 씌움). 재질이 없으면 텍스처 자기 알파. 재질을 안 읽으면 흰·검은 네모
  위의 그림이 된다. UnityPy의 `Sprite.image`는 메시 경계로 잘라 틀과 안 맞으므로 쓰지 않는다. 출력은 그 스킨 폴더의 `avatar/`·`portrait/`(PNG, 클라 크기 그대로)·
  `illust/`(webp q85, 긴 변 1024 — 텍스처가 더 크면 원본 크기 그대로 `illust/full/`도, 항목의 `full`; 기본 일러스트와 같은 `chararts_extract.py save_illust`,
  어느 판을 그리고 받을지는 `ui.md` 「정비 화면 HUD」의 원본 해상도판)이고 이름도 `file_name`을 거친다. `skins.json`의 각 스킨에 `avatar`·`portrait`(`{ path, w, h }`)·`illust`(+ `frame`)가
  붙고, 클라에 없는 그림은 `artMissing`에 적는다. 모델이 없는 스킨은 그림도 뽑지 않는다(고르기에 안 나옴). 소환물 스킨 기록에는 아바타만 있고, 그것도 클라에
  없는 소환물이 있다(그때는 기본 아바타). 움직이는 일러스트(`dynIllustId`)는 뽑지 않는다. 그림도 스킨 폴더 안이라 스킨 데이터 묶음에 든다.
- 그림을 받는 곳(2026-11-16, 관리자 결정): 아바타·초상화는 이 서버가 보내지 않고 `yuanyan3060/ArknightsGameResource`에서 받는다(위 추출본은 대조용,
  배포에 안 감). `tools/fetch-skin-art.mjs`가 `skins.json`의 스킨마다 공식 스킨 표 기록의 `avatarId`·`portraitId`로 그 저장소의 `avatar/<id>.png`·
  `portrait/<id>.png`(`#` 그대로, 대소문자 무시 — 대소문자만 다른 파일이 둘이면 멈춤)를 찾아 한 번 받아 `.cache/skin-art/`에 두고(트리 git blob id로 확인),
  `art.json`(같은 폴더: `skins`의 `{ avatar?, portrait? }` = `{ path, w, h }`, 목록 항목 `files`, `missing`)을 쓴다. 목록 경로는 추출기가 같은 그림에
  주는 경로를 `/assets/spine/skin/` 아래로 옮긴 것이다(`#` → `-`, 서버에 파일 없음). `u`는 커밋에 고정한 GitHub raw 주소이고 이름의 `#`은 `%23`이다(jsDelivr도
  그 주소로 받음). 스킨 고르기 화면은 그림 경로를 `skins.json`이 아니라 `art.json` `skins`에서 읽는다. 2026-11-16 결과: 아바타 305(오퍼레이터 265·소환물 40 —
  클라 추출에 없던 소환물 둘, 비즈왁스의 사막의 오벨리스크 `summer#11`·카제마루의 종이 인형 `witch#3` 포함)·초상화 265, 570파일·47.5 MB. 없는 7벌(소환물 스킨 아바타)은 `missing` →
  기본 아바타. 일러스트는 그대로 이 서버가 보낸다(webp q85).
- 표시 전용: 전투 판정은 기본 모델 기준이다. 스킨 모델의 클립 길이는 시뮬레이션에 들어가지 않는다(시뮬레이션은 `data/assets.json`의 기본 모델만 읽음).
- 스킨마다 따라오는 것(2026-11-16, 공식 클라에서 확인): 스킨 프리팹(`skinpack/<주인>.ab`)은 자기 애니메이터·부착점·이펙트 바꾸기를 가진다. 추출기가
  `skins.json`의 스킨마다 그 프리팹에서 읽는다(`tools/local-extract/char_points.py skin_prefabs` — 스킨 모델을 뽑은 클라에서, 묶음이나 프리팹이 없으면 멈춤).
  - 키 표: `anim_keys.py`가 `.cache/anim-keys.json` `skins[스킨 키] = { owner, keys, mix }`(SpineAnimator `_animations`·`_mixSettings`, 기본의
    `DefaultSkin`과 같은 읽기)에 쓴다. 312벌 중 15벌이 기본과 다른 표다. 스킨 모델의 역할(`anims`)은 `keyRoles({ ...ops[주인], skin: skins[키] }, <그 스킨
    골격의 클립>)`로 만든다(아래 「스킨 렌더 게이트」의 「모델 기록의 형식」).
  - 부착점: `char_points.py`가 `public/assets/local/fx/skin/skin-points.json` `{ 스킨 키: points.json과 같은 기록 }`(git 밖)에 쓴다. 312벌 중 274벌이 기본과
    다르다(뼈 이름·자리).
  - 이펙트: 스킨 프리팹의 `CharacterSkinHooker`가 이펙트 키를 스킨 것으로 바꾼다(`_replaceEffectPairs`, `TryHookEffect` — 스카디 더 커럽팅 하트
    `boc#4`: `skadi2_skill_01_hit` → `skadi2_skill_01_hit_boc#4`, 공통 키 `common_char_birth_01`도). `_useFakeProjectile`이면 투사체 키를 그리는 것·판정하는
    것·총구 점으로 나눈다(`_fakeProjectileConfigs`, `TryHookProjectile`). `fx_extract.py --skin-pairs`가 `public/assets/local/fx/skin/skin-effects.json`
    `{ skins: { 스킨 키: { owner, effects?: { 원래 키: 스킨 키 }, projectiles?: [{ from, graphic, logic, muzzle }] } } }`에 쓴다. 246벌이 이펙트 4,009쌍,
    115벌이 투사체를 바꾸고, 52벌은 훅이 없어 기본 이펙트다. 한 키가 두 이펙트로 짝지어지면 멈춘다. 바꾼 이펙트 프리팹은 아래 「스킨 이펙트 프리팹」.
  - 스킨 이펙트 프리팹(2026-11-17, 관리자 결정 — 스킨 전용 소재는 스킨 데이터 묶음, 기본 이펙트와 같이 쓰는 것은 공통 그대로): `fx_extract.py --skin-effects`가
    `skin-effects.json`의 바꾼 이펙트(`effects` 값)와 가짜 투사체가 그리는 프리팹(`projectiles[].graphic` 투사체 키의 `_mainEffect`, `[uc]projectiles.ab`)을
    스킨 모델을 뽑은 클라에서(없으면 다른 클라) 뽑는다. 스킨 이펙트는 기본 이펙트와 같은 묶음(`battle/prefabs/effects/<주인>.ab` — `skadi2.ab`에
    `skadi2_skill_01_hit_boc#4`)에, 소환물 것은 소환물 팩 `pkgrps/btl_pfb_fx_token_0~3.ab`에 있다. 어느 팩에 있는지는 두 클라 팩의 컨테이너에서 찾고
    `.cache/fx-prefab-names-<클라>.json`에 팩마다(크기·시각) 둔다(처음 두 클라 약 10분, 그 뒤 바뀐 팩만). 프리팹이 이름으로 만드는 프리팹도 같이 뽑는다
    (`--prefab` 추출과 같음). 자리는 기본 묶음 폴더와 따로인 `public/assets/local/fx/skin/`: `<묶음>/<file_name(이름)>.json`(`#` → `-`, 소환물 팩은 팩 파일 이름
    `btl_pfb_fx_token_0` 폴더), 그 목록 `skin/index.json`(기본 `index.json`과 같은 `bundles`·`sources`·`emitted` + `tex`·`mesh`), 스킨만 쓰는 텍스처·메시
    `skin/tex/`·`skin/mesh/`(그 텍스처의 반복 방식은 `skin/tex/wrap.json`). 기본 정리(`run`이 기본 묶음 폴더의 `VARIANT_RE` 이름을 지움)와 `index.json bundles`
    (`fxmap.js effectGroups`)는 이 폴더를 보지 않는다. 기본 이펙트도 쓰는 텍스처·메시(공통 `fx/tex`·`fx/mesh`에 이미 있는 파일)는 다시 쓰지 않는다 — 스킨
    프리팹의 `img`·`mesh` 이름이 `skin/index.json` `tex`·`mesh`에 있으면 `skin/` 아래, 없으면 공통이다. 리소스 목록은 `fx/skin/`을 `packs.skin`에 넣는다
    (`tools/build-browser-resources.mjs`). `skin-effects.json`에는 `files`(프리팹 이름 → `fx/` 아래 경로 `skin/<묶음>/<파일>.json`; 짝의 이름이 프리팹과
    대소문자만 다르면 그 이름도), `projectileEffects`(그리는 투사체 키 → 그 프리팹 이름들, 그리고 행마다 바뀌는 투사체 `from` 키 → 그 `_mainEffect` — 2026-11-17, 렌더가 어느 궤적을 바꾸는지 찾는 데 씀, 기본 이펙트라 다시 뽑지 않음), `missing`(어느 클라에도 없는 이펙트, `_mainEffect`가 없는 그리는
    투사체 키)을 더한다(`--skin-pairs`가 다시 써도 남음 — 짝이 바뀌면 `--skin-effects`를 다시). 어느 쪽에 둘지는 `place_skin_files`가 지킨다: 기본 이펙트 JSON이
    가리키는 파일은 공통, 스킨 이펙트 JSON만 가리키는 파일은 `skin/`, 바뀌면 옮김(반복 방식 줄도), 아무도 안 가리키는 `skin/` 파일은 지움 — `--skin-effects`
    끝과 `--prune`(공통 쪽 지우기도)이 부른다. 2026-11-17 결과: 프리팹 4,307개(이름으로 만드는 것 포함, 그중 기본 이름 263개 2.9 MB — 259개는 기본 목록에도
    있으나 스킨 폴더가 혼자 서도록 같이 둠) 82.7 MB, 스킨 전용 텍스처 2,383장 29.3 MB, 메시 762개 5.2 MB, 합 117.6 MB(목록 7,454항목); 네 프로세스
    (`--shard K/4`, 그 뒤 `--skin-finish`)로 약 10분. 어느 클라에도 없는 짝 2개(마운틴 `marthe#13`의 `f12yin_skill_02_buff_B_01_marthe#13`·
    `f12yin_skill_03_buff_02_B_01_marthe#13`), `_mainEffect`가 없는 그리는 투사체 19키, 8벌(위셔델 `sale#14`과 그 소환물, 블레이즈 디 이그나이팅 스파크
    `nlc#1`·`winter#5`, 메테오 `epoque#10`의 `projectile_arrow_graphic`, 혼 `epoque#59` — 쏜즈 더 로드스타의 `projectile_chr_thorn2_s3_polygon_graphic`도 —, 르무엔
    `ambienceSynesthesia#7`, 레코드키퍼 `yun#12`. 공식 클라에서 확인(2026-11-17, 두 클라의 `[uc]projectiles.ab`): 19키 모두 `_mainEffect`가 빈 값이고
    다른 어느 구성 요소에도 이펙트 이름이 없다 — 18키는 빈 `Body`뿐이라 아무것도 그리지 않고, `projectile_arrow_graphic`만 `Body`에 SpriteRenderer(화살 그림)가 있다.
    그 행이 바꾸는 투사체(`from`)도 21행 중 19행은 `_mainEffect`가 없어 기본과 스킨이 똑같이 그리지 않는다(화살도 기본 `projectile_arrow`처럼 우리 절차 화살).
    남는 둘 — 혼 `epoque#59`의 `projectile_chr_thorn2_s3_polygon`(기본 `thorn2_skill_03_line` 줄)·르무엔 `ambienceSynesthesia#7`의 `projectile_chr_lemuen_s3`(기본
    `lemuen_skill_03_crosshair_range`)의 그리는 투사체도 아무것도 그리지 않는다(공식 클라에서 확인, 2026-11-17, EN `[uc]projectiles.ab`의 구성 요소 클래스):
    `Selector` 자식은 판정 범위·대상 거르기뿐이다 — 쏜즈 것은 `Thorn2PolygonRange`·`AdvancedSelector` 둘·`BoxCollider2D`, 르무엔 것은 필드 없는
    `RootTileSelector` — 렌더러가 없다. 기본의 줄은 루트의 `Thorn2S3Renderer`(`_mainEffect`)로, 기본과 판정 투사체(`_logic`)에는 있고 그리는 투사체에는 없다.
    둘 다 바뀌는 일이 없다: 혼은 쏜즈 더 로드스타의 투사체를 쏘지 않고, 르무엔 S3이 쏘는 것은 `projectile_chr_lemuen_s3_aim`(`data/chess.json` 스킬 셋째
    `key`)이라 어느 행도 바꾸지 않는다 — 그 조준 원은 기본 조준 투사체의 `_mainEffect`이고 스킨 짝(`lemuen_skill_03_crosshair_range_ambienceSynesthesia#7`)으로
    바뀐다(아래 「렌더가 스킨 유닛에 쓰는 것」의 만든 쪽).
  - 전투 시간은 기본 모델만: `attack_timing.py`의 `clip`은 `client_path.skin_keys()`(기본 표만)로 푼다. 스킨 표가 거기 섞이면 스킨이 전투를 바꾼다.
- 렌더가 스킨 유닛에 쓰는 것(2026-11-17, `public/js/render/fxskin.js`·`fxgame.js`): 렌더 게이트가 스킨으로 그린 유닛(`render/units.js skinKey` — 게이트의
  답 `{ key }`, 소환물은 자기 스킨 키)은 그 스킨의 표를 쓴다. 두 표(`skin-effects.json`·`skin-points.json`)는 스킨 묶음 폴더 `fx/skin/`에 있어(`packs.skin`) 스킨
  데이터를 고른 사람만 받고, 이펙트 층은 스킨으로 그린 유닛이 처음 나올 때 한 번 받는다(그런 유닛이 없으면 요청하지 않음).
  - 부착점: `ptsOf`가 그 스킨 키의 `skin-points.json` 기록을 먼저 쓴다(표가 오기 전에는 기본 모델의 것).
  - 이펙트: 그 유닛이 주인인 이펙트는 스킨 짝(`effects`)의 이름으로 튼다 — `play`(시전·타격·버프, 타격은 공격한 유닛 기준), `spawn`(주인 `owner`가 그 유닛일
    때, 배치 이펙트 `common_char_birth_01`도), `playStatus`·`playOnce`(그 유닛이 건 것 — 아래 「만든 쪽」), 궤적. 고르기(이름 규칙·바인딩·모드 표)는 기본 이름으로 하고 불러올
    때만 바꾸므로 기록·고르기는 기본과 같다. 기본 묶음에 없는 이름은 `skin-effects.json files`의 `fx/skin/<묶음>/<파일>.json`에서 읽고(`skinAt`, `lib.load` 한 곳),
    스킨 프리팹이 이름으로 만드는 프리팹도 같은 길(스킨 폴더 → 없으면 그 이름이 있는 기본 묶음). 스킨 전용 텍스처·메시는 `FxLibrary.skinFiles`가 `skin/index.json`
    `tex`·`mesh`로 가려 `fx/skin/tex|mesh/`에서(반복 방식은 `skin/tex/wrap.json`).
  - 만든 쪽(2026-11-17, 공식 클라에서 확인): 클라는 이펙트를 그것을 만든 쪽으로 바꾼다 — `BattleController.CreateEffect`의 모든 꼴이 출처(`source`)의
    `TryHookEffect`(캐릭터 → 애니메이터 → `CharacterSkinHooker`)를 부르고, 버프 이펙트의 출처는 버프의 `source`(`Entity.AddBuffEffect`), 투사체는
    `CreateProjectile`이 출처의 `TryHookProjectile`로 가짜 투사체를 나누고(판정 것은 `_fakeMuzzlePoint`에서, 그리는 것을 그 위에 붙임) 본체 이펙트도 투사체의
    출처로 바꾼다(`Projectile._CreateMainEffect`). 그래서 스킨 유닛이 적에게 거는 상태 이펙트는 그 스킨의 것이고, 남이 스킨 유닛에게 건 것은 기본이다.
    렌더: 상태 이펙트는 건 쪽(`render/fxstatus.js` — 상태의 `statusSource` `id`, `syncStatusFx`가 `statusOn`·`statusOnce`의 `src`로 넘김; 건 쪽이 판을 떠났으면
    기본)의 스킨, 건 쪽이 없는 것(플래그 상태·시뮬레이션이 건 쪽 없이 보내는 상태·발동 준비 이펙트)은 가진 쪽의 것. 그래서 키트가 다른 유닛에 거는, 화면에 보이는
    버프·상태는 `source`를 싣는다(2027-01-01 — 틴맨 S2 회복, 실버애쉬 더 레인프로스트 S1 방벽, 레코드키퍼 S2, 르무엔 수배, 엑시아 더 뉴 커버넌트 S2 방벽·재능 2가
    기본 이펙트로 나왔음; 재발 방지: `eslint.config.js`의 키트 규칙). 공격 없이 쏘는 스킬 투사체(`skillShotOut`:
    메테오 S2·클리프하트 S2·틴맨 등)는 쏜 오퍼레이터의 스킨 짝·가짜 투사체(그림 없으면 날리지 않고 닿음만), 그 닿음 구역 이펙트(`zoneFx`)도; 르무엔 S3의 조준·표식·포탄도
    르무엔의 것(`spawn` `hook`). 키트 이벤트가 `owner` 없이 또는 대상을 `owner`로 띄우는 이펙트도(2026-11-17) 만든 쪽을 `hook`으로 넘긴다: 키트 공식 이펙트
    계획(`officialKitFx` — 대상 위·지점의 이펙트, 날아가는 탄, 줄, 작살, 준비 이펙트, 유닛이 떠날 때의 끝 이펙트)은 그 계획의 오퍼레이터, 선발 키트 이벤트(클레멘티아·
    켈시 에스페란타·탈룰라·안젤리나 더 멜로우 위시 등 `pickFx`, 위(余)의 막힌 탄·텍사스 디 오메르토사의 검비·위셔델의 폭발·리드 더 플레임 섀도우의 灼痕 폭발)는
    그 사건의 오퍼레이터, 공격 중의 대상 이펙트(`pendingHit`)·드론·연쇄 번개 줄·줄 이펙트(`startLine`: 쏜 쪽)·늑대 무리(비질의 늑대 소환물 — 그 소환물 스킨
    `epoque#27`이 `vigil_token_*`을 바꿈)·왕(望)의 던지기·바둑돌 폭발 대상 이펙트는 각각 쏜 쪽·그 늑대·왕·그 돌, 아군이 쓰러질 때의 이펙트는 쓰러진 유닛 자신.
    막기 이펙트는 공식 표대로 출처가 있는 층만: `BlockDamage`는 `_useSource`일 때만 출처(`_sourceType`)를 넘기고 기본 `common_buff_parry_01`에는 출처가 없다 —
    이 모드에서 출처가 있는 것은 머드락 `mudrok_t_1[shield_a/b/c]`(BUFF_OWNER)·페넌스 `judge_t_1`(SOURCE, 자기 버프)이라 둘 다 가진 쪽(`buff_template_data`, 공식
    클라에서 확인); 실버애쉬 더 레인프로스트의 `shield` 템플릿은 출처 없음. 넘기지 않는 갈래(만든 쪽이 주인이거나, 적·맵 것이거나, 사건에 건 쪽이 없는 마비·원소 폭발, 이펙트가
    만드는 자식 이펙트, 모드 템플릿 이펙트 — 어느 스킨 짝에도 템플릿 키가 없음)는 시험의 목록에 이유와 함께 있다. 왕의 돌 이펙트(`playAt`)는 `spawn`을 거치지 않아
    스킨을 보지 않는다(왕 스킨 짝 없음). [화면 미확인: 만든 쪽 훅]
  - 투사체: 궤적 이름이 어떤 행의 `from` 투사체의 `_mainEffect`이면 그 행의 그리는 투사체(`graphic`)의 `_mainEffect`를 그 스킨 짝으로, `_fakeMuzzlePoint`
    (MountPointType, `shotFrom`의 `mount`)에서 쏜다; 그리는 투사체에 `_mainEffect`가 없으면 그 궤적은 그리지 않는다(절차 투사체도 없음). 362행 중 344행이 바꿀
    궤적을 안다(나머지 18행은 바꾸는 투사체에 그림이 없음). [화면 미확인: 스킨 이펙트·부착점·총구]
- 재발 방지: 스킨의 주인은 `test/local-extract-skins.test.js` 「skin_rows: a record that names a character template」·「every skin the official
  table gives … none dropped silently」(공식 표가 주는 스킨이 전부 `skins.json`의 `skins`나 `missing`에 있음)와 `test/i18n-data.test.js` 스킨 이름 시험;
  원인 제거 — `tools/local-extract/skin_extract.py` `file_name`이 모든 출력 이름을 만들고 모르는 글자에서 멈춤; 저장소 폴더는
  `tools/fetch-skin-models.mjs`가 트리에서 찾고 모르는 경우(후보 둘)에 멈춤(손 별칭 표 없음); 그림 파일은 `tools/fetch-skin-art.mjs`가 스킨 표의 id로 트리에서
  찾고 모르는 스킨·이름 규칙 없는 글자·대소문자만 다른 두 파일에서 멈춤. 목록 생성(추출 모델·아바타·초상화 빼기·`models.json`·`art.json` 싣기·두 번 적힌
  경로에 멈춤·`packs`)과 일러스트 알파(뽑힌 일러스트 전부가 투명 화소를 가짐)는 `test/local-extract-skins.test.js`, 받을 목록·지울 목록 나누기와 폴더·그림 찾기는
  `test/resource-packs.test.js`; 스킨마다 따라오는 키 표·부착점·이펙트 짝(모든 스킨 모델에 줄이 있음, 짝 충돌에 멈춤, 전투 시간은 기본 표만)과 스킨 이펙트 프리팹(뽑을 것 고르기·
  `skin/` 자리·`place_skin_files`, 뽑힌 것 전수: 모든 짝이 `files`나 `missing`에 있고 그 텍스처·메시가 적힌 쪽 폴더에 있음)은
  `test/local-extract-skin-dims.test.js`; 렌더가 쓰는 것(짝·파일·그리는 투사체, 스킨 없는 유닛은 표를 안 받음, 배치 이펙트가 스킨 것, 만든 쪽 — 공격 없이 쏘는 스킬 투사체·건 쪽의 상태 이펙트·키트 이벤트 이펙트와 막기, `spawn` 호출 전수가 `hook`을 넘기거나 이유 목록에 있음, 스킨 폴더의 텍스처·메시,
  추출된 행 전수가 바꿀 궤적을 앎)은 `test/render/fx-skin.test.js`, 스킨 프리팹의 셰이더 변형은 `test/render/fx-program-variants.test.js`(기본 묶음과 같이 훑음).

- 새 오퍼레이터의 스킨을 뽑고 `fetch-skin-art.mjs`를 다시 안 돌리면(2026-11-29 관리자 제보: 선발 나란투야·골든글로우·네크라스·이프리트의 스킨 10개와 네크라스 소환물 스킨 둘) `art.json`에 그 스킨이 없어 고르기 화면 초상화가 기본 초상화로 그려졌다. 원인 제거: `tools/build-browser-resources.mjs`가 `skins.json`의 스킨 중 `models.json`·`art.json`의 `skins`에도 `missing`에도 없는 것이 있으면 그 도구 이름과 함께 멈춘다(고정 커밋 `--ref`로 다시 돌리면 다른 항목은 그대로).
- 이미 뽑힌 오퍼레이터의 새 스킨만 넣을 때(2026-12-29, CN 2.8.01 표의 헬라그 `snow#9`·키치세이 `epoque#61`, CN 12-17 자원 표의 로고스 `sale#21`·아스카론 `sale#21`, 그리고 2026-11-16에는 프리팹이 없어 `missing`이던 아스트젠 더 라이트체이서 `char_1047_halo2@striker#4`): 스킨 표(`.cache/gamedata/excel/skin_table.json`)를 올린 뒤
  `skin_extract.py --id` → 키 표(`anim_keys.py --cn … --out <임시 파일>`로 뽑아 새 스킨의 `skins` 줄만 `.cache/anim-keys.json`에 옮김 — 전체를 다시 쓰면 다른 브랜치가 뽑은 오퍼레이터가 빠진다) → `fetch-skin-models.mjs`·`fetch-skin-art.mjs`(고정 커밋이 새 스킨보다 오래되면 새 커밋을 `--ref`로) → `char_points.py --id` →
  `fx_extract.py --skin-pairs --id-owner` → `fx_extract.py --skin-effects --id-owner`(`--game`·`--cab-index`는 EN 것, CN은 `SP_CLIENT_CN`·`fx-cab-index-cn.json`으로 저절로 — CN 클라가 갱신된 뒤면 그 색인을 먼저 다시 만든다; 그 주인의 스킨 이펙트만 뽑고 마무리까지, 다른 스킨의 파일은 그대로) →
  `build-browser-resources.mjs`.
- 표가 프리팹보다 먼저 온다: 스킨 표에 있어도 클라에 `skinpack/<주인 ID>.ab`가 없으면 `skins.json` `missing`(`no client has its prefab`)에 남고 고르기 화면에 안 나온다. CN 클라가 갱신된 뒤에는 새 표의 스킨만이 아니라 이 `missing`도 다시 본다
  (`striker#4`는 11월 하순 클라에 들어왔는데 표에 없던 스킨만 세어 12-31까지 빠져 있었다).
- 좌우·앞뒤 사본(2026-12-31): 스킨 이펙트의 `SwitchableRightEffect`(`right`)·`SwitchableBackEffect`(`back`) 사본도 스킨 폴더에 있다. 전에는 둘이 빠졌다 — 추출이 `right` 짝을 따라가지 않아 27개가 없었고
  (`fx_extract.py side_twin`), 렌더 `startBack`이 기본 목록(`index.json`)만 봐서 뽑혀 있는 뒷면 사본도 만들지 않았다(`fxgame.js hasOther`: 무작위 고르기·방향 사본과 같은 확인 하나). 돌아서면 원본은 멈추는데 사본이 없어 그쪽을 보는 동안
  이펙트가 사라졌다. [화면 미확인] 재발 방지: `test/local-extract-skin-dims.test.js` 「every paired skin effect has its file」(뽑힌 스킨 이펙트 전수의 사본), `test/render/fx-side-switch.test.js` 「startBack makes the copy a skin prefab names」.

## 스킨 렌더 게이트 (2026-11-16 — 스킨은 표시 전용, 받지 않은 사용자에게는 남의 스킨도 기본 모습)

- 무엇: 아군 유닛이 플레이어가 고른 스킨(`UnitInfo.skin`·정비 `pieceView.skin`, 소환물은 주인 오퍼레이터의 스킨 ID)으로 그려질지를 모델을 받기 전에
  정한다(`public/js/render/skin-gate.js`, `render/units.js UnitView._skinModel`). 리소스 워커는 목록에 있는 파일이면 무엇이든 받으므로, 막는 곳은 워커가
  아니라 모델 로더 앞이다 — 게이트를 통과하지 못한 스킨의 파일은 아무도 요청하지 않는다.
- 스킨으로 그리는 조건(모두): ① 이 플레이어가 스킨 데이터를 골랐고(`resources.js resourcePacks().skin`) 두 목록 `local/spine/skin/models.json`·`skins.json`이
  캐시에 있다. ② 자기 유닛이거나(`ownerId`가 자기 플레이어 ID, 정비 구역 말은 `mine`) 설정 「다른 플레이어 스킨」(`otherSkins`, 기본 켬)이 켜져 있다. 정찰한
  팀원 보드와 전투의 팀원 유닛은 남의 유닛이다. ③ 그 유닛이 그 스킨을 입는다: 스킨의 `owner`가 그리는 몸(`spine`, 없으면 `defId` — 보충 대체 몸·선발 고른
  오퍼레이터)이거나, 소환물이면 스킨의 `tokens[소환물 ID]`가 가리키는 소환물 스킨. ④ 모델 기록이 다 있다: 있는 면(Front, Back)마다 페이지, 페이지 종류
  `pma`, 그 스킨 자기 키 표 `anims`. ⑤ 두 면의 skel·atlas·페이지가 모두 목록 해시대로 캐시에 있다(`resources.js resourceCached`). 하나라도 아니면 기본 모델.
- 장면 단위: 판단은 장면(정비, 전투, 정찰한 보드 — `render/app.js`가 `enterPrepMode`·`enterBattle`에서 `scene()`)이 시작될 때의 목록·설정·캐시로 하고,
  한 유닛은 한 번만 판단한다(앞·뒤 모델 바꾸기·다시 받기에도 그대로). 전투 도중 받기가 끝나거나 설정을 바꾸면 다음 장면부터. 정비 구역에서 자기 말의 스킨을
  바꾸면 그 말을 다시 만든다(prep 서명에 `skin`).
- 첫 장면 전에 목록(2026-11-17 고침, 관리자 제보 「싱글에서 포기하고 다시 들어가면 기본 스킨」): 장면 단위라 필드의 첫 장면(1라운드 정비)이 목록보다 먼저
  시작하면 그 장면 전체가 기본 모습이다. 예전에는 필드(경기마다 새로 만듦)마다 게이트가 목록을 다시 받았고 첫 장면을 기다리지 않아, 캐시가 따뜻한 두 번째
  경기부터 필드가 더 빨리 열리며 첫 정비가 기본 모습이었다(고른 값은 브라우저 `sp.pref.skins`·서버 세션·좌석·경기에 그대로 있었다 — 저장 문제가 아님).
  이제 `createFieldView`가 뷰를 돌려주기 전에 `skinGate.ready()`를 기다리고(`waitStep('skins')`, 1.5초 상한 — 다른 대기와 같이 마감에 맞춤), 게이트의
  `ready()`는 `resources.js resourcesKnown`(목록·캐시 기록을 읽음 — 새로 고침 직후 열린 필드도) 뒤 목록 받기까지 기다린다. 두 목록은 페이지가 한 번 받아
  다음 필드에도 쓴다(`pageSkinLists`, 실패하면 다음에 다시).
- 스킨 모델이 받기에 실패하면 그 면의 기본 모델로 그린다(항목의 `fallback`). 스킨에 Back 모델이 없으면(312벌 중 52) 위를 봐도 스킨 Front로 그린다(기본 모델의
  Back 없는 오퍼레이터와 같은 규칙). 쓰러짐 길이·소환물 모드 표도 그린 모델의 항목에서 읽는다.
- 모델 기록의 형식: `models.json skins[스킨 키].front|back` = `{ skel, atlas, pages, pma, anims, animations, events, hits, bounds }`, 필드는
  `data/assets.json` 모델 항목과 같은 뜻. 생성 단계 `tools/fetch-skin-models.mjs sideFields`가 받은 fexli 파일에서 채운다(2026-11-16):
  - `pma`: 페이지마다 `tools/assets/spine.mjs premultipliedPage`로 잰다. fexli 페이지는 두 종류가 섞여 있고(311벌 571면 중 premultiplied 291·straight 280)
    atlas에 `pma:` 줄이 없어 이름·손 규칙으로 정할 수 없다. 한 면의 페이지가 서로 다른 종류면 멈춘다(지금은 모든 면이 페이지 하나). 받는 쪽은 기본 모델과 같다:
    `pma`면 페이지를 그대로 풀고(`assets.js` 「premultiplied 페이지 읽기」), 아니면 PIXI 읽기.
  - `animations`·`events`·`hits`·`bounds`: 그 스킨 자기 fexli 골격(`tools/assets/skel.mjs parseSkel`, 페이지 영역은 그 atlas).
  - `anims`: 기본 모델과 같은 한 길(`tools/assets/spine.mjs modelAnims` — 이름 추측 → 클라 키 → 손 표 `anim-overrides.mjs` → 모드 공격)에 그 스킨 자기 키 표
    (`.cache/anim-keys.json skins[스킨 키]`)를 넣는다. 주인의 기본 키 표는 빌리지 않는다: 키 표가 다른 15벌 중 11면의 역할이 달라진다(프틸롭시스 `yun#4` S2가
    `Attack_Start/Loop/End`, 토가와 사키코 `avemujica#1` S2 A·B가 바뀜 등). 스킨 키 표가 없거나 주인이 다르면 멈춘다. 스킬 번호는 주인의 `data/assets.json`
    기본 항목이 푼 번호(소환물은 0). 기본 모델 451개에 같은 함수를 돌리면 커밋된 `anims`와 모두 같다.
  - fexli atlas에 `size:` 줄이 없는 것은 pixi-spine의 atlas 읽기가 페이지 텍스처 크기로 채운다. [화면 미확인: fexli atlas 머리, 페이지 두 종류, 「다른 플레이어 스킨」 끄기, 받는 중 기본 모습]
- 타격 시점: 시뮬레이션은 기본 모델만 잰다. 뷰는 그린 모델 자기 OnAttack에 휘두름을 맞추므로(`render/spine.js swing`) 스킨 클립 길이가 달라도 타격은 같은
  박자다. 스킨마다 `test/sim/attack-clip-view.test.js`와 같은 대조를 돌린다(오퍼레이터 스킨 265벌의 공격 733개): 뷰가 트는 스킨 클립의 길이·타격이 시뮬레이션
  기록과 같아야 하고, 다른 것은 그라벨 `winter#2` 일반 공격(0.967 → 1.0초, OnAttack 0.4 같음) 하나뿐이라 예외 목록에 이유와 함께 둔다.
- 재발 방지: `test/render/skin-gate.test.js`(고르지 않음·설정 끔에서 스킨 파일을 묻지 않음, 파일 하나 빠지면 기본, 도중에 받아도 다음 장면부터, `ready()` 뒤
  첫 장면은 스킨·페이지가 목록을 한 번만 받음 — 필드가 기다리는 것은 `test/render/mount-deadline.test.js`의 `skins` 대기, 기록이 모자라면 기본, 소환물 스킨, 유닛이 게이트의 모델을 받고 실패하면 기본으로, 디스크 목록의 소환물 스킨·파일이 서로 맞음); 그리기 필드는 원인 제거 —
  생성 단계가 페이지·골격·스킨 키 표에서 읽고 스킨 키 표가 없거나 페이지 종류가 섞이면 멈춤(`test/resource-packs.test.js` 「sideFields」); 스킨 공격의
  타격은 `test/sim/attack-clip-view.test.js` 「every operator skin's attack」(스킨 모델 목록이 없으면 건너뜀).

## 캔버스 텍스처가 투명하게 올라감 (제보 #27·#28, 2026-11-23)

- 증상(2.0.9, 안드로이드 Chrome·Adreno 830, 3D 켬·화면 품질 높음, 규정 솔로): 아군·적의 HP·SP 막대가 없고(판만 보여 적이 「HP 0」처럼 보임), 대미지
  숫자가 안 보이고, 유닛이 많아진 뒤 오퍼레이터 모델이 여러 오퍼레이터 그림의 콜라주로 깨진다. 이미지에서 올린 모델·보드·바 판(`sprite_bg`)은 멀쩡했다.
- 세 증상을 묶는 원인은 캔버스를 원본으로 만든 텍스처만 투명하게 올라가는 것으로 본다 [추정·화면: 같은 GPU가 없어 재현 못 함, 제보 영상과 진단 보고만 봄].
  바의 채움은 `Texture.WHITE`에 색을 입힌 스프라이트(`hud-bars.js`)이고, 임포스터 아틀라스(`impostor.js`)는 칸을 `Texture.WHITE` 지우개(ERASE)로
  지우며(지우개가 투명하면 비운 칸에 앞 그림이 남는다 — 임포스터는 스파인 수가 많을 때만 켜져 「일정 시간 뒤」), 대미지 숫자는 캔버스에 그린
  `BitmapFont`(`num-official.js`)다. PIXI 7의 `Texture.WHITE`는 16×16 캔버스다. Chrome은 2D 캔버스의 컨텍스트를 잃었다가 빈 캔버스로 돌려줄 수
  있고, 전장을 새로 띄울 때마다 새 렌더러가 그 캔버스에서 다시 올린다.
- ① `Texture.WHITE`를 버퍼로(`render/app/pixi.js installBufferWhite`, `ensurePixi`가 전장보다 먼저 건다): 같은 16×16 불투명 흰색, `alphaMode` PMA(버퍼
  기본값 NPM이면 바와 이미지 판이 번갈아 블렌드 상태를 바꿔 HUD 배치가 끊긴다), `_WHITE` 자리를 바꿔 `Graphics` 채움 같은 PIXI 기본값도 같은 것을 읽는다.
  `destroy`를 막는 것은 PIXI 자기 흰색과 같다. 그림은 그대로: `overload` 장면(아군 바 20개) 캔버스 흰색과 픽셀 차 0, 그리기 호출 1회 그대로.
- ② 진단 보고: `render:` 줄에 전장 PIXI 컨텍스트 소실 횟수(`pixi context lost Nx`)와 업로드 자가 진단(보고를 복사할 때 한 번, `render/app/gl-check.js`) —
  `upload white <버퍼 흰색 알파> canvas <지금 만든 흰 캔버스의 알파>`(255/255 = 둘 다 올라감, `canvas 0` = 새 캔버스도 투명 = GPU 쪽),
  `font pages N (M blank)`(대미지 숫자 글꼴 페이지 중 지금 CPU 쪽이 빈 것 = 2D 컨텍스트를 잃고 빈 채로 돌아온 것). `render events:`에 `pixi lost`·
  `pixi restored`, PIXI가 만든 캔버스(`pixi canvas`)·`textures.js makeCanvas`(`hud canvas`)의 `canvas lost`·`canvas restored`(같은 사건이 이어지면 한 칸에
  `xN, last …`), `time:` 줄과 앞 페이지 줄에 페이지가 숨은 횟수(`hidden Nx, last …`).
- 대미지 숫자 글꼴(캔버스에 그리는 `BitmapFont`)을 어떻게 할지는 ②가 담긴 다음 보고를 보고 정한다.
- 재발 방지: `test/render/buffer-white.test.js`(실제 PIXI 번들로 `ensurePixi` 뒤 `Texture.WHITE`가 버퍼·PMA·16×16·불투명, `Graphics` 기본값),
  `test/render/initialization.browser.test.js`(실제 렌더러의 업로드 자가 진단 255/255), 보고 줄은 `test/diag.test.js`·`test/diag-page.test.js`.

## 소환물의 뒷모습·아랫모습 (2026-12-11, 공식 클라에서 확인)

- **무엇**: 소환물도 보는 방향의 모델로 그린다. 전에는 추출과 화면이 앞 모델(프리팹 `FaceSwitcher`의 `Front` 렌더러)만 다뤄, 파죰카의 '타자기'(`token_10026_bgsnow_subbow`)를 위로 놓아도 앞모습이었고 아래로 놓아도 평소 클립이었다(관리자 제보).
- **공식**: 방향이 있는 소환물의 프리팹은 오퍼레이터와 같은 `CharacterAnimator`에 `_front`·`_back`, 세 면이면 `ThreeFaceAnimator`에 `_down`까지 둔다.
  - 위를 보면 `_back`. 뒤 모델이 있는 소환물 9종: '타자기', 위디의 공학용 저수포, 카제마루의 종이 인형, 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`), 제시카 더 리버레이티드의 기동 방패, 크롤러호 - 방호 유닛, 네크라스의 「비탄의 하인」, 클로저의 지휘 센터, 메커니스트의 구조성 원리. 방향 없이 놓는 것도 공격이 위로 돌면 뒤 모델이다(「공격 방향」).
  - 세 면(글룸핀서호 - 프로토타입뿐): 배치 때는 `FaceSwitcher.StartSwitch`(즉시)가 네 방향을 그대로 넘겨 위 = 뒤, 아래 = `_down`, 좌우 = 앞. 그 뒤에 돌면(`_DoSwitchFaceInternal`) 위·아래 절반(`m_currentUOrD`)만 넘기므로 위가 아니면 모두 `_down`이다(`ThreeFaceAnimator._SetFourDirection`).
  - '타자기'에는 아랫면 모델이 없고, 아래로 배치되면 버프 `bgsnow_subbow_direction`이 모드를 `Default[D]`로 바꿔 `Start_Down`·`Idle_Down`·`Attack_Down`을 튼다(S3 동안은 `S3[D]`, 같은 클립). 그 능력이 `_attachPassiveBuffsOnDummy`라 정비 때도 같다. 이펙트 쪽은 fx.md 「소환물의 공격 이펙트」 아래 방향 모드.
  - 공학용 저수포는 공격 능력과 스킬 `sktok_weedy_token`의 `_downAnimKey`(`Attack_Down_Loop`·`Skill_Down`, `_faceToTarget`)로 아래를 볼 때 다른 클립을 튼다.
- **구현**: `extract.py SPINE_FACES`가 프리팹의 `Back`·`Down` 렌더러를 `spine/token/<id>/back|down/`에 뽑고, 매니페스트 `spineLocal.back`·`.down`에 그 메타데이터가 온다(소환물 목록을 손으로 적지 않는다). 스킨 소환물은 `skin_extract.py` → `fetch-skin-models.mjs`가 같은 면을 싣는다. 아래 클립은 `anim_keys.py`가 읽어(`downMode`, `skills`) `anims.downMode`·역할의 `down`이 된다. 화면은 `units.js _wantsBack`·`_wantsDown`·`_syncDownMode`, 세 면 규칙은 `face-turn.js`의 `third`. 면 파일이 없는 추출물(옛 추출)에서는 앞 모델 그대로다. 총구 같은 모델 점은 지금 선 모델의 것(`points.json` `F`·`B`·`D`)을 쓴다(`fxpoints.js drawnFace`; 아랫면 `D`는 2026-12-31부터 — 전에는 아래 골격에 없는 앞 본을 찾다가 프리팹에 저장된 자리로 떨어졌고, 점을 따르는 이펙트는 점이 없는 것으로 보았다).
- 재발 방지: 원인 제거 — 면은 프리팹의 렌더러에서, 아래 모드·클립은 버프 템플릿과 능력 키에서 읽는다. 화면이 고르는 길은 `test/render/token-faces.test.js`(면이 있는 모든 소환물 × 네 방향).

## 거대 보스가 차지하는 칸 (2026-12-22, 관리자 제보 「보스 라운드 준비 단계의 빨간 칸」, 공식 클라에서 확인)

- 공식: 빨간 빗금 칸은 보스의 공격 범위가 아니라 **거대 보스가 차지하는 칸**(그 칸에 닿는 공격이 보스를 맞힌다)이다. 적이 나올 때(`BattleController.OnBossEnter`)
  그 적이 거대 보스(`EnemyGiantBoss`, `isGiantBoss`)이고 `_disableRenderLocateRange`가 꺼져 있으면 `GridRangeDrawer.RecordGiantBossLocateRange`가 그 적의
  `_locateRange`를 기억하고, 그 적이 끝나면(`OnEnemyFinished`) 지운다. 유닛의 범위를 켤 때마다(`TurnOn`, 스킬 범위 `TurnOnSkill`도) 그 칸을 `_locateRangeColor`
  (1, 0, 0)로 함께 그리고, 범위가 둘 이상 겹친 칸은 `_overlapRangeColor`(1, 0.282, 0) 한 색으로 그린다. 빗금 그림·투명도·흐름은 공격 범위와 같은 머티리얼 하나
  (`range_material`)라 꼴이 같고 색만 다르다. 준비 단계의 적 미리보기(`AutoChessEnemyPreviewManager`)도 진짜 적을 세우므로 준비 단계와 전투에 똑같이 나온다.
- 칸: `EntityLocateRange.CheckTargetIn` — 칸 가운데가 보스 상자(`hitArea`, 4.95×2.95) 안인 칸(`pick.js locateTiles`). 칸 가운데에 선 보스는 5×3.
- 어느 보스: enemies.json `giantBoss`가 있는 적 — 가상적: 갑주·관·기계·고치, 살비엔토 주교 퀸투스, 알리스테어, '사미의 의지'. 움직이는지와는 상관없고, 보통 크기 우두머리
  (가상적: 총 등)에는 없다. 프리팹에서 읽은 열 개 모두 `_disableRenderLocateRange`가 꺼져 있다.
- 예전: 준비 단계에서만, 모든 우두머리에(보통 크기는 자기 칸 하나), 옅은 빨강 칠과 테두리로 그렸다(색은 짐작한 값).
- 지금(`app.js giantBossTiles`·`syncLeaderHits`, `tileOverlay.js stripeLayers`): 유닛의 범위가 보이는 동안 준비 단계와 전투에서 빨간 빗금, 겹친 칸은 주홍 빗금. 2D 보드는 같은
  색의 칠 + 빗금. 3D 보드의 빗금은 어느 색이 보이든 흐른다(전에는 공격 범위 색이 보일 때만 보드를 매 프레임 다시 그려 치유·스킬 범위만 보이면 멈췄다). [화면 미확인]
- 확인: `test/render/feedback3-leader-prep.test.js` 「a giant boss' tiles…」, `test/render/board3d.test.js`.

## 주소로 만드는 텍스처 (2026-12-23)

- `PIXI.Texture.from(주소)`는 그림 불러오기를 스스로 시작하고 그 약속(promise)을 버린다. 판이 떠 있는데 서버가 꺼지거나 연결이 끊겨 그림이 안 오면 그림마다
  처리 안 된 거부가 되어 플레이어에게 「예기치 않은 오류」 알림이 뜨고(브리핑 중 서버를 끄면 16번), 빈 텍스처가 PIXI 캐시에 남아 새로고침 전까지
  그 그림(원소 고리, 배치 방향 표시, 그림자 등)이 안 나왔다.
- 화면(`public/js/`)에서 주소로 만드는 텍스처는 `render/url-texture.js`만 거친다: `urlTexture`(실패를 받고 캐시에서 지움, 다음에 달라고 하면 다시 받음),
  `loadedTexture`(다 받은 것만 줌, 실패하면 5초 뒤부터 간격을 두 배씩 늘려 다시 받음). 캔버스로 만드는 것은 그대로 `Texture.from`.
- 그림이 없는 동안은 전처럼 부르는 쪽이 대신 그린다(원소 고리 → 게이지 줄, 방향 표시 → 꺾쇠).
- 같은 때 실패한 전투 시뮬 모듈은 앱이 이미 처리한다(`battle/runner.js`: 다음 전투 시작에 다시 불러옴 — 서버를 다시 켠 뒤 같은 페이지에서 불러와지는 것을 Windows Chrome에서 확인).
- 재발 방지: 원인 제거 — `render/url-texture.js`, 다른 곳의 주소 꼴은 `eslint.config.js`가 막음(`test/render/url-texture.test.js`, 실제 판은 `test/ui/leftovers.e2e.test.js` 3).

## 필드 뷰의 정리 목록 (2026-12-27)

- `render/app.js createFieldView`는 놓아야 할 것을 두 번 적는다: 만들다 실패했을 때의 `setupCleanup`과 다 만든 뒤의 `view.destroy()`.
  `destroy()`에 데이터 저장소 구독 해제(`offData`)와 `itemModels.destroy()`가 빠져 있어, 끝난 시뮬레이션의 필드 뷰가 페이지가 살아 있는
  동안 저장소의 구독 목록에서 닿았다. 둘을 더했다. 한 목록으로 합치지 않은 이유: 뷰를 먼저 내리고 `fxGame`·`tiles`를 정리하는
  지금 순서가 등록 순서의 역순과 다르다.
  재발 방지: `test/render/mount-deadline.test.js`(`setupCleanup`에만 있는 이름을 찾는다).
- 뷰가 삼키고 넘어가는 예외(이벤트의 그림·방향·이펙트, 한 프레임)는 `render/app/warn-once.js`가 필드 뷰마다 자리별 첫 번째만 콘솔과
  오류 제보의 기록(`diag.js recordError`, 출처 `render`)에 남긴다. 전에는 이펙트(`fxGame.onEvent`)와 방향(`faceEvent`)의 예외가 어디에도
  남지 않았다.

## 공격 클립으로 시전하는 스킬 (2026-12-29, 공식 클라에서 확인)

- **시전 능력의 클립이 평타 클립인 CastSkill**: 스킬 프리팹 뿌리 능력의 `_animKey`가 `Attack`이면 클라는 시전 순간 그 클립을 튼다. 역할이 평타 대체(`via: 'attack'`)라 우리는 아무것도 안 틀었다 — 튤립(`char_608_acpion`) S1, 메테오(`char_126_shotst`) S2, 와파린(`char_171_bldsk`) S2. 이제 그 역할에 `castClip`(`anim-keys.mjs keyRoles`)이 붙고, 'skill' 사건에 시전 시각 칸(5번째)이 있으면 한 번 튼다(`spine.js setSkill`의 `cast`). 같은 클립을 쓰는 ReplacementSkill(엑시아 S1 등)은 그 칸이 없어 전처럼 다음 공격이 튼다.
- **묶음의 첫 능력**: `AbilityFirstSucceedGroup`은 `_abilities` 차례로 시전할 수 있는 첫 능력 하나를 시전한다. `anim_keys.py`가 그 차례를 스킬의 `first`로 적고, 첫 능력이 스킬의 클립, 클립이 다른 나머지는 능력 이름을 단 `variants`가 된다(키트의 `castVariant`가 그 이름을 댄다). 튤립 S3: 벨 적이 있으면 `Skill`, 없으면 `Empty`의 `Skill_2`. 전에는 이름 순이라 `Empty`가 먼저였다. 이네스 S3도 이런 묶음이지만 클립이 하나라 그대로.
- **시전 능력의 `_endAnimKey`**가 `Idle`이 아니면 그 스킬 클립의 끝이다(튤립 S3 `Skill_End`, 지금은 이것 하나).
- **예비 오퍼레이터의 스킬 클립**: `.cache/anim-keys.json`의 예비 오퍼레이터 17줄에 `skills`가 없어 이름 규칙으로 골랐었다 — 튤립 S1이 `Skill`, S2가 `Skill_2`를 틀었다(S2는 클라에 능력 클립이 없음). 나머지 16명은 표로 바꿔도 역할이 같다. `skcom_*`처럼 여럿이 쓰는 스킬 프리팹은 이제 가진 오퍼레이터 모두의 줄에 적힌다(전에는 마지막 한 명 — 예비 오퍼레이터 - 가드·캐스터가 빠졌다).
- 재발 방지: `test/render/cast-clip.test.js`(두 시즌의 모든 스킬을 훑음). [화면 미확인]

## 함정 (2026-11-14, 관리자 결정 「회귀 방지」)

유닛·HUD·보드를 그리는 코드(`public/js/render/`)를 고치기 전에 읽는 목록. 쓰는 법은 `fx.md` 「함정」과 같다.

- **매 프레임 그리기**(관리자 결정 2026-10-31): `render/units.js`의 갱신, HUD, 이펙트 플레이어는 첫 판부터 가장 나쁜 경우(8인 전장, 여러 유닛이 같은 것을 띄움, 폰)를 기준으로 쓴다.
  - 입력이 안 바뀐 프레임에는 아무것도 다시 만들거나 할당하거나 래스터화하지 않는다: 마지막 값을 들고 있다가 건너뛴다(`RadialFill`, `downLabel`).
  - 여러 유닛이 한꺼번에 띄울 수 있는 것은 유닛마다 스텐실 마스크·필터·`Graphics` 다시 그리기·`Text`를 쓰지 않는다: 같이 쓰는 텍스처의 스프라이트, 아틀라스(`hudRings`), 작은 메시(정점 100개 미만, 스프라이트와 같이 배치됨)로 그린다.
  - 새로 쓰기 전에 있는 부품부터 찾는다: `hud-bars.js`의 `RadialFill`, `url-texture.js`의 `loadedTexture`, `textures.js`의 `hudRings`·`ringArc`·`downLabel`.
  - 매 프레임 그리는 길을 바꾸면 화면에 여러 개를 띄워 앞뒤를 잰다(GPU에서 프레임당 그리기 호출 수와 ms). 그림을 그대로 두려는 수정은 앞 판과 픽셀 단위로 견준다. 수치는 커밋 메시지에 적는다(재배치 카운트다운을 스텐실 마스크로 그렸을 때 오퍼레이터 12명에 그리기 호출 36번, 배치되는 메시로는 1번).
- 시뮬이 공격 시점을 재는 클립과 화면이 트는 클립은 두 곳에서 읽는다. 둘이 다른 클립이면 휘두름·타격·시전 이펙트가 서로 다른 시계로 돈다 → `sim.md` 「일반 공격 타이밍」. 재발 방지: `test/sim/attack-clip-view.test.js`(전 오퍼레이터 × 모드), 적은 `test/render/enemy-attack-clip-keys.test.js`(「적 공격 클립은 키 표로」 — 적 역할을 손으로 고치지 말고 `data/assets.json`을 다시 만든다).
- 오퍼레이터의 Spine 클립 누락 → 「Spine 클립 커버리지」. 재발 방지: `test/render/clip-coverage.test.js`.
- **연출 중에 처음 그려지는 CSS 방사 그러디언트·섞기 모드**: 화면이 움직이는 도중에 처음 나타나는 `radial-gradient`(변환이 걸린 노드 아래)와 `mix-blend-mode`는 브라우저의 첫 판에서 GPU 래스터 파이프라인을 그 자리에서 컴파일해 한 프레임이 120–150 ms 멈춘다(협의 가동 VS 화면 8인 배치에서 GPU 트레이스로 확인). 메인 스레드는 한가해서 스크립트 계측에는 안 잡히고, 같은 브라우저의 다음 탭은 이미 컴파일돼 있어 재현되지 않는다 — 새로 띄운 브라우저의 첫 판으로 잰다. 연출 중에 나타나는 그러디언트·섞기는 캔버스·셰이더 층이나 미리 그린 그림으로 한다 → `ui.md` 「협의 가동 VS 화면」(셰이더 층). 재발 방지: `test/ui/battle-ready.test.js`(VS 화면의 파일만 본다; 다른 연출 화면은 기계로 가려낼 수 없어 이 줄이 장치다 — 가만히 있는 화면의 그러디언트는 문제가 아니다).
- **유닛 정보는 renderInfo를 지나야 화면에 닿는다**: 실제 판의 전투 화면은 유닛 정보(시뮬 `snapshot.js unitInfo`, `m.field`·`spawn` 이벤트)를 `render/app/info.js renderInfo`가 정해 둔 필드만 옮겨 받는다. 시뮬에 필드를 더하고 여기서 이름을 안 대면 실제 판에서는 사라지는데, 뷰를 손으로 만든 시험은 그대로 통과한다 — `walks`(2026-11-12), 규정 수배 적의 `bounty`(표식이 안 그려짐), 실제로 쓰는 모듈 `equip`(모듈 배치 이펙트·`equipVariant`가 안 그려짐), 팀원 유닛 상세 카드의 `potential`·`cultivate`(2026-11-29 고침)가 그렇게 빠졌다. 화면이 쓰지 않는 필드는 시험의 `NOT_RENDERED`에 이유와 함께 적는다. 재발 방지: `test/render/render-info-fields.test.js`.

## 그림 주소를 푸는 규칙은 한 벌 (2026-12-27)
`data/assets.json`에서 오퍼레이터·소환물·적·장비·맹약 그림의 주소를 찾는 규칙은 `public/js/assetUrls.js`에만 있다. 화면과 데이터 저장소가 바로 읽고, 전장의 `assets.js`는
거기에 모델·소리·불러오기만 더한다. 전에는 `assets.js`와 `ui/assetUrls.js`가 따로 풀어 그림이 없을 때의 차례가 달랐다. 두 시즌의 모든 id로 견주어 다른 것은 둘뿐이었다:
- **아미야(메딕)**(`char_1037_amiya3`, 규정): 정예화 2 그림만 있어 전장의 규칙은 그림을 못 찾았다(모델을 받기 전·못 받은 때의 마름모가 빈 자리 그림). 화면의 규칙대로
  정예화 2 얼굴을 쓴다.
- **자기 얼굴도 주인 얼굴도 없는 소환물 4종**(광란의 감옥 등): 전장은 소환물 문양(`prof.battlecard.token`), 화면은 저마다의 글자·기호 — 둘 다 그대로 둔다. 문양은 전장의
  `unitPictureUrl`만 붙인다.
적의 `_2`·`_3` 변형이 원래 적의 아이콘으로 가는 것과 `iconId`가 목록에 없는 장비를 `trapId`로 다시 찾는 것은 넓은 쪽(화면)으로 합쳤다. 지금 자료에는 그런 id가 없다.

재발 방지: `test/render/assets.test.js`(시즌마다 모든 오퍼레이터의 전장 그림), `test/check-imports.test.js`(최상위 모듈은 `ui/`·`screens/`·`render/`·`battle/`을, `ui/gameLogic/`은 제
폴더와 `shared/` 밖을 부르지 않는다 — `tools/check-imports.mjs` `ABOVE_TOP`·`GAME_LOGIC_ALSO`).

## 충전으로 여는 스킬 (2026-12-30)

아프리사(`char_4229_aphris`) S3은 능력 묶음의 첫 능력 `Charge`가 3단 채널(`ThreePartChannelingAnimation`)을 틀고, 그다음 능력이 모드를 바꾼다. 공식 클라에서 확인:
- `ActiveAbilityWrapper`의 능력 시간은 블랙보드 `charge_time`(3초)이고 채널은 그 안에 시작·루프·끝을 채운다: `Skill_3_Charge_Begin` 0.167초 → `Skill_3_Charge_Loop` → 3초에 끝나는 `Skill_3_Charge_End` 0.267초. 모드 전환이 상태를 다시 시작해 그 뒤가 `Skill_3_Idle`이다.
- 충전 중 기절·빙결·부양이 풀리면 채널을 시작 클립 없이 다시 튼다(`_dontPlayBeginAnimFromInterrupted`). 충전이 끝나며 대기로 갈 때 스킨의 믹스 클립이 같은 끝 클립이다.
- 구현: `anim-keys.mjs`가 스킬 역할에 `charge` { loop, end }를 적고(제 대기·공격 클립이 따로 있는 모드 앞의 채널), 키트의 `kitHit` `aphris:s3charge`의 `t`로 `SpineActor.castCharge`가 튼다. 공격이 오면 충전은 끝난 것으로 본다(강제 무장 해제라 충전 중에는 공격이 없다).

아래로 배치했을 때: S1·S3의 버프 틀 `aphris_sk3_switch_mode`는 모드 번호를 버프의 블랙보드(`mode_default`·`mode_down`)에서 고른다 → 모드 `Sk1_Down`·`Sk3_Down`(`anim_keys.py down_modes`). S1의 공격 클립은 이미터 둘이 번갈아 고른다: `Attack` → `Skill_1_Loop_A`·`_B`, `Attack_Down` → `Skill_Down_1_Loop_A`·`_B`(`turnsDown`). [화면 미확인]

재발 방지: `test/render/aphris-clips.test.js`, 안 나오는 클립은 `test/render/clip-coverage.test.js`. 한 능력에 이미터가 더 있거나 짝이 안 맞으면 `anim_keys.py`·`anim-keys.mjs`가 멈춘다.

## 둘째 시전부터 다른 모드 (2026-12-30)

티폰(`char_2012_typhon`) S2는 배치 뒤 첫 시전과 둘째부터의 시전이 다른 모드다. 공식 클라에서 확인: 스킬 프리팹의 `ActiveOneOfBuffAbility`가 첫 시전에 `_buffs`(`typhon_s_2[switch_mode_limited]` → 모드 1 `S2`), 그 뒤에 `_extraBuffs`(`typhon_s_2[switch_mode_inf]`, 틀 `typhon_s_2[switch_mode]` → 아래로 배치했으면 모드 3 `S2+[DOWN]`, 아니면 2 `S2+`)를 건다.

| 시전 | 시작 | 대기 | 공격 |
|---|---|---|---|
| 첫 시전 | `Skill_2_1_Begin` | `Idle` | `Skill_2_1_Loop` |
| 첫 시전, 아래를 보고 공격 | `Skill_Down_2_1_Begin` | `Idle` | `Skill_Down_2_1_Loop` |
| 둘째부터 | `Skill_2_2_Begin` | `Skill_2_2_Idle` | `Skill_2_2_Loop` |
| 둘째부터, 아래로 배치 | `Skill_Down_2_2_Begin` | `Skill_Down_2_2_Idle` | `Skill_Down_2_2_Loop` |

- 추출: `anim_keys.py later_modes`가 `_extraBuffs`의 모드가 `_buffs`와 다를 때만 스킬에 `later` { mode, downMode?, downBy? }를 적는다(지금 티폰 S2 하나. 지마 더 레이징 타이드 S2·쏜즈 S3·하루카 S2·폰사이러스 S2는 두 묶음이 같은 모드). `down_modes`는 `_extraBuffs`를 보지 않는다. 뒤 묶음끼리 모드가 다르면 멈춘다.
- 역할: `anim-keys.mjs modeOver`가 그 모드에서 달라지는 클립을 `variants.later`로 적고, 아래쪽 모드는 그 안의 `downMode`다. 키트가 둘째 시전부터 `castVariant` `'later'`를 낸다(이벤트 칸만 — 골든 그대로).
- `spine.js`는 변형의 `downMode`를 스킬의 것보다 먼저 본다. `units.js`는 도는 스킬의 변형을 기억해, 도중에 앞·뒤 모델이 바뀌어도 그 변형으로 그린다(비비아나 S3처럼 변형이 있는 다른 스킬도). [화면 미확인]

재발 방지: `test/render/typhon-clips.test.js`, 안 나오는 클립은 `test/render/clip-coverage.test.js`.

## 배치 클립의 속도 (2027-01-01, 공식 클라에서 확인)

- 배치된 유닛은 `Born` 클립을 **제 길이의 속도로** 튼다: 길이가 얼마든 등장 상태와 같이 1초에 끝난다(`Character.PlayBornAnimationAndEffect` — `GetAnimationTime("Born")`을 그대로 재생 속도로 줌). 프리팹의
  `_useRealBornTimeFromAnim`이 켜진 유닛만 속도 1로 틀고 등장 상태가 클립 길이만큼이다(`sim.md` 「스킬 범위 발동」의 등장 상태). 스킬 모드의 `Born` 짝, 【이동】·【귀환】으로 다시 서는 클립, 뒷모습·아랫모습, 스킨 모델도 같은 규칙이다.
- 켜진 유닛(2027-01-01, 오퍼레이터·소환물 프리팹 전수): 울피아누스·스카디 더 커럽팅 하트·시빌라이트 에테르나·벨로네와 소환물 일곱(`token_10008_cqbw_box`·`token_10011_beewax_oblisk`·`token_10012_rosmon_shield`·
  `token_10015_dusk_drgn`·`token_10019_nearl2_sword`·`token_10024_ebnhlz_rcube`·`token_10064_wang_stone1`).
- 우리: `render/spine.js bornRate` 하나가 속도를 정하고 `deploy`가 그 속도로 틀어 `deployUntil`을 잡는다. 모델이 도중에 바뀌면 지난 시간(`deployElapsed`, 게임 초)만큼 이어 튼다. 켜졌는지는 매니페스트 `chars`·`tokens`의 `realBorn`이다
  (`attack_timing.py real_born` → `local-attack-timing.json` → `tools/assets/spine.mjs overlayRealBorn`) — 스킨과 앞뒤 모델이 한 프리팹을 따르므로 모델이 아니라 유닛에 적는다. 1초는 `shared/constants.js BORN_TIME`으로 시뮬과 같은 값이다.
- 전에는 늘 속도 1이라, 클립이 1초보다 짧은 유닛은 등장 상태가 끝나기 전에 대기 자세로 서고(오퍼레이터 0.667–0.833초, 소환물 0.333–0.8초) 긴 유닛은 1초를 넘겼다(에이야퍄들라 1.2초, 나이팅게일의 환영 1.333초). Mon3tr S3의 【귀환】(0.833초)도 1초다.
- 살비엔토 주교 퀸투스의 '즈다이'(`trap_039_dstnta`)도 `Character`라 같은 규칙이다: 나타나는 클립 `Start_01`(0.5초)을 1초에 튼다(형태 `larva`의 `born`).
- 같은 함수가 만드는 배치 이펙트와 모듈 장비 이펙트도 이 속도를 받는다 → `fx.md` 「배치 이펙트의 재생 속도와 인형사의 교대 이펙트」.
- 재발 방지: `test/render/born-clip-speed.test.js`(오퍼레이터·소환물의 모든 모델 × 배치 클립).
