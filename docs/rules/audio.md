# 소리·음성

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.

## 오퍼레이터 음성 (2026-10-05, 원본 #73 병합 후 2026-10-06 정리)
원본 #73(`54cdad2`, DESIGN §21.30 「干员战斗语音」)이 전투 음성을 넣어서, 재생 규칙은 원본을 따르고 로컬 패치는 두 가지만 남겼다(관리자 결정 2026-10-06).
- 원본이 하는 것: 전투 중에만 공식 슬롯 12개 — 행동 출발(처음 배치된 오퍼레이터)·배치(나머지)·행동 개시(첫 타격, 엔진 `engage` 이벤트)·
  전투 중 선택(상세 패널)·작전 중 1~4(스킬 번호)·결산 4종. 한 번에 하나, 간격 1.2초, 유닛·슬롯별 쿨다운, 공식 우선순위(VoiceGate).
  (언제 무엇을 말하는지는 아래 로컬 3이 공식 클라대로 바꾼다.)
  음성 음량은 설정의 「干员语音」 슬라이더. 언어는 빌드 때 하나(`fetch-assets --voice-lang`, 원본 기본 cn).
- 로컬 1 — 언어 선택: 빌드 기본을 한국어(`--voice-lang=kr`, `audio.voice`)로 하고, 같은 슬롯의 일본어를 `audio.voiceJp`로 같이 받는다
  (`tools/assets/voice.mjs voiceTwin`, 파일은 `audio/voice/{kr|jp}/{charId}/cn_NNN.mp3`, 원천 `sound_beta_2/voice_kr/`·`voice/`).
  설정의 「语音语言」에서 브라우저마다 한국어/일본어/끄기(`sp.pref.voice`, 기본 한국어) → `audio.voiceTable`이 `audio.voice()`에 고른 표를 준다.
  리소스 미리 받기는 고른 언어만 받는다. 2026-10-06 기준 한국어 124명·일본어 125명, 대사 3,486줄(사키코는 한국어 더빙 없음).
  한국어를 골랐을 때 한국어 음성이 한 줄도 없는 오퍼레이터(한국 서버 미출시·콜라보 — 음성 원천에 한국어 파일이 없음)는 그 오퍼레이터의 대사를
  모두 일본어로 낸다(관리자 결정 2026-11-13). 오퍼레이터 단위로만 바꾸고 한 오퍼레이터 안에서 두 언어를 섞지 않는다(`voice.js voiceTableOf`).
  미리 받기도 그 오퍼레이터의 일본어 파일을 함께 받는다(`voice.js wantedFiles` — 목록에서 한국어 폴더가 없는 오퍼레이터). 2026-11-13 기준 9명
  (토가와 사키코·메커니스트·안젤리나 더 멜로우 위시·유키 마코토·클레멘티아·홈바운드·탈룰라·토스카·Miss.Christine).
  **형태의 음성**(2026-11-21 관리자 제보 「아미야 음성이 기본·스킨 모두 안 나옴」): 공식 대사 표 `charword_table`은 아미야의 세 형태를 모두
  `charId: char_002_amiya` 아래 두고 형태는 `wordKey`(`char_1037_amiya3`·`char_1001_amiya2`)와 음성 폴더로만 가른다. `tools/assets/audio.mjs indexVoice`가
  `wordKey === charId`인 줄만 charId로 묶어서 규정 시즌의 아미야(의료)는 음성 항목이 없었고(캐스터 줄은 `char_002_amiya`로 묶였으나 이 모드에 안 나와 빠짐),
  화면은 그리는 몸(`assets.spine`, `char_1037_amiya3`)으로 찾으니 조용했다. 이제 줄을 `wordKey`로 묶는다. 스킨·사투리의 word key(`#`·`_CN_TOPOLECT`)는 음성
  폴더도 없고 이 모드의 몸도 아니라 계획(`plan.mjs`의 `chars` 조건)에서 지금처럼 빠진다 — 2026-11-21 데이터에서 새로 들어온 것은 `char_1037_amiya3`
  하나(한국어·일본어 각 14줄). 스킨 「寰宇独奏」은 전용 대사가 없어 의료 형태의 기본 대사를 낸다. 재발 방지: `test/assets.test.js` 「indexVoice keys a
  line by its word key」·「every operator body a season fields with official battle lines has a voice entry」(되돌려 봄).
  **낡은 대사 표**(2026-12-02 관리자 제보 「규정의 올가·테리토리야 음성이 안 나옴」): 캐시된 `charword_table`(`.cache/gamedata/excel/`)은
  `fetch-assets --refresh-index` 때만 새로 받아서, 2026-11-01 판에 두 오퍼레이터(`char_4245_alga`·`char_4246_dminon`)가 아예 없었다 — 표에
  없는 오퍼레이터는 「대사 없음」과 구별되지 않아 위 시험도 지나쳤다. 새 표로 일본어 14줄씩 들어왔다(한국어 더빙 없음 → 일본어 대체).
  자리 카드에만 나오는 두 오퍼레이터(`CARD_EXTRA_OPERATORS`: `char_4215_buddy`·`char_4170_hdbell`)는 일부러 음성이 없다. 이제 같은 시험이 캐시된 `character_table`에서 얻을 수 있는
  오퍼레이터(`isNotObtainable: false`)인데 대사 표가 모르는 것을 「표가 낡음」으로 실패시킨다(이 시즌의 예비 오퍼레이터 `char_60x`·`char_61x`는
  얻을 수 없어 빠짐). 재발 방지: 같은 시험(옛 표로 되돌려 봄).
- 로컬 2 — 정비 단계 대사(원본은 휴식기 무음): 말을 **탭(선택)하면** 선택(`select`) — 이미 선택된 말을 다시 탭해도 난다(관리자 제보 2026-10-08,
  실제 게임). **배치하려고 드래그할 때는 대사 없음**, **상점 구매·정예화 보상·특수 제안으로 얻을 때도 배치 대사 없음**
  (배치 효과음만 — 관리자가 2026-10-08 卫戍协议 영상으로 확인; `voiceForBuy` 삭제). 전투 중 유닛 탭도 매번
  선택 대사(`voice.js voiceForUnit`, 오퍼레이터만) — 원본 상세 패널의 「대상당 한 번」(`voice=${combat}`)을 대신함.
  원본 `audio.voice()`의 게이트를 그대로 거친다(`unitKey` `prep:…`/`battle:…`).
  **정비 본 단계에 오퍼레이터가 보드 칸에 새로 서면 배치 대사**(`place` = PLACE_CHAR; 관리자 제보 2026-10-08, 2026-12-11 모든 경로로):
  벤치→보드 놓기, 보드 안 이동·맞바꾸기의 두 기물, 제 칸에서 방향 바꾸기, 보드 위 제자리 정예화, 3장 합성의 정예가 보드 칸에 설 때, 보드 기물을
  손 기물 칸으로 철수해 그 손 기물이 보드로 갈 때, AI 대리가 놓을 때 — `render/app.js flushDeploys`가 보드의 `pieceDeploy`에 `built`를 싣고
  `screens/game.js`가 정비 본 단계면 `voice.js voiceForPlace`를 낸다(배치 효과음과 같은 순간; 배치음이 종류마다 마지막 하나로 줄어도 대사는 요청마다,
  한 상태에 여럿이면 같은 우선순위 겹침으로 마지막 것이 남음). 대사 없음: 벤치 복귀·손 안 이동·소환물, **정비가 열릴 때의 보드**(전투 뒤 복귀,
  라운드 시작·기변·정비 시작 효과가 준 합성·정예화 포함)와 정탐 뒤 돌아온 보드. 정비가 열릴 때의 상태는 서버가 `m.private`를 `m.public`보다 먼저
  보내므로 단계가 아직 PREP이 아닐 때(또는 같은 렌더에) `setPrep`에 닿는다 — `prepMainRef`는 `setPrep` 효과 뒤에 켜진다. 예전 관리자 결정
  (2026-10-08) 「벤치→보드만」은 2026-11-28에 물러났다 — 보드 안 이동의 대사는 관리자가 규정 공식 플레이 영상에서 확인했고, 나머지는 같은 길임을
  공식 클라에서 확인했다(아래). 재발 방지: `test/local-patch-audio.test.js` 「every operator set on a board tile in the main prep stage says 部署」.
  근거(공식 클라, 2026-10-10·11, 2026-11-28 다시 읽음): 1206/1207을 쏘는 곳은 `AutoChessDummyManager._OnCharacterPlaced`뿐이다 — 말을 칸·슬롯에
  두는 `SetCharacter` 끝에서 불리고(호출자: 만들기 대기열 `OnTick`·`_DoCreateOnTile`·`CreateDeadLikeDummy`), 전투 상태면 방향만 맞추고 끝
  (대사·배치음 없음), 그 밖에는 탄생 연출 뒤 전장 칸이면 `ON_PLACE_AT_BATTLE_FIELD`(1206, 인자 = 그 캐릭터)·손(벤치)이면 1207(인자 = 칸).
  `AutoChessGameModeVoicePlugin._OnCharacterPlacedAtBattle`(1206 구독)은 인자가 캐릭터이고 그 캐릭터의 프리팹 표시 `_playStartVocal`이 켜져 있고
  정비 본 단계(`AutoChessGameStatus.inMainPrepareState`)이면 `PLACE_CHAR`를 요청할 뿐, 끌기·놓기에서 왔는지, 새 instId인지, 방향만 바뀌었는지는
  보지 않는다. 그 뒤는 모든 대사와 같은 길(`HookPlayVoice`: PLACE_CHAR는 MAIN 하위 상태에서만, `VoicePlayer._PlayVoice`: 대사 종류마다 쿨다운·
  우선순위·같은 우선순위 겹침 — 우리 `audio.voice` 게이트). 1207에는 대사 구독이 없다. 그래서 정비 본 단계에 전장 칸에 세우는 더미마다 部署이고,
  보드 안 이동·맞바꾸기·방향 바꾸기·보드 위 제자리 정예화는 모두 `_UpdateDummyOnTile`이 새 더미를 만드는 같은 길이다. 클라는 「구매」를 따로 가르지
  않는다: 상점 구매는 말이 벤치로 가서 1207 → 대사 없음(배치음은 남) — 관리자 영상과 같다. 전투 뒤 정비 복귀는 대사가 없다(공식 클라에서 확인 2026-12-11): 정비 상태
  (PREPARE)는 하위 상태 START → BEGIN → MAIN → END로 나아가고, 보드·손의 더미를 다시 세우는 `GameStartInPrepare._CreateDummys`는 BEGIN의 할 일이며
  만들기 대기열이 빌 때까지 끝나지 않는다(`taskFinished` = 코루틴 끝 ∧ `isAsyncBuildDone`, 시간 제한 없음). `inMainPrepareState`는 PREPARE이면서
  MAIN일 때뿐이라 그 더미들의 1206은 버려진다. MAIN의 `MainGameInPrepare`는 처음에 한 번, 그 뒤 서버 상태가 바뀔 때마다 `_Refresh`하므로 서버가
  정비 중에 보드를 바꾸면(합성·AI 대리) 새 더미가 대사를 낸다.
  확인(2026-10-08): 실제 솔로 판(Chrome, 실제 마우스 끌기 + 방향 확정) — 배치음 b_char_set + 배치 대사, 정비 복귀는 대사 없음; 상점 카드 클릭 구매 → 배치음만,
  탭 3번 → 선택 대사 3번, 드래그 → 없음. 단위 `test/local-patch.test.js` 「部署 line」. 합성 정예·철수 맞바꾸기·AI 대리의 대사는 [화면 미확인].
  **0.2.0 선발·补位 (2026-10-08)**: 0.2.0의 선발 슬롯 기록(`chess_char_*_diy*`)은 `charId`·`assets`가 비어 있어 정비 탭이 말이 없었고,
  补位 기물은 대체된 원래 오퍼 목소리로 말했다 → `screens/game.js`가 내 기물이 보여 주는 기록(`ownShown`: 선발 픽의 오퍼, 补位는 대체 오퍼 — 预备干员은
  음성 뱅크가 없어 전투 중 탭처럼 조용)을 `voiceForPiece(piece, shown)`에 넘긴다. 스킬 대사 유형(`voicePolicy skillOf`)도 슬롯·원래 오퍼의 스킬을 봐서
  자동 스킬이 모두 수동(70, 쿨다운 없음)이었다 → `voice.js unitSkillOf`: 유닛 모델(`spine`)이 기록의 `charId`와 다르면 그 캐릭터의 기물 상태 폼
  (`data/backups.json`, 스킬 번호)으로 — 望 S1/S2·阿斯卡纶 S1은 SKILL_PASSIVE_IMP, 维什戴尔 S1은 _NOR. `voiceForPlace`는 렌더 정보의 `spine`을 써서 원래 맞음.
  확인: 실제 솔로 판(전부 补位 + 디버그 패널 선발 3명, 마우스 탭, 4라운드), 단위 `test/local-patch.test.js` 「自选 / 补位」.
- 이전 로컬 패치에서 뺀 것: 작전 개시(무작위 한 명)·스킬 대사·자체 겹침 규칙·자체 음량 — 원본 것으로 대체.
- 로컬 3 — 공식 재생 규칙(2026-10-06 관리자 결정, 2026-10-10 공식 클라로 다시 맞춤 — 관리자 결정 「동작 변경 모두 공식이랑 동일하게」;
  `public/js/voicePolicy.js`를 `voice.js`가 설치, `audio.js`에는 훅 몇 줄). 대사 로직은 관리 코드 `Torappu.Battle.UI.VoicePlayer`·
  `AutoChessGameModeVoicePlugin`이다(예전에 「네이티브」로 본 것은 틀림).
  - 게이트 `VoicePlayer._PlayVoice`: 클라이언트 `audio_data.json battleVoice` 값 — 전체 간격 없음, 우선순위(행동출발 100·행동개시 90·
    수동 스킬 70·자동 스킬 60/50(SP 10 이상/미만)·배치 20·선택 10), 마지막 대사보다 높으면 재생(앞 대사를 0.1초 크로스페이드로 끊음), 같은 우선순위는
    유형이 겹침 허용(행동출발·수동 스킬·배치·선택)이면 끊고 아니면 버림 — 「낮은 우선순위는 높은 것을 못 끊는다」는 이제 공식 클라에서 확인. 겹침 불가 요청(`PlayRandomVoice` overlapFlag false)은 `VoiceManager.PlayVoice`가 음성 채널이 울리는 동안만 버린다 — 우리 게이트의 「재생 중 대사와 비교, 대사가 끝나면 비움」(`release`)과 같은 결과.
    **쿨다운은 유형별 전역**(`m_nextPlayableTime`은 유형 8칸 배열 — 모든 오퍼레이터가 공유)이고 **대사가 끝난 뒤부터**: 다음 = 지금 + 대사 길이 + 쿨다운
    (자동 스킬 10초만; `audio.js _playVoice`가 디코드한 길이를 `voiceGate.lineLength`로 넘긴다). 새 대사가 나면 마지막 대사 유형의 쿨다운을
    max(그대로, 지금 + 쿨다운)으로 다시 건다. `VOICE_TYPES_TO_SHARE_CD_WITH_ALL_OTHERS`(.cctor) = [NORMAL_ATTACK]뿐 — 우리는 평타 대사가 없어 무관.
    예전(2026-10-06): 쿨다운이 오퍼레이터별·시작부터였다. 원본 #73의 1.2초 간격·「+10 이상이어야 끊음」·모든 스킬 10초/70도 공식과 다르다.
  - 선택 대사 쿨타임(관리자 질문 2026-10-08): 공식에도 없다 — FOCUS_CHAR `cooldown 0`·`overlapIfSamePriority true`(데이터),
    `AutoChessGameModeVoicePlugin._OnCharacterHighlighted`(이벤트 1208)가 조건 없이 FOCUS_CHAR → 다시 선택하면 재생 중 선택 대사를 끊고 새 대사.
    같은 말을 다시 눌러도 온다(공식 클라에서 확인, 2026-11-07): `AutoChessHighlightState._OnTileClicked`는 지금 고른 말과 비교하지 않고, `_SwitchToHighLight`가 이미 그 상태면 `_RefreshRender`를 바로 부르며, `_RefreshRender`가 이벤트 1208을 조건 없이 낸다. 스킬 대사(70) 재생 중 선택(10)은 버림(관리자 제보
    2026-10-08, 실제 게임과 같음). 테스트 `test/local-patch.test.js` 「official scheduling」.
  - **전투 시작**(라운드마다): `AutoChessGameModeVoicePlugin._OnBattleStarted`(이벤트 `ON_BATTLE_STARTED` 1211) — 전투에 든 자기 말
    (`battleChessInsts`) 중 **무작위 하나의 部署**(PLACE_CHAR). 나머지 첫 배치는 조용 — 근거는 관리자 영상(2026-10-10 「라운드 시작에 部署 한 줄」)이고
    공식 클라에서는 이유를 못 찾았다(2026-10-11). 훅 `HookPlayVoice`는 `PLACE_CHAR`를 MAIN 하위 상태 밖에서만 막는데(`get_inMainSubState`
 = 하위 상태 3), 차례 배치는 BATTLE 상태 MAIN 하위 상태의 할 일 `MainGameInBattle` 안이다(`AutoChessGameMode._RegisterBattleTasks`,
    하위 상태 전환 `AutoChessTaskManager.OnTick`) — 훅은 이 구간을 통과시키고, 막는 것은 정비 시작(PREPARE의 START·BEGIN, 보드 복원)과 각 상태의
    END뿐이다. 코드만 따라가면 `VoicePlayer._OnUnitBorn`(비-predefined 말)이 차례 배치 말마다 部署를 요청해야 한다; 남은 후보는 `_PlayVoice`의
    카메라 층 검사와 `Deck.SpawnCharacterOrToken`(freely) 경로가 `ON_UNIT_BORN`을 내지 않을 가능성(예전 문서의 「훅이 라운드 시작 배치 폭주를 막음」은 틀림).
    **시점**(2026-10-10 공식 클라): `MainGameInBattle._StartBattle`(MoveNext)이 먼저 `_Prebuilt`(MoveNext
 — 말을 하나씩 `Deck.SpawnCharacterOrToken`, 하나마다 `WaitForFixedSeconds(0.2)`)를 끝까지 돌린 **뒤에**
    1211을 쏘고 곧바로 웨이브 스케줄러(`Scheduler.Init`·`DoSchedule`)를 시작한다 — 部署 대사는 첫 배치가 다 떨어진 뒤(관리자가 공식 영상으로 확인
    2026-10-10: 라운드 시작에 部署 한 줄, 말은 하나씩). 2026-10-10 저녁부터 시뮬레이션이 그대로 한다(`sim.md` 「작전 시작 차례 배치」: 0.2게임초마다
    한 묶음, 마지막 뒤 한 간격에 웨이브 시계·`battleStart` 훅 — 클라이언트로 오는 전용 이벤트는 없음). 우리: 필드의 첫 배치 묶음(`audio.js` opening —
    앞 배치에서 `PREBUILT_INTERVAL`/배속 + `OPENING_SLACK_MS` 80 ms 안에 온 아군 deploy들, 장치 제외)의 배치 효과음은 각 'deploy' 이벤트 때 바로 나고,
    마지막 deploy 뒤 그만큼 더 오지 않으면(`_armBattleStartLine`, 배치마다 다시 검) `voicePolicy.battleStart`가 자기 오퍼레이터(`ownerId`, 협동 필드의
    남의 말 제외) 중 하나를 골라 部署 — 공식 1211보다 최대 80 ms 늦음(전달 흔들림 여유). 새 필드가 오면 취소, 그 대사 전까지와 그 뒤 2초 안의 배치는
    조용, 그 뒤 재배치는 部署(`_OnUnitBorn`의 비-predefined 경로). 예전: 첫 배치 순간(2026-10-10 오전), 렌더 차례 낙하 120 ms × 낙하 수 뒤
    (`OPENING_DEPLOY_STAGGER_MS`, 2026-10-10 낮 — 시뮬레이션 차례 배치와 겹쳐 지연이 두 번이 되므로 뺌).
  - **행동출발**(BATTLE_START)·**행동개시**(ENCOUNTER_ENEMY)는 **卫戍协议에서 나지 않는다**(2026-10-10 공식 클라, 사용자 제보 「작전 시작과 적 조우 대사가 겹침」):
    행동출발은 `VoicePlayer.OnGameStart`만 내는데 `_CheckDisableBattleStartVoice`가 `UIController.HasFunction(CARD_LIST)`
    거짓이면 끄고, 행동개시 `VoicePlayer._OnPreviewCursorSpawn`은 맨 앞에서 같은 `HasFunction(CARD_LIST)`가 거짓이면 바로 돌아간다.
    卫戍协议의 `AutoChessUIPlugin.OnGameInit`이 `DisableFunction(0xF07B)` — CARD_LIST(1)·CHARACTER_MENU·SYSTEM_MENU·PAUSE_BUTTON·
    SPEED_SWITCHER·BATTLE_STATUS 등 — 를 부르고(`UIController.OnGameInit`이 첫 마스크 뒤 플러그인 초기화를 부름), 이 플러그인의 `EnableFunction`은 0x80·
    0x4000·0x8000뿐이라 CARD_LIST는 다시 켜지지 않는다. 마스크를 쓰는 곳은 `_UpdateDisableMask`뿐(Enable/Disable/OnGameInit에서). 켜진 Lua 핫픽스
    (`DefinedFix.lua` zh_CN·en_US)에 관련 항목 없음. 우리: `voicePolicy.js CARD_LIST_ON = false` — `battleStart`는 部署만, `encounter`는 늘 null
    (`voice.js voiceForRoutePreview`·`screens/game.js` 'routePreview' 연결은 그대로 둠, 카드 목록이 켜진 모드라면 `cardList: true`로 예전 규칙).
    예전(2026-10-10 오전, 관리자 결정 (2026-10-10)): 매치 첫 전투 시작에 행동출발, 경로 미리보기 커서마다 행동개시 — 이 검사를 놓쳤던 것. 2026-10-06 규칙(전투마다
    행동출발, 첫 교전에 행동개시)도 같은 이유로 공식과 다름. 경로 미리보기 커서 자체(`render.md` 「적 경로 미리보기」)는 그대로.
    확인 필요: 공식 녹화에서 라운드 시작에 部署 한 줄만 나는지(MAIN 하위 상태 훅이 그것마저 막는지는 미확정).
  - 작전중 대사는 1~4 중 무작위(`SKILL_CHARWORD_TYPES`, `_PlayVoice` 점프표). 스킬 대사 유형: `VoicePlayer._OnSkillCasted` — 스킬 플래그
    `playCharWordWithPassiveType`이면 SP ≥ 10 → IMP, 아니면 NOR, 그 밖은 ACTIVE(우리 `skillVoiceType`는 skillType AUTO로 가름 — 보통 같음).
    `playCharWordVoice`가 거짓인 스킬은 무음(스킬 프리팹 `BasicSkill._playCharWordVoice` — 아래 「더빙 효과음」). 데이터의 `NORMAL_ATTACK`(5, 쿨다운 36000초, `_OnCharacterAtkOrCbt`)은 卫戍协议 연결이
    미확인이라 우리는 평타 대사가 없다. 원본 테스트는 원본 `VoiceGate` 그대로라 깨지지 않는다.
- 로컬 4 — 결산 대사는 승리 결산 화면에서만(2026-10-07, 관리자가 공식 게임 플레이로 확인): 원본은 전투가 끝날 때마다 결산 4종 중 하나를
  말하지만, 공식은 라운드가 끝나도 말하지 않고 보스를 처치한 결산 화면에서 작전 종료 대사를 말한다. 도중에 탈락한 플레이어는 말하지 않는다.
  `screens/game.js onResult`는 원본이 고른 대사(`resultVoiceSlot`, 화자 `resultSpeaker` — 자기 전투의 오퍼레이터)를 재생하지 않고
  `voice.js holdResultVoice`로 보관(마지막 전투 것이 남음, 매치를 떠나면 비움) → `screens/result.js`가 결산 화면에서 `playMatchEndVoice`:
  `victory`이고 자기가 살아 있으면 한 번 재생. 승리에 행동 실패 대사는 붙지 않는다(숨은 핵심 라운드를 진 경우) → 비3성 대사.
  서버는 마지막 전투 뒤 3초(`DELAYS.SETTLE`) 후 `m.result`를 보내므로 마지막 전투의 결과가 먼저 보관된다.
  확인: `test/local-patch.test.js` 「结算 lines wait for the won settlement」, 브라우저(game-mock 결산: 승리 1회 재생, 탈락·패배 무음).


## 스킬 효과음 (옛 「공식 전투 이펙트」 절 안에 있던 것)

- 스킬 타격 효과음 (2026-10-06, `tools/assets/kit-sfx.mjs` → manifest `audio.sfx.kit`, 사건의 키는 「키트가 사건에 싣는 소리 키」): 키트가 직접 주는
  스킬 피해(바둑돌, 剑气, 음표, 혼령의 그림자, 드론)는 공격 이벤트가 없어 유닛 `hit` 소리가 나지 않았다. 공식 audio_data 뱅크(전부 파일 있음)를
  키트의 fx 이벤트에 연결하고 키마다 동시 재생 제한: 望 `wang_stone1_t[damage_audio]`·`sktok_wang_2.extra.0`·`sktok_wang_3`·`wang_stone1_line_up`,
  赤刃明霄陈 S2 `ON_ABILITY_HIT.skchr_chen3_2`·S3 `projectile_chr_chen3_s3`(새 fx `kitHit`, 剑气가 적을 친 틱마다), 维什戴尔 S2 포격
  `projectile_chr_wisdel_s2`·残影 폭발 `…_s1_shock`(fx `explode`에 `by`)·혼령의 그림자 `…_token`, 丰川祥子 음표 종류별(`projectile_chr_oblvns`·
  `_talent`·`_s2`·`_s2_slow`·`_s3_phy`·`_s3_mag`, S1 `projectile_chr_oblvns_s1_hit`), 荒芜拉普兰德 S3 늑대 `…_funnel_s3`. 그리고 维什戴尔의
  일반 타격음이 없던 것(`projectile_chr_wisdel_default` — 이름 끝 `_default`를 plan.mjs가 몰랐음). 스킬 중 일반 공격의 스킬 모드
  공격·타격음은 아래 「스킬 모드 효과음·믹서 볼륨」(2026-10-07)에서 구현. 알려진 빈 곳: 荒芜拉普兰德 S1/S2 드론처럼 키트가 직접 주는 피해 중 매핑 안 된 것(드론·투사체는 2026-10-29 「스킬·재능 투사체 소리」).

- 스킬 모드 효과음·믹서 볼륨 (2026-10-07, 공식 데이터 비교 — 비공개 조사 기록):
  - 공식: 오퍼레이터 공격 소리는 공격 모드 단위 뱅크 `battle.ON_ABILITY_START|ON|HIT.<charId>.attack.<n>`이고 n = 캐릭터 프리팹(charpack) `_modes`
    목록 순번(Default 0, 이후 스킬 모드: 维什戴尔 [Default, S2, S2_Overload, S3] → S3 공격 = `attack.3`). 스킬 k의 모드는 이름이 `S<k>`(또는 `S<a>-<b>`,
    `Sk<k>`, `S<k>_…`)인 것. 원거리 모드의 타격음은 그 모드 투사체의 `ON_PROJECTILE_HIT.<key>`. 모드를 바꾸지 않는 스킬은 자기 공격 능력
    `ON_ABILITY_*.<skillId>`(공격·타격 믹서 그룹일 때만 — UI_Boost·Skill_Important는 시작음 그대로). 뱅크마다 믹서 그룹(`customMixerGroup`)이 있다.
  - `tools/local-extract/char_modes.py` → `tools/assets/local-char-modes.json`(커밋, 126명: 모드 이름 순서 + 모드별 투사체 키; 클라이언트 업데이트 때
    다시 실행, 약 6초). `tools/assets/skill-mode-sfx.mjs`가 매니페스트에 `sfx.units[id].modes[스킬번호] = { attack, hit, mix, grp, deferStart }`,
    `grp`(역할별 믹서 그룹), `skillMix`(시작음 뱅크 볼륨), `sfx.kitGrp`를 더한다(원본 `mix`는 그대로). 오퍼레이터 103명, 315개 스킬 중 207개에 전용 소리.
    원본 연결: `tools/assets/audio.mjs indexAudio` `groupOf` 3줄, `plan.mjs` 몇 줄, `skill-sfx.mjs skillStartIsFallback`, `kit-sfx.mjs kitHitGroups`.
  - 클라이언트 `public/js/audioOfficial.js` + `audio.js` 연결: `skill` 이벤트로 유닛의 스킬 진행을 기억하고, 그동안의 `atk`와 그 `dmg` 타격음은
    `modes[skillIndex]` 소리(스킬 모드 파일이라 `normalAttackSfx` 거름 없음). `deferStart`(시작음이 ON_SKILL_START가 아닌 대체음이고 스킬에 공격 소리가
    있음: 阿斯卡纶 S1 등)면 시작음은 공격 없이 끝난 스킬에서만 낸다(공식은 그 소리를 공격에서 낸다).
  - 볼륨: 클라이언트 `MainMixer`(EN `sharedassets1.assets`) Default 스냅샷의 그룹 게인(부모 합산) × 뱅크 볼륨(1 초과도 그대로, 노드 상한 1.5):
    오퍼레이터 공격 0.348·타격 0.336, 스킬 공격 0.428·타격 0.348, 적 공격 0.163·타격 0.205, 보스 0.343·0.327, 스킬 시작 0.67, 배치·사망·이탈 0.614,
    대사 채널 0.978, sfx 채널의 ×0.9 제거(그룹이 SFX 버스를 포함). 그룹 없는 뱅크(치유)는 SFX_Battle 0.696(공식 클라에서 확인: `SoundFXBank.ParseMixer`가 그룹 없는 `battle` 뱅크를 FX_BATTLE로, `AudioOptions.SelectMixerGroup`이 `battleFxGroup`으로). 이전(오퍼레이터·적 모두 0.55,
    1 초과 잘림)보다 적 소리가 약 9 dB 작다. UI 효과음·BGM은 그대로.
  - **효과음 재생: 피치·동시 재생 상한** (2026-10-10, 공식 클라; 관리자 결정 「공식이랑 동일하게」 — 피치는 관리자가 들어 보고 그대로 두기로 함 2026-10-10):
    - 공식: `SoundFXBank.Play` — 뱅크의 소리 수가 `maxSoundAllowed`(> 0)에 차면 `popOldest`일 때 가장 오래된 것을 즉시 끊고 새 소리,
      아니면 새 소리를 버린다(0 = 상한 없음). 상한은 **뱅크 단위**(파일 단위 아님). 재생마다 `SoundFXBank.SoundFX._SetAudioChannel`이
      `pitch = RandomUtil.Range(minPitch, maxPitch)` — 소리별 데이터 범위에서 무작위(zh_CN `audio_data.json` `battle.*` 소리 12,543개 중 0.8–1.2가 8,875개,
      1.0 고정 3,024개, 0.9–1.1 452개). 유닛별·URL별 시간 간격 같은 것은 없다. 데이터의 뱅크 (popOldest, max): (true, 2) 9,950 · (false, 0) 1,977 · (true, 1) 732 …
    - 생성: `tools/assets/audio.mjs bankPlay`·`indexAudio playOf` → `skill-mode-sfx.mjs bankPlayTable` → 매니페스트 `sfx.bank[url] = [minPitch, maxPitch,
      maxSoundAllowed, popOldest]`(재생하는 파일 928개; 두 뱅크가 같은 파일을 쓰면 표에는 먼저 나온 뱅크 값). 경로로만 지정한 소리(`BATTLE_SFX` path)는 그 파일을
      내는 첫 `battle.*` 뱅크의 값.
    - 한 파일을 두 뱅크가 쓸 때 (2026-11-28): 공식은 뱅크 단위라, 표와 값(피치·상한·popOldest·delay)이 다른 뱅크로 그 파일을 내는 자리는 제 값을 싣는다
      (`skill-mode-sfx.mjs bankPlayTable` → `sitePlays`) — 큐·가중 파일·루프·추가음·종료음 객체는 제 `pl`, 유닛의 이름 있는 소리(`attack`·`hit`·`die`·`born`·`on`·`skill`·
      `skills[i]`·`modes[i].attack|hit|on`)는 `sfx.units[id].pl`의 같은 경로(`grp`처럼), UI·전투·kit 소리는 `sfx.pl`의 같은 경로. `audio.js`는 이 값을 표보다 먼저
      쓴다(`audioOfficial.js sitePlayOf`, 배치·사망음처럼 url로만 아는 전투 소리는 `battleSitePlay`). 가중 파일(`or`)은 제 뱅크의 그 파일 값(`audio.mjs fileOf`).
      2026-11-28 매니페스트에서 321곳 — 예: 포로 풀림 `ON_BUFF_START.enemy_liberty_force`(kit `liberty:force`)는 머드락 `Occupy` HIT(상한 1)가 먼저 와도 제 상한 2,
      소환물 배치음 `tokenDeploy`는 MAGIC 손에 놓기 `buy`(1)와 같은 `b_char_tokenset`이어도 2, 텍사스 스킬 타격 `kd`는 5·popOldest 없음, 살카즈 후예 재생 소환음
      (`bloodsucker_summon[audio]`·`enemy_summon_dzoms`)은 제 소리의 `delay` 1초. 생성기는 `audio.js`가 읽지 않는 자리(`PLAY_SITES` 밖)와, 한 파일을 다른 값으로 내는
      두 전투 소리에서 오류로 멈춘다. 재발 방지: `test/audio-bank-site-play.test.js`(매니페스트의 모든 `pl` 자리가 `_play`에 그 값을 넘기는지 훑기 + 실제 `_play`·`SfxLimiter`).
    - 큐의 동시 상한 목록 (2026-11-28): 상한은 뱅크 객체가 지키므로(`SoundFXBank.Play`) 큐는 제 뱅크를 싣는다 — `skill-mode-sfx.mjs cueBanks`가 `sfx.units[id]` 아래
      잎(`u`)이 있는 모든 객체(`cues`·`kd`·`sk`·`em`·`spine`·`castCues`·`sub`와 그 안의 가중 파일 `or`)에 `b` = 그 잎을 만든 뱅크(`audio.mjs nameOf`)의 번호(큐 뱅크 이름을
      정렬한 순서; 이름 2,000여 개는 매니페스트에 싣지 않음 — 구별만 하면 됨)를 적고, `audio.js _playCue`는 `SfxLimiter` 키 `bank:<b>`를 쓴다. 그래서 텍사스 일반 타격
      (`battle.ON_ABILITY_HIT.char_102_texas.attack`, 상한 2·popOldest)과 스킬 타격(`battle.ON_PROJECTILE_HIT.projectile_sword_rain`, 5·popOldest 없음)은 같은
      `p_imp_sword_n`이어도 목록이 둘이고, 한 뱅크의 여러 파일은 한 목록, 한 뱅크를 내는 다른 모델(적과 그 `_2` 변형의 투사체 뱅크 등 70개)도 한 목록이다.
      예전 키 `<모델>:<at>:<url>`은 뱅크를 모르는 큐(경로로만 만든 잎)에만 남는다(2026-11-28 매니페스트에 0개). 스킬 시작의 가중 파일(`skillOr`)은 유닛의 스킬 소리
      키(아래, 시작 뱅크)로 낸다. 재발 방지: `test/audio-bank-site-play.test.js`(매니페스트의 모든 큐가 `b`를 갖는지 + 모든 큐가 `_playCue`에서 `bank:<b>`로 나는지 훑기
      + 실제 `_playCue`·`SfxLimiter`로 텍사스 일반 타격이 스킬 타격을 끊지 않음).
    - 큐 밖 소리의 동시 상한 목록 (2026-11-28): 같은 번호 목록에 큐 밖 소리도 넣는다 — 유닛의 이름 있는 소리(`attack`·`hit`·`die`·`born`·`on`·`skill`·`skills[i]`·
      `modes[i].attack|hit|on`)는 `sfx.units[id].bk`의 같은 경로(`pl`처럼)에, 추가음(`extras[i][k]`, 스킬 끝에 끊는 `stop` 항목은 `startSkillLoop`라 상한이 없어 뺌)과
      종료음(`ends[i]`)은 제 `b`에 번호를 적고, `audio.js`(`unit`·`_unitOn`·추가음·종료음·제 배치음·제 사망음, `bankKey`)는 `bank:<b>`를 쓴다. 그래서 공용 스킬 시작
      (`b_char_atkboost` 뱅크 하나를 열 모델이 냄 등 여러 모델이 내는 이름 있는 소리 뱅크 33개)·적과 그 `_2` 변형의 공격(고프닉 `enemy_2002_bearmi`·`_2`, 상한 2·popOldest)은
      한 목록, 텍사스 `hit`와 그 'd' 큐도 한 뱅크라 한 목록이다. 예전 모델 키(`<모델>:<역할>[:<스킬>|:m<모드>]`·`<모델>:x<스킬>:<k>`·`<모델>:end:<스킬>`·
      `<모델>:born|die`)는 번호가 없는 소리에만 남는다 — 더빙 파일(공식은 다른 뱅크로 갈아 끼움)과 경로로만 만든 잎(2026-11-28 매니페스트의 이름 있는 소리 2,351개·
      추가음 26개·종료음 20개 모두 번호 있음). 매니페스트 +37 KB. 재발 방지: `test/audio-bank-site-play.test.js`(생성기가 `bk`·`b`를 적는지 + 매니페스트의 큐 밖 소리
      2,300여 개가 모두 `bank:<b>`로 나는지 훑기 + 실제 `SfxLimiter`로 고프닉 둘이 한 목록·텍사스 `hit`와 큐가 한 목록).
    - 재생: `audio.js _play` — `audioOfficial.js bankPlayOf`/`playPitch`로 `playbackRate`(유니티 pitch처럼 길이도 바뀜), `SfxLimiter.acquire(뱅크 키, max, pop)`.
      뱅크 키 = 유닛의 소리는 제 뱅크(`bank:<b>`, 위 둘 — 큐·이름 있는 소리·추가음·종료음; 번호가 없을 때만 유닛 모델 + 역할(+ 스킬 번호·모드)), 이름 있는 전투 소리는
      `b:<이름>`, kit 소리는 `kit:<키>`. 표에 없는 파일은 (2, popOldest), 피치 1. 스킬 루프·끊을 수 있는 한 번 재생(`startSkillLoop`)도 피치만 같은 규칙.
    - 뺀 것(공식 근거 없음): 유닛별 160 ms 간격, 같은 URL 45 ms 간격, 「URL당 2개, 넘으면 새 것을 버림」. 전체 동시 재생은 8 → 32
      (공식 클라의 `AudioManager` 설정 `m_RealVoiceCount` 32, 2026-11-04 확인). 사운드 항목의 `delay`(예: 텍사스 START 0.27초)는 2026-10-10부터 쓴다 —
      `delay / Time.timeScale`(전투 소리 = 배속, UI = 1)만큼 늦게 시작(아래 「공격 소리 신호」).
    - 확인: `test/local-patch-audio.test.js` 「every bank plays like the official SoundFXBank.Play」(3명이 한 뱅크 → 셋째가 가장 오래된 것을 끊음, popOldest
      false는 버림, 피치 범위·무작위), `test/ui/audio.test.js` 「SfxLimiter」. [피치: 관리자 청취 확인 2026-10-10]
  - **스킬 종료음** (2026-10-10, 공식 클라): `BasicSkill.OnSkillEnd`가 `PlayAudioAtPos('ON_SKILL_FINISH', _GenerateSignalId)` — 신호 id는
    스킬 id(스킬 데이터가 자체 신호 id를 주면 그것). 그 밖에 `OnOwnerFinish`·`_OnReceiveAttackFinishEvent`·`ToggleSkill.DoCast`도 같은 신호를 낸다;
    `ON_ABILITY_END`는 `AbilityStandard.OnCastEnd`. 데이터의 두 이름 뱅크 100개 중 우리 로스터 스킬은: 银灰 S2 b_char_tactboost,
    山(f12yin) S2 b_char_atkboost, 玛恩纳 S2·荒芜拉普兰德 S1 b_char_boostclose, 仇白 S2 p_imp_swordcutexplode(烛煌 S3의 `ON_ABILITY_END`는 루프라
    `loops`가 이미 낸다). `skill-mode-sfx.mjs skillEnds` → `sfx.units[id].ends[스킬번호] = { url, grp?, vol? }`, `audio.js`가 'skill' 꺼짐에 낸다.
    丰川祥子 `ON_SKILL_FINISH.skchr_oblvns_2.1/.2`는 종료음이 아니라 켜진 토글을 다시 누를 때의 시작음이라 이 모드에선 안 난다(2026-11-01, 아래
    「선발 소리 뱅크 커버리지」). 공격 능력의 `ON_ABILITY_END.<id>.attack`(공격마다 끝 —
    이그제큐터 attack.2 장전음)은 아래 「기물 오퍼레이터의 남은 재능·스킬 소리」. 안 한 것: 퇴장 때(`OnOwnerFinish`)의 종료음. 확인: `test/local-patch-audio.test.js` 「skill end」.
    - **끝 모드** (2026-10-29, 공식 클라 + EN 클라 버프 템플릿): 스킬 버프 템플릿의 `ON_BUFF_FINISH`(`Buff.Event` 1)에 고정 `_modeIndex` > 0인
      `SwitchMode`가 있으면 스킬이 끝날 때 그 모드로 바뀌고, 그 모드의 공격 능력이 바로 닫는 클립을 낸다(티피 S2 `tippi_s_2[switch_mode]` → 모드 6
      `S2_Landing`, 공격 능력 `_allowNoTarget`·`Skill_2_End`; 르무엔 S3 `lemuen_s_3` → 모드 4 `S3_End`, `Skill_3_End` = 포격 신호). 그 모드
      신호의 START 뱅크가 종료음이다: 티피 S1·S2 `attack.3`/`attack.6` `p_skill_pmtjtckdw`(Battle_Skill_Important), 르무엔 S3 `attack.4`
      `p_atk_lmwlcrstrst_s`; 이 모드 기물이 안 쓰는 스킬도 같이 실림(이그제큐터 디 엑스 포에데레 S3 `attack.4` `p_atk_bngel` — HIT `p_imp_bngel`은 안 냄,
      스와이어 더 엘리건트 위트 S3 `attack.4`). 추출: `char_modes.py skill_end_modes`(`config/buff_template_holder.ab`) → `local-char-modes.json`
      `skillEnd[스킬]`; 생성: `skillEnds`(자기 `ON_SKILL_FINISH`/`ON_ABILITY_END`가 없을 때만, `ends[i].mode` 1). 재생: 같은 이벤트 묶음에 그 유닛의
      `'die'`(쓰러짐·퇴장)가 있으면 안 낸다(죽은 유닛은 그 모드의 능력을 못 씀). EN 템플릿에 없는 안젤리나 더 멜로우 위시는 CN 템플릿으로 뽑음
      (2026-11-01, `char_modes.py --client <CN> --id char_1015_aglna2`): `skillEnd` [6, 7, 9] — S1·S2·S3 끝에 착지 모드 `S1_Landing`·`S2_Landing`·`S3_Landing`의
      START `p_atk_arstrnstfld`(`attack.6`/`.7`/`.9`). S2는 2026-11-02에 더함: 스킬 프리팹 `skchr_aglna2_2`의 자기 버프(`_buffs`) `aglna2_s_2[mode]`(지속
      `duration`)가 끝날 때 살아 있으면 모드 7로 바꾼다(공식 클라 CN 버프 템플릿). 같은 프리팹의 吟唱 끝 버프 `_buffOnAfterEndAnim`
      `aglna2_s_2[chant_end]`가 끝날 때 S2 모드(2)로 바꾸는 것까지 세어 값이 둘이라 빠져 있었다 → 추출은 스킬 자기 버프에 값이 하나면 그것을 쓴다.
      [추정·CN: S3가 처음 자리에서 떨어져 끝나면 공식은 돌아가는 이동 뒤에 내릴 수 있음 — 우리는 스킬이 끝날 때 냄] 확인: `test/audio-skill-end-modes.test.js`. [화면 미확인]
  - 확인: `test/local-patch-audio.test.js` 8개, 전 오퍼레이터×스킬 시뮬+AudioManager 일괄(강제 시전 시 207개 중 185개에서 전용 소리 — 나머지 22개는
    피해를 키트가 직접 주는 스킬: 드론·음표·늑대·치유), 디버그 아레나(阿斯卡纶 S1/S3, 维什戴尔 S3, 赤刃明霄陈 S3 — 검기 타격 `p_imp_hljdswdlng_s`).
    새 효과음 220개(2.4MB)는 `npm run assets`(`fetch-assets`)가 받는다.
  - 스킬 루프음 (2026-10-07, 관리자 제보): 공식 뱅크 중 `loop: true`인 스킬 소리 — 丰川祥子 S3
    `ON_BUFF_START.oblvns_s_3[loop]`(`p_atk_MJCkyrdslnt_lp`, 공식 데이터에 스킬용 BGM 전환은 없음), 장판 `ON_ABILITY_START.skchr_lisa_3` /
    `ON_SKILL_START.skchr_cello_3` 등 풀 17명 — 를 `skill-mode-sfx.mjs skillLoops`가 `sfx.units[id].loops[스킬번호] = { url, grp, vol, start }`로
    싣고(`audio.mjs indexAudio` `loopBanks`), `audioOfficial.js startSkillLoop`가 스킬 동안 반복 재생(그룹 게인 × 볼륨, sfx 채널), 스킬 끝·퇴장·
    새 필드에서 0.25초 페이드아웃. `start`(시작 뱅크 자체가 루프: 铃兰·角峰 등)면 한 번짜리 시작음은 내지 않는다. 같은 제보로: 丰川祥子 S3의
    시작음(`ON_CUSTOM_TRIGGER.skchr_oblvns_3[start]`)이 `deferStart`(공격 능력 소리만 해당)에 잘못 걸려 거의 안 나던 것 수정
    (`skill-sfx.mjs skillStartIsFallback`: 커스텀 시작 트리거는 진짜 시작음). `/debug.html` 일시정지는 AudioContext도 멈춘다(루프가 계속 울리지 않게).
    전투가 끝날 때 켜져 있던 스킬은 'skill' 꺼짐·'die'가 안 오므로, 국면이 전투(COMBAT·UNITE·FINAL_ASSAULT·HIDDEN_CORE) 밖으로 나가면(结算 = 클라
    전투 정지) 잡아 둔 소리를 전부 끊는다(`installAudio`; 관리자 제보 2026-10-10: 薄绿 장판 루프 `p_field_magloop`가 휴식 페이즈에도 계속 남).
    개막 배치가 끝나기를 기다리던 전투 시작 대사도 같은 때 버린다(`stopOpeningLine`) — 배치 도중 나가면 로비에서 대사가 났다. 재발 방지:
    `test/ui/leave-state.test.js`.

  - **평타는 Default 모드 소리만** (관리자 제보 2026-10-07): `tools/assets/skill-mode-sfx.mjs defaultModeBanks` — 모드 정보가 있는
    오퍼레이터는 스킬 모드 번호의 `ON_ABILITY_*.attack|combat.<n>` 뱅크를 평타 후보에서 뺀다(银灰 S3 `p_atk_silver_n`, 号角 S2 포격 시전음, 丰川祥子 S3,
    圣约送葬人 S3_End, 雷蛇 S2가 평타마다 나던 누수). `.0…`(Default `_includeIndexZero`)은 파일 접미사와 상관없이 Default 것(`audio.mjs pickUnitSfx opts.defaultZero`
    — 丰川祥子 `p_atk_mjckyrdnt_h`). Default 투사체(charpack `_projectileKey`, 银灰 `projectile_svrash`)의 BORN/HIT/REACH를 이름 추측보다 먼저(prove·slchan·
    skgoat·vodfox·leizi·rosmon에 타격음이 생김). Default에 공격 뱅크도 투사체 뱅크도 없는 玛恩纳·蜜蜡·薄绿·卡涅利安·圣聆初雪(sbell2)의 평타는 **무음**
    (2026-10-10, 공식 클라: 신호 id = `UnitMode.GenerateSignalId` — Default는 `.attack`/`.attack.0`, 미들웨어 `TorappuAudioMiddleware.PlayEvent`
는 이름이 맞는 뱅크만 내고 접미사를 떼어 다시 찾지 않음; 다섯 명 모두 그 뱅크·`bankAlias`·Default 투사체가 없음). 예전에 남기던 스킬 모드
    `_n` 파일 예외는 뺐다(`defaultModeBanks`).
  - **르무엔 S3 효과음** (관리자 제보 2026-10-07): `kit-sfx.mjs KIT_HIT_BANKS` `lemuen:mark` = `ON_BUFF_SHOW_EFFECT.char_lemuen_range_aim`(S3 'lock'마다), `lemuen:s3end` =
    `ON_ABILITY_START.char_4193_lemuen.attack.4`(S3_End 모드, 첫 'bombardShell' i 0), `lemuen:shell` = `ON_PROJECTILE_REACH.projectile_chr_lemuen_s3_attack`('bombard'마다),
    `audio.js kitHitKey` 3줄. `lemuen_s3_audio_triggered`(p_atk_lmwlcrstr_s)는 시점이 불확실해 뺐다.
  - **르무엔 S2** (2026-11-01, 공식 클라 프리팹): S2 모드의 `M2Attack`은 FirstSucceed 묶음(Aim·Normal, 아래 「공격 소리 신호」) — 평타는 Normal(`attack.2.2`),
    Aim은 키트가 이름 `Aim`을 단 휘두름·타격으로 낸다: 조준 시작('swing') START `attack.2.1` `p_atk_lmwlcrstrcg_h`, 발사('atk') ON `attack.2.1`
    `p_atk_lmwlcrstrcgst_h`, 탄이 닿을 때('dmg') `projectile_chr_lemuen_s2` HIT `p_imp_lmwlcrstr_d`(2026-12-30, 키트 소리 키 셋을 없앰). 발사 뒤 탄이 남아
    있으면 1초 뒤 `lemuen:atkend`(`lemuen_attack_end_audio_s`가 그 버프를 1초로 검; 평타는 0.76초).
  - **kit 소리 동시 재생 = 공식 popOldest**: kit 뱅크 22개는 공식에서 모두 `popOldest true`, 상한(`maxSoundAllowed`) 1–3. plan이 `kit-sfx.mjs kitHitLimits`로
    `audio.sfx.kitLimit[key] = { max, pop }`에 싣고(`audio.mjs indexAudio limitOf`), 상한에 차면 가장 오래된 것을 끊고 새 소리를 낸다(르무엔 착탄 5발 모두 —
    예전엔 셋째부터 빠짐). 2026-10-10부터 모든 소리가 같은 규칙(위 「효과음 재생: 피치·동시 재생 상한」, `sfx.bank`; `kitLimit`은 표에 없을 때의 대체).
  - 확인: `test/local-patch-audio.test.js` +6(수정 전 실패 확인), 매니페스트 diff(위 오퍼레이터만), Chrome Web Audio 계측(银灰 발동 전 평타
    `p_imp_spear_n`만, 르무엔 mark 5·s3end 1·shell 5). 새 sfx 3개(`p_imp_lmwlcrstrmk`, `p_atk_lmwlcrstrst_s`, `p_imp_lmwlcrstr_s`).
    로컬 재생성 때 매니페스트 키가 10개 줄어 `fetch-assets --allow-shrink`.
  - **스킬 특수 음악·대역 전환·모드 타격음** (관리자 제보 2026-10-08; 비공개 조사 기록):
    - 원인(데이터로 확인): plan은 스킬마다 시작음 1개(`skills[i]`)·`loop: true` 뱅크 1개(`loops[i]`)·모드 공격음만 실었다. 공식은 그 밖의 뱅크도 낸다 —
      耀骑士临光 S3 `ON_SKILL_START` b_char_atkboost **+** `ON_ABILITY_START.skchr_nearl2_3` p_skill_goldspearboost1(5.8 초), 塑心 S3 루프
      p_skill_thrill_loop(Battle_P_Field 0.267, 이미 나고 있었음) **+** `ON_ABILITY_START.skchr_cello_3` p_skill_shphrtcltrill **+** 음악
      `ON_BUFF_START.cello_s_3[audio]` p_skill_shphrtcltrillmelody(20.4 초, `ON_SKILL_FINISH.skchr_cello_3` ctrlStop 0.2 초). 塑心은 재생 조건이 아니라 이 두 뱅크가 없었다.
    - `tools/assets/skill-mode-sfx.mjs skillExtras` → `sfx.units[id].extras[i] = [{ url, grp?, vol?, stop? }]`: ① 스킬 자신의 `ON_ABILITY_START.<skillId>`
      (Skill_Important·UI_Boost·P_Field 그룹, 시작음과 다르고 공용 `battle/b_char/*` 아님), ② `ON_SKILL_FINISH|ON_ABILITY_END.<skillId>` ctrlStop이 끊는 뱅크(`stop` =
      그 페이드). ①은 스킬 능력의 START라 시작 클립 뒤에 난다(2026-11-12, 공식 클라에서 확인: 시작 클립이 있는 시전은 `BasicSkill.OnBeforeSkillStart` → `PlayBeginAnimation`이 클립 길이를 기다린 뒤 `DoStartSkill`에서 스킬 능력을 시전 — `sim.md` 「스킬 시작 클립」). sim의 'skill' 켜짐 사건은 시전 때 나므로, 매니페스트 `sfx.units[id].begin[i]`(`skill-mode-sfx.mjs skillBeginLeads` — `data/`의 `cast.begin`을 sim처럼 틱으로 올림)만큼 늦춰 내고(`audioOfficial.js skillBeginOf`), 그 사이 시전을 잃으면(기절 — sim의 'skill' 꺼짐) 아직 안 난 소리는 끊는다. 시전형 스킬의 `castCues` 's'도 같다('a'·'e'는 sim의 `[타격, 끝]`이 이미 클립을 셈). 해당 스킬: 수르트 S3(0.6초), 리 S2·S3, 블레이즈 디 이그나이팅 스파크 S3, 벨로네 S3, 산크타 믹사파라토 S2·S3, 토스카 S3, 테리토리야 S1–S3, 파죰카 S3·로고스 S1(`castCues`). 확인: `test/audio-season-sounds-third.test.js` 「begin clip」(되돌리면 실패). `audio.mjs indexAudio`에 `ctrlStops`·`isLoop`. `skillLoops`는 `ON_ABILITY_END`도 본다
      (烛煌 S3 장판 루프 p_skill_hcnsrfrfld — 빠진 루프는 이것 하나). 새로 생긴 extras: nearl2 S2/S3, cello S3, blaze2 S3, mostma S2(stop 0.7)/S3, gnosis S3,
      mudrok S3, archet S2, surtr S3, bubble S2, sunbr S2, cetsyr S3, rmixer S2, blemsh S3, pasngr S3.
    - `audioOfficial.js startSkillLoop(…, { loop: false, fade })`(끊을 수 있는 한 번 재생), `stopUnitLoops`, `skillExtrasOf`; `audio.js`가 'skill' 켜짐에 extras를
      내고(stop 있는 것은 키 `<id>:x<k>`로 잡아 두고 꺼짐에 끊음), 'die'는 그 유닛의 루프·잡아 둔 소리 전부를 끊는다.
    - 스펙터 디 언체인드 S2 종료 후 대역 전환: S2 끝 → <대역> 전환(sim fx 'substitute', professions.js installDollkeeper)의 공식 뱅크 셋 — 순간과 구현은 아래 「인형사의 교대 소리」.
    - **믹서 스냅샷** (2026-10-08): 공식 `snapshotBanks`는 훅 뱅크가 날 때 `MainMixer` 스냅샷을 켠다 — 게임 데이터의 훅은 모두
      `AllLowpass_Reverb`: 归溟幽灵鲨 `ON_BUFF_START.ghost2_switch2stand`(5 초), 浊心斯卡蒂 배치·S1–S3 시작(0.1 초; `@KR`·`@JP` 더빙 사본도 같은 스냅샷 — 아래 「더빙 효과음」).
      스냅샷 값(EN `sharedassets1.assets` 믹서 상수, Default와 비교 **[데이터]**): BattleGameSound(Music·Voice·전투 그룹 전부의 부모) Lowpass 22000 → 556 Hz,
      SFX Reverb 켜짐(dry −6696 mB, room 0, room HF −1594 mB, decay 5.7 초, reverb −219 mB, reverb delay 0.0464 초), Music Lowpass 22000 → 5000 Hz.
      훅 뱅크 자신은 `Independent` 그룹(BattleGameSound 밖)이라 또렷하게 남고 나머지가 가라앉는다.
      - 생성: `audio.mjs indexAudio` `snapshots`, `skill-mode-sfx.mjs snapshotSfx` → `sfx.snap = { hook: { url: { snap, dur, delay? } }, outside: [url] }`
        (outside = 매니페스트에서 Independent 그룹인 파일 6개: 훅들 + 대역 sharpstandspell). 매니페스트 diff는 `snap`·hash뿐.
      - 재생: `public/js/audioSnapshot.js`. `audio.js unlock`이 세 채널을 `bus`(BattleGameSound)로 모아 master에 잇고, `sfxOutside`는 bus를 건너뛴다
        (`sfx.snap.outside`와 UI 한 번 소리 — SFX_UI도 bus 밖). 첫 훅에서 bus → lowpass → dry → master, lowpass → convolver(5.7 초 감쇠 잡음, 46 ms 지연) → wet → master를 만든다.
        리버브는 꼬리가 끝나면 입력을 끊는다(convolver 비용).
      - 시점 규칙(2026-10-11 공식 클라 `Torappu.Audio.Middleware.Data.SnapshotBank`, 필드 delay·duration): `SnapshotBank.Play`가 활성 목록
        `s_activeSnapshotBank`의 맨 뒤에 넣고(이미 있으면 빼서 다시) `AudioManager.TransitionToSnapshot(targetSnapshot, duration, delay)` — `duration`은
        **전환 시간**(유지 시간 아님), `delay`는 켤 때만. `SnapshotAudioAtom.Update`는 훅 뱅크의 소리가 하나라도 난 뒤 그 뱅크의 소리가
        **모두** 끝나면 `ReverseSnapshot`: 목록에서 빼고 남은 뱅크가 있으면 마지막 것의 스냅샷으로, 없으면 `Default`로, **끝나는 뱅크의
        duration**·지연 0. 우리(`audioSnapshot.js holdSnapshot`): 훅이 시작되면 `delay` 뒤 `dur` 초 전환, 훅 소리가 하나라도 남아 있으면 유지(데이터의 훅은
        모두 `AllLowpass_Reverb`라 「남은 뱅크의 스냅샷으로」 = 유지), 마지막 훅이 끝나면 그 훅의 `dur`로 Default(지연 없음 — 켜는 지연이 아직 안 지났으면
        그 시각부터). 예전 가정과 같은 결과. 리버브는 초기 반사 없는 평탄한 잡음 꼬리. 안 한 것: Music 자체 5000 Hz(556 Hz 안쪽이라 차이 없음), 스냅샷의 그룹 볼륨 차이(몇 dB, 옛 레벨이 남은 것으로 보임).
      - **START·ON·HIT** (관리자 제보 2026-10-08 「휘두름 + 타격」, 2026-10-10 공식 클라로 바꿈): 신호는 시점마다 따로 나간다 — START(능력 시작),
        ON(`AbilityStandard.DoEmitAudioSignalForSpellOn`, 공격 판정 순간), HIT(`DoEmitAudioSignalForHit`, 대상에) — 그리고
        미들웨어(`TorappuAudioMiddleware.PlayEvent`)는 이름이 맞는 뱅크를 모두 낸다. 뱅크끼리 서로 막는 코드가 없으므로 START와 ON 뱅크가 둘 다
        있으면 **둘 다** 난다(ON의 믹서 그룹과 무관). 예외 `onlyTrigAudioSignalForFirstSpell/FirstHit`(기본 거짓)은 안 다룸.
        생성: `audio.mjs pickUnitSfx`(평타)·`skill-mode-sfx.mjs modeSounds`/`abilitySounds`(스킬 모드)가 START 뱅크 옆의 ON 뱅크를 새 역할 `on`으로(`onBeside`),
        재생: `audio.js`가 'atk'에서 `attack`과 함께 `on`(실행 중 모드에 자체 공격음이 있으면 그 모드의 `on`만 — `audioOfficial.js modeOn`). ON은 START가 없을 때만
        `attack`으로 쓰는 대체가 아니다. 2026-10-08에 「타격 그룹 ON = 타격음(`hit`, 'dmg' 시각)」으로 넣었던 `onImpact`는 폐기 — 그 7개(耀骑士临光 S3,
        归溟幽灵鲨 S3, 夕 S2·S3, 卡涅利安 S1–S3)와 평타(夕·莫斯提马·水月·野鬃)의 ON은 이제 `on`(공격 순간), 그 모드들은 HIT 뱅크가 없어 `noHit`.
        새로 `on`이 생긴 것: 오퍼레이터 16명 평타 + 26개 스킬 모드(阿斯卡纶 p_atk_smksndrtspd_*, 灰毫 등)와 적 19종. 새 sfx 44개(fetch-assets).
        S3 발동 순간의 소리(b_char_atkboost·p_skill_goldspearboost1·耀阳 검 탄생 p_skill_goldspearset)는 그대로.
        확인: `test/local-patch-skill-impact.test.js` 3개(실제 매치 경로: 耀骑士临光 S3 공격마다 휘두름 + ON). [실제 판 이상 없음 2026-10-28]
      - 耀骑士临光 S2: S2는 `kind: 'duration', activateOnDeploy`라 'skill'이 'spawn'보다 먼저 오고,
        배치 전 'skill' 잡아 두기(아래 缄默德克萨斯 ①)로 `p_skill_goldspearboost`가 난다(실제 경로 테스트로 고정).
      - 확인: `test/local-patch-skill-snapshot.test.js` 6개(매니페스트, 공식 데이터 규칙, 가짜 Web Audio 그래프의 램프 556 Hz/5 초·복귀·bus 밖 경로, 실제 매치 경로
        归溟幽灵鲨 S2 → 대역 → 스냅샷 켜짐, 耀骑士临光 S2 배치 소리). [실제 판 이상 없음 2026-10-28] 새 소리 파일 없음.
    - 缄默德克萨斯 S2 타격음: ① 배치 즉시 켜지는 스킬(`activateOnDeploy`: S1–S3)은 'skill'이 그 유닛의 'spawn'보다 먼저 와서(실제 경로 확인) 오디오가 버렸다 →
      `audio.js`가 추적 전 유닛의 'skill'을 잡아 두었다가 'spawn'(같은 묶음에 'deploy'가 있으면 그 'deploy')에서 처리, `screens/game.js` 작전 시작 early 버퍼도 'skill'을
      넘긴다(1줄). ② 모드 능력에 공격 뱅크만 있고 HIT 뱅크가 없으면(S2 `attack.2`는 `ON_ABILITY_ON` p_imp_reticentsword_h뿐) Default의 HIT(p_atk_reticentsword_n)는
      나지 않는다 → `skillModes`가 `noHit: true`, `audio.js unit()`이 그 모드의 타격음을 비운다. 실제로 바뀐 오퍼: texas2 S2, ghost2 S2/S3, gvial2 S2, svash2 S3,
      whitew S2, rosmon S2/S3, pepe S3, mlynar S2/S3(나머지 16명은 Default 타격음이 원래 없음). 뱅크가 없으면 무음(`TorappuAudioMiddleware.PlayEvent`: 그 이름의 뱅크만 재생, 접미사를 떼는 대체 없음 — 공식 클라에서 확인).
    - 확인: `test/local-patch-skill-music.test.js` 6개(수정 전 6개 모두 실패 확인 — 실제 경로 Match → buildBattleSpec → createBattleFromSpec 이벤트를 AudioManager에),
      Chrome Web Audio 계측(AudioBufferSourceNode start/stop을 파일 이름으로): 디버그 아레나 nearl2 S3·cello S3·ghost2 S2·texas2 S2,
      실제 솔로 판(로드아웃 + 재화 고정 + 상점 리롤로 구매) texas2 S2·ghost2 S2. cello·nearl2(6성)는 상점에 안 나와 실제 판 확인 못 함. 새 sfx 21개.

## 더빙 효과음 — 浊心斯卡蒂 (2026-10-16, 관리자 제보 「S3 대사가 안 나옴 / 효과음에 묻힘」)

- 증상: S3 「潮涌，潮枯」 시작에 바다 효과음(`p_skill_tidesurging`, 12.8 초, Independent 그룹)이 또렷하고, 같은 때의 작전중 대사가 먹먹하게 묻혔다.
  그 시작음이 `AllLowpass_Reverb` 스냅샷을 켜고(위 「믹서 스냅샷」, 2026-10-08부터), 대사 채널은 BattleGameSound 아래라 556 Hz 로우패스·리버브를 받았다.
- 공식 [공식 클라 + 데이터, 2026-10-16]:
  - 믹서 트리(EN `sharedassets1.assets` MainMixer): Master → BattleGameSound → ~Voice_VolumeControl → Voice / UI_Vox — 대사 채널은 공식도
    스냅샷 아래이고, `AllLowpass_Reverb`에서 Voice 그룹은 −0.33 → −5.72 dB로 더 작아진다. 「대사만 필터 밖으로」는 공식이 아니다.
  - 스킬 대사가 없다: S1–S3 스킬 프리팹(`battle/prefabs/[uc]skills.ab`)의 `BasicSkill._playCharWordVoice`가 0 → `VoicePlayer._OnSkillCasted`가
    작전중 대사를 내지 않는다. 풀 285개 스킬 중 이 셋뿐.
  - 대신 소리 뱅크를 더빙판으로 바꾼다: `BattleController.PlayAudioAtPos`가 `VoiceLangManager.TryHookAudioByFxLang`이 참이면
    신호를 그 결과로 바꿔 **그것 하나만** `PlayEvent`. 표는 `audio_data.json soundFxVoiceLang`:
    뱅크 → 캐릭터 → 더빙(JP·KR·EN·CN_MANDARIN) → 뱅크. 浊心斯卡蒂 `ON_SKILL_START.skchr_skadi2_N` → `…@KR` = `Voice_KR/char_1012_skadi2/FX_025_N`…`FX_028_N`
    (가중치 25씩 넷), `ON_UNIT_BORN.char_1012_skadi2` → `FX_023`/`FX_024`. 파일은 시작음·배치음과 길이가 같고 내용이 다르다 — 효과음에 그 대사(작전중1–4,
    部署1–2)를 섞은 것. 그룹 Independent(스냅샷 밖), 그 자신이 스냅샷 훅(snapshotBanks에 `@` 사본 전부). 정비 배치도 같은 길(`PlayAudioSignal` → `PlayAudioAtPos`).
    표의 다른 항목(空 `char_101_sora`, 伊桑 `char_355_ethan` 배치음)은 우리 풀에 없다.
- 우리:
  - 생성: `audio.mjs indexAudio` `dubsOf`·`snapshotOf`(`@` 사본 포함), `skill-mode-sfx.mjs dubbedSfx` → `sfx.units[id].dub = { kr|jp: { born?, skills?: { [번호]: e } } }`,
    e = `{ url: [한 줄씩], grp }`; 파일은 `audio/voice/<lang>/<charId>/fx_0NN[_N].mp3`(`plan.mjs dubLeaf`, 원천 `sound_beta_2/voice_kr/`·`voice/`) — 미리 받기는
    고른 언어만(`voice.js voiceWanted`). `snapshotSfx`가 그 파일들을 `snap.hook`·`snap.outside`에, `sfx.bank`에 그 뱅크 값(피치 1, 둘까지, 오래된 것 끊음). 28개.
  - 재생: `audio.js unitDub` — 설정의 음성 언어(`audio.voiceLang`, `voice.js`)가 한국어/일본어면 시작음(`unit()` 'skill')·배치음(`playDeploySfx`) 대신
    그 더빙판 한 줄(무작위). 음성 「끄기」면 기본 효과음(공식에 없는 설정 — 대사 없는 쪽).
  - 스킬 대사: `skill_cast.py`가 `_playCharWordVoice` 0인 스킬에 `word: 0` → `build-data.mjs skillSilent` → 스킬 기록 `charWord: false` →
    `voicePolicy.skill()`이 `slot: null`(대사 없음).
- 확인: `test/audio-dub.test.js` 7개(공식 audio_data 생성 규칙, 매니페스트, unitDub, 대사 규칙, 실제 매치 경로 S3: 더빙판 한 줄이 bus 밖 + 스냅샷 + 대사 채널 무음,
  음성 끄기면 바다 효과음, 배치). [브라우저 미확인: Chrome에서 들어 보기]

## 공격 소리 신호 (2026-10-10, 공식 클라 + 프리팹 값; 관리자 결정 (2026-10-10) 「공식이랑 동일하게」)
- 공식: 공격 소리는 그 능력의 **신호 id** 이름의 뱅크다 — `battle.ON_ABILITY_START|ON|HIT.<유닛 id>.<신호>`. 신호 = 모드의 `attack`(Body/Attack, 다른
  이름의 Body 능력 하나뿐이면 그것)·`combat`(Body/Combat) + 모드가 `_addIndexToSignalId`면 `.<모드 순번>`(0번은 `_includeIndexZero`일 때만;
  공식 클라 `UnitMode.GenerateSignalId`). 그래서 텍사스 디 오메르토사 S1·S3, 마운틴 S3 등은 Default와 같은 `.attack` 뱅크를 쓴다.
  - 묶음 능력의 자식은 `.<i+1>`(`AbilityRandomGroup.DoSetData`): **Random**(`_selectMethod` 0)은 공격마다 하나를 고르고
    (`_diffFromLastOneIfNotFirst` = 직전과 다르게, `_selectAllAtLeastOnce` = 한 바퀴 다 돈 뒤 반복), **Loop**(1)는 차례로, 조건 묶음(`_abilityConfigs`)은 조건이
    맞는 첫 자식(공식 클라에서 확인: `AbilitySelectableGroup`, 조건은 자식의 트리거·선택기. 우리: 근접 타격이면 `Melee…`, 원거리면 `Common`/`Ranged…`, 모드 첫 공격이면 `First…`,
    조건이 붙은 자식 — 제시카 더 리버레이티드 `ExtraBomb`, 스와이어 디 엘리건트 위트 `HealAlly`, 플레임테일 `Attack_T1`·`Attack_T1+`, 탈룰라 `BuffedAttack`, 루멘 `Special` 등 — 은 평소 소리가 아니고
    sim이 그 자식을 고른 순간에만 낸다: 'swing' 9번째 칸(플레임테일 회피 뒤, 탈룰라 `oxi_s_2_stack`, 루멘 이상 상태 아군), 'atk' 5번째 칸(켈시 에스페란타 S2 `HealAlly`), 키트 사건(제시카 포탄 fx `bombardShell`,
    스와이어 치유 fx `swire2Heal`·`coin`). 2026-11-04 전에는 이름으로만 골라 조건 자식의 소리가 매 공격 났다 — 제시카 S3 사격이 함포 소리, 플레임테일 평타가 쌍검 착탄, 탈룰라 평타가 강화 착탄, 스와이어 S1 평타가 치유 소리),
    `_mainAbility` 묶음은 자식 모두. **FirstSucceed**(`AbilityFirstSucceedGroup`, 2026-11-01 공식 클라에서 확인: `CastToTarget`이 `_abilities` 차례로
    준비된(`isReady`) 첫 자식을 시전, `DoSetData`가 자식 i에 `{신호}.{i+1}`)는 시뮬레이션이 휘두름에 이름을 단 자식(sim `'swing'` 9번째 칸 —
    토스카 `T2Attack`), 없으면 마지막 자식(평타; `soundSet` `sel` `{ how: 'first', def, sig }`, `pickVariant`). 필드만으로는 이 묶음을 못 가르므로
    추출기가 MonoScript(PathID)로 가르고, 모르는 클래스의 `_abilities` 묶음은 경고한다(EN 전체 0건). 실버애쉬 더 레인프로스트 S3 Attack의
    `ExtraAbilities`는 묶음이 아니라 능력의 행동이라 Attack 자기 신호(`attack.1`). 실버애쉬 더 레인프로스트·위셔델 평타 `attack.0.1–0.3`, 아스카론 `.0.1/.0.2`, 혼·애쉬락 근접/원거리 자식,
    마운틴 평타 `attack.1–3`(자식 1은 뱅크 없음 → 그 공격은 무음), 플레임테일 `attack.2/3`(조사 때 「모드 번호와 안 맞는 뱅크」였던 것) 등.
  - 연타 공격(`MultiMeleeAttack`)은 ON/HIT 신호 끝에 회차(`_addSpellCntToAllSignalId`/`…LastSignalId`/`…AllHitSignalId`, 0부터):
    첸 더 던스트릭 S1 HIT `attack.1.0`/`.1.1`.
  - 시점: START = 휘두름 시작(`AbilityStandard.OnCastStart`), ON = 공격 판정 순간(주문마다 한 번, 대상마다가 아님), HIT = 같은 판정 순간에
    시전 대상마다(`AbilityStandard.OnCastOnTarget`이 맨 앞에서 낸다),
    투사체는 BORN = 발사(판정 순간), HIT·REACH = 착탄. 미들웨어는 이름이 맞는 뱅크를 모두 낸다(위 「START·ON·HIT」). 뱅크에 파일이 여럿이면
    가중 무작위 하나(`SoundFXBank._GenerateWeightedRandomSound` — 빈 에셋 몫은 무음), 소리마다 `delay / Time.timeScale` 뒤에 시작(`SoundFXBank.Play`).
    - 원거리 능력의 HIT도 쏠 때다 (2026-12-02, 공식 클라에서 확인): `RangedAttack`·`RangedHeal` 계열(`MultiRangedAttack`·충전·깔때기 공격 등)은
      기반 `OnCastOnTarget`을 부른 뒤 투사체를 만들고, 착탄(`Projectile.OnHitTarget`)은 투사체 자기 `ON_PROJECTILE_HIT`만 낸다 — 능력 HIT는 시전 대상
      자리에서 쏘는 순간 한 번, 투사체가 맞힌 스플래시 대상에는 없고, 대상이 그사이 죽어도 이미 났다. `MultiRangedAttack`이
      `_castToFirstRoundTargetLocationsAtProjectileBirth`면 둘째 주문부터 HIT가 없다(로즈몬티스 S1). 근접 스플래시(`MeleeAttackWithSplashDmg`)는
      주 대상·스플래시 대상 모두 HIT. `AroundTargetRangedAttack`(시빌라이트 에테르나, 리드 더 플레임 섀도우 S2)·`Whitw2Skill3FunnelRangedAttack`(라플란드 더
      데카덴차 S3)·칸 시전(`CastOnTileAbility` 계열)·투사체 시전(`CastOnProjectileAbility`)은 `OnCastOnTarget`을 부르지 않아 능력 HIT가 없다(이 모드에 그런
      HIT 뱅크도 없음). 신호를 바꾸는 재정의는 `MultiMeleeAttack.DoEmitAudioSignalForHit`(회차)뿐이다.
      우리 (2026-12-02): 추출기가 능력마다 이 갈래를 클래스로 적는다 — `char_audio.py` `hit_kind`(`HIT_SHOT`·`HIT_NONE`·`HIT_STRIKE`; 모르는 클래스면
      멈춤, 읽지 못한 CN 전용 클래스는 `HIT_UNREAD` '?')가 모드 공격 능력의 `hit`·자식의 `kidHit`(local-char-audio.json)을, `skill_cast.py`
      `skill_hits`가 스킬 능력의 `hit`(신호 접미사별, local-skill-cast.json)를 쓴다. 빌더 `skill-mode-sfx.mjs` `hitAt`이 그 HIT 큐를 'a'에 `h: 1`로
      두고('shot1'이면 `f: 1`, 'none'이면 빼고, '?'이면 `HIT_UNREAD_KEEP`에 까닭이 없을 때 멈춤 — 탈룰라 S2 `TargetCenteredAreaMeleeAttack`만 [추정·CN: 이름대로
      근접, 그 순간]), 그래서 `kd`(스킬 피해)에는 투사체 HIT/REACH만 남는다. 재생 `audio.js`: 'atk'마다(시전 대상마다) `h` 큐를 내고(ON은 그 순간 한 번),
      'd'(착탄·스플래시)·`_healImpact`에서는 안 낸다 — 그 휘두름의 착탄은 `_strikeSkillImpact` 대체도 안 낸다(`shotHit`). 시전형 스킬은 `castCues`의
      'a'(시전의 타격 순간, 한 번). 바뀐 것: 메테오·이스티나·안젤리나·그레이·그레이스롯·공학용 저수포·포덴코·아르케토·레코드키퍼의 공격, 블루포이즌·
      프로스트리프·실버애쉬·그레이스롯·로즈몬티스(첫 주문만)·아르케토·레코드키퍼 S1(블루포이즌·아르케토 S1은 HIT가 공격 그룹 파일이라 예전엔 아예 안 났음),
      위디 S3(시전 ON과 함께), 적 아츠 마스터·'폼페이'·래트킹·'거대하고 못생긴 것'·제국 아틸러리 타게티어·코어 타게티어(포탄 착탄 때가 아니라 쏠 때 —
      키트 키 `emppnt:hit`는 없앰)·'즈자이'·메마른 씨앗. 대조 표(research)와 다른 것: 미니멀리스트 `attack.1`은 내는 모드·자식이 없고(아래 「묶음 E」),
      메테오 S2·아르케토 S2의 HIT는 예전부터 `castCues` 'a'였고(공격 그룹 파일), 데겐블레허 S3 `.1.1`은 `MultiAttack`(`AbilityParallelGroup`)의 첫 자식
      `Damage`(`MultiMeleeAttack`, 근접 — `Pull`은 `.1.2`)라 그대로, 제셀톤 윌리엄스·부유의 표류체 `.combat`은 둘째 모드의 근접 `Combat` 능력이라 그대로.
      갈래를 읽은 항목에는 `hitRead: 1`이 붙고, 빌더 `soundSet`은 HIT 뱅크가 있는 능력의 항목에 그것이 없으면 멈춘다(2026-12-02) — 없는 `hit`은
      「판정 순간」이라는 뜻이라, 예전 실행이 남긴 항목(EN 전체 실행이 「no charpack」으로 건너뛴 CN 전용 오퍼레이터 11명·소환물·시즌 적)이 조용히
      판정 순간으로 남지 않게. 그 11명(탈룰라·토스카·메커니스트 등)과 소환물 둘을 CN 클라로 다시 뽑았을 때 바뀐 것은 갈래 사실뿐(모드·묶음·`proj`·
      `skillProj` 같음)이고 매니페스트의 소리는 그대로였다(쏠 때 내는 HIT 뱅크가 없음).
      재발 방지: 원인 제거 — 추출기가 클래스를 읽고 빌더가 그것으로 큐를 둠(모르는 클래스·'?'·`hitRead` 없는 항목의 HIT 뱅크면 멈춤); 실제 매치 경로 `test/audio-ranged-hit.test.js`.
- 추출: `tools/local-extract/char_audio.py` → `tools/assets/local-char-audio.json`(커밋, 오퍼레이터·소환물·적 605종: 모드별 `sig`, 공격 능력 묶음 `ab`,
  능력·자식별 투사체, 스킬 프리팹 투사체 `skillProj`, 적 `Skills/<이름>`의 투사체). 클라 업데이트 때 다시 실행(약 40초, PersistentData 먼저).
  2026-12-02부터 EN 다음 CN 클라를 읽어 유닛마다 그 프리팹이 있는 첫 클라를 쓰고(`--client`로 바꿈), 적은 data/enemies.json과 시즌마다의
  data/seasons/<id>/enemies.json을 모두 읽는다. 소환물도 같은 날부터 게임 데이터가 부르는 것 전부다 — data/tokens.json, data/backups.json `tokens`(선발의
  소환물), 시즌마다의 그 둘(`char_audio.py data_tokens`). 전에는 data/tokens.json 것만이라 선발 소환물(네크라스의 「비탄의 하인」
  `token_10043_necras_skeltn`, 모피어스의 卡尔顿 `token_10073_morphs_ghost` 등 16종)과 규정 소환물 둘(`token_10018_robrta_mach`·`token_10037_mitm_trshrb`)에
  항목이 없거나 `--id`로 넣은 옛 항목이 남았다. 이 바뀜으로 매니페스트가 움직인 것은 「비탄의 하인」뿐 — 역할 소리(`attack`·`hit`)만이던 것이
  기본 모드 큐와 `tm.Dragon`·`tm.Skill`(특수 형태·「몸에 두른 분노」 모드의 `attack.1`·`.2` 뱅크)을 얻었다. 2026-12-10부터 재생이 그 모드를 고른다: 키트의 fx `tokenMode`가 소환물의
  모드를 알리고(`tokenModeName`), 「몸에 두른 분노」의 채널(`ChannelingMeleeAttack`)은 fx `channel` `on` 1에 START 한 번, 첫 타부터 반복 뱅크 ON
  (큐 `loop` — `bankCue`가 뱅크의 `loop`를 읽음)을 붙들고 타격마다 HIT, `on` 0(끊김·스킬 끝)에 0.2초로 거둔다(`ON_ABILITY_END` ctrlStop).
  재발 방지: `test/local-patch-talent-sounds.test.js` 「悲叹的仆役」.
  재발 방지: 원인 제거 — 추출기가 게임 데이터의 소환물 목록을 모두 읽음(`char_audio.py data_tokens`).
  이 바뀜으로 처음 표에 들어간 적 항목 7개 가운데 여섯(우르수스 돌격자 대장 `enemy_1111_ucommd_2`, `enemy_1401_pogpro_2`, 변이된 거대 바위 거미
  `enemy_1133_harchn`·`_2`, 살카즈 후예 보급차 `enemy_1224_dsuply`·`_2`)이 공격 큐를 처음 얻었다(“모의 보물” `enemy_9038_achest`은 뱅크 없음).
- 생성: `tools/assets/skill-mode-sfx.mjs soundSet` → 매니페스트 `sfx.units[id].cues`/`sel`(Default)과 `modes[스킬].cues`/`sel`:
  큐 = `{ at: 's'|'a'|'d', u, g?, v?, p?, dl?, or?, ab?, k?, sp? }`(휘두름/타격/착탄, 소리, 믹서 그룹, 뱅크 볼륨, 재생 확률, 지연, 여러 파일, 능력, 자식, 회차).
  - 모드가 있는 스킬은 그 모드의 신호 — 뱅크도 소리 나는 투사체도 없으면 `cues: []` = **그 스킬 중 공격은 무음**(관리자 결정 (2026-10-10); 미들웨어에 대체 경로 없음 —
    사리아 S3, 마운틴 S2·S3, 첸 더 던스트릭 S2, 캐서린 S2, 스카디 더 커럽팅 하트 S1–S3 등 20개. 예전에는 Default 소리가 났다).
  - 모드 없는 스킬은 자기 능력 `ON_ABILITY_*.<skillId>`의 **모든** 하위 키(예전 고정 목록 `'' .0 .1 .2 .0.1 .1.0` 대신; 혼 S1 `.2.1`, 데겐블레허 S3
    `.1.1`/`.2`/`.extra.0`; 공격·타격 믹서 그룹만 — `abilityCues`).
  - 파일 이름 거름(`_d/_h/_s` = 스킬 모드 파일)은 큐에는 안 쓴다(신호로 Default를 정확히 알므로: 라플란드 더 데카덴차 평타 착탄 `p_imp_whtolfdrksl_d`,
    토가와 사키코 ON `_h`). 큐가 없는 유닛(추출본 없음)만 예전 역할(`attack`/`on`/`hit`)과 거름 — 그 필드는 디버그 화면·이전 경로용으로 남김.
  - 스킬 피해 착탄 `kd[스킬]`(`skillHitCues`): 스킬 프리팹 투사체의 HIT·REACH, 그다음 스킬 능력 HIT.
  - 스파인 이벤트 `spine[이벤트]`(`ON_SPINE_EVENT_TRIGGER.<id>.<이벤트>`: 마운틴 S2·S3 주먹, 파투스 `Attact_1`·`Skill_1`, 필라에 `philae_shield`).
  - 소환물: 자기 `Default` 모드(유동체는 모드 1)의 큐 + `data/tokens.json` 스킬의 시작음. 새 효과음 194개(2.4 MB, `fetch-assets --add-only`).
- 재생(`public/js/audio.js`, `audioOfficial.js cueSetOf/pickVariant/cuesAt/cueFile`): sim `'swing'`에서 자식을 고르고 START, 그 휘두름의 `'atk'`에서
  ON·BORN(같은 순간의 여러 대상 `'atk'`은 한 번), `'dmg'`에서 HIT·REACH(회차는 휘두름마다 0부터). 휘두름 없는 `'atk'`(kit 공격)은 그때 START도.
  근접(`'none'`)이면 `combat`, 원거리면 `attack`(둘 다 있을 때 — 이네스·치우바이·라플란드). 큐가 있으면 예전 역할 경로(`unit()`)는 안 탄다.
  - `'dmg'`의 공격자(sim 계약: 튜플 6번째, `docs/SIM.md`): 그 피해가 공격의 것이면(11번째 칸 공격 번호) 그 공격의 착탄(스플래시·연쇄·뒤 타격도),
    아니면 **스킬 자체 피해**(kit `dealDamage`) — 스킬 중이면 `kd[스킬]` 첫 소리(없으면 모드 착탄). `sfx.kit`으로 이미 소리 내는 kit(望·첸 더 던스트릭·
    위셔델·토가와 사키코·라플란드 더 데카덴차·르무엔·스펙터 디 언체인드)은 빼고, 공격자마다 0.12초에 한 번 [추정·자료 없음: 능력 신호가 따로 없는 키트 피해의 대체 — 지속 피해 틱은 아래 「지속 피해 틱」에서 무음].
    공격자가 없는 `'dmg'`(옛 sim)는 예전처럼 「2.5초 안에 그 대상을 겨눈 'atk'」.
    자기 자신에게 낸 유실(`Battle.loseHp`의 `source` = 본인: Mon3tr S3 `monstr_s_3[bleeding]` 0.1초 틱, 블레이즈 디 이그나이팅 스파크·스펙터 디 언체인드·카제마루·우타게 등이 치르는 체력)은 타격이 아니라 무음이다
    (2026-11-04 관리자 제보 「Mon3tr S3 타격음」: 그 틱이 스킬 자체 피해로 잡혀 모드 착탄음이 초당 약 10번 났다 — 12초에 공격 11회, 착탄음 126회. 그 버프 템플릿에는 소리 신호가 없음).
  - **HP에 안 닿은 타격** (2026-12-11, 공식 클라에서 확인): 회피·무적·취소·限伤으로 취소되거나 보호막이 다 받은 피해도 타격음이 난다. `AbilityStandard.OnCastOnTarget`은 버프와 피해보다
    먼저 HIT을 내고(거르는 것은 첫 주문만 소리 내는 능력의 둘째 주문부터뿐 — 빗나감은 안 봄), `Projectile.OnHitTarget`은 피해 결과를 보지 않고 `ON_PROJECTILE_HIT`을 낸다. 우리: 시뮬레이션의
    `'voidHit'`(`damage.js voidHitEvent`, 'dmg'와 같은 칸, 10번째 칸 `k`까지)을 `audio.js`가 'dmg'와 같은 갈래로 받는다.
    제 소리(`k`)는 그 소리가 무엇이냐로 갈린다. 능력·투사체의 HIT, 타격이 붙이는 버프의 시작음(락락 S2, 엔텔레키아 S2 — `AOEDamage`가 버프를 피해보다 먼저 붙임), 피해 노드 앞이나 피해 노드 바로 뒤 `AlwaysNext` 다음의
    PlayAudio(틴맨·유키 마코토 S3)는 취소돼도 난다. 버프 그래프에서 피해 노드 뒤의 PlayAudio(네크라스 S2·트라고디아 S2·홈바운드 S1·S2 틱)와 ON_AFTER_OUTPUT_DAMAGE(클레멘티아
    재능 1)는 안 난다 — 취소된 피해는 `Entity.ApplyModifier`가 거짓이라 목록이 거기서 멈춘다. 그 사이에 다른 노드가 있으면 뒤의 `AlwaysNext`에도 닿지 않는다(2026-12-13: 쏜즈 더 로드스타 S2
    `thorn2_s2_damage`는 피해 → `CreateEffect` → `AlwaysNext` → PlayAudio라 취소되면 소리도 없음 — `voidK: []`). 이런 `k`를 싣는 키트는 피해에 `voidK`(취소됐을 때의 소리: `null` 제 소리 없음, `[]` 무음)를 같이 적는다.
    재발 방지: `test/audio-void-hit.test.js`, `test/sim/void-hit-event.test.js`. [들어 보지 않음]
  - **나는 중인 공격** (2026-12-25, 공식: `Projectile.OnHitTarget`이 투사체마다 자기 `ON_PROJECTILE_HIT`을 냄): 엔진이 하는 공격은 번호를 갖고(`DamageInfo.attackId`), 그 번호가 사건 끝에
    실린다 — `'atk'` 12번째, `'dmg'`·`'voidHit'` 11번째, `'heal'` 8번째 칸(`docs/SIM.md`). `audio.js`는 번호마다 그 공격의 휘두름을 기억하고(`attacks`), 번호를 댄 타격은 어느 유닛에 언제 맞든 그
    공격의 HIT을 낸다. 전에는 대상과 시각으로 짐작했다: 처음에는 대상마다 마지막 공격 하나만 기억해 탄이 다른 공격에 착탄음을 뺏겼고, 번호가 없던 동안은 아래 둘이 남아 있었다.
    - 번호 없는 피해는 키트·버프의 것이라 나는 중인 탄의 착탄음을 가져가지 않는다(쉐라·클릭 S2 드론, 모피어스 S3, 리드 더 플레임 섀도우 S2 화염구 — 화염구는 이제 자기 `p_imp_firespear_d`).
      같은 순간에 그 유닛의 공격이 맞았으면 그 타격에 딸린 피해로 보아 소리가 없고, 아니면 스킬 자체 피해의 대체음이다.
    - 스킬 자체에 착탄 뱅크(`kd`)가 없으면 그 대체음은 모드 공격의 착탄음이라 남의 소리다. 그런 피해는 키트가 제 소리를 `k`로 이름 댄다(없으면 `[]`). 2026-12-26에 훑어 `[]`로 고친 것: 쉐라 S2 드론(HIT은 키트 fx `drone`이
      냄), 메커니스트 S1의 둘째~다섯째 타격, 레이즈 더 썬더브링어의 낙뢰(뱅크는 STOP뿐 — fx `lightning`), 아로마 S2의 착지 피해(`aroma_s_2`의 피해 노드라 HIT 없음). 클릭 S2 드론은
      제 HIT(`projectile_chr_cammou_funnel_s2` → `p_atk_camclickfunnel_n`)을 피해의 `k` `cammou:s2`로 낸다(취소된 타격도).
    - **아로마 S2 `river`** (2026-12-26): 스킬 프리팹의 `ActiveBuffAbility`가 자기에게 거는 버프 `aroma_s_2[audio]`의 `ON_BUFF_FINISH` PlayAudio `river` → `p_atk_bublwlfrver`(`aroma:river`). `durationKey`
      `audio_duration`이 스킬 표에 없어 `lifeTime` 1초, `_waitForCasting` 0이라 `_waitForAttackEvent`는 쓰이지 않는다 → 스킬이 시작되고 1초 뒤 한 번(fx `slippery`의 `k`). 그 전에 쓰러지면 버프가 끝나는 그때 난다
      (`Entity.OnFinish`가 버프를 끝냄; `kcut` + fx `kitHit`). 재발 방지: `test/audio-kit-moments.test.js`. [들어 보지 않음]
    - **REACH는 투사체마다 한 번** (2026-12-26, 공식 클라에서 확인: `Projectile.OnProjectileReached`가 처음 닿을 때만 `ON_PROJECTILE_REACH`를 냄): 매니페스트의 `r` 큐는 그 공격이 겨눈 대상에 맞을 때 내고,
      같은 공격이 스플래시로 맞힌 다른 유닛이나 여진에서는 다시 내지 않는다(HIT은 맞은 유닛마다 그대로). 전에는 한 번에 셋을 맞히면 셋이 겹쳐 났다: 메커니스트 S1, 메테오라이트 S1, W, 켈시 에스페란타 S2, 위디 S2,
      그레이 더 라이트닝베어러(여진 때도), 로즈몬티스 S2(여진 `projectile_chr_rosmon_s2_after_shock`은 뱅크 없음). 메커니스트 S1의 다섯 타격은 `projectile_chr_mcnist_s1` 하나가 닿은 자리에서 0.2초마다 치는
      것(`SelectorHitBehaviour` `interval`·`times`)이라 소리는 공격마다 한 번이다.
    - 0.12초 안에 이어지는 타격도 난다: 나란투야 S2의 되돌아오는 부메랑이 다른 적을 맞힐 때(전에는 `SKILL_HIT_GAP_MS`에 걸려 무음), 레싱 S2의 둘째 타격, 투척수의 여진. 여진은 규칙으로는 그 공격의
      피해가 아니라서 `attackId` 대신 화면·소리에만 쓰는 `hitOf`로 번호를 댄다(`professions.js bombarder`).
    - 버프 그래프의 피해 노드(`noCalc`: `DamageViaAttr` 따위 — 치우바이·라플란드·실버애쉬·쏜즈·프로스트리프의 모듈·재능 추가 피해)는 능력도 투사체도 아니라 HIT이 없다: 시뮬이 제 소리 없음(`[]`)으로 보낸다(`damage.js unnamedSound`).
    - 연쇄의 튕김은 쏜 유닛이 이름 댄 피해만 받는다(`chainStruck` `by`). 키트가 스스로 내는 연쇄(`op-halo2.js`)는 번호가 없어 같은 순간에 맞은 자기 탄의 소리를 쓴다.
    - 키트가 스스로 낸 번호 없는 `'atk'`(폭격 드론 따위)만 예전처럼 대상으로 짝짓는다: 이름 댄 공격자가 그 대상에 쏜 가장 오래된 것(`aimedAttacks`, 치료는 `aimedHeals`), 번호 없는 피해끼리.
    - 키트가 공격의 타격을 스스로 줄 때는 피해에 그 공격의 `attackId`(규칙이 그 번호를 보면 안 되면 `hitOf`)를 넘길 것. SkillSpec `attack.onHit`의 ctx에 `attackId`가 있다. 빠뜨린 것은 아래 훑기의 `UNNUMBERED`가 잡는다.
    재발 방지: `test/audio-shots-in-flight.test.js`, `test/sim/attack-number-events.test.js`, `test/audio-impact-sweep.test.js`(`UNNUMBERED`, `BORROWED`), `test/audio-diy-pick-sounds.test.js` 「the 打字机 sounds its own impact」. [화면 미확인]
  - **무출처 피해** (2026-12-11): 'dmg'의 공격자 칸이 null인 피해(원소 폭발·주기 피해·처형)는 능력의 HIT이 아니라서 착탄음이 없고, 다른 유닛의 공격이 곧 낼 착탄음도 가져가지 않는다(전에는 그
    대상을 겨눈 공격의 착탄음을 피해가 먼저 내고 진짜 타격은 무음이었다 — 모피어스 S2·S3이 자기 피해를 옮길 때 착탄음의 3분의 1쯤을 잃음). 예외는 제국 아틸러리 타게티어 포탄뿐(떨어지는 순간의 피해가 포탄의 HIT). 재발 방지: 같은 파일.
  - 지연 ÷ 배속: `audio.setGameSpeed(x)`가 있으면 그 값, 없으면 휘두름 → 첫 타격의 실제 간격으로 잰 값, 그것도 없으면 전투 기본 배속 2(`SnapshotBuffer` 기본값).
  - 스파인 이벤트 (2026-10-10 저녁, 2026-10-22 고침): 공식은 `SpineAnimator._OnEvent`가 이벤트 **이름**이 오디오 이벤트
    (`AnimationConsts` `OnPlayAudio`·`OnPlayAudio_1~3`)일 때만 그 이벤트의 **문자열 값**(Spine `Event.String`)을 `_PlayBattleAudio`
    (빈 문자열이면 없음)에 넘기고, 이것이 신호 `<엔티티 id>.<문자열>`로 `ON_SPINE_EVENT_TRIGGER`를 낸다(뱅크가 있는 것만 소리).
    매니페스트 `spine` 키(마운틴 `Skill_2_1`…`Skill_3_2`, 필라에 `philae_shield`, 파투스 `Attact_1`·`Skill_1`, 적 13종)는 모두 모델의 `OnPlayAudio`
    문자열 값이다(`test/audio-skill-hit-signals.test.js`가 모델 파일로 고정). 2026-10-22 전에는 이벤트 이름(`OnPlayAudio`)을 넘겨 모델이 그려진
    유닛에서는 이 소리가 하나도 나지 않았다(관리자 제보 「마운틴 S3 타격음 없음」; 모델 없는 유닛의 대체음만 났음). 우리: `render/spine.js`의
    AnimationState 리스너(`SpineActor.onEvent(이름, 문자열)`) → `render/units.js`(모델이 만들어지면 `spineEvent(id, null)`로 「이 유닛은 이벤트를 보고함」을
    먼저 알림) → `render/app.js` ctx `spineEvent`(전투 화면만, 정탐 보드·적 미리보기 제외) → `audio.spineEvent(unitId, 이름, 문자열)`. [화면 미확인] 이벤트를 보고하는 유닛은 대체음이 없고, 모델이 없는 유닛(마름모·혼잡한 저품질 필드)만
    스킬 k 중 타격마다 `Skill_<k>_<n>`을 차례로, 평소엔 `Attack_<n>`/`Attact_<n>`을 대신 낸다(유닛마다 — 예전에는 아무 이벤트 하나로 전체가 꺼졌다)
    (공식은 모델이 늘 있어 이벤트로 나므로 이 대체음은 리메이크 쪽 장치 — 시점은 타격). 적도 `spine`(신호 `battle.ON_SPINE_EVENT_TRIGGER.<적 id>.<이벤트>`, 변형 `_2`는 자기 id 먼저 — 14종).
- **재발 방지** (2026-11-04, 관리자 요청 「소리 오류 원인 파악 후 재발 방지」). 원인 셋:
  ① 피해 사건이 곧 착탄음이었다 — 공식은 능력·투사체 HIT에서 내는데 우리는 'dmg'에서 시작하고 「공격자 있는 피해 = 타격」이 기본값이라, 맞지 않는 피해가 나타날 때마다 틀렸다: 지속 피해 틱(2026-10-11), 드론 추가 피해(2026-10-29), Mon3tr S3 유실(2026-11-04).
  → sim이 그 피해가 타격이 아님을 말한다('dmg' 7번째 칸 3 = `loseHp`), `test/audio-impact-sweep.test.js`가 전 오퍼레이터 × 스킬(선발 스킬 셋 모두)을 시전까지 돌려 타격 아닌 피해의 소리와 대체 착탄(`_skillImpact`) 12초 6회 초과를 막는다. 2026-11-05 전투 시계로 바꿈: 실제 시계에서는 12게임초가 몇 밀리초로 눌려 `SKILL_HIT_GAP_MS`에 걸려 모든 경우가 2회 미만으로 세였고, 초당 10번 틱도 통과했다(되돌려 확인, 전투 시계에서는 38회로 실패). 6회를 넘는 8경우는 시험의 `REPEATED`에 적었다 — 연타 넷, 주기 피해 넷은 공식이 타격으로 내는지 안 읽음(`todo`).
  적 쪽은 `test/audio-enemy-sweep.test.js`(2026-11-05): 적 전부 × 죽지 않는 호위, 12초. 타격 아닌 피해의 소리, 피해 하나에 소리 셋 이상, 뱅크에 착탄이 있는데 무음을 막는다. 무음 9건은 `test/audio-enemy-silence-list.js`의 `todo`(공식 HIT 안 읽음). 다른 유닛·스테이지 장치·단계 전환이 있어야 나는 소리는 이 시험들로 못 본다.
  ② 공식 조건을 안 읽고 이름으로 골랐다 — 표시(「조건 자체는 안 읽음」)만 남긴 채 2026-10-10부터 선발이 늘었다. → `test/audio-cond-group-list.js`에 묶음마다 읽은 결과(평소 자식, 다른 자식을 내는 길)를 두고, 새 묶음은 시험이 멈춘다. 이번에 읽어 찾은 빠진 소리: 스와이어 디 엘리건트 위트 S2 투척, 엑시아 더 뉴 커버넌트 S3 첫 일격, 하루카 공격 없는 거품.
  ③ 시험이 「났는가」만 물었다 — `includes`는 126번 나도, 매 공격 다른 소리가 나도 통과하고, 커버리지 목록의 `played`는 파일이 매니페스트에 있다는 뜻일 뿐 그 순간에 나는지는 모른다. → 횟수·안 나야 할 소리를 함께 본다(`CONTRIBUTING.md` 6절, `diy.md` 체크리스트 「소리」).
- **스킬 중 바뀌는 모드** (2026-10-29, 공식 클라 + EN 클라 버프 템플릿): 스킬이 도는 중에 버프가 모드를 한 번 더 바꾸면 그 뒤 공격은 그 모드의 신호다 —
  위셔델 S2 과부하(`wisdel_s_2[overload_start]` → 모드 2 `S2_Overload`: ON `attack.2` `p_atk_dkmrcaygnfrh_h`, 착탄은 S2와 같은 투사체 `_h`),
  울피아누스 S3 닻 뒤(`ulpia_s3_switch_mode[born]`: 닻 자리에서 다시 태어날 때 — 옮겨 가든 제자리든 — 모드 3 `S3_Respawn_A`: START `attack.3`
  `p_atk_wtrbatnchr`·HIT `p_imp_wtrbatnchr`, Battle_P_SAtk/SImp; 모드 2 `S3`의 `attack.2`는 평타와 같은 `_n`). 표 `shared/skill-modes.js
  SKILL_SUB_MODES`(오퍼레이터 → sim fx 종류 → 모드 이름: 'wisdelOverload'·'anchor') → 생성 `modes[스킬].sub[fx] = { cues, sel? }` → 재생: 그 스킬 중
  그 fx가 오면 스킬이 끝날 때까지 `cueSetOf(entry, 스킬, sub)`. sim 이벤트는 그대로(golden 무변화). 확인: `test/audio-skill-end-modes.test.js`. [화면 미확인]
  2026-11-03: 같은 스킬의 형제 시전 모드도(비비아나 S3 두 번째부터 `S3_1` → `S3_2`, fx `vvanaS3Later` — 아래 「버프·커스텀 트리거 소리」 비비아나 줄).
  2026-11-03: 벨로네 S3(`S3` → `S3_Resapwn`)·Mon3tr S3(`S3` → `S3_Reborn`)는 첫 【이동】 fx `teleport`부터 — 이름이 맞는 모드 `S3`가 그 스킬의 공격
  모드가 아니다(아래 「버프·커스텀 트리거 소리」 「선발 벨로네·비이·지마 더 레이징 타이드·Mon3tr」).
- 묶음 E(2026-10-29, 「모드 공격 뱅크 미사용」 7명) 중 할 것 없음: 이그제큐터 디 엑스 포에데레 `attack.4`(S3_End — 이 모드 기물은 S2), 그의
  `ON_BUFF_START.excu2_multi_attack[audio]`/`[s3][audio]`(그 버프 키를 만드는 곳이 EN 클라 캐릭터·스킬 프리팹·버프 템플릿 어디에도 없음 — 재능 추가 사격은
  `T.1` `p_atk_shotgunxdouble`로 이미 남, 아래 「재능·소환물 능력 소리」), 미니멀리스트 `attack.1`(`_d`: 그녀의 `_modes`는 Default 하나이고 그 신호는
  `.attack` — `attack.1`을 내는 모드·자식이 없음; S2는 자기 능력 `skchr_malist_2` `_h`), 엑시아 더 뉴 커버넌트 `attack.5.Burst`(S1을 손으로 끌 때의 일제 사격 — 아래 「선발 소리 뱅크 커버리지」),
  혼 `attack.1.Burst.*`(아래).
- 혼 S2 `Full Burst`(`attack.1.Burst.1–3`)는 **수동으로 끌 때** 남은 탄을 모두 쏘는 능력이다(skill_table skchr_horn_2: 「主动关闭时发射剩余全部弹药」) —
  卫戍协议 자동 전투에는 수동 종료가 없어(`ON_SKILL_SPECIAL_POINT`와 같은 이유) 안 낸다.
- 안 한 것: 재능 투사체(재능 능력·스킬 투사체 BORN·소환물 모드는 아래 「재능·소환물 능력 소리」, 2026-10-11), 아래 「버프·커스텀 트리거 소리」의 「안 한 것」. `ON_SKILL_SPECIAL_POINT`는 수동으로 스킬을 끊을 때(`CastSkillWithLimitTimes.DiscardRemainingCountInternal` —
  `_canDiscardRemainingCount`, 그 밖에 `CastSkillWithSuspendable.TriggerSpecialAudioSignal`·`ToggleSkillWithEndAnimation.PlayBeginEffectAndAudio`)라
  卫戍协议에는 그 순간이 없다 — 안 낸다. 우리 sim의 영주(치우바이·라플란드 등)는 항상 원거리로 쏴서 근접 `combat` 소리는 실제로는 거의 안 난다(sim 쪽).
- 확인: `test/local-patch-attack-signals.test.js` 13개(추출값, 공식 audio_data 위 `soundSet`, 매니페스트, 재생: 휘두름/타격/착탄·지연·근접·원거리·무음 모드·
  스파인·공격자 계약·적 스킬, 실제 매치 경로 애쉬락 START가 타격보다 먼저) + 2026-10-10 저녁 10개(유닛별 스파인 대체음·렌더 연결(소스)·적 스파인,
  적 모드, 버프·커스텀 트리거). [브라우저 미확인 — 마운틴 S2·S3 주먹, 파투스 평타 장전음이 실제 클립 이벤트에서 나는지 들어 볼 것]
  FirstSucceed 묶음(2026-11-01): `test/audio-first-succeed-group.test.js` 6개(추출값 셋, `soundSet`·매니페스트, `pickVariant`, 토스카·르무엔 S2 재생,
  시뮬레이션의 토스카 휘두름 신호 → 재생).

### 기물 오퍼레이터의 남은 재능·스킬 소리 (2027-01-01, 공식 클라에서 확인 — 프리팹·버프 템플릿)
- 이은 것: 이네스 재능 1 속박(`ines:t1`, 적마다 한 번), 위 S3 불의 장벽이 투사체를 없앨 때마다(`yu:s3block`), 프라마닉스 더 프레리타 재능 2로 쓰러짐을 버틸 때(`sbell2:t2`), 비비아나 S3
  시작(시작 클립 뒤, 두 번째부터 `vvana:s3later`)과 재능 2 보호막(`vvana:t2`), 시데로카 S1(`sidero:s1` — 신호는 스킬 id가 아니라 `overridePrefabKey`), 인디고 저장(`indigo:charge`, 스킬 중 `indigo:chargeS`
  — `MultiChargeRangedAttack.OnCastStart`, 프로필 `storeK`), 이그제큐터 S2의 재장전(`excu:s2end` — `AbilityStandard.OnCastEnd`의 ON_ABILITY_END, 프로필 `endK`가 `'swing'`에 `[키, 공격 길이]`로 실음).
- 공격이 제 길이보다 먼저 끝나면(2027-01-01, 공식 클라에서 확인): `AbilityStandard.OnCastEnd`는 끝난 까닭을 묻지 않고 ON_ABILITY_END를 낸다. 그래서 기절·빙결 같은 끊김, 스킬 시전, 쓰러짐·퇴각(`AttackState.OnExit`이
  `InterruptIfNot`)이면 **끊긴 순간** 난다. 스킬이 끝나 모드가 바뀌면 안 난다: 이그제큐터 S2의 공격은 `_interruptAbilityOnDetach`가 꺼져 있어 `CleanupForNextCast`만 돈다. sim `ai.js cutEndSound`가
  `['swingCut', id, 키, 1 | 0]`을 보내고(끝까지 간 공격은 안 보냄), `audio.js`가 미뤄 둔 소리를 거두고 1이면 바로 낸다.
- 티폰 S3의 `typhon:s3finish`(ON_ABILITY_ATTACK_FINISH)는 반대로, 타격 뒤에 끊긴 공격에서는 안 난다: `OnCastEnd`가 그 신호를 내는 `OnAttackFinished`의 등록을 푼다.
- `ON_BUFF_SHOW_EFFECT`는 `Entity.AddBuffEffect`가 이펙트를 새로 만들 때만 낸다: 이미 끝난 버프(속박 면역 적의 이네스 속박)와 같은 이펙트가 이미 있는 버프(비비아나 보호막 둘째 겹)는 소리가 없다.
- 이미 이어져 있던 것: 첸 더 던스트릭 회피(`chen3:t2evade`), 필라에 S2 피격 폭발(`philae:aoe`·`philae:aoehit`).
- 할 것 없음: 실버애쉬 더 레인프로스트 S1 방패(이 모드는 S2·S3; S2의 같은 버프는 `_createDeckBuff`가 꺼짐)와 `svash2_s_3[cost_reduce_hand]`(내는 곳이 EN 클라에 없음), 산크타 믹사파라토 S2 버팀(기물은 S3),
  프로방스 `projectile_prove_crossbow`·블루포이즌 `projectile_crossbow_bluep`(쏘는 프리팹이 없음 — 둘 다 `projectile_prove`·`projectile_bluep`를 쏨).
- 재발 방지: `test/audio-buff-trigger-sounds.test.js`. [들어 보지 않음]

### 대문자 신호와 이펙트의 소리 부품 (2027-01-01, 공식 클라에서 확인 — 프리팹·버프 템플릿·이펙트 프리팹)
- 뱅크 이름의 낱말은 대소문자를 가리지 않고 맞춘다(`test/helpers/audio-sweep.js asWord`, `link_sheet.py word`): 공식 신호 일부가 대문자다(`ON_VVANA_S3`, `WISDEL_T_BOMB`). 그동안 선발 뱅크 9개가 커버리지·도달 시험에서 빠졌다.
- `link_sheet.py`는 오퍼레이터의 이펙트 번들(`battle/prefabs/effects/<코드네임>.ab`)도 읽는다: 신호를 내는 곳이 이펙트의 `OnPlayAudioPlayer`뿐인 뱅크를 「내는 곳 없음」으로 적고 있었다. EN 이펙트 번들 전수(뱅크 있는 신호 59개)에서 이 모드에 나오는데 안 이어졌던 것은 위셔델 S3·하루카 S3·눈의 아이 셋이다.
- 이은 것: 비비아나 S1 차지 모드가 켜질 때(`vvana:s1charge`), 위셔델 S3 포탄이 멈출 때, 하루카 S3 띄우기가 끝날 때, 눈의 아이가 고지대에 부딪힐 때, 엔텔레키아 S3 촛불이 나타날 때(적 `enemy_5601_entlec`의 상시 버프 둘: `etlchi:candle`·`etlchi:candleLine`),
  락락 S2의 풀린 드론이 맞힐 때마다 0.6초 뒤(`TriggerAudioSignalBehaviour`, `rockr:funnelEnd` [추정·엔진: 능력 재생 속도는 1로 봄 — 쉐라 S2와 같음]), 스노우헌터 재능 1의 리프트 클라우드비스트가 닿을 때(`snhunt:beast`).
- 안 나는 것: 엔텔레키아 `etlchi_skill_03_ghosting_02` — 같은 이름의 이펙트에 소리 부품이 없고 그 신호를 내는 템플릿·프리팹도 없다.
- 스노우헌터 재능 1: 리프트 클라우드비스트 투사체는 이동이 없고 수명 0.1초 뒤 대상을 맞힌다(`_alwaysHitTraceTargetInTheEnd`). 그래서 냉기·피해·소리는 보낸 0.1초 뒤이고(그 사이 쓰러진 적은 안 맞음, 공격력은 보낼 때 값), 이펙트는 보낼 때 나온다.
  스킬 2의 명중 이펙트 `snhunt_skill_02_hit`은 두 발이 각각 맞을 때 나온다(전에는 리프트 클라우드비스트의 피해가 먼저 가져갔다). [화면 미확인]
- 재발 방지: `test/audio-bank-coverage.test.js`·`test/audio-pick-reach.test.js`(대문자 뱅크), `test/audio-buff-trigger-sounds.test.js`. [들어 보지 않음]

## 키트가 사건에 싣는 소리 키 (2026-12-03, 관리자 결정 2026-12-02 「한 사실은 한 곳에」)

- 꼴: 효과 사건(`b.ev` `['fx', kind, x, y, extra]`)의 `extra.k`가 그 사건이 내는 `sfx.kit` 키 — 키 하나, 또는 나는 차례대로 든 키
  목록(스킬이 터지는 소리 → 그 착탄). 어느 스킬의 어느 순간인지는 그 사건을 보내는 키트가 정하고, `public/js/audio.js kitKeys`는
  실린 키만 읽는다(유닛의 charId·스킬 순번으로 고르지 않음). `kitHit` 사건(그릴 것 없이 소리·순간만)의 `k`도 같은 필드 — 뱅크가
  없는 순간 이름(`cqbw:mineArm` 등, 렌더러의 `render/fx/kitofficial.js` `kitHit`이 읽음)이면 소리는 없다. 같은 사건의 남은 소리
  (`kitHitKey` — 적·맹약·막기)는 그 뒤에 난다. 맞은 적마다(갈래·잠든 적마다) 한 번 나는 소리는 `extra.kn`(`n`번, 뱅크 상한까지 — `kitEachKey`;
  사건의 `n`이 다른 뜻이면 수는 `kc` — `kitEachCount`, 魔王 `motes`).
  그 순간보다 늦게 나는 소리는 목록 칸을 `[키, 초]`로 싣는다(`kitSteps`: 프리팹의 `_preDelay`, 장판이 닿는 때 — 그 순간을 아는 것이
  키트라서 — 골든글로우 자폭의 STOP도 2026-12-04부터 이 꼴, 키에 붙은 지연 표 `KIT_SOUND_DELAY`는 지움). `clemnt:s3reach`의 낙하(그녀의 죽음이 끊는 소리)는 `audio.js`에 남는다.
  효과 사건이 아닌 사건은 `extra`가 없으므로 같은 값(키 하나·목록·`[키, 초]` — `server/sim/damage.js SoundKeys`)을 **사건마다 정해진 맨 끝 칸**에
  싣고 `audio.js soundSteps`가 읽는다(2026-12-10; 그 앞의 빈 칸은 null / 0, 표시 칸이라 골든은 안 움직임, 칸의 정의는 `docs/SIM.md`):
  - `'swing'` 11번째 · `'atk'` 9번째 = 그 공격이 다른 능력일 때(`signal`이 있을 때) 그 능력의 소리 — 평타 큐 **대신** 난다(빈 목록 `[]` = 소리 없는
    능력). `signal` 없이 실리면(`'atk'`만) 평타 큐와 **함께** 난다. 싣는 곳: 훅 `swing`의 `k`(시작)·`strikeK`(타격), `forceAttack(…, { signal, k })`,
    프로필의 `strikeK`(키트 `trait`, 스킬은 `attack: { strikeK }`로 바꾸거나 null로 끔).
  - `'dmg'` 10번째 = 그 피해 자신이 내는 소리 — DamageInfo의 `k`(버프가 대상에 내는 PlayAudio, 재능 능력의 둘째 타격). 풀어 놓지 않은 드론의 추가
    피해는 프로필의 `funnelK`(키트 `trait`; 다른 드론을 쓰는 스킬 모드는 `attack: { funnelK }`). 공격 착탄음은 그대로 따로 난다(드론·지속 피해 틱은 전처럼
    착탄음 없음; 재능 능력의 둘째 타격도 착탄음 없음).
    제 소리가 있는 피해는 스킬의 착탄음(`kd`, 그 피해를 대신하던 소리)을 내지 않는다. **빈 목록 `[]` = 소리 없는 피해**: 버프의 피해(공식에 HIT 신호 없음)나 키트의 효과
    사건이 소리를 내는 투사체의 피해 — 공격 착탄음도 내지 않고 그 공격의 착탄으로 세지도 않는다. 맹약(`bond:…`)·아이템(`'item'`) 태그의 피해는 `damage.js`가 `[]`로 싣는다.
    `'skill'` = 쏜 스킬이 이미 끝났지만 그 스킬의 HIT인 피해. 키트가 적지 않아도 `damage.js unnamedSound`가 싣는다(2026-12-10): 아군의 `isSkill` 피해가 제 소리(`k`)도
    지속 피해도 아니고 그 유닛의 스킬이 꺼져 있을 때. 공식은 투사체가 맞는 순간 `Projectile.OnHitTarget`이 HIT을 내고 쏜 유닛의 스킬이 도는지는 보지 않는다(공식 클라에서 확인).
    그래서 **HIT이 아닌 스킬 피해(버프 피해, REACH만 있는 투사체)는 키트가 `k: []`를 적어야 한다** — 안 적으면 스킬 중에도 끝난 뒤에도 스킬 착탄음이 난다.
  - 프로필 칸(키트 `trait`, 스킬은 `attack`; 값이나 함수 `(battle, unit, prof)` — 그 순간에 물음, `damage.js soundsOf`): `swingK`(휘두름, `'swing'` 11번째 — `signal`이 없으면
    시작 큐와 함께), `strikeK`(타격), `hitK`(쏜 대상에 닿을 때 한 번, `[]`면 그 공격의 모든 피해가 무음), `healK`(`'heal'` 7번째 — 늦게 나는 것은 치료한 유닛의 다음 형태 전환이나
    죽음에 끊김), `deployK`(`'deploy'` 5번째, 배치음과 함께). 스킬 spec 칸(값이나 `(ctx)` 함수): `startK`(`'skill'` 켜짐 6번째)·`endK`(꺼짐 6번째, onEnd보다 먼저 물음 — `reason`
    `'death'`이면 안 낼지는 키트가 정함). 버프의 `k`(`addBuff`·`applyStatus`)는 `'status'` 7번째. `attack`이 없는 스킬에 소리를 싣자고 `attack`을 새로 만들지 말 것(전투가 바뀜) — `trait`의
    함수가 스킬을 보고 고른다(혼·락락).
  `kcut: 1`인 사건의 아직 안 난 소리는 그 사건 `id` 유닛의 다음 형태 전환(`substitute`·`persona`·`swap`·`dollEnd`)이나 죽음에 끊긴다
  (유닛의 `kitHeld`; 结城理 — 공식은 그 모드·이펙트가 사라지면 소리 부품도 사라짐).
  `khold: [키, 초, 페이드]`는 형태 전환 사건(`substitute`·`persona`·`swap`·`dollEnd`)이 싣는, 끊을 수 있는 긴 소리 하나다(스펙터 디 언체인드): 그 초 뒤에 시작해 다음 형태 전환이나 죽음에 그 페이드로 끊긴다(`audio.js _formHold`).
- 옮긴 것(키트가 `k`를 실음): 望 바둑돌 터짐(시작음 → S2·S3 착탄)·첫 연결·跟子 착지(`op-wang.js stoneSounds`), 引星棘刺 S2·S3,
  塔露拉 장판·簇火, 克里斯汀 S2 착지(키트의 `kitHit`), 赤刃明霄陈 S2·T2, 维什戴尔 S2·폭탄·魂灵之影(ON → HIT),
  涤火杰西卡 S3, 蕾缪安 S2 저격·S3 표식·첫 포탄·착탄, 克莱门莎 S2·S3, 焰影苇草 S3, 冻河 S2·S3, 澄闪 T1 폭발, 凯尔希·思衡托 S3,
  本能的召唤 유인, 予愿安洁莉娜 S2·S3 — 예전 `audio.js kitHitKey`·`kitStartKey`의 charId 갈래(`kitStartKey`는 없어짐).
  둘째 묶음(2026-12-03): 丰川祥子 음표 착탄·탄생(`op-oblvns.js noteSound`), 드론 — 락락(과부하면 `rockr:funnelo`)·耶拉(Funnel_0만)·
  澄闪(장착 스킬의 `gdglow:s<n>`)·荒芜拉普兰德 S3(잠금 타격·순항 펄스·표식 `droneLock`), 新约能天使 폭격 착탄, 协律 S2 음파,
  `aoe` — 실버애쉬 더 레인프로스트 S2 베기(그 자신 `svash2:s2`, 대기 오퍼 재배치 `svash2:range`)·菲莱 S2·风丸 折纸生花(그녀·<替身>)·
  铁钳号·原型机 착탄·遥 S2·怒潮凛冬 高台·S3 망치(`headb2:s3hit<n>`)·莉赛尔 S2·米特姆 S1, 米特姆 樱桃三号(S2 형태·되돌아옴),
  罗贝塔 기계 가동, 可露希尔 S1 보호막·指挥中心 战术点形态, 뮤엘시스 流形 쓰러짐·일어섬, 魔王 微尘 닿음(`moteHitKey`), 歌蕾蒂娅 S3 회오리.
  `kitHitKey`에는 적(帝国炮火先兆者·가상적)·맹약(叙拉古)·막기(`parry`) 갈래만 남았다.
  셋째 묶음(2026-12-03): 예전 `signalFxKey` 갈래 전부 — 혼 S2·S3·락락·塔露拉 S3 과부하(`overload`), 위셔델 S2 과부하, 티티 S3
  깨움(적), 真言 T2 표식·S3 넘침, 遥 거품·S3 띄움, 逻各斯 S1 처형·T1 착탄, 贝洛内 S3 두 번째 이동·귀환, Mon3tr S3 이동·귀환,
  维伊 저장(전환이면 `veen:merge`), 黑键 저장(돌고 있는 S1·S3 모드의 것, 아니면 기본), 黍 T1 새 칸·S3 되돌림, 老鲤 S2 터짐·T2,
  涤火杰西卡 방향 전환, 琳琅诗怀雅 S1 치유 시작·착탄·S2 던짐, 新约能天使 S3 첫 포격, 刺玫 S2 반격, 蕾缪安 S2 조준·저격(ON)·S3 첫
  잠금, 佩佩 S3(`pepeHitKey`), 뮤엘시스 流形 근접·원거리 전환·S3 끌어당김, 그리고 상태를 기억하던 넷: 卡涅利安 충전 단계
  (`op-billro.js billroChargeKey`, `unit.mem.billroStage`), 灵知·流明 S2 충전 단계(`kits/shared/tier1.js chargeStageKey`,
  `unit.mem.chargeStage`), 蕾缪安 S3 적마다 한 번(적의 `mem.lemuenS3Heard` — 공식은 적에게 붙는 버프 `lemuen_s3_audio_triggered`라
  키트가 가짐), 圣聆初雪 눈 칸 이펙트 구간(`op-sbell2.js flush`, `unit.mem.snowBand`; 세 상태 모두 배치마다 비움 — 공식 버프·이펙트가
  떠날 때 지워지는 것과 같음). `aoeHitKey`(菲莱 S2·斥罪 S2·대기 오퍼의 실버애쉬 더 레인프로스트 S2 베기)는 사건의 `kn`
  (`audio.js kitEachKey`). `signalFxKey`·`aoeHitKey`·`snowRefreshed`·`billroChargeKey`·`chargeStageKey`는 `audio.js`에서 없어졌다.
  넷째 묶음(2026-12-03): 사건 처리 안의 오퍼레이터 줄 — 缇缇 S3 깨움이 잠재운 적마다(`wake`의 `kn`, 잠재운 뒤 `n`을 채움),
  荒芜拉普兰德 S3 늑대 풀림(`drones`의 `k`, 늑대마다), 塔露拉 S3 파도의 갈래마다 簇火(`oxiWave`의 `kn`), 溯光星源 S3 새로 묶인 적마다
  (`link`의 `k` — 이번 스킬에서 들은 적은 `unit.mem.haloHeard`, 스킬 시작에 비움; 예전 audio 기록 `haloLinked`와 같음), 引星棘刺 S3
  장판이 닿을 때(`seaArea`의 `[키, delay]`), 予愿安洁莉娜 S2 활공 복귀(`dash`의 `[aglna2:s2begin, aglGlideBack(…)]`, 아래 「안젤리나 더 멜로우 위시」), 本能的召唤 떠남(`aoe`
  phatm2:call — Boom·boom_start `k`, boom_hit `kn`), 澄闪·耶拉 드론 뒤 0.6 초 소리(`drone`의 `[…end, 0.6]`). `haloLinkCount`는
  `audio.js`에서 없어졌다.
  다섯째 묶음(2026-12-03): 魔王 微尘 돌아옴(`op-cetsyr.js announce` — 같은 투사체들의 지난 `motes`에 없던 수를 `kc`(스킬의 시작·끝에 새로 생긴 것은 세지 않음), 그때 스킬의
  투사체 `cetsyr:ready`/`ready1`/`ready2`를 `kn`; 배치마다 새로 — 예전 audio 기록과 같음), 结城理 교체·총공격·S3 오르페우스 교체·치료
  (`op-makoto.js SWITCH_SOUNDS`·`ALLOUT_SOUNDS`·`ORPHEUS_SOUNDS`, `kitHit` `['makoto:heal', ['makoto:s3heal', 0.5]]` — 렌더러는 목록의 첫 칸을
  순간으로 읽음; 교체 사건은 `professions.js`가 내므로 `dollSwap` 훅이 그 사건의 payload `fx`를 넘기고 키트가 `k`·`kcut`을 얹음),
  淬羽赫默 S3 不死(`undying`의 `k`), 机械师 S2 屏障 깨짐(S2 중일 때만 `k`)·S3 돌진(`charge`·착지 `aoe`의 `k` — 위·아래로 오른쪽을 보면
  둘 다 없음)·십자(`[mcnist:s3hit, X6_DELAY]`). `cetsyrMoteReadyKey`·`motesBack`·`makotoSounds`·`mcnistChargeSounds`와 `seasonSounds`의
  오퍼레이터 갈래는 `audio.js`에서 없어졌다.
  여섯째 묶음(2026-12-10, 피해·공격 사건): 풀어 놓지 않은 드론 — 쉐라·락락·골든글로우·라플란드 더 데카덴차(S1 모드는 `whitw2:funnelS1`)의 `funnelK`,
  대상에 나는 버프 소리 — 클레멘티아 재능 1·트라고디아 S2 「본능의 부름」 틱·쏜즈 더 로드스타 S2 틱·홈바운드 S1·S2 틱(`hbound_s_2[buff]`는 PlayAudio
  없음)·틴맨 틱·유키 마코토 S2 처형과 S3 약점 타격의 DamageInfo `k`, 다른 능력인 공격 — 크루스 더 킨 글린트 「中的」(`k`·`strikeK`)·무스 연격(`strikeK`,
  둘째 타격은 `'dmg'` `k`)·이그제큐터 디 엑스 포에데레(`forceAttack` `k`)·토가와 사키코 지속 공격(`[]`), 함께 나는 소리 — 르무엔 공격 끝(`strikeK`).
  `FUNNEL_HIT_KEYS`·`FUNNEL_SKILL_HIT_KEYS`·`MOMENT_SOUNDS`·`TALENT_ATTACK_KEYS`·`TALENT_SWING_KEYS`·`strikeAfterKey`·`dotTickKey`는 `audio.js`에서
  없어졌다. 드론 소리는 이제 쏜 때의 모드를 따른다(전에는 닿은 때 스킬이 켜져 있는지로 골라, 스킬 시작·끝에 걸친 드론이 다른 모드의 소리를 냈다).
  모피어스(2026-12-03, 처음부터 이 꼴): 칼튼 겹침 `grow`의 `morphs:upgrade`(새로 겹칠 때만), 악몽 시작 `kitHit` `morphs:nightmare`, 깸 `aoe`의
  `morphs:wake`, 재능 2 돌진 `kitHit` `morphs:rush`(BORN)·`morphs:rushHit`(HIT) — `op-morphs.js`, 근거는 diy.md 「선발 추가 모피어스」 이펙트·소리 잇기 줄.
  일곱째 묶음(2026-12-10, 스킬 끝·상태·표시·남은 공격 표): `ATTACK_FINISH_SOUNDS`(민트·로베르타 S2 `endK`)·`STATUS_SOUNDS`·`SOURCE_STATUS_SOUNDS`(토스카·가상적: 경안·안젤리나 더
  멜로우 위시 S2의 버프 `k`)·`signalAttackKey`(혼 S2·S3·락락 S2·실버애쉬 더 레인프로스트 S3·위셔델 S3·벨로네 S2)·`strikeImpactKey`(미니멀리스트 S2 둘째 발·위셔델 S1)·`KIT_SOUND_DEF`·
  `KIT_PROJECTILE_DEF`·`SKILL_DAMAGE_KEYS`(키트의 피해마다 `k` — `[]`, 엔텔레키아 S2는 `etlchi:s2`)·`LANDS_AFTER_SKILL`(`'skill'`)·`MAKOTO_S1_HEAL_AT`·`mlyssS3Range`와 스킬 시작·배치
  순간의 charId 줄(안젤리나 더 멜로우 위시·실버애쉬 더 레인프로스트·스테인리스·뮤엘시스·락락·에벤홀츠)은 `audio.js`에서 없어졌다. 소리가 바뀐 곳(전·후 재생을 모든 선발·기물 × 스킬 20초로 비교):
  공격과 같은 순간(0.1초 안)에 든 버프·드론·여진 피해가 공격의 스플래시로 세어져 공격 착탄음을 한 번 더 내던 것이 없어짐(티티·리드 더 플레임 섀도우 S3·위셔델·라플란드 더 데카덴차
  S3·르무엔 S3·프라마닉스 더 프레리타 S3 등 — 버프 피해에는 HIT이 없음), 락락 S2의 착탄음이 드론 피해가 아니라 자기 탄이 닿을 때 남, 엔텔레키아 S2 피낫이 맞은 적마다 남(뱅크 상한까지 — 전에는
  0.12초에 한 번). 맹약·아이템 피해가 소유자의 스킬 착탄음을 내던 것도 없어짐. [들어 보지 않음]
  여덟째 묶음(2026-12-10, 스킬이 끝난 뒤 닿는 피해 — 스킬·투사체 프리팹과 공식 뱅크로 하나씩 봄): 이제 남 — 패신저 S3 폭풍(`projectile_chr_pasngr_s3` HIT), 데겐블레허 S3 마무리,
  비이 S3 튕김(`projectile_chr_veen_s3` HIT, 그 피해는 `isSkill`이 아니라 키트가 `'skill'`), 벨로네 S1·메커니스트 S1·나란투야 S2·켈시 에스페란타 S2의 끝에 걸친 타격. HIT 뱅크가 없어
  `k: []` — 민트 S2 끝 폭발(`FinalAttack`), 텍사스 디 오메르토사 S3 등장(`AppearSwordRain`), 리프레사 S2·그레이 더 라이트닝베어러 S2(REACH·틱은 키트 사건이 냄), 엑시아 더 뉴 커버넌트
  폭격과 로고스 재능 1(같은 순간의 사건이 이미 냄 — 전에는 스킬 중 스킬 착탄음이 겹쳐 났다). 같이 고친 것: 글래디아 S3은 소용돌이 타격 `glady:s3hit`(`…_glady_s3_2` HIT)·끝 그물
  `glady:s3net`(`…_s3_3` HIT, 맞은 적마다)로 갈리고 모듈의 끌림 피해는 무음(전에는 셋 다 그물 소리), 데겐블레허 S3은 베기 `blkkgt:s3hit`(`skchr_blkkgt_3.1.1` HIT)·끌기 `blkkgt:s3pull`
  (`projectile_chr_blkkgt_s3` HIT)·마무리 `blkkgt:s3end`(`…_s3[end]` HIT)(전에는 전부 끌기 소리), 산탈라 S2 고드름의 REACH `sntlla:s2`는 떨어지는 순간이 아니라 쏘는 순간(투사체가 바로 칸에 닿고
  `_delayTime` 0.6초 뒤 멈춤). [들어 보지 않음] 재발 방지: `test/audio-skill-projectiles.test.js` 「a skill's hit landing after the skill has ended still sounds its HIT」, 너무 많이 나는 쪽은 `test/audio-impact-sweep.test.js`.
- `audio.js`에 남은 def 표는 적·형태(모드)·뱅크가 없는 유닛의 것(`enemyBuffSounds` 등) — 오퍼레이터 소리를 charId로 고르는 표는 없음.
- 재발 방지: 원인 제거 — 옮긴 사건은 키트가 키를 싣고 `audio.js kitKeys` 하나가 읽음(`test/local-patch-diy.test.js` 「望 S3 天下劫
  (ammo)」가 실제 바둑돌 사건의 `k`를, `test/audio-cue-links.test.js` 「the kits' events carry their sound keys in a battle」가 드론·
  폭격·베기 등의 `k`를 실제 전투에서 봄; 그 판이 못 만드는 菲莱·协律·歌蕾蒂娅·可露希尔·뮤엘시스·米特姆 S1·罗贝塔는
  `test/render/kit-event-fx.test.js` 「the kits send what the rules read」가 키트 소스를 읽음; 셋째 묶음은 `test/audio-cue-links.test.js`
  「the kits' events carry their buff and trigger sound keys in a battle」·「圣聆初雪's snow events」, 卡涅利安·灵知는
  `test/audio-skill-hit-signals.test.js`의 실제 매치 경로, 그 판이 못 만드는 贝洛内·Mon3tr·黍·新约能天使 S3·流明 등은 같은 소스 읽기;
  넷째 묶음은 같은 「buff and trigger」 시험(늑대·耶拉·澄闪·塔露拉·予愿安洁莉娜·溯光星源·缇缇), 引星棘刺 장판은
  `test/audio-skill-projectiles.test.js`의 실제 판, 本能的召唤 떠남은 `test/render/kit-event-fx.test.js` 소스 읽기; 다섯째 묶음은
  `test/audio-buff-trigger-sounds.test.js` 「魔王's 'motes' carry `kn` / `kc`」 실제 판, `test/audio-makoto-sounds.test.js`의 세 전투
  (교체·총공격·치료의 키와 지연), `test/content/op_slent2.test.js`·`op_mcnist.test.js`의 사건 `k`; 모피어스는 `test/content/op_morphs.test.js`의 사건 `k`;
  여섯째 묶음은 `test/audio-cue-links.test.js` 「the kits' swings, attacks and hits carry their sound keys in a battle」·무스 연격·홈바운드 실제 판,
  라플란드 더 데카덴차 S1 드론은 `test/content/kits_alt_t6.test.js`, 유키 마코토는 `test/audio-makoto-sounds.test.js`의 실제 판).

## 키트 소리 키의 여러 파일·볼륨 (2026-12-14, 공식 `audio_data.json` 뱅크 값)

- 공식: 뱅크는 울릴 때마다 `sounds[]` 중 하나를 가중치로 고르고(`SoundFXBank._GenerateWeightedRandomSound`), 그 소리의 볼륨으로 낸다(믹서 그룹 게인 ×
  뱅크 볼륨 — 위 「스킬 모드 효과음·믹서 볼륨」). 키트 키도 같은 뱅크다.
- 전에는 `sfx.kit[키]`가 파일 하나였다: `plan.mjs soundLeaf`의 여러 경로는 받기 실패 때의 대안(`alts`)이라 첫 파일만 남았고(키 412개 중 여러 파일 뱅크는
  레이즈 더 썬더브링어(가드, `char_1043_leizi2`) 낙뢰 `leizi2:thunder` = `ON_PROJECTILE_STOP.projectile_char_leizi2_t_1`의 `_ls`·`_lb` 50·50 하나 — `_ls`만 났다),
  `audio.js _kitSound`는 그룹 게인만 써서 뱅크 볼륨이 1이 아닌 키 14개(그레이 더 라이트닝베어러 S2 시작 2.5, 페넌스 S2 타격 0.5 등)가 공식과 다른 크기로 났다.
- 지금: `tools/assets/kit-sfx.mjs kitHitOr`가 여러 파일 뱅크의 키를 매니페스트 `sfx.kitOr[키]`(`skill-mode-sfx.mjs bankOr` — 큐의 `or`·`skillOr`와 같은 꼴
  `[{ u, w, v?, dl? }]`)에, `kitHitVolumes`가 파일 하나인 키의 볼륨(1이 아닐 때)을 `sfx.kitVol[키]`에 싣는다. `audio.js _kitFile`이 `_kitSound`·`_dollSwitch`에서
  `kitOr`가 있으면 울릴 때마다 `cueFile`로 하나를 고르고(그 파일의 볼륨·제 뱅크 값 `pl`), 없으면 `sfx.kit[키]`와 `kitVol`. 동시 상한 목록은 키 하나(`kit:<키>`) —
  한 뱅크의 파일들은 한 목록. `sfx.kit[키]`는 첫 파일 그대로(디버그 화면 등 키가 있는지만 보는 곳). `kitOr` 파일의 `pl`은 `PLAY_SITES`에 있다. [들어 보지 않음]
- 재발 방지: `test/audio-kit-bank-files.test.js`(공식 표의 모든 키트 뱅크 ↔ `kitOr`·`kitVol` 훑기 + 관리자 경로 낙뢰 `_ls`/`_lb`·볼륨),
  `test/audio-bank-site-play.test.js`(`kitOr`의 `pl` 자리).

## 재능·소환물 능력 소리 (2026-10-11, 클라 신호 규칙 + EN 클라 버프 템플릿; 관리자 결정 「공식이랑 동일하게」)
- 공식: 재능도 자기 능력이다 — 신호 `<charId>.T.<n>`(`UnitMode.GenerateSignalId`), START = 능력 시작(`AbilityStandard.OnCastStart`),
  ON = 판정 순간. 스킬 프리팹의 투사체는 발사 순간 `ON_PROJECTILE_BORN.<키>`. 소환물도 자기 프리팹 `_modes`의 신호(위 「공격 소리 신호」). 뱅크는 zh_CN
  `audio_data.json`. 소리는 `sfx.kit` 키(`tools/assets/kit-sfx.mjs`), 소환물 모드는 매니페스트 `sfx.units[토큰].tm[모드 이름]`(`skill-mode-sfx.mjs tokenModeSets`).
  - 크루스 더 킨 글린트 재능 「中的」(T.1, 따로 고르는 공격 능력): START p_atk_krossbow_d·ON p_imp_krossbow_d. 공식은 스킬 밖에서 휘두름(시전) 시작에 T.1을
    골라 평타 **대신** 시전한다 — START는 휘두름 시작, ON은 타격 순간, 그 화살 `projectile_chr_kroos2_2`는 HIT 뱅크가 없어 착탄음 없음, 평타 큐(p_atk_crossbow_n·
    p_imp_crossbow_n)도 안 남. sim은 그 휘두름의 'swing' 9번째 칸·'atk' 5번째 칸에 'T.1'을 싣는다(`sim.md` 「재능이 고르는 공격」) → 키트가 소리를
    함께 싣는다: 'swing'의 `k`(휘두름: START, 그 휘두름의 평타 큐는 고르지 않음)·'atk'의 `k`(타격: ON, 착탄 없음) (2026-10-30, 실은 꼴은 2026-12-10). 스킬 모드의 치명은 버프 템플릿
    `kroos2_t_1[critical]`(ON_CALCULATE_DAMAGE: Dice → AtkScaleUp → CreateBuff `stun`·`kroos_t_1[critical_effect]`, 어느 것도 audioSignal 없음 — EN 클라 버프
    템플릿)이라 **소리 없음** — 그 사격은 스킬 모드 평타 소리 그대로. 표시 fx `crit`(`by` 그녀 id)은 이제 소리를 내지 않는다(2026-10-11~10-29엔 착탄 때
    START+ON을 같이 냈다).
  - 이그제큐터 디 엑스 포에데레 재능 「受选之人」 추가 사격(T.1): START p_atk_shotgunxdouble(ON·HIT 뱅크 없음). sim은 그 사격을 `forceAttack(…, { signal: 'T.1', k })`로
    쏘고 그 'atk' 이벤트 끝에 `'T.1'`을 단다(`ai.js performAttack`, `docs/SIM.md`) → 그 'atk'의 `k`: 그 순간 T.1 START 한 번, 평타 큐(p_atk_shotgunx_n)·
    착탄음 없음. 버프 `excu2_multi_attack[audio]`(p_atk_shotgunxdouble_2)·`[s3][audio]`(p_atk_shotgunxdouble3)는 붙는 곳이 버프 템플릿에 없다(캐릭터 프리팹 능력
    쪽 — 안 읽음) — 안 냄 [미확인].
  - 노시스 재능 「殊途同归」(T.2, 배치 10초 뒤): START p_skill_iceprickbuff. sim이 배치마다 한 번 `['fx', 'kitHit', x, y, { id, k: 'gnosis:t2' }]`
    (`op-gnosis.js`, 조건이 처음 참이 되는 틱 — `unit.mem.gnosisT2`에 그 배치 시각).
  - 실버애쉬 더 레인프로스트: S2(기본 스킬 `skchr_svash2_2`)의 베기는 kit 피해라 공격 이벤트가 없다 → 기존 fx `aoe`(`skill: 'svash2'`, 그가 벤 것만 — 대기 오퍼의
    재배치 베기는 아님)에 그 능력의 ON p_atk_snwlprdg_h(START는 스킬 시작음, HIT는 `kd`로 이미 남). S3(`skchr_svash2_3`)
    (2026-11-02 고침, 공식 클라 — 스킬·charpack 프리팹과 EN 버프 템플릿): S3 모드(`Modes/S3/Body/Attack`)의 공격이 그에게 `svash2_s_3[trigger_self]`를 걸고 →
    스킬 능력 `BirdAttack`(그의 새) → `svash2_s_3[bird_on_self]`가 `projectile_chr_svash2_s3_bird_self`를 적에게 쏜다(`bird_atk_scale` 물리 + `weak[limit]` —
    키트의 S3 공격 그대로). 그 HIT p_imp_snwlprdg_s를 S3 공격의 착탄마다(키트 `hitK` → kit `svash2:s3hit`, 자기 대상만 — 같은 줄의 다른 적은
    소리 없음, 하한). 휘두름의 `attack.1` START는 전부터 남. `projectile_chr_svash2_s3`는 새의 오라(`BirdAura_Self` — 스킬 자기 버프
    `svash2_s_3[self_bird_onuse]`가 시작할 때 한 번 시전)라 그 BORN p_skill_snwfld_s는 S3 시작에 한 번(`audio.js` 'skill' 켜짐)
    시전은 스킬 시작 순간이다(공식 클라에서 확인, 2026-11-07: `BirdAura_Self`에 `_preDelay`도 `_waitForAttackEvent`도 없음). 2026-10-11부터 그 BORN을 타격마다 냈고 새 HIT는 없었다.
    아군 새(`BirdAttack_Ally`·`[bird_on_target]`, 카드 UID로 다음에 배치한 아군에게 옮겨 감 — `[1f_delay_create]`·`[summon_bird]`)는 2026-12-11부터 키트에
    있고(sim.md 「凛御银灰 S3 变革已至의 새」), 2026-12-14부터 붙을 때 그 오라의 BORN(`svash2:s3born`), 보낼 때 `projectile_chr_svash2_s3_bird`의 BORN(`svash2:s3allyborn`, p_atk_snwdgy_s),
    맞을 때 그 HIT(`svash2:s3allyhit` — 전에는 자기 새의 `hitK`를 빌려 썼음)을 키트가 싣는다. 붙는 소리 `svash2_s_3[bird_attach]`는 `audio_data`에 뱅크가 없어 안 난다(공식도 무음). 조사 보고의 「S3 베기 = aoe」는 틀림 — `aoe` svash2는 S2 베기다.
  - 뮤엘시스의 유동체(流形, `token_10030_mlyss_wtrman`, 모드 Recharge·Default·Melee·Range·Range_S2·Melee_S3): 버프 템플릿 `mlyss_wtrman_switch_melee`/`_range`가
    복제할 때 주인이 `mlyss_s_3[buff]`/`mlyss_s_2[buff]`를 가지고 있으면 모드 5/4(Melee_S3/Range_S2), 아니면 2/3(Melee/Range)으로 `SwitchMode`; 스킬이 끝나면
    `mlyss_s_3[token_buff_melee_finish]`/`mlyss_s_2[token_buff_range_finish]`가 2/3으로 되돌림. sim fx `copy`에 **`mode`('Melee'|'Range')·`by`(그녀 id)**
    (`op-mlyss.js`) → `audio.js tokenModeName`: 그녀 S3(번호 2)/S2(번호 1)가 켜져 있으면 `_S3`/`_S2`, 분열 복제(fx `split`)는 원본 모드.
    그 모드 큐(`tm`): Melee·Range_S2·Melee_S3 = START p_atk_wtrlime_n·HIT p_imp_wtrlime_remote, Range = attack/combat 둘(근접 combat.3은 p_imp_wtrlime_n).
    복제 순간 `mlyss_wtrman_s_begin`의 소리 버프 `mlyss_wtrman_s_melee_audio`/`_range_audio`(p_skill_wtrlimetrans_melee/range, fx `copy`), S3 근접 복제의
    끌어당김마다 `mlyss_s_3[melee_audio]`(ON_BUFF_TRIGGER, p_atk_wtrlimepull, fx `pulse`). S3 원거리 복제 `mlyss_s_3[range_audio]`(p_skill_wtrlimesplit)는 2026-11-03부터 S3 시작에 — 아래
    「버프·커스텀 트리거 소리」.
    쓰러짐·다시 섬(2026-11-20, 공식 클라 — 토큰 프리팹·EN 버프 템플릿; sim은 rules/sim.md 「뮤엘시스 유동체의 쓰러짐」): 쓰러질 때 `mlyss_wtrman_t_1[listener]`의
    ON_BEFORE_TRY_SET_HP_ZERO가 만드는 `mlyss_wtrman_t_1[audio]`의 audioSignal `[fakedeath]`(p_skill_wtrlimedead, 쓰러질 때마다 새 버프 — 덮어쓰기 키 없음) → 키트 fx
    `manifoldDown`의 `k` `mlyss:fakedeath`(`op-mlyss.js`). 죽지 않으므로 ON_UNIT_DEAD(같은 파일)는 안 난다 — 같은 묶음의 그 'die'는 소리 없음. Recharge의 `Talents/1`에 있는
    전환 능력 셋(`mlyss_wtrman_switch` ReBorn·`_melee` A_Start·`_range` B_Start)의 START가 신호 T.1(p_skill_wtrlimereborn) — 배치 때 `mlyss_wtrman_born_trigger`가
    (분열 복제가 아니면) 시전하고, 쓰러진 뒤 `[trigger]`가 `interval` 뒤 시전한다(`EasyToStartAbility`: 시작 뒤에 `_preDelay` 1초) → 키트 fx `manifoldUp`(배치·복귀
    둘 다) → `mlyss:reborn`. 다시 설 때는 `RallyPoint.RecoverHpLikeReborn`(`Character.OnRallyPointLikeReborn`)이라 `Unit.OnBorn`이 없어 ON_UNIT_BORN
    (p_skill_wtrlimeset)도 안 난다 — sim의 재배치 'deploy'는 소리 없음(아래 「쓰러져도 죽지 않는 소환물」). 확인: `test/content/tokens_summons.test.js` 「#5 流形 sounds …」
    (실제 키트 전투 → AudioManager, 횟수와 때; 고치기 전 코드에서 실패 확인). [화면 미확인]
  - **쓰러져도 죽지 않는 소환물**(루트 `RallyPoint`, 2026-12-10, 공식 클라에서 확인 — 토큰 프리팹·버프 템플릿): 유동체만이 아니라 비질의 늑대 무리(`token_10028_vigil_wolf`)·
    미틈의 체리 3호(`token_10037_mitm_trshrb`)·클로저의 지휘 센터(`token_10066_closur_ourbase`)도 같다 — 쓰러질 때 `ON_BEFORE_TRY_SET_HP_ZERO` 템플릿이 대기 모드로 바꿀 뿐이라
    ON_UNIT_DEAD가 없고, 다시 설 때는 `RallyPointReborn`이라 ON_UNIT_BORN도 없다. 전에는 늑대 무리·체리 3호·지휘 센터가 쓰러질 때마다 소환물 죽음 소리(`b_char_tokendead`)를,
    늑대 무리와 지휘 센터는 다시 설 때마다 배치음도 냈다. 구현: 그 쓰러짐의 키트 사건이 `fake: 1`을 싣고(같은 묶음의 'die'가 무음), `redeploy({ born: false })`의 'deploy'는
    6번째 칸이 1이다(무음) — 유동체만 보던 `audio.js`의 표는 지움. 주인이 떠나 함께 죽을 때(`die_to_kill_token`)와 체리 3호의 잔해가 쓰러질 때는 진짜 죽음이라 죽음 소리가 난다.
    - 늑대 무리의 자기 소리 둘(`tokens.js` `WOLF_FALL`·`WOLF_MORE`, 키트 무리와 판 기물이 같이 씀): 쓰러질 때 `vigil_wolf_t_1[audio]`의 audioSignal `vigil_wolf_t_1[fakedeath]`
      (p_atk_vwwolff; 늑대가 하나 줄 때는 소리 없음), 늑대가 하나 늘 때마다 `vigil_wolf_t_1_enhance[holder]`의 audioSignal `vigil_wolf_enhance`(p_atk_vwwolfh) — 25초 성장, 비질 S1의
      늑대 하나 더, 그리고 배치의 전환이 끝나는 때(1초 뒤, `[born]`이 둘째 늑대를 만듦). 다시 설 때는 `[born_override]`가 남아 있어(`_retainedBuffsWhenDead`) 하나로 서고 소리도 없다.
      그 전환 중에 떠나면 둘째 늑대 소리는 안 난다(`kcut`). 배치음 p_atk_vwwolf는 배치 때만.
    - 체리 3호의 쓰러짐은 PlayAudio `trshrb_t_1[fakedeath]`이지만 그런 뱅크가 없어 무음. 전환 시전 소리(`mitm:reborn`)는 전과 같다.
    - 재발 방지: `test/audio-rally-summons.test.js`(세 소환물의 실제 전투 → AudioManager, 횟수와 때; 고치기 전 코드에서 실패 확인). [들어 보지 않음]
  - **네크라스**(2026-12-10, 공식 클라에서 확인 — 스킬 프리팹·버프 템플릿, `op-necras.js`): S2 능력의 `BuffToOwner` `necras_s_2[audio]`가 ON_SPELL_ON(`_preDelay` 0.63초 뒤, 연결이 나가는 때)에
    한 번 `necras_skill_2_begin`, 연결된 적마다 틱(`necras_s_2` ON_BUFF_TRIGGER)에 `necras_skill_dot`(피해의 `k`). S1 둘레 타격 `necras_t_3` `necras_explode`(소환물을 만들거나 강화할 때 한 번 —
    피해 `necras_t_3[damage]`는 HIT이 없어 `k: []`), 재능 1 강화 `necras_t_1[upgrade]` `necras_upgrade`(회복만 하면 없음), S3의 특수 형태 강화 `necras_upgrade_dragon` `dragon_upgrade`
    (강화 수와 무관하게 매번: 목록의 `IfElse`는 빈 갈래면 성공이라 끝까지 감). 뱅크가 없어 무음인 신호: `necras_skill_begin`(S1 시작)·`small_skeltm_born`/`_die`·`dragon_born`/`_die`.
    재발 방지: `test/audio-cue-links.test.js`(S2), `test/content/op_necras.test.js` S1·S3(사건의 `k`). [들어 보지 않음]
- 소리 파일: 새 키의 파일 대부분이 아직 없다 → 메인이 `node tools/fetch-assets.mjs --add-only`(매니페스트 `sfx.kit`·`tm` 재생성 + 새 파일만 받음).
- 확인: `test/local-patch-talent-sounds.test.js`(공식 데이터 위 키·모드 표, 순간별 키, AudioManager 재생, 실제 매치 경로: 크루스 中的 휘두름·타격의 T.1·이그제큐터 'atk' T.1·
  노시스 kitHit 한 번·뮤엘시스 `copy.mode`). [브라우저 미확인]

## 스킬 시전 능력 소리 (2026-10-29, 공식 클라 + 스킬 프리팹)
- 공식: 시전형 스킬(`CastSkill`, `tools/assets/local-skill-cast.json` cls `cast`)은 켜질 때 자기 스킬 능력을 시전하고(`CastSkill.DoCast`), 그 능력이 보통
  능력처럼 START(시전 시작)·ON(시전 클립의 OnAttack 순간, `_waitForAttackEvent` 0이면 바로)·HIT(대상마다)를 낸다(`AbilityStandard`, 위 「START·ON·HIT」). 뱅크 이름은
  `battle.ON_ABILITY_START|ON|HIT.<skillId>[.<k>]`, 믹서 그룹은 상관없다. 능력이 묶음(`_abilities`)이면 `.<k>` = k번째 자식(묶음의 `DoSetData`, 위 「공격 소리
  신호」의 묶음 자식 `.<i+1>`과 같음); 순차 묶음(`AbilitySequenceGroup`)은 한 자식이 끝날 때 다음을 바로 시전하므로 클립이 있는 자식 뒤의 자식은 시전이 끝날 때
  시작한다. 묶음 구조는 `tools/local-extract/skill_cast.py`의 `group`('seq'|'par')·`subs`(자식마다 `anim`·`wait`).
- 전에는 안 났다: `abilityCues`는 공격·타격 그룹만 스킬 중 공격에, `skillExtras`는 하위 키 없는 START만 시작에 냈고, 모드가 있는 스킬은 스킬 능력 뱅크를 아예 안 봤다.
- 구현: 빌더 `skill-mode-sfx.mjs castCues` → 매니페스트 `sfx.units[id].castCues[스킬 번호]` = 큐 목록, `at` 's' 시전 시작·'a' 타격·'e' 시전 끝. 다른 길이 이미
  내는 뱅크는 뺀다(스킬 시작음, `skillExtras`, 루프, 모드 없는 스킬의 공격 큐 `abilityCues`, 타격 그룹 HIT = `kd`). sim은 시전형 스킬의 'skill' 켜짐 이벤트 5번째
  칸에 `[타격, 끝]`(게임 초, `castTiming()`)을 싣고(`server/sim/skills.js _evOn`, 클립 변형이 없으면 4번째 칸 null; 표시용 — 판정은 안 바뀜, golden 그대로),
  `audio.js`가 그만큼 기다려 낸다(`audioOfficial.js castCuesOf`, 뱅크 자신의 지연은 더함).
  - 이 모드 기물이 쓰는 것: 첸 더 던스트릭 S2 START p_atk_hljdswd_h(시작) · 인포서 S2 `.1` ON p_imp_fgun_s ·
    글래디아 S3 `.1` START p_atk_seasword_h(시작)·`.2` ON p_skill_seasummon(회오리가 생길 때 — 아래) · 노시스 S2 ON p_atk_iceprick_h·HIT
    p_imp_iceprick_h(타격 + 뱅크 지연 0.1초 — 클립 없는 능력이라 대상마다의 HIT가 판정 순간과 같음, 뱅크 `maxSoundAllowed` 1) · 레온하르트 S2 ON p_skill_magblast ·
    모스티마 S2 ON p_skill_blacktimewand_shot · 산크타 믹사파라토 S3 START p_atk_ftmxbrtlm_skiiop(버프 능력 — 시작) · 울피아누스 S3 `.2` START
    p_atk_wtrbatnchr_s(시작, 앞 자식이 버프)·ON p_atk_wtrbatnchrfr_s · 벤델라 S2 `.2` START p_imp_brmblhl_h(앞 자식 `MaxHpMark` 클립이 끝날 때).
    같은 규칙으로 기물이 안 쓰는 스킬(위 S2, 아르케토 S2, 티티 S2, 치우바이 S2, 이네스 S3, 블레미샤인 S2)도 매니페스트에 들어가지만 나지 않는다.
    쏜즈 더 로드스타 S3는 예전에 이 목록에 있었으나 지금은 기물 `chess_char_5_15_a`가 쓰는 스킬이라 시전음이 난다(2026-11-28 다시 봄, 아래 「스킬·재능 투사체 소리」).
  - 시전 한 번에 여러 번 치는 능력(2027-01-01, 스킬 프리팹): ON은 치는 때마다 난다(`_onlyTrigAudioSignalForFirstSpell` 0). `castCues`는 첫 타격 한 번만 알아서 둘째가 없던 것이 둘 —
    플레임테일 S2(0.2초 뒤), 스노우헌터 S2(둘째 화살) → 키트가 그 순간의 사건에 `flamtl:s2`·`snhunt:s2`를 싣는다. EN 스킬 프리팹 전수로 뱅크가 있는 것은 이 둘뿐이다. 재발 방지:
    `test/audio-skill-cast-cues.test.js` 「each of the cast's two spells」. [들어 보지 않음]
  - 민트 S2: `ON_ABILITY_ATTACK_FINISH.skchr_mint_2` p_skill_magend는 **스킬이 끝나는 순간**(끝 클립 `Skill_2_End`이 시작할 때 — 공식 스킬은 그때 끝남, `sim.md`
    「민트 S2」) 난다. 이 신호는
    `AbilityStandard.OnAttackFinished`가 엔티티의 공격 끝 이벤트(0x14)를 받았을 때 그 인자가 자기 능력이면 한 번 내고, 민트 스킬 루트의 세 단계 애니
    (`ThreePartChannelingAnimation`, `_fireAttackFinishEvent` 1·`_delayToFireAttackSkillEvent` 1·`_delaySecond` 0)가 끝 클립을 틀자마자 그 이벤트를 **스킬 루트
    능력**(신호 이름 `skchr_mint_2`)을 인자로 낸다(공식 클라에서 확인). 끝 폭발 `FinalAttack`은 0.6초 뒤 터지지만 자기 공격 끝
    소리가 없다(클립이 없고 그 이벤트의 인자가 아님). 구현: `audio.js`가 그녀의 S2 'skill' 꺼짐에 `sfx.kit mint:s2end`(같은 묶음에서 쓰러지면 안 냄 — 끝 클립이
    안 돎). 2026-10-29 처음 구현은 끝 폭발 fx `aoe`에 붙여 공격 끝 이벤트를 판정 직후로 가정했고, 그때는 sim 폭발이 스킬 끝이라 시점은 같았다.
  - 글래디아 S3 `.2`(회오리 `Chant`의 ON p_skill_seasummon)는 순차 묶음의 첫 자식 `FinalAttack`(클립 없는 끌어당김 — `OnAttack` 이벤트를 기다림) 다음이라
    빌더가 시점을 모른다 → `castCues`는 클립 없는 공격 자식 뒤의 자식을 빼고, 키트가 `Chant`의 주문 때(시전 1프레임 뒤 — 회오리가 생기는 3프레임 뒤보다
    2프레임 앞, `sim.md` 「글래디아 S3 시작 순서」) 그릴 것 없는 sim fx `kitHit`에 `sfx.kit glady:s3`로 낸다(2026-12-06부터; 전에는 회오리 fx `tornado`에 실어
    2프레임 늦었다). 재발 방지: `test/content/kits_t4.test.js` 「歌蕾蒂娅 S3: the Chant's ON sounds at its spell …」. `.1` START p_atk_seasword_h(첫 `FinalAttack`)는 시작에.
  - 공용 시작음(`battle/b_char/…`)인 능력 START도 낸다(2026-11-17): 공식은 S3 시작에 능력을 한 번 시전하고 그 START를 한 번 낸다(나이팅게일 S3 `AuraAbility`,
    공식 클라에서 확인 — `CastSkill.DoCast` → `AbilityStandard.OnCastStart`). 빌더는 이 꼴을 「모든 스킬의 공용 소리」로 보고 버렸다(`GENERIC_CUE`) — 이제 스킬
    시작음과 **같은 파일**인 것만 뺀다(한 순간에 같은 파일 두 번 없음; 첸 더 던스트릭 S2의 b_char_atkboost). 새로 나는 10개(모두 시작 's'): 나이팅게일 S3 b_char_defboost
    (필드 루프와 함께) · 에이야퍄들라 S3 b_char_atkboost · 이스티나 S2·어스스피릿 S2·프라마닉스 S1·S2 b_char_tactboost · 클리프하트 S2·산탈라 S2 b_char_atkboost ·
    마터호른 S1 b_char_healboost·S2 b_char_defboost. 시전형이 아닌 스킬의 `skillExtras`는 그대로 공용 시작음을 뺀다(그쪽 능력 시점은 안 읽음). 매니페스트에서
    바뀐 것은 이 10개의 `castCues`뿐이었다. 재발 방지: `test/audio-skill-cast-cues.test.js`(빌더·매니페스트 10건).
  - 인포서 S2: 시전 능력은 묶음의 첫 클립 자식 `knock_back`(클립 `Skill`, 타격 0.4초, 배치 방향을 봄). 2026-10-29까지 `skill_cast.py`가 경로 이름순 첫 자식
    (클립 없는 `aura`)을 골라 시전 기록에 클립이 없었고 타격이 공격 간격 끝이었다 — 이제 묶음 순서의 첫 클립 자식을 고른다(바뀐 것은 이 스킬 하나).
  - 모드 없는 시전형 스킬(2026-11-28): 빌더가 그 스킬 능력의 START·ON을 「모드 없는 스킬의 공격 큐(`abilityCues`)가 낸다」며 `castCues`에서 뺐는데, 그 큐는
    스킬 중 **공격**에서만 나고 `CastSkill`의 능력은 공격이 아니다(시전 한 번 — `CastSkill.DoCast`). 시전이 스킬의 공격보다 먼저 끝나 시작음만 남았다(토스카 S1·S2, 위디
    S3, W S1 등). 이제 그 규칙을 없애 시전 때 한 번 낸다: START는 's'(시작음과 같은 파일이면 시작음이 낸다), ON은 'a'. 충격 그룹 HIT은 여전히 스킬 피해의 `kd`가 내지만,
    트리거가 아군을 고르는 시전(`local-skill-cast.json` `trig.side` 1 = SideType ALLY — 토스카 S1 표식, 체스트넛 S1 치료, 블레이즈 디 이그나이팅 스파크 S1)의 HIT은 아군에 닿아
    피해가 없으므로 'a'에 낸다. 키트 키(`kit-sfx.mjs KIT_HIT_BANKS`)가 키트의 순간에 내는 뱅크는 뺀다(그레이 더 라이트닝베어러 S2·리프레사 S2의 ON — 원래 키로 남). 그 스킬 모드 항목의 공격 큐에서는
    시전이 낸 뱅크와 START 시작음을 뺀다(`dropCastCues`, 남는 것이 없으면 `cues: []`): 시전을 스킬의 공격으로 치는 키트(파죰카 S2 — 'swing'·'atk'가 시전 타격)에서
    두 번 나지 않게. 그 공격의 피해는 `kd` HIT이 그대로 낸다. 시작음이 그 능력의 START인 시전형 스킬은 `deferStart`(스킬이 공격 없이 끝날 때만, 끝에 냄)를 쓰지 않는다
    — 시전 때 낸다(토스카 S1·S2·탈룰라 S1·S2·블레이즈 디 이그나이팅 스파크 S1·울피아누스 S1·토가와 사키코 S1, 전에는 0.4~0.8초 늦게 끝에서). 시작음이 ON 대체인 비르투오사 S1은 그대로 기다림(끝 = 즉발
    시전의 타격 순간). 매니페스트에서 바뀐 것: 모드 없는 시전형 18개 스킬의 `castCues`·`modes[i].cues`, 7개의 `deferStart`. [화면 미확인]
  - 모드 없는 시전형 스킬의 지속 중 일반 공격(2026-11-28): 그 스킬은 모드를 안 바꾸므로 스킬이 켜진 동안의 공격은 지금 모드(Default)의 공격 능력이다(`Character.get_attack` = 대체
    등록이 없으면 지금 모드의 `_attack`, 공식 클라에서 확인 — 시전 능력은 공격이 아님). 전에는 `skillModes`가 그 스킬 능력의 뱅크를 `modes[i].cues`로 두어(시전 몫을 뺀 나머지 —
    HIT, 또는 `cues: []` 무음) 지속 중 공격이 그것을 냈다. 이제 빌더(`dropCastCues`)가 그 항목에 `cast: 1`을 달고 역할 소리(`attack`·`on`·`hit`·`grp`·`mix`)를 뺀다 — `cues`는
    시뮬이 「시전 타격」이라 이름 붙인 공격에서만 나고(`audio.js _swingOf`), 나머지 공격은 Default 큐·역할 소리를 낸다. 시전 타격 표시는 'swing' 10번째 칸 1: 즉발·충전 스킬이 기다리는
    공격(`pending` — 키트가 시전을 스킬의 공격으로 침: 파죰카 S2·님프 S2, `ai.js`; 표시용, golden 그대로). 그 타격은 전과 같이 항목의 큐(대개 `[]`)와 `kd`
    HIT를 내고 시전 능력 소리는 `castCues`가 낸다. 스킬 자신의 피해(`_skillImpact`)는 그대로 항목의 큐를 본다. 지금 필드의 모드 없는 시전형은 다 시전과 함께 끝나 들리는 차이가 없고, 지속형(블레이즈 디 이그나이팅 스파크 S1 등 —
    필드에 없음)부터 Default로 난다. 매니페스트에서 바뀐 것: 35개 항목(30 유닛)의 `cast`·역할 소리, `cues`는 그대로. 남은 것: `deferStart`는 항목의 큐가 시작음 파일을 내는지로 정해져
    (비르투오사 S1) 키트가 시전을 공격으로 치지 않는 지속형이면 시작음이 끝까지 기다릴 수 있다 — 지금 그런 스킬 없음. [화면 미확인]
  - 시작음의 가중 변형(2026-11-28): 시작음 뱅크도 다른 뱅크처럼 파일이 여럿이면 울릴 때마다 가중 무작위로 하나를 고른다(`SoundFXBank._GenerateWeightedRandomSound`, 위
    「공격 소리 신호」의 시점 줄). 전에는 빌더(`plan.mjs`)가 시작음을 뱅크의 파일 목록 한 잎으로 실어 늘 첫 파일만 났다. 이제 `skill-sfx.mjs skillStartBank`가 시작음
    뱅크 이름을 주고 `skill-mode-sfx.mjs bankOr`(큐의 `or`와 같은 꼴 `[{ u, w, v?, dl? }]`)가 매니페스트 `sfx.units[id].skillOr[스킬 번호]`(소환물은 한 키)에 싣고,
    `audio.js unit('skill')`이 `cueFile`로 하나를 고른다(그 파일의 볼륨·지연; 더빙 시작음은 그대로). 바뀐 것: 토가와 사키코 S1 `ON_ABILITY_START.skchr_oblvns_1`
    d1·d2·d3(가중 40·30·30), S3 `ON_CUSTOM_TRIGGER.skchr_oblvns_3[start]` s1·s2(50·50), 비르투오사 S1 `ON_ABILITY_ON.skchr_cello_1` 대체 시작음 s_1·s_2·s_3(30·30·40 —
    끝에서 기다리는 `deferStart`도 같은 길). 매니페스트에서 바뀐 것은 이 두 유닛의 `skillOr`뿐. 재발 방지: `test/audio-skill-cast-cues.test.js` 「a skill start bank of several
    files」(공식 스킬 표의 여러 파일 시작음 뱅크 전부 ↔ 매니페스트 `skillOr`, 관리자 경로 토가와 사키코 S1·S3). [화면 미확인]
- 확인: `test/audio-skill-cast-cues.test.js`(빌더·매니페스트 11건 + 공용 시작음 START 10건 + 모드 없는 시전 6건, 시작음 가중 변형(공식 스킬 표 전부 ↔ `skillOr`, 토가와 사키코 S1·S3), 키트 키 제외, 모드 공격 큐에서 빠짐·`deferStart` 없음, `cast` 표시·역할 소리 없음(빌더·매니페스트 전부), 블레이즈 디 이그나이팅 스파크 S1 지속 중 공격은 Default·시전 타격은 아님, 실제 매치 경로: 님프 S2 'swing' 10번째 칸과 그 소리, 관리자 경로 토스카 S1, 다른 길이 내는 뱅크 제외, `castCuesOf` 대기, 벤델라 `e`·노시스 HIT 지연, 실제 매치 경로: 레온하르트 S2
  이벤트의 `[타격, 끝]` = `castTiming()`과 그 대기, 민트 키). [화면 미확인]

## 스킬 타격음 전수 (2026-11-04, 관리자 요청 — 페페 S3·지마 더 레이징 타이드 S3 무음의 재발 방지)
- 왜: 두 번 다 스킬 타격이 들어가는데 타격음이 안 났다. 아래 「선발 소리 뱅크 커버리지」는 그 뱅크 파일이 매니페스트 어딘가에 있으면 「남」으로 치고, `test/audio-impact-sweep.test.js`는
  소리가 너무 많은 쪽만 보며, 오퍼레이터별 시험은 누군가 떠올린 소리만 본다. 그래서 어느 시험도 못 잡았다.
- 시험 `test/audio-skill-silence.test.js`: 오퍼레이터 × 스킬 전부(`test/helpers/audio-sweep.js`)를 전투 경로로 돌려 AudioManager에 넣고, 스킬 중(또는 시전 뒤 1.5초 안)
  그 유닛의 타격(틱·드론 추가타·체력 유실 제외)이 있는데 `silent`(타격 그룹 소리 0개) 또는 `other`(타격음은 나지만 그 스킬 모드·`kd`에 적힌 것은 하나도 안 남)면 실패한다.
  실제 시간으로 재는 창이 있으므로 전투와 함께 가는 시계(2배속)와 시드 고정 난수로 돈다. `setFieldUnits`는 새 전장 때 한 번만 부른다(게임과 같음; 다시 부르면 도는 스킬을 잊는다).
- 예외는 `test/audio-skill-silence-list.js`에 `silent|other none: <근거>` 또는 `silent|other todo: <어디서 나는지>`로 적는다. 더 이상 해당하지 않는 항목도 실패한다. 새 오퍼레이터의 무음은
  뱅크를 읽기 전에는 이 목록에 넣지 않는다(`link_sheet.py --id`). 공격이 없거나 시나리오에서 타격이 안 나는 스킬(치료·실드 등)은 이 시험이 보지 못하고, 고지대·소환물처럼
  세 더미 옆에서 안 생기는 순간도 마찬가지다.
- 공격 이벤트가 있는 타격의 스킬 타격음 (2026-11-04, 이 시험으로 찾음, 공식 뱅크 표): 모드에 타격음이 없는데 스킬에 `kd`(투사체 HIT·REACH 또는 능력 HIT)가 있으면, 그 공격의 타격마다 대상당 한 번 `kd`를 낸다
  (`_strikeSkillImpact`). 전에는 `kd`를 `_skillImpact`(공격 없는 피해)에서만 읽어 무음이었다: 페넌스 S1·파죰카 S2·에이야퍄들라 S2·비르투오사 S1·님프 S2. 스킬이 타격 전에 끝나도(`charges`) 휘두를 때의 스킬로 낸다.
  전 오퍼레이터 × 스킬 재생 목록을 앞뒤로 비교해 바뀐 것은 이 다섯(님프는 슬롯 둘, 6건)뿐. [화면 미확인]
- 이 시험으로 찾아 고친 것 (2026-11-04, 공식 뱅크 표·프리팹 필드, 공식 판과 들어 비교하지는 않음). [화면 미확인]
  - 판 시작에 켜지는 스킬: 첫 전장은 `field.units`로 유닛이 이미 등록된 채 'skill' → 'spawn' 순서로 와서, 'spawn'의 재등록이 `skillOn`을 지워 평타 소리가 났다. 같은 묶음에 켜짐이 있으면 유지한다(우타게 S2·텍사스 디 오메르토사 S2·안젤리나 더 멜로우 위시 S1).
  - 스킬이 타격에 끝나면(`charges`) 열린 스윙이 지워져 같은 타격의 둘째 발·스플래시가 무음이었다 → 첫 착탄의 스윙(스킬 중 휘두른 것만)을 이어받는다: 미니멀리스트 S2 둘째 발(그 피해의 `k`), 에이야퍄들라 S2·벨로네 S1·헬라그 S1·님프 S2의 다른 대상.
  - 슈 S3: 공격 묶음은 FirstSucceed(Attack → Heal) — 적을 치면 키트 'swing' 신호 `Attack`으로 자식 1(START·HIT `attack.2.1`), 적 없이 치유하면 자식 2.
  - 위셔델 S1: 사격 `wisdel:s1`(`projectile_chr_wisdel_s1` HIT, 대상마다), 여진은 라운드마다 kitHit(대상 수 `n`) — 키는 「스킬·재능 투사체 소리」 위셔델 여진 불릿.
  - 쏜즈 더 로드스타 S2: 연금 유닛 착지 `thorn2:s2`(`projectile_chr_thorn2_s2` REACH, 첫 fx `zone`의 `reach`), 틱은 적마다 `thorn2:s2hit`(`thorn2_s2_damage` ON_BUFF_TRIGGER PlayAudio, 'dmg' 9번째 칸). 그 투사체의 STOP은 2026-12-08부터 영역이 끝날 때 → 「스킬·재능 투사체 소리」 쏜즈 더 로드스타 S1·S2.
  - 울피아누스 S3: 닻 착지 kitHit `ulpia:s3reach`(`projectile_chr_ulpia_s3` REACH, 적이 없어도).
- 목록 지금 17건(모두 `none`). `none`의 근거는 뱅크 이름 대조이고 프리팹까지 읽지는 않았다.
- 무엇을 도는가 (2026-12-25): 모든 시즌의 정예 기물이 **실제로 세우는** 오퍼레이터 × 스킬(기물의 `charId`·`skill.index`), 모든 선발 × 스킬, 예비 오퍼레이터(빈자리를 채우는 `char_6xx`) × 기물이 정한 스킬(`stand-in <charId> S<n>`, 27건).
  전에는 짝을 기물의 `backup`으로 셌는데, 3단계부터의 기물은 그것이 예비 오퍼레이터라 서로 다른 기물이 같은 짝이 됐다: 규정 기물 38개를 빠뜨렸고(그중 8개는 선발로도 안 돎) 예비 오퍼레이터는 돌았다고 세기만 하고 한 번도 세우지 않았다.
  선발에도 있는 오퍼레이터의 기물은 겹쳐도 돈다: 기물은 모듈을 달아 소리 나는 길이 다르다(유넥티스 S3는 모듈이 있어야 저지하지 않아도 SP가 차서, 선발 쪽에서는 시전된 적이 없었다).
  예외 목록은 두 꼴을 선발 이름 한 줄로 받는다(`listedFor`). 새로 돈 것 가운데 무음이던 예비 오퍼레이터의 스킬 셋(예비 오퍼레이터 - 캐스터 `char_604_ccast` S2·S3, 피스 `char_612_accast` S3)은 2026-12-29에 소리가 난다 → 「예비 오퍼레이터의 소리」.
  재발 방지: `test/audio-impact-sweep.test.js` 「the sweep fields every season's chess operators, stand-ins and their skills」(짝을 `backup`으로 되돌리면 실패).
- 확인: 지마·페페 수정을 각각 되돌리면 `char_1051_headb2 S3`·`chess_char_6_06_b`가 실패하고, 목록에 낡은 항목을 넣어도 실패한다.
- 스노우헌터 장전음 (2026-11-05, 공식 클라에서 확인, `test/audio-kit-moments.test.js`): 공격 묶음의 셋째 자식 `Reload`의 START `p_atk_sncrbwrld`(`ON_ABILITY_START.char_4211_snhunt.attack.0.3`). `Reload`는 시전마다 탄을 더하므로(`snhunt_tr_add`, 클립 `Reload_Loop`) 탄마다 한 번 난다.
  `HunterBulletTrigger`(FULL 0·탄 남음 1·ZERO 2)와 자식 순서상 `Attack`이 먼저라 `Reload`는 **탄이 없거나 대상이 없을 때만** 시전된다. sim도 같은 조건·주기로 장전하고(sim.md 「사냥꾼 장전」), 시전마다 fx `hunterReload`·`hunterRound`의 `cast`로 소리를 낸다. [화면 미확인]
- 늦게 들어온 전장 (2026-11-05, `test/audio-late-entry.test.js`): 다른 전장 관전·재접속·탭 복귀처럼 판 시작이 아닌 입장은 `screens/game.js`가 'skill' 사건을 다시 틀지 않아(시작음이 뒤늦게 나면 안 되므로), 이미 도는 스킬이 끝날 때까지 평타 소리가 났다.
  이제 입장 때 쌓인 사건에서 유닛별 마지막 'skill'(`die`는 꺼짐)을 읽고(`resumeSkills`), 그 뒤 첫 스냅숏의 `UF.SKILL`로 나머지를 채운다(`syncRunningSkills`, 전장마다 한 번 — 'off' 직후 한 프레임은 표시가 남을 수 있음). 시작음·대사는 내지 않고 반복 뱅크만 잇는다.
  `passive` 스킬은 `UF.SKILL`이 없어 입장 때 알 수 없지만, 지금 넷(프로방스 S1·스와이어 디 엘리건트 위트 S2·호시구마 S2·유넥티스 S1) 모두 알든 모르든 소리가 같다 — 시험이 전수로 고정하므로, 전용 소리를 가진 패시브가 생기면 실패한다. 공식 게임에는 이 경로가 없어(이 포크의 관전·재접속) 공식 대조 대상이 아니다. [화면 미확인]
- 탈룰라 S2 반격 (2026-11-05 확인, 코드 변경 없음, `test/audio-kit-moments.test.js`): `kd[1]` `p_imp_xtlfgbwfb_h`는 공식 뱅크 `ON_ABILITY_HIT.skchr_oxi_2`이고, 반격마다 한 번 난다 — 적이 여럿이어도(`SKILL_HIT_GAP_MS`), 자기 휘두름을 끊고 반격해도(그 휘두름의 착탄음은 안 남). 이 전수 시험은 적이 공격하지 않아 이 순간을 못 지나므로 따로 둔다. [화면 미확인]

## 예비 오퍼레이터의 소리 (2026-12-29, 공식 클라에서 확인)

- 예비 오퍼레이터 17명(`char_600_cpione`~`char_615_acspec`, `char_617_sharp2`)이 `tools/assets/local-char-audio.json`에 없거나(15명) 낡아 있어, `plan.mjs`가 투사체 이름을 `projectile_chr_<이름>`으로만 짐작했다. 이제 `char_audio.py`가 뽑은 줄이 있다(대상 목록은 `char_modes.py pool_char_ids` 하나).
- 새로 나는 것: 예비 오퍼레이터 - 캐스터와 피스의 모든 공격의 착탄음 `p_imp_nmag_n`(투사체 `projectile_char_ccast`·`projectile_char_accast`·`_skill`), 튤립(`char_608_acpion`) S1·S3와 미저리(`char_615_acspec`) S3의 능력 HIT, 로드·샤프(`char_617_sharp2`)의 원거리 `p_atk_prfsvlr_*`·`p_imp_prfsvlr_n`과 저지 공격의 검 소리, 모드마다 다른 뱅크(7명).
- 키트가 내는 것(`kit-sfx.mjs`):
  - 피스 S3 시전의 범위 피해 `accast:s3aoe` — `accast_s_3[AOE]`의 `AOEDamage`가 맞은 적마다 `accast_s3_audio`를 걸고 그 ON_BUFF_START가 `accast_skill_aoe`를 낸다.
  - 튤립 S3의 베기마다 HIT `acpion:s3hit`과 ON `acpion:s3on`(열에 한 번, 아래). 마지막 베기의 ON은 신호에 번호가 붙어(`_addSpellCntToLastSignalId`) 뱅크가 없다. 스킬 피해의 대신 소리(`_skillImpact`)로는 둘에 하나만 났다(`SKILL_HIT_GAP_MS`). 벨 적이 없는 시전은 둘 다 없다.
- **빈 항목이 섞인 뱅크의 키트 키**: 뱅크 무게에 파일 없는 항목이 있으면 그만큼은 아무 소리도 안 난다. 유닛 소리는 `p`로 읽고 있었고, 키트 키는 이제 `sfx.kitP`(`kitHitChances` → `audio.js _kitSound`). 지금 쓰는 키는 `acpion:s3on` 하나.
- 재발 방지: 원인 제거 — 대상 목록 하나를 추출 도구가 읽는다. 키트 쪽은 `test/audio-standin-sounds.test.js`, `kitP`는 `test/audio-kit-bank-files.test.js`. [실제로 들어 보지 않음]

## 선발 소리 뱅크 커버리지 (2026-11-01, 탈룰라 S3 簇火 무음)
- 시험 `test/audio-bank-coverage.test.js`: 선발 오퍼레이터(`LOCAL_DIY_PICKS`)마다 공식 `audio_data.json`의 `battle.` 뱅크 중 이름에 코드네임이 단어로
  든 것(`oxi`는 되고 가상적: 침식 `actoxi`는 안 됨)을 모아, 소리 파일 하나라도 매니페스트(`data/assets.json` `audio`)에 있으면 「남」. 나머지는
  `test/audio-bank-coverage-list.js` `UNSOUNDED`에 상태 `none: <근거>`(이 모드에서 공식도 안 냄) 또는 `todo: <어디서 나는지>`가 있어야 통과하고,
  이제 나는 뱅크가 목록에 남아도 실패한다. 로컬 표에 없는 뱅크의 항목(옛 캐시)은 건드리지 않는다.
- 파일 단위로 보므로 같은 파일을 다른 뱅크가 이미 내면 「남」으로 친다(순간이 무음이어도) — 무음을 다 잡지는 못하는 하한이다. 캐시 표에 뱅크가
  아예 없으면(옮길 때 빠짐) 이 시험에도 안 보인다 — 옮긴 쪽에서 원본과 이름 대조(관리자 노트의 병합 도구가 한다).
- 첫 목록(2026-11-01): 선발 11명의 뱅크 243개 중 25개 — 토스카 6, 안젤리나 더 멜로우 위시 8, 트라고디아 4, 켈시 에스페란타 3, 토가와 사키코 2,
  첸 더 던스트릭 1, 위셔델 1. 모두 `todo`(아직 하나도 안 봄). 같은 날 토스카 5개를 이어 20개(아래 「스킬·재능 투사체 소리」 토스카 줄).
- 뱅크를 모으는 단어(2026-11-01 더함): 코드네임 + 그 오퍼레이터 소환물의 고유 코드(`data/backups.json` `tokens`의 `token_<n>_<코드네임>_<코드>`) —
  트라고디아의 본능의 부름(`token_10054_phatm2_encdool`)이 내는 `token_encdool_boom_start`·`_hit`는 이름에 `phatm2`가 없어 빠져 있었다(이 둘만 늘어남).
- 적의 뱅크는 모으지 않는다(2026-11-15): 이벤트 뒤 부분이 적 id(`enemy_<숫자>_…`)나 적 투사체(`projectile_enemy_…`)로 시작하는 뱅크. 메커니스트(`char_4230_mcnist`)는
  다른 이벤트의 적 `enemy_8010_mcnist`와 코드네임이 같아 그 적의 뱅크 24개를 「이 오퍼레이터 것이 아님」으로 목록에 적고 있었다 — 짝짓기가 이름의 낱말만 봐서
  생긴 줄이라 짝짓기에서 뺐다. 앞부분만 보므로 오퍼레이터 자기 뱅크 `haruka_shield_break_enemy`처럼 `_enemy`로 끝나는 이름은 그대로 모인다. 이름만으로 못 가리는
  것(메커니스트의 `mcnist_shield*` 넷, 위디의 `sktok_cannon_*` 등)은 목록에 남는다. 재발 방지: 원인 제거 — `test/audio-bank-coverage.test.js` `enemyBank`.
- **연결 작업표** `tools/local-extract/link_sheet.py --id <charId>`(EN 기본, CN 전용이면 `--client <CN> --cab-index .cache/fx-cab-index-cn.json`; 읽기만):
  오퍼레이터마다 ① 뱅크 표 — 상태(`played` / 목록의 `none`·`todo` / `MISSING`), 연결한 `tools/assets/*.mjs`, 그 신호 id를 값으로 가진 클라 노드
  (`charpack`·`skills`·`projectiles`·소환물 프리팹·버프 템플릿 이벤트, 클래스는 MonoScript·`$type`), 능력 신호 `<유닛|스킬>.<경로>`는 맞는
  GameObject(`T` = Talents, `extra.<n>` = 스킬의 `_extraAbilities` n번째), 모델의 `AudioWhenPlayAnimation`(CN 전용, 클립 → 신호; 타입 트리가 안
  읽혀 원시 객체에서) — ② 신호·투사체·이펙트 키를 가진 노드 전부와 그 이름의 뱅크. 새 오퍼레이터를 넣을 때 「어느 키인가 찾기」를 이 표 한 장으로 한다.
- 첫 목록의 나머지 19개(2026-11-01, 작업표로 찾음 — `kit-sfx.mjs` 키 · `audio.js`; 확인 `test/audio-link-sheet.test.js`) [화면 미확인]:
  - 첸 더 던스트릭 재능2 회피 준비(`chen3_t2[evade]` `ON_BUFF_ENABLE` PlayAudio — `Buff.OnEnable`이 이 이벤트를 돌림, 공식 클라에서 확인) → 키트 fx
    `evadeReady`. 기절·침묵 뒤 다시 켜지는 일은 공식에도 없다: 이 버프는 `isSilenceable`·`isStunnable`·`isFreezable`·`isLevitatable`이 모두 거짓이라 `Buff._UpdateIsEnabledIfNotFinished`가 끄지 않음(공식 클라에서 확인).
  - 위셔델의 혼령의 그림자: 스킬 `sktok_wisdel_wward`(RangedAttack)의 ON = 쏠 때 → fx `burst`에 착탄음과 함께(sim은 쏘기와 맞히기가 한 순간).
  - 켈시 에스페란타 S3: 수송 시작(`Talents/-1` StartTransporting START → fx `kalts2Takeoff`), 비행 `projectile_chr_kalts2_s3_2` REACH와 착지 재배치
    (`CommonAbility/RespawnBorn` BuffDuringCastingFixed audioSignal `kalts2_respawn_range`) → 둘 다 fx `teleport`. 2026-12-11부터 앵커가 손패로 오지 않아 이 셋과 앵커 BORN은
    대전에 안 나온다(`diy.md` 「선발 추가 3명」, 도달 시험 `OUT_OF_REACH`).
  - 안젤리나 더 멜로우 위시(CN 클라): 모델의 `AudioWhenPlayAnimation`이 클립 Born·Skill_1_Begin → `aglna2_born`, Skill_2_Begin → `aglna2_s_2[Begin]`,
    Skill_3_Restart_Begin → `aglna2_restart`(`ON_PLAY_ANIMATION`, 이 뱅크 셋뿐) — 배치(비행 착지는 안 냄)·S1 시작·S2 활공에서 모델이 돌아올 때(`ChantWithProjectileBeforeSkill`
    `_afterEndAnim` Skill_2_Begin → fx `dash`의 `shared/aglnaGlide.js aglGlideBack`초 뒤 — 화면이 그 클립을 트는 순간과 같은 식. 2026-12-17까지는
    吟唱 끝 `chant`초 뒤라 화면의 클립보다 약 0.8초 늦었다; 재발 방지: 원인 제거 — 키트·화면·이펙트가 한 함수를 읽음)·S3 귀환 비행 시작(`RestoreAbility` 클립, fx `aglnaFlight` `signal: 'comeback'`)에 sim 순간으로
    낸다(렌더러 클립이 아니라 모델 없이도 남). [추정·CN: 클립 시작에 냄 — 클래스가 CN 전용] [추정·CN: S1은 시작 때 Skill_1_Begin — S1 모드가 Born을 그
    클립으로 바꿈] S2 활공 투사체 BORN(fx `dash`), 맞은 적마다 공중 띄우기·지면 속박(`aglna2_s_2[enemy]` CreateBuff audioSignal → sim 'status'의
    적용자로 가림; 하한: 이미 그 상태인 적은 새 'status'가 없어 무음), S3 비행 몸체 `projectile_chr_aglna2_s3_fly` BORN(fx `aglnaFlight` 시작; [추정·CN:
    귀환은 같은 투사체의 Comback 이동이라 새 BORN 없음]). S3 시작음은 `ON_SKILL_START.skchr_aglna2_3.move_like_projectile.skill_start`
    (`skill-sfx.mjs` `START_BANKS`; 그동안 S3 시작음이 없었다) [추정·CN: 스킬 시작에 냄 — MoveLikeRespawnByProjectileBehaviour가 CN 전용].
  - 트라고디아의 본능의 부름: 유인 능력(`Talents/1` ProjectileToTileAbility, 별칭 attract) START와 그 투사체 HIT → 유인한 적마다(fx `lure`) [추정·엔진:
    적마다 한 번 시전 — 능력이 부르는 주기는 안 읽음]; 떠날 때 — 스킬의 `extra.0` = `Boom`(스킬 프리팹 `_extraAbilities` 첫째, 유인한 적이 닿아 떠날 때만:
    `token_phatm2_encdool_kill` ON_BUFF_TRIGGER), `token_encdool_boom_start`(같은 버프 FINISH), x-1의 적마다 `phatm2_s_2[damage]` 시작 `token_encdool_boom_hit`
    (뱅크 한도 2) → fx `aoe` `phatm2:call`에 `boom`·`n`을 실음(표시용, golden 무변화); 그 버프의 틱마다 `phatm2_s2_boom_damage`('dmg' 9번째 칸 순간).
  - 토가와 사키코 S2: `ToggleSkillWithEndAnimation.PlayBeginAudio`(공식 클라에서 확인)가 켜기 전이면 ON_SKILL_START, 켜져 있으면 ON_SKILL_FINISH를
    `skchr_oblvns_2.<지금 모드 번호>`로 낸다(`_appendModeIndexToBeginAudioSignal`, 피버 중이면 `_audioValidator`로 안 냄). 이 모드의 한 번뿐인 시전은
    모드 2 `S2_Atk`(스킬 `_defaultModeIndex`)에서 → 시작음은 `.2`(h1)인데 `skill-sfx.mjs`가 먼저 찾은 `.1`(h2)을 내고 있었다 → `START_BANKS`로 `.2`.
    `.1` START·FINISH는 목록에 `none`(켜진 토글 스킬은 자동 전투가 안 씀 — `_CheckToggleSkill`). 키트는 시전마다 음색을 바꾸므로(공식은 한 번 —
    diy.md 「사키코 S2」의 보류) 둘째 시전도 `.2`가 난다.
- 지금 목록(2026-11-04): `none`만 — 하루카 1·나이팅게일 2·토가와 사키코 2·파죰카 2·에이야퍄들라 7·위디 3(`todo` 0; 벨로네·비이·지마 더 레이징 타이드·Mon3tr의 20개와 슈·리·
  에벤홀츠의 11개, 제시카 더 리버레이티드·파죰카의 5개, 쏜즈 1개는 아래 「버프·커스텀 트리거 소리」. 유넥티스는 처음부터 다 남; 파죰카 둘·에이야퍄들라 일곱은 `none`).
- 규정 선발 둘(2026-11-17, 맹약 기물도 같음; 공식 클라 프리팹·버프 템플릿):
  - 엑시아 더 뉴 커버넌트 `ON_ABILITY_START.char_1041_angel2.attack.5.Burst` → `none`. 모드 5는 S1이다(`_modes`: Default·S2·S2_Down·S3·S3_Down·S1·S1_Burst_Mode — S3이 아님). 그 모드 공격
    묶음의 `_burstAttack`(`S1_Burst`, 남은 탄 일제 사격)이고, 스킬 `skchr_angel2_1`은 `BurstCastSkill`(`_canDiscardRemainingCount` 1, `_burstOnOverload` 0)이라 손으로 끌 때만
    그것을 쏜다(`UseDiscardAbility`; `OnCastFinish`는 안 부름 — 위 「공격 소리 신호」의 혼 S2 `Full Burst`와 같음). 卫戍协议 자동 전투에는 손으로 끄는 일이 없다. 같은 이름의 ON 뱅크는 `attack.5` START와 파일이 같아 「남」.
  - 리드 더 플레임 섀도우 `ON_PROJECTILE_REACH.projectile_chr_reed2_aoe_effect` → 이음(2026-11-17). S3 중 번짐 표식(`reed2_t_1[skill_3_diffuse]`)을 가진 적이 쓰러지면 그 버프의
    ON_OWNER_KILLED가 쓰러진 적의 발밑(FOOT)에 이 투사체를 쏘고(키는 블랙보드 `projectile`), 투사체는 곧바로 닿아 `reed2_debuff_boom_01`을 튼다 — 키트의 fx `scorchBurst`와
    같은 순간이다. `kit-sfx.mjs` `reed2:s3boom` + `audio.js kitHitKey`의 `scorchBurst`(그녀의 것만): 번짐 한 번에 `p_aoe_fireexplo_h` 한 번(뱅크 한도 2, `popOldest`), S3 밖의
    처치는 번짐도 소리도 없음. 번짐의 피해는 버프 피해라 모드 착탄음은 여전히 안 난다(「공식 소리 신호 잇기」 주기 피해 줄). 맹약 기물과 규정 선발이 같은 키트. 재발 방지:
    `test/audio-skill-projectiles.test.js` 「焰影苇草 S3 spread sound」. [화면 미확인]
- **도달 시험**(2026-11-17, 위 둘째 줄의 하한을 메움): 위 시험은 파일이 매니페스트 어딘가에 있으면 「남」이라, 다른 유닛이 같은 파일을 내면(흔한 스킬
  시작음 `b_char_defboost` 등) 그 오퍼레이터의 순간이 무음이어도 통과했다. 소리 훑기(더미 셋·12초·곧바로 시전)는 시전 전 일반 공격·스킬 끝까지·적 처치·소환물과
  자신의 쓰러짐을 못 봤다. `test/audio-pick-reach.test.js`는 선발 × 스킬을 그 시즌 데이터로(`test/helpers/audio-sweep.js`) 시전 전 5초 → 시전 12초 → 스킬 끝까지(최대
  40초 더) → 적을 그 오퍼레이터가 처치 → 소환물·자신이 쓰러짐까지 돌린다. 세 판 어디서도 안 난 뱅크 중 그 오퍼레이터 자기 항목(`sfx.units`의 자신·소환물, 코드가
  든 `sfx.kit` 키, 공통 `sfx.battle`)에도 파일이 없는 것은 `test/audio-pick-reach-list.js` `UNREACHED`에 `none`·`todo`가 있어야 통과하고, 이제 나거나 자기 항목이
  생긴 항목은 실패한다. `ON_SKILL_SPECIAL_POINT`는 목록의 `MANUAL_STOP` 한 줄(수동 종료 — 위 「공격 소리 신호」 「안 한 것」, 16개). 자기 항목에 파일이 있는데 안 난
  뱅크(다른 유닛·스테이지 장치·단계 전환·시전 조건이 필요한 것, 2026-11-17 첫 실행 160개)는 `OUT_OF_REACH`에 이유가 있어야 통과한다(같은 날 다 적고 세기만
  하던 diagnostic을 단언으로 바꿈 — 아래 「이유 다 적음」). 뱅크 모음은 위 시험과 같은 `pickBanks`.
  - 첫 목록(2026-11-17, 작업표 `link_sheet.py`): 나이팅게일 S3 능력 `skchr_cgbird_3`의 START(`b_char_defboost`) → `todo`(S3 시작은 `ON_SKILL_START`의 필드 루프만 남;
    그 능력을 언제 시전하는지는 안 읽음) — 같은 날 이음(위 「스킬 시전 능력 소리」 공용 시작음, 같은 꼴 10개)·목록에서 지움. 이 시험이 나이팅게일만 잡은 것은 다른
    아홉의 파일이 자기 항목(다른 스킬 시작음)에 있어서다 — 「자기 항목에 파일」은 그 순간에 난다는 뜻이 아니다. 나이팅게일 `projectile_chr_svash2_s3_bird`·`_self` → `none`(실버애쉬 더 레인프로스트 S3의 새 — 「bird」가 나이팅게일 환영의 코드라
    모임). 에이야퍄들라 `ON_PROJECTILE_REACH.projectile_amgoat_s2_b`, W `ON_PROJECTILE_REACH.projectile_cqbw` → `none`(그 키를 가진 클라 노드 없음 — 실제 투사체는
    `projectile_amgoat_s2`·`projectile_chr_cqbw`).
  - **판 조건**(2026-11-17): 훑기 판에는 정비 단계에서 놓는 손패 소환물이 없었다. 왕(`char_2027_wang`)의 22개는 모두 바둑돌(`token_10064_wang_stone1`)이
    필드에 없어서였고(S1을 시전해도 바둑돌 fx가 없던 까닭 — 바둑돌은 정비 때 놓은 것만 필드에 나오고 S1·S2는 손패만 채운다), 메커니스트(`char_4230_mcnist`)의 15개 중
    14개는 구조적 원리(`token_10069_mcnist_mcgraf`)가 없어서였다. 이제 시험의 `onBoard`가 그 시즌 `tokens`에서 그 오퍼레이터의 재능이나 그 스킬이 만드는
    배치 가능 소환물(`placeable`, 정비의 `grantTokensFor`와 같은 조건)을 배치 한도까지 놓는다. 범위가 제 칸뿐인 것(바둑돌 = 함정, 구조적 원리 = 저지)은 더미가 선
    칸에, 나머지는 더미 옆 빈칸에 더미를 보게 놓는다. 비행 더미 둘도 더한다: 왕 S2의 바둑돌·따라붙는 바둑돌은 공중 유닛에만 터진다. 남은 것은 `test/audio-pick-reach-list.js`
    `OUT_OF_REACH`에 이유를 적는다(메커니스트 S2 배리어가 깨질 때 `mcnist_s_2_shield` — 더미가 피해를 주지 않는다). 이유가 붙은 뱅크가 이제 나면 시험이 실패한다.
    이유가 없는 것은 diagnostic이 센다(같은 날 160 → 100: 왕 0·메커니스트 0(이유 하나), 판 조건으로 함께 준 것 — 켈시 에스페란타 10→6, 제시카 더 리버레이티드 8→6, 트라고디아 7→1,
    안젤리나 더 멜로우 위시 5→0, 파죰카 4→0, 위디 4→2, 사일런스 더 패러디그매틱 2→1).
  - **판 조건 둘째**(2026-11-17, 켈시 에스페란타 6·하루카 9·유키 마코토 9·Mon3tr 8·제시카 더 리버레이티드 6): ① 아군을 4초마다 다치게 한다(절반 넘는
    아군을 최대 체력의 40%로) — 의료는 다친 아군이 없으면 휘두르지 않는다. 늘 다쳐 있게 하지 않는 것은 유키 마코토 S1 오르페우스가 절반 아래 아군이 없을 때만 마법
    공격을 하기 때문이다. ② 스킬 끝을 기다릴 때 인형사의 <대역> 시간도 기다린다 — 유키 마코토의 스킬은 바뀌자마자 끝나고, 돌아오는 교체가 총공격이다. ③ 정비에서
    오퍼레이터 옆에만 놓는 소환물(`ownerBeside`: 제시카의 기동 방패)은 그녀가 보는 칸(첫 더미 칸)에 놓는다 — 그쪽으로 돌고, S3 포탄은 방패가 옆에 있어야 쏜다. ④ 훑기가 스킬
    때문에 미리 놓는 소환물(Mon3tr의 재구성체, 10,3)도 더미 옆으로 옮긴다 — S3은 그녀를 재구성체 자리로 데려가 더미에서 멀어졌다. ⑤ 비행 더미의 마법 저항을 50으로
    둔다(`test/helpers/audio-sweep.js`) — 약점 피해(유키 마코토 S3 타나토스)가 거기서는 물리를 고른다. 다섯 명의 38개 → 16개, 같이 준 것은 슈 7→5, 늘어난 오퍼레이터
    없음(diagnostic 100 → 60, 21명). 남은 16개는 `OUT_OF_REACH`에 이유를 적었다: 공격하는 더미가 없음(하루카 거품 깨짐·S3 띄우기와 그 틱, 유키 마코토 S3 오르페우스 교체와
    그 치료), 더미 체력 1e9(유키 마코토 S2 처형), 켈시 에스페란타 S2가 아군을 쏘는 것은 범위에 적이 없을 때뿐, 제시카의 스파인 이벤트 `skill_1`·`skill_3`(판에 모델이 없고,
    모델 없는 유닛의 대체 `_spineStrike`는 `Attack_<n>`·`Skill_<k>_<n>` 값만 받음).
  - **이유 다 적음**(2026-11-17, 나머지 21명 60개): 판 조건 하나를 더했다 — 그 플레이어의 DP를 99 아래로 내리지 않는다(훑기는 DP를 안 주어 리가 상인 비용을 못 내고
    9초에 떠나, S2 표식이 5초 뒤 터지는 것을 못 봤다; 리 1→0, 다른 이름은 그대로). 남은 59개는 `OUT_OF_REACH`에 이유를 적고, diagnostic은 「이유 없는 뱅크면 실패」로
    바꿨다. 이유: 더미가 움직이지 않음(트라고디아 본능의 부름(`token_10054_phatm2_encdool`)의 Boom, 슈 S3 【播种标记】(파종 표식)과 되돌림), 공격하는 더미 없음(토스카 S1 배리어, 쏜즈 S2 가시, 사일런스 더
    패러디그매틱 S3 불사), 다른 오퍼레이터가 없음(토스카 S2 사격·S3 효과 둘, 만트라 S3 넘친 마비), 더미 체력 1e9(로고스 S1 처형과 그 뒤 탄), 막은 적이 없음(슈 일반
    공격 — 범위가 제 칸, 유넥티스 — 막지 않으면 SP 없음이라 스킬을 못 씀 6개, 쏜즈 근접 공격 4개), 정예가 아님(에벤홀츠 S3, 벨로네 S3 다음 【이동】), 판의 횟수·위치
    (비비아나 S3 두 번째 시전, 비이 — 표식 없는 더미가 늘 있어 에너지를 셋 못 모음, 스테인리스 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`) — 진짜 적이 다 쓰러져야 공격받아 충전, 만트라 S1 신경 게이지,
    지마 더 레이징 타이드 고지대 — 그녀의 대상(10,6) 둘레에 고지대 없음, 리드 더 플레임 섀도우 — S3 중 처치 없음, 토가와 사키코 S2 빈 오르간 음표), 스파인
    이벤트(지마 더 레이징 타이드 5·비비아나·아이린·유넥티스), W `projectile_cqbw_s1`(그 키를 가진 클라 노드 없음 — 작업표 `link_sheet.py`; 적 W의 키와 짝).
    `gap:` 12개는 판이 닿는데 우리 소리가 다른 파일을 내는 곳이다: ① 시전형 스킬 능력의 ON·HIT가 그 스킬 모드의 공격 큐(`modes[i]`)에만 있고 `castCues`가 없어 시전이
    공격 전에 끝나면 시작음만 남(토스카 S1 ON·HIT·S2 ON, 위디 S3 ON·HIT, W S1 ON), ② W 키트 fx의 소리 없음(적 방향(`token_10008_cqbw_box`) 지뢰 `sktok_cqbw_token` ON — 떠나는
    소리만, D12 폭탄 붙음·터짐 `projectile_chr_cqbw_s3` REACH·HIT — 스킬이 끝난 뒤라 `kd[2]`가 안 받음), ③ 토가와 사키코 음표의 탄생(재능 지속 공격의 빈 음표가
    RangedMulti 공격 큐 `_h`를 냄, S3 오르간 음표 둘은 탄생 소리 없음), ④ 나이팅게일 S2 아츠 실드 치료의 능력 HIT(`b_char_addshield`) — 아래 치료 착탄과 같은 꼴(2026-11-28 이음).
    ①은 2026-11-28 이음(위 「스킬 시전 능력 소리」 모드 없는 시전형 스킬), ②·③도 같은 날 이음(아래 「W의 지뢰·D12」, 「토가와 사키코 음표의 탄생」).
  - **W의 지뢰·D12**(2026-11-28, 공식 클라 스킬·투사체 프리팹): 적 방향(`token_10008_cqbw_box`) 지뢰의 토큰 스킬 `sktok_cqbw_token`은 공격 능력이다 — `_timeMode` 2(SPECIFIED),
    `_preDelay` 1.5, `_waitForAttackEvent` 0이라 시전 시작(적이 다가와 켜짐, 시전 이펙트 `cqbw_skill_02_start` = 사건 2) 1.5초 뒤 `OnSpellStart`(사건 4, 이펙트 `cqbw_skill_02_hit_01`)에서
    ON을 낸다. 그 뱅크 `ON_ABILITY_ON.sktok_cqbw_token`(`e_skill_wc4explo`)은 켜질 때가 아니라 **터질 때**다(START 뱅크는 없음 — 켜질 때는 무음). 키트 fx `cqbw:mineHit`에 잇는다.
    S3 D12 폭탄 `projectile_chr_cqbw_s3`(`_immediatelyReach`, `_delayAfterReached` 3초, `_onlyCheckHitWhenStop`, 맞힘 수 `_hitNumType` INFINITY): 붙는 순간 REACH(`e_skill_wcountdown`,
    키트 fx `cqbw:bomb` — 폭탄마다), 멈출 때 그 자리 둘레에서 맞힌 적마다 HIT(`e_skill_wc4explo`, `cqbw:bombHit`의 `n` = 맞힌 적 수, 뱅크 한도 2·`popOldest`). 대상이 쓰러져 일찍 터졌는데
    둘레에 적이 없으면(`n` 0) HIT도 없다(그림 `cqbw_skill_03_hit`은 멈출 때라 그대로 남). 전에는 셋 다 무음이었다 — 폭탄은 스킬이 끝난 뒤 붙고 터져 `kd[2]`가 안 받았다.
    도달 목록에서 W 항목이 다 빠졌다: 지뢰·D12가 `e_skill_wc4explo`를 내자 적 W의 키 `ON_PROJECTILE_REACH.projectile_cqbw_s1`(클라 노드 없음, 같은 파일)도 파일로 「닿음」이 되어 그 `none` 줄도 지웠다.
    터진 지뢰가 물러날 때는 소리가 없다(2026-12-08) → 아래 「소환물·장치의 죽음 소리」.
    재발 방지: `test/audio-skill-projectiles.test.js` 「W mine and D12 sounds」, `test/audio-pick-reach.test.js`. [화면 미확인]
  - **토가와 사키코 음표의 탄생**(2026-11-28, 공식 클라 캐릭터 프리팹 — 작업표 `link_sheet.py`): 공격 묶음(`Body/Attack`)은 두 자식 RangedMulti(공격, 투사체
    `projectile_chr_oblvns` 등)와 RangedAlways(대상 없이도 치는 재능1 지속 공격)이고, RangedAlways에는 능력 뱅크가 없다(`attack.<n>.1`만 있음) — 그 소리는 모드마다 제
    투사체의 BORN뿐이다: Default `projectile_chr_oblvns_talent`(`p_atk_MJCkyrdnt`), S2 피아노(`S2_Atk`) `_s2_t`, 오르간(`S2_AttackSpeed`) `_s2_slow_t`, S3 `_s3_phy`. 전에는
    키트의 빈 음표('atk' 대상 없음)가 RangedMulti의 ON(`_h`, S3에서는 START `p_atk_MJCkyrdslnt`까지)을 냈다(`audio-cond-group-list.js`가 이 자식을 「대상 없는 대체라 안 남」
    `none`으로 잘못 적었음). 이제 키트가 'atk' 5번째 칸에 `RangedAlways`를 실어 `audio.js`가 공격 큐를 하나도 안 내고('atk'의 `k`가 빈 목록), 빈 음표의
    `oblvnsNote` born에 키트가 그 모드의 BORN 키를 `k`로 싣는다(`op-oblvns.js noteSound`, `b` 1인 음표와 `s3m`)(`kit-sfx.mjs` `oblvns:<종류>Born`; 피아노·오르간은 스킬이 꺼진 뒤의 음색이라 공격 큐의 모드로는
    못 가림). S3 오르간 음표(`ExtraAttackMagic`의 두 자식 모두 `_s3_mag`)는 공격이든 빈 공격이든 음표마다 `_s3_mag` BORN(`p_atk_MJCkyrdnt_p`) — 전엔 무음. 공격의 음표 BORN은
    전처럼 공격 큐(S3 `_s3_phy`), 나머지 공격 투사체는 BORN 뱅크가 없다. 재발 방지: `test/audio-skill-projectiles.test.js` 「丰川祥子 note births」, `test/audio-pick-reach.test.js`. [화면 미확인]
    착탄은 음표 하나에 HIT 한 번이다(2026-11-28): 공식 `Projectile.OnHitTarget`이 투사체마다 `ON_PROJECTILE_HIT`을 한 번 내고, 그 뱅크는 음표 종류마다 키트 키
    `oblvns:<종류>`('oblvnsNote' hit의 `k`)가 낸다. 전에는 그녀의 피해('dmg')마다 휘두름의 'd' 큐도 났다 — 일반 공격 `projectile_chr_oblvns` HIT 두 번, S3 두 타의
    `p_imp_mjckyrdslnt` 세 번, S2는 한순간 시전 뒤라 Default 큐 `p_imp_mjckyrdnt`(틀린 파일)까지, S1·S3 오르간 음표는 그녀의 지난 공격 착탄을 가져가 `p_imp_mjckyrdnt`.
    그녀의 피해는 전부 음표에서 오므로 키트가 피해마다 `k` `[]`를 실어(`hitK: []`) 'dmg'에서 착탄 소리를 내지 않는다(지속 공격 음표의 HIT `_t` 뱅크는 공격 음표와 같은 파일·상한).
    재발 방지: 같은 시험 「each note that lands sounds its projectile's HIT once」(S1·S2·S3).
  - **치료 착탄 뱅크**(2026-11-17 찾음, 2026-11-28 이음): 치료 투사체가 아군에 닿을 때 우리는 공용 `ON_MODIFIER_HEAL`(`sfx.battle.heal`, `p_imp_heal_n`)만 내고, 그 투사체의
    자기 HIT·REACH 뱅크는 내지 않았다 — Mon3tr 일반·S1·S2 치료, 하루카 S1·S3(스킬 중 공격은 치료), 켈시 에스페란타 S2의 아군 사격, 나이팅게일 S2 아츠 실드의 능력 HIT(`b_char_addshield`).
    공식 클라에서 확인: 둘 다 난다. `Projectile.OnHitTarget`은 투사체 종류(`Projectile.Type`)가 2(ONLY_GRAPHIC)가 아니면 맞은 대상 자리에서 `ON_PROJECTILE_HIT`을 내고(위
    「공식 소리 신호 잇기」 `_playAudioWhenSelect`), `BattleController.CreateProjectile`은 보통 투사체를 종류 0(NORMAL)으로 만든다 — 2는 투사체를 가로챈 유닛(`TryHookProjectile`)의
    그림 사본뿐이고 그 논리 사본(1)이 HIT을 낸다. 치료라고 다른 종류가 아니다. 따로 `Entity.OnAppliedModifier`가 치료 수정치마다(`IS_CONTINUOUS` 깃발이 없으면) 그 유닛 자리에서
    `ON_MODIFIER_HEAL`을 낸다. 이제 `audio.js _healImpact`: 치료자의 'atk'이 아군을 겨누면(`aimedHeals`) 그 아군의 'heal'(e[3] = 치료자)에서 휘두름의 `d` 큐를 내고, 그 모드에 착탄
    큐가 없으면 스킬의 `kd`(Mon3tr S1 `projectile_chr_monstr_s1`) — 피해의 착탄과 같은 규칙. `RangedHeal` 능력 자신의 HIT(레코드키퍼)는 2026-12-02부터 착탄이 아니라 그 'atk'에서
    낸다(위 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」; 같은 날 위디 S3 HIT의 도달 시험 `gap:`도 지움). 연쇄 치료의 튕김('chainHeal')은 HIT만(`r` 빼고)·연쇄음은 그 순간 한 번(「연쇄 공격 소리」와 같음).
    치료 공격이 겨누지 않은 치료(재능·스킬 자체의 치료·재생)는 공용음만. 보통 의료의 치료 투사체 HIT 뱅크는 공용 파일과 같아(`projectile_chr_rmedic`·`_amedic` → `p_imp_heal_n`)
    같은 파일이 두 뱅크로 겹쳐 난다(공식도 같음). 도달 시험의 `gap:` 6개가 닿음으로 바뀌었고, 켈시 에스페란타 S2 둘은 판 한계(범위에 적이 없을 때만 아군을 쏨)만 남음. [화면 미확인]
  - 재발 방지: `test/audio-pick-reach.test.js`.
  - **지속 치료**(2026-11-28, 공식 클라에서 확인): `Entity.OnAppliedModifier`는 치료 수정치에 `IS_CONTINUOUS` 깃발(`Modifier.SharedFlagIndex` 0)이 없을 때만
    `ON_MODIFIER_HEAL`을 낸다. 그 깃발은 `Modifier.NewHeal(isCont)`만 달고, 참을 넘기는 것은 `ApplyHeal` 노드의 `_isCont`뿐이다(다른 치료 노드 —
    `AdvancedApplyHeal`·`FixedValueHeal`·`HealViaMaxHpRatio`·`AOEHeal` 등 — 은 늘 거짓). 버프 템플릿(EN·CN)의 체력 치료 노드에는 참이 없고(원소 치료 셋뿐),
    치료 능력(`Heal`과 그 하위, `Heal.NewHealNode`가 `_isCont`를 `ApplyHeal`에 넘김)에서 참인 것은 이 모드의 오퍼레이터·소환물 중 프틸롭시스(`char_128_plosis` Default·S2
    `Body/Heal`)와 메딕프로브(`token_10000_silent_healrb`, 사일런스 S2)뿐이다. 그래서 둘의 치료에는 공용 치료음이 없고, 착탄음(위 「치료 착탄 뱅크」, 프틸롭시스의
    `p_imp_heal_n` HIT)은 그대로 난다. 재생(`hpRecoveryPerSec`)은 `Entity._UpdateHpRecovery`가 체력을 바로 올려 수정치가 없으므로 공용음도 없다 — 우리 재생 틱은
    전부터 `silent`라 같다. 초당 회복 버프(루멘 재능의 비, 에이야퍄들라 더 크비트 아스카 재능의 안개, 우쿠시크 S2 `continues_heal` 등)는 `AdvancedApplyHeal`이라 공식도 틱마다 공용음을 낸다.
    `_skipModifierEvent` 치료도 `OnAppliedModifier`의 치료음 갈래는 그 깃발을 보지 않아 공용음이 난다. 데이터: `tools/local-extract/attack_timing.py`가 능력의
    `_isCont`를 `cont` 1로 → `build-data.mjs abilityTiming` → `attackAnim…cont` → `ai.js doHeal`의 치료 옵션 `cont` → 'heal' 사건 6번째 칸 1 → `audio.js`가 공용음을 뺌.
    재발 방지: 원인 제거 — 추출기가 프리팹의 `_isCont`를 읽음; `test/audio-heal-continuous.test.js`(실제 매치 경로, 공용음 갈래). [화면 미확인]

## 공식 소리 신호 잇기 (2026-11-07, 연결 작업표 `link_sheet.py` + 공식 클라)
- **스킬 시작음의 `deferStart`**: 전에는 ON_SKILL_START가 없는 스킬의 시작음을 모두 대체음으로 보고, 공격이 있으면 끝까지 안 냈다. 그런데 그 뱅크가 `b_char_atkboost` 같은 강화음이면 모드의 공격이 그 파일을 내지 않으므로, 공격하는 스킬에서는 시작음이 아예 없었다(엑시아 S2·S3, 프로스트리프 S2, 폰사이러스 S2 등 45곳). 이제 모드가 그 파일을 낼 때만 기다린다(`skill-mode-sfx.mjs modeNamesFile`, `plan.mjs`). 아스카론 S1처럼 공격이 같은 파일을 내는 스킬은 그대로. 근거는 시전형 스킬이 켜질 때 자기 능력을 시전하고 그 START가 나는 것(위 「스킬 시전 능력 소리」). [화면 미확인]
- **`_playAudioWhenSelect`**(`SelectorHitBehaviour.DoSelectTargetToHit`, 공식 클라에서 확인): 대상을 찾기 전에 `PlayBehaviourAudio`를 부르므로 틱마다 적이 없어도 한 번 난다 → 크리스틴 S2·그레이 더 라이트닝베어러 S2의 구체(`ON_PROJECTILE_BEHAVIOUR_TRIGGER`). 그다음 찾은 적마다 `DealHitTarget` → `Projectile.OnHitTarget`이 그 타격의 `ON_PROJECTILE_HIT`을 낸다(공식 클라에서 확인, 2026-11-17). 그래서 적을 맞힌 틱은 두 뱅크가 같이 나고, Miss.Christine S2의 틱 키트 소리 `christ:s2tick`(`p_imp_blkcrstnb_h`)과 스킬 피해 대체 타격음(`_skillImpact`의 `kd[1]` = `ON_PROJECTILE_HIT.projectile_chr_christ_s2` `p_imp_blkcrstn_h`)이 같이 나는 것은 겹침이 아니라 공식대로다. 한 틱에 여러 적을 맞혀도 우리는 `SKILL_HIT_GAP_MS`로 한 번만 낸다. [화면 미확인]
- 이은 것(`kit-sfx.mjs`, `audio.js`, 키트의 표시용 fx — golden은 fx 수만 움직임) [화면 미확인]:
  - 홈바운드: 착지 REACH, 끝 STOP, 틱 `hbound_s1_dot`·`hbound_s2_dot`(S2는 무거운 적의 `[heavy_damage]`만, `[buff]`에는 PlayAudio 없음), 타일로 던질 때만 `HitTile`의 ON `.2`(`HitEnemy`에는 ON 뱅크 없음). `hbound_s_2_heavy`는 PlayAudio가 있으나 뱅크가 없어 공식도 무음.
  - 리프레사 S2: 시전당 ON 한 번, 착탄 REACH. 체르니: S2 `FinalAttack`의 START, 재능 반사(`pianst_t[InverseDamage]`). 브리지드 S2: 베기 `brigid_s2_cut_audio`(kitHit의 `n`은 프리팹 번호라 횟수로 세지 않음). 무스: 재능 공격의 두 타격마다 `T.1` HIT(첫 타격은 'atk', 둘째는 'dmg'의 `k` — 2026-12-10까지 둘째 타격은 이 소리가 안 났다).
  - 미틈: S1 폭발 `explode`, S2 전환 `state_change`, 체리 3호 복귀 `T.1` START. `trshrb_t_1[fakedeath]`는 PlayAudio가 있으나 뱅크가 없어 공식도 무음. 로베르타: 장치 가동(`robrta_mach_running[audio]`), 층이 막은 타격마다(`robrta_mach_t[audio]`), S2 끝 클립의 `ON_ABILITY_ATTACK_FINISH`(민트 S2와 같은 길, 쓰러질 때는 안 남).
  - 클로저: S1 방패(`closur_s_1[block]`), S3 비행기(`closur_s3_airplane`), 지휘 센터 전술점 형태(`closur_ourbase[fake_death]`), S2·S3 범위 고리 시작(`closur_ourbase[eff]` 0.6초 주기가 만드는 버프의 audioSignal) [추정·엔진: 그 0.6초가 시전과 어긋나는 정도는 안 따지고 가장 긴 대기로 냄]. `closur_ourbase_s1`~`_s3`는 EN·CN 클라의 어느 버프 템플릿·프리팹도 내지 않아 무음.
  - 쏜즈 더 로드스타: 재능 2 `thorn2_t_2_start`(`Talent/2/global_ally` `_passiveBuffs`의 `thorn2_t_2[audio]`), 배치 때 한 번. 옛 문서의 「거는 곳을 못 찾음」은 작업표가 `_passiveBuffs`의 값을 신호로 안 봤기 때문.
- 안 이은 것: `ON_SKILL_SPECIAL_POINT`(오로라 S2·퀘르쿠스 S1, 수동으로 끊을 때만 — 위 「공격 소리 신호」). 오로라 `shield`는 스파인 이벤트로 이미 난다(`spineEvent`). 에단 배치 더빙은 `sfx.units.char_355_ethan.dub`로 한국어·일본어가 나고, `link_sheet.py`의 `MISSING`은 작업표가 `@KR`·`@JP`를 못 읽은 것이었다(고침). `@CN_MANDARIN`은 이 판이 제공하지 않는 언어.
- 은행 팽·폰사이러스·바르카리스는 막은 적을 두고 전투를 돌려 보니 평타·스킬 소리가 나서 따로 이을 것이 없다. 프로스트리프도 원거리 공격과 스킬은 나지만, 근접 `ON_ABILITY_HIT.char_193_frostl.combat`은 안 난다: 위 「공격 소리 신호」의 영주 줄(sim의 영주는 저지 중에도 원거리로 쏨)과 같은 이유.
- **주기 피해의 착탄음**(`audio.js` 스킬 피해 표, 키트 `moment`로 표시하지 않음: `moment` 이름은 렌더러가 그 프리팹을 그리는 값이라 이펙트가 겹친다): 공식 착탄음은 능력·투사체의 HIT에서 나고, 아래는 버프 템플릿의 피해라 HIT가 아니다. 페넌스 S2 맥동(`judge_s_2[aoe]`, 자기 `judge_s_2[audio]`만 남), 리드 더 플레임 섀도우 S3 틱·번짐(`reed2_t_1[skill_3_dot]`·`[skill_3_aoe]`, PlayAudio 없음), 티티 S3 깨우는 피해(`titi_s_3[dmg_ticker]`, 자기 `titi_s_3[awake]`만)와 그동안의 재능 피해(`titi_t_1[enemy_sleeping]`은 `titi_t_1`만, `[passive]`는 무음). 산탈라 S2 고드름은 공격이고 그 투사체(`projectile_chr_sntlla_s2`)의 REACH가 나므로 그대로 착탄음이 난다. 브리지드 S2 베기(`brigid_s2[cut]` ON_BUFF_TRIGGER: 피해 뒤 PlayAudio `brigid_s2_cut_audio`만)도 버프 피해라, 키트 소리 `brigid:cut` 위에 모드 착탄음 `p_imp_wtlphrbgd_h`가 베기 한 번 걸러 또 나던 것을 끔(2026-11-17). 재발 방지: `test/audio-impact-sweep.test.js`. [화면 미확인]
- **적**: 가상적: 관·현은 공격이 키트의 사격(`bosses.js pipeCore`)이라 'atk'이 없어 공격 소리가 하나도 안 났다 → 타격 순간(관은 2단계만 뱅크가 있음, 현은 ON)과 도착 폭발의 `ON_PROJECTILE_REACH`. 2026-12-16부터 키트가 'swing'을 보내 관 2단계의 START는 그 휘두름의 제 신호로, 현의 ON은 'swing' 11번째 칸의 키(타격 때)로 난다 — 'beam'의 키는 지움(휘두름과 함께면 START가 두 번; 시험 `test/audio-cue-links.test.js` 「가상적: 관 and 현」). 검은 뿔의 루울(`enemy_10144_xdelk_2`)은 8초 돌진 뒤의 피해가 스킬 소리의 3초 창을 넘겨 HIT가 안 났다 → 예고(`telegraph`)가 있는 시전은 첫 피해까지 기다린다. 무덤지기 석상·소용자·'갑주를 부수는 해머'는 무음이 아니다(`test/audio-enemy-silence-list.js`에 이유). 적의 모드 아래 스킬(`Modes/*/Body/Skills/*`)은 표를 다시 뽑아 매니페스트에 들어갔다(`char_audio.py`, 더해지기만 함). [화면 미확인]
- 확인: `test/audio-cue-links.test.js`(실제 전투 + AudioManager, 횟수까지; 첫 13개는 작업 전 코드에서 모두 실패), `test/audio-impact-sweep.test.js`, `test/audio-enemy-sweep.test.js`, `test/audio-dub.test.js`.

## 스킬·재능 투사체 소리 (2026-10-29, 공식 클라 — 캐릭터·스킬·투사체 프리팹)
- 공식: 스킬·재능·드론이 쏘는 투사체도 자기 뱅크를 낸다 — BORN(발사)·HIT(맞힌 대상마다)·REACH(도착)·STOP(멈춤)·
  BEHAVIOUR_TRIGGER(투사체 동작이 낼 때). 뱅크 이름은 투사체 키, 프리팹에 `_overrideAudioSignal`이 있으면 그 이름(라플란드 더 데카덴차의 늑대
  `…_funnel_1~3` → `projectile_chr_whitw2_funnel`, `…_funnel_s3_<n>` → `…_funnel_s3`, `…_funnel_s3_<n>_attach` → `…_funnel_s3_attach`).
  우리 도구는 이 필드를 읽지 않고 이름으로 맞춰 왔다(지금까지 결과는 같음). 소리는 `sfx.kit` 키(`tools/assets/kit-sfx.mjs`), 재생은 `public/js/audio.js`.
  sim 이벤트는 개수가 그대로(새 이벤트 없음 — 기존 fx·'dmg'에 필드만 더함)라 golden 무변화.
  - 크루스 더 킨 글린트(오퍼레이터) S2: 40타 뒤 모드 `S2_Sub`(4연사, `projectile_chr_kroos2_s2_2` HIT `p_imp_krossbow_s`/`_h` 가중 무작위) —
    위 「공격 소리 신호」의 스킬 중 바뀌는 모드 표에 키트 fx `quadShot`으로 넣음.
  - 미니멀리스트(오퍼레이터) S2: 스킬 프리팹 `skchr_malist_2`의 다음 공격이 두 발 — 첫 발 `_projectileKey` `…_malist_s1s2`(뱅크 없음),
    둘째 발 `_additionalProjectile` `…_malist_s2_2` HIT `p_imp_staffcannon_h` → 둘째 발(제 공격, `spell` 1) 프로필의 `hitK` `malist:s2`, 첫 발은 `hitK` `[]`(뱅크 없음).
  - 驭械术师의 풀어 놓지 않은 드론(쉐라·라플란드 더 데카덴차·락락·미니멀리스트 평타): 공식은 Default 모드 `Body/Funnel`(라플란드는 공격 아래
    `Funnel1~3`)이 따로 쏘는 투사체 — 그 HIT(`p_imp_funnel_d`·`p_imp_whtolfdrkslfnl_n`·`p_atk_elecwandfunnel_n`, 미니멀리스트 것은 뱅크 없음).
    sim은 드론 추가 피해를 공격 착탄과 같은 순간에 주므로(`ai.js resolveHit`, 태그 `funnel`) **'dmg' 7번째 칸 2**(`damage.js dotFlag`,
    `docs/SIM.md`)로 표시하고, 오디오는 그것을 공격 착탄 회차에서 빼고 키트의 `funnelK`('dmg' 10번째 칸)로 낸다(전에는 「스플래시」로 잡혀 평타 착탄음이 한 번 더 났다).
    스킬 중에는 그 스킬이 도는 모드의 드론(2026-11-04, 공식 클라에서 확인): 쉐라·락락 S1은 전용 모드가 없어 Default 드론, 라플란드 더 데카덴차 S1은 `S1Funnel1~3` 중 `…_s1_1`만 뱅크(`p_imp_whtolfdrkslfnl_d`, 키 `whitw2:funnelS1`), 락락 S2(`S2Funnel`)는 HIT 뱅크가 없어 무음. S1에서 둘째·셋째 드론은 무음(2026-12-10, 전에는 드론마다 `…_s1_1`을 냈다 — 키트 fx `drone`의 `k`를 드론 번호 0만 실음). 그녀의 S2(`…_s2_1~6`)는 `_overrideAudioSignal`이 `…_funnel_s2`라
    드론마다 HIT `p_imp_whtolfdrkslfnl_h`(`whitw2:s2`, 상한 1 — 2026-12-10, 전에는 드론도 본체 착탄음을 냈다): 드론의 타격마다 키트 fx `drone`이 `k`로 싣고
    그 피해는 착탄음을 내지 않는다(골든글로우와 같은 꼴, 2026-12-12). 재발 방지: `test/content/kits_alt_t6.test.js` 「6_18 荒芜拉普兰德 S1 / S2」.
  - 쉐라(오퍼레이터) S2: 풀어 놓은 드론 `Funnel_0`(`…_kjera_funnel_s2_1`)만 뱅크가 있다(`Funnel_1`의 `…_s2_2`는 없음) → 키트 fx `drone`에
    드론 번호 `i`를 실어 `i` 0의 타격마다 HIT `p_imp_funnel_h`, 그리고 그 투사체의 `TriggerAudioSignalBehaviour`(OnHitTarget: `_preDelay` 0.6초
    ÷ 능력 재생 속도 뒤 `PlayBehaviourAudio`, 공식 클라에서 확인)로 0.6초 뒤 `p_imp_funnel_end_h` [추정·엔진: 능력 재생 속도를 1로 봄].
  - 라플란드 더 데카덴차 S3: 풀려나는 늑대(순항 투사체) BORN `p_atk_whtolfdrksltr_s`(fx `drones` n마다), 돌아다니던 늑대가 적을 찾으면 그
    MovementController의 버프 `whitw2_find_target_mark`(SHOW_EFFECT `p_imp_whtolfdrkslfnlmrk` — fx `droneLock`), 붙은 늑대의 타격은
    `…_attach` HIT `p_imp_whtolfdrkslfnl_s`(fx `drone`에 `lock` 1; 전에는 순항 투사체 HIT `p_imp_whtolfdrksltr_s`가 났다 — 그것은 이제 돌아다니는 늑대의
    1초 펄스만).
  - 쏜즈 더 로드스타 S3: 스킬 프리팹 `Token` 능력이 오퍼레이터마다 던지는 `projectile_chr_thorn2_s3`(수명 0.5초)의 STOP `p_atk_trshldacyd_h` →
    S3 시전의 fx `zone`(`thrown` 1)의 `k` `[['thorn2:s3', 0.5 + 영역 시간]]` — 영역이 끝날 때(2026-12-08: 전에는 타격 순간, 그다음 던진 뒤 0.5초).
    공식 클라에서 확인: STOP은 `Projectile.StopMe` → `OnProjectileStop`이 내고, `Projectile.OnTick`은 시간이 `_lifeTime`에 닿으면 이동 틱보다 먼저 멈춘다.
    이동 `AdvancedMovement` TWO_POINTS는 던진 자리→칸을 시간 비율(`GetLerpRatio`는 비율 그대로)로 옮기는데, 전투 틱이 클라 Fixed Timestep 0.0333333을
    고정소수점으로 바꾼 값이라(`GlobalConsts.FIXED_DELTA_TIME_FP` → `BattleController.s_deltaPlayTimeFP`) 15틱이 0.4999995초 — `_lifeTime` 0.5에 못 미쳐
    15번째 이동 틱이 칸 0.1 안에 놓는다(`DoCheckReached`). 그래서 모든 유닛이 닿고, 블랙보드(`Token` 능력의 것 = 스킬 블랙보드, `Projectile.ActionController.Init`)의
    `projectile_delay_time`만큼 더 산다(`EnsureLifeTime`) — 재능 「심상」이 시전 때 그 값을 늘리므로 영역(닿는 때 0.5초 + 같은 값)과 함께 끝난다. 맞혀도
    (`_stopAfterFirstHit`·`_stopAfterMaxHit` 없음), 그녀가 떠나도(`_stopWhenSourceInvalid` 없음) 안 멈춘다. [추정·엔진: 그녀의 총구 점에서 3D 1.5 안의 칸은
    한 틱(0.75 안은 두 틱) 앞서 닿아 STOP도 그만큼 이르다 — 던질 때 총구 점의 자리는 안 읽음] 보스전(`AutoChessGameManager.StartBattle`의 스텝 모드)은
    틱이 0.05초(`AutoChessBattleConst.DELTA_TIME_FP_IN_STEPMODE`)라 다르나 sim은 보스전도 1/30이라 아직 안 맞춤. 재발 방지: `test/audio-skill-projectiles.test.js` 「each thrown unit: its STOP once …」. 영역(다각형 `projectile_chr_thorn2_s3_polygon`)이 닿을 때 칸이 둘 이상이면 그 `PolygonSelectorHitBehaviour`가
    `_audioSignal` `thorn2_polygon_appear`(`p_atk_trshldacyl_s`, 상한 2·popOldest)를 낸다(`OnProjectileReached`, 공식 클라에서 확인) → 키트 fx `seaArea`(칸이
    둘 이상일 때만 옴)의 `delay`(0.5초, 영역이 닿는 때) 뒤에 키 `thorn2:s3area`; 그녀 칸 하나뿐이면 무음(2026-11-28, 전에는 늘 무음).
    재발 방지: `test/audio-skill-projectiles.test.js` 「引星棘刺 S3 area sound」.
  - 쏜즈 더 로드스타 S1·S2의 때(2026-12-11): 던질 때의 fx `zone`은 비행 시간 `flight`만 싣고 소리가 없다. 닿을 때 같은 `key`로 다시 내는 `zone`이 REACH와 멈춤(STOP, 그때부터 영역 시간 뒤)을 싣는다 → rules/sim.md 「투사체가 닿고 멈추는 때」.
  - 쏜즈 더 로드스타 S1·S2(2026-12-08, 공식 클라에서 확인): 연금 유닛(`projectile_chr_thorn2_s1`·`_s2`, 수명 100초)은 이동 `AdvancedMovement`·
    `Thorn2S2AdvancedMovement`(`DoCheckReached`는 물려받음) TRACE_TARGET_WITH_SPEED로 대상에 닿을 때 스킬 블랙보드 `projectile_delay_time`(「심상」 연장 포함)만큼
    더 살아 영역이 끝날 때 멈춘다 → 키트 fx `zone`의 `k`에 `['thorn2:s1stop' | 'thorn2:s2stop', 영역 시간]`(STOP `p_atk_trshldacyd_h`). S1 착지 REACH
    `p_imp_trshldacy_d`(`Projectile.DealProjectileReached`)는 아군 오라라 타격이 없어 안 났다 → 같은 fx의 `thorn2:s1`. 재발 방지: `test/audio-skill-projectiles.test.js` 「a thrown unit's landing and stop (throwShot)」.
  - 틴맨 S1·S2와 포덴코 S2(2026-12-12): 던진 연금 유닛·병의 착지음(REACH)과 유닛의 멈춤음(STOP)이 안 났다 — 틱 피해가 제 소리(`tinman:s2`)를 싣거나 무음(`dot`)이라 스킬 착탄음
    (`kd`, 같은 REACH 뱅크)이 나올 자리가 없었다 → 쏜즈 더 로드스타와 같이 닿을 때의 `zone`(`shared/tier1.js throwShot`의 `onReach`가 돌려주는 `k`)이 싣는다. 틴맨 `tinman:s1reach`
    `p_imp_stmpnklch_d`·`tinman:s2reach` `p_imp_stmpnklch_h`, 영역이 끝날 때 `tinman:s1stop`·`tinman:s2stop` `p_atk_lchmyprdtvsh`; 포덴코 `podego:s2reach` `p_skill_flowerbullet`(STOP 뱅크 없음).
    프리팹에 `_overrideAudioSignal`은 없다. 재발 방지: 같은 시험. [화면 미확인]
  - 쏜즈 더 로드스타 S3 영역의 REACH(2026-12-12): `ON_PROJECTILE_REACH.projectile_chr_thorn2_s3_polygon` `p_imp_trshldacy_s`는 `thorn2_polygon_appear`와 따로, 칸이 하나여도 시전마다 한 번
    난다(`Projectile.DealProjectileReached`). 스킬 착탄음은 `kd`의 첫 큐(HIT)만 내서 안 났다 → 첫 유닛의 `zone` `k`에 `['thorn2:s3reach', 0.5]`. 재발 방지: 같은 파일 「引星棘刺 S3 area sound」. [화면 미확인]
  - 울피아누스 S1 닻의 멈춤음(2026-12-12, 공식 클라에서 확인): `ON_PROJECTILE_STOP.projectile_chr_ulpia_s1` `p_imp_wtrbatnchrbf`(상한 2)가 안 났다 → 닻마다 멈출 때 kitHit `ulpia:s1stop`(`op-ulpia.js`,
    `Battle.netToFront`의 `onStop`). `Projectile.StopMe` → `OnProjectileStop`이 어떻게 끝났든 한 번 낸다: 끌기가 끝남(목표·저지 범위에 닿음, 못 끄는 적, 시간), 나는 사이 노린 적이 쓰러져 닿아도 아무도 못 맞힘
    (`NetCatcherMovement.OnTick` — 닿는 그때), 시전이 끊김·침묵, 그가 쓰러짐. 잡은 적이 쓰러진 닻은 때가 다르다(`sim.md` 「투사체를 기다리는 시전」). 재발 방지: 같은 파일 「乌尔比安 S1 anchor stop」. [화면 미확인]
  - 위셔델(선발) 여진(2026-12-10, 투사체·스킬 프리팹 + 공식 클라): 평타·S1·S2·S3의 탄(`projectile_chr_wisdel_default`·`_s1`·`_s2`·`_s3`)은 저마다 `ScaleableHitBehaviour` 셋을 가진다 — 닿을 때 본체,
    0.15초 뒤 멈출 때 여진(`_onlyCheckHitWhenStop`), 모듈이 있으면 하나 더. 멈출 때의 타격도 `HitBehaviour.OnProjectileStop` → `DealHitTarget` → `Projectile.OnHitTarget`이라 맞은 적마다 **같은 탄의 HIT**을 한 번 더
    낸다(공식 클라에서 확인) → 여진마다 kitHit `wisdel:n`·`s1`·`s2`(상한 1, 과부하 포격도)·`s3`(전에는 S1 말고 모두 무음, S1의 첫 여진은 다음 둘의 소리를 냈다). S1의 0.5초·0.65초 여진은 `S1_Shock`
    (`DuoRangedAttack`)의 다른 투사체 둘 `…_s1_shock`·`…_s1_shock2`의 HIT(`wisdel:shock`·`shock2`, 같은 파일·상한은 따로). 재능 1 잔영 폭발은 `wisdel_t_1[projectile_shock]` PlayAudio `WISDEL_T_BOMB`(`wisdel:bomb`).
    키트의 `at`이 여진마다 시각과 소리를 함께 가진다(`op-wisdel.js blast`). 재발 방지: `test/audio-cue-links.test.js` 「the kits' events carry their buff and trigger sound keys in a battle」.
  - 나란투야(선발) 부메랑(2026-12-10, 투사체 프리팹 + 공식 클라): S2는 앞으로 0.5초 더 간 뒤 돌아서는 순간 `NarantS2Movement`가 `narant_projectile_comeback`(`p_atk_nghtmrdisrsnbk_h`)을 낸다 → fx `boomerangAhead`의 `k`
    `[['narant:comeback', 그 시간]]`. S3는 돌아온 부메랑이 손에 닿아 멈출 때의 STOP `p_atk_slyrnghtmrdisrsn_s` — 셋 중 `projectile_chr_narant_s3` 하나만 뱅크가 있어 공격마다 한 번(`NarantS3Movement`: 되돌아와 닿으면
    수명 0.01초가 남아 멈춤) → 회수 폭발 fx `aoe`의 `k` `narant:s3stop`. 그녀가 쓰러진 뒤에는 회수 폭발 없이 부메랑이 멈추는 자리에서 이 STOP만 난다(`boomerangStop` → fx `kitHit`; 2026-12-11, `sim.md` 「던진 사람이 쓰러진 부메랑」). 그 폭발의 피해는 버프 `narant_s_3[AOE]`의 `AOEDamage`(신호 `narant_s3_AOE_hit`, 뱅크 없음)라 무음(`k` `[]`; 전에는 S3 착탄음이 났다).
    재발 방지: 위와 같은 시험.
  - 위셔델(선발) S3: 공격 묶음(`_mainAbility`, 자식 모두)의 `AimEff`가 대상에 `wisdel_s_3_mark[target]`(audioSignal `WISDEL_S3_MARK`, `p_atk_dkmrcaygnam`)
    → 휘두름마다(`MainAttack`과 달리 `AimEff`에는 `_waitForAttackEvent`가 없어 시전 순간에 붙음, 공식 클라에서 확인). 포탄이 멈출 때(닿고 0.15초 뒤, 맞은 적이 없어도)
    `WISDEL_S3_BOMB_EFF`가 난다: 투사체 `projectile_chr_wisdel_s3`의 `_effectsWhenStop` `wisdel_skill_03_hit_02` 이펙트에 소리 부품 `OnPlayAudioPlayer`가 있다(`wisdel:s3stop`).
  - 아스트젠 더 라이트체이서(오퍼레이터) S3: `LinkEnemy`가 적을 하나 더 연결할 때마다 `halo2_s_3_link`(audioSignal 같은 이름, `p_imp_strbsvrmk_s`) →
    S3 fx `link`에서 새로 잠근 적마다(키트 `op-halo2.js`의 `link` `k`). `_lineAudio` `halo2_line_appear`는 뱅크가 없다.
  - 엑시아 더 뉴 커버넌트(오퍼레이터) 재능 「화력 무전」: `TalentBomb` 폭격 `projectile_chr_angel2_t1` REACH `p_imp_tlsrhgns_n` → 폭격이 터지는 fx
    `airstrike`(`tgt` 있음; S3의 토큰 사격은 `signal`).
  - 클레멘티아(선발, CN 클라 버프 템플릿·투사체 프리팹): S2 켜질 때 `clemnt_s2[emit_projectile]`가 객차 `…_clemnt_s2_lr`(좌우 방향)/`_ud`를 쏘고
    (BORN `p_atk_wtfyswrsp` — fx `anchor`), 그것이 멈추면(ON_PROJECTILE_STOP → 그 버프 TRIGGER) 소용돌이 `…_s2_range`(BORN `p_imp_wtfyswrsp` — fx `tide`).
    S3는 침식 붕괴한 적에 `clemnt_s3[emit_projectile]`가 `projectile_chr_clemnt_s3`를 그 발밑에 쏘고 — REACH `p_atk_wtrbmcn`(fx `lock`), 그 프리팹의
    소리 동작 둘이 도착 뒤 0.5초에 낙하음 `clemnt_s3_projectile_tick_fall_audio`(`p_atk_wtrbmsl`), 1.0초에 착탄음 `…_tick_reach_audio`(`p_imp_wtrbmsl`),
    그 뒤 1초마다(횟수 = 타격 수 `audio_trigger_cnt`, 타격도 1초 뒤부터 1초마다 — rules/diy.md). 피해는 버프 `clemnt_s3[rocket_damage]`(HIT 신호 없음)라 S3 키트 피해는 무음(`k` `[]`;
    전에는 S3 모드 착탄음이 났다). 우리: 착탄음은 키트 폭발 fx `blast`마다, 낙하음은 각 폭발 0.5초 전(`lock`의 `dur` − 0.5 + k초, `n`번) — 포탄은 그녀가 쓰러지거나 퇴각하면
    멈추므로(`_stopWhenSourceInvalid`) 그녀의 'die'에 아직 안 난 낙하음을 취소(2026-10-29; 착탄음은 sim의 `blast`가 안 와서 저절로). 재능 1 굴림이
    이기면 `clemnt_t1[dice_damage]` ON_AFTER_OUTPUT_DAMAGE의 PlayAudio `clemnt_t1_power_attack_audio`(`p_imp_wtsdrvrtl`) — 'dmg' 9번째 칸 moment.
  - 탈룰라(선발, 2026-11-01, CN 클라 스킬·투사체·전투 프리팹): S3 물결마다 줄별 簇火 `projectile_chr_oxi_s_3_heatwave`의 BORN `p_atk_xtlfgbwfb_s`
    (키트 fx `oxiWave` — 줄 수만큼 내되 뱅크 상한 1이라 한 번), 簇火가 터질 때 HIT `p_imp_xtlfgbwfb_s`(물결 번호 `w`가 있는 `blast`마다 — S2 반격의
    `blast`에는 `w`가 없어 안 남), 과부하에 스킬 프리팹 `AudioOnEventBehaviour`(이벤트 8, 한 번) `oxi_s_3_overload` `p_skill_xtlfgbwvl_s`(fx `overload`),
    발자국 칸을 새로 잡을 때 `oxi_fire_field_lease` `_effectSettings`(castedTimeThreshold 1)의 audioSignal `oxi_fire_field_create` `p_atk_xtlfgfcbrn`
    (fx `zone`의 `n` 1) [추정·CN: 이미 잡힌 칸을 다시 잡는 것이 「시전 횟수」를 늘리는지 — 클래스가 CN에만 있어 다시 잡을 때는 안 냄]. 처음 데이터를
    만들 때 넷이 빠져 있었다(그녀 항목만 옛 표에 옮길 때 이름에 `char_4247`·`skchr_oxi`가 없는 뱅크를 못 골랐음) — 그래서 簇火 착탄이 무음이었다.
  - 토스카(선발, 2026-11-01, CN 클라 버프 템플릿 — 그녀 템플릿이 만드는 버프의 `audioSignal`): 아군에게 S1 屏障 `tocka_s1[shield]`
    (SHOW_EFFECT `p_atk_rylntbwshld`), S2 공격 속도 `tocka_s2[auto_skill]`(SHOW_EFFECT `p_atk_rylntbwbf_h`), S3 공격력 `tocka_s3[bonus]`(SHOW_EFFECT
    `p_atk_rylntbwbf_s`, 아군과 그녀 둘 다)이 붙을 때 — 키트의 보이는 버프가 시작될 때의 sim `status`(`audio.js statusSoundKey`)
    (`ON_BUFF_SHOW_EFFECT`는 `Entity.OnBuffStart` → `AddBuffEffect`가 버프 시작에 냄, 공식 클라에서 확인); S3 발동형 효과를 걸 때 `tocka_s3[trigger]`(START
    `p_imp_rylntbwflt`, fx `tockaFx` `s` 3 — 옮겨 갈 때도), S2 투사체가 아군에 닿을 때 `projectile_chr_tocka_s2` HIT `p_imp_rylntbw_h`(`tockaFx` `s` 2
    `shot`; 자기에게 걸 때는 투사체 없음). 재능 2 공격(표식을 쓰는 평타 `T2Attack`)은 공격 묶음의 첫 자식 `attack.0.1`(ON `p_atk_rylntbwmfr`)과
    `projectile_chr_tocka_t2` HIT `p_imp_rylntbwm` — 키트의 휘두름 신호로 고른다(위 「공격 소리 신호」 FirstSucceed, 2026-11-01). 그 전에는 묶음 종류
    없이 읽혀 평타가 두 자식을 번갈아 냈고 T2 착탄음이 없었다.
  - 할 것 없음: 혼 S2 `…_horn_s2_full*`(수동 종료 `Full Burst`의 탄 — 위 「공격 소리 신호」; 이 모드 기물은 S3). 실버애쉬 더 레인프로스트 S3 새는 2026-11-02에
    가림: 자기 새(`[bird_on_self]`)가 S3 공격마다 돈다 — 위 「재능·소환물 능력 소리」의 실버애쉬 줄.
- 확인: `test/audio-skill-projectiles.test.js`(뱅크·매니페스트, 키, AudioManager 재생, 실제 매치 경로: 쉐라 드론 피해의 7번째 칸 2와 S2 드론 `i`; 클레멘티아 2026-10-29 같은 날 추가). [화면 미확인]

- **골든글로우(선발) 드론** (2026-11-29): 스킬 드론 투사체의 `_overrideAudioSignal`이 스킬마다 `projectile_chr_gdglow_funnel_s1`·`_s2`·`_s3`라 잠근 타격마다 그 HIT(`gdglow:s1`…`s3`), `TriggerAudioSignalBehaviour` `_preDelay` 0.6초 뒤 BEHAVIOUR_TRIGGER(`…end`, 쉐라 S2와 같음). 재능 1 자폭은 자폭 투사체(`_overrideAudioSignal` `…_s12_boom`·`…_s3_boom`)가 `AttachToTarget _delayTime` 0.32초 뒤 멈출 때의 STOP(`gdglow:boom12`·`boom3`) — 굴린 뒤 11틱, 키트가 `explode` 사건에 `[키, op-gdglow.js BLAST_LAND]`로 실음(diy.md 같은 키트 줄). 드론 타격과 자폭의 피해 자체는 `k: []`(2026-12-11 — 소리는 위 두 사건이 이미 냄; 전에는 S1·S2에서 그녀 자신의 사격 착탄음 `p_imp_sparklight_d`·`_h`를 한 번 더 냈다. 재발 방지: `test/audio-impact-sweep.test.js`). 평타의 특성 드론 추가 피해는 Default 모드 `Funnel` 투사체 HIT(`gdglow:funnel`, 프로필 `funnelK`); 스킬 중에는 `OverrideTrait`가 특성 드론을 꺼서 없음. 공식 클라에서 확인.

## 버프·커스텀 트리거 소리 (2026-10-10 저녁, 공식 클라 + EN 클라 버프 템플릿)
- 공식: 버프가 붙을 때 `Entity.OnBuffStart`가 그 버프의 `audioSignal`(빈 값이면 없음)로 `ON_BUFF_START`를 낸다(`OnBuffTrigger`·
  `OnBuffShowEffect`/`AddBuffEffect`·`ON_BUFF_FINISH`도 같은 방식). `ON_CUSTOM_TRIGGER`는 버프 그래프의 `Action.Nodes.PlayAudio.Execute`와
  투사체 동작(`CoolDownAfterHitBehaviour.OnTick` 등)이 낸다. 그래서 「언제」는 버프 템플릿(EN 클라 `buff_template_holder.ab`, 연구 메모
  「공식 버프 템플릿 추출」)의 이벤트가 정한다. 소리는 `sfx.kit` 키(`tools/assets/kit-sfx.mjs`), 재생은 키트 사건의 `k`(2026-12-03부터, 아래 「키트가 사건에 싣는 소리 키」).
  - 혼 S2·S3: `horn_s_<n>[signal_melee|signal_ranged]`의 `ON_ABILITY_SPELL_ON`(= 공격 판정 순간)마다 `[overload_mark]`가 있으면
    `horn_s_<n>[overload][melee|ranged].attack`, 없으면 `[normal]…`(audioSignal을 가진 즉시 버프) → 우리 'atk'(근접 = `none`)마다. 과부하 시작
    `horn_s_<n>[overload_start]`은 sim fx `overload`(S3 = 지속시간 절반, S2 = 이번 발동의 탄이 절반 남은 사격 뒤 — rules/ui.md 「과부하 스킬」); 과부하는 스킬 끝에 풀림.
  - 락락 S2: 과부하 시작 `rockr_overload_start`(fx `overload`), 끝 `rockr_overload_finish`(`rockr_s_2[overload]`의 ON_BUFF_FINISH → 과부하 중 스킬이 끝날 때),
    자기 공격 `rockr_s2_common_attack_start`/`_hit`(+`_overload`) → 'atk'/자기 대상 착탄 (2026-10-21 클라 확인: start는 S2 Attack의
    BuffToOwnerDuringAbility(OnEvent) `_startEvent` ON_SPELL_ON(4)이 그녀에게 거는 `rockr_s_2[start_audio_trigger]` = 타격 순간 — 그 전엔
    'swing'에 냈다; hit는 그 Attack의 `_activeBuffs` `rockr_s_2[hit_audio_trigger]` = 대상에 닿을 때).
  - 티티 S3: `titi_s_3[dmg_ticker]`가 깨어난 적에 PlayAudio `titi_s_3[awake]` → sim fx `wake`(적 id; 글래디아 등 아군이 자기 id로 내는 `wake`는 아님).
  - 페페 S3 (2026-10-22, 관리자 제보 「S3 타격음 없음」): 공격마다 주 대상에 붙는 `pepe_s_3_fx`의 `ON_BUFF_START`가 그녀의 `pepe_s3_range[atk]` 스택
    (이번 공격이 더하기 전)으로 `≥ max_stack_cnt` PlayAudio `pepe_s3_hit_03` · `≥ 2` `_02` · 그 밖 `_01`(대상 위치, `p_imp_ctmnyhmr_s1~s3`)을 같은 단계의
    `pepe_skill_03_hit_range_0N`과 함께 낸다(EN 클라 버프 템플릿). S3 모드에는 HIT 뱅크가 없어(`noHit`) 이것이 그녀 S3의 타격음 전부다. 우리: 키트의
    'stacks' { buff 'pepe:tremor', n, max }(이펙트와 같은 이벤트)의 `k`(`op-pepe.js pepeHitKey`) → `pepe:s3:1~3`. 새 sfx 3개. [화면 미확인]
  - 아스카론 S2: `ascln_s_2[enemy]`의 `ON_OWNER_KILLED`(그 효과를 단 적이 처치됨) → PlayAudio `ASCLN_S_2_BOMB`(그녀 위치) → **새 sim 이벤트**
    `['fx', 'kitHit', x, y, { id: 아스카론, k: 'ascln:s2bomb' }]`(`op-ascln.js`, 처치된 적이 그녀 범위 안일 때 — 기존 확산 조건과 같음; `docs/SIM.md`).
  - 프라마닉스 더 프레리타 T1 눈 타일(2026-10-16): `AttachListenerToTileAbility._HoldCastedEffectOnTile`이 칸 이펙트를 **새로 만든
    뒤에만** `_playAudioWhenEffectChanged` 1이면 `_audioSignal` `sbell2_snow_refresh_audio`를 그녀 자리에서 `ON_CUSTOM_TRIGGER`로 낸다(같은 프리팹
    유지·0층으로 비움은 무음; 뱅크 `p_imp_swcvr`, maxSoundAllowed 1·popOldest 없음, Battle_P_SImp). sim fx `snow`의 `cells`를 오디오 유닛 기록의 칸별
    구간(1·2~4·5층)과 비교해 구간이 새로 생기거나 바뀐 칸이 있으면 한 번(키트 `op-sbell2.js flush`가 사건에 `k` `sbell2:snow`; 구간 기록 `unit.mem.snowBand`); 기록은 배치마다 새로 —
    떠날 때 클라가 칸 이펙트를 모두 지우는 것과 같음. 실버애쉬의 'snow'(S2)는 해당 없음.
  - 2026-10-22 (스킬 타격 소리 묶음 A — 연구 메모 「연결 안 된 스킬 타격음」, EN 클라 버프 템플릿; sim 이벤트는 그대로라 golden 무변화). 새 sfx 7개:
    - 벤델라 S2: 보호 대상이 맞을 때마다 `vendla_s_2`의 ON_TAKE_DAMAGE가 공격자에 즉시 버프 `vendla_s_2[extra_damage]`(audioSignal 같은 이름, 반격 피해 +
      `vendla_skill_02_hit_01`) → 키트 fx `counter`(그녀 id)의 `k` `vendla:s2` `p_imp_brmblhldmg`.
    - 락락 S2: 풀어 놓은 드론이 칠 때 대상에 `rockr_s_2[funnel_hit_audio]` — 그녀에게 `rockr_s_2[overload]`가 있으면 audioSignal
      `rockr_s2_funnel_attack_hit_overload`, 아니면 `…_hit` → 키트 fx `drone`의 `k` `rockr:funnel`/`rockr:funnelo`(과부하 = `rockr:overload` 버프가 선 뒤, `op-rockr.js`).
    - 아코르트 S2: 공격마다 범위 안 다른 오퍼레이터에 `akkord_s_2[aoe_damage]` — 그 자리 AOEDamage 뒤 `AlwaysNext` 다음 PlayAudio `akkord_aoe_audio`(적이 안
      맞아도 남) → 키트 fx `sonic`(오퍼레이터마다) → `akkord:s2` `p_imp_mlysndvbm`. 음파 피해는 공격 번호가 없어 평타 착탄음을 내지
      않는다(2026-12-25, 위 「나는 중인 공격」; 공식도 버프 AOEDamage라 HIT 신호 없음).
    - 엔텔레키아 S2: 피의 낫 `etlchi_s_2`의 ON_BUFF_TRIGGER AOEDamage가 맞힌 적마다 즉시 버프 `etlchi_s_2[audio]`(audioSignal) → 그녀의 공격 없는 스킬
      피해마다 `k` `etlchi:s2` `p_imp_vmprsckl_h`(맞은 적마다, 뱅크 상한까지).
    - 틴맨 S2 「大拉里」: 연금 유닛 안 적마다 `tinman_s_2[buff]`의 ON_BUFF_TRIGGER(초마다)가 PlayAudio `tinman_s_2[audio]` 뒤 피해 → 그녀 id가 실린 지속 피해
      틱('dmg' 7번째 = 1)의 `k` `tinman:s2` `p_imp_stmpnklchbm`(아래 「지속 피해 틱」의 예외). S1의 틱은 `tinman_s_1[dot]`(`tinman_s_1[creator]`가 audioSignal
      `tinman_s_1[audio]`로 검)의 ON_BUFF_TRIGGER 뱅크 — 파일·값이 S2 것과 같아 같은 키를 싣는다(2026-12-10 표에서 확인).
    - 르무엔 S3: 잠금(모드 3 능력)의 ON_ABILITY_CAST_ON_TARGET이 대상에 `lemuen_s3_audio_triggered`(UNIQUE·INFINITY, audioSignal 같은 이름) → fx `lock`
      (`hold`, src 그녀)마다 그 적의 첫 잠금에만 키트가 `k`에 `lemuen:s3lock`(적의 `mem.lemuenS3Heard`) `p_atk_lmwlcrstr_s`(기존 `lemuen:mark`와 함께) (UNIQUE는 `Buff.OverrideGroup._DoAddInternal`이 비었을 때만 더하고 INFINITY라 스킬 끝에도
      남아 같은 적은 다시 안 남, 공식 클라에서 확인 — 오디오 유닛 기록 `lemS3`). S2 조준 잠금(`hold` 없음)은 아님.
    - 확인: `test/audio-skill-hit-signals.test.js` 「buff / custom-trigger hit sounds wired 2026-10-22」(뱅크·매니페스트, 키, 실제 매치 경로 틴맨 틱). [화면 미확인]
  - 카넬리안 충전 단계 (2026-10-22, 묶음 B): 장착 스킬 N의 `billro_s_N[eff_cond]`(0.1초마다)이 스킬 밖에서 충전 2회면 파생 버프 [full](audioSignal
    `billro_s_N_reach_enhance`)+[half](소리 없음)를 [full]이 없을 때만, 1회면 [half](`billro_s_N_reach_half`)를 [half]가 없을 때만 만들고, 0회면 지운다;
    스킬 중엔 [half](충전 시전이면 [full]도)를 소리 없이 둔다. 우리: 키트 fx `charges`(n, 스킬 중 -1) → 키트 `op-billro.js billroChargeKey`가 `unit.mem.billroStage`에
    가진 버프를 따라 만들 때만 `billro:sN:half`/`:full`(`p_skill_goldexplobuff[1]normal`/`p_skill_goldexplobuff[1]`, S3은 `…buff1…`). 충전 시전은 키트 fx의 `full`로 [full]도 가진 것으로 친다(2026-11-04; 그 전에는 충전 시전 직후 2회에 다시 닿으면 소리가 났음). 새 sfx 4개.
    확인: 같은 테스트 파일 「卡涅利安」(키 순서·실제 매치 경로).
  - 노시스·루멘 S2 충전 단계 (2026-10-22): `gnosis_s_2[eff_cond]`/`lumen_s_2[eff_cond]`(0.1초마다)이 충전 1회면 [effect1](audioSignal `[audio1]`)을,
    2회면 그것을 지우고 [effect2](`[audio2]`)를 그 버프가 없을 때만 만들고, 시전마다 `*_enhance_judge`가 둘 다 지운다(루멘은 0회에도). **새 sim fx**
    `charges` { n }(두 키트, S2를 골랐을 때만: 0.1초마다 수가 바뀌면, 시전 때 n −1 — 카넬리안과 같은 이벤트) → 키트의 `k`(`kits/shared/tier1.js chargeStageKey`, `unit.mem.chargeStage`) →
    `gnosis:s2:1/2` `p_skill_iceprickbuff2/1`, `lumen:s2:1/2` `p_skill_fishhealbuff1/2`(루멘은 SHOW_EFFECT 뱅크). 이펙트는 rules/fx.md
    「키트 이벤트의 공식 이펙트」 `'charges'`(2026-10-23).
  - 프라마닉스 더 프레리타 눈 피해 (2026-10-22): 재능 진입 피해(`sbell2_t1[enemy_enter]`/`[enemy_character]` — 피해 뒤 그 적에 PlayAudio
    `sbell2_snow_tile_enter_damage_audio`, 뱅크 파일은 그녀 평타 착탄음 `p_imp_swlprdbl_n`)와 S2 눈 틱(`sbell2_t1[s2_dot]` — 초마다 적마다 PlayAudio
    `sbell2_skill2_dot_audio` `p_imp_swcvr_h`)이 **새 sim fx** `kitHit` { k `sbell2:enter` }(맞은 적마다)·{ k `sbell2:s2dot`, n 맞은 적 수 }(틱마다 하나)
    → `kitHitKey`; n이면 적마다 한 번씩 뱅크 상한(2, popOldest)까지. S2 중 그녀의 공격 없는 피해는 `_skillImpact`가 따로 소리 내지 않는다(그 피해의 `k` `[]`
    — 예전엔 S2 모드 착탄음이 났음). 확인: 같은 테스트 파일 「灵知 / 流明 … 圣聆初雪」(키·단계 순서·실제 매치 경로 노시스 `charges`·프라마닉스 진입).
    sim 결과는 그대로, golden은 fx 이벤트 수만 26개 시나리오 이동(`charges`·`kitHit`).
  - 소리 없음 (2026-10-25, 묶음 U): 有限加速器(장비) 템플릿 `act1vautochess_acarm037_buff`의 PlayAudio `trap_acgarm_buff_03`, 炎国短刀(장비)
    `act1vautochess_acarm024_buff`의 `trap_acgarm_buff_02`(그 갈래는 이 시즌에 돌지도 않음 — rules/sim.md), 迅捷 맹약 `act1autochess_bond_eff_swift`의
    `bond_charge_battle_01`·`bond_charge_battle_01[all]` — 공식 audio_data에 `battle.ON_CUSTOM_TRIGGER.<신호>` 뱅크가 없어 공식에서도 소리가 나지
    않는다(신호 이름만 있음). 같은 점검에서 찾은 시라쿠사 맹약 [ex]의 `siracusa_ex_attack`은 뱅크가 있다 — 아래.
  - 시라쿠사 맹약(siracusaShip) [ex] 발동 (2026-10-30): `act2autochess_bond_eff_siracusa[ex][buff]`의 ON_OUTPUT_DAMAGE가 피해·`fear`·이펙트
    `common_071_bond_siracusa_hit_01` 다음 PlayAudio `siracusa_ex_attack`(대상, 뱅크 `a_bat_xscthrtcl`, Battle_UI_Important, 2개 popOldest — EN 클라 버프
    템플릿) → sim fx `bondProc`(`src` `bond:siracusaShip`, 이 맹약만 냄; `bonds/nation/siracusa.js`) → `kitHitKey` `siracusa:ex`. 새 sfx 1개.
  - 막기 (2026-10-30): 횟수형 护盾 층과 `blockFx` 방벽 층의 `Nodes.BlockDamage.Execute`는 남은 피해가 0 이하일 때(타격을 통째로 막음)만 막은 이펙트와 함께
    `PlayAudioAtPos`로 `battle.ON_DAMAGE_BLOCK`(`e_atk_soldiershield`, Battle_BE_NAtk, 2개 popOldest)을 막은 유닛 자리에서 낸다 — 뚫고 들어간 타격은 이펙트도
    소리도 없음(공식 클라에서 확인). 우리: sim fx `parry`(`damage.js absorbShields` 횟수형 층·`archetypes.js` 방벽 층) → `kitHitKey` `block`, 방벽 층이 깨지기만
    한 것(`whole` 0)은 무음. 새 sfx 1개. 이펙트 쪽은 rules/fx.md 「횟수형 护盾 이펙트」.
  - 카시미어 맹약(kazimierzShip) 6 [ex] 진 피해 (2026-11-01): `act2autochess_bond_eff_kazimierz[ex][damage]`의 AOEDamage가 맞은 적마다 거는
    0.5초 버프 `[ex_damage_effect]`에 이펙트 `common_071_bond_kazimierz_hit_01_new`와 함께 `audioSignal` `kazimierz_ex_attack`이 있다 — 버프가 시작될 때
    `battle.ON_BUFF_START.kazimierz_ex_attack`(그 적, 뱅크 `a_bat_kswdrn`, Battle_UI_Important, 2개 popOldest — EN 클라 버프 템플릿). 이 모드 템플릿에서
    `audioSignal`은 이것 하나. 우리: 이미 있던 그 이펙트의 상태 이벤트 `tplfx`(`bonds/nation/kazimierz.js`)에 `audio.js TPL_FX_SOUNDS` → `kazimierz:ex`(sim·golden 그대로).
    새 sfx 1개(예전엔 이 소리가 없었음 — 관리자 제보).
  - 확인: `test/audio-bond-block-sounds.test.js`(뱅크·키·AudioManager 재생, 시라쿠사 6 전투의 발동마다 소리 한 번, 카시미어 6 전투의 맞은 적마다
    소리 한 번 — battleHarness). [화면 미확인]
- 남은 버프·커스텀 트리거 소리 (2026-11-03, EN 클라 버프 템플릿 + charpack·소환물 프리팹; `public/js/audio.js`, 새 sfx 18키·파일 15개). 새 sim 이벤트는
  티티의 `kitHit` 둘뿐(golden은 그 fx 수만), 나머지는 있던 fx에 소리만 또는 `n`(맞은 적 수) 필드만 더함:
  - 시빌라이트 에테르나(`char_4134_cetsyr`) 재능 미진: 오퍼레이터(S2면 적)에 닿을 때 그때 스킬의 투사체 HIT — 스킬 밖 `projectile_chr_cetsyr_talent`,
    S1·S2·S3 중 `_talent_s1`/`_s2`/`_s3`(fx `mote`의 `k`, `op-cetsyr.js moteHitKey`; S1 시작의 그녀 자신 `mote`엔 없음); 미진이 궤도로 돌아올 때
    `CoolDownAfterHitBehaviour`의 `<투사체>_cooldown_ready`(S3 투사체는 사라지지 않아 뱅크도 없음) — fx `motes`의 `n`이 같은 `cap`·`sk`에서 늘어난
    만큼(키트가 `kn`·`kc`로 실음 — 「키트가 사건에 싣는 소리 키」, 배치마다 새로).
  - 위셔델 S2 과부하: `wisdel_s_2[overload_start]` ON_BUFF_START PlayAudio `WISDEL_S_OVERLOAD` → fx `wisdelOverload`(`k` `wisdel:s2ovs`).
  - 필라에 S2: `philae_s_2` ON_TAKE_DAMAGE가 `[cd]`(audioSignal `philae_aoe`, 그녀)와 범위 x-4 적마다 `[ep]`(`philae_aoe_hit`)를 만든다 → fx `aoe`
    (`skill: 'philae_2'`, 새 `n` = 맞은 적 수) — 그녀에게 한 번, 적마다 한 번씩 뱅크 상한(2, popOldest)까지(키트의 `kn`).
  - 티티 S3 수면 전파: 깨어난 적이 재우는 적마다 `titi_s_3[effect_line]` ON_BUFF_START PlayAudio `titi_s_3[spread_from]`(뱅크 있음; `[spread_to]`는 뱅크
    없음) → fx `wake`의 `to` 수만큼. 잠든 적이 죽어 전파할 때도(`titi_s_3[dmg_ticker]` ON_OWNER_FINISH가 같은 `[effect_line]`을 검) → **새 sim fx**
    `kitHit` { k `titi:spread`, n }(키트 `kill` 훅; 렌더의 선: docs/rules/fx.md 「모듈 장비 배치 이펙트·선발 키트 순간 이펙트」). 재능 1(c) 잠든 적 틱: `titi_t_1[enemy_sleeping]` ON_BUFF_TRIGGER(1초, 잠든 동안)가 피해·이펙트와 함께 PlayAudio `titi_t_1` →
    **새 sim fx** `kitHit` { k `titi:t1`, n 맞은 적 수 }(틱마다 하나, `op-titi.js`; 이펙트 `titi_attack_hit_01`: docs/rules/fx.md 같은 절).
  - 르무엔: 평소·S2 일반 공격(charpack `Modes/Default/Body/Attack`·`Modes/S2/Body/M2Attack/Normal`)의 `BuffToOwner`가 ON_SPELL_END(5)에 그녀에게
    `lemuen_attack_end_audio`(0.76초)를 걸고, 뱅크는 그 ON_BUFF_FINISH → 'atk' 타격 0.76초(게임 시간) 뒤 `lemuen:atkend`(키트 `trait.strikeK`, S1은 null). S3 모드
    공격엔 없음, S2 조준 사격은 'atk'가 아님. 템플릿 `lemuen_attack_end_audio_s`(탄약 남음 조건)는 만드는 곳을 못 찾음 — 안 냄.
  - 카제마루 재능 「折纸生花」(T.1): 소환한 <替身>(`token_10022_kazema_shadow`)은 `Talents/1` `AppearTalent` → ActiveBuffAbility
    `kazema_standin[damage]` — 나타날 때 그 START(`p_skill_brightenswordborn_token`); 그녀의 替身 상태는 자기 `Talents/1`(같은 버프)의 START
    `p_skill_brightenswordborn` → fx `aoe` `origami`(`id` = 터진 쪽). 그녀 쪽은 <대역>으로 가는 전환의 나오는 클립(`Start_B`)의 공격 이벤트에 시전된다 — 전환 시작에서 1.267초
    (2026-12-24 공식 클라에서 확인, docs/rules/sim.md 「인형사의 교대」; 전에는 전환이 시작되는 틱으로 봄).
  - 뮤엘시스 S3: `mlyss_s_3[buff]`가 유동체마다 `[token_range_trigger]`를 걸어, 원거리 복제(`mlyss_wtrman_range[mark]`)이고 분열 복제
    (`mlyss_wtrman_summon[override]`)가 아니면 audioSignal `mlyss_s_3[range_audio]` → 그녀 S3 'skill' 켜짐에, 살아 있는 원거리 복제(fx `copy` `Range`·
    `by` 그녀, fx `split`이 아닌 것)가 있으면 한 번(뱅크 1개·popOldest 없음; `mlyssS3Range`).
  - 실버애쉬 더 레인프로스트 S2의 대기 오퍼 재배치 베기: 덱 버프 `svash2_s_2[build][effect]`가 범위 이펙트와 PlayAudio `svash2_s_2[range]`(그 오퍼),
    `[build]`의 AOEDamage `_buffs` `svash2_s_2[signal]`(audioSignal `svash2_s_2[hit]`)이 맞은 적마다 → fx `aoe` `svash2`(그가 아닌 `id`, 새 `n`)에
    `svash2:range` + 적마다 `svash2:s2redhit`. 그 자신의 베기는 전과 같음.
  - 확인: `test/audio-buff-trigger-sounds.test.js`(뱅크·키·AudioManager 재생, battleHarness 티티 틱, 실제 매치 경로 시빌라이트 에테르나 미진 HIT·복귀).
    [화면 미확인]
- 선발 스테인리스·하루카·만트라 (2026-11-03, 키트가 들어온 날의 커버리지 목록 `todo` 13개; EN 클라 버프 템플릿·charpack·스킬 프리팹; 새 sfx 13키·파일
  13개). 새 sim 이벤트는 `kitHit` 셋(만트라 S1·S2 타격, S3 튕김 착탄, 하루카 띄우기 틱; 하루카 비눗방울 깨짐 `haruka:break`는 이펙트 쪽이 같은 날
  넣음 — 9ac38e05e), 나머지는 있던 fx에 소리·필드만:
  - 스테인리스(`char_4072_ironmn`)의 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`): 스킬 `sktok_ironmn_pile3` START = 그 'skill' 켜짐(소환물이라 자기
    유닛 항목이 없어 `sfx.kit` `ironmn:pile3s`), 투사체 `projectile_chr_ironmn_pile3` REACH = 키트 착탄 폭발(fx `aoe` `ironmn:crab`).
  - 하루카(`char_4202_haruka`) 재능1 비눗방울: 줄 때 `haruka_t_1` ON_BUFF_START PlayAudio `haruka_shield_start_ally`(가진 유닛; fx `shield` `kind:
    'bubble'`), 깨질 때 `haruka_t_1_delay` ON_BUFF_TRIGGER PlayAudio `haruka_shield_break_ally`(조건 없이 맨 앞 — 치유 0이어도; kitHit
    `haruka:break`). S3 띄우기: `haruka_s_3_debuff_delay`가 `haruka_s_3_debuff`를 audioSignal `haruka_shield_start_enemy`로 만들어 그 START(fx
    `levitate`에 새 `src` 그녀 — 아로마 것과 가름)와 피해 틱마다 TRIGGER(새 kitHit `haruka:float`, 틱마다 하나). 띄우기가 끝나면(쓰러져도) `haruka_skill_03_hit_buff`의
    OnFinishEmitter가 만드는 이펙트 `haruka_skill_03_hit`의 소리 부품이 `haruka_shield_break_enemy`를 낸다(`haruka:levend`). S2: `haruka_s_2` ON_AFTER_OUTPUT_HEAL(85)이 치유값 > 0이면 추가 피해 선택(ExtraSelect) 뒤
    AlwaysNext로 범위 이펙트 `haruka_skill_02_hit_range`와 PlayAudio `haruka_s2_damage`를 치유받은 유닛에서 — 적이 없어도 낸다. 그래서 키트 fx
    `aoe` `haruka:s2`가 이제 적이 없어도 나가고(새 `n` = 맞은 적 수), 그 소리 `haruka:s2`.
  - 만트라(`char_4204_mantra`) 재능2 「전반적 통찰」의 침입 포인트: `Talents/2/TileListener`(AttachListenerToTileAbility)의 `_effectSettings`(castedTimeThreshold 1,
    이펙트 `mantra_mark_01`, audioSignal `mantra_t_tile`) — `_HoldCastedEffectOnTile`이 그 칸에 표시 이펙트를 만들 때 그 신호를 칸 자리에서 낸다(공식
    클라에서 확인; `_playAudioWhenEffectChanged`는 0) → 배치 때 고르는 fx `mantraGate`. S1(스킬 프리팹 `skchr_mantra_1`)·S2(`Modes/S2/Body/Attack`)
    타격: 법술 피해 → 신경 손상 뒤 `IsTargetInEPBreakRecovery`(신경 폭발 중) IfElse — 참이면 원소 피해 + `mantra_s_<n>_proj_element`, 아니면
    `_proj_normal`(PlayProjectileAudio). S2는 그 투사체가 튕길 때마다 같은 동작 → 키트 `riders`가 맞을 때마다 새 kitHit `mantra:s1`/`s1el`/`s2`/`s2el`
    (판정은 신경 손상 뒤의 `neuralBurst`, 원소 피해 배율과 상관없이). S3 넘친 마비(溢出麻痹): `mantra_s_3[enemy_trigger]`의 EmitProjectile(`projectile_chr_mantra_s3_2`)
    ON_HIT_OBJECT 동작이 피해 뒤 AlwaysNext로 PlayProjectileAudio `mantra_s_3_element` — 맞힌 대상마다: 가진 적은 fx `mantraArc`, 다음 적으로 튄
    착탄은 새 kitHit `mantra:s3`.
  - 확인: `test/audio-diy-pick-sounds.test.js`(뱅크·키·AudioManager 재생, battleHarness 글룸핀서호 스킬·착탄, 하루카 띄우기 틱·적 없는 S2, 만트라 S1
    두 갈래, 실제 매치 경로 만트라 침입 포인트). [화면 미확인]
- 선발 페넌스·로고스 (2026-11-03, 같은 날 들어온 키트의 커버리지 `todo` 5개; 새 sfx 5키·파일 5개):
  - 페넌스(`char_4065_judge`) S2 「결의에 찬 고행」 맥동: `judge_s_2[aoe]` ON_BUFF_TRIGGER의 AOEDamage가 맞은 적마다 `_buffs` `judge_s_2[audio]`를 건다 →
    그 ON_BUFF_START가 적마다(뱅크 상한 2) — 키트 fx `aoe` `judge:atonement`에 새 `n`(맞은 적 수, 지상만 WALK_ONLY), 키트의 `kn` `judge:s2hit`.
  - 로고스(`char_4133_logos`) S1 「몰망」 처형: `logos_s_1` ON_BUFF_TRIGGER가 처형 피해 뒤 AlwaysNext로 PlayAudio `logos_s1_kill`(그 적) → fx
    `logosExecute`. 쓰러진 적에서 나가는 후속 탄 `projectile_chr_logos_s1_2` BORN → 새 kitHit `logos:s1shot`(그 적 자리, `id`·`src` 로고스, `target`;
    HIT은 전부터 남). 재능1 「어휘의 진화」 탄 `projectile_chr_logos_t`: 쏠 때 BORN 새 kitHit `logos:t1shot`, 닿을 때 HIT → fx `logosLexicon`.
  - 확인: `test/audio-diy-pick-sounds.test.js`(뱅크·키·AudioManager, battleHarness 페넌스 맥동 `n`·로고스 처형 후속 탄). [화면 미확인]
- 비비아나(`char_4098_vvana`, 2026-11-03): S1 「찰나의 그림자 칼날」은 스킬 능력 `skchr_vvana_1`의 두 자식 — 보통 시전 `.1`(START
  `p_atk_shdswrd_dcast`, HIT `p_imp_shdswrd_d`; 스파인 `Audio_Attack_S1`은 따로), 蓄力 시전(충전 둘) `.2`(START `p_atk_lghtnswrd_n`, ON
  `p_atk_lghtnswrd_d`, HIT `p_imp_lghtnswrd_d`). 프리팹 모드 `S1`은 蓄力 상태(`vvana_s_1[mode]`)라 시전의 모드가 아니다 — 예전에는 이름이 맞는 그
  모드(공격 뱅크 없음)를 골라 보통·蓄力 시전 모두 무음이었다. 이제 S1은 모드 없이 능력 뱅크를 자식별로(`shared/skill-modes.js SKILL_CAST_KIDS`,
  `skill-mode-sfx.mjs castKidCues`), 어느 자식인지는 키트가 蓄力 시전의 휘두름에 붙이는 신호 `vvanaCharged`(sim 'swing' 9번째 칸, 소리 전용)로 고른다.
  S3 「명멸」은 첫 시전이 모드 3 `S3_1`(`attack.3` ON·HIT), 배치 뒤 두 번째부터 모드 4 `S3_2`(`attack.4` START `p_atk_shdswrd_s`·HIT
  `p_imp_shdswrd_s`) — 키트가 그 시전을 fx `vvanaS3Later`로 알리고 `SKILL_SUB_MODES`가 그 스킬의 형제 모드(`S3_1` → `S3_2`)도 받게 했다. S3는
  시작 뱅크가 없어(`ON_SKILL_START`는 S2만) 시작음이 없다 — 예전에는 S1의 시작음이 났다(아래 「배치 효과음」 절 끝 「시작음이 없는 스킬」).
  - 확인: `test/audio-diy-pick-sounds.test.js` 「선발 薇薇安娜」(빌더, battleHarness → AudioManager로 보통·蓄力 S1·첫·두 번째 S3). [화면 미확인]
- 선발 벨로네·비이·지마 더 레이징 타이드·Mon3tr (2026-11-03, 같은 날 들어온 키트의 커버리지 `todo` 20개; 새 sfx 12키·파일 15개, 공식 클라에서 확인):
  - 벨로네(`char_4037_demetr`) S2 참모의 수단: S2 모드 `Attack`의 `BuffToOwner`(`_runActionOnEvent` ON_SPELL_ON, `_maxTarget` 1)가 사격마다 그에게
    `demetr_s2[audio]`(audioSignal `demetr_s2_attack_spell_on_audio`)를 건다 → 'atk' 타격 순간 `demetr:s2atk`(키트 `strikeK`; 그 모드엔 공격 뱅크가 없다).
  - 벨로네 S3 청산: `demetr_s3[switch_mode]` ON_BUFF_START가 블랙보드의 모드(3 `S3_Resapwn`)로 바꾸고 FlyToTarget을 시전한다 — 그래서 S3 공격은 처음부터
    `attack.3.1`/`.2`(Skill_3_Loop_A·B, `_diffFromLastOneIfNotFirst`). 프리팹 모드 2 `S3`는 【복귀】 뒤 `demetr_s3[restore]`가 두는 모드(평타와 같은 `_n`)라
    이름 규칙이 고르던 그것은 S3의 소리가 아니었다 → `SKILL_SUB_MODES` `teleport`. 【이동】: 첫 이동 FlyToTarget(`_extraAbilities[0]`)은 뱅크가 없고, 그 뒤
    이동(`demetr_s3[target_timer]`·`[finish_listener]`·`[elite_finish_listener_core]`의 FlyToTargetSecond, `[1]`)은 START `p_atk_rdbrknclsflh` → 키트
    fx `teleport`에 새 `second`; 【복귀】 RespawnEnd(`[2]`) START `p_imp_rdbrknclsflh` → 새 `back`.
  - 비이(`char_4226_veen`) 특성 저장: `Trait/ChargeableGroup`의 `MergeableChargeUberEffectEmitter.CreateChargeEffects`가 저장마다 소리 하나 —
    `_CheckNextNeedMerged`(배치 뒤 셋째 저장마다)면 `_audioSignalMerge` `veen_charge_merge`, 아니면 `_audioSignalNormal` `veen_charge_normal`(합칠 때 일반음은
    안 남) → fx `mysticStore`에 새 `merged`. 상한이 차 저장이 없으면 소리도 없다(`CheckChargeIndexValid`). 일제 사격의 저장 에너지·치환 에너지 착탄:
    ChargeAttack 능력의 투사체 HIT(`projectile_chr_veen`/`_merged`, S2는 `ChargeAttackS2`의 `_s2`/`_s2_merged`) → 키트가 그 타격마다 새 kitHit
    `veen:[s2]hit`/`veen:[s2]mhit`(맞은 적 자리). S3의 것(`_s3`)은 전부터 남.
  - 지마 더 레이징 타이드(`char_1051_headb2`) 재능 소용돌이 치는 분노의 고지대 스플래시: `Headb2AttackHighlandAOEBase._TriggerAOEFromTile`이 효과가 나는
    고지대 칸마다 피해 뒤 `_aoeAudioSignal` `headb2_highland_aoe`를 그 칸에서 낸다 — 적이 없어도(`_TryGetEntities_DISPOSE`의 실패는 능력 선택자를 못 찾을
    때뿐). 평타·S1·S2 모드와 S3 퍼짐(`Headb2S3HighlandAOE`, 같은 신호) 모두 → 키트 fx `aoe` `headb2:highland`.
    S3 망치(2026-11-04, 관리자 제보 「타격음이 안 남」): 망치마다 능력의 ON `ON_ABILITY_ON.skchr_headb2_3.<회차>`(0부터, `p_imp_brhmx_s1`~`s5`, 주문마다 한 번) → 키트
    fx `aoe` `headb2:hammer`의 `spell` → `headb2:s3hit0`~`4`. S3는 평타가 없어 모드 소리(휘두름 경로)가 나지 않았다. 공격음 `p_atk_brhmx_s1`~`s5`는 클립의 스파인 이벤트 `s3_attack_audio_<n>`. 회차는 비지 않는다(2026-11-05): 기절하면 스킬이 끝나 뒤 망치가 없다(`rules/diy.md` 지마 S3).
  - Mon3tr(`char_4179_monstr`) S3 책략: 용해: `monstr_s_3_buff[respawn]` ON_BUFF_START의 RespawnCharacter가 그녀를 재구성체 자리에 모드 4 `S3_Reborn`으로
    놓은 뒤 `monstr_s_3[audio]`(audioSignal `monstr_s_3[respawn]`)를 건다 → fx `teleport`에 `monstr:s3move`, 그 뒤 공격은 `attack.4`/`combat.4`
    (`SKILL_SUB_MODES` `teleport`; 막은 적엔 Combat), 【복귀】 RespawnEnd(`_extraAbilities[0]`) START → `back`에 `monstr:s3back`.
  - 확인: `test/audio-diy-pick-sounds.test.js` 「선발 贝洛内 / 维伊 / 怒潮凛冬 / Mon3tr」(뱅크, 빌더의 두 `sub`, battleHarness → AudioManager로 벨로네 S2·S3 이동
    셋, 비이 저장·합침·착탄·S2 착탄, 지마 적 없는 고지대, Mon3tr S3 이동·공격·복귀). [화면 미확인]
- 선발 슈·리·에벤홀츠 (2026-11-04, 전날 들어온 키트의 커버리지 `todo` 11개; 새 sfx 11키·파일 9개, 공식 클라에서 확인 — EN 클라 버프 템플릿·charpack):
  - 슈(`char_2025_shu`) 재능 백곡장청: `shu_t_1`이 치유를 낼 때마다(ON_OUTPUT_MODIFIER `IsHeal`) `TriggerAttachListenerToTileAbility`로 DoFarm(`Talents/1`,
    AttachListenerToTileAbility)의 `AttachToTile`을 x-5 칸마다 직접 부른다(능력 시전이 아님). `AttachToTile`은 선택자를 통과한 칸이 `m_tileCastedStatus`에
    **없을 때만** 리스너를 달고 `DoEmitAudioSignalForSpellOn`(그 능력의 ON 뱅크 `p_atk_drgndfmrgrs`)을 낸다 — 이미 씨 뿌린 칸만 치유하면 무음. 뱅크 한도
    1·popOldest라 한 번의 치유에 새 칸이 여럿이어도 한 번 들린다 → 새 칸이 있을 때만 나는 키트 fx `healField`에 `shu:t1`(GUA-X 3단계 배치 때 씨뿌림도 같음).
  - 슈 S3 우거진 성쇠: 파종 표식 — `shu_s_3[enemy][enter]`가 표식 없는 적에게 `shu_s_3[enemy][mark]`(audioSignal 같은 이름)를 건다 → 키트가 표식을 거는
    순간 새 kitHit `shu:mark`(그 적 자리, 슈마다 따로 — 템플릿의 `CheckContainsBuff`가 BUFF_SOURCE 기준); 되돌리기 — 그 표식의 ON_BUFF_TRIGGER
    (`FilterRootTileOffset` ≥ max_distance → `ForceSetToTilePosition`) → 키트 fx `teleport`(`src` 슈)에 `shu:back`.
  - 리(`char_322_lmlee`) S2 축귀벽사: 표식 `lmlee_s_2[paper]`가 끝날 때 `EmitProjectile`(`projectile_chr_lmlee_s2`, 발밑·ON_HIT_OBJECT) — 그 REACH
    `p_skill_paperexplo` → 키트 폭발 fx `explode` `lmlee_2`. 사라지기만 하는 표식(폭발 없음)은 무음.
  - 리 S3 귀빈내방: S3 모드 `Attack`의 BuffToCastTargets(`_runActionOnEvent` ON_SPELL_ON, `_onlyRunOnce`)가 공격마다 대상에게 `lmlee_s_3[knockback]`을
    건다 — `Dice`(prob_knockback)를 넘으면 범위 이펙트와 `lmlee_skill_3_audio[knockback]`(audioSignal `lmlee_skill_3_knockback`)을 그 적에게, 밀 적이
    없어도 → 키트가 굴림을 넘긴 자리에 새 kitHit `lmlee:s3push`. 공식처럼 쏘는 순간에 민다(2026-11-07, 키트 `beforeAttack`).
  - 리 재능 유비무환: `lmlee_tr`가 특성 지불을 `extra_cost`로 바꾸고 `lmlee_t_2[bounce]`(audioSignal `lmlee_telent_2_start`)를 건다 → 키트 fx `shield`
    `lmlee`에 `lmlee:t2`.
  - 에벤홀츠(`char_4046_ebnhlz`) 특성 저장: 저장마다 그 모드의 `ExChargeAttack` 능력의 Charge ON(`ON_ABILITY_ON.Charge.char_4046_ebnhlz.attack[.1|.2]
    .ExChargeAttack{Default|S1|S3}.0`, 파일은 셋 다 `p_atk_darkholecharge_n`, S3 것만 한도 없음) — 키트의 저장이 공용 fx `mysticStore`를 내지 않았다 →
    키트가 저장마다 `mysticStore`(`n` 지금 저장 수, 정예 에너지면 `elite`)를 내고 소리는 켜진 스킬로 `ebnhlz:charge`/`charge1`(S1)/`charge3`(S3).
  - 에벤홀츠 S2 소환물 지난날의 잔상의 플래시백: `sktok_ebnhlz_token` ON(ON_SPELL_ON = `_preDelay` 0.93초 뒤 타격 순간) → 키트가 타격 순간 새 kitHit
    `ebnhlz:flash`.
  - 에벤홀츠 배치: `CommonAbilities/Passive`(PassiveBuffAbility)가 그에게 거는 `ebnhlz_c`(템플릿 `die_to_kill_token`, audioSignal `buff_ebnhlz[audio]`,
    `p_skill_darkholeborn`) — 목록의 「정예 에너지 저장」 추측은 틀렸다. 패시브 버프는 붙는 순간(전장에 들어설 때) 시작 → 배치음 곁에 `ebnhlz:born`
    (예전 안젤리나 더 멜로우 위시 `aglna2:born`과 같은 자리).
  - 확인: `test/audio-diy-pick-sounds.test.js` 「선발 黍 / 老鲤 / 黑键」(뱅크, 순수 키, AudioManager 배치, battleHarness → AudioManager로 슈 씨뿌림 한 번·
    재치유 무음·표식·되돌리기, 리 보호·폭발·S3 밀기, 에벤홀츠 저장(마지막이 정예)·플래시백). golden은 diy-038~041·045~047의 fx 수만. [화면 미확인]
- 선발 제시카 더 리버레이티드·파죰카·에이야퍄들라 (2026-11-04, 같은 날 들어온 키트의 커버리지 `todo` 8개 — 5개 연결·3개 `none`; 새 sfx 2키 + 소환물 소리 계획, 공식 클라에서 확인):
  - 제시카 더 리버레이티드(`char_1034_jesca2`) S3: `ExtraBomb`(ProjectileToTileAbility)의 `projectile_chr_jesca2_s3_bomb`이 처음 닿은 적이나 끝점에서 멈출 때
    STOP `p_imp_navalgun_n` → 키트 폭발 fx `bombard`에 `jesca2:s3bomb`. 기동 방패를 곁에 놓으면 `jesca2_jckshd_dir_set`이 그녀에게
    `jesca2_jckshd_dir_set[effect]`(audioSignal `jesca2_jckshd_turnaround`)를 건다 → 키트 fx `buff` `turn`(그녀 id)에 `jesca2:turn`.
  - 파죰카(`char_4055_bgsnow`)의 소환물 타자기(`token_10026_bgsnow_subbow`): `local-char-audio.json`에 항목이 없어 착탄음이 없었다 →
    `char_audio.py --id`로 넣음(모드 Default·Default[D]·S3·S3[D]). 평타 HIT `p_imp_pencrossbow_d`; 그녀의 스킬을 따라가는 타자기 스킬은 소환물
    자신의 스킬 번호로 — S2 사본 `sktok_bgsnow_2`(RangedAttackWithExtraActions)의 투사체 `_s2` HIT `p_imp_pencrossbow_h`, S3 사본 `sktok_bgsnow_3`
    (`_attackBlackboardModeIndex` 2 = 모드 `S3`)의 공격은 `_s3` HIT `p_imp_pencrossbow_s` → `skill-mode-sfx.mjs TOKEN_SKILL_MODES`가 소환물의
    `sfx.units[…].modes`를 만들고(오퍼레이터의 스킬 모드와 같은 `cueSetOf` 길). 시작 뱅크 `sktok_bgsnow_subbow_2`/`_3`은 목록에 `none`: 스킬 신호는
    `BasicSkill._GenerateSignalId` = 스킬 id(`prefabKey`를 덮어쓴 때만 그것; character_table에 덮어쓰기 없음, 공식 클라에서 확인)라 `sktok_bgsnow_2`/`_3`
    을 내고, 그 이름의 뱅크는 없다 — 타자기의 S2 사본은 휘두를 때 소리가 없다.
  - 에이야퍄들라(`char_180_amgoat`) `projectile_amgoat_s2_b`(REACH `p_skill_radiocall_post`)는 `none`: EN·CN 클라 어디에도 그 투사체 프리팹·참조가
    없다(S2는 `projectile_amgoat_s2`만 쏘고 그 HIT는 전부터 남). `sanrio#2` 의상 뱅크 여섯은 이 모드가 기본 모델을 그려 `none`.
  - 확인: `test/audio-diy-pick-sounds.test.js` 「선발 涤火杰西卡 / 鸿雪」(뱅크, 타자기 스킬별 세트, 순수 키, battleHarness → AudioManager로 방향 전환·
    S3 포탄, 타자기 평타·S2·S3 사본 착탄). sim 사건은 그대로라 golden 무변화. [화면 미확인]
- 선발 쏜즈·위디 (2026-11-04, 같은 날 들어온 키트의 커버리지 `todo` 4개 — 1개 연결·3개 `none`; 새 sfx 1키, 공식 클라에서 확인):
  - 쏜즈(`char_293_thorns`) S2: 스킬의 `Thorn` 능력이 시전을 시작할 때 `BuffDuringCasting`(`OnCastStart`)이 그에게 `thorns_s_2[audio]`를 건다 →
    키트가 가시를 일으키는 순간(그를 친 普通伤害, 쿨다운 안이면 없음) 새 kitHit `thorns:s2` `p_skill_prick`.
  - 위디(`char_400_weedy`): `sktok_cannon_1`/`_2`·`ON_OPERA_TRIGGER.cannon_hit`은 그녀 것이 아님 — 무대 장치 펄스 방어 모듈(`trap_028_cannon`)의 스킬과 무대
    스크립트 뱅크이고, 그녀 저수포(`token_10009_weedy_cannon`, 스킬 `sktok_weedy_token`)의 코드 「cannon」 때문에 목록에 잡혔다 → `none`.
  - 확인: `test/audio-diy-pick-sounds.test.js` 「선발 棘刺」(뱅크, battleHarness → AudioManager로 쿨다운 안의 두 번째 피격은 무음). golden은 diy-053~055 fx 수만.
    [화면 미확인]

- 안 한 것: 실버애쉬 더 레인프로스트 `svash2_s_2[show]`(EN 클라에
  그 신호를 내는 PlayAudio 없음)·`svash2_eagle_token[locate]`(독수리 토큰이 키트에 없음), 카넬리안·노시스·루멘 `[eff_cond]` 외의 단계 버프
  (뮤엘시스 유동체는 2026-11-20, 비질 늑대 무리는 2026-12-10 이음 — 위 「재능·소환물 능력 소리」)
  (관리자 메모 「오퍼레이터 효과음」 조사의 H·I 묶음), 적 버프·커스텀 트리거(→ 아래 「적 버프·커스텀 트리거 소리」).
- 확인: `test/local-patch-attack-signals.test.js` 「buff and custom-trigger sounds」(표·혼 S3·락락 S2·티티·프라마닉스 더 프레리타 눈 타일·실제 매치 경로 아스카론 S2).
  [브라우저 미확인 — 혼 S3 과부하 후 공격음이 바뀌는지 들어 볼 것]

### 인형사의 교대 소리 (2027-01-01, 공식 클라 — 캐릭터 프리팹 `CommonAbilities`·버프 템플릿)
- 교대는 순차 능력(전환 버프 → 나가는 클립 1초 → 나오는 클립 1초, sim.md 「傀儡师 전환 2 s」)이다. 소리 신호는 나가는 클립(`Die2Stand`·`Die2Normal`)의 `BuffAfterAffecting`이 거는 `*_switchend[audio]`라서 교대
  시작이 아니라 **1초 뒤**에 난다.
  - 카제마루: 본체로 돌아올 때만 `kazema_switch2normal`(b_char_set, 배치음과 같은 파일). <대역>으로 갈 때는 신호가 없다(1.267초의 재능 소리 `kazema:t1`은 따로).
  - 스펙터 디 언체인드: 갈 때 `ghost2_switch2stand`, 돌아올 때 `ghost2_switch2normal`. `ghost2_standin[switch]`(p_skill_sharpstandspell 11.6초)는 `Stand` 모드의 패시브 버프라 모드가 바뀌는 **2초 뒤**에
    나고, 돌아오는 교대가 시작될 때나 쓰러질 때 0.8초로 끊긴다(ctrlStop `ghost2_stand_effect_end`). 스냅샷도 `ghost2_switch2stand`가 나는 때부터(`_play`가 지연을 넘김).
- 구현: 두 키트의 `dollSwap` 훅이 교대 사건에 `k`·`khold`·`kcut`을 싣는다(위 「키트가 사건에 싣는 소리 키」). 전에는 카제마루의 복귀 소리가 없었고(파일이 다른 유닛의 항목에 있어 뱅크 목록이 놓침),
  스펙터 디 언체인드의 셋은 교대가 시작되는 순간에 났다. 유키 마코토는 「유키 마코토 페르소나 소리」.
- 재발 방지: `test/local-patch-skill-music.test.js`(실제 매치 경로, 횟수와 때)·`test/local-patch-skill-snapshot.test.js`. [들어 보지 않음]

### 베토치키·비르투오사 재능 1의 소리 (2027-01-01, 공식 클라에서 확인 — 캐릭터 프리팹·버프 템플릿)
- 베토치키 재능 1: 스킬이 끝날 때 회복·이펙트와 함께 한 번(`branch_t_1` ON_SKILL_FINISH PlayAudio → `branch:t1`, `p_skill_brhmshld`). 회복 노드(`HealViaMaxHpRatio`)는 HP가 가득 차 있어도 성공으로 끝나므로
  소리와 이펙트 `branch_talent_01`은 그때도 난다. 그래서 'heal' 사건이 아니라 제 `kitHit`이 싣는다(전: 소리 없음, 가득 찬 HP에서는 이펙트도 없음).
- 비르투오사 재능 1: 배치 0.9초 뒤부터 1초마다 공격 범위의 적마다 하나(`cello_t_1[core]`의 `audioSignal` `cello_t_1[audio]` → `cello:t1`, `p_imp_shphrt_h`, 약 0.1초짜리 파일). `n` = 적 수이고 뱅크 상한이 2라
  한 번에 많아야 둘이 들린다. 범위에 적이 없으면 안 난다.
- 버블·클레멘티아·쏜즈·티티의 뱅크는 이미 다 이어져 있었다(버블은 재능에 소리 신호가 없고, 쏜즈의 재능 2 소리는 쏜즈 더 로드스타의 `thorn2:t2`).
- 재발 방지: `test/audio-buff-trigger-sounds.test.js`(때·횟수, 가득 찬 HP). [들어 보지 않음]

## 적 소리 (2026-10-10, 위 「공격 소리 신호」와 같은 규칙)
- 평타: 적 프리팹 모드 0의 신호(`battle/enm_pfb_*.ab`, `_2` 변형은 기본 id 프리팹) — 예전 `pickUnitSfx`가 다른 모드·능력 뱅크를 먼저 집던 3종이
  공식대로: 무덤지기 석상 `e_imp_rockhit`(모드 0 Walk의 combat), 최첨단 살카즈 부패의 전차 근접 `e_atk_shotgun_n`(원거리는 `e_atk_cannonrot`),
  보스 제셀톤 윌리엄스 `e_atk_magic_ice`. 원거리 적은 자기 투사체의 HIT가 착탄음 — 착탄음이 새로 생긴 적 44종(가상적: 총·갑주, 알리스테어,
  '염의 가호' 등). '염의 가호'의 모드 0에는 START 뱅크가 없지만 그 소환물은 모드 0으로 싸우지 않는다 — 아래 「적 기록으로 만든 아군」.
- 적 기록으로 만든 아군 (2026-10-23, 관리자 제보 「'염의 가호' 공격할 때 소리가 안 남(착탄음은 남)」): 炎佑(`enemy_9012_acloon`, 炎 맹약
  소환물)는 아군이라 `enemyMode`(적만 받음)가 오지 않아 늘 모드 0 큐(착탄 'd'뿐)를 냈다. 공식 소리 표에서 평타 뱅크는 모드 2의 것뿐이고
  (`ON_ABILITY_START/ON.enemy_9012_acloon.attack.2` = `e_atk_frlgblck` → `e_atk_frlgblckfr`), 프리팹에서 模式乙 `Skill_2`가 `Modes/2/Body/Skills`에
  있다(`local-enemy-bindings.json`; PRTS "由核心盟约-炎召唤时为模式乙", sim `tokens.js yanyouKit`도 `Skill_2`). 이제 `shared/skill-modes.js
  ENEMY_RECORD_MODES`(炎佑 → 모드 2, `Skill_2`)를 `audio.js _track`이 읽어 처음부터 `emode` 2(`em['2']` 큐: 휘두름 START·발사 ON·착탄).
  祛恶之焰: `char_audio.py`가 모드 안의 스킬(`Modes/<n>/Body/Skills/<이름>`)도 기록 → `sk.skill_2` = START `e_atk_frlgblckh`, 반복 ON
  `e_atk_frlgblcklp`(`loop: 1`, `enemySkillCues`가 반복 뱅크에 표시), 착탄 `e_imp_mortar_n`. sim이 스킬을 켜면(`'skill' on`) START 한 번 + 반복음을
  키 `<id>:esk`로 붙잡고, 끄면 0.2초 페이드로 끊음(`_enemyRecordSkill`; 공식 `ON_ABILITY_END…Skill_2`는 그 반복의 ctrlStop 0.2초뿐). 분사 1초
  틱마다 착탄음은 안 냄 [추정·엔진: 링크 투사체 HIT는 연결될 때 한 번]. 확인: `test/local-patch-attack-signals.test.js` 「炎佑」.
  [브라우저 미확인 — 실제 판에서 휘두름·발사음, 분사 시작·반복·끝을 들어 볼 것]
- 스킬: `sfx.units[id].sk[능력 이름 소문자]` = 그 능력(`Skills/<이름>`) 뱅크 + 투사체 소리. sim이 적 스킬 시전에 `fx 'enemySkill' { id, ability }`를 내면
  START·ON·BORN을 내고(때는 아래 「적 스킬 소리의 때」), 3초 안의 그 적의 공격 없는 피해에 HIT·REACH(`_skillImpact`). (2026-11-26) 반복 뱅크(`loop`)의 START는 `<id>:esk` 반복으로
  붙잡아 그 능력의 `enemySkillEnd`·쓰러짐에 끊고, `swing: 1`인 시전은 다음 타격 'atk'에 일반 공격 소리를 안 내 그 피해가 스킬 피해 길로 간다 —
  수둔 닌자 회전·액젓 추천자 내려찍기, render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 두 적의 스킬 이펙트·소리.
  - **적 스킬의 신호 id** (2026-11-28, 공식 클라에서 확인 — `EnemySkill.AssignData`·`AbilityParallelGroup.DoSetData`; 이전: 늘 `<적 id>.<이름>`만
    찾아, 적 id가 없는 뱅크를 쓰는 스킬은 무음): 적 스킬 능력의 신호는 그 `EnemySkill`이 `_addEnemyIdToSignalId`를 켰을 때만 `<적 id>.<GameObject 이름>`,
    아니면 이름만이다. 묶음 능력의 자식은 `<신호>.<i + 1>`(병렬 묶음도 `AbilityFirstSucceedGroup`처럼). `char_audio.py`가 적 스킬마다 그 깃발을
    `local-char-audio.json` `skillSig`(1 = 적 id, 0 = 이름만)로 기록하고 `enemySkillCues`가 그것으로 뱅크를 찾는다. (2026-11-28 둘째) 모든 적을 다시 뽑았다
    (EN 전체 + EN에 없는 규정 적 11종은 CN `--client`; 다른 필드는 그대로임을 JSON 비교): 스킬 있는 적 99종 모두 `skillSig`가 있고, `skillSig`가 없는 스킬은
    매니페스트 생성이 멈춘다(오류에 다시 뽑는 명령). 스킬이 놓이는 자리는 프리팹의 `Skills/` 또는 옛 프리팹의 `Skill/`이다(`ENEMY_SKILL_ROOTS`, 2026-12-23: 살카즈 보초 `Awake`
    HIT `e_imp_ground`; 같은 자리를 쓰는 다른 적 20종은 2026-12-25에 다시 뽑음, 아래 「적 스킬 소리의 때」). 이름만 쓰는 이름은 그 이름의 모든 적 스킬이 함께 쓰므로, 그 이름의 `.<k>` 뱅크는 스킬 뿌리가 능력 묶음
    (`_abilities`·`_abilityConfigs`)일 때 그 자식 수까지만 제 것이다 — `char_audio.py`가 `skillKids`(자식 수)로 기록. 이름만인 스킬 15개 중 새로 소리가 붙은 것:
    폭탄새 `Boomb` START `e_atk_uav_nbomb`, 래트킹 `DriftSand`·`SandStorm` START·ON(`_cast` + 반복 없는 본음, 상한 없음), 머드락 `RefreshShield` START
    `e_skill_refreshshield`(0.5초 늦게)·`Occupy` START·HIT, 살카즈 후예 기술자 `charge_gunctrl` ON `e_atk_chargevibe`, 살카즈 부패의 전차 `PollutedRangedAtk`
    START `e_atk_cannonrot`, 래트킹 `Mark` HIT `Mark.1`(자식 1 `MaxHpAsc`, 아래). 지금 sim이 시전(`enemySkill`)을 내는 것은 폭탄새·래트킹 둘·머드락 `RefreshShield`이고,
    머드락 `Occupy`(이 모드에 “留声机”가 없어 시전 안 함, sim.md 「머드락(적) 공격 스택」)·기술자(이 모드에 부포가 없어 시전 안 함)·전차(스킬 사격을 일반 공격 소리로 냄)는 시전 사건이 없어 그대로다. 블레이드헬멧 견습
    기사단원·'좌완의 기사' 타이터스 토폴라의 `AtkDesWeaken`은 묶음이 아닌 능력 하나(`AnimatedActionToTargetAbility`, HIT 신호 재정의 없음)라 HIT 신호가 이름
    그대로 `AtkDesWeaken`이고 그 뱅크가 없어 공식도 무음이다 — `AtkDesWeaken.1`·`.2`(`e_imp_magic_m`)는 그 적들 것이 아니다(EN·CN 적 프리팹 어디에도 그 이름의
    묶음이 없음). '즈자이'(`enemy_1517_xi`): 방벽 `ShieldBurst`·`ShieldBurstReborn`만 적 id가 붙고, 십자 공격·
    두 표식 스킬은 이름만이다. 둘째 형태의 표식 `CrossAttackMarkReborn`(병렬 묶음: `MaxDist` `.1`·`MinDist` `.2`)의 자식 1이 시전될 때
    (`GloballUniqueBuffAbility` → `AbilityStandard.OnCastStart`의 START) `battle.ON_ABILITY_START.CrossAttackMarkReborn.1`(`e_skill_burst`, 상한 없음,
    `Battle_Skill_Important`)이 '즈자이' 자리에서 난다 → `sk.crossattackmarkreborn`, sim의 그 시전 `enemySkill`에 한 번. 첫 형태의 `CrossAttackMark`와 `.2`에는
    뱅크가 없다. 표식 버프 `enemy_xi_mark[a]`·`[b]`의 `audioSignal` `enemy_xi_mark_audio`는 `Entity.OnBuffStart`가 표식이 붙거나 옮겨 갈 때마다
    `ON_BUFF_START`로 내지만 그 이름의 뱅크가 `audio_data`에 없어 공식도 무음이다(`TorappuAudioMiddleware.PlayEvent`는 대체 뱅크가 없음, 위 「스킬
    효과음」). 그래서 표식 'status'(`ab:xiMark`·`ab:xiMark2[a]`·`[b]`)에는 소리를 안 붙인다. 재발 방지: `test/audio-enemy-skill-signal.test.js`.
    **래트킹의 표식 소리**(2026-11-28, 공식 클라에서 확인 — `AbilityStandard.OnSpellStart`·`DoCastOnTargets`·`OnCastOnTarget`·`DoEmitAudioSignalForHit`,
    `GloballUniqueBuffAbility`(재정의는 `OnSpellStart`뿐), 프리팹 `enemy_1509_mousek`, zh_CN `audio_data.json`; 이전: `sk.mark`의 HIT 큐가 피해를 기다려 늘 무음):
    `Skills/Mark` 병렬 묶음의 `_abilities` 순서가 `MaxHpAsc`(최대 HP가 가장 낮은 유닛, `mousek_mark[a]`) → `MaxHpDes`라 `battle.ON_ABILITY_HIT.Mark.1`
    (`e_skill_mousekmarkhigh`, 상한 1, `Battle_Skill_Important`)은 `MaxHpAsc`의 것이고 `.2`에는 뱅크가 없다. 자식의 주문(클립 공격 이벤트, 1.967초)이
    `DoCastOnTargets`로 시전 대상마다 `OnCastOnTarget` → HIT를 그 대상 자리에서 낸다 — 시전 대상은 시전이 시작될 때 선택자가 고른 유닛(`_selectTargetTiming` 0)이고,
    주문 때 살아 필드에 있을 때만(`ValidAndAlive`). 표식이 다른 유닛으로 옮겨 가는 것(`OnTick` → `_DoUpdateTarget`)은 신호를 안 낸다. 지금: 키트(`enemies/leaders.js`)가
    자식마다 주문 때 fx `enemySkillHit` `{ id, ability, sub, tgt }`(`sub` = 자식 번호)를 내고, 매니페스트 생성(`skill-mode-sfx.mjs enemySkillCues`)이 묶음 자식의
    HIT 뱅크 `.<k>`에 `k`를 실어, `audio.js`가 그 스킬의 HIT 큐 중 `k`가 `sub`와 같은 것을 낸다. '즈자이' 표식도 같은 클래스지만 HIT 뱅크가 없어 그 사건을 안 낸다.
    재발 방지: `test/audio-enemy-skill-signal.test.js` 「real match path: 鼠王's mark sounds e_skill_mousekmarkhigh once…」(앞 `audio.js`로 실패를 보고 복원).
  - **적 스킬 소리의 때** (2026-12-25, 공식 클라에서 확인 — `AbilityStandard.OnSpellStart`·`DoEmitAudioSignalForSpellOn`·`OnCastOnTarget`·`OnAttackFinished`, 적 프리팹의
    능력 클래스, zh_CN `audio_data.json`; 이전: ON도 시전이 시작될 때 냈고, 원거리 능력의 HIT는 피해를 기다렸으며, 투사체의 REACH와 공격 끝 뱅크는 안 냈다):
    - START는 시전이 시작될 때. ON과 투사체 BORN은 주문 때 = `enemySkill`의 `spell`초 뒤(자로, '늑대 군주' `FearCage` 4.367초). 그 전에 시전이 끊기거나(`enemySkillEnd`)
      쓰러지면 안 난다. 이미 신호가 난 START는 끊겨도 난다(제트맨 `TakeOff`의 뱅크 지연 0.5초).
    - 원거리 능력(`RangedAttack` 갈래)의 HIT는 탄이 떠날 때마다 한 번(「원거리 능력의 HIT도 쏠 때다」와 같은 규칙): `char_audio.py`가 적 스킬에도 `skillHit`·`skillKidHit`를 적고
      큐에 `h`가 붙는다. 능력의 HIT 뱅크가 있는 것은 둘: W `C4`(`e_skill_wcountdown`, 폭탄을 붙일 때 → 터질 때 투사체 REACH `e_skill_wc4explo`)·쇠퇴한 기사 `TripleAttack`
      (`e_skill_boom`). 때는 그 시전이 낸 fx `enemyShot`·`telegraph` `c4`.
    - **휘두름인 시전** (`enemySkill` `swing: 1` — 액젓 추천자 `BlockedBoom`, '잠들지 않는 설산' `PowerAttack`, 가상적: 지느러미 `PowerAtk`; 2026-12-26): 그 휘두름은 일반 공격의 START를 안 내고 그 능력의
      START만 낸다(전에는 '잠들지 않는 설산'처럼 휘두름 사건도 오면 둘 다 났다). 타격 'atk'의 공격 번호로 그 공격의 피해마다 — 맞은 유닛마다 — 그 능력의 HIT·REACH가 한 번씩(`audio.js` `esk`).
      가상적: 지느러미(`enemy_9037_aceel`·`_2`)의 강한 공격(보호막이 저지로 `aceel[power-atk]`가 된 뒤의 첫 막힌 공격)이 이것이다: START `e_atk_elctrlpwr_n_u`, HIT `e_imp_elctrlpwr_n_u`(기본형은 능력의 HIT
      `ON_ABILITY_HIT…PowerAtk`, 숨은 핵심은 탄의 `ON_PROJECTILE_HIT.projectile_enemy_aceel_pwratk` — 둘 다 큐 `d`). 숨은 핵심의 튀는 탄도 튄 유닛마다 HIT을 낸다(일반 공격은 `projectile_enemy_aceel`의
      `e_imp_elctrl_n_u`; 키트가 튄 피해에 `hitOf`로 그 공격 번호를 댐).
      그 키트에서 같이 공식에 맞춘 것(CN 프리팹 `Modes/Default/Body/Skills/PowerAtk`의 `EnemySkill`: COMBAT 가족, 우선순위 90, 쿨 0, 트리거 = `aceel[power-atk]`가 있음): ① 막힌 공격 차례에 【이온 고리파】
      (`Discharge`, 우선순위 80)가 준비돼 있어도 `PowerAtk`가 먼저다. ② 기본형은 `_resetMainAbilityCdWhenCastEnd`라 그 시전이 끝날 때(끊겨도) 일반 공격 간격이 처음부터 다시 돈다 — 다음 공격이 클립 길이(1.367초)만큼
      늦다. 숨은 핵심은 그 깃발이 없어 시전 시작부터 돌고, 끊기거나 대상을 잃어도 쿨을 돌려받지 않는다. ③ 휘두르는 중에 저지가 풀려도 COMBAT 상태는 시전이 끝날 때까지라 보호막 `ShieldGen`이 그 공격을 끊지 않는다.
    - 투사체에 HIT와 REACH 뱅크가 다 있으면 닿을 때 둘 다(`r`: 제셀톤 윌리엄스 `IronSandStorm`). 쇠퇴한 기사의 화살은 꽂힐 때(fx `telegraph` `blastArrow`) HIT이고, 2.5초 뒤 폭발에는 뱅크가 없어 무음.
    - **빈 칸으로 쏘는 공격** (2026-12-27, 공식 클라에서 확인 — `AbilityStandard.OnSpellStart`는 대상을 보기 전에 ON을 내고, `Projectile.OnProjectileReached`는 맞은 유닛과 무관하게 REACH를 냄): 사제 투석기의
      돌은 착탄 fx `explode` `reach`마다 REACH(`e_imp_stnhwr`)를 한 번 낸다(`audio.js _tileShot`). 대상이 사라진 휘두름의 ON(`e_atk_stnhwrfr`)은 다른 공격과 같이 대상 칸이 빈 'atk'에서 난다(2026-12-31, sim.md 「일반 공격 타이밍」 「대상 없는 타격의 소리와 이펙트」).
      재발 방지: `test/render/catapult-stone-fx.test.js`.
    - `ON_ABILITY_ATTACK_FINISH`(적 스킬에서는 부패한 기사 `ChargeAttack`의 `e_skill_hugeaxe_cast`뿐)는 세 부분 채널의 끝 클립이 시작될 때 = 주문보다 끝 클립의 타격 프레임
      (`skillCast` `chanEnd.hit` 1.1초)만큼 앞(`f`·`lead`). 그런 채널이 아닌 스킬에 이 뱅크가 있으면 매니페스트 생성이 멈춘다.
    - 응집된·분산된 영혼의 잔해 `Laser`의 반복 ON은 레이저가 나갈 때(fx `laser`)부터 꺼질 때(`laserEnd`)까지.
    - 옛 `Skill/` 자리의 적 20종 가운데 소리가 붙은 것: 칭밍·탕황 `InvisibleShield`, 영혼의 잔해 둘, 크라운슬레이어 `Blink`, W, 부패한 기사·쇠퇴한 기사, 제셀톤 윌리엄스, 살비엔토 주교 퀸투스
      (`Tidewater*`·`Rockfall*`·`Doom`), 데겐블레허(`Blink*`·`CircleAttack*`), 자로 `FearCage`, '어벤져' `Rush`, 제트맨, 루시안, '블러드 다이아몬드' `Aoe`·`Blink`. 뱅크가 없는 것: 더블린 불꽃 전사 셋
      `BornAnim`·부유의 표류체 `RecoverAnim`·자로 `WildCalling`. '거대하고 못생긴 것'의 `CutTree`는 뱅크가 있으나 이 모드에서는 시전되지 않는다(벨 나무가 없음 — sim.md 「'거대하고 못생긴 것'의 `CutTree`」).
    - 재발 방지: `test/audio-enemy-skill-timing.test.js`(실제 매치 길, 스킬마다 어느 소리가 몇 번·언제). `PowerAtk`의 차례·쿨: `test/seasons-act3-enemies.test.js`, 이펙트: `test/render/ac-boss-fx.test.js`.
- 모드 전환 (2026-10-10 저녁): 공식 `Unit.SwitchMode`는 이전 모드 `InactiveMode`·새 모드 `ActivateMode`(능력 Detach/Attach)뿐 자기 소리가
  없다(적 뱅크에 모드 전환 이벤트도 없음). 바뀌는 것은 그 모드 능력의 신호(`<능력>.<모드 번호>`, `UnitMode.GenerateSignalId`)와 전환 클립의 스파인 이벤트다.
  → plan이 적의 모드 1 이후 공격 신호를 `sfx.units[id].em[n] = { cues, sel? }`로(모드 0과 같으면 생략, 뱅크 없으면 `cues: []` = 그 모드 공격은 무음 — 37종),
  렌더가 공식 모드가 바뀐 것을 보면 `audio.enemyMode(unitId, defId, 모드 번호, 이전 번호)`(fx 담당 계약) → 그 뒤 공격은 그 모드의 큐. 모드 번호 = 프리팹
  `_modes` 순서(local-char-audio.json `modes`) — 2026-10-21 공식 클라로 확인(`Unit._InitUnitModes`가 `_modes[i]`에 i를 `UnitMode.index`로 주고 신호 id가
  그 index를 씀, docs/rules/fx.md 「적 상태의 버프 이펙트」); 렌더 표 `enemy-modes.json`의 모드도 같은 순서라 번호가 같다. 렌더가 모드를 공격 클립으로
  가르므로 두 모드가 같은 클립(`Attack`)이면 바뀐 것을 못 본다(그 적은 모드 0 큐 그대로). 확인: `test/local-patch-attack-signals.test.js` 「enemy modes」(직접 호출).
- 제국 아틸러리 타게티어·코어 타게티어 포탄 (2026-10-22, 관리자 요청): 포탄 피해는 3초 뒤 무출처라 유닛 큐(공격 HIT `e_atk_energyshotcast`·투사체 HIT
  `e_imp_grenade_n`, 둘 다 착탄 'd')가 한 번도 안 났고, 쏠 때는 대체 `enemyHit`만 났다. 이제 `sfx.kit`(`tools/assets/kit-sfx.mjs`, `audio.js kitHitKey`/
  `kitStartKey`): 쏠 때(fx 'bombardShell') `ON_ABILITY_END.enemy_1112_emppnt.attack` `e_atk_aim` [추정·엔진: 공식은 시전 끝 `OnCastEnd`, sim에 그 순간이 없어 쏘는 순간],
  착탄 때 맞은 유닛마다(fx 'bombard' kind `emppnt`와 같은 묶음의 무출처 'dmg', `AudioManager._shellAt`) `ON_PROJECTILE_HIT.projectile_enemy_emppnt`
  `e_imp_grenade_n` — 투사체 HIT 신호는 맞은 유닛마다(뱅크당 동시 2개, popOldest), 아무도 안 맞으면 무음(REACH 뱅크 없음). 공격의
  `ON_ABILITY_HIT…attack` `e_atk_energyshotcast`는 2026-12-02부터 쏠 때 그 대상에게(공격 큐 `h`, 위 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」) —
  그 전에는 착탄 때 맞은 유닛마다 냈다. 처음엔 포탄마다 한 번이었는데 관리자 청취 「기억보다 약함」(2026-10-22) — 파일은 EN 클라 `enmy_snd_imp_2.ab`의 원본과 같은 길이(2.54초),
  음량은 공식 믹서 그룹(`Battle_E_NImp` 0.205). 'mortar' 공격에는 대체 `enemyHit`를 안 내고 `aimedAttacks`에도 안 남김(남기면 배속이 빨라 3초가
  실제 2.5초 안에 지날 때 무출처 착탄 피해가 그 공격의 'd' 큐를 또 냈다). `_2`의 뱅크도 같은 파일. 확인:
  `test/local-patch-audio.test.js` 「帝国炮火先兆者」.
- 안 한 것: 적 버프·커스텀 트리거 소리(아래 「적 버프·커스텀 트리거 소리」), `ON_BOSS_ENTER`(우리 보스엔 뱅크 없음). 적 스파인 이벤트는 위 「공격 소리 신호」의 스파인 이벤트로 남.

## 적 버프·커스텀 트리거 소리 (2026-11-03, EN 클라 적 프리팹 + 버프 템플릿)
- 공식: 오퍼레이터와 같은 길 — 적에게 버프가 붙을 때 그 버프의 `audioSignal`로 `ON_BUFF_START`(`ON_BUFF_TRIGGER`·`ON_BUFF_FINISH`도),
  버프 그래프의 `PlayAudio`가 `ON_CUSTOM_TRIGGER.<신호>`(위 「버프·커스텀 트리거 소리」). 이 모드 적에서 뱅크가 있는 것은 적 약 35종·뱅크 약 55개
  (프리팹 버프 → 템플릿을 따라가 모음; 주기·수명은 프리팹 BuffData `triggerInterval`·`lifeTime`). 소리는 `sfx.kit` 키(`tools/assets/kit-sfx.mjs`),
  sim fx → 키는 `public/js/audio.js enemyBuffSounds`, 끝날 때 나는 것은 `enemyStatusOffSound`. 묶음 가(sim이 이미 그 순간을 알리는 것) — 새 sfx 23키:
  - 해방(평범한 죄수·노련한 죄수·복서 죄수 리더·건장한 죄수·중범죄수·전설의 중범죄수): 해방 모드 L의 패시브 `enemy_liberty[state]` → fx `liberate`.
    남의 해방으로 풀린 죄수(중범죄수의 첫 해방·제셀톤 윌리엄스 킬러 형태 — `LibertyOthersAbility`의 `enemy_liberty_force`는 아직 禁锢인 적에게만)는
    그 소리가 먼저 — fx `liberate`에 새 필드 `forced` 1(`archetypes.js prisoner`).
  - 알리스테어, 제국의 여광: 부품(미장착 칼날·방호 조끼·충격식 아츠 유닛)을 오퍼레이터가 주울 때 `enemy_vtmstr_equip_*[char]`의 PlayAudio
    `enemy_vtmstr_getEquip`(fx `equip` kind `pickup`), 조끼를 입을 때 `enemy_vtlionk_s2`의 PlayAudio `enemy_vtlionk_skill_shld`(보스 자리, fx `vest`).
    `[enemy]` 쪽(적이 줍기)은 이 sim에 없다.
  - 스칼릿 싱어: 피격 20회째 `csdcr_t`가 만드는 `csdcr_skill[audio]` → fx `telegraph` `songOfWar`.
  - '갑주를 베는 검'·'갑주를 부수는 해머': 【瘫痪】 `acstma_s_1[special_stun]`/`acstmb_s_1[special_stun]`이 거는 버프의 audioSignal(뱅크 지연 0.27초) →
    fx `phase` `shotDown`. 하강 끝 모드 `Back_End`의 `enemy_acstma_back`/`_acstmb_back`(2026-11-03): 【瘫痪】이 끝날 때
    `acstma_s_1[special_stun]` ON_BUFF_FINISH의 `SummonEnemiesFollowBranchRoute`가 `[copy_health]`를 단 복제를 부르고, 그 버프가 HP를 옮긴 뒤 모드 2
    `Back_End`로 바꿔 그 모드의 패시브 `acstma/acstmb_passive[unmovable]`(INVINCIBLE)이 붙을 때 그 audioSignal → 복제가 나타날 때 kitHit
    `acstma:back`/`acstmb:back`(`bosses.js kitBlade replace`). 착지 폭발 뒤 집에서 나는 복제도 같은 길.
  - '단현지음'/'열관지음'(가상적: 관·현의 余音): 합주 `PassionSkill`/`DepassionSkill`의 `acdums_audio[passion]`/`[depassion]`과 각 `[delay]`(뱅크 지연
    0.7초) → fx `enemySkill`; 맥동(`CommonAbilities/AOE`) `acdums_audio[aoe]` → fx `explode` `echoPulse`; 피격 횟수로 모드를 바꿀 때 `acdums_t_1`이
    바꾼 모드가 0(Passion = 금)이면 `switch_a`, 아니면 `switch_b` — 자기 피격으로 바뀐 것만(fx `phase` `echo_*`에 새 필드 `hit` 1, `bosses.js
    setEchoForm`; 소환 때 모드·관/현이 정해 주는 모드는 무음).
  - 살비엔토 주교 퀸투스 【物种爆发】: `dslily_doom[effect]`(ON_SPELL_ON부터 3.2초, 1초마다 ON_BUFF_TRIGGER) → fx `telegraph` `speciesBurst`에서 1·2·3초
    뒤 세 번. '사미의 의지' 멸망: ON_CAST_START에 거는 1.8초 `enemy_smdeer_doom[audio]`의 끝 PlayAudio → fx `telegraph` `samiDoom` 1.8초 뒤.
    [추정·엔진: sim의 시전 순간을 그 능력 사건(ON_SPELL_ON·ON_CAST_START)으로 봄]
  - 재생: 자로, '늑대 군주' 쓰러질 때(M1 `Talents/Reborn` BuffToOwner ON_CAST_START `enemy_wlfmster_trigger_fear`의 audioSignal
    `enemy_wlfmster_reborn_start`) → fx `telegraph` `reborn`; '거대하고 못생긴 것' 다시 일어설 때(RebornTalent 버프 `mcmstr_t_state_1[reborn]`,
    `Unit.DoReborn`이 붙임) → fx `revive` `reborn`; 무덤지기 석상·성난 무덤지기 석상 날아오를 때(`Switch2Fly/Born2Fly` `dugago_reborn`) → fx `revive`
    `fly`; 더블린 불꽃 전사·정예 불꽃 전사·불꽃 가디언이 일어설 때(Prop 모드 `Revive[Trigger]`, 5초 한 번 ON_BUFF_TRIGGER), 가상적: 재생이 일어설 때
    (`enemy_acpupp_revive_listener` 트리거의 PlayAudio `acpupp_revive_1`) → 둘째 재생이 시작될 때의 fx `revive` `rise`(2026-12-10, 트리거가 그 시작이다).
  - 제트맨 착지: `enemy_balloon_s[fly]`가 끝날 때 만드는 `balloon_s[land]`의 audioSignal → 상태 `ab:takeoff`가 꺼질 때(`enemyStatusOffSound`).
  - 확인: `test/audio-enemy-buff-sounds.test.js`(뱅크·키·AudioManager 재생, battleHarness 중범죄수 해방의 `forced`·덕로드 한 번·딩페이 `n`). 묶음 가는
    golden 그대로(새 fx 종류 없음). [화면 미확인]
- 묶음 나 (sim이 그 순간을 새로 알림 — 소리 전용 fx `kitHit` { id, k, n? } 또는 그 순간의 fx에 맞은 수 `n`; 새 sfx 14키, `_kitSounds`로 유닛마다
  뱅크 상한까지): 가상적: 총 [최종 처벌] 돌진에 닿은 유닛마다(`achunt_s_1[damage]` audioSignal `…hit_target`, kitHit `achunt:charge`)·[맹신의 서약] 사슬 위
  유닛마다(`achunt_line_damage` PlayAudio `chain_hit`, fx `link` `faithLink`의 `n`); '총을 부수는 리드' 추적 모드 돌진(`actrp*_s_1[damage]`, `actrp:dash`)·
  아츠 실드 반격이 들어간 공격자에게(`actrpa_t_1` PlayAudio `shield_hit`, 반격 피해가 0보다 클 때 — 공식은 앞 노드 성공일 때만); 심해의 소용자 맥동
  (`enemy_dsubrl_aoe[hit]`, 1초 ON_BUFF_TRIGGER, fx `pulse`의 `n`)·딩페이 맥동(`enemy_cjhot_t[aoe]` PlayAudio, fx `explode` `boil`의 `n` — 날지 않는 유닛);
  수둔 닌자 회전 피해(`ymgtop_m1_t[rotate_attack]`, `ymgtop:hit`); 일리온의 나무 버든비스트가 승객을 태울 때(`enemy_mntrjn_add`, `mntrjn:add`; '월장진'의
  승차는 소리 없음); 덕로드가 처음 맞고 Run 모드로(`duckmi_speed_up`, `duckmi:run`); 후회하는 영혼의 성배가 피해를 나눠 받을 때 맞은 적에게
  (`enemy_lrrook[audio]`, `lrrook:share`); '데몬의 칼날' 공격마다 대상에게 — [국가] 안이면 `smgrd_damage_up`, 밖이면 `smgrd_damage`(`enemy_smgrd_damage_up`
  ON_CALCULATE_DAMAGE) — 와 칸을 옮길 때 `smgrd_t_blackfog`(ON_OWNER_ROOT_TILE_CHANGED) [추정·엔진: 첫 칸(등장)은 바뀜으로 안 셈]; 길조의 비린이 다시
  떠오를 때(`parrot_a[fly]` ON_BUFF_ENABLE — 처음 켜질 때는 `[takeoff_effect]`만 만들고 무음, fx `phase` `float`). golden: fx 수만(`kitHit`).
- 묶음 다 (2026-11-03, 버프 템플릿 + EN 클라 적 프리팹; 새 sfx 6키):
  - '제국의 갑옷' 등장 사격: `Skills/Appear/effect`가 대상에게 붙이는 `enemy_vtsk_skillRange`(템플릿 `…_start`, 표시 이펙트 `…marker_01`, 5.8초)의
    ON_BUFF_START가 0.8초짜리 `enemy_vtsk_skillRange`를 만들고, 그것이 끝날 때 범위 칸 이펙트와 PlayAudio `enemy_vtsk_skillRange` → fx `telegraph`
    `barrage`(그 자리 표시)에서 0.8초 뒤(`vtsk:range`). 시전음(START 둘)은 'enemySkill' `Appear`에, 발사음(ON)은 빈 탄마다('atk' `vtskShot`, `ENEMY_SHOT_SKILLS`,
    2026-12-11 — 전에는 시전이 없어 무음).
  - 가상적: 골극: 모드 0 `Horror`(은신)·1 `Cute`(드러남)에 모드마다 패시브(`GeneralAbilities/Ability0`) `enemy_acbunn[horror]`/`[cute]` — audioSignal
    이 그 이름, 블랙보드 `interval` 0.3초마다 ON_BUFF_TRIGGER가 INVISIBLE 플래그를 보고 다른 모드로 `SwitchMode`(+ `enemy_acbunn_switch`). 모드가
    붙을 때 그 패시브가 시작해 ON_BUFF_START 소리(모드 능력은 그 모드 동안만 붙음 — 등장 때 첫 모드도, fx.md 「기본 모드 attach」). sim은 은신 여부를
    0.3초마다 보고 바뀌면(등장 때 Horror도) 소리 전용 kitHit `acbunn:horror`/`acbunn:cute`(`content/enemies/invisible.js kitBoneSpike`; 공격 대상
    수 같은 sim 규칙은 그대로 은신 여부를 바로 봄).
  - 원핵의 악생자: 첫 피해에(`dslntf_tr_1` ON_TAKE_DAMAGE → 모드 1, PlayAudio `Awake`) kitHit `dslntf:awake`(`kitNucleus`). 증식 갑각
    (`trap_156_dsshell`)에 저지될 때(같은 템플릿의 ON_OWNER_BLOCKEE_CHANGED, 같은 PlayAudio)도 같은 kitHit(2026-11-12, rules/sim.md 「규정 적·보스」
    재생 나머지). 갑각을 부술 때(`dslntf_s_1[block]`)는 PlayAudio가 없어 kitHit `dslntf:break`는 소리 없음.
  - 불타는 덩굴: 첫 공격의 폭발(`enemy_ftsjc[aoe]` — 근원에 `[first_attack]`이 있을 때 AOE 뒤 PlayAudio `enemy_ftsjc.aoe`) → fx `explode` `flameVine`.
  - '산크타의 눈': 탄을 빼앗을 때(`hlegle_a[steal]` — 대상 탄약 스킬 남은 수가 0이 아니면 빼앗고 PlayAudio `hlegle_steal_bullet_audio`) → fx `steal`
    (`from` = 그 적). 공식은 탄약 스킬의 탄만 본다(sim은 특성 탄도 빼앗음 — sim 규칙, 소리는 sim 사건을 따름).
  - 확인: `test/audio-enemy-buff-sounds.test.js` 「골극 · 원핵의 악생자 …」(뱅크, 순수 함수, battleHarness 골극 모드 전환 0.3초·악생자 한 번,
    AudioManager). golden: roster 다섯·diy 하나 fx 수만(kitHit). [화면 미확인]
- 안 한 것 — 이 모드에 그 순간이 없는 것: 변종 맹글러비스트 α `rkmbst_stone_disappear_audio`(방패를 깨는 것은 `enemy_mcreep_self_mark`를 가진 광부 유격대의
  물리 피해뿐이고 이 모드에 광부 유격대가 없다 — rules/sim.md 「변종 맹글러비스트 α의 돌 방패」, 2026-11-20 확인), '월장진' `ymtro_t[audio]`(계단 칸), 자로 M2
  `enemy_wlfmster_m2_calling`(WildCalling), 모험을 찾는 선원 `sailor_speed_up`(대포·밧줄), 블러드 앰버 `collect_enemy_dseed`(채집하는 적). 불안해하는 디자이너
  `enemy_crshd_tip_01[audio]`는 이펙트 `enemy_crshd_tip_01`의 소리 부품이 내는데 그 이펙트는 `env_act43side[shooting]`이 있을 때만 나온다(이 모드에 없음).
- 눈의 아이가 밀리거나 끌려 고지대에 부딪히면(`enemy_xdsnow_t[wall]` ON_COLLIDE_WITH_HIGHLAND) 이펙트 `enemy_xdsnow_die_01`의 소리 부품이 `enemy_xdsnow_die_01`을 낸다(`xdsnow:wall`, 2027-01-01).

## 지속 피해 틱 (2026-10-11, 사용자 제보 「아스카론 S2 지속 피해 소리가 공격 소리와 같음」)
- 원인: 아스카론 재능 「死亡拘审」의 틱(`op-ascln.js` `battle.dealDamage(unit, t, { tags: ['dot', …] })`)은 'dmg'에 공격자(그녀 id)가 실리고 'atk'가 없어,
  위 「공격 소리 신호」의 「스킬 자체 피해」로 처리됐다 — S2 중이면 `_skillImpact`가 S2 모드 착탄음 p_imp_smksndrt_h(= 그녀의 S2 공격 착탄)를 틱마다 냈다.
  그 가정(「지속 피해 틱은 공식 착탄 신호가 아님」)은 0.12초 간격 제한으로만 구현돼 있었다. 또 그 틱이 그녀가 막 공격한 대상에 오면 그 공격의 착탄 자리를
  가져갈 수 있었다(지금의 `aimedAttacks`).
- 공식(EN 클라 버프 템플릿 + 공식 클라): 틱은 버프 `ascln_t_1[debuff]`의 ON_BUFF_TRIGGER `Nodes.DamageViaAttr`(attackType BUFF) — 그 템플릿에 PlayAudio 노드도
  `audioSignal`도 없고, `DamageViaAttr.Execute`는 피해 계산·`ApplyModifier`뿐 소리를 내지 않는다. 능력의 HIT 신호도 아니다 → **틱은 무음**.
  같은 꼴(버프 트리거 피해 노드, 소리 없음): 인디고 S2 `indigo_s_2[damage]`(DamageViaAttr), 이네스 S1 출혈 `ines_s_1[damage]`, 텍사스 디 오메르토사 S1
  `texas2_s_1[dot]`(FixedValueDamage), 언더플로우 재능 `udflow_t_1`, 엔텔레키아 재능 `etlchi_t_1[magic_dot]`.
- 고친 것: sim 'dmg' 이벤트에 7번째 필드 = 지속 피해 틱 1(태그 `'dot'` — 우리 sim에서 持续伤害 = attackType BUFF, `professions.js`), 아니면 0
  (`server/sim/damage.js dotFlag`, `docs/rules/sim.md`·`docs/SIM.md`; 이벤트 수·전투 결과 그대로라 golden 무변화). `public/js/audio.js`는 그 틱을 착탄으로 치지 않는다
  (공격 착탄·스플래시·스킬 착탄 모두 아님, `aimedAttacks`도 안 건드림).
- 같은 경로로 함께 무음이 된 것(예전에는 그 스킬 중 틱마다 스킬 착탄음): 위 다섯 + 포덴코 S2 포자 구역·틴맨 구역(`'dot', 'zone'`)·클레멘티아 S2 소용돌이.
  포덴코·클레멘티아(2026-10-23, 클라 프리팹·`audio_data` 확인): 포덴코 S2 피해는 버프 틱이 아니라 투사체 `projectile_chr_podego_s2`가 장판 안 적을
  1초마다 다시 치는 것(`_keepAlreadyHitTime` 1.0, `_hitAfterReached`; 스킬 능력 `skchr_podego_2`의 버프는 침묵·停顿뿐) — 그 능력의 소리 뱅크는
  `battle.ON_ABILITY_START.skchr_podego_2`·`ON_SKILL_START`뿐이고 `ON_ABILITY_HIT.skchr_podego_2`·`ON_PROJECTILE_HIT.projectile_chr_podego_s2`가
  없어(착지 `ON_PROJECTILE_REACH` 하나뿐) 타격마다 소리가 없다. 클레멘티아 S2 소용돌이도 `ON_PROJECTILE_BORN.projectile_chr_clemnt_s2_*`·
  `ON_SKILL_START.skchr_clemnt_2`뿐, HIT 뱅크 없음 → 둘 다 틱 무음이 공식(지금 그대로). 틴맨 `tinman_s_2[buff]`는 ON_BUFF_TRIGGER에 자기 PlayAudio가 있어(구역 맥동음) 공식은 틱마다
  그 소리를 낸다 → 2026-10-22부터 그 틱만 `tinman:s2`(키트의 `k`)(위 「버프·커스텀 트리거 소리」). 라플란드 더 데카덴차 드론·望 바둑돌은 원래 `sfx.kit`로
  따로 내서 변화 없음. 无来源 틱(深水区·원소 등)은 원래 착탄음 없음.
- 확인: `test/local-patch-attack-signals.test.js` 「damage-over-time ticks」(틱 무음·같은 피해 플래그 없으면 착탄음, 틱이 공격 착탄을 가져가지 않음, 실제 매치 경로
  아스카론 S2: 틱 7번째 = 1·공격 = 0·틱 무음). [실제 판 이상 없음 2026-10-28]

## 작전 종료 효과음 (2026-10-07)
- 관리자 제보: 공식 효과음 3개는 이미 웹 매니페스트에 있었다(`sfx.ui.battleOverReduce` / `battleOverNoReduce` /
  `battleOverNormal` = `act1autochess_b_ui_battleover_reduce|noreduce|normal.mp3`, 뱅크 `ui.ON_ACT1AUTOCHESS_BATTLEOVER_*`, 각 1.4초) — 받기만 하고 재생하는
  곳이 없었다.
- 재생: 내 일반 전투(COMBAT)의 결과가 오면(`screens/game.js onResult`, 전투 종료 배너와 같은 자리), 배너 그림(로컬 추출)이 없어도 소리는 낸다.
  결과가 안 온 라운드는 SETTLE에(`settleBattleEnd`), 라운드마다 한 번 — upstream SETTLE 효과음(`battleOverSfx`)은 지움(`upstream.md` 「0.2.0 병합」).
- 어느 소리인지(`ui/gameLogic/phases.js battleOverOf(losses, 나)`) — **관리자 결정 2026-10-11: 클라대로**. 입력은 「이번 결과에 든 플레이어별 LP 손실」:
  모두 0 → NOREDUCE(완벽한 작전), 나는 0인데 다른 플레이어가 잃음 → NORMAL, 내가 잃음 → REDUCE. 누수 수·`perfect`는 보지 않는다.
  근거: 공식 클라 `AutoChessBattleUIViewModel.GetBattleResultStatus` — 서버 패킷의 플레이어별 `hpCost` 목록(`lastBattleResult`)을 돌며
  `isAllPrefect` = 모두 `hpCost ≤ 0`, `lostHp` = 보고 있는 플레이어의 `hpCost`; 짝은 `AutoChessBattleUIRoundResultDialog.OnRender` —
  `isAllPrefect`면 allPerfect 애니 + BATTLEOVER_NOREDUCE, 아니고 `lostHp ≤ 0`이면 perfect 애니 + NORMAL, `lostHp > 0`이면 miss 애니 + REDUCE(결과 창 최대 4초).
  - 솔로: 결과에 나만 — 내 손실 = `battleLossOf(내 perPlayer)` = min(라운드 상한, 셈하는 누수). 셈하지 않는 누수만이면 손실 0 → NOREDUCE(옛 규칙은 NORMAL로
    가정했지만 sim이 `perfect`를 「셈하는 누수 없음」으로 다시 계산해 실제로는 이미 NOREDUCE였다).
  - 협동: SETTLE에 서버가 `m.public.roundLosses` = 살아 있는 모든 플레이어의 이번 라운드 LP 차감(联防 재배분 포함, `settle.js`)을 보내고, 클라
    `settleBattleEnd`가 그것으로 정한다 — 팀원만 잃으면 내 화면도 NORMAL(panel_miss 숫자 없음). 「결과에 든 플레이어」 = 살아 있는 모든 플레이어
    [추정·서버: 클라는 dict를 서버 패킷에서 받기만 해 범위를 알 수 없다 — 우리 매치에서 가장 단순한 읽기. 같은 판(联防)·짝 단위일 수도 있음].
  - 되돌리기(옛 규칙, 2026-10-07~10-10): 셈하는 누수 > 0 → REDUCE, `pp.perfect` → NOREDUCE, 나머지 → NORMAL, 협동 SETTLE은 `uniteResult.losses[나]`만
    (0이면 돕는 쪽도 완벽한 작전 — 관리자 기억 2026-10-08). 되돌리려면 `battleOverOf`를 내 값만 보게(`{ [나]: n }`만 넘김) — `screens/game.js`
    SETTLE 호출에서 `pub.roundLosses` 대신 `{ [myId]: pub.uniteResult?.losses?.[myId] }`, 테스트 `test/ui/gameLogic.test.js` 「settleBattleEnd co-op」.
- 联防·보스 라운드에는 내지 않는다(공식 결과 창이 다른 프리팹). `killBoss*`·`defenceStart`도 아직 연결 안 됨.
- 테스트: `test/local-patch-battleover.test.js`(세 상태·솔로), `test/ui/gameLogic.test.js` 「settleBattleEnd」, 실제 매치 경로
  `test/match/playtest6-matchflow.test.js` 「#235」·「solo round」(联防 뒤 돕는 쪽 NORMAL, 联防 없음 모두 0, 솔로 내 손실).

## 배치 효과음 — 어떤 경로로 놓이든 (관리자 제보 2026-10-07)
- 관리자 제보: 정비 단계 배치·구매·보상에서 배치음이 나지 않았다. 소환물도 배치음이 있고, 望 바둑돌은 수동 배치·재능 배치 모두 소리가 난다(관리자 확인).
- 원래: 전투의 'deploy' 이벤트에서만 났다(라운드 시작 배치는 실제 판에서 확인함 — b_char_set 7 + 자기 소리). 정비 단계 배치·구매·보상·벤치 복귀는 무음,
  구매는 상점 소리 `ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND`(b_char_tokenset = 소환물 배치음)였다.
- 공식 자료(EN `audio_data.json`): 유닛 탄생 `battle.ON_UNIT_BORN.<id>`(전용) → `.char` b_char_set / `.token` b_char_tokenset, 그룹 Battle_UI_Important.
  우리 로스터의 전용 배치음은 매니페스트에 이미 다 있다(`sfx.units[id].born`): 오퍼레이터 15명(望 b_char_stwctpbn, 余 p_skill_frbytrtn_bn, 斯卡蒂2 등),
  소환물 11종(望 棋子 p_imp_stwctptkin, 维什戴尔 wward, 诅咒娃娃 등). 卫戍协议에는 「말 놓기」 전용 뱅크가 없다(`act1vautochess` SHOP_DROP=b_char_set은 다른 모드)
  → 정비 단계도 유닛 탄생 소리를 쓴다 — 공식 클라로 확인(2026-10-10): `AutoChessDummyManager._PlayAudioWhenCharacterPlaced`가 말 종류
  (`AutoChessBattleUtil.GetChessType`)가 MAGIC이 아니면 `PlayAudioSignal("ON_UNIT_BORN", unit)`, MAGIC이면 손으로 `ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND` /
  전장으로 `…_MAGIC_PLACE_BATTLE`. 공식 표(`activity_table` `itemType`) 대조(2026-11-07): 우리 장비 112개는 EQUIP(→ ON_UNIT_BORN), MAGIC은 '신비한 고객' 등 3개(`chess_item_6_0*_m`)뿐이다(규정 장비 116개는 모두 EQUIP). MAGIC('신비한 고객'·두루마리·교편)을 전장으로 놓는 `…_MAGIC_PLACE_BATTLE`은 처음 가져올 때부터 이어져 있었다(2026-11-17 다시 봄, 11-07 대조가 이 길을 못 봄): 서버가 `g.art`를 받으면 `ui/gameActions.js` `SUCCESS_SFX`의 `artPlace` → `tools/assets/audio.mjs` `UI_SFX.artPlace`(그 뱅크, `act1autochess_a_bat_usmgbf`). 끌어 놓기와 방향 휠 확정 모두 `actions.art`를 거치고, 거절된 사용은 오류음만. 재발 방지: `test/local-patch-audio.test.js` 「an Art (MAGIC …) … MAGIC_PLACE_BATTLE once」.
- 장비·MAGIC이 손에 생길 때 (2026-11-17, 공식 클라 + 공식 표·프리팹): 클라는 장비(EQUIP)·MAGIC 더미를 토큰 더미로 만든다(`AutoChessBattleUtil.CreateDummy`: 아이템 종류 EQUIP·MAGIC이면 `isToken` 참으로 만든 데이터 → `CreateTokenDummy`). 그래서 EQUIP의 `ON_UNIT_BORN`은 `Character.PlayAudioSignal`의 토큰 갈래 `battle.ON_UNIT_BORN.token`(b_char_tokenset)이다 — 자기 id 뱅크를 쓰라는 프리팹 표시 `_useIdForAudioSignalMask`는 장비 장치 프리팹 모두 0(EN `btl_pfb_tokens_4` 64개·CN `btl_pfb_tokens_6` 규정 32개), 장비 장치 id의 `ON_UNIT_BORN.<id>` 뱅크도 표에 없다. MAGIC이 손에 놓이면 `battle.ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND`(같은 파일, 상한 1). 둘 다 Battle_UI_Important·음량 1. 우리는 이것을 낙하 연출과 같은 상태 비교에서 낸다(`render/app.js prepDeployed`가 아이템도 보냄, `pieceInfo`가 `itemType`을 실음 → `audio.prepDeploy`: MAGIC은 `sfx.ui.buy`(= `UI_SFX.buy`, 그 뱅크)를 뱅크 `b:magicHand`로, 그 밖은 `playDeploySfx` 토큰 갈래). 손(벤치)·규정 장비 칸(`temp` 앞 다섯 칸)에 새로 생긴 아이템 모두 — 상점 구매, 보상 고르기(`pick` UI 소리와 함께), 전략·특질로 받기, '신비한 고객' 넘겨받기, 장비 합성·조합 결과. 이 모드의 표에는 구매 소리 뱅크가 없어(클로저 테마의 `ON_AUTOCHESS_SHOP_BUY_AC_S_CLOSUR`뿐) 구매 요청 성공음은 껐다(`screens/game.js` buy — 예전엔 장비 구매만 `buy`를 요청 성공음으로 냈다). 장비 칸 안에서 옮기기·오퍼레이터 장착은 그대로(옮기기 무음, 장착 `equip`). 재발 방지: `test/local-patch-audio.test.js` 「an item arriving in the hand / 装备区 (every item of both seasons)」, `test/render/local-deploy-drop.test.js`(아이템도 `pieceDeploy`·`itemType`).
- 규정의 장비 (2026-11-28, 관리자가 공식 영상에서 확인): 규정에서는 장비가 장비 칸에 들어올 때 토큰 배치음이 아니라 오퍼레이터를 놓을 때의 배치음(`ON_UNIT_BORN.char`, b_char_set)이 난다. 영상에서는 장비를 낀 오퍼레이터를 팔아 장비가 돌아올 때 들렸다. 위 토큰 더미 근거는 EN 클라(지난 시즌) 것이고, 규정의 CN 클라 본문은 읽을 수 없다. 그래서 규정만 바꿨다(`audio.js` `CHAR_ITEM_SEASONS`, 시즌은 `installAudio`가 화면의 시즌으로 맞추는 `audio.season`). 구매·보상 같은 다른 경로도 같은 배치 함수를 거치므로 같은 소리로 둔다. 규정에는 MAGIC 아이템이 없어서 MAGIC 손에 놓기는 규정에서 날 일이 없다(CN 코드는 `ON_AUTOCHESS_MAGIC_PLACE_HAND`를 내지만 zh_CN 표에 그 뱅크가 없다). 재발 방지: `test/local-patch-audio.test.js` 「an item arriving in the hand」(두 시즌의 아이템을 각자 시즌으로 돌림).
- 장비 합성음 (2026-11-17, 공식 클라): `battle.ON_ACT1AUTOCHESS_EQUIP_BONUS`(`act1autochess_b_ui_equipupgrade`, 상한 없음)는 합성 자체가 아니라 **정예 장비가 새로 생길 때** 난다. 서버 상태가 올 때마다 `ChessMapInfo.UpdateData` → `_CheckSelfNewGainedChess`가 정비 단계(`inPrepareState`; 첫 동기화는 본 정비 단계일 때만)에 내 맵의 기물 중 지난번에 없던 인스턴스마다 `_OnSelfGainedNewChess`를 부르고, 그 기물이 정예(`AutoChessBattleUtil.IsGolden`)이면 오퍼레이터는 `ON_ACT1AUTOCHESS_CHAR_BONUS`, 장비(`ChessInst.isEquip`, 종류 EQUIP)는 `…_EQUIP_BONUS`를 그 자리에서 낸다. 그래서 장비 2개 합성, 규정 조합(결과 5개 모두 표에서 정예), 처음부터 정예인 장비를 받을 때 모두 나고, 손에 놓인 더미의 `ON_UNIT_BORN.token`(위 항목)과 같은 순간이다. 장착 소리 `…_EQUIP_DONE`은 끌어 장착할 때 놓는 즉시(`AutoChessDragState._DoEquip`, 서버 응답 전)와 교체 확인(`AutoChessGameManager.ReqReplaceEquipFinish`)에서 나므로, 장착하려다 합성이 되는 경우(`gameLogic equipMerges`)는 장착음 → 합성음 + 도착음 순서다. 우리: `render/app.js pieceInfo`가 아이템의 `golden`을 싣고, `audio.prepDeploy`가 정예 EQUIP이면 `sfx.ui.itemMerge`(= `UI_SFX.itemMerge`)를 먼저 낸 뒤 도착음을 낸다 — 정비 상태 비교라 공식의 「새 인스턴스」와 같은 때(우리 합성·조합 결과는 늘 손·장비 칸으로 감). 음량은 같은 함수의 `CHAR_BONUS`(우리 `merge`)와 같이 `audio.sfx` 기본값. 오퍼레이터 쪽은 다음 항목. 재발 방지: `test/local-patch-audio.test.js` 「a golden EQUIP arriving in the hand / 装备区 … EQUIP_BONUS once」.
- 정예 합성음 (2026-11-17, 공식 클라 — 위 항목과 같은 함수): `battle.ON_ACT1AUTOCHESS_CHAR_BONUS`(우리 `UI_SFX.merge`)도 합성 보상 제안이 아니라 **정예 오퍼레이터 인스턴스가 내 정비 맵에 새로 생길 때마다** 한 번 난다 — 3장 합성의 정예(보드·손·임시 칸 어디로 가든, 앞 보상을 아직 안 골라 다음 보상이 줄 서 있어도), 정예로 받는 오퍼레이터(전략·보상·특질의 지급, 승화(`builtin_next_buy_elite`)로 산 것), 한 번에 둘이면 두 번. 옮기기(벤치↔보드)는 같은 인스턴스라 안 나고, 합성 보상 제안이 떠도(전략 리프레사(`band_bonus`)의 두 번째 보상처럼 합성 없이 오는 것 포함) 소리는 없다. 우리 예전 동작은 보상 제안이 처음 뜰 때만이라, 보상이 밀려 있으면 둘째 합성부터와 정예를 바로 받을 때 무음이었다. 지금: `render/promote.js newElitesOf`(지난 정비 상태에 없던 uid 중 정예)를 `render/app.js setPrep`이 배치음보다 먼저 `'eliteGained'`로 하나씩 알리고 `screens/game.js`가 `sfx.ui.merge`를 낸다(벤치 도착과 같은 조건 — 페이지 첫 상태는 빼고, 전투 뒤 첫 정비는 전투 전 상태와 견줌; 공식도 첫 동기화는 본 정비 단계일 때만). 특별 보상 제안(`source` special)의 `refresh` 소리는 그대로. 제자리 정예화(박사의 홀로그램 `use_equip_upgrade_char`·`equip_round_start_upgrade_char`, `PlayerState.promote`)는 우리 uid가 그대로라 소리 없음 [추정·서버: 공식 서버가 제자리 정예화에 새 instId를 주는지는 클라에서 안 보임 — 주면 공식은 소리가 남]. 재발 방지: `test/local-patch-audio.test.js` 「ON_ACT1AUTOCHESS_CHAR_BONUS once for every elite operator new to the own prep …」(실제 매치 경로: 합성·보상이 밀린 둘째 합성·한 번에 둘·정예 지급·옮기기·제자리 정예화의 횟수, `app.js`·`game.js` 연결).
- 합성 정예의 배치음 (2026-11-17, 공식 클라): 정비 단계에서 서버 상태가 바뀌면 `MainGameInPrepare._Refresh`가 만들기 대기열을 비우고 보드·손 칸마다 `_UpdateDummyOnTile`로 그 칸의 더미와 기물 인스턴스를 견준다 — 인스턴스 id·기물 id(`GetChessId`)·소환물 여부가 다르거나 보드 기물의 방향이 다르면 더미를 지우고 `CreateDummyOnTile`로 대기열에 넣는다(같으면 효과만 갱신). `AutoChessDummyManager.OnTick`이 틱마다 하나씩 꺼내 `CreateDummy` → `SetCharacter` → `_OnCharacterPlaced`(탄생 연출 `PlayBornAnimationAndEffect`) → `_PlayAudioWhenCharacterPlaced`(`ON_UNIT_BORN`)를 부른다. 3장 합성의 정예는 새 인스턴스(기물 id도 정예 것)라 이 길로 와서 **배치음이 난다** — 정예 합성음(`ChessMapInfo.UpdateData`, 상태를 받는 그 자리)보다 한 틱 이상 뒤. 우리 예전 동작은 합성 정예를 「소리 없음」에 두었다. 지금: `render/app.js setPrep`의 합성 갈래도 `prepDeployed`를 불러(보드·손·임시 칸 모두) `audio.prepDeploy`가 그 오퍼레이터의 `ON_UNIT_BORN`(전용 뱅크 → `.char`)을 낸다 — `'eliteGained'`가 반복문 앞이라 정예 합성음 다음. `_PlayAudioWhenCharacterPlaced`는 대기열에 같은 아이템 종류(`AutoChessItemType` CHAR·EQUIP·MAGIC·TOKEN)의 만들기가 남아 있으면 소리를 건너뛴다(한 번에 여럿이면 종류마다 마지막 하나만; 2026-11-28 다시 읽음 — MAGIC의 전장/손 뱅크보다 앞에서 거른다, 대기열 순서는 `_Refresh`가 전장 칸 집합(`battleFieldTiles`) 다음 손 칸 집합(`handTiles`)) — 지금(2026-11-28): `render/app.js setPrep`이 한 상태의 배치음 낼 기물(`prepDeployed`)을 반복문 동안 모았다가 끝에 `flushDeploys`로 내보내고, `render/promote.js placementSoundsOf`가 보드 → 손 → 임시 칸 순서로 종류(`dummyTypeOf`: 오퍼레이터 CHAR·소환물 TOKEN·아이템 표의 `itemType`)마다 마지막 하나를 고른다. 나머지는 `queued`로 가서 `audio.prepDeploy`가 배치음을 안 낸다 — 정예 장비의 `EQUIP_BONUS`(`ChessMapInfo` 쪽, 다른 길)와 部署 대사(`_OnCharacterPlaced` 이벤트)는 그대로. 같은 칸 집합 안의 순서는 우리 상태 배열 순서로 둔다 [추정·엔진: 칸 집합(HashSet)의 순서는 안 읽음 — 전용 뱅크가 다른 둘이 겹칠 때만 차이]. 임시 칸이 어느 칸 집합인지도 안 읽어 손 뒤에 둔다. 공식 대기열에는 우리가 소리를 안 내는 더미(전투 뒤 손 칸 등)도 들어갈 수 있지만, 우리는 소리를 내는 것끼리만 견준다. 전투 'deploy'(라운드 시작 배치)는 다른 길이라 그대로. 남아 있는 기물을 다시 만드는 경우(2026-11-28, 공식 클라: `_UpdateDummyOnTile`, 끌기 `AutoChessDragState.OnExit` → `MarkReturned`): ① 제자리 정예화(박사의 홀로그램, `PlayerState.promote`) — 기물 id가 정예 것으로 바뀌어 다시 만든다(instId와 상관없이, 보드·손 모두). ② 보드→보드 이동·맞바꾸기 — 끄는 동안 `MarkLeaving`이 더미를 목록에서 빼고, 상태를 나갈 때 `MarkReturned`가 **처음 칸**에 되돌려 놓으므로(그 칸이 비어 있으면 `Add`만, 소리 없음) 서버 상태가 오면 처음 칸의 더미는 지워지고 새 칸에 새 더미가 생긴다. ③ 제 칸에서 방향만 바꾸기 — 보드 기물(`ChessInst.isInBattle`)의 방향이 더미와 다르면 다시 만든다. ④ 손 안에서 칸만 옮기기(맞바꾸기·임시 칸에서 손으로 포함)·보드→손 복귀 — 끈 더미가 처음 칸으로 돌아가는 것은 손 칸도 같아, 새 손 칸에 새 더미가 생기고 `_PlayAudioWhenCharacterPlaced`는 전장/손을 가르지 않는다(CHAR·TOKEN·EQUIP면 `ON_UNIT_BORN`, MAGIC이면 손 뱅크). 같은 칸·같은 방향으로 다시 놓으면 그대로(소리 없음). `SetCharacter`를 부르는 곳은 만들기 대기열 `OnTick`·`_DoCreateOnTile`·`CreateDeadLikeDummy`뿐이고 `Add`는 `SetCharacter`·`MarkReturned`뿐이라, 놓을 때 새 칸에 미리 세우는 길은 없다. 지금: `render/promote.js remadeOf`가 앞 상태와 견줘 ①~④를 고르고(④는 손 칸에 선 기물 중 앞 상태에서 손 칸이 아니었거나 다른 칸이던 것), `render/app.js setPrep`이 다시 지은 뷰(①, 모델 키가 바뀜)와 그대로 둔 뷰(②~④)를 그 칸에서 낙하(`onDeploy`, 미끄러지지 않음; 아이템은 낙하가 없어 번쩍임과 소리)시키고 `prepDeployed`를 부른다. 방향 휠이 칸에 붙든 기물(`holdPiece`)은 서버 적용 전 상태로 보지 않는다(앞 상태와 칸·방향이 다르면 적용된 것). ④는 관리자 결정 2026-11-28 「공식처럼」으로 넣었다 — 예전에는 손 안 이동은 미끄러짐, 보드→손은 낙하만이었다(관리자 제보 2026-10-08 「일단 맞는 것 같아」, 이 결정으로 물러남). 규정의 장비 칸(임시 칸 앞 다섯) 안 옮기기는 손 칸이 아니라 그대로 둔다(위 「장비·MAGIC이 손에 생길 때」). ②③과 보드 위 ①은 전장 칸 이벤트 1206(`_OnCharacterPlaced`)을 쏘아 정비 본 단계면 部署 대사(`PLACE_CHAR`)도 난다 — 공식 클라에서 확인(보드 안 이동은 공식 화면으로도), 우리는 `pieceDeploy`의 `remade`(전투 뒤 첫 정비는 빼고)로 낸다(위 「오퍼레이터 음성」). 재발 방지: `test/local-patch-audio.test.js` 「a merge's elite sounds its placement (ON_UNIT_BORN) after the promotion cue …」·「a kept piece the client builds again drops in with its placement sound …」(손 칸 이동·보드→손 복귀, 보드의 部署 대사 포함)·「several drop-ins in one prep state sound only the last of each item type …」.
- 고친 것: 소리는 정비 화면의 **낙하 연출과 같은 곳**에서 난다 — `render/app.js` setPrep이 내 보드·벤치 상태를 이전과 비교해 낙하(onDeploy)를 틀 때
  `pieceDeploy` 이벤트(`prepDeployed`) → `screens/game.js` → `audio.prepDeploy` → `playDeploySfx`(전투 'deploy'와 같은 함수: 전용 소리 → 공용, 공식 믹스).
  서버가 넣어 주는 보상(정예화 보상·결산 보상)도 상태 비교라 잡힌다. 경우별:
  - 소리 남: 구매·보상으로 벤치 도착, 벤치→보드, 소환물(전용 또는 b_char_tokenset), **전투 뒤 정비로 돌아올 때 보드의 말**(`backFromBattle` — 관리자 결정
    2026-10-08 「라운드 종료 후, 배치 단계 진입할때도 배치음이 나오는게 맞아」). 벤치 말은 낙하만.
    3장 합성의 정예도(보드·손·임시 칸 모두, 합성 연출과 함께; 정예 합성음 다음 — 위 「정예 합성음」, 2026-11-17).
    제자리 정예화·보드 안 이동·맞바꾸기·제 칸에서 방향 바꾸기·손 안에서 칸 옮기기·보드→벤치 복귀도(낙하와 함께, 2026-11-28 — 위 「합성 정예의 배치음」;
    보드→벤치 복귀는 예전에 낙하만이었다 — 관리자 제보 2026-10-08, 관리자 결정 2026-11-28 「공식처럼」으로 물러남).
  - 소리 없음: 판매, 페이지 로드·재접속
    첫 동기화, 전투 뒤 벤치 복원, 장비 장착(`equip` 소리), **협동 정비에서 남의 보드를 보러 갈 때 그 보드의 말과 내 보드로 돌아올 때**
    (낙하는 함) — **관리자 결정 2026-10-11 「코드대로」(확인 항목)**: 클라는 배치음을 `SetCharacter`(말이 만들어지거나 옮겨질 때)에서만 낸다
    (공식 클라 `AutoChessDummyManager._PlayAudioWhenCharacterPlaced`, 호출자는 만들기 대기열·`_DoCreateOnTile`·`CreateDeadLikeDummy`뿐) —
    카메라가 보드를 바꾸는 쪽은 `SetCharacter`를 부르지 않는다. 관리자가 공식 협동 영상(보드 전환 순간에 배치음이 나는지)으로 나중에 확정한다.
    구현: `render/app.js SCOUT_DEPLOY_SFX = false` — 정탐 보드 말의 `pieceDeploy`를 내지 않고, 정탐 뒤 내 정비로 돌아올 때는 `battleSincePrep`
    (그 사이 실제 전투에 들어갔는지)가 거짓이면 낙하만.
  - 되돌리기(옛 관리자 결정 2026-10-08 「남의 보드도 소리 남」, 돌아올 때도 같은 규칙으로 가정): `render/app.js`의 `SCOUT_DEPLOY_SFX`를 `true`로 —
    정탐 보드의 보드 말(벤치 제외)이 처음 보일 때·옮겨졌을 때와 정탐 뒤 복귀 때 다시 소리. 테스트 `test/render/local-deploy-drop.test.js`의
    `SCOUT_DEPLOY_SFX = false` 단언을 같이 바꾼다.
  - 낙하(관리자 제보 2026-10-08): 전투 뒤·정탐 뒤 내 정비로
    돌아올 때 말 전부(벤치 포함 [추정·화면: 클라이언트 정비 말은 칸·슬롯에 새로 만드는 더미]), 정탐한 보드(`enterBattle({prep})` → `battleView`)의 말 전부가
    떨어진다. 같은 보드에 다시 들어오면(팀원이 말을 옮겨 m.field가 새로 옴, `scoutSeen`) 새로 왔거나 옮긴 말만. 실제 협동 판(봇 3, 2라운드 — 팀원 줄 클릭 →
    「보러 가기」 → 내 줄)에서 ROUND_START:2·정탐·복귀 모두 onDeploy + b_char_set, 낙하 확인(2026-10-08 기준 — 2026-10-11부터 정탐·복귀는 낙하만, 위).
  - 벤치→보드를 실제 UI로(끌어 놓기 → 방향 휠 → 확정) 하면 소리·낙하가 없었다(관리자 제보 2026-10-08):
    휠의 `holdPiece`가 그 칸을 뷰의 집(`_home`)으로 만들어 `moved`가 false라, 놓은 지 1.3초(`DROP_PENDING_MS`) 안에 온 상태는 「서버 적용 전」 분기로
    빠졌다(`actions.move`를 직접 부르는 확인은 이 경로를 타지 않는다). 상태에 보드로 새로 나타난 말은 그 분기에서 뺀다. 확인: 실제 마우스 끌기 + 방향키로
    0.3초·2초 뒤 확정 모두 onDeploy + b_char_set.
  - 한 상태에 여럿(서버 자동 배치가 8~12개를 한 번에, 합성 둘, 맞바꾸기, 전투 뒤 보드): 종류마다 마지막 하나만 난다(2026-11-28, 위 「합성 정예의 배치음」 — 예전에는 공용 배치음 뱅크 `ON_UNIT_BORN.char`의 상한 2·popOldest에 맡겨 마지막 둘이 남았다).
  - 라운드 시작: 정비에서 막 놓은(1.5초 안, `PREP_DEPLOY_OVERLAP_MS`) 같은 모델의 전투 'deploy'는 다시 울리지 않는다.
- 함께 고친 것: 1라운드처럼 보드·벤치가 비어 있을 때 **첫 말이 낙하하지 않던 것**(`before.length` 조건) — 동기화를 한 번 마친 뒤(`prepSynced`, 모든 말이 자리를 찾음)면
  빈 상태 다음 말도 새로 온 것. 오퍼레이터 구매는 상점 소리(b_char_tokenset)를 빼고 배치음만(장비 구매도 2026-11-17부터 배치음만 — 위 「장비·MAGIC이 손에 생길 때」).
- 확인: 단위 `test/local-patch-audio.test.js` 「deploy sounds on every placement」, 소스 `test/render/local-deploy-drop.test.js`. 실제 솔로 판(Chrome:
  1라운드 정비에서 구매 → 보드 → 벤치, 자동 배치, 전투 시작) — 세 경로 모두 b_char_set,
  전용 소리(b_char_tpartclce·snwlprdg·p_skill_frbytrtn_bn) 확인, 전투 뒤 정비 시작에 전체가 울리지 않음.

### 소환물·장치의 죽음 소리 (2026-12-08, 공식 클라·프리팹·표)
- 공식 클라에서 확인: 유닛이 끝나면(`BattleController.OnUnitFinished`) 끝난 이유가 사망류(`HP_ZERO`·`FALLDOWN`·`DEADLIKE_WITHDRAW`·`HP_ZERO_WITH_NO_SOURCE` —
  `Entity.IfReasonIsDeath`)일 때 `ON_UNIT_DEAD`, 손으로 철수(`WITHDRAW`)일 때 철수 신호를 내고, 그 밖(`SILENT_WITHDRAW` 등)은 아무것도 내지 않는다. 신호의 키는
  `Character.PlayAudioSignal`이 정한다: 소환물(`isToken`)은 `token`, 오퍼레이터는 `char`(형식 갈래 포함)인데, 프리팹 루트의 `_useIdForAudioSignalMask`
  비트 1이면 `ON_UNIT_BORN`을, 비트 2면 `ON_UNIT_DEAD`를 그 유닛의 id로(스킬이 `overrideAudioSignalId`면 스킬 id로) 낸다. 미들웨어는 없는 이름의 뱅크를 다른 것으로
  대신하지 않으므로 그 id의 뱅크가 표에 없으면 무음이다(모드 훅 `HookPlayAudioSignal`은 이 모드에서 거짓, 애니메이터 훅은 `CharacterAudioHooker`·`SpineSkinAudioHooker`가
  있는 프리팹만). EN 소환물 프리팹은 거의 모두 마스크 3(467개 중 442개), 오퍼레이터는 대개 0이나 1.
- W의 적 방향(此面向敌, `token_10008_cqbw_box`, 마스크 3): 터진 뒤 `sktok_cqbw_token`의 `BuffAfterAffecting`이 자기에게(출처도 자기) `suicide` 템플릿
  (`Withdraw` `_withdrawSource`·`_switchToDeadState`)을 걸고 `Character.Withdraw`가 `DEADLIKE_WITHDRAW`로 끝낸다 — 사망류라 `ON_UNIT_DEAD`가 나가지만 키가
  `ON_UNIT_DEAD.token_10008_cqbw_box`이고 그런 뱅크가 없어 **무음**이다. 수명이 다하거나 W와 함께 사라질 때도 같은 키라 무음. 전에는 소환물 쓰러짐(`b_char_tokendead`)을 냈다.
- 구현(원인 제거): 추출기 `tools/local-extract/char_audio.py`가 오퍼레이터·소환물 항목에 마스크를 `idSig`로 적고(`tools/assets/local-char-audio.json`),
  매니페스트 생성 `tools/assets/plan.mjs` `ownIdSignals`가 비트 2면 자기 `ON_UNIT_DEAD` 뱅크를, 없으면 `dieOff`를, 비트 2가 아니면 자기 뱅크를 버리고 부류 기본을 쓰게
  한다(`idSig`가 없는 항목이면 생성이 멈춤). `public/js/audio.js deathSfxUrl`은 `dieOff`면 무음. 이 갈래로 무음이 된 소환물 9종: 적 방향, 샴페인 폭탄
  (`token_10031_swire2_gdtrap` — 키트의 `consumed`로 이미 무음), 메딕프로브(`token_10000_silent_healrb`), 밤의 등불(`token_10029_slent2_protrb`), 저주인형
  (`token_10006_vodfox_doll`), 사막의 오벨리스크(`token_10011_beewax_oblisk`), 본능의 부름(`token_10054_phatm2_encdool`), 칼튼(`token_10073_morphs_ghost`),
  战术锚点(`token_10068_kalts2_mtship`). 자기 뱅크를 버린 유닛은 지금 데이터에 없다.
- 배치음(비트 1, 2026-12-08): 같은 `ownIdSignals`가 비트 1이면 자기 `ON_UNIT_BORN` 뱅크를, 없으면 `bornOff`를, 비트 1이 아니면 자기 뱅크(와 그 더빙,
  `skill-mode-sfx.mjs dubbedSfx`의 `born`)를 버리고 부류 기본(`.char` b_char_set / `.token` b_char_tokenset)을 쓰게 한다. `audio.js deploySfxUrl`은 `bornOff`면
  무음 — 전투 'deploy'와 정비 낙하(`prepDeploy`) 모두. 지금 데이터(EN 프리팹)에서 바뀐 것은 비트 1인데 뱅크가 없는 넷: 안젤리나 더 멜로우 위시(선발 오퍼레이터
  `char_1015_aglna2`, 마스크 3 — 배치 때 그의 Born 클립 소리 `aglna2:born`만 남음, 아래 「등장 클립 소리」), 사막의 오벨리스크(`token_10011_beewax_oblisk`), 체리 3호(`token_10037_mitm_trshrb`),
  재구성체(`token_10050_monstr_prosts`) — 전에는 b_char_set / b_char_tokenset을 냈다. 자기 배치 뱅크가 있는 유닛은 모두 비트 1이라 자기 뱅크를 버린 유닛은 없다.
  무음인 소환물 셋도 공용 소환물 배치음(`ON_UNIT_BORN.token`, b_char_tokenset)으로 대신하지 않는다: 비트 1은 공용 키를 자기 id로 바꿔 넣고
  (`Character.PlayAudioSignal`), 없는 뱅크를 공용으로 돌리는 갈래는 없다(공식 클라에서 확인). 공식 표도 자기 id 소환물이 공용음을 내야 할 때는 자기 이름의
  뱅크에 같은 파일을 넣어 둔다(메딕프로브 `token_10000_silent_healrb`, 네크라스의 `token_10043_necras_skeltn`, 메커니스트의 `token_10069_mcnist_mcgraf`) — 셋은 그 뱅크가 없다.
- **등장 클립 소리**(2026-12-26, 관리자 제보 「안젤리나 더 멜로우 위시를 상점에서 사면 배치음이 없음」): 모델의 `AudioWhenPlayAnimation`이 Born 클립에 단 소리는
  유닛이 태어나는 모든 곳에서 난다 — 전투 배치와 정비의 구매·배치·이동. 공식 클라의 정비 더미도 놓일 때 Born 클립을 튼다(`AutoChessDummyManager._OnCharacterPlaced` →
  `Character.PlayBornAnimationAndEffect`, 공식 클라에서 확인). [추정·CN: 더미의 클립에도 그 소리가 남 — `AudioWhenPlayAnimation`이 CN 전용 클래스] 위 `bornOff`(2026-12-08)가
  공용 배치음을 끈 뒤 이 소리가 전투의 'deploy' 사건(키트 `deployK`)에만 있어 정비에서 무음이었다. 이제 추출기 `char_audio.py`가 클립 → 신호를 `clipSig`로 적고,
  `plan.mjs bornClipKey`가 `sfx.units[id].bornK`(`sfx.kit` 키)로 싣고(그 뱅크의 키가 없으면 생성이 멈춤), `audio.js _bornClip`이 `playDeploySfx`에서 낸다 — 전투와
  정비가 같은 길, 키트의 `deployK`는 뺌. 한 상태에 여럿이 놓여 `ON_UNIT_BORN`을 건너뛰는 기물도 클립은 틀므로 이 소리는 낸다. 이런 클립이 있는 유닛은 그뿐이다
  (공식 표의 `ON_PLAY_ANIMATION` 뱅크 셋이 모두 그의 것). 전수로 봐도 정비에서 소리 없는 오퍼레이터는 없다.
  재발 방지: `test/content/tokens_summons.test.js` 「no operator is dropped in the prep without a sound」. [화면 미확인]
- 스킬 id 키: `overrideAudioSignalId`를 덮는 스킬은 `AppearSkill`뿐이고(`_overrideAudioSignalId`), EN `[uc]skills.ab`에서 켜진 스킬은 槐琥 S1·弑君者 S2·S3뿐(둘 다 이 모드에
  없음). 추출기가 그런 스킬을 `idSkill`(스킬 순번)로 적고, 마스크가 있는 유닛에 `idSkill`이 있으면 매니페스트 생성이 멈춘다(스킬별 배치·죽음 소리를 먼저 만들 것).
- 죽음이 아닌 퇴장(2026-12-10): `deathSfxUrl`은 `dead`(사건이 죽음인지, `shared/protocol.js dieIsDeath`)가 거짓이면 무음이다 — 네크라스의 소환물과 칼튼이 주인과 떠날 때, 배달 좌표, 터진 바둑돌 …(목록: rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). 쓰러짐은 아니지만 죽음인 오퍼레이터의 퇴장(수르트 잔불, 니어 더 래디언트 나이트 S2 끝 …)은 이제 오퍼레이터 쓰러짐 소리를 낸다.
- 재발 방지: 원인 제거 — `tools/assets/plan.mjs ownIdSignals`가 `local-char-audio.json` `idSig`·`idSkill`을 읽음; 실제 사건 길 `test/audio-skill-projectiles.test.js`
  「W mine and D12 sounds」(지뢰가 터지고 물러날 때 소환물 쓰러짐이 없음), `test/content/tokens_summons.test.js` 「deploy sound follows _useIdForAudioSignalMask bit 1」. [화면 미확인]

### 望 棋子 효과음 (관리자 제보 2026-10-07: 터지는 소리, 재능 바둑돌 배치음)
- 터진 돌은 사망음이 없다(fx `consumed`) — 공식 클라·프리팹에서 확인(2026-12-08): 돌의 스킬 프리팹 `sktok_wang_1`·`_3`(S2는 `ExplodeCross`·`ExplodeRow`·`ExplodeCol` 셋)의
  터지는 능력에 붙은 `ActionToOwner`가 능력 사건 5에서 `Withdraw {_withdrawSource: true, _switchToDeadState: false, _force: false}`를 돌리고, `Nodes.Withdraw`는
  `manual` 거짓으로 `Character.Withdraw`를 불러 끝난 이유가 `SILENT_WITHDRAW`(사망 상태 아님·손 철수 아님)다. `BattleController.OnUnitFinished`는 이 이유에 아무 신호도
  내지 않으므로, 마스크 3에 자기 `ON_UNIT_DEAD` 뱅크(b_char_tokendead)가 있어도 터진 돌은 무음이다. 돌 프리팹의 재능 버프(`wang_stone1_t_1[trigger]`)와
  `wang_stone*` 템플릿에는 다른 철수·사망 노드가 없다(`ActionToOwner`가 물리는 출처가 돌 자신인지는 따로 읽지 않았다 — 돌이 물러나는 노드가 이것뿐이라 그렇게 봄).
- 공식(EN `audio_data.json` + zh_CN `buff_template_data.json`): 놓은 바둑돌(토큰)이 터지면 그 토큰 능력 `ON_ABILITY_START.sktok_wang_<n>`
  = **p_atk_stwctp_d / _h / _s**(Battle_P_SAtk) + 타격 p_imp_stwctp_*(Battle_P_SImp). 우리는 타격음만 냈다(빠진 쪽 = 터지는 소리 자체).
  - S1 取势 타격 `wang_stone1_t[damage_audio]`: 적에게 거는 `wang_stone1_t[damage]`(지속 `sluggish`, `triggerInterval 1`, 첫 발 즉시)의 자식 버프가
    **매 틱** p_imp_stwctp_d를 튼다 → 6.5초 동안 7번. 우리는 터질 때 1번이었다.
  - 재능 바둑돌(跟子 = 望의 투사체, PRTS): S1·S3는 같은 파일(`ON_PROJECTILE_HIT.projectile_chr_wang_stone1`, `BEHAVIOUR_TRIGGER.…stone3`),
    S2는 `ON_PROJECTILE_BEHAVIOUR_TRIGGER.projectile_chr_wang_stone2` = p_atk_stwctps_h.
  - 배치음: 수동(놓은·재배치) 바둑돌 = 토큰 탄생 `ON_UNIT_BORN.token_10064_wang_stone1` p_imp_stwctptkin, 재능 바둑돌 = 투사체 탄생
    `ON_PROJECTILE_BORN.projectile_chr_wang_stone1~3` **p_imp_stwctptkpa** — 두 소리가 다르다(관리자 확인: 둘 다 소리 남).
- 고친 것: `tools/assets/kit-sfx.mjs` 키 5개(`wang:1s/2s/2fs/3s`, `wang:thrown`, 파일 5개 새로 받음), `audio.js kitStartKey`(터지는 소리 → 그다음 `kitHitKey` 타격),
  S1의 `wang:1`은 `server/sim/content/kits/ops/op-wang.js` DoT 틱마다 소리 전용 fx `kitHit`(`zone`에서는 S1 타격음을 빼 이중 재생 없음). 재능 바둑돌은 같은 틱의 `summon` fx `follower`
  플래그로 알아보고 토큰 탄생음 대신 `wang:thrown`.
- 다 쓴 바둑돌의 `ON_UNIT_DEAD`(b_char_tokendead): 우리 시뮬레이션은 터진 바둑돌을 퇴장시키고 `consumed`라 무음 — 공식과 같다(첫 항목). 동시에 여럿 터질 때는 공식 popOldest(최대 1~2) 그대로(2026-10-10, 키별 160ms 간격 삭제).
- 확인: `test/local-patch.test.js` 「望 client-data rules」(틱 수 = kitHit 수, 시뮬 수정 전 실패 확인), 「望 (maintainer report 2026-10-07)」, `test/local-patch-audio.test.js`
  「望 stone pop」·跟子 배치. 디버그 아레나(샌드백을 활성 바둑돌 칸으로 옮김) —
  S1 p_atk_stwctp_d + p_imp_stwctp_d, 이후 1초마다 p_imp_stwctp_d(총 7), S2 _h, S3 _s, 재배치 바둑돌 tkin, 재능 바둑돌 tkpa(tkin 없음).
- 望 S3 발동음 (관리자 제보 2026-10-08): 공식 `battle.ON_SKILL_START.skchr_wang_3` = **p_skill_stwctp_s**
  (Battle_UI_Boost; S1·S2는 시작 뱅크 없음). `tools/assets/plan.mjs`가 소리 있는 스킬이 하나뿐이고 그게 풀의 기본 스킬 번호가 아니면 `skill`도 `skills`도
  안 넣어 통째로 빠졌다 → 그 경우도 `skills`에 넣음. 같은 이유로 무음이던 琳琅诗怀雅 S3·普罗旺斯 S2·华法琳 S2(b_char_atkboost / healboost)도 같이 생김.
  매니페스트 재생성(fetch-assets)으로 바뀐 것은 이 4명 + 파일 1개(p_skill_stwctp_s.mp3). 디버그 아레나에서 S3 발동 때 p_skill_stwctp_s 재생 확인
  (아레나는 샌드백이 범위 밖이라 S3가 저절로 안 켜져서 `skill.activate`로 켬). 테스트 `test/local-patch-audio.test.js`.
- 시작음이 없는 스킬 (2026-11-03): 공식은 그 스킬의 `ON_SKILL_START`(또는 그 대신의 능력 뱅크)가 없으면 시작음을 안 낸다. 우리는 `skills`에 그 번호가
  없으면 유닛의 `skill`(풀 기본 스킬의 시작음)을 냈다 → `public/js/audio.js unit()`이 `skills`가 있는 유닛에서는 내지 않고, plan은 스킬이 여럿인
  오퍼레이터에 늘 `skills`를 쓴다. 지금 데이터에서 바뀐 것은 비비아나 S3뿐(나머지는 이미 무음).

## 랜덤 매칭·방 알림음 (관리자 결정 2026-10-14)
- 공식(EN 공식 클라): 매칭 화면 `AutoChessMatchingView.Render`가 결과(`AutoChessMultiMatchResult` NONE·CANCEL·SUCCESS·TIMEOUT)로 연출을 켜고,
  성공 연출 `_OnSucAnimChanged`가 `ON_ACT1AUTOCHESS_MATCH_SUCCEED`(act1autochess_g_ui_match_succeed, 2.0초), 시간 초과(`matchTimeMax` 120초) 연출
  `_OnFailAnimChanged`가 `ON_ACT1AUTOCHESS_MATCH_FAIL`을 낸다. 취소(CANCEL)는 소리 없음 — `MATCH_CANCEL` 뱅크는 데이터에 있지만 C# 코드에 재생하는 곳이 없다.
  방은 `AutoChessRoomState._HandlePlayersDeltaResult`가 새로 들어온 플레이어가 있으면 `ON_ACT1AUTOCHESS_PLAYER_JOINROOM`을 한 번(입장 토스트는 사람마다).
- 우리(`public/js/ui/matchQueue.js queueCue`): 4명이 모여 수락 창이 뜨는 첫 `room.matchFound` → `matchSucceed`(수락 수 갱신은 무음). 매칭이 본인 탓 없이
  깨짐 → `matchFail`: 그룹이 해산돼 큐로 돌아옴, 큐에서 빠진 이유가 `left`·`declined`가 아닌 모든 것(동료 거절·확인 시간 초과·방 변동·서버). 리메이크에는
  검색 시간 초과가 없어 이것들이 공식 TIMEOUT 자리. 본인 취소·거절 → `matchCancel`(공식 코드에 재생처 없음 — 관리자 요청으로 넣음).
  수락 창 카운트다운(5초)도 아래 경고음을 낸다 — 아직 답하지 않은 사람만(리메이크 창, 공식에 없음).
- 방(`public/js/screens/room.js joinedDoctors`): 방 화면에서 room.state 사이에 자리에 앉은 박사(본인·AI 제외, 관전석에서 자리로 옮긴 사람 포함)가 있으면
  `joinRoom` 한 번. 다른 방(코드가 바뀜)이나 판이 시작된 room.state는 세지 않는다. 입장 토스트는 넣지 않았다.
- 숨은 탭: 오디오는 탭이 숨으면 멈추는데(`audio.js _onVis`), 대기 중(`ui.queue`가 있는 동안) `audio.keepAwake(true)` — 숨은 탭에서도 컨텍스트를 유지하고
  BGM·음성 채널은 0, UI 효과음만 난다. 큐가 끝나면 원래대로. 숨은 탭에서 그룹이 생기면 탭 제목이 1초마다 「匹配成功」과 번갈아 깜빡이고, 탭으로 돌아오거나
  그룹이 끝나면 멈춘다(`flashTitle`). 브라우저가 첫 클릭 전에는 오디오를 못 켜므로 매칭 시작 버튼을 누른 페이지에서만 확실하다.
- 확인: 단위 `test/ui/match-sounds.test.js`. 실제 판 확인 2026-10-14(관리자, 로컬 여러 탭): 다른 탭에서 성사음·제목 깜빡임, 실패음·취소음, 방 입장음(기존 인원만 들음).

## 카운트다운 경고음 (관리자 결정 2026-10-14)
- 공식(EN 공식 클라 `AutoChessCountDownView.SetCountDownNum`): 남은 초가 바뀔 때 `남은 초 ≤ 경고 시간`이면 위급 상태(막대·숫자 주황)이고, 위급이 아니다가
  위급이 된 순간 **한 번** `ON_ACT1AUTOCHESS_COUNTDOWN`(act1autochess_g_ui_countdown, 0.62초)을 낸다(처음 그릴 때 이미 위급이어도 한 번). 준비 여부는 보지 않는다
  — 정비·전투 막대(`AutoChessBattleUICountdownPanel.OnTick`)와 입장 단계 막대(`AutoChessOuterTopMenu`) 모두 같은 함수.
  경고 시간: 입장 단계는 `autoChessData.enterStepList` `hintTime`(INFO_CHECK 5·BAND_CHECK 15·BATTLE_CHECK 0, `config.timers`), 그 밖은
  `constData.hintTime{Normal,Special,Fight,Dot}Phase` 모두 10.
- 우리: `gameLogic countdownWarnAt`(위 값) → HUD(`hud.js TopBar`)·입장 단계 머리(`matchChrome.js StepHeader`, 정보 확인·전략 선택)의 `Countdown`이
  그 값에서 주황으로 바뀌고 `onWarn`으로 `timer` 한 번(`components.js warnCue`; 일시 정지 시계는 상태 유지). 기물 단계·전투·联防·보스전 모두.
- 예전(원본): 정비에서 준비 안 한 사람과 자기 机变 차례일 때만, 남은 10초부터 **매초** `timer`(음량 0.6). 주황 기준도 모든 단계 10초였다(정보 확인 5·전략 15로 바뀜).
- 확인: 단위 `test/ui/match-sounds.test.js`. 실제 판 확인 2026-10-14(관리자, 로컬): 경고음이 한 번만 남.

## 채팅 알림음 (관리자 결정 2026-10-14)
- 공식에 없는 기능(`feat`). 협동 방 채팅(방 화면·판 진행 중)에서 **다른 박사**의 새 줄이 오면 알림음을 낸다. 채팅창이 열려 있든 접혀 있든 같다.
  내 줄, 입장·재동기화 때 받는 기록(`room.chatlog`), 이미 받은 seq는 울리지 않는다(`public/js/ui/chat.js notifiesChat`).
- 소리는 하나: 공식 이모티콘 효과음(`sfx.ui.emote` = `ui.ON_ACT1AUTOCHESS_EMOJIDIALOGUE`, 받는 이모티콘과 같은 파일). 따로 음원을 저장소에 넣지 않는다.
  이 소리는 전투 믹스가 아니라서 자기 채널(`chatGain`, 스냅숏 버스 밖에서 마스터로 바로)로 내고, 음소거·탭 숨김을 따른다.
  숨은 탭에서는 랜덤 매칭 대기(`keepAwake`) 중이어도 울리지 않는다.
- 관리자 결정 2026-10-14: 기본 켜짐, 숨은 탭에서는 울리지 않음, 이모티콘 효과음을 그대로 씀(판 중에는 받는 이모티콘과 소리로 구분되지 않음).
- 설정(`ui/settings.js` 「채팅 알림음」): 켜기/끄기(기본 켜짐), 켜져 있을 때만 「알림음 볼륨」(기본 50, 움직이면 미리 듣기), 「알림 간격」 1~5초(기본 2초,
  정수), 「맹약 선택 알림」(기본 꺼짐: `kind: 'faction'` 줄은 이 스위치가 켜져 있을 때만 울림). 저장은 다른 설정과 같이 `sp.pref.settings`.
- 겹침 막기(`audio.js chatNotification`): 한 번에 하나, 마지막 알림이 **시작한** 때부터 간격(그리고 적어도 소리 길이 + 0.5초) 안에 온 줄은 **버린다**(쌓아 두었다가
  늦게 울리지 않음). 처음 불러오기가 2초보다 오래 걸려도 버린다. 미리 듣기는 꺼져 있어도 울리고, 울리던 것을 끊으며, 간격은 세지 않는다.
- 확인: `test/ui/audio.test.js` 「chat notification」, `test/ui/gameLogic.test.js` 「sanitizeSettings」, `test/local-patch.test.js` 「chat: … notifiesChat」.

## 맹약 층 효과음 (upstream #482, 2026-10-15)
- upstream `221e6b8d`(0.2.5-dev, upstream #482)를 손으로 옮겼다. 맹약의 층이 오르면 `bondUp` — 공식 뱅크 `battle.ON_ACT1AUTOCHESS_ADD_BOND`
  (`act1autochess_b_ui_buffup`, `tools/assets/audio.mjs UI_SFX`). 그 전에는 정비 중 켜진 맹약 수가 늘 때만 났다.
- 언제: 回合开始·机变·休整期에 자기 맹약 층이 오름 → 서버가 그 플레이어에게만 `m.layer {playerId, bondId, add}`(`server/match/player/economy.js
  addLayers`, `shared/protocol.js` S2C) → `main.js`가 자기 것이고 게임 화면일 때 `audio.layerGain`. 전투 중에는 화면의 필드가 보내는 `layer` 튜플
  (`server/sim/battle/economy.js addLayers`) → `audio.js handleBattleEvents`. 한 번에 몇 층이 오르든, 꺼진 맹약이어도 한 번. 맹약이 새로 켜질 때의 소리는
  그대로이고 같은 채널을 쓴다 — 같은 갱신에서 층도 오르고 맹약도 켜지면(400 ms 안, `bondCueRecent`) 한 번만 난다.
- 재생: 공식 뱅크 값(zh_CN `audio_data.json`) `maxSoundAllowed` 1·`popOldest` true·피치 1.0·믹서 그룹 `Battle_UI_Important` → 매니페스트 `sfx.bank`의 그 파일 값
  `[1, 1, 1, 1]`로 `SfxLimiter` 채널 `ui:bondUp` 하나(위 「효과음 재생: 피치·동시 재생 상한」과 같은 규칙; 매니페스트에 값이 없어도 1·popOldest). 새 소리가
  재생 중이거나 아직 불러오는 소리를 바로 끊는다. 쿨다운 없음. 음량은 예전 맹약 켜짐 소리의 0.7 그대로(UI 효과음 — 믹서 그룹 게인은 안 씀).
- 안 나는 것: 재접속·재동기화(뷰에는 소리 신호가 없다), 전투 층의 결산 합산(`settle.js`가 층을 직접 더함 — 그 층은 전투 중에 이미 소리가 났다), 늦게 들어간 필드의 이벤트
  재생(`screens/game/early.js keepEarly`에 `layer` 없음)과 클라 전투 따라잡기 프레임(`battle/runner.js`도 상태 이벤트만), AI 자리.
- 끊는 때: 새 필드에 들어감(`setFieldUnits`), 게임 화면을 떠남, 음소거·효과음 0. 전투 국면이 끝나거나 정비 화면으로 돌아오면 전투에서 난 소리만 끊는다 —
  回合开始의 `m.layer`가 그 국면의 `m.public`보다 먼저 올 수 있어서 정비 쪽 소리는 남긴다(`installAudio`, `screens/game.js`).
- 옮긴 방식: upstream은 `_playBondCue`가 노드·토큰을 따로 들고 있었는데, 우리 오디오는 `8a279320`부터 공식 `SoundFXBank` 구조(`_play` + `SfxLimiter`)라 뱅크 채널
  하나로 옮겼다(`_play`의 `channel`, `SfxLimiter.cut`). upstream의 브라우저 e2e(`test/ui/bond-audio.e2e.test.js`)는 옮기지 않았다.
- 공식이 이 소리를 내는 순간(공식 클라에서 확인, 2026-12-28): `AutoChessEffectManager`가 중첩 증가 사건을 받아 이펙트를 만들 때 같이 낸다(fx.md 「특질 발동 이펙트」).
  한 번의 증가에 맹약이 몇 개 오르든 한 번이고, 전투 중에는 보고 있는 플레이어 자기 전투에서만 난다. 우리는 오른 맹약마다 `layer` 사건이 오지만 같은 틱에 오고
  채널이 하나(최대 1, popOldest)라 들리는 것은 한 번이다. 맹약 시즌의 보스전·연합 방어에는 증가 자체가 없다.
  [ASSUMED·서버] 정비에서 특질이 아닌 증가(전략·아이템·임기응변)에도 우리는 소리를 낸다: 공식은 서버 방송(`AutoChessBroadcastParser.BondEffect`)이 올 때 내는데,
  서버가 언제 보내는지는 클라에 없다. 규정에만 있는 증가(우르수스 맹약의 처치, 장비 다기능 보충제)도 소리를 낸다: 공식 화면에서 같은 이펙트가 뜬다(관리자 확인 2026-12-30, fx.md 「특질 발동 이펙트」).
- 확인: `test/ui/bond-audio.test.js`(채널·끊기·디코딩 경합·되채움 없음·한 갱신 한 번), `test/match/bond-audio.test.js`(실제 `Match`로 `m.layer`: 단계별·상한·AI 없음).
  [실제 판 이상 없음 2026-10-28] 回合开始·机变·정비 구매(예: 마터호른 두 장 — 쉐라그·고수 층)·전투 중 층 얻음에 소리, 재접속 때 안 남.

### 연쇄 공격 소리 (2026-10-16, 관리자 요청 「레이즈 효과음이 기억과 달라」)

- 공식 클라(`audio_data.json`): 연쇄 투사체는 맞힌 대상마다 `Projectile.OnHitTarget`이
  `ON_PROJECTILE_HIT.<투사체 키>`를 그 대상 자리에서, `ON_PROJECTILE_REACH`는 첫 대상 도착 때 한 번, 대상이 2명 이상이면
  `ChainLightningHitBehaviour.PlayChainAudio`(→ `Projectile.PlayBehaviourAudio`)가 마지막 대상 자리에서
  `ON_PROJECTILE_BEHAVIOUR_TRIGGER.<키>`를 한 번 낸다(`_overrideAudioSignal`이 없으면 키 = 투사체 이름).
  - 레이즈: 타격 `ON_PROJECTILE_REACH.projectile_leizi` `p_imp_elecmag_n`(S2 `_s2` → `_s`) 한 번 + 연쇄음 `p_imp_elecmag_n_combine`(S2
    `_s_combine`, 뱅크 동시 1, 지연 0.1 s). S2 모드는 `_addIndexToSignalId`라 공격 신호가 `char_306_leizi.attack.1` — 뱅크 없음, 시전음 없음.
  - 패신저: 타격 `ON_PROJECTILE_HIT.projectile_chr_pasngr` `p_imp_thunder_n`(S2 `_s`)이 대상마다(뱅크 동시 2, 오래된 것부터 끊음), 연쇄음 뱅크 없음.
- 예전: 연쇄음이 매니페스트에 없었고(파일도 안 받음), 튕긴 대상의 피해가 「같은 순간의 스플래시」로 처리돼 레이즈의 도착음이 대상마다 났다.
- 고친 것: `tools/assets/skill-mode-sfx.mjs soundSet` — 모드 투사체의 `ON_PROJECTILE_BEHAVIOUR_TRIGGER` 뱅크를 단서 `at: 'c'`로, REACH 단서에
  `r: 1`(한 발에 한 번). `public/js/audio.js` — 튕김 'atk'('chain')이 친 대상을 기억하고(`chainStruck`), 그 대상의 'dmg'에서는 `r` 단서를 빼고
  타격음을 내며 연쇄음 `'c'`를 그 순간 시전자당 한 번. 매니페스트 재생성(`fetch-assets --add-only`): 레이즈만 `'c'` 단서, 19명은 REACH 단서에 `r`만.
- 확인: `test/local-patch-attack-signals.test.js` 「a chain shot's sounds」(옛 코드에서 실패 확인). [브라우저 미확인: 실제 판에서 레이즈 연쇄음·패신저 대상별 타격음]

## 시즌별 BGM (2026-11-11, 관리자 결정 2026-11-08 「시즌을 고르면 그 시즌 BGM」)

- 다른 시즌의 곡은 매니페스트 `audio.seasonBgm[<시즌>]`(`tools/assets/plan.mjs SEASON_BGM`)에 그 시즌이 기본 시즌과 다른 자리만 둔다: 로비 `lobby`, 전투 곡 `combatAlts`(기본과 같은 순서 — [0] 8라운드부터, [1] 1–7라운드), 보스 `bossBgm`. `public/js/audio.js resolveBgm`이 화면의 시즌(방의 시즌, 방 밖에서는 타이틀에서 고른 시즌 — `ui/season.js activeSeason`)의 곡을 먼저, 없는 자리는 기본 시즌 것을 튼다. 시즌만 바뀌어도(타이틀에서 고르기) 곡이 바뀐다(`installAudio`).
- 규정(`act3autochess`)의 곡은 CN 레벨 파일의 `bgmEvent`와 활동의 로비 뱅크에서(zh_CN `audio_data.json` `bgmBanks`, 2026-11-11 확인): 로비 `sys.ON_ACTIVITY_LOADED.act3autochess`(`m_sys_act3autochess`, intro 없음), 1–7라운드(레벨 `act3autochess_01`–`07`) `chernobog`(`m_bat_chernobog`), 8라운드부터(`h01`–`h06`) `act3mainss_bat2`(`m_bat2_act16main`), 새 보스 가상적: 기계·고치·지느러미와 쥐서우(`h07_08`–`11`, `boss_11`–`13`·`17`) `act3autochess_boss`(`m_boss1_act3autochess`), 그 숨은 핵심(`h08_04`–`06`, `boss_14`–`16`) `act3autochess_hideBoss`(`m_boss2_act3autochess`). 다른 보스·정비(`act1autochess_shop`)·연합 방어(`corrosion`)는 지난 시즌과 같은 레벨 곡이라 기본 시즌 것 그대로.
- 캐시된 `audio_data.json`이 규정 이전 판이면 새 뱅크 셋이 없다 — `SEASON_BGM_BANKS`(CN 표의 loop 자산 그대로)로 채운다. 파일은 다른 BGM처럼 웹 자료(AA2 `voice` 갈래)에서 받는다(`fetch-assets`, 클라 추출 아님).
- 확인: `test/ui/audio.test.js`(규정의 로비·전투 두 곡·새 보스 일곱·기본으로 돌아가는 자리·기본 시즌은 그대로·타이틀에서 시즌만 바꿔도 곡이 바뀜). `audio.js`를 되돌리면 둘 실패. [화면 미확인: 타이틀·규정 방·보스전에서 실제로 들어 보지 않음]

## 규정 새 적 소리 (2026-11-11, zh_CN `audio_data.json` + CN 적 프리팹)

- **소리 색인을 규정 판으로**: 캐시된 `audio_data.json`(2026-11-08 받음)이 규정 이전 판이라 규정 새 적의 뱅크가 하나도 없어, 그 적들은 공격·타격·사망 소리가 매니페스트에 없었다. zh_CN 표를 다시 받아(2026-11-11) 비교하니 BGM 뱅크 3·효과음 뱅크 130이 더해졌을 뿐 바뀌거나 빠진 뱅크는 0 — 그대로 바꿔 쓰고 매니페스트를 다시 만들었다(`fetch-assets --add-only`). 더해진 것: 규정 적 17종(설산 거인 「不眠雪山」, 라이타니엔 소환물 둘, 가상적: 기계·그 부품·숨은 핵심, 고치·숨은 핵심, 정체의 고치, 지느러미·숨은 핵심 등 `enemy_9024`–`9040`)의 `sfx.units`와 숨김 기물 레이지 아이언하이드(`char_618_acrbot`)의 소리, 그 파일들의 `sfx.bank` 값. 지난 시즌 항목은 하나도 안 바뀜(매니페스트 비교).
- **모드·능력 소리의 프리팹 사실**: 공격 소리 신호 표 `tools/assets/local-char-audio.json`에 규정 적 17종이 없어 모드별(`em`)·능력별(`sk`) 소리가 비어 있었다 — `char_audio.py --client <CN> --id …`로 그 17종만 더함(기존 줄은 그대로).
- **걷는 아군**(라이타니엔 소환물·쉐라그 설산 거인, 유닛 정보 `walks` — fx.md 「규정 맹약 소환물의 그림·이펙트」)은 그 적처럼 소리를 낸다: 렌더가 알리는 프리팹 모드(`enemyMode` — 거인의 `SnowyMountain` 공격 소리), `skill` 이벤트의 능력 이름(`Skills/Attract` → `ON_ABILITY_START.enemy_9024_acsgnt.Attract`), `enemySkill` 뒤 그 능력의 타격음(`PowerAttack`), 형태를 바꾸는 시전의 시작(fx `phase` `form` → `Switch2Snowy`·`Switch2Giant`, `audio.js WALKER_SWITCH`). 같은 기록이라도 `walks`가 없는 소환물(염의 가호)은 지금 그대로. 등장·사망 소리는 적 단위의 것(2026-11-12, 공식 클라에서 확인 — 소환 노드 `Nodes.SummonEnemyWithRuntimeRoute`는 EN 클라에도 있다): `Enemy.PlayAudioSignal`은 편과 상관없이 등장·사망 뱅크를 분류 `enemy`로 찾고(프리팹에 `_startEffect`·`_deadEffect`가 있을 때만 자기 id), 세 프리팹(CN `enm_pfb_36`)엔 둘 다 없다 → 등장은 `ON_UNIT_BORN.enemy` 뱅크가 없어 무음, 사망은 `ON_UNIT_DEAD.enemy`(`b_enemy_dead_n`). 게임 모드 훅(`HookPlayAudioSignal`)을 덮는 것은 다른 모드(`Act6FunGameMode`)뿐. 우리: `audio.js unitSoundClass`가 `walks`면 `enemy`(배치음 없음·적 사망음). 이전: 소환물 배치음·소환물 쓰러짐.
- **지느러미(숨은 핵심) 뇌우**: 재능 버프 `aceel[thurder-trigger]`의 `audioSignal` `Aceel_ThurderEnv` → `battle.ON_BUFF_START.Aceel_ThurderEnv`(`a_bat_lthndrstm`, 한 번에 하나·popOldest, `Battle_UI_Important`). 버프는 그 적이 나올 때 붙어 사라질 때까지 남으므로(fx.md 「규정 보스 고치·지느러미의 이펙트」 뇌우 화면), 숨은 핵심 지느러미(`enemy_9037_aceel_2`)의 `spawn`마다 한 번(`audio.js` `aceel:thunder`). 보통 지느러미에는 이 재능이 없다.
- **고치(숨은 핵심) 비참한 비의 끝**: 칸 리스너 `Left`·`Right`의 `_effectSettings` `endAudioSignal` `acid_rain` → `battle.ON_CUSTOM_TRIGGER.acid_rain`(`e_atk_bvspdrspt_h_u`, 한 번에 하나·popOldest 아님). 칸 장판이 끝날 때 나는 소리라 비 하나에 한 번: 시뮬 `zone` `acspiderRain`의 `dur` 뒤, 고치가 죽거나 같은 필드에 새 비가 오면 그때 바로(렌더가 장판을 끝내는 때와 같음 — `audio.js _acidRain`·`_acidRainCut`). 비를 거는 순간의 소리는 능력 뱅크 `ON_ABILITY_START.enemy_9035_acspider_2.AcidRain`으로 다른 적 능력처럼. [추정·엔진: 늦춤을 게임 초로 잼 — 클레멘티아 S3 낙하음과 같음]
- 확인: `test/audio-enemy-buff-sounds.test.js` 「규정 隐秘核心 sounds」(뱅크·숨은 핵심만 뇌우·비 끝: 때가 되면·새 비·고치 죽음·이미 끝난 비는 한 번만·걷는 거인의 모드·형태 전환·유인·강타). `audio.js`를 되돌리면 셋 실패. [화면 미확인: 실제 판에서 들어 보지 않음]

### 규정 새 적 소리 — 둘째 (2026-11-12, EN·CN 적 프리팹 + 버프 템플릿)

- **소리 사실이 빠진 적 76종**: 규정에서 새로 나오는 지난 시즌 적(정예·재생 무리의 호위, 적 효과가 부르는 적 등 — 잔당 악단 드러머 `enemy_1376_ltndru`, 용맹한 팔라둘리스 `enemy_10163_mnctur_2`, 영혼의 유해 `enemy_1431_lrmzrd`, 살카즈 후예 무리 등)과 기본 시즌 적 몇(「사미의 의지」 `enemy_2054_smdeer` 등)이 `local-char-audio.json`에 없어, 능력 뱅크가 표에 있어도 매니페스트의 `cues`·`em`·`sk`가 비어 있었다. `char_audio.py --id …`로 그 76종만 더함(EN 74, EN에 없는 둘 `enemy_10229_agactr_2`·`enemy_2135_shkrbt`은 CN). 매니페스트는 더해지기만 함(바뀌거나 빠진 항목 0, 파일 28개 새로 받음).
  - 드러머 `aoeAttack`의 폭발 소리: 능력 ON 뱅크 `ON_ABILITY_ON.enemy_1376_ltndru.aoeAttack`(`e_atk_drmsndwv`)이 위 「적 소리」의 스킬 규칙대로 시전 때 난다. `enemy_ltndru[AOE]`를 거는 `BuffToOwner`의 신호 `enemy_ltndru_AOE`는 zh_CN 소리 표에 뱅크가 없어 공식도 안 남. 악단 셋의 장식 버프(`enthu_fx_deco_only`·`depressed_fx_deco_only`)도 소리 없음.
  - 팔라둘리스 `Skills/rush` 시전: `sk.rush` START(`e_atk_lghtnhrshk`).
- **살카즈 후예의 재생 소환**: 쓰러질 때(sim `die` 이유 `killed`) 한 번 — 소환물이 `delay` 초 뒤 나올 때가 아니다. 전사·기술자·체인 캐스터·원한자(`enemy_1222`·`1223`·`1225`·`1226`, `_2` 포함)는 `enemy_vampires[bloodsucker_summon]`(ON_OWNER_KILLED, 추락(FALLDOWN)이 아닐 때 `audioSignal` `bloodsucker_summon[audio]`를 단 버프), 폭격자·처벌자(`enemy_1361`·`1362`)는 `enemy_dthrow_summon[dzoms]`(`PlayAudio` `enemy_summon_dzoms`) — 둘 다 `e_skill_reborn`. `audio.js knockOutSound`.
- **영혼의 유해·영혼의 잔해가 소용돌이를 잡을 때**: `…[captureSoul]`이 영혼 3개 미만일 때 거는 `soulBuff`의 `audioSignal` `enemy_lrmzrd_capture_soul`·`enemy_lrwzrd_capture_soul`(`e_atk_rhtakeoff`) — sim fx `capture`마다.
- **팔라둘리스의 돌진**: 출발 = `Skills/rush`의 `ActionToOwner`(모드 Run 전환 + `PlayAudio` `enemy_mnctur_run`, `e_atk_lghtnhrsrn`) — sim fx `phase` `form: 'Run'`. 충돌 = `enemy_mnctur_collide_char`의 `PlayAudio` `enemy_mnctur_rush_hit`(`e_imp_berxplvbrl`) — sim은 충돌 피해 바로 뒤 같은 틱에 `enemySkill` `rushEndNormal`을 내므로, 그 사건과 같은 묶음에 그 적이 준 `dmg`(6번째 칸)가 있으면 충돌(Run 모드엔 공격이 없어 그 피해는 충돌뿐), 없으면 아무도 못 만나고 끝난 것(`audio.js mncturHitSound`). 벽에 박는 `enemy_mnctur_stun`은 이 모드에 장치가 없어 안 남.
- **와일드 트리케라비스트 충돌**: `enemy_mhboar_crash`가 거는 `mhboar_crash[audio]`는 소리 표에 뱅크가 없다 — 공식도 안 남. 본가드 리더 `bmbcar_unmovable`은 장치가 없어 안 남.
- **가상적: 경안(假想敌：镜眼, 공식 한국어 이름 없음 — 묶음에서 쓰는 이름; `enemy_9039_acrefm`)의 공속 감소**: `acrefm[refracting]`이 마법 피해를 준 쪽에 거는 `acrefm[atk-spd-down]`의 `audioSignal` `enemy_9039_acrefm.refracting` → `ON_BUFF_SHOW_EFFECT` 뱅크(`e_imp_slwdnbf`) — sim 상태 `ab:acrefmSlow`가 처음 붙을 때(`statusSoundKey`). 붙어 있는 동안 다시 맞으면 EXTEND(시간만 늘어남)라 새 시작이 아니어서 소리 없음 — sim의 `status` 켜짐도 처음 한 번뿐.
- 확인: `test/audio-season-enemy-sounds.test.js`(뱅크와 매니페스트·순수 함수·관리자: 하나씩 몇 번 나는지와 안 나야 할 것, 실제 전투로 팔라둘리스의 돌진 셋이 한 번씩·후예 전사의 소환음 한 번). `audio.js`를 되돌리면 다섯, 매니페스트를 되돌리면 다섯 실패. [화면 미확인: 실제 판에서 들어 보지 않음]

### 규정 새 적 소리 — 셋째 (2026-11-12, EN·CN 적 프리팹 + 버프 템플릿)

- **수배 카드 적**(sim.md 「규정 적·보스」 수배 카드가 부르는 본편 적): 공격·스킬 소리 사실(`local-char-audio.json`)은 이미 있었고, 일반 공격(요리사·사냥꾼·배식기·수리 보조·식인꽃의 무는 휘두름)은 보통 적처럼 난다. 탄산음료는 공격하지 않는다(비행이라 저지되지 않음). 사건에 따로 잇는 것:
  - **스카이베일 토스트기**(`enemy_10147_nsbomb`): 폭탄을 떨어뜨릴 때(sim `telegraph` kind `nsbomb`) `Talents/Passive` 능력의 ON — 신호 `T.Passive`(`ON_ABILITY_ON.enemy_10147_nsbomb.T.Passive`, `e_atk_brdmbfr`), 떨어질 때(`explode` kind `nsbomb`) 투사체 REACH(`ON_PROJECTILE_REACH.projectile_enemy_nsbomb`, `e_imp_brdmbfr`) — 대상이 없어도 난다.
  - **포트브레이커**(`enemy_10123_uareap`) `Skills/SkyProjectile`: 묶음의 자식 1 START(`SkyProjectile.1`, `e_atk_mchmsl`)는 시전 때(`enemySkill`), 자식 2(`MultiRangedAttack`)의 ON(`SkyProjectile.2`, `e_atk_mchmslfr`)은 미사일마다(sim `atk` `uareapMissile`), 착탄은 그 미사일 투사체의 HIT(`e_imp_mortar_n`, 위 「적 소리」의 스킬 피해 길). 이전: 미사일마다 일반 공격의 휘두름·발사음이 났고 시전 때 ON이 한 번 더 났다. `audio.js ENEMY_SHOT_SKILLS`.
  - **바람을 듣는 사냥꾼**(聆风猎手, 공식 한국어 이름 없음 — `enemy_2135_shkrbt`) 순간 이동(sim `teleport` kind `shkrbt`): `Skills/Blink` START(`e_atk_rnspflsh`)와 끝 `ON_CUSTOM_TRIGGER.shkrbt_blink_end`(`e_imp_rnspflsh`). [추정·CN: 끝 소리의 시점 — 그 신호를 내는 노드가 버프 템플릿·프리팹·이펙트에 없고, EN 클라의 `Enemy.States.BlinkState`(0.25초 사라짐 + 0.25초 나타남)·`Nodes.BlinkNode`도 소리를 내지 않아 CN 코드 쪽으로 보임. sim의 이동은 한 순간이라 둘을 함께 낸다]
  - **폭주 식인꽃**(`enemy_10003_trwlpl_2`): 다 소화했을 때(소화 버프 `enemy_trwlpl_s` ON_BUFF_FINISH, 살아 있으면 `PlayAudio enemy_trwlpl_eat_complete` → `e_atk_flwrdgstn`) — sim `phase` `eat` 뒤 형태 없는 `phase`. 소화하다 쓰러질 때(같은 버프 ON_BEFORE_TRY_SET_HP_ZERO, 모드 0이 아니면 `PlayAudio enemy_trwlpl_eat_failed` → `e_atk_flwrthrwp`, 토하는 소리) — 그 동안의 `die` `killed`. 소화 중이 아닐 때 쓰러지면 없음. `audio.js _seasonState`.
- **증식 갑각**(`trap_156_dsshell`, 소핵의 퇴적자가 쓰러진 칸의 장치): 생길 때(sim `spawn`) 자기 `ON_UNIT_BORN.trap_156_dsshell`(`e_atk_hrdsllnd`), 부서지거나 복핵의 해류사자에게 먹힐 때(`die` `killed`) `ON_UNIT_DEAD.trap_156_dsshell`(`e_imp_hrdsllnd`) — 소환물 쓰러짐 소리 대신. 사망류 이유가 아니면(판 끝 정리 등) 없음(`Entity.IfReasonIsDeath`). 이전: 생길 때 무음, 없어질 때 소환물 쓰러짐(`b_char_tokendead`).
- **염괴포**(盐坨子炮 `trap_196_cnnon`, 규정 스테이지 장치 — sim.md 대포 줄): 적을 태울 때(sim `cannon` `carry` 1) 운반 능력 `DurbusAbility`의 `_buffsWhenCarryPassenger` `cnnon_carry_enemy`가 대포에 걸리며 그 `audioSignal` → `ON_BUFF_START.cnnon_carry_enemy_audio`(`e_atk_longmecha`). 발사·착탄은 무음: 이 모드의 발사는 재능 `EnemyCannon00D`, 포탄은 `projectile_trap_cnnon_small_death`인데(EN 토큰 프리팹·투사체 — 둘 다 신호 이름을 따로 두지 않음) zh_CN 소리 표의 대포 뱅크는 본편 보스 갈래의 `T.EnemyCannon00`·`T.EnemyCannon10`·`projectile_trap_cnnon_small`·`_large`뿐이다. 내려놓기(`carry` 0)도 소리 없음.
- 확인: `test/audio-season-sounds-third.test.js`(뱅크와 매니페스트·순수 함수·관리자: 하나씩 몇 번 나는지와 안 나야 할 것, 실제 전투로 토스트기 폭탄 셋의 떨어짐·착탄, 퇴적자가 쓰러져 생긴 갑각의 두 소리; 염괴포는 사건 모양으로). `audio.js`의 연결을 되돌리면 여섯, 매니페스트를 되돌리면 다섯 실패. [화면 미확인: 실제 판에서 들어 보지 않음]

## 원소 폭발 소리 (2026-11-12, 버프 표·템플릿)

- 원소 폭발이 시작될 때(sim fx `burst` { id, element }) 그 원소의 소리. 적: 폭발 버프 자체의 `audioSignal`(EN 버프 표 `ep_break_fire_enemy`·`ep_break_water_enemy`·`ep_break_sanity_enemy`, CN 표 `ep_break_anger_enemy`), 쇠약은 `ep_break_dark_enemy` 템플릿이 신호를 단 버프를 만듦. 오퍼레이터: 템플릿 `ep_break_fire_char`·`water_char`·`sanity_char`·`dark_char`가 `ON_BUFF_START`에 신호를 단 버프를 만듦, `ep_break_anger_char`는 없음(오퍼레이터 광조는 소리 없음 — 엔진에 아직 오퍼레이터 광조도 없음).
- 뱅크(`ON_BUFF_START.<신호>`): 소각 `ep_break_fire_audio`(`b_char_fireharm`) + `ON_BUFF_SHOW_EFFECT.ep_break_fire_audio`(`e_imp_dmfttrb_d` — `SHOW_EFFECT`도 `Entity.OnBuffStart` → `AddBuffEffect`가 버프 시작에 냄, 공식 클라에서 확인), 침식 `ep_break_water_audio`, 신경 `ep_break_sanity_audio`, 쇠약 `ep_break_dark_audio`, 광조 `ep_break_anger_audio`(`Battle_Skill_Important`). sim 원소 이름 → 공식: burn = FIRE, erosion = WATER, neural = SANITY, apoptosis = DARK, rampage = ANGER(`audio.js elementBurstSounds`).
- 이 전에는 원소 폭발에 소리가 하나도 없었다(기본 시즌도). 확인: 같은 시험 파일 「element bursts」·관리자(소각 둘, 오퍼레이터 광조 없음).

## 유키 마코토 페르소나 소리 (2026-11-13, CN 클라 프리팹·이펙트·버프 템플릿)

선발 유키 마코토(`char_4217_makoto`, 인형사)의 뱅크 21개(zh_CN `audio_data.json`, 새 파일 19개). 어느 노드가 내는지는 연결 작업표
(`link_sheet.py --client <CN>`)와 CN 이펙트 번들 `effects/makoto.ab`에서 찾았다. 키트 순간은 diy.md 「유키 마코토」.

- **페르소나 공격**: <대역>은 고른 스킬의 페르소나 모드에서 싸운다(`shared/skill-modes.js FORM_HELD_MODES`, 렌더와 같은 표 — fx.md
  「유키 마코토 페르소나」). 그를 바꾼 스킬은 곧바로 끝나므로 「도는 스킬의 모드」 길(`modes[i]`)로는 잡히지 않는다. 그래서 form이 붙잡는 모드의
  공격 신호를 따로 싣고(`sfx.units[id].hm[스킬 번호][form]`, `tools/assets/skill-mode-sfx.mjs heldModeSets`), form이 있는 동안의 공격은
  그것을 낸다(`audio.js _swingOf`; form은 sim fx `substitute`·`persona`·`swap`·`dollEnd`와 UnitInfo `form`으로 따라감).
  - S1 오르페우스(`Stand_S1`, 조건 그룹): 치료 휘두름 = `attack.1.1` START(sim 휘두름 신호 `HealAlly_Lt50Per`), 마법 공격 = `attack.1.2` ON +
    `projectile_chr_makoto_s1` HIT.
  - S2 타나토스(`Stand_S2`): `attack.2` START·HIT.
  - S3 타나토스(`Stand_S3_1`): `attack.3` ON(파일 셋, 가중치 40·30·30), 맞을 때 소리는 없고 아래 약점 타격음.
  - S3 오르페우스(`Stand_S3_2`): 공격이 없어 무음.
  - 그동안은 페르소나의 공격마다 <본체>의 기본 공격음(`p_atk_pskptldr_n`·`p_imp_pskptldr_n`)이 났다.
- **교체**: <대역>으로 들어갈 때 `makoto[switch2stand_s<n>]` SwitchEnd의 `AudioOnEventBehaviour`(`_triggerEvent` 2 = ON_CAST_START)가 총성
  `makoto_skill_0<n>_*_gun`을 낸다. SwitchOut 1초 뒤이므로 sim `substitute` 1초 뒤. S3 치명상의 오르페우스 교체는 `switch2stand_s3_2`의 것으로
  ChangeBegin 0.5초 뒤(`persona` 0.5초 뒤). 범위 등장 `makoto_skill_02_range_appear`·`_03_1_`·`_03_2_`는 그 모드 부착 이펙트
  `*_range_0n_start` 프리팹의 소리 부품이 낸다. 모드가 바뀌는 순간(SwitchEnd 0.99초째 — 들어갈 때 1.99초, S3 교체 1.49초, fxmap.js
  `DOLL_SWITCH_FX`)이다. S1에는 범위 소리가 없다.
- **총공격**(재능 2 S.E.E.S. 리더): 돌아오는 교체는 언제나 `makoto[switch2normal_allout]`(모든 선발 폼에 재능 2가 있음). 그 AlloutAttack의
  `AudioOnEventBehaviour` `makoto_allout_start`가 `swap` 때 나고, 같은 순간 그려지는 `makoto_talent_finish_01`의 소리 부품이
  `makoto_allout_flash`(바로)와 `makoto_allout_damage`(0.45초 뒤)를 낸다. <대역>으로 쓰러지면(`dollEnd`) 없다.
- **치료·처형·약점**: S1 치료가 내려앉으면 아군에 그려지는 `makoto_skill_01_heal_01`의 소리 부품이 0.5초 뒤 `makoto_skill_01_heal_hit`.
  S2 처형 = `makoto_skill_02_hit_01_finish`의 소리 부품(바로, 그 'dmg'의 `k`). S3 타나토스 타격마다
  `makoto_s3_1_standin` ON_CALCULATE_DAMAGE `CheckDamageType` → PlayAudio: 물리 `makoto_skill_03_1_physical`, 마법 `_magical`('dmg' 순간
  `makoto_s3_1_standin[phys|arts]`). S3 오르페우스 치료 = `makoto_s3_2_be_healed`(0.5초) ON_BUFF_FINISH PlayAudio `makoto_skill_03_heal_hit`(키트
  `kitHit` `makoto:heal` 0.5초 뒤).
- 이펙트 소리 부품 = `Effects.OnPlayAudioPlayer`(공식 클라에서 확인): 이펙트가 재생될 때 `_delayToEmit`초 뒤(0이면 바로) 그 자리에서
  `ON_CUSTOM_TRIGGER.<_audioSignal>`. 이펙트가 먼저 끝나면 취소된다(`OnFinish`가 대기를 멈춤). 여기 이펙트는 4~10초라 지연 전에 끝나는 일이 없다.
  <대역>이 쓰러지거나 form이 다시 바뀌면 아직 기다리는 소리를 지운다. sim이 S3 치료를 돌아갈 때 버리는 것과 같다.
- 뱅크 없는 신호: `makoto_skill_03_heal_effect`(S3 치료 이펙트, 0.4초), `makoto_skill_03_1_cast_start`·`_03_2_cast_start`(교체 그룹) — 무음.
- 키: `tools/assets/kit-sfx.mjs` `makoto:*` 15개, 모드 신호 6개는 `hm`. 확인: `test/audio-makoto-sounds.test.js`(옛 연결로 7 중 5, 옛 매니페스트로 6 실패),
  `audio-bank-coverage-list.js`의 todo 21줄을 지움. [화면 미확인: 아레나 2배속]

## 규정 아바타 말풍선 소리 (2026-11-27, 관리자 요청 — 공식 영상에서 상점 레벨·정예화 말풍선마다 소리)

- 공식(CN 클라): 보스 타격 말풍선의 이모티콘 프리팹 `autochess_system_emoji_damage_1|2|3`(`[uc]autochessbattle.ab`·`[uc]autochesstemplateshop.ab`)이 `_audioSignal` 필드로 `ON_AUTOCHESS_POPDAMAGE_20`·`_40`·`_80`을 단다(단계 1·2·3 — 화면의 숫자 20 / 50 / 80 %와 이름이 다르지만 단계 순서대로). 다른 말풍선 넷(완벽 작전·정예·상점 레벨·탈락)의 프리팹·이모티콘·클립에는 소리 필드도 `EventPlayUI` 이벤트도 없다 — 코드가 내는 소리다. CN 메타데이터의 `AudioSignals` 상수로 이 모드의 말풍선 뱅크는 `ON_AUTOCHESS_POPNOREDUCE`·`_POPUPGRADE`·`_POPGOFIRST` 셋뿐(zh_CN `audio_data.json`: `ui.` 뱅크, `PersistSE/autochess/autochess_b_ui_pop*`, 한 번에 3·popOldest, 보스 타격 셋은 2).
- 우리(`public/js/ui/statusBubbles.js bubbleCue`·`cueBubble`): 완벽 작전 → `popNoReduce`(전투 결과 `BATTLEOVER_NOREDUCE`와 같은 「누수 없음」), 상점 레벨 → `popUpgrade`(`SHOP_UPGRADE`와 같은 이름), 탈락 → `popGoFirst`(공식 클라에서 확인: 지난 시즌의 `GOFIRST`는 자기 탈락 창 `AutoChessBattleUISelfDeadDialog.OnRender`가 낸다), 보스 타격 → 단계의 `popDamage20|40|80`, 정예 → `popUpgrade`. 말풍선이 처음 그려질 때(시작에서 0.5초 안) 한 번 — 재접속·늦게 본 화면의 지난 말풍선, 같은 말풍선을 다시 그리는 것은 무음. 차례를 기다린 말풍선은 제 차례에(목록이 0.25초마다 다시 그림). 뱅크의 동시 상한·popOldest는 채널 `ui:<키>`로(`audio.sfx`의 `channel` → `_play`가 매니페스트 `sfx.bank` 값을 씀). 음량은 다른 UI 효과음의 기본 0.9.
- 넷의 짝은 이름으로 맞춘 뒤(그 소리를 내는 CN 코드 본문은 읽을 수 없다) 관리자가 공식 영상과 들어서 비교해 같음을 확인했다(2026-11-27). 정예 말풍선은 이름이 맞는 뱅크가 없어 `POPUPGRADE`를 상점 레벨과 같이 쓴다 — 영상의 정예화 소리도 그것이다.
- 파일은 다른 UI 효과음처럼 웹 자료에서 받는다(`tools/assets/audio.mjs UI_SFX`, `fetch-assets`).
- 확인: `test/ui/status-bubbles.test.js` 「each bubble pops with its official cue」(종류·단계마다 뱅크, 매니페스트에 파일과 상한)·「a bubble pops once」(한 번·늦으면 무음·차례). 단계 짝을 바꾸면 둘 실패.

## 시즌별 UI 소리 (2026-11-28)

- 공식(zh_CN `audio_data.json`, CN 클라 `AudioSignals`): 규정은 이 모드의 UI 소리를 `ui.ON_AUTOCHESS_*`(파일 `PersistSE/autochess/autochess_*`)로 낸다. CN 메타데이터에는 `ON_ACT1AUTOCHESS_`가 하나도 없다. 지난 시즌 `ON_ACT1AUTOCHESS_*`와 짝이 맞는 43쌍은 파일이 바이트까지 같고 재생 값도 같다. 다른 점은 넷이다.
  - 방어 시작 `DEFENCE_START`는 다시 인코딩된 같은 소리라서 지난 시즌 파일을 그대로 쓴다(관리자 결정 2026-11-28).
  - 내 차례 `YOURTURN`은 규정에서 한 번에 하나만 나고 새 소리가 앞 소리를 끊는다(popOldest). 지연은 0.2초다.
  - MAGIC 놓기 둘(`MAGIC_PLACE_HAND`·`_BATTLE`)은 규정에 MAGIC 아이템이 없어서 날 일이 없다(「배치 효과음」).
  - 준비 완료 `PLAYER_READY`는 파일이 바이트까지 같지만 상한이 다르다(지난 시즌 한 번에 하나·popOldest, 규정 상한 없음). UI 소리가 뱅크 상한을 지키므로(아래 「동시 상한」) 규정은 시즌 표에서 제 뱅크 `ui.ON_AUTOCHESS_PLAYER_READY`를 낸다. 상한은 파일 단위 표(`sfx.bank[url]`)에 실리므로, 바이트가 같은 파일을 제 경로로 한 벌 더 받는다.
- 우리: 생성 도구 `tools/assets/audio.mjs SEASON_UI_SFX`가 매니페스트에 `audio.sfx.seasonUi[<시즌>]`을 만들고, `audio.sfx(name)`이 그 시즌의 키를 먼저 읽는다(`resolveBgm`처럼 시즌 자리만 덮음). 시즌은 `o.season`, 없으면 화면의 시즌(`audio.season`)이다. 시즌 표에만 있는 키는 다른 시즌에서 나지 않는다. `sfx`는 소리가 있었는지를 돌려주므로 「규정 키, 없으면 기본 키」로 쓴다(`gameActions` 성공음 목록, `bandDraft` `pickCue`). 짝이 같은 나머지 키는 기본 표(`UI_SFX`)를 그대로 쓴다. 파일도 재생 값도 같으니 한 벌 더 받을 까닭이 없다.
- 동시 상한(2026-11-28): `audio.sfx`는 소리 파일의 뱅크 값(`sfx.bank[url]`, 위 「효과음 재생: 피치·동시 재생 상한」)에 상한이 있으면(`maxSoundAllowed` > 0) 채널 `ui:<키>`로 그 상한·popOldest를 지킨다. 기본 표에서는 준비 완료 `PLAYER_READY`·상점 잠금 `SHOP_LOCK`·좋은 평가 `GOODEVALUATION`·방 입장 `PLAYER_JOINROOM`이 한 번에 하나(popOldest), MAGIC 전장 놓기 `artPlace`가 둘이다(zh_CN `audio_data.json`). 상한 없는 소리와 표에 값이 없는 파일은 공용 UI 목소리 12개를 나눠 쓴다. 값이 없는 파일을 `_play`의 기본값(2, popOldest)으로 막지 않기 위해서다. 경로로 받은 소리(`click` 등)의 값은 그 파일을 내는 첫 뱅크의 것이고, 지금은 모두 상한 0이다. 맹약 층 소리 `bondUp`은 따로 처리한다(「맹약 층 효과음」).
- 규정에만 있는 소리와 그 자리. 「영상」은 관리자가 공식 영상·게임에서 본 것이다.
  - `ADMISSION`: 매칭이 되고 모두 수락해 매칭된 플레이어들을 보여 주는 화면(「准备就绪！」)에서 난다(영상). 그 앞 「搜寻成功！」에서는 `MATCH_SUCCEED`가 난다. 우리는 그룹이 방에 앉는 순간(대기열을 끝내는 `room.state`)에 그룹의 시즌으로 낸다(`ui/matchQueue.js seatedCue`).
  - `STANDBYCHECK`: 전략 고르기 확정과 선발 확정 뒤(영상) — `g.band` 성공(지난 시즌은 `confirm` 그대로), `g.diyReady`(취소는 무음).
  - `STRATEGYDETAIL`: 전략 목록에서 다른 전략을 고를 때. CN 클립 `band_choose_main_stretch_switch`의 `EventPlayUI`가 낸다. 클립이 도는 순간은 [추정·CN: 상세가 바뀌는 때로 봄]. 지난 시즌은 `tab` 그대로다.
  - `ACTIVATION`: 액티브 전략(지령)을 쓸 때(`g.bandSkill` 성공 — `confirm` 대신), 그리고 지령 비용이 내려갈 때(영상: 지마 더 레이징 타이드 `band_ursus`는 우르수스 기물을 살 때마다). 비용 내림은 같은 정비 단계 안에서 사용 횟수·쿨다운이 그대로일 때만 센다. 라운드가 바뀌며 초기화되는 것과 사용 자체는 세지 않는다. 다른 전략의 비용 내림도 같은 소리로 둔다 [추정·CN: 영상은 지마 더 레이징 타이드 하나] (`ui/bandSkill.js bandSkillCues`).
  - `CURSORDRAG`: 지령 초상화에서 끌기를 시작할 때(영상).
  - `SKILLSWAP`: 지령이 바뀔 때(`commandBandId` — “추종자들” `band_random`의 휴식기 고르기, 지령을 바꾸는 장비) [추정·CN: 관리자의 추정, 그 순간을 적은 공식 자료가 없음].
  - 남은 것: `READYTOPLAY`는 어느 화면인지 모르고, 적 탈출 `ENEMY_ESCAPE`·`_FINAL`은 신호를 내는 곳을 못 찾았다(묶음 audio-B). 방송 띠는 규정 공식이 `ON_ACT1VAUTOCHESS_BROADCASTHINT`(다른 모드의 파일)를 내는데 그 파일이 웹 자료에 없어 지난 시즌 소리 그대로다.
- 재발 방지: `test/ui/season-ui-sfx.test.js`(매니페스트의 시즌 표·상한, `sfx`의 시즌 읽기, 기본 표 전부의 채널 훑기와 실제 `_play`의 popOldest, `seatedCue`, `bandSkillCues`, 성공음 목록·끌기·목록 소리 자리).

## 테마 효과 음성 (2026-11-29, 관리자 결정 2026-11-15 「받음, 음성 포함, 공식을 따름」)

- 공식 표: 규정 활동 표 `autoChessData.skinVoiceTriggerDataDict`가 트리거 13자리마다 `probability`·`cd`·`priority`를 준다(테마와 무관한 한 벌). 어느 테마가 어느 줄을 내는지는 `skinSoundPreviewDict[<테마>]`의 줄(`placeType` = 트리거, `voiceId` = 음성 클립, 소리 신호 `ON_AC_SKIN_SE` `<테마>.<클립>`)이다. 우르수스 단결단(`ac_n_iron`)은 19줄로 13자리를 모두 채운다(게임 시작 셋, 완벽/비완벽 작전 둘씩, 상점 레벨 둘, 승급 기회 둘, 나머지 하나씩). zh_CN `audio_data.json`의 뱅크 `battle.ON_AC_SKIN_SE.ac_n_iron.cn_0NN`은 믹서 그룹 `Voice`, 음량·피치 1, 지연 0, 동시 상한 없음(`maxSoundAllowed` 0)이다.
- 표는 손으로 옮기지 않는다: 추출기 `tools/local-extract/autochess_themes.py theme_voice`가 두 표를 테마 prefabs.json `voice`(트리거 → 확률·cd·우선순위·줄 파일, 우선순위 차례)로 쓰고, 모르는 열·값, 표에 없는 트리거, 다른 신호, 뽑히지 않은 클립, 어느 줄도 내지 않는 클립에서 멈춘다. 화면(`public/js/ui/themeVoice.js themeVoiceTable`)은 그것을 읽는다.
- 소리: `audio.themeVoice` — 음성 채널(설정 「干员语音」 음량, 음소거·0이면 무음)로 한 번 낸다. 전투 음성 일정(`battleVoice.voiceTypeOptions`)의 종류가 아니라서 오퍼레이터 음성의 `VoiceGate`를 거치지 않고, 오퍼레이터 대사도 끊지 않는다. 내 테마로만 말한다(다른 좌석의 테마는 맹약 원판만 바꿈). 관전자·탈락한 플레이어는 듣지 않는다. 기본 테마는 무음.
- 고르기(`ThemeVoiceGate`): 한 번의 확인에서 일어난 트리거를 우선순위 숫자가 작은 것부터 본다. 쿨다운 중이면 굴리지 않고 넘어가고, 준비된 것은 확률을 굴려 처음 붙은 하나만 낸 뒤 그 트리거의 쿨다운을 건다. 공식 클라에서 확인한 것은 이름뿐이다(`AutoChessStylizedBattleVoiceTriggers`의 `CheckTriggers`·`_IsVoiceCdReady`·`StartVoiceCd`, 트리거별 타이머 `m_voiceCDTimers`). `cd`는 초로 읽는다 [추정·CN: 단위 이름이 없음, 값 0·5·10·15·200이 초로 자연스러움]. 건너뛰기·굴리기·고르기의 차례는 우리 것 [추정·CN: 본문은 CN 전용이라 못 읽음]. 서로 다른 확인의 줄은 겹칠 수 있다(뱅크에 상한이 없음).
- 트리거의 순간(공식 클래스 이름 `AutoChessStylized<…>VoiceTrigger`와 필드 이름으로 맞춤, 본문 [추정·CN]):
  - 처음 보는 값은 기준으로만 삼는다(`UNINITIALIZED_SHOP_LEVEL`·`UNINITIALIZED_REFRESH_SEQ`·`_SyncBondBaseline`). 재접속·늦게 연 화면은 그때의 상태·단계에서 말하지 않는다.
  - `GAME_START`: 1라운드의 协议启动(전투 준비 → 라운드 시작, `ui/battleArt.js opensGame`).
  - `REST_BOSS`·`REST_HIDDEN_BOSS`: 보스 라운드·숨은 라운드의 정비(PREP)에 들어갈 때. 둘 다인 라운드는 둘 다 일어나고 우선순위가 보스 줄을 고른다.
  - `REST_NO_HP_LOSS`·`REST_HP_LOSS`: 전투 뒤 첫 정비. 그 전투가 열릴 때의 LP(공유 LP 판이면 팀 LP)보다 줄었으면 비완벽, 아니면 완벽. 판의 첫 정비(전투 전)는 무음.
  - `COUNTDOWN`: 카운트다운 경고음(「카운트다운 경고음」)과 같은 순간, 마감마다 한 번.
  - `SHOP_UPGRADE`: 상점 레벨이 오름. `FREEZE`: 동결이 켜짐(꺼질 때는 무음, `m_wasFrozen`).
  - `MERGE_TRIPLE`(晋升成功): 내 합성 수(`m.private stats.merges`)가 오름.
  - `ALLIANCE_LEVEL`(盟约叠加): 활성 맹약의 단계(`tier`)가 그 맹약이 이번 판에 이미 알린 가장 높은 단계를 넘음(`m_triggeredLevelIdxByBond` — 내려갔다 다시 오른 단계는 무음) [추정·CN: 「LevelIdx」를 활성 단계로 봄, 중첩이 아님].
  - `BUY_OPERATOR_HIGH`/`_LOW`(调度干员): 같은 새로 고침 수에서 오퍼레이터 칸이 팔림으로 바뀜(`_TryDetectCharShopBuy`·`m_lastShopSlots`·`m_lastRefreshSeq`). 단계 4 이상이 HIGH(`LEVEL_HIGH_THRESHOLD`) [추정·CN: 값은 못 읽음, 6단계의 반으로 봄]. 한 번의 갱신에 한 번.
  - `SAME_OPERATOR`(晋升机会): 상점에 이미 가진 오퍼레이터(`gameLogic/shop.js ownedCopies`)의 팔리지 않은 카드가 새로 생김 — 새로 고침·새 라운드 상점, 또는 산 뒤 남은 같은 카드(`_HasSameOperatorInShop`) [추정·CN: 이름과 줄 제목 「晋升机会」로 봄; upstream은 「이미 가진 것을 산 때」]. 같은 확인에서 구매와 함께 일어나면 우선순위(10 < 11·12)로 이쪽이 먼저 굴린다.
- 재발 방지: `test/local-extract-themes.test.js`(추출기의 멈춤, 추출물 `voice`가 캐시된 규정 표와 같음), `test/ui/theme-voice.test.js`(고르기, 트리거 순간, 실제 판 경로의 구매·상점 레벨·동결, 음성 채널, 표의 트리거가 화면이 내는 13자리와 같음 — `THEME_VOICE_TRIGGERS`).

## 선발 레이즈 더 썬더브링어·레싱·좌락 소리 (2026-12-14, 공식 클라 — 캐릭터 팩·스킬·이펙트 프리팹·버프 템플릿)

선발 추가(관리자 결정 2026-12-13) 셋의 키트가 사건에 싣는 소리(위 「키트가 사건에 싣는 소리 키」 꼴, 키는 `tools/assets/kit-sfx.mjs` 끝).

- **레이즈 더 썬더브링어**(가드, `char_1043_leizi2`):
  - 낙뢰(재능 「명단」·「추책」 모두 thunder 능력의 `projectile_char_leizi2_t_1`) — 쏜 0.15초 뒤 내려앉을 때 투사체 STOP(`lightning`의 `[leizi2:thunder, 0.15]`,
    `kcut` — 그녀가 없어지면 투사체도 멈춤 `_stopWhenSourceInvalid`). 뱅크는 파일 둘(`_ls`·`_lb`, 가중치 50·50) — 울릴 때마다 가중치로 하나(위 「키트 소리 키의 여러 파일·볼륨」).
  - S1·S2 시전: 착지 모드(`S1_Landing`의 `anime`, `S2_Landing`의 Attack)의 BuffToOwner(ON_CAST_START, 추책을 거는 `leizi2_t_1[trigger]`)
    audioSignal `leizi2_t_1[s1]`·`[s2]` — 스킬의 `startK`(S1은 충전마다). S3의 `leizi2_t_1[s3]`은 뱅크가 없어 무음.
  - S1의 세 공격(`S1_Landing` Attack의 둘째 자식 `damage`: `s1_m`·`s1_l`·`s1_r` = `attack.1.2.1`~`.3`, 모드의 `_addIndexToSignalId`): 0.3초에 `s1_m`의 ON 한 번
    (`_allowNoTarget` — 적이 없어도; `aoe`의 `k`), 타격마다 HIT(셋이 같은 파일 — 피해의 `k` `leizi2:s1hit`). 전에는 S1 내내 무음.
  - S3 공격: MeleeAttack `_activeBuffs` `leizi2_s3_hit[audio]`(audioSignal, 맞는 순간)와 타격 이펙트 `leizi2_skill_03_hit`(입력 대상에만
    `_playOnlyIfInputTarget`)의 OnPlayAudioPlayer `leizi2_skill_03_hit[audio]`(`_delayToEmit` 0.13초) — 공격의 `strikeK`. 전에는 타격음 없음.
- **레싱**(가드, `char_4011_lessng`) S3 시전: `lessng_s3[anti]` ON_BUFF_START — 자해하는 갈래(이상 상태)는 `lassng_s3[buff_eff]`의
  `lessng_s3_special_audio`, 아니면 `lassng_s3[normal_audio]`의 `lessng_s3_normal_audio`(스킬 시작음 뱅크는 없음). `startK` 함수가 정화 전에
  키트의 자해 조건(`hasAbnormal`)으로 고른다(`skills.js _evOn`이 `onStart`보다 먼저). S2 모드(지속 있는 패시브)의 공격(`p_atk`·`p_imp_shpbygrd_h`)·시작(`b_char_atkboost`)
  소리는 2026-12-14부터 그 창이 스킬로 돌아 'skill' 사건·`UF.SKILL`로 남(늦게 들어온 화면도 — `sim.md` 「배치 뒤 지속 패시브의 창」).
- **좌락**(가드, `char_4121_zuole`) S3: MultiMeleeAttack이라 베기마다 스킬 능력 ON(`p_atk_wrrsrdwld`), 마지막은 `_addSpellCntToLastSignalId`로
  `skchr_zuole_3.6`(`p_atk_wrrsrd_s`) — 베기 `aoe`의 `k`. 전에는 시전 큐로 첫 베기만 났고 마지막 소리는 없었다(키트가 내는 뱅크라 `castCues`에서 빠짐 —
  `plan.mjs kitBanks`). 배리어: `zuole_s_3[shield]` ON_BUFF_START(값 > 0) → `zuole_s_3[shield_fx_1]` audioSignal `zuole_skill_3_shield`(이펙트가 보일 때) —
  새 배리어일 때만(`kitHit`; 가진 배리어에 더하는 것은 `EXTEND`라 새 시작이 아님).
- 재발 방지: `test/content/op_leizi2.test.js` 「her sounds ride her events」, `op_lessng.test.js` 「lessng_s3[anti]'s branch」, `op_zuole.test.js` 「S3's sounds ride its events」
  (실제 전투의 사건 `k`; 키를 빼면 실패함을 봄), 목록은 `audio-bank-coverage-list.js`·`audio-pick-reach-list.js`·`audio-skill-silence-list.js`(양쪽 검사).

## 함정 (2026-11-14, 관리자 결정 「회귀 방지」)

소리 코드(`public/js/audio.js`·`audioOfficial.js`, `tools/assets/kit-sfx.mjs`)와 소리 시험을 고치기 전에 읽는 목록. 쓰는 법은 `fx.md` 「함정」과 같다.

- 소리 시험은 「났는가」로 끝내지 않는다: 몇 번 났는지와 나면 안 되는 소리를 함께 본다. `assert.ok(played.includes(…))`는 타격음이 초당 열 번 나거나 공격이 엉뚱한 자식 능력의 소리를 낼 때도 통과했다. 수동 스킬은 `activate`까지 해서 실제로 켜졌는지 본다.
- 공식 클라는 타격음을 피해가 아니라 능력·투사체의 HIT에서 낸다. 타격이 아닌 피해는 `'dmg'`의 7번째 칸으로 알린다. 재발 방지: `test/audio-impact-sweep.test.js`(전 오퍼레이터 × 스킬, 너무 많이 나는 쪽).
- 타격은 들어가는데 타격음이 없는 스킬 → 「스킬 타격음 전수」. 재발 방지: `test/audio-skill-silence.test.js`(연결하거나 `test/audio-skill-silence-list.js`에 근거를 적을 때까지 실패).
- `test/audio-bank-coverage.test.js`의 `played`는 그 뱅크의 파일이 매니페스트에 있다는 뜻일 뿐이다. 일반 공격이 없는 스킬은 그 모드의 소리를 한 번도 내지 않는다 → 「선발 소리 뱅크 커버리지」. 다른 유닛의 항목에만 파일이 있는 뱅크는 `test/audio-pick-reach.test.js`가 잡는다(같은 절 「도달 시험」).
- 자식에 조건이 있는 공격 묶음(`_abilityConfigs`)은 공식 클라의 조건을 읽어 정한다. 이름이나 기본값으로 고르지 않는다. 재발 방지: `test/audio-cond-group.test.js`(새 묶음은 `test/audio-cond-group-list.js`에 적을 때까지 실패; 작업표 `link_sheet.py`).

## 선발 아프리사 소리 (2026-12-30)

- `AphrisMeleeAttack`의 HIT은 `OnCastOnTarget`에서 대상마다 난다(`char_audio.py HIT_STRIKE`). `_onlyTrigAudioSignalForFirstSpell`은 ON에만 걸린다: 꺾인 뒤 타격은 ON 없이 HIT만.
- 꺾이는 칸(`AphrisAudioBehaviour`): 평타·S3은 둘째 타격부터 하나씩 그 칸에서(`_progressiveDraw`), S2는 타격 때 길의 꺾이는 칸마다 한 시전에 한 번. 키트의 `kitHit` 사건 `aphris:turn`·`turn2`·`turn3`.
- S2 반복음 `skchr_aphris_2_loop`은 스킬 반복음(`skillLoops`의 `_loop` 이름), S3 충전이 끝날 때 `aphris:s3on`(묶음의 둘째 능력 START).
