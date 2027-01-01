# 공식 전투 이펙트

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.
공식 이펙트 추출물(`public/assets/local/fx/**`, `modes.json`·`points.json` 포함)은 git 밖이다 — 추출 도구로 만들고, 배포 서버에도 같은 파일을 둔다.

## 공식 전투 이펙트 (2026-10-05)
- `tools/local-extract/fx_extract.py`: EN 클라이언트 `battle/prefabs/effects/<이름>.ab`의 프리팹을 JSON(노드 트리, 파티클 모듈,
  재질, Mecanim 클립 곡선) + PNG 텍스처 + 메시 JSON으로 뽑는다. 텍스처는 다른 번들에 있어 CAB 색인(`--build-cab-index`, 약 15분)이 필요.
  지금 뽑은 것: chen3·wang·wisdel·oblvns·ascln 기본 스킨만 139개, 약 7.5MB(텍스처는 정지 WebP q85·알파 무손실, `--png`로 PNG; 스킨 변형은 `--all-skins`로만).
  望의 棋子 이펙트(`token_wang_*` 10개)는 공용 토큰 팩에 있어 `--pack`으로 따로 뽑는다:
  `fx_extract.py … --bundle wang_token --pack pkgrps/btl_pfb_fx_token_3.ab --match '^token_wang_'`.
  `fxgame.js stoneFx`가 `op-wang.js`의 `zone`(棋子 token, 스킬 1/2/3별 폭발; 2는 연결 축마다 `rotation_z` 0°/90°)·`wangLink`(처음
  활성화될 때 금색 선)·`summon`(배치)에 붙인다. 어떤 프리팹이 어떤 장면인지는 처음엔 이름으로 정했고, 2026-10-08부터 클라 키대로다(아래 「그 밖의 이펙트 수정」 望 바둑돌, 연결선은 「추출기가 못 읽던 모양」, 공식 클라에서 확인).
  토큰 Spine 텍스처에 `[alpha]` 텍스처가 없으면(`_AlphaTex` 비어 있음: 棋子, 魂灵之影) 본 텍스처의 알파를 쓴다(`extract.py merge_alpha`).
  WebP를 못 읽는 브라우저(iOS Safari 14 미만)는 공식 이펙트를 건너뛰고 기존 절차 이펙트를 쓴다(`fxgame.js webpOk`).
  풀 오퍼레이터 20명은 지정 스킬만(`--match`): 치우바이·라플란드 더 데카덴차(드론 `_token` 포함)·데겐블레허·르무엔·페페·
  프라마닉스 더 프레리타·비르투오사·비나 빅토리아·리드 더 플레임 섀도우·니어 더 래디언트 나이트·패신저·위·안젤리나·무에나·티티·
  블레이즈 디 이그나이팅 스파크·아르케토 S3, 로즈몬티스·엑시아 더 뉴 커버넌트 S2, 시 S1. 합계 291개(25명), 약 17MB.
  이름 규칙: `_skill_03_` / `_skill_3_`(엑시아) / `skill3_`(위) 모두 `fxmap.js`가 인식, 방향별 사본(`_up/_down/_left/_back`)은 쓰지 않음.
  일반 공격 이펙트: 위 20명(프라마닉스 더 프레리타는 공격 이펙트가 번들에 없음) + 선발 5명. 합계 361개, 약 19MB.
  공격 이름 규칙: `_attack_start_01` / `_attack_01_start` / `yu_attack_01`(시작), `_attack_hit_01` / `_attack_01_hit` / `yu_hit_01`(타격);
  대체 버전(`_a/_b/_c`, `_A/_B`)은 첫 번째만, 모드 변형(`_combat_`)은 기본 공격이 없을 때만, 오퍼레이터 키 안의 글자는 판정에서 뺀다.
  텍스처 29개는 이름에 `#`가 있어 `FxLibrary`가 URL 조각을 `encodeURIComponent`로 인코딩한다(서버 `serveStatic`이 되돌린다).
  클라이언트에만 있는 파일이라 공개 미러가 없다 → git 밖(`public/assets/local/fx`)에 두고 서버가 직접 보낸다.
- `render/fxplayer.js`: Unity 파티클 부분집합 + TrailRenderer/파티클 트레일 + 클립(위치·회전·재질 값) 재생, Torappu 셰이더를 흉내 낸 셰이더 1개.
  셰이더 속성·블렌드는 클라이언트 선언에서 확인, 램프·디졸브 해석은 처음엔 화면 보고 맞췄고 지금은 클라 셰이더대로(아래 셰이더 항목·「흐르는 텍스처」), custom data도 클라 셰이더대로(아래 「사용자 정점 스트림」, 2026-12-14).
  성능(2026-10-05, WebAssembly 포팅 검토 — 비공개 조사 기록): 입자 수는 카운터로, 프레임마다 만들던 배열·객체
  제거, 곡선·그라디언트는 로드할 때 Float64Array로 평탄화(계산식과 순서는 그대로), 인스턴스 속성 8개는 interleaved 버퍼 하나(시스템당
  업로드 1번), 꼬리 버퍼는 쓴 구간만 업로드, MAX_INSTANCES로 끝난 인스턴스는 `done`. 렌더 결과는 바꾸지 않는다:
  픽셀 비교 도구(비공개)로 git 판과 비교해 361개 × 4프레임 동일. 빈 꼬리 메시는 그때 숨기지 않았다(숨기면 다른 그리기의
  픽셀이 조금 달라짐) — 까닭과 숨기는 법은 아래 성능 5.
  보스 정비 때 미리 받기(2026-10-30, 관리자 제보: PC 협동 보스전 이펙트가 기본 이펙트로 — `perf:` 줄 `files`로 보니 보스 라운드마다 이펙트 파일
  72–177개를 전투가 시작된 뒤에 받고 풀었다, 기다림 합 2.5–16 s, 한 파일 최대 0.1–0.4 s): 그동안 그 이펙트는 늦게 뜨고 궤적 첫 발은 절차 탄이며, 전투
  첫 몇 초의 몰림으로 프레임이 느려져 부하 단계를 올렸다(`render.md` 「적응 부하 단계」). 이제 보스 라운드 정비(`bossPrep` 카메라: 내 판, 짝의 판, 적
  미리 보기의 보스·호위)와 관전자가 보는 정비 판(`battleMeta.prep`)에서 보이는 유닛의 이펙트 파일을 전투 전에 받는다(`render/fxgame.js preload`, 30프레임마다
  `render/app.js`가 보기 목록을 넘김). 오퍼레이터는 묶음 전체(어느 스킬·재능 이펙트를 쓸지는 판에서 정해짐)와 `<묶음>_token`, 공용 `common`·`bond`,
  적은 enemy-modes.json 연결이 부르는 프리팹(`bindingNames` → `$fx`). 한 번에 하나, 16 ms 간격; 정의·메시만(`FxLibrary.load`) — 텍스처는 첫 인스턴스 때
  받아 안 쓰는 이펙트에 GPU 메모리를 쓰지 않는다. 실제 전투가 시작되면 멈추고(전투 자신의 받기가 먼저), 레이어를 내리면(`teardown`) 비운다.
  확인: `test/render/fx-preload.test.js`; Windows Chrome 협동 보스(4인, 카시미어 최대) R14 정비에서 대기열 256 → 0이 약 15 s(369개, 정비 fps 128–134 유지),
  마지막 공세의 `files` 7개(기다림 0.25 s; 예전 72–177개). 텍스처 첫 올리기는 그대로 전투 중이다.
  첫 발 꼬리(2026-10-31, 관리자 녹화 대조 「혼 평타·S3 첫 발이 흰 짧은 선」): 궤적은 그 꼬리 프리팹이 `trailReady`에 들어간 뒤부터 공식 꼬리로 날고 그 전엔
  절차 탄인데, 미리 받기는 정의만 받고 `trailReady`를 안 채워 보스전에서도 첫 발은 절차 탄이었다. 이제 대기열이 받은 정의는
  `trailReady`에 들고, 유닛의 꼬리 프리팹(`trailNames` — 모드 `trail`·재능 갈래·편 갈래·드론; 적은 연결의 `trail` → `$fx`)이 대기열 맨 앞에 선다. 보스가 아닌
  정비와 전투에서도 보이는 유닛의 **꼬리만** 넣고 꼬리만 받는다(`preload(views, { trailsOnly })`; 보스 정비의 나머지 묶음은 전투 중엔 그대로 멈춤) — 정비 끝에
  놓인 오퍼레이터, 전투에 나오는 적도 첫 발부터 공식 꼬리. 받는 파일은 늘지 않는다(어차피 첫 발에서 받던 것을 앞당김). 그래도 받기 전에 쏜 발은 절차 탄이고
  `perf:` 줄 `fx skip … first N`이 그 수(`render.md` 「성능 표시」). 확인: `test/render/fx-preload.test.js`(`trailNames`), `test/ui/perf-hud.test.js`.
  성능 5(2026-10-30): 빈 꼬리 배치(`StripBatch`, 그 프레임에 점이 없음)는 그리지 않는다(`mesh.visible`) — 그리기 범위 0이어도 three.js는 셰이더·
  uniform·상태를 다 보냈다. 다만 첫 그리기까지는 그린다: three.js가 첫 그리기에서 bounding sphere(투명 그리기 순서)를 그때 버퍼 내용으로 한 번 계산하므로,
  빈 첫 프레임을 건너뛰면 꼬리가 찬 뒤에 계산돼 순서가 바뀌고 겹친 그리기의 픽셀이 달라진다(2026-10-05 성능 항목에서 숨기지 않은 까닭). 픽셀 비교 도구(비공개)로
  보스전 12종×3(두 품질)과 색인의 20번째마다 7묶음(808개) × 5프레임 픽셀 차이 0, 둘째 프레임부터 이펙트 그리기 1–15번(약 1–7 %) 줄어듦.
  성능 4(2026-10-30, 같은 보스전의 WebGL 호출 집계): 입자 시스템(`ParticleSystem`)의 입자 배열·인스턴스 버퍼와 꼬리 배치의 버퍼를 처음엔 작게(입자 16개,
  꼬리 64점) 잡고 방출이 넘치면 두 배씩(최대는 그대로 `max`·`cap`) 키운다. 예전엔 시스템마다 `max`(「높음」 750)·입자 꼬리 `cap`(최대 4000점, 상수 속성까지
  약 1 MB)을 통째로 잡아 이펙트가 생길 때마다 GPU에 올렸다 — 이펙트 116개 표본에서 입자 시스템 854개가 가장 많을 때 쓴 입자는 잡은 486,650개 중 5,627개,
  꼬리는 54,462점 중 480점. 꼬리 배치의 같은 값 속성(`iUV`·`iC1`·`iC2`·`iPos`)은 모든 배치가 한 벌을 나눠 쓴다(배치가 끝나도 지우지 않음). Windows Chrome
  협동 보스(4인, 카시미어 최대) 마지막 공세: 이펙트 층의 새 버퍼가 프레임당 17.2개·846 KB → 2.1개·3.2 KB, 그리기당 WebGL 호출은 그대로(약 14.4) — 남은
  호출은 그리기마다 three.js가 보내는 행렬·uniform이다. JS 힙 최고치는 판마다 다르지만 484–824 MB → 323–391 MB(각 세 판). 같은 그림이 되게 한 두 가지:
  키울 때 새로 만드는 three.js 객체의 uuid가 `Math.random`을 쓰므로 그동안은 따로 센 수를 쓴다(`besideRandom`, 입자가 받는 난수 순서 그대로), 꼬리
  배치의 bounding sphere(three.js가 첫 그리기에 한 번 계산해 투명 그리기 순서를 정함)는 통째로 잡던 버퍼의 것으로 계산한다(`capSphere`). 확인: 추출
  프리팹 2308개 × 150프레임의 동적 버퍼·행렬·uniform 해시가 「높음」·「중간」 모두 git 판과 같음, 픽셀 비교 도구(비공개)로 보스전 12종×3(두 품질)과 색인의
  20번째마다 7묶음(808개) × 5프레임 픽셀 차이 0; `test/render/fx-shared-buffers.test.js`(키운 뒤 내용 유지, 나눠 쓰는 속성을 지우지 않음).
  성능 3(2026-10-30, 관리자 Firefox 협동 보스전 프로파일): 꼬리 배치(`StripBatch`: TrailRenderer·LineRenderer·입자 꼬리)를 만들 때 정점마다 같은
  값인 `iUV`(0, 0, 1, 1)·`iC1`·`iC2`·`iPos`(0)를 정점마다 `arr.set([…])`으로 채우던 것을 `iUV`의 1만 직접 쓰기로(새 Float32Array는 이미 0) — 입자 꼬리는
  최대 8000 정점이라 이펙트가 생길 때마다 Firefox 메인 스레드의 약 5 %(일반 배열 → TypedArray 복사 경로)였다. 같은 값(크기 1·2·48·256·4000·4001에서
  옛 채우기와 전부 같음), node에서 4000 정점 한 배치 0.85 → 0.10 ms. 같은 프로파일에서 텍스처 올리기·이미지 해독은 전투 메인 스레드의 1 % 미만, 큰 몫은
  WebGL 호출·명령 큐·버퍼 올리기·동기 IPC(합쳐 약 45–55 %: Firefox는 WebGL을 GPU 프로세스로 원격 실행) — 업로드는 성능 4.
  성능 2(2026-10-28, 휴대폰 보스전에서 이펙트 층이 프레임 JS의 절반 — 같은 그림으로만 줄임, 연출을 깎지 않음):
  ① 셰이더의 스칼라 uniform 39개를 7개로 묶음 — 스위치 18개는 int 하나의 비트, 작은 정수 4개는 ivec4, 실수 17개는 vec4 다섯
  (`PACKED_GLSL`의 `#define`이 옛 이름으로 읽어 셰이더 본문은 그대로), 재질의 옛 이름은 접근자(`PackedFlag`·`PackedNum`)라 코드·클립·
  테스트는 `uniforms.uOpacity.value` 그대로; `uRot[4]` 배열은 vec4 넷. three.js가 그리기(시스템·꼬리·메시마다 재질 하나)마다 재질의
  uniform을 하나씩 훑는 일이 이펙트 그리기 시간의 약 40 %였다. ② `perlinD`(노이즈 모듈)가 부를 때마다 배열 3개·클로저 4개를 만들던 것을
  풀어 씀(순열 조회 24 → 14번, 같은 산술·순서). ③ 리본 꼬리(`trail` mode 1)의 입자 순서를 비교 함수 정렬 대신 나이와 번호를 담은 double의
  기본 정렬로(`ParticleSystem.ageOrder`: 나이는 float32라 double의 낮은 29비트가 비어 거기에 번호를 넣음 — 같은 순서, 음수·무한 나이면
  예전 정렬). ④ '높음'에서 나뉜 장면(`layers.split`)을 두 번째 그릴 때 행렬 갱신 생략(`render/fxgame.js`, 사이에 움직이는 것이 없음).
  같은 그림 확인: `test/render/fx-cpu-identity.test.js`(옛 `perlinD`와 같은 double, 묶인 값이 옛 이름으로 읽고 쓰는 값과 같고 다른 자리를
  안 건드림, 리본 순서가 비교 함수 정렬과 같음); 추출 프리팹 2308개 × 150프레임('중간'·'높음')의 입자·꼬리 버퍼·행렬·uniform 값이 git 판과
  같음; 브라우저(Windows Chrome, ANGLE D3D11)에서 git 판과 새 판으로 같은 시드의 장면을 그려 읽은 픽셀이 같음(프리팹 약 700개, '중간'·'높음',
  프레임 5개씩, 차이 0, 나뉜 장면의 두 번째 그리기도). 도구·수치는 비공개 측정 기록. 데스크톱 CPU ×4에서 three.js 제출 −16 %,
  디버그 화면 고정 부하(이펙트 32개·그리기 240번)의 이펙트 층 14.4 → 12.7 ms/프레임.
  성능 3(2026-11-15, 부하 연구 F — 같은 값으로만): ① 곡선(MinMaxCurve)을 불러올 때 한 객체 모양 `{m, s, n, c, d, cf, df}`로 바꿔 둠(`prepareCurves`·`curveOf`;
  추출 것은 네 모양이라 입자·모듈마다 부르는 `evalMM`이 그 넷을 거쳐 읽었다), ② `setTime`이 시각을 `uTime` 접근자 대신 묶인 벡터(`material.fxTime`)에 바로 씀,
  ③ 크기 모듈(`sizeOL`·`sizeBySpeed`·노이즈 크기)이 없는 시스템은 입자마다 `sizeOf`를 안 부름(곱이 1). 확인: `test/render/fx-cpu-identity.test.js`(곡선 값이
  같은 double, 시각이 셰이더가 읽는 자리에, 크기가 `sizeOf`의 것); 추출 기본 스킨 프리팹 전부를 옛 판과 새 판으로 같은 시드 90프레임 돌려 입자·꼬리 버퍼와
  재질 uniform 값이 같음('높음'·'중간', 비공개 측정 기록).
- `render/fxgame.js`: 전투 화면의 투명 캔버스 2장. 스킬 유지(buff) 이펙트는 유닛 캔버스 아래(오퍼레이터가 위에 보이게, 2D 보드는
  배경이 불투명해서 위로), 나머지는 유닛 위. 스킬 시작/유지(buff)/스킬 중 타격, 일반 공격 시작/타격을 프리팹 이름으로 매핑
  (`fxmap.js`, [추정: 바인딩·클라 키 표가 없는 경우의 대체에만]; 클라는 charpack의 발생기·버프·투사체로 묶는다 — 지금은 `modes.json` 바인딩이 대부분을 대신하고 이름 매핑은 바인딩 없는 경우의
  대체, 2026-10-11 배치 `_startEffect`·클립별 묶음도 바인딩으로 — 아래 「입력 대상·루프 타격·클립별 이펙트·배치 이펙트」). 해당 오퍼레이터가 행동하기 전에는
  아무것도 받지 않는다(2026-10-11부터 배치 이펙트는 배치 때). 품질 '낮음'이면 끈다.
  화면의 부하 단계(`app.js adaptLoad`)가 2 이상이면 '높음'을 '중간'으로, 3이면 일반 공격 이펙트를 생략한다(원본 `fx.js`가 2 이상에서
  장식을 끄는 것과 같은 규칙). 동시 인스턴스 상한은 `fxplayer.js MAX_INSTANCES`(24). `view.stats().fxGame` = 살아 있는 수, update·render ms,
  드로우콜, 입자 수.
  사키코 음표(2026-10-06): 키트가 음표 상태가 바뀔 때마다 `battle.fx('oblvnsNote', { n: 음표 id, e: born|track|free|hit|gone, m: 모드, a: 방향°,
  t: 대상, w, i: S1 번호 })`를 낸다. `fxgame.js`가 클라이언트 프리팹(`fxmap.js NOTE_FX` = 투사체의 `_mainEffect`/`_effectsWhenHit`: 기본
  `oblvns_attack_01_trail`, 지속 공격 `oblvns_talent_trail`, S1 `oblvns_skill_01_trail(_02…_08)`, S2 피아노 `_skill_02_trail_02`·오르간
  `_skill_02_trail`, S3 피아노 `_skill_03_trail_02`·오르간 `_skill_03_trail`; 맞으면 각 `_hit`)을 이벤트 사이에서 시뮬레이션과 같은 속도
  (`NOTE_FLIGHT`, 시뮬레이션 `NOTE`의 사본 — 테스트가 비교)로 날린다: 자유 비행은 방향대로 + 사인 흔들림(그림만, [추정] 모양: 초당 1.5번,
  0.6초에 걸쳐 진폭 `sine`까지), 추적은 대상의 명중점을 향해 회전(시뮬레이션과 같은 계산), 맞으면 맞은 프리팹을
  대상의 명중점에(`_spawnLocation` 2 — 2027-01-01, 전: 발밑; 피아노는 0.5초 더 지나감). 높이는 총구의 높이로 시작해 추적하며 명중점의 높이로 간다(2027-01-01,
  전: 땅 위 0.35칸 고정) — 판 위 자리는 사건의 x·y가 이미 총구라 높이만 더한다(재발 방지: `test/render/oblvns-note-flight.test.js`). 이벤트마다 위치를 시뮬레이션 값으로
  맞춘다. 음표 이펙트는 전투 시계로 돈다(`createFxLayer`의 `rate` = `interp.rate`, 꼬리 길이 = 속도 × 시간). 음표가 그려질 때는 그 공격의
  `atk` 이벤트 투사체 종류를 `'oblvnsNote'`로 바꿔 `fx.js`의 화살을 그리지 않는다(`fxgame`이 `handleEvent`보다 먼저 받음). 공식 이펙트가
  없으면(품질 낮음, WebP 없음, 번들 없음, 부하 3단계의 스킬 밖 음표) 화살 그대로. `fx.js FX_KINDS`에 `oblvnsNote`(그리지 않음) 1줄.
  `view.stats().fxGame.notes` = 날고 있는 음표 수. 같은 생성 이벤트를 쓰는 일반 공격 `oblvns_attack_01_hit`의 `dmg` 매핑은 사키코에게는 끈다.
  첸 S3 剑气 꼬리(`chen3_skill_03_trail_01`)는 `fx` 이벤트 방향으로 프리팹의 `rotation_z` 노드를 돌린다(`aimMover`, 좌우 반전 대신.
  용 머리는 0°에서 +x, 프리팹 기본 90° = UP). 벽에서 꺾일 때도 다시 맞춘다.
- 디버그: `/debug.html` — 샌드백 아레나 (2026-10-07, 관리자 요청 「스킬 효과음·타격음·스킬 이펙트 디버깅」).
  - 손패 기물 (관리자 요청 「望처럼 함정 기물을 쓰는 오퍼레이터 처리」): 고른 오퍼레이터의 `placeable` 기물(tokens.json·`data/backups.json` diy: 望 棋子 6, 赫默
    医疗探机, 巫恋 诅咒娃娃, 凯瑟琳 防护单元 2, 斯卡蒂 海嗣, 伺夜 狼群·缪尔赛思 流形 = 공격 범위 안에만)을 보드의 토큰 기물처럼 전투에 넣는다
    (`sandbag.js ownTokens / autoTokens / createSandbagBattle cfg.tokens` — PlayerState battleInput과 같은 `{ kind: 'token', tokenId, ownerUid }`).
    기본은 한도만큼 오퍼레이터 앞쪽 빈칸에 자동 배치, 「기물 놓기/치우기」 모드에서 타일 클릭으로 편집(한도·공격 범위 규칙 적용). 게임의 전투 화면
  (`render/app.js createFieldView`: 3D 보드·Spine 모델·`fx.js`·공식 이펙트 `fxgame.js`)과 오디오(`audio.js handleBattleEvents` + `voice.js`
  규칙)를 그대로 쓰고, 전투는 페이지 안에서 공유 시뮬레이션(`/sim/`, `battle/runner.js loadBrowserSim`의 사본 — runner.js를 import하면
  소켓에 묶인 러너가 생겨서)으로 돌린다 → 매치와 같은 이벤트 경로.
  - 지형: 7×7 타일 섬(행 7–13 × 열 2–8, 나머지 `#`)인 합성 스테이지 `debug_sandbag_<지형>` (평지 / 고지대 섞기 = 8·12행 `h`). 공식
    씬이 없는 id라 3D 보드는 클라이언트 아틀라스 타일로 절차 생성. 카메라는 섬에 맞춤(`setCamera('normal', { rect, fit })`).
  - 오퍼레이터: 일반/정예, 스킬, 모듈(정예), 방향. 빈 타일 클릭 = 이동, 오퍼레이터 클릭 = 방향 회전.
  - 장면(2026-11-16, 관리자 결정 「아레나 환경을 공식에 맞춘다」 — 공식 녹화와 칸 단위로 대조하려고): `sandbag.js SCENES`가 공식 녹화의
    배치를 섬에 놓는다 — 고른 오퍼레이터의 칸·방향, 저지 오퍼레이터(`cfg.blockers`, 같은 플레이어의 오퍼레이터를 고른 오퍼레이터 뒤에
    넣어 `arenaOp`는 그대로), 샌드백 자리(소수 열 = 그 옆 저지 오퍼레이터가 잡음 — 걸어온 적이 멈추는 자리처럼, 저지 반경 0.7071 안·
    최소 거리 0.5 밖), 상자(`arenaStage(…, crates)`: 실제 스테이지의 阻隔工事 `trap_1105_accrate` 기록을 그 칸에 복사 — 시뮬은 장애물,
    보드는 모델). `horn`(공식 혼 녹화): 오퍼레이터 섬 맨 앞 줄(7행) 2열 →, 저지 오퍼레이터 6열(대역 마터호른 `chess_char_1_02_a` — 녹화의
    저지 오퍼레이터는 누군지 모름), 샌드백 6.6열(쏜 유닛 뿌리에서 4.6칸·같은 줄), 상자 (8, 4)·(10, 4)(한 줄 뒤 2칸 앞, 그 두 줄 위).
    녹화의 노란 빗금 칸·붉은 수정 장치는 놓지 않았다(무슨 칸·장치인지 모름, 탄 길 앞이 아님). 섬 7×7에 카메라를 맞추는 것은 그대로라
    공식 화면과 원근이 같지는 않다. 장면 칸(저지 오퍼레이터·상자)은 클릭해도 무엇도 놓지 않고, 저지 오퍼레이터를 눌러도 방향이 돌지
    않는다. 「배치 초기화」가 장면을 끈다. 확인: `test/local-patch-debug.test.js` 「scene horn」(실제 시뮬로 저지·4.6칸·상자·혼의 공격).
  - 샌드백(`sandbag.js sandbagRecord`): 고른 적 모델(기본 重装防御者), 체력 1e9, 이동 0, 능력·스킬·특성 없음, 공격 0(=dmgType NONE,
    공격 안 함) 또는 지정값, 방어/저항 지정(기본 0), 정적 강체(밀리지 않음, 끌 수 있음). 절반 아래면 만피(`keepSandbags`), 즉사해도
    그 자리에 재생성(`reviveSandbags`). 기본 위치는 사거리 기준 앞 칸, 사거리가 자기 칸뿐(重装 护卫 등)이면 오퍼레이터 칸 0.35 앞에
    저지된 상태로(`defaultBags`). 샌드백 모드에서 클릭으로 추가(최대 8)/제거. 공격값만 주면 근접 적은 자기를 저지한 아군만 친다
    (`ai.js enemyAttack`) — 앞 칸에 선 샌드백은 저지되지 않으므로 치지 않는다.
  - 아군 공격(2026-10-10, 관리자 요청 「적들이 아군 오퍼를 공격 가능하게」): 켜면 샌드백이 원거리 공격자(applyWay RANGED, 사거리
    `ISLAND_REACH` 9 = 섬 전체)가 되어 섬 어디의 아군이든 친다. 공격값 0이면 그 적의 원래 공격력. 투사체가 있는 적은 자기 투사체가
    날고, 근접 적은 투사체 없이 타격 프레임에 맞는다(`proj: null`). 「오퍼레이터 버티기」(기본 켬): 스텝마다 체력이 25%(`KEEP_OP`)
    아래면 가득 회복하고 로그에 ♥ 줄 — 한 방에 75%를 넘는 피해면 쓰러진다.
  - 스킬 조작: SP 채우기(발동은 원래 규칙대로) / 지금 발동(조건·조작 쿨다운 무시) / SP 자동 회복 끄기(`spGain` 훅) / 아군 부상
    (메딕 확인용: 1.5초마다 최대 체력 20% 고정 피해, 35% 이하로는 안 깎음).
  - 로그: 전투 이벤트마다 매핑되는 공식 이펙트 이름(`fxmap.js effectsFor`), 실제로 시작된 효과음(`audio._play` 감싸기: 공격음/타격음/
    스킬음/키트 타격음…, 이름은 효과음 뱅크 키로 붙인다 — `audio.js _play`의 `bank`, 동시 재생 제한(`SfxLimiter.acquire`가 null)으로
    생략된 것은 빨강)과 대사(`audio.voice` 감싸기: 음성 게이트로 생략, 파일 없음 구분), 빠진
    데이터 경고(공격·타격·스킬 효과음 없음, 스킬 모드 파일이라 일반 공격엔 안 남, 키트 타격음 매핑 없음, 이펙트 번들 없음).
    오디오는 첫 클릭 전엔 이벤트를 버리므로 잠금이 풀리면 필드 유닛을 다시 넘긴다(`audio.setFieldUnits`).
  - 효과음·대사 파일 미리듣기와 추출된 이펙트 목록은 그대로(이펙트는 `view.debugFx` → `fxgame.debugPlay`로 오퍼레이터에, hit는
    샌드백에). 일시정지·0.1초 진행·속도(0.25–2×)·품질·음성 언어·볼륨·사거리 표시. 공식 이펙트는 게임처럼 실시간으로 돈다(속도와 무관).
  - URL: `?op=<charId>&elite=1&skill=<n>&module=<id>&dir=<DIR>&enemy=<key>&terrain=<flat|high>&attack=1&fx=<bundle>/<prefab>&scene=horn`.
  - 2026-10-10: 효과음 제한기가 `tryAcquire`에서 뱅크별 `acquire`로 바뀐 뒤(공식 SoundFXBank) 로그 감싸기가 옛 함수를 찾다 시작 단계에서
    멈춰 모델·전투가 안 떴다 — 감싸기를 `acquire`로 바꿈. 오디오 내부를 감싸는 곳이라 `audio.js` 구조가 바뀌면 함께 확인할 것.
- 荒芜拉普兰德(라플란드 더 데카덴차) S3 늑대 (2026-10-06, 관리자 제보): 원본 sim의 드론은 위치만 있는 가상 유닛이라
  클라이언트에는 시작·공격 때의 `drones`/`drone` 퍼프만 갔다. `kits/ops/op-whitw2.js` S3 onTick에 한 줄(local patch)로 0.15초마다
  `fx 'whitw2Drones' {id, d: [x, y, …]}`(드론 위치)를 보내고, `fxgame.js wolfFx`가 드론마다 공식 늑대를 띄워 위치를 따라가게 한다.
  근거: EN `[uc]projectiles.ab` `projectile_chr_whitw2_funnel_s3_1…4`의 `_mainEffect` = `whitw2_skill_03_token_trail_01`(늑대, 7초 →
  스킬 동안 반복). 드론 공격은 `whitw2_skill_03_token_hit_01`([추정] 이름 기준 — funnel 프리팹에 hit 목록 없음). 스킬 종료·퇴장에 끝.
  `render/fx.js FX_KINDS.whitw2Drones`는 `none`(이펙트 추출이 없으면 예전처럼 퍼프만). 테스트: local-patch 「荒芜拉普兰德 S3 wolves」.

- (스킬 타격 효과음 · 스킬 모드 효과음·믹서 볼륨은 `docs/rules/audio.md` 「스킬 효과음」으로 옮겼다.)
- 스킬 중 공격 이펙트·이펙트 배속 (2026-10-07, 공식 비교 — 비공개 조사 기록):
  - 공식: 스킬 모드의 공격 능력에 `_castEffects`가 붙어 `*_skill_0N_start`는 스킬 중 **매 공격**(CAST_START)에 나오고, 발동 순간은 Begin
    애니 + 버프 루프뿐이다. 스킬 모드가 일반 공격 이펙트를 그대로 쓰는 경우도 많다. 이펙트는 전부 scaled time(배속을 따름).
  - `tools/local-extract/char_modes.py`가 모드별 `cast`(시전자, Attack_A/B/C 같은 대안 능력은 첫 것만, `_down_` 등 방향 사본 제외)·`hit`(모드의
    `_hitEffects`/`_inputTargetEffects`/`_castTargetEffects` + 모드 주 투사체의 `_effectsWhenHit`/`_effectsWhenReached`)·`trail`(주 투사체
    `_mainEffect`, 다음 단계용)을 `local-char-modes.json`과 `public/assets/local/fx/modes.json`(git 밖, 이펙트 추출본과 함께 동기화)에 쓴다.
    `proj`는 모드 자신의 탄(`projectile_chr_<이름>[_default|_s<n>|_<X>]`)이 먼저 — 드론·재능 탄 앞(효과음 쪽도 이 순서를 씀: 라플란드 S1 본탄 타격음).
    스킬→모드 규칙은 `shared/skill-modes.js`(효과음 도구와 공유).
  - `render/fxgame.js`: `modes.json`에 있는 오퍼레이터는 공격마다 그 공격의 모드(스킬 중이면 스킬 모드, 아니면 Default) 바인딩 `cast`를
    공격자에(ATTACK_GAP 0.2초), 타격 때 `hit`(최대 2개)를 대상에 튼다. 바인딩된 시전 이펙트가 있는 스킬은 발동 때 start 일회성을 틀지 않는다
    (버프 루프는 그대로 이름 매핑). 바인딩이 없거나(모드 없는 스킬 = 능력형) 추출본에 없으면 예전 이름 매핑(`fxmap.js effectsFor`). 판단은
    `fxmap.js attackMode`/`boundEffects`. 타격 이펙트는 공격 1회당 1번(첫 피해 — 표식·지속 피해 틱마다 뜨던 것 제거, `audio.js`와 같은 규칙).
  - 배속: 이펙트 시계(`clockS`: 간격·종료)와 모든 이펙트 갱신이 전투 시계(`rate` = 보간 버퍼의 게임 속도)를 따른다(예전엔 음표만). 확인:
    같은 프리팹이 0.25×에서 1×보다 약 4배 길게 재생.
  - 전 오퍼레이터 추출 (2026-10-07, 공식과의 차이로는 가장 컸던 것): 풀 126명 중 이펙트가 없던 99명의 번들을
    기본 스킨 전체로 추출(`fx_extract.py --bundle …` ×99, 11분, 오류 0). 번들 125개·프리팹 1,955개, `public/assets/local/fx` 25 → 58MB.
    클라이언트에 전용 번들이 없는 2명(엑시아 `char_103_angel`, 盟约·辅助干员 `char_616_pithst`)은 절차 이펙트 그대로였다(2026-10-21 다른 번들에서 `--pack` — 아래 「다른 번들의 바인딩 프리팹」).
    Chrome 일괄 점검(124명 × 스킬 372개, 페이지 오류 0): 바인딩 시전 이펙트가 있는 187개 중 156개 재생(나머지는 측정 창 2.6초 안에 공격이
    없거나 시뮬레이션에서 스킬이 공격 전에 끝나는 경우). 이 추출로 두 가지를 고쳤다 — ① 자기 스킬 이펙트가 번들에 없는 스킬(저티어 S1 다수: 공식은
    추출 안 된 공용 버프 이펙트)은 발동 표시가 아예 없어졌다 → `ownsSkill`이 그 스킬에 공식 start/buff/모드 이펙트가 있을 때만 참(아니면 절차 금색
    빛기둥), ② 모드 바인딩 없는 스킬의 지속 범위(사리아 `skgoat_skill_01_range`): `fxmap.js effectsFor('skillBuff')`에 `…_range(_0N)` 1개 추가, 모드
    `attach`와 합쳐 중복 없이 한 번.
  - 추출 범위: 바인딩된 이펙트 241개 중 69개가 추출본에 없었다(예전 추출이 스킬 일부만) → 16개 번들(nearl2 siege2 whitw2 blaze2 angel2
    sbell2 dusk yu cello aglina rosmon titi pepe mlynar lemuen pasngr)을 기본 스킨 전체로 다시 추출(`fx_extract.py --bundle …`, 19→25MB). 남은
    3개는 aglina가 다른 번들(`glassb_*`, `common_magic_trail_01`)을 씀(2026-10-21 `--pack`으로 넣음).
  - `stats().recent`(최근 시작한 프리팹 24개)를 `/debug.html` 로그가 「✦ 이펙트 재생」으로 보여 준다.
  - 모드 버프 이펙트 `attach` (2026-10-07 관리자 제보): 모드의 Talents 능력이 거는 버프의
    `overrideEffectKey`(丰川祥子 S3 `oblvns_s_3[eff]` → `oblvns_skill_03_range`)를 `char_modes.py`가 모드별 `attach`로 뽑고, `fxgame.js`가 그 스킬이
    켜져 있는 동안 오퍼레이터 아래 층에 버프로 띄운다(스킬 끝에 멈춤). 공격이 대상에 거는 버프(`_activeBuffs`)는 넣지 않는다. 모드 능력이 붙이는
    이펙트도 같다: 시전기의 `_attachEffects`와 능력의 `_effects` 목록(비르투오사 S3 `GeneralAbilities` → `cello_skill_03_buff_01`·`_front_02`·
    `_buff_range`, 阿斯卡纶 S3 `ascln_skill_03_range_01` — 관리자 제보). 기본 모드(0)의 `attach`는 아래 「기본 모드 attach」(2026-10-21).
  - 검은 사각형 (2026-10-07 관리자 제보): 이펙트 층은 페이지 위의 투명 캔버스인데
    `premultipliedAlpha: false`라, 가산(Additive) 재질도 캔버스 알파를 쌓았다 → 알파 없는(검은 바탕) 텍스처가 검은 사각형으로 합성되고, 밝은
    글로우도 아래를 살짝 가렸다. 캔버스를 premultiplied로 바꾸고(`fxgame.js`) 재질의 알파 채널 블렌드를 따로 지정(`fxplayer.js makeMaterial`:
    가산 = 알파 그대로(Zero, One), 알파 블렌드 = premultiplied over(One, OneMinusSrcAlpha)). 추출본 604개 중 가산 + 알파 없는 텍스처 155개가 해당.
    불투명 캔버스(벤치)의 그림은 그대로 — 픽셀 비교(GPU Chrome) 604개 × 4프레임 차이 0. 알려진 빈 곳: 望의 연결선
    `token_wang_passive_01_line`은 LineRenderer 3개라 추출기가 지원하지 않아 아무것도 안 그린다(양 끝을 코드가 바둑알 위치로 정함 — 별도 작업;
    2026-10-22 「추출기가 못 읽던 모양」에서 줄 양 끝에 놓음).
  - 스킬이 끝나면 그 버프·범위 이펙트를 즉시 지운다(`stopBuffs(id, true)` — 예전엔 방출만 멈춰 입자가 약 1초 남았다: 관리자 제보). `stats().buffs` = 지금 켜진 버프 이펙트.
  - `/debug.html`은 시작할 때 게임처럼 리소스 캐시를 목록과 맞춘다(`resources.js installResources` → reconcile). 리소스 워커는 `/assets/`를 경로로
    캐시해 두고 내주므로, 게임 페이지를 다시 열기 전에는 디버그 페이지가 다시 만든 `fx/index.json`·`fx/modes.json`의 옛 사본을 받았다(사키코 S3
    범위가 관리자 브라우저에서만 안 보였던 원인 — 옛 사본을 심어 재현·확인).
  - 확인: `test/local-patch-fxmodes.test.js` 4개, 디버그 아레나(阿斯卡纶·维什戴尔·赤刃明霄陈 S3: 매 공격 S3 시전·타격), 25명×스킬 브라우저 일괄
    (바인딩 시전 이펙트가 있는 48개 중 45개 재생 — 나머지 3개는 키트가 공격을 대신함: 荒芜拉普兰德 S3 늑대, 丰川祥子 S2 음표, 耀骑士临光 S2), 페이지 오류 0.
  - 레이어 (2026-10-07 관리자 제보): 시전자에 붙는 이펙트(버프 루프에 더해 시전·스킬 시작)를 모두 유닛
    캔버스 아래 층에 그린다(오퍼레이터가 위). 대상에 맞는 타격 이펙트·투사체 꼬리·음표·剑气는 위 층 그대로. `/debug.html`의 이펙트 목록 재생도 같다
    (오퍼레이터에 = 아래, 샌드백에 = 위). 2D 보드에서는 예전처럼 둘 다 위. 같은 제보의 나머지 원인: 원본 `fx.js skill()`의 절차 발동 연출(금색
    빛기둥·플래시·충격파 링, 유닛 위 층 — 공식 클라이언트에는 없음)이 공식 이펙트가 있는 오퍼레이터에도 나왔다 → `fxgame.js ownsSkill(view)`가 참이면
    (추출 번들 있음, 품질 low 아님) `app.js`가 `fx.skill(v, on, { burst: false })`로 부르면 아무것도 안 그린다 — 예전엔 바닥 오라(도는 금색 육각형)를 남겼으나 공식에 없어 뺐다(관리자 결정 2026-10-07, `fx.js` 2줄, `app.js` 1줄).

- 투사체 꼬리 (2026-10-07): 공격 모드의 주 투사체 `_mainEffect`(`modes.json` `trail`)가 있으면 `fxgame.js`가 그
  프리팹을 쏜 사람에서 (움직이는) 대상까지 시뮬레이션의 비행 시간(`fx.js projSpeed` — 피해와 같이 도착, 곡사는 fx.js와 같은 포물선)으로 날리고,
  `fx.js`의 절차 탄은 그리지 않는다(`arrowKind` → `'officialTrail'`). 높이: 처음엔 양끝 0.35칸이었으나 지금은 쏜 사람의 공격 마운트 점 → 대상의
  hit 점(29159794, 2026-10-10 「시전 이펙트 시점·붙는 대상」 ⑤), 비행 방향으로 회전, 도착하면 방출을 멈추고 사라진다. 그 꼬리의
  첫 발은 파일을 받는 동안 절차 탄 그대로(안 보이는 탄 없음), 동시에 12개(`MAX_TRAILS`) 넘거나 부하 3단계면 절차 탄. 바인딩된 꼬리가 있는 오퍼레이터:
  추출된 25명 중 14명 이상(일반 공격) + 스킬 모드. `stats().trails`/`trailAt`(디버그). 확인: 디버그 아레나에서 위셔델·아처·르무엔·파싱어·라플란드·
  치우바이 비행 좌표·화면.

- 관리자 제보 묶음 (2026-10-07, 비공개 조사 기록; 그중 두 건은 9ac38090). 고친 것:
  - **스킬 발동 이펙트 고르기** (`fxmap.js activationEffects`): 이름 매핑 ∪ 스킬 자신의 이펙트(아래 `skills[i]`)에서 다음을 뺀다 —
    ① 그 오퍼레이터의 모드가 공격의 cast/hit/trail로 묶은 프리팹(85d83c89 `_range` 규칙의 회귀: 수르트 S3 range는 대상 타격, 무에나 S3 range_01·buff_01은
    매 공격 시전, 르무엔 S3 crosshair_range는 조준 투사체 — 17개 스킬이 발동 때 시전자 몸에 한 번 더 틀었다), ② 스킬이 대상에 거는 것·끝에 트는 것
    (target / targetBuff / end), ③ 키트 이벤트가 그리는 것(`fxgame.js KIT_OWNED`: 余 `yu_skill3_range_01`). 스킬이 스스로 시전하는 프리팹(`_castEffects`)은
    이름이 `_buff`/`_range`여도 루프가 아니라 한 번. `ownsSkill`도 같은 목록으로 판단.
  - **스킬 단위 바인딩** (`char_modes.py skill_effects` → `modes.json`·`local-char-modes.json` `skills[i]`, 스킬 순서): 그 스킬 프리팹(`[uc]skills.ab`)의
    `_castEffects`(`_oneshot` 1 → `cast`, 0 → `castLoop`; 시작과 끝은 아래 「스킬 시전 이펙트의 시작과 끝」), `_buffs[].overrideEffectKey`(`buff`, 시전자 루프),
    `_activeBuffs`(`targetBuff`, 대상 표식), `_hitEffects` + 능력 투사체의 `_effectsToTargetWhenStart`/`_effectsWhenHit`/`_effectsWhenReached`(`target`),
    이름이 `End…`인 능력은 `end: { cast, hit }`(풀에서 데겐블레허 S3 하나). 텍사스 S2는 파일 이름이 `_skill_01_`이라 이름 매핑으로는 0개였다.
    공격 이벤트 없이 피해를 주는 순간은 `fxgame.js expect()`/`pendingHit()`: 사건 `castHit`(즉발·충전 `state` 스킬은 엔진이 그 프레임에 낸다, 2026-11-05) 틱의 'dmg'(대상당 한 번)에 `target`(텍사스 S2의 검은 2026-12-25부터 검마다 제때 생겨, 키트 사건 'swordRain' `{ id, src }`가 대상에 그린다),
    키트 fx 'slash'(데겐블레허 연속 베기)의 'dmg'에 `targetBuff`(대상당 한 번, 스킬 끝·대상 사망에 멈춤), 'finale'(시뮬레이션이 onEnd에서
    'skill' off 전에 냄)에 `end.cast`(시전자), 0.333초 뒤 마무리 일격의 사건 `['castHit', id, 'end', [대상 id…]]`이 적은 대상마다 `end.hit`(2026-12-09: 그 틱 'dmg'를 기다리지 않음 — `EndAttack`의 `_hitEffects`는 `UberEffectEmitter`가 쏠 때 대상마다 트는데, 공식 클라 `AbilityStandard.OnCastOnTarget`은 피해 동작 뒤 결과를 보지 않고 행동 요소의 `OnCastOnTarget`을 부르고 `HitEffectOptions.OnCastOnTarget`도 빗나감을 안 봄. 그래서 회피된 마무리에도 나온다 — 이펙트 골든 `boss-boss_5-pair`에서 빠졌던 것은 보스 `enemy_2016_csphtm`의 회피(체력 50 % 아래 10 %)였다; 그 틱 피해는 여전히 이 순간이 가져감. 재발 방지: `test/render/pick-moment-fx.test.js` 「锏 S3」, `test/sim/skill-strike.test.js` 「a dodged finisher」). 시전 뒤에 맞는 스킬(위 S2·치우바이 S2·울피아누스 S3, `rules/sim.md` 「지속 스킬의 효과가 나는 시점」)은 `['castHit', id]` + 그 틱 'dmg'에 `target`. 다른 유닛이 1초 안에 공격한 대상은 그 'dmg'가 시전자의 것일 때만, 4.5칸 밖 대상은 가로채지 않는다.
    (2026-10-21) 시전자와 같은 편 대상(적이 오퍼레이터에게 준 피해), 'dmg' 6번째 칸(공격자)이 시전자 아닌 다른 오퍼레이터인 피해도 가로채지 않는다 —
    공격자가 시전자·그 소환물(维什戴尔 그림자 `token_10035_wisdel_wward` 등: 소환 관계는 스냅숏에 없어 오퍼레이터만 거름)·무출처(null)면 받는다. 골든 전
    수에서 가로챈 피해의 대부분이 다른 오퍼레이터·적의 것이었다(이벤트 골든의 `- spawn … → ally` 줄, 塑心 S1·夕 S1 등의 `→ enemy` 일부가 빠짐). 공격자를
    시전자와 똑같이 맞추면 소환물·무출처 피해까지 빠졌다(10-21 첫 시도).
    (2026-12-09) **취소된 피해의 타격**: 회피·무적(무적·수면)·`hit` 처리기의 취소·限伤으로 취소되거나 보호막·처리기가 다 받아 HP에 안 닿은 피해도
    대상에 타격 이펙트가 난다 — 공식 클라 `AbilityStandard.OnCastOnTarget`은 피해 동작 뒤 결과를 보지 않고 행동 요소의 `OnCastOnTarget`(`_hitEffects`)을
    부르고, 투사체 `Projectile.OnHitTarget`도 결과를 안 보고 `EffectBehaviour.OnHitTarget`(살아 있는 대상)을 부른다. 시뮬레이션은 그런 피해마다 'dmg' 대신
    `['voidHit', 대상, 0, 종류, 0, 공격자, dot, strike]`(`damage.js voidHitEvent` — 'dmg'와 같은 칸)를 내고, `fxgame.js`는 그것을 'dmg'와 같은 갈래로 받는다:
    평타 타격(`lastAtk`), 인자 없는 `castHit`의 기다리는 순간(`pendingHit`: 치우바이·울피아누스·위·아이린·체르니), 적 능력 타격 모두. 피해가 0인 일격·`silent`는 내지 않음.
    9번째 칸(키트 순간)은 피해를 기다리지 않는 이펙트에만 싣는다(2026-12-13, 키트가 피해에 `momentOnVoid`를 적음) — 버프 그래프에서 피해 노드 뒤의 `CreateEffect`는 피해가 취소되면(회피·무적·보호막이 다 받음) 돌지 않는다(2026-12-11 공식 클라에서 확인:
    `Entity.ApplyModifier`가 거짓 → 피해 노드가 실패 → 목록이 거기서 멈춤; 그 뒤 `AlwaysNext`도 실패 노드 바로 뒤가 아니면 닿지 않음 — 목록은 앞 노드가 건너뛰어지면 끝남). 싣는 것(공식 클라에서 확인):
    유키 마코토 S3 `makoto_s3_1_standin`(ON_CALCULATE_DAMAGE), 엔텔레키아 S2(`AOEDamage._DealDamageAndEffect`가 피해 결과를 안 보고 `CreateEffect`), 위디 S3·나란투야 S2·지에윈 S2 원반·아르케토 S2 튕기는 화살(투사체
    `_effectsWhenHit`·`_effectsWhenReached` — `Projectile.DealHitTarget`), 스노우헌터 재능 1(능력 `_actions`가 피해 앞에서 `CreateEffect`), 데겐블레허 S2(피해 전에 붙는 버프 `[blocked]`·`[not_blocked]`의 제 이펙트).
    모피어스 S1(능력 `MeleeAttack`의 `UberEffectEmitter` `_hitEffects` `morphs_skill_01_hit_01`, 2026-12-14). 안 싣는 것: 피해 노드 뒤의 `CreateEffect`(네크라스 S2·트라고디아 S2·홈바운드·쏜즈 더 로드스타 S2·S3·유키 마코토 S2·테리토리야·
    클레멘티아·스펙터 디 언체인드 S3(`ghost2_s_3[attack]`)·쥐 S2·프라마닉스 더 프레리타 재능·Miss.Christine 재능·위 재능·디아만테 S1·S2·만트라 재능·필라에 S2·님프 S3 — 님프는 마법 피해 뒤 `AlwaysNext`로 원소 피해까지 가지만 둘 다 같이 취소됨).
    대상 쪽 처리기가 'dmg' 뒤에 붙이는 순간(`battle.hitFx`)은 마지막 인자 `onVoid`가 참일 때만 취소된 피해의 `'voidHit'`에도 붙는다(2026-12-14,
    `damage.js hitFx` — 보호막이 다 받은 타격은 그 `damaged` 처리기가 `'voidHit'`을 찾음). 참인 것(공식 클라에서 확인): 버프의 제 이펙트(왕 S3 `wang_stone3_t[damage]`
    `overrideEffectKey` `doroth_bomb_hit`, 인디고 S2 `indigo_s_2[damage]` `effectKey`, 쏜즈 재능 1 `thorns_t_1`), 취소 전에 도는 그래프의 것(미니멀리스트 재능
    `malist_t_1` ON_CALCULATE_DAMAGE, 이그제큐터 디 엑스 포에데레 S3 `excu2_s_3[mark][effect]` ON_OUTPUT_DAMAGE, 버블 재능 1 `bubble_t_1` ON_TAKE_DAMAGE).
    거짓: 피해 노드 뒤의 것(스카디 더 커럽팅 하트 S1 `DamageSplit` 뒤, 불피스폴리아 `vulpis_t_1[vfx]`, 적 `enemy_mhboar_crash`·`enemy_mnctur_collide_char`·
    `wintun_m1_s1[real_damage]`·`ymgtop_m1_t[rotate_attack]`), 처치에 붙는 것(루실라 S2·아스카론 S2). 재발 방지: `test/sim/void-hit-event.test.js`
    「every hitFx call is decided for a cancelled hit」(`HIT_FX`). 유키 마코토 S3이 무적·수면 대상을 칠 때도 실린다(2026-12-14: 출처의 ON_CALCULATE_DAMAGE는 취소 전에 돎 — `rules/sim.md` 「무적·수면 대상에게 간 피해의 계산」). 타격 소리는 `audio.md` 「공격 소리 신호」 「HP에 안 닿은 타격」.
    같은 순간 같은 대상의 타격을 한 번으로 줄이는 `HIT_GAP_S`(0.12초, 이 포크의 솎음)는 재능 자체 공격(`sig`, 圣约送葬人 'T.1')을 따로 센다 — 회피된 S2 공격의
    타격이 이제 나오면서 뒤따르는 T.1 사격의 `excu2_beidong_hit`가 솎여 사라졌다(이펙트 골든 roster-014); 공식은 두 능력의 타격을 다 튼다.
    재발 방지: `test/sim/void-hit-event.test.js`, `test/render/pick-moment-fx.test.js` 「voidHit」.
  - **4방향 회전**: `_useFourDirectionalFace: 1`인 이펙트(풀 12명: 野鬃 S2 start 등, `modes.json turn`)는 좌우 반전 대신 프리팹의 `rotation_z`를
    유닛 방향으로 돌린다(RIGHT 0° / UP 90° / LEFT 180° / DOWN 270°, 첸 S3 검기와 같은 `aimMover`). 좌우는 지금 그려진 방향(visFacing).
    `_directionType`의 방향별 사본(위·아래 배치)은 아직 기본 사본만 [남음].
  - **키트 이벤트** (`fxgame.js kitFx`): 余 S3 'firewall' → 벽이 지나는 줄(`fx.js wallTiles`, `app.js` `fieldRect` 옵션 1줄)의 칸마다
    `_root` + 앞 모서리 조각(2026-10-10 공식 클라대로 배치 — 아래 「위 S3 화염벽 배치」), 스킬이 끝나면 멈춤;
    'firewallBlock' → `yu_skill3_annex_01`. 르무엔 S3(S3 장착일 때만 — S2 조준도 같은 'lock') 'lock' → 대상에 `crosshair_02`(잠금이 끝나 첫 포탄이 뜰 때까지 — 아래 「르무엔 S3」;
    빔·조준 원은 그 대상의 포탄까지, 잠금 순서 = 착탄 순서), 'bombardShell' → `trail_02`를 착탄 지점(바닥)에 돌리지 않고 그대로 틂 — 떨어지는 모양은 프리팹 자체 클립(`pos` 노드 y 7.27 → 0.31, 0.27초,
    `static_offset` X −30° 안이라 30° 카메라에서 화면 수직)이고, 공식 포탄 투사체도 이동 없이 `_lifeTime 0.25` 뒤 도착하는 정지 투사체다
    (관리자 제보 2026-10-22: 예전 「3칸 위에서 수직 낙하」는 루트를 90° 돌린 채 클립의 낙하와 겹쳐 45°로 비스듬히 날아왔음), 'bombard' → `hit_01`. 셋 다
    `ownFx`라 `fx.js` 2D 대역(빨간 조준 원·주황 폭발)은 안 그린다.
  - **셰이더** (`fxplayer.js`): Dissolve … Double 재질(`_DissolveTex_01/_02`, `_Amount_01/_02`, `_BorderWidth_01/_02`; 재질에 남은 `_Amount`는
    쓰지 않음 — 클립도 _01/_02만 움직임) → 무에나 S3 꽉 찬 반원판·데겐블레허 마무리 조각; 메시 정점 색 `col`(알파로 가장자리를 지우는 베기·고리 메시
    446/665) → 실버애쉬 S3 호 끝; `Torappu/Particles/Rim/*`(6개) 법선 계산 + 알파 × (1−|N·V|)^`_RimPower` [추정 식] → 마터호른 S2 보호막(흰 덩어리 → 돔);
    바닥 아래 잘라내기: 깊이 비교하는 재질(`_ZTest` 0·8 아님)의 렌더러는 `FxInstance opts.floor`(유닛이 선 땅 높이, 기본 0) − 0.05 아래 픽셀을 버림
    → 수르트 S3 5칸 왼쪽 빛(`gx_glow`), 르무엔 조준 고리. 처음(이 절)에는 노드가 바닥보다 0.25 넘게 아래인 렌더러로 좁혔다가 2026-10-26에 모든 깊이 비교
    재질로 넓힘 — 아래 「바닥 자르기 — 깊이 비교 재질 전부」. 픽셀 비교(GPU, 그때): 새 기능을 끈 판 0 차이, 켠 판은 정점 색 568·Double 29·Rim 5·바닥 2 프리팹만 다름.
  - **렌더러별 위/아래 층** (8388f42f의 「시전자 이펙트는 전부 아래」를 바꿈): 공식은 캐릭터 Spine이 깊이를 안 쓰고 Default 레이어 order 0이라 이펙트
    렌더러의 sortingOrder > 0(또는 0이면서 파티클 fudge < 0)이면 캐릭터 앞, 나머지는 뒤다(마터호른 S2 돔 `hudun` order 0 + `hudun_2` order 1). 품질 'high' +
    3D 보드일 때 시전자 이펙트·상태 이펙트(⑤)·바닥 키트 이펙트는 `FxInstance split`으로 렌더러마다 `FX_BACK`/`FX_FRONT` 층을 달고, 공유 장면
    `layers.split`을 아래 캔버스(자기 장면 다음 FX_BACK)와 위 캔버스(FX_FRONT 다음 자기 장면)에 한 번씩 그린다(텍스처 업로드가 두 렌더러에 각각 — 'medium'
    이하·2D 보드는 예전 규칙). 따라서 아스카론 S3 시전 섬광 등 order > 0 조각은 다시 오퍼레이터 위에 온다 — 덮는다는 제보가 오면 공식 캡처와 비교한다.
  - 확인: `test/local-patch-fxmodes.test.js` +2(activationEffects 합성 + 실제 바인딩 9개 — 모드 필터를 빼면 실패), 디버그 아레나(Chrome): 텍사스 S2 range·검, 데겐블레허 S3 start_01/02 → 마무리 end/start_03/04/hit_2, 수르트 S3 range가 대상에, 野鬃 S2 오른쪽·위쪽 배치,
    余 S3 열 전체 벽, 르무엔 S3 표식 5·포탄 5·착탄 5, 마터호른 S2 돔이 위에, 무에나·레인프로스트 반원.
- 관리자 제보 재수정 (2026-10-07 저녁, 공식 인게임 녹화 10개 — 비공개 녹화: 리드 이격·위·데겐블레허·텍사스 이격 S2/S3·첸·수르트·르무엔·
  실버애쉬 이격 S2·블레이즈 이격 S3). 확인은 디버그 아레나 연속 캡처·프리팹 단독 재생·인스턴스/입자 수 측정. 셰이더는 클라이언트
  `[uc]shaders.ab`의 셰이더를 직접 읽어 확인했다.
  - **대상 타격 이펙트가 전부 안 보이던 회귀** (1f5ecd41): `play()`가 대상에 붙는 hit까지 `split`(렌더러를 층 1/2로)으로 만들고 층 0만 그리는 위 캔버스에
    넣어, 품질 high + 3D 보드에서 모든 타격 이펙트가 사라졌다(블레이즈 S3 폭발). split은 split 장면에 들어가는 것(시전자)만.
  - **LineRenderer** (`fx_extract.py lineR`, `fxplayer.js LineRenderer`): 점 목록·폭(widthMultiplier, 클립 `width`)·폭 곡선·색 그라디언트·텍스처 모드
    (Stretch / Tile = 거리 / 구간별)로 시선 정렬 띠. Unity처럼 효과가 끝날 때까지(stop) 남는다. 월드 좌표 선(스크립트가 점을 정함, 르무엔 S2 등)은
    이펙트 공간에 그대로 그림 [추정]. 클립의 텍스처 ST(`_MainTex_ST` 등, 흐르는 점선)도 바인딩. 21개 프리팹.
  - **르무엔 S3**: 'lock'마다 대상에 `trail_01`(하늘에서 내려오는 붉은 빔 4겹) + `crosshair_range`(수축하는 조준 원, 조준 투사체 `_mainEffect`) +
    `crosshair_02`(표식) + `crosshair_01`(buff lemuen_proj_s3_effect의 한 번 섬광). 빔·조준 원은 그 대상 포탄이 떨어질 때 즉시 지움.
    표식은 잠금 단계가 끝날 때(첫 포탄이 뜰 때) 끝난다(2026-10-27, 관리자 제보·공식 녹화: 폭격이 시작되면 쐐기가 사라지고 빔·붉은 빛은
    그 대상 포탄까지 남음): 버프 `lemuen_proj_s3_effect`는 스킬 버프 `lemuen_s_3`에서 갈라진 버프(`AttachAsDerivedBuffById`, 부모와 함께 끝남)라
    버프 이펙트 끝(`Effect.FinishMe`)대로 첫 계(`fixed` 아래 전부)가 멈추고 `_delayToFinish` 0.5초 뒤 사라짐(`fxgame.js endLemMark`, 그 대상 포탄이 그 전에 떨어져도 끊지 않음).
    표식은 대상마다 하나(2026-10-27, 공식 클라에서 확인): 조준 투사체 끝 버프 `lemuen_proj_s3_effect`(`disableOverride` — 잠금마다 따로)의
    `overrideEffectKey`라 버프 이펙트 규칙(`Entity.AddBuffEffect`, 이름당 하나·참조 수)을 따른다 — 같은 대상을 다시 잠그면 새로 붙이지 않음
    (`fxgame.js lemMarkFx`; 관리자 제보 2026-10-27 영상: 잠금마다 붙여 계속 켜진 가산 광원 `glow add`가 겹쳐 밝고 오래 남음).
    섬광·빔·조준 원은 잠금마다 하나(CreateEffect·투사체 이펙트). 빔·조준 원의 「포탄 때까지」는 공식 녹화로 확인(2026-10-27 재대조: 다른 대상 포탄이
    떨어진 뒤에도 빔·붉은 빛이 그 대상 포탄까지 남고, 두 번 잠근 대상은 두 번째 포탄까지; 표식 쐐기는 폭격 시작에 멈춤 — 버프 사슬대로).
    S3 도중 쓰러짐·강제 퇴각('die')이면 포탄이 안 오므로(킷 onEnd 'death') 이때 시전자와 함께 끝난다(관리자 제보 2026-10-10: 대상이 죽거나 30초까지 남았음; 2026-11-05, 공식 클라에서 확인): 스킬 버프 `lemuen_s_3`의
    `ON_OWNER_FINISH` → `FinishManagedProjectiles`가 조준 투사체(`projectile_chr_lemuen_s3_aim` `_managedBySource` 1)를 `Projectile.Interrupt`로 끊는다. `StopMe` → `OnProjectileStop`이 조준 원(`_mainEffect`, `ClearMainEffectIfNot`)과 빔(`_effectsToTargetWhenStart`, `EffectBehaviour.m_effects`)을 `Effect.FinishMe(false)`로 끝내고, 두 프리팹은 `_delayToFinish`가 없어 바로 회수되므로 포탄 때처럼 바로 지운다. 표식은 갈라진 버프가 부모와 함께 끝나 폭격 시작 때처럼 `_delayToFinish` 뒤 사라진다(`endLemMark`). 2D 대체 조준 원(`fx/locks.js`)은 원래 그렇게 함.
    재능 通缉 'lemuen:wanted' → 상태 이펙트 `lemuen_talent_buff_01`(char_lemuen_range_aim[effect], 머리 — 프리팹 `_spawnLocation` 4, 공식 클라에서 확인).
  - **Ram 계열 셰이더** (클라 셰이더): `_RamTex`는 디졸브 경계 색 램프가 아니라 렌더러 uv × `_RamTex_ST`로 샘플해 rgba에 **곱하는** 텍스처 → 첸 S3 범위 벽이
    흰색 → 황갈색(모래 바닥에서는 거의 안 보임). **디졸브** = sat((d − amount + border·(1 − roundEven(amount + .5))) / border) — amount 0이면 아무것도
    안 잘림(어두운 텍셀이 구멍·점무늬로 보였음). **디스터브** = 노이즈 .r × 세기(−.5 중심 없음). `_ToggleUse*`는 Disturb Anchor만, `_UseDissolveTex`는
    Dissolve(CustomData)만 선언 — 나머지 셰이더에서는 재질에 남은 값일 뿐이라 무시(항상 켬). **Rim**: rim 항이 색에도 곱해지고 Rim Tint는 ×2 없음
    (Rim Texture·Additive는 ×2) → 쿠오라 S2 돔이 반투명.
  - **order 0 입체 메시는 앞** (`FxInstance split`, `WRAP_H` 0.3칸): sortingOrder 0·fudge 없는 메시 중 높이가 있는 것(돔·껍질)은 유닛 앞(공식은 order 0을
    거리로 정렬 — 쿠오라 S2 육각 돔이 그녀를 덮음, 영상), 평평한 바닥 데칼은 뒤.
  - **`_spawnLocation`** (`fx_extract.py spawn`: 루트 컴포넌트 원시 필드 #13, buff_stun 4·buff_slowdown 1·buff_sleep 2로 검증): 2(몸 HIT)·4(머리)인 이펙트를
    유닛에 붙일 때 그 높이로 올림(`fxgame.js lifted`) — 수르트 S3 타격 불덩이가 몸에. 1 발·5 바닥 중앙·8(미확인)은 땅. 전 번들 재추출(목록 그대로 `--prefab`).
  - **지속형 패시브의 스킬 상태** (`fxgame.js skillByFlag`): 텍사스 이격 S1~S3는 'skill' 이벤트 없이 켜져(시뮬레이션 skills.js) 모드가 Default로 남아 평타
    이펙트만 나왔다 → 공격 때 뷰의 `UF.SKILL` 플래그로 발동·루프·모드를 맞춤. S3 검우: 시뮬레이션 'swordRain'에 `src`(`op-texas2.js` 1줄) →
    대상에 `texas2_skill_03_hit_02`(투사체의 `_effectsToTargetWhenStart`, 공식 클라에서 확인; 처음 쓴 `texas2_skill_03_hit`는 2026-10-08 바로잡음(아래 「텍사스 디 오메르토사 S2 발동·S3 검우」).
  - **리드 이격**: 灼痕 'reed2:scorch' → 상태 이펙트 `reed2_debuff_01`(주황 X, 몸 — 프리팹 `_spawnLocation` 2, 공식 클라에서 확인), 'scorchBurst' → `reed2_debuff_boom_01`. 번들을 전체(21개)로 재추출.
  - **데미지 숫자** (`num-official.js`, 데겐블레허 영상 30fps 프레임별 측정): 피해 계열은 0.87배로 나타나 0.1초에 최종 크기·위로 30, 유지, 마지막 0.13초에
    축소하며 아래로 30(`_downOffset`), 투명해지지 않음. 회복 숫자는 예전(1.5배 팝·페이드).
  - **2차 제보 (같은 날 밤)**: ① 스킬 발동 때 도는 금색 육각형은 `fx.js _aura`(원본 절차 이펙트) — 공식 이펙트가 있는 오퍼레이터는 이제 안 그림.
    ② 위 S3: 벽 조각은 행 벽(위·아래 배치) 기준이라 열 벽(좌·우 배치)은 조각마다 높이축으로 90° 돌림(2026-10-10 폐기: 열 벽은 공식 `_r`/`_l` 조각). ③ 르무엔 재능 표식: 2.5초 루프 프리팹을
    2.0초 시점에 멈춰 유지(`FxInstance opts.hold`, `STATUS_FX` 4번째 칸). ④ 르무엔 S3: 빔은 매 프레임 효과의 +y를 카메라 위쪽으로 돌려 어디서나 화면
    수직(`fxgame.js skyward`); 잠금 섬광 `crosshair_01`(2.65초)도 표식과 함께 포탄 때 지움(폭격 후 ~1초 남던 것); 조준 원 `ring 01/02` =
    Dissolve AB (VertexColor Major) — 클라 셰이더대로 amount = 1 − 정점 α, 색 = 2·텍스처·정점색(틴트 rgb 안 곱함). Dissolve(CustomData)의 amount는
    `_DissolveIntensity`. 원이 바닥에 눕던 차이는 「캐릭터 그림의 기울기」(2026-10-22) 뒤로 공식처럼 몸 앞에 선다(2026-10-27 공식 영상 대조).
    조준 원 `crosshair_range`(조준 투사체 `_mainEffect`)는 바닥에 눕는 것이 공식(2026-10-27, 공식 클라에서 확인): 투사체가 AttachToTarget으로 대상의
    GROUND 점에 매 틱 붙고(`_attachToMountPoint`, `_mountPointType` 7), `_rotateToTarget`의 `BasicMovement.RotateToCertainDirection`이 이 모드
    (`IGameMode.isOnline` 참)에서 `MapUtil.FaceTo3dUpwardMajor(방향, Vector3.forward)` — 위 = 방향, 앞 = 그에 수직인 아래 — 라 판 평면에 눕는다
    (`fxgame.js upwardMajor`; 예전엔 대상 칸에 돌림 없이). 방향(2026-10-30 관리자 제보 「원이 기울었다」, 공식 클라에서 확인): 조준 투사체의 방향 필드가
    모두 0(`_useStartToTarget` 0 포함)이라 `BasicMovement._InitDirectionByStart`가 시작점의 2D `faceTo`에 z = 0을 쓰고, `DoUpdateRotation`이 매 틱
    그 방향으로 돌린다 — 높이 성분이 없다. 우리는 총구 → 대상 GROUND 점의 3D 선을 넘겨 총구 높이만큼 원이 기울었다 → 그 선의 판 위 성분만.
    그 시작점(2026-11-02, 공식 클라에서 확인)은 그녀의 총구 점이다(S3 모드 `RangedAttack`의 `_mountPointType` 기본값 MUZZLE, `_GetMountPoint`).
    `MountPoint.get_faceTo`는 대상 쪽이 아니라 그 점 Transform의 `up`을 맵 좌표로 바꾼 x·y다. 총구 점은 `F_Muzzle`/`B_Muzzle` 본을 회전까지
    따르는 BoneFollower(스켈레톤 자식: localRotation = 본의 월드 각, 왼쪽을 보면 스켈레톤 Transform이 y축
    180°라 `up`의 x가 거울 — 2026-11-18 공식 클라에서 확인, 「마운트 회전」 「왼쪽을 볼 때」)이고 그 위가 `Graphic`의 X −30°다. 그래서 원의 +y = 잠글 때 총의 기울기를 판에 눕힌 방향(x = −sin a, y = cos a × cos 30°) —
    총이 수평이면 판의 y축이라 가시 넷(+자)이 판 축에 선다(`fxpoints.js pointUp`; 예전엔 그녀 → 대상). 그녀 자신의 `Entity.faceTo`도
    4방향이 아니다(`FaceToTarget`이 대상 − 자기 위치를 그대로 넣음) — 쓰이지 않을 뿐. [화면 미확인]
    ⑤ 데겐블레허: 늘인 빌보드(stretched)의 길이를 size.y(3D 시작 크기), 폭을 size.x로 — 베기 줄이 길고 가늘게; 天生的武者 165% 발동분은 기대 피해에서
    뺌(`dmg.lpExpectDiv`, damage.js 1줄·`op-blkkgt.js` 1줄) → S3 베기가 전부 빨간 숫자(영상); 스킬 End 클립(마무리 `Skill_3_End`)은 다음 평타가 끊지 않음
    (`spine.js _endPlaying`). ⑥ 리드 S3: charpack 모드가 Attack→`Skill_3_Attack`, Idle→`Skill_3_Loop` — 공격 클립을 `Skill_3_Attack`, 대기를
    `Skill_3_Loop`로(`anim-overrides.mjs`, `data/assets.json` reed2만). 같은 꼴(`Skill_N_Attack`가 있는데 안 쓰는 모델)은 리드뿐. ⑦ 텍사스 이격 S2:
    스킬이 이벤트로 꺼진 직후 스냅숏 플래그가 한 프레임 남아 `skillByFlag`가 루프를 다시 켜 계속 남던 것 → 이벤트로 켜진 스킬은 플래그로 안 건드리고,
    꺼진 뒤 0.5초는 무시, 프레임마다 확인.
  - 알려진 차이: 수르트 S3 불덩이 크기, 위 S3 구체, 텍사스 S3 검우의 큰 먹 호(영상)는 대략만 맞춤 — 공식과 나란히 비교 필요. 데미지 숫자 색(영상 측정
    ≈ #be361f, 압축 영향 가능 — #ff3a00 유지).

- 관리자 제보 (2026-10-07 밤, 공식 캡처 — 비공개 조사 기록), 이펙트 쪽:
  - **배기 구역의 나뭇잎**: `排气格栅`(`tile_smog`)는 아군에게 隐匿을 줘서 그 위 望 바둑알이 `stealthAlly` 상태 이펙트를 받았고, 그 프리팹
    `common_stealth`(텍스처 `common_leaf`)가 나뭇잎이었다. 클라이언트에서 `common_stealth`를 쓰는 곳은 生息演算 건물 토큰(trap_405/406/459 재능
    overrideEffectKey)뿐, 오퍼레이터 자신의 隐匿(守林人 S1 `skchr_milu_1`, dynamicabilities `Invisible`)은 `common_invisible` → 아군 隐匿도
    `common_invisible`(`fxstatus.js`)이고 그 ColorModifier(회색 α .894)도 아군에 적용(`units.js lpInvis`).
    **칸 隐匿은 그 칸 버프의 이펙트**(2026-11-17, 공식 클라에서 확인): 배기 격자 `tile_smog`의 버프 `tile_smog`(EN·CN `battle/prefabs/[uc]tiles.ab`
    `BuffTile._buffs`, 아군만)는 `overrideEffectKey` `common_invisible_02`(EN·CN `common.ab`; 바닥 가운데 `_spawnLocation` 5, 바닥 메시 + 연기 —
    주인이 隐匿 면역이면 멈춤), 규정 초원 `tile_duel_grassland`은 템플릿이 만드는 `dule_grassland[invisible]`(아군·적 둘 다)의 `common_079_stealth_01`
    (CN `common.ab`; 발, 디졸브 띠 둘·멈춤 조건 없음 — 저지된 적도 버프가 남으니 이펙트도 남음). 두 프리팹 다 ColorModifier가 없어 모델 색·투명도는
    그대로다(`common_invisible`은 회색 .5·α .894). 시뮬은 두 칸 버프를 `visible`로 보내고(`devices.js enterTerrain` → 'status' `terrain:smog`·
    `terrain:grassland`), `fxstatus.js` KEY_FX가 그 이펙트를, 같은 유닛의 `common_invisible`은 隐匿 상태(`stealth`, 시라쿠사 맹약·아이템)가 따로 있을
    때만 그린다; `units.js`는 칸 이펙트만 있을 때 모델 색을 안 바꾼다(`COLOR_MODIFIER_FX`에 없음). 알려진 차이: 상태 없이 플래그만 주는 다른 隐匿이
    (이네스 S2는 스킬로 알아 둘 다 그림) 칸 위에서 겹치면 공식은 둘 다 그리지만 우리는 칸 것만(뷰가 플래그의 출처를 모름). 재발 방지: `test/render/tile-stealth-fx.test.js`.
  - **손으로 놓은 돌 / 재능(跟子) 돌**: 跟子는 望의 투사체(PRTS 备注, 클라이언트 `projectile_chr_wang_stone1/2/3`)라 이펙트가 그녀 번들(`wang`)의 것 —
    `_effectsToTileWhenStart` `wang_passive_01_buff`(검·흰·금 고리, andi_lne + 루프 별빛), `_triggeredEffect` `wang_passive_01_buff_02`. 놓은 돌(토큰
    `token_10064_wang_stone1`)은 프리팹 `_startEffect` `token_wang_birth_01_buff`(금빛 루프 별빛), `sktok_wang_N/TriggeredEffect` `token_wang_01_buff`
    [추정: TriggeredEffect = 激活(연결) 때]. 시뮬레이션은 표시용 `follower` 플래그만 붙임(`op-wang.js` 'summon'·'wangLink' 2줄, 규칙 그대로).
    정비에서 놓은 돌은 전투 시작에 'summon' fx 없이 'spawn'만 와서 탄생 이펙트가 없었다 → 같은 배치(batch)에 'summon'이 없는 돌 'spawn'은 놓은 돌로
    보고 `token_wang_birth_01_buff`(`fxgame.js stoneBirth`). 跟子 고리의 검은색(Disturb, `_MainColor` 검정)이 공식 캡처처럼 짙은지는 실제 판 확인 [추정].
  - **공용(절차) 이펙트 제거**: ① 望 돌 이벤트('zone' 폭발·'summon'·'wangLink')는 `stoneFx`가 그리면서 `ownFx`에 안 넣어 `fx.js`가 노란 원(zone)·
    민트 육각+기둥(summon)·파동을 같이 그렸다 → 넣음. ② 공식 이펙트 번들이 있는 오퍼레이터의 키트 'fx' 이벤트는 `fx.js` 절차 대체(blast·zone·wall·
    summon·buff·wave·pillar·element·healAoe·shield·shatter·strike·volley)를 안 그림(`fxgame.js standInOff`; 이벤트의 오퍼레이터 = `src` → `by` → `id`,
    소환물·장치는 예외; 회피·치명·DP·표식·빔·이동 화살표·단일 회복은 남김). 그 순간에 공식 프리팹이 있는 것은 그것으로: 维什戴尔 残影 폭발 'explode' →
    `wisdel_bomb_01_hit`(공식 클라에서 확인, 2026-11-07: `wisdel_t_1[projectile_shock]`의 `CreateEffect`가 표식 있는 적에게), 赤刃明霄陈 S2 'swordStorm' → `skchr_chen3_2 _hitGroups[0..5]`(`chen3_skill_02_hit_01~06` 순환, 공식 클라에서 확인 — 아래 「타격별 명중」; 공식은 시전마다 첫 것부터 셈(`spellCnt`) — 2026-10-31부터 우리도 S2 시전 시작
    키트 'chen3Vanish'에서 `_fxStormN`을 되돌림, 그 전엔 이어서 셈).
    토가와 사키코 열광 'sunBurst'는 그녀 이펙트를 틀지 않는다(2026-10-31): 그녀 번들(추출 30개)에 열광 시작 이펙트가 없고 열광 버프들(`oblvns_s_1/2/3[fever]`·
    `oblvns_s_2[fever_eff]`·`oblvns_t_2[fever]`, 버프 템플릿)도 이펙트 키가 없다. 그 전엔 Combat 모드 cast `oblvns_combat_01_start`를 틀었는데 그것은 저지한 적
    공격(Body/Combat)의 시전 이펙트(아래 「능력 묶음의 자식·COMBAT 상태 공격」 `combatSplit`). 2D 절차 원은 위 규칙대로 안 그림.
    **예외 (2026-10-08)**: 오퍼레이터에게서 0.5칸 넘게 떨어진 오래가는 'zone'(`key`가 있거나 지속 > 1초)은 2D 원을 남긴다
    (`fxgame.js areaAway`) — 그 자리의 공식 프리팹(`…_token`·`…_range`)을 트는 곳이 없어서, 引星棘刺 S2 炼金单元(upstream f1e462ef: 1초마다 `key`로
    다시 보냄)이 품질 low가 아니면 아무것도 안 보였다(실제 판 확인). 전수: 引星棘刺 S1·S2·S3, 锡人, 歌蕾蒂娅 漩涡, 号角 조명, 异客 폭풍 → 2D 원.
    莫斯提马 S2(자기 자리)·纯烬艾雅法拉 방패(shield 유형)는 공식만. 공식 `thorn2_skill_0N_token`/`_range`(引星棘刺·锡人·号角 S1·波登可 S2의 투사체 효과)는
    2026-10-10부터 그 'zone' 자리에서 틀고 2D 원은 안 그린다 — 아래 「시전 이펙트 시점·붙는 대상」 ③. 异客 폭풍도 2026-10-16부터 공식 장판(아래 「패신저 S3 폭풍·낙뢰」). ③ 스킬 발동 금빛 기둥·육각(`fx.skill` burst)·`_aura`: 자기 시작·버프
    이펙트가 없는 스킬(望 S1 `skchr_wang_1` — skills.ab에 이펙트 키 없음)도 공식 번들이 있으면 안 그림(`ownsSkill`) — 발동이 화면상 조용할 수 있다.
    ④ 소환물(토큰) 머리 위 노란 방패(`invuln`) 아이콘 안 그림(공식 캡처의 돌에 없음; 관리자 제보) —
    뷰는 `UF.INVULN` 플래그만 알아 스킬의 짧은 무적과 구분 못 함 — 공식 전투 화면에는 상태 아이콘이 아예 없다(공식 클라에서 확인, `docs/rules/ui.md` 「상태 아이콘 줄은 대체 표시만」).
  - 확인: 디버그 아레나 望 S1, 돌 3개 수동 배치(돌 칸에 tile_smog 隐匿, 2배 해상도 포함) — 隐匿은 회색 연기·나뭇잎 없음, 跟子 고리·놓은 돌 별빛,
    폭발에 노란 원·민트 육각 없음, 발동 기둥 없음, 첸 S2 타격.
  - **소환물 레벨 칩** (2026-10-08 관리자 요청 「소환물도 본체 오퍼레이터와 같은 레벨 칩」): 정비 화면의 소환물(보드·벤치 스택)이 주인(`ownerUid`)
    오퍼레이터의 칩(`tier`)을 단다(`app.js pieceInfo` `chip`, `units.js` 칩 생성 조건). 주인을 못 찾으면 예전처럼 칩 없음. 전투 중에는 오퍼레이터처럼 칩 없음.
    칩 높이는 오퍼레이터와 같은 화면 고정 위치(발 기준)라 작은 소환물(드론) 위에서는 떠 보인다 — 공식 캡처로 확인할 것 [추정].
    확인: game-mock 정비 화면에 주인 있는 드론을 보드·벤치에 추가.

### 이펙트 붙는 자리 MP_SPECIAL_0 — 비르투오사 S3 (2026-10-08, 관리자 제보)
- 근거: 클라이언트 열거형 `SpawnLocation`: 0 NONE, 1 FOOT_POINT, 2 HIT_POINT, 3 MUZZLE_POINT, 4 HEAD_POINT,
  5 GROUND_CENTER, 6 MUZZLE_POINT_WITHOUT_ROTATION, 7 GROUND_CENTER_WITH_ZERO_HEIGHT, 8 MP_SPECIAL_0, 9 MP_SPECIAL_1, 10 MP_SPECIAL_2, 11 MP_SPECIAL_3,
  12 CAMERA, 13~ MP_SPECIAL_4…, TILE_CENTER …. 위치는 모델 프리팹의 `Torappu.Battle.SingleSpineAnimator`(`_muzzleTransform`·`_hitTransform`·
  `_headTransform`·`_specialPoint0~15`)가 가리키는 Transform — 비르투오사 기본 스킨은 `PersistentData/Bundles/chararts/char_245_cello.ab`
  `DefaultSkin` → `Front`/`Back` 아래 `SpecialPoint0`, Spine 본 추종 컴포넌트가 `F_Weapon_Chord` / `B_Weapon_Chord`(첼로 현)를 따라간다.
- 우리는 1·2·4·5만 알아 8을 바닥에 놓았다 → S3 `cello_skill_03_buff_front_02`(빛나는 원·무지개·음표, `_spawnLocation` 8)가 발밑에 깔렸다.
  `fxgame.js lifted()`: 8이고 `SPECIAL_BONES`에 있는 캐릭터(지금은 `char_245_cello`만)면 매 프레임 그 본의 위치(스켈레톤 좌표 × 모델 표시 배율,
  유닛 root + body 기준 — 임포스터로 그릴 때는 스켈레톤이 다른 컨테이너에 있어 화면 트리를 쓰지 않음)를 `liftFor`로 월드 높이로 바꿔 놓는다.
  본을 못 찾으면 몸 가운데(`bodyZ` 0.5). `SPAWN_FRAC` 표는 그대로 — 다른 프리팹 높이는 안 바뀜.
  (2026-10-12: 가로 위치는 들린 점 자체의 투영으로 푼다 — 원근 카메라에서 화면 끝일수록 어긋났다. `docs/rules/render.md` 「모델 점 위치·임포스터 상자」)
  (2026-10-25: 점 표 없이 높이만 올리는 자리도 같은 보정 — `fx/camera.js liftX`·`bodyPoint`. 모델은 뿌리에서 화면 위로 곧게 그리는데 월드 z만 올린 점은
  화면 가운데에서 바깥으로 밀려, 공식 카메라에서 몸 가운데(0.5)는 가운데에서 한 열마다 약 0.05~0.27칸, 머리(1.1)는 약 0.12~0.6칸 옆에 놓였다(가까운 줄일수록 큼).
  적용: `_spawnLocation` 2·4(`followed`), 상태 이펙트(`fxstatus.js` 높이), 점 없는 유닛의 꼬리 투사체 출발·도착(`shotFrom`·`shotTo` — 도착은 피격 점의 가로도 이제 씀),
  드론·적 탄 출발, 몸 높이로 나는 `glider`의 양 끝, 도는 투사체의 중심, 선 이펙트 끝, 절차 투사체·조준 표시(`fx/projectiles.js liftDX`·`fx/locks.js` — 비행 시간·추적·
  잠금 짝짓기는 유닛의 열 그대로, 그릴 때만 옮김). 안 바꾼 것: 절차 부메랑(비행이 몸 높이 사이 3D 거리라 시뮬 시간과 묶임)·피해 숫자·절차 이펙트의 `_chest`·
  머리 표시(`simfx.js` 'mark'·'sleep') — 같은 어긋남이 남음. 테스트 `lift-drift`. 화면: 더블린 적의 굴절 이펙트 크기·자리를 공식 녹화와 대조, 관리자 확인 2026-10-25)
  (2026-10-25, 관리자 제보: 더블린 적의 굴절 `enemy_dushdo_2_buff_01`(`_spawnLocation` 2, 버프 이펙트라 hold)이 오른쪽에서는 맞고 왼쪽으로 걸어갈수록
  모델 왼쪽 위로 밀렸다. 점 표가 있는 유닛의 hold 이펙트(`placedAt`)는 만들 때의 **월드** 오프셋(그 자리의 원근 보정이 든 열·높이)을 그대로 끌고 다녀,
  만든 자리에서 멀어질수록 어긋났다. 이제 만들 때의 **화면** 오프셋(유닛 뿌리 기준, 그 깊이의 칸 단위)을 지키고 매 프레임 지금 자리에서 다시 들어 올린다 —
  `fxpoints.js screenOffset`·`heldAt`. 클라는 유닛 아래 Transform에 붙여 월드 오프셋이 곧 모델 위 자리. 카메라가 없을 때만 예전 월드 오프셋. 테스트 `lift-drift`. [화면 미확인])
- 확인: 디버그 아레나 비르투오사 S3 전·후 — 원·빛이 발밑에서
  첼로 위치로. 테스트 `test/local-patch-fxspawn.test.js`(소스 확인 + 추출물 `spawn` 8). 실제 판·공식 영상과의 나란히 비교는 안 함.
- 처음 수정은 비르투오사만이었다(아래 「일반화」가 다른 오퍼레이터로 넓힘). 비르투오사 S3의 `buff_back_02`는 클라이언트가 **튼다** —
  `front_02`의 `SwitchableBackEffect`가 뒤를 볼 때 바꿔 낌(공식 클라 2026-10-10, 아래 「시전 이펙트 시점·붙는 대상」 ④). `buff_03/04/05`는 charpack·
  `[uc]skills.ab`·`cello.ab` 어디에도 이름 참조가 없어 미확정(버프 템플릿 `buff_template_data`는 안 봄).
- **일반화 (2026-10-08, 60681308·f8e91ef0·29159794)** — 이펙트 붙는 자리를 오퍼레이터 전체에:
  - **점 표** `tools/local-extract/char_points.py` → `tools/assets/local-char-points.json`(git, 검토용) + `public/assets/local/fx/points.json`(git 밖, 클라이언트가 읽음).
    근거: chararts `DefaultSkin` 애니메이터의 typetree — 양면 모델은 `_front`/`_back` 레코드(`muzzlaTransform`[원문 오타]·`hitTransform`·`headTransform`·
    `shadowTransform`·`specialPoint0~15`), 한 면 모델(`char_1012_skadi2`)은 자기 필드(`_muzzleTransform`…). 각 점의 BoneFollower `boneName`·`followBoneRotation`,
    고정 위치는 로컬 좌표 ÷ SkeletonDataAsset `scale`(0.01) = 스켈레톤 단위(비르투오사 Muzzle (0.678, 1.902) = `F_Muzzle` Idle (67.8, 190.2) — 데이터로 확인).
    점 이름은 모델마다 다르다(`MuzzlePoint`·`Special_0`·`Special0`) — 이름이 아니라 애니메이터 필드로 찾는다. 126명.
  - **`render/fxpoints.js`** `pointKey`(3·6 → muzzle, MP_SPECIAL_N → spN: 8~11 → 0~3, 13~16 → 4~7, 18~25 → 8~15; 12 CAMERA·17 TILE_CENTER 제외)·`pointOn`
    (그 면의 본 → 다른 면의 본 → 그 면의 고정 위치). `fxgame.js lifted()`가 표에서 점을 찾는다(`SPECIAL_BONES` 삭제 — 비르투오사는 같은 본, 테스트로 고정).
    표에 없는 유닛(적, 근접 모델의 muzzle, 표 없음)은 예전대로 바닥. 본 회전(`followBoneRotation`, 3은 회전 포함·6은 없음)은 처음엔 적용 안 했다 — **2026-10-22 고침**: 3은 만들 때 점의 회전을 받는다(아래 「붙는 자리 — 한 번 놓기·`_holdByOwner`·총구 회전」).
  - **MP_SPECIAL_1~6** (f8e91ef0): `fx_extract.py spawn_location`이 0~8만 받아 9·10·11·13·14·15인 **66개**가 `spawn` 없이(=바닥) 추출돼 있었다. 값 = 열거형 순서의 근거:
    9~15를 쓰는 오퍼레이터는 정확히 그만큼 특수점을 가진다(`thorn2` sp0~4·값 13, `angel2` sp0~6·값 15, `agoat2` sp0~5·값 14까지). 66개만 `--prefab`로 재추출 — `spawn` 외 변화 없음,
    index.json 그대로.
  - **꼬리 투사체** (29159794): `TRAIL_Z` 0.35칸 고정 대신 발사자의 Muzzle(쏘는 순간 위치) → 대상의 맞는 높이(클라 `GetTargetLocatable` = 대상의 hit 점, 공식 클라에서 확인 — 아래 「시전 이펙트 시점·붙는 대상」; 점 표가 없는 적은 `SPAWN_FRAC[2]`),
    Muzzle이 없으면 fx.js `SHOT_HEIGHT.launch`.
  - **NONE(0) 136개**: 클라이언트가 0을 어디에 놓는지는 근거 없음(`ParticleEffect`/`SimpleEffect`의 `_spawnLocation`, 문자열 「Unit {0} has no muzzlePoint」 등뿐).
    지금대로 바닥 [추정]. 참고: 0인 공격 시작 프리팹(`kroos2_attack_start_01`·`horn_attack_01_start_02` 등)은 노드가 `qiangkou`(총구)처럼 무기 끝 기준으로 짜여 있다 — 호출자가 위치를 주는 것일 수 있음.
  - **GROUND_CENTER_WITH_ZERO_HEIGHT(7) 30개**: 확인만 — 이름대로 바닥, 안 바꿈 [추정].
  - **알려진 빈자리**: `swire_attack_01_start`(3, 근접 모델에 Muzzle 없음 → 바닥), `char_1012_skadi2`(Back 모델 없음), 史尔特尔 S3 `buff_03/04` Back 레코드가 Back 스켈레톤에 없는
    `F_Face_Default_*` 본을 가리킴(클라이언트 데이터 — 고정 위치 사용), `nymph_talent_buff_02` Back은 본 없는 고정 위치.
  - **되돌리는 법**: 바뀐 프리팹은 218개(3: 48, 8: 104, 9~15: 66; 목록은 비공개 조사 기록).
    9 이상만 되돌리기 = f8e91ef0 revert(코드가 9+를 무시 — 재추출 불필요), 꼬리만 = 29159794 revert.
  - **관리자가 확인한 이펙트에 생긴 변화**: 첸(赤刃明霄陈) S2 `chen3_skill_02_buff_01`(9 → `C_Weapon`)은 그녀의 검을 따라가는데, 숨는 동안 `Skill_2_Disappear` 클립(2026-12-25부터 그 클립은 틀지 않고 `Skill_2_Begin`의 끝에 머문다 — render.md 「E」의 첸 S2)이 검 본을 약 1.4칸 앞(+538 단위)으로
    옮겨 둔다 → 예전에는 배치 링 안 바닥에 보이던 붉은 빛이 이제 그 자리에 없다(디버그 아레나에서 본 위치 확인, 실제 판에서도 같음). 클라이언트 BoneFollower도
    같은 본을 따른다(이 프리팹은 FollowMountPoint(SPECIAL_1)라 매 프레임 그 점을 따르고, 점의 BoneFollower 본이 `C_Weapon` — 공식 클라에서 확인). 비르투오사 S3·르무엔 S3·余는 전·후 같음(아레나·픽셀 비교), 丰川祥子 음표는 음표 경로(`NOTE_Z`)라 영향 없음.
  - **확인**: 단위(`test/local-patch-fxspawn.test.js` — `pointKey`·`pointOn`, 비르투오사 본, 표의 고정 위치 = Idle 본, 추출 프리팹 218개가 우리 스켈레톤에서 점을 찾음),
    아레나 전·후 비교: 空弦 화살·발사 고리가 발 → 석궁, 新约能天使(angel2) 총구 섬광 발 → 총구,
    이격 니어 S3 시작·`buff_02_a`가 발 → 무기·머리 높이, 비르투오사 S3 그대로, 첸 S2(위 변화). **실제 판**(솔로 판 정비에 维什戴尔 S3·첸 S2 디버그 추가 → 전투):
    维什戴尔 꼬리가 총에서 출발, S3 버프·첸 S2 버프 재생 확인.
  - **스펙터 디 언체인드의 붉은 원형**(관리자 제보 2026-10-08)은 이 수정으로 안 바뀐다 — `ghost2_attack_start_01`은 `_spawnLocation` 1(FOOT)이지만, 같은 루트의
    FollowMountPoint가 5 = SPECIAL_0 = 톱날 링 본이라 공식은 톱날을 따라간다. 원인은 바닥 자르기도 `_spawnLocation`도 아니고, 추출기·바인딩·재생기가 모르던
    FollowMountPoint 컴포넌트와 S2 모드 `GeneralAbilities` 버프 이펙트(`ghost2_skill_02_buff_02`)를 아예 안 틀던 것 — 아래 절.

### 붙는 자리 — 한 번 놓기·`_holdByOwner`·총구 회전 (2026-10-22, 공식 클라에서 확인, 관리자 아레나 확인 「엑시아 총구 화염이 총구가 아니라 총기 위」)
- 근거(공식 클라): `Effect._InitLocationFromEntity`는 이펙트를 만들 때 **한 번** `_spawnLocation`의 점에 놓는다.
  3 MUZZLE_POINT는 `muzzleMountPoint` 위치에 놓고 그 Transform의 회전(`get_rotation`)도 준다. 이 점에는 BoneFollower가 붙어 있고, `rot 1`이면 본과 함께 돈다.
  끝에서 `_holdByOwner`(루트 ParticleEffect)면 `Entity.HoldEffect`가 이펙트를 유닛의 `effectTransform` 아래로 옮긴다
  (`SetParent`, 월드 자리 유지). 그 Transform은 `Unit._effectTransform`이고, 엑시아 캐릭터 프리팹에서는 루트의 `Effects` 자식이다(모델·본 아래가 아님).
  그래서 붙들린 이펙트는 만든 자리에서 유닛과 함께 움직이고, 본을 따라가지 않는다. 붙들리지 않은 이펙트는 그 자리에 남는다.
  매 프레임 점을 따라가는 것은 FollowMountPoint뿐이다(위 「이펙트 방향」 마운트 회전).
- 우리는 2026-10-08부터 모델 점(2·3·4·8~)에 놓인 이펙트가 마운트 없이도 매 프레임 그 점의 본을 따라갔고, 3의 회전은 받지 않았다. 그래서 엑시아
  (`angle_attack_01_start`: 3, `_rotateType` 0) 총구 화염이 왼쪽을 볼 때도 원래 그려진 오른쪽으로 뻗어 총기 몸통 위에 겹쳤다.
  → `fx_extract.py`가 `_holdByOwner`를 `face.hold`로 옮기고(1,409개), `fxgame.js placedAt`이 처리한다. 마운트 없는 모델 점 이펙트는 첫 읽기(만들 때)의 점에 고정한다.
  `hold`이면 그 뒤 유닛 자리의 움직임만큼 따라간다. 3이면 그때 점의 회전(`fxpoints.js pointTurn`)을 루트에 준다.
  왼쪽을 보는 모델이면 이펙트를 거울로 그리고 그 안에서 θ로 돈다(2026-11-18 공식 클라에서 확인, 아래 「마운트 회전」 「왼쪽을 볼 때」 — 그 전엔 거울 없이 π − θ).
  6 MUZZLE_POINT_WITHOUT_ROTATION은 회전이 없다.
- 범위(추출물): 마운트 없는 모델 점 이펙트 — 2 HIT 616(붙들림 82), 3 MUZZLE 40(5), 4 HEAD 25(22), 특수점 30(23). 표가 있는 오퍼레이터·토큰에만 해당한다.
- **모든 자리·버프** (2026-10-22, 이펙트 묶음 G 나머지, 공식 클라에서 확인): `_InitLocationFromEntity`는 `_spawnLocation` 0~25 갈래(발·몸·머리·바닥 포함)가 모두
  같은 끝(`_overwriteHeight` → `_holdByOwner`면 `HoldEffect`)으로 모인다 — 표 없는 유닛(적, `SPAWN_FRAC` 높이)과 발·바닥 이펙트도 만들 때 한 번 놓이고
  붙들릴 때만 따라간다. 다만 **버프 이펙트는 늘 붙들린다**: `Entity.AddBuffEffect`는 `CreateEffect` 뒤 `HoldEffect`를 안에 품고 있다(`HoldEffect`와 같이
  유닛의 `effectTransform`에 `SetParent`). 그래서 적에게 거는 디버프(이네스 S1 `ines_skill_01_debuff_01`, 스펙터 디 언체인드
  `ghost2_beidong_buff_02` — `hold` 없음)도 걷는 적을 따라간다. 따로 있는 `FollowOwner`·`FollowOwnerRootTileHeight` 스크립트(이 풀에 없음)도 기본이 「안 따라감」임을 보여 준다.
  → `fxgame.js lifted(v, def, buff)`: 마운트·`hold`·버프가 아니면 `placedOnce`(첫 읽기 자리에 고정), 모델 점은 `placedAt`의 `hold`에 버프를 더함. 버프 = `play`의
  `buff`, 상태 이펙트(`playStatus`), `spawn`의 `entry.buff`(적 오라 등). 시전·타격·뒷면 사본(`SwitchableBackEffect`는 `CreateEffect`)·버프 끝 이펙트는 붙들림대로.
  보이는 차이: 걷는 적 위의 타격·시전 이펙트(`hold` 없는 것)가 적을 따라 미끄러지지 않고 맞은 자리에 남는다. 확인: `test/render/fx-face-switch.test.js`(소스 고정). [화면 미확인]
- 확인: 단위 `test/render/fx-follow-direction.test.js`(소스 고정, 추출물 `hold`). 아레나(Windows Chrome, 수정 전·후, 3배 확대 16장씩).
  엑시아 S1 왼쪽 배치: 전에는 화염 줄기가 총기 위였고, 뒤에는 총구 끝에서 별 모양 섬광이 왼쪽으로 뻗는다. 오른쪽 배치는 전·후 같다.
  첸 더 던스트릭 S2 `chen3_skill_02_buff_01`은 FollowMountPoint(`mount`)라 이 한 번 놓기에서 빠지고 숨는 동안에도 검 본 `C_Weapon`을 따른다(위
  「관리자가 확인한 이펙트에 생긴 변화」와 같음 — 2026-10-31 정리: 예전 문장 「다시 만든 자리에 남는다」는 `lifted`의 `def.mount`와 어긋났음). 상태 이펙트(`buff_stun` 머리, 붙들림)는 머리 본의 숨쉬기를 더 따라가지 않는다 [화면 미확인].

### 캐릭터 그림의 기울기 — 유닛에 붙는 이펙트는 X축 −30° (2026-10-22, 관리자 제보 「머드락 보호막처럼 원형으로 그려지는 보호막이 타원형」)
- 증상: 머드락 재능 보호막 `mudrok_buff_0N_start`, 적 머드락 `enemy_mdrock_*`, 엑시아 더 뉴 커버넌트 S2 `angel2_skill_2_buff_01/02`의 원판이 화면에서 타원.
  셋 다 `_spawnLocation` 1(FOOT)이고, 보호막은 노드 XY 평면의 납작한 구·원뿔 메시다(스킬 평면 위 0.57). 기울이지 않으면 판에 누워, 전투 카메라에서 높이÷폭이
  줄마다 0.78–1.08이었다.
- 공식 클라(2026-10-22 확인): `Effect._InitLocationFromEntity`는 `_spawnLocation` − 1로 분기해 위치와 함께 **회전**도 정한다.
  1 FOOT = `graphicFootTransform`의 회전, 2 HIT·4 HEAD = `graphicTransform`의 회전, 3 MUZZLE = 마운트 점 Transform의 회전, MP_SPECIAL = `_SetPosAndRotToMountPoint`.
  0 NONE·6 MUZZLE_POINT_WITHOUT_ROTATION은 단위 회전이고, 5·7 GROUND_CENTER·17 TILE_CENTER는 엔티티·타일 자체 회전이다.
  Spine 유닛에서는 `Unit.get_graphicFootTransform` → `UnitAnimator.get_graphicFootTransform`이 `graphicTransform`, 곧 `Graphic`을 돌려준다.
  FOOT의 **위치**는 따로 `footMountPoint`(애니메이터 `footTransform` = 모델 스켈레톤 노드)라 프리팹 위치값으로 내려간 모델을 따라간다(2026-10-23,
  render.md 「모델 위치값·그림자 — 오퍼레이터·토큰 전부」 발 이펙트).
- 클라 데이터: `Graphic`의 회전은 X축 −30°다(쿼터니언 (−0.2588, 0, 0, 0.9659)). 확인한 것은 오퍼레이터 `charpack/char_311_mudrok.ab`·`char_1041_angel2.ab`,
  적 `enm_pfb_18.ab` `enemy_1511_mdrock`, 토큰·왕(render 연구 2026-10-17). 프리팹 쪽 근거로, FOOT 33개·HIT 48개는 루트 가까이에 X +30° 노드가 있다.
  바닥에 눕거나 똑바로 서야 하는 부분을 되돌린 것이다. GROUND_CENTER 20개는 X −30° 노드로 스스로 기운다.
  `fixed` 자식은 이름 그대로의 처리가 없고(문자열 참조는 Sirenix뿐), ANY_DIR의 `MapUtil.FaceTo2d`는 `localRotation`이라 기울기 안쪽에서 돈다.
- 적용: `fxplayer.js FxInstance` `tilt`(Unity 프레임 안의 회전 그룹)와 `fxpoints.js GRAPHIC_TILT`·`takesGraphicTurn`(FOOT·HIT·HEAD·MUZZLE·MP_SPECIAL,
  `_keepOriginRotation` 0 FollowMountPoint는 모델 점일 때)을 쓴다. `fxgame.js`는 유닛 위에서 만드는 곳(시전·명중 `play`, 상태 `playStatus`, 버프 끝 `playOnce`,
  SwitchableBackEffect, 키트 `spawn`, 아레나 `debugPlay`)에서만 `tiltOn`으로 준다. 판 위 지점(바둑돌 `playAt`, 꼬리, 음표, RandomEmitter 사본)에는 주지 않는다.
  월드 공간 입자·꼬리는 기울지 않는 Unity 프레임에 남는다(Unity와 같음). 마운트 회전(`pointTurn`)은 기울기 안쪽에서 돈다.
  그래서 「이펙트 방향」 절의 돌리는 축 차이는 없어졌다(클라 점 회전 = `Graphic` × 본). 니어·아르케토 화면 확인은 그 절대로 남는다.
- 안 한 것: MUZZLE·MP_SPECIAL 점 자체의 고정 회전(예: 엑시아 더 뉴 커버넌트 `SpecialPoint1` z 약 167°)과 본 회전(`followBoneRotation`이 없는 점)은 여전히 안 받는다.
  (본을 따라 도는 Muzzle 점의 회전은 2026-10-22부터 받는다 — 「붙는 자리 — 한 번 놓기·`_holdByOwner`·총구 회전」.)
  바둑돌(`playAt`)은 이 규칙 밖이다(그 프리팹 `qizi (1)`이 스스로 X −30°).
- 확인: 단위 `test/render/fx-graphic-tilt.test.js`(분기표, 기울기 축, 전투 카메라에서 원판이 모든 줄에서 원(±1%), 추출 보호막 셋이 FOOT, `fxgame.js` 전달 자리).
  이펙트 이벤트 골든 143개 변화 없음. 아레나 전·후 캡처(Windows Chrome)에서 머드락 재능 보호막과 엑시아 더 뉴 커버넌트 S2 보호막이 타원에서 원이 됐다.
  아르케토 S3 부채꼴은 거의 같고, 대상 명중 고리는 둥글어졌다. 적 머드락 보호막은 아레나 샌드백에 안 나와 [화면 미확인].
- 앞뒤 판정은 기울기 전 프레임에서 한다(2026-10-22, 관리자 제보 「비르투오사 S3·뮤엘시스 S3 버프 이펙트가 오퍼레이터를 가림」).
  'high'의 앞뒤 나누기(`FxInstance` split: `wrapsUnit`의 WRAP_H, `aheadOf`의 AHEAD_Y)는 기울기 없는 프레임에 맞춘 값이다.
  기울인 채 판정하자, 그림 평면의 order 0 배경판이 0.6–0.9 높이로 서서 「유닛을 감싸는 돔」으로 잡혀 앞에 그려졌다.
  예: 뮤엘시스 S3 `bg_wave_01`, 비르투오사 S3 `guihun`, 엑시아 더 뉴 커버넌트 S3 `BG_darkglow`.
  전체 추출 프리팹 111개의 렌더러가 기울기 전과 다른 층에 갔다.
  지금은 판정하는 동안만 기울기를 풀고, 판정이 끝나면 되돌린다. 그래서 기울기 유무로 층이 바뀌는 렌더러는 0개다.
  치우바이 S3처럼 결이 가는 텍스처(`trail_148`, 불투명 16%)는 앞으로 와도 덜 가렸다. 확인: `fx-graphic-tilt.test.js`의 배경판 경우.
- 메시 입자의 수명 중 회전은 x·y도 돈다(2026-10-22, 관리자 제보 「맹약 서포터 등 낮은 티어 오퍼레이터의 공용 자가 버프 이펙트가 기울기 커밋 뒤 틀어짐」).
  스킬 발동 버프 `common_ignite_attack`·`_support`가 그 이펙트다. 공식 클라 경로도 기울기를 받는다(2026-10-22 확인).
  `Entity.AddBuffEffect`가 `BattleController.CreateEffect`를 부르고, 이것이 `Effect.Play`를 거쳐 `_InitLocationFromEntity`에 이른다.
  FOOT는 `graphicFootTransform`의 회전을 `set_rotation`으로 넣는다. 머드락 보호막과 같은 길이다.
  휘감는 띠 `liangsechaorao`·`huangsechaorao`는 메시 입자다(`Cylinder001`, z로 두께를 준 220° 호, 정렬 Local).
  기울이면 호의 평면이 시선과 나란해져 선으로 보인다. 시작 회전 y ±60°는 시선 축으로 돌아 X자가 된다.
  기울이지 않은 예전 모습은 몸을 감싸는 닫힌 고리였다. 관리자가 준 공식 화면 녹화(비공개, 맹약·서포터 오퍼레이터 S1)는 둘 다 아니고, 휘어진 열린 호가 몸을 가로지른다.
  빠진 것은 `rotOL`의 x(초당 30–90°)였다. 재생기가 z만 더해, 선으로 보이던 띠가 수명 동안 열리지 않았다.
  지금은 `fxplayer.js`가 x·y도 오일러에 더하고(Unity `angularVelocity3D` → `rotation3D`) 띠가 휘어진 호로 열린다. 기울기는 그대로다.
  영향: 축별 `rotOL` x·y가 있는 메시 입자(렌더 모드 4) 프리팹 116개. 모드 0·1(빌보드·늘인 빌보드)은 셰이더가 z만 써서 그대로다.
  남은 차이 [화면 미확인]: 같은 순간에 보이는 호가 공식(1–2개)보다 많다(2–4개). 방출 수·수명은 원인이 아니다(2026-10-23): 띠 둘은 초당 5·7개(서포터 5·4개),
  수명 0.25–0.65초라 같은 순간 평균 2.25·3.15개이고, 재생기에서 10초 재생해 센 평균도 2.22·3.10개다. 색 기울기 알파(처음 53%는 1, 그 뒤 0으로)를 읽고 계산하는 방법도
  Unity와 같다(`gradient`·`evalGradient`). 남은 후보는 띠 하나가 화면에서 보이는 정도다 — 시선과 나란한 호, 텍스처 `trail_02`/`trail_01`이 호를 따라 덮는 부분, 띠의 힘 모듈.
  확인: `fx-graphic-tilt.test.js`의 수명 중 회전 경우(수정 빼면 실패). 아레나 확대 캡처로 기울기 전·지금·고친 뒤를 녹화와 비교했다.

### 이펙트 마운트 지점 FollowMountPoint — 스펙터 디 언체인드 S2 붉은 원형 (2026-10-08, 관리자 제보)
- 관리자 결정(2026-10-08): S2 발동의 붉은 원형은 무기(톱날)에 붙어 따라가고 적과 겹쳐도 적 위에 떠 있어야 한다. 대역(替身) 전환 뒤 파란 2종(1칸 남짓 원 → 3×3 물결)은 바닥이 맞다.
- 근거(클라이언트 데이터): 이펙트 프리팹 루트의 MonoBehaviour `FollowMountPoint` — 이름 뒤 int 7개 = 그 클래스의
  필드 순서 `_mountPointType, _followScaleSign, _followScale, _pauseWhenMountPointInvalid, _onlyPauseWhenMountPointInvalid, _keepOriginRotation, _useBehaviourPause`.
  `MountPointType` 상수: **0 FOOT, 1 HIT, 2 MUZZLE, 3 HEAD, 4 UI, 5 SPECIAL_0, 6 SPECIAL_1, 7 GROUND, 8~21 SPECIAL_2~15** — SpawnLocation과
  번호가 다르다. 추출 프리팹의 (spawn, mount) 쌍이 모두 맞는다(8↔5 98개, 10↔8 14개, 3↔2 12개 …).
- 스펙터 디 언체인드: S2 모드 `Body/GeneralAbilities/Ability0` 버프 `ghost_s_2[effect]` → `ghost2_skill_02_buff_02`(붉은 원, 마운트 5 = 톱날 링 `B_W_Ring`/`F_W_Ring`,
  `pauseWhenInvalid` 1)·`_buff_03`(눈 빛, 6 = `F_L_Eyeball`/`B_L_Eye`). 평타 `ghost2_attack_start_01`·S3 `skill_03_start_01`·`skill_03_buff_02`도 마운트 5.
- 구현: `fx_extract.py mount_point` → JSON `mount`(4752c24c); `char_modes.py`가 모드 GeneralAbilities 버프의 `overrideEffectKey`를 `attach`에 —
  **`GENERAL_BUFF_CHARS`(ghost2만)**(43538277); `fxpoints.js mountSpawn`(마운트 → 같은 점의 `_spawnLocation`, UI·GROUND는 null)·`boneMissing`, `fxgame.js lifted()`가
  `mount`를 `_spawnLocation`보다 먼저 쓰고(같은 본 getter로 매 프레임 따라감), `pauseWhenInvalid`면 지금 스켈레톤에 그 점의 본이 하나도 없을 때 업데이트를 멈춤
  (끄는 중이면 계속 — d47fd252, 매핑 정정 1caa67d0). 적 앞: `baoshan` 원은 fudge −50, 점 입자는 order 2 → 분할(high)에서 FX_FRONT(기존 규칙). 분할이 꺼진 품질은 예전대로 유닛 아래.
- ghost2만 재추출(마운트 프리팹 5개만 반영; 같이 재추출하면 `skill_02_buff_01`·`beidong_buff_01(_end)`·`skill_01_buff`·`skill_03_buff_01`에 내장 Quad `bg_01`이
  생겨 이전 파일로 둠 — 내장 Quad 재추출은 텍사스 디 오메르토사만 하기로 한 결정, 아래 「텍사스 디 오메르토사 S2 발동·S3 검우」). 2026-10-17 전체 재추출로
  그 `bg_01`도 들어옴(아래 「추출 누락 보고 — fx_coverage」).
- **전체 적용(관리자 결정 2026-10-08 「전체 적용」·「켜줘」)**: `fx_extract.py --mount-only`(d1046024)가 추출된 프리팹 JSON에 `mount`만 넣는다 — 재추출하면 내장 Quad
  같은 다른 변화가 섞이므로. 전 번들: 마운트 프리팹 359개(93 번들), 파일 354개 변경(ghost2 5개는 이미), `mount` 외 키 변화 0. 자리가 바뀌는 것 174개(49 번들 — 텍사스 디
  오메르토사 `buff_02_start`, 무에나, 비질 등). GeneralAbilities 버프 바인딩도 전원(78e4c4fa) — 7명(크루스 더 킨 글린트·라플란드 더 데카덴차·아스트젠 더 라이트체이서·
  락락·미니멀리스트·울피아누스·티피) 바뀜(목록은 비공개 조사 기록). 알려진 빈자리: 비즈왁스 S2 `beewax_skill_02_buff_01`(마운트 특수점 0,
  모델에 없음 — 공식은 멈춤, 우리는 바닥). **이상한 위치가 보이면** 그 프리팹 JSON의 `mount`를 빼거나 `fxgame.js lifted()`의 `mountSpawn(...) ??` 한 줄을 되돌린다.
- **대역(替身)의 파란 이펙트**(관리자 제보 2026-10-08, dc4a7e97 → 공식 녹화로 정정 e453cbdb): 바인딩 `attach[Stand]`는
  있었지만 스킬 모드가 아닌 모드의 attach를 트는 곳이 없어 한 번도 안 나왔다. 첫 수정은 둘 다 대역에 계속 틀었는데, 관리자 녹화(프레임 대조)와
  관리자 제보로 정정:
  - 파란 소용돌이·물보라 = 대역 등장 `[switch2stand]/StandBorn` `_castEffects` `ghost2_birth_01_start` — 1회(공식 약 0.4~1.4초). `char_modes.py` `dollBorn`.
  - 3×3 원형 = `Talents/-1` 버프 `ghost2_standin[switch]`(대역 상태 버프)의 `beidong_buff_01` — 대역 동안. 레거시 `Animation` 클립이 메시 3개를 0.3초에 나타나게만 한다(2026-10-14부터
    읽음 — 아래 「흐르는 텍스처」 3차).
  - `beidong_buff_02`는 `Talents/1`(拥抱自我, `_targetOptions.targetSide 2` = 적 대상) 버프 이펙트 — **적에게 붙는 것**이라 대역 본인에게는 안 튼다. `char_modes.py` `attachFoe`.
  - `fxgame.js dollFx`: dollBorn 1회 + Stand 모드 attach − attachFoe 반복, `swap`·`dollEnd`에 끔. 나오는 때는 아래 「배치 이펙트의 재생 속도와 인형사의 교대 이펙트」.
    알려진 빈 곳: `beidong_buff_01_end` 안 틂; (3×3 원형 메시의 왜곡 텍스처 흐름 컴포넌트 = `FxUVTweener`, 2026-10-14부터 읽음 — 아래 「흐르는 텍스처」).
  - `beidong_buff_02`를 적에게 그림 (2026-12-26, 공식 클라에서 확인): 재능 「포옹」 오라가 적마다 거는 버프 `ghost2_t_1[stand]`의 `overrideEffectKey`라 버프가 있는 동안 붙는다.
    키트의 `ghost2:embrace:<그녀 id>` 버프가 상태로 화면에 가고 `fxstatus.js KEY_FX` 'ghost2:embrace'가 그린다. 오라의 규칙 → `sim.md` 「키트의 범위 오라」. [화면 미확인]
    재발 방지: `test/content/kit_auras.test.js`·`test/render/status-buff-fx.test.js`.
  - 캐서린(`char_4162_cathy`) S1의 `cathy_skill_01_buff` (2026-12-26, 공식 클라에서 확인): 버프 `cathy_s_1[attr]`의 `overrideEffectKey`라 방호 유닛의 보호막을 가진 아군과 캐서린 자신에게 버프가 있는 동안 붙는다.
    키트의 버프 이름이 클라 키 그대로라 표 없이 상태가 그린다(`fxstatus.js namedSpec`, `plays.json`의 `worn`). 캐서린의 것도 이제 상태만 그린다(`wornPrefabs`가 스킬 쪽을 뺌). 전에는 스킬 사건이 `spawn`보다 먼저 가서 첫 배치에는 안 나왔다: 제 버프는 스킬의 `onStart`가 아니라 `deploy`에서 건다. [화면 미확인]
    재발 방지: `test/content/kit_auras.test.js`·`test/render/status-buff-fx.test.js`.
- 안 한 것: `_followScaleSign`·`_followScale`(좌우·크기 따라감). `_keepOriginRotation`(본 회전)은 아래 「이펙트 방향」(57a8bc33)에서 적용. `_followScale`·멈춤 갈래는
  2026-10-27 아래 「붙는 지점 크기·멈춤·끝 시간」(지점 무효 멈춤도 이제 다른 멈춤처럼 숨김).
- **(관리자 제보 2026-10-08, 2026-10-10 공식 클라로 정함 — 아래 「시전 이펙트 시점·붙는 대상」 ②)**: 6명은 본인이 맞고(능력에 `_selector` 없음 = 스펙터 디
  언체인드와 같은 경로) **아스트젠 더 라이트체이서만 잠긴 적마다**(`LinkEnemy`의 `_selector` → 범위 선택기 `_targetSide 2`). 아래는 그때의 기록. GeneralAbilities 버프 바인딩
  전원 적용(78e4c4fa)으로 늘어난 attach 중 일부는 적에게 붙는 버프의 이펙트일 수 있다. `attachFoe`(같은 GameObject의 `targetSide 2`)로 잡히는 것은 스펙터 디 언체인드·인디고뿐이고
  아스트젠 더 라이트체이서(`halo2_skill_03_buff_02`)는 안 잡힌다 — 대상을 다른 방식(선택기·투사체 등)으로 고르는 버프. 대상 7명: 크루스 더 킨 글린트 `kroos2_skill_02_buff_01`, 라플란드 더 데카덴차
  `whitw2_skill_02_buff_01`·`_range_01`·`skill_03_buff_start`·`_buff_01`, 아스트젠 더 라이트체이서 `halo2_skill_03_buff_02`, 락락 `rockr_token_01`, 미니멀리스트 `malist_drone`, 울피아누스
  `ulpia_skill_03_buff_01`, 티피 `tippi_skill_01_buff`·`_skill_02_buff_L`·`common_idle_ground`·`common_land_ground`·`tippi_line_01_1/_2`. 공식 영상과 하나씩 비교한 뒤 오퍼별로 정한다.
- **마운트 전체 적용으로 자리가 바뀐 오퍼레이터**(174 프리팹): 상점에 나오는 44명 — 안젤리나(4)·애쉬락(1)·카넬리안(2)·블레미샤인(11)·백파이프(4)·버블(2)·케이퍼(1)·사리아(2)·
  이그제큐터(1)·스펙터(2)·스펙터 디 언체인드(5)·그레이(1)·가비알 디 인빈서블(5)·혼(18)·호시구마(1)·휴머스(4)·이네스(1)·쉐라(10)·크루스 더 킨 글린트(6)·레이즈(2)·스즈란(3)·리스캄(1)·
  루멘(2)·미니멀리스트(3)·무에나(2)·뮤엘시스(7)·모스티마(3)·파피루스(2)·패신저(7)·파인콘(3)·포덴코(3)·프로방스(2)·치우바이(1)·리드 더 플레임 섀도우(4)·락락(10)·로즈몬티스(9)·
  비나 빅토리아(2)·스카디(2)·산탈라(1)·실버애쉬(1)·스와이어(3)·텍사스 디 오메르토사(2)·비질(7)·라플란드(2); 숨김 기물(`isHidden`, 상점에 안 나옴) 5명 — 비즈왁스(1)·인포서(3)·로즈솔트(2)·
  비그나(2)·샤마르(1). 비즈왁스 S2 버프의 빈 특수점(위)은 숨김 기물이라 화면에 안 나온다.
- 확인: 단위(`test/local-patch-fxspawn.test.js` mountSpawn·boneMissing·ghost2 추출물·바인딩), 아레나(평타 원형·S2 붉은 원이 발이 아니라 톱날 높이에서
  톱날을 따라 움직이고 샌드백 앞에 그려짐), **실제 솔로 판**(S2 발동 뒤 톱날에 붉은 원, 프레임마다 톱날 위치를 따라감). 대역 전환은 S2가 끝날 때 일어난다
  (처음엔 치명 피해로 일으키려다 못 봄 — 위 「대역의 파란 이펙트」에서 확인). 전체 적용의 다른 오퍼 174개는 [실제 판 이상 없음 2026-10-28](단위 테스트로 우리 모델에서 점을 찾는지만). 공식 녹화 없음.

### 이펙트 방향 — 방향 칸·마운트 회전 (2026-10-08, 관리자 제보, 57a8bc33)
- 관리자 제보: 아르케토 S3 이펙트가 배치 방향과 상관없이 항상 세로로 보인다 → 오퍼레이터 방향을 따라야 한다(다른 오퍼에도 있을 수 있음).
  **관리자 결정(2026-10-08)**: 방향 칸 「13명 전체」, 마운트 회전 「전체 적용」(이상한 이펙트는 나중에 그것만 뺀다).
- **방향 칸** (근거: charpack·skills.ab 이펙트 발생기 항목): `_effects`는 칸 배열 — 0 위, 1 오른쪽, 2 아래, 3 왼쪽(스펙터 디 언체인드 `_up`/`_down`, 백파이프
  `_right`/`_left` 이름으로 확인) — 이고 `_directionType`이 칸을 고른다. `UberEffectEmitter.EffectOptions.DirectionType` = 0 NONE, 1 L_OR_R, 2 U_OR_D, 3 FOUR_DIR,
  4 UD_OR_LR, 5 FOUR_DIR_FIXED(공식 클라 열거형 값, 2026-10-10; 6 L_OR_R_NOT_UD는 `SelectTileEffectEmitter.DirectionType`의 것). 우리 `char_modes.py`는 칸을 다 펼치고 이름 규칙(`DIRECTIONAL`
  `_up/_down/_left/_back`)으로만 걸러, 아르케토 S3 `start_02`(위)·`start_02_B`(그 밖)를 **동시에** 틀고 이름에 up/down이 있는 사본은 방향과 상관없이 버렸다.
  → `char_modes.py dir_groups`가 칸이 둘 이상 다른 항목을 `dirs: [{ t, s: [위, 오른쪽, 아래, 왼쪽] }]`로 기록(바인딩 목록은 그대로), `fxgame.js dirCopies`/`dirPick`이
  `play()`마다 그 묶음의 이름을 보는 방향의 사본 하나로 바꾼다: NONE 0번, L_OR_R 좌우(위·아래를 볼 때는 그려진 좌우), U_OR_D 뒤 모델이 보이면 0번·그 밖 2번,
  FOUR_DIR 보는 방향의 칸, FOUR_DIR_FIXED 뒤 모델이면 0번·아래를 보면 2번·그 밖은 그려진 좌우, UD_OR_LR은 U_OR_D처럼 고르고 그 칸이 비면 좌우
  (2026-10-10 고침 — 전에는 보는 방향의 칸; 지금 그 묶음은 0개). 「뒤 모델이 보이면」은 클라 `TryGetEffect`가 읽는 주인의 `faceToBack`(=
  `CharacterAnimator`의 지금 얼굴 `m_activeFace`가 `_back`)이다 — 2026-11-07 고침(공식 클라에서 확인): 그 얼굴은 `FaceSwitcher`가 반쯤 돌았을 때
  `_SetFourDirection`으로 바꾸고, 옆으로 돌 때는 위·아래 절반을 그대로 두므로(render.md 「공격 방향」) 위를 봤다가 옆을 치면 뒤 모델 그대로 0번이다.
  전에는 4방향(`face.dir4`)으로 골라 그때 2번이 나왔다(U_OR_D 6묶음 — 아르케토·산크타 믹사파라토·矩, FOUR_DIR_FIXED 22묶음 — 클로저·르무엔·키치세이·
  클레멘티아 등). 우리 쪽 값은 `units.js _wantsBack`(돌기의 절반에서 바뀜, `_faceFront`면 앞). 빈 칸·enum 밖 값은 안 틂. 좌우 사본이 따로 있는 묶음에서 고른 사본은 다시 뒤집지 않음 — 2026-10-11 공식 클라로 확정: 그 사본 3쌍(백파이프 S2/S3 `_left`/`_right`, 불피스폴리아 S2 `_left`/`_right_folder`)의 프리팹은 모두 `_rotateType 0`이고 클라 `ParticleEffect.FaceTo`는 0을 뒤집지 않는다. 근거는 「사본이라서」가 아니라 프리팹의 `_rotateType` — 2026-10-11부터 이 예외는 따로 두지 않고 공식 규칙으로 흡수(아래 「좌우 거울·재생 속도·루트 지연」; `unflip`은 `face` 기록이 없는 옛 추출물에만 남음). 사본 프리팹은 이미 전부 추출돼 있었다(재추출 없음).
  대상 14명: 스펙터 디 언체인드, 가비알 디 인빈서블, 이그제큐터 디 엑스 포에데레, 위셔델, 엑시아 더 뉴 커버넌트, 백파이프, 아르케토, 불피스폴리아, 언더플로우,
  르무엔, 산크타 믹사파라토, 비질, 아로마 + 데겐블레허(S2 `start_04_v`/`_h`, skills.ab).
  **선발 오퍼레이터 항목** (a52571b2, 관리자 요청 2026-10-08): 0.2.0 병합 뒤 `data/diy.json`이 없어져 `char_modes.py`가 선발 5명을 다시 만들지 못했다(전체 실행에서
  빠지고 예전 항목이 남음). → `diy_operators()`가 `data/backups.json` `diy.operators`(선발 목록)와 `units.<charId>.forms`의 스킬을 읽는다. 재생성 결과: 토가와
  사키코만 바뀜 — S2 모드 4개(공속·공격·피버·피버 마법)의 기본 능력 버프 이펙트 `oblvns_skill_02_buff`/`_buff_01`이 `attach`에(78e4c4fa의 「모두에게」 규칙),
  아레나에서 S2 동안 몸 뒤 분홍 오라로 보임(공식 대조 안 함). 왕·첸 더 던스트릭·위셔델·아스카론은 그대로.
- **마운트 회전**: FollowMountPoint `_keepOriginRotation` 0 = 효과가 마운트 지점의 회전을 받는다. 아르케토 S3 시전 부채꼴 `archet_skill_03_start`는 마운트 2(MUZZLE)·0이고
  루트에 회전 필드가 없다; 총구 점(`points.json` `F_Muzzle`/`B_Muzzle`, `rot 1` = 본 회전 따라감)의 본은 Skill_3 동안 네 방향 모두 월드 −90°(런타임 값).
  → `fxpoints.js pointTurn`(그 쪽 본이 `rot 1`이면 `getWorldRotationX` 라디안, 아니면 null), `fxgame.js lifted()`의 `rot`(마운트가 있고 `keepOriginRotation === 0`일 때),
  프레임 루프가 프리팹 루트(`nodes[0]`)를 Unity 프레임 z(보드 법선; +x 열·+y 행 — `aimMover`와 같은 축)로 그만큼 돌린다(뒤집기 안쪽이라 왼쪽은 거울).
  축: 깊이 축(y)으로 돌리면 부채꼴이 얇아질 뿐 세로 그대로였고, z로 돌리면 부채꼴이 눕고 고리(`huan`)가 발사 방향에 수직으로 선다 — 단독 렌더(루트 0 / −90 / +90)로
  비교. **부호 정정**(관리자 제보 2026-10-08): 런타임 각도는 y 아래 좌표라 Unity(y 위) 회전은 그 반대 — +90°, 부채꼴은 오퍼레이터 뒤로 열리고 가시·고리가 적 쪽.
  **2026-10-10부터 매 프레임**(공식 클라: `FollowMountPoint._FollowMountPoint`은 `_keepOriginRotation` 0이면 **매 LateUpdate** 점의 회전을 받는다;
  관리자 결정 (2026-10-10)) — `lifted` `rot`가 매 프레임 `pointTurn`. 그 전(2026-10-08 관리자 제보)에는 첫 프레임 값을 두었다: 니어 더 래디언트 나이트 S3
  `nearl2_skill_03_start`의 빛의 창(`qiang`, sp0 = `F_Weapon`, 루트 0°에서 앞으로 찌름)은 시작 때 본 −0.4°인데 0.5초 안에 창이 ~160°로 돌아가, 매 프레임 따라가면
  찌르기가 뒤를 향했다. 공식도 매 프레임이므로 그 차이는 점의 각도·돌리는 축에 있다 — 클라는 스켈레톤의 기울어진 평면(`Graphic` X축 −30°) 안에서 돌리고 우리는 판의
  법선으로 돌렸다; 2026-10-22부터 클라처럼 돌린다(「캐릭터 그림의 기울기」) — **화면 확인 필요**(니어 S3, 아르케토 S3). 아레나(2026-10-08, 첫 프레임 방식): 아르케토 오른쪽·아래(모델 오른쪽) 모두 부채꼴이 왼쪽으로, 니어의 노란 창이 적 쪽으로.
  범위: 마운트 359개 중 `keepOriginRotation` 0이 358개, 그중 점이 본 회전을 따르는 **337개(88명)**가 돈다(각도는 애니메이션마다 — 0°에 가까운 것은 안 바뀜).
  **왼쪽을 볼 때**(2026-11-18, 관리자 제보: 바르카리스 S2 무기 이펙트 `varkis_skill_02_buff_01`(점 `sp0` = `C_Weapon_D_I`)가 왼쪽을 볼 때도 오른쪽을 향하고,
  적 고프닉 `enemy_2002_bearmi`의 오라 `bearmi_buff_01_start`(`sp0` = `F_FX`)는 왼쪽을 볼 때 그가 멘 가방(화면 오른쪽 위)에 붙어야 하는데 머리 왼쪽에 붙음):
  공식 클라는 왼쪽을 볼 때 스켈레톤의 크기를 뒤집지 않고 그 Transform을 y축으로 180° 돌린다(`UnitAnimator.SetLeftOrRight` → `DoUpdateFaceSign` →
  `SpineAnimator.FlipSkeletonAnimation`: `localEulerAngles.y` = 180, 오퍼레이터는 앞·뒤 스켈레톤 둘 다). 뼈 회전을 따르는 점(BoneFollower `followBoneRotation`,
  점 표 `rot 1`)은 회전을 스켈레톤 Transform의 회전 × 뼈 각도로 정하므로, 그 회전을 받는 이펙트(`_keepOriginRotation` 0 마운트, 3 MUZZLE_POINT로 한 번 놓는
  이펙트)는 **통째로 거울이 되고 그 안에서 뼈 각도 θ로 돈다** — π − θ로 돌리기만 하면 내용이 위아래로 뒤집힌 자리(고프닉의 반짝임이 머리 왼쪽)에 간다.
  2026-10-11 「좌우 거울」 뒤로 루트 `rot 0` 이펙트는 거울이 없어 마운트 길은 오른쪽 그대로였고, 같은 날 처음 고친 π − θ(src aa0ef35de)도 위 까닭으로 틀렸다.
  → `fxpoints.js pointFlips`(점이 뒤집히는지), `fxgame.js` 마운트 뷰·`placedAt`의 `flip`(= `drawnSide`: `units.js modelSX`의 부호 — 적 `mirrorX`·돌아서는 폭
  포함), 프레임 루프가 매 프레임 `FxInstance`의 거울(`unity.scale.x` 부호)을 그것으로 둔다. `pointUp`(`MountPoint.get_faceTo` = 점 Transform의 up)도 왼쪽이면
  x만 거울(르무엔 S3 조준). **`rot`이 없는 점**(2026-12-14, 공식 클라에서 확인): `BoneFollower.DoLateUpdate`는 `followBoneRotation`이
  꺼져 있으면 회전을 안 건드리므로(스켈레톤이 부모면 위치만, 아니면 월드 위치만) 그 점의 회전 = 부모들의 회전 × 제 로컬 회전이다. 그래서 스켈레톤 Transform
  (Front·Back, 적의 Spine)의 자식이면 왼쪽을 볼 때 같이 돌아 거울이 되고, 그 옆(전환기 FaceSwitcher의 자식: 오퍼레이터의 HitPoint·HeadPoint)이면 안 돈다.
  추출기(`char_points.py`·`enemy_bindings.py point_turns`)가 점마다 `skel` 1(스켈레톤 아래)과 제 로컬 z 회전 `rz`(도, 0이 아닐 때 — 예 아이리스 sp1–3 92.2°,
  카프카 sp1 −68.6°)를 싣고, `fxpoints.js pointFlips`는 `rot` 1(이 스켈레톤의 본) 또는 `skel` 1이면 거울, `pointTurn`은 `rot`이 아니면 `rz`(없으면 0)를 낸다 —
  전에는 null이라 이펙트가 제 루트 회전을 지켰는데, 클라 `FollowMountPoint._FollowMountPoint`(`_keepOriginRotation` 0)와 3 MUZZLE_POINT의
  `_SetPosAndRotToMountPoint`는 이펙트 회전을 점의 것으로 덮는다. 전수(EN 오퍼레이터 chararts·적 enm_pfb): `rot` 없는 점 중 스켈레톤 아래 오퍼레이터 786·적
  3,940, 그 옆 1,068·160. `pointUp`(르무엔 S3 조준)도 거울을 `pointFlips`로. [화면 미확인]
  재발 방지: `test/render/fx-direction.test.js`(「pointFlips」 — `fxgame.js`에 π − t가 다시 들어오거나 `skel`을 안 보면 실패).
- 확인: 단위 `test/render/fx-direction.test.js`(dirs 기록, U_OR_D·FOUR_DIR·L_OR_R·NONE 고르기, 뒤 모델로 고르기와 건식 층의 矩·클로저, pointTurn, 소스 고정, 추출물 mount). **아레나**(아르케토 S3 네 방향, 수정 전 세로 기둥 → 후 활에서 적 쪽으로 가로 부채꼴, 고리가 서 있음; 스펙터 디 언체인드 S2·엑시아 더 뉴 커버넌트 S1·니어 더
  래디언트 나이트 S3 이상한 모습 없음, 니어는 수정 전 세로 기둥 → 눕힌 호/빔). 실제 판·공식 녹화 대조는 안 함(아르케토 공식 녹화 없음). 나머지 85명 [화면 미확인].
- **FollowDirection** (2026-10-22, 공식 클라에서 확인): 루트에 클라 `FollowDirection`이 있는 프리팹(운영자 183·적 89, 대부분 스킬 버프 —
  `fx_extract.py follow`)은 재생할 때(`OnPlay` → `UpdateDirection`, 재생 방향을 덮음)와 그 뒤 매 프레임(`Update`, `_onlyFollowOnPlay`면
  안 함) 주인(`Behaviour.owner`)의 방향으로 `Effect.Behaviour.FaceTo` → 같은 `ParticleEffect.FaceTo`(`_rotateType`)를 다시 한다. 방향 출처(`_FollowDirection`,
  처음 켜진 것): `_useFourDir` = 주인 `faceTo`(`Entity.m_faceTo`, 공격이 대상 쪽으로 돌림; 우리 `face.to`), `_useOwnerDirection` =
  `FOUR_WAYS[배치 방향]`, `_useOwnerMoveDirection` = 적 이동 방향(`_useDirectionLerp`; 쓰는 프리팹 없음 — 안 함), `_useFaceToInsteadOfFaceVector` =
  `faceTo.x`(`_leftIsDefault`면 ×−1) < 0이면 LEFT(`_flipWhenFaceToVertical`이면 ≤ 0), 아니면 RIGHT, `_useFaceSwitcherFaceLORR` = `faceLOrR`
  (`_leftIsDefault` 없으면 LEFT ↔ RIGHT 거꾸로 — 코드 그대로), 아무것도 없음 = `faceVector`(그려진 좌우, `_leftIsDefault`면 ×−1).
  → `fx/face.js followDir` + `fxgame.js stepFollow`(프레임 루프, `applyTurn`). 주인은 이펙트가 놓인 유닛 [추정: `CreateEffect`에 준 엔티티], 없으면 시전자.
  보이는 차이: FLIP_TWO_SIDE 버프(156개)가 오퍼레이터가 뒤의 적을 보고 돌아설 때 함께 뒤집힌다. 에이야퍄들라 더 크비트 아스카·아스카론의 FOUR_DIRECTION 범위(`owner`, 8개)는
  ±x 대신 배치 방향을 따라 눕는다. 확인: 단위 `test/render/fx-follow-direction.test.js`, 추출 JSON 골든(`follow`). [화면 미확인] — 아레나 샌드백은 제자리라 돌아서는 장면을 못 만듦.
- **방향 전환 사본·무작위 방향·타일 높이** (2026-10-22, 이펙트 묶음 G 나머지, 공식 클라에서 확인; 모두 루트 스크립트 — `fx_extract.py`가 읽어 `--root-only`로 14개 파일에 씀):
  - `SwitchableEffectByFaceDirection`(`swFace`, 엑시아 더 뉴 커버넌트 공격·S1~S3 시작 5개 — `_down` 사본만): `_UpdateFace`(`OnPlay`에서만)가
    주인 `faceDirection`(`MapUtil.ParseDirection(faceTo)`: FOUR_WAYS와의 내적 최댓값, 같으면 UP·RIGHT·DOWN·LEFT 앞 순서 — 우리 `face.dir4`)이 DOWN·UP·LEFT이고
    그 사본 이름이 있으면 자기를 멈추고 그 사본을 주인에게 `faceVector`로 만든다. `_oneShot`이면 자기는 바로 끝나고 사본은 제 길이대로, 아니면 `OnFinish`가
    사본도 끝낸다. → `fx/face.js faceSwitchCopy` + `fxgame.js play()`(사본이 그 자리에서 재생, 시전 연결 `cast`는 `_oneShot`이면 끊음).
  - `SwitchableThreeFaceEffect`(`three`, 위셔델 S3 `wisdel_skill_03_start`): `_UpdateFace`(`Update`로 매 프레임)가 주인 `faceToBack`(
    뒷모델)이면 `_upEffect`, `faceToDown`(`ThreeFaceAnimator`의 `_down` 면, `CharacterAnimator.activeFace`)이면 `_downEffect`, 아니면 자기를 보이고 나머지는 멈춘다.
    `_createEffectOnStart`는 처음에 둘 다 멈춘 채 만든다. → 위 사본은 `SwitchableBackEffect`와 같은 뒷면 전환(`backSwitch`)으로. 아래 면은 공식에서도 안 나온다
    (2026-10-23): 기반 `UnitAnimator.get_faceToDown`은 늘 거짓이고 참을 돌려주는 것은 세 번째 면 모델이 있는 `ThreeFaceAnimator`뿐인데, 이 서버의 오퍼레이터 chararts
    애니메이터(EN 전부·CN 전용 둘)는 모두 `_front`/`_back` 둘만 있다 — 그래서 `three.down`은 잇지 않고 앞 이펙트가 그대로 돈다. 앞모델의 `*_Down*` 클립은 세 번째
    면이 아니라 능력·스킬 키로 트는 것(render.md 「Spine 클립 커버리지」 아래 방향).
  - `RandomDirection`(`rdir`, 데겐블레허 S2 `blkkgt_skill_02_hit_2`): `OnPlay`가 주인이 유효하면 `RandomUtil.RandomVector3(from, to)`(축마다
    `Random.Range`, 정규화 없음)로 `FaceTo`. → `FxInstance`가 그 범위의 무작위 벡터로 `faceTurn`(FLIP_TWO_SIDE: 반반 뒤집힘). 이 프리팹은 S2 대상 버프 `blkkgt_s_2[blocked]`·`[not_blocked]`가 트는데 `_delayToFinish` 0이라 클라에서 거의 바로 끝나지만, 2026-10-24부터 첫 베기에 한 번 그린다(「키트 이벤트의 공식 이펙트」 锏 S2).
  - `FollowTileHeight`(`tileH`, 이네스 표식·범위 3, 프라마닉스 더 프레리타 눈 3(속도 1000), 실버애쉬 더 레인프로스트 S3 범위 1): `_UpdateHeight`가 이펙트의 월드
    높이를 제 자리 타일 높이(`MapUtil.GetTileHightByMapPosition`)로 프레임마다 최대 `_followTileHeightSpeed` × 시간만큼 옮긴다. 재생 때(`OnPlay`, force)는
    차이를 한 번에 더하는데 그 갈래는 부호를 곱하지 않는다(|차이|) — 만든 높이가 타일 높이면 0이라, 우리는 바로 타일 높이에 둔다 [추정: 공식도 타일 높이에서 만듦]. → `fxgame.js stepTileHeight`.
  - CN 전용 둘(EN 클라에 클래스 없음, 필드 이름으로만 판단 [추정]): 안젤리나 더 멜로우 위시 S2 꼬리 `_rotateIfFaceLeft`는 `_rotation`이 두 프리팹 다 (0, 0, 0)이라
    어느 해석이든 돌릴 것이 없음(안 함). 클레멘티아 S2 탄 `_flipYWhenLeft`는 왼쪽으로 날 때 180° 돌린 그림을 위아래로 뒤집는 것으로 보여, 지금의 좌우 거울과 같은 그림(그대로).
  - 확인: 단위 `test/render/fx-face-switch.test.js`, 추출 JSON 골든 EN(`ines_label_01` `tileH`만). 아레나(Windows Chrome, 재생 이름 기록): 엑시아 더 뉴 커버넌트 S1 아래 배치
    → `angel2_attack_down_loop_start_01`, 오른쪽 → 원래 것; 위셔델 S3 위 배치 → `wisdel_skill_03_up_start`, 오른쪽 → 없음. 공식 대조 [화면 미확인].

### 정예 기물 금빛 (2026-10-08, 관리자 요청 「정예화된 오퍼는 휴식 기간에 황금빛으로 빛나는 이펙트」)
- 근거: zh_CN `gamedata/battle/battle_misc_table.json` `miscConfig.AUTOCHESS.act1autochess`·`act2autochess.effectConfig.goldenEffectId`
  = `trap_acgarm_buff_loop_01`(클래스 `AutoChessBattleMiscConfig.EffectConfig`). 공식 클라: 정비 기물은 더미(`CreateDummyOnTile` → `_DoCreateOnTile` →
  `_CreateGoldEffectIfNeed`) — 전투 유닛은 더미가 아니라 전투 중에는 없음. 프리팹은 `battle/prefabs/effects/trap.ab`(EN 클라이언트), `_spawnLocation` 1(발),
  4초 루프: 금빛 glow(`bg_011_dm`, AlphaBlend)·위로 오르는 불티(`spark_p_02`)는 sortingOrder −1(모델 뒤), 별빛 메시·`bao` 2개는 0.
- 구현: `render/fxgolden.js syncGoldenFx`(매 프레임, `app.js`가 `mode === 'prep'`일 때) → `fxgame.js statusOn(…, 'golden', 0, null, under=true)`.
  `under`는 상태 이펙트와 달리 'high'+3D 보드에서 렌더러별 분할(−1은 모델 뒤), 그 밖에는 유닛 아래 캔버스. `fxstatus.js syncStatusFx`는 자기 키(STATUS_FX)만 끈다.
  원본의 절차 금빛 오라(`units.js aura`)는 2026-10-17에 없앴다(아래 「낮음 고리·정예 표시」).
- 보이는 모습: 몸 뒤 은은한 금빛 + 머리 위로 오르는 금색 불티. 몸이 glow를 대부분 가린다(데이터대로) — 공식 캡처와 비교 [추정].
  보드와 벤치 모두 [추정](벤치 기물도 더미 `placeToHand`). 소환물·적·장치 제외.
- **정예 장비** (2026-11-13, 관리자 요청 「정예화된 장비가 구분 안 됨」, 공식 클라에서 확인): 정비 기물을 만드는 `AutoChessDummyManager.CreateDummy`는
  기물 종류와 상관없이 `_CreateGoldEffectIfNeed`를 부르고, 그 함수는 그 기물의 `ChessBasicInfo.isGolden`만 보고 같은 `goldenEffectId`를 기물 발에 튼다
  (종류 검사 없음) → 정예 장비도 손 칸·임시 칸에서 같은 금빛. 정예 장비 56개는 모두 기본 장비와 `trapId`가 같아(같은 모델) 금빛이 유일한 구분이다.
  지금 CN 표의 `goldenEffectId`도 하나(`trap_acgarm_buff_loop_01`)라 두 시즌 같다. 구현: `render/units.js ItemView`가 `golden`(아이템 `isGolden`)·`prep`·
  `isItem`을 갖고 `syncGoldenFx`가 장비 뷰도 본다. 품질 낮음 등으로 못 틀면 발밑 금빛 고리(아래) — 이펙트 색인을 받는 동안은 고리도 금빛도 없음(2026-11-15, `fxgame.js statusStandIn(bundle, name)`, ui.md ⑤ 「상태 아이콘 줄은 대체 표시만」). 시험: `test/item-models.test.js` 「an elite item wears…」
  (`syncGoldenFx`가 장비 뷰를 건너뛰면 실패 확인). 화면: 렌더 데모 손 칸에 기본·정예 장비 셋씩 — 정예 셋만 금빛 루프 3개, 품질 낮음이면 정예 셋만 고리.
- **위치 수정** (2026-10-08 관리자 제보, 공식 녹화 — 비공개 녹화):
  보이는 빛은 `bao`(Additive, 1초 × speedMul 0.8 = 1.25초 주기)의 금빛 띠 — 로컬 정렬(align 2) 쿼드가 바닥면에 누워 pivot x 0.95·회전 −90°로
  발 앞에서 유닛 뒤로 뻗는다. 우리는 ① 렌더러 `m_Pivot`을 무시해 띠가 노드 자리(발 앞 0.4칸)에 놓였고 ② 프리팹 루트 위치(z −0.25)를 더해 전체가 떴다.
  → `fxplayer.js FxInstance` 옵션 두 개: `pivot`(빌보드·정렬·수평 쿼드가 회전 전 모서리를 pivot × 크기만큼 옮김, 셰이더 `uPivot`; 늘인 빌보드·메시 파티클은
  2026-10-22부터 — 「추출기가 못 읽던 모양」), `atSpawn`(루트 노드 자기 위치를 버림 — 호출자가 놓는 자리가 대신함). 처음(70430a17)에는 정예 금빛에만 켰고,
  **관리자 결정 2026-10-08 「둘 다 전체 적용」**으로 두 옵션 모두 기본값이 켜짐(`false`를 넘기면 예전 방식, 지금 끄는 호출자 없음).
  영향: pivot 쿼드 412 시스템 / 242 프리팹(전체 pivot 1,836 시스템 중 늘인 빌보드 1,193·메시 94 등은 아직 미구현), 루트 위치 104 프리팹(대부분 투사체 꼬리).
  - 비교(프리팹 단독 current / pivot / pivot+root)와 디버그 아레나 전·후(野鬃 S2, 空弦 공격):
    野鬃 S2 찌르기 빛줄기는 전에는 적 **반대쪽**으로 2칸 넘게 뻗었고 이제 유닛에서 적 쪽으로 뻗는다(pivot x 1.0 × 크기 1.6).
    꼬리(空弦 `archet_attack_01_trail` 루트 (0.39, 0.65), 丰川祥子 음표 등)는 투사체 선에서 떨어져 날다가 이제 선 위로 — 그런데 그 선의 높이가
    그때의 `fxgame.js TRAIL_Z` 0.35칸이라 空弦 화살이 화면에서 발 높이로 낮게 났다(전에는 루트 오프셋 덕에 머리 높이로 보였다).
    → (29159794)에서 TRAIL_Z를 없애고 Muzzle → 대상 hit 점으로, 2026-10-10에 공격의 `_mountPointType` 점으로(「시전 이펙트 시점·붙는 대상」 ⑤). 첸 S2·비르투오사 S3·르무엔 S3·余·취약은 조금만 바뀜.
  - 근거·[추정]: pivot 부호(+)는 녹화에서 띠가 유닛 뒤로 가는 것(−면 발 앞·아래), 루트 버리기는 Unity `Instantiate(prefab, pos, …)` 동작 + 녹화 높이.
    클라이언트 `Torappu.Battle.Effects.ParticleEffect`가 자식 이름 `static_offset`·`rotation_y`·`rotation_z`·`flip_x`를 상수로 갖고
    `_overwriteHeight`·`_heightOffset` 필드가 있다 — 이 프리팹 루트 값은 false / 0(원시 필드)이라 `static_offset`(z −0.34)은 그대로 둔다. 그 로직은 C#
    (공식 클라 2026-10-10: `Effect._InitLocationFromEntity`가 켜졌을 때만 `localPosition.z = −(유닛 높이 + offset)`; 풀에서 켜진 것은 `thorn2_skill_01_range`뿐).
    카메라는 공식 값(30°·40°, configBlackBoard 위치 — `projection.js`)이라 높이·깊이 화면 계수 차이는 원인이 아니다.
  - 측정(띠의 세로 무게중심, 발 위 칸 수 — 유닛 양옆 열, 프레임별 밝기에서 조용한 프레임을 뺀 값; 공식 칸 크기는 레벨 칩 73px ÷ 우리 43.3px × 우리 칸 124px
    = 210px, 모델 키 공식 1.14칸 / 우리 1.10칸으로 교차 확인): **공식 0.43** · 수정 전(8aaa9797) 0.0~0.08(최고점이 발 아래 = 제보) · pivot만 0.56 ·
    **pivot + 루트 버리기 0.46~0.48**. 번쩍인 뒤 0.3초 동안의 궤적은 공식과 0.05칸 안(예: +0.1초 0.30 / 공식 0.29). 이전 메모의 「아직 0.2칸 높다」는
    공식 띠를 눈대중(0~0.45칸)으로 잡은 비교였다.
  - **띠는 모델 앞** (2026-10-08 관리자 제보; 녹화도 번쩍일 때 검은 신발·정강이가
    금빛으로 덮인다): `bao`는 sortingOrder 0 — 분할 규칙이 order 0 파티클을 모두 모델 뒤 캔버스에 두었다. 클라이언트는 같은 order(Spine도 0)를
    거리로 정렬하고 `bao` 노드는 발 앞 0.4칸이라 모델 위에 그려진다 → `fxplayer.js FxInstance` 옵션 `ahead`(분할할 때 노드가 유닛보다 0.1칸 넘게
    앞인 order 0 파티클을 FX_FRONT로). `bao (1)`(뒤 0.6칸)·order −1 glow·불티는 그대로 뒤. 처음(c55ce02f)에는 정예 금빛에만 넘겼고,
    **관리자 결정 2026-10-08 「일단 19개에게도 적용해놔. 나중에 이상하면 수정요청할게」**로 기본값 켜짐(`ahead: false`면 예전 방식, 끄는 호출자 없음).
    품질 high + 3D 보드(분할)일 때만 — medium 이하는 예전처럼 전부 유닛 아래. 분할 안 하는 대상 타격·상태 이펙트는 영향 없음.
    [추정] 공식은 유닛마다 거리로 정렬하지만 우리는 「모든 유닛 앞 / 모든 유닛 뒤」 둘뿐이라 옆 칸 유닛까지 덮을 수 있다.
    - 실제로 바뀌는 프리팹(엔진으로 전 1,983개를 만들어 센 것 — 42개 중 분할 경로 25개):
      정예 금빛, 데겐블레허 S3 시작, 라플란드 더 데카덴차 늑대 토큰, 텍사스 디 오메르토사 S3 범위 시작, 프라마닉스 더 프레리타 범위·S3 범위·S3 시작,
      실버애쉬 더 레인프로스트 S3 범위, 비르투오사 S3 버프 04·05(관리자가 전에 확인한 이펙트), 가비알 디 인빈서블 S1 치유·S2 버프, 글래디아 S3 버프,
      마운틴 S3 범위, 비질 토큰 치유, 사리아 자기 버프, 스카디 S3 버프, 스펙터 디 언체인드 패시브 버프·끝·S1 시작, 시 S3 버프, 시빌라이트 에테르나 S3 버프,
      울피아누스 S3 범위, 첸 더 던스트릭 S3 범위, 페페 등장.
      확인: game-mock(모델 보임, 공식 녹화와 나란히)·실제 판(보드·벤치) — 둘 다 번쩍일 때 다리가 금빛에 덮임. 테스트 `test/local-patch-golden.test.js` 「opts.ahead」.
  - 알려진 차이(이 수정 범위 밖): 띠가 공식보다 어둡다(칸당 밝기 합 약 2/3, 녹화 압축·감마 감안 [추정]) — 공식은 번쩍일 때 발 높이에 흰 띠가 뚜렷하다.
  - 테스트 `test/local-patch-golden.test.js`(기본값: 루트 버림·`uPivot` 설정·order 0 앞 분할, `false`면 예전 방식; `fxgame.js`의 어떤 호출도 끄지 않음).
    확인: game-mock 정비 화면(rAF·`performance.now`를 1/30초씩 넘겨 프레임 캡처, 모델 숨김·보임), 실제 솔로 판 정비(`dbg.addDiy golden` 보드 1·벤치 1).
- **판매 뒤 남는 금빛** (2026-10-09 관리자 제보): `syncGoldenFx`는 `views`에 남은 뷰만 보므로
  판매·이동으로 `app.js dropView`가 지운 뷰의 루프는 끄는 쪽이 없어 그 자리에서 계속 돌았다(같은 기물이 `_sig`가 바뀌어 다시 만들어질 때도 하나씩 쌓임).
  → `dropView`가 그 뷰의 상태 이펙트(`_fxStatusOn`)를 모두 `statusOff` — 전투 밖은 즉시(`now`), 전투 중은 남은 파티클 수명대로.
  확인: 실제 솔로 판 정비(`dbg.addDiy golden` 보드 배치 → `g.sell`):
  수정 전 판매 뒤 `trap_acgarm_buff_loop_01` 1개 남음(빈 칸에 금빛 불티) / 수정 후 0개.
- **낮음 고리·정예 표시** (2026-10-17, 관리자 제보 「정예화된 오퍼가 잘 구분이 안 간다」 — 품질 낮음은 공식 이펙트를 끈다):
  - 원본의 절차 오라(금색 glow, 알파 0.35~0.47)는 공식 금빛이 안 도는 동안 대신 보였는데, 흐려서 밝은 칸·폰에서 거의 안 보였고 **전투 중에도**
    품질과 무관하게 떠 있었다(공식 전투 유닛에는 금빛이 없음 — 위 근거). → 오라를 없앴다. 옵션이 꺼져 있으면 공식대로: 정비 = 공식 금빛, 전투 = 없음
    (관리자 결정 2026-10-17).
  - **발밑 고리**(`render/elite-mark.js EliteRing`): 정비 중 공식 금빛을 못 틀 때(`fxgame.statusReady` 거짓 = 품질 낮음, 또는 프리팹 미설치)
    `syncGoldenFx`가 뷰에 `goldenFallback`을 켜고 `units.js`가 바닥에 금색 고리(반지름 0.46칸 — 공식 방향 고리 0.35칸 바깥, 천천히 밝기 변화)를 깐다.
    공식 금빛도 발 이펙트라 대체도 발밑에(관리자 결정 2026-10-17: 낮음 대체 전용, 전투 없음).
  - **설정 「精锐干员标记 / 정예 오퍼레이터 표시」**(`eliteBadge`, 기본 끔): 켜면 정비 중 정예 기물의 레벨 칩 오른쪽에 공식 2차 정예화 셰브론
    (ui `eliteLarge/elite_2_large`)을 금색 그라데이션 + 얇은 어두운 외곽선으로(시안 S1). 판 없음, 전투 중 없음(관리자 결정 2026-10-17). 고리와는 별개 —
    높음에서 켜면 공식 금빛 + 휘장, 낮음에서 켜면 고리 + 휘장.
  - [추정] 없음(공식에 없는 표시, 공식 금빛은 그대로). 알려진 점: 폰에서 보드 윗줄 기물의 휘장이 맹약 이름 줄과 조금 겹친다.
  - 테스트 `test/local-patch-golden.test.js`(`goldenFallback` 조건, 고리 반지름·휘장 소재·설정 기본값). 확인: Windows Chrome game-mock
    1600×900·844×390, 정비(높음·낮음 × 표시 끔·켬)와 전투(높음·낮음, 표시 켬) — 결정대로 나옴.
- 소재(git 밖): `fx_extract.py --bundle trap --prefab trap_acgarm_buff_loop_01` → `public/assets/local/fx/trap/`, 텍스처 6·메시 1, `fx/index.json`의 `trap`.
- 테스트 `test/local-patch-golden.test.js`. 확인: game-mock 정비 화면(보드·벤치 기물 하나씩 golden), 프리팹 단독 재생.

### 그 밖의 이펙트 수정 (2026-10-08)
  - **나뭇잎 텍스처 폐기** (2026-10-08 관리자 제보): `common_stealth` 프리팹과
    `tex/common_leaf_*.webp`를 추출물·`fx/index.json`에서 지우고, `fx_extract.py DISCARD`로 재추출에서도 뺀다. 예전 추출물에 남은 사본은
    어디서도 참조하지 않는다(지워도 됨).
  - **泥岩 Back 스켈레톤의 S3 시작 클립** (2026-10-08 테스트 정리에서 발견, `assets.test` 「Spine animation roles resolve」): 9ac38090의
    `anim-overrides.mjs`가 앞·뒤 모두에 `Skill_2_Begin`을 넣었는데 Back 스켈레톤에는 `Skill_2_Begin`·`_Awake`·`_Sleep`이 없다 → `applyAnimOverrides`가
    스켈레톤 클립 목록(`spine.mjs`가 넘김)에 없는 덮어쓰기 클립을 null로 둔다(Back S3는 시작 클립 없이 `Skill_2_Attack`·`_Idle`). `fetch-assets --offline`으로
    매니페스트를 다시 만들어 바뀐 것은 이 한 칸(+hash). 테스트 `test/local-patch-battle.test.js`.
  - **望 바둑돌 이펙트 높이** (2026-10-08 관리자 제보): 공식 캡처는 돌의 금빛·십자·연결선이 **공 위**(그림자에서 화면상 0.19칸)인데, 우리는 `_spawnLocation` 5대로 땅에 그려 돌의 루프(`sz` 십자 빛)가
    공 밑 그림자에 묻히고 첫 폭발만 보였다 → 탄생·跟子 이펙트(주인 따라감)와 연결선·활성 섬광을 공 중심(화면상 0.18칸, `fxgame.js STONE_BALL`·`ballZ`)에.
    폭발(`token_wang_skill_0N_hit*`)은 그대로 땅. 확인: 디버그 아레나.
    → **재제보로 일부 되돌림** (아래 「望 바둑돌 이펙트 재제보」): 탄생 십자는 다시 땅, 활성 휘감김·연결선만 공에.
  - 跟子 이펙트를 3초마다 다시 틀던 규칙(추정으로 넣었던 것)은 지웠다(a2bd93de) — 캡처의 검은 연기는 탄생 이펙트가 아니라 활성 이펙트(`wang_passive_01_buff_02`의 `line` 메시)였다.
  - **望 바둑돌 이펙트 재제보** (관리자 제보 2026-10-08; 비공개 조사 기록):
    - **활성 이펙트 유지** (4dcf30ac): 「루프」로 보여야 하는 것은 활성(연결) 이펙트 — 놓은 돌 `token_wang_01_buff`(sktok_wang_N/TriggeredEffect
      `_buffs[0].overrideEffectKey` = 버프 이펙트), 跟子 `wang_passive_01_buff_02`(투사체 `_triggeredEffect`). 둘 다 `line` 메시(검은·금빛 휘감김)가 클립의
      `_Amount` 1 → 0으로 0.6초에 드러나고 그대로 남는다. 루트 효과 컴포넌트 원시 int #17이 상태 버프 거의 전부와 이 둘·탄생 이펙트 = 1, 폭발 = 0 —
      그 필드는 `_isLoop`가 아니라 **`_holdByOwner`**(공식 클라 2026-10-10: `ParticleEffect` 직렬화 필드 `_holdByOwner`, `Effect._InitLocationFromEntity`
      끝의 `entity.HoldEffect` — 주인이 쥐고 있어 주인과 함께 끝남; 「돌이 있는 동안 유지」는 이것으로 설명됨). 우리는 클립·파티클이 끝나면(약 1초) 버렸다 → `playAt keep`으로 돌에 붙여 그 돌의 `die`(소모·회수)까지 유지. 그리고 정비에서 붙여 놓은
      돌은 전투 첫 틱에 활성되는데 그 'wangLink'가 화면이 필드에 들어가기 전이라 `screens/game/early.js keepEarly`가 버렸다(fx라서) → 'wangLink'도 남김.
      탄생 이펙트 `token_wang_birth_01_buff`에는 같은 `line` 메시가 꺼져 있다(외톨이 돌은 휘감김 없음 = 공식 캡처 아래쪽 돌).
    - **탄생 십자는 땅** (bc352ecb, 관리자 제보(정정)): 탄생 이펙트의 루프 십자(`sz`/`sz1`: 땅 평면의
      길이 1칸 납작한 쿼드)는 땅 표시 — 공식 캡처에서 팔이 타일 가장자리에서 가장자리까지, 타일 중간보다 8~10px(타일 ~250px) 위. 공 높이로 올리면 화면에서
      약 0.15칸 위로 뜨고 원근 때문에 칸마다 다르게 어긋난다 → STONE_BORN은 돌 뷰의 땅. 활성 휘감김·연결선은 공에(캡처에서 공을 감쌈).
    - **폭발** (e3a80aaa, 5a9138d8): 돌에서는 클라이언트가 트는 것만 — sktok_wang_1/3 `_castEffects`, sktok_wang_2/ExplodeRow·Col·Cross `_effectKey`
      (축마다), 跟子 투사체 `_effectOnTrigger`(`fxgame.js stoneBlastFx`). `_02`는 타격 이펙트(ExplodeRow `_hitEffects`, S3 跟子 `_effectsWhenHit`)라
      같은 순간의 'dmg'로 범위 안 적·터뜨린 적마다(`stoneHit`, `inStoneBlast`). `token_wang_skill_03_hit_03`(모든 시스템 x+2칸 = S3 폭발 사본)은 어디서도
      참조하지 않아(charpack, 토큰 번들, `[uc]` 6개, 표) 안 튼다 — 2칸 옆 두 번째 폭발과 ~9칸 직선 입자의 원인. 그리고 `fxplayer.js shapeSample`이
      BoxShell/BoxEdge(15/16)의 크기를 두 번 곱했다 → S3 `lizi_l`이 ±1×±1.5칸 대신 ±2×±4.5칸. **관리자 결정(2026-10-08): 전체 적용** — 58 시스템·36 프리팹
      (buff_sluggish, buff_autochess_frozen, 첸 S3 범위, 로즈몬티스 S3 …).
      알려진 차이 [추정]: S3 `lizi2 (1)/(2)` 가는 호는 프리팹 자체가 반지름 2.2 원에서 나와 마름모 대각선 모서리를 조금 넘음(공식도 같다고 봄); 늘인 빌보드
      pivot(`lizi2 (2)` 0.5, `sdx_line` 1, `baoci` −0.5)은 2026-10-22에 넣음(「추출기가 못 읽던 모양」). 테스트 `test/render/wang-stone-fx.test.js`.
    - **돌아오는 돌 위 금빛 기둥·육각형** (2026-10-08): 실제 판 캡처의 노란 기둥+흰 심지+
      육각형은 소환 대체 그림(민트)이 아니라 **스킬 발동 대체 그림** `fx.skill`이다. 소모된 놓은 돌이 같은 id로 돌아올 때 시뮬레이션은 토큰 패시브의
      `['skill', id, 1]`을 `['deploy', id]`보다 **먼저** 보낸다(`deploy.js` `skill.reset` → 'deploy'; 실제 매치 5판에서 S3 중 `die` 2.0초 뒤가 대부분).
      쓰러지는 뷰는 최대 2.15초 남으므로(`units.js` `dying`) 그 뷰 위에 `render/app.js`가 `burst: !ownsSkill(v)`로 금빛 기둥을 그렸다(토큰은 `isOp`가 아님).
      → `fxgame.js ownsSkill`이 望 돌 뷰에 `stonesOn()`을 돌려줌(돌의 탄생·활성은 stoneFx의 공식 프리팹). 「跟子 'summon'이 뷰보다 먼저 온다」는
      처음 추정은 틀렸다: 실제 매치 경로 124개 summon 모두 spawn 뒤, Chrome 실제 판에서도 소환 대체 그림 0회, 跟子 탄생은 `wang_passive_01_buff`(3/3).
      확인 수준: 실제 판에서 돌의 `fx.skill`이 수정 전 `burst: true` → 후 `false`, 기둥 자체는 실제 판에서
      다시 찍히지 않음(쓰러지는 뷰와 겹치는 타이밍이 이번 판들에 없었음 — 원인은 이벤트 순서 데이터 + 페이드 시간으로 추론).
      2026-10-21 일반화: 같은 순서('skill' → 'deploy')는 배치 때 패시브가 켜지는 **모든 재배치 유닛**에 있어(공식 이펙트가 없는 토큰 등은
      `ownsSkill`이 거짓이라 금빛 기둥이 그대로 났다) `render/app.js`가 아직 쓰러지는 뷰(`alive` 거짓)에 온 'skill' 켜짐을 그 뷰에 맡겨 두고
      (`_skillAtDeploy`) 그 id의 'deploy'에서 뷰가 되살아난 뒤 튼다(`skillEvent` — 스킬 상태·절차 시작 그림). 꺼짐은 바로 처리하고 맡긴 것을 지움.
      쓰러졌다 일어나는 유닛도 'deploy'로 돌아오므로 시작을 잃지 않는다(`units.js setDown`).
  - **赤刃明霄陈 S3 용이 그녀를 가림** (관리자 제보 2026-10-07, 공식 캡처·녹화 — 비공개: 용은 그녀 뒤):
    ① 용 버프는 클라이언트가 **한쪽만** 튼다 — `skchr_chen3_3/SwitchMode` `overrideEffectKey` = `chen3_skill_03_buff_L_01`이고, 그 프리팹 루트의 두 번째
    컴포넌트 `_rightEffect` = `chen3_skill_03_buff_R_01`(`_onlyCheckOnPlay` 0)은 오른쪽을 볼 때 대신 트는 사본이다. 우리는 이름 규칙(`effectsFor
    skillBuff`)으로 L·R을 둘 다 틀어 용이 두 마리였다. → `fx_extract.py right_effect`가 L 프리팹 JSON에 `right`를 쓰고(전 번들 15쌍: chen3 1, mlynar
    12(기본 스킨 추출분 3), texas2 1(미추출 스킨), tippi 1 — 추출된 L 5개만 다시 뽑음), `fxgame.js play()`는 오른쪽이면 R, 왼쪽이면 L을 **뒤집지 않고**
    한 번만 튼다(R은 목록에 같이 있어도 건너뜀). 뒤집지 않음(2026-10-11 공식 클라로 확정: `chen3_skill_03_buff_L_01`은 `_rotateType 0` — `ParticleEffect.FaceTo`가 안 뒤집음): L을 뒤집으면 왼쪽을 볼 때 용 머리가 그녀 앞(진행 방향)에 오는데 공식 녹화는 뒤.
    `_onlyCheckOnPlay` 0(방향이 바뀌면 다시 고름)은 2026-10-27 W2d부터 공식대로 — L을 틀고 매 프레임 바꿈(아래 「뒷면·좌우 전환·선 끝·같은 자리 상한·공유 재질」).
    ② order 0 입체 메시 「앞」 규칙(`WRAP_H`, 쿠오라·마터호른 돔)에 조건 추가: 메시가 유닛 칸 줄에 닿아야(`min.y` ≤ 0.5행) 감싼다고 본다(`fxplayer.js
    wrapsUnit`). 용 머리 `longtou`(order 0, 높이 0.56)는 그녀 뒤 0.8~1.6행에 놓여 뒤로 간다; 돔은 −0.1행부터라 그대로 앞. 전 프리팹 중 바뀐 메시는 7개
    (chen3 buff_L/R longtou·range 뒤 벽, pepe S2 hit trail, texas2 S3 range_start 2, philae S1 start) — 모두 유닛보다 뒤에 놓인 것.
    [추정] 클라이언트는 order 0을 거리로 정렬(Spine의 정렬 기준점은 모름) — 「뒤에 떨어져 있으면 뒤」만 반영.
    - 알려진 차이: 공식 녹화는 용 머리가 그녀 어깨 위로 크게 드러나는데 우리는 그녀 몸에 대부분 가린다. 같은 장면에서 우리 첸이 칸 대비 약 1.3배 크다
      (공식 녹화 키 ≈ 1.07칸, 아레나 ≈ 1.35칸, 관리자 캡처 ≈ 1.6칸) — 유닛 크기 문제로 보임(`render.md` 「유닛 모델 크기」).
  - **赤刃明霄陈 S3 검기가 상자(阻隔工事)를 뚫고 올라감** (`act2autochess_m03` 排气格栅, 상자 = 장치 `trap_1105_accrate`이 `b` 낮은 칸 위에 놓임 —
    「언덕 타일」이 아니다): 시뮬레이션은 그대로 둠 — 클라이언트 상자 프리팹 모드 `_tileOptions.heightType` 0 + `_rewriteTileHeightType` 0
    (`_rewriteTileHeight` 1, `_rewriteHeight` 0.4: 높이 값만 바꾸고 높이 종류는 LOWLAND 그대로)이고, 투사체 `ChangeStateWithHighlandBehaviour`는
    `_checkHitHighland`(높이 종류)·맵 끝·侵入点·保护目标만 본다 → 공식도 검기는 상자를 지나간다 (2026-10-11 공식 클라로 확정: `ChangeStateWithHighlandBehaviour._CheckNextTileHighland` = `tile.heightType == 1`(HIGHLAND), 그 밖의 검사는 `_checkHitMapEdge`·`_checkTileEnd`·`_checkTileStart` 필드뿐).
    대신 그리기: 공식 맵·장치는 깊이 버퍼에 있는 불투명 메시라 `_ZTest` 4인 렌더러(검기 용 머리 `long_02`·꼬리 리본 대부분, 버프 용 머리 `longtou`)는
    상자 안에서 가려지고 `_ZTest` 0인 것(별빛·빛)만 위에 보인다. 우리 이펙트 캔버스는 보드와 다른 캔버스라 깊이가 없었다 → `fxgame.js` occluders:
    3D 보드일 때 높은 칸(`tiles.grid` 높이, `app.js` `grid` 옵션 1줄)과 전투 장치 상자(`DeviceView` `spec` 크기·높이)를 상자 꼴로 이펙트 캔버스 셋의
    깊이에만 먼저 그리고(색 안 씀), `fxplayer.js`는 재질의 `depthTest`를 `_ZTest`대로 켬(모든 이펙트 렌더러가 깊이를 안 쓰므로 가림막 말고는 차이 없음).
    윗면은 0.05 낮춤(높은 칸 위 유닛 발밑 이펙트, 바닥 자르기와 같은 값). 검기 용은 클립으로 높이 약 0.55~0.6에서 날아 상자(0.74) 안에 들어간다.
    - 디버그 아레나 `arenaStage('stage:<스테이지 id>')`: 실제 스테이지(씬·타일·상자)를 그대로 — 칩 없음, `__debug.st.terrain`으로 지정.
    - 확인(Chrome, 디버그 아레나 평지·실제 스테이지, git HEAD 판과 전후 비교): 평지에서 용이 뒤·한 마리, 수정 전 상자 위로 보이던 용이 수정 후 상자 안에서 가려지고
      꺾은 뒤 다시 보임, 오른쪽 배치에서 뒤 상자 위에 용 없음.
    - 알려진 차이: 상자 가림막은 칸 크기 상자(0.84×0.74, `DEVICE_BOX.crate`) — 공식 상자 메시 모양과 조금 다름. 전투 밖 정적 상자(전투 칸 밖)는 가림막에
      안 넣음. 2D 보드는 그대로.
    - 관리자 확인(2026-10-08): 제보는 상자를 배치 불가 언덕으로 본 것이고 공식 동작의 기억은 없다. 시뮬레이션(상자를 지나감)은 그대로,
      공식 녹화에서 검기가 상자에서 꺾이는 것이 보이면 다시 연다. 참고: 공식 PC 캡처(사막 맵)에서 전투 중 상자(HP 바 있음)는 칸 위 장치로 보인다.

### 回环射手 부메랑 (2026-10-08, 관리자 제보, 377e50bd)
- **두 번째 부메랑**(2026-10-10): sim이 S2 乐趣加倍의 추가 투척(`_additionalTimes` 1, 0.1초 뒤)을 fx `caperBoomerang2` { id, tgt, n }로 낸다('atk' 없음). 클라
  `projectile_chr_caper_s2_1`은 `projectile_chr_caper_s2`와 같은 꼬리(`caper_skill_02_trail`)·속도 15·돌아옴 0.25에 `_inverseParacurve` 1. ParacurveMovement
  `_raiseHeight` 0.3·`_noRaiseHeightThreshold` 1.3(EN `[uc]projectiles.ab`) → `fxgame.js caperSecond`가 S2 모드 꼬리로 대상까지 갔다 돌아오는 두 번째 비행을 띄우고
  (S2 첫 투척 +0.3, 두 번째 −0.3 높이의 호, 1.3칸 미만은 직선 [추정: 반대 호 = 같은 높이만큼 아래]), 꼬리가 아직 안 읽혔거나 공식 이펙트가 꺼져 있으면 `fx/simfx.js`가
  절차 부메랑을 반대쪽으로 휘게(`attack(…, { inverse })`) 그린다. 손의 바퀴는 날아간 비행 수를 센다(`heldWheel.js`, 둘 다 돌아와야 다시 손에).
回环射手는 풀에 跃跃(케이퍼 `char_4100_caper`, `chess_char_1_09`)뿐이다(`data/chess.json` loopshooter). 시뮬레이션(`ai.js throwBoomerang`)은 이미 한 개를
던지고 받은 뒤 다시 공격한다 — 화면만 고쳤다.
- 근거(EN 클라이언트, 2026-10-08 UnityPy): `projectile_chr_caper`(`battle/prefabs/[uc]projectiles.ab`) `_speed` 15, `_comeBack` 1,
  `_comeBackSpeedScale` 0.25(= 3.75, 시뮬레이션 `BOOMERANG_RETURN_SPEED`), `_mainEffect` `caper_attack_01_trail`, `_clearMainEffectWhenReached` 0 —
  돌아올 때도 같은 이펙트. 그 이펙트의 `wheel` 파티클(텍스처 `caper_wheel`, 수명 5초 1개)이 던진 바퀴다. 스켈레톤(`.skel`, front·back)은 그
  바퀴(영역 `C_Weapon_03`, 같은 그림)를 기본 스킨에 두지 않고 Spine 스킨 **`Bullet`**(첨부 1개)에만 둔다. 특성 능력(`Others/Direction/Trait`,
  「持有回旋投射物时才能够攻击」)의 `_skinKey`가 `"Bullet"` → 투사체를 들고 있으면 `Bullet` 스킨이 켜진다(2026-10-11 공식 클라로 확정 — 전에 「네이티브」라 적은 것은 틀림, C# 코드다:
  `BoomberangTrait.OnCreateProjectile`이 던질 때 `Unit.SetSpineSkin`으로 스킨을 바꾸고 `_OnProjectileComeBack`이 돌아오면 `SetSpineSkin(_skinKey)` = `Bullet`.
  던질 때 바꾸는 조건(다 던졌을 때인지)은 안 읽음 [추정]. 애니메이션은 모두 `C_Weapon_03`를 키로 갖고, 숨기는 키는 없다). 우리 Spine 중 기본 외 스킨은 이것 하나뿐(전수).
- 수정 전: 공식 꼬리(`trailShot`)가 대상까지만 날아가 멈췄고 바퀴 파티클(5초)이 대상 위에 남아 공격마다 하나씩 늘었다. 꼬리 파일 로드 중 첫 공격은
  절차 부메랑(두 갈래 그림)이었다. 손에는 바퀴가 한 번도 안 보였다(`Bullet` 스킨을 안 씀).
- 수정: `fxgame.js` — `'boomerang'` 꼬리는 맞은 자리에서 돌아서 그녀의 hit 점으로 `projSpeed('boomerangReturn')`로 돌아오고(진행률 k를 1→0, 방향은
  그녀 쪽 = `_rotateToTarget`; 돌아오는 점은 아래 「돌아오는 점」), 받거나 그녀가 없어지면 즉시 지운다(`stop(true)`), `clear()`는 날던 것을 돌려준다. 새 `render/heldWheel.js` —
  그려진 비행(공식 꼬리, `fx/projectiles.js` 절차 부메랑)이 `view._boomOut`을 세고, `units.js`가 하나도 없을 때 `Bullet` 스킨을 켠다.
  S2 `caper_skill_02_trail`도 같은 길.
- 확인: 디버그 아레나(Chrome, 수정 전·후 캡처 — 바퀴가 돌아오고 한 번에 하나, 대상 없을 때 손에 바퀴 front·back, S2) + 실제 솔로 판(상점에서
  산 跃跃: 던짐/잡음 전환, 꼬리 복귀). 테스트 `test/local-patch-status-boomerang.test.js`(스킨 데이터 고정 포함).
- **돌아오는 점** (2026-12-09, 공식 클라에서 확인): 回环射手의 투사체가 돌아올 때 부르는 `Comeback`(跃跃 일반·S1과 나란투야 일반·S2·브리지드 일반의 `AdvancedMovement`, 나란투야·브리지드 S1의 `BouncedWithParacurveMovement`가 튕김을 마치면 `DoComeBack` 뒤 같은 `AdvancedMovement.Comeback`, 跃跃 S2의 `ParacurveMovement`·브리지드 S2의 `BrigidS2ParacurveMovement`(그 하위, `Comeback`을 따로 두지 않음), 나란투야 S3의 `NarantS3Movement`)은 모두 시전자가 있으면 그 `Entity.hitMountPoint`를 새 대상으로 `OnInit`을 다시 부른다 — 던진 자리(Muzzle)가 아니라 그녀의 hit 점으로, 그 점을 따라가며 돌아온다(시전자가 없어지면 멈춤 — 우리 자취도 2026-12-11부터 같다: `sim.md` 「던진 사람이 쓰러진 부메랑」; 던진 마운트 점이 무효이면 처음 자리로). 우리는 전에 Muzzle로 돌아왔다. 이제 `fxgame.js stepTrails`가 돌아오는 길의 끝을 `backTo`(그녀의 `shotTo`, 그녀가 움직였을 때만 다시 잼)로 두고, 튕기거나 나아간 꼬리(`boomerangOn`, `flown`)는 돌아서는 자리에서 그 점까지의 거리로 돌아오는 시간을 다시 잰다. 시뮬은 그대로(받는 시각은 시뮬 `ai.js throwBoomerang`). 재발 방지: `test/local-patch-status-boomerang.test.js` 「fxgame.js: an official boomerang trail turns back…」. [화면 미확인]
- 알려진 차이(시뮬레이션): 공식 S2 「每次攻击额外发射1个回旋投射物」은 투사체 2개(`projectile_chr_caper_s2`·`_s2_1`)인데 시뮬레이션은 1개에 2타라
  화면에도 바퀴 1개. 시뮬레이션은 받는 틱에 바로 다음 공격을 던져(공격 쿨다운이 이미 참) 손에 든 모습은 연속 공격 중 거의 안 보인다 — 공식은 받은 뒤
  Attack 클립(OnAttack 0.533초)이 돈 다음 던진다고 봄 [추정]. 둘 다 `server/sim/ai.js` 쪽이라 화면 수정 범위 밖.

### 텍사스 디 오메르토사 S2 발동·S3 검우 (2026-10-08, 관리자 제보: S2 이펙트가 멈춘 그림처럼 남음, S3 지속 중 검이 계속 떨어지지 않음)
원인 조사는 비공개 조사 기록. 관리자 결정 2026-10-08: S2는 재생기 다중 클립만 고치고, S3는 이름 교체 + texas2 번들만 재추출.
- **검우 프리팹 이름** (c9a3755b): 시뮬레이션 'swordRain'(대상마다, `src` = 그녀)이 클라이언트에 없는 이름 `texas2_skill_03_hit`(검 없는 스파크)를
  그렸다. 공식: `[uc]skills.ab` ModeWithSwordRain의 EmitSword가 1초마다 투사체 `projectile_chr_texas2_s3_sword_rain`을 쏘고, 그 `_effectsToTargetWhenStart` =
  `texas2_skill_03_hit_02`(5.5칸 위에서 0.13초 낙하 `luojian` + 착지 `luo`, 2.62초). → `fxgame.js`가 스킬 바인딩의 target(`modes.json skills[2].target`)을 그린다.
- **S2·S3 시전 이펙트의 시작** (2026-12-25, 공식 클라에서 확인): `texas2_birth_02_start`·`_start_02`(S2), `texas2_skill_03_range_start`·`_start`(S3)는 폭발 능력의 `_castEffects`라
  스킬이 켜지고 두 프레임 뒤(키트 fx `'swordStorm'`)에 시작한다. 스킬 버프의 이펙트(`_buff`·`_range`)는 켜질 때 그대로. 클립과 같은 순간이다 — `render.md` 「모드 Born 짝」.
  함께 고친 것: 전투 처음 배치처럼 스냅숏 플래그로만 켜진 스킬(`skillByFlag`)이 'skill' 끔 이벤트로 끝나면 다음 'skill' 켜짐이 「이미 시작함」으로 읽혀 발동 이펙트와 루프가 빠졌다
  (`_fxSkillFlag`가 남음). 재발 방지: `test/render/texas2-skill-fx.test.js`.
- **재생기 다중 클립** (6f3ff734): 프리팹 안의 중첩 서브프리팹은 자기 Animator·클립을 가진다. `FxInstance`가 `clips[0]`(루트 것)만 틀어 S2 발동
  `texas2_birth_02_start`의 베기 4개(메시 16개)가 머티리얼 기본값으로 약 2초 굳어 있었다. 이제 모든 클립의 트랙을 묶어 각 클립 길이까지 재생(끝 프레임 유지),
  `done`·꼬리는 가장 긴 클립 기준. 추출기는 이미 클립 노드를 전체 트리 번호로 풀어 둠 → 재추출 없음. 적용 안 한 것(관리자 결정): 중첩 서브프리팹 `_delayTime` 0~0.3초(지금은 동시 시작),
  루트 `_delayTime`(약 310 이펙트) 보류 — 2026-10-11 공식 클라 확인: 정체는 `Torappu.Fx.FxDelay`(그 GameObject를 끄고 `_delayTime ÷ 재생 속도` 뒤 켬, `OnEnable`), 묶인 시전 이펙트 383개 중 233개에 있다. 2026-10-11 관리자 결정으로 적용(루트·중첩 서브프리팹 모두, 아래 「좌우 거울·재생 속도·루트 지연」). `m_IsActive`는 아래 「착지한 낙하 검」에서 나중 결정으로 적용.
  픽셀 비교(HEAD 대비 1983 이펙트 × 4프레임): 바뀐 것은 클립 2개 이상인 11 프리팹뿐(바인딩된 6: 텍사스 디 오메르토사 S2 발동·S3 범위 시작, 무에나 S2,
  위셔델 S2 2종, 불피스폴리아 S2 / 바인딩 안 된 svash2 방패·불피스폴리아 방향별 4), 나머지 1972는 픽셀 동일.
- **내장 Quad/Plane 메시** (e62c0551): 검날 노드(jian / jian1 / add)는 Unity 내장 Quad(FileID → `Library/unity default resources`, PathID 10210)
  MeshFilter라 `fx_extract.py`가 못 풀어 메시가 빠졌다(재질 트랙도 'attr:'로 남음). 클라이언트가 그 파일을 `<Arknights_Data>/Resources/unity default resources`로
  싣고 있어 합성 대신 **실제 메시를 읽는다**(`Extractor.mesh_ref`, 메시 자리만; Quad 10210·Plane 10209만 — Cube 10202·Sphere 10207은 결정 범위 밖).
  재추출은 texas2 번들만: 9 프리팹 69 노드에 메시가 생김(S3 낙하 검·범위 모서리 검·범위 시작 27, S2 버프 메시 5, S1·S3 버프, buff_02_start 2종), 그 밖의 필드는
  재추출 전과 같음. 산출물 `public/assets/local/fx/texas2/*.json`·`mesh/Quad_000027e2.json`은 git 밖. 나머지 ~316 프리팹(65 번들)은 보류 —
  2026-10-16 프라마닉스 더 프레리타 눈 타일 `sbell2_ground_01~03`만 더 재추출(관리자 결정, 「키트 이벤트의 공식 이펙트」). 2026-10-17 운영자 이펙트 전체
  재추출(관리자 결정)로 나머지도 들어옴: 314 프리팹 737 노드(아래 「추출 누락 보고 — fx_coverage」).
- 확인: 단위(`test/render/texas2-skill-fx.test.js` — 바인딩·이름, 실제 `birth_02_start`로 베기 4개가 1초에 사라짐, hit_02 검날 메시; `test/local-patch-fxmodes.test.js`
  다중 클립 합성 케이스). **아레나**(Chrome, `/debug.html?op=char_1028_texas2`): S2 발동 베기가 0.2초에 보이고 0.8초에 사라짐(전엔 약 2초 정지);
  S3 범위 시작 낙하 검·모서리 검, 샌드백에 1초마다 먹 검 낙하 + 착지. 무에나·불피스폴리아 S2 이상 없음(위셔델 S2 시작은 아레나에서 안 틀려 픽셀 비교만).
  **실제 솔로 판**(상점 구매 → 배치): S2 발동이 전투 카메라 진입 중 재생·0.6초에 사라지고 버프만 남음; S3 검우
  `hit_02`가 1초 간격(32.18/33.14/34.14/35.14)으로 적 위에 사선 낙하. **공식 녹화**: S2 녹화(3초)는 스킬 중 평타 구간뿐이라 발동 프레임 대조 불가 — 평타 베기는
  0.4초 안에 사라져 멈춘 그림 없음. S3 녹화(확대)의 「위에서 사선으로 내려오는 큰 먹 검」과 우리 낙하 검의 모양·색은 맞음; 크기·각도의 프레임 단위 대조는 안 함.
- **착지한 낙하 검 — `m_IsActive`** (3a0f2490, 관리자 결정 2026-10-08 「공식과 동일하게」): 메시가 생기자 `texas2_skill_03_range_start`(낙하 4)·`_start`의
  검이 착지 뒤에도 클립 끝(1.53초)까지 α 0.5로 남았다 — 공식은 클립의 `m_IsActive` 트랙(Mecanim type 1, crc32 2086281974)으로 0.2초(start 0.37초)에 끈다.
  `FxInstance`가 이 트랙을 묶어 노드 visible을 따르게 하고(메시·라인), 그 아래 파티클은 꺼질 때 비우고 멈추며 다시 켜지면 처음부터(Unity GameObject 비활성 /
  playOnAwake), 꼬리는 꺼질 때 비운다 [추정: 비움]. 이 트랙이 있는 프리팹 83개 전체에 적용 — 픽셀 비교(1983 × 4프레임)에서 43개가 바뀌고 모두 83개 안
  (로즈몬티스 13·라플란드 더 데카덴차 소환물 타격 6·위셔델 4·쉐라·락락 소환물 타격 각 4·엑시아 더 뉴 커버넌트 버프 3 등), 나머지 1940 동일.
  아레나·실제 솔로 판 S3 재확인(오류 없음, 범위 시작 착지 검 9 → 5).
- **처음부터 꺼진 노드** (65bf7da3, 관리자 제보 2026-10-08 — 시험 적용): 트랙 없이 처음부터 꺼진 노드 아래 파티클·꼬리(166 프리팹 51 번들, 파티클 455·꼬리 61)를
  이제 재생하지 않는다(메시는 원래 숨김). 근거: EN 클라이언트 번들 검사(비공개 조사 기록) — 164 프리팹은 그 노드를 켜는 트랙도
  가리키는 컴포넌트도 없음, 1개는 `_inactiveOnFinish`(끝날 때 끄는 목록)만, 1개는 트랙(위). (2026-10-11 공식 클라 확인: Effect/ParticleEffect가 이름으로 찾는 자식은 상수 `body`·`rotation_y`·`rotation_z`·`static_offset`·`flip_x`뿐 — 이름으로 켜는 코드는 없다. 늦게 켜는 것은 `FxDelay`(2026-10-11 적용 — 그 가지만 늦게 켬), `FxLODSetting._disableObjects`는 저사양에서 끈다. 처음부터 꺼진 노드 가운데 FxDelay가 붙은 것: 2026-11-17 추출된 프리팹 5,015개를 훑어 꺼진 노드(제 자신이나 조상)에 가지 지연이 붙은 것은 하나 —
  `dminon_attack_range_01`의 `Knife_scale (1)`(루트 `_subFXDelayConfigs` 0.1초, 조상이 꺼짐, 켜는 트랙 없음) — 라 공식도 우리도 안 보인다. 제 노드가 꺼진 FxDelay는 0개.)
  표본 아르케토 S3: `archet_skill_03_start`의 꺼진 `smoke`가 대상 위에 큰 연기를 그렸다 — 같은 시스템이 `archet_skill_03_start_01`에 켜진 채 뒤쪽(0.65, 0.63)에
  있고 관리자가 본 연기가 그것(그대로 남음). 픽셀 비교 117/1983 변화(일부는 난수 순서만), 아레나 아르케토 S3 전후.
  - **최상위 노드는 예외 — 늘 켜진 것으로 본다** (2026-11-16, 관리자 제보: 에이야퍄들라 `char_180_amgoat` 기본 공격 착탄 `amgoat_attack_01_hit`이 안 보임):
    이펙트는 모두 풀에서 꺼내고(`BattleFactory.CreateEffect` → `PoolManager.Allocate` → `GameObjectPool.Allocate`), `GameObjectPool.Allocate`는 꺼낸
    오브젝트가 꺼져 있으면(`activeSelf` 거짓) `SetActive(true)`로 켠다 — 공식 클라에서 확인. 그래서 프리팹이 최상위를 꺼진 채 저장했어도 공식은 그린다.
    위 규칙이 최상위까지 꺼서 그런 프리팹 46개(재생 표에 묶인 것 37개)가 통째로 안 그려졌다: 에이야퍄들라 착탄, 체스트넛 `chnut_attack_trail`·미니멀리스트
    `malist_attack_trail`(기본 공격 꼬리), 유키 마코토·토스카·비질의 공격 시작·스킬, 백파이프·아오스타·벨로네·가비알 디 인빈서블·혼·휴머스·프라마닉스 더 프레리타의
    스킬 일부, 모듈 버프 5개, 적 현란한 칼솜씨 요리사·변종 맹글러비스트 α·군단 중형 화포·포트브레이커·검은 뿔의 루울의 시작 이펙트. 추출기
    (`tools/local-extract/fx_extract.py` `prefab`)가 최상위를 늘 `active: true`로 적는다 — 두 꼬리는 그 덕에 `mainPs`(끝낼 때 멈추는 첫 시스템,
    「투사체 꼬리 끝내기」)도 생겼다. 최상위 아래의 꺼진 노드는 위 규칙 그대로.
    재발 방지: 원인 제거 — 추출기가 최상위를 켜진 것으로 적음, 추출 JSON 골든(「추출 JSON 골든」)에 `amgoat/amgoat_attack_01_hit`.
- 알려진 차이(범위 밖):
  공식 첫 검우 0.4초 + 검마다 0~0.3초 랜덤 지연(시뮬레이션 규칙), 매 공격 `texas2_skill_02_start`·`_start_02` 동시 재생, S3 배치 폭발(AppearSwordRain, `_hitEffects []`)
  대상에도 hit_02를 그리는 `expect` 규칙.

### 시전 이펙트 시점·붙는 대상 — 공식 클라 확인 (2026-10-10, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
근거: 공식 클라(켜진 Lua 핫픽스 목록에 아래 메서드 없음)와 charpack·`[uc]skills.ab`·`[uc]projectiles.ab`·이펙트 번들 프리팹 값.
- **① 시전 이펙트(`_castEffects`) 시점** — 클라 `AbilityStandard.<_DoCast>`는 behaviour마다 `OnCastStart` → `OnEvent(ON_CAST_START)`를 낸 **다음**
  전딜(`OnWaitForPreDelay`)을 기다린다 = 휘두름 시작. `CastEffectOptions.OnEvent`: `_startEvent`에 켜고(`_onlyOnce`면 한 시전에 한 번 —
  `OnCastStart`가 표시를 지움; `_delayIfFirstAttack` > 0이고 첫 공격이면 그 값 ÷ 재생 속도 뒤), 루프형(`_oneshot` 0)은 `_endEvent` 또는 ON_DETACHED에
  끄고 `OnCastFinish`에서도 끈다(한 번형은 끝까지 재생). `AbilityStandard.Event` = 0 ON_ATTACHED, 1 ON_DETACHED, 2 ON_CAST_START, 3 ON_CAST_END,
  4 ON_SPELL_ON, 5 ON_SPELL_END, 6 ON_ATTACK_FINISH, 7 ON_ATTACK_CHECK_POINT, 8 ON_OVERLOAD. 우리 풀(126명) 모드 바인딩 414개: (oneshot, start, end) (0,2,3) 222 ·
  (1,2,3) 115 · (1,4,3) 45 · (0,4,3) 11 · (0,2,6) 11 · (0,4,6) 4 · (1,2,6) 3 · 그 밖 3 → 85 %(352개)가 휘두름 시작. 우리는 전부 'atk'(타격) 때 켰다(STRONGHOLD 「약 0.5초 늦음」의 원인).
  → `char_modes.py`가 모드마다 `castOpt[mode][이름] = { s, e, o, d?, once? }`(항목의 모든 방향 칸 이름)를 쓰고, `fxgame.js`가 시뮬레이션의 휘두름 시작 상태 이벤트
  `['swing', 유닛, windup, kind]`(attack 담당 계약, `windup` = 타격까지 게임 초)에서 ON_CAST_START 것을 켠다(`swingFx`; `app.js`는 손대지 않음 — 모든 상태 이벤트가
  이미 `fxGame.onEvent`로 온다, 다른 호출자용 `onSwing(view, windup, kind)`도 있음). ON_SPELL_ON·ON_SPELL_END 시작은 'atk'에서(`strikeFx`). 루프형의 끝:
  ON_CAST_END·ON_ATTACK_FINISH = 시전 끝 = 휘두름 + windup × 클립 길이 ÷ OnAttack 프레임(시전 길이 = 배율 × 클립 길이, `AbstractAnimatedAbility.UpdatePlaybackSpeed`
  — Spine 액터의 공격 클립에서 계산, 못 구하면 프리팹 길이), ON_SPELL_END ≈ 타격; 다음 휘두름·스킬 켜짐/꺼짐(모드 분리)·죽음에도 끔(루프형만, tag `castLoop`).
  첫 공격 지연: 재생 속도 = OnAttack 프레임 ÷ windup. 「첫 공격」(2026-11-17 공식 클라에서 확인): `EffectOptions.isFirstAttack`은 능력의 `firstAttack`을
  읽고, 그 값은 `CastToTarget`에 넘어온 것 — 참은 `AttackState.OnEnter`·`CombatState.OnEnter`가 시작하는 공격뿐이고(`_NextAttackOrExit`·`OnTick`·
  공격 끝 콜백이 시작하는 다음 공격은 거짓) 유닛이 대기(IDLE)로 돌아갔다(대상 없이 `_escapeTime`이 지남·기절 같은 이상 상태) 다시 들어오면 또 참.
  모드 전환·배치는 스스로 세지 않는다. 시뮬이 같은 상태 기계로 센 값(`ai.js` `atkSpell`, 「첫 공격 begin」)을 휘두름 이벤트 여덟째 칸(1 = begin
  클립과 함께, 2 = 없이)으로 보내고 `fxgame.js beginCast`가 그것만 본다 — 전에는 렌더러가 「배치·모드 전환 뒤 그 모드의 첫 휘두름」을 따로 세어,
  대기로 돌아갔다 다시 친 공격은 지연 없이, 공격 상태 그대로 스킬로 모드만 바뀐 첫 공격은 지연을 두고 틀었다. 휘두름 없이 온 'atk'·적의 시전(`_delayIfFirstAttack`이 있는 적
  시전 이펙트는 없음)은 첫 공격이 아님. 영향: 풀 바인딩 21개(텍사스 0.5초·스카디 0.167초·엑스큐셔너 S2 0.667초 등). 재발 방지: `test/render/first-attack-fx.test.js`.
  'swing' 없이 온 'atk'(예전 서버, 알리지 않은 공격)는 예전처럼 그때 휘두름 것까지 켠다. 0.2초 간격 제한(`ATTACK_GAP_S`)·부하 3단계 생략은 그대로(휘두름 기준).
  `castOpt`가 없는 옛 `modes.json`이면 전부 타격 때(예전 동작). 바인딩 없는 이름 매핑(`_attack_start_*`)도 휘두름 때 [추정: 공식 다수가 ON_CAST_START].
  **여러 번 치는 공격**(2026-11-17, 공식 클라에서 확인 — `_DoCast`는 spell마다 `spellCnt`를 올리고 `CheckAnotherSpell`(`_additionalTimes`)이 참이면
  `_triggerDelta`를 기다려 `OnSpellStart`를 다시 부르며, 그때마다 ON_SPELL_ON이 난다; `CastEffectOptions.OnEvent`는 시작 사건마다 이펙트를 새로 만들고
  `_onlyOnce`만 두 번째부터 막는다): ON_SPELL_ON 시전·입력 대상 이펙트는 spell마다 다시 켠다(`fxgame.js spellFx`, `once`는 한 번); 쏠 때 대상에 트는 타격 이펙트(castOpt t 3 —
  `DoCastOnTargets`가 spell마다 대상마다 `OnCastOnTarget`, 아래 「쏠 때 트는 타격 이펙트」)도 ⓐ에서 대상마다 spell마다(`shotHitFx`, ⓑ는 'atk'마다 원래 켬). 시뮬이 뒤 spell을 보내는
  길은 둘 — ⓐ 같은 'atk'의 번호 붙은 타격('dmg' 여덟째 칸 1, 2 …: 프로필 `hits`·`hitsFn`, 엑시아 S2·S3 다섯 발·그라벨 두 번 등 — 모든 타격이 첫 타격과
  같은 틱, 투사체면 착탄 때), ⓑ 따로 보낸 공격('atk' 여덟째 칸 = spell 번호, `performAttack` `opts.spell`: 오올헤약 S2 아홉 발, 0.05초 간격이 틱으로 0.067초).
  spell 번호마다 시전당 한 번(대상이 여럿이어도), 그 시전이 아직 주인의 시전일 때만(다음 휘두름이 시작됐으면 안 켬). 전에는 ⓐ가 한 번만 켜졌고, ⓑ는
  0.03초 창을 넘어 새 시전으로 시작돼 루프가 끊기고 0.2초 간격 제한을 넘은 것은 휘두름(ON_CAST_START) 이펙트까지 다시 켰다. 뒤 spell이 시전 끝(`c.end`)
  뒤에 오면 끝을 그 spell까지 미룬다 [추정·엔진: 뒤 spell 다음 후딜이 클립 나머지인지 따로 기다리는지 안 읽음]. 우리 풀에서 바뀌는 바인딩: 엑시아 `S2-3`
  `angle_skill_01_start`(루프, ATTACK_FINISH까지)·`angle_attack_02_hit`(t 3)·오올헤약 S2 `heyak_skill_02_start_02`(루프, 시전 끝까지); 그라벨 `gravel_attack_01_start`는 `once`라 그대로.
  남은 차이: ⓐ는 spell 간격 없이 한 틱에(위 「타격별 명중」과 같은 시뮬 시간), ON_SPELL_END(5)·끝이 4·5인 루프는 첫 spell 기준 그대로. 재발 방지: `test/render/spell-on-fx.test.js`.
- **② 적에게 붙는 모드 버프** — 버프 이펙트의 주인 = 버프를 가진 유닛, 받는 쪽은 능력의 `_selector`(`Ability._selector`)가 정한다. 아스트젠 더 라이트체이서 S3
  `LinkEnemy`: 선택기 → 범위 선택기 `HasBuff`·`NewBuff` 모두 `_targetSide 2`, `_limitTargetNum 1`·`_maxNum 1` → `halo2_skill_03_buff_02`는 **적 1명**에. 나머지 6명
  (크루스 더 킨 글린트·라플란드 더 데카덴차·락락·미니멀리스트·울피아누스·티피)은 선택기 없음 = 본인(그대로). → `char_modes.py`의 `attachFoe` 판정에 「`_selector`의
  범위 선택기가 모두 `_targetSide 2`」를 더한다. `fxmap.js activationEffects`가 그 이펙트를 시전자 루프에서 뺀다(이름 매핑 포함). 결과: `attachFoe` =
  스펙터 디 언체인드 Stand·인디고 `_T1` 모드(전과 같음) + 아스트젠.
  (2026-12-26, 공식 클라에서 확인 — 위의 「적 1명」을 고침) 선택기의 `_maxNum` 1은 기본값일 뿐이다: `AdvancedSelector`·`GroupSelector`·`ParallelGroupSelector`·
  `SequenceGroupSelector`의 `SetData`가 `_maxTargetKey`·`_maxNumBlackboardKey`가 가리키는 블랙보드 값으로 덮어쓰고, 아스트젠의 셋은 모두 `max_target`(스킬의 잠금 수
  2)을 가리킨다. 그래서 `halo2_skill_03_buff_02`는 잠긴 적마다(버프 `halo2_s_3_link`의 `overrideEffectKey`) 잠긴 동안 붙고 놓으면 끝난다(sim.md 「아스트젠 더 라이트체이서
  S3의 잠금과 연결 피해」). 시뮬의 'link' { `ids` }가 잠금 그대로라 `fx/kitofficial.js`의 계획이 `held` 놀이로 붙인다(`fxgame.js heldPlay`: 목록에 새로 든 적에게 붙이고, 빠진
  적의 것은 버프 끝처럼 끝내고, 남은 적의 것은 그대로; 스킬 끝에 모두 끝남). 공격이 맞힌 적 하나에 붙이던 `foeFx`와 `attachFoeMax`는 지웠다.
  재발 방지: `test/render/default-mode-fx.test.js`, `test/render/fx-cast-timing.test.js`(`attachFoe`가 있는 오퍼레이터를 모두 훑음). [화면 미확인]
  (2026-10-21: 인디고 것 `indigo_buff_01_start`는 공격 대상에게 주는 버프(`_additiveActiveBuffs`)라 `attach`·`attachFoe`에서 빠짐 — 아래 「기본 모드 attach」.)
- **③ 투사체가 멈출 때 끝나는 효과** — 쏜즈 더 로드스타 `thorn2_skill_0N_token`/`_range`는 스킬이 아니라 투사체(`projectile_chr_thorn2_s1/2/3`)의 것:
  `EffectBehaviour.OnProjectileReached`가 `_effectsWhenReached`를 도착 자리에 만들고(`_setReachEffectOnProjectile` 1이면 투사체 몸에 붙어 같이 움직임 — S2),
  `_clearReachedEffectWhenStop`이면 `OnProjectileStop`에서 끈다; `ScalableAuraHitBehaviour`는 `_effectKey`(`thorn2_skill_02_range`)를
  투사체 몸 아래 범위 반지름에 맞춰 만들고 멈출 때 끈다. 우리는 `_range`를 이름 매핑 루프로 **그녀 몸에** 붙여(순간 스킬이라 꺼짐 이벤트가 없어) 전투 끝까지 남았다.
  → `char_modes.py`가 스킬 투사체의 그 효과를 `skills[i].zone = { fx, aura, onProj }`로 따로 쓰고(대상 `target`에서 뺌), `fxgame.js zoneFx`가 그 스킬 시뮬레이션의
  'zone' fx 이벤트 자리에서 틀고 지속 시간이 끝나면 끈다(`key`로 1초마다 다시 오는 S2는 그 속도로 따라 움직이고 범위는 반지름 비율로 키움 [추정: 프리팹은 처음
  반지름 크기]); 2D 원(`areaAway`)은 그 경우 안 그린다. 같은 구조: 锡人 S1·S2(`tinman_skill_0N_token_01`/`_range_01`), 号角 S1(`horn_skill_01_hit_02(_buff)`),
  波登可 S2(`podego_skill_02_range`) — 전에는 발동 틱 피해 대상에 한 번 틀었다. `thorn2_skill_01_range`의 `_overwriteHeight`(유닛 높이 + offset)는 안 함.
  (2026-12-09, 공식 클라에서 확인 — 2026-11-19의 「던진 뒤 0.5초에 끝남」을 고침) S3의 던진 유닛 `projectile_chr_thorn2_s3`(수명 0.5초 LIMITED)는 전투 틱
  15번째(0.4999995초)에 칸에 닿아 스킬 블랙보드 `projectile_delay_time`만큼 더 살고(`EnsureLifeTime`) 영역이 끝날 때 멈추므로, 그 닿음 효과
  (`thorn2_token_start`·`thorn2_skill_03_token`, `_clearReachedEffectWhenStop`)도 던진 뒤 0.5 + 영역 시간에 끝난다(`_delayToFinish` 0.5 뒤 회수; 멈춤 소리와 같은 때 —
  audio.md 「스킬·재능 투사체 소리」, 읽은 함수는 관리자 노트) — 키트 'zone'의 `life` = `SEA_TOKEN_LIFE + dur`, `zoneFx`가 `duration` 대신 씀. 영역 자체의 그림은 `projectile_chr_thorn2_s3_polygon`의 `Thorn2S3Renderer`:
  `Init`에서 `_mainEffect` `thorn2_skill_03_line`을 투사체 몸 아래 만들고(몸은 `AttachToTarget` GROUND 마운트 점 — 그녀 칸의 바닥) 모든 LineRenderer를
  `useWorldSpace` 끔·점 8개 모두 같은 자리로 켠 뒤, 영역이 닿을 때(`OnProjectileReached`, 다음 `OnTick`에 한 번 더) `_SetLineRenderer`가 점을
  `Thorn2PolygonRange.resultForEffect`(= `m_resultOrigin`: 껍질의 칸 중심, 0.325 밀기·직사각형 펴기 전 — `_OptimizeLineCollider`가 2점 미만이면 비움) − 투사체 칸으로
  두고 남는 자리는 마지막 점으로 채우며 `loop` = 점 셋 이상(`m_isLoop`; `_useEndPointAsStartPos`는 `Init`의 `loop`일 뿐 덮임), 멈출 때(`OnProjectileStop`) `FinishMe`.
  → 키트가 타격 때 'seaArea' { pts: 껍질, delay 0.5, duration: 영역 시간 }을 내고(껍질이 두 점 이상일 때만 — 한 점이면 모든 점이 같아 아무것도 안 보임),
  `fx/kitofficial.js`의 `path` 항목 → `fxgame.js pathLine`이 0.5초 뒤 그 점들(닫으면 첫 점을 끝에 더함, 높이 = 그녀의 바닥)로 `setPath`를 한 번 놓고 영역 시간 뒤 끝낸다.
  선 재질 셋은 `_ZTest` 0이라 바닥 자르기가 없다. 재발 방지: `test/render/kit-event-fx.test.js` 「引星棘刺 S3 (2026-11-19)」·`test/content/kits_alt_t5.test.js` 「引星棘刺 S3」.
- **④ SwitchableBackEffect** — `SwitchableBackEffect._UpdateFace`: 주인의 `faceToBack`이 바뀌면 이 이펙트를 멈추고 `_backEffect`를 주인에게 만들며, 앞으로
  돌아오면 반대(`common_empty` = 뒤를 볼 때 안 보임). → `fx_extract.py switch_back`이 프리팹 JSON에 `back: { effect, predict, oneShot }`(MonoScript PathID
  7599136815520768295, typetree), `--back-only`가 이미 뽑은 프리팹에 그것만 쓴다(`mount-only`와 같은 방식). `fxgame.js`(`play`·`spawn`)가 주인이 Back 모델일 때
  (`UnitView.entryBack`, 모델 전엔 위로 배치) 앞을 멈추고 숨긴 채 뒤 사본을 같은 자리·층에 틀고, 앞이 끝나면 뒤도 끈다 [추정: 멈춘 앞은 안 보임].
  추출된 번들에서 이 컴포넌트가 있는 기본 스킨 프리팹 62개(26명): 로즈몬티스 7(`_B`)·엑시아 더 뉴 커버넌트 7(`_up`)·비질 5·블레미샤인 5·마운틴 4·실버애쉬 더 레인프로스트 3·
  휴머스 3·파투스 3·위셔델 2(`_F`→`_B`)·티피 2·수르트 2·락락 2·니어 더 래디언트 나이트 2·혼 2·아르케토 2, 1개씩 비나 빅토리아·프라마닉스 더 프레리타·산크타 믹사파라토·
  리드 더 플레임 섀도우·필라에·쉐라·아스트젠 더 라이트체이서·스펙터 디 언체인드·첸 더 던스트릭·비르투오사(`cello_skill_03_buff_front_02` → `_back_02`)·에이야퍄들라 더 크비트
  아스카. 그중 5개(에이야퍄들라 S3 시작·스펙터 S2 `buff_03`·프라마닉스 S3 `buff_02`·실버애쉬 S3 전투 시작 2)는 뒤를 볼 때 `common_empty`(안 보임).
- **⑤ 투사체 시작·끝 점** — `RangedAttack._GetMountPoint` = 쏜 사람의 `GetMountPoint(_mountPointType)`(MUZZLE 210개, 특수점·GROUND 19개 — 풀 전체),
  `GetTargetLocatable` = `_projectileDestination` 0이면 대상의 hit 마운트 점. → `char_modes.py`가 모드 주 투사체의 `_mountPointType`이 MUZZLE이 아니면
  `shotFrom[모드]`(우리 풀: 로즈몬티스 S2 GROUND, 포덴코 S2 SPECIAL_0, 토가와 사키코 Default·S1 SPECIAL_3 — 사키코는 음표라 꼬리 경로 밖), `fxgame.js shotFrom`이
  그 점(`fxpoints.js mountSpawn` → `pointKey`; GROUND = 발밑)에서, 없으면 Muzzle에서 쏜다. 끝은 대상의 `points.json` `hit` 점(오퍼레이터), 표가 없는 적은 키의 0.5(근사).
- **⑥ DirectionType 4 UD_OR_LR** — 위 「이펙트 방향」 참고(0번/2번, 비면 좌우). 지금 바인딩에 그 묶음 0개라 화면 변화 없음.
- 확인: 단위 `test/render/fx-cast-timing.test.js`(추출 결과·`castTiming`/`castPhase`·`activationEffects`·UD_OR_LR·소스 고정). [실제 판 이상 없음 2026-10-28]
  `modes.json`(공유 `public/assets/local/fx/`)은 `char_modes.py` 재실행으로 다시 씀; 프리팹의 `back`은 `fx_extract.py --game <클라> --back-only` 실행 전에는 없어 ④는 그 뒤에 보인다.
- **2026-10-10에 마저 한 것**(같은 조사의 다른 점, 관리자 결정 (2026-10-10)):
  - FollowMountPoint 회전을 매 프레임 따르기 — 위 「이펙트 방향」.
  - 재생 속도: 클라 `HitEffectOptions.OnCastOnTarget`은 타격 이펙트를 `CreateEffect(…, 1.0)`로 만든다 — 공속과 상관없이 1.0배. 시전 이펙트(`CastEffectOptions`)만
    능력 재생 속도로 → `fxgame.js` `play`/`spawn`의 `speed`(살아 있는 항목 `l.speed`, 프레임마다 `dt × 게임 속도 × speed`): 시전 이펙트 = 그 공격의 `castSpan` 재생 속도
    (OnAttack 프레임 ÷ windup), 타격·그 밖 = 1.0(전과 같음). 2026-10-11부터 프리팹의 `_usePlaybackSpeed`·`_limitedPlaybackSpeed`를 따른다(아래 「좌우 거울·재생 속도·루트 지연」).
  - 언더플로우 S2 `udflow_skill_02_hit_01`의 `_useOwnerToTargetDirection`: `char_modes.py`가 `hitAim`(그 항목이 켜진 타격 이펙트 이름)을 쓰고, `fxgame.js`가 그 이펙트를
    공격자 → 대상 선으로 돌린다(`rotation_z` 축이 있으면 그 각도, 없으면 그 선의 좌우로 거울. 2026-10-11 공식 클라 확인: 공식은 `ParticleEffect.FaceTo`가 프리팹의 `_rotateType`대로 돌린다 — `udflow_skill_02_hit_01`은 1(FLIP_TWO_SIDE)이라 대상 쪽 x 부호로 뒤집기만 하고 각도로 돌리지 않음 → 2026-10-11 관리자 결정으로 공식대로: 방향 = 대상 − 공격자, 뒤집기만(아래 「좌우 거울·재생 속도·루트 지연」)). **`modes.json` 재생성이 필요**
    (`char_modes.py`; 공유 파일이라 이 작업에서 다시 쓰지 않음) — 그 전에는 예전처럼 공격자의 좌우.
  - `_spawnLocation` 2 HIT_POINT·4 HEAD_POINT: `Effect._InitLocationFromEntity`가 엔티티의 hit / head 마운트 점에 놓는다 → `fxpoints.js pointKey` 2 → `hit`, 4 → `head`
    (오퍼 `points.json`, 적 `enemy-modes.json points`), 표가 없는 유닛은 예전 높이(키의 0.5 / 1.1).
  - 쏜즈 더 로드스타 S1 `thorn2_skill_01_range`의 `_overwriteHeight`(풀에서 유일, offset 0.0 — 원시 필드 #18·#19, `fx_extract.py overwrite_height`): 프리팹 `height`,
    `fxgame.js overHeight`가 높이 = 그 유닛의 바닥(점이면 그 칸의 높이) + offset [추정: 엔티티 = 착지한 S1 투사체, 그 칸 위]. `_spawnLocation` 7이 0에 놓은 것을 높은 칸이면
    그 칸 위로 올린다. **`fx_extract.py --game <클라> --bundle thorn2 --height-only` 실행 전에는 `height`가 없어** 화면 변화 없음.
  - `_delayToFinish`(2026-10-11, 원시 float #5 — ParticleEffect 필드 순서 #4 `_delayToPlay`·#5 `_delayToFinish`·#6 `_maxLifetime`, `fx_extract.py delay_to_finish`):
    0보다 크면 프리팹 `finish`. `Effect.FinishMe`가 끝내는 이펙트를 그만큼 뒤에 회수한다(`ParticleEffect.get_delayToRecycle`).
    지금 쓰는 곳은 상태 이펙트 끝(`ui.md` ⑤ 「끝내는 시점」, `fxgame.js statusOff`). **`fx_extract.py --game <클라> --finish-only` 실행 전에는 `finish`가 없어**
    예전처럼 바로 제거. 연결선 이펙트(`stepLines`)의 0.5초는 그대로 상수.

### 쏠 때 트는 타격 이펙트 — 투사체 쏘는 능력 옆 발생기의 `_hitEffects` (2026-10-31, 관리자 제보 「이격 블레이즈 S3가 발사된 후 목표 적이 죽으면 타격 이펙트가 안 나옴」)

- **증상**: 블레이즈 디 이그나이팅 스파크(烛煌) S3의 떨어지는 불길(`blaze2_skill_03_hit`·`_02`)이 볼트가 닿을 때(0.3초 뒤) 주 대상에만 나와, 그 사이 대상이
  죽으면 안 나왔다.
- **공식**(공식 클라에서 확인, 관리자 승인 큰 확인): 원거리 공격은 쏠 때 대상마다 시전한다 — `RangedAttack.OnCastOnTarget`이 기반 `AbilityStandard.OnCastOnTarget`을
  부른 뒤 투사체를 만들고, 그것이 능력의 행동마다 `OnCastOnTarget` → `UberEffectEmitter.OnCastOnTarget`이 효과 옵션마다 → `HitEffectOptions.OnCastOnTarget`이
  타격 이펙트를 대상에 만든다. 그래서 **투사체를 쏘는 능력과 같은 GameObject의 발생기 `_hitEffects`는 쏘는 순간 그 공격의 대상들에** 생긴다(확산으로 맞은 적은
  시전 대상이 아니라 없음 — 「주 대상만」의 실제 이유). 투사체 자기 `_effectsWhenHit`·`_effectsWhenReached`는 그대로 명중·닿음 때.
- 클라 전수(charpack 모든 모드): 그런 능력은 넷 — 烛煌 S3, 레코드키퍼(录武官, 메딕) 기본 치료 `reckpr_attack_hit`, 엑시아(能天使) S2·S3 `angle_attack_02_hit`(루프,
  시전 끝까지), 그리고 우리 풀 밖의 예비 오퍼레이터 캐스터(`char_604_ccast`). 烛煌 기본 공격처럼 타격 이펙트가 투사체 쪽인 것은 해당 없음.
- **고친 것**: `char_modes.py`가 그 이름에 `castOpt` `{ s: 4, e, o, t: 3 }`을 달고, `fxgame.js shotHitFx`가 'atk'(쏨) 때 그 대상에 틀며, `attackHit`('dmg')는 그것을
  빼고 (그것뿐이면 이름 대응 대체도 안 틂). 대상이 그 뒤 죽어도 이펙트는 이미 났다. 테스트 `test/render/shot-hit-fx.test.js`, `fx-round2.test.js`.
  [화면 미확인: 실제 판에서 烛煌 S3 불길이 쏠 때 떨어지기 시작하는지, 레코드키퍼 치료·엑시아 연사의 타격 시점]

### 포트리스 포탄의 폭발은 떨어진 자리에 — 대상이 날아가는 도중에 죽어도 (2026-11-01, 관리자 제보 「애쉬락·혼 같은 포트리스 디펜더의 투사체도 날아가는 도중에 적이 죽으면 사라진다」)

- **증상**: 애쉬락(灰毫)·혼(号角)의 포탄이 날아가는 사이 대상이 죽으면, 포탄 꼬리만 끝나고 폭발이 없어 공중에서 사라진 것처럼 보였다. sim은 맞았다 — 확산 공격의
  투사체는 대상이 죽어도 마지막 자리로 떨어져 그 둘레 적을 친다(`ai.js` `hitDead`). 렌더가 폭발을 주 대상의 'dmg'에만(`attackHit`) 틀었다.
- **공식**(투사체 프리팹 원본 값 + 공식 클라에서 확인): 포트리스 투사체 다섯(`projectile_chr_ashlok`·`_s2`, `projectile_chr_horn`·`_s2`·`_s3`, ParacurveMovement)은
  폭발(`ashlok_attack_01_hit`·`ashlok_skill_02_hit`·`horn_attack_01_hit_02`·`horn_skill_02_hit_02`·`horn_skill_03_hit_02`)을 `_effectsWhenReached`에만 갖고
  `_effectsWhenHit`은 비어 있다(`_forceReachTargetGround` 1). 닿음 이펙트는 투사체가 닿은 자리에서 대상 생사와 무관하게 난다(`EffectBehaviour.OnProjectileReached`;
  명중 이펙트 `EffectBehaviour.OnHitTarget`만 살아 있는 대상에). 다른 확산 투사체는 다르다 — 그레이(格雷伊) `projectile_greyy`는 `_effectsWhenHit`뿐이라 공식도
  죽은 대상에는 안 튼다. 그래서 포트리스 분과(`subProfessionId` `fortress`)에만 적용(2026-11-16부터 분과가 아니라 투사체 자료 `ground` — 아래 「어느 투사체가 그런가」).
- **고친 것**: `fxgame.js reachFx` — 포트리스의 원거리 샷('atk' 종류가 `none`이 아님: 저지 중 근접은 해당 없음)은 sim 비행 시간(거리 ÷ `shot` 속도) 뒤, 대상이 그새
  죽었고 그 대상에 아직 타격이 안 났으면 모드의 원거리 타격 목록을 대상이 있던 지면 자리에 튼다. 살아 있는 대상은 전처럼 'dmg' 때 그 대상에. 테스트
  `test/render/fortress-reach-fx.test.js`(고치기 전 렌더면 도중 사망 두 건 실패 확인). fx 골든은 그대로.
  [화면 미확인: 실제 판에서 대상이 도중에 죽은 포탄이 그 자리에서 터지는지]
- **터지는 자리**(2026-11-16, 공식 클라에서 확인 — `EffectBehaviour.Init`·`OnProjectileReached`, `Projectile.UpdateTargetGroundPosZ`,
  `Effect.Play`·`_InitLocation`): 포탄 자체는 지면이 아니라 대상의 명중 마운트 점으로 난다(`BasicMovement.OnInit`의 대상 위치, 위 「오퍼레이터 포물선
  투사체」 가까운 적; 우리 `shotTo` = 꼬리 끝). `_forceReachTargetGround` 1은 닿음 이펙트만 바꾼다 — 포탄이 닿은 판 위 x·y에, 높이는 대상 엔티티의 땅
  높이(쏠 때 `m_targetGroundPosZ`)인 고정 위치로 만들고, 다섯 폭발의 `_spawnLocation` 5 GROUND_CENTER는 그 x·y 밑 칸 높이를 쓴다. 명중점은 모델 면 위라
  뿌리보다 (그려진 높이)·cos 30° 뒤 줄에 있어(`fxpoints.js onModelPlane`), 폭발도 발밑이 아니라 그만큼 뒤 땅에 선다(점 표 없는 적: 그려진 키의 절반
  → 약 0.5칸 뒤). 우리는 살아 있는 대상이면 대상 발밑(GROUND_CENTER를 대상에), 죽은 대상이면 그 뿌리 자리에 틀었다 → `fxgame.js shellLand`(꼬리 끝의 x·y,
  대상이 선 높이)로 둘 다. 대상을 따라가지도 않는다(고정 위치). [화면 미확인: 혼·애쉬락 폭발이 적 발밑보다 조금 뒤(위)에]
- **어느 투사체가 그런가는 투사체 자료로**(2026-11-16, 프리팹 원본 값 + 위 공식 클라 확인): 포트리스만이 아니다 — EN `[uc]projectiles.ab`에서
  EffectBehaviour의 `_forceReachTargetGround` 또는 `_followTargetGround`가 1인 투사체가 71개(포트리스 다섯과 `_logic`·혼 S2 `_full*` 말고도 그레이 더
  라이트닝베어러·치우바이·리드 더 플레임 섀도우·위셔델, `projectile_chr_palico*`·`projectile_chr_firwhl*`, 적·장치). 렌더는 포트리스 분과(`subProfessionId` `fortress`)로 갈랐었다 →
  `enemy_projectiles.py reach_ground`(op_projectiles.py가 같이 씀)·`enemy_bindings.py`가 그 플래그가 켜진 EffectBehaviour의 `_effectsWhenReached` 이름을
  `ground`로 읽고(플래그가 없는 EffectBehaviour면 멈춤; `_effectsWhenHit`이 없는 HarpoonRenderer 따위는 건너뜀), data/chess.json·enemies.json `shot`·`proj`와
  적 바인딩 투사체(`enemy-modes.json` `proj.ground`)에 실린다. 지금 판에 실리는 것: 애쉬락 Default·S2, 혼 Default·S2·S3, 그레이 더 라이트닝베어러 S2
  `greyy2_skill_02_range`(규정 시즌), 적 '펑취안'·'치훙' `projectile_enemy_sfhu`, '고정밀 런디니움 방위군 자주포' `projectile_enemy_stmgun_s`, '살카즈 왕정군
  정예 캐스터' `projectile_enemy_dwlock_charge`. 위셔델·그레이 더 라이트닝베어러 일반 공격은 플래그는 1이나 닿음 이펙트가 비어 있어 없음.
  렌더: `fxgame.js shellGround`(= `fx/projectiles.js shotGroundOf`, 'atk' 때 그 샷의 `ground`를 공격 기록에)로 — `attackHit`은 타격 이름 가운데 `ground`인
  것만 `shellLand`에, 나머지(`_effectsWhenHit`)는 대상에; `reachFx`(대상이 날아가는 도중 죽음)는 `ground`인 것만. 적은 `ehitFx`가 나는 투사체(`move`가
  있음)의 `ground` 이름을 `shellLand`에 — AttachToTarget인 자주포·정예 캐스터 것은 `_attachToMountPoint` 0이라 대상 자리 그대로(대상에). 그레이 더
  라이트닝베어러 S2의 장판(2026-11-16, 공식 클라에서 확인 — `RangedAttack.GetTargetLocatable`, `BasicMovement.OnInit`·`GetTraceTargetMapPosition`; 프리팹 원본
  값): `skchr_greyy2_2`의 능력이 `_projectileDestination` 0으로 `projectile_chr_greyy2_s2`를 대상의 명중 마운트 점에 쏘고, 그 TRACE_TARGET_WITH_SPEED
  이동(`_moveType` 1)은 닿을 때까지 그 점(`m_targetMountPoint`)을 따라간다. `_forceReachTargetGround`·`_followTargetGround`가 1이라 장판
  `greyy2_skill_02_range`(`_spawnLocation` 5)는 공 끝의 x·y 밑, 대상이 선 땅에 선다(`_followTargetGround`라 땅 높이도 닿을 때의 것). 우리는 키트의
  'zone'이 대상이 아니라 친 순간의 대상 뿌리 자리를 보내서 `zoneFx`가 공을 그 땅 점 {x, y, 0}으로 날리고 장판도 거기 두었다 → `fxgame.js
  groundZoneTarget`: 스킬 샷의 `ground`가 장판 이름을 가지면 그 자리 1칸 안 가장 가까운 지상 적을 대상으로, `skillShotOut`이 그 적을 따라 날고
  닿을 때 `shellLand(대상)`에 장판. 그 자리에 적이 없으면 전처럼 시뮬레이션 자리. 재발 방지: `test/render/greyy2-orb-fx.test.js`.
  [화면 미확인: 그레이 더 라이트닝베어러 S2 공이 적 몸으로 날아가고 장판이 적 발밑보다 조금 뒤에] 적의 대상이 날아가는 도중 죽은 경우는 이 줄 밖(전과 같음).
  재발 방지: 원인 제거 — 추출기가 `ground`를 읽고 렌더가 그것만 봄; `test/render/fortress-reach-fx.test.js` 「the blast stands behind the feet」·
  `test/render/shell-ground-fx.test.js`(분과가 아니라 자료, 적 '펑취안'). [화면 미확인: '펑취안' 포탄 폭발이 오퍼레이터 발밑보다 조금 뒤에]
- 같은 날 확인: 혼 S1의 'zone'(조명탄)과 S2 과부하의 확산 마법 피해는 주 대상이 날아가는 도중에 죽어도 난다 — S1은 키트 `attack.onHit`이 대상 없이도
  떨어진 자리로 불려 'zone'을 보내고(`ai.js resolveHit`), S2 과부하는 맞은 적마다(`onEachHit`) 확산 피해자에게 난다(공식 `_conditionalActions`도 맞은
  적마다). 렌더는 'zone'·그 순간대로 튼다. (2026-11-16: S2 과부하의 닿음 이펙트는 맞은 적마다가 아니다 → 아래 「혼 S2 과부하의 닿음 이펙트」)
- **혼 S1 조명탄의 자리**(2026-11-16, 공식 클라에서 확인 — `EffectBehaviour.OnProjectileReached`, `Effect.Play`·`_PlayInternal`·`_InitLocation`,
  `Effect`·`ParticleEffect`·`MapEffect.OnBeforePlay`; 프리팹 원본 값): 스킬 프리팹 `skchr_horn_1`의 `RangedAttackGroup`이 포탄 `projectile_chr_horn_s1`(꼬리)
  옆에 `RangedAttack_Light`로 조명탄 `projectile_chr_horn_s1_light`를 같은 대상에 쏜다 — 같은 ParacurveMovement(속도 5, 올림 0.7)라 같은 명중 마운트
  점에 닿는다. 조명탄은 `_forceReachTargetGround`·`_followTargetGround`·`_useTraceTargetWhenReach`·`_setReachEffectOnProjectile`이 모두 0이라 닿음
  이펙트(`horn_skill_01_hit_02`·`_buff`)를 투사체 자신에 만들고(`Effect.Play`가 그 `mapPositionV3`를 위치로), 두 프리팹은 `_spawnLocation` 0 NONE·
  `_overwriteHeight` 0이라 그 자리에 남는다(`_InitLocation`은 5·7·12 갈래뿐, NONE은 안 바꿈; 루트가 `ParticleEffect`라 `MapEffect._forceZeroHeight`의
  땅 내림도 없음). 그래서 조명탄은 **포탄 끝(꼬리 끝, 대상 몸의 명중점) 공중**에 선다. 우리는 시뮬레이션의 떨어진 자리(대상 뿌리) 땅 {x, y, 0}에
  틀었다 → `fxgame.js zoneFx`가 공격이 가져간 스킬 샷(`takeShot`)의 대상(`_fxShotAim`, 3초 안·그 자리 1칸 안)이 있으면 `shotTo(대상)`에, 자르는 바닥
  (`spawn` `floor`)은 대상이 선 높이로. 대상이 날아가는 도중에 죽어도 마지막 자리의 명중점. 공격이 가져가지 않은 장판(쏜즈 더 로드스타·틴맨·포덴코)은 그대로.
  재발 방지: `test/render/horn-flare-fx.test.js`. [화면 미확인: 조명탄 빛이 적 몸 높이에]
- **혼 S2 과부하의 닿음 이펙트**(2026-11-16, 공식 클라에서 확인 — `Projectile.ActionController.OnProjectileReached`·`_RunActions`,
  `Nodes.CreateEffect.Execute`, `Projectile.Event`; charpack 원본 값): 과부하 중 쏘는 탄은 따로 없다 — 평소 공격 `Modes/S2/Body/Attack`의 `RangedAttack`이
  `projectile_chr_horn_s2`, `BlockedRangedAttack`·`SelfRangedAttack`이 `projectile_chr_horn_s2_melee`를 그대로 쏘고(`_full`·`_full_02~05`·
  `_melee_02~05`는 수동 조기 종료 `Full Burst`의 탄, 위 「투사체 정지 이펙트·스킬 투사체 명중」), 과부하는 세 능력의 `_conditionalActions` 두 줄이다
  (검사기 `OverloadValidator` = 포탄이 만들어질 때 주인이 `horn_s_2[overload_mark]`를 가짐). 0 ON_HIT_OBJECT는 맞은 것마다 마법 확산 피해,
  1 ON_REACHED_TARGET는 `CreateEffect` `horn_skill_02_hit_02_02`(TARGET) — `OnProjectileReached`가 이벤트 1을 투사체의 추적 대상(`traceTarget`)으로
  돌리므로 **포탄 하나에 한 번, 쏜 대상에**(`_spawnLocation` 5: 그 대상 엔티티 자리) 난다. `_02_0N` 단계 이펙트(`hit_02_02_02~05`·`trail_02_02~05`)는
  `Full Burst` 탄의 것이라 자동 전투에는 없다. 우리는 시뮬레이션의 확산 마법 피해 순간(`'horn:s2:overload'`)마다 — 맞은 적마다 — 틀었고, 포탄이 홀로 있던
  대상을 죽이면 확산 피해가 없어 안 틀었다 → `kitofficial.js`의 'overload' 계획(S2)이 `skillFlag` 'shellReach'를 세우고, `fxgame.js`가 그동안의 공격을
  'atk' 때 표시해(`reach`) 그 대상에 맞을 때 한 번 'shellReach' 계획(`shellReachFx`)을 튼다. 시뮬레이션은 그 순간을 더 보내지 않는다(2026-11-18, 피해는 그대로).
  날아가는 도중 죽은 대상에는 안 튼다 [추정·엔진: 닿을 때 투사체의 `ObjectPtr`이 죽은 적을 아직 잡는지 — 잡으면 그 자리에 난다].
  재발 방지: `test/render/horn-overload-fx.test.js`. [화면 미확인: 과부하 포탄마다 쏜 적에 하나]

### 입력 대상·루프 타격·클립별 이펙트·배치 이펙트 — 공식 클라 확인 (2026-10-11, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
근거: 공식 클라(아래 메서드는 켜진 Lua 핫픽스 목록에 없음)와 charpack·`[uc]skills.ab`·이펙트 번들 프리팹 값. 조사 기록은 관리자 노트.
- **① 입력 대상 이펙트(`_inputTargetEffects`)** — `InputTargetEffectOptions`는 `CastEffectOptions`의 하위(켜는 때 `_startEvent`, `_oneshot`/`_endEvent`/`_onlyOnce`/
  `_delayIfFirstAttack` 그대로)이고 `CreateEffect`만 다르다: 능력의 입력 대상(주 대상 1명)에, 시전자의 방향·능력 재생 속도로; 대상이 죽었고
  `_useInputPos`면 그 자리(`CreateEffectAtMapPos`). 우리는 타격 이펙트로 묶어 'dmg' 때 맞은 대상마다 1.0배속으로 틀었다(시 `dusk_attack_01_hit_02`처럼 휘두름 동안
  대상에 붙는 루프가 타격 때 한 번). → `char_modes.py`가 모드의 `input[모드]`로 따로 쓰고(타격 `hit`에서 뺌) 시점을 `castOpt`에 `t: 1`(+ `_useInputPos`면 `p: 1`)로,
  `fxgame.js inputFx`가 시전 이펙트와 같은 시계로 주 대상에 튼다: 시작 4(타격) = 그 타격의 첫 'atk' 대상, 시작 2(휘두름) = 'swing' 여섯째 칸의 공격 대상(2026-10-31부터;
  시뮬은 2026-10-26부터 보냄), 그 칸이 없거나 방향('D'·'F')이면 그 유닛이 지난번에 친 대상이 살아 있을 때 그 대상, 없으면 타격 때. 끝 4 = 타격, 3·6 = 시전 끝. 풀 12개: 시 기본·S3(+ 스킬 묶음 S1), 모스티마, 산탈라,
  레온하르트(`_onlyOnce`), 페페 S2, 위셔델 S3(`_useInputPos` 0). 스킬 묶음(`skills[i].target`) 쪽 입력 대상(시 S1 등)은 발동 경로라 그대로.
- **② 루프형 타격 이펙트·마비** — `HitEffectOptions.OnEvent`: 루프형(`_oneshot` 0)은 `_endEvent`에 끄고, `OnCastFinish`는 루프형을 끄며 이유가
  PALSY(4)면 그 옵션이 만든 이펙트 전부(한 번형 포함)를 끈다(`CastEffectOptions.OnCastFinish` → `EffectOptions.OnCastFinish`도 같음).
  → `char_modes.py hitLoop { 이름: _endEvent }`(풀: 엑시아 `angle_attack_01_hit`·`_02_hit`, 끝 6 — 그 발생기는 `_convertCastEndToAttachFinish`라 시전 끝),
  `fxgame.js hitFx`가 그 이펙트를 시전 끝(`castSpan`)에 끄고 다음 휘두름·모드 전환·주인 사망에도 끈다(`castLoop` 표시; 이미 시전이 끝난 뒤 온 피해면 프리팹 길이).
  마비: 시뮬레이션이 적의 공격을 마비로 끊을 때 내는 fx `'palsy'` `{ id }`에서 `cutCast`가 그 시전의 이펙트를 전부 끄고(아직 로드 중인 것·첫 공격 지연 대기 포함) 시전을 닫는다.
- **③ 시전 대상 이펙트(`_castTargetEffects`)** — `CastTargetEffectOptions.PlayEffect`: 시전 대상마다·능력 재생 속도. 대상은 우리 「맞은 대상마다」와 같고
  속도만 달랐다 → `castTgt`(실버애쉬 더 레인프로스트 `svash2_attack_hit_01`)는 'dmg' 때 그 시전의 재생 속도로. 2026-10-26: 켜는 때는 `_startEvent` — ON_CAST_START인
  것(酒神 조준 표시)은 휘두름 시작에(아래 「선발 추가 酒神」 ①).
- **④ 클립별 이펙트 변형** — `UberAnimationEffectEmitter.OnCastStart`: 능력의 애니 키가 `_sourceAnimKey`면 `_replaceGroup`에서 한 묶음을 골라
  (`_CalculatePlayIndex`: `_loopType` 0 LOOP 순환, 1 RANDOM 무작위) 그 `anim`을 틀고 그 묶음의 시전·타격 옵션을 이번 시전에 쓴다. 비나 빅토리아 기본 공격
  `Attack_1`/`Attack_2`(RANDOM) → `siege2_attack_start_01`/`_02`가 우리 바인딩에 없었다. → `char_modes.py clipFx[모드] = { src, loop, groups: [{ anim, cast, hit }] }`
  (시점은 `castOpt`), `fxgame.js castGroup`이 모델이 지금 트는 공격 클립과 이름이 같은 묶음을, 없으면 `_loopType`대로 고른다(`fxmap.js clipGroup`). 묶음 이펙트는
  기본 옵션에 더한다 [추정: 왕처럼 묶음이 비어 있으면 기본 옵션만]. 클립 고르기는 Spine 쪽(2026-10-14, `render.md` 「Spine 클립 커버리지」 B): 모델이 휘두를 때마다
  `alts`에서 고르고(`spine.js _nextAlt`), 'swing' 이벤트는 뷰가 먼저 받아(`app.js processEvents`) 이펙트가 그 클립의 묶음을 쓴다.
- **⑤ 배치·쓰러짐 이펙트** — `Character.get_startEffect` = 프리팹 루트 `_startEffect`, 없으면 오퍼 `common_char_birth_01`, 토큰 `common_call_start_01`
  (`DefaultEffects.CHARACTER_BORN`/`TOKEN_BORN`); 모드의 `_overrideStartEffect`가 먼저(`GetStartEffect`); 사망은 `_deadEffect` 또는 `common_char_die_01`.
  우리는 오퍼 배치 이펙트가 없었다('birth' 이름 매핑은 부르는 곳이 없었음). → `char_modes.py`가 `start`·`startOnce`(`_onlyPlayStartEffectOnce`)·`modeStart`·`dead`를 쓰고
  (풀 18명 `start`, 울피아누스 S3 `S3_Respawn_A`/`_Restore`의 `ulpia_skill_03_bith_01`, 비질 `vigil_token_die`), `fxgame.js flushDeploys`가 'deploy'(【移动】 포함) 때
  자기 번들 → 공용 `common` 번들 순으로 찾아 틀고, `allyDeathFx`가 쓰러짐('killed') 때 사망 이펙트를 그 자리에 틀며 그때는 `render/fx.js`의 절차 사망 연기를 안 그림
  (`ownsDeath`). 퇴각·만료는 죽음인 것(`shared/protocol.js dieIsDeath`)만 틂(2026-12-10, rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). 스킬 중 재배치는 그 스킬 모드의 덮어쓰기, 없으면 이름이 `<모드>_`로 시작하는 모드의 것
  (울피아누스 S3 → `S3_Respawn_A`; 공식도 다시 태어날 때 버프 `ulpia_s3_switch_mode[born]`이 그 모드로 바꾼다). `startOnce`는 아래 「배치 이펙트의 재생 속도와 인형사의 교대 이펙트」. 토큰은 자기 프리팹 루트 `_startEffect`, 없으면 공용 것(`fxgame.js tokenBundle`, 아래 「키트 이벤트의 공식 이펙트」 소환물 배치).
  공용 프리팹 3개는 `fx_extract.py --bundle common --prefab …`로 뽑아야 보인다(그 전에는 공용 것이 필요한 오퍼는 아무것도 안 틂).
- **⑥ 적이 대상에 거는 버프 표식** — `Entity.AddBuffEffect`/`RemoveBuffEffect`: 버프 이펙트는 버프 동안 주인에게, 이름당 하나(`BuffEffectHolder.refCounter`).
  → `enemy_bindings.py`가 공격 부분에 `hitBuffLife { 이름: life }`(LIMITED `lifeTime`, IMMEDIATELY 0)를 쓰고 `fxgame.js eholdBuff`가 `life`초 유지(유지 중 다시 맞으면
  연장 — 공식도 같은 결과: 프리팹 활성 버프 `overrideType` 0(DEFAULT)·`maxStackCnt` 1이라 `_DoAddInternal`이 새 버프를 따로 넣고 이펙트는 그 이름의 마지막 버프가 끝날 때까지(`refCounter`) = 다시 맞은 때 + `life`, 2026-10-31 프리팹으로 확인), 같은 대상·같은 이름은 하나만. 수명이 표에 없는 버프(INFINITY·CUSTOM — 기절 등, 끝은 시뮬레이션이 앎)는 예전처럼 프리팹 길이로 한 번이되 이름당 하나 [차이: 공식 버프 이펙트는 그 버프가 끝날 때까지(공식 클라에서 확인) — 렌더가 그 끝을 모름].
  지금 수명이 있는 것은 `enemy_vtsk_skill_01_marker_01`(5.8초) 하나.
- **⑦ 추출기 `spawn` 인식** — `fx_extract.py`가 루트 이펙트 컴포넌트를 「#6 = −1(`_maxLifetime`) 그리고 #10 = 2.0(`_limitedPlaybackSpeed`)」로 알아봐 제한 속도가 다른
  묶인 프리팹 51개(예: 텍사스 디 오메르토사 `texas2_skill_02_start` −1)에 `spawn`이 없었고, `_subFXDelayConfigs`(#3 목록)가 비어 있지 않으면 뒤 필드가 4×n칸 밀렸다.
  → `root_effect`가 모양으로 알아본다(목록 길이 보정, `_maxLifetime` −1 또는 (0, 100), 불 값 0/1, `_rotateType` ≤ 8, `_spawnLocation` < 64 — 조사 기록의 이펙트 번들
  13,204개 판독과 6개 번들 전수 일치). `--root-only`가 이미 뽑은 프리팹의 `spawn`·`height`·`face`만 다시 쓴다.
- 확인: 단위 `test/render/fx-round2.test.js`(추출 결과·`clipGroup`/`deployEffect`·소스 고정·스텁 표로 쓰러짐 이펙트 판정). [실제 판 이상 없음 2026-10-28]

### 좌우 거울·재생 속도·루트 지연 (관리자 결정 2026-10-11 「공식대로」, 공식 클라 확인)
근거: 공식 클라 `Effect.Play`·`Effect._PlayInternal`·`ParticleEffect.FaceTo`·`FxDelay.OnEnable`·`Effect.UpdatePlaybackSpeed`과
이펙트 번들 프리팹 값(루트 ParticleEffect 직렬 필드; 이 메서드들은 켜진 Lua 핫픽스 목록에 없음). 조사 기록은 관리자 노트.
- **방향**: 이펙트는 「방향」 하나를 받아 재생된다 — 시전·대상·타격 이펙트 = 시전자의 그려진 좌우(`faceVector`, 위·아래를 볼 때도 ±x), `_useFourDirectionalFace`
  항목(`modes.json turn`) = 네 방향, `_useOwnerToTargetDirection`(`hitAim`) = 대상 − 공격자, 프리팹의 `_useBodyRotation`(`face.body`) = 그 이펙트가 붙는 유닛의 네 방향.
  그다음 프리팹 루트의 `_rotateType`(`face.rot`)이 정한다: **1 FLIP_TWO_SIDE** 방향이 왼쪽(`_leftIsDefault`면 오른쪽)이면 자식 `rotation_y`를 y축 180°·`rotation_z`를
  z축 180°(아니면 둘 다 0), **2 FOUR_DIRECTION** `rotation_z`를 `_mainDir`에서 그 방향까지 90° 단위, **3 FIXED_DIRECTION** RIGHT에서 `_mainDir`까지, **4 ANY_DIR**
  `Effect._bodyTransofrm`(`face.bodyNode` — 풀의 세 프리팹 모두 루트)의 localRotation z를 atan2(방향) − 90°로(`MapUtil.FaceTo2d`: +y가 그 방향을
  봄 — 2026-10-23 공식 클라에서 확인, 그 전엔 이름 `body` 자식을 atan2로 돌려 이름이 없는 세 프리팹은 늘 판 위쪽으로 — 아레나 확인 문제 8번 실버애쉬 더
  레인프로스트 S3 칼날이 머리 위로), **0 NONE**(그 밖의 값) 뒤집지도 돌리지도 않음. 거울(스케일 −1)은 FollowMountPoint `_followScaleSign`(스파인 좌우 반전의 부호)일 때만.
  → `render/fx/face.js faceTurn`·`fxplayer.js FxInstance`(`dir`·`body` 옵션, `applyTurn`), `fxgame.js play()`/`spawn()`이 방향을 넘긴다. 예전 예외(방향 칸 좌우 사본
  `unflip`, `right` 짝, `turn` 항목의 `aimMover`, `hitAim`의 `aimAlong`)는 이 규칙으로 흡수 — 좌우 사본 3쌍·`right` 짝 5개는 모두 rotate 0, `turn` 항목 20개 중 18개는
  rotate 2(`_mainDir` RIGHT = 예전 `aimMover`와 같은 각), 언더플로우 S2 `udflow_skill_02_hit_01`은 rotate 1(대상 쪽 x 부호로 뒤집기만). `rotation_y` 축은 추출 JSON의
  부모 회전을 곱해 보면 744개 중 741개가 전투 좌표 y(판의 행 축)라 y축 180° = 좌우 거울 + 높이 부호 반전(판 위 평면 내용은 거울과 같음).
- 범위(추출된 이펙트 2,356개 중 `face`가 있는 2,122개): rotate 0 = 1,244, 1 = 788(`rotation_y`·`rotation_z`가 없는 43개는 공식도 아무것도 안 함), 2 = 87, 4 = 3.
  풀 바인딩(`modes.json`) 1,095개 중 rotate 0이 549개 — 이것들이 **왼쪽을 볼 때 더는 거울이 아니다**(대칭이면 차이 없음). rotate 2인데 `turn`이 아닌 것은 왼쪽을 볼 때
  거울 대신 z축 180° 회전. **루트가 ParticleEffect가 아닌 이펙트**(2026-11-17 공식 클라에서 확인): `FaceTo`를 덮어쓰는 하위 클래스는 ParticleEffect뿐이고 나머지(ProjectileEffect·
  EmptyEffect·SimpleEffect·MapEffect)는 기반 `Effect.FaceTo` = `_bodyTransofrm`(비면 `Effect.Awake`가 자기 Transform)의 localRotation을
  `MapUtil.FaceTo2d`로 Euler(0, 0, atan2(방향) − 90°)로 **덮어씀** — 거울은 없고, 오른쪽을 볼 때도 −90°, 그 노드의 프리팹 회전은 남지 않는다.
  `Effect._PlayInternal`은 어느 재생 길이든 FaceTo를 부른다. 방향 없이 재생하는 길(`Effect.Play(speed)`: 투사체 본체 이펙트, `CreateEffect(키, Transform,
  …, setAsParent)`)은 `Defaults.EFFECT_DIRECTION` = 위 → 회전 0. 그래서 투사체 꼬리 루트도 자기 회전을 버린다: `Projectile._CreateMainEffect`가
  `Misc.Reset`(단위)으로 붙이고 FaceTo(위)가 단위로, 그 뒤 `ProjectileEffect.OnBeforePlay`가 `_resetMainDir`일 때만 다시 돌림(「투사체 꼬리 방향」의 `mainRot` —
  그 전엔 리셋 없는 꼬리가 루트 자기 회전을 들고 있었다: 42개, 대개 z 몇 도, `rockman_skill_01_trail`·티피 `tippi_*_trail` 셋 X ±30°). 추출: `fx_extract.py body_face`가
  그 노드를 `bodyFace`(노드 번호 — 추출된 464개 모두 루트 0: ProjectileEffect 402·EmptyEffect 59·MapEffect 2·SimpleEffect 1)로, 이미 뽑은 것은
  `--body-only`(출처 팩·클라대로, `--other-game`으로 CN도). → `fx/face.js effectTurn`(`face`가 있으면 faceTurn, 없고 `bodyFace`면 `{ any, node }`),
  `FxInstance`는 그 프리팹을 거울 없이 그 노드만 돌리고(방향도 `facing`도 안 받으면 위), `fxgame.js play()`/`spawn()`은 `face`와 같이 공식 길(옛
  `aimAlong`·`aimMover`·`aimFacing` 없음), FollowDirection(`stepFollow`)도 같은 함수. `face`도 `bodyFace`도 없는 5개(이펙트 컴포넌트가 없는 화면 이펙트
  `screen_*` 셋·경로 미리보기 커서 둘)와 옛 추출물만 예전처럼 거울. 재발 방지: `test/render/fx-face-delay.test.js`(`effectTurn`·`FxInstance` 거울 없음·
  루트 회전 덮어씀, 추출물 훑기 — 기록 없는 루트는 위 5개 목록만).
  **방향을 받지 않은 재생**(2026-11-18, 관리자 제보: 제국 아틸러리 타게티어 `enemy_1112_emppnt`의 포탄이 비스듬히 떨어짐): `spawn()`이 `facing`을 기본 1로 넘겨
  방향 없는 호출도 모두 +x를 받았고, 기반 FaceTo 루트는 −90°(z축) 돌았다 — 포탄 `enemy_emppnt_attack_01_trail`은 낙하 축이 y–z 평면에 카메라 쪽으로
  기울어 있어 그 회전이 화면 가로로 눕혔다. 이제 ① **ProjectileEffect 루트**(`mainRot` 기록이 있는 402개 — 바인딩에서는 모두 투사체 꼬리로만 쓰임)는
  부르는 쪽 방향과 상관없이 위(`Projectile._CreateMainEffect` → `Effect.Play(speed)`)로 돌고 그다음 `mainRot`(`ProjectileEffect.OnBeforePlay`,
  `roll` 포함)을 받는다 — 날아가는 꼬리는 `bodyTurn`이 같은 값을 다시 놓고, 제자리 포탄은 `FxInstance.applyTurn`만으로; ② `spawn()`은 `aim`·`dir`·`facing`
  어느 것도 받지 않으면 방향을 만들지 않는다. 유닛 위에 만드는 기반 FaceTo 루트는 그 유닛의 방향(`BattleController.CreateEffect(키, 대상, 소스)` → 대상
  `faceTo`, 버프 이펙트는 `Entity.AddBuffEffect`의 `faceVector` ±x — 2026-11-18 공식 클라에서 확인), 땅 위 한 점은 위
  (2026-11-18 공식 클라에서 확인: 기반 FaceTo 루트 62개 — EmptyEffect·SimpleEffect·MapEffect — 가운데 유닛 위가 아닌 점에 만드는 것은 모두 위로 돈다.
  테리토리야·안젤리나 더 멜로우 위시의 범위 가장자리 선은 `RangeLineEffectHandler`가 방향 없는 `BattleController.CreateEffectAtWorldPos`로,
  쉐라그 맹약 눈보라 `map_snow_*`는 `Nodes.CreateEffectAtScreenPos` → 방향 없는 `CreateEffectAtMapPos`로 — 둘 다 `Effect.Play(speed)` =
  `Defaults.EFFECT_DIRECTION`; 무대 칸 이펙트(칸 프리팹 `_effect`, 규정 초원 `mapeff_079_dikuai_01`)는 `Tile.GenerateTileEffect`가 칸 Transform에
  붙여 만들고(`CreateEffect(키, Transform, …, setAsParent)` → `Misc.Reset` → `Play(speed)`) `FOUR_WAYS[data.direction]`을 쓰는 `MapEffect.Play(MapEffectData)`는
  레벨 파일 칸의 `effects` 길인데 위수 협의 레벨 429개에 그런 칸이 없다; 규정 사르곤 모래 늪 `map_v079_dikuai01`은
  `AttachListenerToTileAbility._HoldCastedEffectOnTile`이 칸을 대상으로 `CreateEffect` → 칸의 `faceTo` = `VisualObject.get_faceTo`(Transform의 up)이고
  칸 프리팹 루트는 EN·CN 모두 회전이 없다. 방향을 넘기는 `CreateEffectAtWorldPos`·`CreateEffectAtMapPos`는 다른 이벤트 모드·`SpineEffectEmitter`·
  `CreateEffectToSurroundingTiles`에서만 쓰인다. 나머지 선 이펙트 26개(투사체 `_mainEffect`·`_harpoonEffect`, 능력 `_lineEffect`, 적의 선 —
  투사체 본체로는 `Projectile._CreateMainEffect` → 위)는 모두 월드 공간 LineRenderer뿐이라 루트 회전이 그림을 바꾸지 않는다; 그 밖은 유닛 위의 버프·타격·시전). ParticleEffect 루트(`face`)는 예전처럼 ±x.
  재발 방지: `test/render/fx-face-delay.test.js`(「a ProjectileEffect root (`mainRot`) faces up」). `rotation_y`(FLIP_TWO_SIDE)는 플레이어도 거울이 아니라 그 노드를 y축 180° 돌려서(`FxInstance.applyTurn`) 입체 메시·
  입자도 클라와 같은 회전이다(2026-11-17 대조 — 위 「거울과 같음」은 판 위 평면 내용에 대한 설명일 뿐).
- **재생 속도**: `_usePlaybackSpeed`(`face.speed` 0 = 끔)일 때만 받은 속도를 쓰고, 끄면 1.0(풀 바인딩 시전 이펙트 383개 중 75개 — 르무엔 `lemuen_attack_start_01`,
  첸 더 던스트릭 용 등). `_limitedPlaybackSpeed`(`face.limit`, 없으면 2.0; 음수 = 상한 없음)가 0 이상이면 속도 ≤ 상한 ÷ 전투 배속 → `fx/face.js playSpeed`, `play`/`spawn`의
  살아 있는 항목 `speed`. 타격 이펙트(1.0)는 2배속에서도 1.0이라 변화 없고, 공속이 빨라진 시전 이펙트가 2배속에서 ×1로 묶인다.
- **시작 지연**: 루트 FxDelay `_delayTime`(`face.fxDelay`)은 이펙트 전체를 끄고 `_delayTime ÷ 재생 속도`(게임 시간) 뒤 켠다(`UpdatePlaybackSpeed`가 속도를 넣는 것은
  `_usePlaybackSpeed`일 때뿐), `_delayToPlay`(`face.delay`, `_randomPlayDelay`면 0~그 값)는 `÷ 상한을 씌운 속도`(게임 시간) 뒤 재생 — `_usePlaybackSpeed`가 꺼진 이펙트도(2027-01-01 공식 클라에서 확인, `Effect._PlayInternal`). 중첩 서브프리팹의 FxDelay(노드 `delay`, 그
  컴포넌트의 속도는 기본 1.0이라 게임 시간 [추정: 루트 것만 속도를 받음])와 루트 `_subFXDelayConfigs`(노드 `sdelay`, ÷ 속도)는 그 가지만 늦게 켠다 — 켜질 때 파티클·클립이
  처음부터. → `FxInstance`가 지연 동안 아무것도 그리지·돌리지 않고(`wait`), 가지는 노드를 숨겼다가 켠다(`branches`, 그 가지 클립은 켜진 때부터 `off`). `done`은 지연이 남은 동안
  거짓, 지연 중에 `stop()`(시전 끝 `until`·주인 사망)이면 **보이지 않고 끝남**(클라 `FinishMe`가 이긴다). 한 번형의 기본 끝(`until`)은 프리팹 길이 + 지연(`inst.lead`).
  묶인 시전 이펙트 383개 중 233개에 루트 지연이 있다(로즈몬티스 `rosmon_attack_A_start_02` 1.5초, 페페 S3 `pepe_skill_03_start_01` 1.05, 아스카론 `ascln_*_start_*` 0.75~1.1,
  시 `dusk_attack_01_start` 0.9, 스카디 `skadi_attack_0N_start` 0.8, 텍사스 디 오메르토사 S2 `texas2_skill_02_start` 0.17 / `_start_02` 0.30). 가지 지연: 텍사스 디 오메르토사 S2
  발동 `texas2_birth_02_start` 베기 0 / 0.1 / 0.15 / 0.3초, 티티 S3 `titi_skill_03_hit_02` 0.23초 3개, 왕 `wang_birth_01`/`_02` 0.2초.
- 추출: `fx_extract.py root_face`가 `face: { rot, left?, body?, dir?, speed?, limit?, delay?, rnd?, fxDelay? }`, `prefab()`이 노드 `delay`·`sdelay`를 쓴다. 이미 뽑은 프리팹에는
  `--root-only`(`body`가 새로 생김)와 `--delay-only`(노드 지연; 노드 이름 순서가 번들과 다르면 건너뜀). 그 전에는 `body`·가지 지연이 없어 `_useBodyRotation` 이펙트는 ±x로,
  가지는 동시에 켜진다(루트 `face`는 이미 기록돼 있음).
- **되돌리기**(예전 동작: 2026-10-05~2026-10-11 「왼쪽을 볼 때 모든 이펙트를 거울」 + 위 예외, 시전 이펙트 = 능력 재생 속도 그대로, 지연 없음): `FxInstance`의 `mirror`를
  `facing`으로, `faceTurn` 호출을 null로 하면 거울만 남고(`fxgame.js play()`의 `turnOld`·`aimAlong` 분기가 예전 돌림), `playSpeed`를 받은 속도 그대로, `FxInstance` 옵션
  `delays: false`면 지연이 없다.
- 확인: 단위 `test/render/fx-face-delay.test.js`(`faceTurn`·`playSpeed`·`rootWait`, 거울/회전, 루트·가지 지연, 지연 중 끝, 텍사스 디 오메르토사 S2 0.17/0.30초 ÷ 속도, 소스 고정),
  `test/render/texas2-skill-fx.test.js`(S3 범위 시작의 루트 지연 0.5초 뒤 낙하 검). [실제 판 이상 없음 2026-10-28] — 왼쪽을 보는 비대칭 이펙트(크루스 더 킨 글린트·실버애쉬 더 레인프로스트·
  스카디·아스카론 일반 공격 시작 등 rotate 0), 지연이 긴 시전 이펙트(로즈몬티스·페페·아스카론·시).

### 위수 협의 템플릿 이펙트 (관리자 결정 2026-10-11 「넣음」, 공식 클라 확인)
- 공식: 맹약·장비·밴드 버프 템플릿(`act1autochess_*`·`act2autochess_*`)의 그래프 노드 `Nodes.CreateEffect`(유닛에)·`CreateEffectAtScreenPos`(화면 위치)가 그
  노드가 실행될 때 한 번 만든다(전용 엔진 코드 없음). 라테라노 클립 `bond_laterano_reload_01`(ON_AFTER_ATTACK), 신속 맹약·사막 나침반 `bond_charge_battle_01`(ON_SKILL_FINISH),
  에기르 맹약 `bond_aegir_eat_01`, 증원·M3 고치 갑옷·골리앗 투구·증기의 마음 `map_act1autochess_reinforce_02`, 쉐라그 맹약 `map_snow_left_2_right`(화면 위치), 시라쿠사 맹약
  `common_071_bond_siracusa_hit_01`(ON_OUTPUT_DAMAGE, 적에게).
- sim이 그 순간 상태 이벤트 `['tplfx', 대상 id | null, 프리팹 키, 출처 id | null]`을 낸다(`docs/SIM.md` 이벤트 표). → `fxgame.js tplFx`: 추출 목록에서 이름으로 찾고(대소문자 무시,
  `bond`·`map`·`common`·`buff` 번들 먼저), 대상이 있으면 그 유닛에 붙여(프리팹 `_spawnLocation`; 유닛이 쥔 것만 따라가고 대상 사망 때 끔 — 2026-12-27, 「한 번 뜨는 열한 장」; 같은 순간 사라지는 유닛 — 에기르 맹약에 먹힌
  오퍼레이터 — 은 그 자리에), 대상이 null이면 화면 가운데가 땅에 닿는 점에(2026-11-17 공식 클라에서 확인: `CreateEffectAtScreenPos`는 화면
  너비 × `_screenWidthRatio`·높이 × `_screenheightRatio`를 `Map.GetMapPosByScreenPos`로 맵 위치로 바꿔 높이 0·출처 없이 만든다; 위수 협의 템플릿에서 이
  노드는 쉐라그 맹약 하나, 0.5·0.5 — `fxgame.js fieldMiddle`이 카메라의 화면 중심을 땅으로 되돌리고, 프레임이 카메라를 주기 전엔 필드 가운데). 방향은 대상의 그려진 좌우(`efacing`) — 공식(2026-11-17
  공식 클라에서 확인)은 대상의 `faceTo`: 템플릿의 `CreateEffect` 노드는 방향 옵션(`_useSourceFaceVactor`·`_useSourceToTargetDirection`·`_useConstDirection`)이
  모두 꺼져 `BattleController.CreateEffect(키, 대상, 출처)`가 대상 `faceTo`로 틀고, 화면 위치 노드는 방향 없이 — 2026-11-17부터 `tplFx`가 오퍼레이터 대상의
  `face.to`(공격이 대상 쪽으로 돌리는 얼굴 벡터)를 방향으로 넘김(적은 `face`가 없어 그려진 좌우 그대로).
  프리팹이 안 뽑혔거나 대상이 없으면 아무것도 안 함. `render/app.js`는 그대로(모든 상태 이벤트가 이미 `fxGame.onEvent`로 온다).
- 추출: `fx_extract.py --bundle bond --bundle map --match '^(bond_|map_act1autochess_|map_act1vautochess_|map_snow_)'`(bond 8개·map 18개) +
  `--bundle common --prefab common_071_bond_siracusa_hit_01` — 그 전에는 안 보인다.
- 템플릿 노드 이펙트를 이벤트별로: `enemy_bindings.py template_info`가 버프 템플릿의 `fx`에 시작(ON_BUFF_START 0) 노드만 남기고 그 밖은 `onEvent { 이벤트 번호: [이펙트] }`
  (전에는 모든 이벤트를 `fx` 하나로 섞음 — 머드락 방패의 `common_heal_hit_01`(ON_TAKE_DAMAGE)·티티 재우기의 `titi_attack_hit_01`(ON_BUFF_TRIGGER) 같은 것). 렌더는 버프의 자기
  이펙트(`overrideEffectKey` / 템플릿 `effectKey` = `key`)만 틀고 노드 이펙트는 틀지 않았으므로 화면 변화는 없다(`enemy-modes.json` 결과 동일, 검토용
  `tools/assets/local-enemy-bindings.json`의 템플릿 72개만 바뀜). `char_modes.py`는 템플릿을 읽지 않는다(오퍼레이터 쪽은 `overrideEffectKey`만). 버프 끝·피격 같은 다른 이벤트를
  렌더에 알리는 sim 이벤트는 없어 `onEvent`는 아직 쓰지 않는다.
- 확인: `test/render/fx-face-delay.test.js`(`tplfx` 처리·번들 순서·`onEvent` 분리 소스 고정). [화면 미확인] — 쉐라그 눈바람 위치·크기, 에기르 맹약 삼킴.
- 2026-10-24 전수(연결 전수 나머지 열둘째 묶음): 모드 템플릿(EN 추출본, 참고 추출 「공식 버프 템플릿 추출」)의 이펙트 노드 30행과 `[uc]globalbuffs`의 `overrideEffectKey`를
  sim과 대조 — 위 목록은 다 나오고, 빠졌던 넷을 더함:
  - 고수 맹약 2단계 피해 나눔: `act1autochess_bond_eff_stead[other]`의 `AutoChessDamageSplit`이 나눈 몫을 받는 **구성원마다** `ApplyModifier` 뒤 `_hitEffectKey`
    `bond_shield_buff_hit`을 그 구성원에(방향 = 보호받은 유닛 → 구성원; 공식 클라에서 확인) → `tplfx` (구성원, 보호받은 유닛).
  - 카시미어 맹약 [ex] 저지 중 파동: `act2autochess_bond_eff_kazimierz[ex][damage]` AOEDamage의 `_buffs` `[ex_damage_effect]`(0.5 s, `common_071_bond_kazimierz_hit_01_new`)를
    맞은 적마다 → `tplfx`. 이 이펙트는 버프 `[ex_damage_effect]`의 것(LIMITED 0.5 s)이라 0.5 s 뒤 끝나고(Effect.FinishMe) `_delayToFinish` 0.5 s 뒤 사라짐(버프 템플릿·공식 클라에서 확인)
    — 2026-10-31부터 `fxgame.js TPL_BUFF_S`가 그 0.5 s로 끝냄(그 전엔 프리팹 길이 2.83 s 동안).
  - 소지 중 장비 이펙트(한 번이 아니라 버프 동안 — `fxstatus.js KEY_FX`, sim의 수정치 없는 표시 버프): 듀얼 모드 기계팔(장비) 전역 버프의
    `act1autochess_acarm067_buff`(INFINITY, `map_act1autochess_chaosbuff_01`, `'item:dualArm'`), 천사의 고정(장비) `act1autochess_acarm077_buff`가 炎 소지자에게 만드는
    `[attr]`(INFINITY, `trap_acarm40_buff`, `'item:cauldron'`; 둘 다 전투를 만들 때 붙어 유닛의 'spawn'에 실려 간다 — ui.md 「버프마다 제 상태 이펙트」; 얻은 수가 0이어도 — 버프 템플릿에서 확인: 炎 필터 뒤 CreateBuff에 수 조건 없음). 모드 템플릿은 바인딩 표 밖이라 `fx-bindings`
    KNOWN `untabled`.
  - 추출: `--bundle trap --prefab trap_acarm40_buff`, `--bundle common --prefab common_071_bond_kazimierz_hit_01_new`.
  - 2026-10-25 (묶음 U — 위 전수가 다른 모드 이름(`act1vautochess_*`) 줄을 모두 「이 모드에 없음」으로 뺐는데, 그중 둘은 이 시즌 활동 표 `eff_acarm040`·
    `eff_acarm052`가 붙이는 이 시즌 장비였다; 규칙 rules/sim.md 「炎国短刀·有限加速器」): 炎国短刀(장비)의 `acarm_024_buff[atk]`(INFINITY, `trap_acarm40_buff`)
    → `'item:yanDagger'`(첫 겹부터 그 배치 동안), 有限加速器(장비)의 `autochess_acarm037_buff[attack_speed]`(`trap_acgarm_buff_03`) → `'item:accel'`. 有限加速器의
    버프는 겹마다 `FinishDerivedBuff` 뒤 새로 만들어지므로 이펙트도 겹마다 끝나고(Effect.FinishMe) 다시 시작한다 — sim fx `stacks`(`buff 'item:accel'`, n = 만든
    횟수)로 이펙트 키를 바꿔(`fxstatus.js RENEWED`) 옛 것을 끄고 새로 켠다. 60겹 뒤엔 다시 만들지 않으므로 그대로. 炎国短刀의 겹(최대 10, `overrideType` DEFAULT라 겹마다 버프가 따로, 같은 이펙트)은
    이펙트 하나 — 겹마다 다시 시작하지 않음(공식 클라에서 확인: 버프 이펙트는 이름당 하나). 추출 `--bundle trap --prefab trap_acgarm_buff_03`(텍스처 10·메시 4). 확인 `status-buff-fx`·`fx-bindings`(KNOWN
    `untabled`)·`items`. [화면 미확인: 두 장비 이펙트 위치·크기, 有限加速器 다시 시작]
  - 넣지 않음(2026-10-25, 관리자 기억 「시간 초과로 팀 생명이 깎일 때도 연기는 못 봄」과 맞음): 시간 초과 전역 버프 `act1autochess_time_out_global_buff`
    (`_timeOutCameraEffect` `screen_com_poison_04` = 초록 독 연기 화면, `_audioSignalWhenReached` `ON_ACT1AUTOCHESS_ENTER_DANGER`)는 클라 번들에만
    있고 이 모드 전투에 붙이는 곳이 없다 — 이 모드 전역 버프는 활동 표의 `env_gbuff_new` 효과(`key` = 프리팹 이름, 맹약·장비·특질)로 붙는데 그 이름은
    활동 표·레벨 파일 `globalBuffs`·클라 문자열 어디에도 없다. 출혈 템플릿도 다른 모드(`act1vautochess_time_out_bleeding`)의 것이고, 시간 초과 전역
    버프를 레벨에 붙이는 것은 그 모드(`act1vautochess_*` 레벨의 `act1vautochess_time_out_global_buff`)뿐. 다른 시즌을 만들 때 그 시즌 데이터에
    이 이름이 나오면 다시 볼 것.
  - 확인: `items`·`bonds_addon`·`bonds_core`·`status-buff-fx` 시험. 시뮬 골든: 상태·`tplfx` 이벤트 수만. 이펙트 이벤트 골든: 고수·카시미어 줄만. [화면 미확인: 위 넷]

### 战场#06 沙尘暴 연출 (2026-10-18, 상반기 전장 m06 — 규칙은 `sim.md` 「战场#06(上半) 沙尘暴 · 土石结构」)
- 공식(EN 버프 템플릿 `sand_storm[ally]`·`[trap]`·`[camera_effect]`, 노드 `SwitchDirection`이 폭풍 방향으로 고름 — 참고 추출 「공식 버프 템플릿 추출」):
  - 바람 맞는 오퍼레이터·소환물: `storm[attr_to_ally]` → `map_desert_03_<바람이 오는 쪽>`(DOWN → `_up`, HIT 점, 몸 주변 모래 소용돌이)와
    `storm[attr_to_ally_mark]` → `buff_desert_01`(머리 위 아이콘). 가려지는 트리거에 둘 다 끝남. → `fxstatus.js KEY_FX['terrain:sandstorm']`, 방향은 sim 버프의
    `fxTag`(상태 이벤트 `fx`).
  - 적: `sand_storm[enemy]`가 만드는 `sand_storm[slow_down]`은 이펙트 이름이 없다 → `terrain:sandstormSlow`는 아무것도 안 그림(전에는 이름의 `slow`로 `buff_slowdown`이 나왔음).
  - 土石结构: 바람 쪽에 다른 구조물이 없는 것(sim 가림 규칙과 같음)에 `storm_ally_mark` → `map_desert_02_<방향>`(구조물 위를 넘어 바람 반대쪽 면으로 흘러내리는 모래).
    강화 상태는 피해만 막고 표시는 막지 않는다(템플릿의 피해 분기와 표시 분기가 따로). → `fxgame.js stormMarks`. 붙는 자리 SpecialPoint0(칸 가운데 바닥)의 **회전**
    (−0.5, −0.5, 0.5, 0.5)을 이펙트 루트에 준다(`MOUND_SP0_TURN`, 배율 0.01은 안 받음) — 네 방향 사본은 `static_offset` 회전만 다르고, 이 회전 아래서만 down·up이 행,
    left·right가 열 방향으로 흐른다(관리자 제보 2026-10-18: 회전 없이 위치만 쓰니 `_down`이 오른쪽→왼쪽으로 흘렀음).
  - 화면: 폭풍 장치의 `sand_storm[camera_effect]` → `screen_desert_up_to_down_empty`(`_effects` 감싸개) 안의 `screen_desert_up_to_down`(`_spawnLocation` 12 CAMERA,
    루프): 카메라 앞 1.32에 22° 기운 모래 판(`Plane001` × 8.56, 셰이더 Optimize/Dissolve AB MultiTex) + 화면 위쪽에서 내려오는 먼지 입자. → `fxgame.js setStorm`이
    카메라 자세를 매 프레임 복사(Unity 카메라 +z ↔ three −z는 이펙트 Unity 그룹의 z 거울이 맞춤), 카메라 효과가 있으면 near 0.3.
    **[ASSUMED]** 카메라의 위치·회전을 따름(부모로 붙임), 우리 카메라 시야각이 공식 40°와 다르면 카메라 기준 x·y를 tan(fov/2) ÷ tan 20°로 줄임(입자 크기는 그대로),
    어느 절반에서든 폭풍이 불면 켬.
- 폭풍 상태: sim `content/devices.js stormView` → `Battle.fieldMeta().storm` = `[{ c0, c1, dir }]`(한 사람 판은 전체, 둘이면 절반마다 맵 카드 「모래 폭풍 정지」를 반영,
  폭풍 없는 스테이지는 키 없음). `render/app.js enterBattle` → `fxGame.setStorm(storm, 활성 토석 구조물)`; `clear()`가 끝냄. 고정(`pinned`)이라 개수 상한에 안 잘림.
- Optimize/Dissolve AB MultiTex(클라 셰이더 + 변형별 파라미터 표의 이름으로 확인): 키워드 `_DISSOLVE_ONE/TWO/THREE` = 재질 `_Dissolve` 0/1/2(KeywordEnum 선언 순서; 추출 재질 넷 `screen_desert_*` 모두 `m_ValidKeywords` `_DISSOLVE_THREE`·`_Dissolve` 2 — 2026-10-31 확인),
  `_Amount`·`_BorderWidth`는 벡터(.x/.y/.z = 디졸브 텍스처 A/B/C), `_TexSpeed` = (메인 uv .xy, 디졸브 A .zw), `_TexSpeed2` = (B .xy, C .zw), 흐름 = frac(2 · _Time.y · 속도);
  `_MainTexSpeed`는 선언만 있고 어느 변형도 안 읽음. 색 = 2 · 메인 · 정점색 × `_TintColor` / `B` / `C`, 각 알파 = saturate(알파 × 자르기) — A 위에 B를 B 알파로 lerp,
  그 위에 C × C 알파를 더함(네 채널 모두). → `fxplayer.js` FRAG `uMulti`.
- 土石结构 모델: 프리팹 `pkgrps/btl_pfb_tokens_0.ab` `trap_032_mound/Graphic/Mesh/S_desert_wall/S_desert_wall_01`의 조각 9개(Unlit/Texture, 죽을 때 `Wall06`로 무너짐 —
  m06에선 안 죽음) + 강화 버프 `mound_s_1[mesh_effect]`의 `S_desert_wall_02_start_Mesh`(`s.ab`, SpecialPoint0 위치만 — 루트 위치·점의 회전·0.01 배율은 안 받음)를
  장치 모델 하나로 구움(`scene_extract.py --devices`, `DEVICE_EFFECT_MESHES`; 효과 묶음의 의존 번들은 `.cache/fx-cab-index.json`). 텍스처가 나무 틀·파란 마름모·모래 덩어리라
  얼핏 阻隔工事와 비슷하다. `official.js`는 Unity 내장 Unlit/Texture를 불투명·조명 없음·뒷면 컬링으로(특制水上平台 배도 같은 셰이더 — 전에는 셰이더를 못 찾아 조명 받는
  표준으로 그려짐). 2D 보드는 예전 모래 더미 그림 그대로.
- 강화 시작(2026-11-04, 공식 클라에서 확인): 토석 구조물 스킬 `sktok_mound`의 `_buffs` `mound_s_1[strengthened]`(템플릿 `mound_strenghthened`,
  `overrideEffectKey` `S_desert_wall_02_start`)가 강화될 때 붙어 그 이펙트를 한 번(2.5 s) 튼다. m06 구조물은 모두 「风沙掩体」 2레벨(시작 SP = 필요 SP)이라
  전투 시작에(`sim.md` 「战场#06(上半) 沙尘暴 · 土石结构」) → `render/app.js enterBattle`이 스킬 2레벨 이상인 활성 구조물을 `fxgame.js strengthenMounds`로,
  폭풍이 멈춘 판에도. 자리는 모래 표시처럼 SpecialPoint0 + 그 점의 회전(`MOUND_SP0_TURN`): 이 이펙트의 벽 메시(`S_desert_wall_02`·`_add`, 0.01)는
  자기 회전이 없어 그 회전 아래에서만 선다(계속 붙는 `mound_s_1[mesh_effect]`의 `_Mesh`는 메시 노드가 스스로 세워 장치 모델로 구움).
  [화면 미확인: 벽이 솟는 방향·크기 — 공식 녹화와 대조]
- 안 한 것: `S_desert_wall_die`(m06 구조물은 안 죽음),
  `map_desert_01_line`·방향 없는 `map_desert_02`/`_03`(템플릿이 안 씀), `screen_sandstorm_01/02`(m06 아님).
  fx_coverage는 `shader:Unlit/Texture`를 `hand`로 둔다(2026-10-20): 그 셰이더를 쓰는 효과 프리팹은 `S_desert_wall_02_start_Mesh` 하나이고 효과
  플레이어는 그것을 틀지 않는다(장치 모델로 구워 `official.js`가 그림). 플레이어에는 이 셰이더 규칙이 없어 틀면 재질에 남은 Standard의
  `_Color`(1,1,1,1)를 ×2 색으로 쓰고 텍스처 알파를 그대로 쓴다. 강화 시작 `S_desert_wall_02_start`의 메시 재질은 Dissolve 둘(Add·AB)이라 이 규칙과 무관.
- 추출: `fx_extract.py --bundle map --match '^map_desert_0[23]'` · `--bundle buff --match '^buff_desert_01$'` · `--bundle screen --match '^screen_desert_[a-z]+_to_[a-z]+$'` ·
  `--bundle s --match '^S_desert_wall'`(EN 클라) → `scene_extract.py --devices` → `node tools/build-browser-resources.mjs`(서비스 워커 목록).
- 커스텀 설정 창·브리핑의 전장 #06 미리보기(`stage/preview`, git 밖)는 구조물 모델이 바뀐 뒤 `node tools/map-previews.mjs --only act1autochess_m06`으로 다시 찍음.
- 확인: `test/render/sandstorm-fx.test.js`(구조물 표시 선정·SP0 회전 아래 네 사본의 흐름 방향·방향별 이름·MultiTex 유니폼·장치 모델), `status-buff-fx.test.js`(오퍼레이터 둘·적 없음), `fx-dry-follow.test.js`(강화 시작 — 구조물마다 한 번),
  `test/content/tokens_devices.test.js` 「沙尘暴」(상태 `fx`·`fieldMeta().storm`·카드로 꺼짐), `test/match/custom-first-half.test.js`(실제 판 경로·보스 필드 두 절반).
  화면: Windows Chrome 커스텀 단독 m06 판(3D·2D 보드) — 바람 맞는 구조물 위 모래, 오퍼레이터 머리 위 아이콘, 위쪽에 구조물이 있는 칸은 없음, 적 감속 이펙트 없음.
  [화면 미확인] 화면 모래 판의 진하기·먼지 위치, 오퍼레이터 몸 모래 소용돌이 크기 — 공식 녹화와 대조 전.

### 사용자 제보 묶음 (2026-10-10, 렌더·이펙트 담당)
- **혼(号角) 저지 중 공격에 원거리 폭발** (제보: 저지 중인 적에게 원거리 공격용 폭발 이펙트가 나오면 안 됨): 모드 바인딩이 한 모드의 근접·원거리 능력을
  하나로 합쳐(`hit` = `horn_attack_01_hit` + 투사체 `projectile_chr_horn`의 `horn_attack_01_hit_02`) 모든 공격에 둘 다 틀었다. 클라 charpack
  `char_4039_horn/Modes/Default/Body/Attack/`: MeleeAttack·BlockedMeleeAttack `_hitEffects` = `horn_attack_01_hit`만(시전 없음), RangedAttack = 시전
  `horn_attack_01_start_02` + 투사체(타격 `horn_attack_01_hit_02`); S3도 같은 나눔(근접 `horn_skill_03_start`/`_hit`, 원거리 `_start_02`/`_hit_02`);
  S2는 저지 중에도 BlockedRangedAttack(투사체 `projectile_chr_horn_s2_melee`)이라 나눔 없음. 고친 것: `char_modes.py`가 근접·원거리 능력이 둘 다 있는
  모드에 `fortress[mode] = { melee: {cast, hit}, ranged: {cast, hit} }`를 쓰고(号角·灰毫 2명, 다시 만든 `local-char-modes.json`·`modes.json`은 이 두 줄만
  늘어남), `fxgame.js boundFor`(`fxmap.js fortressEffects`)가 'swing'·'atk'의 kind(sim `ai.js`: 저지 중 'none')로 고른다 — 근접은 근접 목록만, 나눔이 있으면
  이름 규칙 대역도 없음. 테스트 `test/render/fortress-fx.test.js`. **배포 때 추출 이펙트(`modes.json`) 함께.** [실제 판 이상 없음 2026-10-28]
  - 참고(sim 담당): 공식 S2의 저지 중 BlockedRangedAttack 투사체 `projectile_chr_horn_s2_melee`는 ATTACH·즉시라 sim의 저지 중 'none'(타격 순간·폭발)과 같다
    (2026-11-03 확인, rules/sim.md 「오퍼레이터 공격 형태」).
- **위(余) S3 화염벽 배치** (제보: 불꽃이 타일 모서리에 붙어야 함 — → 보면 위의 오른쪽 모서리): 칸 가운데에 행 조각을 놓고 열 벽은 90° 돌렸었다.
  공식 클라: 스킬 버프 이펙트 `yu_skill3_range_01_source`(YuS3EffectBehaviour `_effectEachGrid`, OnPlay)가 그의 줄(맵 전체 높이/너비)의
  칸마다 가운데에 `yu_skill3_range_01_root`를 만들고, root(YuS3EffectWithEdgeBehaviour `_InitPlayersIfNot`)가 조각을 칸 가운데
  + `SharedConsts.FOUR_WAYS[방향] × _offset`(0.4)에 둔다 — 위·아래 배치는 행 조각 `yu_skill3_range_01`(HorizontalEffectPlayer.EffectNeedPlay:
  방향 0·2), 좌·우 배치는 화면 쪽 열 조각 `_r`/`_l`(VerticalEffectPlayer.IsWorldRight: 카메라 x보다 오른쪽이면 `_r`), 줄 끝(다음 칸이
  `Map.CheckTileValid` 실패 또는 `tile_empty`, IsTileInvalid)에는 끝 조각도(`_L_end`/`_R_end`, 열은 `_l|_r` + `_U_end`/`_D_end`; 2초마다 다시 봄).
  고친 것: `fxgame.js yuWallPieces`(순수 함수) + `kitFx` 'firewall'(이름은 대소문자 무시 — 추출본은 `_R`). [추정] ① `FOUR_WAYS` 순서 = Direction(UP·RIGHT·
  DOWN·LEFT, 정적 생성자 값은 안 읽음 — 이름 순서와 제보가 맞음), ② 카메라 x = 필드 가운데 열, ③ 끝 = 필드 사각형 끝(빈 칸 모름). 테스트
  `test/render/yu-wall.test.js`. [실제 판 이상 없음 2026-10-28]
  - 참고(sim 담당): 공식 투사체 차단선 `skchr_yu_3/Aura/EnemyAura`는 `_horizonOffsetFront` 0.5, `_horizonSize` 0.3(그의 칸 앞 모서리) — sim도 2026-11-03부터
    그 줄로 판정하고 'firewallBlock'을 그 줄에 낸다(rules/sim.md 「오퍼레이터 공격 형태」).
- **오래 남아야 할 이펙트가 사라지거나 안 나옴** (제보: 첸 S3 자기 버프, 위 S3 화염벽 등): `fxgame.js`가 살아 있는 이펙트를 한 목록에서 24개
  (`fxplayer.js MAX_INSTANCES`)로 자르며 가장 오래된 것을 끝냈다 — 가장 오래된 것은 거의 늘 스킬과 함께 시작한 버프 루프·벽 조각이고, 공격자 몇 명의
  타격·시전이 1초 안에 24개를 채운다(로컬 아레나처럼 유닛이 적으면 안 보이던 이유). 입자 예산(6000)은 원인 아님. 고친 것: 짧은 것(타격·시전·궤적)
  24개와 오래 가는 것(버프, 끝이 없거나 5초 넘게 남은 것: `isLasting`) 48개(`MAX_LASTING`)를 따로 세어 각자 자기 종류의 가장 오래된 것을 끝냄
  (`liveOverCap`); 플레이어 자체 상한은 둘을 넘는 안전선(`PLAYER_CAP` 80). 위 S3 벽은 칸마다 2개 + 끝 2개(보스 필드 한 줄 44개)라 48. 테스트
  `test/render/fx-live-cap.test.js`. 성능(휴대폰)은 상한 숫자로 조정 가능 — 사용자 질문으로 남김. [실제 판 이상 없음 2026-10-28]
  - **스킬 범위(장판)는 상한에서 빠짐** (사용자 실제 판 제보 2026-11-18 「패신저 S3 장판이 1~3초 만에 사라짐」): `zoneFx`(키트 fx 'zone'·'tornado'·
    'storm')의 범위 이펙트는 끝(`until`)이 4초처럼 5초 이하라 `isLasting`이 아니어서 짧은 이펙트로 세어졌고, 폭풍 번개가 0.5초마다 튀며 낸 타격
    이펙트가 24개를 넘기면 가장 먼저 생긴 장판이 `trimLive`에서 `finish` 없이 지워졌다(샌드백 7개에서 1.4~2.9초; 하나면 안 드러남; 기본·스킨 같음).
    이제 `pinned`(상시 이펙트·바닥 타일과 같은 고정)로 깔려 상한에 안 잘리고 제 `until`/`finishAt`(`zoneEnd`)에만 끝난다. 쏜즈 더 로드스타 S3
    범위 선(`pathLine`)도 같다. 패신저 S3 폭풍, 글래디아 S3 회오리, 'zone'을 쓰는 키트(틴맨, 모스티마, 그레이 더 라이트닝베어러, 쏜즈 더 로드스타,
    1티어 공용 등)가 모두 이 한 곳을 지난다. 재발 방지: `test/render/fx-live-cap.test.js`(패신저·글래디아 S3 범위가 `pinned`로 깔림).
- **자기 버프가 사라짐 — 상한 말고 다른 원인** (관리자 결정 「오래 가는 상한 48 유지」 + 재제보: 이격 리드(焰影苇草)도 같음): 스킬 활성 루프 354개(126명,
  `fxmap.js activationEffects`)를 실제 프리팹으로 FxInstance에 15초 돌려 봄(작업용 감사 스크립트). 리드 S3 `reed2_skill_03_buff_01~04`·첸 S3·위 S3 버프는
  모두 반복 입자가 있어 상한 분리(위)만으로 남는다. 따로 고친 것 두 가지(`fxplayer.js`): ① **메시** — 반복 입자 없이 메시만 있는 프리팹은 첫 프레임에
  `done`이라 바로 지워졌다(浊心斯卡蒂 S2 `skadi2_skill_02_buff`, 寒芒克洛丝 S2, 号角 S3 `_buff_02`, 耀骑士临光 S3 `_a`, 伊内丝 S2, 信仰搅拌机 S3 …;
  추출본 전체에서 클립·입자 없는 메시 프리팹 28개). Unity의 MeshRenderer는 이펙트 오브젝트가 있는 동안 그려지므로 메시가 있으면 멈출 때까지 산다
  (`holdMeshes`; 버프는 주인과 함께, 한 번짜리는 호출 쪽 `until`로 끝남). ② **반복 클립** — 클립의 Unity 반복 플래그(`m_LoopTime` → fx_extract.py `loop`,
  추출 720개 중 188개)를 무시하고 마지막 프레임에 멈췄다 → `t % len`으로 반복하고 이펙트를 끝내지 않음(`clipLoops`). 남은 13개는 공식도 한 번만 터지는
  반복 없는 입자 프리팹(`_call`, `_start`, `_range` 펄스, 아스카론 S3 `ascln_skill_03_buff_02` 등)이거나 빈 프리팹, 또는 꺼진 노드 아래 입자(님프 S3 range,
  백파이프·치우바이·비질 S3 일부 — 2026-10-08 시험 적용 「꺼진 노드 아래 입자 안 그림」(65bf7da3) 대상, 그 결정 대기). 테스트 `test/render/fx-held-effects.test.js`. [실제 판 이상 없음 2026-10-28]
- **望 바둑돌이 겹쳐 보임** (제보; sim 확인: 실제 매치 경로 m01–m04 × S1/S2/S3 × 배치 4 × 시드 4, 매 틱 두 돌이 한 칸에 없음): 돌이 跟子 칸으로
  돌아오면 sim이 같은 틱에 그 跟子를 `retreat`하는데(PRTS 铸子 备注, 2026-10-09 결정), 렌더는 跟子 뷰에 보통 죽음(쓰러짐 클립 ≥0.35초 + 페이드 0.55초)을
  틀어 돌아온 돌과 한 칸에서 겹쳤다. 클라에서 跟子는 투사체(`projectile_chr_wang_stone1/2/3`: `_mainEffect` 없음, 멈출 때 칸 이펙트를 지움
  `_clearEffectsOnTileOnStop` 1) — 쓰러짐·페이드가 없다. 고친 것: 跟子의 'die'는 다음 프레임에 뷰를 지우고 죽음
  입자도 없음(2026-12-10부터 조용한 퇴장의 공용 길, render.md 「소환물의 쓰러짐」). 날아가는 跟子와 칸 위 돌을 함께 그리는 경로는 없음(우리는 跟子 비행을 안 그림 — 공식도 `_mainEffect`가 없어 날아가는 그림이 없음).
  [그때 추정 — 아래 2026-10-17 정정] 공식 跟子의 돌 그림은 `wang_passive_01_buff`의 `qizi (1)` 노드(클립으로 움직이는 렌더러 — 추출기가 못 옮김, 아마 스프라이트)이고 우리는 대신
  돌 토큰 모델을 그린다. 테스트 `test/render/wang-follower-exit.test.js`. [실제 판 이상 없음 2026-10-28]
  2026-10-17 정정: `qizi (1)`은 내장 Quad 메시(재질 `wang_14`, 그림자 `andi`도 Quad)이고 2026-10-17 재추출로 그려진다 — 시작 이펙트 `wang_passive_01_start`의
  낙하 돌 `qizi`(0.2333초에 꺼짐)도 함께. 돌 토큰 모델과 겹쳐서 **跟子는 이펙트의 돌만 그린다**(관리자 결정 2026-10-17 — 공식: 跟子는 투사체라
  모델이 없음): 'summon' `follower`에 `fxgame.js`가 `units.js drawnByFx(stonesOn)`을 걸어, 공식 돌 이펙트가 도는 동안(품질 낮음·추출물 없음이면
  모델로 돌아감) 그 뷰는 모델·마름모·그림자를 안 그린다. 칸 이펙트 `wang_passive_01_buff`(쉬는 돌 `qizi (1)`·그림자 `andi`, 클립 반복이라 跟子가
  떠날 때까지)는 던짐이 닿을 때 — 클라 순서(`_preDelay` 뒤 착지, 그때 `_effectsToTileWhenStart`). 2026-10-31부터 시뮬이 시전 시작에 키트 fx 'wangThrow' { r, c }를
  보내 던짐 `wang_passive_01_start`가 그때 그 칸(칸 위 높이 `tileTop`)에서 시작하고, 0.25초 뒤의 'summon'(착지)에 칸 이펙트가 바로 나온다 — 그 전엔 던짐을 'summon'에서
  시작하고 칸 이펙트를 `THROW_S` 0.25초 더 늦춰 공식보다 0.25초 늦었다(rules/diy.md 「跟子 던지기 지연」).
  놓은 棋子(`token_10064_wang_stone1` 배치)는 모델 그대로. 확인: Windows Chrome 디버그 아레나(S1, 자동 棋子) — 跟子 뷰 6개 모두 모델·그림자 꺼짐,
  칸마다 돌 하나(跟子 = 이펙트 돌, 棋子 = 모델), `wang_passive_01_start` → 0.25초 뒤 `wang_passive_01_buff`. 테스트 `local-deploy-drop.test.js`·
  `wang-stone-fx.test.js`. [화면 미확인: 실제 판]
  같은 날 관리자 확인(아레나) 「재능 추가 바둑돌과 같이 그려지는 이펙트가 불일치」: 활성 휘감김(`wang_passive_01_buff_02`)·연결선(`token_wang_passive_01_line`)이
  공 높이(`STONE_BALL` 0.18)로 올라가 이펙트 돌 위에 떠 있었다. 그 올림은 놓은 棋子 모델의 공(뿌리 위 0.18)에 맞춘 것 — 跟子의 공은 칸 점의 `qizi (1)`이고,
  클라는 활성 이펙트를 그 투사체 위에 만든다(`WangStoneHitBehaviour.PlayStoneTriggeredEffect` → `CreateEffect`, 투사체 `_triggeredEffect`;
  시점은 이어지는 그 순간 — 2026-11-17 공식 클라에서 확인: 부르는 곳은 `WangStoneTriggerManager._TryTriggerStones`(새 돌)와 그 안의
  `_UpdateStoneTriggeredData`(같은 줄의 다른 돌)뿐이고 30프레임 뒤의 무장(`_DoStoneExplode`)이 아니며, 이펙트가 살아 있으면 다시 만들지 않는다 —
  우리 'wangLink' `first`와 같음, 놓은 棋子(isToken)는 이 길이 아님),
  프리팹이 휘감김을 제 높이(`line` 0.13–0.2)에 둔다. 공식도 跟子는 모델이 없다: `projectile_chr_wang_stone1/2/3`의 `Body`는 빈 노드, 렌더러 없음, 그림은
  `EffectBehaviour`(`_effectsToTileWhenStart` 칸 이펙트·`_effectOnTrigger`·`_effectsWhenHit`)와 던짐 `WangVisualStoneMarkAbility`(ProjectileToTile)의
  `_startEffect`뿐. 고친 것: 跟子(`follower`, 공식 돌 이펙트가 돌 때)의 연결선·활성 이펙트는 칸 점에(올림 없음), 놓은 棋子는 그대로 공에(연결선 끝은 2026-10-26부터 돌마다 땅 — 아래 「望 연결선」). 확인: 아레나
  2배 픽셀 잘라 보기 — 휘감김이 공을 감싸고 연결선 십자가 공 중심을 지나 공식 캡처(비공개 조사 기록 2026-10-07 「공식 바둑알 빛 위치」)와 같은 배치.
  2026-10-22: 놓은 棋子 모델이 프리팹의 FaceSwitcher 자리로 내려가(render.md 「모델 위치값·그림자」) 공이 칸 점 ±0.05칸 — 跟子의 공과 같은 높이.
  `ballAt`은 옮긴 모델 뿌리에서 `STONE_BALL` 0.18을 올리므로 놓은 棋子의 활성 이펙트·연결선 끝도 같이 내려간다(跟子 쪽은 그대로).

### 적 이펙트 바인딩 (2026-10-10, 관리자 결정 (2026-10-10))
근거: EN 클라 적 프리팹 `battle/enm_pfb_*.ab`, `[uc]projectiles.ab`, `config/buff_template_holder.ab`(버프 템플릿), 이펙트 번들 `pkgrps/btl_pfb_fx_enemy_*.ab`·
`battle/prefabs/effects/*.ab`(비공개 조사 기록 2026-10-10 「적 에셋」). 오퍼와 같은 형식: 루트 `_startEffect`/`_deadEffect`, UnitMode `_overrideStartEffect`/`_overrideDeadEffect`,
능력의 이미터(`_castEffects` + `_startEvent`/`_endEvent`/`_oneshot`, `_hitEffects`·`_inputTargetEffects`·`_castTargetEffects`, `_attachEffects`), `_projectileKey` +
`_mountPointType`, 버프 `overrideEffectKey`/템플릿 `effectKey`, 모델 점(Graphic `_muzzleTransform`·`_hitTransform`·`_headTransform`·`_specialPointN`).
- 추출: `tools/local-extract/enemy_bindings.py` → `tools/assets/local-enemy-bindings.json`(검토용, 적 249종·투사체 93개) + `public/assets/local/fx/enemy-modes.json`(렌더 표,
  git 제외) + `--extract`면 나오는 적(웨이브·보스·랜덤 편성 자리·소환, 167종)의 이펙트 프리팹 365개를 `fx_extract.py`로(번들 `pfx_enemy_N`·`common`·`lazerd` …, 목록은
  `enemy-index.json` — 오퍼 `index.json`은 그대로; `fxgame.js mergeIndex`가 합침). 이름은 대소문자 무시(적 프리팹은 `…_B_hit_01`, 번들 컨테이너는 소문자 [추정: 클라도
  소문자로 찾음]) — `enemy-modes.json $fx`(소문자 → [번들, 프리팹]). 적 점의 `at`은 SkeletonDataAsset `scale` 0.01로 나눔(다른 번들 `refs/arts/enm_art_*` — 2026-10-31 EN 적 프리팹의 Spine 렌더러 2,026개가 가리키는 것 모두 0.01, 33개는 설치본에 번들 없음), 뼈 이름은 그대로. 총구 Transform이 없는 프리팹(2026-12-16, 공식 클라에서 확인: 애니메이터의 `get_muzzleTransform`이 비면 발 `get_footTransform`)은 `muzzle` { `foot` 1, `at` [0, 0], `fo` }로 발을 적는다 — 렌더 표에도 같은 기록(235종, 검토용 기록에서 행만 옮김)이라 그 적의 MUZZLE 이펙트·탄 꼬리(`specialPoint` → `fxpoints.js pointOn`: 뼈 없는 `at` [0, 0] = 그려진 스켈레톤의 원점, Graphic 자리 포함; `fo`는 시뮬 자료용)가 발에서 시작한다. 전엔 기록이 없어 MUZZLE 이펙트는 유닛의 땅 점, 탄 꼬리는 그린 키의 발사 높이(`SHOT_HEIGHT.launch`)였다(지금 바인딩된 이펙트 중 MUZZLE 자리를 쓰는 것은 없고, 바뀌는 꼬리는 이 적들의 `mount`가 없거나 FOOT(0)·MUZZLE(2)인 탄 — `enemy_1131_sbeast`의 죽을 때 분열 탄 등). 재발 방지: `test/local-patch-fxspawn.test.js` 「a prefab without a muzzle…」(렌더 표와 검토용 기록의 발 `muzzle`이 같은지).
- 렌더 표를 바인딩 표에서 다시 쓰기(2026-12-26): `enemy_bindings.py --table`은 클라를 안 읽고 git의 바인딩 표만으로 `enemy-modes.json`을 다시 쓴다. 렌더 표는 git 밖이라 다른
  작업 폴더에서 바인딩을 고쳐 커밋하면 여기 것만 낡는다(스카이브레이크 탄산음료·스카이베일 토스트기에 `ui` 점이 없었음). 재발 방지: `test/render/enemy-cast-target-fx.test.js`(모든 적의 점을 두 표에서 견줌).
- 휘두름의 시전 시작 이펙트는 한 번(2026-12-26): `eswingFx`가 선택지(`pick`)가 없는 적에게도 `phaseIn`의 기본 목록을 한 번 더 틀어 모든 적의 ON_CAST_START 이펙트가 두 겹이었다.
  재발 방지: 원인 제거 — `phaseIn`에 기본 목록이 없다(`test/render/ac-boss-fx.test.js` 「PowerAtk」가 횟수까지 봄).
- 렌더(`fxgame.js` 「the enemies' official effects」): 모드 = 지금 클립 세트의 공격 클립이 그 모드 능력의 `_animKey`인 것(폼 전환이 바꿈), 없으면 0. sim 'swing' →
  공격의 ON_CAST_START 시전 이펙트(근접 타격 kind 'none' = `Combat` 능력, 사격 'enemy' = `Attack`), 'atk' → ON_SPELL_ON 것 + 투사체 `_mainEffect` 꼬리(마운트 점 →
  대상 hit 점, 비행 시간 = 거리 ÷ `data/enemies.json proj.speed`(폼별 `projModes`, sim이 그 속도로 날림; `proj` 없으면 sim 적 속도 10, `proj: null`·링크·즉발은 비행 없음), `_raiseHeight`면 호; 꼬리 없는 것·레이/링크형은 절차 구슬), 'dmg' →
  능력 hit 이펙트 + 투사체 `_effectsWhenHit`/`_effectsWhenReached`(≤ 2, `_useOwnerToTargetDirection`은 공격자 → 대상)와 대상에 거는 버프의 자기 이펙트(2026-10-11: 버프 동안 유지·이름당 하나 — 아래 「입력 대상·루프 타격·클립별 이펙트·배치 이펙트」 ⑥), 'spawn' → 시작 이펙트(루트 `_startEffect`만 — 아래 「모드 전환」) + 평생 붙는 자기 버프의 이펙트(`aura` — 2026-10-21부터 클라 능력 클래스로 고름, 아래 「적 상태의 버프 이펙트」; 가상적: 갑주 `enemy_acstmk_buff_1` 등)
  루프(2026-10-11 공식 클라로 확정: `AttachEffectOptions.OnEvent` — ON_ATTACHED(태어날 때·모드 전환으로 능력이 붙을 때)부터 ON_DETACHED까지, 재생 속도 1.0), 'die' → 사망 이펙트(그 자리; 아래 「사망 이펙트」), 'leak' → 루프 끝. 시전 이펙트는 능력 재생 속도, 타격은 1.0(위). 모드가 바뀌면 이전 모드의 루프 시전
  이펙트를 끈다(ON_DETACHED).
- 적 기록으로 만든 아군 (2026-10-23, 관리자 제보 「'염의 가호' 공격 이펙트가 연결 안 된 것 같다」): 炎佑(`enemy_9012_acloon`)의 이펙트 7개는 추출·표에
  있었지만 `ebindOf`가 적만 받아 아군인 炎佑는 절차 대체만 그렸다. 이제 `shared/skill-modes.js ENEMY_RECORD_MODES`(炎佑 → 모드 2: 프리팹에서 模式乙
  `Skill_2`가 `Modes/2`에 있음, PRTS "由核心盟约-炎召唤时为模式乙")에 든 아군은 공격자 쪽 경로(`efoe`: 'swing'·'atk'·타격, 모델 점, 스킬 발동의 금기둥
  끄기 `ownsSkill`)에서 적처럼 그 모드의 바인딩을 쓴다 — 휘두름 `enemy_acloon_attack_start`, 꼬리 `enemy_acloon_attack_trail`(비행 시간은 sim의 아군
  'bolt' 속도 — sim이 그 속도로 날림), 타격 `enemy_acloon_attack_hit`. 대상 쪽 판정은 실제 진영 그대로. 사망 이펙트는 아군 경로 그대로.
  祛恶之焰 (2026-10-23, 관리자 제보 「브레스 이펙트가 몸통 한가운데서 나오고 인게임과 다름」): 절차 분사(`fx/beams.js`, 몸 중심에서)를 걷고
  `Skill_2` 바인딩으로 — 링크 투사체 `projectile_enemy_acloon_line`의 `_mainEffect` `enemy_acloon_skill_loop_2_line`(LineRenderer 두 점,
  `LineEffectEmitter`: `_startEffect` `enemy_acloon_line_start`만, 두 끝은 만든 쪽이 정함 → `fx_extract.py line_emitter` = 프리팹 JSON `lineEm`)을
  炎佑의 MUZZLE(`proj.mount` 2, 뼈 `C_Muzzle`)에서 잠근 대상의 HIT 점까지 매 프레임(`startLine`, 시작 이펙트는 선 시작에), 대상에 버프 `acloon_s_2`의
  `enemy_acloon_skill_hit_range`. sim 틱(fx 'yanyouFlame', 매 게임초·시작 즉시)마다 1.2 s 더 유지, 스킬 꺼짐('skill' off)·대상 교체·사라짐에 끝
  (`ebreathFx`). [추정: 투사체 `_linkDuration` 7 s는 안 씀 — 선은 sim 잠금이 이어지는 동안] 확인: `test/render/enemy-fx-layer.test.js` 「炎佑」 둘.
  [실제 판 이상 없음 2026-10-28]
- 'dmg'의 공격자: sim의 'dmg' 튜플 6번째 = 공격자 unit id(无来源이면 null, docs/SIM.md)를 읽는다 — 공격자가 있으면 마지막 공격의 주인이 다를 때 그 공격의 타격으로 치지 않고, 그 적의 능력이
  3초 안에 쓰였으면 그 능력의 hit 이펙트를 그린다. 없으면(예전 sim) 예전처럼 대상에 대한 마지막 공격.
- 적 스킬·특수 행동: sim fx `enemySkill` { id, ability, n }(콘텐츠 스킬 시전 때 먼저)과 그 시전의 fx마다 실린 `ability`·`caster`(docs/SIM.md; `prefabKey`, 문자열 `skill`, 'skill' [id, on, prefabKey]도 받음) → 그 이름의 능력(`skills[소문자 이름]`: `Skills/<이름>`·
  하위 경로·마지막 이름) 시전 이펙트, 자기 버프/attach 이펙트('skill'이면 끌 때까지 — 끝 이벤트가 없으면 20초에 끊는 안전 상한(공식 동작 아님); 'fx'면 한 번), `target`이 있으면 투사체 꼬리
  (공식 속도, 6초 넘는 비행은 안 그림)와 `_effectsToTargetWhenStart`. 그 능력을 바인딩한 적의 'fx'면 `standInOff`와 같은 종류(blast·zone·…)의 절차 대체물을 안
  그린다(`ownsFx`), `ownsSkill`은 스킬이 바인딩된 적의 금빛 기둥을 끈다(클라엔 없음). 또 모델이 바인딩된 스킬의 클립(`_animKey`: 'Revive', 'Skill_2' …, 공격 클립 제외)을
  시작하면 그 능력을 튼다(sim이 이름을 안 실어도 렌더가 보여 주는 그 순간; 같은 능력은 1초에 한 번).
- **콘텐츠 스킬 투사체** (2026-10-10 저녁): sim fx `enemyShot` { id, from?, tgt, key, move, speed, t }(`enemies/helpers.js shoot`, docs/SIM.md —
  `kinds.js` 'none')을 `fxgame.js eshotFx`가 그린다: 투사체 `key`의 `_mainEffect` 꼬리를 쏜 적의 `_mountPointType` 점에서(연쇄·튕김처럼 다른 유닛에서
  떠나는 홉은 그 유닛의 hit 점 [추정]) 대상 hit 점까지 sim의 비행 시간 `t` 동안(PARACURVE는 `_raiseHeight` 호, TRACE·FIXED_DIRECTION·HARPOON은 직선
  [추정: HARPOON의 늘어나는 선은 꼬리로 그림]), 떠날 때 `_effectsToTargetWhenStart`, 닿을 때 `_effectsWhenHit`/`_effectsWhenReached`(한 번). 투사체
  기록은 쏜 적의 바인딩에서, 없으면 모든 적의 바인딩에서 키로 찾는다. 닿는 순간(±0.6초)의 그 적 → 그 대상 'dmg'는 능력 자신의 hit만 그린다(투사체 것은
  닿을 때 이미 — 겹침 방지). `t` 0(ATTACH·속도 없음)은 비행 없이 바로 닿음. 꼬리가 뽑혀 있으면 sim이 그 사격 직전에 내는 절차 대체 'beam'
  (`SHOT_BEAMS`: 黑云 fireWeapon, 碎铳之簧 springBullet·springCombo, 管·弦 acdumlStrike·acdummStrike, 陷落雪祀 chainBuff)은 그리지 않는다
  꼬리가 MAX_TRAILS로 밀린 사격은 대체 beam도 없이 착탄 이펙트만 그린다(알려진 한계).
  2026-10-21(이펙트 묶음 F)부터 모든 적의 이펙트가 뽑혀 있다(`--extract --all`, 아래 「적 상태의 버프 이펙트」) — 凋零骑士·陷落雪祀·杰斯顿·迷路的巨像
  스킬 탄 꼬리도 그려진다(그 전: 黑云 FireWeapon·碎铳之簧·管·弦만).
  `shoot`을 안 거치는 콘텐츠 투사체(迷路的巨像 StunAttack)는 `enemyShot`이 없어 안 그림 — sim이 `shoot`으로 바꾸면
  그대로 그려진다(가상적: 침식 사망 구름은 2026-10-31부터 `shoot` — 아래 「적 장판」). 살카즈 부패의 전차(`enemy_1272_nhtank`) 秽蚀轰击는 아래 「적 장판 — 污染秽蚀」로 그린다(오염탄
  `projectile_enemy_nhtank_polluted`엔 꼬리가 없고, 날아가는 포탄은 그 공격의 `projectile_enemy_nhtank` 원거리 꼬리).
- **적 장판 — 污染秽蚀** (2026-10-31, 실제 판 확인 2026-10-31): 살카즈 부패의 전사·리더(`enemy_1267_nhpbr`/`_2`)의 사망 장판과 살카즈 부패의 전차·최첨단(`enemy_1272_nhtank`/`_2`)
  秽蚀轰击 장판은 공식 클라에서 투사체가 남기는 이펙트다 — 전사: 특성 `PollutedDie` 버프(템플릿 `projectile_on_killed`)의 blackboard `valueStr`
  `projectile_enemy_nhpbr_polluted` → `_effectsToTargetWhenStart` `enemy_nhpbr_attack_range`, 전차: 스킬 `PollutedRangedAtk/AttackPolluted`의
  `projectile_enemy_nhtank_polluted` → `_effectsWhenReached` `enemy_nhtank_attack_range`. sim fx 'zone'이 `id`(낸 적)·`ability`(`PollutedDie` /
  `PollutedRangedAtk`)를 싣고(`content/enemies/helpers.js zone`), `fxgame.js eprojAreaFx`가 그 능력의 투사체(enemy-modes.json `skills[능력].proj`)
  start·targetStart·tileStart·reached 이펙트를 장판 자리에 장판 시간(`dur`) 동안 두고 reach 이펙트처럼 끝낸다(`zoneEnd`), 절차 장판은 안 그린다.
  하나도 안 뽑혀 있으면 절차 장판 그대로(그 능력의 시전 이펙트를 착탄 때 다시 틀지 않음). 사망 이펙트 자체는 프리팹에 고유 사망 이펙트가 없어 공식도
  공용 `common_enemy_die_01`. 2026-10-31 전에는 버프 `valueStr`이 가리키는 투사체(`otherProjectiles` 중 `_buffs.blackboard.valueStr`)가
  렌더 표에 안 실려 그 이펙트가 추출에서 빠졌다 — `enemy_bindings.py emit_part`가 이제 그 능력의 투사체로 싣는다(같이 뽑힌 것: 아래 사망 탄).
  [추정·엔진: 장판 이펙트를 sim 장판 시간 동안 둠 — 전차 투사체 `_lifeTime` 20 s, 스킬 `projectile_life_time` 10 s] 테스트:
  `test/render/enemy-pollution-fx.test.js`, `playtest6-enemies.test.js`·`enemies_bosses.test.js`(zone `id`·`ability`).
  - 사망 탄 (2026-10-31) [화면 미확인]: 다섯 적의 사망 투사체도 같은 길로 그린다 — 렌더 표 `skills.<특성>.proj`(위 추출).
    고에너지 원석충(`enemy_1021_bslime`)·빙폭 원석충(`enemy_1067_snslime`)·양배추 씨앗(`enemy_10065_ftzlc`, 불붙었을 때): 특성 `boom`
    (`projectile_bslime` / `projectile_snslime` → `_effectsToTargetWhenStart` `bslime_die_01_start` / `snslime_die_01_start`,
    `projectile_enemy_ftzlc` → `_effectsWhenReached` `enemy_ftzlc_boom_01`). 투사체는 `move` NONE·속도 0이라 죽은 자리에 머물다 수명
    (원석충 1 s, 양배추 씨앗 0.4 s) 끝에 친다(2026-11-14, sim.md 「규정 적·보스」 정예의 사망 폭발 줄): sim은 쓰러질 때 fx 'telegraph' { `dur`,
    `id`, `ability` }, 수명 끝에 'explode'(`archetypes.js deathBoom` `delay`) — 빙원 가드와 같은 길로 `eprojTelegraph`가 시작 이펙트를 그 자리에,
    `dshellBlast`가 도착 이펙트를 칠 때 튼다(절차 원 안 그림; 이전: 쓰러질 때 'explode' 하나를 `eprojAreaFx`가 한 번). 가상적: 침식(`enemy_9006_actoxi`) 특성 `1`의 독안개: sim이 `shoot`으로 쏘아(`content/enemies/dot.js`, 비행 시간·
    착탄점 그대로) `enemyShot` { key `projectile_enemy_actoxi`, `zone: 1` }이 나가고, `eshotFx`가 `_effectsWhenStart`
    `enemy_actoxi_die_2_start`(이 모드에서 투사체 start가 있는 건 이것뿐)를 죽은 적에, 꼬리 `enemy_actoxi_die_2_trail`을 PARACURVE로,
    맞음 `enemy_actoxi_die_2_hit`을 죽인 오퍼에 튼다 — `zone`인 사격은 reach 이펙트를 착탄 대상에 안 붙인다. 착탄의 fx 'zone'
    { `id`, `ability: '1'` }(구름은 여전히 출처 없는 장판 — `dmgZone`의 `by`는 이펙트 출처만)에서 `enemy_actoxi_idle`(반복)을 구름 시간 동안 둔다;
    날아온 투사체(꼬리 있음)라 장판은 reach 이펙트만, 그 사이 죽은 적의 view가 없어지면 사격이 남긴 기록(`ezoneShots`)으로 [추정·엔진:
    투사체 `stay` 10 s를 구름 시간(`1.projectile_life_time`)으로 둠; 죽인 오퍼가 없어 제자리에 떨어질 때는 구름만]. '갑주를 꿰뚫는 탄환'
    (`enemy_9016_acstmr`) 특성 `killed`(`projectile_enemy_acstmr_s1` → `_effectsWhenReached` `enemy_acstmr_explode_range`, 반복): 도착 장판 fx
    'zone'(`content/bosses.js shellZone`)이 `ability: 'killed'`를 싣고 9.95 s 둔다. 도착 순간 폭발 `enemy_acstmr_explode`(2026-10-31 저녁,
    공식 클라에서 확인): 탄환 적 프리팹에는 없고(Boom 모드는 스킬 `Boom`이 자기를 즉사시키는 `InstantKill`뿐), '가상의 적: 갑주'(`enemy_9013_acstmk`)
    스킬 `1`이 쏘는 투사체 `projectile_enemy_acstmr`의 것이다 — 그 투사체가 `_enemyKey` `enemy_9016_acstmr`(`_motionMode` 1, 비행)로 탄환 적을 태우고
    `TRACE_TARGET_WITH_SPEED` 0.45로 날아가 닿으면 `_effectsWhenReached` `enemy_acstmr_explode`. 렌더 표에는 이미 보스 `skills['1'].proj`로 실려 있어,
    sim 도착 fx 'explode'(helmShell)가 `id`(보스)·`ability: '1'`을 싣고 `eprojAreaFx`가 그 자리에 한 번 튼다(꼬리 있는 투사체라 reach 이펙트만,
    절차 폭발 안 그림). 보스가 이미 죽어 있으면 `id` 없이 → 절차 폭발 그대로. 날아가는 꼬리 `enemy_acstmr_move`(같은 날 이어서): 탄환 적은
    `BObjectFollowerEnemy`라 매 틱 그 투사체 자리를 받는다(공식 클라에서 확인, `SummonEnemyBehaviour.OnProjectileBorn`이 소환하며 투사체를 주인으로 둠) →
    발사 fx 'shell'(시전 중이라 `ability: '1'`·`caster` 보스가 붙음, `aim` = 대상 오퍼 — `tgt`가 아니어서 아래 일반 시전 경로가 따로 꼬리를 안 띄움)에서
    `fxgame.js eshellRide`가 보스 마운트 → 대상 맞는 점 선 위에 꼬리를 띄우고, `stepTrails`의 `ride`가 매 프레임 **탄환 view가 목표 칸까지 간 몫**을
    그 선의 진행도로 둔다(sim과 같은 자리); 탄환이 없어지면(도착·격추) 투사체 본체 이펙트처럼 끝낸다(`finishShot`). 고리처럼 도는 입자라 비행이 길어도
    (8칸 18 s) 꼬리 목록에 있는 동안 남는다. fx 골든은 sim 속도 수정(rules/sim.md 「刺胄之弹 도착 장판」)과 함께 boss-boss_1-solo·pair,
    hidden-boss_8-solo·pair가 움직임(`enemy_9016_acstmr spawn:ride enemy_acstmr_move` 포함). [화면 미확인: 실제 판에서 탄환 도착 폭발, 꼬리가 탄환과
    같이 가며 격추되면 끊기는지]. 전투 골든: 가상적: 침식이 죽는 roster-015·027·043, diy-001·009의
    fx 수에 `enemyShot`이 더해짐(피해·결과 그대로). 테스트: `test/render/enemy-death-shot-fx.test.js`, `test/sim/enemy-death-shot-events.test.js`,
    `boss-patterns-real.test.js`(실제 boss_1 판의 zone `ability`).
  - 직선(FIXED_DIRECTION) 사격 — 重弩突袭者 直击(`enemies/helpers.js lineShot`, docs/rules/sim.md 「FIXED_DIRECTION 투사체」): `enemyShot`에 `dir` [dx, dy]
    (보드 축: +x 오른쪽 열, +y 위 행)·`range`(타일)가 붙고 `tgt`/`t`는 예측한 첫 충돌(아무도 없으면 `tgt` null, `range` = 속도 × 수명). 꼬리는 쏜 점에서
    `dir`로 `range`만큼 `t` 동안 직진(높이는 출발 높이 그대로 [추정]); 맞음 이펙트는 착탄 시각에 미리 그리지 않고 sim의 실제 'dmg'(그 능력의 hit + 투사체
    hit, eskillHit)로.
- **萨米的意志 冰凌** (2026-10-10 저녁, sim fx `column` { x, y, c, id, key, sub, r0, dir, speed, dist, life } — 타격 때 한 번, docs/rules/sim.md
  「萨米的意志 冰凌」): `fxgame.js ecolumnFx`가 칸마다 그린다. 본 투사체 `projectile_enemy_smdeer`(`_mainEffect` 없음 — 있으면 열을 따라 그 꼬리)가 행 `r0`에서
  `dir`로 `speed`에 내려가며 k·`dist` 칸에 하위 투사체 `projectile_enemy_smdeer_2`를 k·dist/speed 초에 놓는다 → 그 칸에 하위 투사체의 `_mainEffect`·
  `_effectsWhenReached`(`enemy_smdeer_attack_01_hit`; AttachToTarget `_immediatelyReach`라 놓일 때 [추정: 닿음 이펙트가 놓이는 순간 남]). `_effectsWhenHit`은
  그 칸 아군의 'dmg' 몫(지금 하위 투사체엔 없음). 하위 투사체 기록은 `enemy_bindings.py`가 렌더 표 `proj.sub` [{ key, trail?, hit?, reached?, life }]로 싣고
  추출 대상에 넣는다. 공식 이펙트가 하나도 안 뽑혀 있으면 fx.js 절차 기둥을 칸마다 그 칸이 맞는 시각(k·dist/speed + `life`)에(`createFxLayer({ standIn })`
  — 예전: 열 하나에 기둥 하나를 바로), 품질 'low'에서도. 그린 필드(`fieldRect`) 밖 칸은 건너뛰고 시각은 그대로. `r0` 없는 예전 모양의 `column`은 fx.js 그대로.
  보스의 'swing'(kind `none`, 'atk' 없음)은 그 모드 원거리 부분의 ON_CAST_START 시전 이펙트(`enemy_smdeer_attack_01_range`·`_start`)를 그대로 튼다.
- **버프의 선 이펙트(`CreateLineEffect`)** (2026-10-10 저녁): 공식 클라 `Nodes.CreateLineEffect.Execute` — 이펙트를 `_targetType`(버프 주인)에
  만들고 그 안의 `LineEffectEmitterDynamic`에 시작 주인 = `_sourceType`(버프 출처), 끝 주인 = 대상을 넣음; `LineEffectEmitterDynamic.Update` →
  `_UpdateMountPoint`: 매 프레임 각 LineRenderer의 점 0 = 시작 주인의 `_startMountPointType` 점 + `_startPosOffset`, 점 1 = 끝 주인의
  `_endMountPointType` 점 + `_endPosOffset`(`_tweenEndPosition`이면 `_tweenDuration` 동안 시작에서 보간), `_TryUpdateEffects`가 `_startEffect`/
  `_endEffect`를 두 끝에 둠. 프리팹 값(`fx_extract.py line_dynamic` → 이펙트 JSON `lineDyn`): 가상적: 갑주 `enemy_acstmk_attack_line` = 시작 SPECIAL_0(눈),
  끝 HIT, 시작 이펙트 `enemy_acstmk_attack_start`, `_finishIfBuffNotExists` + `_buffKeyForFinish` `acstmk_line_effect`, `Effect._delayToFinish` 0.5.
  버프 `acstmk_line_effect`는 그 적의 `_activeBuffs`: 원거리 Attack = lifeTimeType LIMITED `lifeTime` 5, 근접 Combat = IMMEDIATELY(시작하자마자 끝 → 선이
  번쩍하고 0.5초에 사라짐) — `enemy_bindings.py` 버프 기록 `life`(LIMITED 초, IMMEDIATELY 0), 렌더 표 `part.line` [{ fx, life? }]. 렌더(`fxgame.js
  elineFx`/`stepLines`, `fxplayer.js FxInstance.setLine`): 그 공격이 대상을 맞히면('dmg') 선을 대상에 만들고 매 프레임 두 점을 다시 놓음; 버프 끝(마지막
  타격 + `life`) → 0.5초 더 그린 뒤 멈춤(`_delayToFinish`), 대상 사망·출처가 사라짐 → 바로 끝; `life` 없음(무한) → 프리팹 길이 — 2026-10-11 공식 클라 확인: 공식 무한은 「버프가 없어질 때까지」(`_finishIfBuffNotExists`)라 다름(작음), 남김(그 버프의 끝을 렌더가 모름). [추정: 버프는 공격의 타격 때 붙음(`_activeBuffs`
  적용 시점 코드는 안 읽음); 버프가 있을 때 다시 맞으면 연장(maxStackCnt 1); 오프셋 y는 높이로]. 炎佑 `enemy_acloon_skill_loop_1_line`(模式甲 Skill)은 우리가
  模式乙만 써서 안 나옴. 선 프리팹은 2026-10-21 전체 추출로 뽑혔다.
- **모드 전환** (2026-10-10 저녁, 공식 클라): 적에게는 UnitMode `_overrideStartEffect`가 쓰이지 않는다. 태어날 때 `Enemy.States.BornState._PlayAnimation`
이 `Enemy.get_startEffect`(루트 `_startEffect` 필드 그대로)를 만들고, 그 override를 읽는 것은 `Character.GetStartEffect`(
  오퍼·토큰)뿐(`Unit.get_currentMode` 호출처 18곳 확인). 모드 전환 `Unit.SwitchMode` → `InactiveMode` → `ActivateMode`(새 모드
  GameObject 켜고 능력 Attach) → `OnSwitchMode`(`Enemy.OnSwitchMode`: 스킬 Detach/Attach, `Unit.OnSwitchMode`: 상태 기계 재시작 +
  `BuffContainer.OnUnitSwitchMode`)에도 이펙트 생성이 없다. 그래서 렌더는 태어날 때 루트 시작 이펙트만(이전: 모드 override 우선 — 우리 표에 override를 가진
  적은 없어 화면 차이 없음), 모드 전환 때는 이전 모드 루프 시전 이펙트 끄기만. 그 순간 `audio.enemyMode?.(unitId, defId, mode, prevMode)`를 부른다(3차 계약
  1; `app.js`가 `opts.audio`를 `createFxLayer({ audio })`로 넘김; 모드 판정은 품질 'low'에서도).
- **사망 이펙트** (2026-10-10 저녁, 공식 클라): `Enemy.get_deadEffect`(`DeadState._PlayAnimation`이 조건 없이 만듦) = 지금 모드의
  `_overrideDeadEffect`, 없으면 루트 `_deadEffect`, 그것도 없으면 `common_enemy_die_01`. 렌더 표 `dead`의 기본값이 `common_enemy_die_01`(`enemy_bindings.py`,
  적 210종), 렌더도 같은 순서. 공식 사망 이펙트가 그려지면(`fxgame.js ownsDeath`) `app.js`가 fx.js의 절차 사망 퍼프를 안 그린다(`common_empty` 19종은
  아무것도 안 보임 — 공식대로). `common_enemy_die_01`은 2026-10-21 전체 추출로 뽑혀, 이제 자기 사망 이펙트가 없는 적은 모두 절차 퍼프 대신 그것.
- 위 클래스·메서드는 켜진 Lua 핫픽스(`DefinedFix.lua` en_US·zh_CN)에 없음.
- 안 한 것: 버프 노드의 다른 이펙트(방패 깨짐·끝 이펙트 — 2026-10-11 공식 클라 확인: 전용 코드는 없고 템플릿 노드 `Nodes.CreateEffect`가 그 노드의 이벤트(ON_BUFF_FINISH·ON_TAKE_DAMAGE …) 때 한 번 만든다; 2026-10-11: 추출기가 이벤트별로 나눠 기록 — 아래 「위수 협의 템플릿 이펙트」; 2026-10-21: ON_BUFF_FINISH 것은 상태가 끝날 때 한 번 — 아래 「적 상태의 버프 이펙트」, 피격(ON_TAKE_DAMAGE) 것은 아직), 炎佑 선(우리가 안 쓰는 模式甲), 소리(audio 담당). 화면 확인 없음.
- (2026-10-14, 상태 아이콘 정리 — docs/rules/ui.md ⑤ 「버프 이펙트」; 2026-10-21 하나씩 대조함 → 아래 「적 상태의 버프 이펙트」) 머리 위 상태
  아이콘이 빠지면서 적·보스의 아래 sim 버프는 바인딩이 그 버프의 이펙트를 그릴 때만 보인다: `ab:warden`(enemy_1516_jakill)·`ab:xiShield`
  (enemy_1517_xi)·`ab:wolfGuard`(enemy_1535_wlfmster)·`kitLeaderMisc`의 `ab:burnDot`·`ab:sandDef`·`ab:rockPower`, `ab:artsBarrier`, 부활·KO 무적(`reborn` `…:inv`),
  `ab:exposed`, `boss:helmGuard`(enemy_9013_acstmk)·`boss:hover`(enemy_9014/9015)·`boss:dash`(enemy_9017_achunt)·`boss:springShield`(enemy_9018~9020)·`boss:eternal`
  (enemy_9022_acdumm)·`boss:equip`(enemy_10028~10030), 굴절(EN 템플릿에 refract 버프 없음 — 적 프리팹 쪽은 안 봄). EN 템플릿에서 이펙트가 있는 적 무적: `common_invincible_01`
  (enemy_amiy·wdslm·trcerb·cstlrs·bsnake·pppdth 등 10개 버프), `_02`(mmamiy), `_03`(mirbst), 전용(fthlgj·ldevil·ubbphw·lrking·ristar …) — 이 적들이 우리 웨이브에 나오는지도 안 봄.
- **칸 묶음 전역 버프의 칸 이펙트**(2026-11-26, 공식 클라에서 확인 — `[uc]globalbuffs.ab`·버프 템플릿): 적의 버프 템플릿 노드 `CreateTileBindingGlobalBuff`가 만드는 전역 버프(`_globalBuffPrefabKey`, 전투에 키마다 하나)는 `SharedRandomTileGlobalBuff.TryAddBindingTiles`가 칸을 더할 때마다 그 칸에 `_tileEffect`를 `CreateEffect`로 띄우고, `AbstractBindingTileGlobalBuff.OnReset`(전투 끝)만 끈다. 추출 `enemy_bindings.py`가 전역 버프 프리팹을 읽어(`read_global_buffs`) 템플릿의 `tileBind` → 렌더 표 `tileBind` { 전역 버프: [이펙트] }(두 시즌 348종 중 '데몬의 칼날'(`enemy_2048_smgrd`)만: `rogue_3_blackfog[random_tile]` → `enemy_smgrd_buff_03_range`), 시뮬이 새 칸을 fx `tileBind` { `id`, `by`, `key`, `tiles` }로 알리고(`leaders.js`, 다시 들어온 화면엔 `Battle.fieldMeta` `tileBind`), `fxgame.js bindTiles`가 칸마다 하나를 그 칸 높이에 고정(`pinned`·`tiled`, 보스가 쓰러져도 남음, 레이어가 내려가도 기록은 남음). 효과가 없으면 대체 그림 없음(전에도 없었음). 재발 방지: `test/render/smgrd-fog-fx.test.js`.
- **중첩 버프 템플릿의 사건**(2026-11-26, EN·CN 버프 템플릿 자료): 템플릿 노드가 만드는 버프(`_buff` 명세의 `templateKey`, `CreateBuffById`의 `_buffKey`)는 제 사건(끝 1·틱 2·피격 10 …)을 제 때에 돈다 — '제국의 갑옷'(`enemy_10027_vtsk`) 표식이 만드는 `enemy_vtsk_skillRange`의 끝은 0.8초 뒤, 제트맨(`enemy_2004_balloon`)의 `balloon_s[trigger]`는 0.33초마다 돈다. 그래서 `enemy_bindings.py template_info`가 하위 템플릿의 사건 이펙트를 부모의 같은 번호 사건(`onEvent`)에 넣지 않고 그 버프의 키로 `subEvent` { 버프 키: { 사건: [이펙트] } }에 두며, 렌더 표에는 그 끝(1)만 그 키의 `buffEnd`로 간다(그 키가 `buffFx`에 있을 때 — 지금 두 시즌에 해당 없음, 렌더 표는 그대로). 전에는 고리 순서 때문에 하위 `onEvent`가 통째로 버려졌다. 만들지 않고 이름만 부르는 노드(`FinishBuffsById`·`AssignBuffBlackboard`·`AssignBuffBlackboardFromOthers`의 `_buffKey`, 명세의 `buffKey`가 다른 템플릿 이름인 것)의 템플릿은 거기서 만들어지지 않으므로 그 시작·사건 이펙트를 부모 사건에 세지 않고(`FinishBuffsById`가 끝낸 버프의 끝 이펙트는 그 버프 자신의 `buffEnd` — 자로 '늑대 군주'의 `enemy_wlfmster_fearcage`), 버프 키로 묶이는 것(`derived`·`given`·`tileBind`)과 투사체·`kills`만 받는다 — 전에는 '갑주를 부수는 해머'(`enemy_9015_acstmb`) `acstmb_s_1[stun_back]`의 끝(특수 기절을 끝내기만 함)이 특수 기절의 잡힌 기절 이펙트를 끝 이펙트로 읽었고, 죄악의 키메라(`enemy_1425_lrcmra`)의 `enemy_lrcmra[originum][dmg]` 틱이 이름만 부르는 폭풍 버프의 독 이펙트를 읽었다. 칸 이펙트 노드(`CreateTileEffect`)의 이펙트는 칸에 뜨므로 `tileFx`만(주인의 `fx`·사건에 안 셈). 이번 고침으로 렌더 표 `enemy-modes.json`은 안 바뀌고 검토용 `tools/assets/local-enemy-bindings.json`의 21종 템플릿만 바뀜(이펙트 golden 그대로). 재발 방지: `test/render/enemy-bindings-nested.test.js`.
- **쓰러질 때 재능 이펙트**(2026-12-16, 공식 클라에서 확인): 적이 지닌 버프 템플릿의 ON_OWNER_KILLED(Buff.Event 3)에서 `CreateEffect`가 `_targetType` BUFF_OWNER면 그 적이 쓰러질 때 제 몸에 한 번 뜬다 — 동작 목록은 차례로 돌고 실패한 노드에서 멈춘다(`ActionUtil.RunActions`). '신입 제사장 수련생'(`enemy_10156_mncrer`, 적)의 재능 `enemy_mncrer_heal_water`: `CheckAbnormalFlag`(주인이 침묵이 아니면) → `EmitProjectile` MUZZLE `projectile_enemy_mncrer_heal_water` → `CreateEffect` `enemy_mncrer_die_start`. `BattleController.CreateProjectile`이 그 투사체를 돌려주므로 `EmitProjectile.Execute`가 참 → 이펙트가 뜬다(이 근거는 탄이 태어나는지와 상관없다). 그 탄은 태어난다: 프리팹에 총구가 없으면 애니메이터가 발을 MUZZLE로 준다(sim.md 「투사체의 출발·도착 점」 「총구가 없는 프리팹은 발에서 쏜다」, 2026-12-16 판정을 뒤집음 — 전엔 시작 점이 null이라 안 태어난다고 적었다). 다른 재능 `enemy_mncrer_heal`(능력 `Talents/Boom`)의 탄 `projectile_enemy_mncrer_heal`(주 이펙트·시작·도달 이펙트 없음, `EffectBehaviour` `_effectsWhenHit` `enemy_mncrer_die_hit_1`뿐 — 공식 클라 프리팹에서 확인 2026-12-16)이 0.7초 수명이 끝날 때 원 안의 같은 편 유닛마다 맞히고, 맞힐 때마다 그 이펙트가 뜬다 — 치유량이 0인(HP가 가득한) 유닛에도. 추출 `enemy_bindings.py emit_part`가 뿌리 재능(`Talents/…`)에 제 투사체가 없으면 그 버프 템플릿의 `EmitProjectile` 투사체를 그 능력의 것으로 읽어 렌더 표 `skills.boom.proj.hit`에 싣고(모드 안 재능·일반 능력은 이미 제 공격·스킬이 묶은 탄을 다시 쏘므로 뺌 — 가상적: 지느러미 `Charge/StackPassive`, 염괴포 `TargetEffectManager`), 시뮬 키트(`special.js`)가 치유 순간의 'explode'에 `id`·`ability` 'Boom'·`hit`(맞힌 유닛 id 전부)을 싣고, 렌더 `fxgame.js eprojAreaFx`가 그 유닛마다 튼다 — 그땐 쓰러진 몸의 view가 이미 지워졌을 수 있어 'die' 때 남긴 view(`edead`)로 바인딩을 찾고, 탄 자체의 이펙트가 없으므로 대체 치유 고리는 안 그린다. 전: 'explode' kind 'heal'이 이름 없이 와 대체 고리만 그렸다. 추출 `enemy_bindings.py template_info`가 그 노드를 `killedFx`로 읽고 렌더 표 `buffEvent` { 버프 키: { 3: [이펙트] } }에 둔다(두 시즌에 '신입 제사장 수련생'·천리안 `enemy_hummbd_t` 둘 — 축제 풍선 `enemy_cnvbln[killed]`는 범위 안 다른 유닛에 거는 버프의 이펙트, '제트 캐니스터' `enemy_winbom_t[extinguish]`는 TARGET이라 아님). 시뮬 키트(`special.js`, `sil`)가 'die' 뒤에 fx 'ownerKilled' { id, buff, ev: 3 }로 그 순간을 이름 짓고, 렌더 `fxgame.js ebuffSwitch`가 주인 없이(사망 이펙트처럼 — `_createEffectHoldBySource` 거짓) 쓰러지는 몸에 튼다. 전: 그 적의 렌더 표에 재능 이펙트가 없었고 이펙트 프리팹도 안 뽑혀 있었다(`--extract --id enemy_10156_mncrer`, `pfx_enemy_16`). 천리안도 같은 길(아래 「천리안 사망」, 2026-12-16부터 손 표 `EXPOSE_FX` 없음). 몸이 지워진 뒤인가(2026-12-16 코드로 확인): 아니다 — 쓰러진 적의 view는 `views`에 남아(`alive` 거짓, `units.js` `dying` ≥ 0.25초, 지우는 것은 그 틱의 사건을 다 돌린 뒤 프레임의 `update`의 `remove`) `app.js processEvents`가 한 틱의 사건을 차례로(`fxGame.onEvent` → `handle`) 돌리므로 'die' 다음 같은 틱의 ev 3 사건은 몸이 있을 때 닿고, 사망 이펙트(`edeathFx`)도 같은 길(`eplay`)이라 `alive`를 안 본다. [화면 미확인] 재발 방지: `test/render/enemy-buff-event-fx.test.js` 「新手祭司学徒」 셋(치유 탄의 맞힘: 맞힌 유닛 목록을 안 읽으면 실패)·「远眺」(실제 시뮬 사건 차례, `ebuffSwitch`가 `alive`를 요구하면 실패), `test/content/enemies_bosses.test.js` 「…its death heals the enemies around it…」.
  - 사건별 렌더 표·신호(2026-12-07, 공식 클라에서 확인 — 버프 템플릿 자료): 하위 버프의 사건 이펙트(`subEvent`)는 렌더 표 `buffEvent` { 버프 키: { 사건 번호: [이펙트] } }로 간다(자기 이펙트가 있는 버프의 끝 1은 전처럼 `buffEnd`). 시뮬이 그 순간을 아무 fx에 { `id`, `buff`, `ev` }로 실어 알리면 `fxgame.js ebuffSwitch`가 주인에게 한 번 틀고 그 fx의 대체 그림은 안 그린다(길조의 비린의 `buffEnable`·`buffDisable` { `buff`, `on` }과 같은 함수). 제트맨(`enemy_2004_balloon`): 막혀 뜰 때 `balloon_s[trigger]`의 틱(2)이 `balloon_s[fly]`를 만들며 `enemy_balloon_take_off_01_start_l`·`_r`·`_02`, `balloon_s[fly]`의 끝(1)이 `enemy_balloon_land_01_start_l`·`_r`·`_02` — `leaders.js` 키트의 뜨는 'telegraph' kind 'takeoff'(전엔 절차 고리)와 내려앉는 'phase'가 싣는다. 노드가 만드는 버프 명세(BuffData, `CreateBuff`의 `_buff`)의 문자열은 사건 이펙트가 아니다: `overrideKey`는 덮어쓰기 묶음 이름이고(용맹한 팔라둘리스 `enemy_mnctur_check_target_advance`의 `common_V069_buff`는 이펙트 이름과 같을 뿐), 시작 밖 사건의 `overrideEffectKey`는 만들어진 버프의 자기 이펙트라 그 버프와 함께 붙들린다(`Entity.AddBuffEffect`, 이름당 하나 — `derived`·`given`). 전에는 `template_info`가 그것을 틱 이펙트로 읽어, 살카즈 랜서(`enemy_1072_dlancer`) `dlancer_t[trigger]`·와일드 트리케라비스트(`enemy_1309_mhboar_2`) `mhboar_t[trigger]`·용맹한 팔라둘리스 `enemy_mnctur_check_target`에 없는 틱 이펙트가 있었다(검토용 기록 70종의 템플릿이 바뀜, 렌더 표의 다른 필드는 그대로). 그 셋의 이펙트는 속도 층·전진 버프의 것 — 와일드 트리케라비스트는 이미 상태가 `buff:mhboar_t[core]`를 알렸고, 살카즈 랜서는 이제 시뮬 `special.js kitRush`의 `ab:rush`가 보이는 상태 + `fxTag` `buff:dlancer_t[core]`로 `dlancer_buff_01_start`를 첫 층부터 층이 끝날 때까지 붙든다(바운티 헌터 '기사' `enemy_1413_mmstck`의 `enemy_mmstck_t[core]`엔 이펙트가 없음). 용맹한 팔라둘리스의 전진 버프는 스테이지 장치 `trap_pirene_func[enemy][real]`가 있을 때만 생겨 이 모드엔 없다. 재발 방지: `test/render/enemy-buff-event-fx.test.js`(실제 키트의 전투 → 렌더), `test/render/enemy-bindings-nested.test.js`(기록).
  - 나머지 셋(2026-12-07, 공식 클라에서 확인 — 버프 템플릿 자료): ① 하위 템플릿의 시작이 만드는 버프의 `overrideEffectKey`도 그 버프의 자기 이펙트다(`derived`) — 하위 버프와 함께 시작하지만 그 하위 버프를 만든 사건이 한 번 만드는 이펙트가 아니다. 잔당 악단 호르니스트·클라리네티스트·드러머(`enemy_1373_ltnhor`·`1375_ltnclr`·`1376_ltndru`와 `_2`)의 `enemy_act29side[siwtch_mode_enthu]`·`[siwtch_mode_depressed]` 틱이 만드는 `buff_enthu`·`buff_depressed`의 시작이 `depressed_fxx`·`enthu_fxx`(`common_gloomyl_01`·`common_radical_01`)를 만드는 것을 틱 이펙트로 읽던 것을 고침(검토용 기록 16종의 템플릿이 바뀜, 렌더 표는 악단 6종의 `buffEvent`가 빠지고 아래 ②뿐). 그 틱은 이 모드에서 돌지도 않는다: 두 템플릿과 `[switchmode_buff_creator]`는 환경 장치 `env_008_act29side_audio_type_switcher`가 없으면 시작에서 끝난다(시뮬 `critic.js bandDeco` 주석). ② 소환 노드가 소환한 적마다 주는 버프(`_buffToEnemy`, `_addBuffToEnemy`가 거짓이 아닐 때 — `SummonEnemiesFollowMyRoute` 등)의 이펙트는 소환된 적 위의 `given`(렌더 표 `buffFx`)이다 — 전엔 시작의 것은 주인 자신의 이펙트로, 다른 사건의 것은 버려졌다. 온핵의 사육자(`enemy_1437_dsfull`·`_2`)가 쓰러질 때 바다 괴물에게 주는 `dsfull_tr_1[speed_up]`의 `enemy_dsfull_buff_03`(시뮬은 이미 `fxstatus.js KEY_FX` 'ab:dsfullSpeed'가 그 클라 키로 그림), 문드러진 응집 사도(`enemy_1321_wdarft`)가 메마른 씨앗(`enemy_1269_nhfly`)마다 주는 `enemy_wdarft[summon_fx]`의 `enemy_wdarft_skill_summon`(1초). 사도 쪽(2026-12-10, 공식 클라에서 확인 — 프리팹 `Skills/BornBugs`의 `BuffToOwner`가 주문(ON_SPELL_ON)에 `enemy_wdarft[skill]`, `Nodes.SummonEnemiesFollowMyRoute.Execute`): 시작의 소환 노드 셋이 씨앗 하나씩(`_summonCount` 1 — 「数个」는 셋), 노드가 돈 때 사도의 맵 자리(`_useMapPosition`) + 노드의 `_offset`(x 1·0·−1, `_useOffsetForEach`가 꺼져 한 번 더함, 흔들림 `_randomOffsetBound` 0)에 `_delayTime` 0.7초 뒤(`_useRandomDelay` 꺼짐) 노드 차례로 나오고, 그 사이 사도가 쓰러져도 나온다(`_stopSummonIfHostDead` 꺼짐). 전엔 시뮬이 주문 때 바로 셋을 0.2칸 간격으로 냈고 이펙트가 없었다. 이제 시뮬 `fly.js bornBugs`가 그대로 내고 씨앗마다 1초 상태 'ab:wdarftSummon'(`source` 사도, `fxTag` 'buff:enemy_wdarft[summon_fx]')를 붙여, `fxstatus.js wantedStatusFx`의 `bySrc`가 사도의 `buffFx`로 그린다(사도 뷰가 떠났으면 상태가 남긴 defId로). 재발 방지: `test/render/wdarft-summon-fx.test.js`. ③ 머드락(`enemy_1511_mdrock`) 방패 층의 ON_TAKE_DAMAGE 이펙트는 `BlockDamage` `_specifyBlockEffect`(통째로 막은 피격에만)와 마지막 층이 깨질 때(`IsBlackboardZero` 뒤)의 `CreateEffect`라 조건이 있다 — `buffEvent`의 ev 10 목록은 그 조건을 못 담으므로 쓰지 않고, 시뮬 `artsBarrier` `blockFx`의 'parry' { whole, broke } → `fxgame.js parryFx`(`BLOCK_FX`·`BREAK_FX`)가 이미 그린다. 온순한 무장 대형 버든비스트(`enemy_1415_mmkabi_2`)의 `enemy_mmkabi_touched_rope[aoe_damage]` 틱은 밧줄 장치에 닿아야 돌아 이 모드엔 없다(`enemies.js STATS_ONLY`). 재발 방지: `test/render/enemy-bindings-nested.test.js`.
- **규정 12-02 판 다시 읽기**(2026-12-02, 공식 클라에서 확인 — EN 클라 + CN 26-11-27 클라): 번들 이름 해시를 푼 뒤(아래 「CN 번들 이름 해시」) `enemy_bindings.py --other-game <CN>`을 실제 CN 경로로 다시 돌리면 CN에서 오는 적 프리팹 241개·이펙트가 다 찾아지고 `missing`이 없다(해시를 풀기 전엔 투사체 15여 개·규정 적 21종의 버프 템플릿 이펙트가 빠졌다). 앞 기록과 다른 것은 CN 쪽 적 20종의 `bundle`(파일 이름의 해시: `battle/enm_pfb_36.60f89e.ab` 등)뿐이라 CN 판에서 바뀐 바인딩은 없다 — 기록은 이제 해시 없는 이름으로 적는다(CN 갱신마다 검토용 사본이 바뀌지 않게). 12-02 표의 새 적 우르수스 돌격자 대장 `enemy_1111_ucommd_2`·연합정부군 군견 pro `enemy_1401_pogpro_2`는 EN 클라에 프리팹이 있어(`battle/enm_pfb_6`·`_15`) EN 그대로 묶이고, 그 이펙트 5개(`enemy_ucommd_attack_01_hit`·`_start`·`_start_02`·`enemy_ucommd_attack_02_trail`, `enemy_pogpro_hit`)는 EN `pkgrps/btl_pfb_fx_enemy_13`·`_9`에서 `--extract --id`로 뽑았다(이름 붙은 적 이펙트 1,143개 모두 추출). 12-02 표에서 빠진 적 셋(용맹한 척탄병 `enemy_1405_boomer_2`·용맹한 팔라둘리스 `enemy_10163_mnctur_2`·결사의 향유자 `enemy_10196_ubba_2`)은 도구가 더는 읽지 않지만, 그 키트를 지울지 정하기 전까지 앞 기록의 행·투사체를 그대로 둔다.
- 확인: `test/local-patch-fxspawn.test.js`(적이 바인딩한 muzzle/특수점 이펙트가 그 적의 점을 찾음 — 클라 데이터의 빈 곳 2개 목록), `test/render/enemy-fx.test.js`, `test/render/enemy-fx-layer.test.js`(모드 전환 → audio.enemyMode, 사망 이펙트 대체, 대체 beam, 冰凌 칸별 시각, 직선 사격).

### 적 상태의 버프 이펙트 — 평생 버프·상태가 가리키는 클라 버프·재생 无敌·隐匿·끝 이펙트 (2026-10-21, 이펙트 묶음 F, 공식 클라에서 확인)
근거: EN 클라 적 프리팹 `battle/enm_pfb_*.ab`(능력 컴포넌트의 MonoScript, BuffData `abnormalFlags`), 버프 템플릿 추출(관리자 노트의 2026-10-10 추출),
공식 클라 `PassiveBuffAbility.GetPassiveBuffs`·`AuraAbility.DoAttach`·`Unit._InitUnitModes`·
`UnitMode.InitOnce`·`UnitMode.OnInit`. 클라는 상태를 그 버프의 이펙트로 그린다(위 「적 이펙트 바인딩」, docs/rules/ui.md ⑤).
- **평생 버프(`aura`)를 능력 클래스로 고름**: 예전에는 특성·CommonAbilities의 템플릿 `empty` 버프를 다 태어날 때부터 그려, 재생 뒤에만 붙는 无敌
  (`common_invincible_01` — '즈자이'·데겐블레허·'어벤져'), 체력 절반 아래 분노(`skulsr_buff_01_start` — '폼페이'·'즈자이'), 오라가 오퍼레이터에게
  거는 버프(자로, '늑대 군주'의 `enemy_wlfmster_B_buff_02_02`, 디펜더-4·프로스트 등)가 처음부터 붙어 있었다(대부분 안 뽑혀 있어 안 보였을 뿐).
  이제 `enemy_bindings.py`가 버프를 가진 컴포넌트의 클래스(`BUFF_CLASSES`)를 기록하고, `aura`는 `PassiveBuffAbility`의 패시브 버프(Attach부터
  Detach까지 주인에게 — 그래서 모드 밖이면 평생)와 `AuraAbility`의 `_passiveBuffs`·`_selfOption` INCLUDE인 `_buffs`·자기 `_effects`(범위 표시,
  DoAttach가 주인에 만듦) 중 끝나지 않는 것만: INFINITY이고, 자기 템플릿이 스스로 끝내지 않고(`FinishBuff`), 다른 버프 템플릿이
  `FinishBuffsById`로 끝내지 않으며, 다른 능력 밑에 붙은 능력(`ActiveAbilityWrapper` 아래 — 자로의 FearAura, 더블린 계열의 traitAbility)이 아닌 것.
  ToggleablePassiveBuffAbility(조건부: 체력 절반·隐匿)·RebornTalent·BuffAfterAffecting·AuraAbility가 남에게 거는 것은 빠진다. 모드가 하나뿐인 적의 모드
  안 버프도 평생. 바뀐 적(쓰는 것): 새로 그림 — 디펜더-4·프로스트·후회하는 영혼의 성배 범위 표시, 가상적: 총 방패 `enemy_achunt_shield`, 패밀리
  멸살자 눈 `enemy_sgkill_eye_01`, 센구안·배리어 등 20여 종(불타는 덩굴 `enemy_ftsjc_buff`는 첫 공격이 끝내 빠짐); 뺌 — 위 无敌·분노, 첸사 공격 단계(`enemy_sfji_atkup[effect1..4]` — 공격
  수로 바뀜, 넷을 한꺼번에 그리던 것), 패밀리 멸살자·가상적: 골극 隐匿(아래). 여러 모드인 적의 모드 안 버프(`modes[i].aura`)는 아래 「모드 안 버프」.
- **모드 안 버프·시뮬 form → 클라 모드 (2026-10-23)**: 여러 모드인 적은 거의 다 같은 `Attack` 클립으로 쳐서 공격 클립으로는 모드를 가를 수 없다.
  렌더 `fxgame.js FORM_MODES`가 시뮬 form(UnitInfo `form`, render/units.js FORMS가 그리는 그것) → 그 적 프리팹 `_modes`의 이름을 적별로 적고, `emodeOf`가
  그것부터(없으면 예전대로 공격 클립) 고른다 — 평범한 죄수 계열 'warning'/'liberty' → R/L, 무덤지기 석상 'stone'/'fly' → Stone/Fly, 더블린 불꽃 전사
  계열·가상적: 재생 'husk' → Prop, 부유의 표류체 'crawl' → Normal, 래트킹 'noShield' → NoShield(아래), 재생하는 리더 'form2' → 새 모드(제셀톤 R, 자로
  M2, '거대하고 못생긴 것' Bird, '즈자이'·데겐블레허·리벤져 Reborn), 가상적 넷(淤困 Parasitic·镜膜 NoRef·铳 S1·暴鸰 S1)·转译基底 B/C/D. 모드 공격 이펙트
  (`epart`)·사망 이펙트·소리(`audio.enemyMode`)도 이 모드를 따른다. 그 모드의 패시브 버프 이펙트는 상태 레이어가 그린다(`fxstatus.js wantedStatusFx` →
  `enemyBuffFx(v, 'mode')`): 모드가 켜져 있는 동안(`Unit.ActivateMode`가 붙이고 `InactiveMode`가 뗌), 키가 `bundle/prefab`이라 시뮬 상태가 같은 버프를
  가리키는 적(제셀톤·자로·'갑주를 베는 검')도 하나만. 클라 재생(`Enemy.OnReborn` → `Unit.DoFakeDeath`: `BuffContainer.ClearWithWhiteList`·
  `ClearHoldEffects` → `Enemy.States.RebornState` → 시간이 다 되면 `DoReborn` → `Unit.SwitchMode`(RebornTalent `_modeIndex`))대로 重生 동안('reborn')은
  모드 버프가 없고 새 모드는 재생 끝에. 새로 그려지는 것: 해방 `common_V015_ liberation_01/02_start`·건장한 죄수 `enemy_vofsd_attack_01_buff`·중범죄수
  `enemy_vofsd_def_down_01`, 석상 굴절 `enemy_dushdo_2_buff_01`·석상 모드 `enemy_dugago _2_buff_01`, 불씨 `enemy_duskls/duskld_idle_2`, '거대하고 못생긴 것'
  기계 모드 넷(`mcmstr_buff_01/02/03_start`·`_02_start_02`), 표류체 `enemy_syufo_C1/C2_buff_01`, 동글이·액젓 추천자·양배추 씨앗·변종 맹글러비스트 α 등.
  불씨의 Prop은 1초 재생 끝의 `DoReborn` → `SwitchMode`로 온다(공식 클라에서 확인) — 시뮬도 그때 form 'husk'(그 전 1초는 'fallen', 2026-12-10)라 모드 버프가 그때 붙는다.
- **래트킹 NoShield (2026-10-23)**: 마지막 층 `mousek_shield[c]`(템플릿 `mousek_shield_end`)가 끝나면 모드 NoShield로 바뀌고 그 모드의
  `mousek_t[effect]` → `mousek_buff_01_end`가 붙는다. 시뮬 `artsBarrier` `brokeForm`: 방벽이 다 깨질 때 form 'noShield'를 'shieldBreak' fx에 실음
  (새 이벤트 없음) → 위 모드 버프. (이 이펙트는 `pfx_enemy_*`가 아니라 래트킹 전용 묶음 `mousek`에 있다.)
- **재생 이펙트(RebornTalent `_effects`, 2026-10-23, 공식 클라에서 확인)**: `Enemy.States.RebornState.OnEnter`가 재생이 시작될 때 만든다 —
  `_clearEffectsAfterReborn`이면 목록에 두었다가 `OnExit`에서 `Effect.FinishMe`, 아니면 `BattleController.CreateEffects`로 제 길이대로. 우리 적은
  모두 0. `enemy_bindings.py`가 RebornTalent(와 `_effects`·`_modeIndex`가 같은 하위 클래스 `ManualTriggerRebornTalent` — 필드가 RebornTalent 그대로;
  MonoScript `-9067469794004961147` = `Torappu.Battle.ManualTriggerRebornTalent`, 클라 MonoScript 번들의 `m_ClassName`으로 2026-10-31 확인)의 것을 렌더 표 `reborn` [{ mode?, fx, clear, to }]로 쓰고 뽑는다. 렌더 `fxgame.js erebornFx`: 시뮬 form이 'reborn'이 되는
  순간(리더 reborn()) — 제셀톤 `enemy_jakill_reborn_01~03_start`; 또는 form의 닫는 클립(units.js FORMS `end`)이 시작될 때 — 불씨가 일어서는
  `Revive`에 Prop 모드의 RebornToDefault `enemy_duskls_revive_3`·`_4`, 불꽃 가디언 `enemy_duskld_revive_1`·`_2`(시뮬은 그 클립 1초, 곧 둘째 재생이 끝날 때 일어섬).
- **재생을 다루는 능력 (2026-10-31, 공식 클라에서 확인)**: RebornTalent `_useAbilityToHandle`이면 `_OnRebornAfterFakeDeath`가 `_abilityName`의 붙은 능력을 가짜 죽음 때
  `CastDirectly`로 시작하고(`_finishHandleAbilityAfterReborn`이면 재생 끝에 `InterruptIfNot`), 그 능력의 시전 이펙트·`BuffToOwner`가 그 능력의 사건(ON_CAST_START·ON_ATTACK_FINISH·ON_CAST_END)에
  돈다. 이 모드에 나오는 적 7종이 그렇다(EN 적 프리팹 스캔): 자로(늑대 군주) 「Reborning」, 주인공 진영 캐릭터 `enemy_10098_crhro`, 무덤지기 석상·성난 무덤지기 석상 `enemy_1172_dugago`·`_2`,
  '거대하고 못생긴 것' `enemy_1512_mcmstr`, 데겐블레허 `enemy_1525_blkswb`, '어벤져' `enemy_1539_reid`.
  `enemy_bindings.py`가 그 능력(재능과 같은 GameObject의 능력, 없으면 이름이 `…[<_abilityName>]`인 것 — '거대하고 못생긴 것' `CommonAbility/bomb[reborning]`)을
  렌더 표 `rebornAbility` [{ mode?, to, cast, opt, dirs?, buffs: [{ fx, ev, once? }] }]로 쓴다(`BuffToOwner` 버프는 `_runActionOnEvent`를 `ev`로, IMMEDIATELY면 `once`).
  렌더 `fxgame.js erebornAbility`: ON_CAST_START = 시뮬 'reborn' 폼이 켜질 때(무덤지기 석상은 重生 폼 없이 석상이 되므로 모드가 Walk → Stone으로 바뀔 때 시작·끝을 함께),
  ON_ATTACK_FINISH = 그 폼의 닫는 클립 시작(units.js FORMS `end` — `_fireAttackFinishEvent`인 것은 자로의 Reborn_End `A_revive_3`뿐), ON_CAST_END = 재생 끝.
  능력 길이(2026-10-31, 적 프리팹·`enemy_database`에서 확인): 자로·주인공 진영 캐릭터·데겐블레허·'어벤져'는 `_timeMode` 3 = 재능 블랙보드 duration = 재생 시간,
  '거대하고 못생긴 것'은 SPECIFIED 5초(재생 10초 — 끝 사건에 붙은 것이 없음), 석상은 SPECIFIED 0; `_finishHandleAbilityAfterReborn`은 7종 다 0.
  시전 이펙트는 제 `_startEvent`에, 루프(`_oneshot` 0)는 `_endEvent`까지(ON_CAST_END엔 남은 것 모두 끝); `BuffToOwner` 버프의 이펙트는 IMMEDIATELY면 곧바로
  `FinishMe`(주인공 진영 캐릭터 `enemy_crhro[reborn]` → `enemy_sgactr_die_01_end`, 재생 끝), 重生 동안 붙은 것은 재생 끝까지 들고 그 뒤는 그 버프를 나타내는 시뮬 상태가
  그리며(자로 `enemy_wlfmster_m2_eff` → `_B_buff_01`: 끝 클립 시작 = 37초째부터, 40초부터는 `ab:wolfRage`), 그 밖은 제 길이(석상 `dugago_reborn_begin_effect` →
  `enemy_dugago _2_buff_02`, 반복 없는 2.5초 프리팹). 새로 그려지는 것: 자로 `enemy_wlfmster_A_revive_2`(재생 내내)·`_3`·`_3_03`, 주인공 진영 캐릭터
  `enemy_crhro_2_revive_loop`·`_loop_end`, 석상 둘 `_2_buff_02`, '거대하고 못생긴 것' `mcmstr_buff_04_start`·`mcmstr_die_01_range`·`mcmstr_die_01_start`
  (가짜 죽음 때 — 이것이 그려지면 시뮬 자폭의 대신 그림인 'telegraph'·'explode' `mechBomb` 고리·폭발은 안 그림), 데겐블레허 `enemy_blkswb_reborn_loop_01`·`_02`·`_weapon_01`·`_02`·`_start_01`,
  '어벤져' `enemy_reid_revive_01`·`_02`. 재생 중에 처음 보인 적(뷰가 늦게 만들어짐)은 그 뒤 사건만. 재생 끝에 시뮬 상태로 넘길 때 같은 이펙트를 새로 시작한다
  [추정·화면: 공식은 같은 버프라 이어짐 — 루프라 거의 안 보일 것]. [화면 미확인]
- **불씨의 1초 무적 (2026-10-23, 2026-12-10 재생 뒤 `BornAnim` 1초로 옮김 — `sim.md` 「재생은 두 단계이고」)**: 시뮬 `husk`의 `BornAnim` 무적 버프를 `ab:ember:inv`(보임)로 — 상태가 `…:inv`면 그 적의 INVINCIBLE 버프 이펙트(`inv`)를
  그리는 기존 길로 Prop BornAnim `enemy_duskls_invincible` → `enemy_duskls_revive_2`(불꽃 가디언은 이펙트 없음). 전투 golden은 status 수만 움직임.
- **자로 【远古威慑】 오퍼레이터 쪽 (2026-10-23)**: `CommonAbilities/FearAura/Aura`가 범위 안 오퍼레이터에게 거는 `enemy_wlfmster_fear`의
  overrideEffectKey `enemy_wlfmster_B_buff_02_02` — 시뮬 `ab:ancientAwe`(보임) → `fxstatus.js KEY_FX`.
- **자로 【远古威慑】 자기 범위 (2026-10-23, 공식 클라에서 확인)**: 같은 AuraAbility의 `_effects` `enemy_wlfmster_B_buff_02`(땅의 고리,
  `_spawnLocation` 5)는 오라가 붙을 때 주인에게 만들어지고 떨어질 때 끝난다. 그 오라는 `ActiveAbilityWrapper` 아래라 평생 `aura`가 아니고, 렌더 표
  `auraNested`(`enemy_bindings.py`: 다른 능력 밑 AuraAbility의 `_effects` — 지금 자로 하나)로 뽑힌다. 시뮬 `kitWolfLord`는 【远古威慑】를 쓰러진
  순간(重生 `during`)부터 둘째 형태 내내 돌리므로, 그 `onKo`에서 자로에게 `ab:aweAura`(보임, persist)를 붙이고 `fxstatus.js KEY_FX`가 이 고리를
  그린다 — 공식도 재생 시작부터(2026-10-31, 공식 클라에서 확인: M1 `Talents/Reborn`의 RebornTalent `_useAbilityToHandle`·`_abilityName` 「Reborning」 → `_OnRebornAfterFakeDeath`가
  가짜 죽음 때 그 능력을 `CastDirectly`, 같은 GameObject의 `BuffToOwner`(`_runActionOnEvent` 2 = ON_CAST_START)가 `enemy_wlfmster_trigger_fear`를 건다). 전투 golden은
  roster-013 status 수 +1. [실제 판 이상 없음 2026-10-28]
- **'리드' 추적의 번쩍임 — IMMEDIATELY 버프 (2026-10-23, 공식 클라에서 확인)**: “碎铳之簧”('총을 부수는 리드')의
  MoveToHunter 모드 `Body/GeneralAbilities/Ability0`가 붙이는 `achunt_dog_silence`(템플릿 `empty`, `lifeTimeType` IMMEDIATELY)는 붙자마자
  끝나므로 그 이펙트 `enemy_actrpa_skill_a`(法术护盾 쪽만 — b·c의 같은 버프엔 이펙트 없음)는 곧바로 `Effect.FinishMe` → `_delayToFinish`
  0.5초 뒤 사라지는 번쩍임이다. 렌더 표 `buffOnce`(`enemy_bindings.py`: `buffFx` 키 중 수명 0인 버프 — 지금 '리드' 법술 `achunt_dog_silence`·
  `actrpa_s_1[damage]`, `enemy_crhro[reborn]`, `lslime_t_damage[target]`; 시뮬 상태가 가리키는 것은 첫째뿐) → `enemyBuffFx`의 `once` →
  `fxstatus.js ONCE_OF` → `statusOn(…, once)`: 상태가 켜질 때 한 번 틀고 그 프레임에 끝내며(`until`·`finishAt`, 다시 틀지 않음 — `again` 없음),
  상태가 서 있는 동안 다시 시작하지 않는다. 시뮬: 【末日布道】의 `boss:dash`(5초)가 `fxTag` `buff:achunt_dog_silence`를 싣는다. [실제 판 이상 없음 2026-10-28]
- **시뮬 상태 → 그 적의 클라 버프(`buffFx`)**: 렌더 표 `buffFx` { 클라 버프 키: [이펙트] }(적이 가진 모든 자기 이펙트 버프 + 템플릿 `CreateBuff`가
  만드는 파생 버프, 한 키가 여러 모드에 있으면 `<키>#<모드 번호>`), `buffEnd`(그 버프 템플릿의 ON_BUFF_FINISH `CreateEffect`). 시뮬 적 버프의 `fxTag`
  `'buff:<클라 버프 키>|…'`(docs/SIM.md)를 상태 켬 이벤트가 `fx`로 싣고, `fxstatus.js wantedStatusFx`가 `fxgame.js enemyBuffFx`로 그 적의 이펙트를
  고른다(맨 키는 모든 모드의 것). 끝 이펙트는 살아 있는 유닛에서 그 상태가 꺼질 때 한 번(`statusOnce`) — 죽거나 떠날 때는 아님 [추정: 죽을 때
  ON_BUFF_FINISH가 도는지는 안 읽음]. 개별 대조(2026-10-14 목록):
  | 시뮬 상태 | 적 | 클라 버프 → 그리는 것 |
  |---|---|---|
  | `ab:warden` / `ab:killer` | 제셀톤 윌리엄스 | `Modes/Default/Talents/Enhance` `jakill_enhance#0` → `enemy_jakill_buff_01_start` / R 모드 `jakill_enhance#1`·`[eff1]`·`[eff2]` → `_02_start`·`_02`·`_03` |
  | `ab:xiShield[a]`·`[b]`·`[c]`(층마다 상태 하나) | '즈자이' | `ShieldBurst(Reborn)` `enemy_xi_s2[shield][a]`·`[b]`·`[c]` → `enemy_xi_skill_02_buff`·`_01`·`_02` — 층마다 깨지면 그 층 이펙트만 꺼짐(rules/sim.md 「리더 방벽 층 셋」) |
  | `ab:xiReborn` | '즈자이' | RebornTalent `reborn_up` → `skulsr_buff_01_start` |
  | `ab:wolfGuard` / `ab:wolfRage` | 자로, '늑대 군주' | M1 `enemy_wlfmster_reduce_damage` → `enemy_wlfmster_A_buff_01` / `enemy_wlfmster_m2_eff` → `_B_buff_01` [공식은 재생 37초째(공식 클라에서 확인 2026-10-31 — 재생 재능이 가짜 죽음 때 시작하는 능력 「Reborning」(`ThreePartChannelingAnimation` Reborn → Reborn_Loop → Reborn_End = `A_revive_1`·`_2`·`_3`, 프리팹 Spine 애니메이션 표)은 길이 = 블랙보드 `Reborn.duration` 40초(`_timeMode` LOAD_FROM_BLACKBOARD, 재생 시간과 같은 키), 루프 = 40 − 시작 − 끝 클립, ON_ATTACK_FINISH는 끝 클립 `A_revive_3`(3초)이 시작할 때 → 그때 `BuffToOwner`가 건다), 시뮬 상태는 재생 끝(40초)부터 — 2026-10-31부터 렌더가 끝 클립 시작부터 그린다(위 「재생을 다루는 능력」). `m2_eff`는 템플릿 `empty`·수정자 없음이라 그림만; 공격력·공격 간격은 둘째 형태 재능 `Passive2`(재생 끝의 모드 전환)라 시뮬은 그대로 맞음] |
  | `ab:sandDef[1..3]` / `ab:lowhp` | 래트킹 | `Talents/shield` `mousek_shield[a/b/c]` → `mousek_buff_01/02/03_start`(층마다 `fxTag` 하나, 그 층이 깨지면 꺼짐; DEF 보너스 `ab:sandDef`는 안 그림) / `mousek_t` → `skulsr_buff_01_start` |
  | `ab:rockPower[1..3]` | 머드락(적) | `[shield][refresh]`가 만드는 `enemy_mdrock_s_2[shield_a/b/c]` → `enemy_mdrock_skill_buff_01/02/03`(층마다 하나; HP·공속 보너스 `ab:rockPower`는 안 그림) |
  | `ab:tombShield` | '툼스톤' | `RefreshShield` `flking_shield[core]`(템플릿 `shield_all`, INFINITY) → `enemy_mdrock_skill_buff_01`(되풀이만 있는 프리팹); 다시 시전하면 옛 버프를 끝내고 새로 만듦(`FinishBuffsById`), 통째로 막은 타격은 기본 `common_buff_parry_01` (2026-12-27) |
  | `boss:vest` | 알리스테어 | `enemy_vtlionk_shld`가 만드는 `enemy_vtmstr_shld[fx][back]`(`front` 1 — 첫 조끼, 앞면) → `enemy_vtlionk_skill_02_shield_02` / `[fx][front]`(다음 조끼) → `_01`; 막은 타격은 기본 `common_buff_parry_01`, 옛 육각형 대역(fx 'vest')은 뺌 (2026-12-27) |
  | `ab:lowhp` | 스컬슈레더·'폼페이'·리벤져·'어벤져' | `skulsr_t_1`·`lslime_t_buff`·`reveng_t_atkup`·`enemy_reid_atkup_effect`(토글 버프) |
  | `ab:rage` | 부패한 기사 | `dekght[trigger_rage]`의 끝이 만드는 `dekght[rage]` → `dekght_buff_04_start` |
  | `ab:nhtankReady` | 살카즈 부패의 전차·최첨단(`enemy_1272_nhtank`/`_2`) | `Talent/Empty` 패시브 버프(템플릿 `enemy_nhtank_s_effect[buff]`, `triggerInterval` 0.1초, 첫 확인 0.1초 뒤)가 SP = 2이면 만드는 `nhtank_s_effect` → `enemy_nhtank_attack_buff_01`(다음 공격이 秽蚀轰击라는 표시; SP가 2 아니면 끝남, 2026-10-31; 실제 판 확인 2026-10-31) |
  | `boss:hover` | '갑주를 베는 검' 둘 | 떠 있는 모드 GeneralAbilities `acstma/acstmb_passive[unmovable]` → `enemy_acstma_invincible` |
  | `boss:springShield` | '총을 부수는 리드' 셋 | `actrpa/b/c_t_1`(깨지면 `[regenerate]` 끝이 다시 만듦) → `enemy_actrpa/b/c_shield` |
  | `ab:reborn:inv`(재생 뒤 无敌) | 재생하는 적 전부 | 그 적의 INVINCIBLE 플래그 버프(`inv`, 재생 뒤에 붙는 것): 대개 `common_invincible_01`(자로는 M2 Passive2 `p2_invincible`) |
  | 隐匿(플래그) | 隐匿 적 | 그 적의 INVISIBLE 플래그 버프(`stealth`): 대부분 `common_invisible`(그대로), 가상적: 골극 `enemy_acbunn_buff`, 패밀리 멸살자 `enemy_sgkill_buff`, 데겐블레허 둘째 형태 `enemy_blkswb_buff_03` |
  | `boss:eternal` | 가상적: 현 | 평생 `acdumm_passive` → `enemy_acdumm_invincible`(전부터 `aura`) |
  | 굴절 | 더블린 계열 | 평생 `enemy_refracting` → `enemy_dushdo_2_buff_01`/`_03`(전부터 `aura`; 침묵 때 끝나는지는 안 봄) |
  | `ab:exposed`(오퍼레이터 쪽) | 중장갑 정찰병(`enemy_1402_tgshd_2`)·천리안(`enemy_1407_hummbd`) | `enemy_tgshd_t`·`enemy_hummbd_t[expose]`가 거는 `weak[limit]` → `buff_weak[limit]`(머리 위, 반복) — 아래 「`weak[limit]`의 이펙트」 (2026-10-31, 이전: 「이펙트 없음」으로 안 그리고 2D 조준선만) |
  | `boss:helmGuard`·`boss:equip`·`ab:burnDot` | 가상적: 갑주·알리스테어 장비·'폼페이' | 클라 버프에 이펙트 없음(`enemy_acstmk[low_hp]` 등 `empty`) — 그대로 안 그림 |
  `ab:artsBarrier`(기본 키)는 지금 쓰는 적이 없다(둘 다 자기 키). 끝 이펙트(`buffEnd`)가 있는 것은 자로의 `enemy_wlfmster_fearcage`(오퍼레이터 쪽,
  시뮬 상태가 안 가리킴)뿐 — 아래 오퍼레이터 둘이 같은 길(`END_FX`).
- **`weak[limit]`의 이펙트 (2026-10-31, 공식 클라에서 확인; 관리자 기억 「중장갑 정찰병을 때려도 같은 이펙트가 오퍼레이터 머리 위에」)**: `loadFromDB` 버프는
  템플릿(`empty`)이 아니라 클라 버프 표(`BuffDB`, EN 번들 `dyn/gamedata/buff_table*.bytes`)의 행에서 모양을 읽는다. `weak[limit]` 행: buffKey `weak`,
  `overrideEffectKey` `buff_weak[limit]`, `durationKey` `weak[limit]`(같은 표의 `stun` → `buff_stun`, `sluggish` → `buff_sluggish`로 자리 확인;
  `weak[inf]` 행은 이펙트 없음). 프리팹 `battle/prefabs/effects/buff.ab` `buff_weak[limit]`: `_spawnLocation` 4(머리), `_isLoop` 1, 「易伤」 메시 +
  번개 입자 — 공용 脆弱 `buff_ fragile_01`(발)과 다른 것. 이 모드에서 거는 곳: 고수(맹약, `act1autochess_bond_eff_stead[ex]`, 3명부터 반격과 함께 적에게),
  중장갑 정찰병·천리안(적, 오퍼레이터에게), 실버애쉬 더 레인프로스트(오퍼레이터) S3(투사체 `_buffData`, 적에게). 렌더: 시뮬 脆弱의 `fxTag`
  `'weak[limit]'` → `fxstatus.js HINT_FX`, `ab:exposed` → `KEY_FX`(둘 다 같은 `WEAK_LIMIT`, `OWN` 높이); 이펙트 층이 그릴 때 시뮬 fx `expose`의
  2D 조준선은 안 그림(`fxgame.js weakLimitOn`). 同名效果取最高로 합쳐진 脆弱은 지금 효력을 내는 쪽의 태그를 보인다(더 센 태그 脆弱이 이어받으면
  'status'를 한 번 더 보냄 — `status.js _applyValuedStatus`, roster-043 이벤트 수 +3). [화면 미확인]
- **버프 노드의 끝 이펙트(오퍼레이터)**: `fxstatus.js END_FX` — 캐서린 장치 `catsld_t_1[shield_mark]` ON_BUFF_FINISH `CreateEffect` `token_cathy_catsld_shield_01_end`
  (방패가 깨지거나 시간이 다 돼 표식이 끝날 때), 머드락 마지막 층 `mudrok_t_1[shield_c]` — [shield_a]·[shield_b]가 없을 때 맞으면 `mudrok_buff_01_end`
  (렌더: `LAYER_FX` 첫 층 `mudrok_buff_03_start`가 꺼질 때). 층을 다시 얻을 때의 `mudrok_buff_01_begin`은 키트 'stacks'(아래 「키트 이벤트의 공식
  이펙트」), 막을 때마다 층 그래프가 BlockDamage 뒤에 만드는 `common_heal_hit_01`은 2026-10-23부터 `parryFx` `AFTER_FX`(그녀 묶음에 없어 그 프리팹을
  가진 아무 묶음의 사본).
- **방벽 층의 막은 이펙트·깨짐 이펙트 (2026-10-23, 버프 템플릿 확인)**: '즈자이' `enemy_xi_s2[shield][a]`·`[b]`(템플릿 `[shield_normal]`)·`[c]`
  (`[shield_last]`)와 적 泥岩 `enemy_mdrock_s_2[shield_a]`·`[b]`·`[c]`(같은 짝)는 ON_TAKE_DAMAGE BlockDamage(`_useDynamicVar`)의
  `_specifyBlockEffect` — `enemy_xi_skill_02_buff_hit`·`enemy_mdrock_skill_01_buff_hit` — 를 한 타를 다 막아 취소할 때만 내고(BlockDamage
  `_AssignDynamicVar`: 남은 값 ≤ 0 → Cancel), 마지막 층은 `dynamic`이 0이 되면 IsBlackboardZero → FinishBuff → CreateEffect
  `enemy_xi_skill_02_buff_03`·`enemy_mdrock_skill_buff_05`(TARGET = 그 적). 시뮬: '즈자이' 층 버프 `blockFx`(`damage.js absorbShields`), 적 泥岩
  `artsBarrier` `blockFx` → fx 'parry' { id, buff, whole, broke }; 렌더 `fxgame.js parryFx` `BLOCK_FX`·`BREAK_FX`(적 泥岩은 같은 타의 'shieldBreak'
  2D 깨짐을 대신함). 鼠王(래트킹) `mousek_shield`: 그 템플릿도 즈자이·泥岩과 같은 BlockDamage이고 `_specifyBlockEffect`가 비고 재능 블랙보드에
  `effect`가 없어 기본 `common_buff_parry_01` — 2026-10-31부터 `artsBarrier` `blockFx`로 보냄(그 전엔 안 보냄; 렌더는 `BLOCK_FX`에 없는 층의 기본값 그대로).
  [화면 미확인: 공식 녹화와 막을 때 섬광]. 이펙트 넷은 프리팹이 참조하지 않아 `enemy_bindings.py --all`에 없었다 — `fx_extract.py --index enemy-index.json
  --bundle pfx_enemy_14|pfx_enemy_8 --pack pkgrps/btl_pfb_fx_enemy_14|8.ab --prefab …`로 뽑음(git 밖, deploy.sh가 비교·복사). 확인
  `test/sim/leader-barrier-layers.test.js` 「fx parry」 둘, `test/render/kit-event-fx.test.js` 「block effects」, 이펙트 이벤트 골든 + 줄만. [실제 판 이상 없음 2026-10-28]
- **천리안 사망 (2026-10-23, 버프 템플릿 확인)**: 재능 `enemy_hummbd_t` ON_OWNER_KILLED — 침묵이 아니면(CheckAbnormalFlag SILENCED) CreateEffect
  `enemy_hummbd_die_02`(BUFF_OWNER) 뒤 CreateBuffInCircleRange(시뮬 `fly.js kitExposeOnDeath`의 노출). 2026-12-16부터 시뮬 fx 'explode' kind 'expose'가
  `buff: 'enemy_hummbd_t', ev: 3`을 싣고, 렌더는 일반 갈래 `fxgame.js ebuffSwitch`가 렌더 표 `enemy-modes.json` `buffEvent.enemy_hummbd_t['3']`로
  그 적 몸에 주인 없이 틀어 2D 고리를 대신한다(전: 손 표 `EXPOSE_FX`·`exposeFx` — 이펙트 이름이 두 곳. 몸이 이미 지워졌으면 쓰러진 자리에 틀던 갈래는
  없앴다 — `ebuffSwitch`는 몸이 있어야 틀고, 없으면 2D 고리가 남는다. 신입 제사장 수련생과 같은 길이며 두 사건 모두 'die' 뒤 같은 틱에 나온다 (몸이 지워지는 때는 안 읽었다).) 이펙트 이벤트 골든의 태그가 `spawn:expose`에서 `spawn:dead`로
  바뀜(전투 digest 그대로). 자기 사망 이펙트 `_01`은 그대로. 프리팹은 `pfx_enemy_6`에서 따로 뽑음(git 밖). 확인
  `test/render/kit-event-fx.test.js`(가짜 `enemy-modes.json` 스텁), `test/render/enemy-buff-event-fx.test.js` 「the extracted bindings」.
  [실제 판 이상 없음 2026-10-28 — 손 표 시절]
- **모드 번호 = 프리팹 `_modes` 순서(확인)**: `Unit._InitUnitModes`가 `_modes[i].InitOnce(this, i)`를 부르고 `InitOnce`가 `index`에 i를
  넣으며, `UnitMode.OnInit`의 `GenerateSignalId`가 그 `index`를 쓴다 — 렌더 표·소리 표(`local-char-audio.json modes`)의 번호와 같다. (렌더가 공격
  클립으로 모드를 가르는 한계는 위대로.)
- **전체 추출·떠난 것**: `used_enemies`가 首领 이벤트(`data/choices.json`)의 리더 14종을 빠뜨려 그들 이펙트가 안 뽑혀 있었다 — 넣음. 그리고
  `enemy_bindings.py --extract --all`로 모든 적의 이펙트(지금 797개, 전: 384)를 뽑음 — 凋零骑士·陷落雪祀·迷路的巨像 스킬 탄, 리더 전부, 가상적: 갑주 선,
  `common_enemy_die_01`(이제 자기 사망 이펙트가 없는 적은 절차 퍼프 대신 그것).
- 불타는 덩굴 `SwitchableEffectByBlackboardValue`: 2026-11-20부터 그림(아래 「블랙보드 값으로 고르는 이펙트」). 화면 확인: 아래.
- 확인: `test/render/enemy-buff-fx.test.js`(enemyBuffFx·wantedStatusFx·끝 이펙트·`once`·`ab:aweAura`), `test/sim/enemy-buff-tags.test.js`(상태 이벤트의 `fx`, 重弩突袭者 줄, '리드' 추적·자로 범위 상태),
  `enemy_bindings.py` 재생성 diff(위 `aura` 바뀐 적 목록을 하나씩 클래스로 확인).

### 부여 카드의 이펙트 — 오라가 남에게 거는 버프의 이펙트 (2026-12-24, 관리자 결정 2026-12-24)
임계의 「부여」 카드(sim.md 「임계 세 회차의 카드」)를 받은 적은 아이콘이나 문양 없이 **그 효과를 가진 공식 적의 이펙트**를 튼다. 공식에 없는 카드라 「공식이 이렇게
보인다」는 말은 그 공식 적에게만 해당한다. 값은 모두 추출된 `enemy-modes.json`의 그 적 행에서 읽는다(이펙트 이름을 코드에 적지 않음).
| 부여 | 공식 적 | 카드를 지닌 적(평생) | 버프를 받은 유닛 |
|---|---|---|---|
| 지연 | 프로스트(`enemy_1042_frostd`) | `frostd_buff_01_range` | 느려진 오퍼레이터에 `firstar_skill_01_buff` |
| 견고 | 디펜더-4(`enemy_1017_defdrn`) | `defdrn_buff_01_range` | 방어력을 받은 다른 적에 `defdrn_buff_01_self` |
| 항마 | 배리어(`enemy_1355_mrfly`) | `enemy_mrfly_buff_01` | 없음(공식 버프 `add_magicdef`에 이펙트 없음) |
| 복수 | 리벤져(`enemy_1025_reveng`) | — | HP 절반 아래에서 자신에 `reveng_buff_01_self`(무기 지점) |
| 출혈 | 롯체이서(`enemy_1270_nhstlk`) | — | 출혈 중인 오퍼레이터에 `enemy_nhstlk_attack_buff_01`(치유로 끝나면 같이 끝남) |
| 은신·굴절 | — | — | 전부터의 상태 이펙트 그대로 |
| 회피·재생 | 그 효과를 가진 공식 적을 못 찾음 | 없음 | 없음 |
- 범위(평생 버프): 전투의 적이 지닌 카드 id(`mods.grant`)를 UnitInfo `grant`로 싣고(`sim/snapshot.js` → `render/app/info.js`), `fxgame.js eauraFx`가 카드의 `rangeOf`
  (`shared/ascensionCards.js GRANTS`)가 가리키는 적의 `aura`를 그 적에게 튼다. 제 이펙트와 같으면 한 번만. 크기는 프리팹 그대로(받은 적의
  크기로 늘리지 않음), 자리는 받은 적의 `_spawnLocation` 지점이다 — 복수의 불꽃은 무기 지점이라 '머드락의 거대 석상'에서는 주먹 옆에 뜬다.
- 받은 유닛: 상태의 `fxTag`에 적까지 적는 꼴 `'buff:<적 id>/<버프 키>'`를 더했다(`content/enemies/archetypes.js BUFF_OF`, `enemyBuffFx` 'key'). 누가 걸었든, 걸린 쪽이 누구든
  그 적의 행에서 찾는다. 키만 적는 꼴(제 버프, 건 적의 버프)은 그대로.
- **공식 적 쪽의 빠진 이펙트도 같이 고침**(공식 클라에서 확인 — 적 프리팹 AuraAbility의 `_buffs`): 오라가 **남에게** 거는 버프의 이펙트가 안 나오고 있었다 — 프로스트의 느려진
  오퍼레이터, 디펜더-4의 방어력을 받은 적, 더블린 팔랑크스 보병·지휘관(`enemy_1169_duphlx`·`_2`)의 `duphlx_t_aura`(`enemy_duphx_2_buff`), 딩페이(`enemy_10054_cjhot`)의 `enemy_cjhot_t[aoe]`(`enemy_cjhot_debuff`).
  롯체이서의 출혈은 맞을 때마다 프리팹 길이만큼만 나오던 것을 출혈이 있는 동안 하나로 튼다(`eholdToStatus`: 타격이 켠 것을 상태가 넘겨받음).
- 전투 도중에 연 전장(팀원의 전장, 재접속)의 적도 평생 이펙트를 튼다. 전에는 `spawn` 사건을 본 화면에만 나왔다(시작·탄생 이펙트는 지금도 그때만).
- 보기: 디버그 페이지 `/debug.html?enemy=<적>&grant=<카드 id>`(`SP_DEBUG_PAGE=1`).
- 재발 방지: `test/render/grant-card-fx.test.js`(실제 판의 카드 전투, 공식 적 여섯, 추출된 표와 대조).

### 보스 토큰·장비 이펙트 — 子代·黄金回响·알리스테어 장비 (2026-10-15)
근거: EN 클라(2026-10-14 판) 토큰 프리팹 `pkgrps/btl_pfb_tokens_0`(子代 `trap_039_dstnta`)·`_1`(黄金回响 `trap_185_vtlntw`), 스킬 프리팹
`battle/prefabs/[uc]skills.ab` `sktok_dstnta`, 버프 템플릿(`trap_tentac_triggergrow`, `enemy_vtmstr_equip_A/B/C[char]`), 공식 클라 `Buff.OverrideGroup._DoAddInternal`. 규칙은 docs/rules/sim.md 「盐风主教昆图斯 【断裂生殖】 子代」·「阿利斯泰尔 王权号令 장비 줍기·【莫非王土】 黄金回响」.
- **추출**: `enemy_bindings.py`가 웨이브 템플릿·enemies.json `devices[]`의 적 진영 토큰(`trap_*`)도 읽는다 — 토큰 프리팹(적과 같은 방식) + 그 토큰 스킬의
  프리팹(`skill.prefabId`, 능력 경로 `Skills/<prefab>`; 이미터가 프리팹 루트에 있음), 모델 점은 토큰 번들에서. 렌더 표 키는 토큰 키(`fxgame.js ebindOf`가 defId로 찾음).
  사망 이펙트 기본값: Character 토큰은 `common_char_die_01`(`Character.get_deadEffect`, 위 「입력 대상·루프 타격·클립별 이펙트·배치 이펙트」의 배치·사망 이펙트),
  **`Trap` 토큰은 없음** — `Trap.get_deadEffect`는 `_deadEffect`를 그대로 돌려준다(2026-10-15, 공식 대조 fx-c). 子代·黄金回响은 둘 다 `Trap`(루트에
  `Trap`만의 필드 `_withdrawable`·`_hitRangeId`)이라 `enemy_bindings.py`가 기록에 `trap: 1`을 달고 `dead` 기본값을 ''로 쓴다; 렌더 `edeadOf`는 ''면 아무것도
  안 틀고, `ownsDeath`가 참이라 2D 사망 연기도 안 그린다. 子代(`_deadEffect` '')는 사망 이펙트 없음(옛: `common_char_die_01`), 黄金回响은 자기 것.
- **子代**: 시작 `trap_dstnta_birth_01_start`(루트 `_startEffect`). 天赋 `Talents/1` 버프 `tentac_grow`(LIMITED `grow_duration`)의 `trap_dstnta_idle_01_start`는
  버프가 끝나며 Grow를 시전하므로(템플릿 ON_BUFF_FINISH `TriggerAbility` Grow) **Grow가 시작될 때까지** 유지 — 렌더 표 `auraEnd` { 이펙트: 능력 }, `eskillFx`가 그
  능력이 시작될 때 끈다. 隐匿 `common_invisible`은 상태 레이어가 sim 은신으로 그린다(그대로). Grow(`Modes/Default/Body/Grow`, `_animKey` Start_02)의
  `trap_dstnta_birth_02_start` — 모드 본체의 공격 아닌 능력도 이름으로 스킬 표에 넣어(`skill_keys`) 모델이 Start_02를 틀 때 나온다. 摄食(`sktok_dstnta`): 시전 이펙트
  `trap_dstnta_attack_01_start`(ON_CAST_START → ON_CAST_END 루프)는 붙잡기 끝까지, 타격 `trap_dstnta_attack_01_hit`(`_onlyOnce`, 끝 이벤트 ON_CAST_END)는 첫 타에
  붙잡힌 오퍼레이터 위에 놓여 끝까지(렌더 표 `hopt`). 끝은 sim이 알린다: fx `enemySkill`에 `hold: 1`, 놓을 때 `enemySkillEnd` { id, ability }(docs/SIM.md) —
  끝 이벤트를 놓치면 40 s(`ESKILL_HOLD_CAP`, 子代 수명 35 s)에 끊는다(안전 상한, 공식 동작 아님). 기절 `buff_stun`(`trap_tentac_s[stun]`)은 상태 레이어가 sim 기절로 그리므로 타격
  버프로는 안 묶는다(`STATUS_HIT_DRAWN` — 한 유닛에 두 개가 되던 것).
- **黄金回响**: 공통 능력(루트 `_commonAbilities` = `Others/Direction/commonAbility` — CommonAbilities 경로 밖)의 이펙트만 있는 버프 두 개 `trap_vtlntw_buff_01`·`_02`가
  늘 붙어 있다: 같은 키 `trap_vtlntw_effectA`지만 `overrideType` DEFAULT는 `_DoAddInternal`이 큐에 그냥 넣으므로 둘 다 남는다. 이제 루트 `_commonAbilities`면 경로와
  상관없이 aura로 본다(덤: 이 모드에 안 나오는 enemy_1513_dekght `Common/EffectBuff`, enemy_2008_flking `PassiveEffect`도 aura가 됨 — 추출 안 됨). 일반 공격
  `Attack`: 시전 `trap_vtlntw_attack_start_01`(ON_SPELL_ON → ON_CAST_END), 탄 `projectile_trap_vtlntw` 꼬리·맞음, 사망 `trap_vtlntw_die_01`.
- **알리스테어 장비를 든 오퍼레이터**: 장비 `Talents/2`의 `…[char]` 템플릿이 거는 `enemy_vtmstr_equip_char[A/C/B]`(INFINITY)의 `overrideEffectKey` —
  未装配刀片 `enemy_vtswd_buff_01`, 防护背心 `enemy_vtshld_buff_01`, 冲击式施术单元 `enemy_vtwand_buff_01`(`_spawnLocation` 2 = HIT 점) — 를 그 전투 동안
  (`fxstatus.js KEY_FX` 'boss:heldSword'·'boss:heldVest'·'boss:heldWand'). 추출 목록: 렌더 표 `handed`(天赋의 `…[char]` 버프 템플릿 이펙트 — 이름 규칙으로 고르지만
  템플릿 `enemy_vtmstr_equip_A/B/C[char]` CreateBuff의 `overrideEffectKey`와 같음을 확인, 공식 대조 fx-b). 子代 摄食이 매 타 대상을 다시 고르면(docs/rules/sim.md)
  새 대상 위에도 첫 타에 `_onlyOnce` 타격이 놓이고 앞 대상의 것은 채널 끝까지 남는다(`eskillHit` 대상별 — 클라도 ON_CAST_END까지).
- 확인: `test/render/enemy-fx-layer.test.js`(지속 스킬: `hold` → 3 s 넘어도 그 스킬의 타격, `_onlyOnce` 타격 유지, `enemySkillEnd` 뒤 끝),
  `test/content/enemies_bosses.test.js` 「子代: the nearest operator first…」(sim fx), `Trap` 사망 이펙트 없음(같은 렌더 테스트 `enemy_trap`). [실제 판 이상 없음 2026-10-28]

### 선발 추가 3명 — CN 클라이언트 (2026-10-11)
- 켈시 에스페란타(凯尔希·思衡托)·클레멘티아(克莱门莎)·안젤리나 더 멜로우 위시(予愿安洁莉娜)는 EN 클라이언트에 없어 CN 클라이언트(운영 노트 「CN 클라이언트」)에서
  뽑았다. 도구·형식은 EN과 같고(번들 이름·Unity 버전·LZ4AK 같음), 세 명만 골라 기존 EN 추출물은 건드리지 않았다:
  - 이펙트 번들: `fx_extract.py --game <CN> --cab-index .cache/fx-cab-index-cn.json --bundle kalts2 --bundle clemnt --bundle aglna2`
    (33·27·43개). CAB 색인은 CN 전용 파일(EN 색인은 절대 경로라 따로, 만드는 데 약 17분). 「이따 봐!」 표식 이펙트 `token_aglna2_agairp_01`은
    공용 토큰 팩에서 `--bundle aglna2_token --pack pkgrps/btl_pfb_fx_token_3.ab --match '^token_aglna2_'`.
  - 모드·붙는 자리·소리 신호: `char_modes.py`·`char_points.py`·`char_audio.py --client <CN> --id <세 명>` — 세 파일 모두 세 명만 추가(다른 항목 그대로, JSON 비교).
  - 공격 타이밍: `attack_timing.py`는 `--id`가 없어 CN 전체를 임시 파일(`--out`)로 뽑고 세 명만 `tools/assets/local-attack-timing.json`에 합쳤다
    (CN 값은 EN에서 뽑은 기존 143명과 전부 같았다).
  - 战术锚点 모델: `extract.py TOKEN_SPINES`에 추가, `--only spine/token/<id>`로 그것만 뽑음. `fetch-assets --local-spines`가 디스크에 있는 모델로
    메타데이터를 다시 쓰므로, 이 컴퓨터에 없던 4개(爬行号·风雪之眼 3개)도 CN에서 뽑아 기존 6개 항목이 그대로임을 확인했다. 클립 역할은 upstream 고침
    (`tools/assets/spine.mjs LOCAL_SPINE_ROLES`: Start/Idle/Die가 그림을 숨겨 0초 Default 자세에 머묾 [추정]).
  - 정비 카드 일러스트: `chararts_extract.py --game <CN>/StreamingAssets/AB/Windows --id …`(CN은 새 설치라 번들이 `StreamingAssets`에 있다).
- 자동으로 붙는 것: 공격·스킬 시전·타격·투사체 꼬리·스킬 버프(`modes.json`). 방향별 사본이 있는 오퍼레이터가 14 → 16명(클레멘티아·안젤리나 더 멜로우 위시).
- **CN 클라이언트의 이펙트 컴포넌트는 구조가 다르다**(2026-10-11, 관리자 제보 2건의 원인): 루트 이펙트 컴포넌트(`_spawnLocation` 등, `fx_extract.py root_effect`)는
  EN이 `_subFXDelayConfigs` 뒤 28칸, CN이 30칸 — `_rotateType` 앞에 한 칸(int, 비교한 것 전부 0)과 끝에 한 칸이 더 있어 `_rotateType`부터 한 칸씩 밀린다.
  FollowMountPoint(`mount_point`)는 EN 7칸, CN 9칸 — `_followScale` 뒤에 float 1.0과 int 0. 같은 프리팹을 두 클라이언트에서 읽어 맞춰 봄(이펙트 158개:
  texas2·etlchi·chen3·swire 전부 일치, 마운트: swire·texas2·horn·svash2·etlchi). 그 전엔 CN 추출물의 `spawn`이 `_rotateType` 값이었다(클레멘티아 S3 범위 7 → 2로 읽혀
  몸 높이로 떠 보임 — 제보 「S3 직사각형이 본인 칸과 앞 3칸에 딱 맞아야」). 고친 뒤 CN에서 다시 뽑은 첸 더 던스트릭·스와이어·엔텔레키아·텍사스 디 오메르토사 125개 중
  123개가 EN 추출물과 같다(나머지 2개는 CN 쪽에만 `lineDyn`이 있음 — EN 추출물이 그 필드보다 오래됨). 세 명의 번들을 다시 뽑았다.
- 키트 사건 연결(`fxgame.js pickFx`, 근거 = CN `[uc]projectiles.ab`의 `_mainEffect`·`_effectsWhenReached`와 버프 템플릿(`battle/buff_template_data`)의
  `overrideEffectKey`·`_effectKey`): 클레멘티아 S2 방축선 = `projectile_chr_clemnt_s2_lr`/`_ud`의 `bullet_01`(가로)/`bullet_02`(세로)가 멈출 자리까지 이동,
  소용돌이 = `_s2_range`의 `bullet_range_01`(바인딩 표: `clemnt_s2[emit_projectile]`이 쏘는 그 투사체의 `_mainEffect` — 2026-10-31 확인, `fx-bindings.test.js` FXGAME도 이 키로), 운반 중인 적 머리 위 `mark_enemy`(`clemnt_s2[projectile_hit]`); S3 포격 = `_s3`의
  `Mark_all_01`(3번 파동이 프리팹 안에 있어 포격 하나에 한 번, 시뮬 `lock`; 2026-10-29부터 그녀의 'die'에 지움 — 포탄 `_clearReachedEffectWhenStop`,
  rules/diy.md 「선발 추가 3명」), 시뮬 `blast` 3번은 대체 그림 없음. 켈시 에스페란타 S2 착탄 = `_s2_dmg`/`_s2_heal`의
  `range_damage_01`/`range_heal_01`(적/아군 — 시뮬 `aoe`의 `ally`); S3 비행 = `teleport_01`(떠남 — 바인딩 표: 버프 `kalts2_s_3[disarm]`의 이펙트) + `_s3_2`의 `teleport_trail_01`(날아가는 방향으로
  돌림) + `teleport_end_01`(착지 — 바인딩 표: `CommonAbility/RespawnBorn`의 버프 `kalts2_s_3[respawn_anim]` 이펙트; 2026-10-31 정리). 안젤리나 더 멜로우 위시 S2 = `aglna2_s_2[flying]`의 방향별 활공 꼬리·`fly_range_01`(吟唱 동안), `[chant_end]`의
  `fly_end_01–03`; 「이따 봐!」 표식 = `token_aglna2_agairp_01`. 이 프리팹들은 `KIT_OWNED` — 이름 규칙(`_range` 루프)이 시전자에게 또 틀던 것을 막는다.
  시뮬 쪽은 fx 내용만 늘었다(`aoe.ally`, `disappear.tx/ty/t`, `dash.chant`; golden 그대로). 디버그 아레나에서 확인: S2 방축선·적 표시, 켈시 S2·S3, 안젤리나 S2
  (클레멘티아 S3 포격은 침식 폭발이 필요해 화면 확인 못 함).
- 안 붙였던 것(켈시 S3 待投放 오퍼레이터의 `teleport_02`·머리 위 표시 `[indicator_fx]`, 클레멘티아 `mark_01`/`mark_02`)은 2026-10-21에 붙임 → 아래
  「안 나오던 공식 이펙트 메우기 … (2026-10-21, 이펙트 묶음 D)」.
- (2026-10-11 뒤) 안젤리나 더 멜로우 위시 S3 비행: `aglna2_skill_03_fly_trail_01` + `aglna2_skill_03_buff_right_01`/`_left_01`이 sim fx `aglnaFlight` 켜기~끄기 동안
  붙는다. 「이따 봐!」 표식 유닛은 몸이 없어(프리팹 `EmptyAnimator`) 이펙트만 그린다 → `diy.md` 「안젤리나 더 멜로우 위시 S3 이동 · 「이따 봐!」 표식」.
- (2026-10-12) 안젤리나 더 멜로우 위시 S2 활공 꼬리·`fly_range_01`은 吟唱 내내가 아니라 **모델이 끝점에 닿을 때까지**(`dash.t`)만 붙는다 — `[flying]`은
  투사체 `projectile_chr_aglna2_s2_fly`가 출발할 때 만들고(이벤트 5) 도착할 때 끝낸다(이벤트 3), 두 이펙트는 그 파생 버프. 모델이 날아가므로 꼬리도 모델을 따라간다
  → `diy.md` 「안젤리나 더 멜로우 위시 S2 활공 모션」.
- (2026-10-12, 관리자 제보 「바닥 타일에 붙는 이펙트가 오퍼와 함께 움직임」) 활공 중에는 **모델만** 날아가고 유닛(엔티티)은 제 타일에 있다. 그래서
  FollowMountPoint 없는 이펙트는 타일에 남는다: `fly_range_01`(`_spawnLocation` 5, 땅 위 줄기 — x −0.5~4.3, `_mainDir` RIGHT·FOUR_DIRECTION)은 출발 타일에
  고정하고 활공 방향으로 돌리며 [추정: 투사체의 진행 방향으로 재생], 발밑의 스킬 버프 `aglna2_skill_02_buff_01` 등 유닛에 붙은 다른 이펙트도 `glideS`의 타일에
  둔다(`fxgame.js` `ex`/`ey` — `lifted`의 땅·몸·이륙 갈래 모두) [추정: 클라이언트 Effect는 모델이 아니라 엔티티에 붙음]. 마운트 이펙트(활공 꼬리,
  `buff_weapon_01/02`, `fly_end_01–03`)는 모델 위 점을 따른다. 실제 판(Windows Chrome)에서 위치 기록으로 확인: 모델 (7,9)일 때 `fly_range_01`·`buff_01`은 (3,9).
  참고: 빈 캐시에선 꼬리·`fly_range_01`이 활공 0.67 s 안에 다 받아지지 않아 안 보일 때가 있다(미리 받기 없음, 그대로).

### 선발 추가 酒神 — EN 클라이언트, 지금 절차 그대로 (2026-10-26)
- 새 시즌에 오퍼레이터가 늘 때를 대비해, 선발 하나(트라고디아 `char_1042_phatm2`, `diy.md` 「선발 추가 酒神」)를 지금 절차대로 넣으며 이펙트 손작업이 얼마나
  드는지 본 기록. EN 클라이언트에 모델·그림·이펙트 번들이 모두 있어 CN 클라이언트는 쓰지 않았다.
- 추출(위 「선발 추가 3명」과 같은 도구, 다른 오퍼레이터 항목은 그대로 — 전부 JSON 비교):
  - 이펙트: `fx_extract.py --bundle phatm2`(33개). 소환물 이펙트는 공용 팩 `pkgrps/btl_pfb_fx_token_0.ab`에서 `--bundle phatm2_token --match '^token_encdool_'`
    (5개) — 프리팹 이름에 오퍼레이터 코드가 없다(`token_encdool_*`). 迷狂牢笼의 모습 `phatm2_skill_03_prison_01`은 그녀 번들에 있다.
  - `char_modes`·`char_points`·`char_audio`는 `--id`, `attack_timing`·`op_projectiles`·`skill_cast`·`skill_hud`는 `--out` 임시 파일에서 그녀 것만 합침
    (EN 값은 기존 144명·293개 스킬과 전부 같았다). `fx_bindings`·`anim_keys`는 `--cn`을 함께 줘야 CN 전용 선발 둘이 빠지지 않는다.
  - 本能的召唤 모델: `extract.py TOKEN_SPINES`, `--game`은 번들 뿌리(`…/StreamingAssets/AB/Windows` 또는 `…/PersistentData/Bundles`; `Arknights_Data`를 주면
    「not found」). 迷狂牢笼는 프리팹에 Spine이 없다(「이따 봐!」 표식과 같음).
  - 버프 템플릿 표(`build-fx-templates.mjs --offline`)가 그녀의 두 줄을 얻음, `build-fx-plays.mjs`.
- **저절로 붙은 것**(`modes.json`·바인딩 표 그대로): 평타·S1~S3 시전과 타격, S1 두 타격 묶음, S2·S3 버프·S3 범위, 등장, 堕梦 범위 표시(`phatm2_range_01`,
  기본 모드 `attach`), 소환물 등장(`token_encdool_birth_01`).
- **손으로 연결한 것**(근거 = 바인딩 표의 키, 렌더 코드 약 60줄):
  - 迷狂牢笼 모습: `token_phatm2_mndclv[passive]`의 `phatm2_skill_03_prison_01`을 牢笼이 서 있는 동안(`fxgame.js pickFx 'summon'` — 「이따 봐!」 표식과 한 표 `SUMMON_LOOK`).
  - 本能的召唤 범위: 소환물 프리팹의 재능 능력(`Others/Direction/Talents/1`, 诱导)이 `_attachEffects`로 `token_encdool_skill_02_range_01`을 쥔다.
    `char_modes.py token_auras`가 이것을 소환물 `aura`로 읽게 고쳤다 — 있는 렌더(`tokenAura`)가 전투 시작 배치 때부터 붙인다. 이런 소환물은 지금 그녀 것뿐.
    [추정: 그 능력의 시전은 소환물이 서 있는 내내]
  - 유인 표시: `token_phatm2_encdool_target`의 `token_encdool_skill_02_debuff_01`을 유인 시간(`t`) 동안 적에게(`pickFx 'lure'`).
  - 퇴장: `token_phatm2_encdool_kill`(ON_BUFF_FINISH)의 `token_encdool_skill_02_range_02`를 선 자리에(`pickFx 'aoe'`, `phatm2:call`).
  - 퇴장 틱: `phatm2_s_2[damage]`(ON_BUFF_TRIGGER)의 `phatm2_skill_02_debuff_hit_01`을 맞은 적에게(`kitofficial.js hit`). 이름 규칙이 이것을 S2 타격으로도
    잡아 `KIT_OWNED`에 넣었다(牢笼 모습도).
  - S1 속박 표시: `phatm2_s_1[unmove]`의 `phatm2_skill_01_debuff_01`(`fxstatus.js SOURCE_FX.bind`, 땅 위 — `spawn` 5). 처음엔 `modes.json`의 `targetBuff`로
    붙을 줄 알았으나 안 나왔다: 속박 표시는 상태 표가 그린다.
- **렌더 공통으로 고친 것**(2026-10-26, 공식 클라에서 확인):
  ① 공격 능력의 `_castTargetEffects`(조준 표시 `phatm2_attack_hit_aim_01`·`_skill_02_`·`_skill_03_`)가 안 나왔다 — 모드 `hit` 목록 세 번째라 타격 이펙트
  상한(`MAX_HIT_FX` 2)에 잘렸고, 나왔더라도 타격 때였다. `CastTargetEffectOptions`는 시전 이펙트(`CastEffectOptions`)의 하위로 `_startEvent`에 시전 대상마다 켜진다
  (`PlayEffect`). → `char_modes.py cast_target_timing`이 그 시점을 `castOpt`에 `t: 2`로 쓰고(바뀐 것: 그녀와 실버애쉬 더 레인프로스트 `svash2_attack_hit_01` 둘뿐),
  `fxgame.js castTgtFx`가 ON_CAST_START인 것을 타격 목록에서 빼 휘두름 시작에 그 휘두름의 대상(6번째 칸 — 공격의 첫 대상) 위에, 없으면 지난 공격 대상, 그것도
  없으면 타격 때 첫 대상 위에 튼다 [추정: 시뮬레이션의 주 대상 = 시전 대상]. 능력 재생 속도, 루프형(S3 `o` 0)은 시전 끝까지. ON_SPELL_ON인 실버애쉬 더 레인프로스트
  것은 그대로 타격과 함께. 플레임테일(일반 오퍼레이터)의 세 번째 hit는 이것이 아니다 — `Attack`과 재능 상태별 `Attack_T1`/`_T1+` 능력의 타격이 한 목록에
  섞인 것(관리자 노트의 열린 항목).
  ② 셰이더 `Torappu/Particles/ZDistort/Disturb(CustomData)`(그녀 프리팹 10개, 추출된 이펙트 전체에서 그녀 것뿐): 픽셀 단계는 `Ram/Disturb(CustomData)`에서 채널
  선택을 모두 기본값(메인·`_RamTex` rgba, 노이즈·디졸브 .r)으로 둔 것과 같고 상수 자리도 같다 — 플레이어의 이름 규칙이 이미 그렇게 그렸다. 다른 것은 정점
  단계뿐: 화면 위치는 그대로 두고, 깊이를 월드 점을 카메라 기울기(√3)대로 `_BaselineZ` 평면까지 옮긴 점의 것으로 쓴다(평면 아래로는 안 내려감) — 바닥에 깔린
  것처럼 깊이 시험을 받는다. `_ZTest` 0인 재질(타격들)에는 차이가 없고, 4인 5개(S2·S3 버프, S3 범위, 迷狂牢笼)만 해당. → `fxplayer.js` `uZFlat`: 이 정점의
  시선이 평면(이펙트 자기 바닥 + `_BaselineZ`, 추출 재질은 모두 0)과 만나는 점의 깊이, 바닥 자르기(`uFloor`) 없음 [추정: 클라의 고정 기울기 대신 이 카메라의
  시선; 평면을 낮은 바닥 대신 이펙트의 바닥으로 — 고지대 오퍼레이터의 버프가 자기 칸 가림막에 가리지 않게]. `fx_coverage.py SHADERS_CHECKED`에 넣음.
  나머지 변형 셋도 같은 짜임(2026-10-26 셰이더 대조): `ZDistort/Additive`·`/AlphaBlend`는 `Particles/Additive`·`/AlphaBlend`에서, `ZDistort/Dissolve(CustomData)`는
  `Dissolve/Dissolve(CustomData)`에서 채널 선택(`_MainTexChannel`·`_DissolvTexChannel`)만 뺀 것(메인 rgba, 디졸브 .r)이고, 패스 상태(컬링·깊이 쓰기·블렌드)도
  같으며, 정점 단계는 위와 같은 `_BaselineZ` 평면 깊이다 — `uZFlat`을 `ZDistort/` 전체로, `SHADERS_CHECKED`에 셋을 더함. 추출된 기본 스킨에는 아직 이 셋이 없어
  지금 그림은 그대로(새 시즌 후보 호시구마 더 브리처 S2·S3 버프, 윈드스쿠트 `wscoot_buff_03`, 타락사쿰 프리팹 3개가 쓸 것; `Dissolve(CustomData)`는 스킨에만).
  확인: `test/render/fx-particle-modules.test.js` 「ZDistort」 [화면 미확인: 그 오퍼레이터들을 추출할 때].
  확인: `test/render/fx-round2.test.js` 「cast-target effects」, `test/render/fx-particle-modules.test.js` 「ZDistort」, 이벤트 골든 diy-012·013에 조준 세 줄,
  Windows Chrome 디버그 아레나(평지)에서 평타 30·S2 45·S3 19회 조준 재생(휘두름 시작에), 페이지·콘솔 오류 0. 고지대·실제 판 [화면 미확인].
- **S1 밤의 메아리 조준 — 스킬 능력의 시전 대상 이펙트**(2026-11-11, 공식 클라에서 확인): 스킬 프리팹 `skchr_phatm2_1`의 `_castTargetEffects`
  (`phatm2_skill_01_hit_aim_01`·`_hit_02_aim_01`, 둘 다 ON_CAST_START·한 번)는 위 ①과 같은 `CastTargetEffectOptions`인데 모드 공격이 아니라 스킬 능력에 있어
  `modes.json skills[0].target`(타격 쪽)에 섞여 있었다. S1은 「다음 공격」 스킬이라 시뮬이 `skill` 켜짐 → 같은 틱에 그 공격의 `swing` → 0.5초 뒤 두 번 타격을 내는데,
  렌더는 스킬 켜짐 순간의 피해를 `PENDING_S`(0.02초) 동안 기다려 조준을 붙이려다 놓쳤다(아레나에서 안 나옴, 골든 판에서는 같은 틱의 다른 피해에 주인 없이 붙음).
  → `char_modes.py skill_effects`가 스킬 능력의 ON_CAST_START 시전 대상 이펙트를 `castTgt`(시점은 `castTgtOpt`)로 따로 적고 `target`·`shotHit`에서 뺀다
  (전체 다시 뽑기에서 바뀐 것은 그녀 하나). `fxgame.js skillCastTgtFx`가 스킬이 켜진 휘두름 시작에 그 휘두름의 대상(없으면 지난 대상) 위에 틀고, 이름 규칙은
  `castTgt`를 시전자에게 틀지 않는다(`fxmap.js activationEffects`). 같은 꼴의 장치 스킬 설치형 크레인 `sktok_sleep`(`trap_031_sleep`)·변격 위셔델 `sktok_izwsdl`
  (`trap_305_izwsdl`)은 이 모드에 나오지 않아 잇지 않았다. 확인: `test/render/skill-cast-target-fx.test.js`(연결·이름 규칙을 하나씩 되돌리면 실패), 이벤트 골든
  diy-012·013의 조준 두 줄이 `- spawn … → enemy`에서 `char_1042_phatm2 attackHit … → foe`로. [화면 미확인: 아레나 2배속]
- 확인: Windows Chrome 디버그 아레나(정예·RIT-X, 스킬마다 약 50초, 재생된 프리팹 이름 기록) — S1 속박 표시 10회, S2 소환물 등장·범위·유인·퇴장 2회·틱 24회,
  S3 범위·버프·牢笼 1회, 페이지 오류 0. 실제 판(전투 화면의 위치·크기·방향)은 아직.

### 선발 추가 토스카·탈룰라 — CN 클라이언트 10-23 갱신 뒤 (2026-11-01)
- 토스카(冻河 `char_4244_tocka`)·탈룰라(塔露拉 `char_4247_oxi`)는 CN 클라이언트에만 있다(규칙 `diy.md` 「선발 추가 토스카」·「선발 추가 탈룰라」).
  절차는 위 「선발 추가 3명」·「선발 추가 酒神」 그대로, 다른 오퍼레이터 항목은 그대로(전부 JSON 비교):
  - CN CAB 색인을 다시 만듦(13,581개 — 10-23 갱신으로 `anon/*.bin` 이름이 바뀜) → CN 추출 JSON 골든 12개 그대로.
  - 이펙트: `fx_extract.py --client cn --bundle tocka --bundle oxi`(33·17개). 모드·붙는 자리·소리는 `--id`, 공격 타이밍·투사체·스킬 시전·스킬
    HUD는 `--out` 임시 파일에서 두 사람 것만 합침(CN 값은 기존 147·145·192·299·308개 항목과 전부 같았다). 버프 템플릿 표(`build-fx-templates.mjs`)를
    먼저, 그다음 `fx_bindings.py --cn`·`build-fx-plays.mjs` — 바인딩 표는 템플릿 표의 키로 투사체를 찾으므로 순서가 바뀌면 템플릿이 쏘는 투사체
    (`projectile_tocka_s3_effect`, `projectile_chr_oxi_s_3_heatwave`)가 빠진다.
  - 데이터를 다시 만들어(`build-data --offline`) 두 사람이 공식 공격 타이밍(`attackAnim`)·투사체(`shot`)를 얻음 — golden `diy-013`~`015`만 이동.
  - 같은 날 뒤: 표 하나에 모든 오퍼레이터를 쓰는 네 도구(`attack_timing.py`·`op_projectiles.py`·`skill_cast.py`·`skill_hud.py`)가 EN 클라를 먼저,
    EN에 없는 것은 CN 클라(`SP_CLIENT_CN`, `client_path.py clients`)를 읽고, 두 클라 어디에도 없는 항목은 앞 실행의 줄을 남긴다(`kept`) —
    EN만으로 다시 돌리면 CN에만 있는 오퍼레이터 줄이 지워지던 것(시뮬은 golden이 잡지만 이펙트·소리 쪽은 못 잡음). 이제 위처럼 손으로 합치지 않는다.
    스킬 번들도 다른 번들처럼 `PersistentData`(핫업데이트) 쪽을 먼저 읽는다(`char_modes.py skill_bundle`). `test/local-extract.test.js`가 모든 선발의
    네 표 줄을 확인한다. 그렇게 다시 뽑자 손 합치기 때 빠졌던 안젤리나 더 멜로우 위시·클레멘티아의 스킬 시전 6개·투사체 줄이 들어왔다(`diy.md`
    「선발 추가 3명」).
- **CN 클라 10-23 갱신에서 바뀐 것**(추출 누락 보고가 처음 보인 줄, 모두 공식 클라에서 확인):
  - 셰이더 `Particles/AlphaBlend`·`Ram/Disturb(CustomData)`(Particles-L2D 사본도)·새 셰이더 `Ram/VertexDisturb(CustomData)`의 패스가 원본 혼합
    계수를 재질의 `_PremultiplyAlpha`에서 읽는다(기본 5 SrcAlpha; EN은 고정 SrcAlpha). 1(One)이면 픽셀 단계가 「`_PremultiplyAlpha` < 1.5」
    갈래로 색 × 2 × 알파를 낸다(premultiplied over). 두 사람 재질 28개가 1 — `fxplayer.js renderState`·`uPremulX2`. EN 재질은 모두 5거나 없음.
  - `Ram/Disturb(CustomData)`의 디졸브 채널 선택 `_DissolvTexChannel`(0 r · 1 g · 2 b · 그 밖 a; EN 셰이더에도 있으나 EN 재질은 모두 0): 토스카
    타격 재질 5개가 3(a) — `uDisChan`. 다른 채널 선택(`_MainTexChannel`·`_RamTexChannel`·`_DisturbTexChannel`)은 두 사람 재질이 모두 기본값.
  - `Ram/VertexDisturb(CustomData)`의 정점 단계: 정점마다 객체 공간에서 (`_VertexDisturbTex`(U·V 속도로 흐름) − 0.5) × `_VertexDisturbWeightTex`.r
    (없으면 흰색) × `_VertexDisturbIntensity`, `_NormalDisturb` > 0이면 법선 방향 × `_NormalDisturbIntensity`만큼 움직인다. 쓰는 재질은 탈룰라
    S3 簇火 `oxi_skill_03_trail_01`의 하나뿐이고 세기 (0, 0, 0)·법선 0.03 → 0.015 객체 단위 미만, 판에서 1픽셀 아래라 그리지 않는다(추출 메시에
    법선도 없음). 픽셀 단계는 `Ram/Disturb(CustomData)`에서 채널 선택을 뺀 것.
  - `ProjectileEffect`에 `_delayToPlay`가 생겨(`_delayToFinish` 앞, 50개 모두 0) 원시 읽기 대비책이 한 칸 밀린 배치도 알아본다.
  - CN에만 있는 `PauseEffectIfCharMenuNotOpen`(`_buffKey`·`_targetType`): 토스카 S1·S2 효과가 걸린 아군 표시 `tocka_skill_01_buff_02`·
    `_skill_02_buff_02` — 오퍼레이터 메뉴가 열려 있지 않으면 멈춤(= 안 보임). 이 모드 전투엔 그 메뉴가 없어 늘 멈춤(노드 `pauseMenu`) [추정·CN: 클래스 이름으로].
  - 탈룰라 S3 타격 `oxi_skill_03_hit_01`은 입자계 모두 `playOnAwake` 꺼짐 — `ParticleEffect.DoPlay`가 첫 입자계를 자식과 함께 `Play(true)`로 틀므로
    상관없다(플레이어가 하는 것과 같음).
- 저절로 붙은 것(`modes.json`): 토스카 평타 시전(방향별 사본 `_up`·`_down` — 방향별 사본이 있는 오퍼레이터 16 → 17명)·타격·투사체 꼬리, S3 모드의
  시전·타격·꼬리·`attach`(`tocka_skill_03_buff_05`·`_06`), S1·S2 시전. 탈룰라 평타 시전·타격, 등장(`oxi_birth_01` + 그 안의 `oxi_birth_02`),
  S1~S3 시전·S1·S2 대상 타격, S2·S3 버프.
- **손으로 이은 것**(2026-11-01, 근거 = 바인딩 표의 키 — `cite`, `fx-bindings.test.js`가 대조; 그 전엔 이름 규칙이 토스카의 S1·S2·S3 버프와
  발동형 효과 시작을 스킬 동안 그녀에게 틀고 탈룰라 S2 중첩은 스킬 순간만 보였다). 공식 클라에서 확인한 키:
  - 토스카 아군 쪽 버프(`fxstatus.js KEY_FX`, 시뮬의 보이는 버프): 屏障 `tocka_s1[shield]` → `tocka_skill_01_buff_01`, S2 공격 속도
    `tocka_s2[auto_skill]` → `_02_buff_01`, S3 공격력 `tocka_s3[bonus]` → `_03_buff_04`(아군과 그녀 — 템플릿의 BUFF_OWNER·BUFF_SOURCE 두 줄).
    S3 효과가 다녀간 표시 `tocka_s3[trigger_effect_a|b|c]`(UNIQUE·INFINITY, 템플릿 `empty`) → 1·2·3번째 도착에 `_03_buff_01`·`_02`·`_03`을 더해 셋
    다 남김(시뮬 버프 `tocka:visit`의 `fx` = 도착 횟수, 그녀마다 하나).
  - 발동형 효과를 걸 때(`kitofficial.js 'tockaFx'`, 키트 사건): 각 `[trigger]`의 ON_BUFF_START CreateEffect — S1 `tocka_skill_01_buff_02_start_01`,
    S2 `_02_buff_02_start_01`, S3 `_03_buff_start_02`(`_constDirection` UP). S2는 투사체 `projectile_chr_tocka_s2`로 닿으므로 그 `_effectsWhenHit`
    `tocka_skill_02_hit_01`도(꼬리 `_mainEffect`는 없음 — 날아가는 동안 아무것도 안 그림). 발동형 효과 버프가 쥔 `tocka_skill_01_buff_02`·
    `_02_buff_02`는 위의 `PauseEffectIfCharMenuNotOpen`으로 늘 멈춤이라 안 그린다. 바인딩 표가 S2 투사체를 몰랐던 것: 능력의 `_actions`(직렬 JSON
    문자열) 안의 EmitProjectile `_projectileKey`를 `fx_bindings.py strings`가 읽지 않았다 — 고친 뒤 새 행 5개(이것과 켈시 에스페란타 S2 후속
    투사체 둘의 `_effectsToTargetWhenStart` 넷 — 이미 손으로 이어 둔 것), 없어진 행 0.
  - S3 효과의 이동(`'tockaMove'`): `tocka_s3[trigger]` ON_BUFF_TRIGGER의 EmitProjectile `projectile_tocka_s3_effect`(`_mainEffect`
    `tocka_skill_03_buff_trail_01`, AdvancedMovement 6칸/초)가 새 주인에게 — 출발은 떠나는 아군의 HIT 점 [추정·엔진: 강제 발동한 버프 노드의 SOURCE를
    그 버프의 주인으로 봄]. 버프는 바로 옮겨 가고(CreateBuffUseAbilitySelector) 투사체는 그림만(`kitofficial.js` `fly` + `from` 칸, `fxgame.js planShots`).
    속도는 추출 기록에서(2026-12-16): `op_projectiles.py buff_emits`가 스킬 `skchr_tocka_3`의 `emits['tocka_s3[trigger]']`(`projectile_tocka_s3_effect`,
    HIT, `start` TARGET, 속도 6)를 적고 `build-data.mjs opShot`이 `shot.emits`로 펴면 키트(`op-tocka.js s3Apply`)가 그 `speed`를 사건에 싣고
    렌더가 그것으로 날린다(기록이 없으면 키트가 멈춤). 전: 렌더의 손 값 `fly: 6`(한 사실 두 곳). 재발 방지: `test/content/op_tocka.test.js` 「S3: when
    the holder starts its skill」(사건의 `speed` = 기록 — 키트에서 `speed`를 빼 실패를 봄).
  - 재능 1 치유: 치유 사건의 순간 `tocka_t1[heal_core]`(ON_BUFF_START `tocka_heal_01_hit_01`, `kitofficial.js 'hit'`).
  - 재능 2 공격: 공격 묶음(AbilityFirstSucceedGroup)의 첫 자식 `T2Attack`은 자기 검증기(`SelfConditionalValidator`, 그녀의 `tocka_t2[aoe_mark]`)가
    맞을 때만 나간다 → `char_modes.py mode_parts`가 이런 자식을 `talentAtk[mode]['T2Attack']`(꼬리 `tocka_attack_02_trail_01`, 타격
    `tocka_attack_02_range_01`)로 적고, 키트가 그 휘두름에 신호 `T2Attack`을 단다(`modePart`가 꼬리·타격을 바꿈). 타격은 주 대상에만
    (`_onlyPlayHitEffectOnTraceTarget` — 휩쓸린 적은 'atk'가 없어 원래 안 틂). 검증기 필드는 FilterBuffTargetValidator와 같아 구조로 가림: 모드
    `Body/Attack`이 묶음(`_abilities`)이고 자식의 Selector가 버프를 요구(`_buffs`, `_excludeKey` 0). EN 전체 + CN 다섯 명 다시 뽑아 바뀐 것은
    토스카 한 명(안젤리나 더 멜로우 위시의 `skillEnd`는 10-29에 생긴 필드가 CN에서 처음 채워진 것이라 이번에 넣지 않음 — 관리자 노트의 열린 항목).
  - 탈룰라 발자국(`'zone'`, 칸마다 `slot`): TimedTileLeaseAbility `oxi_fire_field_lease`의 `_effectKey` `oxi_buff_01`을 그 칸에 잡은 시간 동안 — 다시
    잡으면 키트가 사건을 또 보내 시간을 새로 채움(키트의 다시 잡기 규칙 그대로, 그 규칙의 추정 표시는 `diy.md`). 대체 `zone`은 안 그림.
  - 탈룰라 奥术(`'stacks'`의 `n`·`max`): 쌓이는 버프 `oxi_t_1_arcane_stack`(STACK, 효과 하나) `oxi_buff_02`를 1층부터, `oxi_t_1_arcane_full_fx`
    `oxi_buff_03`을 가득 찬 순간(`oxi_t_1_arcane_manager`의 GE 줄)부터 다음 평타가 한 층 지울 때까지(`oxi_t_1_attack_completed` FinishBuffsById).
  - 탈룰라 S2 중첩: 시뮬 버프 `oxi_s_2_stack`(보이는 버프)이 남은 동안 그 버프의 `oxi_skill_02_buff_01`(`fxstatus.js KEY_FX` `keyed`).
  - 탈룰라 S3 簇火(`'oxiWave'` 물결 하나에 줄 a..z, `fxgame.js pickFx`): 줄마다 `projectile_chr_oxi_s_3_heatwave`의 `_mainEffect` `oxi_skill_03_trail_01`이
    시뮬의 출발 `s`에서 끝 `to`까지 `wave_speed`로, 가는 쪽으로 돌려; 그 줄이 터지면(`'blast'`에 물결·줄 번호) 꼬리는 그 자리에서 끝나고(`finishShot`)
    `oxi_skill_03_hit_01`. 대체 `blast`는 안 그림. [추정·화면: 땅 높이 — 출발점·방향의 추정 표시는 `diy.md`]
    적응 부하 단계 3에서도 그린다(2026-11-14, [#13](https://github.com/LazyDeltaLima/Myeongto-Replica/issues/13)): 단계 3이 빼는 것은 그때 일반 공격의
    공식 이펙트뿐이었는데(같은 날 그것도 없어짐, `render.md` 「적응 부하 단계」) 簇火 꼬리는 단계 3이면 통째로 건너뛰었다. 길고 붐비는 보스 라운드는 뒤로 갈수록 단계 3에 머물러,
    7초쯤의 첫 시전은 보이고 80초 뒤 두 번째 시전부터 簇火가 안 보였다(폭발만 나옴 — 플레이 제보 「보스방에서 S3 두 번째부터 이펙트가 안 보임」).
    확인: `test/render/oxi-wave-fx.test.js`(단계 0·2·3, 단계 3 줄은 고치기 전 코드에서 실패 확인). 아레나는 보기가 9개를 넘지 않아 단계가 안 올라
    단계 3은 화면으로 재현 못 함 [화면 미확인: 실제 보스 라운드 두 번째 시전].
    같은 식으로 스킬 것까지 거르던 오퍼레이터 관문 전부(독수리·사슬·스킬 탄·키트 계획 탄·스킬 모드 시전·궤적·드론)도 고침: `render.md` 「적응 부하 단계」.
  - 이름 규칙이 틀던 것을 `KIT_OWNED`로 막음: 위 프리팹 전부, 바인딩 없는 `tocka_skill_03_buff_start_01`·`_03`·`oxi_skill_02_buff_02`.
  - 확인: `fx-bindings.test.js`(UNPLAYED에서 다섯 줄 빠짐 — 이제 틂), `kit-event-fx.test.js`, 이펙트 이벤트 골든 diy-013~015만 이동(위 줄들이 아군·적·땅에
    생김, 그녀에게 틀던 skillBuff·skillStart 줄 빠짐).
- 클립 키 todo J는 2026-11-01에 `data/assets.json`에 반영(`diy.md` 두 절의 자산 줄). 같은 재생성이 eea296146에서 뽑아 둔 두 사람의 CN 소리 신호도
  처음 매니페스트에 실음(토스카 모드별 신호, 탈룰라 타격 `p_imp_xtlfgbw_h` 등 — 소리 규칙은 `audio.md`).
- 탈룰라 S2 시전 동안 평타 멈춤(`_switchToState` 1)은 위 CN 스킬 시전 표로 이미 엔진이 처리한다(시뮬 규칙, `diy.md` 「선발 추가 탈룰라」).
- 화면(2026-11-01, Windows Chrome 디버그 아레나, 정예·샌드백 공격, 스킬마다 약 60초, 재생된 프리팹 이름을 셈): 토스카 S1 屏障·발동형 효과 시작 6회,
  재능 2 꼬리 6·범위 타격 12회, S2 시작 5·공격 속도 1회(자기에게), S3 모드 시전·타격 30회; 탈룰라 발자국 4–5, 奥术 `_02`·`_03` 각 1, S2 중첩 6,
  S3 簇火 꼬리 98·타격 16회. 페이지·콘솔 오류 0. [화면 미확인: 아군 쪽(토스카 S3 효과 이동·다녀간 표시·재능 1 치유·다른 아군에게 닿는 S2) — 아레나는
  오퍼레이터 하나; 실제 판의 위치·크기]

### CN 번들 이름 해시 — 번들을 이름으로 찾는 곳은 하나 (2026-12-02, 공식 클라에서 확인)
- 26-11-27 CN 클라부터 번들 이름에 6자리 해시가 붙는다(`battle/prefabs/effects/caledo.e68f03.ab`, `charpack/char_4169_caledo.f57596.ab`,
  `[uc]skills`·`[uc]projectiles`·`config/buff_template_holder`도 — 목록 16,023개 중 9,801개). 지금 번들 목록은
  `PersistentData/Bundles/hot_update_list.json`의 `abInfos[].name`이고, 목록에 없는 파일이 남는다: `PersistentData`에 해시 없는 옛 사본 166개,
  `StreamingAssets`에 옛 해시 63개. EN 클라는 아직 해시가 없고 목록 밖 파일도 없다(2026-12-02 두 클라를 다 훑음).
- 추출 도구는 번들을 해시 없는 이름으로 부르고, 어느 파일인지는 `tools/local-extract/client_path.py`의 `bundle`·`bundle_copies`·`bundle_glob`·
  `bundle_files`만 정한다: 목록의 이름이나 그 이름에서 해시를 뺀 것으로 찾고, 같은 이름이 두 폴더에 있으면 `PersistentData`(핫업데이트) 먼저,
  목록에 없는 파일은 읽지 않는다(목록이 없는 옛 설치는 전처럼 두 폴더 전부). CAB 색인(`fx_extract.py build_cab_index`, `scene_extract.py`)도
  목록 밖 파일을 건너뛴다(`is_current_bundle`). 도구의 `--game`·`--client`에 번들 폴더(`…/StreamingAssets/AB/Windows`)를 줘도 그 위의
  `Arknights_Data`로 두 폴더를 다 본다(`client_root`).
- 고치기 전에는 실제 CN 경로로 CN 단계가 비거나(`add_operator.py` 「No client has the charpack」, CN 추출 JSON 골든 4/12) 낡은 사본을 읽었다.
  고친 뒤 실제 CN 경로로 CN 추출 JSON 골든 12/12, EN 36/36, `add_operator.py --id char_4169_caledo --dry-run`이 charpack·effects `cn`.
  해시 없는 이름을 덧붙인 링크 폴더(연구 노트의 우회)는 이제 필요 없다.
- 재발 방지: 원인 제거 — 번들 이름을 파일로 바꾸는 곳은 `client_path.py` 하나; 다른 도구가 번들 폴더 경로에 이름을 직접 붙이면
  `test/local-extract.test.js` 「client_path.py bundles by name」이 실패한다.

### 투사체 꼬리 끝내기 — 착탄 뒤 늦게 사라짐 (2026-10-11, 사용자 제보 「언더플로우·애쉬락 투사체가 적에 닿은 뒤 늦게 사라짐」)
- 원인: 날아가는 공식 꼬리(투사체의 `_mainEffect`, 위 「투사체 꼬리」)가 도착하면 `fxgame.js stepTrails`가 `stop()`(방출만 멈춤)만 하고, 인스턴스는 남은 입자가
  다 죽을 때까지 그 자리에 남았다. 언더플로우 평타 `udflow_attack_01_trail_01`의 탄 `bullet`은 수명 5초·반복·1개짜리 입자라 대상 위에 최대 5초,
  애쉬락 `ashlok_attack_01_trail`/`ashlok_skill_02_trail`은 포탄 메시 `gonggaoban`이 불꽃(`xindian`, 수명 ≤ 1.5초)이 다 죽을 때까지 남았다.
- 공식(EN 클라, 아래 메서드는 켜진 Lua 핫픽스 목록에 없음): 투사체가 멈추면 `Projectile.OnProjectileStop` → `ClearMainEffectIfNot`
  → `Effect.FinishMe`. 꼬리의 루트 컴포넌트는 `ProjectileEffect`(추출 프리팹 202개, CN 11개 — `fx_extract.py PROJECTILE_EFFECT_SCRIPT`)이고
  `OnFinish`가 ① `Awake`에서 잡은 첫 파티클 시스템(`GetComponentInChildren<ParticleSystem>` — 활성인 것 중 깊이 우선 첫 번째)을
  자식째 `Stop(true)`(방출만 멈춤), ② `_inactiveOnFinish` 노드를 모두 `SetActive(false)`(탄두·포탄·화살촉 등 — 그 아래 입자도 같이 사라짐). 그리고 풀이
  `delayToRecycle` = `_delayToFinish`(`get_delayToRecycle`)초 뒤 이펙트 전체를 거둔다(0이면 바로). 나머지 꼬리·입자는 그동안 계속 돈다.
  `_clearMainEffectWhenReached`가 꺼져 있어도 멈출 때 같은 경로다.
- 값(직렬 필드 순서 — 이름 뒤 `_bodyTransofrm` PPtr, `_subFXDelayConfigs`, 그다음 `_resetMainDir`·`_mainDir`·`_rotate180Y`·`_randomAngle`·`_delayToFinish`·
  `_allowAutoReuse`·`_preloadCnt`·`_flipIfLeft`·`_inactiveOnFinish`·`_inactiveOnHit`; EN·CN 같음): 202개 중 `_delayToFinish` 0.5초 154개, 0초 23개, 1.0초 19개,
  그 밖 1.2·0.35·0.2·0.1(언더플로우)·0.8·3.0초 하나씩. `_inactiveOnFinish`가 있는 것 108개. `_inactiveOnHit`은 0개.
- 고친 것: `fx_extract.py projectile_effect`/`off_on_finish` → 프리팹 `finish`(기존 ParticleEffect `_delayToFinish`와 같은 키)·`offFinish`(노드 번호),
  `--finish-only`가 이미 뽑은 프리팹에 둘 다 쓴다(`--index`도 받음). `fxplayer.js FxInstance.finishMain`(첫 시스템 정지 + `offFinish` 노드 끔·그 입자 제거, 다시 켜지지 않음),
  `fxgame.js finishShot`(finishMain 뒤 `finish`초 뒤 `stop(true)`, 없으면 바로) — 도착한 꼬리(`stepTrails`: 오퍼레이터·적·르무엔 S3 포탄), 토가와 사키코 음표(`endNote`),
  켈시 에스페란타 S3 비행(`shotEnd`). 케이퍼 부메랑(돌아오면 바로 끝, `_delayToFinish` 0)·라플란드 더 데카덴차 늑대(버프로 붙음)는 그대로.
- 영향(바인딩된 꼬리가 예전에 공식보다 늦게 사라지던 것 — 남은 입자 수명 기준 추정 ≤, 공식): 오퍼레이터 50명 — 틴맨·언더플로우·아스트젠 더 라이트체이서·인디고 ≤ 5초,
  파투스 4초, 굼 3초, 비르투오사·패신저·라플란드 더 데카덴차·크루스 더 킨 글린트·스즈란·루멘 2초, 치우바이·르무엔·위셔델·레이즈·혼·님프·티피·애쉬락·토가와 사키코 1.5초,
  왕·포덴코·티티·라플란드·락락·해럴드 1.2–1.3초, 리드 더 플레임 섀도우·인사이더·블레이즈 디 이그나이팅 스파크·아르케토·에이야퍄들라 더 크비트 아스카·사일런스·
  프로방스·노시스·뮤엘시스·샤마르·쉐라·이네스·글래디아·벤델라·비질 0.9–1초, 프라마닉스·에이어스카르페·산크타 믹사파라토·안젤리나·그레이·스노우헌터·
  클리프하트·어스스피릿 0.55–0.8초(대부분 공식 0.5초, 탄두 노드는 공식이 바로 끔). 적 41종 — 웨이브 캐스터·웨이브 리더(반복 입자, 꼬리 상한 시간까지),
  가상적: 흑운 10초, 방문단 공격수 챔피언·살카즈 부패의 전차·최첨단 살카즈 부패의 전차 5초, '염의 가호' 2초, 가상적: 골극·관·현, 제국 아틸러리 타게티어 ×2 1.5초,
  '총을 부수는 리드'·가상적: 총 1.2초, 은신 캐스터·Dor-β호 복제품·아츠 마스터 A1/A2·부유의 표류체·군단 중형 화포·가상적: 갑주·살카즈 왕정군 정예 캐스터·'영장' 1초,
  패밀리 멸살자 ×2·'산크타의 눈'·폭탄새·작열/폭염 원석충·더블린 그림자 캐스터 ×2·무덤지기 석상 ×2·알리스테어·스칼릿 싱어·잠수부(탄두 노드만) 0.15–0.8초.
- 첫 시스템 (2026-10-21, 이펙트 묶음 E, 공식 클라에서 확인): `ProjectileEffect.Awake`는 `includeInactive` 없는
  `GetComponentInChildren<ParticleSystem>()`(켜진 노드만, 깊이 우선), `ParticleEffect.Awake`는 `includeInactive` 참 — 둘 다 재질 없는 시스템도 센다
  (대부분 루트 아래 `fixed`·`rotation_y` 같은 빈 그릇이 첫 시스템이다). OnFinish는 그것을 `Stop(true)`(자식째, 방출만)하고
  ParticleEffect는 자기 `_inactiveOnFinish`도 끈다. 그래서 그 전에는 첫 *추출된* 시스템만 멈춰 그릇 아래 다른 가지(애쉬락 포탄의 불꽃 등)가 회수까지
  계속 뿜었다. 고친 것: `fx_extract.py main_ps` → 프리팹 `mainPs`(클라가 멈추는 노드, 플레이어의 기본 선택과 다를 때만), ParticleEffect의
  `_inactiveOnFinish`도 `offFinish`로; `FxInstance.finishMain`이 `mainPs`를 쓴다(ParticleEffect 루트 꼬리 — 그레인버즈 등 — 도 같은 길). 2026-10-21
  `--finish-only` 전체 재추출(운영자 EN·CN, 적): 2,583개 파일에 `mainPs`만 더해짐, ParticleEffect `_inactiveOnFinish`가 있는 추출 프리팹은 없음.
  확인 `test/render/projectile-finish.test.js`(애쉬락: 그릇 `fixed` → 연기·불꽃 모두 방출 멈춤), 추출 JSON 골든 47개(`mainPs`만).
- 버프 이펙트의 끝도 같은 길 (2026-10-23, 공식 클라에서 확인): 버프가 끝나면 `Entity.RemoveBuffEffect` → `Effect.FinishMe` → 루트의 `OnFinish`(위 첫 시스템
  `Stop(true)` + `_inactiveOnFinish`) — 나머지 가지는 회수(`_delayToFinish`)까지 뿜는다. 그런데 `statusOff`와 회수 시각을 둔 끝(`until` + `finishAt`:
  望 跟子 던짐·凛御银灰 독수리·장판 `zoneEnd`)·伺夜 늑대 무리(`endWolves`)는 모든 시스템을 멈췄다. 고친 것: `FxInstance.finish()`(행동의 끝
  `finishAnim` + `stopping` + `finishMain`) — 그 자리들이 이것을 부르고 회수 때 `stop(true)`. 바뀌는 프리팹(첫 시스템이 다른 가지를 안 덮는 것, `finish` > 0):
  추출 2,096개 중 12개 — 텍사스 디 오메르토사 S3 `texas2_skill_03_start`(첫 시스템이 빈 `fixed`), 언더플로우 꼬리 둘, 티티 꼬리, 판 눈바람 `map_snow_*` 8개.
  스킬 끝의 `stopBuffs`도 같은 길(2026-10-23, 공식 클라에서 확인): 버프의 보통 끝 `BuffContainer._FinishAndRemoveBuff`는 `_FinishBuff`에 즉시 끝냄 거짓을 넘기고
  `Buff.OnFinish` → `Entity.OnBuffFinish` → `RemoveBuffEffect` → `Effect.FinishMe(false)` — `OnFinish` 뒤 `delayToRecycle` > 0이면 그만큼 뒤 회수, 0이면 바로.
  시전 루프 이펙트(`UberEffectEmitter.CastEffectOptions._ClearEffects`)도 `FinishMe(false)`. 그래서 `stopBuffs`는 이제 `FxInstance.finish()` 뒤 `finish`초에
  `stop(true)`, `finish` 0·없음은 바로(예전에는 스킬 끝에 모든 시스템을 바로 지웠다). 바뀌는 끝 모습: 이펙트 이벤트 골든의 스킬 버프 프리팹 332개 중 `finish` > 0인
  155개가 0.3–0.5초(대부분 0.5) 남았다 사라진다 — 긴 것은 余 S3 `yu_skill2_range_01` 3초, 凛御银灰 S3 `svash2_skill_03_range_01` 1.2초·`_buff_01` 1초.
  177개는 그대로 바로. 확인 `test/render/status-finish.test.js` 「stopBuffs (2026-10-23)」. [실제 판 이상 없음 2026-10-28] 확인 `test/render/projectile-finish.test.js` 「statusOff and the ends with a recycle」·「FxInstance.finish」(텍사스 디 오메르토사:
  `fixed` 옆 가지는 계속 뿜음), `test/render/status-finish.test.js`. [실제 판 이상 없음 2026-10-28]
- 재추출: `fx_extract.py --game <EN> --finish-only`(index.json 번들, CN 번들 aglna2·kalts2·clemnt는 `--game <CN>`), 적 번들은 `--index enemy-index.json
  --bundle <b>`(`pfx_enemy_N`은 `--pack pkgrps/btl_pfb_fx_enemy_N.ab`). 2026-10-11 실행: 204개 파일, `finish`·`offFinish` 말고 바뀐 것 없음(JSON 비교).
  적 번들은 처음 돌려 ParticleEffect `finish`도 새로 들어갔다(상태 이펙트 끝 `statusOff`에만 쓰임).
- 확인: `test/render/projectile-finish.test.js`(소스 계약, 추출 값, FxInstance: 애쉬락 포탄이 꺼지고 다른 가지 불꽃은 돎, 언더플로우 탄 시스템 정지). [실제 판 이상 없음 2026-10-28]

### 투사체 꼬리 방향 — 본체 위의 루트 회전·무작위 굴림 (2026-10-27, 이펙트 묶음 W2b, 공식 클라에서 확인)
- 공식: 꼬리(`_mainEffect`)는 `Projectile._CreateMainEffect`가 투사체 본체(`_bodyTransform`) 밑에 만든다. 본체는 `BasicMovement.RotateToCertainDirection`이
  `_rotateToTarget`일 때만 돌리고(`_freezeRotationXY` → `MapUtil.FaceTo2d`, `_freezeRotationZ`·이 모드 → `FaceTo3dUpwardMajor`, 그 밖 카메라 기준) 어느 갈래든
  본체 +y = 비행 방향이다. 이 모드의 `FaceTo3dUpwardMajor`는 높이까지 따른다(2026-10-30, 공식 클라에서 확인): `BasicMovement.OnTick`이 매 틱 `direction`으로
  돌리고, 날아가는 탄(`AdvancedMovement`)은 그것을 (대상 명중점 − 지금 위치)의 3D 정규화로, 곡사(`ParacurveMovement`)는 다음 점 − 지금 위치(중력 포물선)로
  둔다; `SmoothLerpDirection`은 90°를 넘게 꺾일 때만 섞는다. 그래서 곧은 탄은 총구 → 명중점 선을 따라 숙고, 곡사는 오를 때 위·내릴 때 아래를 본다 —
  우리는 그려지는 경로의 접선(`fxgame.js flightDir`: 3D 선 + `arc` 호의 미분, 부메랑 돌아오는 길은 반대)으로 `fx/face.js bodyTurn`(예전엔 판 위 각도만,
  숙임 없음; 오퍼레이터 ~110·적 ~50 투사체). 높이가 같은 키트 비행(켈시 에스페란타 S3 순간이동 꼬리, `p.fly`, 드론 꼬리)은 판 위 각도 그대로 = 같은 회전. 그다음 `ProjectileEffect.OnBeforePlay`가 재생마다 루트를 그 본체 위에서 다시 돌린다: ① `_resetMainDir`이고 `_mainDir`이 UP이 아니면
  `localRotation` = Euler(0, `_rotate180Y` ? 180 : 0, `_mainDir`·90) — 루트의 원래 회전은 버림(UP이면 아무것도 안 함, 180Y도 — 2026-11-17: 그때도, 리셋이 없을
  때도 루트는 원래 회전이 아니라 단위다. `Misc.Reset`으로 붙고 그 전에 기반 `Effect.FaceTo`(위)가 루트를 Euler(0, 0, 0)으로 둠 → 위 「좌우 거울·재생 속도·루트
  지연」의 「루트가 ParticleEffect가 아닌 이펙트」; 그 전엔 이 둘에서 원래 회전을 썼다) ② `_flipIfLeft`(추출 프리팹 모두 0)
  ③ `_randomAngle`이 0이 아니면 자기 x축 둘레로 Range(0, `_randomAngle`)만큼 굴림.
- 예전: 꼬리 그룹을 비행 방향으로 돌려 프리팹 +x를 비행에 맞추고 루트의 원래 회전을 그대로 썼다 — 「초기화 + RIGHT」와 같아서 대부분은 맞았지만, 굴림이
  없었고(아르케토 S3, 해럴드 평타·S2, 크루스 더 킨 글린트 S1·S2, 스와이어 디 엘리건트 위트 S3 — 360°), DOWN(글래디아 평타·S1·S2)·y 180°(토가와 사키코 S2 감속,
  샤마르 평타)·초기화 안 함이 무시됐고, 클라가 버리는 원래 회전(아르케토 z −5°, 스즈란 −20°, 미니멀리스트 드론 90°, 티피 x 30° 등 25개)을 그렸다.
- 고친 것: `fx_extract.py projectile_turn` → ProjectileEffect 루트 프리팹에 `mainRot`(본체 위 루트 사원수, Unity 틀)·`roll`(도). `render/fx/face.js bodyTurn`이
  꼬리를 놓는 자리(`fxgame.js placeTrail`·부메랑 귀환·켈시 에스페란타 S3 비행·키트 비행 `p.fly`·드론 꼬리)에서 그룹을 비행 각 − 90°(본체), 루트를 `mainRot`·굴림
  (재생마다 한 번, 화면용 `Math.random`)으로 돌린다. 꼬리 아닌 자리에서 재생되는 ProjectileEffect
  (실버애쉬 더 레인프로스트 S3 독수리 `svash2_eagle_flyToHand_01`, LEFT)는 안 바꿈.
- 안 도는 본체 (2026-10-27, 이펙트 묶음 W2b-2, 공식 클라에서 확인): `_rotateToTarget`이 거짓이면 `RotateToCertainDirection`이 아무것도 안 하고(`OnInitPose`도
  `OnTick(0)` 한 번으로 같은 길), `BattleFactory.CreateProjectile`은 풀에서 꺼내 폴더 밑에 두고 크기만 1로 — 회전은 안 건드린다. 투사체 프리팹의 루트·`_bodyTransform`은
  모두 회전 없음(그려지는 꼬리를 실은 투사체 전수). 그래서 그 본체는 어느 쪽으로 날든 판 기준(+y = 판 위쪽) 그대로다 — 「초기화 + RIGHT」 꼬리는 늘 판 위쪽을, 초기화 안 한
  꼬리는 프리팹 그대로를 향한다. 그려지는 꼬리 중 운영자 29개(사일런스 평타, 스즈란 평타·S2, 라플란드 더 데카덴차 평타·S1–S3, 미니멀리스트 평타·스킬·드론, 크루스 더 킨 글린트
  평타 둘, 포덴코 S1·S2, 락락 셋, 토가와 사키코 S2 감속, 엑시아 S1, 마법구 `common_magic_trail_01` 등)와 적 14개. 움직임 컴포넌트가 없는 투사체(르무엔 S3 포탄)도 안 돈다.
  같은 꼬리를 도는 투사체와 안 도는 투사체가 함께 쓰는 것은 쏜즈 더 로드스타 `thorn2_attack_trail` 하나(평타 `projectile_chr_thorn2`는 돎, S1·S2 `_s1`·`_s2`는 안 돎).
- 본체 규칙은 루트 컴포넌트와 상관없다: ParticleEffect 루트이거나 Effect 컴포넌트가 없는 꼬리(그레인버즈 평타·S1·S2, 언더플로우 S2 등)도 같은 본체 밑이라 그룹 = 비행 − 90°,
  루트 = 자기 회전(예전 「프리팹 +x = 비행」 규약은 화면 대조 없이 정한 일반 규칙이었다).
- 고친 것(W2b-2): `fx_extract.py body_still` → 투사체 `_mainEffect` 프리팹에 `still`(싣는 투사체가 모두 안 돎) 또는 `stillBy`(안 도는 투사체 키, 섞일 때),
  `--still-only`(이미 추출한 JSON에 이름만으로 씀). `render/fx/face.js bodyTurn`이 그 본체면 그룹을 돌리지 않고(`bodyStill`, 키는 `fxgame.js trailShot`의
  `shotKeyOf`), 아니면 모든 꼬리를 비행 − 90°로. 확인: `test/render/projectile-body-turn.test.js`. [화면 미확인]
- 메시 꼬리 한 건 대조(2026-12-13, 사용자 제보 「'갑주를 꿰뚫는 탄환' 미사일이 위아래가 뒤집혀 날아감」): `enemy_acstmr_move`의 사각 메시 `bullet`
  (`acstmr_07`, 텍스처 아래쪽 = uv v 0 = 뾰족한 탄두)은 루트 `mainRot` z 90°·노드 `1` z 90° 밑이라 탄두가 본체 +y = 비행 방향이다. 우리 `FxInstance` +
  `bodyTurn`(3D 방향 판 위 네 방향·대각선, 숙임 포함)으로 그 노드의 탄두 축과 u 축을 세어 보니 모든 방향에서 탄두가 비행 쪽, 위에서 볼 때 거울 없음 —
  Unity 쪽(`FaceTo3dUpwardMajor`: 본체 x = y × z, 위에서 본 화면 오른쪽 = +x)과 같다. 이 식은 메시 꼬리 일반에 같아 다른 꼬리도 뒤집히지 않는다(추론: 하나만 셈).
  제보의 미사일은 탄 유닛의 아이콘 마름모였던 것으로 봄 → render.md 「규정 새 적 모델」 '갑주를 꿰뚫는 탄환'.

### 횟수형 护盾 이펙트 (2026-10-11, 사용자 제보 「켈시 에스페란타 실드가 HP 바 위 가는 흰 줄 — 아르케토 재능 실드와 같은 유형, 인게임대로」)

- 클라 데이터: 아르케토(空弦) T2 铁弦 버프 `archet_t_2`는 EN charpack `char_332_archet` Talents/2에서 `overrideEffectKey` **`archet_buff_01_start`**
  (archet 번들, 고리 메시가 도는 루프 클립 4.73 s, `_spawnLocation` 1 = 발밑)를 갖는다 → 층이 남아 있는 동안 그 이펙트. 켈시 에스페란타 T2 医者丰碑의
  `kalts2_t_2[shield]`(CN `config/buff_template_holder.ab`, `kalts2_t_2` / `kalts2_t_2[s2]`의 CreateBuff)는 템플릿 `effectKey` ""·`overrideEffectKey` null
  → **버프 이펙트 없음**. 켈시 번들의 `kalts2_talent_01`은 땅의 고리(재능 범위 쪽)이고 어디서도 이름으로 참조되지 않아 붙이지 않음.
- 막을 때(둘 다 같은 노드): `Nodes.BlockDamage.Execute` — `_showDamageNumber` false면 타격을 취소(`Modifier.Cancel`)하고, 블랙보드
  `effect`(=`_specifyBlockEffect`)가 비어 있으면 **`common_buff_parry_01`**을 맞은 유닛에 만든다(`BattleController.CreateEffect`), 소리 신호 `ON_DAMAGE_BLOCK`.
  `_specifyBlockEffect`는 archet_t_2 null, kalts2_t_2[shield] ""(니어 더 래디언트 나이트 층도 비어 있음). 2026-10-16 정정: 노드는 블랙보드 `effect`를
  `GetStringOrDefault`로 먼저 읽고 `_specifyBlockEffect`는 기본값(공식 클라) — 머드락 층은 charpack Talents/1 `_buffs`
  ([recharge]·[init])의 블랙보드 `effect` = **`mudrok_buff_01_hit`**을 물려받는다(층 버프를 그 둘의 CreateBuff가 만들고 CreateBuff는 실행 중인 버프의 블랙보드를 새 버프에 넘긴다 — 공식 클라에서 확인;
  같은 층 버프의 HealViaMaxHpRatio도 재능 블랙보드 `hp_ratio`를 씀) → 아래 「키트 이벤트의 공식 이펙트」 묶음 2.
- 구현: 시뮬 `damage.js absorbShields`가 횟수형 층이 막을 때 fx `'parry'` {id, buff}를 낸다(모든 `shieldHits` 버프) → `fxgame.js parryFx`가
  common/common_buff_parry_01을 그 유닛에(따라감, `_spawnLocation`대로); 추출이 없으면 아무것도 안 그림(`kinds.js` parry `none`). 아르케토 루프는
  `fxstatus.js STATUS_FX.archet_shield`(상태 키 `talent:archet_shield`, 층이 다하면 꺼짐). 켈시 진입 fx 'shield'는 `src`를 켈시로 달아
  옛 육각형 대역을 안 그림(`standInOff`). HP 바 띠 제거는 `docs/rules/ui.md` 「횟수형 护盾」. 2026-12-26부터 `hit` 훅에서 막는 키트·적(호시구마, 리스캄 S1, 비비아나, 적 횟수 방패, `actrpc_t_1`)도 `damage.js blockHit`이 같은 `'parry'`를 낸다.
- golden: 층이 막는 전투마다 `events.fx`·`fx.parry`만 늘었다(roster 13·bonds 6·fields 5·diy 1 시나리오, 상태 변화 없음).
- 추출: `fx_extract.py --game <EN> --cab-index .cache/fx-cab-index.json --bundle archet --prefab archet_buff_01_start`, `--bundle common --prefab
  common_buff_parry_01`.
- 막을 때 소리 → rules/audio.md 「버프·커스텀 트리거 소리」 막기 (2026-10-30). [화면 미확인] 루프 높이·크기, parry 위치.

### 흐르는 텍스처 — FxUVTweener · Disturb Origin / Anchor (2026-10-14, 사용자 제보 「이펙트가 재생되지 않고 멈춰있는 것들이 많아」)

- 원인 대조(추출된 프리팹 2,005개 × EN 클라 번들, 비공개 조사 기록): 추출기는 파티클·메시·Mecanim 클립만 읽고 렌더러에 붙은 스크립트를 읽지 않았다.
  멈춤의 주원인은 둘이다. ① 텍스처 오프셋을 움직이는 스크립트 `Torappu.Fx.FxUVTweener`(268개 프리팹)·`FxUVTweenerAdvance`(98개).
  ② 왜곡 셰이더 `Torappu/Particles/Disturb/Disturb Origin`(재질 213개)·`Disturb Anchor`(204개)는 노이즈 텍스처 이름이 `_DisturTex`인데
  플레이어는 `_DisturbTex`·`_NoiseTex`만 읽어 **왜곡이 통째로 꺼져** 있었고, Anchor의 흐름 벡터 `_UVTween`도 안 읽었다.
- **FxUVTweener**(공식 클라 `FxUVTweener.Update`, `OnEnable`; Advance `Update`): 매 프레임 렌더러 재질의
  `_MainTex` 오프셋에 (xspeed, yspeed) × 2 × dt(`SPEED_SCALE` 2), `useSecondMap`이면 `secondMapName` 텍스처의 `_ST.zw`에 (secondXSpeed,
  secondYSpeed) × 2 × dt를 더한다(두 속도가 모두 0인 텍스처는 건드리지 않음). Advance는 `extraMapSettings`의 켜진 텍스처도 같은 식이고,
  `tweenRepeat`이 꺼져 있으면 `tweenAnmTime` 초 뒤 멈춘다(추출분은 모두 켜짐). `OnEnable`은 `keepInitOffset`이면 재질의 오프셋에서, 아니면 0에서
  시작한다. `protect*UV`·`tweenRepeat`의 소수부 처리는 반복 래핑 텍스처에서 결과가 같다. 두 번째 텍스처 이름(컴포넌트 수)은 `_DissolveTex` 277·`_DisturTex`
  228·`_DissolveTex_01` 14·`_RamTex` 20·`_DissolveTex_02` 3, extra는 `_DisturTex`·`_DisturTex_02`·`_DissolveTex(_02)`.
  - 구현: `fx_extract.py uv_tween` → 노드 `uvt` { maps: [[텍스처, 2·sx, 2·sy], …], keep?, until? }(스크립트 id가 아니라 필드로 찾음),
    `--uvt-only`로 이미 추출된 프리팹에 그것만 씀. `fxplayer.js uvTween`/`setTime`이 그 노드의 렌더러 재질(메시 → 파티클 → 선 → 꼬리 순, Unity
    `GetComponent<Renderer>`)의 `_ST` 유니폼을 렌더러 시간으로 움직인다. 재질에 없는 텍스처는 무시(클라도 없는 속성은 효과 없음). 같은 텍스처를
    클립 트랙이 움직이면 클립이 이긴다(공식 클라에서 확인: FxUVTweener는 재질에, 애니메이터는 렌더러 속성 블록에 씀 — 아래 「추출 누락 보고」; 속성 블록이 재질 값을 덮음). `useSharedMaterial`은 2026-10-27 W2d부터 공식대로 재질마다 한 오프셋(아래
    「뒷면·좌우 전환·선 끝·같은 자리 상한·공유 재질」 — 예전 기록 「켜진 개수만큼 빨라짐」은 틀림: 트위너마다 제 값을 쓰고 더하지 않는다).
  - 추출(2026-10-14): 운영자 이펙트 347개 프리팹(EN `index.json` 340 + CN 켈시 에스페란타 2·클레멘티아 4·안젤리나 더 멜로우 위시 1), 적
    이펙트 51개(`--index enemy-index.json`, `pfx_*`는 `--pack pkgrps/btl_pfb_fx_*.ab`), 흐름 1,133개. `uvt` 말고 바뀐 키 0.
- **Disturb Origin**(클라 셰이더): 노이즈 = `_DisturTex`(uv × `_DisturTex_ST`).r, 렌더러 uv에 노이즈 × (`_IntensityU`, `_IntensityV`)를
  **메인 타일링 앞에** 더한 뒤 `_MainTex_ST`; 색 = 텍스처 × `_MainColor` × 정점색 × `_MainColor.a` × 2(알파를 한 번 더 곱함). 중심 맞춤 없음.
- **Disturb Anchor**(클라 셰이더): 메인 uv는 `frac(_UVTween.xy × 시간)`, 노이즈 uv는 `frac(_UVTween.zw × 시간)`만큼 흐른다. 노이즈는
  `.r − (_AnchorU, _AnchorV)`(중심), `_ToggleUseDisturb2`면 `_DisturTex_02`.r − (`_AnchorU_02`, `_AnchorV_02`)도, `_WEIGHT_ON` 키워드면 둘 다
  `_WeightTex`.rg를 곱함. 렌더러 uv + 노이즈 × (`_IntensityU`, `_IntensityV`) + 노이즈2 × (`_IntensityU_02`, `_IntensityV_02`) → `_MainTex_ST`.
  색 × 2 × lerp(1, `_MainColor.a`, `_MainColorACtrl`). `_ToggleUseDissolve`면 디졸브(다른 셰이더와 같은 식, 그 이동된 uv × `_DissolveTex_ST`).
  예전 코드가 `_ToggleUseDisturb2`로 첫 노이즈를 끄던 것은 틀림(그 값은 두 번째 노이즈 스위치). [추정: `_DisturTex_02`·`_WeightTex`의 uv는 정점
  셰이더가 각 `_ST`로 만든 것 — 정점 셰이더 상수 이름은 RDEF가 지워져 확인 못 함]
  - 구현: `fxplayer.js` 셰이더 `uDisMode`(0 그대로 · 1 Origin · 2 Anchor), `uDisAnchor`, `uACtrl`, 두 번째 노이즈·가중치 유니폼; 다른 셰이더 경로는 바뀌지 않음.
- **2차 — 셰이더별 흐름 속성**(2026-10-14, 클라 셰이더 속성 목록 + 셰이더 전수): 재질에 남은 흐름 값 중 셰이더가 실제로 선언·사용하는 것만 읽는다.
  - `_UVTween`을 선언하는 것은 Disturb Anchor(1차)와 **Dissolve AB UVTween·Dissolve Add UVTween**뿐 — 정점 셰이더가 `_UVTween × _Time.y`를 넘기고
    픽셀 셰이더가 메인 uv(타일링 뒤)에 `.xy`, 디졸브 uv에 `.zw`를 더해 `frac`. 플레이어가 이 둘을 안 읽어 그 재질(재질 282개, 프리팹 186개 — 그중
    오퍼레이터 몸에 붙는 버프 54개: 라플란드 더 데카덴차·노시스·카넬리안·위셔델·인디고·크루스 더 킨 글린트 …)이 멈춰 있었다. Additive·AlphaBlend·
    Disturb(CustomData) 등의 0 아닌 `_UVTween`(수백 재질)은 다른 셰이더에서 남은 값 — 클라 셰이더에 속성이 없다.
  - `_Speed`는 Flipbook 셰이더만, `_NoiseSpeed`·`_MaskSpeed`는 GrabPass 셰이더만 선언하고 추출된 재질 중 그 셰이더를 쓰는 것은 없다. `_FlowStrength`는
    어떤 셰이더도 선언하지 않음. → 둘 다 안 읽음.
  - `_Main` / `_Dissolve` / `_DisturbU·VSpeed`는 (CustomData) 계열만 선언한다. 예전 플레이어는 Additive·AlphaBlend 등에 남은 값(재질 수십 개)으로도
    텍스처를 흘렸다 — 이제 (CustomData) 셰이더에서만 읽음(공식은 그 재질이 안 흐름).
  - **Mask (AlphaBlend)**(사리아 버프 `demkni_buff_01_self`의 방패): 색 = (메인 + 2 · `_AddFactor` · `_AddTex`(`_AddTex_ST` uv) · `_MaskTex`.a(메인
    uv)) × 2 · 정점색 · `_TintColor`; 클립이 `_AddTex_ST` 오프셋을 3초에 (2, −1)만큼 흘림. 예전엔 메인만 그렸다. [추정: 샘플러 셋 중 어느 것이
    `_AddTex`·`_MaskTex`인지 — 두 번째 uv의 `_ST`가 클립이 움직이는 `_AddTex_ST`라는 데서 맞춤]
  - Double 계열의 두 번째 디졸브도 첫 번째처럼 경계 항 `bw · (1 − roundEven(amount + .5))`을 더한다(클라 셰이더; 예전엔 빠짐).
  - 클립 트랙 중 받는 유니폼이 없어 버려지던 것 연결: `_DissolveTex_02_ST`(Double, 36트랙 — 안젤리나 더 멜로우 위시 `aglna2_skill_03_range_01`·가비알
    디 인빈서블 S3·캐서린), `_IntensityU/V`(Origin·Anchor 노이즈 세기, 로즈몬티스·미즈키·비질), `_AnchorU/V`(Anchor만 — 비질), `_RimPower`(켈시 에스페란타
    S2 구), `_AddTex_ST`(위 Mask).
  - 확인: 단위 `test/render/fx-uv-tween.test.js`(UVTween 두 셰이더·남은 값 무시·(CustomData) 속도·Mask·클립 트랙). Windows Chrome 디버그 페이지에서
    HEAD와 새 코드를 같은 소재로 띄워 재생 0.5초 뒤 렌더러 재질의 uv를 읽음: 라플란드 더 데카덴차 S2 `white01`·`black01`, 카넬리안 `xx`, 위셔델
    `trail_hong1`, 노시스 `qixuan`이 HEAD 0 → 새 코드에서 흐름, 사리아 `_AddTex` 흐름, 나머지 재질 값 그대로. 스펙터 디 언체인드 S2 `ghost2_skill_02_buff_01`·
    글래디아 `glady_skill_03_range_02`는 HEAD(1차)에서 이미 흐름. 셰이더 컴파일 오류 0(D3D 정밀도 경고 X4122 하나 — 상수 접기, 동작 무관).
    [화면 미확인: 공식 녹화 대조, 실제 판에서 눈으로]
- **3차 — 레거시 `Animation` 클립·`SkinnedMeshRenderer`**(2026-10-14, 클라 번들 대조): Mecanim `Animator` 말고 옛 `Animation` 컴포넌트가 돌리는 클립과
  뼈로 휘는 메시를 읽지 않아, 반복 회전·흔들림이 멈춰 있거나 메시가 아예 안 그려졌다.
  - 레거시 클립(`m_Legacy`, 추출된 프리팹 39개 중 클립이 있는 37개): 기본 클립 `m_Animation`(모두 `m_PlayAutomatically`)의 곡선은 Mecanim 근육 클립이
    아니라 키프레임(시간·값·in/out 기울기)이다. 위치·크기·쿼터니언·오일러 곡선은 변환 경로로, float 곡선은 `material.<속성>[.r…/.x…]` → 그 렌더러
    재질, `m_IsActive` → GameObject 켜고 끄기로 묶는다. 경로는 `Animation`이 붙은 GameObject 기준이라 그 아래가 아닌 이름은 Unity에서도 안 묶인다
    (프라마닉스 더 프레리타 S3 `sbell2_skill_03_range`의 `spin`은 형제 노드를 가리켜 공식에서도 안 돎 — 클립 없음). 길이 = 모든 곡선의 마지막 키
    (레거시 클립의 `m_StopTime`은 안 씀), 클립의 `m_WrapMode` 2(Loop) 또는 그것이 0이면 `Animation`의 값이 Loop면 반복. Once·ClampForever는 Mecanim
    클립처럼 마지막 키에서 멈춤 [추정·엔진: Once는 Unity가 그 자리에서 클립을 멈춤]. 가중 키는 가중치 없이 읽음 — 이펙트 원본 EN 팩 163개의 클립 2,486개·키 11,712개에 `weightedMode` ≠ 0 없음(2026-10-31; CN 전용 18팩은 안 봄). 대상: 시빌라이트
    에테르나 궤적·원의 회전(2초·8초 반복), 노시스 S2·S3 돌의 흔들림, 첸 더 던스트릭 S3 용, 패신저 S2, 크루스 더 킨 글린트 S2 궤적, 스펙터 디 언체인드
    3×3 원의 0.3초 나타나기·끝, 카넬리안 버프 색, 비질 소환, 엔텔레키아 등장·필라에 S1 시작, 아래 스킨드 메시의 뼈.
  - `SkinnedMeshRenderer`(9개 프리팹, 렌더러 24개 — 미즈키 S2 촉수, 스카디 S3 상어, 스카디 더 커럽팅 하트 S3, 스즈란 S3 꼬리, 호시구마 S3 귀신, 글래디아
    S2): 정점마다 뼈 인덱스(채널 13)·가중치(채널 12, 없으면 첫 뼈에 1), 뼈마다 바인드 포즈. Unity는 Σ 가중치 · 뼈 localToWorld · 바인드 포즈 · 정점으로
    월드 공간에서 그리고 **렌더러 자신의 트랜스폼은 안 쓴다** — 미즈키 S2의 촉수 노드 `2`는 크기 y가 0이라, 그 행렬을 거치면 메시가 사라진다.
  - 구현: `fx_extract.py legacy_clip`(키프레임 → 구간별 3차식, 클립 트랙 형식 그대로, `legacy: 1`)·`skin`(노드 `skin` { mesh, mat, order, bones },
    메시 파일 `…_skin.json`에 `bi`·`bw`·`bind`), 이미 추출된 프리팹에는 `--legacy-only`·`--skin-only`. `fxplayer.js`는 클립을 기존 트랙대로 재생하고, 스킨
    노드를 `THREE.SkinnedMesh`(항등 바인드 행렬, 월드 행렬 = 이펙트 루트)로 그린다 — 노드의 켜고 끄기·재질 클립·텍스처 흐름은 메시와 같다.
  - 확인: 단위 `test/render/fx-legacy-skin.test.js`(반복 쿼터니언 트랙, 뼈 회전 → 정점 이동·노드 트랜스폼 무시, 추출본 값). 키프레임 변환은 무작위 곡선에서
    Unity Hermite 식과 대조. Windows Chrome 디버그 페이지에서 재생 2.6초·3.2초 사이 이동: 스킨드 메시 24개 모두 보이고 정점이 0.02~0.7 움직임, 시빌라이트
    에테르나 원 27°, 노시스 돌 56~108°, 첸 더 던스트릭 용 위치 이동. 셰이더 컴파일 오류 0. 이번 변경 전에는 스킨드 메시가 그려지지 않고 이 노드들이
    정지. [화면 미확인: 공식 녹화와의 대조, 실제 판]
  - **서브 이미터**(파티클 `SubModule`): 모듈이 켜진 145개 프리팹 중 대상이 비어 있는 것(PathID 0, Unity도 아무것도 안 함)을 빼면 78개(EN 운영자) +
    켈시 에스페란타·적 이펙트, 서브 이미터 397개 모두 Birth. Birth 대상은 혼자 재생하지 않고 부모 입자마다 자기 방출 모듈(초당 방출·버스트)을 그 입자의
    나이로 돌려 그 입자 위치(+ 대상의 모양)에서 낸다; `emitProbability`, 상속 비트(1 색 × 부모의 현재 색, 2 크기 × 현재 크기, 4 회전 + 부모 회전, 8 수명
    × 부모의 남은 비율). 예전엔 대상이 자기 노드 원점에서 한 번 재생 — 부모 입자가 여럿이거나 움직이는 65개 시스템(가비알 디 인빈서블 전기톱, 백파이프
    탄피 연기, 무에나 별, 위셔델 S1 폭발, 첸 더 던스트릭 S3 동전의 별 …)이 제자리에 한 번만 나왔다. [추정·엔진: 상속 수명은 남은 비율, 대상의 시작 값은
    부모 입자 나이 ÷ 대상 지속 시간에서 평가 — 클라 엔진 빌드의 입자 처리와 아직 대조 안 함]
    - 구현: `fx_extract.py sub_emitters`(`mods.sub` = [{ node, type, props, p }], `--sub-only`), `fxplayer.js ParticleSystem.setSubs`·`emitSubs`.
    - 확인: 단위 `test/render/fx-legacy-skin.test.js` 「Birth sub emitters」. Windows Chrome 디버그 페이지에서 대상 시스템의 입자 수·위치 개수: 위셔델
      `wisdel_skill_01_hit_02` 폭발 11종이 부모 입자 자리에서, 첸 더 던스트릭 `chen3_skill_03_trail_01` 별 9개가 동전 9곳에서, 무에나 별이 부모 별 자리에서.
      오류 0. [화면 미확인: 공식 녹화 대조, 실제 판]
  - **FxUVRotation**(움직임이 아니라 텍스처의 고정 회전, 추출본 96개 프리팹·노드 228): 공식 클라 `Update`가
    매 프레임 렌더러 속성 블록에 칸 번호 없이 float `_HG_UV_ROTATION` = 1(`UV_ROTATION_ENABLED`, `OnDestroy`는 0)과 `_Rotation0..3`을 쓰고
    (`_propertyName`이 비면 아무것도 안 함 — 추출본은 모두 `_Rotation`), 셰이더는 그 float가 0.5보다 크면 돌린 uv를, 아니면 그대로를 고른다 — 변형
    키워드가 아니라 같은 프로그램 안의 갈래(셰이더 키워드 목록에 없음; 공식 클라에서 확인 2026-10-26. 10-14 이전 판은 키워드를 켰고 재질도 그 키워드를
    가졌다). `_Rotation0..3`은 항등 (1, 0, 0, 1)(정적 필드, `.cctor`)에서 시작하고, 켜진 것
    (`_rotateTex1..4`)만 `_CalculateMatrix` = 각도(도 × 0.0174533)의 (cos, −sin, sin, cos)로 바꾼다 [추정: cos·sin — 이름 없는 CRT 함수
    둘, 각도 0이 항등이라는 데서]. 이 갈래는 Disturb(CustomData) 계열(Disturb·Ram/Disturb·ZDistort … — 회전된 재질 전부가 이 둘)에만 있다. 정점
    셰이더가 텍스처마다 타일링(+ 메인은 커스텀 오프셋) 뒤 uv를 (0.5, 0.5) 둘레로 u' = x·u + z·v, v' = y·u + w·v 돌린 다음 흐름을 더한다:
    0 메인, 1 디졸브, 2 셋째 텍스처(Ram은 `_RamTex`, Disturb는 `_WeightTex`), 3 노이즈 [추정: 2·3의 짝은 상수 슬롯 순서 — 셰이더 이름이 지워짐;
    켜진 2번 72개 중 62개는 그 재질에 해당 텍스처가 없어 결과가 같음]. 예전엔 회전 없이 그려 그 텍스처들의 방향이 틀렸다(각도 −90°~270°; 첸 더
    던스트릭·비나 빅토리아·아스트젠 더 라이트체이서·쏜즈 더 로드스타 …).
    - 구현: `fx_extract.py uv_rotation` → 노드 `uvr` [각도 4개, 꺼진 것 0](`--uvt-only`가 함께 씀), `fxplayer.js uvRotation`·셰이더 `rotUV`.
    - 확인: 단위 `test/render/fx-uv-tween.test.js` 「FxUVRotation」. Windows Chrome 디버그 페이지에서 HEAD와 새 코드: 새 코드의 재질 유니폼이 첸 더
      던스트릭 `quan2` −90° → (0, 1, −1, 0), 비나 빅토리아 `slash_bg_01_wave` 90° → (0, −1, 1, 0), 셰이더 컴파일 오류 0. 두 서버의 맵·재생 시점이
      달라 눈 비교는 약함. [화면 미확인: 공식 녹화 대조]
- 확인: 단위 `test/render/fx-uv-tween.test.js`(흐름 식·keep·until·없는 텍스처·클립 우선, Origin·Anchor 유니폼). Windows Chrome 디버그 페이지에서
  HEAD와 나란히 0.4초 간격 3프레임: 스펙터 디 언체인드 `ghost2_beidong_buff_01`(3×3 원)이 굳은 밝은 고리 → 흐르는 물결 고리, 글래디아
  `glady_skill_03_range_02`가 오퍼레이터를 덮는 흰 고리 → 도는 반투명 소용돌이, 프레임 간 차이 2.5→4.0·0.8→3.9. 셰이더 컴파일 오류 0. [화면 미확인: 공식 녹화와의 대조, 실제 판]
- 안 한 것: 파티클 충돌 모듈. `FxUVRotation`·레거시 클립·스킨드 메시·서브 이미터는 위 3차.
- **글래디아 S3 회오리**: 키트 fx `'tornado'`가 `zoneFx`(그 스킬 투사체의 도달 이펙트 `glady_skill_03_range`·`_02`, 「시전 이펙트 시점·붙는 대상」
  zone)를 타지 않아 2D 원(`areaAway`)이 대신 그려지던 것 → `fxgame.js`가 `'zone'`과 같이 공식 프리팹을 회오리 자리에 지속 시간 동안 튼다.
  테스트 `test/render/fx-cast-timing.test.js` 「歌蕾蒂娅 S3」. [화면 미확인: 실제 판에서 회오리 자리·크기]

### 텍스처 반복 방식 — Clamp·Mirror (2026-10-22, 관리자 제보 「이격 블레이즈 S3 불기둥이 약 1초 남고 둘 사이 간격이 너무 짧다」)

- **증상**: 블레이즈 디 이그나이팅 스파크(烛煌) S3의 솟는 불길(`blaze2_skill_03_start`)과 떨어지는 불길(`blaze2_skill_03_hit`)이 공식 영상처럼 한 줄기씩
  지나가지 않고, 길이 약 5의 불기둥 둘이 통째로 나란히 서서 1초쯤 남았다.
- **원인**: 플레이어(`fxplayer.js FxLibrary.texture`)가 모든 텍스처를 Repeat로 그렸다. 공식 Texture2D의 `m_TextureSettings` `m_WrapU`/`m_WrapV`
  (Unity TextureWrapMode 0 Repeat · 1 Clamp · 2 Mirror · 3 MirrorOnce)는 텍스처마다 다르다 — 추출 텍스처 2,554개 중 382개가 Repeat가 아님(Clamp 양축
  331·한 축 50·Mirror 1). 그 불기둥 메시는 u가 길이 방향(0→1)이고 주 텍스처 `blaze2_02`(Clamp)가 타일링 ×4, 클립이 `_MainTex_ST.z`를 −0.13 → 1로 민다.
  Clamp면 기둥의 1/4 길이 불꽃 머리만 보이며 기둥을 따라 지나가 빠지고(시전은 위로 0.7초, 피격은 `fixed`가 10 → 0으로 0.47초 떨어지며 아래로),
  Repeat면 무늬가 기둥 전체를 덮는다. 위치·크기는 원래 공식과 같았다. (시점은 이때 「공격 0.3초 뒤 주 대상만, `_onlyPlayHitEffectOnTraceTarget`」으로
  보았으나 틀림 — 2026-10-31 아래 「쏠 때 트는 타격 이펙트」: 공식은 쏘는 순간 대상에.)
- **고친 것**: `fx_extract.py`가 텍스처마다 wrap을 읽어 `tex/wrap.json`({ 파일: [u, v] }, Repeat가 아닌 것만)에 합치고(추출할 때마다, 또는 `--wrap-only`가
  두 색인의 출처 팩 전부에서), `FxLibrary`가 첫 이펙트 전에 한 번 받아 텍스처마다 ClampToEdge / MirroredRepeat를 준다(MirrorOnce는 three.js에 없어
  MirroredRepeat — 추출 텍스처에는 MirrorOnce가 없음).
- **함께 고친 소수부 처리**(Repeat에서는 결과가 같아 빼 두었던 것):
  - 클라 셰이더: (CustomData) 계열·MultiTex·Disturb Anchor는 흐름 항(속도 × 시간)의 소수부(`frc`)만 더하고, Dissolve AB / Add UVTween은 흐른 uv 전체의
    소수부를 쓴다(`frac(uv + _UVTween × t)`, 위 「흐르는 텍스처」 2차의 셰이더). → FRAG의 모든 흐름 항 `fract`, `uFracUV`(UVTween 계열).
  - 공식 클라: FxUVTweener `Update`는 `protectMainUV`면 `_MainTex` 오프셋을, `protectSecondUV`면 두 번째 맵 오프셋을 매 프레임
    x − floorf(x)로 줄이고, FxUVTweenerAdvance `Update`는 `tweenRepeat`면 모든 맵을 그렇게 줄인다. → `uvt.maps[i]` 넷째 칸 1
    (`--uvt-only`로 다시 씀: 맵 1,387개 중 691개), `setTime`이 그 오프셋을 [0, 1)로.
- 영향: Clamp 텍스처의 uv가 0–1을 벗어나는(타일링·오프셋, 클립 `_ST`, uv 트위너, 셰이더 흐름, 메시 uv, Tile 꼬리·선) 프리팹 712개(묶음 112개, 관리자 노트에 목록).
  테스트 `test/render/fx-texture-wrap.test.js`; 추출 JSON 골든은 `uvt.maps` 7개만 바뀜(EN 5·CN 2). [실제 판 이상 없음 2026-10-28]
- **밉맵·필터**(2026-12-14, 공식 클라에서 확인 — Texture2D `m_MipCount`·`m_TextureSettings.m_FilterMode`): 공식 이펙트 텍스처는 거의 모두 밉맵이 없다(추출 텍스처
  기본 3,836개 중 3,834개·스킨 2,566개 전부가 `m_MipCount` 1; 7단계는 기본 둘), 필터는 Bilinear(스킨 둘만 Point, 하나 Trilinear). 플레이어는 three.js 기본대로
  모든 텍스처에 밉맵을 만들어 작게 그려질 때 줄어든 단계를 읽었다(아틀라스·4칸 줄무늬의 옆 칸 색이 번질 수 있음 — 그림 차이는 안 봄, 추론). 이제
  `fx_extract.py tex_wrap`이 밉 단계·필터도 읽어 `tex/wrap.json`·`skin/tex/wrap.json`에 [u, v, 1](한 단계)·[u, v, 0|1, 0](Point)로 적고, `FxLibrary.texture`가
  한 단계면 밉맵을 안 만들고 `minFilter` Linear, Point면 Nearest. `--wrap-only`가 스킨 폴더도 다시 씀(스킨 색인의 출처 팩). 다시 쓰며 기본 `wrap.json`에 빠져
  있던 Clamp 텍스처 36개(`AVG_mask_07` 등, 대개 적 이펙트 — `enemy_bindings.py --extract`가 추출만 하고 `merge_wraps`를 안 불러 Repeat로 그려짐)도 들어가고,
  그 길도 이제 합침. 재발 방지: `test/render/fx-texture-wrap.test.js` 「one mip level」·「tex_wrap reads m_MipCount」·「every extracted texture is listed」. [화면 미확인]

### 텍스처·메시 파일 이름 (2026-11-16)

- **증상**: 추출 텍스처 98개(`mask_28_sale#10_…`·`ines_##_mask_02_…`·`mint_X#O_05_…` 같은 스킨·콜라보 텍스처, 이펙트 564개가 씀)가 미리 받기와 캐시에서
  빠졌다. 화면에서는 `fxplayer.js`가 주소를 `encodeURIComponent`로 받아 그때그때 보였다.
- **원인**: 공유 파일(`tex/`·`mesh/`)의 이름은 공식 오브젝트 이름 + path id(`<m_Name>_<8자리>`)이고, 스킨 텍스처 이름에 `#`이 있다. URL에서 `#`은
  조각(fragment)의 시작이라 리소스 목록이 그런 경로를 거부한다(`public/js/resources.js validPath`, 그대로 둠 — `docs/rules/render.md` 「스킨 모델 소재」와 같은 이유).
- **고친 것**: `fx_extract.py file_name`이 모든 텍스처·메시 파일 이름을 만든다: `#` → `-`. 목록이 거부하는 글자(`?` `%` `\`)·경로 구분자·제어 문자·빈 이름은
  추출을 멈춘다. 빈칸·`:`·괄호·한자(`平面.001_…`)는 목록이 받으므로 그대로 둔다(주소는 `fxplayer.js`가 인코딩). 이미 `-`가 있는 이름(`GUA-X_…`)이 있어
  두 이름이 한 파일로 겹칠 수 있으므로, 한 실행에서 다른 오브젝트 이름이 같은 파일 이름에 닿으면 멈춘다(`Extractor.claim`). `--wrap-only`도 같은 함수로 찾는다.
  재질 키(JSON 안의 이름)·이펙트 프리팹 파일 이름은 바꾸지 않았다 — 기본 스킨 프리팹 이름에는 `#`이 없고, 스킨 프리팹(`--all-skins`)은 mix-D 추출기 스킨 차원 줄.
- 있던 추출물은 같은 함수로 이름만 바꿨다(98개, 이펙트 JSON 564개의 `img`, `tex/wrap.json` 13항목). 추출 JSON 골든은 `img` 이름만 바뀜(EN 6·CN 5 프리팹,
  20곳) — 골든 47개 프리팹의 다시 뽑은 `img`가 바꾼 추출물과 같다. [화면 미확인: 바꾼 이름의 텍스처가 그려지고 캐시에 드는지]
- 재발 방지: 원인 제거 — 추출기의 이름 함수 하나가 파일 이름을 정하고 모르는 글자에서 멈춤; `test/local-extract-fx-names.test.js`(이름 규칙·멈춤, 추출물이
  있으면 `local/fx` 모든 파일이 `validPath`를 통과).

### 입자 모듈·셰이더 패스 상태 — 충돌·속도 상속·속도별 크기, 컬링·깊이 쓰기·블렌드 (2026-10-22, 추출 누락 기준선의 todo)

- **입자 모듈 셋**(`fx_extract.py particle_system` → `fxplayer.js ParticleSystem`). 추출된 모든 프리팹이 한 가지 설정만 쓴다(클라 전수 158 프리팹 —
  다른 설정이 나오면 `fx_coverage`가 `module:… mode 1` / `type 1`로 알림):
  - `InheritVelocityModule` 운영자 95·적 16 — 전부 mode 0(Initial: 태어날 때 한 번), 배율 대부분 상수(−0.2~1, 곡선 6). → `mods.inherit` { mode, k }.
    월드 공간 계만 이미터 속도 × k를 더한다(Unity 매뉴얼: 이 모듈은 World 시뮬레이션 공간에서만 작동 — 로컬 계 33개는 아무것도 안 함). 이미터 속도 =
    그 노드의 직전 프레임 대비 월드 이동을 루트 좌표로(날아가는 투사체의 루트 이동 포함).
  - `SizeBySpeedModule` 민트 넷·적 둘(`xingdian` 별 입자) → `mods.sizeBySpeed` { x(y, z), range }: 속도가 `range`에서 차지하는 자리의 곡선 값을
    크기에 곱한다. 속도는 입자 속도 + 애니메이션 속도(VelocityOverLifetime·궤도·방사·노이즈 포함 — 공식 클라 `SizeBySpeedModule.Update`, 2026-11-05). 민트 S1·S2 범위의 별은 시작 속도 0.2–0.5 / 범위 0–10이라
    시작 크기의 0.08–0.15배 — 예전엔 시작 크기(최대 3) 그대로 커다란 검은 조각으로 보였다.
  - `CollisionModule` 운영자 28·적 14 — 전부 type 0(평면), 평면은 프리팹 안 노드(대개 하나), 중력 0이 대부분. → `mods.collide` { planes(노드 번호 —
    `collide_planes`), dampen, bounce, lifeLoss(`m_EnergyLossOnCollision`), minKill, maxKill, radius }; 평면이 없는 계 2개는 모듈을 뺌(충돌할 것 없음).
    공식 클라에서 확인(2026-11-06, `PlaneCollision`·`PerformPlaneCollisions`, 처음의 추정을 대신함): 평면 = 그 노드 위치·노드의 +y. 속도는 입자 속도 + 애니메이션 속도(× 속도 배율), 반지름은 크기 × `radius` × ½(3D 크기면 가장 큰 축).
    입자마다 **닿는 첫 평면 하나만**, 평면까지 거리 ≤ 반지름이면 부딪힌다 — **면도 방향도 안 본다**(평면 뒤 입자, 평면에서 멀어지는 입자도 부딪힘). 평면과 거의 나란한 입자(|법선 · 속도 방향| < 10⁻⁴)와 멈춘 입자만 빠진다.
    맞은 점 = 속도 선이 반지름 면과 만나는 곳. 맞은 점을 지난 길이와 속도를 반사해 (1 − `dampen`)을 곱하고, 그 법선 성분에 `bounce`를 곱한다. 입자 속도에는 결과에서 애니메이션 속도를 뺀 값을 쓴다.
    수명의 `lifeLoss`를 잃고, **들어온 속력**이 `minKill` 미만·`maxKill` 초과면 죽는다(`maxKill` 10인 계 14개 — 부딪히면 사라짐). 세 곡선은 입자 나이가 아니라 **시각 0**에서 읽는다(무작위 3계).
    예전엔 입자 속도만 반사해 속도 모듈로 움직이는 입자는 평면을 지나쳤고, 멀어지는 입자를 건너뛰었으며, 표면으로 밀어 놓았다. 애쉬락·백파이프 탄피·첸 더 던스트릭 S3 동전·머드락 돌 등. 시험 `test/render/fx-particle-modules.test.js` 「collision」 여섯. [화면 미확인: 공식과 나란히]
  - `ClampVelocityModule`(`mods.limit` { mag, dampen, drag }) — **입자 속도 + 애니메이션 속도 전체**를 제한한다(2026-10-24부터 VelocityOverLifetime까지, 2026-11-05부터 궤도·방사·노이즈까지; 관리자 제보
    「패신저가 가만히 대기할 때 무기 이펙트가 너무 과해서 하늘로 솟구친다」). 예전엔 시작 속도·중력·힘으로 쌓인 속도(`vel`)에만 걸려, 두 모듈을 같이 쓰는
    계 1031개(584 프리팹) 중 시작 속도 0·힘 없음인 289개는 제한이 아무것도 안 했다. 패신저 2재능 孤卒(주변 4칸에 적이 없을 때) 버프
    `pasngr_beidong_buff_02`의 번개 `shandian_da`(무기 점 `F_Weapon_A_cb`에 붙어 뼈와 함께 돎)는 시작 속도 0, 수명 동안 5 / s, 제한 0.7 → 0(수명 0.5부터
    0.94까지 줄어듦)·dampen 0.2라 공식은 무기 둘레에 머무는데, 우리는 수명(0.3–0.6 s)마다 1.5–3칸을 뻗어 나갔다(헤드리스 측정: 태어난 점에서 최대
    2.84 → 0.93칸, 남은 것은 노이즈 — 2026-11-05에 노이즈도 제한 안으로).
    공식 클라에서 확인(2026-11-05, 처음의 추정을 대신함): 시뮬 전 모듈 차례는 모양 → 시작 값 → 외부 힘 → 회전 → **속도(VelocityOverLifetime·궤도·방사) → 노이즈** → 속도 상속 → 힘 → **제한**이고,
    `MagnitudeUpdate`는 속도 + 애니메이션 속도의 합을 한계 쪽으로 줄인 뒤 입자 속도에 (합 − 애니메이션 속도)를 다시 쓴다. 구현이 그대로다: `vel` = 입자 속도, `avel` = 그 걸음의 애니메이션 속도. 궤도의 이동도
    걸음 앞 위치에서 재어 애니메이션 속도로 더한다(예전엔 적분 뒤에 위치를 돌렸다). 충돌도 같은 합을 반사한다(위 충돌 항목).
    시험 `test/render/fx-particle-modules.test.js` 「limit velocity」 둘. [화면 미확인: 패신저 孤卒 번개·노이즈와 제한을 같이 쓰는 1782계 — 공식과 나란히]
- **셰이더 패스 상태**(클라 `[uc]shaders.ab` Shader `m_ParsedForm` — Torappu 입자 셰이더 전부의 패스별 Cull·ZWrite·ZTest·Blend와 그것이 읽는 속성;
  `fxplayer.js renderState`):
  - 컬링(Unity CullMode 0 끔·1 앞면·2 뒷면): `_CullMode`를 읽는 것은 Disturb 계열(GrabPass 제외)·(CustomData) 계열·AlphaBlend(ZWrite)·Common·
    Dissolve Double뿐. Rim·Flipbook·MatCap·Toon/Outline·Dissolve Cutout은 늘 뒷면 컬링, 나머지(Additive·AlphaBlend·Dissolve·Mask …)는 늘 양면 — 이들
    재질의 `_CullMode`는 다른 셰이더에서 남은 값. 메시(MeshRenderer·스킨 메시·메시 입자)에만 적용(`meshSide`; Unity 프레임의 z 뒤집기로 three.js
    앞면 = Unity 앞면); 빌보드·트레일·선은 카메라를 보게 만들어지므로 양면 그대로(Unity도 뒷면 컬링에 안 걸림). 보이는 차이: 쿠오라·마터호른 S2
    돔 등 Rim 돔이 앞 반구만(예전엔 뒤 반구까지 겹쳐 그려 육각 무늬가 두 겹), Ram/Disturb(CustomData) 앞면 컬링 메시 입자(님프·클레멘티아 …)는 안쪽 면만.
  - 깊이 쓰기: `_ZWrite`를 읽는 것은 AlphaBlend(ZWrite)·Common·Cutout뿐 — Disturb Origin / Anchor 재질의 `_ZWrite` 1은 패스가 안 읽는다. 쓰이는 것은
    라플란드 더 데카덴차 소환물(`whitw2_token*`) 메시 입자와 첸 더 던스트릭 S3 꼬리(값 0).
  - 원본 블렌드: Disturb Origin / Anchor·Cutout만 `_SrcBlend`를 읽고 나머지는 SrcAlpha 고정. Disturb Origin 둘(노시스 S2·S3 버프의 돌 `shitou`)은
    One Zero = 불투명 덮어쓰기(뒷면 컬링·ZTest와 함께).
  - Unity 레거시 입자 셰이더: Additive(SrcAlpha One)·Alpha Blended(SrcAlpha OneMinusSrcAlpha)는 2 × `_TintColor` × 정점 × 텍스처로 이름대로 섞는다
    (재질에 남은 `_DstBlend` 0은 안 읽음). **Unity 기본 입자 재질** `Default-Particle`(= Legacy Alpha Blended Premultiply: One OneMinusSrcAlpha, 정점 ×
    텍스처 × 정점 알파, 색조 없음)은 이제 방출하는 계에서 읽는다(운영자 7·적 1 — 블레이즈 디 이그나이팅 스파크 S3 버프·텍사스 디 오메르토사 S1 시전·
    스펙터 디 언체인드 등); 방출하지 않는 빈 그릇 227개는 예전처럼 재질 없음.
- 추출: 묶음 46·적 묶음 18을 다시 뽑아 전후 대조 — 새 키 `inherit` 111·`collide` 38·`sizeBySpeed` 6 파일, 기본 재질 계 8(재질·`duration` 2); 그 밖은 이전
  재추출에서 빠졌던 `face.hold` 7(공용 `common_ignite_attack` 사본)·`fly` 1(실버애쉬 더 레인프로스트 독수리)뿐. 추출 JSON 골든 EN 1·CN 2(`inherit`만).
  테스트 `test/render/fx-particle-modules.test.js`. 아레나: 민트 S1 범위 별·쿠오라 S2 돔 확인, 충돌·속도 상속은 단위 시험만 [화면 미확인].

### 가득 찬 입자 계의 다시 채우기 — 방출 전에 끝나는 입자부터·스텝 안 방출 시각 (2026-10-31, 관리자 제보 「시빌라이트 에테르나 S3 발동 후 일부 이펙트가 보였다가 사라지기를 반복」)

- **증상**: 시빌라이트 에테르나(`char_4134_cetsyr`) S3 「재구성된 현재」(`skchr_cetsyr_3`)의 버프 `cetsyr_s_3` → `cetsyr_skill_03_buff_01`(그녀 몸 뒤 판·유리 조각)이
  몇 초 보였다가 몇 초 비기를 되풀이했다. 바인딩은 공식과 같다(S3 모드 `AuraHeal`의 세 버프 `cetsyr_s_3`·`[collect_hp_ratio]`·`[cal_hp_ratio]`가 스킬 내내
  buff_01·buff_02·buff_range_01을 붙이고, `[collect_hp_ratio]`의 2초마다 트리거가 `cetsyr_skill_03_burst_01`을 한 번 만든다 — 2초마다 나오는 바닥 물결은 공식).
- **원인**: 이 프리팹의 입자 1개짜리 계(`plane_boli_01`~`05`·`plane_01`·`plane_02`·`plane_03`·`beijing_qian` — 최대 입자 1, 초당 1개, 수명 1–4초 = 방출
  주기의 정수배, 재생 속도 0.4–1.2)는 입자가 죽는 순간 다음 입자가 나와야 끊김이 없다. `fxplayer.js` `ParticleSystem.advance`가 방출을 먼저 하고 수명 다한
  입자를 뒤에 지워, 그 스텝의 방출이 「가득 참」으로 버려지고 다음 주기까지(`plane_boli_01`은 2.5초) 비었다. 새 입자의 나이도 스텝 시작부터 세어 방출
  누적치보다 최대 한 스텝 앞서, 죽는 스텝과 다음 방출 스텝이 어긋났다.
- **고침**: 가득 찬 계는 방출 전에 이번 스텝에 끝나는 입자를 먼저 지운다(`reapDue`). 한 스텝 안에서 나온 입자는 그 안의 방출 시각부터 나이를 세고 그
  몫만 움직인다(Unity의 스텝 안 방출). 누적치가 1에 1e-3 모자라는 것은 이번 방출로 친다(나이와 누적치의 부동소수 합이 정수배 수명을 같은 스텝에 두도록).
  [추정·엔진: 죽은 입자를 방출 전에 치우는 갱신 순서와 스텝 안 방출 시각은 Unity 엔진 안쪽 — 근거는 이 프리팹들의 짜임(수명 = 방출 주기의 정수배인
  입자 1개 계는 끊김 없이 이어지게 만든 것)] 같은 짜임의 다른 프리팹(시빌라이트 에테르나 미진 꼬리 `ball_01` 등, 다른 오퍼레이터의 1개짜리 판)도 같이 고쳐진다.
- **확인**: 헤드리스로 S3 프리팹을 돌려 계별 입자 수 — 고치기 전 `plane_boli_01` 2.75–5.0초 0개, 뒤 빈 프레임 없음. 디버그 아레나 화면 녹화(6초, 약 50fps):
  그녀 발밑 칸의 2초마다 켜지고 꺼지는 밝기 변화가 사라짐. 테스트 `test/render/fx-particle-refill.test.js`. 관리자 디버그 아레나 확인 2026-10-31(이
  수정으로 바뀌는 오퍼레이터 이펙트 — 안젤리나 더 멜로우 위시 S1·클레멘티아 S2·S3·산크타 믹사파라토 S3 등, 고치기 전 빈틈 0.4초 이상인 것).

### 추출기가 못 읽던 모양 — 望 연결선·상자 표면·늘인 빌보드와 메시 pivot·메시 방출·클립이 움직이는 값 (2026-10-22, 추출 누락 기준선의 todo)

- **望 연결선** `token_wang_passive_01_line`(월드 공간 LineRenderer 셋 `andi`·`add`·`hei`, 1초 클립이 폭·알파를 움직임): 추출은 10-10부터 됐지만 점이
  저작값 (5, 2)–(7, 2) 그대로라 엉뚱한 곳에 그렸다. 클라 `WangStoneTriggerManager._TryTriggerStones`는 돌이 태어날 때 그 돌의 행·열에서
  돌을 모아 정렬하고 그 돌을 지나는 끊김 없는 줄만 남긴 뒤(`_CollectTmpTiles` → `_FilterContinuousCharacters`), 줄마다(2개 이상)
  `_PlayTriggeredLineEffect`로 선을 태어난 돌에 한 번 만들고 모든 LineRenderer의 점 0·1 = 줄 첫 돌·끝 돌의 `worldPosition`으로
  한 번 놓는다. → `fxgame.js linkLines`/`linkRun`: 시뮬 'wangLink'(이웃이 생긴 돌마다 — 태어난 돌과 이웃 모두)마다 그 돌에 새로 생긴
  방향의 줄을 찾아 `FxInstance.setLine`으로 양 끝을 놓고, 같은 순간 같은 줄은 한 번만. 끝점: 돌마다 칸 점(땅) — 공식 점은 돌의 `worldPosition` = 유닛 발밑(아래 「연쇄 공격」, 공식 클라에서 확인; 관리자 결정 2026-10-26 「공식처럼」,
  그 전엔 놓은 棋子 쪽이 공(활성 이펙트와 같은 자리, 2026-10-08)). 클라 선은 돌의 탄생 때 — 跟子는 착지('summon') 때 이어지므로 바로 그린다(2026-10-30까지는
  던지는 중인 跟子 끝을 `THROW_S` 뒤로 미뤄 0.25초 늦었음). 예전엔 활성(`first`) 때만 저작 점으로 틀었다. 아레나(Windows Chrome, 望 S1 자동 棋子): 선이 이웃 돌 사이에만, 1초 뒤 사라짐.
- **'wangLink'는 상태**: 돌의 활성 이펙트가 돌이 서 있는 동안 남으므로(STONE_ON) 늦게 들어온 화면 버퍼(`keepEarly`)만이 아니라 따라잡기·숨긴 탭
  (`runner.js keepsState`)·밀린 이벤트 버림(`interp.js isCosmeticEvent`)도 남긴다 — 세 곳이 `shared/protocol.js stateFx` 하나를 씀.
- **상자 표면·모서리** (`fxplayer.js boxSurface`): BoxShell(15)은 면 한 쌍을 넓이로 골라 그 축을 ±½에, BoxEdge(16)는 모서리를 길이로 골라 나머지 두 축을
  ±½에 둔다; `boxThickness`(축마다 0–1)는 반 크기 중 안쪽으로 들어갈 수 있는 몫. 예전엔 둘 다 부피(Box)처럼 뽑았다. 클라 상자는 거의 납작해(한 축 0 —
  BoxShell 50·BoxEdge 30 시스템 중 4개만 아님) Shell은 전과 같은 직사각형, **Edge는 직사각형 테두리**(불피스폴리아 버프 `fangkuai` 네모·플레임테일 S2 범위 등).
  [추정: 넓이·길이 가중 — Unity 샘플링 코드는 공개 안 됨]
- **늘인 빌보드(mode 1)·메시 입자(mode 4)의 pivot** (`fxplayer.js` 셰이더 `uPivot` vec3): 늘인 빌보드 1,669 시스템·메시 입자 179 시스템이 pivot을 갖는데
  2026-10-08 전체 적용 때 빌보드·정렬·수평 쿼드만 했다. 늘인 빌보드의 pivot은 2026-10-27 공식 엔진대로 고쳤다(아래 「그리기 순서·시트」의
  「늘인 빌보드」 — 머리를 속도 쪽으로 pivot y × 크기 y, 가로로 pivot x × 폭의 반; 이 줄의 「y = 늘인 방향, 길이 단위」 추정은 틀렸음). 메시: 빌보드와
  같은 + 부호로 메시 축의 pivot × 크기를 회전 전에 더함 → 2026-11-04 공식 클라 식으로 바뀜(「메시 입자 pivot」).
- **메시 방출** (Shape type 6, 클라 79 시스템·운영자 36·적 4 프리팹 — 대부분 범위 윤곽 메시 `general_range_08`·`FX_m_range_03_*`·`lap_s2range02` 위의
  반짝임): 추출 `shape.mesh`(메시 파일)·`place`(placementMode 0 꼭짓점·1 변·2 삼각형)·`meshCol`(m_UseMeshColors)·`meshMode`(m_MeshSpawn, 아래 「꼭짓점 차례」);
  법선 오프셋 0 — 다른 값이면 `fx_coverage`가 알림. 플레이어 `meshShape`/`meshSample`: 꼭짓점 균등, 변은 길이·삼각형은 넓이 가중(공식 클라에서 확인 2026-11-06, `DidModifyMeshData`·`GetPositionMesh`; 잘라내기 기준값을 256배 정수로 바꾸는 것은 모양 텍스처 `m_Texture` 몫이고 쓰는 계가 없다),
  방향 = 그 자리 법선(메시 파일엔 법선이 없어 three가 삼각형으로 계산 — 감은 방향이 Unity 앞면과 같음), 정점 색이 있으면 시작 색에 곱함(없으면 흰색 —
  Unity 매뉴얼의 「재질 색」은 MeshRenderer 모양에만 해당). 예전엔 한 점에서 뿜었다(범위 반짝임이 범위 가운데 한 점).
  - 꼭짓점 차례(m_MeshSpawn mode 1 Loop, 아스카론 스킨 「옥 누각에 머물러」의 `ascln_skill_01_start_04_sale#21` — 꼭짓점 4개짜리 사각형에서 한 번에 넷을
    내는 계들): 공식 엔진(`ShapeModule::Start`·`EmitterStoreMeshData`)은 그 계가 시작된 뒤 낸 입자 수를 세어 n번째 입자를 꼭짓점 n mod 꼭짓점 수에 둔다.
    속도·간격(spread)은 꼭짓점 방출에서 읽지 않고, 다시 시작하면 0부터. 그래서 네 귀에 하나씩 선다(무작위로 두면 겹치는 귀가 생김). 변·삼각형의 차례와
    mode 2 PingPong은 쓰는 계가 없어 재생하지 않는다(`fx_coverage`가 알림). 재발 방지: `test/render/fx-mesh-shape.test.js`, `test/fx-coverage.test.js`.
- **클립이 움직이는 값** (`fx_extract.py ANIMATED_VALUES` → `fxplayer.js PS_ANIM`/`UVT_ANIM`): Mecanim 바인딩(경로의 crc32)·레거시 곡선(경로 이름)이
  ParticleSystem의 `EmissionModule.rateOverTime.scalar`/`minScalar`(운영자 13)·`ShapeModule.radius.value`(5)·`SizeModule.curve.scalar`·
  `InitialModule.gravityModifier.scalar`·`InitialModule.startColor.maxColor.*`·`TrailModule.colorOverLifetime.maxColor.*`·`looping`·`simulationSpeed`(2026-10-22, 묶음 J —
  에이야퍄들라 더 크비트 아스카 S2 범위의 단계 클립이 처음 나옴), TrailRenderer `m_Time`,
  MeshRenderer `m_Enabled`, FxUVTweener `xspeed`/`yspeed`/`secondXSpeed`/`secondYSpeed`를 움직이면 트랙 `ps:<경로>`·`trail:time`·`mr:enabled`·`uvt:<필드>`.
  플레이어는 그 시스템·트레일만의 사본에 매 프레임 쓰고(정의는 인스턴스끼리 공유), 움직이는 UV 속도는 프레임마다 속도 × 시간을 더한다(클라 `Update`).
  꺼진 VelocityModule을 켜는 클립(적 `mcmstr_buff_04_start` 하나, 2026-10-23): 그 시스템만 꺼진 모듈을 `mods.velOL`에 `on: 0`으로 싣고
  (`fx_extract.py clip_modules` — 클립이 켜지 않는 꺼진 모듈은 예전처럼 안 실음), 트랙 `ps:VelocityModule.enabled`가 `on`을 켠다. 기본 상태 밖 Animator 클립은 아래 「애니메이터 상태」.
- 추출: 운영자 32·적 10 묶음(+ 보고가 꼽은 `ghost2`)을 다시 뽑아 전후 대조 — 3,060 파일 중 73개, 새 키 `shape.mesh`·`place`·`meshCol` 40 파일과
  트랙 이름(`attr:` → `ps:`·`trail:`·`mr:`·`uvt:`) 36 파일뿐. 추출 JSON 골든 EN 2·CN 1 갱신. 보고 todo 운영자 26 → 17·적 21 → 8.
  테스트 `test/render/wang-stone-fx.test.js`(연결선·stateFx·상자 표면)·`fx-mesh-shape.test.js`·`fx-clip-values.test.js`. 아레나(Windows Chrome, 전후):
  아스카론 S3 범위의 붉은 점이 오퍼레이터 몸 → 범위 윤곽 꼭짓점, 에이야퍄들라 더 크비트 아스카 S2 범위 반짝임이 윤곽 변에. 늘인 빌보드 pivot·클립 값·BoxEdge는 작아서
  판단 못 함 [화면 미확인].

### 애니메이터 상태 — 상태 기계·끝날 때 트리거·버프 진행 단계·무작위 그룹·모듈 변형 (2026-10-22, 추출 누락 기준선의 todo, 공식 클라에서 확인)
- **무엇이 틀렸나**: 추출이 컨트롤러의 `m_AnimationClips[0]` 하나만 틀었다. 클립이 둘 이상인 컨트롤러 운영자 23·적 3 프리팹(+ 한 상태뿐인 니어 더 래디언트 나이트·
  머드락 버프 둘)에서 그것은 대개 기본 상태의 클립이 아니었다 — 에이야퍄들라 더 크비트 아스카 S2 범위는 기본 0단계 대신 2단계, 파투스 S3 버프·루멘 버프는 시작 대신
  루프. 그리고 기본 상태 다음 상태(시작 → 루프, 루프 → 끝)로는 넘어가지 않았다.
- **상태 기계** (`fx_extract.py state_machine` → 정의 `sms`: 상태·클립·전이·조건·파라미터 기본값, 첫 층만): 상태가 둘 이상이면 그 상태들의 클립을 모두 뽑고(`clips[].sm`),
  한 상태면 그 상태의 클립 하나. 플레이어(`fxplayer.js stepSm`/`applySm`)는 Mecanim처럼 돈다 — 현재 상태의 클립을 들어간 때부터 틀고, 매 프레임 그 상태에서 나가는
  전이(아무 상태 전이 먼저, 그다음 컨트롤러 순서)를 본다: exit time(정규화 시간; 루프 상태의 1 미만 값은 루프마다 그 지점을 지나는 프레임에만 — Unity 매뉴얼,
  루프 아닌 상태는 그 뒤 계속 [추정]), 조건(`if`·`ifnot`·`gt`·`lt`·`eq`·`ne`; 트리거는 그 전이가 시작될 때 소모). 전이 길이(초, `norm`이면 원래 상태 길이 배수) 동안 두
  상태의 클립을 무게로 섞고(둘 다 시간이 흐름), 어느 클립도 안 움직이는 값은 기본값으로 섞는다(WriteDefaultValues — 클라 상태 모두 켜짐). 이펙트의 클립 시간
  (`duration`·`clipLen`)은 기본 상태 클립만 센다. 블렌드 트리·둘째 층·속도 파라미터·상태 기계 밖 전이는 안 읽음 — 나오면 `fx_coverage`가 알림(지금 0).
- **끝날 때 거는 값** (`animFin`, 이펙트의 끝 = 클라 `Effect.FinishMe` → 행동마다 `OnFinish` = 우리 `FxInstance.stop`, 공식 클라):
  - `TriggerAnimatorWhenFinish`(`OnFinish`·`Awake`): 자기 GameObject의 Animator에 트리거 `_customKey`, 없으면 `OnFinish`(`.cctor`).
    **`delayToRecycle` > 0일 때만**(= `_delayToFinish`, 우리 `finish`) — 글래디아 S1~S3 줄·버프·S3 작살 머리, 루멘 S1 범위·버프.
  - `OnFinishAnime`(`Init` GetComponentInChildren, `OnFinish`): `_isTrigger` → 트리거, `_isInt` → 정수 0/1, 아니면 bool — 실버애쉬 더 레인프로스트 S1 방패·S3 범위.
  - `SwitchAnimatorStateWhenFinish`(`OnFinish`): `delayToRecycle` > 0이면 `Animator.Play(_stateName)` — 이네스 S3 표식 비행 끝.
  - `SetAnimatorTriggerOnEvent`(`OnFinish`, `_event` ON_FINISH 0): 트리거 — 켈시 에스페란타 S3 순간이동 꼬리(CN).
  - `SetAnimatorTriggerByCondition`(`_UpdateAnimator`) + `AuraProjectileSetAnimatorTrigger`(`GetValue`·`SetTriggerValue`): 오라 투사체가 멈출
    때(`ScalableAuraHitBehaviour.OnProjectileStop` — `ThrowEffect`는 부모만 바꿈 — 그다음 `FinishMe` 대신 `SetTriggerValue`) `OnFinish` → 쏜즈 더 로드스타 S2
    오라의 1.47초 끝 클립. 우리는 `zoneFx`가 그 오라를 끝내는 순간(`until`)에 건다. [추정: 클라는 그 뒤 입자가 다 사라질 때 회수 — 우리도 방출을 멈추고 끝 클립·입자가 끝나면 지움]
  - 끝난 뒤(`stop`) 이펙트는 그 끝 상태의 클립(루프 아님)이 다 틀릴 때까지 남는다(`smSettled`) — 전엔 멈추는 순간 클립을 끝난 것으로 쳤다. 대개 `finish`(풀 회수)가 먼저 온다.
- **코드가 거는 값**: 라플란드 더 데카덴차 S3 드론 꼬리 — 스킬 끝 `Whitw2Skill3FunnelRangedAttack.OnDetached`가 각 드론 투사체 `_mainEffect`의 Animator에
  정수 `OnEnd` = 1(`s3_idle` → `s3_end01`), 투사체가 멈춰 0.35초(`finish`) 뒤 회수 → `fxgame.js endWolves`(전엔 스킬 끝에 바로 지움). 문자열 `OnEnd`를 쓰는 코드는
  이것뿐 — 첸 더 던스트릭 S3 궤적의 `OnEnd` 트리거와 적 셋(`smdeer`·방호 조끼·머드락)의 둘째 상태는 거는 곳이 없어 공식도 기본 상태 그대로(공식 클라에서 확인: 코드의 `OnEnd` 참조는 드론 꼬리 하나, 켜진 핫픽스에도 없음).
- **버프 진행 단계** (`animSrc`): `SetAnimatorFloatByCondition`(`OnPlay` · `Update` — 바뀌면 정수/실수로)에 `BuffProgressFloatSource`(`GetValueOnPlay`
  = `_defaultVal`, `GetValue` = 끝나면 `_finishedVal`, 아니면 `_curve`(주인 첫 버프 `_buffKey`의 블랙보드 `_progressKey` ÷ `_maxKey`, [0, 1]))를
  `fxplayer.js srcValue`(Hermite 곡선, 무한 접선 = 계단). 하나뿐: 에이야퍄들라 더 크비트 아스카 S2 범위 — `agoat2_s_2[shield]` `value`/`dynamic` → 단계 2(≥ 0.5)·1(> 0.01)·0. 시뮬
  키트가 장벽 흡수 때마다 남은 몫(100분의 1, 올림)이 바뀌면 키트 fx `buffProgress` { id, key, r }(그림 없음, `fxgame.js buffProgress`); 알림 전엔 가득 찬 것으로 [추정].
  같이 고침: 그 범위 이펙트를 즉발 스킬의 시전 창(~1초) 루프로 틀어 곧 사라졌다 → 키트 fx `shield` { duration }(장벽 12초) 동안(`kitofficial.js shield`, `KIT_OWNED`).
  2026-10-23(바인딩 표 대조): 그 범위 이펙트는 버프가 아니라 버프를 쥔 능력 `skchr_agoat2_2/Shield/Aura`의 `_effects`이고, `agoat2_s_2[shield]`의
  ON_BUFF_TRIGGER가 `value`가 다 깎이면(`< 0`) 그 능력을 끊는다(`InterruptAbility` `Shield`, 공개 템플릿 데이터) → 남은 몫 0의 `buffProgress`에 범위 이펙트도 끝냄
  (`fxgame.js buffProgressOn`; 전엔 깨진 뒤에도 `duration` 동안 남았다). 화면 확인 없음.
- **무작위 그룹** (`rgroup`, `EmitterRandomGroup` `_PickOneEmitter`): 틀 때 `_selfExcluded`가 아니면 1/(n+1) 확률로 자기, 아니면 자기를 멈추고 `_effectPickFrom` 중
  하나(`BattleController.randomTrivial`)를 주인에게 만들고 자기는 끝냄(`_finishEffectWhenSelfFinish` 0) — 로즈몬티스 S3 명중 A/B → `fxgame.js randomPick`(`play`·`spawn`).
- **모듈 변형** (`equipFx`, `SwitchableWhenContainsEquipment` `_TrySpawnHookEffect`·`OnFinish`): 주인이 그 모듈(`UniqueEquipPair` key·level)을 달았으면 hook 이펙트를
  주인에게 같이 만들고(`_pauseWhenSwitch` 0 — 원래 것도 계속) 끝날 때 같이 끝냄 — 모스티마 S2 범위 둘(`uniequip_003_mostma` 1~3단계 모두 `_equipment_01`) →
  `fxgame.js equipVariant` + `FxInstance.adopt`. 렌더는 모듈 단계를 모름 — 클라 hook이 1~3단계를 모두 같은 프리팹으로 적어 결과가 같다(추출 `equipFx`, 공식 클라에서 확인). 정예 모스티마가 그 모듈일 때만.
- 무작위 그룹 후보·모듈 변형은 `index.json emitted`(이름 규칙이 따로 틀지 않음).
- 추출: 운영자 14·적 3 묶음 다시 뽑음 — 3,060 파일 중 31개, `sms`·`clips`·`animFin`·`animSrc`·`rgroup`·`equipFx`와 파투스 넷의 `duration`만. 추출 JSON 골든 EN 2
  (`agoat2_skill_02_range_01`·`whitw2_skill_03_token_trail_01`), CN 그대로. 시뮬 골든 `roster-048`의 `buffProgress` 4개만, 이벤트 골든 `roster-048`(범위가 키트 이벤트로).
  테스트 `test/render/fx-animator-states.test.js`. 아레나(Windows Chrome, 전후 캡처): 루멘 S1 범위가 시작 끝 모습에 멈춰 있던 것 → 대기 루프로 깜빡임, 에이야퍄들라 더 크비트 아스카
  S2 범위가 0단계에서 2단계로 섞여 들어감(2단계의 흰 안개가 전과 조금 다름), 쏜즈 더 로드스타 S2 오라가 끝 클립 뒤 사라짐; 끝 클립 장면 자체·공식 대조는 [실제 판 이상 없음 2026-10-28].

### 패신저 S3 폭풍·낙뢰 (2026-10-16, 관리자 제보 「패신저 S3 이펙트가 안 나와」)

- 원인: 키트 fx `'storm'`이 `zoneFx`를 타지 않아(위 글래디아 회오리와 같은 꼴) 2D 원(`areaAway`)만 그려졌고, 낙뢰 `'lightning'`은 절차 번개선
  (`fx.js` bolt)이 매번 패신저에게서 대상으로 나갔다 — 공식 프리팹은 시전 루프 `pasngr_skill_03_start`만 나왔다.
- 클라(EN `[uc]skills.ab` `skchr_pasngr_3`, `[uc]projectiles.ab` `projectile_chr_pasngr_s3`): 투사체가 바로 도착(`_immediatelyReach`)해
  `_effectsWhenReached` `pasngr_skill_03_range`를 멈출 때까지 두고(`_clearReachedEffectWhenStop`), 낙뢰마다 연쇄 그래픽이 첫 대상에
  `_specialHitEffect` `pasngr_skill_03_hit`(`_playSpecialEffectOnFirstOne`), 맞은 대상에서 다음 대상으로 `_mainEffect` `pasngr_attack_line`,
  맞는 대상마다 `_effectsWhenHit` `pasngr_attack_hit`.
- 고친 것: `char_modes.py`가 연쇄 그래픽을 `skills[i].chain` { line, first }로 기록(지금은 패신저만 다시 추출). 키트의 'lightning'에 `i`(그 낙뢰의
  몇 번째 대상)·`from`(앞 대상)을 실음(그림 전용 — golden은 fx 종류별 개수만 셈). `fxgame.js`: `'storm'` → `zoneFx`, `'lightning'` → `chainFx`
  (첫 대상 `first` + `target`, 다음 대상부터 선). 선은 2026-10-16 아래 「연쇄 공격」의 대조로 낙뢰 한 번에 **한 줄**, 맞은 대상들의 **발밑**
  (`projectile_chr_pasngr_s3` `_playEffectOnHitPoint` 0 → `skills[i].chain.hit` 0; 그 전에는 튕김마다 HIT 점 → HIT 점 한 토막씩, `startLine`).
  공식 번들이 없거나 품질 low면 절차 번개선이 `from`에서 나간다.
- 확인: 단위 `test/render/fx-cast-timing.test.js` 「패신저 S3」, `test/content/kits_t6.test.js` 「异客: S3 storm」(i·from). Windows Chrome 디버그
  아레나(샌드백 1·2개, 지금 발동): 13칸 마름모 장판 `pasngr_skill_03_range`, 낙뢰 8번 `pasngr_skill_03_hit`, 두 샌드백 사이 `pasngr_attack_line`,
  오류 0. 한 줄 고침 뒤(아래 「연쇄 공격」 확인 줄) 낙뢰 16번에 선 18개, 점 3개·높이 0. [화면 미확인: 실제 판·공식 녹화 대조(장판 크기, 선 높이)]
- 장판 끝 (2026-10-17, 관리자 제보 「패신저 S3 이펙트가 스킬이 끝났는데도 안 사라짐」): 폭풍 4초가 끝나면 `zoneFx`가 장판을 방출만 멈춰,
  `pasngr_skill_03_range`의 먹구름 `wuyun`(수명 50 s 입자 하나)이 살아 있는 동안 장판 전체(테두리 메시 포함)가 46초 더 남았다. 클라
  `EffectBehaviour.OnProjectileStop`(공식 클라)은 `_effectsWhenReached`에 `Effect.FinishMe` — 프리팹의 `_delayToFinish`
  뒤(없으면 바로) 회수. 고친 것: `zoneEnd` — 장판(`zone.fx`)은 끝 시각 + `finish`에 바로 지움(`finishAt`); 쏜즈 더 로드스타·글래디아 등 같은
  길의 장판도 같다. 오라(`zone.aura`, `ScalableAuraHitBehaviour.OnProjectileStop`)도 `FinishMe`지만 `AuraProjectileSetAnimatorTrigger`가
  있으면 애니메이터 트리거로 끝나 이번에는 그대로(방출만 멈춤). 확인: `test/render/fx-cast-timing.test.js` 「패신저 S3」, Windows Chrome 디버그
  아레나(샌드백 3개, 지금 발동, 매초 살아 있는 FxInstance): 옛 코드 시전 14초 뒤에도 `_range` 1, 고친 뒤 폭풍 끝(약 4초)에 0, 오류 0.

### 모드 없는 스킬의 투사체 꼬리 — 스킬 자체 투사체·Default 꼬리 (2026-10-16, 이펙트 연결 전수)

- 원인: 공격 모드를 바꾸지 않는 스킬(`modeNow` −1 — 号角 S1, 歌蕾蒂娅 S1, 流星 S1·S2, 异客 S1, 维什戴尔 S1 …)이 켜져 있는 동안 `trailShot`이
  모드 −1의 꼬리를 찾지 못해 공식 꼬리 없이 `fx.js`의 절차 투사체만 나갔다. 스킬 프리팹이 쏘는 투사체(`[uc]skills.ab` 능력의
  `_projectileKey`)의 `_mainEffect`(`horn_skill_01_trail_02` 등)는 추출되고도 아무도 틀지 않았고, 지속 스킬(焰影苇草 S2 등) 동안의 일반 공격도
  Default 꼬리 대신 절차 투사체였다.
- 클라: 이런 스킬은 공격 모드가 그대로라 일반 공격은 Default 모드의 투사체를 쏜다. 지속 없는 스킬(표 `duration` ≤ 0 — 즉시 시전·충전·다음 공격)은
  발동하면 스킬 프리팹 능력이 자기 투사체를 쏜다. 시뮬은 그런 스킬의 'skill' 켜짐 창을 그 공격('atk')에서 닫는다(디버그 아레나 이벤트 순서로 확인:
  号角 S1·歌蕾蒂娅 S1·流星 S1·异客 S1·维什戴尔 S1·断崖 S1·崖心 S1·至简 S2·伊内丝 S1·跃跃 S1·小满 S1·妮芙 S2·锡人 S1·雪猎 S1·溯光星源 S2).
- 고친 것: `char_modes.py`가 스킬 프리팹 능력의 투사체 `_mainEffect`를 `skills[i].shot`으로 기록 — 연쇄 그래픽의 선(`chain.line`)은 빼고, 이름이
  `_line`인 것(밧줄·연결선: `glady_skill_01_line`, `halo2_skill_02_line_01`)은 뒤로 [추정: 이름으로 가름 — 프리팹 필드로는 구별 안 됨]. 표 지속이
  있는 스킬은 기록하지 않는다(焰影苇草 S2의 불덩이는 쿨다운 20 s짜리 따로 도는 능력, 키트 'strike'). `fxmap.js modelessTrail` + `fxgame.js
  skillTrail`: 모드 없는 스킬 동안 'skill' 켜짐 뒤 첫 'atk'(같은 순간의 'atk'들 — 断崖 S1의 두 대상)은 `shot[0]`, 나머지는 Default 모드 꼬리.
  붙는 자리는 그 모드의 `shotFrom`(스킬 투사체는 Muzzle) [추정: 스킬 능력의 `_mountPointType`은 안 읽음].
- 스킬 창 안에 'atk'이 없는 스킬(流星 S2 'volley', 崖心 S2 'pull', 波登可 S2·锡人·引星棘刺 'zone')의 `shot`은 2026-10-21부터 키트 이벤트가
  날린다 → 아래 「키트 이벤트가 쏘는 스킬 투사체」.
- 남은 것: charpack 모드의 두 번째 투사체(耶拉·洛洛·至简 드론)와 다른 필드로 이어진 투사체(伺夜 S3, 魔王 재능, 丰川祥子 S1 음표 2~8, 号角 S2
  `_full`)는 이 기록에 없다(관리자 노트 「이펙트 연결 전수」). 寒芒克洛丝 재능 화살·琳琅诗怀雅 S3·伊内丝 S3 되돌림·凯尔希·思衡托 S2는 2026-10-21 →
  아래 「다른 필드 투사체」·「대상 쪽별 능력」.
- 확인: 단위 `test/render/skill-shot-trail.test.js`. Windows Chrome 디버그 아레나(지금 발동 3번, `FxInstance` 프리팹 집계): 号角 S1
  `horn_skill_01_trail_02` 3, 歌蕾蒂娅 S1 `glady_skill_01_trail` 5, 流星 S1 3, 异客 S1 `pasngr_skill_01_trail` 2(첫 발은 불러오는 중), 维什戴尔 S1 2,
  断崖 S1 3, 焰影苇草 S2 일반 공격 `reed2_attack_trail` 7(불덩이 꼬리 없음), 오류 0. [화면 미확인: 공식 녹화와 꼬리 모양·속도 대조]

### 투사체 정지 이펙트·스킬 투사체 명중 (2026-10-16, 이펙트 연결 전수)

- 원인: `char_modes.py Projectiles`가 투사체의 `_effectsWhenStop`(클라 `EffectBehaviour.OnProjectileStop`: 투사체가 멈춘 자리)을 읽지 않아
  维什戴尔의 착탄 폭발(`wisdel_attack_01_hit_02`, S1·S2·S3 `_hit_02`)이 안 나왔다. 위 절의 스킬 투사체(`shot`) 공격도 명중은 이름 규칙
  ('skillHit')이라 그 투사체의 명중(`pasngr_skill_01_hit`, `ayer_skill_01_hit` …)이 안 나왔다.
- 고친 것: 남는 투사체가 아닌 것(`_clearReachedEffectWhenStop` 0 — 맞은 자리에서 멈춤)의 `_effectsWhenStop`은 그 투사체의 `hit` [추정: 멈춘
  자리 = 맞은 대상]. 남는 투사체(장판)의 것은 끝날 때 나오는데 풀의 모드·스킬에는 없어 읽지 않는다(伊内丝의 것은 재능 장치). `skills[i].shotHit`
  = `shot[0]`을 쏘는 능력의 `_hitEffects` + 그 투사체의 시작·명중(维什戴尔 S1은 S1_Common의 것 — 여진 S1_Shock 것이 아님); 없으면 기록 안 함
  (号角 S1 포탄은 자기 명중이 없고 뒤의 조명탄이 맞음 → 이름 규칙 그대로). `fxgame.js takeShot`이 그 공격을 `lastAtk`에 `shot`으로 남기고
  'dmg'에서 `shotHit`을 튼다.
- 안 한 것: 한 공격의 하위 투사체 명중(`_additionalProjectile(s)`·재능 `_projectileKey` — 伺夜 S3, 至简 S2, 寒芒克洛丝 재능 …). 시뮬은 한 'atk'의
  피해를 같은 틱의 여러 'dmg'로 보내는데 그 순서가 하위 투사체와 1:1이 아니다(寒芒克洛丝의 두 번째 피해는 특성 이중 사격이지 재능 화살이 아님) —
  오퍼마다 키트와 맞춰야 한다. 혼(号角, char_4039_horn) S2 `_burstProjectiles`(Full Burst)는 수동 조기 종료 때만 나가 자동 전투에는 없다
  (2026-11-16 공식 클라에서 확인: `BurstRangedAttack.GetProjectileKey`가 `_burstProjectiles`[남은 탄 − 1]을 고르고, 그 공격 묶음은
  `BurstCastSkill`의 수동 종료가 과부하 중에만(`_burstOnOverload`) 부른다) — 그래서 `projectile_chr_horn_s2_full_02~05`·`_melee_02~05`의
  명중·꼬리 12줄은 `test/render/fx-unplayed-local-list.js`에 'ok'로 남는다(저장 단계별 탄이 아님). 迷迭香 Attack_A/B는
  `_selectMethod` 0 선택기 아래라 번갈아인지 둘 다인지 공식 클라에서 확인 필요(지금은 A만 「대안 공격」으로 읽음).
- 확인: 단위 `test/render/skill-shot-trail.test.js`. Windows Chrome 디버그 아레나: 维什戴尔 S1 `wisdel_skill_01_hit` 3·`_hit_02` 3, 일반 공격
  `wisdel_attack_01_hit_02` 3, S3 `wisdel_skill_03_hit_02` 2, 异客 S1 `pasngr_skill_01_hit` 3, 歌蕾蒂娅 S1 `glady_skill_01_hit` 7, 断崖 S1
  `ayer_skill_01_hit` 3, 오류 0. [화면 미확인: 폭발 크기·자리 공식 녹화 대조]
- 아르케토(`char_332_archet`, 오퍼레이터) S1·S2의 둘째 화살 (2026-12-16, 공식 클라에서 확인): ① S2 튕기는 화살 `projectile_chr_archet_s2`의
  맞힘 이펙트 `archet_skill_02_hit`(`EffectBehaviour` `_effectsWhenHit`)는 **타격마다** 나온다 — `BounceHitBehaviour`가 닿은 적을 곧바로 치고 나머지를
  `_perDamageInterval` 0.15초 간격으로 예약(그 람다가 `DealHitTarget(대상, false)`)하고, 그것이 `SelectorHitBehaviour.DealHitTarget` →
  `Projectile.DealHitTarget` → 가상 `OnHitTarget`(슬롯 52)으로 가서 행동마다 `OnHitTarget`, `EffectBehaviour.OnHitTarget`이 대상이 살아 있으면
  `_effectsWhenHit`을 만든다(프리팹에 `_onlyPlayHitEffectOnce` 없음). 피해(`ActionController.OnHitTarget`)보다 먼저라 회피된 타격에도 나온다. 그래서
  키트(`op-archet.js`)가 S2의 타격마다 'dmg' 순간 `projectile_chr_archet_s2`(`momentOnVoid`)를 싣고 `kitofficial.js` `hit.archet`이 그 키의
  `hit`(`tpl` `role: 'hit'` — `build-fx-plays.mjs`가 바인딩 행에서 읽음)을 맞은 적에 한 번씩 그린다; `fxgame.js skillShotFx`는 S2 화살이 닿을 때
  그리지 않는다(`BOUNCE_SHOT.archet_2.dmgHits`). 전: 그린 화살이 닿을 때 한 번(한 적에 다섯 번 치는 첫 적도 한 번). ② S1 흩뿌린 화살('volley'
  `skill: 'archet_1'`, `from`·`speed`)은 `kitofficial.js volley.archet`이 `projectile_chr_archet_s1_2`의 `_mainEffect` `archet_skill_01_trail_02`를
  닿은 적의 명중점에서(그 적이 방금 쓰러졌어도 — `fromDead`, 뷰가 없으면 사건의 점 = 그 적의 자리) 각 적에게 사건의 속도(기록 `scatter.speed` 6)로
  날리고 닿을 때 그 `_effectsWhenHit` `archet_skill_01_hit_02`를 그린다(이름은 둘 다 `plays.json` — 손 이름 없음). 전: `skillShotFx`가 그것을 S2
  튕김으로 보고 `BOUNCE_SHOT`의 S2 꼬리 `archet_skill_02_trail_02`를 그렸고(761c7eefd 앞에는 그녀의 총구에서 S1 꼬리로) 맞힘은 S1 두 이름 모두.
  [화면 미확인] 재발 방지: `test/render/skill-shot-alt-fx.test.js` 「空弦 S2: its hit effect on each of its hits」·「空弦 S1 'volley' `from`」
  (렌더 두 파일을 되돌려 실패를 봄).
  ③ S1 주 화살 `projectile_chr_archet_s1`의 꼬리·맞힘은 제 것 하나씩(`archet_skill_01_trail`·`archet_skill_01_hit`, 2026-12-16, 공식 클라에서 확인):
  그 `ScatteredProjectileHitBehaviour`의 `_projectileKey`(`projectile_chr_archet_s1_2`)는 `EmitScatteredProjectile`이
  `CreateProjectileFromProjectile`로 따로 만드는 투사체라 그 꼬리·맞힘(②)은 주 화살의 것이 아니다. 전: `char_modes.py Projectiles.effects`가
  행동의 `_projectileKey`·`_subProjectileKey`·`_childProjectileKey` 투사체의 이펙트를 통째로 합쳐 S1 `shot`이 `[_trail_02, _trail]`(주 화살이
  흩뿌린 화살의 꼬리로 날았다 — `fxmap.js modelessTrail`은 `shot[0]`)·`shotHit`·`target`이 `[_hit_02, _hit]`(맞힘 둘). 풀의 오퍼레이터 중
  그런 행동을 가진 투사체는 이것뿐이다(추출 전후 표 대조: 아르케토 S1만 바뀜). 적 탄은 `enemy_bindings.py`가 하위 투사체를 `sub`로 따로 적어 합치지
  않는다(같은 클래스의 `projectile_enemy_ltsmag`는 쓰는 적이 없음). 재발 방지: 원인 제거 — `char_modes.py Projectiles.effects`가 투사체 제 행동의
  이펙트만 읽음.
- 버프가 쏘는 투사체의 그림 속도(2026-12-16): 토스카(`char_4244_tocka`, 오퍼레이터) S3 효과의 이동(`'tockaMove'`)은 `shot.emits`의 기록 속도를
  사건으로 받아 날린다(손 값 삭제) → 위 토스카 문단 「S3 효과의 이동」.
- 능력이 쏘는 투사체의 그림 속도(2026-12-16): 키트 규칙(`kitofficial.js`)의 `fly`는 손 값이 아니라 사건의 `speed`(키트가 그 투사체 키의
  추출 기록에서 실음)다. 기록은 둘 — 버프가 쏘는 것은 `shot.emits`(`tier1.js emitRec`), 그 밖에 오퍼레이터 프리팹의 능력이 이름을 적은 모든
  투사체는 `shot.named`(`op_projectiles.py named_keys`: 능력의 `_…ProjectileKey(s)` 필드 — 모드 밖 것도, `build-data.mjs opShot` →
  `tier1.js namedRec`). 옮긴 것: 타락사쿰(`char_4222_taraxa`, 오퍼레이터) S2 두 번째 치유·튐 치유(`taraxaSecond`·`taraxaSplash`, emits),
  비이(`char_4226_veen`, 오퍼레이터)의 저장 에너지(`veenVolley` `speed`·`mspeed` — `Trait/ChargeableGroup`의 `ChargeAttackDefault`·
  `ChargeAttackS2` `_projectileKey`·`_mergeProjectileKey`)와 S3 튕김(`veenBounce`), 스와이어 디 엘리건트 위트(`char_1033_swire2`, 오퍼레이터)
  S3 끝의 금화(`coin`, `CommonAbilities/RandomGold` — 이 모드에서 S3가 닫히지 않아 보내는 키트가 없음), 이네스(`char_4087_ines`,
  오퍼레이터) S3 회수(`beam`, S3 공격의 `_extraProjectileKeys`). 값은 전과 같다(10·5·10·10·8·10). 사건에 속도가 없으면 그리지 않는다.
  둘째 묶음(같은 날): 제시카 더 리버레이티드(`char_1034_jesca2`, 오퍼레이터) S3 포탄(`bombardShell`, `projectile_chr_jesca2_s3_bomb` 5 —
  시뮬의 비행도 같은 기록을 읽어 키트의 손 상수 `BOMB_SPEED`를 지움), 엑시아 더 뉴 커버넌트(`char_1041_angel2`, 오퍼레이터) S3 좌표 포격
  (`airstrike` `fireToToken`, `projectile_chr_angel2_s3_start` 10 — named), 소환물의 스킬·재능 탄은 이미 키트가 비행 시간을 재던 기록
  (`skillShots`·`shot.talents`, `shotPath`)의 `speed`를 함께 실음: 위셔델(`char_1035_wisdel`, 선발 오퍼레이터)의 혼령의 그림자 일격(`burst`,
  `sktok_wisdel_wward` → `projectile_chr_wisdel_token` 15), 뮤엘시스(`char_249_mlyss`, 오퍼레이터)의 유동체 분열(`split`,
  `projectile_chr_mlyss_wtrman` 4 — 재능 2 `shot.talents[2]`·S3 `skillShots.sktok_mlyss_wtrman_3`; 속도가 없으면 탄만 빼고 복제의 이펙트는 그림).
  재발 방지: `test/content/op_taraxa.test.js`·`op_veen.test.js`·`op_jesca2.test.js`·`kits_alt_t6.test.js`(엑시아 더 뉴 커버넌트 S3)·
  `tokens_devices.test.js`(유동체 분열)·`test/local-patch-diy-wisdel.test.js`·`test/sim/talent-shot-events.test.js`(사건 속도 = 기록),
  `test/render/kit-event-fx.test.js`(속도 없는 사건은 안 그림).
  셋째 묶음(같은 날): 메테오라이트(`char_219_meteo`, 오퍼레이터) S2 포탄(`kitHit` `meteo:shell`, `projectile_meteo_s2` 8)·W(`char_113_cqbw`,
  오퍼레이터) S1 수류탄(`cqbw:grenade`, `projectile_chr_cqbw_s1` 8) — 키트가 비행 시간을 재던 `shot.skills`의 `shotPath` `speed`; 로고스
  (`char_4133_logos`, 오퍼레이터) 재능 1 탄(`logos:t1shot`, `projectile_chr_logos_t` 8 — 속도가 없으면 시작 이펙트만)·S1 후속탄
  (`logos:s1shot`, `projectile_chr_logos_s1_2` 3)·모피어스(`char_4152_morphs`, 오퍼레이터) 칼튼의 돌진(`morphs:rush`,
  `projectile_chr_morphs_ghost_dead` 3) — emits(`emitRec`); 메커니스트(`char_4230_mcnist`, 오퍼레이터) S3 구조적 원리의 돌진(`charge`) —
  스킬의 버프가 칸으로 쏘는 투사체(`mcnist_s_3_projectile_real`의 `EmitProjectileToTileUseSelector`)라 추출기가 버프 템플릿의 그 노드
  `_projectileKey`를 스킬 행 `named`로 적고(`op_projectiles.py buff_emits`, 넘겨 주는 버프는 `_buff`와 `_buffData` 둘 다 따라감)
  `opShot`이 그 오퍼레이터의 `shot.named`에 합친다. 키트는 방향·좌우로 고른 기록의 `speed`·`delay`로 시뮬의 착지 시각을 재고 사건에도 실음
  — 손 상수 `CHARGE_SPEED`·`CHARGE_DELAY`를 지움. **착지가 0.05초 늦어짐**: 손 값의 `_delayToStart` 0.2는 공식 프리팹 값 0.25와 달랐다
  (`projectile_chr_mcnist_s3_token` 여섯 모두 0.25·20, 공식 클라에서 확인). 재발 방지: `test/content/op_mcnist.test.js`(기록 = 0.25·20,
  착지 시각, 사건의 `speed`·`delay`), `test/render/kit-event-fx.test.js`(키트 사건이 기록 속도를 실음), `test/render/season-pieces-fx.test.js`.
  넷째 묶음(같은 날): 에벤홀츠(`char_4046_ebnhlz`, 오퍼레이터)의 저장 에너지(`ebnhlzVolley` — 일반 것 `speed`, 정예 것 `espeed`: 모드별
  `projectile_chr_ebnhlz_charge`·`_elite`, S1 `_s1_charge`·`_s1_elite`, S3 `_s3_elite_charge`, named; 키트 `VOLLEY_KEYS`), 울피아누스
  (`char_4145_ulpia`, 오퍼레이터) S1 닻(`anchor` 작살의 `fly`, `projectile_chr_ulpia_s1` — 키트가 이미 재던 `shotPath` `speed`), 스테인리스
  (`char_4072_ironmn`, 오퍼레이터)의 소환물 '글룸핀서호 - 프로토타입' 탄(`ironmn:crab`, `shotPath` `speed` — 손 상수 `CRAB_SPEED` 지움, 속도가
  없으면 시전 이펙트만), 오올헤약(`char_4027_heyak`, 오퍼레이터) S3 회오리(`heyak:wind`, `projectile_chr_heyak_s3`, named) — 시뮬도 같은
  기록으로 날림: 속도 `_speed` 1, 거리 = 속도 × `_lifeTime` 4(키트 손 상수 `WIND_SPEED`·`WIND_RANGE` 지움, 값은 같음). **포물선 높이도 기록에서**:
  규칙의 손 `arc` 대신 키트가 그 투사체 기록의 `height`(`_raiseHeight`)·`noRaise`(`_noRaiseHeightThreshold`)를 사건에 싣고
  (`tier1.js shotLob` — 데이터 그대로의 기록 `unit.def.raw.shot`: simdata.js `normShot`은 높이를 버림) 규칙이 `evLob`으로 `arc`·`noRaise`를
  `fxgame.js planShots`에 넘긴다 — 타락사쿰 S2 튐 치유(`projectile_chr_taraxa_s2_2` 1·−1), 메테오라이트 S2 포탄(`projectile_meteo_s2` 0.3·1.3),
  W S1 수류탄(`projectile_chr_cqbw_s1` 0.3·1.3), 로고스 재능 1 탄(`projectile_chr_logos_t` 0.3·1.3)·S1 후속탄(`projectile_chr_logos_s1_2`
  0.5·1.3). 높이 값은 손 값과 같았다. **공식과 달랐던 것 고침**: 타락사쿰의 튐 치유는 `_noRaiseHeightThreshold`가 −1(언제나 솟음)인데, 손
  `arc`에는 문턱이 없어 렌더 기본값 1.3칸이 들어가 1.3칸 안의 아군에게는 곧게 날았다. 재발 방지: `test/render/kit-event-fx.test.js`(키트
  사건이 기록 속도·높이를 실음, 속도 없는 사건은 안 그림), `test/render/ready-skill-fx.test.js`(튐 치유의 `arc`·`noRaise`),
  `test/content/op_ebnhlz.test.js`·`op_heyak.test.js`·`op_taraxa.test.js`·`op_meteo.test.js`(사건 = 기록). [화면 미확인]
  다섯째 묶음(같은 날): 쏜즈 더 로드스타(`char_1039_thorn2`, 오퍼레이터) ALC-Y 2·3단계의 특수 연금 유닛(`thorn2Extra`,
  `projectile_chr_thorn2_e003_s1`~`_s3`) — 모듈 부품(`thorn2_equip_2_2_p2`·`_2_3_p2`)의 버프 `thorn2_e_003_deploy`가 블랙보드의 칸으로
  쏘는 투사체(`EmitProjectile` `_targetPosFromBB`, 스킬 번호마다 하나)라 추출 기록에 없었다. 추출기가 모듈 부품(`battle_equip_table`의
  `resKey` → `[uc]equips.ab`)의 버프·투사체도 그 오퍼레이터 행에 더하고(`op_projectiles.py module_parts`·`add_modules`, 블랙보드 칸으로
  쏘는 것은 `named`), 이동이 `TRACE_TARGET_WITH_SPEED`인 투사체의 `_onlyReachedInTime`을 기록 `inTime`으로 적는다
  (`enemy_projectiles.py _movement`). **공식과 달랐던 것 고침**: 그 이동은 틱마다 속도를 남은 거리 ÷ 남은 시간으로 다시 두어(공식 클라의
  `AdvancedMovement.OnTick`, `_moveType` 1일 때만) 거리와 상관없이 `inTime` 뒤에 닿는다 — `_speed` 10은 날지 않는다. 손 값 10으로
  날리던 꼬리를 키트가 기록의 `inTime`을 `reach`로 싣고 규칙이 재생 `flyIn`(초)으로 그만큼 날린다(`fxgame.js`의 `fly` 재생 갈래;
  손 상수 `THORN2_EXTRA_SPEED`·키트 `EXTRA_REACH` 지움 — 닿는 때 0.5초는 같음). 재발 방지: `test/sim/op-shot.test.js`(기록의
  `inTime`·`named`), `test/render/kit-event-fx.test.js`(`flyIn`, `reach` 없으면 꼬리 없음), `test/content/modules_2801.test.js`.
- 비이·이네스 S3 투사체의 그림 때(2026-12-17, 공식 클라에서 확인 — `BounceHitBehaviour.DoSelectTargetToHit`·`BouncedAdvancedMovement.ChangeTraceTarget`
  → `SetDelayToStart`, `HitBehaviour.OnTriggerEnter2D` → `DealHitTarget` → `OnHitTarget`; 피해 때는 `diy.md` 「선발 추가 벨로네·비이·지마 더 레이징
  타이드·Mon3tr」). **공식과 달랐던 것 고침**: ① 비이(`char_4226_veen`, 오퍼레이터) S3 튕김은 탄이 적에 닿은 뒤 `_overwritedMainEffectAfterFirstHit`
  `veen_skill_03_trail_02`로 바뀐 투사체가 블랙보드 `delay`(`attack@delay` 0.4초) 동안 그 자리에 있다가 날아간다. 사건 `veenBounce`는 떠날 때
  나가 그 0.4초 동안 아무것도 안 그렸다 → 키트(`op-veen.js bounces`)가 닿을 때 기다림 `wait`을 실어 보내고, 규칙(`kitofficial.js veenBounce`)의
  재생 `stay`(초)로 `fxgame.js planShots`가 꼬리를 떠나는 적의 맞는 점에 그만큼 두었다가(`stepTrails`, `ShotRec.stay`) 날리며, 비행 시간은 떠날 때
  대상의 자리로 다시 잰다(시뮬도 그때 떠남) — 닿음 이펙트도 그때부터. ② 이네스(`char_4087_ines`, 오퍼레이터) S3 회수 `projectile_chr_ines_guard_back`의 `_effectsWhenHit`
  `ines_skill_03_label_hit_01`은 원이 적에 들어가 칠 때 나온다(피해보다 먼저라 회피된 것도). 그림은 부를 때 미리 돈 목록(`hits`)의 적이 비행선에
  투영된 때(최대 0.14초 늦게, 그 사이 움직인 적은 다를 수 있음) `pass`로 틀었다 → 키트가 칠 때마다 'dmg' 순간 `projectile_chr_ines_guard_back`
  (`momentOnVoid`)을 싣고 `kitofficial.js hit.ines`가 그 적에 튼다; `hits`와 `planShots`의 `pass` 갈래는 지움(쓰는 것이 이것뿐). 이펙트 golden
  `roster-040`·`roster-041`의 그 줄이 그녀의 `attackHit`에서 주인 없는 `spawn`으로 바뀜(그 적에 한 번). 재발 방지:
  `test/render/talent-side-fx.test.js`(비이 꼬리는 사건 때 나오고 닿음은 기다림 + 비행 뒤, 이네스 맞힘은 머리가 지날 때가 아니라 'dmg' 순간에 —
  비이 것은 `stay`를 빼서 실패를 봄), `test/render/kit-event-fx.test.js`(규칙), `test/content/op_veen.test.js`(사건은 닿을 때·`wait` = `attack@delay`),
  `test/sim/talent-shot-events.test.js`(목록 없음, 칠 때 순간), `test/sim/void-hit-event.test.js`(취소된 타격 표에 `op-ines.js`). [화면 미확인]

### 상시 능력 버프 — 공통 능력의 영구 버프 이펙트 (2026-10-16, 이펙트 연결 전수)

- 원인: 오퍼레이터 프리팹 루트의 `_commonAbilities`(charpack `Others/Direction/CommonAbilities/…`)가 자기에게 거는 영구 버프의 이펙트를 아무도
  읽지 않아 新约能天使의 날개 6개·후광(`angel2_R/L_wing_01~03`, `angel2_Halo_01`), 引星棘刺의 무기 빛(`thorn2_weapon_buff_01~04`)이 추출되고도
  안 나왔다. 모드의 `Talents`·`GeneralAbilities` 버프(`attach`)는 그 모드 동안만이라 이 경로가 아니다.
- 클라: 공식 클라 `Unit.AttachCommonAbilities`가 `_commonAbilities`의 능력을 조건 없이 `Ability.Attach` — 모드 밖이라 모드·스킬이 바뀌어도 그대로다.
  이 능력들의 버프는 `lifeTimeType` 2(INFINITY), 템플릿 `empty`, 대상 고르기 없음 — 이펙트만 붙이는 버프.
- 고친 것: `char_modes.py`가 클립·시전 이펙트·선택기·대상 검증이 없는(`_animKey`·`_castEffects`·`_selector`·`_targetValidator`·
  `_waitForAttackEvent` 없음) 공통 능력의 INFINITY 버프 `overrideEffectKey`를 `common`으로 기록 — 6명: 新约能天使 7, 引星棘刺 4, 圣聆初雪
  `sbell2_idle`, 魔王 `cetsyr_buff_range_01`, 夕 `dusk_buff_02_start`·`_05_start`, 塑心 `cello_common_fx01/03/05`(塑心의 셋과 夕의 `_02`는 추출물이 빈
  프리팹이라 그려지는 것 없음). 凯尔希·思衡托의 RespawnBorn은 클립·시전 이펙트가 있는 시전 능력이라 빠진다(순간이동 끝은 키트 몫). `fxgame.js
  alwaysOn`: 'deploy'마다 그 오퍼에 붙여 'die'(stopOwned)까지 — 【이동】 재배치면 옛것을 끄고 새로. `buff` 항목이 아니다(stopBuffs가 스킬이 끝날 때
  끔). 살아 있는 이펙트 상한(`liveOverCap`)에서 빠진다(`pinned` — 배치 때 붙어 늘 가장 오래된 지속 이펙트라 먼저 잘림).
- 안 한 것: 조건이 있는 것은 이 경로가 아니다 — 新约能天使 재능 폭발 꼬리 `angel2_buff_01_trail_01`(TalentBomb 명중), 烛煌 재생 끝
  `blaze2_revive_end_start`·归溟幽灵鲨 替身 → 본체 `ghost2_birth_empty_03`(공통 능력의 시전 이펙트, 상태 전환 때), 隐现 `inside_buff_01_start`(라테라노
  아군 하나에게 거는 재능 버프 — 공통 능력 목록에 없음). 오퍼가 몸을 돌릴 때 이미 켜진 이펙트의 좌우는 켤 때 것 그대로 — 이 프리팹들은 `_rotateType` 0이고 FollowDirection이 없다(위 「이펙트 방향」 FollowDirection, 공식 클라에서 확인).
- 확인: 단위 `test/render/common-ability-fx.test.js`, `char_modes.py` 전체 재추출 diff는 `common` 6명뿐. Windows Chrome 디버그 아레나(배치 뒤,
  지금 발동 3번 뒤 갱신 중인 프리팹): 新约能天使 S3·引星棘刺 S3·圣聆初雪 S2·魔王 S2·夕 S2 모두 발동 전후 그대로, 오류 0; 3배 확대 캡처로 新约能天使
  머리 위 후광·등의 날개, 引星棘刺 무기 쪽 빛. [화면 미확인: 공식 녹화와 모양·자리 대조]

### 모드를 바꾸지 않는 스킬의 공격 — 공용 스킬은 기본 모드로 (2026-11-16, 관리자 제보 「애쉬락 S1 발동 시 착탄 이펙트가 공식보다 화려하다」)

- 원인: 공용 프리팹 스킬(`skcom_*` — 애쉬락 S1 「공격력 강화·γ형」 `skcom_atk_up`)은 공격 모드를 바꾸지 않아(모드 −1) 공격이 바인딩을 못 찾았고,
  착탄은 이름 규칙 `skillHit`의 대역 `ashlok_skill_01_hit`을 적 몸에 틀었다(포탄이 떨어진 땅의 폭발 `ashlok_attack_01_hit`과 근접 `_hit_02`가
  빠짐), 발사 순간 이펙트(`ashlok_attack_01_start`·`_start_02`)도 안 나왔고, 발동에는 이름 규칙 `skillStart`의 `ashlok_skill_01_start`가 붙었다.
  공용 S1을 쓰고 캐릭터 프리팹에 그 스킬의 모드(`S1`)가 없는 30명 남짓(스펙터·마터호른·나이팅게일·쏜즈·에이야퍄들라·시데로카 …)이 같은 길.
- 클라: 스킬 프리팹은 그 키(sim.md 「스킬의 프리팹 키」)로 `[uc]skills.ab`에서 읽는다. `skcom_atk_up`이 부르는 이펙트는 발동 버프 `common_ignite_attack` 하나이고
  (`char_modes.py` `skills[0]`), 공용 프리팹은 어느 오퍼레이터의 묶음 이름도 부르지 않는다. 모드를 바꾸지 않으니 공격은 Default 모드의 능력이 한다
  (위 「모드 없는 스킬의 투사체 꼬리」와 같은 이치). 애쉬락 묶음의 `ashlok_skill_01_*`을 누가 부르는지는 못 찾았다(원 게임의 S1도 같은 공용 스킬).
- 오퍼레이터가 공용 스킬의 프리팹을 제 것으로 바꾼 경우(머드락 S1 `skchr_mudrok_1`, 시데로카 S1 `skchr_sidero_1`)도 공격은 기본 모드 그대로이고, 발동
  이펙트는 그 프리팹이 부르는 것(`mudrok_skill_01_buff`, `sidero_skill_01_start`)이 바인딩으로 나온다(2027-01-01).
- 고친 것: `fxgame.js sharedSkill`(그 스킬의 `skillId`가 `skcom_*`) — `attackModeOf`가 그 스킬 중의 공격(휘두름·'atk')을 모드 0으로 읽고(포트리스의
  근접·원거리 구분, `castOpt` 시점, input·tgtStart까지 Default 그대로), 발동(`activationEffects` `nameRules`)과 바인딩 없는 대역(`skillHit` →
  `attackHit`, 휘두름의 `attackStart`)에서 이름 규칙의 `_skill_0N_*`을 쓰지 않는다. 오퍼레이터 자기 스킬(모드 −1)은 그대로 둔다 — 그 스킬 능력의
  타격을 이름 규칙이 대신하는 것(백파이프 S2 `bpipe_skill_02_hit` 등, 전부 모드 0으로 읽으면 20여 명의 타격이 빠졌다). 캐릭터 프리팹에 그 스킬의
  모드가 있는 공용 스킬(파투스 S1·클릭 S1의 `S1` 모드)은 그 모드로 바뀌므로 이 경우가 아니다.
- 이펙트 골든(2026-11-17): 처음엔 움직이지 않았다 — `tools/fx-golden.mjs`가 레이어에 `unitDef`를 주지 않아 `sharedSkill`이 늘 거짓이었고, 기물 기록을
  읽는 다른 갈래(포탄 착지 `shellGround`·`shellLand`, 투사체 속도·곡사)도 골든에 안 보였다. 지금은 실행기가 앱과 같은 조회를 준다 — `app/host.js`
  `unitRecordOf`(예비·선발·걷는 아군·소환물, 앱의 `lookupDef`와 한 함수)를 시나리오 시즌의 `makeData` 위에서. 움직인 줄은 앱이 이미 그리던 것:
  애쉬락·혼의 포탄 폭발이 대상 없이 땅에(`→ foe`가 빠짐, 애쉬락 근접 `ashlok_attack_01_hit_02`가 생김), 공용 S1의 발동·스킬 버프에서 이름 규칙 대역이
  빠짐(애쉬락 `ashlok_skill_01_start`·`_hit`, 텍사스 `texas_skill_01_start`·`_range`, 벤델라 `vendla_skill_01_buff_01`, 머드락 `mudrok_skill_01_buff`,
  산탈라 `sntlla_skill_01_buff`), 공용 S1 중의 공격이 기본 모드로 그려져 생긴 타격·시전(해럴드·퍼퓨머·사일런스의 자기 치유, 락락·쿠오라·쉐라·
  레온하르트·모스티마; 쏜즈 `thorns_attack_01_hit` 빠짐 — 스킬 없을 때처럼 `_02`). 전투 골든은 그대로.
  재발 방지: 원인 제거 — 실행기가 `app/host.js` `makeData`·`unitRecordOf`로 앱과 같은 조회를 읽음.
- 재발 방지: `test/render/shared-skill-fx.test.js`(모든 시즌 기물 × 공용 스킬, 스킬 중 공격 이펙트 = 스킬 없을 때, 묶음의 `_skill_` 대역 없음;
  애쉬락 S1이 든 것을 확인). [화면 미확인: 아레나 2배속에서 애쉬락 S1 착탄]

### 기본 모드 attach — 모드가 붙이는 능력의 이펙트 (2026-10-21, 관리자 결정 2026-10-21, 공식 클라에서 확인)

- 원인: 모드의 `attach`(그 모드 능력이 가진 버프·오라의 이펙트)는 스킬 모드 것만 그 스킬이 켜질 때 틀었다(위 「모드 버프 이펙트 `attach`」). 기본
  모드(0)의 것은 아무도 안 틀어 薄绿 재능 범위 `mint_buff_01_range`가 추출되고도 안 나왔고, 阵法术师 특성 이펙트(卡涅利安 `billro_beidong_buff_03`·蜜蜡
  `beewax_buff_01_start`)는 `char_modes.py`가 읽지도 않았다. 관리자 결정 2026-10-21: 판정할 일이 아니라 클라대로 — 클라는 이 이펙트를 기본 모드에 묶는다.
- 클라: `UnitMode._InitAbilities`가 `_generalAbilities`를 모드 능력 목록에 넣고 `OnActivate`가 모드 재능(유효한 것)과 그 능력을 붙이며 `OnInactivate`가
  뗀다 — 모드가 바뀌면(`Unit.SwitchMode`) 옛 모드 것이 떨어지고 새 모드 것이 붙는다. 능력이 떨어지면 이펙트도 끝: 오라 자신의 `_effects`는(전장 오라 `GlobalAuraAbility`도 같음, 2026-12-23: 유격대 전령병 `sotidp_buff_01_range`)
  `AuraAbility.DoDetach` → `_ClearEffects`가 `Effect.FinishMe(false)`(서서히), 버프 것은 버프가 지워질 때. 그래서 기본 모드 이펙트는 배치돼 있고
  모드를 바꾸는 스킬이 돌지 않을 때 켜져 있다. 모드를 안 바꾸는 스킬(attackMode −1)은 기본 모드 그대로라 계속, 기절은 능력을 떼지 않아 그대로.
  - 薄绿: `Modes/Default/Talent/1`(모드 재능) AuraAbility `_effects` `mint_buff_01_range`(`_createEffectOnDummy` 1) — 地质学者 범위. S1·S2 모드엔 없다.
  - 卡涅利安: 기본 모드 `_generalAbilities` = [무장 해제 버프, `Trait_Eff`(버프 `billro_trait_eff` → `billro_beidong_buff_03`)], `S1_Enhance` = [`Trait_Eff`]만
    (다른 스킬 모드는 `Trait_Override`). `billro_s_1`의 ON_BUFF_START가 `billro_talent_enhance_mark`(충전 둘 이상)면 모드 2(`S1_Enhance`), 아니면 1(`S1`)로
    바꾼다 → 충전 S1 동안은 특성 모습이 그대로: 시뮬 'shell' `charged` 1에 `fx/kitofficial.js`가 `billro_beidong_buff_03`을 스킬 동안(`life: 'skill'`).
  - 蜜蜡: 기본 모드 GameObject 자신의 PassiveBuffAbility(무장 해제 버프 `beewax_c_disarmed` → `beewax_buff_01_start`). S1·S2 모드엔 없다.
  - 山 `buff_weak`: 모든 모드 `Body/Attack/Talents/1`의 PassiveAttachmentAbility `_additiveActiveBuffs` — 필드 설명 "These buffs would be added to the
    target ability as active buffs", `DoAttach`가 공격 쪽 AbilityAttachment에 넘김 = 공격 대상(적)에게 가는 버프(재능 확률, `duration`), 그녀 것이 아니다.
    적에게는 시뮬 'weaken' 상태의 `fxTag` `f12yin_t_1[reduceAtk]`가 그린다(`fxstatus.js HINT_FX`, 2026-12-25 — 다른 약화는 이펙트 없음, ui.md 「약화·감속의 이펙트」). 그녀에게 그려진 적은 없다 — `buff_weak`는 그녀 묶음이 아니라 공용 `buff` 묶음이라 `boundEffects`가
    걸렀다. 深靛 `indigo_buff_01_start`(`_T1` 모드, 속박)도 같은 것이라 `attachFoe`에서도 빠짐(렌더가 `_T1` 모드를 고르지 않아 화면 변화 없음; 적에게는
    'bind' 상태).
  - 洛洛 `rockr_token_01`·至简 `malist_drone`·耶拉 `kjera_token_default`: 기본 모드 `Effect` 버프 = 드론 모습 — `droneIdle`이 그린다(아래 「驭械术师
    드론」), 여기서는 빼 두 번 안 그린다.
- 고친 것: `char_modes.py` — 모드 UnitMode의 `_generalAbilities`를 경로와 상관없이 읽어 그 능력 버프의 이펙트를 `attach`(적을 고르면 `attachFoe`)에,
  능력이 남에게 주는 버프(`_activeBuffs`·`_additiveActiveBuffs`, `TARGET_BUFF_KEYS`)는 뺀다. EN 전체 재추출 diff = `attach`(+ 深靛 `attachFoe`)만, 9명:
  위 넷(山·深靛은 빠짐) + 浊心斯卡蒂 기본 `skadi2_buff_01_range`(HealAura `_passiveBuffs`, 吟游者 범위), 魔王 기본 `cetsyr_buff_01`(`Body/CommonAbility/Effect`),
  瑕光 S2 `blemsh_skill_02_range_02`(S2 Heal 오라 `_passiveBuffs` — 그 스킬 루프에 더해짐), 耶拉 기본 `kjera_token_default`(드론), 安洁莉娜 `Disarmed`
  모드 `aglina_skill_02_gather`(렌더가 그 모드를 안 고름 — 변화 없음). `fxmap.js defaultModeEffects` = `attach[0]` − 드론(`funnels[0]` idle/back) −
  상시(`common`) − `attachFoe[0]` − 키트 몫; `fxgame.js defaultModeFx`: 'deploy'마다 다시 켜고(【移动】 포함), 'skill' 켜짐/꺼짐마다 지금 모드가 기본(0)
  이거나 모드 없는 스킬(−1)이면 켬, 아니면 서서히 끔, 'die'에 끝(stopOwned). `buff` 항목이 아니라(stopBuffs가 안 끔) `pinned`; `stats().mode0`.
- 트라고디아(`char_1042_phatm2`) 재능 범위 `phatm2_range_01`(2026-12-26, 공식 클라에서 확인): 기본·S2 모드의 재능 2 능력은 적을 고르는 오라지만 이 이펙트는 그
  `_passiveBuffs`(`phatm2_t_2[effect]`)의 것이라 능력의 주인인 그에게 붙는다(적에게 가는 것은 `_buffs`의 `phatm2_t_2`, 이펙트 없음). `char_modes.py`가 적을 고르는 능력의 버프를
  모두 `attachFoe`로 넣어, 기본 모드에서는 안 나오고 S2에서는 그가 친 적에게 붙었다. 이제 `_passiveBuffs`는 `attachFoe`에서 빠지고, 배치 때부터 그에게 나오며 S2 동안도 이어진다
  (S3은 제 범위 이펙트). 재발 방지: `test/render/default-mode-fx.test.js`. [화면 미확인]
- 모드 전환 순서 (2026-10-23, 공식 클라에서 확인): `Unit.SwitchMode`가 옛 모드에 `Unit.InactiveMode`(능력마다 `Ability.Detach` → 모드
  `OnInactivate` → GameObject 끔)를 먼저, 그다음 새 모드에 `Unit.ActivateMode`(GameObject 켬 → 능력 `Attach` → 모드 `OnActivate`)를 부른다. 모드마다
  능력이 따로라(卡涅利安 기본·`S1_Enhance`의 `Trait_Eff`는 다른 인스턴스) 옛 버프가 먼저 지워져 그 이펙트가 끝나고(이름당 하나 — 마지막 버프가 지워지면
  `FinishMe`) 새 버프가 이펙트를 처음부터 만든다 → 지금 렌더(옛 것 서서히 끔, 새 것 처음부터)와 같다. 薄绿 모드 재능이 붙는 조건 `BasicTalent.get_isValid`는
  재능 데이터가 들어 있는지(`data` ≠ null)뿐이고, 그녀 재능 地质学者는 정예 1에 열리는데 이 모드의 薄绿 조각은 모두 정예 2라 늘 유효 → 「늘 켬」도 공식.
- 확인: 단위 `test/render/default-mode-fx.test.js`(추출값, `defaultModeEffects`, 卡涅利安 충전 S1 계획, dry 레이어로 배치·스킬 켜짐/꺼짐·모드 없는 스킬·재배치).
  전투 골든 그대로, 이벤트 기록 골든 + 줄만(薄绿·卡涅利安·浊心斯卡蒂·魔王 `mode0`, 瑕光 S2 루프, 卡涅利安 충전 S1 한 번). Windows Chrome 디버그 아레나(정예,
  오류 0, `stats().mode0`): 薄绿·卡涅利安·蜜蜡·浊心斯卡蒂·魔王 배치 약 1.3초 뒤 켜짐 → 스킬 시작에 꺼짐 → 끝에 다시(薄绿 19.7초·蜜蜡 19.9초·浊心斯卡蒂 32.7초),
  卡涅利安 충전 S1 동안 스킬 버프로 켜짐·이어 친 충전 없는 S1에는 없음·끝에 다시, 山 S3 그녀에게 `buff_weak` 없음(적 'weaken' 상태만), 洛洛·至简 드론 모습은
  `droneIdle` 그대로(`mode0` 없음). 관리자 확인 2026-10-21(디버그 아레나, 공식과 비교): 꺼졌다 다시 켜짐, 모양 문제 없음.

### 키트 이벤트의 공식 이펙트 — 버프 템플릿이 그리는 순간 (2026-10-16, 이펙트 연결 전수)

- 원인: 공식 이펙트가 있는 오퍼의 키트 이벤트는 `standInOff`가 절차 대체(2D 원·고리·반짝임)를 끈다. 그 순간 대부분은 스킬 시작이나 공격이라
  'skill'·'atk'·'dmg' 바인딩이 그리지만, 재능·버프 순간(치명상 버팀, 층 깨짐, 쓰러짐·일어남, 영구 표식)은 아무도 안 그려 빈 화면이었다. 이
  이펙트들은 캐릭터 번들이 아니라 클라 **버프 템플릿**(`config/buff_template_holder.ab`, 8,072개: CreateBuff의 `overrideEffectKey`·CreateEffect
  노드)이 만든다 — 이펙트 연결 전수(관리자 노트)의 「클라 연결 없는 후보」 대부분이 여기 있었다.
- 고친 것: `render/fx/kitofficial.js KIT_OFFICIAL`(이벤트 → 오퍼 번들 → 계획)을 `fxgame.js officialKitFx`가 실행 — 그 오퍼의 프리팹이 하나라도
  추출돼 있을 때만 절차 대체를 가져간다. 수명은 템플릿대로: 한 번(`once`) · 초 · 스킬 끝까지(`buff` 항목) · 배치 동안 · 그 유닛의 'die'까지 · 다음
  이벤트가 끌 때까지(`tag`).
  - 号角 T2 血战(`horn_t_1[muso]` → `[reborn_effect]`): `convert_start`·`_02` 4초, `_03`·`horn_buff_01_start_front` 배치 동안. S2·S3 过载
    (`[overload_switch_effect]`): 기본 방향이 UP이면 `_back`, 아니면 `_front`(`CheckCharacterDefaultDirection`), 스킬 끝까지.
  - 泥岩 T1 마지막 층이 깨질 때 `mudrok_buff_01_end`(`[shield_c]` BlockDamage). 키트 'shieldBreak'에 남은 층 `left`를 실음.
  - 伊内丝 T2 影哨: `projectile_chr_ines_guard`의 `_effectsWhenReached` `label_start_01`(한 번)·`label_01`·`range_01`을 놓인 자리에 — 새 影哨나
    S3 회수('beam', 그 2D 선은 그대로)가 끈다.
  - 烛煌 T2 绝处重燃: 'downed'에 `blaze2_revive_buff`·`_03`(`[reborn_state]`·`[vfx1]`) — 일어남('revive')이나 퇴장까지 [추정: `_03`은 클라에서 그
    상태의 护盾이 다하면 꺼지는데 시뮬이 알리지 않음], 'revive'에 `blaze2_revive_end_start`.
  - 圣聆初雪 T2(`sbell2_t2[heal]`) `sbell2_revive`; 阿罗玛 S2 띄운 적 착지(`aroma_s_2`) 그 적에 `aroma_skill_02_hit_02`; 寒芒克洛丝 S2 예열 끝
    (`[warming_counter]` → `[warmed_effect_01~03]`) `kroos2_skill_02_buff_01~03` 스킬 끝까지 — 2026-10-23(관리자 아레나 확인 「S2 발동 뒤
    얼마 지나면 이펙트가 오퍼레이터를 뒤덮음」)까지는 S2 모드의 attach 목록과 `_buff` 이름 규칙이 `_01`·`_02`를 스킬 시작부터 틀고 예열 끝에 셋을
    또 얹었다. 클라 바인딩은 셋 다 `FilterByBuffStackCount(GE @max_stack_count [warming_counter])`·`CheckUnitCurrentMode(2)` 뒤라 `KIT_OWNED`에
    넣고, 활성의 attach 목록도 `KIT_OWNED`를 뺀다(`fxmap.js activationEffects`). 뒤 아레나: 시작엔 없음, 40타에 셋, 스킬 끝에 꺼짐; 妮芙 T1 凋亡 폭발 중인 적(`[ep_damage]`)에
    `nymph_talent_buff_01` — 2026-12-03부터 효과 사건이 아니라 재능 경로 버프의 상태(KEY_FX 'nymph:soul', 버프가 끝나면 꺼짐; S2가 먼저 건
    버프엔 없음 — docs/rules/sim.md 님프 재능 1 「실혼」의 이펙트); 隐德来希 S3 心烛(`etlchi_s3[to_enemy]` → `entlec_effect`) 그 적에 `ghosting_01`, 베낀 적과 잇는 선
    `etlchi_skill_03_line_01` — 心烛이 서 있는 동안. 키트 'splash'·'candle'에 오퍼 `src`를 실음. 선의 방향(2026-12-09, 공식 클라에서 확인):
    心烛에서 베낀 적으로. `SummonEnemiesOnAttackRange`가 心烛의 host를 노드의 `_source`(BUFF_OWNER = 베낀 적)로 소환하고(`Enemy.FetchHost` =
    `hostUid`의 유닛) `entlec_effect`를 `_buffsUseTargetAsSource`로 출처 = 그녀로 건다; 그 `CreateLineEffect.Execute`는 시작 주인 = `_sourceType`
    (BUFF_OWNER = 心烛), 끝 주인 = 대상(`_useHostAsTarget`이면 시작 주인의 host = 베낀 적; `_useTargetAsEffectSource`는 이펙트의 출처만 바꿈).
    그래서 프리팹의 `_endEffect` `etlchi_skill_03_ghosting_02`는 베낀 적 쪽 끝에 선다(아래 「선의 시작·끝 이펙트」). 전에는 거꾸로(적 → 心烛) 그렸다
    (`kitofficial.js candle`). EN 표의 옛 길(`entlec_a[line_effect]` → host에 `entlec_a[line_effect_core]`)은 CN 표에서 비었다.
    재발 방지: `test/render/kit-event-fx.test.js`
  - 2026-10-16 미판정 쌍 정리(클라 버프 템플릿·charpack·`[uc]skills`·`[uc]projectiles` 대조):
    - 魔王 微尘(`projectile_chr_cetsyr_talent*`, 그녀 둘레를 도는 투사체): 오퍼에 닿으면 `_effectsWhenHit` `cetsyr_hit_01`, S2에서 적에 닿으면
      `cetsyr_skill_02_hit_01`(묶임의 `cetsyr_skill_02_tie`는 'bind' 상태가 그림); S3 HP 나눔마다(`cetsyr_s_3[collect_hp_ratio]`)
      `cetsyr_skill_03_burst_01`. S3 시작의 버프 셋(charpack S3 AuraHeal·`skchr_cetsyr_3` Encourage)은 이름 규칙 활성이 이미 그림. 키트
      'mote'에 `src`.
    - 卡涅利安: 스킬 N 동안 `billro_s_N[eff_cond]`(0.1초마다)가 파생 버프를 유지 — 충전을 다 써서 쓰면 [full]+[half](S3는 [full2]+[half2]까지),
      아니면 [half](S3 [half]+[half2]). 'shell'(S1)·'sandChains'/'sandChainsCharged'(S2, 그 절차 대체 유지)·'devour'(S3)에 스킬 끝까지; 이름
      규칙이 스킬 중에 틀린 `_buff_01`(스킬 밖 충전 1칸 표시)을 틀던 것은 `KIT_OWNED`로 막음. 키트 'shell'·'devour'에 `charged`.
    - 缇缇 S3: 잠든 적이 깨면(`titi_s_3[dmg_ticker]`) 그 적에 `titi_skill_03_hit_02`, 그 적이 재운 적마다 `titi_s_3[effect_line]`의 선
      `titi_skill_03_line_01`(선 프리팹 자기 수명). 키트 'wake'에 재운 적 `to`(이벤트 뒤에 채움), S3 동료 수면 'sleepGuard'에 `src`.
    - 泥岩 S3: `skchr_mudrok_3/SleepAura`가 `mudrok_skill_03_sleep`(`_castEffects` 시작 2 → 끝 6)과 Aura `_effects` `mudrok_skill_03_range`를
      잠든 동안('stone' → 'rockfall'), 깰 때 `mudrok_skill_03_awake`·`_02` 한 번, Awake의 `mudrok_s_3` 버프 `mudrok_skill_03_buff`를 스킬
      끝까지. 활성이 이 넷을 시작에 한꺼번에 틀던 것은 `KIT_OWNED`로 막음(`mudrok_skill_03_buff_02`는 클라 참조 없음).
    - 新约能天使: S3 좌표 포격(`signal` fireToToken)은 `projectile_chr_angel2_s3_start`의 `_mainEffect` `angel2_skill_3_begin_trail_01`이
      그녀에게서 좌표로 `_speed` 10으로 날고 닿으면 `_effectsWhenReached` `angel2_skill_3_begin_range_01`(이름 규칙이 그녀에게 스킬 내내 틀던 것을
      `KIT_OWNED`로 막음); 재능 포탄(`CommonAbilities/TalentBomb`)은 표식 적에 `angel2_buff_01_trail_01`. 키트 재능 'airstrike'에 `tgt`.
    - 缪尔赛思 流形이 오퍼를 베낄 때(`mlyss_wtrman_switch_melee_trigger`/`_range_trigger`) 토큰에 `token_10030_mlyss_wtrman_c1_to_c2`/`_c3`
      (`mlyss_token` 묶음; 분열·체력 채움·S3 당김은 아래 「뮤엘시스 유동체의 분열·체력 채움·당김」). 'copy'의 오퍼는 `by`(그 `src`는 베낀 오퍼) — `kitOperator`·`standInOff` 같이.
    - 焰影苇草 S2: 운반자 둘레를 도는 불덩이(`projectile_chr_reed2_fire` `_mainEffect` `reed2_skill_02_fireball_01`, `_projectileAroundRadius` 1,
      `_aroundSpeed` 150°/초) 스킬 끝까지 [추정: 도는 방향] (쿨다운 모양 `_02`·타격 이펙트는 아래 여덟째 묶음에서 그림).
    - 隐德来希 T2 重盈 `etlchi_innate_hit_01` 3초(charpack Talents/2 `_unmanagedBuffsWhenToggleOn`); 流明 S1 치유 비(`lumen_s_1[effect]`) 대상에
      `lumen_skill_01_range` 수명(`t`)만큼 [추정: 틱마다 `lumen_skill_01_hit`은 안 그림], 키트에 `tgt`·`t`; 寒檀 S2 고드름 자리에
      `sntlla_skill_02_start_01`(`_effectsWhenReached`); 洛洛 S2 过载 드론 `_overloadIdleEffect` `rockr_token_overload_01` 스킬 끝까지; 蕾缪安 T2
      引渡 `lemuen_talent_buff_02` 배치 동안; 歌蕾蒂娅 S3 회오리 당김마다 `projectile_chr_glady_s3_2`의 `_castEffect` `glady_skill_03_range_03`.
    - (2026-10-21) 歌蕾蒂娅 S3 'tornado': 시작 능력 `skchr_glady_3/Chant`의 `_activeBuffs` `glady_s3[effect]`(INFINITY, overrideEffectKey
      `glady_skill_03_buff` — 그 OnPlayEmitter가 `_02`)를 키트가 속박하는 대상(`tgt`, 키트가 새로 실음)에 스킬 끝까지 [추정: 끝 = 능력 끝]. 'tornado'는
      `zoneFx`가 먼저 그리고 그 뒤 `officialKitFx`도 본다. 속박의 `glady_skill_03_buff_to_enemy`(`glady_s_3[unmovable]`, `ChantAttack1`)는 상태 층 것.
      전에는 `_02`만 이름 규칙으로 그녀에게 나왔다(27f5fef5에서 빠짐). 아레나 확인: 대상 위 `buff`·`_02`, 오류 0.
    - 판정만: 圣聆初雪 S1 'frostNova'·缇缇 S2 'sleepGuard'·魔王 'reweave'(S3 이름 규칙, S2 `cetsyr_skill_02_trail_start`) = 스킬; 圣约送葬人 T1
      추가 사격 = 공격(charpack 모드마다 Talents/1의 cast·hit이 모드 바인딩에 들어 있음); 史尔特尔 余烬 = 'healFree' 상태(`surtr_buff_01_start`),
      丰川祥子 S1 음표 적중 = 'oblvnsNote', 流明 정화 = 그 치유의 타격 = 다른 이벤트; 荒芜拉普兰德 T1 단계 = 없음.
    - 계획 형식에 더한 것: `on`이 이벤트 필드 이름(`tgt` …), 다른 묶음 `bundle`, 유닛 둘레 `orbit`, 오퍼→지점 비행 `fly`와 착지 뒤 `after: 'fly'`,
      선 목록(`to`)·한 번 선.
  - 圣聆初雪 T1 눈 타일(관리자 결정 2026-10-16): charpack `Talents/1/SnowAccumulation`은 `AttachListenerToTileAbility` — 칸마다 이펙트 하나,
    `_effectSettings`에서 castedTimeThreshold가 그 칸 층수와 **같은** 항목(1 → `sbell2_ground_01`, 2·3·4 → `_02`, 5 → `_03`)을 고르고
    (`_HoldCastedEffectOnTile`), `_dontCreateNewEffectWhenCastedTimesSame` 1이라 떠 있는 이펙트와 키가 같으면 그대로 둔다(2→3→4층은
    `_02` 유지, 1→2·4→5만 교체); 맞는 항목이 없으면(0층) 끈다. 그녀가 떠나면 `OnDetached` → `_ClearEffects`로 모두 꺼진다. 시뮬은 눈 지도가 바뀔
    때마다(재능 쌓임·S2 퍼짐·출구 冻结·S1 직선·적이 떠나 지움) 기존 'snow'에 바뀐 칸 `cells` [[x, y, 층수, 구간]…]를 싣고(구간 0 없음·1 `_01`·2 `_02`·3 `_03` — 층수 경계는 키트 `op-sbell2.js flush`가 한 곳에서 정하고 렌더러는 구간만 읽음, 관리자 결정 2026-12-02; 재능 쌓임만 `tiles` 유지 —
    `cells`만 있는 'snow'는 절차 대체 원을 그리지 않음, `kinds.js fxSpec`), `KIT_OFFICIAL.snow.sbell2`가 칸별 `slot` 재생(오퍼·칸마다 하나, 같은
    프리팹이면 유지, `off`로 끔 — `fxgame.js officialKitFx`)으로 그린다. 골든은 'snow' 이벤트 수만 바뀜(로스터 016·018·035·036·046, 필드
    boss_3·boss_5·boss_9 — 피해·결과 같음). 바닥 눈 그림은 세 프리팹의 Unity 내장 Quad 메시 노드(`1`·`2`·`3`, 재질 `sbell_01_ground_12`·
    `sbell_02_ground_34`)라 추출물에서 빠져 있었다 — 이 세 프리팹만 내장 Quad로 재추출(관리자 결정 2026-10-16, 아래 「내장 Quad/Plane 메시」:
    바뀐 것은 Quad 노드의 메시·재질과 텍스처 `sbell2_010` 1장, 다른 필드 같음). 세 프리팹의 `fixed` 노드도 ParticleSystem이지만 그 렌더러가 꺼져
    있어(`ParticleSystemRenderer.m_Enabled` 0, 클라 프리팹 확인 2026-10-21) 클라도 아무것도 안 그린다 — 추출물에 없는 것이 맞다(자식 `ptc` 들을 묶는
    통). 확인: Windows Chrome 디버그 아레나(S1, 30초) — 15칸 `_01` →
    2층에 `_02`로 13칸 교체, 3·4층은 새로 안 만듦(유지), 5층에 `_03` 13칸, 칸마다 살아 있는 이펙트 하나, 칸마다 눈이 보임, 오류 0. [화면 미확인: 적이
    떠나 지워지는 칸 — 아레나 샌드백이 안 움직임] 이펙트를 새로 만들 때의 소리는 rules/audio.md 「버프·커스텀 트리거 소리」.
- 판정: `test/render/kit-event-fx.test.js`가 절차 대체가 꺼지는 모든 (이벤트, 키트) 쌍에 규칙이나 판정을 요구한다 — 새 키트 이벤트가 말없이 안
  그려지지 않게. 판정은 스킬(그 스킬 바인딩이나 활성의 이름 규칙이 그림 — 이름 규칙은 추출물이 있을 때만 검사)·공격·없음(클라도 안 그림:
  耀骑士临光 모듈 骑士家族의 `undying`)·다른 이벤트가 그림·절차 대체 유지(토큰·적이 보내는 것)·**미판정**. 미판정은 圣聆初雪 눈 타일('snow':
  `SnowAccumulation` `_effectSettings` 칸별 층수 → `sbell2_ground_01`(1)·`_02`(2~4)·`_03`(5), 적이 떠나면 지워짐)
  하나였고 2026-10-16 위 규칙으로 닫힘 — 지금 미판정 없음.
- 2026-10-16 묶음 2 — 시뮬이 수를 알리는 이펙트(층·스택·충전·微尘). 키트가 새 fx 이벤트 셋을 낸다(`kinds.js` 셋 다 `none`: 절차 대체 없음; 골든은
  이 셋의 이벤트 수만 — 로스터 11·본드 11·필드 5 시나리오, 피해·결과 같음):
  - `'stacks'` {id, buff, n}: 버프의 층·스택 수 → `app.js`가 `UnitView.onStatusCount`로 상태의 `n`을 바꾸고 `fxstatus.js`가 그 수대로 그림.
    - 泥岩 T1(`mudrok_t_1[init]`·`[recharge]`, max_times 3): 층 버프가 아래부터 `[shield_c]` `mudrok_buff_03_start` · `[shield_b]` `_02_start` ·
      위 `[shield_a]` `_01_start`(max_times가 1이면 `[shield_c]`가 `_01_start` — 이 모드 데이터는 3뿐), 맞으면 위층부터 깨짐 → `LAYER_FX`(층 수 = 상태
      `n`, 'parry'마다 하나 줄고 층이 생길 때 'stacks'로 다시 맞춤). 층이 생길 때마다(배치 포함) `mudrok_buff_01_begin` 한 번(`KIT_OFFICIAL.stacks`).
      막을 때는 `common_buff_parry_01` 대신 블랙보드 `effect` `mudrok_buff_01_hit`(위 「횟수형 护盾 이펙트」 정정, `fxgame.js parryFx` `BLOCK_FX`).
    - 卡涅利安 S3 충전 표식(`billro_s_3[mark_effect]`, 적에게): `[charge][enhance]` 스택 1 이상 `[part]` `billro_skill_03_buff_03_01`, 5에 `[full]`
      `_03_02`를 더함(`[part]`는 남음) → `STACK_FX`. 'stacks'는 스택이 바뀔 때만(1…5).
  - `'charges'` {id, n}: 卡涅利安 스킬 밖 충전(`billro_s_N[eff_cond]`의 스킬 밖 가지, 0.1초마다 `CompareCharSkillAvailableCnt`): 2 → `[full]`
    `billro_skill_0N_buff_02` + `[half]` `_buff_01_02`(S3 `_03_buff_01_02` + `_03_buff_01_01_02`), 1 → `[half]` `_buff_01`(S3 `_03_buff_01_01`), 0 → 없음;
    스킬 중엔 `n` −1(스킬 가지는 위 'shell'·'devour'). 키트의 재능 2 루프(0.1초)가 수가 바뀔 때 냄, 렌더는 그녀 몸의 `slot` 둘(`chargeA`·`chargeB`).
    노시스·루멘 S2(2026-10-23): `gnosis_s_2[eff_cond]`/`lumen_s_2[eff_cond]`은 한 번에 하나 — 1 → `[effect1]`/`[effect_1]` `gnosis_skill_02_buff_01`/`lumen_skill_02_buff`,
    2 → 그것을 끝내고 `[effect2]`/`[effect_2]` `_buff_02`(키마다 프리팹 하나라 `{ tpl, when: ALL }`, 렌더 `slot` `charge` 하나); 시전(`n` −1)은 둘 다 끝내고
    노시스는 `gnosis_s_2_enhance_judge`가 충전을 다 써서 쓰면 `gnosis_skill_02_range_02`, 아니면 `_range_01`을 한 번(시뮬 `charged`, 표시 필드).
    전에는 `_buff`·`_range` 이름 규칙이 넷(루멘 둘)을 순간 시전 동안 고리로 틀었음 → `fxgame.js KIT_OWNED`.
  - `'motes'` {id, n, cap, sk, r, spd}: 魔王 微尘 상시 — 클라에서 微尘은 그녀 둘레를 도는 투사체(`projectile_chr_cetsyr_talent` `_mainEffect`
    `cetsyr_trail_01`, S1 `_talent_s1` 같음, S2 `_talent_s2` `cetsyr_skill_02_trail_01`, S3 `_talent_s3` `cetsyr_skill_03_trail_01`), 돌아올 때
    `_coolDownReadyEffectOnProjectilePos` `cetsyr_trail_start`(S2 `cetsyr_skill_02_trail_start`). 키트가 남은 수 `n`·상한 `cap`·있는 것(`on` 비트)·스킬
    모양 `sk`(2·3, 0 재능)와 그 순간의 궤도 — 반지름 `r`(`dr` 칸/초로 `r1`까지)·속도 `spd`(°/초)·0번의 각도 `ang` — 를 바뀔 때 냄 → 렌더가 微尘마다
    `slot` 하나를 시뮬과 같은 자리로 돌림(`fxgame.js orbiter`). 돌아온 것(`back` 비트)만 `ready` 한 번이고, 배치와 스킬의 시작·끝에 새로 생긴 것은
    내지 않음(2026-12-30, 공식 클라에서 확인 — 식은 sim.md 「시빌라이트 에테르나의 '먼지'」).
  - 锏 S2 「베기 횟수」(`blkkgt_s_2[add_cnt]`·`[shield]` → `blkkgt_skill_02_shield_01/02`)는 판정 「없음」: 그 버프를 만드는 템플릿·charpack·스킬
    프리팹이 없고(이 모드 S2 블랙보드에 `shield_max`도 없음 — 본편 S2의 것) 이펙트 번들에도 그 둘이 없다. S2 대상 버프 `[blocked]`·`[not_blocked]`
    (`blkkgt_s_2[dot]`, 0.01초 간격 2·3번)의 `blkkgt_skill_02_hit_2`는 `_delayToFinish` 0이라 클라에서 거의 바로 끝남 — 2026-10-24부터 첫 베기에 한 번 그림(아래 여섯째 묶음). 대신 锏 S1·S2의
    바인딩 프리팹 13개가 추출에서 빠져 있었다(S1 `blkkgt_skill_01_*`, S2 `blkkgt_skill_02_start_01~06`·`hit_1`) — 같은 꼴로 빠진 空弦 S1·S2
    11개(같은 이름 틀의 `_B`·`trail_02`까지 13개)와 仇白 S2 `qiubai_skill_02_hit_01`까지 그 프리팹만 추출(`fx_extract.py --bundle … --match`/`--prefab`,
    `index.json`엔 더해지기만 함). 그 뒤 `local-char-modes.json` 바인딩 이름 중 자기 번들에 추출이 없는 것은 없음(대체 스킬도 고를 수 있어 그려짐).
- 안 한 것: 心烛 선의 방향 확인.
- 新约能天使 S3 (2026-10-21): 모드 바인딩이 `S3FireToToken`의 cast `angel2_skill_3_begin_start_001`(빈 프리팹 — 화면 차이 없음)을 S3 공격마다 틀었다.
  클라 charpack에서 `S3FireToToken`은 S3·S3_Down 모드 `Body/Attack/`의 평소 공격 `Common`(`Skill_3_Loop`) 옆 능력으로 `_animKey` `Skill_3_Skill`
  — S3 첫 사격(투사 좌표 포격)이고 시뮬은 그것을 키트 이벤트 'airstrike' `signal: 'fireToToken'`으로 따로 보낸다. 쿨다운 키(`duration`)·
  `_selectTargetSource`(1)는 다른 오퍼레이터의 평소 공격에도 흔해 구분이 안 됨 → `char_modes.py TOKEN_FIRE`(이름이 `…FireToToken`인 능력, 지금 클라엔
  이 둘뿐)의 시전은 모드 공격 목록에서 빼고(`proj`엔 그대로), `kitofficial.js` 'airstrike' fireToToken이 그 cast를 그녀 위에 한 번 튼다.
  `char_modes.py --id char_1041_angel2`로 다시 뽑아 바뀐 것은 S3·S3_Down의 `cast`·`castOpt`에서 그 이름뿐(같은 코드로 먼저 다시 뽑아 차이 없음 확인).
- 확인: 단위 `test/render/kit-event-fx.test.js`. Windows Chrome 디버그 아레나(지금 발동 3번 동안 만들어진 프리팹): 号角 S2
  `horn_skill_02_buff_03_front` 1(스킬 끝에 꺼짐)·S3 `horn_skill_03_buff_02_03_front`, 寒芒克洛丝 S2 `kroos2_skill_02_buff_01~03`, 隐德来希 S3
  `etlchi_skill_03_ghosting_01` 2·`etlchi_skill_03_line_01` 2, 妮芙 S2 `nymph_talent_buff_01`, 오류 0. 阿罗玛 S2 착지는 허수아비가 안 떠 못 봄.
  [화면 미확인: 재능 순간(号角·圣聆初雪 치명상, 泥岩 층 깨짐, 烛煌 쓰러짐, 伊内丝 影哨)과 阿罗玛 착지 — 아레나에서 바로 못 만듦; 모양·자리 공식 녹화 대조]
  2026-10-16 정리분(같은 아레나): 魔王 S2 `cetsyr_skill_02_hit_01` 30, 卡涅利安 S1·S3 충전 사용 → [full]+[half] 뒤 [half](`_buff_01` 없음),
  泥岩 S3 `sleep`·`range` → `awake`·`awake_02`·`mudrok_skill_03_buff`, 新约能天使 S3 `begin_trail_01` 2·`begin_range_01` 2(포격 2번)·재능
  `angel2_buff_01_trail_01`, 焰影苇草 `reed2_skill_02_fireball_01`(스킬 끝에 꺼짐), 寒檀 `sntlla_skill_02_start_01`, 洛洛 `rockr_token_overload_01`,
  歌蕾蒂娅 `glady_skill_03_range_03` 15, 蕾缪安 `lemuen_talent_buff_02`, 流明 `lumen_skill_01_range`, 오류 0. [화면 미확인: 缇缇 S3 깨어남·선,
  魔王 동료 微尘·S3 나눔, 缪尔赛思 流形 전환, 隐德来希 重盈 — 아레나에서 못 만듦; 焰影苇草 불덩이의 도는 모양 공식 녹화 대조]
  묶음 2(단위 `test/sim/fx-count-events.test.js`·`kit-event-fx` 「slots on and around a unit」·`status-buff-fx`; 같은 아레나, 5초마다 살아 있는 프리팹):
  泥岩 `mudrok_buff_03_start` → 9초에 `_01_begin`과 `_02_start` 더함 → 18초에 `_01_start` 더함(`_01_begin` 3번: 배치·층 둘); 卡涅利安 S1·S3 충전 1칸
  `billro_skill_01_buff_01`·`billro_skill_03_buff_01_01` 뒤 자동 발동으로 스킬 가지; 魔王 `cetsyr_trail_01` 3(돌아가며)·`cetsyr_trail_start` 3, S2 발동
  → `cetsyr_skill_02_trail_01` 6·`cetsyr_skill_02_trail_start`(빈 슬롯·돌아오는 微尘마다); 锏 S1 `blkkgt_skill_01_start_01~03`·S2 `start_01~06`(방향
  `_04_h`)·`hit_1`, 空弦 S1 전부·S2 `start`·`_02`·`_03`, 仇白 S2 `qiubai_skill_02_hit_01`; 오류 0. [화면 미확인: 卡涅利安 충전 2칸·S3 표식 5스택(아레나는
  1칸에서 자동 발동, 충전 S3 표식은 단위만), 泥岩 막을 때 `mudrok_buff_01_hit`(샌드백이 안 때림), 微尘 궤도의 모양·방향 공식 녹화 대조, 空弦 S2 꼬리·명중
  `archet_skill_02_trail_01`·`_hit`(샌드백 하나 아레나에서 안 나옴)]
- 연결 전수 나머지 첫 묶음(2026-10-24, 바인딩 표의 아무도 안 트는 조건 없는 행 중 시뮬이 이미 그 순간을 알리는 것):
  - 焰尾 T1 前锋剑术: 회피마다(`'dodge'`, 시뮬의 회피 전부 — 재능이 모든 회피로 다음 공격을 두 번 치게 하므로) `flamtl_t_1` ON_EVADE_DAMAGE의
    `flamtl_flash_01` 한 번, 버프 `flamtl_t_1[evade]`의 `flamtl_buff_01`(INFINITY, 쥔 동안 다시 안 만듦 → slot `flamtlEvade`)을 두 번 치는 다음 공격
    (`'riposte'`)까지. 글자 「miss」는 따로다(`ui.md` 「머리 위 SP·코스트 글자」).
  - 信仰搅拌机 S1 铳骑主考官: 탄약을 채운 拉特兰 오퍼레이터 위에 `rmixer_sk1[ammo-recover]` ON_BUFF_START의 `rmixer_skill_01_tip_01` 한 번 — 시뮬
    `'reload'`에 표시 필드 `src`(그 本人)를 더함(시뮬 골든 그대로; 프리팹은 그의 번들).
  - 확인: 단위 `kit-event-fx`(「焰尾 T1 and 信仰搅拌机 S1」·「the kits send what the rules read」), `fx-bindings` `UNPLAYED`에서 여섯 줄 지움. 이펙트 이벤트
    골든 — 焰尾가 나오는 11 시나리오에 두 줄씩 더함(信仰搅拌机 S1 보충은 코퍼스에 없음). [화면 미확인: 焰尾 회피 섬광·버프 자리, 信仰搅拌机 보충 표시]
- 연결 전수 나머지 둘째 묶음(2026-10-24, 지속 버프 — 템플릿이 만드는 버프의 이펙트를 시뮬이 이미 아는 버프·순간에):
  - 스킬 동안 자기 몸(`fxmap.js SKILL_HELD`, 클라 키 → `plays.json held`, `fxgame.js` activation의 loops에 더함): 圣约送葬人 Talents/1
    `excu2_passive[effect]`(ON_SKILL_START → `excu2_cherub_buff_01`, ON_SKILL_FINISH가 끝냄 — 모든 스킬), 凯尔希·思衡托 S3 `kalts2_s3_fx_2`
    `_buff_weapon_01`(`kalts2_s_3_fx[ctrl]`이 `_buff_01`·`_02`와 함께 만듦), 赤刃明霄陈 S2 `chen3_s2[respawn_effect_2]` `_F_buff_02`(`[respawn_effect]`의
    `_buff_01` 옆). 协律 T1 `akkord_t_1[atk]` `akkord_buff_01`은 상시 재능(`TALENT_ALWAYS`).
  - 상태 스펙(`KEY_FX`): 塑心 S3 — 시뮬 `cello:tango:hp/atk/def`(범위 안 최대 체력·공격·방어 동료) → `cello_s_3[effect_hp/atk/def]`
    `cello_skill_03_buff_04/_03/_05`가 그 동료에게. `_buff_03`은 `_buff` 이름 규칙이 그녀에게 틀던 것 → `KIT_OWNED`. 百炼嘉维尔 S3 끝 — 시뮬
    `gvial:bleed` → `gvial2_s_3[final_bleed]` `gvial2_skill_3_bleed`. `build-fx-plays.mjs`: 자기 키로 인용한 버프는 만든 쪽 순간(여기선 ON_BUFF_FINISH)과
    상관없이 `held`.
  - 키트 이벤트 계획: 莎草 S2 잠근 동료(`'buff'` kind 'lock', 시뮬에 표시 필드 `src`) → `papyrs_s_2[target]` `papyrs_skill2_mark_01` 스킬 동안. 蕾缪安
    S2 조준(`'lock'`, S2일 때만 — S3 표식은 그대로) → 대상에 `lemuen_skill_02_crosshair_02`, 그녀 → 대상 선 `lemuen_skill_02_trail_01`(`_holdByOwner`), 둘 다
    조준 끝(`'lemuenAim'` on 0)까지 — 계획의 선도 `tag`로 끝남(`officialKitFx` `stop`). 流明 T2 应急处理(`'emergency'`) → 그녀에게 `lumen_buff_01_hit` 한 번
    (표시는 그대로, `pass`); 준비 빛 `[enable]`은 재사용 대기 타이머가 없어 안 그림.
  - 확인: 단위 `common-ability-fx`·`kit-event-fx`·`status-buff-fx`, `fx-bindings` `UNPLAYED`에서 10줄 지움(`KNOWN`에 蕾缪安 선 수명 하나). 이펙트 이벤트
    골든 +24 −11(위 오퍼레이터들의 줄만), 시뮬 골든 그대로. [화면 미확인: 위 전부 — 자리·모양 공식 녹화 대조]
- 연결 전수 나머지 셋째 묶음(2026-10-24, 凛御银灰 S3의 战鹰 — 렌더가 아는 순간: 배치·스킬 시작·스킬 끝):
  - 배치: T1 `svash2_t_1` ON_OWNER_BORN이 그의 팔 위 战鹰 `svash2_eagle_sit_birth_01`을 만든다(`!FilterIsDummy` — 전투 유닛은 더미가 아님). 프리팹은
    `_maxLifetime` −1·`_holdByOwner`·루프라 그가 떠날 때까지 남는다 → `TALENT_ALWAYS`의 `born`(행 역할이 아니라 이름으로; `fxgame.js` alwaysOn).
    끝날 때 OnFinishEmitter `svash2_eagle_fly_showAndHide_01`.
  - S3 동안 숨음: 이 프리팹의 PauseEffectIf가 그가 `svash2_s_3[bird_eff]`(skchr_svash2_3의 `_buffs`)를 가진 동안 멈춘다 → `fx/pause.js SKILL_BUFFS`가
    이 버프 항을 「그 스킬(S3)이 도는 동안」으로 답한다. [추정: INFINITY인 이 버프가 스킬과 함께 끝남 — 아니면 스킬 끝의 `eagle_sit_01`도 숨은 채]
  - S3 시작: `[bird_eff]` ON_BUFF_START `svash2_eagle_flyToHand_01` + `svash2_eagle_sit_showAndHide_01`(번쩍임) → 새 표 `fxmap.js SKILL_EDGE`
    `start`(키의 `once` → activation의 start). `flyToHand_01`의 Svash2FlyToPredefinedTokenCard는 风雪之眼 배치 카드로 날아가는데 이 HUD엔 그 카드가
    없어 제자리에서 0.5 s 뒤 끝난다(`fxgame.js` startFly — 이제 `spawn`이 `fly`가 있는 프리팹을 모두 날림, 전엔 RandomEmitter 사본만).
  - S3 끝: `svash2_s_3` ON_BUFF_FINISH `svash2_eagle_sit_01`(다시 팔 위, 같은 루프·같은 PauseEffectIf, OnPlayEmitter 번쩍임) → `SKILL_EDGE` `end`
    (`fxgame.js` skillEnd: 상시 이펙트처럼 `common` pinned — 재배치·`die`가 끝냄). 배치 때의 것과 둘 다 남는 것도 공식대로(같은 그림이 같은 자리).
  - 다른 오퍼 위 战鹰(`svash2_s_3[target_bird_onuse]` `svash2_eagle_fly_01`, BirdAttack_Ally `projectile_chr_svash2_s3_bird` 좌우 꼬리): 2026-12-14부터 S3 【협동 공격】
    (S3 동안 배치된 오퍼)에서 그림 — sim.md 「凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새」. 전에 적은 「风雪之眼를 손으로 놓을 때만」은 틀렸다(템플릿 `[1f_delay_create_build]`이 배치된 카드에 줌).
  - 확인: 단위 `common-ability-fx`·`fx-pause`, `fx-bindings` `UNPLAYED` 4줄 지움. 이펙트 이벤트 골든 凛御银灰 16 시나리오만, 시뮬 골든 그대로(시뮬 안 고침).
    [화면 미확인: 팔 위 자리·S3 동안 숨음·끝의 번쩍임 — 공식 녹화 대조]
- 연결 전수 나머지 넷째 묶음(2026-10-24, 클라 전용 능력 행 — 추출기가 안 읽던 필드와 이미 있는 키트 이벤트):
  - 스킬 오라의 `_effects`: 스킬 프리팹(`[uc]skills.ab`) 오라 능력(`_buffs`/`_passiveBuffs`가 있는 능력)의 `_effects`는 스킬이 그 능력을 붙인 동안
    시전자 몸에 있다(소환물 스킬 오라 `token_auras`가 읽던 그 목록). `char_modes.py skill_effects`가 이제 `skills[i].buff`에 넣어 activation이 돌린다 —
    浊心斯卡蒂 S3 `skadi2_skill_03_buff_03`(`_buff` 이름 규칙은 셋 중 둘만), 塞雷娅 S3 `demkni_skill_03_self`, 深靛 S2 `indigo_skill_02_buff_04`. 이름 규칙이
    이미 틀던 범위(`_range`)들도 같은 목록에 들어갔다(그림 그대로). 이 목록도 이제 키트가 그리는 프리팹(`KIT_OWNED`)을 거른다 — 泥岩 S3의 각성 버프
    `mudrok_skill_03_buff`는 키트 계획(깨어날 때부터)만 틀고, 잠든 동안엔 안 보인다(전엔 스킬 시작부터 둘이 겹쳤음).
  - 洛洛 S1·S2: 스킬 프리팹의 `_passiveBuffs` `rockr_s_effect`가 ON_BUFF_START에 파생 버프 `rockr_s_effetct_1`·`_2`(`rockr_skill_buff_01`·`_02`, INFINITY)를
    그녀에게 만든다 → `SKILL_HELD`(키 목록). [추정: 파생 버프가 스킬의 `rockr_s_effect`와 함께 끝남 — 템플릿의 `_finishDerivedBuffIfParentFinish`는 0]
  - 归溟幽灵鲨 본체 복귀: `[switch2normal]/StandBorn` `_castEffects`(`ghost2_birth_01_start` + `ghost2_birth_empty_03`)를 `dollBack`으로 읽어 시뮬 `'swap'`의
    교대에 한 번(`[switch2stand]`의 `dollBorn`과 짝).
  - 소환물 배치 이펙트: `Character.get_startEffect`(프리팹 뿌리 `_startEffect`, 없으면 `common_call_start_01`)를 오라 없는 소환물과 自选 오퍼의 소환물
    (`data/backups.json`)까지 읽는다 — 凯尔希·思衡托의 战术锚点 `kalts2_skill_03_indicator_ground_01`(끝에 `_end_01`). 이 클라에 팩이 없는 소환물은 앞서 쓴
    항목을 지킨다. `common_empty`(乌尔比安의 방벽)는 아무것도 없음, 추출 안 된 것은 전처럼 공용 것.
    (2026-10-25) 그때 빠졌던 蜜蜡·迷迭香·夕·耀骑士临光·琳琅诗怀雅·维什戴尔·维娜·维多利亚의 소환물 시작 이펙트 7개를 EN 클라 공용 소환물 팩
    `pkgrps/btl_pfb_fx_token_0~3.ab`에서 `<주인>_token` 번들로 뽑음(`token_beewax_skill_02_start`·`token_dusk_birth_01_start` = 0,
    `token_nearl2_birth_01_start` = 1, `token_rosmon_skill_03_start`·`token_siege2_vlion_birth_01`·`token_swire2_birth_01_start` = 2,
    `token_wisdel_birth_01_start` = 3) — 코드 변경 없이 `tokenBundle`이 찾는다. 이펙트 골든은 그 소환물들의 `born` 줄만 움직임.
    [화면 미확인]: 실제 판에서 그 소환물 배치 때 공식 시작 이펙트.
  - 溯光星源 S3: S3 모드의 LinkEnemy(`LockTargetAbility`)가 잠근 적들과 `_lineEffect` `halo2_skill_03_line_01` 하나를 든다(「被锁定的敌人会互相链接」) →
    키트 `'link'` { ids } 계획: 목록을 차례로 잇는 선(`line: ['ids']`), 잠금이 바뀌면 새로, 스킬 끝까지(`life: 'skill'`), 잠근 적이 둘보다
    적으면 숨김(`LockTargetAbility.OnTick`: 이펙트 하나의 LineRenderer에 잠근 차례로 대상 자리를 넣음). S2의 끌어당김 `'link'`는 대체 그림 그대로.
  - 伊内丝 S3 회수: 서 있던 影哨(`projectile_chr_ines_guard`)가 멈추며 `_effectsWhenStop` `ines_skill_03_pullLabel_01`을 그 자리에 → `'beam'` 계획 첫 줄.
  - 다른 길로 옮긴 것: 空弦 S2 튕김 화살(`_replaceMainEffectWhenReach` `archet_skill_02_trail_02` — 튕기는 순간을 시뮬이 안 알림)·魔王 동료 위 치유
    오라(`cetsyr_heal` — 吟游者 재생 버프가 보이지 않는 버프) → 맞는·치유 순간 묶음. 남김: 焰影苇草 S2 불덩이 쿨다운 모습(`_coolDownEffect` — `'strike'`의
    `src`가 운반 동료라 계획이 그녀 묶음을 못 찾음), 荒芜拉普兰德 S3 표식 둘(추적 시작 `'droneLock'`만 있고 붙음·놓침 순간이 없음), 伺夜 S3
    `EndAnimEffectEmitter`(시전 시계에 「끝 동작」 단계가 없음). 판정: 引星棘刺 T2 타일 `_tileEffectKey`(공식이 고르는 타일 규칙 미확인),
    予愿安洁莉娜 S3 `_edgeLineRendererEffectKey`(범위 가장자리 선 — 렌더에 그런 길이 없음; 2026-11-16 이음 → 아래 「안젤리나 더 멜로우 위시 S3 가장자리 선」).
  - 확인: 단위 `skill-aura-fx`(새)·`kit-event-fx`, `fx-bindings` `UNPLAYED` 2줄 지움, 미연결 102 → 93행. 이펙트 이벤트 골든 +53 −35(위 것만), 시뮬
    골든 그대로(시뮬 안 고침). [화면 미확인: 스카디 S3·사리아 S3·인디고 S2 몸 이펙트, 락락 S1·S2, 스펙터 복귀, 켈시 앵커 배치, 아스트젠 S3 선, 이네스 회수]
- 연결 전수 나머지 다섯째 묶음(2026-10-24, 맞는·치유 순간 — 새 이벤트 대신 이벤트 칸으로, 관리자 결정 2026-10-24):
  - 길: 시뮬 `'dmg'` 9번째 칸·`'heal'` 5번째 칸 `[[키, 주인 id, 수명?], …]`(`damage.js fxField`). 키트가 피해·치유·생명 유실 옵션 `moment`로 넣고(주인 =
    출처), 맞는 쪽 그래프(ON_TAKE_DAMAGE 등)는 이벤트가 나간 뒤 `battle.hitFx(대상, 키, 주인, 수명)`로 그 틱의 그 대상 이벤트에 더한다. 새 이벤트가
    아니라 칸이라 시뮬 골든(이벤트 수만 셈)은 그대로. 렌더 `fxgame.js hitMoments`가 칸마다 키트 이벤트 `'hit'` { k, src: 주인, id: 맞은·치유받은
    유닛, by: 공격자·치유자, life }를 `kitofficial.js` `hit` 계획으로 돌린다(계획은 자기 키에만 답함). `slot`에 초 수명을 주면 마지막 재생부터 그만큼
    남는다(같은 칸이면 새로 안 만듦).
  - 행(공식 클라에서 확인, 버프 템플릿 노드): 泡泡 T1 `bubble_t_1` ON_TAKE_DAMAGE → 공격자에게 `[atk_down]` `bubble_talent_buff`(블랙보드 지속, 공격자마다
    한 칸·맞을 때마다 연장). 浊心斯卡蒂 S1 `[protect]` ON_TAKE_DAMAGE(DamageSplit) → 그녀(BUFF_SOURCE)에 `_hit`, 보호받은 동료(BUFF_OWNER)에 `_hit_02`.
    乌尔比安 本性的坚守 `ulpia_t_2` → 치유와 그 몸에 `ulpia_recover_01`. 引星棘刺 S2 연금 유닛 틱 `thorn2_s2_damage`·S3 바다 `thorn2_s3_enemy_buff` → 맞은
    적에 `thorn2_skill_hit`. 休谟斯 收割者 특성 치유(시뮬 키 `'trait'`) → `humus_trait[heal][effect]` `humus_recover_01`(0.1 s). 焰影苇草 咒愈师 특성 치유
    (`'trait'`) → 치유받는 동료에 `reed2_tr_heal[effect]` `reed2_treat_01`, 映耀의 자기 몫(`reed2_t_2`·모듈 `reed2_e_002_t`, IsHeal·!IfTargetEqual) → 그녀에.
    水月 S3 镜花水月 적 3 미만 공격의 생명 유실(`mizuki_s_3[damage]`의 DamageViaMaxHpRatio — 그녀 자신) → `mizuki_skill_03_hit_02`. 折桠 T1 简易包扎
    `branch_t_1` ON_SKILL_FINISH → 치유와 `branch_talent_01`. 圣约送葬人 S3 `[mark][effect]` ON_OUTPUT_DAMAGE → 맞은 적마다 `[mark]`(INFINITY)
    `excu2_skill_03_aim_01` — 시뮬은 적마다 첫 타격에 보내고, 표식은 스킬 끝(끝 피해가 그 적들을 침)까지. 号角 S2 过载 법술 스플래시(예전 순간 `'horn:s2:overload'`)
    → S2 공격 능력 셋의 `_conditionalActions` `horn_skill_02_hit_02_02`(맞은 적마다; 2026-11-16부터 포탄마다 쏜 대상에 한 번, 2026-11-18부터 시뮬레이션도
    그 순간을 안 보냄 — 「포트리스 포탄의 폭발은 떨어진 자리에」 혼 S2 과부하의 닿음 이펙트).
  - 고친 것: 流明 T2 `lumen_t_2[listener]`의 `lumen_buff_01_hit`는 BUFF_OWNER — 치료받는 동료 — 위다(listener가 동료에게 붙고 AdvancedApplyHeal의 대상도
    BUFF_OWNER). 둘째 묶음은 그녀 몸에 틀었다.
  - 판정: 佩佩 셋째 모듈 `pepe_e_003_t[aoe]`(CN 클라)는 生息演算 카드·보물 타일 위에서만(BuffAoeTargetForPepeEquipSandbox, TresureTileSelector) — 이
    모드에선 도달 안 함(`UNPLAYED` 주석).
  - 남김: 空弦 S2 튕김 화살 꼬리(시뮬이 튕김을 한 순간에 다 치고, 이 칸은 「어디서 날아왔나」를 안 실음), 魔王 `cetsyr_heal` 동료 위 `cetsyr_buff_02`(범위
    안에서 재생을 받는 동안 머무는 버프 — 맞는 순간이 아님, 吟游者 재생 버프는 보이지 않는 버프), 流明 T2 준비 빛 `[enable]`(재사용 대기가 끝나는
    순간 — 대기 시간과 지연 재생이 필요, 배치 때부터 있는지도 미확인).
  - [추정] 치유가 0.5 미만(체력이 가득)이면 `'heal'` 이벤트가 없어 그 순간 이펙트도 없다 — 공식은 FixedValueHeal 뒤 CreateEffect를 늘 만든다(乌尔比安·
    折桠·休谟斯). 水月의 `common_magic_hit_01`(같은 노드의 공용 이펙트)은 안 틂.
  - 확인: 단위 `test/sim/hit-fx-field.test.js`(새 — 칸·hitFx·실제 키트), `kit-event-fx`(재생·칸 연장·流明), `fx-bindings` `UNPLAYED` 11줄 지움. 이펙트
    이벤트 골든 38 시나리오 +50(위 프리팹만, 지운 줄 없음), 시뮬 골든 그대로. [화면 미확인: 위 전부 — 자리·모양 공식 녹화 대조]
- 연결 전수 나머지 여섯째 묶음(2026-10-24, 조건 행 — 시뮬이 그 조건을 이미 따진 순간에만 보냄):
  - 길: 조건 뒤 행(IfElse·Dice·CheckBlocked …)마다 「시뮬이 그 조건을 따지는 자리」를 찾아, 성립할 때만 다섯째 묶음의 칸(`moment`·`hitFx`)을 싣거나 이미
    보이는 시뮬 상태·이벤트에 상태 스펙·계획을 붙였다(`all` — 조건은 시뮬이 정함). 시뮬 이벤트가 없는 조건은 판정만(`UNPLAYED` 주석).
  - 칸(공식 클라에서 확인, 버프 템플릿 노드): 克莱门莎 T1 `clemnt_t1[dice_damage]`(Dice 성공한 물리 피해 뒤 대상에 `clemnt_talent_hit_01`). 归溟幽灵鲨 S3
    `ghost2_s_3[attack]`(대상 생명 비율 ≥ 그녀 — 추가 피해와 `_hit_02`). 锏 S2 `[check_block]`의 `[blocked]`/`[not_blocked]`(CheckBlocked — 둘 다
    `blkkgt_skill_02_hit_2`, 첫 베기에; 그 버프는 `[dot]`가 trig_cnt 베기 뒤 끝냄 — 한 번 재생 [추정]). 圣聆初雪 T1 `[enemy_enter]`(지상 적이 눈 타일에
    들어설 때 피해와 `_hit_01`)·S2 `[s2_dot]`(눈 위 적 초당 피해와 `_hit_02`). 忍冬 T1 追凶 `vulpis_t_1`(적마다 처음 들어간 법술 추가 피해에 `[vfx]` `vulpis_buff_01`,
    LIMITED `interval` s — 적마다 한 칸). 阿斯卡纶 S2 `ascln_s_2[enemy]` ON_OWNER_KILLED(그녀 범위의 지상 적 처치 — 쓰러뜨린 타격의 칸에
    `ascln_skill_02_death_01`). 妮芙 S3 공격 능력의 FilterEPBreakRecoveryType 행(凋亡 폭발 중인 대상 — `nymph_skill_03_hit_02`). 雪猎 T1 裂云兽
    `snhunt_t[effect]`(EN 클라는 Talents/1 능력): 나는 대상이면 `_hit_02`, 아니면 `_hit` — 렌더 `hitMoments`가 맞은 유닛의 `fly`를 실음. 刺玫 咒愈师 특성
    치유(`'trait'`, 키트 자체 경로): `vendla_tr[heal]` — HEAL_FREE가 아닐 때 치유와 `[effect]` `vendla_attack_hit_02`(1 s).
  - 상태·이벤트: 休谟斯 再回收 보호막 `'humus:recycle'`(보이는 버프, 다 닳으면 지워짐) → `humus_t_1[effect_holder]` `humus_buff_03`(`dynamic` > 0 동안).
    予愿安洁莉娜 S2 浮空 → `SOURCE_FX.levitate.aglna2` `aglna2_s_2[enemy][levitate]` `aglna2_levitate_01_emit`(공용 `common_levitate_01` 대신 —
    overrideEffectKey; 다른 적용자는 공용 그대로, `STATUS_FALLBACK`). 圣聆初雪 S3 诱导: 시뮬 `'attract'` 상태(끌 지점이 정해진 적에만) →
    `SOURCE_FX.attract.sbell2` `sbell2_s3[attract_effect]` `sbell2_skill_03_hint`, `'lure'` 계획 → 그녀에 `sbell2_s3[switch_mode]`의
    `sbell2_skill_03_flow`(CheckUnitAlive). 琳琅诗怀雅 破财消灾 `'revive'` → `swire2_t_2[heal]` `swire2_buff_02_start`(그 버프는 0.01 s — 프리팹 길이만큼
    [추정]). 望 `wang_born_effect` ON_OWNER_BORN: S2(CheckSkillIndex(1))면 `wang_birth_02`, 아니면 `wang_birth_01`(둘 다 INFINITY 파생 버프) →
    `TALENT_ALWAYS` `bySkill`(conds.js `skill`). 전엔 둘 다 안 틀었다 — K1 표가 이름 규칙 `birth`로 `_01`을 튼 것으로 셌을 뿐(배치 이펙트는
    `common_char_birth_01`).
  - 판정(`UNPLAYED` 주석): 시뮬이 조건을 정하지만 렌더가 볼 이벤트가 없음 — 보이지 않는 버프(新约能天使 T2 `'angel2:covenant'`, 水月 T2 `'mizuki:t2'`,
    异客 T2 孤卒 `'pasngr:lone'`, 浊心斯卡蒂 T2·모듈 `'skadi2:predator'`, 锡人 S2 동료 재생 — 보이게 하면 상태 이벤트가 늘어 시뮬 골든이 움직임), 상태는
    있으나 바뀌는 순간의 이벤트가 없음(海霓 S2 재능 최대, 引星棘刺 T1 心相 최대 연장, 洛洛 S2 과부하 뒤 끝의 기절, 至简 T1 忽有所悟 — 굴림이 공격의
    dmgMul 안), 菲莱 S2 폭발 `_hit_02`(`'skill:philae_rage'` 동안 — `_hit_01`이 스킬 이름 규칙이라 폭발 순간부터 필요), 시뮬 이벤트로 모르는 조건(忍冬
    迷彩 — 저지 중 꺼짐 !CheckBlocked, 耀骑士临光 S3 CheckContainsCardBuff, 伊内丝 T2 모드별 범위 [추정: S2 모드의 재능이 다시 만듦]), 렌더가 고르는 방향
    (圣约送葬人 S3 `_back`, 凯尔希·思衡托 S3 `_left_01` — 앞 사본이 스킬 버프 이름 규칙으로 틂).
  - 圣聆初雪 T1 `[enemy_character]`는 넣지 않음(2026-12-24, 공식 클라에서 확인): `BuffToCharacterTileListener`는 그 칸에 배치된 캐릭터
    (`Tile.GetCharacter`)가 적 편일 때만 붙이는데 이 모드에는 적 편 캐릭터가 없다. 눈이 깔릴 때 이미 그 칸에 선 적은 `[enemy_enter]`를 받고
    시뮬도 그때 친다(`docs/rules/sim.md` 「阿利斯泰尔 王权号令 장비 줍기」 놓인 장비의 이상 플래그). `UNPLAYED`는 이름으로 세서 `[enemy_enter]`와 같이 빠짐.
  - 확인: `test/sim/hit-fx-field.test.js`(锏 S2·忍冬 T1·雪猎 T1), `kit-event-fx`(새 시험: 나는 대상·적마다 한 칸·刺玫·阿斯卡纶), `fx-bindings` `UNPLAYED`
    18줄 지움(미연결 69 → 48: 템플릿 42 → 24·클라 전용 27 → 24)·남은 줄 판정 주석, `KNOWN` 锏 수명 한 줄. 이펙트 이벤트 골든 46 시나리오 +, 지운 줄은 予愿安洁莉娜 浮空 공용 둘(전용으로 바뀜)뿐, 시뮬
    골든 그대로(`GOLDEN_FULL` 9). [화면 미확인: 위 전부]
- 연결 전수 나머지 일곱째 묶음(2026-10-24, 렌더만 — 이름 규칙이 거르던 방향 사본과 공격 끝 동작):
  - 圣约送葬人 S3 `excu2_s_3[trait]`: `[effect][f]` `excu2_skill_03_buff_01`(!CheckCharacterDefaultDirection(UP)) / `[effect][b]` `_buff_01_back`(UP으로 배치)
    — 둘 다 INFINITY 파생 버프(공식 클라에서 확인, 버프 템플릿). 전엔 스킬 버프 이름 규칙이 앞 사본만 늘 틀었다. 이제 `fxmap.js SKILL_HELD`의 `face` 키가
    배치 방향(conds.js `back` — 뒤 모델로 그리는지)으로 하나를 고르고, 이름 규칙의 앞 사본은 `KIT_OWNED`로 뺌.
  - 왼쪽·오른쪽 한 쌍(추출 `right`: 클라는 왼쪽 사본을 틀고 오른쪽을 볼 때 `_rightEffect`로 바꿈)의 오른쪽만 이름 규칙에 걸린 경우 — `effectsFor`는
    `_left` 이름을 방향 사본으로 거름: 凯尔希·思衡托 S3 `kalts2_s3_fx_1`(템플릿은 `kalts2_skill_03_buff_02_left_01`만 만듦)·寒檀 S2
    `sntlla_s_2[base_attack_time]`(`sntlla_skill_02_buff_02_left`). 전엔 어느 쪽을 보든 오른쪽 사본이었다. `fxgame.js play`가 그 이름의 왼쪽 사본이
    `right`로 이 이름을 가리키면 왼쪽을 넣어, 쌍 규칙이 방향대로 고르게 함.
  - 伺夜 S3 공격 능력의 `EndAnimEffectEmitter`(클라 데이터 전체에 하나): ON_CAST_END 다음 고정 프레임에, 주인이 살아 있고 다시 시전 중이 아니면
    `_effectKeys`(`vigil_skill_03_ABC_idle_into`)를 그녀에게 만듦(공식 클라에서 확인). `fxmap.js CAST_END` → `beginCast`가 시전 끝(공격 클립 길이로 잰
    `end`) + 1/30 s에 — 그 사이 새 시전이 시작됐거나 끊겼으면 안 틂. 클립 길이를 모르면(모델 전) 안 틂.
  - 확인: `common-ability-fx` 새 시험, `fx-bindings` `UNPLAYED` 2줄 지움, 미연결 48 → 44(템플릿 22·클라 전용 22). 이펙트 이벤트 골든은 圣约送葬人 S3
    목록 순서 한 줄뿐(골든은 클립 길이가 없어 伺夜 끝 동작이 안 나오고, 凯尔希 시나리오는 오른쪽을 봄). 시뮬 안 고침. [화면 미확인: 위 전부]
- 연결 전수 나머지 여덟째 묶음(2026-10-24, 있는 시뮬 이벤트에 칸·필드 — 이벤트 수 그대로라 시뮬 골든 안 움직임):
  - 焰影苇草 S2 `projectile_chr_reed2_fire`: 불덩이가 칠 때마다(`'strike'` — `src` 운반 동료, 새 필드 `by` 그녀·`cd` 쿨다운 초) `_hitEffectOnProjectilePos`
    `reed2_skill_02_fireball_hit`을 불덩이 자리에, `_coolDownEffect` `reed2_skill_02_fireball_02`를 다시 칠 수 있을 때까지 그 불덩이에(동료마다 한 칸).
    둘 다 `_setAsHitEffectParent`·`_setBodyTransformAsCoolDownEffectParent`로 투사체에 붙음 → 불덩이와 같은 궤도(`orbit` `phase` — 운반 동료 하나의 시계)를 탐.
    `kitOperator`는 `'strike'`에서 `by`를 먼저 봄(다른 키트의 strike엔 `by`가 없음). [추정: 쿨다운 모습은 본 불덩이 옆에 같이; 쿨다운 길이는 블랙보드 `cooldown`]
  - 荒芜拉普兰德 S3: 늑대마다 대상 — 0.15 s마다의 `'whitw2Drones'`에 새 필드 `t`([id, 0 쫓는 중 / 1 붙음] 또는 null). 쫓는 대상엔 늑대 투사체
    MovementController의 `_traceTargetBuff` `whitw2_s3_a[trace_target_mark]`(`mark_01`), 붙은 대상엔 붙은 투사체의 `whitw2_s3_p[aura_effect]`(`mark_02`) — 적마다
    한 칸(붙음이 쫓음보다 먼저), 0.4 s 수명을 다음 표본이 이어 붙여 늑대가 떠나면 곧 꺼짐. `fxgame.js`가 `wolfFx` 뒤에 계획도 돌림.
  - 맞는 순간의 칸(묶음 S3 길, `dmg` 9번째): 菲莱 S2 폭발(`philae_s_2[ep]` — 그녀가 `philae_s_2[atk]`를 가지면 `_hit_02`, 아니면 `_hit_01`; 시뮬 키
    `philae:blast:rage` / `philae:blast`, `'skill:philae_rage'`로 가름 — 전엔 이 순간을 아무것도 안 그렸음), 至简 T1 忽有所悟(이긴 굴림 — 키트 `dmgMul`이
    대상을 적어 두고 그 대상의 첫 피해 `'damaged'`에서 `hitFx`, 난수 호출 수 그대로), 深靛 S2(`indigo_s_2[aura]`가 묶인 적에게 유지하는 `[damage]`
    `indigo_skill_02_buff_03` — 피해 틱마다 간격 + 0.15 s 수명으로 적마다 한 칸 [추정: 묶인 뒤 첫 틱(≤ 0.5 s)부터 보임]).
  - 海霓 S2 `haini_s_2[modify_talent]`(재능이 오를 때마다): max_talent_up 밑이면 `[not_full_effect]` `buff_02`를 한 번, 닿으면 그것을 끝내고 `[full_effect]`
    `buff_01` + `[full_effect2]` `weapon_01` — 셋 다 스킬과 끝나는 파생 INFINITY 버프. 시뮬이 첫 상승·최대에 한 번씩 처치 타격에 `haini:up` / `haini:full`.
    전엔 스킬 버프 이름 규칙이 `buff_01`·`buff_02`를 스킬 시작부터 같이 틀었다 → `KIT_OWNED`. `life: 'skill'` 재생도 `tag`를 받아 뒤 계획의 `stop`이 끔.
  - 洛洛 S2: `rockr_s_2[overload]` ON_BUFF_FINISH가 그녀를 과부하 시간만큼 기절시키며 `rockr_stun_01`·`_02`를 만듦(스킬 설명 「技能结束后晕眩」 — 행의
    IfTarget은 시뮬이 정함). 2026-12-12부터 스킬 끝(`SKILL_EDGE`)이 아니라 그 버프의 끝 — 스킬 끝 다음 그녀의 버프 검사(`sim.md` 「버프 끝 표시와 다음
    버프 검사」)에 시뮬이 내는 `kitHit` `rockr:ovf`(`kitofficial.js` `kitHit.rockr`, 소리 `rockr_overload_finish`도 같은 사건). `SKILL_EDGE`의 `if`(스킬 깃발이
    선 스킬의 끝에만)는 쓰는 항목이 없어짐.
  - S9로 넘김: 流明 T2 준비 빛 `[enable]`(배치 순간·대기 끝 순간 둘 다 이벤트가 없음; 게다가 공식 charpack Talents/2의 `_passiveBuffs`가 배치 때
    `lumen_t_2[cooldown]`부터 붙여 첫 应急处理는 `duration` s 뒤 — 시뮬도 2026-10-24부터 그렇게, `sim.md` 「流明 应急处理는 배치마다 대기부터」; 준비 빛은 아래 아홉째 묶음), 引星棘刺 T1 心相 최대 연장(`projectile_extend` 4 =
    `_max` 4라 범위 안 다른 오퍼가 있는 동안 늘 — 주기 이벤트가 없어 보이는 버프로), 空弦 S2 튕김 꼬리(시뮬 투사체는 렌더에 안 보이고 튕길 때마다 비행
    이벤트가 필요).
  - 확인: `test/sim/hit-fx-field.test.js` 새 시험(菲莱·至简·深靛·海霓·焰影苇草·荒芜拉普兰德), `kit-event-fx` 새 시험, `common-ability-fx` 洛洛, `fx-bindings`
    `UNPLAYED` 6줄 지움·`KNOWN` 荒芜拉普兰德 쪽 두 줄(행의 OWNER가 늑대 투사체), 미연결 44 → 35. 이펙트 이벤트 골든 26 시나리오(위 프리팹 줄과 海霓
    `skillBuff` 줄만), 시뮬 골든 그대로(`GOLDEN_FULL` 9). [화면 미확인: 위 전부]
- 연결 전수 나머지 아홉째 묶음(2026-10-24, 보이는 시뮬 버프 — 상태 이벤트가 늘어 시뮬 골든을 다시 만듦, 관리자 결정 2026-10-24): 시뮬이 이미 정하던
  조건의 버프를 `visible`로 보내고 `fxstatus.js KEY_FX`가 그 공식 버프 키의 행으로 그림(조건 행은 `keyedAll`).
  - 新约能天使 T2 `angel2_t_2` → AMMO 스킬 동료의 `angel_t_2[atk]` `angel2_buff_02`(`'angel2:covenant'`), 水月 T2 `mizuki_t_2[atk]` `mizuki_buff_01`
    (`'mizuki:t2'`), 异客 T2 孤卒 `pasngr_t_2[atk_up]` `pasngr_beidong_buff_02`(`'pasngr:lone'`).
  - 浊心斯卡蒂 T2의 눈 `skadi2_buff_01_eye`: 기본 재능은 `[atk][2]`(심해 오퍼레이터가 범위에)만, 모듈 `skadi2_e_003_t_2`는 `[atk][1]`·`[2]` 둘 다 — 수정치 없는
    `'skadi2:eye'`.
  - 锡人 S2 구역 안 동료 `tinman_s_2[buff][ally]` `tinman_skill_02_heal_01`: 구역마다 키가 다른 재생 버프 옆에 수정치 없는 `'tinman:zoneAlly'`.
  - 引星棘刺 T1 `thorn2_t_1[effect]` `thorn2_weapon_buff_05`: `projectile_extend_cur`가 `projectile_extend_max`에 닿는 동안(지금 값 4 = 4라 범위 안 다른 오퍼가
    있는 동안) — `'thorn2:full'`.
  - 吟游者 특성의 생명 회복 속도(`'trait:bard:<id>'`)를 보이게: 魔王의 AuraHeal `cetsyr_heal` `cetsyr_buff_02`만 그림(적용자 코드로 고름 — 浊心斯卡蒂의
    `skadi2_heal`엔 없음).
  - 流明 T2 준비 빛 `lumen_t_2[enable]` `lumen_buff_01_start`(`'lumen:ready'`) — 시뮬 규칙 고침과 같이(rules/sim.md 「流明 应急处理는 배치마다 대기부터」).
  - 空弦 S2 `projectile_chr_archet_s2`: 첫 화살 `'volley'`가 `target` 대신 `targets`를 실어 `skillShotFx`가 `_mainEffect` `trail_01`을 날림(전엔 아무것도
    안 날았음), 튕길 때마다 `'volley'` { targets: [다음], from: 앞 대상 }(새 이벤트) → `_replaceMainEffectWhenReach`의 `_mainEffectToReplace` `trail_02`를
    `_speedAfterFirstReach` 6칸/s로, 그린 화살이 앞 대상에 닿은 뒤(`shotLand` — 시뮬 화살은 16칸/s로 더 빠름) 앞 대상에서 날림. 2D 대체 그림도 `from`에서.
  - 확인: `status-buff-fx` 새 시험(키 7·吟游者 적용자별), `skill-shot-alt-fx` 空弦 튕김, 키트 시험 넷(상태 이벤트·눈·`volley` 순서)·流明 새 시험, `fx-bindings`
    `UNPLAYED` 9줄 지움, `FXGAME` `archet_skill_02_trail_02`, 미연결 35 → 24. 시뮬 골든: 상태 이벤트 수·`volley` 수·`roster-017` 应急处理 9 → 8만, 결과 칸 그대로.
    이펙트 이벤트 골든: 위 프리팹 줄만 더해짐. [화면 미확인: 위 전부]
- 연결 전수 나머지 열한째 묶음(2026-10-24, 바인딩 표가 놓친 길 셋 + 그 행 연결 — 상태·이벤트가 늘어 시뮬 골든을 다시 만듦, 관리자 결정 2026-10-24):
  - 표 넓히기: ① 코드 2글자 오퍼레이터(余 `char_2026_yu` → `yu_…` 템플릿 13행 — 토큰 이름의 끝 조각은 3글자 이상 그대로), ② `token_<code>_…` 키
    (`token_wisdel_passive[to_host]`), ③ 키가 빈칸인 노드(`CreateEffect`·`CreateBuffWithOverrideEffect`의 `_effectKey` ""·피해 노드의 `_createEffect`)는
    그 템플릿을 돌리는 버프의 블랙보드 `effect`(또는 `<템플릿>.effect`)를 만든다 — 템플릿 표엔 `@effect`, 그 값은 클라 버프에만 있어
    `fx_bindings.py`가 버프 블랙보드로 풀어 행을 냄(행의 `bb` = 읽는 템플릿). ④ 덱 카드 노드의 `_deckBuff.buff`(凛御银灰 S1 屏障 `svash2_s_1[build]`)도
    버프 행으로.
  - 余: S2 `yu_s_2[try_tp]` 순간이동한 적에 `yu_skill2_teleport_02`(시뮬 `'teleport'`), S1 `yu_s_1[inverse_damage]`·T1 `yu_t_1[enemy]`·S3 `yu_s_3[ally]`의
    灼燃损伤 뒤 `yu_skill3_annex_02`(그 피해 대상 — `'dmg'` 9번째 칸; 원소 피해 `applyElement`의 `'dmg'`도 이제 칸을 실음), T1 `yu_t_1[self]`가 저지하는
    동안 `yu_t_1[damage_resistance]` `yu_talent_01`(수정치 없는 `'yu:guard'` — 庇护는 공용 안 보이는 버프).
  - 休谟斯 S2 精力充沛: `humus_s_2[peak_1]`·`[peak_2]`가 각자 `peak_performance`를 블랙보드 `peak_performance.effect` `humus_buff_01`·`_02`로 돌림 —
    시뮬 `'humus:peak'`의 `fxTag` 1·2(단계가 바뀌면 껐다 켬), 80 % 위에선 둘 다 [추정: `peak_performance[effect]`가 `disableOverride`라 두 파생 버프가 같이
    남음 — 공격력은 `[atk]`로 높은 쪽만].
  - 百炼嘉维尔 S1 `gvial2_s_1`(템플릿 `heal_via_damage`): 치유마다 블랙보드 `effect` `gvial2_skill_1_heal`을 그녀에게(`'heal'` 5번째 칸).
  - 风笛 T1 精密填弹의 `bpipe_attack_02_hit`은 `bpipe_t_1` SplashDamage `_createEffect`의 블랙보드 `effect`로 표에 잡힘(그림은 그대로).
  - 迷彩: 이 상태엔 공용 이펙트가 없고 버프가 자기 이펙트를 단다 — 维什戴尔은 魂灵之影의 `token_wisdel_host[Camouflage]` `wisdel_camouflage_buff_01`,
    忍冬 S3 `vulpis_s_3[cam]`은 없고 그 `[cam][interval]` `vulpis_buff_02`가 **저지하지 않는 동안만**(`!CheckBlocked`, 시뮬 `'vulpis:camouShown'`). 다른
    적용자(寒芒克洛丝 S1 등)는 전처럼 공용 `common_buff_micai_01`(`SOURCE_FX.camou`·`STATUS_FALLBACK`).
  - 引星棘刺 T2 视界: Talent/2 `tiles_ally`(CharacterSharedTileAuraAbility, `_showEffectWhenAttach`)가 배치 카드가 고른 칸(`ChoseTileDatas` 가로·세로 줄 —
    지도 전체의 `cnt` 이상 직선 길, `sim.md` 「引星棘刺 视界의 칸」)마다 `thorn2_buff` — 시뮬 `'roadTiles'` { cells }(배치 때 한 번, 가로줄 칸 다음 세로줄 칸 `[x, y, 1]`).
    2026-12-09(공식 클라에서 확인): 오라가 붙을 때(`DoSetData`) 목록은 `tilesRow` 다음 `tilesCol`이고, `OnTick`이 `_effectInterval` 0.06초마다 하나씩(타이머를
    기다림 없이 놓아 첫 칸은 곧바로) `BattleController.CreateEffect`로 그 칸에 만든다 — 가로줄 칸은 RIGHT, 세로줄 칸은 UP으로 `FaceTo`(`thorn2_buff`는
    FOUR_DIRECTION으로 돎), 만든 뒤에는 스스로 끝까지(5.7초, 반복 없음) — 그녀가 떠나도 안 꺼지고, 떠난 뒤에는 더 만들지 않음(`kitofficial.js` 'roadTiles'
    `after`·`dir`·`life: 'free'`). 전에는 한꺼번에 깔고 그녀가 떠날 때까지 붙들었다.
    2026-12-03: ALC-Y 2·3단계(규정)의 특수 연금 유닛 칸과 둘레 8칸도 유닛이 닿을 때 두 번째 `'roadTiles'` `cells`로 든다(시뮬 판정 `doubled`와 같은 칸 — `ChoseTileDatas.extraTiles`·
    `_RefreshExtraTileEffects`는 이름만 읽음). 유닛 자체는 시뮬 `'thorn2Extra'`(배치 때, 그 칸, `reach` 닿는 때 — 그 투사체 기록의 `inTime`): 투사체 `projectile_chr_thorn2_e003_s1`~`_s3`(그녀가 고른
    스킬 번호, `Thorn2ExtraProjectile`) — `AdvancedMovement` `_moveType` 1에 `_onlyReachedInTime` 0.5라 꼬리 `thorn2_attack_trail`을 거리와 상관없이 0.5초 동안 날리고(재생 `flyIn`;
    닿으면 지움, `_clearMainEffectWhenReached`; 2026-12-16 전에는 `_speed` 10으로 날려 0.5초보다 일찍 닿게 그렸다 — 아래 「능력이 쏘는 투사체의 그림 속도」 다섯째 묶음), `reach`(0.5초)에 `_effectsWhenReached` `thorn2_token_01_buff`~`03_buff`를 그 칸에, 그녀가 떠날 때까지
    (`_lifeTimeType` INFINITY·`_managedBySource`; 다음 배치의 `RetireThorn2ExtraProjectile`은 그녀가 떠난 뒤라 따로 없음). 2026-12-09: S3 영역의 점이 된 유닛은
    그 영역에 이어져(`Thorn2ExtraProjectile.RegisterLink`·`m_links`) 그녀가 떠나도 영역이 끝날 때까지 남는다(모듈 문구 「自身离场时，未构成围绕区域的特殊炼金单元消失」) —
    시뮬 'seaArea'의 `link` [x, y](한 점 영역이면 선 없이 `pts` 빈 사건) → `kitofficial.js` 'seaArea'의 `hold` 항목이 그녀의 `thorn2Extra` 꼬리표 착지 이펙트에
    영역 끝 시각을 적고, 그녀가 떠날 때 `fxgame.js stopOwned`가 그것을 바로 끄지 않고 그 시각에 끝나는 장판 이펙트(`zoneEnd`)로 바꾼다 — 「그녀가 있는 동안」과
    「이어진 영역이 끝날 때까지」 중 늦은 쪽 [추정·CN: 본문은 CN 클라의 보호된 코드에만 있음 — 영역의 점이면 이어짐, 영역이 멈출 때 풀림; diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」]. 착지 이펙트 셋은 EN 클라에 없어
    CN 2.8.01에서 추출(색인 `sources` `client: cn`). 칸 9개를 유닛이 닿은 뒤에 까는 것은 시뮬 판정의 짐작([추정·CN], diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」)을
    따른 것. 재발 방지: `test/render/kit-event-fx.test.js`, `test/content/modules_2801.test.js`. [화면 미확인]
  - 凛御银灰 S1 屏障 카드 `svash2_s_1[build]`: 템플릿 `shield`(BlockDamage `_useDynamicVar`)를 덱 블랙보드 `effect` `svash2_skill_01_shieldHit_01`로 —
    통째로 막는 타격마다 그 이펙트(시뮬 `blockFx`, `fxgame.js BLOCK_FX`).
  - 확인: 키트 시험 여섯(余·休谟斯·忍冬·引星棘刺·凛御银灰·百炼嘉维尔), `status-buff-fx`·`kit-event-fx` 새 시험, `fx-bindings` KNOWN 둘·`UNPLAYED` 둘 지움,
    미연결 33 → 20(남은 20은 모두 도달 안 함 판정). 시뮬 골든: 상태·`fx` 이벤트 수(`roadTiles`)만, 결과 칸 그대로. 이펙트 이벤트 골든: 위 프리팹 줄 + 忍冬의
    공용 迷彩 한 줄 지움. [화면 미확인: 위 전부]

### 연쇄 공격 — 체인 캐스터·체인 메딕의 튕김 선과 타격 (2026-10-16, 관리자 요청 「일반 공격 연쇄를 공식 클라 데이터와 대조」)

- 원인 셋: ① `char_modes.py`가 투사체의 연쇄 그래픽(`ChainLightningEffectBehaviour`) `_mainEffect`(선)까지 모드 `trail`에 넣어, 컴포넌트 순서에
  따라 선이 날아가는 투사체로 그려짐 — 패신저 일반·S2 공격에 `pasngr_attack_line`, 레이즈 S2에 `leizi_skill_02_line`. ② 시뮬의 튕김
  `['atk', 앞 대상, 다음 대상, 'chain' | 'chainHeal']`(`ai.js`)을 `fxgame.js`가 「앞 대상의 공격」으로 받아, 앞 대상이 적이면 그 적 자신의 공격
  시전 이펙트(`estrikeFx`), 아군이면(체인 메딕) 치료받은 아군의 시전 이펙트(`strikeFx`)를 틀었다(단위 테스트로 재현: 옛 코드에서 튕김 한 번에
  적의 `_attack_start`). ③ 대상 사이는 `fx.js`의 절차 보라색 빔이었고, 튕긴 대상에는 공식 타격 이펙트가 없었다.
- 클라(EN `[uc]projectiles.ab` `projectile_leizi`·`_s2`, `projectile_chr_pasngr`·`_s2`; 공식 클라): 투사체 `_mainEffect`(`*_trail`)가
  초당 15칸으로 첫 대상에 날아가고, 도착하면 `ChainLightningHitBehaviour`(`OnProjectileReached` → `SelectorHitBehaviour`)가 연쇄
  대상 전원을 한꺼번에 때린다 — 대상마다 `Projectile.OnHitTarget`이 `_effectsWhenHit`. 그 뒤 연쇄 그래픽 `PlayLineEffect`가
  `_mainEffect` 선 **하나**의 LineRenderer 점을 맞은 대상들 위치로 차례로 놓는다(시전자는 선에 없음, 대상 1명이면 보이지 않음).
  `_playChainEffectAndAudioAfterSelectTarget`(패신저 S3만 1)이면 대상 고를 때 바로(`DoSelectTargetToHit`). `_useChainPrefix`는 블랙보드 키
  접두사 `chain.`(`chain.atk_scale` 등)일 뿐 그림·소리와 무관. 레이즈 S2 `_atkScale` 1.0(감쇠 없음, 키트와 같음), 나머지 0.85.
- 고친 것: `char_modes.py` — 연쇄 그래픽 선은 `trail`에서 빼고 모드별 `chain[mode]`로(전체 재추출 diff: 레이즈·패신저·파피루스(체인 메딕)·
  아스트젠 더 라이트체이서 S1 모드만). `fxgame.js chainHop` — 튕김은 공격 경로를 타지 않고 시전자의 모드 `chain` 선을 그린다; 다음 대상의
  'dmg'는 그 모드의 타격 이펙트. 선이 그려지면 `arrowKind`가 절차 빔을 끈다(시전자를 모르거나 선이 없으면 빔 그대로). 모드가 없는 스킬(−1)은
  Default 모드의 선. 아스트젠 더 라이트체이서 S1 키트는 튕김을 'atk' 'chain'으로 알린다(그림·소리 전용).
- 선 한 줄·자리 (2026-10-16 2차, 관리자 요청 「추정 먼저 공식 데이터와 대조」): 처음 고침은 튕김마다 앞 대상 HIT 점 → 다음 대상 HIT 점 한
  토막씩, 두 유닛을 따라 그렸고 [그때 추정], 연쇄의 시전자를 「첫 대상을 노린 마지막 오퍼레이터 공격」으로 짐작했다 [그때 추정]. 클라 대조:
  `PlayLineEffect`는 선 효과를 투사체 몸체에 한 번 만들고, 효과 안 LineRenderer 전부의 `positionCount` = 맞은 대상 수, 점 i = 대상 i의
  위치를 **한 번** 놓는다(따라가지 않음). 위치는 그래픽의 `_playEffectOnHitPoint`가 1이면 `Entity.hitPoint`, 0이면
  `VisualObject.worldPosition`(= 유닛 `transform.position`, 발밑). 투사체가 멈출 때 `OnProjectileStop`이 선을
  `ThrowEffect` + `FinishMe`. 그리는 그래픽은 `ChainLightningHitBehaviour.get_effect` = `GetComponent` — 루트의 첫
  ChainLightningEffectBehaviour. 값(EN `[uc]projectiles.ab`, 컴포넌트 순서는 GameObject `m_Component`): 레이즈 `projectile_leizi`·`_s2`, 패신저
  `projectile_chr_pasngr`·`_s2`·`_s3` = 0(발밑); 파피루스 `projectile_chr_papyrs`·`_s1` = 1(HIT 점); 아스트젠 더 라이트체이서 `projectile_chr_halo2_s1`은
  그래픽이 둘(같은 선, 컴포넌트 3번째 = 1·6번째 = 0)이고 첫 것 = 1(HIT 점). 선 프리팹은 LineRenderer 2~3개뿐(입자 없음) — 한 줄과 토막의 차이는
  Stretch(`texMode` 0) 텍스처가 선 전체에 한 번 늘어나는 것(레이즈 S2 선은 RepeatPerSegment라 같음)과 자리·따라감.
  고친 것: `char_modes.py`가 첫 그래픽만 골라(`load_tree(comp_index)`의 `$comp`) 모드별 `chainHit[mode]`·스킬 `chain.hit`(1 HIT 점, 0 발밑)을 싣는다
  (전체 재추출 diff: 이 10개 값만). 시뮬의 튕김 'atk'에 시전자와 연쇄 첫 대상을 실음 — `['atk', 앞 대상, 다음 대상, kind, null, 시전자, 첫 대상]`
  (`ai.js` 연쇄·연쇄 치료, 아스트젠 더 라이트체이서 S1 키트; 필드만 늘어 golden 그대로) — 시전자 짐작이 없어짐. `fxgame.js chainLine`: (시전자, 첫
  대상)마다 한 순간의 튕김을 모아 선 하나(`FxInstance.setPath`, `fxplayer.js` LineRenderer가 점 최대 16개를 차례로 지남), 점은 그 순간에 고정,
  `chainHit` 1이면 HIT 점, 0이면 유닛이 선 자리(`ex`/`ey`, 칸 높이 — [추정: 비행 적·이륙 오퍼레이터도 엔티티는 칸에 있고 그림만 뜸, 「이륙 높이」의
  ModifyGraphicHolderHeight]). 모드는 그 시전자가 첫 대상을 노린 공격의 것(`aimed`, 시전자·대상 쌍), 없으면 지금 모드. 패신저 S3 낙뢰도 같은
  `chainLine`(낙뢰마다 한 줄). 선은 0.5 s 남음(공식 클라에서 확인: 투사체가 멈출 때 `FinishMe` → 선 프리팹 `_delayToFinish` 0.5 s 뒤 사라짐, 아래 「이펙트 멈춤·끝 조건」); 패신저 S3의 `_finishMainEffectsBeforePlay` 1(다음
  낙뢰가 앞 선을 끝냄)은 안 옮김.
- 확인: `test/render/chain-attack-fx.test.js`(추출 데이터, 튕김 선·적/아군 시전 없음·연쇄 치료 — 옛 코드에서 실패 확인). Windows Chrome 디버그
  아레나(샌드백 3개, 일반 공격 9 s + S2 9 s, FxInstance 집계): 레이즈 `leizi_attack_01_trail` 3·`leizi_attack_02_line` 8·`_hit` 12, S2
  `leizi_skill_02_trail` 3·`_line` 8·`_hit` 12; 패신저 `pasngr_attack_trail` 3·`pasngr_attack_line` 8·`_hit` 12, S2 `pasngr_skill_02_trail` 6·
  `pasngr_attack_line` 14·`_hit` 21; 절차 빔 0, 오류 0. 2차(한 줄): 단위 `chain-attack-fx` 「setPath」(점 순서, Stretch u 0·⅓·1, Repeat u 0·1·2)·
  추출값, `kits_t1t2` 「1_03 惊蛰」·`kits_alt_t6` 「6_16 溯光星源 S1」(튕김의 시전자·첫 대상); 아레나(`FxInstance.setPath` 집계, 샌드백 3개): 레이즈 일반
  선 4개(전에는 8토막)·S2 4개 점 3개 높이 0, 패신저 S2 6개 점 3개 높이 0, 아스트젠 더 라이트체이서 S1 6개 점 4개(왕복) 높이 1.14(HIT 점), 패신저 S3
  낙뢰 16번에 18개 점 3개 높이 0, 오류 0. 파피루스는 아레나에 치료할 아군이 없어 못 봄. [화면 미확인: 실제 판에서 선 모양·높이·사라지는
  시간, 공식 녹화 대조; 아스트젠 더 라이트체이서 S1·파피루스 선]
- 치료 대상의 타격 이펙트는 아래 「치료 명중」(2026-10-16 3차).

### 치료 명중 — 치료 투사체가 아군에게 닿을 때 (2026-10-16, 이펙트 연결 전수)

- 원인: 메딕의 치료 투사체(赫默 `projectile_silent`, 莎草 `projectile_chr_papyrs` …)의 `_effectsWhenHit`는 모드 `hit[mode]`로 추출돼 있는데(메딕 13명
  전원), 시뮬은 치료에 'dmg'를 보내지 않고 'heal' `[아군, 양]`만 보내 렌더가 그 순간을 공격과 이을 길이 없었다 — 치료받는 아군에게 아무것도
  안 나왔다(연쇄 치료는 선만).
- 클라: 치료 투사체도 피해 투사체와 같은 `Projectile.OnHitTarget`으로 닿은 대상에게 `_effectsWhenHit`를 튼다(위 「연쇄 공격」).
- 고친 것: 시뮬 'heal'에 넷째 칸으로 치료한 유닛 id(`damage.js heal`, 없으면 null — 필드만 늘어 golden 그대로, docs/SIM.md). `fxgame.js`가
  오퍼레이터의 아군 대상 'atk'와 연쇄 치료 튕김('chainHeal')을 `healAtk`(아군 → 그 치료 공격)에 두고, 'heal'이 오면 같은 치료자의 2.5 s 안 기록이면
  그 모드의 명중을 튼다(`healHit` → 피해 명중과 같은 `attackHit`, 공격마다 한 번). 다른 유닛의 치료(재생·재능·장판)는 그 투사체의 명중이 아니다.
  치료가 0.5 미만이면 시뮬이 'heal'을 안 보내므로 이펙트도 없다 [추정: 공식은 닿으면 양과 관계없이 틀 것 — 메딕은 다친 아군만 노려 드묾].
- 확인: 단위 `test/render/heal-hit-fx.test.js`(`createFxLayer` `trace`로 트는 이름: 첫 대상·튕긴 대상, 다른 치료자·공격 없는 치료는 없음),
  `test/sim/op-shot.test.js` 실제 판 경로 'heal'의 치료자. Windows Chrome 디버그 아레나(관리자 노트의 확인 스크립트, FxInstance 첫 update로 프리팹 수, 오류 0): 莎草(다친 아군 옵션 — 자기 치료) `papyrs_hit_01` 4.
  赫默의 명중 프리팹 `myrrh_attack_01_hit`은 末药 번들(`myrrh.ab`)에 있어 안 나왔다 → 2026-10-21 그 하나만 赫默 묶음으로 추출
  (`fx_extract.py --bundle silent --pack battle/prefabs/effects/myrrh.ab --prefab myrrh_attack_01_hit`, EN 클라; `index.json` `silent`에 더해짐) —
  이벤트 기록 골든에 `char_108_silent attackHit myrrh_attack_01_hit → ally`가 생김(3판). 묶음 전체를 다시 뽑는 도구는 이 프리팹을 `silent.ab`에서
  못 찾으니 같은 `--pack`으로. [화면 미확인: 실제 판의 다른 아군, 공식 녹화]

### 공용 프리팹 사본 빠짐, 새 시즌 속박·보호막, 클립의 시작 크기 (2026-11-07, 공식 클라에서 확인)

- 공용 프리팹: 아래 절대로 렌더는 자기 묶음에서만 이름을 찾는데, `add_operator.py`가 자기 묶음만 뽑아 `modes.json`이 부르는 `common_*`이 18개 묶음에서 아무 말 없이 안 나왔다. 스킬 발동 `common_ignite_attack`·`_defense`, 코스트 `common_charge_cost_start_01`(구슬 `common_charge_cost_01`과 함께)·`common_charge_cost_02`, 콘트레일 `common_idle_ground`·`common_land_ground`, 리프레사 `common_char_birth_01_delay_02`, 사일런스 드론 치료 범위 `common_heal_range_01`(주인 묶음 `silent`)이다. 이제 도구의 `common` 단계가 뽑고 `test/render/fx-common-in-bundle.test.js`가 지킨다. `common_empty`는 그릴 것이 없어 뺀다.
- 일부러 뺀 것: 지마 더 레이징 타이드 S3 `common_unmovable_01`. 행(`headb2_s_3[unmovable]`)의 수명은 `unmovable`초(1~1.5)인데 스킬 `buff` 목록은 스킬 내내 들고, 프리팹이 반복이라 그대로 넣으면 공식보다 길게 나온다.
- 속박: 에단 재능 `ethan_t_1` → `ethan_attack_01_buff`, 프로스트리프 S2 `frostl_s_2[frozen]` → `frostl_skill_02_buff_02`(`fxstatus.js SOURCE_FX.bind`).
- 바르카리스 보호막: `varkis_s2[effect]`가 `dynamic` > 0일 때 `varkis_s2[effect_holder]`(`varkis_skill_02_shield_1`)를 만들고 0이면 끝낸다. 보호막이 있는 동안과 같아 시뮬 버프 `varkis_s2[shield_core]`에 걸었다(`KEY_FX`).
- 프로스트리프 뒷모델: 저지 공격 능력의 `_upAnimKey` `Combat_Up`을 역할 `combat.up`으로 읽는다(`anim-keys.mjs`). 이 값을 가진 저지 공격은 프로스트리프뿐이다.
- 콘트레일: 이륙·착륙 프리팹 4개의 클립이 `InitialModule.startSize.scalar`·`startSizeY.scalar`를 움직인다(`ANIMATED_VALUES`·`PS_ANIM`). 스킬 버프 2개의 `StableFollowMountPoint`는 `FollowMountPoint`를 상속하고 자기 메서드가 없어 같게 읽는다(`mount`).
- 확인: 아레나 2배속, 공식 화면과 대조 안 함. 강제한 저지에서 `Combat_Up` 재생, 폰사이러스 S2는 첫째·둘째 시전 모두 `common_charge_cost_start_01`. 보호막이 사라질 때 이펙트가 끝나는지는 화면으로 안 봤다.

### 다른 번들의 바인딩 프리팹 — 자기 묶음에 `--pack`으로 (2026-10-21)

- 원인: 렌더는 오퍼레이터의 바인딩 이름(`modes.json`의 cast·hit·trail·attach·skills)을 **자기 묶음**(`index.json bundles[codename]`)에서만 찾는다
  (`fxgame.js bundleOf` → `b.prefabs.includes`). 클라가 다른 번들의 프리팹을 바인딩한 이름은 어디에도 추출되지 않아 아무것도 안 나왔다 — 赫默
  명중(위)과 같은 꼴이 45개 묶음 66개(번들 이름 목록을 두 클라에서 읽어 모두 찾음, EN·CN 같은 번들):
  - 전용 번들이 없는 둘: 能天使 `angle_*` 7개(`angle.ab` — 번들 이름이 오타 그대로), 盟约·辅助干员 `csuppo_attack_01_hit`·`_trail`(`csuppo.ab`) —
    새 묶음 `angel`·`pithst`가 생겨 둘 다 절차 이펙트 대신 공식 이펙트(`ownsSkill` 참: 금색 빛기둥 없음).
  - 다른 오퍼레이터 번들: 安洁莉娜 `Disarmed` 모드 `glassb_attack_01_start`·`_hit`(`glassb.ab`), 凯尔希·思衡托 모드 2 `kalts_attack_01_hit`·`_trail`
    (`kalts.ab`)·모드 4 시전 `folnic_skill_02_start`(`folnic.ab`).
  - `common.ab`: 스킬 발동 버프 `common_ignite_attack`·`_defense`·`_support`(낮은 티어 S1 등 36명 — 그 스킬은 지금까지 발동 표시가 없었다),
    일반 타격 `common_hit_01`(4명), 치료 시전·명중 `common_heal_start_01`·`common_heal_hit_01`(白面鸮·调香师·波登可), 충전 시전
    `common_charge_cost_start_01`(德克萨斯 S1 등 5명), 安洁莉娜 `Disarmed` 꼬리 `common_magic_trail_01`, 蒂比 이륙 `common_idle_ground`·`common_land_ground`.
    공용 프리팹이 묶음마다 사본으로 들어간다(파일은 작고 텍스처는 공유) — 렌더의 이름 찾기를 바꾸지 않으려고.
- 고친 것: `fx_extract.py --bundle <자기> --pack <번들> --prefab …`로 그 이름들만 자기 묶음에 추출(EN 클라, 출처는 색인 `sources`에 저절로;
  묶음 전체 재추출 `reextract_sources.py`도 그대로 따라감). 코드 변경 없음. 이벤트 기록 골든에 그 줄들이 더해짐 —
  白面鸮의 공격 시전은 이름 매핑의 `plosis_attack_01_start` 대신 바인딩된 `common_heal_start_01`.
- 이름 규칙은 가져온 프리팹을 안 고른다 (2026-10-21, 관리자 확인 「낮은 티어 오퍼레이터의 불꽃 버프가 스킬 없이 붙어 있음」): 가져온 이름도 이름
  규칙(`fxmap.js effectsFor`)에는 자기 묶음 이름처럼 보여, `_attack` 규칙이 스킬 발동 버프 `common_ignite_attack`을 일반 공격 시전으로 골랐다 —
  바인딩된 공격 시전이 없는 오퍼레이터(艾丝黛尔·地灵 등)가 공격마다 틂. 같은 길로 凯尔希·思衡托의 명중 바인딩이 빈 모드 공격에 모드 2의
  `kalts_attack_01_hit`이 나왔다. → `fxgame.js packedIn`: 색인 `sources`에 `pack`이 있는 이름은 `play()`의 이름 규칙에서 뺀다(`emitted`와 같은 자리);
  바인딩이 그 이름을 넘기면 그대로 튼다. 스킬 발동(`activationEffects`)의 이름 규칙은 그대로 [추정: 가져온 이름 중 `_skill_0N`이 든 것은
  `folnic_skill_02_start`뿐이고 그것은 모드 시전이라 이미 빠짐]. 확인: 이펙트 골든 5줄만 빠짐(艾丝黛尔 attackStart 4판, 凯尔希·思衡托 명중 1줄),
  디버그 아레나에서 艾丝黛尔 S1·S2·地灵 S2를 SP 없이 12초 — `common_ignite_attack` 0회, SP를 채운 S1은 발동 버프로 1회.
- 넣지 않은 것: `buff_*`(공용 `buff` 묶음 — 상태 이상 층 `fxstatus.js`가 모든 유닛에 그리므로 자기 묶음에 넣으면 두 번), `common_empty`(빈 프리팹),
  塞雷娅 S3 모드 명중 `common_heal_hit_01` — 클라 S3 모드의 공격은 **아군**을 고른다(charpack `Modes/S3/Body/Attack/Trigger._targetSide` 1:
  치료 펄스가 그 모드의 공격)인데 시뮬은 S3 중에도 적을 쳐서, 넣으면 적 위에 치료 십자가 뜬다. 2026-11-03부터 시뮬은 S3 중 적을 치지 않고(rules/sim.md
  「오퍼레이터 공격 형태」), 2026-11-04 넣음: 펄스는 공격 사건이 아니라 키트의 'heal'이라 `fxgame.js healHit`이 공격 기록 없는 치료를 `PULSE_HEAL`
  (스킬 모드의 공격이 키트 치료 펄스인 스킬: 塞雷娅 S3)로 보고, 그 스킬이 켜져 있으면 모드 명중을 치료받은 아군에 튼다(바인딩이 추출돼 있을 때만 —
  이름 규칙 대역은 안 씀). 확인: `heal-hit-fx.test.js`. [화면 미확인]
- 추출 보고에 새로 나온 것: `RandomEmitter`(`common_charge_cost_start_01`이 0.1 s 뒤 `common_charge_cost_01` 3개를 상자 안 무작위 자리에 틂 —
  아래 「RandomEmitter · FlyToPredefinedLocation」에서 구현), 셰이더 `Torappu/Particles-L2D/AlphaBlend`(盟约·辅助干员 명중: 선언 속성·태그·블렌드가 `Particles/AlphaBlend`와 같음 —
  확인 목록에 넣음), 클립 `rateOverTime.minScalar`(todo).
- 확인: Windows Chrome 디버그 아레나(SP 채우기, 오류 0)에서 能天使 일반 공격 시전·명중·S1 꼬리·S2 버프, 盟约·辅助干员 명중·꼬리·발동 버프,
  艾丝黛尔·安洁莉娜 S1 `common_ignite_attack`, 德克萨斯 S1 충전 시전, 白面鸮 치료 시전·명중·발동 버프, 雷蛇 명중·발동 버프, 蒂比 S1 `common_idle_ground`가
  틀어짐. 能天使 S1의 `angle_skill_01_start`(castLoop)·`angle_attack_02_hit`(target)은 안 나왔다 — (2026-10-21 고침) 클라 `skchr_angel_1`은
  `projectile_angel`을 쏘는 능력과 같은 GameObject의 UberEffectEmitter가 `_hitEffects`·`_castEffects`를 가져, `char_modes.py`가 쏘는 능력 자신의
  hit만 모으던 `shotHit`이 비었다 → 같은 GameObject 컴포넌트의 hit을 더함(바뀐 건 能天使 S1 `shotHit` 하나). 시전은 `fxmap.js activationEffects`가
  모든 모드의 공격 시전 이름을 빼서 S2·S3 모드 시전과 같은 이름이 빠졌다 → 모드를 바꾸지 않는 스킬(−1)은 기본 모드(0)의 이름만 뺌(歌蕾蒂娅 S1
  castLoop `glady_skill_01_buff`도 S2 모드 시전과 같은 이름이라 같이 나오게 됨). [화면 미확인: 安洁莉娜 `Disarmed`(아레나에서
  못 일으킴), 凯尔希·思衡托 모드 2·4, 공식 녹화]
- 바인딩 이름만 뽑으면 그 프리팹이 부르는 프리팹이 빠진다 (2026-11-16): 엑시아(`char_103_angel`) 묶음은 `--prefab`으로 바인딩 이름만 받아 `angle.ab`의
  기본 스킨 13개 중 8개만 있었다. S2 버프 `angle_skill_02_buff`의 OnPlayEmitter(`onPlay`)가 부르는 `angle_skill_02_buff_start`(날개 펼침)·`_buff_02`와
  SwitchableBackEffect(`back`)의 `_buff_back`, S3 버프 `angle_skill_03_buff`의 `_buff_02`(머리 위 후광)·`_buff_back`이 없어 렌더가 이름을 못 찾고
  넘어갔다(`modes.json` 바인딩은 클라에서 읽으므로 그대로 맞았다). 번들 전체를 다시 뽑아 이었다(기존 8개는 바이트까지 같음). 이벤트 기록 골든은 더해지기만
  함(엑시아 S3 `angle_skill_03_buff_02` 10줄, S2 `_buff_02`·`_buff_start` 2줄). 확인: 디버그 아레나 2배속, 정예 S2·S3 × 오른쪽·위쪽 방향 —
  버프 목록에 `_02`·`_start`(S2)와 위쪽에서 `_back`이 켜지고 후광·날개가 그려짐, 콘솔 오류 0. 같은 꼴은 다른 묶음에 없다(추출본 전체에서 프리팹이 부르는
  이름 중 같은 묶음에 없는 것은 `common_empty` 7개·`buff_stun` 1개 — 위 「넣지 않은 것」). [화면 미확인: 공식 화면과 나란히]
  재발 방지: 원인 제거 — `fx_extract.py run()`이 `--prefab`·`--match`로 고른 프리팹이 부르는 같은 번들의 프리팹(`prefab_links`: `onPlay`·`onFinish`·`back`·
  `swFace`·`three`·`rgroup`·`equipFx`, `set_emitted`와 같은 목록)을 따라 뽑는다(「… (created by …)」로 알림). 이름 둘만 주고 다시 돌려 5개를 따라
  뽑는 것과 결과가 전체 추출과 바이트까지 같음을 봄.

### RandomEmitter · FlyToPredefinedLocation (2026-10-21, 공식 클라에서 확인)

- 원인: `common.ab`의 충전 시전 `common_charge_cost_start_01`(德克萨斯 S2 등, 묶음 5개: texas·svash2·mlyss·flamtl·vigil)은
  본체만 그렸다. 클라는 그 루트의 `RandomEmitter`가 구슬 `common_charge_cost_01` 3개를 더 틀고, 구슬은 `FlyToPredefinedLocation`으로 DP 칸까지
  날아가 사라진다.
- 클라: `RandomEmitter._DoEmit`이 `_preDelay`(0.1 s, WaitForSeconds = 게임 시간)를 기다린 뒤 `_count`(3)번, 상자
  `_randomRangeFrom`(−0.5, −0.5, −0.5)–`_randomRangeTo`(0.5, 0.5, −1)의 무작위 점(`RandomUtil.RandomVector3`)을 그 GameObject의
  `Transform.TransformPoint`로 월드에 옮겨 `BattleController.CreateEffectAtWorldPos`로 `_effect`를 만든다(`_delayPerEffect` 0 간격). 구슬의
  `FlyToPredefinedLocation.OnPlay`는 `GetPredefinedLocationPosition(_location)` — UI 요소의 화면 점을 맵 높이로 내린 월드 점
  (`UIController.GetPredefinedLocationByUI` → `ScreenPointToWorldPositionAtMapHeight`) — 으로 `DOMove(_duration 0.5)`·`SetEase(_easeType
  5 = InQuad)`·`SetUpdate(_isIndependentUpdate 1: 배속 무관)`·`OnComplete → Effect.FinishMe`. 卫戍协议의 HUD 플러그인
  (`AutoChessUIPlugin.HookPredefinedUILocation`)은 `AUTOCHESS_BOUND_BAR`(8)만 답하므로 `COST`(0)는 기본 전투 UI의 코스트 칸 = 우리
  DP 표시(rules/ui.md 「전투 HUD」). 이펙트의 진영이 보는 쪽과 다르면(`_ignorePlayerSide` 0) 날지 않는다.
- 고친 것: `fx_extract.py random_emitter`가 노드에 `emit` {effect, count, pre, per, from, to}, `fly_location`이 루트에 `fly` {loc, dur, ease,
  real}을 쓰고(필드 이름으로만), 묶음 5개의 두 프리팹을 `--pack`으로 다시 뽑음. `FxInstance.emitters`가 `emit` 노드를 모으고 `fxgame.js
  stepEmitters`가 그 노드 시간(이펙트 시간 ÷ 속도 = 게임 시간)이 `pre + i·per`에 이르면 상자 점을 노드 행렬로 옮겨 같은 묶음의 구슬을 그 자리에
  둔다(`emitCopy`, 주인을 따라가지 않음); `fly`가 있으면 `startFly`가 `.dpbox` 가운데의 화면 점을 땅(z 0)으로 내린 점까지 실제 시간으로
  InQuad 이동, 끝나면 멈춤. [추정: 상자 점은 축마다 균등, 날아갈 자리는 `.dpbox`의 가운데, 보고 있는 판은 보는 사람 쪽 — 다른 사람 판을 볼 때도
  날림] 클라 스크립트 둘은 `fx_coverage.py SCRIPTS_READ`로 옮김(`RandomEmitter`의 todo 삭제). `common_charge_cost_01_white`(MAX_COST로 남)와
  `common_V050_hint_2`는 우리 묶음에 없음.
- 재질에 저장 안 된 셰이더 속성을 움직이는 클립 트랙(같은 날, 추출 누락 보고의 「쉬운 것」): `material_prop`이 재질에서 못 찾으면 그 렌더러
  셰이더가 선언한 속성(`declared_props`, 텍스처는 `_ST`)에서 찾는다 — Unity는 재질에 없어도 렌더러의 속성 블록으로 값을 넣고 셰이더는 같게
  읽는다. 함께 `skin`(SkinnedMeshRenderer) 노드의 재질도 찾게 함(플레이어 `meshMats`는 이미 둘 다 묶음). 다시 뽑은 7개(lisa S3 buff_02
  `_AddTex_ST`, mizuki S3 start `_DissolveTex_ST`·S2 buff_02 `_MainTex_ST`, hsguma S3 buff, skadi S3 buff, skadi2 S3 buff_03·`_XZ`): 바뀐 것은 트랙의
  `prop`뿐. 남은 둘(mostma `fangkuai`, nearl2 `add2`)은 MeshFilter가 비어 클라도 아무것도 안 그리는 노드 — 보고는 「material property on a node
  with nothing drawn」(none).
- 확인: `test/render/random-emitter-fx.test.js`(추출물·`FxInstance.emitters`·`stepEmitters` 시점·`stepFly`). Windows Chrome 디버그 아레나
  (텍사스 S2, 오른쪽 아래에 대역 `.dpbox`를 넣음): 시전 1·구슬 3, 구슬이 꼬리를 끌며 그 상자 쪽으로 날아가 약 0.5 s 안에 사라짐, 오류 0. 대역이
  없는 아레나에서는 제자리에서 0.5 s 뒤 끝남. 水月 S2·S3, 铃兰 S3, 斯卡蒂 S3 재생 오류 0. [화면 미확인: 실제 판의 DP 칸으로 나는 모양, 공식 녹화]

### OnPlayEmitter · OnFinishEmitter (2026-10-21, 공식 클라에서 확인)

- 원인: 이펙트가 시작·끝날 때 다른 프리팹을 트는 두 클라 스크립트를 안 읽어(추출 누락 기준선의 todo: 운영자 49개·적 6개, 모두 루트), child
  프리팹이 아예 안 나오거나(파투스 S3 `fartth_skill_03_buff_02` → 바닥 사본 `_XZ`, 스카디 더 커럽팅 하트 S3 `_XZ`, 범위 원의 `_end` 사본 —
  비르투오사·시빌라이트 에테르나·클레멘티아·틴맨 S1·S2·라플란드 더 데카덴차 S2 …), `_buff` 이름 규칙이 스킬 시작 때 같이 틀었다(글래디아 S2 `buff_02_front`,
  수르트 S3 `buff_02`, 望 S3 `buff_02`·`range`, 와파린 S2 `buff_end`가 스킬 내내, 글래디아 S3 `buff_02`는 대상 버프 `glady_skill_03_buff`의
  child인데 그녀에게).
- 클라: `OnPlayEmitter._OnPlayInternal`은 `_instant`면 바로, 아니면(GameObject가 켜져 있을 때) `_preDelay` 뒤
  (`<_DoEmitWithPreDelay>d__16`) `_DoEmit`: `_effects` 하나씩 `BattleController.CreateEffect` — `_useSourceEffectPos`면 그
  노드 자리, 주인(`Behaviour.owner`, 이펙트가 만들어진 유닛)이 없으면 그 transform의 부모, 있으면 주인 위(`_useFaceVector`면 주인 faceVector로; 아니면
  방향 없는 오버로드가 대상에게 방향을 물어 같은 오버로드로 넘김). `_clearWhenFinish`면 만든 것을 들고 있다가 `OnFinish`에서
  끝낸다. `OnFinishEmitter.OnFinish`: 주인이 있으면 `_useEffectPosition`일 때 이펙트 위치의 맵 좌표에(`CreateEffectsAtMapPos`), 아니면
  주인 위에(`_useFaceVector`면 faceVector로) `_effects`를 만들고, 주인이 없으면 부모 transform에.
- 고친 것: `fx_extract.py on_emitters`가 노드에 `onPlay` {effects, pre(`_instant`면 0), face, clear, srcPos}·`onFinish` {effects, face, effPos}를
  필드 이름으로 쓰고, `set_emitted`가 묶음마다 다른 프리팹이 트는 이름을 `index.json`/`enemy-index.json`의 `emitted`에 적는다(추출 때마다, 또는
  `--emitted-only`; SwitchableBackEffect의 뒷면 사본 `back`도 — 이름 규칙이 앞면 옆에 따로 틀던 파투스 S3 `fartth_skill_03_buff_02_B`, 블레미샤인
  S1·로즈몬티스 S1·아르케토 S1 시작 `_B`, 위셔델 S3 `buff_02_B`; 뒷면 전환(「SwitchableBackEffect」)이 방향 따라 트는 것은 그대로). 53개 다시 뽑음(전후 비교: 바뀐 키는 `onPlay`/`onFinish`뿐), 빠져 있던 적 child 6개(`enemy_sfji_buff_end_01~04`·
  `enemy_syufo_C1_buff_02`·`enemy_vtsk_birth_02`) 추출. `FxInstance.onEmit`이 그 노드를 모으고 `fxgame.js stepOnEmit`이 이펙트가 기다림을
  끝내고 `pre`(게임 초)에 이르면 같은 묶음에서 child를 이펙트가 붙은 유닛 위에(그 유닛이 없으면 이펙트 자리) 그 프리팹의 `_spawnLocation`대로
  틀고(`onEmitPlay` → `spawn`, 주인 방향), 이펙트가 끝날 때(`stopping`/`done`) `clear` child를 멈추고 `onFinish` 목록을 튼다(`effPos`면 이펙트
  자리). 이름 규칙(`play()`의 `effectsFor`, `activation`의 skillBuff·skillStart)은 `emitted` 이름을 건너뛴다 — 클라 바인딩(modes.json)이 직접 부르는
  이름은 그대로. 예외 손 연결 둘: 안젤리나 더 멜로우 위시 S2 착지의 `fly_end_02`는 `fly_trail_rightAndLeft_01`이 끝날 때 트므로 활강 복귀 목록에서
  뺌, 머드락 S3 `buff_02`(KIT_OWNED)는 이제 `mudrok_skill_03_buff`가 튼다. [추정: 방향 없는 오버로드도 주인 방향; 주인이 없는 이펙트는 이펙트
  자리 — 클라의 「부모 transform」]
- 안 한 것: (글래디아 S3 대상 버프 `glady_skill_03_buff`는 같은 날 「키트 이벤트의 공식 이펙트」에서 넣음.)
  `RandomFinishEmitter`는 지금 추출물에 없다. `OnPlayEmitterIf`는 2026-11-16 아래 「안 트던 공식 이펙트 — 하루카 거품·쏜즈 중독·지마 더 레이징 타이드 재능 2·동결 OnPlayEmitterIf」.
- 확인: `test/render/on-emitter-fx.test.js`(추출물·`emitted`·`stepOnEmit` 시점·지우기·이름 규칙 제외), 이벤트 골든(child·뒷면 사본이 이름 규칙
  줄에서 빠짐 — 불러온 뒤 트는 child 자체는 그날 뒤 `dryFollow`부터 `spawn:emit` 줄로 보임: 아래 「이벤트 기록 골든」), 추출 JSON 골든 갱신. Windows Chrome 디버그 아레나: 수르트 S3 buff → `_02`·`_03`·`_04`,
  파투스 S3 `buff_02` → `_XZ`(`_B`·`_B_XZ` 없음), 글래디아 S2 `buff` → `_02_front`·`_02_back`·`_03`, 스펙터 S2 `buff_02`, 비르투오사 S3·엔텔레키아 S3의
  `_end`가 끝날 때 나옴, 틴맨 S1·S2 범위 원 → `_end`(이펙트 자리), 페이지 오류 0 — 틴맨 S1은 디버그 아레나가 숨은 1티어 항목(`chess_char_1_16`, S1
  키트 없음·선택 불가)을 골라 범위가 안 나왔었다: `debug.js`가 보이는 항목을 고르게 함(레코드키퍼도 4_15 → 5_23). [화면 미확인: 실제 판, 공식 녹화와 모양 대조]

### 이펙트 멈춤·끝 조건 — PauseEffectIf 등 (2026-10-21, 공식 클라에서 확인)

- 원인: 이펙트를 스스로 멈추거나 끝내는 클라 스크립트 여섯과 EmptyEffect 루트를 안 읽어(추출 누락 기준선 todo: 운영자 85개·적 12개), 클라가
  숨기는 동안에도 늘 보였다 — 비르투오사 S3 장판 중에도 재능 `cello_buff_01`, 머드락 층 이펙트 셋이 겹쳐서, 한기(`buff_cold`)가 빙결 중에도,
  혼 S2·S3 버프가 기절 중에도.
- 클라: 멈춤은 이펙트 전체 — `Effect.Behaviour.set_isPaused` → `Effect.set_isPaused` → `ParticleEffect.OnPausedUpdated`가
  파티클 GameObject를 끄고 `Pause`, 풀리면 켜고 `Play`(이어서). `Effect.get_isPaused` = 자기 플래그 ∨ 남이 건 멈춤 ∨ 동작별 멈춤 목록.
  - PauseEffectIf(`GetCheckResult`, `Update` 매 프레임, `_checkOnPlay`면 틀 때도): 주인의 조건들을 순서대로 OR(`_requireAllConditions`면
    AND — `_CombinePauseFlag`)로 합쳐 하나라도 검사했으면 멈춤을 그 값으로(`_CheckPause`). 조건: 이상 상태 플래그(목록 포함)·그
    플래그 면역·콤보(SLEEPING/SHELTERING, `CHECK_YES`/`CHECK_NO` — `_CheckPauseIfFlag`)·모드 번호·사라짐·버프 보유·플래그 없음·뒤 보기·
    오른쪽 보기·상태 번호·공유 블랙보드. `_disableMeshRendererWhenPause`는 `Init`이 `GetComponentsInParent<MeshRenderer>`로 모은 것만.
  - PauseAnotherEffect: 틀 때(`_preDelay` 뒤 — `OnPlay`·`Update`) 주인의 버프 이펙트 중 `_effect` 이름(`Entity.GetBuffEffect`)을
    `SetPausedByOthers`로 멈추고(`_OnPause`) 끝날 때 푼다(`OnFinish`); `_checkUpdate`면 매 프레임 다시 잡고, 자기가 멈춰 있으면 돌려줌.
  - PauseEffectWithAnimation(`_CheckPause`): 주인의 현재 애니메이션이 `_validAnimation`에 없거나 `_invalidAnimation`에 있으면
    `_delayToPause` ÷ 재생 속도 뒤 멈춤, `_finishIfPause`면 그때 끝냄(`_DoPause`); 아니면 `_noPauseWhenValid`일 때 `_delayToRestore` 뒤 풂.
  - PauseEffectIfNotIdle(`Update`): 주인이 Idle 상태가 아니면(`Character.isInIdletState`) 멈춤, `_needCheckFaceSwitch`면 뒤/앞 볼 때도.
  - PauseEffectIfSpineEvent: 주인 모델의 Spine 이벤트 OnDeactivateEffect / OnActivateEffect(`Entity.Event` 38 / 37 → `_OnPauseEffect` /
    `_OnPlayEffect`)로 멈춤/풂(`_invertSpineEventMapping`이면 반대), `onlyCheckedAnimations` 밖의 클립이면 풂(`Update`).
  - FinishEffectIf(`Update`): 주인이 없어지면 / 주인이 더미가 아니면 / 자기 GameObject의 Animator가 현재 상태 클립을 한 번 다 틀면(루프 아님)
    끝냄. EmptyEffect는 `_delayToFinish`가 재활용 지연(`get_delayToRecycle`).
- 고친 것: `fx_extract.py pause_scripts`가 노드에 `pauseIf` {when: [조건…], all, onPlay, meshOff}(조건 이름은 클라 열거형 그대로, EN 클라 범위
  밖 값 — CN 안젤리나 더 멜로우 위시 `aglna2_levitate_01_emit`의 46 — 은 숫자)·`pauseOther` [{effect, pre, update}](머드락 `mudrok_buff_01_start`은
  둘)·`pauseAnim`·`pauseIdle`·`pauseSpine`·`finishIf`를 필드 이름으로 쓰고, `delay_to_finish`가 EmptyEffect 루트의 `_delayToFinish`도 `finish`로
  (선 이펙트들 0.5 — 렌더 `CHAIN_LINE_S` 0.5와 같음). 대상 96개만 다시 뽑음(전후 비교: 바뀐 키는 새 키뿐). `FxInstance.pausers`가
  모으고 `fxgame.js stepPauses`가 프레임마다(이펙트 갱신 전) 주인 뷰로 판정해 멈춘 이펙트는 안 그리고 안 돌린다(`paused`; 뒷면 전환·드론과 같은
  숨김 길). 판정은 `render/fx/pause.js`: 플래그 = 뷰의 `UF`(기절·빙결·한기·은신 — 迷彩는 따로)와 상태 키(침묵·공포·무장 해제·战栗·부유), 수면 콤보 =
  `UF.SLEEP`, 뒤 보기 = 뒷면 모델(뒷면 전환과 같은 `facesBack`), Idle = 시뮬 동작 `ANIM.IDLE` [추정], 애니메이션 = Spine 트랙 0의 클립 이름. Spine
  이벤트는 `units.js`의 클립 이벤트(`app.js ctx.spineEvent`)를 `fxGame.spineEvent`로도 넘김. 다른 이펙트 멈춤은 같은 주인(`owner`)의 같은 이름 항목.
  한계: 렌더가 모르는 조건(면역·`SKILL_BUFFS` 밖의 클라 버프 키·모드 번호·블랙보드·SHELTERING·`SP_MODIFY_STOPPED` 등)은 검사 안 한 것으로 — 그 조건만 가진
  모스티마 S2·시빌라이트 에테르나 S2 묶기·무장 해제 표시 등은 그대로 늘 보임.
  면역은 2026-10-27부터 적 주인의 기록으로 답함(아래 「붙는 지점 크기·멈춤·끝 시간」).
- CN에만 있는 `FreezeEffectIfOwnerControlled`(2026-12-03, 필드 `_freezeWhenStunned`·`_freezeWhenFrozen`·`_warmUpTime`; 이름은 CN
  MonoScript 번들에서): 모피어스(`char_4152_morphs`) 소환물 칼튼(`token_10073_morphs_ghost`)의 상시 이펙트 `token_10073_morphs_ghost_01`
  (`morphs_ghost_t_1[guard]` `overrideEffectKey`)과 어디서도 안 불리는 `_02`·`_03`에 붙어 있다(셋 다 둘 다 켬·0.2 s). 칼튼은 저지하므로 저지한
  유닛을 기절시키는 적(분쇄돌격병 `enemy_1045_hammer`·선원 `enemy_1160_hvyslr` 등, 매 n번째 공격)에게 기절하고, 아군에 한기를 거는 적(빙폭
  원석충 `enemy_1067_snslime`의 죽음 폭발)으로 빙결도 될 수 있다 → 읽는다.
  `fx_extract.py pause_scripts`가 노드에 `freezeIf` {stun, frozen, warm}를 쓰고 `fxgame.js stepPauses`가 주인 뷰의 기절(`UF.STUNNED`)·
  빙결(`UF.FROZEN`) 동안, 이펙트가 `warm` 초를 튼 뒤라면 `frozen` — 그리고 그대로 그리되 시계를 세운다(입자가 그 자리에 멈춤; 멈춤 `paused`와
  달리 숨기지 않음). [추정·CN: 클래스 이름·필드로 — 그 동작은 EN 클라에 없는 클래스라 확인 못 함. 「Freeze」를 멈춤(숨김, `Pause…`)과 다른 말로 쓴 것으로 보아 보이는
  채 멈춤, `_warmUpTime`은 튼 지 그만큼 지나기 전에는 안 멈춤으로 읽음] 재발 방지: `test/render/fx-pause.test.js` 「FreezeEffectIfOwnerControlled」.
- 화면에서 바뀌는 것: 비르투오사 S3 장판 동안 재능 `cello_buff_01` 숨김, 머드락 층 이펙트가 한 겹(가장 높은 층만), 민트 S2 시작 0.2 s 뒤 범위가
  시작 이펙트가 끝날 때까지 숨음, 퍼퓨머 S2·아스카론·시·스와이어 디 엘리건트 위트의 같은 꼴(소스 이펙트가 틀릴 때), 한기는 빙결 중,
  혼 S2·S3 버프는 기절 중, 은신 버프(이네스 S2·은신 표시)는 은신이 깨지면, 수면 표시는 깨면 숨음, 안젤리나 더 멜로우 위시 S2 무기 이펙트는
  `Skill_2_Takeoff_End` 클립 0.3 s 뒤 멈추고 활공 꼬리는 그 클립에 끝남, 실버애쉬 더 레인프로스트 S3 무기 버프는 `Skill_3_Combat`의
  OnDeactivateEffect~OnActivateEffect 사이 숨음, 쏜즈 더 로드스타 무기 버프 `_05`·비질 늑대 `sub_start`는 Idle이 아닐 때 숨음.
  - 실버애쉬 더 레인프로스트 S3 무기 버프의 깜빡임(2026-10-23, 아레나 확인 문제 14번 — 사용자 「공식은 안 깜빡이는 것 같다」): 모델의 이벤트 시각은
    앞 `Skill_3_Combat`(1.2 s) 0.233 OnActivateEffect·0.233 OnDeactivateEffect(이 순서)·0.5 OnAttack·0.533 OnActivateEffect, 뒤는 0 OnDeactivateEffect·
    1.2 OnActivateEffect(돌 때마다 이어 붙어 휘두르는 내내 숨음), 이벤트 값 없음. 멈춤은 파티클 GameObject를 끄는 숨김이고 풀면 이어서 틂(공식 클라에서
    확인, 위 「클라」). 렌더도 한 프레임의 이벤트를 순서대로 받아 마지막 것이 이김 → 앞 모델은 공격마다 타격 앞뒤 0.3 s 숨음 = 클라 데이터 그대로라
    코드 안 바꿈. [화면 미확인: 공식 게임에서 S3 공격 중 무기 빛이 타격 순간 잠깐 꺼지나 — 안 꺼지면 이 스크립트가 아닌 다른 길(이벤트 전달·순서)을 다시 봄]
- 확인: `test/render/fx-pause.test.js`(추출 키·판정·`stepPauses`의 멈춤/재개·다른 이펙트·지연·끝냄·Spine 이벤트·끝 조건), 추출 JSON 골든 3개 갱신
  (새 키뿐), 이벤트 기록 골든 그대로(멈춤은 「트는」 줄이 아님). Windows Chrome 디버그 아레나(`stats().fxGame.paused`): 비르투오사 S3 `cello_buff_01`
  멈춤, 머드락 층 03 → 02(03 멈춤) → 01(02·03 멈춤), 민트 S2 범위 0.2 s 뒤 멈춤·시작 이펙트 끝에 풀림, 혼 S2(기절 없음) 그대로, 페이지 오류 0.
  [화면 미확인: 실제 판 — 상태 이상(빙결·기절·수면)이 걸린 경우, 공식 녹화와 대조]

### 붙는 지점 크기·멈춤·끝 시간 — FollowMountPoint·`_maxLifetime`·면역 조건 (2026-10-27, 이펙트 묶음 W2c, 공식 클라에서 확인)

- 공식(`FollowMountPoint._FollowMountPoint`, `OnPlay`와 매 `LateUpdate` — 다른 행동의 `Update` 뒤라 멈춤을 마지막에 씀): 지점이 유효하면 위치·회전(`_keepOriginRotation`
  거짓)·크기 부호(`_followScaleSign`)를 따르고, `_followScale`이면 지점 Transform의 localScale을 **그대로** 자기 localScale로 — 부호까지. 그다음 유효 여부와
  상관없이 `_pauseWhenMountPointInvalid`면 멈춤 = 무효(그리고 `_followScale`·`_pauseWhenFollowScaleNearlyZero`면 크기 < 0.02), `_onlyPauseWhenMountPointInvalid`면
  무효일 때 멈춤만 하고 **풀지는 않는다**. 둘 다 `_useBehaviourPause`면 자기 몫의 멈춤(`SetBehaviourPause`), 아니면 이펙트가 함께 쓰는 깃발(`set_isPaused`).
- 지점의 크기: 지점은 대개 spine-unity `BoneFollower`이고 `DoLateUpdate`가 매 프레임 localScale = `followLocalScale`이면 (뼈 scaleX, scaleY)(`useAppliedLocalScale`이면
  뼈 월드 크기), 아니면 (1, 1), `followSkeletonFlip`이면 y에 스켈레톤 뒤집기 부호. 운영자 지점 310개·적 234개가 뼈 크기를 따르고, 뒤집기를 안 따르는 지점은
  6개(아코르트·이네스·르무엔 — 크기 따르는 이펙트에 안 쓰임).
- 끝 시간(`ParticleEffect._maxLifetime`): `OnEnable`이 시작하는 `_CheckIfAlive`가 `_maxLifetime` ≥ 0이면 그 초를 **실시간**(`WaitForSecondsRealtime`)으로 기다린 뒤
  `FinishMe(false)` — 첫 입자계를 멈추고 `_delayToFinish` 뒤 회수(서서히 끝).
- 스스로 끝나는 때(2026-12-13, 공식 클라에서 확인 — `ParticleEffect._CheckIfAlive`·`Awake`·`DoPlay`, `Effect.DoPlay`·`OnEnable`, 루트 클래스별): `_maxLifetime`이 없는
  ParticleEffect 루트는 생긴 때(`OnEnable`)부터 게임 시간 0.5 s마다, 재생이 시작됐고(루트 FxDelay 뒤 `DoPlay`가 `m_isStarted`) 첫 입자계(`Awake`의
  `GetComponentInChildren<ParticleSystem>(true)` — 비활성 노드까지 전위 순서, 대개 재질 없는 빈 그릇이라 추출 JSON 노드에 `ps`가 없다)가 `IsAlive(true)` 거짓이면
  `FinishMe(true)`로 **바로** 거둔다 — 클립·메시·선·다른 가지의 입자계도 함께. 첫 입자계가 없으면 스스로 안 끝나고, ProjectileEffect·EmptyEffect·MapEffect 루트도
  스스로 안 끝난다(투사체·버프·호출자가 끝냄). 그 입자계 쪽에 반복이 있으면 마찬가지로 안 끝난다.
  - 살아 있다고 보는 입자계(2026-12-14, 공식 클라 엔진에서 확인 — `ParticleSystem.IsAliveChildrenRecursive`·`PlayChildrenRecursive`·`Play`·`MarkAllSubEmitters`·
    `EndUpdateAll`·`Deactivate`): `IsAlive(true)`는 첫 입자계 노드 아래 **모든 Transform**을 입자계가 있든 없든 내려가며, 입자계는 멈춤 상태가 아니거나 입자가
    남았으면 살아 있다. 반복 없는 입자계는 길이가 끝나고(방출 멈춤) 입자가 0이 된 프레임 끝에 멈춤이 된다. `Play(true)`는 계층에서 켜진 노드의 입자계만 틀므로
    **꺼진 노드(제 자신이나 조상)의 입자계는 안 틀어져 살아 있지 않다**(루트는 풀이 켬). 나중에 켜지는 노드(클립·상태 기계의 `m_IsActive` 트랙, 가지
    FxDelay·루트 `_subFXDelayConfigs`가 껐다 켬)의 입자계는 켜질 때 `AwakeFromLoad`가 **playOnAwake일 때만** 그때부터 틀고, 꺼지는 노드의 입자계는
    `Deactivate`가 지우고 멈춘다 — 반복 입자계도. 켜진 입자계의 SubModule이 가리키는 **하위 방출기**는 제 방출이 멈춤으로 표시되고 제 반복이
    살려 두지 않는다 — 부모가 준 입자가 사는 동안만(부모 끝 + 제 수명; 첫 입자계 가지 밖에 있어도 엔진이 방문한 입자계의 하위 방출기를 함께 봄).
    컬링된 계(`CulledSystemIsStillPlaying`)는 안 셈.
  - 추출: `fx_extract.py alive_end` → JSON `alive`(재생 뒤 효과 초) — 위 집합의 입자계마다 살아 있는 구간: 켜지는 때(재생, 또는 가지 지연·클립이 켜는 때 —
    playOnAwake가 아니면 그 구간은 없음)부터 꺼지는 때와 시작 지연 최대 + 길이 + (스스로 방출하면) 수명 최대 중 이른 것까지(반복이면 꺼지는 때까지), 하위
    방출기는 부모 구간 + 제 수명; 재생부터 이어지는 구간들이 처음 끊기는 때(틀어지는 것이 없으면 0, 끊기지 않고 끝없는 구간에 닿으면 안 끝남). 클립의 켜고
    끄는 때는 `switched_nodes`가 트랙의 구간 [t, a, b, c, d]에서 d가 0.5를 넘나드는 시각으로 내고, 노드의 가지 시작부터 셈(재생기 `bindTrack`·`stepSm`과 같음).
    [추정·자료 없음: 반복 클립·상태 기계의 기본 상태가 아닌 상태·두 클립이 함께 켜고 끄는 노드는 때를 몰라 재생부터 켜진 채로 셈; 0.5초보다 짧은 끊김도
    끝으로 셈(검사가 그 안에 드는지는 프레임에 달림); 처음부터 꺼진 노드를 클립이 0초에 켜면 켜기로 봄(Animator 첫 갱신이 `DoPlay` 뒤라고 봄)] `alive`가 있으면 `duration`도 그 값
    (`effect_duration`: 한 번 트는 이펙트의 `until`이 공식 끝을 따름). 이미 뽑은 것은 `--alive-only`로 다시 씀(색인 `sources`의 팩·EN/CN — 스킨도 스킨 색인의 `sources`).
  - 재생: `fxplayer.js FxInstance` — 생긴 뒤 효과 시간을 세어(`lived`) 0.5 s × 재생 속도마다, 루트 대기가 끝났고 그 검사 때의 `time` ≥ `alive`면 `stop(true)` +
    `aliveCut`(`done` 참). `alive`가 없으면 `done`은 예전대로(모든 입자계·클립·꼬리가 끝날 때 — 공식은 안 끝내지만 보이는 것은 같다; 메시·선은 호출자의 끝까지).
  - 2026-12-14 바뀐 것(위 집합, 엔진 읽기 전에는 꺼진 노드도 세고 하위 방출기의 반복·제 길이도 셈): 운영자·적 69개(일찍 끝남 40, 안 끝나던 것이 끝남 29 —
    켈시 에스페란타 S3 순간이동 `kalts2_skill_03_teleport_01` 5.1→1.5초(꺼진 `char_01`의 수명 5초), 유키 마코토 S1 회복 `makoto_skill_01_heal_01` 안 끝남→7.2초
    (꺼진 노드의 반복 입자계)), 스킨 126개(일찍 48, 새로 끝남 78). 범위는 모든 자손 그대로(켈시 에스페란타 S3 `kalts2_skill_03_indicator_ground_01`은 안 끝남).
    스킨 효과가 스킨 계획 밖이라 못 다시 쓰던 231개(계획이 이름으로 딸려 만드는 `emitted`)도 이제 색인 `sources`로 씀. 확인: `--alive-only` 전후 JSON = 195개의
    `alive`·`duration`뿐, 추출 JSON 골든 EN 37·CN 12 그대로.
    재발 방지: 원인 제거 — `fx_extract.py alive_end`가 노드 켜짐·클립 켜기 트랙(`switched_nodes`)·SubModule을 프리팹에서 읽음
  - 2026-12-14(2) 켜고 끄는 때를 따름(전에는 켜는 노드를 재생부터, 끄는 노드를 제 끝까지 셈; 가지 지연은 끝에만 더함): 운영자·적 52개(새로 끝남 32·일찍 19·
    늦게 1), 스킨 59개(새로 끝남 51·일찍 7·늦게 1) — 테리토리야(`char_4246_dminon`, 선발) S1–S3 시작 `dminon_skill_0x_start_01` 안 끝남→3초(반복 입자계 노드
    `scale_01`을 클립이 1초에 끔), 적 '쇠퇴한 기사'(`enemy_1513_dekght_2`) 공격 시작 `dekght_2_attack_01_start` 2→0.87초(첫 입자계 그릇 `fixed`를 클립이 0.87초에
    끔), 엑시아 더 뉴 커버넌트(`char_1041_angel2`) `angel2_buff_01_trail_01` 2.6→2.87초(`ground`를 0.27초에 켬). 입자계 `playOnAwake` 꺼짐은 JSON `ps.awake`
    false — 추출물에 2개(탈룰라 S3 맞음 `oxi_skill_03_hit_01` 전부, 스킨 하나의 한 계)뿐이고 둘 다 다시 켜지는 노드가 아니라 그림은 그대로. 재생기
    `ParticleSystem.setActive(true)`(클립이 켜는 노드·지연 가지)는 `awake`가 false면 안 틂(첫 재생은 `DoPlay`의 `Play(true)`라 상관없음). 확인: `--alive-only` 전후
    JSON = 113개의 `alive` 111·`duration` 99·`ps.awake` 2뿐, 추출 JSON 골든 EN 37·CN 12 그대로.
    재발 방지: `test/local-extract-fx-alive.test.js`(가짜 프리팹으로 켜는 때·끊김·playOnAwake·끄기·지연 가지·모르는 때), `test/render/fx-alive-end.test.js`
    「a node a clip switches on plays its system only when it is playOnAwake」
  - 바뀐 것(운영자·적 프리팹 2,990개와 스킨 2,196개에 `alive`): 일찍 끝나는 것 — 포덴코 S2 맞음 `podego_skill_02_hit` 20→2.1초(첫 입자계 그릇 2초), 나란투야 S3
    `narant_skill_03_slash_01` 7.26→1.3초(첫 입자계가 잎 노드 `glow01 (4)` 하나), 래트킹 [모래 지옥] `mousek_skill_02_range` 18.13→16초(+ 루트 FxDelay 0.7초 → 생긴 뒤
    약 17초 검사) 등 `duration`이 준 것 196개; 늘어난 것 1,862개(대개 그릇의 길이가 보이는 입자보다 김 — 보이는 것이 없으면 `done`이 먼저 끝냄, 메시·선은 그만큼
    더 남음). 스킨 효과 222개는 스킨 계획에 없어 그대로(2026-12-14 씀, 위). 확인: `test/render/fx-alive-end.test.js`(0.5 s 검사·루트 대기·재생 속도·`alive` 없음), 추출 JSON 골든 EN 15·CN 5
    (`alive`·`duration`만). [화면 미확인]
  재발 방지: `test/render/fx-alive-end.test.js`, `test/render/mousek-sandstorm-fx.test.js` 「extracted effects that end by themselves keep their whole length」(`alive`가 있으면 `duration` = `alive`).
- 제 길이(2026-12-07, 위 `_CheckIfAlive`): 시간 상한이 없다 — `_maxLifetime`이 없는 이펙트는 입자가 다 죽을 때까지 몇 초든 남는다. 우리 추출 `duration`(`fx_extract.py
  effect_duration`: 입자계마다 시작 지연 + 길이(반복이면 2초) + 가장 긴 수명, 상태 기계 아닌 클립 길이 중 가장 긴 것)은 렌더가 한 번 트는 이펙트를 거기 + 0.5초에
  거두는 끝(`fxgame.js` `until`)인데, 첫 추출부터 모든 이펙트를 10초로 잘라 스스로 끝나는 이펙트 24개(스킨 포함)가 일찍 사라졌다 — 래트킹 [모래 지옥] 모래 폭풍
  `mousek_skill_02_range`(입자 16초·클립 18.1초 → 10.5초), 아로마 S2 범위 35초, 켈시 에스페란타 S3 머리 표식 20초, 포덴코 S2 맞음 20초(우리 식의 값 — 공식은 위
  「스스로 끝나는 때」대로 약 2.5초), 그라벨 S1·S2 버프, 유키 마코토 맞음 다섯,
  적 '제국의 갑옷' 표식 `enemy_vtsk_skill_01_marker_01` 등. 이제 반복 입자계가 없는 이펙트는 제 길이 그대로. 반복 입자계가 있는 이펙트는 공식에서 스스로 끝나지 않으므로(그 버프·투사체·스킬이 끝냄)
  그 길이는 끝을 안 보내는 바인딩을 위한 우리 멈춤일 뿐이라 10초 상한을 둔다(`LOOP_FALLBACK_CAP`). 추출물은 다시 뽑지 않고 저장된 JSON에서 같은 함수로
  `duration`만 다시 셈(9,828개 중 나머지는 같은 값 — 식이 저장값을 그대로 냄). 확인: 추출 JSON 골든 EN 36·CN 12 그대로 + `mousek/mousek_skill_02_range` 더함(18.1333),
  이펙트 이벤트 골든 그대로. [화면 미확인] 이 절의 길이는 `alive`가 없는 이펙트에만 남는다(2026-12-13, 위 「스스로 끝나는 때」).
  재발 방지: `test/render/mousek-sandstorm-fx.test.js` 「extracted effects that end by themselves keep their whole length」(반복 없는 이펙트 전수).
- 멈춤 갈래: `PauseEffectWithAnimation`·`PauseEffectIfSpineEvent`·`SwitchableBackEffect`도 `_useBehaviourPause`면 자기 몫, 아니면 함께 쓰는 깃발 — 함께 쓰는
  깃발은 마지막에 쓴 행동이 이긴다(`PauseEffectIf`가 매 프레임 쓰면 그것이 덮음). `Effect.get_isPaused` = 깃발 ∨ 남이 건 멈춤 ∨ 행동별 멈춤.
- 예전: 크기를 안 따라 플레임테일 버프·혼 S1–S3·머드락·스펙터 디 언체인드·글래디아 S1·버블·적 머드락 이펙트가 지점 뼈가 커지고 작아져도 그대로였고,
  `_followScale`만 있고 `_followScaleSign`은 없는 이펙트(혼·머드락·글래디아·버블)는 왼쪽을 볼 때 안 뒤집혔다. 지점 무효 멈춤은 「업데이트만 멈추고 보임」
  이었고(다른 멈춤과 달리), `_onlyPause…`(파투스·혼·무에나·이그제큐터 디 엑스 포에데레 천사·적 데겐블레허 무기 등)는 안 멈췄고, 행동별
  멈춤 구분이 없어 `PauseEffectWithAnimation`·`PauseEffectIfSpineEvent`는 늘 행동별이었다. `_maxLifetime`은 안 읽어 그 초에 안 끝났다 — 켠 프리팹 17개: 노시스 재능 버프 `gnosis_beidong_buff` 2 s(반복 입자),
  충전 소모 `common_charge_cost_01` 5 s(플레임테일·뮤엘시스·실버애쉬 더 레인프로스트·텍사스·비질 묶음, 반복), 엑시아 평타·S1 시작 5 s(S1 시작만 그보다 김),
  페페 S1 타격 1 s, 적 '툼스톤' 공격 시작 다섯 0.5 s(0.9–2.3 s짜리), 적 '염의 가호' 스킬 타격 1 s.
  면역 조건은 모두 「검사 안 함」이었다.
- 고친 것: `fx_extract.py` — 루트 ParticleEffect의 `maxLife`(`max_lifetime`, −1이면 안 씀), `pauseAnim`·`pauseSpine`의 `beh`, 뒷면 전환 `back.beh`.
  `char_points.py`·`enemy_bindings.py` — 지점에 `ls`(1 뼈 크기, 2 월드)·`noFlip`. `fxpoints.js pointScale`, `fxgame.js` — 마운트 뷰의 `invalid`·`scale`,
  `stepMount`(`stepPauses` 다음, 멈춤은 다른 멈춤과 같은 길: 안 그리고 안 돌림), `_followScale`은 클립 갱신 뒤 루트 노드 크기, `ownPause`(`beh` 아니면 바뀔 때
  함께 쓰는 깃발 `pzSelf`), 뒷면 전환은 `beh`면 예전 `hidden`, 아니면 `pzSelf`; `maxLife`는 생긴 뒤 실제 프레임 시간(배속 안 곱함)으로 세어 `finish()` +
  `finishAt`. `FxInstance` 좌우 뒤집기는 `_followScale`도 `_followScaleSign`처럼. 면역 조건(`render/fx/pause.js immuneTo`)은 적 주인의 기록(`stats.immunities`·
  `otherImmunities`, 시뮬 `immuneSet`과 같은 키)으로 답한다 [추정·자료 없음: 싸움 중 능력·버프가 주는 면역은 뷰에 없음 — 기록의 것만; 운영자 주인·키 없는
  플래그(UNMOVABLE·INVISIBLE·DISARMED)는 예전대로 검사 안 함].
- 보이는 차이 없음으로 둔 것: `PauseEffectIf._disableMeshRendererWhenPause`는 `Init`이 자기 노드와 그 위의 MeshRenderer를 모으는데, 켠 프리팹 둘(실버애쉬 더
  레인프로스트 `svash2_attack_start_A_02`, 적 `enemy_crstf_buff_01`) 모두 그 스크립트가 메시 없는 루트에 있다. `_pauseWhenFollowScaleNearlyZero`는 켠 프리팹이 하나다
  (헬라그 스킨 「严霜之下」 S3 버프 `helage_skill_03_buff_snow#9`): 추출 `mount.pauseWhenSmall`, `stepMount`가 따라간 크기의 큰 쪽이 0.02 미만인 동안 멈춘다. [화면 미확인]
  `SwitchableEffectByFaceDirection`(`swFace`)은 우리가 사본으로 바꿔 틀어 원본 멈춤이 없다.
- 덤으로 본 것(W2d에서 고침, 아래 절): `SwitchableBackEffect._UpdateFace`는 뒷면 사본을 처음 한 번만 만들고 앞을 보면 **멈춰 두었다가** 뒤를 보면 이어 튼다.
- 확인: `test/render/fx-pause.test.js`(면역 답·`ownPause` 함께 쓰는 깃발/행동별·`stepMount` 세 갈래·프레임 순서·`maxLife` 줄·뒤집기),
  `test/render/fx-direction.test.js` `pointScale`, 재추출(운영자 198 묶음·적 50, 실패 0) 전후 JSON = `maxLife` 17·`pauseAnim.beh` 4·`pauseSpine.beh` 1·`back.beh` 4뿐
  (+ 클레멘티아 S2 범위 탄 `still` — W2b-2 규칙, 이번에 처음 추출됨). 아레나(Windows Chrome, A = 요청 가로채기로 `maxLife` 지움): 노시스 T2 이펙트가 B에서 약 2 s 뒤
  끝나고 A에선 남음; 플레임테일·혼 S2·실버애쉬 더 레인프로스트 S3 페이지 오류 0. [화면 미확인: 크기 따르기·지점 무효 숨김의 실제 모습 — 아레나는 수치만 봄]

### 뒷면·좌우 전환·선 끝·같은 자리 상한·공유 재질 — 작은 필드들 (2026-10-27, 이펙트 묶음 W2d, 공식 클라에서 확인)

- **좌우 짝**(`SwitchableRightEffect`, 추출 `right`: 첸 더 던스트릭 S3 용, 무에나, 텍사스 디 오메르토사, 티피, 켈시 에스페란타, 산탈라 …): 공식은 `OnPlay`에 한 번 강제로, 그다음
  `_onlyCheckOnPlay` 거짓이면 **매 프레임**(`Update`) `_UpdateFace` — 주인의 `faceLOrR`가 오른쪽(`_reverseLeftRight`면 왼쪽)이 되면 자기를 멈추고(`set_isPaused`)
  `_rightEffect`를 주인에게 **처음 한 번만** 만들며(`CreateEffect`, 재생 속도 1), 이후엔 돌 때마다 자기와 사본을 서로 멈췄다 이어 튼다. 예전엔 발동 때 한 번 골라
  스킬 중 돌아서도 반대쪽 사본이 남았다. 지금: L을 틀고 `rightSw`(추출 `rightOnce`·`rightRev`)가 뒷면 전환과 같은 길로 바꾼다. `_onlyCheckOnPlay`가 켜진
  것은 CN 클레멘티아 S3 `clemnt_skill_03_buff_01_L` 하나.
- **뒷면 전환**(`SwitchableBackEffect`): `Update`는 `_oneShot`이면 안 보고, 아니면 `_UpdateFace(_forceCheckInUpdate)` — 강제면 바뀌지 않아도 매 프레임 멈춤을 다시
  쓰고 끝난 사본을 다시 만든다(켠 프리팹 7: 엑시아 더 뉴 커버넌트 S3 버프, 켈시 에스페란타 S3, 산크타 믹사파라토 S3, 실버애쉬 더 레인프로스트
  평타·S3 시작, 위셔델 S3 둘). 사본은 처음 한 번만 만들고 앞을 보면 **멈춤**(예전: 끝내고 뒤볼 때마다 새로), `_syncPlayBackSpeed`면 자기 재생 속도(실버애쉬 더 레인프로스트
  `svash2_attack_start_A_01`), 아니면 1. `_oneShot`이면 뒤를 볼 때 자기를 끝내고 사본은 제 길로.
- **OnPlayEmitter `_keepPauseSync`**(`onPlay.keepPause`, 안젤리나 더 멜로우 위시 `aglna2_levitate_01_emit` 하나): `OnPaused`가 만든 이펙트들의 멈춤 깃발을 같이 쓴다.
- **동적 선 끝**(`LineEffectEmitterDynamic.Update`): `_finishIfEitherOfOwnersNotExist`(적 기록 '염의 가호' 선) = 양 끝 중 하나가 없거나 `alive` 거짓이면 끝 —
  우리 선은 이미 한쪽 뷰가 사라지면 끝나고, 이제 그 끝이 重生 중(`form` 'reborn')이어도 끝(`lineDyn.endDead` 'alive'). `_finishIfEitherOfOwnersNotAliveOrReborn`
  (엔텔레키아 S3 `etlchi_skill_03_line_01`)은 重生 중엔 남음 = 예전 그대로. `_finishIfBuffNotExists`·`_checkBuffSourceForFinish`(시작점 유닛이 건 그 버프만)는 우리
  선이 버프의 lifeTime으로 살고 출발·도착 짝마다 하나라 같은 결과. `_forceLineUseWorldSpace`(티티 S3 선)는 그 선이 이미 월드 좌표라 차이 없음. 남긴 것:
  `_fetchStartEndViaBuff`(그의 `etlchi_skill_03_line_01_end` — 2026-11-20 두 클라에서 트는 곳을 못 찾음: 아래 「사라진 적의 이펙트 멈춤」).
  `_pauseWhenDisappear`는 2026-11-20부터 읽음(같은 절).
- **같은 자리 상한**(`ParticleEffect.OnBeforePlay` → `ParticleEffectManager.CheckEffectByPos`, 10-10 확인 기록 그대로): `_isLoop`이고
  `_ignoredByParticleEffectManager` 아닌 이펙트(추출 `posCap`)는 같은 `effectKey`(프리팹 이름)가 1칸 격자(`floor(p / 1)`, 세 축)와 0.5칸 어긋난 격자 **둘 다**에서
  이미 3개(`effectPositionMaxCount`) 켜져 있으면 틀지 않고 바로 끝낸다; 아니면 끝날 때까지 센다. 우리 판 좌표 = 클라 월드 좌표로 봄 [추정·엔진: 원점이 같은지 —
  칸 경계가 타일 가운데냐 사이냐로 같은 칸에 드는 이펙트가 바뀜]. 상한에서 빠진 것: 위 S3 타일 범위 10개·장치 `trap_acgarm_buff_loop_01`.
- **공유 재질**(FxUVTweener·Advance `useSharedMaterial`, 운영자 51 / 적 5): `Awake`가 렌더러 재질을 `MaterialManager.GetMaterial(재질, 'FX_UV_TWEENER')`로 바꿔
  끼우는데, 그것은 (원본 재질, 키)마다 사본 **하나**를 만들어 사전에 두고 돌려준다. 트위너는 저마다 제 오프셋(`m_v2`, `OnEnable`에서 0 또는 `keepInitOffset`이면
  그 재질의 지금 값)을 키워 그 재질에 쓰므로, 그 재질을 쓰는 렌더러는 모두 그 프레임에 마지막으로 쓴 트위너의 오프셋을 보인다. 지금: `fxplayer.js uvShared`가
  그런 렌더러에 재질 키마다 하나의 `_ST` 벡터를 쥐여 줌 — 인스턴스가 도는 순서대로 쓰여 가장 새것이 이김 [추정·엔진: Unity의 트위너 `Update` 순서]. 클립이 그
  텍스처를 움직이면 제 벡터로 돌아감(속성 블록).
- **꼬리**(TrailRenderer): `textureMode`(Unity 매뉴얼, LineTextureMode) 0 Stretch = 길이 전체에 한 번(**거리로**), 1 Tile = 길이 1마다, 2 DistributePerSegment = 점을 고르게
  본 한 번, 3 RepeatPerSegment = 칸마다. 예전엔 Stretch를 점 순번으로, Tile을 순번 × `minVertexDistance`로 폈다(2는 우연히 맞음 — 뮤엘시스 평타·S2·S3, 리드 더 플레임 섀도우
  S3, 울피아누스 S1·S3, 왕 평타). 폭·색은 예전처럼 점 순번 [추정·엔진]. `alignment` 1 TransformZ(블레이즈 디 이그나이팅 스파크 평타 꼬리 `blaze2_attack_01_trail`, 공용 감속 `buff_slowdown`) =
  띠가 카메라 대신 노드의 x-y 평면에 놓임 — 아래 「띠 법선」의 TransformZ(모든 점에 그 프레임의 노드 틀, 공식 클라에서 확인 2026-11-17).
- **다른 층**(`m_Layer` 0)의 노드 4(엑시아 더 뉴 커버넌트 S3 시작 `angel2_skill_3_begin_start_001`, 이그제큐터 디 엑스 포에데레 `excu2_common_fx01` — 나머지 둘은 안 틂): 그린다
  (2026-11-02, 공식 클라에서 확인). 전투 카메라(`CameraController._camera`, `battle/[pack]common`의 `Camera`)의 `m_CullingMask`는 UI(5)·UI_AVG(16) 두 층만
  빼고 전부 — 이펙트 층 EFFECT(15)와 Default(0)를 똑같이 그리고, 전투 코드는 그 마스크를 바꾸지 않는다(`cullingMask`를 쓰는 곳은 반사·UI 렌더 텍스처·
  모션 블러의 따로 쓰는 카메라뿐). `fx_coverage.py`는 `m_Layer`를 더 보고하지 않는다.
- 확인: 아래 「W2d 끝」 기록(재추출 전후 JSON, 픽셀 비교) — research 쪽.

### 타격별 명중 — MultiHitUberEffectEmitter `_hitGroups` (2026-10-16, 이펙트 연결 전수, 공식 클라에서 확인)

- 원인: `char_modes.py`가 `_hitGroups`를 읽지 않아 그 이미터만 명중을 가진 모드(锏 일반·S1, 赤刃明霄陈 S1·S3, 德克萨斯 S2, 玛恩纳 S2)와 스킬
  (阿斯卡纶 S1)은 명중 바인딩이 비어 이름 규칙의 명중을 틀었고, 한 공격의 여러 타격 중 첫 타격만 이펙트가 나왔다(공격마다 한 번).
- 클라: `MultiHitUberEffectEmitter.OnCastOnTarget`은 `_keepBaseHitEffect`이면 자기 `_hitEffects`도 틀고, 시전의 n번째
  타격(`AbilityStandard.spellCnt` — `_DoCast`가 시전 시작에 0, 타격마다 +1)에 `_hitGroups[n].effects`를 그 대상에게 튼다; 범위를 넘으면
  마지막 그룹(`TrySafeGet` 실패 → `Last`), `_useLoopHitEffect`이면 n % 그룹 수, `_useRandomHitEffect`이면 무작위. 값(EN charpack·`[uc]skills.ab`):
  锏 Default·S1 [`blkkgt_attack_hit_1`, `_hit_2`](`_oneshot` 0 — 시전 끝까지), 赤刃明霄陈 S1 [`_skill_01_hit_01`, `_02`]·S3 [`_hit_01`~`_03`] 순환·
  S2(`skchr_chen3_2`) [`_hit_01`~`_06`] 순환, 德克萨斯 S2 [`_skill_02_hit`, `_hit_02`], 玛恩纳 S2 [`_skill_02_hit_01`], 阿斯卡纶 S1 [`_skill_01_hit_01`,
  `_02`], 锏 S1 스킬 프리팹 [`_skill_01_hit_01`, `_02`]. `_keepBaseHitEffect`·`_useRandomHitEffect`는 이 풀에 없음.
- 고친 것: `char_modes.py hit_groups` → 모드별 `hitGroups[mode]`·스킬 `skills[i].hitGroups` = `{ g: [그룹마다 이름], loop?, rand?, keep? }`, 그룹 항목의
  `_oneshot` 0·`_useOwnerToTargetDirection`은 `hitLoop`·`hitAim`에도(전체 재추출 diff: 이 값들 + 锏 `hitLoop` 둘만). 시뮬은 한 공격의 타격을 'atk'
  하나 + 같은 틱의 'dmg' 여럿으로 보낸다(디버그 아레나로 확인: 锏·赤刃明霄陈 S1·德克萨斯 S2·阿斯卡纶 S1 2개, 赤刃明霄陈 S3 3개) — 각 'dmg'의 8번째 칸이
  타격 번호(`docs/rules/sim.md` 「'dmg' 이벤트 8번째」). `fxgame.js strikeGroups`: 번호 i의 'dmg'가 타격 i(번호 없는 옛 시뮬이면 같은 틱의 i번째), 같은
  틱의 번호 없는 'dmg'(재능 추가 피해)·DoT 틱은 타격 아님, 마지막 번호보다 큰 번호는 다음 틱이어도(轰击术师 여진 0.3 s) 그 공격의 타격, 기록은 그 밖에서
  지움. 모드가 없는 스킬(−1)은 그 스킬의 그룹. 锏 S1 스킬 프리팹의 그룹은 S1 모드가 있어 안 씀 [추정: 스킬 프리팹 능력의 따로 도는 타격].
  赤刃明霄陈 S2의 剑气 타격은 키트 'swordStorm'이 그대로 그림. [차이: 시뮬은 타격들을 한 틱에 보내 이펙트가 동시에 나옴 — 공식은 타격마다(`spellCnt`). 시뮬 시간은 그대로.]
- 확인: 단위 `test/render/strike-groups-fx.test.js`(추출값, 锏 셋째 타격 = 마지막 그룹·다음 틱 DoT 없음·번호 없는 피해 건너뜀, 赤刃明霄陈 S3 순환,
  阿斯卡纶 일반·S1), `test/sim/official-event-fields.test.js` 「'dmg' [7]」. Windows Chrome 디버그 아레나(관리자 노트의 확인 스크립트, FxInstance 첫 update로 프리팹 수, 오류 0): 锏 일반 `blkkgt_attack_hit_1`·`_hit_2` 5씩,
  赤刃明霄陈 S3 `_hit_01`~`_03` 18씩, 阿斯卡纶 S1 `_hit_01`·`_02` 7씩, 德克萨斯 S2 `_skill_02_hit`·`_hit_02` 9씩. [화면 미확인: 공식 녹화와 타격 시점]

### 타격별 투사체·쏠 때 대상 이펙트 — MultiRangedAttack·`_effectsToTargetWhenStart` (2026-10-16, 이펙트 연결 전수, 공식 클라에서 확인)

- 원인 둘: ① `char_modes.py`가 모드의 투사체는 첫 키(`proj[i][0]`)의 꼬리·명중만 읽어, 한 공격의 뒤 타격이 쏘는 다른 투사체(伺夜 S3 둘째·셋째 화살
  `vigil_skill_03_trail_02`/`_03`·`_hit_2`/`_3`, 至简 S2 `malist_skill_hit_2`, 迷迭香 여진)가 안 나왔다. ② 투사체의 `_effectsToTargetWhenStart`(쏠 때
  대상에게)를 스킬에서만 읽어 모드 공격에는 없었다 — 银灰 `svrash_attack_01_trail`, 迷迭香 `rosmon_attack_A_hit_01`·S3 `rosmon_skill_03_B_hit_01`(+`_stone`),
  溯光星源 S3 `halo2_skill_03_trail_01`; 迷迭香 S2 `rosmon_skill_02_range`는 이름 규칙(`_range`)이 스킬 내내 그녀에게 틀었다.
- 클라: `MultiRangedAttack.GetProjectileKey` — 타격 n(`spellCnt`, `_additionalTimes` + 1번)의 투사체 = 마지막 타격이면
  `_hookTheLastProjectile`(있으면), 아니면 `_useMultiAdditionalProjectiles`일 때 `_additionalProjectiles[n − 1]`(끝에서 고정), 아니면 n > 0에
  `_additionalProjectile`, 그 밖은 `_projectileKey`. 값: 伺夜 S3 `projectile_chr_vigil_s3_1`/`_2`/`_3`, 至简 S2 `projectile_chr_malist_s1s2` → `_s2_2`, 迷迭香
  일반·S1·S3 본탄 → `projectile_chr_rosmon_after_shock`, S2 본탄 → `_s2_after_shock` ×3, 新约能天使 S1 모드 8발, 跃跃 S2 부메랑 2, 缇缇 S2 3, 丰川祥子
  S1 음표 8(음표는 `noteFx`가 이미 `trail_0N`으로 그림).
- 고친 것: `char_modes.py strike_projectiles`/`shot_groups` → 모드 `hitGroups[mode]`·스킬 `skills[i].hitGroups`에 `{ g: 타격별 투사체 명중, shots: 타격별
  꼬리, starts?: 타격별 쏠 때 대상 이펙트, base: 능력 자신의 명중 }`(이미터 `_hitGroups`가 있으면 그것); 모드 `tgtStart[mode]` = 첫 투사체의
  `_effectsToTargetWhenStart`(전체 재추출 diff: 이 키들만). `fxgame.js`: 'atk'에 `shotStartFx`(타격별 `starts`가 있으면 그 전부, 없으면 `tgtStart`)를 대상에,
  `trailShot`이 뒤 타격의 꼬리도 함께 날림 [추정: 시뮬은 타격들이 한 번에 닿음 — 공식은 `_triggerDelta` 간격, 跃跃 부메랑은 `caperSecond` 그대로],
  명중은 타격 번호의 투사체 명중 + `base`. 모드 없는 스킬의 첫 공격(`takeShot`)은 스킬 꼬리가 없어도 타격별 투사체가 있으면 그 스킬의 것(迷迭香 S1).
  `activationEffects`는 `tgtStart`를 시전자 이펙트에서 뺌. 시뮬: 轰击术师 여진 피해에 타격 번호(`strike: i`).
- 迷迭香 `Attack_A`/`Attack_B`(같은 모드의 대안 공격)와 `projectile_chr_rosmon_B`의 `rosmon_attack_B_hit_01`은 2026-10-21부터 → 아래 「능력 묶음의
  자식·COMBAT 상태 공격」.
- 확인: 단위 `test/render/strike-shots-fx.test.js`(추출값, 迷迭香 쏠 때 이펙트·여진 0.3 s 뒤 명중, 伺夜 S3 화살마다 명중, 银灰). Windows Chrome 디버그 아레나(관리자 노트의 확인 스크립트, FxInstance 첫 update로 프리팹 수, 오류 0): 迷迭香
  일반 `rosmon_attack_A_hit_01` 2(쏠 때)·`_A_hit_02` 7(본탄 + 여진)·S1 `rosmon_skill_01_A_hit_01` 1, S2 `rosmon_skill_02_range` 9(사격마다 대상에 — 그녀
  몸에 안 남음), 伺夜 S3 `vigil_skill_03_trail_01`/`_02`/`_03` 22~23·`_hit_1`/`_2`/`_3` 24씩, 银灰 `svrash_attack_01_trail` 3, 新约能天使 S1
  `angel2_skill_1_close_trail_01` 84(0.05 s 간격). [화면 미확인: 실제 판, 공식 녹화와 꼬리 간격·모양]

### 키트 이벤트가 쏘는 스킬 투사체 — 공격 없는 스킬의 꼬리 (2026-10-21, 이펙트 연결 전수 ①)

- 원인: 위 「모드 없는 스킬의 투사체 꼬리」의 `shot`은 스킬 창 안의 첫 'atk'이 날린다. 공격 없이 키트 `onStart`에서 끝나는 스킬은 'atk'이 없어
  공식 투사체가 안 나갔다 — 流星 S2(즉시 화살 ≤ 5발, 'volley'), 崖心 S2(작살로 끌어옴, 'pull'), 波登可 S2·锡人 S1·S2·引星棘刺 S1·S3(던진
  장치가 떨어진 자리의 장판, 'zone'). 2026-10-21 아레나에서 锡人 S2 `tinman_skill_02_trail_02`가 안 나온 것이 이것.
- 고친 것: `fxgame.js skillShotOut` — 그 스킬의 `shot[0]`을 오퍼레이터의 Muzzle에서 대상(유닛이면 따라감) 또는 땅 한 점으로, 시뮬이 그 스킬
  투사체에 쓰는 속도(data/chess.json `shot.skills[i]`: 流星 S2 6칸/s·锡人 3칸/s·崖心 작살 10칸/s, 읽은 값이 없으면 10칸/s [추정])와 PARACURVE
  `height` 포물선으로 날린다. 착지에:
  - 'volley' { id, targets }·'pull' { src, id }: 그 투사체의 명중(`shotHit`, 없으면 `target`)을 그 적에게 — 같은 순간의 피해('dmg')가 아니라 착지
    때. 그래서 키트가 피해보다 이벤트를 먼저 보낸다(流星 S2 키트 순서만 바꿈); `pendingHit`은 그 적을 「이미 받음」으로 본다. 崖心 'pull'에 시전자
    `src`를 더함(전엔 끌린 적 `id`뿐).
  - 'zone': 장판 이펙트(`zone.fx`·`aura`)가 착지 때 나온다(클라 `OnProjectileReached`) — 시뮬의 장판 피해는 이벤트 순간부터라 그림이 비행 시간만큼 늦다
    (시뮬 시간은 그대로 — 알려진 차이). 그 스킬의 `shot`을 이미 'atk'이 가져간 장판(号角 S1 조명탄: 'atk' 뒤 명중 때 'zone')은 다시 안 날림(`_fxShot`).
    키 있는 장판의 갱신(引星棘刺 S2 표류)은 첫 이벤트만 날린다.
  - 목록의 `_line`(崖心 `slchan_skill_02_line`)은 그녀와 날아가는 머리를 잇는다(2026-10-21부터 — 아래 「다른 필드 투사체」 밧줄; 전엔 착지부터).
- 같은 꼴인 다른 필드 투사체(寒芒克洛丝 재능 화살, 琳琅诗怀雅 S3 동전 `RandomGold`, 伊内丝 S3 `guard_back`, 歌蕾蒂娅 S3 작살 `_harpoonEffect`)와
  'atk'으로 나가는 스킬 투사체의 `_line`(歌蕾蒂娅 S1·崖心 S1·溯光星源 S2)은 2026-10-21 → 아래 「다른 필드 투사체」.
- 확인: 단위 `test/render/skill-shot-alt-fx.test.js`(流星 S2 꼬리 2·착지 명중, 崖心 S2, 锡人 S2 장판이 착지 뒤), 이벤트 기록 골든에 `- spawn
  shotst_skill_02_trail`·`podego_skill_02_trail`·`tinman_skill_02_trail_02`·`thorn2_attack_trail`이 더해지고 `- spawn shotst_skill_01_hit`이 착지
  명중으로 바뀜. [화면 미확인: 꼬리 모양·포물선 높이·착지 시각]
- 첫 로딩 (2026-10-23, 관리자 아레나 확인 「流星 S2 화살이 화살 모양이 아니고 오퍼레이터에 멈춰 있다가 적에게 순간이동」「波登可 S2·锡人·引星棘刺
  스킬 투사체가 안 보임」): 꼬리 프리팹을 첫 투척 때에야 읽어, 流星 S2(비행 0.4초)는 화살이 착지한 뒤에야 준비됐고 — `spawn`이 그것을 끝 자리에
  놓았는데 끝낼 것이 없어 표적 위에 5초 남았다(아레나 기록: `shotst_skill_02_trail`이 명중과 같은 순간에 시작). 고친 것: ① `spawn`이 그사이
  착지한 투사체(`drop`이 `trails`에 없음)는 그리지 않는다(`launchTrail`과 같은 규칙) ② 배치 때 그 스킬의 `shot` 목록을 미리 읽는다(`warmShot`;
  클라는 스킬 전에 이펙트가 준비돼 있다). 뒤 아레나: 流星 S2 꼬리가 'volley' 때 시작해 0.4초 뒤 명중과 함께 끝, 锡人 S1·波登可 S2도 투척 때.
  `shotst_skill_02_trail`은 화살 메시(`gongjian`)와 꼬리 둘이다. 引星棘刺 S1은 HP가 가장 낮은 아군에게 던져 아레나(아군이 그녀뿐)에서는 자기
  칸으로 0.03초라 안 보이는 것이 맞다. 시험 `test/render/skill-shot-load.test.js`.
- 비행 중 제자리 (2026-10-24, 관리자 「위 수정 뒤에도 그대로」): 위는 시작 시각만 바로잡았고, 화살은 비행 내내 그녀 총구에 있었다 — `spawn`이 live
  항목의 `view`를 떠난 점으로 두어 프레임마다 그 점에 다시 놓았고(`stepTrails`가 옮긴 자리를 덮음), 클립·입자 시스템 없이 메시와 0.15초 꼬리뿐인
  이 프리팹(`duration` 0)은 0.15초 뒤 `done`이 되어 비행 중에 지워졌다. 고친 것: `drop`이면 `view` 없음, 날아가는 동안(`flight`: 그 trail
  기록이 `trails`에 있음) 지우지 않음 — 클라는 투사체가 멈출 때 끝낸다(`finishShot`). 같은 `spawn` `drop` 길인 계획 투사체(`planShots`)와
  'zone' 투척도 같이 고쳐짐. 아레나(샌드백 3칸, 속도 0.1배): 갈색 화살 + 초록 꼬리가 그녀에게서 샌드백까지 포물선(높이 0.9)으로 날아감.
  같은 때 노란 화살은 그녀의 일반 공격(기본 모드에 공식 꼬리가 없어 절차 화살)이다.

### 능력 묶음의 자식·COMBAT 상태 공격 — 공격마다 하나 고르는 능력, 저지한 적을 치는 능력 (2026-10-21, 이펙트 연결 전수 ②, 공식 클라에서 확인)

- 원인 둘: ① `char_modes.py`가 같은 모드의 대안 공격(`Attack_A/B/C` …)을 첫 자식만 읽어, 迷迭香 `Attack_B`의 시전 `rosmon_attack_B_start`·쏠 때
  대상 `rosmon_attack_B_hit_01`, 凛御银灰 `AttackB/C`의 시전, 维什戴尔 `Attack_B/C`, 隐德来希 S3 `Skill_3_Loop_B`의 시전이 안 나오고 A의 것이 매번
  나왔다. ② 仇白처럼 모드에 Body/Combat(저지한 적을 치는 COMBAT 상태 능력, `UnitMode._combat`)과 Body/Attack이 함께 있으면 둘의 이펙트가 한
  목록에 섞여, 원거리 화살에 검 시전·명중이 함께 나왔다.
- 클라(직접 확인): `AbilityRandomGroup._GetAbilityInternal`이 공격마다 자식 **하나**를 골라 `CastToTarget`으로
  시전. `_selectMethod` Random 0 = `_SelectAbilityForRandom`(앞 `m_randomRangeNum`개 중 균등), `_diffFromLastOneIfNotFirst`면
  `_SelectAbilityDifferentFromLastOne`(지난 것과 **같은 객체**를 빼고 균등 — 山의 [Attack_1, Attack_2, Attack_1]은 같은 Attack_1 두 번이라 번갈아),
  `_selectAllAtLeastOnce`면 셔플 백; Loop 1 = `m_loopIndex`를 **먼저 +1** 하고 읽음 — `Reset`(붙을 때마다: 모드 전환)이 0으로
  돌려 첫 공격은 두 번째 자식. 「IfNotFirst」의 첫 공격 초기화는 묶음이 기반 `CastToTarget`을 부르지 않아 사실상 안 된다 [추정: `firstAttack`을
  쓰는 곳이 기반 Cast뿐]. `AbilitySelectableGroup`(伺夜 S3 `_selectAbilitySequentially`)은 `_DoCastInternal` — 0번부터, 성공 때만 다음.
  XLua 핫픽스는 안 봄.
- 고친 것:
  - `char_modes.py ability_groups` → 모드 `altFx[mode]` = { pick: 'random' | 'other' | 'loop', from?: 1, combat?: 1, groups: [{ anim, cast, hit, start }] } —
    자식마다 자기만의(모든 자식에 있지 않은) 시전·명중(그 투사체 명중 포함)·쏠 때 대상 이펙트, `anim` = 자식의 `_animKey`(없으면
    ThreePartOneshotAnimation `_oneshotAnim`). 모드 목록(`cast`·`hit`·`tgtStart`·`hitGroups`)에서는 그 이름을 뺀다(전엔 첫 자식 것이 들어 있었음).
    전체 재추출 diff: 维什戴尔·凛御银灰·迷迭香·隐德来希 S3·仇白뿐(山·阿斯卡纶은 자식 이펙트가 같음). `fxmap.js altGroup` + `fxgame.js castGroup`: 모델이
    휘두르는 클립(아래 렌더 규칙이 같은 방식으로 고름)의 자식, 클립을 모르면 `pick`대로. `shotStartFx`가 그 자식의 `start`도 대상에.
  - 모드에 Body/Combat과 Body/Attack이 함께 있으면 `combatSplit[mode]` = { attack, combat } 각 { cast, hit }(투사체 명중 포함) — 'swing' 7번째 칸
    (주 대상이 그 유닛이 저지한 적, render.md 「Spine 클립 커버리지」 A와 같은 판정)이 1이면 combat, 아니면 attack(`fxmap.js combatEffects`, `boundFor`;
    명중은 그 공격의 표시로). COMBAT 묶음(仇白 `Combat_A/B`, `combat: 1`)은 그런 휘두름에만. 대상: 拉普兰德(기본·S2)·银灰·断崖·伊内丝(기본·S2·S3)·
    丰川祥子(기본·음색 모드)·仇白(기본·S2)·予愿安洁莉娜 S3(CN).
- 렌더 클립도 같은 규칙으로 고침(render.md 「Spine 클립 커버리지」 B): 维什戴尔·迷迭香 `other`, 阿斯卡纶·隐德来希 S3 Loop는 두 번째 클립부터.
- 적의 선택 묶음(2026-11-26, 공식 클라에서 확인): 사제 투석기(`enemy_10162_mnctpt`)의 `Combat`·`Attack`은
  `AbilitySelectableGroup`으로 자식 `Special`(클립 `Attack_2`, `projectile_enemy_mnctpt_offset`, 조준 `enemy_mnctpt_lockon_2`)과 `Normal`(클립
  `Attack`, `projectile_enemy_mnctpt`, 조준 `enemy_mnctpt_lockon_1`)을 차례로 시험해 첫 성공 하나를 시전한다
  (`AbilitySelectableGroup._DoCastInternal`·`AbilityConfigs.TryCastToTarget`). `Special`의 트리거는 `GroupTrigger`(`_checkType` 1 = ALL: 모든
  하위 트리거가 통과)로, 하나가 같은 게임 오브젝트의 `SelfSelectorInCertainCondition`(`_checkContainBuffs`: 주인이 `_buffKeys`를 모두 지님) — 투석기 자신이
  몰입(入戏, `trap_pirene_func[enemy][real]`)을 지닐 때만이다. 그 버프는 스테이지 장치 분수대(喷泉水池 `trap_279_pirene`)의 버프 템플릿
  (`trap_pirene_func[enemy]`)만 주고, 이 모드의 어느 스테이지에도 그 장치가 없다 — 공식도 이 모드에서는 매 공격이 `Normal`이다(시뮬
  `special.js`가 몰입의 무작위 착탄을 안 옮긴 것과 같은 이유). 예전에는 `enemy_bindings.py emit_part`가 두 자식을 한 부분으로 합쳐 공격마다
  조준 둘이 함께 나왔다. 이제 `enemy_record`가 선택 묶음 자식의 트리거를 읽어 주인 버프 조건을 `needBuffs`로 적고, `mark_never`가 그 버프가
  안 나오는 장치의 것(버프 키 `trap_<이름>_…` ↔ character_table `trap_<n>_<이름>`, 이 모드 데이터의 스테이지·웨이브·적 어디에도 그 장치가
  없고 이 모드 적이 그 키의 버프를 지니지 않음)이면 `never`(장치 id)를 달아 렌더 표에서 뺀다 — 조준은 `lockon_1`만, 클립 목록은 `Attack`만.
  지금 이 모드 적의 `needBuffs`는 투석기의 두 `Special`(`Combat`·`Attack`)뿐. 주인 버프 조건이 이 모드에서 채워질 수 있는 자식은 전처럼 합쳐지므로 시뮬이 자식을 알려야 한다.
  재발 방지: `test/render/enemy-cond-child-fx.test.js`(`needBuffs` 자식 전수: `never`이거나 사유와 함께 목록에; `never` 자식의 이펙트가 렌더 표에 없음).
- 가상적: 관·현의 공격 자식(2026-11-26, 공식 클라에서 확인): 관(`enemy_9021_acduml`·`_2`)의 `Attack`은 `AbilitySelectableGroup` [`AttackEnemy`(설정
  트리거의 선택자: 쪽 7, `_filterByEnemiesKey` `enemy_9023_acdums`('열관지음'/'단현지음', 아래 '지음')·`_enemyMode` 1 — 제 형태의 '지음'), `AbilityName`(쪽 2 = 오퍼레이터)]이고, 둘의
  이펙트가 다르다 — `AttackEnemy`는 시전 `enemy_acduml_attack_start`만, `AbilityName`은 시전 `enemy_acduml_skill_start`와 대상 위 조준
  `enemy_acduml_lockon`(`_castTargetEffects`). 현(`enemy_9022_acdumm`)도 같은 꼴로 두 자식이 다 `AbilityName`이라는 같은 이름이고, '지음' 쪽만
  `enemy_acdumm_attack_start`를 가진다(오퍼레이터 쪽은 이펙트 없음). 시뮬 `bosses.js pipeCore`도 같은 고르기(제 형태의 '지음', 없으면 오퍼레이터)를 한다.
  예전에는 `enemy_bindings.py`가 자식을 경로로 묶어 한 부분으로 합쳤고(현은 같은 이름이라 합쳐진 것이 안 보였음), 렌더는 키트 공격 'beam'에서 조준만
  틀어 '지음'에게도 조준이 나오고 시전 이펙트는 하나도 안 나왔다. 이제 `enemy_record`가 선택 묶음 자식을 게임 오브젝트(`m_GameObject`)마다 읽어
  자식들의 시전·시전 대상 이펙트가 다르면 묶음에 `pick`(설정 순서, 자식마다 설정 트리거의 선택자 쪽·적 키)을 적고, `render_entry`(`emit_pick`)가 렌더
  부분에 `pick` [{ side, keys?, cast, castTgt }]로 자식만의 이름을 옮겨 부분의 `cast`·`castTgt`에서 뺀다(`never` 자식은 빼고 셈 — 사제 투석기는 `pick`
  없음). 렌더 `eswingFx`가 'swing' 6번째 칸 대상에 대해 `epick`으로 첫 자식(쪽 비트: 시전자와 같은 편 1·다른 편 2, 적 키)을 골라 그 시전 이펙트를 관 위에,
  시전 대상 이펙트를 대상 위에 시전(`beginCast`)의 것으로 튼다 — 반복 조준은 시전 끝(공격 클립 길이)까지. 2026-12-16까지는 키트 공격에 'swing'이
  없어 'beam'에서 시전 없이 틀었고(`ekitAttackFx`, 지움), 조준은 프리팹 제 길이로 남았다.
  `pick`은 대상을 싣는 'swing'만 읽으므로 대상 없이 치는 적(`estrikeFx`)에 생기면 시험이 막는다. [화면 미확인]
  재발 방지: `test/render/enemy-cast-target-fx.test.js`(관·현 모양의 'swing'+'beam'이 '지음'·오퍼레이터마다 제 자식의 이펙트만 트는지, 조준이 시전 끝까지인지; 생성된 `enemy-modes.json`의
  `pick`이 키트 공격 적 셋에만 있는지).
- 시뮬이 이름을 대는 설정 묶음 자식(2026-12-14, 공식 클라에서 확인 — EN charpack): 하루카(遥 `char_4202_haruka`)의 모드마다 공격은
  `Body/Attack`의 `_abilityConfigs` [`AttackAndShield`, `ShieldOnly`]이고, 시전 이펙트는 `AttackAndShield/FirstAttack`에만 있다(S1
  `haruka_skill_01_start`·S2 `_02_start`·S3 `_replaceGroup`의 `_03_start`; `ShieldOnly`는 `_castEffects` 없음, S3의 `_replaceGroup`도 빈 목록). 그런데
  S1–S3에서 두 자식의 Trigger가 다 아군 쪽이라 쪽 갈래(`sideFx`)가 안 생겨, 모드 목록(= `FirstAttack`의 것)이 공격할 것이 없을 때의 거품 휘두름
  (`op-haruka.js shieldTurn`, 'swing' 9번째 칸 `ShieldOnly`)에도 나왔고, 기본 모드에서는 빈 아군 갈래 뒤에 이름 규칙의 `haruka_attack_start_01`이
  나왔다. 고침: `char_modes.py mode_parts`가 `test/audio-cond-group-list.js`의 'signal:' 자식(시뮬이 이름을 대는 것 — 묶음마다 클라와 맞춰 둔
  목록, `signal_children`; 하나도 못 읽으면 멈춤)을 그 모드 `Body/Attack/<자식>`에서 찾아 `talentAtk[mode][자식]`에 제 목록을(빈 것도) 싣는다 —
  쪽 갈래인 것은 그대로. 전체 재추출 diff: 하루카 S1–S3 `ShieldOnly`(빈 것), 루멘 S3 `Special`(목록이 모드 것과 같아 보이는 변화 없음),
  스노우헌터(`char_4211_snhunt`) `Reload`(빈 것, 시뮬은 휘두름이 아니라 fx 'hunterReload'로 내 읽는 곳 없음). `fxgame.js castGroup`이 그런 능력(`modePart`가 고른 것)에
  `part`를 달고, `swingFx`·`strikeFx`는 그때 이름 규칙의 공격 시작을 안 튼다(그 목록이 공식 목록 — 비어도).
  재발 방지: `test/render/haruka-shield-fx.test.js`(키트의 실제 사건을 dry 층에 — 기본·S1·S2·S3의 `ShieldOnly` 휘두름은 시전 없음, 스킬 중
  치료 공격은 그 모드 시작 이펙트).
- 확인: 단위 `test/render/skill-shot-alt-fx.test.js`(추출값, `altGroup`, 迷迭香 B 클립 → B 시전·`rosmon_attack_B_hit_01`, 仇白 저지 → 검 B만·원거리 →
  화살만), `test/render/attack-alts.test.js`. 이벤트 기록 골든: 위 다섯 명의 B/C 시전·명중이 더해지고 拉普兰德·银灰·断崖·伊内丝의 COMBAT 시전이
  저지 없는 판에서 빠짐(维娜·维多利亚 한 줄은 시나리오 난수 순서가 밀린 것). [화면 미확인: 실제 판에서 클립과 시전 이펙트가 같은 자식인지]

### 다른 필드 투사체 — 재능 화살·동전·되돌아오는 影哨·작살·밧줄 (2026-10-21, 이펙트 연결 전수 ①)

- 원인: 공격 모드의 첫 투사체도 스킬 프리팹의 `shot`도 아닌 투사체는 아무도 날리지 않았다. 寒芒克洛丝 재능 화살 `projectile_chr_kroos2_2`는
  시뮬이 치명을 착탄 때 굴려 꼬리를 고를 수 없었고(그 재능의 시전 `kroos2_attack_start_02`는 모드 시전 목록에 섞여 모든 일반 공격에 나왔다),
  琳琅诗怀雅 S3 끝 동전·伊内丝 S3 되돌림·歌蕾蒂娅 S3 捕网 작살은 키트 이벤트에 그릴 것이 없었고, 'atk'으로 나가는 작살의 밧줄 `_line`은 버려졌다.
- 클라(EN charpack·`[uc]projectiles.ab`):
  - 寒芒克洛丝: Default 모드의 `Body/Talents/1`은 `_isModeTalent` 1·`_probKey` prob인 공격 능력(`_projectileKey` `projectile_chr_kroos2_2` 18칸/s —
    꼬리 `kroos2_attack_trail_02`, `_effectsWhenHit` `kroos2_attack_hit_02`, `_castEffects` `kroos2_attack_start_02` 휘두름 시작, `_atkScaleKey`·stun) —
    클라가 그 확률로 공격 대신 이것을 시전한다. 스킬 모드(S1·S2·S2_Sub)의 재능은 버프 `kroos2_t_1[critical]`(ON_CALCULATE_DAMAGE Dice →
    AtkScaleUp·stun·`overrideEffectKey` `kroos2_attack_hit_02` 0.5 s) — 화살은 그 모드의 것, 피해 계산 때 굴림. 圣约送葬人의 `Talents/1`도 모드 재능
    (受选之人 추가 사격, 시뮬 `forceAttack` 'T.1').
  - 琳琅诗怀雅 S3: 공용 능력 `Others/Direction/CommonAbilities/RandomGold`(`_projectileKey` `projectile_chr_swire2_s_3` 8칸/s, `_randomOffset` 0.3,
    `_triggerDelta` 0.07 s, 선택기 `swire2_s_3[mark_to_enemy]`) — 꼬리 `swire2_skill_03_trail`, `_effectsWhenHit` `swire2_skill_03_hit_02`.
  - 伊内丝 S3: `projectile_chr_ines_guard_back`(10칸/s, `_maxHitNum` 블랙보드) — 꼬리 `ines_skill_03_label_trail_01`, 선 컴포넌트 `_mainEffect`
    `ines_skill_03_pullLabel_line_01`(`_useEndPointAsStartPos`), 지나며 친 적에게 `ines_skill_03_label_hit_01`, 닿으면 `_useTraceTargetWhenReach`로
    그녀에게 `ines_skill_03_getLabel_01`·`getLabel_range_01`.
  - 歌蕾蒂娅 S3 끝: `projectile_chr_glady_s3_3`(`_attachToMountPoint`, `_hookedStartPointType` 2 = Muzzle) — `_harpoonEffect` `glady_skill_03_line`,
    `_firstPartTime` 0.3 s 나가고 `_secondPartTime` 1 s 당겨 옴, `_effectsWhenReached` `glady_skill_03_range_05`, `_movingEffectsWhenReached` `_range_04`.
    `_range_04`는 머리가 돌아와 투사체가 멈출 때 `Effect.FinishMe`처럼 끝낸다(`zoneEnd`: 첫 시스템 멈춤, `_delayToFinish` 0.5초 뒤 사라짐) —
    2026-10-23(관리자 아레나 확인 「歌蕾蒂娅 S3 끝에 작살로 끌어온 회오리가 조금 오래 남음」)까지는 방출만 멈춰 10초 입자가 머리가 돌아온 뒤
    2초쯤 남았다. 뒤 아레나: 작살 시작 1.7초 뒤 입자 700 → 150(전엔 2.2초에도 450).
    - 捕网마다가 아니라 따라갈 적의 것 하나, 그 捕网이 멈출 때까지 (2026-12-14, 공식 클라에서 확인 — `SnsantSkill2ProjectileEffectBehaviour`
      `Init`·`_HarpoonInit`·`OnProjectileReached`·`OnTick`·`_DoEffectMovement`·`OnProjectileStop`, `NetCatcherProjectile.GetEffectFollowTarget`):
      시뮬은 잡힌 적마다 捕网을 하나씩 던지지만, 그리는 것은 「따라갈 적」(던질 때 잡힌 적 가운데 살아 있는 것의 차례대로 그녀의 저지 범위에 든
      첫 적, 없으면 가장 가까운 적)에 붙은 捕网 하나뿐이다 — 다른 捕网은 `_mainEffect`를 끄고 아무것도 안 만든다. 그 捕网은 닿을 때(던진 다음
      스텝, `AttachToTarget` `_immediatelyReach`) `_effectsWhenReached` `_range_05`와 `_movingEffectsWhenReached` `_range_04`를 捕网 자리
      (`firstPullBackDestination`, 땅)에 만들고, 줄 `glady_skill_03_line`은 그녀의 Muzzle에서 `_range_04`까지 이어진다. `_range_04`는 첫 부분
      (`_firstPartTime` 0.3초) 동안 그 자리에 있다가 둘째 부분부터 따라갈 적(그때마다 다시 고름 — 쓰러지면 다음 적) + FOUR_WAYS[그녀 방향] ×
      `_adjustRangeEffectOffset` −0.05로 가되, 그녀에게 전보다 가까워질 때만 옮긴다. 그 捕网이 멈추면(끝까지 당김·저지 범위에 듦·기절·침묵·
      그녀가 떠남, 그 적이 쓰러졌는데 다른 적이 살아 있으면 `_secondPartTime`만큼 더) 셋 모두 `FinishMe`. 잡힌 적이 없으면(빈 捕网) 아무것도
      안 그린다. 전에는 머리가 0.3초 나가 1초 그녀의 총구로 돌아오고 줄이 늘 1.3초였다. → 시뮬 `op-glady.js harpoonFollow`가 따라갈 적을 고르고
      'pull'에 잡힌 적 `foes`(차례대로)와 저지 범위 `br`(`PULL_STOP_RADIUS`)를 싣고, 그 捕网이 멈출 때 fx `netStop`을 낸다(`netToFront`의
      `onStop`; 닿을 때 그 적이 이미 쓰러졌어도 `netToFront`가 다른 적이 살아 있는 동안 남긴다 — 전엔 바로 멈췄다). 화면 `fxgame.js
      planHarpoon`이 따라갈 적을 매 프레임 같은 규칙으로 다시 고르고, `harpoonStop`이 셋을 끝낸다. 그 스텝 하나(닿기 전, 줄이 그 적 발에)는 안
      그린다. 재발 방지: `test/content/kits_t4.test.js` 「歌蕾蒂娅 S3: the 捕网 the screen draws is the one on its follow target …」(시뮬 사건),
      `test/render/skill-shot-load.test.js`·`talent-side-fx.test.js`(화면 쪽 문장). [화면 미확인]
    - 던진 그 스텝에 끊긴 捕网도 `netStop` (2026-12-14): 닿기 전(던진 다음 스텝) 기절로 채널이 끊기면(`linkcast.js stopLinked` → 붙는
      투사체를 자름) 공식은 `OnProjectileStop`에서 바로 `FinishMe`인데, 시뮬의 붙는 투사체(`projectiles.js attachShot`)에 잘릴 때 부를 것이
      없어 `netStop`이 안 나고 줄·`_range_04`가 화면의 상한(약 2.8초)까지 남았다. 이제 `attachShot`의 `onWipe`로 그 捕网의 `onStop`을 부른다.
      재발 방지: `test/sim/instant-cast.test.js` 「歌蕾蒂娅 S3 through the real match path: a 捕网 cut in the step it is thrown …」(실제 판 경로).
    - 울피아누스(`char_4145_ulpia`) S1 닻도 같은 클래스 (2026-12-14, 공식 클라에서 확인 — `projectile_chr_ulpia_s1`의
      `SnsantSkill2ProjectileEffectBehaviour`, 위와 같은 함수들): 닻은 잡힌 적마다 날지만 따라갈 적의 닻만 `_mainEffect`
      `ulpia_skill_01_trail_01`을 켜고(`OnProjectileBorn`), 줄(`_harpoonEffect`)은 없다. 그 닻이 닿으면(`NetCatcherMovement`, 초속 10칸)
      `_effectsWhenReached` `ulpia_skill_01_range_02`를 그 자리(땅)에, `_movingEffectsWhenReached` `ulpia_skill_01_trail_01`을 날던 꼬리의
      회전으로(`_initMovingEffectWithMainEffect` — 날던 것은 끔) 같은 자리에 만들고, 첫 부분이 없어(`_firstPartTime` 0) 곧 따라갈 적 +
      FOUR_WAYS[그의 방향] × −0.05로 그에게 가까워질 때만 옮기며, 그 닻이 멈추면 둘 다 `FinishMe`. 전에는 꼬리가 던진 자리까지만 날고
      `_range_02`는 그의 몸에 한 번이었다(닻이 끌려오는 그림 없음). → 시뮬 `op-ulpia.js skchr_ulpia_1`이 따라갈 적을 골라(글래디아와 같은
      `shared/shotFlight.js netFollow` — 화면도 이것으로 매 프레임 다시 고름) 'anchor'에 `foes`·`br`를 싣고 그 닻의 멈춤에 `netStop`(닻마다의
      멈춤음 kitHit `ulpia:s1stop`은 그대로); 화면 `fx/kitofficial.js` `anchor`의 `harpoon` { fly, init, … } → `fxgame.js planHarpoon`의
      줄 없는 갈래(날린 꼬리, 닿을 때 — 그 전에 멈췄으면 없음 — 닿은 이펙트와 움직이는 꼬리). 재발 방지: `test/content/kits_alt_t5.test.js`
      「乌尔比安 S1: the anchor the screen draws is the one on its follow target …」(시뮬 사건), `test/render/kit-event-fx.test.js`(계획),
      `talent-side-fx.test.js`(화면 쪽 문장). [화면 미확인]
  - 밧줄: 歌蕾蒂娅 S1 `projectile_chr_glady_s1`·崖心 `projectile_slchan_s1`/`_s2`의 둘째 선 컴포넌트(`_mainEffect` `_line`, `_throwEffect`)와
    `_linkDuration` 1 s, 溯光星源 S2는 따로 나가는 `projectile_chr_halo2_s2_link`(1000칸/s, `_onlyUpdateEnd`) [추정: 컴포넌트 클래스의 동작은 확인 안 함 —
    필드로 보아 쏜 이에서 날아가는 머리까지 이어지는 선].
- 고친 것:
  - 추출: `char_modes.py mode_parts` → 모드 `talentAtk[mode]` = { 'T.<n>': { cast, trail, hit } }(`Body/Talents/<n>`의 `_isModeTalent` 1 능력), 그
    이름은 모드 목록(cast·hit·trail)에서 뺀다. 전체 재추출 diff: 寒芒克洛丝(`kroos2_attack_start_02`가 Default 시전에서 빠짐)·圣约送葬人
    (`excu2_beidong_hit`이 일반 공격 명중에서 빠지고 T.1 사격의 것)뿐.
  - 시뮬: 모드 재능은 휘두름 시작에 고른다 — 훅 'swing'(`ai.js updateAlly`)이 `signal`을 정하면 'swing' 9번째 칸·그 'atk' 5번째 칸·그 피해의
    `dmg.signal`에 실린다(`docs/rules/sim.md` 「재능이 고르는 공격」). 寒芒克洛丝 키트가 스킬 밖 휘두름에서 굴림.
  - 렌더: `fxmap.js modePart`(신호의 재능, `replace`) → `fxgame.js castGroup`이 그 휘두름의 시전을 재능 것**만**(공격 대신 시전), `trailShot`이 재능
    꼬리, `attackHit`이 'atk' 신호의 재능 명중. 스킬 모드의 치명은 그대로 'crit' 표시.
  - 키트 이벤트(`render/fx/kitofficial.js`, 문법: 비행 `fly`에 `to`(유닛 필드마다, `gap` 간격, 착지 때 `hit`)·`from: 'point'`(그 점에서 오퍼레이터로)·
    `rope`·`pass`(지나는 유닛에), `harpoon` { out, back, moving }): 琳琅诗怀雅 'coin'(S3 끝, 키트가 동전마다 대상 `targets`를 보냄)·伊内丝 'beam'(키트가
    지나며 친 적 `hits`를 보냄; 그 전엔 절차 빔)·歌蕾蒂娅 'pull'(捕网, `range_05`는 작살이 닿을 때). `fxgame.js planShots`·`planHarpoon`.
  - 밧줄: `fxgame.js ropeLine` — `_line`을 쏜 이의 Muzzle에서 날아가는 머리까지, 착지 뒤 맞은 유닛까지 1 s(`_linkDuration`). 'atk' 스킬 투사체
    (`trailShot`의 스킬 `shot`)와 `skillShotOut`(崖心 S2 — 전엔 착지부터 프리팹 길이) 모두.
- [추정] 동전은 시뮬 피해가 한순간이라 그림만 0.07 s씩 늦게·비행 시간만큼 늦게 닿는다; 동전의 `_randomOffset`은 안 씀. 되돌아오는 影哨의 명중은 적이
  비행선에 비친 자리를 지날 때, 높이는 그녀의 명중점 높이. 작살 머리는 Muzzle 높이에서 땅으로 직선. 溯光星源의 연결은 그녀의 꼬리와 같이 날아감.
- 확인: 단위 `test/sim/talent-shot-events.test.js`(寒芒克洛丝 'T.1' 휘두름·화살·치명 1:1, 스킬 중엔 착탄 굴림, 동전 대상, 되돌림 `hits`),
  `test/render/talent-side-fx.test.js`(추출값, `modePart`, T.1 시전·명중, 동전 간격·착지 명중, 되돌림 지남·착지), `test/render/kit-event-fx.test.js`.
  이벤트 기록 골든: `kroos2_attack_hit_02`, `glady_skill_03_line`·`_range_04`·`_range_05`가 더해지고 圣约送葬人 일반 명중에서 `excu2_beidong_hit`이
  빠짐(나머지 두 줄은 시나리오 난수 순서). [화면 미확인: 꼬리·밧줄·동전·작살 모양과 시각을 공식 녹화와]

### 대상 쪽별 능력·뒤따르는 투사체 — 凯尔希·思衡托 S2 (2026-10-21, 이펙트 연결 전수 ②, CN 클라)

- 원인: S2 모드의 공격은 묶음(`_abilityConfigs`) 안의 두 능력인데 `char_modes.py`가 한 목록에 섞어, 적에게도 치료 투사체 꼬리
  (`kalts2_skill_02_trail_heal_01`)가 나가고 시전 `start_damage_01`·`start_heal_01`이 매번 둘 다 나왔다. 착지 뒤 따라 나가는 투사체의 표시도 없었다.
- 클라(charpack — 지금 EN 클라에도 있어 EN에서 다시 뽑음, 나머지 값은 CN 추출과 같음 — 와 CN `[uc]projectiles.ab`):
  `Modes/s2/Body/Attack/HealAlly`(Trigger `_targetSide` 1, 치료 대상 — `projectile_chr_kalts2_s2_heal`, `start_heal_01`)·`AttackEnemy`(Trigger `_targetSide` 2 — `projectile_chr_kalts2_s2_dmg`, `start_damage_01`). 두
  투사체 모두 착지(`ProjectileActionBehaviour` `_ev` ON_HIT_OBJECT)에 반대쪽 반을 `EmitProjectile`로 투사체 자리에서 쏜다: 피해 탄 → `_sub_heal`,
  치료 탄 → `_sub_dmg`(0.4 s, `_onlyCheckHitWhenStop`) — 그 `_effectsToTargetWhenStart`가 `indicator_damage_01`+`range_heal_01_delay` /
  `indicator_heal_01`+`range_damage_01_delay`(이름은 데이터 그대로).
- 고친 것: `char_modes.py mode_parts` → 모드 `sideFx[mode]` = { ally, foe } 각 { cast, trail, hit } — 공격 아래 자식 중 자기 Trigger가 한쪽만 고르는
  것이 양쪽 다 있을 때. 그 이름은 모드 목록에서 빠짐(diff: 凯尔希·思衡托 s2만). `fxmap.js modePart`(쪽, 더함) → `castGroup`이 휘두름의 대상
  (그 6번째 칸 — 돌아볼 대상, 없으면 지난 대상; 치료 탄은 'atk' 대상) 쪽 시전을, `trailShot`이 그 쪽 꼬리. 명중은 그대로 'aoe' 표시(`pickFx`, 시뮬
  `ally`)가 착지 이펙트 + 뒤따르는 투사체의 두 이펙트를 그 자리에.
- [추정] 시뮬은 두 반을 한순간에 내는데 클라는 둘째 반이 0.4 s 뒤(뒤따르는 투사체가 멈출 때). 시뮬 시간은 그대로.
- 확인: `test/render/talent-side-fx.test.js`(추출값, 적 → `start_damage_01`, 아군 → `start_heal_01`, 착지 세 이펙트). [화면 미확인: 실제 판]
- 2026-11-12: 자식의 트리거가 `<자식>/Trigger`가 아니라 묶음의 `_abilityConfigs` 항목(`_ability`·`_trigger`)에 있으면, 그 `_trigger`가 있는
  GameObject의 선택자 `_targetSide`로 쪽을 정한다(`char_modes.py mode_parts config_triggers`). 유키 마코토 S1 오르페우스 `HealAlly_Lt50Per`
  (`AdvancedSelectorWithinHpRatio` `_targetSide` 1)·`MagicAttack`(`AdvancedSelector` 2), 하루카 기본 공격의 치료·공격 — 옛·새 도구를 오퍼레이터
  398개(EN·CN)에 돌려 바뀐 것은 이 둘뿐. 명중도 쪽을 따른다: `attackHit`이 대상 쪽 자식의 명중만(없으면 없음 — 이름 규칙 대체 없음), 치료는
  `healHit`으로 같은 길. 그래서 하루카의 치료에는 공격 명중이 더는 안 나온다(공식에는 그 자식 이펙트가 없음).

### 버프 스택 수로 바뀌는 이펙트 — 스택 단계·최대 스택·회피 준비 (2026-10-21)

- 원인: 공식 버프 템플릿은 STACK 버프의 `overrideEffectKey`를 첫 스택부터 띄우고, `FilterByBuffStackCount`가 정한 수에 이른 순간 다른 효과의
  파생 버프를 만든다. 시뮬은 그 버프들을 클라에 알리지 않거나(`visible` 없음) 스택 수를 안 보내 아무것도 안 나왔다. 조사·표는 관리자 노트(스택 단계
  버프 이펙트, 2026-10-17).
- 클라(EN 버프 템플릿 `config/buff_template_holder.ab`, charpack):
  - 信仰搅拌机 T1 `rmixer_t1[attr_stack]` `rmixer_buff_01` — 그 프리팹의 `SwitchableEffectByBuffStackCnt`(`_stackCnt` 3, GE)가 3스택에 `rmixer_buff_02`로
    바꾼다(앞 것은 멈춤, 공식 클라). 琳琅诗怀雅 T1 `swire2_tr` 스킬 중 결제마다 `swire2_t_1[atk]` `swire2_buff_01_start`, `max_stack_cnt`에
    `[max]` `_01_start_02`. 阿斯卡纶 T1 적의 `ascln_t_1[debuff]` `ascln_buff_01`, 최대에 `[max_eff]` `ascln_buff_02`(1초마다 판정, 내려가면
    `FinishDerivedBuff`). 夕 T1 `dusk_t_1[atk]` `dusk_buff_03_start`, 최대(EQUALS)에 `[effect]` `_03_start_02`. 塞雷娅 T1 `demkni_t_1[stack]`
    `demkni_buff_01_self`. 妮芙 T2 최대(모듈 판 `nymph_e_002_t_2`는 `stack_cnt_check`)에 `nymph_t_2[atk][effect]` `nymph_talent_buff_02`. 洛洛 T1
    최대(EQUALS)에 `[effect_1]` `rockr_buff_01`.
  - 玛恩纳 解放者 특성 `mlynar_tr`: 초마다 `mlynar_tr_atk` 한 스택, 스킬 밖에서만 이펙트를 고침 — 1스택 `[a]` `mlynar_attack_01_buff_L_01`,
    `mid_stack_cnt`(20) `[b]` `_L_02`, `max_stack_cnt`(40) `[c]` `_L_03`, 아래로 내려가면 b·c 끔; 스킬 끝 `mlynar_s_cast` ON_BUFF_FINISH가 스택과 셋을
    함께 끝냄(S2 `[killmark]`가 있으면 그것만 — 스택·이펙트 유지).
  - 佩佩 S2 `pepe_s_2[attack_speed]`: 첫 시전은 `first_skill`만 지우고, 둘째부터 `cnt`(= `max_stack_cnt`에서 시전마다 1씩 줄임)로 `≤ 0` `[effect_3]`
    `pepe_buff_level_03` · `≤ 1` `[effect_1]` `_01` · 그 밖 `[effect_2]` `_02`; 스킬 끝에 `FinishDerivedBuff`. (데이터 `max_stack_cnt` 2: 둘째 시전 `_01`,
    셋째부터 `_03`, `_02`는 안 나옴.) 佩佩 S3: `Modes/S3/Body/Attack`의 `_activeBuffsToMainTarget` [`pepe_s_3_fx`, `pepe_s_3_range[active]`, …] — 앞의
    `pepe_s_3_fx`가 그녀의 `pepe_s3_range[atk]` 스택(이번 공격이 더하기 **전**)으로 주 대상 발밑에 `≥ max_stack_cnt` `_hit_range_03` · `≥ 2` `_02` ·
    그 밖 `_01`(`_constDirection` UP) [추정: 목록 순서대로 적용].
  - 회피 준비: 赤刃明霄陈 T2 `chen3_t2[timer]`가 `stack_time`에 `chen3_buff_start_01`(CreateEffect)·`[evade]` `chen3_Shield_buff_01`(Evade에 끝)·회복의
    `chen3_Shield_buff_02`; 蒂比 `tippi_t[evade]` `tippi_buff_01`(Evade에 끝).
- 고친 것: 키트가 그 버프를 `visible`로 만들고, 스택 수가 바뀔 때마다 fx 'stacks' { id, buff, n, max, mid? }(`max`·`mid`는 키트가 읽는 공식 블랙보드)를
  보낸다(泥岩·卡涅利安과 같은 길). `fxstatus.js STACK_FX` 항목이 [from, spec, below?] — `from` 이상(이고 `below` 미만)일 때 켬, 경계에 `'max'`/`'mid'`
  (그 이벤트의 값, 없으면 안 켬); 키 끝 `:<id>`(阿斯卡纶 적용자별)는 떼고 찾음. `UnitView.onStatusCount`가 `max`·`mid`를 함께 둠.
  - 키: `rmixer:t1`(01은 3 미만만)·`talent:swire2_buyer`·`ascln:judg:<id>`·`dusk:realm`·`saria:suit`·`nymph:key`·`rockr:rock`·`trait:libratorRamp`
    (해방자 램프를 공식처럼 초 = 스택으로 환산: `n` = 램프 ÷ (최대 ÷ `max_stack_cnt`), 모듈 시작 +100 %는 20스택; 玛恩纳 S2가 지킨 램프도 다시 보냄).
  - 佩佩 S2 `pepe:rage`(둘째 시전부터의 버프)에 단계 `fxTag` 1/2/3 → `KEY_FX` 함수. 佩佩 S3는 공격마다 'stacks' { buff 'pepe:tremor', n: 이번 전
    스택, max, tgt: 주 대상 } → `kitofficial.js stacks.pepe`가 `tgt`에.
  - 赤刃明霄陈 `chen3:evade`(쥔 동안, 다시 배치되면 다시 켬)·蒂比 `tippi:evade`(준비된 순간부터 피해가 가져갈 때까지) → `KEY_FX`; 赤刃明霄陈의 순간 둘은
    새 키트 이벤트 'evadeReady' → `kitofficial.js`(대체 그림 없음 `a: 'none'`).
  - `fx_coverage.py`: `SwitchableEffectByBuffStackCnt` todo → hand(信仰搅拌机만).
- 안 한 것: 阿斯卡纶의 `[max_eff]` 판정 주기(1초)는 안 따름 — 스택이 바뀌는 순간. 赤刃明霄陈의 쥔 회피는 시뮬처럼 퇴각에도 남는다.
  (蒂比 회피 준비는 2026-10-31부터 공식 그래프대로 — 배치 뒤 `stack_time` 초에 켜지고, 피하지 못한 피해에는 남음: rules/sim.md 「오퍼레이터 시점·차례 묶음 B」.)
- 확인: 시뮬 `test/sim/stack-buff-fx-events.test.js`(키트마다 'status'·'stacks' 수와 경계, 佩佩 S2 단계, S3 `tgt`, 'evadeReady'), 렌더
  `test/render/stack-buff-fx.test.js`(구간·`max`/`mid`·적용자 키·단계·회피 준비·佩佩 S3 명중 단계). 골든: 표시 이벤트 수(`status`·`fx`·`stacks`·
  `evadeReady`)만; 이벤트 기록 골든 + 줄만(첫 단계들, 信仰搅拌机 `_02`, 佩佩 S3 `_01`~`_03`, 赤刃明霄陈 셋, 蒂比). Windows Chrome 디버그 아레나(정예,
  오류 0, 전투 시계로 첫 재생): 信仰搅拌机 `_01` 2.0 s → `_02` 4.2 s, 佩佩 S3 `_01`·`_02`·`_03`, 佩佩 S2 둘째 시전에 `pepe_buff_level_01`, 玛恩纳
  `_L_01`·`_L_02`(모듈 시작 +100 % = 20스택이라 배치 즉시), 赤刃明霄陈 8.3 s에 셋, 蒂比 `tippi_buff_01`, 塞雷娅 21.7 s, 琳琅诗怀雅 S3 `_01_start`, 阿斯卡纶
  `_01`·`_02`, 洛洛 `rockr_buff_01`. [화면 미확인: 실제 판, 공식 녹화와 모양·자리 — 夕·妮芙·琳琅诗怀雅의 최대 단계, 玛恩纳 `_L_03`은 아레나에서 안 봄]

### 안 나오던 공식 이펙트 메우기 — 얼린 보호 목표·전투 독수리·S3_End 시전·待投放 표시·운반선 표시·저장 에너지 (2026-10-21, 이펙트 묶음 D)

바인딩이 없어 렌더가 한 번도 틀지 않던 공식 이펙트. 클라 필드를 찾아 키트 이벤트(`render/fx/kitofficial.js`)·`fxgame.js`·`modes.json`에 이었다.

- **圣聆初雪 S2 얼린 보호 목표**: 토큰 `token_10058_sbell2_icetgt`(EN `pkgrps/btl_pfb_tokens_4.ab`)의 `Modes/Default/Body/GeneralAbilities/Effect`가 INFINITY
  버프 `icetgt_a[effect]`(`overrideEffectKey` `sbell2_tile_frozen`)를 들고, 그 템플릿의 ON_OWNER_FINISH가 `CreateEffect sbell2_tile_defrost`(TARGET =
  토큰). → 키트의 'summon'에 `token`을 싣고 `kitofficial.js summon.sbell2` = 토큰 위 `sbell2_tile_frozen`(그 유닛의 'die'까지) + 새 문법 `end`(그 유닛이
  'die'할 때 선 자리에 한 번 — `fxgame.js unitEndFx`). 얼음 마름모(`units.js ICE_TOKENS`)는 그대로.
- **凛御银灰 S3 전투 독수리**(공식 클라): S3 모드 공격의 `_activeBuffs` `svash2_s_3[trigger_self]` → `skchr_svash2_3/BirdAttack`의 `svash2_s_3[bird_on_self]` →
  `Nodes.Svash2EmitProjectileFixedDirection.Execute`가 `projectile_chr_svash2_s3_bird_self`를 그(`_startPositionType` BUFF_OWNER)에서 range_id
  상자의 첫 적(`_GetTargetMountPoint`) 쪽으로 `emit_count`칸(블랙보드에 없으면 3.0 — 클라의 기본값) 쏜다(10칸/s, `_lifeTime` 0.3 s).
  그 `Svash2ProjectileEffectBehaviour`(`Init` · `OnProjectileBorn` · `_CreateAlignToProjectileEffect` · `OnTick` ·
  `OnProjectileStop`): `_useTargetAsMountPoint`가 없으면 출발점의 발 마운트에 `_effectsAlignToProjectileDirection`을 출발 → 목표 방향으로 만들고
  (`…WhenDirRight`가 있고 그 방향 x > 0이면 그 목록), 투사체가 멈출 때 `FinishMe`. → `fxgame.js svashBird`: S3(스킬 3번) 중 그의 'atk'마다
  `svash2_skill_03_trail_02`를 그에게 대상 쪽으로 0.3 s, 그 뒤 프리팹 `finish`. [추정: 첫 적 = 공격 대상, 시뮬 타격 순간에]. 다른 오퍼레이터 위
  독수리(`BirdAttack_Ally` → `projectile_chr_svash2_s3_bird`, 오른쪽 `_trail_right_01`·그 밖 `_trail_left_01`)는 독수리가 카드(오퍼레이터)에 앉는 공식
  기능이 시뮬에 없어 안 나온다. 칼날(`tip` 노드가 루트 +y로 미끄러짐)이 대상 쪽으로 가는 것은 루트를 돌리는 ANY_DIR(위 「방향」, 2026-10-23) —
  그 전엔 늘 판 위쪽으로 날았다. [화면 미확인: 아레나·실제 판에서 칼날이 적 쪽으로]
- **琳琅诗怀雅 S3 끝 `S3_End` 모드**: 스킬 끝(`swire2_skill_3` ON_BUFF_FINISH SwitchMode)의 `Modes/S3_End/Body/Trigger`(`Skill_3_End`)가 ON_CAST_START에
  `swire2_skill_03_start_03`·`_start_03_02`·`swire2_skill_03_range`(`_useFourDirectionalFace`)를 시전 — 동전이 없어도. → `kitofficial.js coin.swire2`가
  'coin' { skill 'swire2_3' }에 새 문법 `cast`(`fxgame.js play` — 그 오퍼레이터의 시전처럼, `turn` 적용)로 셋을 튼다 [추정: 프리팹 길이만큼 —
  클라는 그 행동의 ON_CAST_END에 끝냄].
  판에서는 안 나옴(관리자 결정 2026-10-22): 이 모드에서 S3는 닫히지 않아 키트가 S3 끝 'coin'을 보내지 않는다 — 이 셋과 위 `RandomGold` 동전은 렌더 연결만 남음(`sim.md` 「琳琅诗怀雅 S3」).
- **凯尔希·思衡托 S3**(CN 버프 템플릿·`[uc]skills.ab`): `kalts2_s_3[on_token_born]`이 `S3OperatorSelector`가 고른 오퍼레이터에 `kalts2_s_3[withdraw]`를
  거는데 그 ON_BUFF_START가 `CreateEffect kalts2_skill_03_teleport_02`(BUFF_OWNER). → 'kalts2Takeoff'에 `picks`(시뮬 `withdrawPicks`), `kitofficial.js`가
  각자에. 머리 표시: S3를 고르면 그 스킬의 `_extraAbilities` `skchr_kalts2_3/Indicator`가 `kalts2_s_3[indicator]`(0.1 s마다)로 — 그녀가 모드 2
  (`s3_transporting`)가 아니고 카드가 RESPAWNING이 아닐 때 — 선택기의 대상에 `[indicator_fx]`(0.1 s) → `[indicator_fx][fx]`
  `kalts2_skill_03_indicator_head_01`(0.15 s마다 `[indicator_fx]`를 확인해 끝). → 시뮬 새 fx 'kalts2Mark' { ids, off }(S3를 골랐을 때 0.1 s마다 계산,
  바뀔 때만; 비행 중 [추정: 이륙 클립은 아직 모드 s3]·자리에 없을 때 비움) → `kitofficial.js`가 대상마다 slot(새 문법 `unit`: id 하나), 'die'에 끝.
- **克莱门莎 S2 운반선 표시**(CN 버프 템플릿): S2 모드 GeneralAbilities `EmitProjectile`의 `clemnt_s2[emit_projectile]` 시작이 그녀에게 `[mass_not_full_effect]`
  `clemnt_skill_02_mark_01`, 태운 질량이 `max_passenger_mass`에 이르면(`[sync_passenger_info]`) 그것을 끝내고 `[mass_full_effect]` `_mark_02`, 운반선이 멈출
  때(트리거) 둘 다 끝. → 'anchor'에 `_mark_01`(멈출 시각까지), 시뮬 새 fx 'cabinFull'(남은 무게 0이 되는 순간 한 번)에 `_mark_02`로, 'tide'에 끝(`fxgame.js
  cabinMark`).
- **秘术师 저장 에너지**(upstream #633 — 숫자 표시 PR #636은 안 받음, 관리자 결정 2026-10-15; 공식 클라): charpack `Trait/ChargableAttackGroup`의
  MultiChargeUberEffectEmitter — `OnEvent`가 색인을 `GetChargeTimes()`로 두고 저장 행동 중이면 `CreateChargeEffects`가
  `_chargeEffectGroups[색인]`을 틀며, ChargeEffectOptions(`CreateEffect`)는 만든 것을 들고 있다가 `ClearChargeEffects`: 저장이 아닌 공격이
  대상에 시전할 때(`OnCastOnTarget` — 방출) 또는 ON_DETACHED. 深靛: [0] `indigo_attack_charge_02`(SpecialPoint 1) · [1] `_03` · [2] `_04` · [3] `_05`
  — 저장 투사체가 나가는 자리 `_mountPointForProjectiles` [6, 8, 9, 5]와 같은 순서. 색인은 저장 전 개수다(2026-11-06, 공식 클라에서 확인: 공격이 ON_SPELL_ON을 보낸 뒤 `Charge`·`AddChargeTimes`). 저장 능력 각자의 그룹은
  `indigo_attack_charge_01_start`(ON_CAST_START). → `char_modes.py charge_effects` → `modes.json charge` { hold, cast }(EN 전체 재추출: 深靛만),
  'mysticStore'에 `n`(지금 개수), `fxgame.js chargeStore`가 `cast` + `hold[n − 1]`을 들고 그 유닛의 다음 'atk'(`chargeRelease`)·'die'에 끝. 정예 4개째는
  `_05`(SPECIAL 0).
- **덤 — 卡涅利安 `billro_beidong_buff_03`·蜜蜡 `beewax_buff_01_start`(출처 찾음)**: 둘 다 기본 모드(`Modes/Default`, 卡涅利安은 `S1_Enhance`도)의
  `_generalAbilities` 버프 `overrideEffectKey`(阵法术师 특성 — 스킬 밖 방어). 그 능력이 `Body/GeneralAbilities/` 밖(`Modes/Default/Trait_Eff`, 蜜蜡은
  `Modes/Default` 자신)에 있어 `char_modes.py`가 `attach`로 안 읽었다 → 같은 날 붙임: 아래 「기본 모드 attach」(관리자 결정 2026-10-21).
- 확인: 시뮬 `test/sim/kit-mark-fx-events.test.js`(picks·'kalts2Mark' 켜고 끔·S1/S2 없음, 'cabinFull' 한 번·안 참, `n` 1~4), 렌더
  `test/render/kit-marks-fx.test.js`(추출값, 계획, dry 레이어 여섯). 골든: diy-009 `kalts2Mark` 13·diy-010 `cabinFull` 1(표시 이벤트 수만); 이벤트 기록 골든 + 줄만.
  Windows Chrome 디버그 아레나(정예, 오류 0): 凛御银灰 S3 `trail_02` 31번(명중과 함께), 琳琅诗怀雅 S3 끝 셋 + 동전, 克莱门莎 `_mark_01`·소용돌이, 그리고
  아레나가 못 만드는 순간은 시뮬 이벤트를 넣어(深靛 저장 셋 → `_02`~`_04`, 凯尔希·思衡托 표시·`teleport_02`, 圣聆初雪 `frozen` → 'die'에 `defrost`).
  [화면 미확인: 실제 판 — 공식 녹화와 모양·자리, 克莱门莎 `_mark_02`]

### 재능 버프·시전 이펙트 — 재능이 거는 버프와 시전 순간 (2026-10-16, 이펙트 연결 전수 묶음 3)

- 원인: 재능의 버프 이펙트(`overrideEffectKey`)·시전 이펙트(`_castEffects`)·오라 이펙트(`_effects`)를 아무도 안 틀었다. 시뮬은 재능 버프를 클라에
  알리지 않거나(`visible` 없음) 그 순간 이벤트가 없었다. 후보는 이펙트 연결 전수(관리자 노트)의 「재능 버프·시전」 20개.
- 클라(EN charpack `Talents/N`, 버프 템플릿): 이벤트 번호 — 버프 `ON_BUFF_START` 0 · `ON_BUFF_FINISH` 1 · `ON_BUFF_TRIGGER` 2 · `ON_TARGET_KILLED` 9 ·
  `ON_TAKE_DAMAGE` 10 · `ON_OUTPUT_DAMAGE` 11 · `ON_ABILITY_SPELL_ON` 18 · `ON_OTHER_BUFF_START` 36; 능력(`AbilityStandard.Event`, `_castEffects`
  `_startEvent`/`_endEvent`) `ON_CAST_START` 2 · `ON_CAST_END` 3 · `ON_SPELL_ON` 4. `lifeTimeType` 1 LIMITED · 2 INFINITY.
- 고친 것 — 세 길:
  - **상시**(배치 동안 조건 없이, `fxmap.js TALENT_ALWAYS` → 「상시 능력 버프」의 `alwaysOn`): 블레미샤인 仁慈 `blemsh_t_2`(INFINITY, 자기) `blemsh_buff_01_start`,
    비르투오사 无词哀歌 `cello_t_1` `cello_buff_01`, 퍼퓨머 熏衣草 `_passiveBuffs` `flower_t_1[eff]` `flower_buff_01_range`, 비나 빅토리아 诸王的叹息
    AuraAbility `_effects` `siege2_buff_01`.
  - **시뮬 버프 = 클라 버프**(`visible: true` → 'status' 이벤트 → `fxstatus.js KEY_FX`, 높이는 프리팹 자신의 `_spawnLocation`: `OWN` — 특수점
    `sp0`·`sp1` 포함, `fxgame.js playStatus`가 `lifted`로): 에이야퍄들라 더 크비트 아스카 氤氲 `agoat2_t_1` 치료받은 아군에 `agoat2_recover_01`(지속
    `duration`), 패신저 机理分析 `pasngr_t_1[enhance]` 적에 `pasngr_beidong_buff_01`, 언더플로우 T1 `udflow_t_1` 적에 `udflow_debuff_01`, 로즈몬티스 感知稳定
    `rosmon_t_2` 그녀와 고른 术师에 `rosmon_buff_01_start`, 인사이더 火力支援(정예) `inside_t_1[active]` 고른 라테라노 아군에 `inside_buff_01_start` —
    인사이더가 떠나면 꺼짐(`_removeBuffWhenAbilityDetached`), 시 点睛 `dusk_t_2[spawn]` 배치부터 소환까지 `dusk_buff_04_start`(sp0), 아스트젠 더
    라이트체이서 数据建模 `halo2_t_2[fx]` `halo2_talent_01` 배치부터 층이 다 찰 때까지 → `[full]` `halo2_talent_02`, 텍사스 디 오메르토사 剑术 `texas2_t_2`
    `texas2_buff_01_start`(첫 처치 `ON_TARGET_KILLED`에 끝)·传统 `texas2_t_1[recast_effect]`·`[recast_effect_02]` `texas2_buff_02_start`(sp0)·
    `_02_start_02`(sp1) 첫 처치 재시전까지. 적용자마다 따로인 키(`…:<id>`)는 끝 번호를 떼고 찾고, 버프 하나가 프리팹 여럿이면 목록.
  - **시전 순간**(키트 이벤트 → `kitofficial.js`): 카넬리안 生命之餐 스킬 시작 회복 'talent' `meal` — `Billro_Heal_Self`/`_Enhance`의 oneshot
    `_castEffects`(ON_SPELL_ON) `billro_beidong_buff_01`, 충전 다 찬 시전 `_02`(짝은 컴포넌트의 `m_GameObject`로 확인: `Billro_Heal_Self`와 같은
    GameObject의 시전 컴포넌트가 `_01`, `Billro_Heal_Self_Enhance`(`billro_t_1[enhance].`)와 같은 것이 `_02`);
    백파이프 精密填弹 'talent' `splash` — `bpipe_t_1` SplashDamage의 `_createEffect`(블랙보드 `effect` `bpipe_attack_02_hit`)를 강화 타격의 추가
    피해를 받은 적에(2026-10-16부터 공격 대상이 아니라 일반 명중은 안 겹침, rules/sim.md 「风笛 精密填弹」); 그노시스 殊途同归 'kitHit'(배치 10초 뒤) — 감싸는 능력 `gnosis_t_2_buff`의 `_castEffects` `gnosis_beidong_buff`(ON_CAST_START → ON_CAST_END)를
    배치 동안(그 능력이 `_isInfinity`라 `ActiveAbilityWrapper._GetLifeTime`이 블랙보드 `duration` 대신 무한을 돌려주고, 감싼 능력은
    `OnCastEnd`에야 떼짐 — 시전이 배치 동안 안 끝남. 이펙트 자체는 프리팹 `_maxLifetime` 2 s에 끝남 — 2026-10-27 「붙는 지점 크기·멈춤·끝 시간」); 블레이즈 디 이그나이팅 스파크 S2 불 붙은 칸 'burnTiles' `cells` [[x, y, 1|0]] —
    `Modes/S2/Body/Talents/3` DoTile(AttachListenerToTileAbility)의 `_effectSettings` `blaze2_skill_02_hit_plot`(castedTimeThreshold 1)을 칸마다, 스킬
    끝(능력 떼짐: `AttachListenerToTileAbility.OnDetached`가 `_ClearEffects`로 넘어감)에 모두 끔. 근거는 2026-10-14 EN 클라.
- 텍사스 디 오메르토사 S3 창 (2026-10-21, 이펙트 묶음 E, EN `[uc]skills.ab`·charpack·버프 템플릿): S3 `skchr_texas2_3`의 시작 능력 AppearSwordRain이
  즉시 버프(lifeTimeType 0) `texas2_s_3[create_no_effect_02]`를 걸어 그 ON_BUFF_FINISH에 `texas2_s[no_effect_02]`(INFINITY)를 만들고, ModeWithSwordRain의
  `texas2_s_3`(수명 `duration`)가 끝날 때 `[finish_no_effect_02]`가 지운다. 재능 버프 `texas2_t_1[recast_effect_02]`(Talents/1, `triggerInterval` 0.1·첫
  대기 없음)는 트리거마다 기절(STUNNED)이면 `_02_start_02`를 그리는 파생 버프를 만들고, 아니면 `no_effect_02`가 있을 때 그 파생 버프를 끝내고(FinishMe) 없을 때
  만든다 → `fxstatus.js KEY_FX 'texas2:recast'`가 S3가 켜져 있고 기절이 아니면 `_02_start_02`를 빼서 끝낸다(statusOff, 끝 이펙트 `finish`), 창이 닫히면
  다시 튼다. (공식은 0.1초마다 판정, 첫 판정은 대기 없이 — 우리는 그 틱에 바로라 최대 0.1초 차이). 확인 `test/render/status-buff-fx.test.js`.
- 안 한 것: `pasngr_beidong_buff_02`·
  `billro_beidong_buff_03`·`wang_birth_02`는 클라 참조 없음. `common_ resistance_01`은 이미 `SOURCE_FX resist`(이름 안 공백 때문에 집계 오탐).
- 확인: 시뮬 `test/sim/talent-fx-events.test.js`(키트마다 'status' 켜짐·꺼짐, 'talent'·'burnTiles'), 렌더 `status-buff-fx`(키 → 프리팹, `OWN`, 아이콘
  없음)·`common-ability-fx`(`TALENT_ALWAYS`)·`kit-event-fx`(새 규칙). 골든: 표시 이벤트 수(`status`·`fx`·`talent`·`burnTiles`)만. Windows Chrome
  디버그 아레나(관리자 노트의 확인 스크립트, FxInstance 첫 update로 프리팹 수, 오류 0): 블레미샤인 `blemsh_buff_01_start`·비르투오사 `cello_buff_01`·
  퍼퓨머 `flower_buff_01_range`·비나 빅토리아 `siege2_buff_01`·아스트젠 더 라이트체이서 `halo2_talent_01`·시 `dusk_buff_04_start`·텍사스 디 오메르토사
  `texas2_buff_01_start`·`_02_start`·`_02_start_02`·그노시스(10초 뒤) `gnosis_beidong_buff` 각 1, 카넬리안 충전 시전 `billro_beidong_buff_02` 1, 블레이즈
  디 이그나이팅 스파크 S2 `blaze2_skill_02_hit_plot` 1(움직이지 않는 샌드백 한 칸). 에이야퍄들라 더 크비트 아스카·패신저·언더플로우·로즈몬티스·인사이더·
  백파이프는 단위 시험만. [화면 미확인: 실제 판, 공식 녹화와 모양·자리]

### 驭械术师 드론 — FunnelEffectEmitter (2026-10-16, 이펙트 연결 전수 묶음 3, 공식 클라에서 확인)

- 원인: 쉐라·락락·라플란드 더 데카덴차·至简의 드론(浮游单元)이 안 보였다 — 드론은 그녀 몸의 이펙트이고, 그 이펙트를 내는 `Funnel*` 능력과 그 이미터를 아무도
  읽지 않았다. 드론 탄(`projectile_chr_kjera_funnel`·`_rockr_funnel` …)의 꼬리·명중도 안 나왔다(그녀 자신의 탄만).
- 클라: `FunnelEffectEmitter.OnEvent` — ON_ATTACHED에 `_idleEffect`(뒤를 보면 `_idleBackEffect`로: `_UpdateIdleEffect`),
  ON_CAST_START에 `_disappearEffect` + 대기 일시정지(`_setActiveFalseWhenPause`면 숨김), ON_ATTACK_FINISH에 `_appearEffect` + 재개, ON_DETACHED에 끝.
  `_PlayEffect`는 그녀 위치에 그녀 방향으로 만든다(프리팹이 특수점 SPECIAL_0~2 = 드론 뼈를 따라감). 이미터가 없는 기본 모드의 드론은 그 모드
  `Effect` GameObject의 버프 모습(쉐라 `kjera_token_default`, 락락 `rockr_token_01`, 至简 `malist_drone`). 공격마다 `Funnel` 능력이 드론 탄을 쏜다
  (`_mountPointType` 5·6 = 드론 자리, 쉐라·락락 기본 `_speed` 10). 라플란드 더 데카덴차는 공격 능력이 `_funnelActions` 3기를 거느리고 드론 공격 끝은 탄이
  사라질 때(`_waitForProjectileInvalid`).
- 고친 것: `char_modes.py funnel_entries` → 모드별 `funnels[mode]` = [{ idle, back, hide, show, over, off, proj, from, speed, trail, hit, wait }…]
  (`hit`에 `_effectGroups[0]`, 그 뒤 묶음은 `seq`로 차례로 — 아래 「잠금」, 공식 클라에서 확인; 전체 재추출 diff: 이 키만, 쉐라·락락·至简·라플란드 더 데카덴차). `fxgame.js droneIdle`: 배치·스킬
  켜짐/꺼짐마다 지금 모드의 대기 루프(뒷모습은 SwitchableBackEffect 전환 장치 `backSw`), `droneShot`: 'atk'마다 퇴장 이펙트 + 대기 멈춤(`off`면
  숨김) → 드론 탄 꼬리를 드론 자리에서 대상까지, 닿을 때 명중, `wait`면 그때(아니면 0.2초 뒤) 등장 이펙트 + 재개. 같은 순간의 공격은 다음 드론(쉐라
  S2 두 고정). 라플란드 더 데카덴차 일반 공격(기본·S1 모드)은 활성 드론 전부 — 수는 1 + S1 패시브 + 头狼 3단계(시뮬 `profile.hits`, 'talent' alpha
  `stage`). 2026-10-21 공식 클라에서 확인(이펙트 묶음 E): `MultiFunnelsNormalAttack.UpdateActiveCntIfAdded`(`DoSetData`도 같은 식) =
  min(`_funnelActions` 수, 1 + 능력 블랙보드 `cnt` + `MultiFunnelExtraActiveCntAbility.GetExtraFunnelActiveCnt(능력 이름)`), 그 추가는 버프 노드
  `AddFunnelAbilityActiveCnt`(Execute — 붙어 있는 능력에는 `RuntimeAddActiveCnt`로 바로도) — `whitw2_s1[passive]` M0·M1 +1, `whitw2_t[extra_ability]`의
  세 번째 트리거 M0·M1·M2·WolvesDispersed +1. `cnt`는 M0_1·S1 `attack@cnt` 0, S2 3, S3 2, `_funnelActions`는 M0·M1 3, M2 6, S3 4 → 시뮬의 일반 공격·S2·S3
  수와 같고 렌더 `funnelCount`도 그대로 맞다.
- 퇴장 시점 (2026-10-21, 이펙트 묶음 E, 공식 클라에서 확인): 드론의 ON_CAST_START는 드론 능력 자신의 것이고, 그 능력은 그녀의 공격이 `DoCastOnTargets`에서
  자기 탄(`RangedAttack.DoCastOnTargets`) 다음에 `CastToTarget`으로 시전한다 — `MultiFunnelsNormalAttack.DoCastOnTargets`(활성 수만큼)·
  `MultiFunnelRemoteAttack.DoCastOnTargets`(아직 잠그지 않은 것만 `MultiFunnelTrait.SetFunnelActive`). 쉐라·락락 S2 Attack도 `_funnelActions`를 가진
  이 꼴이다. 그래서 퇴장 = 그녀의 타격 순간 = 시뮬 'atk' — 지금 그대로 맞다(「클라는 휘두르기 시작」은 드론 능력 자신의 휘두르기였다).
- [추정]: 등장은 `wait` 없으면 0.2초 뒤(숨는 드론은 지금 모두 `wait`), `speed` 없는 탄은 10칸/초.
- 명중 무작위 자리 (2026-10-21, 이펙트 묶음 E, 공식 클라에서 확인): `FunnelHitEffect.OnPlay`가 이펙트를 맵 평면의 무작위 방향
  (`RandomUtil.RandomDirectionV2`: x·y 각 `Random.value`×2−1을 정규화)으로 `Effect.Behaviour.FaceTo`하고, 위치를 `RandomVector3(_randomRange)`
  (축마다 `Random.Range(−r, r)`)만큼 월드에서 옮긴다. 루트에 이 스크립트가 있는 추출 프리팹 5개: 쉐라 S2 `kjera_token_skill_02_hit_F_L_01`·`_02`·
  `_F_R_01`·`_02`(0.2, 0.05, 0), 루멘 S2 `lumen_skill_02_hit`(0 — 방향만). `fx_extract.py funnel_hit` → 프리팹 `jitter`, `FxInstance`가 무작위 방향으로
  `faceTurn`(FLIP_TWO_SIDE면 반반 뒤집힘)·Unity 월드 그대로 오프셋(`Math.random` — 클라도 표시용 `UnityEngine.Random`). `fx_coverage` todo → 읽음.
  확인 `test/render/funnel-hit-fx.test.js`.
- 잠금 (2026-10-16 묶음 3 재점검, 공식 클라에서 확인): 처음엔 쉐라·락락 S2와 라플란드 더 데카덴차 S1·S2 드론이 'atk'마다 숨었다 나타나 깜빡였고, 그녀의
  일반 공격 드론은 날지 않는데 거리÷10만큼 늦게 물었다. 클라의 이 탄들은 이동이 AttachToTarget(틱마다 대상 위치에 둠, 날지 않음)이고,
  S1·S2·쉐라·락락 S2는 SimpleProjectile `_hitNumType` INFINITY(LifeType 2)라 대상에 붙은 채 공격마다 맞히다 대상이 사라지거나 스킬이 끝날 때(`_stopWhenSourceInvalid`)
  끝난다 — 그때 ON_ATTACK_FINISH(`_waitForProjectileInvalid`)로 등장. 일반 공격 탄(`whitw2_funnel_1~3`)은 맞힌 뒤 `_delayAfterReached` `_delayTime` 0.5초를 더
  산다(OnTick: CheckReached 뒤 `EnsureLifeTime(_delayTime)`). 명중은 `SequenceEffectBehaviour.OnHitTarget`이 맞힐 때마다 새로 만들고
  `_effectGroups`의 다음 묶음으로 넘어간다(끝 뒤 0으로) — 쉐라 S2 `_F_L_01`/`_02`, 락락 S2 왼쪽/오른쪽, 과부하 중엔 `_overloadGroups`; 잠금 탄의 명중은
  `_clearHitEffectOnStop`으로 탄과 함께 끝. 고친 것: `char_modes.py funnel_entries`에 `attach`·`delay`·`lock`·`seq`·`overSeq`(전체 재추출 diff: 이 셋의 `funnels`만),
  `fxgame.js droneShot`은 `attach`면 꼬리 없이 바로 명중·`delay` 뒤 등장, `lock`이면 드론별 잠금(`droneLock`: 같은 대상이면 명중만, 다른 대상이면 이전 잠금을
  끝내고 다시 숨김, 대상이 사라지면 등장 `droneBack`); 같은 순간의 공격은 그 대상을 이미 잠근 드론 → 빈 드론 순. 락락 과부하는 kitofficial `overload` 계획의
  `skillFlag` 'overDrones'(스킬 끝에 지움). [추정: 스킬 끝에 잠긴 드론의 등장 이펙트는 안 틂(모드가 바뀌며 새 모드 대기로 다시 시작)]
- 멈춘 대기 드론은 숨는다 (2026-10-21, 관리자 확인 「쉐라 S2 드론이 그녀에게 그림처럼 고정되어 보임」): 시전 시작의 대기 멈춤
  (`set_isPaused`)은 `ParticleEffect.OnPausedUpdated`가 주 입자 시스템의 GameObject를 끄는 것이고, 드론 대기 프리팹은 모두 그림 전부가 그
  노드 아래다(`mainPs` — 쉐라 F·B·기본·락락·至简 2 `fixed`, 라플란드 더 데카덴차 4 `wolf (1)`). 우리는 `_setActiveFalseWhenPause`(`off`)일 때만 숨겨
  쉐라 S2 드론이 잠긴 동안 그녀 몸에 멈춘 채 보였다 → `fxgame.js holdDrone`: 멈춤이면 숨김. 적 옆의 드론은 잠금 명중 `_F_L_*`/`_F_R_*` 자신이
  그린다(`token` 노드의 머리·꼬리 메시와 꼬리, 클립이 0.5초에 나타나 대상 옆 −0.51·0.33에서 떠 있음; 탄 `projectile_chr_kjera_funnel_s2_*`은
  `_mainEffect` 없음, `Body`는 빈 Transform — 직접 확인). `SequenceEffectBehaviour.OnHitTarget`은 맞힐 때마다 새로 만들고 앞의 것을 끝내지 않는다
  (탄이 멈출 때 `_clearHitEffectOnStop`) — 우리도 잠금 동안 쌓인다. 명중 이펙트는 저절로 안 끝난다: 루트 `_maxLifetime` −1이고 빛 둘(`ray_add_01`·`caiguang`)이 반복 입자라
  `_CheckIfAlive`의 「입자가 다 죽으면 끝」이 오지 않음(2026-10-31, 추출 프리팹 `kjera_token_skill_02_hit_F_L/R_01/02`).
  아레나 기본 샌드백은 바로 옆 칸이라 그 드론이 그녀 쪽 0.5칸에 떠 그녀 위처럼 보인다. 확인: 단위 `funnel-fx.test.js` 「a paused idle drone is hidden」,
  디버그 아레나(샌드백 3칸·2칸 앞): 잠근 드론은 그녀에게서 사라지고 적 옆에, 안 잠근 둘째는 그녀에게.
- 잠금 드론은 키트의 드론 신호로 움직인다 (2026-10-21, 관리자 확인 「쉐라 S2 드론 하나가 여전히 머리 오른쪽에 고정」): 렌더는 잠금을 그녀
  본체의 'atk'에서 정해 공격 하나에 드론 하나만 잠갔다 — 적이 하나면 둘째 드론은 끝까지 그녀에게. 클라 S2 모드의 공격은 `Funnel_0`·`Funnel_1`
  두 능력이 각자 대상을 고르고(`_maxNum` 1, `_alwaysIncludeTarget` — 적이 하나면 둘 다 그 적), 시뮬 키트(`op-kjera.js`·`_4_03`·
  `op-rockr.js`)도 잠근 드론마다 주기에 `fx 'drone'`(대상 위치)을 낸다. → `fxgame.js lockDroneFx`: 그 신호마다 그 자리의 적에
  그 순간의 다음 잠금 드론(`droneShot(…, 'lock')`), 본체 공격은 잠금 아닌 드론만(`'free'`) — 쉐라·락락(`LOCK_BY_FX`); 2026-12-12부터 라플란드 더 데카덴차 S1·S2도
  (그녀의 공격은 본체 꼬리만; 대상이 움직여 놓으면 키트 fx `droneBack`으로 그 드론이 돌아옴). 확인: `funnel-fx.test.js`(두 드론이 한 적에, 본체 공격은 드론을 안 움직임, 적이 쓰러지면 둘 다 등장), 이펙트 골든은
  쉐라 둘째 드론 줄만 더해짐(퇴장·등장·`_F_R_*` 4판), 디버그 아레나: 두 드론이 적 양옆, 그녀에게는 없음.
- 서 있는 적을 놓은 잠금 드론도 돌아온다 (2026-12-14): 공식은 대상이 살아 있는 채 고를 수 없게 되면(은신·선택 불가 등)
  `MultiFunnelHitBehaviour.StopProjectile`로 투사체가 멎고 드론이 돌아오는데, 화면은 대상의 죽음만 스스로 보고 되돌려(`droneLock`의
  `watch`) 시뮬이 놓은 드론이 적에게 그대로 붙어 있었다. → 잠금 드론 키트 모두(쉐라·락락·클릭 S2, 골든글로우 세 스킬, 라플란드 더 데카덴차
  S1·S2)가 놓는 자리에서 대상이 살아 있으면 fx `droneBack` {x, y, id, tid}를 내고 `droneBackFx`가 그 대상을 잠근 드론 하나를 되돌린다.
  잠금 드론을 키트 사건으로 그리는 오퍼레이터(`lockByFx`)는 손 목록(`LOCK_BY_FX`)이 아니라 modes.json `funnels`에 `lock`이 있는지로
  정한다 — 손 목록에 클릭(`char_328_cammou`) S2가 빠져 그 드론이 제 타이머의 `drone`이 아니라 그녀의 공격 때 그려졌다. 시뮬 골든은 `droneBack`
  수만 늘어남(bond-emptyShip-low·diy-078·act3 roster-008). 재발 방지: `test/sim/drone-let-go.test.js`(modes.json의 잠금 드론 오퍼 전부),
  `lockByFx`는 원인 제거 — modes.json `funnels`의 `lock`을 읽음(`funnel-fx.test.js` 클릭 S2).
- 확인: 단위 `test/render/funnel-fx.test.js`. 디버그 아레나(오류 0): 쉐라 기본 `kjera_token_default` 1·드론 꼬리·명중 14씩, S2 `kjera_token_F_01`/`_02`
  + 퇴장·등장·S2 명중 7씩(기본 모습은 꺼짐); 락락 `rockr_token_01`(기본·S2)·드론 꼬리·명중 8씩·S2 퇴장·등장 11씩; 라플란드 더 데카덴차 S1
  `whitw2_token_01`·`_02`(드론 둘)·드론 명중 13씩. [화면 미확인: 실제 판, 드론 자리·뒷모습·숨김 시점을 공식 녹화와]

- **골든글로우(선발 `char_377_gdglow`) 스킬 드론** (2026-11-29, 관리자 제보: S3 드론의 모습·타격·소리가 안 나고 대체 표시만): 세 스킬의 `S1Funnel`·`S2Funnel`·`S3Funnel`은 모두 잠그는 드론(투사체 `projectile_chr_gdglow_funnel_s1_1`…`_s3_3`, `AttachToTarget`, 몸체 비어 있음 — 적에게 붙은 드론의 모습은 `SequenceEffectBehaviour`의 `gdglow_token_hit_L_01`…`R_02` 차례)이고 S3에는 그녀 공격이 없다. 그래서 쉐라·락락처럼 키트의 `drone` 사건이 드론을 그린다(`fxgame.js LOCK_BY_FX`): 없을 때는 `drone`이 대체 퍼프만 꺼진 채 아무것도 안 그렸고 `droneLock`에는 조준 표시가 그려졌다. 잠그는 순간(`droneLock`)은 따로 그리지 않는다(숨김·첫 타격이 뒤따르는 `drone`). 재능 1 자폭(`explode` `skill` `gdglow:blast`): `GdglowHitBehaviour`가 `_projectileKeys`(S1·S2 `…_s12_3`~`_6`, S3 `…_s3_4`~`_7`)에서 고르는 번호가 타격마다 0부터 하나씩 넘어가 타격 차례와 같으므로 그 타격의 칸 `gdglow_token_exp_L_01`·`_L_02`·`_R_01`·`_R_02`와 `gdglow_token_explosion_01`을 대상에(`EffectBehaviour _effectsToTargetWhenStart` — 투사체가 생길 때라 `explode` 사건과 같은 때; 피해는 0.32초 뒤 투사체가 멈출 때, `diy.md` 「선발 추가 나란투야·골든글로우·네크라스·이프리트」), 드론은 그녀에게 돌아온다(`droneBlastFx`). 공식 클라에서 확인.

### 伺夜 늑대 무리 — 토큰의 버프 템플릿 (2026-10-16, 이펙트 연결 전수 묶음 3)

- 원인: 늑대 무리(`token_10028_vigil_wolf`)의 이펙트 19개가 안 나왔다 — 토큰엔 모드 바인딩이 없고, 클라는 추가 늑대를 모델이 아니라 이펙트로 그린다.
- 클라(`pkgrps/btl_pfb_tokens_0` 토큰 프리팹 + 버프 템플릿): `vigil_wolf_t_1_enhance[holder]` — 첫 추가 늑대 `vigil_token_sub_start_1`, 둘째 `_2`(INFINITY);
  `vigil_wolf_t_1[listener]` — 하나를 잃으면(ON_TAKE_DAMAGE·41) `vigil_token_sub_die_2`(둘째가 있으면) 아니면 `_1`, 마지막은(ON_BEFORE_TRY_SET_HP_ZERO)
  `vigil_token_die` + Recharge 모드(`vigil_wolf_t_1[trigger]` `vigil_token_ghost`) → 돌아올 때 `vigil_wolf_switch` 시전 `vigil_token_start`;
  `[block_cnt]` `vigil_token_buff_1~4`(머리·몸·두 손 SPECIAL_0~3); 물기 `vigil_wolf_hit_effect` — 추가 늑대 0·1·2에 `_attack_hit_1`/`_2`/`_3`, 伺夜 S2 선물
  (`vigil_wolf_s_2`)이 있으면 `_extra`; 추가 늑대의 시전 `_vigilWolfCastEffects` `vigil_token_sub_attack_1`/`_2`; S2 시전 `vigil_token_skill_02_hint`,
  선물 동안 `_ready`; S1 ③·S2 회복 `vigil_token_heal`.
- 고친 것: `fxgame.js` `packEvent`·`packDeploy`·`packAtk` — 늑대 수는 시뮬의 'summon'·'revive'·'wolfShadow'·'wolfShadowLost'·'wolfCount'(`wolves`/`n`)에서
  (시뮬 변경 없음). 0이면 전술점 형태: 쓰러진 칸에 `die` + `ghost`(돌아오는 배치까지), 돌아오면 `start`(2026-12-08부터 전환 시작 때 — 아래 「전환 시작」). 칸(점)에 트는 둘은 늑대 뷰가 있으면 그
  늑대가 바라보던 쪽으로 튼다(2026-10-21 — 전엔 점이라 늘 +1; `vigil_token_die`는 `_rotateType` 1 FLIP_TWO_SIDE라 왼쪽을 보던 늑대면 뒤집힘,
  `ghost`는 0이라 안 바뀜; `test/render/funnel-fx.test.js`, `trace`의 spawn에 `facing`).
- 장식 자리 (2026-10-16 묶음 3 재점검): `vigil_token_buff_1~4`가 발밑에 겹쳐 있었다 — 프리팹의 FollowMountPoint(`mount` 5·6·8·9 = SPECIAL_0~3)는 맞았는데
  `points.json`에 토큰 항목이 없었다(`char_points.py`는 오퍼의 chararts만 읽음). 토큰 모델은 `pkgrps/btl_pfb_tokens_*.ab`의 프리팹이고 한 번들에 여럿이라
  뿌리 이름으로 그 애니메이터를 고름 → `char_points.py TOKENS`(지금은 늑대만 — 다른 토큰은 점을 대조하기 전까지 렌더 대체 그대로): sp0 `C_Head`·sp1
  `C_Body_a`·sp2/sp3 `IK_C_L_Hand`/`IK_C_R_Hand`, 우리가 그리는 스킨(`_epoque_27`) 스켈레톤에도 네 뼈가 다 있음(`test/local-patch-fxspawn.test.js`).
- 시점 (2026-10-21, 이펙트 묶음 E): 판에 놓은 늑대 무리(`tokens.js` 판 기물)는 새 배치마다 첫 수를 새 시뮬 fx 'wolfCount' { n }로 알린다(전엔 렌더가
  初始两只로 2를 가정). 伺夜가 떠나 전술점 형태가 돌아오지 않고 끝나면 새 fx 'wolfTacEnd'(`installWolfTacticalPoint`, 두 무리 모두 — 클라는 Recharge 모드가
  토큰과 함께 떠남) → 렌더가 `ghost`를 끝내고 다음 배치를 귀환(`vigil_token_start`)으로 보지 않는다; 40초 상한은 안전장치로만 남음. S2의 회복과
  `vigil_token_heal`은 선물 물기 때(`vigil_wolf_s_2` ON_ABILITY_CAST_ON_TARGET — 시뮬도 옮김: rules/sim.md 「伺夜 S2 领袖的馈赠 회복은 물 때」) → `packAtk`,
  시전 때는 `_skill_02_hint`·`_ready`만. 확인 `test/render/funnel-fx.test.js`.
- 전환 시작 (2026-12-08, 공식 클라에서 확인 — 토큰 프리팹 `Modes/Recharge/Body/Talents/1`의 `vigil_wolf_switch` `_castEffects` ON_CAST_START,
  바인딩 표 생애 `cast`): `vigil_token_start`는 전환 시전이 **시작할 때** 난다. 그 시전은 새 배치마다(`Passive` `vigil_wolf_state_1`이 곧바로 시전)와
  전술점 형태에서의 복귀(`vigil_wolf_t_1[trigger]` 25초 뒤, 비질 S1 ①)에 있고, 늑대 무리는 `_preDelay` 1초 뒤에 선다(rules/sim.md 「비질(伺夜) 늑대
  무리의 전환 1초」). 전에는 렌더가 복귀의 배치(선 때) `packDeploy`에서만 틀어 1초 늦었고 첫 배치엔 안 나왔다. 고친 것: 시뮬 `tokens.js wolfSwitchFx`가
  전환 시작마다 'wolfSwitch' { x, y, id }(`installWolfTacticalPoint` 배치 처리기·`wolfSwitchBack`, 두 무리 모두) → `fxgame.js packEvent`가 선 늑대 뷰에,
  복귀면 기다리는 칸에 늑대가 보던 쪽으로 튼다(프리팹에 반복 시스템이 없어 시전 끝의 정지는 모습을 안 바꿈). 재발 방지: `test/render/funnel-fx.test.js`
  (렌더), `test/content/kits_alt_t3.test.js` 「3_19 伺夜」 세 시험의 `switches`(시뮬).
- 전투 모드의 이펙트는 전환이 끝날 때 (2026-12-13, 공식 클라에서 확인 — 토큰 프리팹 `Modes/Default/Body/Talents/1`, 버프 템플릿): 추가 늑대
  `vigil_token_sub_start_1`(`vigil_wolf_t_1_enhance[born]` → `[holder]`)과 장식 `vigil_token_buff_1~4`(`vigil_wolf_t_1[block_cnt]`)는 Default 모드의
  재능 버프가 만들므로, 새 배치에서는 전환 시전(1초)이 끝나 그 모드가 될 때 난다. 전에는 렌더가 배치(`packDeploy`)와 'summon'·'wolfCount'의 수
  (`packSubs`)에서 바로 틀어 1초 일렀다. 고친 것: 시뮬의 'wolfSwitch'가 전환 길이 `stand`(`WOLF_SWITCH`)를 싣고, `fxgame.js packEvent`가 첫 배치
  (`back` 거짓)면 그 뒤에 `packStand`(장식·추가 늑대)를 틂 — 그 사이 `packDeploy`·`packSubs`는 기다림. 판 기물은 'wolfCount'가 'wolfSwitch'보다 먼저
  오므로 아직 처리 안 된 배치의 수는 `packDeploy`에 맡긴다. 복귀는 선 때(배치)에 그대로 튼다. 재발 방지: `test/render/funnel-fx.test.js`
  「伺夜's pack on the real match path」(두 무리, 실제 대전 경로).
- 쓰러질 때 공용 사망 이펙트·연기는 안 난다(`modes.json` `dead` '' — `ownsDeath`). Spine 몸(칸에 남는 `Idle_2`, 다시 서는 `Start`)은 같은 사건의 `form`으로
  그린다(2026-12-10) — rules/render.md 「쓰러져 칸에서 기다리는 소환물」.
- 확인: 단위 `test/render/funnel-fx.test.js`. 디버그 아레나(오류 0): `vigil_token_buff_1~4`·`sub_start_1`(늑대 둘), S2 `_skill_02_hint`·`_heal` 2·`_ready` 1
  (아레나에선 늑대가 샌드백에 닿지 않아 물기는 단위만). [화면 미확인: 실제 판, 추가 늑대 자리·물기·전술점 모양을 공식 녹화와]
- 덤: 왕의 跟子를 던질 때 `wang_passive_01_start`(charpack SpawnToken/BuildStone·`skchr_wang_3` InstantSpawn `_startEffect`)는 **돌이 놓일 칸에**
  (2026-10-16 관리자 제보로 고침 — 처음엔 왕에게 붙였다): `CastOnTileAbility.OnCastStart`가 `CreateEffect(_startEffect, 시전 칸, 시전자)`로
  만들고(공식 클라에서 확인, 프리팹 클립도 돌이 하늘에서 그 점으로 떨어지는 모양), 돌이 칸에 닿으면(`_finishStartEffectsOnCastOnTile`, `_preDelay` 0.25초)
  Effect.FinishMe로 끝(방출 멈춤, `finish` 0.5초 뒤 제거). 렌더 `fxgame.js throwStart` [추정: 시뮬의 'summon'이 착지라 거기서 시작해 0.25초 뒤 끝].
  같은 날 재제보 둘: ① 공 위 이펙트(활성 휘감김·연결선·활성 섬광)가 판 가장자리로 갈수록 공에서 비껴남 — 월드 z만 올려 원근 카메라에서 화면 중심
  밖으로 밀렸다(중심에서 한 칸마다 약 0.04칸). 공은 뿌리 바로 위에 그려지는 그림이라 `fxgame.js ballAt`이 모델 포인트처럼 `liftedPoint`로 그 화면 점의
  월드 점을 구함. ② 跟子가 토큰 배치(0.1초 대기·어두운 첫 프레임·`Start` 0.333초)로 들어와 시작 이펙트의 낙하(`ctrl` 0.1667초)보다 두 배 느렸다 —
  클라에서 跟子는 투사체라 토큰 배치가 없고 돌은 그 이펙트의 `qizi` 그림이 떨어진다(2026-10-16 정정: SpriteRenderer가 아니라 Unity 내장 Quad
  메시의 MeshRenderer — 추출기는 2026-10-08부터 읽지만 디스크의 `wang` 추출물이 그 전 것이라 없었다 — 2026-10-17 재추출로 그려져 이 토큰 낙하와 겹침, 위 「望 바둑돌이
  겹쳐 보임」, 아래 「추출 누락 보고」) → 'summon' `follower`에
  `units.js throwIn(2)`: `Start`를 2배속으로, 대기·어두운 프레임 없이 [그때 추정: 토큰의 `Start` = 돌이 떨어져 들어오는 모양]. 2026-10-17 없앰: 跟子는 이제
  모델을 안 그리고 이펙트의 돌만(관리자 결정, 위 「望 바둑돌이 겹쳐 보임」 정정).

### 소환물 스킬 오라 — 저주인형·스카디의 시본 (2026-10-22, upstream `5209873f`의 증상 — 우리 방식)

- 원인: 소환물 뷰는 `fxBundleOf`가 토큰 id를 그대로 번들 이름으로 써서 번들이 없고, `modes.json`에도 토큰 키가 없어 스킬 이펙트가 하나도 안 나왔다.
  시뮬은 지속 패시브에 스킬 이벤트를 보내지 않는다.
- 클라(2026-10-22 직접): 소환물 스킬은 `battle/prefabs/[uc]skills.ab`의 자기 프리팹 — 그 AuraAbility `_effects`가 서 있는 동안의 오라.
  저주인형(`token_10006_vodfox_doll`, 샤마르 S2) `sktok_vodfox_token/Aura` → `vodfox_skill_02_buff`(번들 `vodfox`); 스카디의 시본(`token_10017_skadi2_dedant`)
  `sktok_skadi2_<n>/Aura` → `token_skadi2_skill_0<n>_buff`, n = 스카디 더 커럽팅 하트가 고른 스킬(`data/tokens.json` 변형 `skill`/`bySkill[i].skill`의
  `index` = 주인의 스킬 번호, 시뮬 스냅숏 `skillIndex`가 그 값). 시본 프리팹 루트 `_startEffect` `token_skadi2_birth_01_start`(그동안은 공용
  `common_call_start_01`). 프리팹 넷은 `pkgrps/btl_pfb_fx_token_2.ab` → 새 번들 `skadi2_token`(그것만 추출). 전 토큰을 훑어 오라가 있는 소환물은 이 둘뿐.
- 고친 것: `char_modes.py token_auras` → `modes.json[토큰 id] = { owner, aura: { 주인 스킬 번호: [프리팹] }, start? }`; `fxgame.js tokenAura` — 배치마다
  다시, 프레임마다 확인(배치 이벤트 없이 만든 뷰도 시작), 'die'·뷰가 사라지면 끝; 프리팹은 주인 번들 → `<주인>_token` 순으로 찾음(`tokenBundle`, 시작
  이펙트도). 테스트 `test/render/token-aura-fx.test.js`(시뮬 스냅숏의 `skillIndex`까지).
- 안 한 것: 시본 Default 모드 HealAura의 `token_skadi2_buff_01_range`(패시브 버프 `skadi2_heal[effect]` overrideEffectKey — 스킬이 모드를 바꾸면 사라지는
  범위 표시)는 안 넣음. [실제 판 이상 없음 2026-10-28]

### 진법·블래스트 캐스터 범위 공격에 옛 선 안 그림 (2026-10-22, 관리자 제보 「민트·아로마에게 옛날 버전 투사체가 적에게 날아감」)

- 원인: 锁定攻击范围 공격(진법 캐스터·블래스트 캐스터, `server/sim/professions.js` rangeAoe)은 시뮬이 'atk' 종류를 `beam`(범위 안 모두 동시 타격)으로
  보내고, 렌더 `fx/projectiles.js attack`이 `beam`을 공식 투사체 자료를 보기 전에 대상마다 절차형 선으로 그렸다.
- 공식: 이 여섯(민트·비즈왁스·카넬리안·프라마닉스 더 프레리타·아로마·아코르트)의 모든 모드 공격에 `_projectileKey`가 없다(`data/chess.json` `shot` 모두
  `move NONE`, `tools/local-extract/op_projectiles.py`).
- 고친 것: 오퍼레이터의 `beam`은 그 모드의 shot이 날지 않으면(`shotSpeedOf` 0) 선을 그리지 않음 — 다른 무투사체 공격과 같은 규칙. 자료가 없는
  오퍼레이터와 적의 `beam`은 그대로. 테스트 `test/render/fxproj.test.js`. [실제 판 이상 없음 2026-10-28]

### 오퍼레이터 포물선 투사체 — PARACURVE 높이 (2026-10-23, 아레나 확인 문제 9번 「애쉬락 포탄이 곧게 날아감」, 공식 클라에서 확인)

- 원인: 오퍼레이터 일반 공격의 공식 꼬리(`fxgame.js trailShot`)가 호를 공격 종류의 대체 모양(`style.js PROJ` `bomb`·`lob`의 `arc`)에서만 가져와,
  공식 투사체가 ParacurveMovement(`_raiseHeight`, data/chess.json `shot` `move` PARACURVE·`height`)여도 종류가 화살·구슬이면 곧게 날았다.
  적 쪽(`eshotFx`)과 스킬 투사체(`skillShotOut`)는 이미 `height`를 썼다.
- 고친 것: `fx/projectiles.js shotArcOf` — 그 순간의 shot(스킬 중이면 스킬 것)이 PARACURVE면 `height`를 호 꼭대기로, 아니면 예전 대체 호.
  풀의 PARACURVE 오퍼레이터: 灰毫 1, 锡人 0.3(S1·S2 0.5), 波登可 S1 0.3, 流星 S2 0.3, 跃跃(부메랑은 그대로), 古米 S2·哈洛德·流明·赫默 등.
  확인: 렌더 테스트 전부. [화면 미확인: 아레나에서 애쉬락 포탄 호, 대체 `lob` 호(1.4 × 거리 비율)에서 공식 높이로 낮아진 다른 오퍼레이터]
- 호의 모양(2026-10-30 관리자 제보 「혼·애쉬락 포물선 투사체가 어색」, 공식 클라에서 확인 — `ParacurveMovement.OnInit`): 꼭대기는 **시작점(총구)보다**
  H(`_raiseHeight`) 위, 거기서 일정한 중력으로 대상 높이까지 — D = max(0, 시작 높이 + H − 대상 높이), g = 2(√H + √D)²/T², 처음 위 속도 √(2Hg)라 오름 : 내림
  시간 = √H : √D(대상이 낮을수록 늦게·가파르게 떨어짐). 시작 때 판 위 거리가 `_noRaiseHeightThreshold`(우리가 쓰는 곡사 41개 중 40개 1.3칸, 적
  `projectile_enemy_vtsk` 0.8) 이하면 H = 0 — 수평으로 나가 대상 높이로 떨어짐. `_inverseParacurve`는 g·처음 속도를 뒤집음(시작보다 H 아래로 처졌다 돌아옴,
  케이퍼 두 번째 부메랑). 예전: 시작·끝 직선의 가운데보다 H 위인 대칭 호(`4k(1−k)`), 문턱은 케이퍼 부메랑만 — 붙은 칸 적에게도 혼 0.7·애쉬락 1.0 높이로
  솟았다. 지금: `fx/projectiles.js lobZ`(비행 시간은 시뮬레이션 값, 그 안을 T = 1로; 대상이 꼭대기보다 높으면 직선으로 메움), `fxgame.js placeTrail`·
  `flightDir`(본체 숙임)·`ropeLine`이 같이 씀. 문턱은 투사체마다 추출 자료에서(2026-11-16): `enemy_projectiles.py`(오퍼레이터 쪽 `op_projectiles.py`도 같은 함수)·
  `enemy_bindings.py`가 `_noRaiseHeightThreshold`를 `noRaise`로 읽고(없는 ParacurveMovement면 멈춤), data/chess.json·backups.json·enemies.json `shot`·`proj`와
  적 바인딩 투사체에 실려 `fx/projectiles.js lobOf` → 꼬리 기록 `noRaise` → `lobZ`. 1.3이 아닌 것: 적 '제국의 갑옷'(`enemy_10027_vtsk`) 0.8, 규정의 '가상적: 경파'(`enemy_9031_acrefd`)·
  '가상적: 기계'(`enemy_9029_acfnc`)·'충격의 기계'(`enemy_9027_acfnca`)의 `projectile_enemy_acfnc`·`acrefd` 0.2, 오퍼레이터 투사체 몇(`projectile_chr_christ_s2` 0.3, `projectile_chr_hbound` 0·`_s1`·`_s2` 1). 손으로 쓴 곡사(케이퍼
  부메랑 `caperArc`, 키트 재생의 `arc`, 공격 종류의 대체 호)만 `LOB_NO_RAISE` 1.3 — 그 클라 투사체가 모두 1.3. 재발 방지: `test/render/projectile-body-turn.test.js` lobZ noRaise.
- 시작·명중점의 높이(2026-10-31 관리자 제보 「혼·애쉬락 곡사가 적에게 닿을 때 너무 급하게 내리꽂힘」, 공식 클라에서 확인 — 「캐릭터 그림의 기울기」의
  `Graphic` X −30°와 전투 카메라 30°): 마운트 점은 `Graphic` 밑의 Transform이고 `MountPoint.get_height`는 그 실제 3D 높이다. 이 기울기에서 모델 면은
  카메라를 정면으로 보므로(모델의 위 = 카메라의 위), 화면에서 뿌리보다 h칸 위에 그려진 점은 h·sin 30° 위·h·cos 30° 뒤 줄에 있다. 우리는 그 점을 유닛의 줄
  그대로 올려(`fxpoints.js liftedPoint`) 같은 화면 자리에 h / sin 30° 남짓 — 공식의 약 4배 — 높이로 잡았고, 그래서 총구 → 명중점 높이 차가 낙차 D를
  부풀렸다(공식 전투 카메라에서 혼 H 0.7·4칸·총구 0.55·명중점 0.35칸 그림: 총구 1.97 → 0.28, 명중점 1.32 → 0.17, 화면 끝 각도 19° → 14°, 오름 0.24 → 0.13칸;
  애쉬락 H 1.0: 22° → 17°). 지금: 투사체의 시작점(`shotFrom`·`droneFrom`·`eshotFrom`, GROUND 제외)과 명중점(`shotTo`)을 모델 면 위로
  (`fxpoints.js onModelPlane` — 같은 화면 자리, 뿌리 깊이의 면이라 우리 카메라에서 정확). 곧은 탄의 숙임(`flightDir`)도 같이 얕아짐. 테스트
  `projectile-body-turn` onModelPlane 1.
  같은 날(관리자 요청 「시전·명중 이펙트도 투사체에 맞춰」) 모델 점의 이펙트도 면 위로: `specialPoint`(총구·명중·머리·특수 점 — 시전·명중·버프 이펙트,
  FollowMountPoint, 선 끝)가 `fxpoints.js planePoint`, 붙들린 이펙트의 `heldAt`도 같은 면, 점 표가 없는 유닛의 HIT·HEAD 대체 높이(`SPAWN_FRAC`)와
  선 끝 대체도 `onModel`. 화면 자리는 그대로, 깊이만 뿌리와 같아져 원근 크기가 공식대로 — 예전(카메라 쪽으로 솟은 점)보다 4–34% 작게 그려짐(공식 전투
  카메라: 명중점 높이 0.35칸 그림 4–11%, 머리 1.1칸 14–34%, 가운데 줄일수록 큼). 앞뒤 나누기(`FxInstance` split)는 인스턴스 자기 프레임이라, 바닥 자르기는
  유닛의 땅 높이라 그대로; 가림(높은 칸·상자, `_ZTest`)은 이제 공식처럼 뒤 줄 쪽 점으로 판정. 줄 높이로 남은 것: 상태 이펙트·궤도·활공 몸 높이
  (`bodyPoint`/`bodyZ`), 망 바둑알(`ballAt`), 자료 없는 절차 탄·조준 표시(`fx/camera.js bodyZ`). 테스트 `projectile-body-turn` planePoint 1.
  모델 점 이펙트 크기는 관리자 녹화(혼 평타·S3, 2026-11-16)와 대조: 모델 자체 크기 차(칸 대비 우리 약 9% 큼)를 빼면 시전 고리·S3 몸 오라·이펙트
  중심 높이가 ±8% 안에서 같음. 높은 칸 뒤 가림과 줄 높이로 남은 것들은 그 녹화에 없어 보지 않음.
  곡사 끝 각도(같은 녹화, 2026-11-16): 공식은 저지된 적 4.6칸·맨 앞 줄에서 화면 끝 각도 14–17°, 우리 녹화는 4.0칸·가운데 줄에서 23–34°. 우리 쪽을
  코드로 계산하면(`onModelPlane` → `lobZ` → 카메라 투영) 그 자리에서 24–31°라 우리 화면은 모형대로였고, 공식 자리(4.6칸·맨 앞 줄)로 옮기면 16–19° —
  차이는 대부분 자리 차이. 화면 끝 각도는 원근 때문에 자리에 따라 크게 바뀐다(공식 전투 카메라, 4칸: 줄 맨 앞 → 맨 뒤 +8°, 열 0 → 6 +10°) — 녹화
  대조는 같은 줄·같은 화면 자리에서만 함(디버그 아레나 장면 「공식 혼 녹화」). 위 「19° → 14°」는 한 자리의 값.
  [화면 미확인: 공식 녹화와 같은 자리(아레나 장면)로 혼·애쉬락 곡사 끝]
  S3 명중 폭발의 크기 곡선(같은 녹화, 2026-11-16): 녹화에서는 공식이 명중 0.1 s 뒤 약 0.83칸 → 0.5 s 뒤 2.0칸, 우리는 0.15 s 뒤 이미 1.4칸이었다.
  우리 재생은 프리팹 자료 그대로다 — `horn_skill_03_hit_02`에서 커지는 몸은 클립이 0 → 0.23 s에 키우는 납작한 구 `qiliu`·`cqbw_03`과
  0.07·0 s부터 크는 고리 `qiliu_0`·`moguyun`이고(클립 곡선은 구간마다 3차식), 입자의 size over lifetime도 곡선대로(`kuosan_02` 0.1 s에 2.5 × 0.44
  = 1.09칸), 시작 지연은 `fire`의 0.05 s 하나. 녹화 차이의 대부분은 시간축: 공식 녹화의 비행 1.06 s는 공식 T(총구 → 명중 약 3.9–4.1칸 / 5 =
  0.77–0.82 s)보다 길어 게임 시간이 영상의 약 0.75배, 우리 녹화는 약 1.07배(중심 4칸 / 5 = 0.8 s를 0.75 s에)라, 첫 표본이 게임 시간 공식 0.09 s·
  우리 0.16 s로 다른 때였다. 같은 게임 시간으로 맞추면 0.16 s 공식 약 1.1칸 · 우리 1.4칸, 0.34 s 1.8 · 1.73칸 — 남는 차이는 폭발 「크기」를 어느
  요소로 잰 것인지의 차이 안팎이라 코드는 고치지 않음. [화면 미확인: 배속을 아는 아레나 장면 녹화로 같은 게임 시간의 혼 S3 폭발 폭]
- 가까운 적(2026-11-16, 관리자 체감 2026-10-31 「가까운 적에게 쏜 곡사가 아직 조금 다름」, 공식 클라에서 확인 — `BasicMovement.OnInit`·
  `ParacurveMovement.OnInit`): 곡사의 시작·대상 위치는 두 마운트 점의 `mapPositionV3`(점 Transform의 실제 3D 자리를 판 좌표로)이고, 문턱
  `_noRaiseHeightThreshold`와 비행 시간 T = 거리 / `_speed`의 거리는 둘 다 그 두 점의 판 위 거리다 — 우리 문턱 기준(모델 면 위로 옮긴 총구·명중점의
  판 위 거리, `lobZ`)과 같다. 다른 것은 비행 시간: 우리는 시뮬레이션(`server/sim/projectiles.js`, 유닛 중심에서 중심으로 따라감)도 렌더(`dur`)도
  유닛 중심 거리 / 속도라, 총구가 대상 쪽으로 나온 만큼 공식보다 늦게 닿는다. 혼(총구가 뿌리 앞 약 0.5칸, 속도 5)을 공식 전투 카메라로 계산하면
  중심 1칸 공식 0.11 s · 우리 0.20 s(1.8배), 1.5칸 1.5배, 4칸 1.14배 — 늘 약 0.09 s 늦고, 가까울수록 비율이 커서 가까운 적에게 쏜 탄이 느리게
  떠 보인다. 문턱에 걸리는 거리도 중심 거리로는 약 1.8칸(총구 → 명중 1.3칸). 그녀가 저지한 1.2칸 안의 적은 저지 공격 모드(data/chess.json
  `shot` `combat`)에 투사체가 없어 날지 않는다(`shotSpeedOf` blockedNear). 고친 것(2026-11-18, 관리자 결정 2026-11-16 「공식과 같게」): 시뮬레이션의 비행
  거리와 렌더의 `dur`를 같이 총구 → 명중점 판 위 거리로(rules/sim.md 「투사체의 출발·도착 점」 비행, `fx/projectiles.js shotFlightOf`) — 혼 중심 4칸이면
  0.80 → 0.68 s. 렌더만 줄이면 명중 이펙트(시뮬레이션의 피해 때)가 꼬리가 닿은 뒤 나와 둘을 한 커밋에서 바꿨다. [화면 미확인: 아레나 2배속 혼·애쉬락 평타]

### 그림으로 나는 공용 화살 — 流星 일반 공격 (2026-10-24, 관리자 제보 「메테오 평타가 화살이 아니라 알 수 없는 광원」, 공식 클라에서 확인)

- 원인: 流星의 Default 공격 투사체는 공용 화살 `projectile_arrow`(data/chess.json `shot.base.key`, PARACURVE 높이 0.3·속도 6)인데, 이 투사체는
  이펙트를 하나도 틀지 않는다(`_mainEffect` 빈 값) — 그래서 modes.json `trail`이 비고, 렌더는 저격 종류의 절차형 대체(`style.js PROJ.arrow`: 노란 빛
  머리·빛줄기)를 그렸다. 연결 오류가 아니라 그림이 없었던 것.
- 공식: 그 투사체의 `Body` 자식의 SpriteRenderer가 스프라이트 `projectile_arrow_new`(battle/[pack]common, 100 px = 1칸, 촉이 오른쪽)를 크기 0.4로
  그린다 — 빛·꼬리·총구 섬광 없는 가는 검은 화살. 명중은 `_effectsWhenHit` `common_hit_01`(이미 연결됨).
- 고친 것: 로컬 추출(`tools/local-extract/extract.py` battle/common 묶음에 `projectile_arrow_new`)이 있으면 `fx/projectiles.js attack`이 shot 키가
  `projectile_arrow`인 오퍼레이터 공격을 그 스프라이트로 그림(`ARROW_SPEC`): 텍스처 1 px당 0.004칸, 포물선은 `shotArcOf`, 비행 방향으로 돌림, 닿으면
  사라짐. 그림이 없으면(로컬 추출 없는 사람, 첫 로딩 전) 예전 대체 화살. 선발 풀에서 이펙트 없이 그림 몸체로만 나는 투사체는 이것 하나.
  [추정: 몸체의 Z 90° 회전과 `_rotateToTarget`이 화면에서 촉을 비행 방향으로 둔다고 봄]
- 확인: 테스트 `test/render/fx-arrow-sprite.test.js`. 아레나(샌드백 3칸, 속도 0.2배, 4배 캡처)에서 가는 검은 화살이 낮은 호로 날아가 명중과 함께 사라짐.

### 적 포탄 — 帝国炮火先兆者 (2026-10-22, 관리자 요청 「공식 포탄으로 수정」)

- 시뮬: 제국 아틸러리 타게티어·코어 타게티어(`enemy_1112_emppnt`/`_2`, `content/enemies/fly.js kitShell`)는 쏠 때 대상 자리에 fx 'bombardShell'
  { id, x, y, t: 3 }, 3초 뒤 같은 자리에 'bombard' { kind: 'emppnt' } + 무출처 피해. 예전 렌더는 공식 이펙트 없이 `fx/projectiles.js mortar`(쏜 적에게서
  솟아 3초 동안 떨어지는 절차형 포탄)와 붉은 고리를 그렸다.
- 공식: `projectile_enemy_emppnt`는 AttachToTarget `_delayToStart` 3(rules/sim.md) — `_effectsToTargetWhenStart` `enemy_emppnt_attack_01_start`(3초 조준
  표시), `_mainEffect` `enemy_emppnt_attack_01_trail`(노드 `fixed`가 클립으로 y 3.73 → 0.22·높이 5.27 → 0.28을 0.27초에 — 르무엔 S3 포탄처럼 스스로
  떨어짐, 화면 수직), `_effectsWhenReached` `enemy_emppnt_attack_01_hit`. 쏠 때 시전 `_start_02`는 예전부터 공격 이펙트로 나옴.
- 고친 것 (`fxgame.js emortarFx`/`emortarLand`): 'bombardShell'에 조준 표시를 그 자리에, 착탄 0.27초 전에 포탄 프리팹을 그 자리에 돌리지 않고 틀고,
  'bombard'에 포탄을 끝내고(`finishShot`) 조준 표시를 멈추고 착탄 이펙트. 둘 다 `ownFx`라 절차형 포탄·고리·폭발은 안 그림. 투사체는 그 적의 `proj.key`로
  찾으므로(`enemyShot` → `eprojByKey`) 데이터만 맞으면 같은 꼴의 다른 적에도 같음; 아무 이펙트도 추출 안 된 적은 절차형 그대로.
  [추정: 공식은 지연 3초 뒤 꼬리를 틀고 도착 시점은 안 읽음 — 착탄에 맞춰 0.27초 앞당김] 소리는 rules/audio.md 「적 소리」. 테스트
  `test/render/enemy-mortar-fx.test.js`. [실제 판 이상 없음 2026-10-28]

### 적 범위 공격의 경고 칸 (2026-11-26, 관리자 제보 「적 범위 공격의 경고 칸이 공식과 다름」, 공식 클라에서 확인)

- 예전: 시뮬이 칸을 실어 보내는 적 범위 공격 fx 'telegraph' { `tiles`, `kind` }('제국의 갑옷' 등장 폭격 `barrage`, 알리스테어, 제국의 여광의
  장비 투척 `royalDecree`, 래트킹 십자 모래 `driftSand`, '즈자이' 십자 공격 `xiCross`, 부패한 기사 모아 치기 `chargeAttack`, 쇠퇴한 기사 폭발 화살 `blastArrow`)를
  `fx/zones.js tileFlash`가 빨간 칸 깜빡임으로 그렸다. 공식 이펙트는 그 위에 따로 나왔다.
- 공식의 칸 경고는 우리 빨간 깜빡임과 다른 길로 그려진다 — 이펙트 프리팹 이름(warning 등)이 아니라 버프 템플릿의 칸 이펙트 노드다
  (2026-11-26 정정: 같은 날 앞 판은 「공식에는 적 공격용 칸 경고가 없다」고 적었으나, 프리팹 이름만 찾은 결론이라 틀렸다. 관리자 제보 2026-11-26:
  공식에는 주로 보스급 적에게 달린 빨간 칸 경고가 있다). `Nodes.CreateTileEffect`는 사건 문맥의 칸(`snapshot.tile`, 또는 블랙보드 열·행)의 지도 위치에
  이펙트를 시전자 없이 한 번 만든다(`BattleController.CreateEffectAtMapPos`, `_holdIt` 거짓이면 제 길이대로; `_verifyBeforeCreate`면 그 칸에 같은 이펙트가
  있을 때 안 만듦). 여섯 능력 중 이것을 붙이는 것은 '제국의 갑옷' `Appear`다: 빈 탄이 대상에 거는 표식 버프 `enemy_vtsk_skillRange`(템플릿
  `enemy_vtsk_skillRange_start`, 표식 `enemy_vtsk_skill_01_marker_01`, 5.8초)가 시작할 때 0.8초짜리 버프(템플릿 `enemy_vtsk_skillRange`)를 만들고,
  그 버프가 끝날 때(`ON_BUFF_FINISH`) 표식 받은 칸에 `enemy_vtsk_skill_01_range_01`을 깐다(소리 `enemy_vtsk_skillRange`). 그 꼴은 프리팹이 정한다:
  주황 빛 줄 텍스처(`stmkgt_08`)의 네모 테두리 메시 둘(약 3.09칸 = 3×3 칸)과, 0.42초 동안 0.93에서 3.05로 커지는 안쪽 테두리, 클립 4.4초
  (알파 0.1~0.42초에 켜지고 3.92~4.4초에 꺼짐) + 끝 0.5초. 클립 이름이 같은(`stmkgt_skill_02_range_01_animation`) 템플릿 `enemy_stmkgt_s[range_effect]`의 `stmkgt_skill_02_range_01`은
  같은 꼴로 보이지만 이 모드의 적에는 안 붙는다. 다른 다섯 능력은 칸 이펙트 노드가 없다(EN 템플릿 전수 `CreateTileEffect` 11개 중 이 모드 적의 것은 위 하나,
  다섯 적 프리팹에 `SelectTileEffectEmitter` 없음). 그 순간은 각 능력의 자기 이펙트가 보여 준다(`enemy-modes.json`): 래트킹 `driftsand`의
  `_castTargetEffects` `mousek_skill_01_range`·`_range_02`(시전 시작 `ON_CAST_START`에 대상에게 — 모래빛, 빨강 아님), '즈자이' `crossattack` 투사체 타격
  `enemy_xi_skill_01_hit`, 부패한 기사 `chargeattack` 타격 `dekght_skill_01_hit`·`_range`(모으는 동안은 자기 몸의 `dekght_skill_01_gather` 등뿐), 쇠퇴한 기사
  `tripleattack`이 대상에 거는 `dekght_2_skill_01_buff`(폭발까지의 범위 표시), 알리스테어 `equip` 타격 `enemy_vtlionk_skill_01_lock_01`과 투사체
  `projectile_enemy_vtlionk_s1`의 `_effectsToTargetWhenStart` `enemy_vtlionk_skill_01_hit_01`, '제국의 갑옷' `Appear`의 표식과 위 칸 경고.
  `map.ab` `map_act1autochess_warning_01`은 적 공격 경고가 아니라 위수 협의 판 설정의 준비 단계 이펙트다: 공개 표 `battle_misc_table`
  `miscConfig.AUTOCHESS.effectConfig.tempChessRegionClearWarningEffect`(클래스 `AutoChessBattleMiscConfig.EffectConfig`, `AutoChessEffectManager`의
  `m_invalidHandTileWarningEffectList` 칸별 이펙트) — 대기 칸이 비워질 것을 알리는 표시. 같은 설정의 `buildableTileHintEffect`가 `map_act1autochess_place_01`,
  `maskEffectWhenGainChess` `_gainchess_01`, `deckRegionEffect` `_target_01`. `common_trap_warning_01`은 트래퍼 특성 토큰의 버프(`trapper_e_trait[token]`)다.
- 지금(`fxgame.js TILE_WARN_SKILLS`·`etileWarn`): 그 능력을 바인딩한 적의 칸 'telegraph'는 빨간 칸을 안 그리고(`ownFx`), 그 능력이 거는 버프의 칸
  이펙트(`enemy-modes.json` 부분 `tileFx` { fx, at }, 추출기 `enemy_bindings.py template_info`가 버프 시작의 `CreateTileEffect`와 시작이 만드는
  LIMITED 버프의 `ON_BUFF_FINISH` 것을 그 버프 길이 `at`과 함께 읽음)를 그 칸에 `at`초 뒤 튼다 — '제국의 갑옷'의 3×3 칸 경고. 다른 이벤트가 안 그리는
  그 순간의 이펙트 둘도 여기서 튼다 — '제국의 갑옷'의 표식은 그 칸에 선 아군에게 버프로 5.8초(`eholdBuff`), 알리스테어 탄의 시작 이펙트는 그 칸의
  아군에게(없으면 그 자리). 시뮬 이벤트가 능력도 대상도 안 실어서 렌더가 `kind`로 능력을 찾는다. 바인딩이 없거나 그 능력이 추출되지 않은 적,
  품질 낮음은 빨간 칸 그대로.
  폭발(2026-11-26): 같은 능력의 'explode'도 그 적이 능력을 바인딩했으면 대체 폭발(칸 깜빡임 포함)을 안 그린다(`etilePart`) — 그 순간은 능력의
  자기 이펙트(타격의 범위 이펙트, 대상에 거는 버프)뿐이다. 쇠퇴한 기사 `blastArrow`와 '제국의 갑옷' `barrage`의 폭발은 시전 밖이라 `ability` 없이
  `caster`만 싣고, 렌더가 그 적과 `kind`로 능력을 찾는다. 부패한 기사 `chargeAttack`의 폭발은 시전 안이라 `ability`가 붙어 적 능력 길(`eskillFx`)이
  대체를 끈다. 바인딩이 없거나 그 능력이 추출되지 않은 적, 품질 낮음은 대체 폭발 그대로.
  표식은 제 길이 5.8초 그대로다(2026-11-26 공식 클라에서 확인). 표식 버프와 그 시작이 만드는 0.8초 버프는 같은 `buffKey`
  `enemy_vtsk_skillRange`(둘 다 `disableOverride` 거짓·`overrideKey` 빔 → 덮어쓰기 키 = `buffKey`)라 한 덮어쓰기 묶음(`Buff.OverrideGroup`)에
  들지만 `overrideType` DEFAULT라 둘 다 큐에 남고, 큐에서 앞선 하나만 켜질 뿐이다(`maxStackCnt` 1은 STACK에서만 읽힘). 켜고 끄기는 속성 수정자·
  트리거·켜짐/꺼짐 사건만 바꾸는데 두 버프에는 셋 다 없다. 남은 시간은 꺼진 버프도 줄고(`Buff.OnTick`), `ON_BUFF_FINISH`도 켜짐과 무관하게 돈다
  (`Buff.OnFinish`) — 칸 경고는 어느 쪽이 켜지든 0.8초에 깔린다. 버프 이펙트는 버프가 시작할 때 이펙트 이름으로 붙고(`Entity.OnBuffStart` →
  `AddBuffEffect`, 이름당 하나·참조 수) 그 버프가 끝날 때 같은 이름으로 떼어지는데(`OnBuffFinish` → `RemoveBuffEffect`), 0.8초 버프는 이펙트
  이름이 없어(`overrideEffectKey` 없음, 템플릿 `effectKey` 빔) 표식 이펙트를 건드리지 않는다. 그래서 렌더의 표식 길이는 추출된 `hitBuffLife` 5.8 그대로.
  [화면 미확인]
- 시뮬 신호(2026-11-26): 이 공격들의 'explode'는 시전한 적을 `caster`로 싣는다 — 부패한 기사 `chargeAttack`은 원래부터 시전 안에서 나와
  `caster`·`ability`가 붙고, 쇠퇴한 기사 `blastArrow`(화살이 닿은 뒤 `b.after`)와 '제국의 갑옷' `barrage`(시전과 따로 사는 투사체)는 키트가 `caster`를 직접 싣는다.
  `barrage`의 폭발마다 그 투사체 `projectile_enemy_vtsk_s`의 맞은 이펙트 `enemy_vtsk_skill_01_hit_01`을 맞은 유닛에 튼다(2026-12-11, `TILE_AREA_SHOTS`; 적이 쓰러진 뒤에도).
  `id`가 아닌 까닭: 대체 그림(`fx/simfx.js _where`)은 `id`의 유닛이 사건 자리에서 0.75칸 안이면 그 유닛 위에 그린다 — 부패한 기사는 막는 이의 칸에서
  0.5~0.7칸, 쇠퇴한 기사도 0.7칸에 서는 일이 있어(골든 전투에서 잼) 대체 폭발 칸이 적 쪽 칸으로 옮겨 간다. 시전 대상: 시전 시작의 'enemySkill'이
  키트의 fire가 돌려준 유닛을 `tgt`(여럿이면 `tgts`, 주 대상 먼저)로 싣는다 — 채널 스킬만이 아니라 모두(`content/enemies.js castSkill`). 공식이 시전
  대상 위에 `_castTargetEffects`(`ON_CAST_START`)를 트는 능력은 모두 대상을 돌려준다: 래트킹 `DriftSand`·`SandStorm`, 검은 뿔의 루울 `skill`(막는 이),
  가상적: 기계 `SommonSquad`(두 대상). 적의 일반 공격 'swing'은 6번째 칸에 주 대상을 싣는다(`ai.js enemyAttack`; 적 모델은 사건으로 돌지 않아
  `faceEvent`가 안 읽음) — 사제 투석기의 조준 표시. 가상적: 관의 공격은 키트가 직접 하여 'swing' 6번째 칸에 대상을 싣는다(`bosses.js pipeCore`, 2026-12-16부터; 그 전에는 fx 'beam' { from, to }만 실어 렌더가 'beam'에서 틀었음).
  조건을 풀어 새로 `tgt`가 붙은 다른 적 스킬은 없었다(골든 전투 훑기; 문드러진 응집 사도 `BornBugs`의 fire가 소환한 적을 돌려주던 것은 고침), 이펙트
  골든(`fx-events.json`)도 그대로 — 시전 시작에 `eskillFx` 투사체 꼬리가 새로 나가는 능력 없음.
- 시전 대상 이펙트(2026-11-26, 공식 클라에서 확인): 능력의 `_castTargetEffects`(CastTargetEffectOptions) 중 시전 시작(`ON_CAST_START`)의 것은
  시전 대상 위에 시전이 시작할 때 한 번 생긴다 — 피해가 닿은 유닛마다가 아니다. 추출기 `enemy_bindings.py emit_part`가 그것을 `hit`에서 떼어
  `castTgt`(타이밍 `castTgtOpt`)로 싣고(오퍼레이터 `char_modes.py`와 같은 나눔; 다른 시점의 것은 `hit`에 남음), 렌더 `ecastTgtFx`가 튼다:
  스킬은 'enemySkill'의 `tgt`(여럿이면 `tgts`) 위에 — 래트킹 `DriftSand`의 `mousek_skill_01_range_02`(십자 7칸 모래빛)·`_range`, `SandStorm`의
  `mousek_skill_02_range`, 검은 뿔의 루울 `skill`의 `enemy_xdelk_buff_03`(채널 `dur` 동안, 'enemySkillEnd'에 멈춤), 가상적: 기계 `SommonSquad`의
  `enemy_acfnc_skill_01_locked_01`(두 대상); 일반 공격은 'swing' 6번째 칸의 대상 위에 시전 끝까지 — 사제 투석기 `enemy_mnctpt_lockon_1`(`_2`는 이 모드에서 안 쓰는 자식 `Special`의 것 —
  아래 「능력 묶음의 자식·COMBAT 상태 공격」)('swing'에 대상이 없으면 타격 'atk'의 대상에); 가상적: 관은 'swing' 대상이 오퍼레이터일 때 그 위에 `enemy_acduml_lockon`('지음'을 칠 때는 없음 — 아래 「능력 묶음의 자식·COMBAT 상태 공격」 관·현 불릿). 반복(`o` 0)인 것의 끝은
  일반 공격은 시전 끝(공격 클립 길이 — 관의 키트 공격도, 2026-12-16부터), 채널 스킬은 그 길이; 시뮬이 끝을 안 싣는 시전(채널 아닌 스킬)은 프리팹 제 길이
  [추정·자료 없음: 시뮬이 그 시전의 끝(`ON_CAST_END`)을 안 실음]. 예전에는 `hit`에 합쳐져 래트킹의 모래 십자가 시전 2초 뒤 맞은 유닛마다 깔렸고, 사제 투석기는 맞은 이펙트 상한(둘)을 조준 둘이 채워 착탄
  `enemy_mnctpt_attack_hit`가 안 나왔다(이제 나옴).
  [화면 미확인]
- 대체 칸의 자리(2026-11-26): 칸을 싣는 사건(`tiles`)의 대체 칸 깜빡임·폭발은 사건의 (x, y) 칸을 중심으로 그린다(`fx/simfx.js simFx`) —
  `id` 유닛이 0.75칸 안에 서 있어도 그 위로 옮기지 않는다(`_where`는 `tiles` 없는 사건만). 예전에는 부패한 기사 `chargeAttack`(막는 이 칸에서
  0.15~0.7칸)·쇠퇴한 기사 `blastArrow`(0.7칸)의 'telegraph'가 `id`로 시전한 적을 싣는 탓에 품질 낮음·바인딩 없을 때 십자가 적 쪽 칸에 깔렸다.
- 시전 이펙트의 때(2026-11-26, 공식 클라에서 확인): 채널 스킬의 시전 이펙트는 각자 제 사건(`opt` `s`·`e`)에 켜지고 꺼진다. 부패한 기사
  `ChargeAttack`(세 단계 채널, 블랙보드 `duration` 4초: 시작 0.833초 + 루프 + 끝 `Skill_End` 2.133초)은 `dekght_skill_01_gather`(시전 시작 →
  `ON_ATTACK_FINISH`)·`_gather_02`(시전 시작 → 시전 끝)·`_start`·`_start_02`·`_start_03`(`ON_ATTACK_FINISH` → 시전 끝)을 붙인다. 그
  `ThreePartChannelingAnimation`은 `_fireAttackFinishEvent` 1·`_delayToFireAttackSkillEvent` 1·`_delaySecond` 0이라 끝 클립이 시작할 때
  `ON_ATTACK_FINISH`를 낸다(`DoPlayAnimation`; 지연 없이도 끝 클립 앞에서 냄 — 강화 석궁 기습자 `CrossAttack`은 `_fireAttackFinishEvent` 1만,
  그 `enemy_msnip_skill_start`(시전 시작 → `ON_ATTACK_FINISH`)도 같은 때 꺼짐). 렌더 `echanFinishAt`이 그 때를 데이터 `skillCast.*`의 채널
  (`chanBegin`·`chanEnd`를 채널 길이에 맞춤, 시뮬 `chanStrikeAt`과 같은 식)에서 셈한다 — 부패한 기사는 1.867초, 망치 타격(2.967초)보다
  1.1초 앞. `ON_ATTACK_FINISH`를 기다리는 채널(`chan.wait`)이나 채널 없는 능력은 예전대로 시전 시작·끝. 시전 안의 다른 fx('explode'·같은
  능력의 탄)는 새 시전이 아니라서, 그 능력의 붙잡힌 시전이 이어지는 동안에는 시전 이펙트를 다시 틀지 않고(`eskillFx` `start` 거짓) 맞은 이펙트의
  시계(`_fxESkill.late`: 그 뒤 3초)와, 탄이 처음 향하는 대상의 시작 이펙트(`proj.targetStart` — '사미의 의지' 올가미)만 움직인다. 예전에는
  1초 넘게 뒤에 온 그 fx가 시전 이펙트를 모두 다시 틀었다(부패한 기사 다섯, 강화 석궁 기습자, 검은 뿔의 루울 `skill`), 붙잡힌 시전을 풀어
  버리기도 했다. 붙잡힌 시전의 `_onlyOnce` 맞은 이펙트를 시전 끝까지 잡는 것은 끝 사건이 시전 끝(`e` 3)인 것만이다 — 강화 석궁 기습자 등의
  `enemy_hummbd_buff_01`(`e` 4)은 예전처럼 맞을 때마다 제 길이.
  주문·시전 끝(2026-11-27, 공식 클라에서 확인): `ON_SPELL_ON`(`s` 4)에 켜지는 시전 이펙트는 능력의 주문 때 — 능력이 주문 전에 기다리는 프레임
  (시뮬 `castStrikeAt`) — 에, `ON_CAST_END`(`s` 3)에 켜지는 것은 시전이 끝날 때 켜진다. 시뮬이 시전 시작의 'enemySkill'에 두 때를 싣고
  (`spell` = `castStrikeAt`, `len` = 채널 아닌 시전의 `castLength`; `content/enemies.js castView`), 렌더 `eskillFx`가 그때 튼다: '즈자이'
  `ShieldBurst`의 `enemy_xi_skill_02_hit`(15초 채널의 14.7초, `Skill_02_End`의 공격 사건), 검은 뿔의 루울 `skill`의 `enemy_xdelk_skill_start_01`
  (주문 7.1초부터 시전 끝까지 반복), 자로 '늑대 군주' `FearCage`의 시작 이펙트 둘(4.367초), 가상적: 지느러미 `Discharge`(2.433초), 포트브레이커
  `SkyProjectile`(0.9초), 루시안, '블러드 다이아몬드' `blink`의 `enemy_csphtm_skill_01_start`(시전 끝 2틱 — 순간이동 뒤). 그 전에 시전이 끝나거나
  (`enemySkillEnd`) 쓰러지거나 새 시전이 오면 주문 이펙트는 안 나온다. 채널 아닌 시전도 끊기면 시뮬이 그때 'enemySkillEnd'를 낸다
  (2026-12-07, `content/enemies.js onSkillCut` — 기절·빙결·수면·부양·불균형·공포·자리 비움·키트의 끊기 모두 그 한 길; 투사체를 기다리는
  시전(`projCastOver`)은 그 끝에도 냄 — 그 뒤의 피해를 시전의 맞은 이펙트로 안 그림: 함락의 제사장(`enemy_2050_smsha`) `ChainBuff` 뒤 일반 공격에 붙던
  `enemy_smsha_skill_hit`·`enemy_smsha_buff`가 빠짐; 제 길이를 다 돈 시전은 안 냄, 뷰가 `len`으로 앎): 그전에는 렌더가 뷰 플래그의 기절·빙결·수면만 보고 끊어, 부양·불균형·공포·키트로 주문 전에 끊긴 시전에도 주문
  이펙트를 틀었다. 같은 사건에 한 클립 스킬(render.md 「적 스킬의 한 클립」)의 클립도 멈추고(공식은 끊기면 다음 상태의 클립), 반복 소리도 멈춘다.
  시전 끝 이펙트는 끊겨도 나온다(`AbilityStandard.OnCastEnd`는 끝난 이유와 상관없이 ON_CAST_END를 냄, 공식 클라에서 확인): 'enemySkillEnd'가
  그때 튼다 — 채널 아닌 시전도 이제 원래 끝(`len`)이 아니라 끊긴 때. 채널 아닌 시전의 뒤 fx(지느러미의 'explode')도
  그 시전의 `len` 안이면 새 시전이 아니다(시전 이펙트를 다시 안 틂). 때를 모르면(병렬 묶음, 키트가 직접 낸 'enemySkill') 예전처럼 시전 시작.
  다른 길: 살카즈 후예 처벌자·징벌자 `StunAttack`(`SPELL_BLASTS`, 타격 'explode'에), 재생 능력(`erebornAbility`), 일반 공격(`playCast` 단계).
  '제국의 갑옷' 등장 `Appear`(2026-12-11): ON_SPELL_ON은 주문마다 오므로 빈 탄 8발의 시뮬 'atk' `vtskShot`마다 포구 이펙트
  `enemy_vtsk_skill_01_trail_01`을 튼다(`SPELL_SHOTS`). 채널 아닌 시전의 타격은 3초가 넘어도 시전이 도는 동안 그 스킬의 맞은 이펙트고(`eskillHit` `castEnd` — 같은 적
  `MultiCombat`은 3.033초에 침), 시전 끝까지인 `_onlyOnce` 맞은 이펙트는 유닛마다 첫 타에만 나온다. [화면 미확인]
- 재발 방지: `test/render/eskill-spell-fx.test.js`(실제 키트의 '즈자이' `ShieldBurst`·루시안 `blink`을 렌더에 넣어 주문·시전 끝 이펙트가 그때 한 번인지, 채널 아닌 시전이 끊기면 주문 이펙트가 없는지·뒤 fx에 다시 안 트는지, 실제 키트의 가상적: 지느러미 `Discharge`가 공포·키트로 주문 전에 끊기면 시뮬이 'enemySkillEnd'를 내고 렌더가 주문 이펙트를 안 트는지; `test/render/eskill-clip.test.js` 한 클립 스킬이 그 사건에 멈추는지; `ON_SPELL_ON`·`ON_CAST_END` 시전 이펙트를 가진 적 능력을 모두 훑어 데이터 `skillCast`로 그 때를 셀 수 있는지, 다른 길은 까닭과 함께 목록), `test/render/eskill-attack-finish.test.js`(실제 키트의 부패한 기사 시전을 렌더에 넣어 다섯 이펙트가 제 때 한 번씩인지, 타격의 맞은
  이펙트가 나오는지; `ON_ATTACK_FINISH` 시전 이펙트를 가진 적 능력을 모두 훑어 렌더가 셀 채널이 있는지, 다른 길이 세는 것은 까닭과 함께 목록),
  `test/content/enemy-cast-target.test.js`(바인딩의 `castTargetEffects`를 가진 능력을 모두 훑어 시전 시작 사건이 대상을 싣는지,
  키트가 제 사건으로 싣는 것은 까닭과 함께 목록), `test/render/enemy-cast-target-fx.test.js`(렌더가 시전 대상 위에 시전 시작에 트는지 — 스킬
  `tgt`·`tgts`·채널, 'swing' 대상(관·현의 `pick` 자식 포함); 생성된 `enemy-modes.json`에서 바인딩의 시전 시작 `castTargetEffects`가 모두 `castTgt`이고
  `hit`에 없는지), `test/render/enemy-tile-warn.test.js`(시뮬 콘텐츠의 칸 'telegraph' 종류를 모두 훑어 `TILE_WARN_SKILLS`에 있는지, 그 종류의 'explode'가 적을 `id` 아닌 `caster`로 싣는지(시전 안의 것은 까닭과 함께 목록), 그 적들이 그 능력을
  추출된 이펙트와 함께 바인딩하는지, `tiles` 있는 대체 칸·폭발이 `id` 유닛 쪽이 아닌 (x, y)에 그려지는지, '제국의 갑옷' `Appear`의 `tileFx`가 추출되는지); 칸 이펙트 읽기는 원인 제거 — 추출기가 템플릿에서 읽음.

### 추출 누락 보고 — fx_coverage (2026-10-16, 관리자 요청 「이펙트를 추출해 적용할 때마다 공식과 어긋나는 근본 원인」)

- **원인**: 이펙트가 공식처럼 보이는지는 프리팹의 그림 데이터, 그것을 재생하는 로직(`fxplayer.js`), 언제·어디에 트는지(바인딩) 셋이 정하는데
  클라에서 그대로 오는 것은 그림 데이터의 일부뿐이다. 추출기(`fx_extract.py`)와 플레이어는 아는 컴포넌트·필드만 옮기고 모르는 것은 **말없이
  버렸다** — 그래서 어긋남은 제보로만 드러났다(10-14 「흐르는 텍스처」: `FxUVTweener`·`_DisturTex`를 아무도 안 읽고 있었음). 그 밖에 클라 스크립트
  필드를 원시 바이트 칸 번호로 읽는 곳(`root_effect`·`projectile_effect`·`mount_point`)은 클라 판이 바뀌면 조용히 밀린다(CN 30칸 대 EN 28칸,
  10-11 「선발 추가 3명」).
- **보고**(`tools/local-extract/fx_coverage.py`): 추출이 끝날 때마다 그 실행이 만난 것 중 파이프라인이 안 받는 것을 종류별로 찍는다 — 읽지 않는
  컴포넌트, 클라 스크립트(MonoScript PathID → 이름, 모르는 것은 클라 클래스의 직렬화 필드로 이름을 찾음), 원시 리더가 못 알아본 배치 또는 타입
  트리와 다른 값, 옮기지 않는 파티클 모듈, 플레이어에 방출기가 없는 Shape 종류, 셰이더가 선언하고 재질이 쓰는데 플레이어가 안 읽는 텍스처·값(셰이더
  기본값과 다를 때만), 처음 보는 셰이더, 풀지 못한 클립 바인딩(입자 모듈·트레일 길이를 움직이는 트랙 등), CAB 색인이 못 찾는 의존 번들. 상태는
  `new`(아무도 안 봄 — `NOT HANDLED`로 찍힘) · `todo`(알고 안 함) · `hand`(손으로 짠 렌더 코드가 대신 그림) · `none`(그리는 것 없음). 기준선
  (`KNOWN`)은 2026-10-16 전수: 운영자 이펙트 2,071개(130 묶음) — todo 58 · hand 4 · none 7(2026-10-21부터 CN·팩·적 묶음까지 — 아래 「출처 기록」). `fx_extract.py --coverage <out.json>`은 아무 이펙트
  파일도 쓰지 않고 이미 추출된 프리팹 전부를 같은 경로로 다시 걸어 목록 전체와 **디스크 파일 대 지금 추출기의 차이**(`stale`)를 낸다(약 3분).
  플레이어가 읽는 텍스처·값 목록과 Shape·모듈 목록은 `test/fx-coverage.test.js`가 `fxplayer.js`·`fx_extract.py` 소스와 같게 묶어 둔다.
- **첫 전수에서 나온 것**:
  - **CAB 색인이 클라 갱신(2026-10-14)보다 오래됨**: 핫 업데이트 번들이 PersistentData에서 StreamingAssets로 옮겨 색인 항목 2,595개가 없는 파일을
    가리켰고, 로더는 그 의존 번들을 말없이 건너뛰었다 → 그날 이후 새로 추출한 이펙트는 텍스처가 빠진다(엑시아 더 뉴 커버넌트 재질에서 확인). 색인을
    다시 만들고, 이제 로더가 `dependency`로 알린다. 색인 빌더는 `.ab`만 읽어 `anon/*.bin` 번들(112개)을 몰랐다 — 거기 있는 Unity 기본 입자 재질
    (`Default-Particle`·`Default-ParticleSystem`)을 이제 찾지만, 예전과 같은 출력을 위해 재질 없음으로 둔다(쓰는 계 234개 중 227개는 방출하지
    않는 빈 그릇, 방출하는 7개는 todo).
  - **FollowMountPoint 원시 읽기가 EN 클라 갱신으로 밀림**: 갱신이 `_followScale` 뒤에 `_pauseWhenFollowScaleNearlyZero`를 더해(8칸) 372개 중
    332개에서 `pauseWhenInvalid`·`onlyPauseWhenInvalid`를 바꿔 읽었다 — 갱신 뒤 다시 추출된 아르케토·블랙나이트·함정 이펙트 11개의 `mount`가
    틀려 있었다(`fxgame.js`가 `pauseWhenInvalid`를 읽음). 이제 타입 트리가 읽히면 필드 이름으로 읽고(원시는 7·8·9칸만), `--mount-only`로 고쳐 씀.
    ParticleEffect 1,859개·ProjectileEffect 177개의 원시 읽기는 타입 트리와 같다(전수 대조) — 앞으로는 보고가 매 추출마다 대조한다.
  - **디스크 추출물이 추출기보다 오래됨**(`stale`): 추출기를 고친 뒤 일부 묶음만 다시 뽑아, 고친 결과가 없는 파일이 남았다 — 내장 Quad 메시
    (2026-10-08)가 없는 노드 244개 프리팹(望 `qizi`, 엑시아 더 뉴 커버넌트 `Quad`·`glow` 등), `lineDyn`(2026-10-10)이 없는 4개, `right` 2개,
    `finish` 4개, 아로마 `spawn` 1개. 재질 값 차이 대부분(`_MainTexChannel` 등 새 속성, 모두 기본값)은 클라 갱신 쪽이다.
  - **전체 재추출 (2026-10-17, 관리자 결정)**: `index.json`의 운영자 묶음 136개를 같은 프리팹 목록 그대로 지금 추출기로 다시 뽑음(EN 클라, CN 묶음
    `kalts2`·`clemnt`·`aglna2`·`aglna2_token`은 CN 클라, `*_token`은 각 `pkgrps/btl_pfb_fx_token_N.ab` 팩). 파일 2,541개 중 1,981개 변경: 내장 Quad 노드
    737개(314 프리팹, 모두 텍스처·플레이어가 아는 셰이더가 있음), 10-14 뒤 추출에서 빠졌던 텍스처(28 프리팹 — 아르케토·블랙나이트·치우바이·뮤엘시스 토큰·프라마닉스 더 프레리타의 `_MainTex`·`_DissolveTex`·`_DisturbTex`),
    `lineDyn` 4·`right` 2·아로마 `spawn` 1, 클립 트랙 `prop` 62·입자 메시 60. 클라 갱신(10-14)에서 온 것: 새 재질 속성(기본값), 키워드 `_HG_UV_ROTATION`
    빠짐 25(플레이어는 셰이더 이름으로 고름 — 영향 없음), 불피스폴리아 S3 `start_02` 3종 `_delayToFinish` 0.5 → 0·`start_01` 0.3(타입 트리로 확인).
    CN 묶음은 바뀐 것 없음. 뒤 `--coverage`의 `stale`은 `kalts2` `_PremultiplyAlpha` 33뿐(EN으로 걷는 CN 추출물 — 클라 차이). 테스트 기대값 고침:
    `status-buff-fx.test.js` 이네스 `bg_01`·미즈키 `an`/`bg`(order −1)가 뒤 렌더러.
- **출처 기록 — 모든 추출물을 걷는 보고 (2026-10-21)**: `--coverage`는 묶음마다 자기 번들(`battle/prefabs/effects/<묶음>.ab`)을 `--game` 한
  클라에서만 걸어, 공유 팩에서 뽑은 묶음(`wang_token`·`cathy_token`·`mlyss_token`·`aglna2_token` — `pkgrps/btl_pfb_fx_token_N.ab`)과 적 묶음
  (`enemy-index.json`, `pkgrps/btl_pfb_fx_enemy_N.ab` 16개)은 「번들 없음」 한 줄로 건너뛰었고, 다른 오퍼레이터 번들에서 뽑은 프리팹(赫默
  `silent/myrrh_attack_01_hit` ← `myrrh.ab`)은 말없이 빠졌으며, CN 클라에서 뽑은 묶음(`kalts2`·`clemnt`·`aglna2`)은 건너뛰거나 EN으로 걸었다
  (10-17 보고의 `kalts2` `stale` 33이 그 클라 차이). 출처가 어디에도 적혀 있지 않았기 때문이다. 이제 추출이 쓴 프리팹마다 출처를 색인(`index.json`·
  `enemy-index.json`)의 `sources`에 적는다 — `{ pack, client }`, 기본(자기 번들·EN 클라)과 다를 때만, 묶음 전부가 같으면 `<묶음>` 한 줄, 아니면
  `<묶음>/<이름>`마다. 클라는 `Arknights_Data/app.info`의 회사 이름(HyperGryph = cn, 그 밖 en; `--client`로 덮음). `--coverage`는 그 기록대로
  묶어 걷고, `--other-game`·`--other-cab-index`로 두 번째 클라를 같은 보고에 넣는다. 그래도 못 걸은 프리팹(그 클라를 안 줌, 번들 없음, 번들에 이름
  없음, `--all-skins` 없는 스킨 변형)은 새 종류 `unwalked`(`NOT WALKED` 줄)로 남아 보고가 말없이 좁아지지 않는다. 브라우저는 색인의 `bundles`만
  읽는다. 이미 있던 추출물의 출처는 두 클라의 이펙트 번들 이름 목록으로 한 번 채움(운영자 9줄·적 16줄, 못 찾은 것 0; `route_cursor`는
  `fxroute.js`대로 `battle/[pack]common.ab`).
  - **`stale`이 프리팹마다 20경로에서 잘렸다**: `json_diff`의 기본 상한 20이 재질 경로를 `materials.*`로 합치기 전에 걸려, 재질이 많은 프리팹은
    뒤쪽 차이를 못 셌다(10-16 보고의 입자 메시 47·클립 `prop` 62 = 실제로는 60·90 프리팹). 이제 상한 없이 센다.
  - **그 입자 메시·`prop` 차이의 원인**(10-17 재추출로 이미 사라짐, 재추출 전 백업과 대조): 둘 다 내장 Quad / Plane(2026-10-08) 이전 추출이
    남은 것 — 입자 렌더 모드 4(메시)인데 `mesh`가 빈 노드 153개, 그리고 내장 Quad 노드에 `mesh`가 없어 `material_prop`이 묶인 렌더러의 재질을
    못 찾고 `attr:<crc32>`로 남긴 트랙 765개(`_TintColor`·`_MainColor`·`_Amount`·`_MainTex_ST`·`_AddTex_ST` …, 플레이어가 재생하지 않았음).
    나머지 트랙 24개는 아르케토(10-16 추출)의 재질에서 텍스처가 빠져(낡은 CAB 색인) `_ST` 트랙의 이름을 못 지은 것. 추출물 파일 날짜는
    `--root-only`·`--uvt-only`·`--mount-only` 같은 부분 갱신이 바꿔서 추출한 날이 아니다.
  - **처음 걸린 묶음에서 나온 것**: CN CAB 색인(2026-10-11)이 `anon/*.bin`을 몰라 Unity 기본 입자 재질 번들을 `dependency`로 냄 → 다시 만듦
    (`anon` 150개만 더해짐, CN 추출 JSON 골든 12개 그대로). CN 전용 스크립트 둘(予愿安洁莉娜 S2 날기 꼬리 `_rotateIfFaceLeft`·克莱门莎 S2 탄
    `_flipYWhenLeft` — EN 클라에 클래스 없음)과 적의 `EffectData_Projectile`·`LineEffectEmitter`·`SwitchableEffectByBlackboardValue`·클립
    `MonoBehaviour.yspeed`/`secondYSpeed`·`InitialModule.startColor`는 todo, 경로 커서의 `PreviewCursor`(`fxroute.js`)와 战场#06 벽의
    `SimpleEffect`는 hand. 2026-10-21 전수: 운영자 2,179 프리팹(두 클라) — `new`·`stale`·`unwalked` 0, todo 60 · hand 7 · none 7; 적 382
    프리팹 — todo 24 · none 4, `stale` 368 프리팹(10-10 추출: 10-11에 뺀 `face.speed` 56, 클라 갱신의 새 재질 속성, 텍스처가 빠진 14 프리팹 —
    子代·黄金回响·防护背心·未装配刀片·冲击式施术单元, 셰이더가 바뀐 深池逐火护卫 방패 1).
  - **적 이펙트 전체 재추출 (2026-10-21, 관리자 결정)**: `enemy-index.json` 27 묶음 382 프리팹을 같은 목록 그대로 기록된 출처(`sources`)에서 지금
    추출기로 다시 뽑음(EN 클라). 바뀐 파일은 위 `stale`과 같은 368개 — 텍스처가 돌아온 14 프리팹(`_MainTex`·`_DissolveTex`·`_DisturbTex`·
    `_DisturTex`), 深池逐火护卫 방패 꼬리 재질의 셰이더 없음 → `Legacy Shaders/Particles/Alpha Blended`(todo: `_DstBlend`로 섞음), `face.speed`
    빠짐, 새 재질 속성(기본값)·키워드 `_HG_UV_ROTATION` 빠짐(플레이어가 안 읽음). 새 텍스처 파일 2장. 뒤 `--coverage`의 적 `stale` 0.
  - **적 전체 추출 (2026-10-21, 이펙트 묶음 F)**: `enemy_bindings.py --extract --all` → 적 800 프리팹(위 「적 상태의 버프 이펙트」). 뒤 `--coverage`: 새
    종류 9개를 `KNOWN`에 todo로(클립 `MeshRenderer.m_Enabled`·`ParticleSystem.looping`·`gravityModifier`·`VelocityModule.enabled`·`startColor.a`, 셰이더
    `Legacy Shaders/Particles/Additive`, 스크립트 `EffectImportData`·`SyncEffectScaleWithAuraRangeRadius`·`PauseEffectIfNotMove`) → `NOT HANDLED` 0, 적 todo 33 ·
    hand 2 · none 7. `EffectData_Projectile`은 none(Effects.Data의 SourceData — 필드 둘과 생성자뿐, 클라가 실행 중에 그 클래스를 안 씀),
    `LineEffectEmitter`(炎佑 `projectile_enemy_acloon_line` 꼬리 — 2026-10-23 `line_emitter`로 읽음, 위 「적 이펙트 바인딩」)·`SwitchableEffectByBlackboardValue`(`_UpdateEffect`:
    주인 버프 `_buffKey`의 블랙보드 정수 v로 `_effects[v − 1]`, 1 ≤ v ≤ 개수 — 불타는 덩굴 첫 공격 전 공격력 단계 `effect_level`, 시뮬이 그
    단계를 안 알림)는 todo 그대로. 직렬화 필드가 없어 이름을 몰랐던 운영자 쪽 스크립트 셋도 클라 MonoScript 번들(모든 `m_Script`가 가리키는 CAB의
    `m_Namespace`·`m_ClassName`)로 이름을 찾음 — `PauseEffectIfDisappeared`·`FollowOwner`·`FollowOwnerRootTileHeight`(하는 일은 2026-10-25에 공식 클라에서 확인 — 아래).
  - **필드 없는 스크립트·남은 todo 정리 (2026-10-25, 공식 클라에서 확인)**: 이름으로 짐작하던 것을 클라의 `Update`로 확인하고 읽거나 판정함.
    - 읽음: `FollowOwner`(`followOwner`, 루트) — 주인이 유효한 동안 매 프레임 `_spawnLocation`의 점에 다시 놓는다(1 발·2 피격·3 총구 + 총구의 회전·
      4 머리·5 주인 자리 + 회전·6 총구, 그 밖은 그대로). `fxgame.js lifted`가 한 번 놓기(`placedOnce`)를 안 하고, 점 이펙트는 `placedAt`이 점·회전을
      매 프레임 다시 읽음. 퍼퓨머(调香师) `flower_attack_01_start`·호시구마(星熊) `hsguma_attack_01_start`(둘 다 3). `FollowOwnerRootTileHeight`(`rootTile`, 루트) —
      `OnPlay`·`LateUpdate`가 높이를 주인 맵 위치의 높이(선 칸)로 맞춘다: 浮空 `common_levitate_01` → 상태 이펙트 자리·`lifted`가 `v.z`(띄움 없이). 우리
      렌더는 浮空 적을 띄우지 않아(시뮬은 땅 적만 띄움) 지금 보이는 자리는 같음. `PauseEffectIfNotMove`(`pauseMove`, 노드) — 주인이 `Enemy`이고
      `isMovingBySelf`가 거짓인 동안 멈춤, 적이 아니면 아무것도 안 함 → `fx/pause.js movePause`: 시뮬 애니 상태 MOVE가 아니면 멈춤 [추정: 걷기 = 스스로 움직임].
      '거대하고 못생긴 것' `mcmstr_buff_03_start`. `RectTransform` 노드(溯光星源 `halo2_skill_01_buff_01`)는 Transform처럼 읽음(캔버스 밖이면 앵커가 안 듦).
    - 판정: `EffectImportData`(검은 뿔의 루울 `enemy_xdelk_skill_start_01`) none — 클라 실행 코드가 그 클래스를 전혀 참조하지 않음(가져오기 설정).
      `Svash2FlyToPredefinedTokenCard` hand — 위 凛御银灰 S3 `startFly`(이 HUD엔 风雪之眼 카드가 없음).
    - todo로 남김: `SyncEffectScaleWithAuraRangeRadius` — 이 모드 스테이지에 안 나오는 적의 `enemy_lrmm_range_01`뿐. `PauseEffectIfDisappeared`와
      `SwitchableEffectByBlackboardValue`(불타는 덩굴)는 2026-11-20부터 읽음(아래 「사라진 적의 이펙트 멈춤」·「블랙보드 값으로 고르는 이펙트」).
    [화면 미확인]: 실제 판에서 퍼퓨머·호시구마의 공격 시작 이펙트가 총구를 따라가는지, '거대하고 못생긴 것'의 버프가 멈춰 설 때 멈추는지.
- **필드 이름 먼저, 원시 칸은 대비책 (2026-10-20)**: `root_effect`(ParticleEffect·루트의 FxDelay)·`projectile_effect`·`right_effect`·`fx_delay`
  (가지의 FxDelay)·`mount_point`는 컴포넌트의 타입 트리가 읽히면 필드 이름으로 읽고, 원시 칸은 타입 트리가 안 읽힐 때만 쓴다(EN·CN 클라 모두 지금은
  다 읽힘). `check_readers`가 매 추출마다 같은 컴포넌트에서 대비책도 돌려 비교하고, 타입 트리가 안 읽혀 대비책을 대조 없이 쓴 때(`no type tree: read
  by raw words, unchecked`), 대비책이 배치를 못 알아볼 때, 값이 다를 때(필드 이름과 함께) `reader`로 찍는다 — 전에는 타입 트리가 안 읽히면 대조가
  조용히 꺼졌다. 새로 대조하는 필드: `_subFXDelayConfigs`(가지 지연)·ProjectileEffect `_inactiveOnFinish`·FxDelay `_delayTime`(루트와 가지)·
  `_rightEffect`. 확인: EN 2,090 프리팹의 루트와 모든 가지에서 바꾸기 전과 읽은 값이 같고 `--coverage` 72항목도 같음, CN 묶음(`kalts2`·`clemnt`·
  `aglna2`, 103 프리팹)도 같음. 대조가 바로 찾은 것: SwitchableRightEffect의 원시 대비책은 두 클라 모두에서 이미 아무것도 못 읽고 있었다 — 문자열 뒤
  정수가 EN은 10-14 갱신으로 2개(`_reverseLeftRight`), CN은 3개(`_reactivationMode`까지)라 1~3개를 받게 고침. 타입 트리를 먼저 읽어 왔기에 출력은
  그대로다. 새 두 필드는 본 사본 모두 0이고 옮기지 않는다.
- **미검증 표시 — 이펙트 골든 세트 (2026-10-20, 관리자 결정)**: 보고는 「파이프라인이 버린 것」만 보고, 옮기긴 했지만 아무도 화면으로 공식과 대조한
  적 없는 것은 몰랐다. 이제 추출한 프리팹마다 **기능 서명**(`fx_coverage.signature`)을 만든다 — 플레이어가 쓰는 것을 지금까지 버그가 났던 값까지
  (붙는 자리·`spawn`·`face.rot`·입자 렌더 모드·공간·Shape 종류·모듈·셰이더·텍스처 칸·`_CullMode` 같은 블렌드/깊이/컬링 스위치·키워드·재생하는 클립
  트랙) 더하고, 재질 밖의 **추출 JSON 필드 경로 전부**(`key:…`)를 자동으로 더한다. 그래서 추출기가 새 필드를 옮기기 시작하면 아무도 목록에 안 넣어도
  그 필드가 미검증으로 뜬다. 플레이어가 재생하지 않는 `attr:<crc32>` 트랙은 서명에 넣지 않는다(`clip` 종류가 보고). 검증 목록
  `tools/local-extract/fx-verified.json` = 관리자가 화면에서 공식 인게임과 대조한 프리팹 — `by`(`arena` = 디버그 아레나 `/debug.html`, 기본 /
  `match` = 실제 판: 마운트 지점에 붙거나 바라보는 방향으로 바뀌는 것), 대조 날의 서명(`features`), 그 프리팹에 걸린 fx_coverage todo(`todo`, 자동),
  화면에서 본 차이(`notes`)를 적는다. 서명을 그날 것으로 고정해 두므로 나중에 새로 옮긴 필드는 다시 볼 때까지 미검증이다. 보고의 새 종류
  `unverified` = 그 실행의 프리팹 기능 중 검증 목록 어느 프리팹에도 없는 것(기능 → 그 기능을 쓰는 프리팹), 추출 끝 요약에 한 줄. 클라 없이 디스크
  추출물로: `python3 tools/local-extract/fx_coverage.py unverified`(미검증 기능과, 그것을 **가장 드문 기능부터** 덮는 프리팹 — 10~15개씩 묶어 대조,
  관리자 결정 2026-10-20), `… verify <bundle/name>… --by arena|match [--note …]`(`.cache/fx-coverage.json`의 todo를 같이 적음). 2026-10-20 디스크
  기준: 프리팹 2,178 · 기능 370 · 3개 이하 프리팹에만 있는 기능 36 · 드문 쪽부터 덮기 47개(탐욕 덮기 48). 다음 층은 아래 둘.
- **추출 JSON 골든 (2026-10-20)**: `tools/local-extract/fx_golden.py check|update <폴더> --game … --cab-index …` — 고정한 프리팹 묶음을 지금의
  `fx_extract.py`로 다시 걸어(dry: 텍스처·메시 파일을 안 씀) 저장해 둔 추출 JSON과 `json_diff`로 경로별 비교, 다르거나 못 뽑으면 종료 코드 1.
  추출기를 고치거나 CAB 색인·클라이언트가 바뀔 때 화면보다 먼저 「무엇이 바뀌었나」를 본다(필드가 한 칸 밀린 리더, 엉뚱한 칸에서 읽은 플래그).
  폴더 = `golden.json`(`{"prefabs": {"묶음/이름": {"client": "en", "pack": null}}}`) + `<묶음>/<이름>.json`(들여쓰기·키 정렬); 추출 JSON은 게임
  데이터 파생물이라 공개 저장소 밖(관리자 폴더). 한 번에 한 클라이언트(`--client cn` + CN 클라·CN CAB 색인), `update --add 묶음/이름`으로 더함,
  `--only`로 일부만. 텍스처·메시 내용은 비교 안 함(JSON이 주는 이름만). 묶음 = `unverified`의 드문 쪽부터 덮기 전체(2026-10-20 47개: EN 35 · CN
  12 — 관리자 결정 2026-10-20: 추출 골든은 추출기 회귀 장치라 화면 대조와 따로 가고, 대조 여부는 `fx-verified.json`이 표시).
- **이벤트 기록 골든 (2026-10-20)**: 서명과 추출 JSON 골든은 프리팹 그림만 보고 「언제·누구에게 트나」(바인딩: `fxgame.js`·`fxmap.js`·추출
  `modes.json`/`index.json`)는 못 본다. `tools/fx-golden.mjs`가 골든 전투 묶음(`tools/golden.mjs`의 roster·standins·diy·fields 94판, 2026-10-21부터 bonds·fxpaths 더해 143판)을
  실제 판 경로(`battleOf` → BattleSpec)로 돌리며 3틱마다 이벤트를 브라우저처럼 `createFxLayer({ dry: true, trace })`에 흘린다(`dry`: 아무것도
  불러오지 않고 레이어가 실패하지도 않음 — node에는 WebP가 없어 첫 로드에서 레이어가 꺼지던 것을 막음). 한 판의 기록 = 서로 다른 줄
  `<유닛> <이벤트 종류> <프리팹> → self|ally|foe`의 **집합**(횟수·시각·맞은 적의 정체는 빼서 전투 규칙이 바뀌어도 거의 안 움직이고, 바인딩이
  바뀌면 더해진 줄(+)·빠진 줄(−)이 곧 화면에서 볼 목록). 유닛 이름은 모델(spine), 적은 def id. 모델 없는 뷰에서 클립 변형을 고르는
  `Math.random`(`castGroup`)은 판마다 고정 시드. `test/golden/fx-events.json`과 비교하는 `test/render/fx-golden.test.js`(기본 = 골든 빠른 묶음,
  `GOLDEN_FULL=1` 전부, 추출물 없으면 건너뜀), 의도한 바인딩 변경 뒤 `node tools/fx-golden.mjs --update`(`--print <id>`로 한 판의 줄). 못 보는
  것: 丰川祥子의 음표(WebP 확인 뒤에만 시작), 뒷면 사본(SwitchableBackEffect
  `_backEffect` — 프레임마다 주인 방향을 보고 틂). 프리팹이 틀린 뒤 스스로 만드는 것은 2026-10-21부터 본다:
  `dry` 레이어가 틀린 프리팹의 추출 JSON만 읽어(`fxgame.js dryFollow`) OnPlayEmitter / OnFinishEmitter 프리팹을 `spawn:emit`(부모가 붙은
  유닛 기준), RandomEmitter 사본을 `spawn:random`(점)으로 실제 길과 같은 줄로 남기고, 그것들이 만드는 것도 따라간다 — 부모가 끝까지 사는지는
  안 따지므로 OnFinishEmitter 프리팹도 틀 때 같이 적힌다. 실제 길의 RandomEmitter 사본(`emitCopy`)도 같은 날부터 `trace`에 나온다. 드문 쪽부터
  상태 이상 이펙트도 같은 날부터: 도구가 뷰에 `app.js`처럼 상태(`'status'`·fx `parry`/`stacks`)를 넣고 프레임마다 `fxstatus.js
  syncStatusFx`를 돌려 `statusOn`의 trace를 남긴다 — 그 오퍼레이터 자기 묶음의 프리팹이면 `<유닛> status <프리팹>`, 아니면(기절·감속·남이 건
  버프) 입은 유닛의 편만 `- status <프리팹> → ally|enemy`(누가 맞는지는 전투 규칙). 드문 쪽부터 덮기 47개 중 기록에 나오는 것: 2026-10-20
  31개 → 2026-10-21 34개(니어 더 래디언트 나이트 S3 `buff_03_a`·에이야퍄들라 더 크비트 아스카 S3 `weapon_04`·战栗 `common_buff_thrill`) → 같은 날 39개:
  - 보드 연출: 판이 열릴 때 `app.js enterBattle`처럼 `setStorm`을 불러 전장 #06 모래폭풍(`- storm <프리팹>`: 카메라 모래·토석 구조물 표시)을 남긴다.
    `setStorm`·라플란드 더 데카덴차 S3 늑대(`wolfFx`, `spawn:wolf`)는 브라우저에서 불러온 뒤에 틀던 길이라 `dry`가 trace 전에 막혔다 — 이제
    불러오기 전에 trace(늑대는 8판에 이미 있었음).
  - bonds 묶음(맹약 문턱·최고 단계 판): 위수 협의 템플릿 이펙트(`tplfx`)가 거기서만 남(에기르 맹약 `bond_aegir_eat_01`).
  - `fxpaths`(`tools/golden.mjs fxPathScenarios`, 전투 골든 `FAMILY_NAMES` 밖 — 전투 다이제스트 없음): 골든 판이 안 지나는 이펙트 길의 전용 판 —
    켈시 에스페란타 S3 앵커 비행·착지(diy 묶음은 소환물을 안 놓음), 안젤리나 더 멜로우 위시 S2 위·아래 활공(배치가 오른쪽만 봄)·S3 비행(범위
    안 막히지 않은 비행 적이 필요).
  - 남은 8개는 골든이 아니라 렌더가 안 트는 것: 프라마닉스 더 프레리타 `sbell2_tile_defrost`·사리아 `demkni_buff_01_self`·카넬리안
    `billro_beidong_buff_03`·엔텔레키아 `etlchi_skill_03_line_01_end`, 실버애쉬 더 레인프로스트 S3 `svash2_skill_03_trail_02`(클라 투사체
    `_effectsAlignToProjectileDirection`, `_trail_left/_right_01`과 함께 렌더에 바인딩 없음), `map_act1autochess_place_01`(2026-11-26 정정: 공개 표
    `battle_misc_table` 위수 협의 `effectConfig.buildableTileHintEffect` — 준비 단계 칸 표시, 위 「적 범위 공격의 경고 칸」), `S_desert_wall_02_start_Mesh`(장치 모델로 구워 `official.js`가 그림 — 아래 「战场#06 沙尘暴 연출」),
    `screen_desert_down_to_up`(m06의 위 방향 폭풍 장치 `#2`는 어디서도 켜지지 않음; 서명은 기록되는 `up_to_down`과 같음 107개).
- **입자 필드 — 모듈 안까지 (2026-10-26, 관리자 요청 「새 오퍼레이터마다 일일이 대조하지 않게」)**: 酒神 S2 타격 물결이 2.7배 높았던 것(위 「입자 크기
  방식 Local — 부모 크기 무시」)은 추출기가 `scalingMode`를 `scaling`으로 옮겼는데 플레이어가 한 번도 안 읽은 탓이다. 보고는 모듈을 통째로만 봐서(읽는
  모듈이면 그 안의 어느 필드든 통과) 못 잡았고, 미검증 서명도 키가 있느냐만 봐서(모든 계에 있는 `key:…scaling`은 첫 검증 프리팹으로 「검증됨」) 못 잡았다.
  - 이제 `fx_coverage.PS_FIELDS`가 그리는 ParticleSystem(읽는 모듈 중 켜진 것)·ParticleSystemRenderer의 **필드마다** 처리를 적는다: 옮겨 재생함(`_K`
    추출 키) · 일부 값만 재생(`_V`, 다른 값 보고) · 가정값(`_A`, 다르면 보고 — 옮기지 않거나 옮기고 안 읽는 것) · 차이 없음(`_N`, 까닭). 필드마다 의미가
    있을 때만(`when`: 원뿔의 호, 축별 값 등) 본다. 표에 없는 필드(클라 갱신·새로 읽는 모듈)는 `field … (not classified)`로 `new`. CustomData를 켰는데 렌더러의
    사용자 정점 스트림이 꺼진 계(Unity는 셰이더에 커스텀 값을 안 넘김)·플레이어가 모르는 스트림 순서도 같은 종류로 보고(도넛의 호는 2026-10-26 묶음 U부터 재생).
  - `test/fx-coverage.test.js` 「PS_FIELDS」: `_K`·`_V` 필드는 `fx_extract.particle_system`(+ `vel_ol`, 렌더러를 넘기는 걷기)이 읽고 그 키의 끝 이름을
    `fxplayer.js`가 읽어야 통과 — 추출만 하고 재생하지 않는 키는 `_A`로 옮겨야 하고, 그러면 그 값이 보고에 나온다(`prewarm`을 `_K`로 바꾸면 실패함을 확인).
  - 서명에 값 조합: `ps:scaling=<v>`(크기 있는 부모 밑이면 `@scaledParent`), `ps:align=<v>`, `ps:uv.anim=<v>`, `ps:trail.mode=<v>`.
  - 첫 전수(EN 클라, 운영자 묶음 2,158 프리팹 · 그리는 입자 계 12,662): 표에 없는 필드 0. 재생하지 않는 것 44항목(`--coverage`가 CN 클라 묶음까지 걸어 하나 더 — 켈시 에스페란타 S3 순간이동의 모서리 방출 간격, 적 묶음에서 정점 스트림 순서 둘)을 `KNOWN` todo로 둠 — 방출·운동
    (이동 거리당 방출 198 프리팹 — 그것만 쓰는 계는 아무것도 안 나옴, 반복 계 `prewarm` 510, 노이즈 흐름 `scrollSpeed` 634, 원뿔 부피 길이 214, 호 방식
    141·간격 102, 궤도 속도 46 등)과 그리기(텍스처 시트 무작위 줄 172, 속도 방향 빌보드 82, `m_SortMode` 72, 정렬 레이어 16, 입자 꼬리 텍스처 방식 50 등).
    수는 프리팹 수. 고치는 순서는 관리자 노트.
- **입자 밖 필드 — 다른 컴포넌트·스크립트·재질 (2026-10-26, 관리자 요청 「다른 사각지대가 더 없는지」)**: 위 입자 필드 검사와 같은 구멍(컴포넌트를 통째로만
  봄)이 나머지에 그대로 있었다 — 첸 더 던스트릭 S1 시작의 `dao_di_dm`은 MeshRenderer가 꺼져 있는데(켜는 클립 트랙도 없음) 우리는 그렸고, 투사체
  `ProjectileEffect._randomAngle`(매번 다른 각도)은 아무도 안 읽었다.
  - 이제 `fx_coverage.COMP_FIELDS`가 GameObject·Transform(RectTransform)·MeshRenderer·MeshFilter·TrailRenderer·LineRenderer·SkinnedMeshRenderer·
    Animator·Animation·재질과 추출이 읽는 클라 스크립트(`SCRIPTS_READ` 전부, 'script:<클래스>')의 **필드마다** 같은 규칙(`_K`·`_V`·`_A`·`_N`, 그리고 옮기진
    않고 읽을지·어떻게 읽을지만 정하는 `_R`)을 적는다. 재질의 켜진 키워드는 플레이어가 따르는 것(`KEYWORDS_READ`: 키워드 자체 또는 짝 float) 밖이면 보고.
    루트 ParticleEffect가 얼굴 돌릴 때 돌리는 노드(`_rotationY`·`_rotationZ`, `_rotateType` 1·2·3)와 플레이어가 이름으로 찾는 첫 `rotation_y`·`rotation_z`가
    다르면 보고(`turned_nodes`).
  - `test/fx-coverage.test.js` 「COMP_FIELDS」: `_K`·`_V`·`_R` 필드 이름은 `COMP_READERS`의 `fx_extract.py` 리더가, `_K`·`_V`의 키 끝 이름은 렌더
    (`fxplayer.js`·`fxgame.js`·`fxpoints.js`·`fx/*.js`)가 읽어야 통과, 읽는 스크립트마다 표가 있어야 통과. 처음 돌렸을 때 옮기기만 하고 렌더가 안 읽는 키
    18개가 나와 `_A`로 옮김(트레일 `emitting`, FollowMountPoint `followScale`·`onlyPauseWhenInvalid`·`useBehaviourPause`, 뒷면 `predict`, 동적 선
    `tween`·`finishBuff`, 날기 `anySide`, 멈춤 `meshOff`·`notDummy`, 얼굴 전환 `beh`·`check` 등 — 버프 진행률 `max`·`prog`는 키트 fx 'buffProgress'가
    손으로 줌).
  - 첫 전수(운영자 묶음 EN + CN, 적 묶음 EN): 표에 없는 필드는 CN 클라의 새 필드 5개뿐 — `ParticleEffect._disableBattleEffectShrink` 91 등, 모두 기본값으로 보여
    가정값으로 둠 [추정: 이름으로 본 뜻]. 재생 안 하는 것 41항목을 `KNOWN` todo로(수는 운영자 / 적 프리팹): 꺼진 MeshRenderer 11 / 0, 재질 둘인
    MeshRenderer 3(Unity는 마지막 부분 메시를 한 번 더 그림), 재질 없는 MeshRenderer 4 / 1, 꺼진 스크립트를 켠 것처럼 읽음(FxUVTweenerAdvance 23 / 7,
    FxUVRotation 3, FxDelay 2, FxUVTweener 1)·꺼진 Animator 1, 투사체 `_randomAngle` 7·`_rotate180Y` 2·`_resetMainDir` 0 8 / 11·`_mainDir` 7 / 3,
    `_maxLifetime` 11 / 6, `_isLoop` 857 / 253(같은 키 반복 이펙트를 한 자리에 3개까지 — 겹칠 때만), FollowMountPoint `_followScale` 23 / 10 등, 멈춤 조건
    `immune` 11 / 4, `useSharedMaterial` 51 / 5 [추정: 같은 재질끼리 한 오프셋], 트레일 정렬 TransformZ 2·텍스처 방식 DistributePerSegment 7, 다른 층(0)의 노드 4,
    동적 선 플래그 7종, 정렬 레이어(MeshRenderer 11 / 1·TrailRenderer 2 — 「그리기」 todo).
- **꺼진 컴포넌트·재질 여럿 — 공식처럼 (2026-10-26, 위 todo의 첫 묶음)**: 위 전수에서 「보이는 것」을 고침. 수는 운영자 / 적 프리팹.
  - **꺼진 MeshRenderer**(`m_Enabled` 0, 11 / 0): 추출이 `nodes[].mesh.off` 1을 쓰고 플레이어가 숨김 — 클립의 `mr:enabled` 트랙이 켜면 보인다. 공식
    클라에서 확인: 이 11개 프리팹의 어느 클립도 그 렌더러의 `m_Enabled`를 움직이지 않음(대개 클립이 켜는 꺼진 노드 위 — 노드만 켜지고 렌더러는 꺼진 채). 보이던
    차이: 첸 더 던스트릭 S1 시작 `dao_di_dm`, 라플란드 더 데카덴차 S1·S2·S3 시작의 첫 베기 `lap_s*slash01`(자식 베기는 켜져 있어 그대로), 무에나 S2 시작
    망치 메시 5개·S3 버프 `piao_dm`·`swirl_03d3_dm`, 노시스 S2 범위 `002`(노드도 꺼짐). 스크립트도 안 켠다(공식 클라에서 확인, 2026-10-26): 이펙트 쪽에서
    렌더러를 켜는 것은 멈춤 조건 `PauseEffectIf._disableMeshRendererWhenPause`와 `FxLODSetting.RevertToHighDetail`(그 `_disableObjects`)뿐인데 이 11개
    프리팹엔 둘 다 없고, 켜진 Lua 핫픽스 목록에도 이펙트 것이 없다.
  - **꺼진 스크립트**: Unity는 꺼진 Behaviour의 `OnEnable`·`Update`를 부르지 않으므로 추출이 읽지 않는다 — 자식의 FxDelay(위셔델 S2 시작·과부하 시작의
    가지 둘: 늦춤 없이 바로), FxUVTweener·FxUVTweenerAdvance(24 / 7, 그중 흐름 속도가 있던 22 / 7: 케이퍼·그레인버즈·루실라·인사이더·언더플로우·벤델라·
    라플란드 더 데카덴차의 투사체 꼬리, 무에나 S3 버프, 미즈키 S3 시작, 적 투사체 꼬리 — 텍스처가 흐르지 않고 재질의 오프셋 그대로), FxUVRotation(비나
    빅토리아 S1·쏜즈 더 로드스타 S3 소환물 — 안 돌아감). 꺼진 Animator·Animation은 클립을 안 읽음(에이야퍄들라 더 크비트 아스카 S3 무기: 나무가 0.83초
    동안 녹아 나오지 않고 바로 보임) [화면 미확인]. 공식 클라에서 확인(2026-10-26): 이펙트 코드가 켜는 Behaviour는 루트의 FxDelay 하나 —
    `Effect.Awake`가 루트 자기 것만 쥐고 `Effect.OnBeforePlay`가 재생 때 켬(`OnEnable`에서 끔) — 이라 **루트의 FxDelay는 꺼져 있어도 늦춘다**(추출이 그대로
    읽음; 지금 꺼진 루트 FxDelay는 없음). Animator·UV 스크립트를 켜는 이펙트 코드는 없고(무기 Animator를 건드리는 오퍼레이터 전용 코드도 없음), 클립
    트랙·켜진 Lua 핫픽스도 없다.
  - **재질 여럿**: Unity는 렌더러의 재질 i를 부분 메시 min(i, 부분 메시 수 − 1)로 그린다 — 메시 파일 `sub`(부분 메시가 둘 이상일 때 각각 [첫 인덱스,
    인덱스 수]), 노드 `mesh.more`(둘째 재질부터, 빈 칸은 null). 미즈키 S3 시작의 메시 9개(부분 메시 하나에 재질 둘 — 같은 메시를 둘째 재질로 한 번 더)
    [화면 미확인]; 노시스 S2 범위 `001`·`004`는 부분 메시 둘에 같은 재질 둘이라 보이는 차이 없음. 더 그리는 것은 첫 메시의 자식이라 렌더러 스위치·앞뒤 층을
    같이 따르고, 클립의 재질 값(`mat:`)은 렌더러의 재질 전부에 간다(Unity 애니메이터는 렌더러의 속성 블록에 씀). 공식 클라에서 확인(2026-10-26):
    FxUVTweener·FxUVTweenerAdvance는 첫 재질만 움직임(`activeMaterial` = `useSharedMaterial`이면 공유 재질, 아니면 `Renderer.materials`의 첫 칸),
    FxUVRotation은 렌더러의 속성 블록에 칸 번호 없이 써서(`Renderer.SetPropertyBlock`) 재질 전부 — 플레이어도 메시의 `more`·입자 꼬리 재질까지 돌린다.
  - **재질 없는 MeshRenderer**(4 / 1: 클레멘티아 S3 버프 둘·노시스 S3 버프·패신저 S2 버프, 적 공격 하나): 전부 꺼진 노드 위이고 켜는 클립이 없어 공식도
    아무것도 안 그린다 — 화면 확인 불필요. 보이는 노드(켜져 있거나 클립이 켜는)에 생기면 `field` 「MeshRenderer.m_Materials empty on a node that shows」로
    보고(`fx_extract.py no_material`).
- 기준선의 큰 todo(비공개 조사 기록에 전체 목록): ~~`FollowDirection` 183개~~(2026-10-22 읽음 — 위 「이펙트 방향」) · ~~셰이더 `_CullMode`·`_ZWrite`·Disturb
  Origin `_SrcBlend`·`InheritVelocityModule`·`CollisionModule`·`SizeBySpeedModule`·Unity 기본 입자 재질·레거시 셰이더~~(2026-10-22 — 위 「입자 모듈·셰이더
  패스 상태」) · ~~`FxLODSetting` 37~~(2026-10-23 — 아래 「저사양 이펙트 — FxLODSetting」) · Shape Mesh 36(점으로 대체) · 기본 상태 밖 Animator 클립 23 · 클립이 움직이는 입자 모듈 값·트레일 길이·UV 흐름 속도(`EmptyEffect`·`OnPlayEmitter` /
  `OnFinishEmitter`·`PauseEffectIf` 등 멈춤·끝 스크립트는 2026-10-21에 읽음 — 위 「OnPlayEmitter · OnFinishEmitter」·「이펙트 멈춤·끝 조건」). 재질에 저장 안 된 셰이더 속성을 움직이는 트랙은 2026-10-21에 고침(아래
  「RandomEmitter · FlyToPredefinedLocation」의 셋째 항목).

### 저사양 이펙트 — FxLODSetting (2026-10-23, 추출 누락 기준선의 todo, 공식 클라에서 확인)
- 무엇: 이펙트 루트의 `FxLODSetting`(추출 프리팹 운영자 42·적 49, 모두 루트) — `_disableObjects`(끌 노드)와 `_particleDetailsHookers`(시스템 + `_detailPercentage`,
  0.3–0.8). 클라는 `Effect.Awake`에서 루트의 것만 잡는다(`GetComponent`).
- 언제: `Effect.OnAllocate`가 기기 등급 `GradingController` 설정 `HIGH_LEVEL_EFFECT`가 꺼졌을 때(저사양 기기) `FxLODSetting.ApplyLowDetail`을 부른다.
  또 `ParticleEffectManager.RegisterParticleEffect`가 활동별 설정 `ParticleEffectManagerConfig.forceUseLowDetailFx`(battle_misc_table
  `particleEffectManagerConfigs`)가 켜졌을 때 부르는데, 표에는 `act1vhalfidle` 하나뿐이고 위수 협의(act2autochess)는 없다(기본값 거짓). 고사양에서는 아무것도 안 바뀐다.
- 저사양에서 하는 것: `_disableObjects`마다 `SetActive(false)`와 그 Renderer `enabled` 거짓. 시스템마다(`ParticleDetailsHooker.ApplyLowDetailPS`) 방출의
  rateOverTime(상수·두 상수·곡선 배수)과 모든 burst 개수 곡선에 `_detailPercentage`를 곱한다.
- 구현: `fx_extract.py lod_setting` → 프리팹 `lod` { off: [노드], ps: [[노드, 비율]] }(`--finish-only`도 씀). `fxplayer.js FxInstance`가 품질 'medium'일 때만
  `off` 노드를 끄고(가지 지연으로 다시 켜지지 않음), 걸린 시스템은 방출 배율로 품질 'medium'의 일괄 0.6 대신 그 비율을 rate와 모든 burst(0초 burst 포함)에 쓴다
  (`ParticleSystem.rateK`·`burstK`). 걸리지 않은 시스템과 'high'는 그대로(우리 품질 '중'을 클라의 HIGH_LEVEL_EFFECT 꺼짐에 맞춤 — 품질 '중'은 원래 우리 성능 설정).
  렌더 부하 단계 2 이상이 'high'를 'medium'으로 트는 것도 같은 길이다.
- 추출: 운영자 15·적 13 묶음을 기록된 출처대로 다시 뽑아 전후 대조 — 바뀐 파일 93개, `lod` 92개(새 키)와 `mcmstr_buff_04_start`의 `velOL`·트랙 이름 하나뿐.
  추출 JSON 골든 EN 2·CN 1(`lod`만). 확인 `test/render/fx-lod.test.js`(플레이어 'medium'/'high'·추출기 필드 읽기), `test/render/fx-clip-values.test.js`(VelocityModule 켜는 클립).
  [실제 판 이상 없음 2026-10-28] 품질 '중'에서 스즈란·엑시아 등 해당 프리팹의 모습.

### 바인딩 표 — 손 표를 클라 키로 대조 (2026-10-22, 관리자 결정 2026-10-22)

- 무엇: 손으로 쓴 이펙트 표의 항목마다 그 항목이 가리키는 클라 키를 `cite`(`render/fx/cite.js`)로 단다 — `kitofficial.js KIT_OFFICIAL`, `fxstatus.js`
  (`STATUS_FX`의 오퍼 버프 셋·`SOURCE_FX`·`KEY_FX`·`LAYER_FX`·`STACK_FX`·`END_FX`), `fxmap.js`(`TALENT_ALWAYS`·`NOTE_FX`·`DEPLOY_FX`). 렌더는 `src`를
  읽지 않는다(동작·이펙트 골든 그대로). `fxgame.js` 함수 안의 프리팹 이름은 테스트의 옆 목록 `FXGAME`(이름 → 클라 키)에 둔다. 키는 버프 템플릿·버프
  키(`horn_t_1[muso]` — 그 템플릿이 만드는 버프까지), 투사체(`projectile_chr_ines_guard`), 프리팹 경로(`char_1046_sbell2/Others/Direction/Talents/1/
  SnowAccumulation` — 그 아래 GameObject까지).
- 표는 출처로 나눈다(관리자 결정 2026-10-22):
  - 버프 템플릿 행: `tools/build-fx-templates.mjs`가 공개 데이터셋 Kengxxiao ArknightsGameData `gamedata/battle/buff_template_data.json`(en_US에 있으면
    그것, 없으면 zh_CN — 행에 `cn: true`)에서 만든다 → `tools/assets/fx-templates.json`(추적; 클라 없이 테스트가 돈다). build-data와 따로 둔 까닭: 게임이 읽는
    데이터가 아니라 검사용이고 원본이 둘 합쳐 약 45 MB. 범위는 풀 오퍼·토큰 코드로 시작하는 템플릿, 스킬·재능·모듈 블랙보드가 가리키는 템플릿, 모드 공통
    (원소 폭발·战场#06 沙尘暴·알리스테어 장비), 그리고 그것들이 부르는 템플릿·소환하는 적의 템플릿. 행 `{ key, src, moment, kind, fx, target, life, conds }` —
    `conds`는 조건 노드 이름만(방향·스킬 번호·모드·스택 수·버프 키는 괄호에 하나), 노드 트리는 옮기지 않는다. 조건 노드는 같은 목록에서 **뒤의** 노드만
    막는다(2026-10-23 고침: 추출기가 앞 노드의 행에도 뒤 조건을 붙여 15행이 틀렸다 — 夕 T1 `dusk_t_1[atk]`·琳琅诗怀雅 T1 `swire2_t_1[atk]`·信仰搅拌机 T1
    `[attr_stack]`·焰尾 T1 섬광은 조건 없는 행, 泥岩·耀骑士临光 S2 층의 조건 수, 圣聆初雪 T1 적 타격의 `CheckSkillIndex`).
  - 클라 전용 행(`abilityBuff` 능력이 쥔 버프 · `ability` 이미터와 이펙트 필드 · `projectile` · `token`): `tools/local-extract/fx_bindings.py`가 로컬 클라
    (EN, EN에 없는 것은 `--cn`)에서 `public/assets/local/fx/bindings.json`으로 — git이 무시하고 공개하지 않는다.
- 검사(`test/render/fx-bindings.test.js`, 판단은 `test/helpers/fxBindings.js`): 인용한 키의 행(그 키가 만드는 버프, 그 버프의 템플릿까지 따라감)에 항목의
  프리팹이 있고, 수명(한 번 / 지속, LIMITED 초)과 쪽(능력 버프의 OWNER / TARGET)이 맞는가. 어긋남은 `KNOWN`에 종류와 이유로 — 고치면 그 줄을 지운다.
  클라 전용 표가 없으면(클라우드·CI) 템플릿 행으로 보이는 것만 판단한다.
- 아무것도 안 트는 행: 같은 테스트의 `UNPLAYED`(템플릿 행, `key|prefab` → 조건 없음 / 렌더가 판단할 수 있는 조건 / 그 밖 조건 / 방향 사본 / 다른 프리팹이
  내보냄) — 추출 이펙트 목록(`index.json`)이 있을 때만 돈다. 렌더 코드의 이름, 공격 모드 바인딩, 이름 규칙, 손 표가 만드는 이름을 「튼다」로 센다.
  클라 전용 행의 목록은 관리자 노트에.
- 갱신: `node tools/build-fx-templates.mjs`(`--offline`은 캐시로), `.venv-extract/bin/python tools/local-extract/fx_bindings.py --cn <CN Arknights_Data>`,
  그다음 `node tools/build-fx-plays.mjs`(계획의 인용 키를 바꿨을 때도).
- 템플릿이 쏘는 투사체(2026-10-23): `fx_bindings.py`는 풀 프리팹이 부르는 투사체에 더해 풀 템플릿(`fx-templates.json templates`)이 이름을 부르는 투사체도
  읽는다 — 실버애쉬 더 레인프로스트 S3 `svash2_s_3[bird_on_self]` → `projectile_chr_svash2_s3_bird_self`(`_effectsAlignToProjectileDirection` = 렌더가 트는
  `svash2_skill_03_trail_02`). 그 행의 `char`는 부른 템플릿 키.
- 클라 키로 재생(묶음 K2, 2026-10-23, 관리자 결정 2026-10-23: 키는 렌더 표에 단다 — 시뮬은 그대로): `kitofficial.js` 계획의 재생은 프리팹 `n` 대신 그 계획이
  인용한 키 `tpl`을 줄 수 있다 → `tools/build-fx-plays.mjs`가 두 표에서 인용 키마다 조건 없는 행(추출된 프리팹만)을 역할로 나눠
  `public/assets/local/fx/plays.json`(git 무시, 추출 이펙트와 함께 배포)에 쓰고, `fxgame.js`가 `modes.json`처럼 불러 `kitOfficialPlan`이 펼친다(`tplPlays`).
  역할: `held` 버프가 만드는 이펙트·능력 `_effects`·끝까지 가는 시전·주인이 쥐는 템플릿 이펙트(계획의 `life` 동안; 없으면 그 키의 LIMITED 초) · `once`
  ON_BUFF_START CreateEffect·한 번 시전·IMMEDIATELY 버프 · `end` ON_BUFF_FINISH/ON_OWNER_FINISH(`life: 'unit'`의 `end`) · 투사체 키의 `trail`
  `_mainEffect`·`reach` `_effectsWhenReached`·`hit` `_effectsWhenHit`(있을 때만). 다른 시점의 행(공격 명중, 투사체의 다른 필드, ON_TAKE_DAMAGE …)은 키의
  재생이 아니다. 파일이 없으면 그 재생은 없고 이벤트는 대체 그림으로 남는다(상태 이펙트·상시 재능은 안 그려지고, 토가와 사키코 음표는 화살로 남는다).
  범위는 손 표 전부가 인용한 키(`citedKeys`: `KIT_OFFICIAL`·`fxstatus.js` 표·`TALENT_ALWAYS`·`NOTE_FX`).
  - 키트가 코드에 적은 키(2026-11-05): 키트의 문자열(주석 제외) 중 행의 키인 것(`kitNamedKeys`, `char_`·`skchr_`·`sktok_`·`token_`·`projectile_`로 시작하는 것 제외)도
    `plays.json`에 들어가고 `b`(번들)가 붙는다. 손 표 줄 없이 재생된다 — 손 표가 있으면 그쪽이 먼저. 시뮬 동작은 그대로이고, 새 키트가 키를 이름으로 쓸 뿐이다.
    ① 피해·치료의 `moment`: 그 키의 효과 행이 맞은 유닛에 프리팹 하나를 말하면 `moment`(`momentOf`)로 적히고 `kitofficial.js momentPlan`이 맞은 유닛에 한 번 튼다.
    번들이 그 오퍼레이터 것일 때만. 행이 정하지 못하면 손 계획을 쓴다: 프리팹이 둘 이상, 주는 쪽(`BUFF_SOURCE`·`MODIFIER_SOURCE`) 행, 주는 버프의 ON_*OUTPUT* `BUFF_OWNER`, 버프 자체의
    이펙트가 따로 있음. 지금 손 계획이 있는 15개 키는 모두 같은 프리팹을 말한다(`test/render/kit-named-keys.test.js`).
    ② 상태: 상태 키가 클라 키(`:<id>` 제외)면 `fxstatus.js namedSpec`이 `KEY_FX` 줄 없이 그 버프가 쥐는 이펙트를 프리팹 자신의 `_spawnLocation`으로 그린다. 조건 뒤에만 쥐면
    `keyedAll`처럼 조건이 성립한 것으로 본다. 이름 규칙으로 풀 수 없는 것(방향·중첩·적/아군 갈림)은 손 표에 둔다.
  - 상태 경로를 처음 쓴 키트(2026-11-06, 바이슨·우요우): `test/helpers/fxBindings.js unplayed`가 `b`가 붙은 키의 `held`·`when`·`moment`를 재생으로 친다. 밑줄 없는 키(`cripple`)는 `kitNamedKeys`가 읽지 않으니 `KEY_FX`에 적는다. 이름 규칙이 같은 프리팹을 시전자에게 켜면 `KIT_OWNED`에 넣는다(`bison_skill_02_buff`, `nothin_skill02_buff_*`).
  - 쏜즈 더 로드스타 S1(2027-01-01): 연금 유닛의 영역 안 아군은 `thorns2_s_1[buff]`를 유닛마다 하나씩 쥐고(`op-thorn2.js guardArea`의 버프 키가 클라 키 그대로, 출처는 그녀), 그동안 `thorn2_skill_01_buff`가
    아군마다 하나 보인다(공식 템플릿 `thorn2_s1_buff`의 `overrideEffectKey`, `_hookEffectKeyFromSourceProjectile`이라 그녀의 스킨 것으로). 전에는 버프가 상태를 안 보내 아군에게 안 나오고,
    이름 규칙이 시전 때 그녀에게만 틀었다. 재발 방지: `test/content/kits_alt_t5.test.js` 「引星棘刺 S1 度算浪波」 두 시험, `test/render/status-buff-fx.test.js` 「引星棘刺 S1」. [화면 미확인]
- 연결 보고(2026-11-05): `node tools/fx-wiring-report.mjs --id <charId>` — 오퍼레이터를 더한 뒤 남은 연결을 읽기만 해서 보여 준다. `foreign`(2026-11-06) 행이 가리키는데 어디에도 안 뽑힌 프리팹 — 다른 번들·공용 번들에 있어 추출이 놓친 것(`fx_extract.py --bundle <그 번들> --prefab <그것>`), `unplayed` 아무도 안 트는 행과 목록의 상태(없으면 NEW),
  `nameless` 행·표·모드·이름 규칙·다른 프리팹의 연결(`prefabLinks`: 방향 짝 등) 어디에도 안 걸리는 프리팹, `overlap` 손 표나 키트가 이름을 쓴 키가 그리는 프리팹을 스킬 발동의 이름 규칙도 시전자에게 트는 경우, `keyless`(`--id`일 때만, 2026-11-06) 버프 템플릿의 프리팹인데 어느 키트도 키를 안 쓰고 손 표도 안 그리는 경우: 틀어져도 이름 규칙으로 시전자에게 시전 때 나온다. 키트가 버프로 입는 키(`worn`, 키트 코드에서 `moment`·`hitFx`·사건의 `k`·`buff`로 넘기지 않는 키)의 프리팹은 이름 규칙이 자동으로 뺀다(`fxstatus.js wornPrefabs`, 2026-11-06: 바이슨 S2 자기 버프가 스킬과 상태로 두 번 시작했음). 그 밖의 `KIT_OWNED`는 자동으로 만들지 않는다:
  인용 키로 만들면 그 키의 다른 행 프리팹까지 꺼진다(가비알 디 인빈서블 S2 `gvial2_skill_2_buff_02`·페넌스 S2 `judge_skill_02_buff_01` 등 2026-11-05 대조). 그래서 겹침은 보고하고 사람이 판단한다.
  - 겹침 판정(2026-11-15): 전 오퍼레이터의 `overlap` 13건을 실제 이펙트 층(캔버스 없는 층에 스킬 발동 사건)으로 재 보니 전부 시전 때 시전자에게 나왔다. 12건은 손 표가 다른 유닛이나 다른 때에 이미 그리는 것이라 `KIT_OWNED`에 넣었다. 대상과 그리는 표는 이렇다. 엑시아 더 뉴 커버넌트 S2 방벽(`angel2_skill_2_buff_01`은 본인 상태, `_02`는 공격 속도를 빼앗긴 아군 상태 — 이름 규칙이 둘 다 본인에게 틀었다), 시빌라이트 에테르나 S2 미진 복귀(`cetsyr_skill_02_trail_start`, 미진마다 `motes` `ready`), 프로스트리프 S2·미즈키 S2·치우바이 S1 속박(적, `SOURCE_FX bind`), 이네스 S3 표식 회수(`ines_skill_03_getLabel_range_01`, 표식이 날아 돌아온 뒤 본인), 루멘 S1 치유 비(탄의 대상, `healField`), 니어 더 래디언트 나이트 S2 방패 첫 층(`LAYER_FX`), 팔라스 S3 축복(축복을 쥔 유닛, `KEY_FX pallas:blessing`), 페페 S3 스택 범위(주 대상, `stacks`), 레코드키퍼 S2 보호(치료한 아군의 10초 상태 — 치료마다 대상에게 한 번 틀던 `skillHit` 사본도 같이 빠짐). 근거는 클라 행의 대상·수명이다. 미즈키 행의 `_buffs OWNER`는 추출기의 기본 표시(`fx_bindings.py TARGET_FIELDS`에 `_buffs`가 없음)이고, 수명 `@unmovable` 0.8초가 스킬 설명의 「0.8초 속박」과 같아 적 쪽이다. 가비알 디 인빈서블 S2 `gvial2_skill_2_buff_02`는 그대로 둔다. S2 스킬 프리팹 `skchr_gvial2_2`가 `_buffs`로 스킬 동안 본인에게 주는 버프(키 `gvial2_s_1`)이고, 키트가 부르는 같은 이름의 키는 S1 템플릿(흡혈 치료의 순간, 손 계획이 `gvial2_skill_1_heal`만 틂)이다. 이벤트 골든은 그 사본들만 빠짐(`test/golden/fx-events.json`). [화면 미확인]
    재발 방지: `test/render/fx-overlap.test.js`(전 오퍼레이터의 `overlap` = 예외 목록 `OVERLAP_OK`, 양방향 — 새 오퍼레이터의 겹침은 `KIT_OWNED`나 이유가 붙은 예외로만 통과)
  - foreign 판정(2026-11-15): 클라 행이 부르는데 우리 어느 묶음에도 없던 프리팹 15줄(9종)을 이 모드에서 나오는지로 갈랐다. 나오는 셋은 그 오퍼레이터 묶음에 `--pack`으로 뽑아 이었다.
    - 엑시아 T2 「천사의 축복」: charpack `Talents/2`의 능력(`_selfOption` 1·`_maxNum` 1)이 버프 `angel_t_2`(INFINITY, `overrideEffectKey` `angle_buff_00_start` — 반복 깃털)를 본인과 아군 하나에게 준다. 본인은 `fxmap.js TALENT_ALWAYS`로 배치부터, 아군은 시뮬의 `talent:angel_bless_ally` 상태(`fxstatus.js KEY_FX`)로. 번들 이름은 클라 철자 그대로 `angle.ab`.
    - 티티 T2 「勇气的报偿: 精力充沛」: `titi_t_2[peak_performance]`(템플릿 `peak_performance`, `FilterByTargetHpRatio`)가 주는 `peak_performance[effect]`의 `common_full_of_energy_buff_02`(`common.ab`)를 시뮬 `titi:vigor` 버프를 쥔 유닛에(키트가 그 버프를 보이는 상태로 냄 — 전투 골든은 `status` 사건 수만 움직임). 같은 키를 휴머스도 자기 프리팹으로 쓰므로 키와 프리팹을 같이 인용한다.
    - 왕(선발) S3 跟子 폭발: `skchr_wang_3/SpawnTokenS3/BuildStone`의 `wang_stone3_t[damage]` `_extraActions`가 맞은 적마다 도로시의 `doroth_bomb_hit`(`doroth.ab`)을 한 번. 키트가 폭발 피해 뒤 `battle.hitFx`로 순간 키를 왕 몫으로 달고(돌이 쏴도 렌더는 오퍼레이터로 계획을 찾음) `kitofficial.js hit`가 튼다.
    - 안 나오는 셋: 바이슨 S2(공격하지 않음), 치우바이 S1(두 시즌 모두 상점 기물이 S3이고 보충 오퍼레이터가 아님), 락락 S2 `S2Funnel`의 `_extraProjectileKeys`(골든글로우의 `projectile_chr_gdglow_funnel_s12_3`~`_6` — `RangedAttack.GatherProjectiles`가 미리 불러오기 목록에 넣을 뿐이고, private 필드를 읽는 곳이 그것 하나라 쏘지 않음, 공식 클라에서 확인). 스노우헌터 특성 `Talents/-1`의 `_effects` `common_hunter_bullet_01`은 미리 불러오기 목록이고, 트는 쪽은 HUD 탄 막대다(`ui.md` 「사냥꾼의 탄 막대」).
    - 판정은 `test/render/fx-unplayed-local-list.js FOREIGN_LOCAL`에, 보고 도구는 `foreign` 줄에 그 판정(없으면 `NEW`)을 붙인다. [화면 미확인]
    재발 방지: `test/render/fx-overlap.test.js`(보고의 `foreign` = `FOREIGN_LOCAL`, 양방향), `test/render/client-row-fx.test.js`, `test/local-patch-diy-wang.test.js` 「望 S3 跟子 burst effect moment」
  - nameless 판정(2026-11-16): 11-07에 「클라가 이름을 부르는데 안 그려진다」고 적은 9개를 다시 대조했다.
    - 팔라스 `pallas_buff_01_start`·`pallas_skill_03_buff_03`: 잇고 아래 「팔라스 기운 충만 — 출처별 이펙트 (2026-11-16)」에 적음.
    - 머드락 `mudrok_skill_01_buff`: S1 `skchr_mudrok_1`의 버프 `multi_def`의 `overrideEffectKey`. 상점 기물 머드락(`chess_char_4_18`)은 S2·S3만 써서 이 모드에 안 나온다.
    - 아이린 `irene_skill_0{1,2,3}_range_equipment_0{1,2}` 6개: EN·CN 두 클라에서 charpack·스킬 번들·모듈 번들·버프 템플릿(표와 클라 번들)·아이린 이펙트 번들(스킨 포함 73개)의 어느 컴포넌트도 이 이름을 부르지 않는다
      (모스티마의 `_range_equipment`는 범위 프리팹의 모듈 변형 `equipFx`로 이어지는데, 아이린의 범위 프리팹에는 그 컴포넌트가 없고 S1은 범위 프리팹 자체가 없다). 11-07의 「`overrideEffectKey`」는 아이린에는 틀린 기록. 나머지 82개와 같이 그대로 둔다.
    `nameless`에 남는 줄은 이것으로 모두 「어디서도 안 부름」이나 「이 모드에 안 나옴」이다(보고만 하고 시험 목록은 없음).
  - 추출본 정리(`fx_extract.py --prune`)의 함정(2026-11-15): 참조를 정해진 자리(재질 텍스처·파티클 렌더러 메시·노드 메시)에서만 모아, 스킨 메시(`skin.mesh`)·파티클 모양 메시를 못 보고 47개 이펙트가 쓰는 44개를 지웠다. 그 프리팹들을 원래 출처(EN·CN·`--pack`)에서 다시 뽑아 되살렸다(다시 뽑은 프리팹 JSON·색인은 바이트까지 같음). 이제 이펙트 JSON 어디의 `img`·`mesh`·`meshes`든 참조로 센다. 재발 방지: 원인 제거 — `prune`이 키 이름으로 JSON 전체를 훑음
  - 계획: 투사체 키 `tpl`에 `fly`가 있으면 비행 = 그 투사체의 `_mainEffect` 하나(둘 이상이면 재생 없음), `to`로 유닛에 날면 `_effectsWhenHit`가 `hit`,
    `_effectsWhenReached`는 착지점에 한 번(`after: 'fly'`); `fly`가 없으면 그것들을 `on`에 한 번.
  - 상태 스펙(`fxstatus.js keyed`): 프리팹 자리에 `{ tpl: 키 }` — 그 키의 `held` 프리팹을 버프가 있는 동안, 키의 `end`는 그 이펙트가 끝날 때 한 번
    (`END_FX`와 같은 길, `specsOf`). `fxgame.js`는 `plays()`로 넘기고, 색인은 `plays.json`과 함께 준비된다(상태·배치 때 상시 이펙트·음표가 먼저 색인을 봄).
  - 옮긴 것 — 첫 조각(계획 7): 에이야퍄들라 더 크비트 아스카 S2 범위, 프라마닉스 더 프레리타 보호점(언 칸·녹음), 켈시 에스페란타 S3 이송, 엔텔레키아 T2,
    루멘 S1 치유 비, 르무엔 T2, 글래디아 S3 대상. 둘째 조각: 상태 스펙 22(`SOURCE_FX` 束缚 5·抵抗·禁疗, `KEY_FX` 13 — 凯瑟琳 장치 표지는 끝 이펙트까지 키에서라
    `END_FX` 줄이 빠짐 —, `STACK_FX` 사리아 T1, `STATUS_FX` 空弦 铁弦), 상시 재능 4(`TALENT_ALWAYS`), 음표 7(`NOTE_FX`: 투사체 키별 궤적·명중, S1은 부채꼴
    번호의 투사체), 계획 3(琳琅诗怀雅 S3 끝 시전·동전, 新约能天使 S3 공습, 寒檀 S2 고드름). 이벤트 골든 그대로(전체 코퍼스).
  - 조건 뒤 행(묶음 K3, 2026-10-23): `plays.json`의 키마다 조건이 재진입 막기(`!CheckContainsBuff(<그 버프>)`)뿐인 행은 조건 없는 행으로 치고, 나머지는
    `when` `[{ role, n, b?: 만드는 버프, if: [조건] }]`으로 둔다. 계획의 재생·상태 스펙이 아는 상태를 주면 `render/fx/conds.js`가 행의 조건을 모두 따져 참인
    것만 튼다 — 상태가 모르는 조건(블랙보드 값·주사위·피해 필터 …)이 하나라도 있으면 그 행은 안 튼다. 렌더가 따지는 조건: 배치 방향
    `CheckCharacterDefaultDirection(UP)`(`back`), `SwitchDirection`(`dir`), `CheckSkillIndex`(`skill`, [추정: 0부터]), `CheckUnitCurrentMode`(`mode`),
    `FilterByBuffStackCount`(`stacks`, 경계 `@키`는 `bb`), `CheckContainsBuff`/`CheckContainsDerviedBuff`(`buffs` — 이름이 없는 버프는 없는 것). 지속 행(만든
    버프가 남는 것)은 「지금까지의 어느 스택 수에서 참이었나」로 보고, 그 행이 만든 버프는 다음 행의 `CheckContainsBuff`에 든다(玛恩纳 [b]는 [a] 다음);
    센 버프 자신을 만드는 행은 스택이 1 이상인 동안 참(그 행의 조건이 스택을 만든 것). `{ all: true }`는 「이 이벤트·상태가 그 키 행의 조건 전부를 뜻한다」(시뮬이
    이미 따짐) — 키의 조건 행이 조건 묶음 하나이거나 프리팹 하나일 때만(프리팹 사이를 고르지 않음, `fx-conds.test.js`).
    - `all` 해석은 관리자 결정 2026-10-23: 그대로 두되, 실제 플레이에서 이펙트가 시뮬 판단과 어긋나 보이면(나와야 할 때 안 나옴·안 나와야 할 때 나옴) 그
      항목만 손 이름으로 되돌린다. 되돌리기는 한 줄 — 상태 스펙 `keyedAll(key, bundle, frac)` → `cite(key, [bundle, '<프리팹>', frac])`, 계획의
      `{ tpl, when: ALL, …나머지 }` → 프리팹마다 `{ n: '<프리팹>', …나머지 }`(키 인용 `cite`는 그대로). 손 이름(지금 표가 주는 것, `fx-conds.test.js`가 항목마다
      고정): 계획 — 寒芒克洛丝 S2 `quadShot` `kroos2_skill_02_buff_01`·`_02`·`_03`, 烛煌 T2 `downed` `blaze2_revive_buff`·`blaze2_revive_buff_03`; 상태 — 妮芙 T1 `nymph:soul`
      `nymph_talent_buff_01`(2026-12-03 계획에서 옮김), 焰影苇草 `scorch` `reed2_debuff_01`, 束缚 伊内丝 `ines_imprison_01`·缪尔赛思 `token_10030_mlyss_wtrman_c3_debuff_01`·仇白 S1
      `qiubai_skill_01_buff`, 莎草 `papyrs_talent_01`, 异客 `pasngr_beidong_buff_01`, 溯光星源 가득 `halo2_talent_02`, 赤刃明霄陈 회피 `chen3_Shield_buff_01`, 蒂比
      회피 `tippi_buff_01`(12항목). 되돌린 항목은 여기서 지우고 「손 이름으로 남는 것」에 이유와 함께 적는다.
    - 옮긴 것: 계획 — 号角 S2/S3 과부하(방향), 佩佩 S3 범위(스택·`max`), 寒芒克洛丝 S2·烛煌 T2 쓰러짐·妮芙 T1(`all`), 凯尔希·思衡托 S3 머리 표시(재진입 막기뿐),
      缪尔赛思 복사(이벤트의 `mode`로 키를 고름); 스택 스펙 `stacked` — 卡涅利安 S3 표지·阿斯卡纶·夕·洛洛·玛恩纳(스택 수와 `max`/`mid`를 블랙보드
      `max_stack_cnt`/`mid_stack_cnt`로); 상태 스펙 `keyedAll` — 束缚 伊内丝·缪尔赛思·仇白 S1, 莎草 보호막, 异客 T1, 溯光星源 T2 가득, 赤刃明霄陈·蒂比 회피,
      焰影苇草 灼痕; `keyed` — 蕾缪安 수배(재진입 막기뿐). 이벤트 골든 그대로(전체 코퍼스).
    - 손 이름으로 남는 것(이유): 키 하나가 두 프리팹을 갖고 잡는 쪽으로 고르는 新约能天使 S2 방벽, 렌더가 모르는 조건이 프리팹을 고르는 행(텍사스 디
      오메르토사 재시전 둘째 — `CheckAbnormalFlag`에 어느 플래그인지가 없음, 佩佩 S2 단계 — 블랙보드 값, 沙尘暴 — 바람막이 `HasCertainCharacterInFrontOfMe`,
      琳琅诗怀雅 T1 [max] — `CheckCost`, 妮芙 T2 — 凋亡 종류, 泥岩 층 — 블랙보드 값, 卡涅利安 S1–S3 `[eff_cond]` — 충전 수 비교에 수가 없음), 信仰搅拌机 T1(바뀜은
      프리팹의 `SwitchableEffectByBuffStackCnt`), 충전·층·칸으로 고르는 계획(卡涅利安 T1, 圣聆初雪 T1 눈, 烛煌 S2 칸), `_mainEffect`가 둘인 伊内丝 S3 회수(선과
      궤적), 끝 이펙트를 `once`로 트는 圣聆初雪 T2, 赤刃明霄陈 T2 회피 준비(ON_BUFF_TRIGGER의 한 번 이펙트 — 역할 밖), 조건 없는 행이 없는 키.
  검사: 인용한 키만 `tpl`로, 그 키에 재생이 있음(상태 스펙·상시 재능·음표도), `plays.json`이 최신(클라 전용 행이 있을 때) — `fx-bindings.test.js`. 렌더 테스트는
  클라 전용 행 없이도 돌도록 고정 사본 `test/helpers/fxPlays.js`(손 표가 전에 직접 적던 키·프리팹 짝만)를 쓰고, 클라 전용 행이 있으면 같은 테스트가 사본을 표와 맞춘다.
  `bindings.json`은 검사용이라 사전 내려받기 목록(`build-browser-resources.mjs`)·배포에서 뺀다.
- K1 대조의 버그 후보 넷 판정(2026-10-23): 에이야퍄들라 더 크비트 아스카 S2 범위 — 고침(위 「버프 진행 단계」). 실버애쉬 더 레인프로스트 S3 — 렌더가 맞고 인용 키가
  틀렸다(`[bird_on_target]`는 다른 오퍼 위 독수리의 투사체 `projectile_chr_svash2_s3_bird`) → `FXGAME` 인용만 고침; `svash2_eagle_*`(카드 위 战鹰)는 `UNPLAYED` 그대로.
  战场#06 沙尘暴 화면 — 손이 맞음: `screen_desert_*_empty`는 이 루프 프리팹을 `_effects`로 감싼 껍데기(추출 안 됨, 위 「战场#06 沙尘暴 연출」). 엔텔레키아 S3 선 —
  손이 맞음: CreateLineEffect는 ON_BUFF_START에 한 번 만들고 프리팹이 `_holdByOwner`(추출 `face.hold`)라 둘이 서 있는 동안 남는다. 뒤의 둘은 `KNOWN`에 판정 이유로 남음.
- 한계: 정적 추출이라 「이 키가 이 순간 (이 조건에서) 이 프리팹을 만들 수 있다」까지만 안다. 코드 접두사 범위에는 같은 코드의 다른 모드 템플릿이
  섞일 수 있다(`UNPLAYED`는 풀 번들의 추출 프리팹인 행만 센다).

### 바닥 자르기 — 깊이 비교 재질 전부 (2026-10-26, 관리자 결정 2026-10-26, 공식 녹화 대조)

- 증상(관리자 아레나 제보): 酒神 S2 공격마다 3×3 칸으로 퍼지는 파란 물결 고리(`phatm2_skill_02_hit_range_01`의 `music_wave_01_large`·`_add_large`·`(1)`)가
  보이는데 공식은 땅이 가린다(관리자의 공식 영상). 그 렌더러들은 뒤집힌 부모 `ground_01` 밑이라 바닥 0.095 아래에 눕고, 재질은 `Disturb(CustomData)`
  `_ZTest` 4. 평타 `phatm2_attack_hit_range_01`·S3 `phatm2_skill_03_hit_range_01`의 물결도 같은 높이.
  (정정 2026-10-26: 물결은 바닥 아래 고리가 아니라 바닥 위로 솟는 벽이고, 과했던 까닭은 부모 크기 — 아래 「입자 크기 방식 Local — 부모 크기 무시」.
  아래 「고친 것」의 바닥 자르기는 텍사스 연기 근거로 그대로 둔다.)
- 원인: 이펙트는 보드와 깊이를 나누지 않고, 바닥 자르기를 노드가 0.25 넘게 아래인 렌더러만 했다 [그때 ASSUMED: 바닥 위 입자가 가라앉는 것을 공식 땅이 가리는지 몰라서].
- 공식: 맵은 불투명해 깊이를 쓰고, 이펙트 재질은 `_ZTest`대로 깊이 시험을 한다 — 바닥 아래 픽셀은 땅에 가린다. ZDistort 계열(위 「선발 추가 酒神 — EN
  클라이언트」 ②)이 깊이를 바닥 평면으로 올려 땅에 잘리지 않게 하는 것도 보통 재질은 잘린다는 뜻이다 — 아래 관리자 공식 녹화와 맞음. 관리자의 공식 인게임 녹화(缄默德克萨斯 S3
  발동): 칼이 꽂힌 뒤 흰 줄기·흰 연기가 0.1 s쯤 화면을 채우고, 0.2 s 뒤에는 둥근 회색 구름 없이 칼 궤적과 자국만 남는다. 우리 판은 꽂힌 뒤 0.3–0.5 s 동안
  둥근 회색 구름(`texas2_skill_03_range_start`·`_hit_02`의 `yanwu`, 노드는 바닥, `_ZTest` 4, 입자가 가라앉음)이 남았다 — 공식 땅이 가라앉는 부분을 가린 것.
  같은 자리의 흰 줄기 `yanwu_02`(바닥 0.139 아래, `_ZTest` 0)는 깊이 시험을 안 해 공식에서도 보이고 우리도 그대로.
- 고친 것: `fxplayer.js` `FxInstance`의 바닥 자르기를 깊이 비교 재질 전부로(노드 높이 기준 `UNDER_FLOOR` 삭제). ZDistort 재질은 그대로 자르지 않고 깊이만 평면으로.
  바뀌는 프리팹: 기본 스킨 2308개 중 757개(500 px 이상 161) — 공용 자가 버프 `common_ignite_*` 호의 바닥 아래 반쪽(공식 녹화의 「호가 적게 보임」과 같은 쪽),
  보호막 돔 아래 테두리, 바닥에 붙은 타격 연기 등. [추정: 이 보드의 바닥(유닛 발 높이 − 0.05) = 공식 땅 높이; 녹화는 일반 스테이지·다른 카메라, 시간 맞춤은 눈대중]
- 확인: `test/render/fx-particle-modules.test.js` 「floor cut」, GPU 전체 픽셀 비교(HEAD 대비 757개, 변형별 수는 관리자 노트). [화면 미확인: 아레나에서
  공용 자가 버프 호·缄默德克萨斯 S3 연기]

### 입자 크기 방식 Local — 부모 크기 무시 (2026-10-26, 공식 녹화 대조)

- 증상(관리자 아레나 제보): 酒神 S2 발동 뒤 공격마다 적에게 붙는 타격 물결(`phatm2_skill_02_hit_range_01`의 `music_wave_01_large`·`_add_large`·`(1)`)이
  화면 절반 넘게 솟는다. 관리자의 공식 인게임 녹화: 같은 보라 물결 벽이 적 키의 1–1.5배쯤까지만 솟는다.
- 원인: 물결은 `general_ring_75` 메시 입자(반지름 0.21, 높이 0.115 × `sizeZ` 15 × 크기 곡선 최대 1 = 높이 약 1.7)인데, 부모 `ground_01`의 크기 z ×2.73을
  그대로 받아 약 4.7로 그렸다. 이 시스템들의 `scalingMode`는 1(Local, `fx_extract.py` `scaling`)이고, Unity의 Local은 시스템 자기 노드의 크기만 쓰고
  부모의 크기는 무시한다(Unity 매뉴얼 ParticleSystemScalingMode.Local). 부모의 위치·회전은 그대로 받는다.
- 고친 것: `fxplayer.js` `ParticleSystem.useLocalScale`·`syncFrame` — Local 시스템이 크기 있는 부모(정적 크기 ≠ 1이거나 클립이 크기를 움직이는 부모) 밑이면
  입자를 대리 틀(노드의 위치·회전, 자기 크기만)로 옮겨 매 프레임 맞춘다. 방출 행렬·충돌 평면·하위 방출도 그 틀을 쓴다. 효과 쪽 바깥 틀(좌우 반전·
  `opts.scale`·기울기)은 그대로 받는다 [추정·엔진: 게임이 붙이는 바깥 크기는 프리팹 부모와 달리 남긴다]. Hierarchy(0)는 그대로, Shape(2, 3개)는 아래 「그리기 순서·시트」.
- 바뀌는 것: 크기 있는 부모 밑 Local 시스템 535개, 136 프리팹 — 酒神 S1·S2·S3 타격 물결(z ×2.73), 耀骑士临光·风笛 S3 시작(×6.4·2.0·1.6),
  隐德来希 S3 잔상(×3.3), 赤刃明霄陈 S2 타격(x −0.85: 좌우 반전도 무시) 등. GPU 픽셀 비교로 몇 개를 봄(관리자 노트).
- 확인: `test/render/fx-particle-modules.test.js` 「scaling mode」. 관리자 아레나 확인(2026-10-26): 酒神 S2 타격 물결, 耀骑士临光·风笛 S3 시작 호가
  공식에 더 가까워짐. [화면 미확인: 隐德来希 S3 잔상·赤刃明霄陈 S2 타격]

### 방출·입자 운동 — 거리당 방출·미리 데우기·궤도·노이즈 (2026-10-26, 입자 필드 전수의 todo 「emission and motion」, 공식 클라에서 확인)

입자 필드 전수(위 「추출 누락 보고」 입자 필드)가 남긴 방출·운동 항목. 처음(82ff8c7a)은 Unity 매뉴얼·스크립트 참조로 짜고 정해지지 않는 것을 추정으로
두었다가, 같은 날 공식 클라(엔진 2021.3.39f1의 입자 모듈)에서 확인해 고쳤다(관리자 요청 「추정으로 남은 것을 공식 클라와 대조해서 확인 후 수정」).
구현은 `fx_extract.py particle_system`·`vel_ol`(새 키는 기본값이 아닐 때만)·`fxplayer.js ParticleSystem`(`advance`·`prewarm`·`orbitStep`·`noiseAt`·
`dragOf`, `shapeSample`·`arcPick`·`perlinD`).
- **이동 거리당 방출**(`EmissionModule.rateOverDistance` → `dist`): 이번 걸음의 개수 = |이미터 속도| × 값(계 시간 ÷ 지속에서) × dt, 소수는 누적
  (공식 클라 `EmitOverDistance`). 이미터 속도는 Transform의 움직임(이펙트 루트 틀 = Unity 단위, `emitterVelocity`). 그 개수를 프레임 안 1/개수 간격으로
  시작해(`StartParticles`) 월드 공간 계는 그 프레임의 이동 선을 따라 고르게 뒤로 놓인다. 클라의 FxLODSetting은 시간당 방출과 버스트만 줄이므로 품질
  배율만 곱한다. 예전엔 이것만 쓰는 계(클라 418개 — 투사체·돌진 꼬리의 별·잎·불꽃)가 아예 안 나왔다.
- **미리 데우기**(`prewarm`, 반복 계만 — 추출본 2045개 모두 시작 지연 0): 첫 프레임 전에 입자의 가장 긴 수명만큼을 1/30초 이하 걸음(최대 60)으로 돌려 둔다
  (공식 클라에서 확인: `ParticleSystem.Play` → `Simulate(0)` → `ComputePrewarmStartParameters`의 창이 수명 최대값 — 매뉴얼의 「한 주기」가 아니다, 2026-11-04;
  부 방출기 수명을 더하는 쪽은 안 읽음 [추정·엔진]; 걸음 크기는 우리 것). 끝은 주기의 처음에 맞춘다. 예전엔 반복 범위·버프·오라가 빈 채 시작해 한 주기 동안
  차올랐다. 입자 꼬리는 그 자리에서 새로 시작.
- **속도 모듈**(공식 클라 `UpdateOrbitalAndRadialTpl`·`SimulateParticles`): 궤도(`orbitalX/Y/Z` → `orbX`·`orbY`·`orbZ`)는 초당 라디안, 계의 축으로
  중심(계 원점 + `orbitalOffset` → `orbOff`) 둘레의 위치 회전이고 +z는 x를 y 쪽으로 돌린다. 방사(`radial`)는 중심에서 밖으로 더하는 초당 거리. 적분은
  `위치 += (속도 + 애니메이션 속도) × 속도 배율 × dt` — 속도 배율(`speedModifier` → `speedMul`)이 시작 속도·궤도·방사·노이즈까지 곱한다(궤도는 회전각이
  배율만큼 커짐). 예전엔 속도 배율을 추출만 하고 안 읽었는데 커버리지 시험이 계의 `speedMul`(시뮬레이션 속도)과 이름이 같아 통과시켰다(−1인 계 6개는
  거꾸로 날아야 함). 축 여럿을 함께 쓰면 엔진은 걸음마다 세 축 회전을 잇고 우리는 그 합 축 하나로 돈다(걸음이 작으면 같음).
- **모양**(공식 클라 `StartCircle`·`StartCone`·`StartConeVolume`·`StartDonut`·`StartSingleSidedEdge`의 방식별 판, `ShapeModule.Update`, `EmitterStoreData`):
  - 호·모서리 순서(`arc.mode`·`radius.mode` → `arcMode`·`radMode`, 0 Random 1 Loop 2 PingPong 3 BurstSpread): Loop·PingPong은 계마다 `속도(계 시간 ÷ 지속,
    곡선의 위쪽 값) × dt`를 쌓은 바퀴 수 — 호는 한 바퀴 = 360°라 속도 1이면 호 크기와 상관없이 초당 한 바퀴를 돌고 호 끝에서 감긴다, 모서리는 한 바퀴 =
    반지름(위치 = 2·(누적 mod 반지름) − 반지름); PingPong은 한 번씩 접는다. BurstSpread는 한 번에 내는 입자를 k / 개수(온 원), k / (개수 − 1)(부분 호·모서리,
    양 끝 포함)로. 간격(`spread` → `arcSpread`·`radSpread`)은 감기 전에 간격 × 호(모서리)로 내림. 한 걸음에 내는 입자는 이번 누적(첫 입자)과 지난 걸음
    누적 사이에 차례로 나뉜다.
  - 두께: 원은 lerp(반지름, max(0.01, 반지름 × (1 − 두께)), 난수)로 제곱근 없는 직선이라 입자가 가운데 쪽에 몰린다(공식 클라에서 확인, 2026-11-05. Unity 기본 엔진의 √lerp((1 − 두께)², 1, 난수)와 다르다 — 원 1041계 중 두께가 있는 794계가 움직인다; 하한 0.01은 비율이 아니라 길이). 원뿔·원뿔 부피는 ρ = √lerp(1, max(0.01, 1 − 두께), 난수)이고 방향은
    normalize(ρ·sin각·cosθ, ρ·sin각·sinθ, cos각)(하한 0.01도 공식 클라 값, 기본 엔진은 0.001 — 두께 0.99 이상인 원뿔·도넛 3220계의 가장 안쪽만 조금 바뀐다). 예전엔 모든 모양이 반지름 × (1 − 두께 × 난수)였고 원뿔 방향의 퍼짐도 그 비율로 각을 줄였다(두께가 0과
    1 사이인 원뿔 541·원 272·원뿔 부피 213 계).
  - 원뿔 부피(8·9)는 밑면 점에서 그 방향으로 난수 × `length`만큼(높이가 아니라 방향을 따라 간 거리). 도넛은 호와 관 반지름 × lerp(max(0.01, 1 − 두께),
    1, 난수), 방향은 관 중심선에서 밖.
  - 모양의 위치·회전·크기 전에 방향 무작위(무작위 단위 벡터 쪽으로) → 방향 구형화(변환 전 점의 바깥 쪽으로, `sphericalDirectionAmount` → `sphDir`) →
    위치 무작위(무작위 단위 벡터 × 값 — 정확히 그 거리, `randomPositionAmount` → `randPos`), 방향은 마지막에 한 번 정규화.
- **노이즈**(공식 클라 `NoiseModule.Update`·`CalculateNoiseJob`·`Perlin3D`·`UpdateSize`): 컬 노이즈다 — Ken Perlin의 개선 노이즈(그의 순열, 기울기 16개,
  6t⁵ − 15t⁴ + 10t³)의 x·y 편미분 × 주파수(`perlinD`, 무작위 점에서 공식 값과 float32 반올림 차이 안)를 세 번, 좌표를 돌려 뽑는다: 위치 + 계마다 난수 × 100
  오프셋을 (z, y, x + 스크롤)·(x + 100, z, y + 스크롤)·(y, x + 100, z + 스크롤)에서 R1·R2·R3 → 속도 (R3x − R2y, R1x − R3y, R2x − R1y). 옥타브(`octaves` →
  `oct`)는 진폭(`octaveMultiplier`)·주파수(`octaveScale`)를 곱해 가며 더하고 진폭 합으로 나눈다. 스크롤은 계마다 `scrollSpeed`(계 시간, 위쪽 값) × dt를 쌓는다.
  × 세기(축 분리 `strY`·`strZ`; 감쇠면 ÷ 주파수) × 위치 배율(`posAmt`) → 그 걸음에만 더하는 속도. 회전(`rotAmt`)은 z 노이즈 × 세기 × 배율 × dt × π/360,
  크기(`sizeAmt`)는 × max(0, 1 + ½ × 배율 × x 노이즈 × 세기). 예전엔 입자마다 나이의 사인으로 흔들어 주파수·감쇠·스크롤과 무관했다.
  품질(`quality` → `qual`, 2026-11-05 공식 클라에서 확인): 0 Low = `Perlin1D`, 1 Medium = `Perlin2D`, 2 High = 위 3D. 세 점과 조립은 같고 스크롤만 그 품질이 읽는 마지막 축으로 간다(1D 첫째, 2D 둘째). `Perlin1D`는 기울기 ±1(순열 낮은 한 비트)로
  (2f × dN/dx, 0), `Perlin2D`는 기울기 네 방향(낮은 세 비트, 나머지 넷은 빈 값)으로 √2 f × (∂N/∂x, ∂N/∂y) — 무작위 점에서 공식 클라 값과 시험(`fx-emission-motion` 「Perlin1D and Perlin2D」).
- **끌림·한계**(공식 클라 `DragUpdate`·`MagnitudeUpdate`·`ClampVelocityModule.Update`): 끌림은 초당 `끌림 × π(크기/2)² × 속력²`만큼 속력을 줄인다
  (`multiplyDragByParticleSize`·`…Velocity` — 끌림이 있는 추출 계는 모두 켜짐, 꺼진 계는 커버리지가 보고). 한계를 넘으면 속력이 걸음마다
  1 − (1 − dampen)^(30·dt)만큼 한계 쪽으로 — 30fps에서 예전 식(프레임마다 dampen)과 같고, 60fps에선 예전이 두 배 빨리 줄였다.
- **구·반구**(공식 클라 `StartSphere`·`StartHemiSphere`, 2026-11-05): 방향 z는 구 2난수 − 1·반구 난수, 둘레는 호와 그 순서(원과 같은 `arcPick` — 예전엔 늘 온 둘레 무작위라 적 40계의 BurstSpread·호 5계가 어긋남), 반지름은 ∛lerp((1 − 두께)³, 1, 난수)로
  껍질 부피에 고르게(예전 반지름 × (1 − 두께 × 난수)는 가운데에 몰림 — 구·반구 2030계 전부 입자가 바깥쪽으로 옮겨 간다). 방향은 두께와 상관없이 단위 벡터. [화면 미확인: 공식과 나란히]
- **`alignToDirection`**(공식 클라 `EmitterStoreData`): 시작 방향의 오일러 회전을 입자 회전에 더한다. 추출본에 쓰는 계는 이그제큐터 디 엑스 포에데레 범위 4개뿐이고 모두 늘인 빌보드(freeform 아님)라 회전을 읽지 않으므로 그릴 것이 없다 — 재생기에 넣지 않았고, 다른 렌더러에서 나오면 `fx_coverage`가 알린다.
- 확인: `test/render/fx-emission-motion.test.js`(Perlin 값은 공식 값 4점). 운영자·적 전체 재추출 전후 JSON은 새 키만 늘었다(776 / 4022 파일). 픽셀 비교와
  이벤트 골든·`--coverage` 수치는 관리자 노트. [화면 미확인: 공식 녹화 대조 — 거리당 방출 꼬리, 미리 데운 범위, 노이즈 흐름]

### 메시 입자 정렬 (2026-11-05, 공식 클라에서 확인 — 클라 자체 엔진 빌드의 정렬별 메시 잡)

`m_RenderAlignment`가 잡을 고르고 잡마다 행렬 도우미에 넘기는 기저만 다르다. Local(2)은 계의 회전, World(1)는 항등(Unity 세계 축), View(0)는 카메라의 오른쪽·위·앞(메시 z가 카메라 앞), Velocity(4)는 z = 입자 속도 + 애니메이션 속도 방향, x = normalize(세계 위 × z)(멈췄으면 z = 세계 z, 위와 나란하면 세계 x), y = z × x. 계의 변환 크기는 기저 안쪽에서 곱한다. 수명 중 회전이 축별이면 Local로 강제(12계). 예전엔 전부 Local로 그려 View 296·Velocity 20·World 8계(추출본)가 노드 회전을 따랐다. Facing(3) 잡은 안 읽음 — 추출본에 없고 나오면 `fx_coverage`가 알린다, Local로 그림. 렌더러의 `m_AllowRoll`이 꺼지면 View 잡에 카메라 롤 보정이 붙는다(안 넣음: 보드 카메라는 안 돈다). `fxplayer.js` `meshAlign`·`uMode == 4`. 기저는 시뮬레이션 공간과 상관없다(공식 클라에서 확인 2026-11-06: 잡의 계 회전은 `UpdateLocalToWorldMatrixAndScales`가 공간과 상관없이 Transform에서 받고, 위치 행렬만 World 공간에서 항등): 세계 공간 계의 Local(메시 43계, 그중 노드가 돌아간 34계. `oxi_skill_03_trail_01`, `token_ironmn_pile1_birth_01`, `enemy_acfort_skill_02_hit`)은 노드 회전 × 계 배율을 따른다(`uAlign` 5, `sysLocal`) — 예전엔 빠져 있었다. 빌보드도 같다: 세계 공간 Local 사각형 299계(돌아간 104계)가 노드 회전을 따르고(`uAlign` 5), 로컬 공간 World 사각형 28계(돌아간 20계. `jesca2_skill_01_hit_01`, `oxi_attack_hit_01`)는 노드 회전을 안 따른다(`uAlign` 6) [화면 미확인]. 음수 스케일 부모가 회전에 주는 부호는 안 넣음(해당 1계). 확인: `test/render/fx-drawing.test.js` 「the alignment's basis」·「a mesh particle's alignment」, Windows Chrome에서 표본 12개 전후 비교(깨지지 않음). [화면 미확인: 공식과 나란히 — Mon3tr S1 시작·토스카 타격 고리(View, `monstr_skill_01_start_01`·`tocka_attack_01_hit_01`), 쉐라 얼음(Velocity, `kjera_attack_start_01`), 위 S3 범위(World, `yu_skill3_range_01_root`)]

이 정렬은 메시 입자에만 쓴다. MeshRenderer·스킨 메시 노드는 같은 셰이더 갈래(`uMode` 4)로 그리지만 자기 노드 행렬로 놓이므로 `uAlign` 2로 고정한다(`FxInstance`의 `draw`). 2026-11-05 관리자 제보 「락락·쉐라 드론이 지나치게 커짐」: 정렬을 넣으면서 이 노드들이 기본값 0(View)으로 입자 갈래에 들어가, 노드 크기·회전을 잃고 카메라를 향한 1칸 크기로 그려졌다. 추출 프리팹 1,561개에 이런 노드가 있고, 드론은 락락·쉐라·미니멀리스트·라플란드 더 데카덴차 모두 해당했다. 확인: `test/render/fx-drawing.test.js` 「a MeshRenderer node keeps its node's transform」. 전체 3,098개 × 2프레임에서 그림이 바뀐 프리팹 1,140개는 모두 메시 노드가 있고, 락락·쉐라·미니멀리스트 드론은 정렬을 넣기 전 그림과 픽셀까지 같다(라플란드 더 데카덴차는 수십 픽셀 차이가 남아 있다). 공식 화면과 나란히 보지는 않았다.

### 그리기 순서·시트 — 정렬·무작위 줄·여러 메시·사용자 스트림 (2026-10-27, 입자 필드 전수의 todo 「drawing」, 공식 클라에서 확인)

입자 필드 전수(위 「추출 누락 보고」 입자 필드)가 남긴 그리기 항목. Unity 매뉴얼로 정해지는 것은 그대로, 정렬·메시 고르기는 공식 클라(엔진 2021.3.39f1 —
위 「방출·입자 운동」과 같은 엔진)에서 확인했다. 구현은 `fx_extract.py particle_system`(새 키는 기본값이 아닐 때만, `ownStreams`는 늘)·`fxplayer.js
ParticleSystem`(`orderRows`·`trailTex`·`ghost`·`ghostTrails`, 정점 셰이더의 정렬 갈래, `customMap`·`sortingOrder`)·`FxInstance`(층 나누기).
- **시트 프레임**(공식 클라 `UVModule.Update`, 2026-11-05, 2026-11-17 바로잡음): 칸 = ⌊frac(프레임 + 시작) × 칸 수⌋(공식 클라에서 확인, 2026-11-17: 시트 갱신이 비율 frac(프레임 + 시작)을 내고, 빌보드 기하가 F = 비율 × 가로 × 세로 칸 수에서 칸 ⌊F⌋, 줄 ⌊F / 가로⌋, 열 = 칸 − 줄 × 가로를 잡아 UV (열 / 가로, 1 − (줄 + 1) / 세로)에 한 칸 크기를 쓴다 — 끝 칸에서 자르지 않는다. 한 줄 시트는 비율이 (줄 + frac) / 세로라 칸 = 줄 × 가로 + ⌊frac × 가로⌋이고, 정한 줄(`rowMode` 0)은 0 … 세로 − 1로 자른다. 재생기는 한 줄 시트의 칸을 정수로 더한다 — 그 곱을 double로 하면 줄의 첫 칸 바로 아래로 떨어질 때가 있다. 자료에 줄이 시트를 넘는 계는 없어 그림은 그대로). `startFrame`(`uv.start`)은 프레임 번호가 아니라 시트에 대한 비율이다 — 4칸의 0.25가 1번 칸, 16칸의 0.0625가 1번 칸. 예전엔 칸 수로 또 나눠 시작 프레임이 사실상 무시됐다(칸이 둘 이상이고 시작이 있는 1177계, 무작위 시작은 늘 같은 칸). 프레임과 시작이 둘 다 상수면 frac(`cycles` × 프레임 + 시작)이다. 공식 클라가 `cycles`에 0.999999를 더 곱하는 것은 `timeMode` 1(Speed) 갈래뿐이고, 자료의 시트는 모두 `timeMode` 0(Lifetime)이라 곱하지 않는다(2026-11-17 바로잡음: 2026-11-05에는 `timeMode`를 안 보고 0.999999를 늘 곱해 칸 경계의 상수 프레임이 한 칸 앞을 그렸다 — 기본 이펙트 100계·스킨 이펙트 617계. 제보: 하루카 스킨 「상세의 환상」 아군 비눗방울 `ribbon R`(4×2, 프레임 0.5)이 4번 칸 대신 3번 칸을 그려 재질 오프셋 v 0.5와 반복 줄바꿈으로 초록 잎이 보임). 추출기는 `timeMode` ≠ 0이면 멈춘다(`fx_extract.py particle_system`; 재생기는 Lifetime만 튼다). 프레임 곡선은 frac(max(나이 비율, 0) × `cycles`)에서 읽는다 — 여기에도 0.999999는 없다(공식 클라에서 확인, 2026-11-17: Lifetime 시트의 모든 프레임·시작 모드 조합이 나이 비율 × `cycles`의 소수부를 곡선에 주고, 0.999999는 어느 쪽에도 없다. 그래서 나이 × `cycles`가 정수인 순간 곡선을 0에서 읽어 첫 칸을 그린다. 예전엔 0.999999를 곱해 그 순간 끝 칸을 그렸다). `cycles`는 곡선의 시각에만 곱하고, 두 상수 사이 무작위 프레임이나 상수 프레임 + 곡선 시작에는 곱하지 않는다(재생기도 같다). 무작위 프레임·시작은 각자의 난수를 쓴다 — 예전엔 입자 크기의 난수를 같이 써서 큰 입자가 늘 뒤 칸을 그렸다. 재발 방지: `test/render/fx-drawing.test.js`(칸 경계의 상수 프레임, 나이 × `cycles`가 정수인 곡선 프레임, 한 줄 시트의 정한 줄 자르기), 추출기 멈춤은 원인 제거 — `fx_extract.py`가 `timeMode`를 읽음
- **정렬 레이어**(렌더러 `m_SortingLayer` → `layer`, 레이어의 자리: 0 = Default, −2 = 그 두 칸 앞): Unity 투명체 순서는 레이어 → sortingOrder → 큐 → 거리라
  `renderOrder`에 레이어 × 100000을 더하고(`sortingOrder`), 층 나누기(위 「렌더러별 위/아래 층」)에서 Default가 아닌 레이어는 order와 상관없이 뒤(−) /
  앞(+)이다(캐릭터 Spine은 Default). 입자 렌더러 50계(16 프리팹 — 星熊 S2 버프 바닥 −2, 伺夜 소환물 버프·余 S3 범위 3, 사막 화면 4), MeshRenderer 12, TrailRenderer 2.
  상태 이펙트의 「뒤가 있나」(`hasBackOrder`)도 레이어를 먼저 본다.
- **입자 정렬**(`m_SortMode` → `sortMode`, 101계): 공식 엔진 `ParticleSystemRenderer::Sort`가 (번호, 키) 줄을 만들어 정렬하고, 지오메트리 잡이 그 줄을
  **첫째부터** 정점 버퍼에 쓴다(첫째 = 먼저 그림 = 뒤; 2026-10-27 엔진 확인). 키는 부호 없는 정수로 비교된다 — 1 거리 −거리², 4 깊이 min(카메라
  방향 거리를 뺀 값 + near, −10⁻⁶)는 음수라 큰 것부터 정렬하면 **가장 먼 것이 첫째**, 2 오래된 것 앞·3 새것 앞은 키 max(0, 100 − 나이 비율) × 시작
  수명을 2는 큰 것부터(오래 사는 것·어린 것이 뒤), 3은 작은 것부터. 나이 비율 칸은 매 프레임 (1 / 시작 수명) × dt씩 늘고 1을 넘으면 죽는다
  (`SimulateParticles`). 우리 `orderRows`도 그 순서로 줄을 쓴다(2·3은 같은 키, 2026-10-27까지는 남은 수명으로 셈 — 수명이 같으면 같은 순서). 카메라는 지난
  그리기의 것(`onBeforeRender`, 입자 틀로 옮김) — 보드 카메라는 거의 안 움직인다. 정렬 없음(0)은 정렬 줄이 없어 입자 배열 순서 그대로(새것이 끝, 죽은
  자리는 마지막 입자로 메움 — 우리 `kill`과 같음). (예전 이 줄의 「첫째가 가장 가까움 → 끝에서부터 그린다」는 키를 실수로 비교한다고 본 두 오독이 서로
  지운 것이라 결과 순서는 같았다.)
- **텍스처 시트 한 줄의 줄**(`UVModule.rowMode` → `uv.rowMode`, 한 줄 애니메이션인 356계): 1 Random이면 입자마다 무작위 줄, 0 Custom이면 `row`(Unity 매뉴얼).
  예전엔 늘 `row`(대개 0)라 입자마다 다른 무늬가 첫 줄 하나로 나왔다(新约能天使 평타 등).
- **메시 여럿**(`m_Mesh1..3` → `meshes`, 23계 / 12 프리팹 — 断崖 S2 범위 등): 공식 클라 `GetMeshCount`는 채워진 칸을 세고
  `CalculateRandomMeshIndex`는 입자의 난수 % 그 수(가중치는 모두 1, 분포 0) → 입자마다 태어날 때 고르게 하나. 메시마다 인스턴스 메시 하나(첫 메시 밑),
  줄은 메시별로 나눈다. 정점 색이 있는 메시와 없는 메시가 재질을 나누면 없는 쪽은 흰색.
- **사용자 정점 스트림**(`m_UseCustomVertexStreams` → `ownStreams`, `m_VertexStreams` → `streams`, 공식 값 31–34 Custom1X…XYZW, 35–38 Custom2X…XYZW):
  UV 뒤의 float가 스트림 순서대로 셰이더의 custom1·custom2 자리를 채운다(`customMap`) — `[0, 1, 3, 4, 37, 38]`(47계)이면 custom1 자리에 Custom2.xyz와 .x,
  custom2 자리에 .yzw. 스트림이 꺼진 렌더러(CustomData 모듈 켜짐 51계)는 Unity 기본 스트림이라 커스텀 값이 셰이더에 안 간다 → 0. 예전엔 둘 다 custom1 →
  custom2로 넣었다(UV 흐름·디졸브가 공식에 없게 움직임 — 新约能天使, 烛煌).
  - 자리의 뜻(2026-12-14, 두 클라 셰이더 `Ram/Disturb`·`Disturb/Disturb`·`ZDistort/Disturb`·`Dissolve/Dissolve(CustomData)`와 Particles-L2D 사본,
    `Ram/VertexDisturb(CustomData)`의 `_HGCUSTOMVERTEXSTREAM_ON` 변형): custom1.xy = 메인 uv, custom1.zw = 디졸브 uv, custom2.zw = 노이즈 uv에
    더함(각 회전 앞), custom2.x = 디졸브 양에 더함, custom2.y = 노이즈 세기(U·V 둘 다)에 더함 — Dissolve(CustomData)만 경계 폭에 더해 0–1로 자름.
    예전엔 custom1.zw를 노이즈 세기로 짐작했고(곡선 보고 눈으로 맞춘 추정) custom2.yzw는 버렸다. 변형은 재질 **키워드**가 고른다 — 토글 값
    `_HGCustomVertexStream`과 다른 재질 3개(울피아누스 `yanse_an_03`·`_04` 등, 값 0·키워드 켬)가 있고, AlphaBlend·Additive는 두 클라 모두 이
    변형이 없어 남은 값(재질 220개)을 안 읽는다.
  - 같은 대조: `Disturb/Disturb(CustomData)`의 셋째 텍스처는 `_WeightTex`(기본 흰색, 회전 셋째 칸) — 노이즈 이동 × 그 .rg를 메인·디졸브 uv에 함께
    준다(재질 333개; 예전엔 안 읽음). 이 셰이더는 `_DisturbInfluenceMainUV`를 선언하지 않아 메인 uv가 이동을 다 받는다(재질에 남은 0·0.39·0.609는
    무시). `Dissolve(CustomData)`의 흐름은 소수부(`frc`) 없이 `_Time.y × 속도`를 더한다 — 우리는 소수부(아래 「함께 고친 소수부 처리」); Clamp 축이 흐르는
    재질이 없어 그림은 같음.
  - 재발 방지: `test/render/fx-custom-data.test.js`
- **색 갈림 셰이더**(`Torappu/Particles/RGBsplit`, 아스카론 스킨 「옥 누각에 머물러」 `char_4132_ascln@sale#21`의 이펙트 14개가 처음 씀; 공식 셰이더에서 확인,
  `fxplayer.js` FRAG `rgbSplit`): 메인 텍스처의 빨강·초록·파랑을 따로 읽는다. 색마다 uv + `_Offset*`.xy × `.z` × 0.1 × 갈림을 0–1로 자른 자리이고,
  갈림 = 맥동^`_SplitRandom` × `_SplitIntensity` + `_SplitBase`, 맥동 = (sin 15t + 1)/2 × (1 + sin 16t/2) × (1 + sin 19t/2) × (1 + sin 27t/2),
  t = 시간 × `_SplitFrequency`. 색은 자기 표본의 알파를 곱하고, 알파 = 세 알파 × `_Offset*`.w의 합(0–1). 마지막에 2 × `_TintColor` × 정점 색.
  `_UseMask`면 `_MaskTex`의 빨강(빨강이 옮겨진 uv에서)이 어긋남에 곱해진다. `_UseCustomData`면 custom1.xyz가 세 어긋남에, custom1.w가 `_SplitBase`에,
  custom2.x가 `_SplitRandom`에 곱해진다 — 이 스킨은 custom1.x만 값이 있어 빨강만 갈라진다. 블렌드는 SrcAlpha / OneMinusSrcAlpha 고정, 컬링·깊이 쓰기 없음
  (재질의 `_SrcBlend`·`_DstBlend`·`_ZWrite`는 다른 셰이더의 남은 값). 정점 스트림에 UV2(5)가 끼어 custom1이 셰이더가 읽는 칸에 온다.
  재발 방지: `test/render/fx-custom-data.test.js`; 모르는 셰이더는 `fx_coverage`가 알림.
- **빌보드 정렬**(`m_RenderAlignment` → `align`, 빌보드만): 3 Facing(9계)은 카메라 평면이 아니라 카메라 위치를 향한다(Unity 매뉴얼). 4 Velocity(94계 /
  82 프리팹)는 아래 「엔진의 사각형」.
- **뒤집기**(`m_Flip` → `flip`, x 1.0인 3계 — 丰川祥子 S3 타격 `huan_x`): 그 비율의 입자를 그 축으로 거울(크기 부호, Unity 매뉴얼). 꼬리 폭은 절댓값.
- **입자 꼬리**(TrailModule; 2026-11-06 공식 클라에서 확인 — `TrailModule.Update`·`CalculateLifetime`, `ParticleSystemTrailGeometryJob`·`ConfigurePerParticleTrailParams`, 화면은 안 봄):
  - **점**: 입자마다 움직인 거리가 `minVertexDistance`를 **넘을** 때 하나. 공식은 점 수 제한이 없다. 재생기는 수명 × 60 + 2개(최대 47)를 두고, 차면 한 칸 걸러 지워 꼬리 길이를 지킨다(예전엔 10개에서 잘려, 꼬리 305계 중 14계만 수명 전체를 그렸음). 기록은 그리는 프레임마다.
  - **수명·끝**: 수명 = `lifetime` 곡선(입자의 **지금** 나이 비율, 입자 난수) × 시작 수명. 맨 끝 점은 다음 점까지 지나간 뒤에야 지우고, 끝 점을 수명이 끝나는 자리까지 다음 점 쪽으로 밀어 그린다. 그래서 끝이 점 단위로 뚝뚝 줄지 않는다.
  - **`ratio`**: 입자마다 한 번 난수로 정한다(예전엔 사실상 모든 입자에 꼬리, `ratio` < 1은 13계).
  - **폭**: `widthOverTrail`(t, 입자 난수) × (`sizeAffectsWidth`면 입자 크기: 2D x, 3D √(x·y), 메시 ∛(x·y·z)) × ∛|계 변환 크기의 곱|(Hierarchy 자기·부모, Local 자기, Shape 없음).
  - **t**: 폭과 `colorOverTrail`을 읽는 자리. 텍스처 방식(`textureMode` → `trail.texMode`) 0 Stretch·1 Tile은 **지나온 길이 / 총 길이**, 2·3은 k / (m − 1)(예전엔 모두 뒤의 것이라 입자가 느려지면 색·폭이 다른 데 놓였음). 텍스처 좌표는 0 = t, 1 = 길이(재질 타일링이 곱함, 첫 점부터, 변환 크기 포함), 2 = t, 3 = k.
  - **첫 점**: 입자 꼬리는 입자 자신, 리본은 가장 오래된 입자.
  - **색**: `colorOverTrail`(t) × `colorOverLifetime`(입자 나이 비율) × (`inheritParticleColor`면 입자 색).
  - **`worldSpace`**: 입자 꼬리에만 닿는다. 로컬 모의의 월드 꼬리(18프리팹)는 점을 기록할 때 root 틀로 옮기고, root가 움직여도 남는다(`followWorld`, 월드 공간 계의 꼬리 점도 같이; 예전엔 노드 틀 좌표를 root에 그대로 붙였음). 리본은 입자가 있는 틀 그대로.
    root가 **돌거나 커져도** 남는다(2026-11-16, 관리자의 공식 호른 녹화 대조: 호른 포탄의 연기·불똥이 탄 길보다 평타 약 0.6·S3 약 0.8칸 위로 떴고 공식은 지나간 선 위 0.12칸 이하) — 투사체 root는 비행 방향으로 매 프레임 돌고(`bodyTurn`) 예전 `followWorld`는 root의 이동만 되돌려서, 곡사의 머리가 숙을수록 뒤에 남은 점이 머리를 축으로 위로 돌았다. 이제 root의 지난 틀 → 이번 틀 변환 전체로 월드 공간 계의 입자 위치·속도(속도는 선형 부분), 입자 꼬리 점, TrailRenderer 점을 옮긴다(Unity의 월드 공간과 같음; 지난 틀이 크기 0이면 이동만). 같은 규칙이라 유닛·카메라를 따라 도는 이펙트와 크기가 바뀌는 오라(`zoneFx`)의 월드 공간 입자도 이제 돌거나 커지는 것을 따라가지 않는다. 관리자 화면 확인(2026-11-16): 혼 꼬리는 공식과 거의 같고, 애쉬락 꼬리도 이상 없으며, 쏜즈 더 로드스타 S2 오라의 월드 공간 입자(`triangle`·`crossStar 01`)는 오라가 커져도 제자리에 남는다. 재발 방지: `test/render/fx-world-follow.test.js`
  - **리본**: 살아 있는 입자 전부를 지난다(예전엔 오래된 48개). 부모마다 나누는 `splitSubEmitterRibbons`(→ `trail.split`, 13계 — 溯光星源 S3 범위, 至简 평타 꼬리)는 그대로. `ribbonCount` ≠ 1·`attachRibbonsToTransform`·`sizeAffectsLifetime`은 쓰는 계가 없다(`fx_coverage`가 알림).
  - **`dieWithParticles` 꺼짐**(`trail.die`, 49계): 입자가 죽은 뒤 꼬리 점이 수명이 지날 때까지 남는다(`ghost`, 끝 처리 같음). 색은 나이 비율 1로 읽는다(공식 클라에서 확인). 크기는 죽을 때 값 [추정·엔진: 죽은 뒤 크기 배열이 더 바뀌는지 안 읽음].
  - **띠 법선**(2026-11-17 공식 클라에서 확인 — `StoreLineData`·`Build3DLine`·`BuildLineSegment`·TrailRenderer `FlattenRingbuffer`, 입자 꼬리의 점 쓰기; 화면은 안 봄): TrailRenderer·LineRenderer·입자 꼬리·리본이 같은 계산을 쓴다. 점은 카메라 공간으로 옮긴다.
    - **법선**: 점 i(i ≥ 1)는 앞 점과 잇는 마디, 첫 점은 다음 점과 잇는 마디를 쓴다. 법선은 그 마디의 화면 방향(d.xy·z − p.xy·d.z, z = 부호 × max(|z|, 0.01))에 수직인 단위 벡터다. 길이² < 10⁻⁵(점이 둘이면 10⁻³⁰)인 마디는 다음 마디로, 그것도 짧으면 마지막 성한 방향, 그것도 없으면 x로 바꾼다.
    - **짧은 마디 섞기**: 길이 L < 2W인 마디는 양 끝 법선을 둘의 평균 쪽으로 당긴다. n = normalize(평균 + (n − 평균)·f), f = max(L/2W − ½, 0)·2라서 L ≤ W면 평균 그대로다. 앞에서부터 차례로 당긴다.
    - **W**: 줄 그리개에 넘기는 폭이다. TrailRenderer·LineRenderer는 폭 곡선 키의 최댓값 × `widthMultiplier`, 입자 꼬리는 곡선을 뺀 입자 폭(크기 × 계 크기)이다. 리본은 폭 곡선의 배율 × 계 크기 [추정·엔진: 렌더 잡이 곱하는 인자 하나를 안 읽음].
    - **점의 옆**: 끝 점은 제 마디의 법선을 쓴다. 가운데 점은 두 마디 법선 A·B의 이음(마이터)을 쓴다: 두 옆선이 만나는 점 I로 A + (I − A)·min(1, 50|A − B|², 50|A + B|²). 길이는 max(1, 3·clamp(L′/2W, 0, 1))까지이고, L′는 그 점 앞 점에 적힌 마디 길이다. 정점 = 점 ± 옆 × 폭/2(카메라 공간).
    - **예전 재생기**: 양옆 점의 중심 차분에 수직인 단위 벡터였다. 길게 꺾인 곳(범위 윤곽선의 직각, 연쇄 선)이 이음 없이 좁아졌고, 짧은 마디는 엔진처럼 고르게 펴지지 않았다.
    - **지금 재생기**: `fxplayer.js` `stripSides`가 이 계산을 하고, 셰이더는 그 옆(`iRot.yz`, 표시 `iSize.y`)을 쓴다. 카메라는 그 띠 묶음을 마지막으로 그린 카메라이고, 아직 안 그린 묶음은 띠를 마지막으로 그린 카메라를 쓴다. 한 번도 안 그렸으면 예전 중심 차분으로 그린다.
    - **TransformZ**(`alignment` 1, TrailRenderer 꼬리 23개 — 블레이즈 디 이그나이팅 스파크 평타 꼬리, 공용 감속 `buff_slowdown`, 메커니스트의 소환물 「구조적 원리」(`token_10069_mcnist_mcgraf`) S3 꼬리 `token_mcnist_mcgraf_skill_03_trail_*`, 스킨 몇; 2026-11-17 공식 클라에서 확인 — `TrailRendererGeometryJob::Initialize`·`StoreLineData`의 정렬 갈래): 엔진은 그 프레임 렌더러의 월드 행렬에서 틀 B = [노드 x, 노드 y, −노드 z](크기 포함)를 만들고, 점을 B⁻¹로 옮겨 법선을 구한 뒤 정점을 B로 되돌린다. 그 틀에서는 원근이 없다: 모든 점의 z를 −1로, 마디의 z를 0으로 두고 위 계산을 그대로 한다(짧은 마디 섞기·이음·W 같음, 마디 길이는 B⁻¹ 틀의 3D 길이). 그래서 옆은 노드 x·y 축의 조합이고 노드의 크기만큼 넓어진다(예전엔 노드 z와 접선의 외적 단위 벡터라 크기를 안 받았고 이음이 없었다). 카메라는 쓰지 않는다. B가 거의 특이하면(|det| ≤ 10⁻⁶, 평균 크기 1로 맞춘 뒤) 엔진은 SVD 역행렬을 쓰는데, 재생기는 폭 0으로 그린다 [추정·엔진: SVD 갈래를 안 옮김 — 축 하나가 0인 경우엔 폭이 그 축으로만 남아 사실상 0, 추론]. 재생기: `fxplayer.js` `stripPlane`(B⁻¹)·`stripSides`(`flat`)·StripBatch `tz`, 셰이더는 `iSize.y` = 2이면 `iVel`을 묶음 틀의 옆으로 쓴다(`uStripZ`는 없어짐). 옆의 부호는 +1 정점(v = 1)이 엔진의 −법선 쪽이다: 엔진 선 쓰기의 +법선 쪽 v = 0과 같고, 곧은 꼬리에서는 예전 외적과 같은 쪽이다.
    - **안 옮긴 것**: 모서리·끝 둥글리기(`numCornerVertices`·`numCapVertices`)는 쓰는 이펙트가 없다(`fx_coverage`가 알림).
    - [화면 미확인] 재발 방지: `test/render/fx-strip-sides.test.js`
- **크기 방식 Shape**(`scaling` 2, 3계 — 引星棘刺 S2 범위, 노드 × 0.53): 노드와 부모의 크기가 시작 위치에만 닿고 입자의 크기·움직임에는 안 닿는다(Unity
  매뉴얼) → 크기 없는 대리 틀에서 시작 위치에 크기의 곱을 곱한다(`useLocalScale(…, true)`). 지금 셋은 월드 공간 계라 예전에도 입자는 크기를
  안 받았다(방출 행렬만 크기를 탐) — 보이는 차이 없음, 로컬 공간 Shape 계가 생길 때를 위한 것.
- **엔진의 사각형**(2026-10-27, 공식 엔진 2021.3.39f1 `ParticleSystemGeometryJob` — `RenderJobCommon`이 렌더 모드 → 정렬로 갈라 사각형 함수를 고름;
  입자 묶음 모으기는 모두 같아 **속도 = 속도 + 애니메이션 속도**(VelocityOverLifetime·궤도·방사·노이즈, 속도 배율은 안 곱함) → `fxplayer.js`가 그 걸음의
  애니메이션 속도를 `avel`에 두고 `iVel`에 더함; 예전엔 기본 속도만). 모서리 UV는 (0,1)·(1,1)·(1,0)·(0,0) 순 — 빌보드 축과 우리 `QUAD`가 같다.
  - **Velocity 빌보드**(`uAlign` 4): 사각형 법선 = 속도 방향 n, 가로축 R = normalize(M · (z × v̂))(z = 시뮬레이션 공간 z, M = 그 공간 → 월드; 속도가 z와
    나란하거나 0이면 출력 공간 x, 속도 0이면 v̂ = z), 세로축 = n × R. 모서리(pivot x·y 포함, × 크기)는 이 틀 (R, 세로축, n) 안에서 회전 −x, −y, −z를
    Unity 순서 Z → X → Y로 돌린다(2026-10-27 묶음 X1: 3D 회전을 쓰는 계는 엔진이 3D 회전용 사각형 함수로 가고 — `SetUses3DRotation` — 그 함수에 값을
    넣어 돌려 확인; 3D 회전이 없으면 z만 = 법선 둘레 시계 방향). **Velocity 계 56개(52 프리팹) 모두 3D 시작 회전을 쓰고 대부분 x 90°**라 사각형이
    속도를 품는 면으로 눕는다 — 74810ee4는 z만 돌려 모두 법선 = 속도로 세웠고, 蕾缪安 S3 표식 `crosshair_02`의 `triangle big`·`triangle small white`
    (원뿔 90°, 몸 앞 면 안에서 안쪽으로 나는 쐐기 넷씩)가 옆면으로 서서 안 보였다(관리자 제보 2026-10-27, 공식 영상은 정면·중심을 가리킴). 이제 정면으로
    서서 +자 넷이 보인다. 같은 이유로 蕾缪安 S3 타격 불꽃이 「납작한 원판」이던 것도 속도 쪽으로 다시 선다.
    그 표식의 45°(2026-10-27): 공식 녹화 둘(관리자 캡처·10-07 녹화)은 큰 쐐기 X·작은 쐐기 +인데 데이터·엔진대로면 반대(큰 +·작은 X) — 프리팹은 작은 쐐기
    노드만 z 45°, 원뿔 BurstSpread는 각 = 360°·k/n(k는 호출마다 0부터, n = 그 호출로 내는 입자 수 = 4 — `StartParticles` → `StartModules` →
    `ShapeModule::Start` → `StartCone<3>`), 셰이프 회전 0, 버프 이펙트 붙이기는 HIT 점 + 대상 `graphicTransform` 회전(`Graphic` 기울기)뿐이고
    `_rotateType` 0이라 FaceTo가 아무것도 안 함(공식 클라에서 확인). 클라가 쓰는 엔진 빌드도 `StartCone<3>`·3D 회전 Velocity 사각형은 같은 동작이고
    `ShapeModule::Start`만 확인 못 함. 그래서 표식 루트를 자기 면 안에서 45° 돌린다(`fxgame.js` 'lock')
    [추정·화면: 공식 45°의 출처 — 클라 엔진 빌드의 `ShapeModule::Start` 미확인].
    셰이더: R·n은 장면에서 세고 세로축은 Unity 틀과 이 장면의 손잡이 차(`uHand`, `velFrame`)를 곱함, 월드 공간 계는 우리가 입자에 얹는 좌우 반전을
    엔진은 안 얹으므로 R에 그 부호(`uWSign`). pivot z는 Velocity 계 중 쓰는 것이 없어 안 넣음. 엔진은 계의 변환 크기(Transform 배율)도 이 틀에서
    곱한다 — 아래 「변환 크기」.
  - **늘인 빌보드**(mode 1, freeform 아님 — 1,664계 넘게): 카메라 공간에서 머리 H = 입자 + v̂ · pivot y × 크기 y + 가로 · pivot x × 폭의 반, 꼬리 = H − L,
    L = v̂ · lengthScale × 크기 y + v · velocityScale(카메라 속도 × cameraVelocityScale을 뺀 속도 — 보드 카메라는 안 움직여 뺌 없음), 가로 = (시선 × L)의
    화면 성분 정규화 × 폭의 반(크기 x / 2). 그래서 **정면(속도가 시선과 나란)에서는 짧고 가늘어져 사라지고**, 속도 0이면 안 그려짐. u는 머리 0 → 꼬리 1,
    v는 가로. pivot z는 안 씀. 예전 우리 것: 화면 평면에서 입자 가운데로 길이 전부, u는 앞쪽 1(무늬가 길이 방향으로 뒤집혀 있었음), pivot y는 길이 단위로
    뒤쪽(추정으로 두었던 것). 엔진 함수에 값을 넣어 돌려 확인(pivot 없는 판·있는 판 둘 다).
  - **Freeform**(`m_FreeformStretching` → `free`, 21계 / 18 프리팹 — 이 판의 halo2·tippi·branch, 2026-10-27 묶음 X2): 엔진의 다른 함수 — 카메라 위치를
    향하는 사각형(Facing과 같은 틀, 위 = 카메라 위)의 모서리(pivot x·y 포함, × 크기)를 −회전만큼 돌리고, `m_RotateWithStretchDirection`(→ `rotw`,
    21계 모두 켜짐)이면 atan2(−d_y, −d_x)만큼 더 돌린다(d = 속도의 그 틀 성분 — 가로축이 화면 속도의 반대쪽을 향함). 그 뒤 **3D 속도 방향으로만
    L = lengthScale + |v| × velocityScale 배** 늘인다(모서리 오프셋의 v̂ 성분 × L). 그래서 정면(속도가 시선과 나란)에서는 늘지 않은 정사각형 그대로이고
    얇아지지 않는다; 늘인 빌보드와 달리 입자 가운데 기준, 길이는 크기에 곱하는 배수. 속도 0(rotw면 화면 성분 0)이면 엔진 값이 NaN이라 안 그려짐 →
    우리도 안 그림. 엔진 함수에 값을 넣어 돌려 무작위 40경우·pivot·카메라 위치·위 방향까지 오차 < 1e-4로 확인. 예전 우리 것: 화면 평면에서 속도 쪽으로
    길이 전부(크기 y × lengthScale), 회전 무시.
  - **변환 크기**: 엔진의 Velocity·freeform 사각형은 계의 변환 크기(Hierarchy 방식의 Transform 배율)를 모서리에 곱한다. View 정렬과 늘인 빌보드도
    받는다(2026-11-02, 같은 판 공식 Unity 플레이어로 확인): 두 경로의 디스패처가 잡의 계 배율 (sx, sy, sz)로 사각형 기저(카메라 축)를 성분별로 곱해
    사각형 함수에 넘긴다 — View는 모서리 전체가, 늘인 빌보드는 그 기저로 만드는 **폭**이 배율만큼 커진다(값을 넣어 돌림: 배율 2 → 폭 ×2).
    늘인 빌보드의 길이(2026-11-04, 같은 판 공식 Unity 플레이어로 확인): 디스패처가 lengthScale(과 cameraVelocityScale)에 배율 **x**를 곱해 넘기고
    velocityScale·입자 크기는 그대로 넘긴다 → 길이 = v̂ · lengthScale × 배율 x × 크기 y + v · velocityScale.
    재생기(2026-11-04, `fxplayer.js` `sysScale`·셰이더 `sysView`): 배율 S = Hierarchy(0)는 노드와 부모들, Local(1)은 노드 자신의 배율(축마다 곱, 클립이
    움직이면 따라감), Shape(2)는 없음. View 사각형은 카메라 축을 Unity 월드 축마다 S로, 늘인 빌보드는 폭을 같은 식으로·lengthScale을 S.x로, Velocity
    사각형은 돌린 모서리를 그 틀의 축마다 S로, 월드 공간 계의 World·Local 정렬 사각형은 S로(로컬 공간 계의 것은 모델 행렬이 이미 배율을 줌) 곱한다.
    수평·수직 빌보드·Facing·메시 입자·freeform은 그대로(디스패처를 안 읽음; 이 판 추출물에서 배율 ≠ 1인 것은 Facing 1계뿐).
    배율 ≠ 1인 빌보드 계는 1,902개(627 프리팹, 축마다 다른 것 495) — 안젤리나 더 멜로우 위시 S3 시작의 별빛(`star_large_01`, 부모 배율 0.5)처럼
    예전엔 공식보다 크게 그려졌다. [추정·엔진: 잡의 배율이 거울 뒤집기(음수 배율)의 부호를 싣는지 — 안 읽음; 우리는 부호 없이 곱하고 바라보는 쪽 거울은
    예전처럼 사각형에 안 얹는다] [화면 미확인: 공식 녹화와 크기 대조]
  `m_MaxParticleSize`(화면 비율 상한)는 커버리지 `_N` 그대로.
- 확인: `test/render/fx-drawing.test.js`. 재추출 전후 JSON·픽셀 비교·`--coverage` 수치는 관리자 노트. 엔진의 사각형(2026-10-27): 같은 시험 +3, 픽셀 비교 1,074 프리팹이 바뀜(모두 늘인 빌보드·Velocity·나이 정렬을 씀). 묶음 X(2026-10-27): 같은 시험 +1·고침 1, 3D 회전 Velocity 45 프리팹·freeform 18 프리팹만 바뀜. [화면 미확인: 늘인 빌보드의 머리 기준·정면에서 얇아짐·무늬 방향(酒神 S3 타격·蜜蜡 S2 범위 연기 등), 3D 회전 Velocity 사각형(蕾缪安 S3 표식 쐐기·타격 불꽃), freeform(halo2·tippi·branch)] [화면 미확인: 星熊 S2 버프 바닥이 캐릭터 뒤, 新约能天使 평타
  무늬, 烛煌 S2·S3 연기 겹침]

### 모듈 장비 배치 이펙트·선발 키트 순간 이펙트 (2026-11-03, 공식 클라에서 확인)

- 모듈 장비 이펙트: 공식 클라는 오퍼레이터가 배치될 때 배치 이펙트와 함께(배치 이펙트를 끈 배치에도) 장착한 모듈의 `BattleUniEquipSetting._effects`
  프리팹을 그 오퍼레이터에 만든다(`Character.PlayBornAnimationAndEffect` → `_PlayUniEquipEffect`, 배치 이펙트와 같은 재생 속도). 소환물(`isToken`)과
  【이동】 뒤(종료 사유 `MOVE_LIKE_RESPAWN_SELF`)에는 없다. 모듈마다 이름은 `battle/prefabs/[uc]equips.ab`의 `uniequip_*` 프리팹이 들고(대부분
  `equipment_system_<세부 직군>_buff_<x|y|a|d>`, 몇몇은 전용 `uniequip_002_<코드명>_01`, 없는 모듈도 있어 이름 규칙이 아니라 표), 프리팹은 공용 번들
  `battle/prefabs/effects/uniequip.ab`에 있다(한 번 약 3초). 전에는 아무 모듈도 이 이펙트를 그리지 않았다.
- 고친 것: `fx_extract.py --equips`가 `data/chess.json`·`data/backups.json`의 모듈(200개 중 이펙트 있는 189개)의 표를 추출 색인 `equips`(git 밖)에 쓰고
  그 프리팹을 묶음 `uniequip`에 뽑는다(127개 — 헬라그의 `uniequip_002_musha_02`는 `--prefab`으로 같이). 스냅샷 `equip` = 그 유닛이 실제로 쓰는 모듈
  (정예 칸의 선택·보충 오퍼레이터의 것·선발 정예 폼의 것; 일반 폼 선발은 없음 — 정의의 `module.active`). 렌더 `flushDeploys` → `moduleFx`; 【이동】은
  사건이 같아서 퇴장(`die`) 없이 다시 온 `deploy`로 가린다. 모스티마 S2 범위의 모듈 변형(`equipVariant`)도 `equip`으로(전에는 일반 폼 선발이 고른
  모듈도 셈).
- 2026-11-29 고침: 화면이 유닛 정보를 받는 `render/app/info.js renderInfo`가 `equip`을 버리고 있어서, 실제 판에서는 위의 모듈 배치 이펙트와
  `equipVariant`가 그려지지 않았다(렌더 시험은 뷰를 손으로 만들었다). 이제 넘긴다(render.md 「함정」 「유닛 정보는 renderInfo를 지나야 화면에 닿는다」). [화면 미확인]
- 2026-12-03 고침: 색인 `equips`가 11-03 추출 뒤에 들어온 모듈을 몰랐다(제공 모듈 298개 중 199개) — 2.8.01의 쏜즈 더 로드스타 ALC-Y
  `uniequip_003_thorn2`(→ `equipment_system_alchemist_buff_y`)·레뮤엔 `uniequip_003_lemuen`(→ `equipment_system_longrange_buff_x`)처럼 EN 클라에
  아직 없는 모듈과, 규정 시즌(`data/seasons/act3autochess/`)의 오퍼레이터 모듈(추출이 기본 시즌 자료만 읽었음)은 배치 때 모듈 이펙트가 없었다. 이제
  `--equips`가 모든 시즌의 `chess.json`·`backups.json` 모듈을 보고, EN 클라 다음 CN 클라(`--other-game`·`--other-cab-index`, 기본은 `SP_CLIENT_CN`)에서
  EN에 없는 모듈의 표와 프리팹을 읽으며(19개 모듈, CN 프리팹 7개 — 색인 `sources`에 `client: cn`), 두 클라에 없는 줄은 앞 추출의 것을 남기고, 모듈이
  이름 댄 프리팹이 번들에 없으면 멈춘다. 지금 293개(이펙트 없는 예비 오퍼레이터 모듈 5개 `uniequip_002_ac*` 빼고 전부), 묶음 `uniequip` 166개. 앞서
  뽑은 131개 파일은 그대로. 이벤트 골든: roster·diy 시나리오에 `spawn:born` 모듈 이펙트 줄만 더해짐. [화면 미확인]
  재발 방지: `test/render/fx-module-equips.test.js`(오퍼레이터나 시즌을 더하고 `--equips`를 다시 돌리지 않으면 실패 — 추출물이 있을 때만)
- 선발 키트 순간(`render/fx/kitofficial.js`, 버프 템플릿 그대로):
  - 헬라그 SBL-Y 「쓰러지지 않음」: `helage_trait_e[heal]`(0.01초 버프) `ON_BUFF_FINISH`의 회복과 `uniequip_002_musha_02`(그에게, 묶음 `uniequip`) — 키트 `undying`.
  - 하루카 비눗방울 깨짐: `haruka_t_1_delay` `ON_BUFF_TRIGGER` — 소리(조건 없음)와 `haruka_talent_02_hit`(보유자에게, 재능 2 치유 `heal_scale` > 0일 때만).
    새 키트 사건 `kitHit` `haruka:break` { id 보유자, src 하루카, heal } — 소리도 이 사건을 읽는다. 터질 때(`ON_BUFF_START`)의 `common_buff_parry_01`은 전부터.
  - 스테인리스 재능 2: 그의 장치가 그의 x-4에서 나갈 때 `ironmn_t_2` `ON_OWNER_FINISH` → 주사위 → `RechargeToken`·`ironmn_beidong_buff`(그에게,
    BUFF_SOURCE). 전의 `spGift` 사건(SP 절차 그림)을 `kitHit` `ironmn_t_2`로 바꿈.
  - 티티 재능 1 틱: `titi_t_1[enemy_sleeping]` `ON_BUFF_TRIGGER`(잠든 적) → 피해와 `titi_attack_hit_01`(그 적마다 — `kitHit` `titi:t1`의 `ids`).
    S3 처치 전파: 잠든 채 쓰러진 적이 재운 적마다 `titi_s_3[effect_line]` → 선 `titi_skill_03_line_01`(쓰러진 적 → 새로 재운 적, `titi:spread`의 `from`·`to`).
- 확인: `test/render/kit-event-fx.test.js`(계획 + 층 — 모듈 이펙트가 배치마다·【이동】 뒤엔 없음·퇴장 뒤 다시), `fx-bindings` `UNPLAYED` 2줄 지움. 시뮬 골든:
  하루카의 `kitHit`만(diy-023·024). [화면 미확인: 모듈 장비 이펙트의 크기·위치(배치 이펙트와 겹침), 헬라그 부활·하루카 깨짐·스테인리스 회수·티티 틱·전파 선]

### 선발 페넌스·로고스·비비아나 키트 순간 이펙트 (2026-11-03, 공식 클라에서 확인)

버프 템플릿·스킬 프리팹·투사체 프리팹 그대로. 전에는 아홉 줄(`fx-bindings` `UNPLAYED`)을 아무것도 그리지 않았고 로고스의 두 투사체는 그림이 없었다.

- 페넌스(`char_4065_judge`) 재능 1 장벽: 장벽이 바뀔 때마다 `judge_t_1[effect]` `ON_BUFF_TRIGGER`가 돈다 — 스택 0·1·2(없음 / 최대 체력 ×
  `higher_effect_hp_ratio`(1) 아래 / 그 이상)를 들고, 0이 되면 스택이 있을 때 `judge_shield_break_01`, 그 이상이 되면 스택 2 미만일 때
  `judge_shield_start_01`(→ 2), 아래로 내려오면 스택 2에서 깨짐(→ 0, 다음 변화에서 시작 → 1), 스택 0에서 시작(→ 1). 키트가 같은 계산을 해
  `kitHit` `judge:barrier` { on 1 시작 / 0 깨짐, level 스택 }을 보낸다(얻을 때와 맞을 때마다 — 흡수 뒤). 장벽 고리 `judge_shield_all_01`과 막을 때의 `judge_shield_hit_01`은 아래 「페넌스 장벽 고리와 막기」.
- 페넌스 재능 2 반사: `judge_t_2` `ON_TAKE_DAMAGE` → `InverseDamage` 뒤 `judge_reboun_hit_01`을 MODIFIER_SOURCE(반사 맞는 적)에 — 사건 `thorns`에
  `target`을 더함. S2 펄스: `judge_s_2[aoe]` 틱마다 `AOEDamage` 뒤 `judge_skill_02_weapon_hit_01`을 그녀에게(맞은 적이 없어도) — 사건 `aoe`.
- 로고스(`char_4133_logos`) S1 처형: `logos_s_1`이 처형한 적에 `logos_skill1_hit_03`(사건 `logosExecute`). 처형 뒤 후속 탄
  `projectile_chr_logos_s1_2`(PARACURVE `_speed` 3·`_raiseHeight` 0.5)는 쓰러진 적에서(`kitHit` `logos:s1shot`의 `from` — 렌더 `planShots`
  `fromDead`: 그 뷰가 없으면 사건 자리) 대상에게 사건의 `flight` 동안(2026-12-15; 전: 손 속도 3·뿌리 거리), 맞을 때 `logos_skill1_hit_02`.
- 로고스 재능 1 탄 `projectile_chr_logos_t`(PARACURVE `_speed` 8·`_raiseHeight` 0.3; EN·CN 프리팹 같음): 쏠 때 `_effectsWhenStart`
  `logos_talent_start_01`, 비행 `logos_talent_trail_01`(`kitHit` `logos:t1shot`), 맞을 때 `logos_talent_hit_01`(시뮬 `logosLexicon`). 렌더
  `planShots`가 `arc`(올림 높이)를 받는다. 2026-12-15부터 비행은 사건의 `mount`(시뮬이 뽑은 SPECIAL_0~5의 MountPointType)에서 사건의 `flight` 동안
  (`sim.md` 「투사체의 출발·도착 점」; 전: 총구에서 손 속도 8).
- 로고스 S2 고정: 대상의 `logos_s_2[lock]` `ON_BUFF_ENABLE` → 선 `logos_skill2_line_01`(그 → 대상), 고정이 끝날 때까지(`kitHit` `logos:lock` on 1 / 0).
  S2 모드 `Ability0`의 `_buffs` `logos_s_2[effect]`가 그에게 [effect_1] `logos_skill2_buff_02`(스킬 버프 이름 규칙이 전부터 그림)와 [effect_2]
  `logos_skill2_buff_03_F`(이름 규칙이 `_F`를 빼서 안 그렸음 → `fxmap.js` `SKILL_HELD`)를 만든다.
- 로고스 재능 2 디버프: `logos_t_2`가 대상에 `logos_t_2[core]`(`logos_talent_debuff_01`, `duration` 동안) — 시뮬 `logos:soulRend`를 렌더에 보이게
  (`applyStrongest`의 새 `visible`: 'status' 사건만, 상태 목록·면역과는 무관) → `fxstatus.js` `KEY_FX`.
- 로고스 S3 끝: `logos_s_3` `ON_BUFF_FINISH`가 `CheckCanUseAtkOrCbt`를 통과하면 S3_End 모드로 — 그 공격의 시전 `logos_skill3_range_end_01`. 투사체를
  지웠든 안 지웠든 그 끝마다 사건 `bulletClear`(n은 지운 수, 0일 수 있음; 전에는 지운 것이 있을 때만).
- 로고스 S3가 늦춘 적 투사체의 그림(2026-11-04, 관리자 제보: 시뮬만 늦고 이펙트는 원래 속도로 날아감): 렌더는 탄을 발사 순간의 비행 시간으로 따로 날리고 시뮬의
  투사체를 읽지 않아 늦춘 것을 몰랐다. 시뮬이 탄마다 바뀌는 순간을 사건 `shotSlow` { from: 쏜 적, tgt: 대상, rate: 속도 배율 | clear: 1 }로 알린다(늦어질 때·범위를
  벗어나거나 스킬이 끝나 풀릴 때·지워질 때 한 번씩). 탄의 주 이펙트 재생도 같은 배율이다(2026-11-04, 공식 클라에서 확인): `Projectile.RegisterMoveScale` → `_UpdateEffectTimeScale` → `ProjectileEffect.ForceApplyPlaybackSpeedMultiplier` → `UpdatePlaybackSpeed`가 입자 `simulationSpeed`·Animator `speed`에 그 배율을 넣고 TrailRenderer `time`·`minVertexDistance`를 그 배율로 나눈다. `fxplayer.js` `FxInstance.setMoveScale`: 효과 시간 전체가 그 배율로 흐르고 꼬리 점 간격이 그만큼 벌어지며, 엔진 시계로 도는 셰이더 `_Time`·UV 스크롤만 원래 속도(`shaderClock`). 루트가 `ProjectileEffect`가 아닌 탄(적 궤적 59개 중 `enemy_vtsk_skill_01_trail_01`·`enemy_msnip_skill_taril`, 추출의 `mainRot` 없음)은 재생이 그대로다. [화면 미확인]
  `render/fx/shotslow.js` `shotOf`가 쏜 적·대상이 같은 탄 중 오래된 것을 고르고, 공식 궤적(`fxgame.js` `shotSlowFx`, `stepTrails`)과 대체 탄(`fx/projectiles.js`
  `shotSlow`)이 그 배율로 날며, 착탄에 맞춰 예약한 맞음 이펙트(`eshotFx`)도 같이 밀린다. 지워진 탄은 맞음 이펙트 없이 사라지고, 늦춰진 탄의 대상이 쓰러지면 탄도
  사라진다(시뮬에서 소멸). 늦춘 궤적은 12개 상한(`MAX_TRAILS`)과 별도로 24개(`MAX_SLOWED`)까지 공식 궤적으로 그린다(부하: 아래 「함께 그리기」). 확인: `test/render/shot-slow.test.js`, `logos-shot-slow.browser.test.js`(아레나 2배속,
  수정 전 판에서 실패), `test/content/op_logos.test.js`.
- 로고스 S3가 늦춘 탄을 함께 그리기(2026-11-04, 관리자 요청: 그림 유지, 부하만 줄임): 늦춘 탄은 공중에 오래 머물러 프리팹의 렌더러마다 그리기 호출이 쌓인다. `fxplayer.js` `FlightBatch`가 같은 프리팹의 늦춘 궤적들을 렌더러당 한 번으로 그린다: 줄·위치를 장면 좌표로 옮겨 한 버퍼에 담고, 먼 인스턴스부터(three.js 정렬과 같게). 입자 계산은 각자 그대로. 합치는 것은 모양이 프레임 위치와 무관한 것뿐: 카메라를 보는 사각형·늘인 사각형·꼬리(리본), 재질이 효과 시간을 안 읽을 것(스크롤·`uvt`·ZDistort 제외), 재질에 걸린 클립이 없을 것. 같은 정렬 순서를 나눠 쓰는 렌더러는 모두 가산일 때만(합치면 다른 인스턴스 렌더러와 순서가 바뀌는데, 가산은 순서를 타지 않음). 나머지(메시 입자·정렬 사각형 등)는 따로 그린다. 시험 `test/render/flight-batch.browser.test.js`: 적 궤적 59개를 12개씩 겹쳐 같은 프레임을 두 방식으로 그려 비교(최대 채널 차 6/255, 8 넘는 픽셀 0; 그리기 호출 3476 → 2431). 흔한 캐스터 탄 36개: 144회·0.81 ms → 39회·0.31 ms. 아레나 궤적 18개: 스킬 이펙트(106회)를 뺀 탄 몫 92회 → 24회. 다른 프리팹끼리 같은 정렬 순서로 겹치면 합친 묶음의 깊이는 묶음 중심이라, 알파 혼합끼리 겹친 자리는 순서가 바뀔 수 있다(프리팹이 다른 겹침은 비교하지 않음).
- 비비아나(`char_4098_vvana`) 재능 2 근접 전용 보호막: `vvana_t_2[block_melee]`가 `vvana_buff_01`을 들고 있음 — 시뮬 층 버프 `talent:vvana:shield`를
  `KEY_FX`로(정예 적·주사위 조건은 시뮬이 정함).
- 확인: `test/render/kit-event-fx.test.js`(계획 + 층 — 장벽 시작·깨짐, 반사, 펄스, 처형, S3 끝, 쓰러진 적에서 나는 후속 탄), `fx-bindings` `UNPLAYED` 9줄·
  `VERDICT` pending 2줄 지움, `test/content/op_judge.test.js`(장벽 이펙트 순서)·`op_logos.test.js`(고정 켬·끔, 후속 탄 `from`, 투사체 없는 S3 끝, 디버프
  'status'). 시뮬 골든: diy-026~030 사건 수만(전투 결과 같음). [화면 미확인: 위 전부 — 특히 두 투사체의 높이·장벽 시작/깨짐의 크기]
- 비비아나 S3 첫 시전과 둘째부터(2026-11-03): `vvana_s_3` `ON_BUFF_START`가 `vvana_s_3_enhance_mark`(배치 뒤 둘째 시전부터, `vvana_s_3[check]`)가 있으면 모드 4
  S3_2, 없으면 3 S3_1로 바꾼다. S3_1: 시전 `vvana_skill_03_L_start_02`·`_03`, 명중 `_L_hit_01`·`_02`, 모드 버프 `vvana_s_3[eff_1]` `_L_buff_01`; S3_2: 시전
  `_S_start_01`·`_02`, 명중 `_S_hit_01`~`_03`, 모드 버프 `[eff_2]` `_S_buff_01`·`[eff_3]` `_S_buff_02`. 전에는 이름 규칙이 두 모드의 버프(`_L_buff_01`·`_S_buff_01`)를
  함께 틀고 공격은 늘 S3_1이었다. 이제 시뮬이 둘째부터의 시전에 'skill' 변형 `later`(`castVariant`, 그 판의 클립 `_B`: `render.md` 「Spine 클립 커버리지」 G)를
  내고, 렌더 `fxmap.js` `VARIANT_MODES`가 그 변형을 모드 S3_2로 — `attackMode`의 새 `sub`(그 시전 동안의 공격·모드 버프), `activationEffects`는 같은 스킬의 다른
  모드 버프를 이름 규칙에서 뺀다. [화면 미확인]
- 비비아나 S1(2026-11-06): `skchr_vvana_1`의 능력 묶음이 蓄力 표식 `vvana_s_1_enhance_mark`가 있으면 `S1_Attack`(3타, 시전 `_S_start_01`, 명중 `_S_hit_01~03`), 없으면 `S1_Attack2`(2타, 시전 `_L_start_01`·`_02`, 명중 `_L_hit_01`·`_02`)를 고른다. 렌더는 시전 변형 `charged`로 고른다(`fxmap.js VARIANT_FX`). `_S_buff`는 표식의 효과라 蓄力 상태 동안(`vvanaCharge`), `_L_buff`는 스킬 준비 이펙트(「스킬 준비 이펙트」).
- 남은 것: 렌더는 스킬 도중 바뀌는 모드(`shared/skill-modes.js` `SKILL_SUB_MODES` — 위셔델 S2 과부하·울피아누스 S3·크루스 더 킨 글린트 S2)를 아직 안
  따른다(소리만).

### 선발 벨로네·비이·Mon3tr 키트 순간 이펙트 (2026-11-03, 공식 클라에서 확인)

버프 템플릿·캐릭터 팩·투사체 프리팹 그대로. 전에는 템플릿 열한 줄(`fx-bindings` `UNPLAYED`)을 아무것도 그리지 않았고, 비이의 저장 에너지 탄·S3 튕김과
저장 클립 `Charge`도 없었다.

- 벨로네(`char_4037_demetr`) 재능 1 패밀리의 수법: `demetr_t1[def_dec]`가 적에 파생 버프 `demetr_t1[def_dec_core]`(overrideEffectKey
  `demetr_buff_01`)를 만든다 — 적마다 하나(가장 큰 감소, 어느 벨로네가 줬든). 시뮬의 그 버프 `talent:demetr:means`를 렌더에 보이게(`visible`) →
  `fxstatus.js` `KEY_FX`.
- 벨로네 S3 청산: 【이동】 능력 `FlyToTarget`·`FlyToTargetSecond`와 【복귀】 능력 `RespawnEnd`가 모두 `_buffs`에 `demetr_s3[effect_1]`을 갖고, 그
  `ON_BUFF_START`가 그에게 `demetr_skill3_restart_begin_01`(`_constDirection` UP). 사건 `teleport` — 복귀는 제자리여도 보낸다(전에는 자리가 바뀔
  때만).
- 벨로네·Mon3tr S3 치명타(사건 `undying`): `demetr_s3[undeadable]`·`monstr_s_3[undead]`의 `ON_BEFORE_TRY_SET_HP_ZERO`는 빈 템플릿 버프
  (`demetr_s3[undeadable_core]`·`monstr_s_3[undeadable]`)를 만들고 스킬을 끊을 뿐 이펙트가 없다 → `VERDICT` none.
- Mon3tr(`char_4179_monstr`) 재능 2 전술 협동: `monstr_t_2[atk_spd]` `ON_OUTPUT_MODIFIER`(치료)가 대상이 재구성체나 Mon3tr이면(`_filterId`) 공격 속도
  버프만, 다른 아군이면 거기에 `monstr_t_2[atk_spd_up][effect]`도 — 그 `ON_BUFF_TRIGGER`가 S2 때 준 `[m2]`가 있으면 `[eff_2]`
  `token_monstr_prosts_buff_02_2`/`[eff_2][r]` `_02`, 아니면 `[eff_1]` `_01_2`/`[eff_1][r]` `_01`(`[r]`은 그 아군이 오른쪽을 볼 때 —
  `CheckFaceLOrR` RIGHT; 묶음은 재구성체 이펙트 `monstr_token`). 시뮬 `applyStrongest`가 그 아군에게만 `visible`, `fxTag` 2(S2)·1을 붙이고(새
  `fxTag` 인자 — 더 센 것이 덮을 때 새 태그를 다시 보냄), `KEY_FX`가 태그와 뷰의 `visFacing`으로 고른다.
- Mon3tr(`char_4179_monstr`) 재구성체(`token_10050_monstr_prosts`, 2026-11-04 관리자 제보 「재구성체 이펙트가 잘못 나옴」): 기본 모드의 지속 이펙트와 오라 이펙트가
  공식 표에 있는데 아무것도 틀지 않았다. ① `Modes/Default/Body/GeneralAbilities/Ability0`(패시브)의 `monstr[free_jump]` → `token_monstr_prosts_idle`이 서 있는 동안.
  `char_modes.py token_auras`가 소환물의 패시브 능력(`_selfOption` 없음) 중 기본 모드·공용 능력의 INFINITY 버프 `overrideEffectKey`를 `aura`로 모으고 `fxgame.js tokenAura`가
  튼다 — 추출된 프리팹만이라 지금 켜지는 것은 재구성체·벨로네의 결속 `demetr_skill3_token_01`·에벤홀츠의 소환물 `token_ebnhlz_buff_02`. 이펙트로 모습을 그리는 소환물은
  `TOKEN_FX_BY_HAND`로 뺀다(`SUMMON_LOOK`·키트 계획이 그림). 같은 함수가 뿌리 `_deadEffect`도 `dead`로 넘긴다(에벤홀츠 소환물 `token_ebnhlz_die`). ② `Talents/1`의
  `AuraAbility` `prosts[atk_up]`(`overrideEffectKey` `token_monstr_prosts_buff_03`, `_selfOption` EXCLUDE)은 오라를 받는 아군마다 — 시뮬 `installAura`의 새 `visible`로
  `talent:monstr:prostsAtk`를 알리고 `KEY_FX`가 그린다. ③ S3 시전: `monstr_s_3_buff[self]`의 `token_monstr_prosts[eff]`가 그녀가 내려앉는 재구성체 칸에
  `token_monstr_prosts_skill_03_start`(`teleport` 계획, 묶음 `monstr_token`). ④ 이 이펙트의 결정 조각(메시 입자 16계, 방출 0.125/s·수명 8초·주기 1초)은 재생기의 두 오류로 안
  보였다: 미리 데우기가 한 주기뿐이라 8초 뒤에야 나오고(「방출·입자 운동」 미리 데우기), 메시 pivot을 입자 크기 단위로 읽어 축이 다른 2.6칸 밖에 놓였다(아래 「메시 입자 pivot」). [화면 미확인: 공식과 나란히]
- **소환물이 서 있는 동안의 버프** (2026-11-06, W 「적 방향」에서): 소환물 재능(`Talents/`)의 LIMITED 버프 중 `durationKey`가 없는 것은 그 소환물 재능의 `duration`, 곧 수명만큼 간다(템플릿 `suicide_after_buff[switch_to_dead]`, `token_*_born[withdraw]`). `char_modes.py token_auras`가 그 `overrideEffectKey`도 `aura`로 모은다 — `cqbw_skill_02_buff`·`_02`, 에벤홀츠 `token_ebnhlz_buff`, 비즈왁스 `token_beewax_skill_02_buff`. 끝 이펙트는 뿌리 `_deadEffect`(`dead`) 그대로. 클로저 지휘 센터는 프리팹에 이런 이펙트가 없다(`common_call_start_01`은 공용 소환물 시작). 화면 확인 전.
- 재구성체·Mon3tr S3의 유실(2026-11-04, 관리자 제보 「흰색 이펙트가 계속 나옴」): `prosts_t_1[born_charge]`·`monstr_s_3[bleeding]`의 `FixedValueDamage`는 0.1초마다 체력을 깎을 뿐 이펙트를
  안 만든다. 시뮬이 `'dmg'`를 내면 렌더 `fx/numbers.js damage`가 진짜 피해의 흰 발광·입자를 그려 초당 10번 흰빛이 났다 → `loseHp`의 `silent`(수르트·혼의 유실과 같음). 체력은 그대로 깎이고
  소리 쪽 처리(`audio.js`)도 그대로. 아레나에서 재구성체 곁 공용 입자 수: 평균 17(0이 된 적 없음) → 0.9(그녀의 공격 때만). 시험 `test/render/token-held-fx.test.js`.
- Mon3tr·벨로네 S3 공격 타이밍(2026-11-04, 관리자 제보 「아레나 2배속에서 S3 공격 이펙트가 첫 1~2회만」): 이 모드의 전투는 공식도 `timeScale` 2라 아레나 2배속이 실제 판 속도다. `build-data.mjs`가 스킬의
  공격 클립을 이름 규칙의 `S3` 모드에서 읽어 Mon3tr은 `Attack`(2.83초)으로 재서 시전이 0.51게임초뿐이었고, 재생 속도 상한(2 ÷ 2)으로 `FxDelay` 0.6게임초가 끝나기 전에 시전이 끝나 `monstr_skill_03_start_01`이
  그려지지 않았다. 공식은 착지 모드 `S3_Reborn`의 `Skill_3_Loop`(1.5초, 타격 0.667) → 시전 1.13게임초. `attackModeIndex`가 `SKILL_SUB_MODES` `teleport`의 모드를 쓴다(벨로네 `Skill_3_Loop_A`도 같은 길, 길이는 같음). 재발 방지(2026-11-04): 시뮬 클립과 화면 클립이 같은지 전 오퍼레이터(`test/sim/attack-clip-view.test.js`, 다른 4건은 목록으로 대기), 시전이 끝나기 전에 이펙트가 시작되는지 선발 전 스킬(`test/render/op-sweep-fx.test.js`), 소환물을 놓은 golden 전투 `diy-summon-*`.
  같은 날 전 선발을 다시 봄: 시뮬 공격 클립과 화면이 실제로 트는 클립의 길이·타격이 모두 같다(`test/sim/attack-clip-view.test.js`, 스탠스 스킬은 클립 없음). 왕 S2·토가와 사키코 S2는 이름만 달랐고, 비비아나 S1·유넥티스 S3은 화면 클립이 틀렸다 → `render.md` 「Spine 클립 커버리지」. 2026-11-05 상점 기물·예비와 기본 모드까지 넓힘: 시뮬 쪽이 틀린 넷 → `sim.md` 「일반 공격 타이밍」.
- 리(`char_322_lmlee`) 재능 1(2026-11-04): 저지하는 동안 `lmlee_t_1[self]` `lmlee_buff_01_start`가 그에게, `lmlee_t_1[enemy]` `lmlee_debuff_01_start`가 저지당한 적에게 — 시뮬
  `talent:lmlee:self`·`talent:lmlee:foe:<그의 id>`를 `visible`로 알리고 `KEY_FX`가 그린다(공격 속도 값은 그대로, 효과만 추가). [화면 미확인: 실제 판]
- **메시 입자 pivot**(2026-11-04, 공식 클라에서 확인 — 클라 자체 엔진 빌드의 메시 지오메트리 잡. 같은 판 Unity 기본 플레이어와 다르다): 메시 좌표에 (pivot.x × 크기.x, −pivot.z × 크기.y, pivot.y × 크기.z)를 더한 뒤 입자 크기·회전. 곧 메시 축으로 (x·sx², −z·sy², y·sz²)이고 메시 경계는 안 쓴다(경계 × (x, y, −z)는 기본 플레이어와 GPU 인스턴싱 길의 식 — 앞서 2026-11-04에 이것을 넣었다가 사진과 달라 뺐다). `fxplayer.js` 셰이더 `piv`.
  y가 메시 z로 가므로 재구성체 조각(pivot y 27, 크기 z 0.12)은 27 × 0.12 × 0.12 = 0.39칸 밖에 놓이고 긴 축(메시 z)이 바깥을 향한다: 8계가 노드 요 45°씩이라 `spin` 축을 둘러싼 고리가 되고, 시작 회전·수명 중 회전은 긴 축을 도는 자전이다. 공식 사진(관리자 2026-11-04)과 대조: 고리 폭 0.96칸 같음, 방사형·왼쪽이 높음 같음, 위아래 반지름은 공식 약 0.24칸·우리 약 0.18칸(카메라 차이인지 안 봄).
  pivot 있는 메시 입자 425계(133프리팹)가 움직인다. 메시 중심이 치우친 114계 중 78계에서 이 식이 네 후보(이 식·기본 플레이어 식·크기 단위·pivot 없음) 중 메시 중심을 입자에 가장 가깝게 놓고, 기본 플레이어 식이 만들던 수백 칸 밖 위치가 없어진다. [추정·엔진: 이 모드의 셰이더는 GPU 인스턴싱 길을 안 탄다고 봄 — 재구성체 사진은 안 타는 쪽과 맞지만 조건은 안 읽음] [화면 미확인: 재구성체 외 공식 대조]
- **메시 입자 회전 부호**(2026-11-04, 공식 클라에서 확인): 3D 회전 입자는 오일러 (+x, +y, +z)를 Z-X-Y 순서로, 2D 회전 입자는 낼 때 넣는 축 (0, 0, 1)로 +각도만큼 돈다(`axisOfRotation`의 배열 기본값 (0, 1, 0)은 입자를 낼 때 덮인다). 수명 중 회전이 축별(`rotOL` x·y)이면 세 축 모두 반대. 전 셰이더의 (x, y, −z)는 근거 없는 첫 판이었다. `fxplayer.js meshRotSign`. z 각도가 있는 메시 입자 1,003계의 도는 방향·시작 각이 뒤집히고, 축별 254계는 x·y 쪽이 뒤집힌다. 공용 버프 `common_ignite_attack`의 띠는 그대로 몸을 가로지르는 열린 호(공식 녹화 설명과 같음). 정렬이 Local이 아닌 메시 입자(View 300·Velocity 28·World 8계)는 정렬을 안 그려 여기 포함되지 않는다. [화면 미확인: 공식 대조]
- Mon3tr S3 책략: 용해: 재구성체 칸으로 【이동】하면 S3_Reborn 모드의 `monstr_s_3[reborned_passive]`가 그녀에게 `monstr_skill_03_begin_02`. 떠난 칸의
  路标形态 표식(모드 2로 바뀐 재구성체: `prosts_s_3[mode]`가 `prost_s_3[[effect]` `monstr_skill_03_begin_03`을 들고 `common_spine_hide`로 모델을 숨김)은
  시뮬에 없어 렌더가 그 칸(사건의 `fromX`·`fromY`)에 【복귀】까지 그린다. 【복귀】(`teleport`의 새 `back` 1) 때 그 모드가 끝나며
  `ON_BUFF_FINISH` `monstr_skill_03_end_02`를 그 자리에.
  【복귀】는 스킬 끝 0.4초 뒤 `RespawnEnd` 시전 끝이다(2026-12-09, 공식 클라에서 확인 — 규칙·근거는 sim.md 「다른 【이동】 키트도 다시 태어난다」 Mon3tr): 표식은 그
  `WithdrawTokens`까지라 `life: 'tag'`(`monstrMark`, 그녀가 떠나도 끝)로 그리고 `back`이 끝낸다(전에는 스킬 끝). 그 시전의 `AnimationEmitBehaviour`가 트는
  `Skill_3_End`(키 없는 `EmptyAnimatedAbility`라 `anim-keys.mjs`가 그 `emit`을 스킬 `end`로 — 이 꼴은 Mon3tr 하나)를 스킬 끄기 사건에 틀고, 그동안 모드
  `S3_Reborn`이 그대로라 앞모델도 다음 배치(【복귀】)까지(`units.js FACE_FRONT_DEPLOYS`, 전에는 스킬 끝에 돌아옴). 그 클립은 그 능력의 ON_SPELL_ON(`AnimationEmitBehaviour` `ev` 4), 곧
  `_preDelay` 0.05초 뒤라 화면도 스킬 끄기 사건 0.05초 뒤에 튼다(2026-12-09 고침, 공식 클라에서 확인 — `anim_keys.py`가 `emitOn`·`pre`를 읽고
  `anim-keys.mjs`가 스킬 역할 `endAt`으로, `render/spine.js _skillEnd`가 그때까지 트랙의 클립을 둠; 다른 사건이면 생성이 멈춤. 전에는 0.05초 일렀다).
  벨로네의 `RespawnEnd`는 제 `_animKey`(`Skill_3_ReStart_Begin`)·`_preDelay` 0이라 시전 시작에 트는 지금 그대로가 공식과 같다(그 클립의 공격 시간 배율은
  울피아누스와 같이 `sim.md` 「울피아누스 S3의 【이동】은 반드시 일어난다」 이동 때 문단). 재구성체가 【복귀】 뒤 다시 놓일 때는 보통 배치 길 그대로다: 루트
  `_startEffect` `token_monstr_prosts_start`(`_onlyPlayStartEffectOnce` 0이라 매번)·`Born` = `Start`(첫 모드 `Route`에 짝 없음, `_useRealBornTimeFromAnim` 0).
  시험 `test/render/skill-mode-clips.test.js` 「Mon3tr S3…」, `kit-event-fx.test.js` 「kitOfficialPlan (2026-11-03)…」, `anim-keys.test.js` 「…`<mode>_Reborn`…」.
- Mon3tr·벨로네 S3 공격 이펙트의 모드 (2026-11-04, 관리자 제보 「Mon3tr S3가 치유 이펙트로 공격」): 이펙트 층은 스킬 공격을 이름 규칙의 모드(`S3`)로 그려
  Mon3tr S3가 S3 모드의 치료탄(`monstr_skill_03_heal`)으로 공격했다. 공식은 【이동】 착지 때 `monstr_s_3[route]`가 `SwitchMode` 4 `S3_Reborn`(벨로네는 모드 3
  `S3_Resapwn`)으로 바꾼다 → `fxgame.js followSubMode`: 사건 `teleport`(복귀 아님)에서 `SKILL_SUB_MODES` `teleport`의 모드를 스킬이 끝날 때까지
  `attackMode`의 `sub`로(시전·타격·탄, 그 모드 `attach`는 스킬 루프에 더함, 첫 공격부터 다시). 착지의 배치 이펙트도 그 모드의 `_overrideStartEffect`
  (Mon3tr `common_empty` — 전엔 S3 모드의 `monstr_skill_03_start`). 【복귀】는 같은 버프가 모드 `<스킬 모드>_Restore`로 바꾸며 들어오므로(Mon3tr 3,
  벨로네 `demetr_s3_t[born_sync]` 4, 울피아누스 `ulpia_s3_switch_mode[born]` 4) 그 배치 이펙트는 그 모드 것(`returnMode`: 사건 `teleport` `back` 또는 시뮬
  배치 키 `back` — `monstr_skill_03_end_01`·`demetr_skill3_back_01`·`ulpia_skill_03_bith_01`; 전엔 스킬 끝 사건이 같은 프레임에 와 기본 배치 이펙트).
  시험 `test/render/teleport-mode-fx.test.js`. 같은 종류가 다시 빠지지 않게 `test/render/mode-switch-coverage.test.js`가 스킬 버프가 바꾸는 모든 모드
  (`char_modes.py skill_switches` → `local-char-modes.json` `switchTo`, 공식 클라 버프 템플릿)를 이펙트 층이 따르는지, 아니면
  `test/render/mode-switch-list.js`에 `ok`/`todo` 사유와 함께 있는지 본다(첫 목록 2026-11-04: 32줄, `todo` 12). [화면 미확인]
- 스킬 도중 바꾸는 모드 표 전체를 이펙트도 따름 (2026-11-06, 공식 클라에서 확인): `shared/skill-modes.js SKILL_SUB_MODES`를 소리만 따르고 이펙트는 `teleport` 줄만 따랐다. 그래서 위셔델 S2 과부하(`S2_Overload`)의 `wisdel_skill_02_overload_start`, 울피아누스 S3 닻 뒤(`S3_Respawn_A`)의 `ulpia_skill_03_start_01`·`_hit_01`, 크루스 더 킨 글린트 S2 네 발(`S2_Sub`)의 `kroos2_skill_02_start_02`·`_hit_02`·`_trail_02`가 안 나왔는데, `test/render/mode-switch-coverage.test.js`는 표에 있으면 따른다고 쳐서 시험에 안 걸렸다. → `fxgame.js followSubMode`가 표의 모든 사건을 따르고, `test/render/sub-mode-fx.test.js`가 표의 줄마다 실제로 그림이 바뀌는지 본다. 같은 사건 이름을 다른 스킬도 쓰므로(울피아누스 S1의 `anchor`) 그 스킬 자기 모드의 것일 때만 바꾼다(`isOwnSubMode`, 소리 쪽과 같은 규칙). 아레나 2배속 확인, 공식 화면과 나란히는 안 봄.
- 스킬이 도중에 바꾸는 모드의 나머지 판정 (2026-11-06, 공식 클라에서 확인, `test/render/mode-switch-list.js`):
  - 엑시아 더 뉴 커버넌트 S3: `angel2_s_3[switch_mode]`가 시작 때 `CheckFaceDirection` DOWN이면 모드 4 `S3_Down`(탄 `angel2_attack_loop_trail_01`·`_hit_01`), 아니면 3 `S3` → `fxmap.js FACE_DOWN_MODES`. 프리팹 블랙보드의 `mode` 2는 이 템플릿이 안 읽으므로 `S2_Down`은 안 쓴다.
  - 이그제큐터 디 엑스 포에데레 S3·티피 S1·S2 착륙: 스킬 버프의 ON_BUFF_FINISH가 조건 없이 닫는 모드로 바꾸고 그 공격 능력이 바로 돈다 → `fxmap.js SKILL_END_CAST`가 스킬 끝에 그 모드의 시전(`excu2_skill_03_end_01`·`_end_02`, `tippi_land_F`)과 티피 `common_land_ground`를 클립 길이 1초만 튼다(반복형이라 끊음). 티피 이륙은 사건 `takeoff`에 `tippi_takeoff_F`(절차 표시 대신). `common_land_ground`를 1초로 끊는 것은 [추정·화면: 공식은 착륙 모드가 끝날 때까지].
  - 제시카 더 리버레이티드 방패 턴어라운드(2026-11-06, 공식 클라에서 확인): `jesca2_jckshd_dir_ctrl[self]`가 방패에서 `jesca2_jckshd_dir_set`을 그녀(`CreateBuffToHost`)에게 걸고, 그 안의 `jesca2_jckshd_dir_set[effect]`는 `_buffOwner` BUFF_SOURCE, 곧 방패 위에 1초다. `token_jesca2_jckshd_turnaround_01`을 방패에 튼다(사건 `buff` `turn`의 새 `shield`). 아레나 2배속에서 방패가 설 때 나오는 것을 기록으로 확인(그림 대조는 공식과 안 함). 전에 시험 목록에 「그녀가 돌아설 때」로 적혀 있던 것은 틀린 설명이었다.
  - 달라지는 그림이 없어 그대로인 것: 제시카 더 리버레이티드 S3 `S3[D]`(시전·타격·탄 목록이 같음; 비교할 때 `dirs`는 모드별이 아니라 묶음 목록이라 보지 않음), 뮤엘시스 S2·S3의 `mlyss_s_2[token_buff_range_finish]`·`mlyss_s_3[token_buff_melee_finish]`(유동체 쪽 모드), 스테인리스 S2의 `switch_mode` 모드 1(`_selfOption` 0: 장치 쪽. 본인은 `_passiveBuffs` `ironmn_s_2` 모드 2).
  - 토가와 사키코 S2(`S2_Atk`·`S2_Fever`): 2026-11-07부터 장착 스킬이 형태로 쥐는 모드로 그린다 → 아래 「토가와 사키코 S2 음색 모드」.
- 비이(`char_4226_veen`) 재능 2 전쟁 기술: `veen_t_2[damage]`의 `veen_talent_02_debuff_01` — 시뮬 표식 `veen:war:<그녀 id>`를 `visible`로 → `KEY_FX`.
  S2 '선혈로 정화하라' 상한: `veen_s_2_buff[stack]`이 `max_stack_cnt`에 닿으면 `veen_s_2_buff_full[effect]`(`veen_skill_02_buff_03`)를 스킬이 끝날 때까지
  — 시뮬 `veen:s2full`.
- 비이 저장: 모든 모드의 공격 능력이 `_chargeAnimKey` Charge로 저장한다(S1·S2·S3 모드는 짝으로 `Skill_n_Charge`). 그녀 키트의 `storeEnergy`가 공용
  秘术师 사건 `mysticStore` { signal 'store', n }을 보내게 함(전에는 키트가 공용 저장을 갈아 끼우며 사건이 없었음) → 클립은
  `tools/assets/anim-overrides.mjs` `SIGNAL_CLIPS`, 저장 구슬은 공용 秘术师 규칙이 아니라 `MergeableChargeUberEffectEmitter`다(2026-11-06, 공식 클라에서 확인; 전에는 `_mergedChargeEffectGroups`를 안 뽑아 셋째 저장부터 다른 구슬이 쌓였다).
  저장 수 n(전환 에너지 하나 = 3)에서 칸은 n이 3의 배수면 전환 칸 n ÷ 3 − 1(`rank_02*`), 아니면 ⌊n ÷ 3⌋ − 1 + n % 3(`rank_01*`) — 차례로 0, 1, 전환 0, 1, 2, 전환 1, 2, 3, 전환 2(`fxgame.js` `mergeableSlot`). 그 칸 이상에 있던 구슬은 지운다: 전환이 앞의 둘을 대신한다. 저장이 아닌 공격의 ON_CAST_START에 든 칸마다 `_chargeCastGroups`·`_mergedChargeCastGroups`의 `change`가 한 번 난다(`chargeSwing`). 아레나 2배속에서 아홉 저장의 순서와 방출 때 `change`를 기록으로 확인(그림 대조는 공식과 안 함).
- 비이 저장 탄: `ChargeableGroup`의 `ChargeAttackDefault`·`ChargeAttackS2`가 `projectile_chr_veen`/`_merged`(S2 `_s2`/`_s2_merged`, 이펙트 같음; 넷 다
  TRACE `_speed` 10 — 클라 프리팹 표 조회)를 쏜다: `_mainEffect` `veen_trail_01`/`veen_trail_02`, `_effectsWhenHit` `veen_attack_rank_01_hit_02`/
  `veen_attack_rank_02_hit_02`. 사건 `veenVolley`(새 `s2`·`s3`)로 공격 대상에게 날린다. i번째 탄은 `_mountPointForProjectiles`[i](SPECIAL_0~4, 뼈 `ChargePoint_1`~)에서, 전환 탄이 먼저 나간다(2026-11-06, `MergeableChargeRangeAttack.CreateProjectile`). S3는 저장 탄이 없다(2026-11-06, 공식 클라에서 확인): `ChargeAttackS3`의 `_onlyAssignChargeCntToBaseAbility`가 저장 수를 공격 능력에 넘기고 쏘지 않으므로 저장 수가 튕김 수가 된다.
- 비이 S3 튕김: `projectile_chr_veen_s3`가 첫 명중 뒤 `_overwritedMainEffectAfterFirstHit` `veen_skill_03_trail_02`로 날고 `_repalceEffectsWhenHit`
  `veen_skill_03_hit_02` — 사건 `veenBounce`의 새 `from`(떠나는 적)에서 다음 적으로(`planShots` `fromDead`). 시뮬은 튕김 피해를 떠날 때 준다.
- 확인: `test/render/kit-event-fx.test.js`(계획 + 층), `status-buff-fx.test.js`(Mon3tr 태그·방향, 표식들), `fx-bindings` `UNPLAYED` 11줄·`VERDICT` pending
  3줄 지움, `clip-coverage-list.js` 비이 `Charge` 넷 지움, `test/content/op_demetr`·`op_monstr`·`op_veen.test.js`(사건·표시). 시뮬 골든: diy-032~035·
  037·038 사건 수만(전투 결과 같음). [화면 미확인: 위 전부 — 특히 Mon3tr 표식의 자리·비이 저장 구슬과 저장 탄의 모습]

### 스킬 준비 이펙트 (2026-11-06, 공식 클라에서 확인)
- 공식: 스킬 프리팹의 `ReadySkillEffect`(`_effects`, `_stopBeforeCast`)는 스킬을 쓸 수 있을 때(`BasicSkill.IsAvailable`: SP 충분, 주인이 이상 상태 아님) 그 효과를 주인에게 만들고, `_stopBeforeCast`면 스킬 시작 때(`OnSkillStart`), 어느 쪽이든 스킬 끝에(`OnSkillEnd`) `FinishMe`로 끝낸다. 한 번 만들면 이상 상태를 다시 보지 않아 기절이 와도 남고, 충전이 하나 더 있으면 다음 틱에 다시 만든다.
- 쓰는 스킬: 쥐 S1·페넌스 S1·비비아나 S1·아로마 S1(시작 때 끝남), 아코르트 S1·아스카론 S1·로즈솔트 S1(스킬 끝에 끝남). 쥐 S1의 프리팹은 다른 오퍼레이터의 번들 `totter_skill_01_*`다. 풀 밖의 `skchr_totter_1`·`skchr_provs_1`·`skchr_bryota_1`·`sktok_edd`도 같은 클래스라 그 오퍼레이터를 더하면 저절로 따른다(소환물 `sktok_`은 `modes.json` 스킬 표 밖이라 그때 본다).
- 구현: `char_modes.py`가 `skills[i].ready`(`fx`, `stop`)를 쓰고, `fxstatus.js readyHolds`가 시뮬 스냅숏의 SP·저장 충전·스킬 표시로 켜고 끈다. 상태 이펙트 경로(`wantedStatusFx`)라 죽음·퇴각·끝 처리를 같이 쓴다. 전에는 이름 규칙(`_buff`·`_start`)이 스킬이 켜진 동안 그렸다 — 공식과 반대 시점이었고, 이제 `activationEffects`가 이 프리팹을 뺀다. 충전이 남은 채 스킬이 켜질 때 공식은 끝내고 다시 만들지만 우리는 끊지 않고 이어 그린다(같은 프리팹, 한 틱 차이).
- 공식은 한 번 만들면 `m_effectsCreated`로 다시 만들지 않는다. 그래서 프리팹이 스스로 끝낸 것(비비아나 `_L_buff`, 공격 클립에서 끝나는 일시 정지 규칙)은 상태 이펙트처럼 되살리지 않는다(`kept`). 처음엔 되살려서 그 클립 동안 매 프레임 다시 시작했다(아레나에서 SP를 강제로 채울 때 발견).
- 시험 `test/render/ready-skill-fx.test.js`(새 오퍼레이터가 이 클래스를 쓰면 목록에 넣어야 통과).

### 심해 구역의 바닥 자르기 (2026-11-05, 관리자 제보 「인사이더의 투사체가 심해 구역 타일에 가려지고 있다」)

- 증상: 심해 구역에 잠긴 적을 쏘면 탄이 물 위에서 사라졌다. 잠긴 적이 쏜 탄도 쏜 자리부터 도로 높이까지 안 보였다. 잠긴 몸에 붙는 타격·버프 이펙트는 아래쪽이 잘렸다.
- 원인: 깊이 비교 재질은 바닥 − 0.05 아래 픽셀을 버리는데(위 「바닥 자르기 — 깊이 비교 재질 전부」), 날아가는 탄의 바닥은 늘 도로 높이 0이었다. 잠긴 적의 발은 −0.7이고 명중점은 그보다 조금 위라 탄이 도로 아래로 내려간다. `spawn`도 유닛 위에 그리는 이펙트(기본값)의 바닥을 0으로 두었고, 유닛이 나중에 잠겨도 바닥은 처음 값 그대로였다.
- 공식 근거:
  - 잠김은 적의 그림 전체 높이를 옮긴다(`Enemy.HeightController.SetEnemyHeightOffset` → `Enemy.SetHeightDirectly` → `VisualObject.SetHeight`, 공식 클라에서 확인). 그래서 조준점은 그대로 잠긴 몸의 명중점에 둔다.
  - act2 m04·act1 m05 씬의 물길에서 수면(`MT_AutochessSand_water2`, `Torappu/Scene/StylizedWater`)은 z −0.141에 있고, 그 아래 모래 메시는 물길 안에서 z −0.72 이하다(씬 메시 값). 이 보드는 그 수면을 투명 재질로 그리며 깊이를 쓰지 않는다. z −0.02의 `DynamicWaterTile`은 물때 예고 타일이라 평소에는 꺼 둔다(`board3d/official.js`).
- 고친 것:
  - 날아가는 탄: 바닥 = 두 끝점과 대상 발 높이 중 가장 낮은 값(0 이하). 비행 중에는 올라가지 않는다(`fx/projectiles.js flightSink`, `fxgame.js placeTrail`).
  - `spawn`: 놓는 자리가 도로 아래면 그 높이가 바닥이다. 밧줄·선과 타격 이펙트가 여기로 온다.
  - 유닛을 따라가는 이펙트: 매 프레임 그 몸의 높이로 바닥을 낮추고, 올라오면 만들 때의 바닥으로 되돌린다(`fxgame.js` 이펙트 갱신 고리, `FxInstance.setSink`). 선은 쏜 쪽 몸도 본다(`sinkFrom`).
  - 음표 타격(`playNoteHit`): 대상 높이가 바닥이다.
  - 도로 높이 이상에 있는 탄과 이펙트는 그림이 그대로다. `setSink`는 값이 같으면 아무것도 하지 않는다.
- 범위: 꼬리가 있는 오퍼레이터 77명 중 36명의 꼬리에 깊이 비교 재질이 켜져 있었다(리드 더 플레임 섀도우, 라플란드, 안젤리나, 글래디아 등). 적 투사체도 같은 경로다. 애쉬락 포탄 본체는 `_ZTest` 0이라 원래 잘리지 않고 연기만 해당된다.
- [추정·화면: 공식이 도로 칸 위를 지나는 탄을 불투명한 도로로 가리는지 — 우리는 비행 내내 한 바닥을 써서 도로 칸 위에서도 안 가린다. 명중점이 몸과 함께 내려가는지도 공식 화면으로는 안 봄]
- 확인: `test/render/deep-water-fx.test.js`, `fx-particle-modules.test.js` 「floor cut on deep water」. 디버그 아레나 `stage:act2autochess_m04`(4열 → 6열 물길, Windows Chrome GPU, 전투 속도 0.25배 프레임)에서 고친 부분을 끈 판과 나란히 비교함: 인사이더 탄이 끈 판에서는 물 위에서 사라지고 켠 판에서는 명중까지 보임, 잠긴 은신 캐스터(`enemy_1023_jmage`)의 탄이 끈 판에서는 도로 높이 위로 올라온 뒤에야 보이고 켠 판에서는 총구부터 보임, 인사이더 타격의 아래쪽 빛줄기가 켠 판에서 수면 아래까지 보임. [화면 미확인: 글래디아 S1 밧줄, 애쉬락 포탄(프레임에 못 잡음), 2배속 실제 판]

## 공격 묶음의 조건 자식 이펙트 (2026-11-06)

공격 묶음(`_abilityConfigs`)의 자식 가운데 조건이 붙은 능력의 이펙트가 평타마다 나오던 것을 조건 때만 나오게 했다(공식 클라에서 확인: 각 자식의 `_castEffects`·`_hitEffects`, 트리거·선택기 조건). `modes.json`의 모드 목록은 자식들을 합쳐 두기 때문에 생긴 일이다.

- **스와이어 디 엘리건트 위트 S1 `HealAlly`·S2 `SpawnToken`**: 금화 버프 `swire2_can_use_gold`가 있을 때의 능력. 키트 순간으로 튼다: 시전은 `swire2Heal`·`swire2Throw`, `HealAlly`의 타격 `swire2_skill_01_hit`은 치유받는 아군 위에(`coin`의 `heal`). 평타 목록에서는 `fxmap.js KIT_CAST`·`KIT_HIT`로 뺀다.
- **베토치키 S2 `FirstAttack`**: `branch_s_2[first]`가 있을 때의 첫 공격으로 피해가 없다(자기 `Selector`의 `_checkContainBuffs`). `char_modes.py mode_parts`가 `talentAtk`로 분리하고 렌더는 시뮬 `swing`의 신호 `FirstAttack`으로 고른다. 휘두름 시작에 `branch_skill_02_range_01`·`_start_01`(ON_CAST_START), 그 타격에 `TriggerAbility`로 나가는 `SpAttack`의 `_hitEffects` `branch_skill_02_hit_01`을 전율 걸린 적마다(`aoe` `resolve`의 `targets`). 이름 규칙이 시전에 `_range_01`을 또 틀고 `skills[1].target`이 뒤의 타격에 `_hit_01`을 틀지 않게 `KIT_OWNED`에 넣었다. 뒤의 공격은 `branch_skill_02_attack_01`만.
- **혼 S2**: 저지한 적을 쏘는 `BlockedRangedAttack`·`SelfRangedAttack`은 `horn_skill_02_start`·`_start_01`(클립 `Skill_2_A_Loop`), 멀리 쏘는 `RangedAttack`은 `_start_02`(`Skill_2_B_Loop`). 다른 모드처럼 `fortress`로 나눈다. `SelfRangedAttack`(범위 `0-1`)을 저지 쪽으로 묶은 것은 시뮬이 저지만 가르기 때문이다. `Full Burst`는 수동으로 스킬을 끌 때만 쏘므로 `horn_skill_02_start_03`은 자동 전투에서 나오지 않는다(`char_modes.py MANUAL_BURST`).
- **플레임테일 `Attack_T1`·`Attack_T1+`**: 회피 버프 `flamtl_t_1[evade]`가 있을 때의 공격. `char_modes.py mode_parts`가 자식의 `Trigger…`에 `_buffKey`가 있으면 `talentAtk`로 분리하고(전체 운영자 대조에서 이 규칙에 걸리는 것은 플레임테일뿐), 렌더는 시뮬 `swing`의 신호 `Attack_T1`로 고른다. 일반 공격은 `flamtl_attack_01_hit_01`(S3는 `flamtl_skill_03_attack_01_hit_01`) 하나, 회피 뒤 공격은 `_hit_02_1`·`_hit_02_2`와 타격 때 시전 `start_02`.
- 확인: `test/render/cond-child-fx.test.js`(양쪽을 다 본다; 고치기 전 코드·추출물로 6건 실패 확인), `cond-cast-fx.test.js`, 아레나 2배속 호출 순서. [화면 미확인]

## 선발 키트 사건의 대체 그림 판정 (2026-11-07)

선발 키트가 보내는 사건을 쌍마다 판정했다(`test/render/pick-event-list.js`, 판정 대기 59 → 4). 기준은 그 순간을 공식 클라가 어떻게 그리는가다(공식 클라에서 확인: 프리팹·버프 템플릿 행, 아레나 2배속 재생 목록).

- **겹쳐 그리던 일반 표시를 끔**(`fx/kitofficial.js KIT_NO_STAND_IN`): `fxgame.js STAND_IN`에 없는 종류(들어 올리는 고리·치명타 번쩍임·순간이동·반격·조준 표시·치유 표시)는 공식 이펙트가 있는 오퍼레이터에게도 그려졌다. 공식이 같은 순간을 자기 프리팹으로 그리거나 아무것도 안 그리는 열 쌍을 뺐다: 안젤리나 더 멜로우 위시·켈시 에스페란타 `takeoff`, 하루카 `levitate`·`heal`, 파죰카 `crit`, 페넌스 `crit`, 첸 더 던스트릭 `teleport`, 아이린 `slash`, 리 `mark`, 쏜즈 `thorns`.
- **그대로 둔 것**: 빗나감 표시(`dodge`)와 SP·코스트 표시(둘 다 2026-12-26부터 이펙트가 아니라 공식 글자 — `ui.md` 「머리 위 SP·코스트 글자」; 토가와 사키코의 `spGain`은 SP가 아니라 S2 음색 전환이라 2026-11-07부터 끔 — 아래 「토가와 사키코 S2 음색 모드」), 끌려가는 적의 먼지(`pull`). 다른 오퍼레이터도 똑같이 보여 주는 표시이고 공식 프리팹이 없다.
- **페넌스 S2 파동**: `judge_s_2[aoe]`의 `_hitEffectKey` `judge_skill_02_hit_01`을 맞은 적마다(`aoe`의 `targets`). 전에는 무기 쪽 `_weapon_hit_01`만 그렸다.
- **지마 더 레이징 타이드 고지대**: `Headb2AttackHighlandAOE`가 터지는 칸마다 `_tileEffectKey` `headb2_highground`, 피해를 준 적마다 `_hitEffectKey` `headb2_highground_hit`. [화면 미확인: 고지대가 있는 판]
- **에벤홀츠 잔영의 회상**: 소환물 스킬 `sktok_ebnhlz_token`의 `_castEffects`. 시전에 `token_ebnhlz_skill_02_start_01`, `_preDelay` 0.93초 뒤 타격(ON_SPELL_ON)에 `_hit`·`_range`. 계획의 `after`가 숫자면 그 시간 뒤에 튼다.
- 토가와 사키코 `sunBurst`(Fever 시작, 2026-11-07 판정): 그녀 것은 없다 — 위 「공용(절차) 이펙트 제거」대로 시작 이펙트 프리팹이 없고 Fever 버프들도 이펙트 키가 없다. S2의 Fever 모드는 그 음색 모드와 같은 이펙트다(아래). 판정 대기는 이로써 0. 스테인리스 `aoe`·탈룰라 `blast`·슈 `healField`는 아래 「스테인리스 소환물·탈룰라 반격·슈 칸 이펙트」로 그린다.
- **토가와 사키코 S2 음색 모드** (2026-11-07, 공식 클라에서 확인 — 버프 템플릿 `oblvns_s_2[switch]`, 스킬 표 설명): 만월의 무도회는 지속 시간 없는 토글이다. `oblvns_s_2[switch]`가 모드 2 `S2_Atk`(피아노, 스킬 설명의 「초기」)에 두고, 시전(`ON_TOGGLE_SKILL_START`)마다 모드 1 `S2_AttackSpeed`(오르간)와 오가며(Fever면 3 `S2_Fever`·5 `S2_Fever_Mag`, 이펙트 목록은 그 음색 모드와 같음), 시전 자체가 만드는 이펙트는 없다(스킬 `skills[1]` 비어 있음, 템플릿에 이펙트 노드 없음). 이펙트 층은 스킬이 도는 동안만 모드를 봐서, S2를 단 그녀의 공격이 기본 모드 시전 `oblvns_attack_01_start`를 틀고 시전 순간에 두 음색의 상시 버프를 함께 틀었다. → `fxmap.js FORM_HELD_MODES`(장착 스킬이 시뮬 형태로 배치 내내 쥐는 모드: 형태 없음 = `S2_Atk`, `organ` = `S2_AttackSpeed`)를 `fxgame.js modeNow`·`defaultModeFx`가 먼저 본다: 공격 시전은 `start_A`/`start_B`, 상시 버프는 배치부터 `oblvns_skill_02_buff_01`, 오르간이면 `_buff`로 바뀜(키트 사건 `spGain`의 `form`; `app.js`가 뷰의 형태를 바꾸기 전에 이 층이 사건을 받음). 음표의 탄·타격(`_trail_02`·`_hit_02` / `_trail`·`_hit`)은 전처럼 음표 투사체 표(`NOTE_FX`). 전환 때의 SP 반짝임 대체 그림은 끔(`KIT_NO_STAND_IN`). 시험 `test/render/held-mode-fx.test.js`, 아레나 2배속 재생 목록·스크린샷(피아노·오르간 각각, 상시 버프는 한 번에 하나). 시뮬은 아직 시전마다 바꾼다(공식 자동 조작은 한 번만, rules/diy.md 「사키코 S2」 보류). [화면 미확인: 공식 화면과 나란히]
- 확인: `test/render/cond-child-fx.test.js`(목록의 쌍이 일반 표시를 안 그림, 목록 밖의 표시는 남음), `kit-event-fx.test.js`(계획), 아레나 2배속 재생 목록.

## 효과 없는 주기적 유실 (2026-11-06)

재구성체·Mon3tr S3과 같은 규칙을 셋 더 적용했다(`loseHp`의 `silent`: 체력은 그대로 깎이고 `'dmg'`가 없어 진짜 피해의 흰 발광·입자를 그리지 않는다). 공식 클라에서 확인: 이 노드들은 이펙트를 만들지 않는다.

- 와파린 S2 불안정 혈장 1초마다: `periodic_damage_by_hp_ratio[skip_modifier_fix]`의 `DamageViaMaxHpRatio`. 이펙트는 버프의 `bldsk_skill_02_buff`뿐.
- 가비알 디 인빈서블 S3 끝의 나눠 깎기: `gvial2_s_3[bleed]`의 `FixedValueDamage`. 끝날 때의 `gvial2_skill_3_bleed`(`gvial2_s_3[final_bleed]`)는 별개다.
- 스테인리스(선발) 장치 1초마다 `ironmn_pile_bleed`, 게 장치(`token_10027_ironmn_pile3`) 스킬 시작 `ironmn_pile3_bleed`: `DamageViaMaxHpRatio`.
- 확인: `test/content/hp-loss-silent.test.js`, `op_ironmn.test.js`(고치기 전 키트로 실패 확인). 전투 golden은 `.events.dmg` 수만 움직인다. [화면 미확인]
- 재발 방지: `eslint.config.js`의 `loseHp` 규칙(2026-11-15; 그 전에는 호출을 세는 시험과 예외 목록, 2026-11-14) — 시뮬의 모든 `Battle.loseHp` 호출은 옵션 객체에 `silent`를 직접 적어야 하고, 빠뜨리면 `npm run lint`가 실패한다. 기본값(타격을 그림)에 맡기는 호출이 없어 새 호출마다 고르게 된다. `test/render/op-sweep-fx.test.js`의 전수는 선발 오퍼레이터가 초당 3번 넘게 잃을 때만 잡아서, 1초 간격 유실(나이팅게일 환영)에서 `silent`를 빼도 통과했다.
- 이 규칙 전에 `silent: false`로 쓴 호출 19개(2026-11-17 대조, 공식 클라에서 확인): 유실 노드 `FixedValueDamage`·`DamageViaMaxHpRatio`·`DamageViaCurHpRatio`·`NoSourceDamage`·`AdvancedApplyDamage`·`BleedingDamagePerSec`는 변경자를 만들어 대상에 적용할 뿐 이펙트를 만들지 않는다. 이펙트는 같은 템플릿의 `CreateEffect`나 버프를 만드는 쪽의 `overrideEffectKey`에서만 나온다. 그래서 18개를 `silent`로 바꿨다 — 우타게 S2·카제마루 S2(`utage_s_2`·`kazema_s_2`, 시작 비용 — `generic.js`의 같은 길 포함), 카제마루 S1(`kazema_s_1`), 블레이즈 디 이그나이팅 스파크 S2 공격마다(`blaze2_s_2[self_damage]`)·S3(`blaze2_s_3[lose_hp]`; 버프의 지속 이펙트 `blaze2_skill_03_buff_02`는 별개), 스펙터 디 언체인드 S3 무거운 적이 아닐 때(`ghost2_s_3[attack]`의 다른 갈래 — `ghost2_skill_03_hit_02`는 무거운 적 갈래에만 있음), 외드레르 S3(`hodrer_s_3[damage]`), 로즈솔트 S2 미룬 피해(`rosesa_s_2[bleed]`), 로드·샤프 모듈(`sharp2_e_t_1`), 엔텔레키아 S3 마음의 양초에서 원래 적으로(`entlec_a[damage]`), 블러드 앰버(`enemy_dseed_hp_loss`; 지속 이펙트 `enemy_dseed_idle_02`는 별개), '갑주를 베는 검'·'갑주를 부수는 해머'(`acstma_hp_trans`), '총을 부수는 리드'(`actrpa_hp_trans`), 가상적: 갑주 S2 드론(`acstmk_s_2[to_enemy]`), 정체의 고치(규정 표의 `acweb[bleeding]`), 자로, '늑대 군주'의 공포 우리(`enemy_wlfmster_fearcage` — 끝날 때의 `enemy_wlfmster_A_Skill_End_buff_hit`만 `CreateEffect`), 에기르 맹약 삼키기(`act1autochess_bond_eff_egir[eat_mark]` — 뒤의 `CreateEffect` `bond_aegir_eat_01`은 `tplfx`로 따로 그림). 이 `'dmg'`들은 흰 발광 말고도 엉뚱한 이펙트를 불렀다: 부품이 가상적: 총에 넘긴 유실이 그것을 친 아군 몫이라 그 아군의 타격 이펙트(비르투오사 S1·시 S1·치료 타격)가 총 위에 났고, 공포 우리 틱은 시전 뒤 3초 동안 그 적의 스킬 타격(`fxgame.js` `eskillHit`)으로 우리의 지속 이펙트 `enemy_wlfmster_A_Skill_End_buff`를 걸었다. 그래서 공포 우리 버프에 공식 버프를 이름으로 달았다(`source` + `fxTag` `buff:enemy_wlfmster_fearcage`, 정체의 고치 `acweb[vfx]`와 같은 길) — 걸린 동안 그 이펙트, 끝날 때 `ON_BUFF_FINISH`의 `enemy_wlfmster_A_Skill_End_buff_hit`, 이름 짐작으로 그리던 공용 공포 `common_buff_fear`는 없어짐(그 버프에 공포 플래그가 없음). 전투 golden은 `.events.dmg` 수만, 이펙트 사건 golden은 위 줄만 움직인다. [화면 미확인]
- 미즈키 S3(`mizuki_s_3[damage]`, 2026-11-19): 노드는 이펙트가 없지만 버프의 템플릿 `CreateEffect` `common_magic_hit_01`(그녀의 바인딩에서 `mizuki_skill_03_hit_02`)가 그녀에게 난다. 전에는 그 이펙트를 `'dmg'`의 효과 순간으로 실어 그려서 `silent: false`로 두었고 진짜 피해의 흰 발광·입자도 같이 났다. 이제 유실은 `silent`이고, 키트가 같은 순간에 사건 `kitHit`(`k` `mizuki_s_3[damage]`, `id` 그녀)을 따로 내어 `render/fx/kitofficial.js` `kitHit`의 규칙이 그 이펙트만 그린다(`kitHit`은 대역 그림이 없고 소리 표에 없는 키라 소리도 없음). 전투 golden은 roster-041·act3 roster-049의 `.events.dmg`가 줄고 `.fx.kitHit`가 그만큼 는다. 재발 방지: `test/content/hp-loss-silent.test.js`(고치기 전 키트로 실패 확인). [화면 미확인]

## 선발 슈·리·에벤홀츠 키트 순간 이펙트 (2026-11-06)

사건은 있고 연결만 없던 템플릿 행을 이었다(공식 클라에서 확인: 버프 템플릿의 노드·대상·수명).

- **슈 S3**: 씨 뿌린 칸에 들어선 적의 표식 `shu_s_3[enemy][mark]` → `shu_talent_buff_03`(적 위, 스킬 끝까지; 사건 `kitHit` `shu:mark`의 `tgt`). 그 적을 되돌릴 때(`teleport`) 있던 자리에 `shu_teleport_hit`, 내려앉는 칸에 `shu_teleport_hit_02`. 적이 숨어 표식이 지워져도 이펙트는 스킬 끝까지 남는다(시뮬이 알리지 않음).
- **리 재능 2**: 지불로 얻은 방비 `lmlee_t_2[bounce]` → `lmlee_buff_02_start`를 쓸 때까지(`shield` `lmlee`, 슬롯), 기절·빙결을 막으면 끄고(`counter`) 그것을 건 적에게 `lmlee_t_2[stuneff]`의 `lmlee_buff_02_hit`을 기절 시간만큼(`tgt`·`t`; 적이 건 것이 아니면 없음). **S3**: `lmlee_s_3[knockback]`이 주사위를 넘으면 맞은 적에게 `lmlee_skill_03_range_hit`(`kitHit` `lmlee:s3push`의 `tgt`).
- **에벤홀츠 재능 2**: 대상 곁에 다른 적이 없으면 `ebnhlz_beidong_hit`, 모듈(`ebnhlz_e_003_t_2`)에서 곁에 적이 있어 범위 피해가 나면 대상에 `ebnhlz_mozu_hit`(`kitHit` `ebnhlz:yiyin`·`ebnhlz:yiyinAoe`).
- 파죰카 모듈 RA-A의 `zumama_equipment_range_01`은 그 버프가 생존 연산 음식 버프를 요구해(`SandboxCheckHasFoodBuff`) 이 모드에서 나오지 않는다 — `UNPLAYED`에 남김.
- 확인: `test/render/pick-moment-fx.test.js`, 아레나 2배속 사건·프리팹 순서(슈 표식은 샌드백이 안 움직여 칸을 손으로 넣고 옮김). [화면 미확인]

## 에벤홀츠의 저장 이펙트와 저장 탄 (2026-11-16, 공식 클라에서 확인)

전에는 에벤홀츠(`char_4046_ebnhlz`)의 저장 이펙트가 하나도 나지 않았다: `char_modes.py`가 특성 묶음의 `_maxChargeTimes`·`_abilities`(딥컬러 같은 미스틱 캐스터)만 읽었는데, 그의 묶음 `Trait/ChargeAttackGroup`은 동기화만 하는 `AbilityExChargeGroup`이고 이펙트는 모드마다의 `ExChargeAttack*` 능력에 있다.

- **어느 능력인가**: 모드의 공격(`Modes/<모드>/Body/Attack`)이 `_chargeAbility`로 그 모드의 `ExChargeAttackDefault`·`S1`·`S3`을 가리키고 `_attachAndDetach`로 모드와 함께 붙였다 뗀다. 그 GameObject의 `MultiExChargeUberEffectEmitter`가 둘이다 — `_isExEffectEmitter` 0은 특성 에너지 수(`GetChargeIndex`)로, 1은 정예 에너지 수(`GetExChargeTimes`)로 센다. 기본·S1: 0번이 주황 `ebnhlz_attack_charge_orange*`·`_buff_orange*` 넷, 1번이 `_red_5` 하나. S3: 1번만, 빨강 다섯(`_red`~`_red_5`).
- **언제 나고 끝나나**: 각 방출기는 자기 쪽 저장 행동에서만(`IsInChargeAction` — 0번은 정예 저장이 아닐 때, 1번은 정예 저장일 때) `_chargeEffectGroups[저장 전 수]`를 만들고, 저장이 아닌 공격이 대상에 시전할 때 지운다(`OnCastOnTarget` — 1번은 `ValidateTarget`, 곧 정예·보스 대상일 때만: 일반 적을 쳐도 정예 에너지 구슬은 남는다). S2가 에너지를 쓰면 하나마다 맨 위 묶음을 지우고(`ExChargeRangedAttack.ConsumeChargeTimes` → 방출기 `ConsumeChargeTimes(1)`, 정예 먼저), 모드가 바뀌면 옛 능력이 ON_DETACHED로 다 지우고 새 능력이 ON_ATTACHED에 `_chargeEffectStartEvent`로 수 아래 묶음을 다시 만든다 — S3 시작에 구슬이 빨강으로, 끝에 주황 + `_red_5`로 바뀐다. 저장이 아닌 공격의 ON_CAST_START에는 든 묶음마다 `_chargeCastGroups`의 `start_02`가 한 번 난다(두 방출기 모두, 대상과 무관).
- **저장 탄**: 방출 때 `ExChargeRangedAttack.CreateProjectile` — 특성 에너지 i번째가 `_mountPointForProjectiles`[i](SPECIAL_0~3)에서 `_projectileKey`(기본 `projectile_chr_ebnhlz_charge`, S1 `_s1_charge`), 그 뒤 대상이 정예·보스이면 정예 에너지 i번째가 `_exMounts`[i]에서 `_exProjectileKey`(기본 `_elite`·S1 `_s1_elite`는 SPECIAL_4, S3 `_s3_elite_charge`는 SPECIAL_0~4). 넷 다 TRACE `_speed` 10.
- **구현**: `char_modes.py ex_charge_effects` → `modes.json charge.byMode`(모드마다 `hold`·`release`·`exHold`·`exRelease`). 시뮬 키트가 저장(`mysticStore`에 `e` = 정예 수)과 그 밖의 변화 — 방출·S2·S3 시작과 끝 — 를 새 사건 `mysticHeld` { n, e }로 알리고, `fxgame.js chargeSync`가 지금 모드의 두 방출기 묶음을 수에 맞춘다(모드가 바뀌면 다 지우고 다시). 일반 사건 `volley` 대신 `ebnhlzVolley` { n, e, s1·s3 } → `kitofficial.js` 계획이 위 탄을 날린다. 전투 결과는 같고 사건만 늘었다.
- 확인: `test/render/charge-slots.test.js`(모드 전환·정예 구슬이 남는 것 — 모드 전환과 'atk' 무시를 되돌리면 실패), `test/content/op_ebnhlz.test.js`(사건), `fx-unplayed-local-list.js`에서 28줄 지움. [화면 미확인: 구슬 자리·색 바뀜·저장 탄]
- 재발 방지: 원인 제거 — `char_modes.py ex_charge_effects`가 모드 공격의 `_chargeAbility`에서 읽는다(모르는 `_isExEffectEmitter` 값이면 멈춤); 렌더 규칙은 `test/render/charge-slots.test.js`.

## 미틈 체리 3호·로베르타 전자동 스타일러의 이펙트와 모드 (2026-11-07)

공개 전 시즌 `next`의 기물. 공식 클라에서 확인: 소환물 프리팹의 모드·능력과 버프 템플릿. 클립은 `render.md` 「스킬 끝·대기 클립 추가 판정」.

- **소환물 표**: `tools/build-fx-templates.mjs`·`fx_bindings.py`가 `data/tokens.json`만 읽어 시즌 파일의 소환물(`data/seasons/*/tokens.json`) 행이 표에 없었다. 둘 다 읽게 고쳐 템플릿 행 2개·클라 행 23개가 늘었다(빠진 행 없음).
- **체리 3호** (`token_10037_mitm_trshrb`, 번들 `mitm_token`, 소환물 뷰에 번들이 없어 미틈의 계획에서 그림):
  - 쓰러짐·철수: `trshrb_t_1[dead_listener]`의 `token_mitm_trshrb_die_01`을 그 자리에. 공식 클라에서 확인: 프리팹 루트는 `RallyPoint`(`_retainedBuffsWhenDead`)이고, `RallyPoint.Withdraw`는 기본 범주(`m_category` 1)일 때 `FinishMe` 대신 체력을 0으로 놓는다. 그래서 철수(S1의 `Withdraw` 노드 포함)도 쓰러짐과 같이 `ON_BEFORE_TRY_SET_HP_ZERO`를 지나 잔해·이펙트가 난다. 공용 사망 이펙트는 안 난다(아래 `Trap` 소환물).
  - 복귀·배치: `trshrb_switch`의 `_castEffects` `token_mitm_trshrb_birth_01`을 클립과 함께 1초. 배치도 같은 능력이라 같은 이펙트와 소리를 낸다(키트 사건 `mitmReborn`). 복귀는 낙하를 안 그린다(`quiet`). 공용 배치 이펙트는 어느 쪽도 없다(아래 `Trap` 소환물).
  - 잔해: `trshrb_t_1[trash_born]`의 `token_mitm_trshrb_waste_01` 한 번.
  - 같은 루트(`RallyPoint` `_category` 2)의 다른 오퍼레이터 소환물 (2026-12-04, 공식 클라에서 확인 — 토큰 프리팹·버프 템플릿): 뮤엘시스 유동체
    `token_10030_mlyss_wtrman`과 비질 늑대 `token_10028_vigil_wolf`는 모드 0이 Recharge이고 `Passive`의 `[trigger][imme]`가 전환 능력(`_preDelay` 1초)을
    곧바로 시전해 배치마다 처음 1초가 전투 밖이며, 철수는 체력 0 길이라 쓰러짐과 같은 `[listener]`(`ON_BEFORE_TRY_SET_HP_ZERO`)를 탄다. 둘 다 고쳤다
    (rules/sim.md 「뮤엘시스 유동체의 쓰러짐」·「비질(伺夜) 늑대 무리의 전환 1초」). 클로저 지휘 센터 `token_10066_closur_ourbase`는 `CommonAbilities`의 `closur_passive`가 태어날 때 바로
    `SwitchRallyPointCategory` DEFAULT·`RallyPointReborn`을 해 처음부터 전투 안이고(시뮬과 같음), 철수는 S1~S3 모드의 `closur_ourbase_t_1[listener]`로
    전술 포인트 형태가 된다(시뮬과 같음).
  - S1: `mitm_s_1`의 `mitm_skill_01_hit_01`을 터지는 전차 자리에. S2 버프 `token_mitm_trshrb_skill_buff_01`은 키트 버프 `mitm_s_2[to_token][attribute]`로 저절로 그려진다(`worn`).
- **전자동 스타일러** (`token_10018_robrta_mach`, 번들 `robrta_token`): 층마다 자기 버프 `robrta_mach_t[count_1]`·`[count_2]`(`_passiveBuffs`, `token_robrta_buff_03`·`_04`). 피해는 `[count_2]`부터 없앤다. 대상에게 방어력 버프가 있는 동안 모드 Running(`robrta_mach_t[mode]`)이고 그때만 `robrta_mach[effect_1]`·`[effect_2]`(`token_robrta_buff_01`·`_02`). 마지막 층이 나가면 지키던 유닛에 `token_robrta_buff_end` 한 번.
- **클릭 `cammou_buff_01_hit_02`·`cammou_buff_01_start_B`**: EN·CN 클라의 캐릭터 프리팹·버프 템플릿, EN의 스킬·투사체 프리팹 어디서도 가리키지 않아 그리지 않는다.
- **아스트젠 `halo_skill_02_buff_02`**: EN·CN 클라의 캐릭터 프리팹·스킬·투사체 프리팹·버프 템플릿과 같은 묶음의 이펙트 프리팹(자식·방향 짝) 어디서도 가리키지 않아 그리지 않는다.
- **`Trap` 소환물의 배치·사망 이펙트** (2026-11-07): `Trap.get_startEffect`·`get_deadEffect`는 `_startEffect`·`_deadEffect`를 그대로 돌려줘 기본값이 없다(`Character`의 `common_call_start_01`·`common_char_die_01`을 안 탐, 적 쪽 子代와 같음). 오퍼레이터 쪽에서 루트가 `Trap`인 소환물 여섯, 사일런스 드론 `token_10000_silent_healrb`·저주 인형 `token_10006_vodfox_doll`·늑대 `token_10028_vigil_wolf`·물 분신 `token_10030_mlyss_wtrman`·체리 3호·지휘 센터 `token_10066_closur_ourbase`는 두 필드가 비어 있어 배치·쓰러짐에 공용 이펙트를 안 그린다. `char_modes.py token_auras`가 `start: ''`·`dead: ''`를 쓰고, `ownsDeath`가 참이라 2D 사망 연기도 안 그린다. 같은 함수가 시즌 파일의 소환물도 읽는다(`owners`의 기물 ID는 오퍼레이터 ID로 바꿈).

## 선발 만트라 키트 순간 이펙트 (2026-11-07)

공식 클라에서 확인: 스킬·캐릭터 프리팹의 투사체 행동, 투사체 필드. 선발 만트라 `char_4204_mantra`.

- **S1·S2 타격**: 투사체 행동 `IfElse` `IsTargetInEPBreakRecovery`. 대상이 공명붕괴 중이면 `mantra_bounce_hit_01`(+ 원소 피해), 아니면 스킬 자기 것 `mantra_skill_01_hit_01`·`mantra_skill_02_hit_01`. 전에는 S1은 안 그렸고, S2는 이름 규칙 `_hit`이 대상 상태와 상관없이 그렸다. 시뮬의 `riders`가 같은 조건으로 `mantra:s1`·`s1el`·`s2`·`s2el`을 보내고, 이름 규칙은 `KIT_OWNED`로 막는다(`attackHit`이 묶인 타격이 없는 모드에서 `play`의 `skillHit`으로 넘어가는 길).
- **`mantra_skill_03_buff_01`**: `mantra_skill_03_buff_02`의 오른쪽 짝(`_rightEffect`, 추출 `right`)이다. 오른쪽을 볼 때 이 프리팹으로 바뀌는 것이 정상이다.
- **튕김 탄**: S2 `projectile_chr_mantra_s2`는 첫 타격 뒤 `_overwritedMainEffectAfterFirstHit` `mantra_bounce_trail_01`, S3 넘친 마비 `projectile_chr_mantra_s3_2`는 `_mainEffect`가 같은 프리팹이고 `_effectsWhenHit` `mantra_bounce_hit_01`. 튕김마다 `kitHit` `mantra:s2jump`·`s3jump`(`from`·`target`·`speed`). 날아가는 속도는 사건에 실린 시뮬의 튕김 속도라 착탄과 맞는다. 그 값은 공식 클라에서 확인했다(2026-12-04): 튕김 탄의 `BouncedAdvancedMovement`는 첫 도착 뒤의 구간을 `_speedAfterFirstReach`로 난다(`ChangeTraceTarget`이 첫 도착 표시를 켜고, 다음 대상으로 다시 시작할 때 `OnInit`이 속도를 그 값으로 바꿈). S2 `projectile_chr_mantra_s2` 3.2(첫 구간 `_speed` 10은 본탄), S3 넘친 마비 `projectile_chr_mantra_s3_2` 4(첫 구간 `_speed` 30은 `_useTargetAsStartPoint`로 보유자에서 시작해 보유자를 겨눠 바로 닿음). 전에는 둘 다 PRTS 비고 「速度3.2」를 따른 3.2였고, 그림은 그 값을 따로 적어 두었다. 재발 방지: `test/content/op_mantra.test.js`(S2·S3 튕김 착탄 간격과 사건의 `speed`), `test/render/kit-event-fx.test.js`(그림이 사건의 `speed`로 낢).
- **S3 넘친 마비**: 보유자에게 `mantra_bounce_hit_01`(`mantraArc`), 대체 그림 없음.
- **재능 2**: 관문 칸 표식 `mantra_mark_01`(`TileListener._effectSettings`, `castedTimeThreshold` 1)을 한 번(`mantraGate`). 마비 부여 `mantra_t_2[make_palsy]`는 자기 이펙트가 없어 `mantraGrant`는 아무것도 안 그린다(마비는 상태 경로).

## W·클로저·브리지드·크리스틴·체르니·리프레사 키트 순간 이펙트 (2026-11-06)

공식 클라에서 확인: 버프 템플릿의 노드·대상과 투사체·능력 프리팹의 필드.

- **스킬 공격의 대상 줄이 키트 순간과 겹치던 것**: 스킬이 켜질 때와 `castHit`에 그 순간의 피해를 대상 줄(`skills[i].target`)로 받는데, W S1 유탄의 `cqbw_skill_01_hit`과 S3 폭탄의 `cqbw_skill_03_buff`·`_02`·`_03`·`_hit`이 그 줄에 있어 다른 탄의 피해에 다시 나왔다. 공식은 유탄이 추적 대상에게 한 번(`_onlyPlayHitEffectOnTraceTarget`), 폭탄은 붙은 대상에만이다. 키트 순간이 트는 프리팹(`KIT_OWNED`)은 대상 줄에서 뺀다(`skillTargets`). 이펙트 골든에서 움직인 것은 W의 다섯 줄뿐이다.
- **W 재능 1**: 매복 버프를 클라 키 `cqbw_t_1[evade]`로 지어, 상태 경로가 `overrideEffectKey` `cqbw_buff_01_start`를 철수까지 쥔다(수명 `INFINITY`).
- **브리지드 S2**: `brigid_s2[cut]`의 틱마다 `hit_cnt`가 1 → 2 → 3 → 1로 돌고, 그 값이 `brigid_skill_02_hit_02`·`_02_02`·`_02_03`을 고른다. 적 위에 틀어진다(`kitHit` `brigid:cut`의 `n`).
- **체르니 재능 1**: `pianst_t_1`의 `CreateEffect`는 대상이 `MODIFIER_SOURCE`, 곧 공격한 적이다(`pianst:echo`).
- **체르니 S2 중첩**: `pianst_s_2_buff_2`가 중첩 1·`pianst_s_2_fxbound_1`(3)·`_2`(7)일 때 버프 `pianst_s_2_stkFx_1`·`_2`·`_3`(`overrideEffectKey` `pianst_skill_02_buff_02_01`·`_02`·`_03`, 수명 `INFINITY`, 파생 버프)을 하나씩 더한다. 앞 단계를 지우는 노드가 없어 셋이 함께 남고, 스킬 끝에 사라진다. 상태 경로로 그린다.
- **체르니 S2 최종 공격**: `FinalAttack`은 `interval`(18.6)초에 시전된다. `_castEffects` `pianst_skill_02_end`(시전 동안, 클립 `Skill_2_End` 길이)·`_end_range`가 그때, `_hitEffects` `pianst_skill_02_end_hit`이 `_preDelay` 0.5초 뒤 맞은 적마다 나온다. `modes.json`은 이 능력을 스킬 시전으로 읽어 시작에 틀고 있었으므로 `KIT_OWNED`로 끄고 키트 사건(`pianst:final`·`pianst:finalHit`)으로 튼다. 행동 불가면 사건도 없다. 그 피해가 직전 평타의 타격 이펙트를 다시 그리지 않도록 키트가 `castHit`을 먼저 보낸다.
- **리프레사 S2**: 세 발 `projectile_chr_liesel_s2_1`·`_2`·`_3`의 `_effectsWhenReached` `liesel_skill_02_hit_01`이 착탄 자리에 나온다(`aoe` `liesel`). 대체 원을 대신한다.
- **클로저 S3**: `Modes/S3/Body/Attack`의 `CachedBuffToCastTargetsBehaviour`가 시전 대상에게 `closur_s_3[eff_airplane]`(템플릿 `closur_s_3[eff]`, 0.2초)을 건다. 그 템플릿은 표식 `closur_s_3[eff_airplane_mark]`가 없을 때만 `closur_skill_03_airplane_01`을 적 위에 만들고, 표식(1초)은 맞을 때마다 늘린다. 그래서 같은 적을 1초 안쪽 간격으로 계속 때리면 첫 대의 비행기만 나온다(`closur:plane`).
- **크리스틴 재능 1**: `AuraAbility`의 `_effects` `christ_buff_01`을 붙을 때 주인에게 만든다. 배치된 동안 그녀 위에 쥔다(`christ:aura`). `_createEffectOnDummy`가 켜져 있어 공식은 정비 위치의 더미에도 만들지만, 이펙트 층은 정비 위치를 그리지 않아 안 나온다.
- **무스**: S2 `common_ignite_attack`을 공용 번들에서 뽑아 그녀 묶음에 넣었다(아레나에서 스킬 시작에 나옴). S1 `frncat_s_1`의 `common_next_atk_buff`는 그 공격이 도는 동안 그녀에게 난다(2026-11-06, 공식 클라에서 확인): `NextAttackOrCombatSkill.OnBeforeAttack`이 공격을 시작할 때 스킬 능력을 붙이고(그 패시브 버프가 이 이펙트), `NextAtkAdditionSkill.CancelAfterAttack`이 끝나는 이유를 가리지 않고 뗀다. 시뮬의 공격력 버프는 타격부터라 그대로 두고, 휘두름부터 끝까지 표시용 버프 `skill:frncat:nextAtk`를 둔다(대상을 잃어 스킬이 취소될 때도 꺼짐). 아레나 2배속에서 스킬 공격마다 한 번씩 나오는 것을 확인(그림 대조는 공식과 안 함).
- 확인: `test/render/pick-moment-fx.test.js`, `test/content/op_brigid.test.js`, `test/content/op_pianst.test.js`, 아레나 2배속 사건·프리팹 순서(W S1·S3·재능, 클로저 S3 오른쪽·아래, 브리지드 S2, 크리스틴, 체르니 S2, 리프레사 S2, 무스 S2). 공식 화면과는 안 나란히 봄. [화면 미확인]

## 위셔델 키트 사건의 그림 (2026-11-07, 공식 클라에서 확인)

`kitofficial.js`·`fxgame.js`, 시험 `test/render/kit-event-fx.test.js`.

- S2 과부하 추가 3발(`bombardShell`): 모드 `S2_Overload`의 `MultiRangedAttack`(`_additionalTimes` 3)이 쏘는 것은 본탄과 같은 `projectile_chr_wisdel_s2`다. `_mainEffect`가 없고 `_immediatelyReach`라 날아가는 것이 없다. 르무엔 S3 포탄 대체 그림을 끄고, 타격은 그 순간 `dmg`의 `wisdel_skill_02_hit_02`·`_hit`에 맡긴다. `_hit`이 일제 사격 일부에서 빠지는 것은 공식의 같은 자리 3개 상한이다(「이펙트 개수 상한」).
- 혼령의 그림자 공격(`burst`): `sktok_wisdel_wward`의 `_castEffects` `token_wisdel_attack_01_start`, 투사체 `projectile_chr_wisdel_token`(`_speed` 15)의 `token_wisdel_attack_01_line`, `_effectsWhenHit` `token_wisdel_attack_01_hit`. 프리팹은 `btl_pfb_fx_token_2`에 있어 뽑혀 있지 않았고, 소환물 이름에는 자기 번들이 없어 사건에 `src`(그녀)를 넣어 찾는다. 등장(`summon`)도 `src`로 절차 대체를 끈다. 함께 빠져 있던 `token_wisdel_buff_01`(`btl_pfb_fx_token_3`, `token_wisdel_passive[to_host]`)도 뽑았다.
- [추정·화면: 시뮬은 그림자의 타격을 한 순간에 처리해, 공식처럼 시전 뒤 공격 프레임을 기다리지 않고 시전·선·타격이 그 순간부터 나온다. 선의 `_throwEffect`·`_extendLenth` 15는 공식 화면과 대조하지 않았다]

## 키치세이(새 시즌) S2의 상태 이펙트 (2026-11-07, 공식 클라에서 확인)

`kichi_skchr_02[debuff]`의 둘째 상태 `skchr_kichi_02[unmovable]`이 `overrideEffectKey` `kichi_skill_02_buff_02`를 대상에게 건다(`fxstatus.js SOURCE_FX.bind`). 이름 규칙이 같은 프리팹을 시전 때 그녀에게도 틀어 `KIT_OWNED`에 넣었다. 셋째 상태 기절은 그 칸이 `overrideEffectKey`가 아니라 `overrideKey`라 공용 `buff_stun` 그대로다. 아레나 2배속에서 정지 → 속박 → 기절 순서를 기록으로 확인, 그림은 공식과 대조 안 함.

## 채널 공격의 이펙트 (2026-11-07, 공식 클라에서 확인)

- 호시구마(오퍼레이터) S3 스킬 능력 옆의 `ChannelingEffectEmitter`: `_playOnEvent` ON_SPELL_ON + `get_firstAttack`일 때 `_effect` `hsguma_skill_03_start`를 주인에게 만들어 들고, `_stopOnEvent` ON_CAST_END·`_stopOnAttackFinished`에 멈춘다. 멈춘 뒤 유지는 능력의 `_escapeTime`만큼인데 이 능력은 0이라 바로 끝난다(`FinishMe`, 프리팹의 `finish` 0.5초). `_hitEffect` `hsguma_skill_03_hit`는 타격마다 대상에게, 주인 방향으로 난다(이름 규칙이 이미 틂).
- 전에는 `_start` 이름 규칙이 스킬 시작에 한 번 틀어 2.5초 뒤 꺼졌고 나머지 22초는 안 보였다.
- 구현: `char_modes.py`가 `skills[i].channel`로 뽑고(지금 풀에서 호시구마 하나, 이프리트·`huang`은 이 모드 풀에 없음), `fxmap.js activationEffects`가 시작 이펙트에서 빼고, `fxgame.js channelFx`가 사건 `skill`의 5번째 칸(첫 타격까지의 시간)만큼 기다렸다가 버프처럼 들어 스킬 끝에 함께 끝낸다. 대상이 없어도 난다(`_allowNoTarget`). 공격 사건을 기다리지 않는 이유다.
- 아레나 2배속 확인: 시전 뒤 약 0.4초에 시작, 전투 13초 지점에도 보임, 타격 25회. 공식 화면과는 대조하지 않음 [화면 미확인].

## 페넌스 장벽 고리와 막기 (2026-11-07, 공식 클라에서 확인)

- 재능 1 `judge_t_1`의 버프가 `overrideEffectKey` `judge_shield_all_01`을 수명 무한으로 든다. 그 프리팹의 `SetAnimatorIntByBuffStackCnt`(`_buffKey` `judge_t_1[effect][stack]`, `_paramName` `level`, `_checkInterval` 0.3초)가 스택 수를 Animator 정수에 넣고(버프가 없거나 끝나면 0), 상태 셋이 0 없음·1 작은 고리·2 큰 고리를 보인다. 이 동작을 쓰는 프리팹은 이것 하나다.
- 구현: 키트가 세는 스택을 사건 `judge:barrier`의 `level`로 보내고 `fxgame.js judgeShield`가 고리를 들고 0.3초마다 `level`을 넣는다. 전에는 고리를 아무도 안 틀었다. 위 절의 「전부터」는 틀린 말이었다.
- 막기: `judge_t_1` `ON_TAKE_DAMAGE`의 `BlockDamage`(`_useDynamicVar`)가 `_specifyBlockEffect` `judge_shield_hit_01`을 튼다. 방벽에 `blockFx`를 달아 사건 `parry`로 받고 `BLOCK_FX`에서 고른다. 다 막은 타격에만 난다(「자재」 방벽과 같은 길).
- 아레나 2배속 확인(아군 부상 켬): `hit` 2회 뒤 깨짐, 깨진 뒤 고리 없음, 안 맞으면 고리 유지. 큰 고리(단계 2)와 공식 화면은 보지 않음 [화면 미확인].

## 스테인리스 소환물·탈룰라 반격·슈 칸 이펙트 (2026-11-07, 공식 클라에서 확인)

- **슈 재능 1**: 능력 `DoFarm`(`AttachListenerToTileAbility`)의 `_effectSettings`가 `shu_talent_buff_01`을 잡는다. 칸이 처음 뿌려질 때 `_HoldCastedEffectOnTile`이 칸마다 하나 만들고, 능력이 떨어질 때(`_ClearEffects`, 퇴장) 지운다. 키트가 새 칸을 사건 `healField`의 `tiles`로 보내고 칸마다 `slot`으로 든다. 같은 칸을 다시 뿌릴 때 클라가 만든 효과를 새로 만드는지는 그림이 같아 옮기지 않았다(반복 이펙트). 일반 초록 장판은 사라졌다.
- **탈룰라 S2 반격**: `skchr_oxi_2` `_inputTargetEffects`(ON_SPELL_ON) `oxi_skill_02_hit_01`을 반격의 중심 대상에게 한 번. 전에는 `skillTargets`가 그 순간 피해를 받은 대상 쪽으로 틀었고 일반 폭발 그림도 겹쳤다. 사건 `blast`에 `tgt`를 더하고 프리팹은 `KIT_OWNED`에 넣었다.
- **스테인리스 소환물 '글룸핀서호 - 프로토타입'**: 스킬 `sktok_ironmn_pile3`의 `_castEffects`(`_directionType` 3)를 시전에 소환물에게(`_up`·`_down`·방향 없는 것), 투사체 `projectile_chr_ironmn_pile3`의 탄 `token_ironmn_pile3_skill_03_trail`이 대상으로, 도착에 `_hit`을 그 자리에. 시뮬 탄은 `visual: 'none'`으로 두고 사건 `kitHit` `ironmn:crab`과 도착의 `aoe`로 그린다. 전에는 절차 그림 `bomb`이었다. 표시 탄 속도는 시뮬 `CRAB_SPEED`와 같다(시험이 맞춘다).
- 아레나 2배속 확인: 슈 십자 5칸, 탈룰라 S2 타격 1회(아군 부상 켬), 스테인리스 시전·탄·폭발. 스테인리스의 위·아래 방향과 공식 화면은 보지 않음 [화면 미확인].

## 뮤엘시스 유동체의 분열·체력 채움·당김 (2026-11-07, 공식 클라에서 확인)

- **분열**: 원거리 유동체가 갈라질 때(재능 2 `Talents/2`의 `SpawnTokenCommon`, S3 `sktok_mlyss_wtrman_3/SpawnTokenS3`) 새 분신에 버프 `mlyss_wtrman_summon[trigger]`(수명 무한, `overrideEffectKey` `token_10030_mlyss_wtrman_split_start_01`)를 준다. 분신이 서 있는 동안 든다(프리팹은 2.45초짜리 한 번). 같은 순간 유동체의 `EmitProjectile`·`EmitProjectileS3`가 `projectile_chr_mlyss_wtrman`(`_mainEffect` `token_10030_mlyss_wtrman_split_trail_01`, `_speed` 4)을 그 칸으로 쏜다. `_raiseHeight` 0.8은 `_noRaiseHeightThreshold` 1.3칸 너머에서만 들어, 옆 칸으로는 곧게 난다.
- **체력 채움**: S3가 다섯 칸에 이미 선 유동체·분신에게 `_buffsToExistToken` `mlyss_wtrman_[summon_refresh]`를 주고, 그 템플릿이 `ON_BUFF_START`에 `token_10030_mlyss_wtrman_refresh_01`을 한 번 만든다. 시전하는 유동체는 제 칸이 `x-5`에 들어 늘 그중 하나다. 그 유동체에는 `SpawnTokenS3`의 `_castEffects` `_split_start_01`도 난다. 재능 쪽 `SpawnTokenCommon`에는 시전 이펙트가 없다.
- **당김**: S3 동안 근거리 유동체가 당길 때마다 `mlyss_s_3[token_melee_trigger]`(`ON_BUFF_TRIGGER`)가 `token_10030_mlyss_wtrman_c2_skill_03_range_01`을 그 유동체에 한 번 만든다.
- 구현: 키트 사건 `split`(`id` 분신, `src` 유동체)·새 사건 `refresh`(`id` 채운 것, `src` 시전한 유동체)·`pulse`(`id` 유동체)에 `by` 그녀를 실어 `kitofficial.js`가 그녀 묶음 규칙으로 고른다(`OPERATOR_FIELD`). 전에는 셋 다 소환물 사건이라 일반 그림만 났다. 네 프리팹은 공유 팩 `pkgrps/btl_pfb_fx_token_0.ab`에서 `mlyss_token`으로 뽑았다.

- 확인: 실제 대전 경로로 만든 골든 판(뮤엘시스 S3, 원거리로 베낀 유동체)을 렌더 데모에서 2배속으로 재생해 봄. 재능 분열에 분신 이펙트·탄, S3에 시전한 유동체의 체력 채움·시전 이펙트, 이미 선 분신의 체력 채움, 새 분신의 이펙트·탄이 났다. 근거리 유동체의 당김은 이펙트 골든의 사건 재생으로만 봄. 공식 화면은 보지 않음 [화면 미확인].

## 뮤엘시스 유동체의 쓰러짐·모습 바뀜 (2026-11-16, 공식 클라에서 확인)

- **무엇**: 유동체 이펙트 이름의 `c0`~`c3`는 모드의 모습이다 — `c0` Recharge(물웅덩이), `c1` Default(복사 전), `c2` Melee·Melee_S3, `c3` Range·Range_S2.
  모드 Recharge의 `mlyss_wtrman_t_1[trigger]`(`overrideEffectKey` `token_10030_mlyss_wtrman_c0`)가 그 모드인 동안 웅덩이를 든다.
  - **쓰러짐**: 살아 있는 모드마다 `Talents/1`의 `mlyss_wtrman_t_1[listener]`가 `ON_BEFORE_TRY_SET_HP_ZERO`에 블랙보드 `effect`(Default `_c1_to_c0`, Melee·Melee_S3
    `_c2_to_c0`, Range·Range_S2 `_c3_to_c0`)를 그 자리에 한 번 만들고 Recharge로 간다. 그 뒤 웅덩이가 다시 설 때까지(재능 `interval` + 전환 시전 `_preDelay` 1초 —
    시뮬 규칙은 rules/sim.md 「뮤엘시스 유동체의 쓰러짐」).
  - **다시 섬**: `[trigger]`의 `ON_BUFF_TRIGGER`가 전환 시전과 함께 `_c0_to_c2`(`mlyss_wtrman_melee[mark]`)·`_c0_to_c3`(`range[mark]`)·`_c0_to_c1`(복사 전)을 만든다.
  - **배치**: 유동체도 Recharge에서 태어나고 `mlyss_wtrman_born_trigger`가 `ON_BUFF_START`에(분열 복제가 아니면) 곧바로 `mlyss_wtrman_switch`와 `_c0_to_c1`을 낸다 —
    웅덩이는 그 시전의 1초 동안.
  - **분열 복제**: `range[mark]`를 받고 Recharge에서 태어나, `born_trigger`의 `triggerInterval` 0.2초 뒤 `mlyss_wtrman_switch_range`와 `_c0_to_c3`(웅덩이는
    0.2 + 1초), 갈 때 `mlyss_wtrman_summon[override]`의 `ON_BUFF_FINISH`가 `_c3_to_c0`을 그 자리에.
- 구현: 키트 사건 `manifoldDown`(`id` 유동체, `by` 그녀, `mode` 쓰러진 모드, `t` 다시 설 때까지)·`manifoldUp`(`mode`, 배치면 `born` 1)을 `kitofficial.js`가
  그린다 — 쓰러짐·다시 섬은 유닛이 쓰러져 있으므로 그 칸(`point`)에, 배치는 유닛 위에. 분열은 `split` 계획에 웅덩이·`_c0_to_c3`(`after` 0.2)·끝 `_c3_to_c0`을 더함.
  전에는 시뮬이 쓰러진 유동체를 지웠다가 새로 소환해 이 일곱 프리팹이 안 났다(`fx-unplayed-local-list.js` 넷, `fx-bindings.test.js` UNPLAYED 일곱 줄을 지움).
  Spine 몸(웅덩이 `Idle_2`, 다시 서는 `Start`·`A_Start`·`B_Start`)은 같은 사건의 `form`으로 그린다(2026-12-08) — rules/render.md 뮤엘시스 유동체 줄.
- 확인: `test/render/kit-event-fx.test.js`(계획), `test/content/tokens_summons.test.js` 「a fallen 流形 …」(사건의 `by`·`mode`·`t`). 공식 화면과는 대조하지 않음 [화면 미확인].

## 소환물의 공격 이펙트 (2026-11-07, 공식 클라에서 확인)

- **무엇**: 소환물도 오퍼레이터처럼 토큰 프리팹(`pkgrps/btl_pfb_tokens_*.ab`)의 `_modes`에 공격 능력과 이펙트 방출기를 둔다. 전에는 `modes.json`의 소환물 줄에 배치·사망·오라만 있어 렌더가 소환물 공격을 통째로 건너뛰었다(`bundleOf`가 소환물 id로 묶음을 못 찾음). 이제 `char_modes.py token_modes`가 그 소환물 부분만 `modes_of`로 읽어 줄에 `modes`·`cast`·`castOpt`·`hit`·`trail`·`dirs`·`combatSplit` 등을 넣고, 그 소환물 스킬 프리팹(`sktok_*`)의 효과를 주인 스킬 번호대로 `skills`에 넣는다. 공격 이펙트를 가진 소환물만이다: 파죰카의 '타자기'(`token_10026_bgsnow_subbow`), 위디의 공학용 저수포(`token_10009_weedy_cannon`), 시의 '작은 즈자이'(`token_10015_dusk_drgn`), 카제마루의 종이 인형(`token_10022_kazema_shadow`), 스와이어 디 엘리건트 위트의 샴페인 폭탄(`token_10031_swire2_gdtrap`), 비나 빅토리아의 황금의 맹세(`token_10040_siege2_vlion`), 미틈의 체리 3호(`token_10037_mitm_trshrb`), 뮤엘시스의 유동체, 비질의 늑대 무리. 스카디의 시본·저주인형 같은 나머지의 스킬 효과는 오라(`token_auras`)나 키트 사건이 이미 그린다.
- **묶음**: 렌더(`fxgame.js summonBundle`)는 줄의 이름을 가진 묶음을 주인의 `<코드>_token`, 그다음 주인 묶음 순으로 고른다(종이 인형은 `kazema`). 그런 묶음은 바인딩이 부른 이름만 튼다: 이름 규칙(`play`의 `effectsFor`, `activationEffects`)을 열면 주인 이펙트가 소환물에 난다(비질의 공격 시작이 늑대 무리에, '타자기' S3에 클라가 부르지 않는 `token_bgsnow_subbow_skill_03_buff_01`). 늑대 무리의 공격은 여전히 손으로 그린 무리(`packAtk`)다.
- **처음 모드 `base`**: 0번 모드가 `Default`가 아닌 소환물(체리 3호 `Reborn`, 유동체·늑대 무리 `Recharge`)은 템플릿이 나중에 바꿔 넣으므로, 스킬 밖의 공격은 `Default`로 잰다(`fxmap.js attackMode`).
- **아래 방향 모드 `downMode`**: '타자기'는 아래로 배치되면 `bgsnow_subbow_direction`(`ON_BUFF_START`, `CheckCharacterDefaultDirection` DOWN → `SwitchMode` 1)으로 `Default[D]`에, S3 동안 `bgsnow_subbow_s3[switch]`로 `S3[D]`(아니면 `S3`), 끝날 때 1 / 0으로 간다. `char_modes.py down_switches`가 그 IfElse를 읽어 모드마다 아래 모드를 적고, 렌더는 뷰의 배치 방향(`v.dir`)이 DOWN이면 그것을 쓴다. `[D]` 모드의 방출기는 `_directionType` 0(NONE, 늘 0번 칸)이라 `_down` 사본이 나고, 1·3번 칸의 `token_10026_bgsnow_subbow_attack_start_01`은 어느 묶음에도 없는 이름이다: `token_modes`가 그 모드의 시전 목록을 0번 칸 이름으로 적는다(그 모드의 묶음인지는 `castOpt`의 이름으로 가른다). 오퍼레이터의 NONE 묶음은 0번 칸이 이미 남긴 이름과 같아 안 바뀐다.
- **스킬 모드**: 소환물 스킬 프리팹의 `switch_mode` 모드는 이름이 `S…`가 아니어도 그 스킬의 모드다(샴페인 폭탄 `sktok_swire2_gdtrap` → 1 `M2`, 그 모드의 `token_gdtrap_passive[eff]` 버프 `token_swire2_buff_01_start`는 스킬 동안 돈다). 스킬이 아닌 모드의 상시 이펙트(`attach`)는 줄에 넣지 않는다(오라 쪽).
- **유동체의 모드**: 키트 사건 `copy`의 `mode`(Melee / Range, `mlyss_wtrman_switch_melee` / `_range`)를 렌더가 소환물에 적고, 그녀 S2·S3 동안은 `Range_S2`·`Melee_S3`(`mlyss_wtrman_switch_*`: 그녀가 `mlyss_s_2[buff]`·`mlyss_s_3[buff]`를 가지면 `SwitchMode` 4 / 5)로 고른다 — 소리 쪽 `audio.js tokenModeName`과 같은 규칙(`fxgame.js tmodeOf`). 유동체 자체 프리팹 28개를 `mlyss_token`으로 뽑았다(상시 `_buff_01`도 이제 난다).
- **유동체 Melee의 휘두름 둘**(2026-12-08, 공식 클라에서 확인): `Melee`·`Melee_S3` 모드의 공격 능력 둘은 게임오브젝트 이름이 모두 `Body/wtrman_melee_Attack`이고, 모드의 `UnitMode._combat`이 가리키는 쪽(클립 `Combat`, 시전 `c2_combat_start_01`·타격 `c1c2c3_combat_hit_01`)은 저지한 적에게, `_attack`이 가리키는 쪽(클립 `Attack`, 시전 `c2_attack_start_01`·타격 `c2c3_attack_hit_01`)은 그 밖의 적에게 휘두른다(`UnitMode._InitAbilities`). 전에는 `char_modes.py modes_of`가 `combatSplit`을 경로(`/Body/Combat/`·`/Body/Attack/`)로만 갈라 이 두 모드를 못 갈랐고, 모드 목록에 둘이 같이 들어가 휘두를 때마다 시전 둘·타격 둘이 함께 났다. 이제 두 포인터가 가리키는 컴포넌트의 게임오브젝트(`m_GameObject.m_PathID`)로 먼저 가르고, 경로 규칙은 그 밖에만 쓴다 — 전체 다시 뽑기에서 바뀐 것은 유동체의 모드 2·5뿐. 렌더는 시뮬 'swing' 7번째 칸(저지한 적)으로 고른다(`fxmap.js combatEffects`). [화면 미확인] 재발 방지: `test/render/summon-attack-fx.test.js` 「char_modes.py token_modes: the summons' rows」(뽑은 `modes.json`의 모드 2·5 `combatSplit`).
- **유동체의 스킬 버프**(2026-12-08, 공식 클라에서 확인): 뮤엘시스 스킬 N(S1·S2·S3)의 `mlyss_s_N[buff]`가 `ON_BUFF_START`에 모든 유동체에
  `mlyss_wtrman_s_N[effect_trigger]`를 주고, 그것이 유동체의 모드로 `mlyss_wtrman_s_N[effect]`(INFINITY)를 만든다 — Default `c1_skill_buff_01`(셋 공통),
  Melee·Melee_S3 `c2_skill_0N_buff_01`, Range·Range_S2 `c3_skill_0N_buff_01`, Recharge 없음(`CheckUnitCurrentMode`, c2는 `Any(…2…,…5…)`).
  모드가 바뀔 때마다 `mlyss_wtrman_t_1[listener]` `ON_BUFF_START`가 그녀 버프를 다시 트리거해 새 모드 것으로 바뀌고, 스킬이 끝나면
  `FinishTokenBuffsById`로 지워지며, 쓰러지면 `_retainedBuffsWhenDead`에 없어 사라진다. S3 분열 복제(`mlyss_wtrman_s3[summon_mark]`)는
  `mlyss_s_3[buff_refresh]`의 `ON_BUFF_TRIGGER`가 같은 버프를 조건 없이 `c2_skill_03_buff_01`로 준다(원거리 복제인데 c2 — 템플릿 그대로).
  재능 분열 복제는 `mlyss_s_N[buff]` 갈래라 모드대로 c3다. [추정·엔진: 복제는 `mlyss_wtrman_summon[override]`가 listener와 같은
  `overrideKey`로 우선하는데, 그때도 listener의 `ON_BUFF_START`가 도는지는 엔진이 정함; summon_mark 갈래가 복제에만 뜻이 있어 돈다고 봄]
  - 구현: 시뮬 버프 `mlyss:s3`는 상태로 안 보내므로(보내면 전투 golden 사건 수가 움직임) 렌더가 고른다 — `fxstatus.js SUMMON_FX`(키를 인용,
    모드를 `when`의 `mode`로) + `fxgame.js summonFx`(주인 `_fxTowner`의 스킬이 돌고, `manifoldUp`·`split` 뒤 Recharge 시간
    `MANIFOLD_SWITCH`(분열은 `MANIFOLD_BORN_TRIGGER`를 더해)이 지났을 때 모드 번호, 키트 'split'의 `s3` 1이면 S3 복제) →
    `syncStatusFx`가 넘김. 막혀 있던 둘을 같이 고침: `fx/conds.js judge`가 `Any(…)`를 판정(`judgeable`이 바인딩 시험의 'cond' 판정),
    `tools/build-fx-plays.mjs rowsFor`가 옮겨 온 버프 키로 다른 생성자의 행(`by`가 인용한 키 쪽에 없음)을 끌어오지 않음 — 전에는
    `mlyss_wtrman_s_3[effect_trigger]`에 buff_refresh의 c2가 늘 들었다. 그 수정으로 같은 버프를 여럿이 만드는 다른 키도 제 생성자
    것만 남음: `closur_s_1[block]`이 `halo_s_1`의 `halo_skill_01_buff`까지 들던 것이 빠짐(그 키는 키트가 상태로 그림), `angel2_s_2[…]`·
    `blower_s_character[…]`·`humus_s_2[peak_N]`·`ascln_*`·`nymph_t_1[listener]`·`chen3_t2[timer]`·`mudrok_t_1[…]`·`swire2_tr`는
    행만 갈림(손 표가 이름으로 그리거나 같은 프리팹이 남아 그림은 그대로).
  - 확인: `test/render/summon-attack-fx.test.js`(summonFx의 상태, plays.json의 모드별 프리팹), 이펙트 골든(뮤엘시스 판 다섯에 상태 둘씩 더해짐).
    공식 화면과는 대조하지 않음 [화면 미확인].
- **새로 뽑은 프리팹**: 공유 팩에서 `dusk_token`(`btl_pfb_fx_token_0.ab`, 공격 시작·타격·오라 둘), `swire2_token`·`siege2_token`(`btl_pfb_fx_token_2.ab`, 공격·버프). '작은 즈자이'·황금의 맹세의 오라(`aura`)는 줄에 있었으나 파일이 없어 안 났다.
- **공격 없는 소환물의 스킬 이펙트**(2026-11-11, 공식 클라에서 확인): 줄에 `skills`가 없는(공격 이펙트가 없는) 소환물 셋의 스킬 프리팹은 모두 소환물 자신의
  스킬 능력이 시전 시작(ON_CAST_START)에 `_castEffects`로 한 번 트는 것이다. `token_modes` 조건은 넓히지 않았다(오라·키트 사건이 그리는 소환물에 공격 경로를 열면
  주인 이펙트가 그 소환물에 난다 — 위 「묶음」).
  - 비즈왁스 S2 모래의 비석(`token_10011_beewax_oblisk`) `sktok_beewax`: 놓일 때의 기절 폭발(키트의 `obelisk`)이 그 스킬이고, 그 `token_beewax_skill_02_range`를
    비석 위에 한 번(`kitofficial.js obelisk`, 묶음 `beewax_token` — 이번에 범위·오라 `token_beewax_skill_02_buff`를 같이 뽑음, 오라는 줄에 있었으나 파일이 없어 안
    났다). 키트 사건이 주인을 `src`로 싣는다. 대체 기둥은 안 그린다.
  - 왕 S1 바둑알 `sktok_wang_1`(`Explode`): 그 `token_wang_skill_01_hit`은 이미 `fxgame.js stoneBlastFx` S1이 그 칸에 튼다. 이펙트 골든에 없는 것은 골든 판에서 적이
    S1 바둑알을 밟지 않아서다.
  - 로즈몬티스 S3 전술 장비(`token_10012_rosmon_shield`) `sktok_rosmon`: 이 모드의 로즈몬티스는 두 시즌 모두 S2로 고정된 기물이라 전술 장비가 나오지 않는다 —
    잇지 않음.
- **비이의 공격 능력 묶음**(2026-11-11, 공식 클라에서 확인): 기본·S1·S2 모드의 공격은 능력 묶음(`_abilityConfigs`)으로, `AttackWithMergeBall`(선택자가
  `veen_charge_ball_merged` — 특성 `ChargeableGroup`이 에너지 `merge_cnt`개가 합쳐질 때 거는 버프, 재능 1도 같은 버프를 봄 — 를 요구; 탄 `projectile_chr_veen_merged_base`·
  `_s2_merged_base`, 타격 `veen_attack_rank_02_hit_01`)과 그 밖의 `AttackBase`(탄 `_base`·`_s2_base`, 타격 `veen_attack_rank_01_hit_01`)다. 전에는 모드 타격이
  추출기가 먼저 만난 자식 것(S2는 늘 `rank_02`, 기본·S1은 늘 `rank_01`)이었다. → `char_modes.py`가 묶음 자식 중 선택자가 자기 버프를 요구하는 것을 이름(`First…`)이
  아니라 선택자로 `talentAtk`에 적고(전체 다시 뽑기에서 바뀐 것: 그녀, 그리고 제시카 더 리버레이티드 S3의 `ExtraBomb` — 그 시전 `jesca2_skill_03_start_02`가
  S3 평타마다 덤으로 나던 것이 빠짐, 폭탄 때는 전처럼 `kitofficial.js bombardShell`이 튼다), 키트가 转置能量을 가진 공격의 'atk'에 신호 `AttackWithMergeBall`을
  싣는다(S3는 한 능력이라 신호 없음). 확인: `test/render/veen-merge-fx.test.js`(키트 신호를 빼면 실패). 전투 golden은 그대로(사건은 종류별 개수만). [화면 미확인]
- 확인: 건식 층 시험 `test/render/summon-attack-fx.test.js`(방향·아래 모드·S2 시전·S3·유동체 모드·이름 규칙 막기), 이펙트 골든. 실제 대전 경로로 돌린 골든 판을 렌더 데모에서 2배속으로 재생해 '타자기'(공격·탄·타격, S3 시전·탄·타격), 공학용 저수포(시전·포탄·타격), 유동체(복사 뒤 `Range`의 시전·타격), '작은 즈자이'·황금의 맹세(공격·오라)가 나는 것을 봄. 아래 배치·S2·샴페인 폭탄은 데모 판에 없어 시험으로만. 공식 화면과는 대조하지 않음 [화면 미확인].

## 테리토리야 국가의 칸과 가장자리 선 (2026-11-10, 공식 클라에서 확인)

선발 테리토리야(`char_4246_dminon`). 프리팹 `Others/Direction/CommonAbilities/Kingdom`, 투사체 `projectile_chr_dminon_dead`·`_withdraw`, 버프 템플릿 `dminon_t_1[dmg]`·`dminon_s_3[spread]`.

- **국가 칸**: `Kingdom`의 `TileEffectFollowRangeBehaviour`가 그의 공격 범위(자기 것만: `SharedCharacterRangeBehaviour._onlyIncludeSelf`) 칸마다 `_tileEffectKey` `dminon_talent_range_01`을 깐다. 범위가 바뀌면(S2·S3, 확산 칸) 남는 칸은 그대로 두고 빠지는 칸은 바로 거둔다(`_recycleImmediatelyExceptDying`). 키트가 범위 칸이 바뀔 때마다 사건 `field`(`cells`·`gone`)를 보내고, 렌더는 칸마다 슬롯 하나로 든다(`kitofficial.js` `field`). 그가 떠나면 다 끝난다. [추정·CN: 쓰러질 때(`ExceptDying`)는 사라지는 연출이 있을 수 있으나 CN 전용 클래스라 못 읽어, 떠날 때 모두 바로 끝냄]
- **가장자리 선**: 같은 능력의 `RangeLineEffectEmitter`(`_edgeLineRendererEffectKey` `dminon_range_line_01`, `_heightOffset` 0.4, `_lineOffsetToMapCenter` (−0.5, −0.5, −0.1)). `RangeLineEffectHandler`가 범위 윤곽의 고리마다 이펙트 하나를 월드 원점에 만들고, 그 LineRenderer에 고리의 모서리 점을 넣어 첫 점으로 닫는다(`_RenderLine`: `positionCount` = 모서리 수 + 1). 점은 칸 가장자리(칸 중심 −0.5)이고 높이는 고지대 기본 보정 −0.4(`get_defaultHighlandOffset`: −`highlandHeight`)를 0.4가 지워 땅 위 0.1이다. 고리가 늘면 이펙트를 더 만들고, 줄면 남는 것을 끝낸다. 렌더: `render/fx/edges.js rangeEdges`(꺾이는 점만, 대각으로만 닿은 칸·구멍은 고리 따로), `fxgame.js edgeLines`, 재생기 `FxInstance.setPath`의 점 상한을 16 → 256으로(띠 버퍼는 그리는 만큼만 큼). 같은 꼴의 안젤리나 더 멜로우 위시 S3 선은 아래 절(2026-11-16).
- **재능 1 실질 붕괴**: 1초마다의 피해가 효과 순간 `dminon_t_1[dmg]`를 실어 보내고, 그 `CreateEffect` `dminon_talent_hit_01`을 맞은 적 위에(`_constDirection` UP). `GatherEffect`의 `_hitEffects`는 같은 프리팹을 미리 불러 두는 목록이다.
- **S3 확산·재능 2 이 몸이 경계**: 확산은 `dminon_s_3[spread]`의 `CreateTileEffectInRange` x-5, 이 몸이 경계는 투사체가 멈출 때 `_tileEffectKeyOnStop`을 `_targetRange`(떠날 때 저장한 국가) 칸마다 — 둘 다 `dminon_talent_range_hit_01`을 칸마다 한 번. 키트의 `aoe`가 칸 목록(`cells`)을 싣는다. 대체 범위 표시는 안 그린다.
- 확인: `test/render/dminon-field-fx.test.js`(윤곽 계산, 건식 층에서 칸·선·타격), `test/content/op_dminon.test.js` 「the 国度's look」. 계획·시뮬 사건·`moment`·`edge` 실행을 하나씩 되돌려 실패를 봄. 전투 골든은 테리토리야 판의 사건 수만 움직임(`field`). [화면 미확인: 선의 굵기·흐름과 칸 바닥 그림, 아레나 2배속]

## 안젤리나 더 멜로우 위시 S3 가장자리 선 (2026-11-16, 공식 클라에서 확인)

선발 안젤리나 더 멜로우 위시(`char_1015_aglna2`) S3 「酸橙的心事」. CN `[uc]skills.ab` `skchr_aglna2_3`.

- **언제**: 스킬의 능력 목록에 든 `Toggle`(`ActiveAbilityWrapper`, `_isInfinity` 1)이 시전되며(`OnSpellStart`) 감싼 능력 `Toggle/BlockToggle`을 붙이고, 시전이 끝날 때(`OnCastEnd`·`StopAffect`) 뗀다. `BlockToggle`의 `RangeLineEffectEmitter`(`_edgeLineRendererEffectKey` `aglna2_skill_03_range_line_01`, `_heightOffset`·`_lineOffsetToMapCenter`는 테리토리야 것과 같음)는 그 능력의 `ON_ATTACHED`에 켜지고 `ON_DETACHED`에 꺼진다 → 선은 S3 내내. 이 능력 자체는 `ToggleablePassiveBuffAbility` + `BlockedToggleChecker`(`_blockMinCnt` 1, `_useBlockAsMin`)로, 토글은 버프 `aglna2_s_3[blocked]`·`[unblocked]`(공격 속도, 키트 `toggleBuff`)만 바꾼다(`OnToggleChanged` → `AddPassiveBuffs`·`ClearPassiveBuffs`) — 선과 상관없다. 두 클래스 모두 EN 클라에 있다(이 줄을 남긴 11-16 기록의 「CN 전용 저지 수 검사」는 틀림).
- **어디**: `OnCharacterAttackRangeUpdate`의 그녀 공격 범위 윤곽(위 절 「가장자리 선」과 같은 `RangeLineEffectHandler`). 이동 뒤에는 고정된 원래 3-9 + 그녀 주변 8칸.
- **구현**: 그녀가 이미 보내는 사건에 범위 칸을 싣는다 — S3 시작의 `takeoff`(엔진이 스킬 범위를 먼저 바꾼 뒤)와 S3 중 착지마다의 `aglnaFlight` 끄기에 `cells`(`kits/ops/op-aglna2.js edgeOut`). 그 사이에 다른 까닭(사거리 증가 버프가 붙거나 떨어짐)으로 범위 칸이 바뀌면 키트의 틱 검사(`syncEdge`: 배열 참조가 바뀌고 칸 집합도 다를 때만)가 테리토리야와 같은 사건 `field` { id, cells }를 보낸다(2026-12-04, 공식은 `OnCharacterAttackRangeUpdate`마다 고침 — 전에는 다음 착지까지 옛 윤곽이었다). 렌더 `kitofficial.js AGLNA2_EDGE`가 세 사건 모두를 `edge` 재생으로 그리고 `life: 'skill'`이라 스킬 끝에 끝난다(`fxgame.js edgeLines`의 `skill` — `stopBuffs`). `field`는 대체 그림이 없는 종류다(`fx/kinds.js`). 비행 중에는 검사하지 않는다. [추정·CN: 비행 중에도 선을 둠, 착지 때는 새 선 대신 옮김 — 그녀를 실어 나르고 도착 칸에 다시 세우는 이동 클래스 `MoveLikeRespawnByProjectileBehaviour`가 CN 전용이라 그 사이 능력이 떨어지는지 못 읽음]
- 확인: `test/content/op_aglna2.test.js` 「S3 edge line」(시작·착지 사건의 칸 = 그녀 `rangeKeys`, S1·S2·복귀 착지엔 없음, 범위가 그대로면 `field` 없음)·「S3 edge line follows a change of her range」(S3 중 사거리 버프가 붙고 떨어질 때 `field` 한 번씩 그때 범위로, 스킬 뒤엔 없음 — 틱 검사를 빼면 실패함을 봄), `test/render/aglna2-s3-edge.test.js`(계획 — `field` 포함 —·건식 층의 고리 수). 시작의 칸·착지의 렌더 호출을 하나씩 되돌려 실패를 봄. 전투 골든 그대로(골든 판에 S3 중 범위가 바뀌는 안젤리나 없음), 이펙트 골든 +2(이 선만). [화면 미확인: 선의 굵기·흐름, 아레나 2배속]

## 엔텔레키아 S2 혈낫의 이펙트 (2026-12-04, 공식 클라에서 확인)

엔텔레키아(隐德来希 `char_4010_etlchi`) S2 「진홍빛 장벽」(绯红壁合). EN `[uc]skills.ab` `skchr_etlchi_2`, 버프 템플릿 `etlchi_s_2`. 혈낫을 받는 다른 아군을 고르는 규칙은 `sim.md` 「엔텔레키아 S2 혈낫의 다른 아군」.

- **다른 아군의 몸**: `skchr_etlchi_2/Ally`(`AnimatedActionToTargetAbility`)의 `_activeBuffs`가 그 아군에게 그녀 자신(`Self`의 `_buffs`)과 같은 두 버프를 지속 시간(`durationKey` duration) 동안 건다 — `etlchi_s_2[aoe]`(`overrideEffectKey` `etlchi_skill_02_buff_01`)와 `etlchi_s_2[eff]`(`etlchi_skill_02_range_01`). 그녀의 것은 전처럼 스킬의 몸 이펙트(`skillBuff`)로, 아군의 것은 키트의 시작 사건 `aoe`(`skill: 'etlchiSickle'`)가 혈낫마다 싣는 `carrier`(혈낫을 단 유닛 id)로 `kitofficial.js` `aoe.etlchi`가 그 아군 위에 `life: 'skill'`로 그린다(스킬 끝 또는 그 아군이 쓰러질 때 끝). 전에는 그녀 몸에만 그렸다(이슈 #34 ② 「아군에 같이 시전이 안 될 때가 많음」의 보이는 쪽).
- **베기마다**: `etlchi_s_2`의 `ON_BUFF_TRIGGER`(`AOEDamage`)가 자른 적마다(`TARGET`, `IfTarget`) 블랙보드 `effect` `etlchi_skill_02_hit_01`을 만든다. 키트의 혈낫 피해가 효과 순간 `etlchi_s_2[aoe]`(`moment`, `damage.js fxField`)를 싣고 `kitofficial.js` `hit.etlchi`가 맞은 적 위에 한 번. 두 혈낫 모두 같은 버프라 둘 다. 전에는 그리지 않았다. 버프가 이펙트를 가진 키라 `build-fx-plays.mjs momentOf`가 혼자 답하지 않아 손 계획이 있다.
- 확인: `test/content/kits_t5.test.js` 「隐德来希 S2 绯红壁合's look」(시작 사건이 두 혈낫의 `carrier`를 싣고, 두 적이 모두 그 순간과 함께 맞음 — `carrier`·`moment`를 하나씩 빼면 실패함을 봄), `test/render/fx-bindings.test.js`(두 인용 키). 이펙트 골든 roster-038·043 +3(아군에 `buff_01`·`range_01`, 적에 `hit_01`), 전투 골든 그대로(사건 칸만 늘어 사건 수 불변). [화면 미확인: 아레나에서 아군 위 혈낫의 위치·크기]

## 규정 기물의 이펙트 연결 (2026-11-10, 공식 클라에서 확인)

새 시즌 「규정」 기물. 근거는 각 오퍼레이터의 캐릭터·스킬·투사체·소환물 프리팹과 버프 템플릿(EN·CN, 새 시즌 표 캐시).

- **사일런스 더 패러디그매틱 재능 1**: `Others/Direction/Talents/1`의 `PassiveBuffAbility`가 그녀 자신에게 `slent2_t_1[eff]`(INFINITY, `overrideEffectKey` `slent2_buff_01`: 바닥의 정지 빛)를 건다 — 범위 아군 쪽이 아니다. 배치된 동안 그녀에게 든다(`fxmap.js TALENT_ALWAYS`).
- **사일런스 더 패러디그매틱 S3**: `slent2_s_3` `ON_BEFORE_TRY_SET_HP_ZERO`가 구한 아군에게 `slent2_shallow_grave`(`overrideEffectKey` `slent2_skill_03_buff_02`, `grave_duration`초)를 건다. 키트의 `undying`이 시전자 `src`를 싣고(그 사건의 묶음을 찾는 데), 렌더가 그 아군 위에 그 시간만큼. 이름 규칙이 시전 때 그녀에게도 틀던 것은 막음(`KIT_OWNED`).
- **외드레르 S1·S3 회복**: `hodrer_s[heal]`(`ON_ABILITY_SPELL_ON`)의 `CreateEffect` `hodrer_skill_01_buff_01`을 그에게 — 회복의 효과 순간으로.
- **외드레르 S3 화상**: `hodrer_s_3[damage]`가 그를 치거나 그가 친 적(무적 아님)에게 `hodrer_s_3[burn]`(`overrideEffectKey` `hodrer_skill_03_Debuff_01`, 출처마다 하나)을 건다 — 키트 버프 `skill:hodrer:smoke:<그의 id>`를 상태 표(`fxstatus.js KEY_FX`)로.
- **메커니스트 S2 보호막**: `mcnist_s_2_mode`가 그녀와 구조적 원리에 거는 `mcnist_s_2_shield`(`overrideEffectKey` `mcnist_skill_02_buff_01`, INFINITY)를 보호막이 있는 동안 상태 표로. 깨질 때 그 템플릿의 `ON_TAKE_DAMAGE`가 S2 중이면 `mcnist_skill_02_buff_01_end`, 끝난 뒤면 `_end_02`를 그 유닛 위에(키트 `shieldBreak`의 `on`). 재능 2 생명 방정식의 보호막(`mcnist_t_2`)은 자기 이펙트가 없어(보호막 UI만) 대체 보호막 그림도 끈다(`KIT_NO_STAND_IN`).
- **아래 방향 모드**: 스킬 템플릿의 `CheckCharacterDefaultDirection` DOWN 분기가 고르는 모드를 오퍼레이터에도 `downMode`로 적는다(`char_modes.py`, 소환물에만 있던 것): 메커니스트 S2 → `S2_Down`(시전 `mcnist_skill_02_start_01_down`), 체스트넛 S2 → `S2(Down)`, 그리고 같은 꼴인 새 약속의 엑시아 S2 → `S2_Down`, 언더플로우 S2 → `S2_Down`(이 셋은 아래 모드의 이펙트가 위 모드와 같아 그림은 그대로). 2026-11-10 전체 다시 뽑기(EN 193명 + EN에 없는 CN 9명)에서 같은 꼴이 넷 더: 제시카 더 리버레이티드 S3 → `S3[D]`, 혼 S3 → `S3(D)`, 케이퍼 S2 → `S2[Down]`, 클레멘티아 S2·S3 → `S2[Down]`·`S3[Down]`(이펙트는 모두 위 모드와 같음). 애쉬락 S2(`ashlok_s_2`)는 위·아래·왼쪽·오른쪽을 차례로 묻는 사슬이라 실패 가지에 바로 된 `SwitchMode`가 없다 — 그런 분기는 「떠나는 모드」를 알 수 없어 적지 않는다(전에는 기본 모드를 아래 배치 때 S2(D)로 그리게 될 뻔함). 아래 방향 모드의 능력이 `_down` 사본만 부르면 그 이름을 그 모드의 이펙트로 남긴다(방향 칸 목록은 전처럼 걸러 냄). 메커니스트 S3가 지나는 모드 1·2는 구조적 원리의 것이다(`mcnist_s_3_projectile_token`·`_mode`의 `BUFF_OWNER`).
- **메커니스트 평타 `mcnist_attack_01_hit_02`·`_start_02`**: 앞의 것은 `projectile_chr_mcnist_block`의 `_effectsToTargetWhenStart`인데 그 투사체를 그녀의 캐릭터 프리팹도 구조적 원리의 소환물 프리팹도 쏘지 않고, 뒤의 것은 어디서도 안 불러 그리지 않는다.
- **올가 재능 1**: `Talents/1`의 오라 능력(`_removeBuffWhenTargetLeave`)이 재능 칸 안 오퍼레이터마다(그녀 포함) `alga[check_enemy]`(`overrideEffectKey` `alga_buff`)를 건다 — 받는 쪽마다 하나씩 그린다(키트의 오라 버프 `alga[check_enemy]:<그녀 id>`를 `fxstatus.js KEY_FX`로). S2 모드 `Skill2`의 같은 재능 사본은 `disableOverride` 1이고 `independentCharacterSource`가 없을 뿐 같은 `overrideEffectKey`라 S2 동안에도 나온다(`disableOverride`는 덮어쓰기 묶음 밖이라는 뜻이지 효과를 끄는 게 아님 — sim.md 「upstream 0.3.4 개발분 대조 이식 — 전투」의 장비 전역 버프 근거). 전에는 모드의 attach로 그녀에게만 그렸다: `char_modes.py`가 오라 능력의 `_buffs`를 주인 것으로 읽지 않는다(`_passiveBuffs`·적 쪽 `attachFoe`는 그대로 — 전체 다시 뽑기에서 바뀐 것은 올가와 스펙터 디 언체인드 `Stand` 모드 attach의 `ghost2_beidong_buff_02` 하나, 적 쪽은 남음 — 그 형태는 전부터 attach에서 적 쪽을 빼고 그려(`fxgame.js dollFx`) 화면은 그대로).
- **올가 S2**: `alga_2[try_add]`(S2 동안 그녀의 물리 평타 피해마다)가 대상에게 `alga_2`(`overrideEffectKey` `alga_skill_02_debuff`, `debuff_duration`초, EXTEND)를 건다. 키트가 그 키 이름의 표시 버프를 걸어 상태 경로가 그린다.
- **아미야(의료 형태)**: 특성 치료(직업 길의 회복 순간 `trait`)마다 `amiya3_instant_heal`의 `amiya3_characteristic_01_hit`을 치유받는 아군 위에. S1은 `amiya3_s_1` `ON_CALCULATE_DAMAGE`(그녀 공격의 피해마다)의 `amiya3_skill_01_range`를 그녀에게(키트 `kitHit` `amiya3:s1`), 시전 때 이름 규칙이 틀던 것은 막음.
- **메테오라이트 S2 포탄**: `skchr_meteo_2`가 쏘는 `projectile_meteo_s2`(`_speed` 8, `_raiseHeight` 0.3, `_effectsWhenHit` `meteo_skill_02_hit`은 쫓는 대상에게만 — `_onlyPlayHitEffectOnTraceTarget`)는 키트 투사체라 'atk'이 없어 꼬리도 착탄도 안 그렸다. 키트가 쏠 때 `kitHit` `meteo:shell`(대상 `target`)을 보내고 `kitofficial.js`가 `meteo_skill_02_trail`을 그 적에게 날려 닿을 때 `meteo_skill_02_hit`을 그 적에게만 튼다(폭발 반경 안 다른 적에게는 없음, 이름 규칙은 막음 — `KIT_OWNED`).
- **체스트넛 S2 같은 대상 치료탄**: `ContinuouslyRangedHeal`이 앞 공격과 같은 아군을 치료할 때 `_secondProjectileKey` `projectile_chr_chnut_3`(타격 `chnut_skill_02_hit_02`, 꼬리는 `_2`와 같은 `chnut_skill_02_trail`)을 쏜다. `char_modes.py`가 그 키를 모드의 `talentAtk` `Second`로 적고, 키트가 같은 아군일 때 공격 신호 `Second`를 붙인다(`beforeAttack`의 `ctx.signal` → 'atk' 다섯째 칸; 같은 능력이라 휘두름·시전 이펙트는 그대로). 치료 기록(`healAtk`)도 신호를 실어 `modePart`가 타격을 바꾼다.
- **재키 S2 반격 클립**: S2 모드의 유일한 능력 `StrikeBack`(`_animKey` `Skill_Loop`)을 키트 반격이 'atk' 신호 `StrikeBack`으로 알리고 `SIGNAL_CLIPS`가 `Skill_Loop`를 타격 프레임부터 튼다(이펙트는 전처럼 S2 모드의 `jaksel_skill_02_start`·`jaksel_skill_01_hit`).
- **외드레르 S2 클립**: S2 모드 공격 키는 `Attack`이지만 같은 능력의 `UberAnimationEffectEmitter`(`_sourceAnimKey` `Attack`, `_loopType` 1)가 시전마다 `_replaceGroup`에서 하나를 전투 난수로 골라 그 `anim`(`Skill_2_Loop_A`·`_B`)을 주인에게 튼다(`OnCastStart`·`_CalculatePlayIndex`, 공식 클라에서 확인). `anim-keys.mjs`가 그런 능력의 클립을 그 묶음의 첫 것으로 읽어 S2 역할이 `Skill_2_Begin`·`Skill_2_Loop_A`/`_B` 무작위·`Skill_2_Idle`이 됐다(전에는 평타 `Attack`으로 그림). 끝 클립 `Skill_2_End`는 토글 스킬(`ToggleSkillWithEndAnimation` `_endAnim`)이 꺼질 때 것인데 이 모드는 배치마다 한 번 켜고 끄지 않아 나오지 않는다(우요우 S2와 같음). 묶음 이펙트(`clipFx`)는 전부터 그 클립 이름으로 갈렸다. 시뮬의 공격 시점도 2026-11-12부터 같은 클립이다(rules/sim.md 「클립을 키로 찾는 법」).
- **메커니스트 S3 돌진**: `mcnist_s_3_projectile_real`이 구조적 원리의 배치 방향(위·아래, 그 밖은 좌우)과 왼쪽을 보는지(`CheckFaceLOrR`)로 `projectile_chr_mcnist_s3_token`·`_right`·`_up`·`_up_right`·`_down`·`_down_right` 중 하나를 그 칸에서 멈출 칸으로 쏜다. 키트의 `charge`가 `src`(그녀)·`dir`을 싣고, 렌더가 그 유닛 모습의 좌우(`visFacing`)로 꼬리 `token_mcnist_mcgraf_skill_03_trail_*`을 그 투사체 기록의 `_delayToStart`(0.25초) 뒤 `_speed`(초당 20칸)로 날린다 — 키트가 기록(`shot.named`)을 사건의 `delay`·`speed`로 실음(아래 「능력이 쏘는 투사체의 그림 속도」 셋째 묶음; `kitofficial.js 'charge'`, 재생 `fly`의 `end`·`delay`). 멈춘 칸의 `_effectsWhenReached` `token_mcnist_mcgraf_skill_03_hit_01`은 키트 `aoe` `mcnist:charge` 때, 공격마다의 십자 `projectile_chr_mcnist_s3`의 `_effectsToTileWhenStart` `mcnist_skill_03_hit_01`은 던질 때(`aoe` `mcnist:cross`, 대상 칸 가운데) — 대체 그림(돌진 선·범위 표시)은 안 그린다. [추정·화면: 위·아래 배치 때 좌우는 그 순간 모습의 좌우로 봄 — 공식도 모델 뒤집기를 보지만 우리 렌더의 뒤집기 시점과 같은지 안 봄]
- **메커니스트 `Attack_B`**: CN charpack의 공격·저지 능력 키는 둘 다 `Attack_A`, 스킬 프리팹·스킨 키 표에도 그 이름이 없어 클라가 틀지 않는다.
- **시데로카 재능 1**: 정해진 처치 수를 채우면 `sidero_t_1[attack_speed]`(`overrideEffectKey` `sidero_buff_01_start`, INFINITY)를 상태 표로. S1 시작 `sidero_skill_01_start`는 그녀의 S1 프리팹 `skchr_sidero_1`이 부른다(sim.md 「스킬의 프리팹 키」).
- **미스 크리스틴 S2 영혼구**(2026-12-09): `ProjectileToTileAbility`가 한 번 던지는 `projectile_chr_christ_s2` — 키트 `zone`이 던질 때 `flight`를 싣고, 렌더가 `skills[1].throw` `christ_skill_02_trail_01`을 그 시간만큼 날린 뒤 `_effectsWhenReached` `christ_skill_02_range`를 도착 칸에 머무는 동안 둔다(지에윈 S2와 같은 `zoneFx` 길, diy.md 「미스 크리스틴」). 던진 꼬리는 그 투사체 자신의 기록(`data` 기물 기록 `shot.throws[i]`)의 호로 난다 — 영혼구는 `PARACURVE` 높이 0.6·`noRaise` 0.3(2026-12-09, `skillShotOut` `thrown` → `lobOf`; 재발 방지: `test/render/season-pieces-fx.test.js` 「the thrown projectile flies on its own record's lob」).
- 확인: `test/render/season-pieces-fx.test.js`, `test/render/status-buff-fx.test.js`, `common-ability-fx`, 각 키트 시험(`op_slent2`·`op_hodrer`·`op_alga`·`op_chnut`·`op_jaksel`·`op_meteo`·`op_mcnist`), `node tools/fx-wiring-report.mjs --id <번들>`. [화면 미확인: 아레나 2배속, 공식 화면과 나란히 안 봄]

## 규정 보스 고치·지느러미의 이펙트 (2026-11-10, 공식 클라에서 확인)

새 시즌 「규정」의 가상적: 고치(`enemy_9035_acspider`·`_2`)·정체의 고치(`enemy_9036_acweb`)·가상적: 지느러미(`enemy_9037_aceel`·`_2`)(이름은 sim.md 「규정 적·보스」처럼 비공식 풀이). 프리팹은 CN 클라에만 있다(`battle/enm_pfb_37.ab`, 이펙트 `pkgrps/btl_pfb_fx_enemy_20.ab`, 11-08 판).

- **적 이펙트 바인딩에 CN 클라를 더함**: `tools/local-extract/enemy_bindings.py`가 기본 표와 시즌마다의 `data/seasons/<id>/enemies.json` 적을 다 읽고(`waves`·`bosses` 등도 시즌 것까지), `--other-game <CN>`이 EN 클라에 없는 적 프리팹·투사체·이펙트 번들·버프 템플릿만 채운다(EN에 있는 것은 EN 그대로 — 2026-11-10 실행에서 이미 있던 적 253개의 바인딩은 하나도 안 바뀜). CN에서 온 기록은 `client: 'other'`, `--extract`는 그 이펙트를 CN 클라와 CN CAB 색인으로 뽑는다. 두 클라의 MonoScript id가 같아(적 프리팹 67종 대조) 능력 분류(`BUFF_CLASSES`)가 그대로 맞는다. 규정 새 적 96종 모두 바인딩, 이름 붙은 이펙트 1,112개 모두 추출(라이타니엔 맹약 소환물 `enemy_9025_aclts`·`9026_acltm`은 웨이브에 없어 `--id`로).
- **버프 이펙트**: 시뮬의 상태가 클라 버프 키를 `fxTag`로 싣는다 — 위장 `acspdier[evade]`(`enemy_acspider_buff_mask_01`), 지느러미 보호막 `aceel[shield]`(`enemy_aceel_skill_01_shield_start_loop`), 강화 공격 `aceel[power-atk]`(`aceel[shield]`의 노드가 만드는 버프, `enemy_aceel_skill_01_shield_buff`). 그래서 시뮬의 `phase` `acspiderEvade`·`aceelShield`는 대체 그림(사라짐 연기)을 안 그린다(`fxgame.js acBossFx`).
- **보호막이 깨질 때**: `aceel[shield]`의 `ON_OWNER_BLOCKEE_CHANGED`가 `CheckBlocked` 뒤 `CreateEffect` `enemy_aceel_skill_01_shield_end`를 지느러미에게 한 번. 바인딩이 버프의 이 사건(`Buff.Event` 37)이 만드는 이펙트를 `buffBlocked`로 적고(그 노드가 만드는 버프 자신의 이펙트는 뺌), 시뮬의 `phase` `aceelShieldEnd` 때 튼다.
- **정체의 고치**: 묶인 오퍼레이터 위의 거미줄은 고치 자신의 `Talents/Bundling` 오라 `acweb[bundling]`이 그 오퍼레이터에게 만드는 `acweb[vfx]`(`enemy_acweb_01`·`_02`)다. 시뮬의 묶임 버프가 고치를 출처로, `fxTag` `buff:acweb[vfx]`로 싣고, `fxstatus.js`가 아군의 `buff:` 상태를 그 출처 적의 바인딩으로 찾아 아군 위에 그린다(`viewOf`). 고치 프리팹에는 `_startEffect`가 없어 소환 연기도 안 그린다.
- **지느러미(숨은 핵심) 튐**: 튈 때마다 시뮬의 `link` `aceelChain`이 그 탄 키를 싣고(`aceel[power-atk]` 중이면 `projectile_enemy_aceel_pwratk`, 아니면 `projectile_enemy_aceel`), 렌더가 앞 대상에서 다음 대상으로 그 투사체 꼬리 `enemy_aceel_attack_line`을 날리고 닿을 때 그 타격을 튼다(`eshotFx`, 대체 빔 없음).
- **지느러미(숨은 핵심) 뇌우 화면**: 재능 `Talents/Weather/PassiveTrigger`의 버프 `aceel[thurder-trigger]`는 `ON_BUFF_START`에서 전역 칠판 `aceel[vfx-counter]`에 1을 더하고 1일 때 화면 이펙트 `screen_act3autochess_aceel_weather`를 만들고(`CreateCameraEffect`) 켜며(`ActiveCameraEffect`), `ON_BUFF_FINISH`에서 1을 빼 0이면 끈다 — 숨은 핵심이 몇이든, 어느 필드에 있든 화면 하나. 이펙트의 `CameraEffect`(`Init`: 카메라에 붙이고 자리 초기화 뒤 `_spawnOffset` 0, `_maxLifeTime` −1이라 스스로 안 끝남 — 공식 클라에서 확인)는 사막 폭풍 화면처럼 카메라에(「战场#06 沙尘暴 연출」의 카메라 재생). 바인딩이 재능 버프 템플릿의 `ON_BUFF_START` 카메라 이펙트를 `camera`로 적고(`enemy_bindings.py`, 다른 사건의 `ActiveCameraEffect`는 끄기만), `fxgame.js stepCameraFx`가 그 적이 하나라도 살아 있는 동안 켜고 마지막이 사라지면 바로 끈다(`_active` false = 비활성). 이펙트는 CN `battle/prefabs/effects/screen.ab`(`screen` 묶음). 벼락(`explode` `aceelThunder`)의 `projectile_enemy_aceel_thurder`는 이펙트가 없어 대체 폭발 그대로.
- **비참한 비 장판**(관리자 결정 2026-11-11): 공식은 `Left`·`Right`(`AttachListenerToTileAbility`)가 던진 칸마다 `_effectSettings` `enemy_acspider_debuff_ground_01`을 하나씩 깔고 칸 리스너가 남는 동안 둔다(`m_castedTileEffect`). 바인딩이 그 능력의 `_effectSettings[].effectKey`를 스킬의 `tile`로 적고(`enemy_bindings.py`, 지금은 숨은 핵심 고치 하나뿐), 시뮬의 `zone` `acspiderRain`이 비가 내리는 필드의 칸 범위 `tiles`(그 플레이어의 보드 줄 — 보스 필드의 2–5줄, 손패·임시 정비 구역 줄은 뺌 — 과 그 플레이어 쪽 절반, 혼자면 너비 전체; `bosses.js rainTiles`)를 싣는다. 렌더가 그 범위의 그려진 칸마다 장판을 하나씩 깔아 비의 길이만큼 두고, 고치가 죽거나 같은 필드에 새 비가 오면 바로, 끝나면 `animFin`(`SetEffectAnimatorParameter` 정수 `end` 1 → 사라지는 클립)으로 마친다(`fxgame.js acRainFx`, 대체 장판 안 그림). [추정·CN: 칸을 고르는 선택자 `AutoChessAdvancedSelector`가 CN 전용이라 공식이 덮는 칸을 모름 — 시뮬이 비를 그 필드 전체로 읽는 것(sim.md 「규정 적·보스」)과 같게 필드 전체에 깖. 공식 화면으로 확인되면 고침] 이펙트는 CN `pkgrps/btl_pfb_fx_enemy_20.ab`(입자 넷, 루프). 부하(2026-11-11, `bench/fx/node.mjs high <n> 600 enemy_acspider_debuff_ground_01 --enemy`, Node CPU — GPU 시간은 안 잼): 장판 하나 그리기 호출 4·입자 12, 44개 176회·입자 약 520·`update` 평균 0.44 ms, 88개는 벤치 상한 80에서 320회. 그래서 장판은 칸에 깔린 것(`tiled`)이자 상한에 안 밀리는 것(`pinned`)이다(2026-11-12): 같은 프리팹·같은 이펙트 시각·같은 방향과 크기의 복사본은 위치만 다르므로, 렌더러마다 한 번에 그린다 — 복사본마다의 행(입자·메시)을 첫 복사본의 틀로 그 사이 거리만큼 옮겨 붙이고 첫 복사본의 재질·순서·층·월드 행렬로 그린다(`fxplayer.js TileBatch`; 렌더 직전 `sync`, 직후 `restore` — 복사본 자신의 메시는 그 렌더 동안만 숨김). 입자는 칸마다 따로 돈다(칸마다의 무작위 그대로). 렌더러 모양(보는 쪽 입자·로컬 정렬 사각형·메시 입자·메시 렌더러)·재질 클립·셰이더 시계가 그대로 같다. 스스로 줄을 세우는 시스템과 스킨 메시는 제 그리기. Windows GPU(RTX 5070 Ti, D3D11) 측정: 44칸 그리기 호출 176 → 4, 프레임(갱신 + 렌더 + `gl.finish`) 0.76–0.86 ms → 0.32–0.42 ms, 픽셀 최대 차 1/255(`test/render/tile-batch.browser.test.js`). 상한: `pinned` 항목은 fxgame 상한(`liveOverCap`)에 안 세고, 플레이어의 뒷받침 상한도 따로 센다 — `PLAYER_CAP`(80)은 고정 아닌 것만, 고정은 `PINNED_CAP`(512). 전에는 고정도 `PLAYER_CAP`에 세어 가장 오래된 것부터 끝나, 장판 44개가 먼저 켜진 사막 폭풍·칸 이펙트를 끝냈다
- **`SetEffectAnimatorParameter`**(CN 11-08 판에 처음, 공식 클라에서 확인): 같은 GameObject의 Animator(`GetComponent`)에 `_paramInfos`를 — `triggerTime` ON_FINISH(1)은 이펙트가 끝날 때(`OnFinish`), ON_PLAY(0)은 시작할 때(`OnPlay`), `paramType` 0 트리거·1 bool·2 float·3 int. `fx_extract.py anim_scripts`가 ON_FINISH를 `animFin`으로 옮기고, ON_PLAY는 기본값과 다를 때만 보고한다(지금은 없음).
- 확인: `test/render/ac-boss-fx.test.js`(시뮬 `fxTag`·출처·튐 키·비의 `tiles`는 실제 규정 키트로, 렌더는 견본 바인딩으로; 뇌우 화면은 둘째 지느러미·사라짐·`clear()`까지, 비 장판은 그려진 칸마다·다른 필드·`tiles`나 `tile` 없으면 대체 그림, 추출된 바인딩에서 `camera`·`tile`은 지느러미·고치 숨은 핵심 하나씩뿐)·`ac-boss-fx-bare.test.js`(추출물 없으면 대체 그림), `test/local-patch-fxspawn.test.js`(무모한 척탄병 `enemy_1405_boomer_2`의 `enemy_boomer_attack_start`는 SpecialPoint0이 없는 모델 — 클라 자료의 빈칸, 목록에 더함). 열한 군데와 뇌우 화면 다섯 군데, 비 장판 다섯 군데(렌더 연결·그려진 칸 거르기·시뮬 `tiles`·손패 줄 빼기·바인딩 `tile`)를 하나씩 되돌려 모두 실패 확인. [화면 미확인: 아레나·실제 판에서 안 봄 — 뇌우 화면의 카메라 앞 거리(0.3)와 우리 near 0.3]

## 규정 맹약 소환물의 그림·이펙트 (2026-11-11, 공식 클라에서 확인)

규정 맹약이 부르는 걷는 아군 — 라이타니엔 소환물 「한 마디」(`enemy_9025_aclts`)·「한 악부」(`enemy_9026_acltm`), 쉐라그 6명 설산 거인 「不眠雪山」(`enemy_9024_acsgnt`, 공식 한국어 이름 없음) — 은 공식에서 플레이어 편으로 들어온 적이다(`SummonEnemyWithRuntimeRoute`, sim.md 「규정 맹약」). 시뮬은 적 기록으로 만든 아군 토큰(`walks`, `content/bonds/walker.js`)이고, 유닛 정보에 `walks`를 싣는다(`snapshot.js unitInfo`).
- **그림**: 렌더는 그 유닛을 적 모델로 그린다(`render/units.js enemyModel`) — 그 적 기록의 모델 크기·세로 늘임·좌우 반전(`lookupDef`가 적 표를 읽음), 적의 모델 자리(`modelPlace` `'enemy'`), 걷는 방향과 치는 대상 쪽을 보는 좌우(적처럼; 배치 방향·앞뒤 모델·오퍼레이터 돌기 없음), 공격마다 공격 클립, 길 높이에 섬. 편이 정하는 것(체력 막대 색과 모양, 막힘 표시, 품질 낮음의 적 생략)은 아군 그대로다. 같은 기록이라도 `walks`가 없는 소환물(염 맹약 소환물 「염의 가호」 `enemy_9012_acloon`, 「적 기록으로 만든 아군」)은 소환물 그림 그대로.
- **이펙트**: 공격·능력 이펙트는 그 적 프리팹의 바인딩으로(`fxgame.js erec`이 `walks`를 적 기록 아군으로 셈) — 휘두름 `swing`·타격 `atk`·피해 `dmg`의 적 경로, 투사체 꼬리(속도는 시뮬의 아군 탄 속도), `skill` 이벤트·`enemySkill` fx의 능력 이름. 바인딩은 `tools/assets/local-enemy-bindings.json`(CN `battle/enm_pfb_36.ab`): 한 마디는 타격 `enemy_aclts_attack_01_hit`, 한 악부는 공격 투사체 `projectile_enemy_acltm`(꼬리 `enemy_acltm_attack_01_trail_01`·타격 `_hit`)와 `Skills/Sk1`(`projectile_enemy_acltm_sk`, 두 번 치기). 소환될 때의 이펙트: 두 프리팹 모두 `_startEffect`가 없음(바인딩에 `start` 없음) — 소환 연기를 안 그린다.
- **설산 거인의 두 형태**: 프리팹 모드 `Giant`(A_ 클립, 원거리 `projectile_enemy_acsgnt`)·`SnowyMountain`(B_ 클립, 걷기 없음, 근접 `enemy_acsgnt_attack_02_*`). 시뮬이 바꾸는 1초 시전의 처음에 fx `phase` {`form`}을 내고, 렌더는 그 형태의 클립 세트로 바꾸며 바뀌는 클립을 튼다 — 설산으로 `A_Change`, 거인으로 `B_Change`(`FORMS`, 이펙트 모드는 `FORM_MODES`). 【神迹之声】은 `skill` 이벤트 `Skills/Attract`(5초)로 `B_Skill` 클립과 능력의 범위 이펙트 `enemy_acsgnt_skill_01_range`를, 그때의 `lure` fx는 대체 그림 없이. 동결된 적에게의 강타 `PowerAttack`(클립이 설산 모드의 공격 클립 `B_Attack`)은 시뮬이 그 휘두름 앞에 fx `enemySkill`을 내고, 렌더는 이어지는 공격의 일반 시전·타격 이펙트 대신 그 능력의 `attack_02_start_01`·`start_02`와 타격 `attack_02_hit_02`를 튼다(`inPlaceOfAttack`, 걷는 아군만).
- 확인: `test/render/walker-model.test.js`(크기·자리·방향·막대·`walks` 없는 소환물·거인 형태·`unitInfo`), `test/render/enemy-fx-layer.test.js`(거인 두 모드의 시전·타격, 유인 능력·`lure`, 강타 한 번 뒤 일반 공격, `walks` 없는 같은 기록). 렌더 수정을 되돌리면 앞의 셋, `erec`을 되돌리면 뒤의 하나가 실패. [화면 미확인: 아레나·실제 판에서 크기·방향·클립·막대를 안 봄]
- 2026-11-12 고침: 전투 화면이 유닛 정보를 읽는 `render/app/info.js renderInfo`가 `walks`를 버리고 있어서, 실제 판(유닛 정보가 `m.field`·`spawn` 이벤트로 오는 길)에서는 위의 셋이 소환물 그림으로 그려졌다 — 위 시험은 유닛 정보로 뷰를 바로 만들어 이 길을 안 지났다. 이제 `renderInfo`가 `walks`를 넘긴다(`test/render/band-mark-fx.test.js` 「renderInfo keeps a walking ally's `walks`」).

## 규정 사르곤 모래 늪 (2026-11-11, 공식 클라에서 확인)

사르곤 6명 모래 늪(sim.md 「규정 맹약」, `bonds/nation/sargon.js installSand`)의 칸 리스너 `act3autochess_bond_sargon_tile_listener`(CN `battle/prefabs/[uc]dynamicabilities.ab`)는 `_effectSettings`로 `map_v079_dikuai01`을 그 칸에 한 번(`castedTimeThreshold` 1, `_dontCreateNewEffectWhenCastedTimesSame`) 깔고 리스너가 남는 동안 둔다(`_fixClearOnEnd`) — 이 모드에서는 전투 끝까지. 이펙트는 CN `map.ab`의 정적 바닥 메시 다섯 장(클립 없음, 이미 `map` 묶음으로 뽑아 둠 — 아래 「규정 액티브 전략의 표식·칸 이펙트」). 스킬 중 2배 범위 능력 `act3autochess_bond_sargon_range`(`AuraAbility`, 버프 템플릿 `empty`)에는 이펙트가 없다. 렌더는 시뮬 `zone` `sargonSand`마다 그 칸에 하나를 전투 끝까지 깔고 대체 장판은 안 그린다(`fxgame.js sargonSandFx`); 뽑은 것이 없으면 대체 장판(아래 「전투 끝까지 남는 바닥」). 확인: `test/render/ac-boss-fx.test.js` 「萨尔贡 6's 流沙」(칸마다 하나, 대체 그림 없음; 연결을 빼면 실패)·`ac-boss-fx-bare.test.js`(추출물 없으면 대체 그림). [화면 미확인: 칸 위 높이·크기를 아레나·실제 판에서 안 봄]

전투 끝까지 남는 바닥(2026-11-16, 플레이어 제보 「갑자기 맵이 번쩍하더니 사르곤 장판이 다 없어짐」): 시뮬은 `zone`을 칸을 깔 때 한 번만 보내므로, 렌더가 그 바닥을 한 번 잃으면 다시 깔 근거가 없었다. 잃는 길은 셋이었다 — ① 오래 남는 이펙트 상한(`liveOverCap`, `MAX_LASTING` 48)이 가장 오래된 것부터 끄는데 바닥이 고정(`pinned`)이 아니어서, 스킬이 한꺼번에 몰리면 맨 먼저 깔린 바닥들이 꺼졌다; ② 전투 화면 재진입(`app.js enterBattle`: 팀원 보드를 보고 돌아올 때, 재동기화, 숨긴 탭의 밀린 사건이 넘칠 때)이 이펙트 층을 비웠다; ③ WebGL 컨텍스트를 잃으면(3D 보드가 2D로 바뀌었다 다시 지어지는 「번쩍」) 이펙트 층이 내려가 공식 바닥이 다 사라지고, 이미 깔린 칸에는 대체 장판도 안 나왔다. 지금은 렌더가 전투의 모래 늪 칸을 기록으로 들고(`fxgame.js sandFloors`) 바닥을 고정으로 깔며, 재진입 때는 전투 메타 `sand`(`Battle.fieldMeta`, `sargon.js sandView`: 지금까지 깐 칸 `[[x, y]]`)로 다시 깔고(`setSargonSand`), 층이 내려가거나 품질이 낮음이거나 바닥이 안 뽑혔으면 칸마다 대체 장판을 키로 하나씩 그린다(`standIn`, 공식 바닥이 돌아오면 사라짐). `zone` `sargonSand`는 품질·목록과 관계없이 늘 이펙트 층이 맡는다. 시뮬 규칙(둔화·속박·피해)은 바뀌지 않았다 — 칸 목록은 처음부터 전투 끝까지 남았다. 한계: 대체 장판은 `fx/zones.js`의 장판 상한(24)을 다른 장판과 함께 쓴다.
  재발 방지: `test/render/ac-boss-fx.test.js` 「萨尔贡 6's 流沙 floors last the battle」(고정·재진입 뒤 다시 깖·품질 낮음의 대체 장판 — 셋을 하나씩 되돌리면 실패)·`ac-boss-fx-bare.test.js`(추출물 없으면 기록에서 대체 장판)

모래 늪에 든 적의 표식(2026-11-14, 관리자의 공식 화면: 적 머리 위 »⌛«): `[tile_buff][slow]`는 공용 템플릿 `slow_down`으로 `[tile_buff][slow_down]`을 걸고, `slow_down`이 만드는 `{0}[internal]`의 `overrideEffectKey`가 `common_slow_01`이다(CN `battle/prefabs/effects/common.ab`, `_spawnLocation` 4 머리, 루프, 텍스처 `UI_slow_01` — 공식 클라에서 확인). 그래서 이 둔화는 일반 둔화의 발밑 `buff_slowdown`이 아니라 머리 위 모래시계다. 5초마다의 束缚 `[tile_buff][unmovable]`(`[mag_damage]`의 `CreateBuff`)도 `overrideEffectKey` `common_unmovable_01`(`_spawnLocation` 1 발, 루프)을 단다 — 우리 束缚는 적용자 없는 상태라 전에는 아무것도 안 그렸다. 시뮬은 두 상태에 그 클라 버프 키를 `fxTag`로 싣고(`sargon.js SAND_SLOW_FX`·`SAND_BIND_FX`, 그림만 — 규칙 없음), 렌더는 `fxstatus.js HINT_FX`로 그 프리팹을 그 프리팹의 자리에 그린다. 힌트는 적용자 표(`SOURCE_FX`)보다 먼저 본다 — 적용자 없는 束缚는 그 표에서 「그림 없음」이 되기 때문. 두 프리팹은 `common` 묶음에 CN으로 뽑음. 규정 표에서 `slow_down` 템플릿을 쓰는 것은 이것 하나라 다른 둔화는 그대로다. 확인: `test/render/status-buff-fx.test.js` 「萨尔贡 6's 流沙」·`test/content/bonds_act3.test.js` 「규정 萨尔贡 6」(실제 맹약의 상태 사건에 두 키) — 힌트 순서·시뮬 `fxTag`를 하나씩 되돌리면 실패. 한계: 상태 사건은 같은 상태의 첫 버프만 내므로, 다른 둔화가 먼저 걸린 적이 늪에 들면 머리 표식이 안 나오고, 늪 둔화가 먼저인 적에게 다른 둔화가 겹친 채 늪을 나가면 그 둔화가 끝날 때까지 표식이 남는다(같은 엔진 길의 다른 `fxTag` 상태와 같음). [화면 미확인: 머리 위 높이·크기]

## 규정 살카즈 후예 무리 (2026-11-11, 공식 클라에서 확인)

규정의 REBORN 무리(sim.md 「규정 적·보스」 살카즈 후예 무리, `content/enemies/reborn.js`)의 그림. 바인딩은 전부터 있었고(EN `battle/enm_pfb_10`·`_14`, 이펙트 `pkgrps/btl_pfb_fx_enemy_3`·`_4`), 시뮬이 공식 능력 대신 내는 fx를 렌더가 그 이펙트로 받는다.
- **살카즈 후예 폭격자·파멸자(`enemy_1361_dthrow`·`_2`)의 탄**: `projectile_enemy_dthrow`(`ParacurveMovement` `_delayAfterReached`, `_delayTime` 4)는 떨어진 자리에 놓였다가 멈출 때 터진다. 닿을 때 `_effectsWhenReached` `enemy_dthrow_attack_fire_ground`가 그 자리에 깔려 멈출 때 지워지고(`_clearReachedEffectWhenStop`), 멈출 때 `_effectsWhenStop` `enemy_dthrow_attack_fire_explode`가 그 자리에, 터짐이 맞힌 유닛마다 `_effectsWhenHit` `enemy_dthrow_attack_hit`(`HitBehaviour` `_onlyCheckHitWhenStop`). 시뮬은 떨어질 때 fx `telegraph` {`kind: 'dthrowShell'`, `id`, `dur`}, 4초 뒤 그 자리에 `explode`와 그 틱의 피해를 낸다. 렌더는 `telegraph`에 바닥 불, `explode`에 그것을 끄고 터짐, 그 틱에 그 폭격자가 준 피해마다 타격을 틀고 대체 원·폭발은 안 그린다(`fxgame.js dshellFx`·`dshellBlast`·`dblastHit`). 날아가는 꼬리는 그 공격의 'atk'(시뮬이 그 공격의 타격을 지우므로 날아가 닿을 때는 아무것도 안 틈). 바인딩이 투사체의 `_effectsWhenStop`을 `stop`으로 렌더 표에 넘긴다(`enemy_bindings.py` — 지금 이것 하나뿐).
- **살카즈 후예 원한자·분노자(`enemy_1226_dklord`·`_2`)**: `GlobalAuraAbility` `enemy_dklord_aura`가 재생 조물마다 원한자 자신에게(`_buffOwner` BUFF_SOURCE) `enemy_dklord_atk`를 하나씩 쌓고, `ON_BUFF_LATE_ENABLE`이 2개 넘으면 `ememy_dklord_atk[effect_1]`(`enemy_dklord_buff_01`), 5개부터 `[effect_2]`(`_02`)도, `ON_BUFF_FINISH`가 5개 밑이면 `[effect_2]`, 2개 이하면 `[effect_1]`을 끈다(쌓임 수는 상한 없음 — 공격력 상한 `max_valid_stack_cnt` 6과 따로). 렌더는 시뮬 상태 `ab:dklord`가 있는 원한자에게 같은 필드의 살아 있는 재생 조물 수로 그 둘을 고른다(`fxstatus.js COUNTED_TAGS`) — 상태 사건은 버프가 처음 붙을 때만 나가 시뮬의 `fxTag`로는 수가 바뀌는 것을 못 알린다.
- **살카즈 후예 보급차(`enemy_1224_dsuply`·`_2`)**: `enemy_dsuply_buff_01`은 보급차 자신의 상시 버프(`Talent/aura` `_passiveBuffs` `enemy_dsuply_t[effect]`)라 전부터 등장 때 그려진다(렌더 표 `aura`). 받는 재생 조물 쪽 `enemy_dsuply_t[attr_buff]`에는 이펙트가 없다.
- **재생 조물 등장**: 쓰러진 후예가 부르는 재생 조물(생귀나르의 손길 `enemy_1220_dzoms`·생귀나르의 축복 `enemy_1221_dzomg` 등)은 자기 프리팹의 `_startEffect`(`enemy_dzoms_born_01`·`enemy_dzomg_born_01`)로 등장한다 — 전부터 그 'spawn'에 틀었고, 부모 자리의 대체 소환 그림(fx `summon`)이 겹쳐 그려지던 것을 끈다: 소환된 적의 렌더 표에 뽑힌 `start`가 있으면 `summon`은 그리지 않는다(`fxgame.js esummonBorn`, 모든 적 소환에 같음). 쓰러진 뒤 늦게 나오는 소환(2026-11-26 확인: 후예의 `delay` 1초, 사망 소환 템플릿 `enemy_dead_spawn`의 0–0.7초, 웨이브 캐스터 쾌속정의 0.8초, 변이된 샌드비스트 등의 분열 0.2초 — sim.md 「사망 소환물의 자리」)의 `summon`이 올 때도 부모의 화면 객체는 아직 누워 있다: 부모들의 `Die` 클립(0.733–1.333초)이 그 지연보다 길고, 클립과 지연이 같은 재생 배율로 흐르며 그 뒤 0.55초 사라짐이 더 붙는다. 그래도 객체가 없을 때(막 들어온 필드 등) 소환된 적의 `start`·`born`은 부모 없이 읽어 대체 그림을 끈다 — 부모의 바인딩이 있어야 하는 것은 분열의 이펙트(`esplitFx`)뿐. 지금 늦게 나오는 사망 소환물 가운데 `start`·`born`이 있는 것은 재생 조물과 분열로 나오는 오리지뉴턴트 생물·오리지뉴턴트 악성 종양뿐이고, 모룽 등 사망 소환 재능의 목제 인장(`enemy_1196_msfyin`) 무리와 쾌속정의 웨이브 캐스터는 프리팹에 등장 이펙트가 없어 쓰러진 자리(시뮬 사건의 x·y)에 대체 소환 그림이 나간다.
- **살카즈 후예 처벌자·징벌자(`enemy_1362_dfat`·`_2`)의 기절 공격**(2026-11-12): 시뮬이 `Skills/StunAttack`을 자기 `Skill` 클립으로 시전한다(sim.md 같은 무리). 준비 표시는 그 능력의 `ReadyEnemySkillEffect` — 틱마다 표시가 없고 스킬이 준비됐으면 `_effect` `enemy_dfat_skill_hint`를 주인에게 만들고, 시전이 끝날 때(`OnCastFinish`)와 떨어질 때(`OnDetach`, 쓰러짐) 지운다; 시전 시작에 지우는 것은 `_stopBeforeCast`일 때뿐인데 이 프리팹은 0(공식 클라에서 확인). 렌더는 fx `enemySkillReady` on 1(SP가 찰 때)부터 on 0(시전 끝이나 끊길 때)까지 붙이고, 쓰러지면 주인의 붙은 이펙트와 함께 끈다(`fxgame.js ereadyFx`; 바인딩 추출이 그 클래스의 `_effect`를 스킬 칸 `ready`로 — 같은 클래스를 가진 다른 적 다섯 — 분쇄돌격병·리더 `stuncombat`, 선원·갑판장 `stuncombat`, 아머레스 유니온 숙청소대 `PowerAttack` — 도 2026-12-13부터 시뮬이 같은 신호를 냄: `content/enemies/archetypes.js spSkill`, sim.md 「적 스킬 = 일반 공격 차례」 공격으로 차는 SP 스킬; 숙청소대는 `_stopBeforeCast` 1이라 렌더가 시전 시작에 지움 — 바인딩 `readyEarly`) [화면 미확인]. 시전 이펙트 `enemy_dfat_skill_start_01`은 `ON_SPELL_ON`(opt `s` 4)이라 시전 시작(`enemySkill`)이 아니라 타격 순간 — 시뮬의 `explode` `dfatStun`(0.567초) — 에 틀고, 그 폭발에는 대체 그림이 없으며, 맞은 유닛에는 스킬의 `_hitEffects` `enemy_dfat_skill_hit`(일반 적 스킬 타격 길, `SPELL_BLASTS`). 확인: `test/render/dfat-fx.test.js`(실제 규정 키트의 사건, 연결 셋을 되돌리면 실패). 모델은 `enemySkill` StunAttack에서 `Skill` 클립(1.6초)을 한 번 튼다 — 전에는 시뮬이 그 클립으로 시전해도 모델은 서 있었다(데이터 `skillCast.*.clip`, render.md 「적 스킬의 한 클립」 — 2026-12-10까지 손 표 `ESKILL_CLIPS`, `test/render/eskill-clip.test.js`). [화면 미확인]
- 확인: `test/render/reborn-fx.test.js`(폭격자·소환은 실제 규정 키트로 돌린 시뮬 사건을 견본 바인딩 렌더 층에 넣어, 원한자는 조물 0–8개). 렌더 연결 넷(사건 받기·터짐 타격·원한자 수·소환)을 하나씩 되돌려 모두 실패 확인. 소환자 객체가 없는 늦은 `summon`(2026-11-26)도 같은 시험 — 부모를 요구하던 옛 `esummonBorn`으로 되돌리면 실패. [화면 미확인: 아레나·실제 판에서 안 봄 — 바닥 불이 4초 동안 이어지는지(루프), 터짐 높이]

## 규정 재생 무리 (2026-11-11, 공식 클라에서 확인)

규정의 나머지 REBORN 무리(sim.md 「규정 적·보스」, `content/enemies/reborn.js`)의 그림. 프리팹은 EN `battle/enm_pfb_7`·`_17`·`_6`, 이펙트 `pkgrps/btl_pfb_fx_enemy_3`·`_6`·`_10`·`_13`, 자식의 등장 `plasm`·`tumor` 묶음.
- **변이된 샌드비스트·변이된 바위 거미·변이된 거대 바위 거미의 분열**: 재능 버프 템플릿 `deathrattle_sum[walk_only]`(`ON_OWNER_KILLED`)이 부르는 유닛마다 쓰러진 자기에게 `CreateEffect`(`enemy_sbeast_skill_start`·`enemy_sarchn_skill_start`·`enemy_harchn_skill_start`)와 자기(GROUND)에서 그 유닛으로 `EmitProjectile`(`projectile_enemy_sbeast` 등, 꼬리 `enemy_sbeast_skill_trail`)을 한다 — 두 키는 그 버프의 블랙보드 문자열이다. 바인딩이 그 효과를 스킬의 `summon`으로(투사체는 전부터 `proj`), 자식의 `born_effect` 버프(오리지뉴턴트 생물·악성 종양 — 블랙보드의 `plasm_birth_01_start`·`tumor_birth_01_start`, 등장 때 `CreateEffect`)를 렌더 표의 `born`으로 넘긴다(`enemy_bindings.py`, 뽑지 않았던 다섯 이펙트도 이번에 추출). 렌더는 시뮬 fx `summon`(그 짐승 `id`, 자식 `key` — `splitOnDeath`) 때 그 자리에 자식 수만큼 `summon`, 그 틱에 태어난 자식마다 꼬리를 날리고 대체 소환 그림은 안 그리며(`fxgame.js esplitFx`), 자식은 태어날 때 `born`을 튼다(`flushEnemyBirths`). 꼬리는 자식이 이미 선 뒤 날린다(공식 클라에서 확인, 2026-11-12): 소환 노드 `SummonEnemiesFollowMyRoute`는 `_useRandomDelay`가 켜졌을 때만 `_randomDelayRange`(여기 0.5)로 늦추는데 이 템플릿은 꺼져 있어 지연 없이 부르고, 뒤의 `EmitProjectile` `_ev` ON_REACHED_TARGET은 그 투사체에 등록한 `_actions`를 닿을 때 돌리는 자리인데 이 템플릿에는 `_actions`가 없다 — 꼬리는 그림뿐이고 자식의 등장과 묶이지 않는다. (자식의 등장 대기 `_delayToBorn`은 모든 적의 규칙이라 따로 — sim.md 살카즈 후예 무리.)
- **블러드보일 정예 기사단원(`enemy_1103_wdkght_2`)**: 같은 편 적이 쓰러질 때마다(`enemy_wdkght_t` `ON_OWNER_KILLED`) 그에게 `wdkght_t[enhance]`(`overrideEffectKey` `enemy_wdkght_skill_01_buff`)가 쌓인다 — 시뮬 `ab:wdkght`가 그 키를 `fxTag`로 실어 상태 경로가 바인딩으로 그린다. 쌓임이 `max_stack_cnt`에 닿는 그 처치의 `wdkght_t[effect]`(`enemy_wdkght_skill_01_start_03`)는 시뮬이 그 처치에 `ab:wdkghtFull`(`fxTag` `buff:wdkght_t[effect]`)을 걸어 같은 상태 경로로 그린다(2026-11-12, `test/render/act3-reborn-buff-fx.test.js` — 실제 키트, 열 번째 처치부터).
- **블레이드헬멧 견습 기사단원(`enemy_1104_lfkght`)·「좌완의 기사」 타이터스 토폴라의 약화**: `lfkght_s[weaken]`(`overrideEffectKey` `wind_buff_01`)을 오퍼레이터 위에 — 시뮬 버프가 그 견습 기사단원을 출처로, 그 키를 `fxTag`로 싣고 상태 경로가 출처 적의 바인딩으로 그 오퍼레이터에게 그린다. 이때 찾은 것: 앱의 `statusSource`는 출처를 fx 코드로만 넘겨, 적이 아군에게 거는 버프를 그 적의 바인딩으로 찾는 길(정체의 고치 `acweb[vfx]`, 11-10)이 실제 화면에서는 출처 유닛을 못 찾았다 — 출처 유닛 id(`id`)를 같이 싣고 그것으로 찾는다(`fxstatus.js`). 부활(`RebornTalent`)의 `enemy_lfkght_skill_02_start`는 전부터 일반 부활 경로.
- **온핵의 사육자·이형의 사육자(`enemy_1437_dsfull`·`_2`)의 자식**: `dsfull_tr_1[derived][n]`이 쓰러질 때 부른 바다 괴물에게 `dsfull_tr_1[speed_up]`(`overrideEffectKey` `enemy_dsfull_buff_03`, 발밑 루프)을 건다 — 시뮬 `ab:dsfullSpeed`를 상태 표로(`fxstatus.js KEY_FX`, 이펙트는 `pfx_enemy_3`에 더 뽑음; 적 템플릿이 거는 것이라 바인딩 표 밖 — `fx-bindings` KNOWN). 사육자 자신의 `enemy_dsfull_buff_01`/`_04`(어느 괴물을 낳을지)는 공식처럼 `ON_BUFF_START`(등장 때)에 굴린 `ab:dsfullDerived`(`fxTag` `buff:dsfull_tr_1[derived][n]`)가 상태 경로로 그린다 — [1] `_01`, [2] `_04`, [3] 없음(2026-11-12, `test/render/act3-reborn-buff-fx.test.js` — 실제 키트, 굴림을 정해 셋 다: 2026-12-02 표부터 [1]의 `0.prob1`이 0이라 시드로는 안 나옴). 사망 이펙트 `enemy_dsfull_die_01`은 전부터 프리팹 `_deadEffect`.
- **복핵의 해류사자(`enemy_1438_dspred`)의 갑각 먹기**(2026-11-12): 스킬 `1`(`AnimatedActionToTargetAbility` `_animKey` Skill, `_timeMode` 1)은 fx `enemySkill` `1`에서 `Skill` 클립(2.6초)을 한 번(데이터 `skillCast.*.clip`, render.md 「적 스킬의 한 클립」 — 2026-12-10까지 손 표). 클립 끝에 먹으면 모드 `1` — 프리팹 모드의 `SimpleUnitAnimatorHooker`(Idle·Default·Move·Die·Attack → `B_*`), `SwitchMode`라 전환 클립 없음: 시뮬이 `setForm` `1`(fx `phase`)을 같이 내고 렌더가 `FORMS`의 `B_*` 세트로(대체 연기 없음), 효과 층은 `FORM_MODES`로 바인딩의 모드 `1`(근접 타격 `enemy_dspred_attack_hit_02` — 바인딩은 훅 전 이름 `Attack`을 적어 클립으로는 못 찾음). 영구 `dspred_tr_1[attribute]`의 `enemy_dspred_buff_01`은 상태 `fxTag`로 그 위에.
- **원핵의 악생자·이형의 악생자(`enemy_1439_dslntf`·`_2`)**(2026-11-12): 임전(`dslntf_tr_1`)의 `SwitchMode` 1 — 모드 `1`의 훅(Move → `Skill_Move`, Idle → `Skill_Idle`, Die 그대로)과 Combat `Skill_Attack`, 전환 클립 없음: 시뮬 `setForm` `1` → `FORMS`(`Skill_Begin`은 이 모드 전환이 틀지 않음). 같은 순간의 `dslntf_tr_1[aura_effect]`(`overrideEffectKey` `enemy_dslntf_buff_03`)는 시뮬 `ab:combat`의 `fxTag`로 그 위에. 증식 갑각을 부술 때 `dslntf_s_1[block]`의 `CreateEffect` `enemy_dslntf_buff_02`(`_targetType` BUFF_SOURCE = 악생자, 3초 한 번)는 fx `kitHit` `dslntf:break` 순간 그 악생자에게(`fxgame.js EKIT_HIT_FX` — kitHit 키 → 바인딩 `buffFx`의 버프, 이번에 `pfx_enemy_4`에 뽑음). 확인: `test/render/act3-shell-fx.test.js`(실제 키트, 연결 여덟을 하나씩 되돌리면 실패). 증식 갑각 자체는 공식 모델(render.md 「증식 갑각 모델」). [화면 미확인]
- 확인: `test/render/reborn-fx.test.js`(분열·기사단·사육자 자식은 실제 규정 키트의 사건을 앱의 상태 경로 `statusSource`로), `ac-boss-fx`·`status-buff-fx`(출처 `id`). 연결 여섯(분열·자식 등장·정예 `fxTag`·견습 출처·`bySrc` id·사육자 자식 상태)을 하나씩 되돌려 모두 실패 확인. 시뮬은 필드만 더해 golden 전부 그대로. [화면 미확인: 아레나·실제 판에서 안 봄]

## 규정 정예 무리 (2026-11-11, 공식 클라에서 확인)

규정의 정예(CRITIC) 빙원 가드·마테오·패스파인더 무리(sim.md 「규정 적·보스」 정예, `content/enemies/critic.js`)의 그림. 바인딩은 전부터 있었고(EN `battle/enm_pfb_9`·`_10`·`_16`, 이펙트 `pkgrps/btl_pfb_fx_enemy_0`·`_1`·`_6`), 시뮬이 공식 투사체 대신 내는 fx를 렌더가 그 투사체의 이펙트로 받는다. 시전 이펙트(`enemySkill` → 그 능력의 `_castEffects`)와 석궁·폭탄의 꼬리(`enemyShot`)는 전부터 일반 적 스킬 길로 그려졌다.
- **빙원 가드·빙원 가디언(`enemy_1191_krgrg`·`_2`)이 쓰러질 때**: `projectile_enemy_krgrg`가 쓰러진 자리에 나타나 수명(1.2초)이 끝날 때 친다. 나타날 때 그 투사체의 `_effectsToTargetWhenStart`(`enemy_krgrg_die_start`·`_start_02`, 2.5초짜리 한 번)가 그 자리에, 칠 때 `_effectsWhenHit`(`enemy_krgrg_die_hit`)가 맞은 유닛마다. 시뮬의 `telegraph` {`kind: 'deathBoom'`, `id`, `ability: 'Boom'`}에 앞의 둘, 1.2초 뒤 `explode`(같은 `id`·자리)는 받기만 하고 그 틱에 그 적이 준 피해마다 타격을 튼다 — 그때는 적의 보기(view)가 없어 나타날 때 기록해 둔다(`fxgame.js eprojTelegraph` → `dshellBlast`·`dblastHit`, 살카즈 후예 폭격자의 탄과 같은 기록). 대체 원·폭발은 안 그린다. 한기·동결은 전부터 상태 표(`buff_cold`, 적은 `buff_frozen_to_enemy`).
- **마테오의 근위병(`enemy_1409_bdguad_2`)·용맹한 척탄병(`enemy_1405_boomer_2`)의 폭탄**: `projectile_enemy_bdguad`·`projectile_enemy_boomer`(FIXED_DIRECTION, `BoomerHitBehaviour`)는 처음 닿은 자리에서 터진다 — 그 `_effectsWhenReached`(`enemy_bdguad_skill_01_hit`·`enemy_boomer_skill_hit`)가 그 자리에 한 번. 시뮬 `explode` {`kind: 'bomb'`, `id`}에 그것을 틀고, 그 틱에 터짐이 준 피해에는 투사체의 `_effectsWhenHit`만(둘 다 없음) — 전에는 대체 폭발에 더해 맞은 유닛마다 터짐 이펙트를 또 틀었다(`fxgame.js eshotBlast`). 어느 투사체인지는 그 적이 쓰는 능력(`enemySkill` `CrossBomb`·`Bomb`)의 것, 없으면 그 모드의 탄.
- **패스파인더 진지 파괴자(`enemy_1216_cansld`)의 포탄**: 착탄(`projectile_enemy_cansld`의 `_effectsWhenReached` `enemy_cansld_skill_01_hit`)은 전부터 그 탄이 닿을 때 그려졌고, 3 × 3 상자 `explode` {`kind: 'cansld'`}는 이제 받기만 한다(대체 상자 없음, 그 틱의 피해에 기본 모드 근접 타격도 없음).
- **패스파인더 셋의 `HeadShot` 모드·척탄병의 `Light` 모드**: 시뮬이 모드를 바꿀 때 내는 fx `phase` {`form`}을 렌더가 모델 형태(`render/units.js FORMS`)와 이펙트 모드(`fxgame.js FORM_MODES`)로 받는다. 진지 파괴자·전달자의 `HeadShot`은 공격 클립 `Attack_B`(시뮬도 그 클립으로 잰다 — `enemies.json attackAnim.modes.HeadShot`), 스나이퍼는 같은 `Attack` 클립이라 이펙트만 바뀐다(`enemy_*_skill_01_start` 시전, HeadShot 탄). 전에는 렌더가 모드를 몰라 진지 파괴자가 `HeadShot` 탄을 쏘며 `Attack_A`를 휘두르고 기본 모드의 근접 시전·타격 이펙트를 냈다. 척탄병의 `Light`는 `Idle_2`·`Move_2`·`Die_2`·`Attack_2`(공격 이펙트는 기본 모드와 같음).
- **전선 개척자(`enemy_1406_chghmr`)의 표식**: 재능 `enemy_chghmr_t`가 주는 `enemy_chghmr_damage_up[mark]`(나올 때·저지가 풀릴 때마다, 표식이 없으면)의 `overrideEffectKey`가 `enemy_chghmr_buff` — 표식이 있는 동안 그 이펙트가 서고, `PowerHit`의 공격 이벤트에서 표식과 함께 진다. 시뮬이 표식을 상태 `ab:chghmrMark`(`fxTag` `buff:enemy_chghmr_damage_up[mark]`)로 싣고 상태 경로가 바인딩 `buffFx`로 그린다(`fxstatus.js`, 재생 무리의 정예 기사단원과 같은 길). `PowerHit` 동안의 공격력 버프 `enemy_chghmr_buff`(`BuffToOwnerDuringAbility`, 템플릿 `empty`)에는 이펙트가 없다 — 버프의 이펙트는 그 버프의 `overrideEffectKey`, 없으면 템플릿의 `effectKey`(공식 클라에서 확인)인데 둘 다 비었고, 버프 키가 이펙트 이름과 같을 뿐이다.
- **악단 무리(잔당 악단·위치킹 악단 호르니스트·클라리네티스트·드러머, `enemy_1373_ltnhor`·`1375_ltnclr`·`1376_ltndru`와 `_2`)**: 이 모드에서는 변주(`act29side`)가 켜지지 않아 장식 버프만 선다 — 시뮬 상태의 `fxTag` `buff:enemy_act29side[enthu_fx_deco_only]`(호르니스트·드러머, `common_radical_01`)·`[depressed_fx_deco_only]`(클라리네티스트, `common_gloomyl_01`)를 바인딩 `buffFx`로. 드러머의 `aoeAttack` 폭발(`enemy_ltndru[AOE]`의 `AOEDamage`)은 `_createEffect` 거짓·`_hitEffectKey` 없음이라 이펙트가 없고 그 능력의 시전 이펙트(`enemy_ltndru_attack_ap_start_01`·`_02` 파동)가 그 그림이다 — 시뮬 `explode` {`kind: 'ltndruAoe'`, `ability`}는 받기만 한다(`fxgame.js CAST_BLASTS`, 대체 원 없음). 호르니스트의 두 대상 탄은 일반 `enemyShot` 길(`projectile_enemy_ltnhor`; 이번에 따로 시험하지 않음).
- **투석기 무리 — 투석기·유탄포(`enemy_1388_wingnt`·`_2`)**(2026-11-12): 첫 공격의 눈덩이 `projectile_enemy_wingnt`(PARACURVE)는 전부터 일반 탄 길로 꼬리(`enemy_wingnt_attack_01_trail`)가 날고 대상에 닿을 때 `_effectsWhenReached`(`enemy_wingnt_attack_01_hit`)가 섰다. 십자 피해의 시뮬 `explode` {`kind: 'wingnt'`, `tiles: 'plus'`}는 이제 받기만 한다(대체 십자 없음, `fxgame.js SHOT_BLASTS`) — 다만 날아가는 동안 대상이 쓰러졌으면(`_alwaysHitTraceTargetInTheEnd`: 그래도 떨어진다) 착탄 이펙트를 그 자리에 튼다(대상 위 착탄은 대상이 없어 안 섰으므로). 던진 뒤의 `Normal` 모드(`SwitchMode`, 상태 기계 재시작 없음)는 시뮬 fx `phase` {`form: 'Normal'`}을 모델 형태 `B_Idle`·`B_Move`·`B_Die`·`B_Attack`(`render/units.js FORMS`, 시뮬도 `B_Attack`으로 잰다 — `enemies.json attackAnim.modes.Normal`)과 이펙트 모드 `Normal`(`fxgame.js FORM_MODES`: 근접 시전 `enemy_wingnt_attack_02_start`·타격 `_02_hit`)로 받는다. 모드 전환 자체의 이펙트는 없다(그 `phase`에 사라짐 연기 안 그림 — `fx/kinds.js SILENT_PHASES`).
- **제트 캐니스터·붐 캐니스터(`enemy_1385_winbom`·`_2`)가 쓰러질 때**: `projectile_enemy_winbom`이 쓰러진 자리에 나타나 1초 뒤 친다 — 빙원 가드와 같은 길(`telegraph`·`explode` `ability: 'Boom'` → 그 투사체의 `_effectsToTargetWhenStart` `enemy_winbom_die_01`이 그 자리에, 대체 원·폭발 없음). 따로 연결한 것은 없고 이번에 시험으로 고정했다. 그 `enemy_winbom_t[extinguish]`의 사건 이펙트(`enemy_winbom_die_01_start`, 긴급 난방기 끄기)는 규정에 그 장치가 없어 안 씀. 4초 채널 공격(`Skills/Flame`의 `ThreePartChannelingAnimation`, 2026-11-12): 시뮬이 채널마다 fx `enemySkill` { ability `Flame`, `dur` 4, `tgt` 대상 }을 내고, 렌더가 그 길이에 세 클립을 맞춘다 — 시작·끝은 제 속도, 루프가 나머지(`UpdatePlaybackSpeed`: 능력 시간 4초 ≥ 시작 0.6 + 끝 0.267이면 배율 1·루프 3.133초; 공식 클라에서 확인, INDEX 「민트 S2 일찍 끝남」). 세트는 시전 때 방향으로(`_GetAnimBundle`: 아래면 `_down` `Skill_Down_*`, 위면 `_up` `Skill_Up_*`, 아니면 `_default` `Attack_*`) — 세트를 고르는 값은 몸 방향 `Entity.direction`이고, 적의 얼굴이 돌 때 같이 돈다(2026-11-12, 공식 클라에서 확인): `Flame`의 `_faceToTarget` 1 → `Entity.FaceToTarget`(대상까지 0.2칸 넘을 때만) → `FaceTo` → `Enemy.OnFaceChanged`(기절 중이 아니면) → `SetBodyDirectionWithPolicy` — 프리팹에 `_bodyDirectionPolicy`가 없어 기본 `DEFAULT_FOUR_WAYS` → `MapUtil.ParseDirection`(네 방향과의 내적이 가장 큰 쪽, 같으면 위·오른쪽·아래·왼쪽 차례의 앞). 길을 걸을 때도 `Enemy._MoveByCursor`가 다음 방향으로 `FaceTo`한다(다음 지점이 0.25칸 넘게 남았을 때). 렌더: 대상 쪽 축(`units.js faceWay`, 시뮬의 직격 총구 `muzzleAt`과 같은 규칙), 대상이 0.2칸 안이면 그 전 방향 — 마지막으로 걸은 쪽(보기 속도의 축, `UnitView.moveWay`)이나 지난 채널이 본 쪽. 데이터 `attackAnim.chan`(그때는 손 표 `ESKILL_CLIPS`, 채널 값은 { begin, loop, end, down, up }), `SpineActor.chant`; 채널 중 타격은 공격 클립을 다시 틀지 않고 기절·쓰러짐이 끊는다. 전에는 휘두르기 하나라 `Attack_Loop`를 한 번 틀고 섰다. 확인: `test/render/eskill-clip.test.js`(실제 키트, 옆·아래 대상; 0.2칸 안 대상은 걸은 쪽·지난 채널 쪽, 대각선은 위). [화면 미확인]
- **영혼의 유해 무리 — 마력이 주입된 영혼의 유해·순수한 그림자 영혼의 유해(`enemy_1431_lrmzrd`·`_2`)와 응집된 영혼의 잔해·분산된 영혼의 잔해(`enemy_1429_lrwzrd`·`_2`)**(2026-11-12; 시뮬 sim.md 「규정 적·보스」 정예 영혼의 유해 무리, 이펙트 `pkgrps/btl_pfb_fx_enemy_6`, 장식은 `_2`):
  - 영혼 수 장식: 둘 다 `Common/Effect`의 `enemy_lrmzrd[fx_ctrl]`·`enemy_lrwzrd[fx_ctrl]`(0.3초마다)이 `soulBuff` 중첩 1·2·3 이상에서 `enemy_v050[fx][stack_1]`·`_2`·`_3`(각 `overrideEffectKey` `enemy_common_soul_01`·`_02`·`_03`)을 하나씩 만들어 두고 수가 그 아래로 내려가면 끝낸다 — 영혼 n개면 `soul_01`~`soul_0n`이 함께 선다(누적; 버프 템플릿, 공식 클라에서 확인). 시뮬은 영혼을 숨은 버프로만 들고 상태로 보내지 않으므로, 렌더가 영혼 수를 바꾸는 세 신호로 센다: `capture` {`n`: 잡은 뒤의 수}, `orbit`(하나 씀), `laser`(전부 씀) — 시뮬에서 수가 바뀌는 곳은 이 셋뿐이다(`critic.js soulHolder`). 센 수로 상태 경로가 바인딩 `buffFx`의 그 셋을 그린다(`fxgame.js soulFx` → 보기의 `_fxSouls`, `fxstatus.js SOUL_TAGS`).
  - 유해의 화염구: `orbit` {`n`, `key`, `r`, `ang`, `speed`}에 그 투사체 `projectile_enemy_lrmzrd`의 `_mainEffect`(`enemy_Irmzrd_buff_01`, 반복 입자)를 띄워 시전자 위치(뿌리) + 반경 `r` 0.9에서 초당 `speed` 50도 반시계로 돌린다(`RotateAroundMovement.OnTick`: 위치 = 추적 대상의 월드 위치 + 방향 × `_projectileAroundRadius`, 그다음 지도 앞축 둘레로 `_aroundSpeed`도 — 공식 클라에서 확인), 시전자가 움직이면 따라간다. `orbitEnd` {`n`, `tgt`}에 멈춘 투사체처럼 끝내고(`finishShot`), 맞힌 유닛이 있으면 그 `_effectsWhenHit` `enemy_Irmzrd_skill_hit_01`을 그 유닛에. 시전 이펙트(`enemy_Irmzrd_skill_start_01`)는 전부터 `enemySkill` `summonFireball` 길.
  - 잔해의 레이저: `laser` {`to`, `key`}에 그 투사체(`projectile_enemy_lrwzrd_right`·`_left`·`_up`·`_down`, 모두 같은 이펙트)의 `PositionBasedLineRenderer` `_mainEffect`(`enemy_lrwzrd_skill_line_01`, 월드 좌표 LineRenderer 다섯)를 띄워 두 점을 정한다 — 공식은 첫 점 = 시작 위치 + 총구 오프셋(`_useMuzzlePointOffset`: 총구 − 주인 위치, 방향에 따라 `_extraOffsetLeft`·`_Right` x ±0.05, `_startWorldOffset` y −0.1), 끝 점 = 투사체 몸(HARPOON 초속 1000이라 곧 지도 끝) + 같은 오프셋(`PositionBasedLineRenderer.Init`·`_ApplyLineRenderPositions`, 공식 클라에서 확인). 우리는 첫 점을 시전자의 총구, 끝 점을 시뮬의 `to`(지도 끝)에 총구 높이로 두고 몇 백분의 일 칸짜리 오프셋은 뺐다. `laserEnd`(시전이 끝나거나 끊길 때)에 끝낸다. 레이저가 칠 때마다 `Laser` 스킬의 `_effectsWhenHit` `enemy_lrwzrd_skill_hit_02`는 전부터 일반 적 스킬 타격 길. 투사체가 끝에 닿으면 공식은 끝 점에 `_endWorldOffsetWhenNotHit`(y 100)을 더한다: HARPOON은 `_stayWhenReached`여도 틱마다 닿음을 검사하고(`HarpoonMovement.OnTick` — 그 값은 멈춤만 건너뜀) 닿으면 `BasicMovement.DealReached` → `Projectile.OnProjectileReached` → `DealProjectileReached`가 줄 그리개의 `OnProjectileReached`(`m_isProjectileReached`)를 부른다(2026-11-12 공식 클라에서 확인). 이 레이저는 가장 가까운 맞은 대상에 멈추지 않으므로(`_stopToNearestHitTarget` 거짓) 닿은 뒤에는 늘 그 오프셋이 붙는다. [추정·화면: 월드 y 100이 화면에서 어느 쪽으로 얼마나 꺾여 보이는지 — 안 그림, 공식 화면으로 정함]
  - 영혼 잡기(`capture`)·화염구·레이저 모두 대체 그림 없음(`fx/kinds.js` `none`).
- 남은 차이: 속사 석궁병의 세 발(0.1초 간격)은 같은 대상에 대한 적 타격 간격 `HIT_GAP_S`(0.12초) 때문에 가운데 발의 `enemy_gunsho_skill_hit`가 빠진다(공식은 투사체마다) — 다단 스킬의 같은 순간 중복을 막는 공통 규칙이라 그대로 둠.
- 확인: `test/render/critic-fx.test.js`(실제 규정 키트의 사건을 견본 바인딩 렌더 층에, 형태는 모델 클립·시뮬 클립과 대조, 추출 바인딩 대조). 연결 다섯(표식 받기·터짐 받기·터짐 뒤 유닛마다 중복 막기·`HeadShot` 이펙트 모드·폭탄 터짐 자리)을 하나씩 되돌려 모두 실패 확인. 드러머 폭발 받기도 되돌리면 실패. 척탄병의 `Light` 형태, 전선 개척자 표식·악단 장식 상태는 시뮬이 내고(`critic.js`), 렌더는 그 신호만 받는다. 2026-11-12 투석기·캐니스터: 같은 파일(던지기·착탄·대상이 쓰러진 착탄·`Normal` 형태와 이펙트 모드·전환 연기 없음, 캐니스터 사망 폭발), 영혼의 유해 무리: `test/render/critic-soul-fx.test.js`(영혼 수 장식 1→3→2, 화염구 꼬리와 맞힌 유닛의 타격, 레이저 줄과 타격, 추출 바인딩 대조) — 연결 여덟(`SHOT_BLASTS`·쓰러진 대상 착탄·`FORM_MODES`·`FORMS`·`SILENT_PHASES`·영혼 신호 받기·`SOUL_TAGS`·화염구 타격)을 하나씩 되돌려 모두 실패 확인. [화면 미확인: 아레나·실제 판에서 안 봄 — 빙원 가드 표식 높이, 폭탄 터짐 크기, 화염구 높이(뿌리 높이로 둠)·레이저 높이]

## 규정 광조 폭발 (2026-11-11, 공식 클라에서 확인)

5번 원소 광조(sim.md 「규정 맹약」 염국)가 적에게 터질 때: 폭발 버프 템플릿 `ep_break_anger_enemy`(새 시즌 표)의 `ON_BUFF_START`가 `CreateEffect` `common_maniadamage_hit`을 그 적(`BUFF_OWNER`, `_constDirection` UP)에게 한 번 — 다른 원소의 `ep_break_<원소>_enemy`와 같은 꼴이다. 이펙트는 CN `battle/prefabs/effects/common.ab`에만 있어 CN 클라에서 `common` 묶음으로 뽑았다(`fx_extract.py --client cn --bundle common --prefab common_maniadamage_hit`, 색인 `sources`에 `client: 'cn'`). 렌더는 시뮬 fx `burst` {`element: 'rampage'`}를 다른 원소처럼 `fxgame.js BURST_FX`로 받아 그 적 위에 틀고 대체 폭발은 안 그린다; 오퍼레이터 쪽 `ep_break_anger_char`는 표에 자기 템플릿이 없고 시뮬도 오퍼레이터에게 광조를 안 채운다. 뽑은 것이 없을 때의 대체 폭발과 「전부 표시」 피해 숫자는 다른 원소와 같은 원소 꼴(`style.js dmgStyleKey` — 전에는 물리 꼴), 대체 색은 원형 바 색 `#ef2bcc`. 확인: `test/render/element-burst-fx.test.js`(새 시즌 표의 `ep_break_*` 템플릿마다 `BURST_FX`와 대조, 시뮬의 실제 `burst` 사건을 렌더 층에 넣어 `common_maniadamage_hit` 한 번·오퍼레이터는 대체 그림; 연결을 빼면 둘 다 실패). [화면 미확인: 아레나·실제 판에서 안 봄 — 적에게 광조를 채우는 것은 염국 6명 무작위 원소]

## 규정 장비 이펙트 (2026-11-11, 공식 클라에서 확인)

규정 장비의 전투 쪽(sim.md 「규정 장비 — 전투 쪽」)이 내는 이펙트(장비 이름은 아직 공식 한국어가 없어 뜻으로 풀고 id를 붙임). 새 시즌 버프 템플릿(`.cache/gamedata-act3autochess`)이 이름을 주고, 프리팹은 CN `battle/prefabs/effects/trap.ab`에만 있어 CN 클라에서 `trap` 묶음으로 뽑았다(`fx_extract.py --client cn --bundle trap --match …`, 일곱 개, 색인 `sources`에 `client: 'cn'`).
- **템플릿 이펙트**(시뮬 `tplfx`, `fxgame.js tplFx`가 이름으로 찾아 그 유닛 위에): 이베리아 뼈가시 칼(`chess_item_3_14`)의 추가 피해 — 한 번이면 `trap_acarm133_hit_02`, 두 번(상급)이면 `trap_acarm133_hit`(템플릿 `act3autochess_equip_acarm133_global_buff`의 `CreateEffect` 둘); 운동 에너지 포격 석궁(`chess_item_6_08`)의 튀는 피해 `trap_acarm151_hit`(`…acarm151_global_buff[splash]`)는 고른 적 위에; 복합 구급 상자(`chess_item_2_09`)의 치료 `common_heal_hit_01`은 전부터 다른 묶음의 같은 프리팹으로 그려졌다.
- **불퇴자 호위 시스템(`chess_item_6_06`)**: 스킬마다 `…acarm148_global_buff[effect]`가 운반자에게 붙는다 — `overrideEffectKey` `trap_acarm148_buff`, `LIMITED`, `durationKey` `attract_duration`. 그 이펙트는 버프 동안 서고 끝나면 `Effect.FinishMe`로 닫힌다. 시뮬은 버프 대신 `tplfx`를 한 번 내므로, 렌더가 그 수명을 `TPL_BUFF_S`에 3초로 둔다 — 이 시즌 자료에서 그 키를 가진 장비 둘의 `attract_duration`이 모두 3이다(바뀌면 시험이 깨짐). 같은 프리팹 자체 길이는 8.2초(루프 아님)라, 수명 없이 틀면 3초짜리 유인보다 오래 남는다.
- **운반자 위 표시 버프**(`fxstatus.js KEY_FX`): 민첩 터보 장갑(`chess_item_2_10`) `item:turboGlove` → `[atk_speed]`의 템플릿 `effectKey` `trap_acarm132_buff_01`(루프, 배치마다 켜지고 HP를 깎는 첫 피해에 꺼짐); 운동 에너지 가속기(`chess_item_6_07`·`6_08`)가 상한에 닿으면 `item:kineticMax` → `overrideEffectKey` `trap_acarm149_buff_01`; 흡수자의 낫(`chess_item_6_10`) 스킬 동안 `item:reaperScythe` → `overrideEffectKey` `trap_acarm154_buff_01`.
- 확인: `test/render/season-equip-fx.test.js`(CN 템플릿과 `KEY_FX`·`TPL_BUFF_S` 대조, 실제 규정 장비로 돌린 시뮬 사건, 렌더 층의 `tplfx`, 추출물). 렌더 두 파일을 되돌리면 셋이 실패. [화면 미확인: 아레나·실제 판에서 안 봄]

## 규정 전장의 화면·맵 이펙트 (2026-11-11, 공식 클라에서 확인)

규정 전장의 레벨 프리팹(render.md 「규정 전장 공식 씬」)은 `MapGraphic._effectSettings`에 화면 이펙트 `cameraEffect`와 맵 이펙트 목록 `mapEffects`를 갖고, 클라 타일 프리팹은 `_effect`로 칸 위 맵 이펙트를 준다. CN 클라의 12개 전장 × 하위 레벨 셋을 다 읽은 결과:
- **화면 이펙트**: 얼음 전장 m09·m11만, 하위 레벨 셋 모두 `screen_ICEWILD_frost_01`(EN `screen.ab`에도 있어 EN에서 뽑음, 그리기 호출 2). `scene_extract.py`가 씬의 `map.cameraEffect`로 적고, 공식 씬이 그것을 `onOfficial` `camera`로 앱에 넘기면 `fxgame.js setStageCamera`가 그 씬이 보이는 동안 화면 이펙트로 둔다(지느러미 뇌우와 같은 길 `camWant`; 적 바인딩·전투 보기가 없어도). 정비·전투 모두 켬 [추정·화면: 공식 화면과 나란히 보지 않음]; 단계가 바뀔 때 `clear()`로 지워졌다가 다음 프레임에 다시 켜진다.
- **맵 이펙트 `mapEffects`**: m01–m04·m06의 `sub_01`·`sub_02`가 `mapeff_act3autochess_m01_sub_01`·`_m01_sub_02`·`_m02_sub_01`(오프셋 0)을 부르지만, 이 이름의 프리팹은 CN 클라의 `pkgrps`·`battle/prefabs` 번들 어디에도 없다(2026-11-11 컨테이너 전부 검색) — 클라도 그릴 것이 없으므로 그리지 않는다. m05·m09·m11·m12는 목록이 비었고, m10은 빈 키 하나.
- **타일 이펙트**: 초원 `tile_duel_grassland` `_effect` `mapeff_079_dikuai_01`(CN `pkgrps/btl_pfb_fx_mapeff_10.ab`, `MapEffect` 필드는 모두 기본값 — 오프셋·멈춤·높이 0 강제·끝 지연 없음; 렌더러 넷: 바닥 메시 둘 + 입자 둘), 늪 `tile_mire` `_effect` `mapeff_mud_ground_01`(EN·CN `pkgrps/btl_pfb_fx_mapeff_4.ab`, 2026-11-12 뽑음 — `MapEffect`가 아니라 `ParticleEffect` `_isLoop` 1; 렌더러 셋: 바닥 메시 하나 + 거품·고리 입자 둘). 규정에서 초원은 m09에 16칸, 늪은 m06에 12칸. **연결**(2026-11-12): 칸 이펙트는 칸 키로(`fxgame.js TILE_FX` — 초원·늪 둘; EN·CN `[uc]tiles.ab`가 같다) 스테이지 기록의 범례에서 찾는다(`stageTileFx`). 앱이 판에 놓는 스테이지마다 그 목록을 층에 넘기고(`app.js showStage` → `setStageTiles`), 층은 그려진 칸마다 하나씩 바닥 층에 깔아 정비·전투 내내 둔다(고정·`tiled`, `clear()` 뒤 다음 프레임에 다시, 다른 스테이지면 끔). 초원 16칸은 비참한 비 장판처럼 렌더러마다 한 번에 그린다: 그리기 호출 64 → 4(Windows GPU). 초원 프리팹은 렌더러 둘씩 같은 정렬 순서(벽 메시 둘 −1, 입자 둘 −30.01)라, 이웃 칸의 벽이 만나는 줄에서만 두 렌더러가 섞이는 차례가 달라진다(각 렌더러의 복사본을 먼 것부터, 그다음 렌더러; 따로 그릴 땐 three.js가 모두를 깊이로 섞음 — 그 자리는 따로 그릴 때도 클라의 차례가 아니었다). 960×540에서 켜진 채널 약 87,000 중 269–844가 8 넘게 다름, 최대 34/255. 공개 시즌에도 늪이 있다(지난 시즌 `act2autochess_m02`): 공식 클라는 같은 타일 프리팹이라 같은 늪 이펙트를 그린다 — 같은 길로 그린다. 늪 12칸도 렌더러마다 한 번에 그린다: 그리기 호출 32–36(빈 거품 입자는 안 그림) → 3, 묶기 전후 픽셀이 같다(Windows GPU, 최대 채널 차 1). 시작·끝 칸(`tile_start`·`tile_end`)은 3D 보드의 게이트, 활성 오리지늄(`tile_infection` `map_promote_01`)은 `InfectionFx`가 그리고, 배기 구역(`tile_smog` `tile_smog`)은 안 뽑혀 3D 보드의 연무 재질이 대신한다.
- 확인: `test/render/stage-camera-fx.test.js`(층이 전투 보기 없이 화면 이펙트를 켬·`clear()` 뒤 다시·다음 전장에서 끔·뽑지 않은 것은 없음, 씬→앱→층 연결, 추출 씬의 m09·m11), `stage-tile-fx.test.js`(실제 스테이지의 초원·늪 칸 수와 자리, 칸마다 하나·`clear()` 뒤 다시·다른 스테이지에서 끔·안 뽑힌 것 없음, 앱 연결), `tile-batch.test.js`·`tile-batch.browser.test.js`(묶어 그리기·픽셀·상한). [화면 미확인]

## 전장 #05 오리지늄 기류 발생 장치의 바람·기류 표식 (2026-11-15, 공식 클라에서 확인)

전장 #05 오리지늄 기류 발생 장치(`act2autochess_m01`, 규정 `act3autochess_m05`)의 오리지늄 기류 발생 장치(환풍구, `trap_013_blower`, 스킬 「기류」 `sktok_blower`).
- **바람**: `[uc]skills.ab` `sktok_blower`의 아군 쪽 `AuraAbility`가 `_effects` `tile_wind_01`, `_createEffectOnDummy` 1 — 장치가 서 있는 동안 장치 자리에서 분다. 장치 프리팹(`pkgrps/btl_pfb_tokens_0.ab` `trap_013_blower`, `MapDependentTrap`)의 기본 스킨 `skin_blower_default`는 그 이름 그대로, 검은 숲·얼음 정원 테마 스킨 `skin_blower_blackforest`만 `CharacterSkinHooker`로 `tile_wind_02`로 바꾼다(우리 3D 보드의 장치 모델은 기본 `S_wind_device`라 `_01`). 프리팹(`battle/prefabs/effects/tile.ab`)은 자기 −x로 분다: 바닥 사각 `di`가 장치 뒤 0.35부터 앞 3.65까지(장치 칸 + 사거리 `[0,0]…[0,3]`의 셋), 입자 속도 −x. 그래서 장치 방향으로 돌린다 — 맵 z축 둘레(Unity 좌표, LEFT 그대로, DOWN +90°) [추정·화면: 더미의 돌림은 이펙트가 닿는 길이로 정했고 공식 화면과 나란히 보지 않음]. 높이는 장치 칸 바닥(장치 자리). `fxgame.js` `stageTileFx`(`BLOWER_TURN`)가 칸 이펙트와 함께 넘기고 `setStageTiles`가 정비·전투 내내 깐다(돌린 것은 `tiled` 묶음에서 뺌).
- **대체 그림**(2026-11-15, 사용자 제보 「대체 이펙트와 공식 이펙트가 같이 나온다」): 보드가 직접 그리는 바람 줄(`tiles.js` `_drawFlow`, 사거리 칸 위의 흰 줄)은 공식 바람이 나오지 않는 장치에서만 그린다 — 화면 품질 낮음(공식 이펙트 끔), 프리팹 미추출, 이펙트 층 실패(WebP 없음·컨텍스트 잃음), 장치 칸이 안 그려짐, 그 장치에 공식 바람이 없음. 이펙트 색인을 아직 받는 중이면 둘 다 그리지 않는다(색인 전에 줄이 잠깐 보였다 사라지던 것). `fxgame.js` `deviceTileStandIn(x, y)`가 그 장치에 대체 그림이 필요한지 답하고 `render/app.js`가 `tiles.windStandIn`으로 넘긴다. 높음·중간에서는 공식 바람만 보인다. 공식 바람 자체는 미리 받기가 따로 필요 없다 — 색인은 이펙트 층이 생길 때, 프리팹은 전장을 깔 때 바로 요청한다. 재발 방지: `test/render/stage-tile-fx.test.js`(품질·색인 대기별 답, 대체가 필요 없는 장치는 줄 0개).
- **기류 표식**: 오퍼레이터에게 붙는 버프 `blower_s[atk]`의 `overrideEffectKey` — `blower_s_character[equal]`(같은 방향, 공격력 증가)은 `wind_buff_02`, `[opposite]`(반대 방향, 감소)·`[vertical]`(수직, 값이 0보다 작을 때만 — 이 전장은 0이라 없음)은 `wind_buff_01`(`battle/prefabs/effects/wind.ab`). 시뮬의 기류 버프(`content/devices.js` `tickAirflowAlly`, `terrain:airflow`)가 보이는 상태로 `fxTag` 2(증가)·1(감소)을 실어 보내고 `fxstatus.js` `KEY_FX`가 그 프리팹을 단다. 전에는 상태 이벤트를 보내지 않아 아무것도 안 그렸다.
  - **높이**(2026-11-18, 관리자 제보 — 베토치키 머리가 아니라 윗줄 오퍼레이터 머리 위에 뜸): 두 프리팹의 `_spawnLocation`은 4 HEAD_POINT이고, 공식 클라는 그 자리를 모델의 고정 지점 `FaceSwitcher/HeadPoint`에서 읽는다(`Entity.headMountPoint` → `MountPoint.mapPositionV3`). 이 지점은 오퍼레이터 222명 중 219명이 모델 키와 상관없이 뼈대 400단위 위라서, 프리팹 자기 자리(`OWN`)로 두면 키 작은 모델에서는 머리보다 한 칸쯤 위에 떴다. 다른 머리 표식처럼 그려진 키의 1.1배(`HEAD`)에 단다 — 관리자 결정 2026-11-18. 공식 화면에서 키 작은 오퍼레이터의 표식 높이는 아직 안 봄. 재발 방지: `test/render/status-buff-fx.test.js`(기류 시험의 높이 확인). 바인딩 표 `tools/build-fx-templates.mjs`의 모드 접두어에 `blower_s_`.
- 추출: `fx_extract.py --bundle wind`, `--bundle tile --prefab tile_wind_01`(EN).
- 확인: `test/render/stage-tile-fx.test.js`(두 시즌 장치마다 바람 하나·방향의 돌림이 −x를 그 방향으로), `test/render/status-buff-fx.test.js`(태그 → 프리팹), `test/content/tokens_devices.test.js`(실제 전장에서 아래·위를 본 오퍼레이터의 공격력과 상태 이벤트의 태그), `fx-bindings.test.js`(표의 공식 행). 화면은 아직 안 봄 [화면 미확인].

## 규정 액티브 전략의 표식·칸 이펙트 (2026-11-10, 공식 클라에서 확인; 연결 2026-11-12)

새 시즌 표의 전략 효과(`effectBuffInfoDataDict`) 블랙보드가 이펙트를 이름으로 준다: 드래그 대상 오퍼레이터 위 `skill_target_effect`(`skill_target_chess` 1) — `aceffect_band_87` `skill_layer_limit_grow_round`·`aceffect_band_90` `skill_garr_event_extra_exec` → `map_v079_squad_01`, `eff_band12` → `_02`, `eff_band14` → `_03`, `eff_band22` → `_04`, `eff_band17`·`eff_band18` → `_05`; 지형 칸 `eff_band19`(`skill_target_tile` 1)의 `effect` → `map_v079_dikuai02`. 프리팹은 CN `battle/prefabs/effects/map.ab`(일곱 개, `dikuai01`은 어느 표도 안 부르고 `MapEffect` 스크립트가 있음)에서 `map` 묶음으로 뽑았다. 표식 다섯은 발밑(`_spawnLocation` 1)에서 도는 루프, `dikuai02`는 정적 바닥 메시다.
- **연결**(2026-11-12, `render/fxband.js`): 서버 보기 `m.private.bandSkill.marks`(sim.md 「규정 전략」 — 그 라운드의 표식 `{ effectId, uid }`·`{ effectId, row, col }`·`{ effectId, itemId }`)를 정비 화면(`render/app.js setPrep`)이 읽는다. 표식이 있는 정비 기물마다 그 효과의 프리팹을 프리팹 자리에 루프로 붙이고(`fxgame.js statusOn`, 상태 키 `band:<프리팹>` — 같은 모양 둘이면 하나), 표식이 사라지면 끈다(매 프레임 `syncBandMarks`, 정예 금빛과 같은 길). 칸 표식은 그 칸 위 바닥에 하나(`fxgame.js setBandTiles`, 바닥 층·상한에 안 밀림, `clear()`까지). 브라우저는 `effects.json`을 받지 않아서 이름은 `fxband.js`의 표이고, 시험이 그 표를 자료의 블랙보드 전부와 맞춘다. 아이템 카드 표식(「电气化！」 `eff_band24`)은 이펙트가 없다. [추정·CN: 클라에서 이 블랙보드를 읽는 코드는 CN 전용이라 붙는 자리·보이는 동안을 못 읽음 — 정비 동안(표식이 생긴 뒤 그 라운드 전투까지) 기물 발밑·칸 위로 둠, 전투 안에서는 안 그림(전투 안 칸 신호는 sim에 없음)]
- **「모의 보물」**(`enemy_9038_achest`, 「宝藏探机」의 상자): 공식에서 적 기록의 아군 단위다(적 기록 능력 줄 「友方单位」). 정비 보기 `m.private.bandSkill.chests`(`{ row, col, enemyId }`)는 그 칸에 읽기 전용 뷰(`c:<칸>`, 집거나 끌 수 없음)로, 전투의 장치(`kind 'device'`, 정의 id가 그 적)는 장치 상자(`DeviceView`) 대신 — 둘 다 그 적 기록의 모델로 그린다: 걷는 아군 길(`walks`, `render/app/info.js deviceAsEnemy` — 적 기록이 있는 장치만; 다른 장치는 상자 그대로). 모델은 CN `enemy_9038_achest` Spine(클립 `Default`·`Idle`), 사망 이펙트는 바인딩 `dead`(`common_enemy_die_01`). 전투 화면에서 집어도 상세 카드는 안 연다(장치처럼). [추정·CN: 체력 막대 — 아군 막대 그대로, 공식 상자가 막대를 보이는지 안 봄]
- 특질의 `eventEffect`(새 필드)도 같은 묶음의 프리팹을 준다 → 「특질 발동 이펙트」.
- 확인: `test/render/band-mark-fx.test.js` — 표와 `effects.json` 대조, 실제 판의 표식 보기(오퍼레이터 표식 `eff_band12`, 溃心领域 칸)·보물 보기와 전투 장치의 유닛 정보 → 그림 정보, `syncBandMarks` 켜기·끄기·정비 밖, `setBandTiles` 칸마다 하나·`clear()` 뒤 다시, `setPrep` 연결. 연결을 하나씩 되돌리면 모두 실패. [화면 미확인: 아레나·실제 판에서 표식·칸·상자를 안 봄]

## 특질 발동 이펙트 (공식 클라·공식 녹화에서 확인)

공식에는 두 가지가 있다.

**맹약 중첩이 오를 때**: 공개 표 `battle_misc_table` `miscConfig.AUTOCHESS` `effectConfig.garrisonHintEffect`. 맹약은 `common_067_trail_01`(빛 덩이와 꼬리), 규정은 `map_v079_buff01`(∞)이다.
- 클라의 전투 중 중첩 증가는 모두 `AutoChessGarrisonManager._TriggerGarrisonStatusRefresh`를 지난다. 한 번 불릴 때 맹약이 몇 개 오르든, 하나라도 올랐으면 사건 하나를 그 유닛의 칸과 함께 낸다. `AutoChessEffectManager`가 받아 그 칸에 이 이펙트를 만들고 소리를 낸다(audio.md 「맹약 층 효과음」). 글자나 맹약 아이콘은 없다. 전에 화면 위쪽 가운데에 띄우던 맹약 아이콘과 「+N」은 우리가 만든 것이라 없앴다(관리자 결정 2026-12-28).
- 유닛은 버프 템플릿의 `AutoChessTriggerGarrisonAbility` `_target`이다: 특질은 그 보유자, 에기르 맹약은 삼켜진 유닛(`act1autochess_bond_eff_egir[eat_mark]`), 전략 클레멘티아는 쓰러진 오퍼레이터(`act1autochess_band13_buff`).
- 맹약의 빛은 0–0.2초 기다렸다가(`_delayToPlay`) 0.5초 동안 배속과 무관하게 `AUTOCHESS_BOUND_BAR`로 날아가 끝난다(`FlyToPredefinedLocation`, InQuad — 「RandomEmitter · FlyToPredefinedLocation」). 그 자리는 전투 HUD 프리팹의 `BoundBarAnchor`: 1280×720 캔버스에서 가로 가운데, 위에서 35. 우리 라운드 표시줄의 가운데(위에서 34)와 같은 자리라 `fxgame.js FLY_PLACE`가 `.gtop__center`를 쓴다. 맹약 줄 바로 위이고, 맹약 줄을 접어도 같다.
- 자료: `tools/build-data.mjs`가 그 표의 값을 맹약 특질의 `eventEffect`(garrisons.json)와 맹약의 `gainEffect`(bonds.json)에 적는다. 전투의 증가와 정비에서 특질이 아닌 증가는 뒤의 것을, 정비의 특질은 앞의 것을 읽는다(`shared/traitFx.js`).
- **규정에만 있는 증가 둘**(우르수스 맹약의 처치, 장비 다기능 보충제)도 같은 이펙트다. 둘은 버프 템플릿의 같은 노드 `AutoChessAddBondStackCount`(대상 BUFF_OWNER)로 중첩을 올린다. 공식 규정 화면에서 우르수스 오퍼레이터 헬라그가 적을 처치해 우르수스 중첩이 오르는 순간 그의 머리 위에 ∞이 뜬다(관리자 확인 2026-12-30). 다기능 보충제는 같은 노드라 따른다.
- **전투의 구현**: 중첩을 올리는 길은 `content/support/index.js gainLayers` 하나이고, 층이 실제로 올랐으면 그 안에서 이펙트를 낸다. 맹약이 몇 개 오르든 한 번이고, 유닛은 `over`(기본은 `source`)다. 특질 밖의 증가는 한 유닛에 한 틱 한 번만 낸다: 한 번에 여럿을 쓰러뜨리면 같은 그림이 같은 자리에 적 수만큼 겹치기 때문이다(우리 규칙, 공식이 겹쳐 그리는지는 안 봄).
- **정비에서 특질이 아닌 증가**: 공식은 서버 방송(`AutoChessBroadcastParser.BondEffect`)이 칸을 실어 보낼 때만 뜬다. 기물에서 나온 증가에는 모두 띄운다 [ASSUMED·서버: 서버가 언제 보내는지는 클라에 없음 — 관리자 결정 2026-12-30, 잠정]. `ctx.addLayers`의 `over`에 그 기물을 적으면 처리기가 끝난 뒤 기물마다 `m.trait` 하나를 보낸다(`server/match/effectsMeta.js _withGainFx`).
  - 띄우는 것: 장비 신분인식표(맹약, 쓴 오퍼레이터)·위수 추천서(규정, 착용자), 전략 와파린(두 시즌, 뽑힌 오퍼레이터)·프로바이조의 액티브(규정, 고른 오퍼레이터).
  - 안 띄우는 것(설 기물이 없음, `over: null`): 임기응변 카드, 조력 맹약의 정비 끝 증가, 라운드 시작에 켜진 맹약을 모두 올리는 전략 위(맹약), 고른 오퍼레이터를 팔고 켜진 맹약을 모두 올리는 전략 미후네 코헤이의 액티브(규정). 전투 뒤 결산의 합산은 새 증가가 아니다.
  - 정비가 끝나는 순간의 증가(와파린, 위수 추천서, 정비 끝 특질)는 전투 화면이 먼저 뜨면 안 보인다(`render/fxtrait.js`가 정비 화면에서만 틂).

**규정의 그 밖의 특질**: 규정 특질 표(`garrisonDataDict`)의 새 필드 `eventEffect`는 특질이 발동할 때 그 오퍼레이터 머리 위에 뜨는 이펙트다. CN `battle/prefabs/effects/map.ab`의 `map_v079_buff01`–`04`는 모두 같은 꼴(아이콘 두 장 + 빛, 0.6초, `_spawnLocation` 4 머리)이고, 아이콘만 특질 종류 아이콘(`eventTypeIcon`)과 하나씩 맞는다.

| 프리팹 | 아이콘 | 특질 종류 | 특질 수 | 표의 `eventEffect` |
|---|---|---|---|---|
| `map_v079_buff01` | 사슬 고리(∞) | 맹약 층수 `icon_bond` | 204 | null(위의 `garrisonHintEffect`) |
| `map_v079_buff02` | Y자 화살 | 지원 `icon_support` | 4 | `buff02` |
| `map_v079_buff03` | 교차한 칼 | 전투 `icon_battle` | 80 | `buff03` |
| `map_v079_buff04` | 마름모 셋 | 자금 `icon_gold` | 47 | `buff04` |

- **공식 화면의 ∞ 움직임**(관리자가 준 공식 화면의 연속 프레임 36장, 스즈란의 액티브를 스노우헌터에게 씀, 2026-12-30 봄): 첫 장을 0으로 세어 1번에 머리 위에 작게 나타나고, 2번에 쉐라그·정밀 중첩이 4 → 8로 바뀐다. 7번에 가장 크고 26번에 한 번 작아졌다가 34번에 없다. 60 fps로 보면 프리팹의 크기 곡선(0.119초 최대, 0.446초 최소)과 수명 0.6초에 맞는다. 자리는 30번까지 그대로이고 31번부터만 위로 오른다: 위쪽 속도가 계단 곡선(접선이 무한)이라 수명의 0.866까지 0이다. 추출기는 입자 곡선의 무한 접선을 null로 적고 재생기는 그 구간에서 앞 키의 값을 지킨다. 0으로 적으면 완만한 곡선이 되어 처음부터 천천히 떠오른다(이 이펙트를 포함해 237개가 그랬다: 크기·속도·방출량·재질 값 곡선). 재발 방지: 원인 제거 — 곡선 키는 모두 `tools/local-extract/fx_extract.py curve_keys` 하나가 적는다.
- **맹약 특질의 ∞**: 표는 null인데, 공식 화면은 스노우헌터(`chess_char_2_05`, 「획득 시」 쉐라그·정밀 층수)를 살 때와 스즈란 지령이 그 「획득 시」를 다시 돌릴 때 머리 위에 `buff01`을 띄운다. 전투 중 층수 특질에도 뜬다(관리자 확인 2026-11-12, 공식 녹화). 맹약 시즌의 표에는 이 필드가 없어, 중첩을 올리지 않는 특질은 아무것도 안 튼다.
- **전투**: 사건 특질이 효과를 낼 때(`content/garrisons/effects/events.js` traitFx) 시뮬이 `['tplfx', 보유자, 프리팹]`을 내고 렌더는 템플릿 이펙트 길(`fxgame.js tplFx`)로 그 유닛 머리 위에 튼다. 층수 특질은 층이 실제로 오른 때, 효과 특질(`garrison_trigger_buff`)은 효과 특질이 돌 때다. 파피루스(`chess_char_2_04`) 「스킬을 켤 때마다 앞 칸 기력」은 스킬마다 교차한 칼이 그녀 머리 위에 뜬다(공식 녹화, 관리자 확인 2026-11-12). 비이(`chess_char_4_04`) 「우르수스 2층마다 공격 속도」처럼 사건이 없는 고정 능력치 특질은 안 튼다 [추정·화면: 표는 `buff03`을 주지만 공식 녹화에서 비이 위의 칼을 아직 못 봄 — 배치 때 한 번 뜨는지]. 층수 특질이 판당 상한에 막혀 층이 안 오르면 안 튼다.
- **정비**: 서버 디스패처가 특질 처리기를 돌린 뒤(`server/match/effectsMeta.js _traitFx`) 그 기물의 주인에게만 실시간 `m.trait { uid, fx }`를 보낸다(재접속 때 다시 보내지 않음, `m.layer`와 같음). 가격(`onPrice`, 「구매 가격 N」)은 사건이 아니라 안 보낸다. 투자자의 반복은 한 번으로 보낸다. 처리기가 아무것도 바꾸지 않으면(조건이 안 맞음 — 같은 줄 3명 미만, 꺼진 맹약 등) 보내지 않는다: 그 방의 플레이어 상태를 돌리기 앞뒤로 비교한다(`traitState`, 사람 자리만 — 서버 부하 측정·추정과 대안은 그 함수 주석) — 관리자 결정 2026-11-12, 잠정 [추정·화면: 공식 화면에서 조건이 안 맞은 특질을 아직 못 봄]. 브라우저는 `render/fxtrait.js` 대기열에 넣고, 정비 화면이 그 기물의 보기(`p:<uid>`)가 생기면 한 번 튼다(`fxgame templateOnce`, 2초 안에 안 생기면 버림 — 산 기물의 `m.private`보다 먼저 옴).
- 추출: `fx_extract.py --bundle common --prefab common_067_trail_01`(EN), `fx_extract.py --client cn --bundle map --match '^map_v079_buff0[1-4]$'`(색인 `sources`에 `client: 'cn'`).
- 확인: `test/content/garrisons_act3_fx.test.js`(표의 아이콘 ↔ 프리팹, 파피루스 스킬마다 교차한 칼, 층수 특질의 ∞, 비이·꺼진 맹약은 없음), `test/match/trait-fx.test.js`(실제 `g.buy`로 산 스노우헌터, 「획득 시」 다시 돌리기, 투자자 반복, 같은 줄 3명 조건이 안 맞으면 없음·맞으면 있음, 맹약의 마터호른은 빛 하나), `test/render/trait-event-fx.test.js`(대기열·보기 기다림·전투 중 안 틂, 이펙트 층의 `statusOnce`·`tplfx`, 추출물 넷의 아이콘·머리 자리). 시뮬·서버 연결을 되돌리면 각 둘이 실패한다.
- 재발 방지: 전투는 원인 제거 — `gainLayers`가 이펙트까지 낸다. `test/content/layer_hint_fx.test.js`(두 시즌의 모든 맹약·맹약 특질이 이름을 가짐, 특질·에기르·클레멘티아·우르수스·다기능 보충제가 한 번씩 맞는 유닛에, 전투의 다른 증가 길과 `over`를 안 적은 정비 증가가 없음), `test/render/layer-trail-fx.test.js`(빛이 유닛에서 표시줄까지 날아가 끝남, 정비·전투).

## 규정 특수 적 항목·호위 (2026-11-12, 공식 클라에서 확인)

sim.md 「규정 적·보스」 은신·굴절 새 항목과 지난 종류 항목의 새 호위 8종의 그림. 대부분은 일반 길(적 바인딩의 시전·투사체·`buffFx`, 적용자 바인딩 `bySrc`)로 그려지고, 아래가 이번에 이은 것이다.
- **가상적: 영역**(`enemy_9034_acblk`): 오라 `Talents/Aura/Aura`의 `_effects` `enemy_acblk_buff`를 등장부터 자기에게(`AuraAbility.DoAttach`이 주인에게 만듦, 공식 클라에서 확인). 바인딩 추출(`enemy_bindings.py`)이 `Talents/Aura`를 능력으로 여겨 이 오라를 「다른 능력 안의 오라」(`auraNested`, 상태가 켤 때만)로 두고 있었다 — `Talents/Aura`는 은신과 오라를 나란히 담은 폴더일 뿐이라, 위에 능력이 없는 재능 폴더 속 오라 능력은 재능과 함께 붙는 것으로 고침(`talent_aura`; `CommonAbilities` 래퍼 속 자로의 오라는 그대로 중첩). 저지 수 감소 버프(`acblk[aura-blockVolume]`, 템플릿 `empty`)에는 이펙트가 없다.
- **가상적: 경안의 공격 속도 감소**(`acrefm[atk-spd-down]` → `enemy_acrefm_buff`)·**살카즈 본가드 리더의 공격 속도 감소**(`enemy_spnshd_atkspeed[d]` → `enemy_spnshd_debuff`): 오퍼레이터에게 붙는 그 버프의 이펙트는 적용자 바인딩에 있다 — 시뮬이 상태 사건에 적용자(`source`, 그 적)를 싣고(화면 신호), 렌더가 그 적의 바인딩으로 찾는다(`fxstatus.js bySrc`). 적용자의 뷰가 먼저 사라져도 상태 사건 때 본 그 적의 `defId`(`statusSource` `def`)로 찾아 버프가 끝날 때까지 그린다(2026-11-27, render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 통 구역의 버프 — 전에는 뷰로만 찾아 먼저 꺼졌다).
- **가상적: 경파의 사망 탄**: 시뮬 fx `enemyShot` → 바인딩 `refracting` 투사체(`projectile_enemy_acrefd` — 시작 `enemy_acrefd_die_trail_start`, 꼬리, 맞으면 `_hit`·`_buff`). 받은 적의 마법 저항 버프 자체에는 이펙트가 없고 맞을 때의 `_buff`가 그것이다.
- **와일드 트리케라비스트**: 돌진 `mhboar_t[core]` → `enemy_mhboar_buff`(자기). 충돌(`Crash`)은 오라 버프 `mhboar_crash`의 `overrideEffectKey` `enemy_mhboar_hit_02`를 들어온 유닛에 — 시뮬이 그 피해 사건의 효과 순간(9번째 칸, `damage.js hitFx` `buff:mhboar_crash`, 화면 신호)으로 알리고, 렌더는 「적이 주인인 `buff:<키>` 순간」을 그 적 바인딩의 그 버프 이펙트로 맞은 유닛에 한 번 튼다(`fxgame.js hitMoments`).
- **용맹한 팔라둘리스**: 【돌격】의 `Run`은 프리팹 모드 `Run` — `SimpleUnitAnimatorHooker`가 `Idle`·`Move`를 `Skill`로 바꾸고(`units.js FORMS`, 바뀌는 클립 없음), 그 모드의 `Talents/CollideChar/Aura` `_passiveBuffs` `enemy_mnctur_run_fx`가 `enemy_mnctur_move_1`을 자기에게(모드 오라, `FORM_MODES` — 추출의 `talent_aura`가 모드 안의 재능 폴더도 받음). 모드 전환(`SwitchMode`)은 이펙트를 안 만들므로 `Run`으로 들어갈 때와 돌아올 때의 fx `phase`에 대체 그림(사라짐 연기)이 없다(`SWITCH_ONLY`, `SILENT_PHASES`). 충돌은 오라 버프 `enemy_mnctur_collide_char`의 템플릿 `CreateEffect` `enemy_mnctur_rush_hit`(BUFF_OWNER)를 만난 유닛에 — 추출이 「자기 이펙트가 없는 오라 버프의 템플릿 이펙트」를 버프 키로 묶고(EN `pkgrps/btl_pfb_fx_enemy_17`에서 그 하나만 뽑음), 시뮬이 `hitFx` `buff:enemy_mnctur_collide_char`로 알린다. `Skill_Begin`·`Skill_End`는 `rush`·`rushEndNormal` 능력의 클립(시뮬 `enemySkill`). [추정·화면: 돌진 속도 — sim.md]
- 눈의 악마 소대·빙폭 원석충 α: 이펙트 길이 기존 적과 같다(일반 공격·`Boom`).
- **모드 전환의 대체 연기 — 일반 규칙**(2026-11-12): 시뮬이 `setForm`으로 보내는 fx `phase` { id, kind, form }가 그 모델이 직접 그리는 형태(`units.js FORMS`·`SKIN_FORMS` — 뷰의 `knowsForm`, `FORM_MODES`의 형태도 모두 여기 있음)로 들어가거나 거기서 돌아오는(form null) 것이면 대체 그림(사라짐 연기)을 안 그린다(`fxgame.js formSwitchOnly`). 공식 모드 전환(`SwitchMode`)은 이펙트를 만들지 않고, 형태의 클립 묶음(바뀌는 클립 포함)이 곧 전환이다. 이번에 연기가 빠진 것: 부유의 표류체 `crawl`, 패스파인더 진지 파괴자·전달자·스나이퍼 `HeadShot`과 그 끝, 용맹한 척탄병 `Light`, 변형의 베이스 α `translator_*`, 설산 거인 「不眠雪山」 `Giant`·`SnowyMountain`(걷는 아군). 바인딩 표(`enemy-modes.json`)에 이 적들의 모드 바뀜 이펙트(모드 `_overrideStartEffect` 등)가 없다. 모델이 안 그리는 형태는 다른 것이 보여 주지 않으므로 연기를 그대로 둔다. 재생·불씨·석상·해방처럼 자기 사건(`telegraph`·`revive`·`ember`·`stone`·`liberate`)으로 오는 형태 바뀜은 이 규칙 밖. 확인: `test/render/form-switch-fx.test.js`(실제 `UnitView`).
- 확인: `test/render/act3-escort-fx.test.js` — 실제 규정 키트의 사건 → 견본 바인딩 렌더 층(영역 오라, 공속 감소 둘, 트리케라비스트 돌진·충돌, 팔라둘리스 모드·오라·전환·충돌·클립, 경파 탄) + 추출 바인딩 대조. 연결을 하나씩 되돌리면(적용자 둘, 순간 둘, `hitMoments`, `SWITCH_ONLY`, `FORM_MODES`, `FORMS`, `SILENT_PHASES`) 모두 실패. 추출 규칙 둘의 바인딩 변화는 렌더 표에서 영역의 `aura`와 팔라둘리스의 `Run` 모드 오라·충돌 키뿐이고, 다른 적에 더해진 버프 키(알리스테어 장비·나무 개 등)는 시뮬이 그 키를 안 보내서 화면이 그대로다. [화면 미확인]

## 규정 수배 카드 적 (2026-11-12, 공식 클라에서 확인)

sim.md 「규정 적·보스」 「수배 카드가 부르는 본편 적」 아홉 중 그림이 일반 길과 다른 것. 결사의 부양자·바운티 헌터 '기사'·자동 배식기 베타 버전은 일반 길 그대로.
- **스카이베일 토스트기**(`enemy_10147_nsbomb`): 폭탄 `projectile_enemy_nsbomb`(AdvancedMovement `TRACE_TARGET_WITHIN_TIME` — 수명 0.5초가 끝날 때 닿음, rules/sim.md 「투사체가 닿고 멈추는 때」)이 시뮬의 `telegraph`(`ability` Bomb, `dur` = 그 수명 0.5) 때 `_mainEffect` `enemy_nsbomb_attack_01_trail`을 총구 점(`_mountPointType`)에서 발밑 칸까지 0.5초 동안 날리고(닿으면 지움, `_clearMainEffectWhenReached`), `explode` 때 `_effectsWhenReached` `enemy_nsbomb_attack_01_hit_01`을 그 자리에 한 번, 그 틱 피해마다 `_effectsWhenHit` `_hit_02`를 맞은 유닛에(`fxgame.js eprojDrop` → `dshellBlast`·`dblastHit`). 전에는 떨어지는 동안 대체 원이 그려지고 맞은 유닛에 닿음 이펙트가 한 번 더 붙었다.
- **포트브레이커**(`enemy_10123_uareap`): `SkyProjectile`의 시전 이펙트 `enemy_uareap_skill_start_01`(한 번)은 일반 적 스킬 길. 미사일(`atk` `uareapMissile`)은 그 능력의 탄이라 일반 공격 이펙트를 안 튼다(`ABILITY_SHOT_ATKS`). 미사일 `projectile_enemy_uareap_skill`은 `AttachToTarget`(`_delayToStart` 0.6: 대상 자리에 놓여 기다린 뒤 닿음, `AttachToTarget.OnTick`, 공식 클라에서 확인)이고 `_mainEffect`가 없어 0.6초 뒤 닿을 때 `_effectsWhenReached` `enemy_uareap_skill_hit_01`만 그 자리에 보인다(`explode` `uareap`). `_effectsWhenHit`이 없으므로 맞은 유닛에는 아무것도 없다(`AREA_SHOT_BLASTS` — 전에는 일반 공격의 타격 이펙트가 붙었음). 클립(2026-11-12): 공식은 `F_Skill`(2.233초) 한 번 안에서 셋을 쏜다(첫 발은 클립 이벤트 0.833초, 다음은 0.2초 간격). 렌더는 적의 스킬 클립을 스냅숏의 `ANIM.SKILL`이 아니라 fx `enemySkill`로 튼다 — 데이터 `skillCast.skyprojectile`의 둘째 부분(render.md 「적 스킬의 한 클립」 — 2026-12-10까지 손 표 `ESKILL_CLIPS`)이 `SkyProjectile` → `F_Skill`을 `SpineActor.chant`로 한 번 틀고, 그동안 미사일 `atk`은 일반 공격 클립을 다시 틀지 않는다(전에는 미사일마다 `F_Attack`). 기절·쓰러짐은 그 클립을 끊는다. 시퀀스는 버프 2틱 뒤에 클립을 시작하므로 렌더도 그만큼 늦춰 튼다(2026-12-10, render.md 「적 스킬의 한 클립」 묶음의 한 클립). 확인: `test/render/eskill-clip.test.js`(실제 키트의 사건 시각, 연결 셋을 되돌리면 실패). [화면 미확인]
- **聆风猎手**(공식 한국어 이름 없음, 「바람을 듣는 사냥꾼」, `enemy_2135_shkrbt`): 순간 이동(`teleport` `ability` Blink)은 그 버프 `enemy_shkrbt_blink` 템플릿의 `CreateEffect` 둘 — `BlinkNode` 앞의 `enemy_shkrbt_skill_01_start`(BUFF_SOURCE, 따라가지 않음)는 떠난 자리에, 뒤의 `_end`는 내려선 자리의 그에게(`fxgame.js eblinkFx`). 바인딩 추출(`enemy_bindings.py`)이 버프 템플릿에 `BlinkNode`가 있으면 그 앞뒤 `CreateEffect`를 `blink` {`from`, `to`}로 스킬 칸에 싣는다(CN 클라에서 둘을 뽑음, `pfx_enemy_18`). 전에는 대체 순간 이동 그림이었다.
- **폭주 식인꽃**(`enemy_10003_trwlpl_2`): 삼킨 뒤 소화(`setForm` `eat`, 20초)는 프리팹 모드 `Eat` — `SimpleUnitAnimatorHooker`가 `Move`를 빼고 `Die`를 `Attack_Die`로, `Skills/Eat`의 `ThreePartChannelingAnimation`이 `Attack_Idle`을 돌리고 `Attack_End`로 닫는다(`units.js FORMS`, 바뀌는 클립 없음). `Eat` 스킬 버프 `enemy_trwlpl_s`의 이펙트 `enemy_trwlpl_idlebuff_02`(반복 입자)는 `enemySkill` Eat부터 `eat` 형태가 끝나는 `phase`까지 붙어 있다(`FORM_HELD_SKILLS` — 전에는 프리팹 길이 3초만). 모드 전환 둘은 대체 연기 없음(위 일반 규칙). 소화 중 쓰러지면 그 버프의 `ON_BEFORE_TRY_SET_HP_ZERO`(사건 27) `CreateEffect` `enemy_trwlpl_end-vomit_01`을 그 자리에(바인딩 `skills.eat.dying`, `edeathFx`).
- **스카이브레이크 탄산음료**(`enemy_10146_nscola`)·**炫目刀技厨师**(공식 한국어 이름 없음, 「현란한 칼솜씨 요리사」, `enemy_10229_agactr_2`): `enemy_nscola_buff_01`·`enemy_agactr_range_02`는 전부터 등장부터 붙는 오라(바인딩 `aura`). 탄산음료의 가속·생명 유실 버프(`enemy_nscola[speed]`·`[passive]`)에는 이펙트 노드가 없다(규정 표 템플릿).
- 확인: `test/render/bounty-fx.test.js` — 실제 규정 키트(`content/enemies/bounty.js`)의 사건 → 견본 바인딩 렌더 층 + 추출 바인딩 대조. 연결을 하나씩 되돌리면(`eprojDrop`, `ABILITY_SHOT_ATKS`, `AREA_SHOT_BLASTS`, `SWITCH_ONLY`, `FORM_HELD_SKILLS` 둘, `FORMS`, `eblinkFx`, `dying`) 모두 실패. 추출 변경으로 렌더 표가 바뀐 적은 둘(聆风猎手 `skills.blink`, 식인꽃 `dying`)뿐. [화면 미확인]

## 수배 적 머리 위 표식 (2026-11-14, 공식 녹화·CN 프리팹, 관리자 확인 2026-11-14)

수배 카드로 나온 적은 살아 있는 동안 머리 위에 노란 마름모 셋이 깜박인다(관리자 공식 녹화 2026-11-14, 규정). 이 그림은 CN 전용 프리팹 `map_067_reward_01`(`battle/prefabs/effects/map.ab`)이다 — 자체 텍스처 복사본, 루트 `_isLoop` 1·`_spawnLocation` 4, `FollowMountPoint` HEAD, 입자 둘(`reward_01` 수명 2초 알파 0.235 → 1 → 0.235, `reward_glow_01` 1.5초), 프리팹 주기 2초 = 이 모드의 고정 2배속에서 화면 1초(관리자 2026-11-14). 표·버프 템플릿에는 트는 곳이 없어(효과 기록 `add_enemy_kill_gain_coin`은 템플릿을 안 부름) 수배 적이 살아 있는 동안 붙인다(관리자 확인).
- 시즌: 모든 시즌(관리자 결정 2026-12-28 — 맹약에도 규정처럼). 맹약에서는 공식과 다르다: 맹약 시즌의 공식 클라(EN)에는 이 프리팹이 없다(EN `map.ab`의 `map_067_*`는 다른 그림뿐).
- 길: 수배 카드의 소환 명세에는 `mods.bountyId`가 있다(`server/match/waves.js bountySpawns`, 일반 전투·최종 공세 둘 다). 시뮬의 `UnitInfo` `bounty`가 그 적을 화면에 알리고(분열·소환된 자식은 카드를 잃어 없음 — `modsWithoutBounty`), `fxgame.js stepBountyMarks`가 프레임마다 그 화면에 표식을 붙여 둔다(전투 중에 만든 화면도, 불러오기 실패면 1초 뒤 다시). 쓰러지면 `die`가 끈다(`stopOwned`). 추출이 없으면 아무것도 안 그린다(대체 그림 없음).
- 쓰러뜨렸을 때: 소리만 나고 화면에는 아무것도 안 띄운다(관리자 결정 2026-12-28 — 관리자 기억으로 공식 화면에 표시가 없었음). 전에는 화면 위쪽 가운데에 자금 아이콘과 「+N」을 우리 그림으로 띄웠다. 대응하는 공식 프리팹도 찾지 못했다: EN·CN 이펙트·UI 번들에 처치 자금용 이름이 없고, 모드의 이펙트 설정(`AutoChessBattleMiscConfig.EffectConfig`)과 버프 템플릿에도 없으며, EN 클라의 `AutoChessBattleStatusDataModel.OnSelfBattleEnemyKilled`는 처치를 서버에 알리기만 한다. 공식에 있는 것은 소리 `battle.ON_CUSTOM_TRIGGER.autochess_kill_gain_coin`(`audio.js` `killCoin`)이다. 시뮬의 `bounty` 사건은 이 소리가 쓴다. 같은 사건을 내는 전투 중 자금(덕로드 등의 처치 자금, 전투 끝의 보물 상자 자금)도 표시가 없다. [추정·화면: 처치 순간의 공식 화면은 없음]
- 추출: CN 클라에서 `fx_extract.py --client cn --bundle map --match '^map_067_reward_01$'`(git 밖 소재 — 배포 때 로컬 추출 비교로 올라감).
- 2026-11-29 고침: 화면이 유닛 정보를 받는 `render/app/info.js renderInfo`가 `bounty`를 버리고 있어서, 2026-11-14부터 실제 판에서는 표식이 한 번도 그려지지 않았다(관리자 제보 2026-11-29) — 렌더 층 시험이 손으로 만든 뷰를 써서 이 길을 안 지났다. 이제 `renderInfo`가 `bounty`를 넘긴다(render.md 「함정」 「유닛 정보는 renderInfo를 지나야 화면에 닿는다」).
- 시험 `test/render/bounty-mark.test.js`(맹약·규정의 실제 매치 경로의 소환 사건, 렌더 층, 실제 소환 정보 → `renderInfo` → 렌더 층) — `fxgame.js`·`snapshot.js`·`renderInfo`를 각각 되돌리면 실패. [화면 미확인]

## 규정 대포 「염괴포」 (2026-11-12, 공식 클라에서 확인)

규정 m10의 염괴포(盐坨子炮, `trap_196_cnnon`)는 시뮬이 키로 돌리는 적 편 장치다(sim.md 「규정 전장을 19×21 틀로」 대포). 유닛 층에는 모델이 없어(체력 막대만) 이펙트는 판의 것으로 그린다. 근거는 EN 토큰 프리팹(`pkgrps/btl_pfb_tokens_2.ab`의 `trap_196_cnnon`)과 이펙트 번들 `battle/prefabs/effects/trap.ab`(EN·CN 같음). 바인딩은 `enemy_bindings.py`가 스테이지 장치인 이 대포를 보스 토큰처럼 읽는다(`STAGE_DEVICE_KEYS`).

- **세울 때**: 전투가 시작되면 렌더(`app.js` → `fxgame.js setCannons`, 그 전투 칸에 길이 닿는 대포만 — 시뮬 `buildCannons`와 같은 규칙, `stageCannons`)가 대포마다 `trap_cnnon_a[effect_1]`의 `trap_cnnon_idle`(INFINITY, SpecialPoint0 — 메시 노드 `trap_196_cnnon`, 토석 구조물의 SpecialPoint0과 같은 회전)을 깔고, `trap_cnnon[born]`(lifeTime 5초)의 `trap_cnnon_start`를 땅 가운데에 5초 튼다. 정비와 전투가 바뀔 때마다 다시 깐다(`app.js layCannons` — 아래 「정비 중」).
- **타격 지점 표식** (2026-12-05): 토큰의 상시 버프 `cnnon_a[effect_manager]`(프리팹 `GeneralAbilities/TargetEffectManager`)가 시작할 때 투사체 `projectile_cnnon_target_mark`를 능력 `SelectNormalTarget`의 선택자가 고른 칸으로 보낸다(`EmitProjectile` `_useAbilityTileSelector`·`_useTileAsTarget`). 그 선택자는 포격 재능 `EnemyCannon00D`와 같은 `_filterType` 12·범위 `4-1`이라 포탄이 떨어지는 바로 그 칸이다. 투사체는 속도 1000으로 곧바로 닿아 `_delayAfterReached` 10000초 동안 머물며 `_effectsWhenReached` `trap_cnnon_lockon`을 켜 두고, 대포가 사라질 때 같이 꺼진다(`_managedBySource`·`_clearReachedEffectWhenStop`, `cnnon_t[death]`의 `FinishManagedProjectiles`). 0.2초마다 도는 갈래(`SelectBossTarget`)는 본편 보스 「아나스타시오, 속죄자」의 버프가 있어야 해서 규정에서는 안 돈다. 그래서 표식은 정비 중에도 전투 중에도 대포가 서 있는 내내 포격 칸에 있다(관리자가 공식 화면에서 확인 2026-12-05). 추출기가 장치 행에 `tileMark` `{ ability, fx }`로 싣고(`enemy_bindings.py` — 버프 템플릿의 `tileShot`), `fxgame.js stepCannons`가 대포를 깔 때 포격 칸(`shared/stage-cannon.js cannonLane`의 마지막 칸 — 시뮬과 같은 계산)에 idle 이펙트처럼 붙들어 둔다. 전에는 「본편 보스용」으로 보고 안 그렸다(철회). 표식의 자리와 모양이 공식과 같다(관리자가 화면에서 확인 2026-12-05).
- **정비 중** (2026-12-05, 관리자가 공식 화면에서 확인): 정비 시간에도 대포가 서서 같은 주기로 쏘지만 피해를 주지 않고 적이 없어 삼키지도 않는다. 정비와 전투 사이에 대포가 다시 생겨 등장 이펙트가 다시 나오고 포격 주기가 0부터 다시 센다. 우리는 시뮬에 정비 대포를 두지 않고 화면만의 대포로 그린다: `app.js layCannons`가 단계에 들어갈 때마다(정비 `enterPrepMode`, 전투·정찰 판 `enterBattle`, 정비 중에 전장이 도착할 때) 대포를 새로 깔고, 정비 것(`setCannons`의 `rest`)은 `stepCannons`가 자기 시계로 주기마다 시전·포탄·착지 이펙트를 낸다(맞는 유닛 이펙트 없음). 주기와 포격 칸은 시뮬이 읽는 것과 같은 `shared/stage-cannon.js`(`cannonStats`·`cannonLane`)에서 읽는다. 정비 대포는 그 정비가 열리는 판의 것만 선다: 자기 판 정비에는 자기 판 위의 하나, 보스 필드 정비에는 보스 필드의 둘, 정찰 판에는 그 판에 줄이 닿는 대포(`app.js layCannons`) — 공식 정비 화면은 그 판의 하위 레벨만 보여 주고 `sub_01`에는 자기 판의 대포 하나뿐이다(render.md 「규정 전장 공식 씬」 판 하나를 볼 때; 전에는 전장의 넷이 모두 쏴 옆 판의 포격이 보였다). 모델을 지웠다 다시 세우는 연출은 없다(이펙트만 다시 깔림).
- **쏠 때**: 시뮬 fx `cannon` `{ fire, tx, ty, t, pax }`에 재능 `EnemyCannon00D`의 `EffectBehaviour` `_effectsWhenStart` `trap_cnnon_attack_start`(SpecialPoint0, 회전 포함)와, 포탄 `projectile_trap_cnnon_small_death`의 꼬리 `trap_cnnon_trail_1`을 총구에서 그 칸까지 `t`초 동안 `_raiseHeight` 0.7의 곡선으로. 총구는 MeshAnimator `_muzzleTransform`(`Graphic/Mesh/FixedMuzzle`, 로컬 (0, −0.138, −0.456)): 대포 위 0.456, 포신 쪽(아래 = −행)으로 0.138. 데이터의 염괴포는 넷 다 아래를 봐서 다른 방향의 회전은 읽지 않았다.
- **떨어질 때**: 시뮬 `explode` `cnnonShell`이 맞는 유닛 id(`hit`)를 싣고, 렌더가 그 칸에 `_effectsWhenReached` `trap_cnnon_explode_1`, 맞은 유닛마다 `_effectsWhenHit` `trap_cnnon_explode_hit`을 튼다. 대체 폭발은 안 그린다.
- **승객 표시**: `Eat`(DurbusAbility)의 `_passengerEffects` `trap_cnnon_buff`는 대포가 승객을 들고 있는 동안 대포 자신에게 붙는다 — `_UpdatePassengerEffect`가 승객 n명이면 n번째 이펙트를 켜고, 0명이면 `_FinishPassengerEffect`로 끈다. 승객은 포탄이 떨어질 때 풀려나므로(`DurBusAbilityReleasePassenger`) 표시는 태울 때(fx `cannon` `carry: 1`)부터 떨어질 때(`carry: 0`)까지다. 태울 때 대포에 거는 `cnnon_carry_enemy`의 소리 `cnnon_carry_enemy_audio`는 audio.md 몫.
- **'월장진'(`enemy_1302_ymtro_2`)의 승객 표시** (2026-11-26): 같은 `DurbusAbility`(프리팹 `Modes/Default/Talents/Bus`)의 `_passengerEffects` 넷 `enemy_ymtro_buff_01`~`_04`(EN `pkgrps/btl_pfb_fx_enemy_15.ab`)를 같은 규칙으로 운반자에게 — 승객 n명이면 n번째(`CreateEffect(key, owner, owner)`), 수가 바뀔 때만 다시, 0명이면 끔. 시뮬 `kitBus`가 승객 수가 바뀔 때마다(태울 때·탄 채 쓰러진 승객이 빠질 때·운반자가 떠나며 내려놓을 때) fx `passengers` `{ id, n }`를 내고, `fxgame.js epaxFx`가 그 번째를 버프로 붙이고 앞의 것을 끈다(운반자가 쓰러지면 주인 이펙트와 함께 꺼짐). 대체 그림은 없음(`fx/kinds.js` `passengers` `none`). 나무 버든비스트는 `_passengerEffects`가 비어 있어 이 신호를 안 낸다(승객은 스킨, `phase` `passengers`). 시험: `test/render/ymtro-pax-fx.test.js`(실제 전투 신호 → 번째 이펙트·끔, 추출 바인딩), `test/content/enemies_bosses.test.js` 「enemy_1302_ymtro_2 … fx 'passengers'」. [화면 미확인]
- **부서질 때** (2026-12-05): 시뮬 fx `cannon` `dead`(sim.md 대포 「염괴포」 부서지는 차례)에 패시브 버프 `trap_cnnon_a[death_effect]`의 ON_OWNER_FINISH가 만드는 `trap_cnnon_destroyed`를 대포 자리에 튼다 — 장치(Trap)는 자기 쓰러짐 이펙트가 없어서, 추출기가 장치 행에만 그 이벤트의 이펙트를 `ownerEnd`로 싣는다(`enemy_bindings.py`). 토큰이 떠나므로 대포가 들고 있던 것도 같이 끝난다: idle 이펙트(`trap_cnnon_idle`)·승객 표시를 끄고, 날아가던 자기 포탄의 꼬리를 멈춘 투사체처럼 끝내고, 3D 보드의 대포 모델을 그 전투가 끝날 때까지 안 그린다(`render/app.js` → `board3d/scene.js setBrokenCannons`; 다음 전장에 들어갈 때 다시 선다). 체력 1·표적 불가 동안은 프리팹·표에 따로 붙는 이펙트가 없다(`cnnon_t[target_free]`·`cnnon_kill_mark`는 이펙트 없는 버프).
- **포탄을 늦추거나 지울 때** (2026-12-05): 포탄 꼬리는 대포 유닛의 투사체로 적혀(fx `cannon` `fire`의 `id`) 시뮬 `shotSlow`(로고스 S3)가 그 꼬리를 늦추고 지운다 — 지워지면 착지 신호가 없어 폭발도 없다.
- **그리는 층** (2026-12-08, 관리자 제보 「염괴포 이펙트가 오퍼레이터 위에 그려짐」): 대포의 이펙트(idle·타격 지점 표식·등장·승객 표시·시전·착지 폭발·부서짐)는 적 포탄 착지(`dshellFx`)처럼 땅의 것으로 그린다 — 품질 높음 + 3D 보드면 `split`으로 렌더러의 `sortingOrder`대로 유닛 앞·뒤에 나누고, 그 밖에는 유닛 아래 층(`fxgame.js cannonPlay`; 아래 「함정」의 캐릭터 앞·뒤 줄). 전에는 모두 위층이라 포격 칸의 `trap_cnnon_lockon`과 착지 폭발이 그 칸에 선 오퍼레이터를 덮었다. 맞은 유닛의 `trap_cnnon_explode_hit`과 날아가는 포탄 꼬리는 다른 맞음·꼬리처럼 위층 그대로. 재발 방지: `test/render/cannon-fx.test.js` 「…on the ground layer, not over the units」. [화면 미확인]
- **없는 것**: 본편 보스용 갈래(`EnemyCannon10`·`11`의 `projectile_trap_cnnon_large`, `cnnon_a[effect_manager]`의 `SelectBossTarget` 갈래)는 규정과 무관. 대포 모델의 발사 클립(`FixedMuzzle`의 `_clip`)은 3D 보드가 움직이지 않는다.
- 시험: `test/render/cannon-fx.test.js`(세우기·타격 지점 표식·정비 중 포격·이벤트별 이펙트·총구 자리·다른 판 대포·부서질 때·추출 바인딩), `test/seasons-act3-stages.test.js` 「规程 盐坨子炮: a passenger stays…」(시뮬 신호). **화면은 안 봄**.

## 11-08 갱신 이펙트 번들 여섯 대조 (2026-11-10)

CN 11-08 갱신으로 바뀐 이펙트 번들 중 우리 추출물(EN)이 있는 여섯 — 아코르트·시빌라이트 에테르나·트라고디아·프라마닉스 더 프레리타·비비아나·위 — 를 CN에서 따로 뽑아 비교했다: 프리팹 수·노드·입자·텍스처(바이트까지)가 모두 같고, 다른 것은 재질 577개에 새로 적힌 float `_PremultiplyAlpha` 5뿐이다. 5는 `fxplayer.js`가 이미 값이 없을 때 쓰는 기본값(SrcAlpha; 1이면 미리 곱함)이라 그림이 같다 — 다시 뽑지 않는다. CN에만 있는 새 필드 둘: `OnFinishAnime._needStopParticleSystemWhenRecycle`(트라고디아 S3 셋, 이름으로 보아 풀에 돌려질 때 입자를 멈춤 — 우리는 이펙트와 함께 지움, `fx_coverage.py`에 분류)과 `ParticleEffect._disableBattleEffectShrink` 1(프라마닉스 더 프레리타 `sbell2_skill_03_hit`, 이미 0으로 가정하고 다르면 보고하는 필드).

## 레이지 아이언하이드의 이펙트 (2026-11-10, 공식 클라에서 확인)

규정 숨김 기물 레이지 아이언하이드(`char_618_acrbot`)의 이펙트는 자기 이름의 번들이 아니라 CN의 공용 `battle/prefabs/effects/char.ab`에 `char_acrbot_*`로 있다(EN에는 그 번들에 없음). `add_operator.py`의 공용 묶음 단계가 `common_*`처럼 그 오퍼레이터의 `char_<코드명>_*`도 그 charpack이 있는 클라의 `char.ab`에서 그 묶음(`acrbot`)으로 뽑는다(일곱 개). 재능 1 야만의 심장의 쓰러짐 폭발 `projectile_chr_acrbot_t2`는 `_effectsWhenStart` `char_acrbot_ability_02_die_01`을 그 칸에 — 키트의 `aoe` `acrbot_t2` 때(`kitofficial.js`). 확인: `test/render/season-pieces-fx.test.js`, `kit-event-fx`, `node tools/fx-wiring-report.mjs --id char_618_acrbot`(못 튼 것 0). [화면 미확인]

## 유키 마코토 페르소나 (2026-11-12, 공식 클라에서 확인)

선발 유키 마코토(`char_4217_makoto`)의 <대역>은 고른 스킬의 페르소나 모드(`Stand_S1` 오르페우스, `Stand_S2` 타나토스, `Stand_S3_1` 타나토스 →
`Stand_S3_2` 오르페우스)다. CN charpack의 프리팹 필드와 버프 템플릿으로 이었다. 클립은 render.md 같은 이름 절.

- 모드: 공용 인형사 form 'doll' + 스킬 번호 → 그 페르소나 모드(`fxmap.js FORM_HELD_MODES`), S3 치명상 뒤의 form 'orpheus'(키트가 fx `persona`로
  보냄 — form fx라 숨은 탭·나중 뷰도 앎) → `Stand_S3_2`. 그 모드의 공격 이펙트(`modes.json` 시전·명중·`clipFx` — S3 타나토스는 `Attack_A`/`_B`
  차례)와 부착 이펙트(각 모드 Talents 버프의 `overrideEffectKey`·범위)가 그 모드의 것. 부착 이펙트는 기본 모드 이펙트처럼(`defaultModeFx`) 클라가
  모드를 바꾸는 순간부터 그린다: `makoto_delayed_switchend` 0.99초 뒤 `makoto_switchend`의 SwitchMode — SwitchEnd 시작 0.99초 뒤(들어갈 때
  1.99초째, S3 교체 1.49초째, `DOLL_SWITCH_FX` `mode`). 돌아가는 교체가 시작되거나 쓰러지면 끝.
- 교체의 일회 이펙트(`DOLL_SWITCH_FX`, `fxgame.js personaFx`): 들어갈 때 SwitchEnd의 `BuffToOwner`(`_runActionOnEvent` 2 ON_CAST_START, 본체
  `SwitchOut` 1초 뒤)가 `makoto_change_01_effect` → `makoto_change_01`(BUFF_SOURCE = 그). S3 교체도 같은 것을 `ChangeBegin` 0.5초 뒤. 돌아올 때는
  언제나 총공격 교체(모든 선발 폼에 재능 2가 있고, <대역>으로 쓰러지면 교체가 아님): 그 순간 `makoto_on_enter_normal` →
  `makoto_allout_attack_effect` ON_BUFF_START `makoto_talent_finish_01`(그 자신 — 같은 그룹의 다른 유키 마코토는 FinishBuff), 0.3초 뒤
  `makoto_switchend2normal_talent_2_effect`(lifeTime 0.3) ON_BUFF_FINISH `makoto_change_01`·`makoto_talent_chance_01`.
- 키트 순간(`kitofficial.js` hit·kitHit, `op-makoto.js`): S2 공격 피해 `makoto_s2_fear_damage` → 대상에 `makoto_skill_02_hit_01`, 처형
  `makoto_s2_fear_aura_inst_kill` → `_hit_01_finish`; S3 타나토스 공격마다 `makoto_s3_1_attack_weak_effect` → `makoto_skill_03_p1_weak_01`, 그리고
  `makoto_s3_1_standin` ON_CALCULATE_DAMAGE `CheckDamageType` — 물리 `_hit_02`, 마법 `_hit_01`(키트가 약점 대미지의 결과 종류를 순간 이름에 담음);
  S3 오르페우스 `makoto_s3_2_be_healed` ON_BUFF_START → 고른 아군에 `makoto_skill_03_p2_heal_01`(치료 0.5초 전, 키트 `kitHit` `makoto:heal`). 총공격
  피해(`SplitDamageByMultiAttack`)에는 이펙트가 없다 — 키트의 옛 순간 이름(없는 프리팹)은 뺐다.
- S1 오르페우스: 치료와 마법 공격은 대상 쪽별 자식(위 「대상 쪽별 능력」 2026-11-12 줄) — 치료 휘두름은 `start_01`, 아군에 `heal_01`; 공격은
  `start_02`·`trail_01`·`hit_01`.
- 그 모드에 묶인 명중이 없을 때 이름 규칙으로 넘어가지 않는다(`attackHit`: form이 붙잡는 모드의 명중은 그 바인딩과 키트 순간뿐) — 전에는 페르소나 명중마다 본체의
  `makoto_attack_a_hit_01`이 나왔다.
- [추정·CN] S3 타나토스 모드의 `Talents` 버프 `overrideEffectKey`는 `makoto_skill_03_p1_buff_01_L` 하나이고 번들에 `_R`도 있다 — 좌우 고르기는
  다른 `_L`/`_R` 쌍처럼 `fxgame.js play`의 짝 규칙에 맡김.
- 확인: `test/render/makoto-fx.test.js`(추출값·모드·표·계획, 실제 키트의 순간·`persona`·`kitHit`), `makoto-persona.test.js`(클립),
  `fx-bindings`·`cond-cast-fx`(목록에서 지움). [화면 미확인: 아레나 2배속]


## 적 채널 스킬의 줄 투사체 (2026-11-14, 공식 클라에서 확인, 관리자 제보 「축제 재즈 연주가의 불꽃 줄기가 대체 빔」)

- 대상: 채널 동안 투사체가 대상에 이어진 줄로 남는 적 스킬 — 투사체가 `LassoProjectile`·`HarpoonMovement`·`HarpoonRenderer`(`enemy-modes.json`
  `proj.link`). 축제 재즈 연주가(`enemy_10034_cnvsax`) 「광란의 연주」(`fire`, `projectile_enemy_cnvsax`: `_linkDuration` 3600, 속도 10)와
  살카즈 왕정군 정예 캐스터(`enemy_1275_dwlock_2`) 죽음의 눈(`DeathEye`, `projectile_enemy_dwlock_line`: `_linkDuration` 8, 속도 8).
- 공식 동작: `HarpoonRenderer`가 `_mainEffect`(`proj.trail`: `enemy_cnvsax_skill_line_01`·`enemy_dwlock_skill_line_01`)를 만든다 — `_spawnOnSource`면
  쏜 적 위(그 이펙트의 붙는 자리대로), 아니면 투사체 몸 밑(줄 머리를 따라감). 매 틱 그 이펙트의 LineRenderer 전부에 두 점을 넣는다: 첫 점 = 쏜 자리
  (`_mountPointType`, `proj.mount`), 둘째 점 = 뻗는 동안은 투사체 몸, 닿은 뒤엔 대상의 점. 투사체가 멈추면(시전이 끝날 때 — `_waitForProjectileInvalid`인
  `RangedAttack.OnCastEnd`가 투사체를 지움) 이펙트를 `FinishMe`로 끝낸다(서서히 사라짐). 재즈 연주가는 `_spawnOnSource` 1, 정예 캐스터는 0.
- 우리: 시뮬의 채널 시작 fx `enemySkill` { `tgt`, `dur` 또는 `hold` }에서 `fxgame.js elassoStart`가 그 줄을 그리고(`startLine`: 첫 점
  = 적의 `proj.mount` 점, 둘째 점 = `proj.speed`로 뻗는 머리 → 대상의 HIT 점), 시전이 끝나면(`enemySkillEnd`, 끊긴 `deathEyeEnd`) 그때 사라지게 한다.
  줄은 투사체가 나갈 때 뜬다(2026-11-26, `fxgame.js elinkLead`): 채널 기록(데이터 `skillCast.*`, 시전 자신 또는 순차 묶음의 첫 자식)이 공격 이벤트를 안
  기다리고(`wait` 0) 투사체를 쏘면 그 `_preDelay`(`pre`) 뒤 — 정예 캐스터 `LineAttack` 0.6초, 시뮬 `castStrikeAt`과 같은 값이라 줄 머리가 속도 8로 대상에
  닿는 때가 시뮬의 연결(`beam` `deathEye`)이다. 그 전에 시전이 끝나거나(기절 등 → `enemySkillEnd`) 적이 쓰러지면 줄은 안 나간다. 재즈 연주가 `fire`는
  `wait`가 없어 시전 시작 그대로. 이전: 키트 `fire`가 시작에 대상을 돌려줘 정예 캐스터 줄도 시전 시작에 떴다. 재발 방지: `test/render/eskill-lasso.test.js`
  「萨卡兹王庭军精锐术师」 두 경우(0.6초에 나가 연결 때 닿음, 0.6초 전 기절이면 줄 없음).
  두 스킬은 엔진의 시전이 알린다(2026-11-15, `content/enemies.js castSkill`: 채널이 `_waitForAttachFinishEvent`라 `hold` 1, 대상은 키트 `fire`가 돌려준 것,
  끝은 투사체가 사라져 시전이 끝날 때 `chanEnd` — sim.md 「투사체 채널 스킬은 채널 동안 시전이다」; 전에는 키트 `castFx`가 `dur`·`tgt`를 실었다). `hold`인
  줄의 상한은 `ESKILL_HOLD_CAP`(40초). 추출기
  `enemy_bindings.py`가 `_spawnOnSource`를 `proj.onSrc`로 읽는다. 줄이 그려지는 동안 시뮬의 대체 빔(`beam` `jazzFire`·`deathEye`·`deathEyeEnd`)은 안
  그린다 — 줄 이펙트가 추출 안 됐으면 대체 빔이 그대로 남는다.
- 같은 길로 길이를 아는 채널(`enemySkill`의 `dur`)은 그 길이 동안, `hold`인 채널은 `enemySkillEnd`까지 붙잡힌 스킬이다(`eskillFx` `hold`·`holdFor`): 시전 끝(ON_CAST_END)까지 가는 시전
  이펙트(정예 캐스터 `enemy_dwlock_skill_start_01`)와 `_onlyOnce` 타격 이펙트(`enemy_dwlock_skill_hit_01`)가 채널 끝까지, 채널의 타격마다 그 스킬의
  타격 이펙트(재즈 연주가 `enemy_cnvsax_hit_02`)가 처음 3초만이 아니라 끝까지 난다.
- 재즈 연주가 이펙트 루트의 불꽃 입자(원뿔 방출)의 방향: `HarpoonRenderer`는 만든 이펙트를 돌리지 않는다(대상 쪽으로 도는 것은 `_rotateToTarget`인
  투사체 몸뿐) — 그 이펙트 자신의 회전 설정(`_rotateType` 1, 다른 이펙트와 같은 `play` 규칙)대로.
- 회귀 방지: `test/render/eskill-lasso-coverage.test.js` — 바인딩(`tools/assets/local-enemy-bindings.json`)에서 줄 이펙트가 있는 연결 투사체를 쏘는 적
  능력 전부가 `test/render/eskill-lasso-list.js`에 있어야 한다(`LASSO` 이 길로 그림·`OTHER` 다른 길·`TODO` 아직 대체 그림; 능력 경로의 `Skills/` 뒤 스킬을 시뮬이 안 쓰면 `test/content/enemy-not-cast-list.js`). `LASSO`는
  실제 키트로 채널 fx에 `dur`·`tgt`가 실리고 그동안의 대체 빔이 모두 `LASSO_BEAMS`인지 본다. 새 적·시즌·재추출이 이런 능력을 더하면 넣을 때까지 실패한다.
  지금 `TODO` 없음.
- 가상적: 총(`enemy_9017_achunt`·`_2`) 스킬 3 【盲信之誓】의 사슬(2026-11-14): 투사체 `projectile_enemy_achunt_ray`는 `LaserProjectile`(몸 `_mainEffect`
  `enemy_achunt_chain_end`, `_linkDuration` 100000)·`HarpoonMovement`(속도 10, `_stayWhenReached`)·`HarpoonRenderer`(`_mainEffect` `enemy_achunt_chain`,
  `_hookStartPoint` 1·`_hookedStartPointType` 1 = HIT)다. 그래서 줄은 총의 HIT 점에서 「碎铳之簧」으로 뻗어 붙은 채 남고, 몸 이펙트는 줄 머리에 탄다.
  시뮬은 용수철마다 1초마다 `link` { `from` 총, `to` 용수철, `kind` 'faithLink', `dur` }를 낸다(`bosses.js`). 화면은 그 줄과 몸을 한 번 만들고
  `link`마다 `dur` + 0.25초씩 늘리며(`fxgame.js efaithFx`, `linkLine`), 대체 선은 안 그린다. 용수철이나 총이 쓰러지면 줄도 바로 끝난다.
  추출기 `enemy_bindings.py`는 `HarpoonRenderer`의 줄을 `proj.rope`, 걸린 시작점을 `proj.hook`으로 읽는다. 전에는 두 `_mainEffect`가 `proj.trail` 하나로
  섞여, 첫 칸이 몸 이펙트였다. 줄 투사체는 이제 `rope`을 먼저 쓴다. 확인: `eskill-lasso.test.js` 「假想敌：铳」(실제 키트, 고치기 전 실패). 이펙트 golden:
  hidden-boss_9-pair·solo. [화면 미확인: 아레나 2배속]
- 충격지계(`enemy_9027_acfnca`, 가상적: 기계의 부속) 【위광 충격】의 레이저(2026-12-14, 공식 클라에서 확인 — CN 투사체·이펙트 프리팹): 능력 `Bound`의 투사체
  `projectile_enemy_acfnca`는 다른 충격지계에 붙고(`AttachToTarget`) `LaserHitBehaviour`(`_laserWidth` 2.9)의 상자를 두 충격지계 사이에 둔다(시뮬 규칙은
  sim.md 「투사체가 닿고 멈추는 때」). 그 그림은 같은 투사체의 `BoxColliderLineEffectBehaviour`(`_lineEffectKey` `enemy_acfnca_line_01`, `_heightOffset` 0)다.
  그 이펙트는 월드 공간 LineRenderer 셋(폭 0.22·0.22·0.26, `m_Loop` 참, 재질 `acfnca_07`~`_09`)뿐이다. 그 클래스는 CN에만 있어 필드만 안다
  [추정·CN: 선마다 상자의 네 모서리를 지나 닫힌다(`m_Loop`과 선 폭으로 본 것), 높이는 바닥 위 `EDGE_Z` + `_heightOffset`]. 전에는 추출기가
  `_lineEffectKey`를 안 읽어 그 이펙트가 추출되지 않았고, 시뮬의 fx `link` `acfncaLaser`(시작과 1초마다)가 일반 대역 빔으로 그려졌다.
  우리: `enemy_bindings.py`가 그것을 `proj.boxLine`(0이 아니면 `boxLineZ`)으로 읽는다. 시뮬은 `link`에 상자 폭 `w`를 싣는다(`bosses.js kitArmor`, 상자 폭의
  출처는 시뮬 하나). `fxgame.js eboxLineFx`는 그 선을 한 번 만들고 매 프레임 두 충격지계 사이 상자의 네 모서리로 잇는다(`setPath`, 움직일 때만).
  `link`마다 `dur` + 0.25초씩 늘리고, 둘 중 하나가 쓰러지면 바로 끝낸다. 시뮬의 레이저도 그때 멈추므로(`_stopWhenSourceInvalid`·`_stopIfTargetDead`)
  멈춤 신호는 따로 없다. 대체 빔은 안 그린다. 재발 방지: `test/render/acfnca-fx.test.js` 「【威光冲击】」(고치기 전 실패),
  `test/seasons-act3-enemies.test.js` 레이저 시험(`w`). [화면 미확인: 공식 화면과 나란히]
- 일반 공격의 연결 투사체(2026-11-14): 완구 외발자전거(`enemy_10018_sgrobh`)의 작살 `projectile_enemy_sgrobh_1`/`_2`(`HarpoonMovement` 속도 30,
  `_linkDuration` 0.2, 줄 `enemy_sgrobh_attack_01`/`_02`)는 데이터에 `shot`이 없어 시뮬이 바로 맞힌다. 화면은 그 `atk`에서 줄을 대상까지 뻗어(속도 30)
  닿은 뒤 0.2초 두고 사라지게 한다(`fxgame.js elinkShot`, 채널과 같은 `linkLine`). 대체 화살은 안 그린다. 두 대상을 치면 줄도 둘이다. 전에는
  `etrailShot`이 연결 투사체를 건너뛰어 줄이 없었다. 확인: `eskill-lasso.test.js` 「玩具独轮车」(실제 키트, 고치기 전 실패). [화면 미확인: 아레나 2배속]
- 확인: `test/render/eskill-lasso.test.js`(실제 키트 두 적: 줄이 놓이는 곳·대체 빔 안 그림·끝까지 타격 이펙트·일찍 끝남·추출 안 된 줄). [화면 미확인: 아레나 2배속]

## 적 프리팹 모드별 능력 — 갑주 복제 Back_End (2026-11-14, 공식 클라에서 확인)

- 대상: 이름이 같은 능력이 여러 모드에 있는 적(`Modes/<모드>/Body/Skills/<이름>`). '갑주를 베는 검'·'갑주를 부수는 해머'(`enemy_9014_acstma`·`enemy_9015_acstmb`)의
  등장 능력 `Skills/2`(별칭 `BornAnim`)가 그렇다. 첫 모드는 클립 `Born`/`Revive`와 `enemy_acstma_revive`·`enemy_acstmb_revive`를 쓰고, 복제의 모드
  `Back_End`는 클립 `Back_End`와 `enemy_acstma_back_end`·`enemy_acstmb_back_end`를 쓴다. `Back_End`는 `Idle`·`Move`를 `Idle_B`로 바꾼다.
- 전에는 추출기가 모드별 능력을 한 덩어리(`skills["2"]`)로 섞었고, 시뮬이 복제를 첫 모드로 두어 화면도 첫 모드처럼 그렸다.
- 우리: `enemy_bindings.py render_entry`가 첫 모드(모드 없는 것 포함)의 능력을 `skills`에 두고, 다른 모드의 것이 그와 다르면 그 모드의
  `modes[i].skills`에 둔다. `fxgame.js eskillPart`는 지금 모드(`emodeOf`)의 것을 먼저 본다. 복제는 시뮬이 형태 `backEnd`로 알리고(`sim.md`
  「刺胄之弹 도착 장판」 끝 줄), `units.js FORMS`가 `Back_End`를 튼 뒤 `Idle_B`에 두며, `FORM_MODES`가 그 형태를 모드 `Back_End`로 잇는다. 그래서 그 클립에서
  그 모드의 이펙트가 난다.
- 같이 갈라진 적: '즈자이'(`enemy_1517_xi`) `CrossAttack`의 `enemy_xi_skill_01_start_02`는 모드 `Reborn`(2형태)만의 것이 되었다. 이펙트 golden roster-011·040에서
  첫 형태 줄이 빠졌다. 제셀톤 윌리엄스(`enemy_1516_jakill`) `Enhance`, 동글이(`enemy_2085_skzjxd`) `StateListener`도 갈라졌다. 앞의 둘은 `FORM_MODES`로 2형태가 이어져
  있고, 동글이의 그 능력은 이름으로 불리지 않는다(2026-12-10부터 동글이의 `Shield_Back`도 `FORM_MODES`로 이어져 `enemy_skzjxd_buff_01`을 띄운다).
- 재발 방지: `test/render/blade-back-end-fx.test.js`(실제 키트의 형태 신호, `FORMS`, 모드별 이펙트, 추출본 대조). [화면 미확인: 아레나 2배속]

## W의 폭탄 C4 (2026-11-14, 공식 클라에서 확인)

- 대상: W(적, `enemy_1504_cqbw`)의 스킬 `C4` — 투사체 `projectile_enemy_cqbw_s1`이 대상에 붙어 수명(3.2초) 동안 있다가 멈춘다(시뮬 쪽 규칙은
  `sim.md` 「투사체를 기다리는 적 스킬 넷」).
- 공식 동작: 붙을 때 `_effectsToTargetWhenStart` `enemy_cqbw_skill_01_buff`(프리팹 6초)를 대상에 틀고, 멈출 때 `Projectile.OnProjectileStop`이 그것을
  `Effect.FinishMe`로 끝낸 뒤 그 자리에 `_effectsWhenReached` `enemy_cqbw_skill_02_hit`을 튼다. 대상이 그새 쓰러지거나 떠나도 멈춤은 온다.
- 전에는 둘 다 안 났다: 대상 표식은 시뮬 fx에 대상이 없어 안 났고, 폭발 이펙트는 피해(`eskillHit`)에 묶여 있었다. 그런데 그 피해가 시전 3.2초 뒤라 3초 창을
  넘겼고, 대상이 없으면 피해도 없었다. 그 자리에는 시뮬의 대체 폭발이 그려졌다(이펙트 golden roster-004·021에 C4 줄이 없었음).
- 우리: 키트(`content/enemies/leaders.js`)가 붙일 때 `telegraph` { `kind` 'c4', `tgt`, `dur` }, 멈출 때 `explode` { `kind` 'c4', `caster`, `tgt` }를 보낸다.
  `fxgame.js estuckFx`(`STUCK_SHOTS`)가 표식을 멈출 때까지(늦어도 수명 + 1초) 대상 위에 붙잡아 두고, 멈출 때 폭발을 대상 위에 튼다. 대상이 없으면
  `explode`의 자리에 튼다. 뒤따르는 피해에서는 다시 틀지 않는다(`eshotLand`). W가 먼저 쓰러져도 붙일 때 본 W의 바인딩으로 그린다. 대체 고리·폭발은
  그리지 않는다.
- 재발 방지: `test/render/stuck-shot-fx.test.js`(실제 키트 이벤트: 대상 위 표식·폭발 한 번·대상과 W가 없을 때 그 자리). [화면 미확인: 아레나 2배속]

### 팔라스 기운 충만 — 출처별 이펙트 (2026-11-16)

- 공식 클라에서 확인: 재능 1 「영웅의 탄생」은 charpack `Talents/1`의 오라가 「미노스」 태그 아군 모두에게 버프 `peak_performance[inf]`(블랙보드 `effect` =
  `pallas_buff_01_start`)를 준다. S3 「용감의 축복」은 보유자에게 템플릿 `pallas_s_3[peak]`의 ON_BUFF_ENABLE이 같은 키의 버프(블랙보드 `effect` =
  `pallas_skill_03_buff_03`)를 준다. 둘 다 `loadFromDB`라 모양은 클라 버프 표의 행: 템플릿 `peak_performance`, `disableOverride` 참(같은 키 두 개가 함께
  남는다). 템플릿의 `CreateBuffWithOverrideEffect`(빈 `_effectKey`)가 체력이 비율을 넘는 동안 `peak_performance[effect]`로 그 블랙보드 이펙트를 쥔다.
  공격력은 `peak_performance[atk]`의 `priorityBBKeys` `atk`로 높은 쪽 하나(시뮬 그대로).
- 둘 다 맞는 유닛(S3 중 팔라스 자신, 또는 미노스 보유자)에는 두 이펙트가 함께 걸리고, S3 프리팹 루트의 `pauseOther`가 재능 것을 멈춘다(재생기 `stepPauses`).
- 고친 것: 키트(`op-pallas.js`)가 기운 충만 버프를 보이는 상태로 내고 `fxTag` 비트(`PEAK_T1` 1·`PEAK_S3` 2)에 조건이 맞는 출처를 싣는다. 비트가 바뀌면 버프를
  지웠다 다시 붙여 새 `fxTag`를 보낸다(휴머스와 같은 길). `fxstatus.js KEY_FX 'talent:pallas:peak'`가 비트대로 두 프리팹을 그린다. 전투 골든은 `status` 사건 수만 움직임.
- 바인딩 행: `fx_bindings.py`는 블랙보드 `effect`의 템플릿을 버프의 `templateKey`나 키 접두로만 알아내 `loadFromDB` 버프를 건너뛰었다(이 두 프리팹이
  `nameless`로 남은 원인). 이제 EN 클라 버프 표(`tools/local-extract/buff_db.py`)의 행에서 템플릿을 읽고, 풀이 부르는 템플릿 안의 `loadFromDB` 버프도 훑는다.
  더해진 행은 이 둘뿐이다(5274 → 5276). CN 클라의 버프 표는 클래스 필드가 더 있어 번호가 달라 읽지 않는다.
  같은 날 `loadFromDB` 버프의 `overrideEffectKey`도 표의 행에서 읽는다(`Rows.resolve` — 옆에 적힌 템플릿·이펙트 칸은 비어 있고 클라는 표의 행을 쓴다,
  블랙보드는 옆에 적힌 것): 행 수는 그대로 5276, 76행이 `fx`·`tpl`만 얻었다(감속 `buff_sluggish` 34·기절 `buff_stun` 24·침묵 `buff_silence`·공포
  `common_buff_fear`·`disarmed_combat`의 `common_buff_thrill`, 나머지는 템플릿만). 이 공용 상태 이펙트는 이미 상태 스펙(`STATUS_FX`)이 그리므로 연결 보고
  (`unplayed`·`nameless`·`overlap`·`foreign`)는 앞뒤가 같고, `plays.json`은 손 계획이 프리팹을 직접 주는 세 키(지마 더 레이징 타이드 공격·글래디아 S3 그물·베토치키 S2
  `SpAttack`)만 대상 버프 이펙트를 더 얻었다 — 그리는 것은 바뀌지 않는다. prefab의 `loadFromDB`는 `1`로, 템플릿 자료는 `true`로 적힌다(참/거짓으로 볼 것).
- 확인: 디버그 아레나 2배속 정예 S3 — 시작부터 `pallas_buff_01_start`(발밑 금빛 고리, `fxTag` 1), S3 중 `fxTag` 3에 두 이펙트, 콘솔 오류 0. [화면 미확인: 미노스가 아닌 보유자의 S3 것만, 공식 화면과 나란히]
- 재발 방지: 원인 제거 — `fx_bindings.py`가 버프 표로 `loadFromDB` 버프의 템플릿을 읽음; `test/content/op_pallas.test.js`(출처별 `fxTag`), `test/render/status-buff-fx.test.js`(비트 → 프리팹), `test/render/fx-bindings.test.js`(인용 키의 행)

### 유넥티스 쓰러짐 이펙트 — 모드 조건 (2026-11-16)

- 공식 클라에서 확인: 유넥티스(`char_416_zumama`)의 쓰러짐 이펙트(프리팹 루트 `_deadEffect`) `zumama_skill_03_end`에는 `SpecifyUnitModeEffect`(`_unitModeIndex` 2,
  `_pauseOnOtherMode` 거짓)가 붙어 있다. 이 컴포넌트는 틀 때(`OnPlay`) 주인 유닛의 모드 번호(`Unit.currentModeIndex` — 프리팹 `_modes` 차례: Default 0·S2 1·S3 2)가
  `_unitModeIndex`가 아니면 그 이펙트를 바로 끝낸다(`_pauseOnOtherMode`면 멈춤, 그 뒤 `Update`가 모드가 돌아오면 다시 튼다). 그래서 공식에서는 S3 「강철의 의지」 모드에서
  쓰러질 때만 이 이펙트가 보인다 — S3 모드의 `SimpleUnitAnimatorHooker`가 `Die`를 `Skill_2_Die`로 바꾸는 것도 그 모드에서 쓰러지는 경우가 있다는 뜻이다.
  우리는 쓰러질 때마다 틀었다. 클라 전체에서 이 스크립트를 가진 프리팹은 이것 하나다.
- 고친 것: `fx_extract.py owner_follow`가 루트의 `SpecifyUnitModeEffect`를 `unitMode` `{ i, pause? }`로 싣고, 재생기(`fxgame.js spawn`)가 주인 모드가 다르면
  틀지 않는다(`fx/pause.js unitModeFinishes`; 주인 모드는 `unitModeOf` — 스킬·형태가 쥔 모드, 없으면 0). 시뮬은 쓰러지는 유닛의 스킬을 지우기 전에 끝내므로
  (`deploy.js _remove`) 렌더는 스킬 끝에서 그 순간의 모드를 기억하고(`_fxEndMode`), 같은 순간의 쓰러짐이 그것을 쓴다. `pause` 변형과 그 뒤의 `Update`는 안
  튼다 — 쓰는 프리팹이 없다.
- 재발 방지: `test/render/unit-mode-effect.test.js`(S3 중 쓰러짐 = 모드 2, 그 전에 끝난 스킬은 0 — 끝 모드 기억을 빼면 실패). [화면 미확인: S3 중 쓰러짐을 아레나·공식과 나란히]

### 이펙트 전수 보고 판정 — 셰이더 두 개 (2026-11-16)

- `Torappu/Particles-L2D/Additive`(제시카 더 리버레이티드의 명중·등장 등 11개): 클라 `[uc]shaders.ab`에서 `Particles/Additive`와 선언 속성·태그·색 혼합(SrcAlpha One)·
  컴파일된 프로그램이 같다(프로그램 묶음이 바이트까지 같음). 다른 것은 알파 채널의 대상 계수(One, `Particles/Additive`는 OneMinusSrcAlpha)뿐이라 화면에 안 나온다. 이름 규칙(`Additive`)으로 이미
  가산으로 그리므로 확인 목록(`fx_coverage.py SHADERS_CHECKED`)에 넣음.
- `Torappu/Particles/Dissolve/Dissolve Double`(레토 S2·사일런스 더 패러디그매틱 S3 버프): 픽셀 단계가 `Dissolve AB Double`·`Add Double`과 같은 식(두 디졸브 곱의 순서만
  다름)이고, 패스가 `_DstBlend`(혼합)와 `_CullMode`(컬링)를 재질에서 읽는다 — `fxplayer.js`가 이미 이 셰이더 이름으로 둘 다 읽는다(두 재질 모두 `_DstBlend` 10 = 알파 혼합).
  확인 목록에 넣음.
- 같은 날 `KNOWN`에 판정만 더한 것: `SwitchableMultiEffectByBuffStackCnt`(마비 층수 표식 `common_061_numb_01` — `fxstatus.js STACK_FX palsy`가 그림, `hand`), 클레멘티아 S2 탄의
  CN 스크립트(`FlipViaProjectileDirection`)가 11-08 판에서 필드 `_flipBySourceFace`(값 0)를 더해 보고 키가 바뀐 것(판정은 그대로).

### 이펙트 전수 보고 판정 — 이미 있는 오퍼레이터의 필드 일곱 (2026-11-16)

전수 보고 `NOT HANDLED` 중 이미 있는 오퍼레이터의 것 7줄. 넷은 재생기에 들이고 셋은 그리는 것이 없다고 판정했다. 화면 확인은 아직(관리자 메모의 아레나 확인 목록).

- **선 끝이 시작에서 자라남** — 로고스(`char_4133_logos`) S2 「제유」의 잠금 선 `logos_skill2_line_01`: `LineEffectEmitterDynamic`의 `_tweenEndPosition`·`_tweenDuration` 0.2.
  공식 클라에서 확인(`LineEffectEmitterDynamic.OnPlay`가 `m_lerpTime`을 0으로, `_UpdateMountPoint`가 매 프레임 `m_lerpTime`에 시간 배율이 걸린 델타를 더함): 끝점 =
  lerp(시작 마운트 점, 끝 마운트 점, clamp(t / `_tweenDuration`)) + `_endPosOffset`(시작 오프셋은 보간에 안 들어감), t가 길이를 넘으면 끝 마운트 점 + 끝 오프셋. 추출기는
  원래 `lineDyn.tween`으로 싣고 있었고 재생기가 안 읽어 선이 처음부터 대상까지 붙어 있었다 → `fxgame.js stepLine`이 첫 프레임부터 전투 시계로 키움(`lineTween`·`lineTweenEnd`).
  재발 방지: `test/render/line-tween.test.js`.
- **충돌 부 방출기** — 아이린(`char_4009_irene`) S3 「판결」의 `irene_skill_03_range_02`: 탄(`zidan`)의 부 방출기 셋(`star_01`·`star_hei`·`suduxian`)이 type 1(충돌), 탄에는 평면 하나와
  충돌 모듈(`lifeLoss` 1 = 맞으면 사라짐). 재생기는 type 0(생성)만 묶어서, 셋이 부 방출기가 아닌 보통 시스템으로 제 노드에서 스스로 터졌다(시작 때 별 둘, 0.5초마다 불꽃) —
  이제 충돌 모듈이 있는 시스템의 type 1 대상은 스스로 방출하지 않고, 입자가 평면에 맞은 자리에서 대상 버스트 개수의 합만큼 한 번 방출한다(`fxplayer.js emitHitSubs`).
  [추정·엔진: 충돌로 터지는 부 방출기가 버스트 합을 내고 시간당 방출은 안 씀 — 추출본의 그런 대상은 모두 0초 버스트 하나, 시간당 0이라 차이가 안 난다.] 실제 추출본을
  node에서 돌려 0.2~0.4초(탄이 바닥에 닿는 때)부터 맞을 때마다 나오는 것을 봄. 재발 방지: `test/render/fx-particle-modules.test.js` 「collision sub emitters」.
- **클립이 버스트 개수·거리당 방출을 움직임** — 메커니스트(`char_4230_mcnist`) S3 소환물 `token_mcnist_mcgraf_skill_03_trail_*` 6개: 클립 끝(0.33→0.37초)이 시간당 방출과 함께
  `EmissionModule.rateOverDistance.scalar`와 첫 버스트 개수(`EmissionModule.m_Bursts.Array.data[0].countCurve.scalar`)를 0으로 내린다. 우리는 시간당만 내려서 0.5초마다 도는
  번개 버스트와 거리당 방출이 클립 뒤에도 남았다 → 추출기 `ANIMATED_VALUES`와 재생기 `PS_ANIM`에 거리당 방출·버스트 0~7의 개수. 원인 제거: 클립 바인딩 이름 찾기
  (`fx_extract.py binding_name` → `type_paths(lists=True)`)가 리스트 안을 엔진의 이름 꼴(`<리스트>.Array.data[i]`)로 훑어, 이름 없는 `attr:<crc>`로 보고되던 버스트 개수가 이름으로
  나온다. 재발 방지: `test/render/fx-clip-values.test.js` 「bursts' counts」·「names list elements」.
- **세로 빌보드(렌더 모드 3)** — 에벤홀츠(`char_4046_ebnhlz`) 소환물(`token_10024_ebnhlz_rcube`) 오라 `token_ebnhlz_buff`의 `quan`: 재생기가 모드 3을 0(빌보드)으로 바꿔 넣어,
  이 시스템은 정렬 2(Local) 때문에 x축으로 약 60° 기운 노드 평면의 사각형으로 그려졌다. 이제 셰이더 갈래가 따로 있음 — Unity 설명대로 위는 월드 위쪽(장면 +z),
  옆은 카메라 오른쪽 축을 수평으로 눕힌 것 [추정·엔진: 카메라 위치가 아닌 축 기준], 크기는 카메라를 보는 사각형처럼 장면 단위. 렌더 정렬은 빌보드 모드에만 쓰인다
  [추정·엔진]. 재발 방지: 없음(셰이더 갈래, 화면 확인 대기).
- **그리는 것 없음 셋**:
  - 슈(`char_2025_shu`) 재능 `shu_talent_buff_01`·`_02`의 `FxUVTweenerAdvance.extraMapSettings[].mapST`(0.741·0.494 등): 공식 클라에서 확인 — `FxUVTweenerAdvance.Awake`가 켜진 맵마다
    `mapST`를 재질의 `<mapName>_ST`로 덮어쓴 뒤에 `OnEnable`·`Update`가 쓴다. 직렬화된 값은 편집기에 남은 사본이고, 재질 값에서 시작하는 재생기가 이미 같다. 같은 이유로
    `mapST`가 0인 맵(적·맵 이펙트 수십 개)도 타일링 0이 되지 않는다. `fx_coverage.py KNOWN`의 추정 판정을 `none`으로.
  - 아스트젠(`char_135_halo`) S2 선 `halo_skill_02_line`의 `trai4l_ab_dm`(LineRenderer `alignment` 1): 노드와 렌더러가 둘 다 꺼져 있어 추출되지 않는다. 원인 제거: 꺼진 선·꼬리
    렌더러의 값 검사를 보고가 건너뜀(`fx_coverage.py _line_on`).
  - 아스트젠 S2 버프 `halo_skill_02_buff_02`의 `shandian` 클립 값(상수 0): 이름이 `ShapeModule.boxZ` — 옛 Unity의 상자 크기 이름으로, 이 엔진의 ParticleSystem 애니메이션
    이름에는 없다(상자 크기는 `m_Scale`, 두께는 `boxThickness`). 묶이는 것이 없다 → 추출기가 `OLD_PS_NAMES`로 이름 붙이고 `KNOWN`은 `none`.

### 이펙트 전수 보고 판정 — 새 시즌 선발의 필드 (2026-11-16)

전수 보고 `NOT HANDLED` 중 새 시즌 선발 오퍼레이터(유키 마코토 `char_4217_makoto`, 메커니스트 `char_4230_mcnist`, 테리토리야 `char_4246_dminon`)와
팽 더 파이어 샤픈드(`char_1036_fang2`)의 16줄. 프리팹은 CN 클라에만 있지만 클래스 넷(`SwitchableBackEffect`·`BuffsKeyAnimatorTrigger`·
`SetAnimatorTriggerByCondition`, Unity 기본 셰이더)은 EN 클라에도 있어 공식 클라에서 확인했다. 12줄에 이어 테리토리야의 셰이더 속성 4줄도 같은 날 끝냈다(아래 끝 줄).
화면 확인은 아직.

- **뒷면 전환의 방향 예측** — 유키 마코토 S1 시작 `makoto_skill_01_start_01`·`_02`, S3 시작 `makoto_skill_03_p1_start_A_01`·`_B_01`의 `SwitchableBackEffect`
  `_predictFaceDirection` 1. 공식 클라에서 확인(`_UpdateFace`·`_PredictFaceDirection`): 예측이 켜지면 뒤를 보는지를 애니메이터의 면(`faceToBack` — 돌아서는 중간에
  바뀌어 한두 프레임 늦음)이 아니라 주인의 얼굴 벡터로 정한다: `MapUtil.ParseDirection(faceTo, 0.25)`가 UP이면 뒤. `_predictOnlyWhenDirectionNonBack`(기본 켬)이면
  배치 방향이 UP인 동안엔 예측하지 않고 애니메이터의 면을 쓴다(위를 보고 선 오퍼레이터가 오른쪽 위 적을 칠 때 예측은 RIGHT인데 모델은 그대로라서).
  우리 뒷면 판단은 그린 Back 모델(`entryBack`)이라 돌아서는 반 박자(0.075 s)와 모델 로드만큼 늦었고, `_oneShot`인 이 넷은 처음 한 번만 보므로 위의 적을 쳐도
  앞면 사본이 끝까지 돌았다 → `fx/pause.js backSide`(`render/face-turn.js`의 `parseDir`·`LR_ADDON`), 추출 `back.predict`·`predictAll`.
  S3 시작 둘은 `_predictOnlyWhenDirectionNonBack` 0에 CN 클라만의 `_preserveBackWhenPredictingDirection` 1(`back.preserve`): 이름대로 옆 적을 칠 때 뒷면을
  유지하는 것으로 — 모델이 옆 적에겐 Back 모델을 그대로 두는 것과 같은 `face.ud`(턴 뒤의 앞·뒤) [추정·CN: 필드 이름으로만 읽음].
  재발 방지: `test/render/fx-cn-pick-fields.test.js`.
- **`_createEffectOnStart`** — 메커니스트 평타·S1 시작 셋, 팽 더 파이어 샤픈드 S2 `fang2_skill2_attack_01_F`: 공식 클라에서 확인(`OnPlay` →
  `_CreateEffectOnStart`) — 재생 때 뒷면 사본을 멈춘 채 미리 만들고 `_UpdateFace(true)`. 멈춘 이펙트는 돌지 않으므로, 처음 뒤를 볼 때 사본을 만드는 우리
  (`fxgame.js startBack`, 주인 위·같은 속도)와 화면이 같다 → `KNOWN` `none`.
- **속도별 회전** — 유키 마코토 S2 버프·S3 버프 L/R·S3 2단 버프의 유리 조각의 `RotationBySpeedModule`: 두 상수 사이 무작위(0.611~0.785 rad/s), 속도
  구간 0~1. 추출 `mods.rotBySpeed`, 재생기는 속도별 크기와 같은 속도(속도 + 애니 속도)로 구간 위치를 잡아 수명 회전에 더한다(`fxplayer.js simulate`)
  [추정·엔진: Unity 설명대로; 이 프리팹들은 상수라 속도와 상관없다]. 재발 방지: 같은 시험.
- **Unity `Particles/Standard Unlit`** — 유키 마코토 S1 치료 `makoto_skill_01_heal_01`의 시스템 하나(`Default-ParticleSystem` 재질): `_Mode` 2(Fade)·키워드
  `_ALPHABLEND_ON`·`_SrcBlend` 5·`_DstBlend` 10, 플립북·소프트 입자·왜곡·발광·조명 끔. Unity 기본 셰이더라 색은 `_Color` × 정점색 × 텍스처(×2 없음)인데, 재생기가
  Torappu 셰이더처럼 2배로 그렸다 → `fxplayer.js makeMaterial`(`stdUnlit`), `SHADERS_CHECKED`. `disabledShaderPasses`(GRABPASS: 왜곡 끔)·`stringTagMap`
  (RenderType)은 그리는 것 없음. 재발 방지: 같은 시험.
- **버프로 애니메이터 트리거** — 유키 마코토 대역 S2 공격 `makoto_skill_02_start_01`(Stand_S2 모드의 시전): 루트의 `SetAnimatorTriggerByCondition` +
  `BuffsKeyAnimatorTrigger`(`_triggerKeyPairs` [`none` ← `makoto_standin`], `_defaultVal` `end`). 공식 클라에서 확인(`GetValue`·`OnPlay`·`Update`): 주인이 쌍의 버프를
  가지면 그 트리거, 아니면 기본값; 재생 때 한 번, 그 뒤 값이 바뀔 때마다 앞 트리거를 풀고 새 트리거를 건다. 애니메이터 매개변수는 `end` 하나라 대역인 동안은
  아무 일 없고, 이펙트가 도는 중에 본체로 돌아가면 `end` 상태(사라짐)로 넘어간다. 추출 `animBuff`, 재생기 `stepSm`(`buffTrigger`), 버프는 주인 뷰로
  (`fx/pause.js viewHoldsBuff`: 키트가 `makoto_standin`을 대역 형태 `doll`·`orpheus`와 함께 붙이고 떼므로 `info.form`). 재발 방지: 같은 시험.
- **`TrailEmittingControl`** — 메커니스트 평타 `mcnist_attack_01_hit_02`·`_start_02`의 루트: CN 클라에만 있는 클래스(직렬화 필드 없음, CN 번들의 MonoScript 이름).
  이름대로 자식 꼬리(TrailRenderer 셋)의 방출을 다루는 것 — 풀에서 다시 쓰는 이펙트가 옛 자리에서 꼬리를 끌지 않게 하는 것으로 보고, 매번 새 인스턴스인
  재생기에선 그리는 것 없음 [추정·CN: 클래스 이름으로만 읽음].
- **`AlphaBlend(ZWrite)`의 림** — 테리토리야 평타 범위·S2·S3 범위·재능 범위 명중의 구(메시 입자 `sphere_01 (8)`, 재질 `dminon_Fresnel_01`·`_02`, 10 프리팹):
  `_UseRim` 1·`_RimPower` 2.5, `_RimCol`은 `_02`(평타) 흰빛 (0.976, 0.918, 0.916)·`_01`(나머지 9) 붉은빛 (0.976, 0.145, 0.116). 공식 클라에서 확인(두 클라의 `[uc]shaders.ab` 이 셰이더 픽셀 단계, 상수 이름은 패스의 매개변수 표):
  색 = 2 · 텍스처 · 정점색 · `_TintColor`, `_UseRim` > 0이면 여기에 `_RimCol.rgb` × (1 − saturate(N·V))^`_RimPower`를 더한다 — 알파(= saturate(2 · 텍스처 α · 정점 α ·
  틴트 α))에는 안 들어가고, N·V를 접지 않아(Rim 묶음의 |N·V|와 다름) 카메라 반대쪽을 보는 면은 림 색을 다 받는다. N·V는 물체 공간(카메라 위치를 `unity_WorldToObject`로)
  이라 계 크기가 고르지 않으면 보기 공간과 다르다 — 10 프리팹 모두 크기 1. `_RimCol.a`는 안 쓴다. 재생기: `fxplayer.js` `uRimAdd`·`uRimCol`(FRAG), 메시 노멀은
  `meshNormals`(Rim 묶음 + 이 경우) — 양면 노멀 프로그램이 새로 생김(render.md 「이펙트 셰이더 유지」). EN 재질은 `_UseRim`이 없어 그대로.
- **텍스처 채널 선택** — `Ram/Disturb(CustomData)`의 `_MainTexChannel` 4(`dminon_bg_ci_01_2`·`dminon_trail_01`)·`_RamTexChannel` 1(`dminon_trail_01`): 공식 클라에서
  확인 — 속성 열거가 0 RGBA·1 R·2 G·3 B·4 A이고 픽셀 단계가 0이면 rgba 그대로, 1·2·3이면 그 채널, 그 밖이면 a를 네 채널 모두에 넣는다(텍스처 α만 있는 그림을 흰 회색조로).
  `_MainTexChannel`을 선언한 셰이더 10개(`Particles`·`Particles-L2D`의 Additive·AlphaBlend·`Dissolve(CustomData)`·`Disturb(CustomData)`·`Ram/Disturb(CustomData)`)가 모두
  같은 식이라 그 이름들로 읽고(`fxplayer.js MAIN_CHAN_READ`), `_RamTexChannel`은 `Ram/Disturb(CustomData)` 둘만(`RAM_CHAN_READ`); 선택자가 없는 ZDistort 판에 남은 값은
  안 읽는다. `dminon_trail_01`은 `_RamTex`가 비어 기본 흰색이라 R = 1, 그리는 것이 같다. 재발 방지: `test/render/fx-cn-pick-fields.test.js` 「테리토리야」.
  [화면 미확인: 범위 구의 테두리 빛과 `dminon_bg_ci_01_2` 바닥 가시, 아레나 2배속]

## 안 트던 공식 이펙트 — 하루카 거품·쏜즈 중독·지마 더 레이징 타이드 재능 2·동결 OnPlayEmitterIf (2026-11-16, 공식 클라에서 확인)

공식 표에 있는데 아무도 안 틀던 줄(`test/render/fx-unplayed-local-list.js`)의 남은 몫 중 다섯 오퍼레이터 몫.

- **하루카 재능 1 거품**: 재능 능력의 `_activeBuffs` `haruka_t_1`(수명 무한, 이펙트 `haruka_talent_01_buff`)이 거품을 받은 아군에 든다. 깨질 때 `haruka_t_1_delay`의 `ON_BUFF_TRIGGER` `FinishBuffsById`가 그것을 끝내고, 그 프리팹의 OnFinishEmitter가 `haruka_talent_01_buff_hit`을 튼다. 시뮬 버프 `haruka:bubble`(보임)을 `fxstatus.js KEY_FX`가 그린다. 키트 사건 `shield`(`kind: 'bubble'`)에 `src` 하루카를 실어, 대체 방패 그림은 아군이 소환물이어도 안 그린다.
- **쏜즈 재능 1 중독**: 재능 능력의 `_additiveActiveBuffs` `thorns_t_1`(`overrideEffectKey` `thorns_buff_01_start`, LIMITED·`durationKey` 없음 — `Buff.FetchDuration`이 블랙보드 `duration`을 읽음)이 맞은 적에 든다. 키트가 중독을 걸 때마다 효과 순간 `thorns_t_1`(수명 = 중독 길이)을 그 타격에 싣고(`battle.hitFx`), `kitofficial.js hit.thorns`가 적마다 슬롯 하나로 마지막 타격부터 그만큼 든다(쏜즈마다 따로 — `independentCharacterSource`). 그가 떠나면 슬롯도 끝난다(시뮬 중독은 계속) [추정·엔진: 다른 슬롯 이펙트와 같은 처리].
- **지마 더 레이징 타이드 재능 2**: `Talents/2`의 토글(`CheckContainsBuff` `headb2_t_2[student]` — `headb2_skill_judge`가 `ON_SKILL_START`에 주고 `ON_SKILL_FINISH`에 끝냄)이 오라를 붙이고, 오라의 `_passiveBuffs` `headb2_t_2[fx]`가 그녀에게 `headb2_buff`를 든다 → 스킬 동안(`fxmap.js SKILL_HELD` `'*'`). 연구 표의 「고지대 타격·칸」은 2026-11-07에 이미 이어져 있었다(`kitofficial.js` `headb2:highland`).
- **동결(적)의 `OnPlayEmitterIf`**: `c2e_freeze`(클라 버프 표의 행)의 `overrideEffectKey` `buff_frozen_to_enemy`는 빈 루트에 `OnPlayEmitterIf` 둘. 클라 `OnPlay`: 주인이 유효할 때만, `_checkType`의 검사(1 MOTION_MODE — 주인의 `changeableMotionMode` = `_motionMode`, 2 버프 보유, 4 Spine 뒷면 일치)를 모두 통과하면 `OnPlayEmitter`처럼 튼다 — 지상이면 `buff_frozen_to_walk`(발), 비행이면 `buff_frozen_to_fly`(몸). 추출기 `fx_extract.py on_emitters`가 노드 `onPlayIf`(목록, `if` { motion })로 쓰고 렌더가 모르는 검사(2·4)면 멈춘다. `fxgame.js stepOnEmit`이 틀 때 한 번 주인의 비행 여부로 고른다(실패하면 다시 안 봄). 손 표 `FROZEN_FX`는 지움: 적 동결은 `buff_frozen_to_enemy`를 틀고 자식은 제 `_spawnLocation`에. 노시스 재능 1 `_hitEffects`의 셋(`buff_cold`·`buff_frozen`·`buff_frozen_to_enemy`)은 그 버프들의 이펙트다. 재발 방지: 원인 제거 — 추출기가 `OnPlayEmitterIf`를 읽음.
  - **감싸개 상태 이펙트** (2026-11-17, 관리자 제보 「배포 뒤 빙결된 적에 얼음이 안 나옴」): `buff_frozen_to_enemy`처럼 제 입자·클립·꼬리·선·메시 없이 틀 때 다른 프리팹만 내보내는 루트는 만들자마자 `FxInstance.done`이라, `stepOnEmit`이 「끝나는 중」으로 보고 자식을 한 번도 틀지 않았고 상태 반복이 매 프레임 루트를 새로 만들었다(2026-11-16 손 표를 지운 뒤 적 동결 얼음이 아예 안 보임). 클라의 버프 이펙트는 버프가 끝낼 때(FinishMe)까지 산다 → `playStatus`가 그런 루트를 `held`로 붙들고(`emitsOnly`), `ended(l)`가 멈추기 전까지 끝나지 않은 것으로 센다. 상태가 끝나 멈추면 `_clearWhenFinish` 자식도 같이 끝난다. 재발 방지: `test/render/on-emitter-fx.test.js` 「a status effect that only emits」(실제 추출 프리팹으로; `stepOnEmit`의 `ended(l)`을 `inst.done`으로 되돌리면 실패함을 봄). [화면 미확인: 아레나 2배속]
  - **자식은 FinishMe로 끝난다** (2026-11-21, 관리자 제보 「빙결이 풀린 뒤 얼음이 늦게 사라져 얼어 있던 적이 걷는 것처럼 보임」, 공식 클라에서 확인): 클라 `OnPlayEmitter.OnFinish`는 보관한 자식에 `Effect.FinishEffects`를 부르고, 그것은 유효한 자식마다 `FinishMe(false)` — 자식의 `_delayToFinish` 뒤 회수, 없으면 바로. 우리는 자식을 `stop()`(새 입자만 막음)으로 멈춰, `buff_frozen_to_walk`·`_to_fly`의 연기·눈 입자(수명 최대 5.5초)가 다 사라질 때까지 인스턴스가 남았고 그동안 얼음 덩어리 메시도 그려졌다(이펙트 시간으로 약 5초, 그 적은 이미 다음 틱에 걷기 시작). 시뮬은 맞다: 2초 빙결이 2.000초에 끝나고 적은 다음 틱에 움직인다. 이제 `fxgame.js finishMe`(상태 끝·블랙보드 전환과 같은 길)로 끝낸다 — 같은 모양의 안젤리나 더 멜로우 위시(선발 `char_1015_aglna2`) S2 浮空 `aglna2_levitate_01_emit`의 자식도. 재발 방지: `test/render/on-emitter-fx.test.js` 「a wrapper's `_clearWhenFinish` kids end by FinishMe」(실제 추출 프리팹의 `finish`로; `finishMe(c)`을 `c.inst.stop()`으로 되돌리면 세 시험이 실패함을 봄).
  - **모드 버프의 감싸개 — Mon3tr S3_Reborn** (2026-12-09, 공식 클라에서 확인): Mon3tr(선발 `char_4179_monstr`) S3 【이동】 뒤 모드 `S3_Reborn`의 `Talents` 패시브 버프 `monstr[free_jump]`(INFINITY, 템플릿 `empty`)의 `overrideEffectKey` `monstr_skill_03_buff_01_root`는 빈 루트 + OnPlayEmitter(`monstr_skill_03_buff_01`~`_05`, `_clearWhenFinish` 꺼짐) + OnFinishEmitter(`_dspr` 다섯 — 표 그대로 `_01`·`_03`·`_03`·`_04`·`_05`) + `_delayToFinish` 2.5초. 위 상태 감싸개와 같은 원인으로 스킬 모드 버프(`followSubMode` → `play` 'skillBuff')로 틀 때 만들자마자 끝나, 자식 다섯은 안 나오고 `_dspr`만 바로 났다(이펙트 golden의 건식 추적은 자식을 찍어 못 잡았다). 이제 `addLive`가 끝이 없는 이펙트(버프, 또는 `until` null)의 감싸개를 `held`로 붙든다(`playStatus`와 같은 `emitsOnly`). 자식의 끝: 감싸개가 보관하지 않으니(`_clearWhenFinish` 꺼짐) 감싸개의 끝(【반환】의 `RespawnEnd` 시전 시작에 `monstr_respawn_end[finish_eff]`가 `monstr[free_jump]`를 끝냄 → `_dspr`)과 상관없고, 자식은 `_holdByOwner`라 주인이 끝날 때 끝난다 — `Entity.OnFinish`가 버프를 비우고 능력을 떼고 `ClearHoldEffects`로 붙든 이펙트마다 `FinishMe(true)`(바로), 【반환】의 `RespawnCharacter`가 옛 캐릭터를 끝낼 때(`Character.MoveLikeRespawnSelf`). 그래서 `onEmitPlay`가 버프 아래에서 보관하지 않는 자식에 `ownerHold`를 주고, `spawn`은 그 자식이 `_holdByOwner`이면 제 길이(3.5초 + 0.5)로 끊지 않는다 — 스킬 끝(`stopBuffs`)·떠남(`stopOwned`)에 바로 멈춘다. 같은 꼴(보관 안 함·`_holdByOwner`·반복·`_maxLifetime` 없음)은 이 다섯과 네크라스 해골 `token_necras_skeltn1_buff_01_02`·유넥티스 S1 `zumama_skill_01_buff_02`뿐(추출물 전수). 공식은 `RespawnEnd` 시전 시작(`_dspr`)과 시전 끝(`RespawnCharacter`: 옛 캐릭터 끝 → 자식 끝, `_dspr`의 붙는 지점 무효)이 떨어져 있는데 우리 시뮬은 【반환】을 스킬 끝 그 순간에 해 둘이 같은 프레임이다 — 시뮬 쪽 남은 일(관리자 노트). 재발 방지: `test/render/on-emitter-fx.test.js` 「a skill mode's buff that only emits」(실제 추출 프리팹; `addLive`의 붙듦·`onEmitPlay`의 `ownerHold`를 각각 되돌리면 실패함을 봄). [화면 미확인]
  - **오올헤약 浮空 회오리** (2026-11-21): 그녀의 浮空 버프 `heyak_s_1[levitate]`(S1)·`heyak_s[levitate]`(S2·S3 적중)는 버프 자체가 浮空(`abnormalFlags` LEVITATE, 길이 = 浮空)이고 `overrideEffectKey`가 `heyak_cyclone_01_emit`(빈 루트 + `_clearWhenFinish` 자식 `heyak_cyclone_01`, 끝 지연 0.2초) — 즉 浮空 동안의 버프 이펙트이고 공통 浮空 이펙트를 대신한다. 전에는 키트 사건 'heyak:lift'가 한 번짜리로 틀어 감싸개가 바로 끝나 자식을 한 번도 안 틀었고 공통 `common_levitate_01`만 보였다. 이제 `fxstatus.js SOURCE_FX.levitate.heyak`(안젤리나 더 멜로우 위시와 같은 길), 'heyak:lift'는 렌더에서 아무것도 안 튼다(시뮬 사건은 그대로). 재발 방지: 이펙트 골든 `diy-062`~`064`(`status heyak_cyclone_01_emit`). [화면 미확인: 아레나 2배속]
- **실버애쉬 더 레인프로스트 S3 아군 위 새**: `projectile_chr_svash2_s3_bird`(방향별 꼬리 `_trail_left_01`·`_right_01`)는 `BirdAttack_Ally` — 플레이어가 「눈보라의 눈」(风雪之眼)을 건넨 아군(`svash2_s_3[target_bird_onuse]` → `[summon_bird]`, `CreateBuffToCardUidCharacter`)에서만 난다. 자동 전투는 건네지 않으므로(키트 `op-svash2.js`) 목록에 'ok'로 둔다.
- 확인: `test/render/on-emitter-fx.test.js` 「OnPlayEmitterIf」(조건 호출을 빼면 실패함을 봄; 추출기 멈춤은 검사 표를 비워 한 번 봄), `test/render/status-buff-fx.test.js` 동결, `test/render/fx-bindings.test.js` 양방향 목록, 이펙트 골든. [화면 미확인: 거품·중독·재능 2 오라의 모양, 아레나 2배속]

## 사라진 적의 이펙트 멈춤 (2026-11-20, 공식 클라에서 확인)
- 공식: `PauseEffectIfDisappeared.Update`는 이펙트 주인이 `Enemy`이면 매 프레임 `set_isPaused(isDisappeared)` — 적이 사라진 동안(DISAPPEAR 구간,
  驮兽 승객) 멈추고 다시 나타나면 이어 튼다. 붙은 곳: 엔텔레키아 타격 다섯(`etlchi_attack_hit_01`·`_innate_hit_01`·`_skill_01/02/03_hit_01`, 루트).
  타격 이펙트의 주인은 맞은 대상(`HitEffectOptions.OnCastOnTarget`). 선 `LineEffectEmitterDynamic._PauseIfDisappear`(`_pauseWhenDisappear`, 그의
  S3 선 `etlchi_skill_03_line_01`·`_end`)는 양 끝 중 하나가 사라진 동안 자기와 시작·끝 이펙트를 멈춘다.
- 전에는 뷰가 사라진 적과 누수를 구별하지 못했다(스냅숏이 숨은 적을 뺌). 이제 시뮬 `Battle._setHidden`이 늘 `['hide', id, 1|0]`을 보낸다
  (`fx: false`인 승객 타기·내리기도) — 이 사건을 받는 곳은 `fxgame.js disappeared`, `battle/runner.js`가 상태 사건으로 지킨다(놓치면 멈춘 채 남음).
- 그림: 추출 `pauseGone`(노드)·`lineDyn.gonePause`. `fxgame.js goneHold` — 이펙트가 앉은 유닛(상태의 유닛, 타격의 대상, 그 밖엔 주인)이 사라진 동안
  멈추고(숨김), 멈춘 동안 끝(`until`)도 그 전투 시간만큼 미룬다(멈춘 이펙트는 돌지 않음). 다시 나타나면 새 뷰(옛 뷰는 적과 함께 판을 떠남)에 붙여
  이어 튼다(뷰가 올 때까지 1초까지 기다림); 숨은 채 죽은 적의 것은 끝낸다. 선은 `lineHeld`가 같은 식으로 멈추고 끝을 새 뷰로 바꾼다 — 버프는 그동안도
  흐르므로 선의 끝 시각은 그대로. [추정·엔진: 다시 나타날 때 새 뷰의 그 점에서 이어진다 — 공식은 같은 Transform이 순간 이동]
- `_fetchStartEndViaBuff`(`etlchi_skill_03_line_01_end`의 두 끝을 버프 주인·출처에서 가져옴): 버프 템플릿·표·추출 이펙트·그녀 캐릭터 번들·두 클라의
  skills·dynamicabilities 번들·EN projectiles 번들·心烛(`enemy_5601_entlec`) 프리팹 어디에도 이 프리팹 이름이 없어 아무도 틀지 않는다고 봄 → 커버리지 none.
- 재발 방지: `test/render/disappear-fx.test.js`
- **선의 시작·끝 이펙트** (2026-12-09, 공식 클라에서 확인): `LineEffectEmitterDynamic._TryUpdateEffects`는 `_startEffect`를 선의 첫 점에,
  `_endEffect`를 마지막 점에 두고(`get_startEffect`·`get_endEffect`: 처음 쓸 때 `CreateEffectAtWorldPos`, 주인 없음) 점이 움직이면 옮기며,
  마지막 두 점이 같으면 끝 이펙트를 멈춘다; `OnFinish`가 둘을 `FinishMe`한다(선과 같이 끝). 전에는 시작 이펙트만 제 길이로 한 번 틀고 끝 이펙트는
  안 그렸다 — 엔텔레키아 S3 `etlchi_skill_03_ghosting_02`(베낀 적 쪽 끝)·르무엔 S2 `lemuen_skill_02_crosshair_01`(조준한 적 쪽 끝), 둘 다 반복
  이펙트. 이제 `fxgame.js startLine`이 둘을 끝까지 붙들고 `stepLine`이 옮기며 `lineEndsDone`이 선과 같이 끝낸다(사라진 동안엔 `pauseLine`이 같이 멈춤).
  두 유닛 사이라 길이 0인 선은 없어 끝 이펙트 멈춤은 두지 않음. 추출한 선 프리팹 일곱의 `_effectGeneratedOnTargetIfFinish`·`_OnSourceIfFinish`는
  모두 비어 있음. [화면 미확인] 재발 방지: `test/render/line-tween.test.js`

## 블랙보드 값으로 고르는 이펙트 (2026-11-20, 공식 클라에서 확인)
- 공식: `SwitchableEffectByBlackboardValue._UpdateEffect`(매 `_updateInterval` 초)는 주인 버프 `_buffKey`의 블랙보드 정수 `_blackboardKey` v가 바뀌면
  `_effects[v − 1]`(1 ≤ v ≤ 개수)을 주인에게 만들고 나머지를 끝낸다. 붙은 곳: 불타는 덩굴(`enemy_10067_ftsjc`) 공격력 상승 버프
  `enemy_ftsjc[first_attack]`의 이펙트 `enemy_ftsjc_buff`(`effect_level`, `enemy_ftsjc_buff_01…03`, 0.2초).
- 단계: 그 버프의 ON_BUFF_TRIGGER가 비율(얻은 공격력 ÷ `add_max_atk`)이 `effect_1` 미만이면 1, `effect_2` 미만이면 2, 아니면 3. 두 값은 프리팹
  Talents/pow 버프의 블랙보드 0.5·0.99(표에 없음) — 시뮬 `content/enemies/element.js FLAME_VINE_STAGES`. 공격력 상승 50초라 25초에 2, 49.5초에 3.
- 시뮬: 'ab:pow'가 보이는 상태(`fxTag` 'buff:enemy_ftsjc[first_attack]')가 되고 단계가 바뀔 때 fx 'stacks' { buff: 'ab:pow', n: 단계 }.
  렌더: 추출 `swBB` { buff, key, fx, iv } — `fxgame.js playStatus`가 그 루트(빈 노드)는 그리지 않고 `stepSwitchBB`가 그 버프를 가리키는 상태의 개수로
  자식을 틀고 앞의 것을 끝낸다(FinishMe). 자식 셋은 `fx_extract.py --index enemy-index.json --bundle pfx_enemy_5 --pack pkgrps/btl_pfb_fx_enemy_5.ab
  --prefab enemy_ftsjc_buff_02 …`로 뽑음(git 밖). 첫 공격 뒤의 `enemy_ftsjc[common]`(`enemy_ftsjc_buff_01`)은 그리지 않음(이 줄 밖 —
  그 이펙트의 `FinishEffectViaOwnerBuff`가 `[first_attack]`이 없으면 끝내는지 안 봄). [화면 미확인]
- 재발 방지: `test/render/disappear-fx.test.js`

## 선발 나란투야의 재능·S3 회수 폭발 이펙트 (2026-12-09, 공식 클라에서 확인)

- 재능 1 「'본 것, 얻은 것'」: 캐릭터 팩 `char_4138_narant`의 `Others/Direction/Talents/1`은 `PassiveBuffAbility`이고 그 `_buffs`가 `narant_t_1[steal]`(INFINITY, `overrideEffectKey` `narant_buff_01`)을 배치부터 그녀에게 건다 — 훔칠 때가 아니라 늘 있는 표시다(모든 폼에 재능이 있음). 훔치기 자체(`narant_steal_atk`·`_def`, `StealAttributeAbility`)는 이펙트를 만들지 않는다. → `fxmap.js TALENT_ALWAYS`.
- S3 吞日 회수 폭발: 특성 `BoomberangTrait`의 `_activeBuffsWhenProjectileComeback` `narant_s_3[AOE]`(ON_BUFF_START, `CheckContainsBuff(narant_s_3)` 뒤)가 `AOEDamage`(`_createEffect`, `_hitEffectKey` `narant_skill_03_hit_04` — 맞은 적마다, 위 「선발 키트 사건의 대체 그림 판정」의 페넌스 S2 파동과 같은 노드) 다음 `CreateEffect` `narant_skill_03_slash_01`을 그녀에게(맞은 적이 없어도) 만든다. 키트의 `aoe`(`narant:sunswallower`)가 맞은 적을 `targets`로 싣고 `fx/kitofficial.js`가 둘을 튼다. 전에는 일반 범위 표시였다. 템플릿 표(`tools/assets/fx-templates.json`)는 이 노드를 `@effect`로 적는다(`_hitEffectKey`를 안 읽음 — 페넌스 행도 같음).
- S1 旋刃 튕김 (2026-12-09): 공식 `projectile_chr_narant_s1`은 `BounceProjectile`(`_mainEffect` `narant_skill_01_trail_01`, `_replaceMainEffectWhenReach` 꺼짐 — 그래서 `_mainEffectToReplace` `archet_skill_02_trail_02`는 쓰이지 않는다고 봄, 교체 코드는 안 읽음)이고 `BouncedWithParacurveMovement`(`_speedAfterFirstReach` 6, `_raiseHeight` 0 — 곧게)라 같은 꼬리가 맞힌 적에서 다음 적으로 날아가고, 튕김 타격마다 `EffectBehaviour` `_effectsWhenHit` `narant_skill_01_hit_01`(S1 모드의 타격)이 난다. 키트의 `bounce` { id, target, speed }(브리지드 S1도 같은 사건을 냄, `shared/bouncing.js`, 2026-12-11 — `brigid_skill_01_trail_01` 자취가 튕겨 감 [화면 미확인])에서 `fxgame.js boomerangOn`이 그녀의 나가 있는 꼬리(가장 새것)를 지금 자리에서 그 적으로 다시 겨누고, 비행이 끝나면 지금 자리에서 그녀의 hit 점으로 돌아온다(`stepTrails` `flown`, 위 「回环射手 부메랑」 「돌아오는 점」). 튕김 타격은 꼬리가 그려지든 않든 `lastAtk`로 그녀의 공격 타격이 된다. 전에는 꼬리가 첫 적에서 곧장 돌아오고 튕김은 일반 표시, 튕김 타격은 아무것도 안 났다.
- S2 恶魇 앞으로 나아감·돌아오는 타격 (2026-12-09): `projectile_chr_narant_s2`의 `NarantS2Movement`(`AdvancedMovement` — 곡선 없음)는 대상에 닿은 뒤 AHEAD 상태로 블랙보드 `move_ahead_time` 동안 `_moveAheadSpeed` 1로 더 나아가고(`_SwitchToNextMoveState` 1: 타이머, 2: `NarantS2HitBehaviour.SwitchToComebackState` 뒤 `Comeback`) 돌아온다. 키트가 그때 `boomerangAhead` { id, tx, ty, speed }를 내고(그림 없는 사건, `kinds.js`) 같은 `boomerangOn`이 꼬리를 그 점까지 끌고 간다. 돌아오며 치는 적마다 `NarantS2HitBehaviour.DealHitTarget`(켜져 있으면 기반 `HitBehaviour.DealHitTarget` → 투사체의 타격)이라 투사체의 `_effectsWhenHit` `narant_skill_02_hit_01`이 난다 → 키트 피해의 `moment` `projectile_chr_narant_s2`, `fx/kitofficial.js` `hit.narant`. 그 꼬리에 跃跃 S2의 곡선(`caperArc`)이 붙던 것도 뗐다(`/_skill_02_/` → 跃跃 것만). AHEAD에서 꼬리 Animator에 값 하나(1.0)를 주는 것은 따르지 않는다(우리 재생기는 Animator 값을 안 읽음). 공식 클라에서 확인.
- S3 吞日의 회전검 셋 (2026-12-09): 공식 S3 공격은 `MultiRangedAttack`(`_additionalTimes` 2, `_triggerDelta` 없음)이라 `projectile_chr_narant_s3`·`_s3_1`·`_s3_2`(꼬리 `narant_skill_03_trail_01`·`_trail_02`·`_trail_02`)를 함께 던진다. 셋 다 `NarantS3Movement`(속도 15, 돌아올 때 `_comeBackSpeedScale` 0.25)로 루트는 대상에게 곧게 날고, 본체(꼬리가 붙는 `_bodyTransform`)만 옆으로 비킨다: `OnInit`이 비행 시간 T = 처음 거리 ÷ 속도로 오름·내림 빠르기를 정하고 `_CalculateNextPosition`이 그만큼을 날아가는 쪽의 왼쪽(+90°, `_clockwiseOffset`이면 오른쪽)으로 둔다 — 거리가 `_noCurveHeightThreshold`(1.0)보다 길면 `_timeWhenReachMaxHeight`(0.35 T)에 `_curveHeight` + `_pitchOffsetBound`(0.2 + 0.3)까지 오르고 끝까지 0.3으로 내려와 머물며, 짧으면 0에서 0.3까지 곧게 는다. `Comeback`은 `OnInit`을 다시 부르며 한계에 이미 닿은 채로 시작해 돌아오는 내내 0.3 — 날아가는 쪽이 뒤집혀 갈 때와 반대편으로 돈다. 첫째(`_s3`)는 두 값이 0이라 곧게. 시뮬은 그대로 공격 하나에 `cnt` 타격(셋이 같은 빠르기로 같은 곧은 길을 날아 함께 닿고 함께 돌아옴). 추출: `tools/local-extract/char_modes.py` `Projectiles.side`가 `hitGroups[S3].side`에 투사체마다 { h, b, peak, min, cw }를 싣고(`_pitchOffsetBound`가 있는 이동은 이것뿐), `fxgame.js trailShot`이 부메랑이라도 함께 떠나는(`dt` 없는) 타격의 `shots`를 모두 띄우며 하나마다 그녀 손에서 회전검을 뺀다(`heldWheel`; 잡히거나 사라질 때 하나씩 돌려줌), `placeTrail`이 `fx/sidecurve.js sideOffset`만큼 비킨다. 跃跃 S2의 둘째(`dt` 0.1)는 전처럼 시뮬 사건 `caperBoomerang2`가 그린다. 뒤 타격들의 꼬리도 첫 꼬리와 함께 미리 불러, 처음 몇 공격에 하나만 날던 것을 줄였다. 전에는 공격마다 꼬리 하나였다. 공식 클라에서 확인.
- S2[Down]·S3[Down]: 아래 배치 때의 모드는 `modes.json downMode`로 그려지고 투사체·시전·타격·꼬리 목록이 S2·S3와 같다(`mode-switch-list.js` ok).
- [화면 미확인] 꼬리의 튕김·나아감 비행은 메마른 층 시험이 꼬리를 싣지 않아 시험이 못 본다 — 첫 비행이 시뮬보다 늦으면 다음 튕김은 꼬리가 첫 적에 닿기 전 자리에서 떠난다.
- 재발 방지: `test/render/kit-event-fx.test.js` 「kitOfficialPlan (2026-11-03)」의 나란투야 줄, `test/render/narant-s3-side.test.js`(S3 셋의 추출·옆 비킴·손의 회전검 셈), `test/render/pick-moment-fx.test.js` 「娜仁图亚 S1 / S2」, `test/content/op_narant.test.js` S2(돌아오는 타격의 `moment`·`boomerangAhead`), `test/local-patch-status-boomerang.test.js`(돌아오는 자리), `test/golden/fx-events.json`(diy-074~076).

## 선발 네크라스의 소환물·S1·S2 이펙트 (2026-12-09, 공식 클라에서 확인)

- 재능 2 「회광암담」: 캐릭터 팩 `char_450_necras`의 `Others/Direction/Talents/2`는 라벤더 재능 1과 같은 꼴의 `AuraAbility`이고, `_passiveBuffs` `necras_t_2`(INFINITY, `overrideEffectKey` `necras_buff_01`)를 배치부터 그녀에게 건다(`_buffs` 쪽 — 그녀와 소환물에게 거는 피해 배율 — 은 이펙트가 없다). → `fxmap.js TALENT_ALWAYS`.
- S1 소환물 둘레 타격: 재능 3 `necras_t_3`(S1일 때 소환물에게)이 ON_BUFF_START(만들어질 때)와 ON_OTHER_BUFF_START `necras_t_1[upgrade]`(재능 1 강화 때)에 둘레 적을 치고(`necras_t_3[damage]`, 이펙트 없음) 그 소환물에 `token_necras_skeltn1_range_01`을 만든다. 키트의 `aoe`(`necras:s1`)가 소환물을 `tok`로 싣는다. S3 두 타격과 「몸에 두른 분노」 타격의 `aoe`는 모드 공격의 시전·타격 이펙트가 그리므로 대체 그림만 끈다(둘 다 그녀를 `id`·`src`로 실음).
- 「비탄의 하인」 강화(`grow`, `src` 그녀): 재능 1 강화(`up`)는 `necras_t_1[upgrade]`가 — 특수 형태가 아니면 — `token_necras_skeltn1_levelup_01`과 `necras_t_1[upgrade_mark]`(`token_necras_skeltn1_buff_01`, INFINITY: 그 소환물이 쓰러질 때까지)를 만든다. 이미 강화된 것의 회복만(`necras_token_heal`)은 이펙트가 없다. S3의 특수 형태 강화(`n`)는 `necras_upgrade_dragon`이 `token_necras_skeltn2_levelup_01`·`_treat_01`을 만들고, 강화 수 ÷ 3(내림)이 2 이상이면 `necras_upgrade_dragon[vfx]`·`[vfx][2]`를 `token_necras_skeltn2_buff_02`·`_02_02`로, 1 이상이면 `_01`·`_01_02`로 건다(UNIQUE라 다음 단계가 바꿈) — 칸(`slot`) 둘로 그린다.
- S2 연결: 연결 투사체 `projectile_chr_necras_s2`(`LassoProjectile`, `_keepHitTarget`, `_keepAlreadyHitTime` 0.5)는 붙은 동안 고정 틱마다 `DealHitTarget(force)`를 불러 0.5초마다 그 적을 다시 맞히고, 맞힐 때마다 `EffectBehaviour.OnHitTarget`이 `_effectsWhenHit` `necras_skill_02_hit_01`을 그 적에 만든다. 연결이 끝나면(`OnProjectileStop`, `_clearHitEffectOnStop`) 그렇게 만든 것을 모두 `FinishMe(false)`로 끝낸다. 따로 틱마다 `necras_s_2` ON_BUFF_TRIGGER가 같은 이펙트를 그 적에 만들고, 이것은 제 길이대로 간다. 키트는 투사체가 닿을 때(잠이 걸리든 말든) fx `necrasLink` { `id` 적, `src` 그녀, `on` 1 }을, 연결이 끝날 때(끊김·대상 처치·스킬 끝) `on` 0을 낸다. `fx/kitofficial.js`는 `on` 1과 피해 틱(`moment` `necras_s_2` → 'hit', 블랙보드 `interval` 0.5 = 다시 맞히는 간격)마다 연결 몫 `_hit_01`을 `life: 'tag'`(`necrasLink:<적 id>`, 그녀가 떠날 때도 끝)로 틀고, `on` 0이 그 태그를 멈춘다. 틱의 `necras_s_2` 몫은 한 번짜리다. 잠 모습은 `necras_s_2`의 `overrideEffectKey` `buff_sleep`(상태 길)이고, 키트의 `sleep`은 대체 그림만 끈다(`KIT_NO_STAND_IN`).
- S2 연결 줄은 없다(2026-12-09, 공식 클라에서 확인 — EN·CN 같음): 스킬 2의 `RangedAttack`이 쏘는 `projectile_chr_necras_s2`는 `LassoProjectile`(`_linkDuration` 30, 블랙보드 `hit_duration` 12)·`HarpoonMovement`(속도 100)·`EffectBehaviour`·`HarpoonRenderer`인데, 줄을 그릴 `HarpoonRenderer._mainEffect`와 투사체 `_mainEffect`가 비었고 몸체 `Body` 밑에 렌더러가 없다. 스킨 「ambienceSynesthesia#7」이 이 투사체를 나누는 `_logic`·`_graphic`도 같다(`_graphic`은 렌더러 컴포넌트조차 없음). 그래서 그녀와 적 사이에는 아무것도 안 그려지고, 연결은 적에게 나는 `necras_skill_02_hit_01`과 잠 모습으로만 보인다 — 우리도 그렇다. 추출된 `necras_skill_02_trail_01`(머리 메시와 꼬리가 나는 투사체 꼴)·`_hit_02`는 어느 프리팹(투사체·스킬·캐릭터 팩·소환물·모듈·동적 능력)·버프 템플릿도 만들지 않는다(스킨의 바꿈 짝 목록에 `_hit_02`가 있을 뿐) — 안 그린다.
- 특수 형태의 모드(2026-12-10, 공식 클라에서 확인): 특수 형태는 일반 형태로 태어난 뒤 재능 4(`AuraAbility`, 0.1초마다)의 `necras_t_4`가 `necras_t_4[dragon]`(`SwitchMode` 1, `_restartFSM`)으로 Dragon 모드로 바꾼다. 태어나는 상태가 새 모드로 다시 시작해(`Unit.OnSwitchMode`) `Born` 클립 `Start`와 프리팹 `_startEffect` `token_necras_skeltn1_birth_01`이 다시 나오고(`Character.PlayBornAnimationAndEffect`), `token_necras_skeltn2_birth_01`이 더해지며, 모드의 `Ability0`이 `necras_dragon[one_shot_fx][core]` `token_necras_skeltn2_buff_00`을 쓰러질 때까지 둔다. 「몸에 두른 분노」 동안은 Skill 모드이고 끝나면 Dragon으로 돌아온다. 키트가 바뀔 때마다 fx `tokenMode` { `id`, `src` 그녀, `mode`, 처음이면 `born` }을 내고, 렌더는 그 모드의 클립(`UnitView.setTokenMode`)과 공격 시전·타격 이펙트(`fxgame.js copyMode`)를 쓴다. 우리는 전환을 태어난 순간에 한다(공식은 0.1초 안). [화면 미확인]
- 「몸에 두른 분노」 채널의 모습(2026-12-10, 공식 클라에서 확인): Skill 모드의 공격 하나가 8초(`attack@duration`)짜리 채널이고, 스킬 프리팹에는 클립이 없다. `ThreePartChannelingAnimation`이 시전 때 `Skill_Begin` → `Skill_Loop`, 시전 7.667초 뒤(8초 − 끝 클립 0.333초) `Skill_End`를 튼다(아래를 보고 배치했으면 `Skill_Down_*`). 시전 이펙트 `token_necras_skeltn2_skill_start_01`(`_castEffects`: 시전 시작 → 시전 끝)은 시전에 한 번 나서 채널이 끝날 때까지 있고, 타격마다 다시 나지 않는다. 기절 등으로 끊기면 `OnCastFinish`가 코루틴만 지워 끝 클립이 없고 이펙트도 거두며, 쿨다운이 채널 길이와 같아 다시 시전하지 않으니 풀린 뒤 스킬이 끝날 때까지 `Idle`로 선다. 스킬이 끝나면(시전 7.933초 뒤) `skeltn_s_3[mode]`의 `SwitchMode`(`_restartFSM` 1)가 틀던 끝 클립을 자르고 다음 공격이나 `Idle`로 간다. 시뮬은 fx `channel` `on` 1에 능력 시간 `dur`을 싣고, 클립은 프리팹 키로 만든 Skill 모드의 `channel` 역할(`anim-keys.mjs tokenKeyRoles`)을 `UnitView.onChannel` → `SpineActor.castChannel`이, 이펙트는 `fxgame.js castChannel`이 그린다. 전에는 이름으로 짐작한 스킬 클립이라 스킬이 켜진 동안 늘 `Skill_Loop`였고 이펙트는 타격마다 다시 났다. [화면 미확인] 재발 방지: `test/render/token-modes.test.js` 「怨火缠身」, `test/render/summon-channel-fx.test.js`, `test/content/op_necras.test.js` 「a stun cuts the channel」.
- 재발 방지: `test/render/kit-event-fx.test.js` 「kitOfficialPlan (2026-11-03)」의 네크라스 줄(키트가 사건에 그녀·소환물을 싣는지도), `test/content/op_necras.test.js` 「S2 折朽」(실제 전투에서 연결마다 `necrasLink` `on` 1·0이 한 번씩 — 대상 처치·스킬 끝 포함), `test/golden/fx-events.json`(diy-078·079).

## 선발 이프리트의 S2·S3 이펙트 (2026-12-09, 공식 클라에서 확인)

- S2 炎爆(`skchr_ifrit_2`, 공격을 대신하는 `MeleeAttack`): 시전 이펙트는 `UberEffectEmitter` `_castEffects` — `ifrit_skill_02_start`·`_trail`(한 번)·`_range`(시전 끝까지)를 ON_CAST_START에, 맞은 적마다 `_hitEffects` `common_firemagic_hit_01`. 우리는 스킬 시작의 활성화 이펙트와 기본 공격 타격으로 같은 것을 그린다(바꾸지 않음). 맞은 적에 거는 `_activeBuffs` `ifrit_s_2`(템플릿 `burn`, `overrideEffectKey` `buff_burn`, `independentCharacterSource`)는 전에 그려지지 않았다 → 키트의 灼伤 버프가 상태 `ifrit_s_2:<그녀 id>`를 달아 상태 경로(`fxstatus.js` namedSpec, `plays.json`의 `ifrit_s_2`)가 버프가 있는 동안 적에 `buff_burn`을 둔다 — 이프리트 둘이면 상태도 둘. 키트의 `aoe`(`ifrit:pyroclasm`)는 대체 그림(폭발 원)이 꺼진 채 아무것도 안 그린다(`pick-event-list.js`).
- S3 灼地(`skchr_ifrit_3`): 채널 `ChannelingEffectEmitter` `ifrit_skill_03_start`는 첫 타격(ON_SPELL_ON)부터 끝까지(`channelFx`, 전과 같음), 자기 버프 `ifrit_s_3`의 `ifrit_skill_03_buff`는 스킬 동안. 틱의 대상에는 아무것도 없다(`_hitEffects` 없음, 채널 `_hitEffect` 빈 값, 적의 `ifrit_s_3`는 이펙트 없음). `ifrit_skill_03_range`는 `RangeEffectEmitter`(`_playCastEffectOnEvent` ON_SPELL_ON·`_onlyCastOnce`·`_stopCastEffectOnEvent` ON_ATTACK_FINISH·한 번짜리 아님)라 `RangeEffectEmitter.OnEvent`가 `Map.FilterTiles`로 **능력 사거리의 맵 칸마다** 하나씩 만들고 채널이 끝날 때 `_ClearEffects`로 지운다 — 전에는 `_range` 이름 규칙이 그녀 몸에 하나를 시전부터 그렸다. 이제 키트가 첫 틱의 `flame`에 사거리 칸 `cells`를 싣고 `fx/kitofficial.js` 'flame'이 칸마다 `life: 'skill'`로 틀며, 이름 규칙 몫은 `fxgame.js` `KIT_OWNED`. 이 꼴(`RangeEffectEmitter`)을 쓰는 스킬 프리팹은 이프리트 S3과 이 모드에 없는 `sktok_aegiret_1`뿐이다(EN `[uc]skills.ab` 전수). 이펙트 golden diy-080·081. [화면 미확인]
- 재발 방지: `test/render/kit-event-fx.test.js` 「kitOfficialPlan (2026-11-03)」의 이프리트 줄(키트가 첫 틱에 `cells`를, 灼伤 버프에 상태를 싣는지도).

## 선발 레이즈 더 썬더브링어·레싱·좌락 (2026-12-14, 공식 클라에서 확인)

- 레이즈 더 썬더브링어(`char_1043_leizi2`) 재능 「명단(明断)」·「추책(追责)」 낙뢰: 캐릭터 팩 `Others/Direction/Talents/1`의 thunder 능력(`Leizi2Talent1Ability`)은 칸마다 `_projectileKeyList`[`projectile_index`]를 쏘고, 그 투사체 `projectile_char_leizi2_t_1`의 `_effectsToTileWhenStart` `leizi2_talent_02_hit`이 **쏘는 순간** 그 칸에 난다(피해는 `_delayTime` 0.15초 뒤). 그래서 키트의 `lightning`을 내려치는 때에서 쏘는 때로 옮겼다(피해 시각은 그대로). 색인 1(`projectile_char_leizi2_t_1[start]`, `_hit_02`)로 바꾸는 노드는 `leizi2_t_1[switch_projectile]`의 `ModifyAbilityBlackboard`뿐인데, 버프 템플릿 전부·캐릭터 팩·스킬 프리팹 셋 어디도 그 버프를 만들지 않아 쓰이지 않는다고 본다(모듈 쪽 프리팹은 안 읽음). 전에는 일반 번개 대체 그림.
- 재능 -1: 캐릭터 팩 `Talents/-1`(`_attachInDummy` — 표의 재능이 아니라 모든 폼)의 `PassiveBuffAbility`가 `leizi2_t_0`(INFINITY, `overrideEffectKey` `leizi2_fengwei_buff_01`)을 배치부터 건다(템플릿은 태어날 때 그림 높이만 올림) → `fxmap.js TALENT_ALWAYS`.
- S1: `S1_Landing`의 세 피해 능력 `s1_l`·`s1_m`·`s1_r` — `s1_m`의 `_castEffects` `leizi2_skill_01_start_01`이 시전(스킬 시작)에, 셋 저마다 `_hitEffects` `leizi2_skill_01_hit`이 `_preDelay` 0.3초 뒤 친 적마다(그녀 칸의 적은 셋) 난다. 키트가 시작과 타격에 `aoe`를 내고 타격 쪽은 `tgts`(타격마다 id 하나). 전에는 0.3초에 일반 원 하나.
- S2: `S2` 모드 공격 능력에 안젤리나 더 멜로우 위시 S3과 같은 가장자리 선(`_edgeLineRendererEffectKey` `leizi2_skill_02_range_line`, `_heightOffset` 0.4, `_lineOffsetToMapCenter` −0.5)이 붙어, 그 능력이 붙은 동안 — 착지(0.5초)가 끝난 때부터 스킬 끝까지 — 범위(번져 고른 칸)의 둘레를 그린다(`S2_Landing` 공격에는 없음). 키트가 착지 끝에 `field` { `cells` }를 내고, 그 뒤 스킬 동안 그녀의 공격 범위 칸이 바뀔 때마다(사거리 버프가 오갈 때 — S2 범위는 진짜 공격 범위라 `rangeExtend`가 듦) 다시 낸다: 공식 `RangeLineEffectHandler`는 범위가 바뀔 때(`OnCharacterAttackRangeUpdate`)마다 다시 그린다(안젤리나 더 멜로우 위시 S3의 `op-aglna2.js syncEdge`와 같은 꼴, 2026-12-14). 전에는 착지 끝에 한 번만 그렸다.
- 레싱(`char_4011_lessng`) 재능 2 「痛楚砺刃」: `lessng_t2[add_atk]`(LIMITED `add_atk_duration`, `lessng_buff_01`)을 시뮬 버프 `talent:lessng:pain`이 그린다(`fxstatus.js KEY_FX`). DRE-Y의 `lessng_e_003_trait`은 `lessng_e_003[reborn_buff]`(`HealViaMaxHpRatio`, 이펙트 없음)만 만들어 되살아남에 그림이 없다(`KIT_NO_STAND_IN` 'lessng|revive').
- 좌락(`char_4121_zuole`) 배리어: S2의 `zuole_s_2[shield_core]`은 시작부터 `zuole_s_2[shield_fx_1]`·`[shield_fx_2]`(`zuole_shield_front_01`·`zuole_shield_02`)를, S3의 `zuole_s_3[shield]`은 배리어가 있을 때(`FilterByBlackboardValue`) 같은 둘을 든다 → 시뮬 버프 `skill:zuole:barrier2`·`barrier3`(`KEY_FX`), 배리어가 다하거나 시간이 끝나면 함께 끝남. S2의 `shield` 대체 그림은 끔(`KIT_NO_STAND_IN`).
- 좌락 S3 일곱 베기: `skchr_zuole_3`의 `_hitGroups` — 베기마다 그 무리의 이펙트를 벤 적에게(`zuole_skill_03_hit_01` 여섯, 마지막 `_hit_02`). 키트가 베기마다 `aoe`에 `tgts`·`last`를 싣는다(전에는 첫 베기에 일반 원 하나, 타격 이펙트 없음). SBL-Y 되살아남: `zuole_e_003_trait[heal]`의 ON_BUFF_FINISH `CreateEffect` `uniequip_002_musha_02`(헬라그 모듈과 같은 공용 모듈 이펙트).
- 레이즈 특성(해방자) 스택 표시: `leizi2_tr`가 1초마다 `leizi2_tr_atk` 스택을 쌓으며(스킬 밖) `mid_stack_cnt`(20)부터 `leizi2_tr_effect[b]`(`leizi2_modao_buff_01`), `max_stack_cnt`(40)에 [b]를 끝내고 `[c]`(`_02`)를 만든다. 스킬 동안에는 새로 만들지도 끝내지도 않아 그대로 남고, `leizi2_s_cast`가 끝날 때(S1은 마지막 충전일 때만) 스택과 함께 끝난다. 시뮬 해방자 램프의 상태 `trait:libratorRamp`(`professions.js`, 1초마다 'stacks')는 무에나(`char_4064_mlynar`)와 같은 키라 전에는 레이즈에게 무에나의 `mlynar_tr` 표시가 그려졌다 → `fxstatus.js STACK_FX`의 그 항목을 가진 이의 fx 코드별(`by`)로 나눔(레이즈는 손 행 — `stacked`는 한 번 켜진 행을 그 행을 끝내는 수에서도 남김). S1 충전이 남아 램프를 되돌릴 때(`op-leizi2.js`) 상태와 스택 수도 다시 보냄(`unit.trait.rampBuff`) — 전에는 다음 1초 동안 표시가 꺼졌다.
- 레이즈 S1 충전 표시: 스킬 프리팹의 `_extraAbilities`(`PassiveBuffAbility`)가 `leizi2_s_1[effect_controller]`(0.1초 트리거)를 늘 들고, 그것이 준비된 충전 수(`CompareCharSkillAvailableCnt`) 1·2·3 이상에서 `[effect_1]`·`[effect_2]`·`[effect_3]`(`leizi2_skill_01_buff_01`·`_02`·`_03`)을 쌓아 둔다 — 스킬과 상관없이. 키트가 충전 수를 상태 `skill:leizi2:chargeMark`의 스택으로 0.1초마다 보낸다(`STACK_FX`). 전에는 스킬 이름 규칙이 S1 동안 `_buff_01`·`_02`를 그렸다 → 그 셋은 상태만 그림(`fxstatus.js STACK_WORN` → `wornPrefabs`). 그 버프의 audioSignal `leizi2_up_atk`는 공식 소리표에 뱅크가 없다.
- 레싱 S1 준비 표시: 캐릭터 팩 `Others/Direction/CommonAbilities/s1_effect`(`PassiveBuffAbility`)가 `lessng_a[s1_eff]`(0.1초 트리거, 블랙보드 `sp_ratio` 1)를 늘 들고, 그 템플릿은 스킬이 S1이 아니면(`CheckSkillIndex` 0) 스스로 끝나며, 트리거마다 `FilterByTargetSpRatio`(주인, EQUALS)가 맞으면 `lessng_s1[eff]`(INFINITY, `lessng_skill_01_hint`)를 만들고 그의 다음 피해 출력(ON_OUTPUT_DAMAGE)에 그것을 끝낸다. `FilterByTargetSpRatio.Execute`는 대상의 `Entity.spRatio`(= clamp01(sp ÷ maxSp))를 블랙보드 `sp_ratio`(없으면 필드 `_spRatio` 0)와 비교한다 → SP가 가득 찬 것을 0.1초 검사가 본 때부터, 시전으로 SP가 0이 된 뒤에도 S1 타격의 피해까지. 키트가 상태 `skill:lessng:s1Hint`를 그대로 걸고 끈다(`op-lessng.js`, `KEY_FX`). 전에는 없었다.
- 레이즈 S3 전류: 투사체 `projectile_char_leizi2_s3`의 `_mainEffect`는 `leizi2_skill_03_hit_trail_up` 하나(방향 프리팹 없음; `_rotateToTarget` 1로 몸이 진행 방향으로 돎), `EffectBehaviour`가 없어 칠 때·되돌 때 이펙트가 없고, `_clearMainEffectWhenReached` 1로 수명(3.1초) 끝에 끝난다. 되돌기는 그녀의 이륙(수명 중에 바뀜)에 달려 생길 때 길을 미리 셀 수 없으므로, 키트가 전류가 생길 때와 되돌 때마다 `pulse` { `n` 전류 번호, `dx`·`dy` 속도(칸/초), `life` 남은 초 }를 그 자리에서 내고, 화면은 전류 번호마다 이펙트 하나를 땅 위에서 그 속도로 옮기며 되돌 때 같은 이펙트를 새 자리·방향으로 다시 돌린다(`kitofficial.js` `drift` 놀이 → `fxgame.js driftPlay`·`drifter`; 그녀가 떠나면 끝). 전에는 그리지 않았다. [화면 미확인]
- 재발 방지: `test/render/leizi2-current-fx.test.js`, `test/content/op_lessng.test.js` 「S1's ready hint」, `test/render/kit-event-fx.test.js` 「kitOfficialPlan (2026-11-03)」의 레이즈 더 썬더브링어·좌락 줄(키트가 `tgts`·`cells`를 싣는지도), `test/render/fx-bindings.test.js` UNPLAYED·`fx-unplayed-local-list.js`(양쪽 검사), `test/render/stack-buff-fx.test.js` 「司霆惊蛰 解放者」·「司霆惊蛰 S1's charge marks」, `test/content/op_leizi2.test.js` 「S1 effects」·「S2 edge line」.

## 준비 단계의 판 이펙트 (2026-12-22, 공식 클라에서 확인)

공식 준비 단계는 `AutoChessEffectManager`가 판 칸에 이펙트를 깐다. 프리팹 이름은 공개 표 `battle_misc_table` `miscConfig.AUTOCHESS.effectConfig`다(모두 `map` 번들). 우리는 `public/js/render/fxprep.js`(칸 고르기)와 `render/app.js`(끌기·상태)가 같은 넷을 그린다.

| 표의 필드 | 프리팹 | 언제, 어디에 |
|---|---|---|
| `buildableTileHintEffect` | `map_act1autochess_place_01` | 끄는 기물이 가리키는 칸이 놓을 수 있는 칸일 때 그 칸. 하나가 칸을 따라 옮겨 다니고, 놓을 수 없는 칸·판 밖이면 숨는다. 제 정비 구역 칸 위에서도 켜진다 |
| `deckRegionEffect` | `map_act1autochess_target_01` | 끌기 시작 때 정비 구역에 빈 칸이 있거나 끄는 것이 거기 쌓인 소환물이면 정비 구역 10칸 테두리. 끄는 기물의 제 칸은 찬 칸으로 센다. 가운데 칸(열 최소·최대의 평균, 내림)에 붙고 프리팹이 반 칸 오른쪽이다 |
| `tempChessRegionClearWarningEffect` | `map_act1autochess_warning_01` | 준비 단계에 임시 정비 구역의 기물이 선 칸마다 빨간 네모 |
| `maskEffectWhenGainChess` | `map_act1autochess_gainchess_01` | 새로 얻은 기물(`ON_SELF_GAIN_NEW_CHESS`, 합성 정예 포함)이 정비 구역·임시 정비 구역 칸에 놓일 때 그 칸에 한 번 |

- **끝나는 때**: 앞의 둘은 끌기 상태를 나갈 때(`ON_EXIT_AUTOCHESS_DRAG_STATE`) 끝난다. 끌기 상태는 방향 고르기까지 포함하므로 판에 놓은 뒤에도 방향을 고르는 동안 남는다. 우리도 `holdPiece`가 풀릴 때 끄고, 방향 고르기가 안 열리면(방향 없이 놓는 소환물) 놓는 즉시 끈다. 전에는 방향 고르기가 열리기를 0.4초 기다려, 늑대 무리(소환물) 등을 놓은 뒤에도 두 표시가 남았다. 재발 방지: 원인 제거 — 기다리는 시간 없이 `render/app.js stepPrepDrag`가 끌기(`dragState`)와 방향 고르기(`held`)만 읽는다.
- **놓을 수 있는 칸**: 공식은 배치 칸 강조와 같은 판정(`AutoChessDragState._CheckBuildable`)을 쓴다. 우리도 같은 `canPlace` 하나를 쓴다.
- **규정**: 임시 정비 구역 자리가 장비 구역이라 빨간 네모를 안 그린다 [추정·CN: 읽은 EN 클라에는 장비 구역이 없음].
- 바닥 층에 그리고 한도에 걸려 사라지지 않는다(`fxgame.js setBandTiles`, `id`가 있으면 하나가 옮겨 다님; 한 번짜리는 `playOnTile`). 칸이나 상태가 바뀔 때만 다시 맞춘다. 품질 낮음은 안 그린다.
- 승급(`chessUpgradeHintEffect`)·장비 세트(`equipComboHintEffect`)는 아직 안 그린다. `garrisonHintEffect`는 위 「특질 발동 이펙트」.
- 확인: `test/render/prep-tile-fx.test.js`. [화면 미확인]

## 이펙트 층의 기록 수명 (2026-12-26)

- 규칙: 이펙트 층(`fxgame.js createFxLayer`)이 모으는 `Map`·`Set`·목록은 선언할 때 수명을 적는다. `perBattle(…)`은 `clear()`가
  비우고(전투·정비로 들어갈 때, 층을 내릴 때), `perLibrary(…)`는 `teardown()`이 비운다(품질 '낮음', 컨텍스트 잃음, 로드 실패).
  비우기 전에 할 일은 `perBattle`의 둘째 인자로 준다. 전에는 두 함수가 지울 것을 손으로 적은 목록이었다.
- 왜: 유닛 id는 전투마다 다시 세므로 남은 기록을 다음 전투의 같은 id 유닛이 읽는다. 목록에 빠진 20개 가운데 `charges` 때문에
  에너지를 든 채 전투가 끝난 에벤홀츠(`char_4046_ebnhlz`)의 다음 전투 첫 에너지 이펙트가 안 나왔다(두 전투를 잇는 시험으로 재현).
- 로드가 끝나기 전에 전투가 끝난 이펙트는 다음 장면에 그리지 않는다(`play`·`spawn`·`playAt`과 첸 더 던스트릭(`char_1050_chen3`) S3의 이동 이펙트가 시작할 때의
  `stormGen`을 끝에서 견줌). 전에는 떠난 유닛의 지속 이펙트가 다음 장면에 남을 수 있었다. 스테이지 칸 이펙트는 다음 프레임에 다시 깐다.
- 층을 다시 올리면 `trailReady`도 비어 첫 발은 처음처럼 절차 탄이다. 전에는 옛 라이브러리의 기록 때문에 절차 탄도 끄고 공식 궤적은
  파일을 다시 받은 뒤에야 붙었다.
- 받지 못한 파일: 요청이 실패한 것(응답 없음, 5xx, 잘린 본문)은 `FxLibrary`가 5초 뒤부터 다시 청하고(`lostAt`), 없는 파일(404)만
  라이브러리가 사는 동안 없는 것으로 둔다. 상태 이펙트와 음표 궤적의 대역은 요청 실패면 다음 전투·정비까지(`noPrefabNow`),
  없는 파일이면 라이브러리가 사는 동안(`noPrefab`) 쓴다. 전에는 한 번 못 받으면 그 라이브러리 내내 꺼졌다. [화면 미확인]
- 재발 방지: `test/render/fx-battle-state.test.js` — 층의 모든 `Map`·`Set`·목록이 둘 가운데 하나로 선언됐거나 까닭과 함께 예외 표에
  있는지 훑고(`render/fx/game/`으로 뗀 조각의 `create…()`와 모듈 최상위의 빈 모음까지), 두 전투·늦은 로드·다시 올린 층·실패한 요청을
  그리지 않는 무대의 층(`test/helpers/fxLiveLayer.js`)으로 돌린다.

## 임계 유물의 이펙트 (2026-12-26, 관리자 결정 2026-12-26)

공식 위수 협의에는 유물이 없다. 임계 유물(sim.md 「임계의 유물」)이 전투에서 띄우는 그림은 통합전략의 같은 소장품이 띄우는 것이고, 원본에 이펙트가 없는 유물(무용수 인형 포함)은 비워 둔다. 여러 유닛에 계속 도는 것도 휴대폰에서 줄이지 않고 원본대로 유닛마다 그린다. 이펙트가 있는 25장을 모두 그린다: 배치된 내내 도는 다섯 장(아래 표), 버프가 있는 동안 도는 아홉 장(「버프와 함께 도는 아홉 장」), 그 순간 한 번 뜨는 열한 장(「한 번 뜨는 열한 장」).

| 유물 | 프리팹 | 누구에게 | 원본의 길 (공식 클라에서 확인) |
|---|---|---|---|
| '칼춤' `rogue_1_relic_m10` | `relic/relic_1_m17_buff_01_start` | 전투가 뽑은 한 명 | 뽑힌 캐릭터에 동적 능력 `EmptyEffect`를 붙이고, 그 버프 템플릿 `override_effect`가 소장품 블랙보드 `effect`의 프리팹을 무기한 버프로 건다 |
| 얼음 숫돌 `rogue_3_relic_fight_8` | `rogue/rogue_3_relic_fight_8` | 〃 | 〃 |
| 생존자 협약 `rogue_2_relic_fight_158` | `rogue/rogue_2_relic_fight_158` | 〃 | 〃 |
| 담대함의 칼날 `rogue_4_relic_fight_20` | `rogue/rogue_4_relic_fight_20` | 단계가 가장 높은 한 명(원본은 배치 코스트가 가장 높은 한 명) | 〃 |
| 살생부 `rogue_6_relic_artifact_7` | `rogue/rogue_6_relic_artifact_7_buff` | 쌓인 공격력이 +100% 이상일 때(250마리) 배치되는 모든 오퍼레이터 | 전역 버프 `rogue6_relic_fight_63`의 ON_BUFF_START가 `stack_layer` ≥ `stack_layer_effect`(500)이면 `CreateEffect` |

- **때**: 배치될 때마다 붙고 전장을 떠나면(쓰러짐·퇴각) 꺼진다. 재배치하면 다시 붙는다. 【이동】은 그대로 이어진다. 뽑힌 한 명은 그 전투 동안 같다.
- 살생부는 전투 중에 250마리를 넘으면 이미 선 오퍼레이터에게는 없고 다음 배치부터 붙는다. 전역 버프가 다시 걸리는 순간(훅 `rejoin`: 블레이즈 디 이그나이팅 스파크의 쓰러짐·일어남)에도 다시 본다. 원본은 1마리에 +0.2%라 500마리가 +100%이고, 여기서는 1마리에 +0.4%라 같은 +100%인 250마리에서 켜진다(`GRUDGES_SHOWN`은 공격력으로 적는다). 이 값은 공격력 상한이기도 하다.
- 두 사람이 한 전장에 서는 보스전에서는 각자의 유물이 각자의 오퍼레이터에게 붙고, 좌우가 뒤집힌 반쪽도 같다. 다섯 프리팹은 모두 발밑(`_spawnLocation` 1)에 붙고 방향을 따라 돌지 않는다.
- **길**: `server/sim/content/relics.js showsOn`이 배치 때 수치 없는 버프 `relic:<id>:shown`을 붙이고 `status` 사건으로 보낸다 → `public/js/render/fxstatus.js KEY_FX`. 능력치 버프(`relic:own`은 유물끼리 하나, `relic:<id>`)와 따로라 전투 결과와 난수는 그대로다. 이펙트 유물을 더할 때는 `KEY_FX`에 한 줄.
- 전투를 만들 때 붙이면 안 된다: 화면은 전투를 보이기 시작할 때 그때까지 쌓인 사건을 버린다(`public/js/battle/runner.js show`). 그래서 첫 배치부터 붙인다. 진행 중인 전장을 도중에 열면(관전·재접속) 이미 붙은 상태의 이펙트는 이 다섯도 다른 상태처럼 안 나온다.
- 프리팹 23개(`rogue` 15, `relic` 8)는 EN 클라 `battle/prefabs/effects/rogue.ab`·`relic.ab`에서 뽑았다(`fx_extract.py --bundle rogue --bundle relic --prefab …`).
- 재발 방지: `test/render/relic-fx.test.js`(실제 매치 경로: 한 명·쓰러짐·재배치·499/500마리·두 사람의 보스 전장, 추출물; 전투를 만들 때 붙이면 실패). [화면 미확인]

### 버프와 함께 도는 아홉 장 (2026-12-27, 공식 클라에서 확인)

| 유물 | 프리팹 | 누구에게·언제까지 | 원본의 버프 |
|---|---|---|---|
| 디자이너의 자 `rogue_5_relic_legacy_144`·'아츠 킬러' `rogue_5_relic_legacy_145` | `rogue_2_relic_fight_136_buff` | 회피한 유닛에게 6초, 다시 회피하면 늘어남 | `rogue_2_attr_up[evade]`(두 유물이 버프 하나) |
| 얼어붙은 몸 `rogue_3_relic_fight_4` | `rogue_3_relic_fight_4_buff` | HP에 대미지를 받은 근거리 오퍼레이터에게 5초, 다시 맞으면 늘어남 | `rogue_3_atk_speed_boost`(EXTEND) |
| 프로텍터 - 임시요새 `rogue_2_relic_fight_133` | `rogue_2_relic_fight_133_buff` | 근거리 오퍼레이터에게(원본은 디펜더만) 배치마다 20초 | 전역 버프 `rogue_2_attr_up[limited][effect]` 프리팹의 `overrideEffectKey` |
| 린수비늘 방패 `rogue_3_relic_fight_13` | `rogue_3_relic_fight_13_buff` | 원거리 유닛에게, 막을 횟수가 남은 동안 | `rogue_3_damage_block[stack]`이 거는 `rogue_3_blockDmg_effect` |
| 암초 슈트 `rogue_2_relic_fight_132` | `rogue_2_relic_fight_132_buff` | 원거리 유닛에게, 저지하지 않는 동안(0.2초마다 봄) | `rogue_2_camouflage` |
| 유기농 통조림 `rogue_1_relic_q29`·시라쿠사인의 분노 `rogue_1_relic_q31` | `relic_1_q15_buff_01_start` | 스킬을 쓴 오퍼레이터에게 1초 | `[g]atk_up_on_skill_start` |
| 수행용 뇌침 `rogue_5_relic_fight_15` | 1–4단계 `rogue_2_relic_fight_135_buff`, 5단계 `rogue_2_relic_fight_135_buff_02` | 스킬을 쓴 오퍼레이터에게, 떠날 때까지 | `rogue_2_sp_recovery_up[stack]`이 거는 `[effect]`, 최대 단계에서 그것을 끝내고 `[effect_2]` |

- **길**: 유물의 버프 자체를 `visible`로 보낸다(`relics.js` `forAWhile`·`guard`·`skillStack`·`skillAtk`·`dodgeAtk`) → `fxstatus.js KEY_FX`, 수행용 뇌침은 단계(`fx 'stacks'`의 `n`·`max`)로 고르는 `STACK_FX`. 수치·난수·차례는 그대로다. 《권경삼문》은 수행용 뇌침과 한 함수지만 원본 이펙트가 없어 안 보낸다.
- 버프 이펙트는 한 유닛에 이름당 하나다. 두 유물을 같이 들어도 하나이고, 버프가 늘어나는 동안 다시 시작하지 않는다. 유기농 통조림·시라쿠사인의 분노만 1초 안에 스킬을 또 쓰면 처음부터 다시 돈다(`FinishDerivedBuff` 뒤 `CreateBuff`, `RENEWED`). 둘을 같이 들면 다른 버프가 이펙트를 쥐고 있어 이어진다.
- **위장**: 버프가 제 이펙트를 가진 위장은 공용 `common_buff_micai_01`을 같이 그리지 않는다(`fxstatus.js ownCamou`): 암초 슈트와, 우쿠시크 S2 '까꿍!'의 `turdus_s2[camouflage]`(`turdus_skill_02_buff_01`; 전에는 둘 다 그렸음). 다른 위장 상태가 함께 있으면 그것의 이펙트는 그린다.
- **고정**: `rogue`·`relic` 번들의 상태 이펙트는 `pinned`다(`fxgame.js RELIC_BUNDLES`). 두 사람의 보스 전장(오퍼레이터 24명)에서는 오래 도는 이펙트의 상한 48개를 넘겨, 먼저 붙은 것이 꺼진 뒤 돌아오지 않았다. 공식에는 그 상한이 없다.
- **부담**(8인 협동 보스전의 한 전장, 오퍼레이터 24명, 두 사람이 아홉 장과 살생부·'칼춤'·얼음 숫돌을 모두 듦, Windows Chrome, 2배속 25초씩 번갈아 두 번): 데스크톱 높음은 이펙트 갱신 0.98 → 1.46 ms, 그리기 1.62 → 2.46 ms, 그리기 호출 253 → 412번, 초당 111~129프레임. 휴대폰 크기 중간 품질(CPU 4배 느리게)은 갱신 5.15 → 6.25 ms, 그리기 7.59 → 10.30 ms, 호출 220 → 371번, 초당 28.2 → 24.6프레임. 늘어난 시간의 거의 전부는 살생부 24개가 상한에 안 잘리게 된 몫이고, 아홉 장이 더한 것은 호출 28번쯤이다. 두 사람이 모두 살생부의 이펙트를 켜야(잴 때 500마리, 지금은 250마리) 나오는 경우라 휴대폰에서도 줄이지 않는다(관리자 결정 2026-12-27).
- 재발 방지: `test/render/relic-fx.test.js`(실제 매치 경로로 유물마다의 시작과 끝, 고정, 추출물), `test/render/status-buff-fx.test.js`(위장). [화면 미확인]

### 한 번 뜨는 열한 장 (2026-12-27, 공식 클라에서 확인)

| 유물 | 프리팹 | 언제·어디에 | 원본의 길 |
|---|---|---|---|
| 마리오네트 `rogue_1_relic_q24`·'동심 저격 인형' `rogue_1_relic_q25` | `relic_1_q20_attack_01_hit` | 기절·빙결·속박된 적의 몸에, 1초마다의 피해 뒤. 취소된 피해(무적·회피·보호막이 다 막음)에는 없음. 두 장이면 둘 | `periodic_damage[stun&frozen&unmovable]`의 피해 노드 다음 `CreateEffect` |
| 넝쿨 포격수 `rogue_3_relic_fight_30` | `rogue_3_relic_fight_30` | 쓰러진 공중 적의 자리(나는 높이)에 하나, 주변에 적이 없어도. 우리 효과가 발동할 때만(주인의 유닛이 쓰러뜨림) | 같은 이름 템플릿 ON_OWNER_KILLED의 `CreateEffect`(누가 쓰러뜨렸든) |
| 목 조르는 손 `rogue_2_relic_fight_82`·궤멸의 손 `rogue_3_relic_hand_3` | `relic_1_p51_attack_01_hit` | 즉사하는 적의 몸에 | `rogue_2_extra_damage[pure]`가 거는 버프 `pure_damage`의 `overrideEffectKey`, IMMEDIATELY → 곧바로 `FinishMe` |
| '헌신' `rogue_3_relic_fight_2` | `rogue_3_relic_fight_2_hit` | 덤 피해를 받는 적의 몸에 | `rogue_3_extraDamage[afterAttack]`가 거는 버프의 `overrideEffectKey`, LIMITED 0.5초 |
| '초점' `rogue_1_relic_n16` | `relic_1_n16_attack_01_start`·`relic_1_n16_attack_01_range` | 고른 적에게, 배치 때 둘 다(피해는 0.667초 뒤) | 능력 `rogue_1_random_damage_on_born`의 `_castTargetEffects`(ON_CAST_START) |
| 강하 약탈 장치 `rogue_6_relic_artifact_6` | `rogue_6_relic_artifact_6_start`·`rogue_6_relic_artifact_6_hit` | start는 고른 적의 칸 바닥에 배치 때, hit은 0.2초 뒤 **맞은 적마다** | 능력의 `_castTargetEffects` / `AOEDamage` `_hitEffectKey`: 대상마다 피해를 준 뒤 결과를 안 보고 만듦 |
| '글로리 팩' `rogue_2_relic_fight_147` | `bslime_die_01_start` | 쓰러진 아군의 자리에 하나(맞은 적은 공용 기절) | 투사체 `projectile_rogue_2_boom`의 `_effectsToTargetWhenStart` |
| '미니 그란파로' `rogue_2_relic_fight_125` | `relic_1_sp06_attack_01_range` | 방어 포인트에 들어간 그 적의 자리 바닥에 하나(맞은 적마다가 아님). 리더전의 주기 발동은 리더의 자리에(sim.md 「임계의 유물」) | `stun_on_reach_exit` ON_OWNER_REACH_EXIT의 `CreateEffect`(BUFF_OWNER) |
| '더 샤드의 기억' `rogue_2_relic_fight_126` | `relic_1_sp07_attack_01_range` | 〃 | `damage_on_reach_exit`, 〃 |

- **길**: `server/sim/content/relics.js`가 그 순간 `tplfx` 사건(`content/support tplFx`, 위 「위수 협의 템플릿 이펙트」)을 낸다. 버프의 제 이펙트(`overrideEffectKey`)는 피해보다 먼저, 피해 노드 다음의 `CreateEffect`는 피해 뒤에 낸다. 피해·난수·차례는 그대로다. 피해의 `moment`는 오퍼레이터의 키트 계획으로 찾는 길이라 쓰지 않는다.
- 이 때문에 `fxgame.js tplFx`를 고침(맹약·장비의 템플릿 이펙트도 같음): ① 같은 순간 떠난 유닛에게는 프리팹의 `_spawnLocation` 점(몸·발·나는 높이)에 놓는다(전에는 늘 바닥). ② 유닛이 쥔 이펙트(`_holdByOwner`나 버프의 것)만 유닛이 쓰러질 때 끝나고 나머지는 그 자리에서 끝까지 돈다. ③ `_spawnLocation` 5 GROUND_CENTER는 떠 있는 유닛에게도 그 밑 바닥에 놓는다(`followed`; 모든 이펙트). 버프 수명은 `TPL_BUFF_S`(목 조르는 손 0, '헌신' 0.5).
- 재발 방지: `test/render/relic-fx.test.js`(실제 매치 경로로 유물마다의 사건, 렌더 층, 추출물). [화면 미확인]

## HUD 위의 이펙트 (2026-12-27, 공식 클라에서 확인)

공식이 전투 HUD의 Transform에 붙이는 이펙트(`BattleController.CreateEffectOn(key, transform)`)는 전장이 아니라 UI 카메라가 그린다. 우리는 `fxgame.js playHud(bundle, name, at, owner)`: 위 캔버스에 마지막으로
그리는 장면 `layers.hud`를 직교 카메라 `hudCam`으로 본다. 장면의 1 = UI 카메라 월드의 1(`units.js hudWorld`: 화면 높이 / 10.8 × HUD 확대)이라 크기가 전장 카메라와 상관없이 HUD와 같이 정해진다. 전장
장면에 두고 `object.scale`로 맞추는 길은 안 된다: 화면을 보는 입자(View·늘임)의 크기는 물체의 배율을 안 받는다.

- `at` = { x, y (CSS px), on }은 부른 쪽(HUD 부품)이 매 프레임 고쳐 두고 이펙트가 따라간다. `on`이 꺼지면 안 그린다. 주인이 필드를 떠나면 끝난다.
- 쓰는 곳: 사냥꾼의 탄 막대가 가득 찰 때(`ui.md` 「사냥꾼의 탄 막대」) 하나. 테스트 `test/render/hunter-bar.test.js` 「fxgame playHud」.

## 예비 오퍼레이터의 이펙트 (2026-12-29, 공식 클라에서 확인)

- **대상**: 추출 도구의 오퍼레이터 목록은 `char_modes.py`의 `pool_char_ids`·`char_skill_prefabs` 하나이고, 이제 두 시즌 `backups.json`의 `standsIn` 유닛(`standin_operators`)도 들어 있다. 전에는 빠져서 예비 오퍼레이터 - 뱅가드(`char_600_cpione`)부터 로드·샤프(`char_617_sharp2`)까지 17명의 공격·스킬 이펙트가 추출되지 않았고 하나도 안 그려졌다. 템플릿 표(`tools/build-fx-templates.mjs`)의 범위에도 넣었다.
- **뽑은 것**: 17명의 번들(`cpione`~`sharp2`, EN)과, 이름만 빌려 쓰는 프리팹을 자기 번들로 — `common_charge_cost_*`·`common_ignite_*`(`common.ab`), 로드·샤프의 저지 공격 `acguad_attack_start`·`_hit`(`acguad.ab`). `skcom_*`처럼 여럿이 같이 쓰는 스킬의 바인딩 행은 그 스킬을 가진 오퍼레이터마다 하나씩 쓴다(`fx_bindings.py`; 전에는 마지막 한 명 것만 남았다).
- **저절로 이어진 것**: 평타 시전·타격·투사체 꼬리, 스킬 버프와 시전. 키트 쪽에서 이은 것:
  - 튤립(`char_608_acpion`) S3: 베기마다 `skchr_acpion_3`의 `_hitGroups` 차례대로 `acpion_skill_03_hit_01`~`_08`을 맞은 적에게(키트의 `slash` 사건이 몇 번째 베기인지 `i`로 알린다). S1은 스킬의 `_hitEffects` `acpion_attack_01_hit`.
  - 피스(`char_612_accast`) S3 시전 때의 범위 피해: 맞은 적마다 `accast_skill_hit`(`accast_s_3[AOE]`의 `AOEDamage` `_hitEffectKey`). 범위 피해 노드의 이펙트 이름은 블랙보드 `effect`, 없으면 `_hitEffectKey`라서 템플릿 표도 그 이름을 적는다(페넌스 S2·나란투야 S3·실버애쉬 더 레인프로스트 S2의 행도 `@effect`에서 실제 이름으로).
  - 피스 S2(`accast_s_2`)와 재능 2(`accast_t_2`)의 오라: `accast_skill_02_buff_1`을 받는 캐스터마다 — 키트의 버프 이름을 클라 키로 바꾸고 보이게 했다.
- **두 번째 공격부터 바뀌는 시전 이펙트**: `CastEffectOptions`의 `_hookEffectAfterFirstAttack`이 이름을 들고 있으면 첫 공격이 아닌 공격은 항목의 이펙트 대신 그것을 튼다(`PlayEffect`). `modes.json` `castOpt`의 `f`(1 첫 공격만, 2 그 뒤만)로 읽는다. 쓰는 오퍼레이터는 좌락(첫 공격 `zuole_attack_start_02`, 그 뒤 `_01`)과 예비 오퍼레이터 - 스나이퍼·튤립·스톰아이(첫 공격은 없음).
- **소환물 자신의 오라 버프**: `AuraAbility`의 `_passiveBuffs`는 주인 것이라 소환물이 서 있는 동안 든다(`char_modes.py token_auras`). 캐서린의 방호 유닛 `catsld_t_1[vfx_self]` `token_cathy_catsld_buff_01`. 스카디의 시본의 `token_skadi2_buff_01_range`는 스킬이 곧바로 모드를 바꿔 빼고, 전자동 스타일러의 두 층은 키트 버프가 그린다.
- **티피 S2의 둘째·셋째 탄, 인사이더 S1의 시전 이펙트**: 2026-12-18 EN 클라 갱신으로 바뀐 것이고 CN 클라도 같다 — 티피는 `tippi_skill_02_attack_02_*`·`_03_*`(투사체 `projectile_chr_tippi_s2_2`·`_s2_3`), 인사이더 `inside_skill_01_start_front`는 휘두름 시작이 아니라 타격(ON_SPELL_ON)에.
- 재발 방지: 원인 제거 — 대상 목록 하나를 모든 추출 도구가 읽는다. 남은 손 단계(번들 추출)는 `test/render/standin-fx.test.js`, `f`는 `test/render/first-attack-fx.test.js`, 소환물은 `test/render/token-held-fx.test.js`. [화면 미확인]

## 아프리사의 꺾이는 선 (2026-12-30)

아프리사(`char_4229_aphris`)의 평타·S2·S3 능력에 붙은 `AphrisEffectEmitter`를 공식 클라에서 확인해 그린다. 시뮬이 `bentLine` 사건을 보내고 `fx/kitofficial.js aphrisLine`이 선·시작·꺾이는 점·끝 이펙트로 바꾼다(`bend` 재생, `fxgame.js bendPlay`).

- 만드는 때는 타격(`_emitOnEvent` ON_SPELL_ON)이지 휘두름 시작이 아니다. 시작 이펙트(`*_start_01`)도 그때 총구에서 난다. 전에는 이름 규칙이 휘두름 시작에 발밑에서, S3 것은 스킬 시작에 한 번만 그렸다.
- 평타·S3(`_progressiveDraw`): 타격 묶음마다 한 토막. 첫 묶음은 총구 → 첫 꺾이는 칸, 다음 묶음은 앞 꺾이는 칸 → 다음 칸. 꺾이는 점 이펙트(`token_aphris_pc_*_buff_01`)는 토막이 시작하는 칸에, 끝 이펙트는 길 끝에 닿은 토막에만 난다. 길은 시전 때 것을 쓴다.
- S2(`_effectReuse`): 길 전체를 한 선으로 만들어 두고, 사거리가 바뀌면 같은 이펙트를 옮긴다. 줄어든 꺾이는 점은 서서히 끝난다. 길이 자기 길에 막히지 않았으면 마지막 칸에서 1000칸을 더 뻗는다.
- 높이: 꺾이는 칸과 그 뒤는 0.65칸(`_waypointFixedHeight`), 꺾이지 않은 길은 총구 높이로 수평.
- 끝: 그 시전이 끝나면 바로 지운다(`ClearAllEffects`가 `FinishMe(immediately)`). 끝 점 이펙트는 반복 입자라 이것이 없으면 남는다.
- S3 충전: `aphris_skill_03_charge_01`은 충전 3초 동안만, 끝날 때 `_end`와 `aphris_skill_03_buff_01`(사건 `aphris:s3charge`·`aphris:s3on`).
- 꺾이는 점 이펙트는 공용 소환물 팩에서 뽑는다: `fx_extract.py --cab-index .cache/fx-cab-index.json --bundle aphris_token --pack pkgrps/btl_pfb_fx_token_3.ab --match '^token_aphris_'`(`--cab-index`를 빼면 입자·재질 없이 빈 노드만 나온다).

[화면 미확인] 시험: `test/render/aphris-line.test.js`, `test/content/op_aphris.test.js`.

## 공격 묶음의 시전 이펙트 (2026-12-30, 공식 클라에서 확인)

공격 능력의 `UberAnimationEffectEmitter`(`_replaceGroup`)나 대상 쪽별 자식이 든 시전 이펙트는 그 공격 때만 나온다(모두 `_startEvent` 2 = ON_CAST_START). 아래 스킬의 스킬 프리팹(`[uc]skills.ab` `skchr_*`)에는 `_castEffects`가 없고, 버프가 거는 이펙트도 `_buff`(하루카는 `haruka_s_3[talent]`의 `haruka_skill_03_range`도)뿐이다. 즉 스킬을 켤 때 따로 나오는 시작 이펙트가 없다. 우리는 `_start` 이름 규칙이 묶음의 변형들을 켤 때 한꺼번에 한 번 더 그렸다.

- 에벤홀츠 S3 `ebnhlz_skill_03_start_A`·`_B`·`_C`, 외드레르 S2 `hodrer_skill_02_start_A_01`·`_B_01`, 하루카 S3 `haruka_skill_03_start`, 트라고디아 S2 `phatm2_skill_02_start_01`·`_02`, 린 S3 `lin_skill_03_start_A_01`·`_C_01`·`_range_01`.
- 유키 마코토는 S1·S2·S3 모두: `makoto_skill_01_start_01`·`_02`, `makoto_skill_02_start_01`, `makoto_skill_03_p1_start_A_01`·`_B_01`은 페르소나 모드의 공격 것이고, 스킬 프리팹은 `makoto_s<n>_trigger` 버프만 건다.
- 구현: `fxmap.js attackEffects`가 한 모드의 공격이 트는 이펙트를 `modes.json`의 모든 자리(`cast`·`hit`·`trail`·`input`·`tgtStart`·`altFx`·`clipFx`·`sideFx`)에서 모으고, `activationEffects`가 그것을 뺀다. 폼이 붙잡는 모드(`FORM_HELD_MODES`)의 것은 `fxgame.js activation`이 뺀다.
- 재발 방지: `test/render/attack-group-fx.test.js`(모든 오퍼레이터 × 스킬, 그리고 위 스킬이 공격 때는 그대로 트는지). [화면 미확인]

## 첫 성공 묶음의 자식별 이펙트 (2026-12-30, 공식 클라에서 확인)

공격이 `AbilityFirstSucceedGroup`(차례대로 시전할 수 있는 첫 자식 하나를 시전)이면 시전·꼬리·타격 이펙트는 자식마다 자기 것이다. 전에는 추출이 자식들을 모드 하나로 합쳐 모든 공격이 섞인 목록을 틀었다.

| 오퍼레이터·모드 | 자식 | 시전 | 꼬리 | 타격 |
|---|---|---|---|---|
| 르무엔 S2 `M2Attack` | `Aim`(저격, `projectile_chr_lemuen_s2`) | `lemuen_skill_02_start_01`(조준 시작 ~ 발사), `_start_02`(발사) | `lemuen_skill_02_trail_02` | `lemuen_skill_02_hit_01` |
| 〃 | `Normal`(`projectile_chr_lemuen`) | `lemuen_attack_start_01` | `lemuen_attack_trail_01` | `lemuen_attack_hit_02` |
| 슈 S3 `Attack` | `Attack` | `shu_skill_03_attack_start` | — | `shu_skill_03_attack_hit` |
| 〃 | `Heal` | `shu_skill_03_start` | — | `shu_skill_03_hit` |
| 토카 기본 `Attack` | `T2Attack` / `NormalAttack` | 전부터 갈려 있음(자기 검증기로) | | |

- 추출: `char_modes.py mode_parts`가 마지막 자식을 뺀 자식을 모드의 `talentAtk[<자식 이름>]`에 적고, 모드의 목록은 마지막 자식(평타) 것이다. 아무것도 안 트는 자식(네크라스의 `TrySpawnToken`)은 안 적는다.
- 재생: 시뮬의 'swing' 9번째 칸·'atk' 5번째 칸의 이름으로 고른다(`fxmap.js modePart`). 르무엔의 조준은 키트가 `Aim` 휘두름을 조준 시작에 보내고, 조준이 끝나면(fx `lemuenAim` `on` 0) 그 시전의 반복 이펙트가 멈춘다.
- 재발 방지: `test/render/first-succeed-fx.test.js`(추출된 모든 첫 성공 묶음). [화면 미확인]

## 배치 이펙트의 재생 속도와 인형사의 교대 이펙트 (2027-01-01, 공식 클라에서 확인)

- **배치 이펙트·모듈 장비 이펙트의 속도**: `Character.PlayBornAnimationAndEffect`가 `Born` 클립의 속도(클립 길이 ÷ 1초, `_useRealBornTimeFromAnim`이면 1 — `render.md` 「배치 클립의 속도」)를 둘에 그대로 넘긴다. 받은 속도를 쓰는 것은
  `_usePlaybackSpeed`가 켜진 프리팹뿐이다. 모듈 장비 이펙트 전부와 공용 배치 이펙트 둘은 꺼져 있어 늘 제 속도다. 배치 이펙트를 가진 유닛 가운데 달라지는 것은 둘이다: 모피어스의 소환물 칼튼(`morphs_ghost_start_01`, 0.8)과
  살비엔토 주교 퀸투스의 '즈다이'(`trap_dstnta_birth_01_start`, 0.5).
  우리: `UnitView.bornRate`(모델이 아직 없으면 매니페스트의 배치 클립 길이로)를 `flushDeploys`·`moduleFx`·`flushEnemyBirths`가 `speed`로 넘긴다. 다른 적은 1이다.
- **한 번짜리의 끝**: `play`·`spawn`의 기본 끝(`until`)은 (프리팹 길이 + 지연) ÷ 재생 속도 + 0.5초다. 전에는 길이를 속도로 나누지 않아 느리게 트는 이펙트가 일찍 끊겼다.
- **`_onlyPlayStartEffectOnce`**(엔텔레키아·벨로네·울피아누스)는 「첫 배치에만」이 아니라 「한 번에 하나만」이다: 지난 배치의 이펙트가 남아 있으면 그것을 바로 끝내고 새로 튼다. 전에는 두 번째 배치부터 안 나왔다.
- **인형사의 교대**(카제마루·스펙터 디 언체인드): 나오는 클립 능력 `StandBorn`이 `_castEffects`를 시전 시작에 만들므로 `dollBorn`·`dollBack`은 교대가 시작되고 1초 뒤(`DOLL_SWITCH`의 절반)다. 스펙터 디 언체인드의 3×3 원
  `ghost2_beidong_buff_01`은 `Stand` 모드의 패시브 버프라 모드가 바뀌는 2초 뒤에 나온다. 교대 도중 쓰러지거나 다시 교대하면 남은 것은 안 나온다(`dollFx`). 유키 마코토는 `DOLL_SWITCH_FX`. 소리의 때는 `audio.md` 「인형사의 교대 소리」.
- 재발 방지: `test/render/deploy-fx-speed.test.js`·`test/render/fx-face-delay.test.js`. [화면 미확인]

## 스킬 시전 이펙트의 시작과 끝 (2027-01-01)

스킬 능력의 `_castEffects`도 공격의 것과 같은 `UberEffectEmitter.CastEffectOptions`다: `_startEvent`에 켜고, 루프형(`_oneshot` 0)은 `_endEvent`나 시전 끝에 `FinishMe`로 끝난다(프리팹의 `finish`초 뒤 사라짐, 없으면 바로). 전에는 루프형도 스킬이 켜질 때 켜서 프리팹 길이만큼 틀었다.

- **시각**: 시뮬의 사건 `['skill', id, 1, 변형, [타격, 끝, 열림]]`(`skills.js _evOn`). 「열림」 1 = 투사체를 기다리는 시전(글래디아 S1, 울피아누스 S1, 클리프하트): 끝은 `['endScale', id, k, 남은 초]`, 또는 스킬 꺼짐 사건의 다섯째 칸(남은 초, 0 = 잘림). 「열림」 2 = 스킬 내내 시전하는 채널(모스티마 S2): 스킬과 함께 끝. `fxgame.js skillCastFx`·`endSkillCast`.
- **이펙트마다의 사건**: `char_modes.py`가 ON_CAST_START~ON_CAST_END가 아닌 것만 `skills[i].castOpt`에 적는다. ON_SPELL_ON은 타격에 켜고(글래디아 S1의 밧줄 이펙트 둘), ON_ATTACK_FINISH는 투사체가 사라진 때다(`_fireAttackFinishWhenProjectileInvalid`).
- **닫는 채널**(`skills[i].close`, 글래디아 S3 `FinalAttack`): 스킬이 꺼질 때 시전하므로 `glady_skill_03_start`는 그때, `glady_skill_01_buff`는 그 타격부터 끝까지. 타격 시각은 스킬 꺼짐 사건의 다섯째 칸 `[초]`. 전에는 둘 다 스킬이 켜질 때 나왔다.
- **`MultiAttack`**(`castOpt`의 `m`): 사건의 시각이 그 능력의 것이 아니라 프리팹 길이만큼 튼다. 앞 능력의 이펙트가 같이 있으면(아이린 S3) 앞 시전이 끝날 때 시작한다.
- **왕 S3** `wang_attack_01_start`: 스킬 시전이 아니라 능력 `SpawnAnim`의 것이다. S3 동안의 `BuildStone`이 시전을 시작할 때마다 부르고(`ActionToOwner` ON_CAST_START → `TriggerAbility`, 이미 시전 중이면 안 부름) `Skill_3_Attack_A` 클립 길이만큼 든다. 처음의 `InstantSpawn`은 부르지 않는다. 사건 `wangThrow`의 `anim`. 전에는 한 번도 안 나왔다.
- 시각이 안 오는 시전(버프만 거는 능력: 스카디 더 커럽팅 하트 S2·S3, 노시스 S3 등)은 스킬이 켜질 때부터 프리팹 길이만큼 [추정·미조사: 그 시전의 끝은 아직 클라에서 확인하지 않음].
- 재활용 시각(`finishAt`)에는 끝 클립이 남았어도 사라진다(`FxInstance.recycle`). 전에는 애니메이터의 끝 상태가 다 돌 때까지 남았다.

[화면 미확인]. 재발 방지: `test/render/skill-cast-fx.test.js`, 사건의 꼴은 `test/sim/link-cast.test.js`·`test/sim/instant-cast.test.js`.

## 함정 (2026-11-14, 관리자 결정 「회귀 방지」)

이펙트 코드(`public/js/render/fxgame.js`·`fxplayer.js`·`fx/`)를 고치기 전에 읽는 목록. 한 번 값을 치른 원인만 적고, 시험이 지키는 것은 그 시험을 적는다(시험이 실패하면 메시지가 원인을 말한다). 새 줄은 시험·린트로 못 잡는 것만 더한다(`CONTRIBUTING.md` 2절 「Regression guards」).

- 프리팹 로드는 비동기다. 로드가 끝나기 전에 주인 유닛이 죽으면 이펙트가 끝까지 남는다 → 떠난 유닛을 기억하고 붙이지 않는다(`gone`).
- 반복 입자가 있는 프리팹을 한 번짜리로 틀면 영원히 남는다 → 주인이 있으면 버프로 붙여 죽을 때 멈추고, 없으면 프리팹 길이로 끊는다(`until`).
- 이펙트 루트가 움직이거나 돌아도 월드 공간 꼬리·입자는 따라오지 않아야 한다(`fxplayer.js` `followWorld`는 root 변환 전체를 되돌림, 이동만 되돌리면 투사체 꼬리가 비행 방향을 따라 돈다; 위 「공식 전투 이펙트」의 `worldSpace` 줄). 재발 방지: `test/render/fx-world-follow.test.js`.
- 캐릭터 앞·뒤는 공식에서 렌더러 `sortingOrder`로 갈린다(Spine은 깊이를 안 쓴다) → 품질 높음 + 3D 보드에서 유닛에 붙는 이펙트는 `FxInstance` `split`으로 렌더러마다 위·아래 캔버스에 나눠 그린다. 중간 이하·2D 보드는 시전자 것 아래, 나머지 위.
- 공격 이벤트 없이 피해를 주는 스킬의 대상 이펙트는 그 틱의 `'dmg'`로 고른다(`fxgame.js` `expect`·`pendingHit`). `'dmg'`에는 공격자가 없으므로 거리와 다른 공격자로 거른다. 회피·무적·보호막으로 HP에 안 닿은 피해는 `'dmg'`가 없고 `'voidHit'`이 같은 칸으로 온다 — 'dmg'를 받는 새 갈래는 그것도 받는다(위 「취소된 피해의 타격」).
- 이펙트가 없는 주기적 체력 유실은 `Battle.loseHp`에 `silent`를 준다. 안 주면 틱마다 `'dmg'`가 나가 트루 대미지의 흰 발광·입자를 초당 열 번 그린다 → 위 「효과 없는 주기적 유실」. 재발 방지: `eslint.config.js`의 `loseHp` 규칙(모든 호출이 `silent`를 적음), `test/render/op-sweep-fx.test.js`(전 선발 × 스킬, 초당 3번 넘는 유실), `test/content/hp-loss-silent.test.js`.
- 이펙트를 추출한 뒤 `node tools/build-browser-resources.mjs`를 돌린다. 리소스 워커는 목록의 해시가 캐시와 같으면 캐시의 파일을 주므로, 그 페이지를 열어 본 브라우저는 서버를 다시 띄우고 강력 새로고침을 해도 옛 파일을 본다(처음 여는 브라우저는 멀쩡하다). 재발 방지: `test/render/browser-resources-current.test.js`.
- Unity 문서나 기본 플레이어의 식을 공식 동작이라고 적기 전에 공식 화면으로 확인한다 → 「메시 입자 pivot」.
- 이펙트가 끝나는 때·멈춤·자리를 시험할 때 소스의 글자를 보지 않는다: `test/helpers/fxDryLayer.js` `withPlayingLayer`가 추출된 프리팹을 진짜
  `FxInstance`와 `update()`로 Node에서 돌린다(그리지 않는 무대 `test/helpers/fxStage.js`를 `createFxLayer`의 `stage`로 넣음). 무엇이 뜨는지만 보면
  되면 `withLayer`(프리팹을 안 받음)가 빠르다.
