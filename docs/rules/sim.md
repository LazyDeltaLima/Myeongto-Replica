# 전투·경기 규칙 (시뮬레이션·서버)

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.

## 게임 수치 수정 상세 (2026-10-05)

### 협동 보스 HP
> 0.2.0: upstream이 같은 협동 규칙을 넣어 우리 패치를 뺐다. 싱글은 upstream이 ×1로 바꿨고, 우리는 ×0.25로 되돌렸다가(f11bdabc,
> 관리자 결정 2026-10-07) 2026-10-12에 다시 ×1로 맞췄다(관리자 결정 2026-10-12, 아래 「싱글 보스 HP」). 아래는 기록.
- 원본: 협동은 인원과 관계없이 `bloodPoint[난이도]` 하나, 싱글은 ×0.25. 공식 데이터·PRTS에 인원 계수는 없다(원본 이슈 #113, PR #126 모두 근거 없음을 인정).
- 로컬: 협동 = `bloodPoint` × 최종 공세/히든 코어 시작 때 살아 있는 인원(1~4). 싱글은 원본 그대로.
  - 나간 사람은 서버가 탈락 처리하므로(`Match.onLeave` → `_quit`) 세지 않는다. HP가 0이 돼 탈락한 사람도 빠진다. AI 팀원은 센다.
  - 보스전 도중에 나가도 이미 정해진 풀은 줄지 않는다.
- 싱글 보스 HP (관리자 결정 2026-10-12): `bloodPoint[난이도]` ×1 — upstream(0.2.0~, PR #209)과 같다. 협동이 표 값을 「한 명 몫」으로
  보므로(× 생존 인원) 혼자일 때도 ×1이어야 앞뒤가 맞는다. ×0.25(f11bdabc)일 때는 싱글 보스가 협동에서 혼자 남은 경우의 ¼이라
  인게임보다 빨리 죽는다는 관리자 제보가 있었다.
  - 근거: 공식 `bossInfoDict.bloodPoint*`와 PRTS 「卫戍协议：盟约 下半/PRTS盟约记录」 § 领袖 표는 난이도별 값 하나로 같고,
    싱글/협동·인원 구분이 없다. 풀은 서버 값이라 공식 클라로는 확정할 수 없다(클라에는 `ActAutochessBossEntry` 필드만). 인원 비례
    자체는 플레이어 관찰(PR #209)과 커뮤니티 글 하나(巴哈姆特 12294, 비율 없음)뿐이다 **[ASSUMED]**.
  - 골든: `fields` 싱글 보스 10개, `matches` 싱글 8개 이동. 봇 싱글 험지 1·2와 극한 1이 최종 공세에서 진다.

### 상점 칸 배치 (2026-10-09, 관리자 제보)
- 원본(0.2.0, `464a823b`): 조달 센터 업그레이드로 늘어난 칸을 즉시 새 레벨 카드로 채움(2026-10-06 중국 커뮤니티 제보 19번 「用新卡补上，而不是空着」),
  배치는 [오퍼레이터…][아이템].
- 로컬 — **관리자 제보 2026-10-09 (실제 인게임)**: 리롤(수동 갱신·라운드 시작) 뒤에는 아이템 칸이 맨 왼쪽, 그다음 오퍼레이터. 업그레이드로 생긴 칸은
  **왼쪽에 빈 칸**으로 열리고, 보이던 카드는 다음 리롤까지 제자리. → `server/match/player/economy.js` `rollShop`(배열 = 표시 순서, 뽑는 순서는
  예전처럼 오퍼레이터 먼저라 상점 난수 순서 그대로), `_openLevelSlots`(빈 칸을 앞에 끼움), `shop.kinds`(빈 칸 포함 칸별 종류, `_shopKinds`),
  `effectsMeta.js setShopSlot`·`player/round.js`·`player/views.js`(`m.private.shop.kinds`), `audit.js`(규칙 감사). 동결된 카드는 같은 종류 칸 안에서 자리 유지.
  클라이언트 `public/js/ui/shopBar.js`: 칸을 배열 순서대로 한 줄에(아이템 카드도 `.shopbar__cards` 안), 빈 칸은 공식 빈 카드(`EmptyCard`, 「NO INFO」 그림).
- 확인: 실제 솔로 판 — 리롤 [아이템, 오퍼×3] → 업그레이드 [빈 칸, 아이템, 오퍼×3] → 리롤 [아이템, 오퍼×4].
  테스트 `test/match/feedback5-shop-levelslots.test.js`(다시 씀), `test/match/hardening.test.js`, 0번 칸을 오퍼레이터로 가정하던 테스트들
  (`economy`·`feedback5-hand`·`bot-smarter`), e2e 선택자(`.scard:not(.scard--item)`), `test/e2e/fastServer.mjs` SP_START_SHOP(첫 오퍼레이터 칸들).
  골든 `matches` 전부 갱신(업그레이드가 더 이상 상점 난수를 쓰지 않음). 문서: META §3·§7, PLAYING.

### 보스전 초과 시간 (2026-10-09, 관리자 제보)
- 원본: 카운트다운 = 보스 레벨 `maxPlayTime` 120초, 팀 생명 감소 = 활동 테이블 `bossTurnHpReduceTime` 150초부터(둘 다 실제 초). 그 사이 30초 유예.
- 로컬: 감소를 카운트다운이 끝나는 순간(120초)부터 — `server/match/gamedata.js bossOvertimeStartReal(r)`(레벨 시간 없을 때만 150), `match/bossRounds.js`
  (`overtimeStartReal`, `m.public.overtimeAt` = `deadline`). 근거: **관리자 결정 2026-10-09** — 공식 플레이 영상에서 120초 카운트다운이 끝나자
  유예 없이 감소 시작(팀 생명 50이면 보스전 최대 170초); PRTS 卫戍协议/帮助 「计时结束后战斗仍然会继续，但每超时1秒扣除1目标生命值」.
- `bossTurnHpReduceTime` 150 = 초과 시간의 길이(2026-10-10 공식 클라로 확인): `AutoChessBattleUICountdownViewModel._GetBossBattleTimeInfo`가
  카운트다운 끝을 「서버가 준 상태 강제 종료 시각 − `turnInfoDataDict[mode][round].bossTurnHpReduceTime`」으로 잡는다 → 카운트다운이 끝나고 150초 뒤
  서버가 보스전을 끝낸다(관리자 결정의 감소 시작과도 맞음). 로컬: `gamedata.js bossOvertimeWindowReal(r)`(`rounds[r].bossOvertimeAfter`, 150) ·
  `bossOvertimeDue(gt, start, window)`가 감소를 150초분(최대 150 LP)에서 멈추고, `match/bossRounds.js _applyOvertime`이 그때 `overtimeOver`를 세워
  보스 필드를 팀 생명 0 때처럼 강제 종료(`_bossTick` / `_checkFinalEnd` → 'forced') — 리더가 서 있으니 패배(隐秘核心이면 그 판은 「미격파」). 강제 종료 때
  공식 서버가 무엇으로 셈하는지는 서버 로직이라 클라에 없다 — 패배로 둔다(**관리자 결정 2026-10-10**: 어떤 전략으로도 팀 생명 합이 150을 넘을
  수 없어 실제 판에서는 강제 종료 전에 생명이 먼저 0이 된다; 상한은 생명 부스트 같은 디버그·테스트 판에서만 닿는다). 팀 생명이 150 이하이면 전과 차이
  없음. 핫픽스 없음.
- 테스트: `test/match/finalAssault.test.js` 「overtime」, `test/match/clientCombat.test.js` 「Final Assault: leaks…」, `test/docs-consistency.test.js`.
  골든 `matches` 3개(보스전 생명) 갱신. 문서: design/geometry-time·match, META, DATA, SIM, PLAYING, BALANCE.
- 미반영 (정리만, 관리자 2026-10-09): 공식은 보스전 진입 후 처음 약 6초를 오퍼레이터 배치 모션과 보스 등장 모션이 차지해 체감 전투 시간이 약 114초다.
  우리는 이 연출 시간이 없다(카운트다운과 전투가 바로 시작). 나중에 연출을 넣을 때 카운트다운 시작 시점을 함께 볼 것.

### “帝国的甲胄” (제국의 갑주, `enemy_10027_vtsk`)
- 출처: PRTS 「“帝国的甲胄”」.
- 등장 폭격(回忆里的誓死, 스킬 `Appear`, 2026-12-11, 공식 클라에서 확인 — 적·투사체 프리팹, `AttachToTarget.OnInit`·`OnTick`,
  `SelectorHitBehaviour.DoOnTimerUpdated`, `Projectile.OnTick`): 막혔든 아니든 첫 공격 차례에 일반 공격 대신 한 번 시전한다(`_maxTriggerTime` 1, 우선순위 1).
  대상은 전장에서 체력이 가장 높은 아군, 고를 아군이 없으면 자신(`GroupTrigger`의 둘째 `SelfSelector`). 병렬 묶음이 셋을 함께 낸다.
  - 판정 투사체 `projectile_enemy_vtsk_s`: 나갈 때 대상이 선 자리에 놓이고 **따라가지 않는다**(`AttachToTarget`에 `_keepUpdate`·`_followTarget` 없음).
    0.8초(`_delayToStart`) 뒤부터 0.5333초(`_interval`, 첫 주기도 기다림)마다 3×3(`x-4`) 안의 체력이 가장 높은 아군 1명에게 공격력 100% 물리, `times` 8번까지 —
    첫 타 1.333초, 여덟째 5.067초. 맞힐 이가 없던 주기는 수명 5.85초 안의 다음 주기가 메운다.
  - 투사체는 시전자와 따로 산다(`_stopWhenSourceInvalid` 없음): 시전이 기절 등으로 끊겨도, 적이 쓰러져도 남은 폭격은 이어진다(쓰러진 뒤는 버프 없는
    공격력). 2026-12-11까지는 적이 죽으면 멈췄다 [가정이었음].
  - 시전 동작 `Skill_1`(6.033초 클립을 공격 간격 5초에 맞춤)로 그동안 서 있고, 클립의 공격 순간부터 0.5333초 × 클립 배율마다 빈 탄 8발(피해 없음, 시뮬 'atk' `vtskShot` —
    발마다 포구 이펙트·발사음). 시전이 끊기면 빈 탄도 끝난다. 일반 공격 쿨은 시전 시작에 다시 돈다.
  - 적 자체의 등장 대기(프리팹 `_delayToBorn` 1.333초)는 넣지 않았다: 모든 적에 걸리는 엔진 규칙이라 따로 정한다. 넣으면 폭격 전체가 그만큼 늦어진다.
- 3연타(回忆里的怒守, 스킬 `MultiCombat`, 2026-12-11, 공식 클라에서 확인 — `MultiMeleeAttack.CheckAnotherSpell`·`MeleeAttack.UpdateTargets`): 막혔을 때
  쿨타임 15초(처음 10초)마다 일반 공격 대신 시전하고, **그 시전이** 클립 `Skill_2`(4.967초)의 공격 순간 3.033초에 막은 유닛을 0.1초 × 클립 배율 간격으로 `times` 3번 각 공격력
  100% 친다. 대상은 시전 시작에 막던 유닛이고 다시 고르지 않는다(`_refreshInputTargetOnCheckSpell` 없음) — 그 유닛이 없어지면 헛치고, 시전이 끊기면 남은 타격이 없다.
  2026-12-11까지는 시전이 피해 없이 지나가고 다음 일반 공격에 2타가 더 붙었다.
- 코드: 키트 하나 `server/sim/content/enemies/special.js vtskAppear`·`vtskTriple`(전에는 `content/local-patch.js`가 원본 키트를 대신하는 두 벌). 재발 방지:
  `test/local-patch.test.js` 「“帝国的甲胄” barrage and charged triple」.

### 假想敌：胄 드론 연동과 限伤
> 0.2.0: upstream이 드론 몫을 限伤 밖으로 처리해 `exemptDroneLink`를 뺐다. 아래는 기록.
- 드론이 죽으면 리더가 HP 풀의 2%를 잃는다. 원본의 限伤(리더에게 300,000 이상 들어가는 한 방은 무효)에 걸려, 풀이 15,000,000을 넘으면
  드론을 잡아도 아무 일이 없었다. 위의 보스 HP 수정으로 절경 히든 胄 3~4인에서 그렇게 된다.
- 로컬: 胄 드론의 사망 처리 중에 리더가 받는 한도 이상 손실은 한도 아래 조각으로 나눠 넣는다(합계·공로 동일). 다른 공격은 그대로 限伤이 적용된다.

### 성당 검사 (圣堂剑士, `enemy_10087_hlchgr`, 수배 - 특이 II) — 2026-10-06
- 공식: enemy_database spData `maxSp 5, initSp 5, increment 0`(= 탄약 5, 프리팹 `_showSpAsBulletMode`), 스킬 `ForeverEnhance` spCost 1
  {`atk_add 0.2`, `move_speed_add 0.2`}, 재능 `SkillTrigger.interval 6`·`max_stack_cnt 10`. 버프 템플릿 `hlchgr_t[skill_trigger]`: 6초마다
  스킬 시전 시도(탄약 있어야 함, 현재 행동 끊고 Skill 모션), 시전마다 공격력 +20%(MULTIPLIER)·이동 속도 최종 ×(1+0.2×횟수)(FINAL_SCALER).
  PRTS: 「每6s尝试触发一次【赐我力量！】，最多成功触发10次」, 침묵 불가.
- 원본: 같은 수치를 그냥 6초 타이머로 5번 — 탄약이 안 보이고 시전 모션도 없어 「탄환을 써서 강해지는」 모습이 보이지 않았다. 기절 중에도 강화, 이동 속도는 기본값 +20%씩.
- 로컬: 탄약 5발을 탄환 칸으로 표시(ui.md 「전투 화면 UI」 ② 「적의 탄환 칸」), 6초마다 시전(Skill 모션) → 탄약 −1, 공격력·이동 속도 강화, 탄약 0이면 끝.
  기절·빙결·수면 중 시도는 실패(탄약·횟수 그대로, 6초 뒤 다시 시도 — `StunState.CheckSwitchOut`, 공식 클라에서 확인).
  2026-12-13부터 진짜 시전이다 — 돌던 공격을 끊고 `Skill` 1초 동안 서 있으며 강화는 그 공격 사건에(「적 스킬 = 일반 공격 차례」 재능이 강제로 시전하는 스킬).
  코드: `server/sim/content/enemies.js` `kitForeverEnhance` 하나(전에는 `content/local-patch.js`가 스폰 때 옛 6초 타이머 키트를 떼고 갈아 끼웠고, 그때 임계의 카드 「부여: 지연」·「부여: 견고」·「부여: 항마」가 준 능력도 함께 떨어졌다).

### 더블린 그림자 캐스터 (深池暗影术师, `enemy_1168_dumage`/`_2`, 수배·전술 특훈 - 굴절 II) — 2026-10-06
관리자 제보(여러 마리가 한꺼번에 공격)를 조사했다 — 공격 타이밍은 수정 없음, 비행 유닛 공격 안 함을 추가.
- 공식: 원거리 법술, 공격 간격 3.0초, 범위 2.5, 투사체 `projectile_enemy_dumage`(속도 10, 1회 타격), 재능은 굴절(마법 저항 +70)뿐, 스킬 없음.
  우리 시뮬도 같다(단독 30초: 3.0초마다 1발).
- 실제 대전 경로(수배 15_5, 여러 스테이지·라운드)에서 한 마리는 늘 3초 간격. 한꺼번에 들어오는 경우는 「특훈 적·굴절」 라운드의 4마리 무리
  (예: seed 2 R4, 1.75초 간격 4마리 → 두 마리씩 0.5초 차로 같은 오퍼레이터를 노림). 공식 웨이브 구성대로라 버그로 보지 않았다.
- 비행 유닛 공격 안 함 (2026-10-06, 관리자 결정 「공식과 일치하면 넣어」): PRTS 천부 「不会攻击飞行单位」, EN 클라이언트 프리팹
  `Attack/Trigger`의 `_targetMotion 1`(지상만; `_2`도 1). 비교: 비행을 치는 웨이브 캐스터 `enemy_1161_tidmag`·살카즈 왕정군 정예 캐스터
  `enemy_1275_dwlock_2`는 3, 이미 「不会攻击飞行单位」로 구현된 `enemy_10122_uacann_2`·`enemy_10141_xdpeng_2`는 1.
  원본은 굴절만 넣어 비행 아군(炎 6명 맹약의 「炎佑」 `enemy_9012_acloon`)도 쐈다. 로컬: 두 적에게 원본의 같은 규칙
  (`e.profile.canTarget = u => !u.isFlying`, enemies.js `noAirTargets`와 동일)을 붙임. 起飞(이륙) 아군은 원래부터 지상 적이 못 친다(`evadesGround`).
  `enemy_1023_jmage`(은신 캐스터)는 아래 전수 조사에서 같이 넣었다.

### 적 비행 유닛 공격 전수 조사 (2026-10-06, 관리자 제보)
- 방법: EN 클라이언트 `battle/enm_pfb_*.ab`의 적 프리팹 전부에서 대상 필터(`_targetMotion`)가 있는 능력을 모두 읽고(일반 공격·스킬·재능),
  `data/enemies.json` 249종을 실제 시뮬에서 소환해 `profile.canTarget`(=`noAirTargets`·`NO_AIR_KEYS`)과 비교. 근접(MELEE) 적은 저지한 유닛만 치고
  비행 아군은 저지하지 않으므로 제외. 이 게임의 비행 아군은 炎 6명 맹약의 「炎佑」(`enemy_9012_acloon`)뿐이고, 起飞(이륙)은 지상 적이 원래 못 친다.
- 값: 1 = 지상만, 3 = 지상+공중(이미 「不会攻击飞行单位」로 구현된 적 11종이 전부 1, 공중도 치는 캐스터 `tidmag`·`dwlock_2`는 3). 2(공중만)는
  `enemy_2102_dytmbr`·`enemy_9009_acfort`·`enemy_10148_nsmos`의 「아군 적」 대상 능력(`_targetSide 1`, 비행 적을 삼키는 것 등)뿐이라 아군과 무관.
  0은 오라 선택자. 반대 방향(우리가 비행을 안 치는데 클라이언트 3)은 없었다.
- 고친 것 (`NO_AIR_KEYS`에 추가, 클라이언트 일반 공격 1 + PRTS 천부 「不会攻击飞行单位」, 烹泉·沏虹은 「不可对空」):

| id | 이름 | 클라이언트 | 원본 | PRTS |
|---|---|---|---|---|
| `enemy_1019_jshoot` / `_2` | 은신 석궁병 / 리더 | 1 | 공중 공격 | 「未被阻挡时进行远程途径攻击，不会攻击飞行单位」 |
| `enemy_1023_jmage` | 은신 캐스터 | 1 | 공중 공격 | 「隐匿，不会攻击飞行单位」 |
| `enemy_1050_lslime` | '폼페이' | 1 | 공중 공격 | 「可同时攻击4个目标，不会攻击飞行单位」 |
| `enemy_1158_divman` | 잠수부 | 1 | 공중 공격 | 「免疫水蛇，不会攻击飞行单位」 |
| `enemy_1162_magmot` | 웨이브 캐스터 쾌속정 | 1 | 공중 공격 | 「免疫水蚀，不会攻击飞行单位」(탄도 범위 피해는 「可对空」) |
| `enemy_1183_mlasrt` | 아머레스 유니온 숙청소대 | 1 | 공중 공격 | 「普通攻击与技能不会攻击飞行单位」 |
| `enemy_1203_sfhu` / `_2` | 펑취안 / 치훙 | 1 | 공중 공격 | 「…（无视迷彩，不可对空）」 |
| `enemy_1283_sgkill` / `_2` | 패밀리 멸살자 / 어둠의 멸살자 | 1 | 공중 공격 | 「隐匿（…），不会攻击飞行单位」 |
| `enemy_1501_demonk` | 살카즈 백부장 | 1 | 공중 공격 | 「可最多同时攻击2个目标…，不会攻击飞行单位」 |
| `enemy_1517_xi` | '즈자이' | 1(모든 형태·스킬) | 공중 공격 | 「普通攻击不会攻击飞行单位」 |
| `enemy_2005_axetro` | '버림받은 자' | 1 | 공중 공격 | 「不会攻击飞行单位」 |
| `enemy_9008_acbunn` | 가상적: 골극 | 1 | 공중 공격 → upstream `c250ff66`이 막음(2026-10-09 `NO_AIR_KEYS`에서 뺌) | 「不会攻击飞行单位，隐匿…」 |
| `enemy_10027_vtsk` | '제국의 갑옷' | 1 | 공중 공격 | 「未被阻挡时进行远程途径攻击…，不会攻击飞行单位」 |

- 클라이언트 값만 있는 것 (관리자 결정 「공식 클라이언트를 따라 막아」, 2026-10-06 — 이전 [추정 보류]): 일반 공격 대상에서 비행 제외.
  - 클라이언트 1, PRTS 언급 없음: `enemy_2010_csdcr` 스칼릿 싱어, `enemy_1252_lysytb_2` Dor-β호 복제품, `enemy_1427_lrnazg` '영장'(「可同时攻击自身攻击范围内的所有我方单位」),
    `enemy_1509_mousek` 래트킹(PRTS 적 문서 못 찾음), `enemy_1504_cqbw` W(일반 공격 1, PRTS 적 문서 못 찾음).
  - `enemy_1535_wlfmster` 자로: 형태별(`NO_AIR_FORMS`) — 1형태(M1)는 일반 공격 필터가 없어 그대로, 재생 후 2형태(M2 공격 1, `e.form === 'form2'`)만 비행 제외.
  - `enemy_1516_jakill` 제셀톤: 우리 시뮬은 두 형태를 다 쓴다. 1형태(狱警, 원거리, 공격 1 + PRTS 「普通攻击和技能不会攻击飞行单位」)는 비행 제외,
    2형태(杀手)는 근접이라 저지한 유닛만 쳐서 규칙이 있어도 차이 없음(프리팹에 일반 공격 필터 없음).
  - `enemy_10098_crhro` / `enemy_10099_crvln`: 기본 형태 1 → 제외. 사격 형태 `Shooting`(3·3 / 3·1)은 공식에서도 이 모드에서 켜지지 않아 시뮬에 없다(2026-11-21 다시 확인, 공식 클라에서 확인 — 버프 템플릿·두 시즌의 레벨 파일·`activity_table`): 재능 `enemy_crhro[inside]`·`enemy_crvln[inside]`는 촬영 구역 버프 `env_act43side[shooting]`이 있을 때만 `Shooting`으로 바꾸는데, 그 버프는 촬영 구역 이벤트(`act43side`)의 환경 버프 `env_act43side[common]`이 구역에 들어설 때만 주고, 위수 협의의 레벨(`globalBuffs` 없음)·`activity_table`의 두 시즌 항목에는 그것이 없다(아래 「일반 공격 타이밍」 「적의 모드 전환」의 잇지 않은 적).
  - `enemy_9014_acstma` / `enemy_9015_acstmb`: 바깥 공격 선택자 1(안쪽 3) → 제외. 2026-10-09: upstream `977215e1`(PRTS 「不可对空」)이 `canTarget`과
    키트의 `before` 대상까지 막아 `NO_AIR_KEYS`에서 뺌(골극도 같음, `c250ff66`) — 테스트 「now upstream's own rule」.
  - `enemy_1404_msnip` 강화 석궁 기습자: 일반 공격 필터 없음, 십자 사격 3 → 그대로.
  - `enemy_1305_mhslim` 작열 원석충 / `_2` 폭염 원석충 (2026-10-10 재확인, 관리자 제보 「공중을 못 칠 텐데 염의 가호를 친다」): 일반 공격
    `Modes/Default/Body/Attack/Selector` `_targetMotion 3`(클라 열거형 `MotionMask` WALK_ONLY 1·FLY_ONLY 2·ALL 3), 능력 문구도 灼燃损伤뿐 → 비행을 치는 것이 맞다, 그대로
    (본편의 근접 원석충과 다른 원거리 변종).
  - 직접 공격 대상을 고르는 키트(`before`에서 `c.targets`를 바꿈: '영장'은 범위 안 전원, 갑주 칼날은 범위 안 전원)는 엔진 후보 필터를 거치지 않아,
    내용 처리(우선도 50) 뒤 우선도 49 `beforeAttack`에서 대상 목록을 한 번 더 거른다(비면 공격 안 함).
- 테스트: `test/local-patch.test.js` 「sweep」 2개(원본은 모두 공중 허용, 로컬은 지상만), 「client-only」(8종 + 자로 형태별; 갑주 칼날 2종은 2026-10-09부터 「now upstream's own rule」), '영장' 직접 대상 선택 재필터, 실제 대전 경로 2개(굴절 II 캐스터, 은신 I 석궁병 + 炎佑).
- **스킬·범위 피해** (2026-10-06 2차, 같은 관리자 결정): 스킬마다 **대상을 고르는 선택자**(Trigger/Selector)와 **투사체 충돌 선택자**를 따로 읽었다
  (`battle/enm_pfb_*.ab` + `battle/prefabs/[uc]projectiles.ab`의 `_targetMotion` / `_targetOptions.targetMotion`; 1차 조사는 적 프리팹의 Trigger만 봤다).
  결과: 대상 선택은 지상만인데 그 대상 주변을 치는 투사체는 3(공중 포함)인 경우가 있어, 효과별로 따로 맞췄다.

| id | 능력 | 클라이언트 선택자 | 투사체 충돌 | PRTS | 원본 | 로컬 |
|---|---|---|---|---|---|---|
| `enemy_1509_mousek` 래트킹 | 唱沙(DriftSand) 십자 | Trigger 1 (최대 HP) | `projectile_mousek_s1` 3 | 적 문서 없음 | 중심이 비행 아군일 수 있음 | 중심은 지상 아군만, 십자는 비행도 맞음 |
| 〃 | 沙狱(SandStorm) | Trigger 1 (최소 HP) | `projectile_mousek_s2` 3 | (원본 인용) 「弹道可对空」 | 〃 | 중심은 지상만, 3×3 칸 안 비행은 맞음(아래 「래트킹·'즈자이'의 투사체」) |
| `enemy_1516_jakill` 제셀톤 1형태 | 铁砂暴 기절(최대 2명) | Trigger 1, 버프 `stun` | 대상 직격(충돌 선택자 없음) | 「对禁锢装置/飞行单位以外的我方单位…晕眩」 | 범위 안 비행도 기절 | 지상만 기절 |
| `enemy_1517_xi` 즈자이 | 纬地经天 십자 | Selector 1 (가장 가까운) | `projectile_enemy_xi_s` 3 | 「※弹道可击中飞行单位」 | 가장 가까운 비행이 중심 | 중심은 지상만, 십자 줄의 비행은 맞음 |
| 〃 | 破桎而出 폭발(양 형태) | Selector 1 | 없음 | 「对自身半径3.0范围内的所有非飞行我方单位」 | 비행도 맞음 | 비행 제외 |
| `enemy_1512_mcmstr` 거대하고 못생긴 것 | 重生 자폭 | `bomb[reborning]/Trigger` 1, 버프 `stun` | 없음 | 「对半径3.0范围内所有我方单位」(대공 언급 없음) | 비행도 피해·16초 기절 | 비행 제외(클라이언트 따름) |
| `enemy_1183_mlasrt` 숙청소대 | 强力击(PowerAttack) | 자체 선택자 없음 = 일반 공격 대상(1) | `projectile_enemy_mlasrt_s` 충돌 없음 | 「普通攻击与技能不会攻击飞行单位」 | — | 변경 없음(1차의 `NO_AIR_KEYS`로 이미 지상만) |
| `enemy_1272_nhtank` 부패의 전차 | 秽蚀轰击 / 污染秽蚀 | Attack·AttackPolluted Trigger 1 | `projectile_enemy_nhtank_polluted` 3, `ignoreTargetFree` 1 | 「…（可对空，无视无法选择、迷彩…）」 | — | 변경 없음: 대상은 원래 지상(`canTarget`), 구역은 공중 포함이 맞음 |
| `enemy_1050_lslime` '폼페이' | 저지 시 자폭 | `RangeDamageAbility/Trigger` 1 | — | 「…（不可对空）」 | 이미 비행 제외 | 변경 없음 |

- 구현: 대상 고르기는 원본 공용 함수 `allTargets`·`targetsNear`(`content/enemies.js`)에 한 줄씩 — 적에 `lpGroundPicks`가 있으면 비행 아군을 뺀다.
  `content/local-patch.js` `NO_AIR_PICKS`(래트킹·제셀톤·즈자이)가 스폰 때 표시를 단다. 이 세 적이 두 함수를 쓰는 곳은 모두 클라이언트 1인 대상 선택뿐이다.
  범위 쪽(즈자이 破桎而出, 거대하고 못생긴 것 자폭)은 같은 적의 다른 범위가 공중을 쳐서 공용 표시로 못 묶으므로 `enemies.js` 그 자리에서 `isFlying`을 거른다
  (원본 '폼페이' 자폭·`dmgZone`의 `noAir`와 같은 방식). 起飞(이륙) 아군은 원래대로 `areaSelectable`/`evadesGround`가 처리한다.
- 테스트: 「enemy skills with a ground-only client selector」 8개 — 래트킹·제셀톤·즈자이 원본(비행 선택) / 로컬(지상만, 투사체 3인 범위는 비행도 맞음),
  거대하고 못생긴 것 로컬, 실제 대전 경로(“鼠王” 현상 수배 `enemyeffect_b_11` + 炎 6명 → 炎佑: 唱沙·沙狱 중심이 용이 아님; 수정 전에는 용이 중심이 됨).
  자폭 필터는 `enemies.js` 안이라 원본 비교 테스트가 없다(수정 전 실행에서 비행 기절 확인).
- **다시 훑기 (2026-11-20, 공식 클라에서 확인)**: 두 시즌의 적 345종 전부를 두 클라(EN·CN, 규정 전용은 CN만) 프리팹에서 읽어 아군 쪽을 고르는
  선택자(`_targetSide` 2·3)의 `_targetMotion`과, 그 적이 쏘는 투사체 141개의 충돌 선택자를 모았다(EN·CN 값은 '가상적: 총'의 보이지 않는
  Combat 선택자 하나 말고 같음). 그리고 실제 시뮬에서 적마다 지상 벽 + 비행 아군을 옆에 두고 40초 돌려 비행 아군이 맞는지를 대조했다.
  - 고친 것: 10-06 조사 뒤에 들어온 규정의 적 가운데 모든 모드의 일반 공격 선택자가 1인 20종 — 포트브레이커, 블레이드헬멧 견습 기사단원 /
    '좌완의 기사' 타이터스 토폴라, 변이된 거대 바위 거미(α), 패스파인더 스나이퍼, 패스파인더 진지 파괴자 / 전달자(HeadShot 모드 1, 첫 모드는
    저지한 유닛만 침), 살카즈 후예 (개조) 보급차, 응집된 / 분산된 영혼의 잔해, 궤핵의 / 이형의 집양자, 바람을 듣는 사냥꾼, 가상적: 기계 /
    그림자 / 고치 — 를 `NO_AIR_KEYS`에 더함(같은 관리자 결정 「공식 클라이언트를 따라 막아」). 패스파인더 전달자 HeadShot의 「무장 해제가 안 걸린
    대상 먼저」 다시 고르기(`critic.js kitPfHerald`)도 비행을 뺀다 — 고르기 전에 거르지 않으면 비행을 골랐다가 우선도 49 재필터에 비어 쏘지 않았다.
    변형의 베이스 α의 특전술사 형태(ModeD 공격·Combat 선택자 1)는 비행을 치지 않는다(전에 추정으로 두었던 것을 클라로 정함, `leaders.js kitTranslator`).
  - 그대로(공식과 같음): 무덤지기 석상 비행 모드(키트가 이미 지상만), 자로 M2(`NO_AIR_FORMS`), 잔당 악단 드러머 aoeAttack(선택자 1은 바라볼
    대상, 피해는 버프 `enemy_ltndru[AOE]`의 AOEDamage가 모든 행동 방식), 패스파인더 진지 파괴자 포탄 3×3(`projectile_enemy_cansld` 충돌 3 —
    지상 대상 주변의 비행도 맞음).
  - **스킬·재능 대조** (2026-11-20 이어서, 공식 클라에서 확인 — 두 클라 프리팹): 아군 쪽 선택자 `_targetMotion` 1인 스킬·재능 전부와 충돌
    선택자 1인 적 투사체 전부를 키트와 맞췄다. 고친 것 넷(2026-11-21에 하나 더):
    - 살카즈 후예 처벌자 / 징벌자 `StunAttack`(`EnemyBlockerOrAdvancedSelector` 1): 둘레의 비행 아군도 기절시켰다 → 지상만(`reborn.js kitPunisher`).
    - 죄악의 키메라 / 모독의 키메라 `OrigAura`(`TargetValidator` 1): 비행 아군에게도 오라(SP 회복·피해)를 줬다 → 지상만(`special.js kitChimera`).
    - 액젓 추천자(`enemy_10044_wintun`) 통 장판(`projectile_enemy_wintun_range` `AuraHitBehaviour` 자기 편 1): 비행 적도 공격 속도·회피를
      받았다 → 지상 적만(`special.js`).
    - 알리스테어, 제국의 여광 [왕권 호령]: 스킬 선택자는 3이라 비행 아군도 대상이 되지만 십자를 치는 `projectile_enemy_vtlionk_s1`
      `HitBehaviour`는 1이고 대상은 `_alwaysHitTraceTargetInTheEnd`로 어쨌든 맞는다 → 십자 안의 비행 아군은 대상일 때만 맞음(`bosses.js kitLion`).
    - '데몬의 칼날'(`enemy_2048_smgrd`) 【국도】 (2026-11-21, 공식 클라에서 확인 — 재능 프리팹·버프 템플릿·전역 버프 프리팹): 재능 `BlackFog`의
      버프 `enemy_smgrd_t_blackfog`가 칸을 옮길 때마다 `CreateTileBindingGlobalBuff`로 전역 버프 `rogue_3_blackfog[random_tile]`
      (`SharedRandomTileGlobalBuff`, 대상 양쪽·모든 행동 방식)에 칸을 더한다. 선택자 `TileSelector`의 `_targetMotion` 1은 칸만 고르고 누구도
      거르지 않는다. 버프 `[g]rogue_3_blackfog`를 받는 것은 새로 덮인 칸에 선 캐릭터(`Tile.GetCharacter`; 뒤에 배치된 캐릭터는 뿌리 칸으로)와,
      0.3초마다 적 편 유닛(`UnitManager.enemies` — 편 2만 든다)뿐이다. 우리 편의 적 기록 유닛('염의 가호', “잠들지 않는 설산” 등: 편 1의
      `Enemy`)은 어느 쪽에도 들지 않아 공격 속도 감소도, 그 버프를 보는 `DamageUp`의 ×2.5(`CheckContainsBuff`)도 받지 않는다 → 키트가
      둘 다 뺀다(`leaders.js`, 전에는 비행하는 '염의 가호'가 둘 다 받았다). 비행 캐릭터는 받는다(탐침의 비행 아군, 위 sweep 목록).
      테스트: `test/content/enemies_bosses.test.js` 「【国度】 skips 炎佑」(고치기 전 코드에서 실패 확인).
      국도는 지나간 칸에 남는다(2026-11-21, 공식 클라에서 확인): `TryAddBindingTiles`는 새 3×3 가운데 `FilterTile`을 지나는 칸(배치 가능 칸
      `_buildableType` 3이고 아직 목록에 없는 칸)을 전투에 하나인 정적 목록 `s_targetTiles`(이 키의 전역 버프는 하나 — 보스가 여럿이어도 같이 씀)에 더하기만 한다.
      전역 버프를 떼는 `OnRemoved`는 `RemoveGlobalBuff`에서만 불리고, 그것을 부르는 곳은 다른 모드의 장치(샌드박스·룬·장비)뿐이다.
      캐릭터가 받은 `[g]rogue_3_blackfog`는 수명 INFINITY라 쓰러질 때까지 남는다(칸을 벗어나면 떼는 것은 0.3초 틱의 적 편 유닛뿐).
      그래서 아군은 보스가 떠난 뒤에도 공격 속도 감소를 지니고, `DamageUp` ×2.5도 보스가 어디 있든 그 버프를 지닌 대상에게 걸린다. 덮인 칸에
      다시 배치되면(보스가 쓰러진 뒤에도) 뿌리 칸으로 다시 받는다 → 키트는 전투의 칸 목록을 쌓고, 새로 든 칸의 아군과 그 칸에 배치되는
      아군에게 끝없는 버프를 준다(`leaders.js`; 전에는 지금 칸 둘레 3×3만 따라다녔다). 테스트: 「【国度】 stays on every tile it passed」(고치기
      전 코드에서 실패 확인).
      칸은 보스가 새 칸에 드는 그 틱에 더한다(2026-12-17, 공식 클라에서 확인): `Enemy.OnTick`이 매 프레임 이동 뒤 `_UpdateCurrentTile`로 칸을
      다시 보고, 칸이 바뀌면 `OnRootTileChanged` → 버프의 ON_OWNER_ROOT_TILE_CHANGED가 곧바로 돈다 → 키트는 매 틱 칸을 비교한다(전에는 0.5초
      틱이라 최대 0.5초 늦게 덮었다). 테스트: 「【国度】 grows the tick the boss crosses into a new tile」(고치기 전 코드에서 실패 확인).
      뒤에 배치되는 캐릭터(쓰러진 뒤 재배치·【移动】의 새 캐릭터)는 태어날 때 `BattleController.RegisterUnit`이 전역 버프마다 `TryAddBuff`를 불러
      `VerifyUnitTile`(뿌리 칸이 덮인 칸인지)로 받는다(2026-12-17, 공식 클라에서 확인; 【移动】은 아래 「【移动】과 전역 버프」).
      화면(2026-11-26, 공식 클라에서 확인): 전역 버프의 `_tileEffect` `enemy_smgrd_buff_03_range`가 새로 덮인 칸마다 떠서 전투 끝까지 남는다 →
      키트가 칸을 더할 때마다 fx `tileBind`(더한 칸만)를 내고 `Battle.fieldMeta` `tileBind`가 지금까지의 칸을 싣는다(docs/rules/fx.md 「적 이펙트
      바인딩」 칸 묶음 전역 버프의 칸 이펙트; 전에는 칸에 아무것도 안 그려졌다). 테스트: `test/render/smgrd-fog-fx.test.js`.
    - 그대로(공식과 같음): 가상적: 관 `KillOther`(현 `enemy_9022_acdumm`만 고름), 가상적: 기계 【홍류 공세】·튕김(이미 지상만), 가상적: 지느러미
      【이온 고리파】·뇌우(이미 지상만), 가상적: 군생 `Critical`(저지한 유닛만 — 2026-12-13부터 공격 칸에서 시전), '갑주를 꿰뚫는 탄환' `Boom`(키트가 쏘는 대상은
      오퍼레이터뿐, 도착 장판 `projectile_enemy_acstmr_s1`은 3; 날아가는 동안은 터지지 않는다 — 2026-11-21, 공식 클라에서 확인: 지상 캐릭터를
      고르는 `PhysicsRange` 선택자(반경 0.1)는 `Boom` 모드의 스킬 `Boom`에만 있고, 재능 버프 `enemy_acstmr[check]`는 0.01초마다
      `IfEnemyIsMovingBySelf`(`Enemy.isMovingBySelf`: 상태 기계가 이동 상태이고 멈춰 걸린 상태가 아님 — 투사체가 끄는 동안 참)이면
      `Default` 모드, 아니면 `Boom` 모드 + `TriggerEnemySkill Boom`이라 그 스킬은 도착 때만 붙는다. `Default` 모드의 전투 능력(대상에게 치고
      스스로 즉사, `killed` 장판 없음)은 막혔을 때만인데 이 적은 비행이라 막히지 않는다), '어벤져' `Rush`(`u.ground` — 비행 아군은 땅이 없음), 용맹한 팔라둘리스
      `rush`·`CollideChar`(이미 지상만), 결사의 부양자 `Warning`(감시탑이 없어 안 켜짐), '산크타의 긍지' `Roar`(이미 지상만), 미장착 칼날 등
      `Talents/2`(줍기는 오퍼레이터만), 제셀톤 `ArmorPiercing`(R 형태는 근접). 투사체 `ftzlc`·`snslime`·`bslime`·`lrboom`(`deathBoom` `noAir`)·
      `nsbomb`·`winbom`·`uareap_skill`·`krgrg`는 이미 지상만. 문드러진 응집 사도는 공격하지 않고(`NeverTrigger`), 비행을 치는 것은 그 소환물
      메마른 씨앗(`enemy_1269_nhfly`, Trigger 3·충돌체 없는 투사체가 대상을 침). 쥐서우 【상동】은 템플릿 `enemy_dyjsfg_t[aura]`의 `CreateBuffInRange`가
      `targetMotion` ALL.
    - 테스트: `test/content/enemy-flyer-skills.test.js` — 두 시즌 적 전부를 지상 벽 + 비행 아군 옆에서 40초(일반 공격은 지상으로 묶음) 돌려
      비행 아군에게 닿는 것은 공식 이유와 함께 목록에 있어야 하는 sweep(목록에 있는데 안 닿으면 실패), 탐침이 못 켜는 넷은 한 건씩.
      재발 방지: `test/content/enemy-flyer-skills.test.js`.
  - **우리 편 소환물(적 프리팹)이 비행 적을 치는 쪽** (2026-11-20 이어서, 공식 클라에서 확인 — CN·EN 프리팹, 버프 템플릿 `acloon_s_2`,
    `AbilityStandard.UpdateTargets`): 이 소환물들의 선택자는 `_targetSide` 2(상대 편 = 적)다.
    - 고친 것: 라이타니엔의 “한 파트”(`enemy_9026_acltm`)는 일반 공격(`Combat`·`Attack` 선택자)과 추적(`GroupTraceSelector`)이 모두 1인데,
      원거리라 비행 적을 쏘고 그쪽으로 걸어갔다 → 지상만. `bonds/walker.js spawnWalker`는 기록의 일반 공격이 비행을 고르는 소환물만 비행 적을 쏘고
      쫓게 한다 — “잠들지 않는 설산” 覆雪苏醒(`Giant` 모드 공격·추적 3)뿐(처음엔 손 플래그 `air`, 같은 날 자료로). “한 마디”(`enemy_9025_aclts`)는 근접(공격·추적 1)이라 그대로다.
      Sk1 두 번째 타격은 같은 대상에게라 따라서 지상만.
    - 그대로(공식과 같음): “잠들지 않는 설산” 覆雪坐定 공격·PowerAttack(1 — 키트가 이미 지상만), Switch2Snowy(1 — 저지할 수 있는 지상 적만),
      覆雪苏醒 탄의 범위(`projectile_enemy_acsgnt` `HitBehaviour` 1 — 이미 지상만), 【神迹之声】(`TargetValidator` 3 — 비행도 끌림).
      '염의 가호' 일반 공격·추적(3)은 비행도 친다. 【祛恶之焰】(`Skills/Skill_2`)의 자기 선택자는 지상만(1, `_postFilter` 15 HP_DES)이지만
      `_selectTargetSource` FROM_OWNER에 `_alwaysIncludeTarget`이라, 입력 대상(일반 공격 트리거가 고른 대상, 비행 포함)이 살아 있으면 그 하나가
      목록 끝을 대신한다(`UpdateTargets`: 입력 대상은 `Entity.get_alive`만 봄, `_maxNum` 1) — 고정 대상은 늘 일반 공격의 대상이고(PRTS
      「触发索敌和普通攻击相同」), 비행 적일 수 있다. 그 둘레 1초 피해(`acloon_s_2` `AOEDamage` `targetMotion` ALL)도 비행을 친다 — 키트 그대로.
    - 테스트: `test/content/bonds_act3.test.js` 「规程 莱塔尼亚 6: “一个乐部” neither shoots nor walks to a flying enemy…」(수정 전 코드에서 실패 확인),
      「规程 谢拉格 6: 覆雪苏醒 shoots ground and air…」. 재발 방지: 원인 제거 — 2026-11-20부터 소환물 기록의 `attackMotion`
      (아래 「손 목록 대신 자료」)을 `walker.js walkerHitsFly`가 읽는다.
  - 테스트: `test/local-patch.test.js` 「规程 sweep」(규정 시즌, 패치 없이 공중 허용 / 패치로 지상만)·「寻路者传令兵 (规程)」 두 개,
    `test/content/enemies_bosses.test.js` 변형의 베이스 α 시험의 특전술사 비행 줄.
  - **손 목록 대신 자료** (2026-11-20 이어서, 공식 클라에서 확인 — EN 프리팹, EN에 없는 규정 적은 CN): 위 두 조사의 손 목록
    (`NO_AIR_KEYS` 50여 종·자로의 `NO_AIR_FORMS`)과 걷는 소환물의 손 플래그 `air`를 지우고, 추출이 모드마다 일반 공격의 선택자를 읽는다.
    `tools/local-extract/enemy_projectiles.py` `attack_motion`: 모드(`_modes`)의 `UnitMode._attack` 능력이 고르는 대상은 그 능력의 `_selector`
    (`AbilityStandard.UpdateTargets`: 주인 둘레 또는 입력 대상 둘레)이고, `_alwaysIncludeTarget`이면 `_attackTrigger`가 찾은 입력 대상이 마지막 자리를
    차지한다 — 그래서 모드의 값 = 선택자의 `_targetMotion` ∪ (입력 대상을 넣으면) 트리거 선택자의 것. 트리거의 선택자는 그 GameObject의 첫 선택자
    컴포넌트(범위 상자·검사기는 건너뜀), 선택자 묶음(`_selectorGroup`·`_rangeSelectorsList`)은 합(`_passOnlyIfSatisfyAll`이면 곱), 트리거 묶음
    (`_triggers`)은 그 트리거들의 합(`_isOverrideSelector`면 그 선택자), `BlockedSelector`는 저지하는 유닛뿐이라 지상(1), NeverTrigger는 0, 상대
    편을 안 고르는 선택자(`_targetSide` 1)도 0. 모르는 꼴이면 추출이 멈춘다. `tools/build-data.mjs attackMotion`이 `data/enemies.json`에
    `attackMotion`(들어오는 모드 = 값이 있는 첫 모드의 값)과, 모드마다 다를 때만 `attackMotionModes`({모드: 값})를 쓴다 — 두 시즌 118종,
    다른 것은 주인공 진영 캐릭터(`Default` 1·`Shooting` 3, 사격 모드는 시뮬에 없음)와 “잠들지 않는 설산”(`Giant` 3·`SnowyMountain` 1) 둘.
    - 시뮬: `content/local-patch.js`가 스폰 때 값에 1이 아닌 비트가 빠진 적의 `profile.canTarget`을 키트 자신의 규칙과 겹쳐 감싸고(`targeting.js
      attackMotionOf` — 폼 이름을 대소문자 없이 모드와 맞추고, 없으면 들어오는 모드), 우선도 49 `beforeAttack` 재필터도 그 값으로 한다. 자로는 M1
      `_attack`이 NeverTrigger(저지한 유닛만 침)라 값이 M2의 1뿐 — 두 형태 모두 지상만(M1은 원래 비행을 못 쳐 동작 같음). 걷는 소환물은 자기 기록의
      값(`bonds/walker.js walkerHitsFly`)으로 비행 적을 쏘고 쫓고, 설산 覆雪坐定 프로필도 `SnowyMountain` 값에서.
    - 손 목록과 대조: 목록의 적은 모두 1로 나왔고, 목록 밖의 1인 적(무덤지기 석상 `Fly`, 살카즈 부패의 전차, 스컬슈레더·'툼스톤' `Ignite`, '거대하고
      못생긴 것', 부유의 표류체, 가상적: 골극, 갑주 칼날 둘, 변형의 베이스 α `ModeD`, '산크타의 눈', 군단 중형 화포, 서리를 품은 파울비스트 등과 근접 적)은 키트가 이미
      지상만이거나 저지한 유닛만 친다. 탐침(두 시즌 590개, 지상 벽 + 비행 아군 40초, 전후 비교)에서 달라진 것은 “한 파트”를 적으로 소환했을 때뿐
      (원래 우리 편 소환물 — 비행을 안 침, 공식 선택자 1).
    - 테스트: `test/local-patch.test.js` 「sweep」·「client-only」·「规程 sweep」(목록이 자료 값 1을 확인, 주인공 진영 캐릭터의 형태별 줄),
      `test/content/bonds_act3.test.js` 라이타니엔·설산. 재발 방지: 원인 제거 — 추출(`enemy_projectiles.py attack_motion`)이 읽고 새 시즌 적은
      `--season-new`로 같이 읽힌다.

## 전투 버그 수정 (2026-10-06 플레이 제보)
테스트: `test/local-patch-battle.test.js`(실제 대전 경로: Match 보드 → `m._normalOpts` → `buildBattleSpec` → `createBattleFromSpec`).
- **우타게(宴) S2가 S1처럼 보임**: 전투 계산은 맞다(실제 경로에서 스킬 0 = 分神, 스킬 1 = 배치 즉시 HP 50% 유실 + ATK, 표와 같음). 원인은 그림:
  모델에 번호 없는 `Skill_Start/Loop/End` 한 벌만 있어 `tools/assets/anim-roles.mjs`가 S2에도 그것을 줬고, S2가 켜진 15초 동안 S1 分神 자세(휴대폰)를
  틀었다. 근거(EN 클라이언트): `[uc]skills.ab` `skchr_utage_1`에만 애니 컴포넌트 `_default {Skill_Start, Skill_Loop, Skill_End}`, `skchr_utage_2`는
  애니 컴포넌트 없음(switch_mode 2); charpack S2 모드 공격 `_animKey "Attack"`, `_damageType 2`(법술). 수정: 새 파일 `tools/assets/anim-overrides.mjs`
  (`op:char_337_utage:` S2 → 공격 클립 `via: 'attack'`) + `tools/assets/spine.mjs` 연결 2줄, `data/assets.json`은 같은 결과로 宴 front/back과 hash만 갱신.
  참고: S2 blackboard `respawn_time 1`(클라이언트 `utage_s_2[respawn]`, 재배치 시간)은 키트에 없다 — 공식에서도 바뀌는 것이 없어서다(아래 「오퍼레이터 시점·차례 묶음 B」).
  - 후속 제보(S2에서 적을 저지하지 못함): 재현 안 됨. 실제 경로(정비 loadout 0/1/없음 = 상점 기본 S2, 일반·정예)에서 저지 수는 S2 중·후 모두 1, S1 分神 중에만 0.
    S2를 고르면 저지 테스트(大鲍勃)도 통과. m04에서 S2일 때 저지 0회였던 판은 적(灼热源石虫)이 앞 칸에서 그녀의 공격 + 지형 지속 피해로 먼저 죽어 닿지 않은 것이다.
    공식에도 S2는 저지 수를 바꾸지 않는다(skill_table·클라이언트 S2 모드). 화면에서는 S2 15초 동안 分神 자세(이번 그림 버그)였고, S2는 HP 50%를 잃고 회복이
    안 되어 일찍 쓰러질 수 있다 [추정: 제보의 원인].
- **스킬 클립·스킬 모드 번호 교정 (2026-10-07 관리자 제보; 비공개 조사 기록)**: S1이 클립 없는 공용 버프라
  클립 번호가 스킬 번호와 하나씩 밀린 모델. ① 머드락(泥岩) S2가 S3의 휴면 클립(`Skill_2_Begin` 웅크림)을 틀어 "모델이 왼쪽 아래로 내려갔다 돌아옴" →
  공식 S2는 `Skill_1`(`[uc]skills.ab` skchr_mudrok_2 공격 `_animKey "Skill_1"`), 시전이 그 클립을 한 번 튼다(2026-12-25부터 — 스킬 상태의
  시전이다, 아래 「스킬 프리팹의 대상 트리거」 자동 스킬; 그 전엔 다음 공격이 틀었다). `Skill_2_*`는 S3로(휴면 10초
  자체는 미구현 — `Skill_2_Idle`로 서 있음). ② 모스티마 S3가 S2의 채널 자세(`Skill_Loop`, 공격 이벤트 없음)에 서서 공격 모션이 없었다 → S2↔S3 교환
  (S3 = charpack 모드 1의 `Skill_2_Loop`/`Skill_2_Idle`). 둘 다 `tools/assets/anim-overrides.mjs`의 클립 객체 오버라이드. ③ 같은 원인으로 스킬 모드
  (효과음·이펙트)도 이름(`S2`)으로 찾아 모스티마 S3 전용 공격음 `p_atk_whitetimewand_s`·`mostma_skill_03_*` 이펙트가 S2에 붙어 있었다 →
  `char_modes.py`가 `[uc]skills.ab`의 switch_mode 버프 `mode` 값을 스킬별 `skillMode`로 뽑고, `shared/skill-modes.js skillModeIndex`는 다른 스킬의
  프리팹이 가진 모드를 이름으로 고르지 않으며 이름으로 못 찾으면 자기 프리팹 값을 쓴다(수정: 모스티마 S2·S3, 미즈키 S2·S3; 이름과 다른 나머지 하나 —
  新约能天使 S3 → `S2_Down` — 은 이름 규칙 유지). 호출부 `fxmap.js attackMode`, `skill-mode-sfx.mjs skillModes` 각 1줄. 테스트
  `test/local-patch-skill-clips.test.js`, `test/local-patch-audio.test.js`. 같은 꼴 후보 13건(bpipe S2·S3 뒤바뀜, gnosis S3, billro S2 등)은
  아직 하나씩 확인하지 않았다(비공개 조사 기록).
- **시빌라이트 에테르나(魔王) S3 HP 재분배**: 키트(`kits/ops/op-cetsyr.js`)가 재분배 대상에서 「다른 역할의 치료 대상이 되지 않음」(武者 우타게 등)·禁疗 아군을 뺐다 →
  그 아군은 HP가 그대로였다. PRTS 비고 「重新分配生命为计算攻击范围内所有友方单位的(当前生命值和/生命上限和)得到平均比例，随后平均分配友方单位生命值使得分配后
  各个友方单位的生命比例等于该平均比例」; EN 클라이언트 S3 모드 AuraHeal 능력(재분배 버프 `cetsyr_s_3[collect_hp_ratio]`/`[cal_hp_ratio]`를 붙이는 능력)의
  선택기 `ignoreHealFree: 1`. 재분배는 치료가 아니므로 범위 안 아군 전부(본인 포함)로 바꿨다(`// local patch` 1줄). [추론: `ignoreHealFree`의 의미는
  이름과 원본 tier5 키트(숨김 魔王, 필터 없음)로 판단.] 공식대로 S3 오라 회복(공격력 75%/초)이 커서 회복 가능한 아군끼리는 재분배가 잘 안 보인다.
- **은신 아군이 적 스플래시에 맞음**: 엔진은 이미 대칭이다 — 적의 범위 효과는 `targeting.js areaSelectable`(隐匿 제외, 원본 GitHub #97)로 고른다.
  `enemy_1500_skulsr`(碎骨) 수류탄으로 확인: 隐匿 이웃은 스플래시 0, 迷彩(위장) 이웃은 맞는다. 공식: PRTS 术语释义 迷彩 「不阻挡时不成为敌方普通攻击的目标
  （无法躲避溅射类攻击）」, 异常效果 迷彩 「所有光环类能力、以及涉及中点判定/格子判定的效果均不受迷彩制约」; 隐匿 「不阻挡时不成为敌方攻击的目标」. 화면은 迷彩도
  은신과 같은 반투명·`stealth` 아이콘(`public/js/render/style.js`)이라 구분이 안 된다 — 제보 오퍼레이터는 迷彩일 가능성이 크다 [추정]. 아군 隐匿: 伪装服(첫 피격 후),
  叙拉古 6, 伊内丝 S2, 排气格栅(연기) 타일. 아군 迷彩: 维什戴尔(선발, 그림자 근처), 寒芒克洛丝 S1, 忍冬 S3 후. 코드 변경 없음, 테스트로 고정.
  - 후속 제보(시라쿠사 6의 은신 오퍼레이터가 부패의 전사 계열에게 범위 피해로 쓰러짐): 살카즈 부패의 전사 = 萨卡兹枯朽战士(`enemy_1267_nhpbr`, `_2` 리더)는 쓰러질 때
    【污染秽蚀】 지대를 남긴다(스플래시가 아니라 지속 피해 지대). PRTS: 「【污染秽蚀】：范围内位于低地/高地的我方干员和召唤物每秒受到50/25点真实普通伤害（可对空，
    无视无法选择、迷彩；同名效果不叠加）」 — 隐匿은 无法选择의 하나라서 공식으로 맞는다(`enemies.js pollution` `ignoreSelect`). 부패의 전차(`enemy_1272_nhtank`)의
    秽蚀轰击 지대도 같다. 叙拉古 6은 隐匿(`bonds/nation/siracusa.js` `flags.stealth`, 迷彩 아님)이고 배치 후 공속 버프와 같은 시간만 지속된다. 아군 隐匿은 저지해도
    풀리지 않고, 저지당한 적 하나만 그 오퍼를 공격한다(PRTS 「敌人会在自身被干员阻挡情况下强行无视对方可选性发动攻击」). 코드 변경 없음, 테스트로 고정.
- **炎佑가 지상 유닛처럼 타일을 차지함 (2026-10-08 관리자 제보)**: 炎 6명 맹약의 「炎佑」(`enemy_9012_acloon`, 키트가 `motion 'FLY'`)는
  비행 유닛인데 `Battle._deploy`가 생성 칸을 `_occ`에 넣어, 날아간 뒤에도 그 칸이 막혀 있었다(배치·소환·재배치·쓰러진 오퍼 복귀 대기).
  화면도 지상 유닛처럼 배치 방향 링·화살표를 그렸다. 수정: `_deploy`·`relocate`는 `motion === 'FLY'` 아군을 `_occ`에 넣지 않고 그 칸의 점유도
  따지지 않는다; `render/units.js`는 비행 아군에 방향 표시를 그리지 않는다. 테스트: `test/content/playtest4_summons.test.js`(생성 칸이 비어 있고
  지상 유닛이 그 칸에 설 수 있음), `test/ui/unitFacing.test.js`, `test/helpers/battleHarness.js checkInvariants`(비행 아군은 어느 칸도 차지하지 않음).
  - **공중 판정 (2026-10-08 후속, 관리자 제보)**: ① 비행 아군은 `unit.ground = false`
    (`_deploy`·`relocate`, 맵 카드 플랫폼 훅 `devices.js`는 비행 아군을 건너뜀). ② 炎佑가 날아가도 `tileR/tileC`가 생성 칸에 남아 적의 격자 판정
    (`alliesInTiles` 등 칸 기준 선택)이 엉뚱한 칸에서 炎佑를 잡았다 → 이동할 때마다 `tileR/tileC` = 지금 아래 칸(반올림, 점유는 안 함).
    ③ EN 클라이언트로 확인한 적 능력별 규칙(UnityPy로 `battle/enm_pfb_*.ab`·`[uc]projectiles.ab`, 버프 템플릿은 CN `buff_template_data.json`):

| 능력 | 클라이언트 | PRTS | 비행 아군 | 시뮬 |
|---|---|---|---|---|
| 【污染秽蚀】 `nhpbr`·`nhtank` | 투사체 충돌 `targetMotion 3`; 버프 `polluted_area` = `IfElse(CheckHeightTypeOfCharacterRootTile LOWLAND)` → `polluted_damage_low` / `_high`, 이동 방식 검사 없음 | 「位于低地/高地的…50/25…（可对空…）」 | 맞는다, 값은 **아래 칸 높이**로(저지대 50) | `pollution`: 비행이면 아래 칸 `isLow`(플랫폼 칸은 고지대 [추정]), 아니면 `ground` — 수정 |
| 리드 `enemy_1539_reid` 【冲锋】 | `Rush/Selector` `_targetMotion 1` | 「…距离自身最近的我方单位」 | 대상 아님 | `u.ground` 필터 — `ground=false`로 맞음 |
| 假想敌：铳 `enemy_9017_achunt` 【最终之罚】 | `TraceEnemy` `_targetMotion 1`, `tileOptions heightType 0`(저지대); 돌진 접촉 피해 `targetMotion 3`; 시전 선택기 `Skills/1` `targetMotion 3` | 「位于低地且防御力最高…（不会选择飞行单位…）」「（包括飞行单位）」 | 추적 대상 아님(비행 유닛뿐이면 시전만 하고 돌진 없음, 2026-10-18), 접촉 피해는 맞음 | `groundTargets`·`areaAllies` — 맞음 |
| 부패의 전차 `nhtank` 일반 공격·秽蚀轰击 | Trigger `_targetMotion 1` + `_heightType 0` | 「只攻击位于低地的我方单位，且不会攻击飞行单位」 | 대상 아님 | `canTarget` `ground && !isFlying` — 맞음 |

    일반 규칙: 선택자는 공중(`targetMotion`)과 칸 높이(`heightType`)를 따로 거르고, 높이를 거르는 선택자는 전부 `targetMotion 1`이라 비행은 늘 빠진다.
    버프 템플릿은 자기 칸 높이만 본다(비행 여부 무관) — 비행 아군은 아래 칸으로 판정 — 공식 클라 `Enemy.get_rootTile` = `m_currentTile`(지금 서 있는 칸), 炎佑는 Enemy 클래스
    (`Character.get_rootTile`은 배치 칸; `Nodes.CheckHeightTypeOfCharacterRootTile.Execute`가 rootTile의 `heightType`을 읽음).
    아군 쪽 `ground` 사용처(隐德来希 S2, 赫默 재능 치료 배율, 焰影苇草 S2 순서)는 炎佑를 원래 고르지 않는다(孤立·禁疗·오퍼레이터만).
    테스트: `playtest4_summons.test.js` 「炎佑 is an air unit」(ground false, 칸이 위치를 따라감, 격자 범위), 「【污染秽蚀】 on 炎佑」(m02, 저지대 50).
- **비행 유닛 높이 (2026-10-08 관리자 제보)**: 0.2.0 병합 전에는
  `FLY_HOVER`가 0.32칸이었다. upstream `66ae86b9`(PR #211 by @xcdoge, 연구 `docs/research/12-flying-visuals-official.md`,
  아래 모델 보정 때 함께 가져옴)를 골라 이식: 공식 클라이언트의 비행 오프셋은 모델과 무관한 상수 `Vector3(0, 0.35, 0)`(캐릭터 공간, 단위 0.27) ≈ **1.3칸**, 공식 스크린샷
  실측 1.2~1.4칸. `render/units.js FLY_HOVER = 1.3`; 몸체·HP 바·데미지 숫자·이펙트 기준점은 `hover`를 따라 올라가고 그림자는 땅에 남는다(이미
  그렇게 되어 있었음). 炎佑도 같은 높이. 테스트: `test/render/unitview.test.js`(upstream 3개 + 炎佑).
  - 모델 보정 2개도 이식 (2026-10-08 관리자 요청 「모델 보정 두 개도 이식해줘」, 같은 upstream 커밋): 帝国炮火先兆者·帝国炮火中枢先兆者는 세로
    1.263배(`modelScaleY`), 木制瑞印은 좌우 반전(`mirrorX`). EN 클라이언트로 다시 확인(`tools/local-extract/enemy_model_offsets.py`, upstream에서 가져옴):
    `Graphic` 스케일 (0.19, 0.24, 0.24) → sy/sx 1.263, 木制瑞印 (−0.4, 0.4, 0.24) → 반전; 비교용 妖怪 (0.2, 0.2, 0.2). `tools/build-data.mjs`
    `MODEL_STRETCH_Y`·`MIRRORED_PREFABS`(2026-12-14부터 손 표 대신 추출 `skeletons` — rules/render.md 「유닛 모델 크기」) → `data/enemies.json`(오프라인 재생성 — 바뀐 것은 이 3개 레코드뿐, 다른 data 파일은 바이트 동일),
    `render/units.js` `enemyModelScaleY`(골격 Y 스케일·HP 바 높이·임포스터), 반전은 `flip`에 곱함. 053283a1의 `UNIT.modelScale` 0.0027·
    `TOKEN_MODEL_K`는 그대로(보정은 그 위의 비율). 연구 문서 `docs/research/12-flying-visuals-official.md`도 가져옴. 테스트
    `test/render/playtest6-enemies.test.js`(upstream 그대로, 수정 전 렌더러로 2개 실패 확인).

## 스킬 범위 발동 — 관리자 결정 2026-10-11 확정 (클라 `AutoChessBattleTrigger` 그대로)
- 규칙(관리자 결정 2026-10-11 「공식대로」, **확정**): MANUAL 스킬의 자동 시전은 클라 위수협약 자동 조작을 그대로 따른다.
  0.2 s마다(`AutoTrigger` → `WaitForFixedSeconds(0.2)`, `constants.js AUTO_TRIGGER_INTERVAL`) 한 번 캐릭터를 돈다
  (`_TryTriggerAvailableSkills`): 블록이 남은 캐릭터는 1 줄이고 건너뛰고, 처음으로 시전한 캐릭터에 `BLOCK_SKILL_TICK` 10틱 블록을 걸고
  그 패스를 끝낸다 → 한 패스에 전투 전체에서 자동 시전 하나, 같은 캐릭터는 11번째 패스(≈ 2.2 s)에 다시 검사. AUTO 스킬은 자동 조작을 타지 않는다
  (`_DoDefaultCheck`: `skillType` MANUAL만) — 스킬 자신의 트리거로 켜진다.
- 기본 전략(`_DefaultTriggerSkill`): 스킬 레벨에 **rangeId가 있으면** 그 칸을 캐릭터 방향으로 돌린 상자 안에 선택 가능한 적(지상·공중, `m_findEnemyTargetOptions`
  `targetMotion` 3 = ALL)이 하나라도 있으면, **없으면** 캐릭터가 공격·저지 상태(`isInAttackState || isInCombatState`)이면 그 자리에서 `UseSkill`.
  상자에 사거리 연장은 더하지 않는다(`LitePhysicsUtil.FindTargetsInBox`). 치유 스킬도 rangeId 갈래는 **적**을 센다(같은 옵션). 데이터:
  `tools/build-data.mjs resolveTrigger` — MANUAL + rangeId → `{ rule: 'DEFAULT', customRangeGrid: rangeGrid }`; 엔진 `server/sim/skills.js autoTrigger`·`_autoDefault`,
  `server/sim/battle/lifecycle.js _autoTriggerPass`.
- rangeId 없는 갈래의 「공격·저지 상태」(2026-12-13, 공식 클라에서 확인: `AttackState.OnTick`·`_NextAttackOrExit`·`_StartAttack`과 그 끝 콜백): 상태는 휘두름이
  시작될 때(IDLE에서 대상을 찾아 들어가고 공격이 준비돼 시전될 때 — 준비가 안 됐으면 `OnEnter`가 곧바로 IDLE로 돌려보냄) 켜지고, 공격이 준비된 판정에서 대상이 없고
  마지막 휘두름 끝 + `_escapeTime`이 지났을 때 IDLE로 꺼진다; 그사이 쿨다운 동안은 대상이 없어져도 ATTACK에 남는다. 저지 능력이 있는 모드는 막은 적이 생기면
  쿨다운과 상관없이 COMBAT. BORN·Skill 상태·기절 같은 이상 상태는 그 상태가 아니다. 그래서 이 갈래는 배치 뒤 BORN 1초에도, 쿨다운을 기다리며 IDLE에 있을 때도
  (적이 범위에 있어도) 켜지지 않고, 대상이 쓰러진 뒤 다음 공격 차례까지는 적이 없어도 켜지며, 공격 트리거가 적 말고 다른 것을 찾는 오퍼레이터는 그것만으로도
  켜진다 — 하루카(`char_4202_haruka`) S1·S2는 거품 없는 아군만 있어도(모드 `_attackTrigger` = 적 선택기 OR `haruka_t_1` 없는 아군 선택기 — 거품 주기가 그 공격),
  토가와 사키코(`char_4182_oblvns`) S1·S2는 적이 없어도(적 선택기 OR `AlwaysTrigger` — 지속 공격 음표), 스노우헌터(`char_4211_snhunt`)는 장전하는 동안에도(아래
  「사냥꾼 장전」 — 탄이 0이고 적이 있을 때 S2가 이 갈래로 시전, 전에는 키트가 매 틱 따로 시전). 스노우헌터 S2는 적이 없으면 시전되지
  않는다(아래 대상 없는 시전). 엔진: `ai.js`의 유닛 `atkSpell`(휘두름·`startTurn`·대체 시전이 켜고
  `endSpell`과 BORN·Skill 상태·기절·공격 불가가 끔)을 `skills.js _autoDefault`가 읽는다. 키트 시험 범위(`addTriggerRange`)는
  rangeId 갈래와 SEARCH·TAKE_DAMAGE에서만 센다 — 그 범위의 적을 치는 유닛은 공격 상태라 따로 셀 일이 없다. 전에는 「초기 범위에 공격할 대상이 있음」(`_defaultCondition`)으로
  어림잡아 BORN·IDLE에도 켜졌고 하루카·사키코는 적이 있어야 켜졌다(golden 이동은 그 커밋). 적 없이 차례를 잡는 공격 묶음의 다른 자식(하루카 `ShieldOnly`, 사키코
  `RangedAlways`)은 엔진의 공격 판정 안에서 나간다(2026-12-13, 공식 클라에서 확인: 공격 묶음 `AbilitySelectableGroup`의 트리거가 OR이고 `_NextAttackOrExit`가 그
  트리거로 같은 판정에서 다음 공격): 대상이 없을 때 프로필 `noTargetTurn`이 그 차례를 `ai.js startTurn`으로 시작하므로 상태가 꺼지지 않는다 — 적(사키코)·치료 대상(하루카
  스킬 중)이 있으면 일반 공격이 먼저. 하루카 `ShieldOnly`는 모드의 공격 클립(`_animKey` Attack·Skill_Loop·Skill_2_loop·Skill_3_Loop_A, `_maxAnimScale` 1)을 휘두르고
  그 OnAttack에 재능 능력이 거품 대상을 고르며(`_selectTargetTiming` 1, `_allowNoTarget`이라 그때 없으면 쿨다운은 그대로) — 그 시작은
  일반 공격처럼 'swing'(9번째 칸 `ShieldOnly`)이라 화면은 모드의 공격 역할 클립을 휘두르고 소리는 그 자식의 START를 휘두름 시작에 낸다
  (`AbstractAnimatedAbility.OnCastStart`; 전에는 휘두름 없이 거품만 그리고 START가 거품 때 났다). `_faceToTarget`의 입력 대상은 모드의 공격
  트리거 `GroupTrigger`(ANY: 대상을 찾은 첫 자식 트리거의 대상 — 2026-12-13, 공식 클라에서 확인 `GroupTrigger.Search`·`get_target`)라 거품 선택기의
  첫째다(그녀 자신이면 돌지 않음). 사키코 `RangedAlways`는 `_animKey`가 없어
  공격 간격 끝에 음표를 쏜다(아래 「일반 공격 타이밍」 클립을 틀지 않는 능력 — 그 능력이 시작에 `Idle`을 틀고 사키코의 Idle 클립에는 OnAttack이 없음; 화면도 그 음표에
  클립을 틀지 않는다 — `render.md` 「스킬 중 공격 클립」 Default 모드의 클립 없는 공격). 그 전엔 두 키트가
  자동 시전 패스 뒤 `tick` 훅에서 공격이 준비된 순간 곧바로 거품·음표를 내고 상태를 켜(`kitAttackState`), 준비된 틱이 패스와 겹치면 그 패스는 상태가 꺼진 것으로 봤다.
  재발 방지: `test/sim/auto-attack-state.test.js`, `test/content/op_haruka.test.js`(T1 — 거품 휘두름의 'swing').
- 대상 없는 시전(2026-12-13, 공식 클라에서 확인: `CastSkill.UseSkill`·`DoCast`, `AbilityStandard.CastDirectly`, `AbilitySequenceGroup`·`AbilityParallelGroup`·
  `AbilityFirstSucceedGroup`·`AbilitySelectableGroup`의 `CastDirectly`, `AbilitySelectableGroup.AbilityConfigs.TryCastDirectly`, `ActiveBuffAbility.allowNoTarget`,
  `ExtraAbilities.OnEvent`, `SkillState._StartSkill`·`_DoStartSkill`): `_trigger`가 없는 CastSkill은 스킬 능력을 `CastDirectly`로 시전하고 그것이 성공해야 SP를 쓴다. 능력이
  `_selectTargetTiming` 0·2(시전 때 대상을 고름)이고 `_allowNoTarget`이 아니면 `UpdateTargets`가 제 선택기(주인 자리, 범위 상자 = 스킬 rangeId, 없으면 유닛 범위)로
  대상을 하나라도 찾아야 성공이다; 뿌리가 순서 묶음이면 첫 자식, 병렬 묶음이면 준비된 자식 하나라도 성공하면 성공, 첫 성공 묶음(이네스 S3)도 준비된 자식을 차례로
  시도해 하나가 성공하면 성공. 선택 묶음은 설정을 차례로(`_selectAbilitySequentially`면 지금 차례의 것만) `TryCastDirectly` — 자식이 준비됐고(`_alwaysUseTrigger`면
  제 트리거도 대상을 찾아야) 자식의 `CastDirectly`가 성공한 첫 설정을 시전 — 하니 모든 설정이 실패해야 실패다(풀에서 `_trigger` 없는 선택 묶음 뿌리는 토가와 사키코 S1
  하나, 두 자식 모두 `_selectTargetTiming` 1·`_allowNoTarget`이라 거절 없음). 버프 능력 뿌리(`ActiveBuffAbility`)는 `allowNoTarget`이 늘 참이라 거절하지 않는다; 그 곁의
  `ExtraAbilities`는 묶음이 아니라 뿌리 능력이 붙을 때 제 `_abilities`를 주인에게 붙이고 뗄 때 떼기만 한다(시전하지 않음 — 실버애쉬 더 레인프로스트 S3, 안젤리나 더
  멜로우 위시 S3 등 아홉). 실패하면 SP는 그대로이고, `_switchToState` 1
  시전은 `UseSkill`이 이미 Skill 상태로 바꾸고 참을 돌려줬으므로 자동 패스가 시전으로 세어 그 패스가 끝나고 10패스 막히며, Skill 상태의 시작이 실패해 곧바로 IDLE
  (휘두름이 끊기고 공격 상태가 꺼짐); `_switchToState` 0 시전은 거절되고 패스는 다음 캐릭터로. rangeId 없는 갈래는 대상이 쓰러진 뒤에도 공격 상태에서 켜지므로
  여기서 갈린다 — 풀에서 걸리는 스킬: 파죰카 S2, W S1·S3, 노시스 S2, 레온하르트 S2, 루멘 S2(다친 아군 — 아군 선택기 `_postFilter` 3 HP_RATIO_NOT_FULL_ASC,
  가득 찬 아군을 뺌), 네크라스 S2, 파인콘 S1, 클리프하트 S2, 스노우헌터 S2, 인포서 S2(두 자식 모두 지상 적만, 막은 적 포함 — 키트도 공중 적을
  고르지 않음), 벤델라 S2·와파린 S2(자기를 늘 찾음); 규정에만 있는 메테오라이트 S2, 시데로카 S1(자기를 늘 찾음). 데이터: `tools/local-extract/skill_cast.py need_entry` → `cast.need`(선택기를 `trig` 꼴로) → `skills.js
  autoTrigger`·`_needFound`(묶음 종류는 `group_kind` — 모르는 묶음이면 추출이 멈추고, 설정 자기 트리거·차례 고르기가 거절할 수 있으면 `build-data.mjs`가 멈춤). 전에는 이 거절이 스노우헌터 S2 키트 `castCheck`뿐이었다.
  규정 자료(`data/seasons/act3autochess/`)는 한동안 `cast.need` 없이 남아 규정에서는 이 스킬들이 대상 없이 시전됐다(기본 시즌 `data/`만 다시 만듦) — 이제 시즌마다 자료가 생성기와 같은지 본다.
  재발 방지: `test/sim/hunter-reload.test.js`(시즌마다), `test/sim/auto-attack-state.test.js`, `test/data.test.js`(시즌마다 오프라인 재생성이 커밋된 자료와 같음).
- TAKE_DAMAGE(12): 배치 때 버프 `autochess_trigger_skill[on_take_damage]`(`_OnUnitBorn`, 형 12일 때 `AddBuffById`)가 피격 순간 스킬을 켠다
  → 엔진 `onDamaged`가 그 자리에서 시전(패스를 기다리지 않음). 그리고 클라 패스는 12를 SEARCH(2)와 같은
  갈래(`_DoDefaultCheck` + `_TrySearchTarget`)로 보낸다. `_TrySearchTarget`은 스킬이 아니라 캐릭터의 **공격 트리거**를 묻는다:
  `Character.attackTrigger`(대체 공격 `IReplacement` 반영)의 `TargetTrigger.Search(false)`가 참이면 시전, 공격 트리거가 없거나 `NeverTrigger`면
  `rangeToShow`의 `TargetSelector.FindTargets`가 하나라도 찾으면 시전. 그래서 TAKE_DAMAGE 스킬은 피격 **또는** 공격할 적(초기 범위 안·저지 중)이 있으면
  0.2 s 패스에서 켜진다 — 엔진 `autoTrigger`: `hurt || _defaultCondition()`(SEARCH와 같은 조건). 이전(2026-10-11 sim6)은 피격만 [추정]이었다.
  핫픽스(DefinedFix.lua en/zh)에 `AutoChessBattleTrigger` 없음. 결과: 근접 重装은 적을 저지하면 맞기 전에 시전(瑕光·蛇屠箱 S1 등),
  중장 편차(深巡·雷蛇·号角·灰毫 → DEFAULT, 余 S2 → SKILL_RANGE, 补位·자선 중장 → DEFAULT)는 2026-10-28 관리자 결정으로 없앴다 — 아래
  「중장 스킬 공식 TAKE_DAMAGE」.
- 패스 순서와 협동 필드(2026-10-29 공식 클라에서 확인): 트리거는 전투당 하나이고 `BattleController.unitManager.characters`(`UnorderedArray`)를
  편을 가리지 않고 돈다 → 联防·협동의 공용 필드는 모든 플레이어의 유닛이 한 패스. 순서는 그 목록 순서 — 배치할 때 끝에 붙고, 빠지는 유닛 자리에는
  마지막 유닛이 옮겨 온다(`UnorderedArray.Remove`). 엔진 `Battle._chars`(`_deploy`가 붙이고 `_remove`가 같은 방식으로 뺌). 패스 중 캐릭터 수는
  시작 때 값으로 돈다. 나머지 갈래(`_TryTriggerSkill`): 1 ALWAYS·2 SEARCH·12 TAKE_DAMAGE·5–9·기본 모두 `_DoDefaultCheck`(MANUAL만) 뒤 조건, 성공은
  `UseSkill`이 참일 때만(실패하면 패스는 다음 캐릭터로).
- 배치 직후(BORN) — 전투 시작 블록 없음(2026-10-29 공식 클라에서 확인, 관리자 요청으로 卫戍协议와 일반 스테이지 차이도 확인): `StartBattle`은
  `m_blockSkillTicker`를 비우기만 하고, 블록은 시전에 성공했을 때만 걸린다. `_OnUnitBorn`은 TAKE_DAMAGE(12)에 버프만 붙인다. 대신 모든 모드 공용인
  `Character.States.BornState`가 배치마다 Born 클립 시간(`PlayBornAnimationAndEffect`; `Consts.CHARACTER_BORN_TIME` 1)을 세고, `CastSkill.UseSkill`은
  주인이 BORN이면 거절한다 — 단 프리팹 표시가 꺼진 스킬만(상태 전환 시전 `_switchToState` 1은 `_canSwitchDuringBorn`, 그 밖은 `_canCastDuringBorn`).
  卫戍协议 배치(`_AutoDeploy` →
  `Deck.SpawnCharacterOrToken(spawnManually: true)`)는 BORN을 건너뛰지 않는다 — 건너뛰는 것은 미리 놓인 유닛(`m_isBuiltPredefined`)이 전투
  재생 전일 때뿐이고, `m_overrideBornTime`은 `ResetBornAnimationAndEffect`만 쓴다. 卫戍协议 스킬 프리팹 전부(2026-10-29 공식 클라에서 확인,
  `tools/local-extract/skill_cast.py` `born`): `CastSkill` 계열 229개 가운데 표시가 꺼진 것은 상태 전환 시전 5개뿐 — 비르투오사 S1 '골든 엑스터시'
  (`skchr_cello_1`), 시빌라이트 에테르나 S2 아득한 미래(`skchr_cetsyr_2`), 노시스 S2 영도 폭발(`skchr_gnosis_2`), 위셔델 S2 가득한 복수심·S3 작열하는
  여명(`skchr_wisdel_2`·`_3`). 나머지 `CastSkill`은 두 표시가 다 켜져 있고, 다른 스킬 클래스(`ReplacementSkill`·`ToggleSkill`·`AppearSkill`·
  `AttachOrDetachSkill`)의 `UseSkill`은 BORN을 보지 않는다. 자동 조작 쪽(`_DoDefaultCheck` → `IsAvailable`·`get_isAffecting`·`get_canCastCheck`,
  `ownerCanUseSkill`)에도 BORN 검사는 없다. 그래서 전투 시작·재배치·소환 모두, 그 5개만 배치 뒤 `BORN_TIME` 1 s 동안 안 켜지고 패스는 다음 캐릭터로
  넘어가며(엔진 데이터 `cast.bornWait`, `skills.js _born`; TAKE_DAMAGE 피격 시전도), 다른 스킬은 첫 패스에 켜진다. 상태 전환 시전은
  `Character.SwitchToSkillState`가 상태 기계를 SKILL로 바꾸므로 BORN을 끝낸다(`SkillState`는 끝나면 IDLE) — 엔진은 그 시전 때 `bornUntil`을 지금으로
  당긴다. 다음 공격 대체형(`ReplacementSkill`)은 BORN 동안 켜져도 그 공격이 BORN 뒤에 나간다. 첫 패스는 0.2 s(코루틴이 먼저 기다림)이고 같은
  패스에서 배치(`_TryDeployAvailableCharacter`, 한 패스에 하나) 다음 시전 검사. PRTS 「作战开始时部署的单位将进入冷却」는 이 BORN이다.
  공식 클라에서 확인(2026-11-07): `PlayBornAnimationAndEffect`는 `_useRealBornTimeFromAnim`이 꺼졌으면 Born 클립을 제 길이의 속도로 틀고, 남은 시간은 재생 함수가 돌려주는 클립 길이 ÷ 속도라 1초다. 켜졌으면 속도 1로 클립 길이만큼이다: 풀의 오퍼레이터(울피아누스·스카디 더 커럽팅 하트·시빌라이트 에테르나·벨로네)는 클립이 1초라 같고, 소환물은 `attackAnim.born`(`token_10012_rosmon_shield` 0.133초·`token_10008_cqbw_box` 0.5초·`token_10015_dusk_drgn` 0.667초 등, `battle/deploy.js`). 공격 기록이 없는 소환물은 공격을 안 하므로 값이 쓰이지 않는다. Born 클립이 없는 모델은 등장 상태가 없다(2026-11-07, 공식 클라에서 확인): `PlayBornAnimationAndEffect`가 `GetAnimationTime` 거짓일 때 `noBornAnimationFallBack`을 바로 부르고, 그것이 `BornState`의 `_OnLocate`라 그 자리에서 IDLE로 간다(`attackAnim.born` 0). 공격하는 소환물 중에는 사일런스의 의료 드론(`token_10000_silent_healrb`, 키 표에 `Born`이 없음)뿐이다. 2026-10-29 같은 날 이 조사 전에는
  모든 수동 스킬이 BORN 동안 기다렸다. BORN 동안은 공격도 시작하지 않는다 — `BornState.OnTick`은
  시간이 다 되어야 IDLE로 넘기고 공격은 IDLE부터라서(2026-10-29 공식 클라에서 확인): 엔진 `ai.js updateAlly`가 `bornUntil` 전에는 휘두름을 시작하지
  않고, 공격 쿨다운은 그동안에도 돈다(배치 때 0이라 BORN이 끝나는 틱에 첫 휘두름). 저지는 건드리지 않음. 2026-10-29 전에는 전투 시작 배치만 2 s 블록이었고
  BORN 동안에도 공격했다.
- 특수 형(2026-10-29 공식 클라에서 확인): GDGLOW_SKILL_2(9, 荒芜拉普兰德·纯烬艾雅法拉 S3) = `_GdglowSearchEnemy` → `UnitManager.enemyCnt > 0`
  — 필드에 적이 하나라도 있으면(선택 가능 여부·은신·공중 무관), 아군 갈래 없음(전에는 선택 가능한 적, 치유 스킬은 다친 아군). CUSTOM_RANGE_SEARCH_ENEMY(7)
  = `_TrySearchWithCustomRange_FindEnemy` → `act2autochess skillRangeDict`의 스킬 범위를 캐릭터 방향으로 돌린 상자 안 적(지상·공중, 같은 `mapLayer`) —
  기존 구현 그대로, 사전에 없는 스킬은 효과 중이 아니면 바로 시전(데이터 10개는 모두 사전에 있음). 「캐릭터 방향」은 배치 방향이다(2026-11-17, 공식 클라에서 확인):
  상자는 `Entity.direction`(`m_direction`)으로 돌리는데, 오퍼레이터가 공격 대상·막은 적 쪽으로 몸을 돌리는 `Entity.FaceTo`는 `m_faceTo`만 바꾸고
  `Character`는 `OnFaceChanged`로 몸 방향을 바꾸지 않는다(그렇게 하는 것은 `Enemy`). 막은 적을 따로 세는 갈래도 없다. 그래서 등 뒤 칸에서 막힌 적은
  이 스킬을 켜지 않는다 — 순찰 경로의 보스가 지마 더 레이징 타이드 옆을 지나 꺾어 들어와 등 뒤 칸에서 막히면, 보스를 막고 있어도 S3 「거침없는 기세」가
  안 켜지는 것은 공식과 같다(#16: 걸어와 닿은 적은 닿은 자리에 붙잡혀 그 칸에 남는다 — 아래 「저지된 적의 자리」). `_FindAlly`(8)는 다치고 치유 가능한 아군 — 쓰는 행 없음.
  MLYSS_WTRMAN(3, 缪尔赛思 모든 스킬) = 본인은 `_DoDefaultCheck` 뒤 공격·저지 상태(`isInAttackState || isInCombatState`)면 시전 — 스킬 범위도 流形 범위도
  안 본다(전에는 流形 범위 안 적도 조건이던 추정). 유동체(流形, 토큰) 갈래는 다르다(2026-10-29 공식 클라에서 확인, 엔진 `content/tokens.js`
  유동체 스킬의 `autoTrigger` → `skills.js autoTrigger`): 스킬이 아직 안 켜졌으면 `_DoDefaultCheck` 뒤 조건 없이 `UseSkill`(SP가 차고 BORN이 끝난 첫 패스),
  켜져 있는데 변신 버프(`mlyssWtrmanTransformBuff`)가 없으면 복사 — `_TryUsingMlyssWtrmanSkill`이 대상 카드의 더미를 유동체 칸에 짓는다
  (`Tile.OnEntityWillBuild`; 공식에서 대기 중인 오퍼레이터를 켜진 유동체 위로 끌어다 놓는 것과 같은 길). 복사도 시전으로 세므로 복사는 시전보다 블록
  (10패스 = 2 s) 뒤에 온다(전에는 스킬이 켜지는 순간 복사). 복사 대상 = `_GetMlyssCopiedTargetInstId`: 정비 말(`battleChessInsts`의 캐릭터 — 필드에
  있든 쓰러졌든, 뮤엘시스 자신도, 공용 필드면 모든 플레이어의 말 — 클라는 플레이어를 거르지 않는다) 중 정비 칸(`ChessInst.pos`, 엔진 `homeR`/`homeC`)이
  `_GetMlyssTokenToGridPosPriority` 최소인 것, 같으면 `battleChessInsts`의 앞(아래 순서 — 전투 준비에 한 번 정렬하므로 기습 착지로 판 위치가 바뀌어도 처음 칸 `prepR`/`prepC` 순):
  우선순위 = |x| + |y|, x = 유동체 행 − 대상 행이 0 이하면 그 값, 아니면 대상 행 + 맵 높이; y = (열도 같은 식, 맵 너비) × 맵 높이 — 유동체의 위·오른쪽
  칸이 먼저, 아래·왼쪽은 가장자리부터 센다. 고른 대상은 유동체 칸마다 전투 내내 고정(`mlyssCopiedChessUid2CopiedChessInstId`: 그 칸에 다시 선 유동체도
  같은 대상). 전에는 필드에 서 있는 가장 가까운 아군(뮤엘시스 제외)이었고 없으면 기다렸다. 클라는 시전 뒤 다음 패스의 자동 배치를 건너뛰지만
  (`m_disableDeployNextFrame`) 이 엔진에서 패스 안 배치는 왕의 바둑돌뿐이라 막지 않는다. 더미를 받는 유동체 스킬 버프(`buff_template_data`
  `mlyss_wtrman_s_begin`의 ON_ENTITY_WILL_OVERLAP)는 그 카드의 스냅숏(`_useCardSnapshot`)에서 생명·공격·방어·마법 저항(비율)과 저지 수·공격 간격을 옮기고
  누구도 거르지 않는다 — 뮤엘시스 자신도 복사된다(공식 테이블에서 확인). `battleChessInsts`의 순서(공식 클라에서 확인 2026-11-12,
  `AutoChessBattleDataModel._LoadBattleChessInsts`: 맵 위 말을 모아 `ChessInst.CompareTo`로 정렬): 캐릭터가 소환물 앞, 그다음 열이 낮은 쪽, 같은 열은
  행이 높은(위) 쪽 — 보스전(`inBossBattleState`)은 좌우 경계 열(레벨 `player_map_lr_boundary_col`, 규정 전 맵 10)에서 먼 쪽이 먼저, 같으면 열이 낮은 쪽.
  곧 이 엔진의 배치 차례(「작전 시작 차례 배치」)와 같다. 맵 너비·높이는 그 전투 맵의 것(8인 넓은 연합 방어 필드는 넓힌 열 수 — 전에는 여기서 계산이
  깨져 유동체 왼쪽의 말이 후보에서 빠졌다). 전에는 같은 우선순위에서 `allyUnits`(만든 차례), 공용 필드는 유동체 주인의 말만이었다.
- 스테인리스 S3 게(글룸핀서호 - 프로토타입, `token_10027_ironmn_pile3`, 2026-11-03 공식 클라에서 확인): 우리 편 소환물이지만 토큰 프리팹이 `_sideType` 2(ENEMY)·
  `_category` 1(DEFAULT)이라 위 상자의 적 옵션(쪽 2·카테고리 1)에 그대로 걸린다 → rangeId 상자에 게가 있으면 적처럼 시전, **치유 스킬도**(같은 옵션);
  rangeId 없는 갈래는 공격 상태 — 우리 공격은 게를 고르므로(적이 다 빠진 뒤, 도발 −2) 게를 치는 유닛은 시전, 치유 공격만 하는 유닛은 아님(禁疗라 환자가
  아님). CUSTOM_RANGE 상자도 같다. 엔진 `skills.js _allyTargetIn`(`Battle.setAllyTarget`으로 등록한 유닛; 지금은 게뿐). upstream(2026-10-08 그쪽 관리자
  규칙)은 치유 스킬과 「자기 공격으로 작용하지 않는 스킬」을 빼고 키트가 `allyTargets`로 고르게 했으나 공식 상자에는 그런 구분이 없어 받지 않음.
  GDGLOW_SKILL_2(`enemyCnt`)도 게를 센다(2026-11-03 공식 클라에서 확인): `UnitManager.Register`가 유닛을 쪽(`side`)으로 나눠 ENEMY면 `_enemies`에
  넣고 `enemyCnt`는 그 수이며, 카드로 놓는 말의 쪽은 `Character.BuildAt`이 `initSideType`(토큰은 프리팹 `_sideType`)으로 정한다 → 게만 있어도
  필드 전체 조건이 참(엔진 `skills.js _anyAllyTarget`).
  발동 판정만이 아니라 **우리 편의 모든 적 선택자가 게를 고른다**(2026-11-11 공식 클라에서 확인, 관리자 결정 2026-11-11 「공식대로」): 선택자는 유닛을
  충돌체로 모은 뒤 `TargetOptions.VerifyTarget`이 `m_targetSideMask & 유닛의 _side`로 쪽만 본다(유닛 종류는 안 봄) → 범위 스킬·스플래시·투사체
  범위·소환물 공격이 모두 게를 고르고, 맞을 때마다 게는 피해를 취소하고 SP 1(受击回复)을 얻는다. 엔진: `battle/queries.js`의 `enemiesInKeys`·
  `enemiesOnTiles`·`unitsInGrid`(적 쪽)·`foesInRadius`가 아군 공격자에게 등록된 게를 더해 돌려주고(`_pushAllyTargets`, 평타는 `ai.js
  acquireTargets`가 게를 적들 뒤로), 적 쪽 선택은 버프 깃발 `enemyCamp`로 막는다(`targeting.js canTargetAlly`·`auraSelectable`; 예전엔
  `untargetable`로 막아 아군 쪽 거르기에서도 빠졌다). 남은 차이: 키트가 `battle.enemies`를 직접 도는 곳(필드 전체 적 등)은 게를 안 넣는다.
  확인 시험 `test/content/op_ironmn.test.js` 「every enemy selection of our side」, 전수(모든 오퍼레이터×스킬을 게 옆에서) 오류 0.
- 알려진 결과: 패스가 휘두름 시작 뒤에 오면 그 휘두름은 원래 쿨다운을 그대로 지닌다(`AbilityStandard.CastToTarget`이 휘두름 시작에 타이머를 다시 검) —
  공속 스킬의 첫 몇 타가 느리다. 결정 1(즉발 시전)의 `cast` 모드(replace/state/free)는 「즉발 스킬의 시전」 절.
- 근거 기록: 비공개 조사 기록 round2 §7, upstream 0.2.3 대조(스킬 발동). 테스트 `test/sim/skills.test.js`, `test/sim/instant-cast.test.js`, `test/local-patch-diy-chen3.test.js`(첸 S3 3-12 공중).
- **되돌리기(옛 잠정 규칙, 2026-10-07 관리자 결정 — 미확정이었음)**: 스킬로 공격 범위가 넓어지는 오퍼레이터는 넓어진 실행 범위 안의 적으로 매 틱 발동
  (`resolveTrigger`가 MANUAL 기본 전략·SEARCH 행 중 실행 범위가 자기 범위를 엄격히 포함하면 `ACTIVE_RANGE` + 실행 범위 grid, MANUAL + 자기 技能范围면
  `SKILL_RANGE`; 나머지 DEFAULT = `onAboutToAttack` 「다음 공격 직전」), 자동 조작 간격 `AUTO_OP_COOLDOWN` 3 s(PRTS 「自动操作具有3s冷却」, `opReadyAt`),
  틱당 시전 수 제한 없음, TAKE_DAMAGE는 피격 즉시. 되돌리려면 `tools/build-data.mjs resolveTrigger`(ACTIVE_RANGE·SKILL_RANGE 부여, `activeAttackGrid`·
  `strictlyContains`), `server/sim/skills.js`(`autoOp`이면 tick/onAboutToAttack 시전 안 함 → 되살림, `blockTicks` → `opReadyAt`), `battle/lifecycle.js _autoTriggerPass`
  삭제, `constants.js AUTO_OP_COOLDOWN` 3. 엔진 규칙 `ACTIVE_RANGE`·`SKILL_RANGE`는 키트용으로 남아 있다(비비아나 S3 등; 외근 의료 Touch는 2026-10-29부터 데이터 DEFAULT — 「오퍼레이터 스킬 발동 시점 묶음 C」).

### 스킬 프리팹의 대상 트리거 (2026-11-17, 공식 클라에서 확인)

「오퍼레이터 키트」 절 「글래디아 S3는 범위 안에 고를 적이 있어야 켜진다」의 전수. 자동 조작(`_DoDefaultCheck`)은
발동 규칙이 무엇이든(DEFAULT·SEARCH·ALWAYS(SP_FULL)·스킬 범위 모두) `CastSkill.get_canCastCheck`를 묻고, 스킬 프리팹 `CastSkill`의 `_trigger`가
있으면 그 `Search(false)`가 거짓일 때 켜지 않는다. `SelectorTrigger`는 같은 게임오브젝트의 첫 선택자 컴포넌트(`Awake`의 `GetComponent<TargetSelector>`)로
찾고 `_minTargetNum`보다 적으면 거짓, `NeverTrigger`는 늘 거짓이다. 범위 상자 `AutoLoadBoxRange`는 스킬 능력의 범위(`Ability.rangeId` =
`BasicSkill.AssignData`의 스킬 `rangeId`, 없으면 유닛 기본 범위)를 충돌체로 보고, `_extendable`일 때만 공격 범위 확장을 더한다(`ConstBoxRange`는 제 `_rangeId`).
풀 `CastSkill` 가운데 `_trigger`가 있는 것 36개(수동 24개; 자동 스킬은 자동 조작을 타지 않음 — 아래 「자동 스킬은 제 트리거로 켜진다」): 적 선택자(`AdvancedSelector` 계열, 적·`_targetMotion` 지상 1/공중 2)가
대부분이고, `BlockedOrAdvancedSelector`(데겐블레허 S2·S3, 아이린 S2, 리 S2)는 막은 적을 범위와 상관없이 먼저 넣으므로 등 뒤에서 막은 적도 대상이다.
홈바운드 S1·S2, 쏜즈 더 로드스타 S2, 틴맨 S2는 첫 선택자가 `SelfSelector`라 늘 참, 이그제큐터 디 엑스 포에데레 S2·S3은 `SelfSelectorInCertainCondition`(자기에게
`excu2_in_multi_attack` 버프가 없을 때). sim: `tools/local-extract/skill_cast.py` `trig` → `tools/build-data.mjs` `cast.trig` → `skills.js _trigFound`
(키트 `castCheck`가 있으면 그것). 트리거가 잡은 첫 대상(선택자 `_postFilter` 순서, `trig.post`)은 스킬 능력을 시전하는 대상이기도 하다 — 몸 돌리기,
render.md 「공격 방향」(`skills.js trigTarget`).
아군 선택자(2026-11-18, 공식 클라에서 확인 — `skills.js _trigAllies`): 범위 상자 안에 선 아군(장치 제외, 선택자의 지상·공중, 孤立(ALLY_TARGET_FREE) 아님) 가운데 —
`_excludeOwner`면 자기 빼고(`AdvancedSelector.OnPostFilter`), `_needProfessionMask`면 그 직군의 캐릭터만(`TargetOptions._VerifyAdvanced`; 마스크 639 =
소환물·장치를 뺀 오퍼레이터 직군 전부), 버프 키 필터(`AdvancedSelectorWithTagAndBuffKey._CheckBuff`: `_buffKeyExcluded`면 그 버프를 지닌 아군을 뺌,
`_filterBuffSource`면 이 유닛이 붙인 것만), 검증기(`AdvancedSelectorWithValidatorFilter.ValidateTarget` → `FilterBuffTargetValidator.Validate`: 제 `_targetOptions`
— 직군·HEAL_FREE(禁疗) 제외 — 와 `_excludeKey`면 `_buffs` 없는 아군). `_postFilter`는 순서이자 거르기다(`FilterUtil.Filter`는 무게 함수가 거짓을 내는 후보를
버림): MAX_HP_DES 19(최대 HP 높은 순), HP_RATIO_ASC_EP_MIN_ASC_FIRST_NOT_ALL_FULL 38(원소 점수가 가장 낮은 — 元素损伤이 가장 큰 — 아군 먼저, 다음 HP 비율;
HP도 원소 점수도 가득이면 빠짐), BLOCK_CNT_ASC_CREATED_TIME_DES 61(저지 수 낮은 순, 나중에 만든 쪽). 그래서 체스트넛 S1은 다치거나 元素损伤을 입은 아군(자기 포함)이
범위에 있어야 켜지고 그 아군을 치료한다(`_useTriggerInManualMode` — 키트 `castPick`이 `trigTarget`). 禁疗 아군은 빠지고 禁疗인 그녀 자신도 빠진다(2026-11-19,
공식 클라에서 확인): 트리거의 선택자는 목적을 스킬 능력에서 받고(`CastSkill.OnInit` → `SelectorTrigger.Reset` → `RangeSelector.Reset`: `TargetOptions.purposeMask` =
능력의 `purposeMask`, `AbilityStandard.DoSetData`가 `GeneratePurposeMask`로 정함), 스킬 능력이 `Heal`이면 HEAL이 들어가(`Heal.GeneratePurposeMask` = 기본 | 2)
`_VerifyAdvanced`가 HEAL_FREE 대상을 주인 가리지 않고 뺀다 → 추출기가 그런 트리거에 `noHeal`을 단다(`skill_cast.py skill_entry`; 체스트넛 S1, 자동인 사리아 S2).
공격 능력(`AbstractBasicAttack`)은 DAMAGE만 더하고, 풀의 다른 아군 트리거 능력(블레이즈 디 이그나이팅 스파크 S1 `AnimatedActionToTargetAbility`·파피루스 S2
`ActiveBuffAbility`·토스카 S1 `EmptyAnimatedAbility`·쏜즈 더 로드스타 S3 `RangedAttack`)은 `Heal`이 아니다 — 행동 노드에서 오는 목적(`ActionUtil.GeneratePurposeMask`)은
안 읽었지만 이들엔 치료 노드가 없다. 그 전엔 엔진이 `_postFilter` 38일 때만 자기 말고 禁疗 아군을 뺐다. 파피루스 S2는 자기 말고 지상 오퍼레이터
(禁疗·`trap_skzwyx[undeadable]` 없는)가, 쏜즈 더 로드스타 S3는 오퍼레이터(자기 포함)가 범위에 있어야 켜진다. 그 선택자의 `thorn2_s_3[buff]` 거르기는 아무도 빼지 않는다
(2026-11-19, 공식 클라에서 확인): 그 키의 버프를 붙이는 것이 EN·CN 스킬 프리팹(모든 구성 요소)·투사체(`projectile_chr_thorn2_s3`은 `_dontAddBuffs`, 다각형
`projectile_chr_thorn2_s3_polygon*`)·charpack·버프 템플릿(EN·규정)·스킬 표 어디에도 없다. 그래서 연금 유닛을 지닌 오퍼레이터도 다시 대상이 되고, S3는
SP가 차면 범위에 오퍼레이터가 있는 한 다시 켜진다 — 그 전엔 키트가 그 버프를 유닛 시간만큼 붙여, 범위의 오퍼레이터가 모두 유닛을 지니면 S3가 기다렸다.
연금 유닛을 받는 오퍼레이터는 스킬 능력(`Token`, `RangedAttack`, `_selectTargetTiming` 1)의 `Selector`가 고르는데, 그 설정은 트리거와 같다(`AutoLoadBoxRange` 스킬 범위,
오퍼레이터 639, `_postFilter` 61 저지 수 낮은 순 → 나중 배치, `_limitTargetNum` → `max_target_token`) → 키트가 타격 순간 `skills.js trigAllyTargets`(트리거의
`_trigAllies`를 61 순서로 `max_target_token`명). 그 전엔 범위와 상관없이 주인의 모든 오퍼레이터에서 저지 수 → 거리 순이었다.
**쏜즈 더 로드스타 S3의 영역**(2026-11-19, 공식 클라에서 확인 — 키트 `seaArea`·`seaTargets`): 효과는 오퍼레이터마다가 아니라 시전마다 영역 하나다. 스킬 프리팹의
`PolygonProjectileToTile`이 타격 순간(`ON_SPELL_ON`) `projectile_chr_thorn2_s3_polygon` 하나를 만들고 그 `polygonRangeTiles`에 스킬 능력의 시전 대상(유닛을 받은
오퍼레이터들)의 칸을 그때 담는다 — 영역은 그 칸에 머문다(PRTS 备注 「生成的炼金单元/区域独立于干员存在」). `Thorn2PolygonRange`(점 최대 4개)는 칸 중심의 볼록 껍질을
만들고(`_DoCalculateHull`, 안쪽 점과 일직선 셋의 가운데는 빠짐 — `_OptimizeLineCollider`), 두 점이면 그 선분을 따라 폭 `_polygonLineColliderWide` 0.325의 직사각형
(양쪽 0.1625씩; PRTS 备注는 0.65라 함), 셋이면 각 변을 바깥 법선으로 `_polygonColliderOffset` 0.325 민 다각형(모서리는 잘린 채)이다. 찾기는 두 단계다
(2026-11-19, 공식 클라에서 확인): 물리 선검색이 투사체의 상자 충돌체 경계 안의 유닛을 모으고(`Box2dPhysicsUtil.FindTargets_DISPOSE` → `Physics2D.OverlapAreaNonAlloc`),
그 가운데 결과 점들(`m_result`)과 겹치는 것만 남긴다. 상자는 결과 점이 셋 이상일 때만 새로 셈하고(`_GetBoxColliderData`; 두 점은 직사각형 네 점이라 셈함) 그 값을
매번 투사체 칸 기준으로 충돌체에 놓는다(`_SetBoxCollider`). 그래서 한 점이면 상자는 이 투사체가 앞서 둘 이상의 칸으로 쓰였을 때의 것 그대로다: 투사체는 객체 풀에서
다시 쓰이고(`BattleFactory.CreateProjectile` → `PoolManager.Allocate`) 상자 값(`m_boxCenter`·`m_boxLength`·`m_boxWidth`)을 비우는 곳이 없다(`OnInit`은 칸 목록만
비움). 앞 영역의 상자가 그녀 칸을 덮으면 그 점에 닿는 적(중심이 0.1 안)과 그녀가 막은 적(그녀 충돌체 0.25가 그 점에 닿음; 아군 선택자도 같은 `Thorn2PolygonRange`를
씀 — `RangeSelector.Awake`의 `GetComponent<Range>`)이 맞고, 처음 쓰이는 투사체면 상자가 크기 0으로 지도 원점(칸 (0,0) — 대기석이나 막힌 칸)에 놓여 아무도 안 맞는다.
키트는 늘 앞 경우로 본다(PRTS 备注 「仅存在1点时，判定区域为一点」; 관리자 결정 2026-11-19로 이대로 둠) [추정·엔진: 풀에서 어느 투사체가 나오는지는 한 클라이언트가 그 판에서 쓴 이력(라운드마다
`UnloadPoolsWithKeptConfig`로 그 전투에 쓰일 풀만 남기고 `PaddingPreload`로 채움)에 달려 sim이 따라 할 수 없음]. 적은 충돌체(일반 0.1 원,
거대 적은 사각형)가 영역에 닿으면 든다(`DoFindTargets_DISPOSE` → `Polygon2DPhysicsUtil.PolygonCircle`·`PolygonRectangle`; 지상·공중 `_targetMotion` 3), 그리고
영역에 닿은 아군(충돌체 0.25; `_allySelector` `_professionMask` 767 = 장치 빼고 소환물 포함, `_ignoreAllyTargetFree`)이 막은 적도 든다
(`SelectorHitBehaviourWithAllyBlockedEnemy.DoSelectTargetToHit`). 영역은 0.5초 뒤 닿고(`AttachToTarget` `_delayToStart` 0.5·`_immediatelyReach` — 충돌체는
`PolygonSelectorHitBehaviour.OnProjectileReached`에서 만들어져 그 전엔 아무도 안 맞음), 닿은 때부터 `projectile_delay_time`(+ 재능 「심상」의 연장)초 간다(`_delayAfterReached` →
`EnsureLifeTime`; 프리팹의 `_lifeTime` 10은 `_lifeTimeType` INFINITY라 안 쓰임). 피해·약화의 증가도 닿은 때부터 센다(`_onlyIncreaseReached`). 그래서 한 시전에서 적은
`interval`마다 한 번 맞는다 — 그 전엔 오퍼레이터마다 RING1(1.5) 원이 그 오퍼레이터를 따라다니며 따로 태워, 원 둘에 든 적은 두 번 맞았고, 막힌 적 규칙·0.5초 지연이 없었다.
다른 시전의 영역끼리는 피해가 더해지고 약화는 가장 센 것 하나다(PRTS 备注). 영역의 그림(`Thorn2S3Renderer` `thorn2_skill_03_line`, 키트 'seaArea')은 fx.md 「시전 이펙트 시점·붙는 대상」 ③.
삼각형 변 밖 0.3칸의 적은 0.325 민 변에 충돌체 0.1이 닿아 맞고(꼭짓점 쪽은 잘린 모서리까지),
두 칸의 선에서 0.3칸 떨어진 적은 안 맞는다. 시험: `test/content/kits_alt_t5.test.js`의 「引星棘刺 S3」 세 개. 블레이즈 디 이그나이팅 스파크
S1(자동)의 몸 돌리기는 최대 HP 오퍼레이터 쪽이다. 엔진이 정렬을 모르는 아군 `_postFilter`(3·39 — 자동 스킬뿐)는 대상 `undefined`(공격 대상 근사).
타일 선택자(Miss.Christine S2): `TileSelector`도 유닛은 다른 범위 선택자처럼 찾고(`RangeSelector.DoFindTargets_DISPOSE`: 범위 상자·제 쪽·제 지상/공중) HATRED_DES(4)로
세운다(`TileSelector.OnPostFilter(List<Entity>)`, 최대 128) — `_options`·`_filterType`은 칸 고르기(FindTiles)에만 쓰인다 → 추출기가 적 'range'(`tile` 1)로 읽는다.
`_abnormalFlag`·`_abnormalCombo`는 `_ignoreTargetFree`와 `_onlyIgnoreSomeOfTargetFreeCase`가 둘 다 켜졌을 때만 쓰인다(`TargetOptions._VerifyAdvanced` →
`Entity.IsStillTargetFreeWithImmuneFlag`) — 풀의 트리거 36개는 모두 꺼져 있어 아무 뜻이 없다. 추출기는 그런 필드(·`_excludeSomeAbnormalFlags`·
`_ignoreAllyTargetFree` 등, `skill_cast.py SELECTOR_FILTERS`)가 켜진 선택자를 `filter` 1로 두어 시험이 잡게 한다. 모듈의 스킬 범위 바꿈(`BasicSkill.AssignData`의
`UnitDataFlowConfig.Delta.rangeId`)은 캐릭터 프리팹 `UnitDataFlowConfig` 설정의 `_overrideRangeId`가 켜졌을 때만 생긴다(`ModifierConfig.CreateModifier`) —
풀 204명 charpack의 설정 133개 모두 꺼짐(2026-11-18) → 풀 오퍼레이터에서는 없음. 소환물 가운데 켜진 것은 클로저의 지휘 센터(`token_10066_closur_ourbase`) 하나다
(2026-11-19, EN·CN 소환물 프리팹 41개): 원천 스킬(`_source` 1) → 대상 재능(`_target` 0)이라 재능 「광역 커버」의 범위가 그 패시브 스킬의 범위(x-5·x-4·x-6)이고, 키트
`op-closur.js baseKit`가 스킬 `rangeGrid`로 이미 그렇게 한다. 엔진에 일반 길은 없으므로 `tools/local-extract/char_modes.py modes_of`가 그 밖의 켜진 설정(오퍼레이터 charpack이든
소환물이든)에서 멈추고, 목록(`RANGE_OVERRIDES_MODELLED`)에 든 유닛의 설정이 사라져도 멈춘다. 이 전수로 바뀐 것은 규정 시즌의 ALWAYS 스킬(데겐블레허 S3·패신저 S3·
아이린 S3 등)이 SP가 차도 범위 안 대상(데겐블레허는 막은 적 포함)이 생길 때까지 켜지 않는 것이다 — 맹약 시즌 DEFAULT 스킬은 규칙이 이미 같은 대상을 요구했다.
**찾기 주기**(2026-12-25, 공식 클라에서 확인 — `SelectorTrigger`의 생성자·`Reset`·`Search`, `CompoundPeriodicTicker`·`PeriodicTicker`·`PeriodicTickerNoUpdateNeeded`): 트리거는 3틱(`SEARCH_TARGET_TICK`,
0.1초)마다 한 번만 찾는다. `Search(false)`는 주기가 덜 됐으면 찾지 않고 거짓을 내고, 찾은 때부터 — 대상이 없었어도 — 주기를 다시 센다. `Reset`(스킬이 새로 놓일 때) 뒤 첫 찾기는 바로다.
프리팹의 `_overrideSearchTargetTick`이 0 이상이면 그 값이 주기인데, 읽은 트리거 44개는 모두 −1(기본 3)이다(추출기가 다른 값을 `tick`으로 적고 엔진이 읽는다). `CastSkill.get_canCastCheck`는
강제(`force`)로 찾지 않는다. 그래서 틱마다 묻는 자동 `CastSkill`(`CastSkill.OnTick`)의 시전은 대상이 들어온 뒤 최대 2틱 늦고, 0.2초(6틱) 패스로 묻는 자동 조작에서는 주기가 늘 지나 있어 달라지는 것이 없다.
sim: `skills.js trigSearch` — `_trigCast`(아래 자동 스킬)와 왕의 바둑돌 키트가 부른다.
**자동 스킬은 제 트리거로 켜진다**(2026-12-25, 공식 클라에서 확인 — `CastSkill.OnTick`·`IsAvailable`·`get_canCastCheck`, 스킬 프리팹): 자동(AUTO) `CastSkill`은 공격을 기다리지 않는다. 틱마다 쓸 수 있는지(SP,
스킬 능력의 쿨다운, 침묵·이상 상태)를 보고 `_trigger`가 대상을 쥐면 그 자리에서 켠다. **트리거가 없으면 SP가 찬 틱에 바로** 켠다 — 적이 하나도 없어도(엑시아 S3의 15초도 그대로 흐른다). `CastSkill`의 하위
클래스(`CastSkillWithLimitTimes`·`BurstCastSkill`은 기반 `OnTick`을 부른 뒤 탄 수만 봄, `CastSkillWithSuspendable`·`CastTokenSkill`은 안 덮음)와 `AttachOrDetachSkill.OnTick`(파인콘 S2)도 같다.
엔진이 자료로 정한다: `skills.js autoCast` = 자동 스킬이고 `cast`가 있고 `mode`가 'replace'(`ReplacementSkill`)가 아님 → `_trigCast`. 키트는 트리거를 적지 않는다(자료의 발동 규칙도 안 씀); 트리거를 엔진이 모르는
모양이면 `castCheck`(토스카 S1·S2, 글룸핀서호 - 프로토타입), 다른 것이 켜면 `trigger: 'NEVER'`. 그 전엔 「공격 직전」에 켜서 공격할 적이 없으면 SP가 차도 기다렸다 — 2026-12-25에 트리거 있는 넷, 이어서 나머지 전부
(트리거 없는 스물: 안젤리나 S1, 엑시아 S3, 엑시아 더 뉴 커버넌트 S1, 파죰카 S1, 인사이더 S1, 르무엔 S1, 스즈란 S1·S2, 로고스 S1, 메커니스트 S1, 니어 더 래디언트 나이트 S1, 파인콘 S2 등).
- **머드락 S2 바위를 깨는 망치**(`skchr_mudrok_2`): 트리거는 스킬 범위 `x-4`(둘레 3×3)의 지상 적. 공격 범위 밖(옆·뒤·대각선)의 적만 있어도 켜지고, 공중 적만으로는 안 켜진다. 「다음 공격」이 아니라 스킬 상태의
  시전이다: `AnimatedActionToOwnerAbility`가 `Skill_1`(1.6초, 공격 속도를 따름)의 `OnAttack`(0.667초)에 `RollAttack`(`MeleeAttack`)을 시전하고 자신을 회복한다(`HealViaMaxHpRatio`, `_ignoreHealFree`).
  대상은 그때 범위의 지상 적 전부이고 피해·기절은 한 프레임 뒤다. 그때 적이 없어도(`_allowNoTarget`) 회복은 온다. 시전 동안 일반 공격은 없다.
- **이그제큐터 디 엑스 포에데레 S1 유언 집행**(`skchr_excu2_1`): 트리거가 자신(`excu2_in_multi_attack`이 없을 때)이라 적이 없어도 SP가 차면 켜진다. 그 버프는 재능 추가 공격(`MultiMeleeAttack`, `Attack_B`)의 첫
  타격부터 둘째 타격까지(`BuffToOwnerDuringAbility`, 최대 0.5초) 붙으므로, 스킬 셋 모두 두 타격 사이에는 켜지지 않는다. 둘째 타격은 클립의 둘째 `OnAttack`이다(`_waitAttackEventForAllAttacks`: 기본·S1 0.067초, S2
  0.133초, S3 0.1초 뒤; 그 전엔 한 틱 뒤) → 키트 `EXTRA_SHOT`.
- **블레이즈 디 이그나이팅 스파크 S1**(`skchr_blaze2_1`): 트리거가 공격 범위 안의 오퍼레이터(자신 포함)라 적이 없어도 SP가 차면 켜지고, 대상은 트리거가 쥔 아군(최대 HP 높은 순)이다.
- **울피아누스 S1**(`skchr_ulpia_1`): 저지 중인 적 또는 스킬 범위 `3-2`의 지상 적. 공격 범위보다 먼 적에게도 켜진다.
- 티피 S2(`skchr_tippi_2`)는 `NeverTrigger`라 트리거로는 켜지지 않는다: 버프 `tippi_s_2[trigger]`가 피해를 받기 직전(`ON_APPLYING_MODIFIER`)에, 기본 모드일 때만(`CheckUnitCurrentMode` 0 — 이륙·착륙 중이 아님) 켠다(키트의 `hit`).
- **비르투오사 S1 골든 엑스터시**(`skchr_cello_1`): 트리거는 공격 범위의, 원소 손상 폭발 중이 아닌 적(`AdvancedSelectorWithElementBreak` `_CheckNotInElementBreak` → `trig.notBurst`). 시전 시작에 고른 그 적에게
  `Skill_1`(공격 간격)의 `OnAttack`에 쏘고, 그때 적이 쓰러졌으면 SP를 돌려받는다(`_recoverSpIfNoTarget`). 폭발 중인 적만 있으면 기다린다(그 전엔 그 적에게라도 쐈다). 충전 둘은 첫 시전이 끝나야 이어진다. 배치 직후 등장 상태에서는 켜지지 않는다.
- **탈룰라 S1 찰나의 백야**(`skchr_oxi_1`): 트리거는 저지 중이거나 `1-1`의 지상 적. `Skill_1`(1.2초)의 `OnAttack`(0.333초)에 그 적이 있는 칸의 지상 적 전부가 공격을 맞는다. 그 적이 그 사이 쓰러졌으면 쓰러진 칸으로 고른다
  [추정·엔진: 쓰러진 입력 대상의 위치를 클라가 어떻게 읽는지 안 봄].
- 사리아 S2·토스카 S1·S2는 키트가 이미 제 조건으로 켜고 있었다 → 엔진으로 옮김(찾기 주기 3틱). 탈룰라 S2(`NeverTrigger`)는 `oxi_s_2_guard_manager`가 피격으로 켠다.
- 재발 방지: `test/sim/auto-trig-cast.test.js`(전수 + 예외 목록).
**자동 다음 공격 스킬도 제 트리거로 켜진다**(2026-12-25, 공식 클라에서 확인 — `NextAttackOrCombatSkill.DoTick`·`OnBeforeAttack`, `ReplacementSkill.TryHookSearchTarget`, `ReplacementSkillFixed.DoTick`, 스킬 프리팹):
자동(AUTO) `ReplacementSkill`은 켜지는 때가 둘이고, 켜지면 SP를 쓰고 다음 공격이 스킬 능력으로 바뀐다. 풀의 대체 시전 83개가 모두 자동이다.
- **틱**: 스킬 능력이 시전 중이 아니면 `_trigger`를 찾고(위 찾기 주기 3틱), 대상이 있으면 켠다 — 적이 없어도, 공격 쿨다운 중에도. SP는 찾은 **뒤**에 본다: SP가 모자란 틱의 찾기도 주기를 쓴다. `_trigger`가
  없으면 틱에서는 켜지지 않는다. `ReplacementSkillFixed`(스노우헌터 S1)는 틱에서 아무 일도 하지 않는다.
- **공격 시작**: 공격이 막 시작될 때 쓸 수 있으면 트리거를 강제로 찾아(주기를 안 기다림) 켜고, 그 공격이 스킬이 된다. `_trigger`가 없으면 묻지 않고 켠다 — 트리거 없는 70개는 이 길뿐이다.
- **기다리는 동안의 공격 대상 찾기**는 그 트리거가 대신한다. `_cancelIfSearchTargetFailed`가 켜져 있으면 강제로 찾고 못 찾으면 대체를 풀며 SP는 돌아오지 않는다. 꺼져 있으면 틱과 주기를 나눠 쓰고, 못 찾은
  틱에는 공격만 없다. `_trigger`가 없으면 이 필드가 켜져 있어도(블레미샤인·데겐블레허·비비아나 S1 등) 아무 뜻이 없다.
- 트리거가 있는 열셋: 와파린 S1·사리아 S1·슈 S1(범위에서 HP ≤ 절반인 치료 가능한 아군, 못 찾으면 풀림), 굼 S1·레코드키퍼 S1(다친 아군), 블루포이즌 S1(범위의 적), 틴맨 S1(범위의 **지상** 적), 쏜즈 더 로드스타 S1
  (범위의 오퍼레이터 — 자신도 들어 늘 있음), W S2·에벤홀츠 S2(빈 칸 하나, 못 찾으면 풀림), 비질 S1·S2(자기 늑대 무리의 버프 — S1은 전환을 마친 무리, S2는 `vigil_wolf_s_2`가 없는 무리), 스노우헌터 S1.
- 비질 S1·S2는 푸는 필드가 꺼져 있어, 켠 뒤 무리가 사라지면 무리가 다시 잡힐 때까지 공격하지 않는다 [화면 미확인].
- 엔진이 자료로 정한다: `skills.js autoReplace`·`_replaceTick`(틱)·`onAboutToAttack`(공격 시작)·`hookSearch`(기다림), 자료 `cast.trig`·`cast.cancel`·`cast.attackOnly`(`skill_cast.py replace_trigger` — 모르는 클래스에서 멈춤).
  키트는 발동을 적지 않는다. 자료만으로 못 찾는 'tile'(`TileTrigger`)·'token'(`TokenOrHostSelector`)만 `castCheck`를 둔다. 전에는 키트 여덟이 저마다 `trigger`·`hookSearch`·틱 처리로 흉내 냈다.
- 휘두르던 일반 공격 중에 켜지면 그 휘두름과 날아가던 탄은 일반 공격이다: 스킬의 `onHit`도 부르지 않는다(`ai.js waitingCast`).
- 와파린 S1은 전에 나가려던 치료를 키트가 스킬 치료로 바꿨다(HP 절반 **미만**, 공격 시작에만). 지금은 위 길 그대로다: HP ≤ 절반인 아군이 생기면 켜고 다음 공격이 그 아군의 치료 + 최대 HP의 `hp_ratio`.
- 재발 방지: 원인 제거 — 발동은 자료(`cast.trig`)만 읽음; 전수·때는 `test/sim/auto-replace-cast.test.js`.
**조건이 붙은 트리거**(같은 날, `SelectorTriggerWithCertainCondition.Search`): 조건과 기반의 `Search`를 둘 다 하므로 조건이 거짓이어도 찾기와 주기는 돈다. 이 모드의 스킬에서는 왕의 바둑돌 셋뿐이고
조건은 「주인이 `_buffKeys`를 모두 지님」 하나다 → `trig.hasBuff`. SP·이상 상태·버프 제외·「하나라도」 조건은 추출기가 `sel` '?'로 두어 자료 생성이 멈춘다. `AdvancedSelectorBaseOnOwnerTile`은 후보 가운데
뿌리 칸이 주인 칸인 것만 남긴다(`OnPostFilter`; `_filterEnemyMassLevel`이 꺼져 있으면 `_massLevelCondType`은 뜻이 없다) → `trig.ownTile`.
재발 방지: `test/sim/skill-trigger.test.js`(전수 + 예외 목록, 찾기 주기), 추출기에 모르는 모양이 오면 `build-data.mjs`가 멈춤(원인 제거 — `skill_cast.py trigger_entry`가 읽음); 범위 바꿈 설정은
원인 제거 — `tools/local-extract/char_modes.py modes_of`가 읽고 모르는 것에서 멈춤.

### 엔텔레키아 S2 혈낫의 다른 아군 (2026-12-04, 공식 클라에서 확인, 이슈 #34 ②)

엔텔레키아(`char_4010_etlchi`) S2 진홍빛 장벽(`skchr_etlchi_2`)의 두 번째 혈낫은 스킬 프리팹 `skchr_etlchi_2/Ally`의 선택기가 고른 아군 하나에 간다:
`GlobalRange`(전장 어디든) + `AdvancedSelectorWithTileHeightType` — 아군(`_targetSide` 1), 지상(`_targetMotion` 1), 낮은 칸만(`_heightType` 0 LOWLAND:
`OnPostFilter`가 다른 높이의 후보를 지움 — `Unit.ground`), 직업 마스크 767(오퍼레이터와 소환물, 장치·걷는 아군 없음 — `targeting.js professionTakes`),
자신 제외(`_excludeOwner`), 孤立 아군 제외(`Battle.allySelectable`), `_maxNum` 1, 정렬 `_postFilter` 34 `CREATED_TIME_DES` = 가장 늦게 생긴 유닛(배치 순서
`deploySeq`; 【이동】은 새 유닛이라 새 번호 — `targeting.js trigAllyFirst`). 그 전 키트의 「주변 적이 가장 많은 아군, 같으면 가까운 아군」은 근거 없는
규칙이라 걷었다(`op-etlchi.js sickleAlly`). 고를 아군이 없으면 혈낫은 그녀에게만. 재발 방지: `test/content/kits_t5.test.js`
「隐德来希 S2 绯红壁合: the other 血镰 goes to the latest created ground ally…」. 그 아군 몸과 벤 적의 이펙트는 `fx.md` 「엔텔레키아 S2 혈낫의 이펙트」.

## 중장 스킬 공식 TAKE_DAMAGE — 관리자 결정 2026-10-28 「공식대로」
- 규칙: 수동(MANUAL) 중장 스킬은 모두 공식 `act2autochess skillTriggerDataList`의 TANK 행 `TAKE_DAMAGE`를 따른다 — 선발(자선) 중장과
  补位 预备干员-重装·Mechanist도. 시전 조건은 위 「스킬 범위 발동」의 TAKE_DAMAGE: 피격 순간(방향 무관) **또는** 0.2 s 패스에서 공격할
  적(초기 공격 범위 안, 저지 중인 적 — 범위·방향 무관). `tools/build-data.mjs resolveTrigger`에 공식 행과 다른 규칙은 이제 없고,
  `validateAll`이 TAKE_DAMAGE 행을 다른 규칙으로 바꾼 기록을 막는다.
- 없앤 편차와 바뀐 점:
  - 深巡(언더플로우) S2 행동능력 박탈: 스킬 범위 3-2(정면 4칸) 상자 → 피격·2-2 안 적·저지. 관리자 제보(2026-10-28): 뒤에서 맞거나 뒤쪽 적을
    저지해도 안 켜졌다 — 뒤에서 온 적은 중심에서 약 0.7칸 뒤(뒤 칸)에서 저지돼 상자 밖이었다. 정면 4번째 칸만 있는 적으로는 이제 안 켜진다.
  - 雷蛇(레이즈) S2, 灰毫(애쉬락) S1·S2, 号角(혼) S2·S3, 补位 预备干员-重装·Mechanist 전 스킬: rangeId 없음 → 공격 상태 조건은 같고 피격 시전만 더해짐.
    雷蛇 S2 키트의 `trigger: 'DEFAULT'`(PR #12 줄)도 지움.
  - 余(위) S2 厚礼上宾: 스킬 범위 x-1 안의 적(SKILL_RANGE, 2026-10-04 GitHub #32 item 1) → 피격·자기 칸(0-1) 안 적·저지. 공식처럼 원거리
    피격으로 끌어올 적 없이 켜질 수 있다(#32 item 1이 불평한 그 동작).
- 근거: 편차들(2026-10-03 issue #4·PR #12, 2026-10-04 #32, 2026-10-05 补位)은 TAKE_DAMAGE를 「맞을 때까지 기다림」으로 읽던 때 만들었다.
  2026-10-11 공식 클라 확인으로 TAKE_DAMAGE도 공격할 적이 있으면 켜진다는 것이 밝혀져(위 절), 편차는 피격 시전을 빼는 것만 남았다.
- 테스트: `test/sim/feedback1-tank-triggers.test.js`(데이터 전부 TAKE_DAMAGE, 深巡 뒤쪽 피격·저지 실제 대전 경로), `test/data.test.js`,
  `test/backups.test.js`, `test/content/standin*.test.js`. 되돌리려면 git에서 `TRIGGER_DEVIATIONS`·`STANDIN_TRIGGER_DEVIATIONS`를 되살림.

## upstream 0.2.1·0.2.2 이식 (2026-10-09, 관리자 결정)
upstream v0.2.0 이후 수정 가운데 고른 것(비공개 비교 기록). 근거는 각 upstream 커밋(과 그 커밋이 인용한 PRTS 비고)이다. golden은 바뀐 커밋마다 다시 만들었고,
우리 corpus는 upstream과 달라 이동한 시나리오 이름이 다를 수 있다(해당 규칙이 나오는 판인지 확인함).

### detmath · 잠재(潜能)·练度
- **detmath** (`bf4f2399` ← upstream `ae22335c`, PR #373): `server/sim/detmath.js`(hypot·powi·sin·cos·atan2, fdlibm)로 전투 수학을
  엔진에 무관하게 — 서버(Node)·Chrome·Firefox·Safari 클라이언트가 같은 결과. eslint가 `server/sim/**`에서 근사 `Math.*`·`**`를 막는다.
  우리 키트 손 수정: 望 hypot·powi(이동 속도 중첩), 丰川祥子 atan2·sin·cos·hypot, 维什戴尔 hypot, 赤刃明霄陈 hypot. golden 변화 없음.
- **잠재·练度** (upstream #252 → 0.2.2 R22-LOADOUT): 오퍼레이터마다 플레이어가 潜能 1–6·练度 0–3을 정한다(브라우저 저장·「干员调配」 표는 UI 쪽 이식).
  설정 없음·봇 = **潜能 6, 练度 3(精英2 Lv.60 = 공·방·HP ×1.1)**.
  - `2b89cd8e` ← `806a0477`: build-data가 character_table `potentialRanks`의 능력치 단계(코스트·재배치·공·HP·방·저항·공속)를 더하고
    재능 후보를 requiredPotentialRank 5까지 고른다(만잠). 근거: upstream 대회 영상 刺玫 ATK 435 / 코스트 15.
  - `0ba0c20c` ← `7e09c63d`: data가 낮은 潜能을 `potDown`·사슬 재능(`potMin`/`potBelow`)으로 함께 싣는다(`shared/potential.js`). 주석을 뺀 데이터는 직전과 같음(확인).
  - `16dc67a2` ← `ec0a2fc6`: 전투 입력의 `potential`·`cultivate` → 그 潜能의 기록, 练度는 ×ATK/×DEF/×최대 HP를 **따로 곱한다**
    (PRTS 盟约记录 「…与自持有干员的属性加成独立」; 공식 activity_table cultivateEffectList / effects CHAR_MAP aceffect_char_1…4).
    대역(补位)·소환물은 안 받음(소환물 [ASSUMED], upstream 그대로). 望 키트 `stoneLimits`가 棋子 변형을 그녀의 潜能으로 맞춤(우리 키트만 손).
  - `48399a17` ← `96d9441f`: `room.loadout`의 `ops`, 좌석·PlayerState·battleInput·정찰 UnitInfo. 공식 근거: 调度手册 「卫戍协议中干员潜能由自身已持有干员潜能决定」.
    golden: roster·bonds·fields·matches·diy 전부 이동(806a0477의 만잠 + 练度 ×1.1), 대역 10개는 그대로.
  - 이식 때 우리 쪽에 맞춘 것: upstream 테스트의 凯尔希·Mon3tr·원형(原型) 선발 → 우리 다섯 명(望·赤刃明霄陈·阿斯卡纶), 선발 폼 수 256 → 58.
    望은 기본 潜能에서 棋子 7(모듈 8) — 정비·디버그·실제 경기 경로 테스트가 돌 7개를 놓는다(`diy.md` 望 절).
    维什戴尔 폭발 스모크 테스트는 15 % 판정이 운이었다(만잠 ATK로 시드 5에서 안 나옴) → 튼튼한 더미 + 판정 고정.
  - 한국어: 잠재 단계가 붙은 모듈 재능 4줄(공식 KR 템플릿 없음)을 `public/i18n/ko/manual.json`에 추가(잠재 0 줄은 낮은 潜能용으로 그대로).
- **#400** (`33bc22f2` ← `66297106`): 이그제큐터 디 엑스 포에데레 REA-Y 특성 문구 「HP 12 회복」 → 50(전투는 원래 50). 데이터 문구만.

### 联防 전장 · 보스 포털 · 失衡 · 정수 프레임
upstream 순서(联防 → 포털 → 失衡 → 정수 프레임)로 이식했다 — 뒤 커밋의 문맥이 앞 커밋을 전제해서.
- **联防 = 그 라운드 전장** (`f5293092` ← `75202776`, GitHub #244, upstream 주인 결정 2026-10-07 「官服保留地形，改回去」): 0.2.0의
  escaped 템플릿 맵은 모든 웨이브 템플릿 레벨이 같은 칸을 갖는 빈 길(자리표시 격자)이었다. `unitePhase.js _uniteOpts`가 `this.stageId`,
  `unite.js uniteStageId` 삭제, `data/stages.json`의 `kind: 'unite'` 두 레코드는 남음(아무 필드도 안 씀). 실제 경기 경로
  `test/match/feedback5-unite-map.test.js`: 필드 meta·리커의 spec·`publicView()` 모두 경기 stageId.
  → 우리 `187ec1bf`(联防 sceneId 우회, `render.md` 「联防 화면」)는 이로써 실행되지 않는 코드가 되어 `640ddd93`에서 걷어냈다
  (upstream `game.js` 부분 포함).
- **보스 필드 포털** (`5d8180f2` ← `a87cc1e9`, `47b73f1a` ← `1205336a`, GitHub #336 / PR #337, 공식 녹화): 경로가 모서리 포털 입구([1,3]/[1,17])에서
  끝나면 누수가 아니라 가장 먼 출구 [5,10]으로 나와 그쪽 파란 문까지 걸어가 누수. 포털 안 3초는 [ASSUMED](데이터 명시 통과 95개 중 85개가 3초).
  APPEAR 없는 통과 4개(h07_02 #4, h08_02 #5/#9, act2 h07_05 #6)에 출구 APPEAR를 넣던 보정(`simdata.js portalAppear`)은 2026-10-11 관리자 결정으로 뺐다
  (아래 「관리자 결정 2026-10-11」 보스 포털). 짝짓기(입구→가장 먼 출구)는 [ASSUMED].
- **失衡** (`6824d528` ← `cdf2bd5c`, `36470218` ← `1db84d79`, PR #392 아이디어; PRTS 失衡位移机制·失衡免疫·推力-位移近似对应表·推与拉·特殊机制 静态刚体):
  밀린 적은 受力等级별 位移时间(−2 0.2 s … 3 35/30 s), 당긴 적은 1 s(−2 이하 0.5 s) 동안 걷지 않고(恐惧·诱导 포함) 평타를 시작하지 않으며
  스킬·순간이동·스크립트 이동도 멈춘다. 静态刚体는 밀기 0.1 s·당기기 그 창 전체, 이동 0. 浮空·重生·逐火 余烬·경로 APPEAR가 끝낸다.
  弧光锋卫 출혈은 失衡 동안 0.066 s마다 400 — 失衡을 1초마다 확인해 켜고 끔(2026-11-14, 아래 「새 종류 정예」 빙원 가드 줄). 기절이 아님(상태 없음, SP·쿨다운 흐름). 벽에 막힌 밀기는 막힌 곳에서 끝남(아래 「盟约·특질·장비·생성기 2라운드」 失衡 항목,
  최소 0.1 s). [ASSUMED]: 적 능력의 전역 잠금 범위. `_unbalance`의 `_cutAttackStand`(upstream 문맥, `8a64edc9`)는
  `511b9db6`에서 다시 넣음. 클라이언트 슬라이드는 displace fx의 `dur`(`f989dc29`, `render.md` 「upstream 0.2.1·0.2.2 이식 — 렌더」).
- **정수 프레임** (`7813ef43` ← `227ab9e7` + `6de5dec3`, PR #402; PRTS 作战机制/sandbox 「帧对齐机制对攻速的影响」 1프레임 = 1/30 s):
  `ai.js attackCountdown`(0에서 1e-9 이내 = 0) — 오퍼레이터·적 공격 간격, 双眼皮 포탑, 寒檀 S2 고드름; `SkillRuntime.gainSp`가 코스트에서
  1e-9 이내면 충전. 1 s = 30프레임(전엔 31). 정수가 아닌 간격은 여전히 ⌈30 × t⌉(공식 四舍五入과 다른 옛 차이, 그대로).
  golden 전 가족 이동: solo-ABYSS-1 패배(13R) → 승리(LP 5), coop3-ABYSS-5 한 라운드 일찍 탈락.

### 오퍼레이터·엔진 규칙
커밋마다 하나(#298 두 커밋만 하나로).
- 키트: 耀骑士临光 卡西米尔 재배치 감소 5 % 하한 없음 `28ad2980` ← `f14b3a06`(#370) · 信仰搅拌机 S1 보충 = 마지막 배치 `a2fa6e82` ← `7e8b435f`(#325) ·
  歌蕾蒂娅 S3 捕网 반경 1 `4c7eed16` ← `b2510524`(#324) · 异客 S3 雷暴 x-1 마름모 `ea08c23a` ← `a0cd6826`(#322) · 伊内丝 S3 突袭 착지 후 재발동
  `4b739035` ← `6d6fbe92` · 凋亡이 저장 충전 SP도 깎음 `54692ccd` ← `c225559d`(PR #262) · 引星棘刺 S1/S2 회복 = 생명 회복 속도 `a753baa7` ← `42caca3b`,
  DEF 중첩 `95dea8a0` ← `1a67ecc3`, 동률 = 마지막 배치 `e8cc138c` ← `03688c82`(#388; 사이의 白铁 `69d791f9` 줄은 안 받음) · 공격 없는 즉발 스킬은
  공격 간격마다 한 번 `a71bb1e8` ← `4128965a` + `db29acf9`(#298 — 2026-10-11 관리자 결정으로 클라 스킬 클래스대로 바뀜: 아래 「즉발 스킬의 시전」) · 外勤医疗 Touch ACTIVE_RANGE
  `a254e00e` ← `c623550f`(sim만, 카드 UI는 UI 쪽 이식; 「스킬 범위 발동」은 당시 미확정 — 2026-10-11 확정) · 香槟炸弹 은신·수면 적에 안 터짐 `c59e05a7` ← `e733171b`
  (손 이식, `5f98baec` 무적·禁疗은 그때 안 받음 — 관리자 결정, 2026-10-11에 뒤집혀 받음: 아래 「upstream 0.2.3 이식」).
- 望 跟子: `d0031e33` ← `5a045731` 중 跟子 칸 배치 부분만(관리자 결정) — `diy.md` 「跟子 칸에 배치하면 그 跟子가 사라진다」. 전투 시작 跟子는 안 받음(관리자 결정 — 2026-10-11에 뒤집힘: 클라대로 전투 시작에도 붙음, `diy.md` 「되돌리기」), 나머지 하나는 이미 PRTS대로.
- 엔진: 同名效果取最高 3개 이상 `f17d705c` ← `3356b340`(#342; upstream content 테스트는 우리에게 없는 선발 3명이라 버림, sim 단위 테스트가 대신) ·
  帝国炮火先兆者 포탄 3×3 `4e463805` ← `895653fc`(#364, **[ASSUMED]** 충돌 반경 0.25 더함) · 假想敌：骨刺 대상 `e55366ad` ← `c250ff66`(#365 —
  우리 `NO_AIR_KEYS`의 acbunn은 뺌) · 碎铳之簧 5초 추적 `81bbc3c1` ← `f2aec39e`(PR #347, `unbalancedNow` 조건 유지) · 战场#08 보스 경로
  `13e12ca7` ← `8d896e40`(#375, 보스 경로 미리보기도 따라감) · 大帝 加急调派 무한 `9ecabb80` ← `ca671f2f`(#328) · 不可对空 효과가 炎佑에 안 닿음
  `0561223d` ← `977215e1`(위 「적 비행 유닛 공격 전수 조사」 표 밖의 다섯 효과: 죽음 폭발·水遁忍者 漩涡·鼎沸·祈祷邀约·胄 칼날 — 갑주 칼날은
  `NO_AIR_KEYS`에서 뺌, 골극과 함께 따로 커밋) · 刷新时 특질 시점 `ea8f8790` ← `ce2bd75b` · 속사 저격수 비행 우선 `d2522a11` ← `4bd154e3`(#205, 관리자 결정,
  `upstream.md` 「일부러 안 가져온 것」 줄 고침) · 频次 器物·보스 소환물에 라운드 적 효과 `b27cebc2` ← `e33ee3db`(PR #272, 반올림은 2026-10-10 올림으로 바뀜 — 아래 「卫戍协议 버프 그래프」,
  `data/config.json`은 build-data로 재생성 — supplyHp 키만; golden roster 36·bonds 1·fields 11·matches 15).
- 안 받음(관리자 결정): `5f98baec`(香槟炸弹 무적 — 2026-10-11 관리자 결정으로 받음, 「upstream 0.2.3 이식」) · `38d4c3e4`(余 文火慢炖 층 없는 맹약 — PRTS 「仍然对其生效」대로) · `5a50f7b5`(REA-Y 공속 엔진화, 보류).

### 기습 · 아이템 · 진행 · 서버 도구
커밋마다 하나.
- 기습(突袭 맹약): 양쪽 절반이 다 찬 필드(2인 연합방어·최종 공세/숨겨진 핵심 2인 필드)에서는 팀원 절반에도 착지 `9bcdc98d` ← `cfd3c672`
  (`Battle.onFieldBoard`, upstream 주인 결정 2026-10-07 — 2026-10-10 공식 클라로 확인·일부 바뀜, 아래 「卫戍协议 버프 그래프」; 혼자인 연합방어의 빈 절반·솔로 보스 필드의 다른 절반·손패/임시 정비
  구역 줄은 그대로 막힘; 울피아누스 S3 【移动】은 `onOwnBoard` 유지. upstream의 0.2.1 설계 절(§26.1)·`docs/history/0.2.1.md`는 우리에게 없어 주석은 이 절을 가리킴) ·
  은신(隐匿) 지상 적에게도 점프, 사거리 안 은신 지상 적은 「范围内没有敌人」을 깸 `350de2c0` ← `48a2d37e`(GitHub #316, upstream 주인의 공식 게임 관찰
  2026-10-08 — 은신 쪽은 2026-10-10 공식 클라로 확인, 「사거리 안」은 공식 「자기 칸+앞 칸」으로 바뀜). 관리자 결정 2026-10-09(두 가지 모두 받음).
- 소모 아이템도 교체 창 `4976cf69` ← `8cef750e`(GitHub #263, 관리자 결정 2026-10-09): PRTS 卫戍协议/帮助 §装备 「达到上限强行佩戴会改为替换装备：指定一件已佩戴装备
  替换为将要佩戴的装备，并销毁被指定的装备」 — 装备时销毁 예외 없음. 고른 장비(없으면 가장 오래된 것)를 효과 전에 떼고, 효과가 통하면 파괴, 거부되면(정예에 박사
  투영) 되돌림. 우리 `7cf09006`(일반 박사 투영만)을 대체 — `upstream.md`의 그 줄에 「대체됨」. 금빛 박사 투영도 꽉 찬 일반 오퍼레이터에는 이제 창을 띄움.
- 두루마리(画卷) `36738089` ← `19c7b268`(#389) · `6cefc0f1` ← `ac423184`(PRTS 画卷 备注 「获得的装备为未装备状态」) · 소환사 판매 칸 `539f7cd7` ← `d07d97dc`
  (PR #309) · 아무것도 못 준 소모 아이템 알림 `7deda2c5` ← `8c763097`(#401, ko 2줄 `ko/ui.json`).
- 윗줄 캡슐 = 공식 「처치+누수 / 예정 수」 `d9ab4e92` ← `b4bc89ad`(PR #308; 분열·소환·보스 소환은 분자·분모 밖이나 LP·완벽 작전에는 그대로; golden은 total
  열·snaps만, 결과 동일) · 연합방어/보스 2인 필드는 필드 자체 resolved `ea192a77` ← `1a880699`.
- 도베르만(전략) 교편(教鞭) 공식 3택 — **서버만** `5bcc4ccd` ← `56a7b918`(act2autochess choice_event hunter_band_1 PERSONAL_CHOOSE, PRTS 「于3个战术特训的
  悬赏任务中选择一项」); 클라이언트·문구는 UI 쪽 이식(`ui.md`). 최종 공세·숨겨진 핵심에서 전술 특훈 완벽 보상 `0f8995f7` ← `05eb2b80`(조건 **[ASSUMED]**: 승리·실제 결과·
  자기 필드 누수 0) · 그 지급을 b.progress `leaksBy`와 대조 `b73b9f91` ← `66a228c6` · 봇이 사거리 0 중장을 길 칸에 먼저 `7b398771` ← `e6321457`(PR #339,
  range_table 「0-1」 = (0,0) 한 칸).
- 서버·도구: 빌드 태그에 server/sim·shared·data `53379078` ← `8597b66d` · b.start를 sim 로드 전 pending `d1319c71` ← `d84b961c`(우리 진단 `recordError` 줄 유지) ·
  build-data --refresh 실패 시 옛 캐시 안 씀 `fdb7a109` ← `063408e4` · SP_VERIFY 8 ms 조각 `683d7b71` ← `a2a3f524`.

## upstream 0.2.3 이식 (2026-10-11)
upstream v0.2.3과 그 뒤 미병합 PR 가운데, 우리에게도 같은 버그가 있고 공식 근거와 어긋나지 않는 것(비공개 비교 기록 — 공식 클라 대조와 그
5차 구현과의 중복 점검 포함). 커밋 메시지에 upstream 해시를 적는다. 5차가 이미 고친 것(赤刃明霄陈 S3 공중 발동, 赫德雷 S2 원소 손상, 克莱门莎 전략의
켜진 맹약 조건)과 플레이어 결정 대기(전략 차례 50 s 등)는 뺐다.
- **`708caf7d` 중 전투 4건 + 문구** (PRTS 근거, upstream 설계 기록 28.25):
  - 「N번째 공격마다 기절」 적(粉碎攻坚手·码头水手, `archetypes.js nthAttackStatus`)이 그 타격으로 쓰러져 곧바로 다시 배치된 오퍼레이터(不屈·M3茧甲)에는 기절을 걸지 않는다 —
    `ai.js enemyAttack`이 `attack` 훅에 `targetDeployments`(타격 순간의 `deploySeq`)를 넘김. 2026-12-13부터 그 기절은 SP 스킬의 시전이라(아래 「적 스킬 = 일반 공격 차례」
    SP 스킬) `archetypes.js stunSkill`이 타격 앞뒤의 `deploySeq`를 견준다.
  - 음유시인 지속 회복(`professions.js installBard`, 浊心斯卡蒂 키트의 특성 전환)은 기절 중에도 계속된다(오라). 클라 근거: 회복은 프리팹 능력
    `AuraAbility`가 붙이는 버프이고, `Entity.OnTick`·`AuraAbility.OnTick`에 기절 검사가 없다(관리자 노트, 그 밖의 호출 2개는 이름 미확인).
  - 黄沙罗盘(+萨尔贡浓茶)의 SP는 阻回(`noSp`)와 지속 스킬 중 잠금을 무시한다 — `skills.js gainSp(…, { ignoreLock })`. 클라: 템플릿
    `act1autochess_acarm103_buff`의 `ModifySp` 셋 모두 `_forceFlag` → `SpController`가 `spRecoverStopped` 검사를 건너뜀. `init_sp`는 원래 `'init'`이라 같음.
  - 가상적 铳 【未尽的告解】: 다른 铳이나 碎铳之簧 중 하나라도 있으면 감쇠, 없으면 바로 해제, 피격 때도 다시 판정(첫 타격·동료가 사라진 직후).
    → 2026-10-17 공식 클라대로 바뀜: 아래 「假想敌：铳 【未尽的告解】 감쇠 대상」.
  - 렌더러를 못 불러온 토스트: 「기기가 3D 불가」 → 「잠시 못 불러옴, 새로고침」(en·ja·zh-TW·ko).
  - golden: `fields` boss-boss_4-solo(음유시인 회복이 기절 중에도). 테스트 `test/content/community-round26.test.js`(upstream), `enemies_bosses` 铳 감쇠.
- **蕾缪安 수배** (`85b694f2`, GitHub #428, PRTS): 수배 타이머는 이 오퍼레이터마다(출처별) 따로 돌고, 처음 셀 때만 선택 가능해야 하며, 붙은 뒤에는 이어서
  라테란 범위 안에 있는지만 본다. 그녀가 퇴각·쓰러지면 그녀의 타이머·표식만 지운다. 수배 칸은 공격 범위(엔진 추가 사거리)와 함께 스킬 발동 범위
  (`addTriggerRange`)에도 들어간다. 스킬 자동 발동(위 절)은 초기 사거리만 보므로, 이 줄이 없으면 수배 대상만 있을 때 공격 중이어도 스킬이 켜지지 않는다.
  upstream이 뒤에 붙인 `attackOnly`(다음 평타 때만 확인, `f3658a0d`)는 공식 「0.2 s마다 곧바로」와 반대라 받지 않았다.
  golden: roster 016·018·035·036·045, fields boss_1·5·7-pair·hidden-boss_9-pair(모두 蕾缪安이 있는 판). 테스트 `test/content/lemuen-wanted-023.test.js`(upstream).
- **远牙가 준 특질의 傀儡师 몸 바꿈** (`3f19b598`, GitHub #415·#429, 플레이어 확인): 远牙가 준 `garrison_108_a/b`는 傀儡师가 <替身>으로 바뀔 때·<本体>로
  돌아올 때(`dollSwap`)도 층을 얻는다(부여량·배치당 상한·켜진 맹약 확인은 그대로). **[추정 — 미확인]** 관리자 노트: 공식에는 「远牙가 준 것만」이라는
  구분이 없고, 배치 때 발동하는 특질 템플릿 `act2autochess_gar_event_onstart`(ON_BUFF_START)는 몸 바꿈 때 버프가 다시 시작되면 다른 배치 때 특질(106·107·124·143·155)도
  다시 발동할 수 있다. 버프 재시작 여부는 C#에서 못 읽어 upstream 범위대로 둠. golden 변화 없음. 테스트 `test/content/fartooth-doll-swap.test.js`(upstream).
- **塞雷娅 S1 急救는 적이 없어도** (`e86c7c83`, GitHub #406, PRTS): 스킬 범위의 HP ≤ 절반 아군이 있으면 적이 없어도 시전하고 그녀의 다음 공격이 치료가 된다.
  침묵·공격 간격은 그대로. 클라: AUTO 스킬이라 모드 자동 발동을 타지 않고 `NextAttackOrCombatSkill`이 아군만 찾는다(적·공격 상태 조건 없음).
  upstream의 黍·凯尔希·思衡托 부분(`triggerEnemies`)은 우리 풀에 없어 뺐다. 테스트 `test/content/heal-triggers-023.test.js`(upstream의 塞雷娅 케이스).
  **시전 시점은 2026-10-29부터 공식대로** — 아래 「오퍼레이터 스킬 발동 시점 묶음 B」 B1.
- **假想敌：管의 “余音” 펄스 큐** (`f3658a0d` 중 `bosses.js echoHit`): 피격 펄스 ↔ 반격(벤델라 등)이 서로 동기로 불러 훅 깊이 32 제한에 걸리던 것 → 펄스를 쌓아
  지금 펄스 뒤에 FIFO로 처리(치명타가 만든 펄스도 유지, 타이머·난수 추가 없음). **[ASSUMED]** 순서(upstream도 [ASSUMED]). golden: `fields` hidden-boss_10-solo.
  테스트 `test/content/echo-counter-023.test.js`(upstream).
- **浊心斯卡蒂 S1 × 坚守 2단계 되넘김 금지** (upstream PR #464 by @HappyTanuki, 원본 커밋 `e9a2e27c`): 한쪽이 옮긴 피해는 다른 쪽이 다시 옮기지 않는다(전에는 둘이
  서로 넘겨 훅 깊이 제한까지 갈라져 전투가 멈춤). 클라 근거: 두 분담(`DamageSplit`, `AutoChessDamageSplit`)이 옮긴 몫에 `SharedFlag 7 SKIP_MODIFIER_EVENT`를
  붙여 어느 ON_TAKE_DAMAGE 그래프도 다시 보지 않는다. upstream v0.2.4가 손본 판(`6bfc0827`: 분담 효과마다 첫 적용은 허용, 몫 보존)은 이 점에서 공식과
  달라 원본 PR을 가져왔다. golden 변화 없음. 테스트 `test/content/skadi2-stead-loop.test.js`(PR).
- **밀린 적은 미는 쪽을, 당긴 적은 원래 방향을** (`4980ee78`, GitHub #418·#427을 공식 클라대로 고침, 렌더만): upstream은 밀기·당김 모두 「원래 방향 유지」
  (기여자 영상 野鬃 S2·莫斯提马 S3·歌蕾蒂娅 S1/S2)였다. 공식 클라: `Enemy.KnockBack`은 changeFaceByDirection이면 `FaceTo(-direction)` — 미는 쪽을
  봄. 밀기 노드 `Nodes.Knockback`·`KnockBackWithDirection`은 true, `KnockBackWithCharacterDirection`은 `!_dontChangeFaceByDirection`(기본 false)을
  넘긴다. 당김 `Nodes.DragTowardSource`는 false, 갈고리 `Enemy.BeginPull`/`StillPull`/`EndPull`은 방향을 안 바꾼다. 그래서 `displace` fx의
  `face`: 밀기 'push'(미는 쪽 = 이동 반대, 좌우 성분이 없으면 그대로), 당김 'keep', 그 밖의 직접 이동은 없음(이동 방향). 미끄러지는 동안 스냅숏 속도로
  뒤집지 않는다(`render/units.js slideTo`). upstream 영상은 적이 원래 미는 쪽을 보고 있던 경우라 두 규칙이 같아 보였다. 전에는 밀기·당김 모두 이동 방향을
  봤다(둘 다 공식과 반대). **[ASSUMED]** 薄绿 S2의 안쪽 밀기도 같은 노드(그녀 반대쪽을 봄). golden 변화 없음. 테스트 `test/render/unitview.test.js`·
  `test/sim/displace-fx.test.js`.
- **松果 S2 공격 단계는 배치마다 처음부터** (upstream PR #462 by @Xinglan233, `8ebdcf5d`, PRTS 松果 S2 备注): 단계 카운터를 `unit.mem.pinecnS2Uses`로 따로 두고
  배치 때 0으로(엔진 `activations`는 누적 그대로). 클라: 카운터 `PassiveOneOfBuffAbility.m_attachCnt`가 `DoSetData`에서 0이 된다(재배치 때 다시 불리는지는
  추적 안 함, 관리자 노트). golden 변화 없음. 테스트 `test/content/kits_pinecn.test.js`(PR).
- **家族徽章 + 叙拉古正装: 은신이 풀린 직후 첫 타** (upstream PR #461 by @Xinglan233, `a173a470`): 은신 해제를 0.25 s 성장 주기가 아니라 피해 순간에 읽는다.
  전에는 해제 직후 첫 타가 다음 주기 전에 들어가면 추가 진피해가 빠졌다. 연속 타격이 같은 처리에 다시 들어오기 전에 보너스를 먼저 소모한다.
  golden 변화 없음. 테스트 `test/content/family-crest-timing.test.js`(PR), `items.test.js`.
- **深池逐火 余烬/火灰: 막힌 채 쓰러져도 새 余烬은 은신으로 시작** (upstream PR #465 by @CXUtk, `78032541`): 전사의 저지를 먼저 풀고 余烬의 은신 버프를
  붙인다(`archetypes.js husk`). 전에는 반대 순서라 그 저지 끝이 새 은신을 3 s 꺼서, 막아 주던 오퍼레이터가 다음 적을 잡아도 원거리·스플래시가 余烬을
  약 2 s 칠 수 있었다(0.1.2 §22.8의 **[ASSUMED]** 순서, 「죽지 않는 은신 적」 제보 대응). 클라 근거(EN 클라, 레포에는 이름만):
  `Enemy.DoFakeDeath`가 `Enemy.ReleaseFromBlocker`(→ `Character.RemoveBlockee`)를 먼저 부르고, `Enemy.States.RebornState`는 그동안
  BLOCK_FREE·INVINCIBLE·UNBALANCE_IMMUNE(마스크 0x128)을 준다. 余烬 모드(`enemy_1288_duskls` 프리팹 `Modes/Prop`)는 재생이 끝날 때 `Unit.DoReborn` →
  `SwitchMode`로 켜지고, 거기 달린 재능 `Invisible`(`ToggleablePassiveBuffAbility` + `AdvancedCompoundToggleChecker`: `_isInitToggled` 1,
  `_disableWhenBlocked` 1, `_restoreDelay` 3, `_disableDuringReborn` 0, 버프 `common_t_invisible` = INVISIBLE)이 붙는 순간 켜진다. 막혀 있으면 매 틱
  끄고 풀린 뒤 3 s에 다시 켠다. 그래서 전사의 옛 저지는 새 은신에 창을 열지 못하고, 余烬 자신의 저지만 3 s 창을 연다. 이어서 余烬의 `BornAnim`(Start)
  버프가 무적·저지 불가·失衡 면역을 주고, 그것이 끝나면 빈 자리가 있는 저지 오퍼레이터가 다시 막아 보이게 된다. 사용자 기억(「저지된 채 쓰러지면 아주
  잠깐 은신되었다가 다시 보였다」 = 은신으로 시작 → 같은 오퍼레이터가 다시 막음)과 맞는다. 0.1.1 제보(아무도 못 치는 余烬)는 돌아오지 않는다: 余烬은 걷고
  막을 수 있으며, 막히면 보이고 죽는다. 공식에서도 余烬을 잡는 방법은 빈 저지 자리·반은신(反隐)·많은 타격이다.
  **재생은 두 단계이고 일어설 때도 한 번 더 있다**(2026-12-10, 공식 클라에서 확인 — `RebornTalent.AssignData`의 `rebornTime`은 블랙보드 `duration`, 없으면 1이고 이 적들의
  데이터엔 없음): 쓰러지면 `RebornState` 1초(전사 모드 그대로, 무적·저지 불가) → `Unit.DoReborn`이 모드 `Prop`으로 바꾸고 그 모드의 `Revive[Trigger]` 버프가 `BornAnim` 스킬을
  켬(`TriggerAbility` → `TriggerEnemySkill`; `Start` 클립 1초 동안 무적·저지 불가·부유 면역, 서 있음) → 남은 시간 걷는 불씨 → `Prop`이 붙은 지 `interval`(10초) 뒤 `SwitchToRebornState`로 다시
  `RebornState` 1초(상태 청소, 저지 풀림, 무적) → 전사로 일어섬. 쓰러진 때부터 1 + 10 + 1 = 12초. 가상적: 재생(`enemy_9010_acpupp`)도 같은 구조지만 `BornAnim`에 클립 키가 없어
  그 단계가 0초다(1 + 15 + 1). 시뮬 `archetypes.js husk`: fx `ember` form `fallen`(1초, 아직 은신 아님) → `ember` form `husk`(은신·무장 해제 버프와 `:inv` 무적 `born`초 — 데이터
  `skillCast.bornanim.dur`) → `revive` `kind: 'rise'`(둘째 재생 시작) → `revive` form `revived`. 이전에는 재생 1초 하나에 불씨 은신이 처음부터 켜졌고 10초 뒤 바로 일어섰다(11초).
  golden: roster 001·003·025·034·048, bonds bond-maniShip-high, matches solo-ABYSS-1·coop4-FUNNY-6·solo-HARD-9-boosted. 테스트
  `test/sim/ember-initial-stealth.test.js`(PR), `test/sim/feedback2-surtr-stealth.test.js`(PR로 갱신), `test/match/ember-stealth-real.test.js`(실제 대전 경로).
- **香槟炸弹(샴페인 폭탄, `token_10031_swire2_gdtrap`)은 공식 클라대로** (2026-12-11, 공식 클라에서 확인 — 토큰 프리팹과 스킬 프리팹 `sktok_swire2_gdtrap`).
  upstream `5f98baec`(PR #476 by @Siornya)의 「무적·禁疗」(관리자 결정 2026-10-11)은 관리자 결정 2026-11-26으로 걷음: `champagneHold`(피해 취소·流失 되돌림·禁疗)와 `untargetable`을
  없애고, 스와이어 디 엘리건트 위트의 폭탄과 소환물 키트 폭탄이 키트 하나(`tokens.js champagne`)를 쓴다.
  - **피해**: 프리팹에 무적·禁疗·不可选中 버프가 없다(붙는 버프는 겉모습 `token_gdtrap_passive[eff]`와 모드 전환 `token_swire2_s`뿐). 대신 루트 `Token` `_category`가 2
    TRAP_OR_ITEM이라(데이터 `trapCategory`, 아래 「치료 금지와 孤立」 고무 불릿) 적·투사체·칸·아군의 DEFAULT 선택기가 하나도 안 닿는다 → HP 1000은 이 모드에서 그대로다. 눈에 보이는
    결과는 편차 때와 같고, PRTS 「即使自身生命值未满…」은 HP 바를 늘 숨긴다는 말(`_alwaysHideHp`)이다.
  - **누가 터뜨리나**: 선택기가 `AdvancedSelectorBaseOnOwnerTile`이라 칸 상자에 충돌체가 닿은 적 가운데 **지금 칸(`Enemy.get_rootTile`)이 폭탄의 칸인 적만** 남긴다(`OnPostFilter`).
    충돌체만 걸친 적은 못 터뜨린다(2026-10-17에는 이 거르기를 못 봐 충돌체로 두었음). 지상·선택할 수 있는 적(은신·수면 제외) 가운데 어그로가 가장 높은 적 하나(`_postFilter` HATRED_DES).
  - **때**: 놓인 뒤 태어남 상태(1초)가 끝나야 공격을 시작하고, 공격은 클립 `Attack` 0.2초 그대로다(`_timeMode` FROM_ANIMATION — 공격 간격으로 안 늘림) → OnAttack 0.2초에 피해. 대상은 시작할 때
    고른 적이고 그사이 칸을 떠나도 맞는다. 피해량은 때릴 때의 주인 공격력 × `atk_scale`, 피해의 출처는 폭탄(`SetAtkScaleAsHostBasedFixed`), 停顿은 첫 타격에.
  - **3초 뒤**(`duration_switch`): 모드 `M2`(`MultiMeleeAttack`)로 바뀌어 0.1초 사이로 두 번 친다(`_onlyFeedActiveBuffToFirstOne`). 전환이 휘두르는 도중이면 그 공격은 값 없이 사라지고 새로
    시작한다(`Ability.DoDetach`의 정리 + `_restartFSM`).
  - **사라짐**: 시전이 끝날 때(ON_CAST_END — 끝난 이유와 상관없이) `swire2_token[withdraw]`가 거둔다. 대상이 먼저 죽어 아무도 못 쳐도 폭탄은 쓰인다.
  - **던지기 = 공격 차례 하나** (2026-12-11, 공식 클라에서 확인 — S2 모드 프리팹, `AbilitySelectableGroup`·`AbilityStandard`·`CastOnTileAbility`·`TileSelector`): 묶음의
    쿨다운은 공격 간격이고 시전 시작에 돈다(`ResetCooldown(true)`); `_clearInternalCooldownWhenFinish`는 끝날 때 **자식** 능력의 쿨다운만 비운다. 던지기는 `Skill_2`(1초)를 공격
    간격에 맞춰 휘두르고 OnAttack(0.333 × 배율)에 폭탄이 놓인다 — 평타(0.2)보다 늦어 PRTS 「短暂延长攻击抬手间隔」. 다음 행동은 시작에서 공격 간격 뒤. 시작 조건은 동전과 빈 칸 하나.
    칸은 그때 고르고(`_selectTargetTiming` 1), 빈 칸이 없어졌으면 `TARGET_DEAD`로 끝나 쿨다운을 돌려받고 동전도 남는다. 동전은 던질 때 든다. 타격 전에 기절·빙결·무장 해제면 동전은
    남고 간격은 간다. 칸은 `_filterType` 7 `BETTER_ENEMY_WITH_COLLIDER`(`kits/shared/tier1.js betterEnemyTiles`, diy.md 「에벤홀츠 S2 잔상 칸 순서」): 지상 적이 선 빈 칸 →
    x-6 안 지상 적(오퍼레이터 칸에 겹쳐 선 적 등)에게 가장 가까운 빈 칸 → 무작위. 구현 `op-swire2.js bombTurn` + `ai.js startTurn`(S1 치유와 같은 길, 「스와이어 디 엘리건트 위트 S1
    동전 치유」). 전에는 쿨다운이 차면 그 틱에 놓고 바로 공격했고, 둘째 순서(가장 가까운 칸)가 없었다. [화면 미확인]
    golden: roster-006·008·027, bonds 다섯(아래와 같은 판), matches coop8-HARD-3·coop2-NORMAL-70-diy, 이펙트 이벤트 골든. 재발 방지: `test/content/swire2-heal-turn.test.js`.
  - 화면: 시뮬이 'swing'(클립과 공식 시전 이펙트 `token_swire2_attack_01_hit`)과 'tokenMode' `M2`(둘째 이펙트)를 보내고, 그려 넣던 폭발(`champagneBomb`)은 뺐다. [화면 미확인]
  - golden: roster-006·008, bonds bond-investShip-low·bond-kjeragShip-low·bond-siracusaShip-low·bond-victoriaShip-low·bond-yanShip-high(샴페인 폭탄이 나오는 판), 이펙트 이벤트 골든. 재발 방지: `test/content/feedback7-champagne-hold.test.js`,
    `test/sim/collider-tile-effects.test.js`(칸 경계), `test/render/summon-attack-fx.test.js`(이펙트).
- **香槟炸弹은 琳琅诗怀雅와 함께 떠난다** (upstream `23b1279d` — PR #872 by @zasx77771의 좁은 이식, upstream #871; 관리자 결정 2026-11-15 「받음」, 손 이식):
  스와이어 디 엘리건트 위트(琳琅诗怀雅, `char_1033_swire2`)가 쓰러지거나 철수하거나 영구 철수하거나 연합 방어 시작 때 강제 퇴장(`FORCED_EXIT`)하면, 필드에
  남은 그녀의 샴페인 폭탄(`token_10031_swire2_gdtrap`)이 모두 `expired`로 떠난다(`tokens.js installOwnerExit` — 폭탄마다 걸어 그녀의 키트 폭탄과
  소환물 키트 폭탄 둘 다). 그녀가 떠난 같은 틱 뒤에 놓인 폭탄은 `death`를 못 받으므로 제 배치 때 바로 떠난다. 다른 플레이어의 폭탄은 그대로.
  근거(공식 클라에서 확인 — upstream은 근거 없는 추정으로 둠): S2 스킬 프리팹 `skchr_swire2_2`의 추가 능력(`ExtraAbility0`)이 그녀에게 버프 `swire2_skill_2[kill]`(템플릿
  `die_to_kill_token` — ON_OWNER_FINISH → KillTokens, 조건 없음)을 건다. 망·미틈·에벤홀츠·W와 같은 길이다. 스킬의 추가 능력은 배치 때 붙고 스킬이 끝나도
  떼지 않으며(`BasicSkill.OnBorn`·`OnSkillEnd`), ON_OWNER_FINISH는 퇴장 이유와 상관없이 돈다(`Entity.OnFinish` → `Buff.OnOwnerFinish`). 내구 규칙(위 줄)은 그대로다.
  upstream의 엔진 전체 소환물 회수(`_recallSummons` + `KEPT_ON_OWNER_EXIT`)는 키트들의 주인 퇴장 훅과 겹쳐 받지 않음(upstream과 같은 판단).
  golden: roster-008(폭탄이 끝까지 남지 않음 — upstream도 같은 판이 움직임), 규정 golden 그대로. 재발 방지: `test/content/r81-champagne-owner-exit.test.js`(upstream 판, 규정 선발 건 뺌 + 실제 대전 경로 1건).
- **외근 의료(外勤医疗, 전략)의 맵 캐릭터는 어그로 순서가 오퍼레이터보다 앞** (upstream PR #451 by @YinqiMargatroid, `3b57f727`): 예비 오퍼레이터-메딕(预备干员-医疗)
  또는 Touch(정예 2명 이상)는 우리 sim에서 `battleStart` 때(정예 수를 센 뒤) 만들어지지만 `aggroSeq`를 맨 앞(−1)으로 둔다(`Battle.spawnToken preBattleAggro`,
  `tokens.js spawnMapChar`, `bands/battle.js installMapChars`) → 같은 도발 단계면 적이 오퍼레이터를 먼저 고른다. 배치 이벤트·`deploySeq`는 그대로.
  upstream v0.2.4는 표시 부분만 받고 「어그로 순서는 그대로」였다 — 관리자 결정 2026-10-11로 PR 원본을 받음. 클라 근거(EN 클라, 레포에는 이름만): 이 둘은 레벨
  predefine이고 `BattleController._CreatePredefinedCharacter` → `Character.BuildAsPredefined` → `Character._BuildAtInternal`이 `m_createdTime =
  fixedPlayTime`을 찍은 뒤 `Character.UpdateHatred`(아군 위협도 = 생성 시각 기반 + 도발 단계)를 부른다. predefine은 레벨을 불러올 때
  (`_LoadPredefinedData`) 지어지고 오퍼레이터는 그 뒤 자동 배치로 들어오므로 생성 시각이 앞 = 위협도가 낮음 = 나중에 맞음. **[추정]** Touch 교체본이 언제
  지어지는지(`auto_chess_change_map`이 불러올 predefine 목록을 바꾸는지)는 추적 못 함 — 정확한 순위는 [ASSUMED]. 공용 필드에서 두 플레이어의 맵 캐릭터끼리는 동률.
  golden 변화 없음. 테스트 `test/content/bands.test.js`(PR: 두 변형의 우선순위, “萨米的意志” 冰凌 선택), `test/match/touch-aggro-real.test.js`(실제 대전 경로).
  표시 부분은 `render.md` 「upstream 0.2.3 이식 — 렌더」.

### 관리자 결정 2026-10-11 (D1 공식 데이터 갱신 · D2 전략 차례 50 s · D8 공용 카드 풀)
- **공식 표 갱신 + 乌尔比安 모듈 「前路」 CRU-Y** (upstream `2e122873`의 乌尔比安 키트 부분, 손 이식): `node tools/build-data.mjs --refresh`로 zh_CN 표를
  2026-10-05 판에서 2026-10-11 판(Kengxxiao/ArknightsGameData master)으로 바꿨다. `data/*.json`에서 바뀐 것은 `chess_char_5_05_b` 모듈 `uniequip_003_ulpia`와
  그 모듈의 从不混淆的方向(소환물) 변형뿐이다. battle_equip_table: 단계 1 = 최대 HP +360·공격력 +100, 특성 `damage_scale` 1.1(「对被阻挡的敌人伤害提升至110%」).
  키트: 그의 모든 피해(스킬·닻 포함)가 **어느 아군에게든** 저지된 적에게 ×1.1(`hit` 훅 `dmg.mul`). 단계 2·3의 재능 변경(다른 深海猎人의 처치도 층,
  9층에서 저지 +1, `add_block_cnt_stack_cnt`·`block_cnt`)도 키트에 넣었지만, 모드의 5단계 정예는 모듈 단계 1이라 재능 판이 그대로여서 작동하지 않는다
  (upstream과 같음). 클레멘티아(오퍼레이터)는 `LOCAL_DIY_PICKS`에 없어 `data/backups.json`에 들어가지 않았다(선발 추가는 관리자 결정 대기).
  표의 다른 변화(새 오퍼레이터·적·이벤트, 阿兰娜 재배치 80→70, 行箸 특성 문구, `sortIndex`·`sortId`)는 우리 데이터에 닿지 않는다. 모듈 이름 한국어는
  KR 클라에 아직 없어 우리 번역 「'앞길'」(`public/i18n/ko/data.json`), 모듈 아이콘 `cru-y`는 `data/assets.json`에 추가.
  golden: roster-019(로스터 변형 순서상 그 판의 乌尔比安이 CRU-Y)·roster-038(같은 오퍼레이터의 모듈 변형이 한 칸씩 밀림) — upstream과 같은 두 사례.
  테스트 `test/content/ulpia-cruy-023.test.js`.
- **협동 전략(분대장) 선택 차례 30 s → 50 s** (upstream `708caf7d`의 `common.js`·`build-data` 부분): `BAND_TURN_SECONDS` 50 = `data/config.json timers.bandTurn`.
  근거: upstream 관리자의 공식 협동 플레이 보고(2026-10-10, upstream 설계 기록 28.25) — 차례마다 50 s. 클라 근거는 간접: 차례 마감 시각은 서버 값(stepTs)이라
  클라에 없고, 클라 막대는 표 `autoChessData.enterStepList` `BAND_CHECK` `time` 50 / `hintTime` 15로 그린다(관리자 노트의 공식 클라 대조). 그전 30 s는 플레이 제보
  #4로 정한 [ASSUMED]였다. 클라 카운트다운은 서버의 `m.public.draft.turnSeconds`를 쓰고, 그 값이 없을 때의 기본값(`gameLogic/phases.js`·`server/match/gamedata.js`)도 50.
  golden 변화 없음(협동 golden 매치의 차례는 AI 좌석이라 곧바로 고름). 테스트 `test/match/draft.test.js`·`test/ui/bandDraft.test.js`·`test/docs-consistency.test.js`.
- **공용 카드 풀 = 공식 측정 표, 협동 ×2, 拟态物质는 풀이 비어도** (GitHub #430·#485; upstream PR #477 `fa9da2d8`과 v0.2.4 `6bfc0827`의 풀 부분을 비교해 섞음).
  근거: 路标档案馆 「路标月报 #2」(bilibili BV1eLXXBqEgF, 2026-03-29) 표 — 두 upstream 판이 같은 영상, 같은 숫자를 인용. 공식 표(activity_table act2autochess)와
  공식 클라에는 풀 수가 없다(서버 규칙. 클라의 `chessPool`은 자기 분대 설정).
  - 수: 独立模拟(솔로) 12/14/18/16/8/5 + 예외 Ⅰ 普罗旺斯·德克萨斯·跃跃·古米·格雷伊 10, Ⅱ 风丸 8, Ⅱ 赫默·休谟斯·砾·蒂比·调香师 12. 同盟模拟(협동)은 그 ×2(예외 포함,
    인원과 무관, `economy.coopPoolMultiplier` 2). 缪尔赛思 4 예외는 시즌 1 영상(BV1JWy3BkEpt, 2025-11-18)에서 온 것이라 뺐다(이번 시즌 표는 Ⅵ 모두 5).
    예외는 `tools/build-data.mjs`가 이름 → 일반 말 id로 찾는다(이름이 없으면 빌드 실패). 두 판 모두 같음.
  - 선발(自选) 슬롯의 개인 재고: 협동에서 공용 풀과 같이 ×2 = 16/10(관리자 결정 2026-10-11, PR #477과 같음 — 처음 이식은 v0.2.4대로 8/5였음).
    공용 풀만 ×2면 협동 상점에서 선발 몫이 솔로의 약 절반이 되므로, 선발 몫을 솔로와 같게 둔다. 영상 표에는 선발 행이 없고(upstream 0.2.4 기록 §29.8),
    공식 클라에도 풀·재고 수가 없다(상점은 서버, `GetChessSquad(chessId, playerIndex)`는 플레이어별 오퍼 대응만) → **[ASSUMED]**(선발 재고 자체가 원래 [ASSUMED], `diy.md`).
  - 소유는 늘 정해진 수를 차지: 일반 1·정예 3(风丸의 2장 합성 정예도 3), 지급·합성·승급이 재고를 넘어도 다 차지하고(`take(…, { overdraw: true })`) 내부 잔량은 음수가
    될 수 있다. 상점·굴림·`left()`는 0으로 자른다. 그래서 한 장 팔아도 소유가 상한 위면 다시 안 열린다. **v0.2.4를 따름**(영상 2:30–4:00 「소유·특수 지급」, upstream 기록 29.8).
    PR은 이 부분이 없어, 풀이 다 차면 의태 물질이 여전히 아무것도 못 준다(솔로 Ⅵ 정예 3 + 일반 2 = 5).
  - 拟态物质(아이템): 2장 가졌으면 3장째를, 아니면 같은 맹약 오퍼레이터를 **재고와 상관없이** 준다 — 같은 맹약 후보는 남은 장수 가중이 아니라 이 판에 있는(보이고
    금지 아님) 정체 중 균등(`rollChess` `ignoreCounts`), 6단계까지. 「다른 오퍼레이터로 바꾸지 않음」(#207)은 그대로. **v0.2.4를 따름**(영상 ~3:00, #485 제보 주장과 같음).
    후보 정체가 하나도 없을 때만 「같은 맹약 오퍼레이터 없음」 알림. 「풀에 X가 없음」 알림 문구는 쓸 곳이 없어 지웠다(en·ko).
  - 풀 확률 곡선은 그대로(재고 수만 바뀜).
  - **상점 굴림 = 장수 가중 [추정·서버·화면: 공식 확률은 공개된 적 없고 상점 굴림은 서버 규칙]**: 칸마다 상점 단계 이하 기물의 남은 장 전체에서
    한 장을 뽑는다(`SharedPool.roll`). 단계별 확률표는 따로 없고 등급 비율도 남은 장수에서 나온다(공식 표 `shopLevelDataDict`에도 칸 수·승급 가격뿐).
    처음에는 upstream 설계 연구의 임시 기본값이었다(`docs/research/00-INDEX.md` §3). 반대 주장: 「잔여 수는 확률에 영향이 없고, 1장이라도 남은 기물은
    모두 같은 확률」(bilibili BV1k5sm6vEqx, 이하 「정체 균등」). 공식 플레이 녹화에서 6단계 상점 새로고침을 센 결과(2026-11-23, 예측은 금지 맹약 추첨·선발
    칸을 넣어 계산):
    - 맹약 상반기 64번(320칸): 5단계 49장(15.3 %)·6단계 20장(6.3 %, 95 % 구간 4.1–9.5 %). 장수 가중 예측 약 14.8 %·7.1 %에 맞고, 정체 균등 예측
      약 22 %·17 %와는 어긋난다(6단계만으로 p ≈ 10⁻⁷; 정체 균등의 예측은 장수와 상관없어 상반기 장수 표에 기대지 않음).
    - 맹약 하반기 13번(65칸): 6단계 7장(10.8 %). 장수 가중(후반 소진에 따라 7–13 %)과 정체 균등(17–19 %) 사이라 판정하지 못한다. 규정은 센 기록이 없다.
    - 그래서 **세 시즌의 상점 규칙이 같다면** 정체 균등은 아니고 장수 가중과 맞는다. 시즌마다 규칙이 다른지는 가려지지 않았다. 「등급은 서버의 따로 된
      확률표로 정하고 그 등급 안에서는 남은 기물 중 균등」인 변형도 등급 비율로는 가려지지 않는다(같은 등급 안의 가중은 한 기물을 모아 같은 등급
      대조군과의 등장 비율을 봐야 한다). 집계와 계산은 관리자 노트.
  - **장비 공용 재고 — 관리자 결정 2026-10-11로 받음** (v0.2.4 `6bfc0827`의 장비 부분, 처음 D8 이식에서 뺀 것; GitHub #466). 근거는 같은 영상
    ~1:30(upstream 기록 29.8 표). 재고는 **솔로·협동 같음**(×2 없음): 단계별 4/6/7/8/7/3, 예외 简易通讯机 5 · 蜂鸣器·防暴盾·浓缩嗅盐 6 ·
    寻呼模块·伪装服·拉特兰桥夹 7 · 商业包装方案 2(`economy.itemPoolCopies`·`itemPoolCopiesOverrides`, 이름 → 일반 장비 id는 `tools/build-data.mjs`,
    이름이 없으면 빌드 실패). `pool.js SharedItemPool`이 모든 플레이어의 손·임시 칸·장착 장비를 그때그때 센다(일반 1, 고급 2). 표시는 아무것도 잡지 않음.
    재고가 못 대는 획득은 일어나지 않는다: 상점 장비 칸·장비 굴림(`rollItemId`·choices 장비 풀)·보상 제시·机变 장비 카드 생성에서 빠지고, 구매·보상 선택은
    돈을 쓰기 전에 `SOLD_OUT`(2026-11-24부터는 이미 뜬 카드라 재고를 넘겨 산다 — 「상점에 이미 뜬 장비 카드도 재고가 0이어도 산다」), 앞 사람이 재고를 다 쓴 机变 장비 카드는 「库存不足」(재고 부족)로 못 고름(차례 시간 초과·AI·하네스도 건너뜀), 효과 지급은
    「装备库存不足，未获得该装备」 알림 후 없음, 整备는 고급의 두 번째 칸이 없으면 산 장비를 일반으로 두고 충전을 쓰지 않는다(재고 없는 장비는 그대로 고급).
    상업 포장 계획 「한 판 최대 2번」(#466 영상)은 **동시에 2개**로 읽음 — 하나가 소유를 떠나면 세 번째를 살 수 있다(upstream과 같음).
    **[ASSUMED]** 소모·파괴·탈락으로 소유가 끝나면 재고가 풀림(영상은 소유 모형만 보여 줌). 상점 장비가 아닌 효과 전용 장비는 상한 없음. 장비 확률은 그대로(재고는 자격만 거름).
    공식 근거 확인: 공식 표(activity_table act2autochess `trapChessDataDict`·`trapShopChessDatas`·`constData`)에 재고 필드 없음, 공식 클라의 상점 상태
    (`PlayerAutoChessV1Activity.AutoChessGame.Store` — `charGoods`·`trapGoods`가 각 상품의 id·가격만)에도 없음 → 서버 규칙이라 영상이 유일한 근거.
    우리 쪽 차이: upstream에 없는 것 — AI가 재고가 떨어진 상점 장비 칸·보상 장비를 고르지 않음(`bot.js`; 그 전엔 구매 실패로 쇼핑을 멈췄다),
    「库存不足」 띠는 선택 중 띠의 움직이는 막대 없이(`.spcard__busy--soldout`). 테스트 `test/match/shared-stock.test.js`(upstream 그대로),
    `test/match/item-stock-real.test.js`(실제 대전 경로: 협동 2인 商业包装方案, 실제 전투 뒤에도 장착분이 셈, 파괴 뒤 세 번째 구매, 상점 굴림), 재고에 걸린 기존 테스트는
    upstream처럼 채우는 장비를 바꿈(board·feedback1-placement·morph-bonds·scroll-copy-merge·sell-capacity·choices).
    golden: matches 2개만 — coop2-NORMAL-8-serverrun(9라운드 ai_1 판부터, 여전히 승리, 팀 LP 38 → 24), coop4-ABYSS-7(12라운드 ai_2 맹약, 결말 같음).
    대부분의 판은 재고 상한에 닿지 않는다(upstream은 공용 카드 풀과 함께 받아 18판이 모두 움직였다).
  - D1과의 관계: 새 표(10-11)에도 풀 수 필드는 없어 영향 없음.
  golden: matches 18개 전부(솔로 8 — Ⅰ/Ⅱ 예외·缪尔赛思 5 / 협동 10 — ×2). 테스트 `test/match/pool.test.js`(수·overdraw·선발 재고·风丸), `test/content/items.test.js`(拟态物质),
  `test/data.test.js`.

## upstream 0.2.4 이식 (2026-10-11)

upstream v0.2.4(`bc50cac0`)·그 뒤 PR과 새 이슈 중 관리자 결정(2026-10-11)으로 받은 sim 쪽. 영상 근거는 路标档案馆 「路标月报 #2」(bilibili BV1eLXXBqEgF, 2026-03-29).

### 특질이 직접 주는 장비는 공용 장비 재고 밖 (upstream PR #496 `1d1ff3b1`, GitHub #488·#491·#495)
- 회귀: 장비 공용 재고(위 D8 「장비 공용 재고」)가 효과 지급도 모두 `itemPool.canGain`으로 막아, 缪尔赛思(오퍼레이터)의 〈获得时〉 变形同构体(6단계, 재고 3)가
  네 번째부터, '变形者集群'(전략)의 5·10·15라운드 지급도 재고가 차면 「装备库存不足」 알림만 띄우고 안 줬다.
- 근거: 영상 「卡池相关机制」 7번 — 诗怀雅·卡涅利安·耶拉·缪尔赛思가 얻는 장비 수에는 상한이 없다. 공식 표·클라에는 재고가 없다(서버 규칙, 위 D8).
- 동작(PR 그대로): 표의 `SERVER_GAIN_EQUIP` 특질이 주는 장비 — 盟约之币(诗怀雅, 특질 133) · 迅捷作战粮(卡涅利安·蜜蜡, 같은 특질 49) · 谢拉格不融冰(耶拉, 92) ·
  变形同构体(缪尔赛思, 76)와 그 고급 — 를 `GameData.isTraitFixedItem`으로 알아보고, 그 특질의 지급과 같은 장비를 주는 전략 지급
  (`preparation_start_gain_chess_from_round`, 곧 变形者集群)은 재고 검사를 건너뛰고 말에 `noPool`을 달아 재고를 차지하지 않는다(`SharedItemPool.held()`가 건너뜀).
  상점 구매·다른 효과 지급은 같은 장비라도 그대로 재고에 묶인다. 전략의 `requirePool: false`를 장비에 그대로 넘기지 않는 것도 PR 그대로 — 그러면
  马克维茨(전략)의 商业包装方案 세 번째가 풀린다(#466).
- 蜜蜡(오퍼레이터)는 卡涅利安과 같은 특질(`garrison_49`)이라 같이 면제된다. 영상 7번 목록에는 蜜蜡가 없다 — PR은 특질 정체로 정해 넷 + 蜜蜡가 된다 **[ASSUMED]**
  (영상 목록이 卡涅利安만 든 것은 같은 특질의 대표로 읽음).
- **[ASSUMED]**(PR): 면제 장비끼리만 합친 고급이 면제를 이어받고, 산 것과 섞어 합치면 재고를 센다 — 산 것의 몫만(1칸, 고급 말의 `poolHeld`,
  `SharedItemPool.copiesOf`; 2026-10-22까지는 2칸이라 재고 상한 1인 맞춤 규칙 판(`custom-pool.test.js` 협동 판, 谢拉格不融冰)에서 상한을 넘었다).
  면제 장비의 整备는 두 번째 재고 칸을 기다리지 않는다.
- 풀에서 뽑는 특질(洛洛 91 `SERVER_POOL_EQUIP`, 焰尾 149 `SERVER_POOL_CHAR`)과 R11 상점 이벤트의 盟约之币 칸 등 다른 경로는 그대로 재고에 묶인다(PR 그대로).
- 테스트 `test/match/shared-stock.test.js`(PR의 셋 + 다섯 오퍼레이터가 바닥난 재고에서 각자 장비를 받음). golden 변화 없음.

### 라운드 기본 자금 (2026-12-11)
- **규칙**: 라운드 시작에 들어오는 기본 자금은 두 시즌 모두 4·5·6·7·8·9·10·11이고 8라운드부터 11로 고정이다(`min(3 + 라운드, 11)`, 난이도·협동·1인 같음).
  규정 고속 시뮬레이션(`mode_single_funny`)만 6·7·8·9·10·11, 6라운드부터 11이다(`min(5 + 라운드, 11)`). 전에는 모든 모드가 9라운드부터 12였다.
- 이 11은 기본 자금이 늘다 멈추는 값일 뿐이다. 예견·기적 같은 맹약, 특질, 전략, 현상금으로 받는 자금은 그 위에 따로 더해지고, 가진 자금의 총액에는 상한이 없다.
- **근거**: 공식 표에 이 값이 없다(서버가 준다). 공식 화면은 라운드 시작 배너 「获得 +X」로 보여 준다.
  - 맹약 하반기: 공식 플레이 영상(https://www.youtube.com/watch?v=FK65XLu_DFc)의 13·14라운드와 히든 코어(15라운드)가 모두 11(관리자 확인 2026-12-11 —
    혼(`char_4039_horn`)이 5단계 정규 기물이라 하반기). 1~3라운드 4·5·6은 공식 소개 이미지와 스크린샷(`docs/research/01-core-rules.md`).
  - 규정: upstream `3189aff4c`가 공식 녹화를 라운드마다 읽은 것 — 규정 등급 1(BV1fnWn6QEf9, 14라운드 전부, 추가 자금 없음), 규정 등급 20(BV12ZWP6pE7m)과
    다인 초월(BV13LWM6BEvY p1·p8)은 현상금·전략 몫을 빼면 같음, 고속 시뮬레이션(BV1MyWn6TEBq) 한 판.
  - 옛 상한 12는 2024년 첫 위수 협의의 값을 옮긴 추정이었다. upstream은 맹약을 아직 12로 둔다.
- [추정·화면: 맹약의 4~12라운드와, 규정 등급 2~19·다인 표준·험지·극한은 읽은 화면이 없어 같은 식으로 둠]
- **코드**: 값은 `tools/build-data.mjs`의 `ROUND_INCOME`·`SEASON_MODE_INCOME` 한 곳. 생성된 `config.economy.income`(모드가 따로 가지면 `modes[m].income` 먼저)을
  `GameData.income`이 읽는다. 서버 기본값과 `audit.js`에 되풀이하던 12는 없앴다.
- 테스트 `test/match/economy.test.js` 「income = min(3 + r, 11)…」. 재발 방지: 원인 제거 — 값을 생성기 한 곳에서만 읽음.

### 상점에 이미 뜬 오퍼레이터 카드는 재고가 0이어도 산다 (관리자 결정 2026-10-11, GitHub #498)
- 근거: 영상 ~2:55 — 넷이 함께 한 상점 갱신 실험에서 星源(오퍼레이터) 카드가 아홉 장 동시에 떴고 모두 사서 팀이 13장 이상을 가졌다(재고를 넘음).
  재고는 상점이 새로 뽑는 것만 거르고, 이미 뜬 카드의 구매는 막지 않는 것으로 읽음. 공식 표·클라에 재고가 없다(서버 규칙, 위 D8).
- 동작: `economy.js buy`의 오퍼레이터 칸 재고 검사(`pool.left < need` → `SOLD_OUT`)를 뺐다. 구매는 지급과 같이 `acquireChess`의
  `take(…, { overdraw: true })`로 복사본을 차지해, 내부 잔고가 음수가 되고 `left + 소유 = 상한` 불변식은 그대로(위 D8 「소유는 늘 정해진 수를 차지」와 같은 길,
  `pool.js` 머리 주석). 공개 `left()`·굴림은 0으로 자르므로 재고가 바닥난 카드는 새로 뜨지 않고, 한 장 팔아도 소유가 상한 위면 다시 안 뜬다. 얼려 둔 칸도 이미 뜬 카드.
- **[ASSUMED]** 영상에 없는 것: 선발(自选) 칸과 그 개인 재고(`DiyStock`)에도 같은 규칙. 보상 제시(승급 보상·특수 갱신·아이템 제시, `prep.js pickReward`)의
  오퍼레이터 카드도 2026-11-24부터 재고를 넘겨 받는다(관리자 결정 2026-11-24, upstream `221e6b8d`를 따름 [추정·화면: 영상은 상점 카드만 보여 줌]). 그 전에는
  재고가 0이면 `SOLD_OUT`이었다.
- 장비 카드: 2026-10-11에는 재고가 0이면 그대로 `SOLD_OUT`으로 두었다(#498 댓글의 「장비도 같을 것」은 개인 의견, 영상 근거 없음). 2026-11-24부터는 장비도 산다 — 아래 절.
- AI: 전에는 재고가 0인 오퍼레이터 칸을 사려다 `SOLD_OUT`으로 그 준비 단계의 쇼핑을 멈췄는데, 이제 산다(`bot.js`는 바꾸지 않음).
- 테스트 `test/match/shared-stock.test.js`(협동 둘이 같은 카드를 마지막 한 장에서 둘 다 삼, 내부 잔고 −1, 그 카드는 더 안 뜸, 보상 제시도 재고를 넘겨 받음 — 잔고 −2),
  `test/match/economy.test.js`(재고 0에서 구매 → 잔고 −1, 팔아도 다시 안 열림)·`test/match/diy-shop.test.js`(선발 재고 0에서 구매)는 맞는 쪽으로 고침. golden 변화 없음.

### 상점에 이미 뜬 장비 카드도 재고가 0이어도 산다 (관리자 결정 2026-11-24, upstream `72ebd9f3`·upstream #624)
- 동작: 상점의 장비 칸(동결해 라운드 시작을 넘긴 카드 포함)과 보상 제시(오퍼레이터 보상 카드도 같음 — 위 절)(아이템 제시·전략의 장비 제시, `prep.js pickReward`)에 이미 뜬 장비 카드는 공용 장비
  재고가 그 뒤에 바닥나도 산다(`economy.js buy`·`pickReward`가 `acquireItem(…, { displayed: true })`). 재고가 덮지 못한 장 수는 그 조각에 `overStock`으로
  붙고(일반 1·진급 2 중 모자란 만큼), 합성으로 진급 장비가 되면 진급 장비가 이어받는다(`_mergeItem`). 조각이 판에서 사라지면(파괴·소모·임시 칸 정리·탈락)
  표시도 같이 사라진다. 공개 `left()`는 0에서 잘리므로 재고가 바닥난 장비는 소유가 상한 아래로 내려갈 때까지 상점·제시에 새로 뜨지 않는다.
- 그대로 재고에 막히는 것: 효과의 지급(「장비 재고가 부족해 장비를 얻지 못했습니다」), 새 제시·굴림, 결정(机变) 장비 카드(앞 사람이 마지막 장을 가져가면 「재고 부족」),
  정비(진급 장비의 두 번째 장).
- **[추정·화면]**: 공식 녹화에 장비 카드를 재고를 넘겨 사는 장면은 없다(위 오퍼레이터 절의 영상은 오퍼레이터 카드만 보여 줌). upstream 관리자가 2026-10-14에
  오퍼레이터 규칙을 장비로 넓힌 것을 따랐다. 공식 클라 상점에는 재고 상태가 없으므로(#466) 재고 0인 카드를 회색으로 그리지 않는다(upstream #624의 처음 요청).
- upstream과 다른 점: upstream은 빚을 경기 장부(`SharedItemPool.debt`)에 적고 조각이 판을 떠나는 길마다 갚는다. 여기서는 표시를 조각에 붙여(`overStock`, 이미
  있던 `poolHeld`와 같은 방식) 판을 떠나는 길을 하나하나 고치지 않는다. 판 검사기(`invariants.js`)는 「소유 − 표시 ≤ 상한」을 본다.
- AI도 그 카드를 산다(`bot.js`의 재고 건너뛰기를 뺌).
- 재발 방지: `test/match/shared-stock.test.js`(상점·보상 카드를 재고를 넘겨 삼, 합성이 표시를 이어받음, 지급·제시·굴림은 그대로 막힘, 표시 없는 초과는
  검사기가 잡음), `test/match/item-stock-real.test.js`(실제 판 경로: 동결 카드가 라운드 시작과 전투를 넘긴 뒤 재고 0에서 구매).

### 谢拉格不融冰(쉐라그 만년빙)은 모든 피해 출력에서 굴림 (GitHub #489)
- 근거: 클라 버프 템플릿 `act1vautochess_acarm003_buff` = `ON_OUTPUT_DAMAGE` → `Dice(prob)` → `c2e_cold`(대상에게). 평타 이벤트가 아니라 피해 출력마다다.
  제보는 阿斯卡纶(선발 오퍼레이터) 재능의 초당 피해에 안 걸린다는 것. upstream은 아직 안 고침.
- 동작: `items/effects/status.js chess_item_5_02_e`가 `onAttackEnemies`(평타 대상마다) 대신 `onDamageEnemies`(피해 한 번마다 — 평타·스킬·범위 피해의 대상마다·지속 피해,
  元素损伤·아이템 발동 피해·처치타는 빼는 우리 공용 도우미, 催泪瓦斯·突袭手雷와 같음)로 굴린다. 확률·寒冷 시간(일반 12 % / 1.5 s, 고급 20 %)은 그대로.
  회피된 평타는 피해가 없으니 이제 안 굴림.
- 테스트 `test/content/items.test.js`(「every damage instance procs」에 일반·고급 추가 — 평타 없이 스킬 범위 피해 두 번에 寒冷). golden은 이 장비를 든 전투가 움직임
  (커밋 메시지·보고에 사례 목록). 그중 roster-047(仇白이 일반·고급 둘 다 듦)은 초반 37 s의 동결 한 번에서 갈라져 판이 뒤집힌다(처치 140 → 77) — 장비 동작의
  오류가 아니라 같은 시드의 연쇄 차이로 확인(寒冷 적용 10 → 23회, 동결 적 시간 0.4 s → 7 s).

### 白面鸮(프틸롭시스)가 복사한 歌蕾蒂娅·余의 준비 시작 증정은 「같은 줄 세 명」을 건너뜀 (GitHub #473, upstream `6bfc0827`)
- 근거: 제보자의 공식 플레이 영상(bilibili BV1XJSoBzEFB 2:30–2:38)을 upstream 관리자가 확인 — 白面鸮가 앞 칸 歌蕾蒂娅(오퍼레이터)·余(오퍼레이터)의 특질을
  복사하면, 白面鸮 줄에도 원래 오퍼레이터 줄에도 세 명이 없는데 증정이 나온다.
- 동작(upstream 그대로): 디스패처가 복사 실행에 `copiedFrom`(원래 오퍼레이터의 말)을 기록하고, `garrisons/prep/shared.js rowCondition`은 「복사한 쪽이 白面鸮,
  원본이 歌蕾蒂娅·余, 준비 시작(`SERVER_PREP_START`)」일 때만 조건을 통과시킨다. 원래 오퍼레이터의 자기 증정은 여전히 자기 줄을 검사한다.
  塞雷娅(오퍼레이터)의 복사·다른 특질·다른 줄 조건은 바꾸지 않음(영상이 이 두 경우만 보여 줌 — upstream도 넓히지 않음).
- 테스트 `test/content/garrisons_meta.test.js`(두 원본 × 白面鸮 줄 · 원본 줄 있음/없음 8가지, upstream 그대로).

### 클라 전투 결과의 선발·보충 오퍼레이터 이름 (GitHub #469, upstream `6bfc0827`)
- 문제: 클라이언트가 돌린 전투의 결과(`fields.js validateClientResult`)가 유닛 이름을 말 기록에서 가져와, 선발(自选) 오퍼레이터는 빈 칸 기록의
  「甄选干员」으로, 补位(보충) 오퍼레이터는 원래 말 이름으로 나왔다. 서버가 돌린 전투는 맞았다.
- 동작(upstream 그대로): `specBounds`가 서버의 편성(전투 스펙)에서 보드 유닛마다 이름을 정한다 — 선발은 그 선택(`diyRecordOf`), 보충은 `gd.standIn`.
  결과의 보드 유닛 이름은 이것을 쓰고, 클라가 보낸 이름은 여전히 믿지 않는다. 표시만이고 전투 규칙과 무관.
- 테스트 `test/match/clientCombat-review.test.js`(선발 克莱门莎·보충 하나, 위조 이름 무시 — upstream 그대로).

### 洛洛의 定制品·焰尾의 오퍼레이터 풀은 영상 실측 가중치 (관리자 결정 2026-10-11, upstream PR #497 `b612487b`)
- 근거: 영상 「卡池相关机制」 6번 — 洛洛(오퍼레이터) 〈获得时〉 「洛洛的定制品」 = 维式重锤 10 · 战栗/坚固/加速/灼燃维式重锤 각 2 · 有限加速器 1 · 护盾无人机 4 ·
  激光发射器 4, 焰尾(오퍼레이터) 〈获得时〉 오퍼레이터 = 野鬃 10 · 灰毫 10 · 远牙 3. 풀 내용은 서버 규칙이라 공식 표·클라에는 없다(`SERVER_POOL_EQUIP`·`SERVER_POOL_CHAR`).
- 전: `pool_equip_rockr` = 특수 维式重锤 넷 균등(플레이테스트 #4 「특수 维式重锤는 洛洛나 维多利亚에서 얻는다」의 읽기), `pool_char_pinus` = 45/45/10 추정.
- 동작(PR 그대로): `tools/build-data.mjs buildChoices`의 두 풀만 `weighted`로 바꿈(`data/choices.json`에서 이 두 풀만 움직임). 특수 维式重锤 넷은 여전히 상점에서
  안 팔고(`SHOP_EXCLUDED_ITEMS`) 이 풀과 `pool_equip_vict`(维多利亚 25층, 넷 균등 그대로)에만 있다 — 플레이테스트 #4의 말은 그대로 맞고, 洛洛 풀이 그 넷만은 아닐 뿐.
  상점에서 파는 넷(维式重锤·有限加速器·护盾无人机·激光发射器)은 `rollItemId`의 `weighted` 길에서 공용 장비 재고(`itemPool.canGain`)에 걸리고, 焰尾 풀은 공용 오퍼레이터
  재고에 남은 복사본이 있는 것만 뽑는다(둘 다 전과 같음; 위 「특질이 직접 주는 장비」의 면제 대상이 아님).
- 영상은 가중치(상대 빈도)만 준다 — 표에는 `assumed: true`를 남김(PR 그대로).
- 테스트 `test/match/pool.test.js`(维多利亚 풀 넷 균등 / 洛洛 8종 가중 표·모두 나옴·维式重锤가 특수 해머보다 확실히 많음 / 焰尾 10·10·3). golden은 洛洛·焰尾를 얻는
  매치가 움직임(커밋 메시지에 사례 목록).

## upstream 버그 이슈 이식 (2026-10-15)

upstream 새 버그 이슈와 거기 붙은 수정 PR 중 이식한 sim 쪽(관리자 결정 2026-10-15). upstream PR은 병합 전 브랜치의 diff를 손으로 붙였다.

### 盟约之币·骑士储蓄罐는 장착 때만 자금 — 바로 销毁는 0 (upstream #641, PR #644 되돌림)
- 10-15에 PR #644를 붙여 정비 구역(손패·임시)에서 바로 销毁해도 장착과 같은 자금을 줬다가 되돌렸다(관리자 결정 2026-10-17).
- 근거: 그 커밋이 근거로 든 「upstream 관리자의 공식 확인」은 PR 작성자의 주장이었고, upstream 관리자는 PR을 병합하지 않고 닫았다(2026-10-15).
  공식 설명은 「装备时销毁，并获得……资金」(장착할 때 파괴되며 자금), #641 댓글에서 일본 서버 플레이어 둘이 바로 销毁하면 자금이 없다고 적었다.
- 동작: `builtinMeta.js`의 `equip_destory_gain_random_coin`은 `onEquip`만(무작위 자금 `min`–`max`). 바로 销毁·넘침 파괴·임시 칸 정리·합성은 모두 0.
- 테스트 `test/content/items.test.js`(바로 销毁는 손패·임시 모두 0, 장착 경로 테스트는 그대로). golden 변화 없음(10-15 이식 때도 없었음).

### 刷新时 특질이 贾维 증정보다 먼저 (upstream #627, PR #642)
- 문제: 贾维(전략) 【团伙行动】의 6번째 수동 刷新 증정 拉普兰德(오퍼레이터)가 이미 있던 일반 拉普兰德 둘과 정예로 합성되면, 디스패처가 전략(밴드)을 특질보다
  먼저 돌려 두 일반 복사본이 이미 사라진 뒤라 그들의 「本回合首次主动刷新」 叙拉古 +4층이 없어졌다.
- 근거: PRTS 「卫戍协议：盟约_下半/PRTS盟约记录」(PR이 인용 — 일반 拉普兰德 첫 刷新 +4 · 정예 +8, 贾维 증정은 수동 刷新 6번째마다). 그 둘의 내부 순서는 PRTS에 없다 — **[ASSUMED]**(PR 그대로):
  刷新 순간 판·손패에 있던 말의 특질이 먼저 정산된다.
- 동작(PR 그대로): `effectsMeta.js` 디스패처가 `onRefresh`에서만 특질(`_garrisons`, 刷新 시작 때 찍은 말 목록)을 전역·전략·맹약보다 먼저 돌린다.
  아직 첫 刷新을 안 쓴 일반 拉普兰德마다 +4가 그 刷新에 들어오고, 증정이 만든 새 정예는 다음 수동 刷新에 +8(새 말은 카운터 0 — 위 GitHub #169 결정 그대로),
  이미 쓴 복사본은 다시 안 준다. `onPrice`(특질 먼저)와 그 밖의 훅 순서(전역 → 전략 → 맹약 → 특질 → 장비 → 효과)는 그대로.
- 테스트 `test/match/feedback1-meta.test.js`(실제 `g.refresh` 경로, 쓴 일반 0·1·2장 × 증정 합성 → 정예 다음 刷新 +8 → 같은 라운드 반복 없음; 옛 순서에서 0·1장
  경우가 실패함을 확인), `test/match/meta.test.js`(`onRefresh`는 특질 먼저, `onPrepEnd`·`onPrepStart`는 전역 → 전략 → 맹약 → 특질). golden 변화 없음.

### 凯瑟琳 【定向投放】은 突变细胞도 준다 (upstream #631, PR #634)
- 문제: 凯瑟琳(전략) 【定向投放】(조달 센터를 올릴 때마다 장비 3개 중 1개, `pool_equip_kathe`)이 상점 판매 장비만 뽑아, 상점이 팔지 않는 突变细胞(돌연변이
  세포)가 절대 안 나왔다(제보자 20판).
- 근거: #631 댓글의 공식 플레이 영상 3개 — https://www.bilibili.com/video/BV1XmUhBhEtw/ ·
  https://www.bilibili.com/video/BV1sUSQBLE93/ (「凯瑟琳分队甚至能发突变细胞，无敌了」) · https://www.bilibili.com/video/BV1WRQeBNEqW/ .
  제보 본문: 조달 센터 레벨과 무관하게 나오고, 突变细胞를 얻는 전략은 凯瑟琳·昆图斯 둘뿐. 첫 댓글의 스크린숏은 결과 화면뿐이라(11라운드 보상일 수 있다는 반론)
  영상이 근거다. 영상 내용은 이 이식에서 직접 열어 보지 못했다(댓글의 주소·제목 그대로).
- 동작(PR 그대로): `tools/build-data.mjs`의 `pool_equip_kathe`에 `plus: ['chess_item_5_08_e_a']`(`data/choices.json`에서 이 풀만 바뀜), `spDraft.js rollItemId`가
  `items`·`tiers`·전체 단계 목록 뒤에 `plus`를 붙여 균등하게 뽑는다(`weighted` 풀에는 안 씀). 突变细胞는 여전히 상점(`SHOP_EXCLUDED_ITEMS`)·다른 상점 풀·机变
  보급에는 안 나오고, 효과 전용이라 공용 장비 재고가 없다(`itemPool.cap` null). 카드의 출처 표시(`shopExcludedBy`)는 昆图斯 그대로(PR 그대로).
- **[ASSUMED]**(PR): 풀 안 가중치는 균등(52개 중 1개), 이 풀의 효과 전용 장비는 突变细胞뿐(특수 维式重锤 넷은 없음).
- 테스트 `test/match/pool.test.js`·`test/match/feedback5-cathy-pool.test.js`(실제 `g.levelUp` 경로 40판 × 5번 — 突变细胞가 나오고 다른 효과 전용 장비는 안 나옴)·
  `test/content/bands.test.js`·`test/ui/feedback1-offers.test.js`·`test/data.test.js`·`test/docs-consistency.test.js`(PLAYING 문장). golden: `matches` coop4-ABYSS-7만 —
  ai_3이 凯瑟琳이라 R4·R5·R7의 【定向投放】 제시가 풀이 한 칸 늘어난 만큼 같은 시드에서 다른 장비를 뽑았다(그 판에서 突变细胞는 안 나옴).

### 维什戴尔 魂灵之影은 그 필드의 판 위에만 (upstream #557, upstream `347343d7`)
- 문제: 维什戴尔(선발 오퍼레이터)의 재능 死魂灵的余息·S3 爆裂黎明이 魂灵之影(소환물)을 놓는 칸이 「범위 안 + 설 수 있음 + 빈 칸」뿐이라, 보스 필드(최종 공격·숨은 핵심)에서
  아래 줄에 서면 손패·临时整备区 줄(보스 필드 0–1행, `BOSS_RECT` 안)에 소환됐다.
- 근거: 제보 화면(upstream #557)과 upstream 관리자 수정(`347343d7`, PR #558 각색). 공식에서 소환물은 「범위 안의 배치 가능한 칸」(PRTS 备注)이고 손패·임시 줄은
  전투 칸이 아니다(`tile_achand`, 위 「卫戍协议 버프 그래프」 突袭 전장 칸).
- 동작(upstream 그대로): `op-wisdel.js placeWard`의 칸 조건에 `Battle.onFieldBoard(r, c)`(이 필드에 선 플레이어 누구든의 판, `battle/players.js`) — 같은 필드
  팀원의 반쪽은 됨, 보스 필드의 손패·临时整备区 줄과 혼자인 보스 필드의 빈 반쪽은 안 됨, 맞는 칸이 없으면 소환하지 않음(S3 추가 소환도 같음).
- **[ASSUMED]**(upstream 그대로): 혼자인 보스 필드의 빈 반쪽 제외. 突袭 착지는 클라 `IsBattleField`(BOSS_BATTLE = 보스 맵 전체)라 그 반쪽이 열려 있는데,
  魂灵之影 소환이 클라에서 같은 검사를 쓰는지는 대조하지 않았다 — 같다면 빈 반쪽도 공식은 허용.
- 테스트 `test/local-patch-diy.test.js`(upstream 테스트 각색: 보스·숨은 핵심 × 좌우 × 자리 있음/없음 — 재능·S3 모두 临时整备区 줄에 안 감; 팀원 반쪽은 됨·혼자면 빈
  반쪽 안 됨), `test/local-patch-diy-wisdel.test.js`(실제 경기 경로: Match 판 → `battleInput` → `buildBattleSpec` → `createBattleFromSpec`, 혼자인 m02 보스 필드 —
  고치기 전에는 临时整备区 줄에 소환됨을 확인).

### “自在” 부활 뒤 무적은 선택도 안 됨 (upstream #510, upstream `221e6b8d` 일부)
- 문제: “自在”(보스)가 첫 击败 뒤 5초 重生을 마치고 받는 10초 无敌 동안 오퍼레이터가 계속 그를 공격 대상으로 골라(피해는 0) 공격·스킬을 허비했다.
- 근거: PRTS 「“自在”」 천부 「重生结束后进入第二形态，反转自身明晦属性，并获得10s无敌」, PRTS 异常效果 无敌(INVINCIBLE) 「无法被不同阵营选中（属于无法选择类效果）；
  受到的伤害与元素值变为0」(이 이식에서 PRTS API로 직접 확인).
- 동작(upstream 그대로): `archetypes.js reborn`에 `invincibleUntargetable` 선택지 — 켜면 부활 뒤 무적 버프(`ab:reborn:inv`)가 `invulnerable`에 `untargetable`도 단다.
  `leaders.js kitXi`만 켠다. 이미 날아가는 탄은 맞아도 피해 0(무적), 무적이 끝나면 다시 대상이 된다. 스킬 발동은 각 규칙 그대로 — 대상이 필요한
  DEFAULT·ACTIVE_RANGE는 안 켜지고, 범위 안 존재·SP만 보는 SKILL_RANGE·SP_FULL은 켜진다.
- 엔진의 `invulnerable` 일반 의미(피해만 막음)는 그대로다. 부활 뒤 无敌가 있는 다른 적 — 데이터에서 0보다 큰 것은 같은 悬赏 리더인 锏(`Reborn.invincible` 10)과
  扎罗，“狼之主”(`Passive2.invincible_time` 10, PRTS 「获得10s无敌」) 둘뿐 — 도 같은 PRTS 无敌 정의로 선택 불가를 켠다(관리자 결정 2026-10-15). 主角阵营角色는
  `reborn.invincible` 0이라 해당 없다. 锏은 2형태가 隐匿이라 무적이 끝나도 隐匿를 보는 오퍼레이터만 노린다(기존 그대로).
- 테스트 `test/content/xi-post-reborn.test.js`(upstream 테스트 + 실제 경기 경로: Match 판 → `buildBattleSpec` → `createBattleFromSpec`, 무적 10초 동안 공격 0 →
  끝나면 다시 공격; 고치기 전에는 모두 실패함을 확인) + 锏·扎罗 무적 동안 선택 불가. golden: 锏·扎罗를 추가 소환하는 roster-012·013·047.

### 枯朽之种 자폭 = 일반 공격의 탄환 (upstream #611, upstream PR #612 — 각색)
- 문제: 枯朽之种(枯朽萃聚使徒가 소환하는 비행 적)이 대상을 정하면 이동 속도로 걸어가 부딪혀 터져서, 그동안 공격 대상이 되고 느렸다.
- 근거: PRTS 「枯朽之种」 천부 「普通攻击结束时，若自身未持有晕眩/冻结/浮空/沉睡，强制击杀自身」·「攻击弹道飞行速度10」, 공격 범위 반경 2.0(이 이식에서 PRTS API로 직접 확인).
  data(`data/enemies.json`): `rangeRadius` 2, `attackAnim` Attack 0.367 s(타격 0.367), `proj` `projectile_enemy_nhfly` TRACE_TARGET_WITH_SPEED 10.
- 동작(**PR과 다름**, 관리자 결정 2026-10-15 「유지」 — 클라 프리팹이 이 적에 공식 탄 `projectile_enemy_nhfly`를 묶어 둔 것과 PRTS 천부가 근거): 자폭은 그 적의 **일반 공격**이다 — 엔진의 원거리 적 공격 그대로(선딜 0.367 s, 적 공격 대상 순서, 공식 탄환 10칸/s, 물리 피해는 맞을 때,
  쏜 적이 없어도 맞음), 그리고 공격이 끝나는 순간(`attack` 훅) 晕眩·冻结·浮空·沉睡가 없으면 스스로 죽는다(`enemies/fly.js`). 그래서 탄이 나는 동안 노릴 씨앗이
  없다. 기절 등으로 선딜이 끊기면 공격도 자폭도 없고 풀리면 다시 공격한다. 失衡 동안은 공격을 시작하지 않는다(엔진 규칙). 탄환 그림은 공식 프리팹
  (`projectile_enemy_nhfly`, 일반 적 탄환 경로)이라 렌더 작업이 필요 없다.
  upstream PR은 대상을 고르자마자(선딜 없음, 가장 가까운 오퍼레이터) 씨앗 모델 자체를 탄환에 붙여 날리고(무적·선택 불가) 맞을 때 죽였다 — 위 PRTS 천부
  「普通攻击结束时…强制击杀自身」와 다르고, 표적을 잃으면 마지막 자리에서 피해 없이 터지는 `[ASSUMED]`이 따로 필요했다. 우리 방식에서 표적을 잃은 탄은 엔진의
  일반 적 탄환처럼 사라진다. 로고스(우리 풀에 없음) S3 감속 부분은 버렸다.
- 그 판의 마지막 적이 씨앗이면 자폭과 함께 전투가 끝나 날던 탄은 맞지 않는다(엔진: 모든 적이 정리되면 끝, 탄환 정리) — 공식도 마지막 적이 사라지면 전투가 끝난다.
- 테스트 `test/content/enemies_bosses.test.js`(반경 2에서 공격 → 탄 속도 10·대상·발사 순간 씨앗 사라짐·착탄 시간; 기절 중엔 공격·자폭 없음; 실제 경기 경로 Match 판 →
  `buildBattleSpec` → `createBattleFromSpec`), `test/sim/unbalance.test.js`(PR의 失衡 중 발사 없음).

### 假想敌：镜膜 HP +100%는 첫 침묵에 영구 상실 (upstream #481, upstream PR #613)
- 문제: 假想敌：镜膜(REFLECTION 적)의 折射가 법술 저항 +70과 최대 HP +100%를 한 버프로 묶어 침묵 동안 끄고 침묵이 끝나면 다시 켜서, HP 보너스가 되돌아왔다.
- 근거: PRTS 「假想敌：镜膜」 천부 「最大生命值+100%（受沉默影响后失效，无法恢复）」, 능력 수정 「生命值大幅提升，被沉默后永久失效」(PRTS API로 직접 확인).
  저항 +70(`ba.refraction` 「生效时，法术抗性+70」)은 다른 折射 적과 같이 침묵 동안만 꺼진다.
- 동작(PR 그대로): `archetypes.js refraction(res, hpPct)` — HP 보너스가 있는 적(镜膜만)이 처음 침묵되는 순간 `hpLost`를 영구로 세우고 `setForm('stopped')`
  (fx `phase` `{ id, kind: 'stopped', form: 'stopped' }`; 늦게 들어온 관전자는 `fieldMeta()` UnitInfo `form`)를 낸다. 침묵이 끝나면 저항 +70만 다시 붙는다.
  최대 HP가 바뀔 때 엔진이 HP 비율을 유지하므로(`units.js` 「Changing maxHp keeps the HP ratio」) 보너스를 잃어도 현재 HP 비율은 그대로이고, 다시 늘지 않는다.
  다른 镜膜은 제 보너스를 그대로 가진다. 멈춘 팬 모습(B 모델)은 `docs/rules/render.md`.
- 테스트 `test/content/enemies_bosses.test.js`(PR 테스트: 첫 침묵 → HP 보너스·저항 꺼짐·HP 비율 60% 유지·폼 `stopped`·fieldMeta; 침묵 끝 → 저항만 돌아옴; 두 번째 침묵에도
  폼 이벤트 한 번; + 실제 경기 경로 Match 판 → `buildBattleSpec` → `createBattleFromSpec`). golden: `diy` diy-003만 — 그 판(R13 `act1autochess_h06`)의 镜膜들이
  침묵을 맞은 뒤 침묵이 끝나도 HP 보너스가 안 돌아와(10번 상실) 오퍼레이터 피해·처치 숫자가 바뀐다.

### 굴절과 침묵의 차례 (오올헤약 「전승의 종결」 → 굴절 적, 2026-11-20)
- 물음: 오올헤약(`char_4027_heyak`) 제1재능 「전승의 종결」(공중 대상 × atk_scale, 「特殊能力失效」 `silence` 초)의 침묵이 굴절(折射) 적에게 걸리는지, 걸리면 그 타격부터
  굴절 저항 +70이 꺼지는지. 공식 클라에서 확인(EN·CN 프리팹 같음):
  - 굴절은 적 재능 `Talent/refracting`의 `PassiveBuffAbility` 버프 `enemy_refracting`(법술 저항, 블랙보드) — `isSilenceable` 1. 더블린 중장갑 근위병 리더
    (`enemy_1170_dushld_2`)는 침묵 면역이 없고(능력 표시 `SILENCE`), 굴절 적은 모두 같은 버프다.
  - 침묵할 수 있는 버프는 침묵이 걸리는 순간이 아니라 **그 버프 자신의 다음 틱**(`Buff.OnTick`)에 꺼지고, 침묵이 풀린 뒤 틱에 다시 켜진다.
  - 재능은 `PassiveAttachmentAbility`: 공격력 버프 `heyak_t_1[atk_scale_up]`(피해 계산 때 대상이 FLY면 × atk_scale)과, 모든 공격 능력에 덧붙는 타격 버프
    `heyak_t_1[silence]`(`ON_BUFF_START`: 대상의 이동 형태가 FLY면 버프 표의 `silence`를 `silence` 초). 이동 형태는 `浮空`(이상 플래그 LEVITATE) 중이면 FLY다.
  - 투사체가 닿으면 능력 자신의 버프(S1 `heyak_s_1` → 한 대상이면 `heyak_s_1[levitate]`, 만들어지는 즉시 켜짐) → 덧붙은 재능 버프(침묵) → 피해 차례다.
    그래서 S1이 한 대상만 띄우는 타격은 × atk_scale과 침묵을 둘 다 받지만, **그 타격의 피해는 아직 굴절 저항을 그대로 받는다**. 침묵 3초 안의 다음 타격부터 저항 +70이 없다.
- 우리 동작: 같다 — 재능이 타격 때 침묵을 걸고(`op-heyak.js`), `archetypes.js refraction`이 적의 틱에서 `ab:refraction`을 뗀다. 고칠 것 없음.
- 공식 화면과 어긋나는 한 장면: 관리자의 공식 CN 영상(규정 등급 13, 13라운드) 한 장면에서는 이 적이 띄워진 채 S1을 두 번 맞았는데, 첫 타격은 저항 60(70 − 모듈 10)으로
  위와 맞고, 약 0.7초 뒤 둘째 타격도 저항 약 56(아케인 「받은 피해마다 저항 −1」 약 4번)으로 굴절이 남아 보였다. 위 클라 차례로는 둘째 타격이 저항 0이어야 해
  설명되지 않는다. 관리자 결정 2026-11-20: 공식 클라 차례대로 둔다(이 장면은 다시 보지 않음).
- 재발 방지: `test/content/op_heyak.test.js` 「T1 传承终焉 on a 折射 enemy」(실제 적 기록: 첫 S1 타격 저항 70·침묵, 침묵 안 둘째 타격 저항 0).

### 假想敌：淤困은 부착 때 저지자 칸 중심으로 闪现 + 自缚 (upstream #600, upstream PR #559)
- 문제(제보): 假想敌：淤困(ELEMENT 적)이 저지한 오퍼레이터에게 「달라붙지 않는다」. 우리 엔진에서도 부착(저지자 `ab:parasite` — 매초 법술 피해·元素损伤 ×)은 됐지만
  적은 일반 저지처럼 접촉 지점(저지자 중심에서 약 0.7칸 앞)에 서 있었다 — 실제 경기 경로로 확인(고치기 전: 角峰 앞 x 6.7에 멈춘 채 부착). 제보의 「안 붙음」이
  이 위치 차이라는 것은 PR 작성자 댓글과 위 확인에서 미루어 본 것 **[추정]**.
- 근거: PRTS 「假想敌：淤困」 천부 「附着开始时闪现至阻挡者所在地块中心，附着期间持有自缚」·「附着效果在解除阻挡时解除」(PRTS API로 직접 확인).
- 동작(PR 그대로, 이동만 직접 대입으로 줄임): `element.js kitParasite`가 부착하는 순간 적을 저지자 칸 중심(`tileC`, `tileR`)으로 옮기고 경로 캐시(`route.pts`)를 지우며
  `ab:parasiteAttached`(`noMove` + `selfBound` = 自缚)를 붙이고 fx `teleport` `{ id, fromX, fromY, kind: 'parasite' }`를 낸다(그 다음 기존 `beam`). 저지가 풀리거나
  (저지자 퇴각·사망·저지 해제 — 키트 틱 0.2초 안) 적이 죽으면 자박도 지운다 — 경로는 그 칸에서 다시 짠다. 자박라 余 S2 등 「자박 불가」 규칙도 그동안 따른다.
  클라는 `kind: 'parasite'`인 teleport만 짧은 거리라도 미끄러지지 않게 끊어 그린다(`render.md`). 부착 동안 폼 `parasitic`(클라 프리팹 모드 Parasitic, 관리자 결정
  2026-10-15 「공식대로」), 풀리면 폼 `detached`(모드 Default, `Reborn`의 `Start`를 한 번 — 2026-12-13까지 null) — 모습만이고 판정은 그대로(`render.md` 같은 절, 「적 프리팹 모드의 클립」).
- **부착 시점과 闪现**(2026-11-03, 공식 클라에서 확인 — 프리팹 `enemy_9007_acelem`·버프 템플릿): 가상적: 정체는 일반 공격이 없고(applyWay NONE, 기본 모드 `_attack` 없음)
  저지되면 기본 모드의 `Combat` 능력을 저지자에게 시전한다 — 클립 `Parasitic`(1.2초, `_timeMode` FROM_ANIMATION)에 공격 이벤트가 없어 시전은 클립 끝까지 기다린 뒤
  닿고(`_waitForAttackEvent`), 그때 천부 `Talents/1`(`PassiveAttachmentAbility`, 대상에게 `enemy_acelem[to_parasitic]`; `AbilityStandard.OnCastOnTarget` →
  `AbilityAttachment.Apply`)이 저지자를 숙주로 만든다. 그 버프 시작: 적을 모드 Parasitic으로(그 모드에도 공격 없음), 숙주에 `enemy_acelem[parasitic]`(1초마다 법술 피해),
  숙주 칸을 블랙보드에 두고 `BlinkNode`(`_forceToMapPosition`) → `Enemy.Blink(GridPosition)`: 갈 수 있는 칸이면 저지에서 풀고(`ReleaseFromBlocker` — 미끄러짐도 끝)
  칸 가운데에 바로 놓음 → 저지자의 다음 탐색이 거리 0에서 다시 막음(offset 0이라 그 자리). 그리고 `enemy_acelem[check_block]`이 부착 0.2초 뒤부터 0.2초마다 숙주가
  아직 막고 있는지 보고 아니면 부착을 끝냄(모드 Default로, `Reborn` 능력 = 클립 `Start`). 우리: `kitParasite`가 저지된 뒤 1.2초(`PARASITIC_CLIP`)에 부착,
  `_unblock` 뒤 칸 가운데, 부착 시각부터 0.2초(`CHECK_BLOCK_INTERVAL`)마다 확인. 전에는 저지 뒤 키트 틱(0.2초) 안에 부착하고 저지를 그대로 두었다.
  `Combat` 시전의 시작과 끊김(2026-11-03, 공식 클라에서 확인 — 적 상태 기계의 COMBAT 상태): 막히면 COMBAT 상태로 들어가는 그 순간(`CombatState.OnEnter`) 시전을
  시작하고, 시전 중에는 상태가 기다리기만 해서(`OnTick`이 능력이 시전 중이면 돌아감) 저지가 풀려도 끊기지 않고 시작한 오퍼레이터에게 닿는다(그가 필드에 있어야 함 —
  쓰러지거나 퇴각하면 끝) — 닿은 뒤 0.2초 저지 확인이 부착을 끝낸다. 기절(빙결·공중에 뜸·마비도)은 상태를 바꾸고 `OnExit`이 시전을 끊는다(`InterruptIfNot`) →
  다시 막히면 클립 하나를 처음부터. 우리도 같게(전에는 저지가 풀리면 끊고, 다른 저지자로 바뀌면 다시 시작).
  闪现이 실패하면(숙주 칸이 갈 수 없는 칸 — 우리 `groundPassable` 거짓, 2026-11-03 확인): `BlinkNode`가 `Enemy.Blink`의 거짓을 그대로 돌려주고 버프 동작 목록은
  앞 노드가 실패하면 멈추므로(`ActionUtil.RunActions`) `check_block`이 생기지 않는다 — 모드 Parasitic·숙주 피해는 이미 걸렸고, 적은 그 자리에서 막힌 채 붙는다.
  그 부착은 저지가 풀려도 이어지고, 숙주가 필드를 떠나거나(아래) 가상적: 정체가 죽을 때만 끝난다(`to_parasitic`은 `lifeTimeType` INFINITY, 0.03초마다 출처 생존 확인).
  숙주가 필드를 떠나면(퇴각·사망, 闪现 성공·실패 모두) 그 순간 끝난다: `Entity.OnFinish` → `BuffContainer.Clear`가 버프마다 `_FinishBuff` → `to_parasitic`의
  `ON_BUFF_FINISH`(모드 Default·`Reborn`). 우리 `kitParasite`: 闪现 실패면 0.2초 확인 없음, 숙주가 떠난 것은 매 틱 확인(전에는 闪现 실패도 0.2초 확인으로 떼고,
  퇴각한 숙주는 다음 0.2초 확인까지 붙어 있었다). 렌더는 시전 중 클립 `Parasitic`을 아직 틀지 않음(부착 때 한 번).
- 테스트 `test/content/enemies_bosses.test.js`(PR 테스트: 접촉 지점 → 저지 1.2초 뒤 부착·闪现이 저지를 풂·다음 탐색에 다시 막음·저지자 칸 중심·자박·teleport fx·퇴각 뒤 다시 걸음;
  + 실제 경기 경로 Match 판 → `buildBattleSpec` → `createBattleFromSpec`, 角峰이 저지 → 칸 중심·3초 동안 그 자리에서 피해·퇴각 뒤 걸음 — 고치기 전에는 칸 중심 확인이 실패;
  闪现 실패 = 저지 확인 없이 붙어 있다 숙주가 떠날 때 끝, 퇴각한 숙주는 그 틱에 떨어짐).

## upstream 0.2.5–0.3.1 버그 수정 이식 — 매치 (2026-10-17)

upstream 버그 수정 커밋 중 우리에게도 있던 매치(상점·맹약·손패) 쪽(관리자 결정 2026-10-17). 목록은 `upstream.md` 같은 이름 절.

### 娜仁图亚 【见者有份】 장비는 상점 레벨과 무관 (upstream `e53b8d52`)
- 문제: 娜仁图亚(전략) 【见者有份】(짝수 라운드 정비 시작에 장비 2개 중 1개 무료, `pool_equip_narant`)가 상점 레벨 이하 단계만 뽑아, 레벨 1–2 상점에서는
  III단계 이상이 절대 안 나왔다.
- 근거: 커뮤니티 제보 2026-10-14(upstream, 「给的装备都没有超过当前等级的，正常可以刷出更高等级的装备」) + 블랙보드
  `preparation_start_add_special_goods_every_n_round`에 단계 제한이 없음 — 凯瑟琳 【定向投放】(`pool_equip_kathe`)과 같은 꼴.
- 동작: `tools/build-data.mjs`의 `pool_equip_narant`에서 `maxTier: 'shopLevel'`을 뺌(`data/choices.json`에서 이 필드만 바뀜). 상점 판매 장비 전체(I–VI)에서
  서로 다른 둘. 凯瑟琳의 `plus`(突变细胞)는 넣지 않음 — 이 전략이 突变细胞를 준다는 근거가 없다.
- **[ASSUMED]**: 풀 안 가중치는 균등(풀 자체가 서버 쪽).
- 테스트 `test/match/r40a-narant-pool.test.js`(upstream 그대로: 실제 경기 경로 16판, 상점 레벨 1의 R2에서 II단계 이상·VI단계가 나옴),
  `test/content/bands.test.js`(상점 레벨 3에서 상점 장비 둘, 단계 제한 없음).

### 빅토리아 해머·远见·奇迹 밀린 지급은 맹약이 켜지는 즉시 (upstream `16567bbe`)
- 문제: 维多利亚(맹약)가 꺼져 있는 동안(「无需激活」 출처 — 烛煌 등) 25층을 넘긴 维式重锤(빅토리아 해머)가 맹약이 켜져도 바로 안 오고, 다음 구매·획득·판매·합성·
  정비 시작/끝 훅 때까지 밀렸다(흔히 정비 끝). 远见·奇迹(맹약)의 층수 자금도 같은 규칙이라 같이 밀렸다.
- 근거: upstream 관리자의 공식 실기 2026-10-15 — 공식은 맹약이 켜지는 순간(정비 중 세 번째 멤버를 놓을 때) 해머가 온다.
- 동작(upstream 그대로): 새 메타 훅 `onActiveBonds` `{ activated, deactivated }`. `PlayerState.recompute`(`player/round.js`)가 지난 계산과 켜진 맹약
  집합이 다르면 보낸다 — 맹약 셈을 바꾸는 모든 길(정비 중 놓기·옮기기·바꾸기·빼기, 구매·판매·합성·변이, 임시 → 손패, 장비, 효과, 축출)이 거기로 끝난다.
  죽은 플레이어·떨어진 사본에는 안 보냄. `bonds/templates.js HAMMER_HOOKS`·`SETTLE_HOOKS`가 이 훅을 들어 밀린 이정표를 바로 정산하고,
  이정표마다 카운터라 맹약을 껐다 켜도 한 번만. `audit.js`의 지출 효과 키에도 넣음.
- 밀린 이정표가 여럿이면 `payHammers`가 카운터를 먼저 끝까지 올리고 아이템을 차례로 준다(`settleCoins`와 같은 꼴). 전에는 하나씩 올려서, 준 해머의
  `onGain`·`onMerge`가 그 안에서 다음 이정표를 또 지급했다 — 이정표마다 한 겹씩 깊어져, 밀린 것이 여섯 이상이면(중첩 999에서 켜지면 39) 디스패처의
  깊이 한도(`effectsMeta.js MAX_DEPTH` 6)가 나머지 해머의 훅을 버리고 토스트도 여러 번으로 갈렸다. 순환은 아니라 해머 수는 맞았고,
  버려진 훅 가운데 맹약의 밀린 지급은 다음 훅이 따라잡지만 합성을 세는 전략(규정 메커니스트의 '정교한 설계')은 다른 훅 안에서 시작된 긴 지급이면 그 합성을 놓칠 수 있었다.
  재발 방지: `test/match/bond-light-up.test.js`.
- AI 팀원의 배치 리허설(`bot.js createRehearsalSteps`)은 떨어진 사본(`preview.js previewPlayer`)으로 돌아 진짜 상태의 `recompute`를 거치지 않는다 — 리허설
  배치가 맹약을 켜도 아무것도 안 보내고 해머도 안 준다(upstream `ed44ce4d` 이식 전에는 진짜 판에 놓았다 되돌려서 조용한 `recompute`가 따로 있었다).
- **[ASSUMED]**(upstream 그대로): 远见·奇迹 자금과 远见 할인 걸쇠도 해머와 같은 시점(같은 규칙을 쓰므로 — 공식 확인은 해머뿐).
- 테스트 `test/match/bond-light-up.test.js`(upstream: 세 번째 멤버 배치 즉시 해머 한 개·토스트 한 번, 뺐다 다시 놓아도 더 없음, 밀린 이정표 둘 = 해머 둘,
  이벤트 목록·탈락자 없음, 远见·奇迹 임시 → 손패로 켜질 때 자금, AI 배치; 우리: 리허설이 맹약을 켜는 배치를 시험해도 이벤트·해머 없음),
  `test/match/feedback3-prep-end-item.test.js`(정비 끝 해머는 정비 끝 층 획득이 넘긴 이정표로 바꿈, upstream). golden 변화 없음.

### 임시 정비 구역 뒤 숨은 대기열 (관리자 결정 2026-10-17, upstream `92b97ecb` `ae1c21d9`의 대기열만)
- 문제: 손패(정비 구역 10칸)와 임시 정비 구역 5칸이 다 찬 뒤 들어온 것을 잃었다 — 지급·보상 오퍼레이터는 카드 풀로 반환(「整备区已满，获得的干员已返还」),
  합성 정예는 버리고 사본 반환, 아이템 지급은 파기(「…获得的装备已销毁」), 합성·판매·변이로 돌아온 장비는 정예 칸 2개까지 붙이고 나머지 파기, 판매는 장비 둘 곳이
  없으면 `HAND_FULL`로 거절, 범위 밖으로 밀린 소환물은 판에서 빠져 다음 라운드에.
- 근거: PRTS 卫戍协议/帮助 §手牌区 「类似的，临时手牌区也存在溢出，溢出单位无法查看，在临时手牌区出现空位时自动移入」. 클라도 같은 구조 — 가진 기물 목록
  (`PlayerBattleData` charChesses·equipChesses·magicChesses)과 칸 위치(`chessPositionInfos`)가 따로 오고, `ChessMapInfo.UpdateData` →
  `OptimizeHandMap`(임시 → 정규) → `_CheckNoPositionChess`/`_AddNoPositionChess`가 위치 없는 기물을 첫 빈 손패 칸(`GetFirstEmptyHand`: 정규 → 임시)에
  넣고, 빈 칸이 없으면 지우지도 알리지도 않고 위치 없이 둔다(다음 갱신에 다시). 넘친 기물을 지우는 클라 동작·「파기됨」 토스트 키는 없다.
- 동작(upstream 그대로 받은 것): `ps.temp`가 5칸보다 길어질 수 있다 — 앞 5칸이 보이는 칸(오른쪽 → 왼쪽으로 참), 그 뒤가 숨은 꼬리. `stow({ allowTemp })`는
  늘 자리를 찾고(`player/pieces.js`), 오퍼레이터 지급·보상·변이(`acquireChess`), 합성 정예와 돌려받는 장비(`_mergeChess`), 아이템 지급·합성 황금 장비
  (`acquireItem`·`_mergeItem`), 판매·변이·`destroyPiece`의 장비, 지형 변화로 밀린 기물, 범위 밖 소환물 모두 꼬리로 간다. `recompute → _fillHandFromTemp`가
  빈 정규 칸을 보이는 칸(오른쪽 → 왼쪽) → 꼬리(도착 순) 순으로 채우고 꼬리를 앞 5칸으로 당긴다. 꼬리 기물도 합성·재고 계산·마감 처리에 그대로 들어간다.
  `checkItemMerges` 한도는 가진 수만큼(옛 20번 제한은 큰 정비 끝 보상 묶음을 덜 합쳤다). 불변식: 임시 ≥ 5칸, 꼬리가 있으면 빈 칸 없음.
- 보이는 것(관리자 결정 2026-10-17, upstream 그대로): `m.private.temp`는 숨은 꼬리까지 전부 보내고, 클라가 그릴 때 앞 5칸만 그린다(`render/app.js`
  `addList`, 대체 화면 `ui/fallbackField.js`는 원래 5칸만 돎). 정찰 화면(`prepFieldMeta`)은 앞 5칸만 보낸다(upstream도 같음). 꼬리가 있으면 앞 5칸이 차
  있으므로 준비 넘침 확인 창·아래 띠 HAND_OVERFLOW는 그대로 뜨고, 「临时整备区 N 个单位待处理」의 N은 꼬리까지 센다.
  - 나중에 다시 볼 것: 이식 처음(같은 날)에는 「无法查看」대로 `m.private`에도 앞 5칸만 보냈다. 그쪽이 상태까지 숨기는 대신, 꼬리 기물의 uid가 클라에 가므로
    고친 클라는 숨은 기물을 팔거나 옮길 수 있다(서버는 임시 칸 어디든 받는다). 숨은 기물 조작을 막으려면 5칸만 보내거나, 서버가 `idx ≥ 5`인 임시 기물
    조작을 거절하게 한다.
- 받지 않은 것: 대기열(임시 칸)이 있으면 준비 거절(`TEMP_NOT_EMPTY`)과 upstream 문서의 「Ready is refused」 문장 — 공식 클라는 확인 창 뒤 준비한다
  (`ui.md` 「임시 정비 구역이 넘친 채 준비」, 관리자 결정 2026-10-10). 우리 `tempDue` 마감(준비 전 정비 중 = 그 정비 끝, 준비 뒤·정비 밖 = 다음 정비 끝)은
  꼬리 기물에도 조각마다 그대로. 손패가 꽉 찼을 때 상점 구매·모집 카드·보상 고르기를 막는 규칙도 그대로(PRTS 「当常规手牌区全满无空位时，玩家将无法执行使手牌
  溢出的操作」). upstream의 플러그인(DSL) 지급 테스트는 우리에게 플러그인이 없어 안 받음.
- **[ASSUMED]**: 꼬리 안 순서 = 도착 순(upstream 그대로). 클라는 오퍼레이터 전부 → 장비 → 마법 순이고 각 목록 안은 서버 순서라 조금 다를 수 있다. 숨은 꼬리가
  정비 마감에 보이는 칸과 같이 처리되는지(서버 쪽)는 어디에도 없어 우리 `tempDue`를 그대로 씀.
- 테스트 `test/match/bench-overflow.test.js`(upstream 각색: 지급 40명이 모두 남고 판매로 차례로 채워짐·구매는 계속 `HAND_FULL`·대기열이 있어도 준비 가능,
  숨은 기물 합성, 마감이 압축 뒤에도 유지, 큰 장비 묶음 합성, 재접속 때 `m.private`는 5칸·서버는 전체, 탈락 때 사본 반환, AI가 긴 대기열을 비움, 정비 시작 지급
  12개 유지), `test/ui/bench-overflow.e2e.test.js`(SP_E2E, 15칸만 그려지고 빈 칸이 나면 다음이 보임 — 이 이식에서는 안 돌림), upstream이 바꾼 기존 테스트 9개
  (`economy`·`feedback1-meta`·`feedback1-placement`·`feedback3-prep-end-item`·`hardening`·`merge`·`playtest6-elite-to-board`·`scroll-copy-merge`·`sell-capacity`:
  반환·파기 대신 대기열). golden 변화 없음.

## 卫戍协议 버프 그래프·공식 클라 맞춤 (2026-10-10, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
출처: EN 클라(2026-08) 버프 템플릿 `config/buff_template_holder.ab`의 그래프와 공식 클라(EN 판). 핫픽스(DefinedFix.lua en/zh)에 아래 메서드 없음.
- **기습(突袭 `raidShip`)** — 그래프 `act1autochess_bond_eff_raid`(+`[attack]`·`[trig]`·`[skill]`·`[all]`), 착지 노드 `AutoChessRebuildCharacterOnTile.Execute`.
  코드 `server/sim/content/bonds/addon/battle.js` 「突袭 relocation」. 뛰는 경우 넷:
  - PASSIVE 스킬 멤버: `[spawn]` 표시가 없으면(아무 점프나 붙임) 범위와 상관없이 → 배치마다 한 번(缄默德克萨斯의 배치 후 스킬은 표에서 PASSIVE).
    `[spawn]`은 durable 버프라 점프 자체(MoveLikeRespawnSelf)에서는 남고, 멤버가 다른 이유로 필드를 떠나면 지움 **[ASSUMED]**(2026-10-06 제보 44 「부활하면 바로 突袭」과 맞춤).
  - MANUAL·AUTO 스킬: 스킬 준비됨(CheckCharSkillAvailable — `BasicSkill.IsAvailable`: SP가 차고 `ownerCanUseSkill`, 곧 기절·빙결·수면(`Entity.inAbnormalState`)도 침묵도 아님; 2026-11-25 공식 클라에서 확인, 그 전엔 이 조건이 없어 기절 중에도 뜀)·안 켜짐·자기 칸과 앞 칸에 적 없음(`CheckHasEnemyInRange`: `_useAttackRange` false면 범위 `1-1`, 적이면 은신·비행 가리지 않고 셈). `[spawn]`과 무관해 적이 그 칸을 벗어나면 또 뜀. AUTO는 2026-10-19부터(아래 「突袭 AUTO 스킬도 준비되면 점프」).
    **저지 중에도 뜀**(2026-11-02, 제보 「기습이 적을 저지하는 중에도 점프시킨다」, 공식 클라에서 확인 — 동작 변경 없음): 저지를 보는 경로는 AUTO 스킬 시작의 `CheckBlocked`뿐이다. 이 경로·PASSIVE·10초 무공격에는 저지 조건이 없다(10초 무공격의 `IfTarget`은 `_checkTargetUnitType`이 꺼져 있어 주인이 살아 있는지만 봄). 저지된 적은 다가온 쪽에 남는다 — `BlockBalancer.CalculateBlockOffset`이 저지자까지의 offset을 그대로 두고(최소 저지 거리보다 가까울 때만 늘림) `Enemy.RegisterBlocker`가 적을 저지자 + offset에 둔다. 그래서 뒤·옆에서 막은 적은 `1-1` 상자 밖이고, 스킬이 준비되면 막은 채로 그 적의 칸으로 뛴다(블레미샤인 S1 `skchr_blemsh_1`, 아래 방향 배치 + 등 뒤에서 온 적으로 재현; 앞에서 막은 적은 상자 안이라 안 뜀).
  - AUTO 스킬: 스킬 시작 때 `[spawn]` 없음·저지 중 아님(CheckBlocked = 지금 막는 적 있음 [추정: 노드 이름])이면 0.3초 뒤(그 뒤 0.3초마다, 스킬 동안) 점프.
  - 10초 무공격(`[attack]`): 범위·스킬 조건 없음(범위에 적이 있어도 10초 동안 공격하지 않았으면 뜀 — 커뮤니티 16.1의 「범위에 적이 있으면 안 뜀」을 되돌린 것, 관리자 결정 2026-10-10 「공식대로, 필요하면 나중에 수정」), 기절 조건도 없음. 「공격」은 공격·COMBAT 상태가 시작한 공격 능력이 끝나는 것(`Character.OnAfterAttack` — 끊겨도, 시작을 못 해도)이라 Skill 상태로 도는 스킬(데겐블레허 S3 「조용한 마무리」의 베기·마무리 약 4.8초)은 `[attacked]`를 다시 만들지 않는다 — 그래서 스킬 도중에도 뛸 수 있고, 뛰면 옛 캐릭터가 끝나 스킬도 끝난다(남은 베기·마무리 일격 없음). 10초는 공격 능력의 시전이 끝난 때(후딜까지 다 친 때, 또는 기절·缴械·Skill 상태 스킬의 시작·끊는 모드 전환으로 끊긴 때 — 타격 전에 끊긴 휘두름도, 대상이 사라져 헛친 것도)부터 센다(`ai.js noteAttackEnd` → 유닛의 `attackEndAt`; 끊지 않는 모드 전환이 떼어 낸 시전은 남은 시간이 다 된 때). 키트가 따로 치는 공격(`Battle.forceAttack`)은 공격 상태의 시전이 아니라 세지 않는다. 2026-11-25까지는 타격 시각(`performAttack`의 `lastAttackAt`)부터 세어 후딜만큼 일찍 뛰었고, 타격 전에 끊긴 휘두름은 세지 않았다. SP: 뛰기 전 비율(`AssignCurSpToBB` `_isRatio` = SP ÷ 최대 SP)로 `modify_sp[ratio]`가 RoundToInt(최대 SP × 비율)을 **더한다** — 새 캐릭터는 초기 SP로 태어나므로(`Entity.Init`: min(초기 SP, 최대 SP)) 착지 SP = min(최대, 초기 SP + 뛰기 전 SP 반올림)이다. 스킬 도중이면 SP를 이미 써서 초기 SP만 남는다(2026-11-25 고침, 제보 2026-11-24 「데겐블레허에게 변형 구조체로 기습을 달면 점프 뒤 종종 SP 0」: 우리는 초기 SP 없이 뛰기 전 SP로 덮어써 S3 도중이면 0 — 이제 데겐블레허 10(정예 15)). 착지 후 10초를 다시 센다: 새 캐릭터가 전역 버프를 새로 받고(`RegisterUnit`, 아래 「에기르(맹약) 부활은 공식 클라대로」) 그 `[attack]`의 ON_BUFF_LATE_ENABLE이 `[attacked]`를 만든다. `Battle._deploy`의 `keepSp`. 재발 방지: `test/content/raid-idle-jump-sp.test.js`. 스킬 세 경우는 SP 가득(`[spawn]` = `modify_sp[ratio]` sp 1.0, `ModifySp`: RoundToInt(maxSp×비율)).
  - 후보: 진영 ENEMY·WALK_ONLY, 고급 옵션 꺼짐(`TargetOptions._VerifyAdvanced`가 바로 true) → 은신·잠듦·선택 불가·기절 지상 적 모두 후보, 비행만 빠짐. 순서 `FilterUtil` HATRED_DES, 128명까지:
    `Enemy.get_hatred` = 도발 단계 × 큰 상수 − 남은 경로 → 도발 높은 적, 그다음 가장 앞선 적. 같은 위협도의 순서(우리: 출현 순)는 **[ASSUMED]**. 자기 필드 우선 없음(이전 [ASSUMED] 삭제).
  - 착지 칸: 후보마다 그 적의 칸(거대 적은 몸 칸)에서 `LitePhysicsUtil.FindTilesInBox("1-1", 칸, 멤버 방향의 반대)` — range_table 순서라 **적의 칸 먼저, 그다음 멤버가 볼 때 적 뒤 칸**(멤버가 서면 적이 자기 칸이나 앞 칸). 사거리 검사 없음(GitHub #51 이후의 「사거리로 덮는 칸·저지 칸 우선·가장 가까운 칸·RAID_SEARCH 2·8명」 [ASSUMED] 규칙 삭제). 두 칸 다 못 서면 다음 적, 아무도 없으면 그대로.
    설 수 있는 칸: 전장 칸 + 그 말의 배치 가능 칸(`grid.canStand`, 深水区 아님) + 다른 말·쓰러진 오퍼레이터 없음 + 다른 카드 오퍼레이터의 처음 놓인 칸 아님(그가 지금 거기 없어도 — 아래 「울피아누스 S3의 【이동】은 반드시 일어난다」 다른 말의 처음 칸; `isReservedTile`). 적이 서 있어도 됨(근접은 적 칸에 내려 바로 저지). 자기 칸은 고르지 않음(공식은 제자리 재배치 가능 — 차이 미미).
  - 전장 칸: `AutoChessBattleUtil.IsBattleField` = TileIndexer의 BATTLE_FIELD(`tile_achand` 아닌 모든 칸)를 `AutoChessMapAreaManager.ResetTileIndexer`가 상태별로 좁힘 — BATTLE: 왼쪽(자기) 일반 구역, HELP_BATTLE: 여러 명이 도우면(isMultiPlayerHelp) 일반 두 절반·아니면 한쪽, BOSS_BATTLE: 보스 맵 전체.
    그래서 **혼자인 연합방어의 빈 절반은 막힘(확인)**, **솔로 보스 필드의 다른 절반은 열림(바뀜)**, 손패/임시 정비 줄(tile_achand)은 막힘(확인). 우르피안 S3 【移动】은 그대로 `onOwnBoard`.
  - 공격력·최대 HP +(0.25+0.01·층)(`[skill]`, MULTIPLIER = 우리 가산 %)은 **스킬이 켜져 있는 동안 모든 멤버**(점프와 무관, 이전: 점프 뒤 필드를 떠날 때까지). 패시브는 켜진 것으로 봄 **[ASSUMED]**(클라는 `Ability.isAffecting`).
- **频次 器物**(14종) — `PropLikeEnemy.DoApplyModifier`: 피해 한 번에 HP 1, 최대 HP는 반올림 없는 고정소수점(`Attributes._CalculateAttributeValue`) → 필요 타수 = **올림**(2×1.08 = 2.16 → 3타; 이전 반올림 [ASSUMED]). `enemies/helpers.js setHits`. 막대는 정수 타수로 그림(공식은 1/2.16 단위 — 표시만 다름). 사망 판정 hp ≤ 0은 엔진 일반 규칙으로 봄. 2라운드 재확인: `Modifier.finalDelta < 0`이면 피해량과 무관하게 `hp −= 1`(FP 1) — 「频次」 여부는 적 프리팹의 `PropLikeEnemy` 컴포넌트.
- **불굴(不屈 `indomShip`)** — `[lowland]` 그래프의 `DicePRD`(`Nodes.DicePRD.Execute`): C = battle_misc_table `miscConfig.prdBaseProbs[RoundToInt(p×100)]`(101개, 끝을 넘으면 마지막), 마지막 성공 뒤 N번째 굴림은 N×C로 성공, 성공하면 N을 0으로.
  N은 전투 전역 블랙보드 `prd#act1autochess_bond_eff_indom[lowland]` 하나 — 그 전투의 모든 지상 오퍼레이터(두 플레이어 필드면 둘 다)가 함께 씀. `dicePRD` / `prdBase`. 이전: 매번 독립 확률.
  - **불굴 — 같은 틱에 다시 쓰러져도 굴림**(2026-11-15, 플레이 제보 「불굴 확률 100%인데 그라벨이 퇴각 후 바로 부활하지 않음」): 쓰러질 때마다 굴린다. 우리 재배치는 쓰러짐 처리 안에서 곧바로 일어나서, 그 틱에 남은 타격(근접 일격·범위 피해·여러 번 때리는 공격 — 투사체는 노린 배치를 기억해 새 배치를 안 침)이 새로 선 오퍼레이터에 들어간다. 원본(upstream)부터 있던 「같은 전투 시각에 이미 굴렸으면 안 굴림」 막음 때문에 그 두 번째 쓰러짐은 100%여도 보통 재배치 대기(그라벨 16초)로 갔다. 공식 근거 없는 막음이라 지우고, 무한 반복은 불굴이 세우는 도중(배치 훅 안)의 쓰러짐만 다시 안 굴려 막는다(`addon/battle.js` 불굴 `death` 훅). 쓰러지기 전에 시작한 근접 일격이 새 배치를 치는 것 자체는 그대로 둔다 [추정·엔진: 공식은 쓰러진 캐릭터가 끝나고 새로 배치되므로 그 일격이 안 닿을 수 있음 — 바꾸면 엔진 전반 golden이 움직여 관리자 결정 2026-11-15로 보류]. 재발 방지: `test/content/indom-same-tick.test.js`.
- **迅捷(`swiftShip`)** — `act1autochess_bond_eff_swift` ON_SKILL_FINISH: `Dice` 한 번 → 멤버면 +normal_sp → AlwaysNext → 층 ≥ 40이면 +power_sp. 이전 「멤버는 두 번 따로 굴림」 [ASSUMED]를 한 번 굴림으로.
- **坚守(`steadShip`) 반격** — `[ex]` ON_TAKE_DAMAGE 순서가 쿨다운 → `weak[limit]`(취약) → `FixedValueDamage`라 반격 피해 자체가 방금 건 취약(×1.4)을 받음(이전: 피해 뒤 취약).
- 2라운드(아래 「盟约·특질·장비·생성기 2라운드」)에서 炎·萨尔贡·维多利亚·谢拉格·拉特兰·阿戈尔·精准·灵巧·助力·协防, 주둔 이벤트, 乐队, 장비 일부를 대조했다.
  아직 대조 안 함(템플릿 목록은 `autochess_templates_summary.tsv`, 조사 노트): 적 디버프(`act1autochess_debuff_*` 일부), 不屈 3명 SP(`AutochessCreateBuffToSpecifiedChar _filterByMinSp`·`_excludeOwner` — 자기 빼고 SP 가장 낮은 한 명일 수 있음, 미확정). act2 맹약·이 시즌 장비는 아래 「act2 맹약·장비 템플릿 대조」.


## 저지된 적의 자리 (2026-11-02, 공식 클라에서 확인)
출처: 공식 클라(EN 판) `Character._AddBlockee` → `BlockBalancer.CalculateBlockOffset` → `Enemy.RegisterBlocker` → `Enemy._MoveToBlockPosition`.
코드 `server/sim/battle/blocking.js` `blockOffset`·`_moveToBlockPosition`·`_tickBlockMove`, 상수 `constants.js` `BLOCK_MIN_DIST`·`BLOCK_MOVE_TIME`.
- **자리**: 막힌 적은 저지자 중심에서 닿을 때의 offset(적 위치 − 저지자 위치) 그대로 붙잡힌다 — 다가온 쪽에 남고 저지자 앞으로 끌려오지 않는다.
  offset이 0.5(`Character.minBlockDistToTarget`, 이 모드의 저지자 전부 — 장치도 `Trap` → `Token` → `Character`라 같음)보다 짧으면 같은 방향으로 0.5까지
  늘인다(정확히 중심이면 영벡터라 그 자리). 걸어와 닿은 적(접촉 ≈ 0.71)은 움직이지 않는다. 0.5까지 밀려나는 경우: 적 위에 배치·재배치·기습 착지,
  기절·빙결로 멈춘 적 옆에 놓음, 장치 저지(반경 0.4472). 0.5는 칸 경계라 그 적의 칸·사거리·스플래시·기습 `1-1` 상자가 바뀐다.
- **둘 이상 막을 때**: 새 자리가 그 저지자가 이미 막은 적 하나와 0.1 안(거리² < 0.01)이면, 막은 적마다 거리 d < 0.1 → (그 적 − 저지자)에 수직인 단위
  벡터, 0.1 ≤ d < 0.4 → 그 적에서 멀어지는 단위 벡터 × (0.4 − d) × 50을 더해 정규화하고, offset 방향 + 0.2 × 그것의 방향으로 꺾는다(길이는 그대로).
  막은 적의 자리는 `Enemy.stableBlockPosition` = 미끄러지는 중이면 그 목표, 아니면 지금 위치. 한 길로 차례로 걸어오는 적은 같은 접촉점에 닿으므로
  둘째부터는 늘 이렇게 꺾인다(같은 칸에서 옆으로 약 0.19칸).
- **옮김**: 지금 위치에서 목표로 0.2초 동안 직선 보간(`BattleTweenMgr`, 감속 없음). `BattleTweenMgr.Tick`은 `BattleController.OnTick` 맨 앞, 유닛 틱보다
  먼저 돌아 위치를 덮어쓴다 — 우리도 적 루프에서 그 적의 갱신 전에(`_tickBlockMove`).
- **미끄러짐이 일찍 끝나는 때**(2026-11-03, 공식 클라에서 확인): 적 쪽 해제 `Enemy.ReleaseFromBlocker` = 저지자에게서 빠지고 트윈을 `Kill(false)`(그 자리에서
  멈춤, 끝값으로 안 보냄). 부르는 곳: 밀기·당기기(`UnbalanceState.OnEnter`), 블링크(`Blink`·`BlinkWithDirection`), 강제 위치(`ForceSetPositionByWorldCoords`·
  노드 `ForceSetToTilePosition`), `TransportInternal`, 이동 방식 바꿈(`ChangeMotionMode`·`ResetMotionMode`), 浮空(`LevitateState`), 쓰러짐·가짜 죽음·죽음·출구,
  그리고 `Enemy.OnTick`이 매 틱 저지 불가(`isBlockFree` — 不可阻挡·恐惧·诱导·沉睡)를 보면. 우리 `_unblock`이 이것이고(막혀 있지 않아도 미끄러짐을 끝냄),
  `_tickBlockMove`도 그 플래그·숨음을 보면 멈춘다. 저지자 쪽 해제(`Character.RemoveBlockee` → `Enemy.UnregisterBlocker`: 저지자 사망·퇴각·기절, 저지 수 감소)는
  트윈을 두므로 **미끄러짐이 계속된다** — 풀린 적이 걸어도 다음 틱의 미끄러짐이 덮어써 목표까지 간 뒤(끝나는 그 틱에 한 걸음) 걷는다. 우리 `_unregisterBlocker`
  (`releaseBlocked`·`enforceBlockCapacity`·`ai.js` 저지자 쪽 조건). 가상적: 정체(`enemy_9007_acelem`)가 부착하며 저지자 칸 가운데로 闪现하는 것은 적 쪽 해제다
  (2026-11-03, 공식 클라에서 확인: 버프 `enemy_acelem[to_parasitic]`의 `BlinkNode` → `Enemy.Blink(GridPosition)` → `ReleaseFromBlocker`) — 미끄러짐이 끝나고 저지도
  풀리며, 저지자가 다음 탐색(3틱 안)에서 칸 가운데의 그 적을 다시 막는다(아래 「假想敌：淤困」 절).
  이전: 밀기·재배치·풀린 뒤 제 걸음 등 다른 것이 적을 옮기면 그 자리에서 끝냄(옛 추정) — 풀린 뒤 걸음만 달라짐.
- 풀릴 때 남은 적의 자리는 다시 계산하지 않는다(공식도 같음).
- 바뀐 것: 전에는 닿은 그 자리에 바로 두었다(0.5 미만이어도, 여럿이 겹쳐도). golden 이동은 커밋 메시지.
- 테스트 `test/sim/block-position.test.js`(offset 계산, 걸어온 적 그대로, 0.5까지 0.2초 직선, 같은 자리 둘 분리, 미끄러지는 중 밀기·저지 불가가 됨(멈춤)·저지자 퇴각(계속), 실제 대전 경로에서 마터호른(`chess_char_1_02_a`) 칸 위 원석충 둘), 옛 위치를 가정하던 시험 5개(`playtest5_blocking`·`feedback5-frozen-reblock`·`combat`·`feedback1d-push`·`feedback4-sleep-unblock`)를 새 자리에 맞춤.

## 누가 막나 (2026-11-03, 공식 클라에서 확인, 관리자 결정 2026-11-03 「전부 공식대로」)
출처: 공식 클라(EN 판) `Character.OnTick` → `m_findBlockeeTicker.Tick()` → `Character._SearchBlockee` → `FilterUtil.FilterWithVolume`(`Character._CheckBlockable`, `WeightedTarget.CompareTo`, `PriorityQueue.Add`) → `_AddBlockee`.
코드 `server/sim/battle/blocking.js` `_searchBlockees`·`_addBlockee`(아군 틱 `battle/lifecycle.js`), 상수 `constants.js` `BLOCK_SEARCH_TICKS`·`BLOCK_WEIGHT_GAP`.
- **찾는 쪽은 저지자**: 적이 저지자를 고르지 않고, 저지자가 자기 원 안의 적을 찾는다. `Character.OnTick`이 자기 차례(`Unit.OnTick` 뒤)에 티커를 한 칸 돌리고
  `_SearchBlockee`를 부른다 — 우리도 그 아군의 차례에서 공격·버프·스킬 지속시간 뒤, 스킬 틱 앞(아래 「유닛 틱 차례」).
- **주기**: `Character.FIND_BLOCKEE_TICK` 3 — 생성자가 `PeriodicTicker(3, false)`를 만들어 처음 틱에 바로 찾고, 그 뒤 3틱마다(우리 틱 1/30초라 0.1초).
  배치마다 처음부터: 유닛은 풀에서 꺼낼 때 `BObject.OnAllocate` → `Character.OnReset` → 티커 `Reset(false)`(다음 틱에 바로 찾음). 재배치도, 【이동】도
  새 유닛이다(울피아누스 S3의 이동은 `ulpia_s3_switch_mode[born]`의 `ON_OWNER_BORN`이 다시 오고 진행을 공유 블랙보드 `ulpia_respawn`으로 넘김) — 우리
  `deploy.js`·`tiles.js moveRedeploy`(2026-11-03에 【이동】도 맞춤). 걸어오는 적은 닿은 뒤 다음 탐색까지 최대 두 틱을 더 걷는다(속도 1이면 약 0.07칸).
- **차례**: 원 안의 후보 중 `Enemy.CheckBlockable`(저지자 없음·不可阻挡/浮空/恐惧/沉睡 아님 등)과 남은 저지 수를 통과한 적을, 저지자와의 거리²를 0.01 단위로 내림한
  값(`FilterUtil.DEFAULT_SMALL_ENOUGH_GAP` = 0.01, `CompareTo`의 `floor(무게 / 간격)`) 작은 순으로 — 가까운 적 먼저. 차례대로 그 적의 저지 무게(`Enemy.blockVolume`)가
  남은 수에 들어가면 막고, 안 들어가면 건너뛰고 다음 적. 같은 단위끼리는 필드에 나온 차례: `Entity.CompareTo` = `instanceUid` 비교, 그 번호는
  `BObject.OnAllocate`가 전역 카운터로 매김(아군·적·투사체 한 줄) — 우리 `deploySeq`(같은 카운터로 적·아군에 매김).
- **저지 능력(`_combat`)이 없는 모드의 적은 막히지 않는다**(2026-12-16, 공식 클라에서 확인): `Enemy.CheckBlockableWithoutCheckRange`는 살아 있음 다음에 `hasCombat`을 묻고, 거짓이면 어떤 저지자(오퍼레이터·장치·광란의 감옥)에게도 막히지 않는다. `Enemy.get_hasCombat` = `Unit.get_hasCombat`(지금 모드의 `UnitMode._combat`이 있음) && DISABLE_COMBAT(20) 아님. 추출 `tools/local-extract/attack_timing.py combatless`가 적 행에 `_combat`이 없는 모드 이름을 `noCombat`으로 적고(두 클라가 다르면 나중 클라 = CN의 프리팹: 가상적: 총 `enemy_9017_achunt`은 CN에서 Default에 `_combat`이 생김), `tools/build-data.mjs enemyNoCombatOf`가 `enemies.json` `noCombat`에 싣는다 — **모든 모드**에 없으면 `true`(두 시즌 31종 — 王权号令의 장비 셋(미장착 칼날 등 `enemy_10028_vtswd`·`10029_vtshld`·`10030_vtwand`, 땅 칸에 떨어져 지상 유닛이 되어도), 덕로드(`enemy_2001_duckmi`), 살비엔토 주교 퀸투스(`enemy_1521_dslily`), 알리스테어, 제국의 여광(`enemy_9032_aclionk`), '사미의 의지'(`enemy_9033_acdeer`), 가상적: 관·현(`enemy_9021_acduml`·`9022_acdumm`), 블러드 앰버(`enemy_1367_dseed`), 유령 리더(`enemy_1026_aghost`), 동글이(`enemy_2085_skzjxd`), 일리온의 나무 버든비스트(`enemy_10159_mntrjn`), 목제 인장 등 `enemy_1196_msfyin`~`1210_msfden`), 일부 모드에만 없으면 `{ mode0, modes }`(첫 모드 이름과 없는 모드들 — 두 시즌 12종: 무덤지기 석상 `Stone`·`NoReborn`, 가상적: 주의 '칼날'·'방패' `Default`·`Back_End`, 가상적: 총 `S1`, '총을 부수는 리드' 셋 `MoveToHunter`, 길조의 비린(`enemy_10045_parrot`) `Stun`, 변형의 베이스 α(`enemy_10081_mpplai`) `MoveC`, '거대하고 못생긴 것'(`enemy_1512_mcmstr`) `Bird`). 시뮬: `battle/blocking.js enemyHasCombat`가 적의 지금 모드(키트가 `ai.js enemyMode`로 둔 `e.mode`, null = 첫 모드)를 그 목록에 대고, `_searchBlockees`·`op-phatm2.js cageBlock`이 거른다(2026-12-17). 공식은 이 검사를 저지 탐색 때만 한다: `Unit.OnSwitchMode`(상태 기계 재시작·범위·`BuffContainer.OnUnitSwitchMode`)도, 저지자의 `Character.UpdateBlockees`도, 적의 `Enemy.OnTick`(BLOCK_FREE일 때만 `ReleaseFromBlocker`)도 막힌 적을 풀지 않는다 — 막힌 채 그런 모드로 바뀐 적은 막힌 채로 남는다(공식 클라에서 확인 2026-12-17). 그 모드나 프리팹에 BLOCK_FREE(3) 버프가 따로 있는 적은 데이터가 그 버프를 싣는다(2026-12-17, 공식 클라에서 확인): 추출 `tools/local-extract/attack_timing.py block_free`가 붙어 있는 능력의 자기 버프(`PassiveBuffAbility`의 `_buffs`, `AuraAbility`의 `_passiveBuffs`) 중 이상 플래그 BLOCK_FREE가 있는 것을 찾아 — 뿌리 `_commonAbilities`나 뿌리 바로 아래(Talents/X)의 것은 모든 모드, 모드 바로 아래(Talent(s)/X·Body/GeneralAbilities/X·Body/Talents/X)의 것은 그 모드(`Unit.ActivateMode`가 모드의 능력을 붙이고 뗌; 더 깊이 있는 것은 이 모드에 없어 추출이 멈춤) — 적 행에 `unblockable`(모드 이름 목록; 두 클라가 다르면 나중 클라 = CN)을 적고, `tools/build-data.mjs enemyUnblockableOf`가 `enemies.json` `unblockable`(모든 모드면 `true`, 아니면 `{ mode0, modes }`)에 싣는다. 두 시즌 22종: 늘 — 가상적: 주(`enemy_9013_acstmk` `acstmk_passive`), 칼날·방패(`acstma/acstmb_passive`), '총을 부수는 리드' 셋(`actrp*_passive`), 살비엔토 주교 퀸투스(`dslily_common_unmove`), '사미의 의지'(`enemy_smdeer_passive`), 가상적: 械(`enemy_9029_acfnc` `acfnc[unmovable]`)·冲击之械(`enemy_9027_acfnca` `immune`)·가상적: 茧(`enemy_9035_acspider` `acspider[passive]`, 모드 하나); 모드 — 무덤지기 석상 `Stone`(`enemy_dugago_t[stone]`), 변형의 베이스 α `MoveC`(`enemy_mpplai_modeC[passive]`), 가상적: 총 `S1`(`achunt_s_1[speed]`, CN 프리팹), `enemy_10141_xdpeng_2` `Speed`(`enemy_xdpeng_t[speed]`), 가상적: 재생 `enemy_9010_acpupp` `Prop`(`enemy_acpupp[block_free]` — 꼭두각시 형태; `archetypes.js husk`의 손 `unblock` 선택지는 2026-12-17 걷음, 모드 `Prop`이 `husk` 시작·끝과 같은 틱이라 golden 그대로). 시뮬: `battle/blocking.js _syncPrefabUnblockable`이 적이 나올 때(`spawns.js spawnEnemy`)와 모드를 바꿀 때(`ai.js enemyMode`) 지금 모드에 맞춰 지속 버프 `prefab:unblockable`(플래그 `unblockable`)을 달거나 뗀다 — 저지 탐색·광란의 감옥이 거르고, 적 자신의 틱(`ai.js updateEnemy`, 공식 `Enemy.OnTick` → `ReleaseFromBlocker`)이 저지에서 풀고, BLOCK_FREE를 묻는 선택기가 본다. 키트가 손으로 달던 같은 플래그(`bosses.js SELF_BOUND_BLOCK_FREE`·칼날·방패 `boss:anchor`·'총을 부수는 리드' `boss:unblockable`과 【末日布道】 `boss:dash`·가상적: 총의 돌진·械·冲击之械·茧, `archetypes.js statue` `ab:stone`, `leaders.js` 변형의 베이스 α 유령 형태·`enemy_10141_xdpeng_2` `ab:noEgg`)는 걷었다(모두 같은 틱에 달던 것이라 golden 그대로). 남은 손 플래그 하나: 黄金回响(`trap_185_vtlntw`, 장치)의 `bosses.js kitGolden` `boss:golden` — 공식에서 그것은 적이 아니라 토큰(`Trap`)이고 저지자는 적(`Enemy.RegisterBlocker`)만 막으므로 버프가 아닌 종류의 사실이다(추출은 적 프리팹만 읽음). '잠들지 않는 설산'(`enemy_9024_acsgnt`)의 데이터 `unblockable` `Giant`는 시뮬이 읽지 않는다: 그는 우리 편 소환물(`bonds/giant.js` → `walker.js spawnToken`, 모드는 `u.mode`를 직접 둠)이라 그를 막는 적이 없고, 「覆雪苏醒」에서 아무도 막지 않음은 표 `blockCnt` 0과 覆雪坐定 패시브의 `BlockEnemy.block_cnt`가 맡는다. 가상적: 총의 기본 시즌만은 표의 「无法被阻挡」 줄(EN 프리팹의 늘 있는 `achunt_passive`)대로 키트 `alwaysFree`가 단다 — 데이터는 나중 클라(CN, S1만)의 것. 재발 방지: 원인 제거 — 추출(`block_free`)이 프리팹 버프를 읽고 생성기가 목록이 아닌 값에서 멈춤; `test/content/enemies_bosses.test.js` 「its prefab's BLOCK_FREE passive of mode Stone」. 그런 버프가 없는데 키트가 손으로 달던 플래그는 걷었다(2026-12-17, 공식 클라에서 확인): 유령 리더·덕로드·일리온의 나무 버든비스트·목제 인장 등·동글이(`enemy_2085_skzjxd`)·가상적: 관·알리스테어(`SELF_BOUND`의 저지 불가)·길조의 비린의 `Stun`·'거대하고 못생긴 것'의 `Bird` — 저지 탐색과 광란의 감옥은 같고(그 적들은 이 모드로 막히지 않음), BLOCK_FREE 이상 플래그만 묻는 선택기(「잠들지 않는 설산」 `bonds/giant.js`의 `Switch2Snowy` 선택기)는 이제 그 적들을 고른다. 그 손 플래그가 가리던 것 하나: 막힌 채 쓰러져 재생하는 적(`archetypes.js reborn()`)은 저지에서 풀리지 않았다 — 재생 버프의 기절이 `ai.js`의 풀림을 막아, 새 형태에 손 플래그가 없으면 막힌 채 일어났다. 공식은 `Enemy.DoFakeDeath`가 먼저 `ReleaseFromBlocker`를 부르므로(위 深池逐火 余烬 줄) 이제 쓰러지는 순간 푼다(2026-12-17; golden roster 011·012·016·024·031·042, act3-roster 011·012·013·043·049 — 그 저지자가 다른 적을 다시 막음). 재발 방지: `test/content/enemies_bosses.test.js` 「knocked out while blocked, its blocker lets go at once」·「blocked in its first mode, not in mode Bird」. 전에는 `_combat`을 안 봐 땅 칸의 장비 등을 근접 오퍼레이터가 막았다. 맹약 기습(`raidShip`)의 후보는 `TargetOptions`의 고급 옵션이 꺼져 있어 대상 불가인 땅의 장비도 그대로 후보(공식과 같음, 「卫戍协议 버프 그래프」 기습).
  재발 방지: 원인 제거 — 추출(`combatless`)이 프리팹의 `_combat`을 읽고 생성기가 목록이 아닌 값에서 멈춤; `test/content/enemies_bosses.test.js` 「a piece walking on a ground tile is never blocked」.
- **저지 무게**(2026-12-02, 공식 클라에서 확인)는 적 프리팹 루트의 `Enemy._blockVolume`이다 — 표의 `blockCnt`가 아니다(표는 모든 적이 1이고, 적 표의 우리 편
  단위에게는 그 단위가 막는 수다). 이 모드의 적 중 1이 아닌 것: 우르수스 돌격자 대장(`enemy_1111_ucommd_2`)·와일드 트리케라비스트(`enemy_1309_mhboar_2`)·
  가상적: 관의 '단현지음'/'열관지음'(`enemy_9023_acdums`) 2, 포트브레이커(`enemy_10123_uareap`)·어긋난 살카즈 포학의 병장(`enemy_1320_wdrrl_2`)·쥐서우
  (`enemy_2124_dyjsfg`) 3, '월장진'(`enemy_1302_ymtro_2`) 4(우리 편 장치 「모의 보물」 `enemy_9038_achest`는 0이나 적으로 나오지 않음). `enemy_bindings.py`가 읽어
  `tools/assets/local-enemy-bindings.json` `blockVolume`에 싣고(EN에 프리팹이 없는 적은 `--other-game` CN), `tools/build-data.mjs enemyBlockVolume`이 1이 아닌
  값을 적 기록 `blockVolume`에 넣고(값이 없는 적에서 멈춤), `battle/spawns.js`가 `e.blockWeight`로 삼는다(없으면 1). 싸움 중의 변화(쥐서우 【비명】의
  `AddEnemyBlockVolume`)만 키트가 더한다. 2026-12-02까지는 일곱 적의 키트가 같은 값을 손으로 적었다(값이 같아 golden 그대로).
  재발 방지: 원인 제거 — `enemy_bindings.py`가 프리팹 `_blockVolume`을 읽고 `build-data.mjs enemyBlockVolume`이 없는 값에서 멈춤.
- **저지자 둘이 한 적에 닿을 때**: 먼저 찾은 저지자가 막는다(가까운 쪽이 아님). 탐색 위상은 저지자마다 배치 시각에 따르고, 같은 틱이면 **먼저 배치된 쪽**:
  유닛은 `ObjectManager.OnFixedUpdate`가 `BObject.CompareTo` 차례로 틱한다 — `priority` 큰 것 먼저, 같으면 `instanceUid` 작은 것 먼저이고, 전투 유닛은 아무도
  `priority`를 재정의하지 않는다. 우리도 모든 유닛을 `deploySeq` 한 줄로 틱한다(`lifecycle.js` `_tickUnits`, 아래 「유닛 틱 차례」). 재배치하면 번호가 새로라 뒤로 간다.
- **저지자가 기절·不可阻挡이면** 그 틱에 막은 적을 모두 풂(`OnTick` → `_ClearAllBlockees`) — 우리는 적 쪽에서 `noBlock`·`sleep`을 보고 품(전과 같음).
- **저지 수가 줄면**(2026-11-03 확인) `Character.UpdateBlockees`가 무게 합이 새 저지 수에 들어갈 때까지 하나씩 푼다 — `BlockedEnemyManager.TryPickOneToRemoveIfVolumeExceeded`는
  목록의 **마지막**(목록은 `Add` 차례 = 막은 차례, `Remove`가 차례를 지킴) = 가장 나중에 막은 적을 고르고, `RemoveBlockee`꼴(`Enemy.UnregisterBlocker`, 저지자 쪽 해제)로
  풀어 미끄러짐은 계속. 우리 `ai.js enforceBlockCapacity`(`blocking.pop()`, `blockMove`를 안 건드림)가 같음 — 시험만 더함(`block-position` 「block count drop」).
- **즉시 탐색**(`Character.SearchBlockeeImmediate` = 살아 있으면 `_SearchBlockee(true)`: 티커를 기다리지 않고, 마침 차례였으면 티커를 새로 돌림) — 우리
  `searchBlockeeImmediate`(틱 전의 칸 색인이 낡아 필드의 적 전부를 훑음). 부르는 곳:
  - 당기는 투사체가 살아 있는 대상에 붙은 채 멈출 때(`HarpoonProjectile`·`NetCatcherProjectile`·`PullHitTargetBehaviour` `.OnProjectileStop`) **쏜 유닛**이 찾는다.
    이 모드에서 그 투사체(프리팹 컴포넌트로 확인)를 쓰는 당기기: 클리프하트 S2(`projectile_slchan_s2`), 글래디아 S1·S2·S3 마지막 捕网(`projectile_chr_glady_s1`·
    `_s2`·`_s3_3`), 가비알 디 인빈서블 S2(`projectile_chr_gvial2_s2`, S2 공격 버프), 울피아누스 S1 닻(`projectile_chr_ulpia_s1`), 데겐블레허 S3(`projectile_chr_blkkgt_s3`·
    `[end]`) — 당기기가 끝나는 때(1초 안팎 뒤) 엔진이 부른다(`Battle.pullToFront`·`netToFront`; 전: 당긴 직후).
  - 노드 `CharSearchBlockeeImmediate`: 무에나(해방자) `mlynar_s_cast`의 `ON_BUFF_START` — 스킬을 켜면 그 자리에서 막는다(`professions.js installLibrator`).
    다른 쓰는 곳(`takila_s_cast`·`leizi2_s_cast`)은 이 모드에 없고, 트라고디아 牢笼 둘은 아래.
- **트라고디아 S3 「광란의 감옥」(迷狂牢笼, `token_10055_phatm2_mndclv`)** = 클라 `PropLikeStaticBlockToken`(핫픽스 `Phatm2TokenHitRangeProvider`가 그 안의 클래스):
  `_SearchBlockee`는 한 번만(`m_checkedBlock`), 다시는 강제일 때만 — 갱신 버프(`FilterId` 牢笼 → `CharSearchBlockeeImmediate`)와 `token_phatm2_mndclv[passive]`
  (`ON_OWNER_BLOCK_MODE_CHANGED`). 찾을 때마다 막던 적을 모두 풀고(`_ClearAllBlockees` — 그 적들의 미끄러짐은 계속), HP를 채우고(`hp + maxHp`), 적 전부를
  `_CheckBlockable`(무게·부피 0 → 엔티티 차례, 남은 수 128)로 걸러 통과한 적을 모두 막는다 — `Enemy.CheckBlockable`: 저지자 없음, `CheckInBlockRange`(지상
  저지 원 0.7071: 표 문구 「本格」과 달리 옆 칸 0.21까지), 살아 있음, 저지 불가 아님, 이동 방식은 안 봄(프리팹 `_ignoreBlockMode` 1, `_blockMode` 0 → 공중도).
  저지 수 = 막은 적 무게 합(`get_blockCnt` = `blockedTotalVolumn`), 막은 적이 없으면 그 틱에 스스로 사라짐(`OnTick` → `Suicide`). 자리는 `BlockeeOffsetPosSet`:
  중심에서 0.2(`DIST_MAX`)보다 멀면 같은 방향으로 무작위 [0, 0.2) 거리(전투 난수 `Range`), 가까우면 그 자리 — 0.2초 미끄러짐으로 끌려옴. 우리 `op-phatm2.js cageBlock`
  (2026-11-03): 이전엔 그 칸(반올림) 위의 적만, 끌어당김 없음, 갱신 때 새 적만 더함. 클라는 牢笼의 첫 틱에 찾고 우리는 생기는 그 틱에 찾음.
  그 밖의 장치(`Trap` → `Token` → `Character`)는 오퍼레이터와 같이 찾는다.
- 바뀐 것: 전에는 적마다 매 틱, 닿은 저지자 중 가장 가까운 저지자(옛 추정)가 막았고, 한 저지자에 여럿이 같은 틱에 닿으면 적 업데이트 차례가 먼저인 적이 들어갔다.
  golden 이동은 커밋 메시지.
- 함께 고친 것: 앞으로 뛰는 적 스킬(`blinkForward`, 卢西恩 `enemy_2016_csphtm`의 블링크 등)이 경로가 비어 있으면(밀기·저지 자리 미끄러짐 뒤 `route.pts` = null)
  다음 체크포인트로 곧장 뛰다 벽 칸에 떨어져 매번 취소되던 것 — 이제 그 자리에서 경로를 다시 짜고 길을 따라 뛴다(`archetypes.js blinkForward` → `ai.js planLeg`).
  0.5 밀림 뒤 「余 S2로 끌려온 卢西恩이 余에게 막혀 영영 못 뜀」으로 드러남(`feedback2-whitw2-yu` 실제 보스 판).
- 테스트 `test/sim/block-search.test.js`(3틱 주기, 가까운 적 먼저, 무거운 적 건너뜀, 같은 단위면 필드 차례, 즉시 탐색), `playtest5_blocking`의 「먼저 찾은 저지자」(재배치로 위상을
  어긋나게)·「같은 틱이면 먼저 배치된 쪽」, `op_phatm2`의 牢笼 저지 원·끌어당김·갱신, 다음 탐색을 기다리게 바꾼 시험들(`block-position`·`playtest5_blocking`·`feedback5-frozen-reblock`·`feedback4-sleep-unblock`).

## 전투 코루틴 차례 (2026-12-26, 공식 클라에서 확인)
출처: `BattleController.OnTick`, `CoroutineSimulator.SimulateTick`·`StartCoroutine`, `Unit.OnLateTick`, `UnitAnimator.OnTick`, `SpineAnimator.OnTick`·`_OnEvent`, `Entity.OnTick`, `AsyncUtil.WaitForFixedSeconds`, `AbilityStandard._DoCast`.
- **한 프레임의 차례**: 유닛 줄(「유닛 틱 차례」) → 물리 → 전투 코루틴(`SimulateTick`) → 늦은 틱(`Unit.OnLateTick`: 여기서 클립이 나아가고 OnAttack 사건이 난다). 코루틴은 시작한 차례대로 돌고, 차례가 도는 동안 시작한 것은 다음 프레임부터다.
- **능력의 기다림은 이 차례에 끝난다**: 공격과 스킬의 타격, 시작 클립의 끝, 여러 발의 둘째 발부터, 늦게 태어나는 투사체. 그래서 타격은 그 프레임에 모든 유닛이 움직이고 투사체가 맞은 뒤에 난다. 전에는 주인 유닛의 틱 안에서 나서, 배치 차례가 앞선 유닛의 타격이 뒤 차례 유닛의 이동보다 먼저였다.
- **몇 번째 프레임인가**: OnAttack 사건을 기다리는 능력은 사건이 난 늦은 틱의 다음 프레임 차례에 친다. 정확히 k프레임째의 사건은 k + 1번째 늦은 틱에 나므로 타격은 시작 + k + 1이다(다음 항목). 시간을 기다리는 능력(`_preDelay`, 사건이 없는 클립의 능력 시간)은 짝수 반올림한 n프레임(적어도 하나)을 세는데, 유닛 틱에서 시작했으면 그 프레임의 차례가 첫째라 시작 + n − 1의 차례에, 코루틴 차례에서 시작했으면(자동 조작의 시전, 다른 타격이 부른 것) 시작 + n의 차례에 끝난다.
- **프레임 k의 사건은 k + 1번째 늦은 틱에** (2026-12-26, 공식 클라에서 확인: `SpineAnimator.OnTick`·`AnimationState.Update`·`EventTimeline.Apply`, `BakeMuzzleController._CheckBakedEvent`): 클립은 늦은 틱마다 클라의 고정소수점 틱(143165440 ÷ 2³²초)만큼 나아가는데
  그것이 1/30초보다 아주 조금 짧아, k번째 늦은 틱에는 k ÷ 30초에 못 미친다. 공식 골격의 OnAttack은 모두 온 프레임에 있어 어느 클립이나 그렇다. 배율로 두 프레임 사이에 온 사건은 그것을 지나는 첫 틱(올림)이다.
  전에는 시작 + k였고, 자료가 소수 셋째 자리에서 위로 반올림한 시각(0.467·0.567초)만 k + 1이라 유닛마다 달랐다. 자료의 클립 길이와 사건은 이제 온 프레임으로 되살린 여섯 자리다(`build-data.mjs wholeFrames`: 온 프레임이 아니면 빌드가 멈춤).
  - 앞의 기다림이 끝나는 차례에 시작하는 클립(시작 클립 뒤의 루프, 순차 묶음의 다음 능력)은 그 차례의 늦은 틱부터 나아간다. 유닛 틱에서 시전했으면 앞 기다림의 첫 차례가 시전한 프레임이라 사건이 두 시간의 합보다 한 프레임 이르다(포트브레이커 `SkyProjectile` 첫 발: 버프 능력 2 + 25프레임째 → 27).
  - 기다림의 상한(`WaitForNextEvent(m_cachedDuration)`)이 사건보다 먼저 끝나면 그 끝에 친다(`ai.js timesOut`).
  - 구현: 걸음 수는 `projectiles.js eventSteps` 한 곳. 키트가 스스로 세는 사건은 `battle.after(battle.eventWait(초, 앞 기다림), …, { coroutine: true, late: true })`이나 `skill.strikeWait()`, 채널은 `kits/shared/tier4.js channel`, 적은 `castStrikeAt`(온 프레임을 돌려준다 — 다시 `eventSteps`에 넣지 않는다).
  - 재발 방지: `test/sim/coroutine-turn.test.js`(클라의 float 누적과 걸음 수, 휘두름, `eventTurns`), `test/sim/skill-strike.test.js`, `test/content/enemy-skill-strike.test.js`.
- **보는 쪽의 클립**(2026-12-26, 공식 클라에서 확인: `CharacterAnimator._SwapConfiguration`·`PlayAnimationInternal`, `SpineAnimator.UpdateAnimationData`·`SyncAnimationState`, `AbstractAnimatedAbility.GetAnimKey`·`CheckDownAttack`·`UpdatePlaybackSpeed`·`OnCastStart`): 오퍼레이터의 클립은 지금 보이는 골격에서 읽는다.
  - 사건(OnAttack)은 트는 클립의 것이다: 몸이 위를 보면 뒤 골격의 같은 클립, 아래를 보는 능력은 그 아래 클립(`_downAnimKey`, ThreePart의 `_down` 묶음, 아래 모드의 클립). 아래인지는 능력마다 바라보는 방향(`_faceToTarget`)이나 배치 방향으로 정한다(render.md 「Spine 클립 커버리지」 아래 방향). 아래 클립은 앞 골격에만 있어 틀면 앞모습이 된다.
  - 몸은 시전이 시작할 때 대상 쪽으로 돌고(0.075초 뒤 앞뒤가 바뀜) 클립은 지난 만큼 이어지므로 타격은 **돈 뒤** 쪽의 사건이다. 빠르기와 시전 길이는 **돌기 전** 쪽 골격의 `_animKey` 길이로 잰다 — 아래 클립을 틀어도 그렇다. 스킬 상태의 시작 클립(`BasicSkill.PlayBeginAnimation`)도 보이는 쪽의 길이만큼 기다린다.
  - 옆을 치는 동안에는 앞·뒤가 그대로다(뒤를 보던 몸은 뒤 골격으로 옆을 친다) — `shared/faceTurn.js`의 `ud`가 그대로 쓰인다.
  - 구현: 자료 `attackAnim`·`cast`의 `faces` { `back`, `down` }는 앞 골격과 다른 값만 싣고(`tools/build-data.mjs clipFaces`), `ai.js clipSide`가 고른다(`attackTiming`·`skills.js castTiming`·`beginTime`). 값이 다른 오퍼레이터는 두 시즌 합쳐 25명이고 대개 1~3프레임이다(큰 것: 파죰카 S1 `Skill_1_Loop` 0.133/0.3초, 메테오라이트 스킬 0.4/0.267초; 리드 더 플레임 섀도우 S2의 뒤 골격 `Skill_2`에는 사건이 없어 시전 끝에 친다).
    전에는 늘 앞 골격의 값이었고 이프리트 S3만 키트가 따로 적었다. 이제 이프리트도 자료를 읽는다.
  - 남은 근사 [추정·엔진]: 도는 도중(0.075초 안)에 앞쪽 사건이 먼저 오는 경우와, 앞뒤 길이가 다른 클립이 도는 순간 비율로 옮겨지는 한 프레임 안쪽의 차이는 넣지 않았다. 시전이 몸을 돌리는 스킬의 'skill' 사건에 실린 [타격, 끝] 시각(소리 표시용)은 돌기 전 쪽의 값이다.
  - 재발 방지: 원인 제거 — 앞뒤 값은 매니페스트에서 생성기가 읽고, 못 싣는 차이(위 클립의 시각, 길이가 다른 아래 클립)는 빌드가 멈춘다. 고르는 쪽은 `test/sim/clip-side.test.js`.
- **그 프레임에 자기 틱 뒤로 걸린 기절·무장 해제는 타격을 막지 않는다**: 코루틴은 주인의 상태를 묻지 않고, 끊는 것은 주인의 다음 틱(상태 기계)이다. 쓰러지거나 모드가 바뀌면 코루틴이 지워져 치지 않는다. 적의 麻痹(마비)만 주문 때 묻는다.
- **구현**: `server/sim/battle/hooks.js _runScheduled`가 한 차례를 두 자리에서 돈다. 코루틴 차례에서 시작했거나 사건을 기다린 것은 그 단계의 유닛 줄 뒤(`late`, `lifecycle.js step`), 유닛 틱에서 시작한 것은 다음 단계의 유닛 줄 앞 — 둘은 공식의 같은 차례다. 타격은 `ai.js awaitStrike`(`Swing.event`·`due`), 스킬은 `skills.js _stage`·`resumeCast`, 적 스킬은 `content/enemies/helpers.js afterCast`. 줄 앞의 코루틴이 만든 투사체와 밀기는 그 단계부터 움직인다(`bornStep`; `after`의 `coroutine`).
  키트의 보통 `battle.after`는 유닛 줄의 일(투사체의 수명 등)을 대신하는 것이 있어 투사체의 첫 차례를 전처럼 다음 단계로 둔다. 같은 프레임의 두 자리 사이에서는 시작 차례가 아니라 자리 차례다 [추정·엔진: 다른 유닛의 코루틴끼리 한 프레임 안의 앞뒤만 다르다].
- **키트가 스스로 세는 타격도 같다**: 보스·적 키트는 `afterCast`(또는 `late: true`), 오퍼레이터의 채널은 `kits/shared/tier4.js channel`, 드론 내보내기는 `battle.after(stopSteps(초) * TICK, …, { coroutine: true })`. 끊김은 타격 때 상태를 묻지 않고 주인의 틱이 끊었는지(`castCuts`, `bosses.js ownSwingCut`)로 본다. 코루틴 차례에서 건 투사체 수명·버프 시간은 `late: false`로 유닛 줄에 둔다.
- 재발 방지: `test/sim/coroutine-turn.test.js`.

## 유닛 틱 차례 (2026-11-03, 공식 클라에서 확인, 관리자 결정 2026-11-03 「공식대로 바꿈」)
출처: 공식 클라(EN 판) `BattleController.OnTick`(맨 앞 `BattleTweenMgr.Tick`, 그 뒤 `ObjectManager.OnFixedUpdate`), `ObjectManager.OnFixedUpdate`·`Register`, `BObject.CompareTo`·
`get_validAndBorned`·`OnAllocate`, `Entity.OnTick`, `Unit.OnTick`, `Character.OnTick`, `BasicSkill.Tick`·`OnTick`·`UpdateSpRecovery`·`get_isAffecting`·`OnSkillEnd`, `CastSkill.OnTick`·`OnCastFinish`,
`Abilities.ActiveBuffAbility.OnTick`·`<OnWaitForPostDelay>`·`_ResetCooldownTimerIfNeeded`·`_CheckNotAllFinished`, `Buff.BuffContainer.Tick`, `DoubleBufferedList.GetEnumerator`·`Add`,
`Buff.SortedDoubleBufferedBuffList.Add`, `LitePhysicsUtil.FindTargetsInBox`.
코드 `server/sim/battle/lifecycle.js` `_tickUnits`·`_tickAlly`, `skills.js` `tickActive`·`tick`, `battle/status.js` `_tickUnitBuffs`, `battle/queries.js` `_indexEnemy`.
- **한 줄**: 전투 객체는 모두(적·오퍼레이터·소환물·장치, 투사체도 `BObject`) `ObjectManager`의 한 줄에서 `BObject.CompareTo` 차례로 각자 틱한다 — `priority`(전투 객체는 아무도
  바꾸지 않음) 다음 `instanceUid` 작은 것 먼저. 번호는 풀에서 꺼낼 때(`BObject.OnAllocate`) 하나의 카운터로 — 재배치·【이동】은 새 번호. 우리 `deploySeq`(같은 카운터로 적·아군에 매김).
  틱을 시작할 때 `validAndBorned`(태어났고 번호가 있음)인 것만 `m_cachedList`에 옮겨 그 차례로 돈다 → 그 틱 안에 생긴 것(배치·출현·소환)은 다음 틱부터, 차례 전에 쓰러진 것은 건너뜀.
- **트윈 먼저**: 저지 자리 미끄러짐(「저지된 적의 자리」의 0.2초 트윈)은 어느 객체보다 먼저 — 우리는 줄을 돌기 전에 모든 적의 `_tickBlockMove`.
- **적의 틱**(`Enemy.OnTick` → `Unit.OnTick` → `Entity.OnTick`): 상태 기계(이동·공격) → `BuffContainer.Tick` → HP 회복 → SP → 능력들. 우리 `updateEnemy` → `_tickUnitBuffs`(버프, HP 회복).
- **아군의 틱**(`Character.OnTick`): `Unit.OnTick`(위와 같이 공격 → 버프 → HP 회복) → 저지 불가·기절이면 막던 적을 풂 → 저지 탐색(「누가 막나」) → `BasicSkill.Tick`
  (`OnTick`: SP 회복 `UpdateSpRecovery`, 스킬 끝 기다림·침묵·과부하; 그 뒤 스킬 동작들). 우리 `updateAlly`(장치는 공격 없음) → `_tickUnitBuffs` → `skill.tickActive`
  (진행 중 스킬의 `onTick`·지속시간) → `_searchBlockees` → `skill.tick`(SP, 자동 시전).
- **스킬 지속시간**: 지속 스킬의 능력(`ActiveBuffAbility`)은 수명 = 쿨다운(그 버프들 지속시간의 최댓값)이고, 쿨다운 타이머는 `Entity.OnTick` 끝의 능력 틱(`Ability.OnTick`)에서,
  스킬 버프는 그 앞 `BuffContainer.Tick`에서 줄어든다 — 둘 다 저지 탐색 앞. 능력이 더는 효과 중(`isAffecting` = 시전 중이거나 쿨다운이 남음)이 아니면 `BasicSkill.OnTick`이
  (`m_waitForSkillEnd`일 때) `OnSkillEnd`를 부른다. 그래서 끝나는 틱의 저지 탐색은 스킬 효과 없이 한다. 우리는 지속시간이 다 되는 순간 끝(`end('duration')`)까지 한 번에 하므로
  스킬의 끝 처리(`onEnd`)도 저지 탐색 앞(공식 `OnSkillEnd`는 탐색 뒤 — 스킬 버프는 이미 끝난 뒤라 효과는 같음). 진행 중 스킬의 `onTick`도 같은 자리(스킬 버프의 틱 자리).
- **투사체**: `Projectile`도 `BObject`라 쏠 때 같은 카운터로 번호를 받아 같은 줄에서 자기 차례에 날고 맞힌다(`ObjectManager.Register`가 `projectiles` 목록에도 넣음).
  쏜 틱에는 줄에 없어 다음 틱부터 난다. 우리 `projectiles.js` `seq`·`firedAt`·`step` — 줄 앞의 타이머(`battle.after`)나 줄 뒤의 자동 발동에서 쏜 것도 쏜 다음 틱부터
  (공식은 쏘는 쪽이 자기 틱 안에서 쏨). 전에는 아군 단계 뒤 투사체 단계에서 전부 옮긴 뒤 몰아서 맞혔고, 아군이 그 틱에 쏜 것도 그 틱에 한 칸 날았다.
- **버프**: 주인의 틱 안에서. 목록을 도는 동안 붙은 버프만 다음 틱부터 돌고(`DoubleBufferedList.GetEnumerator`가 바깥 순회를 시작할 때 목록을 `m_cachedBuffer`로 베껴 그것을
  돌고, `Add`는 원래 목록에 — 버프 목록은 `onEventPriority` 자리에 끼움), 앞 차례 유닛이 붙인 버프는 주인 차례인 그 틱에 바로 한 번 준다.
- **칸 색인**: 공식 범위 질의(`LitePhysicsUtil.FindTargetsInBox`)는 색인 없이 그 진영 유닛(`UnitManager.GetUnitsBySingleSide`)마다 지금 자리를 본다(`_CheckContainsPosition`).
  우리 칸 색인은 그와 같게 — 줄을 돌기 전에 모든 적을 지금 자리에 두고, 적마다 자기 틱 뒤에, 다른 유닛이 옮기면 그 자리에서(`displacement.js displace`의 밀기·당기기, 위 `char_2026_yu`의
  순간 이동, 숨김·드러남 `_setHidden`) 다시 둔다 → 앞 차례 적은 이번 틱에 간 자리, 뒤 차례 적은 서 있던 자리로 보인다.
- 출현·DP는 줄 앞, 자동 발동(`AutoChessBattleTrigger`, 코루틴)·재배치는 줄 뒤. 능력의 기다림과 `battle.after` 타이머는 아래 「전투 코루틴 차례」.
- 바뀐 것: 전에는 단계로 — 버프(전원) → 적(전원) → 칸 색인 → 저지 탐색 → 아군(전원, 스킬 틱 → 공격) → 자동 발동 → 투사체(전부). 보이는 차이: 배치 차례(보드 위치, 「작전 시작 차례 배치」)가 틱 차례라서
  보드를 돌리면 같은 틱의 경쟁 차례가 바뀐다(에이야퍄들라 더 크비트 아스카 `char_1016_agoat2`의 치료가 도우미들 틱과 겨룸 — `facing-invariance` 예외); 아군의 첫 휘두름은 첫 저지
  탐색보다 먼저; 앞 차례 저지자가 막은 적은 그 틱 자기 차례에 바로 공격(상자를 막힌 그 틱에 부숨); 다른 유닛 차례에 생긴 버프는 그 틱에 한 번 줄어듦. golden 이동은 커밋 메시지.
- 테스트 `test/sim/tick-order.test.js`(한 줄 차례, 그 틱에 생긴 유닛, 칸 색인·밀린 적, 스킬 지속시간 → 저지 탐색, 투사체), 고친 시험 `battle`·`pathing`(상자: `blocked` 이벤트로 봄)·`attack-timing`(둘째 휘두름)·`feedback1-transform`(重生 한 틱)·`facing-invariance`·`robustness`(강제 종료 시각), 투사체가 한 틱 늦게 떨어져 세는 창을 늘린 시험(`attack-forms` 라플란드 S2, `kits_alt_t4` 산크타 믹사파라토, `kits_t4` 노시스 坚冰(오라 0.1초 주기), `standin_acsupo` 三形, `standin_sharp2` 샤프 S1).

## 적이 걷는 법 (2026-11-04, 공식 클라에서 확인, 관리자 결정 2026-11-04)
제보: 전장#04 활성 오리지늄(`act1autochess_m04`), 아래쪽 침입 포인트 (9,10), (9,8)·(10,8)에 오퍼레이터, (9,9)는 비었음. 위쪽이 쓰러지면 아래쪽이 살카즈 대검사(`enemy_1010_demon`)를 막지 못하고 통과시켰다.
원인: 8~13라운드 웨이브(`act1autochess_h01`~`h06`)의 이 침입 포인트 경로는 체크포인트 (9,9)를 거친다. 우리 적은 칸 중심에서 칸 중심으로 걸어 (9,9) → (10,8)을 정확히 대각선으로 갔고, (9,8)까지 거리²가 0.50005라 저지 원(0.49999)에 닿지 않았다. 체크포인트 없는 1~7라운드 경로는 막혔다.
출처: 공식 클라(EN 판) `Enemy._MoveByCursor`, `DirectionCursor`(`PredictReached`·`GetNextDirection`·`OnTick`·`CheckReached`), `BasicCursor.MoveCheckpoint`(`GetNextDirection`·`CheckReached`), `Route.CheckReached`, `MoveController`(`CalculateMoveDelta`·`CalculateTotalForce`·`_CalculateSteeringForce`·`CalculateIsHanging`·`_CalculateObstacleAvoidForce`·`Reset`), 레벨 파일 `options.steeringEnabled`·경로 `visitEvery*`, 적 프리팹 `MoveController`. 코드 `server/sim/ai.js` `walkRoute`·`obstacleAvoidForce`·`advanceRoute`.
- **방향**: 매 틱 지금 칸의 `next[칸]` 중심을 향한다(이 모드의 모든 경로 `visitEveryTileCenter`·`visitEveryNodeCenter`·`visitEveryCheckPoint` false). 칸에 들어서는 순간 꺾고, 칸 중심을 거치지 않는다. 그래서 위 경로의 적은 (10,8) 칸에 들어서며 (10,4)로 꺾어 (9,8)의 저지 원을 지난다. 우리 `next`는 그대로(바닥을 덜 지나는 선호 포함, 「`grid.js`」 머리말).
- **체크포인트·도착**: 목표까지 0.05 안이면 다음 다리로(`reachDistance`는 이 모드 전부 0, 공식은 max(0.05, 값)), 경로 끝도 그 칸 안 0.05면 도착. 다음 체크포인트·끝이 한 걸음 안이면 그 자리에 놓는다(속도는 그대로). 끝난 다리는 그 틱에 다음 다리가 이어 받는다(WAIT 하나가 한 틱).
- **속도(조향)**: 모든 레벨 `steeringEnabled` true. 힘 = 벽의 힘 + (방향 × 속력 − 속도) × 조향 계수, 크기 최대 `_maxSteeringForce`. 새 속도 = 속도 + 힘 × dt, 크기 최대 속력. 이 모드 프리팹은 계수 8·최대 10이 기본, 비행 적 10종(`enemy_1005_yokai`·`_2`·`_3`, `enemy_1017_defdrn`, `enemy_1040_bombd`, `enemy_1041_lazerd`·`_2`, `enemy_1042_frostd`, `enemy_1112_emppnt`·`_2`)은 20·100, `enemy_2050_smsha`는 8·100. 속도는 출현 때(`Enemy.OnReset` → `MoveController.Reset`) 0이고, 저지·공격으로 서도 지워지지 않는다. `SeparateMoveController`(적끼리 밀어내기)를 쓰는 적은 이 모드에 없다.
- **벽의 힘**: 이동하는 틱 3번마다 읽어(첫 이동 틱에 바로) 방향에 수직인 성분만 남기고, 매 틱 max(0.5, 속도/속력)배로 더한다. 이웃 8칸 중 걸을 수 없거나 상자(지상만)인 칸에 대해, 발 위치의 몸 가장자리(좌우로 `_halfBodyWidth` 0.2, 상하로 0)가 칸 중심에서 그쪽으로 0.25를 넘으면 민다. 옆 칸은 그 축으로, 모서리 칸은 두 축이 다 넘을 때. 합을 길이 1로. 걸을 수 없는 칸에 서 있으면 가장 가까운 걸을 수 있는 이웃 쪽으로.
- **발 위치**(2026-11-07, 공식 클라에서 확인): 위 가장자리는 위치가 아니라 `MoveController._GetFootMapPosition`(위치 + `m_footOffset`, `OnStart`에서 `footMapPosition` − 위치)에서 잰다. 서 있는 칸은 위치로 정한다. 발 점은 애니메이터의 `footTransform`(Spine)이고, 값은 프리팹 `Graphic` y다: 이 모드 적 249종 중 203종 −0.2, 25종 −0.202, 8종(`msf` 계열) −0.33·−0.45, 비행 적 등 12종 0(`server/sim/walk.js` `FOOT_BY_ENEMY`). 그래서 지상 적은 아래쪽 벽에 더 일찍, 위쪽 벽에 더 늦게 밀린다: 복도 가운데 줄에서는 양쪽 다 밀지 않고, 위치가 칸 중심 아래로 0.05를 넘으면 위로, 위로 0.45를 넘으면 아래로 민다. 위쪽 벽에 얕게 다가가면 튕김(칸 중심 방향 기준 반사)을 지나 벽 칸에 0.02칸쯤 들어갈 수 있다. 공식 식도 같다. 맵 앵커(`Map.anchorTransform`)의 축척은 1로 본다 [추정·엔진: 씬의 앵커 값은 안 읽음].
- **체크포인트 `reachOffset`**(2026-11-07, 공식 클라에서 확인): `MoveCheckpoint.OnBegin`이 `m_offset`을 값으로 두고(`randomizeReachOffset`은 이 모드 전부 false), 목표는 칸 중심 + 오프셋이다(`get_targetPos`, 다음 칸이 목표 칸일 때의 `GetNextDirection`, `CheckReached`). 값이 있는 경로는 `act1autochess_escaped_single` 3경로(비행, 칸 가장자리까지 ±0.5)와 `act2autochess_h07_05` 1경로·`_s` 1경로(지상, 네 체크포인트의 `(9,5)` 근처). 데이터는 `[행, 열, d행, d열]`, 단계는 `{ t: 'move', p, o }`(`tools/build-data.mjs resolveRoute`). 경로 미리보기와 남은 거리의 뒤쪽 다리는 칸 사슬 그대로 둔다.
- **튕김**: 한 걸음이 걸을 수 없는 칸으로 넘어가면 그 칸 중심 방향을 기준으로 걸음을 반사한다. 전에 있던 「칸 중심으로 돌아갔다 가기」는 공식에 없어 지웠다.
- **벽 칸**(2026-11-15, 공식 클라에서 확인): 걸을 수 없는 칸에 선 지상 적(벽 가장자리를 튕김으로 스친 몸, 밀리거나 끌린 뒤 남은 속도로 넘어간 몸)은 그 칸의 경로 노드에 거리가 없어(`Route.Node.isValid` = 거리 ≥ 0이 거짓) `MoveCheckpoint.GetNextDirection`이 방향 0을 준다. 그래서 조향은 속도를 줄이기만 하고 벽의 힘이 가장 가까운 걸을 수 있는 이웃 칸으로 꺼낸다(`server/sim/walk.js` `inWallTile`, `ai.js walkRoute`·`walkCursor` 둘 다). `Enemy._MoveByCursor`의 「무효 칸」(`Map.CheckGridValid`)은 맵 밖만이다(`GetDirectionToGoBackFromInvalidPos`). 전에는 그런 칸에서 다리 목표(경로 끝)로 곧장 걸어 벽을 뚫었다 — 제보: 전장 #05 오리지늄 기류 발생 장치(`act2autochess_m01`, 규정 `act3autochess_m05`도 같은 꼴)에서 방어 포인트 오른쪽 (9,3)–(9,5)에 오른쪽을 보게 둔 글래디아(`char_474_glady`) S3의 마지막 捕网(자기 앞으로 당기기)이 벽 (9,6) 건너편 적을 벽에 붙이고, 그 적과 그 사망 소환물(모룽 `enemy_1195_sfyin`의 목제 인장 `enemy_1196_msfyin` 등, 아래 「사망 소환물의 자리」)이 벽 칸에 들어가 벽을 지나 글래디아 쪽으로 왔다. 재발 방지: `test/sim/wall-tile-walk.test.js`.
- **저지 원 경계**: `Character.CheckInBlockRange`는 거리² ≤ 반경²(우리 `<`를 `≤`로).
- **순찰 체크포인트(PATROL_MOVE)**(2026-11-20, 공식 클라에서 확인): 순찰 지점에 닿으면 `BasicCursor._MoveNext`가 그 체크포인트의 `PatrolMoveCheckpoint.NextCursor`로 다음을 고른다. 다음 체크포인트가 MOVE가 아니면(순찰·대기·사라짐·나타남 등 — `IsValidPatrolCheckPoint`는 MOVE(0) 말고 1~10을 다 받음) 그것으로, 다음이 MOVE이거나 체크포인트가 더 없으면(경로 끝은 체크포인트가 아님) 이 지점까지 끊김 없이 이어진 그런 체크포인트들의 첫째로 돌아간다. 그 앞이 MOVE이거나 첫 체크포인트면 다음으로 넘어간다. 한 틱에 50번 넘게 돌면 오류를 적고 넘어가는 안전장치가 있다(우리는 `advanceRoute`의 틱당 16회). 그래서 가상적: 총(boss_2·9)은 (3,9) → (2,3) → (5,9)를 끝없이 돌고, 루시안(`act2autochess_h07_05` 경로 8: 순찰 셋 + MOVE (5,9)를 다섯 번)은 첫 세 지점만 돌며 MOVE와 뒤의 네 바퀴에는 가지 않는다(자리는 같고, 전에는 19개를 다 돈 뒤 첫 구간으로). 시뮬: `simdata.js normCpType` 'PATROL' → `ai.js compileRoute`의 `patrol` 다리 → `patrolNext`(이전: 보스 키트에만 붙던 `bosses.js patrolLoop`, 마지막 다리에서 첫 다리로 — 근거 없이 둔 것). 재발 방지: `test/sim/feedback5-cb4-pins.test.js` 「item 29」·「patrolNext」.
- 恐惧·诱导·추적(2026-11-07, 공식 클라에서 확인): `Enemy.FearController`·`AttractController`·`TracePositionCursor`가 각자 `DirectionCursor`를 들고 같은 `_MoveByCursor`로 걷는다. 그래서 경로 걸음과 같은 한 걸음(`server/sim/walk.js` `walkCursor`·`steerStep`)을 쓴다: 다음 칸 중심, 조향, 벽의 힘, 튕김, 한 걸음 안이면 그 자리에 놓임. 고른 지점의 칸에 들어서면 그 지점(칸 중심 + `reachOffset`)으로 향한다. 恐惧는 지점까지 0.05 안이면 다음 지점을 고른다. 속도는 경로 걸음과 이어진다(恐惧가 끝나도 지우지 않는다). 밀려난 뒤에는 남은 속도 때문에 벽 칸에 몸이 0.08칸쯤 들어갔다 벽의 힘으로 돌아올 수 있다. 전에는 직선 걸음에 조향이 없었다.
- 그대로 둔 것: 경로 미리보기(`routePreview.js`)는 칸 사슬 그대로. 화면으로는 아직 확인하지 않았다 [화면 미확인].
- 예전 판: v0.1.0은 이 경로에서 9행을 따라 걸어 막혔고, v0.2.5부터 대각선 경로로 못 막았다(표본 태그만 돌림).
- 테스트 `test/sim/enemy-walk.test.js`(제보 재현 + 실제 판 경로, 칸 재계산, 조향, 벽의 힘, 전 스테이지 경로 도착). 제보 재현 네 건은 고치기 전에 실패함을 확인.

## 사망 소환물의 자리 (2026-11-15, 공식 클라에서 확인)
- 공식: 사망 소환 템플릿 `enemy_dead_spawn`(모룽·수신·센구안·펑취안·칭밍 등의 재능 `DeadSpawn`; 첸사·신싱의 `enemy_dead_spawn[sfji]`도 같은 노드 — `_passableMask`만 NONE인데 `_useMapPosition`이 켜져 있어 쓰이지 않음)은 `SummonEnemiesFollowMyRoute`(`_useMapPosition` 1, `_randomOffsetBound` 0.5, `_passableMask` WALK_ONLY, `_useRandomDelay` 1, `_randomDelayRange` 0.7, `_delayTime` 0)다. 노드가 돌 때(쓰러질 때, 추락 `FALLDOWN`은 아님) 소환마다 기다릴 시간을 `IBattleRandom.Range(0, 0.7)`로 뽑고(블랙보드 `delay`·`_delayTime` 대신), 본체의 그 순간 자리(`mapPosition`, 칸 중심으로 맞추지 않음)와 남은 경로(`originRoute`·`originCursorIndex`)를 잡아 둔 채 그만큼 기다린 뒤(`Scheduler.SpawnSummonedEnemyTrackedInGameMode`) 생긴다 — 그때 x·y 따로 ±0.5(블랙보드 `offset_bound`가 있으면 그것, 이 재능들에는 없음)를 뽑아(x 먼저) 경로가 닿는 점일 때만(`Route.CheckReachable`) 쓰고 아니면 본체 자리. `_managedByScheduler` 1·`_dontBlockWave` 0이라 웨이브(전투)는 그 소환을 기다린다.
- 우리(2026-11-20부터 위대로): `content/enemies/archetypes.js` `deadSpawnSpot` → `helpers.js spawnChildren`의 `spot` { map, bound 0.5, delay 0.7 } — 죽을 때 마리마다 지연을 뽑고(`b.after`, `holdsBattle`), 생길 때 흔들림을 뽑아 걸을 수 있는 칸(`groundPassable`)이면 그 점, 아니면 본체 자리. 본체 자리마저 벽 칸이면(벽을 스친 몸) 가장 가까운 걸을 수 있는 칸 안으로 0.45까지 당긴다 [추정·엔진: 공식 본체는 벽 칸에 서지 않는다고 봄] (`groundSpot`). 전에는 곧바로 0.2 간격 나란히 생겼다. 비행 본체(枯朽萃聚使徒)의 소환은 그대로(즉시, 나란히). 늦게 나오는 소환의 등장 그림은 fx.md 「규정 살카즈 후예 무리」 재생 조물 등장. 재발 방지: `test/content/enemies_bosses.test.js` 「DeadSpawn children」.
- **웨이브 캐스터 쾌속정**(`enemy_1162_magmot`, 2026-11-21, 공식 클라에서 확인): 재능 `DeathRattle`의 템플릿 `enemy_magmot_summon`은 같은 `SummonEnemiesFollowMyRoute`지만 `_onlySummonOneInTheSamePlace` 1이라 다른 길을 탄다 — `enemy_key` 하나를 본체의 그 순간 자리(`mapPosition`)에 `ignoreOffset`을 켠 채 넘겨, 흔들림이 없다. 이 길에서는 가장 가까운 걸을 수 있는 칸의 중심(`_useMapPosition` 0)도 `_randomOffsetBound` 0.1도 쓰이지 않는다. 지연은 블랙보드 `delay`(프리팹의 재능 버프 `magmot_deathrattle` 블랙보드 0.8; `enemy_database`의 재능 블랙보드에는 없음)이고 `_useRandomDelay` 0, 웨이브는 기다린다. 그래서 웨이브 캐스터(`enemy_1161_tidmag`) 하나가 쓰러진 지 0.8초 뒤 쾌속정이 쓰러진 바로 그 점에, 그때의 남은 경로로 생긴다(벽을 스친 몸이면 위와 같이 `groundSpot`). 우리: `content/enemies/element.js` `magmotSummon`. 전에는 쓰러지는 순간 생겼다. 재발 방지: `test/content/enemies_bosses.test.js` 「its 控潮术师 comes 0.8 s after」.
- 전에는 벽에 붙어 죽은 본체의 소환물이 0.1 옆 벽 칸에 생겨 위 「적이 걷는 법」 벽 칸의 옛 걸음으로 벽을 뚫었다. 재발 방지: `test/sim/wall-tile-walk.test.js`(두 시즌 모든 지상 적을 벽에 붙여 쓰러뜨려 소환물이 걸을 수 있는 칸에 서는지 훑음, 제보 판 재현).

## 죽음인 퇴장과 조용한 퇴장 (2026-12-10, 공식 클라에서 확인)

쓰러짐이 아닌 퇴장도 공식은 둘로 가른다. 버프 노드 `Withdraw`·`WithdrawTokens`의 `_switchToDeadState`가 참이거나(`Character.Withdraw` → 끝난 이유 `DEADLIKE_WITHDRAW`) `InstantKill`·`KillTokens`·`Entity.Suicide`면(HP 0) 이유가 죽음(`Entity.IfReasonIsDeath`)이고, `_switchToDeadState`가 거짓이면 `SILENT_WITHDRAW`다. 죽음이면 `DeadState` 모습·사망 이펙트·`ON_UNIT_DEAD` 소리·회수 지연이 있고 버프의 `ON_OWNER_KILLED`가 돈다; 조용한 퇴장은 그 어느 것도 없이 곧바로 사라진다.
- 시뮬: `Battle.retreat`의 `dying`이 그 값이고 부르는 곳마다 적는다(타입에서 필수 — 빠지면 `npm run typecheck`가 멈춤). 'die' 사건의 넷째 칸 `1`이 「쓰러짐은 아니지만 죽음」이며 `shared/protocol.js dieIsDeath` 하나로 화면(`units.js die`의 `quiet`, `app/info.js showsDeathFx`, `fxgame.js allyDeathFx`)과 소리(`audio.js deathSfxUrl`)가 읽는다. 이유(`reason`)는 그대로라 「쓰러졌을 때」 효과(맹약·전략)는 바뀌지 않는다.
- 죽음(`dying: true`) — 소환물의 수명: `suicide_after_buff[switch_to_dead]`(W의 적 방향, 위디의 공학용 저수포, 사막의 오벨리스크, 로즈몬티스의 전술 장비, 시의 '작은 즈자이', 스카디의 시본, 지난날의 잔상, 저주인형, 전자동 스타일러는 `withdraw_target_as_dead_when_buff_finish`), `bgsnow_subbow_t_1[withdraw]`, `jesca2_jckshd_t[suicide]`, `mcgraf_t_suicide`, 뮤엘시스의 분열 복제 `mlyss_wtrman_summon[trigger]`. 주인 스킬의 끝: 니어 더 래디언트 나이트 S3, 비나 빅토리아 S3, 카제마루 S2, 사일런스 더 패러디그매틱 S2(`slent2_s_2`), 켈시 에스페란타 S3(`kalts2_s_3[token_ctrl]`), 트라고디아 S2. 주인의 퇴장: `die_to_kill_token`(과 `siege2_s_3[kill_token]`·`phatm2_s_2[die]`·`monstr_t_1[die_to_kil_token]`) — 아래 「주인과 함께 떠나는 소환물」. 능력: 터진 적 방향·잔상(`suicide`), 본능의 부름의 폭발, 캐서린의 회수(`cathy_s_2[recycle]`), 네크라스 S3, 메커니스트 S3의 돌진, 켈시 에스페란타가 내려앉는 전술 앵커 `token_10068_kalts2_mtship`(`Kalts2S3CheckAbleToLand` → `Suicide`). 체리 3호의 S1·S2(`Withdraw`, 조용)는 기본 모드의 `RallyPoint.Withdraw`가 HP 0으로 바꾸므로 여기에 든다.
- 조용함(`dying: false`) — 네크라스 S1과 주인 퇴장(`necras_t_1[withdraw]`), 칼튼의 주인 퇴장(`morphs_t_1[withdraw]`), 엑시아 더 뉴 커버넌트 S3의 배달 좌표(대전에는 안 나옴 — 아래), 터진 왕의 바둑돌·샴페인 폭탄, 메딕프로브의 수명(스킬 `skcom_withdraw`의 `suicide_after_buff`), 울피아누스·벨로네의 표식(`RespawnEnd`의 `WithdrawTokens`), Mon3tr S3가 자리를 옮길 때의 재구성체 철수, 켈시 에스페란타 S3가 거두는 오퍼레이터, 이네스 S3 첫 배치, 상인의 자동 철수, 습격 도약. 던진 바둑돌(跟子)은 투사체라 죽음이 없다.
- 오퍼레이터: 수르트 잔불, 니어 더 래디언트 나이트 S2 끝(`nearl2_s_2[withdraw]`), 토가와 사키코 S3 Fever 끝(`oblvns_s_3[fever_undead]`), 벨로네 S3가 제자리로 못 돌아갈 때(`DemetrS3CastSkill` → `Suicide`)가 죽음이다. 터치의 둘째 재능(`acmedc_t_2`)은 `ON_OWNER_KILLED`라 이 넷에도 SP를 준다 — 전에는 수르트만 세고 나머지는 「스킬이 계획한 퇴장」이라 뺐다(추정이었음).
- 안젤리나 더 멜로우 위시의 표식(`token_10071_aglna2_agairp`)은 템플릿·스킬 프리팹에 노드가 없지만 소리 표에 제 `ON_UNIT_DEAD` 뱅크(`a_bat_arngmkdpr`)가 있어 죽음으로 둔다.
- 배치 제한(2026-12-11, 공식 클라에서 확인): 공식은 한도 때문에 판 위의 소환물을 거두는 일이 없다. 손패 배치는 막기만 하고(`TokenCard.isMaxDeployed`면 `readyToSpawn`이 거짓), 스킬·재능이 부르는 배치(`SpawnTokenOnTileByIDAbility.DoSpawnOnTile` → `Deck.SpawnTokenFreely`)는 칸(`CheckBuildable`)과 주인이 서 있는지만 본다. 프리팹의 `_checkTokenMaxDeployCnt`가 켜진 능력만 먼저 한도를 보고, 찼으면 부르지 않는다 — 우리 소환물 가운데 로즈몬티스 S3의 전술 장비와 위셔델 재능·S3의 잔상뿐이다(`content/tokens.js atDeployLimit`·`SPAWN_CHECKS_LIMIT`). 사막의 오벨리스크·'작은 즈자이'·종이 인형·'눈 부신 태양'·황금의 맹세·샴페인 폭탄·적 방향·지난날의 잔상·네크라스의 소환물·칼튼은 꺼져 있어 한도와 상관없이 놓인다. 전에는 한도를 넘으면 가장 오래된 것을 거두었다(추정이었음).
- 시(`char_2015_dusk`) '작은 즈자이'(2026-12-11, 공식 클라에서 확인): 문구의 「소환/갱신」은 대상 **칸**의 이야기다. 그 칸에 이미 '작은 즈자이'가 서 있으면(`_addBuffsIfOverlay`) 새로 부르지 않고 HP를 가득 채우며(`dusk_token_overlay`, 치료 금지 무시) 25초를 다시 세고, 다른 칸이면 하나를 더 부른다. 전에는 하나뿐이라고 보고 서 있던 것을 옮겼다.
- 스킬이 놓는 칸(2026-12-11, 공식 클라에서 확인): 로즈몬티스 S3·비즈왁스 S2·카제마루 S2의 `TileSelector`도 에벤홀츠 S2·W S2와 같은 `BETTER_ENEMY_WITH_COLLIDER`(`_alwaysRandomInTheEnd`)다 — `kits/shared/tier1.js betterEnemyTiles`(순서는 diy.md 「에벤홀츠 S2 잔상 칸 순서」). 로즈몬티스·비즈왁스는 자기 범위의 지상 적, 카제마루는 자기 칸과 주변 8칸(x-4)의 공중 적까지 본다. 전에는 길 쪽 칸·정면부터였다.
  - 니어 더 래디언트 나이트 S3의 '눈 부신 태양'(`NEARL2_SKILL_3`, 범위 x-5): 빈 배치 칸(울타리 포함) 가운데 지상 적이 선 칸(그 위에서는 위협도 순)이 먼저, 없으면 그녀 방향의 앞 → 뒤 → 왼쪽 → 오른쪽에서 처음 빈 칸(`op-nearl2.js swordTile`). 떨어질 때의 피해·기절은 '눈 부신 태양'의 스킬(`sktok_nearl2_3`)이라 빈 칸이 없으면 그것도 없다. 전에는 가장 가까운 적 쪽 칸에 놓고, 빈 칸이 없으면 그녀 자리에서 터졌다.
  - 뮤엘시스의 원거리 유동체가 나뉘는 칸(`MLYSS_WTRMAN_SUMMON`): 유동체 방향의 앞 → 뒤 → 왼쪽 → 오른쪽에서 처음 빈 칸, 넷 다 찼으면 거기 선 유동체·복제 중 가장 먼저 나온 것의 HP를 채우고 복제의 시간을 다시 센다(`_addBuffsIfOverlay`). 전에는 가장 가까운 적 쪽 칸이고 찼으면 아무 일도 없었다.
  - 비나 빅토리아 S3의 황금의 맹세(`NO_CHARACTER_AND_NEAREST`): `_maxNum` 1은 꺼져 있어(`_limitTargetNum`) 캐릭터가 없는 저지대 배치 칸(울타리 포함) 전부에 한꺼번에 놓인다 — 우리와 같음.
  - 엑시아 더 뉴 커버넌트 S3의 `ANGEL2_S3`는 배달 좌표가 아니라 **내려오는 오퍼레이터**의 칸을 고른다(`Angel2DeployCharacterOnTileBySelector`; 범위 0-1이라 늘 좌표가 있던 그 칸). 배달 좌표를 놓는 능력·버프는 없고 그녀의 소환물 카드로만 놓이는데, 이 모드는 두 시즌 모두 그 카드를 손패로 주지 않는다(`shopStateTokenDict` `HIDDEN`; PRTS 「携带技能【使命必达！】的新约能天使，不会提供所属召唤物」). 그래서 대전의 S3는 공격력과 5연타뿐이고 포격·배달은 없다(전술 앵커와 같은 길, diy.md 「선발 추가 3명」; 관리자 결정 2026-11-26으로 옛 편차를 걷음). 전에는 키트가 첫 적 옆 칸에 좌표를 저절로 놓았다. 좌표가 서 있을 때의 포격·배달 코드는 남아 있다. `ANGEL2_S3_Linear`(37)를 쓰는 선택자는 그녀의 프리팹과 S3 프리팹에 없다.
- 소환물이 나타날 때의 피해·기절(2026-12-11, 공식 클라에서 확인)은 **지상 적만**이다: '눈 부신 태양'·사막의 오벨리스크·전술 장비(`sktok_*` 선택자 `_targetMotion` WALK)와 종이 인형(`kazema_standin[damage]` WALK_ONLY). 니어 더 래디언트 나이트의 첫째 재능(배치 때 주변 4칸)도 같다. 전에는 공중 적도 맞았다(추정이었음). `content/tokens.js burst`, `op-nearl2.js`.
- 재발 방지: 원인 제거 — `dying`은 타입에서 필수, 한도로 거두던 듣는 곳은 지움; `test/sim/deathlike-exits.test.js`(사건·소리·화면·터치), `test/sim/loadout-summons.test.js`(한도), `test/content/kits_alt_t5.test.js` 「夕 S3」, `test/content/kits_t1t2.test.js` 「风丸 S2」, `kits_t6.test.js` 「耀骑士临光 S3: 耀阳 stands…」, `kits_alt_t6.test.js` 「缪尔赛思, ranged 流形: the split…」·「6_13 新约能天使 S3 使命必达！」(칸), `tokens_devices.test.js` 「appear bursts take ground enemies only」.

## 주인과 함께 떠나는 소환물 (2026-12-10, 공식 클라에서 확인)

공식은 주인이 떠날 때 소환물을 데려가는 공통 코드가 없고(`Character.OnFinish`·`BattleController.OnCharacterFinished`는 카드만 돌려놓음), 주인이 든 버프가 `ON_OWNER_FINISH`에 `KillTokens`(죽음)나 `WithdrawTokens`(`_switchToDeadState` 거짓이면 조용함)를 돌 때만 함께 떠난다. 쓰러짐이든 철수든 이유를 가리지 않고, 쓰러져 칸에서 기다리는 것과 분열 복제까지 주인의 소환물 전부다. 수명이 없는 버프의 `ON_BUFF_FINISH`(`angel2_s_3[card_eff]`)도 주인이 떠날 때만 끝나므로 같다.
- 누가 다는지는 자료다: `tools/local-extract/token_exits.py`가 오퍼레이터·스킬 프리팹에서 읽어 `tools/assets/local-token-exits.json`으로, `tools/build-data.mjs tokenLeaves`가 `leavesWithOwner`(`'dead'`·`'silent'`, 없으면 남음)로 낸다. 줄이 없는 소환물이면 생성이 멈춘다. 조용함: 네크라스의 소환물, 칼튼, 엑시아 더 뉴 커버넌트의 배달 좌표(`token_10056_angel2_target`). 남는 것: 메딕프로브, 나이팅게일의 환영, 실버애쉬 더 레인프로스트의 독수리, 켈시 에스페란타의 전술 앵커, 사일런스 더 패러디그매틱의 드론·카제마루의 종이 인형(둘은 스킬 버프의 끝이 거두고, 주인이 떠나면 스킬도 끝난다), 울피아누스·벨로네·안젤리나 더 멜로우 위시의 표식(키트가 거둠).
- 시뮬: `content/tokens.js installOwnerExit` 한 곳. 키트는 제가 들고 있던 것(재고·전술 포인트 형태·대기열)만 제 `death` 훅에서 비운다. 전에는 키트마다 따로 거두어, 빠진 사막의 오벨리스크·전술 장비·'작은 즈자이'·시본·스킬 밖의 '눈 부신 태양'·유동체·크롤러호 - 방호 유닛·프라마닉스 더 프레리타의 방어 포인트·공학용 저수포·타자기·위셔델의 잔상이 수명까지 남았다. 제시카 더 리버레이티드·메커니스트의 것은 `battle.kill`(이유 `killed`)이던 것이 다른 것과 같은 이유 `expired`의 죽음이 됐다.
- 쓰러져 기다리던 유동체도 뮤엘시스가 떠나면 끝나고, 그녀의 재배치가 새 유동체를 부른다(전에는 그녀가 없어도 제 시간에 일어났다).
- 재배치: 손패의 소환물 카드는 주인이 서 있을 때만 놓인다(`Deck.SpawnCharacterOrToken`이 `TokenCard.hostIsAlive`를 봄). `enableRespawn`은 주인이 설 때까지 기다린다. 시본과 방호 유닛은 주인과 떠난 뒤 주인이 다시 서면 제 재배치 시간 뒤 제 칸에 돌아온다. 수명이 다해 카드로 돌아간 것은 칸을 잡지 않는다(`Battle.isReservedTile`).
- 재발 방지: 원인 제거 — 자료가 정하고 듣는 곳이 하나; `test/sim/owner-exit.test.js`(자료의 소환물 전부 × 쓰러짐·철수).

## 해 없는 경로 끝 퇴장 (2026-12-17, 공식 클라에서 확인)

적이 경로 끝에 닿으면 공식은 `Enemy.ReachExit`로 상태 기계를 `ReachExitState`(`OnEnter`: 저지 풀기 → `_PlayAnimation` — 프리팹 `_useSpecificReachExitAnim`이 켜져 있고 `ReachExit` 클립이 있으면 그것, 아니면 그 모드의 `Move`(움직임이 없으면 `Idle`)를 틀고 DOTween 시퀀스로 사라짐)로 바꾼 뒤 `FinishMe(REACH_EXIT)`한다 — 죽음이 아니다(`Entity.IfReasonIsDeath`는 2·3·5·8). 그다음 `Enemy.OnFinish`는 그 적이 `unharmful`이 **아닐 때만** `BattleController.OnEnemyReachedExit`(전투 사건, 무대 경보 `ON_ENEMY_REACHED_EXIT`, 게임 모드의 탈출 처리 `AutoChessGameManager.OnEnemyReachExit`)를 부른다. 해 없는 적(스테이지의 `isUnharmfulAndAlwaysCountAsKilled`, 소환 노드의 `_unharmful`)은 그 어느 것도 없이 회수 지연 1초 뒤 사라진다.
- 시뮬: `Battle.leak(e, { unharmful: true })` — 누출 기록(`_recordLeak`)·`enemyLeak` 훅이 없고, 'leak' 사건의 셋째 칸 `1`을 `shared/protocol.js leakIsHarmful` 하나로 화면(`app.js`: 칸·화면 번쩍임 없이 사라짐)과 소리(`audio.js`: 경보 없음)가 읽는다. 'die' 사건·`kill` 훅은 어느 누출에도 없다(`death` 훅은 이유 `leak`).
- 가상적: 주의 '칼날'·'방패'('갑주를 베는 검'·'갑주를 부수는 해머', `enemy_9014_acstma`·`9015_acstmb`, 적)의 돌진 도착: 돌진 버프 `acstma_s_1`(·`acstmb_s_1`)이 경로를 대상 칸으로 바꿔(`EnemyChangeRouteToTargetUseSelector`) 도착이 경로 끝이고, `ON_OWNER_REACH_EXIT`가 3×3 폭발(`CreateBuffInRange` `[reach_target]`)과 복제(`SummonEnemiesFollowBranchRoute`, `_unharmful`)를 낸다. 스테이지(`level_act1autochess_h08_01`)의 둘은 `isUnharmfulAndAlwaysCountAsKilled`라 해 없는 퇴장이다(`bosses.js kitBlade` `replace(…, true)`). 【瘫痪】 끝(`[special_stun]` `ON_BUFF_FINISH`의 `InstantKill`)만 죽음(`kill`)이다. 전에는 도착도 `kill`이라 'die'·쓰러짐 클립·`kill`/`death`(이유 `killed`) 훅이 났다.
- 걸어서 경로 끝에 닿는 일반 누출(`ai.js` → `leak(e)`)은 해 있는 누출 그대로다: 두 시즌 웨이브에서 해 없는 스폰(`data/waves.json` `unharmful`)은 이 둘과, 키트가 경로만 읽는 분기 자리표(`enemy_1005_yokai`)뿐이다.
- 재발 방지: `test/content/enemies_bosses.test.js` 「“斩胄之剑” dive that lands」(사건·훅·누출 기록), `test/ui/audio.test.js` 「an unharmful enemy's reach exit … sounds no alarm」.

## 인형사 <대역>의 공격 범위 (2026-11-26, 공식 클라에서 확인)
- 문제(관리자 제보): 카제마루(`char_4016_kazema`)가 치명상으로 <대역>(替身)이 되면 주변 8칸을 쳐야 하는데, 본체 범위(1-1, 자기 칸과 정면 1칸) 그대로라 배치 방향 정면만 쳤다. 처음 가져온 upstream 코드부터 범위를 바꾸는 곳이 없었다(회귀 아님). S2 「종이 공예 쌍영」이 소환하는 대역 토큰(`token_10022_kazema_shadow`)은 자기 범위(3×3)라 원래 맞았다.
- 공식: 인형사 특성 블랙보드의 `talent_override_rangeid_flag` 1과 특성 자체의 `rangeId`(카제마루 x-4 = 자기 칸과 주변 8칸; 공식 표에서는 이 모드에 없는 维荻(`char_4107_vrdant`) x-4, 双月(`char_4124_iana`) x-1, 若叶睦(`char_4183_mortis`) 1-1도 같음, 스펙터 디 언체인드는 플래그 없음). 공식 클라에서 확인: `Character.GetModeRangeId`가 스킬 범위 다음으로, 지금 모드에서 유효한 재능(`BasicTalent.CheckValidModeTalent` — 재능의 부모 모드가 지금 모드)의 `GetOverrideAttackRangeID`(플래그 > 0이면 그 재능의 `rangeId`)를 쓴다. 본체 범위가 1-1이니 특성의 부모 모드는 <대역> 모드다.
- 동작: `professions.js` `TUNE.dollkeeper`가 플래그가 있으면 데이터의 `trait.rangeGrid`를 프로필 `dollRangeGrid`로 읽고(플래그가 있는데 범위가 없으면 오류로 멈춤), `installDollkeeper`가 모드가 바뀌는 때 — 전환 애니메이션(2초)이 끝날 때(`*_switchend`) — 그 범위로 바꾸고, 되돌아가는 전환이 끝날 때나 <대역>이 쓰러질 때 본체 범위로 돌린다. 전환 중에는 강제 무장 해제라 공격 범위가 상관없다. 유닛의 `liveRangeGrid`(상세 정보 카드가 읽는 범위)도 같이 바뀐다 [화면 미확인]. 다른 인형사가 이 모드에 들어와도 같은 길을 탄다.
- 재발 방지: `test/sim/dollkeeper-range.test.js`(두 시즌 모든 인형사 말 훑기 + 하네스의 뒤·대각선 적 + 실제 판 경로).

## 인형사의 교대 (2026-12-24, 공식 클라에서 확인)

인형사(傀儡师) 셋 — 카제마루(`char_4016_kazema`), 스펙터 디 언체인드(`char_1023_ghost2`), 유키 마코토(`char_4217_makoto`) — 의 <대역> 전환. 근거: charpack 프리팹의 `CommonAbilities`
(`kazema[switch2stand]`·`[switch2normal]`, `ghost2[…]`)와 `Modes`, 버프 템플릿 `*_switchbegin`·`*_switchend`·`*_standin[switch]`·`kazema_standin[damage]`·`kazema_tr`, 종이 인형 토큰 프리팹, `AppearTalent`.
- **전환마다 버프를 두 번 지우고 전역 버프를 두 번 다시 받는다.** `*_switchbegin`(전환 시작)은 `ClearAllBuffs` → `InterruptCharacterSkill` → `OnRallyPointLikeReborn` → `ClearCharacterSp`,
  `*_switchend`(나오는 클립이 끝난 뒤, 2초)는 `ClearAllBuffs` → `OnRallyPointLikeReborn` → `SwitchMode`. 본체 → <대역> → 본체 한 바퀴에 네 번이다. 전에는 상태 이상만 지우고 전역 버프는 그대로였다.
  - 지우기는 블레이즈 디 이그나이팅 스파크와 같은 `Battle.clearAllBuffs`: 시간이 정해진 버프와 상태 이상을 준 쪽과 상관없이 끝내고, 시간 없는 버프·`persist`·전역 버프의 것은 남긴다(아래 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」).
    치명타는 특성이 바로 받아 전환을 시전하므로(`kazema_tr`의 `TriggerAbility` `_castDirectly`) 지우기도 그 타격 안에서 한다.
  - 전역 버프 다시 받기는 `Battle.rejoinGlobalBuffs`(훅 `rejoin`). 그래서 배치 때 맹약 층을 주는 특질(`gar_event_onstart`)이 전환의 시작과 끝에 한 번씩 다시 돌고, 시간 창을 주는 특질은 창이 새로 열리며, 장비의 중첩과 한 번뿐인 잠금(견고한 빅토리아 해머)도 처음부터다.
    전에는 파투스가 준 특질(`garrison_108_a/b`)만 전환마다 한 번 돌았다(upstream #415·#429의 플레이어 확인) — 그 예외는 없앴고 모든 `gar_event_onstart`가 같은 길로 돈다. 전환 한 번에 한 번이 아니라 두 번이다 [화면 미확인].
    견고한 빅토리아 해머: 치명타의 8초 불사는 그 전환이 끝날 때 지워지고 잠금이 새로 생겨, <대역>의 첫 치명타를 한 번 더 버틴다 [화면 미확인] (`test/content/fatal-order.test.js`의 실제 매치 경로).
  - SP 비우기는 전역 버프를 다시 받은 뒤다(노드 순서).
  - 독행 맹약의 SP는 다시 받을 때마다 다시 들어온다(2026-12-24 뒤쪽). 버프 `act2autochess_bond_eff_solo`의 SP는 ON_BUFF_LATE_ENABLE의 강제 `ModifySp`다: 버프가 켜질 때(`Buff._UpdateIsEnabledIfNotFinished`) 표시가 서고 주인의 다음 버프 틱(`BuffContainer.Tick` → `Buff.OnLateTick`)에 한 번 돈다. 그래서 전환 시작의 SP 비우기보다 뒤이고, 전환 중의 SP 회복 정지와 <대역>의 정지도 지나간다(강제 — 아래 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급). 인형사는 전환의 시작과 끝에 한 번씩, 블레이즈 디 이그나이팅 스파크는 쓰러짐과 일어남의 세 번에 받는다 [화면 미확인]. 전에는 배치 때만 주었다. 구현: `server/sim/content/bonds/addon/battle.js`가 훅 `rejoin`에서 다음 스케줄 차례로 미뤄 준다. 재발 방지: `test/content/bonds_addon.test.js` 「独行」.
- **<대역>은 같은 캐릭터의 모드 1이다.** 전환은 능력치를 고쳐 쓰지 않는다 → 공격력·방어력·최대 HP는 자기 것 그대로. 전에는 카제마루가 종이 인형 토큰(`token_10022_kazema_shadow`)의 공격력·방어력·최대 HP로 싸웠다.
  - 모드가 더하는 것은 모드 1의 재능 버프 `*_standin[switch]`뿐: 특성 블랙보드 `atk`·`max_hp`를 MULTIPLIER로(모듈이 없으면 0, 정예 PUM-X 공격력 +15%, 스펙터 디 언체인드 PUM-Y 최대 HP +20%), <대역>의 20초 동안.
    키트가 프로필 `dollMods`로 값을 주고 `professions.js installDollkeeper`가 모드가 올 때(전환이 끝날 때) 버프 `trait:standin`으로 걸고 돌아가는 전환이 시작될 때 뗀다. 전에는 전환 시작부터 걸려 있었다.
    유키 마코토는 자기 템플릿 `makoto_standin`을 키트가 건다(그대로).
- **카제마루 재능 「종이접기의 꽃」의 때.** 그녀 자신의 것은 <대역>으로 가는 전환의 나오는 클립(`StandBorn`, `Start_B`)이 `kazema_stand_damage`로 `Talents/1`을 시전한다 — 그 클립의 공격 이벤트(0.267초), 전환 시작에서 1.267초.
  아직 전환 안이라 모드 버프(모듈 공격력)는 없다. 전에는 전환이 시작되는 틱에 토큰 공격력으로 쳤다. S2가 소환한 종이 인형은 `AppearTalent`가 나타날 때 0.2초짜리 `kazema_standin[damage]`를 걸고 피해는 그 버프가 끝날 때다(이펙트는 버프와 함께 시작). 전에는 나타나는 틱.
- **S2의 종이 인형은 스킬의 공격력 +%를 받는다**(`_buffsToToken`의 `kazema_s_2[token]`: ATK MULTIPLIER `atk`, 스킬 시간 동안; PRTS 2스킬 비고 「享受与风丸相同的攻击力加成（先于天赋的群体伤害生效）」) → 나타날 때의 피해도 그 공격력. 전에는 못 받았다.
- 그대로 둔 것: 전환 시작과 끝에 HP를 최대로 맞추는 것(공식은 죽는 클립의 `*_switch[heal]` 한 번; 끝에 다시 맞추는 것은 전환 안의 유실로 1 HP에 남던 제보 때문), `ghost2_switchend`가 본체로 돌아올 때 부르는 능력 `switch_recover_sp` — 이 모드에서는 붙지 않는다(2026-12-24, 공식 클라에서 확인): 그 이름의 능력은 X 모듈(`uniequip_002_ghost2`) 2·3단계의 재능 프리팹 `ghost2_equip_1_2_p1`·`ghost2_equip_1_3_p1`(재능 키 `10`, `ActiveBuffAbility`의 버프 `ghost2_e_t_10` = ON_BUFF_START `ModifySp` `sp` 8 / 15, 강제 아님)에만 있고, charpack·스킬 프리팹·1단계 모듈에는 없다. 이 모드의 스펙터 디 언체인드는 어느 시즌에서나 정예가 모듈 1단계(`equipLevel` 1), 일반은 모듈 없음. 더 높은 단계로 내는 시즌이 생기면 본체 복귀 때 그 SP를 주어야 한다 — 재발 방지: `test/sim/feedback2-doll.test.js` 「module stage ≤ 1」.
- golden: 인형사가 든 전투가 움직임 — roster 004·015·048, act3-roster 010·034·036·037·039, act3-bonds의 egirShip-low·iberiaShip-low·miraShip-low·sargonShip-low·suntShip-high, diy-067(유키 마코토), matches coop8-HARD-3·asc-coop2-ABYSS-33-A5-cards; 이펙트 golden은 roster-004.
- 재발 방지: `test/content/fartooth-doll-swap.test.js`(전환의 시작과 끝에 층, 시간 창이 새로 열림), `test/content/kits_t1t2.test.js`의 2_11 둘(자기 능력치, 모듈은 모드가 온 뒤, 재능의 때, 종이 인형의 공격력 +%), `test/content/kits_t5.test.js`·`kits_alt_t5.test.js`(스펙터 디 언체인드 모듈), `test/match/ascension-relics-allies.test.js` 「风丸 as her <替身>」.

## 盟约·특질·장비·생성기 2라운드 (2026-10-11, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
출처: EN 클라(2026-08) 버프 템플릿 그래프와 공식 클라(EN 판; 레포에는 클래스·메서드 이름만). 핫픽스(DefinedFix.lua en/zh)에 아래 클래스 없음.
이때 관리자 결정이 필요했던 세 가지(阿戈尔 吞噬가 팀원 오퍼를 먹는가, 특질 `attrByBond`의 배치 때 고정, 桑葚 미러 판 「가장 오른쪽」)는 관리자 결정 2026-10-11로 정했다(아래 「阿戈尔 吞噬 팀원」·「特质 attrByBond」·「桑葚」).
- **谢拉格 6명 寒风 = 필드당 하나**: 그래프 `act1autochess_bond_eff_kjerag`의 `[env]`는 맵 컨트롤러에 붙는 하나 — `AutoChessAssignBondCharCntToBB(_filterAllSides)`
  = 플레이어별 인원의 최대 ≥ 6이면 `[storm]` 하나, 지속 20 + 0.1 × 층의 층은 `AutoChessAssignBondStackCntToBB(_assignAllPlayerIndex)` = 플레이어별 층의
  최대. 그래서 공동 필드(联防·보스)에서 둘 다 6명이어도 바람은 25초마다 한 번(이전: 플레이어마다 하나 → 寒冷 두 번 = 冻结), 6명이 아닌 팀원의 층이 더 높으면
  그 층. `bonds/nation/kjerag.js installKjerag`(전투 저장소에 하나), `devices.js kjeragColdWind`. 테스트 `test/content/bonds_core.test.js` 「谢拉格 6 on a shared field」.
- **拉特兰 탄약**: `AmmoSkillCountModifier`(`_modifyMaxCount`·`_addCountUsePercent`) → `CastSkillWithLimitTimes.SetMaxAdditionCountPercent` →
  `_UpdateMaxAdditionCount`: 더하는 탄 = `MathUtil.RoundToInt(f32(원래 최대 탄) × f32(Σ비율))`, `FP.Round`는 .5에서 짝수로. 즉 원래 최대 탄 기준·반올림·
  최대 탄에 더함(이전: floor(남은 탄 × (1.05 + 0.015·층))). 8발·10층: +2(이전 +1), 10발·0층: 0.5 → +0. `bonds/nation/laterano.js lateranoAmmo`.
  모델 안 함: 공식은 층이 바뀔 때마다(`_checkDiffWithOldStoreCnt`) 최대 탄을 다시 정함 — 우리는 스킬 시작 순간의 층.
- **灵巧 오라 = 배치 때 한 번 판정**: 그래프 `act1autochess_bond_eff_skillful` ON_BUFF_START의 `AutoChessFilterCharacterBondIds(_checkTargetInRangeId "x-4")`(
  `LitePhysicsUtil.FindTilesInBox`로 받는 쪽 칸 둘레 3×3, 칸마다 `AutoChessBattleUtil.GetChessInstByPos`의 말 → 맹약) — 멤버 말이 없으면 버프 끝, 있으면 `x-5`(십자, 자기 칸
  포함)로 `in_normal_range`. ON_BUFF_TRIGGER(층 변화)는 층 ≥ 40이면 공속, 아니면 `in_normal_range`일 때만. 그래서 받는 쪽이 **배치될 때** 판정하고 필드에 있는 동안
  유지 — 멤버가 물러나거나 쓰러지거나 옮겨도 이미 받은 쪽은 그대로, 값은 지금 층. 멤버 말 위치 = 그 말의 판 위치(집 칸 — 【이동】으로 떠나 있어도 그대로, 기습 착지는 옮김: 아래 「기습 착지는 판 위치를 옮긴다」, 2026-12-11; 전에는 서 있는 칸) —
  작전 시작 차례 배치에서 먼저 나온 오퍼도 아직 안 나온 멤버의 말을 봄. 이전: 0.25초마다 다시 계산(쓰러진 멤버만 몸 칸에서 계속, 물러난 멤버는 끔).
  재배치·기습 착지·받는 쪽의 【移动】(`moveRedeploy`)은 새 배치라 새 칸에서 다시 판정한다(아래 「【移动】과 전역 버프」; 2026-11-25부터 — 이전에는 【移动】이면 판정을 유지했다).
  `relocate`(이벤트 없이 칸만 바꿈)는 판정 유지. 물러난(쓰러짐 아닌) 멤버의 말도 집 칸에 있는 것으로 셈: 전투 중 캐릭터가 끝나면(쓰러짐·철수, 이유 10·11 = 다시 태어남·【移动】 빼고)
  `AutoChessGameManager.OnDestroyEntity` → `AutoChessBattleUtil.DestroyEntityToDummy`가 캐릭터를 거두고 그 말의 `ChessInst.pos` 칸에 쓰러진 모양의 더미를 세울 뿐,
  말은 판 위치 표(`chessMapInfo.chessInstMap`)에 남는다(그 표에서 빼는 `ChessMapInfo.RemoveChessInst`는 준비 단계의 회수·끌어 놓기만 부름; 공식 클라에서 확인, 2026-11-25).
  받는 쪽은 오퍼레이터만: 전역 버프 프리팹 `act1autochess_bond_eff_skillful`의 `_options` = 아군·직업 마스크 639(소환물 128·장치 256 빠짐). 테스트 「灵巧: only operators receive it…」.
  `bonds/addon/battle.js judgeAura`. 테스트 `test/content/bonds_addon.test.js` 「灵巧」.
- **特质 `gar_event_selfkillenemy` 처치 수**: 그래프가 `current_cnt`를 ON_BUFF_START(배치마다)에 0으로 — 재배치하면 처음부터 셈(이전: 전투 내내 이어짐).
  【移动】도 새 배치라 처음부터(아래 「【移动】과 전역 버프」, 2026-11-25부터 — 이전에는 【移动】이면 이어 셌다). `garrisons/effects/events.js`(`deploy`). 테스트 `garrisons_battle.test.js` 「selfkillenemy」.
- **特质 `respawnTimeByBond`(耀骑士临光 garrison_144)**: EN 템플릿에 이 키가 없고 비슷한 `act1autochess_gar_eff_respawnByBond`(퇴장 때 카드 버프, 층/divide **floor 없음**)만
  있다. CN의 새 템플릿일 수 있어 그대로(floor 단계 + 상시 재배치 배율).
- **炎 9명 炎佑 ATK ×1.5 = 전체 ATK**: `bond_eff_yan[long]`이 ATK FINAL_SCALER(`content/tokens.js spawnYanyou`의 [ASSUMED] 삭제).
- **突袭手雷·催泪瓦斯·战栗维式重锤 = 모든 피해 출력**: `acarm064[core]` ON_OUTPUT_DAMAGE, `acarm058` ON_OUTPUT_MODIFIER `IsDamage` → Dice, `acarm045` ON_OUTPUT_DAMAGE `IsDamage`
  + `CheckBuildableType MELEE` → Dice — 스킬 피해·광역의 각 대상·지속 피해도(이전: 일반 공격 대상만). 원소 손상(게이지)·장비 발동 피해·막타는 뺌 [추정: 원소 손상은
  `IsDamage` 아님]. `items/shared.js onDamageEnemies`. 테스트 `test/content/items.test.js` 「every damage instance procs」.
- **浓缩嗅盐 면역 목록**: `acarm059` `abnormalImmunes` FROZEN·SILENCED·STUNNED·LEVITATE + `abnormalComboImmunes` SLEEPING → 冻结·沉默·晕眩·浮空·睡眠(麻痹 빼고 沉默 넣음).
  모델 안 함 [추정]: 공식 면역은 버프라 HP가 70 % 위인 동안 이미 걸린 기절도 눌릴 수 있음(우리는 새로 걸리는 것만 막음).
- **拉特兰桥夹**: `acarm057` ON_SKILL_START에 `triggered = 0`, ON_AFTER_ATTACK에서 스킬 중·`triggered == 0`·남은 탄 ≤ 1이면 먼저 `triggered = 1` 후 Dice → 성공 시
  `AmmoSkillCountModifier.Execute` = `RecoverEventCount(MathUtil.CeilToInt(f32(maxCount) × 0.4))`(maxCount = 拉特兰 탄 포함 그 시전의 최대), 배치당 최대 3회.
  즉 **스킬 한 번에 한 번만 굴림**(이전: 1발이 될 때마다).
- **失衡 — 벽에 막힌 밀기**: `Enemy.States.UnbalanceState`는 시간표가 아니라 물리 — `OnTick` → `_UpdateFriction`이 매 프레임 마찰로 속도를 줄이고
  속력 ≤ 0.1이면 끝. 벽(고지대·맵 끝)이 막으면 그 자리에서 멈춰 끝난다 → 우리 길이 = 막히기까지 걸린 시간(행의 位移时间 T 동안 균등 감속으로 멈추는 운동에서
  `T·(1 − √(1 − 간 거리/거리))`), 최소 0.1 s(PRTS 失衡硬直). 2026-10-31 공식 클라에서 확인: `_UpdateFriction`은 매 프레임 속력 −= 마찰 계수 × 중력 × 질량 × 0.5 × dt
  (균등 감속), 끝은 속력 ≤ 0.1이면서 `OnEnter`가 둔 최소 시각(그때 시각 + 0.1 s)이 지났을 때 — 둘 다 시뮬과 같음. (2026-12-11부터 시간표 대신 그 물리를 그대로 — 「밀기도 시간에 걸친다」). 이전 추정
  「벽에 막혀도 그 행의 시간」 삭제. 테스트 `test/sim/unbalance.test.js`.
- **적 생성기 예외** (`server/match/waves.js`, 지금 데이터에서는 안 일어남): 클라 `_GenerateRandomEnemyData` — 그 유형 후보가 없으면 그 라운드는 뽑기 없음(이전:
  SPECIAL로 다시 뽑기); `_DoReplaceActionDataClient` — 뽑기가 없거나 뽑힌 키에 적 데이터가 없으면(`LogError` 후 false) 자리표시 액션은 `isValid = false`
  (이전: 자리표시 적 그대로 소환); 새 키의 P/f = 0이면 0마리(이전: 1마리, 우리는 무효 처리). 테스트 `test/match/waves-official.test.js` 「the client generator's exceptions」.
  `docs/research/05-enemies-levels.md` §3.2·§6 `k` 열·§7, `05-enemies.json generation.recommendedAlgorithm`, `00-INDEX.md` #12에 「08이 대체」 표시.
- **桑葚(`band17`) 「가장 오른쪽」 — 관리자 결정 2026-10-11(두 번째 답) 「클라대로」**: 반전 판(최후 공세 오른쪽)에서도 **원시 필드 열**이 가장 큰 유닛
  (`bands/battle.js drugTrial`의 `tileC`). 근거: 클라 버프 템플릿 `act1autochess_band17_buff[self]`·`[check]`가 `AssignGridPositionToBlackboard`의 열을 그대로 비교
  ([추정] GridPosition은 쪽마다 뒤집히지 않음). 같은 날 첫 답은 「반전을 따라감」이었다. **되돌리기**: 그 플레이어 판 기준(반전 판은 필드 왼쪽이 오른쪽)은
  `tileC` 대신 `ps.mirror ? -u.tileC : u.tileC` — 2026-10-11 전까지의 동작. 테스트 `bands.test.js` 「桑葚 … mirrored half」.
- **桑葚 재배치 재판정**: 템플릿 ON_BUFF_START가 배치마다 `[core]`와 `[self]`를 주고, `[self]`는 0.1 s 뒤(`triggerInterval 0.1`, `AutoChessIsInBattle`) 같은 플레이어 쪽
  유닛 모두에 `[check]` → 둘 중 왼쪽 것의 `[core]`를 지움. 그래서 전투 시작 뒤의 배치(재배치·기습 착지·【移动】·소환물)도 0.1 s 뒤 다시 판정한다 — 그 플레이어의 유닛 중
  더 오른쪽이 없으면 유지하고 자기보다 왼쪽 유닛의 것을 지우며, 있으면 자기 것을 잃는다(이미 잃은 유닛은 되찾지 않음). 이전: 전투 시작 때 한 번. [추정] 소환물·【移动】도
  새 배치로 봄. 전투 시작 때도 0.1 s 뒤에 판정한다. 패시브 전략과 규정의 표식(`band_shield`)이 같은 함수(`bands/battle.js drugTrial`)를 쓴다. 테스트 `test/content/bands.test.js` 「桑葚」(실제 경로 포함).
- **전략의 전역 버프는 누구에게 붙나** (2026-12-25, 공식 클라에서 확인 — 전역 버프 프리팹의 `targetCategory`·`professionMask`, 버프 템플릿): 전투에 거는 전략의 버프는 모두 분류 DEFAULT(1)이고, 직업 마스크는
  멀베리(`band_mberry`) 「약용 재갈 실험」만 767(오퍼레이터 + 소환물), 나머지는 639(오퍼레이터만)다(예외: 님프의 칸 표식 `act3autochess_band19_buff`은 적에게 붙고 마스크 없음). 전에 소환물을 안 가리던 셋을 고쳤다.
  - **약용 재갈 실험**: 분류 TRAP_OR_ITEM인 소환물(메딕프로브 … 는 늘, 늑대 무리·유동체·체리 3호는 배치 뒤 전환이 끝날 때까지)은 효과를 받지도, 남의 것을 가져가지도 않는다. 일어서는 소환물은 일어설 때(훅 `rejoin`) 받는다.
    체리 3호의 잔해는 끝내 받지 않는다(「전술 포인트를 오가면 버프가 지워진다」). 적 기록으로 된 아군('염의 가호', 걷는 아군)은 캐릭터가 아니라 받지 않는다. 그러나 **더 오른쪽에 서 있는 것만으로는 셈에 든다**: `[check]`는 같은 쪽 유닛 모두에 거르지 않고 붙고(`CreateBuffToCertainSideUnits`)
    직업 TRAP(장치)만 지나치므로, 메딕프로브보다 왼쪽에서 판정받는 오퍼레이터는 효과를 잃는다. 쓰러져 전술 포인트로 칸에 남은 소환물도 센다.
  - **나흐체러르의 나비**(칼라이샤 `band_qalaisa`): 쓰러진 오퍼레이터 쪽의 모든 캐릭터가 공격력을 받는다(`AutochessCreateBuffToSpecifiedChar`) — 소환물은 분류와 상관없이 받고, 적 기록으로 된 아군은 받지 않는다(전에는 받음).
  - **재활용**(휴머스 `band_humus`): 주위 네 칸에서 분류 DEFAULT인 아군 유닛 하나를 고르게 뽑는다(`CreateBuffInRange`: 고급 옵션 꺼짐, 마스크 없음). 문구는 「오퍼레이터 1명」이지만 소환물·걷는 아군·SP를 받지 않는 오퍼레이터도
    뽑히고, 그러면 SP는 사라진다(전에는 SP 스킬이 있는 오퍼레이터 가운데서만 뽑음).
  - 재발 방지: `test/content/bands.test.js`(「桑葚 药枚实验 and the summons」·「休谟斯 回收利用: any unit」·「卡莱莎」).
- **克莱门莎(`band13`) — 켜진 맹약만, 调和 멤버 포함**: 그래프 `act1autochess_band13_buff` ON_OWNER_KILLED → `AutoChessFilterCharacterBondIds(_considerManiShip)` →
  `AutoChessTriggerGarrisonAbility` → 공식 클라 `AutoChessGarrisonManager._TriggerGarrisonStatusRefresh` → `ScenePlayerData.AddBondCount`는
  켜지지 않은 맹약(`GarrisonBond.isActive` false)에 층을 주지 않는다 → `requireActive: true`, 调和 멤버(调和가 켜져 있을 때 — `support isMember`)도 쓰러지면 셈. 이전: 켜짐
  확인 없음(위 2라운드 D1은 그래프 노드만 본 판정), 자기 맹약만. 전투 중 층 증가 중 `requireActive: false`였던 곳은 이것뿐(특질 `gar_event_*`는 이미 true). 준비 단계의
  층(서버 규칙 SERVER_PREP_*: `bands/meta.js` prep_finish_char_bond_add_layer, `choices.js` addLayer, `server/match/builtinMeta.js` 장비, 특질 「无需激活盟约」)은 클라
  경로가 아니라 그대로. 테스트 `bands.test.js` 「克莱门莎」(실제 경로 포함).
- **特质 attrByBond = 배치 때 계산 — 관리자 결정 2026-10-11 「클라대로」**: 클라 버프 템플릿 `act1autochess_gar_eff_attrByBond`는 노드가 모두 ON_BUFF_START에 있다
  (`AutoChessAssignBondStackCntToBB` → 층 ÷ divide_num `_finalFloor` → 능력치마다 × 단계, 상한 `max_stack` 999999) — ON_BUFF_TRIGGER가 없어 전투 중 층이 늘어도 다시
  계산하지 않는다. 그래서 그 오퍼레이터가 다시 배치될 때(쓰러진 뒤 재배치·기습 착지·【移动】 — 아래 「【移动】과 전역 버프」, 2026-11-25부터; 이전에는 【移动】이면 유지했다)만 그 순간의 층으로 다시 정한다. `act2autochess_gar_eff_attrByBond_add_onstart`도
  ON_BUFF_START뿐이라 같은 방식(이전에는 층이 늘면 돌고 있는 시한 버프를 다시 계산; 관리자 결정 2026-10-11 「공식이 배치 때만 계산하면 그대로」 — 화면 확인 항목). `ab_damageScaleByBond`(ON_BUFF_TRIGGER)와 `respawnTimeByBond`(EN 템플릿 없음)는 계속 층을
  따라감. `garrisons/effects/stats.js installReaders`. **되돌리기**: `installReaders`의 `layerGain` 재계산 목록 `live`에 attrByBond·add_onstart를 다시 넣으면 2026-10-11 전 동작
  (층이 늘 때마다 다시 계산; bonds.md T1). 테스트 `test/content/garrisons_battle.test.js` 「attrByBond」(실제 경로 포함).
- **阿戈尔 吞噬 팀원 — 관리자 결정 2026-10-11 「지금 규칙 유지(A)」**: 에기르 멤버는 앞 칸의 오퍼레이터를 주인과 상관없이 먹는다(#140 결정 그대로, `bonds/nation/egir.js devour`).
  그래프 읽기(bonds.md B9: 맹약이 안 켜진 팀원은 `eat_calculated`로 안 먹음)와 다르지만, 联防·보스 필드는 두 플레이어 구역 경계에 공격 지점·배치 불가 칸이 있어 팀원
  오퍼레이터가 에기르 멤버 앞 칸에 설 수 없으므로 결과가 같다(관리자 설명). 동작 변경 없음.
- **사막 나침반(`chess_item_6_07_e`, 黄沙罗盘) 「첫 스킬 끝」 = 배치마다**: 클라 버프 템플릿 `act1autochess_acarm103_buff` ON_BUFF_START가 `has_used_skill`을 0으로, ON_SKILL_FINISH는 그 값이 0일 때만
  사르곤 운반자에게 `sp`(그다음 1) → 재배치하면 다시 받는다(이전: 전투당 한 번). `items/effects/bond.js` `doneSeq`(배치 번호). 기습 착지·【移动】도 새 배치 —
  공식 클라에서 확인(2026-11-25): 【移动】은 `Character.MoveLikeRespawnSelf`(`FinishMe`(사유 11 `MOVE_LIKE_RESPAWN_SELF`) → `Deck.SpawnCharacterOrToken` →
  `Deck.Card.SpawnPrefab`, 보통 배치와 같은 길로 새 캐릭터)이고, 기습 착지 `AutoChessRebuildCharacterOnTile`도 같은 함수를 부른다 → 새 캐릭터가 태어날 때
  `BattleController.RegisterUnit`이 전역 버프를 다시 붙여(위 「에기르(맹약) 부활은 공식 클라대로」의 근거) ON_BUFF_START가 다시 돈다.
  테스트 `test/content/items.test.js` 「黄沙罗盘」(재배치·【移动】).
- **【移动】과 전역 버프 — 옛 캐릭터와 함께 끝나는 것과 새 캐릭터가 다시 받는 것** (2026-11-25, 버프는 2026-11-26부터): 공식 【移动】은 옛 캐릭터를 끝내고(`FinishMe` 사유 11 → `Entity.OnFinish`가
  버프·능력을 모두 지움) 카드에서 새 캐릭터를 보통 배치와 같은 길로 만든다(위 사막 나침반 줄). `Character.MoveLikeRespawnSelf` 자체는 옛 캐릭터에서 아무것도 넘기지 않는다(공식 클라에서 확인:
  카드 번호를 들고 `FinishMe` → 덱 `SpawnCharacterOrToken`뿐, 둘째 판 `_MoveLikeRespawn`도 카드를 찾아 같은 함수). 그래서 `moveRedeploy`는 그 오퍼레이터의 버프를 끝낸다 —
  `removeBuff`로, `onRemove`가 도니 공식 ON_BUFF_FINISH와 같다 —, 새 캐릭터가 다시 갖는 것만 빼고: `persist` 버프(재능·특성·모듈, 아래 전역 버프, 카드의 공유 블랙보드에 남는 것 — 에기르(맹약) 吞噬 이득은
  템플릿 `act1autochess_bond_eff_egir[eat_mark]`가 먹은 이의 공유 블랙보드 `egir_bond_atk`·`egir_bond_block_cnt`·`egir_bond_hp`에 더하고 맹약 전역 버프의 ON_BUFF_TRIGGER가 새 캐릭터마다 그 값으로
  다시 붙이므로 【移动】에도 남는다), 도는 스킬과 그 스킬 버프, 스킬이 넘기는 것(`keep` — 울피아누스 S3: 제2재능 「血脉的哺养」 중첩, PRTS 备注 「【移动】后仅继承下列效果：技能进度、第二天赋叠加层数」).
  HP는 옮기기 전 HP 비율 그대로(PRTS 术语释义 「以当前血量在目标位置部署」, 안젤리나 더 멜로우 위시 S3 备注 「立刻流失一次生命值以匹配移动前的生命比例」). 공식 클라에서 확인(2026-11-26): 배치 길
  (`Deck.Card.SpawnPrefab` → `CharacterCard.SpawnInternal` → `BattleController.CreateCharacter` → `Character.BuildAt` → `Entity.Init`)은 `lastFinishReason`을 보지 않고
  새 캐릭터를 최대 HP(`Entity.get_initHp` = `maxHp`)·스킬의 `initSp`로 시작한다. 비율을 넘기는 것은 【移动】하는 오퍼레이터 자신의 버프다 — 울피아누스 `ulpia_s3_hp_ratio_sync`, Mon3tr
  `monstr_s_3[sync_hp]`, 벨로네 `demetr_s3_t[born_sync]`, 첸 더 던스트릭 `chen3_s2_t[hp_ratio_sync]`, 켈시 에스페란타 `kalts2_s3_restore_sync_hp`: 옛 캐릭터의 ON_OWNER_FINISH가
  사유 MOVE_LIKE_RESPAWN_SELF일 때 `AssignHpRatioToBB`로 HP 비율을 카드 공유 블랙보드에 두고(다른 사유면 −1), 새 캐릭터의 ON_OWNER_BORN이 0보다 크면 `FetchHpToBlackboard`
  (`_isHpRatio`: (그 비율 − 지금 비율)·최대 HP만큼 `Modifier.NewHp`)로 맞춘다. SP는 같은 키트들의 버프가 새 캐릭터에서 비운다(`ClearCharacterSp`: `ulpia_s3_respawn_buff`·
  `chen3_s2[ban_sp]`·`demetr_s3[disable_sp]`·`kalts2_try_restore_skill`·`monstr_s_3[reborned_passive]`). 우리는 유닛이 그대로라 최대 HP가 바뀔 때마다 HP 비율을 지키고(`units.js`
  `_recalc`), 도는 한 번 충전 스킬의 SP는 0이며(여섯 스킬 모두 `maxChargeTime` 1), 끝에서 옮기는 【返回】는 `clearSp` — 같은 결과다. 옛 캐릭터와 함께 끝나는 최대 HP 버프가 있으면 HP가
  아니라 비율이 남는다. 테스트 `test/sim/feedback3-ulpia-move.test.js` 「…keeps the HP ratio, not the HP…」. 안 읽음: 착지 때 SP를 주는 배치 효과(迅捷作战粮 등)와 그 `ClearCharacterSp`의 차례. 도는 스킬이 이어지는 것은 이 모드의 【移动】이 모두 그 오퍼레이터 자신의 스킬이 일으키고 그 스킬이 진행을
  넘기기 때문이다. 다른 【移动】 키트도 공식 클라에서 확인(2026-11-26): Mon3tr S3 `monstr_s_3_buff[respawn]`의 `RespawnCharacter`가 넘기는 공유 블랙보드 키에
  `monstr_skill_progress`가 있고, 첸 더 던스트릭 S2는 착지한 새 캐릭터에 `chen3_s2[respawn_buff]`(그 스킬의 6초)를 준다. 벨로네 S3·켈시 에스페란타 S3는 스킬이 【移动】을
  되풀이하고 착지 뒤에도 이어진다(PRTS 备注). 여섯 키트의 버프 템플릿에서 옛 캐릭터의 다른 버프를 새 캐릭터로 넘기는 노드는 없다(카드 버프는 Mon3tr의 `respawn_buff`와 켈시 에스페란타가
  물린 오퍼레이터에 거는 것뿐). 안젤리나 더 멜로우 위시 S3는 CN 클라 전용 동작이라 넘기는 것을 확인할 자료가 없다 [추정·자료 없음: CN 클라 전용 클래스 — 스킬과 탄환은 남김].
  키트에서 그 기준으로 고친 것(2026-11-26): 첸 더 던스트릭 제2재능 「한서각지」(寒暑觉知)의 쥔 회피(`chen3_t2[evade]`)와 7초 셈(`chen3_t2[timer]`)은 옛 캐릭터의 버프라 배치마다
  — 【移动】도, 쓰러진 뒤 재배치도 — 처음부터(이전: 둘 다 이어짐); Mon3tr 재능 「자가 복구」(自我修复)의 `monstr_t_1[born_charge]`(ON_OWNER_BORN)는 S3 【移动】에서도 돈다 — 새 캐릭터가
  태어나므로(같은 born에서 `monstr_s_3[route]`가 모드를 바꿈) 【返回】 뒤 재구성체가 칸이 비는 대로 바로 돌아온다(이전: 스킬 시작에 물린 그때부터 재배치 시간 15초); 적 「'데몬의 칼날'」
  (`enemy_2048_smgrd`)의 [국가](【国度】)는 【移动】한 새 캐릭터에도 그 칸이면 다시 붙는다(`AbstractBindingTileGlobalBuff.VerifyUnitTile`; 이전: 【移动】은 건너뛰어 옛 버프를 지닌 채 [국가]
  밖으로 나가도 남았음). `enemies/leaders.js`, `kits/ops/op-chen3.js`·`op-monstr.js`, 테스트 `test/local-patch-diy-chen3.test.js` 「寒暑觉知 after a 【移动】…」,
  `test/content/op_monstr.test.js` 「S3 不死…」, `test/content/enemies_bosses.test.js` 「【国度】 stays on every tile…」. 직업 특성 상태도 같은 기준으로(2026-11-26, 공식 클라에서 확인): 비술사(秘术师)가 모은 에너지는 그 특성의 충전 능력(`ChargeRangedAttack`·`AbilityChargeableGroup`)의
  `m_chargeTimes`이고 능력의 데이터를 정할 때(`DoSetData`) 0이 되며, 드론 술사(驭械术师)의 드론 배율은 특성 능력 `CammouTrait`의 마지막 대상·중첩 수(`DoSetData`가 능력
  블랙보드의 처음값·증가·상한·최대 중첩(없으면 프리팹 값)으로 처음값을 두고 중첩 0, 대상이 바뀌면 `SetFunnelAtkScale`이 중첩 0부터)라 — 둘 다 능력 자신의 칸이고 카드의 공유 블랙보드가 아니다 — 【移动】의 새 캐릭터는 둘 다 처음부터다
  (이전: 【移动】이면 이어짐). 지금 【移动】하는 키트 가운데 비술사·드론 술사는 없어 게임에서 달라지는 것은 없다. `professions.js installFunnel`·`installMystic`, 테스트
  `test/sim/funnel-redeploy.test.js` 「…a 【移动】 restarts it…」, `test/sim/feedback5-mystic-store.test.js` 「a 【移动】 holds no energy either…」. 그대로인 것: 클로저 S2 배치 비용 반환은 【移动】에 안
  돈다(공식 `closur_s_2[friend]`가 마지막 퇴장 사유 MOVE_LIKE_RESPAWN_SELF·EXTERNAL을 거름); 이네스·쏜즈 더 로드스타·에벤홀츠·「대리인」(`standin-acspec`)·왕(자기 복귀)의
  `!move` 갈래는 그 오퍼레이터를 【移动】시키는 키트가 없어 돌 일이 없다. 사르곤(맹약) 빌려 준 이의 【移动】은 그의 `[share][buff]`가
  옛 캐릭터와 함께 끝나 빌려 주기도 끝난다(아래 「빌려 주기의 생애」 ⑥). 「관리자 결정 2026-11-25」로 옛 편차를 걷었다: 이전에는 HP·버프·도는 스킬을 모두 남겼다(docs/history/0.1.2.md §22.3,
  옛 근거는 吞噬 이득을 공식이 잃는다고 보았음 — 공유 블랙보드라 공식도 남는다). 지형·기류 버프도 끝나고 새 칸의 것을 처음부터 받는다(`content/devices.js` `deploy`). 테스트
  `test/sim/feedback3-ulpia-move.test.js` 「…end his other buffs but the second talent's」·「…气流 follows the tile change…」·「the 阿戈尔 devour gains stay…」, `test/content/bonds_core.test.js` 「…the lender’s move ends the lending…」.
  공식이 새 캐릭터에 **다시 붙이는 것**(`BattleController.RegisterUnit`이
  `m_globalBuffs` 전부를 `TryAddBuff`: 맹약·특질·장비의 전역 버프, 룬 `env_gbuff_new`·`env_gbuff_new_with_verify`)과 배치마다 다시 붙는 특질 동적 능력(룬
  `char_dynamic_ability_new`)은 ON_BUFF_START·처음 상태부터 다시 돈다 — 【移动】에도 보통 배치처럼 다시 판정하고 다시 센다. 그래서 灵巧 오라(`bondeffect_skillful`, `env_gbuff_new`)는
  새 칸에서 다시 판정(둘레에 멤버 말이 없으면 끝), 특질 attrByBond(`env_gbuff_new_with_verify`)는 지금 층으로 다시 계산, 특질 `gar_event_selfkillenemy` 처치 수
  (`env_gbuff_new_with_verify`)와 `gar_event_consume_ammo` 센 수(동적 능력)는 0부터. 같은 기준으로 이미 그렇던 것: 사막 나침반 「첫 스킬 끝」, 桑葚 재판정,
  `attrByBond_add_onstart`. 「규정」 특질 `gar_event_onstart_inrange`(스카디 더 커럽팅 하트 `garrison_64`)도 【移动】을 배치로 센다 — 남의 것도 그녀 자신의 것도(2026-11-25부터, 아래 「규정 특질 — 전투 쪽」). 이전(2026-11-25 전): 이 넷은 【移动】이면 건너뛰었다(클라가 진짜 (재)배치에서만 ON_BUFF_START를 돌린다고 보았음). `bonds/addon/battle.js`(灵巧 `deploy`),
  `garrisons/effects/stats.js installReaders`, `garrisons/effects/events.js`. 테스트 `test/content/bonds_addon.test.js` 「灵巧」, `test/content/garrisons_battle.test.js`
  「selfkillenemy」·「consume_ammo: a redeployment and a 【移动】…」·「attrByBond (26 ids)」.
- **炎国短刀·有限加速器 = 이 시즌 장비, 쌓임은 배치마다** (2026-10-25, 묶음 U): 이 시즌 활동 표 `eff_acarm040`·`eff_acarm052`(`env_gbuff_new_with_verify`)가 다른 모드
  이름의 전역 버프 `act1vautochess_equip_acarm024_global_buff`·`…acarm037_global_buff`를 붙인다(이름만 다른 모드). 두 전역 버프의 셈(`buff_cnt` 0)은 버프 자신의
  것이고 배치마다 새로 붙으므로(黄沙罗盘과 같음) 쌓임은 그 배치 동안만 간다(이전: 전투 내내).
  - 炎国短刀: 템플릿 `act1vautochess_acarm024_buff` ON_SKILL_START — `Dice(prob)` 뒤 `buff_cnt < atk_buff_cnt`면 `acarm_024_buff[atk]`(INFINITY, 최대 10겹,
    `trap_acarm40_buff`)와 `buff_cnt` +1. 마지막 갈래(`buff_cnt == get_gold_cnt` → `trap_acgarm_buff_02`·소리)는 이 시즌 어느 블랙보드에도 `get_gold_cnt`가 없어
    돌지 않는다.
  - 有限加速器: 템플릿 `act1vautochess_acarm037_buff` ON_OUTPUT_MODIFIER — `acarm037_cd == 0`일 때, 소지자가 내는 **피해 중 공격 종류가 ADDITION(附加伤害)이
    아닌 것** 또는 **치료**마다, 60겹 미만이면 파생 버프 `autochess_acarm037_buff[attack_speed]`를 끝내고 새 합으로 다시 만든 뒤 `buff_cnt` +1, `acarm037_cd` = 1.
    전역 버프(`triggerLifeType` INFINITY, `triggerInterval` 0.2, `waitFirstTriggerInterval`)의 ON_BUFF_TRIGGER가 0.2초마다 `acarm037_cd`를 0으로 →
    **배치 시각부터 0.2초 칸마다 한 번까지**. 이전: 일반 공격 동작마다, 쿨다운 없이(스킬 피해·치료는 안 셈, 0.2초 안 연타는 더 셈).
    우리: `hit` 이벤트(회피 판정 전 = 피해가 나가는 순간)와 `heal`(재생 틱 제외). ADDITION = 태그 `addition`(모듈·재능 추가 피해, 드론 추가 피해, 그리고
    이번에 단 叙拉古 6 진실 피해·卡西米尔 [ex] 진실 피해 — 두 템플릿 피해 노드가 `_attackType` ADDITION; 다른 규칙은 이 태그를 보는 곳이 일반 공격뿐이라
    결과가 같다)와 장비 발동 피해(이 포크 규칙: 발동은 장비 발동을 다시 부르지 않음). 지속 피해(BUFF)는 셈. 원소 손상은 피해 출력이 아님.
    무적·수면 대상에 낸 피해도 센다(2026-12-14, 아래 「무적·수면 대상에게 간 피해의 계산」). 禁疗가 막은 치료도 센다(2026-12-14, 공식 클라에서 확인):
    `Entity.ApplyModifier`가 출처 `OnOutputModifier`를 부른 뒤 대상 `_OnApplyingModifier` → `Entity.OnTakeHeal`이 `HEAL_FREE`(7)면 수정자를 취소한다 —
    우리 `damage.js heal`은 禁疗로 막을 때 훅 `voidHeal`을 낸다(孤立 대상은 빼고: 아군 선택기가 고르지 않아 치료가 없음). 템플릿의 `atk`는 이 시즌 0.
  - 코드 `items/effects/stacks.js` `chess_item_3_04_e`·`chess_item_4_03_e`(`isAddition`, `ACCEL_STEP`), `bonds/nation/siracusa.js`·`kazimierz.js`(태그 둘). 이펙트는 rules/fx.md, 소리는
    rules/audio.md 「버프·커스텀 트리거 소리」. 테스트 `test/content/items.test.js` 「炎国短刀」·「有限加速器」. golden: 두 장비를 든 전투(로스터 14·맹약 4·필드 12·
    매치 9·스탠드인 2).
- **맹약·장비·전략 템플릿 이펙트 — 관리자 결정 2026-10-11 「넣음」**: 템플릿 그래프의 `CreateEffect`·`CreateEffectAtScreenPos` 노드가 도는 순간 상태 이벤트
  `['tplfx', 대상 id | null, effectKey, 출처 id | null]` 한 번(목록·조건은 `docs/SIM.md` 이벤트 표, 코드 `content/support tplFx`). 표시만 — 상태·rng를 바꾸지 않는다.
  EN 템플릿(卫戍协议 201개)의 노드 이펙트 16개 중 우리 sim이 모델하는 것 전부: 拉特兰桥夹(채울 때만), 黄沙罗盘, 迅捷(줄마다), 阿戈尔 표식·5 부활, 埃芒加德·M3茧甲 부활,
  歌利亚头盔(앞 칸이 비었을 때), 蒸汽之心(维多利亚 운반자), 叙拉古 6 발동, 谢拉格 바람(화면 가운데). 뺀 것: `act1vautochess_acarm024`의 `trap_acgarm_buff_02`(이 시즌 장비 炎国短刀의
  것이지만 그 갈래가 돌지 않음 — 위 「炎国短刀·有限加速器」), `trap_acspell004`(다른 모드, 우리 데이터에 없음); 버프 자체 이펙트(`overrideEffectKey`: 은신 `common_invisible` 등)는 노드가 아니라 버프가 붙어 있는 동안의 것이라 이 이벤트가 아님. 테스트 `test/content/tplfx.test.js`.

## act2 맹약·장비 템플릿 대조 (2026-10-31, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
출처: EN 클라(2026-08) 버프 템플릿 그래프와 공식 클라에서 확인한 노드 본문(`FilterDamageModifer`·`ModifySpData`·`AutoChessFilterChess`·
`AutoChessAssignChessCntToBB`). 수치는 활동 표 블랙보드.
- **공격 종류 거르기**: 공식 클라에서 확인 — `FilterDamageModifer`의 공격 종류 검사는 비트 마스크 `(종류 & 필터) == 필터`(NORMAL 1·SPLASH 2·
  BUFF 4(지속 피해)·ADDITION 8), `_sharedFlag`는 `_filterSharedMask`가 켜졌을 때만 본다(이 시즌 템플릿은 모두 꺼짐). 그래서 NORMAL 필터 = 「일반 피해」
  (스킬 피해 포함, 溅射·지속·부가 피해 빼고, `_filterModifierCancelled`면 회피된 것도 뺌) — 시라쿠사(맹약 `siracusaShip`) 6 발동이 쓰던 판정을
  `damage.js isNormalDamage`로 옮겨 카시미어·패밀리 배지도 쓴다.
- **아케인(맹약 `arcaneShip`)**: `act2autochess_bond_eff_arcane` ON_OUTPUT_DAMAGE — 법술 피해면(공격 종류 상관없음) 대상에 그 멤버가 건 `[weak]`가
  있는지 보고(`CheckContainsBuff _checkBuffSource`) **없을 때만** 새로 건다 → 자기 것이 남아 있는 동안 다시 맞혀도 시간을 새로 하지 않는다(이전 추정:
  같은 값이면 3초로 새로). 2단계 값은 대상 HP 비율 **50 % 이하**(`FilterByTargetHpRatio LE`, 이전: 미만). 두 플레이어 필드의 「가장 센 것 하나」는 그대로.
  `bonds/addon/battle.js`.
- **시라쿠사 6 발동**: `[ex][buff]`의 `DicePRD` — C는 클라 표 `prdBaseProbs`(3 % → 0.00139, 이전: 같은 값을 계산으로 구함), 횟수는 전투 전역 블랙보드
  하나 → **두 플레이어 필드면 둘이 함께 셈**(불굴과 같음, 이전: 플레이어마다). `[ex]`를 붙이는 곳(2026-10-31 확인): 템플릿이 아니라 전역 버프 프리팹
  `battle/prefabs/[uc]globalbuffs`의 `act2autochess_bond_eff_siracusa` — `_buffs`에 본 버프(0.5초 틱)와 `[ex]`(0.3초 틱)를 함께 두고, 대상은 아군 오퍼레이터
  (직업 마스크 639, 소환물 없음) → 지금 구현(멤버마다 본 버프와 함께, `[ex]` ON_BUFF_START가 6명 판정)과 같음, 코드 변경 없음. `bonds/nation/siracusa.js installSiracusa`. **추가 피해와 공포는 그 타격보다 먼저 닿는다**(2026-12-26, ON_OUTPUT_DAMAGE — `bonds/shared.js onUnitOutput`; 전: HP가 깎인 뒤, 쓰러뜨리는 타격이면 안 나감): 보호막을 먼저 깎고, 쓰러뜨리는 타격에서도 굴린다. 추가 피해가 취소되면 공포·이펙트·소리(`bondProc`)가 모두 없다. 재발 방지: `test/content/bonds_core.test.js` 「…: the added true damage lands before the hit that carries it …」.
- **카시미어(맹약 `kazimierzShip`) 6**: `[ex]` ON_OWNER_BLOCKEE_CHANGED가 저지를 시작할 때 `[ex][damage]`를 만들고 저지가 없어지면 끝낸다. 틱 간격은 블랙보드
  `interval`(= `damage_interval` 2), `waitFirstTriggerInterval` 꺼짐 → **저지 시작 순간 한 번, 그 뒤 저지하는 동안 2초마다**, 멤버마다 따로(이전: 전투 시계
  2초마다 그때 저지 중인 멤버). 저지하지 않을 때의 30 % 진실 피해는 **모든 일반 피해**(스킬 피해 포함; 이전: 일반 공격만)에 붙고 그 타격보다 먼저 닿는다(2026-12-26, 시라쿠사 6과 같음). 저지 맥동(`[ex][damage]` `AOEDamage`)은 `_attackType` NORMAL이라 溅射가 아니라 일반 피해다(2026-12-26): 두 맹약에 다 드는 오퍼레이터면 시라쿠사 6이 굴리고 패밀리 배지도 듣는다. 맥동이 저지한 적을 쓰러뜨려 저지가 풀리면(`Character.isInCombat` = 저지한 적 수 > 0) 같은 맥동의 남은 대상에는 30 %도 붙는다. 배치 수 `kazimierz_born`은
  전역 버프가 시작될 때마다(멤버 거르기 앞) `AddGlobalBlackboard`가 전역 블랙보드 `CHARACTER` 채널에 1을 더한다 — 공식 클라에서 확인: 전역 블랙보드
  (`BattleGlobalBlackboard`)는 채널마다 블랙보드 하나이고 노드는 키에 플레이어를 붙이지 않음 → **필드 하나에 한 수**, 두 플레이어 필드에서 둘 다 카시미어면
  서로의 배치를 함께 센다(2026-10-31, 이전: 플레이어마다). 이 전역 버프의 대상(전역 버프 프리팹 `act2autochess_bond_eff_kazimierz`, 1초 틱)은 아군 오퍼레이터,
  직업 마스크 639 → **소환물 배치는 안 셈**(지금과 같음). 대상 검사 `GlobalBuff._VerifyTarget` → `TargetOptions.VerifyTargetWithPlayerSide`는 출처 플레이어
  마스크로 거르고 그 마스크는 `GlobalBuff.OnInit`이 전역 버프 데이터의 `playerSideMask`로 채운다. 그 값은 맹약 플레이어 쪽이다 — 공식 클라에서 확인
  (2026-10-31): `AutoChessBattleDataModel._AppendBattlePlayerRunes`가 전투 플레이어마다 활성 맹약의 룬을 `_AddPackedRuneData(룬, 그 플레이어 쪽, 플레이어)`로
  넣고(쪽 = 왼쪽·오른쪽 맵 절반), `_AddPackedRuneData`가 룬마다 선택자 `playerSideMask` = 그 쪽 마스크로 쓰며, `LGlobalBuffNew.OnPreprocessFinished`가 그
  선택자 마스크를 전역 버프 데이터로 옮긴다 → **맹약 전역 버프는 그 플레이어 쪽 말에만**, 상대 플레이어의 배치는 상대도 카시미어일 때만 같은 수에 들어온다(지금과
  같음, 코드 변경 없음). `bonds/nation/kazimierz.js installKazimierz`, 테스트 `bonds_core.test.js` 「卡西米尔: the deploy count is one for the field」.
- **궁극기(맹약 `suntShip`) 5**: `ModifySpData`(`_onlyUpdateSpCost`, `_updateSpCostViaMaxRatioKey sp_ratio`) = **올림**(float32 곱 `ceil`)을 캐릭터 스킬
  데이터에 씀(이전: 내림). 25 × 0.7 → 18. 2단계 공격력·「정예 수」 셈(`AutoChessAssignChessCntToBB _assignGoldenChess`: 같은 플레이어의 전장 말 중 정예)은 같음.
  소환물: `AutoChessFilterChess`는 그 캐릭터의 카드가 전장 말(`GetInstIdByCardUid` ≥ 0)이고 정예일 때만 통과하는데, 공식 클라에서 확인 —
  `GetInstIdByCardUid`는 `AutoChessDataIndexer.runtimeCard2ChessDict`를 찾고, `ConstructRunTimeIndexer`는 이 표에 **오퍼레이터 카드만** 넣는다(소환물
  카드는 `runtimeToken2CardDict`에 따로) → **정예의 소환물은 SP 소모 감소를 받지 않음**(2026-10-31, 이전: 받음 — upstream 때부터의 추정).
  `bonds/addon/battle.js`, 테스트 `bonds_addon.test.js` 「绝技」.
- **독행(맹약 `soloShip`)**: 그래프(ON_BUFF_START 공격력·HP MULTIPLIER, ON_BUFF_LATE_ENABLE `ModifySp _forceFlag` +sp)가 지금과 같음 — 코드 변경 없음.
- **위장복(장비 `chess_item_4_04_e`)**: `act2autochess_equip_acarm055_global_buff` ON_TAKE_DAMAGE → 은신 → 자기 끝. 전역 버프는 배치마다 새로 붙으므로
  **배치마다 첫 피해에 한 번**(이전: 전투당 한 번).
- **잠자는 후예(장비 `chess_item_4_06_e`)**: `act1vautochess_acarm025_buff` ON_OUTPUT_DAMAGE → `HealViaMaxHpRatio _skipModifierEvent` — **주는 피해 한 번마다**
  (스킬·광역 각 대상·지속 피해·회피된 것도; 이전: 공격한 대상마다), 회복은 치료 이벤트를 내지 않는다(`heal` `noEvent`: 제한 가속기가 세지 않음). 원소 손상과
  장비 발동 피해는 이 포크 규칙대로 뺌.
- **카시미어 스포츠 깃발(장비 `chess_item_4_07_e`)**: 본 버프의 첫 틱(배치 15초 뒤)이 `[ending]`으로 넘기고, `[ending]`은 0.5초마다(`waitFirstTriggerInterval`)
  −0.04 하다 1 아래면 끝 → **첫 감소는 창이 끝나고 0.5초 뒤**(이전: 창이 끝나자마자).
- **해구 실험체(장비 `chess_item_6_04_e`)**: 반격 조건 맹약 거르기에 `_considerManiShip`이 없음 → **자기 맹약이 에기르일 때만**(조화 멤버 제외, 이전: 조화 포함).
  `[lock]`이 피해 노드보다 먼저라 출처 없는 피해도 0.5초를 씀. 받은 지속 피해도 반격(거르기 없음 — 이전과 같음), 流失은 뺌.
- **쉐라간드의 눈물(장비 `chess_item_6_06_e`)**: 능력 `act2autochess_equip_acarm102_ability`가 사거리 안 적마다 붙고, 寒冷·冻结이면 `[buff]`가 틱(`interval` 1,
  `waitFirstTriggerInterval` 꺼짐) → **그 적이 얼어붙은 순간 한 번, 그 뒤 1초마다, 적마다 따로**; 풀리거나 사거리를 벗어나면 멈춤. 피해는 무출처(`_noSource`,
  처치·통계는 운반자). 이전: 전투 시계 1초마다, 출처 있음.
- **페가수스의 투구(장비 `chess_item_5_09_e`)**: 짝(페가수스의 랜스)이 있으면 `[ex]` 속성 `HP_RECOVERY_PER_SEC_BY_MAX_HP_RATIO` → **자기 생명 회복 속성**
  (`hpRegenRatio`, 연속, 치료 이벤트 없음; 배치 때·빌려줄 때 판정). 이전: 1초마다 치료 한 번.
- **페가수스의 랜스(장비 `chess_item_6_01_e`)**: 거르기가 공격 종류(ADDITION → IfNot)뿐이고 `_filterModifierCancelled`가 없음 → 회피된 피해에도 붙음(아래 절의
  [추정·엔진] 해소). 코드 변경 없음.
- **기사 계율(장비 `chess_item_6_10_e`) + 깃발**: `[ex]` UNDEADABLE, ON_BEFORE_TRY_SET_HP_ZERO 뒤 ON_BUFF_FINISH(스킬 끝)에 `InstantKill _noSource _skipReborn`
  → **스킬이 끝날 때 쓰러짐**(`battle.kill`, 죽인 쪽 없음 — 쓰러짐 효과·불굴·에기르가 봄; 이전 추정: `dying` 철수).
- **패밀리 배지(장비 `chess_item_6_11_e`)**: 은신에 들어가면 `[buff]`가 1초마다(`waitFirstTriggerInterval`) +0.02 → **은신 한 번의 온전한 1초마다**(이전: 0.25초마다
  매끄럽게), 은신이 풀리면 `[end]`(+짝이면 `[ex]`)가 **첫 일반 피해**에 끝남(이전: 아무 피해). 
  2026-12-18(공식 클라에서 확인 — 템플릿 노드 차례와 `Nodes.AdvancedApplyDamage.Execute`·`Buff.OnLateTick`·`BuffContainer.Tick`): ① `[ex]`는 제 참 피해가
  취소되면(무적·수면 대상, 다 받는 보호막) `AdvancedApplyDamage`가 거짓이라 `[ex][finish]`를 안 만들어 **남고**, 다음 일반 피해에 그때의 공격력으로 다시 친다 —
  새 은신 중에도(`[buff]` 시작은 `[end]`만 끝내고 그 값을 이어받음). 일반 피해가 대상을 쓰러뜨린 타격이면 ON_OUTPUT_DAMAGE가 그 타격보다 먼저라 `[ex]`는
  산 대상을 먼저 치고 쓴다. 추가 피해는 늘 그 타격보다 먼저 HP·보호막에 닿는다(2026-12-26, `hit`의 `calc`; 전: HP가 깎인 뒤, 쓰러뜨리는 타격이면 안 나감). ② `[end]`·`[ex]`를 끝내는 `[finish]`는 ON_BUFF_LATE_ENABLE = 주인의 다음 버프 틱이라, 같은 틱의 다른 일반 피해도
  공격력을 받고 `[ex]`도 다시 친다(우리: 그 틱이 끝난 뒤 처음 도는 확인에서 지움). ③ `[ex]`는 은신이 풀릴 때 짝을 들었으면 보너스가 0이어도(1초 못 된 은신)
  붙는다. ④ `[ex]`의 공격력: `_cachedAtkKey`는 `_forceUseProjectileCachedAtk`·`_getCachedAtkFromBlackboard`가 둘 다 켜졌을 때만 읽고(둘 다 꺼짐) 그 밖에는
  `CalculateDamageBySource` = 주인의 그때 공격력 × `atk_scale` → 우리 `u.s.atk × atk_scale`과 같음(추정 풀림). 이전: 첫 타격에 둘을 한꺼번에 쓰고, 보너스가
  0이면 `[ex]`가 없었음. 재발 방지: `test/content/family-crest-timing.test.js` 「[ex] stays armed when its true damage is cancelled」.
  이 피해는 출처가 있어(`_noSource` 거짓) 주인의 ON_CALCULATE_DAMAGE도 돈다: 프로방스의 '늑대의 눈'과 재능 1이 걸린다(「공격 배율과 피해 배율」).
- **특질 `act1autochess_gar_event_consume_ammo`** (2026-10-31): 본 능력은 버프 템플릿이 아니라 동적 능력 프리팹(`battle/prefabs/[uc]dynamicabilities`,
  룬 `char_dynamic_ability_new`, 클래스 `ListenAmmoConsumeAbility`). 공식 클라에서 확인: `ON_AMMO_CONSUME`은 탄약 계수기(`AbilityEventCounter.DealCountEvent`
  → `OnEventCountConsumed`)가 **세는 이벤트 한 번마다**(공격·조준 한 번, 그때 쓴 발 수 `consumeCnt`는 이 특질이 안 씀) 나고, 검사기는 오퍼레이터만(직업 마스크에
  소환물·장치 없음). 소비자에게 `[consume]`(바로 끝남)를 붙이고, `[consume]`는 사거리 안이면 보유자에게 그 소비자 출처의 0.1초 `[cnt]`를 주되 이미 있으면
  안 주며, `[cnt]`가 1을 더함 → **한 소비자는 0.1초에 한 번까지 셈**(엑시아 더 뉴 커버넌트 S3의 한 공격 5발 = 1). 문턱은 `[self]`가 **0.3초마다**
  (`waitFirstTriggerInterval`, 배치부터) 보고 한 틱에 하나만 넘김(`target_count += consume_count`). 이전: 발마다 세고 넘는 순간 바로. 센 수
  (`consumed_cnt`)는 본 버프의, 문턱(`target_count`)은 `[status]`의 블랙보드에 있다. 공식 클라에서 확인(2026-10-31): 철수(`Entity.OnFinish`)는
  `BuffContainer.Clear`로 **지속 버프(`isDurableBuff`)까지** 모두 지우고 능력도 지운다 — 지속 버프를 남기는 것은 `ClearWithWhiteList`뿐이고 그 호출처는 가짜
  죽음(`Unit.DoFakeDeath`, 부활)·`ClearAllBuffs` 노드·`RallyPoint.SwitchCategory` → **재배치마다 0부터 다시 셈**(이전: 이어 셈). 【移动】도 0부터(새 캐릭터, 위
  「【移动】과 전역 버프」; 2026-11-25 전에는 이어 셈). `garrisons/effects/events.js`, 테스트 `garrisons_battle.test.js` 「consume_ammo」 셋.
- **시라쿠사 정장(장비 `chess_item_3_01_e`)** `act2autochess_equip_acarm121_ability`는 템플릿이 아니라 동적 능력 프리팹(2026-10-31 대조): 오라 능력, 범위 `0-2`(방향으로 돌린 좌우 두 칸 + 자기 칸), `_selfOption` EXCLUDE(자신 제외), 검사기는 오퍼레이터만(소환물 제외)·은신도 받음, 버프는 범위 안에 있는 동안 공격 속도 +`attack_speed` → 지금 구현(`items/effects/bond.js`, 좌우 두 칸의 오퍼레이터)과 같음 — 코드 변경 없음. [추정·엔진: 오라를 다시 보는 간격 — 우리는 0.5초마다 0.6초 버프]
- 테스트: `test/content/bonds_core.test.js` 「叙拉古 6: the PRD count is one for the battle」·「卡西米尔 6」, `bonds_addon.test.js` 「奥术 with two players」·「绝技」,
  `items.test.js` 「伪装服」·「休眠子裔」·「卡西米尔竞技旗」·「天马之盔 + 天马之枪」·「海沟实验体」·「耶拉冈德之泪」·「骑士戒律」·「家族徽章」, `garrisons_battle.test.js`
  「consume_ammo」.

## 특질과 보유 등급의 배율은 기본 능력치를 고쳐 쓴다 (2026-12-26, 공식 클라에서 확인, maintainer decision 2026-12-25)

- 규칙: 특질 「공격력과 HP +20%」류(`char_attribute_mul`, 효과 `GAIN_BUFF`)와 보유한 오퍼레이터의 육성 등급 배율(`aceffect_char_1`~`4`)은 **전투 전에 그 말의 기본 공격력·방어력·최대 HP를 고쳐 쓴다**. 전투의 식은 (고쳐 쓴 기본값 + 고정값) × (1 + %의 합) + 최종 가산이라, 전투 중에 고정값으로 더해지는 몫(`atkFlat`·`hpFlat`, 최종 가산 `atkFinal`: 에기르(맹약)가 삼킨 공격력, 격려 따위)에는 곱해지지 않는다. 전에는 둘 다 최종 승산 칸에 두어 그 몫에도 곱했다.
- 근거: 두 배율은 같은 룬 클래스 `CAttributesMul`이다(`RuneManager`의 `char_attribute_mul`). `RuneManager.PreprocessCharacter`가 카드를 만들 때 `AttributesData`의 값에 곱해 도로 쓰고(`Rune.ApplyChangesToAttributesMul`), 전투의 `Attributes`는 그것을 원래 값으로 받는다. 룬은 카드의 `card_uid`가 같은 말에만 걸려 소환물은 받지 않는다.
- 반올림: 최대 HP·공격력·방어력은 정수 칸이라 **배율 하나를 곱할 때마다** 정수로 반올림한다(0.5는 짝수로, 곱은 단정밀도). 보유 등급이 먼저, 특질이 다음이다. 식은 `shared/potential.js`의 `runeMul` 하나이고, 카드 화면의 수치(`cultivatedStats`)도 이것을 읽는다. 임계 유물의 배율은 이 모드에 없는 섞임이라 반올림 없이 그 뒤에 곱한다(「임계의 유물」).
- 기본 능력치를 읽는 내용은 고쳐 쓴 값 `s.baseAtk`·`s.baseDef`·`s.baseMaxHp`를 읽는다: 에기르(맹약)가 삼키는 공격력에는 먹힌 말의 특질과 보유 등급이 들어 있고(`AssignAttributeRawDataIntoBlackboard`), 최종 가산이라 먹은 말의 배율은 거기에 곱해지지 않는다. 뮤엘시스의 유동체는 고쳐 쓴 값을 복사한다(카드 스냅숏, `ModifyAttributeRawDataByEntity`). 복사가 유동체의 원래 값을 덮어쓰므로, 유동체 자신에게 걸린 기본값 배율(임계의 최대 HP·방어력 유물)은 복사한 뒤로 곱하지 않는다(`Unit.baseCopied`; 안 그러면 원본의 몫과 두 번 곱해진다). 필드를 떠난 골든글로우와 리의 폭발도 `s.baseAtk`를 그대로 쓴다.
- 재발 방지: `test/match/base-attribute-runes.test.js`.

## 일반 공격 타이밍 (2026-10-10, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
오퍼레이터·적의 일반 공격을 EN 공식 클라(관리자 노트)대로 맞췄다. 코드 `server/sim/ai.js` `attackTiming`·`updateAlly`·`enemyAttack`,
데이터 `tools/local-extract/attack_timing.py` → `tools/assets/local-attack-timing.json` → `tools/build-data.mjs` `opAttackAnim`·`enemyAttackAnim` →
`data/chess.json`·`data/backups.json`(오퍼레이터) / `data/enemies.json`(적) `attackAnim`. 아래 메서드는 모두 켜진 Lua 핫픽스 목록(en_US·zh_CN `DefinedFix.lua`)에 없다.
- **어느 자식·어느 모드의 클립인가** (2026-11-05, 공식 클라 프리팹에서 확인 — 시뮬·화면 클립 비교를 상점 기물·예비까지 넓혀 찾음): 공격 묶음은 자식마다 클립이 다른데 추출은 하나만 읽었다. 세 경우를 고침.
  베토치키 S2: `FirstAttack`(`branch_s_2[first]`가 있을 때만) `Skill_2_Begin` 1초/0.6 → 나머지 공격의 `AbilityName` `Skill_2_Loop` 1.533초/0.8, `_selectTargetTiming` 1. 첫 공격은 피해가 없고(공격 배율 없는 능력), 그 타격 순간 `TriggerAbility`가 스킬의 `SpAttack`(스킬 범위 지상 적에게 전율)을 낸다(2026-11-07, 공식 클라에서 확인, 전에는 스킬 시작에 전율 + 첫 공격도 피해). 범위에 적이 없으면 첫 공격도 전율도 없다. 화면은 그 휘두름을 신호 `FirstAttack`으로 받아 `Skill_2_Begin` 전체를 튼다(`render.md` 「Spine 클립 커버리지」, 이펙트는 `fx.md` 「공격 묶음의 조건 자식 이펙트」).
  요새(애쉬락·혼): `pick`이 근접 자식을 골라 원거리 공격도 근접 클립으로 쟀다 → `attackAnim.base.ranged`(`Body/Attack/RangedAttack`, 클립 길이나 타격이 다를 때만). 저지 중이 아니면 애쉬락 `Attack01` 1.167초/0.533, 혼 `Attack_B` 1.2초/0.3; 저지 중이면 `Attack02` 1.467초/0.7, `Attack_A` 1.067초/0.3. 공격 쿨다운·모드 판정은 그대로 한 기록이다(`attackTiming` 네 번째 인자).
  울피아누스 S3: 닻 뒤 다시 태어나는 모드 `S3_Respawn_A`의 `Skill_3_Loop` 2.5초/0.633(`S3` 모드 `Attack`은 타격 0.533, 그 모드에서는 공격하지 않음) — `attackModeIndex`가 `SKILL_SUB_MODES` `anchor`도 본다. 시험: `test/sim/attack-clip-view.test.js`. [화면 미확인: 공식과 나란히]
- **클립 배율**: 공식 클라 `AbstractAnimatedAbility.UpdatePlaybackSpeed` — 배율 = 공격 간격 ÷ 클립 길이를 [0.1(상수 `MIN_ANIM_SCALE`),
  `_maxAnimScale`]로 자름(−1 = 상한 없음), 휘두름 길이 = 배율 × 클립, 재생 속도 = 1/배율. 상한 1(오퍼 공격 능력의 다수, 적 대부분)이면 느린 공격자는 클립을
  제 속도로 휘두르고 남은 간격은 대기. 값은 공격 능력 프리팹(`<id>/Modes/<mode>/Body/Attack` 등)의 `_maxAnimScale`·`_preDelay`·`_waitForAttackEvent`·
  `_selectTargetTiming`. 오퍼레이터는 모드마다: Default 모드 = `attackAnim.base`, 스킬이 바꾸는 모드(`shared/skill-modes.js skillModeIndex`) =
  `attackAnim.skills[i]`(스킬이 켜져 있을 때). 클립 길이·OnAttack 프레임은 `data/assets.json` Front 골격. 적은 막혔을 때 쓰는 Combat(근접) / Attack(원거리) 능력.
  이전: 적은 상한 1과 같았고(간격이 클립보다 짧을 때만 빨리), 오퍼레이터는 sim에 휘두름이 없었다.
- **타격 시점**: 휘두름 시작 뒤 OnAttack 프레임 × 배율. 클립에 OnAttack이 없으면 휘두름이 끝날 때(`EasyToStartAbility.<WaitForNextEvent>`: 이벤트 또는
  휘두름 전체 `m_cachedDuration`까지 기다림 — 이전에는 클립 절반). `_waitForAttackEvent` 0이면 `_preDelay` × 배율(휘두름 길이 이하; `UpdatePlaybackSpeed`의
  `m_preDelay`) — 오퍼 15개 능력(어스스피릿 0.5 등). 기록이 없으면(장치, 매니페스트에 없는 모델) 휘두름 시작에 바로 타격(이전 규칙).
  소환물도 같은 규칙이다(2026-11-05, 공식 클라 프리팹에서 확인): `pkgrps/btl_pfb_tokens_*.ab`의 `Modes/Default` 공격 능력을 `attack_timing.py`가 뽑아(`tokens` 표) `build-data.mjs tokenAttackAnim`이
  `data/tokens.json`·`backups.json` `tokens`의 `attackAnim`에 넣는다. 전에는 '염의 가호'(적 기록을 쓰는 2026-10-23 제보 건)만 있어, 나머지는 휘두름 시작에 타격했고 렌더는 그 틈에 맞춰 클립을 빨리 돌렸다.
  소환물 35개 중 공격 능력이 있는 것 21개, 없는 것 14개(기록 없음, 키트가 공격하지 않음). 예: '작은 즈자이'(`Attack` 1초/0.433, 상한 없음, 간격 1.9초면 타격 0.823초), 황금의 맹세(`Attack` 1.267초/0.5, 상한 1).
  클립을 틀지 않는 능력(`noClip`: 저주인형 등 `_animKey`가 비었거나 골격에 없는 것)은 `UpdatePlaybackSpeed`가 `m_attackTime`을 쿨다운 그대로 두므로 휘두름 길이가 공격 간격이고, `_waitForAttackEvent` 1이면 오지 않는 이벤트를 `GetDuration` = `m_attackTime`까지 기다려 **간격 끝에 타격**한다(0이면 `_preDelay`, 배율 없음).
  오퍼레이터의 클립 없는 공격도 같다(2026-12-13, 공식 클라에서 확인, `attackAnim…noClip`): 공격 능력이 `_animKey ""`이면 그동안 트랙에는 다른 클립이 돈다 — Default 모드면 그 모드의 `Idle`
  (민트·비즈왁스·카넬리안·프라마닉스 더 프레리타 `char_1046_sbell2`의 Default: 그 사이 서 있음 — 화면도 2026-12-13부터, `render.md` 「스킬 중 공격 클립」), 스킬 모드면 스킬의 자세 클립(스킬 채널의 루프나 모드의 Idle 짝). 휘두름은 공격 간격만큼, 아무것도 늘이지 않으며,
  `_waitForAttackEvent` 0이면 휘두름 시작 뒤 `_preDelay` 초에(시 S2·인디고 S1·S2·프라마닉스 S1·S2·오올헤약 S2·로고스 S2·만트라 S2 등), 1이면 **트랙에 도는 클립의 다음 OnAttack**에 친다:
  `SpineAnimator._OnEvent`는 어느 클립의 OnAttack이든 유닛의 ON_ATTACK_EVENT로 보내고, `EasyToStartAbility.WaitForNextEvent`는 시전 때 그 사건을 한 번(`EventPool.Once`) 듣고 출처 클립을 가리지 않는다.
  그래서 안젤리나(`char_291_aglina`) S2·S3는 스킬 채널의 `Skill1_Begin`(0.5초) 뒤 도는 `Skill1_Loop`·`Skill2_Loop`(0.467초, OnAttack 0.233)의 다음 사건에 — 모드가 시작된 뒤 0.733, 1.2, 1.667…초(`attackAnim…loopAt`, `ai.js attackTiming` `since` ← `atkModeAt`),
  트랙 클립에 OnAttack이 없으면(Default의 `Idle`, 에이야퍄들라 S3·노시스 S3·버블 S2 등) 간격 끝에. 타락사쿰(`char_4222_taraxa`) S1 `S1_FlyLoop`도 같은 셈(`Skill_1_Loop` 0.533초, OnAttack 0프레임, `Skill_1_Begin` 1초 뒤 루프)
  [추정·미조사: 그 루프는 모드의 Idle 짝이라 IDLE에 들어갈 때 틀리는데, 모드 전환 뒤 공격 상태로 바로 가면 트랙에 무엇이 남는지 안 읽음 — 이륙 클립이 끝난 때부터 돈다고 봄].
  전에는 트랙 클립을 공격 클립인 듯 간격에 맞춰 늘리거나 줄여 쟀다(그레인버즈 S2 4초 클립이면 0.2초가 0.2 × 간격 ÷ 4, 안젤리나 S2는 간격의 절반에)·Default 쪽은 렌더가 빌린 스킬 클립(`Skill_2_Attack` 등)으로 쟀다.
  시험: `test/sim/attack-timing.test.js` 「plays no clip」·「安洁莉娜 S2」.
  유동체는 제 모드의 공격을 쓴다(2026-12-12, 아래 「한 모드의 공격·저지 능력」 소환물; 모든 모드의 클립이 0.8초, 타격 0.3으로 같아 시간은 같음). 전에는 `Default`가 0.833초로 0.033초 길었는데, 모드 차이가 아니라 웹 소재의 스킨 모델(`ambienceSynesthesia_6`) 값이었다.
  **소환물 시간은 공식 기본 모델에서만 잰다** (관리자 결정 2026-11-16 「기본 모델 추출」): 웹 소재에 스킨 변형만 있는 소환물(`data/assets.json tokens[id].spineVariant`)은 `tokenAttackAnim`이 그 스킨 골격으로 공격·출생 시간을 쟀다. 이제 공식 클라의 기본 모델(`spineLocal`, `extract.py TOKEN_SPINES`)만 읽고, 웹 모델은 스킨 변형이 아닐 때만 읽는다. 스킨 변형만 있고 기본 모델이 없으면 생성기가 멈춘다. 그때는 그 소환물을 `TOKEN_SPINES`에 넣어 뽑는다. 숫자가 바뀐 것은 유동체 `Attack` 0.833 → 0.8초뿐이다(나머지 11개는 재는 키가 같음, 공식 클라 기본·스킨 골격 대조). 오퍼레이터 스킨은 시뮬레이션을 바꾸지 않는다. 재발 방지: 원인 제거 — `tokenAttackAnim`이 기본 모델을 읽고 스킨 변형에서 멈춤, `test/sim/token-attack-timing.test.js`. `Range_S2`만 `_selectTargetTiming` 1이라 뮤엘시스 S2 중 원거리 복제는 타격 순간 대상을 고른다(그 모드의 기록 `sel`).
  뮤엘시스 S3 시작, 원거리 복제 유동체(2026-11-07, 공식 클라에서 확인, `mlyss_s_3[token_range_trigger]`·유동체 스킬 `sktok_mlyss_wtrman_3`): 분열 복제가 아닌 원거리 유동체마다 `SpawnTokenS3`을 `x-5` 다섯 칸(자기 칸과 상하좌우, `_maxNum` 5)에 쓴다. 빈 칸에는 분열 복제가 나고, 유동체나 복제가 이미 있는 칸은 체력을 채우고 복제의 시간을 처음부터 다시 잰다(`_buffsToExistToken` `mlyss_wtrman_[summon_refresh]`). `EmitProjectileS3` 4발은 `_atkScale`이 없어 피해가 없다. 쓰러진 유동체는 건드리지 않는다. 전에는 살아 있는 모두를 회복하고 쓰러진 유동체를 바로 되살렸다. 시험 `kits_alt_t6.test.js` 「缪尔赛思 S3, ranged」.
  타자기(`token_10026_bgsnow_subbow`, 공식 한국어 이름 없음) S2 복사는 `CastSkill` `_switchToState` 1이라 시전이 휘두름의 남은 시간을 끊는다(키트). 확인: `test/sim/token-attack-timing.test.js`, `test/content/playtest4_summons.test.js` 「OnAttack frame」.
- **대상 찾기 주기** (2026-12-25, 공식 클라에서 확인 — `Character._SearchAttackTarget`, `Character.States.IdleState.OnTick`, `AttackState.OnTick`·`_NextAttackOrExit`, `CombatState`, `SelectorTrigger.Search`,
  `GroupTrigger.Search`, `Enemy.States.MoveState.OnTick`, `Enemy.AttackWrapper.SearchTarget`, `AutoChessBattleTrigger._TrySearchTarget`): 일반 공격의 대상은 모드의 공격 트리거가 3틱(0.1초)마다 한 번만 찾고,
  못 찾아도 주기를 쓴다(아래 「스킬 프리팹의 대상 트리거」 찾기 주기와 같은 클래스). 대기 상태도 공격 상태도 **공격이 준비됐을 때만**(붙어 있고 쿨다운이 끝났고 시전 중이 아님 — `_SearchAttackTarget`이 먼저 `isReady`를 봄) 찾는다. 그래서
  - 적이 없어 쉬던 오퍼레이터·소환물은 대상이 들어온 뒤 최대 2틱 늦게 첫 공격을 시작한다. 공격을 이어 갈 때는 쿨다운 동안 찾지 않으므로 주기가 늘 지나 있어 늦지 않는다.
  - 저지 능력(`_combat`)이 따로 있는 모드는 막은 적을 찾지 않고 바로 친다(`_FetchCombatTarget`). 없는 모드는 막은 적도 공격 트리거로 찾는다.
  - 적도 같다: 막히지 않은 적은 이동 상태에서 공격이 준비된 틱마다 같은 주기로 찾고, 막힌 적은 막은 유닛이 대상이라 찾지 않는다.
  - 자동 조작의 SEARCH·TAKE_DAMAGE(`_TrySearchTarget`)는 스킬이 준비됐을 때 **같은 트리거**로 찾는다: 공격 고리가 2틱 안에 찾았으면 그 패스는 거짓이고, 패스가 찾으면 공격 고리의 찾기가 그만큼 밀린다. 공격하지 않는 유닛(`NeverTrigger`)은 표시 범위를 주기 없이 찾는다.
  - 배치·등장·모드 전환은 트리거를 새로 붙여 바로 찾을 수 있다(`SelectorTrigger.Reset`).
  주기를 제 값으로 둔 공격 트리거는 없다(풀의 오퍼레이터·소환물·적 프리팹 전부 `_overrideSearchTargetTick` −1). 묶음 트리거(`GroupTrigger`)의 자식은 저마다 주기를 세지만, 못 찾는 동안 함께 찾으므로 하나로 센다. 구현: `server/sim/ai.js attackSearch`(유닛의 `atkSearchAt`) ← `updateAlly`·`enemyAttack`·`skills.js _searchTarget`.
  키트가 `CastSkill`의 시전을 공격으로 그리는 경우(타자기 S2 복사)는 스킬 능력이 제 대상을 고르므로 주기를 안 탄다. 적 스킬의 트리거도 이 주기를 센다(아래 「적 스킬 = 일반 공격 차례」 트리거). 전에는 매 틱 찾았다. 확인: `test/sim/attack-timing.test.js` 「searches every 3 ticks」. 재발 방지: 같은 시험.
- **쿨다운은 휘두름 시작에서 다시 건다**: `AbilityStandard.CastToTarget` → `m_cooldownTimer.Reset(true)`. 다음 휘두름은 쿨다운이 끝나고 지난 휘두름(후딜
  포함, `castLeft`)도 끝났을 때(`Character.States.AttackState.OnTick`: 공격 능력이 `isReady`일 때만). HALF_FRAME(`_CheckNeedResetCooldown`, 프리팹
  전부 1): 휘두름 길이 = 간격이면 끝에서 남은 쿨다운 반 프레임을 0으로 — 우리 틱 카운트다운은 두 값이 같은 틱에 시작해 같은 틱에 0이 되므로(1e-9 허용,
  `attackCountdown`) 다음 휘두름이 그 틱에 이어진다(따로 코드 없음). 이전: 적은 쿨다운이 타격 프레임까지 셌다.
- **공속이 바뀌면 남은 쿨다운은 진행 비율을 유지한다** (2026-11-04, 공식 클라에서 확인): 공격 시간이 바뀌면 `AbstractAnimatedAbility.OnAttackTimeChanged`가
  (`_timeMode` 0 능력) `PeriodicTimer.ResetButKeepProgress(새 쿨다운)` — 진행 = 1 − 남은 ÷ 옛 주기(0이면 1)를 [0, 1]로 자르고, 남은 = (1 − 진행) × 새 주기
  = 남은 × 새 ÷ 옛. 엔진 공통 `units.js _recalc`(간격이 바뀌는 재계산에서 `atkCd` × 새 ÷ 옛; `updateAlly`는 카운트다운 전에 재계산), 오퍼레이터·적 모두.
  이전: 남은 초 그대로(假想敌：铳 키트만 따로 곱했다 — 이제 엔진이 함). 예: 2 s 간격의 0.5 s째에 공속 +100 → 남은 1.5 s가 0.75 s.
- **모드가 바뀌면 그 모드의 공격 능력이 따로, 준비된 채 붙는다** (2026-11-04, 관리자 결정 「넣기로」, 공식 클라에서 확인): `Unit.SwitchMode`가 옛 모드의
  능력(`UnitMode._InitAbilities`: `_generalAbilities` + `_combat` + `_attack`)을 `Ability.Detach`하고 새 모드의 것을 `Attach` → `Ability.DoAttach` →
  `Ability.Reset` = `PeriodicTimer.Reset(쿨다운, false)`(남은 0), 이어 `AbstractAnimatedAbility.DoAttach`의 `ResetButKeepPastTime`도 0. 공격 상태는 지금 모드의
  공격만 본다(`AttackState.OnTick` → `Character.get_attack` → `Ability.get_isReady`: 붙어 있고, 쿨다운 끝, 시전 중 아님) → 옛 모드의 쿨다운도, 옛 휘두름의
  후딜도 기다리지 않는다. **돌던 옛 휘두름은 타격 없이 사라진다**(2026-12-12, 공식 클라에서 확인 — 2026-11-04·11-07의 「`_interruptAbilityOnDetach`가 0이면 떼어진 능력이
  끝까지 친다」는 정리 단계를 못 봐 틀렸고 거둠): `Ability.DoDetach`는 그 값과 상관없이 `CleanupForNextCast`를 불러 그 능력의 전투 코루틴을 모두 멈추고(`BattleController.StopAllBattleCoroutines`),
  시전 중 표시와 고른 대상을 지운다. 전환이 상태 기계를 다시 시작하는지(`_restartFSM`)와도 상관없다 — 오퍼레이터의 `AttackState.OnExit`·`CombatState.OnExit`는 `Character.get_attack`,
  곧 이미 바뀐 새 모드의 공격을 끊을 뿐이다. `_interruptAbilityOnDetach` 1은 정리 앞에 `InterruptIfNot`을 부르는 차이만 낸다: 끝 콜백이 불려 ON_AFTER_ATTACK이 나고(기습의 무공격 시간이 거기서
  다시 시작), 기다리던 투사체도 거둔다(`RangedAttack.OnCastEnd`). 0이면 콜백 없이 지워지고, 이미 떠난 투사체는 날아가 친다. 시뮬: `ai.js updateAlly`(`tickAlly`)가 틱마다 지금 공격
  기록(`attackClipOf` = 스킬 모드가 있는 스킬이 켜졌는지)을 `u.atkMode`와 견줘, 바뀌면 `atkCd`·`castLeft`를 0으로 하고 휘두름을 지운다(`det`이 아니면 `attackEndAt`을 적지 않고 `linkCast`도 투사체를
  둔 채 놓음). 휘두름을 시작할 때 그 모드를 적는다(공격 확인에서 시전한 스킬이 모드를 바꾼 경우). 데이터: `tools/local-extract/attack_timing.py` `det`(`_interruptAbilityOnDetach`) →
  `attackAnim.*.det`(1일 때만) — 풀 오퍼레이터의 Default 공격 163개 중 69개·다른 모드 공격 278개 중 134개가 1(EN·CN 클라). 예: 에벤홀츠 S1은 시전 순간 돌던 Default 쿨다운(최대 3 s)과 3 s 클립을
  기다리지 않고 S1 공격을 바로 휘두르고, 골든글로우 S1은 시전을 부른 그 휘두름의 사격(특성 드론 추가 피해까지)이 나가지 않는다. 스킬이 끝나면 Default 공격도 바로. 스킬이 켜진 채 도는 모드의
  휘두름도 스킬이 끝나는 때에 같은 식으로 사라진다. 어느 능력이 모드의 공격인지는 이름이 아니라 `UnitMode._attack`·`_combat` 포인터로 뽑는다(2026-12-12, `attack_timing.py modes_entry`
  — 적과 같은 길). 전에는 `Body/Attack` 같은 이름으로 찾아 이름이 다른 모드는 기록이 없었고, 그 스킬은 전환으로 안 보여 돌던 Default 휘두름이 그대로 쳤다: 그레인버즈 S2(`Body/S2`),
  스와이어 디 엘리건트 위트 S1·S2(묶음 `Body/Trigger`의 `Attack`; 배치부터 그 모드라 전환은 없음), 재키 S2·산크타 믹사파라토 S3(반격 능력). 재발 방지: 원인 제거 — 포인터를 읽고,
  포인터가 모드 밖을 가리키면 추출이 멈춤.
  확인: `test/sim/attack-timing.test.js` 「a skill that switches the attack mode」·「a new attack interval re-times」. 재발 방지: `test/sim/attack-timing.test.js` 「a mode switch during a swing cuts it」.
  - **상태 기계를 다시 시작하는 전환 뒤의 첫 휘두름은 첫 공격이다** (2026-12-12, 공식 클라에서 확인): 전환 노드의 `_restartFSM`이 1이면 `Unit.OnSwitchMode`가 상태 기계를 같은 상태로 Stop·Start 한다 →
    `AttackState.OnEnter`가 대상을 다시 찾고 `_StartAttack(true)`, `CombatState.OnEnter`는 `_NextCombatOrExit(true)`(새 모드에 저지 능력이 없으면 IDLE) → ThreePart 공격이면 begin 클립부터, 첫 공격에만 나는
    이펙트도 같이. 0이면 공격 상태가 이어져 첫 공격이 아니다(쉬던 중이었다면 어느 쪽이든 첫 공격). 어느 쪽인지는 스킬마다 다르다 — 흔한 버프 템플릿은 `switch_mode_restart_fsm`(시작·끝 모두 1)과 `switch_mode`
    (모두 0)이고, 제 템플릿은 시작만 0인 것도 있다(머드락 S3, 켈시 에스페란타 S3 등). 토글 스킬은 `ToggleSkill`의 `_restartFSM`(실버애쉬 S2·마운틴 S2 등 모두 0). 데이터: `tools/local-extract/char_modes.py`
    `noRestart`(재시작 없이 들어가는 모드들, 0 = Default로 돌아갈 때) → `attackAnim.skills[i].stay`(1 시작·2 끝, 없으면 재시작) → `ai.js restartsFsm`. 시작 때 begin이 붙는 것: 켈시 에스페란타 S1, 르무엔 S2
    (헬라그 S3·스카디 S2·S3·이그제큐터 S2는 재시작하지 않아 쉬다가 휘두를 때만). 끝나고 Default의 begin이 붙는 것: 엑시아 더 뉴 커버넌트, 실버애쉬 더 레인프로스트 S3, 켈시 에스페란타, 르무엔 등; 리스캄·백파이프·스카디는 안 붙음.
    재발 방지: `test/sim/attack-timing.test.js` 「a mode switch that restarts the state machine…」.
  - **스킨 믹스 클립: 쉬다가 하는 휘두름은 믹스 클립만큼 늦게 친다** (2026-12-12, 공식 클라에서 확인): `SpineAnimator.PlayAnimation` → `TryApplyCustomMixAnimSettings`는 지금 트랙의 클립이
    스킨 `_mixSettings` 줄의 원천이고 새 클립이 그 대상이면 줄의 믹스 클립을 틀고(`SetAnimation`) 공격 클립을 그 뒤에 잇는다(`AddAnimation`, 지연 0 — 스켈레톤의 기본 믹스가 0이라 믹스 클립이
    끝난 때). 재생 빠르기는 스켈레톤 전체의 것이라 믹스 클립도 공격의 1/배율로 돈다. 공격 능력의 타격은 그 뒤에 잇힌 클립의 `OnAttack` 사건(`_OnEvent`, 굽은 총구 제어를 쓰는 모델은
    `BakeMuzzleController`가 `OnAddAnimation`의 지연을 지나 대상 클립의 사건을 냄)이라, 모드의 Idle 클립에서 하는 휘두름은 (믹스 + `OnAttack`) × 배율에 친다(휘두름 길이 `m_cachedDuration`을 넘으면 그때).
    배율·휘두름 길이·쿨다운은 공격 클립의 것 그대로(`UpdatePlaybackSpeed`는 공격 클립 길이만 읽음). 언제 Idle 클립인가: 오퍼레이터 쪽에서 Idle을 트는 것은 `IdleState.OnEnter`와 공격 능력의
    `_endAnimKey`(`AbstractAnimatedAbility.OnCastEnd` — 쿨다운이 남았거나 휘두름이 쿨다운보다 짧거나 `_escapeTime`이 있을 때)뿐이고 `AttackState`는 휘두름 사이에 클립을 안 튼다.
    이 줄이 있는 오퍼레이터 셋 — 골든글로우(`char_377_gdglow`) Default `Attack_Start`·S1 `Skill_Start` 0.167초, 니어 더 래디언트 나이트(`char_1014_nearl2`) Default·S2 `Attack_Begin` 0.1초,
    파투스(`char_430_fartth`) `Attack_Begin` 0.167초 — 은 모두 `_endAnimKey`가 없어, 공격 상태 안의 휘두름은 공격 클립을 잇고(줄 없음) 쉬다가 하는 첫 휘두름만 믹스로 연다. 공격 상태를 떠날 때
    Idle로 가는 믹스 클립(`Attack_End` 등, 빠르기 1)이 도는 동안 다시 휘두르면 원천이 그 클립이라 믹스가 없다. 모드를 바꾸며 상태 기계를 다시 시작해도 휘두르던 중이면 클립이 공격 클립이라 없다.
    데이터: `attack_timing.py`가 모드의 Idle 짝 → 공격 클립 줄을 `mix`·`mixEnd`로(ThreePart 공격은 begin을 제 컴포넌트가 틀어 제외) → `build-data.mjs opAttackAnim` 초 단위 → `ai.js attackTiming`
    `rest`·`atkIdleAt`(쉬던 때부터, 공격 상태를 떠나면 `mixEnd` 뒤부터), 그 휘두름은 'swing' 8번째 칸 1(화면이 믹스 클립을 휘두름 안에 틂). 두 클라의 chararts 936개에 `acceptAllSource`·
    `illegal*` 줄은 없음. 전에는 시뮬이 믹스를 안 세어 그 휘두름이 0.1~0.167 × 배율초 일찍 쳤다. 재발 방지: `test/sim/mix-attack-begin.test.js`(전수, 셋을 목록으로).
    **모드 전환도 트랙의 클립에서 믹스한다** (2026-12-12, 공식 클라에서 확인): 모드 전환은 클립을 틀지 않는다 — `UnitMode.OnActivate`·`OnInactivate`는 재능·능력만 붙이고 떼며, 모드 훅
    (`SimpleUnitAnimatorHooker`)은 `PlayAnimation`이 부를 때 키를 바꾸고(`TryHookAnimation`) 막힌 짝(`_disableSwitchSettings`, `ValidateAnimSwitchable`)을 거를 뿐이다. 그래서 공격 상태에서 전환하면 트랙에는
    지난 휘두름의 클립이 남아 있고 — 쿨다운보다 짧은 휘두름이 끝났으면 그 능력의 `_endAnimKey` 클립(`OnCastEnd`, 모드 훅을 거쳐 `Idle`·`Skill_2_Idle` 등) —, 새 모드의 첫 휘두름(재시작이면
    `AttackState.OnEnter` → `_StartAttack(true)`, 아니면 다음 `OnTick`)이 그 클립에서 공격 클립으로 가는 스킨 줄의 믹스 클립을 먼저 튼다. 예: 아코르트(`char_4051_akkord`) S2 `Attack`·`Idle` →
    `Skill_2_Loop` `Skill_2_Begin` 0.267초, 끝나면 `Skill_2_Loop`·`Skill_2_Idle` → `Attack` `Skill_2_End`; 치우바이(`char_4082_qiubai`) S3 `Attack` → `Skill_3_Loop` `Skill_3_Start`; 디아만테
    (`char_499_kaitou`) S2 `Skill_Begin` 0.5초; 아스트젠(`char_135_halo`)·폰사이러스(`char_488_buildr`) S2와 아스트젠 더 라이트체이서(`char_1047_halo2`) S1은 끝날 때 휘두르던 중이면 `Skill_*_End`.
    스킬 상태로 시전하는 스킬(`_switchToState` 1: 아스트젠 S2 등)은 상태가 끝나면 늘 IDLE로 가(`SkillState`의 끝은 모두 상태 1) `IdleState.OnEnter`가 새 모드의 Idle을 트므로 위 쉬다가 하는 휘두름과 같다.
    데이터: `attack_timing.py`가 모드마다 끝 클립(`end`, `anim_keys.py`가 읽은 `_endAnimKey`)과 다른 모드의 공격·끝 클립에서 오는 줄(`mixFrom`) → `build-data.mjs opAttackAnim`(스켈레톤에 없는 믹스 클립은
    휘두름이 닿지 않는 줄만 뺌 — `UNREACHED_MIX_ROWS`, 그 밖은 빌드가 멈춤) → `ai.js`가 휘두름마다 트랙의 클립(`atkClip`, 끝난 뒤 `atkEnd`)을 적고 `attackTiming` `from`. 대체 시전·공격 그룹의 다른 능력이 남긴 클립은 모름(믹스 없음).
    Default 공격이 클립 없는 능력이면 트랙에 그 모드의 `Idle`이 남아 그것이 줄의 출처다(2026-12-13): 프라마닉스 더 프레리타(`char_1046_sbell2`)가 공격 중에 S2·S3를 켜면 첫 휘두름이 `Idle` →
    `Skill_2_Attack` 믹스 `Skill_2_Begin`(0.833초)·`Skill_3_Attack_A` 믹스 `Skill_3_Begin`(0.333초)을 먼저 튼다(`attack_timing.py`가 그 `Idle`을 출처로 셈, 기록 `clip` `Idle`; 시험 「圣聆初雪」). 'swing' 8번째 칸은 그대로(이 믹스는 begin 표시 없음) — 대신 14번째 칸에 믹스가 나온 트랙의 클립 이름(`attackTiming` `from`)을 실어 화면이 그 믹스 클립을 먼저 튼다(render.md 「Spine 클립 커버리지」 I). [화면 미확인]
    **스켈레톤에 없는 믹스 클립** (2026-12-12, 공식 클라에서 확인): `TryApplyCustomMixAnimSettings`는 줄의 믹스 클립이 스켈레톤에 있는지 보지 않고 `Spine.AnimationState.SetAnimation(트랙, 이름, loop)`을 부르며,
    그 함수는 `SkeletonData.FindAnimation`(이름이 똑같은 클립)이 없으면 트랙을 건드리기 전에 `ArgumentException`을 던진다(`PlayAnimation`도 먼저 거르지 않음). 그 예외는
    `SpineAnimator.PlayAnimation` 안에서 잡힌다(2026-12-13, 공식 클라에서 확인): 클립을 고르고 트는 부분(`TryApplyCustomMixAnimSettings`·`SetAnimation`)이 `Exception`을 잡는
    try 안에 있어 오류 기록(「Failed to play animation」)만 남기고 평소처럼 돌아간다 — 믹스 클립도 그 뒤에 이을 클립도 틀지 않아 트랙은 그대로이고, 그 앞에서 바꾼 것(재생 빠르기 = 부른
    빠르기 × 키 표의 `speed`, 키 표의 `loop`, 지금 키)은 남는다. 부른 쪽(상태의 `OnEnter`, 상태 전환)은 끝까지 돈다(상태 전환 `StateMachine`도 `OnExit`·`OnEnter`·상태 바뀜
    알림을 `Exception`을 잡는 try로 감싸 오류만 적는 그물이 하나 더 있다). 풀에서 공격 클립으로
    가는 그런 줄은 리(`char_322_lmlee`) 기본 스킨의 것뿐이다 — S3 모드의 `Skill_3_Idle`·`Skill_3_Loop` → Default의 `Idle`·`Attack` 넷이 `Skill_End`를 적는데 스켈레톤(EN·CN, 앞·뒤)에는 `Skill_3_End`만 있다.
    이 줄은 S3 모드에서 Default로 돌아갈 때만 닿는데, S3는 지속 무한(표 `duration` −1, 탄약·끄기 없음)이라 리가 필드에 있는 동안 끝나지 않고 모드 버프 `lmlee_s_3[switch]`(수명 INFINITY,
    스킬과 함께 끝남)도 남는다 — 전투에서 닿지 않으므로 빼도 공식과 같다(로고스 `char_4133_logos` S1의 `Skill_1_End` 줄도 같은 까닭으로 닿지 않음). 르무엔(`char_4193_lemuen`) S1의
    `Skill_Down_1_Loop` → `Idle` 줄(`Skill_Down_1_End`, 앞 모델에도 뒤 모델에도 없음)은 탄약이 다해 Default로 돌아갈 때 닿는다: 마지막 탄의 휘두름(아래를 보면
    `Skill_Down_1_Loop`)에서 스킬 버프 `lemuen_s_1`(`switch_mode_restart_fsm`)이 끝나 공격 상태를 다시 시작하고, 사거리에 적이 없으면 IDLE로 가 `IdleState.OnEnter`가 `Idle`을 튼다.
    예외는 위처럼 `PlayAnimation` 안에서 잡혀 상태는 IDLE로 들어가고(방향 돌리기·상태 바뀜 사건까지) 다음 틱부터 평소처럼 적을 찾는다 — 시뮬에는 차이가 없다(Idle로 가는 줄은 타격
    시각에 들지 않고, 르무엔의 공격 클립으로 가는 줄은 `Idle`·`Skill_Down_1_Loop` 어느 쪽에서도 없음). 트랙에는 `Skill_Down_1_Loop`가 남는다: 남은 휘두름은 Idle의 빠르기 1로 마저
    돌고(공격 배율이 아님), 키 표의 `loop`가 0이라 끝 자세로 멈춰 다음 클립(다음 공격·스킬의 시작)까지 선다. 위를 보고 끝난 휘두름(`Skill_1_Loop`)은 `Skill_1_End` → `Idle`, 적이 남아
    공격 상태가 이어지면 Default 공격 클립. 화면(2026-12-13): 역할 생성(`tools/assets/anim-keys.mjs`)이 스킬 클립 가운데 Idle로 가는 스킨 믹스 줄의 클립이 스켈레톤에 없는 것을 `endHold`로(르무엔 S1 앞 모델의 `Skill_Down_1_Loop`), 끝 클립이 Idle로 가는 스킨 믹스 클립이면 그 이름을 `endMix`로 넘기고, `render/spine.js`는 스킬이 꺼질 때 트랙의 클립이 `endHold`에 있으면 끝 클립도 Idle도 틀지 않고 그 클립을 빠르기 1로 마저 틀어 끝 자세로 세우며(`_holdOnEnd`), `endMix` 끝 클립(아래를 볼 때의 `endDown`도)은 다음 휘두름이 덮는다(`_endPlaying`) — 시뮬은 모드 전환 다음 틱에 휘두르므로 적이 남으면 End 없이 Default 공격(`Attack_Begin`·`Attack_Down_Begin`)이 돈다. 전에는 방향과 다음 상태를 보지 않고 늘 `Skill_1_End` → `Idle`이었고, End가 도는 동안 온 휘두름은 버려졌다(다른 스킬의 믹스 끝 클립도 같음). 재발 방지: `test/render/skill-end-mix-hold.test.js`. [화면 미확인] 생성기 멈춤: `build-data.mjs opAttackAnim`은 공격 클립으로 가는 줄의 믹스 클립이 스켈레톤에 없으면
    `UNREACHED_MIX_ROWS`(닿지 않는 까닭을 적은 목록)에 없는 한 멈춘다.
    재발 방지: `test/sim/mix-attack-begin.test.js` 「a mode switch mid-swing」.
  - **한 공격의 둘째 발부터는 그 공격과 함께 사라진다** (2026-12-12, 공식 클라에서 확인): `MultiRangedAttack`·`MultiMeleeAttack`의 발들은 능력 코루틴 하나가 `_triggerDelta` 간격으로 낸다 → 시전이 끊기면(기절 등, 缴械, 스킬
    상태로 들어감, 모드 전환 — 그 모드의 스킬이 끝날 때도, 퇴각) 남은 발은 안 나간다. 이미 떠난 투사체는 그대로. 키트가 둘째 발을 예약할 때는 `battle.after`가 아니라 `ai.js laterSpell`을 쓴다(공격이 끊긴 횟수 `castCuts`와 공격 모드가
    그대로일 때만 냄): 팽 더 파이어 샤픈드 S1·올가 S1·팔라스 S1·헬라그 S1·S2·벨로네 S1·케이퍼 S2·오올헤약 S2·위셔델 S2 과부하·토가와 사키코. 전에는 쏘는 순간 움직일 수 있는지만 봐서, 짧은 기절이 그 사이 끝났거나
    공격할 수 없게(缴械) 됐거나 스킬이 끝난 뒤에도 나갔다. 노시스 S1·미니멀리스트 S2는 `linkShot`의 `stop`으로 같은 일을 한다. 토가와 사키코 S1(스킬 상태)은 그 상태가 일찍 끝났는지를 본다.
    사이 시간은 프레임 수로 반올림한다(2026-12-26, `WaitForFixedSeconds`; 전: 올림이라 0.7667초·0.267초·0.067초가 한 틱 늦었음 — 텍사스 S2, 레싱 S2, 헬라그 S2).
    재발 방지: `test/sim/attack-timing.test.js` 「laterSpell…」, 반올림은 `test/content/late_born_shots.test.js`.
- **끊긴 휘두름은 쿨다운을 돌려주지 않는다**: 기절·빙결·수면·浮空·失衡, 숨음(적), 恐惧, 缴械·战栗(막힘)(오퍼레이터만 — 적은 아래 「적 스킬 = 일반 공격 차례」 끊긴 시전), 퇴각 — `Ability.InterruptIfNot` =
  `FinishIfNot(INTERRUPTED, false)`, 쿨다운 그대로 → 끊긴 휘두름 시작부터 간격 한 번 뒤 다음 휘두름. 이전: 적은 기절이 풀리면 곧바로 새 휘두름.
- **쿨다운은 기절 중에도 흐른다(확정)**: `Entity.OnTick`은 `get_alive`(상태기계 동작 중 + HP > 0)일 때 능력마다(첫 캐스트 프레임만 빼고) 그 능력의
  `OnTick`을 부르고, `AbilityStandard.OnTick` → `Ability.OnTick` → `PeriodicTimer.Update`는 조건 없이 남은 시간을 줄인다
  (`Attributes.GetValue` 분기는 `m_epController` 트윈 속도 ← `EP_BREAK_RECOVER_SPEED`(0x23)만 정함 — 원소 막대 회복, 능력 틱을 막지 않음, 두 번째 확인). 오퍼레이터·적 모두 필드에 있으면(적은 숨지 않았으면) 기절 중에도 센다.
  이전: 오퍼레이터는 `canAct`일 때만, 적은 기절 중엔 멈춤.
- **대상이 휘두름 중 죽으면 그 능력은 타격에서 끝나고 쿨다운을 돌려받는다**(2026-12-24 고침, 공식 클라에서 확인 — 관리자 결정 2026-11-26으로 옛 「헛휘두름」
  규칙을 걷음): 대상은 휘두름 시작에 정해지고(`CastToTarget`의 `m_inputTarget`), 타격 때 `AbilityStandard.OnSpellStart`가 `DoCastOnTargets`로
  `ValidAndAlive`인 대상만 친다. 아무도 못 쳤으면 `DoOnHasNoTarget`: 대상 없음을 허용하지 않는 능력은 `FinishIfNot(TARGET_DEAD)` — 타격 수는 그 뒤에
  세므로 첫 타격이면 아직 「타격 전」(`CheckAtPreCastPhase`)이라 `Reset(false)` = 쿨다운 환불, 시전 끝. 공격 상태는 다음 틱에 대상이 있으면 곧바로 새 휘두름을
  연다(첫 공격 아님). 대상 없음을 허용하는 능력(`_allowNoTarget` 1, 자료 `attackAnim…noT` — 오퍼레이터 공격 능력 658개 중 78개, 적 478개 중 17개, 소환물
  53개 중 2개; `_selectTargetSource`가 NONE인 공격 능력은 없음)만 헛휘두름이다: 대상 없이 동작을 돌리고(원거리는 대상이 있던 자리로 투사체) 휘두름·후딜은
  끝까지, 쿨다운 환불 없음 — 우리는 피해 없이 휘두름만 끝낸다(떨어진 자리를 치는 사제 투석기만 그 자리로 던짐: 「自制投石机(사제 투석기) 일제 사격」).
  **헛휘두름도 공격 한 번이다**(2026-12-26, 공식 클라에서 확인): `OnSpellStart`는 대상을 쳤거나 `allowNoTarget`이면 첫 타격에서 `OnOutputAttackOrHeal`을 부르고
  (`AbstractBasicAttack`은 늘 피해 능력), 그 안의 버프 사건과 `SpController.OnOutputAttackOrHeal`은 대상을 묻지 않는다. 그래서 공격 회복 SP 1, 탄약 하나, 공격 수가 오르고
  `attack` 훅이 대상 없이 돈다. 적의 헛휘두름은 麻痹도 한 겹 쓴다(`CanDoAbilitySpellOn`이 대상 보기보다 먼저). 구현 `performAttack`(대상 빈 목록)·`enemyStrike`. `MeleeAttack`·`MultiRangedAttack`은 이 판정을 바꾸지 않고(`RangedAttack.DoCastOnTargets`는
  기반 값 그대로, `MeleeAttackWithSplashDmg`는 `_interruptSpellIfInputTargetDead`일 때 주 대상만 봄), `DoOnHasNoTarget`을 덮어쓰는 것은
  `WangVisualStoneMarkAbility` 하나다. 이전(2026-10-10~): `_selectTargetTiming` 0은 아무도 없어도 쿨다운 그대로·휘두름 끝까지 — `DoCastOnTargets`까지만 읽은 결론.
  `_selectTargetTiming` 1(BEFORE_SPELL_START: 오퍼 97·적 41 능력)·3은 타격 순간 다시 고르고, 아무도 없으면 같은 `FinishIfNot(TARGET_DEAD)` → 쿨다운 환불
  (대상 없음을 허용하는 능력은 `UpdateTargets`가 참이라 여기서도 헛휘두름 — 2026-12-26; 전: 늘 환불. 이프리트·모스티마·로즈몬티스의 평타와 다음 공격 스킬 열이 이 꼴이고, 그 스킬은 쓴 것이 된다).
  2(RESELECT_IF_TARGET_DEAD)는 첫 대상이 죽었을 때만 다시 고름. 사거리 밖으로 나가도 휘두름은
  끊기지 않는다(`AttackState.OnTick`에 사거리 검사 없음). 이전: 적은 매 틱 사거리 안 대상이 있어야 했고 타격 때 다시 골랐다([ASSUMED] 삭제).
  적도 같다(`server/sim/ai.js enemyStrike`): 환불된 적은 남은 휘두름을 서 있지 않는다. 구현 `allyStrike`·`enemyStrike`의 `sw.noT`; `noT`는 추출기
  `tools/local-extract/attack_timing.py`가 프리팹에서 읽는다. 재발 방지: `test/sim/attack-timing.test.js` 「the target dies during the swing…」,
  `test/sim/feedback5-enemy-swing.test.js` 「the target dies during the swing…」.
  스킬 능력도 같다: 오퍼레이터는 아래 「스킬 능력이 시전 중이면 SP가 멈춘다」 타격 때 대상 없음, 적은 「적 스킬 = 일반 공격 차례」 타격 때 대상 없음.
- **麻痹**: 타격 순간 `Enemy.CanDoAbilitySpellOn`이 PALSY로 거부 → `FinishIfNot(PALSY, false)`: 피해 없음, 쿨다운은 휘두름 시작부터 그대로(이전: 타격
  시각부터 간격 한 번 다시).
- **휘두름 이벤트**: 휘두름을 시작하는 틱에 `['swing', unitId, windup, projKind]`(타격까지 게임 초, 그 타격 'atk'의 kind). 렌더는 이것으로 Spine 휘두름을
  공식 속도로 시작한다(`render.md` 「공격 모션」). fx 담당도 같은 이벤트를 쓴다.
- **재능이 고르는 공격** (2026-10-21, fx.md 「다른 필드 투사체」): 모드의 `Body/Talents/<n>`이 `_isModeTalent` 1·`_probKey`인 공격 능력이면 클라는 그
  확률로 공격 **대신** 그것을 시전한다 — 고르는 때는 시전(휘두름) 시작. 시뮬: 오퍼레이터 휘두름 시작에 훅 `swing` { unit, targets, isSkill, signal }
  (`ai.js updateAlly`)을 내고, 키트가 `signal`('T.<n>')을 정하면 'swing' 9번째 칸(앞 칸은 base·null·combat·first로 채움)·그 타격의 'atk' 5번째 칸
  (`performAttack` opts.signal, 圣约送葬人의 `forceAttack`과 같은 칸)·그 명중 피해의 `dmg.signal`에 실린다. 寒芒克洛丝 中的: 스킬 밖(`isSkill` 거짓)
  휘두름에서 prob를 굴려 'T.1', 명중 'hit'에서 `dmg.signal` 'T.1'이면 ×atk_scale·stun; 스킬 모드는 버프 템플릿 `kroos2_t_1[critical]`
  (ON_CALCULATE_DAMAGE Dice)이라 그대로 착탄 때 굴림(스킬이 켜져 있는 동안 그녀에게서 계산되는 피해 전부, 공격 배율). 전엔 모든 공격을 착탄 때 굴렸다 — 맞히는 확률·배율은 같고 난수 순서만 바뀐다
  (그녀가 있는 golden 13개 시나리오가 움직임: roster 009·011·030, bonds arcane·mira·stead-low·swift, fields boss 2·4·6·hidden 8·10, matches
  coop2-NORMAL-70-diy). 대상이 쏜 뒤 죽으면 그 굴림은 버려진다(클라도 시전 때 고름).
- 휘두름 중 스킬 모드가 없는 스킬이 켜지거나 꺼져도 대상은 그대로다(2026-11-07, 공식 클라에서 확인): 타격은 능력의 `m_castTargets` 가운데 `ValidAndAlive`인 대상을 친다(`AbilityStandard.DoCastOnTargets`). 전에는 타격 때 다시 골랐다. 스킬 모드가 있는 스킬은 위 「모드가 바뀌면」대로 옛 휘두름이 사라진다. 피해 프로필이 치료로, 치료가 피해로 바뀐 경우만(공식 능력이 아니라 키트의 프로필) 옛 대상을 쓸 수 없어 다시 고른다. 다음 공격을 바꾸는 스킬(`Character.RegisterReplacement`: 사리아 S1 치료, 矩 S1)이 휘두름 중에 켜지면 그 휘두름은 일반 공격으로 치고 충전을 쓰지 않는다. 전에는 대상을 다시 골라 그 휘두름이 스킬이 됐다. 클립 이름: `ThreePartOneshotAnimation`의 `_oneshotAnim`(`_beginAnim`은 아래 「첫 공격 begin」), 스킨 키 표로 푼 `clip`(「즉발 스킬의 시전」), 표에 없으면 `<key>_Loop`, 그래도 없으면
  렌더가 그 모드에 쓰는 클립(`anims.attack`/`anims.skills[i]`) — 왕 Default, 마운틴 S2·S3, 시·수르트·민트·플레임테일·파투스 스킬 모드 등 10개 능력. 적은 Default 모드의 능력 하나(형태별 클립은 기존 [ASSUMED]).
- **한 모드의 공격·저지 능력** (2026-11-07, 공식 클라에서 확인): 한 모드에 `_attack`과 `_combat`이 둘 다 있으면 쿨다운·클립이 따로다. 저지 대상을 찾는 `Character._FetchCombatTarget`은 `hasCombat`이 거짓이면 아무도 돌려주지 않으므로, 오퍼레이터 209명 대부분(`_attack`만)은 저지 중에도 공격 상태 그대로다. 둘 다 있는 오퍼레이터는 11명이다: 라플란드·실버애쉬·프로스트리프·레토·쏜즈·에이어스카르페·치우바이·이네스·Mon3tr(S3_Reborn)·토가와 사키코·로드·샤프(`attackAnim…combat`, `tools/local-extract/attack_timing.py`). 적은 공격·저지 능력이 다 있는 243종 중 원거리 27종이다(근접은 공격 상태에 들지 않음). `ai.js syncAllyCombat`·`enemyAttack`.
  오퍼레이터: 공격 상태에서 저지 대상이 생기면 곧바로 COMBAT으로 가고(`AttackState.OnTick` `_CheckSwitchToCombat`, 교체 스킬이 시전 중이면 안 감), `OnExit`가 돌던 공격을 끊는다(휘두름·후딜 모두, 쿨다운은 돌려주지 않음). COMBAT의 대상은 첫 저지 대상이고(`_GetTarget`) 그 능력의 쿨다운이 끝나 있으면 바로 휘두른다. 저지가 끝나면 그 시전이 끝난 뒤 나간다(`CombatState.OnTick`). 두 쿨다운은 늘 함께 흐른다. 전에는 쿨다운 하나에 공격 클립 시각을 썼다(쏜즈 `Attack_1`, 실버애쉬 `Combat` 타격 0.733초 등을 틀리게 잼).
  적: 공격 상태는 막혀도 끊기지 않고 시전을 끝낸다(`Enemy.States.AttackState.OnTick`). 그 뒤 `MoveState`가 COMBAT으로 보낸다. 클립은 그 능력의 `_animKey`, 모델에 없으면 공격 역할 클립.
  어느 능력이 저지 능력인가(2026-12-07, 공식 클라에서 확인 — 적 프리팹의 모드 `UnitMode`, `Unit.get_combat`·`get_hasCombat`는 지금 모드의 `_combat`만 읽음): 이름(`Body/Combat`)이 아니라 모드의 `_combat` 포인터가 가리키는 능력이다. 추출 `tools/local-extract/attack_timing.py mode_pointers`가 모드의 `_combat`을 따라간다 — `_attack`과 같은 능력이면 한 능력·한 쿨다운이라 기록은 `attack` 하나(빌드는 `attack` 옆의 `combat`을 따로 도는 능력으로 읽음; 근접 적 60여 종이 이 꼴), `_combat`만 있으면 `combat`만이고 `attack`은 없다(`Unit.hasAttack` 거짓): 더블린 불꽃 전사·정예 불꽃 전사·불꽃 가디언(`enemy_1288_duskls`·`_2`·`enemy_1292_duskld`, `Body/Attack`이 `_combat`). 시뮬은 근접 적을 원래 막혔을 때만 치게 하므로 전투는 같다. 요마·디펜더-4·프로스트·배리어 둘(`enemy_1005_yokai`·`1017_defdrn`·`1042_frostd`·`1355_mrfly`·`_2`)의 `_combat`은 클립 없는 `Body/EmptyCombat`(EmptyAnimatedAbility, `_maxAnimScale` −1)이고 이름으로 읽던 `Body/Combat`은 모드가 붙이지 않는 능력이다 — 모두 applyWay NONE이라 치지 않고, 데이터에서 바뀐 것은 요마 `attackAnim.max` 1 → −1뿐. `_attack`도 같은 길이다 — 기록 `attack`은 `_attack`이 가리키는 능력이고(폭탄새 `enemy_1040_bombd`의 `Body/MockCombat`; 칭밍·살카즈 후예 기술자·제트맨·데겐블레허·루시안, '블러드 다이아몬드'·불길한 환영·머드락의 `Body/Combat`은 `_attack`·`_combat`이 같이 가리켜 `combat` → `attack` 하나로, 데이터 같음), 뒤 모드도 제 `UnitMode`의 두 포인터로 읽는다(머드락 Tier 1~5·데겐블레허 `Reborn`·`enemy_10044_wintun` `M2`도 `attack` 하나로; 무덤지기 석상 `Stone`은 두 포인터가 비어 공격 능력 없음). `_combat`이 비었거나 클립 없는 EmptyAbility이고 `_attack`은 다른 능력이면 기록 `combat`은 null — 근접 적은 저지됐을 때만 치므로 그 모드에서 치지 않는다(빌드 `meleePick`): 수둔 닌자 `M1`(`_attack` `RotateAttack`은 NeverTrigger라 스스로 휘두르지 않고 `_combat`은 EmptyAbility). EmptyAnimatedAbility(`GetEventActions`·`GetProjectileActions`가 행동을 내지 않음 — 공식 클라에서 확인)는 클립만 틀고 아무것도 하지 않는 휘두름이다: 기록에 `empty` 1, 데이터 `attackAnim…empty`, 시뮬 `ai.js enemyStrike`가 그 휘두름의 타격을 버린다(서 있기는 그대로). 지금 그 휘두름이 시뮬에서 도는 적은 없다 — 요마·쥐서우·길조의 비린·'산크타의 긍지'·충격지계(`AfterFalldown`) 등은 applyWay NONE, 성당 검사·수둔 닌자 첫 모드의 `_attack`은 근접이라 쓰지 않고, 폭탄새·심해의 소용자(`enemy_1234_dsubrl`)·더블린 불꽃 전사 셋의 잿불(`Prop`, `_combat` `Body/Empty` 키 `Attack` → 훅 `Idle_2`)은 키트가 일반 공격을 끄고, 메마른 씨앗 `DieMode`는 바뀌자마자 쓰러진다. 재발 방지: `test/content/enemy-mode-pointers.test.js`.
  소환물(2026-12-12, 공식 클라에서 확인 — 토큰 프리팹·버프 템플릿): `data/tokens.json` `attackAnim.modes`(Default와 다른 모드만)·`combat`, 키트가 `ai.js allyMode`로 모드를 정하면 전환은 오퍼레이터와 같은 길(휘두름이
  사라지고 새 모드의 공격이 준비됨, 늘 재시작). 유동체는 복제 뒤 `Melee`·`Range`(둘 다 저지 능력 `_combat`이 따로: 저지하면 COMBAT, 쿨다운 따로), 뮤엘시스 S3 동안 `Melee_S3`(저지 능력 있음), S2 동안 `Range_S2`(없음, 타격 때
  대상)이고 스킬이 켜지고 꺼질 때·다시 설 때 바뀐다(`mlyss_wtrman_switch_melee`·`_range`, `mlyss_wtrman_t_1[reborn_melee]`·`[reborn_range]`, `mlyss_s_3[token_buff_melee_finish]`·`mlyss_s_2[token_buff_range_finish]`,
  모두 `_restartFSM` 1). 황금의 맹세(`token_10040_siege2_vlion`)의 Default 모드도 저지 능력이 따로다. 전에는 둘 다 한 능력으로 쳤다. 시험: `test/sim/token-attack-timing.test.js`, `test/content/kits_alt_t6.test.js` 「prefab mode」.
- **스킬 중간 모드 전환** (2026-11-07, 공식 클라에서 확인): `shared/skill-modes.js SKILL_SUB_MODES`의 모드 가운데 도중에 바뀌는 셋은 제 공격 능력과 클립을 쓴다(`attackAnim.skills[i].sub`, 키트의 `u.atkSub`): 위셔델 S2 `S2_Overload`(`Skill_2_Overload_Loop` 1.4초)·크루스 더 킨 글린트 S2 `S2_Sub`(`Skill_Loop_2` 0.6초)·비비아나 S3 `S3_2`. 바뀌는 순간은 위 「모드가 바뀌면」과 같다: 새 능력은 준비된 채 붙고, 옛 휘두름은 `det`대로 끊기거나 끝까지 친다. 전에는 쿨다운을 그대로 두고 옛 모드 클립으로 쟀다. 【이동】이 내려놓는 모드(`teleport`·`anchor`)는 스킬 내내 그 모드의 능력이다(「어느 자식·어느 모드의 클립인가」). 키트가 직접 비우는 것은 첸 더 던스트릭 S3·페넌스 S1.
- **적의 모드 전환** (2026-11-07, 휘두름은 2026-12-12 고침, 공식 클라에서 확인): 적도 `Unit.SwitchMode`로 새 모드의 공격·저지 능력이 준비된 채 붙고, 공격 능력·클립·시간은 그 모드의 것이다.
  - **돌던 휘두름은 어떤 전환에서도 타격 없이(타격 뒤라면 후딜 없이) 사라진다**: 위 「모드가 바뀌면」의 `Ability.DoDetach` 정리는 적도 같다. 적의 공격·저지 상태는 마지막으로 시전한 능력이 시전 중일 때만 기다리므로(`Enemy.States.CombatState.OnTick`·`AttackState.OnTick`) 떼어진 능력은 기다리지 않고, 저지 중이면 다음 틱에 새 모드의 공격을 고르고 아니면 걷기로 돌아간다. 전환 노드의 `_restartFSM`은 돌던 **스킬 시전**에만 차이를 낸다: 재시작이면 끊기고(아래 「스킬 시전도 끊긴다」), 아니면 옛 모드에 딸린 스킬만 떼어진다(`Enemy.OnSwitchMode` → `EnemySkill.Detach`; 모드 밖에 있는 스킬은 계속).
  - **「공격 직전」(`ON_BEFORE_ATTACK`) 전환은 그 공격을 새 모드의 공격으로 바꾼다**: `Enemy.OnBeforeAttack`은 공격을 고른 뒤 시전하기 바로 앞에 불린다. 거기서 모드가 바뀌면 고른 것은 떼어진 옛 능력이라 시전이 안 되고(`AbilityStandard.CastToTarget` → `get_isReady`: 붙어 있어야 함), 다음 틱에 새 모드의 공격을 고르며 `ON_BEFORE_ATTACK`이 다시 난다. 그래서 공격 횟수는 늘지 않고 한 틱 늦을 뿐이다. 공격 칸의 스킬을 고른 때도 불리는데, 모드 밖의 스킬은 그대로 시전된다(머드락 `RefreshShield`). 이런 적:
    - 평범한·노련한·건장한·복서 죄수 리더·중범죄수·전설의 중범죄수: 감금 층(`confinement.times` 4)이 공격 직전마다 하나 준다(마비 중이면 안 줄음, `CheckAbnormalFlag`). 하나가 남으면 경고 모드 `R`로 — 세 번째 공격이 `R`의 것이다. `R`의 재능이 거는 `enemy_liberty[warning]`은 0.05초 뒤에야 해방 감시(`enemy_liberty_listener[warning]`)를 붙이므로 바로 다음 틱의 `R` 공격은 그대로 나가고, 그다음 공격 직전에 해방 모드 `L`로 바뀌어 네 번째 공격이 해방된 공격이다(PRTS 「进行第4次攻击前，切换至解放状态」와 같음). 시뮬 `archetypes.js prisoner`.
    - 머드락: 공격 층 1·2·3·5·6에서 `Tier 1`~`5` — 층이 다섯이면 여섯째 공격부터 `Attack_2`(`leaders.js`).
    - 패스파인더 셋(`enemy_spmode_check`)과 블러드보일 정예 기사단원 `Rage` → 아래 규정 적 절.
  - 시뮬: `ai.js enemyBeforeAttack`이 휘두름(또는 공격 칸 스킬) 바로 앞에 갈고리 `enemyBeforeAttack`을 내고(키트의 `castStart`), 모드가 바뀌었으면 그 틱에는 휘두르지 않는다. 옛 동작(2026-11-07~12-12): 재시작도 `_interruptAbilityOnDetach`도 아니면 돌던 휘두름을 끝까지 쳤고, 공격 직전 전환은 타격 때 세어 옛 모드로 한 대 친 뒤 새 모드의 공격이 쿨다운 없이 이어졌다(한 대가 일찍 나감). 재발 방지: `test/sim/enemy-mode.test.js` 「no restart: the swing is gone all the same…」·「a switch just before an attack starts…」.
  - 공격 능력이 없는 모드에서는 일반 공격도, 공격 차례의 스킬도 없다(`Unit.hasAttack`).
  데이터: `tools/local-extract/attack_timing.py`가 프리팹의 둘째 모드부터 공격·저지 능력을 모드의 `_replaceAnimPairs`로 이름을 바꿔 읽는다(`enemies[…].modes`, `mode0`). `tools/build-data.mjs enemyModeAnims`가 첫 모드와 다른 것만 `data/enemies.json` `attackAnim.modes`(`null` = 공격 능력 없음; 첫 모드에 없고 뒤 모드에 있으면 첫 모드도 `null`)에 싣는다. 모드가 둘 이상인 적은 73종이고, 그중 41종이 첫 모드와 다르다. 첫 모드의 클립도 능력이 이름 붙인 것을 쓴다(키는 아래 「적 클립의 키 표」로 클립 이름이 된다). 모델에 그 클립이 없을 때만 렌더용 공격 클립을 쓴다. 이 때문에 5종이 바뀌었다: 평범한·노련한 죄수(2026-11-14 키 표로 다시: 첫 모드 키 `Attack` = 클립 `Attack3`, `L` 모드 키 `Attack3` = 클립 `Attack`), 살카즈 본가드 고문관 원거리 `Attack` 2.167초 → `Attack_2` 1.667초, '거대하고 못생긴 것'·'제국의 갑옷' 원거리 `Attack_1`/`Attack_A` → `Attack_2`/`Attack_B`(길이 같음, 타격 프레임만).
  시뮬: `ai.js enemyMode(b, e, mode, restartFsm)`(키트는 `content/enemies/helpers.js mode`)는 공식이 전환하는 자리에서 부른다. 이어 둔 적: 부유의 표류체 `Normal`·양배추 씨앗 `OnFire`·원핵/이형의 악생자 `1`·간이 사육 원석충 `Run`·액젓 추천자 `M2`(첫 모드 M1에는 공격이 없음, 저지되면)·길조의 비린 `Stun`·살카즈 부패의 선봉/개척 선봉·'영장'·죄악/모독의 키메라 `Originium`·수둔 닌자 `M1`·죄수 여섯 `R`/`L`·축제 재즈 연주가 `Attack`(드러났을 때)·가상적: 골극 `Cute`·더블린 불꽃 전사 셋과 가상적: 재생 `Prop`(1초 재생 뒤)·무덤지기 석상 둘 `Stone`→`Fly`·폭탄새 `S1`·잠수부 `Swim`·래트킹 `NoShield`·머드락 `Tier 1~5`·제트맨 `Fly`·눈의 아이 `Unbalanced`·서리를 품은 파울비스트 `Speed`·변형의 베이스 α `ModeB`/`MoveC`/`ModeD`·'어벤져' `Default_Rush`/`Reborn`/`Reborn_Rush`·'거대하고 못생긴 것' `Bird`·제셀톤 윌리엄스 `R`·'즈자이'·데겐블레허 `Reborn`·자로 `M2`·가상적: 총 `S1`·'총을 부수는 리드' 셋 `MoveToHunter`. 잇지 않은 적: 전환 계기가 이 모드에 없음 — '완구 외발자전거'(보석 칸)·주인공/악역 진영 캐릭터(촬영 구역)·변종 맹글러비스트 α `M1`(돌 방패가 깨질 때)·길조의 비린 `Fly2`(모험을 찾는 선원을 실은 모드)·복핵의 해류사자·방문단 방패병·온순한 무장 대형 버든비스트·모험을 찾는 선원(장치)·'월장진'(계단 칸)·불안해하는 디자이너·동글이(얼굴 방향, 공격 없음). 그중 넷의 계기(2026-11-20, 공식 클라에서 확인 — CN 적 프리팹, EN 클라 버프 템플릿, 두 시즌의 레벨 파일·`enemy_database`·`activity_table`): '완구 외발자전거'(`enemy_10018_sgrobh`)의 재능 `enemy_sgrobh[gems]`는 0.1초마다 `Act35SideCheckIfOnGemsTile`로 보석 칸이면 `Global`(필드 전체 공격 `Attack2`), 아니면 `Default`로 재시작 전환을 하는데, 그 검사는 환경 시스템 `env_017_act35side`가 없으면 거짓이고 위수 협의의 레벨에는 그것이 없다. 지금 모드로의 전환은 아무 일도 하지 않으므로(`Unit.SwitchMode`: `force`가 아니고 같은 모드면 그대로 — 노드 `SwitchMode`는 `force` 없이 부름) 0.1초마다 상태 기계를 다시 시작하지도 않는다. 주인공 진영 캐릭터(`enemy_10098_crhro`)의 `enemy_crhro[inside]`는 0.1초마다 버프 `env_act43side[shooting]`(촬영 구역)이 있으면 `Shooting`(공격 `Attack_2`, 악역 진영 캐릭터 우선, 스킬 `read`, 사거리 늘림), 없으면 `Default`인데, 그 버프를 주는 것이 두 시즌의 레벨·`activity_table`에 없다. 길조의 비린(`enemy_10045_parrot`)의 `Fly2`는 재능 `Mode`(`switch_mode_no_restore`)가 블랙보드 `Mode.mode`로 고르는 첫 모드인데, 두 시즌의 `enemy_database`가 0(`Fly`)이고 이 적을 덮어쓰는 레벨이 없다 — `Fly2`의 `ThrowEnemy`(체크포인트에서 선원을 내려놓음)도, `Fly2`에서 떨어질 때의 선원 소환(`parrot_a[fly]` `ON_BUFF_DISABLE`)도 없다(`Stun`은 위처럼 잇는다). 변종 맹글러비스트 α의 `M1`(`B_*`, 전환 `Trans`)은 광부 유격대가 돌 방패를 깰 때뿐이다(아래 「변종 맹글러비스트 α의 돌 방패」). 규정에만 있는 다중 모드 적도 같은 날 다시 보았다: 잔당/위치킹 악단 셋 `Enthu`/`Depressed`(환경 시스템 `env_008_act29side_audio_type_switcher` 없음)·결사의 부양자/향유자 `Warning`(감시탑 없음)·폭주 식인꽃 `EatInit`(레벨이 모드를 정할 때만)·용맹한 팔라둘리스 `Stun`(벽 충돌 없음)은 계기가 없고, 나머지(폭주 식인꽃 `Eat`·팔라둘리스 `Run`·블러드보일 정예 기사단원 `Rage`·패스파인더 셋 `HeadShot`·'투석기'/'유탄포' `Normal`·용맹한 척탄병 `D2L`/`Light`·가상적: 기계 `WithArmor`·충격의 기계·“잠들지 않는 설산”)는 키트가 잇는다. 공격이 같은 모드의 계기(2026-11-20, 공식 클라에서 확인 — 프리팹 재능·버프 템플릿; 그전에는 계기를 안 읽어 잇지 않았다): 스컬슈레더 `Ignite`·W `T1`·'툼스톤' `Ignite`는 재능의 `HpRatioToggleChecker`(체력 비율 ≤ 재능 블랙보드 `hp_ratio`, 없으면 프리팹 `_maxHpRatio` — 스컬슈레더 `atkup.hp_ratio` 0.5, W 0.5, '툼스톤' 0.9)가 켜는 `switch_mode_restart_fsm` 버프로 바뀐다 — 상태 기계를 다시 시작하므로 돌던 휘두름·시전이 끊긴다(`archetypes.js lowHpMode`, 매 틱 확인이라 HP 流失도 센다). 이 검사기들은 `_toggleOnce`가 아니다(`_restoreDelay` 0 — 2026-11-20 프리팹에서 확인, `HpRatioToggleChecker.OnTick`: `_toggleOnce`면 한 번 뒤집고 그대로, 아니면 매 틱 조건대로): 적 치료로 체력이 비율 위로 돌아오면 버프가 끝나 `switch_mode_restart_fsm`의 `ON_BUFF_FINISH`(`_restoreDefault`, 재시작)로 첫 모드로 돌아가 — 돌던 휘두름·시전이 또 끊긴다 — 다시 떨어지면 또 바뀐다. 같은 검사기의 다른 버프도 그렇다: 스컬슈레더 `skulsr_t_1`의 공격력, 리벤져 `reveng_t_atkup`, '폼페이' `lslime_t_buff`(공격 속도), 래트킹 `mousek_t`(주는 피해), '어벤져' `enemy_reid_atkup`(`archetypes.js lowHpBuff`, `hpToggle`). 이 버프들은 침묵을 보지 않는다(2026-11-20, 공식 클라에서 확인 — 프리팹·`enemy_database`): 래트킹 `mousek_t`는 프리팹에서 `isSilenceable` 1이지만 래트킹이 침묵 면역(`silenceImmune`)이라 꺼질 일이 없고, 다섯 적 중 침묵 면역이 없는 리벤져의 `reveng_t_atkup`은 `isSilenceable`이 아니다(도감 줄도 모두 NORMAL). 옛 동작: 처음 비율 아래로 떨어진 때(버프는 피격 때만 — 流失로는 안 켜짐) 켜지고 영구. 재발 방지: `test/sim/enemy-mode.test.js` 「HP-ratio toggles turn off when healed above the ratio…」. W는 모드마다 `C4`가 따로라 T1의 것은 전환 때부터 처음 쿨(9초)을 기다리고 Default의 것은 멈춘다(아래 「모드가 꺼진 스킬의 쿨」; 전에는 쿨 하나가 이어졌다). 첸사·신싱은 마지막 칼날을 쓴 공격이 끝날 때(`enemy_dead_spawn[sfji]` `ON_ABILITY_FINISH`, `cnt` ≤ 0) 재시작 없이 `Default`로 — 그 공격 뒤 다음 공격이 곧바로 나간다(전에는 키트가 쿨을 직접 비웠다, 결과는 같다). 퀸투스 `G1`/`G2`는 성장(`dslily_growup[countdown]`·`dslily_growup_hp_ratio`, 재시작), 알리스테어 `S1`은 HP 절반의 `enemy_vtlionk_advance`(재시작), '단현지음'/'열관지음'은 형태 바꿈(`acdums_t_1`: `hit_times_to_switch`번째 피격, 재시작 — `bosses.js setEchoForm`), 잠수부 `Swim`은 재능 `Swim`의 `enemy_divman_swim`이 0.2초마다 깊은 물 버프(`buff_sea`)를 보고 파생 버프 `enemy_divman_switch_mode`(공격력 + `switch_mode_restart_fsm`)를 만들거나 끝낸다(양쪽 다 재시작; 전에는 0.25초마다). 살카즈 부패의 선봉/개척 선봉·'영장' `Originium`은 모드마다 재능 버프(`[switchMode][toOrig]`는 Default에, `[toDefault]`는 Originium에)가 그 모드가 붙은 때부터 0.5초마다 세 버프 — 원석 오염 칸 `buff_originum[tile]`, Originium 모드 죄악/모독의 키메라의 오라(`OrigAura`, 반경 1.2, 양쪽 지상 유닛)가 주는 `enemy_lrcmra[originum][mark]`, 이 모드에 없는 `enemy_bigstorm[mark]` — 중 하나가 있는지 보고 재시작으로 바꾼다(`special.js onOriginium`·`originiumMode`; 전에는 0.25초마다 칸만 봤다). 부패의 선봉의 마법 공격은 Originium 모드의 `Combat`(`_damageType` 마법)이라 그 모드일 때만이고(전에는 타격 때 발밑 칸으로), '영장'의 Originium 모드 선택기(`Selector_p2`)가 필드 전체에서 더 고르는 대상도 그 세 버프를 가진 지상 유닛이다. '염의 가호'는 아군 소환물로 태어날 때(`acloon_enable` `ON_BUFF_START`) 바뀌어 끊을 것이 없고, '갑주를 꿰뚫는 탄환' `Boom`은 스스로 움직이지 않게 된 때(`enemy_acstmr[check]`: 도착) `Boom` 스킬과 함께 — 키트의 도착 처리가 그것이라 그대로다. 검은 뿔의 루울 `Fail`/`Fail_stun`은 공격이 같은 모드가 아니다(2026-11-20 이어 둠, 공식 클라에서 확인 — 프리팹·버프 템플릿 `enemy_xdelk_s*`): 돌진 스킬 `skill`의 주문(`Skill_End`의 공격 이벤트)이 저지자에게 `enemy_xdelk_s`를 준다 — 공격력 × `atk_scale_s` 물리 피해, 이어 `Act46SideAvalancheForCharacterFromOutside`(오퍼레이터를 한 칸 밀고, 못 밀면 그 이벤트의 실패 상태 — 표 문구 「若无法推动则造成更多伤害并晕眩数秒」), 그리고 시전자에게 `[on]`. 밀기 노드는 그 이벤트의 환경 시스템(`env_037_act46side`)이 있을 때만 일하는데 위수 협의 레벨에는 없어, 이 모드에서는 밀기·추가 피해·기절이 모두 없다(`AlwaysNext`로 이어져 `[on]`은 늘 붙음). 시전이 끝날 때(`enemy_xdelk_s[end]`, `ON_CAST_END` — 끊겨도) `[on]`이 있으면 지우기만 하고, 없으면(주문 전에 끊김: 기절·수면·빙결·浮空·失衡, 대상이 죽음 `_interuptIfTargetDead`) 기절(`STUNNED` — 빙결·浮空은 제 플래그)·수면 중이면 `Fail_stun`(`fail_duration2` 4초), 아니면 `Fail`(`fail_duration` 5초)로 바뀐다(재시작 없음). 그 모드의 공격·저지 능력은 늘 켜진 채널(`Skill_Break`/`Stun`/`Stun_End`, 피해 없음)이라 루울이 움직일 수 있게 된 때부터 그만큼 서 있고, 채널이 끝나면 — 끝까지든 기절·빙결·浮空·失衡에 끊기든(`_ignorePalsyInterrupt`: 麻痹는 아님) — `[to0]` 재시작으로 Default로 돌아온다. 돌진 스킬은 Default 모드의 것이라 끊긴 때 다시 찬 쿨(20초)이 그동안 멈춘다(아래 「모드가 꺼진 스킬의 쿨」). 시뮬: `leaders.js kitElk`(실패 동안은 키트 버프 `ab:elkFail` 缴械·정지; 데이터의 `attackAnim.modes.Fail` 공격 기록은 쓰지 않음). 옛 동작: 충돌이 저지자에게 ×2 피해와 `fail_duration` 기절을 주었고(`ELK_FAIL_SCALE`의 가정), 끊긴 돌진은 아무 일도 없었으며, 저지자가 바뀌면 키트가 돌진을 멈췄다(공식에는 그 조건이 없음). 재발 방지: `test/content/enemies_bosses.test.js` 루울, `test/sim/unbalance.test.js` 「乌顶巨角卢鲁: a 失衡 before its clash frame…」. '갑주를 베는 검'·'갑주를 부수는 해머' `Skill`은 출격 중 이미 缴械라 잇지 않았다. 가상적: 정체는 공격 기록이 없어 잇지 않았다. 원핵의 악생자는 첫 모드에 공격이 없어, 피해를 받기 전에는 저지돼도 치지 않는다(다른 계기인 심해 껍질 장치는 이 모드에 없음).
  확인: `test/sim/enemy-mode.test.js`(위 계기들은 「HP-ratio switches…」부터 일곱 시험). 이전: 적은 모드를 몰랐고 첫 모드의 공격 하나로 쟀다. 재생·되살아남 일부만 키트가 쿨다운을 비웠다.
- **적 클립의 키 표** (2026-11-14, 공식 클라에서 확인): 적 능력의 `_animKey`(모드의 `_replaceAnimPairs`를 거친 것)는 키다. 적 프리팹 뿌리 유닛의 `_animator`(`SingleSpineAnimator` 등 `SpineAnimator`)
  `_animations` 표가 키를 모델의 클립 이름으로 바꾸고, 표에 없는 키는 아무 클립도 틀지 않는다(`SpineAnimator.GetAnimationData`가 null — 오퍼레이터 스킨의 키 표와 같은 길,
  아래 「즉발 스킬의 시전」 「클립을 키로 찾는 법」). `tools/local-extract/attack_timing.py anim_table`이 그 표로 푼 이름을 키 옆에 `clip`으로 적고(표에 없으면 `''`),
  `tools/build-data.mjs enemyClipName`이 공격(`attackAnim`)·스킬 시전(`skillCast`)을 그 클립으로 잰다. 전에는 키를 클립 이름으로 써서 능력 582개 중 35곳이 모델에 없는
  이름이었다 — 대부분은 모델의 공격 클립으로 대신해 같은 결과였고, 바뀐 것: 빅 밥 `Attack` → `Attack2`(1초 → 1.9초, 타격 0.167 → 0.733초), 평범한·노련한 죄수 첫 모드
  `Attack3`·`L` 모드 `Attack`, 스컬슈레더 막힘 공격 `Combat` → `Combat_NoPre`, 무덤지기 석상 둘 `Fly` 모드 `Attack_2`, 잠수부 `Swim` 모드 `Attack02`(새로 따로 잼),
  '단현지음'/'열관지음' `Depression` 모드 `Attack_B`(새로 따로 잼), 그리고 시전 길이가 0이던(`miss`) 스킬 다섯 — '갑주를 베는 검' `2` `Revive` 4.433초,
  양배추 씨앗 `onfire` `1to2` 0.667초, 서리를 품은 파울비스트 `switch` `Die_3` 1.667초, 가상적: 기계 둘 `SommonSquad` `A_Skill_1` 3.467초(타격 2초).
  키가 표에 없는 넷(디펜더-4·프로스트·배리어 둘)은 공격하지 않는 적이다. 채널 클립(`skillCast.chan`, 화면용)도 같은 표로 푼다: 자로, '늑대 군주' `FearCage`
  `Skill_Begin`/`_Loop`/`_End` → `A_Skill_*`, '즈자이' `ShieldBurst`·`ShieldBurstReborn`의 시작 키 `Skill_02`는 표에 없다(공식은 시작 클립을 안 틀 것이나 화면이 그 자리에 시작 이펙트를 묶어 두어 키를 그대로 둠 — 묶음 fx-F 채널 클립 줄). 화면의 공격 클립도 이 표를 따른다(2026-11-14, render.md
  「적 공격 클립은 키 표로」: 빅 밥·스컬슈레더 막힘·'단현지음' `Depression` 등 14종). 재발 방지: `test/content/enemy-clip-keys.test.js`, 화면 쪽 `test/render/enemy-attack-clip-keys.test.js`.
  표의 줄마다 있는 재생 배율 `speed`(2026-11-27, 공식 클라에서 확인)는 공격·막힘 능력의 휘두름을 클립 ÷ `speed`, 타격을 OnAttack 프레임 ÷ `speed`²로 만든다(능력이 받은 배율을 한 번 더 요청함). 더블린 불꽃 전사·가디언, 블레이드헬멧 견습 기사단원의 `Attack` 1.4 → `render.md` 「적 키 표의 재생 배율」.
  규정 2026-12-02 표의 새 적 둘(2026-12-02, 공식 클라에서 확인 — 프리팹은 EN에도 있음, `battle/enm_pfb_6`·`_15`): 우르수스 돌격자 대장(乌萨斯突击者队长) `enemy_1111_ucommd_2`의 막힘 능력 `Default/Body/Combat`은 키 `Attack_02` → 모델의 `Combat` 클립(1.167초·타격 0.6, `_maxAnimScale` 1.1)이고, `Default/Body/Attack`(`Attack_01` → `Attack`)은 투사체 `projectile_enemy_ucommd`를 쏘는 원거리다(표의 능력 문구 「<乌萨斯平民>·<斗士塔露拉>에게 원거리 무기」 — 우르수스 시민·투사 탈룰라). 그 원거리는 이 모드에서 한 번도 나가지 않는다(2026-12-02, 공식 클라에서 확인, EN·CN 프리팹 같음): 능력의 대상은 `Attack/Trigger`의 `AdvancedSelectorWithTagAndBuffKey`(`_targetSide` 2 = 상대 쪽, 반경 1.2, `_buffKey` `mark_neutral[effect]`, `_buffKeyExcluded` 0)가 고르고, 이 선택자는 그 버프가 없는 후보를 지운다 — 그런데 이 모드의 오퍼레이터·소환물·스킬 프리팹과 규정 버프 템플릿 어디에도 `mark_neutral[effect]`를 붙이는 것이 없다. 규정 오퍼레이터 탈룰라(`char_4247_oxi`, 이름이 같은 `塔露拉`)도 그 버프를 지니지 않으므로 표 문구의 「투사 탈룰라」는 본편의 다른 유닛이고, 이 모드의 돌격자 대장은 막혔을 때의 `Combat`으로만 친다 — 표의 `applyWay` MELEE·사거리 0대로 막힘 능력만 쓰는 시뮬이 공식과 같다(원거리를 탈룰라에게 쏘게 하면 안 됨). 데이터의 투사체도 그 막힘 능력의 것이다(2026-12-17, 공식 클라에서 확인 — 두 적의 `Body/Combat`에 `_projectileKey`가 없다): 근접 적의 `proj`는 휘두름을 재는 능력(`tools/build-data.mjs swingSlot` — 공격 시각과 같은 `meleePick`)의 탄이라, 돌격자 대장·신생 혈족(`enemy_1360_dfello`, 아래 「규정 적·보스」)은 `proj`가 없고 타격 때 맞는다. 전에는 빌드가 늘 `Attack`의 탄을 골라 신생 혈족이 `projectile_enemy_dfello`를 `Combat` 클립의 총구 자세와 함께 지녔고(시뮬은 사거리 0이라 쏘지 않음 — golden 그대로), `enemy_projectiles.py --season-new`가 더한 돌격자 대장 행은 `Combat`의 총구 자세를 찾다 빌드를 멈췄다. 재발 방지: 원인 제거 — `enemyProjectiles`가 `swingSlot`을 읽음; `test/seasons-act3-enemies.test.js`(두 적에 `proj` 없음). 저지 무게는 프리팹 `_blockVolume` 2다(EN·CN 같음, 능력 문구 「只能被阻挡数大于等于2的单位阻挡」) — 표 blockCnt는 1이고, 데이터 `blockVolume`이 프리팹 값을 싣는다(「누가 막나」 저지 무게; 저지 수가 2 남은 오퍼레이터만 막고 저지 수 1은 못 막음. 2026-12-02까지는 키트 `plain`으로 표의 1을 써 저지 수 1도 막았다 — golden act3-roster 015·057 이동). 연합정부군 군견 pro(联合政府军犬pro) `enemy_1401_pogpro_2`의 막힘 능력은 `Attack` 클립(1.067초·타격 0.467, 상한 1, `_interruptAbilityOnDetach` 1). `attack_timing.py --season-new`가 두 행만 더했고, 그 전에는 행이 없어 둘 다 모델의 공격 클립·상한 1로 쳤다(돌격자 대장은 `Attack` 타격 0.567 — golden act3-roster 015·057 이동). 화면의 공격 클립도 `node tools/fetch-assets.mjs --offline --add-only`가 키 표대로 `Combat`으로 바꿨다(`data/assets.json`, render.md 「적 공격 클립은 키 표로」). 재발 방지: `test/seasons-act3-enemies.test.js`(두 적의 `attackAnim` 고정, 돌격자 대장의 저지 무게 2), 화면 쪽 `test/render/enemy-attack-clip-keys.test.js`.
  원거리 적의 저지 공격(2026-12-17, 공식 클라에서 확인): 막히지 않았을 때 쏘는 `Attack`과 따로 막힘 능력 `Combat`을 지닌 원거리 적(`attackAnim.combat`, `ai.js syncCombat`)은 막히면 `Combat`으로만 친다 — 적의 COMBAT 상태는 `CombatWrapper.PickCombatAbility`로 `_combat` 능력만 시전한다. 그 `Combat`에 `_projectileKey`가 없는 적은 타격 때 곧바로 맞힌다(탄 없음, `isProjectile` 거짓): 은신 석궁병(`enemy_1019_jshoot`·`_2`)·은신 캐스터(`enemy_1023_jmage`)·살카즈 부패의 전차(`enemy_1272_nhtank`·`_2`)·스컬슈레더(`enemy_1500_skulsr`, 두 모드)·'버림받은 자'(`enemy_2005_axetro`)·'툼스톤'(`enemy_2008_flking`, 두 모드 — `Combat` 아래 `Combat1`·`Combat2`도 탄 없음)·'제국의 갑옷'(`enemy_10027_vtsk`), 규정 시즌 패스파인더 스나이퍼(`enemy_1213_mtrsnp` 기본 모드 — `HeadShot` 모드는 `_combat`이 `Attack`을 가리켜 막혀도 쏜다)·포트브레이커(`enemy_10123_uareap`), 모두 적(프리팹 `Body/Combat`의 필드로 확인 — EN 프리팹). 데이터는 그 모드의 탄에 `combat: 1`(오퍼레이터 `shot.combat`와 같은 뜻)을 싣고(`tools/build-data.mjs enemyProjectiles` `combatOf` — 추출 기록에 `attack`의 탄은 있고 `combat`의 탄이 없을 때; `Combat`이 다른 탄을 쏘면 빌드가 멈춤), `ai.js enemyShot`이 `atkCombat`인 동안 탄 없음(null)을 낸다 — 'atk' 사건 종류도 'none'이라 화면도 탄을 그리지 않는다. 막힘 능력 기록의 총구 자세도 빠진다(`mount-poses.mjs enemyShotPoses`). 전에는 데이터가 `Attack`의 탄만 실어, 막혀서 `Combat`으로 칠 때도 사건이 'enemy'였고 저지자와 0.75칸보다 멀면 `Attack`의 탄을 날렸다(`isProjectile` 참). '거대하고 못생긴 것'(`enemy_1512_mcmstr`, 적)도 같다 — 데이터 사거리는 0이지만 키트가 원거리 2.5칸을 주고(`content/enemies/leaders.js kitUglyThing`) 막히면 근접으로 친다(`Attack_1`, 탄 없음). 재발 방지: 원인 제거 — `enemyProjectiles`가 추출 기록의 `combat`을 읽음; `test/sim/enemy-blocked-combat-shot.test.js`.
  행이 없던 적 21종(2026-12-10, 공식 클라에서 확인 — `attack_timing.py` 전체 실행이 더함): 데이터에 있는데 행이 없던 적은 테스트용 기동 장갑(`enemy_1254_lypa_2`, 저지 능력 `Attack_A` 상한 1 — 어느 모드에도 안 나옴) 말고는 모두 첫 모드에 공격·저지 능력이 없다(`Unit.hasAttack` 거짓, 행은 `roles`만): 문진 무리 13(목제 인장 `enemy_1196_msfyin` … 구리 등잔 `enemy_1210_msfden`·`_2`, 이미 행이 있던 홍목 문진 `enemy_1202_msfzhi_2` 말고), 미장착 칼날·방호 조끼·충격식 아츠 유닛(`enemy_10028_vtswd`·`10029_vtshld`·`10030_vtwand`), 축제 풍선(`enemy_10040_cnvbln`), 딩페이(`enemy_10054_cjhot`), 블러드 앰버(`enemy_1367_dseed`), “모의 보물”(`enemy_9038_achest`). 시뮬도 이들을 휘두르게 하지 않는다 — 모두 `applyWay` NONE이라 `dmgType` `none`(`simdata.js`)이고 `battle/spawns.js`가 `profile.noAttack`을 켠다; 딩페이의 주기 피해는 키트 펄스(`content/enemies/dot.js`)다. 행이 생겨도 데이터는 테스트용 기동 장갑의 `attackAnim.max` 1(없으면 1로 읽음, `ai.js`)만 더해지고 golden은 그대로다. 화면 쪽 → render.md 「적 공격 클립은 키 표로」 대기·걷기·쓰러짐.
  **스킬 시전도 끊긴다**(2026-11-14, 공식 클라에서 확인): `AttackWrapper.Cast`는 시전한 능력(스킬을 골랐으면 그 스킬의 능력)을 돌려주고 공격 상태가 그것을
  `attackAbilityCasted`로 둔다(`AttackState.OnEnter`). 그래서 상태 기계를 다시 시작하는 전환(`_restartFSM`)은 시전 중인 적 스킬도 끊는다 — 끊긴 시전(`interruptEnemyCast`)이라 서 있던 것이
  풀리고 스킬 쿨이 그때 다시 돈다(`ai.js enemyMode`). 재시작이 없는 전환은 옛 모드에 딸린 스킬만 뗀다. 스킬이 어느 모드의 것인지는 데이터에 없어 키트가
  끊는다(축제 재즈 연주가, 아래 「투사체 채널 스킬」). 지금 golden의 키트 중 스킬 시전 중에 재시작 전환을 부르는 것은 없다(이 규칙으로 움직인 시나리오 없음).
- 아직 공식과 다른 것: 르무엔 S2의 `_interuptIfTargetDead` 1 — 모델 안 함. `_timeMode` 1·2(오퍼 9개, 적 7개)도 공격 간격으로 계산. `_escapeTime` = 대상이 없어진 뒤 공격 자세(Attack 상태)에 머무는 시간 — `AttackState.<_StartAttack>b__5_0`이 `fixedPlayTime + escapeTime`을
  적고 `_NextAttackOrExit`는 대상이 없으면 그 뒤에야 IDLE로; 다음 공격 조건(대상·쿨다운)은 같고, 시뮬은 아래 「첫 공격 begin」의 첫 공격 판정에만 쓴다(그 능력만 `esc`), 스킬 쪽
  `BasicSkill.get_escapeTime`은 `_useEscapeTime`이 1인 스킬만 — 우리 풀 296개에 없음. 소환물(token)은 데이터가
  없어 휘두름 시작에 바로 타격.
- 테스트: `test/sim/attack-timing.test.js`(오퍼레이터·데이터), `test/sim/feedback5-enemy-swing.test.js`(적: 끊김·헛휘두름·재선택·麻痹), `test/render/attack-swing.test.js`.
  일반 공격 시각이 바뀌어 golden 전부가 움직이고, 첫 공격·스킬 공격 시각을 같은 틱으로 보던 키트 테스트를 「타격까지 기다림」으로 고쳤다.
- **첫 공격 begin** (2026-10-14, 관리자 결정 「첫 공격 begin의 타격 지연을 공식대로」): 공격 능력 옆에 `ThreePartOneshotAnimation`이 있으면 그것이 클립을 틀고
  속도를 정한다 — `UpdatePlaybackSpeed`가 `InitAnimation`의 속도를 능력에 넘기고(참 반환), `InitAnimation`은 배율 = 공격 간격 ÷ (begin(첫 공격일
  때만, `_onlyPlayBeginAnimWhenFirstAttack`) + oneshot + end)를 **그 컴포넌트의** `_minAnimScale`·`_maxAnimScale`(−1 = 제한 없음)로 자른다. `DoPlayAnimation`이
  begin → oneshot 순으로 틀고 타격은 oneshot의 OnAttack을 기다리므로 첫 공격의 타격 = (begin + OnAttack) × 배율. 능력 자체엔 클립이 없어(`_animKey` 빈칸) 휘두름 길이는
  공격 간격 그대로(`AbstractAnimatedAbility.UpdatePlaybackSpeed`의 m_attackTime). 「첫 공격」 = 공격 상태에 들어간 뒤 첫 휘두름: `AttackState.OnEnter`·
  `CombatState.OnEnter`가 firstAttack 참으로, `_NextAttackOrExit`·`_NextCombatOrExit(false)`는 거짓으로 시전(`AbilityStandard.set_firstAttack`).
  시뮬(`ai.js` `attackTiming`·`endSpell`, 유닛 `atkSpell`): 공격(1)·저지(2) 상태가 바뀐 첫 휘두름, 또는 대상 없는 공격 판정이 지난 휘두름 끝 + `_escapeTime` 뒤에 온 뒤의
  첫 휘두름, 기절·缴械·공격 불가·Skill 상태·퇴각 뒤의 첫 휘두름. 'swing' 이벤트 8번째 칸 1 = begin을 붙인 휘두름(렌더가 begin 클립을 앞에 붙임, `render.md`
  「Spine 클립 커버리지」 C), 2 = begin 없는 첫 공격(2026-11-17, 렌더가 시전 이펙트의 `_delayIfFirstAttack`에 씀 — `fx.md` 「시전 이펙트 시점·붙는 대상」 ①).
  **저지 상태는 들어갈 때 준비돼 있어야 첫 공격**(2026-11-18, 2026-11-17 공식 클라에서 확인): `CombatState.OnEnter`는 전투 능력이 `isReady`일 때만 그 자리에서
  firstAttack 참으로 시전하고, 아니면 아무것도 안 해 다음 공격이 `OnTick`의 `_NextCombatOrExit(false)`다 — 쿨다운 중에 저지 상태로 들어간 첫 휘두름은 첫 공격이
  아니다. IDLE에서 COMBAT으로는 준비와 상관없이 넘어가므로 기절·스킬 상태·배치에서 돌아와 다시 들어갈 때도 같다. `AttackState` 쪽은 시전이 실패하면 IDLE로
  돌아가 다시 들어오므로 늘 첫 공격이다. 저지 상태가 있는 것은 저지 능력(`_combat`)이 있는 모드뿐이다(위 「한 모드의 공격·저지 능력」, `attackAnim…combat`).
  그 밖의 오퍼레이터는 저지한 적도 공격 상태에서 치므로, 주 대상이 저지한 적으로 바뀌어도 새 첫 공격이 아니다('swing' 7번째 칸은 그대로 1 — 렌더의 저지 클립).
  시뮬: `ai.js updateAlly`가 상태를 `u.atkCombat`(2)·아니면 1로 세고, 저지 상태에 든 틱에 쿨다운이나 휘두름이 남아 있으면 그 상태의 첫 공격을 쓴 것으로 둔다.
  전에는 상태가 바뀐 첫 휘두름을 모두 첫 공격으로 셌고, 저지 능력 없는 오퍼레이터도 저지한 적을 치기 시작하면 첫 공격(begin 클립·`_delayIfFirstAttack`)이었다
  (golden 43개 시나리오가 움직임). 재발 방지: `test/sim/attack-timing.test.js` 「a combat state entered with the combat ability ready」·「a unit without a combat ability」.
  데이터 `attackAnim.begin`(begin 클립 초 — 키가 골격에 없으면 렌더 역할의 begin: 텍사스 `Attack_Start`)·`esc`.
  해당 모드(EN 클라 전수 + CN 켈시 에스페란타): 텍사스·엑시아 더 뉴 커버넌트·실버애쉬 더 레인프로스트·리스캄·백파이프·인포서·르무엔·산크타 믹사파라토·
  스노우헌터·비질·인사이더·켈시 에스페란타 Default, 스카디 Default·S2·S3, 르무엔 S2, 送葬人 S2 — begin 0.033~0.667 s. 같은 컴포넌트의 상한으로 바뀐 것:
  실버애쉬 더 레인프로스트 Default 1, 리스캄 Default 2, 르무엔 S2 1(공격 능력의 −1이던 것), 백파이프·비질 Default·비질 S3 −1(1이던 것).
  쿨다운이 남은 채 상태에 들어가도 첫 휘두름은 첫 공격이다(2026-10-31 공식 클라에서 확인 — 시뮬과 같음): `AttackState.OnEnter`는 `attackTrigger.isReadyToTrig`이면
  `_StartAttack(true)`를 부르고, `AbilityStandard.CastToTarget`은 `isReady`가 아니면 거짓 → `OnEnter`가 IDLE로 바꾼다. `IdleState.OnTick`은 쿨다운을 보지 않고
  `_SearchAttackTarget`이 참이면 다시 ATTACK으로 → 쿨다운이 끝날 때까지 들어갈 때마다 `firstAttack` 참으로 시도하고, 처음 성공한 시전이 첫 공격이 된다.
  `_minAnimScale` −1(상한 없는 아래쪽)은 안 옮김(전원 −1, 0.1 아래로 갈 간격 없음). 스노우헌터 장전 중 공격(`ReloadAttack` begin `Reload_Break`)도 같은 0.167 s.
  golden 전부가 움직였다(위 오퍼레이터의 첫 타격이 수십~수백 ms 늦어짐 + 'swing' 칸).

### 사냥꾼 장전 (2026-11-05, 공식 클라에서 확인)

사냥꾼(`hunter`, 지금 명단에는 스노우헌터 `char_4211_snhunt`만)의 공격 묶음은 `AbilitySelectableGroup`으로 `Attack` → `ReloadAttack` → `Reload` 차례이고, 묶음이 준비될 때 `HunterBulletTrigger`를 처음 통과한 자식이 시전된다. 대상이 있고 탄이 있으면 공격한다. 그 밖에 탄이 덜 찼으면 `Reload`(`ReloadAnimatedAbility`, 대상 없이 시전)다. 표 문구 「不攻击时」와 같다.

- 주기: `_CalculateCooldown` = 표의 기본 공격 시간(`baseAttackTime`) + 특성 능력 블랙보드 `reload_interval`(없으면 0), 공속 100으로 계산. 공속 버프와 무관하다. 스노우헌터는 1.6초.
- 탄이 드는 때: `snhunt_tr_add`가 ON_SPELL_END에 붙고 `Reload_Loop`에는 `OnAttack`이 없으므로 대기 상한인 주기 끝이다. 시전마다 1발.
- 시전 중 나타난 대상은 그 시전이 끝난 뒤 공격한다(묶음의 쿨다운이 자식 쿨다운을 따름, `_updateCooldownBySubAbilityCooldownDuringCasting`).
- 기절·스킬 시전이 끊으면 그 탄은 없고 쿨다운은 그대로 돈다(`Ability.InterruptIfNot`).
- 탄이 0이고 대상이 있으면 장전 → 공격이 번갈아 나서 공격 빈도가 절반이 된다. 전에는 공격 사이에도 장전해 간격이 1초 넘으면 탄이 거의 줄지 않았다.
- 장전은 ATTACK 상태의 시전이다(2026-12-13, 공식 클라에서 확인 — `snhunt_attack[reset_flag]`이 `CheckUnitInAttackState`로 장전 뒤 상태를 봄, 묶음 트리거가 세 자식의 OR). 그래서 장전하는 동안 범위 칸 없는 DEFAULT 스킬의 자동 시전(「스킬 범위 발동」)이 돌고, 탄이 0이고 적이 있을 때 S2가 0.2초 패스로 시전된다. 엔진: 장전은 `ai.js startTurn`의 차례(프로필 `noTargetTurn` — 공격이 대상이나 탄이 없어 못 나갈 때), 길이는 주기 그대로(`time`, 공격 간격이 아님), 묶음 쿨다운은 장전 것(`reloadCd`). 타격이 곧 시전 끝인 차례(장전, 토가와 사키코의 적 없는 지속 공격 음표)는 그 틱에 다음 판정이 이어서 돈다 — 연속 장전 간격은 정확히 주기, 사키코 음표 간격은 정확히 공격 간격(전에는 한 틱씩 늦음). 일반 휘두름은 그대로다. 전에는 직군 `tick` 훅이 따로 장전해 공격 상태가 아니었고, 키트 `op-snhunt.js`가 매 틱 S2를 대신 켰다(0.2초 패스·패스 뒤 막힘 무시).
- 장전 뒤 공격은 첫 공격이다: 묶음의 `_firstAttackIfAbilityChanged`가 켜져 있어 직전 자식과 다른 자식이면 첫 공격(`AbilitySelectableGroup._IsFirstAttack`, 공식 클라에서 확인 2026-12-13). 장전 뒤에는 `ReloadAttack`(시작 `Reload_Break`, `Attack_Begin`과 같은 0.167초)이 나간다. 엔진: 차례의 `first` → `ai.js` `atkChanged`.

`server/sim/professions.js` `installHunter`, `test/sim/hunter-reload.test.js`. 스노우헌터가 약해지는 쪽의 변경이다. [화면 미확인] 재발 방지: `test/sim/hunter-reload.test.js`.

## 오퍼레이터 키트 — 공식 클라·프리팹대로 (2026-10-10, 관리자 결정 「동작 변경 모두 공식이랑 동일하게」)
근거: EN 클라(2026-08) 프리팹 값과 공식 클라(레포에는 클래스·메서드 이름만). 켜진 Lua 핫픽스(`DefinedFix.lua` en_US·zh_CN)에 아래 메서드 없음.
- **跃跃(케이퍼, `char_4100_caper`) S2 乐趣加倍** (`op-caper.js`): 공격마다 부메랑 `cnt`개 — 공격의 것(`projectile_chr_caper_s2`) 하나와,
  0.1 s 간격으로 같은 대상에 `cnt − 1`개 더(charpack `Modes/S2/Body/Attack` `_additionalTimes` 1, `_triggerDelta` 0.1, `_additionalProjectile`
  `projectile_chr_caper_s2_1` = `_inverseParacurve` 반대쪽 호). 각 1타(`_hitNumType` LIMITED, `_maxHitNum` 1), 각자 돌아오고, 다 돌아와야 다음 공격.
  총 spell 수 = 1 + `_additionalTimes`, 사이 `_triggerDelta`(공식 클라 `MultiRangedAttack.CheckAnotherSpell`: `spellCnt > _additionalTimes`면 끝).
  추가 부메랑은 같은 시전의 다음 spell이라 같은 대상(`_selectTargetTiming` 0)이고, 그때 죽은 대상에는 안 던짐(공식 클라 `AbilityStandard._DoCast`
  → `CheckAnotherSpell` → `OnWaitForTriggerDelta` → `OnSpellStart` → `DoCastOnTargets`는 살아 있는 대상만). 기절·퇴장 중이면 안 던짐 [추정: 상태 전환이 능력을 끊음].
  같은 공격(attackId)이다. 그 전(~2026-10-10): 부메랑 하나가 `cnt`타를 싣고 함께 날았다. 엔진은 `ai.js throwBoomerang`을 export만 했다(키트가 부름).
  화면: 두 번째 부메랑은 fx `caperBoomerang2` { id, tgt, n } — 아직 그리지 않음(`kinds.js` 'none'; 공격 'atk'의 부메랑만 보임). 풀의 回环射手는 跃跃뿐
  (`data/chess.json` loopshooter). 테스트 `test/content/kits_t1t2.test.js` 「1_09」.
- **缄默德克萨斯(텍사스 디 오메르토사, `char_1028_texas2`) S3 剑雨滂沱** (`op-texas2.js`): 프리팹 `skchr_texas2_3`은 `AbilitySequenceGroup`
  (1Frame → AppearSwordRain → ModeWithSwordRain; 앞 능력이 끝나야 다음 — 공식 클라 `AbilitySequenceGroup._OnSubAbilityFinished` → `_MoveToNextActiveAbility`).
  배치 폭발 AppearSwordRain: `_preDelay` 0.6 s 뒤, 0.2 s 간격 2타(`_additionalTimes` 1, `_triggerDelta` 0.2), 타마다 대상 다시 고름(`_selectTargetTiming` 1)·
  기절(`_activeBuffs` stun). 그다음 ModeWithSwordRain이 검우 버프 `texas2_s_3[sword]`(`triggerability_tick_trigger`, `firstTriggerInterval` 0.4,
  `triggerInterval` 1, 수명 `duration`)를 붙인다 — AppearSwordRain의 시전(1 s, 둘째 타 뒤 후딜 0.2 s 포함 — 「오퍼레이터 스킬 발동 시점 묶음 C」)이 끝난 뒤 →
  첫 검우는 배치 1.5 s(아래 1Frame·버프 한 프레임 포함), 그 뒤 1 s마다. 검우 대상은 그 순간 고르고(EmitSword
  `_selectTargetTiming` 1, `max_target`), 검은 `_randomDelayToBorn` 0–0.3 s(전투 난수 `battle.rng`; 클라 `Projectile._InitInline`은 0–최댓값 균등 지연 뒤 투사체를 탄생시킴, 난수는
  `randomTrivial`) 뒤에 생기고(이펙트 `'swordRain'`은 이때), 0.1초 뒤 수명이 끝나며 그 대상을 친다(2026-12-25, 공식 클라에서 확인: `projectile_chr_texas2_s3_sword_rain`의 `_lifeTime` 0.1·
  `_alwaysHitTraceTargetInTheEnd` — `Projectile.OnTick` → `StopMe` → `OnProjectileStop`; 전: 생길 때 피해·기절). 이미 떨어지기 시작한 검은 재시전하거나 그녀가 떠나도 그대로 떨어진다(`_stopWhenSourceInvalid` 없음; 전: 지움).
  패시브 길이: 검우 버프부터 `duration` → 스킬 지속 = `duration` + 1 s + 한 프레임(`texas2_s_3`·`[sword]` 버프(수명 `duration`)를 마지막 단계가 붙임) —
  검우 횟수는 그대로 `duration`번. **1Frame 단계는 두 프레임이다**(2026-12-25, 공식 클라에서 확인: 클립도 쿨다운도 없는 능력도 주문 앞(`WaitForNextEvent`)과 뒤(`EasyToStartAbility.OnWaitForPostDelay`)에 max(1, round(시간 ÷ 프레임)) 프레임씩 기다린다) — 배치 폭발은 배치 0.667·0.867 s, 검우 버프는 폭발 시전이 끝나고 한 프레임 뒤(`ActiveBuffAbility`의 주문), 배치 1.1 s에 붙는다. `_preDelay` 0.6 s는 공속 배율을 받지 않는다(`AbstractAnimatedAbility.UpdatePlaybackSpeed`: 클립이 없으면 배율 1). 전: 0.6·0.8 s, 첫 검우 1.4 s. 첫 처치 재시전(德克萨斯传统)은 남은 배치 타와 검우를 지우고
  새로 시작한다(배치 폭발 시전 1 s 안의 처치는 재시전 없음 — 「오퍼레이터 스킬 발동 시점 묶음 C」). 그 전: 배치 2타 동시, 첫 검우 1 s(배치 기준), 검 동시; 2026-10-29까지는 첫 검우 1.2 s·지속 + 0.8 s(능력이 마지막 타에서 끝난다고 봄).
  S2 阵雨连绵(같은 꼴 1Frame → `Damage` → `Duration`): 폭발은 1Frame 두 프레임 + `Damage` `_preDelay` 0.167 s 뒤(배치 7프레임, 전: 6프레임), `Duration`(`texas2_s_2`)은 `Damage` 시전 1 s 뒤부터
  `duration` → 스킬 지속 `duration` + 1 s + 한 프레임(전: `duration`); 공격력·공격 모드(`texas2_s_2[atk]`, 스킬 루트 `switch_mode_restart_fsm`)는 스킬 내내.
  S2 폭발의 대상(2026-12-25, 공식 클라에서 확인): 지상 적만이고(`_targetMotion` 1 WALK_ONLY; 전: 공중도), `Damage`가 시전될 때(배치 두 프레임 뒤) 고른 적이 0.167초 뒤 살아 있으면 범위를 나갔어도 맞는다(`_selectTargetTiming` 0; 전: 맞는 순간에 고름).
  저항 감소 `texas_2[debuff]`는 피해보다 먼저 붙어 그 폭발에도 든다(`_activeBuffs`, FINAL_SCALER). 텍사스마다 하나씩이라 둘이면 곱해진다(`independentCharacterSource`; 전: 같은 이름이라 하나만). [화면 미확인]
  S1은 버프 능력 하나라 시전부터 `duration`(그대로). 테스트 `test/content/kits_t4.test.js`·`kits_alt_t4.test.js` 「缄默德克萨斯」.
- **歌蕾蒂娅 S3 缺水的碎漩狂舞 중 일반 공격 없음** (2026-10-14, 관리자 결정 「S3 중에는 일반 공격을 하지 않는다」; charpack `skchr_glady_3` `_switchToState` 1 =
  Skill 상태): 스킬 내내 `noAttack`(`op-glady.js`), 모델은 `Skill_3_Chant`로 쉰다. 그 전엔 S3 중에도 평소 `Attack`으로 공격했다. 테스트
  `kits_alt_t4.test.js` 「歌蕾蒂娅 S3」.
- **글래디아 S3 시작 순서** (2026-10-29, 공식 클라 + 관리자가 공식 게임에서 확인): 스킬 능력은 순차 묶음(`AbilitySequenceGroup`) [`FinalAttack` → `Chant` →
  `SwitchMode` → `FinalAttack`] — 시작은 첫 능동(ACTIVE) 자식부터(`_MoveToNextActiveAbility`), 하나가 끝나면 다음. `FinalAttack`은 클립 없는 끌어당김 공격
  (투사체 `projectile_chr_glady_s3_3`: 지점에 붙는 두 단계 끌어당김, 수명 1.3초; 대상 출처 INPUT_POINT)이라 Spine `OnAttack` 이벤트를 기다리고(`EasyToStartAbility`
  선딜, 최대 시전 시간), 투사체가 끝난 뒤 애니 끝 이벤트를 최대 1초(`_minPostDelayWhenProjectileInvalid`) 더 기다린다. `Chant`(`Skill_3_Startup`)가 시작하자마자
  회오리 본체 `ChantAttack1`·`ChantAttack2`를 시전한다. 묶음 끝의 `FinalAttack`이 끝의 捕网.
  관리자 관찰: S3를 켜면 아주 약간 뒤 회오리가 생기면서 범위 주변 적을 끌어당긴다 — 끌어당김이 먼저. 첫 `FinalAttack`은 기다리지 않는다
  (2026-12-04, 공식 클라에서 확인): 그 능력은 `RangedAttackWithDoubleConfirm`이라 첫 호출(`CastToTarget`, `m_hasFirstConfirm` 거짓)은 대상의 자리만 기억하고
  바로 끝 콜백을 부른다 — 시전·클립·투사체가 없고, 공격 속도와도 상관없다. 두 번째(묶음 끝)가 `_useCachedPositionForced`로 그 자리에 시전하고 기억을 지운다.
  **회오리는 시전 3프레임(0.1초) 뒤, 첫 맥동은 그때 바로**(2026-12-04, 공식 클라에서 확인): 자동 시전은 전투 코루틴 차례에 돈다(「스킬 범위 발동」). `Chant`
  (`AnimatedActionToOwnerAbility`, `_timeMode` 1·`_waitForAttackEvent` 0·`_preDelay` 0)는 `WaitForFixedSeconds(0)` = 한 프레임 뒤 주문에서 `ChantAttack1`·`2`를
  바로 시전하고(`TriggerAbility` `_castDirectly`), 둘(`RangedAttack`, `_preDelay` 0)도 한 프레임 뒤 투사체를 낸다 — 그 프레임에 생긴 투사체는 다음 프레임에 처음
  돌고, `AttachToTarget` `_immediatelyReach`라 거기서 닿는다: `projectile_chr_glady_s3_1`(`LassoProjectile`, 묶기)·`_s3_2`(`LaserProjectile` +
  `VortexMultiHitBehaviour`, 회오리). 회오리의 타격 타이머는 첫 주기를 기다리지 않아(`_waitFirstPeriod` 없음 → `PeriodicTimer.Reset` 남은 시간 0) 닿은 그 틱에
  첫 타격 — 피해(`SelectorHitBehaviour.DealHitTarget` → `Projectile.DealHitTarget`)와 중심으로 0.5초 끌어당김(`_DoPull`, `_pullDuration`)·`_castEffect` —,
  그 뒤 `interval`마다. 관찰의 「약간 뒤 끌어당김」이 이 첫 타격이다. sim: 시전 3틱 뒤 회오리(묶기·회오리 fx·감속)와 첫 맥동(피해 + 끌어당김), 그 뒤 맥동 간격마다
  (`op-glady.js` `TORNADO_DELAY`·`strike`). 전에는 0.3초 뒤 피해 없는 끌어당김 한 번, 피해는 그 1.5초 뒤부터(스킬 하나에 맥동 피해 한 번 적었음).
  **끝의 捕网은 시전 때 대상 자리에**(2026-12-04, 공식 클라에서 확인): 두 번째 `FinalAttack`은 대상 없이 `AbilityStandard.CastToTarget(null)` → `_allowNoTarget`이라
  `CastDirectly`, 그 입력 자리는 가상 `GetCastDirectlyMapPosition` = 기억한 자리(`m_cachedPosition`)다. sim: 捕网은 회오리 중심이 아니라 시전 때 대상 자리(`net`)
  둘레 반경 1(그 사이 대상이 걸으면 둘이 다르다). **捕网이 당기는 적·자리·끝 버프**(2026-12-06, 공식 클라에서 확인): 선택자(r 1, `_maxNum` 3)에
  `_limitTargetNum`이 없어 `AdvancedSelector.SetData`가 최대 수를 128로 둔다 — 반경 안 적 모두(sim 그대로), 적마다 `NetCatcherProjectile` 하나(대상 하나에 붙는 `LinkProjectile`). 투사체는
  첫 단계 `_firstPartTime` 0.3초 동안 적을 捕网 자리로, 둘째 단계 `_secondPartTime` 1초 동안 그녀 앞 `_secondPullSourceOffset` 0.5 + 전투 난수
  0~`_maxRandomOffset` 0.3칸(`OnInit`, 투사체마다 한 번) 자리로 당기고(`_DoPull`: 힘 = `CalculatePullForce(_pullForceLevel(블랙보드 attack@force) + 주인
  baseForceLevel, 무게)`, 힘 등급 − 무게 ≤ −2면 그 단계 시간 절반), 그 자리 0.05 안에 들거나 그녀의 저지 범위 안에 들면(`CheckTargetWithinBlockRange`) 멈춘다
  (`_stopAfterSecondPulledBack`). sim: `Battle.netToFront`, 울피아누스 S1 닻도 같음(첫 단계 0초, 둘째 1.3초) — 「끌어당김은 시간에 걸친다」(2026-12-11; 전: 한 번에 옮김). 끝 버프 `_extraBuffsInTheEnd`는 `loadFromDB`라 버프 표 행 `sluggish`(停顿, 이동 속도
  −80 %, 기절 플래그 없음 — `BuffData.EnsureBuffData`가 행으로 바꿈)이고 그 길이 키가 스킬 블랙보드에 없어 `Buff.FetchDuration`이 `lifeTime` 0을 준다 —
  0초라 sim에 넣지 않음. 재발 방지: `test/content/kits_t4.test.js` 「歌蕾蒂娅 S3: the closing 捕网 pulls to 0.5 + random 0–0.3 tiles …」.
  **공격할 수 없으면 끝의 捕网·쉬는 시간이 없다**: 두 번째 호출은 `_checkCanUseAbilityFlag`라 주인
  `canUseAtkOrCbt`가 거짓이면(기절·빙결·부양·마비·수면, 缴械 — `Entity.get_canUseAtkOrCbt`) 시전 없이 끝 콜백 — sim: 스킬 시간 끝에 `canUseAttack`
  (`shared/funnel.js`)이 거짓이면 쉬지 않고 捕网도 없다. 전에는 缴械 때도 던지고 2.667초 쉬었다. 테스트 `kits_t4.test.js` 「歌蕾蒂娅 S3」(시전 3프레임,
  捕网 자리, 缴械). 조사 기록은 관리자 노트.
  **회오리의 감속은 맥동이 붙이는 1.5초 버프**(2026-12-26, 공식 클라에서 확인): `ChantAttack2`의 `_activeBuffs` `glady_s_3[slow]`(`durationKey` interval)라
  맞을 때만 붙고, 원을 나가도 남은 시간 동안 이어진다 — `_detachBuffsWhenTargetLeave`는 `SelectorHitBehaviour`가 나간 것을 알리지 않아 듣지 않는다. 회오리가
  멈추면 떨어지고(`_detachAllBuffsWhenStopped`), 그녀가 필드를 떠나면 두 투사체가 멈춰 감속과 묶기가 같이 끝난다.
  재발 방지: `test/content/kits_t4.test.js` 「歌蕾蒂娅 S3: the slow comes with each hit …」.
- **글래디아 S3는 범위 안에 고를 적이 있어야 켜진다** (2026-11-16, 공식 클라에서 확인 — 관리자 제보: 등 뒤에서 막은 적에게 S3가 켜져 이펙트가 없고, 은신 장판 맵에서 피해가 없음):
  자동 조작은 발동 규칙(DEFAULT)과 별도로 `CastSkill.get_canCastCheck`를 묻는데, 스킬 프리팹 `skchr_glady_3`의 `_trigger`(`ChantAttack1`의 선택자: `SelectorTrigger`
  `_minTargetNum` 1, 지금 범위 상자, 적·지상과 공중)가 대상을 못 찾으면 거짓이다. 그래서 범위 밖에서 막은 적만 있으면 켜지지 않고 그 적을 일반 공격한다. 전에는
  막은 적 조건만으로 켜져 대상 없이 8초 동안 회오리·피해·일반 공격이 모두 없었다. sim: 처음엔 키트 `castCheck`로 넣었고, 2026-11-17부터 모든 스킬 프리팹의
  `_trigger`를 추출해 엔진이 찾는다(「스킬 범위 발동」 끝의 「스킬 프리팹의 대상 트리거」). 재발 방지: `test/sim/glady-s3-cast-check.test.js`.
- **산크타 믹사파라토 S3 반격 대상** (2026-11-16, 공식 클라에서 확인 — 관리자 제보: 뒤에서 막은 적이 때리면 탄만 줄고 반격 피해가 없음): 반격 `S3Attack`·`S3Attack_Zero`의
  선택자는 `BlockedOrAdvancedSelector`다. 자신이 막은 적(`Character.blockedEnemies`)을 범위와 상관없이 먼저 `max_target`(3)까지 넣고, 남는 자리만 범위 안 적으로 채운다.
  그래서 등 뒤에서 막은 공격자도 반격을 맞는다. 전에는 범위(3-13) 안 적만 골라 그런 공격자에게는 「대상 없는 반격」으로 탄만 썼다. sim: 키트 반격이 `blockedTargets`
  다음에 범위 안 적(때린 적 먼저). 재발 방지: `test/sim/rmixer-s3-counter-blocked.test.js`.
- **민트(오퍼레이터, `char_388_mint`) S2 「커뮬레이티브 볼텍스」(`skchr_mint_2`)는 `duration` − 4/3초에 끝나고, 끝 폭발은 그 0.6초 뒤 고정 범위 `x-1`** (2026-10-29,
  공식 클라 — 스킬 프리팹·버프 템플릿 + 함수): 스킬 루트의 세 단계 애니(`ThreePartChannelingAnimation`: `Skill_2_Begin` 0.5초 → `Skill_2_Loop` → `Skill_2_End` 4/3초)는
  능력 시간 안에 다 들어가고(`UpdatePlaybackSpeed`: 루프 = 시간 − 시작 − 끝, 시간이 모자랄 때만 배율 < 1 — S2는 늘 1), 끝 클립을 틀자마자 공격 끝 이벤트를
  낸다(`_fireAttackFinishEvent` 1·`_delayToFireAttackSkillEvent` 1·`_delaySecond` 0). 스킬의 `_earlySkillFinishAtAttackFinished` 1이면 `BasicSkill.OnSkillStart`가 그 이벤트를
  한 번 듣고 `_OnReceiveAttackFinishEvent`가 평소 스킬 끝(`Character.OnSkillFinish` + 스킬 끝 신호)을 그때 한다(`OnSkillEnd`는 이미 끝났으면 다시 안 함) → 스킬은
  끝 클립이 시작하는 `duration` − 4/3초(20초 → 18.667초)에 끝난다. 버프 템플릿 `mint_s_2`의 ON_SKILL_FINISH가 `FinalAttack`을 시전하고 무장 해제(DISARMED)
  버프 `mint_s_2[final]`을 붙인다(진법술사는 원래 스킬 밖에서 공격하지 않으므로 sim은 그대로). 풀에서 이 구조는 민트 S2와 노시스 S3뿐(노시스 S3는 이 모드
  기물이 안 씀). 끝 폭발은 스킬의 추가 능력 `FinalAttack`(근접 공격, 클립 없음 `_animKey ""`, `_waitForAttackEvent` 1, `_timeMode` 2 `_cooldown` 0.62초,
  `_atkScaleKey` atk_scale)이다. 클립이 없어 Spine `OnAttack`을 최대 시전 시간(0.62초)까지 기다리고(「글래디아 S3 시작 순서」의 `EasyToStartAbility` 선딜),
  그 `OnAttack`은 끝 클립 `Skill_2_End`의 0.6초 → sim은 스킬이 끝나고 0.6초 뒤 폭발한다(그 사이 그녀가 쓰러지면 안 남). 대상 고르기는 `ConstBoxRange` `_rangeId` x-1, `_extendable` 0이고
  `PhysicsRange.UpdateExtend`는 `extendable`이 거짓이면 사거리 증가를 적용하지 않는다(공식 클라에서 확인) → 그녀의 지금 공격 범위가 아니라 늘 x-1(사거리
  증가 맹약·장비를 받지 않음). 방어 유지(정예 모듈)·도발 −1은 스킬과 함께 끝나므로 폭발 전에 풀린다. 그 전: 스킬이 `duration`(20초) 내내, 끝나는 순간 그녀의
  지금 공격 범위에서 폭발. 소리는 폭발이 아니라 스킬 끝(`audio.md` 「스킬 시전 능력 소리」). 테스트 `kits_t3.test.js` 「3_08 薄绿」 둘.
- **傀儡师 전환 2 s** (2026-10-14, 클라 프리팹): 전환은 순차 능력(charpack `CommonAbilities` `kazema[switch2stand]`·`[switch2normal]`, 归溟幽灵鲨 `ghost2[…]`도
  같은 꼴) — SwitchBegin이 보호 버프(`*_switchbegin`: 무적·불사 등, INFINITY)를 걸고, 죽는 클립과 나오는 클립이 각각 제 길이(`_timeMode` 1, `_maxAnimScale` 1;
  风丸 `Die_2`→`Start_B`, 돌아올 때 `Die_B`→`Born`(=`Start`), 归溟幽灵鲨 `Die`→`Start_B`, `Die_B`→`Start_2`, 모두 1 s), 나오는 단계의 `BuffAfterAffecting`(OnEvent
  2 = 시전 시작에 표시, `OnTick`이 능력이 끝난 뒤 `AddBuff`)이 그 클립이 끝난 뒤 `*_switchend`(보호 버프를 지우는 ClearAllBuffs + SwitchMode)를 건다 →
  `professions.js DOLL_SWITCH` 2(전엔 추정 1 s). 몸을 바꾸는 오퍼레이터는 풀(선발 포함)에 이 둘(카제마루·스펙터 디 언체인드)뿐이고 둘 다 위 클립을 읽었다 — 파투스(远牙)의 주둔지 `garrison_108_a/b`는
  맹약 층만 주고 특질을 주지 않는다(2026-11-03 확인, 그 전에 추정으로 적었던 「远牙가 준 특질로 바뀌는 다른 오퍼레이터」는 해당 없음).
- **로즈몬티스(迷迭香) 재능 「感知稳定」은 오라** (2026-10-16 프리팹, 2026-12-03·2026-12-26 공식 클라에서 확인, charpack `char_391_rosmon/Talents/2`): `ToggleablePassiveWrapperAbility`의
  `ProfessionCntToggleChecker`(professionMask 32 = 캐스터, minCount 1)가 유닛이 나거나 끝날 때마다 그녀 플레이어의 캐스터를 세어, 하나 이상이면 `RandomAuraAbility`를 붙이고 0이 되면 뗀다. 오라는
  그녀(`_selfOption` INCLUDE)와 캐스터 하나에 `rosmon_t_2`를 준다. 고르는 법과 빠지는 때는 아래 「아군 한 명을 고르는 오라」와 같다. 마지막 캐스터가 떠나 오라가 떨어진 뒤 캐스터가 오면 다시 붙어 새로 고른다.
  세는 것은 자기 플레이어의 캐스터만, 받는 것은 어느 플레이어의 캐스터든이다(전: 받는 것도 자기 것만). `rosmon_t_2`에 `independentCharacterSource`가 있어 둘이면 따로 센다(전: 키가 하나라 나중 것만).
  테스트 `kits_t6.test.js` 「感知稳定 is an aura」.
- **风笛 精密填弹은 타격마다 굴리는 추가 피해** (2026-10-16, 버프 템플릿 `bpipe_t_1`): ON_CALCULATE_DAMAGE마다(한 공격의 타격마다 — S2 2타·S3 3타가
  각각) `prob` → 그 타격 ×`atk_scale`(AtkScaleUp) + SplashDamage(: 그녀 공격의 대상 선택기로 맞은 적을 뺀 한 명, 물리·NORMAL 공격, 그녀 공격
  배율 ×`atk_scale`, `effect` `bpipe_attack_02_hit`; `avoid_dup_trigger_lock`으로 그 피해는 다시 안 굴림). 그 전엔 공격마다 한 번 굴려 둘째 적을 **공격 대상**에
  넣어 'atk'·일반 명중 이펙트까지 그 적에 나왔다 → `op-bpipe.js`('hit' 우선순위 1: 모듈 115 %보다 먼저 원래 피해를 읽음, 추가 피해는 SP 없음).
  테스트 `kits_t4.test.js` 「风笛 S2」.
- **流明 应急处理는 배치마다 대기부터** (2026-10-24, 관리자 결정 「공식처럼」; charpack `char_4042_lumen` Talents/2, 버프 템플릿 `lumen_t_2[…]`): 능력의
  `_passiveBuffs` `lumen_t_2[cooldown]`(LIMITED, `durationKey` `duration`)이 배치 때 붙어 첫 치유는 배치 `duration` s(잠재·모듈에 따라 8~12) 뒤다.
  `[cooldown]`이 끝나면 `[enable]`(overrideEffectKey `lumen_buff_01_start` — 준비 빛)이 생기고, 범위 안 동료의 `lumen_t_2[listener]`는 그녀에게
  `[cooldown]`이 없을 때만 그 동료의 체력 비율이 `hp_ratio` 1.0 미만이면(가득 찬 동료는 안 침) 치유·`lumen_buff_01_hit`·`[enable]` 끝 → `[enable]`의 끝이
  `[cooldown]`을 다시 건다. 시뮬: 보이는 버프 `'lumen:ready'`(재배치·이동 배치마다 다시 대기). 그 전엔 배치 직후부터 치유했고 가득 찬 동료에게도 쿨다운을
  썼다 → `op-lumen.js`. 골든 `roster-017`의 应急处理 9 → 8. 테스트 `kits_t6.test.js` 「流明 应急处理」.
- **오퍼레이터 공격 형태 — 스킬 모드의 공격 능력대로** (2026-11-03, 공식 클라 charpack `Modes/<모드>/Body/Attack`·`Body/Combat`):
  - **사리아(塞雷娅) S3 칼슘화(钙质化) 중 적 공격 없음**: S3 모드의 공격 능력은 하나뿐이고 그것이 치료 펄스다 — `Modes/S3/Body/Attack/Trigger._targetSide` 1(아군),
    대상 수 제한 없음(`_limitTargetNum` 0), `_timeMode` 2·`_cooldown` 1초, 명중 `common_heal_hit_01`. 첫 치료는 시작 1초 뒤다(2026-11-07, 공식 클라에서 확인): 모드 전환으로 붙은 공격 능력은 바로 준비되고(`Ability.DoAttach`), 클립이 없으니 `_waitForAttackEvent`가 공격 시간 1초를 다 기다린다(`_preDelay` 0.533은 안 쓴다). `Body/Combat`도 없다. 그래서 S3 동안 그녀는 막은 적도 치지
    않고, 범위 아군 치료(`attack@heal_scale` × 공격력, 1초마다 — 대상은 시전 시작에 고른 다친 아군: 「스킬 능력이 시전 중이면 SP가 멈춘다」 「치료에 붙는 SP는 회복량을 보지 않는다」)와 적 석회화(받는 마법 피해·이동 속도)만 한다 → `op-demkni.js` S3 `attack: { noAttack: true }`.
    그 전엔 S3 중에도 기본 모드 공격으로 적을 쳤다. 렌더는 S3 중 공격 클립을 원래 안 튼다(render.md 「스킬 중 공격 클립」). 펄스의 첫 치료 시점은 그대로 시작 1초 뒤다(위).
    테스트 `test/content/attack-forms.test.js`.
  - **티피(蒂比) 일반 공격은 원거리**: 모든 모드의 공격이 투사체를 쏜다(`Modes/Default|S1|S2/Body/Attack` `_projectileKey` `projectile_chr_tippi`·`_s1`·`_s2`,
    TRACE 10), `Body/Combat`이 없어 막은 적에게도 쏜다. 시뮬은 특수 직군 기본값(근접, 투사체 없음)으로 쳐 「오퍼레이터 투사체」의 `shot`이 안 들어갔다 →
    키트 trait `attack: 'ranged', projectile: 'arrow'`(생성 데이터 `attackKind`는 그대로 melee — 배치 위치 MELEE). 피해는 투사체가 닿을 때, 'swing'·'atk'의
    kind가 'arrow'(소리는 착탄 신호가 도착 때). 테스트 `test/sim/op-shot.test.js`.
  - **포트리스(要塞)의 공격 셋** (공식 클라에서 확인; 2026-11-03, 2026-12-11 고침): `Body/Attack`의 트리거를 차례로 보아 대상이 있는 첫 능력을 쓴다 — ① 저지한 적 하나(`Blocked…`),
    ② 사거리 안의 지상 적(`RangedAttack`), ③ 자기 칸(범위 `0-1`)의 저지하지 않는 지상 적 하나(`MeleeAttack`·`SelfRangedAttack`; 전: 저지 못 하는 적이 자기 칸에 서 있어도 안 침). 애쉬락 S2는 원거리 하나뿐.
    - **투사체 없는 근접 능력은 폭발 없음**: 혼 기본·S3 모드, 애쉬락 기본 모드(`shot.combat` 1)와 혼 S1 조명탄(`skchr_horn_1`의 `BlockedMeleeAttack`·`MeleeAttack` — 2026-12-11, 전: 저지한 적에게 쏜 S1이
      반경 1.0으로 터짐)은 대상 하나만 맞는다(`ai.js performAttack`이 그 타격만 폭발 반경 0).
    - **혼 S2 폭풍의 호령**: 저지한 적·자기 칸의 적에게는 `projectile_chr_horn_s2_melee`(`shot.skills[1].melee`, 클립 `Skill_2_A_Loop`, 신호 버프 `horn_s_2[signal_melee]`)를 대상에 붙인다. 수명 0이라 다음 단계 첫 차례에
      멈추며 터지고(`_onlyCheckHitWhenStop`, 반경 1.0), 그사이 대상이 쓰러져도 그 자리에서 터진다(`_keepUpdate`; 2026-12-11, 전: 타격 순간). 멀리 쏘는 것은 `projectile_chr_horn_s2`(PARACURVE 5, 클립 `Skill_2_B_Loop`).
    - **자동 시전도 세 공격을 다 본다** (2026-12-12, 공식 클라에서 확인): 모드의 공격 트리거(`UnitMode._attackTrigger`)가 세 능력의 트리거를 묶은 `GroupTrigger`(`_checkType` 0 = 하나라도 찾으면 참)이고,
      혼 S2·S3과 애쉬락 두 스킬의 TAKE_DAMAGE 갈래(`_TrySearchTarget`)는 그것을 묻는다. 혼 S1도 같은 셋을 제 능력으로 갖는다. 그래서 자기 칸의 저지하지 않는 지상 적만 있어도 시전한다(전: 안 함).
      `ai.js ownTileFoes`를 공격과 `skills.js _defaultCondition`이 같이 쓴다. 테스트 `attack-forms.test.js` 「要塞: an unblocked enemy …」.
    - 자료는 `tools/local-extract/op_projectiles.py`(`melee`·스킬의 `combat`·`anim`) → `opShot`. 테스트 `attack-forms.test.js` 「号角 S2 …」·「号角 S1 …」·「要塞: an enemy on her own tile …」·「(要塞) Default …」.
  - **위(余) S3 화염벽의 적 투사체 차단선은 그의 칸 앞 모서리**: `skchr_yu_3/Aura/EnemyAura` 범위는 줄 전체(`_isHorizontalInfinite`)·앞으로 `_horizonOffsetFront` 0.5칸·
    두께 `_horizonSize` 0.3, 들어온 적 투사체를 지운다(`_eliminateOnEnter`, `yu_skill3_annex_01`). 시뮬은 그의 칸 가운데 줄로 판정해, 그 줄 위에 선 그 자신을
    노린 원거리 공격은 막지 못했다 → 적 공격 판정만 앞 모서리(`yuWall.front`); 차단 이펙트 'firewallBlock'도 그 줄에. 아군 마법 피해에 붙는 화상(`AllyAura`,
    `yu_s_3[ally]`)도 같은 앞 모서리인데 격자 칸으로 잰다(2026-11-07, 공식 클라에서 확인: 버프의 `SwitchDirection` 아래 `CheckTargetGridPositionRowOrColWithBB`가 공격자와 대상의 칸을 그의 칸과 비교, 양쪽 방향 다). 그래서 그와 같은 열의 아군이 앞쪽 적을 치면 넘는 것이다(전에는 가운데 줄이라 안 넘음). 두께 0.3 안에 선 적은 따로 다루지 않음. 테스트 `kits_t6.test.js` 「余: S3 stops」.
  - **로드(领主) 분과의 저지 중 공격** (`Body/Combat`, 확인만): 기본 모드는 이미 같다 — `Combat`은 `_atkScale` 1(로드 원거리 0.8 감쇠 없음 = `professions.js lord`
    `dmgMul`의 저지 대상 1), 투사체 없음(`shot.combat` 1 → 즉시), 대상은 저지한 첫 적 한 명(`maxTargets` 1). 다중 대상 스킬 모드도 시뮬(저지한 적 + 범위의 다른 적,
    합쳐 스킬의 대상 수)과 같다 — 공식 클라에서 확인(2026-11-03): 능력의 대상은 `AbilityStandard.UpdateTargets`가 `_selectTargetSource`대로 고른다 — `INPUT_TARGET`(2)은
    입력 대상 자리에서 선택자로(선택자가 없으면 아무도 안 고름), `FROM_OWNER`(1)는 주인 자리에서 선택자로, 그 뒤 `_alwaysIncludeTarget`이면 입력 대상(전투 상태에선 저지한
    적)이 빠졌을 때 마지막 자리를 그것으로 바꾼다. 기본 모드 `Combat`(라플란드·로드·샤프·치우바이·실버애쉬)과 치우바이 S2 `Combat`은 선택자 없는 `INPUT_TARGET` → 저지한 적 하나.
    라플란드 S2 `Combat`은 S2 공격의 선택자(`_maxNum` 2)를 함께 쓰는 `FROM_OWNER`, 로드·샤프 S1 `Combat`은 자기 선택자(`_maxTargetKey` `max_target`)의 `FROM_OWNER` —
    `UnitMode.OnInit`이 모드의 `_combat`·`_attack`·공격 트리거에 같은 공격 블랙보드(스킬 블랙보드의 `attack@` 키, `BasicSkill.GetAttackBlackboard`)를 넣고
    `Ability.DoSetData` → 선택자 `AdvancedSelector.SetData`가 그 키를 읽으므로 저지 중에도 `attack@max_target`(2)명. 치우바이 S3·실버애쉬 S3 모드에는 `Combat`이 없어
    (`Character.get_hasCombat` = 지금 모드의 `_combat`이 있고 전율이 아님) 전투 상태에 안 들어가고, 티피처럼 막은 적도 공격 선택자(치우바이 `_maxNum` 3, 실버애쉬
    `max_target`)로 친다. 켜진 Lua 핫픽스에 이 메서드들 없음. 테스트 `attack-forms.test.js` 「拉普兰德」(고정).
- **카제마루(风丸) 재능 「折纸生花」은 지상 적만** (2026-11-03, 버프 템플릿 `kazema_standin[damage]`): <替身>이 나타날 때 붙는 이 버프는 `lifeTimeType` 0(즉시) —
  붙자마자 끝나며 ON_BUFF_FINISH `AOEDamage`(범위 `x-4` = 제 칸과 둘레 8칸, 마법, 버프 출처의 공격력 × `damage_scale`)를 낸다. 그 대상 옵션이
  `targetMotion` WALK_ONLY라 공중 적은 안 맞는다. 시점은 전과 같고(나타나는 순간), 전에는 공중 적도 맞혔다(PRTS에 대공 비고가 없어 그렇게 짐작했던 것). 테스트
  `kits_t1t2.test.js` 「2_11 风丸: the trait's <替身> hits air units…」의 소환 替身 부분.
- **실버애쉬 더 레인프로스트(凛御银灰) S2의 대기 오퍼 재배치 베기 시점** (2026-11-03, 덱 버프 `svash2_s_2[build]`): 재배치한 오퍼에 붙는 이 버프는 0.1초마다
  돌며(`triggerInterval` 0.1) `time` ≥ `first`면 벤다(스택 하나 줄고 `first` += `next`), 아니면 `time` += `interval` — `svash2_s_2[build_set]` 기본값
  `first` 1.0·`next` 0.4·`interval` 0.1. 그래서 두 번 쌓였으면 선 뒤 1.1초·1.6초에 벤다(그 사이 쓰러지거나 퇴각하면 남은 베기 없음). 전에는 서자마자
  한꺼번에 벴다. 베기 범위는 그대로: `AOEDamage`는 블랙보드 `range_id`가 있으면 `_rangeId`(여기 '0-1') 대신 그것을 쓰고(공식 클라에서 확인), 버프
  블랙보드는 스킬의 것이라 `range_id` 3-7(그 오퍼 칸·방향 기준). 테스트 `kits_t5.test.js` 「凛御银灰 S2: a waiting op left of the eye slashes…」.
- **뮤엘시스 유동체의 쓰러짐** (2026-11-16, 공식 클라에서 확인 — 토큰 프리팹 `token_10030_mlyss_wtrman`, 버프 템플릿 `mlyss_wtrman_t_1[listener]`·`[trigger]`·`[reborn*]`):
  유동체는 `RallyPoint`이고 살아 있는 모드(Default·Melee·Range·Range_S2·Melee_S3)마다 `Talents/1`에 `mlyss_wtrman_t_1[listener]`가 있다. 체력이 0이 되려는
  순간(`ON_BEFORE_TRY_SET_HP_ZERO`) 죽지 않고 전투 밖 분류로 바뀌어(`SwitchRallyPointCategory`) 모드 0 Recharge(물웅덩이)로 가고, 유동체 스킬을 끊고 SP를
  0으로 한다. 루트의 `_retainedBuffsWhenDead`가 복사 표시(`mlyss_wtrman_melee[mark]`·`range[mark]`), 훔친 공격력·방어력(`steal_attr_self[atk]`·`[def]`),
  분열 횟수(`mlyss_wtrman_t_2[range_cnt]`)를 남긴다. Recharge의 `mlyss_wtrman_t_1[trigger]`가 재능 `interval`(정예 단계별 30·28·25초) 뒤 `mlyss_wtrman_switch_melee`·
  `_range`(복사 전이면 `mlyss_wtrman_switch`)를 시전하고, 그 `_preDelay` 1초 뒤 부활 버프(`RallyPointReborn`, `hp_ratio` 1)가 복사한 모드로 되돌린다. 분열
  복제는 같은 `overrideKey`에 우선순위가 높은 `mlyss_wtrman_summon[override]`가 `[listener]`를 덮어 그대로 쓰러진다. → 키트(`op-mlyss.js`)는
  쓰러진 유동체를 지우지 않고(`alive` 거짓·`removed` 거짓, 칸은 `Battle.isReservedTile`이 잡음) `interval` + 1초 뒤 그 칸에 체력 가득으로 다시 세운다 — 복사·
  훔친 값·분열 횟수 그대로, SP 0. 그녀가 서 있든 아니든 같다(타이머는 토큰 쪽 버프). 그동안 그녀가 다시 배치되면 쓰러진 유동체가 그대로 그녀의 지원군이다
  (`tokens.js ensureReinforcement`, 엔진의 일반 지원군도 만들지 않음 — `professions.js installTactician`은 `removed`가 아닌 지원군을 그녀의 것으로 본다). 전에는
  지우고 25초 뒤 새 유동체를 소환해 다시 복사했고(그녀가 서 있을 때만), 그녀가 쓰러져 있으면 되살리지 않았다. 키트 없는 일반 토큰 경로(`tokens.js manifold`,
  그녀 키트를 일반 키트로 바꾼 시험에서만)는 전처럼 복사 없이 되살린다. 시험 `tokens_summons.test.js` 「a fallen 流形 …」 둘·「a split clone alive …」,
  `kits_t6.test.js` 「缪尔赛思: a destroyed 流形 waits on its tile …」. 이펙트는 rules/fx.md 「뮤엘시스 유동체의 쓰러짐·모습 바뀜」, 소리는 rules/audio.md
  「재능·소환물 능력 소리」 뮤엘시스의 유동체.
  배치 처음과 철수(2026-12-04, 공식 클라에서 확인 — 같은 프리팹, 템플릿 `mlyss_wtrman_t_1[trigger][imme]`·`mlyss_wtrman_born_trigger`): 루트 `_category` 2(전투 밖
  분류)·모드 0 Recharge로 태어나고, `CommonAbilities/Passive`의 `mlyss_wtrman_state_1`(무적·불사·강제 무장 해제)이 곧바로 `BornTrigger`를 시전해
  `mlyss_wtrman_switch`의 `_preDelay` 1초 뒤에야 전투 분류·Default 모드가 된다 — 미틈 체리 3호와 같은 구조(rules/diy.md 체리 3호 줄). 그래서 배치마다 처음 1초는
  저지 없음·표적이 안 됨·공격 안 함·무적(키트 버프 `mlyss_wtrman_state_1`). 분열 복제는 `mlyss_wtrman_summon[override]`가 있어 `born_trigger`의 시작 갈래가
  멈추고 그 트리거(`triggerInterval` 0.2초)에서 시전하므로 1.2초. 철수는 `RallyPoint.Withdraw`가 기본 분류에서 체력을 0으로 놓아 쓰러짐과 같은 `[listener]`
  길을 탄다 → 키트는 철수(`retreat`)도 Recharge로 보낸다. 전에는 첫 1초가 엔진의 탄생 상태(공격만 안 함)뿐이었고, 철수한 유동체는 그대로 사라졌다. 시험
  `tokens_summons.test.js` 「each deployment starts off the fight …」.
- **비질(伺夜) 늑대 무리의 전환 1초** (2026-12-04, 공식 클라에서 확인 — 토큰 프리팹 `token_10028_vigil_wolf`, 템플릿 `vigil_wolf_t_1[trigger][imme]`):
  유동체와 같은 구조다. 루트 `RallyPoint` `_category` 2·모드 0 Recharge로 태어나고, `Passive`의 `vigil_wolf_state_1`(무적·불사·강제 무장 해제)이 곧바로
  `vigil_wolf_switch`(`_preDelay` 1초, `ReBorn` 클립)를 시전해 1초 뒤에야 전투 모드가 된다. 전술 포인트 형태(Recharge)에서의 복귀도 `vigil_wolf_t_1[trigger]`
  (재능 `interval` 25초) 뒤 같은 시전, 비질 S1 ①(`vigil_s_1[enhance]`의 `CheckFirstRallyPointMode` → 같은 `[trigger][imme]`)도 같은 시전이라 1초 뒤에 선다.
  狼影가 느는 주기 `vigil_wolf_t_1_enhance[trigger]`는 전투 모드의 재능이라 전환이 끝난 때부터 돈다. 그래서 두 무리(판 기물 `tokens.js wolfPack`·비질 키트의
  무리) 모두: 새 배치마다 처음 1초는 저지 없음·표적 안 됨·공격 안 함·무적(버프 `vigil_wolf_state_1`, `installWolfTacticalPoint`), 복귀는 쓰러진 뒤 25 + 1초,
  S1 ①은 시전 1초 뒤(`wolfSwitchBack` — 전환 동안 이미 돌던 복귀 타이머는 취소, 칸이 막히면 0.25초마다 다시), 狼影 주기는 첫 배치에선 배치 1초 뒤부터,
  복귀에선 선 때부터(`wolfGrowth`). 전에는 배치 즉시 전투(엔진 탄생 상태 1초만 공격 안 함), 복귀 25초, S1 ① 즉시였다. 철수는 이미 쓰러짐과 같다
  (`WOLF_TAC_EXITS`). 복귀엔 엔진 탄생 상태가 없다(아래 「RallyPoint 소환물의 복귀엔 탄생 상태가 없다」). 전환 시전이 시작될 때(새 배치마다, 복귀는
  선 때보다 1초 먼저 — S1 ①도) 표시 이벤트 'wolfSwitch'를 낸다(2026-12-08, `wolfSwitchFx`): 렌더가 그때 시전 이펙트 `vigil_token_start`를 튼다
  (rules/fx.md 「伺夜 늑대 무리」). 재발 방지: `test/content/kits_alt_t3.test.js` 「3_19 伺夜 狼群: each deployment starts in its switch …」.
  - 새 배치의 처음 1초 동안 비질 S1은 시전되지 않는다(2026-12-04, 공식 클라에서 확인 — 스킬 프리팹 `skchr_vigil_1`, 토큰 프리팹, 버프 템플릿,
    `Nodes.CheckFirstRallyPointMode.Execute`·`RallyPoint.get_inRallyPointMode`·`Nodes.TriggerAbility.Execute`·`AbilityStandard.CastToTarget`·`Ability.get_isReady`):
    S1의 `SkillTrigger`(`TokenOrHostSelector` `_checkBuff` `vigil_wolf_t_1_enhance[born_override]`, `_minTargetNum` 1)는 그 버프를 지닌 무리만 찾는다.
    그 버프는 전투 모드 재능 `vigil_wolf_t_1_enhance[born]`이 전환이 끝날 때 만들고, 전술 포인트 형태에서도 남는다(`_retainedBuffsWhenDead`). 그래서 무리가
    새로 배치된 처음 1초(`vigil_wolf_state_1`) 동안 S1은 SP가 차도 기다리고, 전환이 끝나면 시전된다(`op-vigil.js installCall`). 그 1초에 시전이 났다면
    ①이었을 것이다(`CheckFirstRallyPointMode` = 첫 `RallyPoint` 토큰의 `m_category` 2). 그래도 효과는 없다: 같은 `[trigger][imme]`의 `TriggerAbility`가
    부르는 `CastToTarget`은 `isReady`를 요구하는데, 이미 시전 중인 전환(`_timeMode` 2, 쿨다운 1초)은 준비가 아니다. 복귀 전환 중의 ①도 같아서 아무것도 하지
    않는다(`wolfSwitchBack`의 `switching`). 전에는 시뮬이 그 1초에도 S1을 시전했다. S1·S2의 DP(`vigil_s_1[cost]`·`vigil_s_2[cost]`)와 무리 효과(`vigil_s_1[enhance]`·`vigil_s_2`)는
    `Skill1`/`Skill2` 휘두름이 **시작할 때** 난다(2026-12-06 고침 — 스킬 프리팹 `BuffToOwner` `_runActionOnEvent` 2 = ON_CAST_START, 아래 「즉발 스킬의 시전」 대체 시전의
    시작 효과; 전에는 휘두름 끝의 타격 때라 1초 늦었다). S2의 발동
    (`_checkBuff` `vigil_wolf_s_2` `_isExcluded`)은 이 버프를 보지 않는다. 재발 방지: 같은 파일 「3_19 伺夜 S1 领袖的呼唤 (自动触发, the pack on the field) …」.
- **RallyPoint 소환물의 복귀엔 탄생 상태가 없다** (2026-12-04, 공식 클라에서 확인 — `RallyPoint.RecoverHpLikeReborn`·
  `Character.OnRallyPointLikeReborn`): 전술 포인트 형태에서 돌아오는 부활 버프 `RallyPointReborn`은 `RallyPoint.RecoverHpLikeReborn`으로 체력을 채우고
  `Character.OnRallyPointLikeReborn`을 부를 뿐 `OnBorn`을 부르지 않아, 같은 캐릭터가 이어지고 `BornState`(배치마다의 1초, 공격·저지 없음)가 없다. 그래서
  체리 3호 `token_10037_mitm_trshrb`(`op-mitm.js`)·뮤엘시스 유동체 `token_10030_mlyss_wtrman`(`op-mlyss.js`)·비질 늑대 무리 `token_10028_vigil_wolf`
  (`tokens.js wolfReturnNow`, 두 무리·S1 ①)·클로저 지휘 센터 `token_10066_closur_ourbase`(`op-closur.js`)의 복귀는 `Battle.redeploy(…, { born: false })`로
  선다 — 탄생 상태 없이, 선 즉시 공격·저지. 배치(첫 배치·지원군 소환)는 그대로 탄생 상태가 있다. 전에는 `redeploy` → `_deploy`가 `bornUntil`을 다시 줘
  돌아온 뒤 1초 더 공격하지 않았다. 재발 방지: `test/sim/rallypoint-reborn-born.test.js` (네 소환물의 복귀를 실제 탄생 시간으로 돌림).
- **전술 포인트를 오가면 버프가 지워진다** (2026-12-25, 공식 클라에서 확인 — `RallyPoint.SwitchCategory`·`BuffContainer.ClearWithWhiteList`·`RallyPoint.RecoverHpLikeReborn`·
  `Character.OnRallyPointLikeReborn`, 프리팹 뿌리의 `_retainedBuffsWhenDead`): 늑대 무리·유동체·체리 3호·지휘 센터는 분류를 바꿀 때마다, 곧 **쓰러질 때도 일어설 때도**, `_retainedBuffsWhenDead`에 적힌 버프만
  남기고 모두 끝낸다(지속 버프 `isDurableBuff`도). 버프 템플릿에 `ClearAllBuffs`가 없는 것은 분류 바꾸기 자체가 지우기 때문이다. 적힌 것은 제 재능·스킬의 표시뿐이다: 늑대 무리의 비질 S2 충전 `vigil_wolf_s_2`·S3 표시,
  유동체의 복사 표시·훔친 공격력과 방어력·분열 횟수, 체리 3호의 잔해 표시와 모듈. 남이 건 버프(칼라이샤 '나흐체러르의 나비'의 공격력, 시간 버프, 뮤엘시스·미틈 스킬의 버프)는 남지 않는다. 일어설 때는 지운 뒤 전역 버프를 다시 붙인다.
  - 시뮬: 쓰러짐은 전부터 같다(퇴장이 `persist` 아닌 버프를 끝냄). 고친 것: 배치 뒤 전환(1초) 동안 받은 시간 버프·상태와 '나흐체러르의 나비'의 공격력이 일어설 때 끝난다(`tokens.js standsUp` → `Battle.clearAllBuffs`; 전에는 남음).
    유동체의 `mlyss:s3`는 공식에서 일어설 때 받는 버프라(`mlyss_s_N[token_holder]`가 모드 0을 지나침) 남긴다.
  - '나흐체러르의 나비'의 공격력(`act1autochess_band15_buff[attr]`)은 전역 버프가 만든 보통 버프라, `ClearAllBuffs`를 겪는 블레이즈 디 이그나이팅 스파크와 인형사의 교대에서도 끝난다(`status.js MADE_BY_GLOBAL`; 전에는 남음).
  - **체리 3호의 잔해는 전역 버프를 받지 않는다**: 분류 TRAP_OR_ITEM으로 태어나 그때 붙는 전역 버프가 지나치고(`BattleController.RegisterUnit`), 태어난 뒤 받는 `trshrb_t_1[trash_born]`이 `RallyPointReborn` 없이 분류만 DEFAULT로 바꾼다.
    그래서 '약용 재갈 실험'과 임계 유물의 전역 버프가 없다(전투 전에 고치는 능력치는 받음; 전에는 다 받음). 코드 `targeting.js missesGlobalBuffs`.
  - 재발 방지: `test/sim/rallypoint-reborn-born.test.js`(「the switch of the category ends their buffs」·「her running skill」), `test/match/ascension-relics-summons.test.js`(「残骸」), `test/content/bands.test.js`(「桑葚 药枚实验 and the summons」·「卡莱莎」).
- **클로저 지휘 센터의 복귀는 재능 `interval`(15초) 그대로다** (2026-12-04, 공식 클라에서 확인 — 토큰 프리팹 `token_10066_closur_ourbase`(`btl_pfb_tokens_4.ab`),
  템플릿 `closur_ourbase_t_1[listener]`·`[trigger_switch]`·`[switch]`, 토큰 표 재능 `prefabKey` -1의 `interval` 15, `Unit.SwitchMode`·`Unit.ActivateMode`·
  `UnitMode.OnActivate`·`ExtraAbilities.OnEvent`·`AbstractAnimatedAbility.DoAttach`·`UpdatePlaybackSpeed`·`Unit.GetAnimationTime`·`UnitAnimator.GetAnimationTime`·
  `get_hooker`·`EasyToStartAbility` 앞 대기·`WaitForNextEvent`): 체력이 0이 되려는 순간 `[listener]`가 전투 밖 분류와 모드 1 Recharge로 바꾸고, Recharge
  `Talents/-1`의 `[trigger_switch]`가 `interval` 뒤 `rally_switch`(`_timeMode` 1·`_waitForAttackEvent` 1·`_animKey` Born)를 시전해 그 `_activeBuffs`
  `[switch]`가 기본 분류·`RallyPointReborn`·전의 모드로 되돌린다. 유동체·늑대 무리의 전환(`_timeMode` 2·`_preDelay` 1초)과 달리 이 시전은 기다림이 없다:
  `SwitchMode`가 지금 모드를 Recharge로 바꾼 뒤 그 모드의 재능을 붙이고(`ExtraAbilities`가 사건 0에 `rally_switch`를 붙임), 시간 모드 1의 `DoAttach`가
  `_cooldown`에 클립 길이를 묻는데 Recharge 모드의 애니메이터 훅이 `Born`을 `_excludeAnimKeys`로 빼서 `GetAnimationTime`이 거짓·0을 돌려준다. 그래서 공격 시간·
  앞 대기·`OnAttack` 기다림의 상한이 모두 0이라 효과가 곧바로 난다(클립 `Start` 1초에는 `OnAttack` 사건도 없다). 시뮬 `op-closur.js baseKit`의 `back`이 `interval`
  끝에 바로 서는 것이 공식과 같다(프레임 한둘의 차이는 넣지 않음). 재발 방지: `test/content/op_closur.test.js` 「精准投放 without a placed piece …」(14.9초에 아직
  쓰러짐, 15.2초에 섬).

## 적 스킬 = 일반 공격 차례 (2026-10-21, 관리자 제보 「퀸투스가 HP가 낮아지면 기억보다 너무 셈」, 관리자 결정 2026-10-21 「엔진 전체로」)
적 스킬(enemy_database `skills`)을 EN 공식 클라대로 일반 공격 **자리에서** 쓴다. 켜진 Lua 핫픽스(`DefinedFix.lua` en_US·zh_CN)에 아래 클래스 없음.
- **공식**: 적의 MOVE 상태가 틱마다 `Enemy._SearchAttackTarget` → `Enemy.AttackWrapper.SearchTarget`을 부른다. 일반 공격 능력이 `isReady`(쿨 끝)일
  때만 스킬들을 보고, `EnemySkill.CheckFamilyMask`(ATTACK)·`CheckAvailable`(켜짐·쿨·`_ignoreSilence` 아니면 침묵/기절 아님·`isSkillActivatable`·SP)을
  통과하고 대상을 찾은 스킬 중 `priority`가 가장 높은 것(같으면 `IBattleRandom.Uniform`)을 고른다. `AttackState.OnEnter` → `AttackWrapper.Cast`가 그 스킬을
  **일반 공격 대신** 시전하고(`EnemySkill.CastToTarget`), 시전한 능력이 일반 공격이 아니면 `mainAttack.ResetCooldown(true)` — 일반 공격 쿨이 처음부터 다시 돈다.
  막힌 근접 적의 Combat도 같은 구조(`CombatWrapper._PickAbility`: 우선순위·COMBAT 가족). 스킬 자신의 쿨은 시전 중 멈추고(`EnemySkill.OnTick`:
  `isCasting`이면 갱신 안 함) **시전이 끝날 때** 다시 시작한다(`_OnCastFinish`: `m_cooldownTimer.Reset`) → 다음 준비 = 시전 길이 + 쿨. 그 스킬의
  `_resetMainAbilityCdWhenCastEnd`면 그때 일반 공격 쿨도 `ResetCooldown(_resetCdWaitFirstPeriod)`. `Enemy.TriggerEnemySkill`은 강제 시전 경로로, 역시
  공격·전투 래퍼로 보낸다. 모드의 적 프리팹 스킬 126개는 모두 `_familyMask`에 ATTACK이나 COMBAT이 있다(3이 109개, 2가 9개, 1이 7개, 31이 1개).
- **우리**: `server/sim/ai.js` `enemyAttack`이 공격 차례(쿨 끝·지난 휘두름/시전 끝·麻痹震颤 아님, 恐惧·缴械·战栗(막힘) 아님)에 대상을 찾기 **전에** 훅
  `enemySkillSlot`을 내고(docs/SIM.md 훅 표), `server/sim/content/enemies.js` `onSkillSlot`이 준비된 스킬(`cond` = 대상 조건, `canCast`)을 위 규칙대로 하나 골라 시전한다:
  일반 공격 쿨 = 간격 전체(또는 `resetMain`이면 시전 끝 + 간격/0), `castLeft` = 시전 길이(그동안 일반 공격 없음, 「不停止移动」이 아니면 서 있음), 스킬 쿨 =
  쿨 + 시전 길이.
- **트리거** (2026-12-25, 공식 클라에서 확인 — `EnemySkill.CheckTrigger`·`CheckAvailable`, `Enemy.AttackWrapper.SearchTarget`, `Enemy.CombatWrapper._PickAbility`): 공격 차례가 되면 먼저 공격 트리거가
  제 주기(3틱)로 대상을 찾고, 그다음 스킬을 우선순위 차례로 본다. 쓸 수 있는 스킬(쿨·침묵·SP·모드 — 우리 `avail`)만 트리거를 본다. 못 쓰는 스킬은 찾지 않아 주기도 안 쓴다.
  - 제 트리거가 없는 스킬(자료 `skillCast.trig` `main`): 막히지 않은 적은 공격 트리거가 **그 틱에** 대상을 찾았을 때만, 막힌 적은 언제나.
  - 찾는 트리거(`search` — `SelectorTrigger`, 그것을 묶은 `GroupTrigger`, `TileTrigger`): 스킬마다 제 주기 3틱으로 한 번(우리 `cond`), 못 찾아도 주기를 쓴다. 트리거가 묻지 않는 조건(막힘·SP·단계)을 `cond`에 적으면 못 찾은 셈이 되어 막힌 첫 틱의 시전이 일반 공격 뒤로 밀린다 — `avail`에 적는다(전선 개척자처럼).
  - 찾지 않는 트리거(`always` — `AlwaysTrigger`·`BuffTrigger`·`LevelBranchTrigger`): 쓸 수 있으면 바로. `never`(`NeverTrigger`)는 공격 차례에 시전하지 않는다(버프의 `TriggerEnemySkill`만).
  - 첫 스킬이 켜지면 우선순위가 같은 나머지도 보고 그 가운데 하나를 뽑는다: 막히지 않은 적은 주기와 상관없이 다시 찾고(강제), 막힌 적은 제 주기대로 한 번만 묻는다. 더 낮은 우선순위는 찾지 않는다.
  전에는 공격이 준비된 틱마다 모든 스킬의 대상을 찾았고, 트리거가 없는 스킬(살비엔토 주교 퀸투스의 [붕괴]·[파도] 등)도 공격 범위에 아무도 없을 때 나갔다. 자료는 `attack_timing.py skill_trigger`가 프리팹에서 읽고, 모르는 모양이면 멈춘다.
  구현 `ai.js enemyAttack`(찾은 결과 `found`)·`content/enemies.js onSkillSlot`. 재발 방지: `test/content/enemy-skill-trigger.test.js`.
- **타격 때 대상 없음** (2026-12-25, 공식 클라에서 확인 — `AbilityStandard.DoOnHasNoTarget`, `EnemySkill._OnCastFinish`): 적 스킬의 능력도 타격 때 살아 있는 대상이 없고 대상 없음을 허용하지 않으면(자료 `skillCast…noT` 없음)
  그 자리에서 끝난다. 끝난 까닭과 상관없이 그 스킬의 쿨다운이 **그때부터** 처음부터 다시 돌고, 쓴 SP는 돌려받지 않으며, 일반 공격의 쿨다운은 시전 시작에 건 간격 그대로다(`resetMain`이면 다시) — 일반 공격과 달리 환불이 없다.
  끊긴 시전과 같은 끝이라 남은 시전만큼 서 있지 않는다. 키트의 타격이 `NO_TARGET`을 돌려주면 `enemies/helpers.js strikeOver`가 자료의 `noT`를 보고 끝낸다. '갑주를 베는 검'·'갑주를 부수는 해머'(`enemy_9014_acstma`·`enemy_9015_acstmb`)의 던지기는 대상을 시전 시작에 고르게 고쳤다.
  부패한 기사(`enemy_1513_dekght`)의 `ChargeAttack`은 저지 유닛이 먼저 쓰러지면 내려치지 않고, 폭탄새(`enemy_1040_bombd`)의 `boomb`은 폭탄이 떠나기 전에 대상이 사라지면 떨어뜨리지 않고 다음 시전까지 폭탄을 들고 있다(한 번뿐인 횟수는 끊긴 시전처럼 안 쓴다). 검은 뿔의 루울은 돌진 중 대상이 쓰러지는 틱에 이미 끊긴다(`_interuptIfTargetDead`).
  전에는 시전이 끝까지 갔다.
  - **병렬 묶음**(`AbilityParallelGroup._OnSubAbilityFinished`): 자식이 하나 끝날 때마다 남은 수를 줄이고 마지막 자식이 끝날 때 묶음이 그 까닭으로 끝난다(`_finishAllAbilitiesIfOneFinish`가 꺼진 묶음). 래트킹(`enemy_1509_mousek`) `Mark`는 두 자식의 타격 프레임이 같아 두 유닛이 모두 사라졌으면
    타격에서 시전이 끝나고, 하나만 사라졌으면 끝까지 간다. 타격 때 제 유닛이 사라진 자식은 표식을 시작하지 않는다(`GloballUniqueBuffAbility.OnSpellStart`는 대상을 쳤을 때만 `m_startCheck`를 켬; 스킬은 `_maxTriggerTime` 1이라 다시 시전하지 않음). 전에는 두 표식이 언제나 붙었다.
  - **제 공격 고리를 도는 보스**(`bosses.js ownAttackTurn` — 가상적: 관·가상적: 현·'사미의 의지'): 시전을 엔진의 것(`castLeft`)으로 센다. 관·현(`enemy_9021_acduml`·`enemy_9022_acdumm`)의 연주는 타격(관은 세 번 저마다) 때 시전 시작에 고른 여음이 모두 사라졌으면 끝난다. 전에는 키트가 제 시계로 세어 끝까지 갔다.
    두 보스의 일반 공격도 쏘는 때(관은 세 발 저마다) 대상이 사라졌으면 끝나고 쿨다운을 돌려받는다: 공격이 `AbilitySelectableGroup`이라 자식의 TARGET_DEAD를 제 끝으로 받고 제 타격 수는 0이라 늘 「타격 전」이다(`Ability.FinishIfNot`·`CheckAtPreCastPhase`, `_clearInternalCooldownWhenFinish`는 자식의 쿨다운을 비움).
    이 공격의 찾기는 매 틱이다(모드 트리거가 `AlwaysTrigger`, 묶음은 자식 트리거를 강제로 찾음 — `AbilityConfigs.TryCastToTarget`). '사미의 의지'의 공격 트리거는 제 주기(3틱)로 찾는다.
  - **'즈자이'의 방벽**(`enemy_1517_xi` `ShieldBurst`·`ShieldBurstReborn`, 2026-12-25): 트리거가 폭발과 같은 선택자(제 둘레 `range_radius`, 지상만)를 찾으므로 폭발 범위에 지상 유닛이 있을 때만 시전한다. 능력은 대상 없음을 허용해 시전 중 모두 떠나도 끝까지 간다. 전에는 아무도 없어도 시전했다.
  - **전선 개척자 `PowerHit`**(`enemy_1406_chghmr`, 규정): 트리거는 표식만 묻지만 저지되지 않았을 때는 시전하지 않는다 — 모드에 `_combat`만 있고 `_attack`이 없어 공격 차례가 오지 않는다(`AttackWrapper.get_isValid` → `Unit.get_hasAttack`). 저지됐을 때의 대상은 저지 유닛이다(`CombatWrapper.StartCombat`).
  재발 방지: `test/content/enemy-skill-trigger.test.js`.
- **침묵** (2026-12-13, 관리자 결정 2026-12-13 — 공식 클라에서 확인: `EnemySkill.CheckAvailable`은 `_ignoreSilence`가 아니면 `isSilencedOrStunned`를 본다): 적 스킬
  (프리팹 `Skills/<이름>`의 `EnemySkill`)을 침묵이 막는지는 도감 줄의 SILENCE 표시가 아니라 그 프리팹의 `_ignoreSilence`가 정한다. 추출이 읽어(`attack_timing.py
  SKILL_FIELDS` → `skillCast` `ignoreSil`) `content/enemies/helpers.js attach`가 프리팹을 읽은 스킬 능력의 `sil`을 거기서 둔다 — 키트는 스킬의 침묵을 적지 않는다.
  재능(스킬이 아닌 능력)은 전처럼 도감 줄의 SILENCE 표시(그리고 템플릿이 침묵을 보는 살카즈 고사 전사·조장의 죽음 폭발)를 따른다. 그래서 NORMAL 줄인 스킬도
  `_ignoreSilence`가 없으면 침묵에 막힌다: 침묵할 수 있는 적 가운데 아머레스 유니온 숙청소대 `PowerAttack`, '제국의 갑옷' `MultiCombat`, 검은 뿔의 루울 `skill`,
  '총을 부수는 리드' `1`(`enemy_9019_actrpb`·`9020_actrpc`), 불길한 환영 `aoe`, 알리스테어, 제국의 여광 `Suicide`, 규정의 마력이 주입된·순수한 그림자 영혼의 유해
  `summonFireball`·응집된·분산된 영혼의 잔해 `Laser`, 가상적: 총생 `Critical`(이전에는 침묵 중에도 시전). 도감 SILENCE 줄을 키트가 스킬로 둔 것 가운데 `_ignoreSilence`인 것은 없었다(전수, 2026-12-13).
  시험 `test/content/enemies_bosses.test.js` 「沉默: a prefab skill is silenceable unless its EnemySkill has _ignoreSilence…」·`test/seasons-act3-enemies.test.js`
  「规程 enemies with a kit: a prefab skill…」(`test/helpers/enemySilence.js`). 재발 방지: 원인 제거 — `attach`가 `skillCast` `ignoreSil`을 읽음.
- **시전 길이** (2026-11-03, 공식 클라에서 확인): 스킬 능력이 클립을 맞추는 「공격 시간」은 그 능력의 `_timeMode`로 정해진다
  (`AbstractAnimatedAbility.get_cooldown`: 0 = 적의 공격 시간, 1 = 자기 클립 길이(`DoAttach`가 클립 길이를 `_cooldown`에 넣음), 2 = 프리팹 `_cooldown`,
  3 = 붙을 때 스킬 블랙보드의 `_cooldownKey`) → 시전 길이 = 클립 × clamp(공격 시간 ÷ 클립, 0.1, `_maxAnimScale`, −1이면 상한 없음; `UpdatePlaybackSpeed`).
  모드 적 스킬 능력은 1이 53개·0이 39개·2가 6개·3이 10개라, 대부분(1)은 **클립 그대로** 시전한다(이전: 모두 0으로 보고 적의 공격 간격에 맞춰 늘이거나 줄였음
  (가정이었음) — 살비엔토 주교 퀸투스 【末日】 3.5 → 4.467 s, '래트킹' 沙暴 3.4 → 1.333 s, 루시안, '블러드 다이아몬드' aoe 3.0 → 1.8 s 등 약 30개가 바뀜).
  **클립이 없는 스킬**(2026-11-07, 공식 클라에서 확인 — 이전: 모두 시전 길이 0 [가정이었음])은 능력 클래스가 길이를 정한다(`content/enemies.js castLength`):
  - 애니메이션 능력(근접·원거리 공격, `AnimatedActionTo*`, `GloballUniqueBuffAbility`)은 `_timeMode`의 공격 시간 그대로다: `UpdatePlaybackSpeed`는 클립이
    없으면(`GetAnimationTime` 실패) `m_attackTime` = 그 시간·배율 1로 두고, `EasyToStartAbility.OnCastStart`가 `m_cachedDuration` = `GetDuration` =
    `m_attackTime`, 후딜이 그 나머지를 기다린다. 채널(`ThreePartChannelingAnimation`)은 루프를 늘여 같은 길이를 채운다. 실제 판에서 공격 차례로 시전되는 것:
    강화 석궁 기습자 `CrossAttack` 2.5초(`_cooldown`), '즈자이' 방벽 `ShieldBurst` 15초·부패한 기사 `ChargeAttack` 4초·자로, '늑대 군주' `FearCage` 5초(`duration_s`)·
    가상적: 흑운 `KillOthers` 4초·검은 뿔의 루울 돌진 `skill` 8초(블랙보드). 그동안 서 있고 일반 공격이 없다 — 강화 석궁 기습자의 키트가 따로 붙이던 2.5초 정지·缴械 버프는 뺐다.
  - `ActiveBuffAbility`(크라운슬레이어·루시안, '블러드 다이아몬드'·데겐블레허의 순간이동 `Blink`, 제트맨 이륙 `TakeOff`, 가상적: 총 돌진 `1` — 이 모드엔 `_waitForCasting`인 것이 없음)는
    스펠 앞뒤로 고정 업데이트 한 번씩(`<OnWaitForPreDelay>`·`<OnWaitForPostDelay>`가 `sharedWaitForFixedUpdate`), 2틱.
  - 순차 묶음(`AbilitySequenceGroup`)은 자식을 차례로(`_MoveToNextActiveAbility`), 합: 가상적: 흑운 `FireWeapon` = 탄약 되돌리기 `ResetAmmoCount` 2틱 + `Fire`(클립 `Skill_2`) 2초.
  - 투사체가 사라질 때까지 기다리는 원거리 능력(`_waitForProjectileInvalid`, `skillCast` `proj` — 순차 묶음의 자식이어도)은 그 투사체가 살아 있는 동안 시전이다(2026-11-07,
    `RangedAttack.<OnWaitForPostDelay>`가 `_CheckProjectileValid` 동안 기다림, `_waitForAnimEndWhenProjectileInvalid`면 그 뒤 클립 나머지·`_minPostDelayWhenProjectileInvalid`도).
    키트가 투사체(채널)의 끝을 알려 주는 것만(`projAlive`, `content/enemies.js projCastOver`): 축제 재즈 연주가 `fire`·살카즈 왕정군 정예 캐스터 `DeathEye`(둘 다 끝 클립 기다림 없음) —
    「upstream 0.3.4 개발분 대조 이식 — 전투」, W `C4`·함락의 제사장 `ChainBuff`·'사미의 의지' `Lasso` — 아래 「투사체를 기다리는 적 스킬 넷」.
    투사체가 끝난 뒤에도 **능력 시간이 남았으면 그만큼 더 시전한다**: `_waitForAnimEndWhenProjectileInvalid`가 꺼져 있으면 `m_cachedDuration` − 시전 시작부터 지난 시간이
    양수일 때 그만큼 기다린 뒤 끝난다(`_minPostDelayWhenProjectileInvalid`는 그 플래그가 켜졌을 때만 읽힘; 2026-11-14 공식 클라에서 확인). 우리 값은 `castLength`
    (W `C4`는 클립 4.8초가 투사체 3.2초보다 길어 4.8초). 클립 없는 채널도 공격 시간만큼은 시전한다(2026-11-14, 공식 클라에서 확인: `RangedAttack.OnCastStart` →
    `AbstractBasicAttack` → `AbstractAnimatedAbility` → `EasyToStartAbility.OnCastStart`가 `AbilityStandard.OnCastStart`의 재생 속도 갱신 — 클립이 없으면 `m_attackTime` =
    공격 시간 — 뒤에 `m_cachedDuration` = `GetDuration` = `m_attackTime`; 이전 우리 값 0 [가정이었음]): 넷 다 `_timeMode` 0이라 적의 공격 간격 — 살카즈 왕정군 정예 캐스터
    `DeathEye` 4초·'사미의 의지' `Lasso` 6초·'염의 가호' 2.5초·축제 재즈 연주가 `fire` 1초. 채널(투사체)이 그보다 일찍 끝날 때만 차이 난다: 정예 캐스터의 대상이 죽거나
    철수하면 시전 시작 4초까지 서 있다. 시험 `test/content/enemy-skill-proj-wait.test.js` 「its target gone early」.
  - 병렬·선택 묶음(2026-11-20, 공식 클라에서 확인 — 이전: 시전 길이 0 [가정이었음]): 병렬 묶음(`AbilityParallelGroup`)은 준비된 자식을 모두 한꺼번에 시전하고
    (`CastToTarget`: 자식마다 `isReady`면 시전, 시작한 수를 `m_remainingJobCnt`에) 자식이 끝날 때마다 하나씩 세어 마지막 자식이 끝날 때 끝난다(`_OnSubAbilityFinished`)
    → 가장 긴 자식. `_finishAllAbilitiesIfOneFinish`면 `_mainAbility`가 끝날 때(없으면 아무 자식이든 처음 끝날 때) 시전 중인 다른 자식을 같은 이유로 끝내(`DoFinish`)
    그 자식의 길이다 — 살카즈 부패의 전차 `PollutedRangedAtk`는 주 능력이 없어 `Attack` 1초 클립이 끝날 때(키트가 공격 훅으로 쏘므로 공격 차례 시전은 아님). 선택 묶음
    (`AbilitySelectableGroup`)은 시전마다 자식 하나(`_DoCastInternal`: 준비됐고 제 트리거가 대상을 찾은 첫 설정, `_selectAbilitySequentially`면 차례의 것)를 시전하고 그 자식이
    끝날 때 끝난다 → 그 자식의 길이. 이 모드에서 공격 차례로 시전되는 것은 가상적: 고치 숨은 핵심의 【비참한 비】(`AcidRain`, 차례로 `Left`·`Right` — 둘 다 `Skill_2`
    1.833초, `_timeMode` 1)뿐이라 1.833초 서서 시전하고 그동안 일반 공격이 없다(쿨 30초는 시전 끝에서). 묶음 자체의 앞뒤 대기는 없다(`CastToTarget`이 기반 코루틴을
    부르지 않고 `StartCastingInternal`만). 데이터: `attack_timing.py cast_fields`가 선택 묶음의 자식(`_abilityConfigs[i]._ability`)·`seqSel`, 병렬 묶음의 `one`·`main`을
    읽는다. 투사체 기다림은 모두 키트가 끝을 안다(2026-11-14 — 데이터의 `proj` 일곱 가운데 '염의 가호'는 아군 소환물 키트, 살카즈 후예 기술자 `charge_gunctrl`은 이 모드에
    충전할 부포가 없어 시전 안 함). 시험 `test/content/enemy-skill-cast-length.test.js`, `test/seasons-act3-enemies.test.js` 「…【悲惨之雨】…」.
  - **끊긴 시전**: 기절·빙결·수면·공중 띄우기·강제 이동(失衡)·공포·필드 이탈이 시전을 끊으면(`ai.js cutEnemySwing` → 훅 `enemySkillCut`) 그 스킬의 쿨이 그때 다시 돈다 — 클라의
    `AttackState.OnExit` → `InterruptIfNot` → `FinishIfNot(1)`이고 `EnemySkill._OnCastFinish`는 이유와 상관없이 `m_cooldownTimer.Reset`·(`resetMain`이면) 주 공격
    `ResetCooldown`을 한다(이전: 끊겨도 쿨 + 시전 길이 그대로). '즈자이' `ShieldBurst`는 방벽 마지막 층이 깨지면(`InterruptEnemyAbility`) 시전이 끝나고, 시전이 끊기면
    방벽(`BuffDuringCasting`)도 폭발 없이 사라진다. 무장 해제(缴械)·전율(战栗, 막혔을 때)은 새 시전(일반 공격·스킬)만 막고 돌던 것은 끊지 않는다 — 하던
    일반 휘두름도 제 타격 프레임에 치고 후딜까지 서 있으며, 스킬 시전도 이어진다(키트가 제 채널 동안 缴械를 붙여 「그동안 일반 공격 없음」으로 쓴다: 부패한
    기사 `ChargeAttack`·검은 뿔의 루울 `skill`). 공식 클라에서 확인(2026-11-20): 적은 缴械(`DISARMED`, 무적이면 빼고; `FORCE_DISARMED`는 늘)를
    `Entity.get_canUseAtkOrCbt`로, 战栗(`DISARMED_COMBAT`)을 `Enemy.get_combatable`로만 읽고, 이를 묻는 것은 새 시전을 고를 때(`Enemy._SearchAttackTarget`·
    `AttackWrapper.SearchTarget`/`get_isValid`·`CombatWrapper.PickCombatAbility`/`_PickAbility`/`get_isValid`)와 전투 능력이 끝난 뒤(`CombatFinishCallback`)뿐이다 —
    `Enemy.States.AttackState.OnTick`·`CombatState.OnTick`은 공중 띄우기·기절·빙결·마비 진동만 보고 시전한 능력이 `isCasting`이면 그대로 두며, 이상 상태 변경
    이벤트(`ON_ABNORMALFLAG_DIRTY`)에 시전을 끊는 쪽은 없고, 능력의 주문(`AbilityStandard.OnSpellStart`)이 묻는 `Enemy.CanDoAbilitySpellOn`은 마비만 본다.
    PRTS 异常效果 「正在进行的普通攻击将被中断」은 오퍼레이터 쪽이다(`Character.States.AttackState.OnTick`이 `canUseAtkOrCbt`를 봄 — 우리 `ai.js updateAlly`).
    이전: 적의 일반 휘두름도 끊었다(PRTS 문구를 적에게도 씀). 강제 시전이 하던 일을 끊는 키트(`_interruptCurAbility`: 궤핵의 집양자·이형의 집양자 `enemy_1436_dsdivi`)는 일반 휘두름도 제가 끊는다(`enemies/reborn.js`).
    시험: `test/sim/feedback5-enemy-swing.test.js` 「缴械 / 战栗 do not cut the swing running」.
  - **효과가 나는 때** (2026-11-20, 공식 클라에서 확인 — 이전: 아래 키트들은 시전 시작에 효과를 냈고 끊긴 시전도 맞혔다 [가정이었음]): 능력은 주문(효과) 전에
    한 프레임을 기다린다(`EasyToStartAbility.OnCastStart` → `<OnWaitForPreDelay>` → 주문; 공격 능력·`AnimatedActionTo*`·`GloballUniqueBuffAbility` 모두).
    `content/enemies/helpers.js castStrikeAt`(`content/enemies.js`가 다시 내보냄)이 그 때를 센다: 클립이 있고 공격 이벤트를 기다리면(`_waitForAttackEvent` 1) 클립의 첫 `OnAttack` × 시전 배율(시전 길이 ÷ 클립),
    이벤트가 없는 클립·클립 없는 능력은 시전 끝(`WaitForNextEvent`가 `m_cachedDuration`까지), 기다리지 않으면(`wait` 0) `_preDelay` × 배율, 세 부분 채널은 그 클립들이
    도는 차례대로 첫 `OnAttack`(2026-11-20 넓힘 — 채널 능력은 제 클립이 없고 `ThreePartChannelingAnimation`이 시작·루프·끝 클립을 능력 시간에 맞춰 틀며(`UpdatePlaybackSpeed`: 시작+끝이
    더 길면 둘을 줄이고 루프 0), 모델의 Spine `OnAttack`은 어느 클립에서든 엔티티의 공격 이벤트다(`SpineAnimator._OnEvent`): 시작 클립의 것(가상적: 흑운 `KillOthers` 0.633초,
    '사미의 의지' `Lasso` 1초), 없으면 루프, 없으면 끝 클립(시전 길이 − 끝 클립 + 그 프레임: 자로, '늑대 군주' `FearCage` 5 − 1 + 0.367 = 4.367초째), 없으면 시전 끝; 이벤트를
    기다리지 않는 채널(`_waitForAttackEvent` 0)은 `_preDelay` 뒤 — 가상적: 총(숨은 핵심) [종말의 포교] 바로, 응집된 영혼의 잔해 `Laser` 0.2초; 이전: 끝 클립만 보고 시작 클립·`_preDelay`를
    안 봄), `ActiveBuffAbility`는
    고정 업데이트 한 번 뒤, 선택 묶음은 그 자식의 것, 순차 묶음은 앞 자식들 뒤 마지막 자식의 것. 키트가 `atStrike`(`enemies/archetypes.js skill`)라고 하면 엔진이 공격 차례
    시전의 `fire`를 그 프레임에 부르고, 그 전에 시전이 끊기거나(기절 등, `ab.casting`이 바뀜) 적이 사라지면 부르지 않는다; 시작에 할 일이 따로 있는 키트는 `fire`에서 그것을
    하고 효과를 `enemies/helpers.js atCastEvent`로 미룬다(간이 사육 원석충 `StartRun`: 형태 표시는 시작, `Run` 모드·달리기는 `Skill_Begin` 끝 1초). 옮긴 것:
    칭밍·탕황 `InvisibleShield`(0.7초), 크라운슬레이어 순간이동(1틱), 래트킹 【唱沙】(1.967초)·【沙狱】(0.667초), 머드락(적) 방벽 갱신(0.733초), 쇠퇴한 기사 폭발 화살(1초째 발사),
    '어벤져' 【돌진】(`Skill_Begin` 끝 0.567초), 길을 잃은 거대 석상 바위(1.067초째 발사), 제트맨 이륙(1틱), '툼스톤' 방벽(0.3초), '즈자이' 십자 공격(0.5초), 데겐블레허 순간이동(1틱)·
    【肆虐风雪】(0.633·0.667초, 공격 간격에 맞춰 줄면 함께), 자로 【溶血骇惧】(4.367초), '산크타의 긍지' 祈祷邀约(1초), 문드러진 응집 사도 `BornBugs`(기다리지 않음 — 시작 그대로).
    보스(2026-11-20 옮김): 살비엔토 주교 퀸투스 10개(세 형태 같은 클립 — [파도] 0.333초, [붕괴] 0.933초(1초 뒤 타격은 거기서부터), [생식 단절] 0.667초, [종족 폭발] 1.633초(4초 뒤
    LP는 거기서부터)), 루시안 광역 0.5초·순간이동 1틱, 불길한 환영 광역 0.467초, 가상적: 투구 [치명적인 재난] 1.233초·[죽음의 무리] 2.133초, 검·망치 던지기(`Launch_Begin`
    끝 1.367초 — 이벤트 없음), 흑운 전탄 발사 1초(순차 묶음: 버프 능력 1틱 + `Skill_2` 0.933초), 총 [최종 처벌] 1틱, 관 [열관의 연주] 1.533초(세 발은 거기서 0.25초 간격),
    현 [단현의 연주] 2.033초, 알리스테어 [왕권 호령] 0.9초·[척퇴] 4.3초, '사미의 의지' `Doom` 2초, 기계 `SommonSquad` 2초·`LaunchArmor` 2.5초(10초 시전에 늘린 `B_Skill_2`의
    0.833초)·`SkSummonArmor` 2.5초(`A_Skill_2` 끝), 고치 `Net` 1.033초·【비참한 비】 1.833초(자식 클립 끝), 지느러미 `Discharge` 2.433초. SP로 시전하는 것(관·현·알리스테어
    [왕권 호령]·기계 `SommonSquad`·`SkSummonArmor`)은 SP를 시전 시작에 쓰고 효과만 그 프레임에 낸다(`bosses.js atSpell` — 엔진의 `atStrike`와 같은 판정).
    채널·투사체 기다림(2026-11-20 옮김): 시작에 할 일이 있는 키트는 `atStrike`를 함수로 주고(`fire`가 시작 — 시전 동안의 `BuffDuringCasting`·처음 고른 대상, 함수가 주문)
    엔진이 같은 판정으로 부른다. 투사체를 기다리는 `RangedAttack`도 주문(발사)은 같은 프레임이고 기다림은 그 뒤다(`RangedAttack`은 `<OnWaitForPostDelay>`만 덮어씀). 강화 석궁 기습자
    `CrossAttack` 1.467초(드러남은 시작; 이전 PRTS 「蓄力1.4s」, 그 사이 침묵에도 안 쐈음 [가정이었음] — 침묵은 시전을 끊지 않음), W `C4` 0.6초, 함락의 제사장 `ChainBuff` `Skill`의
    0.467초, '즈자이' `ShieldBurst` 폭발(방벽은 시작부터 시전 끝까지, 폭발은 `Skill_02_End` 프레임 — `duration` − 0.3초; 이전: 마지막 층이 끝날 때), 부패한 기사 `ChargeAttack`
    내려찍기(`duration` − 1.033초, 시작 때 저지자 칸의 십자; 이전 `duration`), 검은 뿔의 루울 `skill` 충돌(`duration` − 0.9초; 이전 `duration`), 응집된 영혼의 잔해 `Laser`(0.2초 —
    키트가 같은 값을 따로 들고 있던 것), 가상적: 흑운 `KillOthers` 지연 포식(0.633초; 이전 0.5초 [가정이었음] — 스스로의 속박은 시작), '사미의 의지' `Lasso` 올가미(1초).
    총(숨은 핵심) [종말의 포교]는 기다리지 않아 그대로(시작).
    **시작에 고르는 대상**(2026-11-20, 공식 클라에서 확인 — 프리팹의 능력 `_selectTargetTiming`·`_selectTargetSource`; 이전: 아래 키트는 효과 프레임에 대상을
    다시 골랐다 [가정이었음]): `_selectTargetTiming` 0(AT_BEGINING)인 능력은 시전할 때(`AbilityStandard.CastToTarget` → `UpdateTargets`) 대상을 정하고, 주문은 그 가운데
    아직 살아서 필드에 있는 것에만 간다(`DoCastOnTargets`: `ValidAndAlive`) — 그 사이 쓰러지거나 물러난 대상을 다른 유닛으로 바꾸지 않고, 사이에 범위로 들어온 유닛은 안 맞는다.
    1·3(BEFORE_SPELL_START 등)만 주문 때 다시 고른다(이 모드 적 스킬에서는 데겐블레허 `CircleAttack`·`CircleAttack2`, 자로 `FearCage`, '즈자이' `ShieldBurst`, 가상적: 흑운
    `FireWeapon`의 `Fire`, 가상적: 투구 `1`, '사미의 의지' `Doom`, 가상적: 고치 `Net`, 알리스테어 `Suicide` 등 — 그대로 주문 때). 키트는 `atStrike`를 함수로 주고 `fire`(시작)에서
    고른다: W `C4`(모드 Default 하나·T1 셋), 함락의 제사장 `ChainBuff`(첫 적 — 다음 도약은 전처럼 닿을 때), 쇠퇴한 기사 폭발 화살(셋), 길을 잃은 거대 석상 `StunAttack`(입력 대상,
    `_selectTargetSource` 2), 래트킹 【唱沙】·【沙狱】(입력 점 `_selectTargetSource` 3 — 대상이 사라졌으면 시작 때 그 자리, `_emitToInputPosWhenTargetIsInvalid`),
    '즈자이' 십자 공격(가장 가까운 하나, 두 번째 형태는 가장 먼 하나도 — 사라졌으면 시작 때 그 칸), '산크타의 긍지' 祈祷邀约(전장 전체), 루시안·불길한 환영 광역, 가상적: 지느러미
    `Discharge`, '사미의 의지' `Lasso`, 가상적: 기계 `SommonSquad`(`atSpell`). 이미 시작에 잡던 것: 가상적: 흑운 `KillOthers`, 강화 석궁 기습자, 고정밀 런디니움 방위군 자주포,
    응집된 영혼의 잔해, 부패한 기사·검은 뿔의 루울(저지자). 대상이 없는 것(순간이동·자기 버프·방벽·소환): 그대로.
    보스(2026-11-21, 공식 클라에서 확인 — 적 프리팹의 능력·버프 템플릿; 이전: 모두 주문 때 골랐다 [가정이었음]):
    살비엔토 주교 퀸투스 [파도]·[붕괴](`Tidewater`·`Rockfall`, G1·G2도 — `MeleeAttack` 자신의 선택자, 출처 1)는 시작에 고르고 주문(0.333초·0.933초)은 그 가운데
    살아서 필드에 있는 것에만([붕괴]의 1초 뒤 피해는 그 버프 `dslily_rockfall[damage]`). 알리스테어 [왕권 호령](`equip` 출처 2 입력 대상·`equipA` 출처 1, 둘 다 대상 하나에
    `_alwaysIncludeTarget`)은 시작에 고른 대상에게 `Skill_1` 0.9초에 쏜다 — 그 사이 대상이 사라지면 `_allowNoTarget`이 없어 `_emitToInputRootTileWhenTargetIsInvalid`도 안
    쓰이므로(`RangedAttack.DoCastOnTargets`) 투사체가 없다: 십자 타격도 장비 떨굼도 없음. 가상적: 관 [열관의 연주](`MultiRangedAttack`)·가상적: 현 [단현의 연주](`RangedAttack`, 출처 2)는
    시작 때 그 형태의 '여음'들에게, 그 사이 소환된 여음은 안 맞는다(SP는 전처럼 시작에 씀). 가상적: 고치 [비참한 비](`AbilitySelectableGroup` `_selectAbilitySequentially`의
    `Left`·`Right` = `AttachListenerToTileAbility` : `CastOnTileAbility`)는 차례(왼쪽·오른쪽)와 칸을 시작에 정하고(칸은 `UpdateTargets`, `DoCastOnTargets`는 정한 칸마다
    검사 없이) `Skill_2` 프레임에 그 칸에 비를 내린다 — 끊긴 시전도 차례를 쓴다(이전: 주문 때 차례를 넘기고 그 필드의 지상 유닛을 봄). 가상적: 검·망치 던지기(`Skills/1`)는
    대상이 능력의 것이 아니다: 능력 선택자는 `SelfSelector`이고, 돌진할 칸은 시전 끝(`BuffToOwner` `_runActionOnEvent` 3 ON_CAST_END)에 붙는 버프 `acstma_s_1`·`acstmb_s_1`의
    `ON_BUFF_START`가 공용 능력 `FindCharacter`의 선택자로 그때 고른다 — 키트가 고르는 때(`Launch_Begin` 끝 1.367초 = 시전 끝)와 같아 그대로.
    재발 방지: `test/content/enemy-skill-strike.test.js` 「targets taken as the cast begins」·「the first enemy of the chain」, `test/content/enemies_bosses.test.js`
    「boss skills take their targets as the cast begins」.
    **래트킹·'즈자이'의 투사체**(2026-11-21, 공식 클라에서 확인 — `[uc]projectiles`의 투사체 프리팹·`BoxCollider2D`, 적 프리팹의 능력 `_activeBuffs`, 버프 템플릿;
    이전: [모래의 노래] 십자 1칸, [모래 지옥] 주문 때 반지름 1 안 유닛에게만 15초 디버프·초당 피해 [가정이었음]): 래트킹 [모래의 노래]【唱沙】·[모래 지옥]【沙狱】(`projectile_mousek_s1`·`_s2`)과 '즈자이'
    [경천위지](`projectile_enemy_xi_s`)은 모두 `AttachToTarget`이라 쏠 때 대상(없으면 입력 점) 위에 놓이고 다음 틱에 닿는다(자료 `proj` ATTACH·`land` 0, '즈자이'는
    `_immediatelyReach`) — 날아가는 시간이 없어 주문 다음 단계가 타격이다(2026-12-11, 전: 주문 프레임 — 「투사체가 닿고 멈추는 때」). 맞는 범위는 투사체의 충돌체다(지상·공중 `targetMotion` 3, `_ignoreCamouflage`, 무시할 수 없는 선택 아님 —
    범위 선택): [모래의 노래] `Range` 1×7·7×1 십자(가운데에서 3칸, 물리 `damage` — `mouse_s_1` `instant_damage_physical[splash]`), [경천위지] `TileSelector` 1×5·5×1(2칸 —
    이전 값 그대로). [모래 지옥] 투사체는 놓인 자리에 머물러(`_followTarget` 없음) 수명 `_lifeTime` 15초 동안, 닿은 때부터 1초(31틱)마다(`SelectorHitBehaviour` `_interval` 1,
    `_waitFirstPeriod` 꺼짐 — 15번) 3×3 상자 안 아군 전부(선택자 `_limitTargetNum` 꺼짐 — `_maxNum` 1은 안 쓰임; `_keepAlreadyHitTime` 1은 주기와 같아 막지 않음:
    `Projectile.CheckTargetAlreadyHit`는 기록한 시각이 지금보다 뒤일 때만 참)에게 능력의 활성 버프 둘을 건다 — `mousek_s_2[damage]`(`instant_damage_magic[buff]`, 아츠
    `damage` 한 번)와 `mousek_s_2[debuff]`(공격력 `atk`, `duration` 15초, `overrideType` 2 UNIQUE라 지니는 동안은 새로 걸리지도 갱신되지도 않음). 그래서 뒤에 들어온 유닛도
    맞고, 나간 유닛은 더 맞지 않으며, 맞는 것이 선택이라 그동안 이륙한 아군은 건너뛴다. 래트킹이 쓰러져도 계속된다(`_stopWhenSourceInvalid` 꺼짐). 코드
    `enemies/leaders.js` `alliesInBoxes`(충돌체가 상자에 닿는 아군).
    화면(2026-11-26, 공식 클라에서 확인 — `[uc]projectiles`의 `projectile_mousek_s2`, 래트킹 프리팹, 이펙트 프리팹 `mousek_skill_02_range`): [모래 지옥]
    투사체는 머무는 동안 제 이펙트가 없다(`_mainEffect` 빔, 시작·도착·멈춤 이펙트 없음) — 맞힐 때마다 `_effectsWhenHit` `mousek_attack_01_hit`를 맞은 유닛에
    만들 뿐이다(`_onlyPlayHitEffectOnce` 꺼짐, 15초 동안 주기마다). 구역으로 보이는 둥근 모래 폭풍은 능력의 시전 대상 이펙트 `mousek_skill_02_range`
    (`_castTargetEffects`, 시전 시작에 대상 위에 — fx.md 「시전 대상 이펙트」)다: 반지름 약 1.37칸의 반구, 약 1.46칸의 원기둥, 4×4칸 바닥 판이 돌아
    3×3 상자보다 조금 넓은 원으로 보인다. 그래서 시뮬의 'zone'(`kind` sandStorm, r 1.5)은 키트가 능력 이름 `SandStorm`을 직접 실어 투사체의 구역으로
    보내고(시전자 `caster`가 없음 — 전에는 `Battle.fx`가 시전 중의 fx로 능력과 시전자를 붙여 적 스킬 길로 갔다), 렌더 `fxgame.js eprojAreaFx`는
    그 투사체에 이펙트가 없고 시전 대상 이펙트가 추출돼 있으면 대체 원을 안 그리며(전과 같음), 제자리에 선 구역의 맞은 이펙트를 구역이 끝날 때까지
    그 구역 안 유닛의 'dmg'마다 튼다(`ezoneHit`; 전에는 시전 3초 안의 것만 — 15번 중 4번). 이펙트가 없을 때(품질 낮음·미추출)의 대체 원 r 1.5는 공식의
    둥근 폭풍과 크기가 같아 그대로 둔다. 래트킹이 쓰러진 뒤의 맞은 이펙트는 그 뷰가 없어 안 나온다(공식은 `_stopWhenSourceInvalid` 꺼짐이라 계속 [추정·화면: 출처 없이
    `CreateEffect`가 만드는지 안 봄]). 시전 대상 이펙트는 제 길이대로 남는다(2026-12-07, 공식 클라에서 확인 — fx.md 「붙는 지점 크기·멈춤·끝 시간」 제 길이: 예전에는
    추출의 `duration` 상한 10초가 입자 16초·클립 18.1초짜리를 10.5초에 멈춤). 렌더는 클립 끝(18.1초)에 끝나고 공식은 입자가 다 죽는 약 16초에 끝난다(클립을 안 봄 — 같은 절). [화면 미확인]
    재발 방지: `test/render/mousek-sandstorm-fx.test.js`(실제 키트의 사건 → 렌더: 대체 원 없음, 15초 동안 맞은 이펙트, 추출 바인딩).
    재발 방지: `test/content/enemies_bosses.test.js` 「enemy_1509_mousek」(자료의 ATTACH·`land` 0을 단언하므로 투사체가 날아가게 바뀌면 여기서 멈춤 — 그때 `shoot`으로),
    `test/sim/feedback1f-liftoff.test.js` 「F3 review 2」.
    **'즈자이'의 표식**(2026-11-21, 공식 클라에서 확인 — 적 프리팹 `enemy_1517_xi`·`enemy_database`; 이전: 키트가 이 스킬을 안 써 표식도 그 시전도 없었다): 모드마다
    표식 스킬이 하나 있다 — Default `CrossAttackMark`(`GloballUniqueBuffAbility`, 버프 `enemy_xi_mark[a]`를 가장 가까운 유닛에, 선택자 `_postFilter` 11·필드 전체), Reborn
    `CrossAttackMarkReborn`(`AbilityParallelGroup`: `MaxDist` `enemy_xi_mark[a]` 가장 먼 유닛·`MinDist` `enemy_xi_mark[b]` 가장 가까운 유닛). 버프 템플릿이 `empty`라 수치는
    없고, 이펙트 `enemy_xi_skill_01_buff_02`(소리 신호 `enemy_xi_mark_audio`는 뱅크가 없어 무음 — 둘째 형태의 시전음은 audio.md 「적 소리」 적 스킬의 신호 id)로 다음 [경천위지]가 갈 유닛(십자 공격의 선택자와 같은 거름)을 보여 준다. 스킬은 우선순위 1(십자·방벽은 0)·
    처음 쿨 0·`_maxTriggerTime` 1이라, 형태마다 필드에 유닛이 있는 첫 공격 차례에 일반 공격 대신 한 번 시전된다 — 클립이 없고 `_timeMode` 2·`_cooldown` 0이라 서 있는 시간은
    없지만 시전 끝에 일반 공격 쿨이 처음부터 다시 돈다(`_resetMainAbilityCdWhenCastEnd`·`_resetCdWaitFirstPeriod`): 첫 일반 공격이 공격 간격 하나 늦다. 능력은 주문에서
    시작만 하고(`OnSpellStart` → `m_startCheck`) 그 뒤 매 틱(`OnTick` → `_DoUpdateTarget`) 선택자의 첫 유닛으로 버프를 옮긴다 — 다른 유닛이 골라지거나 지니던 유닛이 사라지면
    옮기고, 아무도 없으면 그대로 둔다(`_removeBuffsIfNoValidTarget` 꺼짐). 떼어질 때(`OnDetached`: 부활 때의 모드 전환, 퇴장) 버프도 지운다. 투사체 `projectile_enemy_xi_s`의
    `TileSelectorHitBehaviour`(TileSelector `_maxNum` 2·`_alwaysRandomInTheEnd`)는 표식과 상관없다: 고른 칸마다 투사체 동작(`Projectile.RunActions` 사건 2)만 돌리는데, 그
    동작은 능력의 `SwitchDynamicBuffTileMode`(갈대 칸의 晦明(밝음·어둠) 속성 뒤집기)이고 이 모드에는 그런 칸이 없다. 코드 `enemies/leaders.js` `uniqueBuff`·`kitXi`(표식 키 `ab:xiMark`,
    `ab:xiMark2[a]`·`[b]`, `fxTag` `buff:enemy_xi_mark[a]`·`[b]`). 재발 방지: `test/content/enemies_bosses.test.js` 「casts its 纬地经天 mark」,
    `test/content/xi-post-reborn.test.js` 「real match path: 自在 marks the operator」.
    화면(2026-11-26; 이전: 바인딩에 그 버프가 없어 표식 이펙트가 안 그려짐): 표식 상태는 `fxTag`와 출처('즈자이')를 실어, `render/fxstatus.js`가 그 출처 적의 바인딩
    `buffFx`로 유닛 위에 버프가 있는 동안 그린다. 바인딩 추출 `enemy_bindings.py`가 능력의 `_uniqueBuff`(버프 하나, 목록 아님)를 `uniqueBuffs`로 읽어 그 키로 묶는다
    (`enemy_xi_mark[a]#0`·`#1`·`[b]` → `enemy_xi_skill_01_buff_02`; 두 시즌 348종 중 '즈자이'·래트킹 둘만 늘어남). [화면 미확인]
    재발 방지: 원인 제거 — `enemy_bindings.py`가 `_uniqueBuff`를 읽음; `test/render/xi-mark-fx.test.js`(실제 키트의 상태 → 출처 바인딩 렌더, 추출 바인딩).
    **래트킹의 표식**(2026-11-21, 공식 클라에서 확인 — 적 프리팹 `enemy_1509_mousek`·`enemy_database`; 이전: 키트가 `Skills/Mark`를 안 써 표식도 그 시전도 없었다): `Skills/Mark`는
    `AbilityParallelGroup`(`_timeMode` 1, `_finishAllAbilitiesIfOneFinish` 없음)에 '즈자이'와 같은 `GloballUniqueBuffAbility` 둘이다 — `MaxHpAsc`(선택자 `_postFilter` 20 = 최대 HP가
    가장 낮은 유닛, 필드 전체)가 `mousek_mark[a]`(이펙트 `mousek_skill_02_buff`)를, `MaxHpDes`(`_postFilter` 19 = 가장 높은 유닛)가 `mousek_mark[b]`(`mousek_skill_01_buff`)를 건다.
    [모래 지옥]·[모래의 노래]의 선택자와 같은 거름이라 다음에 그 둘이 갈 유닛을 보여 준다. 템플릿 `empty`라 수치가 없고 소리(`audioSignal`)도 없다. 스킬은 우선순위 1(두 스킬은 0)·
    처음 쿨 1초·쿨 9999초·`_maxTriggerTime` 1이고 트리거는 `MaxHpAsc`의 선택자라, 1초부터 필드에 유닛이 있는 첫 공격 차례에 일반 공격 대신 한 번 시전된다. 둘 다 `Skill_1`을
    틀고(`_timeMode` 1, 클립 2.333초 — 그동안 서 있음) 클립의 공격 이벤트(1.967초)에 주문해 표식을 시작한다(`_waitForAttackEvent` 1 — `MaxHpDes`의 `_preDelay` 0.667은 읽히지
    않음: `EasyToStartAbility.<OnWaitForPreDelay>`). 그 전에 끊기면 아무도 표식받지 않고, 시전 시작에 횟수가 세어져(`EnemySkill.CastToTarget`) 다시 시전하지 않는다.
    '즈자이'와 달리 `_resetMainAbilityCdWhenCastEnd`가 없어 일반 공격 간격은 시전 시작부터 돈다. 표식은 모드 밖(`Skills`)에 있어 방벽이 깨진 모드 전환에도 남고 퇴장 때 지워진다.
    코드 `enemies/leaders.js` `kitLeaderMisc` `enemy_1509_mousek`(`uniqueBuff`, 표식 키 `ab:mousekMark[a]`·`[b]`, `fxTag` `buff:mousek_mark[a]`·`[b]`). 재발 방지:
    `test/content/enemies_bosses.test.js` 「casts Skills/Mark once」·「real match path: 鼠王 casts Skills/Mark」.
    주문 때 자식마다 시전 시작에 고른 대상(살아 필드에 있으면)에 HIT 신호를 낸다(fx `enemySkillHit`, 2026-11-28) — 소리는 audio.md 「적 소리」 래트킹의 표식 소리.
    화면은 위 '즈자이'와 같은 길(2026-11-26): `mousek_mark[a]` → `mousek_skill_02_buff`, `[b]` → `mousek_skill_01_buff`가 출처 바인딩으로 표식받은 유닛 위에. [화면 미확인]
    재발 방지: `test/render/xi-mark-fx.test.js`.
    데이터: `build-data.mjs enemySkillCast`가 `wait` 0·`pre`(`_preDelay`, 채널도)와 채널 클립의 `chanBegin`·`chanLoop`·`chanEnd`(`dur`·`hit`)를 싣는다(`attack_timing.py cast_fields`가
    채널 능력의 `_waitForAttackEvent`·`_preDelay`를 읽음). 재발 방지:
    `test/content/enemy-skill-strike.test.js`(두 시즌 공격 차례 스킬 전부 — 프레임이 0보다 늦은데 `atStrike`가 아니면 예외 목록의 이유가 있어야 함).
    키트 자체 타이머였던 둘(2026-11-20 옮김, 공식 클라에서 확인 — 프리팹·`[uc]projectiles` 투사체·버프 템플릿; 이전: 시작부터 효과를 냄 [가정이었음]):
    고정밀 런디니움 방위군 자주포 `Cannon`은 함수형 `atStrike` — 대상(사거리 안 최대 HP가 가장 높은 아군)은 시작에 잡고, `BuffDuringCastingFixed` `stmgun_s[immunes]`(失衡·기절·빙결·
    공중 띄우기·수면 면역)는 시전 내내(클립 `Skill` 10초, 끊기면 그때까지 — 이전: 포격 5초 동안), 클립의 4.033초에 투사체 `projectile_enemy_stmgun_s`가 그 대상에 붙어(`AttachToTarget`,
    바로 닿음; 대상이 사라졌으면 그 자리 `_emitToInputPosWhenTargetIsInvalid`) 구역을 띄우고, 그 뒤 0.5초마다(`SelectorHitBehaviour` `_interval` 0.5·`_waitFirstPeriod`) 3×3(`x-4`)
    안 HP 비율이 가장 높은 아군을 최대 10번 고른다(`_maxHitNum`, 수명 6초, 자주포가 쓰러지면 멈춤 `_stopWhenSourceInvalid`). 고른 타격 자체는 피해가 없고(공격의 `_atkScale` 0 ×
    `atk_scale` — `AbstractBasicAttack.DoSetData`가 둘을 곱함) 능력의 활성 버프 `enemy_stmgun_s[damage]`를 그 아군에 붙이며, 버프가 0.2초 뒤 한 번(`triggerInterval` 0.2,
    `waitFirstTriggerInterval`) 마법 피해 공격력 × `atk_scale`를 낸다 — 첫 피해는 시전 시작 4.733초째. 살카즈 왕정군 정예 캐스터 `DeathEye`는 순차 묶음의 앞 자식(`LineAttack`)이
    투사체를 기다려 다음 자식의 때가 정해지지 않으므로 `castStrikeAt`이 null을 준다(앞 자식이 `proj`인 순차 묶음 — 두 시즌에 이것뿐). 키트가 스스로 센다: 대상은 시작에,
    `LineAttack`은 이벤트를 기다리지 않아 `_preDelay` 0.6초 뒤 줄(`projectile_enemy_dwlock_line`, `HarpoonMovement` 속도 8 — 중심 사이 거리 ÷ 8)을 쏘고, 닿으면 연결(`LassoProjectile.DoLink`:
    고정 틱마다 치되 같은 대상은 `_keepAlreadyHitTime` 1초 뒤에 다시 — 닿을 때 첫 타격, 그 뒤 1초마다, 타격 수는 전처럼 `hit_duration` 8)이 연결 수명 8초 동안 이어지고, 그 끝에
    `ChargeAttack`(`_timeMode` 2·`_cooldown` 0)이 바로 군체 凋亡을 낸다(이전: 시작부터 1초째 첫 타격, 마지막 타격과 같은 때 폭발). 그 전에 시전이 끊기면 줄도 폭발도 없다.
    화면의 줄도 그 0.6초에 나가 속도 8로 뻗어 연결 때 닿는다(2026-11-26, fx.md 「적 채널 스킬의 줄 투사체」 `elinkLead` — 이전: 키트가 시작에 돌려준 대상으로 시전 시작에 떴다). `atCastEvent`의 기본 때도 `castStrikeAt`이다(2026-11-20 — 이전: 클립 그대로의 `hit`, 없으면 클립 길이라
    `_timeMode` 0 시전이 공격 간격에 맞춰 줄어든 배율·`wait` 0·순차 묶음의 앞 자식을 안 봄): 공격 속도가 올라 클립보다 짧게 도는 속사 경량 석궁병·잔당 악단 드러머·전선 개척자 등은
    줄어든 프레임에, 포트브레이커(`enemy_10123_uareap`) `SkyProjectile` 첫 발은 버프 능력 2틱 + `F_Skill` 0.833초 = 0.9초(키트가 따로 들고 있던 2틱을 지움), 마테오의 근위병 둘째 폭탄은
    첫 폭탄 + (2.033 − 1.867) × 배율. 용맹한 팔라둘리스 `rush`는 `wait` 0이라 주문이 바로지만 `Run` 전환은 `ActionToOwner`의 `_runActionOnEvent` 3(ON_CAST_END)이라
    키트가 시전 끝(`castLength`, `Skill_Begin` 1초)을 따로 준다(공식 클라에서 확인 — 프리팹). 재발 방지: 원인 제거 — 기본 때를 `castStrikeAt` 한 곳에서 셈;
    `test/seasons-act3-enemies.test.js` 「速射轻弩手 attacking quicker than its clip」·「神勇的帕拉杜利斯」.
  적에게는 시간 늦추기
  (`SLOW_DOWN` 속성)가 이 모드에 없어(버프 템플릿·스킬 프리팹 어디에도 없음) `animSlowDown` 갈래는 해당 없음.
  데이터: `tools/local-extract/attack_timing.py`가 적 프리팹 `EnemySkill`(`_familyMask` 있는 MonoBehaviour)과 같은 GameObject의 애니메이션 능력(`_animKey`·`_maxAnimScale`·`_timeMode`
  ·`_cooldown`·`_cooldownKey`)을 `tools/assets/local-attack-timing.json` `enemies[…].skills`에 쓰고, `tools/build-data.mjs` `enemySkillCast`가 `data/enemies.json`
  `skillCast`(스킬 이름 소문자 → `family`·`clip`·`dur`·`max`·`time`·`cd`·`cdKey`·`resetMain`·`waitFirst`, 클립 길이는 `data/assets.json`)로 싣는다(`content/enemies.js castLength`).
  능력 클래스는 직렬화 필드로 가린다(`attack_timing.py cast_fields`): `kind` `buff`(`_waitForCasting`·`_buffs`, `wfc`)·`seq`/`par`/`sel`(`_alwaysNext`·`_finishAllAbilitiesIfOneFinish`·
  `_abilityConfigs`, 자식은 `subs`에 `_abilities` 차례로), `proj`(`_waitForProjectileInvalid`), `miss`(키 표로 푼 클립이 매니페스트에 없음 — 2026-11-14부터 없음, `test/content/enemy-clip-keys.test.js`).
  템플릿 `overrides.skills`도 같은 이름으로 찾는다.
  자기 공격 루프로 일반 공격을 하는 키트(가상적: 관·현, '사미의 의지' — `ab.ownAttack`)는 그 루프의 공격 차례에 같은 훅을 낸다(2026-10-29, 아래 「upstream 0.3.2–0.3.4
  대조 이식 — 적·보스」).
- **일반 공격이 없는 적** (2026-11-03, 공식 클라에서 확인): `AttackWrapper.SearchTarget`은 표가 아니라 `Unit.hasAttack`(= 지금 모드의 `_attack` 능력이 있는지)을
  묻는다. 그래서 ATK 0·`applyWay` NONE이어도 프리팹 모드에 공격 능력이 있는 적('산크타의 긍지' 祈祷邀约, 길조의 비린 — `data/enemies.json` `attackAbility`)은
  휘두르지 않고 공격 차례에만 스킬을 쓴다(`battle/spawns.js`가 그 적의 `profile.noAttack`을 켜지 않고, `ai.js enemyAttack`은 훅만 낸다).
  `SearchTarget`은 그다음 그 공격 능력이 `isReady`인지 본다(`Ability.get_isReady`: 붙어 있고 범주 ACTIVE이고 쿨이 끝남) — 그래서 클립 없는 빈 능력은 클래스가
  가른다(2026-11-20, 공식 클라에서 확인): 문드러진 응집 사도(`enemy_1321_wdarft`)의 `_attack`은 `EmptyActiveAbility`(ACTIVE, 쿨 `EmptyAbility.get_cooldown` 0)라
  늘 준비돼 있고, 공격 트리거 `NeverTrigger`가 대상을 못 찾아도 스킬은 제 트리거(`EnemySkill.CheckTrigger` → `CheckAvailable` 뒤 `AlwaysTrigger`)로 골라진다 —
  `BornBugs`가 공격 차례로, 쿨이 끝나는 대로 시전된다. 그 `_timeMode` 0이라 `Skill` 0.833초 클립을 공격 시간 5초로 늘여 **5초 서서** 시전하고, 쿨 10초는 시전이 끝날 때
  다시 돈다(15초마다 한 번). 이전: 제 쿨 10초마다, 서지 않고 [가정이었음]. 동글이(`enemy_2085_skzjxd`)의 `_attack`은 `EmptyAbility`(PASSIVE)라 준비되는 일이 없어
  공격 차례가 없다. 변형의 베이스 α(`enemy_10081_mpplai`, 첫 모드에 `_attack` 없음)·'갑주를 꿰뚫는 탄환'(`enemy_9016_acstmr`, 전투 능력만)도 차례가 없다. 이 셋의
  스킬은 재능 버프의 `TriggerEnemySkill`이 켠다(공식 클라에서 확인 — 버프 템플릿): 동글이 `Show`는 둘째 모드 `Shield_Back`의 `skzjxd_t[show_trigger]`(아래 「동글이의 두 모드」), 변형의 베이스 α `ChangeToB/C/D`는 `enemy_mpplai_passive_p0`(키트의 피해 횟수 계기), '갑주를 꿰뚫는 탄환' `Boom`은
  `enemy_acstmr[check]`(멈춰 섰고 막히지 않았을 때 — 키트의 도착)로, 키트가 그 계기를 그대로 둔다. 데이터: `attack_timing.py empty_attack`이 첫 모드 `UnitMode._attack`이
  클립 없는 능력이면 그 MonoScript로 `emptyAttack`(`active`·`passive`, 모르는 클래스는 `?`)을 쓰고, `build-data.mjs enemyHasAttackSlot`이 `active`면
  `attackAbility`를 켠다 — 일반 공격 없는 적에게 `?`가 오면 빌드가 멈춘다. 재발 방지: 원인 제거 — `attack_timing.py empty_attack`이 읽음,
  시험 `test/content/enemy-skill-attack-slot.test.js` 「clip-less active ability」.
  형태(프리팹 모드)가 바뀌면 일반 공격 쿨은 비워진다(2026-11-07, 공식 클라에서 확인, 「일반 공격 타이밍」 「적의 모드 전환」; 이전에는 가정으로 이어지게 했다). 클립이 매니페스트에 없다고 시전 길이 0이던 스킬 셋(`enemy_9014_acstma` `2`·`enemy_10065_ftzlc` `onfire`·
  `enemy_10141_xdpeng_2` `switch`)은 키가 프리팹 애니메이터의 키 표로 클립 이름이 되는 것이었다(2026-11-14, 「일반 공격 타이밍」 「적 클립의 키 표」).
- **막힘이 가족을 고른다** (2026-10-22, 제보 「강화 석궁 기습자가 저지됐을 때도 아군을 기절시킨다」, EN 공식 클라에서 직접 확인):
  `Enemy.States.MoveState.OnTick`은 `Enemy.get_blocker`가 있으면 `_SearchAttackTarget`을 부르기 **전에** COMBAT 상태(3)로 바꾼다 → 막힌 적은
  `CombatWrapper._PickAbility`(COMBAT 가족)만, 안 막힌 적은 `AttackWrapper.SearchTarget`(ATTACK 가족)만 스킬을 고른다(`EnemySkill.CheckFamilyMask`, `_familyMask`
  비트 1 ATTACK·2 COMBAT). 우리: `content/enemies.js onSkillSlot`이 `skillCast.family`를 `e.blockedBy`로 거른다. 이미 시작한 시전은 막혀도 계속된다
  (`AttackState.OnTick`에 막힘 검사 없음). 가족 1·2인 스킬 16개 중 동작이 바뀐 것은 重弩突袭者 直击 하나(가족 1: 이전엔 막은 유닛에도 쏴
  기절시켰다). “帝国的甲胄” MultiCombat(가족 2)도 막혔을 때만 쓴다(`content/enemies/special.js vtskTriple`); 나머지(“复仇者” 冲锋·弑君者/锏/卢西恩 闪烁·喷气人 升空·乌顶巨角卢鲁 角力对决)는
  키트 `cond`가 이미 같은 조건이었고, 出场 애니(bornanim·recoveranim)는 키트 스킬이 아니다. 기절 스킬을 가진 다른 적(迷路的巨像·纠缠藤蔓·粉碎攻坚手 등)은
  가족 3이라 막혀도 쓴다(그대로). 테스트 `test/content/enemy-skill-attack-slot.test.js` 「the block picks the skill family」·「real match path: a 重弩突袭者」,
  `enemies_bosses.test.js` “帝国的甲胄”.
- **퀸투스(盐风主教昆图斯) 셋째 형태**: 공격 차례 3.5 s마다 하나 — 【大潮】(쿨 3.5 + 시전 1.667 = 5.167 s)가 차례를 하나 건너 7 s마다, 그 사이 차례는 일반
  공격, 【崩坍】(시전 3 s)·【断裂生殖】(2 s)는 차례 하나를 차지한다. 이전에는 3.5 s마다 일반 공격(2명 × ATK 100 % 물리 + 20 % 신경) **과** 【大潮】(전원 ×
  20 % 법술 + 20 % 신경)가 함께 나가 셋째 형태 출력이 공식의 두 배 가까이였다(첫째·둘째 형태는 스킬 쿨 35~40 s라 차이가 작음). upstream PR #799(열림)는
  퀸투스 스킬만 공격 쿨을 소모시키는 부분 수정이다.
- **휘두름 대신 시전하는 스킬의 클립** (2026-11-14, 공식 클라에서 확인): 키트가 일반 공격의 휘두름으로 스킬 효과를 내는 적은 그 휘두름을 스킬 능력의 클립으로 잰다 —
  키트가 `profile.swingClip`(그 스킬의 `skillCast` 기록)을 넘기면 `ai.js attackClipOf`가 그 휘두름의 타격·길이를 그것으로(`attackTiming`, 공격 시간에 맞춰 늘고 줆).
  액젓 추천자(`enemy_10044_wintun`)의 통 내려찍기: `Skills/BlockedBoom`(ATTACK·COMBAT 가족, `_timeMode` 1)의 `Attack` 1.467초 중 0.7초(이전: M2 `Combat`의
  `B_Attack` 1.2초 중 0.467초), 그 뒤 휘두름은 `B_Attack`. 시험 `test/content/enemies_bosses.test.js` 「the barrel smash swings…」.
- **모드가 꺼진 스킬의 쿨** (2026-11-14, 공식 클라에서 확인): `Enemy.OnSwitchMode`는 떠나는 모드의 스킬(루트가 아닌 `EnemySkill`)을 `Detach`(꺼짐), 들어가는
  모드의 것을 `Attach`하고, `Enemy.OnTick`은 켜진 스킬의 쿨만 센다 — 모드가 꺼진 동안 그 스킬의 쿨은 멈추고, 돌아와도 다시 세지 않는다(`EnemySkill.Init`은 등장·
  재생·`ReInitEnemySkillCoolDown` 노드에서만). 시전 중에 모드가 바뀌면 능력이 끊기고(`_interruptAbilityOnDetach`) 시전 끝(`_OnCastFinish`)의 `Reset(true)`로
  쿨이 한 주기 전체가 된다. 키트는 그 스킬에 `pause(b, e)`를 둔다(`content/enemies.js onTick`). 수둔 닌자(`enemy_10116_ymgtop`)의 `SwitchModeTrigger`(Default
  모드, 쿨 60·처음 10): 회전(M1, `rotate_duration` 60초)이 끝나거나 失衡으로 끊긴 뒤 60초 더 기다려 다시 돈다(이전: 쿨이 회전 중에도 흘러 회전이 끝나자마자 다시 돎).
  시험 같은 파일 「the next spin comes a full cooldown after…」.
- **재능이 강제로 시전하는 스킬·등장 시전** (2026-12-13, 공식 클라에서 확인 — 노드 `Nodes.TriggerEnemySkill.Execute`·`Enemy.TriggerEnemySkill`·`EnemySkill.CheckAvailable`·`Ability.get_isReady`·`PalsyState.CheckSwitchOut`, CN 프리팹 `Skills/<이름>`, 버프 템플릿 `hlchgr_t[skill_trigger]`·`aceel[shield-provider]`): 재능 버프의 `TriggerEnemySkill`은 `_checkSkillReady`면 `EnemySkill.CheckAvailable`(쿨 끝·`_ignoreSilence`가 아니면 침묵 아님·SP — 그리고 그 능력의 `isReady`: 시전 중이면 거짓)을 묻고, `_clearPalsyingBuffBeforeTrigger`면 麻痹 버프를 먼저 지우며(그러면 麻痹 상태도 공격 상태로 나가게 둠), `_interruptCurAbility`면 돌던 휘두름·시전을 끊는다. 시전은 공격 래퍼로(막혔으면 전투 래퍼 — 스킬의 `_familyMask`에 그 가족이 있어야 함), 기절 상태에서는 못 나간다(`StunState.CheckSwitchOut`). 그래서 공격 칸의 시전과 같이 일반 공격의 쿨이 다시 돌고, 시전 길이만큼 서 있고, 스킬의 쿨은 시전 끝에서 다시 돈다 — `content/enemies.js triggerEnemySkill`. 성당 검사(`enemy_10087_hlchgr`) `ForeverEnhance`: 6초마다 강제 시전(탄약이 있고 쌓인 수 < 10), `Skill` 1초 서 있고 탄약은 시전 시작에, 강화는 클립의 공격 사건(`BuffToOwner` `_runActionOnEvent` ON_SPELL_ON, 0.333초)에 — 그 전에 끊기면 강화도 쌓인 수도 없다(`local-patch.js foreverEnhance`; 전에는 6초 틱에 바로 강화하고 0.5초만 멈춤). 가상적: 지느러미(`enemy_9037_aceel`·`_2`) `ShieldGen`: `aceel[shield-provider]`가 0.1초마다 `aceel[shield]`·`aceel[is_blocked]`가 없고 COMBAT 상태가 아니면 강제 시전하고, 공격 칸에서도 시전된다(ATTACK 가족, 우선순위 99, `BuffTrigger` `_checkType` No로 같은 두 버프). `Skill2`(`_timeMode` 0, 공격 시간에 맞춤) 동안 서 있고 보호막은 그 공격 사건에(전에는 시전 없이 바로). 알리스테어, 제국의 여광(`enemy_9032_aclionk`) 【莫非王土】 `store`·`storeA`: 두 가족·쿨 0·우선순위 0인 `EnemySkill`이라 놓인 장비를 고를 수 있는 동안(위 「【莫非王土】 고르는 순서」의 트리거) 공격 칸마다 일반 공격 대신 시전되고(【王权号令】 우선순위 1이 먼저), `Skill_2`(`_timeMode` 0) 동안 서 있다 — 갈래는 시전 시작에, 장비는 클립의 공격 사건에 고른다(`_selectTargetTiming` BEFORE_SPELL_START). 전에는 타이머(첫 장비 2초 뒤라는 옛 가정, 그 뒤 【王权号令】 주기마다 하나)로 시전 없이 활성화했다. 등장 시전: 가상적: 갑주(隐秘核心, `enemy_9013_acstmk_2`) `3`·'갑주를 베는 검'(`enemy_9014_acstma`)·'갑주를 부수는 해머'(`enemy_9015_acstmb`) `2`는 `AlwaysTrigger`·처음 쿨 0·쿨 180000의 `EmptyAnimatedAbility`(`Revive`, 검·해머는 키 `Born` → `Revive`, `_timeMode` 1, 4.433초)라 나오자마자 첫 공격 칸에 시전되어 4.433초 서 있다가 공격한다(`bosses.js entrance`; 검·해머의 것은 Default 모드의 스킬이라 복사본의 `Back_End` 모드에서는 꺼져 시전되지 않는다 — 공격 칸은 이제 꺼진 모드의 스킬(`pause`)을 고르지 않음). 전에는 시전이 없어 곧바로 공격했다. 시험 `test/content/enemy-kit-casts.test.js`, `test/content/enemy-not-cast.test.js`(`OPEN` 비움).
- **공격으로 차는 SP 스킬** (2026-12-13, 공식 클라에서 확인 — 프리팹 `Skills/<이름>`의 `MeleeAttack`·`RangedAttack`·`MultiMeleeAttack` + `EnemySkill`, 표 `sp`
  INCREASE_WHEN_ATTACK): 일반 공격마다 SP +1(`SpController.OnOutputAttackOrHeal`, 침묵 중에도), SP가 차면 다음 공격 칸에서 그 스킬을 **제 클립·길이·타격으로** 시전하고
  시작에 SP를 쓴다(`CheckAvailable`이 SP를 봄). 공용 `content/enemies/archetypes.js spSkill`(타격은 `spSkillHit`: 일반 공격과 같은 공격 피해, 태그 `spSkillHit` — 매 공격 원소
  `ep`·둘째 타격 훅은 건너뜀), 준비 표시 `ReadyEnemySkillEffect`가 있으면 fx `enemySkillReady`(차면 1, 시전 끝·끊김에 0). 분쇄돌격병·리더 `enemy_1045_hammer`·`_2`와
  선원·갑판장 `enemy_1160_hvyslr`·`_2` `stuncombat`(클립은 공격과 같은 `Attack`, 준비 표시), 집착의 넝쿨 `enemy_2052_smgia` `StunAttack`(`Skill` 1.833초), 아머레스
  유니온 숙청소대 `enemy_1183_mlasrt` `PowerAttack`(`Skill` 2초 중 1.5초에 제 투사체 `projectile_enemy_mlasrt_s`, 공격력 ×1.5 + 스킬 블랙보드의 침식, 준비 표시
  `_stopBeforeCast`), 미오 `enemy_10118_ymgprc` 【寒晖】 `PowerAttack`(`Skill` 2.567초 중 0.7초와 1.2초(× 시전 배율)에 ×1.5 한 번씩 — `MultiMeleeAttack`
  `_additionalTimes` 1·`_waitAttackEventForAllAttacks`라 둘째 주문은 클립의 다음 `OnAttack`, `skillCast` `hits`; 2026-12-13 전에는 둘 다 0.7초 — 둘째 프레임을 자료가 옮기지 않았음), 살카즈 후예
  처벌자 `StunAttack`(이미 시전하던 것을 같은 도구로), 제셀톤 윌리엄스 `enemy_1516_jakill`의 두 모드 스킬(아래). 다중 타격 스킬(`MultiMeleeAttack`·`MultiRangedAttack`)의
  `_additionalTimes`·`_triggerDelta`·`_waitAttackEventForAllAttacks`는 추출이 읽어 `skillCast` `times`·`delta`·`allEv`(그리고 `allEv`면 클립의 `OnAttack` 프레임 `hits`)로
  넘긴다(`tools/local-extract/attack_timing.py cast_fields` — 전에는 제셀톤 키트·시험이 0.2초를 손으로 적음). 침묵이 막는지는 아래 「침묵」. 이전에는 (SP+1)번째 일반 공격을 세게(`nthAttackPower`·`nthAttackStatus`) 쳐 공격 클립·시각이었고 준비 표시가
  없었다. 수둔 닌자(`enemy_10116_ymgtop`)의 `SwitchModeTrigger`(Default 모드 `EnemySkill`, `AlwaysTrigger`)도 공격 칸에서 시전한다 — `SearchTarget`은 주 공격이
  `isReady`일 때만 스킬을 보고, 주 트리거의 결과는 제 트리거가 있는 스킬의 `CheckTrigger`에선 안 쓰이므로 대상이 없어도 쿨과 주 공격 쿨이 끝나는 공격 칸에 나가고
  주 공격 쿨을 다시 돌린다(缴械·恐惧는 막음). 이전: 제 쿨이 끝난 틱에 바로(휘두름 사이에도). `BeginAnim`의 강제 시전은 공격 칸이 `a.next`로 받아 그 클립 동안 선다.
  시험 `test/content/enemies_bosses.test.js` 「…its stuncombat is cast at the next attack slot…」·「PowerAttack — …」 둘·「…its spin is cast at an attack slot…」
  (옛 키트로 다섯 다 실패를 봄), `test/content/enemy-not-cast.test.js`.
  제셀톤 윌리엄스(2026-12-13, 공식 클라에서 확인 — 프리팹 `Modes/Default/Skills/IronSandStorm`·`Modes/R/Skills/ArmorPiercing`, 버프 템플릿 `jakill_reborn`):
  SP는 적 하나에 하나(`Entity.m_sp`)라 두 스킬이 같은 SP를 쓰고(`spSkill` `pool`), 스킬은 제 모드에서만 붙어 있다(`on` — `Enemy.OnSwitchMode`).
  재생 버프 `jakill_reborn`의 `ModifySp`(`_modifyByRatio`, 키 `sp`)가 최대 SP × 재능 `reborn.sp`(−1)를 더해 杀手는 빈 SP로 시작한다
  (`RebornTalent.AssignData`는 `sp`를 안 읽음; `Unit.DoReborn`·`Enemy.DoReborn`은 SP를 안 건드림). 狱警 `IronSandStorm`(`RangedAttack`,
  `C1_Skill` 2.067초 중 1.467초): 제 선택자로 자기 자리에서 스킬의 `max_target`(2)까지 골라 `projectile_enemy_jakill_s1`을 하나씩 쏘고, 닿으면
  기절(`_activeBuffs` — 투사체는 능력의 버프를 피해보다 먼저 붙임)과 공격력 ×1 마법 피해. 杀手 `ArmorPiercing`(`MultiMeleeAttack`, `C2_Skill`,
  선택자 없음 → 입력 대상 = 저지자만): 두 번(`_additionalTimes` 1) 공격력 ×1 물리, 둘째는 `_triggerDelta` 0.2초 × 클립 배율 뒤, 시전 동안
  `BuffDuringCasting` `jakill_s_2`(`DEF_PENETRATE` = 스킬의 `def_penetrate`)로 방어력 60 % 무시. 이전: (SP+1)번째 일반 공격이 그 공격의 클립으로 기절만
  주거나(둘째 대상은 피해 없음) 두 번 쳤고, 형태마다 공격 수를 따로 셈. 시험 `enemies_bosses.test.js` 「杰斯顿…: 狱警 —…」·「…: 杀手 —…」(옛 키트로 둘 다 실패를 봄).
- **다중 타격** (2026-12-13, 공식 클라에서 확인 — `MultiMeleeAttack`·`MultiRangedAttack`의 `DoSetData`·`<OnWaitForTriggerDelta>`): 타격 수 = 1 +
  `_additionalTimes`, 능력 블랙보드에 `times`가 있으면 그것(추가 = max(0, times − 1); 버프가 그 값을 쓰는 포트브레이커 `uareap_s[assign_addition_cnt]` 3·
  가상적: 흑운 `enemy_acfort[reset_ammo]`의 SP). 첫 타는 능력이 기다리는 프레임(위 「효과가 나는 때」), 다음 타는 `_waitAttackEventForAllAttacks`면 클립의
  다음 `OnAttack`(`WaitWhileForFixedSeconds(CheckNotReceivedNext, m_cachedDuration)` — 프레임 × 시전 배율), 아니면 앞 타에서 `_triggerDelta`(블랙보드
  `hit_interval`이 먼저) × `m_animScale`(= 시전 길이 ÷ 클립) 뒤. 시각은 온 프레임이다(`multiHitTimes`): 간격은 발마다 따로 짝수 반올림하고 적어도 하나(`stopSteps` — 0.25초는 8프레임, 셋째 발은 첫 발 +16), 클립 사건을 기다리는 발은 클립 시작부터 세어 그 사건을 보는 차례(「전투 코루틴 차례」). 자세를 찍는 `tools/assets/mount-poses.mjs`만 반올림 없는 클립 초를 받는다(`whole` false). 재발 방지: `test/content/enemy-multi-spell.test.js`. 자료: 스킬은 `skillCast`, 일반 공격은 `attackAnim`의 `times`·`delta`·`allEv`·`hits`
  (`tools/local-extract/attack_timing.py ability`). 키트는 손 상수 없이 `content/enemies/helpers.js multiHitsAt`·`atMultiHits`(일반 공격은 `multiHitTimes`)로
  잰다 — 시전이 끊기면 남은 타는 없다. 바뀐 것: '총을 부수는 리드' `enemy_9020_actrpc` 十连击 열 발이 0.1초가 아니라 `Skill_c`의 `OnAttack`(0.5초 × 배율,
  공격 시간 4.5초면 약 0.32초) 간격, 가상적: 흑운 `FireWeapon`이 한꺼번에가 아니라 0.3초 × 배율 간격, 속사 석궁병 `enemy_1403_gunsho`·`_2`
  `CrossAttack`·'제국의 갑옷' `enemy_10027_vtsk` `MultiCombat`·`Appear` 빈 사격·가상적: 관 `enemy_9021_acduml` 일반 공격·`1`의 간격이 배율을 따름(전에는
  배율 없이 0.1·0.1·16틱·0.25초), 十连击·관의 `1`·흑운도 끊긴 시전의 남은 타를 버림. 포트브레이커·마테오의 근위병·미오·제셀톤 윌리엄스는 값이 같음.
  시험 `enemies_bosses.test.js` 「“碎铳之簧” 频次护盾 (9020): negates 5 hits…」·「…假想敌：黑云: grabs…」, `test/sim/boss-patterns-real.test.js`
  「real boss_9 field…」(셋 다 옛 키트로 실패를 봄). 재발 방지: 원인 제거 — 키트가 `skillCast`·`attackAnim`의 다중 타격 필드를 `multiHitTimes` 하나로 읽음.
  **적 일반 공격** (2026-12-13, 공식 클라에서 확인 — `AbilityStandard.<_DoCast>`·`OnSpellStart`·`UpdateCooldownWhenFinish`): 엔진(`ai.js
  laterEnemySpells`, 시각은 같은 `multiHitTimes` — 이제 `ai.js`에 있고 `content/enemies/helpers.js`가 다시 내보냄)이 모드의 공격 기록
  (`attackAnim`·`modes`·`combat`, 키트의 `swingClip`)에 `times`가 있으면 첫 타격 뒤 남은 주문을 휘두름 시작의 배율로 친다. 주문마다
  `OnSpellStart`를 거쳐 麻痹(`CanDoAbilitySpellOn`)·`enemyAttackStart`(주문 전)가 다시 돌고, 대상은 첫 주문처럼 — `_selectTargetTiming` 1(또는
  2에서 주 대상이 죽음)이면 다시 고르고 아무도 없으면 시전이 TARGET_DEAD로 끝남(한 주문이 나간 뒤라 쿨은 그대로, 남은 서 있기 없음), 아니면
  첫 주문의 대상 중 살아 있는 것. 공격 수·SP(`OnOutputAttackOrHeal`, `spellCnt` 0에서만)·`attack` 훅·`beforeAttack`은 첫 주문에만.
  끊김(기절·빙결…)·麻痹·모드 전환·죽음이면 남은 주문은 없다. 시전은 마지막 주문까지 이어진다(`EasyToStartAbility.get_postDelay` = max(0, 시전 길이 − 지난 시간) — 클립보다 늦은 주문도 나감).
  사제 투석기 `enemy_10162_mnctpt`는 엔진이 주문 때를 재고 키트가 돌을 던진다(프로필 `ownSpell`). 키트가 공격을 따로 치는 적(`deferHit`: '제트 캐니스터' `enemy_1385_winbom`; 엔진 공격 없음: 가상적: 관 `enemy_9021_acduml`)은 엔진이 다시 치지 않는다. 바뀐 것: 미오 `enemy_10118_ymgprc`
  일반 공격 둘째 타가 곧바로가 아니라 클립의 다음 OnAttack(0.4초 × 배율), 자로, '늑대 군주' `enemy_1535_wlfmster` 둘째 형태(M2)의 둘째 사격이 0.3초 ×
  배율 뒤, 데겐블레허 `enemy_1525_blkswb` 둘째 형태(Reborn, `_triggerDelta` 0)는 다음 틱 — 셋 다 전에는 키트(`doubleHit`·미오의 `dealt`)가 공격 아닌
  피해로 바로 쳐 매 공격 원소·`hitOut`(데겐블레허의 방어 관통은 키트가 따로 넘겼음)이 둘째 타에 붙지 않았다. 악역 진영 캐릭터 `enemy_10099_crvln`의
  `Shooting`(촬영 구역 안) 두 발은 엔진이 치지만 촬영 구역이 없어 그 모드에 들어가지 않는다. 시험 `test/content/enemy-multi-spell.test.js`
  (데이터의 `times` 가진 공격 기록 전부 — 시즌 자료도 — 를 훑음, 예외 목록에 까닭; 엔진 호출을 빼면 실패를 봄).
  **DuoRangedAttack** (2026-12-13, 공식 클라에서 확인 — `DuoRangedAttack.DoCastOnTargets`·`OnCastOnTarget`·`CreateProjectile`): 한 주문이
  선택기의 대상 수(`_maxNum`, `_limitTargetNum`)만큼 대상마다 한 발씩 쏘고(둘째 대상은 둘째 투사체 `_duoProjectileKey`를
  `_duoMountPointType`에서), `_lastTargetDuoAttack`이면 대상을 하나만 찾은 주문이 그 대상에게 곧바로 한 발 더(둘째 투사체) — 두 번째 주문이
  아니라 같은 주문 안이라 麻痹·공격 수·`attack` 훅은 한 번. 추출 `attack_timing.py duo_fields`가 적 공격 기록에 `duo` { n, last? }를 쓰고
  (`_multiProjectilePerTarget`이나 찾지 못한 선택기면 멈춤), 엔진 `ai.js enemyTargets`·`enemyStrike`(`duoOf`)가 읽는다. 둘: '즈자이'
  `enemy_1517_xi` 둘째 형태(Reborn, n 2·`last` — 도감 「普通攻击进行两次」)는 전에 키트 `doubleHit`이 첫 타가 맞을 때 공격 아닌 둘째 피해를
  곧바로 더했고(두 대상이 있어도 하나만), '완구 외발자전거' `enemy_10018_sgrobh`(n 2)는 키트의 손 `maxTargets(2)`였다(동작 같음, 걷음).
  둘째 투사체가 나가는 자리(`_duoMountPointType` 5 = SPECIAL_0, 두 적 모두)는 아직 읽지 않는다(적 탄은 총구 점도 없음).
  재발 방지: `test/content/enemy-multi-spell.test.js`.
- **옛 동작**: 스킬은 쿨이 차면 바로, 일반 공격과 따로(즉시) 나갔다. 테스트 `test/content/enemy-skill-attack-slot.test.js`, 고친 것:
  `hidden-gun-pursuit.test.js`(【末日布道】 = 준비 뒤 다음 공격 차례), `boss-patterns-real.test.js`(铳 휘두름 간격은 스킬이 끼지 않은 쌍),
  `feedback5-cb4-pins.test.js` item 52(공격 + 스킬 시전 = 공격 차례 수), `enemies_bosses.test.js`의 발동 시각.

## 적 투사체·공식 바인딩용 이벤트 필드 (관리자 결정 (2026-10-10) 「동작 변경 모두 공식이랑 동일하게」)
근거: EN 클라(2026-08) 적 프리팹 `battle/enm_pfb_*.ab`·투사체 `battle/prefabs/[uc]projectiles.ab`의 값과 공식 클라(EN 판, 레포에는 클래스·메서드 이름만). 켜진 Lua 핫픽스(`DefinedFix.lua` en_US·zh_CN)에 아래 클래스 없음. 렌더·소리(공식 이펙트·뱅크 바인딩)가 쓰는 계약이다.
- **적 투사체 데이터**: `tools/local-extract/enemy_projectiles.py` → `tools/assets/local-enemy-projectiles.json`(커밋) → `tools/build-data.mjs enemyProjectiles` →
  `data/enemies.json` `proj`·`projModes`·`skills[i].proj`/`projAlt`·`talentProj`(형식은 `docs/DATA.md` §enemies). 공격 능력(`Modes/<m>/Body/Attack`, 없으면
  `Combat`; 자식 능력이면 가장 얕은 것 — 假想敌：管 `Body/Attack/AttackEnemy`)의 `_projectileKey`·`_mountPointType`(Entity.MountPointType), 스킬은
  `Skills/<이름>`(gamedata prefabKey와 대소문자만 다름), 특성은 `Talents/<이름>`의 버프 블랙보드가 부르는 키. 투사체의 이동 behaviour는 직렬화 필드로 가림:
  AdvancedMovement(`_moveType`), ParacurveMovement(`_raiseHeight` → PARACURVE), HarpoonMovement(`_extendLenth` → HARPOON), AttachToTarget(`_immediatelyReach` →
  ATTACH). 적이 쓰는 83개 중 PARACURVE 14, HARPOON 6, ATTACH 12, 이동 behaviour 없음 2(`Talents/Boom`의 `projectile_bslime`·`projectile_snslime`), 나머지
  AdvancedMovement.
- **비행 시간**: TRACE_TARGET_WITH_SPEED는 대상을 쫓아 `_speed`(타일/초). PARACURVE는 공식 클라 `ParacurveMovement.Init`(`m_speed = _speed`)·
  `OnInit`(시간 = 수평 거리 ÷ `m_speed`, 높이는 중력 계산에만)·`_CalculateNextPosition`(매 틱 대상 현재 위치로 목표 갱신) → 우리 2D 추적
  투사체와 같은 시간. HARPOON은 대상까지 `_speed`로 뻗음(`_acceleration` 0). 그래서 sim은 셋 다 `speed`로 날린다(`server/sim/ai.js enemyShot`·`shotSpeed`).
  공격 능력에 투사체가 없으면(`proj: null`: 妖怪MKII, 萨卡兹百夫长, “邪魔的利刃”, 盐风主教昆图斯 …; 프리팹은 대상에 `hitEffects`만) 피해는 타격 순간 — 远程途径
  아님(`isProjectile` false), 'atk' kind `none`. 데이터에 없는 적(테스트 유닛 등)은 예전 `PROJECTILE_SPEEDS.enemy` 10.
  이전: 원거리 적 모두 10 — 바뀐 적(PARACURVE): 萨卡兹枯朽战车 ×2·高准度伦蒂尼姆城防自行炮·“帝国的甲胄”·集团军重型火炮 4, 烹泉·沏虹·灼热源石虫·炽焰源石虫·碎骨·W·
  “墓碑” 5, “庞贝” 6, 自制投石机 8; (TRACE) 法术大师A1·A2·陷落雪祀 15, “灵幛” 18; (HARPOON) “独轮车玩具” 30; 투사체 없는 원거리 적 40종은 즉시.
  모드별: 守墓石像 Fly 모드(`setForm` 'fly' ↔ `_modes` `Fly`).
- **피해의 공격 경로와 근접만 피하는 회피**(2026-12-27, 공식 클라에서 확인 — `Ability.applyWay`·`MeleeAttack`·`RangedAttack`·`ProjectileToTileAbility`, `Nodes.Evade`,
  버프 템플릿): 피해의 경로(`applyWay`)는 그 피해를 낸 능력의 종류가 정한다. `RangedAttack`·`ProjectileToTileAbility`는 원거리(RANGED), `MeleeAttack`은
  근접(MELEE), 나머지 능력은 없음(NONE). 버프의 피해 노드는 제 `_applyWay`이고, 그 칸이 없는 노드(`FixedValueDamage` 등)는 없음이다. 이 모드의 적은 원거리
  능력에 모두 투사체가 있고 근접 능력에는 없어서, 우리 `isProjectile`이 「원거리」다. 투사체가 날지 않는 거리에서 맞은 원거리 공격도, 움직이지 않는 투사체도
  원거리다(`ai.js enemyStrike`). 날아온 투사체가 아닌데 원거리인 것은 그 자리에서 적는다: '쇠퇴한 기사' 스킬의 폭발(`enemy_dekght_2[aoe]`), '사미의 의지'의
  올가미(`enemy_smdeer_lasso_damage`)와 갈래 탄, 가상적 지느러미(`enemy_9037_aceel`)와 '함락의 제사장'의 튀는 탄.
  - 노드 `Evade`의 거르기는 `applyWay & 거르기 == applyWay`라, MELEE로 거르면 경로 없는 피해도 지나간다(원거리만 막음). 이미 취소된 피해는 거짓이라
    뒤의 노드(탄약 회복, 버프 끝)도 안 돈다.
  - 이그제큐터 디 엑스 포에데레(`char_1032_excu2`) S2 `excu2_s_2`: 출처가 적이고 원거리가 아닌 모든 피해(`ANY_ATTACK` = 물리·마법·트루·원소 대미지)를 `prob`로
    피하고 탄약을 채운다. 스킬·지속 피해도 든다. 출처 없는 피해와 원소 손상은 아니다. 전에는 일반 공격만 보았고, 취소된 타격에도 탄약을 채웠다.
  - 플레임테일(`char_420_flamtl`) S1 `flamtl_s_1[evade]`(`prob` 1): 다음 물리 피해 한 번. 공격이 아니어도, 출처가 없어도 피한다. 재능 2의 물리 회피
    (`flamtl_t_2`)는 배치 때 붙어 같은 우선순위에서 앞이므로 먼저 굴리고, 그것이 피하면 S1은 남는다. S3의 60 %(템플릿 `evade`)도 공격이 아닌 피해에 굴린다.
  - 두 키트는 `canDodge`를 보지 않는다: 회피를 무시하는(`_ignoreCancelReasonMask` MISS·`SetIgnoreMissFlag`) 템플릿 가운데 이 모드의 적이 쓰는 것은 없다.
  재발 방지: `test/match/kit-evade-filter.test.js`.
- **적의 피해는 모두 회피할 수 있다**(2026-12-27, 공식 클라에서 확인 — `Nodes.Evade`, 버프 템플릿 전수, 적 프리팹 전수): `Evade`는 피해 종류와 경로만 보고
  공격 종류(일반·스플래시·버프·추가)도, 출처가 있는지도, 능력이 공격인지도 묻지 않는다. 그래서 적의 물리·마법 피해는 스킬·스플래시·자폭·장판·지속 피해까지
  회피 능력치(`dodgePhys`·`dodgeArts`), 첸 더 던스트릭 재능 2, 리 S3의 회피를 굴린다. 전에는 적 능력의 피해 대부분을 「회피 불가」로 적었다(PRTS의 「溅射伤害」를 그렇게 읽음).
  - 회피가 안 듣는 것은 피해 사건을 건너뛰는 노드(`_skipModifierEvent`)뿐이다. 물리·마법 피해에 그것을 켠 적의 템플릿은 셋(`enemy_bmbmot_t`·`enemy_ltniak[stunned_mark]`·
    `enemy_mpprme_ray_damage`)이고 이 모드에 그 적은 없다.
  - 피한 뒤: 버프의 동작 목록은 피해 노드가 취소되면 멈춘다(`AlwaysNext`가 이으면 계속). 와일드 트리케라비스트의 돌진(`enemy_mhboar_t_atk`)은 그 추가 피해가 회피·빗나감·보호막·무적으로
    취소되면 끝나지 않고 이어지고, 수둔 닌자의 회전 피해와 가상적: 총의 사슬 피해는 맞은 유닛에게만 이펙트·소리가 난다.
  - 심해의 소용자(`enemy_1234_dsubrl`)의 신경 손상은 피한 파동에도 들어간다: `trap_creep_ep_damage`가 ON_OUTPUT_DAMAGE라 대상의 회피보다 앞이다(`hitOut`). 전에는 맞은 파동에만 붙였다.
  - 같이 고침: '갑주를 베는 검'·'갑주를 부수는 해머'의 돌진 폭발(`acstma_s_1[reach_target]`·`acstmb_s_1[reach_target]` `_noSourceDamage`)과 '갑주를 꿰뚫는 탄환'의 장판(`enemy_acstmr_dot` `NoSourceDamage`)은 무출처다. 전에는 출처가 있어
    이그제큐터 디 엑스 포에데레 S2 같은 「적에게서 받는 피해」 효과가 들었다.
  재발 방지: `helpers.js hurt`에는 회피 여부를 적는 칸이 없고, 적 콘텐츠의 `canDodge`는 lint 오류다(`eslint.config.js`). 동작은 `test/match/kit-evade-filter.test.js`·
  `test/content/enemy_cancelled_attack.test.js`.
- **콘텐츠 스킬 투사체**: 重弩突袭者 直击 12 → 5(`projectile_enemy_msnip`, FIXED_DIRECTION — 아래 「FIXED_DIRECTION 투사체」),
  迷路的巨像 StunAttack 8 → 10, 假想敌：蚀裂 사망 독구름 8 → 5(PARACURVE), 萨卡兹枯朽战车 秽蚀轰击 구역은 공격 순간 → 포탄 착지(공격 때 대상 위치,
  `projectile_enemy_nhtank_polluted` 4 타일/초; 착지 뒤 머무는 시간 `_delayTime` 20은 블랙보드 `projectile_delay_time`이 덮음 — 공식 클라 `ParacurveMovement.OnInit`이
  그 키를 읽음). 帝国炮火先兆者의 3초는 `projectile_enemy_emppnt` = AttachToTarget `_delayToStart` 3으로 확인(닿는 틱은 「투사체가 닿고 멈추는 때」).
- **FIXED_DIRECTION 투사체** (관리자 결정 2026-10-10, EN 공식 클라): 적이 쓰는 것은 둘 — 重弩突袭者 直击 `projectile_enemy_msnip`, 萨米的意志 冰凌
  `projectile_enemy_smdeer`(아래). 둘 다 `FarthestPointMovement`(AdvancedMovement 하위). `AdvancedMovement.OnInit`의 moveType 분기에서
  FIXED_DIRECTION은 도착점을 두지 않아(`m_hasTarget` 0) `DoCheckReachedInternal`로 「도착」하지 않는다 — 대상 추적 없음. 방향은
  `FarthestPointMovement._SetTargetPosAndDirection`: `_useDirToTarget`이면 `MapUtil.NormalizeDirectionToFourWays(대상 − 출발)` = 가까운 네 방향
  축, `_useConstDirection`이면 고정 방향. 투사체는 `Projectile.OnTick`에서 수명(`_lifeTime`)이 다할 때만 멈추고(도착 처리
  `DealProjectileReached`는 멈추지 않음), 맞을 수(`_hitNumType` LIMITED·`_maxHitNum`)를 채우면 `_stopAfterMaxHit`로 멈춘다.
  - 重弩突袭者 直击(`enemies/invisible.js kitCrossbow` → `enemies/helpers.js lineShot`, 이전: 겨눈 대상에 유도): 주문 프레임(1.467 s, 「적 스킬 = 일반 공격 차례」 효과가 나는 때; 이전 1.4 s) 뒤 시전 때 겨눈 칸
    쪽 축으로 5 타일/초 직진, `SelectorHitBehaviour`(`_hitPasserby` 1, `_interval` 0.03 — 우리는 매 틱) 원 반경 0.3(Selector0/1의 CircleCollider2D)에
    충돌체(ALLY_COLLIDER_RADIUS 0.25)가 닿는 첫 아군 1명(`_maxHitNum` 1, `_stopAfterMaxHit` 1)에 법술 피해·기절 후 멈춤. 겨눈 대상이 사라지면 그 뒤의
    아군에, 축 위에 아무도 없으면 10 s(50타일) 날다 사라짐. 충돌 선택은 `areaSelectable`(투사체 충돌은 迷彩 무시 — Selector1 `_forceIgnoreCamouflage`).
    출발점 (2026-10-23, 클라 Spine·프리팹 확인): 투사체의 `_mountPointType` MUZZLE = Spine 뼈 `Muzzle`을 쏘는 순간에 — 직격은
    ThreePartChannelingAnimation이 방향(`Entity.get_direction`: 겨눈 칸 쪽 FOUR_WAYS 내적 최댓값, 같으면 UP·RIGHT·DOWN·LEFT 순)으로 `Skill_End`·
    `Skill_End_Down`·`_Up`을 고르고, 그 OnAttack(0.067 s)에서 뼈는 (212.74, 165.83)·(151.49, 19.99)·(153.57, 319.45)(스켈레톤 단위). × 0.01 ×
    Graphic 0.27을 Graphic의 X −30° 기울기로 판에 내리고 Graphic 자리 (0, −0.2, −0.06)를 더하면 옆 쏘기 앞 +0.574·위 +0.188칸, 아래 쏘기 앞 +0.409·
    아래 0.153칸, 위 쏘기 앞 +0.415·위 0.547칸(`CROSS_MUZZLE`; 이전: 몸 중심). 축도 그 점에서 겨눈 칸으로 잰다(`lineShot` `at`). 그래서 같은 줄 아군에게
    0.11 s 일찍 닿고, 위아래로 쏠 때 선이 0.41칸 옆으로 지난다. 위 「같은 줄」이 위로 0.5·아래로 0.1인 것과 같은 쪽(총구가 줄 위). [추정] 바로 위·아래를
    겨누면 모델이 오른쪽을 봄, 충전 중 겨눈 대상이 죽어도 쏨(스킬 `_allowNoTarget` 1), 끝 클립으로 섞이는 동안의 뼈는 안 봄, 투사체 축 고르기의
    동률(대각선 정확히 45°)은 가로. 사거리는 없다(2026-11-14, 공식 클라에서 확인 — 이전: 가정값 6칸): 아래 「스킬 대상 고르기」. golden: roster 017·022·033, matches coop2-HARD-4·coop8-HARD-3·
    coop2-NORMAL-14-standins, 이펙트 이벤트 roster-017·033. 확인 `test/content/enemies_bosses.test.js` 「重弩突袭者」 셋.
  - 스킬 대상 고르기 (2026-10-21, 공식 클라 `AdvancedSelectorWithTrapSheltr.OnPostFilter`, 프리팹 `Skills/CrossAttack/Selector` — 루트 자리):
    `_checkOnTheSameLine`이면 「자기 위치 − 후보 위치」의 x가 −0.5…0.5(`_offsetMinX/MaxX`)이거나 y가 −0.5…0.1(`_offsetMinY/MaxY`)인 후보만 남는다
    (`MathUtil.Between` = min − ε < v < max + ε). 그래서 같은 줄은 위로 0.5·아래로 0.1까지(이전: 위아래 ±0.5 미만). 범위는 같은 Selector의
    `CrossTileRange` — 자기 칸의 행·열 전체, 거리 제한 없음(2026-11-14, 공식 클라에서 확인 — `CheckTargetIn`이 같은 행이나 같은 열이면 참, 클래스에
    거리 필드 없음; 이전: 가정값 6칸). 규정 속사 경량·파워 석궁병, 마테오의 근위병과 같은 `enemies/helpers.js crossTargets`. `enemies/invisible.js kitCrossbow`.
    확인 `test/sim/enemy-buff-tags.test.js`, `test/content/enemies_bosses.test.js` 「重弩突袭者」 먼 줄.
- **萨米的意志 冰凌** (`content/bosses.js kitDeer`, 이전: 공격 순간 열 전체 즉시): 공격 능력은 `ProjectileToTileAbility`, 휘두름의 OnAttack 프레임
  (`_waitForAttackEvent`, `attackAnim.hit` 1 s — 'swing' 이벤트 냄, 쿨다운은 휘두름 시작부터, 타격 때 대상 다시 고름 `_selectTargetTiming` 1, 아무도
  없으면 쿨다운 돌려받음)에 열마다(최대 1, 체력 절반 아래 2) 냄. 타일 선택기 `SmdeerTileSelector._TryGetTile`은 대상 열의 **맨 위 칸**
  (GridPosition(row = Map.height − 1, col) — 공식 맵 19행이라 행 18). `projectile_enemy_smdeer`는 AttachToTarget(`_immediatelyReach`)로 그 칸에 놓이고
  FarthestPointMovement(고정 방향 DOWN, 5 타일/초)로 내려가며, `SmdeerAttackHitBehaviour`(Init, `_CheckDistanceToEmitProjectile`)가 맨
  위 칸에서 k·`dist`(블랙보드에 없음 → 1) 이상 내려오면 k번째 칸에 하위 투사체 `projectile_enemy_smdeer_2`를 놓고, 다음 칸이 맵 밖이면 멈춘다.
  하위 투사체: AttachToTarget 즉시, `_lifeTime` 1, `HitBehaviour` `_onlyCheckHitWhenStop` 1·원 0.25·`_maxHitNum` 1 → 놓인 뒤 1 s에 그 칸(중심에서
  0.25 + 아군 충돌체 0.25)의 아군 1명에 ATK × `atk_scale_2`(블랙보드에 없음 → 1) 물리. 그래서 행 r의 아군은 타격 뒤 (18 − r)/5 + 1 s에 맞고(보스
  전장 행 2–5: 3.6–4.2 s), 그때 그 칸에 선 아군이 맞는다. 본 투사체 자체는 아무도 안 맞힘(`_hitNumType` INFINITY, hit behaviour 없음). fx 'column'에
  `key`·`sub`·`r0`·`dir`·`speed`·`dist`·`life`를 실음(docs/SIM.md). [추정] 런타임 Map.height = 레벨 맵 19행(보스전도 같은 맵), 칸마다 시각을 k·dist/speed로
  계산(클라는 틱마다 한 칸까지라 5 타일/초에선 같음).
- **`stay`**(`_delayAfterReached`, 닿은 뒤 남는 시간 — `AdvancedMovement.DoCheckReached` → `Projectile.EnsureLifeTime`: 남은 수명을
  그 시간으로): 남아 있는 동안 같은 대상을 다시 맞히는 것은 `_keepAlreadyHitTime` > 0인 것뿐(`Projectile.CheckTargetAlreadyHit`: 기록값 < 0 =
  다시 안 맞음, 아니면 그 시각까지). 우리 적 중 해당: 萨卡兹枯朽战车 秽蚀轰击 `projectile_enemy_nhtank_polluted`(1 s)·假想敌：蚀裂 독구름
  `projectile_enemy_actoxi`(1 s) — 둘 다 이미 콘텐츠 구역(`enemies/dot.js` pollution·dmgZone, 1 s 간격)으로 구현. `projectile_enemy_actrpb`(0.7 s)는 stay
  0.01이라 한 번. 나머지(acstmk·acstmr·lrnazg·wintun_range)는 −1 → 반복 없음. 고칠 것 없음.
- **`moveScale`**(투사체 속도 배율): `Projectile.RegisterMoveScale`을 부르는 것은 `ProjectileMoveScaleBehaviour`(ProjectileAuraAbility)와
  이벤트 전용 `Act43sideMoveScaleBehaviour`뿐. 클라 묶음(charpack·enm_pfb·skills·traps·tokens) 중 그 오라는 로고스(`char_4133_logos`) S3(`skchr_logos_3`)뿐이다.
  - 엔진 `ProjectileSystem`의 투사체 필드 `moveScale`(기본 1): 공식 `Projectile.OnTick`은 수명 시계와 움직임 단계 모두 `movement.GetTimeScale()`(= 이동 배율) × dt로 흘린다(2026-11-04, 공식 클라에서 확인).
    그래서 늦춰진 탄은 비행뿐 아니라 수명도 같은 배율로 흐른다. 예전 키트는 `speed`와 `maxAge`를 고쳐 수명이 그대로 흘렀고, 약 9초 넘게 잡혔다 풀린 탄은 남은 거리와 상관없이 1초 뒤 착탄·소멸했다. 시험 `op_logos.test.js` 「a held shot lives」.
  - 두 로고스가 같은 탄을 잡으면 배율을 곱한다(2026-11-07, 공식 클라에서 확인: `BasicMovement._CalculateFinalMoveScale`이 등록된 배율을 모두 곱함). 전에는 하나만 걸렸다.
  - 늦출 수 있는 탄(2026-11-07, 공식 클라에서 확인): `Projectile._InitOuterAdjustableSettings`는 이동이 허락해야 하고(`get_movementAdjustable`: 추적·직진 `AdvancedMovement`와 포물선 `ParacurveMovement`는 참, 작살 `HarpoonMovement`와 부착 `AttachToTarget`은 거짓, 이동이 없으면 거짓), 그다음 `_movementAdjustableStatus`가 AUTOMATIC이면 본체 이펙트(`_mainEffect`)가 있어야 한다. `_eliminatableStatus` AUTOMATIC은 그 값을 따른다. 적 투사체 83개 중 25개가 늦출 수도 지울 수도 없다(`tools/local-extract/enemy_projectiles.py` `adjust`·`elim`): 부착 11개, 작살 6개, 이동 없는 2개, 본체 이펙트 없는 6개(`projectile_enemy_stmgun`·`projectile_enemy_nhtank_polluted`·`projectile_enemy_vtsk`·`projectile_enemy_acstmk`·`projectile_enemy_wintun_range`·`projectile_enemy_smdeer`). 공격·스킬 탄은 이 값을 `addProjectile` `fixed`·`noWipe`로 넘긴다. 시험 `op_logos.test.js`.
- **콘텐츠 스킬 투사체 2차** (`enemies/helpers.js shoot(b, from, t, shot, onHit)`: 위와 같은 비행 시간으로 `addProjectile`, 날지 않는 shot은 즉시; fx
  `enemyShot` { id, from?, tgt, key, move, speed, t }를 냄 — `kinds.js` 'none'): 데이터 `skills[i].proj`대로, 효과는 투사체가 닿을 때(이전: 시전 순간).
  - 假想敌：黑云 FireWeapon(`projectile_enemy_acfort_skill` 10): 연타마다 한 발, 닿을 때 피해. 연타 사이는 `Fire`의 `_triggerDelta` 0.3초 × 클립 배율
    (「적 스킬 = 일반 공격 차례」 다중 타격; 2026-12-13 전에는 간격을 읽지 않아 모두 시전 때 출발).
  - 凋零骑士 TripleAttack(`projectile_enemy_dekght_s` 10): 화살이 닿은 대상의 칸에 표시, `interval` 뒤 십자 폭발. [추정] 지연은 착지부터 셈(`dekght_2[aoe]` 버프가
    맞은 대상에 붙는다고 봄).
  - 陷落雪祀 ChainBuff(`projectile_enemy_smsha_s` 15): 적마다 닿을 때 버프, 다음 도약은 거기서 그때 고름. [추정] 도약도 같은 투사체·속도.
  - 杰斯顿·威廉姆斯 IronSandStorm(`projectile_enemy_jakill_s1` 10): 대상마다 한 발, 닿을 때 기절과 공격력 ×1 마법 피해(2026-12-13부터 스킬 시전 — 「적 스킬 = 일반 공격 차례」 공격으로 차는 SP 스킬).
  - “碎铳之簧” `1`: 元素护盾 탄(`projectile_enemy_actrpb` 15, 튕김은 `_speedAfterFirstReach` 6)은 닿을 때 피해·침식, 튕김은 맞은 대상에서 출발;
    频次护盾 十连击(`projectile_enemy_actrpc` 10)은 `Skill_c`의 `OnAttack`마다 열 발(아래 「“碎铳之簧”…」).
  - 假想敌：管 `1`(`projectile_enemy_acduml` 10): 0.25 s 간격 세 발이 余音에 닿을 때 폭발·余音 피격. 假想敌：弦 `1`(`projectile_enemy_acdumm` 10): 金 余音에
    닿을 때 폭발·暗 전환. 둘의 일반 공격도 공식 `proj`(같은 키, 10)로 날아 닿을 때 폭발(아래 「假想敌：管·弦 일반 공격…」).
- **'dmg' 이벤트 6번째 = 공격자 unit id** (`server/sim/damage.js attackerId`): 일반 공격, 키트가 `battle.dealDamage`로 넣는 스킬 피해('atk' 없음 — 키트
  약 60개), DoT(건 유닛), 소환물(자기 id). 무출처(원소 폭발, `periodicDamage`)·출처 없는 피해는 null — 다만 `showSource` 표시가 있는
  무출처(틴맨 연금 장판 틱)는 처치가 가는 유닛 id(`sim.md` 「틴맨 연금 장판의 피해는 무출처이고 회피할 수 있다」). 원소 게이지
  채움도 같은 자리(5번째는 0). 기존 원소 위치·뜻은 그대로.
- **'dmg' 이벤트 7번째 = 지속 피해 틱 1 / 아니면 0** (2026-10-11, `server/sim/damage.js dotFlag`, 사용자 제보 「아스카론 S2 지속 피해 소리가 공격 소리」):
  태그 `'dot'`(持续伤害 = 공식 attackType BUFF, 버프 그래프의 피해 노드)인 피해. 소리가 그 틱을 착탄으로 치지 않게 한다(`docs/rules/audio.md` 「지속 피해 틱」).
  이벤트 개수·전투 결과는 그대로(golden 무변화).
- **'dmg' 이벤트 8번째 = 공격의 타격 번호 / 아니면 null** (2026-10-16, `damage.js makeDamageInfo` `strike`): 여러 번 치는 공격(프로필 `hits`·`hitsFn`,
  `ai.js resolveHit`)의 0, 1 …번째 타격과 轰击术师 여진(`professions.js` `bombarder`, 1부터). 클라는 시전의 n번째 타격(`spellCnt`)마다 그 타격의
  명중(`MultiHitUberEffectEmitter`)·투사체(`MultiRangedAttack.GetProjectileKey`)를 고르므로 렌더가 이 번호로 맞춘다(`docs/rules/fx.md` 「타격별 명중」).
  재능의 추가 피해(伺夜 S3의 법술 피해 등)는 null. 'heal' 넷째 = 치료한 유닛 id(같은 날, `docs/rules/fx.md` 「치료 명중」). 둘 다 필드만 늘어 golden 그대로.
- **적 스킬 이벤트에 공식 능력 이름**: 콘텐츠의 쿨다운 스킬이 시전되면(`content/enemies.js onTick`) fx `enemySkill` `{ id, ability, n }`을 먼저 내고, 그 시전
  호출 안에서 나는 fx에는 `ability`·`caster`가 붙는다(`battle/events.js fx`; 나중 예약(`battle.after`)된 fx에는 없음). `ability` = gamedata 스킬
  `prefabKey`(`enemies/helpers.js abOf`의 `sk[*].name`; 보스 키트의 수동 능력 객체도 `name`). 렌더(`kinds.js` `enemySkill` 'none' — 그리지 않음)·소리가
  `enemy-bindings`의 `Skills/<이름>`·`ON_ABILITY_*.<신호>`를 대소문자 무시로 찾는다. 이름 없는 콘텐츠 능력(특성 반응, 일반 공격 변형)은 표시 없음.
- 테스트 `test/sim/official-event-fields.test.js`(`shoot` 포함), `enemies_bosses.test.js`의 黑云·凋零骑士·陷落雪祀·杰斯顿·碎铳之簧·管·弦 시각을 비행 시간만큼 늦춤. 투사체 속도로 적 원거리 피해 시각이 바뀌어 golden이 움직인다(roster 44·bonds 6·fields 20·matches 6·
  standins 5·diy 2 사례), `enemies_bosses.test.js`의 重弩突袭者·集团军重型火炮 시각을 공식 속도로 고침.

## 오퍼레이터 투사체 (관리자 결정 2026-10-16 「클라 값대로」 — 일반 공격 전부·치료·드론·스킬 모드)
근거: EN 클라 2026-10-14 판 charpack `Modes/<모드>/Body/Attack`(치료 `Body/Heal`, 요새 `Body/Attack/RangedAttack`, 荒芜拉普兰德 `Body/M0FunnelsNormalAttack`)의
`_projectileKey`, 투사체 `battle/prefabs/[uc]projectiles.ab`의 이동 behaviour(위 「적 투사체」와 같은 판독). 이전에는 종류별 공통값(`PROJECTILE_SPEEDS`: arrow 14·
bolt 11·bomb·lob 8·orb 10·drone 16)이었고 치료는 즉시였다.
- **데이터**: `tools/local-extract/op_projectiles.py` → `tools/assets/local-op-projectiles.json`(커밋) → `tools/build-data.mjs opShot` → `data/chess.json`·
  `backups.json` `shot` { base, skills }(`attackAnim`과 같은 모드 색인, 형식은 `docs/DATA.md` §2). 공격 능력에 투사체가 없으면 키 없는 `{ move: 'NONE', speed: 0 }`,
  모드의 저지 공격(`Body/Combat`, 요새 `BlockedMeleeAttack`)에 투사체가 없으면 `combat: 1`. 144명 읽음(EN 클라에 없는 予愿安洁莉娜·克莱门莎 빼고).
- **어느 능력의 투사체인가** (2026-12-12, 공식 클라에서 확인 — 프리팹 필드): 모드의 공격·저지 공격은 이름이 아니라 그 모드 `UnitMode`의 `_attack`·`_combat`이
  가리키는 능력(`attack_timing.py mode_pointers`, 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」과 같은 판독), 그룹이면 `attack_timing.py pick`이 고르는 자식
  (그 휘두름의 시간을 재는 바로 그 능력)의 `_projectileKey`. 그 능력에 투사체가 없고 그 아래 능력들이 쏘면(澄闪 S3 깔때기, 寒檀 S2의 클립 없는
  L/M/RAttack) 가장 얕은 것의 것. 요새의 공격 그룹은 이름에 Ranged가 든 자식(号角 `RangedAttack`)이 쏘고 `Blocked…` 자식이 저지 공격. 포인터가 모드 밖을 가리키면
  추출이 멈춘다. 이전에는 이름(`Body/Attack`·`Attack`·`Body/Heal` …)으로 찾아 놓친 모드가 공격이 없는 것(OTHER, 종류별 속도)으로 남았다 — 小满 S2(`Body/S2`
  `projectile_chr_grabds_s2` TRACE 10, 이전엔 발사와 함께 피해)·蕾缪安 S2(그룹 `Body/M2Attack`의 `Normal` `projectile_chr_lemuen` 12 — 조준 사격 `Aim`은
  쿨다운 10초의 다른 자식)·维什戴尔 S3(`MainAttack` `projectile_chr_wisdel_s3` TRACE 10, 이전엔 `AimEff`를 골라 즉시)·涤火杰西卡 S3(`S3Attack`
  `projectile_chr_jesca2_s3` 10, 이전엔 키트가 따로 쏘는 `ExtraBomb`의 5)·仇白(`_combat` `Body/Combat` 아래 `Attack_1`·`_2`에 투사체가 없어 저지한 적은
  타격 순간 `combat: 1`), 琳琅诗怀雅 S1·S2(`Body/Trigger/Attack`, 투사체 없음 — 근접이라 동작 그대로). 재발 방지: 원인 제거 — `op_projectiles.py pointed()`가
  `UnitMode` 포인터를 읽음, `test/sim/op-shot.test.js` 「the attack the mode's UnitMode points at」.
- **시뮬** (`server/sim/ai.js opShot`): 지금 공격하는 모드의 shot — 스킬이 켜져 있고 그 스킬에 모드가 있으면 그것, 아니면 Default(`attackClipOf`와 같은 선택).
  `speed` > 0이면 그 속도로 추적(PARACURVE는 수평 거리 ÷ 속도 — 위 「비행 시간」; 거리는 2026-11-18부터 총구 → 명중점, 아래 「투사체의 출발·도착 점」), 0이면 타격 순간(AttachToTarget은 「투사체가 닿고 멈추는 때」의 차례). 저지 중인 적은
  `combat`이면 타격 순간. 데이터에 없는 유닛(토큰·장치·테스트 데이터)과 이동 behaviour를 못 읽은 투사체(`move` OTHER — 丰川祥子 음표 `projectile_chr_oblvns_*`,
  安洁莉娜 S2 `projectile_aglina_s2`: 루트에 이동 기본 클래스 필드 `_rotateToTarget`만 있음)는 예전 종류별 값. 'atk' kind(arrow·bolt …)는 그대로 — 렌더·소리 경로는 안 바뀐다.
- **모드 없는 스킬**: 자기 모드가 없고 표 지속 시간도 없는 스킬(다음 공격·탄약 — 能天使 S1 `projectile_angel` 30, 号角 S1, 锡人 S1·S2 PARACURVE 3 …)은
  스킬 프리팹(`[uc]skills.ab` `<prefabId>/…`)이 쏘는 가장 얕은 `_projectileKey`(End… 능력 빼고)를 그 공격에 쓴다 — 렌더의 스킬 꼬리(rules/fx.md 「모드 없는 스킬의
  투사체 꼬리」)와 같은 규칙. 지속 스킬의 스킬 투사체는 따로 도는 능력이라 안 쓴다. 공격 능력을 못 읽은 스킬 모드(灵知 S2)는 OTHER(예전 값).
- **스킬 모드 이름**: `shared/skill-modes.js skillModeIndex`가 대소문자를 무시한다 — 凯尔希·思衡托의 프리팹 모드가 `default`·`s1`·`s2`·`s3`라 지금까지 스킬이 모드에
  안 이어졌다. 이제 S2 의료 유닛이 `projectile_chr_kalts2_s2_dmg`(PARACURVE 12, 예전 orb 10 [ASSUMED])로 날고, S2·S3 공격 클립도 공식 모드의 것(`Skill_2_Attack`·
  `Skill_3_Attack`, `attackAnim`)이 된다(스킬 모드 이펙트·효과음 바인딩도 같은 함수). 다른 오퍼레이터는 해당 없음(소문자 모드는 그녀와 예비 오퍼레이터 Pith `char_612_accast`뿐,
  후자는 클립이 같아 동작 그대로).
- **치료**: 치료 모드의 shot이 날면(赫默 PARACURVE 5, 哈洛德·纯烬艾雅法拉 PARACURVE 7, 流明 PARACURVE 8, 莎草·录武官 TRACE 10) 닿을 때 회복, 그사이 대상이
  쓰러지면 회복 없음. 투사체 없는 치료(白面鸮·华法琳·调香师·瑰盐)는 예전처럼 즉시. 연쇄 치료의 튕김은 즉시 — 공식 클라에서 확인(2026-11-03): 파피루스(오퍼레이터) `projectile_chr_papyrs`의
  `ChainLightningHitBehaviour`(`_onlyCheckHitWhenReachTarget` 1·`_interval` 0, `ChainedSelector` `x-4`·최대 3)가 도착 때 한 번에 사슬 대상 전부를 치고 튕김마다
  `_atkScale` 0.75를 곱한다(= 감쇠 0.25), 그림은 선 이펙트뿐. 닿을 때의 처리는 공격 순간의 상태를
  따른다: 스킬의 `onHit`은 공격 때 스킬이 켜져 있었으면 부르고(`ai.js doHeal` `skillOn` — 流明 S1 沐雨의 비가 다음 치료 스킬이 끝난 뒤 닿아도 생김), 치료에
  `opts.isSkill`(스킬 프로필의 치료)을 실어 莎草 博览古卷 보호막의 스킬 배율이 붙는다. 流明 S3는 닿을 때 대상이 아직 이상 상태면 해제(공격의 플래그는 그때 이미 지워짐).
- **바뀐 값** (기본 모드, 3칸 기준): 투사체 없음 → 즉시 — 能天使(Default)·夕·莫斯提马·寒檀·莱恩哈特·雷蛇·送葬人·松果, 银灰 `projectile_svrash` NONE, 迷迭香
  `projectile_chr_rosmon_A` ATTACH; 대부분의 저격·근거리 원거리 14 → 10(隐现·空弦·雪猎·拉普兰德·断崖·仇白·崖心·歌蕾蒂娅·伺夜 …), 캐스터 11 → 10; 빠름: 深靛·格雷伊
  20, 新约能天使 30, 惊蛰·异客 15, 寒芒克洛丝 18, 蕾缪安 12; 느림: 初雪·巫恋 6, 灵知 9, PARACURVE 流星 6·缪尔赛思 7·锡人·号角·灰毫 5. 메카 캐스터는 본체 투사체
  (洛洛·至简·耶拉·荒芜拉普兰德 10). 전체 대조 표·측정 도구는 관리자 메모(오퍼레이터 투사체 속도 대조).
- **렌더** (`render/fx/speeds.js opProjSpeed`, `fx/projectiles.js shotSpeedOf`): 같은 shot으로 절차 투사체·공식 꼬리(`fxgame.js trailShot`)의 비행 시간을 맞추고,
  날지 않는 shot은 그리지 않는다. 모드는 렌더의 `_fxSkillOn`·`skillIndex`, 저지 대상은 그 휘두름의 `combat` 칸(주 대상을 자기가 저지 중, 시뮬 'swing' 일곱째)에 그 대상이 저지된 채 1.2칸 안일 때(2026-11-05): 시뮬은 대상별로 `blockedBy`를 보는데 렌더는 누가 막는지 몰라, 저지 중인 휘두름의 다른 대상을 옆 유닛이 1.2칸 안에서 막는 경우만 다르게 그린다. `FxSystem`에 `lookupDef`를
  넘김(`render/app.js`) — 2026-10-10부터 있던 절차 적 오브의 공식 속도(`enemyProjSpeed`)도 그동안 기록을 못 읽어 10으로 그려졌다. 화면 확인(2026-10-16, Windows
  Chrome 디버그 아레나, 샌드백 3칸): 隐现 절차 0.297 s·공식 꼬리 ≈ 0.29 s, 能天使 투사체 없음, 流星 0.50 s, 深靛 0.15 s, 오류 0. 실제 판 [화면 미확인].
- 로즈몬티스 S2·산탈라 S2의 AttachToTarget(`_immediatelyReach` 0)은 2026-10-31부터 공식 시점에 닿는다 — 아래 「오퍼레이터 시점·차례 묶음 B」 투사체. 닿는 틱은 「투사체가 닿고 멈추는 때」.
- 키트가 직접 쏘는 투사체(스킬 'strike' 등)는 키트 값 그대로(오퍼레이터에게서 유닛으로 쏘는 것은 2026-12-14부터 그 스킬 기록의 속도·두 점 — 아래 「투사체의 출발·도착 점」). 티피(스카이레인저)는 2026-11-03부터 원거리 — 「오퍼레이터 공격 형태」.
- 테스트 `test/sim/op-shot.test.js`(데이터·비행 시간·저지·렌더 짝·실제 판 경로의 치료 지연). 원거리 오퍼레이터 피해 시각이 바뀌어 golden이 움직인다.

### 투사체가 닿고 멈추는 때 (2026-12-11)
공식 클라에서 확인(`Projectile.OnTick`·`EnsureLifeTime`, `AttachToTarget.OnTick`, `AdvancedMovement`·`ParacurveMovement`·`BasicMovement`의 `OnTick`·`DoCheckReached`·
`DoCheckReachedInternal`, `AsyncUtil.WaitForFixedSeconds`). 계산은 `server/sim/projectiles.js` 한 곳. 투사체는 쏜 다음 단계에 첫 차례를 돈다.
- **닿음**(`REACH`): 날아가는 투사체는 차례마다 움직인 뒤 목표 점과 0.1 안이면 닿는다(전: 목표를 지나칠 때 — 많은 탄이 한 틱 늦었다). 공식은 높이까지 3차원으로
  재지만(포물선은 판 위 2차원) 시뮬은 판 위 거리만 본다 [추정·엔진: 시뮬에 높이 없음].
- **출발 지연** `_delayToStart`(`waitTurns`): 남은 시간이 1e-5보다 큰 동안 차례마다 한 틱씩 줄이기만 하고 그다음 차례에 닿거나 날기 시작한다(0.1초 → 넷째 차례).
- **붙는 투사체** `AttachToTarget`(`attachTurns` → `shot.turns`): 날지 않고 첫 차례(다음 단계)에 닿는다 — 즉시(`_immediatelyReach`)인 것도 공격 순간이 아니다. 혼 S2의 근접 탄도 같다(위 「포트리스(要塞)의 공격 셋」).
- **수명 끝**(`lifeTurns`): 공식 틱은 1/30초보다 아주 조금 짧아 36틱이 1.2초에 못 미친다 → 로즈몬티스 S2는 37째 차례.
- **닿은 뒤 멈춤** `_delayAfterReached`·`projectile_delay_time`(`stopSteps`): 닿은 단계에 시작한 전투 코루틴이 `초 ÷ 틱`(짝수 반올림, 최소 1) 프레임을 세고 유닛 차례 뒤에
  멈춘다. 닿은 단계가 첫 프레임이라, 닿을 때 건 `stopSteps` 틱 타이머와 같다. `AttachToTarget`을 쏜 때부터는 한 틱 더(`attachStopTime`).
- **늦게 태어나는 투사체** `_randomDelayToBorn`(기록의 `born`; `shared/tier1.js bearShot`, 2026-12-26 공식 클라에서 확인: `Projectile._InitInline`·`_DelayToBorn`): 쏠 때 0부터 그 값 사이의
  시간을 발마다 하나 뽑아(전투 난수) 전투 코루틴으로 기다린다. 기다림은 프레임 수로 짝수 반올림, 적어도 하나(`stopSteps`). 그 코루틴은 전투의 것이라 기다리는 동안 쏜 유닛이나 대상이 쓰러져도 태어난다.
  첫 차례는 태어난 다음 단계다. 능력의 주문이 쏜 것은 코루틴 차례라 다음 단계부터 세고, 유닛 차례(버프 트리거의 `EmitProjectile`)가 쏜 것은 그 단계의 코루틴 차례가 첫 프레임이라 한 단계 이르다(「전투 코루틴 차례」 — `battle.after`가 센다).
  이 모드에서 쓰는 것은 넷이다(EN 투사체 전수; 나머지는 이 모드에 없는 적과 안 쓰이는 프리팹):
  - 로고스 재능 1(0.3초): 공격이 쏘면 코루틴 차례, S1의 처치가 쏘면 유닛 차례(`diy.md` 「선발 추가 페넌스·로고스·비비아나」).
  - 텍사스(`char_102_texas`) S2의 검(0.5초): 두 발사 모두 코루틴 차례(`MultiRangedAttack`). 수명 0.2초라 태어난 뒤 일곱째 차례에 친다. 둘째 발사는 첫 발사의 23프레임 뒤(전: 24).
  - 텍사스 디 오메르토사(`char_1028_texas2`) S3의 검(0.3초): 버프 트리거는 유닛 차례지만 `EmitSword`를 시전만 시키고, 그 능력이 한 프레임을 기다려 같은 단계의 코루틴 차례에 쏜다. 수명 0.1초라 넷째 차례에 친다.
  - 오올헤약(`char_4027_heyak`) S3의 회오리(0.3초): 공격의 타격이 `WindAttack`을 시전하고(`TriggerAbility` `_castDirectly` → `AbilityParallelGroup.CastDirectly`), 그 세 능력이 저마다 한 프레임을 기다려 다음 단계의 코루틴 차례에 쏜다.
    회오리는 차례마다 수명 시계 → 타격 → 이동 순이다(컴포넌트 차례 `SelectorHitBehaviour` → `FarthestPointMovement`): 태어난 다음 단계에 제자리에서 먼저 치고, 마지막 차례(121째)에는 치지 않고 사라진다. 배율은 그때의 시계로 정해진다(`ScaleAtkScaleViaTimeRatioBehaviour.OnHitTarget`).
  - 전: 텍사스 둘과 오올헤약은 뽑은 초를 그대로 타이머에 넣어 한 틱까지 늦었고, 텍사스 둘의 수명은 한 틱 짧았고, 검과 회오리의 피해는 투사체 피해가 아니었다. 회오리는 공격 순간에 나와 태어난 그 틱에 치고 움직였으며, 태어나기 전에 그녀가 떠나면 사라졌다.
  - 재발 방지: `test/content/late_born_shots.test.js`, 로고스는 `test/content/op_logos.test.js`.
- 이 때로 맞춘 것: 산탈라 S2(19틱), W(선발) S3 폭탄(91틱), 골든글로우 자폭(11틱), 로즈몬티스 일반 공격(1틱)·S2(37틱), 블레이즈 디 이그나이팅 스파크 S3(10틱), 위셔델 S2(4틱),
  리프레사 S2(37·49·61틱), 메커니스트 S3 십자(25틱), 엑시아 더 뉴 커버넌트 폭격(10틱). 한 틱 차이가 없던 것: 위셔델·그레이 더 라이트닝베어러의 여진(0.15초 → 5틱)과 구체.
- 키트가 스킬로 던지는 투사체의 비행·닿음·영역은 `shared/tier1.js throwShot`·`landedArea` 하나다(쏜즈 더 로드스타·틴맨·포덴코·홈바운드, 영역 없이 `throwShot`만: 미스 크리스틴 S2·지에윈 S2). PARACURVE(`ParacurveMovement`)도 닿음 0.1과
  닿은 뒤 멈춤이 같다(`_UpdateAfterReach`).
- **쏜즈 더 로드스타 S1·S2**: 연금 유닛은 속도 10으로 날아가 닿은 뒤부터 작용하고(`_onlyCheckHitWhenReachTarget`), 그때부터 `projectile_delay_time`(+「심상」) 뒤 멈춘다(전: 타격
  순간부터). S2의 이동 방향은 던질 때 그녀 자리 → 닿은 자리. 이동과 커짐은 닿은 뒤 `remaining_time`초만이고 「심상」은 이를 늘리지 않으며(`thorn2_t_1`은 `projectile_delay_time`만 씀),
  커짐은 초당 처음 반경 × `value`다(`ScalableAuraHitBehaviour`; 전: 초당 `value` 칸을 끝까지).
- **타이머로 치는 투사체**(`pulseTurns`): `SelectorHitBehaviour`의 `_interval`은 닿은 차례부터 차례마다 한 틱씩 줄고 0 이하면 친 뒤 주기 전체로 다시 시작한다(`PeriodicTimer.Update` — 나머지를
  넘기지 않음) → 0.5초는 16틱, 1초는 31틱, 0.5333초는 16틱. 그 행동에 `_ignoreSmallEps`가 켜져 있으면 0.0001초 이하가 남았을 때 치므로(`pulseTurns`·`attachPulses`의 `eps`) 0.5초는 15틱, 1초는 30틱이다 —
  CN 투사체 전수에서 켜진 것은 패신저 S3, 쏜즈 더 로드스타 S3의 영역, '가상적: 지느러미'의 전류 둘(한 번만 침), `projectile_char_ghost2_e_arrowrain`·`projectile_enemy_mcnist_multi`·`projectile_trap_bonore`(뒤 셋은 우리 키트와 적이 쓰지 않음)뿐이다. `_waitFirstPeriod`면 첫 주기(`_firstPeriod`가 있으면 그것)를 닿은 차례부터 기다린다. 수명이 끝나는 차례에는 치기 전에 멈추고(`Projectile.OnTick`),
  출처가 죽어 멈추는 것은 `_stopWhenSourceInvalid`일 때뿐이다.
- **적 능력의 붙는 투사체**(2026-12-11; 전: 쏜 순간 또는 초 타이머): `projectiles.js attachShot`(한 번 치는 것)·`attachPulses`(타이머). 닿는 순간 대상이 살아 있으면 그 자리로 옮겨 놓고 친다
  (`BasicMovement.DealReached`). `_alwaysHitTraceTargetInTheEnd`인 것은 닿을 때 안 맞은 대상을 수명 끝에 친다(래트킹 [모래의 노래]·포트브레이커 미사일). 쏜 뒤 치는 차례: 래트킹 [모래의 노래]·'즈자이' [경천위지]·
  살카즈 왕정군 정예 캐스터 [죽음의 눈] 끝 폭발 1, 래트킹 [모래 지옥] 1·32·63…(15번), 알리스테어, 제국의 여광 [왕권 호령] 4(수명 0.12초 끝, `_onlyCheckHitWhenStop` — 떨어지는 장비도 그때), 가상적: 지느러미 뇌우 5
  (`_firstPeriod` 0.15), 고정밀 런디니움 방위군 자주포 16·32·…(맞힌 것 10번까지, 수명 6초 — 빈 차례는 안 셈), 포트브레이커 미사일 19, '제국의 갑옷' 포격 40·56·…(8번), 제국 아틸러리 타게티어 91, W 폭탄 97(수명 3.2초 끝).
- **오퍼레이터 키트가 직접 두는 붙는 투사체**(2026-12-11; 전: 쏜 순간 또는 초 타이머): 적 능력과 같은 `projectiles.js attachShot`·`attachPulses` 하나로 둔다. 프리팹이 정한 차례: 아이린 S3 폭격·
  제시카 더 리버레이티드 S3 폭발·Mon3tr S3 연쇄 치료·트라고디아 '본능의 소환' 퇴장 폭발 1(다음 단계), 패신저 S3 폭풍 15·30·…·120(0.5초 주기, `_ignoreSmallEps`, 첫 주기를 기다림 — 여덟 번; 중심 칸은 닿을 때 정하고 그녀가 떠나면 멈춤,
  수명 `projectile_delay_time` + 0.3초), 클레멘티아 S3 포탄 31·62·93, 글래디아 S3 소용돌이는 46틱마다(1.5초), 트라고디아 '본능의 소환'의 유인은 4틱마다(0.1초), 테리토리야 두 번째 재능은 쓰러지면 22(0.7초)·
  다른 퇴장이면 4(0.1초, 전: 바로 — 수명 끝에 멈추며 침).
- **붙어서 안에 있는 동안 작용하는 것**(2026-12-11, 공식 클라에서 확인):
  - 루멘 S1 沐雨: 비(`projectile_chr_lumen_s1`)는 치료가 닿은 다음 단계에 대상에게 붙어 대상을 따라다니고, 대상 칸과 둘레 8칸(`x-4`)의 아군이 들어온 때부터 1초마다 치료받으며 나가면 바로
    끝난다(`AuraHitBehaviour`; 전: 닿은 순간 둘레에 있던 아군만 끝까지). 수명 `projectile_life_time` 끝에 멈추고, 루멘이 쓰러지면 바로 멈춘다(`_stopWhenSourceInvalid`).
  - 쏜즈 더 로드스타 S3의 영역: 타격 뒤 16째 차례에 닿아 그 차례부터 30틱마다 친다(1초, `_ignoreSmallEps`). 타격마다 공격력·방어력·마법 저항 감소를 `interval`초 동안 걸고(영역을 나가도 그만큼 남음; 전: 안에
    있는 동안과 그 뒤 최대 0.5초) 피해를 준다. 수치는 두 타격 사이에 한 단계씩 오른다. 여러 영역의 감소는 가장 센 것 하나, 피해는 영역마다.
  - 왕 跟子(`WangStoneHitBehaviour`): 무장한 첫 차례에 한 번, 그 뒤 4틱마다(0.1초) 자기 범위의 적을 찾는다(전: 매 틱). 놓인 돌은 투사체가 아니라 매 틱 그대로.
  - 실버애쉬 더 레인프로스트 S3: 범위에 붙는 투사체(`projectile_chr_svash2_s3`)는 공격이 아니라 은신 무효다 — 적이 들어온 때와 그 뒤 0.5초마다 1초짜리 은신 면역을 건다(나가거나 스킬이 끝나도 남음). 공격은
    아래 「凛御银灰 S3 变革已至의 새」.
- **보스가 붙여 두는 투사체 둘**(2026-12-11, 공식 클라에서 확인; 키트 `content/bosses.js`):
  - '사미의 의지' 「자연의 요동」의 밧줄(`projectile_enemy_smdeer_s`): 버프는 투사체가 태어날 때가 아니라 닿을 때, 곧 주문 다음 단계에 붙는다(`_alwaysHitTraceTargetInTheEnd` → `Projectile.DealProjectileReached`가 붙은 대상을 치고
    `ActionController.OnHitTarget`이 능력의 버프를 건다; 전: 주문한 단계). 멈추는 때는 301째 차례(`lifeTurns(projectile_life_time)`; 전: 초로 셈)이고, 출처나 대상이 사라지면 그다음 자기 차례에 멈춘다. 피해는 버프가 30틱마다 열 번.
    기절과 피해는 제 시간이 없는 버프 하나(`lifeTimeType` INFINITY)라 **저항이 기절을 줄이지 않고**, 버프의 시간이 빨라져 피해 주기가 ×(1 − 저항)이 된다(`Buff._PreprocessDeltaTime`; 전: 기절만 짧아짐). 주기는 걸릴 때의 저항으로 잡는다.
  - 충격지계의 레이저(`projectile_enemy_acfnca`, `LaserHitBehaviour`): 닿음 검사(`_checkReached`)가 없지만 상자를 다시 잡는 주기 `_updateBoxColliderInterval` 0.03초가 한 틱보다 짧아 첫 차례부터 매 차례 상자를 두 충격지계 자리로 잡는다.
    곧 낸 다음 단계부터 작용한다(전: 낸 단계). 안에 있는 동안만 공격 속도 감소가 걸리고 나가면 바로 풀린다(`_fixDealHitTargetLeft`; 전: 0.15초 남음). 수명은 끝이 없고 어느 한쪽이 쓰러지면 다음 차례에 멈추며 모두 푼다.
    [추정·엔진: 상자 안에 있지만 고를 수 없던 오퍼레이터는 매 차례 다시 본다 — 공식은 충돌체가 들어올 때 한 번 보는데, 크기가 바뀐 상자가 다시 「들어옴」을 내는지는 물리 엔진 내부]
- **시간으로 닿는 적 탄**(2026-12-17, 공식 클라에서 확인 — `AdvancedMovement.OnTick`): `_moveType` 1(TRACE_TARGET_WITH_SPEED)에 `_onlyReachedInTime` > 0이면 틱마다 속도를 남은 거리 ÷ (그 값 − 지난 시간)으로 둬 `_speed`와 상관없이 그때 닿고(추출 기록 `inTime` — 쏜즈 더 로드스타 ALC-Y의 특수 연금 단위, rules/fx.md 「능력이 쏘는 투사체의 그림 속도」), `_moveType` 2(TRACE_TARGET_WITHIN_TIME)는 그 값이 아니라 투사체의 남은 수명으로 나눠 수명이 끝날 때 닿는다. 시뮬(`ai.js shotSpeed`·`enemies/helpers.js shoot`)과 렌더(`render/fx/speeds.js`)는 적 탄을 `speed`로 날리므로, 적 탄 기록에 `inTime`이 있거나 일반 공격·스킬 탄이 TRACE_TARGET_WITHIN_TIME이면 `tools/build-data.mjs enemyProjectiles`가 멈춘다. 지금 그런 적은 없다: EN·CN 투사체 전부에서 `inTime`이 있는 적 탄(`projectile_enemy_mpiced`·`mpprme_ice`·`_ice_2`·CN `pppgst_cost`)은 정체화된 환상 α(`enemy_10080_mpiced`)·의태 기계(`enemy_1565_mpprme`)·`enemy_10191_pppgst`(CN) 같은 다른 모드의 적 것이고(2026-12-17 적 추출을 다시 돌려 봄), TRACE_TARGET_WITHIN_TIME 중 우리 적의 것은 스카이베일 토스트기의 재능 폭탄 하나라 키트(`bounty.js kitNsbomb`)가 그 수명으로 잰다(아래 「규정 적·보스」). 재발 방지: 원인 제거 — `tools/build-data.mjs enemyProjectiles`가 멈춤.
- **응집된·분산된 영혼의 잔해 `Laser`**(`projectile_enemy_lrwzrd_*`, 2026-12-11, 공식 클라에서 확인; 키트 `content/enemies/critic.js`): 속도 1000인 `HarpoonMovement`라 첫 차례(주문 다음 단계)에 지도 끝에 닿고, 그때
  `LaserHitBehaviour.OnProjectileReached`가 상자를 켠다 → 첫 타격은 주문 다음 단계(전: 주문한 단계). 같은 유닛은 `_keepAlreadyHitTime` 1초가 지난 뒤, 곧 31차례 뒤에 다시 친다(`Projectile.CheckTargetAlreadyHit`; 전: 30틱).
  시전이 끝나는 단계에는 치지 않는다(`OnCastEnd`가 시전자의 차례에 투사체를 끊음).
- **마력이 주입된 영혼의 유해·순수한 그림자 영혼의 유해의 화염구**(`projectile_enemy_lrmzrd`, 2026-12-11): 다른 투사체처럼 띄운 다음 단계에 첫 차례를 돌아 그때부터 돌고 친다(전: 띄운 단계부터).
- **르무엔 S3 폭격**(2026-12-11, 공식 클라에서 확인 — `lemuen_s3_end`의 `EmitProjectileFromManagedProjectiles`, `projectile_chr_lemuen_s3`·`_attack`): 스킬이 끝나는 순간 조준 표식마다 투사체가 하나씩 생기고
  `hit_interval`이 첫째 0.1초, 다음마다 0.3초씩 늘어 그때 포탄을 낸다(수명 10초 안 = 최대 33발). 포탄은 움직이지 않고 수명 0.25초 끝에 친다(전: 첫 포탄이 스킬 끝에 나가 0.3초 뒤에 침, 자료가 없던 추정값). 표식의 투사체에는
  `_stopWhenSourceInvalid`가 없어, 스킬이 끝난 뒤 그녀가 쓰러지거나 퇴각해도 남은 포탄이 모두 떨어진다(전: 버림).
- **시간 있는 스킬이 제 능력으로 던지는 투사체**(`shot.throws`, 2026-12-11; 전: 유닛 중심 거리 ÷ 속도): 능력의 마운트 점(총구)에서 나와 칸으로 난다(`ProjectileToTileAbility.CreateProjectileOnTile`). 총구 자리는 그 능력의 클립과 던지는
  시각(`_preDelay`, 또는 `OnAttack`)의 자세로 자료가 싣는다(아래 「투사체의 출발·도착 점」). 미스 크리스틴 S2는 닿은 차례부터 31틱마다, 지에윈 S2는 총구에서부터 길 위의 적도 치고 같은 적은 31틱 뒤에 다시, 울피아누스 S3은 닿은 차례에 피해·【이동】
  (자기 칸에 던져도 총구에서 난다). `_waitForProjectileInvalid`인 앞의 둘은 시전이 끝나면(쓰러짐·【이동】) 투사체도 거두고(`stopThrown`), 투사체가 사라질 때 스킬이 끝난다. 첸 더 던스트릭 S3의 검기와 안젤리나 더 멜로우 위시 S2의
  활공은 발밑(`GROUND`)에서 나가고 닿는 점이 없어 그대로다 [추정·CN: 활공의 이동 갈래(`_moveType` 8, 프리팹의 속도 곡선 `FuncCurveMovementData` `_speed` 4.8)는 CN에만 있어 어느 속도를 쓰는지 못 읽음 — `_speed` 6의 고른 속도로 둠].
- 재발 방지: `test/sim/projectile-reach.test.js`, `test/content/kits_thrown_speed.test.js`(던지는 투사체의 출발점), `test/content/op_christ.test.js`·`op_hbound.test.js`, `test/content/kits_t6.test.js`(패신저·르무엔), `test/content/kits_alt_t5.test.js`(쏜즈 더 로드스타 S3·실버애쉬 더 레인프로스트 S3),
  `test/content/kits_alt_t6.test.js`(루멘 S1), `test/local-patch-diy-wang.test.js` 「an armed 跟子 looks …」, `test/sim/official-event-fields.test.js` 「the AttachToTarget projectiles of enemy abilities …」, `test/content/enemies_bosses.test.js` 「… 自然涌动: stun and damage from the step after the spell …」, `test/seasons-act3-enemies.test.js` 「冲击之械's laser …」·「魂灵残迹: with a soul …」.

### 끌어당김은 시간에 걸친다 (2026-12-11)
공식 클라에서 확인(`HarpoonProjectile`·`NetCatcherProjectile`·`VortexMultiHitBehaviour`의 `_DoPull`/`DoLink`, `Enemy.BeginPull`·`StillPull`·`TryEarlyStopPull`·`EndPull`,
`Enemy.States.UnbalanceState`, `BattleFormula.CalculatePullForce`, `BattleUtil.CalculatePullAttenuationFactor`·`CheckTargetWithinBlockRange`, 적 프리팹 `Rigidbody2D`, 물리 설정). 전: 한 번에 옮기고 1초 동안 失衡.
- **힘**: 당기기는 적의 몸(모두 질량 1)에 매 틱 주는 힘이다 — gamedata_const `pullForces`에서 힘 등급(주인의 것 포함) − 무게 ≥ 0이면 40~46, −1이면 10, −2면 2, ≤ −3이면 0(투사체가 바로 멈춤) — × (남은 거리 ÷ 처음 거리)⁴.
  失衡 동안의 마찰은 초당 4.905칸/초(마찰 계수 1 × 중력 9.81 × 0.5). 이 식이 PRTS 「拉力-位移近似对应表」(≥ 0 끝까지, −1 약 35 %, −2 0.03칸)와 「推力-位移」 표(1.7·0.12칸)를 그대로 낸다.
- **때**: 투사체가 닿은 다음 틱부터 30틱(`_linkDuration` 1초), 힘 등급 − 무게 ≤ −2면 15틱. 회오리(글래디아 S3)는 타격한 틱부터 15틱(`_pullDuration` 0.5초). 捕网은 첫 단계(글래디아 S3 0.3초 — 捕网 자리로, 울피아누스 S1 0초) 뒤 둘째 단계
  (1초·1.3초 — 주인 앞 0.5 + 난수 0~0.3칸). 데겐블레허 S3·글래디아 S3 끝은 대상에 붙는 투사체라 타격 다음 틱에 닿는다.
- **멈춤**: 목표 0.05 안이나 주인의 저지 범위(0.6708) 안에 들면 그 자리에 서고 힘이 꺼진다(미끄러져 들어온 만큼은 안쪽에 선다). `_stopAfterPulledBack`이면 투사체도 끝난다(데겐블레허 S3, 성원 S2, 두 捕网의 둘째 단계) — 이미 안에 있으면 失衡도 없다.
  나머지(클리프하트 S2, 글래디아 S1·S2, 가비알 디 인빈서블 S2)는 시간이 다할 때까지 失衡으로 잡아 둔다. 성원 S2는 대상 자리 0.25칸 안까지(`_pullSourceOffset` 0.2 + 0.05; 전: 0.3 추정). 쏜 오퍼레이터가 쓰러지면 멈춘다.
- **失衡은 저지 불가다**(`UnbalanceState.abnormalFlagMask` = BLOCK_FREE): 밀리거나 당겨지는 동안 아무도 막지 못하고(전: 막을 수 있었다), 막고 있던 적을 당기면 풀린다(전: 안 당겨짐 — 추정이었음). 끝나면 쏜 유닛이 즉시 찾는다.
- **정예 모듈의 끌기 피해**(클리프하트·글래디아, 2026-12-11 공식 클라에서 확인)는 끌리는 동안 나뉘어 난다: 당기기가 적을 잡으면(`ON_MAKE_ENEMY_UNBALANCED`) `slchan_e_rupture`·`glady_e_rupture`가 붙어
  0.066초(2틱)마다 그사이 움직인 거리 × `value`의 마법 피해(`DamageByDistance`, 무엇이 움직였든), 失衡이 풀려 있으면 스스로 끝나고, 당기기가 끝날 때(`ON_END_PULLING`) 나머지를 준다(`shared/tier1.js dragDamage`; 전: 끝에 한 번). 합은 같다.
- **날아가는 작살·닻**(2026-12-11, 공식 클라에서 확인): 클리프하트 S2·울피아누스 S1은 초속 10칸으로 총구에서 날아가 닿을 때 피해, 다음 틱부터 당긴다(전: 쏜 순간). 쏜 오퍼레이터가 쓰러지면 없어진다.
  - 클리프하트 S2의 **기절은 작살이 멈출 때**(`_extraBuffsInTheEnd`; 전: 피해와 함께) — 그래서 근접 부유 적은 끌리지 않고(失衡면역이라 바로 멈춤) 기절만 한다. 대상은 먼 순서(`DIST_TO_SOURCE_DES`).
  - 울피아누스 S1은 스킬의 대상(막고 있는 적, 없으면 스킬 범위의 가장 먼 지상 적)이 **시전 시작 때 서 있던 자리**로 날고(`NetCatcherMovement` → `firstPullBackDestination`), 잡는 적도 시전 시작 때 정한다: 그 적과 둘레 반경 0.8(선택자 원; 전: 1.5) 안의 먼 순서로 `max_target`.
    잡는 적 고르기(2026-12-13, 공식 클라에서 확인: `RangedAttack` `_selectTargetTiming` 0·`_alwaysIncludeTarget`, `BlockedOrAdvancedSelector.DoFindTargets`·`ValidateTarget`, `AbilityStandard.UpdateTargets`·`DoCastOnTargets`, `NetCatcherProjectile.OnInit`):
    그가 막고 있는 적이 자리와 상관없이 먼저(전: 원 안의 적만), 남는 자리를 원 안의 적이 그에게서 먼 순서로 채우고(한 적은 한 번), 스킬의 대상이 빠졌으면 마지막 자리가 그 적으로 바뀐다. 다시 고르지 않는다 —
    던지기(`Skill_1_Begin`의 `OnAttack`) 전에 스킬의 대상이 쓰러져도 다른 적에게 새로 던지지 않고, 이미 잡힌 적 가운데 살아 있는 적마다 닻이 그대로 대상이 서 있던 자리로 날아간다(전: 대상이 쓰러지면 닻이 하나도 안 나감). 모두 쓰러졌으면 닻은 없다(`_emitToInputPosWhenTargetIsInvalid` 꺼짐).
    대상이 이미 풀로 돌아가 버렸으면 공식은 닻의 목적지를 정하지 않고 오류만 남기는데(`_allowInputTargetDead` 꺼짐), 시전 시작에서 던지기까지는 짧아 닿지 않는 갈래로 본다(추론). 재발 방지: `test/content/kits_alt_t5.test.js` 「乌尔比安 S1: the caught enemies are chosen as the cast starts …」·「… the enemies he blocks are caught first …」.
  - 성원 S2의 연결은 다음 단계에 닿는다(속도 1000). 연결 대상은 위협도 순(`HATRED_DES`; 전: 가까운 순).
- 벽에 닿으면 벽 쪽 속도만 없어지고 나머지로 미끄러진다 [추정·엔진: 충돌체].
- 화면은 적이 스냅샷을 따라 움직이고 얼굴은 그대로(`haul` fx). [화면 미확인]
- 걷는 속도는 당기기가 끝나도 그대로 이어진다: 걷기는 `Enemy._MoveByCursor`가 `MoveController`의 속도로 자리를 직접 옮기는 것이고 끌기·밀기는 `Rigidbody2D`의 속도라 서로 다르다(失衡이 끝날 때 `_ResetPhysicsStatus`가 뒤엣것만 0으로).
- **시전이 당기는 것**(`PullCastTargets`: 미저리 S3, 뮤엘시스 S3 유동체의 `PullS3`): 작살과 같은 힘으로 앞 0.5칸 점까지 0.5초(`_pullDuration`; 힘 등급과 상관없음), 타격 두 단계 뒤부터, 끝나면 그 자리에 선다(`Battle.castPull`). 전: 1초, 유동체는 자기 중심으로. 유동체가 막은 적은 안 당긴다(`mlyss_wtrman_s_3[block]`을 뺌).
- 재발 방지: `test/sim/playtest6-combat.test.js` 「#14 pulls …」(표와 대조), `test/sim/unbalance.test.js`, `test/content/kits_t1t2.test.js` 「2_03 崖心 …」(저지·기절 시각, 나뉘는 끌기 피해), `test/content/kits_alt_t5.test.js` 「乌尔比安 S1 …」; 총구 자세는 원인 제거 — 생성기가 채널 클립(`throwClip`)을 읽음.

### 투사체를 기다리는 시전 (2026-12-11)
공식 클라에서 확인(`RangedAttack.OnWaitForPostDelay`·`OnCastEnd`, `ThreePartChannelingAnimation.DoPlayAnimation`·`UpdatePlaybackSpeed`, `LinkProjectile.OnTick`, 스킬·오퍼레이터 프리팹). 전: 시전은 공격 간격만큼이라 작살이 아직 당기는데 다시 공격했다.
- **대상**: 클리프하트 S1·S2, 글래디아 S1과 S2 모드의 공격, 울피아누스 S1 — `_waitForProjectileInvalid`·`_fireAttackFinishWhenProjectileInvalid`·`_waitForAnimEndWhenProjectileInvalid`가 모두 켜지고 채널의 루프가 공격 끝 사건을 기다리는 능력. 추출(`attack_timing.py link_fields`)이 `link { post }`로 적고 `build-data linkOf`가 끝 클립 길이를 붙인다(`_timeMode`가 0이 아니면 멈춤).
- **길이**: 시작 클립의 `OnAttack`에 쏘고, 쏜 투사체가 모두 끝날 때(비행 + 당기기)까지 루프, 그 뒤 끝 클립 — 단 max(공격 간격 − 시전 시작부터 지난 시간, `_minPostDelayWhenProjectileInvalid` 1초)를 넘지 않는다. 쏜 것이 없거나 투사체가 시작 클립보다 먼저 끝나면 시작 클립이 다 돈 뒤 끝 클립(`DoPlayAnimation`은 시작 클립의 길이를 먼저 기다림; 전: 그 나머지를 안 기다림). 쿨(공격 간격)은 시전 시작부터 돈다. 시작·끝 클립은 공격 간격이 둘의 합보다 짧을 때만 그 비율로 빨라진다.
- **끊김**: 시전이 먼저 끊기면(기절·무장 해제·쓰러짐·【이동】) 투사체도 그 자리에서 멈추고, 침묵이면 투사체만 멈추고 시전은 끝 클립으로 간다. 클리프하트 S2의 작살은 날아가는 중에 멈춰도 노린 적을 기절시킨다(`_extraBuffsInTheEnd`, 피해는 없음). 글래디아 S2가 끝나도 그때의 공격은 끊기지 않고 끝까지 간다(`_interruptAbilityOnDetach` 0).
- **잡은 적이 쓰러진 닻·捕网**(울피아누스 S1, 글래디아 S3 끝; 2026-12-12, 공식 클라에서 확인 `NetCatcherProjectile._DoPull`의 끝·`GetEffectFollowTarget`): 그 시전이 잡은 적 가운데 하나라도 살아 있으면 그 투사체는 바로 없어지지 않고
  둘째 단계 시간(`_secondPartTime` 1.3초·1초)만큼 더 남고 시전도 그만큼 이어진다(닿을 때의 피해로 쓰러져도 같음). 아무도 안 남았으면 바로 멈춘다. 전: 쓰러지는 대로 끝남. sim: `Battle.netToFront`의 `foes`. 재발 방지: `test/sim/link-cast.test.js` 「… that falls stays 1.3 s more …」·「… fallen on the 捕网 …」.
- **글래디아 S3 끝 `FinalAttack`**도 같은 시전이다(捕网, 「즉발 스킬의 시전」 「글래디아 S3 끝 `FinalAttack`」). 다른 점은 끊길 때다: 묶음이 진행 중 능력을 끊지 않으므로(`_alsoInterruptCurrentSubAbility` 0) 기절·빙결·수면으로 Skill 상태가 끝나도 시전은 혼자 이어진다.
  捕网은 주인이 침묵이거나 기절(STUNNED)일 때만 멈추고(`LinkProjectile.OnTick` `isSilencedOrStunned`) 빙결·수면에는 계속 당긴다. 던지기 전에 끊기면 그 클립의 `OnAttack`이 안 오므로 다음 공격의 `OnAttack`(`WaitForNextEvent`는 주인의 다음 것을 받음)이나 대기 상한(시전부터 공격 시간) 중 먼저 오는 때 던진다. 전: 수명 1.3초로 고정, 던지기 전 기절이면 捕网이 없었고 던진 뒤에는 기절·침묵에도 끝까지 당겼다.
  捕网의 자리에 적이 없어도 하나는 그 자리에 나가고(`_emitToInputPosWhenTargetIsInvalid`, `RangedAttack.DoCastOnTargets`) 아무도 안 잡은 채 수명(데이터 `cast.close.life` 1.3초)과 빈 둘째 단계 한 틱을 산다 — 시전도 그만큼 이어진다. 못 움직이는 적(힘 등급 − 무게 ≤ −3)만 잡은 捕网은 바로 멈춘다.
- 글래디아 S2의 타격은 `Skill_2_Begin`의 0.433초, S1(대체 시전)은 `Skill_1_Begin`의 0.333초다(전: S2는 루프 클립 길이 1.333초 — 채널 능력의 클립을 못 읽음).
- **공격의 채널 화면**(2026-12-14): 공격 갈래(글래디아 S2 모드의 공격, 글래디아·클리프하트 S1의 대체 시전)도 공식은 공격마다 시작 클립(`OnAttack`이 타격) → 작살이 끝날 때까지 루프 → 끝 클립이다(`ThreePartChannelingAnimation`). 시뮬은 작살이 끝날 때 `['endScale', id, k, 남은 시간]`을, 시전이 끊기면 `['endScale', id, 0]`을 낸다(`linkcast.js tickLinkCast`; 전: 스킬 시전 갈래만 알림). 화면(`render/spine.js _chanOf`·`_chanEnd`)은 휘두름마다 시작 클립을 그 `OnAttack`이 타격에 닿게 틀고 루프를 돌리다가 사건에 끝 클립을 1/k 배로, 남은 시간에 끊는다. 대체 시전의 스킬 끄기 사건은 그대로 타격 때 온다(그때 스킬이 끝남, `fireReplacement`) — 화면은 채널을 끊지 않는다. S2가 끝나도 그때의 공격 채널은 끝까지 돈다. 전: S2는 쉬고 난 휘두름만 `Skill_2_Begin`(렌더 추정 간격 0.35초)을 앞에 붙이고 그 밖에는 `OnAttack` 없는 루프 클립을 약 3배로 틀었고, S1은 타격 때 끝 클립으로 넘어가 루프가 없었다. 재발 방지: `test/sim/link-cast.test.js` 「… on the real match path: as the harpoon of an attack is gone …」, `test/render/attack-channel.test.js`. [화면 미확인]
- **정예 모듈의 끌기 피해는 회피된다**: `DamageByDistance`의 피해는 `_attackType` BUFF인 마법 피해로 `ignoreMissFlag`가 없다(두 모듈 같음; 전: 안 됨).
- **채널 없는 기다림**(공식 클라에서 확인: `RangedAttack.OnWaitForPostDelay`·`OnCastEnd`, `Projectile.OnProjectileStop`): `_waitForProjectileInvalid`만 켜지고 제 클립이 있는 능력 — 에어스카르페 S1, 노시스 S1, 메테오라이트의 공격·S1·S2, W S1, 패신저의 공격·S1·S2, 위디 S3, 아스트젠의 공격·S2, 레이즈의 공격·S2, 르무엔의 공격·S1·S2, 산크타 믹사파라토 S2(데이터 `link.bare`).
  시전은 제 동작(클립 × 배율)과 쏜 투사체의 비행 중 늦게 끝나는 쪽까지다(전: 동작만; 공격 속도가 빠르거나 대상이 멀면 투사체가 날아가는 중에 다시 쳤다). 쿨은 시작부터 돈다. 날아가는 중에 시전이 끊기면(기절·빙결·무장 해제·쓰러짐) 투사체가 그 자리에서 멈춘다 — `_alwaysHitTraceTargetInTheEnd`(`link.trace`)면 노린 적만 그 순간 맞고(폭발·사슬 없음), 꺼진 패신저·레이즈의 것은 사라진다. 침묵은 안 멈춘다. 르무엔 S1·S2(`_notClearProjectileWhenCastEnd`, `link.keep`)는 끊겨도 계속 난다.
  실버애쉬 더 레인프로스트 S3의 기다림은 자기에게 붙은 새 오라(`BirdAura_Self`)의 능력 것이라 그의 공격을 막지 않는다 — 바꿀 것 없음.
- **네크라스 S2의 끝**(공식 클라에서 확인: `LinkProjectile.OnInit`, `LassoProjectile.DoLink`, `SkillData.InitIfNot`, `BasicSkill._OnReceiveAttackFinishEvent`, 스킬·투사체 프리팹): 연결은 닿은 뒤 `hit_duration` 12초씩 가고(피해 24번), 모두 끝나면 스킬이 끝난다(`_earlySkillFinishAtAttackFinished`).
  그 뒤 끝 클립 `Skill_2_End` 1초 동안 Skill 상태로 쉬되 max(능력 시간 12초 − 시전부터 지난 시간, 0.333초)를 넘지 않는다 — 다 채우면 0.333초, 일찍 끊기면 1초. 능력 시간은 스킬의 지속시간이다(스킬 표의 지속시간을 블랙보드 `duration`에 적음 — 데이터 `cast.cd`).
  침묵은 연결만 끊어 끝 클립으로 가고(연결이 나가기 전의 침묵은 시전을 안 끊음), 기절·빙결·수면은 바로 끝낸다. 전: 시전부터 12초에 끊어 연결이 11.37초(22번)였고 끝 클립 동안 쉬지 않았으며 침묵도 바로 끝냈다. 구현: 키트 `op-necras.js`, `linkcast.js linkRest`, `skill.endClip`(화면은 `endScale`의 남은 시간에 끝 클립을 끊음).
- **노시스 S1의 둘째 탄**(공식 클라에서 확인: `MultiRangedAttack.CheckAnotherSpell`·`OnWaitForTriggerDelta`, 스킬 프리팹): 첫 탄 0.2초 × 동작 배율 뒤 같은 적에게 한 발 더(그 적이 쓰러졌으면 안 나감, `_selectTargetTiming` 0). 시전은 두 탄이 모두 끝날 때까지이고, 그 사이 끊기면 둘째는 안 나간다.
  그래서 둘째 탄은 첫 탄이 건 한랭의 재능 배율을 받는다. 전: 탄 하나가 두 번 침. 둘째는 같은 공격의 주문이라(`performAttack` `spell`) 공격 끝(`ON_AFTER_ATTACK`)에 한 번 거는 것 — 전술 장비 '총기사의 위엄'의 추가 탄, 전략 멀베리의 보호막 — 은 다시 안 센다. 화면·소리도 스킬이 꺼진 뒤에 온 둘째 탄을 첫 탄의 모드로 낸다.
- 구현: `server/sim/linkcast.js`(엔진이 쏜 투사체는 `ai.js performAttack`이, 키트의 투사체·당기기는 키트가 `linkShot`으로 건넨다). 화면의 스킬 끄기 사건은 투사체가 끝날 때 나가 루프 뒤에 끝 클립이 돈다. [화면 미확인]
- 재발 방지: `test/sim/link-cast.test.js`, `test/content/op_necras.test.js` 「S2 折朽 ends …」, `test/render/skill-shot-alt-fx.test.js` 「灵知 S1 …」, `test/render/close-channel-scale.test.js`; 클립·`link`·능력 시간은 원인 제거 — 추출기가 프리팹에서 읽음.

### 밀기도 시간에 걸친다 (2026-12-11)
공식 클라에서 확인(`Enemy.KnockBack`, `BattleFormula.CalculatePushForce`, `Nodes.Knockback`·`KnockBackWithCharacterDirection`·`DragTowardSource`, `UnbalanceState`, `BattleController.OnTick`, 스킬·투사체 프리팹). 전: 표의 거리를 한 번에 옮기고 표의 시간만큼 失衡.
- **속도**: 밀기는 속도를 한 번 준다 — gamedata_const `pushForces`(힘 등급 − 무게 −2~3에 100·200·400·450·530·580) × 0.5 × 0.02칸/초(`PUSH_SPEEDS`). 그 뒤 失衡의 마찰(초당 4.905)로 줄며 미끄러지고, 속력 ≤ 0.1이고 0.1초가 지나면 끝. 겹친 밀기는 속도가 더해진다.
- **두 열의 까닭**: 한 단계는 유닛 차례(적의 마찰, 투사체의 타격) → 물리 → 전투 코루틴(능력의 타격) 차례다. 투사체가 미는 것은 그 단계에 마찰 전에 한 번 움직이고(PRTS 「弹道」 열 1.7칸, `push`의 `shot`), 능력의 타격이 미는 것은 다음 단계에 마찰부터(「特效」 열 1.562칸).
  투사체인 것: 위디 S2·S3·물대포의 공격과 스킬. 나머지(와일드메인 S2, 마운틴 S3, 모스티마 S3, 리 S3, 프라마닉스 더 프레리타 S1, 민트 S2, 에벤홀츠의 '지난날의 잔영', 인포서 S1·S2, 위디 S1)는 능력이다. 전: 인포서만 特效 열.
- **방향**: `Knockback`은 45° 밖이거나 0.25칸 이하면 등급 −2의 방사형, `KnockBackWithCharacterDirection`(인포서 S2, 프라마닉스 더 프레리타 S1)은 각도도 거리도 안 본다(전: 인포서 S2는 0.25칸 안에서 −2). 같은 점이면 움직이지 않고 失衡만.
- **안쪽 밀기**(`DragTowardSource`: 민트 S2, 에벤홀츠의 '지난날의 잔영'): 같은 속도를 주인 쪽으로 — 주인 앞에서 멈추지 않고 지나칠 수 있다(전: 0.6708칸에서 멈춤). 민트 S2의 마지막 폭발도 끈다(`mint_s_2[pull]`, `force` 없음 = 소력; 전: 피해만).
- **얼굴**: 미는 쪽을 본다. `DragTowardSource`와 프라마닉스 더 프레리타 S1(`_dontChangeFaceByDirection`)은 그대로.
- **몸과 벽**: 적의 단단한 몸은 0.2 × 0.4칸(위치에서 좌우 0.1, 위 0.1, 아래 0.3)이라 벽에서 그만큼 앞에 선다(`BODY_REACH`, 당기기도; 전: 위치가 칸 경계에). 失衡 중 고지대에 닿으면 `ON_COLLIDE_WITH_HIGHLAND`(`push`의 `onWall`, `e.wallHits`) — 맵 끝은 아니다.
- **인포서**: S1의 기절은 고지대에 부딪힐 때만(`forcer_s_1[against_wall]`; 전: 맞으면 늘). S2는 맞을 때 짧은 기절, 고지대에 닿으면 긴 기절, 밀리는 동안 적마다 따라다니는 원(`projectile_chr_forcer_s2`, 반경 1 × `projectile_range` 0.33)에 스친 지상 적에게 `[brush]` 기절 한 번(전: 멈춘 자리 0.6칸).
- **失衡을 보는 적**: 경솔한 조직원·수둔 닌자·서리를 품은 파울비스트는 失衡이 **끝날 때**(`ON_BEFORE_EXIT_UNBALANCED_STATE`), 눈의 아이는 고지대에 닿을 때(전: 한 틱에 많이 움직이면).
- 재발 방지: `test/sim/unbalance.test.js`(표의 거리·시간을 식이 그대로 내는지), `test/sim/playtest6-combat.test.js` 「#14 …」, `test/content/kits_t3.test.js` 「3_07 见行者 …」.

### 투사체의 출발·도착 점 (2026-11-18)
- **공식**: 투사체는 쏘는 쪽 모드 공격의 `_mountPointType` 점(`RangedAttack._GetMountPoint`, MUZZLE·특수점 — `shot.*.mount`)에서 나와 대상의 hit 마운트 점
  (`GetTargetLocatable`)으로 가고, 비행 시간은 두 점 `mapPositionV3`의 판 위 거리 / `_speed`(`BasicMovement.OnInit`·`ParacurveMovement.OnInit`, 공식 클라에서 확인).
  2026-11-18 전에는 시뮬레이션·렌더 모두 유닛 중심 거리라 늘 약 0.09 s 늦었다(혼 평타, 관리자 메모 「fx-Y 1행 계산」; 관리자 결정 2026-11-16 「공식과 같게」).
- **비행**(2026-11-18): 오퍼레이터 일반 공격·치료의 날아가는 shot(`ai.js performAttack`, `opShot`의 `from`이 있을 때)은 `shared/shotFlight.js shotEnds`로 두 끝을 잡는다 —
  총구는 쏘는 쪽 뿌리에서, 명중점은 대상 뿌리에서 판 위로 [du × 좌우, dv × cos 30°](모델 `Graphic`이 x축 −30°라 모델 위로 dv인 점은 판에서 dv·cos 30° 뒤(+행);
  `render/fxpoints.js modelOffset`과 같은 회전)에 그 점이 든 스켈레톤 틀의 판 위 자리 `o`를 더한 곳(2026-12-16; 전: 틀 자리를 빼고 재어 틀이 유닛 뿌리에 있는
  셈 — 아래 「자료」). 명중점은 대상 기록의 `hitAt`, 적은 그 적의 지금 공격 모드(`e.mode`)의 `hitAt.modes`(무덤지기 석상 Fly)이고, 적 대상의 명중점은 그 모델이 지금 보는 쪽에 선다(아래 「적 몸의 방향과 좌우」). 투사체
  (`server/sim/projectiles.js` `ends`)는 총구에서 나와 대상의 명중점(대상이 움직이면 따라감)까지 날고, 닿으면 예전처럼 대상 자리에서 맞힌다(확산 중심 그대로).
  렌더의 비행 시간(`fxgame.js trailShot`·`reachFx`, 절차 투사체 `fx/projectiles.js attack`)도 같은 함수(`fx/projectiles.js shotFlightOf`)라 명중 이펙트가 꼬리가 닿을 때 난다.
  자료에 총구가 없으면(추출 없는 빌드) 유닛에서 유닛으로. 적이 쏘는 탄은 아래 「적이 쏘는 탄」.
- **적이 쏘는 탄**(2026-12-14; 전: 유닛 자리에서 유닛으로): 적 일반 공격의 날아가는 탄(`ai.js enemyStrike` → `enemyShotEnds`)도 총구 → 명중점이다. 출발점은 그 적이
  휘두르는 능력 기록(`enemies.json` `attackAnim` — 첫 모드, 그 `combat`, 나중 모드마다와 그 `combat`)의 `from` { F }: 그 모드 탄의 `_mountPointType` 점
  (`local-enemy-bindings.json` `points.muzzle`·`sp<N>`, 115개 중 108개가 본을 따름)이 그 기록의 클립 타격 시각에 있는 자리 — `mount-poses.mjs enemyShotPoses`가
  적 전투 Spine(클라 모델이 빌드에 있으면 그것, `spineLocal`)으로 세워 `op-mount-poses.json`의 적 프리팹 키 `"<clip>@<초>"`에 쓰고 `build-data.mjs enemyShotFroms`가
  싣는다(두 시즌 기록 150개). 적 모델은 뼈대 하나라 F만, 좌우는 모델이 쏠 때 보는 쪽이다(`ai.js modelLr` — 휘두름 시작에 대상 쪽으로 돈 쪽; 아래 「적 몸의 방향과 좌우」, 2026-12-16 전: 쏠 때 오퍼레이터 규칙으로 대상 쪽). DuoRangedAttack의 홀수 번째 시전(둘째 대상, `last`의
  둘째 탄)은 `_duoMountPointType` 점에서 나간다(`DuoRangedAttack.CreateProjectile`, 공식 클라에서 확인) — `attack_timing.py duo_fields`가 `duo.mount`로 싣고
  (둘째 투사체 키가 첫째와 다르면 멈춤 — 지금은 '즈자이' `enemy_1517_xi` 둘째 형태·'완구 외발자전거' `enemy_10018_sgrobh` 모두 같은 키, SPECIAL_0) `duo.from`이 그 자리.
  렌더 비행 시간(`fxgame.js etrailShot` → `fx/projectiles.js enemyFlightOf`)도 같은 기록(모드는 묶음의 지금 모드, `combat`은 그 휘두르기의 `combatHit`, 한 프레임의 홀수
  번째 탄이 둘째 탄). **총구가 없는 프리팹은 발에서 쏜다**(2026-12-16, 공식 클라에서 확인): 유닛의 MUZZLE은 `Unit.get_muzzlePoint` →
  `UnitAnimator.FetchMuzzleTransform` → 애니메이터의 `get_muzzleTransform`인데, 다섯 애니메이터(SingleSpineAnimator·CharacterAnimator·MultiSpineAnimator·
  MeshAnimator·EmptyAnimator) 모두 총구 필드가 비면 `get_footTransform`을 준다 — Spine 애니메이터는 (지금 면의) 스켈레톤 Transform, EmptyAnimator는 자기
  Transform. 그래서 적의 MUZZLE은 null이 되지 않고(`Entity.muzzleMountPoint`의 null 갈래는 애니메이터가 없는 유닛뿐), 총구 없는 적의 MUZZLE 탄은 그 틀의
  원점(`Graphic` 자리, 판 위 [0, −0.2])에서 나간다. 추출(`enemy_bindings.py points_of_bundle`)이 그 점을 `muzzle` { foot: 1, at [0, 0], fo }로 읽어
  (`local-enemy-bindings.json` 235행 — MeshAnimator의 발은 안 읽음, 그런 적은 바인딩에 없음) 그 탄에 `from` { F [0, 0], o [0, −0.2] }가 실린다(2026-12-16 —
  지금 쏘는 것은 '악성 분진 원석충'·'양배추 씨앗'·'신입 제사장 수련생'의 재능 탄; 전: `from` 없이 유닛 자리에서). **시작 점이 null인 투사체는 없는 것과 같다**(2026-12-16,
  공식 클라에서 확인 — 위대로 적의 MUZZLE에선 생기지 않음): `BattleController.CreateProjectile` → `Projectile.Init`이 시작 점 null을 받으면 `BObject.Init`·`_InitInline`을
  건너뛴다 — 수명·최대 타격 수·추적 대상·행동들의 `Init`이 안 서고, `_InitInline` 끝의 `OnProjectileBorn` → `Born`이 불리지 않아 `borned`가 거짓으로 남는다.
  `ObjectManager.OnFixedUpdate`·`OnLateFixedUpdate`는 `validAndBorned`인 것만 틱하므로 그 투사체는 한 번도 틱하지 않아 날지도, 수명이 다해 멈추지도
  (`Projectile.OnTick`의 수명·출처 무효 검사 → `StopMe` → `OnProjectileStop` → `HitBehaviour.OnProjectileStop`), 닿지도 않는다 — 피해·치유·버프·맞힘 이펙트가
  없고 주 이펙트(`OnProjectileBorn`의 `_CreateMainEffect`)도 안 그린다. 밖에서 멈추게 하는 길(`Interrupt`·`TryEliminate`·`RecycleSelfImmediately`)만 남는데,
  `RangedAttack`이 쏜 것은 `_waitForProjectileInvalid`일 때 시전 끝 `ClearProjectile`이 끊고, 재능 버프가 `EmitProjectile`로 쏜 것은 그 목록에 들지 않는다.
  (2026-12-16 하루 동안 '신입 제사장 수련생'의 죽을 때 치유를 이 경우로 보아 지웠으나, 그 프리팹은 SingleSpineAnimator라 발에서 쏜다 — 아래 적 재능 탄.) '가상적: 고치'(`enemy_9035_acspider`)는 이 경우가 아니다: 일반 공격·
  Net 둘 다 `RangedAttack`의 `_useMountGroup`이 켜져 `_mountGroup`(SPECIAL_4–7, `loopType` 1 LOOP)의 점에서 쏜다 — `UpdateTargets` →
  `RebuildMountPointCacheIfNeeded`가 시전 대상마다 `MountPointGroup.GetNextMountPoint`(LOOP: 그룹의 `m_index` 자리를 주고 하나 넘김 — 시전을 넘어 이어짐,
  능력마다 제 그룹; RANDOM 0: 전투 난수)를 쌓고 `CreateProjectile`이 하나씩 꺼내며(다 쓰면 `_mountPointType` MUZZLE — 이 프리팹엔 총구가 없어 발), 그
  프리팹의 SpecialPoint4–7(Spine 뼈 Muzzle_1·_4·_6·_3)이 있다(공식 클라에서 확인). 2026-12-16부터(전: 유닛에서 유닛으로) `enemy_projectiles.py shot`이
  그 그룹을 `group`(점 이름)·`loop`로 싣고(모르는 loop·점이면 멈춤, `build-data.mjs`도 LOOP·RANDOM 밖이면 멈춤), `mount-poses.mjs`가 점마다 세워
  `build-data.mjs poseFroms`가 휘두르는 기록·스킬 탄에 `fromGroup` { loop, pts }를 싣는다(`from`은 없음; 그룹 점이 하나라도 없으면 멈춤). 시뮬은 시전 대상마다
  `ai.js mountGroupFrom`으로 다음 점을 — 엔진 일반 공격(`enemyStrike`의 `castOn`: 탄이 날지 않는 가까운 대상도 차례를 씀)과 Net(`helpers.js shoot`) 각각
  제 차례로(유닛의 `mem.mountTurns`). 프리팹 전수(두 클라 `battle/enm_pfb*.ab`·소환물 번들): `_useMountGroup`은 고치 둘과 이 모드에 없는 `enemy_10026_vtzepl`뿐.
  `MultiRangedAttack`의 다른 필드 `_enableMountPointGroup`(발 수마다 `_mountPointGroup[spellCnt]`, 넘으면 `_mountPointType`)은 '마테오의 근위병'(`enemy_1409_bdguad*`)
  CrossBomb([MUZZLE, SPECIAL_0] — 뼈 Muzzle_1·Muzzle_2)뿐이다 — 아래 「곧게 나는 적 스킬 탄」. 렌더도 같은 점(2026-12-16; 전: 렌더는 유닛에서 유닛으로 비행
  시간을 재고 총구에서 그렸다): 시뮬이 고른 점의 색인을 엔진 공격의 'atk' 11번째 필드·Net의 fx 'enemyShot' `pt`에 싣고(표시 전용 — 사건 수는 그대로라 전투
  golden 그대로), `fx/projectiles.js enemyFlightOf`가 기록의 `fromGroup.pts[색인]`을 출발점으로 비행 거리를 재며, `fxgame.js etrailShot`·`eshotFx`가 꼬리를
  탄 기록 `group[색인]`(SPECIAL_4–7 → 렌더 표 `sp4`–`sp7`, 뼈를 따름)에서 그린다. 렌더가 같은 차례를 스스로 세지 않는 것은 꾸밈 사건이 부하 때 버려지고
  도중에 들어온 화면은 앞 차례를 모르기 때문.
  재발 방지: `test/seasons-act3-enemies.test.js` 「假想敌：茧's shots leave its mount group…」·「假想敌：茧's mount group point in the view…」.
  적의 스킬 탄(2026-12-16; 전: 유닛 자리에서 유닛으로)도 같다: 스킬 기록의 투사체(`enemies.json` `skills[i].proj`)가 모델 점에서 대상에게 날아가는 것
  (TRACE·PARACURVE·HARPOON)이면 `mount-poses.mjs enemySkillShotPoses`가 그 점을 스킬 시전 기록(`skillCast[이름]`)의 클립 타격 시각에(시퀀스·병렬
  시전은 클립이 있는 첫 하위 능력, 여러 발 쏘는 시전은 첫 발의 시각 [추정·엔진: 뒤 발의 본 자리는 안 셈]) 세우고 `build-data.mjs enemySkillShotFroms`가
  `proj.from`으로 싣는다(두 시즌 37기록). 키트는 `content/enemies/helpers.js shoot`(쏘는 적 자신에게서 나갈 때 — 튕김·사슬의 다음 탄은 그 유닛에서)과
  자기 투사체로 쏘는 둘(적 '길을 잃은 거대 석상' `enemy_2003_rockman` StunAttack, 적 '폭탄새' `enemy_1040_bombd` boomb)이 `ai.js enemyEnds`로
  총구 → 명중점을 날고, fx 'enemyShot' `t`도 그 거리 / 속도라 렌더(`fxgame.js eshotFx`)가 그 시간 그대로 그린다. 클립이 없는 시전(채널·버프 시전 — 모두 HARPOON
  줄: '염의 가호' `enemy_9012_acloon` Skill, '가상적: 총' 3, '살카즈 왕정군 정예 캐스터' DeathEye, '축제 재즈 연주가' fire, '응집된 영혼의 잔해' Laser)과 투사체 기록 `projAlt`(시뮬이 안 읽음)는 `from`이 없다.
  **곧게 나는 적 스킬 탄**(FIXED_DIRECTION — 2026-12-16; 전: 같은 뼈를 손으로 잰 키트 표 `critic.js GUNSHO_MUZZLE`·`BDGUAD_MUZZLES`·`invisible.js CROSS_MUZZLE`):
  '속사 경량 석궁병'·'속사 파워 석궁병'(`enemy_1403_gunsho`·`_2`)·'마테오의 근위병'의 직격(CrossAttack·CrossBomb)과 '강화 석궁 기습자'(`enemy_1404_msnip`)의
  직격은 시전 때 대상 쪽으로 몸을 돌리고(`_faceToTarget`) 그 방향의 클립을 튼다 — `AbstractAnimatedAbility.GetAnimKey`가 아래면 `_downAnimKey`, 위면 `_upAnimKey`,
  아니면 `_animKey`(공식 클라에서 확인), 채널은 `ThreePartChannelingAnimation`의 `_down`·`_up`·`_default` 세트. 탄은 그 클립에서 발마다의 시각(`multiHitTimes`:
  첫 OnAttack, 다음은 `_triggerDelta` 뒤 또는 다음 OnAttack)에 그 발의 점(`byShot`, 없으면 `mount`)이 있는 자리에서 나간다. 추출: `attack_timing.py cast_fields`가
  능력의 아래·위 키를 키 표로 클립 이름으로 바꿔 `skillCast[이름].down`·`up`으로 싣고(두 시즌에 넷 — 위 셋과 '거대하고 못생긴 것' `enemy_1512_mcmstr` CutTree의 아래뿐),
  `enemy_projectiles.py shot`이 `_enableMountPointGroup`을 `byShot`으로(곧게 나는 스킬 탄 밖이면 `build-data.mjs`가 멈춤); `build-data.mjs`는 방향 클립의 길이·
  OnAttack 시각이 기본 클립과 다르면 멈춘다(시뮬은 기본 클립으로 잼). `mount-poses.mjs fixedShotPoses`가 방향(side·DOWN·UP)마다 발마다 점을 세워 `poseFroms`가
  `proj.fromWays` { side, DOWN, UP: [발마다의 `from`] }를 싣고, 키트는 `helpers.js fixedShotFrom`으로 `lineShot`의 출발점을 읽는다 — 클립은 몸의 방향
  `e.bodyWay`, 좌우는 모델의 좌우(`modelLr`: `faceLr`, 아니면 `e.bodyLr`)로(2026-12-16부터; 전: 겨눈 자리에 가장 가까운 축과 겨눈 쪽, 바로 위·아래면 오른쪽).
  몸은 시전 시작에 대상 쪽으로 돈다: 세 키트의 시전이 `{ faceTo: 대상 }`을 돌려주고(전: 속사 석궁병·근위병은 돌려주지 않아 화면이 몸을 안 돌리고 걷던 방향의
  클립을 틂) `content/enemies.js enemyCastTurn`이 기록의 `face`(1 대상 쪽, 3 앞)대로 돌린다 — 대상이 0.2칸 안이면 안 돌고, 바로 위·아래면 좌우는 그대로
  (아래 「적 몸의 방향과 좌우」).
  재발 방지: `test/seasons-act3-enemies.test.js` 「速射轻弩手」(시전이 대상을 `face`로 알림)·「马特奥的近卫: 直击」, `test/content/enemies_bosses.test.js` 「重弩突袭者:
  直击 down / up」(자료의 `fromWays`가 없으면 유닛 자리에서 나가 실패, 바로 위·아래는 서 있던 좌우).
  **적 몸의 방향과 좌우**(2026-12-16; 전: 시뮬은 적의 몸을 들지 않음): 적 모델은 앞·뒤 모델이 없고 몸의 네 방향(`Entity.direction` — 채널 세트와 능력의 아래·위
  클립을 고름)과 Spine 좌우만 있다. 둘 다 능력 시전 시작(`_faceToTarget` → `Entity.FaceToTarget`, 0.2칸 안이면 없음; `_faceToFront`는 몸만 아래)과 걸음에서 돈다.
  몸 방향은 `Enemy.SetBodyDirectionWithPolicy` DEFAULT_FOUR_WAYS(`shared/faceTurn.js faceWay`), 좌우는 `UnitAnimator.CalculateDirection`(`enemyLr`:
  `ParseDirection(v, 0)`이 좌·우면 그쪽, 위·아래면 x가 0.05칸 넘을 때만 그 부호, 아니면 그대로). 시뮬은 렌더(`render/units.js enemyTurnToward`·걸음)와 같은
  규칙·사건으로 `Unit.bodyWay`·`bodyLr`를 든다: 휘두름·타격(`ai.js turnByEvent` → `enemyTurnByEvent`, 렌더 `face-turn.js faceEvent`와 같은 갈래), 시전의
  fx 'enemySkill'(`enemyCastTurn`), 걸음(`walk.js walkFace` — 속도² 1e-4 넘으면 몸 방향, x 속도 0.08칸/초 넘으면 좌우 [추정·엔진: 클라는 다음 체크포인트가
  0.25칸 넘게 남은 동안 커서의 다음 방향을 봄(`Enemy._MoveByCursor`) — 렌더가 스냅숏 속도만 알아 시뮬도 걸음 속도로 맞춤]), 밀기(`Enemy.KnockBack` → 미는 쪽을
  봄 — 렌더의 'haul' `lr`·`slideTo`). 첫 좌우는 렌더처럼 왼쪽. 걸음으로 돌지 않는 적(`faceLr`, '원자')은 `faceLr`이 좌우다.
  투사체의 두 끝도 이 좌우를 탄다(2026-12-16; 전: `shared/shotFlight.js shotEnds`가 적에게 오퍼레이터 규칙 — 쏘는 적은 쏠 때 허용 0.2칸으로 대상 쪽,
  기록 `face` 0·2·3이면 오른쪽, 적 대상의 명중점은 늘 오른쪽): `shotEnds`가 적 모델의 좌우 `lr`을 받아 출발점(총구·기록의 점)과 명중점을 그쪽에 세운다 — 시뮬은
  `ai.js shotEnd`(유닛 하나를 투사체 끝으로: 적이면 `modelLr`; 엔진 탄 `enemyEnds`·오퍼레이터 탄 `shotEndsOf`·키트 `tier1.js shotPath`·로고스 S1 후속 탄의
  쓰러진 적), 렌더는 `fx/projectiles.js endsOf`(적 뷰의 `visFacing`; `enemyFlightOf`·'droneBomb'). 휘두름이 대상 쪽으로 돌린 뒤라 대부분 같고, 바로 위·아래
  대상(허용 0.05칸 안이면 그대로), 돌지 않는 공격·재능 탄(죽을 때 '가상적: 경파'·'가상적: 침식'의 탄은 쓰러질 때 보던 쪽), 명중점이 가운데에서 벗어난 다섯
  ('무덤지기 석상' Fly·자로, '늑대 군주' `enemy_1535_wlfmster`·'부유의 표류체' `enemy_2025_syufo`·'갑주를 베는 검'·'갑주를 부수는 해머' `enemy_9014_acstma`·`9015_acstmb`)에서 달라진다.
  오퍼레이터 대상은 적의 탄에서도 지금 좌우(`face`)의 명중점이다(전: 시뮬은 배치 방향, 렌더는 지금 좌우). '갑주를 베는 검'·'갑주를 부수는 해머'의 복사본은 [copy_health]
  끝의 SetBodyDirection RIGHT(`_onlyChangeFace`·`_force`)로 오른쪽을 보고 나온다 — 시뮬 `bosses.js kitBlade`가 `bodyLr` 1(렌더 `units.js` BLADE_BACK `face` 1과 같은 사실).
  '가상적: 관'·'가상적: 현'(`bosses.js pipeCore`)의 일반 공격도 키트가 'swing'(6번째 칸 대상)을 보내 시작에 대상 쪽으로 돈다(아래 「假想敌：管·弦 일반 공격」;
  2026-12-16 전: 돌기 사건이 없어 시뮬·렌더 모두 서 있던 쪽 — 첫 좌우 왼쪽 — 의 총구에서 쐈다). 재발 방지: `test/sim/enemy-shot-ends.test.js` 「a kit that fires its
  normal attack's projectile itself…」(관이 벽 쪽 오른쪽에서 쏨).
  재발 방지: `test/sim/op-shot.test.js` 「an enemy target is hit on the side its model faces now」, `test/sim/enemy-shot-ends.test.js` 「a kit that fires its normal attack's
  projectile itself…」·「a talent's shot leaves the muzzle…」(옛 `shotEnds`로 되돌려 실패를 봄).
  키트가 적의 일반 공격 탄을 스스로 쏘는 셋(2026-12-16; 전: 유닛 자리에서 유닛으로) — '가상적: 관'(`enemy_9021_acduml`)·'가상적: 현'(`enemy_9022_acdumm`)의
  `bosses.js pipeCore`, 패스파인더 셋(`enemy_1213_mtrsnp`·`1216_cansld`·`1219_mtrbty`)의 HeadShot(`critic.js pathfinder`), '투석기'(`enemy_1388_wingnt`, `_2`)의
  첫 투척(`critic.js kitSnowballer`) — 은 탄 기록(`proj`·`projModes`)에 점이 없어 `shoot`에 그때 휘두르는 공격 기록의 `from`(`ai.js enemyAttackFrom`
  — 엔진 탄의 `enemyShotEnds`와 같은 기록: 지금 모드의 `attackAnim`, 막혀 싸울 때 그 `combat`)을 `opts.from`으로 넘긴다. '폭탄새'의 폭탄은 렌더도 같은 스킬 기록
  (`fx/projectiles.js attack`의 'droneBomb' → `enemyKitShotOf`: 기록의 하나뿐인 스킬 탄, 그 `from`·`speed`)으로 총구 → 명중점 거리 / 속도로 그린다(전: 유닛 거리 / 5).
  '가상적: 고치'의 거미줄 탄은 Net 스킬 기록(`skills` Net `proj`)을 그대로 쏜다(전: 같은 값을 되풀이한 키트 손 상수).
  적 재능 탄(2026-12-16; 전: 유닛 자리에서 유닛으로)도 총구 → 명중점이다: '가상적: 침식'(`enemy_9006_actoxi`)의 독 구름은 재능 버프 템플릿
  `enemy_actoxi_deadrattle`의 ON_OWNER_KILLED_BY_MAIN_TARGET(`Buff.Event` 29) `IfElse` 두 갈래 모두 `EmitProjectile`(`_mountPoint` MUZZLE,
  `_sourceType` BUFF_OWNER — 처치자 직업이 NONE·TRAP이면 대상이 자신, 아니면 처치자)로 쏜다(공식 클라에서 확인). `enemy_projectiles.py talent_emits`가
  재능 능력 버프의 템플릿에서 그 노드의 점을 읽어(노드가 비면 블랙보드 `projectile`, 주인 점이 아닌 출발·두 점이면 멈춤) `talentProj[이름].mount`로 싣고,
  `mount-poses.mjs enemyTalentShotPoses`가 그 점을 첫 공격 클립의 첫 프레임에 세워 `build-data.mjs enemyTalentShotFroms`가 `from`을 싣는다
  [추정·엔진: 재능은 클립 없이 사건에 쏘므로 클라는 마지막으로 그린 프레임의 본 자리를 읽음 — 침식의 총구는 Idle·Move·Attack에서 움직이지 않고 Die에서만 움직임].
  `dot.js`는 그 `from`을 `shoot`에, '가상적: 경파'(`enemy_9031_acrefd`)의 죽을 때 탄(`reflection.js kitMirrorWave`, 프리팹 능력 `_mountPointType` MUZZLE)은
  쓰러진 자신에게서 쏘아 기록의 `from`을 탄다(전: 그 자리 점에서). 둘 다 자료를 되풀이한 손 대체 기록은 지움(자료 없는 빌드는 날지 않고 곧바로).
  이동 없는 재능 탄(`move` NONE — 죽을 때 폭발)도 같은 점에서 만들어진다(2026-12-16; 전: 쓰러진 유닛 자리): 공식은 `EmitProjectile`이 MUZZLE이면 버프 주인의
  `Entity.GetMountPoint`를 시작 점으로 쓰고, 탄은 그 자리에 멈춘 채 수명 끝에 충돌체 안을 친다(`HitBehaviour.OnProjectileStop`, 공식 클라에서 확인). 그래서
  `enemyTalentShotPoses`가 그것도 세워 `from`이 실리고(두 시즌 5기록: '고에너지 원석충' `enemy_1021_bslime`, '빙폭 원석충' `enemy_1067_snslime`·`_2`,
  '빙원 가드' `enemy_1191_krgrg`·`_2` — 그 총구는 본을 따르지 않는 프리팹 점), `archetypes.js deathBoom`(`proj`)과 `critic.js kitIceGuard`가 원의 중심을
  `talentShotSpot`(유닛 자리 + `boardOffset(from)`; 판 위로 0.05행, '빙원 가드'는 0.17행)에 두고 기다림을 기록의 `life`(`boomLife`)로 읽는다(전: 손 상수
  `BSLIME_BOOM.life`·`SNSLIME_BOOM.life`·`LRBOOM_LIFE`·`KRGRG_BLAST_DELAY` — 지움). 대상 없이 쏘므로 모델의 좌우는 쓰러질 때 보던 쪽(`helpers.js modelLr`,
  위 「적 몸의 방향과 좌우」; 2026-12-16 전: 늘 오른쪽). '제트 캐니스터'·'붐 캐니스터'(`enemy_1385_winbom`·`_2`)의 폭발 원도 그렇다(`critic.js kitJetCanister`
  → `talentShotSpot(e, 'Boom')`, 총구는 보는 쪽으로 0.53칸; 2026-12-16 전: 쓰러진 자리). 재발 방지: `test/sim/enemy-shot-ends.test.js` 「a death blast that stays…」
  (좌우 둘, 걸어간 쪽).
  총구가 없는 '신입 제사장 수련생'(`enemy_10156_mncrer`)의 죽을 때 치유 탄(재능 버프 `enemy_mncrer_heal` ON_OWNER_KILLED → `EmitProjectile` MUZZLE
  `projectile_enemy_mncrer_heal`, 이동 없음·수명 0.7초·멈출 때 반경 `projectile_range` 안을 `AdvancedApplyHeal`)은 위대로 발에서 태어나 수명 끝에 반경 안의
  적을 출처 공격력 × `heal_scale`로 치유한다(`special.js`, `talentShotSpot`·`boomLife`; [추정·엔진: 쓰러진 출처의 공격력은 그때 값]) — 쓰러지는 순간(ON_OWNER_KILLED)은
  이펙트에도 알린다(fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트). 2026-12-16 전: 쓰러진 자리에서 곧바로 치유, 그날 한때: 치유 없음(null 시작 점으로 봄).
  총구가 없는 '악성 분진 원석충'(`enemy_1424_lrboom`, SingleSpineAnimator)·'갑주를 꿰뚫는 탄환'(`enemy_9016_acstmr`, EmptyAnimator — `bosses.js shellZone`이
  기록의 `life`를 읽음, 전: 손 상수 `SHELL_ZONE_LIFE`)의 탄도 발에서 태어난다(공식 클라 프리팹에서 확인).
  재발 방지: `test/content/enemies_bosses.test.js` 「…its death heals the enemies around it…」.
  재능은 프리팹 뿌리의 `Talents/`만이 아니라 모드 몸 아래(`Modes/<모드>/Body/Talents/<이름>`)에도 있다 — '양배추 씨앗'(`enemy_10065_ftzlc`)의 `boom`(모드 OnFire,
  템플릿 `projectile_on_killed`, 블랙보드 `projectile` = `projectile_enemy_ftzlc`, 수명 0.4초)이 그렇다(공식 클라 프리팹에서 확인). 2026-12-16부터
  `enemy_projectiles.py`가 둘 다 읽어 그 탄이 `talentProj.boom`으로 실리고 키트는 `deathBoom({ proj: 'boom' })`로 기록의 `life`를 읽는다(전: 추출 행이 비어 손 상수
  `FTZLC_BOOM.life`). 그 프리팹은 `Graphic._muzzleTransform`이 비었지만 SingleSpineAnimator라 탄은 발에서 태어나고(템플릿 `projectile_on_killed`의 `EmitProjectile`
  MUZZLE·BUFF_OWNER, 공식 클라에서 확인 2026-12-16) 원은 발(판 위 [0, −0.2])에 선다.
  같은 고침으로 '제트 캐니스터'·'붐 캐니스터'(`enemy_1385_winbom`·`_2`, 모드 몸의 `Boom`)의 죽을 때 탄도 실려 `critic.js kitJetCanister`가 기다림을 `boomLife`로
  읽지만(전: 손 상수 `WINBOM_BLAST_DELAY`), 원의 중심은 아직 그 자리: 그 총구는 모델이 보는 쪽으로 0.53칸 옆이라 시뮬이 적의 좌우를 들어야 한다.
  '스카이베일 토스트기'(`enemy_10147_nsbomb`, `Passive`)의 재능 탄도 실리고, 2026-12-17부터 `bounty.js kitNsbomb`이 폭탄이 떨어지는 때를 그 수명으로 읽는다(전: 손 상수 `NSBOMB_FALL`, 값 같음 — 아래 「투사체가 닿고 멈추는 때」 시간으로 닿는 적 탄).
  재발 방지: `test/sim/enemy-death-shot-events.test.js`(양배추 씨앗의 0.4초)·`test/seasons-act3-enemies.test.js`(제트 캐니스터의 1초) — 모드 몸의 재능을 안 읽으면 둘 다 실패.
- **키트가 직접 쏘는 투사체**(2026-12-14): 오퍼레이터 자신에게서 유닛으로 쏘는 키트의 투사체는 그 스킬 투사체 기록(`shot.skills[i]`)으로 `shared/tier1.js shotPath`를
  거쳐 총구 → 명중점을 그 기록의 `_speed`로 난다 — 메테오라이트 S2(`projectile_meteo_s2`), W S1(`projectile_chr_cqbw_s1`), 그레이 더 라이트닝베어러 S2(`projectile_chr_greyy2_s2`),
  스노우헌터 S2(`projectile_chr_snhunt_02`, 전: 손 값 16칸/초 → 10), 아르케토 S2의 첫 화살(`projectile_chr_archet_s2`, 전: 16 → 10). 렌더는 사건의 `flight`(`fx/kitofficial.js` 날아가는 그림)나 같은 기록의 `recFlightOf`
  (`fxgame.js skillShotOut`)로 같은 시간.
  아르케토 S2의 튕김(2026-12-16, 공식 클라에서 확인 — 투사체 `projectile_chr_archet_s2`(`BounceProjectile`·`BouncedAdvancedMovement`·`BounceHitBehaviour`)와
  `BounceHitBehaviour.Init`·`DoSelectTargetToHit`·`DealHitTarget`·`_DoEndBounce`·`_StopProjectile`, `BouncedAdvancedMovement.ChangeTraceTarget`·`OnInit`,
  `SelectorHitBehaviour.DealHitTarget`, `NearestRangeSelector`의 정렬): 닿으면 그 적을 곧바로 한 번 치고 남은 횟수(`times` − 1, 튕길 때마다 하나 적게)를
  `_perDamageInterval` 0.15초 간격으로 예약한다(`_bounceTimesAsDamageTimes` — 스킬 블랙보드에 그 키 없음). 같은 차례에 그 적의 자리(`mapPosition`)에서 반경 1.5
  (선택기 `PhysicsRange` 원, `_ignoreRangeScale` — 적의 충돌체가 원과 겹치면 안, 2026-12-16부터; 전: 적 자리가 원 안) 안의 안 맞은 적 중 자리끼리 가장 가까운 적으로 방향을 바꾸고(`ChangeTraceTarget` — 예약된 타격을 기다리지 않음), 지금 자리(닿은
  명중점)에서 다음 적의 명중점으로 `_speedAfterFirstReach` 6칸/초로 난다. 튕김이 끝나도 투사체는 `times − 1` × 0.15초 남아 예약된 타격이 모두 들어간다.
  시뮬: 추출 `enemy_projectiles.py movement`가 `_speedAfterFirstReach`를 투사체 기록의 `bounce`로 싣고(`data/chess.json` `shot.skills[1].bounce`) 키트(`op-archet.js`)가
  그것을 읽으며(없으면 멈춤), 'volley' 튕김 사건이 그 `speed`를 실어 렌더(`fxgame.js skillShotFx`)가 같은 속도로 그린다. 같은 기록을 읽는 튕김(2026-12-16; 전: 같은 값을 키트마다
  손으로 듦): 나란투야·브리지드 S1(`kits/shared/bouncing.js`, `shot.skills[0].bounce` 6)·만트라 S2(`op-mantra.js`, `shot.skills[1].bounce` 3.2), 적 '총을 부수는 리드'
  (`enemy_9019_actrpb`) 元素护盾 탄(`skills[].proj.bounce` 6 — 적 스킬 기록에는 `helpers.js abOf`가 실음)·'가상적: 기계'(`enemy_9029_acfnc_2`) 일반 공격의 튕김(`proj.bounce` 4,
  `bosses.js kitMachine`), 만트라 S3 넘친 마비의 `projectile_chr_mantra_s3_2`(첫 구간 `_speed` 30, 튕김 4 — 2026-12-16부터, 전: 키트 손 값) — 모두 기록에 없으면 멈춘다
  (재발 방지: 원인 제거 — 추출 `movement`의 `bounce`를 읽음). 만트라 S3 탄은 능력이 아니라 버프가 쏜다(공식 클라에서 확인): 스킬 프리팹 `skchr_mantra_3`의 오라 능력
  `Aura/AuraE`가 적에게 거는 `mantra_s_3[enemy]`의 템플릿이 `AddBuff` 노드의 `_buff`로 보유자에게 `mantra_s_3[enemy_trigger]`를 주고, 그 템플릿의 `EmitProjectile` 노드
  (`_sourceType` BUFF_SOURCE·`_targetType` BUFF_OWNER·`_useTargetAsStartPoint`, `_mountPoint` FOOT)가 쏜다. 추출 `op_projectiles.py buff_emits`가 건네지는 버프의 템플릿까지
  따라가고 `EmitProjectile` 노드도 읽어(`emit_rec`: 출발이 대상이면 `start` = `_targetType`) 그 스킬 행의 `emits`로 싣고, `build-data.mjs opShot`이 `shot.emits`로,
  키트가 정규화 전 기록(`def.raw.shot.emits` — `simdata.js normOpShot`의 `emits`는 `bounce`를 안 넘김)에서 `speed`·`bounce`를 읽는다.
  전: 시뮬은 맞은 적 발밑에서 다음 적 발밑으로
  손 값 16칸/초, 렌더는 손 값 6칸/초, 다섯 타격이 한꺼번에, 다음 적은 몸 가장자리까지의 거리로 골랐다.
  아르케토 S1 箭矢·散逸의 흩뿌림(2026-12-16, 공식 클라에서 확인 — 스킬 프리팹 `skchr_archet_1`(`ReplacementSkill` + `RangedAttack` `_projectileKey`
  `projectile_chr_archet_s1`; `_extraProjectileKeys`의 `_s1_2`는 미리 불러오기뿐)과 투사체의 `ScatteredProjectileHitBehaviour.Init`·`DoSelectTargetToHit`·
  `EmitScatteredProjectile`, `SelectorHitBehaviour.OnProjectileReached`·`_FindTargets_DISPOSE`, `NearestRangeSelector.SetData`): 화살이 닿으면(`_onlyCheckHitWhenReachTarget`)
  그 투사체의 지금 자리(대상의 명중점)에서 선택기(`PhysicsRange` 원 r 1.5, `_ignoreRangeScale`; `NearestRangeSelector` — `_limitTargetNum`이라 최대 수는
  블랙보드 `max_target` 4)가 가까운 적(자리끼리 거리) 4까지를 고르고, 그중 추적 대상이 아닌 적에게 `max_target` − 1까지 `projectile_chr_archet_s1_2`를
  쏜다(피해 배율 `atk_scale_2`로 바꾼 피해 노드). 주 대상의 피해는 화살 자신(`_alwaysHitTraceTargetInTheEnd`)이 준다. 시뮬(`op-archet.js`): 원은 충돌체 겹침
  (`foesInColliderRadius`), 중심은 S1 투사체 기록(`shot.skills[0]`)의 명중점, 가까운 넷에서 주 대상을 뺀 셋까지. 전: 주 대상 발밑에서 읽지 않은 반경 1.5
  안을 몸 가장자리까지의 거리로, 주 대상을 먼저 빼고 셋. 흩뿌린 화살은 그 자리(주 대상의 명중점)에서 고른 적의 명중점으로 `projectile_chr_archet_s1_2`의
  `_speed` 6칸/초로 날아(`EmitScatteredProjectile` → `BattleController.CreateProjectileFromProjectile`, `_alwaysHitTraceTargetInTheEnd`) 닿을 때 `atk_scale_2` 피해를 준다
  (2026-12-16; 전: 닿는 차례에 곧바로 침). 추출 `op_projectiles.py client_projectiles`가 투사체 뿌리의 `ScatteredProjectileHitBehaviour`(필드 `_selector`·`_intervalBbKey`·
  `_onlyCheckHitWhenReachTarget`·`_projectileKey`로 알아봄 — 같은 필드를 가진 적 탄 `projectile_enemy_ltsmag`도 같은 클래스)를 그 기록의 `scatter`(키)로 싣고 그 탄의 기록도 읽으며,
  `build-data.mjs opShot`이 `scatter` { key, move, speed }로 펴서 `shot.skills[0].scatter`, 키트가 정규화 전 기록(`def.raw`)에서 읽는다(없으면 멈춤). 'volley' 사건은
  `from`(닿은 주 대상)·`speed`를 싣는다.
  재발 방지: `test/content/kits_alt_t3.test.js` 「3_21 空弦 S1 scatter」(가까운 셋·충돌체 겹침 — 옛 원 검사로 되돌려 실패를 봄)·「3_21 空弦 S1 箭矢·散逸」(닿는 차례에는
  흩뿌린 화살의 피해가 없음 — 옛 곧바로 치는 키트로 되돌려 실패를 봄).
  재발 방지: `test/content/kits_alt_t3.test.js` 「3_21 空弦 S2」(타격 간격·튕김 비행 시간·사건의 속도). 토스카 S2(`projectile_chr_tocka_s2`, 2026-12-15; 전: 손 값 10칸/초로 유닛에서 유닛으로)는 능력 필드
  `_projectileKey`가 아니라 스킬 프리팹 `skchr_tocka_2` 뿌리 능력(`Skill_2`, `_waitForAttackEvent` 1)의 `_actions` 속 `EmitProjectile` 노드(`_mountPoint` MUZZLE,
  `_sourceType` SOURCE)가 쏜다(공식 클라에서 확인) — `op_projectiles.py emitted`가 그 노드도 그 능력의 샷으로 읽어 `shot.skills[1]`(Skill_2 0.8초의 총구)이 되고,
  키트는 그 기록으로 총구 → 아군의 명중점을 난다. 모든 시즌 기물·선발의 스킬 프리팹(두 클라) 중 이런 노드로 쏘는 것은 그것 하나다.
  로고스 재능 1(`projectile_chr_logos_t`, 2026-12-15; 전: 손 값 8칸/초로 유닛에서 유닛으로)은 버프 템플릿 `logos_t_1`의 `EmitProjectileUseAbilitySelector`가 쏜다
  — 투사체 키는 charpack 재능 버프의 블랙보드 `projectile`, 출발 점은 노드의 `_mountPointGroup`(RANDOM: 발마다 전투 난수로 SPECIAL_0~5 중 하나,
  `MountPointGroup.GetNextMountPoint`, 공식 클라에서 확인). `op_projectiles.py buff_emits`가 charpack·스킬 프리팹 버프의 그런 노드를 읽어 build-data가
  `shot.emits`(버프 키마다 { key, 속도·이동, `points` [{ mount, mp(MountPointType), from, skillFrom }], loop, start })를 싣고, `mount-poses.mjs`가 각 점을
  공격 모드마다의 공격 클립 타격 시각에 세운다(그의 여섯 점은 한 모드의 클립 안에서 움직이지 않고 S3 모드에서만 높다 — `skillFrom[2]`). 키트는 대상을 뽑은 뒤
  점을 뽑아 그 점(지금 모드의 자세, 공격이 친 적 쪽을 본 면)에서 대상의 명중점까지 날리고, 사건 'kitHit' 'logos:t1shot'의 `mount`·`flight`로 렌더도 같은 점·시간.
  S1의 후속 탄(`projectile_chr_logos_s1_2`, `logos_s_1[kill]`: `_hookStartPoint` → 처형된 적, HIT)은 그 적의 명중점에서 대상의 명중점으로 기록의 속도로
  (그 적의 모델이 쓰러질 때 보던 쪽 — 위 「적 몸의 방향과 좌우」; 2026-12-16 전: 대상 쪽으로 돈 것으로 짐작해 잡음); 사건 'kitHit' 'logos:s1shot'의 `flight`로
  렌더도 같은 시간(2026-12-15; 전: 렌더 손 속도 3·두 유닛 뿌리 거리).
  버프가 쏘는 탄 셋도 같은 기록(`shot.emits`, 키트는 `shared/tier1.js emitRec`·`emitFrom`, 2026-12-15; 전: 손 값으로 유닛 뿌리에서 뿌리로) — 추출은 능력이 든 버프
  (`_buffs`·`_passiveBuffs`)와 대상에게 주는 버프(`_activeBuffs`·`_additiveActiveBuffs`)를 모두 읽는다(`op_projectiles.py BUFF_LISTS`; 전체 실행에서 이 셋만 새로 나옴).
  모피어스(`char_4152_morphs`) 재능 2 돌진 `projectile_chr_morphs_ghost_dead`(`morphs_t_2`: `_hookStartPoint` → 버프 주인 = 쓰러지거나 겹침을 잃은 칼튼,
  `_mountPoint` FOOT — `Unit.footPoint`, 그 Spine 트랜스폼이라 모델 뿌리, 공식 클라에서 확인)는 칼튼 뿌리에서 적의 명중점으로 TRACE 3칸/초, 사건 'kitHit'
  'morphs:rush'의 `mount` 0·`flight`(렌더 `fxgame.js shotFrom`이 FOOT를 GROUND처럼 뿌리로). 타락사쿰(`char_4222_taraxa`) S2 둘째 치료 `projectile_chr_taraxa_s2_1`
  (`taraxa_s2[second_heal]`, MUZZLE)은 그녀의 총구(S2 모드 공격 클립 타격 시각의 자세 `skillFrom[1]`)에서 그 유닛의 명중점으로 10칸/초, 퍼짐
  `projectile_chr_taraxa_s2_2`(그녀 공격의 `_activeBuffs` `taraxa_s2[splash]`: `_hookStartPoint` → 주 치료가 닿은 유닛, HIT)는 그 유닛의 명중점에서 각 유닛의
  명중점으로 PARACURVE 5칸/초(`_raiseHeight` 1) — 사건 'taraxaSecond'·'taraxaSplash'(탄마다 하나)의 `flight`로 렌더도 같은 시간.
  스테인리스(`char_4072_ironmn`)의 게 장치 '글룸핀서호 - 프로토타입'(`token_10027_ironmn_pile3`, 2026-12-15; 전: 손 값 10칸/초로 스킬 시작 때 유닛에서 유닛으로)는
  소환물 스킬 `sktok_ironmn_pile3` 능력 자체의 `_projectileKey`(`_mountPointType` MUZZLE, `_animKey` Attack, `_waitForAttackEvent` 1, `_faceToDefault` 1)로
  쏜다(공식 클라에서 확인) — `op_projectiles.py token_skills`가 자료의 소환물 스킬도 읽어 그 행에 `mp`·`face`(1이 아닐 때)·`wait`/`pre`(기다리지 않을 때)를
  싣고, `build-data.mjs tokenSkillShots`가 소환물 기록 `skillShots`(스킬 id마다 { key, 속도·이동, mp, face, clip, at, from })를 만든다 — 클립·시각은 그
  소환물 기본 모델(`tokenSpine`)의 Attack OnAttack 프레임 0.067초, 점은 `mount-poses.mjs tokenShotPoses`가 그 모델에서 세운 총구. 키트는 스킬 시작에
  대상을 잡고(2.5 % 流失도 그때) 그 시각에 `shotPath`로 총구 → 적의 명중점을 기록의 속도로 쏘며(그때 장치가 없거나 대상이 쓰러졌으면 안 쏨), 총구는
  `face` 2라 대상 쪽으로 돌지 않은 배치 방향의 모델 점이다(`shotFlight.js shotEnds`). 사건 'kitHit' 'ironmn:crab'의 `mount`·`flight`로 렌더
  (`fxgame.js planShots` — 다른 유닛에서 나가는 비행도 사건에 `flight`가 있으면 그 시간)도 같은 점·시간.
  위디(`char_400_weedy`)의 S3 액체 질소 탄과 그녀의 '공학용 저수포'(`token_10009_weedy_cannon`, 스킬 `sktok_weedy_token`)의 같은 탄(`projectile_weedy_s3`,
  2026-12-15; 전: 손 값 8칸/초로 키트의 제 고리가 유닛에서 유닛으로, 저수포는 스킬 시작 때 바로)도 같은 길이다 — 그녀 S3는 `shot.skills[2]`(Skill_3 0.333초의
  총구), 저수포는 소환물 기록 `skillShots.sktok_weedy_token`(능력 `_animKey` Skill, `_waitForAttackEvent` 1, `_faceToTarget` 1 — Skill 클립 OnAttack 0.333초의
  총구, 대상 쪽으로 돎)으로 `shotPath`를 거쳐 엔진 투사체(`addProjectile`+`ends`)로 난다(그래서 피해가 원거리 途径). 저수포는 시전 시작에 4-1의 가장 가까운
  적을 잡고(`_selectTargetTiming` 0) 그 시각에 쏜다(그때 저수포가 없거나 대상이 쓰러졌으면 안 쏨). 위디 S3가 저수포를 부르는 것은 그녀 S3 시작의 버프
  `weedy_s_3[call_token_skill]`(ON_BUFF_START `TriggerTokenSkillWithinManhattanDistance`: 블랙보드 `dist` 맨해튼 거리 안의 그녀 소환물마다
  `Character.RemoteTrigSkill`)이라 저수포가 제 스킬을 시전한다(공식 클라에서 확인; 전: 그녀의 타격 때 저수포 자리에서 바로 쏨).
  위셔델(`char_1035_wisdel`)의 '혼령의 그림자'(`token_10035_wisdel_wward`, 스킬 `sktok_wisdel_wward`, 2026-12-15; 전: 시전 때 바로 피해, 렌더만 15칸/초
  선을 그녀 자리에서 셈)도 같은 길이다 — 능력이 `projectile_chr_wisdel_token`(`_mountPointType` MUZZLE, `_animKey` Attack, `_waitForAttackEvent` 1, HARPOON
  `_speed` 15)을 Attack 클립 OnAttack 0.033초에 총구에서 쏘고, 마법 피해·정지·그녀의 잔영은 닿을 때(대상이 도중에 쓰러지면 사라짐) — 사건 'burst'의
  `mount`·`flight`로 렌더 선도 그 총구·시간이고 명중 이펙트는 그 시간 뒤(`planShots`의 `after: 'fly'`가 이제 출발 유닛 기준·사건 `flight`). 그림자 SP
  0~2는 그대로 시전 때. '타자기'(`token_10026_bgsnow_subbow`)의 S2 복사 `sktok_bgsnow_2`는 제 공격이 있는 CastSkill이라 그 공격(공격 덮어쓰기)의 탄이
  `projectile_chr_bgsnow_subbow_s2`(MUZZLE, Attack OnAttack 0.067초, 10칸/초) — `ai.js modeShot`이 오퍼레이터 기록이 없는 소환물은 공격 덮어쓰기
  동안 `skillShots[그 스킬]`을 읽는다(전: 일반 공격처럼 화살 손 속도로 유닛에서 유닛으로). 유동체
  (`token_10030_mlyss_wtrman`) S3의 `sktok_mlyss_wtrman_3`은 SpawnTokenS3와 EmitProjectileS3가 따로인 두 능력이라(분열체는 탄을 기다리지 않고 바로 섬,
  공식 클라에서 확인) 탄 `projectile_chr_mlyss_wtrman`(HIT, PARACURVE 4칸/초)은 그림뿐 — 키트가 S3 분열 사건 'split'에 기록으로 잰 `flight`(유동체
  명중점 → 그 칸)를 싣고 렌더가 그 시간으로 난다(전: 두 뿌리 거리 / 4). 재능 2의 분열(원거리 복사 N번째 공격마다)도 같은 탄을 소환물 프리팹의 능력
  `Others/Direction/Talents/2`(SpawnTokenCommon 옆, `_mountPointType` HIT)이 쏘므로(공식 클라에서 확인) 같은 `flight`를 기록 `shot.talents[2]`로 싣는다(2026-12-15).
- **소환물의 일반 공격 탄**(2026-12-15; 전: 소환물은 탄 기록이 없어 종류별 손 속도(`PROJECTILE_SPEEDS`)로 유닛에서 유닛으로): 소환물 프리팹
  (`pkgrps/btl_pfb_tokens_*`)의 모드 공격 능력을 오퍼레이터 것처럼 읽는다 — `op_projectiles.py token_entries`가 `tokens` 행(`modes`·`attack`·`combat`, 모드 밖
  재능 능력의 탄 `talents`)을 쓰고 `build-data.mjs tokenShot`이 소환물 기록 `shot` { base(Default 모드), modes(행의 다른 모드 중 탄이 다른 것 — 공격 기록은
  `attackAnim.modes`의 것, 거기 없으면 Default 것: 2026-12-16부터 공격 기록이 Default와 같아 빠지는 '타자기'의 S3도), talents }을 만든다 — 날아가는 탄은 그 모드 공격 기록의 클립·타격 시각(`clip`·`at`, `mount-poses.mjs shotClipAt`)과 그때의 총구(`from`, `tokenShotPoses`),
  HIT 탄은 명중점. `ai.js modeShot`이 소환물은 공격 덮어쓰기 스킬의 `skillShots`, 아니면 지금 모드(`allyMode`)의 것, 아니면 `base`를 읽고, 렌더
  (`fx/speeds.js opShot`)는 공격 사건이 이름 지은 모드의 것(2026-12-16; 전: 모드를 몰라 아래로 놓인 '타자기'의 탄이 `base` 총구로 재어 약 0.06초 어긋남 —
  'atk' 10번째 필드 `mode`, `ai.js tokenShotMode`: 소환물이 `shot.modes`의 기록을 쏠 때만, 표시 전용이라 전투 golden 그대로; `fxgame.js`가 그 사건에서 view의
  `_fxShotMode`로 두고 `fx/projectiles.js viewShot`이 읽음), 아니면 스킬이 켜진 동안 UnitInfo `skillId`(그 스킬의 탄 기록이 있는 소환물만)의 `skillShots`,
  아니면 `base`를 읽는다. 모드를 상태(새 fx 사건 + UnitInfo)로 싣지 않은 것은 새 사건이 전투 digest의 사건 수를 바꾸고, 쏠 때의 기록 하나만 필요해서다.
  '타자기'의 모드(2026-12-16, 공식 클라에서 확인 — 버프 템플릿의 `CheckCharacterDefaultDirection` DOWN과 `SwitchMode`, 모두 `_restartFSM`):
  배치 방향이 아래면 `bgsnow_subbow_direction`으로 Default[D](Attack_Down 클립과 그 총구), S3 복사가 시작하면 `bgsnow_subbow_s3[switch]`로 S3 / S3[D]
  (`projectile_chr_bgsnow_subbow_s3`), 끝나면 Default / Default[D] — 키트 `op-bgsnow.js`가 `allyMode`로 부름(전: 늘 Default). 모드 전환은 두 모드의 공격 기록이
  같아도 전환이다(`SwitchMode`는 능력을 떼고 붙임: 휘두르던 공격이 끊기고 새 모드 공격이 준비됨 — `allyMode`가 세던 기록을 버려 `updateAlly`가 전환으로 받음). 그래서 '타자기'의 평타는 `projectile_chr_bgsnow_subbow`(총구, Attack 0.067초, TRACE 10칸/초), 위디의 '공학용
  저수포' 평타는 `projectile_weedy_cannon`(총구, Attack_Loop 0.033초, 10칸/초)으로 난다. 공격 능력에 투사체가 없는 소환물(유동체의 모든 모드 — 원거리
  복사도, 사일런스의 메딕프로브 `token_10000_silent_healrb` 등; 두 클라의 소환물 프리팹 전수에서 모드 밖 투사체는 유동체 재능 2와 트라고디아(`char_1042_phatm2`)의 소환물 `token_10054_phatm2_encdool`의 붙는 탄(ATTACH, 날지 않음)뿐,
  `_actions`의 EmitProjectile 노드는 없음)은 타격 때 바로 맞힌다(오퍼레이터의 엑시아 평타와 같은 약속; 전: 원거리면 'bolt'·'arrow'를 손 속도로 날림).
  모드를 바꾸지 않고 자기 탄도 없는 소환물 스킬(모드 바인딩 `skills[i].shot` 없음 — '타자기'의 S1 복사 `sktok_bgsnow_1`, 무한 버프의 ActiveBuffAbility)은
  공격이 아니라 버프라, 그동안의 공격은 지금 든 모드의 능력이 한다(2026-12-16, 렌더 `fxgame.js modeNow`·`tokenBuffSkill`: 프리팹의 기본 모드, 아래로 놓였으면
  `downOf`로 Default[D] — 시뮬 `op-bgsnow.js modeNow`와 같음; 전: 렌더가 모드 −1로 읽어 Default 꼬리와 이름 규칙 대역을 그렸고 아래 방향 시전
  `token_bgsnow_subbow_attack_start_01_down`이 빠짐). 자기 공격이 있는 복사(S2 `skills[1].shot`)는 −1 그대로 자기 탄(`modelessTrail`), 오퍼레이터 자기
  스킬의 −1도 그대로(fx.md 「모드를 바꾸지 않는 스킬의 공격」).
  재발 방지: `test/content/op_bgsnow.test.js` 「“打字机”'s prefab mode in the view…」(렌더가 사건의 모드를 읽는지)·「“打字机”'s S1 copy … in the view …」(되돌려 실패를 봄).
- **루프슈터의 부메랑**(2026-12-14, `ai.js throwBoomerang`): 던질 때는 공격의 기록대로 총구 → 대상의 명중점, 돌아올 때는 닿은 명중점에서 던진 이의 명중점으로
  (`AdvancedMovement.Comeback`·`ParacurveMovement.Comeback`: `m_targetMountPoint` = 시전자 `hitMountPoint`, 공식 클라에서 확인). 렌더 `fx/projectiles.js backFlightOf`가 같은 거리.
- 재발 방지: `test/content/kits_shot_ends.test.js`(키트가 오퍼레이터에게서 쏘는 투사체 전수, 예외는 까닭과 함께), 틀 자리 `o`는 원인 제거 — 추출이 점마다 `fo`를 쓰고
  `build-data.mjs modelPoint`가 없으면 멈춤(`test/sim/mount-points.test.js`·`enemy-shot-ends.test.js`·`op-shot.test.js`가 값과 거리를 봄), `test/content/op_morphs.test.js` 「碰碰撞圆舞曲 …」·`op_taraxa.test.js` 「S2 扶风起 …」(버프가 쏘는 탄 — 추출이 모든 버프 목록을 읽음: 원인 제거), `test/content/op_bgsnow.test.js` 「“打字机”'s S2 copy attack …」·「“打字机”'s prefab modes …」·「“打字机”'s S2 copy attack in the view …」,
  `test/content/tokens_devices.test.js` 「流形 copying a ranged operator …」(소환물 평타·재능 탄 — 추출이 소환물 프리팹을 읽음: 원인 제거), `test/sim/op-shot.test.js` 「a 回环射手's boomerang …」·「the firing ability's facing flag …」·「the shooter keeps the side its turns left it on …」,
  `test/sim/enemy-shot-ends.test.js` 「a kit that fires its normal attack's projectile itself …」·「a death blast that stays where it is made …」·`test/render/feedback1d-bombd.test.js` 「the bomb flies the sim's flight …」(되돌려 실패를 봄).
- **모델의 앞·뒤와 좌우**: 총구는 쏠 때 그 유닛의 모델이 서 있는 쪽의 점이다 — 좌우는 `ParseDirection(v, 0)` 또는 x가 ±0.2 넘으면 그 부호, 뒷모델은
  `ParseDirection(v, 0.25)`가 UP일 때, DOWN이면 앞모델, 옆이면 들고 있던 쪽 그대로, 0.2칸 안이면 안 돎(`FaceSwitcher`, `render/face-turn.js`가 그리는 규칙).
  2026-12-15부터 시뮬레이션도 그 면의 이력을 든다(전: 쏠 때마다 배치 방향에서 대상 쪽으로 한 번 돈 자세 [추정·엔진]) — 오퍼레이터·소환물은 유닛 `face`를
  가지고, 렌더가 모델을 돌리는 사건('swing'의 6번째 필드, 'face', 스윙 없이 오는 키트의 'atk', 'deploy')을 `Battle._ev`가 보낼 때마다 `ai.js turnByEvent`가
  렌더 `face-turn.js faceEvent`와 같은 함수(`shared/faceTurn.js allyTurn` → `turnFace`)로 돌린다(기록하지 않는 전투도). 기절·빙결·수면, 쓰러짐이면 안 돌고,
  재배치하면 배치 방향으로 바로 선다(그 자리에 내려앉기만 하는 `inPlace`는 아님). 그래서 쏘는 능력의 방향 플래그(`AbstractAnimatedAbility.DealWithFaceDirection`,
  탄 기록의 `face`)는 그 능력이 시작할 때 이미 사건으로 돌았고(`swingFace`·`castFace`: 1·4 대상 쪽, 2 `_faceToDefault` 배치 방향(옆 배치면 뒷모델을 든 채),
  3 `_faceToFront` 지금 좌우의 앞모델, 0 안 돎), 탄은 쏘는 순간의 그 면에서 나간다 — 한 공격의 대상이 여럿이어도 모두 같은 면(공식처럼 주 대상 쪽으로만 돎).
  0(플래그 없음 — 프라마닉스 평타, 에이야퍄들라 S3, 노시스 S3, 파피루스 S2)이면 그 전의 돌림이 남긴 면, 3(쏜즈 S3)이면 그 좌우의 앞모델이다.
  `shotEnds`는 쏘는 쪽(`s.face`)과 대상(`t.face`, 치료·아군 대상)의 그 면을 읽고, 렌더(`fx/projectiles.js endsOf`)는 뷰의 `face`를 넘겨 같은 값을 낸다.
  면을 들지 않는 쪽(적 — 걷는 쪽을 보는데 시뮬레이션이 그것을 안 들고, 명중점이 가운데에서 벗어난 적은 넷뿐이라 가운데 쪽(오른쪽); 적 모델로 걷는 아군;
  빈 자리)은 예전처럼 배치 방향에서 탄 기록의 `face`대로(없음·1·4 대상 쪽, 2·0 안 돎, 3 앞모델). 능력에 방향 필드가 아예 없으면(쏜즈 더 로드스타 S3
  `PolygonProjectileToTile` 등) 1처럼 — `attack_timing.py`와 같은 약속. [추정·엔진: 렌더는 사건을 화면 시각(`renderT`)으로 받아 한 프레임에 여러 틱의
  사건이 오면 키트의 연속 'atk' 돌림이 시뮬레이션과 갈릴 수 있고, 돌 때의 상대 위치는 각자의 유닛 자리(렌더는 보간된 자리)].
- **자료**: 날아가는 shot(`speed` > 0)마다 `from` { F: [du, dv], B?: [du, dv] } — 기본 모델(스킨은 전투를 안 바꿈) 위 총구·특수점의 자리, 모델 뿌리에서 칸 단위
  (du는 앞 모델이 보는 쪽, 왼쪽을 볼 때는 뒤집음; dv는 모델 위로; B는 뒷모델, 없으면 F). `GROUND`는 [0, 0]. 오퍼레이터마다 `hitAt`(hit 점, 같은 꼴).
  스켈레톤 단위 × 0.01(SkeletonDataAsset) × 점 위 변환들의 크기(점 기록의 `sc` [sx, sy], 없으면 표준 0.27 — 기본 모델 FaceSwitcher, rules/render.md 「유닛 모델 크기」의
  근거와 같은 값; 오퍼레이터는 헬라그·그라벨·마운틴·우타게 넷이 0.26) = 칸. [du, dv]는 그 점의 틀(Front·Back 또는 FaceSwitcher) 원점에서 잰 것이고, 그 원점은 유닛
  뿌리에 있지 않다 — 오퍼레이터·소환물은 FaceSwitcher가 `Graphic`(x축 −30°) 안 (0, −0.16, −0.1)이라 판에서 0.189행 앞(카메라 쪽), 적은 FaceSwitcher가 0이고
  `Graphic` 자체가 제 자리(걷는 적 대부분 (0, −0.2, −0.06): 0.2행 앞, 나는 적 대부분 0, '충격의 기계' `enemy_9027_acfnca` 1.2행), 오퍼레이터 15명은 x로도 ±0.03~0.06.
  공식 마운트 점(`Entity.muzzleMountPoint`·`hitMountPoint`의 `mapPositionV3`)은 그 자리를 포함하므로(프리팹 변환 체인, 공식 클라에서 확인 2026-12-16), 2026-12-16부터
  자료가 틀의 판 위 자리 `o` [dx, dy](열·행, 0이면 없음)를 싣는다: `char_points.py`·`enemy_bindings.py frame_offset`이 점 기록마다 `fo` — 점의 부모부터 프리팹 뿌리
  앞까지 위치·회전·크기를 합성한 것(오퍼레이터는 chararts의 DefaultSkin을 charpack `Graphic` 아래에 둠: `graphic_frame`), 판 위 x·y만 — 를 쓰고, `build-data.mjs
  modelPoint`가 `from`·`hitAt`(적의 `modes`, 적 탄의 `from`·`duo.from`, 소환물 `skillShots`·`shot`, 버프 탄 `emits`의 점 모두)에 `o`로 옮기며 `fo`가 없거나 앞·뒤가
  다르면 멈춘다. `shotFlight.js boardOffset`이 더한다(좌우 뒤집기는 틀 아래 스켈레톤의 것이라 `o`는 안 뒤집음). 렌더는 이미 모델을 그 자리에 그린다(`render/units.js
  _applyPlace`의 `faceDX`·`modelDY`, `fxpoints.js modelPlace`) — 그래서 꼬리 출발점(본을 따름)과 비행 시간이 같은 자리. 전에는 두 끝이 같은 표준 틀이면 차이가
  없었고 오퍼레이터 → 걷는 적은 0.011행, 나는 적·표준이 아닌 틀과는 약 0.19행 어긋났다. 시뮬레이션 자료(`simdata.js normalizeChess`)는
  `shot.*.from`·`hitAt`으로 읽고, 보충·선발 기록(`shared/standIn.js composeUnitRecord`)도 `hitAt`을 싣는다. 판 위 거리로 바꾸는 식과 쓰는 곳은 위 「비행」.
- **총구는 쏘는 순간의 본 자리**: 점은 Spine 본을 따르는 Transform(BoneFollower)이라 쏠 때의 자리는 그 모드 공격 클립의 타격 시각(OnAttack 프레임, 없으면 클립 끝,
  `_waitForAttackEvent` 0이면 `_preDelay` — `ai.js attackTiming`과 같은 시각; 요새는 `RangedAttack` 클립)에 본이 있는 곳이다. 프리팹에 저장된 자리
  (`local-char-points.json` `at`)는 저장할 때의 자세라 쓸 수 없다 — 총구 138개 중 37개가 모델 뒤나 발밑(엑시아 F_Muzzle은 저장 (−144, 76), 평타 타격 때 (118, 163)).
  그래서 `tools/assets/mount-poses.mjs`가 기본 모델의 전투 Spine(Front·Back)을 그 클립·시각으로 세워 본 자리를 `tools/assets/op-mount-poses.json`에 쓰고,
  `tools/build-data.mjs opMounts`가 `from`으로 옮긴다. 순서는 build-data → mount-poses → build-data(각 시즌). 렌더도 쏘는 순간 같은 본을 따르므로 꼬리 출발점과 같다.
- **스킬의 제 투사체는 제 능력의 클립에서**(2026-12-11; 전: 채널 클립 스킬 넷 말고는 일반 공격 클립의 자세): 다음 공격을 바꾸거나 따로 시전하는 스킬의 `shot.skills[i]`(혼 S1, 아스트젠 더
  라이트체이서 S2 `Skill_2` 0.633초 …, 45명)는 그 투사체를 쏘는 능력의 클립과 타격 시각 `clip`·`at`(`throwClip` — `shot.throws`와 같은 함수)의 자세로 `from`을 잡는다. 시전 기록의 능력과 쏘는 능력이 다르면
  (혼 S1: 저지 공격 `Skill_1_A`, 포탄 `Skill_1_B`) 쏘는 쪽의 `_animKey`(`op_projectiles.py` `anim`). 클립이나 시각을 못 찾으면 build-data가 멈춘다.
- **공개 기준과 맞춘 법**(클라 전용 추출 표를 새로 공개하지 않는다는 관리자 결정과): 자세는 클라가 아니라 공개 소재 저장소(fexli/ArknightsResource, `docs/ASSETS.md`)에서 받는 전투 Spine에서 계산하고,
  어느 본이 총구인지·모드의 mount는 이미 공개된 `local-char-points.json`·`local-op-projectiles.json`에서 읽는다 — 새 클라 전용 표는 없다
  (이 기준을 관리자 결정 2026-11-18로 확정: 공개 소재 저장소에서 계산한 표는 클라 전용 표로 치지 않는다). 예비 오퍼레이터 17명의 점이
  표에 없어(풀의 기물이 아님) `char_points.py`가 `data/backups.json` 유닛도 읽게 했다.
- **생성기는 멈춤**: 날아가는 shot의 자세가 표에 없거나(새 오퍼레이터·클립·타격 시각이 바뀜) 오퍼레이터의 hit 점이 없거나 본을 따르면 build-data가 그 오퍼레이터·모드를 대며
  멈춘다. mount-poses도 점 기록·본·클립·스켈레톤이 없으면 아무것도 안 쓰고 목록을 낸다. 표 파일이 아예 없으면(소재 없는 환경) 다른 로컬 표처럼 경고만 하고 필드를 안 낸다.
- **적·소환물의 명중 점**(2026-11-18): 적은 애니메이터의 `_hitTransform` — 공식 `Entity.hitMountPoint`가 그것이고 `RangedAttack.GetTargetLocatable`이
  `_projectileDestination` 0일 때 겨누는 점이다(공식 클라에서 확인). `tools/local-extract/enemy_bindings.py`가 `points.hit`(+ `sc`)로 읽고 `tools/build-data.mjs
  enemyHitAt`이 `enemies.json` `hitAt` { F, B?, modes? }로 낸다. 크기는 점 기록의 `sc`(프리팹 Graphic의 크기)로 — 그림 크기
  `modelScale`도 2026-12-14부터 같은 프리팹 크기를 추출에서 읽는다(전에는 손 표 `MODEL_SCALES`라 29개가 Graphic 크기와 달랐다, rules/render.md 「유닛 모델 크기」). 얼굴 전환기가 없는 애니메이터
  (EmptyAnimator: '갑주를 꿰뚫는 탄환'·정체의 고치, MeshAnimator)도 같은 `_hitTransform`을 가진다 — 예전 추출기는 이들을 건너뛰어 「점 없음」이었다(둘 다 (0, 1.8) × 0.27).
  소환물(`tokens.json`·`backups.json` `tokens`, 모든 시즌 41개)은 프리팹(`pkgrps/btl_pfb_tokens_*`)의 HitPoint를 `char_points.py`가 EN 클라, 없으면 CN 클라에서
  읽고 `summonRecord`가 `hitAt`으로 싣는다(메딕프로브·저주인형·적 방향은 0.4, 밤의 등불·샴페인 폭탄·눈보라의 눈 셋은 0.25 틀). 염우(`enemy_9012_acloon`)는 그 적 기록의 것, 지도 캐릭터(`char_605_cmedic` 등)는 오퍼레이터의 것.
  시뮬레이션은 `normalizeEnemy`·`normalizeToken`의 `hitAt`으로 읽는다(위 「비행」).
- **본을 따르는 적의 명중 점**: 무덤지기 석상·성난 무덤지기 석상(`hitpoint` 본)과 '갑주를 베는 검'·'갑주를 부수는 해머'(팔 본)의 HitPoint는 BoneFollower라, 공식은
  투사체가 나갈 때의 본 자리를 읽는다. 시뮬레이션에는 본이 없으니 각 공격 모드의 공격 클립 첫 프레임(휘두르기 사이 자세) 자리로 둔다
  [추정·엔진: 맞는 순간 대상의 클립·시각은 시뮬레이션이 모름 — 석상은 공식과 같고 두 손만 근사]. 석상은 한 모드의 클립들 안에서 본이 움직이지 않아(Walk의 클립 (0, 164),
  Fly 모드의 `_2` 클립 (−30, 355)) 공식과 같고, 다른 모드의 자리는 `hitAt.modes.Fly`로 싣는다. 두 손은 공중에 떠 움직이지 않는 보스라 대기(`Idle_B`, 첫 프레임 =
  공격 클립 첫 프레임 = 프리팹 저장 자리 (−6, 479)·(120, 576))에 가깝고, 공격 클립 동안에는 팔이 모델 위로 약 1칸까지 오르내린다. 자세는 `mount-poses.mjs`가 적의
  전투 Spine(공개 소재 저장소)으로 계산해 `op-mount-poses.json`에 적 프리팹 키(`"<clip>@0": { hit }`)로 쓴다.
- **생성기는 멈춤**(적·소환물): 적 기록에 hit 점이 없거나, 본을 따르는데 그 클립의 자세가 표에 없거나, 소환물·지도 캐릭터의 점이 없거나 본을 따르면 build-data가 멈춘다.
- 아래를 보는 공격(`Skill_Down_*`)은 데이터의 클립 그대로만.
- 재발 방지: 원인 제거 — 생성기가 자세 표·점 표를 읽고 모르는 것에서 멈춤; 표 없이 만든 자료는 `test/sim/mount-points.test.js`(전수, 적·소환물 포함).
  비행: 원인 제거 — 시뮬레이션과 렌더가 한 함수(`shared/shotFlight.js shotEnds`)로 잡음; 시뮬레이션의 비행 시간은 `test/sim/op-shot.test.js`(샌드백·실제 판 경로·적 모드),
  적이 쏘는 탄은 `test/sim/enemy-shot-ends.test.js`(총구·DuoRangedAttack 둘째 탄·스킬 탄).

## 작전 시작 차례 배치 (2026-10-10, 관리자 결정 「공식처럼 한 개씩, 部署 대사는 한 번」)
- 근거(공식 클라, 오디오 담당이 찾음 — `audio.md` 「전투 시작」): `MainGameInBattle._StartBattle`이 먼저 `_Prebuilt`를 끝까지 돌린다 — 말 하나마다
  `Deck.SpawnCharacterOrToken` 뒤 `WaitForFixedSeconds(0.2)`. 그 **뒤에** ON_BATTLE_STARTED(1211)를 쏘고 웨이브 스케줄러
  (`Scheduler.Init`·`DoSchedule`)를 시작한다.
- 지금(`battle/lifecycle.js start`·`_prebuiltStep`·`_beginWave`): 배치 순서(열마다 위→아래, 왼쪽 열부터, 오퍼레이터 다음 소환물; 공유 필드는 플레이어마다
  i번째끼리 한 묶음 [ASSUMED])대로 **0.2게임초마다 한 묶음**, 첫 묶음은 0초. 마지막 묶음 뒤 0.2초에 웨이브 시계(`battle.waveT0`)가 시작하고, 그때
  联防 강제 퇴장 → `battleStart`. 스테이지 출현 시각은 `waveT0`부터 센다(그 전엔 출현 없음). **제한 시간은 전투 시작(첫 배치)부터** 센다 —
  관리자 확인 2026-10-10, 공식 영상: 100초 카운트다운이 배치와 함께 시작하고 오퍼레이터 8명이 다 놓였을 때 약 98초가 남아 있다(처음 넣은
  판(47694f78)은 제한 시간도 `waveT0`부터 셌다). 먼저 내려온 유닛은 그동안 SP가 차고
  오라도 켜진다(적은 아직 없음). 상수 `constants.js PREBUILT_INTERVAL`, 전투 플래그 `prebuiltInterval`; 테스트 하네스(`battleHarness`)는 0을
  넘겨 예전처럼 한꺼번에(단위 테스트용) — 실제 매치 경로(spec → `createBattleFromSpec`)는 0.2.
- 매치 쪽: 화면 제한 시간(`m.public.deadline`)과 클라 필드 시계 한도는 그대로 전투 시작부터(위 관리자 확인). 결과 검증(`fields.js specBounds
  maxTime`)·봇 리허설 상한에만 배치 시간 여유(`spec.js prebuiltSeconds`, 묶음 수 × 0.2)를 더해 둔다.
- **[열림] 배치에 걸리는 시간**: 위 영상에서 8명 배치에 약 2초(100 → 약 98)가 지났는데, 0.2게임초 × 8 = 1.6게임초 = 배속 2에서 약 0.8실시간초다.
  영상의 2초에는 낙하 연출이나 첫 웨이브 앞부분이 들어 있을 수 있다 — 고치지 않았다(근거 없는 보정 금지).
- 예전(2026-10-10 저녁 전): 모두 0초 배치·웨이브 0초 시작, 화면만 0.12초 간격 차례 낙하(`render.md` 「배치 낙하」 — 지움).
- 테스트 `test/prebuilt-deploy.test.js`(0.2초 간격·`battleStart`·첫 출현·제한 시간, 실제 매치 경로).

## 炎佑 등장 위치 (2026-10-10, 관리자 결정 「클라 칸대로」)
- 관리자 제보: 「아래쪽 적 공격 지점 근처에 나와야」. 클라: 염국 맹약 버프 `bondeffect_yan`(ON_AUTO_CHESS_MODE_CHANGED)이
  `SummonEnemiesFollowBranchRoute` `_defaultBranchId "dragon"`을 부른다(진영별 1번 — `side_a_dragon`/`side_b_dragon`, 9명이면 2번 호출) →
  공식 클라 `Scheduler.SpawnSummonedEnemyWithBranchRoute`(`TryGetEnemyRouteFromBranch` → `Map.GetRouteOrNull`) → 웨이브 레벨의
  `branches.dragon` 출현 = `extraRoutes[routeIndex]`의 시작점. 버프 템플릿: 비공개 조사 기록(2026-10-10 buff templates).
- 값(`data/waves.json`): 일반·1인 联防(`escaped_single`) (행 11, 열 7) — 4줄 필드의 위에서 둘째 줄 가운데쯤; 2인 联防(`escaped_multi`) (11, 16)
  ±0.5(`spawnRandom`); 보스·숨은 핵심 (4, 10)(솔로 `h07_01_s` (4, 9), `h08_01_s` (4, 8); `h07_03`·`h08_03`은 routeIndex 1, 같은 (4, 10)). 관리자가
  기억한 아래 적 출입구 (9, 10)와는 다르다 — 등장 직후 위협도 높은 적을 쫓아가므로 아래 출입구로 들어오는 적 곁에 곧 가 있는 모습일 수 있다.
- 지금(`content/tokens.js yanyouSpawnPoint`): 전투의 웨이브 템플릿(`opts.waveId` — 매치가 넘김; 하네스는 `waveTemplate`)에서 위 점을 읽어 모든 炎佑를 거기에
  (두 번째는 옆에 떠 있음 `hoverDy`), 보스 짝의 반전된 오른쪽은 열을 뒤집음, `spawnRandom`은 전투 난수로 x·y 따로 ±범위 균등 — 공식 클라에서 확인(2026-11-03):
  모든 적의 `Enemy.Init`이 `Route.GetSpawnOffset` = `IBattleRandom.RandomVector2(spawnRandomRange)`(x·y 따로 `[−r, r]` 균등) + `spawnOffset`.
  템플릿이 없으면 예전 규칙(`airTile`: 반쪽 중앙의 배치 불가 칸, 대개 (10, 6)).
- 그 점에 오퍼레이터·소환물이 서 있어도 나온다(2026-10-12 관리자 제보 「모델이 아예 안 보여」): (11, 7)은 배치 칸이라 자주 차 있는데,
  `spawnToken`이 키트가 비행(`FLY`)으로 바꾸기 전에 빈 칸만 받아, 그 칸에 누가 서 있으면 炎佑가 통째로 빠졌다. 이제
  `force`로 넘기고 `Battle._deploy`의 비행 유닛 규칙(칸을 차지하지 않음)에 맡긴다 — 그 칸의 유닛은 그대로.
- 테스트 `test/content/yanyou-spawn.test.js`.

## 관리자 결정 2026-10-11 — 즉발 스킬의 시전 · 보스 포털 · 자작 원소 · 저항 · 麻痹震颤
근거: 공식 클라(EN 2026-08)와 스킬 프리팹(`battle/prefabs/[uc]skills.ab`).

### 즉발 스킬의 시전 (결정 1, GitHub #298)
- **규칙**: 자기 공격(`spec.attack`)이 없는 즉발·충전 스킬은 클라 스킬 클래스대로 시전한다 — 데이터 `skills[i].cast`
  (`tools/local-extract/skill_cast.py` → `tools/assets/local-skill-cast.json` → `tools/build-data.mjs skillCast`, 클립 길이는 `data/assets.json`).
  스킬 능력 = 루트의 애니 능력, 없으면 루트 묶음(`_abilities` 순서)의 첫 클립 자식, 그것도 없으면 경로 이름순 첫 능력 — 단 스킬의 `_extraAbilities`는 스킬 자기 버프(루트 능력과 루트 묶음 자식의 `_buffs`)의 템플릿이 스킬 시작(ON_BUFF_START·ON_SKILL_START)에 `TriggerAbility`로 트는 것만 든다(2026-11-11, 공식 클라에서 확인: `BasicSkill.OnBorn`이 배치 때 붙이는 따로인 능력이고 `get_ability`가 아니다. 끝·주기·피격·SPELL_ON에 트는 9개 — 에이어스카르페 S2·블레미샤인 S3·베토치키 S2·클레멘티아 S3·노시스 S3·하루카 S1·S2·민트 S2·쏜즈 S2 — 는 버프만 거는 시전이 됐고, 바뀐 것은 시전 때 돌아보기와 막대 사건의 시각뿐; 시작에 트는 필라에 S1·스펙터 디 언체인드 S1·벨로네 S3 등은 그대로; 체르니 S2의 손 목록 `LATER_ABILITIES`는 이 규칙으로 바뀜)(2026-10-29: 인포서 S2가 클립 없는
  `aura` 대신 `knock_back` `Skill` — 바뀐 것은 이 하나; 켈시 에스페란타 S1–S3의 시전 기록도 이때 들어감, golden은 바라보기 수만).
  - `replace` = `ReplacementSkill`(풀 49개; 공격 없는 것: 引星棘刺 S1·锡人 S1·伺夜 S1/S2·华法琳 S1): 시전 때 SP를 쓰고 **다음 공격이 스킬로 나간다** —
    그 주기에 일반 공격 없음, 스킬 자신의 대상 선택(적이 없어도 나감), 효과는 그 휘두름의 OnAttack 프레임, 다음 공격은 그 휘두름 시작부터 공격 간격 한 번 뒤.
    공식 클라 `ReplacementSkill.ApplyModification` → `Character.RegisterReplacement`, `Character.get_attack`,
    `Character._SearchAttackTarget` → `TryHookSearchTarget`, 공격 뒤 `ReplacementSkill.CancelAfterAttack` →
    `Character.ClearReplacement`(스킬 능력 쿨다운을 공격 능력으로). 구현: `skills.js activate`(`replacing`)·`fireReplacement`, `ai.js startReplacement`.
    - **공격 덮어쓰기의 휘두름 시각**(2026-12-12, 공식 클라에서 확인): 키트가 대체 시전을 공격 덮어쓰기(`spec.attack`)로 두어도 그 휘두름은 평타 클립이 아니라 스킬 능력의 시각이다 — `Character.get_attack`이 등록된 대체 능력을 돌려주고, 그 능력의 `AbstractAnimatedAbility.UpdatePlaybackSpeed`·`DoAttach`가 제 클립을 잰다(`SkillRuntime.castTiming`: `_timeMode` 1이면 클립 길이·공속 무관, `_waitForAttackEvent` 0이면 `_preDelay`). 평타 ThreePart의 첫 공격 begin도 없다. 쿨다운은 공격 간격 그대로(위). 구현: `ai.js replacementTiming`. 움직인 것: 이프리트 S2 炎爆 타격 0.333초 → 1.25초(`Attack` 1.3초를 1배), 불피스폴리아 S1 `Skill_1` 0.567(평타 `Attack` 0.5), 굼 S1·아이린 S1 등 스킬 클립이 평타와 다른 것 전부. 화면: 타격이 클립의 `OnAttack`이 아닌 휘두름(`_waitForAttackEvent` 0)은 'swing' 12번째 칸에 클립 배율을 실어 화면이 1/배율로 튼다(`render/spine.js swing` — 전에는 타격 프레임을 타격 시각에 맞춰 이프리트 S2가 4배 느렸다; 평타 기록의 `wait` 0도 같은 칸). 스킬에 제 공격 모드가 있는 셋(페넌스 S1·비비아나 S1·데겐블레허 S1, 데이터 `attackAnim.skills[i]`)도 휘두름은 스킬 능력의 것이고, 모드는 그 능력의 키를 제 훅 `_replaceAnimPairs`로 바꿀 때만 끼어든다(2026-12-12, 공식 클라에서 확인): 셋의 모드는 스킬 프리팹 `_extraAbilities`의 SP 가득 토글(`ToggleablePassiveBuffAbility` + `SpRatioToggleChecker` 1~1)이 SP가 가득 찰 때 켜는 버프(`judge_s_1[mode]`·`vvana_s_1[mode]`·`blkkgt_s_1[mode]`, 블랙보드 `mode` 1)로 들어가 스킬이 끝날 때까지 남으니, 가득 찬 막대로 시전한 휘두름만 그 모드에서 돈다. `UnitAnimator.GetAnimationTime`과 키로 트는 클립은 지금 모드의 훅을 먼저 거치고(네크라스 「Die」 키와 같은 길), `AbilityStandard.OnCastStart`가 시전 때 `DoUpdatePlaybackSpeed`로 그 길이를 잰다. 그래서 페넌스 S1은 축력 시전이 `Attack` → `Skill_1_Attack`(1.167초·0.3, S1_Charge 모드 훅), 축력 아닌 시전은 Default 모드의 `Attack`(1.6초·0.567 — 전에는 둘 다 모드 기록 0.3); 데겐블레허 S1은 모드 S1에 훅 짝이 없어 늘 `Skill_1`(1.333초·0.467, `_maxAnimScale` −1 — 전에는 모드의 `Attack` 1.3·0.4); 비비아나 S1은 능력이 `AbilitySelectableGroup`(축력 표식이 있으면 `S1_Attack` `Skill_1_Attack`, 없으면 `S1_Attack2` `Attack`)이고 둘 다 1.267초·0.367이라 그대로. 데이터: `skill_cast.py full_mode` → 능력의 `full`(그 모드 훅이 바꾼 클립) → `build-data.mjs skillCast` `cast.full` → `SkillRuntime.castClip`(`castCharges` ≥ `maxCharges`일 때). 화면도 그 능력의 클립을 튼다: 'swing' 13번째 칸에 시전 기록의 클립 이름(`cast.clip`, 가득 찬 막대면 `cast.full.clip`)을 실어 `render/spine.js swing`이 스킬 역할의 모드 클립 대신 튼다(페넌스 보통 시전 `Attack`·축력 `Skill_1_Attack`, 데겐블레허 S1 `Skill_1`; 비비아나 S1은 기록이 축력 자식의 클립만 가져 보통 시전은 키트가 칸을 비워 역할의 `Attack`). 재발 방지: `test/sim/replace-attack-timing.test.js`(풀·선발 전수), `test/render/attack-swing.test.js` 「a swing that strikes off its clip's OnAttack frame」·「every clip a 'replace' cast names」.
    휘두름이 끊기면(기절·缴械) 시전은 그 휘두름과 함께 소모된다(2026-10-25 정정 — 아래 「「다음 공격」 스킬은 그 휘두름이 끝나면 꺼짐」). 와파린 S1도 2026-12-25부터 같은 길이다
    (위 「스킬 프리팹의 대상 트리거」 자동 다음 공격 스킬; 그 전엔 키트가 「막 나갈 치료」를 스킬 치료로 바꿨다).
    - **대체 시전의 시작 효과**(2026-12-06, 공식 클라에서 확인 — 스킬 프리팹): 루트의 주인 쪽 컴포넌트(BuffToOwner·ActionToOwner)는 스킬 능력의 사건
      `_runActionOnEvent`에 건다. 2 = ON_CAST_START이면 그 대체 공격의 휘두름이 **시작할 때**(타격이 아니라), 4 = ON_SPELL_ON이면 타격 때다. 시작인 것은 키트
      `onCastStart`에 두고 `ai.js`가 휘두름 시작에 부른다(`startReplacement`, 공격 덮어쓰기면 그 휘두름의 시작). 휘두름이 타격 전에 끊겨도 이미 났다.
      `skill_cast.py`가 그 사건들을 `own`으로 적는다(`tools/assets/local-skill-cast.json`). 풀 대체 시전 중 시작인 것: 비질 S1·S2(DP·무리 효과),
      불피스폴리아 S1(`vulpis_s_1[cost]` DP — 전에는 타격 때), 산크타 믹사파라토 S1(`rmixer_sk1[mark-cleaner]`: 내부 표식만 지우는 버프라 키트가 두지 않음);
      타격인 것: 휴머스 S1·비나 빅토리아 S1. 재발 방지: `test/content/replace-cast-start.test.js`(풀 전수, 예외 목록).
  - `state` = `CastSkill` `_switchToState` 1(풀 149개; 공격 없는 즉발 약 20개): 곧바로 시전하고 Skill 상태 — 진행 중 휘두름은 끊기고(쿨다운 유지,
    계속 흐름) 스킬 능력이 끝날 때까지(`unit.skillStateUntil`) 공격하지 않는다. 기절·빙결·수면은 상태를 끝낸다.
    공식 클라 `Character.States.SkillState._StartSkill`(`BasicSkill.Cast`의 끝 콜백 = 상태 끝), `SkillState.OnTick`.
    지속 스킬도 프리팹은 같다(2026-11-04): 유넥티스 S3(`Hensin` `Skill_2_Begin` 1.5초, 그 뒤 `SwitchMode` — 지속시간 31초는 시전 뒤부터, 끝은 32.5초 뒤)·벨로네 S3(`Skill_3_ReStart_Begin` 0.2초)·Mon3tr S3(`Skill_3_Begin` 0.667초)는 키트의 `castHolds`로 시전 동안 휘두름을 끊고 공격하지 않는다(유넥티스만 `durationAfterCast`). 유넥티스의 능력치 버프 `zumama_s_3[buff]`는 시전 시작에 붙는다: `Hensin`의 `BuffDuringCasting.OnCastStart`가 `zumama_s_3[hensin]`을 붙이고, 그 템플릿의 파생 아닌 `CreateBuff`가 만든 버프를 `zumama_s_3` 끝이 지운다.
    나머지 지속 스킬도 대조함(2026-11-04, 공식 클라 프리팹·버프 템플릿). `castHolds`만(지속시간은 시전부터): 필라에 S1(`philae_s_1`이 `SkillAnimation` `Skill_1` 1.667초를 부르고 그 `philae_s_1[animation]`이 `FORCE_DISARMED`)·울피아누스 S3(`BuffAbility` → `AOEAttack` `Skill_3_Begin` 1초)·스펙터 디 언체인드 S1(`ghost2_s_1` 모드 `Empty`에 `ExchangeHp` `Skill_1` 1초, 그 뒤 모드 `S1`)·위 S3(`CastAnimation` `Skill_3_Begin` 1.6초 → `Aura`; 스킬 시작부터 붙는 `yu_s_3[switch_mode]`가 끝나며 `Aura`를 끊음).
    `castHolds` + `durationAfterCast`(지속시간을 내는 버프가 순차 묶음의 클립 뒤): 벤델라 S2(`MaxHpMark` `Skill` 0.5초 → `ActiveBuff`)·블레미샤인 S2(`Sleep` `Skill_2` 1초 → `Switch`)·위 S2(`Tel` `Skill_2` 1.6초 → `Mode`)·리드 더 플레임 섀도우 S2(`Skill_2_FireBall` `Skill_2` 0.5초 → `ActiveBuff`)·치우바이 S2(`sword_split` `Skill_2` 1.167초 → `switch_mode`).
    `endHolds`: 데겐블레허 S3은 묶음이 `MultiAttack` → `EndAttack`(`Skill_3_End` 1.567초)이라 키트 지속시간이 끝난 뒤 그 클립 동안 공격하지 않는다.
    지마 더 레이징 타이드 S3은 스킬 시간이 곧 클립이고 내내 공격하지 않는다(아래 「클립 있는 지속형의 스킬 상태」). 안 바꿈: 아이린 S3도 내내 공격하지 않고 PRTS 「고정 3.5초」대로 둔다: 클립 합계(`Skill_3_Start` 0.267초 + `Skill_3_Attack` 3.833초 = 4.1초)와 다르지만 관리자가 그대로 두기로 함(관리자 결정 2026-11-04).
    글래디아 S3은 내내 공격하지 않고, 끝난 뒤에도 끝의 `FinalAttack` 동안 쉰다(관리자가 공식 게임에서 끝난 뒤 잠깐 쉬는 것을 봄 2026-11-04). **글래디아 S3 끝 `FinalAttack`** (2026-12-04, 공식 클라에서 확인): 그 능력(`RangedAttackWithDoubleConfirm`, `_timeMode` 0)의 채널 `ThreePartChannelingAnimation`은 시전이 시작할 때(`AbilityStandard.OnCastStart` → `DoUpdatePlaybackSpeed` → 동작마다 `UpdatePlaybackSpeed`, 시전 중 공속이 바뀌면 `OnAttackTimeChanged`가 다시) 시작·끝 클립(`Skill_3_Begin` 0.633 + `Skill_3_End` 1.167 = 1.8초)을 그녀의 공격 시간(`get_cooldown` = 주인 `attackTime`)에 맞춘다: 배율 k = min(1, 공격 시간 ÷ 1.8), 두 클립을 1/k 배로. 그래서 捕网은 `OnAttack` 0.367k초에 나가고, 능력은 던진 捕网이 모두 끝날 때까지 루프를 돌다가(「투사체를 기다리는 시전」; 2026-12-11 전에는 늘 1.3초) 그 뒤 애니 끝 사건(끝 클립 1.167k초가 끝남, `_fireAnimEndEvent`)과 max(공격 시간 − 지난 시간, `_minPostDelayWhenProjectileInvalid` 1초) 중 먼저 오는 쪽에 끝난다(`EasyToStartAbility.WaitForNextEvent` = 사건 또는 상한). 捕网이 끝까지 당기면 공격 시간 1.8초(기본)에서 약 2.8초. 시작·끝 클립 길이와 `OnAttack` 프레임·빈 捕网의 수명·`_minPostDelayWhenProjectileInvalid`는 데이터 `cast.close`(스켈레톤과 프리팹 — `tools/local-extract/skill_cast.py chan_sub`, `tools/build-data.mjs closingChannel`)이고, 키트 `op-glady.js`의 `onEnd`가 `skill.closeCast`로 던질 것을 건네면 `server/sim/linkcast.js`가 시간을 잰다. 배율은 스킬 끄기 사건 `['skill', id, 0, k]`에 실려 화면이 시작 클립을 같은 배율로 튼다(render.md 「스킬 끝 채널의 루프」). 순차 묶음의 마지막 자식이 엔진이 재지 못하는 채널(`_timeMode` 0이 아님, 수명 없는 투사체를 기다리는 루프, 스켈레톤에 없는 클립)이면 `build-data`가 멈춘다. 전에는 공속과 상관없이 2.667초·0.367초. **시전 중 공속이 바뀌면** (2026-12-06, 공식 클라에서 확인): `OnAttackTimeChanged`는 배율만 새 공격 시간으로 다시 잰다(`DoUpdatePlaybackSpeed(0)` → `ThreePartChannelingAnimation.UpdatePlaybackSpeed`; 이 채널은 공격 시간 변화·틱을 따로 받지 않음). `DoPlayAnimation`은 클립마다 틀 때 받은 길이만큼 기다리므로 시전과 함께 튼 시작 클립과 그 `OnAttack`(捕网)은 시전 시작 배율 그대로이고, 捕网이 사라진 뒤 트는 끝 클립만 그때의 배율로 돈다(1.167k′초). 상한 max(공격 시간 − 지난 시간, 1초)의 공격 시간은 시전 시작 값(`m_cachedDuration`). 엔진은 捕网이 사라지는 때 배율을 다시 재고, 사건 `['endScale', id, k′, 남은 시간]`이 화면의 루프를 끝내고 끝 클립을 그 배율로 튼다(`render/spine.js setEndScale`). 재발 방지: `test/sim/instant-cast.test.js` 「歌蕾蒂娅 S3: the closing FinalAttack at attack speed …」(실제 판 경로, 공속 0·+80·−50)·「歌蕾蒂娅 S3: attack speed … during the closing FinalAttack …」(실제 판 경로, 0→+80·+80→0), `test/render/close-channel-scale.test.js`; 값은 원인 제거 — 추출·생성이 읽음(`build-data.mjs closingChannel`). 화면은 끝 동작 세 클립을 차례로 튼다. 가운데 `Skill_3_Loop`는 클립 길이(1.333초)가 아니라 捕网이 끝날 때까지다(render.md 「스킬 끝 채널의 루프」). 마지막 `Skill_3_End`는 능력이 끝날 때 끊긴다. 효과가 나는 시점은 아래 「지속 스킬의 효과가 나는 시점」.
  - **클립 없는 시전의 스킬 상태**(2026-12-26, 공식 클라에서 확인 — `SkillState.OnEnter`·`OnTick`·`OnExit`·`_StartSkill`, `ActiveBuffAbility.OnWaitForPreDelay`·`DoOnSpellStart`·`OnWaitForPostDelay`, `Ability.FinishIfNot`, `Unit.OnSwitchMode`, `ToggleSkill.DoCast`): 버프만 거는 능력(`ActiveBuffAbility`)의 스킬도 `_switchToState` 1이면 스킬 상태로 간다. 하던 휘두름은 끊기고(쿨다운은 계속 흐름, 다음 공격은 첫 공격), 스킬 상태는 능력의 시전이 끝날 때까지다. 전에는 지속형·탄약형과 유키 마코토가 휘두름을 그대로 뒀다.
    - 두 프레임: 주문 앞의 고정 업데이트 하나, 뒤 하나(엑시아 S3, 스카디 S3, 비그나 S2 등 31가지).
    - 한 프레임: 주문이 거는 버프가 `_restartFSM`으로 모드를 바꾸면 상태 기계가 그 자리에서 멈췄다 다시 시작하고, 다시 들어간 스킬 상태는 시전할 수 없어 IDLE로 간다(가비알 디 인빈서블 S3, 이그제큐터 디 엑스 포에데레 S1~S3 등 142가지).
    - 없음: 토글 스킬(`ToggleSkill`)과 `AttachOrDetachSkill`(마운틴 S3, 프로스트리프 S2, 에이어스카르페 S2, 티티 S3)은 시전하는 자리(`DoCast`)에서 끝 콜백을 부른다 — 휘두름만 끊긴다.
    - 능력이 시전되는 동안 내내: `_waitForCasting`이 켜진 버프 능력과 `ActiveAbilityWrapper`는 제 지속시간(시전부터 셈)만큼 시전 중이다 → 자료 칸 `hold`(블랙보드 키). 굼 S2 `disarm` 10초, 머드락 S3 `sleep` 10초, 티티 S2 `duration`.
    - 뿌리가 묶음(2026-12-26, 공식 클라에서 확인 — `AbilitySequenceGroup._OnSubAbilityFinished`·`OnCastEnd`, `ActiveBuffAbility.OnWaitForPostDelay`): 순차 묶음은 앞 자식이 끝난 차례에 다음 자식을 시전하니 자식의 프레임을 더하고, 상태 기계를 다시 시작하는 자식의 주문에서 끝난다. 첸 더 던스트릭 S3 2 + 1, 굼 S2 10초 + 2, 카제마루 S2 1. 병렬 묶음(에이야퍄들라 더 크비트 아스카 S1)은 다시 시작하는 자식의 주문에서 끝난다. 공격이나 클립 있는 능력이 먼저 끼는 묶음은 이 칸이 없다.
    - 자동 조작의 시전(코루틴 차례)은 다음 유닛 틱부터 세고, 자기 틱의 시전은 그 프레임의 차례가 첫 프레임이라 하나 적다. 능력이 끝난 뒤 탈출 시간(`cast.esc`)만큼 더 남는다.
    - 자료: `tools/local-extract/skill_cast.py clipless_frames` → `cast.frames` → `server/sim/skills.js _enterBuffState`. 클립 있는 능력을 가진 지속형 스킬은 아래 「클립 있는 지속형의 스킬 상태」.
    - 재발 방지: 원인 제거 — 프레임 수는 추출기가 프리팹과 버프 템플릿에서 읽고, 모르는 꼴(끝까지 기다리는 버프 능력)이면 멈춘다. 엔진은 `test/sim/clipless-skill-state.test.js`.
  - **클립 있는 지속형의 스킬 상태**(2026-12-26, 공식 클라에서 확인 — `ChannelingMeleeAttack.GetDuration`·`OnCastStart`·`CheckAnotherSpell`, `EasyToStartAbility.OnWaitForPostDelay`, `MultiMeleeAttack.OnWaitForTriggerDelta`·`get_postDelay`, `LinkProjectile.OnInit`, `LaserProjectile.DoLink`, 스킬 프리팹): 시전하는 순간 하던 휘두름이 끊기고, 다음 휘두름은 능력의 시전이 끝난 다음 프레임이다. 스킬 내내 공격하지 않는 키트(`noAttack`)는 시전한 차례의 타격도 나가지 않아(`ai.js allyStrikeTurn`) 끊김은 전부터 같았고, 그대로 치던 것은 로즈몬티스 S3과 비즈왁스 S2였다.
    - 채널 공격(호시구마 S3, 모스티마 S2, 이프리트 S3): `ChannelingMeleeAttack`은 `_timeMode`와 상관없이 스킬 지속시간 내내 시전 중이다. 첫 휘두름은 지속시간의 마지막 프레임 다음이고, 시뮬은 전부터 이대로라 고친 것이 없다.
    - 지마 더 레이징 타이드 S3: 시전이 클립(277프레임) 전체다. 망치는 `OnAttack` 프레임의 코루틴 차례에 치므로, 그 프레임에 그녀의 틱 뒤로 걸린 기절은 그 망치를 막지 않는다.
    - 글래디아 S3: 시작 클립 `Skill_3_Startup` 15프레임이 끝난 차례에 S3 모드 능력(`_waitForCasting` 1)을 `duration` 8초 동안 시전하고, 그 뒤가 끝의 捕网이다. 그래서 捕网은 시전 8.5초 뒤다(전에는 8초). 회오리의 투사체는 `hit_duration` 9초(닿은 때부터)라 스킬이 끝난 뒤에도 잠시 남아 감속을 건다. 맥동은 여섯 번 그대로, 묶기는 `duration` 8초. 묶음이 자식을 끊지 않아 시작 클립 중 기절도 아무것도 잃게 하지 않는다(`castCarriesOn`).
    - 로즈몬티스 S3·비즈왁스 S2: 첫 자식 `summon`은 클립이 없고 시간이 0이라 두 프레임이다. 소환은 시전 1프레임 뒤, 모드 전환과 버프·지속시간은 3프레임 뒤, 첫 휘두름은 그다음 프레임. 소환할 칸이 없으면 `summon`이 주문에서 끝나 버프가 한 프레임 이르다. 키트의 `onLead`가 첫 자식의 주문이고, `false`를 돌려주면 대상 없음이다. 전에는 소환도 버프도 시전한 자리에서 났다.
    - 시전의 길이는 온 프레임으로 반올림하고, 자동 조작의 시전은 마지막 프레임의 틱까지 공격을 막는다(`skills.js _held`·`_stage`). 클립을 트는 모든 스킬 상태 시전에 걸린다: 첫 휘두름이 한 프레임 늦어진 것이 있고(쏜즈 더 로드스타 S2 등), 아이린 S3의 폭격은 0.267초가 9가 아니라 8프레임이 되어 한 프레임 이르다.
    - 재발 방지: `test/sim/clip-skill-state.test.js`. 클립 없는 첫 자식은 원인 제거 — `skill_cast.py clipless_wait`가 프리팹에서 읽는다.
  - `free` = `_switchToState` 0(사일런스 S2·플레임테일 S1·와파린 S2·텍사스 S1 `skcom_charge_cost`): 곧바로 시전, 공격과 무관.
  - **다음 시전**: 스킬 능력이 다시 준비돼야 한다 — `CastSkill.IsAvailable` → `Ability.get_isReady`(쿨다운 타이머 + 시전 중 아님).
    능력 시간(`SkillRuntime.castTiming`): `AbstractAnimatedAbility.get_cooldown` — `_timeMode` 0 FROM_ATTACK_SPEED = 주인의 공격 간격,
    1 FROM_ANIMATION = `DoAttach`가 `_cooldown`에 쓰는 `Entity.GetAnimationTime(_animKey)`(클립 길이), 2 = `_cooldown`, 3 = 블랙보드 `_cooldownKey`;
    행동 길이 = `UpdatePlaybackSpeed` 배율(시간 ÷ 클립, [0.1, `_maxAnimScale`]) × 클립(골격에 클립이 없으면 그 시간 그대로).
    `state`는 행동 끝과 쿨다운 둘 다(`_resetAbilityCooldownWhenCastEnd` 1이면 `CastSkill.OnCastFinish`가 능력을 되돌려 행동 끝만), `free`는 쿨다운만.
    버프만 거는 능력(`ActiveBuffAbility`: 쿨다운 = `SetLifeTime`의 버프 수명, 여기 해당 스킬은 즉시형)은 SP만 기다린다.
  - 텍사스 S1(`skcom_charge_cost[3]`)은 프리팹 추출에서 찾음: `CastSkill` sw0 + `ActiveBuffAbility`(`charge_cost` 즉시 버프) → `free`, 간격 = SP뿐.
  - **지속 스킬의 효과가 나는 시점**(2026-11-04, 공식 클라 프리팹·버프 템플릿): 스킬 능력은 클립의 `OnAttack`을 기다리고(`_waitForAttackEvent`), 순차 묶음의 다음 능력은 클립 끝에 시작한다 → 키트 `onStrike`·`onCastEnd`(`skills.js _tickCast`). 대상은 `_selectTargetTiming`대로 고른다(0 = 시전 시작, 1 = 그 순간).
    - 벤델라 S2: 대상 고르기·도발·반격은 `OnAttack` 0.167초(`MaxHpMark`의 ON_SPELL_ON → `vendla_s_2[self]`). 그때부터 `duration`이라 스킬 끝보다 약 0.33초 먼저 끝난다.
    - 블레미샤인 S2: 수면은 `OnAttack` 0.5초(대상은 그 순간), 생명 회복은 클립 끝 1초(모드 S2의 `Body/Heal`, `Switch` 뒤).
    - 위 S2: 피해·이동은 `OnAttack` 0.5초(대상은 그 순간). 위 S3: 화염벽 그림은 시전 시작(`yu_s_3[effect]`, ON_CAST_START), 효과는 클립 끝 1.6초(`Aura`). 제2재능을 아군 전체에 주는 것은 모드 S3의 `Talents/2/GlobalArua`이고, 그 모드는 `CastAnimation`의 `BuffDuringCastingFixed`(`yu_s_3[mode_restart]`)가 끝날 때 켜진다(2026-11-05) → 클립 끝, 기절로 끊기면 그 순간(벽은 잃고 모드는 들어감, 키트 `onCastCut`). 시험: `test/content/yu_s3_mode.test.js`.
    - 리드 더 플레임 섀도우 S2: 불덩이는 `OnAttack` 0.167초(대상은 그 순간), 수명도 그때부터.
    - 치우바이 S2: 대상은 시전 시작, 피해 + 정지 1.2초(`sword_split` `_activeBuffs`)는 `OnAttack` 0.5초. 지속 정지와 끝의 물리 피해는 클립 끝 1.167초의 `switch_mode`에서 온다.
    - 울피아누스 S3: 닻 칸은 시전 시작, 던지기는 `OnAttack` 0.433초, 피해·기절은 닻이 닿을 때(`projectile_chr_ulpia_s3` 초속 15칸, 총구에서 — 자기 칸에 떨어져도 세 차례쯤 난다; 2026-12-11, 전: 그의 칸에서), 【이동】은 닻이 멈출 때 — 닿은 그 틱(`_extraActionEvent` 3 = `ON_PROJECTILE_STOP`), 클립(1초) 안. 2026-11-19까지는 클립 끝이었다(아래 「울피아누스 S3의 【이동】은 반드시 일어난다」 이동 때).
    - 데겐블레허 S3: 마무리 타격은 `Skill_3_End`의 `OnAttack`, 스킬 시간 끝 0.333초 뒤(대상은 그 순간, 스킬 범위). 글래디아 S3: 끝의 捕网은 스킬 시간 끝 0.367k초 뒤(위 「글래디아 S3 끝 `FinalAttack`」의 배율 k).
    - 안 옮김: 필라에 S1(시전 시작에 붙는 `philae_s_1`의 템플릿이 정화·방벽을 낸다), 스펙터 디 언체인드 S1(`_waitForAttackEvent` 0), 유넥티스 S3(옮길 효과 없음). 벨로네·Mon3tr S3은 아래.
    - 기절·빙결·수면은 Skill 상태를 끝낸다(`SkillState.OnTick` → `OnExit` → `BasicSkill.InterruptIfNot` → `Ability.InterruptIfNot`) — SP는 돌려받지 않음. 끊겨도 **스킬은 끝나지 않고 제 시간만큼 켜져 있다**(2026-11-05, 공식 클라에서 확인): `BasicSkill.OnTick`은 능력이 효과 중이 아닐 때 스킬을 끝내고, 순차 묶음은 `get_isAffecting`이 묶음 쿨다운 타이머가 도는 동안 참이다. 그 타이머는 시전 때 시작하고(`CastToTarget` → `ResetCooldown`) 끊겨도 건드리지 않는다(`FinishIfNot`은 `resetCd`일 때만). 길이는 자식 쿨다운의 합, `_useLongestAbilityCooldown`이면 가장 긴 것(`_UpdateCooldownFromSubAbilities`) → 끝나는 시각이 끊김으로 앞당겨지지 않는다(`durationAfterCast`는 끊겨도 클립 끝부터 잼). 끊긴 뒤 무엇이 남는지는 묶음 값이 정한다(`AbilitySequenceGroup.OnCastEnd`).
      - 진행 중 능력도 끊음(`_alsoInterruptCurrentSubAbility` 1, 그 순서가 `_interruptableSubAbilityIndice`에 있음): 아직 안 온 단계는 사라진다. 벤델라 S2·블레미샤인 S2·위 S2는 능력치와 공격(`modsAfterCast`)도 클립 뒤 능력의 것이라 잃고 스킬 시간만 흐른다. 위 S2는 묶음 시간이 가장 긴 능력의 것이라 끊기면 시전부터 `duration` 뒤에 끝난다(`durationFromCastWhenCut`). 위 S3·울피아누스 S3·Mon3tr S3은 능력치를 그대로 두고 뒤 단계만 잃는다(울피아누스·Mon3tr은 먼저 시전되는 `BuffAbility`가 능력치를 준다. 위 S3은 `yu_s_3[switch_mode]`가 스킬 시작부터 붙는다). 울피아누스는 던진 뒤면 잃을 것이 없다: 닻의 피해와 【이동】은 날아가는 투사체의 것이다 [추정·엔진: 끊긴 클립이 날아가는 닻과 그 멈춤 동작을 끊지 않는다고 봄].
      - 진행 중 능력을 안 끊음(`_alsoInterruptCurrentSubAbility` 0, `castCarriesOn`): 리드 더 플레임 섀도우 S2·치우바이 S2·유넥티스 S3. `_DoCast`는 주인 상태를 묻지 않으니 단계가 그대로 온다. 기절이 클립을 끊으면 그 `OnAttack`이 오지 않아, 그 전이었던 타격은 주인의 다음 공격의 `OnAttack`(2026-12-11, `linkcast.js hearStrike`)이나 대기 상한(클립 끝) 중 먼저 오는 때 나간다. 다음 능력도 클립 끝에 시전된다(`_stopMoveNextWhenNotCasting` 0).
      - 묶음 시간 (2026-11-05, 공식 클라에서 확인): `AbilitySequenceGroup.DoSetData`가 자식의 `get_cooldown`을 더해 한 번 정하고(`_updateCooldownAfterSubAbilitiesAttached` 0, 22개 묶음 전부), `_timeMode` 1 묶음은 공속 변화에도 다시 안 정한다. 설정은 붙이기보다 앞이다: `BasicSkill.AssignData`가 능력을 설정하며 `m_owner`를 쓰고, `CastSkill.OnInit`이 그 주인으로 붙인다. 그래서 `_timeMode` 1 자식은 클립 길이가 아니라 프리팹의 `_cooldown`이 더해지고(클립 길이는 `DoAttach`에서야 씀), `ActiveBuffAbility`는 버프의 지속시간이 더해진다(`SetLifeTime`; `durationKey`가 비면 `duration`, `Buff.FetchDuration`). 스킬은 묶음 타이머와 자식의 효과 중 늦은 쪽에 끝나고(`get_isAffecting`), 버프 자식은 시전이 시작된 뒤 제 시간만큼 효과 중이다.
        - 유넥티스 S3·블레미샤인 S2·위 S2·치우바이 S2: 첫 자식 `_cooldown` 0 → 타이머 = 지속시간, 자식이 끝나는 때 = 클립 + 지속시간 → 끝은 클립 + 지속시간. `durationAfterCast` 그대로 맞다.
        - 벤델라 S2 [추정·화면: `MaxHpMark`가 `_timeMode` 0이라 설정 순간의 공격 시간이 더해진다. 1.6초면 타이머 16.6초, 자식은 15.5초에 끝난다. 설정 순간에 공격 시간이 이미 채워져 있는지 안 봤고 공식 화면과 대조하지 못해 15.5초로 둔다]
        - 리드 더 플레임 섀도우 S2 [추정·화면: `Skill_2_FireBall` 프리팹의 `_cooldown`이 20이라 코드대로면 타이머 40초인데, 표의 지속시간은 20초이고 자식은 20.5초에 끝난다. 공식 화면과 대조하지 못해 20.5초로 둔다]
    - 벨로네 S3·Mon3tr S3의 이동은 시전 순간이 아니라 클립 끝이다(2026-11-05, 공식 클라에서 확인): `FlyToTarget`·`Respawn`은 `_waitForAttackEvent` 1이고 클립(`Skill_3_ReStart_Begin` 0.2초·`Skill_3_Begin` 0.667초)에 `OnAttack`이 없으니, 대기는 상한 `m_cachedDuration`에서 끝난다. `_End` 클립을 이어 트는지와 무관하다. 대상은 벨로네는 그 순간(`_selectTargetTiming` 1), Mon3tr은 시전 시작(0). Mon3tr은 끊기면(`_interruptableSubAbilityIndice` 1) 제자리에서 스킬만 흐른다. 유실은 착지부터라 끊기면 없다. 벨로네의 `FlyToTargetSecond`도 같은 클립·대기라 0.2초 뒤 이동한다. 스킬 상태 밖에서 버프가 트는 이 시전(`TriggerAbilityUseSelector` → `CastToTarget` → `StartCastingInternal` → `OnCastStart`)은 다른 능력을 끊지 않고 제 클립만 튼다(2026-11-11, 공식 클라에서 확인). 그 클립이 캐릭터 애니메이션을 차지하므로 진행 중인 주 공격은 제 클립의 `OnAttack`을 못 받고, 상한(`EasyToStartAbility.WaitForNextEvent`의 공격 시간 끝)에서야 친다. 그래서 0.2초 안에 올 타격은 오지 않고, 공격 시간이 0.2초 뒤까지 남았으면 이동이 휘두름을 끊는다(`op-demetr.js startFly`). 그 0.2초 동안 새 공격은 시작할 수 있다. [추정·CN: 이동 노드 `RespawnCharacter`는 CN 전용이라 새 배치처럼 휘두름을 끊는다고 둠]
      - 같은 꼴 훑기(2026-11-17, 공식 클라 프리팹·버프 템플릿에서 확인): 풀 키트의 버프 템플릿에 `TriggerAbility*` 노드가 167개 있고, 그것이 트는 능력 가운데 `_animKey`가 있는 것을 능력 프리팹(캐릭터·스킬·소환물)에서 골랐다. `_castDirectly`(`AbilityStandard.CastDirectly`)도 `StartCastingInternal` → `OnCastStart`를 거쳐 제 클립만 틀고 다른 능력을 끊지 않는다. 휘두름이 기다리는 `OnAttack`은 주인 엔티티의 이벤트 풀로 오므로(`<WaitForNextEvent>d__15`) 다른 능력 클립의 `OnAttack`도 받는다.
        - 체르니 S2 `FinalAttack`(`interval`마다, `pianst_s_2_buff_2`): 모드 `Empty` 전환은 S2 휘두름을 끊지 않는다(`det` 0, 다시 시작한 상태 기계는 새 모드의 공격만 끊음). 그래서 그 휘두름은 `Skill_2_End`의 `OnAttack`(0.533초)과 제 공격 시간 끝 가운데 먼저 오는 때에 친다(`op-pianst.js FINAL_EVENT`). 전에는 제 타격 시각에 쳤다.
        - 켈시 에스페란타 S3 `StartTransporting`(이륙)·`RespawnBorn`(착지)은 능력 옆의 `BuffDuringCastingFixed`가 시전 동안 FORCE_DISARMED를 건다(이륙은 INVINCIBLE도) → 휘두름이 끊기고 공격하지 않는다(rules/diy.md 「켈시 에스페란타 S3 운반 이륙」).
        - 겹칠 공격이 없는 것: 무에나 재능 `AnimAttack`(`mlynar_tr`, 공격하지 않는 Default 모드에서만), 유키 마코토 `Allout_LoopEnd`(공격 없는 `Switch2Normal` 모드), 스와이어 디 엘리건트 위트 S3 끝 `RandomGold`(이 모드에서는 S3가 끝나지 않음), 늑대 무리·유동체·지휘 센터의 `Recharge` 모드 능력, 블레미샤인 S1·S3 치료(클립 없음), 스킬 시작에 트는 것(필라에 S1·스펙터 디 언체인드 S1·벨로네 S3 `FlyToTarget` — 위 `_extraAbilities`).
        - 유동체의 복사(`mlyss_wtrman_s_begin` ON_ENTITY_WILL_OVERLAP → `SwitchToMelee`/`SwitchToRange` 클립 `Change_A`/`Change_B`)는 같은 노드가 먼저 `mlyss_wtrman_during_anim`(FORCE_DISARMED·SKILL_NOT_ACTIVATABLE·DISABLE_COMBAT, 기절·빙결 면역)을 건다. 그 버프는 복사 0.667초 뒤 풀린다(2026-11-18, 공식 클라에서 확인 — 토큰 프리팹과 버프 템플릿): 노드가 트는 `SwitchMeleeBegin`/`SwitchRangeBegin`은 버프 능력(`_waitForCasting` 0, 한 틱)이고 그 버프 `mlyss_wtrman_switch_*_trigger`가 `SwitchToMelee`/`SwitchToRange`를 튼다. 이 능력은 Recharge 모드의 되살림 시전과 같은 클래스(`_timeMode` 2, `_waitForAttackEvent` 0)라 `_preDelay` 0.667초(클립 `Change_A`/`_B` 길이와 같아 배율 1) 뒤 `_activeBuffs` `mlyss_wtrman_switch_melee`/`_range`를 걸고, 그것이 `SwitchStateEnd`를 틀어 `mlyss_wtrman_finish_switch_state`가 `during_anim`을 끝낸다(같은 자리에서 모드도 바꿈). 시뮬: 복사 순간(`tokens.js` 유동체 스킬 `autoTrigger`, 키트 복사와 기본 복사 둘 다) 0.667초 `mlyss:switching`(공격·스킬 막기)을 걸고, 그동안 기절·빙결을 받지 않는다. `during_anim`의 `abnormalAntis` STUNNED·FROZEN은 상태를 누르는 것이 아니라 **푼다**(2026-11-19, 공식 클라에서 확인): 버프를 붙일 때 `BuffContainer.NewBuff`가 `_FilterBuffAbnormalAnti`로 주인의 버프 가운데 이상 플래그가 그 마스크에 걸리는 것(`Buff.CheckAbnormalFlagAnti`)을 모두 끝낸다. 그래서 기절·빙결을 지닌 채 복사하면(복사 `autoTrigger`는 기절 중에도 일어남) 복사 순간 그것이 풀린다 — 시뮬도 같은 자리에서 기절·빙결 상태(상태가 없는 키트 버프면 `stun`·`freeze` 플래그)를 지운다. 같은 0.667초에 유동체 스킬도 끝난다(2026-11-19, 공식 클라에서 확인 — 버프 템플릿과 토큰 스킬 프리팹): `mlyss_wtrman_switch_melee`/`_range`가 맨 먼저 스킬 버프 `mlyss_wtrman_s_begin`을 끝내고(`FinishBuffsById`), 그 ON_BUFF_FINISH의 `InterruptCharacterSkill`이 스킬을 끊는다. 스킬은 데이터의 지속 20초짜리다(`sktok_mlyss_wtrman_*`의 `_buffs` `mlyss_wtrman_s_begin`이 LIMITED·`durationKey` `duration`) — 복사가 없으면 20초에 끝나고, 복사한 유동체가 SP를 다시 채워 시전하면(변신 버프가 있어 복사 없이) 20초 뒤 끝난다. 시뮬: 유동체 스킬은 `duration`(전에는 죽을 때까지 켜진 `toggle`이라 복사 뒤에도 켜진 채 SP 0이었다), 복사 0.667초 뒤 `skill.stop()`. 재발 방지: `test/content/kits_t6.test.js` 「缪尔赛思: the copy switches the 流形 for 0.667 s …」·「… loses it at the copy (mlyss_wtrman_during_anim abnormalAntis)」·「… the copy's switch ends the 流形 skill 0.667 s after the copy …」.
        - 시험: `test/content/op_pianst.test.js`(S2 `FinalAttack` 클립), `test/content/op_kalts2.test.js`(S3 이륙·착지).
    - `moveRedeploy`는 진행 중 휘두름을 없앤다(새 배치와 같음, 위 벨로네·Mon3tr·울피아누스 S3). 클립 끝 틱에는 공격을 시작하지 않는다: 스킬 틱이 공격 뒤라, 옛 칸에서 시작한 휘두름이 끼어들었다.
    - 시점이 옮겨진 피해의 대상 이펙트는 표시 사건 `['castHit', id, part?]`가 붙인다(render: `fxgame.js` `castHit` → `expect`).
  - **즉발·충전 `state` 스킬의 효과가 나는 시점**(2026-11-05, 공식 클라 프리팹): Skill 상태·SP·다음 시전 간격은 시전 순간 그대로이고, 효과만 스킬 능력이 기다리는 프레임에 난다(키트 `onStrike`, `skills.js _instantStrike`·`_tickCast`). 클립의 `OnAttack`이고, 텍사스 S2처럼 `_waitForAttackEvent` 0이면 `_preDelay`(0.5초)다. 대상은 `_selectTargetTiming`대로: 0이면 시전 시작에 골라 두고(`onStart`, `skill.castPick`) 그사이 범위를 벗어나도 맞으며 죽은 대상만 빠진다, 1이면 그 프레임에 고른다.
    - 대상 0: 블레이즈 디 이그나이팅 스파크 S1·인포서 S2(`knock_back`)·노시스 S2·아이린 S2·레온하르트 S2·루멘 S2·메테오라이트 S2·모피어스 S1·포덴코 S2·토스카 S1·불피스폴리아 S2·위디 S3, 쏜즈 더 로드스타 S2의 적(`Mark`; 적이 없으면 칸은 `Token`이 그 프레임에). 대상 1: 나머지(아르케토 S2·데겐블레허 S2·메테오 S2·프라마닉스 더 프레리타 S1·실버애쉬 더 레인프로스트 S2·에이야퍄들라 더 크비트 아스카 S2·토스카 S2·토가와 사키코 S1 등, 값은 각 키트 주석).
    - 시전 시작에 나는 것(`_runActionOnEvent` 2 ON_CAST_START): 플레임테일 S2의 DP(`flamtl_s_2[cost]`)와 회피 버프(`flamtl_s_2`), 탈룰라 S2의 스택과 방어 구간. 텍사스 S2·불피스폴리아 S2의 DP는 ON_SPELL_ON(타격), 실버애쉬 더 레인프로스트 S1의 DP·덱은 ON_SPELL_END(타격 끝)이라 프레임에 난다.
    - 기절·빙결·수면이 그 전에 오면 효과는 사라지고 SP는 돌려받지 않는다(지속 스킬의 끊김과 같음, 스킬 능력이 그룹이 아니라 끊긴다). 화면의 스킬 켜짐(`['skill', id, 0]`)은 프레임까지 유지한다(타격음이 스킬의 것이다, `audio.js`). 프레임 동안 `skill.active`는 참이다(재능이 스킬 중인지 묻는다).
    - 클립을 다른 컴포넌트가 트는 능력(2026-11-07, 공식 클라에서 확인): `_animKey`가 빈 스킬의 클립은 옆의 `ThreePartChannelingAnimation`(`_default`)이나 `ThreePartOneshotAnimation`이 튼다. 클립의 `OnAttack`이 능력의 타격을 부른다. 시작·끝 클립(또는 시작·oneshot)이 능력 시간 안에 함께 줄고, 행동 길이는 능력 시간이다(`hold`). `skill_cast.py`가 클립을 스킨 키 표로 풀어 `cast`에 넣는다. 옮긴 키트 `onStrike`: 클리프하트 S2(`Skill_Start` 0.7·`Skill_End`, 둘 다 키 표 배율 2로 길이·프레임 ÷ 2 — render.md 「적 키 표의 재생 배율」 오퍼레이터), 울피아누스 S1(`Skill_1_Begin` 0.767), 스노우헌터 S2(`Skill_2_Begin` + `Skill_2_Loop` 0.033, 대상은 그 순간), 패신저 S3(`Skill3` 0.267, 대상은 시전 시작), 사리아 S2(`Attack_2`, 대상은 시전 시작). 모스티마 S2는 첫 펄스가 `Skill_Begin` 0.567초, 그 뒤 1초마다. 안 옮김: 로즈몬티스 S3·비즈왁스 S2는 첫 자식 소환 능력의 클립이 없고 쿨다운이 0이라 대기가 없어 지금처럼 바로 나온다. 호시구마 S3은 아래 「채널 공격」.
    - 채널 공격(`ChannelingMeleeAttack`, 2026-11-07, 공식 클라에서 확인, `shared/tier4.js channel`): 호시구마 S3·모스티마 S2의 스킬 능력이다. Skill 상태라 스킬 내내 일반 공격이 없다(모스티마도 전에는 쳤다). 첫 타는 능력이 기다리는 프레임(호시구마 `_preDelay` 0.4초, 모스티마 `Skill_Begin`의 `OnAttack` 0.567초), 그 뒤 `_triggerDelta` 1초마다다. 공격 속도와 상관없다(`DoSetData`·`OnWaitForTriggerDelta`). 타격 직후(`AbilityStandard._DoCast`) 남은 `duration`이 `_postDelayChecker`(호시구마 0.8, 모스티마 1)보다 크면 한 타 더 나간다. 그래서 호시구마는 25초에 25타(0.4초~24.4초)다. 호시구마 선택자는 `_limitTargetNum`이 꺼져 있어 대상 수 제한이 없고(`_maxNum` 1은 안 쓴다) `_selectTargetTiming` 1이라 타마다 범위를 다시 본다. 선택자라서 범위 밖의 저지 적은 맞지 않는다. 피해는 `_atkScale` 1·물리로 일반 공격의 한 번으로 센다(`Battle.forceAttack`). 전에는 공격 간격마다 일반 공격으로 쳤다. 기절·빙결·수면은 능력을 끊고, 능력이 곧 채널이라 효과 중이 아니게 되어 스킬이 그때 끝난다(`Ability.get_isAffecting` = `isCasting`, `BasicSkill.OnTick`; 순차 묶음과 다름). 시험 `test/content/kits_alt_t4.test.js`.
    - 클립을 키로 찾는 법(2026-11-07, 공식 클라에서 확인): 클라는 클립을 키로만 틀고, 스킨의 `SpineAnimator._animations` 키 표가 키를 클립 이름으로 바꾼다(`SpineAnimator.GetAnimationData`). 표에 없는 키는 데이터가 없고 `GetAnimationTime`이 거짓이다. 추출(`attack_timing.py`·`skill_cast.py`)이 이 표로 푼 `clip`을 적는다. 같은 능력 옆의 `UberAnimationEffectEmitter`가 `_sourceAnimKey`로 그 키를 받으면 시전마다 `_replaceGroup`의 한 묶음 `anim`을 대신 튼다(`OnCastStart`) — `attack_timing.py`는 그 첫 묶음을 키 표로 푼 것을 `clip`으로 적는다(2026-11-12, 외드레르 S2 `Attack` → `Skill_2_Loop_A`: 타격 0.7 → 0.767초, `Skill_2_Loop_B`와 길이·타격이 같음; 화면은 이미 그 클립 — rules/fx.md 「외드레르 S2 클립」, `test/sim/attack-clip-view.test.js`가 선발이 되며 잡음).
    - 안 옮김(이미 맞음): 첸 더 던스트릭 S2(공격 없고 사라지는 동작이 키트에 있음), 지마 더 레이징 타이드 S3(망치 프레임을 키트가 셈). 아이린 S3 첫 타는 `Skill_3_Start`의 `OnAttack` 0.133초로 옮김.
  - 데이터에 `cast`가 없는 스킬(클라 프리팹을 못 읽은 것)은 옛 규칙(틱 시전 뒤 공격 간격 한 번)을 쓴다.
  - 범위 밖: `spec.attack`이 있는 `CastSkill` sw1 4개(솔방울 S1·첼로 S1·머드락 S2·님프 S2)는 지금처럼 「다음 공격에 스킬 공격」.
  - **옛 동작**(2026-10-09 upstream #298 이식, [ASSUMED]): 모든 공격 없는 즉발이 틱 시전 뒤 `nextCastAt = now + 공격 간격`, 시전은 공격이 아니고 공격 리듬은
    그대로. 되돌리려면 `skills.js _paceInstant`에서 `this.cast` 갈래를 빼고(`!c` 갈래만), `_replacesAttack`이 false를 돌려주게 한다.
  - 테스트: `test/sim/instant-cast.test.js`(세 부류 + 실제 경기 경로 引星棘刺 S2), `test/content/bonds_addon.test.js` #298(迅捷 + 引星棘刺 S1 = 매 공격이 투척).

### 충전 스킬의 SP (2026-11-30, 공식 클라에서 확인)
- **규칙**: 충전(蓄力, `maxChargeTime` 2) 스킬 가운데 시작 버프가 `ClearCharacterSp`를 조건 없이 두는 스킬은 시전할 때마다 **충전과 SP를
  전부** 비운다 — 카넬리안(char_426_billro) S1·S2·S3의 `billro_talent_enhance_judge`, 노시스(char_206_gnosis) S2의
  `gnosis_s_2_enhance_judge`, 루멘(char_4042_lumen) S2의 `lumen_s_2_enhance_judge`, 페넌스(char_4065_judge) S1의
  `judge_s_1_enhance_checker`(스킬 프리팹 루트 `_buffs`, ON_BUFF_START: 충전 판정 IfElse 다음 `ClearCharacterSp`). 충전 시전은 2배를 다
  쓰고, 1칸 시전도 다음 칸으로 모으던 SP까지 0이 된다. 다른 충전 스킬은 그대로 한 칸씩 쓴다.
- **구현**: `tools/local-extract/skill_cast.py clears_sp` → `local-skill-cast.json` `spClear` 1 → `tools/build-data.mjs skillCast`
  `cast.spClear`(조건 안의 `ClearCharacterSp`는 읽기 전엔 생성이 멈춤) → `server/sim/skills.js _spend`. 「충전을 다 모아 쓴 시전」은
  시전 직전 충전 수 `skill.castCharges >= maxCharges`로 본다(키트 카넬리안·노시스·루멘·페넌스).
- **옛 동작**: 엔진이 한 칸만 써서 충전 시전 뒤 한 칸이 남았다 — 카넬리안은 충전 스킬이 끝나는 틱에 그 칸으로 일반 시전을 곧바로 다시
  했고(제보 「S2가 SP를 2배까지 채우지 않았는데 발동」), 노시스 S2는 약 2.2초 뒤 한 번 더, 루멘 S2는 남은 SP로 다음 시전이 빨랐다.
  페넌스 키트만 손으로 비우고 있었다(그 코드는 데이터로 옮김).
- **비비아나(char_4098_vvana) S1 — 충전 시전만 비움 (2026-12-10, 공식 클라에서 확인)**: `ClearCharacterSp`는 모드 버프 `vvana_s_1[mode]`의
  `ON_SKILL_START`에 있고(조건 없음), 그 버프는 스킬의 덤 능력(`_extraAbilities`)인 토글 `ToggleablePassiveBuffAbility` +
  `SpRatioToggleChecker`(비율 1~1, `_unmanagedBuffsWhenToggleOn`)가 SP가 최대(충전 둘)가 되는 순간에만 건다. 그래서 충전 시전은 SP를 다
  비우고, 버프가 없는 보통 시전은 `spCost` 한 칸만 쓰며 모으던 SP가 남는다 — 시전마다가 아니므로 `cast.spClear`가 아니라 키트
  (`op-vvana.js` `s1Charged`)가 비운다. 토글은 SP가 줄어 꺼져도 버프를 걷지 않고(모드는 다음 스킬 끝 `ON_SKILL_FINISH`까지), 이미 켜진
  토글은 버프를 다시 걸지 않는다: 시전 도중에 SP가 가득 차면 그 시전의 끝이 모드를 걷고, SP가 가득이어도 모드가 없어 다음 시전은
  보통 시전(2타, 한 칸)이며, SP가 최대에서 내려갔다 다시 차야 모드가 돌아온다(이전: 다음 틱에 곧바로 다시 켜짐). 덤 능력은 배치 때 한 번
  붙고 모드 전환에 떼이지 않는다. 테스트 `test/content/op_vvana.test.js` 「S1 蓄力 mode comes only as the SP fills…」.
- 재발 방지: 원인 제거 — `skill_cast.py clears_sp`가 프리팹에서 읽음; 키트의 충전 판정은 `test/sim/charge-sp-clear.test.js`.

### 다른 시즌 기물의 키트 스킬 (2026-12-02, 관리자 제보)
- **규칙**: 키트의 스킬 사양은 스킬 id로만 찾는다 — 맹약 기물 오퍼레이터의 키트(`kits/ops/op-*.js`)도 기본 스킬 사양을 `skills[그 스킬 id]`에
  두고, 어느 시즌에서든 그 스킬에만 쓴다. 같은 오퍼레이터의 스킬 로직은 시즌마다 같다(관리자 제보 「기물의 스킬 로직은 어느
  시즌에서든지 동일해야」). 어느 스킬이 기본인지는 시즌 정보(자료의 기물), 스킬 사양은 오퍼레이터 정보다(관리자 결정 2026-12-02).
- **구현**: `content/index.js selectSkillSpec`은 `kit.skills[고른 스킬 id]`, 없으면 범용 사양. 키트의 `skill` 칸(「지금 기물의 기본
  스킬」용)은 없다 — 선발·보충·시즌 키트는 처음부터 `skills`만 썼고, 기물 키트 128개는 임시 표(`kits/home-skills.js`, 맹약 기본
  스킬)대로 `skills[스킬 id]`로 옮기며 표와 그 생성기를 지웠다(두 시즌의 모든 기물 × 스킬에서 사양이 그대로인 것을 대조, golden 불변).
- **옛 동작**: `skill`을 「지금 기물의 기본 스킬」에 붙여, 규정이 다른 기본 스킬의 기물로 내는 오퍼레이터는 맹약 기본 스킬을 고르면
  범용 사양으로 돌았다 — 카넬리안(char_426_billro, 규정 `chess_char_3_02_a`, 기본 S3)의 S2 「모래속박 족쇄」가 범용 사양의
  `attack@root`로 충전과 상관없이 매 공격 속박했고 키트의 정지도 겹쳐 걸렸다. 같은 꼴: 에스텔 S2·스펙터 S2·그라벨 S2·스와이어 S2·
  스카디 S3·파투스 S3·사리아 S2·시 S1·실버애쉬 더 레인프로스트 S2·마운틴 S2.
- 옛 동작(같은 id의 숨은 쌍둥이): 규정 님프(char_4146_nymph, `chess_char_6_10_a`)는 맹약의 숨은 쌍둥이와 id가 같아 S2만 쓴 그 키트로
  싸워 S1 「디얄 일격」·S3이 범용 사양으로 돌았다 — 아래 「나머지 넷」에서 그 키트를 지워 고침.
- **키트는 오퍼레이터당 하나 — 숨은 쌍둥이 넷을 합침 (2026-12-02, 관리자 결정 2026-12-02)**: 와파린(char_171_bldsk)·시빌라이트 에테르나
  (char_4134_cetsyr)·정예 가비알(char_1026_gvial2)·예라그(char_4013_kjera)는 맹약의 숨은 기물(지난 반기 기물 `chess_char_5_04`·`5_09`·
  `5_18`·`4_03`)마다 키트 파일이 따로 있었다. 그 파일을 지우고 보이는 기물의 키트(`4_26`·`4_25`·`4_23`·`3_20`) 하나로 모두 싸운다 —
  숨은 기물도 같은 charId 키로 그 오퍼레이터의 키트를 찾는다(`content/index.js kitOf`). 두 벌이 달랐던 곳은 하나씩 정했다.
  - 와파린 S1 「긴급 붕대」의 더 회복: 따로인 치료(공식 버프 템플릿 `bldsk_s_1`의 `ON_BUFF_START` → `HealViaMaxHpRatio`) — 보이는 키트.
    재능의 「범위 안에서 쓰러진 적」은 몸이 사거리에 닿는지(공식 `BldskTalent_1`이 `PhysicsRange.CheckTargetIn`을 부름) — 보이는 키트.
  - 시빌라이트 에테르나 재능 「지난 날의 먼지」 미진: 그녀 둘레를 도는 미진 셋이 지나가며 닿는 오퍼레이터에게 붙는다(PRTS 备注: 고르게
    퍼져 반시계로 돎, 궤도 반지름 1.15·각속도 30°/s, 미진 하나의 충돌 반지름 0.4, 미진 효과를 받는 중인 오퍼레이터와는 부딪히지 않음,
    다시 생기는 시간은 미진마다 따로) — 숨은 키트의 궤도 계산을 보이는 키트에 옮김(전에는 그녀에게서 1.15칸 안의 오퍼레이터가 곧바로
    받아 대각선 이웃(1.41칸)이 못 받았다). 궤도의 0°는 그녀가 보는 쪽 [추정·화면: 시작 각도는 공식 녹화로만 정해짐]. 다시 배치되면 미진이 모두
    있음(재능이 새로 붙음). S2에서 적을 치는 미진은 그대로(반경 판정, 키트 주석의 추정 표시 그대로).
    재능 「마왕의 잔향」: 그녀가 필드에 있을 때만(PRTS 각주 「上阵时」 = 「在场时」), 한 플레이어의 시빌라이트 에테르나가 둘이어도 한 번
    — 숨은 키트대로(보이는 키트는 필드 밖에서도, 둘이면 두 번 깎았다). 공식 클라에서 확인(2026-12-03): 재능은 캐릭터 프리팹의
    GlobalAuraAbility로, 함정 빼고 모든 아군 유닛에 버프 `cetsyr_t_2[damage_resistance]`(템플릿 filtertag[reduce_damage],
    overrideType DEFAULT, disableOverride·independentCharacterSource 없음, 그녀가 떠나면 뗌)를 건다. 둘이면 둘 다 자기 버프를 걸지만
    같은 키의 덮어쓰기 그룹 하나에 들어 큐의 첫 버프만 켜지고, 피해를 받을 때의 버프 처리(BuffContainer.OnTakeDamage)는 꺼진 버프를
    건너뛴다 → 한 번만 깎고, 하나가 떠나도 남은 쪽 것이 켜져 계속 깎는다. 재발 방지: test/content/kits_t4.test.js 「魔王 魔王残响」. S3 고무(鼓舞)는 용어 정의(ba.inspire 「同类属性取最高」)를 따르는 보이는 키트,
    HP 나눔 대상은 두 키트가 같다(`alliesInGrid`가 장치를 뺌).
  - 정예 가비알 모듈 CEN-X 「막힌 적을 공격할 때 공격력 110%」: 누가 막든(보이는 키트는 그녀가 막은 적만) — 유령상어 CEN-X
    키트(`chess_char_2_07`)와 같다. 공식 클라에서 확인(2026-12-03): 모듈 부품 프리팹 `gvial2_equip_1_1~3_p1`(`[uc]equips`)이
    버프 `gvial2_trait[e_002]`를 템플릿 `attacker_trait[e_002]`(유령상어 `ghost_trait[e_002]`와 같은 템플릿)로 그녀에게 붙이고, 그
    템플릿은 피해 계산(ON_CALCULATE_DAMAGE)에서 대상의 `CheckBlocked`(`_checkBlockedBySource`·`_checkBlockedBySourceToken` 거짓)
    뒤 `AtkScaleUp atk_scale` — 누가 막았는지 보지 않는다. 공격이 아닌 피해(장비의 추가 피해)에도 걸린다(S3 출혈은 자기 HP 감소). 재발 방지:
    test/content/kits_t5.test.js 「elite modules: … ×1.1 vs blocked (号角/百炼嘉维尔)」(다른 오퍼레이터가 막은 적에도 ×1.1).
  - 예라그 S2 「마음 가는 대로」의 풀린 드론: 대상마다의 특성 상승을 이어받는 보이는 키트(숨은 키트는 드론마다 처음 배율로 다시
    시작했다 — 둘 다 근거 없는 모델이라 하나를 남김, 키트 주석의 추정 표시 그대로).
  - 나머지 차이(재능 갱신 주기, 효과 이벤트 이름)는 게임 규칙이 아니라 보이는 키트를 남김.
  재발 방지: `test/seasons.test.js` 「kits: another season's chess id…」(숨은 기물 넷이 그 오퍼레이터의 키트 하나로), 미진 궤도는
  `test/content/kits_t5.test.js` 「魔王 S3 …」(왼쪽 이웃은 1초엔 아직, 대각선 이웃도 궤도 위, 두 칸은 밖).
- **나머지 넷 (2026-12-02, 관리자 결정 2026-12-02)**: 틴맨(char_4151_tinman)·레코드키퍼(char_4196_reckpr)·프틸롭시스
  (char_128_plosis)·님프(char_4146_nymph)의 숨은 기물 키트(`chess_char_1_16`·`4_15`·`5_16`·`6_10`)를 지우고 보이는 기물의 키트
  (`2_19`·`5_23`·`4_21`·`5_22`) 하나로 싸운다. 숨은 키트는 기본 S2만 썼다 — 이제 숨은 기물과 규정 님프·규정 틴맨도 S1(·님프 S3)을 키트
  사양으로 돈다. 두 벌이 달랐던 곳:
  - 틴맨: 숨은 키트가 곧 공용 S2·재능이었음(`tinmanKit`을 보이는 키트 파일로 옮김), 차이 없음.
  - 레코드키퍼 S2 「약간의 요령」의 보호 버프: 대상마다 하나, 나중에 치료한 레코드키퍼 것이 덮고 그 출처가 회복(공식 `reckpr_02[heal_listener]`가
    출처를 안 보고 `reckpr_02[listener]`를 끝낸 뒤 새로 검, 최대 1층, `FixedValueHeal`의 출처 = 버프 출처) — 보이는 키트(숨은 키트는 레코드키퍼마다
    따로 걸어 둘이 겹쳤고 렌더 `reckpr:guard` 키와도 안 맞았다). 회복은 원소 손상에 안 걸림(원소 손상은 ON_TAKE_DAMAGE를 안 돎, diy.md
    리 S2 항목) — 보이는 키트. 받는 대상과 회복하는 타격(2026-12-03, 공식 템플릿): `reckpr_02[heal_listener]`는 `IsHeal` 말고 거르는 노드가
    없어 그녀가 치료한 단위 모두(소환물도 — 설명의 「干员」은 템플릿의 거르기가 아님)가 받고, `reckpr_02[listener]` ON_TAKE_DAMAGE →
    `FixedValueHeal`에도 피해 거르기가 없어 보호막이 다 막은 타격(엔진 `damaged` 0)·회피된 타격·무적에 맞은 타격(엔진 `voidHit`, 공식
    클라는 취소된 피해에도 ON_TAKE_DAMAGE를 돎 — diy.md 리 S2 항목)에도 회복한다. 예전 키트는 오퍼레이터만·HP가 준 타격만이었다. 유실은
    안 걸림. 재발 방지: `test/content/kits_t5.test.js` 「录武官 S2 …」. 재능 「배움의 완성」: 확률 1이면 난수를 안 씀(`Dice`는 공식 엔진의 난수, 표의 `prob` 1), 공속 버프는 1층 연장
    (`reckpr_t_1[cnt]` EXTEND·최대 1층) — 두 키트 결과 같음, 보이는 키트. 숨은 키트의 S2 시작 `knack` 섬광(우리 범용 효과)은 없앰.
  - 프틸롭시스 재능 「스킬 아우라」: 오퍼레이터만, 같은 효과는 가장 높은 값 하나 → 「키트의 범위 오라」의 필드 전체의 오라.
    모듈 사거리·S2 공격 간격은 두 키트가 같은 자료를 읽음.
  - 님프: 보이는 키트에 6단계 정예의 모듈 「마음의 소리」 3단계 재능을 옮김 — 재능 2 「마음을 엿보는 열쇠」가 「全场」(필드 어디의 凋亡 폭발이든)이고 10층부터
    공속 +12(`stack_cnt_check`; 공식 `nymph_e_002_t_2`: `FilterByBuffStackCount` GE → 공속 버프, 효과도 그 층에서). 재능 1 「실혼」·S2의 凋亡
    부가·모듈 「원소 폭발 중인 적에 피해 110%」는 보이는 키트(모듈 `nymph_e_002_tr[dmg_up]`은 ON_OUTPUT_DAMAGE라 원소 손상 게이지엔 안 걸림 —
    숨은 키트는 게이지에도 곱했다; 凋亡 부가는 마지막 일격의 시체엔 없음).
  - 님프 재능 1 「실혼」의 틱 (2026-12-03, 공식 템플릿): 공격이 그녀의 지속 피해가 없는 적에 닿으면 `nymph_t_1`(ON_BEFORE_TARGET_APPLY_MODIFIER,
    모든 공격)이 `nymph_t_1[listener]`를 남기고, 그것이 0.1초 뒤 한 번 돌아 그 적이 凋亡 폭발 중이고 아직 지속 피해가 없으면
    `nymph_t_1[ep_damage]`를 건다 — `waitFirstTriggerInterval` 거짓이라 걸리자마자 첫 틱, 그 뒤 주기마다. 주기는 템플릿의 1.0초,
    6단계 정예의 모듈 PRI-Y(`uniequip_003_nymph`) 3단계에서는 `nymph_e_003_t_1`의 bb `nymph_t_1[ep_damage].interval` 0.7(「每0.7秒」;
    CreateBuff의 `stripBlackboardParamsWithBuffKey`가 접두를 떼어 그 버프의 `interval`로 — `Buff.Reset`이 bb `interval`을 읽음).
    S2 「공포의 폭파」는 `nymph_s_2`가 맞은 적이 폭발 중이면 곧바로 0.85 배율의 같은 버프를 건다(스킬 bb에 `interval`이 없어 1.0초,
    첫 틱 곧바로). 예전 키트는 맞은 순간 폭발을 보고 1초 뒤 첫 틱, 주기는 늘 1초였다.
    재발 방지: `test/content/kits_t6.test.js` 「妮芙 (tier 6 elite): 失魂 ticks 0.1 s after the hit…」.
  - 님프 재능 1 「실혼」의 끝과 S2의 덮어쓰기 (2026-12-03, 공식 클라에서 확인): `nymph_t_1[ep_damage]`는 ON_BUFF_START에
    `AttachAsDerivedBuffById`(`nymph_t_1`, `_finishDerivedBuffIfParentFinish` 참)로 그녀의 재능 버프에 파생으로 붙고(S2가 건 것도 같은
    템플릿), 유닛이 끝나면(쓰러짐·퇴각) `BuffContainer.OnOwnerFinish`가 그 버프들을 끝내며 `Buff.OnFinish`가 파생 버프를 끝낸다 —
    지속 피해는 그녀가 필드를 떠나는 순간 끝난다(키트: `death` 훅이 적들의 그 버프를 뗌, 틱에서도 확인). 예전 키트는 폭발이 끝날
    때까지 돌았다. S2의 버프가 재능 버프가 있는 적에 걸리면: 템플릿이 `overrideType` DEFAULT·`maxStackCnt` 1·`independentCharacterSource`
    (그녀마다 한 묶음)라 둘 다 묶음에 들고 `priorityBBKeys` `element_atk_scale`로 줄 서며(`Buff.CompareTo`: 우선순위 높은 것이 앞, 같으면
    먼저 붙은 것), 켜지는 것은 맨 앞 하나이고 트리거는 켜진 버프만 돈다 — 배율이 높은 S2의 것은 자기 타이머로 곧바로 첫 틱, 그 뒤 자기
    주기(1.0초); 재능 버프는 꺼진 채 이펙트를 들고 폭발 끝까지 남는다. 배율이 같거나 낮으면 아무것도 안 바뀐다. 키트는 기록 하나를 새
    버프로 바꾸고 옛 기록의 이펙트를 이어받는다. 예전 키트는 배율·주기만 제자리에서 바꿔 옛 박자로
    틱했다. 재발 방지: `test/content/kits_t6.test.js` 「妮芙 (tier 6): 失魂 DoT ends when she leaves the field…」·「妮芙 (tier 6): S2 over a
    running 失魂 DoT starts its own…」.
  - 님프 재능 1 「실혼」의 이펙트 (2026-12-03, 공식 템플릿): `nymph_talent_buff_01`은 재능 경로 `nymph_t_1[listener]`의 `CreateBuff`
    `overrideEffectKey`라 그 버프의 이펙트다 — 버프가 끝날 때(폭발 끝·그녀가 떠남: `Entity.OnBuffFinish` → `RemoveBuffEffect`) 같이 꺼진다.
    S2 「공포의 폭파」가 지속 피해가 없던 적에 먼저 건 버프는 이펙트가 없고(`nymph_s_2`의 `CreateBuff`에 `overrideEffectKey` 없음·템플릿
    `effectKey` 빔), 그 뒤 재능 경로는 `CheckContainsBuff`로 아무것도 안 건다. 키트: 재능 경로의 기록만 `visible`(그리기 `fxstatus.js`
    KEY_FX 'nymph:soul'), S2가 덮을 때는 옛 기록의 것을 이어받음. 예전 키트는 효과 사건 'soul'을 수명 = 폭발 남은 시간으로 한 번 내
    버프와 따로 놀았고(그녀가 떠나도 남음), S2가 먼저 건 버프에도 냈다. 재발 방지: `test/content/kits_t6.test.js` 「妮芙 (tier 6): an S2 hit
    on a burst target without 失魂…」·「…ends when she leaves the field…」(상태 켜짐·꺼짐).
  재발 방지: `test/seasons.test.js` 「kits: another season's chess id…」(`ONE_KIT`에 넷을 더함), `test/sim/kit-home-skill.test.js`(예외 목록
  `OTHER_CAUSE`가 비었음 — 규정 님프 S1·S3도 키트 사양).
- 재발 방지: 원인 제거 — 키트 계약에 「기본 스킬」 칸이 없음(`selectSkillSpec`이 `skills[스킬 id]`만 읽음); 두 시즌이 같은 스킬에 같은 종류의 사양을 주는지는 `test/sim/kit-home-skill.test.js`.
- **경계 감사 (2026-12-03, 관리자 결정 2026-12-02 — 시즌 정보는 자료와 시즌 모듈에만, 한 사실은 한 곳에)**:
  - 키트 안: 기물 id·시즌 id·`battle.season`·단계로 갈리는 코드는 없다(기물 id는 머리 주석에만). 정예(`isGolden`)를 보던 곳은 모듈
    자료를 본다 — 스즈란(char_358_lisa) 모듈 SP는 모듈 재능(−1)이 있을 때, 언더플로우(char_4137_udflow)·리스캄(char_107_liskam)의
    모듈 간파는 `moduleOn`, 「攻击范围扩大」 모듈의 사거리는 카드·보드(`shared/loadoutRecord.js attackRangeGrid`)와 키트 셋
    (`kits/shared/tier4.js applyModuleRange`·`tier5.js moduleRangeUp`·나이팅게일 `op-cgbird.js`)이 따로 적던 규칙을
    `shared/loadoutRecord.js moduleRangeUp`·`moduleRangeGrid` 하나로. 모듈이 켜진 기록은 자료·대역·선발 모두 정예뿐이라(일반 기물
    기록에는 `modules`가 없음) 동작은 같다(golden 불변). 쏜즈 더 로드스타(char_1039_thorn2) 모듈 SP 오라도 `isGolden` 없이 모듈 재능(−1)의
    `sp_recovery_per_sec`만 본다(모듈 재능은 모듈이 켜진 정예에만 있어 동작 같음, golden 불변; `test/content/kits_t5.test.js`·`kits_alt_t5.test.js` 「module "none"」).
  - 키트 밖에 적힌 오퍼레이터 정보: 그레이(char_253_greyy)의 스플래시 반경 1.0(PRTS 溅射半径一览 특수, `professions.js` 扩散术师 갈래의
    charId 분기) → 그의 키트 `trait.splashRadius`. 시(夕 char_2015_dusk) 소환(`content/tokens.js` 일반 키트 갈래)은 기물 id
    `chess_char_5_12`로 거르지 않고 소환물 목록(`toks.includes(TOKEN_IDS.duskDragon)`)만으로 정함, 왕(char_2027_wang) 키트 `stoneLimits`는
    棋子 변형을 따로 찾지 않고 `tokens.js ownVariant`(내보냄)를 읽음(왕 棋子의 `bySkill`에는 stats가 없고 `byModule.stats`는 다 찬 표라 결과 같음, golden 불변).
    시즌마다의 관리자 干员调配 기본 선택(`shared/protocol.js`의 두 시즌 한 표 `LOADOUT_DEFAULT_DEVIATIONS`)은 시즌 자료로 옮김(2026-12-03:
    `tools/build-data.mjs LOADOUT_DEFAULTS` → 기록의 `loadoutDefault`, `ui.md` 「오퍼레이터 구성 기본 스킬·모듈」). `public/js/audio.js`의
    효과 사건 + charId → 소리 키 분기는 키트가 사건에 키를 싣는 꼴로 옮기는 중(`audio.md` 「키트가 사건에 싣는 소리 키」 — 옮긴 것·남은 것).
  - 자리가 맞아 옮기지 않음: `garrisons/prep/shared.js rowCondition`의 프틸롭시스 복사 예외(시즌 모듈 안, upstream 이식),
    `render/fxgame.js`의 오퍼레이터별 이펙트 재생기(그리기 — 키트에 같은 정보가 없음), `tokens.js`의 소환물 키트·표(소환물의 집).
  - 재발 방지: 원인 제거 — 모듈 사거리는 `moduleRangeGrid` 하나를 카드와 전투가 읽음; 그레이 반경은
    `test/sim/feedback1-followups.test.js` 「PRTS 溅射半径一览」(전투가 준 프로필); 시·왕은 원인 제거(기물 id 거름 삭제, 변형 찾기는 `ownVariant` 하나).

### 보스 포털 (결정 3)
- **규칙**: APPEAR가 없는 네 경로(act1autochess_h07_02 #4, act1autochess_h08_02 #5·#9, act2autochess_h07_05 #6)는 데이터 그대로 —
  DISAPPEAR → WAIT 3 → MOVE … 를 숨은 채로 가고, 경로 끝은 다른 경로 끝과 같다(누수). 숨은 적에는 우리 `portalPickup`(입구 끝 → 출구 3 s)도 적용하지 않는다.
  근거: 공식 클라에 위수 협의 포털 클래스가 없고(경로는 레벨 데이터의 체크포인트 형만으로 움직임) 그 네 경로의 레벨 파일에 APPEAR_AT_POS가 없다.
- **옛 동작**(upstream PR #337, 2026-10-09 이식): `simdata.js normalizeRoute`의 `portalAppear`가 DISAPPEAR(→WAIT) 다음 MOVE 앞에 그 MOVE 목표([5,10])로
  APPEAR를 넣었다(upstream 제보 「进传送门后被判定进蓝门，全程隐身」). 되돌리려면 그 함수(git 이력의 `portalAppear`)를 `normalizeRoute`의 두 반환 앞에
  다시 부르고 `ai.js portalPickup`의 `if (e.hidden) return false;`를 뺀다. 테스트: `test/sim/portal-appear.test.js`.

### 자작 원소 `necrosis` 삭제 (결정 4)
- 엔진이 만든 다섯 번째 원소(12 s 진실 100/s, ATK −20 %)는 공식에 없다(클라 `Torappu.ElementType` = SANITY·WATER·FIRE·DARK; 괴사 = `apoptosis`) — 거는 데이터·콘텐츠도
  없어 지웠다: `constants.js ELEMENTS`·`ELEMENT_ORDER`·`ELEMENT.necrosis`, `damage.js` 폭발 갈래, `buffs.js necrosisBurst`, 유닛 게이지, 원소 합계(锡人 凋敝魂灵 태그,
  哈洛德·纯烬艾雅法拉 합계), 렌더 막대 색·아이콘·링·피해 숫자 종류. 렌더 아이콘 아틀라스 키 `necrosis`(凋亡 아이콘 이름)는 그대로.

### 저항 대상 (결정 4 조사)
- **규칙**: 抵抗이 줄이는 상태 = 晕眩·冻结·寒冷·恐惧·诱导(`buffs.js RESIST_STATUSES`). 공식 클라 `Buff._InitIsStatusResistable`: 버프마다
  `statusResistable` NO/YES/AUTOMATIC, AUTOMATIC은 이상 플래그가 STUNNED·FROZEN·DOZE·ATTRACTED이면 저항 — 우리 풀 스킬 프리팹 버프 586개가 모두 AUTOMATIC.
  DB 상태(`loadFromDB`)는 공식 클라 버프 표의 행(2026-10-31 공식 클라에서 확인 — 이상 플래그는 `attributes.abnormalFlags`만 버프의 플래그 마스크로
  가고, `abnormalCombos`는 따로 콤보 마스크로 가서 AUTOMATIC 판정에 안 쓰인다): 한랭(寒冷, `c2e_cold`·`e2c_cold`)·공포(恐惧, `fear`) YES → 저항,
  기절(晕眩, `stun` STUNNED)·동결(冻结, `c2e_freeze[holder]`·`e2c_freeze` FROZEN) AUTOMATIC → 저항; 수면(沉睡, `sleep` — 플래그 없이 콤보 SLEEPING),
  정지(停顿, `sluggish` — 이동 속도 수정치뿐), 전율(战栗, `disarmed_combat` DISARMED_COMBAT), 침묵(沉默, `silence`), 마비(麻痹, `palsy[stack]`·`palsying`)는
  AUTOMATIC인데 그 넷이 아니라 저항 안 됨 — PRTS 「可抵抗状态」와 같다. 浮空·束缚·缴械·减速·缚地는
  플래그 없는 AUTOMATIC(데이터)이라 저항 안 됨. 티티 小睡(DOZE, 아군)는 키트의 `addBuff`라 저항 경로 밖(그대로).
- 감쇠: `Buff._PreprocessDeltaTime` = dt ÷ max(0.001, 1 − 저항) → 걸 때 지속 × max(0.001, 1 − 저항)과 같다(저항이 도중에 바뀌면 다름 — 작은 차이,
  그대로). `resistOf` 상한 0.95는 그대로 [ASSUMED].
- **옛 동작**: 14개(위 + 沉睡·战栗·浮空·束缚·沉默·缴械·停顿·减速·缚地) [ASSUMED 「키트가 주는 抵抗을 따름」]. 되돌리려면 그 Set에 다시 넣는다.

### 麻痹震颤 (결정 4 조사)
- **규칙**: 麻痹로 공격이 끊긴 적은 모두(막힘·근접·원거리·「不停止移动」) `PALSY_STOP` 0.5 s 동안 움직이지 않고 새 공격을 시작하지 않는다(`ai.js` `palsyUntil`·
  `atkStandUntil`); 기절·빙결·수면·浮空이 오면 끝. 공식 클라 `Enemy.OnTriggerPalsy` → `Enemy.States.PalsyState.OnTick`(`palsying` 버프가
  있는 동안 머묾). 0.5 s = 클라 버프 표(`dyn/gamedata/buff_table*.bytes`)의 `palsying` 행 blackboard `duration` 0.5(2026-10-31 공식 클라에서 확인; PRTS
  术语释义 麻痹 「进入0.5秒的麻痹震颤状态」과 같음; 이전엔 PRTS 근거의 추정). `_PlayShaking`의 5 s는 흔들림 연출 길이일 뿐.
- **옛 동작**: 막히지 않은 원거리 적만 `ATTACK_PAUSE` 0.35 s 섬. 되돌리려면 `ai.js enemyAttack`의 麻痹 갈래 두 줄을 옛 `atkStandUntil` 식으로.
- 미구현: PRTS 「或开始动作2秒时被打断」(선딜 2 s 넘는 공격의 2 s 시점 끊김).

### 战栗 면역 (2026-10-15)
- **규칙**: 战栗(`tremble`)은 적 데이터의 战栗 면역(`disarmedCombatImmune` → enemies.json `otherImmunities` 'disarmedCombat')이 막는다. 클라 버프
  템플릿이 战栗을 걸기 전에 `CheckAbnormalImmune(DISARMED_COMBAT)`로 거른다(예: `enemy_vtmstr_equip_B_attack_disarm[char]`). 대상: 折桠 S1·战栗维式重锤·
  冲击式施术单元(알리스테어 장비를 든 오퍼레이터).
- **옛 동작**(upstream부터): 恐惧 면역(`feared`)이 막았다 → 恐惧만 면역인 7종(假想敌：胄 ×2·管 ×2·弦·阿利斯泰尔·乌顶巨角卢鲁 `enemy_10144_xdelk_2`)이 战栗도 막았고, 战栗만 면역인
  愧悔魂灵圣杯는 걸렸다. 그중 胄·管·阿利斯泰尔은 자박·저지 불가라 战栗(저지당했을 때만 공격 못 함)이 걸려도 효과가 없다.

### 괴사 손상의 SP 감소와 지속형 스킬 (결정 4 조사, 동작 그대로)
- 공식 클라 `Entity.DoApplyModifier`의 SP 갈래: `SP_MODIFY_STOPPED`면 거부, `spRecoverStopped`(지속형 스킬 중 주인 플래그)는 **증가만** 막는다 →
  감소는 지속 중에도 들어가지만 깎이는 것은 남은 SP뿐이고 지속 시간은 능력 타이머라 줄지 않는다. 1회 충전 지속형은 시전 때 SP가 0이라 결과가 같다 —
  `damage.js`의 「지속 중엔 건너뜀」은 그대로(차이: 충전 2회 이상 지속형의 남은 충전, 스와이어 디 엘리건트 위트 스킬 중 `SP_MODIFY_STOPPED` — 미구현).


## 최종 공세·히든 코어 보스 패턴 (2026-10-14, 공식 클라 대조)

근거: 공식 클라(EN 2026-10-14 판)의 적 프리팹·투사체 프리팹·버프 템플릿과 그 판의 공식 클라.

### 假想敌：铳 공속 스택 (`kitGun`)
- **규칙**: 공격할 때마다, 대상이 마지막 대상과 다르면 스택을 비우고, 그다음 **항상** 1스택(+`2.attack_speed` 80, 최대 `2.max_stack_cnt` 5)을 더한다 →
  새 대상 첫 공격 뒤 공속 80, 같은 대상 n번째 공격 뒤 n스택. 공속 하한 20은 첫 공격 전에만 보인다. 공식 클라 `BrownbTalent_1.Apply`: 마지막
  대상과 다르면 `OverrideGroup.Clear` 뒤 대상 갱신, 이어서 무조건 `Entity.AddBuff(_stackBuff)`(프리팹 `Talents/2`, ATTACK_SPEED).
- 쿨다운 (2026-10-15): 스택은 공격이 대상에 시전되는 순간(`BrownbTalent_1.Apply`는 공격 어빌리티의 부착물 — 우리 'attack' 훅, 타격 순간) 붙고, 클라는
  공속이 바뀌면 도는 쿨다운의 진행 비율을 유지한다(`OnAttackTimeChanged`, 위 「일반 공격 타이밍」) → 휘두름에서 다음 휘두름까지
  t + (1 − t/T_old)·T_new(t = 휘두름 시작부터 타격까지, T = 4.5 × 100 / 공속). 우리 엔진은 남은 쿨다운에 T_new/T_old를 곱한다(2026-11-04부터 엔진 공통
  `units.js _recalc` — 키트는 공속만 바꾼다). 옛 추정 「그 공격의
  쿨다운을 휘두름 시작부터 새 공속으로 다시 잼」(새 대상 첫 공격 뒤 5.6 s)은 t = 0일 때만 같았다(관리자 노트의 공식 대조).
- **옛 동작**: 같은 대상일 때만 공격 **뒤** 1스택, 새 대상 첫 공격은 0스택 → 하한 20(다음 공격까지 22.5 s), 최대 스택이 한 타 늦음. 테스트
  `enemies_bosses.test.js` 「假想敌：铳: unblockable…」(3타 뒤 240, 휘두름 간격 = 위 식), 실제 판 경로 `boss-patterns-real.test.js` 「real boss_2 field…」.

### 假想敌：铳 【未尽的告解】 감쇠 대상 (`kitGun`, 2026-10-17)
- **규칙**: 히든 총은 나타난 뒤 **0.03 s에 한 번만** 그때 필드에 있는 동료(다른 총·“碎铳之簧”) **모두**에게 표식을 주고, 감쇠(물리·법술 ×
  `4.damage_scale` 0.2)는 **표식을 받은 것이 하나라도 필드에 있는 동안** 걸린다. 모두 떠나면 그 뒤에 온 리드·총이 있어도 영구히 풀리고, 다시 고르지 않는다.
  0.03 s에 아무도 없으면 감쇠는 끝내 없다.
- 근거(EN 클라 2026-10-14 판): 공유 총 프리팹 `CommonAbilities/Ability0`의 `achunt_passive`(`triggerCnt` 1·`triggerInterval` 0.03) ON_BUFF_TRIGGER가
  `CreateBuffUseAbilitySelector`가 총의 `BossSelector`(자기 진영, 버프 `achunt_mark` = 다른 총·“碎铳之簧” 셋, `_postFilter` HATRED_DES, 자신 제외)가
  고른 **모두**에게 `achunt_mark_by_boss`를 준다 — 선택기에 `_limitTargetNum`이 없어 `AdvancedSelector.SetData`가 최대 수를 128로 두고(`_maxNum` 1은
  안 쓰임; “碎铳之簧”의 `BossSelector`는 `_limitTargetNum` 1이라 하나), 노드는 대상 목록을 끝까지 돌며 하나씩 붙인다(2026-12-12 공식 클라에서 확인 —
  CN·EN 프리팹 같음). 각 표식의 ON_BUFF_START가 총에게 `achunt_summonee`를 **파생 버프**로 붙인다. `Buff.AddDerivedBuffSafe`가 부모에 등록하고,
  부모의 `OnFinish` → `ClearDerivedBuffsIfNot`이 파생 버프를 끝낸다. 같은 키의 `achunt_summonee`들은 덮어쓰기 묶음(DEFAULT) 하나에 쌓이고 끝나지 않은
  첫째만 켜진다. 감쇠 템플릿 `achunt_take_damage`(`Talents/4`)는 총이 켜진 `achunt_summonee`를 가졌을 때만(`CheckContainsBuff`)
  `FilterDamageModifer`(PHYSICAL_AND_MAGICAL) → `ModifierScaleUp damage_scale`. 옛 동작(2026-12-12까지): 출구에 가장 가까운 하나만 표식, 그것이 떠나면
  다른 리드가 남아도 감쇠 끝.
- 리드는 0 s, 총은 0.1 s(단독 판·2인 판 거울 총)·10 s(2인 판 첫 총)에 나오므로 보통 리드 셋 모두(2인 판의 나중 총은 먼저 나온 총도)가 표식을 받는다.
- **【末日布道】의 트리거** (2026-12-10): 스킬 `2`는 표식을 받은 “碎铳之簧”이 하나라도 살아 있을 때만 시전된다. `Skills/2/Selector`는 `GlobalRange`(유닛 관리자의
  모든 유닛 중 대상 옵션을 지나는 것 — 주인도 빼지 않음) + `AdvancedSelectorWithEnemyOptions`(자기 진영, HATRED_DES, 최대 1)이고, 그 `OnPostFilter`가 데이터 키
  `EnemyData.key` ≠ `_enemyKey` enemy_9017_achunt(`_filterEnemyKeyMode` Exclude — 키는 prefabKey라 히든 총도 enemy_9017_achunt: 총은 자신 포함 모두 빠짐)이고
  `achunt_mark_by_boss`를 지닌(`_filterBuff`, `_buffKeyExcluded` 꺼짐 → `ContainsBuff`) 적만 남긴다; `SelectorTrigger` `_minTargetNum` 1(공식 클라에서 확인).
  `achunt_mark_by_boss`는 위 0.03 s 고르기가 준 것(INFINITY). 그래서 표식을 받은 리드가 모두 쓰러지면 그 뒤에 온 리드가 있어도 다시 안 부른다. 시전 시작에
  도는 쪽(`_faceToTarget`)은 그중 HATRED_DES 첫째.
  **추격을 받는 리드** (2026-12-12, 공식 클라에서 확인): `Skills/2`는 `AnimatedActionToTargetAbility`이고, 그 `_activeBuffs` `achunt_dog_move`는
  `AbilityStandard.OnSpellStart` → `DoCastOnTargets`(슬롯 44 `AbstractAnimatedAbility.GetActiveBuffs` = `_activeBuffs`) → 시전 대상마다
  `OnCastOnTarget`으로 붙는다. 시전 대상은 시전 시작의 선택기 결과(`_selectTargetSource` 1 주인 자리, `_limitTargetNum` 없음 → 128) = 살아 있는 표식
  리드 모두. 그래서 고르기 뒤에 온 리드는 쫓지 않는다(`kitGun` `fire`). 옛 동작(2026-12-12까지): 필드의 모든 리드가 쫓음(도감 문구 「场上所有“碎铳之簧”」,
  upstream PR #347). 2인 판 golden에서 전에는 두 총이 서로를 골라 【末日布道】이 없었다.
  이전(2026-12-10까지): 리드가 하나라도 살아 있으면 시전, 도는 쪽은 키가 기본 총이 아닌 첫째(히든 총 자신 포함). 테스트 「假想敌：铳 (隐秘核心) 末日布道 is cast
  only while…」(나중에 온 리드는 쫓지 않음까지), `enemy-cast-target.test.js` 「假想敌：铳 【末日布道】 turns to a “碎铳之簧”…」; `hidden-gun-pursuit.test.js`는 부르는 때를 보므로 리드에 표식을 손으로 붙임.
- 빼 둔 것: `achunt_passive` ON_OWNER_KILLED(`kill_achunt_mark_boss` = 선택기가 고른 것 즉사). 총은 공유 풀이 0일 때만 쓰러지고 그때 모든 보스 필드가
  끝나므로 결과가 같다.
- **옛 동작**(upstream 이식 `708caf7d`, PRTS 문구 기준): 다른 총이나 리드 중 하나라도 살아 있으면 감쇠, 등장 첫 타부터. 테스트 `enemies_bosses.test.js`
  「隐秘核心 铳 未尽的告解…」 2건.
- **난이도별 차이 없음** (2026-10-17 확인): 총·리드는 enemy_database 레벨 0 하나뿐이고, 히든 템플릿 `h08_02`(협동)·`h08_02_s`(단독)를 일반·험지·초월이 같이
  쓴다(덮어쓰기도 같음 — 협동만 【最终之罚】 끔). 버프 템플릿 중 난이도 분기(`AutoChessCheckDifficulty`)는 `achunt_t_1`(FUNNY가 아니면 × `1.damage_scale` = 1,
  효과 없음)과 띠 효과 하나뿐. 난이도가 바꾸는 것은 수치뿐: 풀 크기(`bloodPoint`)와 라운드 적 효과(리드 HP·ATK, 총 ATK, 초월 이속 ×1.15).

### 假想敌：铳 【最终之罚】 돌진 속도·추적 (`kitGun`, 2026-10-18)
- **제보**: 총이 가끔 오퍼레이터를 향해 지나치게 빠르게 움직인다.
- **규칙**: 돌진은 적의 일반 이동이다(`ai.js updateEnemy`의 `e.trace`). 속도 = (기본 0.4 + `3.move_speed` 2) × 이동 배율 × 0.5칸/s — 상태가 없으면 1.2칸/s(평소의 6배),
  감속 50 % 0.6, 停顿 0.24, 束缚·失衡 중에는 멈춤. 일반 공격 없음.
  - 시전: Skills/1 선택기(아군 아무나, 비행 포함, 최소 1)가 있으면 쿨다운대로 쓴다. 대상 = 저지대·비행 아님·방어력 최고 하나(`TraceEnemy`); 없으면(비행 유닛뿐)
    곧바로 끝(쿨다운은 씀). 시전 때 공격 후 멈춤을 끊는다(모드 전환 `_restartFSM`).
  - 추적: 대상 칸까지 칸 길로 걷고, 그 칸에 길이 없으면 이웃 8칸 중 길이 가장 짧은 칸([ASSUMED] 같으면 위·아래·왼·오른·대각 순). 도착점 = 칸 중심 + 축마다
    ±0.4 균등 난수. 0.3 s마다 대상이 마지막 경로 때보다 √0.1칸 넘게 움직였으면 다시 길을 찾고(새 난수), 총이 그 칸 중심 0.4칸 안이면 돌진이 끝난다.
  - 대상이 필드를 떠나면(쓰러짐·철수) 추적만 끝난다: 돌진 상태(속도 +2, 공격 없음)는 속도 버프 15 s(`3.duration`)가 끝날 때까지 남고, 총은 그동안 자기 경로를 걷는다.
  - 화면 [실제 판 이상 없음 2026-10-28]: 돌진 중 모델은 `Skill_1` 클립으로 걷는다(form `charge`, `render/units.js` FORMS), 끝나면 fx `chargeEnd`(그림 없음)로 Default로 돌아간다.
- 근거(EN 클라 2026-10-14 판, Lua 핫픽스에 없음): 프리팹 `enm_pfb_28.ab` `enemy_9017_achunt` — `Skills/1`(버프 `achunt_s_1`: SwitchMode S1 →
  `TriggerAbilityUseSelector TraceEnemy`, 대상 없으면 SwitchMode 0), `Modes/S1/Body/Talents/3`의 패시브 버프 `achunt_s_1[speed]`(`attributeType` 6 MOVE_SPEED,
  `formulaItem` 0 = ADDITION, 블랙보드 값; `durationKey duration`; ON_BUFF_FINISH → SwitchMode 0), `_replaceAnimPairs` Move → Skill_1,
  `Modes/S1/Body/GeneralAbilities/TraceEnemy` = `SimpleTraceTargetAbility`(`_searchCoolDown` 0.3·`_traceRandomOffset` (0.4, 0.4)·`_updateDistSqrEps` 0.1·
  `_findNearbyReachableTile` 1·`_disableWhenReached` 1·`_reachedThreshold` 0.4·`_buffsWhenReachedTarget` `achunt_s_1[reached]` → SwitchMode 0). 공식 클라:
  `SimpleTraceTargetAbility.OnTick`(주기 타이머가 찰 때마다 `_UpdateTraceTarget` → `_CheckReached`), `_UpdateTraceTarget`(추적 대상이
  없거나 무효면 `_CleanTraceTarget`; 마지막 위치와 거리² > eps면 `_TryUpdateTraceTargetRoute`, 실패하면 Clean), `_CheckReached`(추적 **칸** 중심과의
  거리 ≤ 0.4 → 도착 버프 + Clean), `_TryUpdateTraceTargetRoute`(`Map.TryCalculatePathFindingDistance`, 안 되면 이웃 표 + `CheckGridValid`),
  `OnCastOnTarget`(길이 있으면 추적 켬, 없으면 Clean), `TracePositionCursor.ResetReachedOffset` → `RandomExtensions.RandomVector2`
  (축마다 −r + U·2r). ADDITION이 배율보다 먼저 더해지는 순서는 PRTS 「作战机制」 伤害计算 표(直接加算 → 直接乘算)와 같다.
- **옛 동작**: 시전 때 대상이 서 있던 점으로 직선으로 미끄러짐(칸 길·추적 없음, 막힌 칸에서 멈춤), 속도 = (감속이 걸린 이속 + 2) × 0.5 → 감속 50 %에서 1.1,
  停顿 1.04, 束缚 중에도 1.0칸/s(공식 0.6·0.24·0); 비행 유닛뿐이면 시전 안 함; 모델은 미끄러지는 동안 서 있는 자세.
- 테스트 `enemies_bosses.test.js` 「假想敌：铳 最终之罚…」 5건(속도·감속·停顿·束缚, 움직인 대상 추적·도착, 대상이 떠남, 비행 유닛뿐, 밟기 피해);
  골든 `boss-boss_2-solo`·`hidden-boss_9-solo`.

### “余音” 暗色 형태 이동 속도·【合奏】 (`setEchoForm`·`kitEcho`)
- **이동 속도**: 暗色(Depression) 형태는 이동 속도 **+20 %**(클라 프리팹 `Modes/Depression/Body/Talents/2`: MOVE_SPEED, MULTIPLIER +`2.move_speed` 0.2).
  옛 동작: −20 %.
- **【合奏】 규칙**: 余音의 SP = enemy_database spData `INCREASE_WHEN_TAKEN_DAMAGE`(피해 1회 +1, 최대 12, 시작 0) — 우리 `taken` 훅이 보는 피해 한 번
  (출처 무관, 원소 손상 제외)마다 +1. 余音마다 클라 프리팹 `Talents/4`(`acdums_skill_trigger`, 1 s 주기)가 **자기** SP를 검사해, 차 있으면 필드의 모든 余音에게
  `acdums_s_1[ability_trigger]`를 보내고 자기 SP를 비운다(`ClearEnemySp`). 받은 余音은 자기 형태의 합주를 하고 자기 SP를 비운다: 金 → `PassionSkill`(반경 0.8,
  凋亡 `4.ep_damage_ratio_passion`), 暗 → `DepassionSkill`(반경 1.6, `4.ep_damage_ratio_depassion`), 둘 다 ATK 100 % 법술. 시전 fx `enemySkill`의 `ability`가
  프리팹 능력 이름(렌더가 공식 이펙트를 붙임). enemy_database 스킬 `Skill`(쿨 5·첫 2)은 프리팹에 능력이 없어 쓰지 않는다.
- **행동 불능 余音** (2026-10-15): `[ability_trigger]`의 `TriggerAbilityUseSelectorMergeBB`(`_checkSrcCastable` 1)가 `Entity.inAbnormalState`(기절·빙결·수면)면
  false → 사슬이 멈춰 그 余音의 `ClearEnemySp`까지 가지 않는다(`IfElse`는 가지 결과를 그대로 돌려줌). 그래서 행동 불능인 余音은 합주하지 않고 **SP도 그대로**
  남아, 풀린 뒤 가득 차 있으면 1 s 안에 다시 전체 합주를 일으킨다. 발동시킨 余音(자기 주기 검사)은 행동 불능이어도 자기 SP가 비워진다(검사는 상태와 무관).
  옛 [ASSUMED]: 행동 불능 余音도 SP를 함께 비웠다. 테스트 「“余音” 【合奏】: an echo that cannot act…」.
- **옛 동작**: 余音마다 `Skill` 쿨다운(첫 2 s, 이후 5 s)으로 따로 합주. 테스트 `enemies_bosses.test.js` 「“余音” 【合奏】…」·「“余音”: 10-hit unit…」.
- SP 바 없음(2026-10-15 확인): 余音은 일반 등급(`rank` NORMAL)이라 공식도 일반 적 체력 바(`enemy_hp_slider`, SP 줄 없음)를 쓴다 — 보스 SP 바(`e.mem.lpSp`,
  render `hud-bars.js` 보스·거대 보스만)에 안 내보내는 지금이 공식과 같다.
- 피격 펄스(`echoHit`)는 그대로. 관·현의 일반 공격·스킬이 余音을 치는 것도 실제 피해 1회(2026-10-15, 아래 「假想敌：管·弦…」)라 SP·타수·형태 전환에 든다.

### 刺胄之弹 도착 장판 (`kitShell`·`shellZone`)
- **규칙**: 도착(죽음)하면 클라 투사체 `projectile_enemy_acstmr_s1`을 남긴다 — 수명 9.95 s, 범위 `x-4`(도착 칸 둘레 3×3), `_keepAlreadyHitTime` 1.0 s.
  그 안의 오퍼레이터(起飞 포함 — 탄은 비행, 迷彩 무시, 隐匿 제외: 다른 보스 범위 선택과 같은 `areaAlliesInTiles`)를 도착 즉시, 그 뒤 머무는 동안 유닛마다
  1 s마다 다시 친다: `killed.value` 400 무출처 물리(스플래시) + `killed.stun` 2.1 s 기절, 공로는 예전처럼 胄. 나중에 배치·이동해 들어온 유닛도 맞는다
  (머무는 유닛은 0·1·…·9 s에 10번). fx: 도착 `explode` + 장판 `zone`(kind `helmShell`, `dur` 9.95, `tiles` 'box'). 도착 `explode`는 쏜 보스가 살아
  있으면 `id`(보스)·`ability: '1'`(탄환을 태운 보스 스킬 투사체 `projectile_enemy_acstmr` — 렌더가 그 닿음 이펙트를 틂, rules/fx.md 「적 장판 — 污染秽蚀」).
- **비행 속도** (2026-10-31, 공식 클라에서 확인 — 작은 확인 넷): 탄환 적은 보스 스킬 `1`의 투사체 `projectile_enemy_acstmr`(`SummonEnemyBehaviour`)가
  소환한 `BObjectFollowerEnemy`이고 `_MoveByRoute`가 매 틱 주인 투사체의 자리를 그대로 받는다(주인이 없어지면 `Suicide`). 그래서 **투사체 속도
  0.45칸/s**(`TRACE_TARGET_WITH_SPEED`, `data/enemies.json` 스킬 `1`의 `proj.speed`)로 날고, 자기 이동 속도(0.5 × `MOVE_SCALE` = 0.25칸/s — 예전 sim)나
  감속은 쓰지 않는다. 투사체는 대상이 유효한 동안 대상 마운트 점을, 아니면 저장된 대상 자리를 쫓는다(`BasicMovement.GetTraceTargetMapPosition`) —
  오퍼레이터는 칸을 떠나지 않으니 쏠 때 대상 칸 그대로(`fireShell`). 골든: 필드 boss-boss_1-solo·pair, hidden-boss_8-solo·pair, 매치 coop4-ABYSS-7·
  coop2-NORMAL-8-serverrun(더 빨리 닿아 장판·격추 시점이 바뀜). 테스트 `boss-patterns-real.test.js`(실제 boss_1 판 0.45칸/s).
- **옛 동작**: 도착 순간 3×3에 있던 유닛만 `killed.duration` 10 s 기절 + 10회 DoT(`boss:helmShellDot`). 그 자리 유닛 기준 총 피해는 같았다.
- 斩胄之剑·破胄之锤의 돌진 폭발(`acstma_s_1[reach_target]`)은 공식도 도착 순간 스냅샷이라 그대로(`stunBlast`). 도착은 죽음이 아니라 해 없는 경로 끝 퇴장 → 「해 없는 경로 끝 퇴장」. 테스트 `enemies_bosses.test.js`
  「假想敌：胄 + 刺胄之弹…」.
- 돌진(출격 모드)은 프리팹 모드 `Skill`이다(2026-12-17, 공식 클라에서 확인 — 프리팹 `enemy_9014_acstma`, 버프 템플릿 `switch_mode_restart_fsm`): 掷剑/掷锤
  `Skills/1`의 `BuffToOwner`가 시전 끝(`_runActionOnEvent` 3 ON_CAST_END)에 `acstma_s_1[mode]`(블랙보드 `mode` 1, `ON_BUFF_START` SwitchMode `_restartFSM`)와
  돌진 버프 `acstma_s_1`을 함께 준다. 모드 `Skill`은 `_generalAbilities`가 없어 `[unmovable]`(무적)이 없고, `_combat`·`_attack`이 빈 능력(`NeverTrigger`)이라
  일반 공격이 없다(데이터 `attackAnim.modes.Skill` null). 시뮬: `bosses.js kitBlade`의 掷 `fire`가 `ai.js enemyMode(…, 'Skill', false)` — `Launch_Begin`에
  공격 이벤트가 없어 `atStrike`가 시전 끝(1.367초)이므로 공식과 같은 때이고, 그 자리에서 끊을 시전이 없다. 전에는 첫 모드에 숨은 缴械 버프 `boss:sortie`로
  공격만 막았다(일반 공격이 없는 것은 같아 golden 그대로). 저지는 그대로(뿌리 `_commonAbilities`의 BLOCK_FREE, 「누가 막나」). 재발 방지:
  `test/content/enemies_bosses.test.js` 「初始模式 invulnerable; 掷 blinks …」(`mode` `Skill`). 돌진 버프의 `TriggerAbility` `Launch_End`는 클립만 튼다
  (이펙트·판정 없음, 걷기를 멈추지 않음) → 화면 형태 `dive`, rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 갑주 칼날·해머의 돌진 줄.
- 【瘫痪】 뒤 '갑주를 베는 검'·'갑주를 부수는 해머' 복제는 공식에서 모드 2 `Back_End`(2026-11-03 프리팹 `enemy_9014_acstma`·`enemy_9015_acstmb`로 확인):
  첫 모드와 판정이 같다 — 패시브 `[unmovable]`(같은 이상 상태 플래그)·공격·掷剑(쿨다운 포함) 모두 같고, 등장 클립(`Back_End`, 대상 아닌 기본 방향)·시전 이펙트
  (`enemy_acstma_back_end`/`enemy_acstmb_back_end`)·소리만 다르다 → 시뮬은 복제를 첫 모드로 그대로 둔다(`bosses.js kitBlade`). 화면에는 복제가 이미 내던
  `kitHit`(`acstma:back`)에 형태 `backEnd`를 실어 알린다(2026-11-14, `setForm` — `e.form`은 그림 이름뿐이고 공격 시간은 `e.mode`라 판정·golden 그대로;
  2026-12-10부터 시뮬 모드도 `Back_End` — 아래 「투사체 채널 스킬은 채널 동안 시전이다」의 공격 방향 2) →
  `fx.md` 「적 프리팹 모드별 능력 — 갑주 복제 Back_End」.

### 阿利斯泰尔 防护背心 방향 (`kitLion` 【莫非王土】)
- **규칙**: 조끼를 활성화할 때마다 막는 면이 번갈아 바뀐다(클라 버프 템플릿 `enemy_vtlionk_shld`의 `front` 토글) — 알리스테어 유닛마다 첫 조끼는 **앞면**(보스가
  바라보는 쪽), 그다음은 직전의 반대쪽. 5000 보호막이 남아 있는 동안 그 면에서 온 **물리·법술** 피해 ×(1 − `damage_resistance`).
- **면은 격자 열로** (2026-11-03): 공격자 칸의 열과 보스가 선 칸의 열을 비교하고, 같은 열이면 어느 면도 아니라 감쇠 없음. 진실 피해는 줄지 않는다(보호막은 그대로 깎임).
  근거: 템플릿 `enemy_vtlionk_shld` ON_TAKE_DAMAGE `CheckIfSourceGridPosFaceTargetGridPos`(`_targetColOffset` 0, `_faceIfSameCol` NONE) → `DamageScale`
  `_damageMask` PHYSICAL_AND_MAGICAL; 보호막 `BlockDamage`는 `_filterDamageType` false(모든 피해). 전에는 연속 x·모든 피해 종류였다. 테스트 「阿利斯泰尔 防护背心: the guarded side is by grid column…」.
- **첫 면 = 앞면** (관리자 결정 2026-10-15, 관리자 노트의 공식 대조): 보스 `CommonAbilities/Ability0`의 `enemy_vtlionk_unmove`에
  블랙보드가 없어 `front`가 0에서 시작 → 첫 조끼의 ON_BUFF_START가 1로 바꿈 → FRONT. 노드 `Execute`는 보스 `get_faceTo`를 4방향으로 맞춰 열을
  비교한다. 우리는 앞면 = 보스 경로가 처음 열을 바꾸는 쪽(`frontSide`): 공식 경로 (3,10) → (2,2)는 −x(열 번호가 작은 쪽). [ASSUMED] 출발점에서 기다리는
  동안 바라보는 방향 = 경로 방향(보통의 적과 같다고 봄, 공식 영상으로 확정 가능).
- **옛 동작**: 첫 조끼 +x([ASSUMED] 「오른쪽」, 2026-10-15까지), 그 전에는 조끼가 놓였던 칸이 보스의 어느 쪽인지로 면을 정했다. 테스트 `enemies_bosses.test.js`
  「阿利斯泰尔 防护背心…」, 실제 판 경로 `boss-patterns-real.test.js` 「real boss_6 field: the first 防护背心…」.

### 假想敌：管·弦 일반 공격·【裂管之奏】·회피 (`pipeCore`·`pipeBurst`·`kitPipe`·`kitString`, 2026-10-15)
- **일반 공격**: 사거리 전장 전체(PRTS 「攻击范围扩大至全场」). 클라 프리팹 `Modes/Default/Body/Attack`의 `_abilityConfigs` 둘을 차례로 시도 — 자기 형태
  余音(선택기 `_filterByEnemiesKey` enemy_9023_acdums, 관 `_enemyMode` 1 = 暗 / 현 0 = 金)이 있으면 그것(여럿이면 무작위, 예전 그대로), **없으면 오퍼레이터**
  (선택기 side ENEMY, `_postFilter` HATRED_DES — `aggroCmp`). 관은 세 발(`_additionalTimes` 2, `_triggerDelta` 0.25 s), 현은 한 발. 발마다 투사체가
  닿을 때 그 자리 반경 안 오퍼레이터에게 ATK 100 % 법술(凋亡 없음): 관 1.8(`projectile_enemy_acduml` CircleCollider2D), 현 1.6(`_acdumm`), 투사체
  `_hitNumType` INFINITY·`_onlyCheckHitWhenReachTarget`·`_ignoreCamouflage` → `areaAllies`. PRTS의 현 반경 3.0은 클라 값이 없다.
  공격은 엔진 공격처럼 휘두름이다(2026-12-16, 프리팹 공격 능력의 추출 기록 `tools/assets/local-attack-timing.json`: 관·현 모두 `wait` 1·`face` 1·`sel` 0):
  시작에 대상을 고르고 그쪽으로 돌며(`_faceToTarget` — 'swing' 6번째 칸, `ai.js turnByEvent`·렌더 `face-turn.js faceEvent`) Attack 클립을 틀고,
  첫 발은 클립의 OnAttack 프레임(`attackWindup` — 관 0.833초·현 0.5초 × 배율)에, 나머지는 그 뒤 `delta` × 배율에 나간다. 기절(`canCast`)은 남은 발을 끊고,
  공격 수는 첫 발에 센다. 소리: 관 2단계의 START는 'swing'의 제 신호, 현의 ON은 키트가 'swing' 11번째 칸에 타격 때(`[['acdumm:strike', 휘두름]]`)로 싣는다
  (`docs/rules/audio.md` 적 줄). 전에는 휘두름이 없어 공격 시작에 첫 발이 나가고 Attack 클립이 안 나왔으며, 소리는 'beam'이 시작에 냈다.
  시험 `enemies_bosses.test.js` 「假想敌：管: whole-field…」(타격 전에는 맞음 없음)·「…takes the turn of its own whole-field attack」(차례는 휘두름 시작).
- **余音도 맞는다**: 투사체 `_alwaysHitTraceTargetInTheEnd` — 겨냥한 余音이 ATK 100 % 법술 피해 1회를 받는다(타수 1, 【合奏】 SP +1, 피격 펄스·형태
  전환 타수). 우리 `taken` 훅이 이 피해(태그 `echoStrike`)를 오퍼레이터 피해처럼 펄스로 센다. 그래서 관 혼자서도 暗 余音을 약 4번 공격(10타)이면 金으로
  바꾸고 그 뒤로는 다른 余音이나 오퍼레이터를 친다. 실제 판 14라운드(단독 험지) 余音은 17타 — SP 12를 채워 합주할 수 있다.
- **【裂管之奏】**: 暗 余音마다 세 발(0.25 s), 발마다 위 폭발(반경 1.8 법술 100 %, 余音 피격 포함) 뒤 스킬 `_activeBuffs` `acduml_s_1`이 맞은 유닛마다(余音 포함):
  `CreateBuffInCircleRange` 반경 블랙보드 `range_radius` 0.8(클라 `Execute`가 `GetFloatOrDefault("range_radius", 1.8)`) 안 오퍼레이터 모두(선택 가능 여부
  무관, PRTS 「无视其可选性」·「中点判定，可叠加」, 자기 포함)에게 凋亡 `ep_damage_ratio` 25 %, 그리고 그 유닛 자신에게 凋亡 25 %(`ApplyElementDamage`). 余音
  바로 위 오퍼레이터는 한 발에 凋亡 3번(余音 둘레·자기 둘레·자기). **余音 자신도 凋亡 25 %** (2026-10-15): `ApplyElementDamage.Execute`에 진영 검사가
  없고 余音의 `epResistance`·`epDamageResistance`는 0(공식 대조 4번; 모디파이어 적용 경로는 안 읽음). 余音의 凋亡 게이지·폭발은 엔진 일반 규칙(적 쪽 凋亡
  폭발: 虚弱 + 초당 元素伤害 — 그 피해 한 번이 타수 1·SP +1). 옛 [ASSUMED]: 余音은 凋亡 없음.
- **【断弦之奏】**: 金 余音마다 한 발, 위 폭발(반경 1.6, 余音 피격 포함) 뒤 `acdumm_s_1`: 맞은 유닛마다 凋亡 25 %(余音 포함 — 관과 같음, 2026-10-15), 余音은
  暗으로(`CheckEnemyId` → `SwitchMode` 1).
- **회피**: 관은 체력 50 % 미만일 때 물리·법술 회피 `1.prob` 10 %(템플릿 `acduml_t_1` `ON_TAKE_DAMAGE`: `FilterByTargetHpRatio` LT 0.5 → `Evade`
  PHYSICAL_AND_MAGICAL; PRTS 「自身生命值低于50%时，获得10%物理和法术闪避」). 매 틱 체력 비율로 `boss:evade`(`dodgePhys`·`dodgeArts`)를 켜고 끈다(卢西恩과 같은 방식).
- **옛 동작**: 일반 공격은 余音만 겨냥해 펄스만 냈다(관·현 자신의 피해 없음, 余音이 없으면 공격 안 함, 余音 타수·SP 안 셈); 【裂管之奏】은 0.4 s 간격, 폭발 반경
  0.8(블랙보드 값을 본 범위로 씀), 보조 凋亡 없음; 【断弦之奏】은 余音 피격 없음; 회피 없음. 테스트 `enemies_bosses.test.js` 「假想敌：管: whole-field…」·
  「假想敌：管 【裂管之奏】…」·「假想敌：管: below 50 %…」·「假想敌：弦: whole-field…」, 실제 판 경로 `boss-patterns-real.test.js` 「real boss_3 field…」.

### “碎铳之簧” 저지·조준·스킬·피해 전달 (`kitSpring`, 2026-10-15)
- **저지 불가**: 세 종류 모두 늘 저지 불가 — 클라 프리팹 `CommonAbilities/Ability0`의 `actrpa/b/c_passive`가 abnormalFlags [3] BLOCK_FREE(영구). 보호막과
  무관(PRTS 능력 문구 「护盾生效时，自身无法被阻挡」와 다르다). 영구 버프 `boss:unblockable`, 보호막 표시는 `boss:springShield`(플래그 없음).
- **조준**: 일반 공격과 스킬 `1`의 선택기가 `_postFilter` 8 DEF_DES — 사거리 안 방어력 최고, 같으면 `aggroCmp`(铳과 같음).
- **스킬이 일반 공격 차례를 대신함** (2026-12-10): SP = enemy_database spData `INCREASE_WHEN_ATTACK`(일반 공격 1회 +1, 최대 = spCost: 元素 4, 频次 2).
  `Skills/1`은 공격 칸의 `EnemySkill`(`_familyMask` 3)이고 `CheckAvailable`이 SP ≥ spCost를 묻는다(공식 클라에서 확인:
  `EnemySkill.CheckAvailable`·`CastToTarget`) → SP가 차면 다음 공격 차례에 엔진이 일반 공격 대신 스킬을 시전한다(`content/enemies.js onSkillSlot`, 키트 `kitSpring`의 스킬 능력): 제 클립
  `Skill_b`·`Skill_c`(`skillCast['1']`, `_timeMode` 0이라 공격 시간에 맞춰 늘고 줄어듦 — `castLength`)를 틀고, 탄·十连击 첫 발은 클립의 공격 사건(`castStrikeAt`)에
  나가며, 대상은 시전 시작의 DEF_DES 첫째(`_selectTargetTiming` AT_BEGINING), 끊기면 안 쏜다. SP는 시전 시작에 쓴다(`CastToTarget` → `TryReduceSp`). 그래서 元素는
  4번 일반 공격 뒤 다음 차례, 频次는 2번 뒤 다음 차례가 스킬. 보호막이 깨지면 재생 버프 `actrpb/c_t_1[regenerate]`가 沉默을 걸어 스킬이 안 나가고, 재생이 끝날 때
  `ClearEnemySp` 뒤 보호막이 돌아온다 → 우리는 보호막이 있을 때만 스킬, 보호막이 돌아올 때 SP 0. 침묵(오퍼레이터)도 스킬을 막는다(능력 문구가 SILENCE가 아니라
  `sil` 대신 `cond`가 묻는다). 이전(2026-12-10까지): 키트가 그 스킬을 일반 휘두름의 타격에 얹어(`profile.deferHit`, 'atk' `springSkill`) 화면은 `Attack`,
  스킬은 휘두름 타격 때 나갔다 — 렌더 예외 목록 `ESKILL_SWUNG`도 그와 함께 지움. 테스트 「“碎铳之簧” 元素护盾 (9019)…」·「频次护盾 (9020): negates…」, 실제 판 경로
  `boss-patterns-real.test.js` 「real boss_9 field: “碎铳之簧”…」.
- **元素护盾 탄**: 스킬 프리팹 `Skills/1`(`_damageType` PHYSICAL, `_atkScale` 1, `_activeBuffs` `actrpb_s_1`) — 맞은 대상마다 ATK 100 % 물리 ×0.8^튕긴 횟수
  (투사체 `_atkScaleRatePerBounce`) + 침식 `ep_damage_ratio` 10 %(`actrpb_s_1` `ApplyElementDamage`, 감소 없음), 모두 `times` 4타. 튕김: 맞은 대상 둘레
  1.7(투사체 선택 원, `_ignoreRangeScale`) 안에서 0.7 s 안에 맞지 않은 다른 대상(`_keepAlreadyHitTime` 0.7), 없으면 같은 대상에게 다시(`_allowRepetitionIfNoTarget`).
  첫 발 15, 튕김 6 칸/s. 다음 대상은 선택기 `_postFilter` 0 ALL(정렬 없음)·최대 1 → 범위 조회의 첫 후보(2026-10-15, 옛 [ASSUMED] 가까운 순). [ASSUMED] 조회
  순서 = 필드의 아군 순서(`areaAllies` — 배치 순, 클라 범위 조회 순서는 못 읽음). 테스트 「“碎铳之簧” 元素护盾 bullet…」.
- **法术护盾 물리 감쇠·반격** (2026-10-15): 반격 템플릿 `actrpa_t_1` ON_TAKE_DAMAGE가 `FilterDamageModifer`(`_attackTypeFilter` NORMAL·`_damageMask`
  PHYSICAL)로 거른다 — 普通伤害 물리 피해만 ×`damage_scale` 0.1 + 그 출처에 무출처 물리 附加 `atk_scale`·침식 `ep_damage_ratio`. 스플래시(SPLASH 2)·
  附加(ADDITION 8)·상태 틱(BUFF 4)·무출처 피해의 물리는 그대로 들어가고 반격도 없다(클라 `Modifier.SourceAttackType`). 법술 흡수(`BlockDamage` MAGICAL)는
  공격 종류를 안 거른다. 엔진 대응은 맹약의 普通伤害와 같은 `damage.js isNormalDamage`(아래 「act2 맹약·장비 템플릿 대조」 공격 종류 거르기) — 일반 공격도
  스킬 타격도(공식 클라에서 확인 2026-11-03: 스킬 프리팹의 피해 노드 `_attackType`은 NORMAL 433·NONE 18·SPLASH 4·BUFF 3 — 공격이 아닌 스킬 피해도 NORMAL).
  이전(2026-11-03까지): `isAttack`이면서 `isSplash` 아님(가정) — 공격이 아닌 스킬의 물리 피해가 감쇠·반격 없이 들어갔다. 옛 동작: 모든 물리 피해 ×0.1 + 반격.
  테스트 「“碎铳之簧” 法术护盾 (9018)…」.
- **频次护盾은 모든 피해를 막는다** (2026-10-17): `actrpc_t_1`의 `BlockDamage`는 `_filterDamageType` false라 `_damageMask` PHYSICAL_AND_MAGICAL을 읽지
  않는다(`BlockDamage.Execute`: 취소되지 않은 피해 모디파이어면 종류 무관) → 물리·법술·진실·元素伤害를 가리지 않고 다섯 번 막고(막은 것마다 한 번) 깨진다.
  막힌 피해는 총에게 넘어가지 않는다. [ASSUMED] 원소 게이지 피해(元素损伤)는 피해 모디파이어가 아니라 세지 않는다(우리 엔진도 `hit` 전에 갈라짐).
  옛 동작: 물리·법술·진실만 막고 元素伤害는 통과·전달. 테스트 「“碎铳之簧” 频次护盾 (9020): every damage type…」; `playtest5_elements.test.js` 「a 无来源
  burst…」의 리드는 9018로 바꿈.
- **전달 몫도 공유 풀·限伤을 거친다** (2026-10-17 확인, 지금과 같음): 전달 노드 `FixedValueDamage`의 `_skipModifierEvent`는 `SKIP_MODIFIER_EVENT`를 세우지만
  `Entity.ApplyModifier`의 건너뜀 경로도 게임 모드 훅(`IGameMode` → 오토체스 보스 풀·限伤)을 지난다. 전달 몫은 PURE라 총의
  【未尽的告解】 감쇠를 받지 않는다 — 리드를 치면 총이 감쇠 없이 깎이는 것은 공식과 같다.
- **频次护盾 十连击**: `Skills/1` `_additionalTimes` 9·`_waitAttackEventForAllAttacks` → `Skill_c`의 `OnAttack` 열 개(0.5 s × 시전 배율 간격, `_triggerDelta` 0.1은
  안 씀 — 「적 스킬 = 일반 공격 차례」 다중 타격; 2026-12-13 전에는 0.1 s 간격) 열 발, 발마다 ATK × `atk_scale` 0.5 물리. 대상은 첫 발의 대상으로
  고정(`_selectTargetSource` INPUT_TARGET·`_selectTargetTiming` AT_BEGINING·`_interuptIfTargetDead` 0, `MultiRangedAttack.UpdateTargets`) — 도중에
  죽으면 남은 발은 버려진다(2026-10-15, 옛 [ASSUMED]: 다시 고름). 테스트 「“碎铳之簧” 频次护盾 十连击…」.
- **피해 전달**: `actrp*_passive`가 받은 피해(`hp_lose`)를 `BossSelector`(enemy_9017_achunt + `achunt_mark`, HATRED_DES, 최대 1)로 넘긴다(`actrpa_hp_trans`,
  PURE·무출처) — **총에게만**. 총이 둘이면(히든 2인 판 `boss_battle_multi_player`) HATRED_DES = 도발 × k − 출구까지 남은 거리(`Enemy.get_hatred`)라
  도발이 같으면 **출구에 가장 가까운** 총(2026-10-15, 옛 [ASSUMED]: 리드에게 가장 가까운 총; 동률은 먼저 나온 총). 히든 총 키: 클라 선택기는 적 키를
  정확히 비교하고(`LevelData.EnemyData.key`), 그 `key`는 enemy_database `prefabKey`에서 온다 — `enemy_9017_achunt_2`의 prefabKey = `enemy_9017_achunt`라
  맞는다(공식 대조 9번, 옛 「못 읽음」). 테스트 「“碎铳之簧”: with two 假想敌：铳…」.
- **옛 동작**: 보호막이 있을 때만 저지 불가, 조준 우선순위 없음; 스킬은 (spCost+1)번째 일반 공격에 **덧붙음**; 탄은 침식만 0.85씩 감소·반경 2·같은 대상
  재타격 없음; 十连击은 도착 때 한꺼번에 10타; 받은 피해는 총 + 다른 리드들에게 나눠(도감 문구 [ASSUMED]). 테스트 `enemies_bosses.test.js` 「“碎铳之簧”…」 8건,
  `feedback1e-healers.test.js` 「E2 audit…」(리드는 보호막이 깨져도 저지 안 됨), 실제 판 경로 `boss-patterns-real.test.js` 「real boss_9 field…」.

### 盐风主教昆图斯 【断裂生殖】 子代 (`kitBrood`, 2026-10-15)
- **무엇이 나오나**: 스킬 `SummonTentac`(블랙보드 `branch_id` `dslily_dstnta`)이 레벨 분기의 `ACTIVATE_PREDEFINED`대로 템플릿에 숨어 있던 장치
  子代 `trap_039_dstnta`를 켠다 — i번째 시전에 분기 i번째 단계(#1 → #2 → #3 → #4 → #4·#3 → #2·#1 → 넷 다), 여덟 번째 시전부터는 아무것도 켜지
  않는다(프리팹 `MoveNextLevelBranch` `_isLoop` false — 클라 `Scheduler.BranchRuntime.TryPickNextPhase`가 마지막 단계를 지나면 실패; 2026-10-15까지는
  마지막 단계를 계속 다시 켰음, 테스트 「断裂生殖 walks the branch…」). 장치 자리는 보스 몸 네 귀퉁이(레벨 5,9·5,11·3,9·3,11).
  이미 켜져 살아 있는 子代를 다시 켜면 **새 子代로 바뀐다** — `Scheduler.TryActivePredefined` → `BattleController._CreatePredefinedCharacter`가
  `CreateToken`으로 새로 만들고 `Tile.ClearCharacterIfExists`로 그 칸의 유닛을 지운 뒤 세운다 → 유체 12 s·수명 35 s를 다시(셋째 형태의 쿨 18 s가 수명보다
  짧아 생김; 2026-10-15, 옛 [ASSUMED]: 아무 일 없음, 테스트 「断裂生殖: switching on a 子代 that is still alive…」). 수치는 waves.json 템플릿 `devices[]`(build-data
  `templateDevice`: character_table HP 3000·ATK 150, 숨은 天赋 `1.grow_duration` 12·`1.duration` 35, 스킬 `sktok_dstnta` SP 1·`ep_damage_ratio` 1).
  적 진영 유닛(부품 `part`: 처치 수·LP·보상 없음, 시간 초과 때 누수 아님). 라운드 적 효과의 HP·ATK 배율은 **받지 않는다**: 룬 `enemy_attribute_mul`
  (`EAttribuesMul : BasicEnemyRune`, `RuneManager._RegisterRuneClasses`)은 `DoPreprocessEnemy(EnemyData, Enemy)`뿐 — 子代는 character_table 토큰
  (`Trap`)이다(2026-10-15, 옛: 다른 소환물처럼 `summonMods`; 急行军 이속은 정지 토큰이라 무관). 테스트 「the round's enemy HP / ATK effects do not reach…」.
- **유체**: 12 s 동안 隐匿(클라 토큰 프리팹 `Modes/Default/Body/Passive`: INVISIBLE, 기절·침묵·빙결 면역). PRTS의 10 s는 클라 값과 다르다. 그 뒤 Grow 능력
  (Start_02 1 s): 시작에 隐匿이 풀리고(`ON_CAST_START`) 끝에 GrowUp 모드(`ON_CAST_END`, 면역도 함께 사라짐). 오퍼레이터는 隐匿이 풀린 뒤 공격할 수 있다
  (character_table 「可以受到我方攻击」), 받은 피해는 보스에게 넘어가지 않는다.
- **摄食**: GrowUp에서 SP +1/s, 1이 차면(성장 끝 1 s 뒤) 자기 둘레 반경 1.0(스킬 Trigger CircleCollider2D — 자기 칸과 상하좌우, PRTS 「周围四格」) 안에서
  가장 가까운 오퍼레이터 1명(`DIST_TO_SOURCE_ASC`, 도발 무시)을 붙잡는다. 공격 이벤트를 기다려(`_waitForAttackEvent`: Attack_Begin 0.833 s + Attack_Loop
  0.1 s) 첫 타, 그 뒤 1 s마다(`_triggerDelta`) ATK 100 % 물리 + ATK × 1.0 신경 + 1 s 기절(`trap_tentac_s[stun]` — 그 `durationKey` `#duration`은 어느 블랙보드에도 없는 키라 버프 `lifeTime` 1 s, 공식 클라에서 확인 2026-11-03: 블랙보드
  조회는 키를 글자 그대로 비교). 능력이 `ChannelingMeleeAttack`이고
  `_selectTargetTiming` 1 = BEFORE_SPELL_START라 **매 타 전에 원 안 가장 가까운 오퍼레이터를 다시 고른다** — 더 가까운 오퍼레이터가 오면 갈아타고, 대상이
  떠나면 다음 타에 원 안의 다른 오퍼레이터(2026-10-15, 옛 [ASSUMED]: 처음 대상만, 반경 밖이면 끝). 대상이 죽거나(`_interuptIfTargetDead` 1, 철수 포함)
  子代가 기절·침묵되면(`_canSilenced`) 끝나고, [ASSUMED] 타 순간 원 안에 아무도 없어도 끝난다(기본 경로라 안 읽음) — SP 0부터 → 1 s 뒤 다시 고른다.
  테스트 「子代 摄食: every hit picks…」.
- **공격 속도 대조**(2026-10-16, 관리자 제보 「수정 뒤 공격이 너무 빨라진 느낌」; 본체 쪽 결론은 2026-10-21에 틀린 것으로 확인 — 공식은 보스 스킬이
  일반 공격 **대신** 나간다, 「적 스킬 = 일반 공격 차례」): 子代 쪽은 공식과 다른 곳 없음. 摄食 간격은 공격 속도를 받지
  않는다 — `ChannelingMeleeAttack.DoSetData`가 `m_triggerDelta`를 블랙보드 `interval`(이 스킬엔 없음)에서, 없으면 프리팹 `_triggerDelta` 1.0으로 정하고
  `OnWaitForTriggerDelta`는 그 값 그대로 `WaitForFixedSeconds`. 한 번 붙잡으면 계속 문다: `CheckAnotherSpell` = 남은 `m_duration` > `_postDelayChecker`(1.0),
  `m_duration`은 블랙보드 `duration`이고 `SkillData.InitIfNot`이 스킬 `duration`(999999)을 블랙보드 `duration`으로 넣는다(그래서 한 시전 한 타가 아님).
  퀸투스 본체의 일반 공격은 3.5 s마다 2명(enemy_database `baseAttackTime` 3.5·`attackSpeed` 100; `Attack` 클립 1.667 s라 `_maxAnimScale` 1로도 늘어나지
  않음)이고, 셋째 형태 【大潮】 쿨 3.5 s(`TidewaterG2`)도 표 그대로다. 실제 판 경로 240 s 측정에서 본체 간격은 이 수정 전후 모두 3.5 s뿐 —
  빨라 보이는 것은 1.4.4에서 새로 생긴 子代의 1 s 摄食(형태가 오를수록 동시에 최대 넷)이다.
- **철수**: 나타난 지 35 s에 스스로 사라진다(`trap_tentac[withdraw]` = `suicide_after_buff[switch_to_dead]`, 처치 아님).
- **그림**: 공식 토큰 모델(`pkgrps/btl_pfb_tokens_0`의 Spine, 로컬 추출 `spine/token/trap_039_dstnta`) — 형태 'larva'(Start_01 → Idle_01), 'grown'(Start_02 →
  Idle_02/Die_02), 'feed'(Attack_Begin → Attack_Loop), 'fed'(Attack_End → Idle_02). 공식 이펙트(탄생·대기·Grow·摄食)는 docs/rules/fx.md 「보스 토큰·장비 이펙트」.
- **옛 동작**: 장치 칸 반경 1 안 오퍼레이터에게 5 s 기절 한 번(피해 없음, 남는 유닛 없음, [ASSUMED] 값). 테스트 `enemies_bosses.test.js` 「子代…」 3건·
  「盐风主教昆图斯…」, 실제 판 경로 `boss-patterns-real.test.js` 「real boss_4 field…」.

### 阿利斯泰尔 王权号令 장비 줍기·【莫非王土】 黄金回响 (`kitLion`·`kitEquip`·`kitGolden`, 2026-10-15)
- **떨어지는 칸**: 【王权号令】 투사체 `projectile_enemy_vtlionk_s1`의 칸 선택기(`ACT37SIDE_EQUIP`)는 십자 다섯 칸 중 장비가 이미 놓인 칸(`act37side_equip`)과
  장비를 든 오퍼레이터의 칸(`enemy_vtmstr_equip_char[mark]`)만 뺀다 — **오퍼레이터가 선 칸에도** 떨어진다. 선택기 옵션(`TileSelector.Options.Verify`)은 높이를
  보지 않으므로 고지대 칸도 된다(장비 버프 `enemy_vtmstr_equip_tr`도 HIGHLAND 칸을 따로 다룸). 건설형·통행도 보지 않고(`allowNoneBuildableType` 1,
  `buildableType`·`passableMask` 0) 칸의 advanced 마스크에 DEFAULT(1)가 있어야 한다(`advancedBuildableMask` 1): `TileData` 기본값 1, 이 모드 타일 중
  `tile_deepsea`만 DEEP_SEA(2) → **深水区만 빠지고, 오퍼레이터가 설 수 없는 칸(`tile_forbidden`·`tile_fence_bound`)에도 떨어진다** — 관리자 결정 2026-10-15
  「공식대로」(공식 대조 13번). 그 장비는 아무도 못 줍고 남아 【莫非王土】 대상이 된다. 이 모드 지도에는 구멍·벽 칸이 없다. 옛 [ASSUMED](2026-10-15까지):
  유닛이 설 수 없는 칸(`groundPassable`도 원거리 `canStand`도 아님)은 뺐다. 테스트 「阿利斯泰尔 王权号令: a piece drops on a tile no operator can stand on…」.
- **줍기**: 장비마다 자기 칸(범위 `0-1`)에 오라(프리팹 `Talents/2`)가 있어, 그 칸에 선 오퍼레이터에게 `[char]` 버프를 준다 — 언제든(나중에 배치·재배치·이동해
  들어와도). 대상은 모든 직군의 오퍼레이터(직군 마스크 639: 소환물·장치 제외), 지상(`targetMotion` WALK_ONLY: 起飞 제외). 이미 장비를 든 오퍼레이터는 안 줍고
  장비는 그대로 남는다. 주우면 그 전투 동안 지니고 장비는 사라진다(InstantKill, 처치 아님) → 【莫非王土】의 활성화 대상이 준다.
  - 未装配刀片: ATK ×(1 + `2.atk` 0.3). 防护背心: DEF ×(1 + `2.def` 0.3).
  - 冲击式施术单元(`B_disarm[char]` → `B_attack_disarm[char]` → `B_instant[char]`): 스킬을 쓸 때마다 장전, 그 뒤 적에게 준 첫 피해가 `2.work_time` 0.1 s 창을
    열고, 그 피해와 창 안의 다른 피해마다 무출처 법술 `2.value` 800(`NoSourceDamage` `_multiplierByKey` false → `cnt`를 읽지 않음, ×1) + `2.not_combat` 10 s
    战栗. 800은 무출처라 다시 장전·창을 건드리지 않는다. 원소 손상은 이 「준 피해」에 들지 않는다(원소 피해는 `ON_AFTER_OUTPUT_ELEMENT_DAMAGE` 83만, 장비 템플릿은
    `ON_OUTPUT_DAMAGE` 11만 들음). 둘 다 공식 대조 14·15번(옛 [ASSUMED]).
- **놓인 장비의 이상 플래그** (2026-12-17, 공식 클라에서 확인): 프리팹 `CommonAbilities/Ability0`의 상시 버프 `enemy_vtmstr_equip_tr`가
  TARGET_FREE(2)·ALLY_TARGET_FREE(15)·UNMOVABLE_PRIVATE(22)·HEAL_FREE(7)를 켜고 기절·缴械·침묵·빙결(0·11·12·16)과 수면(콤보 SLEEPING)에 면역이다 —
  **무적(INVINCIBLE 5)은 없다**. 어느 쪽 선택기도 장비를 고르지 않지만(`TargetOptions._VerifyAdvanced`), 피해를 무효로 하는 것은 무적이거나 사라진 대상뿐이라
  (`Entity.OnTakeDamage` → `IsUnhurtableWithModifier`: 무적·사라짐일 때만 그 안에서 대상 불가를 봄) 선택기 없이 닿은 피해는 장비(HP 100·방어 0)를 깎는다.
  우리: `kitEquip`의 `boss:equip`이 `untargetable`·`noMove`·`healFree`와 면역(`EQUIP_IMMUNE`)을 준다. 선택기 없이 칸·주변을 도는 피해 가운데 공식이 이 플래그로
  거르는 것은 우리도 거른다 — 圣聆初雪(`char_1046_sbell2`) 눈의 들어설 때·S2 지속 피해(`sbell2_t1[enemy_enter]`·`[s2_dot]`의 `CheckAbnormalFlags`
  TARGET_FREE·INVINCIBLE·INVISIBLE, 하나라도 있으면 건너뜀; 2026-12-18 더 확인: `Attributes.GetAbnormalFlag`는 그 플래그의 이상 면역이 있으면 거짓 —
  반은신(反隐)은 INVISIBLE 이상 면역(`svash2_s_2[signal]`·`iana_t_1`·규정 아케인 `[immune_invisible]`)이고 저지되면 은신 버프가 꺼지므로 INVISIBLE은
  우리 `targeting.js enemyStealthed`와 같다 → `op-sbell2.js snowSpared`가 그것도 봄. 같은 체인에서 `IfNot` 뒤가 다 멈추므로 거르는 적은 감속
  `sbell2_t1[move_slow]`도 S2 지속 피해 버프도 안 받고(0.5초 트리거가 플래그·비행이면 감속을 거둠), `[enemy_enter]`·`[enemy_leave]`는
  `CheckMotionMode` WALK(모드가 같을 때만 참)라 비행 적도 감속·칸 지우기·S2 寒冷 없음; `[enemy_leave]`는 감속을 가졌던 적만 칸을 지우고 S2 寒冷을
  줌 — 다음 칸에 눈이 있어도 줌(옛 동작: 눈 없는 칸으로 나갈 때만). 재능 2 `sbell2_t2[hit_cold]`도 때린 적이 같은 세 플래그 중 하나면 寒冷 없음), 규정 시라쿠사 6(`act3autochess_bond_eff_siracusa_power[enemy]` `AOEDamage`의 TargetOptions —
  적 같은 편 ALLY_TARGET_FREE를 거름), 블레이즈 디 이그나이팅 스파크(`char_1040_blaze2`) S2 불타는 칸(2026-12-18 확인: 칸 리스너
  `BuffToEnemyTileListener._BuffToEnemy`가 `blaze2_s_2[on_tile]`의 감속·피해를 붙이기 전에 `_targetValidator`(적 편·지상, 고급 옵션 켬,
  `ignoreTargetFree` 꺼짐)로 다른 편 TARGET_FREE를 거름 → `op-blaze2.js burnTiles`에 `untargetable` 거름, [추정·엔진] 우리 플래그 하나가
  ALLY_TARGET_FREE만인 적도 거른다). 옛 동작(2026-12-17까지): `invulnerable`로 어떤 피해도 안 들어가고 다른 편 상태 이상도 안 붙었다. 테스트
  `enemies_bosses.test.js` 「… dropped equipment is inert …」·「real match path: 圣聆初雪's snow spares a piece …」, `kits_alt_t5.test.js`
  「real match path: 烛煌 S2 burning tiles spare a piece of 王权号令 …」.
  `kits_t6.test.js` 「real match path: 圣聆初雪's snow spares a 隐匿 enemy in effect …」.
  눈이 깔릴 때 이미 그 칸에 선 적(2026-12-24, 공식 클라에서 확인): 눈이 없던 칸에 첫 층이 생기면 칸 리스너가 새로 붙고, 붙을 때 한 번 칸을 훑는다
  (`AttachListenerToTileAbility.AttachToTile`과 `Sbell2AttachListenerToTileAbility._S1ApplyCachedSnowTileDict`: 새 칸이면 `Tile.AddListener` 뒤 리스너
  `OnRefresh`; `BuffToEnemyTileListener.OnRefresh`는 칸의 적 모두에게 `_buffsWhenEnemyEnter`) — 선 적이 걸어 들어온 것과 같은 `sbell2_t1[enemy_enter]`
  (UNIQUE: 재능 법술 피해 한 번·감속·S2 지속 피해, 위의 플래그·비행 거름 그대로)를 받는다. 이미 눈이 있는 칸에 층이 더 쌓일 때는 훑지 않는다(층수만
  올림, `_buffsWhenCasted` 없음). 눈이 지워지면(`[enemy_leave]`가 리스너를 뗌, `_clearBuffWhenTileListenerRemoved`) 남아 선 적의 버프도 끝나고 다음
  눈에 다시 맞는다. 우리: `op-sbell2.js addSnow`가 첫 층이 생긴 칸을 `unit.mem.snowFresh`에 적고 재능 틱이 그 칸에 선 적을 들어선 적과 같이 친다(옛
  동작: 칸에 들어설 때만). `sbell2_t1[enemy_character]`(`BuffToCharacterTileListener`)는 넣지 않음: `OnRefresh`·`OnLocatedCharacterUpdate`·`OnCasted`가
  모두 그 칸에 배치된 캐릭터(`Tile.GetCharacter`)에게만 붙이고 검증기가 적 편이라, 적 편 캐릭터가 없는 이 모드에서는 붙을 대상이 없다(`_useBlackList`는
  토큰을 거르는 검사). 테스트 `kits_t6.test.js` 「real match path: 圣聆初雪's snow hits an enemy standing on a tile when the tile gets its first layer …」.
  深水区 【水蚀】는 놓인 장비에 닿는다(2026-12-24, 공식 클라에서 확인): 칸 `tile_deepsea`(`DynamicBuffTileWithExtraOptions`가 `under_sea[tile]`을 붙임)의
  `_targetOptions`와 涨潮控制 스킬 深水(`sktok_tidectrl_3`)의 `GlobalAuraAbility` 검증기(`FilterBuffTargetValidator`: 적 편·지상·분류 DEFAULT,
  `under_sea[tile]`을 가진 대상에게 `sea_drown[enemy]`)가 둘 다 고급 옵션에서 `ignoreTargetFree`를 켠다 — `TargetOptions._VerifyAdvanced`는 이 값이 꺼져
  있을 때만 다른 편 TARGET_FREE를 거르므로 대상 불가 적도 받는다. 적의 분류는 늘 DEFAULT(`Unit.get_category`)이고 장비는 무적이 아니라 深水区 칸에
  놓인 장비는 초당 40 피해로 사라진다. 우리 `devices.js terrainFor`·`deepWaterDamage`가 `untargetable`을 거르지 않는 것이 공식과 같다(고친 것 없음).
  재발 방지: test/content/enemies_bosses.test.js, test/content/kits_alt_t5.test.js, test/content/kits_t6.test.js
- **黄金回响**: 【莫非王土】가 冲击式施术单元을 활성화하면 `enemy_vtlionk_s2`가 그 장비 칸에 `trap_185_vtlntw`(SpawnTokenOnTargetTile, 레벨 1 PHASE_0)를 놓고
  장비를 지운다. 적 진영 장치(토큰 프리팹 `_sideType` ENEMY, `pkgrps/btl_pfb_tokens_1`): HP 8000·ATK 425·DEF 150·RES 70(character_table), 일반 공격
  3.8 s마다 범위 `x-1`(자기 칸에서 맨해튼 2 이내 13칸) 오퍼레이터 1명(엔진 순서 저지자 → 도발 → 최근 배치 = HATRED_DES)에게 ATK 100 % 법술(Attack
  `_damageType` MAGICAL), 탄 `projectile_trap_vtlntw`(추적 10칸/s), 공격 클립 1.633 s·OnAttack 0.6 s(토큰 모델). 수명 없음 — 부서질 때까지 남는다(오퍼레이터가
  공격할 수 있음). 움직이지 않고 저지하지도 저지되지도 않는다. 부품(`part`: 처치 수·LP 없음, 시간 초과 때 누수 아님). 수치 경로: enemies.json 알리스테어
  `devices[]`(build-data `ENEMY_SKILL_DEVICES` — 연결은 클라 버프 템플릿에만 있음). 라운드 적 효과의 HP·ATK 배율은 子代처럼 **받지 않는다**(토큰 `Trap` — 적 룬은
  `Enemy`만; 2026-10-15, 옛 [ASSUMED]: `summonMods`로 받음).
  그림: 공식 토큰 모델(로컬 추출 `spine/token/trap_185_vtlntw`), 공식 이펙트와 장비 든 오퍼레이터의 버프 이펙트는 docs/rules/fx.md 「보스 토큰·장비 이펙트」.
- **옛 동작**: 빈 낮은 칸에만 떨어지고 아무도 줍지 않았다. 冲击式施术单元 활성화는 [黄金回响 대체] 보스의 다음 공격을 법술 + 3 s 缴械로 바꿨다. 테스트
  `enemies_bosses.test.js` 「阿利斯泰尔 冲击式施术单元…」 2건·「阿利斯泰尔 equipment…」·「阿利斯泰尔 王权号令: a piece may drop…」, 실제 판 경로
  `boss-patterns-real.test.js` 「real boss_6 field…」.
- **【莫非王土】 고르는 순서** (2026-10-15): 프리팹 `store`/`storeA`는 `AbilitySelectableGroup` — `_DoCastInternal`이 설정 순서대로 시전을 시도해 처음
  되는 갈래를 쓴다. 스킬 발동 조건(`GroupTrigger` AT_LEAST_ONE)은 「검(`enemy_vtmstr_mark[sword]`)이 있고 **그리고**(ALL) `hasSword` 원 안에 오퍼레이터」 또는
  「검이 아닌 장비(`mark[not_sword]`)가 있음」. ① `hasSword`(트리거 = 원 안 오퍼레이터, 반경 1 × `_scaleble` — [ASSUMED] 배율 = 보스 사거리 3.4, 검 탄이
  고르는 `s2range`와 같은 범위)는 놓인 장비 **아무거나**(`enemy_vtmstr_equip_tr`)를, ② 아니면 `noSword`가 조끼·冲击式施术单元(`mark[not_sword]`)을 고른다.
  배율 3.4 확인(공식 대조 11번): `EnemySkill.AssignData`가 스킬 블랙보드 `range_radius`, 없으면 `GetModeRangeRadius` = enemy_database
  `rangeRadius` 3.4 — `store`/`storeA`에 `range_radius` 없음.
  둘 다 HATRED_DES 최대 `max_target`(≤50 % 2) — 장비는 움직이지 않아(moveCursor 없음) 위협도가 모두 같고, 동률은 `WeightedTarget.CompareTo` →
  `Entity.CompareTo`(`instanceUid` 오름차순)라 **가장 오래된 장비 먼저**(2026-10-15, 옛 [ASSUMED]: 가장 최근 장비 먼저). 그래서 사거리 안에 아무도 없으면 검을
  건너뛰고 조끼·충격식을 쓰며, 검만 있으면 발동하지 않고 검은 남는다. 언제 발동하나: 고를 것이 있는 동안 공격 칸마다(2026-12-13 — 「적 스킬 = 일반 공격 차례」
  재능이 강제로 시전하는 스킬·등장 시전; 전에는 옛 가정의 주기 타이머). 옛 동작: 사거리와 무관하게 가장 최근 장비 — 아무도 없을 때 검이 헛돌고 사라졌다. 테스트 「阿利斯泰尔 莫非王土 order…」 2건.

## 캐주얼 규칙 모드의 리더 피해 상한 완화 (2026-10-15, 관리자 결정)
- 공식 限伤(보스전·숨겨진 핵심에서 리더에게 들어가는 `ceil(최종 피해) ≥ 300000`의 한 방은 통째로 무효, `server/sim/damage.js leaderHitLimit`, `docs/research/11-limits-official.md` §2)은 클래식 규칙 모드에서 그대로다.
  캐주얼 규칙 모드는 이 상한을 무효 대신 절삭으로 바꾼다(관리자 결정 2026-10-15, `ui.md` 「규칙 모드 — 클래식·캐주얼」; 공식에는 없는 규칙): 보스전 spec의 `flags.bossHitClamp`(`shared/ruleset.js simRuleFlags`)가 있으면 `leaderHitLimit`가 그런 한 방을 `min(피해, 300000)`으로 들여보낸다 — 리더 HP·공유 풀에 300,000이 들어가고 공로·BOSS_HIT 방송도 그 값으로 센다. 30만 아래의 한 방은 그대로, `ceil`이 선에 닿는 299999.2 같은 값도 올리지 않는다. 판정 위치는 클래식과 같다(모든 배율 뒤, 보호막·`hpDamage` 뒤 — 2026-12-13 공식 클라에서 확인: 게임 모드 `OnEntityApplyModifier`는 대상의 ON_TAKE_DAMAGE 뒤, 전에는 보호막 앞으로 봤다 — 「후회하는 영혼의 성배」; 부위가 넘기는 `loseHp`도 같음, 胄 드론 연결 몫은 예외). 무효가 아니므로 `hitCap` fx는 보내지 않는다.
  같은 날 처음 구현은 상한을 아예 껐다(큰 한 방이 그대로 들어감); 관리자 결정으로 같은 릴리스 안에서 절삭으로 바꿨다.
  임계 규칙 모드도 같은 절삭이다(관리자 결정 2026-12-23, 이유는 `ui.md` 「규칙 모드 — 임계」): 임계 매치의 전투 spec에 같은 `flags.bossHitClamp`이 붙는다.
- 플래그는 공식 값과 다를 때만 붙어 클래식 보스전의 spec은 바뀌지 않는다. 브라우저 전투(`clientCombat`)와 서버 검증이 같은 spec을 읽는다.
- 커스텀 규칙 모드(2026-10-18, 관리자 결정)는 상한 값(`flags.bossHitLimit`, 100,000–5,000,000)과 「제한 없음」(`bossHitLimit: 0`)을 더하고, 999중첩 상한도 풀 수 있다(`flags.noLayerCap`) — `shared/constants.js bossHitLimitOf`·`layerCapOf`, 규칙은 `ui.md` 「규칙 모드 — 커스텀」 전투.
- 확인: `test/match/ruleset-match.test.js`(실제 판, 999층 炎 보드 + 피해 ×2000: 최종 공세·숨겨진 핵심 모두 리더가 받은 가장 큰 한 방이 정확히 300000, 공유 풀 공로도 300000을 넘지 않고 `hitCap` 0), `test/sim/playtest6_limits.test.js` 「限伤 with the 休闲 ruleset's flags.bossHitClamp」(299999 그대로 · 299999.2 그대로 · 500만 → 300000 · `loseHp`도 절삭), 클래식은 그대로 `test/match/playtest6-limits.test.js`.

## 나무 버든비스트 승객 (2026-10-16, 관리자 제보, 클라 `DurbusAbility`)
- 대상: 일리온의 나무 버든비스트(伊利昂的木驮兽 `enemy_10159_mntrjn`, 엘리트·기계, 수배·특이 III `enemyeffect_16_8`). 도감 「无法被阻挡，可以装载最多5名乘客，
  每名乘客使移动速度下降一定比例」, 재능 블랙보드 `bus.max_cnt 5`·`bus.move_speed −0.2`·`bus.half_cnt 2`.
- 원본·옛 동작: 저지 불가만 있고 승객이 없었다(「passengers n/a」).
- 공식(EN 클라 프리팹 `Talents/bus` = `DurbusAbility`, 버프 템플릿 `enemy_mntrjn_add`·`_reduce`·`_mark`; 핫픽스 없음):
  - 탑승: `OnTick`이 버든비스트가 기절·빙결·부유·수면이 아닐 때 매 틱 `_SearchPassengers` — 승객이 `max_cnt` 미만이면 Selector가 적
    **한 명**을 고르고(`_maxTargetKey` `max_target`이 블랙보드에 없어 `_maxNum` 1; `AbilityStandard.UpdateTargets` → `FindTargets`), 그 한 명을
    TargetValidator(`_enemyLevelMask 3` = 일반·엘리트만, 리더 제외; `_motionMask 1` = 지상만)가 통과시키면 태운다 — 통과 못 하면 그 틱은 아무도 안
    탄다(공식 클라에서 확인 2026-12-08). Selector는 `CircleRange`(`PhysicsRange`의 하위 — 2D 물리 겹침이라 적의 충돌 원 0.1이 반경 0.5 원에 닿으면
    든다, 아래 「적 충돌 반경 0.1」)·같은 편·자기 제외·`machine` 태그 제외·선택 불가 제외·지상만(`_targetMotion` 1)이고 `_postFilter` 4
    HATRED_DES(도발 → 출구에 가까운 순, 염괴포 `Eat`과 같은 정렬). 탄 적은 `SetDisappeared` — 필드에서 사라져 움직이지도 행동하지도 않는다.
  - 감속: 승객마다 `enemy_mntrjn_add` → `enemy_mntrjn_move[stack]`(MOVE_SPEED MULTIPLIER, 블랙보드 `move_speed`) 한 스택. MULTIPLIER는 더해지므로
    1 + n × (−0.2), 5명이면 0 → 속성 하한 0.1(PRTS 数值范围 MOVE_SPEED 최소 0.1).
  - 하차: 버든비스트가 필드를 떠날 때(`OnDetached` → `ReleaseAllPassengers`: 격파·도달·그 밖의 제거) 모든 승객이 그 위치 ± `_randomOffsetBound` 0.2
    (축마다 균등)에 내려 버든비스트의 경로를 그 진행 지점부터 잇는다(`_useHostRoute`, 경로 + `cursorIndex`). 도달했으면 출구에서 내려 곧 도달한다.
    하차마다 `enemy_mntrjn_reduce`가 감속 한 스택을 되돌린다. 탑승·하차 이펙트 없음(`_effectWhenAddPassenger`·`_effectOnPassengerWhenRelease` 빈 값).
  - 외형: `enemy_mntrjn_mark`가 스택 수로 스파인 스킨 `default` → `half`(`half_cnt` 2 이상) → `full`(`max_cnt`)을 고른다.
- 로컬(`server/sim/content/enemies/special.js` `kitBus`): 위 규칙 그대로. 승객은 `hidden`(스냅샷에서 빠짐)·`pauseUntil = ∞`로 멈추고, 하차 때 버든비스트의
  경로 구간(`legs`·`legIdx`·`waitLeft`)을 복사한다. 감속은 버프 `ab:bus` 하나(`moveMul = max(0, 1 + n × move_speed)`), 하한 0.1은 엔진 전역 하한
  (아래 「이동 속도 하한 0.1」)이 맡는다. 클라처럼 탄 채로 사라진 승객의 스택은 남는다.
  원 안 판정은 `body.js colliderInCircle`(염괴포 `Eat`과 같은 함수), 정렬은 `targeting.js trigFirst`. '월장진'(`enemy_1302_ymtro_2`)도 같은 반경 0.5
  `CircleRange`지만 `_postFilter`가 없어(ALL) 물리 질의가 낸 첫째를 고르고 — 우리는 가까운 순 [추정·엔진: Unity 겹침 질의의 순서] —, Selector가
  비행 적도 받아(`_targetMotion` 3) 그 적이 뽑히면 지상만 받는 TargetValidator가 거절해 그 틱은 아무도 안 탄다. 버든비스트가 숨어 있는 동안(DISAPPEAR
  구간)은 태우지 않는다. 재발 방지: `test/content/enemies_bosses.test.js` 「…its circle reaches an enemy's collider (0.5 + 0.1)…」.
- 외형(로컬): 시뮬이 스택 수를 모델 형태 `half`(2 이상)·`full`(5)·없음으로 낸다(`e.form`, 소리·그림 없는 `phase` fx `kind: 'passengers'`; 스냅샷
  `UnitInfo.form`이라 나중에 만든 화면도 그 형태로 시작). 렌더는 `render/units.js` `SKIN_FORMS`로 그 형태를 같은 스켈레톤의 스파인 스킨으로 입힌다
  (`SpineActor.setSkin`: 기본 스킨 = 자전거와 운전자(GuysA), `Half` = 승객 둘(GuysB·GuysD), `Full` = 다섯(GuysB~GuysF); 클립은 그대로).
  격파·도달로 모두 내리면 기본 스킨으로 돌아간다([추정] 쓰러지는 동안 승객 모습이 사라짐 — 하차마다 스택이 줄고 `mark`가 스택 수로 스킨을 고르므로; 쓰러지는 중에도 `mark`가 도는지는 안 읽음).
- 확인: `test/content/enemies_bosses.test.js` 「enemy_10159_mntrjn …」 6건(탑승 대상·감속·최대 5명·기절 중 안 태움·격파 하차·도달 하차·형태),
  `test/sim/bus-passengers.test.js`(실제 판: 수배 카드 → 실제 웨이브에서 탑승·감속·격파 하차), `test/render/bus-skin.test.js`(실제 스켈레톤에서
  스킨별 승객 슬롯, 형태 fx → 스킨, 나중에 만든 화면). golden: 이 적이 나오는 roster-012·roster-033·standin-05가 움직였다(형태 fx 2개씩). [화면 미확인]

## 이동 속도 하한 0.1 (2026-10-16, PRTS 数值范围)
- 공식: PRTS 数值范围 MOVE_SPEED 최소 0.1, PRTS 游戏数据基础 移速의 이동 속도 하한 0.1. 감속·MULTIPLIER가 아무리
  겹쳐도 이동 속도 속성은 0.1 아래로 내려가지 않는다.
- 원본·옛 동작: 하한 없음(`moveSpeed = max(0, …)`): 停顿(×0.2)에 감속이 겹치거나 喷气人의 −90 % 제동이 걸리면 0.1보다 느리게 걸었다. 나무 버든비스트
  키트와 望의 连星 감속(`op-wang.js` `addWangSlow`)만 자기 감속에 하한을 따로 뒀다(望의 것은 그대로 둠: 엔진 하한과 결과가 같다).
- 로컬(`server/sim/units.js` `moveSpeedOf`, `constants.js` `MOVE_SPEED_MIN`): 기본 이동 속도가 0보다 큰 유닛의 최종 이동 속도를 0.1 이상으로 올린다.
  `noMove` 상태(束缚·地面束缚·형태 전환 정지)는 0 그대로 — 이동은 그 플래그에서 먼저 멈추고(`ai.js`), 키트의 「멈춰 있음」 판정이 0을 본다. 기본 0인
  고정 적은 0 그대로.
- 확인: `test/sim/playtest6-combat.test.js` 「移动速度 never drops below 0.1 …」. golden: roster-005·011·015·016·018·020·021·027·033·036·038·043·044·045·046,
  bond-deputShip-high·bond-swiftShip-low, fields 보스 13개(boss_1~6·hidden-boss_8~10), matches 8개, standin-04·05·08, diy-005·009가 움직였다
  (0.1 아래로 느려지던 적이 그만큼 빨라짐).

## upstream 0.2.5–0.3.1 버그 수정 이식 — 전투 (2026-10-17)

upstream v0.2.4 뒤 버그 수정 커밋 중 우리에게도 같은 버그가 있던 전투 쪽(관리자 결정 2026-10-17). 패치가 붙으면 그대로, 아니면 손으로 옮겼다.

### 忍冬 追凶은 첫 타에도 추가 피해 (upstream `b87fcb3a`)
- 문제: 忍冬(오퍼레이터) 재능 追凶이 적마다 첫 피해 순간을 기록만 하고 돌아가 첫 타에는 법술 추가 피해가 없었다.
- 근거: PRTS 忍冬 재능 备注(첫 피해도 추가 피해를 받음). 수치는 생성된 재능 블랙보드(`atk_scale` 0.3, `interval` 10) 그대로.
- 동작(upstream 그대로): `kits/ops/op-vulpis.js` — 첫 피해에 시각을 기록하고 같은 순간 추가 피해까지 준다. 10초 창은 그 첫 피해부터 고정
  (다시 맞아도 늘지 않음), `vulpisHunt`·`addition` 태그와 재진입 가드는 그대로.
- 테스트 `test/content/vulpis-first-hit.test.js`(upstream 그대로: 두 형태·모듈·스킬 전부의 첫 타, 적별 창), `test/content/kits_t3.test.js`(频次형 적: 모든 공격에
  추가 1회). golden: roster-007·009·026·039, bond-soloShip-low·bond-yanShip-low, matches coop2-NORMAL-3·coop3-ABYSS-5·coop4-ABYSS-7·
  coop2-NORMAL-1-coverage-standins(忍冬이 나오는 판의 첫 타 피해가 늘어 처치·이후 선택이 바뀜).

### 风丸 <替身> 상태는 공중 적도 친다 (upstream `e54ac351` 중 风丸 부분)
- 문제: 风丸(오퍼레이터) 특성 <替身> 상태에서도 근접 프로필의 `canHitFly` false 그대로라 사거리 안 비행 적을 무시했다.
- 근거: PRTS 风丸 특성 备注 「<替身>状态下可对空，由技能产生的召唤物不可对空」. 归溟幽灵鲨의 替身은 평타가 없다(`dollNoAttack`, 그대로).
- 동작(upstream 그대로): 키트 `op-kazema.js`의 `trait: { dollHitsFly: true }`, `targeting.js canTargetEnemy`가 그 플래그 + `unit.trait.doll`(替身
  상태)일 때 비행 적을 대상으로 둔다. 본체와 S2가 소환한 替身(자기 프로필을 가진 소환물)은 여전히 못 친다. upstream 같은 커밋의 보상 제안 유지 부분은 받지 않음
  (보류 — 관리자 결정 2026-10-17).
- 테스트 `test/content/kits_t1t2.test.js` 「2_11 风丸: the trait's <替身> hits air units …」(upstream 그대로). golden 변화 없음(风丸 替身이 비행 적을 만나는 판이 없음).

### detmath `powi`의 0 밑 부호 (upstream `ad7e3e98`)
- `server/sim/detmath.js powi`가 밑이 ±0일 때 `Math.pow`의 정확한 값을 돌려준다((−0)¹ = −0, (−0)⁻¹ = −∞ — 배정밀도 두 겹 합이 −0 부호를 잃던 것).
  실제 판에는 안 생긴다(호출부의 밑·지수가 음이 아님). 테스트 `test/sim/detmath.test.js`, golden 변화 없음.

### 점 적의 칸 = 짝수 쪽 반올림, 적은 필드 가장자리 2^-20 안쪽 (upstream `119a0488`)
- 문제: 점 적(거대 보스 아님)의 칸을 `Math.round`(.5는 올림)로 셌고, `_clampPos`가 적을 정확히 필드 가장자리(`c1 + 0.5`·`r1 + 0.5`)에 묶어, 오른쪽·아래
  가장자리로 밀린 적이 필드 밖 칸(열 `c1 + 1`·행 `r1 + 1`)으로 판정되어 범위 칸에서 빠졌다.
- 근거: PRTS 作战机制 「受击方坐标经round函数取整(四舍六入五成双)得到其所属格坐标」. 클라 `FP.Round`도 .5에서 짝수(위 「盟约·특질·장비·생성기 2라운드」의 탄 수 `RoundToInt` 항목).
- 동작(upstream 그대로): `detmath.roundHalfEven`을 `body.js`(`posKey`·`bodyOnTile`·`bodyTileReach`)·`battle/queries.js` 적 색인·`targeting.js tileKeyOf`에.
  `battle/spawns.js _clampPos`는 가장자리에서 `FIELD_EDGE_INSET`(2^-20칸, `constants.js`) 안쪽에 묶어 가장자리 적이 늘 가장자리 칸에 선다.
  `Math.round(x.x / x.y)`를 쓰는 다른 곳(ai·blocking·deploy·economy·devices·bosses·적 키트·오퍼레이터 키트 등 50곳 남짓, 아군·장치 칸이 대부분)은 upstream도
  바꾸지 않아 그대로 둔다.
- 테스트 `test/sim/hit-tile-round.test.js`(upstream 그대로), 필드 밖 좌표에 탐침을 두던 `test/content/kits_t6.test.js` 异客 S3 한 줄을 필드 안으로(upstream 그대로).
  golden: roster-035·standin-04(가장자리에 밀린 적이 이제 가장자리 칸에서 맞음).

### 적 충돌 반경 0.1 — 평타·스킬 공격 범위 (관리자 결정 2026-10-17, upstream `5bf337a5` + `cf229a9c` 각색)
- 규칙: 오퍼레이터의 **평타 범위와 스킬 공격 범위**(스킬이 치거나 고르는 칸, 특성·재능 범위, 범위 오라)는 적의 0.1 충돌 원이 범위 칸에 걸치면 든다 —
  중심이 칸 경계 밖 0.1 안이면 맞는다. MANUAL 스킬 **자동 발동의 rangeId 칸 검사**와, 클라가 적의 **지금 칸**으로 보는 **칸 규칙**(지형, 칸 리스너
  장판, 칸 선택기, 「所在格」)은 위치의 칸(점) 그대로. 칸에 놓인 효과라도 클라가 범위 선택기(물리 겹침)로 고르는 것은 충돌체(아래 「칸 효과」).
  저지·스플래시(중점 판정)와 이동은 그대로. 거대 보스는 히트 사각형이 충돌체(원 안 더함).
- 근거: PRTS 作战机制 「关于碰撞体积与远程索敌，碰撞箱碰撞是为最常用的方式，索敌抬手等均使用碰撞箱」. 공식 클라(관리자 노트): 적 프리팹 루트의
  `CircleCollider2D` 반경 0.1(트리거, ENEMY 층). 평타 탐색 `RangeSelector` → `PhysicsRange` → `Box2dPhysicsUtil._OverlapCollider` →
  `Physics2D.OverlapAreaNonAlloc`(범위 칸 상자 = 칸 경계 그대로) — 적 원이 상자에 걸치면 잡힌다. 탐색 때마다 그 목록의 첫째를 다시 고르고(`SelectorTrigger.Search`,
  EN 클라 오퍼레이터 공격 선택기의 `_keepTarget` 전부 0), 「놓을 때 점」 검사(`PhysicsRange.CheckTargetIn`)는 평타에 안 쓰인다 → 잡기·놓기 모두 충돌체.
  반면 위수협약 자동 조작의 rangeId 갈래(`_DefaultTriggerSkill` → `LitePhysicsUtil.FindTargetsInBox`)는 `_CheckContainsPosition`으로 적 위치 한 점의 칸만 본다.
  upstream은 발동 검사까지 충돌체로 바꿨다 — 그 부분은 받지 않음(공식과 다름).
- 동작:
  - `constants.js ENEMY_COLLIDER_RADIUS` 0.1(아군 `ALLY_COLLIDER_RADIUS` 옆; 프리팹 원이 다른 적은 자기 반지름 — 「규정 적·보스」 「적마다 다른 충돌체 반지름」). `body.js colliderKeys`·`bodyInRange`·`bodyInRangeTile`(충돌체), `bodyKeys`·
    `bodyInKeys`·`bodyOnTile`(점) 그대로. 틱마다 만드는 적 색인이 둘: 범위 버킷(충돌 원이 걸친 칸 모두, 한 적이 여러 칸이면 `_ebMulti`)과 칸 버킷(위치의 칸).
  - `Battle.enemiesInKeys`·`unitsInGrid` = 충돌체(평타 `ai.js acquireTargets`, 스킬·키트의 범위 선택, 범위 오라, 특성 범위). 새 `Battle.enemiesOnTiles`·
    `anyEnemyOnTiles` = 점. 반경 효과는 중심 거리 그대로이고, PRTS가 碰撞判定이라 적은 둘만 `foesInColliderRadius`(반경 + 0.1): 蕾缪安 포탄, 克莱门莎 S2 1.1 스플래시
    (`cf229a9c`).
  - `skills.js`: 기본 전략의 rangeId(`_autoDefault`)·키트 규칙 `CUSTOM_RANGE`·`SKILL_RANGE`·`ACTIVE_RANGE`의 발동 칸은 `enemiesOnTiles`/`anyEnemyOnTiles`(점).
    rangeId가 없는 기본 전략·SEARCH·TAKE_DAMAGE(공격 트리거 탐색 = 「공격 중」)와 내용물 발동 범위(`addTriggerRange`, 공격 범위의 연장)는 충돌체.
  - 키트: 공격 범위(`rangeKeySet`)·스킬 범위로 대상을 고르거나 거르는 곳은 `bodyInRange`(upstream이 바꾼 키트 + 우리 락락 S2 고정 대상·평타 방향 유지
    `ai.js holdFaceTarget`). 领主 원거리 80 %의 「자기 칸·앞 칸」 판정도 충돌체(`professions.js lord`, upstream 그대로).
  - **칸 효과**(관리자 결정 2026-10-17, 클라 프리팹 대조): 처음에 점으로 남긴 아홉 곳을 클라 프리팹·코드로 다시 봤다. 클라는 칸 효과를 두 길로 고른다 —
    범위 선택기(`SelectorTrigger`/`AdvancedSelector` + `ConstBoxRange`·`AutoLoadBoxRange` = `PhysicsRange`, 평타와 같은 물리 겹침)면 충돌체,
    적의 지금 칸(`Enemy._UpdateCurrentTile` → `Map.GetTile`(위치) → `Tile.AddEnemy`/`RemoveEnemy` → `OnEntityEnter`/`Leave` → `ITileListener`,
    `Tile.GetEnemies`/`GetEntities`)이나 `LitePhysicsUtil._CheckContainsPosition`이면 점.
    - 충돌체(`bodyInRangeTile`·`bodyInRange`·`enemiesInKeys`): 瑕光 S2 「자신이 선 칸」 수면(`skchr_blemsh_2/Sleep`: 선택기 + `ConstBoxRange`),
      克莱门莎 S3 포격 5칸(CN 클라 `projectile_chr_clemnt_s3`: 선택기 + `x-5` 상자 범위 — 클래스 이름은 필드로 맞춤), 望 S3의 棋子 발동(`sktok_wang_3`
      `SkillTrigger`: `x-1`)·폭발(`sktok_wang_2/3` 선택기 + `PhysicsRange`).
    - 범위 선택기라도 점(2026-12-11, 공식 클라에서 확인): `AdvancedSelectorBaseOnOwnerTile`은 범위로 모은 뒤 `OnPostFilter`가 지금 칸(`get_rootTile`)이 주인의 칸과 다른 대상을
      뺀다 — 스와이어 디 엘리건트 위트의 샴페인 폭탄, 왕 S1·S2의 바둑돌 발동(`sktok_wang_1/2` `SkillTrigger`). 왕의 跟子(`WangStoneHitBehaviour._checkTargetRootTile`)와 같이
      `body.js atRootTile`. 10-17에는 이 거르기를 못 보고 충돌체로 두었다. EN 클라에서 이 클래스를 쓰는 다른 프리팹(도로시·로빈·프로스트의 덫)은 이 모드에 없다.
    - 점: 烛煌 S2 불붙은 칸(칸 리스너 `blaze2_s_2[on_tile]`/`[leave_tile]`), 圣聆初雪 눈 칸의 네 효과 모두 — 감속·들어설 때 피해·S2 초당 피해·떠날 때 寒冷과 눈
      지움(칸 리스너 `sbell2_t1[enemy_enter]`/`[enemy_leave]`), 乌尔比安 S3 닻 정지 칸(`TileSelector` 필터 `ULPIA_SKILL_3` → `Tile.GetEntities`; upstream도
      `enemiesOnTiles`), 突袭 맹약의 1-1 근접 판정(`CheckHasEnemyInRange` → `LitePhysicsUtil.CheckOverlapInBox` → `_CheckContainsPosition`).
- **[ASSUMED]**: 범위 오라·스킬 효과 칸·특성 범위가 평타처럼 프리팹 선택기(물리 겹침)를 탄다는 것(공식 클라에서는 평타 선택기만 직접 확인, 스킬 쪽은 일부만 따라감).
  PRTS가 碰撞判定이라 적지 않은 반경 효과는 중심 거리. `enm_pfb_0.ab` 밖 적 프리팹의 반경도 0.1이라고 봄.
- 테스트 `test/sim/collider-range.test.js`(새로: 기하, 저지자가 범위 끝 칸에 있을 때 막힌 적은 칸 밖이라 저격수가 못 침, 범위 끝에서 0.05 밖은 평타가 맞고 0.15
  밖은 안 맞음, **같은 적이 rangeId 스킬은 안 켬**(칸 안으로 0.1 들어오면 켬)·rangeId 없는 스킬은 켬, `foesInColliderRadius`, 색인 400자리, 실제 경로
  BattleSpec + 실제 웨이브(烛煌 S3): 충돌체로만 범위에 든 적을 잡아 치고, 자동 시전은 매번 rangeId 칸 위에 선 적이 있을 때). 기하가 0.1 움직인 테스트:
  `test/content/kits_t6.test.js`(异客 S3), `test/sim/feedback1-tank-triggers.test.js`(공격 범위는 충돌체·발동 칸은 점), `test/sim/feedback1e-skillrange.test.js`,
  `test/sim/feedback5-lemuen-s3-wait.test.js`, `test/sim/hit-tile-round.test.js`, `test/content/op_clemnt.test.js`, `test/local-patch-diy.test.js`(LOR-Y: 스킬을
  처음부터 켜서 원거리 타격이 생기게). golden: 6개 계열 전부(roster 49/49, bonds 46/46, fields 22/22, matches 20/20, standins 10/10, diy 11/11) — 범위 가장자리
  0.1 안의 적을 이제 치므로 모든 전투의 피해·처치가 바뀜. 칸 효과 다섯(`test/sim/collider-tile-effects.test.js`: 경계 0.05 밖은 효과, 0.15 밖은 없음, 望은
  모서리 대각선으로 跟子 칸을 피함): golden roster-006·008·039, bond-investShip·kjeragShip·victoriaShip-low(琳琅诗怀雅·瑕光), coop2-NORMAL-70-diy
  (琳琅诗怀雅·望), diy-010(克莱门莎).

### 驭械术师 평타 = 본체 한 방 + 부유 유닛 추가 피해, 재배치 때 램프 초기화, 洛洛 S2 고정 대상 (upstream `823e3d0a` `e0f37718` `a451ddcf` `7434e9ea` `f567e804`)
- 문제: 엔진이 驭械术师(메카 캐스터) 평타를 부유 유닛 램프(0.2 → +0.15 → 1.1배) 한 방으로 **대신**해, 본체의 100 % 공격이 없었다. 재배치해도 램프·대상별 배율이
  남았고(`installFunnel`이 한 번만), 洛洛 S2 「자부차액」의 고정 대상은 본체 사거리를 벗어나면 바뀌었고, 스킬 전에 쏜 탄이 풀린 부유 유닛 램프를 건드렸다.
- 근거: PRTS 分支特性信息 驭械术师 「额外伤害」(부유 유닛 피해는 공격에 더해지는 추가 피해), 재배치·대상 변경 때 램프 초기화(같은 문서). 洛洛 S2 문구
  「锁敌后直至敌人被击杀或技能结束」.
- 동작(upstream 그대로, 손 이식):
  - `ai.js resolveHit`: 프로필 `funnelMul`(부유 램프, `professions.js funnel`)이 있으면 본체 1.0배 `isAttack` 한 방 + 부유 유닛 추가 피해(`addition`·`funnel` 태그,
    `isAttack` 아님, 같은 `attackId`). 부유 유닛이 늘어도(`hits`) 본체는 하나.
  - **붙은 부유 유닛은 제 탄으로 친다** — 공식 클라에서 확인(2026-12-11; 전: 본체와 같은 착탄 순간, 램프도 그때). 공격 능력이 대상에게 시전되면(`ON_ABILITY_CAST_ON_TARGET`) 특성 버프(`cammou_tr`·`kjera_tr`·
    `malist_tr` …)의 `TriggerAbility`가 `Funnel` 능력을 시전하고(荒芜拉普兰德는 `MultiFunnelsNormalAttack`이 `_funnelActions`를), 그 능력은 클립도 쿨도 없어(`_timeMode` 2) 한 프레임만 기다린 뒤 제 투사체를 쏜다 →
    본체 탄보다 **한 단계 뒤**에 부유 유닛 자리(`_mountPointType` 5·6·8)에서 속도 10으로 나가 제 시각에 맞는다(가까우면 본체보다 먼저). 荒芜拉普兰德 기본 모드 것은 붙는 투사체(`AttachToTarget`)라 타격 두 단계 뒤.
    램프는 **시전 때** 한 칸 오르고 그 배율을 탄이 싣고 간다(`FunnelNormalAttack`·`MultiFunnelNormalAttack`의 `OnCastOnTarget` → `CammouTrait.SetFunnelAtkScale`·`MultiFunnelTrait.SetNormalAtkScale`) — 날아가는 동안 재배치해도 새 램프를
    건드리지 않는다. 부유 유닛마다 한 칸씩이고, 荒芜拉普兰德만 한 공격에 한 칸(`_normalAttackMultiFunnelsButSingleAbility` → 프로필 `funnelOnce`). `ai.js droneShots`·`droneHit`, 데이터 `shot.*.drone`(`op_projectiles.py drones`).
  - 至简: 램프는 대상별 맵이 아니라 특성의 하나다(위와 같은 함수; 키트의 `funnelMap`을 뺐다). 재능 [홀연히 깨닫다]는 피해마다 따로 굴린다(`malist_t_1` `ON_CALCULATE_DAMAGE`; 전: 한 공격에 한 번). S2는 한 시전의 두 발(`_additionalTimes` 1, `Skill_2`의
    둘째 OnAttack 0.2초 뒤)이고 발마다 `Funnel_s2`가 제 탄을 쏘며 램프가 한 칸씩 오른다(전: 네 피해가 한 순간, 한 칸).
  - 荒芜拉普兰德(라플란드 더 데카덴차) S1·S2의 풀린 부유 유닛 — 공식 클라에서 확인(2026-12-12; 전: 그녀의 공격마다 같이 쳤고, S2는 본체 탄이 닿을 때): 두 모드의 공격은 `MultiFunnelRemoteAttack`에 **`_alwaysUseFunnelSelector` 1** —
    공격은 본체 탄만 쏘고 유닛을 풀지 않으며, 유닛은 **매 틱**(그녀의 공격 쿨·기절·缴械와 상관없이, `OnTick`) 나가 있지도 복귀 대기 중이지도 않으면 제 선택기로 스스로 나간다. 그 뒤는 위 풀린 유닛과 같다(제 투사체 차례·공격 간격,
    제 램프 기록, 본체 사거리를 벗어나도 유지, 대상을 잃으면 남은 시간만큼 복귀 대기). 선택기는 유닛마다 따로 무작위라 여럿이 한 적을 고르기도 한다(전: 서로 다른 적을 먼저 골랐다). 피해는 스킬 피해(`whitw2:drone`, `isAttack` 아님; 골든글로우·쉐라와 같은 갈래). `op-whitw2.js freeDrones`.
    - S1: 선택기는 전장 전체의 **멈춰 있는 적** 가운데 무작위(`STAY_STILL_RANDOM`)이고, 없으면 나가지 않는다(전: 사거리 안 적을 침). 대상이 움직이기 시작하면 놓는다(`Whitw2S1HitBehaviour._CheckProjectileInValid` → `Enemy.IsStayStill`:
      이동 상태가 아니거나 그 안에서 대기 중이고, 순간이동·불균형·등장 중이 아님 — `targeting.js staysStill`, 쥐서우 【명력】도 같은 함수). 본체는 자기 사거리(3-1)에서 친다(전: 공격이 전장 전체를 골랐다). 수는 1 + 패시브 1(`whitw2_s1[passive]`이 이 모드에도 더함) + 头狼 3단계 1.
    - S2: 유닛 능력의 시간 방식이 공격 시간(`_timeMode` 0; S1은 지정값 0)이라 시전이 **그녀의 다음 공격 이벤트**(휘두름의 OnAttack 프레임 — 헛스윙도)까지, 길어도 공격 간격만큼 기다렸다가 처음 고른 대상이 살아 있으면 그때 투사체를 만든다
      → 첫 타격은 공격 이벤트 한 단계 뒤. 시전은 빨라도 시작 + 공격 간격에 끝나 그 전에는 다시 나가지 않는다(`EasyToStartAbility.WaitForNextEvent`, `RangedAttack.OnWaitForPostDelay`). 공격 이벤트는 `linkcast.js hearStrike`가 적는 `Unit.attackEventAt`.
    - 头狼 2단계의 특수 능력 무효는 **부유 유닛의 피해에만** 붙는다(`whitw2_t[try_silenced]`는 모든 모드의 `Funnel` 능력의 버프이고 본체 공격에는 없음; 전: 본체 탄에도).
    - 기본 모드 유닛 투사체(`_funnel_1`~`_3`)는 공격 대상의 자리에 닿는 순간 반경 0.0001의 충돌체로 적 하나(`_maxHitNum` 1)를 찾는다(`HitBehaviour.OnProjectileReached`) — 보통 그 대상이다. 그 점에 여러 적이 겹쳤을 때 누구인지는 물리 엔진의 순서 [추정·엔진]: 공격 대상으로 둔다.
    - 재발 방지: `test/sim/funnel-body.test.js` 「Whitw2 S1 on」·「Whitw2 S2」, `test/content/kits_alt_t6.test.js` 「6_18 荒芜拉普兰德 S1 / S2」.
  - 데이터에 쏘는 자리가 없는 시험용 유닛은 본체 자리에서 예전 종류별 속도로 난다. 시험 `test/sim/funnel-body.test.js`(락락의 부유 유닛 탄이 먼저 닿아 보호막을 벗김, 至简 S2 두 발, 쉐라 S2 첫 타격 두 단계 뒤),
    `test/sim/funnel-redeploy.test.js` 「a drone's shot carries the scale it was cast with」, `test/content/rockrock-s2-lock.test.js`(타격 간격).
  - `installFunnel`: 일반 배치(재배치·부활 포함)마다 대상·램프·대상별 맵 초기화, 자유 이동(`deploy`의 `move: true`)은 유지.
  - 耶拉(두 형태) S2: 본체 평타는 사거리 안에서 그대로, 그동안 부유 추가 피해는 끔, `1 + attack@cnt`개의 풀린 부유 유닛이 스킬 피해(`kjera:drone`). 램프는
    공식 클라에서 확인(2026-12-04): 그녀의 평타 부유 유닛은 특성의 램프 **하나**(마지막 대상·배율 `m_mainFunnelData`)를 시전 때 올린다(`MultiFunnelNormalAttack.OnCastOnTarget`
    → `MultiFunnelTrait.SetNormalAtkScale`, 쉐라 프리팹에 `_normalAttackMultiFunnelsButSingleAbility` 없음) — 직업 기본 램프와 같은 꼴이라 키트의 대상별 맵(`funnelMap`)을 뺐다.
    풀린 유닛은 유닛마다 제 기록(`SetFunnelAtkScale` `m_funnels`: 같은 대상이면 +delta, 다른 대상이면 init, 상한 max; 고정·스킬 시전을 넘어 이어지고 배치마다 비움)으로
    치고, 배치 뒤 처음 친 유닛(`m_modeFirstFunnel`)이 주 유닛이 되어 특성 램프를 이어받고 멈출 때(대상을 잃음·스킬 끝) 되돌려 준다(`OnProjectileStop`); 주 유닛이 없을 때
    다른 유닛이 먼저 치면 첫 유닛을 주 유닛으로 적기만 한다. 골든글로우와 같은 길(`kits/shared/funnel.js` `funnelHitScale`·`funnelStopRamp`). 전에는 두 유닛이 대상별 램프
    하나를 같이 썼고(같은 틱 같은 대상이면 한 칸), 스킬 끝에 시작 때의 맵을 되돌렸다. 시험 `test/sim/funnel-body.test.js` 「耶拉 S2: each drone ramps on its own record」,
    `test/sim/funnel-redeploy.test.js` 「the single trait ramp restarts on redeployment」.
  - 쉐라 S2의 한기 굴림은 타격마다 **피해보다 먼저**다(2026-12-23) — 공식 클라에서 확인: 본체 공격의 `_activeBuffs`는 `kjera_s_2`, 두 부유 능력
    `Funnel_0`·`Funnel_1`의 것은 `kjera_funnel_s_2`(같은 템플릿)이고, 투사체는 맞힌 대상에 버프를 붙인 뒤 피해를 돌린다(`Projectile.ActionController.OnHitTarget`).
    그래서 한기를 동결로 바꾸는 그 타격이 이미 내려간 마법 저항(−15)으로 들어가고, 취소된 타격·대상을 쓰러뜨리는 타격도 굴린다. 전에는 피해 뒤에 굴렸고, 부유 유닛의
    타격이 부른 피해('단현지음'/'열관지음' `enemy_9023_acdums`의 파동)에 그녀가 쓰러지면 비워진 대상을 읽다 오류가 나 그 굴림이 빠졌다. 그녀가 그렇게 쓰러지면 남은 유닛은 치지 않는다
    (`MultiFunnelHitBehaviour._CheckProjectileInValid`: 출처가 죽으면 멈춤). 재발 방지: `test/sim/funnel-body.test.js` 「a drone's hit that kills its caster」(풀린 부유 유닛 키트 모두)·
    「a hit rolls its cold before its damage」.
  - 洛洛 S2: 풀린 부유 유닛 하나가 스킬 피해(`rockr:drone`). 램프는 유닛 자신이 들고 있어 스킬 전 탄이 바꾸지 못함. 스킬이 끝나면 램프를 특성에 돌려줌.
  - 두 S2의 풀린 유닛이 나가고 치는 때 — 공식 클라에서 확인(2026-12-04, S2 모드 `MultiFunnelRemoteAttack`의 `_funnelActions` → 투사체
    `projectile_chr_rockr_funnel_s2`·`projectile_chr_kjera_funnel_s2_1`·`_2`의 `MultiFunnelHitBehaviour`; 클릭 S2와 같은 꼴, rules/diy.md 「클릭」): 그녀의 공격이
    나갈 때(`DoCastOnTargets`) 나가 있지 않은 유닛이 모두 그 공격의 대상에게 풀린다(耶拉의 둘은 처음에 같은 적에게). 그 적이 죽거나 대상 조건(`_targetOptions`)에서
    벗어나거나 그녀가 쓰러지거나 스킬이 끝날 때까지 본체 사거리 밖이어도 그 적에 붙어 있고, 그 뒤에는 그녀의 다음 공격을 기다린다(전에는 스킬 시작에 바로, 대상을 잃으면
    곧바로 사거리 안 첫 적에게 다시 붙었고, 耶拉의 둘은 서로 다른 적을 골랐다). 타격은 능력의 타격 순간이 아니라 유닛 자신의 투사체 차례다(2026-12-11 공식 클라에서 확인, `kits/shared/funnel.js` `droneOut`·`droneTurn`):
    그녀의 공격으로 풀리면 그 타격 **두 단계 뒤**에 첫 타격(유닛 능력이 한 프레임 뒤 투사체를 만들고, `AttachToTarget`은 첫 차례에 닿으며 `_waitFirstPeriod` 0이라 그 차례에 침; 전: 같은 단계), 스스로 나가면 다음 단계. 그 뒤
    공식 틱(1/30초보다 조금 짧음)으로 주기를 센다 — 다중 유닛(쉐라·락락·골든글로우)은 주기가 `Entity.attackTime` − 한 프레임이고 나머지를 넘기지 않아 간격이 프레임에 맞으면 꼭 그녀의 공격 간격(1.3초 → 39단계; 전: 38), 클릭은 주기가
    `attackTime`이라 한 단계 길다(`FunnelHitbehaviour.Init`; 전: 간격 그대로). 간격이 바뀌면 진행 비율 유지(`OnAttackTimeChanged` → `ResetButKeepProgress`; 전에는
    그녀의 간격 그대로, 타격 때 정한 대기). 洛洛 투사체의 `_maxHitNum` 1은 쓰이지 않는다(`_hitNumType` 2 = 제한 없음). 그녀의 기절 등은 이미 붙은 유닛을 멈추지
    않는다(투사체가 따로 틱). 그녀가 공격할 수 없을 때(`canUseAtkOrCbt` 거짓: 기절류·缴械) 그 공격의 쿨이 준비되면 나가 있지도 복귀 대기 중이지도 않은 유닛이 자기
    선택기의 첫 대상에게 곧바로 나간다(2026-12-04 공식 클라에서 확인, `MultiFunnelRemoteAttack.OnTick` → `CastDirectly`, 두 프리팹에 `_alwaysUseFunnelSelector` 없음).
    복귀 대기는 대상을 잃고 멈춘 유닛의 타격 타이머 남은 시간 − 한 프레임(`MultiFunnelHitBehaviour.StopProjectile` → `MultiFunnelTrait.DelayToRestore`, 고정 프레임
    max(1, 반올림)) — 그녀의 공격으로 풀릴 때는 무시(`IsFunnelActive(…, true)`). 전에는 기절 중에 나가지 않았다. 골든글로우·클릭과 같은 길(`kits/shared/funnel.js`).
    시험 `test/content/rockrock-s2-lock.test.js` 「the drone goes out with one of her attacks」·「re-times」·「while she cannot attack」, `test/sim/funnel-body.test.js`
    「耶拉 S2: both drones go out」·「耶拉 S2: stunned」.
  - 荒芜拉普兰德 S1(토글)은 본체 + 두 부유 추가 피해, S3 드론은 자기 경로 그대로(S3 중 본체 평타는 아래 「荒芜拉普兰德 S3 중에도 본체 평타」). 澄闪 부분은 우리 풀에 없음.
- 테스트 `test/sim/funnel-body.test.js`(upstream에서: 일반·정예 5명, 洛洛 저항·횟수 체력·보호막, 至简 S2, 耶拉 S2, 荒芜拉普兰德 S1·S2, 장비·시라쿠사 굴림,
  처치; 澄闪 줄은 뺌, 우리 투사체 비행 시간에 맞춰 관찰 시간을 늘림; 새로 실제 경로 BattleSpec + 실제 웨이브에서 洛洛 일제 사격 = 본체 하나 + 추가 피해 하나),
  `test/sim/funnel-redeploy.test.js`, `test/content/rockrock-s2-lock.test.js`(첫 탄 대기를 우리 공격 타이밍에 맞춤), 키트 테스트 `kits_t1t2`·`kits_t3`·`kits_t4`·
  `kits_t6`·`kits_alt_t2`·`kits_alt_t6`. upstream의 `test/match/funnel-redeploy.test.js`(시드 8 상점에 맞춘 실제 판)는 우리 상점·데이터에서 그 판이 나오지 않아
  옮기지 않음 — 재배치 초기화는 `test/sim/funnel-redeploy.test.js`(자동 재배치·부활)가 본다. golden: roster 13, bonds 10, fields 4, matches 14 시나리오(메카 캐스터가
  나오는 판).

### 自制投石机(사제 투석기) 일제 사격 = 돌 3개 0.3 s × 배율 간격, 각각 물리 공격·반경 1.5 (upstream `31a172e2`)
- 문제: 3개가 한 순간에 맞고, 2·3번째는 `hurt()`(공격 아님)라 「매 공격」 효과(坚守 반사 등)·DEF·보호막이 한 번만 봤고, 튐 반경이 블랙보드 `projectile_range`
  0.5(입희 전용 값)였다. 첫 돌 뒤 대상이 죽으면 남은 돌도 없었다.
- 근거: PRTS 自制投石机 재능(물리 3회·반경 1.5·「不会因丢失目标而结束攻击」), 블랙보드 `Attack.attack@times` 3·`hit_interval` 0.3.
  2026-12-26 공식 클라에서 확인: `Combat`·`Attack` 묶음의 자식 `Normal`은 `MultiRangedAttack` — `_selectTargetTiming` 0, 선택자 없이 입력 대상(`_alwaysIncludeTarget`), `_allowNoTarget`과
  `_emitToInputRootTileWhenTargetIsInvalid` 1(대상이 없으면 휘두름 시작 때 대상이 선 칸으로 쏨 — `RangedAttack.DoCastOnTargets`), `_interuptIfTargetDead` 0. 돌 `projectile_enemy_mnctpt`는 `HitBehaviour`가 닿을 때
  `CircleRange`(반지름 3, `_scaleble`) × 블랙보드 `projectile_range` 0.5 = 1.5 안을 한 번씩 치고, 쏜 이가 쓰러져도 난다(`_stopWhenSourceInvalid` 없음).
- 동작(2026-12-26): 때와 끊김은 엔진의 여러 발 공격(`ai.js laterEnemySpells`, 「적 스킬 = 일반 공격 차례」 다중 타격)이 정하고, 주문마다 키트가 돌 하나를 던진다(프로필 `ownSpell` → `content/enemies/special.js
  catapultThrow`). 간격은 `hit_interval` × 휘두름 배율의 온 프레임(배율 1이면 9프레임), 셋째 돌은 클립이 끝난 뒤에도 나간다. 기절·빙결·麻痹·죽음이면 아직 안 던진 돌은 없고, 이미 던진 돌은 떨어진다.
  휘두름 중에 대상이 사라져도 셋 다 그 칸으로 던지고 쿨다운 환불은 없다. 돌은 전투의 투사체(데이터 `proj`, PARACURVE 8칸/s, 총구에서 맞는 점까지)라 로고스 S3이 늦추고 지운다. 잠근 아군이 아직 선택
  가능하면 그를 치고 착탄점 1.5 안의 아군을 튐(`areaAllies`), 돌마다 따로 `isAttack` 물리 피해. 이전: 배율 없이 0.3 s 간격, 기절하거나 쓰러져도 남은 돌이 나가고, 타격 전에 대상이 사라지면 돌이 없었다.
  돌 셋 모두 첫 돌처럼 비행(관리자 결정 2026-10-17 — 공식 자료는 「3회·0.3 s」만 말함; upstream은 비행 없이 0.3 s 간격, 우리는 「적 투사체」 규칙의 비행 시간을
  유지). 'atk' 이벤트가 첫 돌을, fx `enemyShot`이 둘째·셋째 돌을 그린다(`_onlyTrigAudioSignalForFirstOne` — 쏘는 소리는 첫 돌만). 빈 칸으로 던진 돌은 아직 안 그려진다.
  입희(入戏) 무작위 조준(upstream 구현)은 이 모드 표에 없어 넣지 않음.
- 재발 방지: `test/sim/catapult-volley.test.js`(간격과 배율·DEF·보호막·1.5 튐, 대상 상실 뒤에도 계속, 기절·죽음이 남은 돌을 끊음, 坚守 반사 돌마다; 입희 사례 뺌),
  `test/content/enemies_bosses.test.js`(비행 시간만큼 관찰 늘림). golden: roster-013·roster-040·standin-06.

### “越长尘”(`enemy_1302_ymtro_2`) 승객 (upstream `18cb28fe` 중 “越长尘” 부분)
- 문제: 「passengers n/a」 — 저지 가중치 4만 있고 승객을 태우지 않았다. 같은 커밋의 나무 버든비스트는 우리가 먼저 고쳤다(위 「나무 버든비스트 승객」).
- 근거: 재능 블랙보드 `Bus.max_cnt` 4(공식 표, `data/enemies.json`), PRTS 天赋&能力(upstream이 읽은 것: 반경 0.5, 리더·기계 아닌 지상 적, 칸 중심에 내림). 클라 프리팹
  `Talents/Bus`는 로컬 추출에 없어 대조하지 않았다(다시 추출 안 함).
- 동작: `content/enemies/special.js kitBus(ab, { camel: false })` — 버든비스트와 같은 탑승 규칙으로 최대 `Bus.max_cnt`, 감속·모델 형태 없음, 저지 가중치 4 그대로.
  격파·도달로 필드를 떠나면 승객은 그 칸의 중심(위치를 짝수 반올림한 칸)에 내려 **자기** 남은 경로를 탄 지점부터 잇는다.
  **[ASSUMED]**(upstream): 승객 자기 경로 유지(PRTS가 이 적의 경로 교체를 적지 않음), 탑승 우선순위는 버든비스트와 같이 가까운 순. 云梯 조기 하차는 우리 스테이지에
  云梯가 없어 넣지 않음(upstream도 없음).
- 테스트 `test/content/enemies_bosses.test.js` 「enemy_1302_ymtro_2 …」 2건(최대 4명·감속 없음·형태 없음, 격파 하차 칸 중심·자기 경로). golden: roster-006·roster-039
  (이 적이 나오는 판).
- 승객 표시 신호(2026-11-26): 승객 수가 바뀔 때마다 fx `passengers` `{ id, n }` — 그림은 rules/fx.md 「규정 대포 「염괴포」」 승객 표시. 시험 같은 파일 「… fx 'passengers'」.

## 님프 정예 모듈 판 窥心钥 공격 속도 = 10층부터 (2026-10-17, 관리자 지시)

- 기물 `chess_char_6_10_b` 2번째 재능 「全场有敌人凋亡损伤爆发时，攻击力+3%，最多可叠加12（+2）层，叠至10层后，攻击速度+12」(블랙보드 `max_stack_cnt` 12 ·
  `stack_cnt_check` 10 · `attack_speed` 12). 키트가 공격 속도를 최대 층(잠재가 있으면 12)에서야 켰다 → `stack_cnt_check`(10)부터. 클라 버프 템플릿
  `nymph_e_002_t_2`도 `FilterByBuffStackCount`(`stack_cnt_check`, GE) 뒤에 `nymph_e_002_t_2[atk_spd]`를 만든다. 잠재가 없으면 둘 다 10이라 그대로.
- 확인: `test/content/kits_t6.test.js` 「窥心钥 ASPD +12 from stack_cnt_check」(9층 0 → 10층 +12, 공격력은 12층에서 멈춤; 고치기 전 실패). 골든 그대로.

## 战场#06(上半) 沙尘暴 · 土石结构 (2026-10-18, 관리자 결정 「기믹을 구현한 뒤 커스텀에 m06」)

이번 시즌 풀에 없는(`active:false, weight:0`) 상반기 전장 #06을 커스텀 「收录上半战场」(`ui.md` 「규칙 모드 — 커스텀」)으로 쓰려고 sim에 넣었다. #05(涨潮/特制水上平台)·#07(树丛)은 보류.
- **근거(클라 데이터로 확인)**: 장치 `trap_036_storm` 스킬 `sktok_storm`(`[uc]skills.ab`) = 하위 능력 셋이 아군(EntityCategory DEFAULT)·적(DEFAULT)·장애물(OBSTACLE)에
  버프 `sand_storm[ally]`·`[enemy]`·`[trap]`을 블랙보드 `duration` 1500 s 동안 건다. 버프 템플릿(EN `buff_template_holder`, 참고 추출 「공식 버프 템플릿 추출」)은
  `ON_BUFF_TRIGGER`마다 `HasCertainCharacterInFrontOfMe(trap_032_mound)`로 가려졌는지 본다. 틱 간격 = 블랙보드 `interval` 2 s(`Buff.Reset`이 bb `interval`을
  `triggerInterval`보다 먼저 씀, 공식 클라로 확인), 아군·적은 붙자마자 첫 틱(`waitFirstTriggerInterval` false).
- **가려짐(공식 클라에서 확인)**: `HasCertainCharacterInFrontOfMe.Execute` — 유닛 칸에서 `InverseDirection(폭풍 방향)`으로 `GetGridPositionsAlongTheDirection`
  (자기 칸 빼고 맵 끝까지, 거리 제한 없음)의 칸 중 하나에 `trap_032_mound`가 서 있으면 가려짐. m06 폭풍 `#1`은 `DOWN` → 위쪽(행이 큰 쪽)에 토석 구조물이 있으면 가려진다.
  일반 판 윗줄은 (12,3)–(12,6) 4개((12,7)·(12,8)은 봉인 바닥 `trap_1107_acblock`이라 7·8열은 안 가려짐), 보스 필드 윗줄은 왼쪽 (5,3)–(5,8)·오른쪽 (5,12)–(5,17) 6개.
- **효과**: 안 가려진 오퍼레이터·소환물 → 틱마다 순수 100(`NoSourceDamage` PURE, 환경 피해, SP 안 참) 뒤 공격력 FINAL_SCALER ×(1 + `atk` −0.5) — 다음 틱에
  가려졌으면 풂. 안 가려진 적 → 이동 속도 ×(1 + `sand_storm[enemy].move_speed` −0.4)(피해 없음), 같은 식으로 틱에서만 붙고 풀림. 射击台·봉인 바닥·“双眼皮”는
  TRAP_OR_ITEM이라 영향 없음.
- **토석 구조물은 안 부서진다**(관리자 기억과 데이터 일치): `[trap]` 버프는 OBSTACLE을 치지만 `mound_s_1[strengthened]`이면 건너뛴다. m06 레벨 파일의
  토석 구조물 28개는 모두 `mainSkillLvl` 2 = 「风沙掩体」 2레벨(시작 SP 10 = 필요 SP 10) → 시작하자마자 강화. 그래서 지금처럼 HP 없는 지면 장애물(`_spawnStageDevices`)로 둔다.
- **맵 카드** 模拟战场演变·模式八(`map_m06_1`, `trap_036_storm#1/#2` 0): 폭풍 장치는 필드 밖 (18,0)이라 어느 절반에도 없으므로, 유닛이 선 절반의 플레이어 카드를 따른다
  (다른 맵 카드처럼 자기 절반만) **[ASSUMED]**.
- **[ASSUMED]**: 폭풍은 전투 첫 틱부터(장치 등장 시간 무시). 적 이동 속도 MULTIPLIER를 다른 감속과 곱으로 합침(`moveMul`). `sand_storm[ally]` `ON_OWNER_FINISH`의 카드
  버프(재배치 비용 계열)는 이 모드에 재배치가 없어 뺌. 연출(`map_desert_03_*`·`buff_desert_01`·`map_desert_02_*`·`screen_desert_*`)은 렌더 몫 → `fx.md` 「战场#06 沙尘暴 연출」
  (sim은 오퍼레이터 버프의 `fxTag`에 폭풍 방향, `fieldMeta().storm`에 폭풍이 부는 열 범위만 싣는다).
- 코드 `server/sim/content/devices.js`(`buildStorm`·`stormSheltered`·`tickStorm`). 테스트 `test/content/tokens_devices.test.js` 「沙尘暴」 2건,
  `test/match/custom-first-half.test.js`(실제 판 경로: 일반 필드 적 감속, 보스 필드 윗줄 6개). golden: 코퍼스가 모든 전장을 돌아가며 써서 m06 시나리오가
  움직임 — roster-006·roster-028, bond-indomShip-high·bond-miraShip-low·bond-skillfulShip-high·bond-visiShip-low, boss-boss_1-solo·boss-boss_7-pair,
  standin-06, diy-006(폭풍); 커스텀 판 custom-coop2-HARD-11-flow·custom-solo-ABYSS-12-battle-boosted는 규칙 기록에 `stages.firstHalf: false`만 늚.

## 突袭 AUTO 스킬도 준비되면 점프 (2026-10-19, 관리자 결정 「공식 녹화대로」)

제보: 기습 맹약에서 瑕光이 S1을 충전해 둬도 적 쪽으로 잘 안 움직인다. 원인: `raidPoll`의 「스킬 준비됨 + 범위에 적 없음」 경로가 MANUAL 스킬만 봤고,
AUTO 스킬은 스킬 시작(`[trig]`) 경로뿐이었다. 瑕光 S1(`skchr_blemsh_1`, AUTO·DEFAULT·「下次攻击」)은 공격하려는 순간에만 시작하고, 그때는 보통 이미 적을 막고 있어
`CheckBlocked`에 걸리므로 사실상 10초 무공격 경로로만 움직였다. 같은 처지의 기본 멤버 AUTO 스킬: 休谟斯·伊内丝·史尔特尔·仇白 S1(「下次攻击」), 耀骑士临光 S1(무한 지속).
- **근거(공식 녹화, 보스 라운드 卢西恩)**: 瑕光(정예2, S1 2회 충전)이 109초에 1회, 106초에 2회 충전된 채 집 칸에서 기다림(보스가 배치 불가 칸에 있어 착지 칸 없음) →
  卢西恩이 저지자를 뚫고 순간이동한 직후(104초) 다른 기습 멤버와 함께 점프, 착지 때 「SP 10」 표시(최대 SP로 채움 = 스킬 경로) → 0.7초 동안 충전 그대로(공격 없음) →
  다시 점프(「SP 10」 다시 표시)해 보스를 막고 그때부터 공격. 두 점프 모두 S1이 시작되기 전이라 스킬 시작 경로가 아니고, 10초 무공격 경로도 아니다.
  첫 착지 칸은 보스 칸(다른 멤버가 차지) 다음의 「멤버가 볼 때 적 뒤 칸」으로 `raidTile` 순서와 같았다.
- **변경**: AUTO 스킬도 MANUAL과 같이 준비됨·안 켜짐·자기 칸과 앞 칸에 적 없음이면 점프(`server/sim/content/bonds/addon/battle.js raidPoll`). 스킬 시작 `[trig]` 경로는 그대로 둠.
- **[ASSUMED]**: 두 번째 점프는 순간이동 뒤 저지 불가인 보스가 걸어서 瑕光의 앞 칸을 벗어났기 때문으로 읽음(녹화에서 보스가 약 1/3칸 이동). 판정이 무적 적을
  세지 않는 것일 수도 있으나 이 녹화로는 구분 안 됨 — 우리는 무적 적도 셈(`raidEnemyClose`). 공격하지 않은 이유는 순간이동 직후의 무적·저지 불가.
- 테스트 `test/content/bonds_addon.test.js` 「突袭: a ready AUTO skill …」 2건(충전되면 다음 폴링에 점프하고 적이 범위에 있으면 머묾 / 저지·대상 불가 적이
  상자를 벗어날 때마다 다시 점프, S1은 시작 안 함). golden: roster-027(瑕光 S1 + 斯卡蒂로 기습 2명) — 瑕光이 충전되자 뛰어 처치 42 → 37 등.

## 烛煌 绝处重燃 쓰러짐 중에는 스킬도 안 켜짐 (2026-10-19, 관리자 제보)

제보: 이격 블레이즈(烛煌, `chess_char_5_03`)가 재능 绝处重燃으로 쓰러져 있는 동안(공격 불가) S3가 발동한다.
- **원인**: 쓰러짐 버프 `blaze2:downed`가 `disarm`만 걸었다. `disarm`은 평타 루프(`ai.js updateAlly`)만 막고, 스킬은 그 밖에서 켜진다 — MANUAL S3는
  자동 조작(`Skill.autoTrigger`, rangeId 4-11 칸에 적만 있으면 됨), S2도 같은 길. 쓰러진 채 S3가 켜지면 초당 3% 체력 손실이 3% 재생과 상쇄돼 일어나지 못했다.
- **변경**: 쓰러짐 버프에 `silence`를 더함(`server/sim/content/kits/ops/op-blaze2.js`) — 傀儡师 <替身>(`professions.js`, 「不进行普通攻击」)과 같은 꼴.
  쓰러지는 순간 켜져 있던 스킬은 예전처럼 끝냄. SP는 그대로 남고 계속 참(공식 클라에서 확인, 아래 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」). 화면은 그대로(버프 플래그는 상태 아이콘에 안 실림 — `snapshot.js flagsOf`, `protocol.js`의 `silenced`는 적 카드만).
- 테스트 `test/sim/blaze2-downed-skill.test.js`(S1–S3: 쓰러진 동안 SP를 채워도 시전·공격 없음, 일어난 뒤 다시 시전; 고치기 전 S2·S3 실패).
  golden: roster-013(烛煌이 일어나 싸움). hidden-boss_9-solo는 「假想敌：铳 【最终之罚】 돌진 속도·추적」 수정 뒤의 판에서는 바뀌지 않음.

## 블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남 (2026-12-23, 공식 클라에서 확인)

`char_1040_blaze2` 재능 绝处重燃. 근거: charpack 프리팹의 `CommonAbilities`(`blaze2[to_reborn_state]`·`blaze2[to_default_state]`)와 버프 템플릿, `Nodes.ClearAllBuffs`·`BuffContainer.ClearWithWhiteList`·
`Character.OnRallyPointLikeReborn`·`BattleController.OnRallyPointLikeReborn`.
- **쓰러짐**: 치명타가 `blaze2_t_2[reborn_state]`(보호막·재생, 기절·빙결·수면 면역)와 0.3초 무적·불사를 주고 `blaze2[to_reborn_state]`를 시전한다. 첫 자식 `SwitchBegin`이 붙이는 것은 셋 —
  `blaze2_switchbegin`(공격·스킬 불가, 치료 불가), `blaze2_reborn[block_zero]`, `blaze2_switchbegin[inv]`(`inv_duration` 0.3초, 무적·불사). `blaze2[reborn_start]`(SP를 비우는 템플릿)는 프리팹 어디에도 없다 → **SP는 그대로**.
  - `blaze2_switchbegin`은 시작할 때 버프를 모두 지운다(남기는 것: 자기 재능 버프와 `isDurableBuff`). 우리: 시간이 정해진 버프와 상태 이상을 준 쪽과 상관없이 끝낸다. 시간 없는 버프는 남긴다 —
    자기 재능·특성·모듈은 모드가 바뀔 때, 오라는 부활 사건에서 다시 붙는다(다시 붙기까지의 빈틈은 만들지 않는다).
  - 지우기는 치명타 처리가 끝난 뒤(다음 틱)다. 같은 치명타에 쓰인 견고한 빅토리아 해머의 8초 불사도 그때 지워진다.
- 인형사의 교대(`kazema_switchbegin`·`_switchend`, `ghost2_…`, `makoto_…`)도 같은 노드를 쓴다 → 위 「인형사의 교대」(같은 `Battle.clearAllBuffs`).
- **전역 버프 다시 붙이기** (`Battle.rejoinGlobalBuffs`, 훅 `rejoin`): `OnRallyPointLikeReborn`은 전역 버프(맹약·장비·특질·전략)를 모두 뗐다가 다시 붙인다 → ON_BUFF_START가 다시 돌고 버프 자신의 셈·잠금이 처음부터다.
  ON_OWNER_BORN·ON_OWNER_LOCATE는 없다(신속 작전 식량의 SP는 다시 안 줌). 일어서는 소환물도 배치의 전환이 끝날 때 이 훅을 부른다(「임계의 유물」의 「누가 받나」). 그녀의 때는 셋: 쓰러질 때, `[inv]`가 끝날 때, 일어난 뒤(`blaze2_reborn_animation_finish[reverse]`).
  그래서 배치 때 맹약 층을 주는 특질(`act2autochess_gar_event_onstart`)·카시미어 배치 수·시라쿠사 공격 속도 시간·장비의 중첩과 한 번뿐인 잠금이 세 번 다 다시 돈다.
- **일어남**: HP가 가득 차면 바로 기절(1.7칸)을 걸고 `Revive_End` 클립(0.8초) 동안 무적·불사·공격/스킬 불가(`blaze2_back_to_default`), 클립이 끝나야 모드가 돌아오고 보호막도 그때 사라진다. 전에는 가득 찬 순간 바로 싸웠다.
- **재능 1의 회복**은 쓰러져 있어도 들어간다(`blaze2_t_1`의 `HealViaMaxHpRatio` `_ignoreHealFree`). 다른 치료·흡혈은 안 된다. 전에는 막았다.
- golden: 그녀가 쓰러지는 여섯 시나리오가 움직임 — roster-013, act3-roster의 021·057·059, bond-yanShip-high, hidden-boss_9-solo(이펙트 golden은 roster-013).
- 테스트·재발 방지: `test/sim/blaze2-downed-skill.test.js`(지우기·면역·다시 붙이는 때·클립 길이, 실제 매치 경로), `test/content/feedback5-blaze-hammer.test.js`, `test/content/garrisons_battle.test.js` 「onstart」, `test/content/kits_t5.test.js`.

## 伺夜 S2 领袖的馈赠 회복은 물 때 (2026-10-21, 클라 버프 템플릿)

- **공식**(EN 버프 템플릿 `vigil_s_2` → 늑대 무리에 `vigil_wolf_s_2`): 회복(`HealViaMaxHpRatio`, `_ignoreHealFree`)과 `vigil_token_heal`은 늑대의 Attack 능력의
  ON_ABILITY_CAST_ON_TARGET — 선물을 받은 다음 물기(타격) 때다. 그때 `[mark_finish]`를 만들어 그 능력이 끝나면(ON_ABILITY_FINISH) 선물이 끝난다. 토큰
  Attack은 대상 하나에 한 번 시전하므로(`_additionalTimes` 없음 — 추가 늑대의 물기는 `vigil_wolf_t_1_enhance[damage]` 추가 피해) 회복도 한 번.
- **변경**: 시전 때 하던 회복을 선물을 쓰는 그 공격의 타격으로 옮김(`op-vigil.js installGift`의 `beforeAttack` — 선물에 `hr`). 전술점 형태의 무리는
  돌아와 문 때 회복. DP·×atk_scale·처치 DP는 그대로.
- 테스트 `test/content/kits_alt_t3.test.js`(시전 때 회복 없음, 첫 물기에 hp_ratio, 둘째 물기엔 없음). golden: roster-039·040(선물 물기 전에 판이 끝나
  회복이 사라짐; 승패 그대로), 그 밖은 같은 날의 새 표시 이벤트 'wolfCount'·'wolfTacEnd' 수만(rules/fx.md 「伺夜 늑대 무리」).

## 리더 방벽 층 셋 — 층마다 블랙보드 양 전부 (2026-10-21, 관리자 결정 2026-10-21 「공식 클라에서 확인되면 시뮬을 맞춤」)

래트킹(`enemy_1509_mousek`), '즈자이' 破桎而出(`enemy_1517_xi`), 머드락(적)(`enemy_1511_mdrock`)의 방벽은 클라에서 방패 버프 셋이다(`mousek_shield[a/b/c]`,
`enemy_xi_s2[shield][a/b/c]`, `enemy_mdrock_s_2[shield_a/b/c]`). 전에는 셋을 한 방벽(블랙보드 `dynamic` 하나)으로 두었다.
- **공식 클라**(EN, 관리자 노트): 버프는 저마다 자기 블랙보드를 가지며 `Buff.Reset`이 그것을 비우고 넘겨받은 블랙보드·버프
  데이터 블랙보드의 값을 **복사**한다(`Blackboard.Assign(IList)`, 참조 공유 아님). 층을 만드는 쪽은 셋 다 같은 블랙보드를 넘긴다 — 래트킹
  `Talents/shield`(`PassiveBuffAbility`, `Ability.AddPassiveBuffs` → `owner.AddBuff(data, …, ability.blackboard)`), '즈자이' `BuffDuringCasting.OnCastStart`
  (`AddBuffsToIdList(…, ability.blackboard)`), 머드락(적) `[shield][refresh]`의 `CreateBuff`(새 `Blackboard(그 버프의 블랙보드)`). 층 버프 데이터는
  `stripBlackboardParamsWithBuffKey` 0·블랙보드 비어 있음(래트킹 c는 `mode` 1뿐). 각 층의 `BlockDamage`(`_useDynamicVar`)는 자기 블랙보드 `dynamic`에서
  min(피해, dynamic)을 빼 다시 쓰고(`_AssignDynamicVar`), 남은 피해를 modifier에 되써 다음 ON_TAKE_DAMAGE로 넘기며, 다 막으면 취소; `dynamic`이 0이 되면
  그 층만 끝남(`IsBlackboardZero` → `FinishBuff`). 층은 함께 붙어 있고(`disableOverride` 1, 수명 INFINITY) 버프 목록은 `onEventPriority`가 같으면 얻은
  순서(`SortedDoubleBufferedBuffList.Add`) → **a → b → c 순서로 깎이고 넘친 피해는 다음 층으로, 방벽 전체 = 3 × `dynamic`**. Lua 핫픽스 없음.
- **PRTS(2차 확인)**: 鼠王 「可吸收14001法术伤害的屏障」(4667×3, 레벨 1 22002 = 7334×3), “自在” 「可吸收7500物理/法术伤害的屏障」·둘째 형태 9000(2500×3·3000×3,
  레벨 1 10500·12000), 泥岩(敌方) 「可吸收16500法术伤害的屏障」(5500×3, 레벨 1 20001 = 6667×3).
- **변경**: `archetypes.js artsBarrier`에 `layers`(클라 층 버프 키) — 층마다 `amount` 전부, 차례로 깎고 넘침은 다음 층, 층마다 보이는 표시 버프
  `<키>[1..3]`(`fxTag` 'buff:<그 층 키>')가 그 층이 깨질 때 빠짐(렌더가 그 층 이펙트만 끔). 보너스 버프(래트킹 DEF, 머드락 HP·공속)는 이제 이펙트
  태그 없이 마지막 층까지. 머드락 刷新屏障은 세 층 모두 다시 채움. '즈자이'는 엔진 방벽 버프 셋 `ab:xiShield[a/b/c]`(각 `dynamic`, 붙인 순서로 흡수)이고
  **물리·법술만** 막음(클라 `_damageMask` PHYSICAL_AND_MAGICAL, PRTS 「物理/法术伤害」 — 전에는 진실 피해도 막았음). 폭발은 마지막 층 c가 지속 시간을
  버틸 때만(클라 `enemy_xi_s2[shield_last]`만 깨질 때 `InterruptEnemyAbility`) — a·b가 깨져도 c가 남으면 터짐. 파란 숫자 허용 키(`local-hud.js BLOCK_SHOWN`)에 세 층 키.
- 남은 것: 래트킹 마지막 층이 깨질 때의 `NoShield` 모드 전환(`mousek_shield_end` `SwitchMode`)·층 피격 이펙트는 fx 쪽 미구현 그대로.
- 테스트 `test/sim/leader-barrier-layers.test.js`(실제 매치 경로: 셋 다 3 × dynamic, 층 상태 셋·깨지는 순서, 래트킹 DEF는 마지막 층까지, '즈자이' 진실 피해 통과·
  c가 버티면 폭발 / c가 깨지면 없음, 머드락 갱신), `enemies_bosses.test.js`·`enemy-buff-tags.test.js` 고침. golden: roster-005(래트킹 — 판이 시간 초과·
  누출 1로 바뀜)·028(래트킹)·006·035(머드락(적))·011·040('즈자이')·matches coop8-HARD-3(피해 몇 점), fx 골든은 같은 판들의 게임 결과로 바뀐 줄만.

## 머드락(적) 공격 스택 — 층마다 블랙보드 값 전부 (2026-10-22, 관리자 결정 2026-10-21 「공식 클라에서 확인되면 시뮬을 맞춤」)

머드락(적)(`enemy_1511_mdrock`)의 「攻击时攻击力永久提升，最多六层」은 공격마다 클라 버프 `enemy_mdrock_s_1[charge]`를 한 번 만든다(재능 블랙보드
`charge.attack@enemy_mdrock_s_1[charge].atk` 0.6, 레벨 0·1 같음). 전에는 0.6을 6층 합으로 보고 층마다 0.1을 주었다(`[ASSUMED split]`).
- **클라 데이터**(EN 버프 템플릿): `[charge]`는 `overrideType` STACK·`maxStackCnt` 6·`maxValidStackCnt` −1·수명 INFINITY, 속성 수정
  ATK `MULTIPLIER`(`loadFromBlackboard` 1, `stripBlackboardParamsWithBuffKey` 1 → 블랙보드 `atk`). `[persistent]`는 층 수 1·2·3·5·6에서 모드만
  바꾼다(겉모습).
- **공식 클라**(EN, 관리자 노트): STACK 묶음은 버프 하나다 — 둘째부터 `OverrideGroup._DoAddInternal`이 새 버프를 넣지 않고 맨 앞
  버프의 `_AddStack`(층 수 +1, 남은 시간 max)을 부르며, 층이 `maxStackCnt`면 더하지 않는다. `_DoUpdateStack`은 `_LoadAttributesModifier(…, 층 수)`로
  수정값을 다시 읽고, 그 함수는 블랙보드 값에 **층 수를 곱해**(`FP.FastMul`) MULTIPLIER 칸에 더한다(첫 버프는 `Buff.Reset`이 층 수 1로 읽음). Lua
  핫픽스 없음. → **층마다 +60%, 6층 = +360%**(같은 단계 %는 합산 — 直接乘算).
- **PRTS**: 泥岩(敌方) 「攻击成功时获得1层攻击力+60%的永久增益…最多叠加6层」 — 같다.
- **변경**: `leaders.js` 머드락(적)의 `ab:rockCharge` 층 값 = 블랙보드 값 그대로(÷6 없앰). 층을 얻는 때(공격 훅, 타격 뒤)는 그대로.
- 테스트 `test/sim/leader-mdrock-charge.test.js`(실제 매치 경로: 막힌 머드락이 공격마다 1층, 6층에서 멈춤, ATK = 기본 × (1 + 0.6 × 층)), `enemies_bosses.test.js` 고침(2층 = +120%). golden: 움직인
  장면 없음(golden 판의 머드락(적)은 0층에서 한 번만 공격).
- **둘째 스킬 `occupy`는 이 모드에서 시전하지 않는다**(2026-12-10, 공식 클라에서 확인; 데이터 `skills`에 쿨 35·처음 35로 있다). 「释放技能直接夺取最近的非敌方“留声机”」 —
  프리팹 `Skills/Occupy`의 트리거(`SelectorTrigger`, `_minTargetNum` 1)의 선택기 `AdvancedSelectorWithTagAndBuffKey`는 `_filterTag` `tower`가 붙고
  `tower_t_4[mark]`(이미 적이 차지함) 버프가 없는 유닛만 고르고, 시전하면 그 “留声机”의 SP를 비우고(블랙보드 `sp` −1 = 최대 SP의 −100%) 적 편 모드로 돌린다(버프
  `tower_t_3[be_enemy_instant]`). 꼬리표는 적이면 적 데이터의 태그, 장치면 프리팹의 `_filterTag`이고 오퍼레이터는 늘 아니다(`CheckHasFilterTag`). 프리팹 중
  `tower`를 가진 것은 본편 장치 `trap_014_tower`·`trap_778_giatow` 둘뿐(EN·CN)이고 이 모드의 레벨에도 적 태그에도 없어, 대상이 없는 트리거가 켜지지 않는다.
  재발 방지: `test/content/enemy-not-cast.test.js`(`NOT_CAST`).

## 스와이어 디 엘리건트 위트 S1 동전 치유 = 그 공격 차례 (2026-10-22, 관리자 결정 2026-10-22 「공식대로 변경」)
- 증상: 동전 치유가 평타 타격 때 얹혀 나가고 그 평타도 적을 침(그래서 치유 클립 `Skill_1`이 평타 스윙 도중 타격 프레임부터).
- 공식(클라 charpack char_1033_swire2 모드 S1 + 코드): 공격 능력 `Body/Trigger` = `AbilitySelectableGroup`(`_selectAbilitySequentially` 0).
  `_DoCastInternal`이 공격 차례를 시작할 때 `_abilityConfigs`를 [0]부터 `AbilityConfigs.TryCastToTarget`해 처음 성공한 하나만
  시전. [0] `HealAlly`(트리거 `_checkType` 1 = 둘 다: 버프 `swire2_can_use_gold` + 선택기 x-4 아군 HP ≤ 0.7 한 명, `_animKey "Skill_1"`,
  `_waitForAttackEvent` 1 = OnAttack 때 치유, `_faceToTarget`), [1] `Attack`. → 동전과 다친 아군이 있으면 그 차례 전체가 치유이고 적은 안 맞는다.
- 구현(`kits/ops/op-swire2.js healTurn`, 엔진 `ai.js startTurn`): 키트 특성의 `attackTurn(battle, unit)`이 공격이 준비된 때마다 불려, 낼 능력이 있으면 그 차례를
  가져간다 — 평타 스윙과 같은 스윙(`u.swing.turn`)이라 공격 간격을 쓰고, 클립은 공격 간격에 맞춰 늘거나 줄며(`attackTiming`의 `clip`), 타격 전에 기절·빙결·무장 해제·퇴장이면
  끊긴다(동전 유지, 간격은 그대로 감). 배치 직후의 태어남 상태에서는 시작하지 않는다. 시전 때 시전 대상 쪽으로 'face', fx 'swire2Heal'
  `{ signal: 'healAlly', t }`(렌더 `Skill_1` 한 번, rules/render.md 「스킬 중 공격 클립」). 클립 길이·타격은 데이터 `attackAnim.signals`(매니페스트의 평타 역할
  `signals` 클립을 `build-data.mjs opAttackAnim`이 잼; `Skill_1` 1초/0.2).
  **대상은 시작할 때의 아군 그대로**(2026-12-11, 공식 클라에서 확인 — `Heal` `_selectTargetTiming` 0): 그사이 HP가 70 %를 넘어도 치유하고, 쓰러졌으면 다시 고르지
  않고 헛친다. 동전은 어느 쪽이든 타격 때 든다(`ActionToOwner` `_runActionOnEvent` 4 = ON_SPELL_ON은 대상을 살피기 전). 전에는 그때 대상이 아니면 다시 골랐다.
  적이 없을 때도 치유 — 공식과 같다(2026-12-08, 공식 클라에서 확인 — EN charpack + 코드): S1 모드의 공격 트리거 `UnitMode._attackTrigger`가
  적 선택기가 아니라 `AlwaysTrigger`(`Search` 늘 참, 대상 없음)다. 캐릭터의 공격 트리거는 지금 모드의 것(`Unit.get_attackTrigger`)이고, IDLE
  상태는 공격 능력(묶음)이 `isReady`이면 그 트리거로 `_SearchAttackTarget`해 ATTACK으로 가며, `AttackState.OnEnter` → `_StartAttack`이 대상 없이
  묶음 `CastToTarget` → `_DoCastInternal`이 [0] `HealAlly`를 먼저 시도한다(그 트리거가 동전 + 다친 아군을 찾고, 대상도 그 트리거의 것). 그래서
  적이 없어도 공격 차례는 공격 간격마다 시작되고 동전과 다친 아군이 있으면 치유한다; 치유도 적도 없으면 아무것도 시전하지 않고 IDLE로 돌아간다.
  S2 모드도 같은 `AlwaysTrigger`라 적이 없어도 샴페인 폭탄을 던진다(「upstream 0.2.3 이식」 香槟炸弹 「던지기」). 2026-10-04 관리자 결정(community #5)으로
  둔 「적 없을 때의 치유」는 편차가 아니었다 — 관리자 결정 2026-11-26에 따른 클라 확인으로 근거만 공식으로 바뀌고 동작은 그대로(golden 불변).
  예전의 「치유는 공격 주기마다 한 번」 타이머는 공격 간격 자체로 바뀜.
- 테스트 `test/content/swire2-heal-turn.test.js`(치유 차례에 스윙·타격 없음, 치유는 시전 뒤 타격 시각, 적 없을 때 치유, 기절 취소, 다친 아군 없으면 공격),
  `test/content/feedback5-swire2-self-heal.test.js`(자기 치유) 그대로 통과. golden: 아래 커밋 메시지.

## upstream 0.3.1·0.3.2 대조 이식 — 전투 (2026-10-22)

upstream `6ab24682` → master `c9d804f4`·dev `06a92237` 대조에서 받은 전투 수정(관리자 결정 2026-10-22). upstream 판정 목록은 `upstream.md`.

### 관통은 고정 먼저, 그다음 % (upstream PR #798)

- 규칙: 물리 `max(ATK×5%, ATK − max(0, DEF − 고정 관통) × (1 − % 관통))`, 법술
  `max(ATK×5%, ATK × max(0, 100 − max(0, RES − 고정 관통) × (1 − % 관통)) / 100)`(`server/sim/damage.js mitigate`). 전에는 % 먼저
  (`max(0, DEF × (1 − %) − 고정)`)라 둘을 함께 가진 공격이 공식보다 조금 더 셌다(DEF 300·고정 50·50% → 900, 공식 875).
- 근거: 공식 클라 `BattleFormula.CalculateDamageInternal`(EN 클라, 핫픽스 없음, 관리자 노트), PRTS 「游戏数据基础」 伤害公式도 같다.
  upstream PR #798(upstream 미병합)이 같은 순서로 고친다 — upstream 리팩터 위라 손으로.
- 그대로 둔 것: 피해 숫자의 크리 판정 기대 피해(`local-hud.js`, 관통 없이 셈). 스카디 더 커럽팅 하트 모듈 新生代의 물리 피해 감소는 고정 관통을 음수로
  더하는 방식이라 % 관통이 있는 공격이면 `30 × (1 − %)`만큼 준다.
- 테스트 `test/sim/core.test.js`(고정+% 동시, 고정 > 방어·저항이면 0 하한). golden: 고정·% 관통을 함께 쓰는 판(roster-003·017·018·037·045, standin-04·09,
  fields boss-boss_3-pair·boss-boss_5-pair·hidden-boss_9-pair, matches solo-ABYSS-2·coop4-FUNNY-6·coop8-HARD-3·coop2-ABYSS-10-boosted·
  coop2-NORMAL-14-standins·custom-solo-ABYSS-12-battle-boosted).

### `removeBuff`는 부른 순간 맞는 버프만, 하나씩 다시 찾아 지운다 (upstream `126f0bc0`)

- 규칙: 맞는 버프를 먼저 모아(뒤에서부터) 지금 목록에서 하나씩 찾아 지운다. 지우는 중 `onRemove`가 같은 유닛의 다른 버프를 지우면 그 버프는 건너뛰고, 콜백이
  더한 같은 키 버프는 다음 호출 몫(`server/sim/battle/status.js`). 전에는 목록 인덱스를 그대로 돌아 그런 콜백 뒤에 어긋났다(upstream: 萨尔贡 ATK 합산 버프의
  TypeError). 바닐라 호출자는 그 경로에 안 닿는다 — 방어 수정.
- 근거: 공식 클라 `BuffContainer.RemoveBuffs(key)`는 맞는 버프에 끝 표시만 하고 지우는 것은 다음 끝난 버프 확인이다 — 그래서 클라에는 이 버그가
  없고, 지우는 대상은 이 수정과 같다. `removeBuff`는 그 자리에서 끝(`onRemove`)까지 한다: 주인이 떠날 때의 `Clear`(`_finishAllBuffs`가 이것으로)처럼 공식도 바로 끝내는 자리와, 아직
  끝 표시로 옮기지 않은 호출자의 몫이다 — 공식 길은 아래 「버프 끝 표시와 다음 버프 검사」.
- 테스트 `test/sim/remove-buff.test.js`, `test/content/sargon-remove-buff.test.js`(upstream 그대로). golden 변화 없음.

### 버프 끝 표시와 다음 버프 검사 (2026-12-12, 공식 클라에서 확인)

- 공식: `Nodes.FinishBuffsById`·`Nodes.FinishBuff`·`BuffContainer.RemoveBuffs`는 `Buff.MarkFinish`만 한다. 끝 표시된 버프는 바로 꺼진다 — `MarkFinish`가
  `_UpdateIsEnabledIfNotFinished`로 `OnDisable`을 불러 속성 수정자를 뺀다(`Attributes.RemoveModifier`), `ContainsBuff`는 켜진 것만 보고, 끝난 버프는 틱도
  피격 그래프도 돌지 않는다. 끝 사건(ON_BUFF_FINISH)과 목록에서 빠지는 것은 그 유닛의 다음 `BuffContainer._CheckFinishedBuffs`(목록을 뒤에서부터)다. 시간이 다
  된 버프도 같다: `Buff.OnTick`이 `DecStackCntOrMarkFinish`로 끝 표시만 하고, 끝은 `BuffContainer.Tick` 끝의 검사 — 그 유닛의 다른 버프가 다 돈 뒤다.
- 우리: `battle.finishBuff(unit, key|buff)`가 끝 표시 — 버프를 바로 목록에서 빼(수정자·깃발·`findBuff`가 같이 빠짐) 기다리는 줄에 두고, 끝(상태 끝 사건·`onRemove`)은
  `_checkFinishedBuffs`에서. 시간이 다 된 버프도 그 줄로 가 `onExpire`가 그 유닛의 버프 틱 끝에 돈다(전에는 틱 도중 그 자리에서 — 같은 틱의 뒤 버프보다 먼저).
  검사 자리: 그 유닛의 버프 틱 끝(`Tick`), 새 버프 앞(`addBuff` = `NewBuff`), 필드를 떠날 때(`deploy.js _remove` = `OnOwnerFinish`), 그리고 그 유닛 버프
  그릇의 사건마다 — 공식 `BuffContainer.On…` 90여 개가 모두 그 사건의 버프 그래프를 돌린 뒤 `_CheckFinishedBuffs`를 부른다(2026-12-12, 공식 클라에서 확인:
  `_CheckFinishedBuffs`를 부르는 곳 전수 — `OnAfterAttack`은 끝나지 않은 버프마다 `Buff.OnAfterAttack` 뒤 검사, 나머지는 부르는 자리가 함수 끝 바로 앞, `NewBuff`만 맨 앞). 우리는 엔진 사건의 훅(키트의 그래프) 뒤 `battle._buffCheck(unit)`:
  공격 시작(`ai.js` 휘두름 = `OnAbilityStart`)·공격 앞(`beforeAttack` = `OnBeforeAttack`, 적은 `enemyAttackStart` 뒤도 = `OnBeforeAbilitySpellOn`)·공격 뒤
  (`attack` = `OnAfterAttack`)·적 麻痹 끊김(`OnTriggerPalsy`)·적 모드 전환(`enemyMode` = `OnUnitSwitchMode`)·스킬 시작과 끝(`skills.js` = `OnSkillStart`·
  `OnSkillFinish`)·피해 계산(`damage.js` `hit` 자리에서 주는 쪽과 받는 쪽 = `OnCalculateDamage`·`OnBeingCalculateDamage`)·받은 피해(`damaged`·`voidHit` =
  `OnTakeDamage`)·준 피해(`OnAfterOutputDamage`)·HP가 0이 될 때(`fatal` = `OnBeforeTrySetHpZero`)·원소 손상(`OnTakeEPDamage`·`OnAfterOutputElementDamage`)·
  원소 폭발의 시작과 끝(`OnEPBreakStart`·`Finish`)·치유(받는 쪽 `OnAppliedModifier`, 주는 쪽 `OnAfterOutputHeal`)·처치(처치한 쪽 `OnTargetKilled`)·상태 이상
  (`applyStatus` = `OnOwnerAbnormalFlagDirty`)·저지 대상이 바뀔 때(막는 쪽 `OnOwnerBlockeeChanged`). 떠난 유닛에 끝 표시하면 바로 끝난다. 끝 표시 쓰는 키트:
  리(선발) S2 표식(diy.md 「선발 추가 슈·리·유넥티스·에벤홀츠」).
- 필드를 떠날 때(2026-12-13, 공식 클라에서 확인 — `Entity.OnFinish` → `BuffContainer.OnOwnerFinish`(버프마다 ON_OWNER_KILLED·ON_OWNER_FINISH, 끝에 검사) →
  `BuffContainer.Clear`(목록 사본을 앞에서부터 `_FinishBuff` = `MarkFinish` → `Buff.OnFinish`, ON_BUFF_FINISH는 한 번만), 쓰러짐·철수·출구·【移动】 모두): 남은 버프가
  모두 끝(상태 끝 사건·`onRemove`)을 돈다 — `battle/status.js _finishAllBuffs` 하나로, `deploy.js _remove`와 `tiles.js moveRedeploy`가 부름. 아군·적
  모두 `death` 훅 뒤(킬 훅이 공식 ON_OWNER_KILLED·ON_OWNER_FINISH처럼 버프를 읽음; 오퍼레이터에게 남는 것은 `persist` 버프 — 새 캐릭터가 다시 받는 것).
  `death` 훅이 그 오퍼레이터를 다시 배치하면(不屈, 复活) `_deploy`가 옛 버프를 먼저 끝냄(공식은 옛 캐릭터가 끝난 뒤 새 캐릭터가 태어남). 재배치 타이머는
  버프가 끝난 뒤 다시 셈(`BattleController.OnCharacterFinished` → `Deck.RecycleCard` → `Card.OnRecycle`가 그때의 카드 버프로 타이머를 잼 — `deploy.js
  opRespawnAt`; `death` 훅 동안은 그 앞의 값으로 쓰러진 몸이 `isDown`): 끝나는 버프가 주는 카드 버프(니어 더 래디언트 나이트 S2)도, `death` 훅이 주는 것도
  셈에 듦 — 그래서 `death` 훅에서 `respawnAt`을 고치던 키트 둘은 다음 배치까지의 `redeployMul` 버프로 바뀜(이네스 `char_4087_ines` 모듈의 첫 철수,
  실버애쉬 더 레인프로스트 `char_1045_svash2` 재능 「오픈 게임」(开放性开局) — 이제 联防에 쓰러진 채 들어와 밀려난 오퍼레이터에게도
  남음: 전에는 전투 시작에 타이머를 다시 읽는 `lifecycle.js`가 그 고친 값을 버렸다). 2026-12-13까지 오퍼레이터는 `death` 훅 앞이었다. 전에는 끝
  표시된 것만 끝을 돌고 나머지는 `onRemove` 없이 버려(적은 버프가 그대로 남음), 키트가 따로 지켜봤다 —
  지금 엔진이 대신하는 것: 가상적: 淤困 `enemy_9007_acelem`의 기생(숙주가 떠나면 `to_parasitic` 끝), 모피어스 S2 악몽 깨어남의 폭발(적이 떠나면),
  리 S2 표식의 폭발(표식 받은 적이 떠나면), 니어 더 래디언트 나이트 S2의 철수 버프 `nearl2_s_2[end]`(`nearl2:end` — 스킬 끝의 검사 또는 떠날 때 끝나 카드
  버프를 줌; 전에는 스킬 끝 이유 `death`로). 인형사 <대역> 버프의 끝은 그녀가 떠날 때 아무것도 안 함(쓰러짐은 앞서 돈 `death` 훅이 그 모습으로
  처리). 재발 방지: `test/sim/remove-buff.test.js` 「leaving the field ends every buff…」·「a redeploy from a `death` handler ends the old buffs first…」.
- 버프 목록의 차례(2026-12-12, 공식 클라에서 확인 — `SortedDoubleBufferedBuffList.Add`, 열거 `BuffData.OnEventPriority` HIGHER 2000 · HIGH 1000 · DEFAULT 0 ·
  LOW −1000 · LOWER −2000 · LOWEST −3000 · TITI_DOZE −4000): 새 버프는 사건 우선순위(템플릿 `onEventPriority`, 버프 설정이 덮어쓰면 그 값)가 같거나 높은
  버프 바로 뒤에 들어간다 — 높은 것이 앞, 같으면 얻은 차례. 우리 버프의 `prio`(`constants.js BUFF_PRIO`, `addBuff`가 그 자리에 끼움): 버프 틱, 보호막이
  깎이는 차례(`damage.js absorbShields` — 휴머스 재능 再回收 보호막 `humus_t_1` +2000이 다른 보호막보다 먼저, 페넌스 재능 `judge_t_1`·산크타 믹사파라토
  재능 `rmixer_t2`·사일런스 더 패러디그매틱 모듈 BLS-Y 보호막 `slent2_e_003_t2[shield]` −1000과 바르카리스 S2 보호막 `varkis_s2[shield_core]`(템플릿은 0, 아래 덮어쓰기 −1000)이 뒤에,
  로베르타 기계의 횟수 보호막 `robrta_mach_t` +1000), 끝 검사가 그 목록을 따른다(전에는 붙은 차례와 「나중에 깎는」 보호막 깃발 `shieldLast` 하나).
  버프 템플릿 9325개 가운데 0이 아닌 것은 80개, BuffDB(`loadFromDB`) 108행은 모두 0. 버프 설정의 덮어쓰기(`overrideOnEventPriority`, 2026-12-12 전수 —
  오퍼레이터 charpack 451개·`battle/prefabs/[uc]*.ab` 일곱·적 `enm_pfb_*`·`activity/[uc]act2autochess`·`[uc]act3autochess`의 MonoBehaviour와 템플릿 안
  `CreateBuff`의 `_buff`, EN·CN 클라)가 켜진 것 가운데 이 모드에 있는 것: 바르카리스 S2 `varkis_s2[shield]`(스킬 프리팹 `S2Passive`)·`[shield_core]`(템플릿의 `CreateBuff`) −1000,
  W 모듈 ART-Y `cqbw_e_003_t`(모듈 파트 `cqbw_equip_2_*_p2`) −3000(diy.md 「선발 추가 W·오올헤약·클로저」), 후회하는 영혼의 성배 `enemy_lrrook[dmgCore]` −3000
  (아래 「후회하는 영혼의 성배」), 그리고 키트가 훅으로 흉내 내며 그 차례를 이미 따르는 것 — 외드레르 모듈 `hodrer_e_003_t` +2000, 첸 더 던스트릭 재능 `chen3_t2[evade]` −1000 —
  과 훅 차례로 갈라지는 경우가 없는 것 — 이그제큐터 디 엑스 포에데레 S2 `excu2_s_2` +2000(회피가 이미 보호막·회피 능력치보다 먼저), 가비알 디 인빈서블 S3 `gvial2_s_3`
  −3000(미룬 피해를 들어간 피해에서 거꾸로 셈 = 맨 뒤 배율과 같은 값), 장비 패밀리 배지 `act2autochess_equip_acarm122_global_buff[end]` −3000(피해 뒤에 지움). 이 모드 키트가 그 템플릿을 버프가 아닌 훅(`hit`·`fatal` 등)으로
  흉내 내는 것은 훅의 `priority`가 차례다(치명타는 아래 「치명타 한 번에 도는 불사의 차례」 `FATAL_PRIO`가 같은 열거를 읽음).
- 끝 순서: 검사는 목록을 뒤에서부터 돈다 — 우선순위가 낮은 것부터, 같으면 나중에 얻은 것부터(우리 `prio` 오름차순, 같으면 `seq` 역순). 검사는 도는 자리에서 `isFinished`를 읽으므로, 끝 사건(ON_BUFF_FINISH)의 `FinishBuffsById`가 더
  오래된 버프(아직 닿지 않은 자리 — 우선순위가 더 높은 것도)에 끝 표시하면 그 버프는 같은 검사에서 끝나고, 더 새 버프(이미 지난 자리)는 다음 검사에서 끝난다(2026-12-12 — `_checkFinishedBuffs`가 같은 차례).
- 끝 표시로 옮긴 키트(2026-12-12): 루멘(`char_4042_lumen`) 재능 응급 처치 — 치유·이펙트 뒤
  `lumen_t_2[enable]`(우리 'lumen:ready')에 끝 표시, 쿨다운(`[cooldown]`)은 그 끝(그녀의 다음 버프 검사)에서 시작(전에는 치유 앞에서 바로); 모피어스(`char_4152_morphs`)
  S2 악몽 — 깨어날 때 악몽이 끝나고 깨는 이펙트가 나며, 폭발 피해는 적에게 붙는 `morphs_s_2[wake_burst]`(0.01초)의 끝 → 같은 검사에서
  `[nightmare_listener]`의 끝(그 적의 다음 버프 틱 끝, 전에는 깨는 피해 그 자리에서); 그 사이 적이 떠나면 떠날 때 터진다(`Entity.OnFinish` → `Clear`).
  [화면 미확인] 깨는 소리는 이펙트와 같이 깰 때 난다(공식 소리는 폭발 때 — 한 틱 차이).
  락락(`char_4040_rockr`) S2 과부하 — 스킬 끝이 `rockr_s_2[switch_mode]`(우리 'rockr:mode')를 끝내고, 그 끝 사건의 `FinishBuffsById`가 더 새 버프
  `[overload]`에 끝 표시(공격력은 바로 빠짐)하므로 `[overload]`의 끝은 그녀의 다음 버프 검사다: 거기서 서 있으면(`IfTarget`) 기절 — 길이는
  `AssignBuffExistingTimeIntoBlackboard`의 `Buff.existingTime`이라 끝 표시까지 있던 시간(`Buff.OnTick`은 끝난 버프의 시간을 더하지 않음, 공식 클라에서
  확인) —, 드론 상한 배율이 돌아가고(`ModifyFunnelMaxAtkScaleMultiplier`), `rockr_stun_01`·`_02`와 소리 `rockr_overload_finish`(`kitHit` `rockr:ovf`).
  전에는 모두 스킬 끝 그 자리에서(기절은 `onEnd`, 소리는 스킬 꺼짐 사건 `endK`, 이펙트는 렌더의 스킬 끝).
  니어 더 래디언트 나이트(`char_1014_nearl2`) S2 철수 — 끝 표시 꼴이지만 시각은 그대로 스킬 끝이다: 철수 버프 `nearl2_s_2[withdraw]`(앞 오퍼레이터가
  【카시미어】면 `[withdraw][combo]`)는 스킬 프리팹의 덧붙은 능력(`AppearSkill._extraAbilities` = `OccupyZero` 패시브 버프 `nearl2_s_2[end]`, 그 시작이 만듦)이
  배치 때 `BasicSkill.OnBorn`에서 먼저 붙고, 스킬 버프 `nearl2_s_2`는 그 뒤 `AppearSkill.OnBorn`의 `UseSkill`이 붙인다(공식 클라에서 확인) — 철수 버프가 더
  오래되어, 스킬 버프의 끝이 끝 표시하면 같은 검사에서 끝난다. 그 끝(ON_BUFF_FINISH)은 카드 버프(`CreateCardBuff` `UNTIL_NEXT_SPAWN`, 비율 `respawn_time`)
  다음 `Withdraw`. 스킬 동안 쓰러져도 떠날 때(`Entity.OnFinish` → `BuffContainer.Clear`) 철수 버프의 끝이 돌아 카드 버프가 생기고, 재배치 타이머는 그 뒤
  `Deck.Card.OnRecycle`에서 잡히므로 그 재배치도 ×1.25(연계면 ×1)다 — 우리 키트 버프 'nearl2:respawn'(`redeployMul`, 다음 배치 때 지움; 전에는 스킬 끝
  철수에만 배율, 쓰러지면 ×1). 크루스 더 킨 글린트(`char_1021_kroos2`) S2 — 끝 표시(`[warming_counter]`의 `FinishBuffsById` `[warming]` → 그 끝이
  `[warming_counter]`를 끝냄)는 끝 사건이 없는 셈 버프뿐이라 옮길 것이 없다. 대신 같은 템플릿에서: 40타 셈은 S2 모드의 패시브 버프 `kroos2_s_2[warming]`이
  그녀의 ON_CALCULATE_DAMAGE마다 한 층, 스킬 모드의 「中的」(`kroos2_t_1[critical]`)도 ON_CALCULATE_DAMAGE에서 주사위 → 공격력 배율 → 대상 기절·이펙트 —
  `BattleFormula.CalculateDamage`는 쏜 쪽의 `OnCalculateDamage`를 대상 쪽보다 먼저, 취소 여부를 보지 않고 부르므로(공식 클라에서 확인) 회피된 화살도
  세고 기절시킨다(우리 `hit`; 전에는 맞은 화살만 `damaged`에서 — upstream 그대로). 스킬 밖 「中的」은 따로 고르는 공격 능력의 화살이라 그대로 맞은 화살만.
  적 키트(2026-12-12 — 이 모드 적 프리팹에서 닿는 템플릿 가운데 끝 표시되는 버프에 ON_BUFF_FINISH가 있는 것): 가상적: 정체(`enemy_9007_acelem`)의
  기생 — 숙주의 `enemy_acelem[to_parasitic]`은 제 트리거(0.03초)가 출처가 죽었으면, 파생 `[check_block]`(붙은 때부터 0.2초)이 숙주가 더 막지 않으면
  끝 표시하므로 기생의 끝(모드 Default로)은 숙주의 그 버프 틱 끝이다 — 우리 숙주 버프 'ab:parasiteCheck'(전에는 정체의 키트 틱·죽음 그 자리에서).
  그 끝의 `TriggerAbility` Reborn은 `_castDirectly`가 꺼져 능력 자신의 `CastToTarget`을 부른다(2026-12-12, 공식 클라에서 확인 — `Nodes.TriggerAbility.Execute`;
  `TriggerEnemySkill`처럼 적의 상태 기계를 거치지 않고, `Enemy.States.MoveState.OnTick`은 시전 중인 능력을 묻지 않음): 정체는 `Start`(1초) 동안 서지 않고 걷는다.
  그 시전 끝(`BuffToOwner` ON_CAST_END `acelem_reborn` — 모드 1 → 0, 둘 다 상태 기계 재시작)에 그사이 막혀 시작한 기생 시전(Combat)이 끊기고 다시 시작한다
  (`element.js kitParasite` `rebornEnd`; 전에는 끝난 바로 뒤 막히면 1.2초 뒤 다시 붙음). 숙주가 필드를 떠나면(`Entity.OnFinish` → `BuffContainer.Clear`) 그 자리에서 끝난다 —
  우리 엔진은 떠나는 아군의 버프를 끝 사건 없이 버리므로 키트가 그 퇴장을 지켜봄(`otherDeath`; 전에는 정체의 다음 키트 틱).
  수둔 닌자(`enemy_10116_ymgtop`)의 회전 — 시전 버프 `ymgtop_m0_s[switch_mode]`가 그 자리에서 M1로 바꾸고(상태 기계 재시작) `BeginAnim`을 시전해(`TriggerEnemySkill`
  `_interruptCurAbility`) `Skill_Begin` 동안 서고, M1의 패시브 `ymgtop_m1_t[end_rotate]`(`rotate_duration` 60초)의 끝(그의 버프 틱 끝)이 첫 모드로 되돌리고 `EndAnim`을
  시전해 `Skill_End` 동안 선다; 失衡이 끝날 때(`ymgtop_a[switch_mode]` ON_BEFORE_EXIT_UNBALANCED_STATE)도 같다. 모드가 붙은 지 `protection_duration`(1초) 안이면
  (`ymgtop_t[protection]`, 두 모드의 패시브) 전환하지 않는다. 회전 피해(`rotate_trigger`)는 전환부터 `interval`(1초)마다(`special.js` 'ab:endRotate'; 전에는 키트 틱에서
  전환하고 두 클립 동안 걸었으며, 피해는 태어난 때부터 센 초에 맞춰 났다). 두 시전은 능력 이름 사건을 내지 않는다(화면은 모드 전환으로 두 클립을 틂).
  축제 재즈 연주가(`enemy_10034_cnvsax`) 狂欢式演奏 — 채널 버프 `enemy_cnvsax[cd]`는 침묵으로 꺼질 때(ON_BUFF_DISABLE) 끝 표시되고 그 끝이 시전을 끊으므로
  침묵 뒤 그의 버프 틱 끝에 채널이 끝난다(전에는 다음 0.5초 타격 때). 자로, '늑대 군주'(`enemy_1535_wlfmster`) 溶血骇惧 — `enemy_wlfmster_damage_record`가
  HP 변화마다(ON_APPLIED_MODIFIER) 기록보다 `hp_ratio_offset` 넘게 줄었으면 끝나고, 그 끝이 모든 오퍼레이터에 `enemy_wlfmster_remove_cage`를 주어 우리 굴레
  `enemy_wlfmster_fearcage`에 끝 표시 — 굴레는 피해가 닿는 그때 꺼지고(그 끝은 각 오퍼레이터의 다음 버프 검사), 마지막 굴레와 함께 7초 静默이 그때 시작
  (전에는 0.1초마다의 키트 틱에서 바로 끝). 가상적: 총의 【末日布道】 — '총을 부수는 리드'(“碎铳之簧”)의 `achunt_dog_move`(`dog_duration` 5초)가 다 되면 그 버프 틱 끝에
  ON_BUFF_FINISH(모드 0 재시작·추적 끔)이므로 추격의 끝은 버프 'boss:dash'의 `onExpire`(전에는 키트의 시계 — 失衡 동안은 失衡이 끝날 때까지 추격이 남았다).
  옮길 것이 없던 것: '갑주를 부수는 해머'·'갑주를 베는 검' `acstmb_s_1[stun_back]` → `[special_stun]`(같은 검사에서 끝나 교체 — 우리 'boss:downed' `onExpire`와
  같은 틱), 이 모드에서 붙지 않는 것(`block_mcreep[to_mcreep]` — `enemy_mcreep_able_to_be_blocked`를 지닌 유닛이 없음, `enemy_vtmstr_equip_shield[A/B/C]` —
  `enemy_vtmstr_equip_avaliable`을 지닌 적이 없음, `trap_cnvfwks[route]`), 클립 짝만 바꾸는 길조의 비린 `parrot_m0/m1_t[speed_up_core]`.
- 방패가 깨질 때(2026-12-12, 공식 클라에서 확인 — 버프 템플릿의 ON_TAKE_DAMAGE `BlockDamage` → `FinishBuff`): 다 쓴 방패(남은 횟수·양이 0, 수정자·깃발 없음)는
  `damage.js absorbShields`가 끝 표시만 한다 — 상태 끝과 `onRemove`(ON_BUFF_FINISH)는 그 피해의 받은 피해 훅(`damaged` = `OnTakeDamage`) 뒤 검사에서
  (HP가 0이 되면 그 앞의 `fatal` 검사), 전에는 흡수하는 그 자리에서. 같은 그래프에서 깨진 뒤 바로 도는 노드는 버프의 `onBreak`(흡수가 끝난 뒤 그 자리):
  '즈자이'(적 리더, 버프 `enemy_xi_s2[shield_last]`)의 마지막 층 `InterruptEnemyAbility`, 메커니스트(`char_4230_mcnist`) S2 방패의 깨짐 처리 깃발(`mcnist_s_2_shield` —
  같은 피해의 `damaged`가 읽음). 끝 사건이 있는 것: 아르케토(`char_332_archet`) 재능 방패 `archet_t_2`의 SP(`ModifySp`)·이펙트는 그녀의 그 검사에서;
  머드락(`char_311_mudrok`) 재능 층 — 맨 위 층 `mudrok_t_1[shield_a]`의 끝이 층 타이머 `[recharge]`를 새로 만들고(`CreateBuff`) 그 층이 생길 때 타이머를 끝내므로
  (`[shield_a]` ON_BUFF_START `FinishBuffsById`; 배치 때 타이머는 재능 능력의 `_buffs` `[recharge]`·`[init]`), 가득 찬 채 한 층이 깨지면 다음 층은 그때부터
  `interval`(9초) 뒤(전에는 배치 때부터 9초마다 — 깨진 뒤 남은 몫만큼 일찍). `FinishBuff`가 없는 방패(`humus_t_1`·`judge_t_1`·`varkis_s2[shield_core]`·`rmixer_t2`)는
  공식에서 0으로 남는데 우리는 끝낸다 — 키트가 다음 충전을 새 버프로 하고 깨짐 시각만 읽어(산크타 믹사파라토 `char_4194_rmixer`의 `onRemove`는 같은 시각) 게임 동작은 같다(층 차례는 ①).
- 남은 차이(공식 동작은 앎): ① (풀림 2026-12-12 — 위 「버프 목록의 차례」; 재발 방지: `test/sim/remove-buff.test.js` 「event priority …」.)
  ② 엔진에 사건이 없는 버프 그릇 사건(배치·자리 이동 `OnOwnerBorn`·`OnOwnerLocate` — 새로 서는 유닛이나 버프를 다 지우는 이동이라 기다리는 끝이 없음, 부활
  `OnOwnerReborn`·소환물 모드 전환 `allyMode` 등 키트가 하는 사건)은 검사하지 않는다 — 끝은 늦어도 그 유닛의 다음 버프 틱. ③ `removeBuff`를 쓰는 키트 가운데
  공식 끝이 `FinishBuffsById`·`FinishBuff`인데 끝 사건(소리·이펙트·다른 버프)을 그 자리에서 내는 것 — 적 템플릿 대조(2026-12-12)에서 찾은 것은 위 키트로 모두 옮겼다. 슈(`char_2025_shu`) S3의 `[enemy][leave]` → `[enter]` 끝(수 −1)은 칸 사건 셈으로 옮김(diy.md 「선발 추가 슈·리·유넥티스·에벤홀츠」 「땅 위 적」 셈). 블레이즈 디 이그나이팅 스파크 재능 되살아남의 기절은 끝 사건이 아니다
  (아래 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」).
- golden(2026-12-12): roster-043(인형사 전환 끝의 HP 채움이 같은 틱의 다른 버프 피해 뒤로), hidden-boss_8-pair·coop2-ABYSS-10-boosted(보스 `downed` 끝 앞에
  같은 틱의 지속 피해 한 번) — 모두 시간이 다 된 버프의 끝이 버프 틱 끝으로 간 것. 같은 날 사건 검사 뒤: roster-043·hidden-boss_8-pair가 다시 움직임 —
  유닛의 버프 틱 안에서 다른 버프의 지속 피해가 그 유닛을 칠 때, 시간이 다 된 버프(인형사 전환, 보스 `stun`·`boss:downed`)가 피해 계산
  (`OnBeingCalculateDamage`) 자리에서 끝나 그 피해보다 먼저.
- 재발 방지: `test/sim/remove-buff.test.js` 「finishBuff: off at once …」·「finishBuff: every event of the unit's buff container …」·「finishBuff from a finish …」·「a buff that runs out ends at
  the end of its unit's buff tick …」, `test/content/op_lmlee.test.js` 「S2 驱凶辟邪 bursts early」, `test/content/kits_t6.test.js` 「流明 应急处理 …」,
  `test/content/op_morphs.test.js` 「S2 闹钟静悄悄 …」, `test/sim/remove-buff.test.js` 「a broken shield …」, `test/content/kits_alt_t4.test.js` 「泥岩 沃土予身 …」,
  `test/sim/feedback3-stunsp.test.js` 「洛洛 S2: the overload is off with the skill …」, `test/content/kits_alt_t6.test.js` 「6_17 耀骑士临光 S2 …」(스킬 동안 쓰러짐),
  `test/content/kits_t4.test.js` 「寒芒克洛丝: S2 counts a dodged shot …」, `test/content/enemies_bosses.test.js` 「…假想敌：淤困: harder to target …」·
  「…扎罗，“狼之主” …」, `test/content/enemy-skill-proj-wait.test.js` 「节日爵士乐手: a silence ends the channel …」,
  `test/content/enemies_bosses.test.js` 「…水遁忍者: it stands for Skill_Begin …」·「…水遁忍者: the first spin damage comes …」·「…假想敌：淤困: after an attachment ends …」·
  「…假想敌：淤困: the host retreating ends the attachment on the spot …」.

### 凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새 (2026-12-11; 공중 적은 upstream PR #749 일부)

- **새**(공식 클라에서 확인 — `Svash2EmitProjectileFixedDirection`, `projectile_chr_svash2_s3_bird_self`; PRTS 备注 「一道碰撞半径0.8，持续0.3s，移动速度10.0的弹道」): S3 동안 공격마다 자기 자리에서 새 하나가
  스킬 범위의 첫 적(위협도 순, 저지 우선 없음) 쪽으로 곧게 날아 속도 10으로 3칸을 가며, 반경 0.8에 스친 적을 지나는 때 한 번씩 친다(`ai.js throwPassShot`, 공격 프로필 `passShot`). 겨눈 적이 그의 자리에 겹쳐
  있으면 정면으로. 전에는 공격 순간 대상과 같은 줄(배치 방향)의 범위 안 적을 모두 한꺼번에 쳤다 — 대각선 방향과 3칸 밖이 달랐다.
- **【협동 공격】**(2026-12-11, 공식 클라에서 확인 — 버프 템플릿 `svash2_s_3`·`[global]`·`[1f_delay_create_build]`·`[target_bird_onuse]`·`[summon_bird]`, `Nodes.CheckCanTriggerLikeAttack`, 능력 `BirdAttack_Ally`·`BirdAura`;
  PRTS 备注와 같음): S3 동안 배치된 우리 편 오퍼레이터(소환물은 아님, 이 모드에서는 재배치·【이동】)에게 새가 붙는다.
  - 누가: 비용 교환이 남은 채 켠 스킬이면 그 스킬 동안 **처음** 배치된 한 명만(떠나면 그 스킬에서는 끝), 교환을 이미 쓴 뒤 켠 스킬이면 가진 오퍼가 없을 때마다 다음 배치 오퍼. 버프가 0.1초마다 보고(그 사이 둘이 배치되면
    나중 것), 다음 차례에 붙는다. 교환은 대기 오퍼가 둘 이상이어서 실제로 바꿨을 때만 쓴 것이다(전: 바꿀 것이 없어도 첫 시전에 썼음).
  - 무엇: 붙은 뒤 1초, 그 뒤로는 실버애쉬 더 레인프로스트의 지금 공격 간격마다, 그 오퍼의 자리·방향의 스킬 범위(3-1)에 그가 고를 수 있는 적이 있으면 첫 적(위협도 순) 쪽으로 같은 새를 보낸다 — 공격력·취약·귀속은 그의 것
    (`ai.js throwPassShot`의 `at`). 적이 없으면 생길 때까지 차례마다 본다. 그 오퍼나 그의 기절·공격 불가는 막지 않는다. 세는 단위는 0.034초(`op-svash2.js JOINT`). 같은 범위의 은신도 그의 것과 같이 무효가 된다.
  - 끝: 스킬이 끝나거나 그가 쓰러지거나 그 오퍼가 떠나면. 손으로 놓는 风雪之眼로 옮기는 길은 이 모드에 없다.
  - 그림·소리(2026-12-14, 공식 클라에서 확인 — 버프 템플릿 `svash2_s_3[target_bird_onuse]`·`[1f_delay_create_build]`·`[bird_on_target]`, 투사체 `projectile_chr_svash2_s3`·`_s3_bird`,
    `audio_data`): 붙을 때 그 오퍼에게 `svash2_eagle_fly_01`(버프의 `overrideEffectKey`)과 오라 `svash2_skill_03_range_01`, 오라의 BORN(`svash2:s3born`)이 나고 새가 떠날 때까지 남는다.
    새를 보낼 때마다 그 오퍼 자리에서 나는 방향 x > 0이면 `svash2_skill_03_trail_right_01`, 아니면 `_trail_left_01`(0.3초)과 BORN(`svash2:s3allyborn`), 맞은 적마다
    `svash2_skill_03_hit_01`과 HIT(`svash2:s3allyhit`). 붙는 소리 `svash2_s_3[bird_attach]`는 공식 소리 표에 뱅크가 없어 안 난다. 키트가 fx `svashBird`(`on` 1·0, `send` 1 + 방향)와
    피해의 순간 `projectile_chr_svash2_s3_bird`를 싣고, 렌더러는 `render/fx/kitofficial.js` `svashBird`·`hit`과 `fxgame.js svashAllyBird`가 그린다. [화면 미확인]
    붙을 때 그 오퍼에게 시전되는 `BirdAura`는 실버애쉬 더 레인프로스트의 능력이라(`TriggerAbility` `_ownerType` BUFF_SOURCE) 그 시전 이펙트 `svash2_skill_03_deploy_01`(`_castEffects`
    ON_CAST_START, 프리팹 1초)은 시전 대상이 아니라 그에게 난다(2026-12-14, 공식 클라에서 확인 — `UberEffectEmitter.CastEffectOptions.CreateEffect`는 능력 주인에게 주인의 방향으로 만든다;
    S3 시작의 `BirdAura_Self`와 같은 그의 시전 이펙트, `kitofficial.js svashBird`의 `cast`).
  - 그의 몸(2026-12-14, 공식 클라에서 확인 — `skchr_svash2_3` `BirdAura`·`IdleAnim`, 버프 템플릿 `svash2_s_3[idle_anim]`, `AbstractAnimatedAbility.OnCastStart` →
    `DealWithFaceDirection`, `AnimationEmitBehaviour._DoPlayAnimation`, `BuffDuringCastingFixed.OnCastFinish`): 새가 붙는 순간 `BirdAura`의 `_faceToTarget`으로 그 오퍼 쪽으로
    돈다(공격 중이어도 — 사건 `['face', 그, 그 오퍼]`, 다음 휘두름이 다시 돌림). 그가 IDLE(`Entity.canUseAbility` + 상태 IDLE: 기절·빙결·수면 아님, 공격·저지 상태 아님,
    탄생·스킬 상태·시전 단계·시작 클립 아님 — `op-svash2.js idleNow`)일 때만 `Skill_3_Deploy`를 튼다(렌더는 rules/render.md 「스킬 중 공격 클립」). 시전이 거는
    `svash2_s_3[idle_anim]`(1.1초, 시전이 끝나면 — 새가 떠나면 — 지워짐)이 끝날 때 `IdleAnim`이 IDLE이면 `Idle`을 틀며 배치 방향으로 돌려세운다(`['face', 그]`);
    IDLE이 아니면 아무것도 안 하고, 그가 다음에 IDLE에 들어설 때(`IdleState.OnEnter` → `TryFaceToIdleDirection`, `ai.js faceIdle`) 돌아선다. 돈 것을 `u.faced`로
    두지 않는 까닭: `faceIdle`이 다음 판정에 바로 돌려세움 — 1.1초 뒤 IDLE이 아니었을 때만 `faced`를 세운다. 그 오퍼가 1.1초 안에 떠나면 `svash2_s_3[idle_anim]`이 그때
    지워지고(`BuffDuringCastingFixed.OnCastFinish` → 끝 처리 `Buff.OnFinish` → ON_BUFF_FINISH) `IdleAnim`도 그때 온다 — 키트는 새가 떠나는 fx에 그가 IDLE이면
    `signal: 'birdAura', own: 1`을 실어 렌더가 `Skill_3_Deploy`를 끊는다(`op-svash2.js birdOff`, rules/render.md 「스킬 중 공격 클립」). S3 시작의 `BirdAura_Self`는 그 자신이 대상이라
    돌지 않고, 그때 그는 스킬 상태라 클립도 없음(2026-12-14, 공식 클라에서 확인 — CastSkill `_switchToState` 1의 `SwitchToSkillState`; `SkillState._StartSkill`의 끝 콜백이
    뿌리 능력 `ActiveBuffAbility`의 시전이 끝나야 IDLE로 돌리는데, 그 버프의 `BirdAura_Self` 시전과 ON_CAST_START는 `DoOnSpellStart` 안에서 일어남);
    그 `IdleAnim`은 이미 배치 방향이거나 `faceIdle`이 하는 일과 같아 따로 두지 않음.
    재발 방지: `test/render/svash2-bird-aura-clip.test.js`.
  - 재발 방지: `test/content/kits_alt_t5.test.js` 「凛御银灰 S3 变革已至 协同攻击」(사건·소리 키·순간까지), `test/render/kit-marks-fx.test.js` 「凛御银灰 S3 【协同攻击】」.

- 규칙: S3 동안 공격이 공중 적을 고르고, 새가 스친 공중 적도 맞는다(`kits/ops/op-svash2.js` 스킬 `targeting.canHitFly`,
  `beforeAttack`의 대상 고르기). 전에는 발동만 됐다 — 스킬 범위 발동은 이미 공중 적을 센다(`skills.js` `TRIGGER_PROFILE`) — 공중 적만 있으면 켜진 채
  아무도 못 쳤다.
- 근거: PRTS 凛御银灰 S3 备注 「可对空」. upstream PR #749의 트리거 범위 부분은 우리 「스킬 범위 발동」(위)과 겹쳐 안 받음.
- 테스트 `test/content/kits_alt_t5.test.js` 「凛御银灰 S3 变革已至 hits flying enemies」(공중 적 둘만: 켜지고 둘 다 맞음). golden: roster-043.

### 琳琅诗怀雅(스와이어 디 엘리건트 위트) S3 千金一掷는 닫히지 않는다 (관리자 결정 2026-10-22, upstream `4d11e97d`)

- 규칙: S3는 켜지면 그녀가 필드를 떠날 때까지 켜져 있다 — 이중 타격, 처치·특성 지불 금화(상한 10)는 그대로, 금화는 상한에서 멈춘다. 닫힐 때의 금화 사격
  (앞 2-4 범위와 막은 적에게 금화마다 물리 피해 + 작은 밀치기)은 판에서 나오지 않는다(`kits/ops/op-swire2.js` S3 = `toggle` + `hits: 2`).
- 전에는 포크 전 upstream 관리자 결정(2026-10-04)을 물려받아 금화가 상한이고 스킬 공격 범위에 지상 적이 있으면 스스로 닫고 쐈다. 우리 관리자 결정이 아니었고,
  upstream도 플레이어 요청으로 철회했다.
- 근거: PRTS 卫戍协议/帮助 技能操作 「通常不会自动关闭技能」, 스킬 글은 「主动关闭」 때만 금화를 쓴다 — 이 모드에는 손으로 닫는 조작이 없다.
- 이펙트: S3 끝 동전·`S3_End` 렌더 연결은 남김(`fx.md`, 판에서는 안 나옴).
- 테스트 `test/sim/feedback3-swire-s3.test.js`(upstream 그대로: 적이 범위 안·밖·없음 모두 상한에서 안 닫힘, 사격·밀치기 없음, 퇴각에도 사격 없음),
  `kits_alt_t3.test.js` S3 사례(upstream 그대로). 사격·밀치기·동전 대상 사례는 지움(`feedback1-followups`·`feedback1b-displacement`·`feedback1d-push`
  ·`talent-shot-events`·`playtest5-targeting` 목록). golden: roster-039.

## upstream 0.3.2–0.3.4 대조 이식 — 피해 계산 (2026-10-29)

upstream master `c9d804f4`·dev `06a92237` → master `f07b8965`·dev `71b2363f` 대조에서 받은 피해 계산 수정 6건(관리자 결정 2026-10-29). upstream 0.3.2의 새
상해 판정 커널 위 코드라 모두 손 이식이고, 커널과 순서 모델 자체는 받지 않았다(보류). 6건 모두 우리 엔진에서 같은 증상을 먼저 재현했다(새 시험이 수정 전 코드에서 실패).
- **보류한 순서 모델이 우리와 다른 점**(관리자 결정 2026-10-29: 커널을 통째로 받지 않는다. 순서 모델은 우리 `server/sim/damage.js` 위에 따로 설계하는 큰 작업이라 보류하고, 하게 되면 설계 조사부터 승인을 받는다): upstream의 새 커널(upstream PR #802·#844, upstream #798의 연속)은 회피·실드·장벽·감쇄·분담을 버프별 우선순위, 같으면 얻은 순서로 처리한다. 공식 클라도 버프를 그렇게 줄 세운다(`SortedDoubleBufferedBuffList.Add`·`Buff.CompareTo`; PRTS 伤判效果). 우리 `damage.js`는 순서가 고정이라 아래가 다르다.
  - 맞은 횟수로 쓰러지는 적(频次): 우리는 장벽과 훅이 1로 바뀐 피해를 본다. 공식은 HP 단계에서 1로 바꾼다.
  - 반사 피해(`inverse_damage`): 공식은 회피되거나 막힌 타격에는 나가지 않는다(`_filterModifierCancelled` false).
  - 스카디 더 커럽팅 하트(`char_1012_skadi2`) 「신세대」의 고정 감쇄: 우리는 방어·저항 역산으로 흉내 낸다.
  - 피해 분담: 우리는 분담이 장벽 앞에서 깎인다. 공식의 `DamageSplit`은 피해 수정 이벤트를 건너뛴다(SKIP_MODIFIER_EVENT).
  - 주술 메딕(咒愈师)의 치료량: 우리는 장벽 뒤 값으로 센다.
  - 오퍼레이터 15명 남짓의 결산 시점. upstream은 이 이식에서 golden 288개 중 103개가 움직였다.
이름은 공식 한국어로 쓴다(관리자 결정 2026-10-29, 위 「쓰는 법」).

### 오퍼레이터가 받는 원소 폭발 피해는 회피할 수 있다 (upstream `6c2873eb`, `741428e3`)

- 규칙: 오퍼레이터 쪽 폭발 피해(소각 1200 마법, 침식 800 물리, 쇠약 초당 100 마법)는 다른 물리·마법 피해처럼 회피 판정을 거친다(`server/sim/damage.js resolveBurst`의
  `hit`에서 `canDodge: false`를 뺌). 무출처·처치 귀속은 그대로. 적 쪽 원소 대미지는 원래 회피가 없어 바뀌지 않는다. 신경 손상 폭발의 1000 트루 대미지도 회피 대상이 아니다.
- 근거: 공식 `buff_template_data` `ep_break_fire_char`·`ep_break_water_char`·`ep_break_anger_char`의 무출처 피해 노드 — `_ignoreCancelReasonMask` NONE(회피로
  취소되는 것을 막지 않음).
- 테스트 `test/sim/combat.test.js` 「element bursts on operators can be dodged」.

### 다기(적)는 마법·트루 대미지만 센다 (upstream `741428e3`)

- 규칙: `hitCountArts`(청자 다기 `enemy_1204_msfhu`·채색 다기 `enemy_1204_msfhu_2`)는 마법·트루 대미지 한 번에 1씩 준다. 물리와 원소 대미지는 0(`damage.js`의 빈도 갈래).
  전에는 원소 대미지도 1로 셌다. `hitCount`(다른 빈도 적)는 그대로 모든 종류.
- 근거: 적 표 문구 「마법 혹은 트루 대미지 4회 피격 시 쓰러진다」. 두 적 프리팹은 기물형 적(`PropLikeEnemy`)에 `_acceptSpecificDamageType` 1·`_acceptDamageType`
  MAGICAL이고, 그 적의 HP 조정값은 트루(PURE)와 `_acceptDamageType`만 받고 물리·원소(ELEMENT)는 거절한다(공식 클라에서 확인, 2026-10-29). 다른 빈도 적(`_acceptSpecificDamageType` 0)은 모든 종류를 1로 센다.
- 테스트 `test/content/enemies_bosses.test.js` 「茶器 (hitCountArts)」.

### 호시구마의 「전술 장갑」은 종류·출처를 가리지 않고 막는다 (upstream `741428e3`)

- 규칙: 호시구마(오퍼레이터)의 25 % 대미지 무효화가 모든 피해 한 번 — 트루 대미지, 무출처, 적이 아닌 출처 포함 — 에 걸린다(`kits/ops/op-hsguma.js`).
  원소 게이지 채움(`element`)은 피해가 아니라 막지 않는다. 전에는 적이 낸 물리·마법만 막았다.
- 근거: 공식 `hsguma_e_002_t` BlockDamage `_filterDamageType` false. `docs/SIM.md` 원소 절의 무효화 문장도 고침.
- 테스트 `test/content/kits_alt_t4.test.js` 「星熊 战术装甲」.

### 틴맨 연금 장판의 피해는 무출처이고 회피할 수 있다 (upstream `aa74f76a`)

- 규칙: 틴맨(오퍼레이터) S1·S2 연금 장판의 초당 마법 피해는 `sourceless`(무출처)다. 그녀의 피해 증가 배율·관통이 안 붙고, 훅은 출처 없이 보며, 처치·통계는 `credit`으로 그녀에게
  간다. 회피 판정도 거친다(`canDodge: false`를 뺌). 재능 「쇠락의 영혼」 배율은 대상 쪽 훅이라 그대로 붙는다(`kits/ops/op-tinman.js`).
  `'dmg'` 이벤트의 공격자 칸(6번째)은 무출처면 null이지만, 이 피해만은 `showSource`로 그녀의 id를 남긴다. 클라가 장판의 틱 소리(`tinman_s_2[audio]`)를 그녀에게
  묶어 내기 때문이다(`damage.js attackerId`). 빼면 실제 판에서 틱 소리가 사라진다(`test/audio-skill-hit-signals.test.js` 실제 매치 경로).
- 근거: 공식 `tinman_s_1`·`tinman_s_2`의 무출처 마법 피해 노드, `_ignoreCancelReasonMask` NONE. 처치 귀속은 우리 엔진의 무출처가 이미 출처를 `credit`으로 남겨 깨지지 않는다.
- 테스트 `test/content/kits_t1t2.test.js` 「锡人 alchemy units」, 기존 틴맨 장판 시험은 `credit`으로 셈.

### 틴맨 연금 장판은 적마다 타이머, 이 모드의 첫 틱은 0~1초 무작위 (2026-12-03, 2.8.01 버프 템플릿)

- 규칙: 틴맨(오퍼레이터 `char_4151_tinman`, 맹약 숨은 기물 `chess_char_1_16`·규정 기물 포함) S1·S2의 연금 유닛은 던진 자리로 날아가 닿은 뒤부터 프레임마다 안에 든 지상 적을 보고,
  들어온 적마다 자기 1초 타이머로 피해를 준다. 이 모드에서 첫 틱은 그 적이 들어온 뒤 전투 난수로 새로 뽑은 0~1초다. 나가면 끝나고, 다시 들어오면 다시 뽑는다.
  S1 약화·재능 「쇠락의 영혼」과 아군의 S2 재생은 들어온 순간 붙고 나가는 순간(또는 유닛이 멈출 때) 떨어진다(`kits/ops/op-tinman.js` `alchemyUnit`).
- 비행(2026-12-11): 총구에서 속도 3(PARACURVE)으로 날고 대상을 따라가지 않는다. 닿을 때까지 아무 일도 없고, 닿은 때부터 `projectile_delay_time` 뒤 멈춘다(위 「투사체가 닿고
  멈추는 때」). 전에는 던진 순간부터 작용했고, 재생은 1초마다 다시 붙여 최대 1초 늦고 남았으며, 약화·「쇠락의 영혼」은 나간 뒤 최대 0.3초 남았다.
- 던지는 자리(2026-12-11): S2는 시전을 시작할 때 자기 범위(공격 거리 증가 제외)에 지상 적이 있으면 타격 순간 다시 고른 지상 적의 자리(없어졌으면 처음 적의 자리), 없으면 정면
  가장 먼 칸(`HitTile`, 쏜즈 더 로드스타 S2·홈바운드와 같은 고르기 — `shared/tier1.js farthestForward`). 공중 적은 대상이 아니다(전: 공중 적이나 바로 앞 칸으로 던짐).
  전에는 장판 전체가 던진 순간부터 1초마다 안의 적을 한꺼번에 쳤고 첫 틱이 바로였다. 유닛의 끝(ALC-X SP 보너스가 세는 것)도 이제 지속 시간 끝이다. 전에는 S2가 1초, S1이 0.25초 일찍 끝났다.
- 근거: 템플릿 `tinman_s_1[creator]`(시작 때 이 모드면 `EnsureBlackboardDefaultValue` `tinman_autochess_delay_min` 0·`_max` 1, `overrideIfExists` → `AssignRandomValueToBB`
  `first_trigger_interval`, 그다음 파생 `tinman_s_1[dot]` 1초 주기), `tinman_s_2[buff]`(`FilterGameMode` AUTOCHESS면 자기 트리거는 비고, 적이면 같은 두 노드 뒤 파생
  `tinman_s_2[damage][autochess]` 1초 주기). 노드·파생 버프의 블랙보드·`Buff.Reset`은 diy.md 「홈바운드」 이 모드의 첫 틱과 같다(공식 클라에서 확인). 적마다 붙고 떼는 것은
  투사체 프리팹 `projectile_chr_tinman_s1`·`_s2`의 `_detachBuffsWhenTargetLeave`·`_detachAllBuffsWhenStopped`(공식 클라에서 확인). 들고 나는 것은 `AuraHitBehaviour`의
  충돌체 이벤트라 바로 처리된다(`OnTriggerEnter2D`·`OnTriggerExit2D` → `TargetEnterExitHandler`; 10틱마다 다시 보는 것은 들어올 때 검사에 걸린 대상뿐). 닿은 다음 단계부터 보는 것은 [추정·엔진: 충돌체를 켠 뒤의 물리 이벤트 순서].
- 재발 방지: `test/content/kits_alt_t2.test.js` 「2_19 锡人 S1 / S2 in this mode」(적 넷이 저마다 다른 첫 틱, 그 뒤 1초 간격).
  「the unit flies to its spot first」(비행, 나가는 순간 떨어짐)·「with no ground enemy the unit goes to the farthest tile」.
- ALC-X의 「연금 유닛이 전장에 있으면」은 세 연금술사(틴맨·쏜즈 더 로드스타·홈바운드)가 같은 `alchemyOut`으로 누구의 유닛이든, 날아가는 중도 센다(공식 투사체의 `_projectileType` ALCHEMY_UNIT).

### 포덴코 S2 포자는 병이 닿은 뒤부터, 적마다 자기 1초 (2026-12-11)

- 규칙: 포덴코(오퍼레이터 `char_258_podego`) S2 「포자 확산」은 시전 시작에 고른 적에게 병을 속도 10(PARACURVE)으로 던지고(따라감, 그사이 쓰러지면 그 자리), 닿은 뒤부터 `projectile_delay_time`초
  동안 반경 0.9의 포자가 된다. 적은 들어온 순간 맞고 안에 있는 동안 자기 마지막 타격 1초 뒤마다 다시 맞는다. 정지·침묵은 타격이 붙이고 나가는 순간 떨어진다. 1초 안에 나갔다 들어오면
  다음 타격까지 아무것도 안 붙는다. 포자가 끝날 때 처음 노린 적은 어디 있든(마지막 타격이 1초 넘었으면) 한 번 더 맞는다. 전에는 던진 순간부터 장판 전체가 1초마다 치고
  정지·침묵이 1.05초씩 남았다(`kits/ops/op-podego.js`).
- 근거(공식 클라에서 확인): `projectile_chr_podego_s2`의 `MultiHitBehaviour`(`_hitAfterReached`, `OnTriggerStay2D` → `DealHitTarget`), `_keepAlreadyHitTime` 1(`Projectile.CheckTargetAlreadyHit`·
  `UpdateAlreadyHit`: 전투 시각 기준 — 공식 틱 30개는 1초에 조금 못 미쳐 31틱 [추정·서버: 원격 설정 `enableUndeterDirtyFix`가 켜져 있으면 실수 시각이라 30~31틱]), `_detachBuffsWhenTargetLeave`,
  `_alwaysHitTraceTargetInTheEnd`(`OnProjectileStop` → `_DealHitTraceTarget`), 충돌체 반경 0.9·중심 (−0.03, 0.02), 스킬 프리팹의 `podego_silence`·`sluggish`(시간 없음).
- 재발 방지: `test/content/kits_t1t2.test.js` 「1_13 波登可」.

### 치우바이의 「빈틈 포착」은 맞힌 0.1초 뒤에 본다 (upstream `aa74f76a`)

- 규칙: 치우바이(오퍼레이터)의 계산되는 피해마다 「낙화」(모듈 첫 타 3초 속박 또는 확률 속박)를 먼저 걸고, 「빈틈 포착」의 정지·속박 확인과 추가 마법 피해는 0.1초 뒤(`battle.after`)에
  한다. 그래서 같은 타격의 「낙화」 속박도 「빈틈 포착」을 부른다. 공격력은 그때 값(`kits/ops/op-qiubai.js`).
- 근거: 공식 `qiubai_t_1`(모듈 `qiubai_e_002_t`) — 피해 계산 때 대상에 0.1초 버프를 걸고, 그 버프가 끝날 때 상태를 확인해 마법 피해를 준다.
- 부르는 것: 일반 공격만이 아니라 그녀의 계산되는 모든 피해(2026-12-26, 「타격의 버프는 그 피해보다 먼저 붙는다」 치우바이). 추가 피해는 부가 대미지다(`diy.md` 「부가 대미지 되먹임」).
- 테스트 `test/content/kits_alt_t6.test.js` 「仇白 入隙 checks 0.1 s after the hit」.

### 약점 대미지는 이론 피해로만 종류를 고른다 (upstream `aa74f76a` 3)

- 규칙: 물리·마법 중 큰 쪽을 고를 때 관통 + 방어·마법 저항 공식만 본다. 공격자의 `physDealtMul`·`artsDealtMul`과 대상의 `physTakenMul`·`artsTakenMul`은 넣지 않는다
  (`server/sim/content/garrisons/effects/hits.js weaknessType`). 같으면 원래 종류. 그 앞 기본 우선순위 훅의 공격력 배율(바다 괴물 적 공격 시 공격력 200 % `garrison_18_b` 등)은
  이론 피해에 들어가는 공격력 배율이라 그대로 반영된다.
- 근거: 공식 클라 `WeakDamage`는 물리·마법으로 관통 + 기본 공식만 한 번씩 계산해 비교한다(공식 클라에서 확인). PRTS 용어 설명은 이론 피해에 공격력·공격력 배율·추가 공격력·
  % / 고정 관통·대상 방어·마법 저항만 넣고 「피해 판정 효과는 넣지 않는다」고 한다.
- 테스트 `test/content/garrisons_battle.test.js` 「弱点伤害 compares 理论伤害 only」.

golden: fields boss-boss_1-pair·boss-boss_2-pair·boss-boss_2-solo·boss-boss_3-pair·boss-boss_4-solo·boss-boss_5-pair·boss-boss_7-pair·hidden-boss_9-pair·
hidden-boss_10-pair·unite-2·unite-3-wide, matches coop2-NORMAL-3·coop8-HARD-3·coop2-NORMAL-14-standins·coop2-NORMAL-19-coverage-diy, roster-005·006·017·019·
029·036·037·046·047, 이펙트 golden(`fx-events.json`)은 그 판의 전투가 바뀐 만큼.

### 페가수스의 랜스 추가 트루 대미지는 원래 피해의 30 %, 무출처, 원래 피해보다 먼저 (upstream `741428e3` K10)

- 규칙: 페가수스의 랜스(아이템 `chess_item_6_01_e`)를 페가수스의 투구(`chess_item_5_09_e`)와 같이 들면, 그 오퍼레이터가 주는 부가 피해가 아닌 피해 한 번마다 그 피해의
  `atk_scale`(30 %)만큼 트루 대미지를 더 준다. 기준은 공격 배율까지 곱하고 방어·마법 저항과 피해 판정 효과(주는·받는 피해 배율)를 넣기 전의 값(`hit` 훅의 `dmg.amount`)이다.
  추가 피해는 무출처(`sourceless`, 처치·통계는 `credit`으로 그 오퍼레이터)이고 부가 피해(`addition` 태그)라서 다시 랜스를 부르지 않는다. 원래 피해보다 먼저 들어가므로
  그것만으로 적을 쓰러뜨리면 원래 피해는 들어가지 않는다(`server/sim/content/items/effects/bond.js`). 붙은 드론처럼 부가 피해로 치는 공격분에는 붙지 않는다.
  전에는 `damaged` 뒤에 공격력 × 30 %를 그 오퍼레이터 출처로 모든 피해(아이템 효과 피해만 빼고)에 붙였다.
- 무에나(오퍼레이터) 스킬의 「자기 일반 공격(과 그 공격에 딸린 피해)으로 쓰러뜨림」은 공격이 맞은 대상을 `hit` 때도 잡는다. 랜스 피해가 먼저 쓰러뜨려도 그의
  처치로 센다(`kits/ops/op-mlynar.js ownKills`).
- 근거: PRTS 맹약 기록(하) 장비 데이터베이스의 페가수스의 랜스 비고 — 「仅在造成非附加伤害时额外造成无来源真伤附加伤害」, 「额外造成的伤害基于原伤害计算攻击倍率后、计算单位防御力/法术抗性以及
  所有伤判效果前的伤害数值，且先于原伤害处理完毕」. 공식 표의 값 키는 `act2autochess_equip_acarm117_global_buff` `atk_scale` 0.3.
  원래 피해가 회피돼도 추가 피해는 들어간다 — 템플릿 거르기에 `_filterModifierCancelled`가 없음(위 「act2 맹약·장비 템플릿 대조」, 2026-10-31).
- 테스트 `test/content/item-pegasus.test.js`(옛 코드에서 실패), `test/content/items.test.js` 「天马之盔 + 天马之枪」, `test/content/feedback1b_kits.test.js` 「B4 玛恩纳」, `test/sim/funnel-body.test.js` 「Pegasus riders」.
  golden: fields boss-boss_2-pair·boss-boss_3-solo·boss-boss_5-pair·hidden-boss_8-pair·hidden-boss_10-pair, 이펙트 golden boss-boss_5-pair·hidden-boss_10-pair.

## upstream 0.3.1·0.3.2 대조 이식 — 매치 (2026-10-22)

같은 대조에서 받은 매치 층 수정(관리자 결정 2026-10-22). upstream 판정 목록은 `upstream.md`.

### 凯瑟琳(전략) 【定向投放】의 突变细胞는 한 판에 한 번 (upstream #677, `f8bca717` `83ccfcd7`)

- 규칙: 凯瑟琳의 제시(위 「凯瑟琳 【定向投放】은 突变细胞도 준다」)에서 突变细胞를 **골라 손에 넣으면** 그 플레이어의 카운터
  `band:cathy:cellTaken`이 서고, 그 뒤 그녀의 제시는 突变细胞를 빼고 뽑는다(`bands/meta.js up_shop_add_special_goods` — 출처 `band:band_cathy`로
  표시). 이미 쌓여 있던 그녀의 제시에서도 突变细胞 칸만 빠지고 다른 칸은 다시 뽑지 않는다(`player/prep.js pickReward`, 칸이 다 빠진 제시는 사라짐).
  빼야 할 것이 있으면 뽑기 전에 후보에서 빼고 겹치지 않게 하나씩 뽑아(`spDraft.js rollItemId`·`rollPool`의 `exclude`), 남은 후보가 있는 한 칸이 모자라지
  않는다. 봇도 같은 `pickReward` 경로라 같은 제한.
- 근거: activity_table `aceffect_band_26`(count 3, choice 1, `pool_equip_kathe`)에는 횟수 제한이 없다. upstream 관리자의 공식 플레이 기억(2026-10-17)
  을 우리 관리자 결정 2026-10-22로 받음 — **[ASSUMED]**.
- **[ASSUMED]**: 보여 주기만 하고 안 고르거나 손이 차서 거절된 고름은 제한을 쓰지 않는다. 昆图斯(전략)의 3라운드 突变细胞(`aceffect_band_41`)는 따로
  — 그 지급은 제한을 안 쓰고, 제한이 선 뒤에도 그대로 받는다. 제한은 플레이어마다(협동에서 다른 플레이어의 凯瑟琳은 따로).
- upstream과 다른 점: 우리 풀은 효과 전용 장비를 `plus`로 적고(upstream `also`) `weighted` 풀에는 `plus`를 안 붙인다. 효과를 물려받는 전략
  (`effectRef`)이 우리에 없어 그 부분은 안 받음.
- 테스트 `test/match/catherine-cell.test.js`(upstream 파일을 우리 하네스로 — 11건, 옛 코드에서 10건 실패 확인), `feedback5-cathy-pool.test.js` 그대로.
  golden 변화 없음(凯瑟琳이 나오는 matches coop4-ABYSS-7은 突变细胞를 고르지 않음).

### 4인 보스전 짝은 보스 웨이브마다 새로 뽑는다 (upstream #845, 우리 구현)

- 규칙: 최종 공세·히든 코어(보스 웨이브)마다 살아 있는 플레이어를 섞어 둘씩 짝짓고, 홀수면 한 명 혼자(`finalAssault.js pairPlayers` — 매치의
  `rng('pairs')` 흐름 하나만 써서 다른 난수 순서는 그대로). 짝 안에서는 좌석이 앞인 쪽이 왼쪽 반, 필드 번호는 짝의 첫 좌석 순. 라운드 시작에 뽑아
  `bossWaves`에 두고(준비 미리보기·`bossMate`·배치 반쪽), 전투는 그 짝을 그대로 쓴다(`bossRounds.js` — 준비 중 누가 나가면 남은 사람끼리 다시
  뽑음, 전과 같음). 클라 준비 화면의 반쪽 카메라·팀 패널 녹색 테두리는 `m.public bossPairs`를 읽는다(`ui/gameLogic/camera.js bossPairOf`; 보내지
  않는 서버면 예전처럼 좌석 순). 전에는 늘 좌석 순 (1,2)·(3,4)였다.
- 근거: 공식 영상 BV1VCXyBjEN1 p1 40–45분 — 14웨이브 1-4·2-3, 15웨이브 1-2·3-4로 짝이 바뀐다(upstream #845 본문).
- **[ASSUMED]**: 섞는 방식(균등), 짝 안의 좌우(좌석 앞이 왼쪽), 혼자 남는 사람도 뽑기로 정함.
- 감사(`audit.js`): 「좌석 짝」 대신 필드 = 준비 때 뽑은 짝, 살아 있는 사람마다 한 번, 둘씩(홀수면 하나만 혼자), 짝 안 좌석 순.
- 테스트 `test/match/finalAssault.test.js`(뽑기: 같은 시드 같은 짝, 넷의 세 가지 짝이 모두 나옴, 홀수), `feedback5-boss-pair-prep.test.js`(시드 5101 —
  p_0·p_3 / p_1·p_2가 `bossMate`·배치 반쪽·`bossPairs`·클라 반쪽·녹색 테두리·전투 필드에 같고 감사 통과), `test/ui/gameLogic.test.js`(`bossPairs`의 반쪽·
  테두리). 좌석 짝을 전제한 기존 매치 테스트는 `m.rngPairs`를 좌석 순으로 고정. golden: matches coop4-FUNNY-6·coop8-HARD-3(보스 라운드에 셋 이상
  살아 있는 판).

### 联防에서 태어난 적(분열·소환)은 누수자 LP·×N에서 빠진다 (upstream PR #675, `fc9323c3` `212a796e`)

- 규칙: 联防 필드가 돌 때 새로 생긴 적 — 분열 자식(磨砻의 木制瑞印, 沉沙의 断刃), 소환물, 변신 사본, 보스 환영 — 은 태어날 때 `uniteRuntime`
  표시를 받는다(`battle/spawns.js spawnEnemy`: 필드 `kind === 'unite'`이고 스테이지 대기열(`_scheduled`)에서 나온 적이 아니면). 그 적은 누수자의
  LP(`unite.js uniteSurvivors`)와 ×N(`spec.js uniteLeft`)에서 빠진다 — 누수자의 문을 지난 적이 아니므로. 셈 표시일 뿐이라 `counted`(처치 수·
  `killed`·완벽 작전 판정)와 HUD 캡슐은 다른 필드와 같다. 누수자 **자기 전투에서** 분열해 그 자식이 새어 나갔다면 그 자식은 联防 웨이브에 그대로
  들어가 예전처럼 청구된다. 실시간 ×N 상한도 「보낸 수 + 자식 상한」에서 「보낸 수」로(`fields.js uniteBillBounds` = `keySourceCounts`).
- 클라 실행 결과 검증(`fields.js validateClientResult`): `uniteRuntime` 누수는 그 누수자가 보낸 부모의 자식 예산(`takeDerived` — 공식
  enemy_database `DeadSpawn.enemy_key`/`.cnt`)으로만 받고, 예산이 없으면 결과를 거절(`unite runtime`)해 서버가 다시 시뮬한다(`SP_VERIFY` 꺼짐에서도).
  표시는 그 뒤에만, 联防 사양에서만 남긴다(다른 필드의 위조 표시는 버림). `resultDigest`·`compactResult`·`shared/protocol.js isLeak`이 그 필드를 싣는다.
- 근거: NGA 실측 글(「队友协防时打爆，爆出来的次数怪进门不扣血」, upstream PR #675 인용), 공식 표에는 반대 근거 없음 — 관리자 결정 2026-10-22,
  **[ASSUMED]**.
- **[ASSUMED]** 남는 틈: 예산은 출처를 증명하지 못한다 — 스케줄된 몸이면서 다른 적의 자식이기도 한 키는 자식 예산 안에서 표시될 수 있고,
  `SP_VERIFY=all`만 닫는다.
- 테스트(upstream 것을 우리 파일에): `test/sim/hud-capsule-resolved.test.js`(联防/자기 필드 磨砻 분열 대조), `test/match/playtest6-matchflow.test.js`
  (×N이 분열로 오르지 않음, 상한 = 보낸 수), `test/match/clientCombat-review.test.js`(표시 왕복·자식 예산 초과 거절·위조 표시 버림·거절 뒤 서버 재시뮬).
  golden: matches coop8-HARD-3(`rounds[7]`의 联防부터 ai_1·ai_7이 각 2 LP 덜 잃음 — 끝 팀 LP 86 → 90).

## 荒芜拉普兰德 S2·S3 중에도 본체 평타 (2026-10-23, 버그 제보·관리자 결정 2026-10-23 「공식 클라대로」)

제보: 라플란드 더 데카덴차(荒芜拉普兰德, `chess_char_6_18`)가 S3 终幕·浩劫 동안 일반 공격을 하지 않는다.
- **공식**(EN 클라 캐릭터 프리팹 `char_1038_whitw2`, 공식 클라에서 확인): S3 모드에는 본체 공격 `Modes/S3/Body/Attack`이 따로 있다 — 클립 `Skill_3_Loop`,
  탄 `projectile_chr_whitw2_s3`, `_atkScale` 1.0, `_damageType` 2(법술), `_attackType` 1(일반), 선택기 `_maxNum` 1(자기 사거리), **`_funnelActions` 없음**.
  드론은 따로 있는 일반 능력 `GeneralAbilities/WolvesDispersed`(S3Funnel1–4)다. 기본 모드 `M0FunnelsNormalAttack`·S1/S2 모드 공격은 본체 탄 + `_funnelActions`.
  스킬 문구에도 공격을 멈춘다는 말이 없다.
- **원인**: S3 스펙이 `attack: { noAttack: true }`로 스킬 내내 본체 공격을 껐다(0.1.2 「드론이 전부 나가 있으니 본체 공격 없음」 추론, 0.2.0 item 46에서
  「버그 아님」으로 고정).
- **변경**(`server/sim/content/kits/ops/op-whitw2.js` S3): `attack: { funnelMul: null, hits: 1 }` — S3 동안 본체 1.0배 법술 `isAttack` 한 방만,
  부유 유닛 추가 피해 없음(头狼 3단계의 `hits` +1도 이 공격엔 없음). 사거리·타이밍은 S3 모드 데이터 그대로(`attackAnim.skills[2]` `Skill_3_Loop`, `shot.skills[2]`).
  드론 비행·공격·장판은 그대로. 공격 덮어쓰기라 그 피해는 `isSkill`(S2와 같은 꼴; 이 키트에 `isSkill`을 읽는 곳 없음).
- 테스트 `test/sim/feedback2-whitw2-yu.test.js`(S3 ③: 본체 ATK×1.0 법술 한 방/공격, `funnel` 추가 피해 없음, 缴械면 멈춤; 드론 재등장 검사는 본체를 缴械로 묶음),
  `test/sim/feedback5-cb3-pins.test.js`(item 46: S3 중 공격 ≥ 20, 끝난 뒤 추가 피해 돌아옴), `test/content/kits_t6.test.js`(头狼 3단계 추가 피해는 스킬 밖 공격으로 봄).
  golden: roster-017·019, boss-boss_5-pair·boss_7-pair·hidden-boss_9-pair, solo-HARD-2, coop2-NORMAL-1-coverage-standins·unowned-roster,
  custom-solo-ABYSS-12-battle-boosted(그녀가 S3를 쓰는 판); fx golden 같은 판에 S3 본체 시전 `whitw2_skill_03_start_01`.
- **S2 逐猎狂飙도 같음**(같은 날, 관리자 결정 「공식 클라대로」): 스킬 문구는 부유 유닛만 말하지만(S1 문구도 같고 S1은 이미 본체 + 부유), 클라 S2 모드 공격
  `Modes/S2/Body/M2FunnelRemoteAttack`이 본체 탄 `projectile_chr_whitw2_s2`(`_atkScale` 1.0, 법술, 일반 공격)를 쏘고 그다음 부유 유닛을 푼다. 본체 대상은 자기
  선택기(`_maxNum` 1, `_postFilter` 4 — 기본·S1·S3 공격과 같은 정렬), 부유 유닛은 자기 선택기(`_alwaysUseFunnelSelector` 1, 각 `S2Funnel*/Selector`
  `_postFilter` 14). 본체 탄 프리팹의 타격 설정(타격 1회·추적 대상에 반드시 맞음·명중 `whitw2_hit_01`)은 기본·S1·S3 본체 탄과 같고 꼬리만 다르다.
  **[ASSUMED]** 실제 판 피해 숫자로는 안 봄.
  - 변경: S2 동안 본체 1.0배 법술 `isAttack` 한 방만, 부유 유닛은 따로 — 지금 규칙은 위 「驭械术师 평타」의 荒芜拉普兰德 S1·S2 불릿(2026-12-12에 공격에서 떼어 냄).
  - 테스트 `test/sim/funnel-body.test.js` 「Whitw2 S2」, `test/content/kits_alt_t6.test.js` 「6_18 荒芜拉普兰德 S2」. golden: roster-047(그녀가 S2).

## 「다음 공격」 스킬은 그 휘두름이 끝나면 꺼짐 (2026-10-25, 제보·관리자 결정 2026-10-25 「공식 클라 확인 후 수정」)

제보: 기습(突袭) 맹약의 瑕光(블레미샤인) S1 — SP줄이 스킬이 켜진 것처럼 주황으로 10초쯤 있다가, 공격하지 않아서 점프한다.
- **원인**: 「다음 공격」 스킬(`spec.attack`이 있는 즉발·충전 스킬, `replace` 시전)은 공격 직전에 켜지고(`pending`) 그 공격이 실제로 나가야 꺼졌다.
  휘두르는 도중 대상이 죽거나(아군 막타 — 기습 멤버가 한 적에게 몰리면 흔함) 휘두름이 끊기면 스킬은 켜진 채 다음 공격을 기다렸고, 주위에 적이 없으면
  그대로 남았다(주황 SP줄). 기습의 「스킬 준비됨」 점프는 「스킬이 안 켜짐」을 요구하고, 스킬 시작 점프는 시작할 때 적을 막고 있으면 없으므로, 10초 무공격
  점프(`no_attack_duration`)로만 움직였고 그 시전 몫 충전 1회도 잃었다.
- **공식**(EN 클라 스킬 프리팹·스킬 클래스, 공식 클라에서 확인): 瑕光 S1 `skchr_blemsh_1`은 `ReplacementSkill`(`_cancelIfSearchTargetFailed` 1,
  `_recoverSpIfTargetDead` 1), 그 공격 능력 `_selectTargetTiming` 0·`_interuptIfTargetDead` 0·`_allowNoTarget` 0 — 대상이 죽으면 타격에서 `TARGET_DEAD`로 끝난다(위 「일반 공격 타이밍」; 2026-12-24까지는 「휘두름은 끝까지, 환급 없음」으로 읽었다).
  공격 능력의 종료 콜백(`Character.States.AttackState`)은 **종료 이유와 상관없이**(정상·끊김·대상 사망) `Character.OnAfterAttack` → 스킬
  `NextAttackOrCombatSkill.OnAfterAttack` → `CancelAfterAttack`을 부르고, 끝난 능력이 그 스킬의 능력이면 등록을 지운다(`ReplacementSkill`:
  `Character.UnregisterReplacement`, `NextAtkAdditionSkill`: `Ability.Detach`) — 이유 검사 없음. SP 반환은 `ReplacementSkill.OnCastFinish` 하나:
  `_recoverSpIfTargetDead`이고 종료 이유가 `TARGET_DEAD`이고 아직 타격 전(`CheckAtPreCastPhase`)이며 그 스킬이 지금 등록된 대체일 때 `spCost` SP.
  풀의 `ReplacementSkill` 49개 중 48개가 `_recoverSpIfTargetDead` 1(0은 维娜·维多利亚 S1 `skchr_siege2_1`).
- **변경**(`server/sim/ai.js dropNextAttack`): 「다음 공격」 시전이 실린 휘두름(스킬 프로필로 시작한 휘두름, `replace` 휘두름)이 그 공격 없이 끝나면 —
  끊김(`cutAllySwing`: 기절·빙결·수면·缴械 등), 타격 때 대상이 모두 사라짐, 타격 때 다시 골라 아무도 없음 — 스킬을 끝낸다(`end('cancel')`).
  SP는 능력이 `TARGET_DEAD`로 끝난 경우(뒤의 둘, 타격 전)에 충전 1회 돌려준다(2026-12-24: 대상이 모두 사라진 타격도 `TARGET_DEAD`다 — 그 전에는 환급하지
  않았다. 대상 없음을 허용하는 공격 능력의 헛휘두름과 끊김은 환급 없음) **[ASSUMED: `_recoverSpIfTargetDead`를 데이터로 옮기지 않아 모두 1로 봄 — 이 모드
  자료의 `ReplacementSkill`은 모두 1이고, 시작에 대상을 정하는 그 스킬 능력 27개는 모두 `_allowNoTarget` 0]**. 시전 전에 시작한 일반 휘두름(그 도중 TAKE_DAMAGE 시전)은 그 스킬의 것이
  아니라 시전은 다음 공격을 기다린다(`CancelAfterAttack`의 능력 비교). 위 「즉발 스킬의 시전」의 「휘두름이 끊기면 다음 공격을 기다린다」(2026-10-11 구현 가정)를 고침.
  이제 헛스윙 직후 瑕光은 S1이 꺼지고, 다른 적이 생기면 다음 폴링에 「스킬 준비됨」 점프로 간다.
- 테스트 `test/content/bonds_addon.test.js` 「突袭: 瑕光 S1 cast on an attack whose target dies in the wind-up is spent …」,
  `test/sim/instant-cast.test.js` 「'replace': a swing of the cast cut before its strike (stun) spends it …」.
  golden: 「다음 공격」 스킬이 헛스윙·끊김을 겪는 판 전부 — bonds 7(deputShip-low·kjeragShip-high·maniShip-low·miraShip-high·soloShip-high·steadShip-low·
  yanShip-high), diy-002·005, fields 6(boss_1-solo·boss_2/3/4-pair·hidden-boss_9-pair/solo), matches 11, roster 20.
- **[화면 미확인]** 실제 판·브라우저에서 기습 瑕光의 주황 SP줄이 헛스윙 뒤 바로 돌아오는지.

## 佩佩(전략) 【博学多通】 특별 갱신은 쌓이지 않는다 (2026-10-26, 공식 플레이 제보)

- 문제: 조달 센터를 2·4·6레벨로 올릴 때마다 대기 중인 특별 갱신(特殊刷新)이 하나씩 더해져(`band:pepe:special` += 1, upstream 그대로), 2레벨에서
  받은 것을 아껴 두고 4레벨까지 올리면 사르곤 우선 갱신을 두 번 쓸 수 있었다.
- 규칙: 대기 중인 특별 갱신은 많아야 1회. lvlist 레벨에 오르면 카운터를 1로 둔다(`bands/meta.js up_shop_next_refresh_must_present_bond_char`
  `onLevelUp` → `setCounter`). 수동 갱신 한 번이 그것을 쓰고, 가격은 전과 같이 평소 갱신 값(upstream #200).
- 근거: 공식 플레이 경험 제보(2026-10-26) — 2레벨의 특별 갱신을 아껴 두었다가 4레벨로 올려도 쓸 수 있는 것은 1회. 공식 클라에서 확인: 상점 정보의
  `specialRefresh`는 참/거짓이고, 플레이어 상태의 `speRefresh.cnt`를 어떻게 올리는지는 서버 판정이라 클라만으로는 정해지지 않는다. 테이블
  `aceffect_band_29`(`lvlist` "2,4,6", `cnt`·`price` 0)도 중첩을 적지 않는다. upstream에는 중첩을 다룬 이슈가 없다(#200 #508 #589는 모두 유료 여부).
- 테스트 `test/local-patch.test.js` 「佩佩 博学多通: special refreshes do not stack …」.

## 8인 협동 모드 (관리자 결정 2026-10-16·2026-10-19·2026-11-01, 공식에 없는 기능)

공식 방은 1–4명이고 8인용 데이터는 없다(`act2autochess`에는 난이도별 `bloodPoint*`와 단일·멀티 연합 방어 템플릿뿐). 아래 수치·규칙은 모두
**[ASSUMED]** — 원칙은 「1인당 체감을 4인 협동과 같게」(관리자 결정 2026-10-16).
- **규정**(관리자 요청 2026-11-16): 규정 시즌의 방도 8석을 연다. 수치는 아래와 같은 `eightPlayer`(시즌 설정에 같은 값), 맹약 밴은 그 시즌의 4인 표,
  규정만의 규칙(전투 중 정비 구역·보스전 층수 획득·연합 방어의 남은 재배치 시간 등)은 4인 판과 같이 자리마다 돈다. 실제 매치 경로 규정 8인 한 판:
  `test/eight-player.test.js`.
- **방·매칭** (`server/lobby.js`, `server/matchmaking.js`): 별도 방 크기 — `room.create { mode: 'coop', size: 8 }`, `room.state.size`. 대기실에서 방장이
  `room.setSize { size }`로 4인 ↔ 8인을 바꿀 수 있다(관리자 결정 2026-11-02; 판 시작 전만): 8인으로 바꾸면 AI 좌석은 비우고
  사람은 자리 그대로, 4인으로는 앉은 사람(로컬 디버그의 AI 좌석 포함, 관전석 제외)이 5명 이상이면 거부(`ERR.ROOM_FULL`)하고 4명 이하면 자리 순서대로
  앞 네 자리로 옮긴다. 바꾸면 다른 박사의 준비가 풀린다(난이도·규칙 변경과 같음). 사람만 앉고(AI 좌석
  거부, 넘겨받은 AI 좌석은 버림) 박사 5명 이상이면 시작(`shared/constants.js LARGE_MIN_PLAYERS`, 모자라면 `ERR.SEATS_OPEN`, 코드 방 포함 —
  관리자 결정 2026-11-01; 그 전엔 8자리가 다 차야 시작, 2026-10-19). 재시작 투표·브리핑 「다시 뽑기」로 여는 새 판도 같은 조건 —
  판 중에 나가 5명 아래면 대기실로(관리자 결정 2026-11-02, `ui.md` 「게임 중 재시작 투표」). 예외는 시험용 로컬
  디버그 모드(`SP_DEBUG_PAGE=1`이나 `SP_DEBUG_FUNDS`, `server/local-patch.js largeBots`): 8석 방에도 AI 좌석을 받고 사람·AI 합쳐 5자리 이상이면 시작
  (`room.state.largeBots`, 방 화면의 「添加 AI 队友」). 배포 서버는 둘 다 꺼져 있어 위 규칙 그대로. 8인 전용 대기열(`room.queue { size: 8 }`;
  8석 방의 `room.queueRoom`은 2026-11-20에 없어짐 — 공개방, `ui.md` 「공개방」)은 8명이 모이면 묶이고, 5명 이상 기다릴 때는 **바로 시작 투표**로 먼저 시작할 수 있다(관리자 결정 2026-11-02;
  `server/matchmaking.js` 머리말): 대기자 누구든 제안(`room.queueVote`, 4인 대기열은 `BAD_TARGET`) → 그 대기열의 대기자 전원이 15초 투표
  (`room.matchFound { vote, need, declined, no, by }`, 답은 `room.queueAccept`, 제안자는 찬성으로 셈) → 모두 답하거나 시간이 끝나면 찬성한 사람이 5명 이상이면 그 사람끼리 8석 방에서 시작(그룹 8명과 같은 `launch`), 나머지는 원래 순서로 대기열 앞에 남아 계속 8명을
  기다림(`room.queueState { vote: 'started', started }`). 찬성이 5명 미만이면 모두 남고(`vote: 'failed'`) 그 대기열은 30초 동안 새 제안을 안 받음
  (`ERR.RATE`). 반대·무응답은 대기열에서 빠지지 않고, 투표 중 나가는 사람(취소·방에 앉음·재접속 창 만료)만 빠지며 투표는 그 사람 없이 계속.
  투표 중 새로 들어온 사람은 투표 밖에서 기다림. 화면은 `ui.md` 「8인 협동 모드 화면」. 시작 인원에 맞춘 수치는 아래 「수치」 그대로. 대기열 메시지에 `size: 8`, `lobby.queueCounts`에 `counts8`. 끊긴 사람은 4인처럼 AI 托管 없이
  전투만 서버가 이어 돌림(관리자 확인 2026-10-19, `server/match/match/platform.js onDisconnect`).
- **수치** (`data/config.json eightPlayer` ← `tools/build-data.mjs`, `server/match/gamedata.js` `large`): 상점 풀 솔로 ×4(4인 ×2), 장비 재고 ×2,
  맹약 밴은 4인과 같이 난이도별 표(NORMAL 이상 핵심 3·부가 4, FUNNY 0/1; 풀이 2배라 맹약마다 확률이 같음 — 관리자 결정 2026-10-22, 전엔 핵심 1·부가 2),
  보스 초과 시간 팀 LP 초당 2(4인 1), 숨겨진 핵심 조건 활성 층수 합 > 2400 고정(관리자 결정
  2026-10-19; 처음 안은 생존자 1인당 300), 리더 HP 인원 상한 8, 机变 카드 12장(R11 机密商店은 공식 6칸을 두 번 뽑아
  12장 — 6장이면 7·8번째가 못 고름, 관리자 결정 2026-10-22). 위 값은 8명일 때이고, **시작 인원 n(5–8)에 맞춰 4인 값과 8인 값 사이를
  직선으로** 잡는다(관리자 결정 2026-11-01; `gd.largeAt`, n이 정해지는 곳은 `Match`가 넘기는 좌석 수): 상점 풀 솔로 × n/2(오퍼레이터마다 반올림),
  장비 재고 × n/4(반올림), 숨겨진 핵심 300 × n, 보스 초과 시간 초당 n/4 반올림(5명 1, 6–8명 2), 연합 방어 도우미 n/2 내림(5명 2, 6–7명 3), 机变 카드
  1.5n 반올림(5명 8, 6명 9, 7명 11), 리더 HP 인원 상한 n. 이 값은 판 시작 때 정해져 **중간 탈락·퇴장으로 바뀌지 않는다** — 4인 판의 상점 풀 ×2가
  인원과 상관없이 그대로인 것과 같다(관리자 결정 2026-11-01). 리더 HP는 4인처럼 그 전투 시작 때 산 사람 수를 따른다. 맹약 밴은 인원과 상관없이
  4인 표. 보스 초과 시간의 초당 LP는 8석 판에서 `m.public.overtimeDrain`으로 보내 HUD 경고가 서버와 같은 값을 보인다(그 전엔 8인 판에서도 1로
  보였음). 최종 공세 120초·팀 LP(생존자 합)·턴 시간(전략 50초, 机变 30 + 16초)은
  4인 그대로(관리자 결정 2026-10-16). 근거와 비교표(맹약 밴 시뮬레이션 2000판 포함): 관리자 노트.
- **연합 방어 3–4인** (관리자 결정 2026-10-19 — 10-16의 「도우미 2명 유지」를 바꿈; `server/sim/wideStage.js`, `server/match/unite.js`,
  `server/match/waves.js buildUniteWave`): 도우미 최대 4명(순서 기준은 2명 때와 같음). 1명 = 자기 필드, 2명 = 지금 2인 필드, 3–4명 = **넓은 필드, 도우미
  한 명에 절반 하나**(전장 한 줄 = 9열 절반 둘을 8열 간격으로 이은 것): **3명 = 2인 필드 오른쪽에 1인 맵(절반 하나)을 붙임** — 열 11–18을 8열 오른쪽에
  되풀이해 29열, **4명 = 2인 필드를 가로로 두 벌** — 열 3–18을 16열 오른쪽에 되풀이해 37열(`GEO.WIDE_COLS`). 붙이는 쪽은 적이 들어오는 오른쪽(출구 열 2는
  그대로; 관리자 결정 2026-10-19). 옛 오른쪽 스폰(열 18)이 이음매가 되고, 되풀이하지 않는 왼쪽 열은 한 번, 열 19–20(벽)은 밀린 만큼 오른쪽으로. 장치·맵
  캐릭터는 되풀이한 열마다 둘. 도우미는 오른쪽 절반부터(1번이 적을 가장 먼저 만남) 열 오프셋 16·8·0 / 24·16·8·0 — 빈 절반 없음. 적은 맨 오른쪽(열 26 / 34)
  으로 들어와 붙인 절반의 경로 → 이음매 → 2인 필드의 경로로 같은 출구(`widenRoute`). 제한 시간은 그 라운드 전투 시간 × 절반 수 ÷ 2(경로 길이 비례 —
  3명 ×1.5, 4명 ×2; 관리자 결정 2026-10-19; 걷는 적 28.1초 → 42.1초 / 56.1초). 현상금·沙尘暴·비행 소환 칸의 「반쪽」은 열 오프셋으로 나눈 구간
  (`wideSpan`: 2인 필드의 ≤10 / ≥11과 같은 꼴).
- **보스 피해 알림**(관리자 결정 2026-10-19; `server/match/finalAssault.js bossHitSteps`): 공식 20/50/80%(`comment_boss_hit_1..3`)는 내 피해 ÷
  공유 풀이라 8인은 평균 기여 12.5%로 거의 안 뜸 → 보스 라운드 시작 때 산 사람이 4명을 넘으면 기준 × 4 ÷ 산 사람(8명 10/25/40%, 5명 16/40/64%).
  공식 문구는 숫자가 박혀 있어 그때는 우리 문구 「{이름} 박사님이 리더 적에게 입힌 대미지 N% 초과!」(같은 종류·우선순위 30, 방송 id 없음). 4명
  이하(4인·단독)는 공식 그대로. 확인 `test/match/bosshit-ticker.test.js`(8명 실제 매치 경로: 최종 공세 40%, 히든 코어 각자 10%).
- **방 트래픽**(관리자 요청 2026-10-19): `m.public` 방송은 인원만큼 커지고 인원 모두에게 가서 방 전체로 n². 방송 대부분이 앞 방송의 되풀이였다
  (맹약 줄만 8인 62%) → 판의 첫 방송 다음부터 바뀐 것만: `delta: true`, 바뀐 윗단 칸(`t`·`serverNow`·`players`는 늘)과 없어진 칸 `$rm`, `players[]`
  줄마다 `playerId`·바뀐 칸·`$rm`(`server/match/match/messaging.js _publicDelta`, 브라우저는 `shared/protocol.js mergePublic`으로 가진 것에 합침).
  바뀐 칸은 통째나, 그보다 짧을 때 그 칸만의 delta: 목록(`shared/protocol.js PUBLIC_LIST_KEYS` — 줄의 맹약 `bondId`, `fields`의 `fieldId`, 机变
  카드 `idx`)은 `{ $list }`로 안 바뀐 항목을 키로만, 객체(机变·전략 드래프트)는 `{ $d: 1 }`로 바뀐 칸만 — 맹약 하나가 움직여도 그 사람 맹약 목록이
  통째로, 机变을 고를 때마다 카드 12장이 통째로 가던 몫. 재접속·관전 입장의 한 사람 m.public(그 뒤 첫 방송도)·판의 마지막 방송은 전부. 전원 托管
  NORMAL seed 3 한 판: 8인 방송 1805 → 185 KB(10%, 방 전체 약 14.1 → 1.4 MB; 맹약 151 → 74 KB, 机变 131 → 16 KB), 4인 739 → 92 KB(12%).
  확인 `test/match/public-delta.test.js`(합친 방송 = 전체 view, 첫·마지막 방송 전부, 재접속 뒤 첫 방송 전부, 맹약 `$list`·机变 `$d`).
- **시뮬 격자**: 전투 격자 폭(`server/sim/constants.js COLS`)을 37로 넓힘 — 다른 필드는 그 안의 21열만 씀. 좌우 반전(최종 공세 오른쪽)은 전장 폭
  `STAGE_COLS`(21)로(`battle/players.js`, `content/tokens.js`, `match/finalAssault.js`, `match/board.js`). 넓힌 뒤 골든 161개 그대로, 실행 시간 같음.
- **규칙 모드**: 4인·8인 모두 클래식·캐주얼·커스텀을 고름(방 크기와 규칙은 따로; 공개 매칭은 클래식·캐주얼만, 크기별 대기열). 8석 방의 커스텀 설정 창·요약의
  「공식값」(맹약 밴)은 8인 값과 비교(`shared/ruleset.js officialBans`; 2026-10-22부터 4인과 같은 표), 8석 방에는 「AI 队友最后选择」를 안 보임(AI 좌석 없음; 관리자 결정 2026-10-19).
  8석 방에서도 커스텀을 막지 않고, 커스텀이 정한 값이 8인 수치 대신 쓰인다(맹약 밴 수 `gd.bans`; 상점 풀 %는 8인 수량에 곱함 — `ui.md` 「상점 풀」;
  관리자 결정 2026-10-20).
- **화면**: 29·37열 필드 그리기(넓힌 무대 기록 `shared/wideField.js`, 공식 3D 씬 사본, 카메라, ‹ › H0–H3)는 `render.md` 「8인 넓은 연합 방어 필드
  그리기」(화면 확인은 그쪽), 로비·방·본판 화면은 `ui.md` 「8인 협동 모드 화면」. 열 함수(`wideCols`·`widenRow`…)는 `shared/wideField.js`에 있고
  `server/sim/wideStage.js`가 다시 내보냄.
- 테스트 `test/queue-vote.test.js`(바로 시작 투표: 4인·5명 미만 거부, 6명 중 5명 찬성 시작·1명 남음, 실패·재제안 막힘, 무응답은 시간 끝에 찬성자끼리,
  투표 중 취소, 방 항목은 방 사람 모두 찬성일 때만), `test/eight-player.test.js`(수치, 5–7명의 직선 배율, 8석 방 5명 시작·대기열, 실제 매치 경로 5석 판(R3에 한 명 퇴장해도 수치 그대로), 실제 매치 경로 8인 한 판, 넓은 필드의 열·장치·경로, 걷는 적이 네 절반을 지나 2배 시간, 3–4명일 때만
  넓은 필드·시간 ×1.5 / ×2·오프셋, 8석 방의 공식 밴 기준·AI 옵션 숨김). golden: matches `coop8-HARD-3`, fields `unite-4-wide`·`unite-3-wide` 추가(다른
  시나리오는 그대로).

## upstream 0.3.2–0.3.4 대조 이식 — 적·보스 (2026-10-29)

같은 대조(위 「피해 계산」 절)에서 받은 적·보스 수정 5건(관리자 결정 2026-10-29, 묶음 B). 모두 손 이식이고, 5건 모두 우리 엔진에서 먼저 재현했다(새 시험이 수정 전 코드에서
실패). 시험은 모두 `test/content/enemies_bosses.test.js` 끝의 「upstream 0.3.2–0.3.4 comparison, enemies and leaders」.

### 자기 공격 루프 보스의 스킬도 공격 차례를 쓴다 (upstream `29dec9ba`, `b0faa58b` 일부, upstream #797)

- 규칙: 「적 스킬 = 일반 공격 차례」를 엔진 일반 공격이 아닌 자기 공격 루프로 공격하는 키트에도 건다. 가상적: 관·현(보스)의 전장 전체 공격(`bosses.js pipeCore`)과 '사미의 의지'(보스)의
  [고드름](`kitDeer`)은 공격 차례가 오면 먼저 `enemySkillSlot` 훅을 내고(`ownAttackTurn`), 엔진과 같은 `content/enemies.js onSkillSlot`이 준비된 표 스킬([열관의 연주]·[단현의 연주],
  [자연의 요동]·Doom)을 골라 그 공격 **대신** 시전한다. 다음 공격은 `atkCd` 뒤, 시전 클립(`data/enemies.json` `skillCast`)이 끝난 뒤. 이 키트는 `ab.ownAttack`을 켜서 스킬이
  제 쿨로 쏘지 않게 한다(`slotSkill`). 알리스테어, 제국의 여광(보스)의 [왕권 호령](`equip`·50 % 이하 `equipA`, 쿨 0)은 SP가 차면 바로 쏘지 않고 엔진 공격 차례를 기다려 공격 대신
  시전하고, 시전할 때 SP가 0으로 돌아간다. 전에는 넷 다 스킬이 공격과 따로(즉시) 나갔다.
- 근거: 공식 클라 `Enemy.AttackWrapper.SearchTarget`이 일반 공격 준비 때 SP 포함 `EnemySkill.CheckAvailable`을 통과한 스킬을 일반 공격 대신 시전(위 「적 스킬 = 일반 공격
  차례」, 공식 클라에서 확인). 네 스킬 모두 프리팹 가족 3(ATTACK·COMBAT). upstream의 `ATTACK_SKILL_CLIP` 상수는 받지 않았다 — 우리는 시전 길이를 이미 `skillCast` 데이터에서 읽는다.
- 그대로 둔 것: [자연의 요동]은 클립이 없어 시전 길이 0(`skillCast.lasso`에 `dur` 없음). 즈자이(적)의 대상 조건(upstream `b0faa58b` `leaders.js`)은 그때 받지 않았고, 2026-12-25 공식 클라에서 확인해 넣었다(「적 스킬 = 일반 공격 차례」 '즈자이'의 방벽).
- 테스트: 「假想敌：管: 【裂管之奏】 takes the turn…」, 「“萨米的意志”: 自然涌动 takes the turn…」, 「阿利斯泰尔: 王权号令 with full SP waits…」(공격 차례 사이가 공격 간격보다
  짧지 않음), 옛 시험은 「준비 뒤 다음 공격 차례」로 고침(관 [열관의 연주], '사미의 의지' [자연의 요동]·Doom; `test/local-patch-hud.test.js`의 관 SP 시험은 50초 전
  시전 없음만 봄).

### 퀸투스의 [생식 단절]은 소대 동작이 다 쓰이면 준비되지 않는다 (upstream `7c5bb9d2` 일부)

- 규칙: 살비엔토 주교 퀸투스(보스)의 [생식 단절](`SummonTentac`·`G1`·`G2`)은 레벨 분기 `dslily_dstnta`(공식 템플릿 7단계, 세 형태가 함께 씀)를 다 쓴 뒤에는 `cond`가 거짓이라
  공격 차례를 차지하지 않는다(`bosses.js kitQuintus`). 전에는 다 쓴 뒤에도 빈 시전이 공격 차례를 먹었다. 분기가 없는 템플릿(시험·도구)은 제한 없음.
- 근거: PRTS 퀸투스 「아직 실행하지 않은 소대 동작 명령이 있을 때만 발동」(「仅仍有未执行的小队动作指令时可触发」). 공식 `EnemySkill.isSkillActivatable` 재정의는 보지 않았다(선택 확인, 안 함).
- 테스트 「盐风主教昆图斯 【断裂生殖】: once the branch dslily_dstnta is spent…」.

### '총을 부수는 리드' 법술 쪽은 치료·원소 손상도 가상적: 총에게 넘긴다 (upstream `febeeae5` 일부)

- 규칙: '총을 부수는 리드'(적) 법술 방어 `enemy_9018_actrpa`의 [맹신의 서약] 전달은 받은 피해에 더해 받은 치료(자연 회복 제외, 최대 HP로 깎기 **전** 값)와 원소 손상(게이지)도
  같은 양을 가상적: 총의 무출처 HP 손실로 넘긴다(`bosses.js kitSpring` `pass`; `content/enemies.js`의 새 키트 훅 `healed`·`gauge`). 원소·횟수 방어 `9019`·`9020`은 받은
  피해만 — 그대로.
- 근거: 공식 `actrpa_passive`는 조정값이 적용될 때(ON_APPLIED_MODIFIER) 그 값을 블랙보드에 적어 넘기고, `actrpb_passive`·`actrpc_passive`는 피해를 받을 때(ON_TAKE_DAMAGE)다.
  PRTS 「조정값은 피해·치료·원소 손상을 포함」.
- 반격 (2026-10-29 후속): 법술 방어의 반격 물리 피해는 회피·막힘이 될 수 있고, 반격이 들어가지 않으면(회피·막힘·전부 흡수) 침식도 없다(`bosses.js kitSpring`,
  `hurt`의 결과 > 0). 근거: 공식 `actrpa_t_1`은 반격을 한 동작 목록(물리 피해 → 이펙트 → 소리 → 침식)으로 돌리고, 피해 노드는 `_ignoreMissFlag`·
  `_ignoreCancelReasonMask` NONE이다. 노드는 앞 노드가 성공했을 때만 돌고(기본 실행 조건 PREVIOUS_SUCCEED), 피해 노드는 조정값이 취소되면 실패한다(공식 클라에서 확인).
  upstream의 「반격이 성공했을 때만」과 같은 결론이다. 테스트 「“碎铳之簧” 法术护盾 (9018): the counter can be dodged…」. golden 이동 없음.
- 반격의 출처 (2026-11-06): 물리 피해는 무출처, 침식은 출처가 있다. 공식 `actrpa_t_1`의 피해 노드는 `AdvancedApplyDamage` `_noSource` 참·`_attackType` ADDITION이고, 침식 노드는 `ApplyElementDamage` `_noSource` 거짓이다(공식 클라에서 확인). 그래서 공격자를 보는 훅과 '총을 부수는 리드'의 피해 증가는 물리 반격에 닿지 않고, 전과 처치 기록은 그대로 리드에게 간다(`bosses.js kitSpring`, `hurt`의 `sourceless`). 테스트 「“碎铳之簧” 法术护盾 (9018): the counter's physical hit is 无来源…」.
- 테스트 「“碎铳之簧” 法术护盾 (9018) passes every adjustment to 铳…」.

### 블러드 앰버는 1초마다 최대 HP 10 %를 잃는다 (upstream `5f3a7492`, upstream #720)

- 규칙: 살카즈 본가드 고문관(적)이 남기는 블러드 앰버(`enemy_1367_dseed`)는 1초마다 최대 HP × `Passive.hp_ratio`(0.1)를 무출처 손실로 잃어 10초 안에 사라진다
  (`enemies/special.js`). 처치가 아니라 처치 수·보상 없음, 총수에 안 셈, 제자리·무공격은 그대로. 전에는 피의 부름 제단이 없는 이 모드에서 끝까지 남았다(`STATS_ONLY`에서 뺌).
- 근거: 적 표 `enemy_1367_dseed` 재능 `Passive` `hp_ratio` 0.1(제단이 없을 때의 생명 손실), upstream #720.
- 테스트 「血珀: loses 10 % of its max HP every second…」, 고문관 시험은 5초 뒤 제자리만 봄.

### 불안해하는 디자이너·동글이의 정면은 격자 열로 가린다

- 규칙: `archetypes.js frontGuard`(불안해하는 디자이너 `enemy_10097_crshd`, 동글이 `enemy_2085_skzjxd`·`_2`)는 공격자 칸의 열과 적이 선 칸의 열을 비교한다. 같은 열이면 정면이
  아니어서 감쇠 없음. 전에는 연속 x로 봐서 같은 칸 안의 오프셋도 앞뒤가 갈렸다. 방향 규칙은 디자이너는 이동으로만, 동글이는 아래 「동글이의 두 모드」.
- 근거: 공식 템플릿 `enemy_crshd_t[shield]`·`skzjxd_t[shield]` ON_TAKE_DAMAGE `CheckIfSourceGridPosFaceTargetGridPos` — `_faceType` FRONT, `_targetColOffset` 0,
  `_faceIfSameCol` NONE(둘 다 같음). upstream 대조 중 우리 쪽에서 찾은 차이(관리자 결정 2026-10-29).
- 알리스테어의 조끼 방향 감쇠(`kitLion hitIn`, 템플릿 `enemy_vtlionk_shld`도 같은 노드)도 2026-11-03부터 같은 열 비교 — 「阿利斯泰尔 防护背心 방향」 절.
- 테스트 「心虚设计师: front by grid column…」.

### 동글이의 두 모드: 오퍼레이터가 많은 쪽을 보고 뒤로 걷는다 (2026-12-10, 공식 클라에서 확인)

- 규칙(`leaders.js kitYuanzai`, 동글이 `enemy_2085_skzjxd`·`_2`): 걷기가 얼굴을 돌리지 않는다. 등장 때는 제 길 쪽(왼쪽이 아니면 오른쪽)을 보고, 지금 모드가 붙은 때부터 0.3초마다
  ① 얼굴이 마지막 걸음의 반대면 `Shield` → `Shield_Back`, 같으면 `Shield_Back` → `Shield`(거의 세로 걸음 — 위아래 성분 0.992 초과 — 이면 안 바꿈). 바꾸면 그 번은 끝이고
  시계가 새로 돈다. ② 안 바꿨으면 배치된 오퍼레이터가 많은 쪽을 본다: 칸의 열로 세고(제 열은 어느 쪽도 아님), 위장·선택 불가도 세고, 소환물은 안 세고, 같으면 그대로. 기절·빙결·수면·부양·속박 중에는
  안 돈다(`Entity.FaceTo`).
  그래서 얼굴이 먼저 돌고 0.3초 뒤 모드가 따라온다. 정면 피해 감소는 두 모드에 다 있고 이 얼굴을 쓴다.
- `Shield_Back`에 있는 동안 `ShowTrigger.interval`(30초)마다 `Show`를 시전한다: `Special` 3.833초 동안 서 있고 효과는 없다. 모드가 바뀌면 시계가 처음부터이고, 하던 시전은
  상태 기계가 다시 시작하며 끊긴다. 때가 됐을 때 기절·빙결·수면·부양이면 그 번은 건너뛴다(전장 밖이면 아래). 떨림(마비)과 실각은 풀고 시전한다.
- 밀치면 민 쪽을 본다(`Enemy.KnockBack`) — 다음 ②까지. 시뮬 `unit.faceLr`(±1)가 얼굴이고, 화면은 UnitInfo `faceLr`와 이벤트 `['face', id, ±1]`로 받는다(`units.js ownFace`: 걸음·
  이동이 좌우를 안 돌림). 형태 `Shield_Back`: 걷기 클립 `Move_2`, 이펙트 `enemy_skzjxd_buff_01`(`FORMS`·`FORM_MODES`).
- 근거: 프리팹 `enemy_2085_skzjxd`의 두 `UnitMode`(훅 `Move` → `Move_2`, `triggerInterval` 0.3), 버프 템플릿 `skzjxd_a[face_listener]`·`[back_listener]`·`[direction_listener]`·
  `skzjxd_t[show_trigger]`, `Nodes.CheckEnemyFaceAndMoveDir`·`FaceToLOrRViaMoreTargets`·`TriggerEnemySkill`, `Unit.SwitchMode`, `Enemy.States.AttackState.OnExit`·`StunState.CheckSwitchOut`,
  `Enemy._MoveByCursor`(`m_lastMoveDirVec`). PRTS 동글이 재능의 「倒走」·「炫耀」(연출뿐).
- 이전: 매 틱 연속 x로 방향만 재고 모드·시전이 없었으며 화면은 걷는 쪽을 봤다.
- 전장 밖에서 때가 된 `Show`(2026-12-10, 공식 클라에서 확인): 동글이는 다인 보스전의 포털 경로(DISAPPEAR → WAIT 3초 → APPEAR)를 걸을 수 있다 — '덕로드' 전략(`band_ducklord`)의 교체와 '동글이 - 수배'(`enemyeffect_8`).
  그때 `Show`는 사라진 자리(입구)에 몸을 다시 그리고 시전한다(`DisappearState.OnExit` → `_DoAppear`). 그래도 `isDisappeared`는 켜진 채라 선택·피해·저지를 안 받고, 경로의 기다림은 그대로 흘러
  APPEAR가 시전 도중에 몸을 출구로 옮긴다(다시 나타나는 연출 없음, 시전은 안 끊김). 시전이 먼저 끝나도 다시 사라지지 않는다(`AttackState` → `MoveState`, 사라짐은 DISAPPEAR 체크포인트가 시작할 때만).
  모드 전환의 상태 기계 재시작은 사라진 상태를 다시 시작할 뿐이라 안 보인다. 시뮬 `battle/spawns.js _showHidden`(`unit.shown`, `hidden`은 그대로; 스냅숏은 `offField`만 뺌).
- 전장에 돌아올 때(APPEAR) 얼굴을 남은 길 쪽으로 돌린다(`Enemy.OnDisappearChanged`, 강제; 거의 세로면 다음 꺾임 — `ai.js routeSide`).
- 테스트 「圆仔: its two modes…」·「圆仔: a Show due while it is off the field…」(`enemies_bosses.test.js`), 「圆仔: the view faces the side the sim names…」(`test/render/enemy-mode-forms.test.js`).


## upstream 0.3.2–0.3.4 대조 이식 — 엑시아 더 뉴 커버넌트의 「화력 무전」 (2026-10-29)

같은 대조(위 「피해 계산」 절)에서 받은 오퍼레이터 재능 수정(관리자 결정 2026-10-29, 묶음 C). upstream `706a35a0`·`6898da6e`·`d962a1de`(그 커밋의 「화력 무전」 부분)를
손 이식했다. 우리 엔진에서 먼저 재현했다(반경·사거리 시험 둘이 수정 전 코드에서 실패). 같은 키트의 S3 투하 좌표 포격 반경은 아래 「S3 투하 좌표 포격 반경 1.8」.

### S3 투하 좌표 포격 반경 1.8 (2026-10-29)

- 규칙: 엑시아 더 뉴 커버넌트 S3 「사명 완수!」(`skchr_angel2_3`) 시작의 투하 좌표 포격은 좌표 칸 중심 반경 **1.8** 안의 적을 모두 한 번 맞힌다(`AIRSTRIKE_RADIUS`).
  전에는 반경 1이었다(표에 값이 없어 둔 추정).
- 근거: 그녀의 S3 모드 공격 능력 `S3FireToToken`(공격 배율 `cannon_atk_scale`, 물리)이 투사체 `projectile_chr_angel2_s3_start`를 쏘고, 그 투사체 루트의
  `CircleCollider2D` 반경이 1.8, 맞히는 수 `_hitNumType` INFINITY, 멈출 때만 판정(`_onlyCheckHitWhenStop`), 위장 무시(공식 클라에서 확인, 2026-10-29). 판정 기준점은
  지금 구현(적 중심)을 그대로 둠.
- 테스트 `test/content/kits_alt_t6.test.js` 「新约能天使 S3: the 投递坐标 bombardment hits every enemy within 1.8」. golden: roster-047.

### 「화력 무전」 폭격은 한 번 소모에 한 라운드, 소모자의 자기 범위에서 대상 하나 (upstream `706a35a0`, `6898da6e`, `d962a1de`)

- 규칙: 엑시아 더 뉴 커버넌트(오퍼레이터, `char_1041_angel2`)의 재능 「화력 무전」(`kits/ops/op-angel2.js`). 아군이 탄약을 쓸 때마다(`ammoUsed`) 회복과 확률 판정을
  한 발씩 하고, **같은 틱에 한 소모자가 쓴 탄약은 한 라운드**다. 라운드의 대상은 처음 성공할 때 한 번만, 그녀의 기본 색적(`sortEnemyTargets`를 그녀 기준으로)으로
  소모자의 **지금 공격 범위의 격자** 안의 적 중에서 고른다: 소모자 자신의 격자(`u.rangeGrid`; 모듈이나 키트가 격자 자체를 바꾼 것(`tier4 applyModuleRange`)도 포함),
  소모자가 자기 범위를 가진 스킬을 켜고 있으면 그 스킬의 격자(`targeting.rangeGrid`; 대상만 고르는 `showOwnRange` 스킬은 제외). 사거리 증감은 0 — 일시 증감도,
  모듈의 영구 「공격 거리 +N」(`s.baseRangeExtend`)도 넣지 않는다. 성공마다 폭격이 하나씩 늘고, 폭격은 0.1초 간격으로 **나가** 쏜 순간 대상이 선 자리에 고정되고
  (대상을 따라가지 않음), 그 자리에서 **0.3초 뒤** 반경 1.3(중점 판정)으로 터진다. 이미 쏜 폭격은 대상이나 그녀가 그 사이 죽어도 터지고, 대상이 죽은 뒤에는 그
  라운드의 남은 폭격이 나가지 않는다. 그녀가 라운드 도중 쓰러지면 그 뒤 차례의 폭격도 나가지 않는다(공식 클라에서 확인 2026-11-12: 폭격 차례마다 `AbilityStandard.OnSpellStart`가
  주인이 살아 있지 않으면 시전을 끝내고(`TalentBomb`에 `_ignoreIfOwnerDead` 없음), 쓰러짐(`Entity.OnFinish` → `ClearAbilities`)이 `TalentBomb`을 떼며 시전 코루틴을 멈춘다 —
  `_interruptAbilityOnDetach` 1·`Ability.CleanupForNextCast`). 피해는 라운드를 만들 때의 공격력으로 정한다.
  전에는 성공마다 소모자의 정렬로 소모자의 현재 범위(사거리 증감 포함)에서 대상을 다시 골랐고, 반경 1로 한꺼번에, 즉시 떨어졌다.
- 근거: PRTS 엑시아 더 뉴 커버넌트 재능 비고(2026-10-29 원문 확인, upstream 인용과 같음) — 「每轮轰炸仅选取一次目标，每次成功的概率判定都会增加一次本轮的轰炸」,
  「轰炸半径1.3，单轮多次轰炸之间间隔0.1s，造成预计算的物理普通伤害」, 「借用消耗者的攻击范围…始终使用默认索敌逻辑；这一行为不受对方的攻击距离增减」(예: 공격 범위 +1 스킬을 켠
  소모자가 원래 범위 밖의 적을 쏘면 폭격이 없음), 「附着型弹道」.
- 근거(공식 클라에서 확인, 2026-10-29, 관리자 결정 2026-10-29로 대조): 소모자에게 붙는 `angel2_t_1[target]`이 성공 수만큼 `times`를 세고 `CreateBuffInRange`
  (`_useAttackRange`·`_useTargetRangeInsteadOfSource`)로 소모자의 지금 공격 능력(`Unit.attack`)의 `rangeId` 상자 안 적에 표식 `angel2_t_1[target][mark]`을 단다 — 상자는
  `rangeId` 그대로라 공격 범위 연장 속성(모듈 「공격 거리 +1」은 `ability_range_forward_extend`, 예: 산크타 믹사파라토 SPT-Y)이 들어가지 않는다. 이어 그녀의 공통 능력
  `TalentBomb`(`MultiRangedAttack`, `_additionalTimes`·`_triggerDelta` 0.1, 선택자 = 표식 가진 적 1)을 그 선택자로 고른 적에게 시전하고, 시전 시작 때 `angel2_t_2[cleaner]`가
  모든 적의 표식을 지운다 — 다음 폭격은 처음 대상만 다시 넣고(`_alwaysIncludeTarget`), 그 대상이 없으면 나가지 않는다. 투사체 `projectile_chr_angel2_t1`: `AttachToTarget`
  (`_followTarget`·`_keepUpdate` 0, 생성 때 대상 자리에 한 번 놓음, `_stopIfTargetDead` 0), 수명 0.3초, 멈출 때만 명중(`_onlyCheckHitWhenStop`), 명중 범위 `CircleCollider2D`
  반경 1.3 — 투사체는 수명이 끝나면 멈추고, 멈출 때 그 원 안의 적을 친다(출처가 죽어도 멈추지 않는 설정). 스킬 범위: 클라는 지금 모드의 공격 능력 범위를 쓰고, 모드의
  범위는 그 모드가 스킬의 모드면 스킬 표 `rangeId`다(`UnitMode`가 `Character.GetModeRangeId`로 받아 공격 능력에 넣음) — 산크타 믹사파라토 S3 「은퇴 전 포교」 3-13,
  블레이즈 디 이그나이팅 스파크 S3 「만악의 소각장」 4-11. 정렬: 선택자 정렬은 `HATRED_DES`(각 적의 자기 `hatred`만, 정렬하는 쪽 위치는 안 씀)라 그녀 기준 기본 색적과 같다.
  다음 폭격에 대상을 다시 넣는 조건은 대상이 살아 있음(`Entity.alive`).
- **[추정·엔진: 그녀가 라운드 도중 죽으면 우리는 남은 폭격을 내지 않는다 — 클라는 폭격을 만든 뒤 주인이 죽었으면 시전을 끝내므로(`CheckFinished`) 죽은 뒤 첫 차례가 다시
  돈다면 한 발이 더 나간다. 그 차례가 도는지는 확인하지 않았다]**. 라운드 피해를 만들 때 정하는 것은 PRTS 비고가 근거다(공식 클라에서는 확인하지 않았다).
- 비고의 시야 가림(폭격이 시야를 막는 장치 너머의 적을 못 침)은 우리 엔진에 시야 가림이 없어 만들지 않았다. 버프 표의 `angel2_t_1[target][dmg]`(반경 0.9 피해)는
  `TalentBomb`이 쓰지 않는다.
- 이펙트 인자는 우리 것 그대로(`tgt` = 대상, render가 그 적에 `angel2_buff_01_trail_01`을 띄움 — 공식 `_hitEffects`처럼 터질 때), 반경만 1.3.
- 테스트 `test/content/kits_t6.test.js` 「新约能天使 火力电台」 다섯(라운드·간격·0.3초·반경·고정 피해, 영구 사거리 연장 제외, 모듈 격자 포함, 쏜 자리 고정·대상 죽으면 남은 폭격 없음,
  스킬 범위). 공식 클라 대조로 바뀐 세 가지(0.3초, 남은 폭격 없음, 스킬 범위)는 수정 전 코드에서 시험이 실패했다.


## upstream 0.3.2–0.3.4 대조 이식 — 매치 규칙 (2026-10-29)

같은 대조(위 「피해 계산」 절)에서 받은 매치 규칙 둘(관리자 결정 2026-10-29, 묶음 E). upstream `3eed0147`·`76e3813e`·`ebe339f0`·`d962a1de`(그 커밋의 특질 부분),
`2165fc0f` 일부를 손 이식했다. 둘 다 우리 엔진에서 먼저 재현했다(새 시험이 수정 전 서버 코드에서 실패).

### 「휴식 기간 진입 시」 효과는 결정 단계 뒤, 휴식 기간이 열릴 때 (upstream `3eed0147`·`76e3813e`·`ebe339f0`·`d962a1de` 일부, upstream #851)

- 규칙: 전략의 「휴식 기간 진입 시」 지급과 오퍼레이터 특질의 「휴식 기간 진입 시」(`SERVER_PREP_START`)를 라운드 시작(`onRoundStart`)이 아니라 휴식 기간이 열릴 때
  (`onPrepStart`, `match/prep.js enterPrep`)에 준다. 결정(机变) 단계가 있는 라운드에서는 그 단계가 끝난 뒤다. 옮긴 것: 리(전략, `band_lmlee`)의 R3 오퍼레이터,
  `preparation_start_*` 키 전부(저스틴·제시카·퀸투스·뮤엘시스 등의 정해진 라운드 지급, 도베르만(전략)의 교편), 마츠키리(전략)의 짝수 라운드 상점 오퍼레이터,
  나란투야(전략)의 짝수 라운드 장비 고르기, 특질은 `effectsMeta.js GARRISON_HOOK`. 같은 디스패치 안의 순서(전역 → 전략 → 맹약 → 특질)는 그대로.
  그대로 둔 것: 자금 지급·상점 갱신(라운드 시작, 결정 단계 앞), 「라운드 시작 시」 효과(위(전략)·스즈란(전략)), 해럴드(전략)의 오퍼레이터, 「휴식 기간 종료 시」.
  결정 단계가 없는 라운드는 지급 시점이 사실상 같다. 봇도 결정 단계에서 아직 받지 않은 오퍼레이터를 셈하지 않는다.
- 근거: 공식 클라의 게임 상태 순서 — 机变(`SP_PREPARE`) 다음 휴정기(`PREPARE`), 「휴식 기간 진입 시」는 휴정기로 들어갈 때(공식 클라에서 확인). upstream #851 제보(공식에서
  리 전략의 오퍼레이터를 결정 뒤에 받음). 자금은 결정 화면 뒤에 이미 보인다(공식 스크린샷, `docs/research/01-core-rules.md` §4.1).
- **[추정·서버: 지급은 서버 일이라 자금 → 결정 → 효과의 정확한 순서는 클라에서 안 보인다]**. 키 단위로 옮겨서 뮤엘시스(전략)의 「제1라운드 시작 시」와 시점을 적지 않은
  문구(도베르만 「2라운드마다」)도 휴식 기간에 받는다 — 같은 추정.
- 테스트 `test/match/prep-start-grants.test.js`(동맹 R3: 결정 중엔 없고 휴식 기간에 받음, 단독 R3, 특질, 봇의 결정 선택이 지급보다 먼저). 직접 `onRoundStart`를 부르던
  시험들은 `onPrepStart`로 고침. golden: matches만 이동(아래).

### 덕로드(전략) 교체 수는 라운드마다 한 번, 모두 같다 — 종류는 플레이어마다 하나 (upstream `2165fc0f` 일부, upstream #839)

- 규칙: `bands/meta.js duckGlobal`. 교체 수(0–2)는 라운드마다 한 번 굴려 덕로드 효과를 받는 모든 플레이어가 같다 — 매치 시드와 라운드로 만든 따로 흐름
  (`ctx.sharedRng('duck:<라운드>')`, 다른 흐름을 쓰지 않아 미리보기·봇 리허설도 같은 수). 종류(덕로드·고프닉·눈물 흘리는 사내·동글이)는 플레이어마다 하나를 굴려
  그 플레이어의 교체가 모두 그 종류다. 어느 적을 바꾸는지(시간 구간 `minweight`–`maxweight`, 지상, 리더·부품·현상금 제외), 연합 방어 제외, 짝 보스 필드의 반쪽 규칙은
  그대로 플레이어마다 고른다. 후보가 수보다 적은 플레이어는 그만큼 덜 바꾼다. 전에는 수·종류 모두 플레이어마다, 교체 한 마리마다 따로 굴렸다.
- 근거: 효과 키 `round_start_all_player_change_enemy_2`(min 0·max 2, `all_player`), PRTS 비고 「每回合将有0~2名敌人被替换为上述敌人之一」, upstream #839 제보자의 공식 영상 판독
  세 건(네 명 모두 같은 수·종류는 제각각, 연합 방어에 같은 종류 여섯 = 팀원 셋이 각 둘). upstream은 종류와 바꿀 적까지 모두 같게 했는데 영상과 달라 수만 받았다.
- **아래 길만** (2026-11-07, upstream `ded5f264` 일부, 관리자 결정 2026-11-07 「받음」): 후보는 경로가 아래 관문에서 시작하는 적뿐이다(`shared/constants.js gateOf` — 일반 필드는
  (9,10)에서 시작하는 길, (12,10)은 위 길; 보스·숨은 필드는 그 필드의 행). 경로를 모르면 전처럼 모든 길. 근거는 제보자의 공식 영상 세 건 판독(「总在下路」)과 upstream의 판단이고,
  공식 화면을 여기서 직접 본 것은 아니다. upstream의 「바꿀 적까지 모두 같게」는 받지 않는다(위).
- 테스트 `test/sim/feedback5-cb4-pins.test.js` 「item 35」(네 명이 같은 수, 플레이어 안에서는 한 종류, 플레이어끼리는 종류가 다른 라운드가 있음). 같은 라운드를 되풀이해
  0·1·2를 보던 시험(`bands.test.js`, `feedback1-ducklord.test.js`, `bot.test.js` 리허설)은 매치 시드를 바꿔 가며 본다.

## upstream 0.3.4 개발분 대조 이식 — 전투 (2026-11-07)

upstream 개발 브랜치(0.3.4 개발분)의 버그 수정 중 판정에서 받은 전투 수정. 모두 손 이식이고(패치가 안 붙거나 공식 클라와 달라), 새 시험이 수정 전 코드에서 실패하는 것을 확인했다. 뒤의 셋(묶음 C)은 upstream의 근거가 제보·추정이라 공식 클라를 먼저 읽고 넣었다.

### 【이동】은 원소 게이지와 폭발 잠금을 비운다 (upstream `7da8ff20`, upstream #903)

- 규칙: `Battle.moveRedeploy`(【이동】)가 배치처럼 원소 게이지 모두(灼燃·神经·凋亡·侵蚀, 적이면 狂躁도)를 0으로 하고, 원소 폭발 뒤 잠금 버프(`burstLock`)를 지운다. 2026-11-26부터는 잠금만이 아니라 옛 캐릭터의 버프가 모두 끝난다(위 「【移动】과 전역 버프」).
  울피아누스 S3의 이동과 【반환】, 켈시 에스페란타·안젤리나 더 멜로우 위시·벨로네·Mon3tr·첸 더 던스트릭, 「从不混淆的方向」 대체 복귀 등 【이동】을 쓰는 곳 모두. 전에는 일반 배치(`battle/deploy.js`)만 비웠다.
- 근거: PRTS 술어 「移动」 「本质上为一次特殊的撤退-再部署行为」, 공식 클라에서 【이동】은 퇴장 사유 `MOVE_LIKE_RESPAWN_SELF` 뒤 다시 태어나는 것(위 「누가 막나」의 새 유닛, `fx.md` 「모듈 장비 배치 이펙트」).
  upstream의 凋敝(`necrosis`)는 우리에 없어 뺐다. 다른 버프를 남기던 옛 관리자 편차(docs/history/0.1.2.md §22.3)는 관리자 결정 2026-11-25로 걷었다(위 「【移动】과 전역 버프」).
- 테스트 `test/sim/feedback3-ulpia-move.test.js` 「the 【移动】 and the 【返回】 empty his element gauges…」.

### 울피아누스 S3의 【이동】은 반드시 일어난다 — 제자리 【이동】 (upstream `fbc83fd7`, upstream #903)

- 규칙: 닻이 자기 칸에 떨어지거나(저지 중), 떨어진 칸과 그 **한 칸 앞(그에게 가까운 쪽)**이 모두 배치할 수 없으면, 닻이 멈출 때(아래 이동 때) **제자리 【이동】**을 한다: 그 칸에 다시 배치(게이지 비움, 배치 효과 다시,
  막던 적을 놓았다가 다시 막음), 클립 `Skill_3_ReStart_B`(`deploy` 이벤트의 `here`), 표식 「从不混淆的方向」 없음(`op-ulpia.js move`). 스킬이 끝나면
  **【반환】도 제자리에서** 한다(SP 비움, 배치 효과 다시, 클립 `back`). 전에는 둘 다 아무것도 안 했고, 자기 칸일 때만 닻을 던질 때 화면 클립을 다시 틀었다(`redeploy` fx — 뷰의 그 길은 지움).
  2026-11-17까지는 두 번째 칸을 떨어진 칸의 **한 칸 너머**로 봤고, 제자리 【이동】 뒤에는 【반환】이 없었다.
- 근거: PRTS 울피아누스 S3 비고 ③ 「船锚落点可部署地块>船锚落点后一格处可部署地块>自身所在地块」, 「该判断最终仍可选择自身所在地块…该【移动】也将必定执行」, 「若目标地块不为当前地块，
  会在原地部署一个从不混淆的方向，作为【返回】移动的标志」. 공식 클라에서 확인(2026-11-17):
  - 칸 고르기: 닻 투사체가 닿을 때(`ON_PROJECTILE_REACHED`) 재능 쪽 능력 `UlpiaS3Ability.OnProjectileReached`가 목표 칸을 공유 블랙보드 `ulpia_row`/`ulpia_col`에 적는다 —
    닿은 칸이 그가 다시 배치될 수 있는 칸(`Character.CheckRespawnSelfBuildable`)이면 그 칸, 아니면 `_TryGetTileSecond`: 닿은 칸이 그의 칸이면 바로 그의 칸(두 번째 칸을 안 봄),
    아니면 **닿은 칸 − 그가 보는 방향 한 칸**(`GridPosition.GRID_FOUR_WAYS[direction]`을 뺌, 그에게 한 칸 가까운 칸)이 배치될 수 있으면 그 칸, 아니면 그의 칸.
  - 이동과 클립: 스킬 프리팹 `skchr_ulpia_3`의 닻 능력(`ProjectileToTileWithExtraActionsAbility`)의 추가 동작 `CheckCharSkillAffecting` → `RespawnCharacter`(`_canRespawnInPlace`·
    `_forceRespawnInPlace` 1): 그 칸에 다시 배치, 그 칸이 거절되면(그의 칸은 그가 서 있어 거절) 그 자리에서 다시 배치하며 `ulpia_respawn_in_place` = 1. 성공하면 `SpawnTokenOnTargetTile`이
    처음 배치 칸에 표식을 세운다(제자리면 그 칸에 그가 서 있어 안 섬). 다시 태어날 때 `ulpia_s3_switch_mode[born]` `ON_OWNER_BORN`: `ulpia_respawn` > 0이면 `ulpia_respawn_in_place` > 0일 때
    `Born` → `Skill_3_ReStart_B`, 아니면 `Skill_3_ReStart_A`(둘 다 모드 3 `S3_Respawn_A`).
  - 제자리 【반환】: `RespawnCharacter`는 제자리여도 `ulpia_respawn`을 1로 적고, 새 유닛의 `UlpiaS3CastSkill.AssignData`가 그것을 읽어 「옮겨진 유닛」(`m_isCharacterResapwn`)이 된다.
    스킬 시간이 끝나면(`OnTick` → `InterruptIfNot`) `_RespawnToLocatedPos`가 처음 배치 칸(`ulpia_located_*`, 첫 `OnBorn`이 적음)을 보고 — 그가 그 칸에 서 있거나 그 칸에 그의 표식이
    있으면 — `ulpia_restore` = 1과 복귀 능력(`Skill_3_End`, `WithdrawTokens` → `RespawnCharacter`, 모드 4 `S3_Restore`의 `Born` → `Skill_3_Back`, `ulpia_s3_restore`가 SP를 비움)을 튼다.
- **이동 때**(2026-11-19 고침): 닻 능력의 추가 동작은 `_extraActionEvent` 3 = `Projectile.Event.ON_PROJECTILE_STOP`(`GetProjectileActions`가 그 사건에만 붙임) — 【이동】은 **닻이 멈출 때**,
  곧 닿은 그 틱이다: `OnAttack` 0.433초 + 총구에서 칸까지 초속 15칸(자기 칸이어도 난다 — 위 「투사체가 닿고 멈추는 때」), 시전 클립(1초)이 끝나기 전. 전에는 클립 끝이었다(키트 `onCastEnd`).
  새 유닛은 다른 배치처럼 등장 상태로 시작한다(공식 클라에서 확인: `RespawnCharacter._DealWithRespawn` → `Character.MoveLikeRespawnSelf` → `Deck.SpawnCharacterOrToken`, 위 「배치 직후(BORN)」의 배치 길):
  Born 클립 `Skill_3_ReStart_A`/`_B`는 1초, 그의 프리팹은 제 길이로 트니(`_useRealBornTimeFromAnim`) `BORN_TIME` 1초 동안 공격을 시작하지 않는다(`Battle.moveRedeploy`의 `born`,
  `ai.js updateAlly`). 던지는 클립의 붙잡기(`castHolds`, 클립 끝 1초)는 그 안에서 끝나므로 공격은 【이동】 1초 뒤부터다. 전에는 클립 끝에 옮기자마자 공격했다.
  닻이 멈출 때 그 배치가 그대로이고 스킬이 켜져 있어야 한다(`CheckCharSkillAffecting`). 던진 뒤 기절해도 옮긴다 [추정·엔진: 위 「지속 스킬의 효과가 나는 시점」의 끊김 — 날아가는 닻은 클립의 것이 아님].
  【반환】도 같은 노드 `RespawnCharacter`라 다시 태어난다(2026-11-19 고침): 모드 4 `S3_Restore`의 `Born` → `Skill_3_Back` 0.833초 동안 공격 없음. 전에는 【반환】 뒤 바로 공격했다.
  【반환】은 스킬이 끝나는 순간이 아니라 복귀 능력 `RespawnEnd`의 **시전 끝**이다(2026-12-09 고침, 공식 클라에서 확인 — 스킬 프리팹 `skchr_ulpia_3`의 `_restoreAbility`):
  `EmptyAnimatedAbility`가 클립 `Skill_3_End`(0.333초)를 `_timeMode` 0·`_maxAnimScale` 1로 틀어 시전 = 그 클립 길이, 그의 공격 시간이 더 짧으면 그만큼.
  시전 시작부터 끝까지 `ulpia_respawn_end`(INVINCIBLE·SP_RECOVER_STOPPED·SKILL_NOT_ACTIVATABLE·BLOCK_FREE, 기절·빙결 면역이자 지움)라 무적·저지 없음·SP 없음이고
  공격도 없다(시전이 휘두름을 끊음). 시전 끝(`_runActionOnEvent` 3 ON_CAST_END)에 `WithdrawTokens`(표식 — 그때까지 처음 칸을 붙듦) → `RespawnCharacter`
  (`_canRespawnInPlace`, 실패하면 `InstantKill`). 스킬 수치(최대 HP·공격력)는 그 전에 끝난다. 키트 `op-ulpia.js` `RESPAWN_END`·`RETURN_GUARD_KEY`(Mon3tr·벨로네와 같은 꼴),
  화면은 스킬 끄기 사건에 `Skill_3_End`, 【반환】에 `Skill_3_Back`. 전에는 스킬 끝 그 순간에, 스킬 수치가 켜진 채 옮겼다. 시험 `test/content/kits_t5.test.js`
  「乌尔比安 S3: anchor 135 %…」(시전 동안 닻 칸·무적·표식), `test/sim/move-born.test.js`(`Skill_3_End` 길이), `test/render/skill-mode-clips.test.js` 「乌尔比安 S3…」.
  그의 공격 시간이 클립보다 짧으면 그 클립도 공격 시간에 맞춰 빨리 튼다(2026-12-09 고침, `_timeMode` 0의 `UpdatePlaybackSpeed` — 시전 길이와 같은 배율): 키트가 `onEnd`에서
  `skill.endClipScale(시전 ÷ 클립)`을 부르면 `skills.js end`가 스킬 끄기 사건 4번째 칸에 그 배율을 싣고 `render/spine.js _skillEnd`가 끝 클립을 1/배율로 튼다.
  벨로네 S3의 `RespawnEnd`(`Skill_3_ReStart_Begin`, `diy.md` 「벨로네 S3 청산이 끝나 돌아올 때」)도 같다. 전에는 화면이 속도 1로 틀어 【반환】 배치 클립이 끊었다.
  시험 `kits_t5.test.js` 「乌尔比安 S3: the RespawnEnd cast fits…」, `op_demetr.test.js` 「S3 清算 RespawnEnd with an attack time shorter…」,
  `skill-mode-clips.test.js` 「乌尔比安 / 贝洛内 S3: the RespawnEnd clip…」.
- **다른 【이동】 키트도 다시 태어난다**(2026-11-19 고침, 공식 클라에서 확인 — 스킬 프리팹·charpack·버프 템플릿): 옮기는 노드가 모두 `RespawnCharacter`(`_useExternalRespawn` 꺼짐)라
  `Character.MoveLikeRespawnSelf` → `Deck.SpawnCharacterOrToken`(`spawnManually` 거짓 — 등장 상태를 건너뛰지 않음)의 배치 길이다. 태어날 때 버프가 `SwitchMode(_restartFSM)`으로 모드를 바꾸면
  상태 기계가 같은 상태(BORN)로 다시 시작해(`Unit.OnSwitchMode`: `Stop` → `Start(currentStateId)`) 그 모드가 `Born`으로 트는 클립을 튼다. 등장 상태의 길이는 위 「배치 직후(BORN)」대로 —
  `_useRealBornTimeFromAnim`인 프리팹(울피아누스·벨로네)만 그 클립 길이, 나머지는 1초. 엔진은 `Battle.moveRedeploy`의 `born`(`true` = 1초, 초 = 클립)으로 준다.
  - Mon3tr S3: 이동 = `monstr_s_3_buff[respawn]`, 【반환】 = `RespawnEnd`의 `RespawnCharacter` — 둘 다 1초(이동은 `monstr_s_3[route]`가 모드 4 `S3_Reborn`, 반환은 모드 3의 `Born` → `Skill_3_Back`).
    【반환】은 스킬이 끝나는 순간이 아니라 **0.4초 뒤**다(2026-12-09 고침, 공식 클라에서 확인 — 스킬 프리팹 `skchr_monstr_3`, 버프 템플릿): 스킬 끝에 스킬의 `_restoreAbility`
    `RespawnEnd`를 시전한다 — 제 클립이 없는 `EmptyAnimatedAbility`(`_animKey` 빔)에 `_timeMode` 2라 시전 길이가 `_cooldown` 0.4초(위 「클립이 없는 스킬」).
    시전 시작부터 끝까지 `monstr_respawn_end`(INVINCIBLE·SP_RECOVER_STOPPED·SKILL_NOT_ACTIVATABLE·BLOCK_FREE·FORCE_DISARMED, 기절·빙결 면역이자 지움)라
    무적·저지 없음·공격 없음이고, 그 템플릿 `[finish_eff]`가 `monstr[free_jump]`를 끝낸다. `_preDelay` 0.05초 뒤(ON_SPELL_ON) 클립 `Skill_3_End`, 시전 끝(ON_CAST_END)에
    `WithdrawTokens`(路标形态 표식 — 그때까지 칸을 붙듦) → `RespawnCharacter`(실패하면 `InstantKill`·`KillTokens`). 키트 `op-monstr.js` `RESPAWN_END`·`RETURN_GUARD_KEY`
    (벨로네의 `RespawnEnd`와 같은 꼴). 전에는 스킬 끝 그 순간에 옮겼다.
    재구성체는 프리팹의 첫 모드 `Route`로 내려앉고 그 패시브 `prosts_passive[route]`(0.05초 뒤 한 번)가 `Default`(모드 1; 모드 2 `S3`는 표식)로 바꾼다 — 오라
    `prosts[atk_up]`·유실 `prosts_t_1[born_charge]`(그 1초 뒤)·자유 고리 `monstr[free_jump]`가 그 모드의 것이라 모두 착지 0.05초 뒤부터다(`PROSTS_ROUTE`; 전에는 착지부터).
    시험 `test/content/op_monstr.test.js` 「S3 不死…」·「T1 自我修复…」.
  - 벨로네 S3: 【이동】마다(`FlyToTarget`·`FlyToTargetSecond`) `demetr_s3_t[born_sync]`가 모드 3 `S3_Resapwn` → `Born` = `Skill_3_ReStart_End` **0.3초**, 【반환】은 모드 4 `S3_Restore` → `Skill_3_Back` **0.5초**
    (`op-demetr.js MOVE_BORN`·`BACK_BORN`; 울피아누스는 `op-ulpia.js MOVE_BORN` 1·`BACK_BORN` 0.833 — 시험이 data/assets.json 클립 길이와 맞춰 봄).
  - 첸 더 던스트릭 S2: 베기가 끝나면 `chen3_s2[try_resapwn]`의 투사체가 멈출 때 `RespawnCharacter` — 대상이 살아 있으면 그 칸, 대상이 쓰러졌으면(`_respawnInSameTile`) 또는 그 칸이 거절되면
    (`_canRespawnInPlace`·`_forceRespawnInPlace`) **제자리에서** 다시 배치된다(그때가 언제인지: 「스킬 능력이 시전 중이면 SP가 멈춘다」의 「첸 더 던스트릭 S2의 시각」). `chen3_s2_t[hp_ratio_sync]`가 모드 2 `S2Respawn`(`Born` → `Start_2`)로, 1초. 전에는 옮길 칸이 없으면 아무 일도
    없었다(배치 효과 없음·등장 상태 없음).
  - 켈시 에스페란타 S3: 착지 = `StartTransporting`(charpack `Talents/-1`)의 `_extraActions` `RespawnCharacter` — 1초. 착지 클립 무장 해제(`RespawnBorn`의 `kalts2_s_3[respawn_anim]`, 1초)와 같은 길이다.
  - 안젤리나 더 멜로우 위시 S3: 옮기는 것이 CN에만 있는 클래스 `MoveLikeRespawnByProjectileBehaviour`(`_attackCooldownProgress` 0.85)라 등장 상태를 거치는지 못 읽는다 — 엔진은 그대로 등장 상태 없이 내린다
    [추정·CN: 그 클래스의 코드는 CN 클라에만 있고, 그녀의 S3 모드들은 `_excludeAnimKeys`에 `Born`이 있음].
  - golden(2026-11-19): `diy` diy-002·003(첸 더 던스트릭)·032·033(벨로네)·summon-monstr, `act3-roster` 017·019(울피아누스)·018(Mon3tr)·054·056(벨로네·Mon3tr), `act3-bonds` bond-maniShip-high·bond-ursusShip-high(Mon3tr),
    `matches` coop2-NORMAL-14-standins(울피아누스), `fields` hidden-boss_9-solo(울피아누스) — 모두 그 오퍼레이터가 있는 판.
- **다른 말의 처음 칸**(2026-11-19 고침): 닻 칸과 두 번째 칸은 **다른 카드 오퍼레이터의 처음 놓인 칸**이면 — 그 오퍼레이터가 지금 거기 없어도(【이동】으로 떠남) — 고르지 않는다.
  자기 처음 칸은 (그가 떠나 있으면) 고를 수 있다. 공식 클라에서 확인(2026-11-19): 이 모드의 전투 중 배치 검사는 모두(`BuildCondition._CheckBuildable` → `AutoChessGameMode.CheckBuildable`,
  전투 상태면 `_CheckBuildableInBattle`) 전장 칸이 `battleChessInsts`의 CHAR 말(`ChessInst.chessType` 0 — 소환물 말 TOKEN 3은 아님)의 판 위치(`ChessInst.pos`)이고 그 말의 카드
  (`runtimeChess2CardDict`)가 배치하는 쪽의 카드(`sourceData` — 소환물이면 주인의 카드)와 다르면 거절한 뒤에야 `CanBuildOrOverlap`(칸의 점유)을 본다. 그래서 엔진도 한 곳에서 한다:
  `Battle.isReservedTile`의 넷째 인자 `src`(배치하는 유닛, 소환이면 주인)로 — 울피아누스 S3 닻 칸, 기습 착지 칸, 【이동】 칸(첸 더 던스트릭·벨로네, 메커니스트의 토큰 돌진), 소환·장치 칸
  (`tokens.js tileFree`, `tier1 summonTileFree`, `tier3` 전술점, `tier6 freeTiles`, 시·뮤엘시스·에벤홀츠·W·프라마닉스 더 프레리타·위셔델), 전술점(`findTacticalPoint`).
  `src`가 없으면(스테이지 장치, 플레이어 몫의 맵 캐릭터) 모든 판 오퍼레이터의 처음 칸을 거절한다. 전에는 그 오퍼레이터가 살아서 다른 칸에 있으면(또는 다른 칸에 쓰러졌으면) 그 칸을 내줬다.
  아주 떠난 말(`removed`: 카시미어·에기르 맹약, 교대 특질, 밴드 교대로 나감)의 처음 칸은 잡지 않고, 들어온 말은 들어온 칸(그 뒤 그의 처음 칸)을 잡는다
  [추정·CN: 정비 구역 교대(`AutoChessMarkSwitchWithHand` → `_RecalculateChessPosition`)는 CN 클라에만 있어 못 읽음. EN의 전투 중 교대 노드 `AutoChessSwitchCharacter`는
  두 말을 `MoveLikeRespawnSelf`로 맞바꾼 뒤 `chessMapInfo.chessInstMap`과 두 `ChessInst.pos`를 새 칸으로 고쳐 씀(공식 클라에서 확인, 2026-11-19) — 그래서 판 위치 기록은 교대를 따라간다고 봄].
  테스트 `test/content/bonds_act3.test.js` 「规程 卡西米尔 6: the member switched out holds its board home no more…」(`!a.removed`를 빼면 실패 확인). 비즈왁스의 소환 칸은 전부터
  모든 아군의 처음 칸을 따로 거절한다(자기 카드도 — 그대로 둠). golden: `roster` 047, `bonds` bond-raidShip-high, `matches` coop2-NORMAL-3·coop2-HARD-4·coop3-ABYSS-5·coop4-ABYSS-7·coop8-HARD-3·coop2-NORMAL-19-coverage-diy,
  `standins` 01·05·06, `act3-roster` 009·011·014·023·033·035·038·054, `act3-matches` coop2-HARD-4 — 들여다본 것(roster 047·bond-raidShip-high·standin 01·05·act3 009·033·054·coop2-NORMAL-3·coop8-HARD-3)은
  모두 기습 착지 칸이나 비나 빅토리아·시의 소환 칸이 다른 말의 처음 칸을 비켜 간 것. 테스트 `test/content/kits_t5.test.js` 「乌尔比安 S3: never lands on another card's board home…」(옛 코드에서 실패 확인).
- **기습 착지는 판 위치를 옮긴다 — 【이동】은 옮기지 않는다**(2026-12-11 고침, 공식 클라에서 확인): 쓰러지거나 철수한 오퍼레이터가 눕고 돌아오는 칸은 쓰러진 칸이 아니라
  그 말의 판 위치(`ChessInst.pos`, 엔진의 집 칸 `homeR`·`homeC`)다. `AutoChessBattleUtil.DestroyEntityToDummy`가 쓰러진 모양의 더미를 `ChessInst.pos` 칸에 세우고,
  `AutoChessBattleTrigger._AutoDeploy`가 그 더미의 칸(없으면 `pos`)에 다시 배치한다. 불굴·에기르 부활·고치 갑옷도 같은 길이다(카드에 재배치 시간 0·비용 0을 얹을 뿐).
  - 판 위치를 전투 중에 옮기는 것은 기습 착지뿐: `AutoChessRebuildCharacterOnTile`이 `MoveLikeRespawnSelf` 앞에 `ChessMapInfo.ReqChangePositionInBattle(지금 칸, 착지 칸)`을 부른다.
    착지 칸이 이미 어느 말의 판 위치면(소환물 말의 처음 칸 — 소환물이 떠났어도; 다른 오퍼레이터의 칸은 착지부터 거절) 그대로이고, 지금 칸이 판 위치가 아니면(【이동】으로 떠나 있음)
    아무 말도 안 옮긴다. 전투의 말 목록 `battleChessInsts`는 전투 준비 때(`_LoadBattleChessInsts`) 표 `chessInstMap`의 같은 `ChessInst` 객체를 담은 것이라 배치 검사
    `_CheckBuildableInBattle`도 옮긴 칸을 본다. 그래서 착지한 멤버의 **떠난 칸은 다른 말이 쓸 수 있고, 착지한 칸은 그가 떠나도 그의 것**이다. 엔진 `Battle.moveBoardPos`(`raidRedeploy`가 부름)·`restTile`.
  - 【이동】(`RespawnCharacter`)은 `sharedData.originPos`만 적고 판 위치를 안 건드린다 → 울피아누스뿐 아니라 첸 더 던스트릭·벨로네·Mon3tr·켈시 에스페란타도 옮긴 채 쓰러지면 처음 칸에
    눕고 거기서 돌아온다. 엑시아 더 뉴 커버넌트 S3이 좌표 칸에 다시 세운 오퍼레이터도 같다(그 칸은 그의 판 위치가 아님). 안젤리나 더 멜로우 위시도 같게 둔다 [추정·CN: 옮기는 클래스가 CN 클라에만 있음].
  - PRTS 帮助의 「原地留下」와 「若干员被击倒的位置为其他干员或召唤物的初始位置，则…尝试返回其自身的初始位置」는 이 규칙의 결과다(기습 멤버는 착지 칸 = 판 위치, 소환물의 처음 칸에 착지하면 판 위치가 안 바뀜).
  - 전에는 쓰러진 칸에 눕고 울피아누스만 처음 칸으로 보냈으며(`downAtHome`, 관리자 결정 2026-10-07의 편차 — 관리자 결정 2026-11-26으로 걷음), 기습 착지도 집 칸을 처음 칸에 두어
    떠난 칸을 계속 막았다. 판 위치를 보는 기민 오라(위)와 뮤엘시스 유동체의 복사 대상도 옮긴 칸을 본다.
  - 테스트 `test/sim/move-revive-home.test.js`, `test/sim/feedback1f-downed-tile.test.js` 「突袭 landing: the board position goes along…」. golden: 기습 착지나 처음 칸 밖에서 쓰러진 오퍼레이터가 있는 판만, 그 뒤부터 움직임(고치기 전 코드와 틱마다 견줌) — `roster` 047(엑시아 더 뉴 커버넌트 S3이 세운 니어 더 래디언트 나이트),
    `bonds` bond-raidShip-high, `fields` boss-boss_1·7-pair(유동체가 착지로 칸이 바뀐 말 대신 다른 말을 복사)·boss_2-pair, `matches` coop2-NORMAL-3·coop2-HARD-4·coop3-ABYSS-5·coop8-HARD-3, `standins` 01·05·06, `diy` 002(첸 더 던스트릭),
    `act3-roster` 011·035·049.
- **자동 배치는 0.2초 패스마다 한 말**(2026-12-13 고침, 공식 클라에서 확인 — `AutoChessBattleTrigger.<AutoTrigger>d__8.MoveNext`·`_TryDeployAvailableCharacter`·
  `_AutoDeploy`·`_TryUsingSkillTypeMlyssWtrman`): 자동 조작 코루틴은 0.2초를 기다린 뒤 패스마다 ① `m_disableDeployNextFrame`이 아니면 배치, ② 그 표시를 끄고, ③ 스킬 시전 검사를 한다.
  배치는 전투의 말 목록 `battleChessInsts`(전투 준비 때 `ChessInst.CompareTo`로 한 번 정렬 — 오퍼레이터 먼저, 열, 위 행; 보스 필드는 경계 열에서 먼 쪽 먼저; 공유 필드는 모든 플레이어의 말)를
  그 차례로 훑어, 카드가 준비됐고(`Card.get_readyToSpawn`: 재배치 시간·DP, 소환물 카드는 주인이 서 있고 필드 수 한도 아래) 제 칸 배치(`SpawnCharacterOrToken`, strict)에 성공한 **첫 말에서 패스를 끝낸다**.
  소환물 말(재배치되는 소환물·바둑돌·장치·스킬 소환물의 놓인 말)도 같은 목록이다. 流形이 스킬을 켠 패스 다음 패스는 배치를 건너뛴다(`m_disableDeployNextFrame`, 복사 때가 아니라 시전 때).
  엔진: `battle/deploy.js _autoDeployPass`(자동 시전 패스 `_autoTriggerPass` 바로 앞, `battle/lifecycle.js step`), 소환물 말은 키트가 `Battle.awaitRedeploy(말, 시도)`로 맡김
  (`content/tokens.js enableRespawn`·스킬 소환물 `dockWait`, 망 `returnStone`, 메커니스트·제시카 더 리버레이티드·Mon3tr·파죰카·위디·나이팅게일·
  스테인리스(`deviceReturn`, `op-nasti.js`도)), 차례는 `Battle.chessInstCompare`(流形의 복사 대상 고르기도 이것).
  - 이전: 오퍼레이터는 매 틱 `allyUnits` 차례로 나갈 수 있는 것을 모두 한꺼번에 내보냈고, 소환물 말은 키트마다 따로 0.1·0.2·0.25·0.5초 간격으로 다시 시도했으며
    (망의 돌만 0.2초에 하나, 쓴 지 오래된 것부터), 스킬 소환물은 스킬이 줄 때 그 자리에서 나왔다 — 지금은 다음 패스. 여럿이 같은 때 준비되면 배치 시각과 DP를 먼저 쓰는 차례가 달랐다.
  - 테스트 `test/sim/auto-deploy-pass.test.js`(한 패스에 하나·판 차례, 실제 매치 경로 — 옛 코드에서 실패 확인). golden: 재배치·소환물 복귀가 있는 판 대부분이 움직임(커밋 메시지).
  재발 방지: `test/sim/auto-deploy-pass.test.js`
- 테스트 `test/sim/feedback3-ulpia-move.test.js` 「while he blocks: the 【移动】 still happens, where he stands…」·「no legal tile where the anchor fell nor one back from it…」, `test/content/kits_t5.test.js`
  「乌尔比安 S3 while he blocks…」·「lands one tile back from an occupied anchor tile, toward him…」(옛 코드에서 실패 확인). 이동 때: `test/sim/feedback3-ulpia-move.test.js` 「the unit the 【移动】 makes is born…」·
  「stunned after the throw, he still moves…」, `test/sim/skill-strike.test.js` 「乌尔比安 S3: the throw on the clip's OnAttack … the 【移动】 as it stops」(옛 코드에서 실패 확인). 다시 태어남: `test/sim/move-born.test.js`(【반환】·Mon3tr·벨로네·첸 더 던스트릭·켈시 에스페란타, 클립 상수 — 옛 코드에서 실패 확인).
  재발 방지: `test/sim/move-born.test.js`

### 후회하는 영혼의 성배는 곁의 적이 받는 피해를 5 %로 줄이고 나머지를 진짜 피해로 받는다 (upstream `0f88afbb`)

- 규칙: 후회하는 영혼의 성배(`enemy_1430_lrrook`) 반경 `takeDmg.range_radius`(1.7) 안의 지상 적은 받는 피해의 `takeDmg.damage_scale`(0.05)만 받고, 줄어든 몫은 성배가 **진짜 피해**로
  받는다(`content/enemies.js chaliceShare`). 斩杀 피해(로고스 S1 `execute`)는 나누지 않는다. 한 적은 처음 닿는 성배 하나만. 전에는 거꾸로 곁의 적이 95 %, 성배가 같은 종류로 5 %를 받았다.
- 근거: 공식 버프 `enemy_lrrook[dmgCore]` ON_TAKE_DAMAGE — `INSTANT_KILL_LIKE_DAMAGE`가 아니면 → 주인이 `WALK`인지 → `DamageScale`(`ANY_ATTACK`, 블랙보드 값을 곱하고 줄어든 양을
  `delta_damage`로) → 그 절댓값의 `FixedValueDamage` `PURE`를 성배에게(공식 클라 버프 템플릿에서 확인). PRTS 「受到的伤害降低至5%（优先级-3000，对斩杀伤害无效，不可对空），以此减少的伤害以真实伤害的形式由自身承担」.
- 차례(2026-12-12, 공식 클라에서 확인 — `enemy_lrook[dmgCtrl]`의 `CreateBuff`와 성배 프리팹이 사건 우선순위를 LOWEST −3000으로 덮어씀, `DamageScale`은 취소된 피해면 멈춤):
  다친 적의 다른 버프가 모두 먼저 돈다 — 그 적의 회피·한 번 막는 보호막(`content/enemies.js onHitIn`)이 막은 타격은 성배가 받지 않는다(전에는 성배 몫을 먼저 떼어 성배가 95 %를 받았다).
- 나누는 값(2026-12-13, 공식 클라에서 확인 — `Nodes.DamageScale.Execute`는 피해 조정값을 그 자리에서 곱하고 바뀐 양을 `delta_damage`에 더함, 템플릿 끝의
  `AssignBuffBlackboard` `reset_damage`가 비움; 조정값은 계산 뒤에 만들어지고(방어·저항, 출처의 ON_CALCULATE_DAMAGE 공격력 배율, `Entity.ApplyModifier`가 출처
  `OnOutputModifier`·ON_OUTPUT_DAMAGE 뒤에 대상 `_OnApplyingModifier` → ON_TAKE_DAMAGE), 우선순위가 더 높은 다친 적의 보호막 `Nodes.BlockDamage`가 그 값을 깎고 다
  막으면 취소함): 방어·저항·그 타격의 배율(`mul`, 출처의 주는 피해·다친 적의 받는 피해 배율)과 다친 적의 보호막 뒤에 남은 값 — 엔진의 훅 `hpDamage`(`damage.js`). 그래서
  공격력·피해 배율이 걸린 타격일수록 성배 몫도 크다(전에는 `hit` 훅의 배율·방어 전 값에서 나눠 배율·방어가 다친 적의 5 %에만 걸렸다). 限伤(게임 모드
  `OnEntityApplyModifier`)은 그 뒤 — `ApplyModifier`가 ON_TAKE_DAMAGE 다음에 부름 — 남은 5 %에 걸린다(`damage.js leaderHitLimit`도 보호막·`hpDamage` 뒤로 옮김: 「캐주얼 규칙 모드의 리더 피해 상한 완화」).
  성배의 진짜 피해는 같은 출처의 피해로 `dealDamage`를 지나 출처의 주는 피해 배율을 다시 받는다(`FixedValueDamage` `_damageSourceType` SOURCE — 그 조정값도 `ApplyModifier`의
  출처 `OnOutputModifier`를 지남; 출처 버프마다의 거르기는 안 읽음 — 추론). 「消失 상태가 아닐 때」는 이 모드에 성배를 숨기는 수단이 없어 따로 두지 않음.
- 테스트 `test/content/enemies_bosses.test.js` 「愧悔魂灵圣杯: nearby ground enemies keep 5 %…」(방어 뒤·배율 뒤·보호막 뒤 값), `test/sim/playtest5_elements.test.js` 「a 无来源 burst still passes on…」,
  限伤 차례 `test/sim/playtest6_limits.test.js` 「限伤: checked after shields…」·「限伤 vs the real leader defences…」.

### 변종 맹글러비스트 α의 돌 방패 (2026-11-20, 공식 클라에서 확인 — 적 프리팹 `enemy_10127_rkmbst_2`, EN 클라 버프 템플릿)

- 규칙: 변종 맹글러비스트 α는 M0(`Default`) 동안 물리·마법 피해를 `M0Shield.damage_resistance`(0.5)만큼 덜 받고(진짜·원소 피해는 그대로), 공격 속도가
  `M0Shield.attack_speed`(+100)이다. 돌 방패(최대 HP의 `init_shield_hp_ratio` 5 %)는 **광부 유격대**(`enemy_mcreep_self_mark`를 가진 쪽)의 물리 피해만 막고,
  그것이 0이 되면 M1로 바뀌어 능력을 잃는다. 이 모드에는 광부 유격대가 없으므로 방패는 아무 피해도 막지 않고 깨지지도 않는다 → 키트(`content/enemies/special.js`)는
  배율만 건다(`physTakenMul`·`artsTakenMul`). 전에는 최대 HP 5 %의 보호막이 오퍼레이터의 피해를 먼저 받았고, 배율이 진짜 피해에도 걸렸다(upstream 첫 가져오기부터).
- 근거: 프리팹 `Modes/Default/Body/Talents/M0Shield`의 `rkmbst_m0_t[shield]` ON_TAKE_DAMAGE — 피해 근원이 `enemy_mcreep_self_mark`를 가졌으면 `BlockDamage`
  (PHYSICAL, 동적 값) → 0이면 `SwitchMode` 1·`TriggerEnemySkill` `M1Start`·PlayAudio `rkmbst_stone_disappear_audio`; 아니면 `DamageScale`(PHYSICAL_AND_MAGICAL,
  `_isOneMinus`). 도감 문구 「被<矿工游击队>攻击数次后失去能力」. 그 표식을 가진 유닛은 이 모드의 적·토큰 자료에 없다(광부 유격대 자체가 없음). 그래서
  방패 깨짐 소리와 M1 전환도 이 모드에서는 나지 않는다(rules/audio.md 「적 버프·커스텀 트리거 소리」 안 한 것).
- 테스트 `test/content/enemies_bosses.test.js` 「异质裂兽·α: M0 shield …」(물리·마법 반, 진짜 그대로, 보호막 없음).

### 투사체 채널 스킬은 채널 동안 시전이다 — 축제 재즈 연주가·살카즈 왕정군 정예 캐스터 (upstream `8540e569` `aa471815`, upstream #904)

- 규칙: 축제 재즈 연주가(`enemy_10034_cnvsax`)의 지속 시전 스킬 `fire`(狂欢式演奏)와 살카즈 왕정군 정예 캐스터(`enemy_1275_dwlock_2`)의 `DeathEye`(死亡之眼)는 **채널이 이어지는 동안
  시전 중**이다: 그동안 서 있고 일반 공격이 없으며, 스킬 쿨(10 s·24 s)은 **채널이 끝날 때** 다시 돈다(`content/enemies.js` `projAlive` → `projCastOver`, 아래 「적 스킬 = 일반
  공격 차례」 시전 길이). 기절·빙결·공중 띄우기·필드 이탈 등으로 시전이 끊기면 채널도 끝나고 쿨이 그때 돈다. 정예 캐스터의 채널은 **침묵에 끊기지 않는다**. 전에는 두 시전이 길이 0이라
  채널 중에도 걸었고(반은폐가 풀린 채 막히지 않은 재즈 연주가), 쿨이 시전 시작부터 돌아 재즈 연주가는 채널(10.5 s)이 끝나자마자 다시 시전했고, 침묵이 정예 캐스터의 채널을 끊었다.
- 근거(공식 클라에서 확인): 재즈 연주가 프리팹 `Modes/Attack/Body/Skills/fire`는 `RangedAttack`(`_waitForProjectileInvalid` 1, `_waitForAnimEndWhenProjectileInvalid` 0) — 시전은
  투사체가 유효한 동안 이어지고 끝나면 능력 시간의 남은 만큼 뒤에 끝난다(`RangedAttack.<OnWaitForPostDelay>`; 위 「시전 길이」), 채널 버프 `enemy_cnvsax[cd]`는 기절·빙결·공중 띄우기·침묵에 끊긴다. 정예 캐스터 `Skills/DeathEye`는
  순차 묶음 `LineAttack`(같은 투사체 기다림) → `ChargeAttack`(`_timeMode` 2, `_cooldown` 0)이고 두 능력이 시전 동안 `dwlock_skill_anti_flag[silence]`(침묵 반제)를 건다 — PRTS 「※技能期间，
  持有沉默反制」. 쿨은 `EnemySkill._OnCastFinish`가 시전 끝에 다시 시작한다. upstream은 제보로 같은 결론을 냈다.
- 테스트 `test/content/enemy-skill-proj-wait.test.js`, `test/content/enemies_bosses.test.js` 「节日爵士乐手: revealed (反隐) and not blocked…」(이제 첫 시전부터 서 있음).
- **은신으로 돌아가면 끊긴다**(2026-11-14, 사용자 제보: 여럿 나온 판에서 한 마리가 막던 오퍼레이터 칸에 반투명으로 겹쳐 멈춤): 재능 버프 `enemy_act38side[mode]`는 은신이면 모드 0(`Default`),
  아니면 1(`Attack`)로 바꾸고(`_restartFSM` 없음), `fire`는 `Attack` 모드의 스킬이라 은신이 돌아오면 떼어진다(`Enemy.OnSwitchMode` → `EnemySkill.Detach`). 그 `RangedAttack`은
  `_interruptAbilityOnDetach` 1이라 그 자리에서 끊기고, `RangedAttack.OnCastEnd`가 투사체를 기다리는 시전(`_waitForProjectileInvalid`, `_notClearProjectileWhenCastEnd` 0)의 투사체를 지워
  채널도 끝나며, 쿨은 시전 끝(`_OnCastFinish`)에 다시 돌고 떼어진 동안은 멈춘다(위 「모드가 꺼진 스킬의 쿨」; 모두 공식 클라에서 확인). 키트(`content/enemies/invisible.js kitJazz`)가 모드를
  되돌릴 때 시전을 끊고 `pause`를 둔다. 엔진도 고쳤다: 「일반 공격 안 함」(`profile.noAttack`, 공격 능력 없는 모드)은 일반 휘두름만 끊고 스킬 시전은 제 길(클립·투사체·끊김)로 끝나게 둔다
  (`ai.js enemyAttack` `cutNormalSwing`). 전에는 그 검사가 시전의 `castLeft`만 조용히 0으로 만들어, 열린 시전(`PROJ_WAIT_MAX` 60 s)의 선 채 버티기와 스킬 쿨(60 s 더)이 채널보다 오래
  남았다 — 막던 오퍼레이터가 철수하거나 은신이 돌아오면 최대 1분 동안 그 자리에 섰다. 확인: 같은 시험 파일 「its blocker retreats mid-channel…」·「its 隐匿 returns mid-channel…」(수정 전 코드에서
  실패 확인). golden: `roster` 010·023, `matches` solo-FUNNY-1, `act3-roster` 011·057, fx-events roster-010(`eskillEnd` 하나 적음 — 은신 동안 쿨이 멈춰 시전이 하나 줆; 모두 재즈 연주가가 나오는 시나리오).
- 화면(2026-11-14, 2026-11-15 엔진으로 옮김): 재즈 연주가의 `Skills/fire`에는 `ThreePartChannelingAnimation` `_default`(`Skill_Begin` → `Skill_Loop` → `Skill_End`, 아래·위 덮어쓰기 없음)가 함께 붙어 있다(공식 클라에서
  확인). 공식은 이 동작의 세 클립을 능력 시간(`get_cooldown`)에 맞추고(`UpdatePlaybackSpeed`: 시간 ≥ 시작+끝이면 시작·끝은 제 속도, 루프가 나머지), `_waitForAttachFinishEvent`이면 루프가
  능력의 공격 끝 신호까지(최대 360초) 이어진다(`DoPlayAnimation`; 둘 다 공식 클라에서 확인 — 민트 S2가 같은 동작). 재즈 연주가·정예 캐스터·'사미의 의지'·살카즈 후예 기술자의 채널이 그 표시를 가졌다.
  엔진이 이것을 그대로 알린다(`content/enemies.js castSkill`): 시전하는 스킬의 시전 기록(`skillCast.*`, 순차 묶음이면 그 자식)에 `chan`이 있으면 fx `enemySkill`에 `dur` = 그 능력의
  시전 길이(`castLength` — `_timeMode` 2·3이면 정한 값·블랙보드 값) 또는 `wait`이면 `hold` 1을 싣고, 키트의 `fire`가 대상 유닛을 돌려주면 그것을 `tgt`로(줄 투사체, 아래·위 세트 — 재즈 연주가·정예 캐스터). 강화 석궁 기습자(`enemy_1404_msnip`) `CrossAttack`은 `{ faceTo: 대상 }`을 돌려주어 `face`로만 싣는다(2026-11-26): `tgt`가 있으면 `fxgame.js eskillFx`가 시전 시작에 스킬 투사체의 꼬리를 띄우는데 이 볼트는 주문 때 키트 `lineShot`의 `enemyShot`으로 나가고, 시전 대상 이펙트도 없다. 렌더는 `face`(없으면 `tgt`) 쪽으로 아래·위 세트를 고른다(`render/app.js`). 근거(공식 클라에서 확인): 프리팹 `Skills/CrossAttack`의 `RangedAttack` `_faceToTarget` 1, 적 스킬은 `AttackWrapper.Cast` → `EnemySkill.CastToTarget`으로 찾은 대상에 시전, `Ability.StartCastingInternal`의 `AbstractAnimatedAbility.OnCastStart`가 `DealWithFaceDirection` → `Entity.FaceToTarget`(0.2칸 넘으면) → `Enemy.OnFaceChanged` → 몸 방향(FOUR_WAYS)을 먼저 바꾸고, 그 뒤 `_DoCast` 코루틴 첫 단계가 능력의 동작들 `OnCastStart`를 부르며 `ThreePartChannelingAnimation.OnCastStart` → `_GetAnimBundle`이 그 몸 방향으로 `_down`·`_up`을 고른다 — 전에는 아무것도 안 돌려줘 걸어온 쪽 세트였다. 재발 방지: `test/render/eskill-clip.test.js` 강화 석궁 기습자 시험(키트가 `face`를 안 실으면 실패).
  시전이 끝나면 — 끊김, 투사체를 기다리는 시전의 끝(위 `projCastOver`), `hold` 시전의 시간 끝 — fx `enemySkillEnd`를 한 번 낸다(`chanEnd`). 렌더는 적 기록의 `chan`을 읽어 그
  길이에(`hold`면 끝 신호까지) 세 클립을 틀고(`units.js onEnemySkill` → `SpineActor.chant`), 기절·쓰러짐은 전처럼 클립을 끊는다.
  - **좌우도 돈다**(2026-12-07, 공식 클라에서 확인): 시전 시작의 `Entity.FaceToTarget`은 몸 방향만이 아니라 모델 좌우도 바꾼다 — `Enemy.OnFaceChanged` → 적의 Spine 애니메이터
    (`SingleSpineAnimator`·`MultiSpineAnimator`) `OnFaceChanged` → `UnitAnimator.CalculateDirection`: 방향 벡터(대상 − 자기 위치)의 `ParseDirection(v, 0)`이 좌·우면 그쪽,
    아니면(위·아래) x가 ±0.05를 넘는 쪽, 아니면 그대로 — 그 뒤 `FaceSwitcher.StartSwitch`(없으면 바로 `SetLeftOrRight`). 전에는 렌더가 아래·위 세트만 대상 쪽으로 고르고 좌우는 걸음으로만
    바꿔, 걸어온 쪽과 반대편 대상에 등을 진 채 채널했다. 이제 `onEnemySkill`이 그 규칙(`face-turn.js enemyLr`)으로 좌우도 돌린다. 도는 것은 채널 능력의 `_faceToTarget`이 켜졌을 때만이다:
    추출(`attack_timing.py cast_fields`)이 시전 기록에 능력의 얼굴 플래그를 싣고, 빌드가 채널 기록에 1이 아닐 때만 `face`로 둔다(`abilityFace`, 공격의 `attackAnim.face`와 같은 꼴).
    채널 능력 프리팹을 훑은 결과 `_faceToTarget` 1이 대부분이고(재즈 연주가 `fire`·정예 캐스터 `LineAttack`·강화 석궁 기습자 `CrossAttack`·영혼의 잔해 `Laser`·부패한 기사 `ChargeAttack`·
    자로, '늑대 군주' `FearCage`/`WildCalling`·가상적: 흑운 `KillOthers`·가상적: 총 `2`·'사미의 의지' `Lasso`·'제트 캐니스터' `Flame` 등), 0은 살카즈 후예 기술자 `charge_gunctrl`·'즈자이' `ShieldBurst`(·`Reborn`) — 이 둘은
    대상 쪽으로 세트도 안 고른다. 대상은 fx `enemySkill`의 `face`(없으면 `tgt`)라, 대상을 안 돌려주던 키트가 `{ faceTo }`를 돌려준다: 응집된/분산된 영혼의 잔해 `Laser`(줄의 대상), 부패한 기사
    `ChargeAttack`(막은 자), 가상적: 흑운 `KillOthers`(가장 가까운 먹이), '사미의 의지' `Lasso`(첫 대상), 자로, '늑대 군주' `FearCage`(2026-12-10 — 공식 입력 대상은 트리거 선택자
    `FearCage/Selector`(전장 전체·모든 이동 방식·HATRED_DES)의 첫째: 우리를 씌우는 것은 그대로 주문 때(`atStrike`)이고, 능력의 `faceTo` 훅(`enemies/archetypes.js faced`)이 시전 시작에 그 오퍼레이터만 알린다 — `content/enemies.js castSkill`이 `face`로 실음, 다른 효과 없음),
    가상적: 총(隐秘核心 `enemy_9017_achunt_2`) `2`(트리거의 첫째 — 아래 「假想敌：铳 【未尽的告解】 감쇠 대상」 【末日布道】의 트리거: 표식을 지닌 “碎铳之簧” 중 HATRED_DES 첫째). 폭주 식인꽃 `Eat`은 대상이
    없다: `enemy_trwlpl_eat`의 `TriggerEnemySkill`이 버프 주인(자신)을 대상으로 시전하고 선택자가 `SelfSelector`라 자기 자리를 본다. 재발 방지: `test/render/eskill-clip.test.js` 좌우 시험(좌우를 안 돌리면 실패),
    `test/seasons-act3-enemies.test.js` 영혼의 잔해 `face` 시험(키트가 대상을 안 돌려주면 실패), `test/content/enemy-cast-target.test.js` `FACES`(늑대 군주·총 — 키트를 되돌리면 실패).
  - **일반 공격도 휘두름 시작에 돈다**(2026-12-10, 공식 클라에서 확인 — 같은 `AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`): 전에는 렌더
    `onAttack`이 타격(`atk`)마다 x 차가 0.1을 넘으면 적 모델을 돌렸다. 이제 시뮬 'swing'의 여섯째 값(주 대상)으로 휘두름이 시작될 때 위 규칙(0.2칸 안은
    안 돎, `enemyLr`)대로 돌고(`face-turn.js faceEvent` → `UnitView.enemyTurnToward`), 그 휘두름의 타격과 같은 때의 다른 대상은 안 돌린다(오퍼레이터와 같은
    `strikeTurn`). 키트가 내는 공격도 그 능력의 시전 시작에 돈다(2026-12-10, 프리팹 확인): 폭주 식인꽃(`enemy_10003_trwlpl_2`) 물기는
    일반 공격 `MeleeAttack`(`_faceToTarget` 1)이라 키트 'swing'이 여섯째 값에 물 유닛을 싣고(`bounty.js kitTrwlpl`), 포트브레이커 `SkyProjectile`의
    미사일(`MultiRangedAttack`의 뒤 주문들)은 시전 시작에 이미 돌았으므로 타격(`atk` `uareapMissile`) 때 안 돈다(렌더 `app/tune.js ABILITY_SHOT_ATKS` →
    `face-turn.js strikeTurn`). 남은 키트 공격 — 휘두름 없는 `atk`(폭탄새 `droneBomb`, 시전 시작에 `face`로 돈 같은 대상)와 이름 없는 4칸 'swing' — 은
    타격 때 돈다(같은 대상이면 달라지지 않음). 공격 능력의 얼굴 플래그가 대상이 아니면(빌드 `enemyAttackAnim`의 `abilityFace` → `attackAnim.face`, 모드별
    `attackAnim.modes.*.face`) 'swing'의 여덟째 값 'N'(0)·'D'(2)·'F'(3)(`ai.js enemySwingTurn`)이고 렌더는 안 돌린다: '사미의 의지'(`enemy_9033_acdeer`)
    `Attack` 0, '갑주를 베는 검'(`enemy_9014_acstma`)의 복사본 모드 `Back_End` 2 — 키트 `kitBlade`가 복사본을 시뮬 모드 `Back_End`로 둔다(타이밍은 첫 모드와
    같음). 둘 다 모델의 좌우를 안 바꾼다(2026-12-10, 공식 클라에서 확인): 2는 `Entity.FaceToDirection` = `FaceTo(FOUR_WAYS[m_direction])`이고 적의
    `m_direction`은 적이 돌 때마다 그 방향의 네 방향이 된다(`Enemy.OnFaceChanged` → `SetBodyDirectionWithPolicy`, 모드 전환 `Unit.SwitchMode`는 얼굴·방향을
    그대로 둠) — 좌/우면 모델이 이미 그쪽이고, 위/아래면 x가 0이라 `UnitAnimator.CalculateDirection`이 좌우를 그대로 둔다. 다만 '갑주를 베는 검'·'갑주를
    부수는 해머'의 복사본은 소환 때 붙는 버프 `acstma_s_1[copy_health]`·`acstmb_s_1[copy_health]`이 모드를 `Back_End`로 바꾼 뒤 행동 노드
    `SetBodyDirection` RIGHT(`_onlyChangeFace` → `Entity.FaceTo(오른쪽, force)`)로 오른쪽을 보게 하고, 그 뒤 2가 그 오른쪽을 지킨다 — 렌더는 형태
    `backEnd`에 들거나 그 형태로 만들어질 때 오른쪽을 본다(`units.js FORMS` `BLADE_BACK` `face`). 같은 노드를 가진 이 모드의 다른 두 적은 렌더가
    따를 것이 없다(2026-12-10, 공식 클라에서 확인): '무덤지기 석상'·'성난 무덤지기 석상'(`enemy_1172_dugago`·`_2`)의 `Walk` 모드 재능
    `attack_by_dupilr`(버프 `enemy_dugago_t[attack_by_dupilr]`)는 이 모드에서도 붙지만(`Enemy._AssignTalent`가 블랙보드 키가 없는 재능에도 데이터를 줌,
    모드 재능은 등장 전 `Unit.OnInit`의 첫 `SwitchMode`로 붙음), 그 ON_OWNER_BORN `SetBodyDirection` RIGHT(`_includeFace` →
    `Enemy.SetBodyAndFaceDirection` = `SetBodyDirectionWithPolicy` + `FaceTo`)는 `Entity.OnBorn`에서 돌고, 같은 `Enemy.OnBorn`의 뒤쪽이 곧바로
    경로 방향으로 강제로 돌린다(`InitFaceTo`: 프리팹이 `_dontSetEnemyFaceByCursorWhenBorn`을 안 켬 — 켠 것은 '갑주를 베는 검'·'갑주를 부수는 해머'뿐).
    이 모드의 걷는 경로는 첫 이동에 모두 좌우 성분이 있어(제자리 999초 대기 경로 말고) 오른쪽은 한 틱도 안 남고, 재생(`Unit.DoReborn`)은
    ON_OWNER_BORN을 다시 안 낸다. '불안해하는 디자이너'(`enemy_10097_crshd`)의 `enemy_crshd_t[disable]`(블랙보드 `direction`으로
    `SetBodyDirection`)은 `enemy_crshd_a[direction_listener]`가 환경 버프 `env_act43side[shooting]`(촬영 구역)이 있을 때만 붙이는데 이 모드엔 그
    환경이 없고, 그것 없이는 `CheckEnemyFaceAndMoveDir`도 늘 거짓이라 `Shield_Back` 모드로 안 바뀐다 — 키트의 「돌지 않음」과 같다. 3은 `Entity.FaceToFront` = `FaceTo(FOUR_WAYS[faceLOrR] × 0.5 + 아래)`
    (`faceLOrR` = 모델의 지금 좌우)라 x의 부호가 지금 좌우와 같아 좌우는 그대로이고 몸은 아래가 된다 — 렌더는 'F'와 스킬 기록 `face` 3(충격지계 `Launch`,
    '래트킹'(`enemy_1509_mousek`) `Mark` 둘째 — 묶음의 둘째 기록이라 렌더는 첫째 기록만 봄)에 좌우를 두고 채널 세트의 방향만 아래로(`UnitView.enemyFaceFront`). 걷는 아군(적 모델의 아군)은
    'swing' 여섯째 값이 얼굴 대상이라 전처럼 타격 때 돈다. 재발 방지: `test/render/face-turn.test.js` 적 `faceEvent` 시험(`onAttack`이 적을 다시 돌리면, 'F'가 몸을 아래로 안 돌리면 실패)·
    복사본 시험(형태 `backEnd`가 오른쪽을 안 보면 실패),
    `test/content/enemies_bosses.test.js` '사미의 의지'·'갑주를 베는 검' 시험(`face`를 안 실으면 실패), `test/content/enemy-cast-target.test.js` 식인꽃 물기 시험
    (키트 'swing'이 대상을 안 실으면 실패) — 미사일은 같은 `face-turn.test.js`(`ABILITY_SHOT_ATKS`를 빼면 실패).
  - **채널의 끝**(2026-11-26, 공식 클라에서 확인): 시전이 끝나면 `ThreePartChannelingAnimation.OnCastFinish`는 코루틴만 지운다 — 아직 닿지 않은 끝 클립은 안 나오고, 다음 틱
    적 `AttackState`가 MOVE로 돌아가 걷기(`Enemy.PlayMoveAnim`, 멈춰 있으면 `Idle`)를 튼다. 그래서 `enemySkillEnd`에 렌더는 끝 클립 없이 채널을 멈춘다(`onEnemySkillEnd` →
    `chantStop`; 시간 채널의 끝 클립은 제 `dur` 안에서 나온다). `hold` 채널의 끝 클립은 주인의 공격 끝 신호(엔티티 이벤트 `ON_ATTACK_FINISHED_EVENT`)에만 나오는데, 이 신호를 내는 곳은
    Spine 이벤트 `OnAttackFinished`(`SpineAnimator._OnEvent`)·`RangedAttack`·`ProjectileToTileAbility`의 `_fireAttackFinish…` 플래그·`ThreePartChannelingAnimation`
    `_fireAttackFinishEvent`·행동 노드 `InterruptAbility` `_emitAttackFinishOnly`뿐이다. `hold` 채널 넷 중 그 신호를 받는 것은 투사체가 사라질 때 내는
    (`_fireAttackFinishWhenProjectileInvalid`, 데이터 `skillCast.*.projFin`) 정예 캐스터 `LineAttack`·'사미의 의지' `Lasso`·살카즈 후예 기술자(·리더) `charge_gunctrl`(이 모드에선
    시전 안 함)이고, 재즈 연주가 `fire`에는 없다(클립에 `OnAttackFinished` 없음, 버프 `enemy_cnvsax[cd]`에 그 노드 없음) — 재즈 연주가는 시전 끝까지 `Skill_Loop`, `Skill_End` 없음.
    신호를 받아도 그 틱에 시전이 끝나면(능력 시간이 이미 지남: `RangedAttack.<OnWaitForPostDelay>`가 남은 시간 0이면 바로 끝나고, `CoroutineSimulator`는 끝난 안쪽 루틴의 바깥을 같은
    틱에 잇는다) 채널 코루틴이 신호를 보기 전에 지워져 끝 클립이 없다. 그래서 정예 캐스터는 줄이 능력 시간(공격 간격, 기본 4초 — 공격 간격이 늘어 8초 줄보다 길면 줄을 다 채워도)
    전에 사라질 때만(대상이 쓰러져 다음 1초 틱에 멈춤 등) 그때 `Skill_End`가 나오고, 아니면 `Skill_End` 없이 쉰다 — 시뮬 `projCastOver`가 그때 fx `enemyAttackFinish` { id, ability }를 내고 렌더가 끝 클립을 튼다(`onEnemyAttackFinish` →
    `chantCut`), 시전 끝의 `enemySkillEnd`가 아직 나오는 그 클립을 끊는다. 투사체가 떠나기 전(주문 전)은 보지 않는다(클라는 주문 뒤에야 투사체를 기다림 — '사미의 의지' 올가미는 1초 뒤에 떠남). 확인:
    `test/render/eskill-clip.test.js` 재즈 연주가·정예 캐스터 시험(끝 클립을 틀게 되돌리면, 시뮬의 신호를 끄면 실패). golden: fx 수만 —
    `standins` standin-08, `diy` diy-038·074, `act3-roster` roster-022, `act3-bonds` bond-visiShip-high(`enemyAttackFinish`, 모두 정예 캐스터).
  전에는 키트 `castFx` 둘이 `dur`·`tgt`를 싣고 렌더의 손 표 `ESKILL_CLIPS`가 클립을
  되적었으며, 처음엔 그 표에 없어 채널 동안 루프 클립을 틀지 않았다(관리자 제보 2026-11-14: 한 번만 재생). 이 길로 손 표 없이 이어진 것(2026-11-15): 강화 석궁 기습자 `CrossAttack`(아래·위
  세트는 2026-11-26부터 대상 쪽(위 `face`), `_timeMode` 2 → 2.5초)·부패한 기사 `ChargeAttack`·'즈자이' `ShieldBurst` 둘(시작 키 `Skill_02`는 키 표에 없어(표의 것은 `Skill_02_Begin`) 시작 클립 없이 루프부터 — 공식과 같다, 공식 클라에서 확인 2026-11-26:
  `UpdatePlaybackSpeed`가 `m_hasBeginAnim` = `GetAnimationTime(시작 키)`로, 키 표에 없으면 거짓·길이 0이라 `DoPlayAnimation`이 시작 클립을 건너뛰고 루프 = 능력 시간 − 끝 클립;
  시전 이펙트 `enemy_xi_skill_02_buff_04`는 능력 사건 `ON_CAST_START`에 붙어 클립과 무관)·'늑대 군주' 자로 `FearCage`·가상적: 흑운 `KillOthers`·가상적: 총 `2`·'사미의 의지' `Lasso`·검은 뿔의 루울 `skill`·응집된/분산된 영혼의 잔해 `Laser`.
  확인: `test/render/eskill-clip.test.js` 「节日爵士乐手 (real kit)…」·「萨卡兹王庭军精锐术师 (real kit)…」·「重弩突袭者 (real kit)…」·「“喷射罐” (real kit)…」. [화면 미확인]
  재발 방지: 원인 제거 — 채널 클립은 추출 `tools/local-extract/attack_timing.py`(`chan`, `wait`)가 데이터 `skillCast.*.chan`에 두고 엔진 시전과 렌더가 그것만 읽는다(채널 손 표·키트 `castFx`·
  커버리지 시험과 예외 목록을 지움). 일반 공격이 채널인 적(제트 캐니스터·붐 캐니스터 `Flame`, 2026-11-26)도 같다: 그 능력은 `Body/Attack`·`Body/Combat`이 아니라
  `Body/Flame`에 있어 이름으로는 못 찾으므로, 추출(`attack_timing.py mode_channels`)이 모드 `UnitMode`의 `_attack`·`_combat` 포인터를 따라가 그 GameObject의
  `ThreePartChannelingAnimation`을 공격 기록 `chan`(+ 능력 이름 `ab`)으로 두고, 데이터 `attackAnim.chan` { `ability`, begin·loop·end, down·up }을 렌더 `onEnemySkill`이
  키트가 보내는 능력 이름으로 튼다(손 표 두 줄 지움). 공격·저지 기록은 모든 모드의 `_attack`·`_combat` 포인터를 따른다(2026-12-07, 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」 —
  이름으로 읽는 것은 `UnitMode`가 없거나 포인터가 모드 밖일 때뿐). 한 클립 스킬도 이제 데이터 `skillCast.*.clip`으로 튼다(2026-12-10, 손 표 `ESKILL_CLIPS` 지움 —
  render.md 「적 스킬의 한 클립」). 키트가 엔진 시전 밖에서 제 타이머로 내는 채널은 클립이 없다. 「이 모드에서 시전 안 함」은 두 시험(줄 투사체·투사체 기다림)이
  함께 읽는 `test/content/enemy-not-cast-list.js` 한 곳에만 적고(2026-11-15 '늑대 군주' `WildCalling` 더함: 키트 `leaders.js kitWolfLord`가 그 능력을 만들지 않음 — 키트 머리 주석의 「Not modelled」), `test/content/enemy-not-cast.test.js`가 그 스킬이 데이터에 있고 적 키트가 그 이름의 능력을 만들지 않는지 본다.

### 투사체를 기다리는 적 스킬 넷 — W·함락의 제사장·'사미의 의지'·'염의 가호' (2026-11-14)

위 두 채널과 같은 길(`_waitForProjectileInvalid`): 시전은 스킬 투사체가 살아 있는 동안(그리고 능력 시간 동안) 이어지고, 쿨은 끝에서 다시 돌며, 시전이 끊기면
`RangedAttack.OnCastEnd`가 투사체를 지운다(`ClearProjectile` → `Projectile.Interrupt` → `StopMe`). 모두 공식 클라에서 확인(프리팹·`[uc]projectiles.ab`·능력과 투사체 코드).

- **W(`enemy_1504_cqbw`) `C4`**: 투사체 `projectile_enemy_cqbw_s1`(대상에 붙음, 수명 3.2초 = 데이터 `skills.C4.proj.life`)가 멈출 때 **그 대상만** 친다
  (`_alwaysHitTraceTargetInTheEnd`, 맞춤 1번, 범위 판정·충돌체 없음) — 그때 살아서 필드에 있으면 공격력 × `atk_scale` 물리. 시전은 클립 `Skill` 4.8초(투사체보다 김).
  **시전이 끊기면 폭탄이 그 자리에서 터진다**: 지워진 투사체도 멈출 때 대상을 친다(`Projectile.OnProjectileStop` → `_DealHitTraceTarget`). 대상: 모드 Default는 공격의
  대상 하나·지상만(모드 트리거 `_targetMotion` WALK_ONLY), HP 반 아래(재능 AtkUp → 모드 T1)는 T1 선택기의 최대 3(`_maxNum`, 블랙보드에 `max_target` 없음)·공중 포함
  (MotionMask ALL). 전에는 추정값으로 신관 1초·반경 1칸 폭발·반 HP 아래 2개였고, 끊겨도 폭탄이 남았다. T1으로의 전환 자체(`switch_mode_restart_fsm`)는 아직 안 돌린다(위 「적의
  모드 전환」 남은 것). W가 쓰러져도 우리 엔진은 시전을 끊지 않아(기절·필드 이탈·失衡만) 폭탄은 제때 터진다.
- **함락의 제사장(`enemy_2050_smsha`) `ChainBuff` 「반자연의 선물」**: 사슬 투사체(`ChainLightningHitBehaviour`)가 도약하는 동안 시전 — 도약은 0.1초대라 클립 안에서 끝나 시전 길이는
  그대로다. 끊긴 시전은 남은 도약을 지운다(이 투사체는 멈출 때 치지 않음). 기절 면역이라 실제로는 빙결·필드 이탈 등이 끊는다.
- **'사미의 의지'(`enemy_9033_acdeer`) `Lasso` 「자연의 요동」**: 대상마다 올가미 투사체 `projectile_enemy_smdeer_s`(수명 = 블랙보드 `projectile_life_time` 10초 — 프리팹의
  `_getLifeTimeFromBB`, `SimpleProjectile.GetLifeTime`이 `_lifeTime` 5 대신 읽음, 공식 클라에서 확인; 추출이 `lifeBB`로 싣고 `build-data.mjs`는 그 탄의 `life`를 빼며
  `helpers.js abOf`가 스킬 블랙보드 값으로 채움 — 살카즈 부패의 전차(`enemy_1272_nhtank`) 秽蚀轰击 탄 `projectile_enemy_nhtank_polluted`도 같음, 2026-12-16)가
  능력 버프 `enemy_smdeer_lasso_damage`(기절, 1초마다 법술 피해)를 닿은 때(주문 다음 단계)부터 살아 있는 동안만 싣는다(틱은 위 「투사체가 닿고 멈추는 때」) — 멈추면 `_detachAllBuffsWhenStopped`로 기절·피해가 같이 떨어진다. 멈추는 때:
  수명 끝, 대상이 쓰러지거나 필드를 떠남(`_stopIfTargetDead`·`_stopIfTargetDisappeared`), 보스가 쓰러짐(`_stopWhenSourceInvalid`), 시전이 끊김. **올가미가 있는 동안 보스는
  시전 중**이라 고드름(冰凌)도 다른 스킬도 없고, 60초 쿨은 마지막 올가미가 끝날 때 다시 돈다 — 올가미가 공격 간격(6초)보다 일찍 끝나면(대상 철수) 시전은 시전 시작 6초까지 이어진다(「적 스킬 = 일반 공격 차례」 시전 길이, 2026-11-14). 전에는 시전 길이 0이라 올가미 중에도 고드름을 쐈고 쿨이 시전 시작부터 돌았으며, 기절은
  대상이 철수해도 10초를 채웠다. 보스는 기절·빙결·공중 띄우기 면역이라 끊김은 실제로 드물다. 자기 공격 루프를 쓰는 보스라 `bosses.js ownAttackTurn`의 `engineCast`로 엔진의
  시전 기록(`castLeft`·선 채 버티기·끊김)을 쓴다. 화면의 3단 채널 클립(`Skill_01_Begin`/`_Loop`/`_End`)은 엔진 시전이 `hold`로 알리고 마지막 올가미가 사라져 시전이 끝날 때 닫는다(위 「화면」, 2026-11-15).
- **'염의 가호'(아군 소환물 `enemy_9012_acloon`) 「祛恶之焰」**: 선 투사체 `projectile_enemy_acloon_line`(`LassoProjectile`)의 길이는 블랙보드 `hit_duration`(없으면
  `_linkDuration` 7) — 지금 20초와 같다. 선은 시전자가 **침묵 또는 기절**이면 끊긴다(`_isSilenceable` → `LinkProjectile.OnTick`의 `isSilencedOrStunned`; 우리 기절 깃발 =
  빙결·공중 띄우기 포함). 고정은 대상이 살아 있고 필드에 있으며 OUT_OF_GROUND가 아닌 동안 이어진다(`_ValidForLassoProjectile`) — 대상이 은신·선택 불가가 되어도 안 풀린다.
  전에는 기절·빙결 중 고정을 쥔 채 피해만 멈췄고, 선택 불가가 되면 풀렸다. 구현 `content/tokens.js yanyouKit`.
- 테스트: `test/content/enemies_bosses.test.js` 「W: the charge hits its target alone…」·「W: below half HP…」·「陷落雪祀: 【反自然馈赠】 a freeze…」·「“萨米的意志” 自然涌动: casts while
  its lasso holds…」, `test/content/playtest4_summons.test.js` 「#12 祛恶之焰: a stun (or a freeze) ends it…」(모두 수정 전 코드에서 실패 확인). golden: `roster` 004·021(W)·030(함락의
  제사장), `act3-roster` 032(W), `fields` boss-boss_7-pair·solo('사미의 의지'), `matches` coop3-ABYSS-5(W·함락의 제사장 쪽 `leaders.js`).
- 빠짐 방지: `test/content/enemy-proj-wait-coverage.test.js`가 데이터(`skillCast.*.proj`, 묶음의 자식 포함, 모든 시즌)의 투사체 기다림 스킬마다 키트 능력에
  `projAlive`와 `onCut`이 있거나 `test/content/enemy-proj-wait-list.js`에 이유와 함께 있는지(시전 안 함 · 다른 키트가 돌림), `projAlive`가 기다림 없는 스킬에 붙지 않았는지 보고,
  이어진 스킬을 막힌 자리에서 실제로 시전시켜 열린 시전이 30초 안에 끝나는지(`PROJ_WAIT_MAX` 60초까지 서 있지 않는지) 본다. 2026-11-14 기준 9개 중 이은 것 5, 목록 4
  ('염의 가호' 둘 — 모드 2는 아군 소환물 키트, 모드 1은 시전 안 함; 살카즈 후예 기술자 둘 — 시전 안 함). 확인: W의 `projAlive`를 빼거나 재즈 연주가의 것을 늘 참으로 바꾸면 실패. 시전 안 함은 공용 목록 → 위 채널 클립 줄.

### 티티 S2 「밀봉 보호」의 HP 비율 동률은 위협도 순 (upstream `8668a9cd` `47c22d39`, upstream #906)

- 규칙: 티티(오퍼레이터) S2 「밀봉 보호」(`skchr_titi_2`)가 함께 재우는 오퍼레이터는 범위 안 HP 비율이 가장 낮은 하나, 같으면 **위협도(仇恨值)가 높은 쪽** — 도발 단계가 높은 쪽, 그다음
  늦게 배치한 쪽(`targeting.js aggroCmp`, 적이 노리는 순서). 전에는 유닛 번호가 작은 쪽(먼저 배치한 쪽).
- 근거(공식 클라에서 확인): 스킬 프리팹 `skchr_titi_2`의 능력 `GlobalUnique` 선택기 — 자신 제외, `_postFilter` 74 `HP_RATIO_ASC_HATRED_DES`, 최대 1. upstream은 제보자 기대로
  「늦게 배치한 쪽」을 넣었고, 클라 정렬도 같은 결론에 도발 단계가 먼저 온다.
- 테스트 `test/content/kits_alt_t5.test.js` 「缇缇 S2 封护: an HP-ratio tie goes to the higher 仇恨值…」.

### 같은 장비 둘은 둘 다 효과가 있다 — 덮어쓰기 묶음인 둘만 하나 (upstream `4505fb6f`, upstream #902)

- 규칙: 한 오퍼레이터가 같은 장비를 둘 가지면 둘 다 효과를 낸다(원암 용제 고급 둘 = 공격력 +60 % + 60 %, 초당 −120; 빅토리아 해머 둘도 겹침; `items/battle.js installItem`의 사본 키
  `item:<id>#n`). 단 두 효과는 **오퍼레이터마다 하나만** 켜진다: 사르곤 농차·패밀리 배지의 SP 자연 회복(같은 버프 — 둘을 함께 들어도 먼저 단 것 하나)과 해구 실험체의 고정 피해 감소
  (`OVERRIDE_GROUPED`; 먼저 단 것이 사라지면 다음 것이 켜짐). 해구 실험체의 에기르(맹약) 반격은 사본마다다. 전에는 같은 장비의 둘째가 첫째를 덮어써 하나만, 다른 장비끼리는 SP 회복도 겹쳤다.
- 근거(공식 클라에서 확인): 장비의 전역 버프 프리팹(`[uc]globalbuffs.ab`, 장비 표 `bbStr.key`)이 오퍼레이터에게 거는 버프는 모두 `disableOverride` 1(덮어쓰기 묶음 밖 — 사본마다
  따로)인데, `act1autochess_acarm050_global_buff`(SP 회복)과 `[g]halfidle_block_fixed_damage`만 0·`DEFAULT` — 같은 키의 버프는 줄을 서고 끝나지 않은 첫 것만 켜진다
  (`Buff.OverrideGroup`, 「버프 덮어쓰기 그룹」). `GlobalBuff.TryAddBuff`는 그 프리팹의 `_buffs`를 그대로 건다(장비 하나 = 전역 버프 하나, 횟수 제한은 그 전역 버프 안에서만).
  upstream은 사본 전부 겹침을 추정으로 넣었다(근거 없음 표시).
- 빌린 장비도 같다(2026-11-25): 나란투야(전략)의 사르곤(맹약)이 빌려 준 장비(`lendItemEffects`)가 받는 쪽이 든 것과 같은 장비면 둘 다 효과를 내고(해머 + 빌린 해머 = +15 % + 15 %),
  덮어쓰기 묶음 둘은 같은 줄에 서서 받는 쪽 자기 것(먼저 붙은 것)만 켜진다. 근거(공식 클라에서 확인): `act2autochess_bond_eff_sargon[share][buff]`의 `ON_BUFF_LATE_ENABLE`
  `AutoChessShareEquipEffect`는 빌려 주는 이의 장비마다 그 장비 효과 버프 중 `_keyFilter`(`env_gbuff_new_with_verify`)에 드는 것의 `key`(전역 버프 프리팹 이름)로 **전역 버프를 새로 만든다**
  (`BattleController.CreateAndInitGlobalBuff` — 같은 이름이 있어도 새로 더함; 별칭 `bond_eff_sargon#auto_chess_share#<빌려 주는 이>`, 위치 검사기는 빌려 준 칸 둘레 거리² 1~2).
  같은 프리팹이라 받는 쪽에 붙는 버프의 키도 자기 장비의 것과 같고, 두 프리팹의 버프에는 `independentCharacterSource`가 없어 출처가 달라도 한 줄이다.
- 빌려 주기의 생애도 클라 경로대로(2026-11-25, `bonds/nation/sargon.js shareEquipment`·`items/battle.js lendItemEffects`): ① 빌려 주는 이가 같은 장비를 둘 들면 둘 다,
  ② 두 사람이 같은 장비를 빌려 주면 둘 다 겹친다(빌려 주는 이·장비 하나마다 따로 — 키 `lend:<빌려 주는 이>:<n>:<장비>`). ③ `env_gbuff_new_with_verify` 효과만 빌려 주어
  시라쿠사 정장은 공격 속도만 가고 좌우 두 칸 능력(`char_dynamic_ability_new`)은 안 간다. ④ 빌려 준 이가 쓰러지거나 철수하면 그 자리에서 다 거둔다. ⑤ 받는 쪽은 빌려 준 순간의
  빌려 주는 이 칸 둘레 8칸이라, 빌려 주기가 도는 동안 그 칸에 새로 배치된 오퍼레이터도 받고, 받던 이가 둘레 밖에 다시 배치되면 잃는다. 돌고 있는 동안의 재시전은 시간만 새로 채우고
  새로 빌려 주지 않는다. ⑥ 【移动】(2026-11-25부터, 위 「【移动】과 전역 버프」의 기준): 공식 【移动】은 새 캐릭터(`Character.MoveLikeRespawnSelf` → 옛 캐릭터 `FinishMe`)라
  빌려 준 이가 옮기면 그의 `[share][buff]`가 옛 캐릭터와 함께 끝나(`ON_BUFF_FINISH` `RemoveGlobalBuffByAlias`) 빌려 주기가 끝난다 — 쓰러짐과 같다(2026-11-26부터; 이전에는 §22.3 편차로
  빌려 주기를 그대로 이었다).
  받던 이가 받은 것은 `AutoChessShareEquipEffect`가 만든 전역 버프라 새 캐릭터의 `RegisterUnit`이 다시 검사하므로, 받던 이가 【移动】으로 둘레 밖에 서면 거두고 둘레 안이면 그대로,
  옮겨 들어온 이는 받는다(재배치와 같음). 이전(2026-11-25 전): 받던 이의 【移动】도 받던 것을 그대로 두었다. 전에는 한 사람이 같은 장비를 빌려 주면
  `lend:<장비>` 하나(다시 빌려 주면 시간만, 누가 빌려 주든), 능력까지 빌려 주고, 빌려 준 이가 쓰러져도 60초를 채우고, 시전 때 둘레에 선 이만 받았다.
  근거(공식 클라에서 확인): 위 `AutoChessShareEquipEffect`가 인스턴스마다 전역 버프를 만들고 `_addImmediately`로 그때 선 유닛에 건다 · 새로 태어난 유닛은 `BattleController.RegisterUnit`이
  모든 전역 버프에 `TryAddBuff`(위치 검사기 `_UnitVerify`) · `[share]`의 `ON_SKILL_CAST_SUCCEED`가 만드는 `[share][buff]`는 `overrideType` EXTEND(새 버프를 안 더해 `ON_BUFF_LATE_ENABLE`이
  다시 안 돎, 「버프 덮어쓰기 그룹」) · 주인이 끝나면 `Entity.OnFinish` → `BuffContainer.Clear` → `Buff.OnFinish`가 `ON_BUFF_FINISH`를 돌려 `RemoveGlobalBuffByAlias` →
  `BattleController.RemoveGlobalBuffByAlias`가 별칭이 같은 전역 버프마다 `GlobalBuff.OnRemoved`(붙인 유닛마다 그 버프를 뗌) · 프리팹 `_options`의 직업 마스크가 소환물·장치를 뺀다
  (오퍼레이터만). 규정 빅토리아 6(락락 전략)도 같은 `lendItemEffects`라 장비 하나·빌려 주는 이마다 겹친다 — 아래 「규정」 빅토리아 줄.
- 빌려 주기는 플레이어를 가리지 않는다(2026-11-26, `bonds/nation/sargon.js shareEquipment`): 두 사람이 한 필드에 서는 연합 방어·보스 조에서 빌려 준 칸 둘레 8칸에 선
  **다른 플레이어의** 오퍼레이터도 받는다(시전 때 선 이, 도는 동안 그 칸에 배치되거나 【移动】으로 들어온 이 모두). 실제로는 두 플레이어 구역이 그만큼 가깝지 않아
  (두 시즌 모든 맵에서 경계인 무대 10열은 배치 불가 — 왼쪽 구역 끝 9열과 오른쪽 구역 첫 11열은 거리² 4 이상) 【移动】으로 남의 구역에 들어간 경우에만 생긴다.
  전에는 같은 플레이어의 오퍼레이터에게만 빌려 주었다. 근거(공식 클라에서 확인): `AutoChessShareEquipEffect._ShareEquip`이 새로 만드는 `GlobalBuffData`는 `prefabKey`·
  블랙보드·`extraRuntimeData`(위치 검사기)만 채우고 `playerSideMask`는 비워 둔다(기본 0 = ALL) → `GlobalBuff.OnInit`이 그 값으로 `TargetOptions.Init`(마스크 판) →
  `_VerifyTarget`의 `TargetOptions.VerifyTargetWithPlayerSide`가 부르는 `BattleUtil.VerifyTargetWithPlayerSide` → `PlayerSideCategories.CheckBelongToMask`는 마스크 0이면
  늘 참. 남는 검사는 프리팹 `_options`의 아군 편·직업 마스크와 `_UnitVerify`의 거리뿐이다(두 플레이어의 오퍼레이터는 모두 아군 편, 플레이어 편만 SIDE_A·SIDE_B로 다름).
- 빌린 재배치 감소는 쓰러지는 그때의 것만 든다(2026-11-26, 바뀐 것 없음 — 확인만): 불굴의 사출기(`chess_item_2_01_e`, 재배치 시간 −30 %/−50 %)를 빌려 받던 이가
  빌려 주기가 도는 동안 쓰러지거나 철수하면 그 재배치 시간이 빌린 만큼 줄고(자기가 든 것과 같음), 쓰러져 있는 동안 빌려 주기가 끝나도(빌려 준 이가 쓰러짐·시간 끝) 이미 정해진 재배치 시간은
  그대로다. 다시 배치된 뒤에는 빌려 주기가 아직 돌고 둘레 안일 때만 다시 받는다. 우리 쪽: `deploy.js _remove`가 재배치 시간을 그 순간의 지속 버프(빌린 grant의 `redeployMul` 포함)로 한 번
  정하고, 쓰러져 있는 동안 남아 있는 빌린 grant는 그 뒤 어디서도 다시 읽히지 않는다. 근거(공식 클라에서 확인): 그 장비의 효과 버프 `act1autochess_acarm056_buff`(전역 버프
  `act1autochess_equip_acarm056_global_buff`)는 능력치 수정이 아니라 `ON_OWNER_FINISH`의 `CreateCardBuff`(`UNTIL_NEXT_SPAWN`, `_isRatio`)로 카드에 재배치 감소를 건다 ·
  `Character.OnFinish` → `Unit.OnFinish` → `Entity.OnFinish`가 `BuffContainer.OnOwnerFinish`(버프마다 `ON_OWNER_FINISH`, 빌려 받은 전역 버프의 것도)를 먼저 돌리고 그다음 `Clear` ·
  그 뒤 `BattleController.OnCharacterFinished` → `Deck.RecycleCard` → `Deck.Card.OnRecycle`이 재배치 타이머를 `m_newRespawnTimePeriod`로 시작하는데, 이 값은
  `AddCardBuff` → `_UpdateCardBuff`가 방금 건 카드 버프로 고쳐 둔 것이다. 카드의 그 값을 쓰는 곳은 `Deck.Card.Init`·`UpdateDeckAttributeData`(프리팹 기본 능력치)·`_UpdateCardBuff`(카드 버프)뿐이라,
  재배치 감소는 쓰러지는 그 순간에 지닌 버프가 카드 버프로 남긴 것만 든다. 시험 `test/content/bonds_core.test.js` 「…a receiver knocked out holding a lent 不屈弹射器…」.
- 빌린 장비는 짝 장비 검사에서 「가진 것」이 아니다(2026-11-26, `items/shared.js carries`): 짝 장비(`equip_chess_id`)가 있어야 켜지는 효과(페가수스의 투구·랜스, 총기사의 위엄,
  해구 실험체, 쉐라간드의 눈물, 사막 나침반, 패밀리 배지)는 그 효과를 가진 오퍼레이터가 **자기가 든** 짝 장비만 센다. 그래서 빌린 짝 장비로는 안 켜지고(패밀리 배지를 든 이가 시라쿠사 정장을
  빌려도 추가 피해 없음), 빌린 짝 효과 장비는 받는 쪽이 자기가 든 짝 장비를 보고 켜진다(페가수스의 랜스를 든 이가 투구를 빌리면 투구의 재생은 켜지고 자기 랜스의 추가 피해는 안 켜짐).
  전에는 빌린 짝 장비도 셌다. 근거(공식 클라에서 확인): 그 장비들의 버프 템플릿(EN) 짝 검사는 모두 `AutoChessCheckHasEquip`(`_equipChessIdBlackboardKey` `equip_chess_id`,
  대상 `BUFF_OWNER`·`TARGET`·`BUFF_SOURCE` — 모두 효과를 가진 오퍼레이터)이고, `_CheckHasEquip`은 그 기물 인스턴스의 장비(`AutoChessBattleUtil.GetEquipInstIds` → 장비마다
  `GetChessId`가 그 ID로 시작하는지)만 본다 — 빌려 주기는 인스턴스를 옮기지 않고 전역 버프만 만든다(위). 규정 빅토리아 6의 빌려 주기도 같은 `carries`를 거친다
  [추정·CN: 규정 판 공유 노드는 못 읽음 — 끝내는 노드 이름(`AutoChessRemoveEquipEffectByAlias`)이 효과만 옮김을 말함].
- 테스트 `test/content/items.test.js` 「two advanced 源石溶剂 on one operator…」·「override-grouped item buffs…」·「lendItemEffects: an item the receiver carries too stacks…」·
  「lendItemEffects: a lent partner does not count in a combo item’s partner check…」,
  `test/content/bonds_core.test.js` 「萨尔贡 × 娜仁图亚 lending: each item instance and each lender stacks…」·「…an operator deployed in the ring meanwhile gets it…」·
  「萨尔贡 × 娜仁图亚 lending and 【移动】…」·「…lending on a shared field: another player’s operator in the ring gets it too」.
- 재발 방지: `test/content/bonds_core.test.js` 「萨尔贡 × 娜仁图亚 lending…」 넷(넷째는 다른 플레이어), `test/content/items.test.js` 「lendItemEffects: a lent partner does not count…」(빌린 짝 장비).

### 증기의 마음과 특수 해머 — 준 해머는 자기 해머 옆의 다른 버프

- 규칙(2026-12-10, `items/battle.js` 머리말 「Hammers」·`giveHammers`·`hammerRefresh`): 특수 해머 하나 = 오퍼레이터에 붙은 해머 효과 버프 하나다.
  - **자기(또는 빌린) 해머**: 사본마다 따로 돈다. 그 오퍼레이터가 증기의 마음(`chess_item_6_05_e`, 해머 기록의 `big_hammer`)을 **자기가 들고** 자기 맹약이 빅토리아면 그 해머의 수치가 ×2.
  - **증기의 마음이 주는 해머**: 빅토리아 운반자의 버프가 시작될 때, 같은 플레이어의 이번 전투 기물 중 **운반자가 아닌** 기물이 든 특수 해머 종류마다 하나. 필드 위에 있든 쓰러졌든 상관없고,
    증기의 마음의 수치로 ×1이며(×2가 안 됨), 같은 종류를 여럿이 들거나 증기의 마음이 둘이어도 종류마다 하나다. 자기 해머와는 **더해진다**: 가속의 빅토리아 해머 + 증기의 마음 + 동료의 가속 해머 = 공격 속도 +60 + 30.
  - 빅토리아 검사는 자기 맹약만 본다(조화는 빅토리아가 켜져 있어도 아님).
  - ×2가 되는 값: 불타는 = 손상 비율(10 → 20 %), 견고한 = 지속 시간(8 → 16초), 가속의 = 공격 속도(+30 → +60), **전율의 = 전율 시간(2 → 4초) — 확률은 10 % 그대로**.
  - 버프마다 따로 굴린다: 전율 해머가 둘이면 피해마다 10 %를 두 번(전류 해머의 마비도). 견고한 해머가 둘이면 같은 치명타에 함께 발동해 **더 긴 창 하나**(8 + 8초가 아님).
  - 견고한 해머의 발동은 배치마다·버프마다 한 번이고, 발동한 창은 따로 만든 버프라 빌려 주기가 끝나도 남는다.
  - 이전: 필드 위 해머를 0.5초마다 다시 보고 「자기 해머 수 + 1」배 — 동료에게서 받은 것이 자기 해머와 안 더해지고, 쓰러진 동료의 해머는 빠지고, 조화도 되고, 전율은 확률을 ×2, 견고한 해머 둘은 16초였다.
- 규정의 「终极维式重锤」도 같은 `giveHammers`(맹약 조건 없음)다: 운반자가 이미 가진 종류여도 동료가 들었으면 하나 더 받는다(전에는 안 더해진다고 봤다). 준 해머는 파생 버프가 아니라 빌린 「终极维式重锤」의
  빌려 주기가 끝나도 받은 이가 떠날 때까지 남는다.
- 근거(공식 클라에서 확인): 전역 버프 프리팹 `act1autochess_equip_acarm042`~`045_global_buff`(CN `140`도)의 버프는 `disableOverride` 1이라 덮어쓰기 묶음 밖이고 키도 `autochess_acarm04x_buff`(044만 `act1autochess_acarm044_buff`)다 ·
  템플릿 `act1autochess_acarm079_buff`의 `ON_BUFF_START`가 `AutoChessCheckHasEquip`(`_checkAllSamePlayerIndex`·`_excludeTarget`)로 찾은 해머마다 키 `act1autochess_acarm04x_buff`(`overrideType` DEFAULT, 묶음 안)를 자기 블랙보드로
  만든다(`CreateBuff`는 만드는 버프의 블랙보드를 물려줌) — 그 블랙보드의 `big_hammer`는 「none」이라 해머 템플릿의 ×`two` 검사가 거짓 · 해머 템플릿의 `AutoChessFilterCharacterBondIds`에 `_considerManiShip` 없음 ·
  ×`two`가 곱하는 키는 `damage_scale`·`undeadable_duration`·`attack_speed`·`disarmed_duration`(045의 `prob`는 그대로) · 치명타 사건은 켜진 버프마다 다 돌고(`BuffContainer.OnBeforeTrySetHpZero`),
  043은 제 `UNDEADABLE` 버프를 만든 뒤 자신만 끝낸다(`FinishBuff`) · 규정 해머 기록의 `big_hammer`는 「none」이라 두 배가 없다.
- golden: 특수 해머 사본 둘을 든 전율 해머 시나리오(roster-008·036·043, act3-roster-031·052·060)와 전류 해머의 지속 피해(act3-roster-021)가 움직였다.
- 테스트·재발 방지: `test/content/items.test.js` 「蒸汽之心…」 둘·「坚固维式重锤: two locks…」·「real match path…: 蒸汽之心 doubles…」, `test/content/items_act3_battle.test.js` 「终极维式重锤…」·「电流维式重锤…」.

### 치명타 한 번에 도는 불사의 차례 — 견고한 빅토리아 해머는 다른 불사가 막아도 소모된다

- 규칙(2026-12-10, `constants.js FATAL_PRIO`, `damage.js applyHpLoss`, 'fatal' 훅): HP가 0이 될 타격 하나에 그 유닛이 가진 구원 버프가 **모두** 돈다. 하나가 막아도 나머지를 멈추지 않는다.
  - 차례: 버프 템플릿의 사건 우선순위가 높은 것부터, 같으면 얻은 차례. 배치 때 얻는 차례는 재능(인형사의 특성도 재능이다) → 아이템 → 모듈이 바꾼 특성이고, 켜진 스킬의 버프와 전투 중에 빌린 장비는 그 뒤에 온 차례대로다.
  - 우선순위가 0이 아닌 것: 수르트 재능 '잿더미'(余烬) +2000, 사일런스 더 패러디그매틱 S3 −1000, 스카디 모듈 DRE-Y·토가와 사키코 S3 −3000, 티티 S3 −4000.
  - **불사이면 쓰지 않는 것**(템플릿의 `_dontConsumeWhenUndeadable`): 수르트·혼·프라마닉스 더 프레리타·스와이어 디 엘리건트 위트의 재능, 인형사의 인형 교대, 스카디·니어 더 래디언트 나이트·헬라그의 모듈, 산크타 믹사파라토 S2, 토가와 사키코 S3, 사일런스 더 패러디그매틱 S3, 티티 S3.
  - **불사인지 안 보는 것**: 견고한 빅토리아 해머(`chess_item_3_09_e`), 블레이즈 디 이그나이팅 스파크의 재능 2, 벨로네 S3, Mon3tr S3, 기사 계율의 「스킬이 끝나면 쓰러짐」 표시.
  - 그래서 견고한 해머의 잠금은 그 배치의 첫 치명타에 늘 소모된다. 재능(위 목록과 인형 교대)은 같은 치명타에 함께 쓰이고, 모듈 특성·스킬의 구원은 해머의 8초 동안 남아 있다가 그 뒤에 쓰인다. 전투 중에 빌린 해머는 모듈 특성(우선순위 0)보다 뒤라 둘 다 쓰인다.
  - 불사(공식 `UNDEADABLE`)는 버프의 깃발 `undying` 하나다: 해머의 8초, 스펙터 S2·스펙터 디 언체인드 S2·Sharp S3, 기사 계율의 스킬 중, 인형 교대 2초, 수르트의 재능 뒤, 티티가 재운 아군, Mon3tr 귀환 뒤 1초. 치명타를 막는 훅을 따로 두지 않는다.
  - 블레이즈 디 이그나이팅 스파크는 쓰러질 때 0.3초 동안 무적·불사다(`blaze2_t_2[undead]`, 재능 프리팹의 `inv_duration`). 그 치명타에 함께 쓰인 견고한 해머는 8초 불사가 바로 지워지고
    잠금이 새로 생겨, 쓰러져 있는 동안의 다음 치명타에 다시 8초를 버틴다(「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」).
  - 이전: 해머가 맨 뒤(−100)에서 다른 것이 막은 타격에는 남았다 — 블레이즈 디 이그나이팅 스파크가 먼저라는 관리자 결정 2026-10-07과 근거 없이 정해 두었던 수르트의 차례는 관리자 결정 2026-11-26(확인된 공식 로직이 이김)으로 걷음.
- 근거(공식 클라에서 확인): `Entity.SetHpInternal`은 새 값이 0 이하면 `BuffContainer.OnBeforeTrySetHpZero`로 켜진 버프를 모두 돌린 뒤에 불사를 본다 · `ConsumeTrySetHpZeroModifier`는 이미 취소됐거나 (그 필드가 켜졌고) 불사면 거짓이라 그 목록이 거기서 멈춘다 ·
  사건 우선순위는 버프가 덮어쓰지 않으면(`overrideOnEventPriority`) 템플릿 값 · 재능은 `Character.OnInit`, 전역 버프(장비)는 `Unit.OnBorn`의 `RegisterUnit`, 모듈 특성은 그 뒤 `Character.OnBorn`에서 붙고 인형사의 `kazema_tr`·`ghost2_tr`는 프리팹의 `Talents/-1`에 있다 ·
  새 버프는 만들어지는 자리에서 켜져 같은 사건의 다음 버프가 불사를 본다.
- golden: 견고한 해머를 든 시나리오(roster-010, act3-roster-011 — 앞엣것은 8초 창이 보통 버프가 되어 경계 틱의 타격 하나가 달라짐)와 블레이즈 디 이그나이팅 스파크가 쓰러지는 시나리오(roster-013, act3-roster-059, bond-investShip-high, bond-yanShip-high, hidden-boss_9-solo — 0.3초 무적)가 움직였다. hidden-boss_9-solo에서는 수르트의 재능이 이제 티티 S3보다 먼저라 티티가 재우는 아군도 없어졌다(이펙트 golden의 `buff_sleep → ally` 한 줄).
- 테스트·재발 방지: `test/content/fatal-order.test.js`(오퍼레이터 아홉 × 해머, 불사 중 소모, 빌린 해머, 실제 매치 경로의 카제마루), `test/content/feedback5-blaze-hammer.test.js`, `test/sim/feedback1-residuals.test.js`(산크타 믹사파라토 S2).

### 에기르(맹약) 부활은 공식 클라대로 — 쓰러질 때마다·쓰러진 차례로, 연합 방어에 쓰러진 채 든 구성원도 (upstream #882, 관리자 결정 2026-11-13)

- 규칙(`bonds/nation/egir.js installEgir`): 에기르 부활 단계(`max_free_respawn_cnt` 3; 기본 시즌 5명, 규정 6명)가 켜진 플레이어의 구성원이 쓰러지면 횟수가 남는 한 **그 자리에서 곧바로**
  무료 재배치된다(가득 찬 HP, SP 처음값). 같은 구성원도 부활한 뒤 다시 쓰러지면 횟수가 남는 한 또 부활한다. 전투 시작 삼키기로 쓰러진 구성원도 **쓰러진 차례**로 바로 횟수를 쓰고
  (남은 삼키기 표식은 취소), 불굴(맹약, 우선순위 10)은 에기르(11)가 이미 세운 구성원에는 굴리지 않는다. 쓰러지지 않은 구성원은 횟수를 안 쓰고, 자기 구원(키트·장비)이 막은 쓰러짐과
  자기 부활(M3 고치 갑옷·에르망가르드)이 받은 쓰러짐(`revivedBy`)도 안 쓴다(관리자 결정 2026-10-05 그대로).
  **철수(`'retreat'`)와 상인의 자동 철수(`'merchant'`)도 쓰러짐처럼 횟수를 쓰고** 곧바로 무료 재배치된다 — 수르트 재능(余烬)·니어 더 래디언트 나이트 S2·이네스 S3 첫 배치·
  토가와 사키코 S3의 Fever 끝·벨로네 S3 강제 철수가 그것이고, 본디 에기르가 아닌 그들이 구성원이 되는 길은 에기르 칼날(장비)+변형 구조체(장비, `giveBondId`)나 조화(맹약)다. 기습 착지 철수(`'raid'`)와
  【移动】은 쓰지 않는다(2026-11-25부터; 그 전에는 쓰러짐만 셈).
  연합 방어에 쓰러진 채 들어온 구성원(`carryState.down`, 강제 퇴장 `FORCED_EXIT`)은 모든 삼키기가 끝난 뒤 남은 횟수로 처음 배치 차례(왼쪽 열부터, 열 안에서 위부터)대로 곧바로 부활하고,
  횟수가 없으면 쓰러진 자리에서 재배치 시간을 센다. 그 강제 퇴장은 쓰러짐이 아니라 쓰러짐 효과(불굴·스펙터 등)·쓰러짐 수는 없다.
  전에는 구성원당 첫 쓰러짐 한 번(관리자 결정 2026-10-05, 문구 「首次被击倒时」), 삼키기 부활은 삼키기가 끝난 뒤 좌하→우상 위치 스캔(커뮤니티 제보 2026-10-07; 0.2.0 전에는 쓰러진 차례),
  쓰러진 채 들어온 구성원은 횟수를 안 씀이었다. upstream은 #882를 `ae8ed5eb0`에서 고쳤지만 그 구성원들을 위치 스캔에 섞는다.
- 규정 `_2`(정비 구역 소환, `installEgirAct3`)도 삼키기로 쓰러진 구성원을 쓰러진 차례로 바로 처리한다(카운터가 `ON_OWNER_FINISH`에서 오름). 그쪽 첫 쓰러짐 표시(`egir_first_finish_flag`)는
  `ON_BUFF_START`가 되돌리지 않는 캐릭터 공유 블랙보드라 구성원당 한 번 그대로이고, 강제 퇴장(`OTHER`)은 HP_ZERO·HP_ZERO_WITH_NO_SOURCE·FALLDOWN이 아니라 소환하지 않는다.
- 근거(공식 클라에서 확인): 맹약 효과 `bondeffect_egir`는 전역 버프 룬 `env_gbuff_new`이고 `add_times`가 없어 추가 횟수 제한이 없다(`GlobalBuff.OnInit`·`TryAddBuff`). `Unit.OnBorn` →
  `BattleController.RegisterUnit`이 배치(탄생)마다 모든 전역 버프를 붙이고, `act1autochess_bond_eff_egir`의 `ON_BUFF_START`가 `reborn_mask`를 0으로 덮어쓴다 — 버프는 끝날 때 모두
  지워지므로(`Entity.OnFinish`) 다음 배치의 새 버프에서 다시 0. `ON_OWNER_FINISH`는 `MOVE_LIKE_RESPAWN_SELF`만 거르고 `reborn_mask` 0·인원·편별 횟수(`free_respawn_cnt_a/b` <
  `max_free_respawn_cnt`)를 보고 횟수를 올린 뒤 다음 배치를 즉시·무료로(`CreateCardBuff` UNTIL_NEXT_SPAWN) — 횟수는 끝나는 그 순간 오른다. 연합 방어 시작은
  `MainGameInBattle._StartBattle`: 배치(`_Prebuilt`) → `_OnAutoChessModeChanged`(삼키기 표시) → `MainGameInHelpBattle.StartMainBattle`: 한 틱 뒤 `_ApplyChessStatus`가 이어받을 상태가 없는
  유닛을 `Entity.FinishWithNoReason`(끝난 이유 `OTHER`)로 끝내고 한 틱 뒤 자동 시전·배치가 시작된다. `Entity.OnFinish`는 끝난 이유와 상관없이 `ON_OWNER_FINISH`를 돌린다(죽음 이유가
  아니라 `ON_OWNER_KILLED`·쓰러짐 수는 없음). upstream #882가 든 공식 일본 서버 녹화(제3자): 앞 전투에서 쓰러진 스펙터·스카디가 연합 방어 시작에 부활.
- [추정·엔진: 클라는 부활한 카드를 자동 배치가 시작될 때 내놓는다(삼키기 뒤) — 우리는 곧바로 세우고 남은 표식만 취소해 결과가 같게 둠; 삼키기 피해(`[eat_mark]` `ON_BUFF_LATE_ENABLE`)가
  강제 퇴장 제거보다 먼저인 것은 코루틴 yield와 늦은 틱의 차례; 쓰러진 채 든 구성원끼리는 캐릭터 목록(`UnorderedArray`) 차례인데 삼키기로 빠진 유닛이 목록을 섞을 수 있어 배치 차례로 둠]
- 철수·편별 횟수의 근거(공식 클라에서 확인, 2026-11-25): 철수 노드 `Nodes.Withdraw`는 `Character.Withdraw`로 끝내는데 끝난 이유가 `_switchToDeadState`면 DEADLIKE_WITHDRAW(5),
  아니면 수동 WITHDRAW(4)·자동 SILENT_WITHDRAW(6)이다 — 템플릿 `ON_OWNER_FINISH`가 거르는 MOVE_LIKE_RESPAWN_SELF(11, 기습 착지 `AutoChessRebuildCharacterOnTile`·【移动】
  `MoveLikeRespawnSelf`)가 아니라 횟수를 쓴다. 이 철수를 쓰는 템플릿: `surtr_t_2[withdraw]`·`nearl2_s_2[withdraw]`·`ines_s_3[summon]`(`ON_OWNER_LOCATE`)·
  `oblvns_s_3[fever_undead]`·`swire2_tr`. 횟수 `free_respawn_cnt_a/b`는 버프 주인의 편(`AutoChessAssignTargetPlayerSideToBlackboard` → `player_side`)마다인데, 전투에 한 편 한 명뿐이다:
  `AutoChessBattleDataModel._AppendBattlePlayerRunes`가 플레이어마다 맹약 룬을 `GetBattlePlayerSide(rightMapPlayerIndex에 있나)`의 편으로 붙이고, `AutoChessDataCenter`의
  `LoadSelfBattlePlayer`(혼자, 오른쪽 없음)·`LoadHelpBattlePlayer`(연합 방어: 둘째 플레이어만 오른쪽)·`LoadBossBattlePlayer`(보스 조마다 둘째만 오른쪽)가 그 표를 채운다 — 그래서
  플레이어마다 세는 우리와 같다.
- 테스트 `test/content/bonds_core.test.js` 「阿戈尔 5: in the fight…」·「阿戈尔 5: a 撤退 takes a slot like a knock-out…」·「…the battle-start devour's knock-outs take the slots at once, in knock-out order…」·「…the slots the devour leaves…」·
  「阿戈尔 5 slots in 联防…」, `feedback4-egir-unite.test.js` 「联防: a member a teammate's devour knocks out…」, `feedback3-egir-down.test.js`, `bonds_act3.test.js` 「阿戈尔 6 (_2): the devour's
  knock-outs call at once…」, `test/match/unitedown.test.js` 「…a 阿戈尔 member entering down…(upstream #882)」(실제 판 경로).

## upstream 0.3.4 개발분 대조 이식 — 매치·서버 (2026-11-07)

upstream 개발 브랜치의 매치·서버 버그 수정 둘(이식 묶음 D). 둘 다 손 이식이고 새 시험이 수정 전 코드에서 실패하는 것을 확인했다. golden은 그대로.

### 전략 선택 전에 나간 자리는 LP 0 그대로 (upstream `78f1e0ec`)

- 규칙: 브리핑(`INFO_CHECK`)에서 나간 자리(중도 퇴장 = 탈락, LP 0, `_quit`)의 차례에 기본 전략이 정해져도 그 전략의 시작 LP를 받지 않는다(`phases.js _applyBand`·
  `finishBandDraft`: 살아 있는 자리만). 팀 목록(`m.public`)과 결과에도 0. 판 점검(`audit.js` 'bands')도 나간 자리의 0을 기대한다. 전에는 「나감」 상태로 시작 LP가 다시 보였다.
  나간 자리의 기본 전략은 지금처럼 와파린(전략)이다(upstream `6dc796d1`의 AI 선택은 받지 않음, 관리자 결정 2026-11-07).
- 근거: 중도 퇴장 규칙(탈락, 목표 HP 0 — PRTS 卫戍协议/帮助), upstream 판단.
- 테스트 `test/match/connection.test.js` 「onLeave: a seat gone before the strategy draft keeps 0 LP…」.

### 판이 끝날 때 끊겨 있던 사람은 방이 사라져도 다시 들어오면 결과를 받는다 (upstream PR #912, upstream에 아직 병합 전)

- 규칙: 판이 끝날 때 연결이 끊긴 자리(나가지 않음)의 결과 프레임(마지막 `m.public`·`m.result`)을 그 세션에도 남긴다(`lobby.js onMatchEnd` → `session.pendingResult`).
  다시 들어오면(`onHello`) 방이 없으면 바로, 방이 있어도 방이 더는 그 사람에게 결과를 다시 보내지 않으면(리플레이가 없거나 그 사람 몫이 끝남) `room.state` 뒤에 보낸다 — 방이
  리플레이를 갖고 있으면 지금처럼 그쪽이 보내고 남긴 것은 버려 두 번 오지 않는다. 전에는 마지막 사람이 끊긴 채 끝나면 방이 바로 사라지면서(`empty`, 닫힘 알림 없음) 리플레이도
  사라져, 돌아온 사람이 멈춘 판 화면에 세션이 끝날 때까지 머물렀다.
- 테스트 `test/lobby.test.js` 「the last human away when the match ends still gets its m.result after the room is disposed」(PR의 시험), 같은 묶음의 리플레이 순서 시험들(방이 있을 때 한 번).

## 오퍼레이터 스킬 발동 시점 묶음 B (2026-10-29)

오퍼레이터 스킬이 언제 켜지는지의 남은 추정 가운데 오퍼레이터별 작은 것들. 모두 공식 클라에서 확인(프리팹·버프 템플릿·자동 조작 코드).

- **B1 사리아 S1 「응급처치」(`skchr_demkni_1`)**: 스킬 범위에 HP ≤ 절반인 치료 가능한 아군이 생기면 다음 찾기(3틱마다)에 시전해 SP를 쓰고, 그녀의 **다음 공격**이
  그 아군 치료가 된다(전에는 공격하는 순간에 시전 — SP 시점이 공격 한 번 안쪽으로 달랐다). 기다리는 동안 그 조건이 깨지면(아군이 절반 위로 회복) 시전은
  사라지고 **SP는 돌려받지 않는다**(전에는 돌려받음). 휘두르던 일반 공격 중에 시전되면 그 휘두름은 일반 공격으로 끝나고 치료는 다음 공격. 2충전(정예)의
  두 번째 충전은 앞 치료가 나갈 때까지 쓰지 않는다(그대로). 근거: 프리팹 `skchr_demkni_1` — `ReplacementSkill` 꼴(`_cancelIfSearchTargetFailed` 1,
  `_recoverSpIfTargetDead` 1), 트리거 선택기 아군·`_maxHpRatio` 0.5(같음 포함). `NextAttackOrCombatSkill.DoTick`(AUTO: SP와 트리거 탐색만 보고
  `UseSkill`), `ReplacementSkill.TryHookSearchTarget`(탐색 실패면 대체 해제, SP 반환 없음), `OnCastFinish`(전딜 중 대상 사망만 SP 반환 — `ai.js
  dropNextAttack`). 구현 `skills.js _replaceTick`·`hookSearch`(대체 해제는 공격이 준비된 때), `ai.js allyStrike`(시전 전에 시작한 휘두름). 테스트 `test/content/heal-triggers-023.test.js`,
  `kits_alt_t5.test.js` 「号角 S1 / 塞雷娅 S1」, `test/sim/playtest6-skills.test.js` 「#16」.
- **B2 '염의 가호'(炎 맹약 소환물) 「祛恶之焰」(공식 한국어 이름 없음)**: 쿨다운은 채널이 끝난 뒤부터 다시 돈다 — 지금 구현과 같고 추정 표시만 근거로 바꿈. 근거: 적 프리팹
  `enemy_9012_acloon` `Modes/2/Body/Skills/Skill_2` = `EnemySkill`(`_resetMainAbilityCdWhenCastEnd` 0) + `RangedAttack` 능력
  (`_waitForProjectileInvalid` 1, `projectile_enemy_acloon_line`): `RangedAttack.OnWaitForPostDelay`가 투사체가 살아 있는 동안 시전을 이어 가고,
  `EnemySkill.OnTick`은 시전 중엔 쿨을 안 돌리며 `_OnCastFinish`가 쿨을 처음부터 다시(`content/tokens.js` 炎佑 머리 주석).
- **B3 스펙터 디 언체인드·카제마루의 替身 전환**: 전환(替身으로·본체로 둘 다)이 시작될 때 **SP를 비운다**. 替身 동안은 SP가 안 차므로(阻回) 어떤 발동
  규칙으로도 스킬이 안 켜진다 — 「替身 동안 S1 技能范围도 시전 안 함」 추정이 이것으로 정해짐. 전에는 SP가 그대로 남아, 본체로 돌아오자마자
  켜질 수 있었다. 근거: 버프 템플릿 `ghost2_switchbegin`·`kazema_switchbegin` ON_BUFF_START = ClearAllBuffs + InterruptCharacterSkill +
  **ClearCharacterSp**, 替身 모드 `ghost2_standin[switch]` abnormalFlags SP_RECOVER_STOPPED. 구현 `professions.js installDollkeeper startSwitch`.
  예외 없음: 스펙터 디 언체인드는 본체로 돌아온 뒤(`ghost2_switchend`) `switch_recover_sp`로 SP를 받지만, 그 양(`ghost2_e_t_10` `sp`)은 X 모듈
  (`uniequip_002_ghost2`) 2·3단계 재능의 8/15뿐이고 이 모드 정예는 1단계(`equipLevel` 1)라 0.
  테스트 `test/sim/feedback2-doll.test.js` A·D.
- **B4 토가와 사키코 S2 「满月的舞会」(공식 한국어 이름 없음)**: 공식은 자동 조작이 한 번만 켠다(피아노 → 오르간 뒤 그대로) — 확인했으나 **아직 안 바꿈**, `diy.md` 「사키코 S2」.
- **B5 프라마닉스 더 프레리타 S1**: 키트의 `trigger: 'DEFAULT'` 강제와 옛 추정 주석을 지우고 데이터의 SEARCH를 쓴다(2026-10-11부터 엔진 SEARCH =
  초기 공격 범위의 적, S1은 `rangeId`가 없어 DEFAULT와 같은 검사 — 동작 같음).
- golden(B1·B3): `roster` roster-004(카제마루)·014·033·034·043·048(사리아·스펙터 디 언체인드), `matches` 11개(봇 편성).

## 오퍼레이터 스킬 발동 시점 묶음 C (2026-10-29)

묶음 B 다음, §11에 있던 것 가운데 둘. 모두 공식 클라에서 확인(버프 템플릿·스킬 프리팹·자동 조작·능력 코드).

- **C1 텍사스 디 오메르토사(`char_1028_texas2`) 재능 「텍사스 전통」(德克萨斯传统) 재시전** (`op-texas2.js`): 배치마다 첫 처치에서
  `texas2_recast_already`(배치당 한 번)와 검사 버프 `texas2_t_1[recast_after_born]`(INFINITY, 0.03 s 간격)이 생긴다. 검사 버프는 첫 트리거(처치 순간이 아니라
  그 버프의 첫 틱, `Buff.OnTick`)에서 `AlwaysNext`로 **늘 끝나고**, 그때 주인에게 `texas2_recast_not_valid`가 없을 때만 스킬을 재시전 대기로 둔다
  (`SetMultiAppearSkillPendingToCast`). 금지 버프는 S2 `Damage`·S3 `AppearSwordRain` 능력이 시전 동안 붙인다(`BuffDuringCasting`, `OnCastFinish`에 끝 표시 →
  `ContainsBuff`가 안 셈). 두 능력의 시전은 `_timeMode` 2·`_cooldown` 1·`_animKey` 없음 → 1 s(후딜 `EasyToStartAbility.get_postDelay` 포함) →
  **배치 뒤 1 s 안의 첫 처치(배치 폭발·등장 두 타 포함)는 재시전도 전체 회복도 없이 쓰인다.** 대기 재시전은 `MultiAppearSkill.OnTick`이 주인이 스킬을 쓸 수
  있을 때(`ownerCanUseSkill` — 기절이면 기다림) 지금 스킬을 끝내고 다시 쓰며, 전체 회복은 그 재시전의 시작에서 난다(`texas2_t_1[conditional_atk]` ON_SKILL_START,
  `texas2_recast_already`가 있으면 `HealViaMaxHpRatio`). 구현: 창 `BURST_CAST` 1 s, 재시전은 처치 다음 틱부터 `canAct`일 때, 회복도 그때. 전에는 처치 순간 회복하고
  같은 틱에 재시전했으며, 배치 폭발 처치도 재시전(동기 재진입)했다. S1(배치 폭발 없음)은 언제나 재시전. 최상위 `texas2_recast_not_valid`(템플릿
  `texas2_inturrput` = 공격 끊기)는 LIMITED, 버프 블랙보드 `_duration` 0.1 → 0.1 s(1 s 창 안). 테스트 `kits_t4.test.js`·`kits_alt_t4.test.js`
  「缄默德克萨斯」.
  - 같은 근거로 S2·S3 시전 시각도 클라대로(관리자 결정 2026-10-29 「공식대로 맞춰」): S3 첫 검우·지속, S2 폭발·지속의
    지금 값(2026-12-25 `1Frame` 두 프레임 포함)은 위 「缄默德克萨斯 S3 剑雨滂沱」.
- **C3 외근 의료(外勤医疗, 전략) 맵 캐릭터 Touch 「간절함의 복음」(恳切福音)**: 발동 = 데이터의 DEFAULT, 스킬 rangeId 5-2 상자 안의 **적**(선발 대타 Touch와
  같음). 근거: 자동 조작 `_TryTriggerAvailableSkills`가 `unitManager.characters` 전부(맵 캐릭터 포함)를 돌고, 카드가 없는 캐릭터의 형은
  `_GetAutoChessSkillTriggerType`이 act2autochess `skillTriggerDataList`에서 찾는데 Touch(의료·의사, `char_613_acmedc`)는 항목이 없어 DEFAULT. 전에는 키트가
  `ACTIVE_RANGE`(5-2 안의 부상 아군, upstream GitHub #260 / PR #278)로 덮어썼다. 구현 `content/tokens.js touchKit`. 테스트 `test/content/tokens_devices.test.js`
  「外勤医疗 Touch」.
- **Touch 「간절함의 복음」의 추가 치료**(2026-12-24, 공식 클라에서 확인 — 대역 Touch와 「외근 의료」 전략의 지도 캐릭터 Touch(`char_613_acmedc`) 공통): 추가 치료는
  주 치료에 딸린 값이 아니라 S3 모드에 붙은 별도 능력 `AdditionalHeal`(`AnimatedActionToTargetAbility`, `_timeMode` SPECIFIED·쿨다운 0)이다. S3의 치료
  (`RangedHeal`)는 닿은 대상마다 버프 `acmedc_s_3[heal_trigger]`를 걸고, 그 버프가 시작하면서(`Nodes.TriggerAbilityUseSelectorMergeBB`) 이 능력을 부른다.
  - **치료가 닿을 때마다** 부른다(행동마다 한 번이 아니라 대상 둘 각각). 능력은 S3 모드의 것이라 스킬이 끝난 뒤 닿은 치료는 부르지 못하고, 능력이 시전 중이면
    (`Ability.isReady`) 그 요청은 버려진다 — 같은 틱에 닿은 둘째 치료에는 추가 치료가 없다.
  - **요청 대상**: 치료가 닿은 유닛 자리의 십자 5칸(`x-5`)에서 HP 비율이 가장 낮은 유닛(HP가 찬 유닛도, `_postFilter` HP_RATIO_ASC). Touch 자신은 빠지고
    (`_excludeOwner`), 孤立(아군 선택 불가)인 유닛도 고른다(`_ignoreAllyTargetFree`). 선택기의 `_excludeAbnormalFlag` 값은 `_excludeSomeAbnormalFlags`가 꺼져
    있어 쓰이지 않는다. 노드는 선택기가 찾은 유닛마다 시전을 걸지만 첫 시전이 시작되면 능력이 시전 중이라 나머지는 버려진다.
  - **실제로 치료받는 유닛**: 능력은 시전을 시작하며 대상을 다시 고른다 — `_selectTargetSource` FROM_OWNER라 **Touch 자리**의 십자에서 같은 선택기로
    (`AbilityStandard.UpdateTargets`), 최대 `attack@max_target`명(2 — 일반 능력도 모드의 공격 블랙보드를 받는다). 요청 대상이 그 안에 없으면 마지막 것 대신
    들어간다(`_alwaysIncludeTarget`). 그래서 Touch 옆(상하좌우)에 아군이 있으면 그중 HP 비율이 가장 낮은 하나도 추가 치료를 받고, 옆에 아무도 없으면 요청 대상만
    받는다(PRTS 「额外治疗一次目标或目标相邻1个友方单位」는 뒤 경우).
  - **양**: 받는 유닛마다 버프 `acmedc_s_3[heal]`의 `Nodes.AdvancedApplyHeal` — 그 순간 Touch의 공격력 × `addition_heal_scale`(0.3). `_healScaleKey`
    `heal_scale`은 이 버프의 블랙보드에 없다(공격 블랙보드에는 `attack@` 키만 온다 — `GenerateBlackboardWithPrefix`)라 1이다. 추가 치료도 Touch의 치료이므로 받는
    유닛이 HP 절반 아래면 ×`heal_scale`이 붙고(PRTS 备注) 「攫升」의 SP를 준다.
  - [추정·엔진] 추가 치료는 요청 한 틱 뒤에 들어가고 그때까지 능력이 시전 중이다 — 시전은 공격 시간 0초를 기다리며 적어도 한 프레임이 걸리는데, 정확한 프레임 수는
    전투 코루틴이 도는 차례에 달려 있다(엔진 내부). [추정·엔진] HP 비율이 같으면 치료가 닿은 유닛, 그다음 전투의 아군 순서 — 공식은 후보를 정렬하며 같은 값의 차례는
    정렬 구현에 달려 있다(엔진 내부).
  - 전에는 행동마다 한 번, 첫 대상이 닿을 때 그 대상과 이웃 가운데 한 명(Touch 포함, 孤立 제외)을 같은 틱에 치료했다. 구현 `server/sim/content/tokens.js
    touchGospel`의 `onHit`. 재발 방지: `test/content/standin_acmedc.test.js` 「S3 extra heal is an ability of its own」.


## 오퍼레이터 시점·차례 묶음 B (2026-10-31)

남은 일 묶음 B의 줄들. 모두 공식 클라에서 확인(버프 템플릿 `buff_template_data`·스킬·투사체 프리팹·액션 노드·투사체 동작). 첫 공격 OnEnter 판정은 위
「일반 공격 타이밍」.

- **우타게(宴, `char_337_utage`) S2 「낙지참·파문」(落地斩·破门) `respawn_time 1`**: 스킬 프리팹의 상시 버프 `utage_s_2[respawn]`은 속성 수정 하나 —
  `RESPAWN_TIME`, 식 칸 `FINAL_SCALER`, 값은 블랙보드에서(`loadFromBlackboard`: 블랙보드[속성 이름] = `respawn_time`). 최종 배율 × 1이라 재배치 시간은
  그대로다(본편 skill_table도 10레벨 모두 1, 설명에 재배치 문구 없음). 그래서 키트에 넣지 않는다 — 구현 없음이 공식과 같다. 코드 변경 없음.
- **티피(蒂比, `char_4191_tippi`) 재능 「촬영장 업무 지침」(片场工作指南)** (`op-tippi.js`): 공식 그래프 `tippi_t` / `tippi_t[timer]` /
  `tippi_t[evade]`대로.
  - `tippi_t`가 버프 시작(배치)에 타이머를 만든다. 타이머는 1초마다 `tippi_t[stack]` +1, `stack_time` 이상이면 `tippi_t[evade]`(이펙트 `tippi_buff_01`)를
    만들고 스택·자기를 끝낸다 → **배치 뒤 `stack_time` 초에 준비**(전: 배치 즉시 준비).
  - `tippi_t` ON_TAKE_DAMAGE: 타이머·스택을 끝내고, `[evade]`가 없을 때만 다시 시작 → 준비 전에는 피해마다 처음부터.
  - `tippi_t[evade]` ON_TAKE_DAMAGE: `FilterDamageModifer`(취소된 피해 거름) → `Evade`(물리·법술, 블랙보드 `prob`) → `tippi_t` 다시 시작 → 자기 끝.
    `Nodes.Evade`는 취소된 피해·물리/법술 밖의 피해·확률 실패면 실패하고, 동작 목록은 앞 노드가 실패하면 멈춘다 → **준비된 동안 순수 피해, S2가 먼저
    피한 피해(이미 취소), 확률에 진 피해에는 준비가 남고 타이머도 다시 안 돎**(전: 어떤 피해든 준비를 썼다).
  - 이동 재배치(`moveRedeploy`)도 배치 이벤트라 타이머가 다시 시작한다(공식 이동 = 퇴각 + 배치).
  - 테스트 `kits_t1t2.test.js` 「2_13 蒂比」(배치 직후·`stack_time` 전 미준비, 뒤 준비, 순수 피해에 남음, 첫 공격 회피·둘째 명중, S2 회피에 남음),
    `test/sim/stack-buff-fx-events.test.js` 「蒂比 T」. 골든: roster-004·006, 매치 coop3-ABYSS-5·coop8-HARD-3·coop2-NORMAL-1-coverage-standins·
    coop2-NORMAL-1-unowned-roster.
- **오퍼레이터 투사체 — 로즈몬티스(迷迭香) S2·산탈라(寒檀) S2가 닿는 때** (2026-10-31, 관리자 요청으로 확인): 투사체 프리팹 원본 값 + 공식 클라의
  `AttachToTarget.OnInit`·`OnTick`·`DoCheckReachedInternal`, `BasicMovement.CheckReached`·`DoCheckReachedInternal`, `Projectile.OnTick`·`EnsureLifeTime`·`StopMe`·
  `OnProjectileStop`.
  - `OnInit`이 대상 자리에 둔다. `_checkReached`일 때만 `OnTick`이 닿음을 본다(거리 0.1 안 → 첫 틱에 닿음), 닿은 뒤 `_delayAfterReached`면 남은 수명 =
    `_delayTime`(블랙보드 `projectile_delay_time`이 덮음) + 그만큼 뒤 멈춤. `_checkReached` 0이면 이동이 닿게 하지 않고, LIMITED 수명이 끝나 멈출 때
    `_alwaysReachInTheEnd`면 그때 닿는다. 명중 동작이 `_onlyCheckHitWhenStop`이면 멈출 때, `_onlyCheckHitWhenReachTarget`이면 닿을 때 친다.
  - 로즈몬티스 S2 `projectile_chr_rosmon_s2`: `_checkReached` 0·수명 1.2 s·`_alwaysReachInTheEnd` → **공격 1.2 s 뒤 명중**(기절 `rosmon_s2_stun_equip`도 그때).
    여진 `projectile_chr_rosmon_s2_after_shock`도 같은 1.2 s, 공격 능력 `_additionalTimes` 3·`_triggerDelta` 0.15 → 여진은 0.15 s 간격(모든 모드가 0.15 —
    전: 0.3 s). 스킬이 끝나기 전에 쏜 공격은 끝난 뒤 닿아도 S2 모양(확산 1.5·여진 3·기절 확률)을 지닌다(투사체가 제 명중 동작을 가짐): 늦게 닿는 샷은 쏠 때의
    프로필을 복사하고(`ai.js`), 기절은 스킬 동안 쏜 공격 id·여진 태그로 고른다(키트).
  - 산탈라 S2 `projectile_chr_sntlla_s2`: `_checkReached` 1·`_delayAfterReached`·`_delayTime` 0.6·명중은 멈출 때 → **고드름 표시 0.6 s 뒤 명중**(전: 근거 없이 고른 0.3 s;
    스킬 블랙보드에 `projectile_delay_time` 없음).
  - 데이터: 추출기 `attach_land` → `shot.land`(`docs/DATA.md`), 시뮬은 그 값을 차례 수 `turns`로 읽음(2026-12-11, 위 「투사체가 닿고 멈추는 때」). 다른 오퍼레이터의 ATTACH 샷은 모두 즉시(해당 없음).
    적 투사체 기록에도 `land`가 붙지만 적 경로는 읽지 않는다. 테스트 `kits_t6.test.js` 「迷迭香 S2 (client projectile_chr_rosmon_s2 …)」, `kits_t5.test.js`
    「寒檀 S2: ice spikes …」.
- **대상이 먼저 죽은 즉시 AttachToTarget 샷 — 블레이즈 디 이그나이팅 스파크(烛煌) S3·위셔델(维什戴尔) S2** (2026-10-31, 관리자 제보 「이격 블레이즈 S3가
  발사된 후 목표 적이 죽으면 타격 이펙트가 안 나옴」): 늦게 닿는 샷은 닿을 때 대상이 죽었거나 숨었으면 통째로 버려졌다(피해·확산·이펙트 모두 없음).
  - 공식(투사체 프리팹 원본 값 + 공식 클라에서 확인): `projectile_chr_blaze2_s3`·`projectile_chr_wisdel_s2`는 `_stopIfTargetDead` 0·`_stopIfTargetDisappeared` 0 —
    대상이 죽어도 멈추지 않고, `_keepUpdate`·`_followTarget` 0이라 쏠 때 놓인 자리에 남는다. 멈출 때 충돌체(`_rangeToLoad`) 안 적을 친다(`HitBehaviour`
    `_onlyCheckHitWhenStop`). 주 대상은 `_alwaysHitTraceTargetInTheEnd`로 따로 치지만 `Projectile._DealHitTraceTarget`이 `ValidAndAlive`일 때만 → 죽은 대상은 빠진다.
  - 고친 것(`ai.js`, 처음 23d7a6a05): 즉시 ATTACH 샷이고 확산이 있으면, 닿을 때 대상이 없으면 **쏜 순간의 대상 자리**에서 대상 없이 `resolveHit`(확산·키트의
    `onHit`/`afterHit`). 산탈라 S2는 키트가 칸에 떨어뜨려 대상과 무관.
- **늦게 닿는 ATTACH 샷의 충돌체는 쏜 자리에 — 로즈몬티스(迷迭香) S2 포함** (2026-10-31, 위 절의 남은 확인 둘, 관리자 승인):
  - 공식(프리팹 원본 값 + 공식 클라에서 확인): `projectile_chr_rosmon_s2`도 `_stopIfTargetDead` 0·`_attachToMountPoint` 1·`_keepUpdate` 0(쏠 때 대상의 마운트 점에
    한 번 놓임)이고, 닿을 때 `HitBehaviour.OnProjectileReached`(`_onlyCheckHitWhenReachTarget`)가 자기 충돌체(`GetComponentsInChildren<Collider2D>` →
    `Box2dPhysicsUtil.FindTargets`) 안 적을 친다 — 대상 생사를 보지 않는다. 충돌체는 루트의 `CircleCollider2D`: 烛煌 S3 1.7·위셔델 S2 0.9·로즈몬티스 S2 1.5
    (우리 확산 반경과 같음). 여진은 `_castToFirstRoundTargetLocationsAtProjectileBirth` 1이라 첫 샷 대상의 자리로 나간다. `_alwaysHitTraceTargetInTheEnd`·
    `…WhenReached`가 있는 것(烛煌 S3)만 주 대상을 충돌체 밖에서도 친다(살아 있을 때) — 로즈몬티스·위셔델은 대상이 충돌체를 벗어나면 못 맞힌다.
  - 고친 것: 추출기 `enemy_projectiles.py`가 ATTACH 투사체에 `trace` 1(위 두 필드)을 적고(`local-op-projectiles.json` → `shot.trace`, `simdata.js normOpShot`),
    `ai.js`는 확산 있는 ATTACH 샷을 **언제나 쏜 자리 중심**으로 친다(`resolveHit` `info.spot`): 대상은 살아 있고 `trace`이거나 그 자리 확산 안일 때만 주 대상,
    아니면 대상 없이(즉시·아님 구분 없음 — 23d7a6a05의 `instant` 조건은 뺌).
  - 화면: 烛煌 S3 타격 불길은 쏘는 순간 대상에 생긴다(대상이 그 뒤 죽어도 남) — rules/fx.md 「쏠 때 트는 타격 이펙트」. 투사체의 `_onlyPlayHitEffectOnTraceTarget`은
    `EffectBehaviour.OnHitTarget`에서 투사체 자기 `_effectsWhenHit`(이 샷은 비어 있음)만 거른다 — 2026-10-22 「텍스처 반복 방식」의 「주 대상만」 근거가 아님.
  - 테스트 `test/sim/attach-shot-dead-target.test.js`(로즈몬티스 대상 사망, 대상이 떠났을 때 烛煌은 맞히고 로즈몬티스는 못 맞힘). 골든: roster-013·017·018,
    boss-boss_3-solo, unite-2, 매치 coop4-FUNNY-6·coop8-HARD-3·coop2-ABYSS-10-boosted·coop2-NORMAL-14-standins, diy-001·002 (fx-events는 그 판들의 변화만).

## 버프 그래프 노드 본문 (2026-10-31)

남은 일 묶음 가·나: 버프 그래프 노드·카드 버프가 하는 일을 공식 클라에서 확인. 가(저항 대상)는 위 「저항 대상」.

- **`ModifySp` `_modifyByRatio`** (기습(突袭) `modify_sp[ratio]`): 더하는 SP = `RoundToInt(최대 SP × 블랙보드[_spString](없으면 _modifyRatio))`, SP 수정치로
  **더한다**(설정이 아님; `_modifyByRatioBasedOnCurSP`면 지금 SP 기준, `_isMinis`면 뺌). 스킬 경로(`sp` 1.0)는 가득 참 — 시뮬 `raidJump` `fullSp`와 같음.
  10초 무공격 경로는 뛰기 전 비율(`AssignCurSpToBB`)을 새 캐릭터의 초기 SP 위에 더해 SP 유지(PRTS 「保留技力」) — 시뮬 `keepSp`(2026-11-25부터 초기 SP 위에 더함, 위 「卫戍协议 버프 그래프·공식 클라 맞춤」 기습).
- **`CheckDistance`**: 두 대상의 맵 위치 사이 유클리드 거리, `d² ≤ r²`면 참(경계 포함; `_checkCertainPosition`이면 블랙보드 행·열과 맨해튼 거리).
  정밀 조준경(精准狙击镜, `act1autochess_acarm063_buff`)은 `CheckDistance radius 3` → `IfNot` → `DamageScale`이라 **정확히 3칸인 적은 보너스 없음**,
  3칸 넘는 적만 ×`damage_scale`(설명은 「3格及以上」). 2026-10-31부터 시뮬도 `> radius`(전: `≥ radius`). `items/effects/damage.js chess_item_3_02_e`.
- **`AutoChessAssignSameBondCharacterCntToBB`**: 주인과 같은 플레이어의, 전투 중인 캐릭터 말 가운데 맹약이 하나라도 겹치는 수(주인 포함). 주인에게
  맹약이 없으면 0. 신속 전투식량(迅捷作战粮, `act1autochess_acarm051_buff` ON_OWNER_LOCATE: SP = `sp_each_person` × 그 수)은 시뮬의 `each × (1 + 겹치는
  다른 오퍼레이터)`와 같고, **맹약 없는 오퍼레이터는 0**(전: `each`). `items/effects/resource.js chess_item_3_05_e`.
- **`AutoChessAssignGatheredAttributeToBlackboard`**: 필드의 모든 캐릭터(유닛 관리자 목록, 주인 플레이어로 거르지 않음) 가운데 `_filterByBondIds`가
  하나라도 겹치는 캐릭터의 속성 지금 값의 합 × 블랙보드[_scaleKey](없으면 `_scale`). 염의 가호(炎佑, 소환물 `enemy_9012_acloon`; `acloon_gather_attribute`, ON_BUFF_START, `scale_attribute`
  0.3, FINAL_ADDITION)는 **2인 필드에서 짝의 炎 오퍼레이터까지 더한다**(전: 부른 플레이어의 것만). `bonds/nation/yan.js installYan`.
- **카드 버프 재배치 시간 비율**(`Deck.Card.RuntimeRespawnTimeModifier`): 첫 단계에서 비율 아닌 값을 더하거나(덮어쓰기면 바꿈), 둘째 단계에서 비율
  수정치마다 재배치 시간 × `SharedUtils.ProcessFinalScaler(값)`(값 < 0이면 1 + 값). 엠퍼러(大帝) 「긴급 파견」(加急调派, `band16`) −0.5는 배치마다 ×0.5로
  **곱해 쌓인다** — 시뮬 0.5ⁿ과 같음, 코드 변경 없음.
- 테스트 `test/content/buff-node-items.test.js`.

## 진영 판정은 소속 태그 (2026-11-02)

오퍼레이터 재능·스킬의 「○○ 진영 오퍼레이터」(【拉特兰】干员, 卡西米尔干员 …)는 **맹약이 아니라 캐릭터의 소속 태그**로 판정한다(공식 클라에서 확인).

- 공식: 오퍼레이터 자신의 템플릿 `CheckCharacterGroupTag`, 프리팹 `FilterGroupTagTargetValidator`, 덱 선택기 `DeckSelector.filterTag`가 모두
  `BattleCharacterData.CheckGroupTag`로 거르고, 이것은 character_table의 `nationId`·`groupId`·`teamId`와 `subPower` 각 항목의 셋(텍사스:
  lungmen·penguin·siracusa)만 본다. 위수협의 기물 데이터는 일반 변환기로 만들어지고 태그를 더하는 룬도 위수협의 데이터에 없다 → 시즌이 맹약 구성을
  바꿔도 진영은 그대로다. 맹약 필터(`AutoChessFilterCharacterBondIds`)는 모드 자신의 템플릿(맹약 효과·장비·악단)만 쓴다.
- 해당 키트와 태그: 인사이더(`chess_char_1_01`)·이그제큐터 디 엑스 포에데레(`5_01`)·르무엔(`6_01`)·엑시아 더 뉴 커버넌트(`6_13`)·산크타
  믹사파라토(`4_01`) `laterano`, 티티(`5_02`) `sargon`·`minos`, 실버애쉬 더 레인프로스트(`5_14`)·노시스(`4_13`) `kjerag`, 무에나(`5_19`)·니어 더
  래디언트 나이트(`6_17`, 소환물 「耀阳」의 추가 타격도)·플레임테일(`4_19`) `kazimierz`, 라플란드 더 데카덴차(`6_18`) `siracusa`. 전에는 앞의 다섯 6티어·1티어 키트가 맹약만,
  5티어 넷이 맹약 또는 국적, 4티어 셋이 국적만 봤다.
- 구현: 데이터 `powers`(`tools/build-data.mjs powersOf` — `chess.json`·`backups.json units`, 선발 기물은 `shared/standIn.js`로 같이 옴)와
  `server/sim/content/kits/shared/powers.js hasPower`. 선발 오퍼레이터의 핵심 맹약도 같은 `powers`로 고른다(`diy.operators[].powers`).
- 지금 시즌에서 바뀐 것: 티티 재능2(精力充沛)가 퍼퓨머(`chess_char_2_14`, 국적 로도스·복수 소속 미노스, 사르곤 맹약 없음)에게도 붙는다. 노시스 재능2는
  해럴드(`chess_char_2_05`, 복수 소속 쉐라그), 플레임테일 재능1은 데겐블레허(`chess_char_6_19`, 복수 소속 카시미어)에게도 — 전에 국적만 봐서
  빠졌다. 장비가 주는
  맹약(`unitBonds`)은 전에도 지금도 진영을 바꾸지 않는다(공식과 같음).
- 2026-11-06 손으로 쓴 명단을 같은 태그로 옮김: 심해 사냥꾼 `abyssal`(글래디아·스카디·스카디 더 커럽팅 하트 재능·울피아누스·스펙터 디 언체인드), 라인 생명 `rhine`(뮤엘시스), 우르수스 학생 자치단 `student`(지마 더 레이징 타이드 `op-headb2`), 로도스 `rhodes`(켈시 에스페란타 재능 2). 공식 클라에서 확인: `kalts2_t_2[hp_recover]`·`skadi2_t_2`·`mlyss_e_003_t` 템플릿의 `CheckCharacterGroupTag`, 글래디아·울피아누스 프리팹의 태그.
  - 바뀐 것: 켈시 에스페란타 재능 2의 로도스 배율이 국적만 보던 것에서 복수 소속까지 본다 — 지금 시즌에서 카제마루·프틸롭시스·니어 더 래디언트 나이트(기물)와 첸 더 던스트릭·위셔델(선발)이 새로 받는다. golden 코퍼스는 그대로다. 나머지 셋의 명단은 지금 데이터와 결과가 같고, 숨은 시즌 `next`에서는 안드레아나(`char_218_cuttle`)가 심해 사냥꾼으로 잡힌다.
- 테스트 `test/content/kit-factions.test.js`(데이터·도우미·하네스·실제 매치 경로).
## 탄약 스킬의 탄 더하기와 되돌리기 (2026-11-06)

공식 클라에서 확인: 템플릿 노드 `AmmoSkillCountModifier`의 두 길이 다르다.

- `_modifyMaxCount`(`SetMaxAdditionCount`): 최대 탄과 남은 탄이 함께 는다. 라테라노 맹약, 인사이더·르무엔·이그제큐터 디 엑스 포에데레 재능, 엑시아 더 뉴 커버넌트 S2. 모두 스킬 시작 때라 그 순간 남은 탄 = 최대 탄이고, 우리 `SkillRuntime.addAmmo`의 결과와 같다.
- `_recoverEventCount`(`AbilityEventCounter.RecoverEventCount`): 쏜 탄을 되돌린다. 최대 탄은 그대로, 쏜 탄보다 많이 돌려주지 않고, `_recoverSkipLimitCheck`가 아니면 한 발동에 합쳐 최대 탄까지(`get_recoverCountLimit`, 스킬 프리팹에 `_overrideRecoverCountLimit`을 켠 것 없음). `SkillRuntime.recoverAmmo`: 산크타 믹사파라토 S1·S3, 장비 `chess_item_4_08_e`, 이그제큐터 디 엑스 포에데레 S2(제한 무시), 블레이즈 디 이그나이팅 스파크 S3(제한 무시). 전에는 이 탄도 최대 탄을 넘어 쌓였다.
- 따로 넣지 않음, 결과가 같음(2026-11-07, 공식 클라에서 확인): 인사이더 `inside_t_1[active]`·이그제큐터 재능·엑시아 S2의 `_restoreMaxCount`는 버프가 끝날 때 그 버프 몫을 0으로 적는다(`SetMaxAdditionCount`). `CastSkillWithLimitTimes`는 스킬이 효과 중이면 바뀐 몫을 바로 쓰지 않으므로 도는 스킬의 탄은 줄지 않고, 다음 시전에는 그 몫이 없다. 우리 `addAmmo`는 시전 때 주는 쪽이 있을 때만 더하고 시전마다 새로 시작하니 같다.
- 테스트 `test/ammo-recover.test.js`.

## 치료 금지와 孤立 — 공식 플래그는 하나씩 (2026-11-07, 공식 클라에서 확인)

공식 이상 상태에 「치료 금지」는 `HEAL_FREE`(7) 하나다. 에스텔 S2의 「다른 오퍼레이터의 치료 대상이 되지 않는다」(`skchr_estell_2`의 `estell_s_1`, `abnormalFlags` 7)도 같은 플래그다. 그래서 엔진 `noHeal` 깃발을 둘로 나누지 않고 이렇게 맞췄다.

- 치료 대상 검사(`TargetOptions._VerifyAdvanced`): 목적이 치료이고 `ignoreHealFree`가 꺼져 있으면 `HEAL_FREE`를 거른다. `ignoreAllyTargetFree`가 꺼져 있으면 같은 쪽의 `ALLY_TARGET_FREE`(孤立)를 거른다.
- `queries.js injuredAlliesInKeys`: 孤立 아군도 거른다(전에는 골랐다). 자기 자신과 `healThrough`(켈시 에스페란타의 Mon3tr)는 예외.
- `damage.js heal`·`ai.js chainHealNext`: `ignoreHealFree`면 `noHeal` 깃발도 넘는다. Mon3tr(선발) 연쇄 튕김(`JUMP_OPTS`)이 치료 금지 아군을 고르고 치료한다. 프로필의 `noHeal`(수확자·불굴자·무사 특성)은 무엇도 못 넘는다.
- 팔라스(선발) 재능 2: `pallas_t_2`의 `CreateBuffInRange`는 `purposeMask` HEAL에 `ignoreHealFree` 꺼짐이라 앞칸의 치료 금지 아군을 고르지 않는다. PRTS 비고 「무시하는 것은 자신이 받은 치료 금지」와 같다(전에는 앞칸 아군도 치료했다). 자신은 치료한다 [추정·화면: 같은 선택기가 자신도 거를 코드인데 PRTS 비고는 자신이 치료된다고 한다. 비고대로 둠].
- 시험: `test/sim/combat.test.js` 孤立, `test/content/op_monstr.test.js` 튕김, `test/content/op_pallas.test.js`.
- **고무(鼓舞)는 孤立 아군도 받는다**(2026-12-06, 공식 클라에서 확인 — EN 프리팹): 시빌라이트 에테르나(`char_4134_cetsyr`) S2 `GeneralAbilities/Encourage`·S3 `Encourage`, 스카디 더 커럽팅 하트(`char_1012_skadi2`) S2·S3 `Aura`와 시본 소환물의 `sktok_skadi2_2`·`_3`은 `FilterBuffTargetValidator`에 `ignoreAllyTargetFree`가 있다. 스카디 재능 2 「捕食习性」(`skadi2_t_2`, 그녀와 시본의 `Talents/2`, 직업 마스크 639)도 같아 孤立 오퍼레이터를 센다. 그렇지 않은 것: 둘의 특성 치료 오라(`AuraHeal`·`HealAura`, `ignoreHealFree`만)와 그것을 타는 시빌라이트 S3 생명 고르기, 둘의 모듈 표식 오라(`cetsyr_e_002_tr[mark]`·`skadi2_e_002_tr[mark]`·`[token_mark]`, 639), 스카디 모듈 「新生代」의 피해 감소 오라. 엔진 `battle.alliesInGrid(unit, { ignoreAllyTargetFree })`로 고른다(전에는 둘 다 孤立을 걸렀다). 이 검사기들은 `_targetCategory` 1(DEFAULT)이라 분류 2(TRAP_OR_ITEM) 개체는 옵션과 상관없이 못 고른다 — 샴페인 폭탄(`token_10031_swire2_gdtrap`, 프리팹 `_category` 2)은 시뮬이 孤立로 대신 막아 왔고, 이제 데이터의 `trapCategory`로 이 길에서도 거른다. 소환물의 분류는 데이터로 읽는다(2026-12-07): 추출 `tools/local-extract/token_abnormal.py`가 프리팹 루트의 유닛 컴포넌트 클래스와 `_category`를 `root`로 적고, `tools/build-data.mjs tokenCategory`가 평생 분류 2인 소환물에 `trapCategory: true`를 넣으면 `Battle._setupUnit`이 엔진 깃발 `trapCategory`를 준다 — `Token`(`Trap`·`PropLikeStaticBlockToken` 포함)은 태어날 때의 `_category`를 그대로 쓰고(`Token.OnBorn`, 이 모드 템플릿에 `SwitchTokenCategory`로 바꾸는 소환물 없음), `RallyPoint`(늑대 무리·유동체·체리 3호·지휘 센터)는 `get_category`가 상태로 바뀐 값만 돌려주며(`SwitchRallyPointCategory`: 태어난 뒤 전환·전술 포인트는 분류 2, 싸우는 꼴은 1) `Character`·`Enemy` 루트는 분류 1(`Unit.get_category`), 모르는 클래스·값이면 생성이 멈춘다(공식 클라에서 확인). 분류 2를 데이터로 받는 소환물: 의료 드론·저주 인형·시본·샴페인 폭탄·헷갈리지 않는 방향·크롤러호 - 방호 유닛, 선발 소환물 적 방향(`cqbw_box`)·공학용 저수포·지난날의 잔상·'타자기'·스테인리스™ 멀티 플랫폼 둘(`ironmn_pile1`·`2`)·밤의 등불·본능의 부름·바둑돌(望)·결속(`demetr_dmtpos`)·전술 앵커(`kalts2_mtship`)·「이따 봐!」(`aglna2_agairp`), 규정 시즌 전자동 스타일러. 아군 선택기는 그 깃발을 거른다(2026-12-07): `Battle.allySelectable`(그것을 쓰는 `alliesFor`·`alliesInGrid`와 키트들)·치료 대상 고르기(`injuredAlliesInKeys`, 켈시의 `healThrough`도 못 넘음)·연쇄 치료 튕김(`ai.js chainHealNext`)이 분류 2 아군을 고르지 않는다 — 선택한 유닛 자신은 예외. 그래서 메딕·특성 치료 오라·버프 오라가 '타자기'·스테인리스™ 멀티 플랫폼 같은 분류 2 소환물을 더는 치료하거나 강화하지 않는다. 분류 2를 고르는 공식 선택기는 옵션 `trapCategory`로 넘는다: 이 모드에 있는 오퍼레이터·소환물 프리팹, 스킬·모듈·동적 능력 프리팹(EN·CN `charpack`·`battle/prefabs`·토큰 번들 전부)과 버프 템플릿(EN·CN)을 훑어 같은 편 선택기 중 `targetCategory`에 2가 든 것은 키트 14명의 것뿐이었다(공식 클라에서 확인) — 그중 키트가 공용 선택 함수로 고르는 것은 비나 빅토리아 재능 「诸王的叹息」(`siege2_t_1`, 3)뿐이라 그것만 `trapCategory`를 넘기고, 나머지(에벤홀츠 모듈·스테인리스 스킬 등 제 소환물만 고르는 것, 글래디아·패신저 등 `battle.allies()`를 바로 훑는 것)는 공용 함수를 거치지 않아 그대로다. 적 쪽과 칸도 분류 2를 고르지 않는다(2026-12-07): `targeting.js canTargetAlly`·`auraSelectable`(그것을 쓰는 `areaSelectable`)이 분류 2 아군을 거르고, `outOfCategory`로 피해·원소 손상·상태 이상·流失 길(`damage.js dealDamage`·`applyElement`, `Battle.applyStatus`·`loseHp`)이 같은 편 유닛이 아닌 것(적, 출처 없는 효과)에서 오는 것을 받지 않는다 — `ignoreSelect`(무시하는 선택 불가) 피해·적의 크레딧이 붙은 무출처 피해도. 칸은 프리팹 `_targetOptions`가 분류 1인 활성 오리지늄·늪·연막·심해(`devices.js terrainFor`의 `CATEGORY_ONE_TILES`)와 공격 선택기가 분류 1인 송풍기(`trap_013_blower`)·모래 폭풍(`trap_036_storm`)이 분류 2 아군에 닿지 않는다(공식 클라에서 확인 — EN 토큰 번들 프리팹); 염괴포 포탄(`projectile_trap_cnnon_*`·`trap_196_cnnon` 선택기)도 분류 1이라 `areaSelectable`로 거른다. 규정 가속·초원 칸은 분류를 안 읽어 그대로 둔다 [추정·CN: CN 전용 칸이라 분류 안 봄]. 그래서 의료 드론·저주 인형의 손 대역 `tokens.js holdUnhurt`(무적+禁疗)를 걷었다 — 비나 빅토리아 「诸王的叹息」이 이제 둘에도 닿는다 — 샴페인 폭탄의 `champagneHold`도 손 깃발 `trapCategory`를 빼고 데이터 값을 쓴다(대역 孤立 `isolated`도 아래 직접 훑기가 다 분류를 읽게 되어 걷었다). `RallyPoint` 소환물은 분류가 상태다(2026-12-07, 공식 클라에서 확인): 태어날 때 프리팹 `_category` 2이고 전환 시전의 `_preDelay` 뒤 `[reborn]` 버프의 `SwitchRallyPointCategory`가 칠판 `category` 1(노드는 칠판 값을 필드보다 먼저 읽는다)로 바꾸므로 늑대 무리·유동체(복제 포함)·체리 3호의 태어남 전환 상태(`tokens.js WOLF_BORN`·`op-mlyss.js MANIFOLD_BORN`·`op-mitm.js BORN`)가 깃발 `trapCategory`를 함께 단다. 지휘 센터(`token_10066_closur_ourbase`)는 공통 능력 패시브 `closur_passive`(칠판 없음, ON_BUFF_START에 `SwitchRallyPointCategory` DEFAULT → `RallyPointReborn`)가 태어나는 `Unit.OnBorn` 안에서 붙어 곧바로 분류 1이라 깃발이 없다; 전술 포인트 꼴(`[listener]` 분류 2)은 `alive` 거짓이라 이미 안 골린다. 아군을 바로 훑는 키트(`battle.allies()`·`alliesInRadius`·`allyUnits`·`unitsInGrid`)의 분류 1 선택기도 `allySelectable`을 거친다(2026-12-07): 루멘 S1 치유 비(`op-lumen.js`), 퀘르쿠스 재능 庇护(`op-quercu.js`), 사리아 S2·S3 치료(`op-demkni.js`), 스와이어 디 엘리건트 위트 S1 동전 치유 대상(`op-swire2.js`), 쏜즈 더 로드스타 S1 수호 구역 대상(`op-thorn2.js`, `ignoreAllyTargetFree`는 그대로) — 나머지 직접 훑기는 오퍼레이터만(`kind`·직업·소속 태그)이거나 제 소환물·버프를 찾는 것이라 분류 2 소환물이 걸리지 않거나, 이미 `allySelectable`을 거치거나, 분류 2가 든 선택기(위 14명: 비나 빅토리아 재능, 에벤홀츠 모듈의 잔상, 스카디 더 커럽팅 하트의 시본 오라, 늑대 무리·유동체 등 제 소환물)다. 모듈의 「주위에 다른 아군이 없을 때」(텍사스 디 오메르토사 `texas2`·머드락·대역 `char_615_acspec`)는 `AdjacentAllyToggleChecker`(검사 종류 ALL, `_professionMask` 639 — 공식 클라에서 확인, EN `[uc]equips.ab`)라 오퍼레이터만 센다 — 옆의 소환물·장치·걷는 아군은 조건을 깨지 않는다(`shared/tier4.js lonely`, 전에는 소환물도 셌다). 맹약·아이템 효과의 직접 훑기도 같다(2026-12-07): 규정 결집 맹약(`docShip`) 오라(`bonds/nation/doc.js alliesInRange` — 검사기 쪽 아군·분류 1·고급 옵션 없음이라 孤立 아군과 걷는 아군은 받고 분류 2는 못 받음)가 `allySelectable`(`ignoreAllyTargetFree`)을 거치고, 범용 키트(`content/generic.js`)의 「아군 생명 회복」 스킬이 범위에 다친 아군이 없을 때 1.5 안에서 고르는 대체 대상도 거친다. 나머지 맹약·아이템 훑기는 오퍼레이터만(`kind`·`isOp`·맹약 멤버) 또는 적 기록 아군(炎佑, 분류 1)만 본다. 분류 2가 든 맹약 전역 버프(규정 쉐라그 6 `act3autochess_bond_eff_kjerag_power`(2)·`act1autochess_bond_eff_kjerag[env]`·규정 사르곤 6 `…_sargon_power[tile_listener]`(3)·염국 6 `act1autochess_bond_eff_yan[spawn]`(2))는 템플릿이 먼저 `trap_ac_controller_mark`로 맵 컨트롤러만 남기고, 분류 3인 쉐라그 피해 배율 `act1autochess_bond_eff_kjerag`·규정 시라쿠사 `act3autochess_bond_eff_siracusa`는 `AutoChessFilterCharacterBondIds`(대상 자신의 맹약)로 맹약 오퍼레이터만 남긴다(공식 클라에서 확인 — CN `[uc]globalbuffs.ab` `GlobalBuff._options`·버프 템플릿) — 시뮬의 판 단위 설치·멤버 버프와 같아 고칠 것이 없다. 분류 검사는 모든 대상 검사에서 선택 불가 무시보다 먼저 돌고 칸 버프도 거친다(2026-12-07, 공식 클라에서 확인 — 의료 드론·저주 인형의 판정과 근거는 docs/rules/diy.md 「선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라」 수명 막대 불릿). 시험 `test/content/encourage-isolated.test.js`(고무가 시본을 거름, 실제 판 길), `test/content/bonds_act3.test.js` 「규정 聚合」(결집 오라가 '타자기'를 거름), `test/sim/trap-category-select.test.js`(선택 함수·메딕·연쇄 치료가 '타자기'를 거름, 루멘·퀘르쿠스·쏜즈 더 로드스타 키트의 직접 훑기가 거름, 텍사스 디 오메르토사 모듈은 옆 소환물을 안 셈, 범용 키트 아군 회복의 대체 대상이 거름, 「诸王的叹息」은 고름(의료 드론도), 적 공격·범위·무시 피해·상태·流失·활성 오리지늄이 '타자기'에 안 닿음, 늑대 무리 태어남 분류, 실제 판 길), 재발 방지: 원인 제거 — 추출(`token_abnormal.py` `root`) → `tokenCategory`; 선택은 `test/sim/trap-category-select.test.js`.
  - 스카디 모듈 「蜕化的残迹」(BAR-X)의 「오퍼레이터 2명 이상」은 그녀 범위의 표식 수 + 시본마다의 `token_mark` 수다: `token_mark`(시본마다 따로, `independentCharacterSource`)는 붙을 때 그 오퍼레이터에게 그녀의 표식이 없을 때만 하나 더하고, 끝날 때는 늘 하나 뺀다(`FinishBuffsById` decCnt 1). 전에는 그녀 범위만 셌다. 두 오라의 차례(2026-12-06, 공식 클라에서 확인): 오라는 주인의 틱마다 대상을 갱신하고(`AuraAbility.OnTick` → 들고 남 처리기), 주인들은 `instanceUid` 차례로 돈다(엔진 `deploySeq`, `battle/lifecycle.js _tickUnits`). 그래서 보통(그녀가 먼저 배치)은 그녀 표식이 먼저라 두 범위에 함께 든 오퍼레이터를 한 번 세고, 그녀보다 먼저 선 시본(그녀가 다시 배치됨)은 그녀의 지난 틱 표식으로 보고 그 오퍼레이터를 한 번 더 센다. 키트는 맥박마다 시본별로 `deploySeq`를 견주어 그녀 앞이면 지난 맥박의 표식으로 본다(전에는 늘 그녀가 먼저). 재발 방지: `test/content/encourage-isolated.test.js`(C).
  - 사일런스 더 패러디그매틱(`char_1031_slent2`) BLS-Y 보호막 오라(`slent2_equip_2_*_p2`)는 `ignoreHealFree`도 `ignoreAllyTargetFree`도 목적 마스크도 없다 — 목적 마스크가 0이면 `_VerifyAdvanced`가 치료 금지를 보지 않으므로 치료 금지 오퍼레이터도 받고, 孤立 오퍼레이터는 못 받는다(키트의 피해 직전 길이 孤立을 거르지 않았다 — 고침).
  - 재발 방지: `test/content/encourage-isolated.test.js`, `test/content/op_slent2_pick.test.js` 「BLS-Y stage 3 barrier: a 禁疗 operator…」.
- **소환물이 처음부터 가진 치료 금지·孤立은 소환물 프리팹에서 읽는다**(2026-11-20, 관리자 제보 「나이팅게일의 환영이 메딕 치료를 받음」): 공식 클라는 소환물 프리팹(`pkgrps/btl_pfb_tokens_*.ab`, 炎佑는 적 프리팹)의 버프 `abnormalFlags`로 준다 — 환영(`token_10003_cgbird_bird`)은 `Modes/Default/Passive`의 `bird_c_healfree` [7]. 전에는 PRTS 소환물 페이지에서 옮긴 손 표(`TOKEN_ABNORMAL`, 11개)였고 환영·공학용 저수포·전자동 스타일러·스테인리스™ 멀티 플랫폼·글룸핀서호 - 프로토타입·기동 방패·광란의 감옥·지휘 센터·재구성체·체리 3호·구조적 원리(CN)·魂灵之影(`token_10035_wisdel_wward`)·牵绊(`token_10065_demetr_dmtpos`)·“一会儿见！”(`token_10071_aglna2_agairp`, CN — 셋 다 공식 한국어 이름 없음)이 빠져 있었다.
  - 추출 `tools/local-extract/token_abnormal.py`(EN, 없는 것은 CN) → `tools/assets/local-token-abnormal.json` → `tools/build-data.mjs tokenAbnormal` → `tokens.json`·`backups.json` `abnormal`. 손 표는 지웠다.
  - 「처음부터」인 버프: 붙을 때 주인에게 거는 능력 — 선택기 없는 `PassiveBuffAbility`, `ON_ATTACHED`(0)에 조건 없이 도는 `BuffToOwner`(울피아누스의 从不混淆的方向). 붙는 때는 자리로 가른다: `CommonAbilities/…`·`Trait`는 늘, `Modes/<모드>/…`는 그 모드만이라 프리팹의 모든 모드에 같은 플래그가 있을 때만, `Talents/<k>`는 소환물 표의 재능(그 prefabKey) 이 모든 변형에서 열렸을 때만(일부만 열리면 생성이 멈춤), 수명이 정해진 버프는 그 템플릿이 유닛을 함께 끝낼 때(`…suicide…`: 「小自在」·기동 방패)만. 스킬·트리거·토글 등 다른 능력의 플래그는 `other`로 적고 읽지 않는다(재구성체 S3 모드, 뮤엘시스 유동체 Recharge 모드 등).
  - 플래그 7 `HEAL_FREE` → `healFree`, 15 `ALLY_TARGET_FREE` → `isolated`, 3 `BLOCK_FREE` → `blockFree`(엔진 `noBlock`: 버프가 저지 수를 줘도 아무도 막지 않음, 2026-12-04부터). 프리팹에 함께 있는 5 무적·6 불사·8·18·21·27은 `ABNORMAL_FLAGS`에 이유와 함께 이름만 있고 키트가 맡는다. 거기 없는 플래그나 표에 줄이 없는 소환물은 생성이 멈춘다.
  - 재발 방지: 원인 제거 — 소환물의 이상 상태를 추출기가 프리팹에서 읽고, 생성기가 모르는 플래그·줄 없는 소환물에서 멈춘다.
  - **규정의 걷는 아군도 적 프리팹에서 읽는다**(2026-12-04, 공식 클라에서 확인 — CN 적 프리팹): 「一个小节」(`enemy_9025_aclts`)·「一个乐部」(`enemy_9026_acltm`)·「不眠雪山」(`enemy_9024_acsgnt`, 셋 다 공식 한국어 이름 없음)은 셋 다 `CommonAbilities/Ability0`의 `heal_free` [7]을 늘 가진다 — 손으로 적힌 `bonds/walker.js`의 `abnormal: ['healFree']`와 같았다. 「不眠雪山」의 다른 둘은 형태 하나의 것이라 「모든 모드」 규칙이 거른다: 거인 형태(`Giant`)의 `block_free` [3]·설산 형태(`SnowyMountain`)의 `acsgnt[block-enemy]` [22] — 둘 다 `bonds/giant.js`가 형태마다 준다(위 「쉐라그 6명 설산 거인」). 추출기는 맹약 버프 템플릿(`act<n>autochess_bond_…`)의 `SummonEnemyWithRuntimeRoute._enemyKey`로 이 적들을 찾고(炎佑와 함께), 생성기가 그 적 기록에 `abnormal`을 적으며(`buildEnemies`, DATA.md), `walker.js`가 그 값을 쓴다. 손 목록은 지웠다.
  - 재발 방지: 원인 제거 — 걷는 아군의 이상 상태는 적 기록 `abnormal`(추출기가 프리팹에서 읽음)에서 온다. 줄이 빠지면 `test/content/bonds_act3.test.js`의 「一个小节」·「不眠雪山」 禁疗 확인이 실패한다(되돌려 봄).
- **소환물의 무적**(2026-12-04, 공식 클라에서 확인): 프리팹의 `held` 버프에 무적(5 `INVINCIBLE`)이 있는 소환물 14개를 하나씩 시뮬과 견줬다. 무적은 생성기가 읽지 않고 키트가 준다 — 늑대 무리(`token_10028_vigil_wolf`)·유동체(`token_10030_mlyss_wtrman`)·체리 3호(`token_10037_mitm_trshrb`)의 `…_state_1`도 `CommonAbilities` 패시브라 「늘」로 읽히지만, 실은 전환 시전이 끝내는 배치 처음 1초 상태다(그 셋은 위 「뮤엘시스 유동체」·「비질 늑대 무리」 판정대로 키트가 1초 준다). 생성기가 플래그 5를 `abnormal`로 주면 그 셋이 늘 무적이 된다.
  - 키트가 배치마다 계속 주는 것: 스카디의 시본(`token_10017_skadi2_dedant`, `holdInvincible` — 토큰 키트)·전자동 스타일러(`token_10018_robrta_mach`)·스테인리스™ 멀티 플랫폼(`token_10027_ironmn_pile1`·`2`, 재능 1 — 모든 변형에서 열림)·牵绊(`token_10065_demetr_dmtpos`)·战术锚点(`token_10068_kalts2_mtship`, 재능 1)·“一会儿见！”(`token_10071_aglna2_agairp`) — 공식 한국어 이름 없는 셋.
  - 모드 하나만의 것: 지휘 센터(`token_10066_closur_ourbase`)는 Recharge 모드(전술 포인트 형태) — 시뮬은 그때 전장 밖이다. 구조적 원리(`token_10069_mcnist_mcgraf`)는 Rush_Begin 모드(돌진) — 시뮬은 돌진 동안 철수시켜 둔다. 둘 다 아무것도 닿지 않아 같다. 재구성체(`token_10050_monstr_prosts`)의 S3 모드 무적(`other`)은 길잡이 형태로, 시뮬은 그 칸을 잡아 두기만 한다(`Battle.holdTile`).
  - **고침**: 헷갈리지 않는 방향(从不混淆的方向 `token_10039_ulpia_block`, `ulpia_block_passive` [5, 15])과 배달 좌표(`token_10056_angel2_target`, `token_angel2_inv` [3, 5])는 선택 불가만 있고 무적이 없었다 — 무시 선택 피해·생명 손실이 닿고 적 상태 이상도 걸렸다. 이제 `content/tokens.js holdInvincible`(`op-ulpia.js`의 표식, `tokens.js ulpiaMarker`, 배달 좌표의 `inert`). 배달 좌표의 저지 불가(3)는 아래 「소환물의 다른 상시 플래그」.
  - 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`)은 무적이 없다(3·7·8·15·21).
  - 재발 방지: `test/sim/token-invincible.test.js` — 프리팹이 무적을 가진 소환물마다 시뮬이 어디서 주는지 적은 목록과 추출 결과를 견주고(새 소환물이 오면 실패), 실제 경로로 두 표식의 무적을 본다.
- **소환물의 다른 상시 플래그**(2026-12-04, 공식 클라에서 확인): `held`의 저지 불가(3)·불사(6)·강제 무장 해제(18)·원소 피해 무시(21)를 소환물마다 시뮬과 견줬다.
  - 저지 불가(3): 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`, `Trait`)·재구성체(`token_10050_monstr_prosts`, `monstr[block_free]`)·배달 좌표(`token_10056_angel2_target`)·“一会儿见！”(`token_10071_aglna2_agairp`) — 넷 다 늘 가진다. 재구성체와 “一会儿见！”는 키트가 `noBlock`을 줬고 나머지 둘은 저지 수 0뿐이라, 버프로 저지 수가 생기면 막을 수 있었다(지금 그 둘에 닿는 저지 수 버프는 없음 — 적 영역 「影役」 오라는 선택 불가·적 진영을 거름). 생성기가 3을 읽게 했다: 깨어날 때 1초 상태에는 3이 없고, 구조적 원리(`token_10069_mcnist_mcgraf`)의 3은 Rush_Begin 모드에만 있어 「모든 모드」 규칙이 거른다. 두 키트의 `noBlock`은 지웠다.
  - 불사(6)·강제 무장 해제(18): 늑대 무리·유동체·체리 3호의 깨어날 때 1초 상태(위 「소환물의 무적」)와 지휘 센터의 Recharge 모드(전장 밖)뿐이다. 1초 상태는 키트가 `disarm`(18)을 함께 준다. 불사는 따로 주지 않는다: 그 1초 동안 무적·선택 불가라 생명 손실만 지나가는데, 1초 안에 소환물을 쓰러뜨리는 생명 손실은 시뮬에 없다.
  - 원소 피해 무시(21): 글룸핀서호 - 프로토타입뿐 — `op-ironmn.js`가 `elementHit`를 모두 끊는다(元素免疫). 그 플래그를 읽는 엔진 함수는 이번에 찾지 못했다(`Attributes.GetAbnormalFlag*`를 21로 부르는 곳 없음, 버프 템플릿 `CheckAbnormalFlag`는 다른 모드의 하나뿐) — 이름과 키트 동작이 같다.
  - 재발 방지: 3은 원인 제거 — 생성기가 프리팹에서 읽는다(`test/sim/token-invincible.test.js`의 배달 좌표가 실제 경로로 `noBlock`을 본다). 6·18·21은 `test/sim/token-abnormal-kits.test.js` — 플래그마다 소환물과 시뮬이 주는 곳을 적은 목록을 추출 결과와 견준다(새 소환물이 오면 실패).

## 규정 전장을 19×21 틀로 (2026-11-08)

규정(`act3autochess`)의 레벨은 지난 시즌과 다른 틀로 온다. 시뮬·서버 배치 지도·`stages.json`은 전장 하나를 19×21 맵 한 장(0행 = 아래)으로 읽으므로, 생성기가 규정 레벨을 그 틀로 다시 놓는다(`tools/level-fields.mjs`, `docs/DATA.md` 「Seasons」).

- **전장**: `level_act3autochess_m01` 같은 전장 레벨은 판 여러 벌을 한 장에 담은 36×55 씬이고, 전투 판은 하위 레벨 세 개(`level_<전장>/level_<전장>_sub_01…03`)다. `sub_01`(7×20)은 자기 판과 그 옆 적 칸, `sub_02`(6×21)는 판 둘을 나란히, `sub_03`(13×21)은 보스 판과 그 아래 적 대기 칸이다. 조각은 지난 시즌 틀의 블록 그대로다. 근거는 셋이다. ① 조각의 `configBlackBoard`가 지난 시즌 값이다(`leftBoss ((0,0),(6,10))`·`leftNormal ((6,0),(12,10))`·`enemy_place_rect ((14,7),(18,13))`·`player_map_ud_offset 7`, 19×21 틀의 좌표). ② `sub_01`과 `sub_02`의 자기 판은 전장 10개 모두 칸마다 같다. ③ 다시 놓은 m01이 지난 시즌 1기 `act1autochess_m01`과 칸마다 같다(다른 곳은 6행·13행 왼쪽이 통행 불가 대신 비행만, 오른쪽 판 정비 줄의 순간이동 입구 (8,11)뿐). 놓는 자리: 0–6행 = `sub_03` 0–6행, 7–13행 0–10열 = `sub_01`, 8–13행 11–20열 = `sub_02`, 14–18행 = `sub_03` 7–11행. 장치·숨은 캐릭터도 조각과 함께 옮긴다. `sub_02`에서는 10열의 둘째 플레이어 의료(`char_605_cmedic#2_multi_only`, 틀 (10,10))도 가져온다.
- **웨이브**: 웨이브 레벨의 맵은 그 판의 자리표시(판 하나 5×9, 보스 판 6×17, 联防 두 판 5×17)이고 경로도 그 좌표다. 순간이동 입구(`tile_telin`)가 있는 자리표시는 원점 (1,2), 없으면 (9,2)에 놓는다. 두 시즌에 다 있는 웨이브의 지난 시즌 경로가 규정 경로에 이만큼 더한 값으로 그대로 들어 있다(판 하나짜리 13개는 전부, 최종 보스·联防은 일부 경로가 바뀌었고 나머지는 같음). 모양만으로는 정하지 않는다: 판 하나짜리 자리표시는 보스 판 왼쪽 절반에도 들어맞는다.
- **칸**: 규정의 임시 정비 칸은 새 타일 `tile_acbag`(기호 `A`), 정비 칸은 `isValidHand`가 없는 `tile_achand`(기호 `a`)다. `tile_acbag`은 높은 칸·배치 ALL이라, 정비 칸으로 빼지 않으면 보스 판 원거리 칸으로 잘못 잡힌다(`grid.js HAND_TILES`). 습격(`raidBattlefield`)의 전장 칸에서도 정비 칸으로 친다 [추정·CN: 규정 클라의 칸 색인은 못 읽음, 지난 시즌 `tile_achand`가 있던 1행 자리]. 새 칸 둘은 공식 클라 칸 프리팹(CN `battle/prefabs/[uc]tiles.ab`, `BuffTile`)대로 지상(`targetMotion` WALK)의 양쪽 편 유닛에게 걸고 떠나면 끝난다(`_clearBuffsWhenLeft`, `devices.js`):
  - **가속 칸 `tile_speedup`(`u`, m12, 공식 한국어 이름 없음)**: 규정 표 템플릿 `tile_speedup` — 오퍼레이터·소환물(모든 직군)은 공격 속도 +칸 블랙보드 `attack_speed`(25, `ADDITION`), 적은 이동 속도 ×`move_speed`(1.5, `FINAL_SCALER`). 비행 유닛은 받지 않는다.
  - **초원 `tile_duel_grassland`(`G`, m09, 공식 한국어 이름 없음)**: 템플릿 `tile_duel_grassland` — 걷는 유닛은 은신(`INVISIBLE`, 배기 격자 칸과 같은 깃발)이다. 오퍼레이터는 배기 격자처럼 적 원거리 공격의 대상이 안 되고, 적은 저지된 동안만 보인다(`dule_grassland[invisible-enemy]`가 저지될 때 은신 면역을 걸고 저지가 바뀔 때 다시 판정 — 저지가 풀리면 바로 다시 은신, 보통 은신 적의 3초 없음).
- **장치**: 송풍기 `trap_013_blower`(m05)와 늪 조절 장치 `trap_098_mire`(m06, 조각마다 하나라 셋)는 지난 시즌(맹약 m01·m02)과 기록·수치·자리가 같아 그대로 돈다. 냉풍 장치 `trap_1112_acblzd`가 판 가장자리 줄에 넷(지난 시즌은 판 밖 하나)인 것은 플레이어마다 맵 컨트롤러가 하나라서다: 장치 자신의 스킬(`sktok_acblzd`)은 블랙보드가 비어 있고, 규정 표에서 이 장치를 쓰는 것은 맹약 효과(`trap_ac_controller_mark`로 맵 컨트롤러를 찾는 `act3autochess_bond_eff_kjerag_power`·시라쿠사·사르곤 등, 묶음 sim-K)뿐이다 — 시뮬에서는 지난 시즌처럼 장치 자체가 하는 일이 없다.
- **대포 「염괴포」**(盐坨子炮, `trap_196_cnnon`, m10 — 별칭 #1 (13,6)·#3 (13,14)는 자기 판·오른쪽 판 위 가장자리, #2 (6,6)·(6,14)는 보스 판 위 가장자리, 모두 아래를 봄)는 적 편 장치다(`devices.js` `tickCannon`). 근거는 공식 클라 토큰 프리팹(`trap_196_cnnon`)·스킬 프리팹 `sktok_cnnon`·포탄 `projectile_trap_cnnon_small_death`과 규정 표(`character_table`·`skill_table`·`buff_template_data`):
  - 스킬 `sktok_cnnon`(SP 6, 초당 1, 0부터)이 버프 `cnnon_s[enemy_canon]`을 걸고, 본편 보스 「아나스타시오, 속죄자」의 버프가 없는 이 모드에서는 늘 재능 `EnemyCannon00D`를 시전한다. 큰 씬 레벨(`level_act3autochess_m10`)의 룬이 대포를 바꾼다: `char_attribute_add` 공격력 −300(최대 체력 +30000)·`char_skill_cd_mul` SP 비용 ×3 → **전투 시작 18초 뒤부터 18초마다 공격력 900 한 발**. 근거는 공식 화면: 관리자가 공식 영상 녹화에서 본 장치 상세 카드가 공격력 900·체력 60000(기본 1200·30000에 큰 씬 룬을 얹은 값)이고 오른쪽 위 포격 카운트다운(실제 초)이 약 20초다(관리자 확인 2026-12-05; upstream PR #985의 900·60000·18초와 같음). 전투 판(하위 레벨 셋)의 룬은 −400·+170000·×2라 그쪽이면 800·200000·12초여야 한다 — 2026-11-14 CN 플레이 제보 「대포가 너무 셈」으로 하위 레벨 것을 쓰던 판단은 이 화면으로 철회(`tools/level-fields.mjs composeStageLevel`이 큰 씬의 룬을 씀, 둘이 다르다는 경고는 `levelDrift`). 룬의 `char` 문자열은 선택자 `charIdFilter`가 되어 `Entity.id` = 표의 캐릭터 키와 비교되므로 별칭 목록(`trap_196_cnnon#1|…|#4`) 줄은 아무 대포에도 안 맞고 키 줄만 한 번씩 적용된다(`RuneData._PopulateAdditionalFiltersFromBlackboard`·`Rune.Verify`·`Character._AssignData`·`CSkillCdMul` 비용 × scale 반올림, 공식 클라에서 확인 2026-11-14; `shared/stage-cannon.js runesFor`·`cannonStats`).
  - 표적: 유닛이 아니라 **칸**이다 — `ProjectileToTileAbility`의 `TileSelector` `_filterType` 12 `DIST_DES_IN_FRONT_LINE`이 범위(레벨 1의 `4-1`, 자기 칸과 앞 4칸)에서 보는 방향 줄의 칸만 남기고 가장 먼 칸을 고른다(`TileSelector._DoFilter`, 공식 클라에서 확인 2026-11-14). 그래서 늘 앞 4번째 칸(판 아래에서 한 칸 위)에 떨어지고, 그 칸에 아무도 없어도 쏘며, 대포 바로 앞 칸의 유닛은 노리지 않는다(같은 날 CN 플레이 제보와 같음; 전에는 그 줄의 위협도 최고 유닛을 노렸다). 포탄(속도 5)은 그 칸에 떨어져 3×3(`x-4`, 모든 이동 방식, 위장 무시) 안 유닛에 장치 공격력 ×1 물리 스플래시. 포탄의 `professionMask` 1023은 직군 열 가지 모두(TOKEN·TRAP 포함)라 직군으로는 아무도 빼지 않는다 — 시뮬은 아군 편 장치(`kind` `device`)를 다른 범위 피해와 같이 뺀다: 규정 전장에는 아군 편 함정이 서지 않아('보물 탐사기'의 상자는 공식에서 적 `enemy_9038_achest`, 미핵 침적자의 껍데기는 규정 웨이브에 없음) 달라지는 판이 없다.
  - 삼키기(`Eat`, 나무 버든비스트와 같은 승객 능력): 장치 중심 반경 1의 원에 충돌체가 닿는 지상 적 중 무게 ≤ 3(`AdvancedSelectorWithMassRange`) 하나를 태워 둔다(숨김·멈춤). 원은 `PhysicsRange` + `CircleCollider2D` 반지름 1(프리팹)이라 물리 겹침이고, 적은 자기 충돌 원(보통 0.1 — 「적 충돌 반경 0.1」)이 닿으면 든다 = 중심 거리 1.1까지. 여럿이면 선택자 `_postFilter` 4 HATRED_DES = `Enemy.get_hatred`(도발 단계 × 큰 상수 − 남은 경로)로 도발이 높은 적, 같으면 출구에 가까운 적이 먼저다(서 있는 자리와 무관; `targeting.js trigFirst`). 잠든 적도 탄다: 선택자의 `_abnormalFlag` 36·`_abnormalCombo` 2는 `_ignoreTargetFree`·`_onlyIgnoreSomeOfTargetFreeCase`일 때만, `_excludeAbnormalFlag` 44(E_NUM)는 `_excludeSomeAbnormalFlags`일 때만 쓰이는데 셋 다 꺼져 있고, 같은 편 대상은 `ALLY_TARGET_FREE`(플래그 15)일 때만 빠지며 수면(콤보 SLEEPING, 플래그 없음)은 그것을 걸지 않는다(`TargetOptions._VerifyAdvanced`·`Entity.get_isAllyTargetFree`·`Enemy.get_hatred`, 공식 클라에서 확인 2026-12-05) [추정·엔진: `_SearchPassengers`가 함께 묻는 `Entity.CheckCanSwitchToDisappearState`(상태 기계가 사라짐 상태로 갈 수 있는지)는 상태별로 따라가지 않음]. 쏠 때 태운 적을 포탄에 실어 떨어진 자리 ±0.2에 내려놓고(`DurBusAbilityReleasePassenger`), 그 적은 자기 경로를 그 자리부터 이어 간다. 포탄이 날아가는 동안에도 그 적은 대포의 승객이어서 다른 적을 태우지 않는다(`DurbusAbility._SearchPassengers`: 승객 수가 `m_maxCount`(`max_target` 1)면 찾지 않음, 공식 클라에서 확인 2026-11-12). 레벨의 `talent@branch_id`(`route_1_4` 등)는 이 모드 자료에서 경로를 못 찾고, 못 찾으면 공식 클라는 경로를 바꾸지 않는다(`DurbusAbility._DoReleasePassengers`; 관리자 결정 2026-11-11) [추정·자료 없음: 이 모드에서 스케줄러 분기와 맵 추가 경로를 어느 레벨이 채우는지 — EN 클라이언트에 규정이 없어 정할 자료가 없음, 전장 하위 레벨의 분기 번호 0~9에 추가 경로는 1~2개뿐].
  - 내려놓을 때 승객에게 `cnnon_t[release]`(`_buffsToReleasedPassenger`)가 걸리고, '모험을 찾는 선원'(`enemy_10043_sailor`)의 재능 버프 `sailor_t[move_speed_up]`이 그것을 보고 이동 속도 × `MoveSpeedUp.move_speed`(2, FINAL_SCALER)를 `speed_up_duration`(1)초 건다(규정 표 `buff_template_data`, 도감 「被<盐坨子炮>传送时，移动速度短暂提升」; `devices.js fireCannon`). 같은 버프의 현수교 갈래(`tile_quicksand`)는 규정 전장에 그 칸이 없어 안 돈다.
  - 장치 유닛(2026-12-05, upstream PR #985 대조에서 받은 것 — 근거는 프리팹·표, 공식 클라에서 확인): 대포는 아군이 공격할 수 있는 적 편 토큰이다(`character_table` 「可以受到我方攻击」·「不容易受到我方单位的攻击」). 체력 = 표 30000 + 큰 씬 룬 `MAX_HP` +30000 = 공식 카드 60000, 방어력 3000, 도발 −1(`cnnon_a[taunt]` — 다른 적이 범위에 있으면 그쪽이 먼저), 기절·냉기·빙결·침묵·부유·수면 면역(`cnnon_a[passive]`: 이상 깃발 0·23·16·12·25와 콤보 0), 움직이지 않고 막히지도 않으며 승객이 되지 않는다. 자리는 장치 칸 그대로라 전투 판 가장자리 한 줄 바깥이다(`Battle._clampPos`가 `mem.offField`를 당기지 않음). 웨이브의 적이 아니다: 총수·처치·누출에 안 들고 「적을 모두 쓰러뜨리면 끝」을 막지 않는다(`mem.noHold`, `Battle._checkEnd`); 라운드의 적 강화도 토큰이라 안 받는다(보스 판 장치들과 같음). 화면에는 유닛 층이 체력 막대만 더한다(모델은 3D 보드의 메시 — `shared/trap-tokens.js EMPTY_BODY_UNITS`).
  - 부서지는 차례(`cnnon_t[death]`, `devices.js cannonFatal`): 버프가 UNDEADABLE이고 블랙보드 `hp` 1이라 쓰러뜨릴 타격에도 체력이 1에서 멈추고, 그 타격의 ON_TAKE_DAMAGE가 체력 = `hp`(1)인지 본다(`FilterByTargetHp`는 버프 블랙보드의 `hp`를 읽음 — 표에 적힌 0은 기본값). ① 승객이 있으면(날아가는 포탄에 실린 승객도 `Eat`의 승객) `Eat`이 더 찾지 않고, 대포가 표적 불가(`cnnon_t[target_free]`)·표식(`cnnon_kill_mark`)이 되며 곧바로 한 발 더 쏜다(`cnnon_s[enemy_canon_death]` → 같은 재능 `EnemyCannon00D`, `cnnon_death[stop_attack]`으로 SP 멈춤). 그 뒤 처음 떨어지는 포탄이 승객을 내려놓고, 표식이 있으므로 대포를 쓰러뜨린다(포탄의 ON_REACHED_TARGET). ② 승객이 없으면 그 자리에서 자기 버프로 쓰러진다(버프 주인 InstantKill — 때린 오퍼레이터의 처치가 아님). 대포가 쓰러지면 날아가던 자기 포탄도 멈춘다(ON_OWNER_BEFORE_DEAD `FinishManagedProjectiles` → `Projectile.Interrupt`). 멈춘 포탄은 터지지 않는다: 지워진 것이 아닌 멈춤은 `alwaysHitTraceTargetInTheEnd`·`alwaysReachInTheEnd`일 때만 맞히거나 도착 처리를 하는데 이 포탄(`SimpleProjectile`)은 둘 다 꺼져 있고, 멈춤 이벤트(ON_PROJECTILE_STOP)에 붙은 동작도 없다(`Projectile.OnProjectileStop`·`Projectile.ActionController.OnProjectileStop`, 공식 클라에서 확인 2026-12-05; `devices.js cannonBreak`). 부서질 때 시뮬은 fx `cannon` `dead`를 보낸다(그림은 rules/fx.md 「규정 대포 「염괴포」」 부서질 때).
  - 포탄이 지워질 때(2026-12-05, 공식 클라에서 확인): 포탄은 전투의 투사체다(`battle.projectiles` — 프리팹의 `_eliminatableStatus`·`_movementAdjustableStatus`가 자동이고 `_mainEffect`가 있어 지울 수 있고 느려진다; 추출 `enemy_projectiles.py`의 `elim`·`adjust`). 로고스(`char_4133_logos`) S3가 사거리 안에서 5%로 늦추고, 스킬이 끝날 때 사거리에 있으면 지운다. 지워진 포탄은 떨어지지 않고(스플래시·착지 없음) ON_PROJECTILE_ELIMINATE 동작이 돈다: 대포에 타고 있는 마지막 승객이 스스로 쓰러지고(`DurBusAbilityKillPassengers` → `DurbusAbility.KillLastPassenger` — 표식과 무관, 어느 포탄이 지워지든; 누구의 처치도 아님), 이어서 대포에 표식(`cnnon_kill_mark`)이 있으면 대포가 부서진다. 승객은 포탄이 아니라 대포(`Eat`)에 타고 있다: 시전 때 표식된 승객을, 먼저 떨어지는 포탄이 자기 자리에 내려놓는다(`_releaseMarkedOnly`·`_releaseOnProjectileTracePos`; `devices.js cannonShellLands`·`cannonShellWiped`, `projectiles.js wipe`). 재발 방지: `test/seasons-act3-stages.test.js` 「规程 盐坨子炮 shell is a projectile 逻各斯 S3 holds and wipes…」.
  - upstream PR #985와 공식 클라가 다른 곳(공식 쪽을 따름): 표의 `cnnon_s[enemy_canon]`·`cnnon_s[enemy_canon_death]`는 둘 다 `EnemyCannon00D`(포탄 `projectile_trap_cnnon_small_death`)를 부르고, upstream이 보통 포탄으로 본 `projectile_trap_cnnon_small`(재능 `EnemyCannon00`)을 부르는 곳은 표에 없다 — 그래서 매 포탄이 지워질 때(ON_PROJECTILE_ELIMINATE) 실린 승객을 죽인다(`DurBusAbilityKillPassengers` → `KillLastPassenger`), upstream의 「보통 포탄이 지워지면 승객은 남아 다음 발에」와 반대다(위 「포탄이 지워질 때」). 여럿 중 고르기는 생성 순서가 아니라 HATRED_DES, 잠든 적도 탄다(위 삼키기 줄). 내려놓을 때 불균형을 지우는 것·착지 뒤 하위 씬 추가 경로는 클라 근거가 없어 안 받음. 같은 것: 반경 1 + 충돌 원 0.1·무게 3 이하 1명·±0.2·0.1초 재탑승 불가·포탄 속도 5·3×3 칸 판정·900/60000/18초·'모험을 찾는 선원' 착지 가속·체력 1 두 단계·빈 대포는 자기 버프로 쓰러짐. `cripple1`(대포에 붙는 표식 버프, 사가의 重伤을 막는 데 쓰임)은 이 서버에 사가가 없어 쓰는 곳이 없다.
  - 정비 시간(2026-12-05, 관리자가 공식 화면에서 확인): 공식은 정비 중에도 대포가 쏘지만 피해도 삼키기도 없고, 전투에 들어갈 때 대포가 다시 생겨 주기가 0부터다. 시뮬은 전투마다 대포를 새로 세우므로(`buildCannons`, SP 0부터) 그대로이고, 정비 중 포격과 타격 지점 표식은 화면 몫이다(rules/fx.md 「규정 대포 「염괴포」」 정비 중·타격 지점 표식). 대포의 줄·포격 칸·룬을 얹은 수치는 `shared/stage-cannon.js` 한 곳에서 시뮬과 화면이 같이 읽는다.
  - 시험: `test/seasons-act3-stages.test.js` 「规程 盐坨子炮…」(장치 유닛·부서지는 차례는 「规程 盐坨子炮 unit …」 둘).
- **레벨 룬 전수 검사**(2026-11-14): 판에 나오는 전장(활성 + 커스텀 상반기 전장)의 전투 레벨 룬·전역 버프는 모두 시뮬이 적용하거나(`devices.js LEVEL_RUNES_READ` — 읽는 수치, 안 읽는 수치는 이유) 그 판에서 아무것도 안 바꾼다(칸 필터의 칸이 판에 없음, `char` 필터가 별칭뿐) — `content/coverage.js` 룬 줄, `node tools/season-coverage.mjs`, 시험 `test/content/coverage.test.js`. 지금: 규정 m10 대포 룬 넷(키 줄 둘 적용 — 공격력·최대 체력·SP 비용, 별칭 줄 둘 효과 없음), 지난 시즌 m03 갈대 칸 룬 `map_tile_blackb_assign`(판에 갈대 칸 없음). 판에 안 나오는 상반기 m07의 `env_system_new`(`disable_line`)는 안 읽는다. 생성기는 큰 씬과 전투 판(하위 레벨)이 룬·전역 버프·옵션·장치 값에서 다르면 경고한다(`level-fields.mjs levelDrift`, 지금은 m10 룬 하나).
- **칸 표적 선택자 전수 검사**(2026-11-14): 적·장치 프리팹 능력의 선택자가 칸을 고르면(`TileSelector`와 그 하위 클래스, `_filterType`) 바인딩 추출이 `sel`로 싣고(`tools/local-extract/enemy_bindings.py` → `tools/assets/local-enemy-bindings.json`), 시험 `test/content/tile-selectors.test.js`가 목록 `test/content/tile-selector-list.js`의 판정(시뮬도 칸 — 시험 이름과 함께 / 이 모드에서 안 돎 — 이유 / 유닛 표적 — 이유를 단 추정 표시)과 대조한다. 지금 18개: 염괴포 `EnemyCannon00D`·`SelectNormalTarget`(칸), '데몬의 칼날'(`enemy_2048_smgrd`)의 국도(칸)·'사미의 의지'(`enemy_9033_acdeer`)의 冰凌(칸), 가상적: 기계(`enemy_9029_acfnc`)의 【洪流攻势】(유닛 — `bosses.js`의 [추정·CN] 그대로), 염괴포의 나머지 재능 8개(이 모드에서 안 돎), 갈대 칸을 고르는 더블린 불꽃 전사 계열(`enemy_1288_duskls` 등)의 오라·나무를 고르는 '거대하고 못생긴 것'(`enemy_1512_mcmstr`)의 벌목(그 칸·장치가 어느 전장에도 없음).
- **장치 별칭**: 규정은 판마다 번호를 다시 쓰고 한 조각 안에서도 겹친다(m05 `sub_02`의 `trap_013_blower#001` 둘). 그래서 지난 시즌(`#001` 자기 판·`#101` 오른쪽·`#201`/`#301` 보스 판)과 달리 장치 하나를 가리키지 않는다. 규정 효과 중 별칭으로 장치를 켜고 끄는 것(`auto_chess_change_map`)은 없으므로 공식 별칭을 그대로 둔다.
- 판 하나가 화면에 있을 때 공식은 `sub_01`(자기 판과 그 옆 적 대기 바닥)을 보여 준다(관리자가 공식 화면에서 확인 2026-12-05). 시뮬에는 차이가 없다: 자기 판의 칸·장치·경로가 `sub_01`과 `sub_02`에서 같다. 틀이 담지 못하는 `sub_01`의 판 옆 부분은 전장의 `soloSide`로 실어 화면만 읽는다(render.md 「규정 전장 공식 씬」 판 하나를 볼 때).
- 시험: `test/seasons-act3-stages.test.js`(틀·m01 대조·경로·실제 판: 혼자 판이 규정 자기 전장·웨이브·적·보스로 최종 라운드까지; 송풍기·늪 기록 대조, 「规程 加速 tile…」·「规程 草地 tile…」).

## 규정 적·보스 (2026-11-08)

규정(`act3autochess`)의 적은 시즌 전용 `data/seasons/act3autochess/enemies.json`(규정 표의 `enemy_database`·`enemy_handbook_table`)으로 돌고, 키트는 지난 시즌과 같은 것(`content/enemies.js`·`bosses.js`)이 그 기록을 읽는다. 지난 시즌 적·보스 중 규정 표에서 동작에 닿게 바뀐 것은 가상적: 총뿐이다(나머지는 특수 적 종류 소속 `acTypes`, 이 모드에 없는 갈대 오라의 `aura.enemy_talent_disabled`, 무게·전투력).

- **가상적: 총 `enemy_9017_achunt`·`_2` 저지**: 지난 시즌은 늘 저지 불가, 규정은 【최종지벌】(最终之罚) 돌진 중에만 저지 불가이고 평소에는 저지되며, 저지되면 저지한 오퍼레이터를 쏜다(그 밖에는 지금처럼 사거리 안 방어력 최고). 근거: 표 — 지난 시즌은 능력 줄 「无法被阻挡」이 따로 있고, 규정(2.7.91 표)은 그 줄이 없고 【최종지벌】 줄에 「技能持续期间，无法被阻挡」, 무게 8 → 10. CN 클라 프리팹(`battle/enm_pfb_28.ab` 11-01 판) — `BLOCK_FREE`가 `CommonAbilities/Ability0`의 상시 버프에서 빠지고 `Modes/S1/Body/Talents/3`의 패시브 버프 `achunt_s_1[speed]`(`abnormalFlags` [3], 돌진 길이)로 옮겨 갔다. `Modes/Default/Body/Combat`이 새로 있다: 일반 공격과 같은 탄·시전 이펙트·`_alwaysIncludeTarget` 1·최대 1, 선택기 `_abnormalFlag` 46(일반 공격 42 — 이 차이는 안 읽음). 적이 저지됐을 때 쓰는 것이 `Combat`이고(`Character._FetchCombatTarget` = 첫 저지 대상), `Combat`이 없는 적은 저지되지 않는다(`Enemy.CheckBlockableWithoutCheckRange`의 `hasCombat`, 공식 클라에서 확인). 키트는 표의 「无法被阻挡」 줄 유무로 시즌을 가른다(`kitGun alwaysFree`).
- **양변지계(量变之械) `enemy_9028_acfncb`**(가상적 보스 `enemy_9029_acfnc`의 부품): 처음 내보내는 피해 한 번만 ×`FirstAtkDouble.damage_scale`(2). 침묵 중에 그 피해를 내면 배율 없이 사라진다. 근거: CN 프리팹 `Talents/FirstAtkDouble`의 버프 둘과 규정 표 `buff_template_data`의 템플릿 — `acfncb[first-atk-dmg-double]`(침묵 대상, `ON_OUTPUT_DAMAGE`: `DamageScale` → 자기 끝냄), `acfncb[remove-double-buff]`(침묵 대상 아님, `ON_AFTER_OUTPUT_DAMAGE`: 앞 버프와 자기 끝냄). 키트 `bosses.js kitFirstDouble`.
- **가상적: 기계·가상적: 고치의 피격 판정**(2026-11-13): 둘 다(`enemy_9029_acfnc`·`_2`, `enemy_9035_acspider`·`_2`) 가상적: 투구·관과 같은 거대 유닛이다 — 프리팹 뿌리의 BoxCollider2D가 4.95×2.95, 위로 1 치우침(공식 CN 클라 프리팹에서 확인), 그래서 `hitArea`가 5×3칸을 차지한다(2026-11-20부터 그 상자를 추출기가 읽음 — 아래 「거대 보스」). 그전에는 한 칸(점)이었다. 자리에 묶이고 저지되지 않는 것은 `SELF_BOUND`가 아니라 각자의 능력(아래)이다. 충격지계(`enemy_9027_acfnca`)는 거대 보스가 아닌데도 프리팹 뿌리 상자 1×2.95(오프셋 0)가 피격 상자다(2026-11-20부터, 아래 「거대 보스」 — 그전에는 점). 시험: `test/seasons-act3-enemies.test.js` 「…巨型单位…」·「冲击之械: hit on the rows ±1…」.
- **거대 보스**(2026-11-20, 관리자 제보 「규정의 고정형 보스가 위 S2에 끌려옴」): 프리팹 뿌리가 `EnemyGiantBoss`인 적(클라 `isGiantBoss`가 참인 것은 이 클래스뿐)이 거대 보스다 — 우리 자료에서는 가상적: 갑주 둘·관 둘·기계 둘·고치 둘, 살비엔토 주교 퀸투스(`enemy_1521_dslily`), 알리스테어, 제국의 여광(`enemy_9032_aclionk`), '사미의 의지'(`enemy_9033_acdeer`). `tools/local-extract/enemy_bindings.py`가 뿌리의 `_bossHudScale`로 알아보고(`giantBoss` — HP 패널의 `_bossHudScale.x`·`_bossHudOffset`과 뿌리 BoxCollider2D), `tools/build-data.mjs enemyGiantBoss`가 enemies.json `giantBoss` { sx, off }(HP 패널, `render/hud-bars.js giantBossOf`)와 `hitArea`(피격 상자, `sim/body.js`)를 낸다. 거대 보스인데 뿌리 상자가 없으면 생성이 멈춘다. 손으로 적던 표 둘(`HIT_AREAS`, `hud-bars.js GIANT_BOSS`)은 지웠다 — `GIANT_BOSS`에 규정의 기계·고치가 빠져 그 HP가 보통 보스 막대로 그려졌다.
  - 피격 상자는 클래스와 무관하다(2026-11-20, 공식 클라에서 확인): 적 프리팹 뿌리 GameObject는 ENEMY 층(9)이고 그 위의 충돌체 — 보통 적은 반지름 0.1 CircleCollider2D, 상자가 있으면 BoxCollider2D — 가 범위가 찾는 몸이다. 범위 상자(PhysicsRange, RANGE 층 12)는 Physics2D 층 행렬에서 ENEMY·ALLY·NEUTRAL과만 만나고, 자식 `ColliderHolder`의 CapsuleCollider2D(ENEMY_COLLIDER 층 19)는 지형·죽음 구역과만 만난다. CN 클라 `HasCharacterInCertainDirection`의 `_considerLocateRange`가 보는 `EntityLocateRange`도 뿌리의 자기 충돌체다. 그래서 `enemy_bindings.py`가 뿌리 상자를 모든 적에서 `hitBox`로 읽고 `build-data.mjs enemyGiantBoss`가 `hitArea`로 낸다 — 거대 보스 11종과 충격지계.
  - 두 클라 적 프리팹 뿌리 충돌체 전수(EN 1992·CN 2221개, 2026-11-20): 우리 두 시즌 자료의 적 중 뿌리가 반지름 0.1 원이 아닌 것은 위 상자 12종과 영혼의 소용돌이(`enemy_1428_lrsoul`, 원 반지름 0.25)뿐이다 — 영혼의 소용돌이는 아래 「적마다 다른 충돌체 반지름」. 자료에 없는 적의 상자(후수 `enemy_2123_dyjsww` 2.95×2.95 등 10여 종)는 그 적이 들어올 때 추출이 그대로 읽는다.
  - 위치 이동: 공식 `ForceSetToTilePosition`은 옮길 유닛이 `isGiantBoss`면 옮기지 않는다(공식 클라에서 확인). 이 노드를 쓰는 위 S2(`yu_s_2[try_tp]`)와 슈 S3 표식(`shu_s_3[enemy][mark]`)이 그렇고, 키트 셋이 같은 필드(`def.giantBoss`)로 판정한다 — 위 `teleportEnemy`, 슈 `putBack`, 클레멘티아 S2 운반(`cannotCarry`). 그전에는 셋 다 자박(`selfBound`)만 보아, 속박으로만 묶인 가상적: 기계(`kitMachine`의 `bind`)가 위 S2에 끌려왔다. 클레멘티아 S2(`clemnt_s2[projectile_hit]`)는 CN에만 있는 `ForceSetToProjectilePosition`이라 거대 보스 검사를 읽지 못했다 [추정·CN: 같은 판정으로 둠 — 지금 거대 보스는 자박인 관 말고 모두 무게 9 이상이라 운반 상한 8에 이미 걸림]. 밀기·끌기(`battle/displacement.js`)는 따로 보스·`noDisplace`·정적 강체를 빼므로 그대로.
  - 재발 방지: 원인 제거 — `enemy_bindings.py`가 프리팹 뿌리에서 읽음(모든 적의 뿌리 상자 `hitBox`; 생성기는 상자 없는 거대 보스에서 멈춤). 키트 판정은 `test/sim/giant-boss-teleport.test.js`(두 시즌의 거대 보스 기록 전부 × 위 S2·클레멘티아 운반, 실제 기계 키트와 위 S2, `giantBoss`를 단 걷는 적과 슈 표식 — 고치기 전 넷 다 실패를 봄).
- **적마다 다른 충돌체 반지름**(2026-11-20, 공식 클라에서 확인): 보통 적의 몸은 프리팹 뿌리의 CircleCollider2D이고 그 반지름이 범위가 그 적을 잡는 폭이다 — 대부분 0.1(`constants.js ENEMY_COLLIDER_RADIUS`, 위 「적 충돌 반경 0.1」)이지만 영혼의 소용돌이(魂灵涡流 `enemy_1428_lrsoul`, 규정)는 0.25다(EN·CN 프리팹 같음, 오프셋 0, 뿌리 크기 1). 그래서 범위 칸 경계 밖 0.25 안이면 평타·스킬 범위에 들고(색인 `_eb`가 그 칸에도 올림), 충돌 반경 효과(`foesInColliderRadius`)는 반경 + 0.25까지 잡는다. 그전에는 모든 점 적을 0.1로 쟀다. 저지·스플래시(중점)·칸 규칙(점)은 그대로.
  - 코드: `tools/local-extract/enemy_bindings.py read_root_colliders`가 모든 적 프리팹 뿌리의 원 반지름(`hitRadius`)과 상자(`hitBox`)를 읽고(뿌리 `m_LocalScale` 곱함), `tools/build-data.mjs enemyGiantBoss`가 0.1이 아닌 반지름만 enemies.json `hitRadius`로 낸다. 생성기는 뿌리 충돌체가 없는 적, 상자와 원이 같이 있는 적, 중심에서 벗어난 원(`hitRadiusOff`)에서 멈춘다 — `body.js`는 중심 원 하나나 상자 하나만 안다. 시뮬은 나올 때 `e.colR`(`battle/spawns.js`)로 두고 `body.js colliderRadius`가 `colliderKeys`·`bodyInRange`, 색인(`battle/queries.js _indexEnemy`), `foesInColliderRadius`, 쏜즈 더 로드스타 키트의 구역(`op-thorn2.js seaTargets`)에 준다. 아군 대상으로 등록된 유닛(스테인리스의 소환물)은 0.1 그대로.
  - 재발 방지: 원인 제거 — `enemy_bindings.py`가 프리팹 뿌리에서 반지름을 읽음(생성기는 충돌체 없는 적에서 멈춤, 영혼의 소용돌이 반지름을 지워 멈추는 것 봄). 판정은 `test/seasons-act3-enemies.test.js` 「魂灵涡流: its prefab collider circle 0.25…」(두 시즌에서 0.1 아닌 원은 이것뿐, 범위 색인·`foesInColliderRadius` — `colR`을 0.1로 되돌리면 실패를 봄).
- **가상적: 기계(假想敌：械) `enemy_9029_acfnc`(boss_11)·`_2`(boss_14 숨은 핵심)와 충격지계(冲击之械) `enemy_9027_acfnca`**(이름은 모두 공식 한국어 이름 없음, 비공식 풀이). 전장은 웨이브 `act3autochess_h07_08`(보스 (3,10), 가지 `acfnca`가 4행 8열·12열, 양변지계 가지 `left_acfncb`·`right_acfncb`). 키트 `bosses.js kitMachine`·`kitArmor`. 근거는 CN 프리팹(`battle/enm_pfb_36.ab` 11-08 판, 투사체 `battle/prefabs/[uc]projectiles.ab`)과 규정 표 `buff_template_data`의 `acfnc*`·`acfnca*` 템플릿:
  - 보스는 자기 자리에 묶인다(`CommonAbilities/Unmovable`: `UNMOVABLE` 束缚 + `BLOCK_FREE` + `UNBALANCE_IMMUNE`). 일반 공격은 전장 전체(표 사거리 −1)의 지상 오퍼레이터 하나(`HATRED_DES`, `_targetMotion` 1).
  - 내보내는 피해마다(`acfnc_t1`, `ON_AFTER_OUTPUT_DAMAGE`) 대상 둘레 3×3(`x-4`)에서 가장 가까운 지나갈 수 있는 칸에 양변지계 하나. 양변지계는 그 대상의 칸을 먼저 들르고(`acfnc[insert-cp]`, 갈 수 있을 때), 보스 기준 왼쪽이면(`SharedConsts.Direction` LEFT = 3) `left_acfncb`, 아니면 `right_acfncb`의 끝으로 간다.
  - 【홍류 공세】(洪流攻势, `SommonSquad` — boss_11은 SP 25, boss_14는 쿨타임 45): 저지 수가 가장 큰 오퍼레이터(`BLOCK_COUNT_DES` = 42)와 다른 플레이어의 그런 오퍼레이터의 네 옆 칸 중 지나갈 수 있는 칸마다 양변지계(`acfnc[skill]`, `cnt` 4). [추정·CN: 두 번째 선택기의 `_autoChessFilterType` 1은 EN 클라에 없는 필드 — 「다른 플레이어의 것」으로 읽고, 혼자면 하나]
  - 충격지계가 있는 동안(`acfnc[armor]` → 보스의 `acfnc[armor-damage-scale]`) 충격지계 너머(격자 열이 그 충격지계의 바깥쪽)에서 오는 피해 ×(1 − `Armor.damage_scale` 0.5). 충격지계와 같은 열이나 안쪽은 그대로(`CheckAxisRelativeDirection` `EQUAL_ALLOW_ZERO`의 부정). 원소 피해와 출처 없는 피해는 안 깎는다 [추정·CN: 노드에 피해 종류 필드가 없음]. boss_11은 체력 `Armor.hp_ratio` 0.5 이하에서 한 번(`acfnc_t2[summon]` 0.5초마다, `acfnc[finish_t2]`) 부르고 띄우지 않는다. 충격지계는 공격하지 않고, 【위광 충격】 전에는 무적·선택 불가(`Ability0`).
  - boss_14: 나오자마자 충격지계(`acfnc_t2[summon-immediately]`), `WithArmor` 모드에서만 `LaunchArmor`(쿨타임 10)로 띄우고 `Default`로 돌아간다(`acfnc[after-launch]`), SP 45의 【쇠퇴와 부흥】(衰颓与复兴, `SkSummonArmor`)이 옛 것을 없애고 다시 부른다. 일반 공격은 `attack@hit_times` 2번 맞고 다음 대상은 무작위(`RANDOM` = 14, 혼자면 같은 대상), 한 번 튈 때마다 ×0.8, 속도 4(`projectile_enemy_acfnc_2`); 튄 피해도 양변지계를 부른다. 충격지계가 보스에 닿으면 모두 사라진다(`KillArmorAura` → `acfnc[kill-too-close-armor]`).
  - 【위광 충격】(威光冲击): 띄운 충격지계는 이동 속도 ×`MoveSpeed.move_speed` 5(`FINAL_SCALER`)로 자기 가지 경로를 따라 바깥으로 날며, 지나간 오퍼레이터를 센다(`acfnca[pass-cnt]`, 그 오퍼레이터가 사라지면 빠짐). `Falldown.max_valid_stack_cnt` 5번째를 센 칸, 아니면 앞쪽 마지막 오퍼레이터를 지난 칸(`acfnca[no-char-executor]`), 아니면 경로 끝에서 내려와(`FalldownImpl`) 오퍼레이터 하나에 공격력 ×`atk_scale` 물리. 띄우기와 내려오기는 시전이다(2026-12-07, 공식 클라에서 확인 — CN 프리팹 `Launch`·`FalldownImpl`의 `BuffToOwner` `_runActionOnEvent` 3 ON_CAST_END): 띄우면 `Launch`(`Move_A_Begin` 0.833초) 동안 그 자리에 있다가 끝날 때 `MoveMode`로 바꾸고 `UNMOVABLE_PRIVATE`를 풀어(`acfnca[switch-mode]` 1·`acfnca[finish-unmovable]`) 날기 시작하고, 내려올 때는 `FalldownImpl`(`Move_A_End` 3초, `_timeMode` 1) 동안 서서 그 클립의 OnAttack(1.1초)에 치고, 끝날 때 무적이 풀리고(`acfnca[finish-invincible]`) `AfterFalldown`(`acfnca[switch-mode]` 3)으로 바뀐다 — 그 뒤 레이저. 이전에는 띄우자마자 날고, 내려오는 순간 치고 맞을 수 있었다. 내려온 뒤에는 맞고, 받은 피해 `Init.damage_threshold` 500마다 보스 쪽으로 `Init.move_step` 0.05(초당 `Init.max_offset_per_second` 0.5까지). 먼저 내려온 것이 다른 하나에게 레이저(`projectile_enemy_acfnca`, `_laserWidth` 2.9)를 이어, 그 안의 오퍼레이터는 안에 있는 동안 공격 속도 +`Bound.attack_speed`(−100, `ATTACK_SPEED` `ADDITION`; 시작·끝 틱은 위 「투사체가 닿고 멈추는 때」).
  - 범위는 CN 프리팹의 범위 상자다(2026-11-20, 공식 클라에서 확인 — RANGE 층 상자가 오퍼레이터의 0.25 충돌체(`ALLY_COLLIDER_RADIUS`)나 충격지계의 피격 상자 1×2.95와 만날 때): 날며 오퍼레이터를 세는 `AuraCheck`는 2.95×0.9, 아래로 0.5 — 자기 행과 한 행 아래, 앞뒤 1.725열 안에 들어오면 센다; 낙하(`FalldownImpl` 선택기, `_maxNum` 1)는 2.95×1 — 자기 행만; 숨은 핵심의 `KillArmorAura`(`SingleIdTargetValidator` 충격지계)는 2.95×2.95, 위로 1 — 두 열 옆에서 태어난 충격지계는 0.025 떨어져 있고 보스 쪽으로 0.05 밀리면 닿는다(그전 키트는 한 칸); 레이저(`LaserHitBehaviour`)는 한 충격지계 자리에서 다른 쪽까지 폭 2.9의 상자가 오퍼레이터 충돌체와 만날 때. 내려온 충격지계는 자기 열의 세 칸(자기 행과 위아래 한 행)에서 맞는다.
  - [추정·CN] `HasCharacterInCertainDirection`의 `_considerLocateRange`(CN에만 있는 필드)는 `EntityLocateRange`(뿌리 충돌체)의 칸 — 피격 상자의 행 ±1 — 을 따라 본다고 읽음; 낙하 선택기 안에서 고르는 하나(가장 가까운 것); 튕김 대상을 고르는 범위(전장 전체). 스킬은 「적 스킬 = 일반 공격 차례」대로 공격 차례에 일반 공격 대신 시전되고 끝나면 공격 쿨타임을 다시 센다(`resetMain`): boss_14는 첫 차례에 【홍류 공세】(쿨타임 45, 처음부터 준비), 10초 차례에 띄우기를 써 첫 탄은 20초, boss_11의 【홍류 공세】는 SP 25가 찬 뒤 다음 차례(아래 「공격·스킬 자료」).
  - 시험: `test/seasons-act3-enemies.test.js` 「假想敌：械…」 셋(규정 전장 m01·웨이브 h07_08 위에서)과 「冲击之械: hit on the rows ±1…」(범위 상자 넷 — 고치기 전 키트로 실패를 봄), 「冲击之械 launched: Move_A_Begin before it flies…」(두 시전의 시간과 모드 — 고치기 전 키트로 실패를 봄).
- **가상적: 고치(假想敌：茧) `enemy_9035_acspider`(boss_12)·`_2`(boss_15 숨은 핵심)와 정체의 고치(淤困之茧) `enemy_9036_acweb`**(이름은 모두 공식 한국어 이름 없음, 비공식 풀이 — 淤困은 KR 표의 「가상적: 정체」를 따름). 전장은 웨이브 `act3autochess_h07_09`·`h08_05`(보스 (2,10) 자리표시, 둘이 하는 판에도 한 마리 — `boss_battle_multi_player` 가지 없음). 키트 `bosses.js kitSpider`·`kitWeb`. 근거는 CN 프리팹(`battle/enm_pfb_37.ab` 11-08 판, 투사체 `battle/prefabs/[uc]projectiles.ab`)과 규정 표 `buff_template_data`의 `acspider*`·`acspdier[evade]`·`acweb*` 템플릿:
  - 보스는 걷지 않는다(`Talents/Passive` `acspider[passive]`: `UNMOVABLE_PRIVATE` + `BLOCK_FREE` + `UNBALANCE_IMMUNE`). 일반 공격은 전장 전체(표 사거리 −1)에서 필드마다 현재 HP가 가장 높은(`_postFilter` HP_DES 15) 지상 유닛 `Passive.attack@max_target`(3, 숨은 핵심 4)명, 모두 합쳐 `batch_max_target`명에게 한 발씩(`projectile_enemy_acspider`·`_2`, TRACE 속도 10). 선택기가 둘이고 둘째에만 `_autoChessFilterType` 1이 있다 [추정·CN: 기계와 같이 「보스가 선 필드」와 「다른 플레이어의 필드」로 읽음, 혼자면 하나].
  - 숨은 핵심의 일반 공격은 `acspider[poison]`을 건다: `Poison.attack@duration`(5)초 동안 1초마다 `Poison.attack@damage`(50) 진짜 피해(보스가 출처).
  - 위장(`Talents/Evade` `acspider[evade-ticker]`, 받은 피해마다와 1초마다 확인): HP가 최대 HP의 `Evade.hp_ratio`(0.25) 단계(75·50·25 %) 아래로 내려갈 때마다 한 번씩 `Evade.duration`(15)초 동안 물리·마법 피해를 `Evade.prob`(0.5, 숨은 핵심 0.8)로 회피(`acspdier[evade]`의 `Evade` `PHYSICAL_AND_MAGICAL`). 한 확인에 한 단계.
  - 【정체 포식】(淤困捕食, `Skills/Net`, 쿨타임대로, `_ignoreSilence`): 필드마다 무작위(`_postFilter` RANDOM 14) 지상 오퍼레이터(`_professionMask` 639 — 소환물·장치 빼고) `max_target`명, 모두 합쳐 `batch_max_target`명에게 거미줄 탄(`projectile_enemy_acspider_web`, TRACE 10)이 날아가 맞은 오퍼레이터 칸에 정체의 고치를 부른다(`acspider[summon]` `SummonEnemyWithRuntimeRoute`, 가까운 지나갈 칸이 아니라 그 칸).
  - 정체의 고치: 공격하지 않고 움직이지 않으며 도발 1(「更容易受到攻击」). 자기 칸의 오퍼레이터를 묶는다(`acweb[bundling]`: `BLOCK_FREE` + `FORCE_DISARMED` + `SKILL_NOT_ACTIVATABLE` — 저지·공격·스킬 시작 불가, SP는 그대로 참). 그 오퍼레이터가 칸을 떠나면 풀리고(`_removeBuffWhenTargetLeave`), 죽거나 필드를 떠나면 고치가 죽는다(`ON_OWNER_FINISH` → 출처 `InstantKill`). 고치는 `Bundling.duration`(25)초 뒤 죽고(`acweb[existing]`), 1초마다 최대 HP의 `Bundling.hp_ratio`(4 %)를 잃는다(`acweb[bleeding]`, 출처 없음). 스킬 시작 불가는 엔진 깃발 `skillLock`(침묵과 달리 재능은 그대로).
  - 숨은 핵심의 【비참한 비】(悲惨之雨, `Skills/AcidRain`, 하위 능력 `Left`·`Right`를 차례로 — `_selectAbilitySequentially`; `Left`는 보스 필드의 지상 유닛, `Right`는 다른 플레이어 필드의 것, `_allowNoTarget`): `duration`(25)초 동안 그 필드의 모든 유닛(모든 이동 방식, `ignoreTargetFree`)이 공격 속도 `attack_speed`(−50), 0.5초마다 `damage`(75) 진짜 피해(`acspider[sk-poison-area]`). [추정·CN: 비가 덮는 칸은 프리팹에 없음(CN 전용 타일 리스너) — 도감의 「覆盖一片场地」대로 대상의 필드 전체로 읽음. 혼자 판의 `Right` 차례는 비가 내리지 않음]
  - 시험: `test/seasons-act3-enemies.test.js` 「假想敌：茧…」·「淤困之茧…」 넷(둘이 하는 기본 보스 판 위에서).
- **가상적: 지느러미(假想敌：鳍) `enemy_9037_aceel`(boss_13)·`_2`(boss_16 숨은 핵심)**(공식 한국어 이름 없음, 비공식 풀이). 전장은 웨이브 `act3autochess_h07_10`·`h08_06`(보스 판을 순찰, 둘이 하는 판은 `boss_battle_multi_player`로 플레이어마다 한 마리). 키트 `bosses.js kitEel`. 근거는 CN 프리팹(`battle/enm_pfb_37.ab` 11-08 판, 투사체 `battle/prefabs/[uc]projectiles.ab`)과 규정 표 `buff_template_data`의 `aceel*` 템플릿:
  - 근접(저지한 오퍼레이터만 침), 마법 피해에 공격력의 `Passive.attack@ep_damage_ratio`(0.4)만큼 신경 손상이 붙는다.
  - 보호막(`Talents/BlockedListener` `aceel[shield-provider]`, 0.1초마다): 저지되지 않았고(COMBAT 상태 아님) 보호막이 없으면 `ShieldGen` — `aceel[shield]`: 받는 물리·마법 피해 ×(1 − `damage_resistance`)(0.4, 숨은 핵심 0.7). `FilterDamageModifer`는 피해 종류로만 거른다(`_sharedFlag`는 `_filterSharedMask`일 때만 봄 — 공식 클라에서 확인). 저지되는 순간(`ON_OWNER_BLOCKEE_CHANGED` → `CheckBlocked`, 첫 공격보다 먼저) 보호막이 사라지고 `aceel[power-atk]`: 다음 공격(`PowerAtk`, `_castLikeAttack`) 피해 ×`damage_scale`(1.5, 숨은 핵심 1.75), 그 공격 뒤 끝(`ON_AFTER_ATTACK`).
  - 강한 공격(`PowerAtk`)의 전투 규칙 셋 — 막힌 차례에 【이온 고리파】보다 먼저 나감, 기본형은 시전이 끝날 때 공격 간격이 다시 돎, 휘두르는 중 저지가 풀려도 보호막 시전이 끊지 않음 — 은 `audio.md` 「적 소리」의 「휘두름인 시전」에 있다(2026-12-26).
  - 【이온 고리파】(离子环波, `Skills/Discharge`, 쿨타임대로, 침묵으로 막힘 — 도감 SILENCE 줄, 셋 중 이 스킬만 `_ignoreSilence` 없음): `range_radius`(1.5) 안 지상 유닛 모두에게 공격력 ×`atk_scale`(1.25) 마법 + `ep_damage_ratio` 신경 손상. [추정·CN: 범위의 중심이 프리팹에 없음 — 「对范围内所有我方单位」대로 지느러미 자신으로 읽음]
  - 숨은 핵심 `Talents/Charge`: 공격마다 맞은 유닛(`MAIN_TARGET`)에 `aceel[atk-stack]` 하나(최대 `Charge.max_stack_cnt` 5). 탄(`projectile_enemy_aceel`·`_pwratk`)의 피해 ×(1 + `Charge.atk` 0.2 × 그 유닛의 중첩, `aceel[self-stack]` `AtkScaleUp`), 맞은 유닛에서 `chain.max_target`(2) + 중첩 `stack_per_extra`(1)마다 `extra_per_stack`(1)명 더, 마지막에 맞은 유닛에서 `projectile_range`(1.5) 안 가장 가까운 지상 유닛으로 튄다(같은 유닛 다시 없음). 튈 때마다 ×`chain.atk_scale`(0.75)씩 더 곱한다. 강화 공격 배율도 튄 피해에 붙는다. [추정·CN: 중첩은 공격 한 번에 하나(`_onlyApplyOnFirstSpell`), 탄의 배율은 맞기 전 중첩·튀는 수는 맞은 뒤 중첩으로 읽음; 튈 때마다 0.75를 한 번 더 곱함]
  - 숨은 핵심 `Talents/Weather` 뇌우: 10초마다(`aceel[thurder-trigger]` `triggerInterval`, 첫 번은 10초 뒤) 자기 필드에서 자기 칸 + 둘레 8칸의 유닛이 가장 많은 오퍼레이터(Selector0 칸 가중치, 같으면 무작위) 하나에 벼락(`projectile_enemy_aceel_thurder`): 공격력 ×`Weather.atk_scale`(1) 마법 + `Weather.ep_damage_ratio`(0.4) 신경 손상. [추정·CN: Selector1의 `_autoChessFilterType` 3을 「자기 필드」로 읽음 — 플레이어마다 지느러미가 따로 있음; 표의 `Weather.interval` 30은 벼락 투사체의 `_intervalBbKey`(수명 3초라 한 번만 침)로 읽음]
  - 시험: `test/seasons-act3-enemies.test.js` 「假想敌：鳍…」 넷(기본 일반 판 위에서). 신경 손상이 차면 저지한 오퍼레이터가 기절해 저지가 풀린다(중첩 시험은 게이지를 비움).
- **쥐서우(矩兽) `enemy_2124_dyjsfg`**(boss_17, 본편 보스 — 공식 한국어 이름, KR 표). 전장은 웨이브 `act3autochess_h07_11`·`_s`(보스 판을 순찰, 둘이 하는 판은 `boss_battle_multi_player`로 플레이어 절반마다 한 마리, 웨이브 덮어쓰기로 공격력 655·피해 감소 0.2/0.5). 키트 `bosses.js kitJu`. 근거는 공식 클라 프리팹(`battle/enm_pfb_28.ab`, EN·CN 같음 — 엔진 필드 하나만 다름)과 표 `buff_template_data`의 `enemy_dyjsfg_t*` 템플릿, 노드는 EN 클라에서 확인:
  - 프리팹 `_blockVolume` 3(표 blockCnt는 1). `Combat`이 `EmptyAnimatedAbility`라 저지돼도 공격 피해가 없다(표 applyWay NONE도 같음) — 피해는 모두 재능에서 온다.
  - 【명력】(`Talents/Huge`, `enemy_dyjsfg_t` 0.1초마다): 저항 −`one_minus_status_resistance`(0.8, 속성 26). 멈춰 있으면(`Enemy.IsStayStill`: 이동 상태가 아님 — 저지·기절·대기, 순간이동·불균형·등장 중은 아님) `enemy_dyjsfg_low_damage_resistance`(0.35), 아니면 `_high`(0.9) — 템플릿 `damage_resistance`: 받는 물리·마법 피해 ×(1 − 값), 다른 하나는 끝냄.
  - 【상동】(`Talents/Trample`, 나타난 때부터): `Trample.interval`(2.5)초마다 — 버프 간격은 블랙보드 `interval`이 프리팹의 1초를 덮음(`Buff.Reset`, 공식 클라에서 확인), 첫 번은 한 간격 뒤 — `range_radius`(1.6) 안 플레이어 쪽 유닛 모두(`CreateBuffInRange`, 모든 이동 방식)에 공격력 ×`atk_scale`(1) 물리(`DamageViaAttr`, 출처의 공격력). 저지될 때마다(`ToggleablePassiveBuffAbility` + `BlockedToggleChecker` 최소 1: 토글이 켜질 때) `enemy_dyjsfg_t[trigger_aoe]`가 `Skills/CombatAoe`를 강제 시전(`TriggerEnemySkill`, `_interruptCurAbility`): 공격 이벤트에 그 `MeleeAttack`이 자기 대상 — 저지한 오퍼레이터(`_selectTargetSource` FROM_OWNER) — 에 공격력 ×1 물리, 자기에게 `[combat_damage]`를 걸어 0.5초 뒤 스킬 `range_radius`(1.6) 안 유닛 모두에 공격력 ×`combat_atk_scale`(2) 물리(`AOEDamage`, `_useDamageFromBB` 꺼짐 = 출처 공격력, `_excludeTarget`은 가운데의 보스만 뺌). 스킬은 클립 `Attack`(`_timeMode` 1: 클립 그대로 1.5초)을 틀고 그 OnAttack 프레임(0.6초, 모델 스켈레톤 — 시즌 자료 `skillCast.combataoe.hit`)에 공격 이벤트가 온다: 저지 0.6초 뒤 일격, 1.1초 뒤 광역. 그 전에 기절·빙결·수면·불균형·공포·은신이 오면 시전이 끊겨 둘 다 없다(적 공격이 끊기는 상태와 같음). 저지자가 그 전에 사라져도 둘 다 없다(`AbilityStandard.UpdateTargets`: 대상 0이고 `allowNoTarget`이 꺼져 있으면 시전 끝) [추정·엔진: CombatAoe의 `_allowNoTarget`이 꺼져 있는지는 안 읽음].
  - 【비명】(`Talents/Overload`, `HpRatioToggleChecker` `_maxHpRatio` 0.5 `_toggleOnce`): 처음 HP 절반에서 한 번 — 공격력 +`Overload.atk`(0.5, MULTIPLIER), 이동 속도 ×`move_speed`(2, FINAL_SCALER), 저지 무게 +`block_volume`(1). `AddEnemyBlockVolume`은 `Enemy.blockVolumeAddition`만 올리고, 저지자는 저지할 때 센 무게를 들고 있으므로(`BlockedEnemyManager.Add`) 지금 저지자는 그대로 막고 늘어난 무게는 다음 저지부터 센다(공식 클라에서 확인).
  - 【겸애】(`Talents/OutOfControll`, `enemy_dyjsfg_t[kill_all]` `ON_OWNER_FINISH` — 쓰러지거나 퇴각): 그때의 공격력을 담고(`AssignAttributeToBB`), 0.75초 뒤 장치·소환물과 허우서우(`enemy_2123_dyjsww`)를 뺀 모든 적이 쓰러지고(`InstantKill`, 출처 없음), 오퍼레이터·소환물 모두가 그 공격력 ×`OutOfControll.atk_scale`(2) 물리, 출처 없음(`FixedValueDamage` `_noSourceDamage`; `CreateBuffToCertainSideUnits`는 고르지 않으므로 은신도 맞음). 보스 판은 풀이 비는 순간 끝나므로(DESIGN §5.5) 실제 판에서는 전투가 이어질 때만 보인다.
  - 시험: `test/seasons-act3-enemies.test.js` 「矩兽…」 둘(기본 일반 판 위에서).
- **보스 웨이브의 새 적 넷**(모두 규정 표 기록 그대로, 지난 시즌 자료에는 없음). 키트는 `enemies/fly.js`·`enemies/special.js`:
  - **섬핵의 표류자(纤核漂游者) `enemy_1435_dsflys`**(웨이브 `h07_10`, 프리팹 `battle/enm_pfb_17.ab`): 비행, 원거리 물리. 공격 선택기 `_postFilter` HATRED_DES_HIGHLAND_FIRST(52) — 높은 칸 유닛 먼저, 그다음 위협도(「고지대 유닛 우선 공격」). 맞힐 때마다 공격력 ×`0.attack@ep_damage_ratio`(0.15) 신경 손상(재능의 공격 블랙보드가 능력의 `_epDamageRatio` 0.12를 덮음). 불균형 면역(`dsflys_immune`, 이상 깃발 8 UNBALANCE_IMMUNE).
  - **악성 분진 원석충(恶尘源石虫) `enemy_1424_lrboom`**(웨이브 `h07_09`, 프리팹 `battle/enm_pfb_16.ab`): 쓰러지면(`projectile_on_killed` → `projectile_lrboom`, 침묵이면 없음) 그 투사체가 쓰러진 자리에 1초(`_lifeTime`) 머문 뒤 반경 1.3(그 투사체의 `CircleCollider2D`) 안 지상 유닛에 공격력(쓰러질 때 값) ×`Boom.atk_scale`(3.5) 물리 스플래시(위장 무시) — 아래 「새 종류 정예」의 빙원 가드와 같은 읽기(2026-11-14, 공식 클라에서 확인: 이동 없음, `_alwaysReachInTheEnd`·`_onlyCheckHitWhenReachTarget`, `_hitNumType` INFINITY; 이전: 쓰러질 때 바로). 고에너지 원석충(`projectile_bslime` 1초·반경 1.25)·빙폭 원석충과 α(`projectile_snslime` 1초·1.65)·불붙은 양배추 씨앗(`projectile_enemy_ftzlc` 0.4초·1.25)의 사망 폭발도 같다 — `enemies/archetypes.js deathBoom` `delay`, 피해는 스플래시(`_attackType` SPLASH). 시험 `test/seasons-act3-enemies.test.js` 「恶尘源石虫…」·「雪怪小队…」. 「오리지늄 오염 구역 생성」은 발밑의 동적 `REED_TILE`을 바꾸는 것(`enemy_lrboom[triggerTile]`)이고 「활성 오리지늄 폭풍」은 스테이지 장치라, 규정 전장에는 둘 다 없어 일어나지 않는다.
  - **결사의 향유자(搏命享受者) `enemy_10196_ubba_2`**(2026-12-02 표에서 빠짐 — 키트는 두고, 시험은 표에 없는 동안 건너뜀: `test/helpers/act3LeftTables.js`)(웨이브 `h07_08`·`h08_04`, 프리팹 `battle/enm_pfb_30.ab`): `Talents/Talent1` 오라(`AuraAbility`, 반경 1.7 — 그 `CircleCollider2D`, 자기 편·모든 이동 방식) 안 적은 — 자신도 — 받는 물리·마법 피해 ×(1 − `Talent1.damage_resistance` 0.25)(`enemy_ubba_damage_resistance`, `disableOverride` — 향유자마다 따로라 둘이면 곱함). 자신이 드는 까닭(2026-11-12 공식 클라에서 확인, 그 전에는 자신을 뺐음): 오라의 `_selfOption`이 DEFAULT이고, 주인을 빼는 것은 EXCLUDE뿐이다(`AuraAbility.DealTargetTouched`; INCLUDE는 붙을 때 주인을 바로 넣음). 오라(`Talent1`)는 자기 강체(키네마틱 `Rigidbody2D`)를 따로 가져 주인의 충돌체도 다른 적처럼 만난다. 경보 모드(`Modes/Warning`: 빨라지고 경보를 울린 유닛을 쫓음)는 본편 감시탑이 거는 `ubtower_warning_mask[target]`이 있어야 시작되는데 규정 전장에는 감시탑이 없어 시작되지 않는다. 수배 카드의 결사의 부양자(搏命养家者) `enemy_10196_ubba`도 같은 프리팹 구조·같은 수치라 같은 키트(아래 「수배 카드가 부르는 본편 적」).
  - **가상적: 총생(假想敌：丛生) `enemy_9040_accrit`**(공식 한국어 이름 없음, 비공식 풀이; 규정 특수 적 종류 CRITIC, 웨이브 `h08_05`; CN 프리팹 `battle/enm_pfb_37.ab`, 규정 표 `accrit[critical-hit]`): 자기 표식(`accrit[critical-mark]`, 출처별)이 없는 유닛에 내는 피해(`ON_OUTPUT_DAMAGE`)는 ×`CriticalHit.damage_scale`(2), 그 유닛에 영구 표식과 `CriticalHit.duration`(5)초 치료 불가(`accrit[heal-free]`, HEAL_FREE). `Skills/Critical`(공식 클라에서 확인: `MeleeAttack` `Attack_B` + `EnemySkill` COMBAT 가족·쿨 0, 트리거 = 저지한 유닛(`BlockedSelector`) 중 이 적의 표식이 없는 것)은 공격 칸에서 막는 일반 공격(`Attack_A`) 대신 시전된다(`content/enemies/special.js kitCritic` — 2026-12-13 전에는 늘 `Attack_A` 휘두름): 그 클립의 OnAttack 프레임에 공격력 ×`_atkScale` 1 물리 공격, 표식은 피해 쪽 그대로. `_castLikeAttack` 1은 그 능력의 가족을 SKILL이 아니라 ATTACK으로 둔다(`EnemySkill.get_familyGroup` → `Ability.SetData`) — 그래서 공식은 일반 공격처럼 麻痹가 그 주문을 끊고(`Enemy.CanDoAbilitySpellOn`: ATTACK·COMBAT 가족만) `FilterAbilityFamily`가 공격으로 센다. 우리도 2026-12-13부터 그 주문(클립의 OnAttack)에서 麻痹를 본다(`skillCast` `likeAttack` → `content/enemies.js castSkill`이 `ai.js palsyInterrupt`를 부름 — 일반 공격의 타격과 같은 함수): 층 하나를 쓰고 시전이 끊기며(타격 없음, 스킬 쿨은 끊긴 시전처럼 다시) 麻痹震颤으로 선다. 이전에는 麻痹가 있어도 쳤다. 시험 `test/seasons-act3-enemies.test.js` 「假想敌：丛生: 麻痹 interrupts the Critical cast…」. 재발 방지: 원인 제거 — 추출이 `_castLikeAttack`을 읽음.
  - 쉐라그 설산 거인 「不眠雪山」 `enemy_9024_acsgnt`는 모든 웨이브의 `acsgnt` 가지로 들어오는 아군 유닛 — 쉐라그 6명 맹약의 소환물이라 적 키트가 아니라 「규정 맹약」 쪽(`STATS_ONLY`에 그 이유)이다.
  - 시험: 같은 파일 「纤核漂游者…」·「恶尘源石虫…」·「搏命享受者…」·「假想敌：丛生…」.
- **공격·스킬 자료**(2026-11-10): 지금 시즌에 없는 규정 적 96종의 투사체(`proj`)와 스킬 시전 방식(`skillCast`: 가족·시간 모드·`resetMain`)은 공식 클라 프리팹에서 읽는다 — EN 클라에 있는 것은 EN, 없는 것(가상적 보스·부품 등 18~20종)은 CN(`tools/local-extract/attack_timing.py`·`enemy_projectiles.py --season-new`, 지금 시즌 줄은 그대로). 그래서 새 보스의 스킬도 자기 쿨타임이 아니라 공격 차례에 시전된다. 클립 길이와 OnAttack 프레임(`attackAnim`, `skillCast`의 `dur`·`hit`)은 모델 스켈레톤에서(`data/assets.json`, 2026-11-11): 웹 모델(`spine`)이 있는 78종은 그것, 로컬 클라에만 있는 규정 자신의 17종은 `spineLocal` — 적 모델이 둘 다 있으면 공식 모델인 `spineLocal`이 먼저다(`tools/build-data.mjs enemySpine`; 웹 쪽은 다른 적의 대역 — 지난 시즌에도 있는 작열 원석충·폭염 원석충(`enemy_1305_mhslim`·`_2`)은 웹 대역인 원석충 모델의 클립 0.767초 대신 자기 모델의 1초·타격 0.667초). 공격하는 새 적은 모두 클립이 있다(없는 셋은 applyWay NONE: 충격지계(冲击之械) `enemy_9027_acfnca`·정체의 고치(淤困之茧) `enemy_9036_acweb`·「모의 보물」(“模拟宝藏”, 공식 한국어 이름 없음, 비공식 풀이) `enemy_9038_achest`). 가상적: 기계의 `SommonSquad`가 부르는 `Skill_1`은 모델 애니메이터(`Graphic`)의 `_animations` 표가 `A_Skill_1`로 바꿔(`B` 모드는 `_replaceAnimPairs`로 `B_Skill_1`) 그 클립 3.467초 동안 시전한다(2026-11-14, 「일반 공격 타이밍」 「적 클립의 키 표」; 전에는 `miss`로 시전 길이 0).
- **근거 자료**: 규정 표(fexli 공개 표)의 `battle/buff_template_data.json`에 위수협의 새 템플릿이 들어 있어, 새 적 버프의 노드는 이 표로 확인한다(캐시 `.cache/gamedata-act3autochess/`).
- **새 종류 재생(REBORN, 특수 적 「特训敌人·复苏」(공식 한국어 이름 없음) — 「首次被击倒后会重生」) 중 살카즈 후예 무리**(2026-11-11). 키트 `content/enemies/reborn.js`. 이름은 KR 표(`enemy_handbook_table`), 기생자만 CN 전용이라 비공식 풀이. 근거는 공식 클라 프리팹(본편 적은 `battle/enm_pfb_10.ab`·`_14.ab`, EN·CN 같음; 기생자는 CN `battle/enm_pfb_36.ab`)과 표 `buff_template_data`의 템플릿:
  - **재생은 소환**: 살카즈 후예 전사·기술자·체인 캐스터·원한자(`enemy_1222_dpvt`·`1223_dmech`·`1225_dkmage`·`1226_dklord`와 `_2`)는 `enemy_vampires[bloodsucker_summon]`, 폭격자·처벌자(`1361_dthrow`·`1362_dfat`와 `_2`)는 `enemy_dthrow_summon[dzoms]` — 둘 다 쓰러질 때(`ON_OWNER_KILLED`, 추락 `FALLDOWN`은 아님) 그 자리에서 남은 경로를 따라 재능의 `enemy_key` 하나(`SummonEnemiesFollowMyRoute`, 블랙보드 `delay`가 `_delayTime`을 덮음 — 공식 클라에서 확인: 전사·기술자·체인 캐스터·원한자·폭격자 1초, 처벌자는 `delay`가 없어 바로). 침묵이어도 나온다(두 템플릿 모두 침묵을 안 봄). 전투는 그 소환을 기다린다. 자리(2026-11-12, 공식 클라에서 확인 — `SummonEnemiesFollowMyRoute`·`…WithBuff`, `Scheduler.SpawnSummonedEnemyTrackedInGameMode`): `_useMapPosition`이 꺼져 있으면 쓰러진 자리에서 가장 가까운 통행 칸(`LitePhysicsUtil.FindNearestPassableTile` — `_passableMask` WALK_ONLY는 걸을 수 있는 칸, NONE은 아무 칸, 같은 거리는 행 순서로 먼저 것)의 **중심**, 거기에 소환마다 x·y 따로 균등 흔들림 ±(블랙보드 `offset_bound`, 없으면 노드의 `_randomOffsetBound`)을 더하고(`_ignoreOffset` 꺼짐, x를 먼저 뽑음) 경로가 그 점에 닿을 수 있을 때만 그 점을 쓴다(`Route.CheckReachable`). 살카즈 후예·폭격자·처벌자의 소환과 혈박(血珀) 0.1, 기생자의 「대군의 선물」·거대 바위 거미의 `SummonToken`·사육자 0. [추정·엔진: 소환된 적의 `_delayToBorn`(재생 조물 1초 — `Enemy.States.BornState`가 그 시간 동안 머묾)은 안 옮김 — 웨이브 적까지 모든 적의 등장 규칙이라(`routePreview.js`) 이 묶음에서 바꾸지 않음]
  - **생귀나르의 손길·자비의 손길·생귀나르의 축복·관대의 축복**(`enemy_1220_dzoms`·`_2`·`1221_dzomg`·`_2`, 「재생 조물」(重生造物)): 받는 물리·마법 피해 ×(1 − `dmg_res.damage_resistance` 0.9)(`damage_resistance`). 저지되는 동안(`BlockedToggleChecker` 최소 1, `_buffsToBlockee` `enemy_bloodsucker_block_cnt[control]`) 저지한 쪽 저지 수 +`buff_to_blocker.block_cnt`(1), 재생 조물마다 하나씩 최대 `max_valid_stack_cnt`(6). 모두 `enemy_bloodsucker_mark`를 지닌다(`CommonAbility/mark`) — 아래 두 오라가 이 표식으로 고른다.
  - **살카즈 후예 보급차·개조 보급차**(`1224_dsuply`·`_2`, SILENCE 줄): 전장 전체(`GlobalAuraAbility`, 표식 있는 적만) 재생 조물에 보급차 수 n(종류마다 따로, 최대 `max_valid_stack_cnt` 5)만큼 공격력 ×(1 + `atk` 0.1 × n), 재생 조물이 내는 피해마다 공격력 × `ep_damage_ratio`(0.1) × n 쇠약 손상(`ApplyElementDamage` DARK, `_multiplyWithBuffValidStackCnt`). 침묵된 보급차는 빠진다(`SilenceableTalent`).
  - **살카즈 후예 원한자·분노자**(`1226_dklord`·`_2`): 전장의 재생 조물 하나마다 자신 공격력 +`aura.atk`(0.15·0.25), 최대 `aura.max_valid_stack_cnt`(6). 침묵과 무관(일반 재능, NORMAL 줄).
  - **살카즈 후예 체인 캐스터·리더**(`1225_dkmage`·`_2`): 마법 공격에 공격력 × `epdamage.attack@ep_damage_ratio`(0.3) 쇠약 손상, 모두 `max_target`(4)명까지 튄다 — 마지막에 맞은 유닛에서 `projectile_range`(1.6) 안 가장 가까운 유닛, 한 번 튈 때마다 ×`chain.atk_scale`(0.6, 2026-12-02 표 — 전에는 0.85). 공식 클라에서 확인(2026-11-12): 투사체 `projectile_enemy_dkmage`는 `ChainLightningHitBehaviour` + `ChainedSelector` — 맞은 자리에서 가장 가까운 유닛을 먼저, 그다음 마지막 대상에서 가장 가까운 아직 안 맞은 유닛을 `max_target`까지 한꺼번에 고르고(`DoFindTargets`), 둘째부터 배율에 `atk_scale`을 곱해 `Projectile.ApplyAtkScaleToDamageNode`(`alsoApplyToElementDamage` 참)로 걸고 친다 — 쇠약 손상도 같은 배율로 준다.
  - **살카즈 후예 폭격자·파멸자**(`1361_dthrow`·`_2`): 탄이 대상의 자리로 가서(`_projectileDestination` 1) `Attack.attack@projectile_delay_time`(4)초 놓였다가 터져 그 자리 `projectile_radius`(1.1) 안 유닛에 쏜 때의 공격력 ×1 물리. 맞은 순간에는 피해가 없다.
  - **살카즈 후예 처벌자·징벌자**(`1362_dfat`·`_2`, SILENCE 줄 `StunAttack`, `spCost` 3): 공격 3번 뒤 다음 공격 대신 저지자와 1칸 원(`Skills/StunAttack/Selector` CircleRange 1 — 범위 선택이라 유닛 충돌체가 원에 닿으면) 안 유닛 모두(`EnemyBlockerOrAdvancedSelector`: 저지자 먼저, 그다음 범위, `_limitTargetNum`이 꺼져 있어 수 제한 없음 — 공식 클라에서 확인)에 공격력 ×1 물리 + `stun`(4)초 기절. 이 공격은 스킬 시전이다(2026-11-12, 공식 프리팹 `Skills/StunAttack`: `MeleeAttack` `_animKey` Skill·`_waitForAttackEvent` 1·`_selectTargetSource` 1 FROM_OWNER): 일반 공격마다 SP 1, 3이 차면 다음 공격 차례에 일반 공격 대신 시전한다(「적 스킬 = 일반 공격 차례」, `skillCast` — 공격·전투 두 가족, `Skill` 클립 1.6초 그대로 서 있음). 대상은 시전을 시작할 때 고르고(그 사이 쓰러지거나 물러난 유닛은 빠짐), 피해와 기절은 클립의 공격 이벤트(0.567초)에 난다. 시전은 fx `enemySkill`(ability `StunAttack`)과 시전 끝까지의 `skillAnimUntil`로, 준비 표시(프리팹 `ReadyEnemySkillEffect` `enemy_dfat_skill_hint`)는 fx `enemySkillReady` — SP가 찰 때 켜고 시전이 끝나거나 끊길 때 끔(공식 클라에서 확인: `OnCastFinish`·`OnDetach`에 지우고, 시작에 지우는 `_stopBeforeCast`는 0) — 로 화면에 알린다(지금까지는 4번째 일반 공격에 얹어 그 공격 클립 안에서 바로 났다). 침묵이면 시전하지 않고 일반 공격만 한다. 침묵 중의 일반 공격도 SP를 채운다(2026-11-12, 공식 클라에서 확인: 공격마다 `Entity.OnOutputAttackOrHeal` → `SpController._RecoverMp`, 막는 것은 `spRecoverStopped` = 이상 상태 `SP_RECOVER_STOPPED`(1)뿐이고 침묵 `SILENCED`(12)는 아님 — 악단 무리의 SP 카운터도 같음) — 그래서 침묵이 풀린 뒤 첫 차례에 시전.
  - **살카즈 후예 기술자·리더**(`1223_dmech`·`_2`): `charge_gunctrl`(伦蒂尼姆城防副炮 충전)은 전장에서 `gunctrl` 꼬리표가 붙은 유닛만 고르는데(`AdvancedSelectorWithTagAndBuffKey`) 이 모드엔 그 장치가 없어 시전하지 않는다.
  - **신생 혈족**(`1360_dfello`): 마법, 피해 ×|`DamageUp.scale_ratio` 0.2 × 대상이 지금 저지한 적 수 + `add_on` 1|(`enemy_dfello_damge_up`), 준 피해 × `vampire.heal_scale`(2.2)만큼 자신 회복(`enemy_dslime_vampire` `HealViaDamage`), 쓰러지면 블러드 앰버 `Summon.cnt`(1)(`enemy_dfello_summon[dseed]`). 원거리 `Attack`은 `enemy_bmbcar1_passive`를 지닌 유닛만 골라 이 모드에선 저지한 쪽만 `Combat`(탄 없음)으로 친다 — 데이터 `proj`도 없다(「일반 공격 타이밍」 돌격자 대장 문단).
  - **살카즈 후예 기생자(萨卡兹子裔寄生者) `enemy_9030_acpara`**(규정 전용, SILENCE 줄): 오라(`AuraAbility`, 반경 `Aura.range_radius` 1.5, 자기 편·모든 이동, 자신 빼고 — `_selfOption` EXCLUDE —, 생귀나르의 손길 `enemy_1220_dzoms`도 빼고 — `SingleIdTargetValidator` `_reverse`, 블랙보드 아님) 안 적이 쓰러지면 바로 그 자리에서 그 적의 남은 경로로 생귀나르의 축복(`Aura.enemy_key`) 하나(`acpara[core]`). 쓰러진 것이 생귀나르의 축복이면 없다(템플릿 `FilterId`가 블랙보드 `enemy_key`로 거름). 침묵이면 없다.
  - 시험: `test/seasons-act3-enemies.test.js` 「萨卡兹子裔战士…」~「萨卡兹子裔寄生者…」 아홉(기제마다 되돌리면 실패).
- **재생(REBORN) 나머지: 변이 짐승·해양 생물·기사단**(2026-11-11). 키트 `content/enemies/reborn.js`(같은 종류 파일). 이름은 KR 표. 근거는 공식 클라 프리팹(`battle/enm_pfb_7.ab`·`_17.ab`·`_6.ab`, EN 클라)과 표 `buff_template_data`의 템플릿:
  - **변이된 샌드비스트·바위 거미·거대 바위 거미와 α**(`enemy_1131_sbeast`·`1132_sarchn`·`1133_harchn`와 `_2`, SILENCE 줄): 쓰러지면(`deathrattle_sum[walk_only]`: `ON_OWNER_KILLED`, 침묵이 아닐 때, 추락 `FALLDOWN`은 아님) `deathrattle.delay`(0.2)초 뒤 그 자리에서 남은 경로로 `deathrattle.enemy_key` `deathrattle.cnt`(2·3·4)마리 — 오리지뉴턴트 생물 `enemy_1137_plasm`(α는 오리지뉴턴트 악성 종양 `1138_tumor`). 날아가는 투사체(`projectile_enemy_sbeast` 등)는 그림뿐. 자리는 위 살카즈 후예 줄대로 그 칸의 중심 ± `deathrattle.offset_bound`(0.2), 마리마다 따로(2026-11-12, 공식 클라에서 확인; 이전: 0.2 간격으로 한 줄).
  - **변이된 거대 바위 거미·α**: 위에 더해 `SummonToken`(SILENCE 줄, `AlwaysTrigger`, 쿨타임 5초·처음 5초) — 공격 차례에 `Skill` 클립을 시전하고 그 클립의 공격 이벤트(`hit` 0.567초)에 자기 자리·경로로 `enemy_key` 하나(`harchn[sum_token]`). 이벤트 전에 끊기면(기절 등) 없다(`_waitForAttackEvent`).
  - **오리지뉴턴트 악성 종양**(`1138_tumor`): 저지되는 동안(`BlockedToggleChecker` 최소 1) 저지한 쪽 공격 속도 ×(1 + `atkSpeedDown.attack_speed` −0.8)(`tumor_t_buff_blocker`, ATTACK_SPEED MULTIPLIER — 엔진 `aspdPct`: (기본 + 더하기) × (1 + Σ)), 여럿이 막혀도 하나(최대 중첩 1). 재능은 `SilenceableTalent`이지만 침묵 면역이고 표의 줄이 NORMAL이라 늘 켜져 있다. 오리지뉴턴트 생물은 능력 없음(`STATS_ONLY` 'plain').
  - **소핵의 퇴적자**(`1434_dsshel`): 쓰러지면(`dsshel_t_1` `SpawnTokenOnTargetTileWithCondition`) 자기 칸에 증식 갑각(`trap_156_dsshell`, 아군 쪽 함정 — 공식 `character_table` 0단계 HP 3000·방어력 320·마법 저항 0·저지 수 20, 우리 자료에 없어 키트 상수)을 세운다 — 근접 배치 칸·저지대·이동 비용 1(장애물 아님)·출발/도착/텔레포트 칸 아님이고, 유닛이 서 있지 않을 때. 엔진의 장치 유닛(`spawnDevice`)이라 적을 저지하고 맞는다. 갑각의 칸은 나무 상자처럼 「장애물 같은 칸」이다(2026-11-12, 공식 클라에서 확인: 갑각 프리팹 `TrapMode`의 `_tileOptions.overrideObstacleLikeMoveCost` — 나무 상자 `trap_001_crate`와 같은 표시; 표 문구 「甲壳可以影响敌人移动」): 적은 이동 비용 1000으로 돌아가고 다른 길이 없을 때만 들어와 저지된다(`crate` 장애물, 부서지면 칸이 돌아옴). 저지 반경은 프리팹 `_blockRadiusSquare` 0.5 — 지상 저지와 같은 0.7071(장치 기본 0.4472가 아님, `spawnDevice` `blockRadiusSq`). 스킬(위에 원거리 오퍼레이터 배치, 부서지면 재배치 −35 %)은 전투 중 배치가 없는 이 모드에서 쓸 데가 없다.
  - **복핵의 해류사자**(`1438_dspred`, SILENCE 줄, 2026-11-12 — 이전: 「갑각 없음」 `STATS_ONLY`): 증식 갑각을 먹는다(프리팹 `Skills/0`·`1`, 공식 클라에서 확인). 스킬 `0`은 두 가족의 적 스킬로 `SelectorTrigger` — 상대편 증식 갑각(`trap_156_dsshell_passive`를 지닌 유닛) 하나가 그 원에 닿으면(`_scaleble` 원 1.5 × 블랙보드 `range_radius` 0.35 = 0.525, 갑각 충돌체 0.25까지 — 저지되기 직전 0.775부터); 쿨타임 1000000초·처음 0초라 한 번. 공격 차례에 시전하면 그 버프(`dspred_tr_1`, 먹은 표식이 없을 때)가 곧바로 그 갑각에 스킬 `1`을 시전한다(`dspred_tr_1[blockee]` `TriggerEnemySkill`, `_interruptCurAbility`). 스킬 `1`: `Skill` 클립(`_timeMode` 1, 2.6초) 동안 제자리, 클립에 공격 이벤트가 없어 효과는 클립 끝(집양자 줄과 같은 `WaitForNextEvent` 상한) — 갑각이 아직 있으면 곧바로 죽이고 먹은 표식(`dspred_tr_1[kill]`), 이어서(`BuffAfterAffecting` `dspred_tr_1[switch_mode_2]`) 모드 `1`(B_ 클립, 일반 근접 공격, 스킬 없음)과 영구 `dspred_tr_1[attribute]` — 최대 HP ×(1 + 0.6)·공격력 ×(1 + 0.4)(MULTIPLIER, HP 비율 유지). 배율은 블랙보드에서 속성 이름으로 찾는다(`Buff._LoadAttributesModifier`: `HGString.Enum2Str` = 열거 이름, 대소문자만 무시하고 같은 키 — `Blackboard._TryGetNumber`; 공식 클라에서 확인): `ATK`는 스킬의 `atk` 0.4를 찾지만 `MAX_HP`는 표가 `maxhp`로 적어 못 찾고 템플릿의 0.6을 쓴다(표의 0.7이 아님). 클립 끝 전에 끊기면(기절 등) 먹지 않고, 스킬 `1`은 한 번뿐(`_maxTriggerTime` 1)이라 다시 하지 않는다. 침묵이면 시전하지 않는다. 화면: fx `enemySkill` ability `0` 다음 곧바로 `1`, 시전 끝까지 `skillAnimUntil`, 먹을 때 `setForm` `1`(fx `phase`, 모드 `1`의 `B_*` 클립 — 2026-11-12), 버프 `fxTag` `buff:dspred_tr_1[attribute]`(이펙트 `enemy_dspred_buff_01`).
  - **원핵의 악생자·이형의 악생자**(`1439_dslntf`·`_2`, 2026-11-12 증식 갑각 몫, 공식 클라에서 확인): 임전 상태(`dslntf_tr_1`: 이동 속도 × `0.move_speed`, 모드 `1`, PlayAudio `Awake`)는 첫 피해에 더해 증식 갑각에 저지될 때도(`ON_OWNER_BLOCKEE_CHANGED`, 저지자가 `trap_156_dsshell[core]`를 지님) 들어간다. 모드 `1`의 재능 `3`(오라, 반경 `3.range_radius` 0.5 — 상대편 모든 종류·직군, 충돌체가 닿으면)이 닿은 증식 갑각마다 `dslntf_s_1[block]`: 자기 최대 HP × `3.hp_ratio`(0.2) 진실 피해(`DamageViaMaxHpRatio`가 블랙보드 `hp_ratio`를 읽음, `_multiplyByKey` 꺼짐)와 이펙트 `enemy_dslntf_buff_02`, 그 갑각은 곧바로 죽는다. 모드 0(잠든 상태)에서는 갑각 옆에 있어도 부수지 않는다. 화면·소리: 임전은 kitHit `dslntf:awake`와 `setForm` `1`(fx `phase`, 모드 `1`의 `Skill_*` 클립)·`ab:combat`의 `fxTag` `buff:dslntf_tr_1[aura_effect]`(2026-11-12), 부숨은 kitHit `dslntf:break`.
  - **온핵의 사육자·이형의 사육자**(`1437_dsfull`·`_2`): 나올 때(`dsfull_tr_1` `ON_BUFF_START`) 무엇을 낳을지 굴려 `dsfull_tr_1[derived][1]`·`[2]`·`[3]`을 자신에게 건다(이펙트 `enemy_dsfull_buff_01`·`_04`·없음 — 버프 `fxTag`로 화면에; 2026-11-12, 이전: 쓰러질 때 굴림), 쓰러지면(그 버프의 `ON_OWNER_KILLED`, 사망 이유를 안 거름) 그 칸의 중심에서 남은 경로로 그 한 마리 — `0.prob1`(0, 2026-12-02 표 — 전에는 0.2)이면 `0.enemy_1`(소핵의 퇴적자), 아니면 `0.prob2`(0.5·0.7)이면 `0.enemy_2`(궤핵의 집양자·이형의 집양자), 아니면 `0.enemy_3`(단핵의 포식자·이형의 포식자) — 겹친 `RandomAction`이라 실제 0 / 50 / 50 %(α 0 / 70 / 30 %; 전에는 20 / 40 / 40 %, α 20 / 56 / 24 %). 나온 적은 이동 속도 ×(1 + `0.move_speed` 2) 영구(`dsfull_tr_1[speed_up]`, MOVE_SPEED MULTIPLIER).
  - **궤핵의 집양자·이형의 집양자**(`1436_dsdivi`·`_2`, SILENCE 줄): HP가 처음 `0.hp_ratio`(0.5) 아래로 내려가면(`dsdivi_tr_1[listener]` `ON_APPLIED_MODIFIER`; 침묵이면 아무것도 안 하고 기다림 — 다음 변화에서 다시 봄) 하던 시전을 끊고 스킬 `0`(`TriggerEnemySkill`, 쿨타임 없음 — `NeverTrigger`)을 시전한다: `Skill` 클립(1.833초) 동안 제자리(`BuffDuringCastingFixed` UNMOVABLE_PRIVATE), 그다음 자신의 복제(스킬 `enemy_key` = 자기 키) 하나가 자기 경로로 — HP 비율을 그대로 받고(`CopyHealth` 비율) 분열 표식(`dsdivi_tr_1[split_mark]`)이 있어 다시 갈라지지 않는다. 원본도 감시가 끝나 한 번뿐. 그 클립에는 공격 이벤트가 없어 복제는 클립이 끝날 때 나온다(2026-11-12, 공식 클라에서 확인: `AnimatedActionToTargetAbility` `_waitForAttackEvent` 1 → `EasyToStartAbility.WaitForNextEvent`의 대기 상한이 시전 길이 `m_cachedDuration`). 복제 자리는 위 살카즈 후예 줄대로 칸 중심 ± 스킬의 `offset_bound`(0.3).
  - **블러드보일 정예 기사단원**(`1103_wdkght_2`): 자기 편 전체(`GlobalAuraAbility`, `TargetValidator` `targetSide` 1, 모든 이동)에 거는 표식(`enemy_wdkght_t`)으로, 그 적이 쓰러질 때마다(`ON_OWNER_KILLED`) 자신에게 1중첩 — 공격력 ×(1 + `enhance.atk` 0.1 × n)(MULTIPLIER)·공격 속도 +`enhance.attack_speed` 5 × n(ADDITION), 최대 `enhance.max_stack_cnt`(10). 가득 차면 다음 공격 직전(`enemy_wdkght_t[switch_mode]` `ON_BEFORE_ATTACK`, 상태 기계 재시작 없음) 모드 `Rage`로 — 같은 근접 공격, `Skill` 클립. 중첩을 가득 채운 그 처치 때 `wdkght_t[effect]`(이펙트 `enemy_wdkght_skill_01_start_03`, 영구)도 건다(`enemy_wdkght_t`: `FilterByBuffStackCount` EQUALS `max_stack_cnt` 뒤 `CreateBuff`) — 버프 `fxTag`로 화면에(2026-11-12).
  - **블레이드헬멧 견습 기사단원·'좌완의 기사' 타이터스 토폴라**(`1104_lfkght`·`_3`): `AtkDesWeaken`(SILENCE 줄, 쿨타임 25·10초, 처음도 같음; 공격 차례에 `Skill_1` 클립) — 전장 전체(`GlobalRange`) 오퍼레이터 쪽, 모든 이동 방식에서 공격력이 가장 높은(`_postFilter` ATK_DES 17) 유닛 하나, 그 약화(`lfkght_s[weaken]`)가 이미 있는 유닛은 빼고(`_buffKeyExcluded`) — 클립 이벤트(0.4초)에 공격력 ×(1 + `atk` −0.5)(FINAL_SCALER) `duration`(25)초. 견습 기사단원은 쿨타임 + 시전이 약화보다 길어 다음 시전에 같은 유닛을 다시 고를 수 있다. **재생**(`RebornTalent`, 한 번): `reborn.duration`(5)초 뒤 HP 전부로 일어선다 — 블랙보드 `hp_ratio`가 없으면 1(공식 클라에서 확인: `RebornTalent.AssignData`의 기본값, `Unit.DoReborn`이 최대 HP × 그 비율). 프리팹의 `_hpRechargeRatio` 0.2는 그 비율이 아니다. 재생 모드 `_modeIndex` 1은 모드가 하나뿐이라 바뀌지 않는다.
  - 엔진: 공격 속도 곱(`aspdPct`, `units.js _recalc`)을 더함 — 지금까지 쓰는 버프가 없어 다른 판은 그대로.
  - 시험: `test/seasons-act3-enemies.test.js` 「变异沙地兽…」~「锋盔骑士团学徒 / “左手”泰特斯·白杨…」 여덟(기제마다 되돌리면 실패).
  - 시험(증식 갑각, 2026-11-12): 같은 파일 「赘生甲壳: an obstacle-like tile…」·「复核洋流使者…」 둘·「元核孽生者…」 둘(기제마다 되돌리면 실패).
- **새 종류 정예(CRITIC, 특수 적 「特训敌人·精锐」(공식 한국어 이름 없음)) 중 빙원 가드 무리·마테오 무리·패스파인더 무리·악단 무리·투석기 무리·영혼의 유해 무리**(2026-11-11·12). 키트 `content/enemies/critic.js`. 종류 자체에 걸린 규칙은 없다(`activity_table` `enemyInfoDict` CRITIC은 도감의 종류별 적 목록일 뿐). 이름은 KR 표. 근거는 공식 클라 프리팹(EN 클라 `battle/enm_pfb_9.ab`·`_10.ab`·`_15.ab`·`_16.ab`, 투사체 `battle/prefabs/[uc]projectiles.ab`)과 표 `buff_template_data`의 템플릿:
  - **빙원 가드·빙원 가디언**(`enemy_1191_krgrg`·`_2`, SILENCE 줄): 쓰러지면(`projectile_on_killed` → `projectile_enemy_krgrg`, 침묵이면 없음) 그 자리에 투사체가 놓이고, 이동이 없는 LIMITED 수명(`_lifeTime` 1.2초, `_alwaysReachInTheEnd`·`_onlyCheckHitWhenReachTarget` — 위 「오퍼레이터 투사체」의 로즈몬티스 S2와 같은 읽기)이 끝날 때 반경 1.65(그 투사체의 `CircleCollider2D`) 안 **양쪽** 지상 유닛(`HitBehaviour` `targetSide` 3 = `SideType` BOTH_ALLY_AND_ENEMY, `targetMotion` 1)에 공격력 ×`boom.atk_scale`(1.3·1.5) 마법 스플래시와 `boom.cold`(5)초 한기(`enemy_krgrg_boom`: 오퍼레이터에게 `e2c_cold`, 적에게 `c2e_cold` — 적의 두 번째 한기는 빙결). 전투는 그 폭발을 기다린다. 같은 편은 `TargetOptions._VerifyAdvanced`가 `isAllyTargetFree`(이상 상태 ALLY_TARGET_FREE)만 거른다 — 은신·무적 적도 든다(무적은 피해가 스스로 막힘; 2026-11-12, 공식 클라에서 확인 — 우리도 그대로). [추정·엔진: 엔진의 선택 불가(재생 중·공중의 리더)를 빼는 것 — 그 상태의 이상 플래그는 안 읽음] 실균형 중에는 `unbalanced_bleed.damage`(80·50)를 `interval`(0.066)초마다 잃는다 — 아크라이트 레인저와 같은 그래프(`enemy_krgrg_bleed` = `enemy_cbjedi_bleed`)라 같은 코드(`archetypes.js unbalancedBleed`). 실균형은 나온 때부터 1초마다 본다(2026-11-14, 공식 클라에서 확인: 특성 버프 `krgrg_t_1[bleed]`·`enemy_cbjedi_bleed`의 `triggerInterval` 1·`waitFirstTriggerInterval` — 이전: 매 틱): 확인 때 실균형이면 출혈 버프(`periodic_damage_without_modify`, 첫 피해는 `interval` 뒤)를 걸고(이미 있으면 그대로), 아니면 끝낸다. 그래서 출혈은 실균형보다 최대 1초 늦게 시작해 최대 1초 더 가고, 두 확인 사이에 끝나는 짧은 실균형(0.8초 밀기 등)은 피를 안 흘린다. 시험 `test/sim/unbalance.test.js` 「弧光锋卫 bleeds…」.
  - **전선 개척자**(`1406_chghmr`, SILENCE 줄): 나올 때와, 저지가 풀릴 때마다(`enemy_chghmr_t` `ON_OWNER_BLOCKEE_CHANGED`, 저지 안 됨) 표식(`enemy_chghmr_damage_up[mark]`)이 없으면 받는다. 표식이 있으면 스킬 `PowerHit`(`_familyMask` 3, 자기 표식을 보는 선택자)로 공격 대상 — 사거리가 없어 저지자, 없으면 시전 안 함 — 을 자기 클립(`Skill` 2.767초, 이벤트 1.9초)으로 치고, 시전 동안 공격력 ×(1 + `atk` 0.8)(`BuffToOwnerDuringAbility`, ATK MULTIPLIER), 이벤트에 표식을 지운다. 그래서 막힐 때마다 첫 공격이 강타다. 재능의 `sheltr_atk_scale`은 엄폐물(`trap_sheltr`) 상대로, 규정 전장에 없다.
  - **속사 경량 석궁병·속사 파워 석궁병**(`1403_gunsho`·`_2`, SILENCE 줄 `CrossAttack`, ATTACK 계열 — 저지 중엔 시작 안 함): 직격 — 자기 칸의 행·열 전체(`CrossTileRange`: 공식 클라에서 확인, `CheckTargetIn`이 같은 행이나 같은 열이면 참 — 거리 제한 없음)에서 중장 석궁 습격자와 같은 오프셋(X −0.5~0.5 / Y −0.5~0.1)으로 고른 가장 가까운 유닛에, 클립 이벤트(1.033초)부터 `_triggerDelta` 0.1초 간격으로 화살 1 + `_additionalTimes` 2 = 3발(블랙보드 `times` 없음). 화살은 `projectile_enemy_gunsho`(FIXED_DIRECTION, 처음 닿는 유닛에서 멈춤)로 물리 공격력 ×1. 화살은 MUZZLE에서 나간다(2026-11-12, 공식 클라에서 확인 — 이전: 몸 중심): 대상 쪽 방향이 고르는 클립(`Skill`·`Skill_Down`·`Skill_Up`, 가장 가까운 네 방향 축)의 1.033초(세 발 내내 같음) `Muzzle` 뼈를 Graphic(0, −0.2, −0.06)·0.27·X −30°로 판에 내린 자리 — 옆 0.603 앞·0.404 위, 아래 0.452·−0.126, 위 0.236·0.745칸(중장 석궁 습격자와 같은 Graphic, `critic.js GUNSHO_MUZZLE`).
  - **마테오의 근위병**(`1409_bdguad_2`): `CrossBomb`(SILENCE 줄, 쿨타임 15 — 2026-12-02 표, 전에는 10 — ·처음 2초): 같은 직격 고르기로 폭탄 `times`(2)발 — 클립(`Skill_1`)의 공격 이벤트마다 하나(`_waitAttackEventForAllAttacks`; 이벤트 1.867·2.033·2.233초 중 앞 둘). 폭탄 `projectile_enemy_bdguad`(FIXED_DIRECTION, `BoomerHitBehaviour`: 처음 닿는 유닛 — 반경 0.3 — 에서 터짐)이 `projectile_range`(1.1) 안 유닛에 물리 공격력 ×`atk_scale`(0.4, 2026-12-02 표 — 전에는 0.5). 저지되지 않은 동안(`BlockedToggleChecker`) 받는 물리·마법 피해 ×(1 − `DmgResist.damage_resistance` 0.4). 폭발 중심은 폭탄이 멈춘 자리다(2026-11-12, 공식 클라에서 확인: `BoomerHitBehaviour.DoSelectTargetToHit`이 0.3 원에 처음 유닛이 들면 그 자리에서 `Reached`·`Stop`, 폭발은 `HitBehaviour.OnProjectileReached`가 폭탄 자신의 원으로 고름 — 이전: 닿은 유닛 중심; 스플래시라 중점 판정이어서 닿은 유닛 옆 줄의 유닛은 대개 1.1 밖). 폭탄은 `_mountPointGroup` [MUZZLE, SPECIAL_0]의 n번째에서 나간다 — 첫째 `Muzzle_1`, 둘째 `Muzzle_2`(2026-11-12, 공식 클라에서 확인: `MultiRangedAttack.CreateProjectile`이 시전 횟수로 고름; 이전: 몸 중심). 자리는 `Skill_1`·`_Down`·`_Up`의 1.867·2.033초 뼈를 위 석궁병 줄과 같이 내린 것(`critic.js BDGUAD_MUZZLES`). 그 능력은 `_emitToInputPosWhenTargetIsInvalid`가 켜져 있어 둘째 발의 대상이 없으면 입력 자리(처음 대상이 있던 곳)로 쏜다 — 우리도 그 자리로 쏨.
  - **용맹한 척탄병**(2026-12-02 표에서 빠짐 — 키트는 두고, 시험은 표에 없는 동안 건너뜀: `test/helpers/act3LeftTables.js`)(`1405_boomer_2`, SILENCE 줄): 저지되지 않고 침묵이 아닐 때 처음 피해를 받으면(`enemy_boomer_skill_trigger` `ON_TAKE_DAMAGE`) 모드 `D2L`(상태 기계 재시작)로 — 거기서 스킬 `Bomb`(`AlwaysTrigger`, 한 번, `_ignoreSilence`)이 `Skill_1` 클립 이벤트(0.567초)에 `projectile_enemy_boomer`를 오른쪽·위·왼쪽·아래 네 방향으로(`NoTargetRangedAttack` `_projectileNum` 4, 270°), 각각 처음 닿는 유닛에서 터져 `projectile_range`(1.1) 안에 물리 공격력 ×`atk_scale`(2). 시전이 끝나면(`enemy_boomer_switch2light`) 모드 `Light` — 이동 속도 +`Light.move_speed`(0.7)·무게 +`Light.mass_level`(−2)(둘 다 ADDITION), 자기 근접 공격. 폭발 중심은 폭탄이 멈춘 자리(마테오의 근위병 줄과 같은 `BoomerHitBehaviour`, 2026-11-12 공식 클라에서 확인).
  - **패스파인더 스나이퍼·패스파인더 진지 파괴자·패스파인더 전달자**(`1213_mtrsnp`·`1216_cansld`·`1219_mtrbty`, 도감 줄은 일반 — 침묵과 무관): 탄약 = SP(`spData` INCREASE_WITH_TIME, 증가 0 — 처음 `initSp` 1·2·1발, 이 모드에서는 다시 안 참; HUD는 탄환 칸으로 `_showSpAsBulletMode` — ui.md 「전투 화면 UI」 ② 「적의 탄환 칸」). 프리팹 모드 둘(`Default`·`HeadShot`)과 재능 `ShotBuff`의 버프가 오간다:
    - `enemy_spmode_check`(셋 다, `ON_BEFORE_ATTACK`): SP ≥ 1이고 첫 모드면 `HeadShot`, 아니고 `HeadShot`이면 첫 모드로 — 나가려던 공격 대신 새 모드의 공격이 다음 틱에 나간다(위 「적의 모드 전환」, 2026-12-12 고침: 전에는 옛 모드로 한 대 친 뒤 바꿔 탄약보다 한 발씩 더 쐈다). 그래서 **탄약 하나에 `HeadShot` 하나**다 — 스나이퍼는 첫 공격이 `HeadShot`, 그 뒤 보통이고, 진지 파괴자는 포탄 둘, 전달자는 하나(도감 「최대 탄약」 1·2·1).
    - `enemy_melee_and_ranged_spmode_check`(진지 파괴자·전달자, 0.1초마다): 저지되지 않고 공격 상태가 아닐 때(`CheckUnitInAttackState` — 시뮬은 휘두름·시전 중이거나 쿨타임 중 사거리 안 대상이 있을 때를 공격 상태로 봄) SP ≥ 1·첫 모드면 `HeadShot`, SP < 1·`HeadShot`이면 첫 모드. 그래서 탄이 있으면 나오자마자 원거리로 쏘고, 다 쓰고 대상이 없으면 첫 모드로 걷는다.
    - `HeadShot` 공격 능력(`blackboardPrefix` headshot_)은 공격력 ×`shotbuff.attack@headshot_atk_scale`, 공격 이벤트에 SP `headshot_sp`(−1)(`BuffToOwner` `enemy_spmode_sp_reduce` → `ModifySp`). 첫 모드: 스나이퍼는 보통 원거리(`projectile_enemy_mtrsnp`)와 저지자 근접(`Attack_2`), 진지 파괴자·전달자는 `_combat` 근접뿐 — 저지자만 친다.
    - 스나이퍼: `projectile_enemy_mtrsnp_headshot` 물리 ×2. 진지 파괴자: `projectile_enemy_cansld`(PARACURVE 초속 4, 공격 때 대상 자리로)가 닿을 때 3 × 3 상자(그 투사체의 `BoxCollider2D`, `HitBehaviour` `targetMotion` 3 = 지상·공중, 위장 무시) 안 유닛 모두에 물리 ×1, 대상이 죽어도 떨어짐(`_alwaysHitTraceTargetInTheEnd`). 전달자: `projectile_enemy_mtrbty` 마법 ×1.5와 맞은 유닛에 버프 `disarmed_and_cant_use_skill`(공식 클라 버프 표: 버프 키 `disarmed`, 이상 플래그 DISARMED + SILENCED, 길이 `headshot_disarmed_duration` 15초) — 일반 공격도 스킬도 못 씀, 저항으로 줆. 고르기는 `SecondaryFilterAdvancedSelector`(`_buffKey` disarmed, `_withoutThisBuff`): 대상 하나일 때 `OnPostFilter`가 그 버프 없는 후보가 있으면 그것만 남기고, 없으면 그대로(공식 클라에서 확인).
    - 사거리는 표 `rangeRadius`(2·2.5·2.5): 공격 범위의 `CircleRange.InitCollidersIfNot`이 옵션의 `rangeRadius`(≥ 0)로 충돌체 반경을 덮어씀(공식 클라에서 확인; `_scaleble`이면 곱). 진지 파괴자 프리팹의 3.5·전달자의 2.0은 그 앞의 기본값이다.
    - 진지 파괴자·전달자의 `headshot_trapdamage`(고정 마법 피해)는 `TAG_TRAP_WPNSTS`(젤라토 머신 `trap_057_wpnsts`) 장치에만 — 규정 판에 없음.
  - **악단 무리 — 잔당 악단·위치킹 악단 호르니스트·클라리네티스트·드러머**(`1373_ltnhor`·`1375_ltnclr`·`1376_ltndru`와 `_2`): **변주(격앙 변주·침울 변주)는 이 모드에서 꺼져 있다.** 재능 `switchMode`(`PassiveBuffAbility`)가 거는 `enemy_act29side[siwtch_mode_enthu]`(호르니스트·드러머)·`[siwtch_mode_depressed]`(클라리네티스트)와 `[switchmode_buff_creator]`는 시작할 때 환경 시스템 `env_008_act29side_audio_type_switcher`를 찾고(`CheckContainsEnvSystem`), 없으면 그 자리에서 끝난다 — 모드 전환·`buff_enthu`/`buff_depressed` 수치(블랙보드 `switchMode.enemy_act29side[…]`)·변주 모드 능력이 없고, 앞의 것이 장식 `[enthu_fx_deco_only]`(이펙트 `common_radical_01`)·`[depressed_fx_deco_only]`(`common_gloomyl_01`)만 남긴다(파생 아님, 계속). 규정 전장 파일(`levels/activities/act1autochess`의 `level_act3autochess_*` 전부)과 `activity_table` act3autochess의 버프 어디에도 그 시스템이 없다. 시뮬은 그 장식을 버프(`fxTag` `buff:enemy_act29side[…]`)로만 낸다.
    - SP(호르니스트·드러머, `spData` maxSp 2): 일반 공격이 칠 때마다 +1 — 호르니스트는 `enemy_ltnhor[charge_sp]`(`Combat`·`Attack` 능력의 `BuffToOwner`, `ON_SPELL_ON`: `ModifySp` +1; spType INCREASE_WITH_TIME은 증가 0), 드러머는 INCREASE_WHEN_ATTACK. 스킬 시전은 세지 않는다. 스킬(`EnemySkill` `_familyMask` 3, 저지돼도)은 SP = `spCost`(2)에서 시전하며 쓴다 — 공격 둘, 그다음 스킬(KR 도감 「2회 공격 후, 다음 공격 시」).
    - 호르니스트(SILENCE 줄): `attackTwoTarget` — 사거리 1.5 안 대상이 있을 때(`SelectorTrigger`) `Attack` 클립의 `RangedAttack`으로 최대 2명(`BlockedOrAdvancedSelector` `_maxNum` 2: 저지자 먼저, 그다음 공격 순서), 각각 `projectile_enemy_ltnhor`로 클립 이벤트(0.667초)에 물리 공격력.
    - 클라리네티스트(근접 — `Combat` 능력뿐, 저지자만): 재능 `atkboostCore` — 저지되지 않은 동안(`atkboostChecker`의 `BlockedToggleChecker`가 거는 `enemy_ltnclr[blocked_flag]`가 없을 때) 0.5초마다(`enemy_ltnclr[boost_atk]` `triggerInterval`) `enemy_ltnclr[atk_boost_stack]` 하나 — 공격력 FINAL_ADDITION `atkboostCore.atk`(30), `max_stack_count`(30)까지. 공격이 끝날 때(`enemy_ltnclr[revert_atk]`, `ON_CAST_END`) 모두 지운다 — 걸어온 뒤 첫 공격이 그만큼 세다. `atkboostCore.attack@stun_duration`의 기절은 침울 변주 모드의 공격이라 여기서는 없다.
    - 드러머(원거리 마법): 표 `rangeRadius`가 −1이라 사거리는 프리팹의 1.5(`Combat`·`Attack`·`Skills/aoeAttack` 선택자의 `CircleRange` 충돌체 — `CircleRange.InitCollidersIfNot`은 음수면 원래 반경, 위 패스파인더 줄). SILENCE 줄 `aoeAttack`(`AlwaysTrigger`, `_allowNoTarget`): `Attack` 클립, 클립 이벤트에 `enemy_ltndru[AOE]`(수명 0.2초 — 블랙보드에 `duration_aoe` 없음)를 걸고 끝날 때(`ON_BUFF_FINISH`) `AOEDamage` `_radius` 2(블랙보드 `range_radius` 없음) 안 모든 유닛(지상·공중)에 마법 공격력. 그 0.2초 안에 드러머가 필드를 떠나면(쓰러짐·도달) 폭발은 그 순간 그 자리에서 난다(2026-11-12, 공식 클라에서 확인: 떠나는 적의 버프를 끝내는 `Enemy.FinishMe` → `Entity.OnFinish` → `BuffContainer.Clear` → `Buff.OnFinish`가 `ON_BUFF_FINISH`를 돌리고, `Buff._RunActions`는 주인이 살았는지를 칸 채우기에만 씀; 이전: 안 남).
  - **투석기 무리 — 투석기·유탄포**(`enemy_1388_wingnt`·`_2`, 도감 줄은 일반 — 침묵과 무관): 프리팹 모드 둘. `Default`의 능력은 하나(`_attack`·`_combat` 같음) — `A_Attack` 클립의 `RangedAttack`, 사거리는 표 `rangeRadius` 0(applyWay MELEE) 대신 `rawRangeRadius` 2.5(선택자 `CircleRange` × 그 값), 지상·공중, 저지자도 — 로 눈덩이 `projectile_enemy_wingnt`(PARACURVE 초속 4, 대상이 죽어도 떨어짐 `_alwaysHitTraceTargetInTheEnd`)를 던져, 닿을 때 그 투사체의 `BoxCollider2D` 둘(1 × 3·3 × 1, 십자 — 대상 칸과 옆 네 칸) 중 하나에 충돌체가 닿는 유닛 모두(`targetMotion` 3, 위장 무시)에 **마법** 공격력 ×`FirstAttack.attack@first_atk_scale`(1.5). 도감은 「물리」뿐이지만 그 `RangedAttack`의 `_damageType`이 MAGICAL(2)이고, PRTS도 「首次攻击…造成攻击力150%的法术伤害」(도감 누락을 보충한 문구) — 물리는 근접 쪽. `Normal` 모드(`B_*` 클립)는 저지자만 치는 물리 근접(`MeleeAttack`). 전환: 그 `RangedAttack`의 `BuffToOwner`가 `ON_SPELL_END`에 `enemy_wingnt_first_atk[succes_flag]`, `ON_CAST_END`에 `enemy_wingnt_t[check_mode]`를 걸고, 후자가 시작할 때 표식이 있으면 `Normal`로(`SwitchMode`, 상태 기계 재시작 없음) 바꾸고 표식을 지운다. `ON_CAST_END`는 시전이 어떻게 끝나든 난다(`AbilityStandard.OnCastEnd`가 끝난 이유와 상관없이 이벤트 3을 냄 — 공식 클라에서 확인) — 그래서 던진 뒤 기절해도 근접으로 바뀌고, 던지기 전에 끊기면 그대로 `Default`.
  - **제트 캐니스터·붐 캐니스터**(`enemy_1385_winbom`·`_2`): 일반 공격(`Default/Body/Flame`, `ThreePartChannelingAnimation`을 단 `MultiMeleeAttack`)은 `_timeMode` 3 — 공격 시간이 공격 간격이 아니라 재능 블랙보드 `Boom.attack@cooldown`(4초)(PRTS 「普通攻击不依赖攻击间隔」). `ThreePartChannelingAnimation.UpdatePlaybackSpeed`가 `Attack_Begin`(0.6초)·`Attack_End`(0.267초)를 그대로, 사이를 루프로 채우고(공식 클라에서 확인: 능력 시간이 두 클립 합보다 길면 배율 1, 루프 = 나머지), `_waitAttackEventForAllAttacks`라 `Attack_Loop`의 이벤트(0초)마다 한 번 — 사거리 1(지상·공중) 안 대상에게 0.6·1.6·2.6초에 `Boom.attack@times`(3)번 마법 공격력 ×1. 그동안 제자리. 시전이 끝날 때(`ON_CAST_END`, 끊겨도) `BuffToOwner` `enemy_winbom_attack_cd` — `Boom.attack@attack_cd`(3)초 缴械(이상 플래그 DISARMED). 그래서 다음 채널은 앞 채널 시작 7초 뒤(PRTS 「单次普通攻击持续4s…结束后进入3s冷却」); 1초에 끊기면 缴械 1~4초, 능력 쿨타임(시작부터 4초)과 같이 끝나 4초에. 둘째·셋째 타격도 채널을 시작한 대상만 — 그 대상이 쓰러지면 없음(2026-11-12, 공식 클라에서 확인: `Flame`의 `_selectTargetTiming`이 0 AT_BEGINING이라 `AbilityStandard._DoCast`가 타격마다 다시 고르지 않고, `_refreshInputTargetOnCheckSpell`도 꺼져 `MultiMeleeAttack.CheckAnotherSpell`이 입력 대상을 안 바꿈). 쓰러지면(`Talents/Boom` `BslimeTalent_1`의 `projectile_on_killed`, SILENCE 줄 — 침묵이면 없음) 그 자리에 `projectile_enemy_winbom`(이동 없는 LIMITED 수명 `_lifeTime` 1초, 위 빙원 가드와 같은 읽기)이 놓였다가 반경 1.55(`CircleCollider2D`) 안 **오퍼레이터 쪽** 지상 유닛(`HitBehaviour` `targetSide` 2, `targetMotion` 1)에 공격력 ×`Boom.atk_scale`(1) 마법 스플래시(`AdvancedApplyDamage` MAGICAL, SPLASH)와 `Boom.freeze`(10)초 한기(`_projectileBuffs` `e2c_cold`) — PRTS 「…半径1.55范围内的我方单位造成攻击力100%的法术溅射伤害与10s寒冷（可被沉默）」. 전투는 그 폭발을 기다린다. 함께 걸린 `enemy_winbom_t[extinguish]`는 3 × 3 안 비상 난방기(`trap_winfire`)를 끄는데 규정 전장에 그 장치가 없다. 화면 신호: 채널이 시작할 때 fx `enemySkill` { ability `Flame`, n, `dur` 채널 길이, `tgt` 대상 id — 방향별 클립용 }(2026-11-12 — 렌더가 `Attack_Begin` → `Attack_Loop` → `Attack_End`를 그 길이에 맞춤; 바인딩에 `sk` 소리가 없어 소리는 그대로). 그 클립은 데이터 `attackAnim.chan`(2026-11-26, 추출이 모드의 `_attack` 포인터를 따라 읽음 — 위 「투사체 채널 스킬은 채널 동안 시전이다」 재발 방지).
  - **영혼의 유해 무리 — 마력이 주입된 영혼의 유해·순수한 그림자 영혼의 유해**(`enemy_1431_lrmzrd`·`_2`, 항목), 호위 **영혼의 소용돌이**(`1428_lrsoul`, N)·**응집된 영혼의 잔해·분산된 영혼의 잔해**(`1429_lrwzrd`·`_2`, E). 프리팹 EN 클라 `battle/enm_pfb_16.ab`, 도감 줄은 모두 일반(침묵과 무관).
    - 소용돌이는 근접 보행자일 뿐이고 표식 `enemy_lrsoul[mark]`(재능 `mark`, 지속 없음)을 지닌다.
    - 영혼 잡기(유해·잔해 둘 다, 재능 `CaptureSoul` — `AuraAbility`, 나타날 때부터): 자기 `CircleCollider2D` 반경 0.25가 표식 있는 자기 편 지상 유닛(`FilterBuffTargetValidator`)의 충돌체(소용돌이 뿌리 `CircleCollider2D` 0.25)에 닿으면 `enemy_lrmzrd[captureSoul]`/`enemy_lrwzrd[captureSoul]`: 영혼(`soulBuff`, STACK)이 이미 3 이상이면 아무것도 안 하고(`FinishBuff` — 소용돌이는 계속 걷는다), 아니면 영혼 +1(소리 신호 `enemy_lrmzrd_capture_soul`/`enemy_lrwzrd_capture_soul`)·소용돌이 즉사(`InstantKill` `_skipReborn`). 들어올 때 한 번이다 — `AuraAbility.OnTick`은 검증기의 `OnTick`과 들고 남 처리만 돌리고 `FilterBuffTargetValidator`에는 `OnTick`이 없다(공식 클라에서 확인). 그래서 영혼 3개 때 거절된 소용돌이는 영혼이 줄어도 나갔다 다시 들어오기 전엔 안 잡힌다.
    - 유해(근접 — `Attack`은 `NeverTrigger`, 저지자만 물리로 침): 스킬 `summonFireball`(`EnemySkill` `_familyMask` 3, 표 쿨타임 15·처음 0)은 영혼이 있고 `enemy_lrmzrd[lock_skill]`이 없을 때(`GroupTrigger` 그리고). `Skill` 클립(1.5초, `_timeMode` 1)의 공격 이벤트에 `RangedAttackWithProjectilesRotatingAround`가 영혼 화염구 `projectile_enemy_lrmzrd` 하나(`projectile_count_each_trigger` 1)를 띄우고, 같은 이벤트(`_runActionOnEvent` 4)에 `enemy_lrmzrd[clear_buff]`가 영혼 하나를 쓰고(`_decCntIfStack`) `[record_projectile_count]`가 화염구 수(`projectile_stack`)를 센다 — `max_projectile_count`(3)에 닿으면 `lock_skill`로 더 안 쓴다. 화염구는 유해가 바라보는 쪽 ±`_radius`(0.65)에서 나서(`_CalculateProjectileGeneratePos`), `RotateAroundMovement`(`_rotateAndMoving`)로 유해 자리에서 `_projectileAroundRadius` 0.9 떨어져 초당 `_aroundSpeed` 50도로 돈다(`Transform.RotateAround`, 앞 축 — 지도의 y가 위인 반시계; 공식 클라에서 확인). 충돌체(반경 0.45)에 처음 닿는 오퍼레이터 쪽 유닛 하나(`HitBehaviour` 지상·공중, 위장 무시, 벽 통과; `_maxHitNum` 1·`_stopAfterMaxHit`)에 **마법** 공격력 ×스킬 `atk_scale`(1·1.2)을 주고 사라지며, 그 유닛에 거는 `_activeBuffs` `enemy_lrmzrd[unlock_skill]`이 시전자의 화염구 수를 하나 빼고 잠금을 푼다. 수명은 맞을 때까지(`_lifeTimeType` 2), 유해가 쓰러지면 같이 사라진다(`_stopWhenSourceInvalid`, `OnDetached`가 끊음).
    - 잔해(원거리 마법, 표 그대로): 스킬 `Laser`(`EnemySkill` `_familyMask` 3, 표 쿨타임 15·처음 0)는 영혼이 있고 자기 칸의 행이나 열에 오퍼레이터 쪽 유닛(지상·공중, 거리 없음 — `GlobalRange` + `_postFilter` CROSS_ONLY_WITH_HATRED_DES: `FilterUtil._Filter_CrossOnlyWithHatredDes`가 후보의 칸 행이나 열이 시전자의 것과 같으면 참, 위협도 높은 순 — 공식 클라에서 확인)이 있을 때. `LrwzrdRangedAttack`(`_timeMode` 2, 8초 채널 `Skill_Begin`/`_Loop`/`_End`): 시전 동안 `BuffDuringCastingFixed` `enemy_lrwzrd[atk_boost]` — 시작할 때 영혼 수로 상한(`atk_ladder` × 영혼)을 정하고, 1초마다(첫 번째도 1초 뒤) 공격력 배율 +`atk_step`(상한까지), 시전이 끝나면 없어짐. `_preDelay` 0.2초 뒤 `enemy_lrwzrd[clear_buff]`가 영혼을 **모두** 쓰고(`_decCntIfStack` 없음) 레이저 하나가 나간다(`DoCastOnTargets`): 대상 쪽 지도 축(|dx| ≥ |dy|면 가로, 같은 자리면 오른쪽)으로 시전자 자리에서 지도 끝(x 0·폭 − 1, y 0·높이 − 1)까지. 레이저(`projectile_enemy_lrwzrd_right`/`_left`/`_up`/`_down`)는 폭 `_laserWidth` 0.65 상자(`LaserHitBehaviour.Init`이 상자 폭을, `_UpdateBoxCollider`가 길이를 시전자에서 끝점까지로 — 공식 클라에서 확인)에 충돌체가 닿는 오퍼레이터 쪽 유닛 모두(지상·공중, 위장 무시, 벽 통과)에 마법 공격력 ×스킬 `atk_scale`(0.4·0.5)을, 같은 유닛은 `_keepAlreadyHitTime` 1초마다 다시(차례는 위 「투사체가 닿고 멈추는 때」). 시전이 끝나거나 끊기면 같이 끝난다(`LrwzrdRangedAttack.OnCastEnd`가 투사체를 끊음; 수명 8초). 그래서 영혼 1개 응집된 잔해는 0.23·1.27…7.47초에 8번, 공격력 ×1 다음 ×1.25.
    - 화면 신호(규칙 불변): 영혼 수는 버프 `ab:soul`(중첩 = 영혼, `fxTag` `buff:enemy_lrmzrd[soulBuff]`/`buff:enemy_lrwzrd[soulBuff]` — 공식 `[fx_ctrl]`이 1~3개 장식 `enemy_v050[fx][stack_n]`), fx `capture`(잡을 때), `orbit`/`orbitEnd`(화염구 시작 각도·반경·각속도, 맞거나 사라질 때), `laser`/`laserEnd`(시작점·끝점·폭). 그림·소리는 fx-B·audio-A.
  - 공통: `content/enemies/helpers.js atCastEvent`(클립 이벤트에 효과, 끊기면 없음)를 재생 무리 파일에서 옮겨 같이 쓴다.
  - 화면 신호(규칙 불변): 전선 개척자의 표식은 버프 `ab:chghmrMark`(`fxTag` `buff:enemy_chghmr_damage_up[mark]` — 공식 표식의 이펙트 `enemy_chghmr_buff`가 표식 동안 붙음), 용맹한 척탄병의 `Light` 모드는 `setForm`(fx `phase`)으로 화면에 알린다.
  - 시험: `test/seasons-act3-enemies.test.js` 「冰原卫法者…」~「无畏掷弹兵…」 여섯, 「寻路者…」 셋, 「残党乐团…」 셋, 「“投石机”…」·「“喷射罐”…」, 「魂灵…」 셋(기제마다 되돌리면 실패).
- **은신·굴절 새 항목과 지난 종류 항목의 새 호위**(2026-11-12). 규정 전용 셋은 CN 프리팹(`enm_pfb_36`·`37`)과 규정 표 템플릿, 본편 다섯은 EN 프리팹으로. 공식 한국어 이름이 없는 셋은 비공식 풀이(「가상적: 경막」(镜膜)에 맞춘 한자 읽기).
  - **가상적: 영역(假想敌：影役) `enemy_9034_acblk`**(은신 항목, `enemies/invisible.js`): 은신(보통의 은신 — 저지되면 풀리고 3초 뒤 다시). 재능 `Aura`(도감 일반 줄 — 침묵과 무관, `AuraAbility`): 반경 `Aura.range_radius` 1.8 + 오퍼레이터 충돌체 0.25 안의 오퍼레이터(다른 적 오라와 같은 고르기 — 은신 오퍼레이터 빼고)에게 `acblk[aura-blockVolume]` — 저지 수(`BLOCK_CNT`) `Aura.block_cnt` −1. 키 하나·`maxStackCnt` 1이라 영역 몇이 닿아도 −1(「不可叠加」), 모든 오라를 벗어나거나 마지막 영역이 사라지면 돌아온다(`_removeBuffWhenTargetLeave`·`_removeBuffWhenAbilityDetached`). 저지 수가 줄어 넘친 적은 엔진의 「저지 수가 줄면」대로 놓인다. 일반 공격은 표대로(원거리 마법, 탄 `projectile_enemy_acblk`).
  - **가상적: 경안(假想敌：镜眼) `enemy_9039_acrefm`**(굴절 항목, `enemies/reflection.js`): 굴절(침묵 전까지 마법 저항 +`refracting.magic_resistance` 70). 굴절이 있는 동안 받는 마법 피해마다(`acrefm[refracting]` `ON_APPLIED_MODIFIER`: 피해이고 침묵 아님, `FilterDamageModifer` MAGICAL·출처 있음 — `_sharedFlag`·`_source`는 거르는 스위치가 꺼져 있어 안 봄) 피해의 출처에 `acrefm[atk-spd-down]`: 공격 속도 `refracting.attack_speed` −50, `refracting.duration` 3초, EXTEND(다시 맞으면 3초를 새로 채움). 편을 안 가린다 — 적이 준 마법 피해도 같다.
  - **가상적: 경파(假想敌：镜波) `enemy_9031_acrefd`**(경안의 호위 N, `enemies/reflection.js`): 굴절. 굴절이 있을 때 쓰러지면(`acrefd[refracting]` `ON_OWNER_KILLED`, 침묵 아님) `RandomBuff`를 바로: 자기 편·지상과 공중·적만·자기 빼고·반경 `refracting.range_radius` 1.2에서 마법 저항이 가장 낮은 적 하나(표 「周围法抗最低的敌人」; 선택자 `_postFilter` 79는 EN 클라에 없는 CN 전용 정렬 [추정·CN: 동률은 가까운 쪽]) — 쓰러진 자리에서 `projectile_enemy_acrefd`(PARACURVE 초속 4)를 던져, 맞으면 `acrefd[magic-resistance]` 마법 저항 +`refracting.acrefd[magic-resistance].magic_resistance` 10(INFINITY, `maxStackCnt` 1 — 다른 경파가 또 줘도 그대로). 닿을 적이 없거나 날아가는 동안 대상이 사라지면 없다. 경안의 호위 E 심해 방진 지휘관(`1169_duphlx_2`)은 지난 시즌 키트 그대로.
  - **눈의 악마 소대 `enemy_1064_snsbr`**(빙원 가드·가디언 항목의 호위 N, `enemies/special.js`): 동결된 대상을 치는 공격 ×`atkup.atk_scale` 1.5(템플릿 `e2c_frozen_atkscale` — 눈의 악마 쇄빙자 리더와 같은 키트). **빙폭 원석충 α `enemy_1067_snslime_2`**(같은 항목의 호위 E): 빙폭 원석충과 같은 `Boom`(쓰러지면 1초 뒤 반경 1.65 — `projectile_snslime`의 원, 공격 범위 1.9가 아님 — 물리 공격력 ×2 + 한기 10초, 침묵이면 없음; 이전: 쓰러질 때 바로 반경 1.9).
  - **살카즈 본가드 리더 `enemy_1363_spnshd_2`**(살카즈 후예 기생자 항목의 호위 E, `enemies/reborn.js`): 도발 2(표). 피해를 받을 때마다(`enemy_spnshd_atk_speed` `ON_TAKE_DAMAGE`, 출처가 다른 편) 출처에 공격 속도 `Summon.attack_speed` −40, `Summon.duration` 5초 — UNIQUE라 지니고 있는 동안은 새로 걸리지도 갱신되지도 않는다. 쓰러지면(추락 아님) 블러드 앰버 `Summon.cnt` 2(신생 혈족의 `enemy_dfello_summon[dseed]`). 반마법 변위 폭탄(`enemy_bmbcar1_passive`)을 멈추는 오라는 그 장치가 이 모드에 없어 아무 일도 안 한다.
  - **와일드 트리케라비스트 `enemy_1309_mhboar_2`**(가상적: 총생 항목의 호위 N, `enemies/critic.js`): 프리팹 `_blockVolume` 2(표 blockCnt는 1) — 저지 수가 2 남은 오퍼레이터만 막는다. 【돌진】(`Rush`, 리스너 다섯이 0.1초마다): 저지되지 않고 기절·속박(UNMOVABLE)·동결·부유가 아니며 돌진 중이 아니면 돌진을 시작 — `mhboar_t[trigger]`(INFINITY, 블랙보드 `trig_cnt` 35·`interval` 0.333이 BuffData를 덮어씀: `Buff.Reset`, 공식 클라에서 확인)와 `predelay` 3초 대기. 대기가 끝난 뒤의 발동마다 이동 속도 MULTIPLIER +0.333 한 층(층은 더해짐: ×(1 + 0.333 n), 앞의 9번은 대기 안이라 최대 26층). 저지돼도 안 끝나고, 기절·속박·동결·부유면 층과 함께 끝난다. `FirstAttack`: 돌진 중 공격이 맞으면 대상에 이동 속도 × 600 물리를 더하고 돌진을 끝낸다(`enemy_mhboar_t_atk` DamageViaAttr; PRTS 「成功造成该额外伤害后停止冲撞」). `Crash`(오라 반경 0.5 + 오퍼레이터 충돌체, 낮은 칸의 유닛 — 지상·공중): 스스로 걷는 동안(`IfEnemyIsMovingBySelf`) 들어온 유닛에 이동 속도 × 800 물리, 나갔다 다시 들어오기 전엔 한 번(`Crash.stun` 0이라 기절 없음). 누가 닿는지는 영역 선택(`areaAllies`) 공식 클라에서 확인(2026-11-12): `TargetRootTileValidator.Validate` = 서 있는 칸이 있고 기본 `TargetValidator.Validate`(진영 2·모든 이동·`targetCategory` 1, 고급 옵션은 켜졌지만 이상 상태 거르기·직업·용도 칸이 모두 기본값) 뒤 칸 옵션 `TileSelector.Options.Verify` — `checkHeightType` + `heightType` 0 LOWLAND만 정해져 있어(`tileTypesMask` 1은 `checkTileTypes`가 꺼져 안 씀) 낮은 칸이면 지상·공중 모두..
  - **용맹한 팔라둘리스 `enemy_10163_mnctur_2`**(2026-12-02 표에서 빠짐 — 키트는 두고, 시험은 표에 없는 동안 건너뜀: `test/helpers/act3LeftTables.js`)(가상적: 총생 항목의 호위 E, `enemies/critic.js`): 【돌격】(`Skills/rush`, ATTACK 계열 — 저지되지 않았을 때 공격 차례, 표 쿨타임 10·처음 5): 걷는 방향의 같은 행(좌우로 걸을 때)·열(위아래)의 앞쪽에 지상 오퍼레이터가 있으면(`CrossTileRangeWithDist` `_checkDirection`, 거리 없음, 위협도 높은 순) 하나를 표시하고 `Skill_Begin`(1초) — 시전이 끝나면(`ActionToOwner` `_runActionOnEvent` 3 = ON_CAST_END의 `SwitchMode` 1, 공식 클라에서 확인 — 프리팹) `Run` 모드로 그 칸 중앙까지 걷는다(`EnemyForceTracePosition`, 엔진의 trace — 자기 이동 속도 [추정·화면: 돌진 속도가 프리팹에도 PRTS에도 없음]; 그 칸에 설 수 없으면(높은 칸) 같은 줄에서 그 앞의 마지막 걸을 수 있는 칸 [추정·엔진]). `Run` 동안(공격 없음) `CollideChar` 오라(반경 0.45 + 오퍼레이터 충돌체, 지상)에 처음 닿은 유닛에 공격력 × `CollideChar.atk_scale_collide` 2 물리 한 번 → 추적을 멈추고 `rushEndNormal`(`Skill_End` 0.333초) 뒤 `Default`로. 아무도 못 만나고 그 자리에 닿아도 `rushEndNormal`. 걷다가 저지되면 그 저지자를 만난 것으로 친다 [추정·엔진: 우리 저지 접촉(0.707)이 오라 거리(0.70)보다 조금 멀어서 — 클라에선 오라가 먼저]. 시전이 끊겨도(기절·빙결 등) 끊긴 그때 `Run`으로 바꾼다: 공식 `AbilityStandard.OnCastEnd`는 끝난 이유와 상관없이 ON_CAST_END 동작을 돌리고(INDEX 직접 확인), 그 `CheckUnitAlive` 뒤 `CheckContainsBuff`(`enemy_mnctur_check_target`·`_advance` 중 하나)는 이미 통과한다 — `check_target`은 능력의 `_activeBuffs` `enemy_mnctur_direction`(대상에 붙음)의 ON_BUFF_START가 적에게 붙이는데, 그 버프는 주문(`OnCastOnTarget`, `wait` 0이라 시전 시작)에 붙는다(공식 클라에서 확인 — 프리팹·버프 템플릿). 기절 동안은 서 있다가 풀리면 그 칸으로 걷는다 [추정·엔진: 기절이 추적(`CheckEnemyIsTracingTarget`)을 끊는지 확인 못 함 — EN 클라에 그 노드가 없음]. 시전 중에 쓰러지면 `CheckUnitAlive`에서 멈춘다. 추적도 공식은 주문 때 시작하나 우리는 전환 때 건다(시전 중엔 어차피 못 걷는다). 재발 방지: `test/seasons-act3-enemies.test.js` 「神勇的帕拉杜利斯」(기절로 끊긴 시전). 입희(入戏, 무대 장치 `trap_pirene`의 버프 `trap_pirene_func[enemy][real]`)는 이 모드에 없어 `rushEndAdvance`(벽 충돌·진짜 피해·기절 15초)는 오지 않는다.
  - 화면 신호(규칙 불변): 버프 `fxTag` — `buff:acrefm[atk-spd-down]`·`buff:acrefd[magic-resistance]`·`buff:acblk[aura-blockVolume]`·`buff:enemy_spnshd_atkspeed[d]`·`buff:mhboar_t[core]`(경안·본가드 리더의 공격 속도 감소는 적용자 `source` — 그 적 — 를 실음); 경파의 탄은 `enemyShot`, 팔라둘리스는 `enemySkill`(`rush`·`rushEndNormal`)과 `setForm` `Run`; 트리케라비스트 충돌과 팔라둘리스 충돌은 그 피해 사건의 효과 순간(`damage.js hitFx` `buff:mhboar_crash`·`buff:enemy_mnctur_collide_char`). 그림 → fx.md 「규정 특수 적 항목·호위」.
  - 시험: `test/seasons-act3-enemies.test.js` 「假想敌：镜眼…」~「神勇的帕拉杜利斯…」 일곱(기제마다 되돌리면 실패).
- **수배 카드가 부르는 본편 적**(2026-11-12). 적 효과 「수배·…」(悬赏, `ENEMY_GAIN` `add_enemy_kill_gain_coin`: 「다음 N번 전투에 X 1마리, 쓰러뜨린 사람이 자금 N」 — 넣는 길은 `match/waves.js bountySpawns`)만 부르는 본편 적 아홉의 키트. 일곱은 새 파일 `content/enemies/bounty.js`, 결사의 부양자와 바운티 헌터 '기사'는 같은 무리 곁(`special.js`). 본편 적이라 EN 프리팹(`enm_pfb_0`·`2`·`16`·`27`·`29`·`30`), EN 클라에 없는 둘(聆风猎手·炫目刀技厨师)은 CN 프리팹(`enm_pfb_33`·`34`), 템플릿은 규정 표. 이름은 KR 표(`data/i18n/ko.json`), 둘은 공식 한국어 이름 없음.
  - **스카이브레이크 탄산음료(开天汽水瓶) `enemy_10146_nscola`**(비행): `enemy_nscola[passive]` — 0.1초마다 `Passive.fixed_value_damage` 120 × 0.1의 출처 없는 진실 피해(`NoSourceDamage`, `_damageWithoutModify`, SP 없음) = 초당 120 생명 유실. `enemy_nscola[speed]` — `interval` 0.5초마다: 속박(UNMOVABLE)·저지·기절(STUNNED)이면 횟수 0, 아니면 `max_time` 25까지 +1; 저지되지 않았으면 이동 속도 ×(1 + `move_speed` 0.3 × 횟수)(MULTIPLIER 하나를 고쳐 씀). 비행이라 저지는 없다 — 기절·속박만 처음부터. 공격 능력은 저지됐을 때의 근접(Combat) 하나뿐이라 공격하지 않는다.
  - **스카이베일 토스트기(遮天面包机) `enemy_10147_nsbomb`**(비행): `Passive.interval` 2.5초마다(처음도 2.5초 뒤), 저지되지 않았으면(`enemy_nsbomb[passive]` → `TriggerAbility` Bomb, `_castDirectly`) 자기 아래 바닥(`_projectileDestination` INPUT_VEC3_WITH_TILE_HEIGHT, `SelfSelector`)에 폭탄 — 재능 탄 `projectile_enemy_nsbomb`의 수명 0.5초 뒤(`TRACE_TARGET_WITHIN_TIME`, 「투사체가 닿고 멈추는 때」 시간으로 닿는 적 탄) 그 자리 반경 `Passive.range_radius` 1 안의 지상 오퍼레이터에 공격력 × `Passive.atk_scale` 2 물리(위장 무시). 대상이 없어도 떨어뜨린다. 일반 공격 없음(Combat만). 기절(빙결·실균형 등) 중에도 떨어뜨린다(2026-11-12, 공식 클라에서 확인: 노드의 `_checkCanUseAblityFlag`가 꺼져 `canUseAtkOrCbt`를 묻지 않고, `AbilityStandard.CastDirectly`·`_DoCast`에 기절 검사가 없으며 `Entity.OnTick`은 이상 상태와 상관없이 버프·능력을 돌림 — 적 스킬의 기절 검사 `EnemySkill.CheckAvailable`은 이 길에 없음; 이전: 기절 중엔 없음).
  - **炫目刀技厨师(공식 한국어 이름 없음, 「현란한 칼솜씨 요리사」) `enemy_10229_agactr_2`**: `Talents/AuraAttributeUp` 오라(반경 `range_radius` 2.5, 자기 편·지상) 안 적 — 자신도(`_selfOption` DEFAULT, 위 결사의 향유자) — 공격 속도 +`attack_speed` 50, 마법 저항 +`magic_resistance` 25(ADDITION, `def` 0). 요리사마다 따로(`disableOverride`).
  - **자동 배식기 베타 버전(内测版自助出餐终端) `enemy_10077_mpbarr`**: `Skills/Spawn`(Skill 클립, `AlwaysTrigger`, 쿨타임 5·처음 3, SILENCE 줄) — 클립 이벤트에 `enemy_key` 방황하는 수리 보조(`enemy_10073_mpcar`) 하나를 자기 자리·남은 경로에(`SummonEnemiesFollowMyRoute`, 주인이 죽으면 안 나옴). `Attack`은 발동하지 않는 빈 능력이라 저지되지 않으면 걷고 소환만, 저지되면 저지자를 친다. 소환물의 `enemy_mpbarr_summon`(`IgnoreAllButMoveCp`)은 규정 경로에 건너뛸 것이 없다.
  - **포트브레이커(破城者) `enemy_10123_uareap`**: `_blockVolume` 3 — 저지 수 3이 남은 오퍼레이터만 막는다(재능 `BlockMcreep`의 광부 유격대는 이 모드에 없음). 일반 공격은 단일 미사일(표대로, 범위 없음). `Skills/SkyProjectile`(쿨타임 10·처음 5, 사거리 안 지상 오퍼레이터가 있을 때): `uareap_s[assign_addition_cnt]`(블랙보드 `times` 3 — 지휘관의 `enemy_uacomd_extra_power`가 있으면 6, 규정에선 주는 적이 없음) 뒤 `F_Skill` 클립의 `MultiRangedAttack` — 첫 발은 클립 이벤트, 다음은 `_triggerDelta` 0.2초 간격, 발마다 이번 시전에서 아직 안 맞힌 사거리 안 지상 오퍼레이터 하나(`AdvancedSelectorWithExCludeWhenSucceeded`: 맞힌 대상을 후보에서 빼고 시전 시작 때 비움, 공식 클라에서 확인). 미사일은 0.6초 뒤 대상 자리에(`AttachToTarget` `_delayToStart`) 반경 1.1 안 지상 오퍼레이터 공격력 × `atk_scale` 0.7 물리(위장 무시). 사거리 안 오퍼레이터가 셋보다 적으면 남은 발은 아무것도 쏘지 않고 시전은 그대로 이어진다(2026-11-12, 공식 클라에서 확인: `_allowNoTarget`이라 `AbilityStandard.UpdateTargets`가 대상 없이도 참 → 그 발의 시전은 돌고 세어지며, `RangedAttack.DoCastOnTargets`는 `_emitToInputPosWhenTargetIsInvalid`·`_emitToInputRootTileWhenTargetIsInvalid`가 켜져야 입력 자리로 쏘는데 둘 다 꺼짐). 화면 신호: 시전 동안 `skillAnimUntil`은 시퀀스 끝(버프 2틱 + `F_Skill` 2.233초 — `F_Skill` 클립 하나 안에서 셋을 쏨)까지(2026-11-12; 이전: 0.5초). 렌더는 이 값이 아니라 fx `enemySkill`로 `F_Skill`을 한 번 틀고(데이터 `skillCast`, render.md 「적 스킬의 한 클립」), 그동안 미사일마다의 'atk' `uareapMissile`은 일반 공격 클립을 다시 틀지 않는다(rules/fx.md).
  - **聆风猎手(공식 한국어 이름 없음, 「바람을 듣는 사냥꾼」) `enemy_2135_shkrbt`**: `CommonAbilities/BlinkCheck`(`enemy_shkrbt_blink_check`, `ON_TAKE_DAMAGE`) — 저지되지 않고 대기 중이 아닐 때 오퍼레이터에게 피해를 받으면 그 공격자에게 `Skills/Blink`(`TriggerEnemySkill`, 하던 능력을 끊음): `enemy_shkrbt_blink`가 자기에게 `cooldown` 30초 대기를 걸고 공격자 칸 — 설 수 없는 칸(높은 칸)이면 가장 가까운 설 수 있는 칸, 출구 빼고(`AssignNearestReachableTileToBB` `_checkOnSameTile`·`tile_end`) — 으로 순간 이동(`BlinkNode`). `_resetMainAbilityCdWhenCastEnd`(첫 대기 없음)라 공격이 바로 준비된다. 공격은 사거리 1.1 안 지상 오퍼레이터, 저지와 무관(표대로). 기절한 사냥꾼은 뛰지 않는다(2026-11-12, 공식 클라에서 확인: `Enemy.TriggerEnemySkill`은 공격·전투 상태가 아니면 지금 상태의 `CheckSwitchOut`이 공격 상태(2)로 가게 할 때만 시전 — 기절 중의 `StunState`는 상태 5·8·9·10·14만 허락). [추정·CN: 가까운 칸이 여럿일 때의 순서와 경로가 닿는지를 묻는지 — `AssignNearestReachableTileToBB`는 EN 클라에 없는 노드이고 CN 코드는 못 읽음]
  - **폭주 식인꽃(暴走食人花) `enemy_10003_trwlpl_2`**: 공격력 0. `Attack`(공격·전투 같은 `MeleeAttack`, `_timeMode` 1 — `Attack_Begin` 클립 1.5초가 시간이자 쿨타임)은 저지와 무관하게 다음 중 처음 것: 반경 1 안 오퍼레이터(모든 이동 방식), 음식 장치(TRFOOD), `enemy_trtrsl_t`를 지닌 적 — 뒤의 둘은 이 모드에 없다. 무는 동안 서 있고 실균형 면역, 기절·부유·동결·수면 면역(`enemy_trwlpl_eat`). 클립 이벤트(0.8초, `enemy_trwlpl_on_eat`)에 아직 전장에 있는 오퍼레이터는 삼켜진다: `enemy_common[devour]` → `devour_holder` → `InstantKill`(본편은 배치 카드를 묶어 두지만 규정 전투엔 재배치가 없어 그대로 퇴장). 삼켰으면(`enemy_trwlpl_eat_success`) `Eat` 모드로 바꾸고 `Skills/Eat` — `duration` 20초 제자리 소화(`Attack_Idle` 뒤 `Attack_End`), 같은 면역 + 공포 면역(`enemy_trwlpl_s`), 공격 없음; 끝나면 `Default`. 소화 중 쓰러지면 `Attack_Die`, 먹은 음식의 토큰을 돌려주는데(`GainToken`) 이 모드엔 쓸모가 없다. 재능 `InitEat`(나오면서 40초 소화, 下脚料 2개)은 스테이지가 모드 블랙보드를 2로 줄 때만 시작한다(`enemy_trwlpl_eat` `ON_BUFF_FINISH`) — 여기서는 없어 시작하지 않는다.
  - **결사의 부양자(搏命养家者) `enemy_10196_ubba`**(수배 카드와 보스 웨이브 `h07_08`·`h08_04`): 결사의 향유자와 같은 키트(위). **바운티 헌터 '기사'(赏金猎人“骑士”) `enemy_1413_mmstck`**: 살카즈 랜서와 같은 돌진(`kitRush`) — 템플릿 `enemy_mmstck_t_listener[a]`·`[b]`·`enemy_mmstck_t[trigger]`·`enemy_mmstck_t_atk`이 같은 노드이고(리스너 [a]가 기절·속박을 `CheckAbnormalFlags`로 함께 봄), 다른 것은 추가 피해가 마법(`FirstAttack.atk_scale` 550, `_damageType` MAGICAL)이라는 것뿐. 밧줄 장치에 답하는 `RopeTriggerAbility`는 그 장치가 규정에 없어 아무 일도 안 한다.
  - 우리 편 단위 셋(라이타니엔 소환물 「한 마디」 `enemy_9025_aclts`·「한 악부」 `enemy_9026_acltm`, 액티브 전략 宝藏探机의 「모의 보물」 `enemy_9038_achest`)은 적 효과의 `enemy_exclude`에 이름만 있어 적 목록에 잡혔던 것 — 이미 맹약·전략 쪽에 있으니 `STATS_ONLY`에 까닭과 함께.
  - 화면 신호(규칙 불변): 토스트기 `telegraph`·`explode` kind `nsbomb`, 포트브레이커 `atk` `uareapMissile`·`explode` kind `uareap`, 사냥꾼 `teleport` kind `shkrbt`, 식인꽃 `swing`·`atk` `devour`·`enemySkill` `Eat`·`setForm` `eat`(모드 `Eat`). 그림·소리는 fx-B·audio-A.
  - 시험: `test/seasons-act3-enemies.test.js` 「开天汽水瓶…」~「赏金猎人“骑士”…」 아홉(기제마다 되돌리면 실패). 이것으로 규정 판에 나올 수 있는 적은 모두 키트가 있거나 까닭 있는 `STATS_ONLY`다 — 시험 「every enemy a 规程 match can spawn…」의 남은 목록은 모두 비었다.
- **라운드 적 효과(`ENEMY` 40개)**(2026-11-12). 규정 표의 같은 ID 여섯은 수치가 바뀌었다 — 공략 전술(攻坚装备, `aceffect_enemy_3`) 공격력 ×1.11·최대 HP ×1.2, 보급라인 II(`2_2`) ×1.3, 강행군(急行军, `1`) 이동 속도 +0.3. `tools/build-data.mjs enemySteps`가 이 값을 라운드 배율(`config.modes[m].enemyScale`)의 한 단계로 쓴다. 새 ID 34개(공략 전술 XIII~LVII `aceffect_enemy_6`~`36`, 보급라인 VI~VIII `2_3`~`2_5` — 공격 속도 +5·+10(`enemy_attribute_add`)을 더한 것, 공격력·HP를 따로 거는 것, −25 %까지 내리는 것)는 어느 모드·라운드에 붙는지가 클라 표에 없다(`modeDataDict`에는 `eventIds`·`difficultyDesc`(「模拟强度 +8」 등)뿐, PRTS 「卫戍协议·规程」에도 라운드 표 없음 — 2026-11-12 확인). 그래서 규정 판의 라운드 배율은 지난 시즌의 라운드별 단계 수(PRTS 맹약 하반기 표, `research 01 A3`)를 난이도(`modeDifficulty`)로 골라 새 단계 값으로 세운다 — 규정 등급 1~4는 1인 标准, 5~8은 险境, 9~14는 绝境, 15~19는 终极 표(다인 네 단계와 1인 규정 등급 20은 아래 라운드 효과 순서). [추정·서버: 라운드마다 거는 적 효과는 서버가 정함 — 규정 판의 적 효과 목록(라운드 정보의 적 강화 칸)이 찍힌 공식 화면이 있으면 바꿈] 새 ID의 공격 속도 가산은 이 길에 없다.
  - **다인 초월(`mode_multi_abyss`)은 실측 순서 — 2026-12-02 업데이트 뒤 판**(2026-12-04, upstream 커밋 `2e572d7ec` 손 이식, 관리자 결정 2026-12-04): CN 플레이어가 다인 초월 실전 기록 두 판(클라이언트 2.7.91 판과 2.8.01 판)을 견준 곡선(NGA tid 48023613, 2026-12-02) — 2.8.01에서 3라운드부터의 강행군(이동 속도 +30 %)과 모든 라운드의 공격 속도 가산이 빠졌고, 15라운드 체력이 ×15.96에서 ×11.19로 내려갔으며 공격은 두 판 모두 ×2.14다. 그 2.7.91 곡선은 아래 옛 순서와 끝자리까지 같아 이 방법을 믿는다. 라운드마다 효과 하나씩, 시즌 효과 표의 값으로 2.8.01 곡선의 모든 점이 나온다 — 1~15라운드 공략 전술 XIX(`aceffect_enemy_9`, 공격 ×1.1·체력 ×1.2)·XIV(`7`, 같음)·보급라인(`2`, 체력 ×1.08)·XIV·보급라인 VI(`2_3`, 체력 ×1.2)·XIV·보급라인 VI·보급라인·XXXVII(`16`, 체력 ×1.25)·LIX(`38`, 12-02 표에 새로 생긴 효과, 공격 ×1.1·체력 ×1.25)·XIX·보급라인 VI·XLVIII(`27`, 공격 ×1.1·체력 ×1.15)·XLVIII·보급라인. 결과: 공격 ×1.10 → ×2.14, 체력 ×1.20 → ×11.19(8라운드 3.88 → 3.48, 14라운드 12.28 → 10.36), 공격 속도·이동 속도 효과 없음. LIX는 공식 표에서 공격 버프와 체력 버프가 나뉘고 체력 버프의 `enemy_exclude`가 보급라인 II 목록이라, 그 체력 몫도 `supplyHp`에 든다(생성기가 버프마다 읽음). [추정·서버: 같은 순서를 이 모드의 모든 전장에 씀]
    - **1·7·11라운드의 효과 ID는 서버 기록**(2026-12-21, upstream PR #1091 손 이식): 기여자가 올린 공식 CN 다인 초월 네 판(12-02 표, 2026-12-05~10)의 라운드별 서버 `global_effects`가 네 판 모두 같았다 — 위 곡선에서 고른 ID와 1·11라운드는 공략 전술 XIX(`9`) 대신 XIV(`7`, 수치·제외 목록 같음), 7라운드는 보급라인 VI(`2_3`) 대신 공략 전술 XXV(`aceffect_enemy_11`)만 다르다. XXV는 체력 ×1.2만 걸지만 `enemy_exclude`가 공략 전술 목록이라 기물 횟수형 적도 받는다 — 일반 적 곡선은 그대로이고, `supplyHp`가 7라운드에 ×1.2를 덜 받아 1.5552 → 1.296, 15라운드 3.401222 → 2.834352(기물 횟수형 적의 체력이 7라운드부터 ×1.2 높아짐; golden `act3-roster` 초월 8·10·12·13라운드 7개 이동). 원본 기록은 공개되지 않았고 PR에 가린 비교표만 있다. 아래 1인 규정 등급 20의 기록(다른 제보자)도 1·7·11라운드가 같은 ID다. 그전까지 「같은 값의 효과가 여럿인 라운드에서 어느 ID인지」는 추정으로 남겨 두었다.
    - **12-02 업데이트 전 순서**(2026-11-27, upstream PR #1013 손 이식): 공식 CN 다인 초월 두 판(전장 m06·m11, 2026-11-25)의 서버 응답 `global_effects`가 라운드마다 같았고, 라운드마다 적 효과가 하나씩 새로 붙었다 — 1~15라운드 공략 전술 XVII(`aceffect_enemy_8`)·XIII(`6`)·강행군(`1`)·XIV(`7`)·보급라인 II(`2_2`)·XIV·XIV·XIX(`9`)·XXXVII(`16`)·보급라인 II·XVII·XX(`10`)·XXXV(`15`)·XIV·보급라인 II, 공격 속도 가산 +10 → +15 → +25 → +30, 공격 ×2.14·체력 ×15.96. `tools/build-data.mjs measuredEnemyScale`은 순서(`SEASON_ENEMY_ROUND_EFFECTS`)대로 각 효과의 블랙보드를 ×1에서 쌓는다(기본 배율 없음): `enemy_attribute_mul`의 공격력·최대 HP는 곱하고, `enemy_attribute_add` 공격 속도는 더하고(`aspdAdd`), 강행군은 이동 속도를 곱한다. `enemy_exclude`가 보급라인 II와 같은 목록(기물 횟수형 적·보스 소환물 둘)인 최대 HP 버프의 몫이 `supplyHp`다 — 엔진의 기존 길(`archetypes.js times`·`bosses.js supplyExcluded`)이 그 적들에게서 그대로 뺀다. 몫인지는 버프마다 자기 제외 목록으로 정한다(2026-12-21, upstream PR #1091 이식에 앞서 PR #1072 손 이식: 전에는 「공격력 없이 체력만 올리는 버프」를 몫으로 셌는데, 공략 전술 XXV처럼 체력만 올리면서 공략 전술 목록을 쓰는 효과가 있다). 경기·사용자 규칙 화면·생성기가 같은 판정(`shared/ruleset.js enemySupplyBuff`)을 쓴다. 생성기는 모르는 ID·버프 키·필드, 엔진이 따르지 않는 제외 목록, 라운드 수와 다른 길이에서 멈춘다. 우리가 단계로 쓰던 공략 전술 `aceffect_enemy_3`(공격 ×1.11)은 두 순서 모두에 없다.
    - **HP바 실측(2026-11-27, 관리자 제보 — 12-02 업데이트 전 판, 그때 순서와 맞음; 지금 순서의 9라운드는 ×4.35)**: 공식 CN 다인 초월 9라운드 화면 두 장(전장 미상)에서 살카즈 부패의 개척 선봉(`enemy_1422_lrsldr_2`, HP 5500·방어력 100)의 HP바(약 100 px)가 유넥티스(`char_416_zumama`, 정예화 아님, 장비 없음; 맹약은 사르곤 6인 21중첩뿐이라 공격력 변화 없음) 일반 공격 1타에 약 3.7 %, 2타에 7.5 ± 0.5 % 줄었다. 표의 9라운드 체력 ×4.852(HP 26,687)로는 한 대에 공격력 835 × 계정 육성 보너스 × 재능 「용관삼군」(1.15, 잠재 5부터 1.17) − 100이 필요한데, 육성 보너스가 2차 정예화 Lv.60(공격 ×1.1)이면 한 대 975 → 3.65 %·7.30 %로 맞는다(역산 ×4.73, 오차 범위 ×4.43~5.06). 8라운드 값(×3.88)이면 2타에 9 % 남짓 줄어야 해 아니다. [추정·화면: 공격한 계정의 유넥티스 육성 단계를 모름 — 육성 보너스가 없으면 역산 ×4.2로 표와 어긋남]
    - **적 공격 속도 가산**: 12-02 업데이트 뒤 규정의 어느 순서에도 공격 속도 효과가 없어 지금 이 값을 갖는 모드는 없다. 엔진 길은 남긴다(새 실측 순서에 공격 속도 효과가 나오면 생성기가 그대로 싣는다). `aspdAdd`는 라운드 배율을 따라 일반 적·현상금 적·리더(`waves.js roundMods`·`leaderMods`)와 리더 소환물(`bosses.js summonMods`, 전투 `flags.enemyScale`)에 가고, 적이 생길 때 자료 공격 속도에 더해진다(`spawns.js spawnEnemy` `base.aspd`). 리더의 체력 풀은 따로 정한 그대로. 자료 공격 속도가 0인 스킬형 리더(가상적: 총·관·현)는 바닥(20, `aspdFloor`) 위에 가산을 얹는다 — 바닥 버프를 기본값 전체가 아닌 자료 값에서 세지 않으면 가산이 지워진다(upstream이 합칠 때 고친 것). [추정·자료 없음: 공식 클라가 전역 공격 속도 효과 아래 이 스킬형 공격을 어떻게 바꾸는지]
    - 사용자 규칙 모드(커스텀)는 이 모드를 「바탕 순서」로 고르면 아래 라운드별 효과 ID(`enemyEffects`)를 그대로 쌓는다(`shared/ruleset.js customEnemyRows` — 손대지 않으면 이 모드의 `enemyScale` 줄과 마지막 자리까지 같다). 단계 배율을 정하는 설정(옛 `officialStep`·`stepScale`)은 없앴다(관리자 결정 2026-12-04): 방장은 라운드마다 효과 하나를 고르고, 효과 하나로 풀리지 않는 맹약 다인 초월 6·7·13·14라운드는 자료의 몫(`enemyEffects`의 `{atk,hp,supplyHp}`)이 「공식 값」으로 실린다. 규칙은 `ui.md` 「규칙 모드 — 커스텀」의 「적 강화 효과」·「결정 라운드」.
    - 재발 방지: 원인 제거 — 생성기가 효과 표에서 읽고 모르는 것에서 멈춤; 엔진 길은 `test/match/act3-abyss-round-effects.test.js`(라운드 줄에 공격 속도 가산을 넣은 자료로 실제 경기 경로의 적 공격 속도, 공속 0 리더 바닥), 소환물은 `test/seasons-act3-enemies.test.js` 「规程 补给线 leaves the leaders' summons…」.
  - **다인 표준·험지·극한도 라운드 효과 순서**(2026-11-27, 관리자 결정: 커뮤니티 도구를 믿음): 커뮤니티 도구 「路标档案馆 出怪预览」(lubiao.wiki `tools/garrison-spawn-preview`, 그 자료의 `buffSchedulesByVariant`)이 규정 다인 네 단계의 라운드별 새 효과를 싣는다. 도구는 출처를 적지 않았지만 초월 순서가 위 서버 응답과 같고, 극한은 공식 CN 다인 극한 8라운드 HP바 실측(아마추어 경연자 `enemy_10031_cnvsld`, 역산 ×2.91·×3.05, 오차 범위 ×2.69~3.24)과 도구 값 ×3.235가 맞고, 11라운드 HP바(살카즈 부패의 개척 선봉 `enemy_1422_lrsldr_2`, 정예 라플란드 일반 공격 세 대와 인디고 저장 공격)도 도구 값 ×6.56과 오차 안이다(역산 약 ×5.6~9.3, 지난 표 ×2.99면 같은 세 대에 막대가 세 배쯤 줄었어야 함), 10라운드 HP바(같은 적, 정예 이스티나 한 대와 비이 4454)도 도구 값 ×5.47과 맞는다(역산 약 ×4.3~6.5, 지난 표 ×2.49면 막대가 약 0.37 줄었어야 하는데 0.215). 같은 생성기 길(`SEASON_ENEMY_ROUND_EFFECTS`; 새 효과가 없는 라운드는 앞 라운드 그대로)로 쌓는다 — 표준(14라운드) 공략 전술 II(`4`, ×0.8·×0.8)·보급라인(`2`, 체력 ×1.08)·-·-·-·보급라인·-·…·공략 전술(`3`, ×1.11·×1.2, 12라운드)·-·-: 체력 0.8 → 1.12, 공격 0.8 → 0.89; 험지 `4`·`7`·-·`7`·`2`·`2`·XXVI(`12`, 체력 ×1.08)·XXX(`14`, ×1.01·×1.2)·XXIX(`13`, ×1.13·×1.2)·`2`·`13`·`13`·XLI(`20`, ×1.02·×1.2)·-·`2`: 체력 0.8 → 4.21, 공격 0.8 → 1.44; 극한 `7`·`7`·-·`7`·`2_2`·`7`·`7`·-·`2_2`·`2_2`·`7`·보급라인 VI(`2_3`, 체력 ×1.2)·XLII(`21`, ×1.1·×1.1)·`21`·`2`: 체력 1.2 → 10.29(8라운드 3.235, 14라운드 9.53), 공격 1.1 → 2.14. 셋 모두 공격 속도·이동 속도 효과가 없다. 지난 표보다 극한 8라운드 1.73 → 3.235, 14라운드 4.30 → 9.53, 험지 14라운드 2.87 → 3.90, 표준 14라운드 0.96 → 1.12. 체력만 올리는 효과(보급라인·보급라인 VI·XXVI)의 제외 목록은 보급라인 II와 같다. upstream도 같은 도구 순서를 쓰며, 받은 CN 실측(공개되지 않음)이 세 단계 44라운드(표준 1~14, 험지·극한 1~15)의 일반 적 체력·공격 배율과 소수 여섯째 자리까지 같고 공격 속도·이동 속도 효과가 없었다고 적었다(upstream history §37.376, 2026-11-29). 도구는 아직 12-02 업데이트 전 판이다. [추정·서버: 12-02 업데이트 뒤 이 세 단계의 측정 없음(업데이트 공지는 「일부 난이도」의 강도 조정만 말함); 표준·험지는 우리가 본 측정점 없이 도구와 upstream이 받은 실측뿐; 같은 순서를 모드의 모든 전장에 씀]
  - **1인 규정 등급 20(`mode_single_20`)은 서버 기록 순서**(2026-12-21, upstream issue #1015·커밋 `9c69c82bd` 손 이식): CN 플레이어가 올린 12-02 표의 1인 규정 등급 20 스무 판(2026-12-07·08, 전장 다섯, 134라운드)의 라운드별 서버 `global_effects`가 전장과 상관없이 모두 같았다 — 1~15라운드 공략 전술 XIV(`7`)·XIV·-·XIV·보급라인 VI(`2_3`)·XIV·공략 전술 XXV(`11`)·-·XXXVII(`16`)·LIX(`38`)·XIV·보급라인 VI·XLVIII(`27`)·XLVIII·보급라인(`2`). 다인 초월 순서에서 3·8라운드의 보급라인만 없다. 결과: 체력 ×1.20 → ×9.60(14라운드 ×8.89, 다인 초월 ×10.36), 공격은 모든 라운드가 다인 초월과 같아 ×2.14, 이동·공격 속도 효과 없음(전에는 终极 단계 수 표로 14라운드 체력 ×3.58·공격 ×2.08, 3라운드부터 이동 속도 ×1.3). 제보자는 이 배율로 실제 판 99라운드를 다시 돌려 누수 피해 합계 88(실제 86, 옛 곡선 31)을 보고했다. 원본은 제보에 붙은 JSON뿐이고 수집 방법은 적혀 있지 않다. 리더는 그대로 공격 배율만 받고 체력 풀은 따로. golden은 이 모드를 돌지 않아 움직이지 않았다. [추정·서버: 같은 순서를 이 모드의 모든 전장에 씀 — 기록한 다섯 전장에서는 같았다] 재발 방지: 원인 제거 — 생성기가 순서를 효과 표에서 접고 모르는 것에서 멈춤; 값은 `test/match/act3-abyss-round-effects.test.js`(제보 표의 라운드별 체력·공격, 실제 경기 경로의 4라운드 적).
  - 1인 등급 1~19(`mode_single_1`~`19`)는 기록도 도구 순서도 없어 지난 시즌 단계 수 표 그대로(아래 잠정 조정).
  - **라운드별 효과 ID(`config.modes[m].enemyEffects`)**(2026-12-07, 사용자 규칙의 「공식 순서」 자료 — 관리자 결정 2026-12-04): 생성기(`tools/build-data.mjs enemyRoundEffects`)가 라운드 배율 옆에 라운드마다 새로 붙는 효과를 같이 낸다. 실측·도구 순서(다인 넷)는 그대로, 단계 수 표의 모드는 표의 배율을 거꾸로 풀어 — 앞 라운드와 같으면 `null`, 아니면 앞 라운드를 이 라운드로 만드는 그 시즌 효과 중 표 순서로 첫 것(1라운드 앞의 기본 배율은 공략 전술 III `aceffect_enemy_5`·II `4`), 그것도 없으면 그 라운드의 몫(앞 라운드에 곱하는 `atk`·`hp`·`speed`·`supplyHp`). 몫이 되는 라운드: 맹약 다인 초월 6·7·13·14(PRTS 「卫戍协议：盟约 下半」 표가 공격 단계와 체력 단계를 따로 세고 ×1.08이 몇 라운드에만 붙음)와 규정 1인 등급 9~14의 13·14(잠정 조정으로 단계 수가 내려감). 생성기는 이 목록을 다시 접어 라운드 배율과 맞지 않으면 멈춘다. 규정 1인 등급 1~19와 표가 없는 모드는 `enemyEffectsAssumed`(근거 순서 없음 [추정·자료 없음]). 라운드 배율 값은 그대로(golden 불변). 재발 방지: 원인 제거 — 생성기가 효과 표에서 풀고 다시 접어 확인; 정한 모양은 `test/match/act3-abyss-round-effects.test.js` 「config enemyEffects…」.
  - **1인 표 잠정 조정**(2026-11-14, 관리자 결정: 잠정): 공식 CN 판 하나(등급 13, 绝境)에서 처음 맞는 적이 알려진 한 방을 맞았을 때 체력 막대로 잰 최대 체력 배율 — 1라운드 ≈ 0.79, 7라운드 ≈ 1.20, 12라운드 ≈ 1.39~1.52, 13라운드 ≈ 1.21. 지난 시즌 绝境 표(7라운드 0.96)보다 중반 오름이 두 라운드 이르다. `tools/build-data.mjs SEASON_ENEMY_MULTIPLIERS`·`pulled`: 1인 표마다 5~8라운드가 두 라운드 뒤의 공략 전술 겹을 쓰고 그 뒤로는 줄지 않는다 — 绝境 `[0,0,0,0,1,1,2,2,2,2,3,3,2,4]`(+ 12·13라운드 보급라인 ×1.08 → 체력 1.152(7) · 1.493(12) · 1.244(13)), 险境 `[0,0,0,1,1,2,2,2,2,2,3,4,5,5]`, 终极 `[1,2,2,2,3,3,3,4,4,4,5,5,6,7]`, 标准(모두 0)은 그대로. 绝境 13라운드는 잰 값대로 12라운드보다 낮다(관리자 결정 2026-11-15, 연합 방 배율과 견주어 봄; 규정의 공략 전술 변형에는 체력 −10~−25 %짜리가 있다 — 2026-11-14에는 지난 시즌 값으로 두었다가 되돌림). 이 낮춤 때문에 绝境 표만 「그 뒤로는 줄지 않는다」의 예외다. 아케인 맹약 추가 법술 피해는 숫자가 안 보여 체력에 안 들어간 것으로 셌다. [추정·서버: 판 하나·등급 하나만 잼 — 잰 라운드 밖, 공격력(같은 겹 수를 따름), 险境·终极 표는 같은 당김을 넣은 지난 시즌 값, 묶음 안 등급은 같은 표]
  - **보급라인이 빼는 적**: 규정의 보급라인·보급라인 II(그리고 VI~VIII)는 `enemy_exclude`에 보스 소환물 둘 — 가상적: 갑주의 '갑주를 꿰뚫는 탄환'(`enemy_9016_acstmr`)과 가상적: 관의 '단현지음'/'열관지음'(`enemy_9023_acdums`) — 을 더 넣었다(맹약 하반기 표에는 없음). 보스 소환물은 그 판의 보스 라운드 배율을 받으므로(`bosses.js summonMods`, PR #272), 두 소환물은 그 시즌의 보급라인 효과가 자기를 빼면 HP에서 보급라인 몫(`supplyHpMul`)을 다시 뺀다(`supplyExcluded`가 전투의 시즌 자료 `aceffect_enemy_2`·`2_2`를 읽음). 그 몫이 있는 판은 연합 초월 시뮬레이션(`mode_multi_abyss`)의 보스 라운드(14·15, ×1.8252). 맹약 하반기는 그대로, 요마(妖怪) 같은 다른 소환물은 그대로 받는다. 공략 전술·강행군의 `enemy_exclude`에 새로 든 넷(`9024_acsgnt`·`9025_aclts`·`9026_acltm`·`9038_achest`)은 우리 편 단위라 닿을 일이 없다.
  - 현상금(`ENEMY_GAIN` 135)·전술 결정(`BUFF_GAIN` 31)·정예화 보정(`CHAR_MAP` 4)은 새 ID·바뀐 ID 모두 지난 시즌과 같은 버프 키라 블랙보드대로 돈다(`content/choices.js`) — 현상금 적 키는 모두 규정 적 자료에 있고 키트가 있으며, 맹약 서약 카드의 맹약 ID도 모두 규정 맹약에 있다. 지난 시즌의 적 약화 카드 9장(排斥·责罚·裁决)은 규정에 없다.
  - 시험: 같은 파일 「规程 补给线 leaves the leaders' summons…」(두 시즌을 같이, 실제 보스 웨이브의 가지 생성으로).
  - golden `act3-matches`의 1인 판은 로비처럼 등급 모드(`modeIdFor` → `mode_single_<등급>`: 6 险境·13 绝境·17 终极)로 돈다(2026-11-20). 전에는 `mode_single_normal` 등 규정에 없는 모드를 찾아 모드 값 전부(라운드 배율·전장·보스 가중치·맹약 목록)가 빠진 채 돌았다 — 보스도 없이 13라운드에서 끝남. 재발 방지: 원인 제거 — `tools/golden.mjs runMatch`가 로비의 `modeIdFor`로 모드를 정하고, 그 시즌 config에 없는 모드면 멈춘다.
- **프로스트(`enemy_1042_frostd`, 비행 적)의 공속 감소 오라는 곱하기**(2026-12-20, 공식 클라에서 확인 — EN·CN 프리팹 같음): 재능 `Talents/atkSpeedDown`의 `AuraAbility`(반경 `defup.range_radius` 2.5, 침묵되는 재능)가 범위 안 오퍼레이터에게 거는 `frostd_t_attack_speed_down`은 ATTACK_SPEED(`attributeType` 7) MULTIPLIER(`formulaItem` 1, 최대 중첩 1)이고 값은 블랙보드 `atkSpeedDown.attack_speed`(−0.5) — 공격 속도 ×0.5(엔진 `aspdPct`: (기본 + 더하기) × (1 + Σ), 오리지뉴턴트 악성 종양과 같은 꼴). 공속 버프가 쌓인 오퍼레이터일수록 더 깎인다(공속 200이면 100). 2026-12-19까지는 `× 100`으로 더하기 −50을 걸어 공속 200에서 150에 그쳤다(전투 golden 이동). 적 프리팹 전수(EN·CN, 능력에 박힌 버프의 `attributeModifiers`)에서 공속을 MULTIPLIER로 거는 것은 이 둘뿐이고, 더블린 헤타이로이 위병대(`enemy_1174_duholy`)·`enemy_10085_hllevi_2`의 공속 감소 등 나머지는 `formulaItem`이 없는 더하기다. 재발 방지: `test/content/enemies_bosses.test.js`(프로스트: 공속 버프 +100을 받은 오퍼레이터가 200 × 0.5).
- **적 종류 표(`enemyInfoDict`)**(2026-11-12 확인): 종류마다 소속 적 키의 목록일 뿐 규칙이 없다 — 규정에서 새 종류 정예(CRITIC 33)·재생(REBORN 32)이 생기고, 은신(INVISIBLE)·굴절(REFLECTION)은 새 항목 셋(가상적: 영역 `9034_acblk`, 경안 `9039_acrefm`·경파 `9031_acrefd`)이 더해졌을 뿐 종류 설명(`enemyTypeDatas`)은 그대로다. 새 두 종류의 설명(「此类敌人在特定条件下造成高额伤害」·「此类敌人首次被击倒后会重生」)은 소속 적의 키트가 하는 일을 적은 것이고, 종류에 거는 전역 버프는 규정 레벨(`globalBuffs` 없음)·표 어디에도 없다. 그래서 종류는 특수 적 뽑기(`factions.json types[*].pool`·`entries`)와 도감 표시에만 쓰이고, 재생 등 동작은 적마다 자기 프리팹대로(`enemies/critic.js`·`reborn.js`).
- 시험: 같은 파일 「规程 假想敌：铳 is blockable…」(지난 시즌 판도 같이: 늘 저지 불가·사거리 안 방어력 최고)·「量变之械…」·「规程 enemies with a kit: … SILENCE lines」.

### 리더 적의 침식 (2026-11-15, 2026-11-20 맹약도)
- **규칙**: 리더 적은 두 시즌 모두 다른 적처럼 침식(侵蚀) 손상을 받는다 — 클레멘티아(`char_4231_clemnt`)의 침식이 보스에게도 쌓이고 폭발한다
  (리더의 원소 게이지 2000, PRTS 「元素」). 전에는 맹약에서 「最终攻势中，敌方领袖不会受到侵蚀损伤」(연구 06 §10.1)를 따라 리더에게 가는 침식을
  취소했으나 2026-11-20에 걷었다.
- **근거**: 중국 서버(규정) 플레이 제보(2026-11-15) — 클레멘티아 S3로 보스에게 침식이 걸림. 맹약 문구는 출처가 없다 — PRTS 「卫戍协议：盟约」·
  「卫戍协议/帮助」에 없고(2026-11-15), PRTS 전문 검색 「侵蚀损伤 领袖」에도 이 규칙은 안 나오며(2026-11-20; 「元素」는 리더의 게이지만 2000), 맹약
  공식 자료 어디에도 면역이 없다(2026-11-20 확인): ① 맹약 표 `activity_table` `act2autochess`(보스 정보·상수·효과 블랙보드에 원소 키 없음,
  `autoChessData.gameTipsList`의 최종 공세 팁 둘은 「两名参与者会处于同一个战场」·「所有人将一起对敌方领袖造成伤害」뿐) ② 맹약 레벨
  `level_act2autochess_m01`~`m04`·`level_autochess_enemy_data`(`globalBuffs` 비었고 `runes` 없음, 리더 `enemyDbRefs` 덮어쓰기 없음) ③ 리더의
  적 표(`enemy_database`: `epDamageResistance`·`epResistance` 0, 원소 면역 칸 없음) ④ 리더 프리팹(EN·CN 같음: 이상 플래그에 원소 면제 `ELEMENT_FREE_ALL` 없음) ⑤ EN 버프 템플릿
  `autochess_boss_buff`(받은 피해 `ON_TAKE_DAMAGE`의 30만 거름 — 원소 손상은 그 이벤트가 아님) — 공식 클라에서 확인.
- **코드**: 리더에 대한 예외 없음(`server/sim/content/bosses.js`에 침식 취소 없음). 시즌 스위치 `leaderTakesErosion`은 지웠다.
- **함정(2026-11-18 고침)**: 시즌 스위치를 처음에는 전투 자료의 `config`에서 읽었는데, 브라우저 sim 자료에는 `config`가 없다(`public/js/battle/runner.js
  SIM_DATA_FILES`, `/data.js` 대역도 같은 자료). 그래서 사람이 접속한 전투(클라 전투 — 최종 공세 포함)에서는 규정에서도 맹약 규칙이 켜져, 클레멘티아의
  침식이 리더에게 전혀 쌓이지 않았고(게이지도 안 보임) 서버가 돌린 전투에서만 쌓였다. 아래 「남은 재배치 시간」도 같은 이유로 클라 전투 결과에서 빠졌다.
  시즌 스위치는 전투의 것(`Battle` `season`)을 읽는다: 매치가 `newBattle`·전투 spec(`server/sim/spec.js` `season`, 기본 시즌이 아닐 때만)으로 넘긴다.
  `eslint.config.js`가 `server/sim/` 안에서 `config` 읽기를 막는다.
- 재발 방지: `test/match/act3-unite-redeploy-erosion.test.js`(클라 전투 spec + 브라우저 자료 모양) · `eslint.config.js`(sim의 `config` 읽기 금지)

### 규정 연합 방어 — 남은 재배치 시간 (2026-11-15)
- **규칙**: 규정에서 자기 전투가 끝날 때 쓰러져 있던 오퍼레이터는 연합 방어(联防)에 들어가 곧바로 강제 퇴장한 뒤, 자기 전투에서 남은 재배치 시간만
  기다린다(그 전투에서 받은 재배치 시간 단축도 그대로 이어짐). 다 돌았으면 DP와 칸만 기다린다. 맹약은 그대로 재배치 시간 전체를 처음부터(위 「联防 전장」·
  docs/META.md §4).
- **근거**: PRTS 卫戍协议/帮助 §联防阶段 「自卫戍协议：规程·序列Ⅰ起，作战结束时为退场状态的干员在联防阶段将继承剩余再部署时间」(2026-11-15 확인) +
  중국 서버 플레이 제보(2026-11-15: 지난 시즌처럼 5초 남기고 넘어가면 다시 처음부터 기다리지 않음).
- **코드**: 시즌 스위치 `shared/seasons.js uniteKeepsRedeploy`(규정 켬, 전투의 `season`으로 읽음 — 위 「리더 적의 침식」 함정). 전투 결과 `unitsEnd`가 쓰러진 오퍼레이터의 `respawnLeft`(남은 초, 켜진 시즌만 —
  맹약 결과·digest는 그대로)를 내고(`server/sim/battle/lifecycle.js _buildResult`; 클라 보고는 `shared/protocol.js isUnitEnd`·`server/match/fields.js`가
  0–10000초로 검사), `server/match/unite.js`가 `carryState { down: true, respawnLeft }`로 넘기며, `Battle._beginWave`가 그 값을 타이머로 쓴다.
  [추정·자료 없음: 연합 방어 전장의 재배치 시간 효과(机变 征召 −50 % 등)가 이어받은 나머지를 다시 줄이는지 — 지금은 줄이지 않음] 재배치 고리는 이어받은
  시간을 전체로 그린다(`b.snap down`의 전체 = `respawnAt − deathAt`).
- 재발 방지: `test/match/act3-unite-redeploy-erosion.test.js`

## 규정 맹약 (2026-11-10)

규정(`act3autochess`)의 맹약은 시즌 전용 `data/seasons/act3autochess/bonds.json`으로 돈다. 맹약 기록의 버프 템플릿 키(`bbStr.key ?? key`, `[…]` 하위 키는 부모 템플릿, `_power`는 따로)가 구현을 고른다(`content/bonds/dispatch.js`): 맹약별 파일 `bonds/nation/<맹약>.js`·`bonds/general/arcane.js`가 자기 템플릿(`TEMPLATES`)을 등록하고, 등록되지 않은 템플릿은 아무것도 안 돈다(`node tools/season-coverage.mjs`가 보여 줌). 지난 시즌 템플릿을 그대로 쓰는 맹약(빅토리아·에기르 — act1 키, 수치만 바뀜)은 그 설치 함수가, 사르곤·쉐라그의 act3 기본 템플릿은 지난 시즌과 같은 설치 함수가 6명 공격력·한풍 없이 돈다(6명 효과는 따로 `_power` 템플릿 — 아래). 근거는 모두 규정 표의 `battle/buff_template_data.json`(캐시 `.cache/gamedata-act3autochess/`)과 맹약 수치(`buffs[].bb`, 한 맹약의 버프들이 블랙보드 하나를 나눠 씀)다. 맹약 효과를 붙이는 CN 전용 노드(`AutoChessAddBondStackCount`, 런타임 능력 프리팹)는 EN 클라에 없어 읽지 못했다 — 아래 [추정·CN] 표시가 그것이다.

- **판마다 결석 맹약 수**(관리자 결정 2026-11-13, 공식 판에서 본 값): 험지·극한·초월 시뮬레이션과 규정 등급 5~20(난이도 NORMAL·HARD·ABYSS)에서 핵심 맹약 5개·부가 맹약 5개가 빠진다(지난 시즌 3·4). 표에 이 값이 없고(공식 서버가 뽑음) `tools/build-data.mjs seasonBans`가 시즌마다 정해 `config.json bans`에 쓴다. 규정의 핵심 10·부가 11개(가중치 0 빼고)에서 뽑으므로 각각 반, 반 가까이 빠진다. 표준 시뮬레이션·규정 등급 1~4(FUNNY)와 고속 시뮬레이션(FAST)은 핵심 0·부가 2(지난 시즌 FUNNY 0·1, 고속은 칸이 없어 0·0이었다). 근거는 공식 녹화 넷: 연합 표준 두 판 핵심 0/8·부가 2/10(BV11NW869ELq 3·4편), 연합 험지·극한 핵심 5/10·부가 5/16(같은 영상 5·10편), 연합 초월 브리핑 15번 모두 5/10·5/16(BV13LWM6BEvY), 단독 규정 등급 20 부가 5/16(BV12ZWP6pE7m), 단독 규정 등급 1 부가 2/10(BV1fnWn6QEf9), 고속 부가 2/10(BV1MyWn6TEBq). 녹화가 없는 등급 2~4·6~19는 같은 난이도의 값 [추정·자료 없음: 그 등급의 녹화 없음]. 단독의 핵심은 결석 수가 아니라 두 묶음 중 하나를 고르는 공식 규칙이다(아래 「1인 규정 핵심 맹약 두 묶음」 — 핵심 수는 연합과 커스텀만 씀). 커스텀 설정의 무작위 금지 수 범위는 시즌의 공식 범위다(`shared/ruleset.js customBanLimits`: 그 시즌 `config.json bans`의 최댓값까지 — 규정 핵심 0–5·부가 0–5, 맹약 0–3·0–4; 2026-11-15 규정 커스텀을 열 때 넓힘, docs/rules/ui.md 「규정 모드」).
- **1인 규정 핵심 맹약 두 묶음**(2026-11-18, 관리자가 준 공식 CN 화면 셋 — 1인 규정 등급 4·5·20의 「确认本局信息」): 1인 규정은 핵심 맹약을 결석 수로 뽑지 않는다. 모드가 여는 핵심 맹약(가중치 0과 모드 `inactiveBondIds`를 뺀 것)을 무작위로 반씩 두 묶음으로 나누고, 브리핑에서 하나를 고르면 고르지 않은 묶음 전체가 그 판의 결석 핵심 맹약이 된다(그 오퍼레이터 금지는 위 「규정 핵심 맹약 금지」 그대로). 묶음 수는 등급 5~20이 5 + 5, 등급 1~4와 고속은 에기르·카시미어가 모드에서 꺼져 4 + 4(화면과 같음). 부가 맹약은 결석 수대로 뽑고 고르기와 상관없다. 처음에는 왼쪽 묶음이 골라져 있고, 묶음을 눌러 바꾼다 — 준비 완료 전까지 몇 번이든, 준비 완료 뒤·브리핑 뒤에는 안 됨 [추정·화면: 관리자 기억(2026-11-18) — 누르는 장면·첫 화면 녹화 없음]. 구현: 시즌 스위치 `soloBondGroups`(`shared/seasons.js`), `server/match/pool.js drawDisabledBonds`가 공식 뽑기와 같은 핵심 목록 섞기 한 번으로 나눔(앞 ⌊n/2⌋ = 오른쪽 묶음, 나머지 = 왼쪽, 묶음 안은 표 순서) — 그래서 다른 뽑기는 하나도 안 움직이고, 왼쪽을 고른 등급 5+ 판은 전의 핵심 5개 뽑기와 결석이 같다(규정 golden 그대로). 메시지 `g.bondGroup {idx}`(`shared/protocol.js`, `server/match/match/phases.js pickBondGroup`)가 결석 맹약·금지 오퍼레이터·공용 풀·선발 재고를 다시 만든다(전략 고르기 전엔 풀에서 아무것도 안 뽑음). 보기 `m.public.bondGroups {groups, picked}`(재접속도 같은 보기). AI 자리와 AI 托管 자리는 곧바로 준비 완료라 보이는 묶음(처음엔 왼쪽)을 그대로 두고, 그 판의 계획은 고르지 않은 묶음을 꺼진 맹약으로 본다(`bot.js bondOff`). 연합 규정·커스텀 규칙(제 핵심 수와 맹약 지정)·맹약 시즌은 그대로. 브리핑 화면의 두 묶음 칸은 아직 없다(지금 화면은 고르지 않은 묶음을 결석으로만 보임). 재발 방지: `test/match/solo-bond-groups-act3.test.js`.
- **임시 중첩(临时层数)**: 그 전투에만 있는 중첩(`AutoChessAddBondStackCount` `_isTemp`). 전투 안에서는 고정 중첩과 똑같이 세어 효과·맹약 줄에 반영되고(`Battle.addLayers` `temp`), 결과에는 따로 남는다(`tempLayerGains`). 정산(`settle`)에서 전투 끝 특질(`SERVER_BATTLE_FIN` → `onBattleResult`)이 일부를 고정 중첩으로 바꾸고(`ctx.convertTempLayers`) 나머지는 사라진다. 우쿠시크 특질(`garrison_21`, 「<进入休整期时>场上每有一名【乌萨斯】干员…」)은 판 위 [우르수스] 오퍼레이터 1명당 N층, 베토치키(`garrison_184`)는 N층. 근거: 장비·전략 문구 「临时层数+1（每场战斗最多叠加12层）」, 특질 문구. [추정·CN: 임시 중첩에도 `layerGain` 훅(魔王류 +1)과 999 상한이 그대로 걸림. 「场上」은 전투가 끝난 뒤의 정비 판(쓰러진 오퍼레이터도 다시 판 위). 바꾸기에 맹약 활성은 안 따짐(문구에 없음)] 클라 결과 검증은 고정 중첩과 합쳐 상한 안인지만 본다(처치마다 생기므로 평평한 상한이 없음).
  - **규정의 보스전(최종 공세·숨겨진 핵심)에서도 전투 중 층 증가가 쌓인다** (2026-11-13, 관리자 제보 + CN 서버 플레이어 증언): 공식 규정 최종 공세 녹화에서 [우르수스] 맹약 수가 노란 글자(임시 중첩 있음)로 바뀌고 맹약 줄에 「제한됨」 같은 표시가 없으며, CN 서버 플레이어에 따르면 전투 중 특질은 보스전에서도 모두 중첩된다. 공식 클라에서 확인: 맹약 하반기(EN 클라)는 특질·맹약의 전투 중 층 증가 전체를 자기 전투 상태(`inSelfBattleState`)일 때만 돌린다(보스·연합 방어에는 없음 — 지금 우리와 같음). 규정(CN 클라)에는 `AutoChessGarrisonManager`에 층 증가마다의 검사(`_CheckCanAddBond`)와 맹약 효과의 층 증가(`AddBondStackCount`)가, `ScenePlayerData`에 임시/고정 중첩을 나눠 세는 것(`GetBondStackTmpCount`·`GetBondStackPersistCount`)이 새로 있다(이름까지만 확인). 구현: 시즌 기능 `bossLayerGains`(규정만 켬, `shared/seasons.js`)가 보스 필드의 `flags.layerGainsEnabled`를 켠다(`bossRounds.js`, 전투 미리보기 `intents.js`) — 고정·임시 중첩 모두 그 전투 안에서 효과·맹약 줄(임시는 노란 합계)에 반영되고, 보스 정산(`_finishFinal`)이 일반 전투의 정산과 같은 `settle.js _battleResultLayers`로 고정 층을 남기고 임시 층은 전투 끝 특질의 전환 뒤 버린다(관리자 결정 2026-11-13: 「보스전도 일반 스테이지처럼 중첩되니 그 전투 이후에도 유지」). 그래서 최종 공세에서 얻은 층은 숨겨진 핵심 전투와 결과 화면에 남는다(숨겨진 핵심 조건의 층 합계는 지금처럼 보스 라운드 정비 끝에 잼). 연합 방어(联防)는 그대로 꺼짐(관리자 판단 2026-11-13 「아마 안 쌓임」). 시험: `test/match/finalAssault.test.js` 「boss field layer gains follow the season」(실제 판 경로: 규정 켬·맹약 하반기 꺼짐), `test/content/bonds_act3.test.js` 「规程 boss fields stack IN_BATTLE layers」.
- **염국 `bondeffect_yan_2`**: 구성원 공격력 +(`atk_base` + `atk_per_stack`·L)(MULTIPLIER = 직접 곱연산). 6명: 구성원이 입히는 피해(부가 피해 빼고 — 템플릿 `yan_power`의 `FilterDamageModifer` ADDITION 부정)마다 무작위 원소(`RandomSetter element_type` 1…5: 신경·침식·작열·괴사·광조) 손상 공격력 × min(`ex_atk_scale_max`, `ex_atk_scale_base` + per·L). 같은 필드의 모든 적은 폭발 냉각에서 ×(1 + min(max, `ep_break_recover_speed_base` + per·L)) 빨리 돌아온다(`yan[enemy]` `EP_BREAK_RECOVER_SPEED`, 필드에서 6명인 플레이어 중 가장 높은 염국 중첩). 5번 원소 **광조**(`ElementType` ANGER, CN 전용 — 엔진 `rampage`)는 적에게만 있다: 폭발(CN 템플릿 `ep_break_anger` → CN 클라 버프 표 행 `ep_break_anger_enemy`)은 15초(CN `ep_breakbuff_table` ANGER) 동안 공격 속도 +`attack_speed`(20)이고, 1초마다(첫 번은 1초 뒤) `anger_damage_accum`에 `anger_damage_step`(130)을 더한 뒤 (누적 + `anger_damage_base` 160) × 간격의 원소 피해(무출처, `BleedingDamagePerSec` — EN 클라에도 있는 노드, 공식 클라에서 확인) — n번째 초에 160 + 130·n, 15번째에 2110(용어 `ba.dt.rampage2` 「最多2110」과 같음). 이 표의 凋亡 행(800/초·15초·−50 %)이 우리 상수와 같아 읽기를 맞춰 봤다. 원형 바 색 `#ef2bcc`(CN `enemy_ep_slider`·`char_ep_slider`의 5번째 `_elementDatas`, 폭발 색도 같음). 오퍼레이터의 광조 폭발은 아래 「오퍼레이터의 광조 폭발」.
- **우르수스 `bondeffect_ursus`**: 구성원 공격력·HP +(base + per·L). 구성원이 적을 쓰러뜨리면(`ON_TARGET_KILLED`) 임시 중첩 +`temp_bond_stack_cnt`(2, 6명이면 `[power]` 4). **구성원이 자기 자신을 쓰러뜨려도 같다**(2026-11-22, 관리자 제보 — CN 공식 플레이로 확인): Misery 「消解空间」 표식의 쓰러뜨림(아래 「Misery」, 처치자 = 자기 자신)·자기 원암 용제 피해의 쓰러뜨림마다 +2. **구성원이 아군을 쓰러뜨려도 같다**(2026-11-22, 관리자 제보 — CN 공식 플레이로 확인: 변형 구조체 + 우르수스 호흡기로 우르수스 소속이 된 “레이지 아이언하이드”가 S1로 아군을 쓰러뜨릴 때마다). 그래서 대상의 진영을 거르지 않는다. 시험 `test/content/band_skill_marks_act3.test.js` 「消解空间 (Misery) on a 乌萨斯 operator…」(자기 처치, 실제 판 경로), `test/content/bonds_act3.test.js` 「规程 乌萨斯: a member's knock-out of an ally…」. [추정·CN: 「其他单位」 = 그 구성원이 쓰러뜨린 적 — `ON_TARGET_KILLED`의 대상 종류는 CN 노드라 못 읽음] 6명: 1초마다(구성원이 나온 뒤 1초부터) 저지 중인 적 하나하나에 공격력 × (`atk_scale_base` + per·L) 마법(지속), 살아 있는 출처에게 받는 피해(진실·지속 빼고)를 ×(1 − min(1, `damage_one_minus_base` + per·L))로 깎고 깎인 만큼을 10초 동안 1초마다 1/10씩 진실 피해(그 출처가 낸 것)로 다시 잃는다. 출처가 쓰러지면 멈춘다. 맞을 때마다 따로(`disableOverride`). 처치당 임시 중첩을 늘리는 전역 블랙보드 `ursus_extra_bond_stack_cnt`는 자리만 있다(`ursusExtra`) — 그 값을 주는 것은 전략이 아니라 특질 `garrison_23`(`act3autochess_gar_effect_ursusexbondcnt`, 묶음 sim-N).
- **이베리아 `bondeffect_iberia`**: 템플릿은 적에게 붙는 `iberia[enemy]` 하나. 구성원이 적에게 입히는 피해(부가 피해 빼고)마다 — 적·구성원 쌍마다 0.2초에 한 번(`[enemy_cd]`) — 그 구성원의 지속 마법 피해 1중첩(`[enemy][dot]` STACK 최대 10, `independentCharacterSource`, 첫 중첩부터 10초, 10중첩일 때만 시간 갱신, 끝나면 모두 사라짐): 1초마다 공격력 × (`dot_atk_scale_base` + per·L) × 중첩. 6명: 그 2배, 맞을 때마다 이동 속도 −4 %(한 적에 하나, 최대 20중첩 −80 %, 10초), `prob_base` + per·L 확률로 그 피해가 대상 반경 1.0 안 다른 적 하나(무작위)에게 튀어 공격력 × `atk_scale`(3) 마법(스플래시). 튄 피해는 다시 튀지 않고(`iberia_p_damage`) 중첩은 붙인다. 출처가 사라지면 남은 틱은 마지막 공격력으로 출처 없는 피해. 「연금 유닛」은 맹약이 [이베리아]인 유닛 그대로(지금 소환물은 구성원이 아님).
- **시라쿠사 `bondeffect_siracusa_2`**: 배치 때 공격 속도(지난 시즌과 같음). 6명: 구성원의 일반 공격이 낸 피해마다(아래 「능력 계열」, 구성원마다 0.2초에 한 번) `prob`(0.65)로 무작위 상태 이상 하나(`abnormal_buff[random_creator]`: 기절·공포·유인·한기·마비·속박) min(max, base + per·L)초. 1초마다 상태 이상을 2종 이상(`abnormal_buff[count]`, 한기와 동결은 하나) 가진 적은 자신과 반경 1.1 안 적에게 `damage_value_base` + per·L 진실(출처 없음). [추정·CN: 적 버프의 발동 간격(`siracusa_power[enemy]` ON_BUFF_TRIGGER)은 전역 버프 자료에 있어 문구 「每秒」대로 1초]
- **능력 계열**(2026-12-26, 공식 클라에서 확인): `FilterAbilityFamily`는 지금 도는 능력(`Battle.Context`의 맨 위)의 계열만 본다. `ATTACK_OR_COMBAT`은 ATTACK·COMBAT 둘이고 SKILL은 안 든다: 유닛 모드의 `_attack`·`_combat`(`UnitMode.OnInit`)이 낸 피해만 통과한다. ① 지속형 스킬이 켜진 동안의 공격은 모드의 공격이라 든다. 다음 공격 스킬(`ReplacementSkill`)·즉발 스킬이 제 능력으로 내는 타격은 `BasicSkill.familyGroup` SKILL이라 안 든다(예외: 노시스 S1 `ReplacementSkillAsAttack`, 무스 S1 `NextAtkAdditionSkill`). ② 공격 피해 안에서 도는 버프 그래프는 그 능력을 물려받는다(`Context.BeginChangeGard`가 맨 위를 베낌): 불피스폴리아 재능 1의 추가 마법 피해, 비질 S3의 추가 피해, 장비·맹약의 부가 피해, 키트가 `onEachHit`·`attack` 훅에서 내는 부가 피해도 굴린다(공격의 타격과 착탄 동안 `enterAttack`이 켜 둠). 페넌스의 반사는 적의 공격 능력을 물려받아 굴리고, 적 스킬이면 안 굴린다. ③ 버프의 틱(`Buff.OnTick`)에는 능력이 없다: 지속 피해와 라플란드 더 데카덴차 S3의 1초 맥동(`whitw2_s3_t[slow_and_damage]` ON_BUFF_TRIGGER)은 안 굴린다. 플레임테일의 반격 둘째 타격(`flamtl_t_1[attack]` ON_BUFF_TRIGGER)도 같다. ④ 라플란드 더 데카덴차의 드론은 평타·S1·S2에서 모드 공격의 하위 능력이라 들고, S3의 것(`WolvesDispersed`)과 다른 메카 캐스터의 붙은 드론은 GENERAL이라 안 든다. 토가와 사키코 S3의 오르간 음표(`GeneralAbilities/ExtraAttackMagic`)도 같다. ⑤ 모드가 공격 대신 내는 재능 능력(`_isModeTalent`, 신호 `T.<n>`)은 TALENT라 안 든다. ⑥ 지속형 스킬의 제 모드 공격이 내는 뒤 타격(나란투야 S2의 돌아오는 탄, 클레멘티아 S2의 스플래시 등)은 든다. ⑦ 적 스킬은 `_castLikeAttack`일 때만 ATTACK이다. 구현은 `server/sim/damage.js byAttackOf`(피해의 `byAttack`; 피해 안에서 낸 피해는 바깥 것을 물려받음, 키트가 직접 줄 수도 있음). 재발 방지: `test/content/siracusa2-attack-family.test.js`.
- **카시미어 `bondeffect_kazimierz_2`**: 배치마다 공격력(지난 시즌과 같은 필드 한 계수). 6명: 구성원의 배치·스킬 시전 뒤 `ex_damage_duration`(30)초 동안(`[ex_damage]` EXTEND) 입히는 피해(부가 피해 빼고)마다 공격력 × `ex_atk_scale_base`(0.65) 진실 부가 피해.
  - **6명 교대**(2026-11-11): 지상 배치 구성원(`[power]` ON_BUFF_START → `CheckBuildableType` MELEE `_checkOriginCondition`, 우리 `def.position` MELEE)이 쓰러지면(`[switch]` ON_OWNER_FINISH의 HP_ZERO·HP_ZERO_WITH_NO_SOURCE = 우리 'killed', 철수·강제 퇴장은 아님) 그 구성원은 떠나고(쓰러진 몸 없음·재배치 없음) 정비 구역 맨 오른쪽(`_selectType` RIGHT, 칸 번호가 큰 쪽 — 새 기물이 오른쪽부터 채우는 그 순서) [카시미어] 지상 배치 오퍼레이터(`_checkBond`·`_buildableType` MELEE)가 그 칸에 같은 방향으로 배치된다(`AutoChessMarkSwitchWithHand` `_putType` ORIGINAL). 들어온 오퍼레이터도 구성원이라 배치 수·`[ex_damage]`·자기 교대를 그대로 받고, 맹약 활성은 전투 입력 그대로(문구 「不改变当前盟约的激活状态」). 후보가 없으면 보통처럼 쓰러진다. 엔진: 전투 입력에 그 플레이어가 6명일 때만 정비 구역의 [카시미어](또는 조화) 지상 배치 오퍼레이터(`reserve`, 칸 번호와 로드아웃 — spec은 관전자에게도 가므로 나머지 정비 구역은 싣지 않음)가 실리고, 6명인 플레이어의 후보는 콘텐츠 설치 전에 「대기 유닛」(`battle.createReserveAlly`)으로 만들어져 맹약·장비·키트 훅을 보드 오퍼레이터처럼 받는다(docs/SIM.md §1.1).
  - [추정·CN: `AutoChessMarkSwitchWithHand`는 CN 전용 노드라 못 읽음 — 들어오는 칸은 쓰러진 구성원이 누운 칸(우리 `restTile`), 전투가 끝난 뒤 보드·정비 구역은 그대로(「Mark」가 정산에서 자리를 바꾸는지 모름), 한 번 들어온 후보는 다시 안 쓰고, 정비 구역은 전투 시작 때의 것(전투 중 구매가 있다면 반영 안 함)]
- **아케인(act3 템플릿)**: 구성원이 입히는 피해(부가·원소 빼고)마다 공격력 × (`atk_base` + per·L) 마법 부가 피해. 3명: 필드의 적은 피해(원소 빼고)를 받을 때마다 마법 저항 −1, 최저 `magic_res_max_base` + per·L(≥ `magic_res_max_min`). 또 3명(자기 플레이어의 수, 템플릿 ON_BUFF_START → 런타임 능력 `act3autochess_bond_mag_power[immune_invisible]`)이면 구성원 공격 범위 안 적의 은신이 꺼진다 — 같은 문구의 모듈 효과(「攻击范围内敌人的隐匿效果失效」, `kits/shared/tier4.js reveal`)대로 배치 중 0.2초마다 범위 위의 은신 적에게 짧은 반은신. [추정·CN: 능력 프리팹은 CN 전용 — 범위는 그 구성원의 현재 공격 범위, 갱신은 엔진의 오라 방식] 지난 시즌 아케인(act2 템플릿)은 그 시즌에서만 돈다(`addon/battle.js TEMPLATES`에 act3 템플릿이 없음).
- **취합(聚合, `docShip`, 공식 한국어 이름 없음) `bondeffect_doc`**: 구성원 공격 범위 안 아군은 초당 구성원 공격력 × (`heal_base` + per·L) HP 재생, × (`ep_heal_base` + per·L) 원소 손상 회복. 3명: 그들에게 비호 `damage_res_base` + per·L(`damage_resistance[inf]`). 구성원이 여럿이면 재생은 더하고 비호는 가장 큰 것.
- **라이타니엔 `bondeffect_lethania`**(`bonds/nation/lethania.js`): 구성원 공격력 +(base + per·L). 필드의 적이 쓰러지면(`[enemy]` ON_OWNER_FINISH: HP_ZERO·출처 없는 HP_ZERO·FALLDOWN — 우리 엔진의 `killed`) 그 자리에서 `[summoner]`: 그 플레이어의 살아 있는 소환물이 상한(필드에 6명인 플레이어가 있으면 `summon_cnt_max_2` 20, 아니면 `_1` 10) 아래면 min(max, `summon_prob_base` + per·L) 확률로(L = 필드에서 가장 높은 라이타니엔 중첩), 필드에 6명이 있고 min(max, `big_prob_base` 0.3 + 0.001·L) 확률이면 「한 악부」(`enemy_9026_acltm`), 아니면 「한 마디」(`enemy_9025_aclts`)를 가장 가까운 지상 칸에. 6명(자기 플레이어)이면 구성원이 쓰러질 때도 같은 소환(`_power`). 소환물은 공격력 +(base + per·L)(`[summoned]`, 필드 최고 중첩). 「한 악부」가 있는 동안 [라이타니엔] 오퍼레이터 공격 속도 +20(재능 `Aura.base_attack_speed`) — **악부마다** +20이라 둘이면 +40, 쓰러진 악부의 몫만 끝난다(규정 `buff_template_data` `acltm[atk-spd]`가 라이타니엔 오퍼레이터마다 파생 버프 `acltm[atk-spd-core]`를 `disableOverride`로 따로 걸고 끝날 때 `FinishDerivedBuff`, 재능의 `attack_speed_per_stack`은 0 — upstream PR #956과 같음), 공격 3번 뒤 다음 공격 칸에 Sk1을 시전해 두 번 쏜다(2026-12-13, 공식 클라에서 확인 — 프리팹 `Skills/Sk1` `MultiRangedAttack`+`EnemySkill`, 데이터 `skillCast.sk1`·`sp`): SP는 일반 공격마다 1(INCREASE_WHEN_ATTACK, 최대 3, 시전은 공격이 아님), 차면 다음 공격 칸에 일반 공격 대신 그 공격의 대상에게 시전 — 제 클립 `Skill`을 1.167초(`_timeMode` 1: 클립 길이, 공격 간격과 무관), 클립의 두 `OnAttack`(0.533·0.767초, `_additionalTimes` 1·`_waitAttackEventForAllAttacks`)에 `projectile_enemy_acltm_sk`를 하나씩, 공격력 × 1의 공격; 시전이 끝나거나 끊기면 주 공격 쿨이 간격 전부로 다시(`_resetMainAbilityCdWhenCastEnd`·`_resetCdWaitFirstPeriod`), 기절은 남은 탄을 끊음. 걷는 아군의 공격 차례(`walker.js` `turn` → `ai.js startTurn`)로 시전한다. 전에는 넷째 일반 공격 0.234초 뒤 일반 공격을 한 번 더 쳤다(클립·투사체·시전 시간·쿨 재시작 없음). 재발 방지: `test/content/bonds_act3.test.js` 「规程 莱塔尼亚 6: “一个乐部” at 0.3…」·「…a stun cuts “一个乐部”'s Sk1 cast…」.
  - 소환물은 적 자료를 그대로 쓴 **걷는 아군**(`bonds/walker.js`, 토큰 `walks`): 칸을 차지하지 않고(`battle/deploy.js`), 1초마다 필드 전체에서 대상을 골라 적과 같은 걸음(`walk.js walkCursor`, 적 자료 이동 속도)으로 다가가며, 저지할 때·공격 동작 중에는 선다. 저지는 자기 위치에서 오퍼레이터와 같은 접촉 규칙(`battle/blocking.js`, 자료 `blockCnt` — 한 마디 1, 한 악부 2), 공격은 적처럼 둥근 범위(`rangeRadius`, 0이면 저지한 적만). 禁疗(프리팹 공통 능력 `heal_free`, 이상 효과 HEAL_FREE — 적 기록 `abnormal`, 위 「치료 금지와 孤立」), 재능 `Bleeding`: 1초 뒤부터 1초마다 최대 HP의 10 %를 출처 없이 잃음(`aclt[bleeding]` DamageViaMaxHpRatio PURE) — 10초 산다. 공식 클라에서 확인: 소환은 `SummonEnemyWithRuntimeRoute`(`_unharmful`, `_noEndPosition`), 「한 마디」 프리팹의 선택자는 모두 `_targetSide` ENEMY, 대상 추적 능력(`_enableTraceTarget`, `_searchCoolDown` 1). 공식 녹화: 소환물이 사거리 밖의 적에게 걸어가 싸운다(upstream PR #943이 든 BV1SgWV6jEfJ 14:22–14:25·16:30–16:34) — 쫓아가는 것 자체는 녹화로 확인, 아래 줄의 추정은 그 세부(대상 고르기·다시 고르는 때).
  - [추정·CN: 대상 추적 능력의 클래스(`_dontMarkReachedByInAttackRange` 등)와 소환 노드의 새 필드(`_summonOnNearestPassableTile`)는 CN 전용이라 못 읽음 — 대상은 가장 가까운 선택 가능한 적(근접인 한 마디는 지상만), 사라지면 바로·아니면 1초마다 다시 고름, 적이 없으면 제자리; 공격 범위 안의 적은 걸음을 멈추지 않음. 적 자료 유닛을 플레이어 편에 두는 방법도 CN 쪽이라 못 읽었다. 한 악부의 오라는 소환한 플레이어의 구성원에게(노드가 누구의 오퍼레이터인지 말하지 않음). Sk1의 대상이 탄 전에 쓰러지면 그 탄은 안 쏘고 시전은 이어짐(적 `castSkill`과 같게). 두 플레이어가 라이타니엔인 공유 필드에서 적의 소환은 먼저 설치된 플레이어 몫(`[enemy]` UNIQUE). 소환물 공격력은 중첩이 바뀔 때 다시 셈(공식은 0.3초마다)]
- **사르곤 6명 모래 늪 `act3autochess_bond_eff_sargon_power`**(`bonds/nation/sargon.js installSand`, 수치는 그 `[tile_listener]` 버프): 자기 플레이어의 사르곤 6명이면 구성원이 스킬을 켤 때마다 공격 범위 안에서 그 구성원과 가장 가까운 지상(WALK) 칸 중 아직 모래 늪이 아닌 칸에 모래 늪 하나(칸 리스너 `act3autochess_bond_sargon_tile_listener`는 플레이어마다 하나, 같은 칸에는 다시 달리지 않음 — EN 클라 `AttachListenerToTileAbility.AttachToTile`). 지금 칸(점)이 모래 늪인 지상 적: 迟钝 min(`slow_max`, `slow_base` + per·L), 스킬이 켜진 구성원의 공격 범위 안이면 2배(능력 `act3autochess_bond_sargon_range`, 스킬 시작~끝, `[aura_buff]`); 들어온 뒤 `interval`(5)초마다 束缚 `unmovable_duration`(1)초 → 마법 min(max, `magic_damage_base` + per·L)(출처 없음, 지속, 환경 피해); 그 범위 안이면 1초마다 `[mag_damage_2]` 마법 min(max, base + per·L). `[checker]`가 0.3초마다 보고 어느 모래 늪에도 없으면 모두 끝(이웃한 모래 늪으로 옮기면 시계가 이어짐). 비행 적은 안 걸림. [추정·CN: `FindNearestTileInRangeToBB`는 CN 전용 노드 — 범위 = 구성원 공격 범위, 이미 모래 늪인 칸은 건너뜀(노드의 칸 표시 `ac_bond_eff_sargon_power[sand]`), 거리는 구성원 칸에서; 2배 판정은 0.3초 갱신 대신 틱마다] 깐 칸은 전투 메타 `sand`로도 나간다(`sandView`: 늦게 들어온 화면이 다시 깔도록, 2026-11-16). 그림은 fx.md 「규정 사르곤 모래 늪」.
- **예견 `bond_goods_disc_tier2`**(`bonds/general/visi.js`): `layer_list` 80·150 단계를 처음 넘을 때마다 [예견] 오퍼레이터 구매가 −`discount`씩 영구(80층 −1, 150층 −2). 지난 시즌처럼 150층에 모든 오퍼레이터로 넓어지지 않는다(문구 「所有【远见】干员购买价格额外永久-1资金」). 단계는 맹약이 켜져 있을 때만 잠기고 밀린 것은 켜지는 즉시(지난 시즌 할인과 같은 규칙), 값은 0 아래로 안 내려감. 10층마다 2자금은 지난 시즌 그대로.
- **기적 `bond_layer_shop_same_tier`**(`bonds/general/mira.js`, 관리자 결정 2026-11-22 — 공식 CN 영상): 처음 100층에 닿은 뒤(켜져 있을 때 잠김) 상점을 뽑을 때마다 — 라운드 시작, 수동 새로고침, 지령 새로고침 — **맨 오른쪽** 오퍼레이터 칸을 조달 센터 등급과 같은 티어로 다시 뽑는다(공용 풀, 사본 가중). 나머지 칸은 평소대로 뽑으므로 같은 티어가 다른 칸에도 나올 수 있다(보장과 따로 — 영상: 5레벨 라운드 시작에 맨 오른쪽과 왼쪽 3번째가 5티어). 야라 「인재 확보」가 오른쪽 칸을 정하면(`onRefresh` `pinned`) 기적 카드는 그 왼쪽(6레벨이면 오른쪽 둘 다 6티어). 지난 시즌의 100층마다 20자금은 없음. 무료 새로고침 확률은 수치만 바뀜(0.18 + 0.0025·L). [추정·서버: 상점 뽑기는 서버 몫 — 라운드 시작에는 새로 뽑은 칸만(동결로 남은 카드는 그대로, 새로 뽑은 칸 중 맨 오른쪽), 다른 효과가 일으킨 새로고침(`trigger`)은 제외, 기적이 켜져 있을 때만] 재발 방지: `test/content/bonds_act3.test.js` 「规程 奇迹」 둘.
- **빅토리아·에기르**: 템플릿은 지난 시즌 그대로, 수치만 시즌 것(빅토리아 장비당 0.4 + 승급 0.4, 에기르 부활 6명). 전략이 바꾸는 다른 방향(`_2`)은 규정 고유 템플릿이다:
  - **빅토리아 `bondeffect_victoria_2` → `act3autochess_bond_eff_victoria`**(2026-11-12, `bonds/nation/victoria.js installVictoriaAct3`, 락락 전략을 든 플레이어만): 장비 든 구성원 피해 배율은 같다. 6명: 전투 시작에 장비를 하나라도 든 구성원(`ON_BUFF_START`의 `equip_cnt` ≠ 0, 자기 플레이어 6명이면 `_power` 생성)이 스킬을 켤 때마다(`ON_SKILL_CAST_SUCCEED`) 둘레 3×3(`[share_equip]` `AutoChessShareEquipEffect`, 범위 `x-4`, 장비 티어 제한 없음 — 나란투야 사르곤의 `filter_item_level` 없음)의 오퍼레이터에게 자기가 든 장비 효과를 min(`share_equip_duration_max` 200, `share_equip_duration_base` 30 + `share_equip_duration_per_stack` 0.1·L)초 빌려준다(`items.js lendItemEffects`, 같은 장비를 다시 빌려주면 시간만 새로; 장비 하나·빌려 주는 이마다 따로 겹치고 효과 버프는 모두 빌려줌 [추정·CN: CN 노드는 EN 판과 필드가 달라 `_keyFilter`가 없음 — 겹침은 사르곤 쪽 EN 판정(「같은 장비 둘은 둘 다 효과가 있다」)을 옮김]). `[share_equip]`는 EXTEND라 돌고 있는 동안의 재시전은 시간만 새로 채우고 받는 오퍼레이터는 첫 시전 때의 그대로다(대상 캐시 `_targetsCacheKey`; 덮어쓰기 그룹은 새 버프를 안 더하므로 `ON_BUFF_ENABLE`이 다시 안 돎 — 공식 클라에서 확인). 그 버프가 끝나면(빌려준 구성원이 쓰러지거나 철수해도) `ON_BUFF_DISABLE` `AutoChessRemoveEquipEffectByAlias`로 빌려준 효과를 바로 거둔다(`items.js endLentItems`). 지난 시즌 6명의 「장비당 공격력」은 없다. 시험 `bonds_act3.test.js` 「洛洛's 维多利亚 6 (_2)」.
  - **에기르 `bondeffect_egir_2` → `act3autochess_bond_eff_egir`**(2026-11-12, `bonds/nation/egir.js installEgirAct3`, 글래디아 전략을 든 플레이어만): 템플릿은 지난 시즌(`act1…`)과 HP(`[max_hp]`)·삼키기(`ON_AUTO_CHESS_MODE_CHANGED` 범위 `1-1` = 앞 칸, 표시된 구성원을 거쳐 `x-5`, `[eat_mark]` 같음)가 같고 `ON_OWNER_FINISH`만 다르다. 6명: 구성원이 쓰러지면(HP_ZERO·HP_ZERO_WITH_NO_SOURCE·FALLDOWN = 우리 'killed') 그 구성원의 **첫** 쓰러짐일 때만(`egir_first_finish_flag` — 아무도 안 와도 씀), 그 플레이어의 소환이 `switch_cnt_max`(3) 미만이면(AUTOCHESS 전역 `bond_eff_egir_switch_cnt_<편>`, 누가 왔을 때만 +1) 정비 구역 맨 오른쪽의 그 칸에 설 수 있는 [에기르] 오퍼레이터(`AutoChessCheckSwitchWithHand`·`AutoChessMarkSwitchWithHand`: `_selectType` RIGHT, `_putType` ORIGINAL, `_checkBond` egirShip, `_buildableType` NONE)가 그 칸에 같은 방향으로 들어오고 구성원은 쓰러진 몸 없이 떠난다(카시미어 6명 교대와 같은 엔진: 대기 유닛 `createReserveAlly`·`fieldReserve`). 들어온 오퍼레이터는 `[attr_extend]`로 떠난 구성원의 삼키기 몫(`egir_bond_atk`·`egir_bond_block_cnt` `[extend]` — 공격력 최종 가산·저지 수; 체력 몫은 전략 장비의 `egir_band_equip_extra`가 있을 때만이고 이 모드에는 없음)을 받고, 자기 첫 쓰러짐에 다시 부른다. 맹약 활성은 전투 입력 그대로(문구 「不改变场上的盟约激活状态」). 전투 입력에는 그 플레이어가 6명이고 이 방향일 때 정비 구역의 [에기르](조화 포함) 오퍼레이터가 배치 종류와 상관없이 실린다(`hand` 규칙 `position` null). 시험 「歌蕾蒂娅's 阿戈尔 6 (_2)」 셋(실제 판 경로 포함).
  - [추정·CN: 정비 구역 소환 노드는 CN 전용이라 못 읽음 — 「현재 위치에 배치 가능한」(문구 「可部署至当前位置的」)은 쓰러진 구성원과 같은 배치 종류(특질 소환 `garrisons/effects/switch.js`의 `_checkOriginBuildable`과 같게); 횟수는 플레이어마다(지난 시즌 부활과 같게); 소환은 다른 쓰러짐 처리기 뒤(우선순위 −1000, 카시미어 교대와 같게)라 구원·불굴이 먼저 답함]. 삼키기로 쓰러진 구성원은 쓰러진 차례로 바로(공식 클라 — 위 「에기르(맹약) 부활은 공식 클라대로」, 2026-11-13; 그 전에는 삼키기 뒤 보드 순서)
- **쉐라그 6명 설산 거인 `act3autochess_bond_eff_kjerag_power`**(`bonds/nation/kjerag.js` → `bonds/giant.js`, 2026-11-11): 자기 쉐라그 구성원이 6명(`power_bond_char_cnt`)인 플레이어마다 전투 시작에 「不眠雪山」(`enemy_9024_acsgnt`, 공식 한국어 이름 없음) 하나 — 그 플레이어의 마지막 쉐라그 오퍼레이터 칸과 상하좌우(`x-5`) 중 지상 칸, 없으면 가장 가까운 지상 칸(`FindNearestPassableTileForLastCharacter` → `SummonEnemyWithRuntimeRoute _summonOnNearestPassableTile`). 라이타니엔 소환물과 같은 **걷는 아군**(`bonds/walker.js`, 禁疗, 동결 면역은 적 자료대로). 수치는 CN 프리팹(`battle/enm_pfb_36.ab`)과 규정 표 템플릿 `acsgnt[…]`:
  - 맹약 버프(재능 `BondBuff`, 1초마다): n = ⌊그 플레이어의 쉐라그 중첩 ÷ `stackStep` 3⌋, 공격력 +(0.5 + 0.01·n)·최대 HP +(0 + 0.02·n)(둘 다 MULTIPLIER).
  - **거인 형태**(覆雪苏醒, 처음 형태 `Giant`): 걸어서 대상을 쫓고(라이타니엔 소환물과 같은 추적 능력), 저지 없음(`block_free`). 사거리 2.4 안의 지상·공중 적 하나에 투사체 `projectile_enemy_acsgnt` 마법 — 투사체가 닿으면 그 주변 반경 1.1(`CircleCollider2D`) 안 **지상** 적 모두에게도 같은 피해(`_hitNumType` INFINITY, `_exceptTraceTarget`·`_alwaysHitTraceTargetInTheEnd`, 위장 무시). 저지할 수 있는 지상 적(BLOCK_FREE·LEVITATE·ATTRACTED가 아닌)이 0.8 안에 오면 `Switch2Snowy`(A_Change 1초, 침묵 무시) → 설산 형태.
  - **설산 형태**(覆雪坐定, `SnowyMountain`): 서서(UNMOVABLE_PRIVATE) 3명 저지(`BlockEnemy.block_cnt`, BLOCK_CNT). 사거리 안 지상 적에 투사체 없는 마법, 대상 주변 반경 1.5(`BlockEnemy.attack@ability_range_radius` — 撼地者 특성이 스플래시 반경을 읽는 같은 키) 안 다른 지상 적에게 공격력 ×1 스플래시(`_splashAtkScale` 1, `atk_scale_2` 없음). 동결된 적에게는 피해 ×3.5(`FrozenBreak.atk_scale`, `acsgnt[frozen-break]` ON_CALCULATE_DAMAGE AtkScaleUp)이고 그 적의 동결이 모두 풀림. `PowerAttack`: 1.1 안의 동결된 지상 적을 먼저 친다. 처음 앉은 뒤나 마지막 공격 뒤 5초(`SwitchMode.interval`, `acsgnt[mode-timer]` ON_AFTER_ATTACK에서 다시 셈)가 지나면 `Switch2Giant`(B_Change 1초) → 거인 형태; 그때 행동할 수 없으면 0.1초마다 다시(`[keep-switch]`, 시전은 안 끊음).
  - **【神迹之声】**(`Attract`, 설산 형태의 스킬, 비공식 풀이 「신적의 소리」): SP 시간마다 1, 처음 10, 18에서(B_Skill 5초) 공격을 멈추고(FORCE_DISARMED) 반경 1.5 안 적 모두를 자기 칸으로 유인(`acsgnt[attract]` ATTRACTED, 엔진의 `attract` 상태) — 시전이 끝나거나 끊기거나 거인이 쓰러지면 유인도 끝.
  - 화면에는 형태 전환 시작에 fx `phase`(`form`), 유인에 `lure`와 `skill` 이벤트 — 아군 편 적 모델 그리기는 fx 쪽.
  - [추정·CN: 형태 전환·`PowerAttack`·`Attract`는 CN 전용 스킬이라 시전 조건을 「휘두르는 중·시전 중이 아닐 때」로(휘두르기를 끊지 않음), 전환 클립에 OnAttack 프레임이 없어 형태는 클립 끝에 바뀜, SP는 두 형태 모두에서 참, 유인은 공격 사거리 안에 적이 있을 때 시작하고 자기 칸으로 끔. 「마지막 오퍼레이터」는 가장 늦게 배치된 것. 투사체 반경 1.1은 적 중심으로 셈(엔진의 스플래시 규칙). 0.8에서 앉기 시작해도 전환 1초 사이 걸어가는 적은 접촉 저지 반경(√0.5) 밖으로 벗어날 수 있음 — 저지 반경은 우리 엔진의 아군 규칙]
- **쉐라그 100층마다 쉐라그 만년빙**: 빅토리아 해머와 같은 지급(`bonds/templates.js payHammers`, `bond_layer_added_reward_equip`, 맹약이 켜져 있을 때·밀린 것은 켜지는 즉시). 보상 풀 `pool_equip_kjeragbond2`는 표에 없어(서버 쪽) 생성기가 그 시즌의 쉐라그 만년빙 하나로 만든다(`tools/build-data.mjs`, [추정·서버]).
- 임시 중첩의 화면 표시(맹약 줄 노란 합계, 상세 창 「层数 고정 + 임시」)는 ui.md 「임시 중첩 표시」. 라테라노는 이 시즌 표에 없어 목록·맹약 줄에도 없다.
- **규정 핵심 맹약 금지**(2026-11-14, 관리자 결정 — CN 플레이 제보): 판마다 뽑힌 금지 맹약(+ 모드의 고정 비활성 맹약) 중 **핵심 맹약**이 꺼지면 그 맹약의 오퍼레이터는 부가 맹약이 남아 있어도 모두 금지(상점 풀·선발 재고 `diyBanned`·브리핑 금지 목록). 핵심 맹약이 둘 이상인 오퍼레이터(비비아나 = 카시미어 + 라이타니엔 등 6명)는 그 핵심 맹약이 모두 꺼질 때만. 핵심 맹약이 없는 오퍼레이터는 지난 시즌 규칙(맹약 전부가 꺼질 때) 그대로. 시즌 스위치 `coreBondBan`(`shared/seasons.js bondsOff`, `server/match/pool.js drawDisabledBonds`), 맹약(지난 시즌)은 바뀌지 않음. 공식 녹화 근거(BV1hmWL6fEmQ, upstream 1b18b60c·PR #928이 인용한 시각): 00:13 「确认本局信息」의 금지 목록에 쉐라그 오퍼레이터 9명(데겐블레허만 빠짐), 01:20 같은 판의 개요에 꺼진 핵심 맹약 빅토리아·쉐라그·시라쿠사·우르수스·이베리아와 부가 맹약 다섯, 켜진 부가 맹약에 협동방어 등 — 부가 맹약이 켜진 실버애쉬 더 레인프로스트·노시스·쉐라·프라마닉스·마터호른도 금지, 핵심 맹약 둘이 켜진 데겐블레허는 금지 아님. 처음엔 CN 플레이 제보로 정했다. 시험 `test/match/pool.test.js` 「规程 (coreBondBan)…」. AI 托管은 그 판에 꺼진 핵심 맹약을 모드가 끈 맹약처럼 본다 — 그 맹약에 기대는 전략을 고르지 않고(`botPickBand`), 주력·둘째 맹약·기물 점수에 넣지 않는다(`bot.js bondOff`, upstream `aeb68340`의 봇 부분; 맹약 시즌은 그대로). 시험 `test/match/bot-bond-off-act3.test.js`.
- 시험: `test/content/bonds_act3.test.js`(맹약마다 수치·6명 효과, 아케인 3명 은신 무효, 사르곤 6명 모래 늪, 임시 중첩의 실제 대전 정산, 쉐라그 만년빙, 예견 두 단계 할인, 기적 같은 티어 보장, 라이타니엔 소환·걷는 소환물·한 악부, 쉐라그 설산 거인의 소환·두 형태·동결 강타·유인·실제 대전, 카시미어 6명 정비 구역 교대·실제 대전).

## 장비 전투 효과는 아이템 ID가 아니라 버프 키로 (2026-11-11)

- 전투 쪽 장비 효과는 장비 기록이 가진 버프의 공식 키(`bbStr.key`)로 고른다: 스탯 버프, 버프 키마다의 동작(`server/sim/content/items/effects/*.js`, 계열마다 한 파일), 해머, 그리고 아이템 ID에 묶인 셋(듀얼 모드 기계팔은 수치가 없고, 증기의 마음·기사 계율은 버프 둘을 읽음 — `items/battle.js` `BY_ITEM`). 규정(`act3autochess`)은 지난 시즌의 아이템 ID를 다른 아이템에 다시 쓰므로(`handlerKey`), ID로 고르면 같은 버프를 가진 다른 ID의 아이템은 효과를 못 받았다.
- 바뀐 것(규정만, 기본 시즌은 그대로): 규정의 不退者之盾(`chess_item_3_16_e`, 공식 한국어 이름 없음 — 「물러서지 않는 자의 방패」)과 不退者卫护系统(`chess_item_6_06_e`, 공식 한국어 이름 없음 — 「물러서지 않는 자의 방호 체계」)이 농축 스멜링 솔트의 버프 `act1autochess_equip_acarm059_global_buff`(`hp_ratio` 0)를 가지고 있어, 남은 HP와 상관없이 기절·빙결 같은 특수 상태에 면역이 된다(설명 「免疫晕眩、冻结等特殊状态」과 같다. 전에는 효과 없음).
- 한 기록 안의 순서: 스탯 버프와 앞 단계 동작(버프 순서대로) → 해머 → 뒤 단계 동작(버프 순서대로) → 아이템 ID 동작. 뒤 단계 24개는 전에 아이템 ID로 돌던 것이라 훅 순서와 고정 시드 전투가 그대로다(기본 시즌 golden 그대로).
- 확인: `test/content/items.test.js` 「an item runs the behaviours of the buff keys it carries, whatever its id」(옛 코드에서 실패 확인), `node tools/season-coverage.mjs act3autochess`(장비 `wrong` 4 → 2: 페가수스의 투구·랜스 ID를 다시 쓰는 규정 장비에는 그 버프가 없어 이제 아무것도 돌지 않음), golden `act3-roster` 한 판(`roster-055`: 不退者之盾을 든 오퍼레이터가 빙결을 막음)만 바뀜 — 이 두 장비를 든 다른 판에는 막을 상태가 오지 않음.
- 준비 쪽도 같다(2026-11-11): 장비 사용·법술 처리(내장 `server/match/builtinMeta.js`와 `server/sim/content/items/meta.js` `PREP`)는 기록이 가진 버프 키로 등록된다. 규정이 같은 뜻으로 이름만 바꾼 키(같은 아이템·설명·수치, `server/sim/content/items/aliases.js`)는 지난 시즌 키로 읽는다: 긴급 차출권·신분인식표·돈독 오른 인형·인사부 파일·비콘 — 그래서 규정에서 신분인식표·돈독 오른 인형·인사부 파일·비콘이 처음으로 효과를 내고, 긴급 차출권은 고급의 2명을 제대로 받는다(전: 버프를 못 찾아 1명). 뜻이 바뀐 키는 별칭이 아니다: 규정의 호출 모듈은 「그 오퍼레이터의 첫 맹약」만 보므로(`use_equip_spe_goods_first_bond`) 이제 지난 시즌의 제안을 하지 않는다(처리기 없음), 간이 통신기(첫 맹약만)·의태 물질(같은 등급으로)도 마찬가지. 확인: `test/content/items.test.js` 「prep behaviours run by the buff keys an item carries」(옛 코드에서 실패 확인), 커버리지 장비 `wrong` 2 → 0, golden `act3-matches` 네 판 모두 바뀜(기본 시즌 그대로).

## 스킬 시작 클립 (2026-11-11, 관리자 결정 「풀 전체」)

- **규칙**(공식 클라에서 확인): 스킬 프리팹이 시작 클립을 트는(`_playSkillBeginAnim` 1, `_beginAnim`) `_switchToState` 1 시전은, 시전하면 바로 스킬 상태에 들어가 진행 중인 휘두름을 끊고 공격하지 않는다. 시작 클립 길이를 기다린 **뒤에** 스킬이 시작된다: 버프·수치, 키트의 `onStart`, `skillStart` 훅, 지속 시간, 스킬 능력. `SkillState.OnEnter` → `BasicSkill.OnBeforeSkillStart`가 `PlayBeginAnimation`을 띄우고, 이것이 클립 길이(`Character.PlayAnimation`이 돌려준 값)만큼 `AsyncUtil.WaitForFixedSeconds`로 기다린 뒤 `DoStartSkill`을 부른다. 모델에 그 클립이 없으면 기다리지 않는다. SP는 클립 **뒤** 스킬이 시작될 때 빠진다(2026-11-11 고침, 공식 클라에서 확인): `DoStartSkill` → `SkillState._StartSkill` → `BasicSkill.Cast`가 `CastSkill.DoCast`(`ReduceSp`)를 부르고, SP 회복을 멈추는 것도 그 뒤 `OnCastSucceed`다(`registeredAsModifier`; `UpdateSpRecovery`도 스킬 능력의 `isAffecting`으로 정함). 그래서 클립 동안 SP 막대는 찬 채로 있다.
- 그 사이 기절·빙결·수면이면 시전이 사라진다: 스킬 상태가 끝나며(`SkillState.OnTick` → `OnExit`) `BasicSkill.InterruptIfNot`이 `m_startSkill`을 비우고, `DoStartSkill`은 그것이 비어 있으면 아무것도 하지 않는다. `Cast`에 닿지 않았으니 SP는 그대로 남고(다음 시전 가능), 스킬의 끝 효과도 없다(오로라 S1의 자기 기절 없음).
- `_switchToState` 0 시전은 기다리지 않고 바로 시작한다(하이모어 S2, `diy.md` 「새 시즌 블루포이즌·하이모어·홈바운드·안드레아나」).
- 구현: `tools/local-extract/skill_cast.py`가 `begin`(클립 키, 아래 방향 배치의 `_beginAnimDown`은 `beginDown`)을 쓰고, `tools/build-data.mjs skillCast`가 그 길이를 스킬 기록의 `cast.begin`(초)에 넣는다(127개 프리팹 행, 풀 전체; 아래 방향 클립은 풀의 모든 모델에서 길이가 같아 따로 두지 않음). `server/sim/skills.js`: `beginTime`(틱 단위로 반올림), `_beginCast`(스킬 상태·휘두름 끊기·'skill' 켜짐 사건 — 5번째 필드의 [타격, 끝]은 클립 뒤로 민 시각), `_tickBegin`(유닛 공격 갱신 뒤, 클라 코루틴이 `SimulateTick`에서 이어지듯), `_startSkill`. `ai.js updateAlly`는 클립의 마지막 틱에도 공격을 시작하지 않는다.
- 모든 시작 클립은 엔진이 잰다. 첸 더 던스트릭 S3도 2026-12-26부터다(전에는 키트의 `ownBegin` 단계라 하던 휘두름이 안 끊기고, 지속시간을 시전부터 셌고, 클립 중 기절해도 스킬이 켜졌다). 전에 키트가 따로 하던 우쿠시크 S1·안드레아나 S2·우요우 S2·오로라 S1/S2·바르카리스 S2는 엔진으로 옮겼다. 그 셋(우쿠시크·안드레아나·우요우)은 휘두름을 끊지 않았고, 우쿠시크·안드레아나는 지속 시간을 클립만큼 늘리지 않았다.
- 클립 동안 SP: 막대가 차 있어 회복할 것이 없다(충전이 여럿인 스킬은 다음 충전을 향해 계속 찬다 — 스킬 능력이 아직 시전 중이 아님). 전에는 시전 때 SP를 비우고 클립 동안 회복을 막았다(읽기 전의 가정) — 끝 상태는 같고, 막대 그림과 기절 때 SP가 달랐다.
- `OnBeforeSkillStart`의 다른 갈래(공식 클라에서 확인, 2026-11-11; 가상 슬롯 0x13 = `IsAvailable`, 0x38 = `CanCastCheckBeforeStart`, 0x42 = `PlayBeginEffectAndAudio`, 0x43 = `PlayBeginAnimation`):
  - `hasPlayedBeginAnim`이 참이면 아무것도 안 한다. 기반은 늘 거짓이고 `ToggleSkillWithEndAnimation`(토가와 사키코 S2 외 둘)만 덮어쓴다: 한 번 쓸 때 시작 클립을 튼 뒤 참, `UseSkill`·`OnSkillEnd`에서 거짓. 이 클래스는 켜진 동안 시작 클립 대신 `_endAnim`을 튼다(끄기 동작). 이 모드의 자동 조작은 켜진 토글을 다시 누르지 않으므로(`AutoChessBattleTrigger._CheckToggleSkill`) 두 갈래 모두 일어나지 않는다.
  - `IsAvailable` ∧ `CanCastCheckBeforeStart`가 아니면 클립 없이 바로 시작한다. `CastSkill`은 `_checkHasTargetBeforeDoCast`이고 `_trigger`가 있으면 그 대상 검사를 본다 — 풀에서 시작 클립이 있는 것은 데겐블레허 S3·리 S2뿐이고 둘 다 대상이 있을 때만 시전되므로 클립은 그대로 튼다.
  - 吟唱 스킬(`get_hasChant`: 루트의 `ChantBeforeSkill`)은 `PlayBeginAnimation` 대신 `ChantBeforeSkill.StartChant`를 띄운다: 그 행동의 시작·반복·끝 클립을 吟唱 시간(`m_totalDuration`) 안에 맞춰 틀고(클립 합이 더 길면 빠르게), 끝나면 吟唱 성공 처리 뒤 스킬을 시작한다. `_beginAnim`은 안 튼다. 풀에서는 안젤리나 더 멜로우 위시 S2 하나(`Skill_2_Takeoff_*`, 키트의 吟唱) — `skill_cast.py`가 吟唱 스킬에는 `begin`을 쓰지 않는다(2026-11-11 고침: 그 전날 시작 클립 `Skill_2_Begin` 1초를 吟唱 앞에 기다리게 했었다).
- 화면: 'skill' 켜짐 사건은 전처럼 시전 때 나가므로 렌더는 그때 시작 클립을 튼다. 스킬 버프의 이펙트는 이제 클립 뒤에 나온다.
- 확인: `test/skill-begin.test.js`(옛 코드에서 3건 모두 실패 확인; SP 두 줄은 2026-11-11 고친 뒤 옛 코드에서 2건 실패 확인).

## 스킬 능력이 시전 중이면 SP가 멈춘다 (2026-12-24, 관리자 결정 2026-12-24 「공식과 동일하게」)

- **규칙**(공식 클라에서 확인): 스킬은 그 스킬 능력이 「효과 중」인 동안 주인의 SP 회복을 멈춘다. `BasicSkill.OnTick`이 주인이 살아 있는 틱마다 `UpdateSpRecovery`를 부르고, 이것이 `get_isAffecting`(진행 훅이 없으면 주 능력의 `isAffecting`)을 스킬의 속성 수정자 등록 여부로 삼는다. 등록된 스킬의 `get_abnormalFlagMask`는 SP_RECOVER_STOPPED이고, `SpController._RecoverMp`는 강제(`force`)가 아닌 회복을 그 플래그에서 버린다 — 자연 회복(`OnTick`)·공격 회복(`OnOutputAttackOrHeal`)·피격 회복(`OnTakeDamage`)은 모두 강제가 아니고, SP 지급(`ModifySp` 노드)은 노드의 `_forceFlag`가 켜진 것만 지나간다. 시전에 성공한 순간(`OnCastSucceed`)에도 한 번 등록하고, 다음 틱부터는 위 검사가 정한다.
- 「효과 중」이 무엇인가: 지속형 스킬의 능력(`ActiveBuffAbility`)은 시전 중이거나 쿨다운(= 버프 수명)이 남은 동안 — 전부터 하던 대로 스킬이 켜진 동안이다. 그 밖의 능력(근접·원거리·투사체 능력은 `get_isAffecting`을 덮어쓰지 않는다)은 기반 `Ability.isAffecting` = 시전 중(`m_isCasting`)이다. 그래서 즉시형·충전형 스킬도 스킬 능력을 시전하는 동안 SP가 멈춘다(전에는 지속형만 멈췄다):
  - 스킬 상태로 가는 시전(`cast.mode` 'state'): 스킬 상태가 끝날 때까지 — 능력의 동작(클립을 능력 시간에 맞춘 길이), 기다리는 투사체가 있으면 그것이 사라질 때까지. 기절·빙결로 능력이 끊기면 거기서 끝난다.
  - 상태를 바꾸지 않는 시전('free'): 능력의 동작 동안.
  - 다음 공격으로 나가는 시전('replace', 키트가 `spec.attack`으로 적은 것 포함): SP를 쓰고 공격을 기다리는 동안은 **회복한다**(능력이 아직 시전 중이 아님 — `NextAttackOrCombatSkill.DoCast`는 등록만 한다). 그 공격의 휘두름이 시작해서 끝날 때까지(타격 뒤 후딜 포함) 멈추고, 끝나면 `OnAfterAttack`이 `UpdateSpRecovery`를 다시 부른다.
  - 시작 클립(위 「스킬 시작 클립」) 동안은 아직 시전 전이라 멈추지 않는다.
  - 충전이 여럿인 스킬은 다음 충전을 향한 회복이 시전 동안 멈춘다.
- 예외: 프리팹의 `_allowSpRecoveryWhenAffecting`이 켜진 스킬(`get_recoverSpWhenAffecting`)은 멈추지 않는다. 풀에서는 `skchr_svash2_1` 하나(EN·CN 스킬 프리팹 507개를 읽음). 횟수를 다 쓴 스킬(`isUsedUp`)은 시전 성공 때 등록된 채로 남는다(`UpdateSpRecovery`가 건드리지 않음) — 따로 넣지 않았다: 다 쓴 스킬의 SP는 쓰일 데가 없다.
- 구현: `tools/local-extract/skill_cast.py`가 `spAffect` 1을 쓰고 `tools/build-data.mjs skillCast`·`server/sim/simdata.js normSkillCast`가 `cast.spAffect`로 넘긴다. `server/sim/skills.js _spHeld`가 위 조건을 한 곳에서 답하고 `tick`(자연 회복)·`gainSp`(이유 `time`·`attack`·`hurt`)가 묻는다. 다음 공격으로 나가는 시전의 휘두름은 `server/sim/ai.js`가 `unit.atkCastSkill`로 알린다(휘두름 시작에 켜고 `noteAttackEnd`가 끈다). 틱 맞춤: 스킬 상태 시전은 시전한 틱 뒤 동작 틱 수 − 1 동안 회복이 없고, 휘두름은 그 틱 수만큼 없다.
- **SP 지급**(공식 클라에서 확인, 2026-12-24 뒤쪽): 지급 노드 `ModifySp`는 SP 수정자를 만들어 `Entity.ApplyModifier`에 강제 여부(블랙보드 `force_flag`, 없으면 노드의 `_forceFlag`)와 함께 넘기고, `Entity.DoApplyModifier`는 강제가 아닌 것을 SP_MODIFY_STOPPED에서 모두, SP_RECOVER_STOPPED에서 더하는 것만 버린다(깎는 것은 지나감). 강제는 둘 다 지나간다. 그래서 강제가 아닌 지급은 지속형 스킬이 켜진 동안뿐 아니라 즉시형 스킬의 능력이 시전 중인 동안에도 버려진다(전에는 즉시형 시전 동안 모든 지급이 지나갔다). `gainSp`의 `ignoreLock`이 강제이고 이유 `init`도 강제다.
  - 강제인 지급(템플릿의 `_forceFlag`): 사막 나침반 `act1autochess_acarm103_buff`의 셋, 신속 전투식량 `act1autochess_acarm051_buff`(배치 때), 신속 맹약 `act1autochess_bond_eff_swift`의 둘, 독행 맹약 `act2autochess_bond_eff_solo`, 수르트 S1 `surtr_s_1`(처치 때 — 그 시전의 휘두름 안에서 들어온다), 페페 재능 `pepe_t_1[kill_sp]`, 토가와 사키코의 `oblvns_s_1[fever]`, 레코드키퍼 재능 `reckpr_t_1[listener]`(둘째 스킬을 든 때만 강제 아님 — `CheckSkillIndex` 1), W의 `cqbw_e_sp[…]` 둘, 위셔델 그림자의 `token_wisdel_skill_end`. 이 가운데 신속 전투식량·신속·수르트·페페·토가와 사키코·레코드키퍼는 전에 강제가 아닌 것으로 주던 것을 강제로 고쳤다(나머지는 전부터 강제).
  - 강제가 아닌 지급(템플릿으로 확인): 불굴 맹약의 `modify_sp[start]`, 주둔 `act3autochess_gar_effect_addsp_inrange[sp]`, 분대 재활용 `act1autochess_band18_buff[sp]`, 라이타니엔 작은 북 `act3autochess_equip_acarm134_buff[sp]`, 공용 `modify_sp[…]` 아홉, 키트 `archet_t_1`·`archet_t_2`·`blemsh_t_1`·`demkni_t_2`·`jesca2_t_2[sp]`·`angel2_s_3[sp]`·`svash2_t_1[sp]`·`[resp]`·`pepe_s_3[sp]`·`zuole_t_2`·`philae_t_1`·`lemuen_uniequip_check`·`fartth_e_trait[SP]`·`ifrit_e_002[…]`·`mlyss_e_002_t`·`irene_equip[add_sp][core]`·`skadi2_e_003_t_2[sp]`.
  - 템플릿에 `ModifySp`가 없어 보이던 지급(2026-12-24 뒤쪽, 공식 클라에서 확인 — 재능·스킬 프리팹이 붙이는 버프의 `templateKey`와 능력 클래스):
    - 강제: 그레이 더 라이트닝베어러(`char_1027_greyy2`) S2의 환급. 스킬 프리팹 `CastSkill`의 `_recoverSpIfNoTarget`이 켜져 있고, `CastSkill.OnCastFinish`가 능력이 대상 없음(`TARGET_DEAD`)으로 끝날 때 `_RecoverSp`로 SP 소모량을 강제 수정자로 돌려준다. 전에는 강제가 아닌 것으로 주어, 환급하는 그 시전이 SP를 멈추고 있어서 버려졌다. 구현: `op-greyy2.js`의 `ignoreLock`. 재발 방지: `test/content/op_greyy2.test.js` 「S2 keeps its SP」.
    - 강제 아님(공용 템플릿 `modify_sp[start]`·`modify_sp[born]`·`modify_sp[take_damage]`·`modify_sp[take_ep_damage]`의 `_forceFlag` 꺼짐): 와파린(`char_171_bldsk`) 재능의 `bldsk_t_1[self]`·`[rand]`(`modify_sp[start]`), 라플란드 더 데카덴차(`char_1038_whitw2`)의 초기 SP `whitw2_t[modify_sp]`(`modify_sp[born]`), 임계 유물 《제2경제개혁법》(`modify_sp[born]`)·'만개'(`modify_sp[take_damage]`·`[take_ep_damage]`)·기발한 낙서(`add_sp_on_reach_exit[core]`). 스카디 더 커럽팅 하트의 배치 SP는 위의 `skadi2_e_003_t_2[sp]`, 퀘르쿠스 S2는 스킬 프리팹이 붙이는 `demkni_t_2`, 뮤엘시스 유동체의 첫 배치 SP는 `mlyss_e_002_t`, Touch의 두 재능은 `acmedc_t_1`·`acmedc_t_2`로 모두 꺼져 있다.
    - ON_OWNER_BORN의 지급(`modify_sp[born]`)은 강제가 아니지만 스킬에 막히지 않는다: `Character.OnBorn`이 버프의 ON_OWNER_BORN을 먼저 돌리고 스킬의 `OnBorn`(등장할 때 시전)을 그 뒤에 부른다. 그래서 《제2경제개혁법》은 이유 `init`으로 준다.
    - 지마 더 레이징 타이드(`char_1051_headb2`) S2의 고지대 SP는 강제가 아니고, **타격한 때가 아니라 고지대가 효과를 낼 때**(0.1초 뒤) 한 번에 준다: 능력 `Headb2AttackHighlandAOE`가 `_intervalTime`을 기다린 뒤 처음 고지대들의 스플래시를 내고, 주인에게 `headb2_s_2[sp]`가 있으면 `sp_per_highland` × 고지대 수의 SP 수정자 하나를 강제 없이 건다. 전에는 타격한 순간 고지대마다 주었다. 재발 방지: `test/content/op_headb2.test.js` 「S2 绝不罢休's passive」.
    - 와파린 재능의 무작위 아군은 **범위 안의 다른 아군 모두 가운데서** 고른다(`BldskTalent_1`: 선택기가 찾은 목록에서 자신을 빼고 균등하게 하나 → `bldsk_t_1[rand]`). 스킬이 없거나 스킬이 켜진 아군이 뽑히면 그 SP는 버려진다. 전에는 SP를 받을 수 있는 아군만 골랐다. 정예 적용 값 `bldsk_t_1[self][ex].sp`는 표에 없어 쓰이지 않는다. 재발 방지: `test/content/kits_t5.test.js` 「华法琳 S1」.
  - **치료에 붙는 SP는 회복량을 보지 않는다 — 사리아 「정신 회복」**(2026-12-24 뒤쪽, 공식 클라에서 확인): 버프 템플릿 `demkni_t_2`(사리아 `char_202_demkni` 재능 둘째, 퀘르쿠스 S2)는 ON_OUTPUT_MODIFIER에 `IsHeal` → `ModifySp`(MODIFIER_TARGET)뿐이다. `IsHeal`은 수정자의 종류가 치료인지만 보고(`Modifier.isHeal`), 치료 노드 `ApplyHeal`은 대상 HP가 찼는지 보지 않고 수정자를 낸다. 주는 쪽의 ON_OUTPUT_MODIFIER는 수정자가 대상에 적용되기 전에 돈다(`Entity.ApplyModifier` — 「炎国短刀·有限加速器」). 그래서 HP가 찬 대상에게 간 치료(회복량 0)와 치료 불가 대상이 거부한 치료(`voidHeal` 훅)에도 SP를 준다. HP가 찬 아군을 고르지 않는 것은 선택기다: 사리아의 치료 선택기는 셋 다 `_postFilter` 3(`HP_RATIO_NOT_FULL_ASC`: HP 비율 < 1인 후보만)이고 대상은 시전을 시작할 때 정해지며(`_selectTargetTiming` 0), 타격 때는 그 대상 가운데 살아 있는 것 모두가 치료를 받는다(`AbilityStandard.DoCastOnTargets`).
    - S2: 시전 시작에 범위 안의 다친 아군을 고르고, 타격 때 그 아군 모두를 치료한다 — 그 사이 다른 치료로 HP가 찬 아군도 치료 수정자를 받아 SP를 얻고, 시전 뒤에 다친 아군은 대상이 아니다. 전에는 범위 아군 모두를 적어 두고 타격 때 다친 아군만 치료했다.
    - S3: 치료 능력(`Modes/S3/Body/Attack`의 `Heal`)은 공격처럼 시전된다 — 범위 안에 다친 아군이 있으면 다친 아군 모두를 고르고, 1초(공격 시간, 클립 없음) 뒤 그 아군들을 치료한 다음 다시 고른다. 고른 뒤 다친 아군은 다음 시전을 기다리고, 그 사이 HP가 찬 아군도 치료 수정자와 SP를 받는다. 다친 아군이 없으면 시전하지 않다가 생기는 틱에 시전한다(치료는 그 1초 뒤). 전에는 스킬 시작부터 1초마다 그 순간 다친 아군을 치료했다.
    - 퀘르쿠스 S2도 치료 불가가 거부한 치료에 SP를 준다(`op-quercu.js`). 구현: `op-demkni.js`의 S2 `onStart`·`onStrike`, S3 `onTick`, 재능의 `heal`·`voidHeal` 훅. 재발 방지: `test/content/kits_alt_t5.test.js` 「塞雷娅 精神回复 gives its SP with every heal she sends」.
    - Touch(`char_613_acmedc`, 대역과 「외근 의료」 전략의 지도 캐릭터) 재능 첫째의 버프 `acmedc_t_1`도 같은 모양이다(ON_OUTPUT_MODIFIER에 `IsHeal` → `ModifySp` MODIFIER_TARGET, 강제 아님) — 치료 불가가 거부한 치료에도 대상에게 SP를 준다. Touch의 치료(`RangedHeal`)는 시전 시작에 대상을 고르고 투사체로 날아가므로, 고른 뒤 닿기 전에 치료 불가가 된 아군이 그 경우다. 전에는 `heal` 훅만 들어 거부된 치료에 SP가 없었다. 구현: `server/sim/content/tokens.js mapCharTalents`의 `heal`·`voidHeal` 훅. 재발 방지: `test/content/standin_acmedc.test.js` 「攫升 on a heal its target's 禁疗 refuses」.
  - **유동체의 스킬은 한 번에 하나**(2026-12-24, 공식 클라에서 확인): 뮤엘시스(`char_249_mlyss`) 유동체(`token_10030_mlyss_wtrman`)의 스킬 버프 `mlyss_wtrman_s_begin`은 시작할 때(ON_BUFF_START) 스킬 프리팹의 능력 `wtrman_trigger`가 고른 유닛 모두에 `mlyss_wtrman_interrupt_skill`을 건다 — SKILL_NOT_ACTIVATABLE을 가진 파생 버프라 스킬 버프가 끝나면 같이 끝난다. 고르는 범위는 전장 전체의 아군 편에서 `mlyss_wtrman_t_1[listener]`를 가진 유닛이다(`GlobalRange` + `AdvancedSelectorWithTagAndBuffKey`의 `_buffKey`): 이 버프는 복사한 모습(Melee·Range와 스킬 변형)의 재능이 붙이므로 복사 전(Default)·쓰러진(Recharge) 유동체와 전환(0.667초)이 끝나지 않은 유동체는 빠지고, 분열체는 같은 자리에 `mlyss_wtrman_summon[override]`를 가져 빠진다. 주인을 가리지 않아 같이 쓰는 전장의 다른 플레이어 유동체도 든다. 걸린 유닛이 시전한 유동체 자신이 아니고 자기 스킬 버프가 돌고 있으면(복사한 뒤 SP가 다시 차 한 번 더 시전한 유동체) 그 스킬을 끊고(`InterruptCharacterSkill` — 스킬이 효과 중일 때 능력을 끊음) 최대 SP를 **강제로** 채운다(`ModifySp` 비율 1, `_forceFlag`). 그래서 복사한 유동체가 둘 이상이면 하나가 스킬을 켠 동안 나머지는 SP가 차도 시전하지 못하고, 끊긴 유동체는 그 스킬이 끝나자마자 다시 시전한다. 뮤엘시스가 하나뿐이면 `listener`를 가진 유동체가 하나라 달라지는 것이 없다(golden 그대로). 전에는 유동체마다 따로 시전했다. 구현: `server/sim/content/tokens.js` 유동체 스킬의 `onStart`·`onEnd`(`MANIFOLD_LOCK_KEY`, `manifoldListens`). 재발 방지: `test/sim/manifold-skill-lock.test.js`.
  - **대상 없음 환급**(`_recoverSpIfNoTarget`, 2026-12-24 뒤쪽, 공식 클라에서 확인): 환급은 스킬 능력이 `TARGET_DEAD`로 끝나고 아직 첫 타격 전(`CheckAtPreCastPhase` = 타격 수 0)일 때다. SP는 시전이 시작된 뒤에만 쓰이므로(`CastSkill.DoCast`: 능력의 시전이 성공해야 `ReduceSp`) 「시전은 시작했는데 타격 때 칠 대상이 없음」이 그 경우다. 능력이 `TARGET_DEAD`로 끝나는 곳은 둘이다: 타격 순간 다시 고르는 능력(`_selectTargetTiming` 1·3, 2는 주 대상이 죽었을 때)이 아무도 못 찾음(대상 없음을 허용하는 능력은 못 찾아도 그대로 간다 — 아래 「타격 때 대상 없음」 엔진 불릿), 그리고 타격 때 시전 대상 가운데 살아 있는 것이 하나도 없음(`AbilityStandard.OnSpellStart`: `DoCastOnTargets`가 거짓이면 `DoOnHasNoTarget` — 대상 없음을 허용하는 능력(`_allowNoTarget`)은 그대로 타격하고, 아니면 `TARGET_DEAD`). 풀의 스킬별:
    - 환급함: 패신저(`char_472_pasngr`) S3(시전 시작에 고른 대상이 타격 전에 쓰러지면 폭풍 없이 환급 — 전에는 대상이 있던 자리에 폭풍을 깔고 SP를 썼다), 울피아누스(`char_4145_ulpia`) S1(잡을 적이 모두 쓰러지면 닻 없이 환급 — 전에는 SP만 썼다), 토스카(`char_4244_tocka`) S1·S2와 쏜즈 더 로드스타(`char_1039_thorn2`) S3(타격 때 받을 아군이 없을 때 — 자신도 대상이라 자신이 이미 그 효과를 가진 경우뿐). 구현: 각 키트 `onStrike`가 `skill.strikeNoTarget()`을 부른다(아래 「타격 때 대상 없음」 — 환급 여부는 자료 `cast.recSp`). 재발 방지: `test/content/kits_refund_no_target.test.js`.
    - 환급할 경우가 없음(필드는 켜져 있으나 능력이 대상 없음을 허용): 포덴코(`char_258_podego`) S2, 쏜즈 더 로드스타 S2, 틴맨(`char_4151_tinman`) S2, 홈바운드(`char_4232_hbound`) S1·S2 — 대상이 없으면 대상이 있던 자리나 칸으로 던진다(키트가 이미 그렇게 함).
    - 비르투오사(`char_245_cello`) S1(다음 공격으로 나가는 시전): 능력이 시전 시작에 대상을 정하고(`_selectTargetTiming` 0) 대상 없음을 허용하지 않아, 대상이 휘두름 중 쓰러지면 타격에서 `TARGET_DEAD`로 끝나고 충전 1회를 돌려받는다 — 엔진(`server/sim/ai.js allyStrike` → `dropNextAttack`)이 한다(「일반 공격 타이밍」 「대상이 휘두름 중 죽으면」, 2026-12-24).
    - 이 모드의 자료에 없는 오퍼레이터의 스킬(`skchr_aigis_2`·`skchr_cement_1`·`skchr_chyue_3`·`skchr_cutter_1`·`skchr_tachak_1`)은 보지 않았다.
  - **타격 때 대상 없음 — 스킬 능력도 그 자리에서 끝난다**(2026-12-24 뒤쪽, 공식 클라에서 확인): 스킬 능력도 일반 공격과 같은 `AbilityStandard.OnSpellStart` → `DoOnHasNoTarget` → `Ability.FinishIfNot(TARGET_DEAD)`를 탄다(위 「일반 공격 타이밍」 「대상이 휘두름 중 죽으면」). `FinishIfNot`은 첫 타격 전이면 능력의 쿨다운을 돌려주고(`m_cooldownTimer.Reset(false)`), 능력의 `onCastFinish`와 그 시전의 끝 콜백을 둘 다 부른다. 앞의 것이 `BasicSkill.OnCastFinish`: 스킬이 더는 「효과 중」이 아니면 바로 `OnSkillEnd`(SP 회복이 다시 돈다), `CastSkill.OnCastFinish`가 이어서 `_recoverSpIfNoTarget`이면 SP 소모량을 강제로 돌려준다. 뒤의 것이 스킬 상태가 건 콜백(`SkillState._StartSkill`이 `BasicSkill.Cast`에 넘김): `Character.OnAfterSkill` 뒤, 스킬의 `escapeTime`(프리팹 `_useEscapeTime`이 켜진 스킬만 능력의 값, 아니면 0)이 0이면 곧바로 IDLE로 바꾼다 — 스킬 상태(`'state'` 시전)는 능력이 끝나는 그 틱에 끝나고 유닛은 다시 공격한다. 그래서 대상 없음을 허용하지 않는 스킬 능력이 타격 때 대상이 없으면: 동작의 나머지를 서지 않고, 다음 시전은 곧바로 할 수 있고, SP 회복 정지가 풀리며, 프리팹이 말할 때만 SP가 돌아온다. 전에는 환급만 하고 시전은 동작 끝까지 갔다(스킬 상태·SP 정지·다음 시전 간격이 그대로).
    - 자료: 추출기가 스킬 능력의 `_selectTargetTiming`(`sel`, 0은 안 적음)·`_allowNoTarget`(`noT`)과 스킬의 `_recoverSpIfNoTarget`·`_recoverSpIfTargetDead`(`recSp`)를 읽어 스킬 기록의 `cast`로 넘긴다(`tools/local-extract/skill_cast.py` → `tools/build-data.mjs skillCast` → `server/sim/simdata.js normSkillCast`). 읽은 스킬 프리팹(동작 능력이 있는 것): `CastSkill` 105개 가운데 시전 시작에 대상을 정하고 대상 없음을 허용하지 않는 것 36개(그중 `recSp` 5), 타격 때 고르는 것 40개(`recSp` 7); `ReplacementSkill` 84개는 비나 빅토리아(`char_1019_siege2`) S1 하나만 `_recoverSpIfTargetDead`가 꺼져 있다.
    - 엔진: `server/sim/skills.js strikeNoTarget()` 하나가 한다 — 키트의 `onStrike`가 「시전 대상 가운데 살아 있는 것이 없음」을 알았을 때 부르고, 능력이 대상 없음을 허용하면(`noT` — 대상을 언제 고르든: 타격 때 고르는 능력의 `AbilityStandard.UpdateTargets`는 허용하는 능력이면 아무도 못 찾아도 참이고, 이어 `DoOnHasNoTarget`이 대상 없이 주문을 돌린다. 2026-12-25 공식 클라에서 확인 — 전에는 시전 시작에 고르는 능력만 거짓이라, 타격 때 고르며 허용하는 능력 39개의 키트가 부르면 시전이 끝났을 것이다; 부르던 키트에는 그런 능력이 없었다) 거짓을 돌려줘 키트가 하던 대로 간다. 스킬 상태를 그 자리에서 끝내고, 다음 시전 간격을 지우고, SP 정지를 풀고, `recSp`면 환급한다. 투사체를 기다리는 시전도 — 채널 없이(`bare` 연결: W S1)든 채널로(울피아누스 S1, 클리프하트 S2)든 — 던진 것이 없으니 다른 시전처럼 그 자리에서 끝낸다(2026-12-25: 기다림은 능력의 후딜(`RangedAttack.OnWaitForPostDelay`)이라 타격 전에 끝난 시전은 거기에 가지 않고, `ThreePartChannelingAnimation.OnCastFinish`는 채널만 지우고 끝 클립을 틀지 않는다 — 전에는 채널 시전만 시작 클립의 나머지와 끝 클립 동안 서 있었다). `_useEscapeTime`이 켜진 스킬 프리팹은 16개(`skchr_acpion_3`·`almond_2`·`amiya2_2`·`apionr_1`·`bdhkgt_2`·`blitz_2`·`branch_2`·`chen3_2`·`chen_3`·`christ_2`·`glady_3`·`hbisc2_2`·`kafka_1`·`necras_2`·`poca_3`·`qanik_2`)이고 아래 「탈출 시간」 불릿이 그 값을 적는다.
    - **탈출 시간**(2026-12-25, 공식 클라에서 확인): 스킬의 탈출 시간(`BasicSkill.get_escapeTime`: `_useEscapeTime`이고 능력이 있으면 능력의 것)을 읽는 곳은 스킬 상태(`SkillState._StartSkill`) 하나다 — 스킬 상태로 가지 않는 시전(`_switchToState` 0)에는 뜻이 없다. 능력의 값은 동작 능력·버프 능력이면 프리팹 `_escapeTime`, 선택 묶음(`AbilitySelectableGroup`)은 `_useSubAbilityEscapeTime`일 때 고른 자식의 것, 순차 묶음(`AbilitySequenceGroup`)과 기반은 0이다. 열여섯 가운데 이 모드의 풀에 있는 것은 여섯이고 값이 있는 것은 하나뿐이다: 지에윈 S2(`bdhkgt_2`, 0.9초)·Miss.Christine S2(`christ_2`, 0.167초)·베토치키 S2(`branch_2`)는 스킬 상태가 아니고, 글래디아 S3(`glady_3`)은 순차 묶음이라 0, 네크라스 S2(`necras_2`)는 능력에 `_escapeTime`이 없어 0, 첸 더 던스트릭 S2(`chen3_2`)만 1초인데, 능력이 끝나고 두 프레임 뒤의 【이동】이 먼저 온다(아래 「첸 더 던스트릭 S2의 시각」). 엔진은 탈출 시간을 자료로 받는다(같은 날 뒤쪽, 예비 오퍼레이터 튤립 S3를 엔진이 재면서): `skill_cast.py escape_time` → `cast.esc` → `skills.js _paceInstant`가 스킬 상태를 그만큼 늘리고, `strikeNoTarget()`도 그만큼 남긴다. 대상이 있는 첫 성공 묶음(`AbilityFirstSucceedGroup`)은 `_useEscaptime`이면 자식들의 가장 긴 값이다. 클립 없는 버프 시전인 유키 마코토(`char_4217_makoto`) S1·S3의 2.11초도 쓴다(2026-12-26): 능력이 끝난 뒤 64틱이고, <대역>으로 바꾸는 `SwitchMode`(`makoto_switchend`)는 상태 기계를 다시 시작하지 않아 스킬 상태가 전환(2초)을 지나 남는다 — 그동안 공격하지 않는다. S2는 탈출 시간이 없어 전환이 끝나면 바로 공격한다. 기절·빙결은 이 상태도 끝낸다(`SkillState.OnTick`).
  - **첸 더 던스트릭 S2의 시각**(`skchr_chen3_2`, 2026-12-25, 공식 클라에서 확인 — `MultiMeleeAttack`·`EasyToStartAbility`·`AbstractAnimatedAbility.OnCastEnd`·`BuffAfterAffecting.OnTick`·`Projectile.OnTick`·`SimpleProjectile.GetLifeTime`, 버프 템플릿 `chen3_s2[…]`):
    - 첫 베기는 시전이 아니라 `Skill_2_Begin`이 끝나는 17프레임(0.567초) 뒤다: 능력이 OnAttack을 기다리는데 그 클립에 사건이 없어 클립 끝까지 기다린다. 나머지는 12프레임(0.4초, `_triggerDelta`)마다. 능력의 쿨다운 4초(`_cooldown`)는 클립 배율(상한 1)과 SP 막대에만 쓰이고 시전 길이를 묶지 않는다 — `[dead_listener]`의 `ExtendAbilityCooldown`도 막대일 뿐이다.
    - 베기 수: `times` 10이 총수이고, 맞은 적이 필드를 떠날 때마다 1이 는다(까닭 상관없음). 떠남을 듣는 버프는 베기가 피해보다 먼저 붙인다 — 마지막 베기 자신이 쓰러뜨린 것도 세지만, 마지막 베기 뒤에 쓰러진 것과 첫 베기 전에(한 번도 안 맞고) 쓰러진 것은 안 센다. 전에는 둘 다 세었다.
    - 다음 대상은 베는 순간 대상이 없을 때만 다시 고르고(`_selectTargetTiming` 2), 아무도 없으면 능력이 거기서 끝난다.
    - 다시 배치: 능력은 마지막 베기 한 프레임 뒤(대상이 없어 끝나면 그 자리)에 끝나고, 다음 프레임 `BuffAfterAffecting`이 `chen3_s2[try_resapwn]`을 걸어 투사체를 쏘고, 투사체는 수명 0(`_lifeTimeType` 0 IMMEDIATELY — 적힌 `_lifeTime` 10은 쓰이지 않는다)이라 그다음 프레임 첫 틱에 멈추며 `RespawnCharacter`를 부른다 → 마지막 베기 3프레임 뒤(대상 없음이면 2프레임 뒤). 시전부터 착지까지 128프레임(4.267초). 전에는 4초. 탈출 시간 1초는 이 【이동】이 끊는다.
    - 내리는 칸은 **마지막으로 벤 순간** 대상이 있던 칸이다(`chen3_s2[record_position]`이 베기마다 적음). 공중 적의 칸도 배치할 수 있으면 간다 — 템플릿과 `RespawnCharacter`는 대상이 나는지 보지 않는다. 전에는 끝난 순간의 칸이었고 공중 적에게는 가지 않았다.
    - 스킬 상태는 시전에 들어가므로 하던 공격이 끊긴다(`castHolds`). 구현 `op-chen3.js slashes`. 재발 방지: `test/local-patch-diy-chen3.test.js` 「S2 slashes from the end of Skill_2_Begin」·「the last slash's own kill」·「a target lost before the first slash」·「a flier's tile」.
  - **예비 오퍼레이터의 스킬 시전**(2026-12-25, 공식 클라에서 확인 — 스킬 프리팹 `skchr_ac*`·`skchr_sharp2_1`·`skcom_born_up`, `AbilityFirstSucceedGroup.CastDirectly`·`DoSetData`, `BuffDuringCastingFixed.OnCastStart`·`OnCastFinish`, `MultiMeleeAttack.DoSetData`·`CheckAnotherSpell`, `AdvancedSelector.SetData`): 예비 오퍼레이터의 스킬에도 시전 기록이 있다(`char_modes.py standin_operators` — 전에는 추출 대상이 기물과 선발뿐이라 빠져 있었다; 탄환 막대 표시 `bulletMode`도 같다). 거의 모두 트리거 없는 버프 시전(`_switchToState` 0)이라 달라지는 것은 자동 스킬뿐이다: 피스(`char_612_accast`) S1(`skchr_accast_1`)과 스톰아이(`char_611_acnipe`) S2(`skchr_acnipe_2`)는 SP가 차면 적이 없어도 켜진다. 튤립(`char_608_acpion`)의 둘은 스킬 상태의 시전이다.
    - **S1**(`skchr_acpion_1`): `Attack` 클립을 공격 간격에 맞춰 틀고, 대상(막은 적 먼저, 지상, 최대 2)은 시전 시작에 고른다. 배치 코스트와 피해는 시전이 아니라 OnAttack(0.3초)에 온다. 그때 대상이 모두 쓰러졌어도 코스트는 온다(`_allowNoTarget`). 그 전에 끊기면 둘 다 없다.
    - **S3**(`skchr_acpion_3`): 코스트는 시전 시작. 베기 8번(`times` = 총 횟수)은 `Skill` 클립의 OnAttack마다 **한 명**을 벤다 — 선택자의 `_limitTargetNum`이 켜져 있고 `_maxNum` 1이며 블랙보드에 `max_target`이 없다. 대상은 시전 시작에 고르고 쓰러졌을 때만 다시 고르며(`_selectTargetTiming` 2), 없으면 거기서 끝난다. 전에는 범위의 적 모두를 베었다. 무적·저지 불가·기절과 빙결 면역은 능력을 시전하는 동안(1.567초)만이고, 스킬 상태는 0.233초 더 남는다. 벨 적이 없이 켜지면 `Skill_2`(0.6초)만 튼다.
    - golden: 예비 오퍼레이터가 나오는 판. 재발 방지: 원인 제거 — 추출기가 `standsIn`이 있는 유닛을 스스로 찾는다; `test/content/standin_acpion.test.js`.
    - 열여섯의 키트가 타격 때 대상 없음을 다루는 것(2026-12-25): 지에윈 S2·Miss.Christine S2는 대상이 칸이라 사라지지 않고, 베토치키 S2는 자기 버프, 글래디아 S3의 능력들은 대상 없음을 허용한다(자리로 쏨). **네크라스 S2 무너지는 부패**는 시전 시작에 고른 대상(`_selectTargetTiming` 0, 대상 없음 허용 안 함)이 탄이 나가는 0.63초 전에 모두 사라지면 능력이 거기서 끝난다 — 탄·연결 없음, 끝 클립(`Skill_2_End`, 탄이 사라진 뒤의 기다림)도 없이 스킬과 스킬 상태가 같이 끝나 곧바로 다시 공격하고, SP는 쓴 채다(`_recoverSpIfNoTarget` 없음). 전에는 빈 연결로 다음 틱에 끝나며 끝 클립만큼(최대 1초) 스킬 상태에 서 있었다. 대상 둘 가운데 하나만 남으면 그 하나에게 간다. `op-necras.js`의 `fire` → `skill.strikeNoTarget()`. 시전 능력의 소리(`necras_s_2[audio]`)는 전처럼 그때 낸다 [추정·미조사: 능력의 주문 사건이 대상 검사보다 먼저인지 안 읽음 — 능력 자신의 주문 소리 신호(`DoEmitAudioSignalForSpellOn`)는 대상 검사 앞]. 재발 방지: `test/content/op_necras.test.js` 「its targets gone before the shot leaves」.
    - 부르는 키트(전에 환급을 손으로 하던 여섯 자리): 패신저 S3, 울피아누스 S1, 토스카 S1·S2, 쏜즈 더 로드스타 S3, 그레이 더 라이트닝베어러 S2, 위셔델의 그림자(상태 없는 시전 — 능력 쿨다운 0.2초가 환불되어 곧바로 다시 시전할 수 있다).
    - 키트 여덟을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-agoat2.js`·`op-amiya3.js`·`op-archet.js`·`op-blaze2.js`·`op-blemsh.js`·`op-blkkgt.js`·`op-chnut.js`·`op-cqbw.js`). 대상 없음을 허용하지 않아 타격에서 끝나게 고친 것(모두 환급 필드 없음 — SP는 쓴 채, 스킬 상태와 능력 쿨다운만 그 자리에서 끝남; 전에는 동작 끝까지 서 있었다): 아르케토(`char_332_archet`) S2 화살·추적 사냥(타격 때 고름 — 범위에 적이 없으면 화살 없음), 블레이즈 디 이그나이팅 스파크(`char_1040_blaze2`) S1 화끈한 지원(시전 시작에 고른 아군이 쓰러짐), 체스트넛(`char_4041_chnut`) S1 적미성저(시전 대상 아군 — `_selectTargetSource` INPUT_TARGET — 이 쓰러짐), W(`char_113_cqbw`) S1 하트 K(시전 시작에 고른 적이 쓰러짐 — 수류탄 없음, 채널 없는 투사체 기다림도 없음)·S3 D12(고른 적이 모두 쓰러짐). 대상 없음을 허용해 그대로인 것: 에이야퍄들라 더 크비트 아스카(`char_1016_agoat2`) S2(치료할 아군이 없어도 장막은 깔림), 블레미샤인(`char_423_blemsh`) S2(재울 적이 없어도 전환), 데겐블레허(`char_4116_blkkgt`) S2 — 셋 다 타격 때 고르며 허용. **아미야(의료, `char_1037_amiya3`) S2 자비의 비전**의 폭발(`S2Attack`, `MeleeAttack`)은 대상을 시전 시작에 고르고(`_selectTargetTiming` 0) 대상 없음을 허용한다 — 고른 뒤 타격 전에 범위에 들어온 적은 맞지 않고 범위를 나간 적은 맞으며, 모두 쓰러졌으면 아무도 치지 않고 스킬은 이어진다. 전에는 타격 때 범위의 적을 골랐다 → `op-amiya3.js` `onStart`의 `skill.castPick` [추정·미조사: `S2Attack`은 순차 묶음의 둘째 능력이라 첫째(`SwitchMode`, 클립 없는 버프 능력)가 끝난 뒤 시작한다 — 그 기다림을 안 읽어 스킬을 시전한 프레임에 고른다]. 재발 방지: `test/content/kits_refund_no_target.test.js` 「without `_recoverSpIfNoTarget` and without `_allowNoTarget`」·「allows a strike without a target」, `test/content/op_chnut.test.js` 「gone before the strike」, `test/content/op_amiya3.test.js` 「takes its enemies as the cast starts」.
    - 다른 키트 여덟을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-demetr.js`·`op-demkni.js`·`op-flamtl.js`·`op-forcer.js`·`op-gnosis.js`·`op-hbound.js`·`op-irene.js`·`op-liesel.js`). 시전 시작에 고른 대상이 타격 때 모두 쓰러졌으면 거기서 끝나게 고친 것(넷 다 환급 필드 없음 — SP는 쓴 채 스킬 상태와 능력 쿨다운만 끝나고, 타격 이펙트도 없음): 사리아(`char_202_demkni`) S2, 인포서(`char_4036_forcer`) S2(병렬 묶음의 두 자식이 같은 대상을 골라 함께 끝남), 노시스(`char_206_gnosis`) S2, 아이린(`char_4009_irene`) S2. 대상 없음을 허용해 부르지 않는 것: 벨로네(`char_4037_demetr`) S3, 플레임테일(`char_420_flamtl`) S2, 홈바운드(`char_4232_hbound`) S1·S2, 아이린 S3, 리프레사(`char_4031_liesel`) S2; 나머지 S1은 다음 공격으로 나가는 시전이라 엔진이 한다. 같은 프리팹에서 함께 맞춘 것:
      - **홈바운드 S1·S2**: 선택 묶음이 시전 시작에 자식을 고른다 — 제 범위에 지상 적이 있으면 `HitEnemy`(시전 때 고른 적이 살아 있으면 그 적, 쓰러졌으면 타격 때 다시 고르고, 없으면 그 적이 있던 자리로: `_emitToInputPosWhenTargetIsInvalid`), 없으면 `HitTile`(그때 정한 칸). 전에는 타격 때 다시 정해, 고른 적이 쓰러지면 가장 먼 칸으로 던지고 시전 뒤에 들어온 적에게도 던졌다. 틴맨 S2와 같은 방식.
      - **아이린 S1**: 둘째 타격은 `Skill_1`의 둘째 `OnAttack`(`_waitAttackEventForAllAttacks`)이라 첫 타격 0.3초 × 클립 배율 뒤다(전에는 같은 틱). 그 사이 공격이 끊기면 없다. SWO-X 모듈(`uniequip_003_irene`) 3단계의 SP 6은 능력의 시전이 끝나 SP 정지가 풀릴 때 준다 — 전에는 S1·S2로 공중 유닛을 쓰러뜨리면 정지에 막혀 사라졌다.
      - **플레임테일 S2**: 두 번의 타격은 0.2초 간격이고(`MultiMeleeAttack` `_triggerDelta`) 타격마다 대상을 다시 고른다(전에는 같은 틱에 두 번). 물리 회피는 시전 시작에 자신에게 붙는 버프 `flamtl_s_2`(10초)가 0.2초마다 범위의 아군에게 나눠 준다 — 늦게 들어온 아군도 받고, 범위를 나가도 남으며, 그 버프가 끝나면(시전 10초 뒤, 플레임테일이 쓰러질 때) 모두 함께 끝난다. 전에는 타격 순간 범위에 있던 아군만, 그때부터 10초.
      - **리프레사 S2**: 타격 소리(ON)는 대상을 찾기 전에 나므로 대상이 없어도 난다.
      - 재발 방지: `test/content/kits_refund_no_target.test.js` 「all the targets taken as the cast started are gone」, `test/content/op_hbound.test.js` 「the child of the ability group」, `test/content/op_irene.test.js` 「the second strike comes at」, `test/content/kits_alt_t4.test.js` 「焰尾 S2」.
    - 또 다른 키트 일곱을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-lionhd.js`·`op-lumen.js`·`op-meteo.js`·`op-mitm.js`·`op-monstr.js`·`op-morphs.js`·`op-oblvns.js`). 시전 시작에 고른 대상이 타격 때 모두 쓰러졌으면 거기서 끝나게 고친 것(셋 다 환급 필드 없음 — SP는 쓴 채): 레온하르트(`char_373_lionhd`) S2, 루멘(`char_4042_lumen`) S2, 메테오라이트(`char_219_meteo`) S2(포탄 없음, 채널 없는 투사체 기다림도 없음). 대상 없음을 허용해 부르지 않는 것: 미틈(`char_4147_mitm`) S1(소환물을 형태와 상관없이 시전 시작에 고르고 전차인지는 타격 때 봄 — 키트가 타격 때 전차를 찾는 것과 같음), Mon3tr(`char_4179_monstr`) S3, 모피어스(`char_4152_morphs`) S1, 토가와 사키코(`char_4182_oblvns`) S1(두 자식 모두). 루멘 S1·Mon3tr S1·메테오라이트 S1은 다음 공격으로 나가는 시전이라 엔진이 한다. 같은 프리팹에서 함께 맞춘 것:
      - **루멘 S2**: 가득 찬 아군은 이상 상태여도 고르지 않는다(선택기 `_postFilter` 3 HP_RATIO_NOT_FULL_ASC는 HP 비율 1 미만만 남긴다). 완충 시전의 이상 상태 해제(`lumen_s_2` → `purify`)는 치료한 아군에게만 붙는다. 전에는 완충 시전이 자리가 남으면 가득 찬 이상 상태 아군도 골라 풀었다.
      - **모피어스 S1**: 적과 칼튼을 시전 시작에 고른다(`_selectTargetTiming` 0) — 타격 전에 범위를 나간 적은 맞고, 들어온 적과 새로 선 칼튼은 맞지 않는다. 별은 전처럼 타격 때 센다(`morphs_s_1[atk_scale]` ON_SPELL_ON). 전에는 대상도 타격 때 골랐다.
      - 재발 방지: `test/content/kits_refund_no_target.test.js` 「all the targets taken as the cast started are gone」, `test/content/op_meteo.test.js` 「gone before the strike」, `test/content/kits_alt_t6.test.js` 「an ally at full HP is never taken」, `test/content/op_morphs.test.js` 「takes its targets as the cast starts」.
    - 또 다른 키트 여덟을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-oxi.js`·`op-podego.js`·`op-qiubai.js`·`op-reed2.js`·`op-sbell2.js`·`op-shotst.js`·`op-slchan.js`·`op-snhunt.js`). 타격 때 대상이 없으면 거기서 끝나게 고친 것(환급 필드 없음 — SP는 쓴 채): 클리프하트(`char_173_slchan`) S2(시전 시작에 고른 적이 모두 쓰러짐 — 작살도 끝 클립도 없음), 스노우헌터(`char_4211_snhunt`) S2(아래). 탈룰라(`char_4247_oxi`) S1은 전부터 끝낸다. 대상 없음을 허용해 부르지 않는 것: 탈룰라 S2, 포덴코 S2, 치우바이 S2, 프라마닉스 더 프레리타 S1, 메테오(`char_126_shotst`) S2. 리드 더 플레임 섀도우(`char_1020_reed2`) S2는 자신도 대상이라 없을 때가 없다. 나머지 S1은 다음 공격으로 나가는 시전이라 엔진이 한다. 같은 프리팹에서 함께 맞춘 것(모두 [화면 미확인]):
      - **스노우헌터 S2**: 대상은 시전 시작에 고르고, 쏘기 전에 그 적이 쓰러졌을 때만 다시 고른다(`_selectTargetTiming` 2 — 범위를 나가도 그 적). 두 발은 0.18초 × 클립 배율 간격의 투사체 둘이고(`_additionalTimes` 1·`_triggerDelta`), 둘째 전에 쏠 적이 없으면 스킬 상태만 끝난다. 멈춘 적 판정은 `targeting.js staysStill`(`CheckEnemyIsStayStill` — 失衡이면 멈춘 것이 아님). 전에는 대상을 타격 때 고르고 투사체 하나가 두 번 쳤다.
      - **메테오 S2**: 피해와 방어력 감소는 화살(`projectile_shotst_s2`)이 닿을 때 온다(전: 쏘는 순간). S1·S2의 방어력 감소는 최종 배율(`FINAL_SCALER`, × (1 + `def`))이고 메테오마다 따로 걸린다(`independentCharacterSource`; 전: 비율 합산, 둘이어도 하나).
      - **치우바이 S2**: 공격력 증가는 `qiubai_s_2[end_sword_wind]`가 모드 전환 때(클립 끝) 건다 — 첫 베기에는 없다. 그 버프는 `sword_end_duration`(4.88초)에 끝나며 마지막 베기(공격력 증가가 아직 있음)를 하고 공격력 증가를 뗀다. 전에는 시전부터 증가했고 마지막 베기는 스킬 끝(5초)이었다.
      - **리드 더 플레임 섀도우 S2**: 화구는 지상 칸의 오퍼레이터 먼저, 그 가운데 가장 늦게 배치된 쪽(`_postFilter` LOWLAND_FIRST_CREATED_TIME_DES)이 받는다. 자신도 같은 차례다. 전에는 자신을 맨 뒤로 하고 HP 비율이 낮은 쪽 먼저였다.
      - **프라마닉스 더 프레리타 S1의 눈**: 시전 시작부터 0.25초마다 한 칸씩 `trig_cnt`(5)번 — 범위 안의 눈 칸마다 자기 층수를 앞 칸에 준다(앞 칸이 더 많으면 그대로; 옮겨 간 칸도 다음 번에 이어 간다: `sbell2_s1[snow_forward]`, `Sbell2AttachListenerToTileAbility.MoveManagedS1TileListSnowForward`). 범위에 눈이 없으면 퍼질 것도 없고, 시전이 끊기면 거기서 멈춘다(`BuffDuringCastingFixed`). 전에는 타격 때 그녀 앞 한 줄 다섯 칸에 1층씩 깔았다.
      - 재발 방지: `test/content/kits_refund_no_target.test.js` 「崖心 S2」·「雪猎 S2」·「流星 S2」, `test/content/kits_alt_t6.test.js` 「圣聆初雪 S1: the snow moves on」·「仇白 S2 承影」·「焰影苇草 S2 gives the fireballs」, `test/sim/skill-strike.test.js` 「流星 S2」.
    - 또 다른 키트 여섯을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-svash2.js`·`op-texas.js`·`op-tinman.js`·`op-turdus.js`·`op-vendla.js`·`op-vulpis.js`). 스킬 상태의 시전 가운데 대상 없음을 허용하지 않는 것은 벤델라(`char_494_vendla`) S2뿐이다. 허용해 부르지 않는 것: 실버애쉬 더 레인프로스트(`char_1045_svash2`) S1·S2, 텍사스(`char_102_texas`) S2, 틴맨(`char_4151_tinman`) S1·S2, 우쿠시크(`char_4224_turdus`) S2, 불피스폴리아(`char_4026_vulpis`) S2(대상은 시전 시작에 고르고, 모두 쓰러져도 배치 코스트는 온다). 불피스폴리아 S1은 다음 공격으로 나가는 시전이라 엔진이 한다. 같은 프리팹에서 함께 맞춘 것(모두 [화면 미확인]):
      - **벤델라 S2**: 스킬 능력은 순차 묶음(`MaxHpMark` → `ActiveBuff`, `_alwaysNext`)이다. `MaxHpMark`는 시전 시작에 고른 아군(최대 HP가 가장 높은 오퍼레이터)에게 시전하므로, 그 아군이 `OnAttack` 0.167초 전에 쓰러지면 거기서 끝나 도발·반격이 없고, 묶음은 바로 `ActiveBuff`로 넘어간다 — 스킬 상태가 끝나고 공격력 증가와 지속시간은 그때부터다. 대상이 살아 있으면 도발을 받는 아군은 전처럼 `OnAttack` 때 다시 고른다(`MaxHpSelector`). 엔진: `strikeNoTarget()`이 `castHolds` 시전이면 클립의 나머지를 끝내고 지속시간을 그때부터 센다. 전에는 남은 아군을 새로 골랐다.
      - **텍사스 S2**: 검은 두 차례(`MultiRangedAttack` `_additionalTimes` 1, `_triggerDelta` 0.7667초) 떨어지고, 차례마다 그때 범위에 있는 적 모두를 다시 고른다(`_postFilter` ALL은 `_maxNum`을 보지 않는다 — `FilterUtil.Filter`). 검(`projectile_sword_rain`)은 저마다 0~0.5초 뒤에 생기고 0.2초 수명이 끝나며 친다(`_alwaysHitTraceTargetInTheEnd`: 그때 살아 있는 대상만; 프레임은 「투사체가 닿고 멈추는 때」의 늦게 태어나는 투사체). 기절은 맞을 때마다. 배치 코스트는 첫 차례에 한 번. 검 이펙트는 검이 생길 때 대상에 난다. 전에는 0.5초에 두 번을 한꺼번에 쳤다.
      - **틴맨 S1·S2, 홈바운드(`char_4232_hbound`) S1·S2**: `_alwaysIncludeTarget`이 켜져 있어, 타격 때 다시 골라도 시전 대상이 살아 있으면 그 적이 고른 하나를 대신한다(`AbilityStandard.UpdateTargets` — 범위를 나갔어도). 쓰러졌을 때만 범위의 다른 적, 그것도 없으면 그 적이 있던 자리다. 틴맨 S1의 시전 대상은 휘두름이 시작될 때 스킬 트리거의 대상이다. 전에는 넷 다 타격 때 첫 적에게 던졌다. `shared/tier1.js thrownAt`.
      - **실버애쉬 더 레인프로스트 S2**: 재배치 비용 감소와 대기 오퍼레이터의 베기 부여는 시전 시작에 온다(`BuffDuringCastingFixed`의 `svash2_s_2`; 전: 타격 때). 비용을 깎고 대기 구역을 비용 순으로 다시 세운 뒤(`SortDeck` → `BattleController.SortDeckRuntime`) 눈의 왼쪽을 고르므로, 깎여서 왼쪽으로 온 오퍼레이터도 베기를 받는다(전: 깎기 전의 왼쪽만). S1의 배치 코스트는 버프 `periodic_cost`의 첫 트리거(0.03초)라 타격 다음 프레임에 온다.
      - 재발 방지: `test/content/kits_refund_no_target.test.js` 「刺玫 S2」·「锡人 S1 and S2」, `test/content/op_hbound.test.js` 「the child of the ability group」, `test/content/kits_t1t2.test.js` 「1_08 德克萨斯」, `test/content/kits_t5.test.js` 「the cost cut and the slash of the waiting ops」.
    - 마지막 키트 셋을 프리팹과 견줌(2026-12-25, 공식 클라에서 확인 — `op-weedy.js`·`op-yu.js`·`op-zuole.js`). 셋의 스킬 상태 시전(위디 `char_400_weedy` S3과 공성 저수포 `token_10009_weedy_cannon`의 스킬, 위 `char_2026_yu` S2, 좌락 `char_4121_zuole` S3)은 모두 대상 없음을 허용해 `strikeNoTarget()`을 부르지 않는다. 위디 S1·좌락 S1은 다음 공격으로 나가는 시전이라 엔진이 한다. 이로써 `onStrike`가 있는 키트를 모두 견줬다. 같은 프리팹에서 함께 맞춘 것(모두 [화면 미확인]):
      - **위디 S3**: 그대로다. 시전 시작에 고른 적이 쏘기 전에 쓰러지면 포탄이 없고 클립은 끝까지 간다(`_allowNoTarget`은 켜져 있지만 `_emitToInputPosWhenTargetIsInvalid`가 꺼져 있어 빈자리로 쏘지 않는다 — `RangedAttack.DoCastOnTargets`).
      - **위 S2**: 폭발은 지상 적만 맞는다(선택기 `_targetMotion` 1 WALK_ONLY). 끌어오기는 폭발 0.13초 뒤다 — 맞은 적에게 붙은 버프 `yu_s_2[try_tp]`가 그때 한 번 판정한다(살아 있고 지상이고 사라진 상태가 아니며 자박·거대 보스가 아니고 길이 닿을 것). 놓이는 자리는 위의 칸 가운데가 아니라 축마다 0.3~0.45칸 비낀 곳이다(`_randomOffsetInnerRange` 0.3 + `_randomOffset` 0.15, 전투 난수). 버프가 적에게 있어 그사이 위가 기절해도 끌려온다. 그사이 위가 떠났으면 끌어오지 않는다 [추정·엔진: 쓰러진 유닛의 칸이 언제 비는지 안 봄]. 전에는 공중 적도 맞았고, 폭발과 같은 틱에 칸 한가운데로 옮겼다.
      - **좌락 S3**: 지상 적만 벤다(`_targetMotion` 1; 전: 공중도). 베기마다 자신이 저지한 적을 범위와 상관없이 먼저, 남는 자리를 3-2의 적으로 채운다(`BlockedOrAdvancedSelector`, `_maxNum` 3). 대상이 없는 베기도 소리·횟수는 그대로 간다.
      - 재발 방지: `test/sim/skill-strike.test.js` 「余 S2」, `test/sim/feedback2-whitw2-yu.test.js` 「余 S2」, `test/content/op_zuole.test.js` 「S3」.
    - 다음 공격으로 나가는 시전(`ReplacementSkill`)의 충전 환급도 자료를 읽는다: `server/sim/ai.js dropNextAttack`이 `cast.recSp`가 있을 때만 돌려주고, 그 휘두름의 헛휘두름 여부는 스킬 능력의 `cast.noT`다(전에는 「모두 환급·모두 허용 안 함」으로 가정). 비나 빅토리아 S1 영광을 되찾아(`skchr_siege2_1`)는 능력이 대상 없음을 허용하고 환급 필드도 꺼져 있어, 대상이 휘두름 중 쓰러지면 헛휘두름으로 끝나고 충전은 돌아오지 않는다(전에는 돌려받았다). 적 스킬의 시전은 아직 옛 규칙이다 — [추정·미조사: 휘두름 시작의 대상을 적 스킬마다 알아야 한다].
    - **대상을 스스로 고르는 다음 공격 시전**(공격 덮어쓰기 없이 `fireReplacement`로 나가는 것 — 풀에서는 에벤홀츠(`char_4046_ebnhlz`) S2 황량한 메아리와 W(`char_113_cqbw`) S2 깜짝 상자 둘, 2026-12-24 뒤쪽, 공식 클라에서 확인): 두 스킬 프리팹은 같은 모양이다 — `ReplacementSkill`(`_cancelIfSearchTargetFailed`·`_recoverSpIfTargetDead` 켜짐), 트리거는 `TileTrigger`(`_minTileNum` 1), 능력은 칸을 타격 때 고른다(`_selectTargetTiming` 1). 그래서 세 때가 있다.
      - 시전: 자동 스킬의 `NextAttackOrCombatSkill.DoTick`이 틱마다 SP와 트리거만 본다 — SP가 차 있고 범위에 놓을 빈 칸이 하나라도 있으면 적이 없어도 시전한다. 에벤홀츠 S2는 전부터 그랬고, W S2는 발동 규칙 DEFAULT(공격 직전)로 두어 적이 범위에 있어야 시전했다. 지금은 둘 다 엔진이 켠다(위 「스킬 프리팹의 대상 트리거」 자동 다음 공격 스킬; 키트는 `castCheck`로 빈 칸만 알린다). 범위에 적이 없어도 지뢰를 깐다 [화면 미확인].
      - 공격을 기다리는 동안: 대체가 등록된 유닛의 공격 대상 찾기(`Character._SearchAttackTarget` → `ReplacementSkill.TryHookSearchTarget`)는 스킬의 트리거를 대신 찾고, 못 찾으면 `_cancelIfSearchTargetFailed`가 대체를 푼다 — SP는 돌아오지 않는다(사리아 S1과 같은 길). 이 찾기는 대기 상태에서도 공격 상태에서도 **공격이 준비된 때에만** 돈다(2026-12-25, 공식 클라에서 확인: `_SearchAttackTarget`이 먼저 공격의 `isReady`를 보고, 등록된 대체의 쿨다운은 공격의 것에 맞춰져 있다). 찾기를 끌 수 있는 스킬은 강제(`force`)로 찾아 3틱 주기를 안 기다린다. 그래서 쿨다운이나 무장 해제로 기다리는 동안 칸이 찼다가 다시 비면 시전이 남고, 못 찾은 틱에는 공격도 없다. 구현: `server/sim/skills.js hookSearch`(자료 `cast.trig`·`cast.cancel`) ← `ai.js tickAlly`. 전에는 기다리는 내내 틱마다 보고 버렸다. 재발 방지: `test/content/kits_refund_no_target.test.js`·`test/content/heal-triggers-023.test.js`.
      - 타격: 휘두름 중에 칸이 모두 차면 능력이 타격 때 아무 칸도 못 골라 `TARGET_DEAD`로 끝난다 — 소환물 없이 충전이 돌아오고(`cast.recSp`), 공격 쿨다운도 돌아와 곧바로 다시 공격할 수 있다. 전에는 에벤홀츠 S2만 충전을 손으로 돌려주고 휘두름은 끝까지 갔으며, W S2는 SP만 썼다. 구현: 키트의 `onStart`가 `skill.strikeNoTarget()`을 부르면 `fireReplacement`가 시전을 끝내고(`'noTarget'`) `server/sim/ai.js allyStrike`가 쿨다운을 돌려준다(공격 덮어쓰기로 나가는 시전의 `dropNextAttack`과 같은 규칙). 스킬 시작 훅은 울리지 않는다.
      - 다음 공격으로 나가되 휘두름 시작에 대상을 정하는(`_selectTargetTiming` 0) 능력이 `fireReplacement`를 타게 되면 휘두름 시작(`onCastStart`)에 대상을 `skill.castPick`에 적어 두고 타격 때 살아 있는지 봐야 한다 — 풀에는 지금 없다(자료에 키트만 있는 비질(`char_427_vigil`) S1·S2는 휘두름 시작에 자기 효과를 낸다).
      - golden: diy와 act3-bonds의 W·에벤홀츠가 나오는 판이 움직였다(W S2의 시전 때가 달라진 판, 에벤홀츠 S2가 빈 칸 없이 끝난 판).
      - 재발 방지: `test/content/kits_refund_no_target.test.js` 「picks its own tiles」, `test/content/op_cqbw.test.js` 「is cast by its tile trigger」.
    - golden: act3 roster-051·fields unite-1(패신저 S3가 대상 없이 끝난 판), diy-030(비비아나 S1 — 능력이 대상 없음을 허용해 헛휘두름으로 끝나고 충전이 돌아오지 않음)이 움직였다. 전투 이펙트 사건 golden은 그대로.
    - 재발 방지: `test/content/kits_refund_no_target.test.js`(스킬 상태·쿨다운이 타격에서 끝남, 다음 공격으로 나가는 시전의 환급 필드), `test/content/op_greyy2.test.js` 「S2 keeps its SP」; 원인 제거 — `_allowNoTarget`·`_selectTargetTiming`·환급 필드는 추출기가 프리팹에서 읽는다.
- **동작 능력이 없는 시전을 즉시형으로 적은 스킬**(2026-12-24 뒤쪽, 공식 클라에서 확인 — 풀의 오퍼레이터 × 스킬 336가지를 키트의 종류와 시전 기록으로 견줌): 즉시형·충전형으로 적혔고 시전 기록에 동작 능력이 없는(`cast.time` 없음) 것은 아홉이다.
  - 수명 0인 버프만 거는 능력(`ActiveBuffAbility`, 버프의 `lifeTimeType`이 즉시): 왕(`char_2027_wang`) S1·S2(`wang_s_1`·`wang_s_2` → `trigger_charge_token`), 공용 `skcom_charge_cost`(`charge_cost`), 유키 마코토(`char_4217_makoto`) S1~S3(`makoto_s<n>_trigger`). 능력의 수명(= 쿨다운)이 0이라 「효과 중」은 시전의 앞뒤 기다림 두 번(한 틱씩)뿐이다 — 시전 뒤 두 프레임의 유닛 틱이 능력을 시전 중으로 보므로 그 두 틱의 회복이 없다(아래 「주문은 시전 한 프레임 뒤부터」; 전에는 멈추지 않았다). 유키 마코토는 주문이 곧 <대역> 전환이라 그 뒤는 그쪽의 정지가 덮는다.
  - 소환물을 재고에 넣는 능력(`InstantActionToOwnerAbility`의 `RechargeToken`, 기반 `EmptyAbility`라 시전 중만 「효과 중」): 사일런스(`char_108_silent`) S2, 샤마르(`char_254_vodfox`) S2. 시전 자체는 위와 같이 두 틱 멈춘다.
  - **주문은 시전 한 프레임 뒤부터**(2026-12-24 뒤쪽, 공식 클라에서 확인): 능력은 시전되고 나서 주문(효과) 전에 반드시 기다린다. 동작 능력(근접·원거리·치료 능력)은 OnAttack 이벤트(`_waitForAttackEvent`)나 `_preDelay`를 고정 프레임으로 세는데 그 수가 max(1, round(시간 ÷ 프레임))이라 시간이 0이어도 한 프레임이고, 버프만 거는 능력(`ActiveBuffAbility`, `_waitForCasting` 꺼짐)과 빈 능력(`EmptyAbility` — `InstantActionToOwnerAbility`의 기반)은 주문 앞뒤로 고정 업데이트를 한 번씩 기다린다. 그래서 클립이 없는 즉시 시전도 효과는 시전 다음 프레임에 난다(전에는 시전한 틱). 풀에서 걸리는 것(오퍼레이터 × 스킬 전수를 시전 기록과 키트로 견줌 — 클립 있는 스킬 상태 시전 30가지는 전부터 OnAttack 프레임을 기다렸다):
    - 공용 `skcom_charge_cost`(텍사스 `char_102_texas`·폰사이러스 `char_488_buildr`의 S1)의 배치 코스트, 왕 S1·S2의 바둑돌 충전, 사일런스 S2·샤마르 S2의 소환물 재고, 공용 `skcom_heal_self`(시데로카 `char_333_sidero` S1 — `Heal` 능력, 클립 없음·`_preDelay` 0)의 자기 치료, 유키 마코토 S1~S3의 <대역> 전환, 리(`char_322_lmlee`) S2의 표식(시작 클립이 끝나 시전된 뒤 한 프레임).
    - 그 한 프레임 사이에 주인이 쓰러지거나 떠나면 효과는 없다(SP는 이미 썼다). 스킬 상태로 가는 시전(유키 마코토·리)은 그 사이의 기절·빙결·수면이 스킬 상태를 끝내며 능력도 끊어 효과가 없고, 상태를 바꾸지 않는 시전은 그대로 간다 [추정·미조사: 스킬 상태 밖의 능력을 끊는 다른 호출이 없는지는 가상 호출이라 다 훑지 못함].
    - SP: 버프만 거는 능력·빈 능력은 주문 앞 한 프레임과 뒤 한 프레임 동안 시전 중이라 시전 뒤 두 틱의 SP 회복이 없다. 샤마르·사일런스·왕은 그 뒤 재고가 차 있으면 위 `CastTokenSkill`의 정지로 이어진다.
    - 효과가 나는 자리는 그 프레임의 모든 유닛 틱이 끝난 뒤의 코루틴 차례다(「전투 코루틴 차례」). 주인의 틱 안에서 켜진 시전(자동 스킬)은 켜진 그 프레임의 차례가 첫 프레임이라 SP가 멈추는 틱이 하나이고, 자동 조작이 켠 시전은 둘이다(전에는 모두 둘).
    - **리 S2의 표식은 시전 두 프레임 뒤**(2026-12-25, 공식 클라에서 확인 — 버프 템플릿 `lmlee_s_2`, `BuffToCastTargets.OnCastOnTarget`): 버프 능력의 주문이 앞 표식을 끝내고(`lmlee_s_2_finish_paper`, 대상이 없어도) 붙인 버프 `lmlee_s_2`가 ON_BUFF_START에 원거리 능력 `RunePaper`를 시전한다. 그 능력은 **그때 제 선택기로 대상을 고른다**(트리거와 같은 `BlockedOrAdvancedSelector` — 리가 저지한 지상 적 먼저, 없으면 범위의 지상 적을 저지된 적·위협도 차례로; `skill.aimTarget()`). 한 프레임 뒤(클립 없음·쿨다운 0) 그 적이 살아 있으면 표식이 붙고, 아니면 아무에게도 안 붙는다. 표식은 능력이 대상에게 시전할 때 붙지 투사체가 닿을 때가 아니다(빈 투사체 `projectile_chr_lmlee_s2_empty`는 하는 일이 없다). 전에는 시전 한 프레임 뒤에 다음 공격의 대상에게 붙였다. 재발 방지: `test/content/op_lmlee.test.js` 「`RunePaper` takes its own target」.
    - **미저리 대역 S3 공간의 귀의는 배치 0.667초 뒤에 친다**(2026-12-25, 공식 클라에서 확인 — 스킬 프리팹 `skchr_acspec_3`, 스켈레톤): `AppearSkill`의 병렬 묶음이 배치 순간 `MeleeAttack` 둘(`Pull`, `Damage`)을 시전하고 대상도 그때 고른다(`Pull`은 저지되지 않은 적만). 둘 다 클립 없이 주인의 다음 OnAttack 사건을 기다리는데, 미저리가 등장하며 트는 `Start` 클립에 OnAttack이 0.667초에 있다 — 공격 간격(약 0.93초, 능력의 시간)이 그보다 짧으면 그 끝에 친다. 등장 상태(1초)라 일반 공격의 OnAttack은 그 전에 올 수 없다. 기절·빙결로 `Start` 클립이 끊기면 사건이 오지 않아 능력 시간 끝에 친다 [추정·미조사: 기절이 등장 클립을 끊는 것까지는 안 읽음; 기절이 능력을 끊지 않는 것은 확인]. 타격 때 살아 있는 적은 자리를 옮겼어도 맞고 새로 온 적은 안 맞는다. 차례는 `Pull`(정지 → 0% 피해 → 끌기) 다음 `Damage`. 전에는 배치한 틱에 피해부터 주었다. 구현: 자료 `cast.hear`(`tools/build-data.mjs hearBorn`이 스켈레톤에서 읽음) → `skills.js castTiming` → `standin-acspec.js spaceBurst`. 재발 방지: `test/content/standin_acspec.test.js` 「Misery S3」 둘.
    - 지속형 스킬의 버프도 같다: 아래 「지속형 스킬의 버프는 주문에 붙는다」.
    - 구현: `server/sim/skills.js _instantStrike`(클립 있는 스킬 상태 시전이 아니면 `max(한 프레임, 시전 기록의 타격 시각)` 뒤 주인 틱의 `_tickCast`가 `onStrike`를 부름)·`_spHeld`. 키트는 주문의 효과를 `onStart`가 아니라 `onStrike`에 적는다(`kits/ops/op-texas.js`·`op-buildr.js`·`op-wang.js`·`op-silent.js`·`op-vodfox.js`·`op-sidero.js`·`op-makoto.js`·`op-lmlee.js`).
    - golden: 아래 커밋 메시지의 판들. 재발 방지: `test/content/kits_alt_t1.test.js` 「德克萨斯 S1 冲锋号令」(시전 틱에는 코스트 없음, 두 틱 SP 정지), `test/content/op_sidero.test.js` 「S1 生命回复」, `test/content/kits_t3.test.js` 「巫恋: her SP stops while the doll is in stock」, `test/content/op_lmlee.test.js` 「S2 驱凶辟邪」, `test/content/op_makoto.test.js`(시전 도우미·「a stun in the frame between the cast and its spell」).
  - **소환물 재고가 가득 차면 멈춘다**: 위 넷(사일런스 S2, 샤마르 S2, 왕 S1·S2)의 스킬 클래스 `CastTokenSkill`은 `UpdateSpRecovery`를 덮어, 프리팹의 `_stopSpWhenTokenIsFull`이 켜져 있고 그 소환물 카드가 가득 찬 동안에는 능력과 상관없이 스킬이 SP 회복을 멈춘다(하나가 쓰이면 풀린다). 사일런스·왕은 전부터 그랬고, 샤마르 S2는 빠져 있어 인형이 재고에 있는 동안에도 SP가 차서 다음 시전이 헛돌았다 → 고침. 구현: `server/sim/content/tokens.js holdSpWhileStockFull`(사일런스·샤마르가 같이 씀), 왕은 `op-wang.js`의 `wang:stockFull`. 재발 방지: `test/content/kits_t3.test.js` 「巫恋: her SP stops while the doll is in stock」, `test/content/feedback5-silent-drone.test.js`.
  - 토가와 사키코(`char_4182_oblvns`) S2는 토글 스킬(`ToggleSkillWithEndAnimation`)이다 — 한 번만 켜는 공식 동작은 보류 중이라(`docs/rules/diy.md` 「사키코 S2」) 그 결정에 따른다.
  - 패시브로 적은 넷(프로방스 S1, 스와이어 디 엘리건트 위트 S2, 호시구마 S2, 유넥티스 S1)은 SP가 없다.
- **소환물의 스킬**(2026-12-24 뒤쪽, 공식 클라에서 확인): 소환물의 스킬(`sktok_…`)도 같은 스킬 프리팹이라 추출기가 같이 읽는다(`tools/assets/local-skill-cast.json`에 소환물 스킬 28줄). 스킬 기록의 `cast`로 넘긴다(2026-12-25부터 모든 소환물 스킬 — 그 전엔 키트를 기록과 견준 것만). SP를 쓰는 즉시형 둘:
  - 스테인리스(`char_4072_ironmn`)의 장치 글룸핀서호 - 프로토타입(`token_10027_ironmn_pile3`) `sktok_ironmn_pile3`: `CastSkill`(`_switchToState` 0) + `RangedAttack`(`_timeMode` 1 = `Attack` 클립 0.333초, 대상은 시전 시작에 정함). 그 클립 동안 피격 충전 SP가 들어오지 않고, 다음 시전은 클립이 끝난 뒤다(전에는 장치의 공격 간격).
  - 위셔델(`char_1035_wisdel`)의 그림자(`token_10035_wisdel_wward`) `sktok_wisdel_wward`: `CastSkill` + `RangedAttack`(`_timeMode` 2 `_cooldown` 0.2초, `_selectTargetTiming` 1). 0.2초 동안 SP 회복이 멈춘다. 대상은 **타격 때** 고른다 — 그때 숙주 범위에 지상 적이 없으면 발사 없이 SP 소모량을 강제로 돌려받는다(`_recoverSpIfNoTarget`, 위 「대상 없음 환급」; 전에는 시전 시작에 고른 적이 쓰러지면 SP만 썼다). 그림자 자신에게 주는 0~2 SP(`token_wisdel_skill_end`, 강제)는 프리팹의 `BuffAfterSkill`이 **스킬이 끝날 때**(능력 시전이 끝남 — 0.2초 뒤, 환급이면 그 자리에서) 건다(`OnSkillStart`에 표시, `OnSkillEnd`에 버프; 전에는 시전 시작에 주었다).
  - 비즈왁스의 사막의 오벨리스크 `sktok_beewax`는 `AppearSkill`이다: 등장할 때 한 번 시전하고 다시 쓸 수 없어(`AppearSkill.DoCast`가 `m_available`을 끔) SP가 쓰일 데가 없다 — 우리 오벨리스크에는 키트 스킬이 없고 등장 폭발은 키트가 낸다. 그 폭발의 시각은 아래 「등장 스킬 둘」.
  - SP 0으로 한 번 터지고 떠나는 둘(2026-12-24 뒤쪽, 공식 클라에서 확인 — 두 스킬 프리팹): W(`char_113_cqbw`)의 적 방향(`token_10008_cqbw_box`) `sktok_cqbw_token`과 에벤홀츠(`char_4046_ebnhlz`)의 지난날의 잔상(`token_10024_ebnhlz_rcube`) `sktok_ebnhlz_token`. 둘 다 `CastSkill`(`_switchToState` 1, `_canSwitchDuringBorn` 꺼짐) + `MeleeAttack`(`_timeMode` 2, `_cooldown` = `_preDelay` = 1.5초·0.93초, 타격 때 대상을 고르고 대상 없음 허용)이고, 트리거는 반경 1.35 원(`PhysicsRange` + `CircleCollider2D`) 안의 지상 적 하나다.
    - **등장 상태에서는 시전하지 않는다**: 스킬 상태로 가는 시전이라 `_canSwitchDuringBorn`이 꺼진 프리팹은 등장 상태(자료 `attackAnim.born`: 적 방향은 `Start` 클립 0.5초, 지난날의 잔상은 1초)가 끝나야 시전한다(`cast.bornWait`, `skills.js _born`). 그래서 적 위에 놓인 적 방향은 놓인 지 2.0초(0.5 + 1.5), 지난날의 잔상은 1.93초 뒤에 터진다. 전에는 놓이자마자 켜져 1.5초·0.93초 뒤였다.
    - 켜진 뒤 타격까지의 시간은 키트가 손으로 적던 상수 대신 기록의 타격 시각(`skill.castTiming().strike`)이다. 값은 전과 같다(같은 틱).
    - 키트는 소환물 스킬을 패시브로 둔 채 자기 틱에서 켠다(SP 0이고 한 번 치면 `BuffAfterAffecting`의 `suicide`로 떠나서 스킬 상태·SP 정지·다음 시전 간격이 쓰일 데가 없다). 공격력은 전부터 공식과 같다: 적 방향은 시전 시작의 주인 공격력(`SetAtkScaleAsHostBased`), 지난날의 잔상은 타격 때의 것(`SetAtkScaleAsHostBasedFixed`).
    - 트리거의 원 반경은 추출 기록에 없어(기록의 `trig`는 범위 상자 모양만 적는다) 키트가 1.35를 그대로 든다 — [추정·미조사: 추출기가 스킬 프리팹의 `CircleCollider2D`를 읽지 않는다] 자료의 `cast.trig`는 이 둘에서 엔진이 읽지 않는다.
    - golden: diy-045·046·047(에벤홀츠)·060·061(W), act3 roster-012·014·061과 bonds 열두 판(arcaneShip-high·emptyShip-low·-high·indomShip-low·lethaniaShip-high·miraShip-high·preciShip-low·siracusaShip-low·-high·swiftShip-low·victoriaShip-low·visiShip-high — 판마다 둘 가운데 하나가 있다), 전투 이펙트 사건 diy 네 판. 재발 방지: `test/content/op_cqbw.test.js` 「此面向敌 is armed by its cast record」, `test/content/op_ebnhlz.test.js` 「旧日残影 is activated by its cast record」.
  - 네크라스(`char_450_necras`)의 소환물 비탄의 하인(`token_10043_necras_skeltn`) 특수 형태의 몸에 두른 분노 `sktok_necras_skeltn_3`(2026-12-24 뒤쪽, 공식 클라에서 확인 — 스킬 프리팹과 `CastSkill.OnTick`·`UseSkill`·`DoCast`·`SelectorTrigger.Search`): 자동(AUTO) `CastSkill`(`_switchToState` 1, 등장 상태에서도 시전) + `ActiveBuffAbility`(`skeltn_s_3[mode]`)이고, 트리거는 `SelectorTrigger`(`_minTargetNum` 0) + `BlockedOrAdvancedSelector`(적·지상, 늘어나는 `AutoLoadBoxRange` = 스킬 범위 `1-1`).
    - **자동 스킬은 프리팹의 트리거만으로 켜진다**: 자동 조작은 수동 스킬만 다루므로(위 「스킬 프리팹의 대상 트리거」) 소환물의 자동 `CastSkill`은 `CastSkill.OnTick`이 매 틱 「쓸 수 있고(`IsAvailable`) 트리거가 대상을 쥐면(`canCastCheck`)」 켠다. 그래서 SP가 찬 틱에 `1-1` 상자(공격 범위 확장과 S3 강화의 범위 확장으로 늘어남 — 타격 상자와 같음)에 지상 적이 있거나 저지한 적이 있으면 그 자리에서 켜지고, 하던 휘두름은 끊긴다(스킬 상태). 공격 범위(十자)의 옆·뒤 칸에만 적이 있으면 켜지지 않고 일반 공격을 계속한다. 전에는 「공격 직전」(기본 규칙)에 켜서, 옆 칸의 적을 보고 켜 8초를 허공에 쓰거나 SP가 찬 뒤 다음 공격까지(공격 간격 1.8초) 기다렸다.
    - `_minTargetNum` 0이어도 대상이 하나는 있어야 한다: `SelectorTrigger.Search`는 찾은 수가 `_minTargetNum`보다 적지 않을 때 목록 첫째를 대상으로 삼고 **대상이 있을 때만** 참이다(빈 목록이면 거짓). 엔진 `skills.js _trigFound`도 0을 1로 읽는다(전에는 0이면 늘 참 — 이 기록 하나뿐이라 달라진 스킬은 없다).
    - 구현: 엔진의 `autoCast`(`skills.js _trigCast`: 틱마다 `castCheck` 또는 자료의 `cast.trig`, 공격 직전 시전 없음)와 키트의 `castCheck`(S3 강화의 범위 확장은 엔진의 트리거 상자가 몰라 키트가 타격 상자로 찾는다). 스킬은 지속형 그대로라 켠 뒤의 채널(첫 타격 0.7초, 1초마다)은 전과 같다. 트리거는 3틱마다 찾는다(위 「스킬 프리팹의 대상 트리거」 찾기 주기).
    - golden: diy-079(네크라스 열두 구성 — 특수 형태가 켜지는 때가 바뀜)와 그 판의 전투 이펙트 사건. 재발 방지: `test/content/op_necras.test.js` 「怨火缠身 is cast by its own trigger」.
  - 트리거 없는 다섯(2026-12-24 뒤쪽, 공식 클라에서 확인 — 스킬 프리팹 다섯):
    - 위디(`char_400_weedy`)의 공학용 저수포(`token_10009_weedy_cannon`) `sktok_weedy_token`: `CastSkill`(`_switchToState` 1) + `RangedAttack`(`_timeMode` 1 = `Skill` 클립 0.867초, OnAttack 0.333초, `_maxAnimScale` 1, 투사체를 기다림). 키트가 같은 값을 손으로 적어 스킬에 덮어쓰던 것(`cannonCast`)을 없애고 자료의 `cast`를 그대로 쓴다. 값이 같아 동작은 그대로다.
    - 파죰카(`char_4055_bgsnow`)의 '타자기'(`token_10026_bgsnow_subbow`) 스킬 복사 셋: 모두 `CastSkill`(`_switchToState` 1, 등장 상태에서도 시전). S1·S3 복사(`sktok_bgsnow_1`·`_3`)는 동작 능력이 없는 버프 시전(`ActiveBuffAbility`)이라 기록은 스킬 상태뿐이다 — 등장 상태에서 켜지면 그 시전이 등장 상태를 끝낸다(오퍼레이터의 스킬 상태 시전과 같은 규칙). S2 복사(`sktok_bgsnow_2`)는 `RangedAttackWithExtraActions`(`_timeMode` 0 = 공격 시간, `Attack` 클립, 타격 뒤 지속 피해 두 번)이고 프리팹에 트리거가 없어 능력의 선택기(스킬 범위의 적, 지상·공중)가 시전 시작에 대상을 쥐어야 한다(`cast.need`) — 자동 조작이 켜려 할 때 그 범위에 적이 없으면 시전되지 않는다. 키트의 모양(다음 공격 하나를 스킬 공격으로, 하던 휘두름을 끊음)은 그대로다: 능력의 시간이 공격 시간이고 클립도 일반 공격의 것이라 휘두름 시각이 같다.
    - 니어 더 래디언트 나이트(`char_1014_nearl2`) S3의 '눈 부신 태양'(`token_10019_nearl2_sword`) `sktok_nearl2_3`: `AppearSkill`(등장할 때 한 번 시전) + `MeleeAttack`(클립 없음, `_timeMode` 2 `_cooldown` 0.1초, `_waitForAttackEvent`, 대상 없음 허용, 지상 적만 — `_targetMotion` 1) + `SetAtkScaleAsHostBasedFixed`. **폭발은 등장하고 0.1초 뒤다**: 클립이 없는 능력은 OnAttack 이벤트를 능력 시간이 끝날 때까지 기다리므로(위 「즉발 스킬의 시전」 클립 없는 능력) 타격이 시전 0.1초 뒤에 온다. 대상은 시전 시작(등장 순간)에 범위에 있던 지상 적이고, 타격 때 그 가운데 살아 있는 적이 맞는다 — 그사이 범위에 들어온 적은 맞지 않고, 나간 적은 맞는다. 피해량은 **타격 때의** 주인 공격력 × `atk_scale`, 능력의 `_activeBuffs`(기절, 그다음 `nearl2_sword_t_1[combo]` — 직전 배치 오퍼레이터가 카시미어일 때 같은 트루 피해 한 번 더)가 피해보다 먼저 걸린다. 0.1초 안에 검이 떠나면(주인 스킬이 끝남) 폭발은 없다. 전에는 등장한 틱에 그 순간의 주인 공격력으로 터지고 기절이 피해 뒤였다. 키트는 소환물 스킬을 두지 않은 채(SP가 쓰일 데 없는 `AppearSkill`) 등장 훅에서 기록의 타격 시각(`castTiming().strike`)을 기다린다. 보이는 폭발은 등장 이펙트다(2026-12-25, 공식 클라에서 확인): 스킬 프리팹에는 시전 이펙트도 타격 이펙트도 없고, 소환물 프리팹의 `_startEffect` `token_nearl2_birth_01_start`가 등장하는 순간에 나온다. 그래서 대역 그림의 이펙트 사건(`radiantSword`)은 등장 틱에 내고, 주인(`src`)을 실어 공식 이펙트가 있으면 그리지 않는다. 전에는 타격 때 빛기둥이 공식 이펙트 위에 한 번 더 그려졌다.
    - golden: 니어 더 래디언트 나이트 S3가 켜지는 판이 움직였다(폭발이 3틱 늦음). 재발 방지: `test/content/tokens_devices.test.js` 「“耀阳”: true burst」(등장 틱에는 아무 일 없고 0.1초 뒤에 맞음), `test/content/op_weedy.test.js` 「the cannon's own cast」(키트가 자료의 `cast`를 그대로 씀), `test/content/op_bgsnow.test.js` 「“打字机”'s skill is the copy of hers」(복사 셋의 기록); 원인 제거 — 저수포의 시전 시각은 자료가 프리팹에서 읽는다.
  - 등장 스킬 둘(2026-12-24 뒤쪽, 공식 클라에서 확인 — 두 스킬 프리팹과 `AbstractAnimatedAbility.DoAttach`·`Unit.GetAnimationTime`·`SpineAnimator.GetAnimationTimeInternal`·`GetAnimationData`·`EasyToStartAbility.WaitForNextEvent`·`AsyncUtil.WaitWhileForFixedSeconds`): 비즈왁스(`char_344_beewax`)의 사막의 오벨리스크(`token_10011_beewax_oblisk`) `sktok_beewax`와 로즈몬티스(`char_391_rosmon`)의 전술 장비(`token_10012_rosmon_shield`) `sktok_rosmon`. 둘 다 `AppearSkill` + `MeleeAttack`(클립 없음, `_timeMode` 1, `_waitForAttackEvent`, 대상 없음 허용, 지상 적만 — `_targetMotion` 1, 대상 수 제한 없음 — `_limitTargetNum` 꺼짐, `_activeBuffs` 기절)이고 오벨리스크는 `SetAtkScaleAsHostBasedFixed`가 더 있다.
    - **클립 없는 `_timeMode` 1 능력의 시간은 0이다**: `DoAttach`가 `_animKey` 클립의 길이를 `_cooldown`에 적는데, 스켈레톤의 클립 표에 그 키가 없으면(빈 키 포함) 길이는 0으로 나온다. 전에는 엔진이 이 경우를 유닛의 공격 간격으로 읽었다([가정이었음]; `skills.js castTiming`). 같은 갈래를 타던 오퍼레이터 스킬 기록이 둘 있다 — 비즈왁스 S2 `skchr_beewax_2`와 로즈몬티스 S3 `skchr_rosmon_3`(차례 묶음의 첫 자식이 클립 없는 `_timeMode` 1 능력): 그 능력의 시간·타격 시각이 공격 간격에서 0으로 바뀐다(스킬 사건의 시각 필드 포함).
    - **등장 폭발은 등장 한 프레임 뒤다**: 능력은 OnAttack 이벤트를 능력 시간까지 기다리는데 그 기다림은 max(1, round(시간 ÷ 프레임)) 프레임이라 시간이 0이어도 한 프레임(1/30초)은 지난다. 대상은 시전 시작(등장 순간)에 범위에 있던 지상 적이고, 타격 때 살아 있는 적이 기절을 먼저 받고 그다음 피해를 받는다(오벨리스크: **타격 때의** 주인 공격력 × `atk_scale` 마법 피해; 전술 장비는 기절만 — 프리팹의 공격 배율이 0). 그 한 프레임 안에 소환물이 떠나면 폭발은 없다. 피해는 소환물이 준다(능력의 주인이 소환물 — 공격력만 주인 것). 전에는 등장한 틱에 피해를 먼저 주고 기절을 걸었고, 비즈왁스 S2가 세우는 오벨리스크는 비즈왁스의 키트가 직접 터뜨려 피해를 비즈왁스가 준 것으로 세고 공중 적도 맞혔다(위 「소환물이 나타날 때의 피해·기절」은 지상 적만).
    - 전술 장비는 실제 매치에서는 나오지 않는다(로즈몬티스가 두 시즌 모두 S2 고정 기물) — S3 구성은 구성 변형 시험·golden(roster-047)에서만 돈다.
    - 구현: `content/tokens.js appearStrike` 한 곳(오벨리스크·전술 장비의 소환물 키트와 `kits/ops/op-beewax.js` — 비즈왁스 S2는 제 키트로 오벨리스크를 세우고 같은 함수를 부른다; 시각은 `unit.skill.castTiming().strike`와 한 프레임 가운데 큰 쪽, 대상은 선택 가능한 지상 적). golden: roster-047(로즈몬티스 S3 구성 — 전술 장비의 기절이 1틱 늦고 S3 능력 시간이 0)과 그 판의 전투 이펙트 사건; 비즈왁스 S2가 오벨리스크를 적 곁에 세우는 판은 golden에 없어 다른 판은 그대로다. 재발 방지: `test/content/tokens_devices.test.js` 「沙之碑: appears with owner ATK × atk_scale arts + stun」(등장 틱에는 아무 일 없음, 기록의 시간 0), 「迷迭香的战术装备: stuns around on appear」, `test/content/kits_t4.test.js` 「蜜蜡 S2: obelisk on a melee tile in range」(실제 키트 길: 한 프레임 뒤, 오벨리스크가 줌).
  - 왕(`char_2027_wang`)의 바둑돌(`token_10064_wang_stone1`) 발동 `sktok_wang_1`~`3`(2026-12-25, 공식 클라에서 확인 — 세 스킬 프리팹, `SelectorTriggerWithCertainCondition.Search`·`AdvancedSelectorBaseOnOwnerTile.OnPostFilter`·`AsyncUtil.WaitForFixedSeconds`): 자동(AUTO) `CastSkill`(`_switchToState` 0, 등장 상태에서도 시전, SP 소모 0)이라 프리팹의 트리거만으로 켜진다.
    - 트리거는 놓인 때부터 3틱마다 찾고, 무장 버프 `wang_stone_triggered`(이어진 뒤 30프레임)를 지녀야 켠다. 대상은 `_postFilter` 4(도발 → 목표에 가까운 순)의 첫째 — S1·S2는 제 칸에 뿌리 칸이 있는 적, S3은 `x-1`에 닿는 적. 전에는 매 틱 봤고 먼저 나온 적을 골랐다. 선택자의 `_abnormalFlag`·`_excludeAbnormalFlag`는 그것을 쓰는 스위치가 꺼져 있어 뜻이 없다 — 은신·선택 불가만 거르는 키트의 규칙 그대로다.
    - **터짐은 시전 한 프레임 뒤, S2는 두 프레임 뒤다**: 클립 없는 능력도 주문 전에 한 프레임은 기다린다(위 「주문은 시전 한 프레임 뒤부터」). S2의 능력은 주문에서 방향 능력(`ExplodeRow`·`ExplodeCol`·`ExplodeCross`)을 시전하고 그 능력이 대상을 그때 고른 뒤 한 프레임을 또 기다린다. S1은 트리거의 대상 하나, S3은 시전 때 범위에 있던 적을 때린다. 피해량은 타격 때의 왕 공격력이다. 전에는 찾은 그 틱에 터졌다.
    - 돌이 떠나는 것(`ON_SPELL_END`의 `Withdraw`)은 타격과 같은 프레임이다. S1은 대상 없음을 허용하지 않아, 그 한 프레임 사이 대상이 쓰러지면 능력이 거기서 끝나고 돌은 남아 다음 찾기에 다시 켜진다.
    - 跟子는 투사체라 이 트리거가 없다(제 `_interval` 0.1초, 「투사체가 닿고 멈추는 때」). 구현: `op-wang.js placedTick`(`skill.trigSearch`·`trigTarget`)·`aim`·`burst`. 재발 방지: `test/local-patch-diy-wang.test.js` 「a placed stone is cast by its skill prefab's trigger」·「a placed S1 stone takes the first of its trigger's order」.
  - 구현: `tools/local-extract/skill_cast.py`(소환물 스킬도 읽음), `tools/build-data.mjs tokenVariant`, `op-wisdel.js wisdelWard`. 재발 방지: `test/local-patch-diy-wisdel.test.js` 「a shadow's skill ability holds its SP」, `test/content/op_ironmn.test.js` 「铁钳号·原型机's skill ability holds its SP」.
- **지속형으로 적은 스킬**(2026-12-24 뒤쪽, 공식 클라에서 확인 — 스킬 프리팹 27개의 뿌리 능력과 스킬 클래스): 거꾸로, 키트가 지속형·탄약형으로 적었는데 시전 기록의 능력(`cast.time`)이 동작 능력인 스킬 27가지는 켜진 동안 내내 멈추는 것이 공식과 같다. 시전 기록의 능력은 「클립을 가진 첫 능력」이지 뿌리 능력이 아니고, 스킬의 「효과 중」은 뿌리가 정한다. 진행 훅(`SkillProgressHooker`)을 가진 프리팹은 없다.
  - 뿌리가 지속 능력(`ActiveBuffAbility`: 시전 중이거나 버프 수명이 남은 동안): 니어 더 래디언트 나이트 S3, 클로저 S1, 시즈 더 워크라이 S3, 팬텀 더 크림슨 솔리테어 S3, 벨로네(`skchr_demetr_3`) S3, 티티(`skchr_titi_2`) S2(버프 수명이 한정), 위셔델 S3(버프 수명이 무한 — 탄약을 다 쓸 때까지). 기록의 동작 능력은 그 버프가 부르는 자식이다.
  - 뿌리가 차례 묶음(`AbilitySequenceGroup`: 쿨다운이 남았거나 자식 하나가 효과 중)이고 자식에 지속 능력이 있는 것: 벤델라 S2(`skchr_vendla_2`), 카제마루 S2(`kazema_2`), 비즈왁스 S2(`beewax_2`), 글래디아 S3(`glady_3`), 텍사스 디 오메르토사 S3(`texas2_3`), 울피아누스 S3(`ulpia_3`), 아미야(메딕 `char_1037_amiya3`) S2(`amiya3_2`), Mon3tr S3(`monstr_3`), 유넥티스 S3(`zumama_3`), 리드 더 플레임 섀도우 S2(`reed2_2`)(수명 한정), 엑시아 더 뉴 커버넌트 S2(`angel2_2`)·왕 S3(`wang_3`)(수명 무한 — 탄약형). 위 S3(`skchr_yu_3`)의 자식 `Aura`는 `ActiveAbilityWrapper`(시전 중이거나 쿨다운 `duration`이 남은 동안)다.
  - 뿌리나 묶음의 자식이 지속 내내 시전하는 동작 능력(채널·여러 번 치기 — 시전 중이 곧 켜진 동안): Miss.Christine S2(`skchr_christ_2`)·네크라스 S2(`necras_2`)(능력 시간이 블랙보드 `duration`), 이프리트 S3(`ifrit_3`), 지마 더 레이징 타이드 S3(`headb2_3`), 아이린 S3(`irene_3`), 데겐블레허 S3(`blkkgt_3`), 그리고 첸 더 던스트릭(`char_1050_chen3`) S2 — 스킬 클래스 `Chen3S2CastSkill`이 `get_isAffecting`을 덮어, 베기가 끝난 뒤 다시 배치된 6초(`RespawnBuff` 능력이 효과 중)도 「효과 중」이다. `UlpiaS3CastSkill`·`DemetrS3CastSkill`도 덮는다(【이동】으로 다시 태어나는 중이면 참).
  - **끝 클립 동안에도 멈춘다**(고침): 지속시간이 끝난 뒤 묶음의 마지막 능력이나 능력 자신의 끝 클립이 Skill 상태로 이어지는 스킬 — 데겐블레허(`char_4116_blkkgt`) S3의 `EndAttack`(`Skill_3_End`), 글래디아(`char_474_glady`) S3의 끝 `FinalAttack`, 네크라스(`char_450_necras`) S2의 끝 클립 — 은 그 능력이 아직 시전 중이라 Skill 상태가 끝날 때까지 SP 회복·강제가 아닌 지급이 없다(기절·빙결로 끊기면 거기서 풀린다). 전에는 지속시간이 끝나자마자 회복했다. 구현: `server/sim/skills.js end`가 끝 클립의 Skill 상태로 들어갈 때 `_castHeld`를 건다. 울피아누스·Mon3tr S3의 【귀환】(`RespawnEnd`)은 스킬 능력이 아니라 버프가 부르는 덤 능력이라 멈추지 않는다.
  - golden: 데겐블레허·글래디아·네크라스가 있는 판(roster 4·bonds 4·fields 9·matches 3·diy 2·act3-roster 3·act3-bonds 1)과 전투 이펙트 사건 6개 전투가 움직였다.
  - 재발 방지: `test/sim/instant-cast.test.js` 「a timed skill holds the SP through the closing clip of its sequence group too」.
- golden: 전투·매치 시나리오가 넓게 움직였다(즉시형 스킬을 쓰는 오퍼레이터가 있는 판 모두). SP 지급과 독행의 다시 받기로 roster·bonds·fields·matches·diy·act3-roster·act3-bonds·act3-matches와 전투 이펙트 사건 10개 전투가 한 번 더 움직였다. 와파린의 무작위 아군 고르기로 와파린이 있는 판(roster 3·bonds 2·fields 3·matches 1·act3-roster 4·act3-bonds 3·act3-matches 1)과 전투 이펙트 사건 6개 전투가 움직였다(그레이 더 라이트닝베어러의 환급·지마 더 레이징 타이드의 고지대 SP로는 움직인 판이 없다).
- 재발 방지: `test/sim/instant-cast.test.js` 「the SP recovery stops while the skill ability is cast」.

## 스킬의 시작을 알리는 훅 셋 (2026-12-24)

- **규칙**(공식 클라에서 확인): 스킬이 시작될 때 버프가 듣는 사건은 둘이다. **ON_SKILL_START**는 스킬 능력의 시전이 시작될 때(`BasicSkill.AssignData`가 능력의 `onCastStart`에 `OnSkillStart`를 걺 → `Character.OnSkillStart` → `BuffContainer.OnSkillStart`), **ON_SKILL_CAST_SUCCEED**는 시전이 성공해 SP를 쓴 바로 뒤(`BasicSkill.Cast` → `OnCastSucceed` → `Character.OnSkillCastSucceed` → `BuffContainer.OnSkillCastSucceed`)다. 능력을 바로 시전하는 스킬은 같은 틱에 START 다음 CAST_SUCCEED이고, 다음 공격으로 나가는 스킬(`NextAttackOrCombatSkill`·`ReplacementSkill`)은 SP를 쓸 때 CAST_SUCCEED, 그 공격의 휘두름이 시작될 때 START다.
- **구현**: 훅 `skillCast` = ON_SKILL_START(`server/sim/skills.js _castStarts`), 훅 `skillSucceed` = ON_SKILL_CAST_SUCCEED(`_castSucceeds`), 훅 `skillStart`는 공식 사건이 아니라 엔진의 「스킬 효과가 시작됨」(키트 `onStart` 뒤 — 대체 시전은 타격 때)이다. 버프 사건을 옮긴 효과는 그 버프 템플릿의 `eventToActions` 키에 맞는 훅을 듣는다. 2026-12-24까지는 모두 `skillStart`를 들어, 다음 공격으로 나가는 스킬에서 START 효과가 SP를 쓴 순간(`spec.attack` 키트)이나 타격 뒤(대체 시전)에 돌았다 — 염국 단검(`act1vautochess_acarm024_buff`)의 공격력이 그 스킬의 타격에 안 걸렸다.
- **옮긴 곳** — `skillCast`(ON_SKILL_START): 장비 `act3autochess_equip_acarm153`·`acarm152`(스킬 동안 두 배 `is_double` — 전에는 `skill.active`만 보아 SP를 쓰고 공격을 기다리는 동안에도 두 배였다)·`acarm154`·`acarm145`·`acarm137`, `act1autochess_acarm103_buff`의 짝 SP, `act1vautochess_acarm024_buff`; 맹약 `act3autochess_bond_eff_sargon_power`(사르곤 6의 流沙), `act1autochess_bond_eff_raid`(기습); 키트 `leizi2_t_1[atk_up]`·`leizi2_s_1[ready]`·`headb2_skill_judge`·`acpion_t_1`·`tocka_s2[trigger]`·`tocka_s3[trigger]`·`reckpr_t_1[listener]`·`snhunt_r[trigger_attack]`·`mantra_s_3[ally]`·`whitw2_e[attack_speed_up_after_skill]`. `skillSucceed`(ON_SKILL_CAST_SUCCEED): 장비 `act2autochess_equip_acarm119_global_buff`·`act3autochess_equip_acarm148_global_buff`, 적 장비 `enemy_vtmstr_equip_B_disarm[char]`, 주둔 `act1autochess_gar_event_useskill`, 맹약 `act1autochess_bond_eff_sargon`·`act2autochess_bond_eff_sargon[share]`·`act3autochess_bond_eff_kazimierz_power`·`act3autochess_bond_eff_victoria_power`, 키트 `swire2_t_1`.
- **능력을 하나씩 세는 셋**(ON_ABILITY_START의 `act3autochess_equip_acarm151_global_buff`; ON_ABILITY_SPELL_ON과 표식을 쓰는 광조의 아군 쪽 `rampageAlly`와 임계 유물 액체 비료 — 둘은 `server/sim/damage.js onAttackOrSkill`)은 `skillCast` 한 번 + 그 시전의 휘두름이 아닌 `attack`으로 센다(능력 하나에 한 번).
- `skillStart`에 남은 것은 공식 스킬 사건을 옮긴 것이 아닌 것뿐이다(탄약 스킬의 탄 수, 키트 자신의 상태·표시, 직군 특성의 스킬 중 상태) — 목록과 이유는 아래 시험의 `STAYS`.
- **등장할 때 시전되는 스킬**(공식 클라에서 확인): `AppearSkill.OnBorn`은 `_castOnLocate`가 꺼져 있으면 `UseSkill`을 부르고, `UseSkill`은 `_switchToState`가 꺼져 있으면 `BasicSkill.Cast`를 그대로 거친다(`IsAvailable`은 `OnInit`이 켠 `m_available` → `DoCast`가 능력을 `CastDirectly`로 시전하고 `m_available`을 끔 → `OnCastSucceed`). `AbilityStandard.CastDirectly`는 `Ability.StartCastingInternal`에서 곧바로 `OnCastStart`를 부르므로 차례는 바로 시전하는 스킬과 같이 START 다음 CAST_SUCCEED다. 스와이어 디 엘리건트 위트(`char_1033_swire2`) S1·S2의 스킬 프리팹은 두 깃발이 모두 꺼진 `AppearSkill`이라, 우리 `spec.affecting` 패시브(`_startPassive`)는 배치 때 `skillCast` → 키트 `onStart` → `skillSucceed`를 낸다(2026-12-24까지는 `skillCast`만 — 그 배치에 사르곤·카시미어 6·빅토리아 6 맹약, 주둔 `act1autochess_gar_event_useskill`, 장비 `acarm119`·`acarm148`이 돌지 않았다). 그 재능 `swire2_t_1`(ON_SKILL_CAST_SUCCEED: SP를 비우고 금화 1)의 배치 때 금화는 키트가 `deploy` 훅에서 금화를 0으로 되돌린 뒤 주므로(`skillSucceed`는 그 훅보다 먼저 난다) 키트의 `skillSucceed` 듣는 곳은 패시브를 뺀다 — 결과는 같은 금화 1. `PassiveSkill`(`affecting` 없는 패시브)은 시전이 없어 둘 다 내지 않는다. golden은 그대로였다.
- golden: 다음 공격으로 나가는 스킬을 쓰는 오퍼레이터가 위 효과를 가진 전투·매치 시나리오와 규정 시나리오가 움직였다.
- 재발 방지: `test/sim/skill-event-hooks.test.js`(세 훅의 때, 염국 단검 + 시(`char_2015_dusk`) S1, `skillStart`를 듣는 곳의 전수 목록 `STAYS`).

## 규정 전략 (2026-11-11)

규정(`act3autochess`)의 전략 61개는 시즌 전용 `data/seasons/act3autochess/bands.json`으로 돈다. 처리기는 지난 시즌처럼 버프 키로 고른다(`content/bands/meta.js`·`bands/battle.js`). `node tools/season-coverage.mjs act3autochess`의 `bands` 줄이 키마다 처리 여부를 보여 준다(액티브 지령 말고는 모두 ok — 2026-11-12).

- **표의 새 모양**(`tools/build-data.mjs bandSeasonFields`): `bandType`(`GENERAL`·`BONDRELEVANT`), `relateBondIds`(표 `relateBondList`), `masterVictorCount`·`offseasonPriority`(판에는 안 씀), `skills` — 전략의 지령(指令) 단계를 `effectId`부터 잠금 해제 순서로: 스킬 종류(`PASSIVE`·`ACTIVE`·`NONE` = 잠김), 비용, `avail`(`ROUND_RESET`·`COOLDOWN`·`ALL_LIMIT`·`DEFAULT` + 횟수), 액티브의 대상(`target`), 그 단계 효과의 버프, `next`(다음 단계로 가는 조건 `unlockType` + 값, 마지막 단계는 null). 근거: 규정 표 `skillInfoDataDict` 74줄이 모두 어느 전략의 한 단계다. 지난 시즌 기록에는 이 필드가 없다(전과 같음).
- **맹약 전략**(`BONDRELEVANT` 17개): 문구가 맹약을 「【…】」로 써서 지난 시즌의 「<…>」 읽기(`shared/bandBonds.js`)가 못 잡던 넷(글래디아·쉐라·피구리노·쏜즈 더 로드스타)까지 표의 `relateBondList`를 `bondIds`에 넣는다 — 모드가 그 맹약을 끄면 전략 선택 화면에 本局禁用 안내가 뜨고 AI가 고르지 않는다. 선택 화면에 맹약 전략이 드는 조건은 지난 시즌과 같게 둔다(늘 나오고, 꺼진 맹약이면 안내만) [추정·화면: 규정 전략 선택에서 맹약 전략이 숨거나 회색이 되는지 공식 화면 미확인 — PRTS 규정 문서에도 없음(2026-11-11 확인)].
- **지령 단계**(`bands/meta.js bandStageIndex`): 플레이어의 현재 단계(카운터 `band:stage`, `skills`의 번호)의 효과만 돈다. 다음 단계 조건은 라운드(`band_skill_load_by_round`), 조달 센터 레벨(`…_by_shop_lv`), 그 판에 쓴 자금(`…_by_coin_cost`, 모든 지출 — `stats.gold`), 맹약의 활성 인원(`…_by_bond_act_count`, 「【伊比利亚】盟约激活人数达到4」). 그 전략의 준비 훅마다 먼저 조건을 보고 넘기므로 조건이 선 뒤 첫 훅(레벨 업·지출·라운드 시작·맹약 변화)에서 넘어가고 되돌아가지 않는다 [추정·화면: 공식 지령 칸이 단계를 바꾸는 순간 미확인]. 전투는 플레이어가 이른 단계의 버프를 돈다(전투 입력 `bandStage` — 0이면 안 실음, `bands/battle.js bandBattleBuffs`). 지금 전투 몫이 있는 패시브 단계는 모두 한 단계라 판은 그대로다.
- **와파린 집중 케어(`band_takecare`)**: 1·2·3단계(조달 센터 3·5레벨)에 +1·+2·+3층. 문구 「所属的**已激活**盟约层数」대로 활성 맹약만 받는다(지난 시즌 「所属盟约层数」는 활성 무관 — 단계 문구로 가름).
- **해럴드 인재 랜덤박스의 단계**(`band_harold`, `gain_bond_char_per_round`; 2026-11-18, 플레이 제보): 규정 문구 「（等阶不高于当前调度中心）」대로 빅토리아(`victoriaShip`) 오퍼레이터는 조달 센터 레벨 이하에서만 뽑는다. 그 단계 이하가 풀에 없으면 그 라운드는 주지 않는다 [추정·서버: 후보가 없을 때 공식 서버가 무엇을 하는지는 서버 규칙]. 빅토리아가 결장인 판에서는 다른 핵심 맹약이 살아 있는 빅토리아 오퍼레이터만 풀에 남는다 — 해럴드(`chess_char_2_10`, 쉐라그)와 블레이즈 디 이그나이팅 스파크(`chess_char_6_02`, 6단계, 염국). 쉐라그도 결장이면 블레이즈만 남는데, 전에는 원본에서 온 대체 뽑기(레벨 이하가 없으면 아무 단계)로 4라운드에 6단계 블레이즈가 나왔다. 맹약 시즌 문구에는 단계가 없지만(EN·KR·JP·TW 표 모두) 같은 규칙을 쓴다 — 레벨 이하만, 없으면 주지 않음 [추정·서버: 관리자 결정 2026-11-18, 잠정 — 지급은 서버가 하고 공식 클라에는 이 효과를 처리하는 곳이 없어 클라로는 가릴 수 없음; 공식 판 영상이 있으면 다시 본다]. 대체 뽑기는 지움(`bands/meta.js rollBond`). 재발 방지: `test/content/bands_act3.test.js`(「哈洛德 规程」), 지난 시즌은 `test/content/bands.test.js`(「哈洛德 盟约」).
- **새 패시브**: 오다 전력 주조(`prep_start_random_equip_in_round`) — 3·6·9·12·14라운드 휴식 기간에 들어갈 때 조달 센터 레벨과 **같은** 티어의 상점 장비 하나. 리프레사 이중주(`promote_char_extra_award`) — 그 라운드 첫 승급(3장 합성)에 승급 보상 하나 더(효과로 정예가 되는 승화·박사 투영은 승급이 아니라 보상도 횟수도 없음 [추정·화면]). 나란투야 모래톱의 악몽(`gain_bond_cnt_shop_up_discount`) — [사르곤] 오퍼레이터를 얻을 때마다(구매·지급·합성 정예, 획득 한 번에 하나) 세고 3이 되면 지금 레벨의 레벨 업 비용 −3(0 밑으로 안 감), 레벨마다 한 번 — 이미 할인한 레벨에서 센 수는 다음 레벨로 넘어가 레벨 업 직후 적용 [추정·화면: 「{@tag}」 진행 표시 미확인]. 락락 자체 제작(`buy_bond_char_cnt_gain_equip`) — 판 전체에서 [빅토리아] 구매 3번째마다 티어 ≤ 조달 센터 레벨 장비 하나. 피구리노 맞춤 재단(`n_round_refresh_cnt_gain_coin`) — 라운드 첫 수동 갱신(무료 갱신 포함) 직후 자금 +1. 첸 장점 활용의 둘째 버프(`attr_common_global_buff`, `filter_autochess_golden`) — 정예 오퍼레이터 공격력 +16 %(직접 곱연산)·공격 속도 +16.
- **키아베 집단 행동**(`band_bond`, `refresh_shop_count_gain_coin_bond_char_chess`): 규정 문구는 「**每回合内**主动刷新4次调度中心后」 — 그 라운드의 수동 갱신만 세고, 다음 라운드에는 0부터 다시 센다(라운드에 한 번). 맹약의 「主动刷新6次调度中心后」는 판 전체에서 센다. 두 시즌의 키와 필드가 같아 단계 문구로 가른다(`bands/progress.js chiavePerRound`, 지령 칸의 진행 x/4도 같은 수 — 그 라운드의 1명을 받은 뒤에는 라운드가 끝날 때까지 4/4로 둔다(관리자 결정 2026-12-27) [추정·화면: 공식 표시 미확인]). 전에는 규정도 판 전체로 세어 지난 라운드의 갱신이 이어졌다. 시험: `test/local-patch.test.js` 「갱신 버튼 강조」.
- **이름만 바뀐 키**: 무에나 `buy_bond_char_gain_coin`, 시우루스 `round_buy_bond_char_price`(`n` = 라운드에 싸게 사는 횟수 1), 샤마르 `sell_char_swap_shop_char`(전략 ID도 `band_substitute`), 페페 `shop_up_bond_refresh_once`는 지난 시즌 처리기 그대로(문구가 「被动效果」 말고 같음).
- **맹약 방향 바꾸기**(`auto_chess_effect_replace`, `content/bonds/dispatch.js swapBondRecord`): 전략 8개의 모든 단계에 `{ 맹약 효과: 다른 방향 }`이 있다 — 나란투야 사르곤 `_2` → 지난 시즌 방향, 쉐라 쉐라그 `_2` → 지난 시즌, 피구리노 시라쿠사·플레임테일 카시미어·왕 염국도 지난 시즌 방향으로, 락락 빅토리아 → `_2`, 글래디아 에기르 → `_2`. 어느 문구에도 없으니 전략을 든 것만으로 첫 라운드부터 걸린다고 본다. 그 플레이어의 전투는 다른 방향 효과의 전투 템플릿(그 기록의 수치; 지난 시즌 코드, 락락·글래디아의 `_2`는 규정 고유 템플릿 — 「규정 맹약」의 「빅토리아·에기르」)을 돈다 — 플레임테일이면 정비 구역 교대 후보도 싣지 않는다(`player/round.js`). 맹약의 준비 템플릿(층 보상)은 시즌 기록 것 그대로 [추정·서버: 층 보상은 서버 쪽이고, 지난 시즌 방향 쉐라그 효과 기록에는 보상 버프가 없지만 그 문구는 「每叠加100层获得1件谢拉格不融冰」]. 전투 템플릿이 없는 방향으로는 바꾸지 않는다 — 시즌 방향 그대로이고 커버리지 줄은 partial(2026-11-12부터 해당 없음: 빅토리아·에기르 `_2`도 씀).
- **왕(望) — 염의 가호 수**(2026-11-15, 플레이 제보 「왕 전략 선택 후 염국 1단계만 켜졌는데 염의 가호가 2마리」): 왕(`band_yan2`)이 바꾼 지난 시즌 방향 염국(`bondeffect_yan`)은 문구대로 6명에 '염의 가호'(`enemy_9012_acloon`) 하나, 9명에 둘(공격력 ×1.5, 받는 피해 ×0.1)이다. 규정 표의 그 효과는 소환 인원(`power_bond_char_cnt` 6·`ex_bond_char_cnt` 9)과 9명 수치를 하위 버프 `act1autochess_bond_eff_yan[spawn]`에 따로 둔다(지난 시즌 표는 한 버프). 설치기가 템플릿의 첫 버프만 읽어 인원 조건이 비었고, 3명부터 9명 단계로 둘이 나왔다(9명 배율도 빠짐). 하위 키 `[…]`는 부모 템플릿 것이므로 `bonds/shared.js templateBb`가 템플릿의 하위 키 버프까지 합쳐 읽는다 — 두 시즌의 맹약·효과 기록 중 여러 버프로 나뉜 전투 템플릿은 이것 말고 모두 이미 기록 전체를 읽음(2026-11-15 전수 확인), golden 변화 없음. 재발 방지: 원인 제거 — `templateBb`가 하위 키 버프를 읽음(`test/content/band-yan2-yanyou.test.js`가 3·6·9명 수를 봄).
- **액티브 지령 사용**(`g.bandSkill`, `server/match/match/bandSkill.js`): 지금 단계가 `ACTIVE`일 때 그 단계의 대상 하나로 쓴다 — 대상 없음(`NO_TARGET`, 「点击使用」), 내 오퍼레이터(`COMMON_CHESS` `CHAR` → `uid`, 전장 위·정비 구역 기물 — 공식 드래그 안내 「请指向战场或整备区的干员」(공식 화면으로 확인; 2026-11-08 관리자 잠정 결정과 같음)), 상점 칸(`SHOP_SLOT` `CHAR`·`EQUIP` → `slot`, 팔리지 않은 그 종류 칸), 내 전장의 칸(`MAP_TILE` → `row`·`col`, 보드 좌표: `PASSABLE`은 전장 표의 `groundPassable` 칸 중 적의 붉은·푸른 문(`tile_start`·`tile_end`)이 아닌 칸 — 공식 녹화에서 님프 「溃心领域」가 문 칸을 못 고름(upstream PR #951, 녹화는 그 PR이 가리킨 upstream PR #940 댓글), `PASSABLE_AND_BUILDABLE`은 거기에 `buildable`이 있고 기물이 없는 칸 — 관리자의 잠정 「지상 타일」(2026-11-08)). 단계가 묻지 않는 대상 필드는 거절. 쓰기 전에 단계를 먼저 올린다(`bandStageIndex`) — 잠긴 단계(`NONE`)는 거절. 비용은 `cost` + 카운터 `band:skill:cost`(비용 키 `skill_cost_*`가 쓸 자리), 효과가 선 뒤에 내고 지출로 센다(`onSpend` — 「最佳品味」(`band_rich`)처럼 쓴 자금으로 오르는 단계에 듦). 횟수: `ROUND_RESET` N은 라운드마다 N번, `ALL_LIMIT` N은 판에 N번, `COOLDOWN` N은 쓴 라운드 r에서 r + N 라운드에 다시 씀(처리기가 바꿀 수 있음 — 사모펀드 `band_fund` 「冷却回合数等同于获得资金」), `DEFAULT`는 제한 없음. `unusableAtSpecialRecruit` 단계는 보상 고르기가 상점 줄을 차지한 동안 거절(공식 클라에서 확인된 `isSpecialRecruit` — 같은 표시가 갱신·동결을 막는다). 효과는 그 전략 단계 처리기의 훅 `onBandSkill`(거절이면 바꾸기 전에 `ev.error`, 해냈으면 `ev.handled`), 쓴 뒤 `onBandSkillUsed`. 처리기가 없는 지령은 아무것도 바꾸지 않고 거절된다 — 지령 31개 모두 처리기가 있다(2026-11-12). 들어간 효과: 저스틴(`band_fund`) 「私募基金」(사모펀드, `skill_gain_gold_cd_by_gold {mingold 1, maxgold 6}`) — 쓰면 자금 1–6을 곧바로 얻고 얻은 만큼 라운드 쿨 [추정·서버: 1–6 고르게 굴림]. 클릭 지령 나머지(`content/bands/meta.js`, 2026-11-11):
  - **상점 오퍼레이터 가져오기**: 스와이어 디 엘리건트 위트(`band_rich`) 「最佳品味」(`skill_take_shop_char`)는 상점 오퍼레이터 카드 `count`장(1단계 1·2단계 2)을 무작위로, 바이슨(`band_closeout`) 「打包速递」(`skill_gain_all_shop_char`)는 상점 오퍼레이터 카드 전부를 공짜로 얻는다. 가져온 칸은 빈다(마츠키리 `band_makiri`와 같게). 보이는 카드라 구매처럼 남은 사본이 없어도 가져온다.
  - **맹약 오퍼레이터**(`skill_gain_bond_char`): 플레임테일(`band_kazimier`)·글래디아(`band_egir`)·`band_lethania`·지마 더 레이징 타이드(`band_ursus`) — 그 맹약 오퍼레이터 `count`명, 조달 센터 레벨 이하에서 공용 풀로(사본 가중, 상점과 같게).
  - **비용 키**(카운터 `band:skill:cost`, 비용은 0 밑으로 안 내려감): `skill_cost_round_grow_reset_on_use`(바이슨·플레임테일) 휴식 기간 끝마다 −`delta`, 쓰면 표의 비용으로. `skill_cost_grow_per_use`(`band_lethania`) 쓸 때마다 영구 +`count`. `skill_cost_reduce_on_buy_bond`(지마 더 레이징 타이드) 상점에서 우르수스 오퍼레이터를 살 때마다 −1(선물·지령으로 얻은 것은 구매가 아님), 쓰면 표의 비용으로.
  - **장비 할인**: `band_price` 「内部货源」(`skill_next_equip_buy_discount`) — 다음에 사는 장비 하나의 값 −1(0까지). 쓰지 않은 할인은 다음 라운드에도 남고, 여러 번 쓰면 장비 여러 개로 쌓인다 [추정·CN: 문구는 「下一件」뿐].
  - **새로 고침 셋**: `band_support` 「人才锁定」(`skill_refresh_shop_high_tier`)은 맨 오른쪽 오퍼레이터 칸 `count`장을 조달 센터 레벨 + `lv_up`(최대 6)단계로 다시 뽑고(관리자 결정 2026-11-22 — 기적 보장 카드는 그 왼쪽), 두요야(`band_yan`) 「广交豪杰」(인재 교류, `skill_refresh_shop_bond_char`)는 염국 오퍼레이터를 1장 이상(조달 센터 레벨 이하, 풀에 있을 때 — 지난 시즌 두요야 패시브와 같은 규칙), `band_high` 「专享情报」(`skill_refresh_shop_board_char`)는 오퍼레이터 카드를 모두 전장 위 오퍼레이터로(사본이 남는 동안) [추정·CN: 단계 제한 없음 — 문구는 배치한 오퍼레이터만 말함]. 셋 다 값 없는 수동 새로 고침이다(`PlayerState.effectRefresh`: 동결이 풀리고, 새로 고침 횟수와 `onRefresh`로 센다; 정한 카드는 `onRefresh` 전에 써 넣음) [추정·CN: 지령의 새로 고침이 특질·전략이 세는 「主动刷新」인지].
  - 메커니스트(`band_equipment`) 「精巧设计」(`skill_change_shop_equip`): 상점의 첫 장비 칸(팔렸어도)을 상점 뽑기의 다른 장비로 [추정·CN: 장비 칸이 둘일 때 어느 칸인지].
  - 산크타 믹사파라토(`band_protect`) 「献身护卫」(`skill_drop_hp_to_low_gain_coin`): 내 목표 HP를 가장 낮은 다른 플레이어의 것과 같게 내리고 잃은 만큼 자금(최대 `max_count` 10)을 얻으며, 그 휴식 기간 끝에 그 플레이어가 내가 잃은 만큼 회복한다. 더 낮은 플레이어가 없을 때, 동맹이 목표 HP 하나를 함께 쓰는 동안(최종 공세, 커스텀 「共享」)은 거절 [추정·CN: 「等额」 = 잃은 목표 HP(자금 상한이 아님), 동률이면 앞 자리]. 커스텀 「所有回合共享目标生命值」 판(연합)에서는 이 전략을 전략 선택에 내지 않는다(관리자 결정 2026-11-21): 공유는 전략 선택 직후 시작되고 지령은 4라운드에 풀리므로 판 내내 거절만 되는 빈 전략이었다(지령 버튼은 쓸 수 있게 보이고 누르면 「无效的目标」만 떴다). 자기 목표 HP를 쓰는 지령 효과 목록 `shared/ruleset.js OWN_LP_BAND_SKILLS`를 단계 버프에 가진 전략을 `lpSharedBandOff`가 고르고, 서버 `GameData.bandAllowed`(전략 선택·AI·지령 바꾸기 후보)와 화면 `allowedBands`가 둘 다 그것을 묻는다. 재발 방지: `test/match/custom-lpshared-band.test.js`.
  - **드래그 지령 — 정비 쪽**(「拖拽使用」, `content/bands/meta.js`, 2026-11-11): 내 오퍼레이터(전장 위·정비 구역)나 상점 오퍼레이터 카드 하나에 쓴다.
    - 왕(`band_yan2`) 「黑白相易」(`skill_remove_gain_bond_char` `in_shop 0`, 비용 1): 그 오퍼레이터를 없애고(판매 아님 — 자금·`onSold` 없음, 장비는 정비 구역으로, 사본은 풀로) 그 단계 이하 염국 오퍼레이터 하나를 얻는다(사본 가중, 정예는 자기 단계). 쏜즈 더 로드스타(`band_iberia`) 「出航时刻」(`in_shop 1`): 상점 카드를 그 카드 단계 이하 이베리아 오퍼레이터로 바꾼다. 동결된 카드였으면 바뀐 카드는 동결이 풀린다(관리자 결정 2026-11-20, 아래 「纸片替身」과 같게; 전에는 동결 유지).
    - 카제마루(`band_transfer`) 「纸片替身」(`skill_transform_char_same_tier`): 상점 카드를 같은 단계의 다른 오퍼레이터로(그 단계에 다른 오퍼레이터가 풀에 없으면 거절). 동결된 카드였으면 바뀐 카드는 동결이 풀리고 다른 동결 카드는 그대로다(공식 화면, 관리자 제보 2026-11-20; 전에는 `setShopSlot`의 「바뀐 칸은 동결을 이어받음」 — 페페·두야오예 특수 갱신의 규칙 — 을 따라 동결 유지). 시험 `test/content/band_skill_drag_act3.test.js`.
    - `band_jenga` 「条文修正」(`skill_act_bond_grow_garr_cnt`, 4라운드에 열림): 그 오퍼레이터가 세는 맹약(자기 맹약 + 장비가 주는 맹약) 중 활성인 것마다 `initial_count` 9층. 활성 맹약이 없으면 거절 [추정·CN: `delta_count`·`n`·`max_count`는 앞선 사용 `n`번마다 +`delta_count`, 최대 `max_count`로 읽음 — 표 값(0·1·9)으로는 늘 9].
    - `band_prepfin` 「强制休整」(`skill_garr_event_extra_exec`): 이번 휴식 기간 끝에 그 오퍼레이터의 `<休整期结束时>` 특질(`SERVER_PREP_FIN`)이 `count`번 더 돈다. 그 자리에서 돌 특질이 없으면 거절(전장 위에서만 도는 특질 `character_target_inboard`를 가진 정비 구역 기물) [추정·CN: 더 도는 차례는 전략 차례 — 디스패치 순서 band → 맹약 → 특질이라 특질 자신의 차례보다 먼저; 휴식 기간 끝 전에 팔리거나 합쳐지면 사라짐].
    - 스즈란(`band_gain`) 「御守之力」(수호의 힘, `skill_trigger_garr_event`): 그 오퍼레이터의 `<获得时>` 특질(`SERVER_GAIN`)을 지금 돌린다(`ctx.triggerGarrisons`, 투자자의 배수도 그대로). 없으면 거절.
    - 시(`band_copy`) 「幻画为真」(`skill_copy_char_with_equip`, 판에 1번): 그 오퍼레이터의 사본(정예면 정예, 재고를 넘어서도)을 다른 획득처럼 얻고, 장비마다 사본을 얻어 장착 효과 없이 끼운다 — 지난 시즌 복제 장치(`trap_copy_front_char`)와 같은 규칙 [추정·CN: 장비 사본도 공용 장비 재고를 씀; 합칠 수 있는 장비는 원래 것과 만나 다른 획득처럼 진급 장비가 되고 사본이 그것을 낀다].
    - 뮤엘시스(`band_upgrade`) 「至纯凝结」(순수한 결정, `skill_upgrade_char`, 판에 1번): 그 자리에서 정예로(`PlayerState.promote`, 승화처럼 — 합치기가 아니라 진급 보상 고르기 없음). 정예는 거절 [추정·CN: 이 「晋升」에 합치기 보상이 붙는지].
    - `band_sell` 「东之极道」(`skill_sell_char_bond_layer`): 판매 의도처럼 판다(판매가·`onSold`), 그 뒤 활성인 맹약마다 그 오퍼레이터 단계만큼 층 [추정·CN: 판 뒤의 활성 맹약 — 판매로 꺼진 맹약은 못 받음].
    - 퀸투스(`band_mess`) 「不稳定要素」(불안요소, `skill_transform_char_up_tier`, 4라운드에 열림): 돌연변이 세포의 변신(`PlayerState.transformChess`) — 그 오퍼레이터를 없애고 단계 min(6, 단계 + 1)의 무작위 일반 오퍼레이터를 정비 구역으로 얻는다 [추정·CN: 돌연변이 세포처럼 — 정예도 일반이 되고 칸은 빈다].
    - 시험 `test/content/band_skill_drag_act3.test.js` 9건.
  - **드래그 지령 — 다음 전투(표식)**(`content/bands/meta.js addMark` → `player/round.js battleInput` → `content/bands/battle.js`, 2026-11-12): 쓰면 그 라운드의 표식이 남는다 — 플레이어의 숨은 효과 `effect:band_mark`(`data` `{ round, effectId, uid | itemId, capAdd? }`), 다음 라운드 시작에 지워져 전투 한 번만. 그 라운드 전투(일반·보스)의 입력이 `bandMarks`로 싣는다. 표식 오퍼레이터가 전투 시작 때 전장에 없으면(팔림·합쳐짐·정비 구역) 아무것도 없다 [추정·CN]. 연합 방어(联防) 전장은 「다음 전투」가 아니라고 보고 싣지 않는다 [추정·CN]. 효과는 표식 효과의 버프 템플릿대로(규정 표 `buff_template_data` — 공식 클라의 템플릿; 그 버프가 표식 오퍼레이터에 걸린다는 것(`skill_target_chess`)만 CN 클래스라 [추정·CN]):
    - 가비알 디 인빈서블(`band_survive`) 「意志鼓舞」(`skill_mark_char_inst_tag` → `eff_band12`, `act3autochess_band12_buff`): 전투 시작(`ON_AUTO_CHESS_MODE_CHANGED`, `start_dead`)에 쓰러졌다가 그 자리에 곧바로 다시 선다(`[kill]` → `RebuildCharacterOnTileInRange`). 그 쓰러짐은 부활을 쓰지 않는다(`reborn_mask` 1 — 이 포크: 다른 `reviveNow`(에르망가르드·장비)가 가져가지 않음, `被击倒时` 효과는 돌고, 다른 `death` 처리기가 모두 돈 뒤 다시 배치 — `部署时` 효과, SP 초기화). 그 뒤 쓰러짐 `max_respawn_cnt`(2)번은 에르망가르드(`act1autochess_band28_buff`)와 같은 그래프로 그 자리에서 곧바로·무료로 부활(오퍼레이터마다 셈). [추정·CN: 시작 쓰러짐도 결과의 쓰러짐 수에 듦]
    - `band_evolve` 「全场聚焦」(`eff_band14`, `auto_chess_battle_chess_upgrade`, 비용 1, 표 `cond` "gold"): 그 오퍼레이터가 다음 전투에 정예로 싸운다 — 전투 입력이 정예 기물 ID로 싣고(로드아웃·장비 칸도 정예 것), 기물 자체는 그대로. 정예이거나 정예가 없는 오퍼레이터는 거절 [추정·CN: `cond` "gold"의 읽기].
    - 멀베리(`band_shield`) 「药枚实验」(약용 재갈 실험, 1단계 `eff_band17` 20 %·7라운드부터 2단계 `eff_band18` 35 %): 패시브 멀베리 전략과 같은 템플릿(`act1autochess_band17_buff`)이 표식 오퍼레이터에만 — `[self]`가 0.1초 뒤 플레이어의 유닛들에 `[check]`를 걸어 **더 오른쪽 열에 그 플레이어 유닛이 있으면 `[core]`가 빠진다**. 그래서 문구에 없지만 맨 앞 열일 때만 공격마다 확률로 보호막 1층(최대 1). 나중에 다시 배치되면 다시 판정.
    - Misery(`band_breakaway`) 「消解空间」(`eff_band22`, `act3autochess_band22_buff`): 피해를 받을 때(`ON_TAKE_DAMAGE`, 원소 손상 제외) 정비 구역에 오퍼레이터가 있으면(`AutoChessCheckSwitchWithHand` RIGHT·ORIGINAL — 직군·맹약 거름 없음) 쓰러지고(`InstantKill`, `reborn_mask` −1: 부활 없음) 정비 구역 **맨 오른쪽** 오퍼레이터가 그 칸에 같은 방향으로 들어온다(교대 특질과 같게 몸 없이 빠짐, `garrisons/effects/switch.js`). **이 쓰러뜨림은 그 오퍼레이터가 자기 자신을 쓰러뜨린 것**이다(처치자 = 자기 자신; 2026-11-22, 관리자 제보 — CN 공식 플레이로 확인: 우르수스 구성원이면 맹약의 임시 중첩 +2). 불굴의 즉시 재배치는 막지 않는다 — 불굴 확률 100%에 원암 용제를 든 우르수스 지상 오퍼레이터면 원암 용제 피해마다 쓰러짐(퇴각·처치·배치 판정 모두)·임시 중첩 +2·제자리 재배치가 되풀이되고, 다시 선 칸이 그대로 그의 것이라 정비 구역 오퍼레이터는 들어오지 않는다. 정비 구역이 비었으면 아무것도 없고 다음 피해에 다시 본다. 표식이 전장 오퍼레이터에 있으면 전투 입력이 정비 구역 오퍼레이터를 모두 `reserve`로 싣는다. 표식 오퍼레이터를 팔면 아무것도 없다(다른 표식과 같다). 팔면 전장 전체로 퍼지던 공식 버그(2026-11-25 관리자 제보 — CN 공식 플레이 영상)를 관리자 결정 2026-11-25로 따랐으나, 12-02 공식 수정(패치 공지 「드래그 효과 뒤 발동 유닛을 팔면 다른 오퍼레이터가 효과를 받음」)으로 걷음(관리자 결정 2026-11-30).
    - 坚雷(`band_limit`) 「正直教官」(`skill_layer_limit_grow_round`): 다음 전투에서 그 오퍼레이터 특질의 판당 상한 + 쓴 라운드 수(`garrisons/effects/triggered.js addCapMod` → `capOf`).
    - `band_pudd` 「电气化！」(`skill_mark_shop_equip_tag` → `eff_band24` `auto_chess_battle_give_all_equip`, 비용 1, 보상 고르기 중 불가): 상점 장비 카드가 곧바로 사라지고(칸이 빔 — 사지 않은 카드라 재고는 그대로), 다음 전투 입력이 그 장비를 빈 칸이 있는(`gamedata equipSlotsOf`, 정예화한 기물이면 그 칸 수) 모든 전장 오퍼레이터에 더한다 — 전투가 끝나면 없음. 장착 때 사라지는 장비(`consume_on_equip…`, 「装备时销毁」)·장비가 아닌 것은 거절 [추정·CN: 같은 장비를 이미 낀 오퍼레이터도 받음; 맹약을 주는 장비라도 맹약 수는 정비 때 그대로].
    - 시험 `test/content/band_skill_marks_act3.test.js` 12건(팔린 오퍼레이터의 표식 3건 — 「공간 해체」를 전장·정비 구역에 쓴 뒤 팔기, 「의지 고취」를 쓴 뒤 팔기 — 은 아무것도 없음을 봄: 퍼짐을 되살리면 앞의 둘이 실패; 변이 10개 — 잠금·맨 오른쪽·열 판정·빈 칸·정예화·지우기·상한·후보 없음·정예 거절·장착 소멸 거절 — 를 하나씩 넣어 모두 실패 확인).
  - **드래그 지령 — 지형 칸**(`MAP_TILE`, `content/bands/meta.js` → `content/bands/battle.js`, 2026-11-12): 칸 고르기는 위 「액티브 지령 사용」대로(보드 좌표, 전투가 기물처럼 자기 전장 칸으로 옮김 — `Battle.mapTile`).
    - 님프(`band_dance`) 「溃心领域」(`skill_mark_pos_grow_use_cnt` → `eff_band19`, 비용 0, 라운드마다 1번 — 4·8·12라운드에 단계가 올라 2·3·4번): 그 라운드 칸 표식(`effect:band_mark`의 `row`·`col`)을 남기고 그 라운드 전투가 `act3autochess_band19_buff`를 돈다. 공식 클라의 전역 버프 프리팹(`[uc]globalbuffs.ab` `act3autochess_band19_buff`, 공식 클라에서 확인: `targetSide` 2 = 적, `targetMotion` 3 = 지상·비행)이 적마다 템플릿을 주고, 템플릿은 `ON_OWNER_ROOT_TILE_CHANGED`에서 그 적의 위치를 표식 칸과 맞춰 보고(`AutoChessCheckPosition`) 자기 `triggered`가 0일 때만 `fear`를 주고 1로 둔다 — 그래서 **적마다 한 번**, 그 적의 칸이 처음 표식 칸이 될 때 공포 `fear`(3)초. 이 포크: 매 틱 이동 뒤 적의 칸(반올림 위치)을 보고, 적이 처음 보인 칸은 바뀜으로 안 센다 [추정·엔진: 클라의 첫 칸]; 공포는 출처 없이 건다(전역 버프의 출처) — 출처 없는 공포는 자기 칸 안에서 맴돈다(`sim/fear.js`) [추정·CN: 버프의 출처]. 같은 칸에 두 번 써도 거절하지 않는다 [추정·CN]. 칸 판정은 서버(`_bandSkillTile`, AI 托管도 이것으로 후보를 고름)와 드래그 강조(`gameLogic/placement.js bandSkillTiles`)가 같은 `shared/bandSkillTile.js`를 읽는다. 재발 방지: `test/content/band_skill_tiles_act3.test.js`(모든 전장의 문 칸 거절, 드래그 강조 = 서버 판정).
    - `band_treasure` 「宝藏探机」(`skill_add_pos_effect_enemy` `{ coin 1, enemy_id enemy_9038_achest }`, 비용 1, 3라운드 쿨, 대상 `PASSABLE_AND_BUILDABLE`): 그 칸에 「모의 보물」(`enemy_9038_achest`)을 둔다. 적 기록의 줄이 보물이 무엇인지 말한다 — 「友方单位」, 「只能部署在可通行地面，并使所在格无法部署」, 「被敌人触碰后永久消失」, 「战斗结束后提供1资金」 — 그리고 CN 프리팹(`enm_pfb_37.ab`)이 방식을: `achest[tile_buildable]`이 살아 있는 동안 그 칸을 배치 불가로 바꾸고, 반경 0.5 `AuraAbility`(대상 지상 적만, `targetMotion` 1)의 `achest[aura_enemy]`가 적이 들어오는 순간 보물을 없앤다(`InstantKill` `_killSource`·`_skipReborn`), `achest[unmovable]`은 `UNMOVABLE`·`HEAL_FREE`·`ALLY_TARGET_FREE`. 이 포크: 쓰면 플레이어의 숨은 효과 `effect:band_chest`(`data` `{ row, col, enemyId, coin }`)가 남고 **닿힐 때까지 판에서 판으로 남는다** — 그동안 그 칸에 기물을 둘 수 없고(`Match.deployMapFor`), 두 번째 보물도 못 둔다. 그 라운드 자기 전투(일반·보스)마다 입력 `bandChests`로 실려 그 칸에 공격 없는 아군 쪽 장치(`kind 'device'` — 적도 아군도 고르지 않음, 체력은 적 기록의 100)로 선다. 지상 적(숨지 않은)이 중심 0.5 안에 들면 사라진다 [추정·엔진: 적 충돌체 반경은 더하지 않음]. 전투가 끝날 때 서 있으면 자금 `coin`(`Battle.addCoins` — 현상금처럼 다음 정비에), 사라졌으면 결과의 `bandChestsGone`에 들고 정산(`onBattleResult`)이 효과를 지운다. 클라에서 돈 전투의 결과는 그 플레이어의 보물만·보물 수만큼의 자금만 받는다(`server/match/fields.js validateClientResult`). [추정·CN: 판에서 판으로 남는다는 것은 「永久消失」과 배치 불가 칸에서 읽음; 연합 방어 전투에는 안 나옴(표식과 같게); 보스 전장에서 그 칸이 지상 통로가 아니면 그 판만 빠짐]
    - 시험 `test/content/band_skill_tiles_act3.test.js` 7건(실제 판 한 라운드 — 보물이 길 위 칸이라 닿혀 지워짐 — 포함). 변이 19개 중 17개가 실패(남은 둘은 위의 엔진 추정: 첫 칸을 바뀜으로 셈, 보스 전장의 통로 검사 없앰).
  - **AI 팀원**(`server/match/bot.js useBandSkill`, 2026-11-12) [추정·자료 없음: 공식 봇이 없다 — 단순 규칙]: 정비 시작에 구매 전에 두 번 — 상점 쪽 지령(상점 카드를 더하거나 바꾸는 것, 자금을 주는 것, 「电气化！」은 상점에서 단계가 가장 높은 장비 카드), 그다음 오퍼레이터·칸 지령(지난 라운드 보드에서: 표식·「正直教官」·「条文修正」·「幻画为真」은 가장 강한 전장 오퍼레이터(봇의 기물 가치), 「全场聚焦」·「至纯凝结」은 정예가 될 수 있는 가장 강한 것, 「药枚实验」은 맨 앞 열, 「消解空间」은 정비 구역에 오퍼레이터가 있을 때 가장 약한 것, 「东之极道」(활성 맹약이 있을 때)·「不稳定要素」(6단계 미만)·「黑白相易」은 정비 구역의 가장 약한 것, 「溃心领域」은 기물을 둘 수 없는 길 칸의 앞쪽부터 라운드 횟수 모두, 「宝藏探机」은 남는 배치 칸이 둘 넘을 때 가장 뒤 열). 후보를 순서대로 써 보고 처리기가 받는 첫 것이 쓰임이다(거절은 비용 없음). 비용이 있으면 자금의 절반까지만, 상점 쪽 지령과 횟수 제한 없는 지령(`DEFAULT`)은 정비에 한 번(두 번째 새로 고침은 구매 전에 첫 번째가 가져온 카드를 버림), 오퍼레이터·칸 지령은 라운드 횟수만큼. 「献身护卫」(내 목표 HP를 깎음)·「出航时刻」·「纸片替身」(상점 카드 바꾸기 — 값 판단이 없음)은 쓰지 않는다. 시험 `test/match/bot-band-skill.test.js` 6건.
  - 공통 [추정·CN: 문구는 효과만 말함]: 할 것이 없는 지령(상점에 오퍼레이터 카드·장비 칸이 없음, 그 맹약 오퍼레이터가 풀에 없음)은 거절하고 비용을 받지 않는다. 지령으로 얻은 오퍼레이터는 다른 획득처럼 정비 구역, 차면 넘침으로 간다 — 정비 구역이 차도 거절하지 않는다.
  - 플레이어 보기 `m.private.bandSkill`: 단계·비용·남은 횟수·쿨·쓸 수 있는지(`usable`, 막힌 까닭 `blocked`), 이번 라운드 표식(`marks` `[{ effectId, uid | itemId | row, col }]` — 표식 이펙트 `skill_target_effect`·칸 이펙트 `effect`를 그릴 자리), 보드에 서 있는 「모의 보물」(`chests` `[{ row, col, enemyId }]`). [추정·CN: 지령 클래스(`AutoChessPlayerSkillStatus`·`AutoChessBattleSceneUsePlayerSkillUp`)는 CN 클라에만 있다 — 준비 단계에만, 준비 완료 뒤엔 안 됨, 쿨이 라운드 시작마다 하나씩 줄어 r + N에 풀림, 임시 정비 구역 기물은 대상 아님은 모두 이 포크의 읽기].
- **지령 바꾸기**(更换指令, 2026-11-12, `server/match/match/bandSkill.js offerBandSkillChoice`·`setBandCommand`): 표의 선택 사건 `skill_change_1`·`skill_change_2`(`choiceType SKILL_CHANGE`, `effectType BAND_SKILL`, 이름 「更换指令」). '추종자들'(`band_random`)의 패시브 「의뢰가 잔뜩!」(`gain_band_skill_from_pool_in_prep` `{ choice_event: skill_change_2 }`) — 휴식 기간에 들어갈 때마다(`onPrepStart`) 지령 2개 중 하나 — 과 장비 투기 주사위(`chess_item_5_06_e`, `equip_destory_skill_pool` `{ choice_event: skill_change_1 }`, 「装备时销毁，从3个指令中选择1个替换当前指令」 — 장착하면 파기되고 지령 3개 중 하나)가 연다. 몇 개인지는 문구의 「从N个」(블랙보드에 없음).
  - **고르기**: 교편(教鞭)의 개인 선택과 같은 자리(`ps.personalChoice`, `kind` `bandSkill`) — 그 플레이어의 `m.private`에만, `g.choice { idx, choiceId }`로 고르고, 열린 동안 준비 완료가 거절되며, 휴식 기간 마감은 무작위로, AI 팀원은 아래 규칙으로 고른다. 다른 개인 선택이 열려 있거나 풀이 비면 열리지 않는다 — 투기 주사위는 그때 장착이 거절되고 제자리에 남는다. 카드(`bandCommandCard`)는 그 지령의 전략·지금 받으면 될 단계의 이름과 문구.
  - **풀·바뀌는 것**: 표에 풀이 없어 서버가 뽑는다. ① 풀에는 패시브 지령도 든다(관리자 결정 2026-11-15 — 공식 스크린샷 9장: 「의뢰가 잔뜩!」 고르기에 나온 지령 13종 중 8종이 표의 `PASSIVE` 단계 — 이중주·일치단결·집중 케어·긴급 파견·집단 행동·설원의 선물·숭고한 희생·장점 활용, upstream PR #940 댓글; 2026-11-12의 「액티브만」을 바꿈): 이 모드가 내는 전략(`gd.bandIds`, `inactiveModeIds` 빠짐) 중 지령(`skills`)이 있는 것 모두, '추종자들' 자신과 지금 지령은 빠짐, 서로 다른 것을 메타 난수로 뽑는다. [추정·서버] 더 할 것이 없는 패시브 지령은 빠진다(`content/bands/meta.js commandStageActs`): 빈 것(골리앗 「금성철벽」 — 효과가 시작 목표 생명이라 정비·전투 버프가 없음)과 정해진 라운드 선물뿐인데 그 라운드가 다 지난 것(제시카·팽·오다·리·유넥티스·'다마즈티'…의 `round` — 고르기는 그 라운드 수입·라운드 시작·휴식 기간 시작 뒤에 열리므로 지금 라운드 것도 지남; 놓친 일회 보상은 늦게 주지 않는다). 팀에 하나만 도는 것(Touch 「외근 의료」, 덕로드 「'신비한 고객'」 — `TEAM_UNIQUE_KEYS`)은 살아 있는 팀원이 전략이나 받은 지령으로 이미 가지면 나오지 않는다 — 둘째 것은 더하는 것이 없다(관리자 결정 2026-11-15, upstream PR #952와 같게) [추정·서버]. ② 바뀌는 것은 지령 칸뿐: 자기 전략의 패시브 몫(「의뢰가 잔뜩!」 자체, 메커니스트 정교한 설계의 패시브, 맹약 방향 바꾸기)은 그대로 돈다(관리자 결정 2026-11-12) — 패시브 전략이면 자기 전략 전체. 그래서 액티브 단계가 있는 전략의 버프를 둘로 나눈다 — `onBandSkill`·`onBandSkillUsed`가 있는 처리기(효과와 비용 키)가 지령 몫(`band:<id>#command`), 나머지가 패시브 몫(`band:<id>#passive`); 패시브 전략은 전체가 지령 몫(`band:<id>#command`, '추종자들'은 없음). 지령을 받은 플레이어의 디스패치는 자기 전략의 패시브 몫(패시브 전략이면 전체) 다음에 받은 지령 몫을 그 전략의 것으로 돌린다(`effectsMeta.js`, 그 지령의 모든 훅 — 「内部货源」의 값 깎기도). 받은 패시브 지령은 그 전략처럼 돈다: 준비 훅 전부, 전투 버프(전투 입력 `bandCommand`·`bandCommandStage` → `content/bands/battle.js install`이 자기 전략 다음에 — 아미야·엠퍼러·칼라이샤·이올레타 로시·첸·클레멘티아), 팀 몫(Touch의 예비 의료 오퍼레이터는 `contentInfo.matchBands`·`prepMapChars`, 덕로드는 `commandBandId`로 팀원도 봄), 캔낫 「복리이자」의 남은 자금 이어받기(`player/round.js endPrep`·봇 `fundsReserve`). 맹약 방향 바꾸기(변약, `auto_chess_effect_replace` — 나란투야·락락·쉐라·피구리노)는 그 전략 주인 것만이라 받은 지령에는 없다 [추정·서버]. 액티브 지령의 전투 효과는 표식·보물로 따로 실린다(바꾼 뒤에도 남음). ③ 받은 지령의 단계는 판의 진행으로(라운드·쓴 자금·조달 센터 레벨·맹약 인원 — 처음부터 가졌던 것처럼, 카운터 `band:cmd:stage`에 0부터 `bandStageIndex`) — 자기 전략의 단계(와파린)는 그대로. 받은 지령의 사용 횟수·쿨·비용 변화는 새로 시작한다 [추정·서버]. 자기 전략의 지령을 다시 받으면 자기 것으로 돌아간다. 플레이어 보기 `m.private.bandSkill.commandBandId`(받은 지령의 전략, 자기 것이면 null) — 받은 지령이 패시브면 쓰기 버튼 없는 패시브 칸(`blocked` 'passive', 자기 패시브 전략과 같은 꼴)이고, 맹약 방향(`bondSwaps`)은 자기 전략 것. 고르기 카드의 패시브 지령은 비용 칸이 없다(`cost` null).
  - **AI 팀원**(`bot.js botPickBandCommand`) [추정·자료 없음]: 아래 「AI 팀원」 규칙이 쓰는 지령의 첫 카드(카드는 이미 섞여 옴), 없으면 첫 카드. 정비 시작에 고른 뒤 같은 정비에 쓴다.
  - 시험 `test/content/band_skill_change_act3.test.js` 17건(2026-11-12 변이 12개, 2026-11-15 패시브 지령 변이 16개 — 팀 유일 효과 거르기 둘(전략·받은 지령),액티브만 풀·더 할 것 없는 것 거르기·패시브 지령 키·자기 패시브 몫 나눔·캔낫 자금·전투 입력·전투 설치·팀 matchBands·덕로드·준비 화면 Touch·변약·카드 비용·패시브 칸 보기·'추종자들' 거절 — 를 하나씩 넣어 모두 실패 확인; 실제 판 경로 `buildBattleSpec → createBattleFromSpec`로 받은 첸 「장점 활용」 1건). 화면은 교편 고르기 창을 그대로 써 제목이 교편 것이다 — 지령 바꾸기 화면은 묶음 ui-I.
- 메커니스트 정교한 설계의 패시브 몫은 아래 「규정 장비」.
- 확인: `test/content/bands_act3.test.js`(「已激活」 줄을 되돌리면 와파린, 바꾸기를 끄면 방향 두 건이 실패하는 것 확인), `test/content/bands.test.js`(지난 시즌 그대로).

## 규정 장비 — 정비 쪽 (2026-11-11)

규정(`act3autochess`)의 장비 116개(`data/seasons/act3autochess/items.json`) 가운데 정비 쪽 규칙. 처리기는 버프 키로 고른다(`content/items/meta.js`, 지난 시즌과 같은 뜻으로 이름만 바뀐 키는 `items/aliases.js`). `node tools/season-coverage.mjs act3autochess`의 `items` 줄 중 `prep`은 모두 처리된다(투기 주사위 `equip_destory_skill_pool`은 위 「규정 전략」 「지령 바꾸기」, 2026-11-12). 전투 쪽 장비 효과와 특질은 묶음 sim-N의 다음 줄.

- **조합(组合)**(표 `trapChessDataDict`의 새 필드 `canFuse`·`fuseWith`·`fuseResult` → 기록의 `fuseWith`·`fuseResult`, `player/acquire.js _fuseItem`): 다섯 쌍 — 페가수스의 랜스 + 페가수스의 투구 → 「天马之耀」(`chess_item_6_12_e`), 「驱逐者警棍」 + 「驱逐者瓦斯」 → 「驱逐者防暴装备」(`6_05`), 「不退者之盾」 + 「不退者力场」 → 「不退者卫护系统」(`6_06`), 「动能加速器」 + 「动能单手弩」 → 「动能轰击弩」(`6_08`), 「汲取者之喙」 + 「汲取者之心」 → 「汲取者之镰」(`6_10`)(새 장비라 공식 한국어 이름 없음). 문구 「若与…同时持有则组合为…」. 둘을 함께 **가지면**(손·임시 칸·장착 어디든) 곧바로 결과 하나가 되어 정비 구역으로 가고, 장착돼 있던 쪽은 내려온다 — 같은 장비 2개의 진급 합성과 같은 꼴(PRTS 卫戍协议/帮助 「已拥有2件同一初始装备时…自动合并…发送至手牌区」). 결과는 두 부품이 쥐던 공유 재고 몫을 그대로 쥔다(진급 합성과 같음). 휴식 기간 끝에 받은 부품(`deferMerge`)은 진급 합성처럼 다음 준비 시작에 합친다. 조합은 진급 합성 수(「装备合并进阶」, `stats.itemMerges`)에는 안 들지만 메커니스트 정교한 설계 보상에는 든다(관리자 결정 2026-11-15 — upstream 관리자의 공식 시험판, upstream c5bf6c17·PR #944; 진급 합성과 같은 라운드 한 번) [추정·화면: 「持有」를 「가짐」으로 읽음(관리자 결정 2026-11-11, 잠정 — 공식 화면을 볼 때까지) — 정기 예금 통장의 「持有时每回合+1」이 손에 든 장비를 뜻하는 것과 같게. 한 오퍼레이터가 둘을 함께 장착할 때만 합쳐지는지는 PRTS(2026-11-11 확인)·CN 장비 칸 프리팹(`act3autochess_equip_slot_panel` — 좌우 2칸·가득 참 표시뿐)에 없음, 공식 화면 필요].
- **장비 칸**(표 `charChessDataDict.equipSlotNum` → 기물 기록 `equipSlots`, `gamedata equipSlotsOf`): 규정은 기물마다 칸 수를 적는다 — 308명이 2, 레이지 아이언하이드(`chess_char_5_22`)가 일반 4·정예 6. 칸이 다 차면 하나를 골라 파기하고 바꾸는 규칙은 그대로(CN 프리팹 `equip_multi_slot_replace_dialog` 「装备已满 / 是否选择已穿戴装备销毁并替换」). 화면의 교체 창도 그 기물의 칸 수로 연다(`public/js/ui/gameLogic/placement.js equipReplaces`). 지난 시즌 기록엔 이 필드가 없어 모두 2(`equipPerChess`). 화면은 그 칸 수만큼 그린다 — 정비 중 장비 바·끌기 팝업·교체 창·상세 카드(`rules/ui.md` 「장비 바 (정비 중)」, `rules/render.md` 「장비 장착 팝업」).
- **장착 때 파기되는 새 장비**: 연구 04에 항목이 없는 새 장비는 표의 `trapDuration` 0을 「装备时销毁」로 읽어 `kind: consume_on_equip`(정기 예금 통장 `3_15`·일회용 할인권 `4_15`·투기 주사위 `5_06`·인사부 기록 `5_09`·짐승 저금통 `3_11` — 모두 공식 한국어 이름 없음; 문구가 모두 「装备时销毁」). 처리기가 없는 장비는 장착이 거절되고 칸을 차지하지 않는다.
- **새 정비 키**(같은 장비라도 뜻이 바뀐 것): 간이 통신기 `equip_destory_first_bond_char` — 대상의 **첫 맹약**(기물 기록 `bonds[0]`) 오퍼레이터 하나(티어 ≤ 조달 센터 레벨), 그런 오퍼레이터가 공용 풀에 없으면 **대상 오퍼레이터 자신**(일반 등급) 하나, 진급판은 둘(관리자 결정 2026-11-14 — CN 플레이 제보와 CN 플레이 영상 https://www.bilibili.com/video/BV1GiWr6AEkS: 조달 센터 2레벨에서 “레이지 아이언하이드”(`chess_char_5_22`)·맹약·서포터 오퍼레이터(`chess_char_3_23`, 전략 피스)는 첫 맹약 협동방어(최저 3티어)·조화에 뽑을 오퍼레이터가 없어 자신, 전략 퀸투스의 Mon3tr(`chess_char_5_20`)는 진급판으로 자신 둘, 에단(`chess_char_3_18`)·오올헤약(`chess_char_4_18`)은 금지로 아케인 2티어 이하가 빠진 판에서 자신) [추정·서버: 뽑기는 서버 쪽 — 본 경우는 모두 그 판에 티어 ≤ 레벨인 첫 맹약 오퍼레이터가 아예 없는 것, 있지만 사본이 다 떨어진 경우는 미확인; 지난 시즌 간이 통신기는 그대로 아무것도 안 줌(관리자 결정 2026-10-07)]. 호출 모듈 `use_equip_spe_goods_first_bond` — 첫 맹약 오퍼레이터 최대 `option_count` 3명(서로 다름, 티어 ≤ 조달 센터 레벨) 중 하나 무료. 의태 물질 `use_equip_reward_same_tier` — 같은 오퍼레이터를 2명 이상 가졌으면 하나 더, 아니면 대상과 **같은 티어**의 오퍼레이터(지난 시즌은 같은 맹약). 정기 예금 통장 `equip_destory_gain_coin {value 0, n 1, delta 1}` — 가진 동안 `n` 라운드마다 `delta`씩 불어난 금액을 장착할 때 받음: 얻은 라운드부터 센다(`boughtRound`) [추정·화면: 카드의 「{showtag_value_1}」 숫자가 언제 오르는지 미확인]. 일회용 할인권 `use_equip_spe_goods_equip` — 상점 장비 3개(티어 ≤ 조달 센터 레벨) 중 하나 무료, 진급판은 6개 중 2개 [추정·화면: 3개씩 두 번 고르기로 함]. 인사부 기록 `equip_use_main_bond` — 상점 전체의 특수 새로 고침: 오퍼레이터 칸은 첫 맹약 오퍼레이터를 먼저(풀에 없으면 아무나, 같은 오퍼레이터는 남은 게 있는 한 두 번 안 나옴), 장비 칸도 상점의 장비 뽑기(레벨·공유 재고)로 다시 뽑고, 빈 칸·산 칸·동결 칸도 다시 뽑는다(공식 녹화, upstream 6efc0628). 무료이고 주동 새로 고침(主动刷新)으로 세지 않으며, 동결된 카드는 동결된 채. 위수 추천서(`chess_item_2_08_e`) `prep_end_act_bond` — 장착한 채로 휴식 기간이 끝나면 그 오퍼레이터의 **활성** 맹약마다 +`count`층(일반 1·진급 2).
- **특질이 쓰는 장비 풀**(`tools/build-data.mjs buildChoices`, 2026-11-11): 지난 시즌 이름으로 적은 풀 중 규정에 없는 장비·오퍼레이터를 가리키는 것은 규정 데이터에서 빠지고(build 경고), 규정 특질·맹약·전략이 부르는 풀은 모두 정의된다(시험이 지킴). 규정 새 풀 셋 — 캐서린(`chess_char_3_22`) `garrison_139_a` 「获得一件维式重锤，小概率获得特殊维式重锤」 `pool_equip_kathe_0` = 빅토리아 해머 90 · 특수 해머 다섯이 10을 나눔, 정예 `139_b` 「获得一件特殊维式重锤，小概率获得终极维式重锤」 `pool_equip_rockr`(지난 시즌 락락의 풀과 이름만 같음) = 특수 해머 다섯이 90 · 「终极维式重锤」 10, 패신저(`chess_char_4_24`) `garrison_161` `pool_equip_pasngr` = 맹약코인 45 · 사르곤 농차 45 · 의태 물질 10 [추정·서버: 풀과 가중치는 서버에 있다 — 「小概率」를 같은 말을 쓴 지난 시즌 페페 풀의 10 %로 읽음; 패신저 정예 문구도 「小概率」라 정예 가중치는 따로 두지 않음].
- **특수 해머 = 「终极维式重锤」의 `hammer_1`…`5`**: 그 설명 「每有一种带有特殊效果的维式重锤」과 빅토리아 맹약 「获得一件带有随机特殊效果的维式重锤」이 같은 말이라, 규정의 특수 해머는 그 목록의 다섯(불타는·견고한·가속의·전율의 + 「电流维式重锤」)이다(`specialHammerIds` — 지난 시즌은 증기의 마음의 넷, 데이터 그대로). 빅토리아 `pool_equip_vict`·캐서린 풀이 이 목록을 읽고, 규정 상점은 다섯을 팔지 않는다(`shopExcluded`) — 지난 시즌 넷의 플레이테스트 규칙을 다섯째에 이음(관리자 결정 2026-11-11) [추정·서버: 상점 풀은 서버에 있다]; 「终极维式重锤」은 상점에서 판다.
- **연구 04 항목이 없는 새 장비의 분류**: 서버에서 분류(`category`)를 읽는 곳은 봇이 `SURVIVAL` 장비를 저지 오퍼레이터에게 먼저 주는 판단 하나다. 새 장비는 설명에 「阻挡数+」가 있는 것(「乌萨斯呼吸器」·「不退者力场」)과 그 조합 짝(「不退者之盾」)만 `SURVIVAL`, 나머지는 빈칸(딜러 먼저)으로 둔다. 공유 재고의 오퍼레이터별 예외는 지난 시즌 영상의 표라 규정은 티어 표만 쓴다 [추정·자료 없음: 규정 재고 기록 없음].
- **메커니스트 정교한 설계의 패시브**(`band_equipment` `promote_equip_extra_award {n 1, count 3, select_count 1}`, `bands/meta.js`): 라운드 첫 장비 진급 합성(같은 장비 2개 → 진급판, `onMerge` kind item) 때 장비 `count` 3개 중 `select_count` 1개 무료 — 상점 장비 중 조달 센터 레벨보다 한 티어 위까지(최대 6), 공유 재고가 막는 것은 빠짐 [추정·화면: 「可能出现更高一阶的装备」의 확률 — 티어 상한만 하나 올림]. 조합도 센다(`_fuseItem`의 `onMerge` kind item, 관리자 결정 2026-11-15 — 위 「조합」), 라운드 한 번은 진급 합성과 함께. 액티브 몫(`skill_change_shop_equip`)은 묶음 sim-L.
- 확인: `test/content/items_act3.test.js`(14 — 수정 전 코드에서 12건 실패 확인, 남은 둘은 데이터·「안 합쳐짐」 시험), `test/content/bands_act3.test.js`·`coverage.test.js`(커버리지 줄), `test/content/pools_act3.test.js`(풀·특수 해머 5 — 수정 전 데이터에서 모두 실패 확인). 지난 시즌 데이터는 null 필드만 늘었다.

## 규정 장비 구역 (2026-11-11)

규정에서는 장비와 비술(秘术, `itemType` MAGIC)이 정비 구역을 쓰지 않고 **장비 구역(装备区) 5칸**에 따로 들어간다. 정비 구역 10칸에는 오퍼레이터와 소환물 묶음만 든다. 지난 시즌의 임시 정비 구역 5칸 자리가 장비 구역이 됐다.

- **근거**: 표 `constData.maxDeckEquipmentChessCnt` 5(지난 시즌 없음, `maxDeckChessCnt` 10은 그대로) → 경제 `equipHandSize`(`tools/build-data.mjs`, `GameData.equipHandSize`). 규정 전장 파일(`level_act3autochess_m01`~`m12`)은 플레이어 구역마다 정비 구역 줄 10칸이 `tile_achand`이고, 그 아래 4~8열 5칸 — 지난 시즌 전장 파일에서 `tile_achand`이던 임시 칸 — 이 새 칸 `tile_acbag`이다. 넘친 기물을 둘 칸은 맵에 없다. 공식 클라에서 확인: 손 구역이 오퍼레이터 영역(`CHAR_HAND_0`~`3`)과 장비 영역(`EQUIP_HAND_0`~`3`)으로 나뉘고, 셈도 `charOrTokenCountInHand`·`equipOrMagicCountInHand`(비술은 장비 쪽, 소환물은 오퍼레이터 쪽), 가득 참·넘침 표시도 구역마다 `isHandCharFull`·`isHandEquipFull`·`isHandCharOverflow`·`isHandEquipOverflow`, 상수 `MAX_HAND_CHAR_CNT`·`MAX_HAND_EQUIP_CNT`. 하단 안내 띠(`panel_bottom_tips` `_tipConfigs`)에 새 종류 5 `AUTO_CHESS_BATTLE_TIP_HAND_CHAR_FULL`·6 `…_HAND_EQUIP_FULL`(색·아이콘은 `HAND_FULL`과 같음)이 더해졌다. 사용자의 2026-11-03 추정(「임시 정비 구역 5칸에는 장비만」)과 같다.
- **구현**(`PlayerState.bagMode`, `player/basics.js`·`pieces.js _stowZone`·`_fillZones`): 우리 `temp`의 보이는 5칸이 장비 구역이다 — 같은 칸·같은 프로토콜 영역(`temp` idx 0~4)이라 그리기·끌기 길이 그대로 쓰인다. 장비 구역의 장비는 정비 구역의 기물처럼 기한이 없고(`_putTemp`가 기한을 적지 않음, `resolveTemp`가 건너뜀), 오른쪽부터 찬다 [추정·화면: 정비 구역과 같은 차는 순서로 함]. 상점 구매·보상 선택은 그 기물이 갈 구역이 차면 거절된다 — 오퍼레이터는 `HAND_FULL`, 장비는 `BAG_FULL`(「装备区已满」); 정비 구역이 가득이어도 장비는 사고, 장비 구역이 가득이어도 오퍼레이터는 산다. 장비는 정비 구역으로 옮길 수 없고(정비 구역의 오퍼레이터 위로 끌면 장착), 장비 구역 5칸 사이에서는 옮기거나 바꾼다(`g.move {to: {area: 'temp', idx}}`, 지난 시즌엔 `BAD_TARGET`). 정예화·장착 해제로 돌아온 장비도 장비 구역으로 간다(「干员晋级后已配发装备会回收至整备区」 — 같은 쌓기 길).
- **넘침** [추정·서버: 넘친 기물을 공식 서버가 어디에 두고 언제 처분하는지는 서버 규칙이라 클라에 없음 — 넘침 표시(`isHand…Overflow`)·준비 확인 창(`tab_pre_ready_tip_hand_overflow`)·팁 「处于临时整备区的调度资源，在进入下一回合后会自动销毁」이 남아 있어 지난 시즌 꼴로 둠]: 수동 획득(정예화 결과·지급·장비 반환)이 제 구역에 자리가 없으면 숨은 대기열(`temp[5…]`)에서 기다리고, 지난 시즌과 같은 기한에 처분된다(오퍼레이터는 되팔림, 장비는 파기). 제 구역에 빈칸이 나면 도착 순서대로 끌려 들어간다 — 오퍼레이터는 정비 구역, 장비는 장비 구역. 맵에 칸이 없으므로 대기열은 그리지 않고, 하단 띠 「整备区溢出」와 준비 확인 창만 그 수를 알린다(`m.private.bag` = 5, 클라 `gameLogic/shop.js overflowOf`).
- **하단 띠**: 준비 → 넘침 → 정비 구역 가득(`HAND_CHAR_FULL`) → 장비 구역 가득(`HAND_EQUIP_FULL`) 차례 [추정·CN: 두 「가득」의 차례는 CN 코드에만 있음]; 두 새 문구는 우리 것 [추정·자료 없음: 텍스트 키의 공식 문구가 우리 표에 없음]. 장비 구역 칸의 그림·이름표는 아직 지난 시즌 임시 칸 그대로(sim-N의 ui 줄).
- 봇: 장비 구매·보상 선택의 자리 판단이 장비 구역 기준이고(오퍼레이터를 팔아 장비 자리를 만들지 않음), 대기열의 장비는 파기한다(봇 자리의 돌연변이 세포만 장비 구역의 가장 싼 장비를 대신 파기) — `bot.js resolveQueuedItem`.
- 확인: `test/content/bag_act3.test.js`(9). 지난 시즌은 `equipHandSize`가 없어(0) 그대로 — 기본 시즌 golden 불변.

## 규정 장비 — 전투 쪽 (2026-11-11)

규정의 새 장비 버프 키는 `content/items/effects/<계열>.js`의 규정 항목(버프 키로 고름, 장비 ID와 상관없음). 숫자는 모두 기록의 `buffs[].bb`, 규칙은 규정 표(`gamedata-act3autochess` 버프 템플릿)의 그래프에서 읽었다. 이름은 공식 한국어 이름이 아직 없어 중국어 원문과 ID(`chess_item_<n>_e`)로 적는다. `node tools/season-coverage.mjs act3autochess` 장비 줄: 전투 쪽 남은 것 0, 정비 쪽 투기 주사위(`equip_destory_skill_pool`) 하나.

- **빅토리아 해머**: 규정에는 증기의 마음이 없고 해머 목록(`hammer_1`…`5`)을 「终极维式重锤」(`6_11`)이 같은 버프 키 `act1autochess_equip_acarm079_global_buff`로 갖는다 — 해머 목록은 그 키에 `hammer_N`을 가진 첫 기록에서 읽는다(`items/battle.js hammerListOf`; 기본 시즌은 그대로 증기의 마음). 그래서 불타는·견고한·가속의·전율의 빅토리아 해머의 특수 효과가 규정에서도 돈다. 「电流维式重锤」(`5_07`)은 다섯째 해머 종류 `palsy`: 피해마다(지속 피해도) `palsy_prob` ⇒ 마비 1층, 마비된 적에게 주는 피해는 방어력·마법 저항 `def_penetrate`·`magic_resist_penetrate`만큼 무시(템플릿 `act3autochess_equip_acarm140_global_buff`).
- **「终极维式重锤」**: 버프 시작 때 `hammer_N`마다 `AutoChessCheckHasEquip` `_checkAllSamePlayerIndex` `_excludeTarget` — 같은 플레이어의 이번 전투 기물(필드 위든 아니든, 운반자 빼고)이 그 해머를 들었으면 그 해머의 특수 효과를 이 장비의 수치로 받는다(공식 클라에서 확인: 플레이어의 `isInBattle` 기물을 모두 훑는다). 운반자가 이미 가진 종류여도 동료가 들었으면 하나 더 받는다(키가 다른 버프 — 「증기의 마음과 특수 해머」). 공격력 +`atk_per_hammer` × (1 + 플레이어가 든 해머 종류 수, 운반자 포함) — 직접 곱셈. 맹약 조건·두 배는 없다(증기의 마음의 규칙).
- **상태**: 「雪祀之衣」(`1_07`) 저지 수 −1·도발 −1. 「驱逐者瓦斯」(`5_12`) 운반자 공격 범위 안 적에게 `ONE_MINUS_STATUS_RESISTANCE` +1 — 저항 대상 상태(기절·빙결·한기·공포·유인)의 시간이 dt ÷ (1 − 저항 + 더한 값)으로 흐르므로 그 동안 걸린 상태가 두 배 길다(`Battle.applyStatus statusTimeAdd`, 0.25초마다 갱신되는 오라). 「驱逐者防暴装备」(`6_05`) 스킬 동안 운반자가 범위 안 적에게 건 기절·공포·유인·한기·빙결·마비·지면 속박을 `prob`으로 그 적 1칸 안의 다른 적 하나에게 `ab_buff_duration`초 옮긴다(빙결은 한기로; 옮긴 상태의 출처는 그 적이라 더 옮지 않음). 「不退者卫护系统」(`6_06`) 스킬마다 운반자 `range_radius`(1.5) 안 적을 `attract_duration`초 유인(`CreateBuffInCircleRange`·`AOEDamage`는 블랙보드 `range_radius`를 먼저 읽는다 — 공식 클라에서 확인).
- **피해**: 「伊比利亚骨刺刀」(`3_14`) 부가 피해가 아닌 피해마다 공격력 25 % 마법 피해 1번(정예 2번, 부가 피해). 「驱逐者警棍」(`4_12`) 저항 대상 상태인 적에게 ×1.3. 「动能单手弩」(`4_13`) 30 %로 그 피해의 공격 배율 ×1.3(방어 계산 전 수치). 「天马之耀」(`6_12`) 부가 아닌 피해마다 그 피해 수치 × 30 %의 무출처 고정 부가 피해, 초당 최대 체력 8 % 생명 회복. 「瓶装烈性反应」(`5_10`) 원소 폭발 회복 중인 적에게 ×1.3(정예 ×1.5). 배율·굴림은 아이템 추가 피해에도 걸린다(추가 피해가 다른 아이템을 다시 일으키지 않는다는 이 포크의 규칙은 효과 발동에만). 규정 장비는 지속 피해도 센다(2026-12-10, 공식 클라에서 확인: 템플릿의 `FilterDamageModifer`가 `_sharedFlag` `IS_CONTINUOUS`를 적었지만 그 값은 `_filterSharedMask`가 켜졌을 때만 읽히고 이 장비들은 모두 꺼져 있음 — `acarm133`·`144`·`158`·`131`·`140`; 전에는 뺐다. golden act3-roster-042).
- **중첩**: 「灵巧涡轮手套」(`2_10`) 배치마다 1초마다 공격 속도 +2(정예 +3, 20층까지), 체력이 깎이는 첫 피해에 다음 배치까지 사라짐. 「乌萨斯呼吸器」(`3_12`) 이번 전투의 배치마다 1층(2층, 정예 3층) — 층마다 저지 수 +1·공격력 +20 %(정예 30 %). 「动能加速器」(`6_07`) 공격·치료·스킬 시작마다 공격 속도 +2(60층, 배치마다 새로). 「动能轰击弩」(`6_08`)은 60층부터 그런 시작마다(0.5초 쿨) 30 %로 범위 안 무작위 적 둘레 1.5에 공격력 100 % 물리 스플래시.
- **자원·맹약**: 「莱塔尼亚小鼓」(`4_09`) 운반자 범위 안 적이 쓰러질 때 SP +2(정예 +4). 「可靠怀表」(`4_11`) 오퍼레이터당 전투에 한 번 스킬 SP ×0.8(정예 ×0.6, 3 아래로는 안 내려가고 3 이하면 그대로), 스킬 동안 공격 속도 배율 −25 %(장비마다). 「多功能补剂」(`3_13`) 피해(지속 피해 포함, 아이템 추가 피해 아님)마다 자기 활성 맹약마다 임시 층수 +1(정예 +2), 오퍼레이터당 전투에 12(24)까지. 「佣兵名牌」(`5_08`) 배치마다 활성 맹약 수(8까지) × 공격력·최대 체력 +6 %(정예 12 %).
- **회복·체력**: 「虹彩活血饮料」(`1_06`) 치료 불가(자기 회복 속도는 됨) + 초당 75(정예 150) 회복. 「聚合急救箱」(`2_09`) 범위 안 아군이 처음 체력 50 % 아래로 내려가면 최대 체력 35 %(정예 50 %) 치료 — 그 아군당 전투에 한 번(플래그가 아군 쪽에 있어 운반자가 여럿이어도). 「不退者力场」(`5_11`) 저지 수 +2, 저지한 적마다 최대 체력·방어력 +20 %. 「汲取者之喙」(`4_14`) 준 피해의 5 % 자기 회복(치료 불가도 통과). 「汲取者之心」(`6_09`) 공격력 +30 %·공격 속도 +30, 초당 최대 체력 1 % 상실(1 아래로는 안 감). 「汲取者之镰」(`6_10`)은 스킬 동안 그 둘이 두 배이고 운반자는 치료 불가.
- **특질 `garrison_23`**(탈룰라 `chess_char_6_16`, `act3autochess_gar_effect_ursusexbondcnt`): 플레이어의 AUTOCHESS 전역 `ursus_extra_bond_stack_cnt`(·`[power]`)를 `ex_bond_cnt` 2(정예 4)로 올린다(더 높을 때만) — 우르수스 맹약이 쓰러뜨림마다 주는 임시 층수에 더해져 2 → 4, 6명일 때 4 → 6(정예 6·8). `bonds/nation/ursus.js raiseUrsusExtra`.
- [추정·CN: 장비의 동적 능력 프리팹(`act3autochess_equip_acarm134`·`136`·`143`·`145`·`151_ability`)은 CN에만 있다] 고르는 대상을 설명대로 운반자 공격 범위 안으로 읽음 — 작은 북은 적만, 급구상자는 아군만, 동능 스플래시의 기준 적은 범위 안 무작위. [추정·CN: 투사체 `projectile_ac_equip_acarm145_abbuff`의 비행 시간] 옮기는 상태는 바로 걸린다.
- 확인: `test/content/items_act3_battle.test.js`(22 — 수정 전 코드에서 모두 실패 확인), `coverage.test.js`. 화면은 안 봄(숨김 시즌).

## 규정 특질 — 전투 쪽 (2026-11-11)

규정(`act3autochess`) 특질 표(`data/seasons/act3autochess/garrisons.json`)의 전투 중(`IN_BATTLE`) 규칙. 처리기는 효과 키로 고른다(`content/garrisons/effects/*.js`). 규칙은 규정 표의 버프 템플릿(`gamedata-act3autochess` `buff_template_data`)에서 읽었고 숫자는 모두 기록의 `bb`. `node tools/season-coverage.mjs act3autochess`의 특질 전투 줄: 남은 것은 아래 「남은 것」 하나(가진 기물이 없는 키).

- **사건이 효과 특질을 부름**(`bbStr.garrison_type` `garrison_trigger_buff`, 24개): 사건 특질이 층을 주는 대신 같은 기물의 다른 특질(`garrison_trigger_buff_garrison_key`, 설명이 비기도 함)을 그 효과 키(`garrison_trigger_buff_key`)로 돌린다 — 클라의 `AutoChessTriggerGarrisonAbility`가 효과 특질 버프의 `ON_BUFF_TRIGGER`를 깨운다. 사건은 지난 시즌 것 그대로(스킬 시작·배치·쓰러짐·빙결 진입)거나 새 것. 효과 특질은 혼자서는 아무것도 안 한다(`effects/triggered.js`). 범위가 고르는 아군은 소환물·걷는 아군·동료의 오퍼레이터까지다(孤立 아군은 빠짐 — 2026-12-10, `diy.md` 「걷는 아군은 직업 마스크에 걸린다」 규정 주둔). 지금까지 이 24개는 돌기만 하고 아무 효과가 없었다(층 수 0).
  - SP(`act3autochess_gar_effect_addsp_inrange`): 범위 안 아군 SP +`sp` — 범위는 `use_global_range` > `use_attack_range` > `range_id` 차례(템플릿 순서), `bond_id`가 있으면 그 맹약 구성원만(조화 포함). 파피루스(`chess_char_2_04`) 스킬 시작마다 앞 1칸(`1-5`) +2(정예 +4), 스펙터 디 언체인드(`4_10`) 쓰러짐·교대마다 둘레 8칸(`x-4`)의 에기르 +5(+10), 프라마닉스 더 프레리타(`5_07`) 빙결 진입마다 자신 +1(+2), 아이린(`5_03`, 艾丽妮) 둘레 12칸(`x-1`)의 처치마다 자신 +3(+6).
  - 능력치(`…attrbybond_inrange`): 단계 = ⌊`bond_id` 층수 ÷ `denominator`⌋, 0보다 크면 범위(`x-5`, 자신과 둘레 4칸) 아군에게 `attr_duration`초 공격력·방어력·체력 ×(직접 곱셈) / 공격 속도·회복·마법 저항 +(템플릿의 `MULTIPLIER`·`ADDITION`) × 단계. 언더플로우(`3_10`) 배치마다 에기르 20층(정예 10층)마다 공격 속도 +1, 울피아누스(`5_10`) 공격력 +1 %, 30초.
  - 재배치 시간(`…minus_respawn`): 「整备区」와 공격 범위 — 재배치를 기다리는 플레이어의 오퍼레이터 남은 시간 −`remaining_respawn_time`초, `is_ratio`면 × 그 값(0.7 = 「−30%」). 파투스(`4_12`) 공격 범위 안 처치마다 −3초(정예 −6초), 历阵锐枪芬(`3_21`) 쓰러질 때 ×0.7(×0.4).
  - 叠层上限(`…bondstackmax`): 범위 안 오퍼레이터의 모든 특질의 전투당 상한(`max_add_count_per_battle`)에 + `max_add`·× (1 + `max_factor`)(캐릭터 공유 블랙보드 `max_add_count_per_battle_modify_add`·`_factor`), 이번 전투만. 대상 맹약은 자신의 맹약(`filter_bond_by_self`)이나 `filter_bond_ids`. 비비아나(`5_11`) 전투 시작에 필드 전체의 같은 맹약 오퍼레이터 +7(+14) — 문구는 「其他」지만 템플릿은 주인을 빼지 않아(`_excludeTarget` 꺼짐) 자신의 상한도 오름(2026-12-10부터 — 이전에는 자신을 뺌), Mon3tr(`5_20`) 둘레 8칸 ×1.3(×1.6), 실버애쉬 더 레인프로스트(`5_08`) 앞 1칸의 쉐라그·기민 ×1.75(×2.5).
- **새 사건**(`effects/events.js`):
  - 범위 안 처치(`act1autochess_gar_event_enemykilled_inrange`): 범위(`range_id`, 없으면 공격 범위) 안의 적이 **누구에게든** 쓰러지면 센다(클라: 범위 안 적에게 붙인 `…enemykilledinrange[e]`의 `ON_OWNER_KILLED`가 주인의 `current_cnt`를 올리고 `kill_count`에서 발동·0으로). 어스스피릿(`1_19`)·에벤홀츠(`4_01`)·에이야퍄들라 더 크비트 아스카(`5_01`)·하루카(`6_11`)·토스카(`5_25`)의 층, 파투스·아이린의 효과 특질.
  - 전투 시작(`act3autochess_gar_event_battlestart`, `ON_AUTO_CHESS_MODE_CHANGED`): 레토(`1_16`, 烈夏) 우르수스 임시 층수 +4(+8, `bond_add_as_tmp`), 그리고 叠层上限 셋.
  - 원소 폭발(`act3autochess_gar_event_enemy_epbreak_inrange`, `ON_BEFORE_EP_BREAK_START`): 범위(위 `x-4`·블레이즈 디 이그나이팅 스파크 `6_02`는 공격 범위) 안 적의 어떤 원소든 폭발이 풀리기 전에.
  - 범위 안 배치(`act3autochess_gar_event_onstart_inrange`, `ON_OWNER_LOCATE`): 스카디 더 커럽팅 하트(`6_03`) 공격 범위 안 칸에 오퍼레이터·소환물이 배치될 때마다(소환물·동료의 배치는 2026-12-10부터) — **그녀 자신의 배치도**(2026-11-25부터 — 이전에는 다른 오퍼레이터만 셈) — 에기르 +2(+4): 전투 시작의 배치(한 기씩 차례로 놓이므로 그녀 자신과 그녀보다 뒤에 놓인 것), 재배치, 기습 착지, 그리고 【移动】(2026-11-25부터 — 이전에는 【移动】을 배치로 안 셈). 공식 클라에서 확인: 능력 프리팹(CN `[uc]dynamicabilities.ab`의 `act3autochess_gar_event_onstart_inrange`)은 `AuraAbility`로, 범위 안 아군(`TargetValidator`의 직업 마스크 639는 고급 옵션이 꺼져 있어 안 봄)에게 같은 이름의 템플릿 버프를 붙이고 범위를 떠나면 지운다(`_removeBuffWhenTargetLeave`). 템플릿의 `ON_OWNER_LOCATE`는 받은 이가 자리를 잡을 때 — 등장 상태 끝(`Character.States.BornState._OnLocate` → `Character.OnLocate` → `BuffContainer.OnOwnerLocate`) — 주인(`BUFF_SOURCE`)의 특질을 부른다. 【移动】은 새 캐릭터를 배치와 같은 길로 만들고(`Character.MoveLikeRespawnSelf` → 덱 `SpawnCharacterOrToken` → `Deck.Card.SpawnPrefab`, 위 「【移动】과 전역 버프」) 그 캐릭터도 등장 상태를 거치므로 배치처럼 센다 — 범위 안으로 옮기면 셈, 밖이면 안 셈. 등장 상태를 건너뛰는 것은 전투 재생 전의 미리 놓인 캐릭터(`m_isBuiltPredefined`)뿐. 그녀 자신도 센다(공식 클라에서 확인): 이 특질의 룬 `char_dynamic_ability_new`(`at_root` 1)는 능력을 캐릭터의 루트 동적 능력으로 넣고(`CDynamicAbilityNew.DoPreprocessChar`), 그것은 그녀의 탄생 — `BattleController.CreateCharacter` → `Tile.LocateCharacter` → `Character.LocateOnTile` → `Born` → `Unit.OnBorn` — 에서 붙는다(`AuraAbility.DoAttach`가 범위 충돌체를 껐다 켬). 등장 상태의 끝(`_OnLocate`)은 등장 애니메이션 끝 콜백이라 그보다 한참 뒤다. 프리팹의 `_selfOption`은 기본값(주인을 빼는 것은 EXCLUDE뿐 — `AuraAbility.DealTargetTouched`, 위 「규정 적·보스」 결사의 향유자)이고 그녀의 공격 범위는 자기 칸을 품으므로, 범위에 새로 들어오는 다른 오퍼레이터와 같은 길로 그녀도 템플릿 버프를 받고, 그녀의 `ON_OWNER_LOCATE`에서 템플릿의 실패 갈래(`trigger_gar_on_target` 없음)가 `BUFF_SOURCE` = 그녀 자신의 특질을 부른다. 재배치·【移动】의 그녀도 새 캐릭터라 다시 센다. 테스트 `test/content/garrisons_act3.test.js` 「浊心斯卡蒂 garrison_64」.
- **피해를 줄 때**(`effects/hits.js`, 클라 `ON_OUTPUT_DAMAGE` — 원소 수치는 피해 출력이 아님): 마터호른(`1_06`) 적마다 첫 피해에 한기 2초(정예 4초) — 적 쪽에 그 주인별 표식(`…firstdamgecold[flag]` `independentCharacterSource`)이 남아 전투에 한 번. 미즈키(`4_11`) 자신과 둘레 4칸(`x-5`) 아군(소환물·걷는 아군·동료 포함, 2026-12-10부터)의 피해마다 대상 이동 속도 × (1 − 0.01 × ⌊에기르 층수 ÷ 20(정예 10)⌋)(`FINAL_SCALER`) 3초 — 감속 버프가 덮어쓰기 그룹이 없어(`disableOverride`) 피해마다 하나씩 따로 붙어 곱해지고 저마다 3초(2026-12-10부터 — 이전에는 주인마다 하나를 갱신).
- **침식 냉각**(`effects/stats.js`): 클레멘티아(`6_04`) — 필드의 모든 적이 `…block_eprecoverspeed`를 받고, 그 적이 **그녀에게 저지된 채** 침식(`ep_type` WATER) 폭발 중이면 `EP_BREAK_RECOVER_SPEED` × (1 + 0.01 × ⌊에기르 층수 ÷ 20(10)⌋) — 폭발 냉각(`damage.js`의 `erosionBurst`)이 그만큼 빨리 끝난다.
- **상태 진입 특질의 잠금**(2026-12-10, 공식 클라에서 확인 — 템플릿 `…[invalid]`, 0.05초): 한 대상이 발동시킨 뒤 0.05초 안에는 같은 특질을 다시 발동시키지 않는다 — 수면과 기절이 한꺼번에 걸리면 한 번. 빙결·공포 진입, 수면·기절 진입 둘 다(`effects/events.js fireStatus`).
- **지난 키의 새 값**: 수면·기절 진입(`act2autochess_gar_event_allyenemy_sleepstun_inrange`) `range_id` `x-4`(둘레 8칸, 지금까지는 공격 범위만), `bond_type` `bond_allinrange` + `bond_range_id` `b-4`(`garrison_237` — 뒤 1칸 오퍼레이터의 활성 맹약, 주인 것은 아님).
- **적 이상 상태 진입**(`act1autochess_gar_event_enemy_abflag_inrange`)의 `check_ab_flag`는 클라 `AbnormalFlag` 값이다(공식 클라에서 확인): 16 FROZEN = 빙결, 33 FEARED = 공포. 님프(`chess_char_6_10`, char_4146_nymph) `garrison_99` 「攻击范围内每有一名敌人陷入恐惧使已激活的【迅捷】层数+4（每回合至多叠加20层）」(정예 +8·40) — 2026-11-14까지 처리기가 33을 몰라 빙결로 읽어 공포로는 층이 안 오름([#13](https://github.com/LazyDeltaLima/Myeongto-Replica/issues/13), 관리자 로컬 재현). 이제 모르는 값은 아무것도 안 보고(빙결로 떨어지지 않음), 시험이 모든 시즌 표의 값이 처리기에 있는지 본다. 공포도 새 진입만 센다(걸려 있는 공포의 갱신은 아님).
- **표 코드 전수 검사**(2026-11-14, 위 님프와 같은 종류): 처리기가 표의 숫자·문자 코드를 제 대응표로 읽는 곳은 모르는 값에서 **아무것도 안 한다** — 첫 경우나 「그럴 듯한」 값으로 떨어지지 않는다. 목록은 `server/sim/content/codes.js TABLE_CODES`(처리기·필드·아는 값): 적 이상 상태 진입 `check_ab_flag`(16 빙결·33 공포), 치우바이(`char_4082_qiubai`, `garrison_101`)의 `check_ab_flag` 13 UNMOVABLE = 속박(전엔 0이 아니면 무엇이든 속박으로 읽음), 클레멘티아(`char_4231_clemnt`, `garrison_65`)의 `ep_type`(WATER 침식·FIRE·NEURAL·DARK — 전엔 모르는 값이 침식), 층 사건 특질의 `bond_type`·`bond_add_type`·`conditionkey`·`garrison_type`·`range_id`(전엔 `bond_by_id`·`by_count`·조건 없음·층 더하기·자신으로 떨어짐), 정비 특질의 `add_method`·`dir`(전엔 모르는 값이 몸 앞)·`scope`(전엔 가장 오른쪽 위)·`event`·`conditionkey`(`character_target_inboard`, `SERVER_POOL_CHAR`·`SERVER_MOST_BOND`는 `character_same_row`도 — 다른 값의 특질은 돌지 않음), 전략 단계 `unlockType`·`event_type`·`event`·`cond`(전엔 모르는 조건을 무시)·터치 전략 「외근 의료」(`band_amedic`) `common_condition`·클레멘티아 전략 「숭고한 희생」 `bond_add_type`, 결정 카드(수배 등 효과)의 `enemy_level_type`. 값이 빠지면(필드 없음) 표의 기본 경우다. `content/coverage.js`의 `codes` 줄이 시즌 기록마다 모르는 값을 `partial`로(기록 id와 함께) 보고(`node tools/season-coverage.mjs`), 시험 `test/content/table-codes.test.js`가 모든 시즌 0건·각 목록이 실제 기록을 읽음·모르는 값에서 처리기가 아무것도 안 함(옛 기본값 코드에서 실패 확인)을 본다. 지금 두 시즌 모두 16줄 ok — 이 수정으로 바뀐 판 결과 없음.
- **쓰러짐 특질의 대역 교대**(`act1autochess_gar_event_selfdead`, 2026-11-14, 플레이 제보): 문구에 교대가 적힌 특질은 쓰러질 때와 함께 인형사의 대역 ⇄ 본체 교대가 **시작될 때마다** 발동한다 — 스펙터 디 언체인드(char_1023_ghost2)(`garrison_40` 「替身与本体进行切换」, 규정 `garrison_62` 「与替身发生替换」), 규정의 카제마루(`chess_char_3_24`, char_4016_kazema) `garrison_124` 「<战斗中>自身被击倒或与傀儡发生替换时使已激活的【不屈】层数+2（每回合至多叠加10层）」(정예 +4·20). 판정은 문구의 「替身」·「傀儡」(`effects/events.js countsSwaps`), 교대는 엔진의 `dollSwap`(대역으로 쓰러지는 것은 교대가 아님). 고친 것 둘: ① 카제마루 문구는 「傀儡」라 2026-11-14까지 교대로는 불굴 층이 안 올랐다(대역으로 쓰러질 때만); ② 교대를 틱마다 `unit.trait.doll`의 변화로 봐서, 대역으로 쓰러진 뒤 불굴이 바로 재배치하면 그 쓰러짐이 교대로 한 번 더 세어졌다(스펙터 디 언체인드도). 카제마루 S2가 소환하는 대역(토큰)은 교대가 아니라 안 셈. 모든 시즌의 쓰러짐 특질에서 「주인이 인형사 ⇔ 교대를 셈」을 전수 검사한다. 재발 방지: `test/content/garrisons_battle.test.js` 「selfdead sweep…」, `test/content/garrisons_act3.test.js` 「风丸 garrison_124…」(실제 카제마루 기물; 두 수정 모두 되돌리면 실패 확인).
- 범위 이름은 range_table 그대로(`garrisons/shared.js RANGE_GRIDS`): `x-4` 3 × 3, `x-5` 십자, `x-1` 반경 2 마름모(「周围12格」), `1-5` 앞 1칸, `1-1` 자신 + 앞, `b-4` 뒤 1칸 — 가운데 칸이 들어 있는 범위는 주인도 든다(「其他」라고 적힌 비비아나만 뺌).
- [추정·CN: 층수·정비 구역을 읽는 노드는 CN에만 있다] 범위 버프는 주인의 지금 범위를 따른다; `use_attack_range`·`bond_use_char_range`·`at_root`는 모두 공격 범위로 읽음; 단계는 **활성** 맹약 층수만(지난 시즌 층수 읽기와 같게, 연구 02 §5); 「整备区」는 재배치를 기다리는 오퍼레이터(전투에 오는 정비 구역 기물은 교대 후보뿐이고 재배치 타이머가 없음)이고 공격 범위 몫은 아무도 안 늘림(필드 위 오퍼레이터는 타이머가 없음), 사건을 일으킨 주인 자신(历阵锐枪芬 「被击倒时」)은 아직 거기 없음; 상한은 ⌊상한 × (1 + Σ factor)⌋ + Σ add(두 공유 값의 순서는 EN 클라에 없음).
- **정비 구역 교대**(`effects/switch.js`, 클라 `AutoChessMarkSwitchWithHand`: `_selectType` RIGHT·`_putType` ORIGINAL): 정비 구역의 맞는 오퍼레이터 중 맨 오른쪽 칸이 주인이 누운 칸에 주인 방향으로 들어오고, 주인은 몸 없이 떠난다(재배치 없음) — 카시미어 6명 교대(「규정 맹약」)와 같은 꼴이고 같은 대기 유닛을 쓴다(정비 구역 한 칸에 유닛 하나, `battle/players.js createReserveAlly`). 맞는 오퍼레이터 = `switch_bond_id`의 맹약 중 하나를 가진(조화 포함) 주인과 같은 배치 종류(`_checkOriginBuildable`, 들어올 칸). 전투 입력 `reserve`에는 보드 기물의 교대 특질이 부르는 정비 구역 기물만 실린다(`player/round.js battleInput`).
  - 니어 더 래디언트 나이트(`chess_char_6_05`) `garrison_58`(`act3autochess_gar_effect_switchhand_triggergar`, `switch_bond_id` 카시미어·기습): `ON_OWNER_FINISH`에서 이동 같은 퇴장(`MOVE_LIKE_RESPAWN_SELF`·`_EXTERNAL` — 우리 엔진의 기습 퇴장 `'raid'`, 바로 다시 배치)만 빼고 교대, 그 뒤(`AlwaysNext` — 후보가 없어도) 자신의 활성 맹약 +`bond_add_count`(6, 정예 12), 불려 온 오퍼레이터는 `act3autochess_gar_effect_common_triggergar`의 `ON_BUFF_START`로 **자기** 활성 맹약에 같은 수. 상한 `max_add_count_per_battle`(12·24)은 오퍼레이터마다.
  - 历阵锐枪芬(`chess_char_3_21`) `garrison_223`(쓰러짐 사건) → `224`(`…switchcharinhand[trigger]`, 카시미어): `AutoChessCheckSwitchWithHand`(후보가 없으면 아무것도 안 함) → 교대 → `InstantKill`(이미 쓰러진 주인). 층은 없음.
  - [추정·CN: 두 노드는 CN 전용] 쉼표로 둔 맹약은 「그중 하나」(이 표들의 다른 맹약 필터와 같게); `switch_buildable_type`·`switch_profession_mask`는 기록에 없어 검사 안 함; 이동 같은 퇴장 말고는 모두(쓰러짐·자기 효과의 강제 퇴장) 교대; 교대는 다른 'death' 처리 뒤(우선순위 −999), 카시미어 6명 교대(−1000)보다 먼저 — 한 번 쓰러지면 한 명만 불려 온다.
- **아미야**(`chess_char_5_26`) `garrison_114`(앞 1칸에게 부여) → `garrison_235`(`act3autochess_gar_effect_ex_bond_cnt`, 「通过卫戍能力或装备提升盟约层数时，每次提升的层数额外+1（不受叠层上限影响）」, 정예 +2, 2026-11-13): 받은 오퍼레이터 자신의 특질(`'garrison'`)·장비(`'item'`) 층 획득마다 맹약마다 +`extra_cnt` — 마왕(`garrison_59`)처럼 `layerGain` 훅이라 한 판 상한이 제 몫을 뗀 뒤에 붙어 상한에 안 셈(상한에 닿아 0이 된 획득에는 안 붙음). 전에는 이 키의 처리기가 없어 아미야 특질이 아무 일도 안 했다(「가진 기물이 없다」고 적었으나 11-09에 들어온 아미야가 부여한다). [추정·CN: 효과 프리팹이 CN에만 있음] 전략·맹약 자체(우르수스 처치 임시 층)·정비 쪽 획득은 안 늘림, 부여 사본마다 따로 더함.
- 확인: `test/content/garrisons_act3.test.js`(16 — 수정 전 코드에서 모두 실패 확인; 님프 공포 셋은 2026-11-14, 실제 님프 기물의 S2 포함, 수정 전 코드에서 모두 실패 확인), `coverage.test.js`(지난 시즌 데이터로 만든 「모르는 값」을 `bond_allinrange`에서 다른 값으로), 교대는 `test/content/garrisons_act3_switch.test.js`(5 — 실제 대전 경로 하나 포함, 수정 전 코드에서 모두 실패 확인). 화면은 안 봄(숨김 시즌).

## 규정 특질 — 정비 쪽 (2026-11-11)

규정의 새 `SERVER_*` 특질 키(`content/garrisons/prep/*.js`). 숫자는 기록의 `bb`.

- **자라는 값**(`prep/shared.js growingValue`): k번째 실행(0부터)이 `count` + `delta_count` × ⌊k ÷ `n`⌋, 많아야 `count` + `max_count`. 오로라(`chess_char_3_07`, 极光) 「<获得时>【谢拉格】层数+{showtag_value_1}（每次触发后升级，至多叠加12层）」 = 쉐라그 1, 2, … 12층(활성 맹약 필요 없음 — 문구에 「已激活」 없음), 불피스폴리아(`3_13`) 「获得{showtag_value_1}次免费刷新（触发2次后升级，至多获得3次）」 = 무료 새로 고침 1, 1, 2, 2, 3, 3. 실행 수는 플레이어·특질마다 하나다 — 같은 기물 여럿, 일반·정예 기록, 팔았다 다시 산 것이 모두 같은 셈을 이어 가고, 다시 실행하는 것 — 스즈란(`chess_char_5_12`) 특질 `garrison_77`(휴식 시작에 앞 칸 1명, 정예는 2명의 「획득 시」), 스즈란 전략(`band_gain`) 지시 「御守之力」 — 도 한 번씩 센다. 카드의 「{showtag_value_1}」은 다음 실행의 값이다. 불피스폴리아는 이대로 공식과 같다(CN 서버 플레이어에게 물어 확인, 관리자 2026-11-20 — 관리자 제보는 개체마다 1, 2, 3으로 봤다). 오로라는 같은 셈을 쓴다 [추정·화면: 불피스폴리아와 같은 처리기라 같게 둠 — 오로라 자체는 따로 확인 안 함]. 시험 `test/content/garrisons_act3_meta.test.js`.
- **전투 끝의 생존자**(`SERVER_ADD_ACTIVATED_BOND_BY_ALIVE_CHAR`, `SERVER_BATTLE_FIN` → `onBattleResult`): 자기 일반 전투가 끝날 때 서 있는 오퍼레이터(결과 `unitsEnd`의 살아 있는 기물, 소환물 빼고) × `count`. 루멘(`4_06`) 이베리아·聚合(활성), 나이팅게일(`4_22`, 夜莺) `bond` `SELF` = 자기 활성 맹약, 한 번에 `max_count` 9(정예 18)까지.
- **장비 든 오퍼레이터**(`SERVER_ADD_BOND_BOARD_EQUIP_CHAR`, 휴식 끝): 제시카 더 리버레이티드(`4_14`) 보드에서 장비를 하나라도 든 기물마다(자신 포함) 빅토리아·고수 +2(정예 +4).
- **장비 진급**(`SERVER_UPGRADE_SELF_EQUIP`, 휴식 시작): 스테인리스(白铁, `4_15`) 자기 장비마다 정예판으로, 진급한 장비는 그 조각 그대로 내려와 장비 구역으로 간다(가득 차면 다섯 칸 뒤 숨은 대기열, `ctx.unequipDirect`) — 공식 녹화 BV1egWJ66Ejp(upstream 7833db21·PR #937). 이미 정예인 장비는 그대로 든다. 이 진급은 공유 장비 재고에서 두 번째 장을 가져가지 않고 기다리지도 않는다(`upgradeItem`의 `free` — 정예판은 일반 장비가 차지하던 만큼만 차지, `poolHeld`; 관리자 결정 2026-12-05, upstream 처리기와 같음. 그 전에는 다른 진급처럼 재고 문에 걸려, 그 장비의 남은 장을 다른 플레이어가 들고 있으면 특질이 아무것도 하지 않았다 — 플레이 제보 「특질이 간헐적으로 작동하지 않음」) [추정·서버: 재고가 바닥난 상태의 이 특질을 보여 주는 공식 자료 없음]. 다른 진급(정비 「다음에 산 장비 진급」)의 재고 문은 그대로. 재발 방지: `test/content/garrisons_act3_meta.test.js` 「白铁 garrison_84: the upgrade draws no second copy…」.
- **무작위 장비**(`SERVER_GAIN_RANDOM_EQUIP`, 휴식 시작): 트라고디아(`6_07`) 조달 센터 레벨 이하 장비 1개, 정예는 2개 — 개수는 문구에만 있다(`bb` 비어 있음). 정예 기물은 같은 문구(「两件」)의 기록 둘(`158_b`·`159_b`)을 가져서 첫 것만 돈다(录武官(기본 시즌 숨김 `4_15`)의 겹친 기적과 같게) [추정·자료 없음: 표에 둘 다 있고 공식 서버가 하나만 돌린다는 근거는 없음 — 문구의 개수를 따름].
- **판매가**(`PlayerState.sellPriceOf`): 기물의 판매가 = 특질이 준 그 기물의 값(`piece.sellPrice`), 없으면 기물 기록의 값(`GameData.sellPrice`). 규정은 모든 기물이 1. 정비 화면은 판매 때 받는 값(`PlayerState.sellGainOf` — 전략이 바꾼 값, 아래 샤마르)이 기록과 다르면 기물 보기의 `sellPrice`로 받아 판매 단추·정예 판매 확인에 쓴다(`ui/gameLogic/facing.js`·`ui/detailPanel.js`).
  - 海沫(`chess_char_3_04`, 하이모어 `char_4066_highmo`, 공식 한국어 이름은 사전에 없음) `garrison_27`(`SERVER_SELF_SELL_PRICE_DELTA`, 휴식 끝): 보드에 있으면 자기 판매가 +`count`(1, 정예 2), 기록 값 + `max`까지(1 + 3 = 4, 1 + 7 = 8 — 문구의 「至多为4」「至多为8」). 정예화하면 올린 값이 이어진다(2026-11-19 CN 플레이 제보: 초기화되지 않음): 합성에 쓰인 세 장이 올린 만큼(기록 값을 넘는 몫)을 모두 더해 정예의 기록 값에 얹는다(`PlayerState._mergeChess`) — 4·4·1이면 1 + 3 + 3 = 7, 정예 특질이 그 뒤 8까지 올린다. 더한 값도 정예 특질의 상한(「至多为8」)에서 깎는다(관리자 결정 2026-11-19): 4·4·4면 10이 아니라 8. 전에는 새 기물이라 1에서 다시 시작했다 [추정·화면: 「합친다」는 제보자의 추정 — 판매가 전체가 아니라 올린 몫을 더하는지 미확인]. 재발 방지: `test/content/garrisons_act3_sell.test.js`.
  - 위디(`chess_char_4_05`) `garrison_30`(`SERVER_SELF_SELL_PRICE_FIXED`, 획득 시): 판매가 3(정예 6) — 기물의 값으로 읽는다(`GameData.sellPrice`가 기록의 특질에서): 합성된 정예는 획득 시 특질이 돌지 않아도 6.
  - 旅骨(`chess_char_3_05`, 홈바운드) `garrison_28`(`SERVER_ADD_BOND_POSITION_COUNT_SELL_PRICE`, 휴식 끝): 자신과 앞 1칸 오퍼레이터(`SERVER_ADD_BOND_POSITION`과 같은 두 대상)의 활성 맹약에 각자의 판매가 × `multi`(1, 정예 2) (공식 플레이 영상에서 확인(bilibili BV1xdWV61Efg, 2026-11-11 판): 「其售出价格」의 「其」는 각 오퍼레이터 — 홈바운드 자신의 값이 아님. 휴식 전후 활성 맹약 중첩이 이베리아 25→31·정밀 0→1·결집 4→4·아케인 0→0이고, 이는 홈바운드 자신 1 + 앞 칸 판매가 5로만 맞는다(판매가가 1을 넘는 기물은 海沫·위디뿐이고 위디는 미정예 3이라 앞 칸은 정예 海沫). 앞 기물의 값이나 홈바운드의 값을 둘 다에게 주는 읽기는 이베리아가 정밀의 2배여야 해 어긋난다. 12-02 표에서 홈바운드의 기물·특질 줄은 그대로. 규정에서 다른 것은 海沫·위디뿐).
  - 쏜즈(`chess_char_5_04`) `garrison_32`(`SERVER_ADD_BOND_BOARD_SELL_PRICE`, 휴식 끝): 활성 이베리아 + 보드 기물 판매가 합 × `multi`(1, 정예 2), 많아야 `max`(12·24) — 한 라운드에 한 번이라 그대로 상한. 정비 구역·소환물은 안 셈.
  - **전략 샤마르의 교환**(대역 인형 `band_substitute` `sell_char_swap_shop_char`, 맹약 하반기 `band_vodfox` `first_sell_char_chess_exchange_char_chess_in_shop` — 같은 처리기; 2026-11-22 CN 플레이 제보): 이번 라운드 교환이 남아 있는 동안(라운드 횟수 < `count`, 정예가 아닌 기본 오퍼레이터, 상점에 팔리지 않은 오퍼레이터 카드가 있음) 기본 오퍼레이터의 판매가는 **0** — 기물 보기에 0으로 보이고 0을 받으며 상점의 무작위 오퍼레이터와 바뀐다. 판매 시 특질은 그대로 돈다(포덴코 다음 라운드 +1, 키치세이 특수 모집, 에단 오퍼레이터). 하이모어가 올린 판매가도 0으로 보이고 0을 받는다. 가지고 있는 하이모어의 올린 값은 0으로 보이는 동안에도 기물에 남아, 그 라운드의 교환을 다른 오퍼레이터로 쓰고 나면 다시 그 값으로 보이고 팔린다. 교환으로 상점에 들어간 하이모어는 카드(기물 종류)일 뿐이라 다시 사면 새 기물로 1부터 시작한다 [추정·화면: 공식에서 다시 산 하이모어의 판매가 미확인]. 위디의 고정 판매가 「售出价格为3」만 교환 뒤에 남아 3으로 보이고 3을 받으며 교환도 된다(`GameData.fixedSellPrice`) — 제보: CN 서버에서 샤마르 효과가 남았을 때 위디를 팔면 3과 상점 오퍼레이터를 받음. 교환을 쓴 뒤에는 원래 값. 보이는 값과 받는 값은 한 함수(`PlayerState.sellGainOf` → 훅 `onSellPrice`)에서 나온다(전에는 보기가 원래 값 1을, 판매가 0을 따로 셈 — 위디도 0을 받았다). 상점에 오퍼레이터 카드가 없으면 교환이 없고 원래 값으로 팔린다 [추정·화면: 그때 보이는 값]. 판매가를 읽는 특질(홈바운드·쏜즈)과 하이모어의 올림은 교환과 상관없이 원래 값(`sellPriceOf`)을 읽는다 [추정·화면: 샤마르가 남았을 때 그 특질이 0을 읽는지 미확인]. 재발 방지: `test/content/bands_act3.test.js`(「巫恋 替身娃娃 规程」), `test/content/bands.test.js`(「巫恋 替身娃娃」).
- **「每回合至多叠加N层」**(2026-11-13): 휴식 끝에 한 번 도는 특질의 `max`는 한 번에 맹약마다 주는 층의 상한 — 쏜즈와 같게. 타락사쿰(`chess_char_3_06`) `garrison_36`·클로저(`5_21`) `125`·시(`6_17`) `128`(`SERVER_ADD_BOND_METHOD` `round_gain_char`, 이번 라운드 획득 오퍼레이터 × `multi`: 16·32 / 16·32 / 24·48), 아스트젠 더 라이트체이서(`5_18`) `121`(`SERVER_ADD_BOND_ROUND_COIN_COST`, 소모 자금 ÷ 3 × `layer`: 18·36). 전에는 `max`를 읽지 않아 상한 없이 쌓였다. 안젤리나(`4_25`) `91`·`236`의 `max_layer`는 전부터 지켰다.
  - 휴식 끝 특질끼리의 차례는 보드 차례(`boardOrder`) — 海沫가 쏜즈보다 먼저면 오른 값이 그 라운드에 셈 [추정·화면].
- **가장 많은 맹약의 오퍼레이터**(`SERVER_MOST_BOND`, 2026-11-14 CN 플레이 제보): 에단(`chess_char_3_18`, `char_355_ethan`) `garrison_200` 「<售出时>随机获得一名当前人数最多盟约的干员（不高于当前调度中心等级；无法获得自身）」 = 판 뒤 구성원이 가장 많은 맹약의 오퍼레이터를 조달 센터 레벨 이하 티어에서, 에단 자신(같은 `charId`)은 빼고 하나. 두 조건은 문구에만 있다(`bb` 비어 있음) — 처리기가 문구를 읽는다. 전에는 6티어까지 뽑아 2레벨에 6티어가 나왔다(제보). 같은 키의 지난 시즌 위(余 `garrison_37`)·규정 `garrison_174`(휴식 시작)는 문구에 조건이 없어 그대로 모든 티어. 셋 모두 구성원 오퍼레이터가 없는 맹약(궁극기 `suntShip` — 보드의 정예를 모두 셈)은 후보에서 뺀다: 정예가 많아 궁극기가 가장 크면 아무것도 안 주던 것(upstream 7f698e80·PR #931 — 공식 판매 화면: 정예 3·조력 2명에서 조력 오퍼레이터).
- **특수 새로 고침**(노시스 `chess_char_4_09` `garrison_55`, `SERVER_GAIN_SPECIAL_REFRESH_BOND_CHAR`, 획득 시): 페페의 특수 새로 고침(`bands/meta.js`, 「규정 전략」)과 같이 플레이어의 **다음 수동 새로 고침**(값은 평소대로 — 문구에 「免费」 없음)이 끝난 뒤 쉐라그 오퍼레이터가 `count`(1, 정예 2) 장 이상이 되게 한다: 쉐라그가 아닌 오퍼레이터 칸을 왼쪽부터 쉐라그(조달 센터 레벨 이하)로 다시 뽑음. 플레이어 쪽 훅(`global:garrison_special_refresh`)이라 노시스를 먼저 팔아도 남는다. 둘이 쌓이지 않고 큰 수가 남는다(페페의 특수 새로 고침이 안 쌓이는 것과 같게) [추정·화면: 어느 칸을 다시 뽑는지, 쌓이는지].
- **2026-12-02 표의 새 특질 id**(`garrison_238`~`252`, 241·247은 표에 없음, + 리 `chess_char_5_19`가 받은 `garrison_40`): 모두 시즌에 이미 있는 효과 키·사건 훅을 다시 쓴다 — 새 처리기 없음. 기록의 숫자·맹약·정비 구역 조건(`conditionkey`)만으로 문구대로 돈다: 체스트넛(褐果 `1_15`) `244` 판매 시(`SERVER_CHESS_SOLD` → `onSold`, 보드·정비 구역 어디서 팔아도) 다음 라운드 자금 +1·+2; 리 `40` 휴식 끝 자금(조건 없음 = 정비 구역에서도); 플레임테일(`5_24`) `100`(카시미어 ×2)·`242`(신속 ×1), 토스카(冻河 `5_25`) `190`(우르수스, 16·32)·`246`(신속, 8·16)은 한 기물의 특질 둘이라 상한도 따로; 엔텔레키아(`5_16`) `243` 휴식 끝 자기 활성 맹약 +12·+24, W(`4_17`) `245` 활성 신속 +12·+24; 镜匠(`1_20`, `char_4169_caledo` — 12-02 새 기물, 한국어 이름 아직 없음) `252` 활성 부가 맹약(`bbStr.bond`의 12개)마다 +1, 정예는 정비 구역에서도; 우타게(`2_16`) `251` 판매가 +1·+2(3·6까지), 시데로카(铸铁 `2_21`) `250` 판매가 2·4; 데겐블레허(锏 `6_14`) `238`·불피스폴리아(忍冬 `3_13`) `239`·해럴드(`2_10`) `248` 획득 시 자기 맹약 +8·+6·+4(정예 ×2, 활성 불필요), 데겐블레허 `240` 배치마다 자기 활성 맹약 +8·+16(24·48까지); 재키(杰克 `1_12`) `249` 공격력·HP ×1.25·×1.5. 오퍼레이터 설정 상세는 이 둘 이상인 기물에서 첫 기록만 그린다(뒤 기록은 첫 문구의 일부 — ui.md 「upstream 0.3.3 화면 가져오기 — 오퍼레이터 설정」). 재발 방지: `test/content/garrisons_act3_1202.test.js`.
- **남은 것**: 없음(정비 쪽 `SERVER_*` 키는 모두 처리기가 있다 — `node tools/season-coverage.mjs act3autochess`). 2026-11-13 점검: 정비 쪽 처리기마다 기록의 `bb`·`bbStr` 키를 읽는지, 문구의 숫자가 `bb`(또는 부여·연결 특질의 `bb`)에 있는지 334개 기록 전부 — 어긋난 것은 위 `max` 넷과 전투 쪽 아미야 `garrison_235`뿐이었다(읽지 않는 나머지 키는 같은 값을 다른 곳에서 읽거나 — 위디 `price`는 판매가, `pool1…6`은 `max_pool`과 같은 풀 — 이 문서에 적은 해석: `at_root`·`bond_use_char_range`·`use_to_attackrange`).
- 확인: `test/content/garrisons_act3_meta.test.js`(6), 판매가·특수 새로 고침·에단은 `test/content/garrisons_act3_sell.test.js`(6) — 둘 다 수정 전 코드에서 모두 실패 확인. 화면은 안 봄(숨김 시즌).

## 부여된 특질은 받은 만큼 겹친다 (2026-11-11, 플레이 제보, 공식 클라에서 확인)

- **규칙**: 특질이 다른 오퍼레이터에게 주는 특질(`give_garrison_id`)은 줄 때마다 사본 하나다. 같은 등급 와파린(`chess_char_4_26`) 둘이 한 오퍼레이터를 보면
  그 오퍼레이터는 `garrison_95`를 둘 갖고 스킬을 켤 때마다 +1 +1(정예 +2 +2)을 얻는다. 한 판 상한(`max_add_count_per_battle`)은 오퍼레이터와 특질 id마다 하나로
  사본이 함께 쓴다 — 와파린 둘이어도 7(정예 14)에서 멈춘다. 일반과 정예는 id가 달라(`_a`·`_b`) 상한도 따로다(7 + 14). 파투스(`chess_char_4_20`) 둘이 같은 줄
  맨 오른쪽에게 주는 `garrison_108`(배치·몸 바꿈마다 +4, 24까지)도, 니어 더 래디언트 나이트(`chess_char_6_17`) 둘이 앞뒤로 서서 앞 사람이 받는 144·159(자기 것 +
  뒤 사람이 준 것)도 같다. 전에는 같은 id의 둘째 부여를 버려 늘 한 사본이었다(제보 「와파린 2명이 봐도 1명분」).
- **대상은 룬 키로 고른다**: 앞 칸(`give_garrison_to_front`) · 뒤 칸(`give_garrison_to_back`) · 같은 줄 맨 오른쪽(`give_garrison_to_most_right`) · 내 오퍼레이터
  전부, 자신 포함(`give_garrison_to_all`), 모두 같은 플레이어의 오퍼레이터이고 `check_bond_id`가 있으면 그 맹약 구성원만. 「자신」을 주는 갈래는 없다: 니어 더 래디언트
  나이트의 「자신과 앞 1칸에게」는 앞 1칸에게 주고, 자신의 몫은 그녀가 원래 가진 144·159다(전엔 설명 문구로 대상을 골라 자신에게도 주고 중복이라 버렸다).
- 근거(공식 클라에서 확인): 전투 데이터를 읽을 때 부여 특질은 대상의 룬 목록에 새 룬 묶음으로 덧붙고(`AutoChessBattleDataModel._GrantGarrisonToInst` →
  `AdvancedRuneHolder.AddPackedRuneData`, 이미 가졌는지 보지 않음), 부여 대상은 `_ParseGrantGarrison`이 위 네 룬 키로 고른다. 이 특질들의 전역 버프 프리팹
  (`[uc]globalbuffs.ab`의 `act1autochess_gar_*`·`act2autochess_gar_*` 10개)과 `garrison_29`의 능력 프리팹(`[uc]dynamicabilities.ab`)은 모두 `disableOverride` 1이라
  덮어쓰기 묶음 밖 — 사본마다 켜진다(sim.md 「같은 장비 둘은 둘 다 효과가 있다」와 같은 구조). 층 상한은 `AutoChessGarrisonManager`가 받은 오퍼레이터에 특질의
  `garrison_key`로 누적을 적어 두고 남은 만큼만 준다.
- [추정·CN: 규정의 `garrison_235`(「앞 1칸 오퍼레이터가 층을 올릴 때마다 +1」, `act3autochess_gar_effect_ex_bond_cnt`)는 프리팹이 CN 클라에만 있어 덮어쓰기 묶음
  여부를 못 봄 — 다른 특질처럼 사본마다로 둠]
- 코드: `content/garrisons/battle.js` `add`(부여 사본마다 인스턴스, 버프 키 `gar:<id>`·`gar:<id>#2`…, 상한 키는 공유), `effects/grants.js grantTargets`,
  `effects/stats.js`(사본마다 버프). 테스트 `test/content/garrisons_battle.test.js` 「华法琳 72 ×2 on one operator…」·「耀骑士临光 ×2 in a row…」,
  `test/content/fartooth-doll-swap.test.js` 「two 远牙 give a dollkeeper two copies…」 — 셋 다 수정 전 코드에서 실패 확인.

## 규정 机变 결정 카드 표 (2026-11-15, upstream 270cb7b1)

- **무엇**: 규정 시즌의 현상금 결정(悬赏决策) R3·R9·R11, 기밀 상점(机密商店)·전술 결정(战术决策) R11은 규정 공식 판 15개(연합 초월 `mode_multi_abyss`, bilibili BV13LWM6BEvY, 2026-11-10·11 녹화)에서 읽은 규정 자기 표로 뽑는다. 전에는 규정도 맹약 하반기 표(22판 스크린숏)로 지어져, 맹약 목록에 없는 규정 카드 6장(`enemyeffect_17_7`·`18_7`·`12_9`·`13_9`·`20_7`·`16_13`)이 결정에 나오지 않았고, 규정 R9 보스 현상금 셋(凋零骑士 `b_6`·扎罗 `b_16`·迷路的巨像 `b_18`)은 「안 본 카드」로 빠져 있었다.
- **표**: `tools/build-data.mjs ACT3_DRAFTS`(시즌별 `DRAFT_TABLES`, 표가 없는 시즌은 생성기가 멈춤), 읽은 값 `test/fixtures/official-regulation-drafts.json`. R3 목록 7개 본 것(17·18 계열과 섞인 두 목록은 7장이고 화면엔 6장, 19 계열은 6장 전부), 안 본 3개 사건은 규칙(등급 I I I II II III III, 한 계열 2장까지, III은 아무 화면에도 없던 `11_6`·`12_6`·`15_6`·`20_6`에서); R9 6묶음(나온 판 수로 고름 — 같은 리더 「假想敌：胄」 두 판이 다른 묶음); R11 현상금 5목록(한 목록에 III 둘, 13 계열 둘이 화면 그대로); 기밀 상점 6칸 = VI 고정·V 고정·나머지 넷(VI 3·V 3·IV 4·III 4·맹약의 동전 2); 전술 결정은 아군 카드만, 본 횟수 가중. 맹약 시즌 `choices.json`은 바이트 그대로.
- [추정·자료 없음: 판 15개가 정하지 못하는 것 — 안 본 R3 사건 3개의 규칙, 한 번 본 목록은 화면의 6장, 1·9판을 한 R9 묶음으로, R11 목록 수 = 본 5개, 카드 가중치 1 + 나온 횟수, 기밀 상점 칸 나누기, 전술 결정의 칸 구조 없음; 줄마다 `choices.json`의 `assumed`에 적힘]
- 시험: `test/match/regulation-drafts.test.js`(공식 화면 45장이 모두 표에서 뽑힐 수 있음, 6장이 실제로 나옴, 실제 판 경로 R3). 재발 방지: `test/match/regulation-drafts.test.js` — 시즌이 다른 시즌의 표로 지어지면 「never came」으로 실패.

## 진행 보고가 끊긴 담당 브라우저 — 서버가 일찍 넘겨받음 (2026-11-16, 플레이 제보)

- 제보: 「전투가 끝났는데 라운드가 안 끝나서 서버가 이상하다」(관전 방과 실제 판 모두). 전장마다 그 전장의 가장 낮은 자리의 접속한 사람
  브라우저가 전투를 계산하고(`clientCombat.js _authorityFor`) 일반·연합 방어 전장은 결과가 올 때까지 서버가 기다린다. 전에는 접속이 살아
  있는 담당이 보고를 멈추면 시간 제한 + 15초(`_armDeadline`, `RESULT_GRACE_MS`)까지 기다려, 자기 전투가 끝난 다른 사람들이 최대 1분쯤
  「현재 단계 종료를 기다리는 중」에 멈췄다. 보고가 멈추는 경우: 휴대폰 화면 잠금·다른 앱으로 전환(페이지는 멈추지만 WebSocket ping은
  브라우저가 받아 서버는 끊김을 못 봄), 시뮬레이션 모듈을 못 받았거나 전투를 만들다 실패한 페이지(보고도 결과도 안 보냄).
- 고침: 일반·연합 방어 전장도 보스 전장처럼 침묵 감시를 둔다 — 담당이 `b.progress`를 12초(`fields.js FIELD_SILENCE_MS`, 첫 보고 전에는 맡긴
  때부터) 안 보내면 서버가 그 전장을 넘겨받는다(`_armSilence` → `_runOnServer(f, 'silent')`). 브라우저는 전투가 도는 동안 숨은 탭에서도
  약 1초마다 보고하므로(`battle/runner.js`) 정상 담당은 걸리지 않는다. 느렸을 뿐인 페이지를 넘겨받아도 서버 결과는 같은 전투(결정적)이고,
  전투가 원래 끝날 때 풀린다. 일시정지(솔로)는 감시를 멈추고 푼 뒤 정지 시간만큼 미룬다(`pause.js`).
- 재발 방지: `test/match/clientCombat.test.js` 「a connected client that stops reporting」(감시를 끄면 60초 뒤에야 넘겨받아 실패), 기한 쪽은
  같은 파일 「keeps reporting progress but never sends its result」·`test/match/leftovers.test.js` 「solo pause」.

## 전투 포기 (관리자 결정 2026-11-18, PR #21, 공식에 없는 기능)

공식 卫戍协议에는 전투 중 포기가 없다. 기여 PR #21을 규칙까지 그대로 받았다(관리자 결정 2026-11-18 「PR 그대로」). 화면(단추·확인창·투표 배너)은
`ui.md` 「전투 포기」, 메시지 모양은 `docs/design/network.md` 「Field surrender」. 구현 `server/match/match/surrender.js`, `Battle.surrender`
(`server/sim/battle/lifecycle.js`).
- **대상은 전장 하나의 이번 전투**: `g.surrender { fieldId, battleId, op: propose|yes|no|cancel }`의 `battleId`는 그 전장의 전투 토큰(`surrenderToken`)
  이라 낡은 토큰은 다른 전투를 건드리지 못한다. 받는 때는 일반 전투·연합 방어·최종 공세·히든 코어의 전투 중뿐이고, 이미 끝났거나 결과 검증 중
  (`verifyJob`)·결과를 쥐고 있는(`heldResult`) 전장, 재시작이 정해졌거나 최종 결말 중인 판에서는 `WRONG_PHASE`.
- **투표자는 그 전장의 사람만**(`surrenderVoters(f)` = 그 전장의 `f.players`에서 AI·나간 자리·AI에게 맡긴 자리를 뺀 사람). 관전자와 다른 전장의
  플레이어는 투표하지 못한다(`BAD_TARGET`).
  - 투표자가 1명이면 화면의 확인창을 거친 제안 한 번으로 바로 포기한다. 협동 일반 전투는 전장이 사람마다 따로라(AI 팀원도 자기 전장) 늘 이 경우다 —
    혼자 포기하고, 남은 적은 아래처럼 그 사람의 누수가 되어 기존 규칙대로 팀원의 연합 방어로 간다.
  - 2명 이상(연합 방어의 도우미들, 보스 전장의 짝)이면 30초 안에 전원 동의해야 하고 제안자는 동의로 센다. 투표 중에도 전투는 계속된다. 반대·시간
    끝·제안자 취소·접속 끊김·투표자 구성 변경(AI에게 맡김 포함)은 투표를 닫을 뿐 포기하지 않는다 — 빠진 사람을 동의로 치지 않는다
    (`reconcileSurrenderVotes`). 한 번 제안한 전장은 60초 동안 새 제안을 받지 않는다(`ERR.RATE`).
  - 연합 방어 전장에서는 도우미만 투표한다. 누수를 보낸 사람은 그 전장을 지켜볼 뿐 싸우지 않는다.
- **포기하면**(`Battle.surrender`): 살아 있는 적과 아직 안 나온 적(대기열)을 모두 누수로 적는다 — 보스와 `noLeak` 적은 빼고, 대기열의 적은 연합
  방어가 가려 보도록 `spawned: false`. 처치는 주지 않고 이미 얻은 처치·자금·층수는 그대로이며 「완벽한 작전」은 아니다(`perfect` false). 브라우저가
  계산하던 전장은 서버가 같은 전투를 동의한 순간(`_fieldElapsed`)까지 조각조각 다시 돌려(`_specBattle`) 그 상태에서 포기하고, 화면의 사람들에게
  `b.end { reason: 'surrender' }`를 보내 늦게 온 보고·결과는 버린다(재동기화·관전 입장 때도 다시 보냄). 다시 돌리다 엔진 오류가 나면 지어낸 누수 없이
  빈 결과(`syntheticResult`)로 끝낸다. 솔로 일시정지 중이면 풀고 포기한다.
- **정산은 기존 규칙 그대로**: 일반 전투의 누수는 보통 누수처럼 연합 방어와 LP로, 연합 방어 전장의 누수는 누수를 보낸 사람의 정산으로(도우미의 LP는
  그대로). 보스 전장(최종 공세·히든 코어)은 늘어난 누수의 LP만큼 팀 LP가 줄고(`_teamLpLoss`) 그 전장만 멈춘다 — 다른 전장은 계속 싸우고, 공유 보스
  HP·팀 LP와 최종 승패 규칙이 결과를 정한다(모든 전장이 포기하면 리더 적을 못 쓰러뜨려 패배).
- 재발 방지: `test/match/surrender.test.js`(개인 포기의 재구성·대기열 누수·얻은 것 보존·다른 전장 계속, 공동 전장 전원 동의·전장 밖 사람 거부, AI 무투표,
  반대·취소·낡은 토큰, 만료·끊김·AI에게 맡김, 재동기화, 스트리밍·솔로 일시정지, 실제 연합 방어 두 계산 방식, 보스 짝·모두 포기 시 패배),
  `test/match/fuzz.test.js`의 `g.surrender` 생성기.

## 오퍼레이터의 광조 폭발 (2026-12-02, 공식 클라에서 확인)

- 규칙: 오퍼레이터·소환물·장치도 광조(狂躁, CN `ElementType` ANGER — 엔진 `rampage`) 게이지 1000을 가진다. 차면 15초 폭발(폭발 냉각 — 그동안 어느
  원소도 차거나 회복되지 않고, 끝나면 모든 게이지가 0, 다른 원소와 같은 길; 다른 원소 폭발 안에서 함께 터지는 경우는 아래 「한 유닛의 원소 폭발은 한 번에 하나」): 공격 속도 +50, 1초마다(첫 번은 1초 뒤) 무출처 **순수 피해** `value`를 받는다.
  `value`는 100에서 시작해 폭발 동안 그 유닛이 공격·스킬 능력을 한 번 시전할 때마다 +50(이미 600이면 그대로 — 최대 600). 한 능력 안의 여러 타격(뒤 타격
  `spell`)은 한 번만 센다. 폭발마다 100부터 다시. 키트가 묻는 길 둘: 「원소 폭발 중인가 + 어느 원소」 = `damage.js burstElementOf(unit)`(폭발 냉각 중이거나
  처리 중인 원소, 아니면 null), 폭발이 끝날 때 훅 `elementBurstEnd`(ON_EP_BREAK_FINISH, 게이지를 비운 뒤) — 칼레이도(`char_4169_caledo`) 재능
  「工匠的素养」의 「자기 원소 폭발 중, 광조면 큰 회복」. 피해 받기 훅 `takeDamage`: 방어·저항·받는 피해 배율 뒤, 보호막·限伤 앞의 계산된 값 — 핸들러가
  줄이거나(`DamageScale`) 줄이기 전 값으로 원소 손상을 낼 수 있다(칼레이도 S2 `ApplyElementDamageBasedOnDamageValue` → 30% 감소).
- 근거: 규정 템플릿 `ep_break_anger`(주인이 오퍼레이터·소환물·장치이고 아군 쪽이면 `ep_break_anger_char`, 아니면 `_enemy`)와 `ep_break_anger_char`
  (ON_BUFF_START 공격 속도 파생 버프; ON_BUFF_TRIGGER `NoSourceDamage` PURE `value`; ON_ABILITY_SPELL_ON 공격·스킬 계열이면 `[mark]` 파생 버프가 없을 때만
  공격 속도 버프·`[mark]`를 걸고 `value` < `value_max`면 `value += value_add`; ON_ABILITY_START `[mark]` 지움 — 노드 목록은 앞 노드가 실패하면 멈추고
  `IfNot`·`AlwaysNext`만 예외, research 쪽 INDEX의 `ActionUtil.RunActions`), CN 버프 표 행 `value` 100·`attack_speed` 50·`value_add` 50·`value_max` 600·발동
  1초, `ep_breakbuff_table` ANGER 15/15(관리자 쪽 버프 표 조사 「CN 표」). 수치는 CN 버프 표라 12-02 표에서 다시 대조한다. 계산된 값: 공식 클라는 피해
  조정값을 방어 계산 뒤에 만들고(`Modifier.NewDamageModifierAfterCalculate`) ON_TAKE_DAMAGE가 그 값을 본다.
- [추정·엔진: 능력 한 번 = 엔진의 `attack` 훅 한 번(같은 능력의 뒤 타격 `spell` > 0 빼고) + 스킬 능력의 시전(`skillCast`; 다음 공격으로 나가는 시전은
  그 능력 하나라 그 `attack`은 다시 세지 않음 — 2026-12-24까지 `skillStart`로 세어 `spec.attack` 시전은 둘, 'replace' 시전은 0이었다) — 공식의 능력 계열을 엔진의 두 사건으로 옮김]. [추정·엔진: `takeDamage`의 자리 — 공식은 보호막(`BlockDamage`)도 같은 ON_TAKE_DAMAGE의
  버프 차례라 정해진 앞뒤가 없음, 엔진은 보호막 앞]. 마비로 끊기는 능력 거르기(`FilterByAbilityIgnorePalsyInterrupt`)는 오퍼레이터에게 마비가 없어 두지 않음.
  원소 손상 치료 대상(`targeting.js elemTaken`, `queries.js`의 원소 부상 아군, 해럴드·에이야퍄들라 더 크비트 아스카 키트의 원소 부하)도 광조 게이지를 센다.
- 재발 방지: `test/sim/rampage-ally.test.js`(폭발 수치·첫 발동·능력마다 +50·같은 능력 한 번·최대 600·끝나면 훅이 떠남·질의·끝 훅, 실제 평타 길, `takeDamage`가
  방어 뒤 값을 줄이기 전에 봄), `test/content/bonds_act3.test.js`(적 광조).

## 한 유닛의 원소 폭발은 한 번에 하나 — 효과가 붙는 동안만 열림 (2026-12-02, 공식 클라에서 확인)

- 규칙: 한 유닛(오퍼레이터·적 모두)의 폭발 냉각은 원소와 상관없이 하나다. 냉각 중에는 어느 원소도 폭발하지 않고 어느 게이지도 차거나 회복되지 않는다
  (지금까지와 같음). 다만 폭발이 자기 효과를 거는 동안(작열의 법술 피해·침식의 물리 피해처럼 시작할 때 들어가는 타격)은 아직 냉각 전이라, 그 타격 때문에
  그 유닛에게 들어간 원소 손상은 다른 게이지를 채우고 그 원소를 **안에서 함께 폭발**시킬 수 있다 — 칼레이도 S2가 받은 피해를 자신의 광조 손상으로 바꾸는
  경우(PRTS 칼레이도 S2 备注 「可能会因此出现多种元素损伤同时爆发的情况」). 두 폭발의 효과(버프)는 각자 제 시간을 다 간다. 유닛의 「폭발 원소」(`burstElementOf`)는
  나중에 터진(안쪽) 원소이고, 냉각이 끝났다는 훅 `elementBurstEnd`는 둘 중 먼저 끝나는 쪽에서 그 원소로 **한 번** 온다.
  그 뒤 남은 폭발이 끝날 때까지(예: 작열 10초 안의 광조 15초면 10~15초)는 **냉각이 아니다**(`burstElementOf` null, `burstLock` 꺼짐 — 남은 폭발의 효과는
  제 시간까지 감): 남은 폭발의 회복이 틱마다 맨 앞에서 모든 게이지를 「최대 × 남은 시간 ÷ 길이」로 다시 써서, 그 틱 안에 남은 만큼을 넘는 원소 손상이면
  새로 폭발하고 그보다 적으면 다음 틱에 지워진다. 남은 회복이 끝나면 그때 켜져 있는 냉각(이 사이에 새로 터진 것도)이 함께 끝나 `elementBurstEnd`가 오고,
  그 냉각의 잠금은 다시 같은 사이가 된다.
  폭발 훅(`elementBurst`) 차례와 효과를 다 건 뒤는 잠겨 있고, 같은 원소는 처리 중에 다시 터지지 않는다. 그래서 작열·침식 폭발 안의 광조 폭발이면 칼레이도
  재능은 `hp_ratio_2`(재능 备注 「同时有多个元素爆发时只要包含狂躁损伤爆发即可享受更高的加成效果」), 재능 템플릿에 주기 검사는 없다.
- 근거: `Entity.EPController`가 유닛마다 하나(`recoveryType` 하나·`isInBreakRecovery` 하나). `OnElementBreak`는 냉각 중이면 아무것도 안 하고, 아니면
  `recoveryType`을 그 원소로 쓰고 폭발 버프들을 붙인 **뒤에** 냉각을 켠다(`_CreateBrokenBuff` → `set_isInBreakRecovery(true)`). 냉각을 켜면 EP_FREE_ALL
  이상 플래그가 붙어 원소 조정값이 모두 거부되고(`DoApplyModifier`), ON_EP_BREAK_START가 그때의 `recoveryType`으로 한 번 나간다. 폭발 버프
  `ep_break_fire_char`·`ep_break_water_char`의 ON_BUFF_START가 `NoSourceDamage`(법술·물리)다. 냉각은 트윈이 모든 원소의 EP를 0 → 최대로 다시 쓰다가
  끝나면 냉각을 끄고(ON_EP_BREAK_FINISH), 안쪽 폭발이 낸 트윈도 따로 돈다(바깥이 덮어쓴 `m_tween`만 냉각 속도를 받음). 트윈은 `BattleTweenMgr`가
  전투 틱 맨 앞(`BattleController.OnTick`)에서 만든 차례로 돌리고(직선, 끝나면 끝값을 한 번 더 쓰고 완료 — 완료는 다른 트윈이 남아도 냉각을 끔), 냉각이 꺼진
  사이엔 EP_FREE_ALL이 없어 원소 조정값이 들어가 EP가 0이 되면 `OnElementBreak`가 다시 연다. 칼레이도 재능 `caledo_t_1`은
  ON_EP_BREAK_START에 `IsTargetInEPBreakRecovery(_checkRecoveryType ANGER)`로 고른다. EN 공식 클라에서 확인 — 광조를 더한 CN 판은 확인하지 못했지만
  PRTS 备注 두 줄이 이와 맞다.
- 코드: `server/sim/damage.js` 머리 주석 「爆发冷却」, `elementBurst`·`resolveBurst`(`BURST_OPEN`: 효과를 거는 동안, `BURST_STATE`: 유닛의 냉각 하나와 그
  원소, 끝 훅 한 번; `TWEENS`·`openGap`·`writeGap`: 사이의 게이지 다시 쓰기 — 효과를 다 건 뒤 트윈 차례로 넣어 안쪽이 먼저, 틱 맨 앞의 예약 콜백),
  `burstLocked`. 칼레이도 `op-caledo.js` 재능(마지막 `elementBurst`의 원소, `elementBurstEnd`에서 꺼짐, 재배치 때 `burstElementOf` — 사이엔 null이라 공식처럼
  꺼짐). [추정·엔진: 엔진의 잠금 버프는 유닛 틱에서 끝나 공식 트윈 완료(틱 맨 앞)보다 한 틱 안쪽으로 늦을 수 있음; 버프가 지워질 때(죽음 등)도 그 트윈이
  끝난 것으로 봄 — 공식 트윈은 버프와 따로 돎].
- 재발 방지: `test/sim/rampage-ally.test.js`(작열·침식 안의 광조 폭발, 끝 훅 한 번, 사이의 열림·게이지 다시 쓰기·새 폭발·남은 트윈이 새 냉각을 끝냄, 훅 차례
  잠금, 같은 원소 재귀 없음, 광조·괴사 안은 없음 — 효과 창을 빼면, 사이를 안 열면 실패함을 봄), `test/content/op_caledo.test.js`(S2 + 재능 `hp_ratio_2`).

## 은신이 돌아오는 시간 (2026-12-08, 공식 클라에서 확인, 관리자 결정 2026-11-26으로 편차를 걷음)
출처: 공식 클라(EN 판) `ToggleablePassiveBuffAbility.DoSetData`(체커에 능력 블랙보드를 넘김)·`AdvancedCompoundToggleChecker.LoadData`·`OnTick`·
`ToggleablePassiveBuffAbility.Checker.UpdateNextActiveTime`, 적 프리팹(EN `battle/enm_pfb_*.ab`, 규정 전용은 CN).
코드 `server/sim/content/enemies/archetypes.js` `stealth`, `battle/blocking.js` `_stealthSwitch`, 추출 `tools/local-extract/enemy_stealth.py` →
`tools/assets/local-enemy-stealth.json` → `tools/build-data.mjs enemyStealth` → 적 기록 `stealth` `{ node, delay }`.
- **어디서 오나**: 적의 은신(隐匿)은 프리팹의 `ToggleablePassiveBuffAbility`(버프 `abnormalFlags`에 INVISIBLE 9)이고, 그 `_checker`
  `AdvancedCompoundToggleChecker`가 `_disableWhenBlocked`면 저지된 틱마다 끄고 다음 켤 시각을 「지금 + `restoreDelay`」로 미룬다. 풀린 뒤 전투 시각이
  그 시각에 닿는 첫 틱에 다시 켠다. `restoreDelay`는 `LoadData`가 정함: 능력 블랙보드의 `delay`, 없으면 프리팹의 `_restoreDelay`.
- **값**(이 모드 적 23종, 표에는 없음): 대부분 3초(PRTS 作战机制 「不被阻挡的3秒后重新进入隐匿」), 0초 — 아마추어 경연자(`enemy_10031_cnvsld`)·
  축제 재즈 연주가(`enemy_10034_cnvsax`)·가상적: 골극(`enemy_9008_acbunn`)·눈물 흘리는 사내(`enemy_2034_sythef`, `_2`도 같은 프리팹)·
  방문단 공격수 챔피언(`enemy_1389_winbab_2`), 1초 — 패밀리 멸살자(`enemy_1283_sgkill`·`_2`). PRTS 적 페이지의 「解除阻挡N秒后恢复」와 모두 같다.
  2026-12-08까지는 PRTS를 옮긴 손 표 `STEALTH_RESTORE_BY_KEY`가 0·1초만 적고 나머지는 엔진 기본 3초였다(값이 같아 동작 그대로).
  블랙보드 `delay`는 적 재능 블랙보드의 `<능력 오브젝트 이름>.delay`(우리 `T(ab, …)`, 스테이지 덮어쓰기 포함)로 읽는다 — 지금 그 키를 가진 적은 없다.
  [추정·엔진: 재능 블랙보드 키 앞머리 = 능력 오브젝트 이름 — `Combat.attack@stun`이 `Talents/Combat`에 있는 것처럼 다른 재능 읽기와 같은 꼴로 봄, 은신
  능력의 블랙보드가 어떻게 잘리는지는 안 읽음].
- **덕로드의 눈물 흘리는 사내**: 덕로드(전략, `band_ducklord`)가 바꿔 넣은 눈물 흘리는 사내(`enemy_2034_sythef_2`)도 다른 곳과 같이 0초에 돌아온다.
  2026-10-07 관리자 결정(#214)으로 1초를 기다리게 했던 편차(`DUCK_STEALTH_RESTORE`)는 관리자 결정 2026-11-26으로 걷음 — 클라가 0초를 확인했다
  (프리팹 `Talents/Combat`의 체커 `_restoreDelay` 0, 재능 블랙보드에 `Combat.delay` 없음). 스폰 꼬리표 `'duck'`은 남았지만 읽는 곳이 없다.
- 재발 방지: 원인 제거 — 추출 `enemy_stealth.py`가 프리팹 `_restoreDelay`를 읽고(다른 체커 클래스·노드마다 다른 값이면 멈춤) `build-data.mjs
  enemyStealth`가 값 없는 줄에서 멈춤. 은신 키트(`invisible.js INVISIBLE_KITS`)마다 데이터 줄이 있는지는 `test/sim/feedback2-surtr-stealth.test.js`,
  덕로드 쪽은 `test/content/feedback5-duck-restealth.test.js`.

## 훅 사슬 끊기 (2026-12-09, 운영 서버 멈춤)

- **무엇이 있었나**: 규정 솔로 판에서 하루카(`char_4202_haruka`) S2 「틈새의 반딧불」(`skchr_haruka_2`: 그녀의 치유마다 치유된 유닛 주변 적 3명에게
  치유량 × 2 마법 피해)과 아이템 「흡수자의 부리」(`chess_item_4_14_e_a`, `act3autochess_equip_acarm152`: 장착자가 피해를 줄 때마다 그 피해 × `heal_scale`
  만큼 자기 치유)를 한 유닛이 함께 가지면 치유 → 적 3명 피해 → 피해마다 치유 → …로 서로를 부른다. 치유량은 단계마다 줄지만 0이 되지 않아 훅 깊이
  제한(`MAX_HOOK_DEPTH` 32)까지 가는데, 그 제한은 넘친 한 프레임만 건너뛰고 나머지 가지는 계속 펼쳤다 — 치유 한 번이 3^32 갈래가 되어 서버가 그 판을
  넘겨받아 계산하는 동안 약 한 시간 멈췄고(같은 서버의 모든 방이 끊김), 같은 계산을 하던 플레이어의 브라우저도 멈췄다.
- **규칙**: 훅·콜백 중첩이 깊이 제한에 걸리면 그 최상위 emit·콜백 아래의 **남은 사슬 전체**를 건너뛴다(최상위로 풀릴 때까지 새 프레임을 열지 않음).
  깊이 제한 안이라도 한 최상위 아래 중첩 프레임이 `MAX_CHAIN_EMITS`(100 000)를 넘으면 똑같이 끊는다(갈래가 넓고 얕은 순환). 둘 다 시각이 아니라 횟수라
  브라우저와 서버가 같은 자리에서 끊는다. 걸리면 `hookDepth:*`·`hookBudget:*` 오류로 사슬이 남는다(같은 내용은 한 번만 기록). 코드 `battle/hooks.js
  _enterFrame`.
- **공식 클라에는 이 순환을 막는 장치가 없다**(공식 클라에서 확인 2026-12-09): 버프 사건 분배(`BuffContainer.OnAfterOutputHeal`·
  `OnAfterOutputDamage` → `Buff._RunActions` → `ActionUtil.RunActions`)에는 재진입 표시가 없고, `Context.BeginChangeGard`는 문맥 스택을
  쌓을 뿐 한도가 없으며, 버프 목록(`DoubleBufferedList`)은 겹친 순회를 세기만 하고 막지 않는다. `Entity.AddBuff` → `BuffContainer.NewBuff`는
  새 `haruka_s_2[damage]`를 넣자마자 `Buff.OnStart`(ON_BUFF_START, 피해)를 돌리고, 같은 키 쌓기·덮어쓰기는 그 **뒤**에 본다 — 그래서 같은 적이
  이미 시작 중인 것을 들고 있어도 피해가 난다. 치유 쪽도 멈추지 않는다: `Entity.OnAppliedModifier`는 HP가 가득이어도(실제 회복 `realDelta` 0)
  ON_AFTER_OUTPUT_HEAL을 내고, 하루카 S2의 `AssignModifierValueIntoBlackboard`는 깎이지 않은 치유값(`Modifier.value`)을 읽는다. 표 데이터로도
  두 노드(`FixedValueDamage` `_skipModifierEvent` false, `AdvancedApplyHeal`)는 상대 사건을 막지 않는다.
  공식에서 사슬이 끝나는 곳은 수의 표현뿐이다: 엔진의 수는 고정소수점(`FP`, 소수 32비트)이라 단계마다 약 0.07배(S2 `atk_scale_extra` 1.4 ×
  마법 저항 × 부리 `heal_scale` 0.05)로 줄던 양이 2^-32 아래에서 0이 되고, S2의 `value > 0` 필터가 그 갈래를 멈춘다 — 치유 300이면 약 11단계,
  피해 약 3^11번.
  피해·치유 식에는 정수 자름이 없다(공식 클라에서 확인 2026-12-09): `FixedValueDamage`는 블랙보드 값 × 배율을 공격값으로
  `BattleUtil.CalculateDamageByAtkWithSourceNoOnCalDmg` → `BattleFormula.CalculateDamage`에 넘기고(최소 피해 `MIN_ATK_FACTOR`도 그 값에 비례),
  `AdvancedApplyHeal`의 `BattleFormula.CalculateHeal`도 같은 식(`CalculateDamageNoEvent`)이며, 둘 다 고정소수점 곱셈과 `Max`뿐이다. 단계마다 합이
  약 0.21배(3갈래 × 0.07)로 줄어 공식 총 피해는 첫 단계 피해(치유량 × 1.4 × 3)의 약 1.27배다.
- **공식과 다르게 둔다(관리자 결정 2026-12-09, 서버 보호)**: 위 안전장치가 첫 깊이 초과에서 사슬을 끊어 첫 치유의 피해 3번과 깊이 제한까지의 한
  갈래(양은 단계마다 약 1/14 이하)만 들어간다 — 총 피해는 첫 단계의 약 1.0배(공식 약 1.27배), 하루카 S2와 부리(또는 낫, 아래)를 한 유닛이 함께 가질
  때만의 차이다.
  공식대로 끝까지 돌리면 하루카의 치유마다 사건 수십만 번이라 서버가 다시 멈출 수 있고, 끊긴 갈래를 등비 합으로 더하는 방법은 이 조합 전용
  코드(키트와 아이템을 함께 아는 곳)가 되고 갈래마다의 다른 훅은 여전히 맞지 않아 택하지 않았다.
- **이 순환을 만드는 다른 조합**(2026-12-09 전수 확인): 「흡수자의 낫」(`chess_item_6_10_e_a`)은 부리의 버프(`act3autochess_equip_acarm152_global_buff`,
  `can_double` — 스킬 중 치유 2배)를 함께 들어 하루카 S2와 같은 순환을 만들고, 같은 안전장치로 끊긴다. 맹약·규정 두 시즌의 모든 상위 기물과 각 시즌
  선발 오퍼레이터의 세 스킬에 모든 장비를 하나씩 들려(스킬 켠 채, 아군은 다친 채, 적은 계속 붙여) 40초씩 돌렸을 때 깊이 제한에 걸린 사슬은 하루카의
  치유 → 피해 → 부리·낫 치유뿐이었고, 다른 조합의 한 사슬은 수백 프레임 안(`MAX_CHAIN_EMITS`에 한참 못 미침)이었다. 안전장치는 `emit`·`_safe`
  공통이라 새 키트·장비가 같은 틱 안의 순환을 만들어도 같은 자리에서 끊긴다. 끊지 못하는 것은 틱을 건너는 순환(`after`·`every`·투사체 도착이
  다음 사건을 부르는 것 — 예약된 콜백마다 사슬이 새로 시작됨): 한 틱이 멈추지는 않지만 세대마다 갈라지면 시간에 따라 불어난다. 위 확인에서 그런
  조합은 없었다.
- 재발 방지: `test/content/haruka-beak-loop.test.js`, `test/sim/robustness.test.js`(「a branching hook loop is cut at its first trip」·
  「a wide hook tree under MAX_HOOK_DEPTH」).

## 引星棘刺 视界의 칸 (2026-12-09, 공식 클라에서 확인)

쏜즈 더 로드스타(引星棘刺 `char_1039_thorn2`) 재능 2 「视界」의 「连续6格或以上直线道路」 — 공격 속도 효과가 두 배가 되는 칸이자 칸 이펙트 `thorn2_buff`가 깔리는 칸.

- 칸을 고르는 것은 카드 재능 `Thorn2CardTalent`(`_passableCnt` 6, 재능 블랙보드 `cnt`가 덮음 — ALC-Y 2·3단계는 5)이다. 카드가 만들어질 때
  `CreateHoldDataModifier`가 `Thorn2CardModifier.PreproccesssTileInfo`를 한 번 돌리고(수정자의 `OnTick`은 아무것도 안 함) 결과를
  `ChoseTileDatas`(`tilesRow`·`tilesCol`)로 그녀의 `sharedData`에 둔다. 재능 2의 칸 오라 `CharacterSharedTileAuraAbility`(`tiles_ally`·`tiles_enemy`)는
  그 칸을 그대로 쓴다.
- 고르는 법: 전장 지도 **전체**의 가로줄을 아래에서 위로·왼쪽에서 오른쪽으로, 다음에 세로줄을 왼쪽에서 오른쪽으로·아래에서 위로 훑으며
  (`_CheckTileValidRow`·`_CheckTileValidCol`), 지상 유닛이 걸을 수 있는 칸(`Map.CheckPassable` WALK — 지형의 통과 표, 그 위에 선 것은 안 봄)이
  끊기지 않고 이어진 줄마다 그 길이가 `cnt` 이상이면 줄의 칸 전부를 고른다. 지도가 세는 칸은 `Map.CheckTileValid`(`tile_empty`가 아님 — 이 모드의
  게임 모드는 따로 거르지 않는 기본값)다. 그래서 전투 구역 밖으로 이어지는 길은 밖의 칸까지 세어 길이를 정하고, 밖의 칸도 고른다.
- 전에는 짐작으로 전투 구역(`battle.rect`) 안에서만 줄을 셌다 — 구역 오른쪽 끝(일반 전투 11열째)을 넘어 이어지는 길이 짧게 세어졌다(일반 전투의
  9행 — `act1autochess_m02`, `act2autochess_m01`·`m03`·`m04`: 공식은 6칸 이상, 우리는 5칸 이하; ALC-Y의 5칸이면 `act1autochess_m01`·`m04`도, 연합 방어는 `m02`·`m07`의 11열). 이제 키트(`op-thorn2.js roadTiles`)가 지도 전체(행 0–18, 열 전부)를 같은 순서로 훑는다.
- 시뮬 `'roadTiles'`의 `cells`는 이 차례 그대로다(가로줄 칸, 다음에 세로줄 칸은 `[x, y, 1]` — 둘 다에 든 칸은 두 번). 그리기는 `fx.md`의 引星棘刺 T2 줄.
- 재발 방지: `test/content/kits_t5.test.js` 「引星棘刺 T2 视界: the tiles are every ≥ cnt straight walkable run of the whole stage map…」(옛 규칙으로 되돌리면 실패 확인).

## 던진 사람이 쓰러진 부메랑 (2026-12-11)
루프슈터(케이퍼 `char_4100_caper`·브리지드 `char_4177_brigid`·선발 나란투야 `char_4138_narant`)가 부메랑이 나가 있는 사이 쓰러지거나 물러날 때. 공식 클라에서 확인 — 전에는 부메랑이 그 자리에서 사라졌다.
- 이 모드에서 쓰러진 기물은 그 순간 회수된다(`AutoChessBattleUtil.DestroyEntityToDummy` → `RecycleSelfImmediately`, `BObject.OnRecycle`이 `instanceUid`를 0으로). `ObjectPtr`는 그 번호를 대조하므로 투사체의 `source`와 그녀의 마운트 점이 바로 무효가 된다. 다시 배치해도 새 번호라 옛 부메랑과 이어지지 않는다.
- 투사체 프리팹은 모두 `_stopWhenSourceInvalid`가 꺼져 있어(`BounceProjectile`은 늘 거짓) 계속 난다.
  - 나가는 길: 그대로 대상에 닿아 피해를 준다. 나란투야·브리지드 S1의 튕김, 나란투야 S2의 앞으로 나아감, 브리지드 S2의 머묾도 그대로다(출처를 보지 않음). 그 뒤 돌아설 때 `Comeback`이 출처가 없으면 `Stop`을 불러 **그 자리에서 멈춘다**.
  - 돌아오는 길: `BasicMovement.GetTraceTargetMapPosition`이 마운트 점이 무효이면 마지막 자리를 주므로 **그녀가 서 있던 자리까지 와서 멈춘다**. 나란투야 S2는 그동안 지나는 적을 계속 친다.
- 멈춘 부메랑은 회수가 아니다: 나란투야 LPS-Y의 회수 수와 S3 회수 폭발은 없고(그녀의 버프라 주인이 없음), 투사체의 STOP 소리만 난다(`audio.md` 나란투야 불릿).
- 우리 코드: `ai.js throwBoomerang`(`comeBack`·`boomerangStop`), 자취 `fxgame.js stepTrails`(`lost` — 돌아설 자리에서 0.1초 기다렸다 끝내는 것은 시뮬의 `bounce`·`boomerangAhead` 사건이 조금 늦게 와도 이어 날게 하는 우리 쪽 여유)와 대체 그림 `fx/projectiles.js _stepBoomerang`. [화면 미확인]
- 재발 방지: `test/content/op_narant.test.js` 「knocked out with a boomerang out」, `test/local-patch-status-boomerang.test.js` 「a thrower gone …」.

## 무적·수면 대상에게 간 피해의 계산 (2026-12-14, 공식 클라에서 확인)

- 공식: 피해 노드는 출처의 계산을 먼저 하고 대상이 그 뒤에 취소한다 — `Nodes.AdvancedApplyDamage.Execute` → `BattleUtil.CalculateDamageBySource` →
  출처 `Entity.OnCalculateDamage`(출처 버프의 ON_CALCULATE_DAMAGE), 그다음 `Entity.ApplyModifier` → `OnTakeDamage`에서 `IsUnhurtableWithModifier`면 취소.
  그래서 무적·수면 대상을 친 피해에도 출처의 ON_CALCULATE_DAMAGE 그래프는 돈다(유키 마코토 S3 `makoto_s3_1_standin`의 약점 피해 종류와 타격 이펙트·소리,
  에이야퍄들라 CCR-Y `v035_common_addsp`의 정예·리더 대상 SP).
- 이전: `damage.js dealDamage`가 `'hit'` 훅 전에 무적·수면을 보고 바로 취소해, 출처 쪽 계산을 흉내 내는 `hit` 처리기가 하나도 안 돌았다.
- 우리: `hit` 처리기 가운데 출처의 ON_CALCULATE_DAMAGE인 것은 `battle.on('hit', fn, { calc: true })`로 단다. 무적·수면 대상이면 `damage.js unhurtable`이
  `calc` 처리기만 돌리고(같은 우선순위 차례, 출처가 있을 때만) 출처의 버프 끝 검사 뒤 취소한다(`voided` 'invulnerable' — 받는 쪽 버프는 그 전에 안 돎).
  맞는 대상이면 모든 `hit` 처리기가 전처럼 한 번씩 돈다. `calc`는 출처의 ON_CALCULATE_DAMAGE만이 아니라 취소 전에 도는 출처 쪽 것 모두다 —
  ON_OUTPUT_MODIFIER·ON_OUTPUT_DAMAGE(`Entity.ApplyModifier`가 대상 `OnTakeDamage`의 무적 취소보다 먼저 부름), 공격 능력이 피해 전에 붙이는 버프
  (`_activeBuffs`·`_additiveActiveBuffs`, `Projectile.ActionController.OnHitTarget`·`AbilityStandard.OnCastOnTarget`)와 능력 자신의 피해 종류·타격 소리.
  `onHitBy(battle, unit, fn, priority, true)` 또는 `{ calc: true }`.
- `calc`를 단 키트(2026-12-14, 버프 템플릿·프리팹으로 가림 — 공식 클라에서 확인): 유키 마코토 S3, 에이야퍄들라 CCR-Y SP·S2 법술 저항 감소(`_activeBuffs`),
  오올헤약 재능 1 침묵(`heyak_t_1[silence]` `_additiveActiveBuffs`)·S1–S3 띄움(`[hit_levitate]` `_activeBuffs`), 左乐(`char_4121_zuole`) 재능 2 SBL-Y(`zuole_e_003_talent`
  Dice → ModifySp), 우타게 S2 법술 피해, 굼·케이퍼·그레이스롯·프로방스·백파이프·데겐블레허·파죰카 S1·크루스 더 킨 글린트·클레멘티아·벨로네 S3·아이린·Stormeye 대역(`standin-acnipe.js`)의 확률 치명(`critical_stun`·
  `critical_atkscale`·`prove_t_1`·`bpipe_t_1`·`blkkgt_t_*`·`bgsnow_s_1[random_atk]`·`acnipe_t_1`·`kroos2_t_1[critical]`·`clemnt_t1[dice_damage]`·
  `demetr_s3[bonus]`·`irene_t_1` — 굴림과 그 뒤 기절·전율·스플래시), 벨로네 재능 1(`demetr_t1[def_dec]` `_activeBuffs`)·S3 마지막 대상(`[target_timer]`
  ON_OUTPUT_DAMAGE), 로고스 재능 2 표식(`logos_t_2` ON_CALCULATE_DAMAGE CreateBuff), 아로마 재능(`aroma_t_1` ON_OUTPUT_DAMAGE 표식·띄움),
  오로라 S2 한기, 브리지드 회피 쌓기(`brigid_t[evade_trigger]`), 외드레르 재능 1·S2/S3 기절(`_activeBuffs` `stun`)·S3 표식(`hodrer_s_3[damage]` 양쪽),
  이프리트 모듈·블레이즈 더 이그나이팅 스파크 S3·비비아나 모듈(타오름 폭발 대상 추가 피해), 비비아나 재능 2 보호막(`vvana_t_2` Dice), 우요우 재능 1·S2
  (`nothin_t_1`·`nothin_s_2[a]` ON_OUTPUT_DAMAGE), 패신저 재능 1(`pasngr_t_1` `_additiveActiveBuffs`), 님프 S3·텍사스 디 오메르토사·니어 더 래디언트 나이트의
  피해 종류, 위셔델 S1 소리, Stormeye 대역 S3 추가 피해 대상, 트라고디아(`phatm2_t_1` `_additiveActiveBuffs`)·비르투오사 S2(`cello_s_2[attack]`
  ON_OUTPUT_DAMAGE)의 원소 손상. 그래서 이 둘과 오올헤약 띄움에 추정으로 적었던 「피한 타격에도 실렸다」는 공식 클라로 확인됐다. 굼 재능의 기절은 전에 HP에 닿은 타격만
  따랐으나(`'damaged'`) `critical_stun`이 피해 전 CreateBuff라 이제 피하거나 취소된 타격·무적·수면 대상에도 붙는다.
- **배율도 단다**(2026-12-27, 버프 템플릿으로 가림): 출처의 ON_OUTPUT_DAMAGE·ON_OUTPUT_MODIFIER 피해 배율은 취소된 타격의 값에도 들어 있고, 빨간 「0」과 노란 「miss」가 그 값으로 치명타를 가른다(`ui.md` 「전투 화면 UI」 ④). 전투 결과는 그대로다.
  - `calc`: 거리 비례 모듈(안드레아나·파투스·르무엔·아코르트·아로마·이프리트), 파투스 S3, 시 S2, 외드레르·울피아누스의 CRU-Y, 아이린의 SWO-X, 탈룰라 재능 1, 벨로네·키치세이·네크라스·지마 더 레이징 타이드의 재능, 위(`char_2026_yu`)의 모듈, 위셔델의 주 대상 배율, 본원 술사의 PRI-X, 쉐라그 맹약, 주둔 `act2autochess_gar_eff_ab_damageScaleByBond`, 장비 넷(`…acarm063`·`acarm120`·`acarm144`·`acarm158`), 임계 유물 '대춧빛 얼굴'과 `rogue_6_relic_fight_9`. 임계 유물 '어두운 밤의 망토'·'붉은 태양의 왕관'은 같은 그래프에서 표식까지 찍어서, 이 둘만은 전투 결과도 바뀐다: 취소된 첫 타격이 세 배를 쓴 것이 된다.
  - 적의 배율·표식은 `content/enemies.js`의 `hitOut`에 적는다(`calc`: 무적·수면 대상과 빗나간 공격에도 돈다, 2026-12-27). 가상적: 군생의 표식(`accrit[critical-hit]`)과 양변의 기계의 두 배(`acfncb[first-atk-dmg-double]`, `DamageScale` 뒤 바로 `FinishBuff`)도 여기라, 취소된 첫 타격이 표식을 남기고 두 배를 쓴다.
  - 명중률로 빗나간 공격에는 `calc` 처리기만 남는다 → 아래 「명중률 감소는 한 우선순위에서 굴린다」.
  - 대상의 ON_TAKE_DAMAGE 배율에는 안 단다: `DamageScale`은 취소된 피해면 그대로 끝난다. 패신저 재능 1의 배율(`pasngr_t_1[enhance]`), 르무엔의 수배(`char_lemuen_range_aim`), W 재능 2(`cqbw_t_2`), 거리 유물(`rogue_6_damage_scale_by_distance` 등)이 이쪽이다.
  - 재발 방지: `test/sim/head-text.test.js` 「every 'hit' handler that scales what its source deals is `calc`」(예외 목록 `NOT_CALC`에 이유).
- 키트 둘도 달았다(2026-12-27): 리프레사 재능(`liesel_t`)은 둘레의 적을 공격이 나갈 때(ON_ABILITY_SPELL_ON) 센다(전: 첫 피해에서 세어, 주 대상이 무적이면 다음 대상 둘레를 셈). 카넬리안 PLX-Y(`billro_e_003_tr[interval]` ON_OUTPUT_DAMAGE)는 0.1초마다 보는 오라의 수를 그대로 쓴다. 카넬리안 S3의 표식은 무적 대상에도 쌓이고, 그 배율은 대상의 ON_TAKE_DAMAGE라 취소된 타격에 안 든다.
- 단지 않은 것: 받는 쪽 `hit` 처리기(위 받는 쪽 계산), 공식 그래프를 가리지
  못한 것(메테오라이트 재능 버프를 푸는 때 `op-meteo.js`, 비비아나 촛불 재계산 — 남는 것 없음).
- 장비·맹약·주둔·밴드(2026-12-14, 버프 템플릿으로 가림 — 공식 클라에서 확인). ON_OUTPUT_MODIFIER·ON_OUTPUT_DAMAGE는 대상 `OnTakeDamage`의 무적·수면·회피
  취소보다 먼저 돌므로, 그 그래프의 FilterDamageModifer `_filterModifierCancelled`는 그 전에 취소된 피해만 거른다 — 회피된 타격과 무적·수면 대상을 친 타격은
  센다(이전 주석의 「회피된 것은 아님」은 이 차례를 몰랐던 것). ① `hit`에 `calc`(무적·수면 대상에도): 「动能单手弩」(`act3autochess_equip_acarm150` ON_CALCULATE_DAMAGE
  Dice — 굴림), 「天马之耀」(`…acarm156`)·페가수스의 랜스(`…acarm117`) 참 추가 피해(ON_OUTPUT_DAMAGE, 무적·수면 대상이면 그 피해도 취소), 제한 가속기
  (`act1vautochess_acarm037_buff` ON_OUTPUT_MODIFIER — 위 「炎国短刀·有限加速器」의 추정이 풀림),
  패밀리 배지(`act2autochess_equip_acarm122_global_buff[end]`·`[ex]`, 거름 있음 — `[ex]`의 참 피해가 취소되면(무적·수면, 다 받는 보호막) `AdvancedApplyDamage`가
  거짓이라 그 뒤 타격 이펙트는 없고 `[ex]`가 남아 다음 일반 피해에 다시 침 — 위 「패밀리 배지」 2026-12-18), 카시미어 6 `[ex]`·시라쿠사 6 `[ex][buff]`(act2, 거름 있음 — 시라쿠사는 제 참 피해가 취소되면 `FixedValueDamage`가 거짓이라 굴림만, 공포·이펙트·소리 없음), 잠자는 후예(`act1vautochess_acarm025_buff` 회복), 약점 피해
  (`common_weak_damage_buff` ON_CALCULATE_DAMAGE `ModifyDamageType`: 듀얼 모드 기계팔 `chess_item_5_03_e`, 주둔 `act1autochess_gar_eff_chaos`, 밴드 `act1autochess_band19_buff` —
  취소된 타격의 피해 종류), `acsgnt` 설산 형태(覆雪坐定)의 FrozenBreak(`acsgnt[frozen-break]` ON_CALCULATE_DAMAGE — 빙결 해제는 `'voidHit'`에서도). ② `'damaged'`와 함께
  `'voidHit'`: 기습 수류탄(`act1autochess_acarm064_buff[core]`)·최루가스(`act1autochess_acarm058_buff`)·전율의 빅토리아 해머(`act1autochess_acarm045_buff`)·쉐라그 만년빙
  (`act1vautochess_acarm003_buff`)·「电流维式重锤」(`act3autochess_equip_acarm140`, 거름 있음)는 `items/shared.js onDamageEnemies`, 「多功能补剂」(`…acarm131`, 거름 있음), 아케인 취약(`act2autochess_bond_eff_arcane`), 주둔 마터호른
  `…firstdamgecold`·미즈키 `…attackslow`(ON_OUTPUT_DAMAGE). 받는 쪽 ON_TAKE_DAMAGE에 거름이 없는 위장복(`…acarm055`)·Misery 「消解空间」(`act3autochess_band22_buff`)도
  회피·무적·수면으로 취소된 타격에 돈다. 거름 있는 그래프도 모든 `'voidHit'`에 돈다(2026-12-17, 버프 템플릿으로 가림 — 공식 클라에서 확인): 우리 처리기 취소
  ('cancel')가 흉내 내는 받는 쪽 취소는 이 모드에서 모두 대상 ON_TAKE_DAMAGE의 `BlockDamage`(템플릿 132개 모두 ON_TAKE_DAMAGE — 횟수·법술 보호막
  `enemy_lysdb`·`enemy_acpupp`·`actrpc_t_1`)나 `CancelModifier`(변형의 베이스 α `enemy_mpplai_passive_p0`, 엔텔레키아 촛불 `entlec_a[damage_etlchi_only]`)이고
  限伤('limit')은 게임 모드 `OnEntityApplyModifier`라 둘 다 출처 ON_OUTPUT 뒤다. 출처 사건 전에 취소하는 대상 ON_BEFORE_APPLYING_MODIFIER의
  `CancelModifier`(`immune_env_damage`·`acloon_gather_attribute`·`enemy_mpascl_*` 등 15개)는 이 모드에서 아군이 적에게 낸 피해를 거르지 않는다(환경 피해,
  炎佑가 받는 원소 손상, 이 모드에 없는 적). 그래서 그 거름은 우리 취소된 타격을 하나도 빼지 않는다(전의 `outputOnVoid`를 지움; 재발 방지:
  `test/content/items_act3_battle.test.js` 「电流维式重锤 …」의 취소된 타격). 그대로 둔 것: `_filterModifierCancelled`가 있는 ON_AFTER_OUTPUT_DAMAGE·ON_TAKE_DAMAGE(「伊比利亚骨刺刀」 `…acarm133`,
  해구 실험체 `…acarm078`, 규정 아케인·이베리아·카시미어·시라쿠사·옌 6), 실제 깎인 HP를 보는 것(`…acarm132` `FilterModifierByRealDelta`, 坚守·乌萨斯 몫).
- 받는 쪽 계산(2026-12-14 공식 클라에서 확인): `BattleFormula.CalculateDamage(target, source, triggerTargetEvent, triggerSourceEvent, …)`는 출처
  `OnCalculateDamage` → 대상 `Entity.OnBeingCalculateDamage`(→ `BuffContainer.OnBeingCalculateDamage`: 끝나거나 꺼진 버프만 건너뛰고 그 버프의
  ON_BEING_CALCULATE_DAMAGE) → 계산 → 출처 `OnAfterCalculateDamage` 차례라, 받는 쪽 계산도 무적·수면 취소 전에 돈다. 그러나 이 모드의 버프 템플릿에서
  ON_BEING_CALCULATE_DAMAGE를 쓰는 것은 로고스 재능 2 `logos_t_2[core]`(`AtkAdditionUpBeforeCalcDamage`: 법술 피해의 공격력 덧셈만)와 스노우헌터 S2
  `snhunt_2[atk_up]`(배율을 고르고 `FinishBuff` — 우리는 같은 타격 안에서 배율만 고름)뿐이다(`dctwch_barrier_damage_resist`는 이 모드에 없음). 로고스의 덧셈은 숫자에
  들므로 `calc`를 단다(2026-12-27). 스노우헌터의 것은 키트가 공격 배율로 고른다.
- 취소된 피해에서도 도는 그 밖의 것(2026-12-14 공식 클라에서 확인): `Entity.ApplyModifier`는 대상 `OnBeforeApplyingModifier`(여기서 취소 이유 5면 끝) →
  출처 `OnOutputModifier`·`OnOutputDamage` → 대상 `_OnApplyingModifier`(→ `OnTakeDamage`의 무적·회피 취소와 받는 쪽 ON_TAKE_DAMAGE) 차례다. 그래서
  ① 출처의 ON_OUTPUT_MODIFIER: 불피스폴리아 재능 1 `vulpis_t_1` 추가 법술 피해는 회피·처리기 취소·限伤된 타격에도 나간다(무적·수면 대상이면 추가 피해도 같이
  취소되고 그 뒤 타이머·이펙트는 없음 — `op-vulpis.js`, `'voidHit'`의 `why`). ② 공격 능력이 피해 전에 붙이는 버프: 쏜즈 재능 1 중독(`_additiveActiveBuffs`
  `thorns_t_1`)은 회피·무적 타격에도 붙는다(`op-thorns.js`). ③ 받는 쪽 ON_TAKE_DAMAGE(`FilterDamageModifer` 없음): 버블 재능 1 공격력 감소(`bubble_t_1`)와
  S2 반격(`bubble_s_2`)은 그녀가 회피·무적·수면으로 취소한 타격에도 난다(`op-bubble.js`). 반대로 스카디 더 커럽팅 하트 S1(`skadi2_s_1[protect]`)의
  `DamageSplit`은 취소된 수정자면 거짓이라, 그녀 몫이 그녀에게서 취소되면(무적·수면) 그 뒤 `DamageScale`이 안 돌아 아군이 다 받는다(`op-skadi2.js`).
  `hit` 훅이 아니라 `'damaged'`·`'voidHit'` 훅에서 같은 처리기를 돌린다(`'voidHit'`은 `voided` — 무적·수면·처리기 취소·회피·限伤).
- 취소된 수정자에서 안 도는 것(2026-12-14 공식 클라에서 확인): `Entity.ApplyModifier`는 대상 `_OnApplyingModifier` 뒤 수정자가 취소되지 않았을 때만
  출처 `OnBeforeTargetApplyModifier`(ON_BEFORE_TARGET_APPLY_MODIFIER) → 게임 모드 검사 → `DoApplyModifier` → 대상 `OnAppliedModifier`(ON_APPLIED_MODIFIER)를
  부른다. 그래서 이 둘에 단 그래프는 회피·무적·수면·처리기 취소된 타격에 안 돈다.
- 키트 `'damaged'` 처리기 ①(이름 a~h, 2026-12-14, 버프 템플릿·프리팹으로 가림 — 공식 클라에서 확인). 같은 처리기를 `'voidHit'`에도 거는 공용 도우미는
  `kits/shared/tier1.js onDamagedOrVoid`(`'voidHit'`은 `amount` 0·`why`를 단 `damaged` 꼴로, `invulnerable: false`면 무적·수면 것은 건너뜀). ① `'voidHit'`에도:
  아오스타(`char_346_aosta`) 재능 출혈(`aosta_t_1` `_additiveActiveBuffs`), 아스카론(`char_4132_ascln`) 재능 1 死亡拘审(`ascln_t_1` ON_OUTPUT_DAMAGE — 보호막이 다 받은 타격의 `amount > 0` 검사도 뺌),
  파죰카(`char_4055_bgsnow`) 「타자기」의 방어력 감소(`bgsnow_subbow_token[debuff]` ON_CALCULATE_DAMAGE), 카넬리안(`char_426_billro`) S2 정지·속박(`_activeBuffs`), 블루포이즌(`char_129_bluep`) 재능 중독(`bluep_t_1`
  `_additiveActiveBuffs`), 클릭(`char_328_cammou`) S2 기절(`cammou_s_2` `_activeBuffs`), 벨로네(`char_4037_demetr`) S3 대상 타이머(`demetr_s3[target_timer]` ON_OUTPUT_DAMAGE), 테리토리야(`char_4246_dminon`) S3 확산(`dminon_s_3[spread]`
  ON_TAKE_DAMAGE 거름 없음 — 전의 `'dodge'`만이 아니라 무적·수면·처리기 취소·限伤도; 2026-12-26부터 지상 적의 반격·반사 피해에도 확산), 에단(`char_355_ethan`) 재능 속박·S1 중독(`_additiveActiveBuffs`·`_activeBuffs`), 엔텔레키아(`char_4010_etlchi`)
  재능 1 법술 지속 피해(`etlchi_t_1[magic_dot]` ON_OUTPUT_MODIFIER — 최대 HP 훔치기 `[steal]`은 ON_BEFORE_TARGET_APPLY_MODIFIER라 그대로 `'damaged'`만),
  노시스(`char_206_gnosis`) 재능 한기(`c2e_cold` `_additiveActiveBuffs`), 그레이 더 라이트닝베어러
  (`char_1027_greyy2`) 재능 정지(`greey2_t_1` `_activeBuffs`), 호시구마(`char_136_hsguma`) S2 반격(`inverse_damage` ON_TAKE_DAMAGE — 그 `InverseDamage` 노드의 `_filterModifierCancelled`가
  거짓이라(`Nodes.InverseDamage.Execute`는 그 값이 참일 때만 취소된 수정자를 거름) 재능 「전술 장갑」 막기·무적·수면으로 취소된 타격에도).
  무적·수면 것은 빼고(그 피해도 취소, 뒤에 남는 것 없음): 안젤리나 더 멜로우 위시(`char_1015_aglna2`) 재능 1 추가 피해(`aglna2_t_1[self]` ON_OUTPUT_MODIFIER — 전의 `'dodge'` 대신).
  로드 모듈 LOR-X 여섯은 `hit`(피해 앞)에서 — `diy.md` 「부가 대미지 되먹임」. ② `hit`의 `calc`로 옮김(ON_CALCULATE_DAMAGE): 아미야(의료, `char_1037_amiya3`) S1 치료(`amiya3_s_1`), 오올헤약
  (`char_4027_heyak`) CCR-Y SP(`heyak_e_003[sp]` = `v035_common_addsp`). 그대로 둔 것: `_filterModifierCancelled`가 있는 올가 S2(`alga_2[try_add]`), 피해 값을 보는 Miss.Christine S1·에벤홀츠
  MSC-Δ·엔텔레키아 촛불·가비알 디 인빈서블 S3, HP를 보는 엔텔레키아 재능 2, ON_APPLIED_MODIFIER인 첸 더 던스트릭 재능 2·하루카 재능 1, 처치를 보는 W(`char_113_cqbw`) SP, 거름 없는 ON_TAKE_DAMAGE이지만
  `IfModifierTarget`이 취소된 수정자를 거르는 W ART-Y 공격력 누적 해제(`cqbw_e_003_t` — src rules/diy.md 「선발 추가 W·오올헤약·클로저」),
  파투스 재능 1(아래 줄), ON_AFTER_OUTPUT_DAMAGE인 파투스(`char_430_fartth`)
  모듈 SP(`fartth_e_trait[SP]` — 아래 줄, 처음에 `'voidHit'`에도 달았다가 되돌림).
- 출처의 ON_AFTER_OUTPUT_DAMAGE는 취소된 수정자에 안 돈다(2026-12-14, 공식 클라에서 확인): 그것을 부르는 곳은 대상 `Entity.OnAppliedModifier`(출처의
  `BuffContainer.OnAfterOutputDamage`)이고, 그 함수는 `Entity.ApplyModifier`가 취소되지 않은 수정자의 `DoApplyModifier` 뒤에만 부른다. 그래서 거름이 없어도
  회피·무적·수면·처리기 취소된 타격에는 안 돈다 — 아이린(`char_4009_irene`) 재능 1의 관통 충전(`irene_t_1` ON_AFTER_OUTPUT_DAMAGE
  `FinishDerivedBuff`)은 회피된 타격에 안 쓰인다(그대로), 파투스 모듈 SP(`fartth_e_trait[SP]`, 거름 없음)도 취소된 타격에 안 준다(`'damaged'`만). 장비·맹약·주둔·밴드에서
  `'voidHit'`·`calc`를 단 처리기(위 목록)는 템플릿이 모두 ON_CALCULATE_DAMAGE·ON_OUTPUT_MODIFIER·ON_OUTPUT_DAMAGE·ON_TAKE_DAMAGE다 — 규정의 아케인·카시미어·시라쿠사 6
  (`act3autochess_bond_eff_arcane`·`…_kazimierz_power[ex_damage]`·`…_siracusa_power`)은 ON_AFTER_OUTPUT_DAMAGE이고 `'voidHit'`이 없다. 재발 방지:
  `test/content/kits_alt_t4.test.js` 「远牙 module DEA-Y: a hit its target dodges or takes while 无敌 gives no SP」.
- 파투스(远牙 `char_430_fartth`) 재능 1 凝神(2026-12-17, 공식 클라에서 확인): 프리팹 `Talents`의 `ToggleablePassiveBuffAbility`(`fartth_t_1`)와
  `AdvancedCompoundToggleChecker`(`_disableWhenAppliedModifier`·`_disableWhenAppliedDamageModifier`, `_isInitToggled` 거짓, 재능 블랙보드 `delay` 10 =
  다시 켜지는 시간). 능력이 붙을 때(배치) 꺼진 채 다음 켜짐 = 그때 + `delay`이고, 검사기는 주인의 사건 10(`Entity.OnAppliedModifier`)에서
  `Modifier.get_isDamage`(피해 종류가 NONE·HEAL이 아니고 대상이 HP)이고 `realDelta` ≠ 0인 수정자마다 끄고 다음 켜짐을 지금 + `delay`로 미룬다.
  `OnAppliedModifier`는 취소되지 않은 수정자에만 오므로 회피·무적·수면·다 받는 보호막·처리기 취소·限伤된 타격은 다침이 아니고(`'damaged'`만),
  원소 손상(대상 EP, `isElementDamage`)도 아니다. 전에는 배치하자마자 켜졌고 원소 손상에도 꺼졌다(`op-fartth.js`). 流失은 PRTS대로 다침이 아님(공식 수정자 꼴은 안 읽음).
  재발 방지: `test/content/kits_t4.test.js` 「远牙 S3 …」.
- 키트 `'damaged'` 처리기 ②(이름 i~o, 2026-12-14, 버프 템플릿·프리팹으로 가림 — 공식 클라에서 확인). ① `'voidHit'`에도(`onDamagedOrVoid`): 이네스(`char_4087_ines`)
  S3 피해마다 코스트(`ines_s_3` ON_OUTPUT_DAMAGE — 보호막이 다 받은 타격의 `amount > 0` 검사도 뺌), 제시카 더 리버레이티드(`char_1034_jesca2`) 재능 2 방패의 SP
  (`jesca2_t_2[sp]` ON_TAKE_DAMAGE 거름 없음), 페넌스(`char_4065_judge`) 재능 2 반격(`judge_t_2` `InverseDamage` `_filterModifierCancelled` 거짓 — 보호막이 있을 때),
  쉐라(`char_4013_kjera`) S2 본체 공격 한기(`kjera_s_2` `_activeBuffs`; 2026-12-23부터 `hit`의 `calc`에서 피해보다 먼저 — 「驭械术师 평타」), 크루스 더 킨 글린트(`char_1021_kroos2`) 재능 화살의 기절(Default 모드 재능 능력 `_activeBuffs` `stun`),
  레싱(`char_4011_lessng`) S1 준비 표시 끝(`lessng_a[s1_eff]` ON_OUTPUT_DAMAGE), 유키 마코토(`char_4217_makoto`) S2 공포(`_activeBuffs` 첫째 `makoto_s2_fear_possibility`),
  무에나(`char_4064_mlynar`) 재능 2 반격(`mlynar_t_2[inverse]` `InverseDamage` 거름 없음), 토가와 사키코(`char_4182_oblvns`) 재능 2 피버(`oblvns_t_2[fever]` ON_OUTPUT_DAMAGE —
  `amount > 0` 검사도 뺌), 모피어스(`char_4152_morphs`) 재능 2 관통 쌓기·S2 수면 굴림(`morphs_t_2`·`morphs_s_2[damage_sleep]`·`[token_sleep]` ON_OUTPUT_DAMAGE — 噩梦가 깨는
  데 쌓는 피해 값은 그대로 `'damaged'`). 무적·수면 것은 빼고(그 피해도 취소): 디아만테(`char_499_kaitou`) S1/S2 붕괴 대상 추가 피해(`kaitou_s_1[ep_damage]`·`_s_2`
  `_activeBuffs`), 님프(`char_4146_nymph`) S1 같은 추가 피해(`nymph_s_1[ep_damage]`), 무에나 S3 표식 참 피해(`mlynar_s_3[aura]` ON_TAKE_DAMAGE, `_filterModifierCancelled`
  거짓). 레싱 재능 2 공격력(`lessng_t2` ON_TAKE_DAMAGE 거름 없음)은 `hit` 처리기에 더해 무적·수면 `'voidHit'`에도. ② `hit`의 `calc`로 옮김: 로고스(`char_4133_logos`)
  CCR-Y SP(`logos_equip_003[sp]` = `v035_common_addsp` ON_CALCULATE_DAMAGE). ③ 처리기 밖에서 함께 고친 것: 메커니스트(`char_4230_mcnist`) S2 보호막 폭발의
  전율은 `AOEDamage`의 `_buffs`(`disarmed_combat`)라 피해보다 먼저 붙는다(`Nodes.AOEDamage._DoAoeBuffAndDamage`) — 전에는 회피한 적을 뺐다. 뮤엘시스
  (`char_249_mlyss`) S3 원거리 유동체의 속박은 `mlyss_s_3[token_buff_range]` ON_ABILITY_SPELL_ON(공격 능력을 쏠 때 주 대상에)이라 피해가 아니라 공격(`'attack'`)에서 —
  전에는 맞은 타격 뒤. 그대로 둔 것: ON_BEFORE_TARGET_APPLY_MODIFIER인 이네스 재능 1·나란투야(`char_4138_narant`) 재능 1 훔치기·님프 재능 1, ON_APPLIED_MODIFIER인 나란투야 LPS-Y 「다치지 않음」,
  피해 값·HP를 보는 이프리트(`char_134_ifrit`) BLA-D·디아만테 S1·로고스 CCR-Δ·뮤엘시스 TAC-D·탈룰라(`char_4247_oxi`) 재능 1·쥐(`char_4221_ju`) 재능 1, 보호막 흡수(`BlockDamage`는 취소된 수정자에 안 함)를 보는 페넌스
  재능 1 이펙트·머드락(`char_311_mudrok`) 층·메커니스트 보호막, 피해 0이 아닌 것만이라는 PRTS 备注의 리스캄(`char_107_liskam`) 재능, 이미 `'voidHit'`을 단 미니멀리스트(`char_4054_malist`)·리(`char_322_lmlee`) S2.
- 키트 `'damaged'` 처리기 ③(이름 p~z·대역·공용, 2026-12-14, 버프 템플릿·프리팹으로 가림 — 공식 클라에서 확인). ① `'voidHit'`에도(`onDamagedOrVoid`, 무적·수면 포함):
  팔라스(`char_485_pallas`) 재능 2 치료(`pallas_t_2`·모듈 `pallas_e_t_2[trigger]` ON_OUTPUT_DAMAGE), 페페(`char_4058_pepe`) S3 스플래시 기절(S3 공격의
  `_activeBuffsToSplashTarget` — `MeleeAttackWithSplashDmg.OnCastOnTarget`도 `AbilityStandard.OnCastOnTarget`으로 버프를 피해보다 먼저 붙임), 필라에(`char_4148_philae`)
  S2(`philae_s_2` ON_TAKE_DAMAGE 거름 없음), 체르니(`char_4047_pianst`) 재능 1 반격·S2 쌓기·AST-X 받는 쪽(`pianst_t_1`·`pianst_s_2_buff_2` — FilterDamageModifer·InverseDamage
  `_filterModifierCancelled` 거짓 — `common_damage_on_take_damage`), 맹약·서포터 오퍼레이터(`char_616_pithst`) 재능 원소(`pithst_t_1` ON_OUTPUT_DAMAGE — 보호막이 다 받은 타격의 `amount > 0`
  검사도 뺌; 무적·수면 대상이면 엔진의 원소 길이 안 받음), 리드 더 플레임 섀도우(`char_1020_reed2`) 灼痕(`reed2_t_1` ON_OUTPUT_DAMAGE Dice), 산크타 믹사파라토(`char_4194_rmixer`) S3 반격
  (`rmixer_sk3` ON_TAKE_DAMAGE 거름 없음), 로즈몬티스(`char_391_rosmon`) S2 기절(`rosmon_s_2[stun]` `_activeBuffs`), 프라마닉스 더 프레리타(`char_1046_sbell2`) 재능 2 한기
  (`sbell2_t2[hit_cold]` ON_TAKE_DAMAGE 거름 없음), 텍사스 디 오메르토사(`char_1028_texas2`) S1 침묵·지속 피해(`_additiveActiveBuffs`), 쏜즈(`char_293_thorns`) S2 가시(`thorns_s_2`
  `_filterModifierCancelled` 거짓), 언더플로우(`char_4137_udflow`) 재능 지속 피해(`udflow_t_1` `_additiveActiveBuffs`), 울피아누스(`char_4145_ulpia`) 재능 2 치료(`ulpia_t_2`
  ON_TAKE_DAMAGE 거름·값 검사 없음 — `amount > 0`도 뺌), 벤델라(`char_494_vendla`) S2 반격(`vendla_s_2` 거름 없음), 라플란드 더 데카덴차(`char_1038_whitw2`) 재능 1 드론 침묵
  (`whitw2_t[try_silenced]` 드론 능력의 `_activeBuffs`), 위(`char_2026_yu`) S1 반격 원소·S3 불벽 원소(`yu_s_1[inverse_damage]` 거름 없음, `yu_s_3[ally]` `_filterModifierCancelled` 거짓 —
  `amount > 0`도 뺌), 좌락(`char_4121_zuole`) 재능 2 기본형 SP(`zuole_t_2` ON_OUTPUT_DAMAGE)·S3 보호막(`zuole_s_3` ON_OUTPUT_DAMAGE), 로드·샤프 대역(`standin-sharp2.js`)
  LOR-X 유실(`sharp2_e_t_1` ON_OUTPUT_DAMAGE — 유실은 무적을 무시), Misery 대역(`standin-acspec.js`) S3 끌기·정지(`skchr_acspec_3` [Pull]의 `MeleeAttack` `_activeBuffs`와
  같은 물체의 `PullCastTargets` — 그 `OnCastOnTarget`은 피해를 보지 않고 끌기를 시작), 무사 특성 치료(`professions.js installMushaHeal` — `utage_trait`·`helage_trait`·`zuole_trait`
  ON_OUTPUT_DAMAGE: 회피된 타격에도 치료), 전략 「自愈」(`act1autochess_debuff_3` ON_TAKE_DAMAGE FixedValueHeal, 거름·값 검사 없음 — `choices.js`, `amount > 0`도 뺌),
  「염의 가호」(炎佑 `enemy_9012_acloon`, `acloon_element` ON_OUTPUT_DAMAGE — `tokens.js`, `amount > 0`도 뺌). 무적·수면 것은 빼고(그 추가 피해도 취소): 체르니 AST-X
  주는 쪽(`common_damage_on_output_damage` ON_OUTPUT_DAMAGE), 티티(`char_4056_titi`)
  재능 정지 대상 추가 피해(`titi_t_1[passive]` ON_OUTPUT_DAMAGE `_filterModifierCancelled` 거짓), 비질(`char_427_vigil`) S3 저지 대상 추가 피해(`vigil_s_3[buff]` S3 공격의 `_activeBuffs`
  AdvancedApplyDamage — 키트와 `tokens.js` 늑대의 관리 안 되는 꼴). 그대로 둔 것: ON_AFTER_OUTPUT_ELEMENT_DAMAGE `FilterModifierByRealDelta`인 트라고디아(`char_1042_phatm2`) S3,
  ON_AFTER_OUTPUT_DAMAGE인 산크타 믹사파라토 재능 1(`rmixer_t1`)·쏜즈 LOR-Δ(`thorns_e_003_tr`)·벤델라 특성(`vendla_tr`)·비비아나(`char_4098_vvana`) AFT-D 원소(`vvana_t_1[self]`),
  피해 값을 보는 로즈솔트(`char_4163_rosesa`) S2 출혈(`rosesa_s_2[ally]` DamageScale), ON_BEFORE_TARGET_APPLY_MODIFIER인 비나 빅토리아(`char_1019_siege2`) 재능 2 전율, HP를 보는 좌락 재능 1, 이미 `'voidHit'`을 단
  레코드키퍼(`char_4196_reckpr`)·쏜즈 재능 1·스카디 더 커럽팅 하트·불피스폴리아, 모든 선발 기물이 손으로 쓴 키트라 닿지 않는 `generic.js` 반격(`tools/kit-coverage.mjs` 283/283).
- 재발 방지: `test/content/items.test.js` 「… on a hit its target cancels」, `test/sim/void-hit-event.test.js` 「a hit on a 无敌 / 沉睡 target runs the source's `calc` hit handlers」·「a 无敌 target still gets what the source's ON_CALCULATE_DAMAGE puts on」·「结城理 … on a 无敌 enemy」·
  「a cancelled hit still runs what comes before the cancel」(네 개: 泡泡·棘刺·酒神, 阿斯卡纶·霍尔海雅, 逻各斯·斥罪, 深巡·乌尔比安), `test/content/op_irene.test.js` 「T1 审判之火 vs a ground enemy …」(회피된 타격은 충전을 안 씀).

## 정비 때의 능력치 카드 (2026-12-25)

- **무엇**: 정비 중 오퍼레이터 카드의 「개전 시」 수는 우리 기능(`feat`)이고, 같은 시뮬로 만든 전투를 시작만 하고 읽는다(`Match._unitStatsOf`, 깃발 `statsPreview`·`prebuiltInterval` 0). 카드의 설명대로 장비·맹약 중첩·특질·전략·기변을 세고 스킬은 세지 않는다. 실제 전투는 이 깃발을 모른다.
- 배치하자마자 저절로 켜지는 지속 스킬(`activateOnDeploy`: 우타게 S2, 그라벨 S1, 텍사스 디 오메르토사 S3, 선발의 레싱 S2 등)은 카드 전투에서 켜지지 않는다(`skills.js reset`). 끝없는 패시브 스킬은 센다. 그전에는 그라벨의 방어력이 309가 아니라 1144로 나왔다.
- 전투를 여는 순간에 예약된 일(`after(0)`과 바로 도는 `every`)은 카드에 들어간다: 전투 시작 때 얻은 중첩이 올리는 능력치(포식이 올린 `에기르`의 최대 HP), 나오자마자 찾는 재능 오라(포덴코·스와이어의 공격력, 사일런스·에이어스카르페의 공격 속도, 민트의 방어력). 전투 시작 훅의 앞과 뒤에 한 번씩 `_runScheduled`를 부른다. 최대 HP가 바뀌면 HP는 비율을 지킨다. 주기가 한 번 지나야 처음 도는 오라(안젤리나의 공격 속도 등)는 카드에 없다.
- 무작위 아군 한 명에게 주는 재능(엑시아 「천사의 축복」, 로즈몬티스 「안정된 감지」)은 카드에서 아무도 고르지 않는다: 누가 받을지는 전투가 정한다. 본인 몫은 나온다. 무작위 유물도 같다(「임계의 유물」).
- 재발 방지: `test/match/unitStats.test.js`(「sweep: …」이 기물과 선발의 스킬 전부를 훑음 — 켜진 지속 스킬, 전투 씨앗에 따라 바뀌는 카드).

## 배치 뒤 지속 패시브의 창 (2026-12-14)

- **규칙**: 스킬 표의 `PASSIVE`·`ON_DEPLOY`이고 지속(`duration`)이 있는 스킬(「部署后 …」)은 배치마다 그 지속 동안 도는 스킬이다 — 키트는 `kind: 'duration', activateOnDeploy: true, spCost: 0, spType: 'none', trigger: 'NEVER'`로 쓴다(野鬃 S1·缄默德克萨斯 S1–S3·伊内丝 S3·耀骑士临光 S2·Misery(`char_615_acspec`) S1/S2 대역과 같은 꼴). 그래야 'skill' 켜짐·꺼짐 사건과 스냅숏 `UF.SKILL`이 그 창을 화면에 알린다: 그리기는 스킬 모드의 클립을, 소리는 그 모드의 공격·시작 소리를 낸다(늦게 들어온 화면은 `UF.SKILL`로 — `audio.js syncRunningSkills`). `kind: 'passive'`로 쓰면 시뮬이 죽을 때까지 켜 두고 화면에는 아무것도 안 보낸다(`skills.js _startPassive`, `snapshot.js flagsOf`).
- 레싱(`char_4011_lessng`, 오퍼레이터) S2 「虔修对决」(18/21초)가 그렇게 쓰여 있었다: 키트 버프 `skill:lessng:duel`이 창을 셌지만 화면은 몰라서 모델은 배치 내내 S2 모드(`Skill_2_Idle`·`Skill_2_Loop`)에 머물렀고, S2 모드의 공격음(`p_atk`·`p_imp_shpbygrd_h`)·시작음(`b_char_atkboost`)·이펙트(`lessng_skill_02_start`·`_hit`·`_buff`)가 안 났다. 시뮬도 창 뒤 공격을 S2 클립 시간(`Skill_2_Loop`, 타격 0.300초)으로 쳤다 — 이제 창 뒤는 기본 `Attack`(0.467초). 공식(공식 클라에서 확인): `skchr_lessng_2` `_defaultModeIndex` 1로 배치부터 S2 모드, `lessng_s2[switch_mode]`가 ON_BUFF_FINISH에 모드 0으로(`_restartFSM`), 스킨 믹스 `Skill_2_Loop`/`Skill_2_Idle` → `Attack`/`Idle` = `Skill_2_End`. 그리기 쪽은 `render.md` 「Spine 클립 커버리지」(`anim-keys.mjs modeEndsWithSkill`).
- 재발 방지: `test/sim/deploy-passive-window.test.js`(기물의 스킬·보충 대역 스킬·선발 스킬 전부를 훑음), `test/render/lessng-s2-window.test.js`.

## 임계 사다리 (2026-12-22, 관리자 결정 2026-12-18·2026-12-21)

- 공식에 없는 단계식 상위 난이도(`feat`, 방·프리셋은 `docs/rules/ui.md` 「규칙 모드 — 임계」). 단계 n은 초월 위에 1..n단계 규칙을 **1라운드부터 끝까지 모든 적에게** 얹는다. 단계 차이는 수치뿐이다. 수치는 [ASSUMED·자료 없음: 공식에 없는 난이도 — 관리자 플레이 모델로 잼, 잰 값은 `docs/BALANCE.md` 4절].
- 표는 한 곳 `shared/ruleset.js ASCENSION_LADDER`다: A1 공략 전술 XL(`aceffect_enemy_19`, 공격력 +10%·최대 HP +8%, **리더 제외**) · A2 리더 HP · A3 공략 전술 XLVII(`aceffect_enemy_26`, 공격력 +5%) · A4 리더 HP · A5 적 전원 공격 속도 +10(리더 포함) · A6 리더 HP · A7 공략 전술 XXXV(`aceffect_enemy_15`, 최대 HP +4%·공격 속도 +5) · A8 리더 HP · A9 공략 전술 XXXIX(`aceffect_enemy_18`, 공격력 +10%)가 XLVII를 **대신함** · A10 리더 HP. 리더 HP(공유 풀 배율)는 솔로 ×1.1 / 1.2 / 1.3 / 1.4 / 1.5, 협동(4인·8인) ×1.2 / 1.4 / 1.6 / 1.8 / 2.0이고 앞 단계 값을 바꾼다.
- 적 효과는 규정(`act3autochess`)의 ENEMY 효과다: `tools/build-data.mjs ascensionConfig`가 규정의 생성된 `effects.json`에서 그 효과의 id·종류·버프를 그대로 맹약 `config.json ascension.effects`에 싣는다(규정을 먼저 빌드, 없는 id면 빌드가 멈춤; 이름·설명은 싣지 않음 — 규정은 CN 전용이라 맹약 EN 겹침 번역에 없다, 이름은 규정의 `effects.json`·겹침 번역). 매치는 `server/match/gamedata.js ascensionScales`가 그 단계의 규칙을 `enemyEffectStep`으로 접어(라운드 효과와 같은 길) `enemyScale`(리더 아닌 모든 적: 호위·특훈 적 포함)·`leaderScale`(최종 공세·히든 코어 리더와 그 소환물: `leaders: false`인 효과 빼고)·`bossHpMul`(리더 풀)에 곱한다. 체력 효과는 빈도 물체(器物 타격 횟수 적)를 뺀다: 그 버프의 `enemy_exclude`가 그 시즌 보급라인 II의 목록을 다 가져 `supplyHp` 몫이 되고, `archetypes.js times`가 그 몫을 다시 뺀다. 레코드가 없는 데이터로 임계 매치를 돌리면 멈춘다(조용히 공식 수치로 돌지 않게).
- 다른 프리셋의 매치는 단계가 와도 그대로다(`Match.ascension`은 임계 프리셋에서만). 세 회차(카드·유물)는 아래 「임계 세 회차의 카드」, 유물의 효과는 「임계의 유물」.
- 측정 도구(관리자 노트의 임계 측정 도구)는 이 표를 `GameData.ascensionScales`로 읽는다.
- 재발 방지: `test/match/ascension-ladder.test.js`(단계 규칙, 실린 레코드, 단계마다 모든 라운드의 적·리더 배율과 리더 풀, 보스 웨이브, 실제 경로), 골든 `asc-solo-ABYSS-13-A10-boosted`·`asc-coop2-ABYSS-15-A5-boosted`.

## 임계 세 회차의 카드 (2026-12-23, 관리자 결정 2026-12-12 ~ 2026-12-23)

- 공식에 없는 기능이다(`feat`). **임계 매치에서만**(단계와 상관없이) 4·7·10라운드 정비 첫머리에 개인 선택이 두 번 이어진다: 적 강화 카드 3장 중 하나 → 고른 카드 등급의 유물 3개 중 하나. 고르기 전에는 준비 완료가 거절된다. 상점·배치는 그동안에도 된다. 교편(教鞭)의 개인 선택과 같은 자리(`ps.personalChoice`, `kind` `enemyCard` → `relic`, `g.choice { idx, choiceId }`)이고, 열린 동안 교편은 쓸 수 없다. 코드는 `server/match/match/ascension.js`.
- 유물의 표·전투까지 가는 길은 아래 「임계의 유물」. 그 등급에 줄 유물이 없으면 둘째 선택을 열지 않는다.
- 카드표는 한 곳 `shared/ascensionCards.js ENEMY_CARDS`다(회차·등급·축·이름·수치, 서버·화면·측정 도구가 같이 읽음; 카드마다 잰 값은 `docs/BALANCE.md` 4절). 걸리는 라운드는 `ASCENSION_PICKS`(4–6 / 7–9 / 10–13; 3회차 것은 리더 라운드의 호위에도, 아래 「리더 라운드의 카드」). 그 라운드에 걸리는 카드는 `Match.activeEnemyCard(ps, round)`. 등급 1·2·3은 그 회차에서 잰 크기(약·중·강)이고 내부 값이다: 화면에는 색으로만 보인다. 크기의 잣대는 1·2회차가 카드가 걸린 라운드의 LP 손실 증가, 3회차가 클리어율의 변화다(maintainer decision 2026-12-26, 그날 다시 매긴 등급이 지금 표). 같은 날 강 카드를 올렸다: 2회차 「지연」 −45 → −60%와 「결사의 부양자」 2마리 더하기(새 카드), 3회차 「결사의 부양자」 3 → 4마리와 「증원」 모든 행동(maintainer decision 2026-12-26: 강 카드가 강 유물에 못 미쳤다). 수치는 [ASSUMED·자료 없음: 공식에 없는 카드 — 관리자 플레이 모델로 잼; 부여의 값은 그 효과를 가진 공식 적의 것].
- **구성·내습 카드가 웨이브를 바꾸는 법**(`server/match/waves.js cardWave`): 라운드의 웨이브는 모두 같은 것(`Match.wave`)이고, 카드를 가진 플레이어의 사본만 바뀐다(`Match.waveFor(ps)` — 미리보기 `nextEnemiesFor`와 전투 `_normalOpts`가 같이 읽음, 공유 웨이브는 고치지 않음). 웨이브 틀의 자리 표시 행동(일반·정예·특수 칸)만 바뀌고, 행동의 시작 시각·경로·시간 폭은 그대로라 바뀐 마릿수를 그 폭에 다시 편다(경로가 바뀌는 것은 비행 라운드의 `내습` 바꾸기뿐, 아래). 현상 수배의 적은 바뀐 웨이브에 끼운다. 연합 방어에는 걸리지 않는다(새어 나간 적은 바뀐 그대로 넘어감). 리더 라운드는 아래 「리더 라운드의 카드」.
  - `증원`: 5마리 미만인 행동 가운데 카드의 몫(`share`)만큼을 웨이브 차례로 고르게 골라 +1마리, 공식 상한 5마리까지(`maxReplacedEnemyCount`) — 이미 5마리인 행동은 세지도 늘리지도 않는다. 1회차와 3회차 모두 모든 행동이다(maintainer decision 2026-12-26; 3회차는 그날 ½로 줄였다가 강 카드를 올리며 되돌림). 3회차는 **빈도 라운드에서만 ½**(둘째마다, 카드의 `inType`)이고, 그래서 빈도 라운드가 낀 판에도 제시한다(같은 날의 결정; 1회차 것은 그대로 제시하지 않음).
  - `정예`·`격상`: 일반 칸을 그 라운드의 정예로(절반이면 웨이브 차례로 둘째 칸마다), `격상`은 정예 칸도 특수 적으로. 마릿수는 공식 식(`replacedCount`)이고 `정예`(절반)만 원래 마릿수보다 줄지 않는다. 그 라운드에 정예가 없거나 이동 방식이 다르면 그 칸은 그대로다.
  - **일반 적과 정예가 같은 라운드의 `정예`**(절반·전부, `ONE_KIND_COUNT`; maintainer decision 2026-12-26): 공식 표에서 일반 적과 정예가 한 종류뿐인 특훈 적 다섯(더블린 정예 불꽃 전사 `enemy_1288_duskls_2`, 군단 중형 화포 `enemy_10122_uacann_2`, 분쇄돌격병 리더 `enemy_1045_hammer_2`, 부영양의 소용자 `enemy_1234_dsubrl_2`, 부유의 표류체 `enemy_2025_syufo`)의 라운드에는 바꿀 것이 없어, 5마리 미만인 일반 칸을 웨이브 차례로 둘째마다 +1마리로 한다(라운드마다 1~3마리, 카드 글도 이 수를 말함). 전에는 그 라운드(회차마다 2.4 / 6.5 / 8.9%)에 아무것도 안 바뀌었다. 정예 칸이나 일반 칸을 특훈 적으로 바꾸는 안은 2·3회차에서 카드의 평소 크기보다 컸다(값은 `docs/BALANCE.md` 4절). `격상`은 정예 칸을 특훈 적으로 바꾸므로 해당 없다. 재발 방지: `test/match/ascension-cards.test.js`(카드 여섯 장이 다섯 특훈 적의 라운드에서 늘 무언가를 바꿈).
  - **굴절·원소 라운드에서는 `정예`·`격상`이 약해진다**(`shared/ascensionCards.js ruleInType`, maintainer decision 2026-12-25): 굴절 라운드의 `정예`(절반·전부)는 일반 칸 절반을 공식 마릿수로, `격상`(절반 포함)은 일반 칸은 두고 정예 칸만 특수 적으로. 원소 라운드의 `정예`(절반)는 마릿수를 유지하지 않고 공식 마릿수로. 카드가 걸리는 다른 라운드와 등급은 그대로다. 까닭: 그 유형의 정예는 하나하나가 단단해, 약해지기 전 꼴로는 그 라운드의 LP 손실이 1.0–1.5에서 4.0–4.6으로 뛰었다(1회차, 솔로 초월, 관리자 플레이 모델). 약해진 꼴로 다시 잰 값은 아직 일부뿐이다 [ASSUMED·자료 없음: 공식에 없는 카드]. 카드 글도 같은 표에서 그 유형의 라운드에 하는 일을 덧붙인다.
  - `내습` 바꾸기: 그 적과 이동 방식이 같은 일반 칸 하나를 그 적으로, 마릿수는 공식 식. **비행 라운드**(특훈 적이 비행이면 그 라운드의 일반·정예·특훈 적이 모두 비행, 4–13라운드의 약 10%)에는 그런 칸이 없으므로 비행 일반 칸 하나가 그 지상 적으로 바뀐다: 시각은 그 칸의 것, 경로는 더하기·현상 수배의 지상 적이 걷는 경로(`waves.js addedRoute`)다(maintainer decision 2026-12-26, 전에는 그 라운드에 아무것도 안 바뀌었음; 카드 크기는 그 전 규칙으로 잰 값). 더하기: 현상 수배와 같은 자리·시각에 끼우되 현상 수배가 아닌 보통 적이다(보상·표시 없음).
  - 이 규칙은 카드 크기를 잰 꼴 그대로다 [ASSUMED·자료 없음: 공식에 없는 카드].
  - AI가 두는 자리(접속 끊김·AI 위임)도 그 자리의 바뀐 웨이브를 보고 사고 배치한다(`server/match/bot.js fieldModel` — 경로별 적 수·HP와 방어 비율, 더하기 카드의 적 포함). 부여 카드의 효과는 셈에 넣지 않는다: 이 셈은 어느 적의 키트도 보지 않는다.
- **내습 카드의 세 적**(2026-12-23)은 이 시즌의 공식 표에 없는 본편 적이라, 데이터 생성(`tools/build-data.mjs collectEnemyKeys`)이 카드표의 `rule.enemy`를 읽어 시즌에 넣는다(직접 나오는 적 — `tokenOnly`가 아님). 능력치·스킬은 적 표 그대로, 키트는 `server/sim/content/enemies/special.js`(EN 프리팹 `battle/enm_pfb_5`·`_30`).
  - **결사의 부양자 `enemy_10196_ubba`**: 규정 시즌과 같은 키트(`kitUbba`) — 「규정 적·보스」의 같은 이름.
  - **살카즈 보초 `enemy_1073_dscout`**(`kitSentinel`): 공격하지 않는다. 처음 모드 `Undeadable`은 HP가 1 아래로 내려가지 않고, 0.2초마다(버프 `dscout_t`, `triggerInterval`) 자기 HP가 `warn.hp_ratio`(0.999) 아래인지 본다. 아래면 불사가 풀리며 모드 `Normal`로 바뀌고, 거기서 스킬 `Awake`를 초기 쿨타임 0.1초 뒤 한 번(`_maxTriggerTime` 1) 시전한다: 시전이 시작할 때(`_waitForAttackEvent` 0) 전장의 모든 적(자신 포함)이 공격력·방어력 +30%를 끝까지 지닌다. 보초마다 따로 더해지고(`disableOverride`), 그 뒤에 나온 적은 받지 않는다. 시전하는 0.667초 동안 선다. 바뀐 뒤 걷기·대기 클립은 `Skill_Move`·`Skill_Idle`(`render/units.js FORMS`).
  - **유격대 전령병 `enemy_1080_sotidp`**(`kitHerald`): 재능이 전장 오라(`GlobalAuraAbility`, 공식 클라에서 확인 — 붙을 때 전장의 모든 유닛에, 그 뒤로는 태어나는 유닛마다 건다)라 자신과 뒤에 나온 적까지 전장의 모든 적이 공격력 +10%·방어력 +100을 받는다. 전령병마다 따로 더해지고, 그 전령병이 전장을 떠나면 그 몫이 사라진다(`_removeBuffWhenAbilityDetached`).
  - 카드 크기를 잴 때는 보초의 버프를 피해 순간에 걸었다. 지금은 위의 대기(0.1–0.3초)가 있으나 카드의 크기는 같다(같은 300판 차이 −0.7 ± 1.6%p).
- **부여 카드가 적에게 효과를 주는 법**(2026-12-23): 매치가 전투의 적 목록을 다 만든 뒤(현상 수배와 '신비한 고객'의 바꿔치기까지) 받을 적의 `mods.grant`에 카드 id를 적고(`server/match/waves.js grantSpawns`), 전투가 그 적의 키트 위에 효과를 붙인다(`server/sim/content/enemies/grants.js`). 수치는 카드표에서만 읽는다. 화면의 이펙트는 fx.md 「부여 카드의 이펙트」.
  - 받는 적은 칸(`mods.slot`)으로 가른다: 정예 칸(E / EF), `은신`은 지상 정예(E)만, `회피`(일반+정예)는 일반 칸(N / NF)도, 3회차 중 `복수`는 모든 적이라 특수 칸(S / SF)까지(maintainer decision 2026-12-26: 일반+정예로는 약 크기였다). 나머지 카드에서 특수 칸은 받지 않는다. 현상 수배의 적은 자기 등급의 칸으로 치고, '신비한 고객'이 바꾼 적(덕로드 등)은 칸이 없어 받지 않는다. 받은 적이 갈라지거나 불러낸 적은 `mods`를 물려받아 같이 지닌다. 측정한 꼴 그대로다 [ASSUMED·자료 없음: 공식에 없는 카드].
  - **새어 나가 연합 방어로 넘어간 적은 부여를 그대로 지닌다**(maintainer decision 2026-12-23): 새어 나간 적의 `mods`가 연합 방어의 적 목록으로 그대로 간다. `mods`는 브라우저의 결과에 실려 오가며 숫자·문자열만 지나므로(`shared/protocol.js`) 값이 아니라 카드 id 하나를 싣는다.
  - 효과는 그 효과를 가진 공식 적의 모듈이다: `지연` 프로스트의 오라(반경 2.5칸, 은신한 아군도, 침묵이면 멈춤, 공격 속도에 곱) · `은신` 시간 제한 없음(저지되면 풀리고 저지가 끝난 뒤 다시 숨음) · `견고`·`항마` 자신을 뺀 반경 2.5칸의 적에게 방어력 +300 / 마법 저항 +30(침묵이면 멈춤) · `회피` 물리·마법 40% · `굴절` 마법 저항 +70(침묵이면 꺼짐) · `출혈` 공격마다(피한 공격도) 초당 마법 피해 150을 10초(치유받으면 끝남, 출처 없음, 마지막 HP 1은 남김) · `복수` HP 50% 이하인 동안 공격력 +100% · `재생` 초당 HP 200(2·3회차 모두 약, maintainer decision 2026-12-23).
  - `지연`은 누가 주든 버프 하나이고 가장 센 값이 걸린다: 연합 방어에서는 두 사람이 흘린 적이 서로 다른 값의 카드를 지닐 수 있다 [ASSUMED·자료 없음]. 적 프로스트 자신의 오라와는 따로 걸린다.
  - `재생`은 타격 횟수로 쓰러지는 동안에는 꺼진다(두 타격 사이에 몇 안 되는 HP가 다 차 죽일 수 없게 됨): 빈도 물체는 늘, 쓰러져 불씨·인형이 되는 적(`archetypes.js husk`)은 그 형태인 동안. 처음 카드 크기를 잴 때는 뒤의 것을 빼지 않아 3회차 `재생`(초당 80)이 −2.7%p로 나왔고, 지금 규칙으로는 초당 80이든 200이든 2회차 −1.7, 3회차 0.0이다(`docs/BALANCE.md` 4절).
- **리더 라운드의 카드**(최종 공세와 히든 코어; maintainer decision 2026-12-26: 고른 카드가 리더 판을 바꾸지 않아 리더 판이 쉬웠다). 값은 모두 `shared/ascensionCards.js`에 있다 [ASSUMED·자료 없음: 공식에 없는 카드].
  - **리더 체력**(`LEADER_HP`, `leaderHpOf` → `finalAssault.js leaderHpMul`): 고른 카드 한 장마다 그 등급만큼 더한다. 솔로 강 +10%·중 +2.5%, 협동 강 +15%·중 +5%, 약은 0. 협동은 사람마다 합친 배율을 살아 있는 전원의 기하평균으로 곱한다(유물의 리더 체력 감소와 같은 자리). 둘 다 관리자 플레이 모델로 쟀다(`docs/BALANCE.md` 4절). 협동 값은 A10 리더 라운드에서 솔로보다 무겁지만 그대로 두고, 나중에 협동 클리어율을 보고 조절한다(관리자 결정 2026-12-27).
  - **호위**(`waves.js escortWave`·`escortGrants`): 3회차 카드가 호위에도 걸린다. 리더와 그 부속(`boss`·`part`)은 뺀다. 짝 필드의 호위는 가운데 문에서 나와 한 사람의 반쪽을 걷고 다시 나타나 다른 사람의 반쪽을 걸으므로, **처음 지나는 반쪽**의 사람의 카드를 받는다(현상 수배의 적도 같음).
  - **대신 규칙**(`escortRule`): 리더 라운드의 틀에는 일반 칸이 없다. 그래서 `정예` 둘은 정예 호위 1마리 더하기, `내습` 바꾸기는 그 적 1마리 더하기, `증원`은 늘릴 행동이 없으면 정예 호위 1마리 더하기다. 리더 라운드의 `증원`은 어느 쪽이든 1~2마리라 카드 글이 그 수를 따로 말한다(`LEADER_COUNT`). 더한 적은 제 반쪽을 처음 지나는 첫 호위의 시각과 경로를 따른다(리더의 경로는 몇 분을 서 있는 것이 있어 쓰지 않음). 그 이동 방식의 경로가 제 반쪽에 없으면(히든 코어 `act1autochess_h08_03`의 비행) 다른 반쪽의 것을 쓴다.
  - **빈도 라운드이거나 정예가 프로스트인 리더 라운드의 `지연`**(`delayBarred`): 호위에 걸지 않고, 3회차에 `지연`을 고른 사람의 몫이 강 +15%·중 +5% 더 오른다(잰 값은 `docs/BALANCE.md` 4절). 약 `지연`은 그 라운드에 아무것도 하지 않는다.
  - **`회피`·`은신`과 타격 횟수로 쓰러지는 적**: 리더 라운드에서는 빈도 물체에 걸리지 않고, 불씨·인형이 된 적은 그 형태인 동안 꺼진다(`grants.js offByHits`, `재생`과 같은 조건). 일반 라운드에서는 그대로다.
  - 정비 미리보기(`nextEnemiesFor`)와 AI가 두는 자리의 셈은 카드가 바꾼 호위를 본다: `Match._planBossWaves`가 짝마다 바꾼 웨이브를 지닌다.
  - 재발 방지: `test/match/ascension-leader-cards.test.js`(모든 리더 틀 × 3회차 카드 × 두 반쪽, 실제 매치의 체력 풀, 미리보기 = 전투).
- **뽑기**(`enemyCardPool`·`drawEnemyCards`): 약·중·강 한 장씩, 세 장의 축(구성·내습·부여)은 서로 다르다. 세 칸이 다 차는 축 나누기 가운데 하나를 고르게 뽑고, 칸마다 한 장을 고르게 뽑는다 [ASSUMED·자료 없음: 뽑는 가중치]. 거르기 셋: ① 이번 판 특훈 적 종류와 같은 부여(은신·굴절·출혈)는 뺀다. ② 걸리는 라운드 가운데 하나라도 빈도 라운드면 1회차 `증원`, `회피`(일반+정예), 「부여: 은신」, 「부여: 지연」을 뺀다(카드의 `notIn`; 앞의 셋은 maintainer decision 2026-12-25 — 타격 횟수로 쓰러지는 적이라 수가 늘거나 피하거나 숨으면 가장 크게 어려워진다). ③ 걸리는 라운드 가운데 하나라도 정예가 프로스트(`enemy_1042_frostd`)면 「부여: 지연」을 뺀다. 거른 뒤에도 약·중·강 세 장은 늘 찬다. 빈도가 낀 3회차에 남는 강은 `증원`과 `결사의 부양자`(4마리 더하기) 둘이고, 중은 강과 축이 달라야 하므로 `증원`이면 `살카즈 보초`, `결사의 부양자`면 `격상`이고, 둘 다 `복수`(모든 적)와도 짝이 된다.
- **협동의 제시**: 카드 세 장과 유물 셋을 플레이어마다 따로 뽑는다(maintainer decision 2026-12-23). 풀은 나누지 않아 두 사람에게 같은 카드나 유물이 나올 수 있다. 위의 뽑기 규칙은 한 사람의 세 장에 걸리고, 유물은 그 사람이 이미 가진 것만 빠진다. 뽑기마다 매치 시드와 자리에서 나온 제 난수 줄기(`Match._ascensionRng(ps, …)`)를 써서, 다른 뽑기를 움직이지 않고 남의 선택·속도에도 바뀌지 않는다. 같은 시드의 같은 자리는 AI가 넘겨받아도 같은 제시다.
- **기본 선택**(시간 초과, 접속 끊김·AI 위임으로 AI가 두는 자리): 카드는 약, 유물은 셋 중 무작위 하나(매치 시드).
- 보내는 것: `m.private.personalChoice`(카드마다 `id`·`grade`·`name`, 나머지는 `id`로 표에서), `m.private`와 `m.public.players[]`의 `enemyCards`·`relics`(고른 차례의 id), 고르는 중이면 `players[].choosing`(`enemyCard` / `relic`). 다른 매치에는 이 칸들이 없다. 탈락한 플레이어의 것은 기록으로 남는다. 다시 하기는 새 매치라 빈 채로 시작한다.
- 재발 방지: `test/match/ascension-picks.test.js`(표의 칸 수, 3000시드 × 세 회차의 세 장·축·거르기, 4인 협동 300시드의 자리마다 다른 제시, 실제 매치의 두 선택·준비 거절·마감·AI 위임·다시 하기·다른 매치), `test/match/ascension-cards.test.js`(웨이브 600개에 규칙마다, 실제 매치의 미리보기 = 전투, 플레이어마다 따로, AI가 두는 자리의 셈이 제 웨이브를 읽음, 걸리는 라운드, 내습의 세 적이 데이터에 있고 실제 전투에서 하는 일, 부여가 가는 칸과 실제 전투의 효과 아홉, 협동에서 새어 나간 적이 브라우저의 결과를 거쳐 연합 방어에서도 지닌 부여), `server/match/invariants.js`의 임계 칸, 골든 `asc-solo-ABYSS-26-A1-cards`·`asc-coop2-ABYSS-33-A5-cards`(자리마다 구성·내습·부여를 한 장씩 고르고, 협동에서는 부여된 적이 연합 방어로 넘어감; 앞의 `asc-*-boosted` 둘은 기본 선택인 약 카드).

## 주는 쪽의 계산 사건이 돌지 않는 피해 (2026-12-24, 공식 클라에서 확인)

- **규칙**: 주는 쪽 버프의 ON_CALCULATE_DAMAGE(공격력 배율을 올리는 `AtkScaleUp`, 그 앞의 확률 굴림 `Dice`)가 도는지는 피해의 종류(일반·지속·추가)가 아니라 **그 피해를 내는 노드**가 정한다.
  - 돈다: 공격과 스킬의 피해, 버프의 `AdvancedApplyDamage`, 주는 쪽 공격력으로 계산하는 `AOEDamage` — 모두 `BattleUtil.CalculateDamageBySource`. 그래서 추가 피해나 지속 피해여도 이 노드로 내면 굴린다(장비 이베리아 뼈가시 칼의 추가 피해, 카시미어·아케인 맹약의 추가 피해, 우르수스 맹약의 저지 피해, 이베리아 맹약의 지속 피해, 장비 `acarm151`의 범위 피해, 클레멘티아 S2의 초마다 피해).
  - 안 돈다: `FixedValueDamage`(`_triggerOnCalculateDamage`가 꺼진 것), `DamageViaAttr`, `DamageViaMaxHpRatio`, 블랙보드 값으로 내는 `AOEDamage`(`_useDamageFromBB`) — `BattleUtil.CalculateDamageByAtkWithSourceNoOnCalDmg`. 이 모드에서 주는 쪽이 있는 것은 시라쿠사 맹약의 추가 트루 대미지, 우르수스 맹약의 출혈, 장비 총기사의 위엄의 추가 탄환, 유물 노자 얼굴의 초마다 피해다. 출처 없는 피해는 주는 쪽이 없으니 어느 쪽이든 돌지 않는다.
  - 주는 쪽의 ON_OUTPUT_DAMAGE는 두 경우 모두 돈다(`Entity.ApplyModifier`).
- **구현**: 피해 정보의 `noCalc`(`server/sim/damage.js makeDamageInfo`)를 그 노드에 해당하는 `dealDamage`가 켠다. ON_CALCULATE_DAMAGE를 옮긴 `hit` 핸들러 가운데 공격만 가리지 않는 것이 이 표시를 건너뛴다: 장비 키네틱 한손 석궁, 그레이스롯 재능 1, 좌락 모듈 3단계의 재능, 벨로네 S3, 데겐블레허 재능, 클레멘티아 재능 1, 쥐 모듈, 콘트레일 재능 1, 우요우 재능 1(배율만 — 기절은 ON_OUTPUT_DAMAGE), W 모듈, 모피어스·네크라스 모듈 특성, 바르카리스 재능 1. `damage.js isBuffDamage`는 공격 종류(일반 피해가 아님)만 말한다.
- **키트가 자기 버프로 내는 피해** 가운데 이 노드인 것도 `noCalc`를 켠다(2026-12-24, 키트 파일 이름으로 시작하는 버프 템플릿의 피해 노드를 모두 대조): 아스카론 재능 1의 초마다 피해(`ascln_t_1[debuff]`), 모듈 특성의 추가 마법 피해 여섯(에이어스카르페·프로스트리프·치우바이·실버애쉬·쏜즈·라플란드, `*_e_002_tr`), 치우바이 재능 1의 추가 피해(`qiubai_t_1[damage]`·`qiubai_e_002_t[damage]`), 쏜즈 재능 1의 독(`thorns_t_1`·`thorns_e_002_t`·`thorns_e_003_t`), 버블 S2의 반격(`bubble_s_2`, 방어력으로 내는 `DamageViaAttr`), 엔텔레키아 재능 1의 지속 피해(`etlchi_t_1[magic_dot_core]`), 하루카 S2의 치유 뒤 피해(`haruka_s_2[damage]`), 인디고 S2의 초마다 피해(`indigo_s_2[damage]`), 이네스 S1의 출혈(`ines_s_1[damage]`), 르무엔 S3의 포격(`lemuen_s3_attack`), 무에나 재능 2의 반사와 S3의 추가 트루 대미지(`mlynar_t_2[inverse]`·`mlynar_s_3[aura]`), 트라고디아 S2의 지속 피해(`phatm2_s_2[damage]`), 텍사스 디 오메르토사 S1의 지속 피해(`texas2_s_1[dot]`), 토스카 재능 2의 지속 피해(`tocka_mx_a[t2_dot]`), 언더플로우 재능 1의 지속 피해(`udflow_t_1`), 비이 재능 2의 지속 피해(`veen_t_2[damage]`).
  - **반사(`InverseDamage`)는 `_skipSourceEvent`가 정한다**: 켜진 것(무에나 재능 2)은 계산 사건이 돌지 않고, 꺼진 것(페넌스 재능 2 `judge_t_2`, 체르니 재능 1 `pianst_t_1`, 공용 `inverse_damage`·`inverse_damage[magic]` — 호시구마 S2 등)은 `CalculateDamageBySource`라 돈다(`noCalc` 없음).
  - 해당 없음: 자기 자신에게 주는 것(가비알 디 인빈서블 S3·외드레르 S3·몬3터 S3의 유실, 레싱 S3의 자기 피해, 블레이즈 디 이그나이팅 스파크 S2·S3 등 최대 HP 비율 유실), 출처 없는 것(`_noSourceDamage`), 주는 쪽이 살아 있으면 `AdvancedApplyDamage`인 하루카 S3의 부유 피해(계산 사건 돎), `loseHp`로 옮긴 로즈솔트 S2의 유실, 이 모드에 없는 모듈의 것(오올헤약 ISW-A `heyak_e_004_t_aoe[damage]`, 블레이즈 디 이그나이팅 스파크의 `blaze2_e_003_t[inverse]`).
  - **키 이름이 키트 파일 이름으로 시작하지 않는 템플릿**(공용 템플릿, 소환물 이름의 템플릿)도 대조했다(2026-12-24, 공식 클라에서 확인: EN·CN의 스킬·모듈·동적 능력·전역 버프 프리팹과 오퍼레이터·소환물 프리팹이 붙이는 버프의 `templateKey` 전수 × 이 노드를 가진 템플릿 332개, 템플릿이 다른 템플릿을 붙이는 경우와 표의 문자열 값 포함). 이 모드의 오퍼레이터가 붙이는 것은 모두 **자기 자신이나 아군의 HP 유실**이라 켤 자리가 없다:
    - `periodic_damage_by_hp_ratio[skip_modifier]`(스카디 더 커럽팅 하트 S3), `…[skip_modifier_fix]`(이프리트 S3, 와파린 S2의 대상 아군, 나이팅게일의 환영), `…[skip_modifier_fix][undeadable]`(엑시아 더 뉴 커버넌트의 특성 — 버프 키는 `angel2_tr`이고 템플릿만 공용), 재구성체의 `prosts_t_1[born_charge]`(Mon3tr의 소환물 자신). 우리는 모두 `loseHp`(훅 `hit` 없음)로 낸다.
    - 줄의 나머지 공용 템플릿은 이 모드의 오퍼레이터가 붙이지 않는다: `periodic_damage_via_source_atk[magic]`·`…_def[magic]`은 통합전략 소장품의 동적 능력만(유물 노자 얼굴 — 위에서 켬), `fixed_value_damage_ontrigger[pure]`는 적 템플릿 하나만, `instant_damage_physical[add_sp]`는 아(`char_225_haak`, 이 모드에 없음)의 S2·S3만, `instant_damage_pure`는 지뢰류 장치의 스킬만, `instant_damage_magic[buff]`·`[splash]`·`instant_damage_physical[splash]`는 붙이는 프리팹이 없고, `deploy_damage`·`deploy_damage[once]`·`inverse_damage[physic][skip]`·`extra_magic_damage[filter_tag]`는 전역 버프 프리팹(스테이지 룬)만 붙이며 이 모드의 표에 없다.
- 재발 방지: `test/content/items_act3_battle.test.js`(키네틱 한손 석궁: `noCalc` 피해는 굴리지도 난수를 쓰지도 않고, 계산하는 노드의 추가·지속 피해는 굴림), `test/match/ascension-relics-conditional.test.js`(백발백중), `test/content/kits_nocalc.test.js`(위 키트 19개: 그 피해가 실제로 나갔고 모두 `noCalc`).

## 명중률 감소는 한 우선순위에서 굴린다 (2026-12-24, 빗나간 뒤는 2026-12-27 공식 클라에서 확인)

- 적의 명중률을 깎는 다섯(라이디언 재능 2, 나란투야, 홈바운드 재능 1, 아스카론 S3, 유물 노자 얼굴)은 모두 `damage.js cutHitRate`로 건다. 일반 공격은 `hit` 훅의 `MISS_PRIORITY`(300)에서 `rollAttackMiss`가 굴린다. 무적 대상에게도 굴린다(`calc`): 클라는 공격이 시작될 때(`AbstractBasicAttack.OnCastStart`) 대상을 보지 않고 굴린다.
- **빗나가도 도는 것**: 클라는 피해를 다 계산하고 출처의 ON_OUTPUT_DAMAGE까지 돌린 뒤 `Entity.OnTakeDamage`에서 이유 `HIT_FAILED`로 취소한다. 그래서 빗나간 타격(`dmg.missed`)에는 `calc` 처리기만 이어서 돌고, `resolveDamage`가 그 뒤에 취소한다. 전에는 훅을 멈춰 적 자신의 부가가 하나도 안 돌았다(PRTS 「命中率」의 「부가 효과가 없다」는 클라와 다름).
  - 적의 표식·배율·피해 종류·소리(`hitOut`), 공격 능력의 버프(`_activeBuffs`: 롯체이서의 출혈, '폼페이'의 화상, 스컬슈레더의 방어력 감소, '산크타의 눈'의 탄약 빼앗기 등). 대상이 외드레르면 그의 S3 표식도 남는다(`hodrer_s_3[damage]` ON_TAKE_DAMAGE, 취소를 거르지 않음).
  - **원소 손상**: 빗나가거나 회피된 공격도 준다. `AbstractBasicAttack`은 피해 노드 뒤에 `AlwaysNext`를 두고 원소 노드를 잇고, `Entity.OnTakeEPDamage`는 무적만 보고 빗나감은 안 본다. 무적·수면 대상에게는 취소된다.
- **안 도는 것**: 버프 표에서 `isDamageMissable`인 상태(기절·한랭·감속·침묵·수면 등)는 빗나간 공격이 안 건다(`AbilityStandard.OnCastOnTarget`). 적의 평타 상태(프로필 `onHitStatus`)는 그래서 굴린 뒤 `content/enemies.js onHitOut`이 건다. 회피된 타격에는 전처럼 걸린다.
- **같은 능력의 다른 피해도 같이 빗나간다**: `Entity._VerifyAbilityDamageMiss`는 지금 도는 투사체, 없으면 능력의 `damageMissFlag`를 본다(공격 종류 BUFF와 출처 없는 피해만 빼고). 스플래시·튕김·돌진의 추가 피해는 `missed: c.dmg.missed`를 넘긴다. 와일드 트리케라비스트(`enemy_mhboar_t_atk`)는 피해 노드 뒤에 `AlwaysNext`가 없어, 그 피해가 취소되면 돌진이 안 끝난다.
- 공격이 대상에 닿은 뒤의 부가는 적 능력의 `struck`(맞았든 취소됐든)에, HP에 닿은 피해만 보는 것(ON_AFTER_OUTPUT_DAMAGE, 준 피해만큼 회복)은 `dealt`에 적는다.
- **적의 스킬** (2026-12-27, 공식 클라에서 확인): 능력이 공격 클래스(`AbstractBasicAttack` = `MeleeAttack`·`RangedAttack`과 그 하위)인 스킬도 시전이 시작될 때 제 피해 종류의 명중률을 한 번 굴리고, 빗나가면 그 시전의 피해가 모두 취소된다(전: 스킬은 늘 맞음).
  - 어느 스킬인지는 데이터 `skillCast.<스킬>.roll`(1 물리, 2 마법)이 정한다. 추출 `attack_timing.py cast_fields`가 프리팹에서 읽는다. 능력의 `_attackType`이 BUFF면 넣지 않는다(살카즈 왕정군 정예 캐스터(`enemy_1275_dwlock_2`)의 `LineAttack`, 살카즈 후예 기술자(`enemy_1223_dmech`)의 `charge_gunctrl`).
  - 클라는 피해가 날 때 지금 도는 투사체, 없으면 지금 도는 능력의 `damageMissFlag`만 본다. 그래서 **버프가 제 주기로 내는 피해는 빗나가지 않는다**: '쇠퇴한 기사'(`enemy_1513_dekght_2`)의 폭발 화살, 고정밀 런디니움 방위군 자주포(`enemy_1273_stmgun_2`)의 `Cannon`, 살비엔토 주교 퀸투스(`enemy_1521_dslily`)의 `Rockfall`, '사미의 의지'(`enemy_9033_acdeer`)의 `Lasso`, 쥐서우(`enemy_2124_dyjsfg`)의 0.5초 뒤 폭발.
  - 버프 표의 기절(`isDamageMissable`)도 빗나간 시전은 안 건다. 선원(`enemy_1160_hvyslr`)·갑판장(`enemy_1160_hvyslr_2`)의 기절은 프리팹이 직접 가진 버프라 걸린다. 원소 손상은 빗나가도 들어간다.
  - 코드: `content/enemies.js castSkill`이 `castMiss`로 굴려 `Battle._castMiss`에 두고, `dealDamage`가 그 적의 피해에 붙인다. `addProjectile`과 `helpers.js afterCast`·`atCastEvent`가 이어 나른다. 시전의 일부를 `b.after`로 미루는 키트는 `inCast`로 감싼다. 감싸지 않은 `b.after`는 버프의 피해로 친다.
  - 아스카론 S3의 회복은 자신에게 온 피해가 빗나갈 때마다다(`ascln_s_3[self]` ON_TAKE_DAMAGE, `HIT_FAILED`; 전: 공격마다 한 번).
- 재발 방지: `test/content/enemy_cancelled_attack.test.js`(빗나감·무적의 표식, 기절, 원소 손상, 스플래시, `missed`를 안 넘긴 피해의 훑기, 공격 클래스 스킬 전부의 빗나간 시전), `test/local-patch-diy-ascln.test.js`(A6: 빗나간 타격이 `calc` 아닌 핸들러에 닿지 않음).

## 공격력 감소 `attr_down[atk]` — 유닛마다 가장 센 하나만 (2026-12-25, 공식 클라에서 확인)

- **규칙**: 원본에서 버프 키 `attr_down[atk]`로 거는 공격력 감소는 거는 쪽이 누구든 한 덮어쓰기 묶음(버프 표의 `attr_down[atk]`·`attr_down[atk][inf]`, 덮어쓰기 키가 같음, DEFAULT)에 들고, 묶음은 우선순위가 가장 높은 하나만 켠다. 우선순위는 `|atk| × 1000`(표의 `priority` −1, `priorityBBKeys` `atk`)이다. 그래서 서로 곱해지지 않고, 센 것이 끝나거나 약해지면 그다음 것이 켜진다.
- **이 묶음에 드는 것**(이 키를 쓰는 능력·장비·토큰 프리팹과 버프 템플릿 전부를 대조):
  - 약화자의 모듈(루실라·노시스·샤마르·프라마닉스, 템플릿 `output_attr_down[atk]`), 토스카의 T2 공격, 틴맨 S1(`tinman_s_1[dot]`), 메커니스트 S3의 구조적 원리(`mcgraf_s_3_*`), Raidian(`char_614_acsupo`) S3. 우리 코드의 `weaken` 상태가 모두 이것이다. Raidian의 것은 값이 배율(0.9·0.8)이라 우선순위 900·800으로 겨룬다(`stackAs`).
  - 적의 쇠약 손상 폭발(템플릿 `ep_break_dark[ratio_atk]`): 50%에서 매 초 50%의 15분의 1씩 줄고, 우선순위도 같이 준다.
  - 임계 유물 하곡의 제례: 우선순위가 1001로 적혀 있어 늘 맨 위다.
- **이 묶음이 아닌 것**: 마운틴의 재능 '거력중권'은 제 키 `f12yin_t_1[reduceAtk]`라 위의 것과 곱해진다. 최종 배율(FINAL_SCALER)이므로 `atkPct`가 아니라 `atkMul`이다(전에는 다른 공격력 증감 비율과 더했음).
- **코드**: 버프의 `group`(`buffs.js ATK_DOWN`)과 `groupPrio`. `aggregateMods`가 같은 묶음에서 `groupPrio`가 가장 높은 버프의 수치만 센다(표시·플래그는 그대로). 새 키트는 원본의 키가 `attr_down[atk]`면 `applyStatus(…, 'weaken')`로 걸고, 다른 키면 제 버프의 `atkMul`로 건다.
- 재발 방지: `test/match/ascension-relics-enemies.test.js`(실제 경로: 약화와 쇠약 폭발, 유물), `test/content/kits_t5.test.js`(마운틴).

## 키트의 범위 오라 (2026-12-25, 공식 클라에서 확인)

- **누구에게 붙나**: 오라 능력(`AuraAbility`)은 범위에 든 대상을 `_targetValidator`로 한 번 검사하고 붙인다. 검사에는 움직임(`targetMotion` 1이면 지상만)과 고를 수 있는지(`enableAdvancedOptions`가 켜지고 `ignoreTargetFree`가 꺼져 있으면 은신·대상 불가·무적 제외)가 든다. 못 든 대상은 범위 안에 있는 동안 다시 보고, 한 번 든 대상은 다시 은신해도 범위를 나갈 때까지 버프를 가진다(`TargetEnterExitHandler.OnTick`은 못 든 대상만 다시 봄).
- **여럿이면**: 버프에 `independentCharacterSource`가 있으면 건 오퍼레이터마다 따로 걸려 모두 센다. 없으면 같은 키(또는 `overrideKey`)끼리 한 덮어쓰기 묶음이라 가장 센 하나만 켜진다(우선순위 = 속성 변화의 절댓값 합 × 1000).
- **코드**: `kits/shared/tier3.js aura()`. 버프 이름은 `<키>:<주인 id>`, `independent`가 없으면 `group`이 같은 것끼리 `groupPrio`가 높은 하나만 센다. `ground`(지상만), `self: false`(`_selfOption` EXCLUDE, 주인 제외).
- **끝나는 때** (2026-12-26, 공식 클라에서 확인): 주인이 쓰러지거나 떠나면 능력이 떨어지는 그 순간 버프가 모두 빠진다(`_removeBuffWhenAbilityDetached`). `aura()`를 쓰는 키트 열둘(스펙터 디 언체인드·아스카론·에어스카르페·카넬리안·테리토리야·에단·루실라·민트·미즈키·프라마닉스·스와이어·샤마르)의 프리팹에서 모두 켜져 있어 `aura()`가 주인의 `death`에서 바로 거둔다(전: 다음 박자, 기본 0.2초까지 남음).
- **쓰는 키트와 프리팹 값**:
  - 매복자 모듈 AMB-X의 이동 속도 감소(×0.8, FINAL_SCALER): 넷 모두 지상 적만(전: 공중 적도). 미즈키(`char_437_mizuki`)·아스카론(`char_4132_ascln`)은 주인마다 따로라 둘이면 ×0.64. 에단(`char_355_ethan`)·테리토리야(`char_4246_dminon`, CN 프리팹)는 표시가 없어 같은 오퍼레이터 둘이면 ×0.8 하나(전: 곱함). 다른 매복자끼리는 키가 달라 곱해진다(PRTS 비고 「多个伏击客X模组之间的减速效果可叠加」).
  - 프라마닉스(`char_174_slbell`) S1 공격 속도 감소·S2 방어력·마법 저항 감소: 주인마다 따로(전: 하나). S2의 방어력 감소는 최종 배율(FINAL_SCALER, × (1 + `def`); 전: 다른 방어력 비율과 더함).
  - 스와이어(`char_308_swire`) 재능 근거리 공격력, 민트(`char_388_mint`) 재능 방어력: 자신은 빼고(`_selfOption` 2; 전: 자신도 받음), 여럿이면 가장 센 하나(전: 나중에 갱신한 것). 루실라 S2의 감속(`haini_s_2[move_speed]`)·에어스카르페(`char_294_ayer`) 재능 공격 속도도 여럿이면 하나.
  - 스펙터 디 언체인드(`char_1023_ghost2`) 재능 「포옹」 (2026-12-26): <대역>이 싸우는 동안(교대 동작 중은 아님) 주위 8칸과 제 칸에 든 지상 적에게 버프 하나(`ghost2_t_1[stand]`)가 붙는다. 이동 속도 감소와 마법 피해가 모두 이 버프의 것이다. 피해는 적마다 버프가 붙은 지 0.9초 뒤, 그다음 1초마다(`firstTriggerInterval` 0.9, `triggerInterval` 1). 주인마다 따로라 둘이면 감속이 곱해지고, 교대하거나 쓰러지는 순간 빠진다(전: 피해는 적이 들어온 때와 상관없는 1초 박자, 은신한 적도 받음, 둘이어도 감속 하나, 감속이 0.5초까지 남음). 코드: `aura()`의 `tick`.
- **은신한 적도 받는 오라** (2026-12-26, 공식 클라에서 확인): 검사에 `ignoreTargetFree`가 켜져 있거나 `enableAdvancedOptions`가 꺼져 있으면 은신·대상 불가 적도 들어올 때부터 받는다. 이 오라들은 `aura()`가 아니라 `kits/shared/tier4.js enemiesOnRange`로 거는 것이 맞다.
  - 모스티마(`char_213_mostma`) 재능 '시간인지둔화'의 이동 속도 감소, 이네스(`char_4087_ines`) 재능 '그림자 파수꾼'(본인의 오라와 남긴 파수꾼 `projectile_chr_ines_guard` 둘 다): `ignoreTargetFree` 1. 버프에 `independentCharacterSource`가 없어 같은 오퍼레이터 여럿이면 가장 센 하나만 켜진다(전: 주인마다 곱해짐). 이네스 본인의 것과 파수꾼의 것도 같은 키라 한 번이다.
  - 미즈키(`char_437_mizuki`) 재능 2의 공격력 증가를 켜는 적 검사(`mizuki_t_2`): `ignoreTargetFree` 1. 체력 조건은 50% 이하다(`FilterByTargetHpRatio` LE; 전: 미만).
  - 노시스(`char_206_gnosis`) 재능 '단단한 얼음'의 취약, 모듈 UMD-Y의 정예·우두머리 검사, S3이 빙결을 붙드는 오라: `enableAdvancedOptions` 꺼짐.
- **카넬리안(`char_426_billro`) 모듈 PLX-Y**: 피해 증가는 오라(`billro_e_003_tr`)가 받은 적의 수(최대 5)다. 이 오라는 고를 수 있는 적만 받으므로 은신한 적은 들어올 때 안 세고, 한 번 센 적은 다시 은신해도 나갈 때까지 센다(전: 은신한 적도 처음부터 셈). 코드: `aura()`의 `count()`.
- **오라가 아니라 선택자인 것**: 모스티마 S2 '혼돈의 시간의 자물쇠'는 1초마다(첫 타 0.567초) 범위 안의 고를 수 있는 적을 새로 골라, 적마다 기절 1초(`mostma_s_1`, `lifeTime` 1) → 마법 피해 차례다. 그래서 은신한 적은 기절도 피해도 없고, 타격 사이에 들어온 적은 다음 타격에 기절하며, 마지막 기절은 스킬이 끝난 뒤까지 남는다(전: 시전 순간부터 스킬 끝까지 기절, 은신한 적 포함).
- **노시스 S3 '저체온증'**: 범위 안에서 빙결된 적에게 제 빙결을 따로 붙들어 둔다(`gnosis_s_3[check_freeze]`의 파생 버프). 적이 범위를 나가거나 노시스가 쓰러지면 붙든 것만 사라지고, 원래 빙결은 남은 시간만큼 간다. 마지막 타격(`FinalAttack`)은 그때 범위 안에 있고 고를 수 있는 빙결된 적만 맞는다(전: 한 번 붙든 적은 범위 밖·은신이어도 끝까지 얼고 맞음).
- **카넬리안 S3 충전 표식은 저마다**: `billro_s_3[charge][enhance]`에 `independentCharacterSource`가 있어 카넬리안마다 제 표식을 5중첩까지 쌓고 제 피해만 늘린다(전: PRTS 비고대로 적마다 하나를 함께 쌓고 처음 건 쪽만 이득). 화면에는 표식 하나로 보이고 중첩은 가장 많은 쪽이다.
- **취약(脆弱)은 한 묶음**: 버프 표의 `weak[inf]`·`weak[limit]`는 덮어쓰기 키가 `weak[bonus]`로 같고 우선순위가 `damage_scale`이다. 프라마닉스·샤마르(`char_254_vodfox`)·루실라(`char_4079_haini`)·노시스(`char_206_gnosis`)의 재능과 `fragile` 상태는 서로 곱해지지 않고 가장 센 하나만 켜진다(전: 키트 셋의 것이 따로 곱해짐). `buffs.js WEAK`.
- **아군 한 명을 고르는 오라** (2026-12-26, 공식 클라에서 확인): `RandomAuraAbility`(`_maxNum` 1). 엑시아(`char_103_angel`) 재능 「천사의 축복」과 로즈몬티스 재능 「안정된 감지」. 코드: `kits/shared/tier3.js randomAura()`.
  - 고르기: 필드 전체(반지름 30). 처음 닿은 아군부터 한 고정 프레임 동안 모인 이들 가운데 무작위 하나다. 배치 때 이미 있던 아군이 있으면 그중에서, 아무도 없었으면 그 뒤 처음 오는 아군이 받는다. 시작 배치는 0.2초에 하나씩이라 맨 먼저 놓인 엑시아는 다음 오퍼레이터에게 준다.
  - 다시 고르지 않음: 고른 수(`m_affectTargetNum`)는 붙을 때만 0이 된다. 받은 아군이 떠나면 그 버프만 빠지고 다른 아군도, 돌아온 그 아군도 받지 않는다. 주인이 떠나면 빠지고, 다시 배치되면 새로 고른다.
  - 대상(`TargetValidator`): 아군, 고급 옵션 켜짐, 엑시아는 직업 마스크 639(오퍼레이터만: 소환물·걷는 아군 제외), 로즈몬티스는 32(캐스터). 고립(孤立)인 아군은 못 받고, 고립이 풀리면 다시 본다. 플레이어 쪽은 안 본다(`BattleUtil.VerifyTarget`은 이동과 분류만 봄): 두 사람의 필드에서는 다른 사람의 오퍼레이터도 받는다.
  - 여럿이면: 엑시아의 `angel_t_2`는 `disableOverride`, 로즈몬티스의 `rosmon_t_2`는 `independentCharacterSource`라 주인마다 따로 세고, 이미 받은 아군도 다시 뽑힐 수 있다. 엑시아끼리 주고받으면 제 것과 더해진다.
  - 전: 엑시아는 배치 순간 한 번만 골라 맨 먼저 놓이면 아무도 못 받았고, 쓰러져도 버프가 남았고, 자기 플레이어의 아직 안 받은 오퍼레이터만 골랐다.
- **필드 전체의 오라** (2026-12-26, 공식 클라에서 확인): `GlobalAuraAbility`. 코드: `kits/shared/tier3.js globalAura()`, SP 회복은 그 위의 `spAura()` 하나.
  - 주는 때: 붙는 순간 필드에 있는 아군 모두에게(자신도), 그 뒤로는 오는 아군마다 오는 순간 한 번 검사하고 준다. 주기적으로 다시 보지 않는다(`_forceTick` 꺼짐). 그래서 오는 순간 고립(孤立)이라 못 받은 아군은 고립이 풀려도 못 받고, 받은 아군은 나중에 고립이 돼도 가진다. 주인이 떠나거나 능력이 떨어지면 그 순간 모두 빠진다. 전: 0.2~0.25초마다 짧은 버프를 새로 걸어 처음과 끝이 그만큼 늦었다.
  - 플레이어 쪽은 안 본다: 두 사람의 필드에서는 다른 사람의 오퍼레이터도 받는다.
  - SP 회복 `spRecover`: 프틸롭시스(`char_128_plosis`, 직업 마스크 639 = 오퍼레이터만)·모스티마(`char_213_mostma`, 32 = 캐스터)·스즈란(`char_358_lisa`, 16 = 서포터)의 재능 1이 같은 버프를 건다. 버프 표의 `spRecover`는 우선순위 `sp_recovery_per_sec`, `independentCharacterSource` 없음이라 셋이 한 덮어쓰기 묶음이다: 누가 나중에 걸었든 가장 높은 값 하나만 켜지고, 그 주인이 떠나면 다음 값이 바로 켜진다. 전: 키트 둘이 따로 있었고, 모스티마·프틸롭시스의 것은 자기 플레이어의 오퍼레이터에게만 붙었다.
  - 예비 오퍼레이터 Touch(`char_613_acmedc`) S2의 공격력(`acmedc_s_2[atk]`, 스킬 모드의 능력이라 스킬 동안만): 마스크 8 = 필드의 모든 메딕, `ignoreAllyTargetFree` 1이라 고립인 메딕도 받는다. Touch가 여럿이면 가장 센 하나. 전: 자기 플레이어의 메딕만(추정이었음).
  - 재능 다섯과 스킬 하나도 같은 오라다 (2026-12-26, 공식 클라에서 확인). 모두 다른 플레이어의 오퍼레이터도 받고, 주인이 떠나는 순간 빠진다. 전: 자기 플레이어의 오퍼레이터에게만 0.2초마다 짧은 버프로 걸었다(아르케토는 박자마다 SP를 줌).
    - 플레임테일(`char_420_flamtl`) 재능 2 물리 회피: 카시미어 오퍼레이터(마스크 639). 여럿이면 회피율이 가장 높은 하나. 고립이면 못 받는다.
    - 호시구마(`char_136_hsguma`) 재능 2 방어력: 디펜더(마스크 4). 여럿이면 하나, 고립이면 못 받는다.
    - 글래디아(`char_474_glady`) 재능 1: 어비설 헌터스, 고립이어도 받는다(`ignoreAllyTargetFree`). HP 회복과 [바다 괴물]의 피해 감소가 버프 하나(`glady_t_1`)라 둘이어도 ×0.75 한 번이다(전: 피해 감소는 글래디아마다 곱해짐).
    - 노시스(`char_206_gnosis`) 재능 2 저항: 배치 10초 뒤에 붙고, 그 뒤 오는 쉐라그 오퍼레이터는 오는 순간 받는다. 고급 옵션이 꺼져 있어 고립이어도 받는다. 버프 `status_resistance[inf]`는 한 묶음(`status_resistance[bonus]`)이라 가장 센 하나만 듣고, 마비를 덜어 내는 박자도 하나만 돈다(`buffs.js resistPalsyDecay`).
    - 아르케토(`char_332_archet`) 재능 1 SP: 스나이퍼(마스크 2), 고립이어도 받는다. 2.5초는 받은 스나이퍼마다 버프가 붙은 때부터 센다(전: 아르케토의 박자 하나). 여럿이면 간격이 가장 짧은 하나만 돌고(`archet_priority` = 1000 − `interval`), 꺼진 동안에는 시간이 안 간다. 그 주인이 떠나면 다음 것이 그때부터 센다.
    - 캐서린(`char_4162_cathy`) S1 공격력·방어력: 방호 유닛의 보호막을 가진 아군, 누구의 방호 유닛이든. 0.2초마다 다시 본다(`_forceTick`). 버프가 UNIQUE라 캐서린이 둘이어도 한 번이고, 캐서린 자신은 스킬이 주는 제 것(`_passiveBuffs`)만 가진다(전: 캐서린마다 더해짐).
  - 캐서린(`char_4162_cathy`)의 '방호 유닛'(`token_10041_cathy_catsld`)과 S2 '전화의 담금질' (2026-12-26, 공식 클라에서 확인). 코드: `tokens.js catShield()`, `op-cathy.js`.
    - 방호 유닛의 보호막은 범위(제 칸과 앞 칸)의 오퍼레이터에게 거는 오라다(`AuraAbility`, 버프 `catsld_t_1`, 마스크 639, 고립이면 못 받음). 누구의 오퍼레이터든 받고, 방호 유닛이 떠나거나 오퍼레이터가 떠나면 바로 사라진다. 전: 자기 플레이어의 오퍼레이터만, 방호 유닛이 떠나도 보호막이 남음.
    - 둘이 한 오퍼레이터를 보면 먼저 건 것 하나만 듣고, 그것이 떠나면 다음 것이 가득 찬 보호막으로 새로 시작한다(한 덮어쓰기 묶음, `ON_BUFF_ENABLE`).
    - 스스로 보충: 마지막으로 피해를 받고 5초 뒤에 1초 박자가 시작되므로 첫 보충은 6초 뒤다. 피하거나 무적으로 막은 피해도 5초를 다시 센다(ON_TAKE_DAMAGE, 거르는 노드 없음). 그 방호 유닛의 주인이 S2를 쓰는 동안만 쉰다. 전: 방호 유닛의 1초 박자로 5초가 지났는지만 봄.
    - S2의 오라(`cathy_s_2[aura]`, 0.1초마다 다시 봄)는 방호 유닛의 버프를 가진 아군이면 누구의 방호 유닛이 준 것이든 받고, 붙은 다음 틱에 한 번, 그 뒤 1초마다 `overwrite_ratio`만큼 보충한다. 양과 상한은 방호 유닛 주인의 최대 HP로 센다. 그래서 다른 캐서린의 S2는 그 방호 유닛 스스로의 보충에 더해진다. 캐서린 둘이 S2를 쓰면 하나만 듣는다. 전: 제 주인의 S2만 봄.
  - 같은 묶음에서 켜진 하나인지는 `buffs.js leadsGroup`이 정한다: 속성 말고 피해·박자로 듣는 버프(글래디아, 아르케토)가 먼저 묻는다.
- **편성 버프** (2026-12-26, 공식 클라에서 확인): `DeckBuffTalent`. 오라가 아니라 편성에 든 것만으로 주는 버프다. 코드: `kits/shared/tier3.js deckBuff()`.
  - 누구에게: 고른 오퍼레이터 모두에게 전투 처음부터 끝까지, 배치되지 않았거나 주인이 쓰러져 있어도 준다. 전투를 읽을 때 모든 플레이어의 편성 보정을 하나로 합쳐 저마다의 편성에 넣으므로(`BattleController._MergeDeckModifiers`, 조건 없음) 두 사람의 필드에서는 다른 사람의 오퍼레이터도 받는다. 전: 자기 플레이어의 오퍼레이터에게만.
  - 여럿이면: 한 덮어쓰기 묶음이라 하나. `disableOverride`인 안드레아나만 둘이면 더해진다.
  - 쓰는 키트: 스카디(`char_263_skadi`) 재능 「심해의 포식자」·안드레아나(`char_218_cuttle`) 재능 「심해의 직감」·스펙터 디 언체인드(`char_1023_ghost2`) 재능 「에기르의 깊이」(셋 다 어비설 헌터스), 실버애쉬(`char_172_svrash`) 재능 「지도자」의 재배치 시간(모든 오퍼레이터), 클로저(`char_4228_closur`) 재능 「극한 운용」의 공격력(로도스 아일랜드). 배치 때 SP를 주는 백파이프(`char_222_bpipe`) 재능 「군사 전통」(뱅가드)과 라플란드 더 데카덴차(`char_1038_whitw2`) 재능 「시라쿠사의 영광」(시라쿠사)도 같다. 백파이프가 둘이어도 SP는 한 번이다(전: 두 번).
  - 슈(`char_2025_shu`) 재능 「천유사시」의 [쉐이] 넷: 수는 편성마다 따로 센다(`minCntToTrig` 4, `Preprocess`가 편성 하나의 카드만 셈). 넷을 가진 플레이어의 오퍼레이터가 받고, 슈가 누구의 편성에 있든 상관없다.
  - 배치 코스트와 코스트(DP)를 바꾸는 편성 보정 (2026-12-26, 공식 클라에서 확인): 같은 합치기를 거치므로 두 사람의 필드에서는 다른 사람에게도 간다. 코드: `battle/economy.js addDeckModifier()`·`_applyDeckModifiers()`(전투를 시작할 때, 첫 배치 전에 한 번).
    - 뮤엘시스(`char_249_mlyss`) 재능 「지출 절약」(`DeckTalentToAddCardCost`): 모든 플레이어의 라인 랩 오퍼레이터에게 `cost`. 뮤엘시스가 여럿이면 가장 큰 하나만 듣는다(덮어쓰기 키 = 캐릭터 id + 능력). 「첫 배치」의 `runtime_cost`(`DecklikeRuntimeCostTalent`)는 이 모드에서 효과가 없다: 라인 랩 오퍼레이터가 하나라도 배치되면 모든 편성에서 거두는데(`mlyss_t_2`: `FinishCardBuffsByKey` `_findAllCard`), 그 첫 배치가 코스트를 내지 않는 시작 배치다. 전: 자기 플레이어만, 맨 먼저 배치된 라인 랩 오퍼레이터는 재배치 때마다 `runtime_cost`만큼 더 쌌다.
    - 텍사스(`char_102_texas`) 재능 「전술 배송」(`DeckTalentToAddMaxCost`): 모든 플레이어의 시작 코스트에 더한다(편성마다 따로 받음, `InitCostForSide`). 덮어쓰기 키가 없어 여럿이면 더해진다. 전: 자기 플레이어만.
    - 그라벨(`char_237_gravel`) 재능 「빠른 배치」: `onlySelectMe`라 자신만(그대로).
    - 클로저(`char_4228_closur`) 재능 「극한 운용」의 「배치 코스트 하한」(`DeckTalentToAddMinCostWithBuff`): 오퍼레이터의 배치 코스트가 아니라 코스트(DP)가 내려갈 수 있는 바닥이다. 모든 플레이어가 코스트를 그만큼 음수까지 낼 수 있다(`IsCostEnough`: 남는 코스트 ≥ `GetMinCost`). 재배치와 행상인의 지불(`CheckCost` `_considerNegativeCost`)이 이 바닥을 보고, 리(`char_322_lmlee`) 재능의 추가 지불(`extra_cost`)만 안 본다. 클로저가 여럿이면 가장 높은 바닥 하나다(`closur_t_2` `takeMax`). 전: 효과 없음.
    - 코스트를 내는 검사는 모두 `canPayDp()` 하나다. 클라의 코스트는 정수라, 1/30초씩 더한 값의 반올림 오차(3초 뒤 2.99999…)는 모자란 것으로 치지 않는다. 전: 행상인(`strong_tr` 꼴)과 스와이어 디 엘리건트 위트(`char_1033_swire2`)만 오차 때문에 낼 수 있는 코스트를 못 내고 퇴각했다.
    - 차례: 오퍼레이터의 기본 코스트를 고치는 것(임계의 유물 「얼음 숫돌」의 2배)이 먼저이고 편성 보정은 그 뒤에 더한다. 유물은 캐릭터 자료를 전투 전에 고쳐 쓰고, 카드는 그 자료로 만든 코스트에 보정을 더하기 때문이다(`Card._PreprocessCharCost`): 그라벨이 뽑히면 2 × 6 − 1 = 11.
- **산크타 믹사파라토(`char_4194_rmixer`)의 탄약 채우기** (2026-12-26, 공식 클라에서 확인): 재능 둘은 자신에게만 걸리는 버프라 오라가 없다. S1은 선택자(`AdvancedSelectorWithValidatorFilter`), S3는 버프 템플릿의 `CreateBuffInRange`(필드 전체)로 라테라노 오퍼레이터를 고르는데 둘 다 플레이어 쪽을 안 본다: 다른 사람의 오퍼레이터의 탄약도 채운다(전: 자기 플레이어만). 고립인 오퍼레이터는 S1은 못 고르고 S3는 고른다.
- 재발 방지: `test/content/kit_auras.test.js`, `test/sim/feedback1e-aoe.test.js`(카넬리안 표식), `test/content/standin_acmedc.test.js`(Touch S2), `test/content/op_ethan.test.js`, `test/content/op_dminon.test.js`, `test/local-patch-diy-ascln.test.js`(A1)

## 타격의 버프는 그 피해보다 먼저 붙는다 (2026-12-25, 공식 클라에서 확인)

- 능력의 `_activeBuffs`(덧붙은 `_additiveActiveBuffs` 포함)는 대상마다 피해보다 먼저 붙는다: `AbilityStandard.OnCastOnTarget`이 버프 → 피해 차례이고, 투사체는
  `Projectile.ActionController.OnHitTarget`이 `_AttachBuffs` → `_RunActions` 차례다. 버프 템플릿이 쏘는 투사체의 `_buffData`(`Projectile.RegisterBuffs`가 같은 목록에 넣음)와
  `Nodes.AOEDamage`의 `_buffs`(`_DoAoeBuffAndDamage`)도 같다. 그래서 그 타격이 제가 깎은 방어력·저항, 제가 건 취약, 제 한기가 만든 빙결(저항 −15)을 바로 만나고, 취소된 타격도 버프를 남긴다.
- 피해 뒤에 붙이던 키트를 옮김: 레온하르트(`char_373_lionhd`) S2 저항 감소, 메테오(`char_126_shotst`) S1·S2와 메테오라이트(`char_219_meteo`) S2 방어력 감소, 실버애쉬 더
  레인프로스트(`char_1045_svash2`) S3 새의 취약과 S2 베기(다시 배치된 오퍼레이터의 것도)의 한기, 노시스(`char_206_gnosis`) S2와 재능 단단한 얼음(坚冰)의 한기, 프라마닉스 더
  프레리타(`char_1046_sbell2`) S1의 한기·밀기, 산탈라(`char_341_sntlla`) S2의 한기, 스노우헌터(`char_4211_snhunt`) 재능 짐승(裂云兽)의 한기.
- 노시스 재능의 취약(`gnosis_t_1[weak]`)은 적의 상태가 바뀌는 그 자리에서 따라간다(ON_ABNORMAL_FLAG_DIRTY): 한기를 건 그 타격부터 취약이 든다. 0.1초마다만 보던 것에 `statusApplied`를 더했다.
  그래서 S1의 두 탄은 첫 탄이 한기 배율, 둘째 탄이 빙결 배율이다.
- 리드 더 플레임 섀도우(`char_1020_reed2`) S3의 화흔(灼痕) 폭발(`reed2_t_1[skill_3_diffuse]` ON_OWNER_KILLED): 화흔 든 적이 쓰러지면 둘레의 적에게 화흔이 바로 붙고 피해(`skill_3_aoe`,
  `firstTriggerInterval` 0.1)는 0.1초 뒤에 온다. 폭발은 화흔의 법술 취약을 받고, 그 피해로 쓰러진 적은 다시 터진다. 화흔을 거는 재능 자체(`reed2_t_1`)는 ON_OUTPUT_DAMAGE라 그 피해 뒤가 맞다.
- 바꾸지 않은 것: 이프리트(`char_134_ifrit`) S2의 방어력 감소는 공식이 피해 앞이지만 피해가 마법이라 결과가 같다. 스스로 상태를 거는 `op-*` 키트 가운데 아래 「키트가 스스로 거는 상태」의 오퍼레이터 밖에서 기절·속박·정지처럼 방어·저항·취약이 아닌 상태를 피해 뒤에 거는 것은 아직 안 봤다.
- **엔진의 타격 상태** (2026-12-25, 프리팹의 `_activeBuffs`로 확인): 프로필의 `onHitStatus`(`ai.js resolveHit`)와 체인의 `chain.sluggish`는 그 대상의 피해 바로 앞에 붙는다(체인은 튕긴 대상마다). 그래서 피해를 받을 때 적이 이미 그 상태이고, 빗나가거나 취소된 타격과 적을 쓰러뜨리는 타격도 상태를 남긴다(`statusApplied`). 전에는 피해 뒤, 살아 있을 때만 붙였다. `onHitStatus.duration`은 대상을 받는 함수여도 된다.
  - 걸리는 것: 감속자의 정지(특성의 `_additiveActiveBuffs`; 그레인버즈 `char_4122_grabds`의 야생동물 추가 시간은 `grabds_tr_1`), 체인 캐스터의 정지, 라플란드(`char_140_whitew`)의 침묵, 그레이(`char_253_greyy`)·언더플로우(`char_4137_udflow`)·나란투야(`char_4138_narant`) S2·불피스폴리아(`char_4026_vulpis`) S3·토스카(`char_4244_tocka`) S3·아스트젠 더 라이트체이서(`char_1047_halo2`) S2·아스트젠(`char_135_halo`) S1.
- **소환물·장치·맹약**: 샴페인 폭탄(`token_10031_swire2_gdtrap`)의 정지는 첫 타격의 피해 앞(M2의 `MultiMeleeAttack`은 `_onlyFeedActiveBuffToFirstOne`), 카시미어 6단계 저지 피해의 기절은 `AOEDamage`의 `_buffs`라 그 피해 앞이다. 双眼皮 포탑(`trap_1104_aclasert`)의 취약은 능력의 버프가 아니라 ON_OUTPUT_MODIFIER가 만드는 `damage_scale[input]`인데, 이 배율은 ON_TAKE_DAMAGE라 취약을 건 그 탄부터 든다.
- **출처의 사건(ON_OUTPUT_DAMAGE)으로 붙는 것**: 피해 값은 이미 계산된 뒤지만 대상의 ON_TAKE_DAMAGE와 HP 감소보다 앞이다(`Entity.ApplyModifier`). 그래서 피해량은 그대로이고, 쓰러뜨리는 타격도 상태를 남긴다: 장비 기습 수류탄·최루가스·쉐라그 만년빙과 해머의 전율·전류(`items/shared.js onDamageEnemies`)가 쓰러지는 적에게 건 상태도 축출자의 진압 장비(`act3autochess_equip_acarm145`)로 옮아간다. 시라쿠사 6단계의 공포는 제 추가 피해 뒤, 그 타격 앞이다(템플릿의 노드 차례와 사건): 쓰러뜨리는 타격의 공포도 축출자의 진압 장비로 옮아간다.
  - 약화자 모듈의 공격력 감소(`output_attr_down[atk]` → `attr_down[atk]`)도 이 사건이라 평타의 주 대상만이 아니라 그 오퍼레이터가 주는 모든 피해(스킬·범위)가 건다: `professions.js installUnderminer`(노시스·프라마닉스·샤마르·루실라).
- **키트가 스스로 거는 상태** (2026-12-25, 프리팹·버프 템플릿으로 확인): 피해 앞에 붙고, 쓰러뜨리는 타격과 취소된 타격도 남긴다. 전에는 피해 뒤, 살아 있을 때만 붙였다.
  - W(`char_113_cqbw`) S1 유탄·S3 D12·소환물 '적 방향'(`token_10008_cqbw_box`)의 기절, 플레임테일(`char_420_flamtl`) S2의 기절(두 타격마다), 골든글로우(`char_377_gdglow`) S3 드론의 타격과 자폭(같은 능력이 쏘는 투사체)의 정지, 그레이 더 라이트닝베어러(`char_1027_greyy2`) 재능과 S2의 정지(`greey2_t_1`: 피해 앞에서 확률을 굴림, 여진마다 따로): 능력의 `_activeBuffs`. 레이지 아이언하이드(`char_618_acrbot`) 재능 1의 폭발이 거는 기절: 그 투사체의 버프(`BslimeTalent_1`의 `_projectileBuffs`가 능력의 활성 버프).
  - 그래서 W의 재능 2(기절한 적이 받는 물리 피해 증가, ON_TAKE_DAMAGE)는 기절을 건 그 타격부터 든다: 사거리 안의 적이 받는 S1·S2·S3의 피해가 오른다.
  - 플레임테일의 재능 '선봉의 검술'은 그 공격이 대상마다 붙이는 버프(`flamtl_t_1[attack]`)가 0.2초 뒤(S3 모드 0.15초)에 두 번째 타격을 낸다(전에는 첫 타격과 같은 틱). 이 공격은 휘두름이 시작될 때 고르므로(회피 버프가 있어야 켜짐), 휘두르는 도중의 회피는 그다음 공격부터 든다. 재발 방지: `test/content/kits_t4.test.js`.
  - 시빌라이트 에테르나(`char_4134_cetsyr`) S2의 속박은 능력의 버프가 아니라 자신에게 붙는 `cetsyr_s_2`의 ON_OUTPUT_DAMAGE다: 스킬 동안 자신이 주는 모든 피해가(재능의 '먼지'만이 아니라) 건다. 피해량이 정해진 뒤, HP가 줄기 전이다.
  - 같은 까닭으로 피해 앞으로 옮긴 것(2026-12-26): 머드락(`char_311_mudrok`) S2의 기절(`RollAttack`의 `_activeBuffs`, 적마다 피해 앞에서 확률을 굴림), 켈시 에스페란타(`char_1052_kalts2`) S2의 정지(`AttackEnemy`의 `_activeBuffs`; 다친 아군에게 쏜 탄은 버프가 없음), 레이즈 더 썬더브링어(`char_1043_leizi2`) 재능 추책의 전율(낙뢰 능력의 `_activeBuffs` `leizi2_t_1[buff_start]`), 아스트젠 더 라이트체이서(`char_1047_halo2`) S1의 튕김마다의 정지(특성의 `_additiveActiveBuffs`가 탄의 버프), 지마 더 레이징 타이드(`char_1051_headb2`) 재능 고지대의 정지·S3의 속박(`Headb2AttackHighlandAOEBase._DoAoeBuffAndDamage`: 대상마다 `_buffs` 뒤 피해), 로고스(`char_4133_logos`) 재능 1 탄의 정지(발사 노드의 `_buffDataList`).
  - 레이즈 더 썬더브링어 S3 전류의 전율만 능력의 버프가 아니라 자신에게 붙는 `leizi2_s_3`의 ON_OUTPUT_MODIFIER다: 취소되지 않은 전류 타격(`_filterModifierCancelled`)마다 피해량이 정해진 뒤, HP가 줄기 전에 굴린다. 회피한 타격은 굴리지 않고, 쓰러뜨리는 타격은 남긴다(전에는 살아남은 적만).
  - 머드락 S3의 기절은 피해가 없는 능력(`Stun`, `EmptyAnimatedAbility`)이라 차례가 없다.
  - 같은 까닭으로 피해 앞으로 옮긴 것(2026-12-26, 둘째): 나란투야(`char_4138_narant`) S3 회수 폭발의 정지(`narant_s_3[AOE]`의 `AOEDamage` `_buffs`), 탈룰라(`char_4247_oxi`) S1의 공포, 패신저(`char_472_pasngr`) S3 낙뢰의 정지(튕긴 대상마다), 치우바이(`char_4082_qiubai`) S1의 속박·S2 첫 베기의 정지: 능력의 `_activeBuffs`.
  - 니어 더 래디언트 나이트(`char_1014_nearl2`) 재능 '고난과 어둠을 두려워 말라': `_activeBuffs`가 `nearl2_t_1[combo]`(직전에 배치된 카시미어가 있으면 같은 참 피해 한 번 더) → 기절 차례이고 그 뒤가 능력의 피해다. 그래서 더해진 피해는 기절 앞, 본 피해는 기절 뒤다. 모듈의 `rebornAttack`은 3단계에서 기절이 먼저다. 이 능력은 `_timeMode` 2·`_cooldown` 0.1에 클립이 없어 소환물 '눈 부신 태양'(`token_10019_nearl2_sword`)처럼 대상을 나타날 때 고르고 0.1초 뒤에 친다(전에는 나타난 틱).
  - 나란투야 S3의 회수 폭발은 부메랑이 다 돌아온 때 `narant_s_3`이 그녀에게 있어야 난다(`CheckContainsBuff`): S3 전에 던진 부메랑도 S3 동안 돌아오면 폭발하고, S3에 던진 것이라도 끝난 뒤 돌아오면 폭발하지 않는다(전에는 반대로 던진 때로 정함).
  - 클리프하트(`char_173_slchan`) S2의 기절은 투사체의 `_extraBuffsInTheEnd`(멈출 때)라 피해 뒤가 맞다.
  - **치우바이**: 재능 '빈틈 포착'(`qiubai_t_1`)·'낙화'(`qiubai_t_2`)와 두 모듈의 그래프는 자신에게 붙은 버프의 ON_CALCULATE_DAMAGE이고 거르는 노드가 없다. 그래서 공격만이 아니라 S1의 폭발, S2의 두 베기도 굴리고, 피하거나 무적인 대상에게도 붙는다(전에는 공격이 닿은 뒤만). `DamageViaAttr`인 제 추가 피해는 이 사건이 없다. 모듈의 첫 명중 표시(`qiubai_e_003_t[mark]`)는 재능 버프에 딸려 그녀가 떠나면 사라진다.
    S1의 폭발은 대상에 붙은 `qiubai_s_1[aoe]`가 끝날 때(ON_BUFF_FINISH) 나므로 대상이 먼저 쓰러지면 그때 바로 터지고, 반경은 1.7이다(전에는 1.2, 늘 `duration` 뒤). 낙화의 속박도 S1과 같은 템플릿(`qiubai_s_1[unmovable_effect]`)이라 같은 이펙트가 붙는다.
  - 같은 까닭으로 피해 앞으로 옮긴 것(2026-12-26, 셋째): 텍사스(`char_102_texas`) S2 검의 기절, 텍사스 디 오메르토사(`char_1028_texas2`) S3 배치 폭발·검우의 기절, 울피아누스(`char_4145_ulpia`) S3 닻의 기절, 불피스폴리아(`char_4026_vulpis`) S2(버프 `vulpis_s_2`가 붙을 때 정지, 이미 정지인 적은 기절도), 위셔델(`char_1035_wisdel`) '혼령의 그림자'의 정지·잔영: 능력의 `_activeBuffs`. 위셔델 잔영 폭발의 기절은 `AOEDamage`의 `_buffs`, 왕(`char_2027_wang`) S2 바둑돌의 감속은 피해를 주는 버프(`wang_stone2_t[damage]`) 자체다. 왕 S1의 정지는 첫 피해보다 이미 앞이었다.
  - 불피스폴리아 S1의 추가 마법 피해도 공격의 `_activeBuffs`(`vulpis_s_1[damage]`, 붙을 때 피해)라 공격 자신의 피해보다 먼저이고, 피한 공격에도 온다(전에는 공격 뒤).
  - 위셔델 여진의 잔영 폭발(`wisdel_t_1[projectile_shock]`)은 여진이 맞은 대상마다 붙는 버프라(투사체가 멈출 때의 `_extraBuffsInTheEnd` + `_useExtraBuffsWhenStopHit`: `ActionController.OnHitTarget`이 피해 앞에 붙임) 그 여진의 피해보다 먼저 굴린다. S1의 기절은 여진이 아니라 셋째 탄(`S1_Stun`의 `projectile_chr_wisdel_s1_bomb`: 본체와 같은 속도·원, 피해 배율 없음)이 닿을 때 한 번 건다. 그래서 여진은 기절시키지 않고(전에는 여진마다 다시 걸어 0.65초 길어짐), 본체 피해 뒤다 [추정·엔진: 같은 프레임에 닿는 두 탄은 만든 차례(본체 먼저)로 침].
  - 울피아누스 S3의 닻은 지상 적만 본다: 칸 선택기(`TileSelector._CheckEntities`가 `_targetMotion` 1을 검사)도 투사체의 `HitBehaviour`도 지상만이라, 공중 적은 닻을 멈추지 않고 맞지도 않는다(전에는 둘 다 공중 포함).
  - 같은 까닭으로 피해 앞으로 옮긴 것(2026-12-26, 넷째): 좌락(`char_4121_zuole`) S3 마지막 베기의 기절(`_onlyFeedActiveBuffToLastOne`), 에단(`char_355_ethan`) 재능의 속박(`_additiveActiveBuffs`, 적마다 확률)과 S1의 지속 피해, 프로스트리프(`char_193_frostl`) S1의 감속·S2의 감속과 속박(`_additiveActiveBuffs`), 토스카(`char_4244_tocka`) 재능 2의 공격이 거는 지속 피해와 공격력 감소(맞은 적마다). 테리토리야(`char_4246_dminon`) 재능 2는 투사체의 버프 `dminon_t_2[dead]`가 붙을 때 기절 → 피해 차례다.
  - 토스카 재능 2의 지속 피해는 탄이 나갈 때의 공격력으로 정해진다(투사체의 `CacheAtkToBBBehaviour`). 전에는 닿을 때의 공격력이었다.
  - 미즈키(`char_437_mizuki`) 재능 1만 능력의 버프가 아니라 `BuffToCastTargets`다: 대상은 공격이 나가는 순간(ON_SPELL_ON) 체력이 낮은 순서로 정하고, 대상마다 공격 자신의 피해 뒤에 마법 피해(`mizuki_t_1`) → S2 속박·S3 기절 차례로 붙는다. 그래서 속박·기절은 피해 뒤가 맞다. 전에는 공격 피해 뒤의 체력으로 골라, 공격에 쓰러진 적 대신 다음 적이 맞았다.
  - 상태 하나가 아닌 버프(키가 따로인 감속, 확률, 스플래시 대상)는 프로필·스킬 공격의 `beforeEachHit`에서 붙인다(`ai.js resolveHit`: 맞는 대상마다 그 피해 바로 앞).
- **적의 공격** (2026-12-26, 프리팹으로 확인 — 적의 `dealt`에서 상태를 걸던 자리를 모두 대조): 하나도 사건이 아니라 능력의 버프라 피해 앞에 붙고, 피한 타격과 쓰러뜨리는 타격도 남긴다(전에는 피해 뒤, 맞고 살아 있을 때만).
  - 능력의 `_activeBuffs`: '눈물 흘리는 사내'(`enemy_2034_sythef`·`_2`) 공격의 기절, 함락의 제사장(`enemy_2050_smsha`) 공격의 한기(튄 대상마다), 롯체이서(`enemy_1270_nhstlk`·`_2`)의 출혈, 분쇄돌격병(`enemy_1045_hammer`)·선원(`enemy_1160_hvyslr`)·'집착의 넝쿨'(`enemy_2052_smgia`)의 기절 스킬, 살카즈 후예 처벌자·징벌자(`enemy_1362_dfat`·`_2`)의 기절(대상마다 기절 → 피해),
    '길을 잃은 거대 석상'(`enemy_2003_rockman`)·강화 석궁 기습자(`enemy_1404_msnip`)의 기절, 패스파인더 전달자(`enemy_1219_mtrbty`)의 무장 해제·침묵, '거대하고 못생긴 것'(`enemy_1512_mcmstr`) 자폭의 기절, 子代(`trap_039_dstnta`, 스킬 `sktok_dstnta`)의 기절, 숨은 핵심 '가상적: 고치'(`enemy_9035_acspider_2`)의 독.
  - 재능의 `_additiveActiveBuffs`: 스컬슈레더(`enemy_1500_skulsr`) 유탄의 방어력 −50 %(`_targetFamilyMask` 1 = 저지되지 않은 공격만; 이제 그 유탄부터 깎인 방어력을 만난다), '폼페이'(`enemy_1050_lslime`)의 화상.
  - 쓰러질 때의 투사체(`BslimeTalent_1` `_projectileBuffs`): 빙폭 원석충(`enemy_1067_snslime`)·빙원 가드(`enemy_1191_krgrg`)·'제트 캐니스터'(`enemy_1385_winbom`)의 한기, 펑취안·치훙(`enemy_1203_sfhu`·`_2`)의 공격 속도 감소.
  - 출혈의 피해(`enemy_nhstlk_t[bleeding]`)와 '폼페이'의 화상(`periodic_magic_damage`)은 `NoSourceDamage`라 출처가 없다. 출혈은 `_isUndeadable`이라 마지막 HP 1은 남긴다(임계의 부여 카드 `출혈`도 같은 모듈). 전에는 그 적이 출처였고 출혈로도 쓰러졌다.
  - 튀는 탄(`ChainLightningHitBehaviour`, 함락의 제사장·살카즈 후예 체인 캐스터 `enemy_1225_dkmage`)은 첫 대상이 피해도 튄다: `ChainedSelector`가 튈 대상을 피해 결과와 상관없이 모두 고른다. 전에는 첫 타격이 맞아야 튀었다.
  - 코드: 적의 평타는 프로필 `onHitStatus`·`onEachHit`(`ai.js enemyHit`), 그 밖의 공격 버프는 `archetypes.js beforeHit`(계산 앞의 `hitOut`)이다. 무적인 대상과 빗나간 공격에도 붙는다(2026-12-27, 위 「명중률 감소는 한 우선순위에서 굴린다」). 재발 방지: `test/content/enemy_buffs_first.test.js`(자폭·子代·고치의 독은 이 시험에 없음).
- **이네스 S1 '그림자 습격'**(2026-12-26, 공식 클라에서 확인): 배치 코스트와 지속 피해(`ines_s_1[damage]`)는 탄의 버프라 피해보다 먼저 붙고, 피한 타격과 쓰러뜨리는 타격도 준다. 지속 피해의 값은 붙는 순간의 공격력으로 정해지고(전: 초마다 그때의 공격력), 첫 피해는 0.9초, 그 뒤 1초마다다(전: 1초). `independentCharacterSource`가 없는 EXTEND라 적마다 하나다: 다른 이네스가 다시 걸면 처음 것의 시간과 값만 바뀐다(전: 이네스마다 따로). 재발 방지: `test/content/kit_auras.test.js`.
- 재발 방지: `test/content/active_buffs_first.test.js`(위 스킬을 첫 타격의 계산 때 적의 능력치로, 엔진·맹약·키트의 상태는 그 타격 때 붙어 있는지로 본다), `test/content/items_act3_battle.test.js`(쓰러지는 적의 상태), `test/content/tokens_devices.test.js`(포탑).

## 아스트젠 더 라이트체이서 S3의 잠금과 연결 피해 (2026-12-26, 공식 클라에서 확인)

출처: 공식 클라 `LockTargetAbility.OnTick`·`_UpdateTargets`, `AdvancedSelectorWithTagAndBuffKey`, `Buff.OnTick`·`MarkFinish`, `Buff.OverrideGroup._DoUpdateInternal`, `PriorityQueue.Add`, `Nodes.FixedValueDamage`,
프리팹 `char_1047_halo2`의 S3 모드, 버프 템플릿 `halo2_s_3_link`·`halo2_s_3_link_damage`. 코드 `server/sim/content/kits/ops/op-halo2.js` `updateLocks`·`pass`.

- **잠금**: 아스트젠 더 라이트체이서(`char_1047_halo2`) S3 '병렬 연쇄'의 잠금은 공격이 아니라 S3 모드의 `LinkEnemy`가 한다. 스킬의 첫 틱부터 0.1초마다 범위 안에서 이미 잠근 적을 두고, 빈자리(`max_target`)를
  공격 순서대로 채운다. 범위를 나가거나 고를 수 없게 된 적은 그때 놓는다. 공격은 그녀가 잠근 적만 고른다(`S3_Attack`의 선택기가 `halo2_s_3_link`를 봄): 프로필의 `skipEnemy(적, 유닛)`.
- **연결 피해**: 잠긴 적이 받는 마법 피해면 누가 준 것이든(취소된 피해와 연결 피해 자신은 빼고) 그 공격값(저항 전, `originAtk`) × `atk_share`를, 그때 공격이 고를 수 있는 다른 잠긴 적에게 버프로 건다.
  버프는 첫 발동을 기다리지 않아(`waitFirstTriggerInterval` 꺼짐) 그 적의 다음 버프 틱에 피해가 난다(0.1초 뒤가 아님). 출처 없는 마법 피해라 그녀의 피해 증가·관통은 안 들고, 받는 적의 저항·취약은 든다. 타격음도 없다.
- **겹칠 때**: 한 적에게 여럿이 걸리면 같은 덮어쓰기 묶음이라 먼저 걸린 하나만 켜지지만, 그것이 피해를 주고 끝나며(`FinishBuff` `_updateOverrideMap`) 다음 것을 켜고, 같은 틱의 차례가 뒤에 오므로 모두 그 틱에 피해를 준다.
- 넘기는 공격값에는 계산 때 붙은 공격 배율이 들고 피해 배율은 안 든다(「공격 배율과 피해 배율」).
- 연결선은 잠근 적이 둘 이상일 때만 보인다(`'link'` 사건의 `ids`, 잠금이 바뀔 때마다). 버프의 소리 `halo2:s3link`는 새로 잠근 적마다.
- 재발 방지: `test/content/op_halo2_links.test.js`

## 지속형 스킬의 버프는 주문에 붙는다 (2026-12-26, 공식 클라에서 확인)
출처: `ActiveBuffAbility.OnWaitForPreDelay`·`DoOnSpellStart`(→ `Ability.UpdateCooldown`)·`OnWaitForPostDelay`, `ToggleSkill.DoCast`, `AttachOrDetachSkill.DoCast`, `SkillState.OnExit`, 스킬 프리팹의 뿌리 능력(풀 전수).
- **규칙**: 지속형·탄약형·토글 스킬의 능력이 버프 능력이면 버프는 시전 한 프레임 뒤의 주문에서 붙고, 지속시간도 그때부터 센다. 자동 조작의 시전(프레임 F)은 F+1의 코루틴 차례에 붙고 F+1+지속시간의 틱에 끝난다. 자기 틱의 시전(자동 스킬·등장할 때 시전)은 다음 단계의 유닛 줄 앞에 붙는다. 그 사이 유닛은 옛 공격으로 휘두르고 친다. 전에는 시전한 틱에 붙었다.
- **시전 때의 일**: SP 소모, ON_SKILL_START(`skillCast`)·ON_SKILL_CAST_SUCCEED(`skillSucceed`), 화면의 켜짐, 스킬 상태로 가며 휘두름 끊기, SP 정지. **주문 때의 일**: 수정치·범위·공격, 키트의 `onStart`, `skillStart`, 지속시간과 탄약.
- **그 사이의 기절·빙결·수면**: 스킬 상태의 시전은 버프를 잃고 스킬이 끝난다(SP는 이미 썼다). 상태를 바꾸지 않는 시전은 그대로 켜진다. 뿌리가 묶음이고 묶음이 그 자식을 끊지 않으면(`_alsoInterruptCurrentSubAbility`와 `_interruptableSubAbilityIndice`, 병렬은 `_alsoInterruptSubAbilities`) 스킬 상태만 끝나고 버프는 붙는다(자료 `cast.carry`: 굼 S2, 첸 더 던스트릭 S3, 울피아누스 S3 등 아홉).
- **시전한 자리에서 바뀌는 것**: `ToggleSkill`(`cast.frames` 0)과 `AttachOrDetachSkill`, 뿌리가 공격 능력인 스킬은 기다리지 않는다.
- **기다림이 긴 하나**: `skchr_angel2_1`은 `_waitForCasting`이 켜지고 `_preDelay` 0.3초라 9프레임 뒤다.
- **첸 더 던스트릭 S3**: 첫 능력 `EmitProjectile`의 버프는 소리뿐(`lifeTimeType` 0)이라, 스킬의 버프는 다음 능력 `SwitchMode`의 주문에서 붙는다(`cast.buff` 3). 시작 클립 13프레임 → 검기 → 16프레임째에 S3 모드와 지속시간 20초 → 17프레임째 첫 휘두름.
- **순차 묶음**: 첫 능력이 버프면 다음 능력(울피아누스 S3 `AOEAttack`, Mon3tr S3 `Respawn` 등)은 주문 한 프레임 뒤에 시전된다. 버프가 클립 뒤에 오면(키트의 `durationAfterCast`) 버프와 지속시간은 클립이 끝난 다음 프레임이고, 그 버프의 수정치·범위·공격도 그때다(`modsAfterCast`: `skchr_vendla_2`, `skchr_blemsh_2`, `skchr_yu_2`, 치우바이 S2의 범위). 치우바이 S2의 첫 검은 제 범위(4-1)로 대상을 고른다.
- **구현**: 추출기 `tools/local-extract/skill_cast.py buff_wait` → 자료 `cast.buff`(프레임 수)·`cast.next` → `server/sim/skills.js _awaitSpell`·`_startTimed`. `skill.active`는 주문부터 참이다. 시전부터 물어야 하는 곳은 `skill.running`(다시 시전·SP)이나 `skill.inUse`(`skillCast`를 듣는 효과: 지마 더 레이징 타이드 재능 2, 장비 `act3autochess_equip_acarm153`, 기습 맹약)를 쓴다. 시험이 때가 아니라 효과를 보면 `battleHarness.js`의 `castNow`·`spellNow`를 쓴다.
- 아미야(`skchr_amiya3_2`) `S2Attack`의 대상은 주문 프레임에 고른다 [추정·엔진: 공식은 한 프레임 뒤; `onStart`가 주문에 불려서].
- 재발 방지: 원인 제거 — 프레임 수는 추출기가 프리팹에서 읽고, 모르는 꼴이면 멈춘다. 엔진은 `test/sim/timed-skill-spell.test.js`.

## 다시 배치할 때의 배치 코스트 (2026-12-27, 공식 클라에서 확인)

- **규칙**: 오퍼레이터의 카드는 필드에서 퇴장할 때마다 횟수를 1 올리고(`Deck.Card.OnRecycle`), 배치 코스트는 내림(기본 × min(2, 1 + 0.5 × 횟수))이다(`Deck.Card.get_rawCost`, `CHARACTER_RESPAWN_COST_MULTIPLIER` 0.5·`CHARACTER_RESPAWN_COST_MAX_MULTIPLIER` 2). 첫 재배치는 1.5배, 두 번째부터 2배다. 전: 늘 기본 코스트.
- **차례**: 기본에는 편성 보정(「키트의 범위 오라」의 편성 버프)과 임계의 유물 「얼음 숫돌」의 2배가 이미 들어 있다. 다음 배치까지 가는 카드 버프의 증감은 오른 값 뒤에 든다(`get_cost`).
- **세는 퇴장**: 쓰러짐과 퇴각 모두(행상인의 퇴각, 스킬이 시킨 퇴각 포함). 곧바로 무료로 다시 서는 부활도 센다: 【에기르】·【불굴】·'M3 고치 갑옷'·전략 '에르망가르드'는 다음 배치의 코스트와 재배치 시간을 0으로 만드는 카드 버프(`CreateCardBuff` `UNTIL_NEXT_SPAWN`)일 뿐이고 카드는 보통처럼 회수된다. 그래서 무료로 선 뒤 다시 쓰러지면 두 번째다.
- **안 세는 퇴장**: 카드를 회수하지 않는 퇴장 둘(`BattleController.OnCharacterFinished`: `RESPAWN_SELF`, `MOVE_LIKE_RESPAWN_SELF`). 이 서버에서는 【이동】(`Battle.moveRedeploy`, 퇴장이 아님)과 【기습】의 점프(`raid`)가 뒤의 것이고, 앞의 것을 쓰는 자리는 없다.
- **연합 방어** (2026-12-27 시즌별로 나눔): 새 전투라 자기 전투에서 센 횟수는 두 시즌 모두 이어지지 않는다. 갈리는 것은 쓰러진 채 들어와 시작 때 강제 퇴장하는 오퍼레이터의 첫 재배치다(시즌 스위치 `shared/seasons.js uniteResetsCost`).
  - **맹약**: 1.5배(강제 퇴장이 1회). 연합 방어로 넘기는 값은 HP·SP 비율뿐이고(`HelpBattleData.BattleChessStatus`), 그 기록이 없는 오퍼레이터는 배치한 뒤 `Entity.FinishWithNoReason`으로 끝내며, 이 이유는 카드를 보통처럼 회수한다(`BattleController.OnCharacterFinished`). 자기 전투에서 두 번 쓰러졌어도 2배가 아니다.
  - **규정**: 처음 값 [ASSUMED·CN: PRTS 「卫戍协议/帮助v2」 联防阶段 「部署费用回归初始部署费用」. 이 문장은 규정이 시작된 뒤의 도움말(2026-12-10 추가)에만 있고 그전 도움말에는 없어 「남은 재배치 시간 상속」처럼 규정의 규칙으로 본다. 문장에 시즌 표시는 없고, 규정의 클라에서는 확인하지 않음].
- **소환물**은 오르지 않는다(`TokenCard.get_rawCost`에 배율이 없음). 횟수를 끄는 버프(`not_add_respawn_cost_cnt`)는 이 모드에 없다: 전역 버프 프리팹(EN 914개·CN 990개)·버프 템플릿·표·레벨 전수에서 `char_1048_orchd2`만 쓴다.
- **코드**: 셈은 `server/sim/units.js Unit.cardCost` 하나다. 횟수는 `battle/deploy.js _remove`가 올리고, 카드 버프 자리(`costDelta`·`costSwap`)는 `_deploy`가 비운다. 코스트를 내는 자리, 쓰러진 상태 표시(`_downState`), 정보 창이 모두 이것을 읽는다.
- **키트가 보는 코스트**:
  - 오퍼레이터의 능력치 코스트(안 오름): 위디(`char_400_weedy`) PUS-X와 인포서(`char_4036_forcer`) 특성의 환급(`return_deploy_cost`, 내림; 전: 소수까지 줌), 클로저(`char_4228_closur`) S2의 환급(`closur_s_2[friend]`, 올림).
  - 카드의 지금 코스트(오름): 실버애쉬 더 레인프로스트(`char_1045_svash2`)의 <눈보라의 눈> 왼쪽·오른쪽 나누기와 가장 가까운 카드(대기 줄은 코스트가 바뀌면 다시 정렬됨). S1·S2의 감소는 오른 값에서 뺀다. S3의 첫 발동이 맞바꾸는 것은 오르기 전의 코스트이고 다음 배치에서 끝난다(`svash2_s_3[deck_build]`; 전: 전투 끝까지 남음).
  - 와일드메인(`char_496_wildmn`) 재능의 감소도 오른 값에서 뺀다.
- **정보 창**: 쓰러진 오퍼레이터는 지금 다시 배치하는 코스트, 서 있는 오퍼레이터는 자기 코스트(`unitStatsEntry` `cost`). 쓰러진 오퍼레이터 위의 표시는 숫자가 아니라 「DP」라 그대로다.
- 재발 방지: `test/match/redeploy-cost.test.js`

## 공격 배율과 피해 배율 (2026-12-26, 공식 클라에서 확인)

- **규칙**: 버프가 피해를 키우거나 줄이는 자리는 그 노드가 도는 사건으로 갈린다. 계산 사건(ON_CALCULATE_DAMAGE·ON_BEING_CALCULATE_DAMAGE)의 `AtkScaleUp`(곱함)·`AtkAdditionUpBeforeCalcDamage`(더함)는 **공격값**을 바꾼다: 방어력·마법 저항 앞이고, 피해의 `originAtk`에 든다. 그 뒤 사건(ON_OUTPUT_DAMAGE·ON_TAKE_DAMAGE·ON_APPLYING_MODIFIER 등)의 `DamageScale`·`ModifierScaleUp`·`DamageScaleBaseOnDistance`와 `BlockDamage`는 **셈이 끝난 피해**를 바꾼다: `originAtk`에는 안 든다. 근거: `BattleFormula.CalculateDamage`, `AttackInfo.GetFinalAtk`, `BattleUtil.CalculateDamageBySource`.
- **구현**: `hit` 훅에서 앞의 것은 `dmg.amount`(`noCalc` 피해는 건너뜀), 뒤의 것은 `dmg.mul`(`server/sim/damage.js makeDamageInfo`). 공격값을 넘겨받는 효과(아스트젠 더 라이트체이서 S3의 연결 피해, 장비 페가수스의 랜스·페가수스의 영광)는 `dmg.amount`를 읽는다. 두 장비는 모든 공격 배율 뒤에 읽는다(`items/shared.js ORIGIN_ATK_PRIORITY`).
- 붉은 숫자의 예상 피해에는 공격 배율이 하나도 안 든다(계산 사건의 것도, 스킬의 것도) → `ui.md` 「전투 화면 UI」 ④ 「예상 피해」.
- 템플릿에 피해를 거르는 노드(`FilterAbilityFamily` 등)가 없으면 배율은 공격만이 아니라 그 유닛의 피해 전부에 걸린다(장비·맹약의 추가 피해, 글래디아 S3 회오리). 공격 배율은 취소된 타격에서도 돌므로 `calc`로 단다. 끌기 피해(`DamageByDistance`, 클리프하트·글래디아 정예 모듈)와 아오스타 재능의 출혈(`ApplyCacheAtkDamageFromBuff`)은 출처 없이 계산해 공격 배율이 안 걸린다(`noCalc`). 계산 사건의 방어력 무시(비질 재능 2, 아이린 재능 1, 레싱 DRE-Y)도 `noCalc` 피해는 건너뛴다. 비질 재능 2는 거르는 노드가 없어 공격이 아닌 피해에도 걸리고, 비질의 것은 늑대 무리가 막은 적에게, 늑대 무리의 것은 누가 막은 적이든 걸린다. HAM-X(페페·지마 더 레이징 타이드)의 적 수는 그 공격 능력이 시전한 대상 수(주 대상 + 스플래시)이고 시전이 끝나면 비워진다.
- **특성의 공격 배율**은 프로필의 `calcMul`(`battle/players.js _setupUnit`이 `hit` 훅 `calc`로 단다)이고, 공격 능력 자신의 배율(로드의 원거리 ×0.8, 사냥꾼의 탄환, 무에나의 특성)은 `dmgMul`이다. `calcMul`인 것(버프 템플릿과 프리팹으로 확인): 교관(`support_warrior_trait`·`alga_tr`, 자기가 막지 않은 적), 전술가(`vigil_tr`·`mlyss_tr`·`mitm_tr_1`·`closur_tr`, 자기 소환물이 막은 적), 산탄사수(표식 `excu_tr[mark]` 등이 붙은 앞줄; 이그제큐터 S1은 사거리 전부), 명사수 모듈과 메테오 재능(`airforce_enhance`), 혼·스카디·니어 더 래디언트 나이트(그 검도)의 모듈(누가 막든). 비질 S3의 추가 타격도 비질이 준 것이면 전술가 배율이 걸린다.
- `AdvancedApplyDamage`의 `_emitSourceOnCalculateDamage`는 `_noSource`가 켜졌을 때만 읽는다: 꺼져 있어도 출처가 있으면 계산 사건이 돈다(스톰아이 S3의 추가 타격에 재능 1이 굴려짐).
- 수르트 S2의 ×1.4는 `FilterAbilityValidCastTargetCnt`가 그 피해의 능력을 물으므로 공격만이다. 비그나 CHG-Y의 HP 조건은 이하(LE)다.
- 비나 빅토리아 두 번째 모듈의 ×1.15(`siege2_e_003_t`)는 출처의 ON_BEFORE_TARGET_APPLY_MODIFIER라 대상의 보호막이 깎고 남은 값에 곱한다(훅 `hpDamage`의 `mul`).
- **쏠 때의 공격력으로 맞는 투사체** (2026-12-27, 공식 클라에서 확인): 공격 능력(`RangedAttack`·`ProjectileToTileAbility`)의 `_useCachedAtkOnly`가 켜져 있으면 피해 노드가 `ApplyCacheAtkDamageFromProjectile`이 되어, 맞을 때가 아니라 쏠 때의 공격력으로 셈한다. 프리팹에서 뽑아 투사체 기록의 `cached`로 싣고(`op_projectiles.py cached_flags`·`enemy_projectiles.py shot` → `chess.json`·`backups.json`·`enemies.json`), `ai.js`가 그 표시로 쏠 때의 공격력을 넘긴다: 블레이즈 디 이그나이팅 스파크 S3, 위셔델 S3, 엑시아 더 뉴 커버넌트 S2, 패신저 S3, W S3, 유키 마코토 S1, 비이와 토가와 사키코의 공격 전부, 적 제국 아틸러리 타게티어(`enemy_1112_emppnt`). 전에는 토가와 사키코·비이·W만 키트가 손으로 했다. 한 투사체를 두 방식으로 쏘는 능력이 있으면 추출이 멈춘다.
- 재발 방지: `test/content/attack_multiplier.test.js`, `test/content/calc_multiplier_sweep.test.js`(모든 오퍼레이터: 공격과 공격 아닌 피해의 공격 배율이 같음)

## 임계의 유물 (2026-12-23, 관리자 결정 2026-12-13 ~ 2026-12-23)

- 공식 모드에 없는 기능이다(`feat`). 통합전략의 소장품 128장(하 47·중 42·상 39)을 임계의 세 회차에서 받는다. **효과가 있는 것은 정비·경제·LP 14장, 적 수치 21장, 아군 상시 수치 33장, 조건 따라 변하는 수치 17장, 발동하고 쌓이는 버프 16장, 보호막·피해 무효·배치 13장, 적에게 주는 효과·피해 14장이다**(아래). 효과가 없는 유물은 남지 않았다.
- **표는 한 곳** `shared/ascensionRelics.js ASCENSION_RELICS`다: 통합전략 ID(`rogue_1_relic_a20` 꼴), 등급(1·2·3, 내부 값: 화면에는 색으로만), 이름(중국어 원문), 설명, 수치(`values`). 효과는 수치를 여기서만 읽고, 설명의 숫자도 같은 `values`로 채운다(`t(relic.desc, relicDescParams(relic))`: 뒤에 %가 붙는 칸은 백분율로). 효과가 같은 두 소장품은 한 장이다: '부러진 검'('파도 분쇄자'), '초점'('쉐이의 분노'), '시간의 끝'(《세상의 아름다움과 추함》).
- 어느 유물을 넣는지와 등급·수치는 [ASSUMED·자료 없음: 공식 모드에 없는 유물 — 관리자가 정함]. 일부 수치는 통합전략과 다르다. 잰 세기에 맞춰 수치를 바꾸지 않는다(maintainer decision 2026-12-13). 적 수치 21장만은 2026-12-25에 한꺼번에 다시 정했다(maintainer decision 2026-12-25): 원본 수치가 등급에 맞으면 원본, 넘치면 원본에 가까운 값. 원본과 다른 것은 제식 저항 도구(+20 → +15%)·황제의 소장품(+30 → +25%)·'검은 밤의 속삭임'(−10 → −7%)·금박 장식 주사위(−15 → −10%)·'바다의 맥박'(아군 공속 +10 → +15)·브로큰 스태프 - 해독(캐스터 1명당 −12 → 원거리 1명당 −4: 이 모드는 직군이 아니라 맹약으로 모음)·하곡의 제례(아래)다. 아군 유물인 브로큰 보우 - 속사도 같은 까닭으로 세는 대상을 바꾸고 수치를 다시 정했다(스나이퍼 1명당 공속 +12 → 원거리 1명당 +4, 최대 8명은 그대로; maintainer decision 2026-12-25).
- 수치를 거는 칸: 아군의 공격력·방어력·최대 HP %는 설명에 「최종」이 있으면 최종 승산, 없으면 직접 승산이다. 어느 칸인지는 원본대로다(maintainer decision 2026-12-23).
  - **오퍼레이터 자신의 수치**(최종 승산): 원본은 전투 전에 기본 능력치를 `× (1 + 소장품 값의 합)`으로 고쳐 쓴다(소장품 키 `char_attribute_mul`·`layer_char_attribute_mul`·`char_random_target_attribute`·`layer_char_random_target_attribute`·`char_specific_target_attribute_cost`·`char_squad_attribute_mul`·`…_ex`, `RoguelikeBattleManager`의 `PreProcessCharacter`, 공식 클라에서 확인). 그래서 **유물끼리는 더해지고** 맹약의 %·다른 재배치 시간 감소와는 곱해진다. 코드는 `relics.js`의 `own` 칸이고, 합은 오퍼레이터마다 버프 하나(`relic:own`)에 둔다. 기본 능력치만 고치므로 전투 중에 고정값으로 더해지는 몫(`atkFlat`·`defFlat`·`hpFlat`, 최종 가산 `atkFinal`·`defFinal`: 아고르가 삼킨 기본 공격력 따위)에는 곱해지지 않는다(2026-12-24; 전에는 최종 승산 `atkMul`·`defMul`·`hpMul`에 실어 그 몫에도 곱했다): 버프의 칸은 기본값의 배율 `atkBaseMul`·`defBaseMul`·`hpBaseMul`(`units.js _recalc`)이다. 유닛의 기본 능력치를 읽는 내용(아고르가 삼키는 기본 공격력, 비르투오사 S3이 고르는 기본 능력치 1위, 필드를 떠난 골든글로우·리의 폭발)은 고쳐 쓴 값 `s.baseAtk`·`s.baseDef`·`s.baseMaxHp`를 읽는다. 보유 등급과 특질의 배율이 먼저 곱해진다(「특질과 보유 등급의 배율은 기본 능력치를 고쳐 쓴다」). 재발 방지: `test/match/ascension-relics-allies.test.js`(「fixed amount」). 카제마루(`char_4016_kazema`)의 <대역>은 소환물이 아니라 같은 캐릭터의 다른 모드라(charpack `_modes`, 버프 템플릿 `kazema_switchend`의 `SwitchMode`, 공식 클라에서 확인) 고쳐 쓴 기본 능력치가 <대역>에도 통째로 걸린다: <대역>은 자기 공격력·방어력·최대 HP 그대로이고 특성의 `atk`(모듈 +15%)만 더한다(2026-12-24, 위 「인형사의 교대」; 같은 시험의 「风丸 as her <替身>」). 해당하는 유물은 22장이다: 악취 나는 지혈제·구급상자·정체불명의 기기, 황제의 은총·귀족 레이피어·올드 가디언의 창, 헌신의 목걸이·은식기·망가진 리볼버 탄창, 이철 원형 방패·오래된 증기 갑옷, '영원한 밤의 염탐', 브로큰 스피어 - 임전무퇴, 낡은 부들부채, 담대함의 칼날, 생존자 협약, '칼춤', 얼음 숫돌, 승리의 거문고, 살생부의 늘 붙는 몫, '부러진 검'(재배치 시간도).
  - 버프로 거는 공격력·방어력 %는 원본도 직접 승산이다. 강타 둘(유기농 통조림·시라쿠사인의 분노)과 무용수 인형의 최종 승산만 관리자가 정한 것이다(무용수 인형은 `own` 칸에 든다: 위의 유물끼리 더해짐).
- **누가 받나: 설명이 「모든 아군 유닛」이면 소환물도, 「오퍼레이터」면 오퍼레이터만** (2026-12-23, maintainer decision 2026-12-23: 원본대로). 원본의 소장품은 대상 직군(`selector.profession`)을 적지 않으면 오퍼레이터와 소환물(직업 마스크 767)이 받고, 장치는 받지 않는다. 소환물의 카드(`Deck.TokenCard`)도 오퍼레이터의 카드와 같은 생성 과정에서, 카드 없이 나오는 소환물은 만들 때 `RoguelikeBattleManager`의 `PreProcessCharacter`를 지나므로 전투 전에 고치는 능력치(최대 HP·방어력·마법 저항·초당 회복·공속)도, 유닛 자신의 능력(영광의 어깨띠)도 받는다. **전역 버프로 거는 유물은 분류가 TRAP_OR_ITEM인 소환물(데이터 `trapCategory`: 메딕프로브·샴페인 폭탄·바둑돌 …)에게는 붙지 않는다**(대상 분류 `targetCategory` 1). 공식 클라에서 확인.
  - **일어서는 소환물은 일어설 때 받는다** (2026-12-24, 공식 클라에서 확인 — 프리팹 뿌리 `RallyPoint`, 버프 템플릿 `vigil_wolf_t_1[reborn]`·`mlyss_wtrman_t_1[reborn…]`·`trshrb_t_1[reborn]`의 `SwitchRallyPointCategory`·`RallyPointReborn` → `BattleController.OnRallyPointLikeReborn`). 늑대 무리(`token_10028_vigil_wolf`)·유동체(`token_10030_mlyss_wtrman`)·체리 3호(`token_10037_mitm_trshrb`)는 배치 뒤 전환이 끝날 때까지(1초, 유동체의 분열 복제는 1.2초) 분류가 TRAP_OR_ITEM이라 전역 버프로 거는 유물을 받지 못하고, 전환이 끝나는 순간 받는다(전에는 배치 때 줌). 전투 전에 고치는 능력치와 유닛 자신의 능력은 처음부터다. 체리 3호의 잔해는 전역 버프로 거는 유물을 끝내 받지 못한다(「전술 포인트를 오가면 버프가 지워진다」). 지휘 센터(`token_10066_closur_ourbase`)는 태어나자마자 분류가 바뀌어(`closur_passive`) 처음부터 다 받는다.
    - 울부짖는 잡상의 1초마다 보기는 일어선 때부터, 약용 재갈은 일어설 때와 쓰러졌다 돌아올 때마다, 황실의 금빛 브로치의 피해 무효는 처음 일어설 때 한 번(전투에 1회), 생존의 나무 갑옷은 전투 시작 때 아직 전환 중이면 일어설 때.
    - **쓰러져 전술 포인트로 바뀌는 것은 죽음이 아니고, 거기서 돌아오는 것은 배치가 아니다**(`ON_BEFORE_TRY_SET_HP_ZERO`에서 분류만 바뀌어 ON_OWNER_KILLED가 없고, 돌아올 때 ON_OWNER_POST_BORN이 없음). 그래서 '글로리 팩'은 그때 터지지 않고, '초점'은 돌아올 때 치지 않는다(전에는 둘 다 발동).
    - 코드: 전환 버프의 `onExpire`가 `tokens.js standsUp` → `Battle.rejoinGlobalBuffs`(훅 `rejoin`), `relics.js`의 `switching`·`eachTaker`·`waitsOnTile`. 돌아오는 배치는 훅 `deploy`에 `back`이 붙는다. 재발 방지: `test/match/ascension-relics-summons.test.js`(「stands up」 둘).
  - **전역 버프를 다시 받는 블레이즈 디 이그나이팅 스파크**(`char_1040_blaze2`, 위의 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」)도 유물의 것이 처음부터다: 약용 재갈·린수비늘 방패·배치 뒤 시간 버프 셋·경작자의 보증서·울부짖는 잡상·암초 슈트는 다시 시작하고, 유물이 만든 시간 버프와 《권경삼문》의 공격력·수행용 뇌침의 SP 회복은 쓰러질 때 끝난다. 전투에 1회인 것(황실의 금빛 브로치·피로 물든 사전·전투 시작 때의 보호막)은 다시 생기지 않는다. 《제2경제개혁법》의 SP는 ON_OWNER_BORN이라 다시 주지 않는다.
  - 배치 유형이 맞는 모든 소환물(TRAP_OR_ITEM도): 근거리 공격력 셋(황제의 은총·귀족 레이피어·올드 가디언의 창)·원거리 공격력 셋(헌신의 목걸이·은식기·망가진 리볼버 탄창) — 직군 없이 `selector.buildable`만 적은 `char_attribute_mul`이라 전투 전에 고치는 능력치다(공개 표 `roguelike_topic_table`).
  - 모든 소환물: 악취 나는 지혈제·구급상자·정체불명의 기기, 이철 원형 방패·오래된 증기 갑옷, 공연용 향수·'힘노이의 황홀', 코인 인형·기사 계율·신편·황금 술의 성배, Friston.P, '바다의 맥박', 황실의 금빛 브로치의 마법 저항, 영광의 어깨띠.
  - TRAP_OR_ITEM이 아닌 소환물: 바닐라 사르시 탄산음료·파울비스트 푸아그라·매혹의 향수, 브로큰 보우 - 속사, 꿈틀대는 식탐, 여황의 소원, 디자이너의 자·'아츠 킬러', 프로텍터 - 모래탑, 울부짖는 잡상(스킬이 없는 소환물은 「효과 중」일 수 없으므로 늘 오름), 황실의 금빛 브로치의 피해 무효, 약용 재갈. 근거리 유닛만: 우르수스 융단·생존의 나무 갑옷. 원거리 유닛만: 암초 슈트·린수비늘 방패.
  - 버프 없이 능력으로 도는 것(모든 소환물): '초점'은 소환물의 배치에도, '글로리 팩'은 소환물이 쓰러져도 발동한다(일어서는 소환물은 위의 예외; 아래 「적에게 주는 효과·피해 14장」).
  - 입히는 피해가 오르는 것: 블레이즈의 전기톱·스카우트의 조준경은 소환물이 입히는 피해도, 분류와 상관없이 오른다(아래 「주는 피해」).
  - 근거리·원거리(`selector.buildable`)는 그 캐릭터 표 줄의 `position`이다(`BattleCharacterData.deployPositionFromData`, 공식 클라에서 확인). 놓인 칸이 아니다. 두 칸 모두에 놓는 소환물(`ALL`: 유동체 …)은 어느 쪽도 아니다.
  - 코드: `relics.js`의 `isUnit`(전투 전 능력치·자신의 능력)·`takesBuff`(전역 버프)·`isMeleeUnit`·`isRangedUnit`과 `eachUnit`(전투를 시작하는 보드의 소환물은 처음부터, 나중에 만든 소환물은 첫 배치 때 다른 효과보다 먼저 한 번), 전역 버프로 거는 것은 `eachTaker`(훅 `rejoin`에도).
  - 적 기록으로 된 아군(염우, 라이타니엔·쉐라그의 걷는 아군)은 받지 않는다 [ASSUMED·자료 없음: 이 모드의 맹약이 부르는 유닛이라 통합전략에 대응이 없음].
- 이름: 한국 클라이언트의 통합전략 표(`roguelike_topic_table`)의 이름이다(여섯 테마 모두; 5·6은 한국 출시 전에 손으로 옮겼던 21장을 2026-12-24에 한국 클라이언트의 이름으로 바꿨다). 설명은 원문을 옮기지 않고 이 모드의 효과를 짧게 적은 것이다.
- **전투까지 가는 길**: 전투 스펙의 `flags.relics` = 플레이어 id → 가진 유물(`{ id, round }`, 고른 차례; `Match.relicFlags`). 일반 라운드(미리보기·리허설 포함)는 그 플레이어, 능력치 미리보기도 같음(가진 유물이 미리보기 캐시의 열쇠에 들어감; 무작위 1명을 뽑는 세 장 `RANDOM_RELICS`만 뺌), 최종 공세·히든 코어는 그 필드의 두 사람, 연합 방어는 도우미와 **적을 흘린 사람**(그 필드에 보드가 없어도)이다. 아무도 유물이 없으면 칸이 없어 다른 매치의 스펙은 그대로다. `simRuleFlags`는 매치의 규칙만 내므로 플레이어의 것은 여기 싣지 않는다.
- **효과가 들어갈 자리**: `server/sim/content/relics.js`의 두 표. `BATTLE_RELICS`(id → 전투 시작 때 도는 함수, 다른 내용 모듈이 모두 걸린 뒤)와 `PREP_RELICS`(id → 정비 쪽 훅 묶음, 메타 등록 키 `relic:<id>`; 가진 사람에게만, 장비 다음·지속 효과 앞에 돈다). 한 장의 오류는 기록되고 나머지는 돈다.
- **이펙트** (2026-12-26, 관리자 결정 2026-12-26): 원본에 이펙트가 있는 유물은 그것을 띄운다. 배치된 내내 도는 다섯 장('칼춤'·얼음 숫돌·생존자 협약·담대함의 칼날·살생부)은 `relics.js showsOn`이 배치 때 수치 없는 버프 `relic:<id>:shown`을 붙이고, 버프가 있는 동안 도는 아홉 장은 그 버프를 화면에 보내고(`visible`), 그 순간 한 번 뜨는 열 장은 `tplfx` 사건을 낸다(2026-12-27). 전투 결과와 난수는 그대로다 → fx.md 「임계 유물의 이펙트」.
- **정비·경제·LP 14장** (2026-12-23). 고르는 순간의 효과는 정비 훅 `onRelicTake`(그 유물에만, 고를 때 한 번)이고, 쌓이는 수는 플레이어의 유물 기록(`ps.relics`의 `perfects`·`used`·`kills`·`lost`)에 남는다.
  - 고대 주화·무결점 보옥은 즉시 자금, 럭키 코인은 다음 라운드부터 라운드 시작마다 자금, 빅토리아 '고철' 훈장은 고른 뒤의 모든 보급센터 레벨업 비용에서 뺌(지금 걸린 비용에서 바로, 이후 레벨업마다 새 단계의 비용에서 다시; 라운드마다 1씩 주는 것은 그대로고 0 밑으로는 안 내림. 처음에는 지금 비용에서 한 번만 뺐는데 그러면 고대 주화보다 늘 못했다, maintainer decision 2026-12-24), 특수 저지 장치는 즉시 LP(시작 LP를 넘을 수 있음, maintainer decision 2026-12-20).
  - 쓸 데가 없는 유물은 3택에 나오지 않는다(`relics.js RELIC_USELESS`, maintainer decision 2026-12-24): 보급센터가 최고 레벨인 플레이어에게 빅토리아 '고철' 훈장. 그만큼 그 플레이어의 풀이 준다.
  - 로도스 아일랜드 전술 무전: 합성 보상(`pushRewardOffer`의 `merge`)만 4명. 특질·전략이 주는 고르기는 그대로다(훅 `onRewardOffer`).
  - 연설문: 라운드마다 상점에서 처음 사는 오퍼레이터 3명의 구매가 −1, 0까지 내려감(처음에는 2명, 최소 1이었음, maintainer decision 2026-12-26). `예견`의 할인과 겹치고, 0이나 1에 산 것도 3명에 센다. 장비와 무료 고르기는 세지 않고, 유물을 고르기 전에 산 것은 센다(`round.chessBuys`).
  - 입체 예술 장식품: 즉시 LP, 이후 전투가 끝날 때마다 LP. 그 전투로 LP가 0이 된 사람은 받지 못한다(탈락을 막는 것은 '시간의 끝'의 일). 최종 공세부터는 LP가 팀의 것이라 더하지 않는다.
  - '시간의 끝': 한 번, 결산에서 LP가 0이 되면 탈락 대신 LP 3(훅 `onLpOut`). 최종 공세의 팀 LP와 판을 나간 자리는 막지 못한다.
  - 코인 인형·기사 계율·신편·황금 술의 성배: 그 라운드의 소모(`round.spent`, 판매 환급을 빼지 않음)를 3으로 나눈 몫마다 전원 공속. 소모는 스펙을 만들 때 유물 기록에 `spent`로 실린다(`battleHeld`). 같은 라운드의 연합 방어에도 걸린다.
  - Friston.P: 고른 뒤의 완벽한 작전마다 전원 공속, 최대 5회. 최종 공세의 자기 필드도 센다.
  - 《두린의 지상 유람기》: 자기 전투에서 목표에 처음 들어간 1마리를 세지 않는 누수로 만든다(전투 훅 `enemyExit`, 누수를 적기 전). 그래서 LP가 깎이지 않고, 그것뿐이면 완벽한 작전이며, 연합 방어로 넘어가지 않는다. 최종 공세·히든 코어에서는 팀 LP를 깎지 않는다. 시간이 다 되어 남은 적은 목표에 들어간 것이 아니라 막지 못한다. 연합 방어에는 걸지 않는다 [ASSUMED·자료 없음: 같은 적과 두 번째로 싸우는 전투]. 브라우저가 보낸 결과에서는 이 유물의 몫(`freeLeaks`)만큼만 세지 않는 누수를 받아들인다.
- **적의 수치를 바꾸는 21장**(`weakensEnemies`, 2026-12-23). 적이 나올 때 그 적의 콘텐츠보다 먼저 건다(`relics.js onEnemies`, `enemySpawn` 우선순위 110). 전투 중에 나오는 적(분열·소환)과 리더의 부하도 받는다. 적 편에 선 장치·토큰(`data/enemies.json`에 없는 것: 염괴포·엔텔레키아의 촛불 따위)은 라운드의 적 효과처럼 받지 않는다. 흘린 적의 `mods`에는 유물의 몫을 적지 않으므로 연합 방어에서 두 번 걸리지 않는다.
  - 공격력·방어력·이동 속도·받는 물리/마법/트루 대미지는 곱하는 버프이고, 공속은 더하는 버프다(리더도 받음). '문명의 존속'(트루 대미지 +150%, maintainer decision 2026-12-23)은 `trueTakenMul`이라 '유실'에는 안 걸린다. 받는 물리 대미지 셋(녹슨 면도칼·마부의 채찍·'어벤져')과 받는 마법 대미지 셋(제식 저항 도구·황제의 소장품·'찬란한 눈물')은 같은 종류끼리 더해 배율 하나(1 + 증가분의 합)로 건다(`enemyTaken`; 같은 전역 버프 하나로 합쳐짐, `GBuffStackBaseOne`, 공식 클라에서 확인).
  - 얼음 속의 불: 받는 원소 손상(`elemTakenMul`)과 원소 대미지(`elementalTakenMul`)가 모두 ×1.75다. 원소 대미지는 원소 폭발의 것도 오른다(피해를 받는 쪽의 사건이라 출처를 보지 않음). 원소 취약과는 곱해진다. 원본도 전역 버프 둘이다(`enemy_damage_scale[ep]`: `IsElementDamage` → `EpDamageScale`, `enemy_take_element_damage_up[fix]`: ON_TAKE_DAMAGE의 `DamageScale` ELEMENT, 공식 클라에서 확인).
  - 하곡의 제례(河谷祭祈 `rogue_6_relic_fight_22`, 중, 수치는 maintainer decision 2026-12-25): 적에게 일어난 쇠약·소각·신경·침식 손상의 폭발을 키운다. 표의 값은 원본처럼 배율과 더하는 값이고 **대미지에 드는 다섯만 원본의 3배다**(`dark` 7.5·`fire` 11.4·`neural` 6·`palsy` 3000·`phys` 4500, 원본은 2.5·3.8·2·1000·1500; 폭발 피해가 고정값이라 리더의 체력에 묻히기 때문). 나머지는 원본 그대로다(`atk` 0.3, `res` 20, `def` 120, `hits` 10). 이 모드의 폭발 기본값(초당 800 · 7000 · 6000, 마법 저항 −20, 방어력 −120)에 걸면 쇠약 초당 6000, 소각 79800·마법 저항 −40, 신경 36000, 침식 방어력 −240이다.
    - **폭발의 원소 대미지 배율**: 받는 쪽의 사건(훅 `takeDamage`)에서 폭발 자체의 원소 대미지에만 건다 — 쇠약의 초당 대미지, 소각·신경의 한 번. 침식의 5000은 그대로다. 얼음 속의 불·원소 취약과는 곱해진다. 원본: 전역 버프 넷(`rogue_6_enemy_ep_break_fix[dark]`·`[fire]`·`[sanity]`·`[water]`, 적 편 전부)의 템플릿 `rogue_6_ep_*_fix`가 ON_TAKE_DAMAGE에서 조정값 키 `ep_break_damage_enemy_dark`·`_fire`·`_sanity`가 붙은 피해만 `DamageScale`한다. 침식 폭발의 피해에는 그 키가 없고 표에 배율도 없다(공식 클라에서 확인).
    - **폭발 동안만 가는 셋**: 그 원소의 폭발이 시작될 때(훅 `elementBurst`) 붙고 유닛의 폭발 상태가 끝날 때(훅 `elementBurstEnd`) 끝난다 — 길이를 따로 갖지 않는다(원본: ON_EP_BREAK_START에서 만든 파생 버프를 ON_EP_BREAK_FINISH의 `FinishDerivedBuff`가 끝냄). 쇠약 15초, 소각·신경 10초가 보통이고, 폭발 안에서 다른 원소가 또 터진 경우는 「한 유닛의 원소 폭발은 한 번에 하나」의 상태 끝을 따른다.
      - 쇠약: 최종 공격력 ×0.7. **폭발 자체의 약화(50%에서 줄어드는 것)를 대신한다 — 둘이 곱해지지 않는다.** 원본에서 둘은 같은 버프 키 `attr_down[atk]`의 덮어쓰기 묶음에 들고, 묶음은 우선순위가 가장 높은 하나만 켠다: 폭발의 것은 `|atk| × 1000`(최대 500), 유물의 것은 1001로 적혀 있다(`Buff.OverrideGroup`의 갱신, `Buff.CompareTo`, 버프 표의 `priorityBBKeys`; 최종 배율 칸의 양수 값은 그대로 곱하는 수 — `SharedUtils.ProcessFinalScaler`; 공식 클라에서 확인). 그래서 폭발 첫 6초는 유물이 없을 때보다 약화가 얕고(30% < 50%→30%), 그 뒤로는 깊다. 오퍼레이터가 거는 약화(`weaken` 상태)도 같은 묶음이라 유물의 것이 켜져 있는 동안 꺼진다(위 「공격력 감소 `attr_down[atk]`」).
      - 소각: 마법 저항 −20 더(폭발의 −20과 합쳐 −40).
      - 신경: 1초마다(첫 번은 1초 뒤 — `waitFirstTriggerInterval`) 그 적이 마비 층을 갖고 있으면 원소 대미지 3000. 이 대미지는 위 배율을 받지 않고(조정값 키 없음) 얼음 속의 불은 받는다.
    - **침식의 둘은 끝나지 않는다**: 방어력 −120 더(폭발의 −120처럼 터질 때마다 쌓임)와, 다음 열 틱에 틱마다 한 번씩 출처 없는 물리 대미지 4500(깎인 뒤의 방어력을 탄다). 원본의 그 버프는 파생 버프가 아니고 `disableOverride`·수명 무한·발동 10회(`trig_cnt`)·간격 0.03초·첫 발동을 기다리지 않음이다. 버프의 발동은 틱마다 한 번을 넘지 않고(`Buff.OnTick`), 주기 타이머는 기다리지 않으면 0에서 시작해 첫 틱에 발동하며(`PeriodicTimer.Reset`), 횟수가 다해도 버프는 남는다(`Buff.OnTrigger`; 공식 클라에서 확인).
    - 협동의 몫은 다른 적 수치 유물과 같다: 배율은 `partOf`, 더하는 값과 유물이 내는 대미지는 몫을 곱한다(대미지는 방어를 지난 뒤에 곱해, 짝 둘이 다 들면 합이 혼자 든 것과 같다).
    - 설명 글은 원본의 한 줄(「폭발 효과 증가」) 대신 네 원소의 값을 표의 수로 적는다. 폭발 이펙트는 따로 내지 않는다.
  - 최대 HP('검은 밤의 속삭임'·금박 장식 주사위·《고요함》)는 기본값에 곱한다. 그래서 빈도 물체의 피격 횟수도 준다(올림, `archetypes.js times`). 리더의 체력은 공유 풀이라 전투가 아니라 매치가 풀을 만들 때 줄인다(`finalAssault.js leaderHpMul`, maintainer decision 2026-12-23).
  - 이운자의 토템의 무게(2026-12-25): 적에게 무중력(失重)이 있는 동안 무게 등급 −2 더. 0.1초마다(첫 번은 0.1초 뒤) 무중력이 있는지 보고 붙고, 무중력이 끝나면 같이 끝난다(전역 버프 `enemy_lighter_while_massLoss`, 버프 템플릿 `rogue_3_enemy_lighter_while_mass_loss`의 `CheckContainsBuff` → `AttachAsDerivedBuff`, 공식 클라에서 확인). 무중력을 거는 것은 오퍼레이터의 스킬·재능이다(안젤리나 등).
  - '바다의 맥박'은 자기 오퍼레이터의 공속도 올린다. 브로큰 스태프 - 해독은 필드에 서 있는 원거리 오퍼레이터 수를 틱마다 세어 마법 저항을 고친다. 자기 오퍼레이터만 세고, 연합 방어에서는 필드의 모두를 센다(흘린 사람은 보드가 없을 수 있음) [ASSUMED·자료 없음: 두 사람의 필드에서 누구를 세는지].
  - 협동(maintainer decision 2026-12-23): 연합 방어는 적을 흘린 사람(`sourcePlayerId`)의 유물만, 최종 공세·히든 코어의 리더 체력은 그때 살아 있는 전원의 기하평균, 나머지는 그 필드 두 사람의 평균(배율은 기하평균, 더하는 값은 산술평균)이다. 둘이 같은 유물을 들어도 한 장의 효과를 넘지 않는다. 혼자 들면 약해지는 것을 화면이 설명에 덧붙인다(`ENEMY_RELIC_COOP_NOTE`).
- **전투가 시작할 때 정해지는 아군 수치 33장** (2026-12-23). 가진 사람의 유닛에게 전투 내내 남는 버프(키 `relic:<id>`)를 건다: 쓰러졌다가 재배치돼도 남는다. 소환물이 받는지는 위의 「누가 받나」다. 두 사람의 필드에서도 자기 유닛만이다. 프로텍터 - 모래탑과 암초 슈트만 전투 중에 바뀐다(아래).
  - 전원: 최대 HP(악취 나는 지혈제 +15%·구급상자 +10%·정체불명의 기기 +25%)·방어력(이철 원형 방패 +15%·군단 미러 아머 +12%·오래된 증기 갑옷 +35%)은 최종 승산이고 등급은 차례로 하·중·상이다(maintainer decision 2026-12-27). 중·상 네 장은 **맹약 인원수**도 준다(아래 「맹약 인원수」): 하의 %가 중보다 높은 것은 그 때문이다, 자연 회복 SP(바닐라 사르시 탄산음료·파울비스트 푸아그라·매혹의 향수)는 `spRecoveryFlat`(자연 회복 스킬만 읽음), 초당 최대 HP %(공연용 향수·'힘노이의 황홀')는 생명 회복 속도, '꿈틀대는 식탐'은 받는 치료와 생명 회복 속도(초당 값·최대 HP 비례 둘 다, `hpRegenPct`: 전역 버프 `hp_recovery_per_sec[mul]`·`hp_recovery_per_sec_by_max_hp_ratio[mul]`의 MULTIPLIER, 공식 클라에서 확인)를 함께 +30%, 여황의 소원은 물리·마법 회피(다른 회피와는 따로 굴림).
  - 근거리·원거리 공격력 여섯 장(+15 / 25 / 35%): 최종 승산이고 소환물도 받는다. 같은 유형의 것을 둘 이상 들면 더해진다.
  - 근거리(배치 유형 `MELEE`): 우르수스 융단(원소 손상, 소환물도), 브로큰 스피어 - 임전무퇴(공격력·방어력 모두 최종 승산). 원거리: 암초 슈트(소환물도)는 위장 깃발 `camou`(범위 피해는 막지 못함). 배치된 뒤 0.2초마다 보고 적을 저지하는 동안은 위장을 통째로 뗀다(버프 템플릿 `rogue_2_camouflage`, 공식 클라에서 확인).
  - 늙은 쿠쿨칸(羽蛇翁 `rogue_6_relic_cargo_17`, 2026-12-25): 근거리 **오퍼레이터**(소환물 아님 — 원본 표의 두 칸 모두 배치 유형 `MELEE`에 여덟 직군)의 최대 HP +20%는 최종 승산이고, 한 번에 받는 대미지는 최대 HP의 60%를 넘지 않는다. 상한이 걸리는 자리는 원본 그대로다(버프 템플릿 `rogue_6_relic_cargo_17`, 공식 클라에서 확인): 대미지를 받는 사건(ON_TAKE_DAMAGE)의 **맨 끝 차례**(사건 우선순위 `LOWEST_PRIORITY`)에서 취소되지 않은 대미지 값이 `최종 최대 HP × 0.6`(`AssignAttributeAsDynamicVarToBB` `MAX_HP` × `hp_ratio` — 유물의 +20%와 다른 최대 HP 버프가 든 값)보다 크면 그 값으로 줄인다(`ModifierScaleUp`: 값 × 상한 ÷ 값). 그래서 ① 방어력·마법 저항과 받는 대미지 배율을 다 거친 값에, ② 배리어·보호막이 막고 **남은 값**에 건다(배리어가 다 막은 타격은 취소라 건드리지 않음). ③ 종류는 가리지 않는다: 물리·마법·트루·원소 대미지 모두. ④ 원소 손상(게이지)과 HP 유실은 대미지 사건이 아니라 걸리지 않는다(유실은 엔진의 기존 규칙 — `hpDamage` 훅을 지나지 않음). 코드는 `relics.js`의 `hpDamage` 훅(`BUFF_PRIO.LOWEST`)이다. 리더의 限伤(게임 모드의 것, 이 뒤 차례)과는 다른 규칙이고 대상도 겹치지 않는다. 한국어 이름·설명은 관리자가 준 것이다(공개 KR 표에 아직 없음); 영어 이름·설명은 손으로 옮겼다(EN 표에 없음).
  - 《제2경제개혁법》: 배치할 때마다 초기 SP에 더함. 【이동】은 하던 SP를 이어 가므로 받지 않고, 연합 방어의 첫 배치는 넘어온 SP 그대로다.
  - '영원한 밤의 염탐': 배치된 동안 1초마다 HP 25 유실, 첫 번은 배치(재배치·【이동】도)마다 1초 뒤(전역 버프의 `triggerInterval` 1·`waitFirstTriggerInterval`; 2026-12-25, 전에는 쓰러지기 전의 박자를 이어 감). 이 유실로 쓰러질 수 있다(원본 버프 템플릿 `rogue_3_lossHP`의 `FixedValueDamage`에 쓰러뜨리지 않는 표시 `_undeadable`이 없음).
  - 프로텍터 - 모래탑: 물리 대미지를 받을 때마다 **그때 필드에 있는** 근거리 오퍼레이터를 세어(누구의 것이든, 최대 8명) 그만큼 줄인다(버프 템플릿 `rogue_3_relic_book_5`의 ON_TAKE_DAMAGE, `AssignProfessionCntToBlackboard`는 필드의 캐릭터를 모두 봄, 공식 클라에서 확인; 원본은 디펜더를 셈). 그래서 능력치에는 나오지 않는다.
  - 수를 세는 나머지 둘은 **전투가 시작할 때의 보드**를 한 번 센다(브로큰 보우 - 속사는 maintainer decision 2026-12-13, 낡은 부들부채는 공식 클라에서 확인): 브로큰 보우 - 속사(원거리 오퍼레이터)는 최대 8명, 낡은 부들부채는 **발동 중인 맹약의 수**(핵심 맹약과 부가 맹약을 가리지 않고, 상한 없음, `activeBondIds`; 원본은 편성의 서로 다른 직업 수 — maintainer decision 2026-12-24: 직업 수는 편성을 어떻게 짜도 거의 같아 고를 것이 없었고, 이 모드의 보드는 맹약으로 짠다). 뒤에 쓰러져도 줄지 않는다(적 쪽의 브로큰 스태프 - 해독은 틱마다 셈).
  - 무작위 1명('칼춤'·얼음 숫돌·생존자 협약): 전투마다 전투의 난수로 새로 뽑는다. 셋 다 최종 승산이고, 생존자 협약은 고른 라운드부터 지난 라운드마다 +20%다(연합 방어는 같은 라운드라 더하지 않음). '칼춤'(공격력·최대 HP +100%)과 얼음 숫돌은 원본 수치다(maintainer decision 2026-12-26; 그 전에는 +80% / +60%·저지 수 +1): 얼음 숫돌은 최대 HP·공격력·방어력·마법 저항 +100%에 저지 수와 초기 SP가 2배다 — 마법 저항도 기본값의 배율(`resBaseMul`)이고, 저지 수는 그 오퍼레이터의 기본 저지 수만큼 더하며, 초기 SP는 배치(재배치 포함)마다 스킬의 초기 SP를 한 번 더 준다. 배치 코스트도 원본대로 2배다: 그 오퍼레이터가 쓰러진 뒤 다시 배치될 때 내는 코스트가 2배가 된다(전투를 여는 배치는 코스트를 내지 않음). 누가 뽑힐지는 전투 전에 알 수 없으므로 정비 때의 능력치 미리보기에는 넣지 않는다.
  - 담대함의 칼날: 티어가 가장 높은 1명에게 최종 승산. 원본은 배치 코스트가 가장 높은 1명이고, 티어로 바꾼 것은 관리자가 정했다. 티어가 같으면 전투가 시작할 때의 공격력(맹약·특질·장비와 먼저 고른 유물의 몫까지 든 값)이 높은 쪽이다(maintainer decision 2026-12-25; 전에는 바로 원본의 차례). 공격력도 같으면 원본의 동률 차례를 따른다: 직군(가드 → 스나이퍼 → 디펜더 → 메딕 → 서포터 → 캐스터 → 스페셜리스트 → 뱅가드), 그다음 캐릭터 ID(`CSpecificTargetAttributeCost`, 공식 클라에서 확인).
  - 무용수 인형(`rogue_5_relic_cardg_5`, maintainer decision 2026-12-26: 돌격 협의 - 칼날 `rogue_1_relic_n18`을 빼고 이것과 수행용 뇌침을 상에 넣음): 보드에서 가장 왼쪽(같은 열이면 가장 아래) 오퍼레이터 1명의 최종 공격력 +60%·공속 +30, 배치할 때마다 SP +10. 원본은 배치 대기 구역의 맨 왼쪽 카드 1장(소환물·함정 제외)에 공격력 +30%(직접 승산)·공속 +30·SP +10을 주는 편성 버프다(버프 템플릿 `rogue_5_deck_buff_attri_up[global]`의 `CreateDeckBuffByCnt`, 공식 클라에서 확인). 이 모드에는 대기 구역의 차례가 없어 보드로 바꿨고, 공격력의 크기와 칸(최종 승산)도 관리자가 정했다. 왼쪽은 **주인이 놓은 보드의 왼쪽**이다: 최종 공세·히든 코어의 좌우가 뒤집힌 반쪽에서도 배치 차례처럼 보드 좌표로 읽어 같은 오퍼레이터가 받는다 [ASSUMED·자료 없음: 이 모드에만 있는 규칙]. 전투 시작 때 한 번 정하고, 능력치 미리보기에도 나온다. SP는 강제 지급이 아니고(`modify_sp[start]`의 `ModifySp`에 `_forceFlag`가 없음, 공식 클라에서 확인) 【이동】에는 주지 않는다(《제2경제개혁법》과 같음).
- **조건 따라 변하는 수치 17장** (2026-12-23). 능력치 열한 장은 유닛마다 배치 때·전투 시작 때·틱 끝에 조건을 읽어 버프를 고친다(`relics.js following`: 값이 바뀔 때만; 필드에 없으면 뗌). 능력치 미리보기에는 배치가 끝난 모습의 값이 모든 오퍼레이터의 카드에 나온다(maintainer decision 2026-12-25): 미리보기 전투는 시작만 하고 돌리지 않으므로 전부를 한꺼번에 배치하고(`Match._unitStatsOf`, 깃발 `prebuiltInterval` 0) 전투 시작 훅까지 그 안에서 돈다 — 그전에는 첫 유닛만 배치된 채 읽었다. 전투를 시작하는 순간 쓰러지는 유닛(`에기르`의 포식)의 카드에는 쓰러지기 직전의 값이 나온다. 실제 전투의 차례 배치는 그대로다. 재발 방지: `test/match/ascension-relics-conditional.test.js` 「the stats preview shows them on every operator…」·`test/match/unitStats.test.js` 「the preview has the whole deployment and the battle start in it…」. 맞은 피해·준 피해를 바꾸는 것은 전투 훅 `hit`이다. 공격력 %는 모두 직접 승산이다.
  - 주변 칸: 허와 실의 실타래(8칸에 다른 오퍼레이터가 있으면 방어력·마법 저항, 고정값)·불멸의 횃불(4칸의 1명마다 공속, 상한)·뿔피리(4칸의 1명마다 공격력 +20%, 상한 없음)·러스트 블레이드 - 고립(4칸에 아무도 없으면 공격력). 넷 다 오퍼레이터만 받고 누구의 유닛이든 센다. 허와 실의 실타래와 고립은 **소환물도 센다**(능력 프리팹 `rogue_5_attribute_up_when_in_range`의 `TargetValidator`에 직업 마스크가 없고 분류는 1이라 TRAP_OR_ITEM만 빼며, 고립의 `AdjacentAllyToggleChecker`는 같은 편 유닛을 모두 봄), 횃불과 뿔피리는 오퍼레이터만 센다(버프 템플릿 `rogue_3_createBuffInRange[atk_speed]`·`[atk]`: 범위 `x-5`, `IsCharacter`; 뿔피리의 공격력은 MULTIPLIER = 직접 승산, 공식 클라에서 확인). 스테이지의 장치는 세지 않는다 [ASSUMED·자료 없음: 주인이 없는 이 모드의 장치].
  - 지금 HP: 올드조지 영양 원액은 HP 30% 이하에서 0, 가득일 때 최대인 직선(소장품 버프의 `min_hp_ratio` 0.3, `BaseHpRatioToAttribute`, 공식 클라에서 확인), 긴급 활성제(공속)·스파이시 핫초코(공격력)는 가득일 때 0에서 HP 30%일 때 최대까지 직선이고 그 아래는 최대 그대로다(같은 문구의 공식 재능 — 헬라그·우타게 — 과 같은 식). 진통제(2026-12-25)는 같은 직선으로 SP 회복 속도 속성을 올린다(HP 30%에서 +2/초; 버프 템플릿 `rogue_6_hp_ratio_to_attr_add[sp_recover]`의 `HpRatioToAttributeAdd`, 속성 `SP_RECOVERY_PER_SEC`, 공식 클라에서 확인): 바닐라 사르시 탄산음료와 같은 칸(`spRecoveryFlat`)이라 자연 회복 스킬만 빨라지고, 설명도 그렇게 적는다. 오퍼레이터만이다(소장품의 `selector.profession`이 여덟 직군).
    - 읽는 때(2026-12-25, 그전: 배치 때·전투 시작 때·틱마다): 넷 다 HP를 유닛마다 **배치 0.25초 뒤에 처음, 그 뒤 0.25초마다** 읽고 그 사이에는 마지막에 읽은 값이 남는다. 갓 배치된(다시 배치된) 오퍼레이터는 첫 읽기까지 효과가 없다 — 올드조지 영양 원액의 공격력도 배치 0.25초 뒤에 붙는다. 네 버프의 `triggerInterval` 0.25·`waitFirstTriggerInterval` 켜짐: 주기 타이머는 한 주기를 채운 채 시작하고(`PeriodicTimer.Reset`), 버프는 틱마다 타이머를 한 번 줄여 0 이하이면 한 번 발동하며 한 주기를 더한다(`Buff.OnTick`, 공식 클라에서 확인) — 30틱에서는 그 유닛의 8번째 틱, 그 뒤 7·8틱 번갈아. 세는 것은 **유닛 자신의 틱**이다(2026-12-25, 공식 클라에서 확인): 버프는 주인의 틱 안에서만 돌고(`Entity.OnTick` → `BuffContainer.Tick`), 주인은 프레임 처음에 이미 태어나 있던 것만 틱한다(`ObjectManager.OnFixedUpdate`, 위 「유닛 틱 차례」). 전투 중의 재배치(`AutoChessBattleTrigger.AutoTrigger`)는 그 프레임의 유닛 틱 뒤에 오므로 첫 틱은 다음 프레임이다(전에는 배치된 틱도 세어 한 틱 일렀다). 전투를 여는 배치는 우리가 틱 처음에 놓아 그 틱이 첫 틱이다. 우리 타이머는 유닛에 붙은 버프(`relic:<id>:read`)라 엔진의 버프 틱이 그대로 센다. 【이동】은 새 캐릭터라(위 「【移动】과 전역 버프」) 배치처럼 처음부터고(2026-12-25, 전에는 타이머와 값을 이어 감), 필드를 떠나면 바로 뗀다. 올드조지 영양 원액·긴급 활성제는 전역 버프라 전역 버프를 새로 받을 때(`rejoinGlobalBuffs`)도 처음부터고, 스파이시 핫초코·진통제는 소장품이 주는 능력이라 그대로다. 능력치 미리보기는 첫 읽기를 기다리지 않고 가득 HP로 읽어(전투 훅 `statsPreview`, 같은 `following`) 그 값을 보인다(maintainer decision 2026-12-25). `relics.js following`의 `every`.
    - 재발 방지: `test/match/ascension-relics-conditional.test.js` 「the HP is read a quarter second after the deployment…」. 같은 셈을 쓰는 다른 유물: 울부짖는 잡상(1초, 같은 파일)·피로 물든 사전(0.1초)·경작자의 보증서(5초)·'영원한 밤의 염탐'(1초) — `test/match/ascension-relics-deploy.test.js` 「…run in the ticks of the operator itself…」.
  - 영광의 어깨띠: 저지한 적이 정확히 1명인 동안.
  - 울부짖는 잡상: 배치된 순간부터 1초마다 보고 스킬이 「효과 중」이 아니면 한 칸 오른다(첫 번째는 바로: 전역 버프 `rogue_5_attack_speed_up_not_in_skill`의 `waitFirstTriggerInterval` 꺼짐). 스킬이 켜진 동안은 그대로 있다가 끝나면 사라지고, 1초의 박자는 스킬과 상관없이 이어진다. 새로 배치되면 0부터, 【이동】도 새 캐릭터라 0부터다(2026-12-25, 전에는 이어 감). 패시브 스킬(`PassiveSkill`: 프로방스 S1·캐서린 S1·호시구마 S2)은 시전되지 않아 「효과 중」이 아니므로 오른다. 스와이어 디 엘리건트 위트 S1·S2는 다르다: 나타날 때 시전하는 `AppearSkill`이고 끝이 없는 버프를 주는 `ActiveBuffAbility`라 늘 「효과 중」이다(키트의 `affecting`). `BasicSkill.isAffecting`, 공식 클라에서 확인.
  - 벽의 눈: 때린 적의 **위치가 있는 칸**이 그 오퍼레이터의 지금 공격 범위(스킬 범위 포함) 밖이면 물리·마법 대미지 −30%(maintainer decision 2026-12-23). 몸의 일부만 범위에 걸친 적은 밖이다. 트루 대미지, 출처가 없는 피해(원소 폭발·지형), 원소 손상, 이미 쓰러진 적의 피해(날아오던 투사체)는 줄지 않는다(버프 템플릿 `damage_resistance_by_source_in_attack_range`: `IfTarget` `_checkTargetAlive`, `CheckUnitRootTileInTargetAttackRange`, `DamageScale` PHYSICAL_AND_MAGICAL, 공식 클라에서 확인).
  - 특수작전용 진압 방패: 누가 저지했든 저지된 적이 가진 사람의 유닛(소환물 포함)에게 주는 피해 −30% [ASSUMED·자료 없음: 두 사람의 필드에서 누구에게 주는 피해인지].
  - **주는 피해 네 장**: 방어력·마법 저항을 뺀 피해에 곱하는 배율(`dmg.mul`)이고 다른 배율과는 곱해진다(`relics.js dealtBy`). 원소 손상과 출처가 없는 피해(원소 폭발)는 오르지 않는다. 가진 사람의 유닛이 입히는 피해만이다 [ASSUMED·자료 없음: 두 사람의 필드에서 누구의 피해인지].
    - 전술 조끼: 보호막이 남아 있는 오퍼레이터가 입히는 모든 종류의 피해 +40%(버프 템플릿 `rogue_6_char_shield_damage_scale`의 ON_OUTPUT_DAMAGE, `_filterDamageType` 꺼짐). 타격을 통째로 막는 피해 무효는 보호막 값이 없으므로 세지 않는다 [ASSUMED·CN: 값을 보는 노드 `FilterByShieldValue`가 EN 클라에 없어 필드 이름으로 읽음].
    - 대춧빛 얼굴: 오퍼레이터와 **그 오퍼레이터가 직접 저지한** 적 사이의 물리·마법 대미지만, 받는 쪽 −25%·주는 쪽 +15%. 트루 대미지와 원소 피해는 그대로다(버프 템플릿 `damage_resistance_magic_physical[when_block]`·`damage_scale_magic_physical[when_block]`: `CheckBlocked`의 `_checkBlockedBySource`, PHYSICAL_AND_MAGICAL, 공식 클라에서 확인).
    - 블레이즈의 전기톱·스카우트의 조준경: 피해가 들어가는 순간 두 유닛 위치의 거리로 정해지는 직선이다. 전기톱은 0칸에서 +30%, 4칸부터 0. 조준경은 1칸까지 0, 6칸부터 +100%. 모든 종류의 피해다. 적에게 거는 버프가 피해를 준 쪽의 편만 보므로(`IfTargetSide` ALLY → `DamageScaleBaseOnDistance`) TRAP_OR_ITEM인 소환물이 입히는 피해도 오른다. 공식 클라에서 확인.
  - 노자 얼굴: 오퍼레이터가 저지한 적마다 저지된 순간부터 1초 주기로(첫 번은 1초 뒤, 저지가 풀리면 끝나고 다시 저지되면 처음부터) 공격력 150% 마법 대미지. 선택할 수 없는 적도 맞는다(능력 프리팹 `PeriodicDamageViaAtkToBlockees[Magic]`이 저지된 적에게 거는 버프, 공식 클라에서 확인). 지속 피해(`dot`)라 일반 공격에 붙는 효과는 돌지 않는다. 그 적의 공격은 15% 확률로 빗나간다: 명중률과 같게 물리·마법 공격만, 공격마다 한 번 굴려 그 공격의 타격이 모두 빗나간다(PRTS 命中率). 다른 명중률 감소와는 따로 굴린다 [ASSUMED·자료 없음].
- **발동하고 쌓이는 버프 16장** (2026-12-23). 가진 사람의 오퍼레이터만이고, 소환물은 받지도 세지도 않는다(디자이너의 자·'아츠 킬러'만 소환물도 받음). 시간이 있는 버프는 다시 발동하면 처음부터 센다(겹치지 않음).
  - 스킬: 유기농 통조림·시라쿠사인의 분노(1초, 최종 승산)와 《권경삼문》(쓸 때마다 자기 공격력 +5%, 최대 40번, 직접 승산, maintainer decision 2026-12-23)은 전투 훅 `skillCast`에 건다('꽃잎 목도'의 보호막도). 발동은 **스킬 능력의 시전이 시작될 때**다(버프 템플릿 `atk_up_on_skill_start`의 ON_SKILL_START, `BasicSkill.AssignData`가 능력의 `onCastStart`에 `OnSkillStart`를 거는 것, 공식 클라에서 확인).
    - 다음 공격으로 나가는 스킬은 SP를 쓸 때도 타격할 때도 아니고 **그 공격의 휘두름이 시작될 때**다: 키트가 효과를 공격 자체로 적었으면(`spec.attack`: 시·구무 …) `skills.js attackCastStarts`, `onStart`에 적었으면(W S2 …) `beginReplacement`. 1초 버프는 거기서부터 세므로 휘두름이 1초를 넘는 타격은 원본에서도 버프를 받지 못한다. 님프 S2처럼 원본이 `CastSkill`인데 우리 엔진이 다음 공격으로 내는 스킬도 그 휘두름이 능력의 시전이므로 같은 순간이다.
    - 그 밖의 스킬은 `onStart`보다 먼저 돌아서 그 스킬의 타격부터 버프를 받는다.
    - 배치될 때 저절로 시전하는 스킬(`AppearSkill`: 스와이어 디 엘리건트 위트 S1·S2, 키트의 `affecting`)은 배치 때마다 한 번 발동한다. 전역 버프가 붙은 뒤에 시전한다(`Character.OnBorn`: `Unit.OnBorn` 다음에 스킬의 `OnBorn`, 공식 클라에서 확인). 패시브 스킬(`PassiveSkill`)은 발동이 없다.
    - 수행용 뇌침(`rogue_5_relic_fight_15`, maintainer decision 2026-12-26)은 《권경삼문》과 같은 때에 한 단계씩 쌓이고 같은 때에 사라진다(`relics.js skillStack`). 한 단계는 SP 회복 속도 +0.4/초, 최대 5단계, 원본 그대로다. 원본의 칸은 `SP_RECOVERY_PER_SEC` 가산이라(버프 템플릿 `rogue_2_sp_recovery_up[stack]`의 ON_SKILL_START, 공식 클라에서 확인) 진통제처럼 자연 회복 스킬만 빨라지고(`spRecoveryFlat`), 설명도 그렇게 적는다.
    - 《권경삼문》이 쌓은 공격력은 그 오퍼레이터가 필드를 떠나면(쓰러짐·점프·【이동】) 사라지고 0부터 다시 쌓는다(감시 버프가 만든 버프라 함께 지워짐, 공식 클라에서 확인).
  - 처치: '물어뜯고 싶은 갈망'(2초 공속), 공훈을 새기는 손(전투 안 최대 50번), 살생부는 오퍼레이터가 쓰러뜨린 적만 센다(`relics.js onKnockOut`, 전투 훅 `death`의 `killed`; 원소 폭발은 일으킨 오퍼레이터의 것). 피에 굶주린 글룸핀서(2026-12-25)는 쓰러뜨린 오퍼레이터가 지금 최대 HP의 10%를 회복한다: 치료하는 쪽이 없는 회복이고, 치료 불가를 무시하며, 받는 치료 배율은 걸린다(버프 템플릿 `rogue_6_char_kill_target[hp]`: `ON_TARGET_KILLED`에서 대상이 아군이 아니면 `HealViaMaxHpRatio`, `_ignoreHealFree` 켜짐·`_skipModifierEvent` 꺼짐, 공식 클라에서 확인).
  - 스킬 종료(2026-12-25): 글든 플레인(SP +2)·제1법칙(SP +4)은 오퍼레이터의 스킬이 끝날 때(전투 훅 `skillEnd`, 원본 `ON_SKILL_FINISH`: 즉시형은 시전이 끝날 때) 준다. **강제 지급**이라 SP 회복이 멈춰 있어도 들어가고 SP 종류를 가리지 않는다(버프 템플릿 `rogue_6_sp_skill_end`의 `ModifySp`: `_forceFlag` 켜짐, `_spMask` ALL, 공식 클라에서 확인; 부가 맹약 신속과 같은 길 — `Skill.gainSp`의 `ignoreLock`). 스킬이 켜진 채 쓰러진 오퍼레이터는 받지 않는다(신속과 같음). 둘을 같이 들면 둘 다 준다(소장품마다 전역 버프가 따로이고 버프의 `disableOverride`가 켜져 있음, 공식 클라에서 확인). 패시브 스킬은 끝이 없어 받지 않는다.
  - 공훈을 새기는 손의 맹약은 전투 시작 때 **발동 중인 핵심 맹약 가운데 중첩이 가장 많은 것**이다(같으면 자료 차례, 구성원은 `bondMembers`: `조화` 포함). 그 구성원이 쓰러뜨려야 하고 그 구성원 모두가 받는다. 공격력·최대 HP는 직접 승산. 설명도 그 맹약이라고 적는다.
  - 살생부: 고른 뒤 쓰러뜨린 적 1마리마다 전원 공격력 +0.2%, 최대 +200%, 직접 승산(maintainer decision 2026-12-23). 전투 중에도 바로 오른다. 판의 수는 유물 기록 `kills`이고 전투가 끝날 때(연합 방어·최종 공세 포함) 결과의 `unitStats`에서 더한다. 연합 방어에는 아직 결산하지 않은 그 라운드 전투의 몫도 싣는다(`battleHeld`의 `fought`). 여기에 전원 공격력 +2%가 늘 붙는다. 이 몫은 오퍼레이터 자신의 수치라 최종 승산이다.
  - 승리의 거문고: 고른 뒤 잃은 LP 1마다 전원 최종 공격력 +2%, 최대 +30%. 잃은 LP는 유물 기록 `lost`이고, 결산의 LP 손실과 LP를 깎는 효과(산크타 믹사파라토의 지휘 능력)를 센다(정비 훅 `onLpLost`, 유물에만). 최종 공세부터의 팀 LP는 세지 않는다 [ASSUMED·자료 없음: 이 모드의 규칙].
  - 회피: 디자이너의 자(물리)·'아츠 킬러'(마법)은 회피 15%를 늘 주고, 어느 쪽이든 회피하면(라플란드 S1·티피의 재능처럼 오퍼레이터 자신의 회피도) 6초 동안 공격력 +30%(직접 승산; 디자이너의 자는 maintainer decision 2026-12-23). 둘을 같이 들어도 공격력은 하나만 붙는다(두 유물의 버프 이름이 `rogue_2_attr_up[evade]`로 같아 덮어씀, 공식 클라에서 확인).
  - 피격: 얼어붙은 몸(근거리, 5초 공속)은 HP에 닿은 피해에만, '만개'(SP 1)는 보호막이 다 막은 피해와 원소 손상에도 돈다. 생명 유실은 피해가 아니다(`isHpLoss`). 회피하거나 무효가 된 타격(전투 훅 `voidHit`)에는 '만개'만 돈다(버프 템플릿 `modify_sp[take_damage]`의 ON_TAKE_DAMAGE는 취소된 피해를 거르지 않음; 얼어붙은 몸은 들어간 피해의 ON_APPLIED_MODIFIER, 공식 클라에서 확인).
  - 기발한 낙서: 필드의 적이 목표에 들어갈 때마다(전투 훅 `enemyLeak`, 해 없는 퇴장은 빼고) 배치된 자기 오퍼레이터에게 SP 20. 두 사람의 필드에서도 누구의 적이든 센다 [ASSUMED·자료 없음].
- **보호막·피해 무효·배치 13장** (2026-12-23). 가진 사람의 오퍼레이터만이다(황실의 금빛 브로치·약용 재갈·생존의 나무 갑옷·린수비늘 방패는 소환물도, 위의 「누가 받나」). 「배치」는 전투를 여는 배치, 재배치, `기습` 점프(maintainer decision 2026-12-22), 【이동】을 모두 센다. 보호막과 피해 무효는 다 쓰거나 필드를 떠나면 없어지고(점프·【이동】도 새 배치라 앞의 것은 끝남), 같은 유물의 것은 쌓이지 않고 새것으로 바뀐다(액체 비료만 쌓임). 다른 유물의 것끼리는 따로 있다.
  - 생존의 나무 갑옷(근거리)·'비호'(원거리): 전투를 여는 배치가 끝난 순간(`battleStart`)의 최대 HP로 보호막을 한 번 준다. 통합전략은 배치할 때마다지만 이 모드의 설명은 「전투 시작 시」다.
  - 약용 재갈·린수비늘 방패(원거리): 배치할 때마다 피해 2회 무효. 종류를 가리지 않는다(원소 손상은 빼고).
  - 요양 체험 카드·요양 스페셜 카드(공속)·프로텍터 - 임시요새(근거리, 공격력·방어력은 직접 승산, 저지 +1): 배치한 뒤의 시간 버프. 다시 배치되면 처음부터 센다. 전투를 여는 배치에도 걸리므로 정비 때의 능력치 미리보기에 나온다.
  - 황실의 금빛 브로치: 마법 저항은 늘, 피해 무효는 오퍼레이터마다 전투에 1회다. 쓰지 않았으면 재배치 뒤에도 남고, 썼으면 다시 생기지 않는다.
  - '부러진 검': 재배치 시간 ×0.3, 최대 HP ×0.9. 둘 다 오퍼레이터 자신의 수치다(최대 HP의 몫은 다른 유물의 것과 더해짐).
  - '꽃잎 목도': 스킬 발동(전투 훅 `skillCast`)마다 10초 보호막. 이 보호막만 물리·마법 대미지만 막는다(원본 버프 템플릿 `shield_on_skill_start[buff]`의 `BlockDamage`가 `_filterDamageType` true; 나머지 유물의 것은 false라 모든 종류).
  - 액체 비료(`rogue_6_relic_fight_13`, 상, 원본 수치 그대로 — maintainer decision 2026-12-27): 오퍼레이터가 공격하거나 스킬을 사용할 때마다 HP 50을 잃고(1은 남음) 보호막 100을 얻는다. 이 보호막은 앞의 것에 더해져 최대 HP의 100%까지 쌓이고, 모든 종류의 피해를 막는다.
    - 세는 법은 **능력 한 번에 1회**다: 연타·광역·여러 대상도 1회이고, 치료도 공격이다. 다음 공격으로 나가는 스킬은 그 스킬로 1회만 센다(버프 템플릿 `rogue_6_shield_when_attack`의 ON_ABILITY_SPELL_ON, `FilterAbilityFamily` ATTACK_OR_SKILL, 능력이 시작할 때 지워지는 표식 `[mark]`). 광조 폭발의 셈과 같은 함수다(`damage.js onAttackOrSkill`). 마비에 끊기지 않는 능력을 빼는 노드도 있지만 오퍼레이터의 스킬 프리팹에는 그런 능력이 없다(`_ignorePalsyInterrupt`가 모두 0, 공식 클라에서 확인).
    - 적을 저지한 채 하는 공격도 센다 [ASSUMED·CN: 마스크 ATTACK_OR_SKILL이 EN 클라에 없어 저지 중 공격의 계열 COMBAT이 드는지 읽지 못함 — 설명 글의 「공격 시」를 따름].
    - 잃는 HP는 보호막을 거치지 않고, 피격으로 세지 않는다(`FixedValueDamage` PURE·`_skipModifierEvent`·`_undeadable`). HP를 먼저 잃고 보호막을 얻는다. 필드를 떠나거나 전역 버프를 다시 받으면 보호막은 0부터다.
  - 피로 물든 사전: 오퍼레이터마다 전투에 1회, HP가 10% 이하인지 배치부터 0.1초마다 보고(원본 전역 버프의 `triggerInterval`, 첫 번도 0.1초 뒤) 준다. **쓰러질 피해를 받은 순간에도** HP 1로 버티고 보호막을 얻는다. 문구에는 없지만 문구가 같은 원본의 동작이다(버프 템플릿 `rogue_6_shield_hp_ratio`: `ConsumeTrySetHpZeroModifier` 뒤 발동). 다른 불사가 이미 버티게 했으면 쓰지 않는다(`_dontConsumeWhenUndeadable`). 불사끼리의 차례는 맨 뒤다(`FATAL_PRIO.later`).
  - 경작자의 보증서: 배치나 마지막 피해로부터 5초가 지나면 보호막을 새로 채운다(원본 `rogue_6_char_shield_no_damage[trigger]`와 같음). 보호막이 다 막은 피해, 원소 손상, 회피하거나 무효가 된 타격(전투 훅 `voidHit`)도 5초를 다시 세게 한다(원본의 ON_TAKE_DAMAGE 그래프는 아무것도 거르지 않음). 생명 유실은 세지 않는다.
- **적에게 주는 효과·피해 14장** (2026-12-24, 규칙의 근거는 모두 공식 클라의 버프 템플릿·프리팹에서 확인). 새로 내는 피해는 모두 **출처 없는 피해**(`sourceless`: 준 쪽의 피해 배율·관통이 안 걸림)이고, 오퍼레이터가 일으킨 것은 처치와 통계만 그 오퍼레이터의 것이다.
  - 버프가 적에게 붙는 여섯 장(봄의 흔적·탄빛 얼굴·'미니 그란파로'·'더 샤드의 기억'·'동심 저격 인형'·마리오네트)은 연합 방어에서 가진 사람이 흘린 적(`sourcePlayerId`)의 사건만 본다(`relics.js itsEnemies`, 위의 협동 규칙과 같음). 그 밖의 필드에서는 누구의 적이든 보고, 둘이 같은 유물을 들면 각자의 것이 돈다 [ASSUMED·자료 없음: 두 사람의 필드].
  - '미니 그란파로'(5초 기절)·'더 샤드의 기억'(3000 트루 대미지): 적이 목표에 들어갈 때마다(해 없는 퇴장은 빼고) 필드의 적 전부. 고르는 쪽이 목표에 들어간 **적**이라 은신·선택 불가인 적도 받는다(`CreateBuffToUnitInCurrentMapLayer`, `targetSide` ALLY).
  - '동심 저격 인형': 적마다 나온 때부터 1초마다 보고, 기절·빙결·속박이면 1000 마법 대미지(지속 피해). 수면·부유는 아니다(원본의 STUNNED·FROZEN·UNMOVABLE). 마리오네트(2026-12-25)는 같은 템플릿(`periodic_damage[stun&frozen&unmovable]`)의 700짜리이고 핵심 맹약 층수 비례도 같다. 둘을 같이 들면 각자 따로 준다(소장품마다 전역 버프가 따로이고 버프의 `disableOverride`가 켜져 있음, 공식 클라에서 확인).
  - 두 장의 피해는 발동 중인 핵심 맹약 가운데 중첩이 가장 많은 것의 **그때 중첩** 1마다 +1.5%이고, 따로 상한이 없다(maintainer decision 2026-12-23). 연합 방어에서 자기 보드가 없는 사람의 중첩은 유물 기록 `layers`로 실린다(`battleHeld`).
  - 봄의 흔적: 쓰러진 적의 1.5칸 안 적에게 3초 냉기. 은신한 적도 받는다. **이미 냉기나 빙결인 적·무적인 적은 받지 않으므로 이 냉기로는 빙결이 되지 않는다**(`enemy_finish_aoe_cold_enemy[buff]`의 `CheckAbnormalFlags`).
  - 탄빛 얼굴: 적마다 처음 저지될 때 한 번, 누가 저지했든. 리더(등급 BOSS)는 뺀다(관리자가 정함).
  - 넝쿨 포격수: 가진 사람의 유닛이 쓰러뜨린 비행 적(부유 중인 적도) 1.7칸 안의 적에게 쓰러뜨린 유닛 공격력의 300% 물리(범위 피해). 이것만은 템플릿이 은신·선택 불가·무적인 적을 뺀다. 반경은 원본 `_rangeRadius`.
  - '초점'(마법)·강하 약탈 장치(물리): 전투를 여는 배치가 아닌 모든 배치(재배치, `기습` 점프, 【이동】, 전투 중에 부른 소환물의 첫 배치)에 무작위 적 1명을 고르고, 0.667초·0.2초 뒤(능력의 `_preDelay`) 그 적 둘레를 친다. '초점'은 반경 1.5칸 원, 강하 약탈 장치는 그 적의 칸과 둘레 8칸(`x-4`). 그 전에 유닛이 떠나거나 적이 쓰러지면 없다. '초점'은 직군을 가리지 않아 소환물도, 강하 약탈 장치는 오퍼레이터만이다. 원본은 전투를 여는 배치도 센다(재배치만 세는 것은 관리자가 정함).
  - 강하 약탈 장치의 재배치 시간 ×0.7은 '부러진 검'과 더하지 않고 곱한다(원본 키 `char_attribute_final_scaler`: `redeployMul`).
  - '글로리 팩': 자기 유닛이 죽음으로 퇴장할 때(쓰러짐, 「죽음인 퇴장」인 소환물의 수명도; `기습`처럼 조용한 퇴장은 아님) 그 칸 중심의 반경 1.25칸 원에 몸이 걸친 적이 6초 기절(투사체 `projectile_rogue_2_boom`의 충돌체).
  - '헌신': 원거리 오퍼레이터가 공격이나 치료를 할 때마다(전투 훅 `attack`) 지금 공격 범위의 무작위 적 1명(비행도)에게 공격력 15% 마법 대미지.
  - 목 조르는 손: 원거리 오퍼레이터의 피해가 들어간 **뒤** HP가 20% 미만이면 쓰러뜨린다. 템플릿에 거름이 없어 일반 공격만이 아니라 스킬·지속 피해도 된다. 회피·무효·보호막에 막힌 타격과 출처 없는 피해, 생명 유실은 아니다(`ON_AFTER_OUTPUT_DAMAGE`). 불사는 살아남는다. 리더와 빈도 물체는 뺀다(관리자가 정함).
  - 어두운 밤의 망토(근거리)·붉은 태양의 왕관(원거리): 오퍼레이터와 적의 짝마다 처음 주는 피해 ×3, 모든 종류(원소 손상 빼고, maintainer decision 2026-12-23). 표식은 피해가 나갈 때(ON_OUTPUT_DAMAGE, 대상이 취소하기 전) 찍히므로 회피되거나 보호막에 막히거나 대상이 무적·수면이어도 쓴 것이다. 표식의 출처는 그 배치의 캐릭터라, 다시 배치되면 새로 센다.
- **맹약 인원수** (maintainer decisions 2026-12-26, 2026-12-27: 최대 HP·방어력만 올리는 유물은 클리어에 보탬이 적었고, 인원수는 %보다 훨씬 커서 하급에서는 뺐다). 중·상의 최대 HP 유물 두 장(구급상자·정체불명의 기기)은 부가 맹약 고수(`steadShip`), 중·상의 방어력 유물 두 장(군단 미러 아머·오래된 증기 갑옷)은 부가 맹약 조력(`deputShip`)의 인원수를 한 장에 1(`values.members`)씩 더한다. 하의 두 장은 수치만 올린다 [ASSUMED·자료 없음: 공식 모드에 없는 유물 — 관리자가 정함].
  - 조화의 +1처럼 **그 맹약의 실제 구성원이 보드에 1명 이상 있을 때만** 센다. 구성원이 없으면 유물이 몇 장이어도 0이다.
  - 같은 맹약의 유물은 **더해진다**(두 장이면 +2): 같은 계열을 등급마다 받는 일이 드물어 상한을 두지 않았다.
  - 조력의 2단계(이름이나 정예 여부가 다른 구성원 수)에도 센다.
  - 받을 때 한 번 플레이어에 적고(`relics.js` `PREP_RELICS`의 `onRelicTake` → `PlayerState.relicMembers`), 세는 곳은 `server/match/bondsMeta.js computeBonds` 한 곳이다. 어느 맹약인지는 유물 기록의 `bond`(`shared/ascensionRelics.js`, 설명 문구가 가리키는 맹약) 한 곳에 있고 핸들러와 화면이 같이 읽는다: `members`만 있고 `bond`가 없는 기록은 표를 만들 때 멈춘다. 맹약 항목은 더한 수를 `relic`으로 싣고, 맹약 띠의 툴팁이 「유물 +n 포함」을 붙이며 맹약 팝업은 그 유물들을 한 줄로 보인다(`docs/rules/ui.md` 「맹약 팝업의 유물 줄」). 그 맹약이 없는 시즌에서는 아무 일도 하지 않는다.
  - 재발 방지: `test/match/ascension-relics-prep.test.js`(실제 경로: 구성원 없음·1명·유물 두 장·인원수를 주지 않는 하급·조력 2단계와 정비 끝의 중첩).
- 재발 방지: `test/content/ascension_relics.test.js`(표의 유물마다 핸들러, 세 언어의 이름·설명, 실제 협동 매치의 일반·미리보기·연합 방어·최종 공세 스펙, 정비 훅), 정비·경제·LP 14장은 `test/match/ascension-relics-prep.test.js`(실제 경로: 고르기·구매·합성·결산·브라우저 결과 검사), 적 수치 21장은 `test/match/ascension-relics-enemies.test.js`(실제 경로: 일반·연합 방어·짝 필드·리더 풀, 하곡의 제례의 네 폭발), 아군 상시 수치 32장은 `test/match/ascension-relics-allies.test.js`(실제 경로: 일반·짝 필드·능력치 미리보기), 조건 따라 변하는 수치 17장은 `test/match/ascension-relics-conditional.test.js`(실제 경로: 일반·짝 필드·능력치 미리보기), 발동하고 쌓이는 버프 16장은 `test/match/ascension-relics-triggered.test.js`(실제 경로: 일반·결산·연합 방어), 보호막·피해 무효·배치 13장은 `test/match/ascension-relics-deploy.test.js`(실제 경로: 일반·짝 필드), 적에게 주는 효과·피해 14장은 `test/match/ascension-relics-strikes.test.js`(실제 경로: 일반·연합 방어), 소환물이 받고 세어지는 것은 `test/match/ascension-relics-summons.test.js`(실제 경로: 일반; 유물마다 설명과 받는 유닛이 맞는지도 봄), 고르기는 `test/match/ascension-picks.test.js`. 매치를 끝까지 도는 golden은 `test/golden/matches.json`의 `asc-*` 넷(솔로 둘, 협동 둘)이고, 자리마다 세 회차에서 받은 유물을 지닌다(`picks`).

## 임계 조력 2단계 (2026-12-22, 관리자 결정 2026-12-12·2026-12-19·2026-12-24, 수치 잠정)

- 공식 `조력`(`deputShip`, 부가 맹약)에는 없는 효과다(`feat`). **임계 매치에서만**(단계와 상관없이) 켠다: 매치가 모든 전투(일반·연합 방어·보스·능력치 미리보기)의 스펙에 `flags.ascension`(단계)을 싣고(`shared/ruleset.js simRuleFlags(ruleset, Match.ascension)` — 임계 프리셋이 아니면 싣지 않아 다른 매치의 스펙·golden은 그대로), 전투는 그 깃발이 있을 때만 훅을 건다.
- 효과: 그 플레이어의 `조력`이 발동 중이고 **중첩 수 30 이상**이면, `조력` 구성원 오퍼레이터가 **공격하거나 치유할 때**(전투 훅 `attack` — 메딕의 치유 행동도 이 훅이다 — 과 치유 이벤트 `heal`; 생명 회복 속도 틱 `regen`은 치유가 아님) 그 구성원의 **지금 공격 범위**(스킬 범위 포함, `bodyInRange`) 안에 있는 그 플레이어의 필드 오퍼레이터 전원에게 공격 속도 **+(10 + 0.3 × 중첩 수)**, **5초**, 다시 걸리면 갱신(`refresh: 'extend'`, 새 값). 중첩 수는 치유할 때의 실시간 값이다(전투 중 획득 포함). 값은 한 곳 `shared/ruleset.js ASCENSION_DEPUT`(`ascensionDeputAspd`)이고 전투(`server/sim/content/bonds/addon/battle.js`)와 맹약 팝업이 읽는다. 수치·조건은 [ASSUMED·자료 없음: 공식에 없는 단계 — 관리자 플레이 모델로 잼, 문턱 20과 30은 측정으로 가를 수 없어 일단 30].
- 공격도 세는 까닭(관리자 결정 2026-12-24): 처음에는 치유할 때만이었는데, 그러면 힐러가 아닌 구성원(포덴코·쉐라·카넬리안 등)은 이 단계에 기여하지 못했다. 관리자 플레이 모델에서 두 조건의 값은 오차 안으로 같아(클리어 +0.7 ±1.6%p, 나쁜 운 +3.3 ±2.4%p) 수치는 그대로 둔다. 「범위 안 오퍼레이터가 치유를 받을 때」 안도 값은 같았으나 여전히 힐러가 필요하고 무엇이 치유로 세어지는지 읽기 어려워 택하지 않았다.
- 맹약 팝업(`public/js/ui/bondStrip.js ascensionDeputLines`): 임계 매치의 `조력` 팝업은 「맹약 효과」 끝에 규칙 한 줄, 「현재 효과」 끝에 그 중첩 수의 공속(30 미만이면 문턱)을 더한다. 다른 매치·다른 맹약은 공식 문구 그대로. `[화면 미확인]`
- 재발 방지: `test/match/ascension-deput.test.js`(실제 경로: 30층에서 구성원 치유 → 범위 안 전원 +19·5초, 범위 밖 없음, 힐러가 아닌 구성원의 공격 → 범위 안 +19, 29층·클래식·`regen` 틱은 없음), `test/ui/ascension-deput-popup.test.js`.

## 정적 강체 — 프리팹의 강체 종류 (2026-12-25, 공식 클라에서 확인)

정적 강체(`enemies.json` `staticBody`)인 적은 밀기와 당기기에 움직이지 않는다(실조에는 들어감: 위 「失衡」 항목). 어느 적이 그런지는 적 프리팹
루트의 `Rigidbody2D.m_BodyType`이 정한다: 0 Dynamic은 움직이고, 1 Kinematic과 2 Static은 정적 강체다(PRTS 特殊机制 「静态刚体」의 정의와 같음).

- 맹약의 적 252종은 PRTS 문서로 만든 그전 목록(28종)과 프리팹이 모두 일치한다. 공중 적 가운데 '염의 가호' `enemy_9012_acloon`만 Dynamic이고, 지상 적
  가운데 살비엔토 주교 퀸투스 `enemy_1521_dslily`만 Kinematic이다.
- 규정에서는 공중 적 셋이 빠져 있었다: 스카이브레이크 탄산음료 `enemy_10146_nscola`, 스카이베일 토스트기 `enemy_10147_nsbomb`, 충격의 기계
  `enemy_9027_acfnca`. 앞의 둘은 밀기·당기기에 움직였다(고침). 충격의 기계는 실조 면역이 이미 막고 있어 달라지지 않는다.
- 섬핵의 표류자 `enemy_1435_dsflys`는 공중 적이지만 Dynamic이다. 움직이지 않는 것은 자기 버프 `dsflys_immune`의 실조 면역(`noDisplace`,
  `content/enemies/fly.js`) 때문이라 실조에도 들어가지 않는다.
- `tools/local-extract/enemy_bindings.py`(`read_root_physics`)가 그 값을 `tools/assets/local-enemy-bindings.json` `bodyType`에 싣고,
  `tools/build-data.mjs enemyStaticBody`가 0이 아닌 적에 `staticBody`를 넣는다. 값이 없는 적에서는 멈춘다.
- 재발 방지: 원인 제거 — 손으로 쓰던 목록 대신 프리팹의 `m_BodyType`을 읽음.
