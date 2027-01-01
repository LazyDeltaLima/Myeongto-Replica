# 선발 오퍼레이터

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.

## 선발 오퍼레이터 (2026-10-05, 0.2.0부터 upstream 自选 틀)
- 원본 甄选 규칙(공식 데이터 + bilibili wiki 盟约): V·VI단계 2칸씩, 경기 전 오퍼레이터 구성 화면에서 고른다. 고른 오퍼레이터는 그
  플레이어 상점에만 나오고(공식 문구 「只出现在自己的商店里」), 일반 E2 Lv1·스킬 4 / 정예 E2 Lv60·스킬 7·모듈 1(V) 또는 3(VI), 가격 4·판매 1·3장 합성. 특질 없음.
  맹약은 진영으로(위키 규칙), 없으면 협방(emptyShip, `constData.fallbackBondId`): 왕·첸 → 염, 나머지 → 협방. 叙拉古·卡西米尔도 공식 표의
  정규 맹약이다 — `activity_table` `autoChessData.bondInfoDict`의 `isPower` 맹약 8개의 `powerIdList`에 叙拉古 [siracusa, chiave]·卡西米尔
  [kazimierz, pinus]가 있다(2026-10-10 대조, 그 전엔 「확장은 [추정]」; `tools/build-data.mjs buildBackups`가 이 표로 정함).
- 지금 구현(0.2.0부터): upstream 「自选」 틀이 선발 칸·재고·상점·보상·밴을 맡는다(`server/match/player/diy.js initDiyStock`, `shared/diy.js`, 데이터
  `data/backups.json` `diy`). 맹약이 전부 꺼진 픽은 그 판 재고가 없다(`m.private.diyBanned`). 이 포크는 후보를 구현·대조한 24명으로 줄인다:
  `shared/local-diy.js LOCAL_DIY_PICKS`(왕·첸 더 던스트릭·위셔델·토가와 사키코·아스카론, 2026-10-11부터 켈시 에스페란타·클레멘티아·안젤리나 더 멜로우 위시 — 아래
  「선발 추가 3명 (2026-10-11)」, 2026-10-26부터 트라고디아 — 아래 「선발 추가 酒神 (2026-10-26)」, 2026-11-01부터 토스카·탈룰라 — 아래 「선발 추가 토스카
  (2026-11-01)」·「선발 추가 탈룰라 (2026-11-01)」, 2026-11-02부터 팔라스·헬라그, 2026-11-03부터 만트라·스테인리스·하루카·나이팅게일·페넌스·로고스·비비아나·벨로네·비이·지마 더 레이징 타이드·Mon3tr, 2026-11-04부터 슈·리·유넥티스·에벤홀츠·제시카 더 리버레이티드·파죰카·에이야퍄들라·쏜즈·아이린·위디 — 아래 「선발 추가 팔라스 (2026-11-02)」·「선발 추가 헬라그 (2026-11-02)」·「선발 추가 만트라 (2026-11-03)」·「선발 추가 스테인리스·하루카·나이팅게일 (2026-11-03)」·「선발 추가 페넌스·로고스·비비아나 (2026-11-03)」·「선발 추가 벨로네·비이·지마 더 레이징 타이드·Mon3tr (2026-11-03)」·「선발 추가 슈·리·유넥티스·에벤홀츠 (2026-11-04)」·「선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라 (2026-11-04)」·「선발 추가 쏜즈·아이린·위디 (2026-11-04)」) — `tools/build-data.mjs`가 이것으로 `diy.ownedPool`을 만들고, `server/lobby.js`가 다른 픽을 거부한다.
  키트는 `server/sim/content/kits/ops/op-{wang,chen3,wisdel,oblvns,ascln,kalts2,clemnt,aglna2,phatm2,tocka,oxi,pallas,helage,mantra,ironmn,haruka,cgbird,judge,logos,vvana,demetr,veen,headb2,monstr,shu,lmlee,zumama,ebnhlz,jesca2,bgsnow,amgoat,thorns,irene,weedy}.js`(등록 `kits/index.js KIT_FILES`).
  틀의 자세한 규칙은 `server/sim/content/kits/README.md`, 병합 경위는 `upstream.md` 「0.2.0 병합」.
- 0.2.0 전(2026-10-05 ~ 10-07)에는 전용 데이터·풀·UI를 직접 만들었다. 그 구현은 지웠고, 그때 정한 키트 동작과 관리자 결정은 `op-*.js`로 옮겨져 아래에 남는다.
- 키트:
  - 왕 (2026-10-05 재작성, 공식 테이블 + PRTS 「望」 비고): 바둑돌(손패 소환물, 지상·고지대 아무 배치 칸 — 토큰 position ALL)은
    **함정**: 공격 대상이 되지 않고 피해를 받지 않는다(untargetable + invulnerable, 클라이언트 HP 바 없음). 직교로 한 번 이어지면 활성화되고,
    이어진 돌이 사라져도 활성 상태가 유지된다. 적(비행 포함)이 발동 범위에 들어오면 발동(돌은 남음). 발동 범위는 자기 칸, S3를 장착하면(패시브)
    `x-1`(반경 2 마름모 13칸, 2026-10-06 관리자 결정: 공식대로) 전체 → 고지대 돌도 S3면 지상 적을 잡고, S1/S2면 비행 적만 밟는다(S2 폭발은 연결 방향 지상 적도 맞힘).
    - S3 범위의 근거 (2026-10-06 재확인): 넓은 범위는 **S3 장착(패시브) 기준이고 S3 발동 중에만이 아니다.** skill_table 「被动效果：棋子的触发和伤害范围扩大」,
      PRTS 天下劫 비고 「※携带该技能时，棋子与跟子的攻击范围/触发范围为{{popup/range|x-1}}，可响应飞行单位，触发时对范围内所有敌方单位造成伤害（可对空）」.
      EN 클라이언트: 토큰 스킬 `sktok_wang_3.prefab`(숨김 패시브, 발동 상태 조건 없음)의 `SkillTrigger`·`Selector`(폭발) 범위 컴포넌트가 둘 다 `_rangeId "x-1"`,
      S3가 발동 중에 쏘는 돌 `projectile_chr_wang_stone3.prefab` Selector도 `x-1`(S1/S2 돌 `stone1`/`stone2`는 `0-1`). S3 발동은 망의 모드만 바꾼다
      (`skchr_wang_3` SwitchMode `mode 2` = 평타 정지 + 적 칸 배치 버프 `wang_token_deckbuff`) — 범위를 바꾸는 노드는 없다. `x-6`은 skill_table
      `sktok_wang_3.rangeId`에만 있고 프리팹 어디에도 없다(비교: 多萝西 `sktok_doroth_3`은 표 `x-6`, 프리팹은 발동 `0-1`만 있고 폭발 Selector에 범위
      컴포넌트가 없음 → 표 범위는 프리팹에 범위가 없는 노드에 쓰이는 것으로 보인다 [추론]). 따라서 모양도 `x-1`(마름모 13칸) — 예전에
      「너무 넓다」는 피드백으로 `x-6` 십자로 되돌렸으나, 이 근거를 보고 관리자가 공식대로 마름모로 정했다(2026-10-06, `op-wang.js DIAMOND2`).
      테스트: 대각선으로만 길에 닿는 돌(10,1)이 S3에서 발동(십자로는 실패하는 것 확인).
    - 발동하면 돌은 **소모**된다(陷阱师 함정 공통 「踩上去的第一个敌人会触发其效果」, 토큰에 ON_UNIT_DEAD 소리가 있음; 2026-10-10 클라 프리팹으로
      확인: `sktok_wang_1`·`_2`(ExplodeRow/Col/Cross)·`_3` 모두 `_runActionOnEvent` 5 = ON_SPELL_END에 `Withdraw {_withdrawSource: true,
      _switchToDeadState: false}` — 폭발이 끝나면 돌이 스스로 철수). 철수(손 철수·발동 소모 모두)에 DP 반환은 없다 — 공식 클라
      `Token.get_allowWithdrawGainCost`가 늘 false라 `Character.Withdraw`의 반환 분기를 타지 않는다(돌 프리팹
      `token_10064_wang_stone1`의 `_withdrawCostRecoverRatio` 0.5는 Token이라 쓰이지 않는 값; 2026-10-10 확인). 놓았던 돌은 모드의 재배치와 같은 방식(엔진의 자동 배치 패스 `Battle.awaitRedeploy`, sim.md 「자동 배치는 0.2초 패스마다 한 말」)으로 돌아온다:
      재배치 시간(E2 2초) 뒤, 자기 칸에, DP(토큰 cost 3, VI 정예는 모듈로 2)만 내고, 그 칸에 적이 없을 때. 망이 필드에 없으면 기다린다
      (구조상 맞음 — 공식 클라 `AutoChessBattleUtil.DestroyEntityToDummy`가 퇴장한 말을 정비 위치의 더미로 남기고,
      `AutoChessBattleTrigger._TryDeployAvailableCharacter`가 0.2초 루프마다 다시 놓아 본다; 호스트 검사 내부는 안 읽음 [추론]).
      **한 번에 하나씩, 0.2초 간격** (2026-10-11; 2026-12-13부터 오퍼레이터·다른 소환물과 한 패스): 같은 루프는 한 번 돌 때 필드 전체에서 말 하나만 놓고 그 회차를
      끝낸다(`AUTO_TRIGGER_INTERVAL` 0.2초, 말 차례는 오퍼레이터 먼저, 그다음 열·위 행) — 그래서 같은 때 돌아올 돌이 여럿이면 0.2초에 하나씩 차례로 돌아오고, 그 사이에
      돌아올 오퍼레이터가 있으면 그가 먼저다(`op-wang.js returnStone`). 2026-10-11 ~ 2026-12-13에는 돌끼리만 0.2초에 하나(쓴 지 오래된 것부터)이고 오퍼레이터 재배치는
      엔진이 매 틱 따로 했으며, 그 전엔 0.25초마다 돌아올 수 있는 돌을 한꺼번에 돌려보냈다. 테스트 `test/local-patch-diy-wang.test.js` 「one per 0.2 s」.
      **돌아올 때 재고 하나를 쓴다**(관리자 결정 2026-11-11 「공식대로」, 2026-11-11 공식 클라에서 확인): 발동으로 철수한 돌의 카드 장수는 돌아오지
      않고(`Deck.RecycleCard` → `Card.OnRecycle`은 재배치 타이머만, `TokenCard.OnRecycle`은 필드 수만 — 「선발 추가 스테인리스·하루카·나이팅게일」
      소환물 복귀 줄), 자동 재배치는 `Card.Draw`(`freely` 거짓, 돌 프리팹은 무한 카드 아님)로 한 장을 쓴다. 재고가 0이면 S1/S2 「立即获得两枚棋子」·S3
      충전까지 기다린다. DP도 그대로 낸다(관리자의 플레이 기억 — DP를 쓰며 다시 놓이는 바둑돌 때문에 다른 오퍼레이터가 퇴각했다 — 과 맞음).
      **전투 시작 재고 = 재능 铸子의 `cnt`**(潜能3 이상 7, 아래 잠재 줄; 보유 상한까지): 망이 설 때마다 공식 `wang_t_1` = `charge_token[refresh]`
      (ON_OWNER_BORN `RechargeToken` `_refreshRemainingCnt` → `TokenCard.Recharge`가 장수를 min(cnt, 보유 상한)으로 덮어씀) — 전투 시작과 망이 쓰러졌다
      다시 설 때 모두. 정비 때 놓은 돌은 재고를 안 쓴다: 전투 시작 배치(`MainGameInBattle._Prebuilt` → `Deck.SpawnCharacterOrToken`)가 `freely` 참이라
      `Card.Draw`가 장수를 줄이지 않는다. 손패는 새 칸에 놓이지 않고(아래 「손패 돌은 새 칸에 놓지 않는다」) 복귀·阻回(손패가 가득 차면 S1/S2 SP
      정지)·S3 충전·S3 종료 조건에 쓰인다. 예전 규칙(2026-10-08 – 2026-11-11, 관리자 결정 2026-10-08): 복귀는 재고를 안 씀(PRTS 卫戍协议/帮助
      「若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个」, 재고 언급 없음), 전투 시작 재고 = 배치 한도 − 정비 때 놓은 수. 그보다 앞(2026-10-07)은
      복귀가 재고를 쓰되 시작 재고가 배치 한도 − 놓은 수라 다 놓으면 S1 전까지 돌이 하나도 돌아오지 않았다.
      배치 한도는 6, 모듈(`uniequip_002_wang`, VI 정예)이면 7
      (토큰 `byModule` stats — 키트가 정규화된 `stats`에서 읽어 늘 6이던 버그를 2026-10-08 `stoneLimits`로 고침; 정비 손패는 이미 7장이었다).
      **2026-10-09 잠재 이식 뒤**: 배치 한도·보유 상한은 플레이어의 潜能을 따른다 — 潜能3 이상(기본 6) 7 / 8, 모듈이면 배치 한도 8(보유 8); 潜能1–2면
      6 / 7, 모듈 7 / 7 (望 潜能3 「第一天赋效果增强」: 棋子 토큰 재능 후보 requiredPotentialRank 2; upstream 806a0477·ec0a2fc6, `stoneLimits`가
      변형을 `atPotential`로 그녀의 潜能에 맞춤). 아래 영상의 VI 정예(모듈) 「돌 7개」는 그 계정의 潜能이 3 미만이라서다 —
      잠재에 따라 돌 수가 달라지는 것이 맞다(관리자 확인 2026-10-09).
      跟子는 소모되면 끝.
      - 이전 규칙(2026-10-07 ~ 2026-10-08, `RETURN_USES_STOCK = true`): 돌아올 때마다 재고 1개를 썼다(관리자가 기억하던 함정술사 규칙).
        정비 때 다 놓으면 재고 0 → S1(21초)까지 아무 돌도 안 돌아오고, S3면 전투 내내 안 돌아왔다 — 2026-10-08 관리자 제보로 되돌림. 그 전(2026-10-06 ~ 2026-10-07)은
        2026-10-08 ~ 2026-11-11과 같은 규칙(복귀가 재고를 안 씀)이었고, 더 전 모델(재배치마다 재고 1개, 재고 7 − 놓은 수)은 2026-10-06 관리자 제보로
        바꿨던 것. 2026-11-11의 공식 규칙은 둘 다 아니다: 복귀는 재고를 쓰지만 시작 재고가 놓은 수와 상관없이 铸子 `cnt`(위).
      - 영상 확인(2026-10-07~08, 공식 플레이 녹화 — 비공개 녹화, OpenCV 템플릿 추적 + 구간 확대; 레벨 6 VI 정예 왕 = 모듈, 배치 한도 7):
        정비 때 돌 7개 — 아래 줄 왼쪽 2·오른쪽 2, 위 줄 3(관리자 확인 2026-10-08; 처음 분석은 위 줄을 놓쳐 5개로 잘못 셌다). 전투 시작
        (7.5–9.0초)에 돌이 약 0.5초 간격으로 하나씩 나타난다. 아래 오른쪽 2개와 위 오른쪽 1개가 9.5–10.1초에 발동·소모된 뒤 그 칸들은 영상 끝
        (29.7초)까지 비어 있고, 아래 왼쪽 2개·위 왼쪽 1개(적이 오지 않는 칸)는 끝까지 남았다(위 가운데는 오퍼레이터에 가려 판단 못 함).
        한도 7을 다 놓아 재고 0 → 「소모된 돌이 돌아오지 않는다」와 맞다(2026-10-07 해석). 2026-10-08 결정 뒤의 해석 [추정]: 빈 칸으로 보인
        것은 돌아온 돌이 x-1 마름모 안의 적에게 곧바로 다시 발동·소모됐기 때문일 수 있고, 아래 DP 감소가 그 복귀 비용과 맞는다 — 영상만으로는 못 가린다.
        [불확실] 10초부터 DP 카운터가 약 1.5초마다 2–3씩 줄어든다(10→11→9, 10→8, 10→7, 8→6, 8→5 …, S3 중 3→0). 바둑돌 DP(3, 모듈 2)와
        비슷하지만 놓인 돌이 화면에 남지 않고(보스 그림에 가려진 칸이면 안 보임), 다른 오퍼레이터의 소비일 수도 있어 판단하지 않았다.
        S3(24.3초~): 보스 쪽에 마름모 테두리(`x-1`)의 초록 폭발이 0.5–1초 간격으로 반복된다. 이 영상은 S3 판이라 S1/S2 보충은 확인할 수 없다.
        2026-11-11 공식 클라 확인(시작 재고 = 铸子 `cnt`, 복귀마다 1장)으로는 돌이 돌아오므로 빈 칸은 2026-10-08 쪽 해석(돌아오자마자 다시 소모)과 맞다.
        실제 경기 경로 테스트: `test/local-patch-diy.test.js` 「seven prep stones … stock 铸子 cnt 7」.
    - 은신(隐匿) 적: 선택할 수 없는 적(隐匿 미노출, untargetable)은 돌을 발동시키지도 않고 폭발에도 맞지 않는다(PRTS 작전 메커니즘
      「AOE的判定是对攻击范围内的每个可以被选中的敌人进行判定」, 엔진의 `Battle.foesInRadius`와 같은 규칙).
    - 정비 단계에 놓은 자리 그대로 전투를 시작한다. **전투 시작 자동 배치에도 돌마다 跟子 1개** (관리자 결정 2026-10-11 「공식대로」): 클라
      전투 자동 배치는 「수동 배치」로 태어난다 — 공식 클라 `AutoChessBattleTrigger._AutoDeploy`가 `deck.SpawnCharacterOrToken(…,
      spawnManually: true, freely: false, …)`로 놓고, 재능 `wang_stone1_t_1[trigger]`(ON_OWNER_BORN)에는 수동 한정 필터가 없다. 그래서 모든 돌
      등장(전투 시작 배치, 소모된 돌의 재배치)에 跟子 1개가 붙는다: 돌이 태어나고 0.25초 뒤(아래 「跟子 던지기 지연」), 돌 하나 주변 4칸 중 1칸.
      跟子는 배치 한도에 들지 않아 정비 돌을 퇴각시키지 않는다(그 문제는 跟子를 투사체로 바꾸기 전 일). 전투 시작 배치는 0.2초에 한 말씩
      (`sim.md` 「작전 시작 차례 배치」)이라, 먼저 나온 돌의 跟子가 나중 돌의 정비 칸에 떨어지면 그 돌이 나올 때 그 跟子가 사라진다(아래 「跟子 칸에
      배치하면…」). `op-wang.js` 재능 install의 `deploy` 훅(`ctx.initial`인 그녀의 놓은 돌 → `followAround`). 테스트
      `test/local-patch-diy-wang.test.js` 「W2」(跟子가 이어 주어 활성화), `test/local-patch-diy.test.js` 「battle start = prep layout + each stone's
      跟子」·실제 경기 경로 「seven prep stones」(전투 시작 跟子 > 0, 정비 돌 7개 그대로).
      - **되돌리기** (옛 결정: 「전투 시작 자동 배치에는 跟子 없음」, 관리자 결정 2026-10-07, upstream 0.2.0 이식 때 2026-10-09 유지 — 그때 upstream
        `5a045731`의 전투 시작 跟子 부분을 안 받음; 2026-10-11까지): 옛 동작은 정비 돌이 跟子 없이 서고, 소모된 돌의 재배치와 재고 배치에만 跟子가
        붙었다(근거는 PRTS 铸子 「手动部署棋子时」를 위수협약 자동 배치에 적용하지 않는다는 해석). 되돌리려면 `op-wang.js` 재능 install의 `deploy`
        훅에서 `if (ctx.initial && a.kind === 'token' && a.defId === STONE_ID && a.ownerUnit === unit) followAround(battle, unit, a, 1);` 한 줄을
        지우고, 테스트를 옛 기대로: `local-patch-diy-wang.test.js` 「W2」(옛 판: 외딴 돌 + S1 자동 배치로 활성화 — 아래 손패 되돌리기와 같이),
        `local-patch-diy.test.js` 「battle start = prep layout」(전투 시작에 跟子 0개), 실제 경기 경로 「seven prep stones」의 「battle-start 跟子」 줄,
        그리고 여러 테스트의 `clearStartFollowers`·「battle-start ones cleared」 줄(지워도 통과).
    - 클라이언트 데이터 반영(2026-10-06): 망이 필드를 떠나면(퇴각·쓰러짐) 돌과 跟子가 모두 죽는다(`die_to_kill_token` ON_OWNER_FINISH →
      KillTokens; 놓았던 돌은 망이 다시 서면 제자리로 돌아온다 [추정]). 배치·재배치는 걷는 적만 막는다(`_excludeOccupiedByWalkEnemy`, 비행 적은
      안 막음). 跟子 위치는 아래 「跟子」 줄(클라 `WangTileSelector`). 跟子 발동은 적의 기준 칸으로 판정
      (`_checkTargetRootTile`). S1 지속 피해: 첫 틱은 걸리는 즉시, 1초 간격, 6.5초 → 7회(`waitFirstTriggerInterval: false`); 돌 토큰의
      지속 피해만 무출처, 跟子의 것은 망이 출처.
    - 跟子(E1+)는 망이 쏜 투사체(PRTS): 배치 한도에 안 들고 칸을 차지하지 않는다, 최대 `attack@max_spawn_cnt`개. 위치 우선순위(2026-10-10,
      공식 클라 `WangTileSelector` — 관리자 결정 「공식이랑 동일하게」): 후보(`_FilterWangNormal`: 캐릭터가 선 칸·배치 불가 고지대 제외)를 전투 난수로
      섞은 뒤, 놓을 수보다 많을 때만 정렬 — 비교자 `<_SortCandidates>b__14_0` 오름차순 키 ① 지상 먼저(`!isLowland`) ② 적이 있는 칸 먼저(유효한
      적 아무나, `_CheckContainsEnemies`) ③ 배치 불가 먼저(`buildableType != NONE`이 뒤) ④ 재능 跟子(TALENT)만 방향 `_GetDirectionPriority`
      (row+ 0, col+ 1, row− 2, col− 3 = 위 > 오른쪽 > 아래 > 왼쪽; 결정적), S3 시작(SKILL_3_INSTANT)은 ④ 없음 = 같은 칸끼리 무작위. 재능 跟子는
      돌 하나 주변 4칸 중 1칸(`_maxNum` 1)이라 늘 ④까지 정렬된다. 코드 `op-wang.js followerOrder`. 이전(2026-10-07 ~ 10-10, PRTS 비고 순서):
      적이 있는 칸 > 배치 불가 지상 > 배치 가능 지상 > 배치 가능 고지대 — 적이 있는 고지대 칸(비행 적)이 적 없는 지상보다 앞이었다.
      **좌우 반전된 필드(보스·히든 필드의 오른쪽 플레이어)에서도 필드 좌표 그대로** 위 > col+ > 아래 > col− (관리자 결정 2026-10-11 「공식대로」):
      클라는 맵을 뒤집지 않고 오른쪽 플레이어의 말 위치만 거울로 옮긴다 — 공식 클라 `AutoChessMapAreaManager.ConvertChessPositionInfoToRightMap`
: 왼쪽 일반 맵이면 평행 이동, 보스 맵이면 `dir = OppositeLR(dir)`, `col' = 2·m_mapLRBoundaryCol − col` — 그리고
      `WangTileSelector._GetDirectionPriority`는 실제 격자의 오프셋(`tile.pos − m_targetPos`)으로 순서를 매긴다. 시뮬레이션도 같은 모델이다:
      반전 플레이어의 유닛은 필드 좌표(20 − c)에 서고, `buildOne`이 받는 칸은 이미 필드 좌표, 필드 col+ = 화면 오른쪽. 그래서 2순위는 늘 화면
      오른쪽(필드 col+)이다. 테스트 `test/local-patch-diy-wang.test.js` 「on a mirrored field (boss right side) the 跟子 order stays the field's up >
      col+ > down > col−」.
      - **되돌리기** (옛 결정, 관리자 결정 2026-10-07 — 「반전 필드면 그려진 대로 좌우를 바꿈」, upstream `SIDES_MIRRORED`와 같은 생각; 2026-10-10
        클라 순서로 바꿀 때도 「미확정」으로 유지; 2026-10-11까지): 옛 동작은 `battle.getPlayer(owner).mirror`인 플레이어(보스·히든 필드 오른쪽)의
        跟子가 필드 좌표 (+row, **−col**, −row, +col) 순서였다 — 화면 왼쪽이 2순위. 되돌리려면 `op-wang.js`에 상수
        `const ORTHO_MIRRORED = [[1, 0], [0, -1], [-1, 0], [0, 1]];`를 다시 두고 `buildOne`에서 `ORTHO.forEach` 대신
        `(battle.getPlayer(unit.ownerId)?.mirror ? ORTHO_MIRRORED : ORTHO).forEach`로, 테스트 「on a mirrored field…」의 기대를
        `{ r: low.homeR, c: low.homeC - 1 }`(옛 이름 「W8: on a mirrored field (boss right side, drawn col → 20 − col) right and left swap」)로.
      쓰러진 오퍼레이터가 누운 칸(`Battle.downOn`)에도 안 놓인다(upstream과 같게,
      2026-10-07 관리자 결정). 연결에 참여하고 피해 출처는 망. 여러 개를 이어 지을 때(S3 배치의 재능 1 + 추가 ≤ 3)는 **4프레임마다 하나씩**
      (`env_043_stone_trigger` `_stoneBuildDelay` 4, 공식 클라 `WangStoneTriggerManager.OnTick`의 buildStoneRequests — 2026-10-10, 그 전엔 한꺼번에):
      첫 개(재능, 무료)부터 추가분까지 각각 요청 0.25초 뒤에 내려앉고(아래 「跟子 던지기 지연」), 추가분은 지어질 때마다 탄약 1발, 놓을 칸이 없는
      차례는 건너뛴다(클라도 요청 수를 줄임). S3 시작 InstantSpawn 跟子도 한 번에 1칸씩(아래).
    - **跟子 던지기 지연** (2026-10-10 저녁, 관리자 결정 「클라 타이밍」 — 「S3 발동 뒤 돌이 놓이기까지가 너무 짧다」 제보): 跟子는 놓는 게 아니라
      던진다 — 재능의 BuildStone(`skchr_wang_3/SpawnTokenS3/BuildStone`·`…InSkill/BuildStone`)과 S3 시작 InstantSpawn은 둘 다 투사체 능력
      (`projectile_chr_wang_stone3`, `_preDelay` 0.25), InstantSpawn은 시전마다 1칸(`_maxNum` 1)·`_cooldown` 0.25(EN 클라 `[uc]skills.ab`).
      지금: 돌의 跟子는 각 요청 0.25초 뒤(1/30초 틱이라 8번째 틱, 0.267초; 이어서 4프레임 간격), S3 시작 跟子는 0.25초 뒤 첫 개, 그 뒤 0.25초마다
      한 개씩. 칸은 던질 때(시전 시작) 고른다(2026-10-31, 공식 클라에서 확인: `CastOnTileAbility.OnCastStart`가 시전 칸 `m_castTiles`에 던짐
      `_startEffect`를 만듦 — 그 전엔 내려앉을 때 골랐음): 시뮬 키트 fx 'wangThrow' { r, c } → 0.25초 뒤 그 칸에 'summon'(`op-wang.js throwFollower`).
      날아가는 跟子도 상한(`max_spawn_cnt`)에 세고 그 칸은 다른 跟子가 못 고른다. 내려앉을 때 그 칸이 못 받게 됐으면(돌이 돌아옴·오퍼레이터 배치)
      그 跟子는 없음(2026-10-31, 공식 클라에서 확인: 두 능력은 `WangVisualStoneMarkAbility`이고, 시전(`_selectTargetTiming` 0 = 시전 시작에 고른
      `m_castTiles` 그대로)의 `CreateProjectileOnTile`이 `WangStoneTriggerManager.TryMarkVisualStone`으로 그 칸을 표시할 수 있을 때만 투사체를
      만든다 — 그 칸에 표시된 돌·跟子가 없고(`CheckStoneMarkable`) 캐릭터가 없을 때(`Tile.GetCharacter`); 못 하면 `_actionsOnMarkFailed`(둘 다 빔)뿐).
      우리 `followerClass`의 쓰러진 오퍼레이터 칸 제외(관리자 결정 2026-10-07)는 내려앉을 때도 그대로. 내려앉는 때는 그대로. 예전: 돌과 같은 틱(재능),
      S3 시작분은 한꺼번에. `op-wang.js FOLLOWER_PRE_DELAY`·`S3_SPAWN_COOLDOWN`. 테스트 `test/local-patch-diy-wang.test.js` W12(0.25초 뒤 첫 跟子)·
      「thrown at its tile」·「does not land when a unit takes its tile」, `test/local-patch-diy.test.js` 「none at the cast」.
      - **투사체 비행 시간 없음** (2026-10-31, 공식 클라에서 확인 — 관리자 결정 2026-10-10 「조사 전까지 제외」를 닫음): `projectile_chr_wang_stone3`의
        이동 컴포넌트는 `AttachToTarget`(`_immediatelyReach` 1, `_delayToStart` 0) — 만들어질 때 그 칸에 놓이고 날아가지 않는다. 그래서 0.25초
        (`_preDelay`) 뒤 = 내려앉음 그대로; 떨어지는 모습은 던짐 `_startEffect` `wang_passive_01_start`(렌더 'wangThrow')가 그 0.25초 동안 보여 준다.
      놓을 수 없는 칸(2026-10-06 관리자 제보): 클라이언트 跟子 선택기 `exceptTileTypes` + tileTypesMask 14. 비트는 클라 enum
      `Torappu.Battle.TileTypesMask`([Flags]: NONE 0, DEFAULT 1, HOLE 2, END 4, START 8, FAKE_HIGHLAND 16; 2026-10-10 확인 — 그 전엔 tileTypeDict
      순서로 END 2·START 4·HOLE 8이라 [추정]했다) → 14 = HOLE·END·START = `tile_end`·`tile_end_cooperate`·`tile_allygoal`(방어 지점),
      `tile_start`·`tile_start_cooperate`·`tile_enemygoal`(적 침입 지점), `tile_hole`(타일 키 → 마스크는 `BattleMiscDB.GetTileTypesMask`; 2026-10-10
      battle_misc_table `tileTypeDict`와 대조: END = tile_end·tile_end_cooperate·tile_allygoal, START = tile_start·tile_start_cooperate·tile_enemygoal,
      HOLE = tile_hole — `op-wang.js FOLLOWER_EXCEPT_TILES` 7키와 같다). 필드 밖 칸은 grid가 거른다 — 클라 `WangTileSelector._CheckMapTileValid`
도 위수협약 전투 중에는 지금 전투 맵 영역(`AutoChessGameMode.FetchValidMapGrids` → `AutoChessMapAreaManager.FetchBattleValidMapGrids`)
      안만 허용한다(联防·보스 필드에서 그 영역이 자기 절반인지 필드 전체인지는 미확인 — 우리는 필드 전체). 배치 불가 고지대도 불가(재능·재배치·S3 시작 초과분·S3 배치 모두 같은 `followerClass`). 비행 적 출현
      칸(`tile_flystart`)은 이 목록에 없다. **깊은 심해(`tile_deepsea`)도 불가** (관리자 제보·결정 2026-10-08 — 공식 마스크 14에는 없음):
      `grid.js DEPLOY_REFUSED_TILES`가 깊은 심해를 「배치 불가 지면」(`build 'NONE'`)으로 만드는데, PRTS 비고의 순서가 그 지면을 跟子 1순위로 두어
      act2 m04 물길(6·14열 10–12행)에 跟子가 먼저 들어갔다(실제 매치 경로 6판 중 5판, 19개). 공식 맵에서는 그 물길에 발판 기물(수상 플랫폼)이 있어야 놓을 수 있는데(관리자 설명), 시뮬레이션은 그 플랫폼이 없으므로(`grid.js` [ASSUMED]) 깊은 심해 전체를 막는다(`op-wang.js FOLLOWER_REFUSED_TILES`).
      재능·S3 「적이 있는 칸」 모두 `followerClass`라 같이 막힌다(손패 돌은 새 칸에 놓이지 않는다 — 아래). 플랫폼을 모델링하면
      그 칸만 다시 열 것. 테스트 `test/local-patch-diy-wang.test.js` 「no 跟子 on a 深水区 tile」. 망 S3 자동 발동: 공식 규칙 「攻击范围扩大」 → 기본 전략(평타 직전 + 3-3 안의 적, `DEFAULT`). 한때 스킬 범위 4-12에 적이 들어오면
      켜지는 `SKILL_RANGE` 예외였으나 관리자 결정(2026-10-06)으로 공식 규칙으로 되돌렸다(트리거 예외 없음).
    - 손패(재고) 상한 maxDeckStackCnt(7)는 **손패만** 센다(클라이언트 `wang_s3_charge_token` max_cnt/remaining_cnt =
      AssignTokenCardCntToBB 카드 수, `_stopSpWhenTokenIsFull`도 카드 수). 전투 시작 때 위수협약이 나눠 준 배치 한도 6장(PRTS
      「根据召唤物部署数量上限…发送等量召唤物至手牌区」) 중 놓지 않은 것이 손패. S1/S2 「즉시 2개 획득」 = min(7 − 손패, 2)장, 손패 7장이면 阻回.
      S3(탄약형): 시작 때 ChargeToken min(7 − 손패, 8)장, 나머지는 InstantSpawn 跟子(살아 있는 跟子 ≤ max_spawn_cnt — 전투 시작 跟子도 센다) — 사거리 안 칸,
      클라 `WangTileSelector` SKILL_3_INSTANT 순서(위 「跟子」 줄: 섞은 뒤 지상 > 적이 선 칸 > 배치 불가, 같은 칸끼리 무작위; 2026-10-10 — 그 전엔
      적이 선 칸을 방어 지점까지 남은 경로가 짧은 적 순으로 먼저 `goalFirst`, 2026-10-06 관리자 결정 [추정]이었으나 클라에 그런 순서가 없어 사용자
      결정으로 뺌), 기존 돌과 붙을 필요 없음. 탄약 20발: S3 중 돌 1개가
      배치되면(= 소모된 돌의 복귀, 아래) **재능 跟子 1개(무료) + S3 跟子 최대 3개(1개당 1발)** — 배치 1번에 최대 3발(PRTS 「第一天赋额外至多部署3枚棋子并消耗等量弹药」,
      나무위키 「최대 3개의 바둑돌은 배치될 때 탄약을 1발씩 소모」; 2026-10-07 관리자 결정, 같은 날 인게임에서 확인; 2026-10-10 공식 클라로 확인 —
      `WangStoneTriggerManager.AddBuildStoneSequence`가 요청을 `isFreeBuild` true로 만들고 `OnTick`이 첫 BuildStone 뒤 false로
      내린다, `WangVisualStoneCtrlAbility.BuildStone`은 무료면 탄약 카운터에 `NotCountTimes`(세지 않음, 여분 탄 소리도 없음) — 첫 개만
      무료, 추가분은 1발씩). 이전(2026-10-06):
      跟子 최대 4개 전부 1발씩(클라이언트 SpawnTokenS3InSkill BuildStone 카운터 `_countEvent 4, _expendPerTrigger 1`).
      끝나는 조건은 재고 소진·탄약 소진·수동 종료뿐이고(공식 클라 `WangS3CastSkillWithLimitTimes.OnTick`: 손패 0 + 지을 跟子 없음
      `!hasRemainingBuildCnt` — 손패가 0이어도 이어 짓는 跟子가 남았으면 그것까지 기다린다, 2026-10-10 `followAround`), 남은 탄약은 돌로 돌아온다(엔진 `end()`가 onEnd 전에 `ammoLeft`를 0으로 만들어 이전엔
      반환이 늘 0이었음 → 킷이 따로 기억, 손패 7장까지). **정비 단계에 돌을 하나도 놓지 않았으면** 아무것도 충전·배치하지 않고 끝나지 않는다
      (관리자의 실제 게임 관찰 2026-10-06; 자료에는 직접 문장 없음). 손패는 S3 중 복귀한 돌마다 하나씩 줄어
      (위 「돌아올 때 재고 하나를 쓴다」, 2026-11-11부터), S3는 탄약 소진(복귀한 돌의 S3 跟子)·손패 소진·수동 종료로 끝난다.
    - **손패 돌은 새 칸에 놓지 않는다** (관리자 결정 2026-10-11 「공식대로(빼기)」): 클라의 전투 중 배치 경로는
      `AutoChessBattleTrigger._TryDeployAvailableCharacter` 하나뿐이고, 이것은 `battleChessInsts`(정비 때 필드에 놓인 말)를
      **정비 위치에만** 놓는다(`_AutoDeploy`: 대기 더미 칸 또는 `chessInst.pos`). 손패에만 있는 돌(정비 때 안 놓은 것, S1/S2 「즉시 2개
      획득」, S3 ChargeToken)을 새 칸에 놓는 코드는 없다(`AutoChessBattleTrigger` 메서드 전수 — 스킬 발동 판정과 이 둘뿐; 손 드래그 핸들러는 정비·보스
      화면 조작용 [추론]). 그래서 손패는 소모된 돌이 돌아올 재료일 뿐이다: S1/S2는 카드 2장만 받고(가득 차면 阻回), S3의 배치는 소모된 돌이 정비
      위치로 돌아오는 것뿐 — 그녀의 사거리 안이면 적이 선 칸에도 돌아오고(W10) 그때 재능 跟子 1개(무료) + S3 跟子 ≤ 3개(1발씩). S3 시작
      InstantSpawn 跟子는 그대로. 복귀를 그녀의 S3 배치로 세는 근거(2026-10-06 브라우저 재현): 정비 때 다 놓으면 필드가 늘 가득 차 대체 배치가
      한 번도 없어 탄약 막대가 가득 찬 채였다 — 복귀를 배치로 센 뒤 라운드 5 S3 탄약 16 → 12 → 9 → 5 → 2. 필드가 가득 차도 S3는 스스로 끝나지
      않는다(예전의 자체 종료는 근거 없어 삭제 — 일찍 끝나던 원인). 2026-10-08 영상의 「S3 중 0.5–1초 간격 초록 폭발」은 돌아온 돌·그 跟子·InstantSpawn 跟子로 설명된다(모순 없음).
      **남은 가능성** (관리자 요청 2026-10-11로 기록): 위 결론은 「클라에 그런 배치 코드가 없다」는 데서 나온 추론이다. 위수협약 전투는
      서버 스텝(`AutoChessStepModeManager`: 적 등장·퇴장·보스 HP 동기화)과 함께 도는데, 서버가 손패 돌을 새 칸에 놓으라는 배치 명령을 보내고
      클라가 그대로 따르는 경로가 있다면 공식도 손패 돌을 새 칸에 놓을 수 있다. 공식 클라에서 그런 명령(서버→클라 배치 패킷과 그 처리기)은 찾지
      못했지만, 서버 코드는 볼 수 없으므로 배제하지 않는다. 판별법: 공식 영상에서 S1/S2를 켠 순간 정비 때 없던 칸에 돌이 생기는지, S3 중
      소모된 돌의 정비 위치가 아닌 칸에 돌이 놓이는지. 생기면 아래 「되돌리기」로 옛 자동 배치를 되살린다(배치 칸 규칙은 옛 [추정] 그대로).
      `op-wang.js`: `gain`이 카드만 더함, S3 `onStart`에 대체 배치 없음. 테스트 `test/local-patch-diy-wang.test.js` 「no stone of the hand goes on
      a new tile」(S1/S2/S3, 새 돌 0개·S1/S2 손패 +2), 「W12: S3 deployment (a used stone coming back)」, `test/local-patch-diy.test.js` 「ammo per
      deployment」(복귀로), 「望 stones never share a tile」(실제 경기 경로, 재고 배치 0회).
      - **되돌리기** (옛 규칙 [추정], 2026-10-06 「S3 탄약이 줄지 않는다」 관리자 제보로 생김 — 2026-10-06 ~ 2026-10-11; 그 사이 관리자 결정:
        2026-10-06 빈 칸 대체·`isReservedTile` 예외, 2026-10-06 적 칸 `goalFirst` 순서(2026-10-10에 무작위로), 2026-10-07 W12 跟子 탄약, 2026-10-10
        「S3 첫 돌을 늦출지」 보류): 위수협약 전투에는 수동 배치가 없으니 재고의 돌을 자동으로 놓았다(필드의 놓은 돌 + 복귀 대기 돌이 배치 한도
        미만일 때만, 복귀 대기 돌이 먼저). S1/S2는 「즉시 2개 획득」 직후 기존 돌 옆(적 경로 위, 적이 없는 칸 — 특성, 적에 가까운 칸; `autoTile`),
        S3는 켜는 순간 하나, 그 뒤 1초마다 하나(`WANG_S3_PACE` 1) — 사거리 안 적이 선 배치 가능 칸(전투 난수 순서), 없고 필드에 적이 있으면 사거리 안
        빈 칸(지상 경로 우선, 적에 가까운 순, 걷는 적이 없는 칸), 그녀의 복귀 대기 돌 자리는 막지 않음(`reservedForOthers`). 재고 배치도 돌 DP를
        냈고 재능 跟子 + S3 跟子(탄약)를 붙였다; 손패 0 + 지을 跟子 없음이면 S3 종료. 되돌리려면 `op-wang.js`(2026-10-11 이 결정 바로 앞 판)에서 `deployStone`·`autoTile`·`autoDeploy`(그리고 `gain`의 `autoDeploy` 호출), S3 `onStart`의 `drop`과
        `battle.every(WANG_S3_PACE, …)`, 상수 `WANG_S3_PACE`, `reservedForOthers`, `inRange`·`stoneStats`, `hypot` import를 되살리고, 테스트를 옛
        판으로: `local-patch-diy-wang.test.js` 「W2」(S1 자동 배치로 활성화), 「W12: S3 deployment = … (stand-in drop and returns alike)」,
        `local-patch-diy.test.js` 「望 S3: the stand-in puts its stone on an enemy tile of her range in random order」, 「ammo per deployment」(대체 배치로),
        「hand cap 7 counts the hand only」(손패 2), 「望: only connected 棋子 trigger…」의 S1 자동 배치 줄, 「望 stones never share a tile」의
        `stock > 0`·S2 `one` 사례. 새 「no stone of the hand goes on a new tile」 테스트는 지운다.
    - 취세: 정지 + 망 공격력 × atk_scale 마법/초(발동마다 독립). 연성: 연결 방향(상하 → 세로, 좌우 → 가로, 한번 켜지면 유지) 양쪽 3칸 적에게
      마법 피해 + 감속. 料敌机先: 직선 위 돌 수만큼 피해 +%, 마법 저항 고정 수치 무시(최대 3). 중첩은 돌마다 본 최장 직선으로 고정
      (3개 중 1개가 사라져도 남은 돌은 3중첩). 값은 데이터: 일반·V단계 정예 10%/9, VI단계 정예(모듈 3) 13%/12. 공식 클라로 확인(2026-10-10):
      `StoneTriggerMap.UpdateStoneTriggerCnt` — 칸별 중첩·방향(행/열 수)을 최댓값으로 고정, 돌이 떠나면 `ClearExplodedStones`로 초기화;
      `WangStoneTriggerManager.OnTrigger`가 S1/S3에는 중첩을 bb `cnt`로(프리팹이 `max_trigger_cnt`로 자름), S2에는 `is_row`·`is_col`(가로·세로·십자 폭발).
    - **무장 지연** (2026-10-10, 관리자 결정 「공식이랑 동일하게」): 돌·跟子가 이어지면 연결선은 바로 나오지만 실제로 발동할 수 있게 되는 것(무장)은
      **30프레임 뒤**다 — `env_043_stone_trigger`(`WangStoneTriggerManager`) `_tokenStoneExplodeDelay` 30·`_projectileStoneExplodeDelay` 30, 공식 클라
      `_TryTriggerStones`가 `finishFrame = fixedFrameCnt + 30`, `OnTick`이 `fixedFrameCnt > finishFrame`인 다음 프레임에 `_DoStoneExplode`
      (onStoneTriggered → `wang_stone_triggered` 버프 → 토큰 `SkillTrigger` `_checkContainBuffs`). 그 사이 적이 지나가도 발동하지 않는다. 프레임: 클라
      고정 스텝 1/30 s(`globalgamemanagers` TimeManager `Fixed Timestep` 0.0333333, `GlobalConsts.TIME_ROUGH_LOGIC_RATE` 30) = 시뮬레이션 1틱 →
      이어진 틱 + 31틱(≈1.03 s)에 무장(`op-wang.js STONE_ARM_FRAMES`). 그 전엔 이어진 틱에 바로 무장. 「onStoneTriggered → wang_stone_triggered」
      연결은 환경 시스템 프리팹 `[uc]envsystems.ab` `env_043_stone_trigger` 자체에 있다(2026-10-10 확인, 그 전엔 이름으로 추론): 같은 GameObject의
      env 상태 수신 컴포넌트가 `"onStoneTriggered"`를 받으면 `Nodes.CreateBuffAllowAll`로 버프 `wang_stone_triggered`(INFINITY, maxStack 1)를
      건다(`"onTriggerEffectShow"`는 이어진 순간의 표시용 `wang_stone_triggered[effect]`). 토큰 프리팹에는 이 문자열이 없다. 버프가 INFINITY라 한 번
      무장되면 돌이 있는 동안 유지된다(위 「이어진 돌이 사라져도 활성」과 같음). 테스트 `test/local-patch-diy-wang.test.js` 「W2」(0.95 s엔 아직, 1.1 s엔 발동).
    - 跟子를 진짜 바둑돌이 아닌 투사체로 둔 근거: PRTS 「通过天赋'额外部署的棋子'实为望自身发射的弹道 由此其不具有单位相关的性质（例如占据空位等）」.
      화면에는 바둑돌 모델로 보이고 연결·발동·피해는 같다. 손패를 쓰지 않고 배치 한도 6에 들지 않아 정비 때 놓은 돌을 퇴각시키지 않는다.
    - **跟子 칸에 배치하면 그 跟子가 사라진다 (PRTS 铸子 备注, 관리자 결정 2026-10-09, upstream `5a045731`의 이 부분만 손 이식)**: PRTS 望 铸子
      备注 「跟子所在格进行部署（或进行类似部署的行为）时，该跟子会随之消失」(2026-10-09 upstream 대조 때 원문 확인). 跟子는 칸을 차지하지 않아서
      (`_occ` 비움, PRTS 「不占据空位」) 소모돼 기다리던 놓은 돌이 제자리로 돌아올 때(`Battle.redeploy`는 `_occ`만 본다) 이웃 돌의 등장 때 그
      빈 제자리에 놓인 跟子 위로 돌아올 수 있다(관리자 제보 2026-10-08; 실제 매치 경로 990판 중 292판, 한 칸에 돌 둘). 이제 그 복귀가 그 칸의 배치라서
      跟子가 사라진다: `op-wang.js` 재능 install의 `deploy` 훅이 아군 누구든(돌의 복귀, 재고 돌, 오퍼레이터의 재배치·`moveRedeploy` 이동) 배치된
      칸의 그녀 跟子를 `retreat`로 지운다. 놓은 돌(跟子 아님)이 제자리에 있으면 여전히 기다린다(2026-10-11부터 새 칸 배치가 없어 실제로는 생기지
      않음). 전투 시작 자동 배치에도 跟子가 붙으므로(위, 관리자 결정 2026-10-11 — 그 전엔 2026-10-09에 upstream `5a045731`의 전투 시작 跟子 부분을
      안 받아 없었다) 0.2초 간격의 다음 말이 앞 돌의 跟子 칸에 나오면 그 跟子가 사라진다.
      이전 규칙(2026-10-08 – 2026-10-09, [추정] 공식 근거 없음): 제자리에 跟子가 있으면 돌이 기다리고 跟子가 사라진 뒤 돌아왔다. 잠정 —
      관리자 메모(2026-10-09): 테스트 뒤 되돌릴 수 있음. 공식 클라로 확인(2026-10-10, 되돌릴 근거 없음): `StoneTriggerMap.UpdateStoneMap`을
      `_OnUnitBorn`이 태어난 모든 캐릭터에 부르고, 그 칸에 살아 있는 돌이 아닌 표시(跟子)가 있으면 `RemoveStoneMark(pos, isOverlapped: true)`로 지운다 —
      PRTS 문구와 같다. 이동 재배치(`moveRedeploy`)가 공식에서 born을 내는지는 미확인. 회귀 테스트: `test/local-patch-diy-wang.test.js` 「a deployment on a 跟子's tile removes it」(돌 복귀·
      오퍼레이터 이동, 옛 규칙에서 실패 확인), 「望 stones never share a tile」(실제 매치 경로, 매 틱 겹침 0 + 배치가 跟子를 지운 횟수 > 0 —
      옛 규칙에서 4판 중 3판 실패 확인).
  - 첸: 약점 대미지(물리·마법 중 유리한 쪽), 7초 무피격 시 회복+다음 공격 회피, S1 침묵, S2 0.4초 간격 10회 베기(처치 시 이전·+1회,
    무적) 후 대상 칸으로 이동(칸이 없으면 제자리에서 다시 배치, 어느 쪽이든 등장 상태 1초 — sim.md 「울피아누스 S3의 【이동】은 반드시 일어난다」 다른 【이동】 키트, 2026-11-19) + 공격력·회피 버프, S3 검기(1.5칸/초, 반경 1.3, 직선 구간마다 적당 1회, 현재 HP 6%·최소 공격력 530%/정예 550%) — PRTS 비고 기준.
    S3 검기 회전(2026-10-06, EN 클라이언트 `[uc]projectiles.ab`의 `projectile_chr_chen3_s3` → `ChangeStateWithHighlandBehaviour`):
    앞 칸이 고지대·侵入点(빨간 문)·保护目标(파란 문)·필드 밖이고 그 칸 가장자리까지 0.25 이하(+0.02)이면 시계 방향 90°
    (`_hitDistance` 0.25, `_checkHitHighland`·`_checkTileStart`·`_checkTileEnd`·`_checkHitMapEdge`). 꺾이면 맞은 적 목록을 비운다.
    벽 판정은 공식 클라 `_CheckHitConditions`와 같다(2026-10-10): 맵 밖, `heightType` 1(고지대), `TileTypesMask` START 8·END 4 —
    저지대 통행 불가·장애물 칸에서는 꺾지 않는다(START/END 마스크의 `tile_start_cooperate`·`tile_enemygoal`·`tile_end_cooperate`·`tile_allygoal`은
    우리 맵 데이터에 없다). **한 틱에 한 번만 꺾는다** (2026-10-11, 공식 클라 `ChangeStateWithHighlandBehaviour.OnTick`: 틱마다
    `_CheckHit` → `_ChangeDirection` 한 번) — 앞과 그 오른쪽이 모두 막힌 막다른 곳에서는 틱마다 90°씩 돈다. 그 전엔 한 틱에 최대 4번 꺾은 뒤
    움직여 한 틱에 180°도 돌았다. 테스트 `test/local-patch-diy-chen3.test.js` 「S3: the 剑气 turns at most once per tick」.
    시계 방향은 공식 클라의 상수다(2026-10-10 정정 — 예전 「방향 값은 클라이언트에 없다」는 틀림): `ChangeStateWithHighlandBehaviour._ChangeDirection`이
    이동 방향을 상수와 비교해 위 → 오른쪽 → 아래 → 왼쪽 → 위로 바꾼다(PRTS 「顺时针旋转90°」과 같음). 꺾는 조건은 클라 `_CheckHit`
    `_hitDistance >= d && d > _hitEps`(0.02 < d ≤ 0.25 — `_hitEps`는 여유가 아니라 하한; 우리는 ≤ 0.27로 둠, 벽 앞 0.25에 멈추므로 실제 궤적 차이는
    거의 없음 [추론]). 이전 코드와 다른 점: 0.75 앞을 봐서 0.5칸 일찍 꺾었고,
    저지대 통행 불가 칸·장애물이 놓인 칸에서도 꺾었고, 侵入点에서는 꺾지 않았다. 판정 간격 0.03초(이전 0.1초 → 이제 매 틱),
    수명은 스킬 끝까지(`_lifeTimeType` 2 = 클라 enum `LifeType` INFINITY — 2026-10-10 확인, 스킬 종료 버프 `chen3_s3[finish_projectile]`가 지운다).
    **검기가 나가는 때·S3 모드** (공식대로 — 2026-10-11 밤 두 번 다시 확인해 고침): 시작 애니 `Skill_3_Begin`(13프레임 0.433 s, OnAttack 없음 —
    `skchr_chen3_3` `_playSkillBeginAnim` 1, 공식 클라 `BasicSkill.PlayBeginAnimation`이 그 길이만큼 기다린 뒤 `DoStartSkill` → `SkillState` →
    `BasicSkill.Cast`) 동안은 공격하지 않고, 끝나는 순간 **공격과 상관없이** 검기가 그때 그녀가 보는 방향으로 나간다(사거리에 적이 없어도). 그 3틱 뒤
    (시전부터 약 0.533 s) S3 모드가 켜져 **첫 공격부터** S3 공격(atk_scale 1.8·3타·Skill_3_Loop·사거리 3-12)이다. 근거: `skchr_chen3_3`은
    `AbilitySequenceGroup`(`_alwaysNext` 1 — `CastToTarget`이 첫 하위 능력을 곧바로, `_OnSubAbilityFinished`가 하나가 끝나는 즉시 다음 것을 시전,
    그룹은 마지막 것이 끝나야 끝남)이고 하위 능력은 EmitProjectile → SwitchMode(`mode` 3 = `Modes/S3`: `Body/Attack` `_animKey` Skill_3_Loop,
    `_attackBlackboardModeIndex` 3, `_rangeIdModeIndex` 3), 둘 다 `ActiveBuffAbility` `_waitForCasting` 0. EmitProjectile의 투사체는
    `SimpleProjectileEmitter` `_emitEvent` 2 = ON_CAST_START(`AbilityStandard._DoCast`가 전딜 전에 냄, `OnEvent`가 그 이벤트에만 발사).
    `ActiveBuffAbility`는 전딜·후딜을 스스로 덮어써(`<OnWaitForPreDelay>d__33`·`<OnWaitForPostDelay>d__34`) `_waitForCasting` 0이면 각각 고정 틱 하나만
    기다리고 `_waitForAttackEvent` 1은 읽지 않는다 → EmitProjectile 전딜·후딜 2틱 + SwitchMode 전딜 1틱 = 3틱 뒤 `chen3_s3[switch_mode]`. 그동안
    `SkillState`가 공격을 막는다. 그 버프의 템플릿 `switch_mode_restart_fsm`(`Nodes.SwitchMode` `_restartFSM` 1, 버프 시작·끝 둘 다)이 모드를 바꾸며
    상태 기계를 재시작한다: `Unit.SwitchMode` → `ActivateMode`가 S3 모드의 공격 능력을 붙이고(`Ability.DoAttach` → `Reset` →
    `PeriodicTimer.Reset(쿨다운, waitFirstPeriod=false)` = **바로 준비**, 모드마다 공격 능력이 따로라 시전 전 평타 쿨다운을 안 이어받음) →
    `Unit.OnSwitchMode`가 `StateMachine.Stop`(`SkillState.OnExit` → 스킬 `InterruptIfNot`로 시전 끊음) → `Start`(기본 상태 IDLE) → 다음 틱
    `IdleState.OnTick`이 대상을 찾아 ATTACK → `AttackState.OnEnter`가 바로 휘두름. 스킬 끝(버프 끝)에도 같은 재시작 — 진행 중 S3 휘두름은 끊기고 Default
    공격 능력이 새로 붙어 바로 준비. 공식 설명 「技能开启时向前释放一道可转向的剑气」과 맞다. 핫픽스 목록에 관련 메서드 없음.
    구현(2026-12-26부터 엔진이 잼): 시작 클립 `cast.begin` → 능력 시전(`skillCast` 훅에서 `releaseQi`) → 3틱 뒤 주문(`cast.buff` 3)에서 S3 모드와 지속시간,
    `op-chen3.js s3Spec`의 `onStart`·`onEnd`는 `restart`(휘두름 없앰·`atkCd` 0)만 한다. 규칙은 `sim.md` 「지속형 스킬의 버프는 주문에 붙는다」. 틱 수(공식 클라로 확인): 자동 시전 `AutoChessBattleTrigger`는 코루틴이라 `BattleController.OnTick`에서 유닛 갱신 뒤
    `CoroutineSimulator.SimulateTick` 때 시전한다 → `CastSkill.UseSkill` → `Character.SwitchToSkillState` → `SkillState.OnEnter` →
    `BasicSkill.OnBeforeSkillStart`가 `PlayBeginAnimation`을 띄움(`StartBattleCoroutine`은 첫 단계를 바로 돌리지만 `SimulateTick` 중에 띄운 코루틴은
    다음 틱부터 재개) → `AsyncUtil.WaitForFixedSeconds`가 round(0.433×30)=13번 양보 → 13번째 틱에 `DoStartSkill`이 `m_startSkill`
    (= `SkillState._DoStartSkill`)을 그 자리에서 부르고 같은 호출 안에서 검기 → 14·15틱 EmitProjectile 전딜·후딜 → 16틱 SwitchMode 전딜 끝에 S3 모드.
    16틱에 상태 기계 재시작으로 `SkillState`를 벗어나고 17틱에 첫 휘두름(그룹 끝을 기다리지 않음). 우리도 13·16·17틱이다.
    (`c858c112`의 「그룹이 17틱 이후 끝나야 벗어남」은 틀렸다 — `restartFSM`을 안 봄. 그 전 우리는 16틱에 휘둘렀고, 시전 직전 평타가 있었으면 그 쿨다운을
    이어 써서 32틱이었다.)
    지난 동작: 2026-10-10 ~ 10-11 시전 0.433 s 뒤 발사·S3 공격은 시전부터(공격 막음 없음); 10-11(`49eb223e`, 결정 13) ~ 10-11 밤 검기가 첫 평타 타격까지
    기다리고 S3 모드는 그다음 공격부터(그녀 범위에 적이 없으면 둘 다 안 나옴); 10-11 밤 `cdc84e33` 검기만 시작 동작 + 1틱, S3 모드는 여전히 Default 첫 평타
    뒤(S3 범위에만 적이 있으면 20 s 내내 평타 없음 — 시뮬 측정). 두 번 다 틀린 원인은 기반 클래스 `EasyToStartAbility.OnWaitForPreDelay`만 읽고 실제
    클래스 `ActiveBuffAbility`가 그 슬롯을 덮어쓰는지 안 본 것(비공개 조사 기록 「남은 의문 조사」). Default 클립 엔진 줄(`ai.js attackClipOf`의 스킬 스펙
    `baseClip`, `'swing'` 다섯째 값 1 → `render/units.js onSwing` → `spine.js baseClip`)은 `49eb223e` ~ `cdc84e33`의 첸 S3 Default 첫 평타용이었고 지금은 쓰는 키트가 없다.
    테스트 `test/local-patch-diy-chen3.test.js` 「S3: the 剑气 leaves as Skill_3_Begin ends」(검기 0.433 s, 첫 스윙 17틱·스킬 클립, 첫 공격 3타·스킬), 「the S3 mode's attack is ready at once」(시전 직전 평타 뒤에도 17틱),
    「S3 end: the switch back restarts」(끝날 때 휘두름 끊김·`atkCd` 0),
    「with enemies only in the S3 range」(10,6에만 적: 검기·S3 범위·S3 공격), 실제 경기 경로 「S3 on m04」(시전 틱 + 13에 검기; 그녀 자리 10,7로 되돌림).
    `op-chen3.js chen3QiAdvance`(테스트용 export). `fx` 'chen3Qi'는 0.1초마다 + 꺾일 때 바로.
    S3 자동 발동: 공식 규칙 「攻击范围扩大」 → 기본 전략(평타 직전 + 1-1 안의 적, `DEFAULT`) — 평타로 칠 수 없는 비행 적만 있으면 켜지지 않는다.
    한때 3-12 안의 적(비행 포함)으로 켜지는 `SKILL_RANGE` 예외였으나 관리자 결정(2026-10-06)으로 공식 규칙으로 되돌렸다. 공식 행과 다른
    규칙은 관리자 결정으로만 `tools/build-data.mjs resolveTrigger`에 넣는다(2026-10-28부터 남은 예외 없음).
  - 위셔델 탄이 닿는 때(2026-11-07, 공식 클라에서 확인, 투사체 프리팹): 일반 공격·S1·S3 탄은 닿을 때 본 타격, 멈출 때(닿고 `_delayAfterReached` 0.15초 뒤) 여진 — 모듈의 `enable_third_attack` 여진도 같은 순간이다(전에는 0.3초 간격). S1은 `S1_Shock`의 두 탄이 함께 날아 닿고 0.5초·0.65초 뒤 여진을 낸다. S2 과부하의 추가 3발은 모드 `S2_Overload`의 `MultiRangedAttack`(`_additionalTimes` 3): 발 사이 `_triggerDelta` 0.1초 × 그 휘두름의 배율(`attackTiming().scale`), 발마다 대상을 다시 고르고(`_selectTargetTiming` 1), 고른 자리에 `_delayToStart` 0.1초 뒤 닿는다(`_followTarget` 0). 기절이면 남은 발이 사라진다. 시험 `test/local-patch-diy-wisdel.test.js`.
  - 위셔델: 여진·잔영 폭발(재능1), 혼령의 그림자 소환과 근처 위장(재능2), S2 과부하(지속시간 후반부), S3 그림자 2개 추가(최대 3).
    S2 과부하 근거(2026-10-10, 그 전엔 [추정]): 스킬 프리팹 `skchr_wisdel_2`가 `_isOverloadSkill` 1이고, 공식 클라 `BasicSkill.get_overloadRatio`
가 그런 스킬에 0.5 → `OverloadIfNecessary`가 진행도가 0.5를 넘으면 과부하(ON_OVERLOAD → 버프 `wisdel_s_2[overload_start]`,
    `mode 2`) — 25초 중 12.5초부터 끝까지(`op-wisdel.js overload`). 진행도(2026-10-31 공식 클라에서 확인): `get_remainingOverloadProgress` =
    `get_remainingProgress` ÷ 0.5(0–1로 자름, 남은 진행도가 0.5보다 크면 0)이고, 남은 진행도 = 1 − 능력의 `cooldownProgress`(스킬에 `SkillProgressHooker`도
    SP 비율 표시도 없을 때) → 남은 진행도가 절반 이하일 때, 곧 시전의 뒤 절반(시뮬과 같음).
    S2 수정(2026-10-06): 과부하 본탄의 `attack@atk_scale_ol`(0.7)이 적용되지 않았다(사키코 S2와 같은 원인: `beforeAttack`의 `ctx.profile`
    교체를 엔진이 다시 읽지 않음). 과부하 동안 위셔델 자신의 `unit.profile` 복사본에 `atkScale`을 넣고 끝나면 되돌린다.
  - 사키코: 음표 수만큼 방어·저항 무시, Fever(450, 20초, 스킬 재시전·S2 공격마다 음표 둘·S3 퇴각 안 함), S2는 한 번 켜면 오르간 고정.
    **사키코 S2** (2027-01-01, 공식 클라에서 확인 — 스킬 프리팹 `skchr_oblvns_2`, 버프 템플릿 `oblvns_s_2[switch]`, PRTS S2 备注; 관리자 결정
    2027-01-01, 2026-10-29의 보류를 거둠): 지속 시간 없는 토글(`ToggleSkillWithEndAnimation`)이다.
    - 배치마다 피아노로 시작하고(`ToggleSkill.OnInit`), 자동 조작은 배치마다 **한 번만** 켠다: `ToggleSkill.DoCast`가 시전마다 `toggled`를 뒤집고
      `AutoChessBattleTrigger._CheckToggleSkill`이 켜진 토글을 거절한다 → 퇴장할 때까지 오르간. 퇴각 뒤 재배치·기습 착지·새 전투는 새
      캐릭터라 피아노부터 다시 한 번(전에는 재배치해도 음색이 남고 피아노의 공격력 증가 버프가 빠졌다).
    - 켠 뒤에도 SP는 다시 차서 가득 찬 채 남는다: 스킬 능력이 시전하지 않고 붙기만 하는 `PassiveBuffAbility`라 `isAffecting`이 거짓이다. 그래서 키트는
      엔진의 토글 종류 `switch`이고(`sim.md` 「토글 스킬」), 두 음색은 키트가 스스로 바꾼다(`ownModes`).
    - 남의 버프가 시키는 시전(토스카 S2의 `TriggerSkill` → `Character.RemoteTrigSkill`)은 토글을 묻지 않아 피아노로 되돌리고, 그다음 자동 조작이 다시 켠다.
    - Fever 게이지가 가득 찼을 때의 시전은 Fever만 켜고 음색을 바꾸지 않는다(PRTS 「触发技能将仅触发Fever，不进行技能形态切换」). 토글은 켜진
      것으로 남으므로 Fever 뒤에도 피아노 그대로다. Fever 중에는 켤 수 없다(`oblvns_s_2[fever_eff]` SKILL_NOT_ACTIVATABLE).
    - S2를 들면 LOR-Y 2단계 이상의 「스킬 지속 중 원거리 공격력 감소 없음」이 늘 적용된다(PRTS 「强化后的第一天赋始终将自身视为技能期间」; 전에는 S2에서 한 번도 적용되지 않음).
    - 재발 방지: `test/local-patch-diy-oblvns.test.js` 「S2 满月的舞会」 둘.
    재능(2026-10-06, 나무위키 4.6 평가·PRTS 비고): 재능1 「지속 공격」 — 사거리에 적이 없어도 공격 간격마다 공격한다(공격 회복 SP +1,
    음표 1개). 그 공격은 공격 묶음의 `RangedAlways` 차례이고 클립이 없어 음표는 공격 간격 끝에 나간다(2026-12-13, `sim.md` 「스킬 범위 발동」 rangeId 없는 갈래). 그 음표는 근처에 온 적을 쫓아가 발사 때 공격력으로 맞힌다(아래 음표 시뮬레이션). 정면 1칸의 통행 유형이 「없음」이면 쏘지
    않는다. 음표 수: 공격 1개(S2 Fever는 0.2초 뒤 하나 더), S1 시전 8개, S3 공격 4개(피아노 2 + 오르간 2) — 살아 있는 음표 수. 모듈 LOR-Y 2단계
    이상(VI단계 정예)은 「스킬 지속 중 원거리 공격력 감소 없음」. 재능2: Fever는 적에게 준 피해만 센다. 공격 속도 +는 현재 공격 범위(S3
    확대 범위 포함) 안의 오퍼레이터, **자신 포함**(이전: 재능 범위 고정, 자신 제외). 값은 데이터: 모든 단계 정예2 기준 방어 3%·저항 2%·최대
    10, Fever +3, 공격 속도 +12. VI단계 정예(모듈 3단계)는 방어 5%·저항 2.5%·최대 12.
    S2 수정(2026-10-06): 오르간 마법 피해·Fever 2연타가 실제로는 적용되지 않았다(`ai.js performAttack`이 `beforeAttack`의 `ctx.profile`
    교체를 다시 읽지 않음). 엔진은 그대로 두고 kit이 사키코 자신의 `unit.profile` 복사본(`dmgType`)을 음색에 맞춰 바꾼다(Fever 2연타는 2026-12-04부터 둘째 음표, 아래).
    음표 시뮬레이션(2026-10-06, `op-oblvns.js NOTE`·`noteStep`): 음표 하나하나를 키트가 날린다. 일반 공격은 엔진 투사체를 쏜 직후(`attack` 훅)
    투사체 목록에서 빼서 음표로 날리고, 도착하면 그 투사체의 `onHit`(엔진 `resolveHit`: 피해 유형·원거리 감소·attackId)을 부른다
    — 피해가 음표가 닿을 때 들어간다(이전: 엔진 화살 14칸/초). S1 8개·S3 오르간 2개·지속 공격 음표는 키트 음표(캐시한 공격력).
    값은 EN 클라이언트 `battle/prefabs/[uc]projectiles.ab`의 `projectile_chr_oblvns*`(이동 컴포넌트 + 컨트롤러)와 charpack
    `char_4182_oblvns.ab`의 `_projectileKey` — 자유 비행(칸/초) → 최소 자유 시간(초) → 추적(칸/초 · 회전/초), 대상 탐색 주기·반경:
    | 프리팹 | 쓰는 곳 | 자유 | 전환 | 추적·회전 | 탐색 |
    |---|---|---|---|---|---|
    | `projectile_chr_oblvns` | 대상이 있는 일반 공격 | 직선 2.0 | 0.1 | 2.0 · 5 | 0.4 · 1.0 |
    | `_talent` | 지속 공격(스킬 없음) | 사인 1.3(진폭 0.3) | 0.1 | 2.0 · 7 | 0.4 · 1.0 |
    | `_s1_1…8` | S1 | 직선 1.7, 방향 ±angle·(2·(2i+1)/16 − 1) | 0.6 | 2.2 · 5 | 0.2 · 1.0 |
    | `_s2`·`_s2_t` | S2 피아노 | 사인 1.9(0.4) | 0.4 | 3.5 · 15, 맞힌 뒤 3.0으로 0.5초 | 0.2 · 0.8 |
    | `_s2_slow`·`_s2_slow_t` | S2 오르간 | 사인 0.7(0.15) | 0.4 | 1.0 · 2.5 | 0.4 · 1.0 |
    | `_s3_phy`·`_s3_mag` | S3 피아노·오르간 | 사인 0.8(0.5) | 0.8 | 1.3 · 7.5 | 0.4 · 1.0 |
    (지속 공격 = charpack `RangedAlways`: 스킬 없음 `_talent`, S2 `_s2_t`·`_s2_slow_t`, S3 `_s3_phy`·`_s3_mag`. 탐색 반경은 PRTS 跟踪范围半径,
    회전은 PRTS 「转向速度7/30每帧」 = 30fps에서 7/초. 추적 속도는 고정이다: 공식 클라 `AdvancedMovement.OnTick`은 `_useDynamicSpeed`일
    때만 `_deltaSpeedPerSec`·`_finalSpeed`로 가속하는데 음표의 추적 이동(`ToTraceTarget`)은 모두 `_useDynamicSpeed` 0 — 프리팹의 0.4·4.0은 쓰이지
    않는 값, 2026-10-10 확인.)
    **음표의 출발·추적** (2027-01-01 공식 클라에서 확인: `AdvancedMovement.OnTick`·`DoCheckReachedInternal`, `BasicMovement.SmoothLerpDirection`·
    `_InitDirectionByStart`, `MovementSwitchControllerOblvns`·`MovementSwitchController.SwitchMovementIndex`, 음표 프리팹의 이동·컨트롤러 필드):
    - 총구에서 나와 대상의 명중점(`Entity.hitMountPoint`)으로 간다(전: 유닛 자리 → 적의 뿌리). `_mountPointType`은 기본·지속 공격·S1이 SPECIAL_3, S2·S3가
      MUZZLE인데 두 본은 그녀의 모든 클립에서 같은 한 점에 멈춰 있어 키트는 기본 모드의 `from` 하나를 읽는다(`sim.md` 「투사체의 출발·도착 점」).
    - 추적 방향은 틱마다 지금 방향 + (대상 쪽 단위벡터 − 지금 방향) × 회전 × dt이고 **길이를 1로 되돌리지 않는다** — 꺾는 동안 느려져 늘 대상에 닿는다
      (전: 1로 되돌려 회전 반경 안의 대상 둘레를 돌았음; S1 음표의 착탄이 평균 2.7초에서 1.3초로). `_skipSmoothLerpDirection`이 없는 S2·S3 음표는
      한 틱에 직각을 넘게 꺾이면 그 변화를 × dt로 줄인다(`NOTE.ease`).
    - 추적 이동은 자유 비행의 방향을 물려받지 않고 태어날 때 정한 제 방향으로 시작한다: 사키코 → 대상을 자유 비행과 같은 호 각만큼 돌린 것(`_useSourceToTarget…ArcAngle…`),
      S3는 총구 → 대상 그대로. 대상 없는 음표는 사거리의 칸 하나 쪽 [추정·미조사: 칸을 고르게 뽑음 — `RangedAlways`의 칸 선택자를 안 읽음].
    - 컨트롤러는 태어난 틱과 그 뒤 `_tickTime`마다만 일한다: 대상 찾기, 자유 → 추적(`_switchToTracingTime`이 지났을 때), 대상을 잃었을 때의 추적 → 자유.
      그래서 전환 0.1초인 기본·지속 공격 음표도 0.4초 뒤에 추적한다(전: 0.1초). 대상을 잃으면 다음 차례까지 그 마지막 자리로 날고, 먼저 닿으면 맞히지 않고 끝난다
      [추정·미조사: 닿은 뒤 명중 행동을 안 읽음]. 자유 비행으로 돌아갈 때는 추적 방향을 길이째 물려받는다(사인 이동은 방향만 [추정·미조사]).
    - S1의 자유 비행은 `_useDynamicSpeed` 1이라 1.7에서 초당 0.04씩 2.0까지 빨라진다.
    - 피아노 음표도 명중점 0.1 안에 닿아야 맞힌다(전: 0.8 안에서) — 0.8 충돌체는 닿은 뒤에만 돌고 `_waitFirstPeriod`가 없어 닿은 그 틱에 친다.
    재발 방지: `test/local-patch-diy-oblvns.test.js` 「丰川祥子 notes: where they leave and what they trace」.
    규칙: 자유 비행 방향은 사키코 방향 ±20°(PRTS 「自身朝向左20°至右20°范围内，随机一个角度」; 2026-10-10 공식 클라로 확인 —
    `BasicMovement._InitDirectionByStart`, `_useSourceDirection` + `_useSourceDirectionRandomArcAngleStart`: 전투 난수 `Range(−angle, +angle)`,
    angle = 블랙보드 `angle` = 재능1 `attack@angle` 20. 일반·재능 음표는 확인, S2·S3 음표는 같은 플래그이고 스킬 블랙보드에 `angle`이 없어 재능 값을
    쓴다 — 공격 능력이 쏜 투사체의 블랙보드에 `attack@` 키가 접두사 없이 들어간다: 피아노 음표의 `MovementSwitchControllerOblvns.Init`이
    `projectile.blackboard`에서 `"passby_delay"`(S2 `attack@passby_delay` 0.5)를 읽는다, 2026-10-10 [추론: 합치는 함수 자체는 안 읽음]). **S1 부채꼴** (2026-10-10, 관리자 결정 「공식이랑 동일하게」): 같은 메서드의
    `_useSourceDirectionArcAngleWithRatio` — a = angle × (2·ratio − 1), ratio = `_sourceDirectionArcAngleRatio` (2i+1)/16, angle = S1 블랙보드
    `angle` 15 → 정면 ±13.125°(3.75° 간격, 30° 부채꼴) 8개. 그 전엔 비율을 360°에 곱해 한 바퀴로 뿌렸다 [추정이었음]. **1번 음표(가장 센 1.0배)는
    보는 방향의 왼쪽(반시계)** (관리자 결정 2026-10-11 「공식 부호」): 공식 클라 `LitePhysicsUtil.Rotate` = `Quaternion.AngleAxis(a, up)
    · dir`, 축 `up` (0,0,−1) — 축이 −z면 +a가 시계 방향이라 1번(a = −13.125°)은 반시계, 8번(+13.125°)이 시계 쪽. 오른쪽을 보면 1번이 화면 위쪽,
    한 간격마다 아래로. 그 전(2026-10-10 ~ 10-11)엔 거울상(1번이 시계 쪽). **[추정·화면]**: 이 부호는 전투 월드 좌표가 x = 열, y = 행(화면 위), 높이 = −z라는
    전제에서만 맞다 — 그 전제는 화면으로 확인 안 함(관리자는 S1을 거의 안 쓰고 이 가정을 받아들임, 2026-10-11). ±20° 무작위는 대칭이라 영향 없음.
    `op-oblvns.js` S1 `deg` 부호. 테스트 `test/local-patch-diy.test.js` 「丰川祥子 S1」, 실제 경기 경로 `test/local-patch-diy-oblvns.test.js`
    「丰川祥子 S1 through the real match path」(오른쪽을 볼 때 1번 +13.125° … 8번 −13.125°).
    **S1 음표 간격·대상** (2026-12-06 공식 클라에서 확인, 스킬 프리팹 `skchr_oblvns_1` = `AbilitySelectableGroup`): 시전이 시작될 때 사거리에 적이 있으면
    `RangedMulti`(`_additionalTimes` 7 → 시전 8번), 없으면 `RangedAlways`(무작위 칸)를 고른다. 시전 사이는 `_triggerDelta` × m_animScale — `RangedMulti` 0.1,
    `RangedAlways` 0.04 — 이고, 둘 다 `Skill_1` 클립(`_maxAnimScale` 1.2)이라 m_animScale = 공격 간격 ÷ 클립 길이를 [0.1, 1.2]로 자른 값(시전 클립 배율과 같음).
    `RangedMulti`는 시전마다 대상을 다시 고르고(`_selectTargetTiming` 1 BEFORE_SPELL_START) 선택자가 일반 공격과 같은 HATRED_DES·`_maxNum` 1이라 8개가
    모두 그때 그녀의 공격 대상 한 명을 쫓는다. 2026-12-06 전엔 0.06초 고정 간격에 음표마다 사거리의 적을 돌아가며 골랐다(근거 없음). `op-oblvns.js S1_GAP`.
    시험 `test/local-patch-diy.test.js` 「S1 新月的苏醒」. 공격 대상이 있으면 그 적을, 없으면 음표 반경 안에서 음표에
    가장 가까운 선택 가능한 적을 주기마다 찾는다(PRTS 「选择自身一定范围内距离音符自身最近的可选目标」). 최소 자유 시간이 지나고 대상이 있으면
    추적, 대상이 사라지면 현재 방향으로 다시 자유 비행(PRTS 「以当前运动方向重新进入至【自由移动】状态」). 사키코의 공격 범위 밖에서 대상 없이
    연속 `delay`(재능 bb 1초, 클라이언트 `passby_delay` 1.0)초 있으면 사라진다(PRTS 「音符位于自身攻击范围外时，若连续1s以上不存在跟踪目标则消失」)
    — 사거리 끝에서 바로 사라지지 않고 지나서 1초 더 난다(관리자 결정). 사키코가 퇴장하면 추적 중이 아닌 음표는 사라진다(PRTS
    「自身退场时，清除所有不处于【跟踪移动】状态的音符」, charpack `ProjectileElimate` `_keepAliveIfContainsTraceTarget`). 음표 수 = 살아 있는
    음표(클라이언트: 투사체 생성 이벤트에서 `oblvns_t_1[cnt]` +1, 도착·소멸 이벤트에서 −1; `oblvns_t_1`이 cnt × 비율을 max_cnt까지).
    시간 수명은 두지 않는다: 프리팹 `_lifeTime` 10은 `_lifeTimeType` 2 = 클라 enum `LifeType` INFINITY(IMMEDIATELY 0, LIMITED 1, INFINITY 2,
    CUSTOM 3 — 2026-10-10 확인; 그 전엔 `_lifeTime` 0인 같은 유형 투사체 57개로 [추론]). `NOTE_SAFETY`(60초)는 끝없이 쫓는 음표를 막는 시뮬레이션 안전장치일 뿐.
    엔진에서 넘겨받은 일반 공격 음표도 **쏠 때의** 공격력·공격 배율로 맞힌다(2026-10-11; 그 전엔 [추정]으로 도착 때 값): charpack
    `char_4182_oblvns.ab`의 공격 능력 24개(Default `Combat`·`RangedMulti`·`RangedAlways`, S2·S3의 공격들) 모두 `RangedAttack._useCachedAtkOnly` 1 —
    `BattleFormula.CalculateCachedAtkDamageFromProjectile`이 투사체의 캐시 공격력으로 피해를 낸다(PRTS 「所有音符强制使用缓存攻击力与攻击倍率」과 같음).
    키트가 엔진 투사체를 넘겨받을 때 `projectile.cachedAtk`(공격력·攻击倍率 배수)를 적고 엔진 `resolveHit`이 그 값을 쓴다. 트레잇의 원거리 감소(80%)와
    LOR-Y의 「스킬 중 감소 없음」은 지금처럼 도착 때 판정 [추론: 공식은 감소도 캐시에 들어갈 수 있음]. 테스트 `test/local-patch-diy-oblvns.test.js`
    (버프 없이·쏜 직후 공격력 2배 두 판의 같은 음표 피해가 같음, 실제 매치 경로 포함). S2 피아노의 관통은
    그림만(피해는 1명: `_maxHitNum` 1). 사인 비행은 그림만, 시뮬레이션은 직선.
    **S3 음표 수·간격** (2026-12-06 공식 클라에서 확인, charpack 모드 `S3`): 피아노는 `Attack/RangedMulti`(`MultiRangedAttack`, `_additionalTimes` 1,
    `_triggerDelta` 0.1, `_maxAnimScale` 1)의 시전 둘 — 공격마다 **따로 나는 음표 둘**(1타씩, 둘째는 m_animScale × 0.1초 뒤, 첫 시전의 대상
    = 저항이 가장 높은 적(MAGIC_RESIST_DES)을 그대로 쫓음(`_selectTargetTiming` 0; 그 적이 사라졌으면 자유 비행), 그때 공격력 캐시). 지속 공격
    `Attack/RangedAlways`는 클립이 없어 m_animScale 1, 둘째가 0.2초 뒤. 오르간 음표 둘은 `GeneralAbilities/ExtraAttackMagic`(`RangedMulti`: 방어가 가장 높은
    적(DEF_DES), 없으면 `RangedAlways`: 무작위 칸; `_additionalTimes` 1·`_triggerDelta` 0.05, 클립 없음 → 0.05초 간격)이고, 그것을 부르는 것은
    `oblvns_s_3[trigger_ability_ranged]`의 ON_BUFF_FINISH `TriggerAbility`(`_checkCanUseAblityFlag`: 행동할 수 없으면 없음)다. 두 공격 능력의
    `BuffToOwnerDuringAbility`(`_startEvent` 4 ON_SPELL_ON, `_endEvent` 3 ON_CAST_END)는 `m_buffAdded`로 **한 시전에 한 번만** 그 버프를 붙이므로
    공격마다 오르간 시전은 하나(음표 둘)다. `RangedMulti` 쪽 버프는 수명 유형이 IMMEDIATELY라(`Buff.FetchDuration` → `Misc.GetLifeValue` 0) 첫 버프
    틱에 끝나 첫 피아노 시전과 함께, `RangedAlways` 쪽은 LIMITED 0.1초라 첫 시전 0.1초 뒤(시전이 먼저 끝나면 그때) 오르간이 나간다
    **[추론: 능력 블랙보드에 `duration` 키가 없다고 봄 — S3 블랙보드에 없음 — 있으면 그 값이 수명]**. `ExtraAttackMagic`의 `_cooldown` 0.1은 공격마다
    한 번이라 막는 일이 없다. **[추정·엔진: IMMEDIATELY 버프가 시전과 같은 틱에 끝나는지 다음 프레임인지는 안 읽음, 같은 틱으로 둠]**.
    2026-12-06 전엔 피아노 한 음표가 2타(`w: 2`)였고 오르간은 공격 0.1·0.2초 뒤였다. `op-oblvns.js S3_GAP`. 시험 `test/local-patch-diy.test.js`
    「S3 残月的余响」·「持续攻击 under S3」.
    **S2 Fever의 둘째 음표** (2026-12-04 공식 클라에서 확인, charpack 모드 `S2_Fever`·`S2_Fever_Mag`): 두 모드의 공격 능력 셋(`Combat`·`Attack/RangedMulti`
    `MultiRangedAttack`, `Attack/RangedAlways` `MultiProjectileToTileAbility`)이 모두 `_additionalTimes` 1·`_triggerDelta` 0.2다 — 공격마다 둘째 시전이
    m_animScale × 0.2초 뒤(`OnWaitForTriggerDelta`, `_waitAttackEventForAllAttacks` 꺼짐) **따로 나는 음표 하나**(1타, 그때 공격력을 캐시)를 쏘고, 그 시전은
    대상을 다시 고른다(주인 위치 선택자, `_allowNoTarget`·`_emitToInputPosWhenTargetIsInvalid`: 없으면 자유 비행으로 찾음). 그녀가 행동할 수 없거나 떠났으면
    둘째는 없다. 2026-12-04 전엔 한 음표가 2타(`w: 2`)였다. 두 모드의 `GeneralAbilities/ExtraAttack`(오르간 `_s2_slow`·`_s2_slow_t`)·`ExtraAttackMelee`는
    이 모드에서 아무것도 시전하지 않는다: 버프 템플릿의 `TriggerAbility`는 S3의 `ExtraAttackMagic`만 부르고(EN 전체·CN 규정 표), 사키코·Ave Mujica 다른
    멤버의 프리팹에도 그 이름을 부르는 컴포넌트가 없다 — 재능 2 `ComposedRangeTalent._attachedAbilityNames`는 그 능력들에 재능 범위를 붙일 뿐이다.
    지속 공격(RangedAlways)은 `_animKey`가 없어 `AbstractAnimatedAbility.UpdatePlaybackSpeed`가 클립을 찾지 못하고 m_animScale 1을 두므로 둘째는
    배율 없이 0.2초 뒤다(2026-12-06 공식 클라에서 확인; 그 전엔 추정으로 휘두름 배율을 곱함).
    `op-oblvns.js FEVER_GAP`. 시험 `test/local-patch-diy.test.js` 「S2 满月的舞会」(실제 경기 경로는 Fever 450에 닿지 않아 없음).
    도착 판정 거리는 모두 0.1이다. 피아노의 0.8은 닿은 뒤의 충돌체(PRTS 「激活0.8半径的碰撞」; 클라 `projectile_chr_oblvns_s2`·`_s2_t` 루트 `CircleCollider2D` m_Radius 0.8 + `_maxHitNum` 1,
    도착하면 `MovementSwitchControllerOblvns`가 3.0칸/s로 `passby_delay` 0.5초 미끄러진 뒤 멈춤 — 2026-10-10 확인. 클라 히트 검사는 0.1초 주기의
    `SelectorHitBehaviour`(2026-10-31 공식 클라에서 확인: 루트 컴포넌트의 필드가 그 클래스와 같음)이고 `_hitPasserby` 0이라 도착한 뒤에만 타이머가
    돈다 → 자유 비행 중에는 안 맞는다). **0.1** — 추적 이동 `AdvancedMovement.DoCheckReachedInternal`이 대상 위치
    0.1 안이면 도착(2026-10-10, 관리자 결정; 그 전 0.2, `projectiles.js REACH`). 화면: `fx.md`의 사키코 음표.
    음표 프리팹마다 있는 이동 `Emtpy`(속도 0.1 → 2.0)는 쓰이지 않는다(2026-10-31 공식 클라에서 확인): 이동 목록 0번(상태 NONE)이고,
    `MovementSwitchControllerOblvns.Init`이 곧바로 1번(추적 `ToTraceTarget`)이나 2번(자유 비행)으로 바꾸며, 대상을 잃으면 2번, 맞힌 뒤는 미끄러짐.
  - 아스카론: 사망 구금 중첩(이동 −18%/중첩, 현재 공격력 10%/초), S2 둔화·처치 시 확산, S3 범위 내 적 명중률 −30%(회피 시 회복).
  - 대미지 감사(2026-10-06): 범위 대상은 모두 선택 가능 규칙(`foesInRadius`/`enemiesInKeys`/`canTargetEnemy`: 미노출 은신·선택 불가 제외).
    고친 것: 첸 S2 첫 대상(`unitsInGrid`는 필터가 없음 → 은신 적을 벰; 은신 적만 있으면 선택 가능한 적이 올 때까지 대기), 아스카론 S2 처치 확산이
    한 번도 안 되던 버그(`rangeKeys`는 배열인데 `.has?.`로 검사), 바둑돌 S2/S3 폭발의 회피 불가(2026-12-28에 뺌 — 적이 회피함, `sim.md` 「적 투사체·공식 바인딩용 이벤트 필드」),
    S1 지속 피해 무출처(PRTS 「以无来源的形式施加给目标」).
- 소환물 모델(望 바둑돌·维什戴尔 혼령의 그림자): fexli 미러에 望 바둑돌은 아예 없고 혼령의 그림자는 스킨 변형만 있어 아바타 마름모로 보였다.
  EN 클라이언트 `PersistentData/Bundles/pkgrps/btl_pfb_tokens_*.ab`의 `<id>_SkeletonData`에서 기본 모델을 뽑는다 — 0.2.0부터 upstream
  `tools/local-extract/extract.py TOKEN_SPINES`(→ `public/assets/local/spine/token/<id>/`) + `node tools/fetch-assets.mjs --local-spines`
  (→ `tools/assets/local-token-spines.json`, `data/assets.json tokens[id].spineLocal`). 적 로컬 모델과 같은 방식이라 `assets/local`이 없으면 아바타로 돌아간다.
- 信标(비콘): 공식 「无法装备给自编干员」(KR 「선발 오퍼레이터는 장착 불가」, 일반·금색 둘 다 설명 마지막 줄). 선발 조각에 장착하면
  `BAD_TARGET`으로 거절하고 아이템은 손패에 남는다. 그 문장을 `tools/build-data.mjs`가 읽어 아이템에 `noDiy`를 쓰고(두 시즌 — 규정은
  효과 키가 `equip_tier_recr_gift`로 바뀌었다), 장착 관문 `player/items.js equip`, 클라이언트 `gameLogic/placement.js equipCheck`
  (「无法装备给自编干员」), AI 托管 `bot.js itemTarget`이 모두 키가 아니라 `noDiy`를 읽는다(upstream `ae8ed5eb` 이식 —
  전에는 서버만 키 별칭으로 거절하고 클라 표시·봇은 기본 시즌 키만 알았다). AI 托管의 아이템 판단은 다른 시즌이 이름만
  바꾼 키를 기본 시즌 키로 읽는다(`items/aliases.js canonicalBuffKey`, upstream `efee57c7`). 처음 선발 구현(`shared/diy.js diyEquipRefused`)에 있던 거절이 0.2.0 upstream 틀로 옮길 때 빠졌고,
  upstream 0.2.0은 「선발 조각은 팀원에게 보내지 않음 [ASSUMED]」만 있어 선발 오퍼레이터가 파괴되고 2명 중 1명 특수 갱신이 열렸다
  (2026-10-22 수정, 테스트 `feedback3-gift.test.js`·`gameLogic.test.js`·`feedback5-we2-bot-diy.test.js`). [실제 판 이상 없음 2026-10-28]
  재발 방지: 원인 제거 — build-data가 문장을 읽어 `noDiy`
- 모듈: 공식 甄选 칸에는 기본 모듈이 없어(게임에서 직접 장착) 처음엔 미장착이었다. 2026-10-05부터 후보의 첫 모듈(`uniequip_002`, X 타입)을
  기본으로 장착한다(상점 `defaultUniEquipId`). 오퍼레이터 구성 화면에서 「없음」을 고를 수 있다.
- 한국어: `public/i18n/ko/diy.json` — KR 서버에 있는 오퍼레이터는 KR 공식 테이블(ArknightsAssets `kr/`, 2026-11-01부터 수동 사전보다 먼저: 왕·첸 더
  던스트릭·켈시 에스페란타·토가와 사키코도 이날 KR 출시분으로 바뀜), 아직 CN에만 있는 오퍼레이터는 `tools/i18n/diy-ko-manual.json` 수동 번역
  (`docs/I18N.md` 「CN-only texts in Korean」; 관리자 결정 2026-11-01). 옛 원칙 「나무위키 표기」는 KR 출시 오퍼레이터의 공식 표기를 옮긴 것이었다.
  `tools/i18n/build-ko-diy.mjs`가 `backups.json` 빌더(`build-data.mjs` `buildBackups`)를 한국어 테이블로 한 번 더 돌려(잠재 1–6 모두) 같은 경로의
  문자열을 짝짓는다. 0.2.0 병합으로 옛 빌더(`build-diy.mjs`)가 없어져 멈춰 있던 것을 2026-10-09 이렇게 고쳤다. 사전에 없는 문자열은
  `KO_DIY_TRACE=1`로 확인하고, 다시 만든 뒤에는 `build-ko-pack.mjs`로 팩을 다시 빌드한다(커밋된 사전을 읽는다).

### 처음 5명 키트에서 고친 버그 (2026-10-06)
코드 리뷰에서 나온 9개를 공식 자료와 대조해 고쳤다. 각 항목은 회귀 테스트가 고치기 전 코드에서 실패하는 것을 확인했다.
- 望: S3 자동 배치(`drop`)가 재배치를 기다리는 돌을 세지 않아, 그 돌이 돌아올 때 배치 한도(tokens.js)가 정비 돌을 영구 퇴장시켰다(시드 4개 모두 2~3개).
  → 기다리는 돌도 자리를 차지(`autoDeploy`와 같음), `redeployUsed`는 한도가 차 있으면 기다린다. (2026-10-11: `drop`·`autoDeploy` 자체를 뺐다 — 위 「손패 돌은 새 칸에 놓지 않는다」.)
- 望 S3 시작 넘침 跟子: PRTS 技能3 备注 「触发第一天赋时，按照有敌人的>没有敌人的；不可部署地块>可部署地面地块>可部署高台地块的优先级生成」대로
  적 칸 → 지형 등급 순(같으면 적 칸은 방어 지점 가까운 순, 빈 칸은 무작위). 이전엔 빈 칸이 등급 없이 무작위였다.
- 望 돌 피해: `battle.enemies`를 직접 돌던 S3 십자·S2 직선을 `Battle.enemiesInKeys`(canTargetEnemy) 칸 선택으로(체크리스트). 거대 적은 몸이 걸친 칸 기준.
- 丰川祥子: 지속 공격(적 없음)의 음표와 음표 개수가 스킬 적용 전 프로필(`unit.profile`)을 읽어 S3(「各自演奏2个…{attack@atk_scale}…音符」)가
  1.0배·1타·음표 1개였다 → `battle.effectiveProfile`.
- 丰川祥子 S2 음색·维什戴尔 S2 과부하: 프로필 교체가 0.2초 간격이라 경계에서 최대 0.2초 어긋났다 → 매 스텝(공격 전 단계), 祥子는 전환 즉시도.
  维什戴尔 4연발 판정은 적용된 프로필을 따른다.
- 화면: 祥子 음표 이펙트가 못 불러와지면 화살·맞는 이펙트로 돌아간다(이전엔 공격이 안 보임), 이벤트 배열은 바꾸지 않는다.
  陈 S3 `chen3Qi`에 `FX_KINDS` 항목(공식 이펙트를 못 쓸 때만 2D 파동), 공식 이펙트로 그릴 때는 2D 대체 생략.
  `test/render/boardart.test.js` 「sim fx coverage」 정규식이 숫자 든 이름(`chen3Qi`)을 놓쳐 고침.
- 확인: 실제 대전 경로(정비 배치 → `buildBattleSpec` → `createBattleFromSpec`)로 祥子 S3·陈 S3 전투를
  기록해 렌더 데모(headless Chromium, 로컬 서버)에서 재생: 콘솔 오류 0, 음표·검기 공식 이펙트 표시.

### 새 선발 오퍼레이터 키트 체크리스트 (2026-10-06)
선발 키트는 전부 로컬 코드라 원본 테스트가 잡아 주지 않는다. 처음 5명에서 실제로 난 버그를 정리했다. 키트를 추가하거나 고칠 때 하나씩 확인한다.

**시전 시점**
- 프리팹이 `_switchToState` 1이고 클립이 있는 즉발·충전 스킬의 효과는 `onStrike`에 둔다(공격 없는 스킬; `sim.md` 「즉발 스킬의 시전」, `test/sim/skill-strike.test.js`가 전수로 잡음). `_selectTargetTiming` 0이면 대상은 `onStart`에서 `skill.castPick`에 골라 둔다. 지속 스킬은 `castHolds`와 묶음 값(`castCarriesOn`·`modsAfterCast`·`durationAfterCast`)을 프리팹대로 본다.

**대상 선택**
- 범위 피해·범위 효과는 선택 가능한 적만 고른다: `battle.foesInRadius`, `battle.enemiesInKeys`, `canTargetEnemy`(targeting.js).
  PRTS 「AOE的判定是对攻击范围内的每个可以被选中的敌人进行判定」 — 미노출 은신(隐匿)·선택 불가는 빠진다.
  - 쓰면 안 되는 것: `battle.enemiesInRadius`(숨은 적만 뺌), `battle.unitsInGrid`(필터 없음), `battle.enemies`를 직접 돌며 피해 주기.
    `battle.enemies` 순회는 거리·칸 계산 같은 판단에만 쓴다.
  - 실제 사례: 첸 S3 검기·S2 첫 대상, 왕 바둑돌 발동·폭발이 은신 적을 때렸다.
- 범위 칸 판정은 둘로 나뉜다(관리자 결정 2026-10-17, `sim.md` 「적 충돌 반경 0.1 — 평타·스킬 공격 범위」): 공격 범위·스킬이 치거나 고르는 범위는
  적의 0.1 충돌 원(`battle.enemiesInKeys`·`unitsInGrid`·`bodyInRange`), 스킬 자동 발동의 rangeId 칸·칸 규칙(지형·장판·함정·「所在格」)은 위치의 칸
  (`battle.enemiesOnTiles`·`anyEnemyOnTiles`·`bodyInKeys`·`bodyOnTile`). 키트가 자기 발동 조건을 rangeId 칸으로 직접 볼 때도 칸 쪽.
- 이미 걸린 디버프의 틱 피해는 `ignoreSelect`(선택 규칙을 다시 보지 않음).
- 기본 전략의 rangeId 상자(데이터 `DEFAULT` + `customRangeGrid`, 관리자 결정 2026-10-11)는 **선택 가능한** 적만 센다(클라
  `m_findEnemyTargetOptions`, 지상·공중) — 범위에 은신 적만 있으면 켜지지 않는다(첸 S2: 선택 가능한 적이 올 때까지 대기). 엔진 규칙
  `SKILL_RANGE`(지금 데이터에서는 余 S2 예외만)는 선택 가능 여부를 무시하고 켜진다.

**피해 설정** (`battle.dealDamage` 옵션 — 공식 계산은 `damage.js`가 한다. 방어·저항·배율을 키트에서 직접 계산하지 않는다)
- `type`(phys/arts/true), `isSkill`, `isAttack`, `isSplash`, `tags`를 비슷한 원본 키트(tier*.js, professions.js)와 맞춘다.
- 회피 여부(`canDodge`)는 적지 않는다: 물리·마법 피해는 함정·폭발·지속 피해도 회피할 수 있다. 공식 노드가 회피를 무시할 때만 그 노드를 적고 끈다(lint; `sim.md` 「적 투사체·공식 바인딩용 이벤트 필드」).
- 미리 계산해 거는 지속 피해는 `sourceless: true`(PRTS 「以无来源的形式施加」 같은 문구가 있을 때).
- 고정 저항 무시는 피해 정보의 `resIgnoreFlat`, 피해 증가는 배율로. 피해 출처(공격자)가 누구인지 PRTS 비고로 확인한다(예: 바둑돌 폭발은 돌,
  跟子는 망).

**소리** (2026-11-04, 소리 오류 원인 정리 — `audio.md` 「공격 소리 신호」 「재발 방지」)
- 공격 묶음(`_abilityConfigs`)이 있으면 `link_sheet.py --id`의 「attack groups」로 자식의 조건을 읽고 `test/audio-cond-group-list.js`에 한 줄: 조건 없는 자식이 평소 소리, 조건 자식은 키트 `swing` 훅의 `c.signal`·`forceAttack`의 `signal`·키트 사건 중 하나로 낸다. 이름으로 넘겨짚지 않는다.
- 맞지 않는 피해는 `battle.loseHp`로(사건 7번째 칸 3, 착탄음 없음)·틱은 `dot` 태그로. 소리·이펙트가 다 필요 없으면 `silent`.
- 소리 시험은 `includes`만 보지 않고 횟수·안 나야 할 소리를 함께 본다. 스킬 시전에 소환물 등 조건이 필요하면 `test/helpers/audio-sweep.js` `NEEDS`에 넣는다(시전 안 되면 시험이 실패한다).
- 스킬 타격이 들어가는데 타격음이 안 나면 `test/audio-skill-silence.test.js`가 실패한다: 소리를 잇거나, 뱅크를 읽고 `test/audio-skill-silence-list.js`에 근거를 적는다(`audio.md` 「스킬 타격음 전수」). 평타 없는 스킬(`noAttack`)은 모드 소리가 돌지 않으니 망치·장판처럼 키트가 직접 내는 타격에 소리를 직접 잇는다.

**엔진 함정** (원본 엔진은 고치지 않고 키트에서 피한다)
- 키트 `install`은 배치 전에 돈다. 아직 살아 있지 않은 유닛에 건 버프는 `Battle.addBuff`가 버린다 → 영구 버프는 `persist: true, allowDead: true`.
- `unit.rangeKeys`는 배열이다. 포함 검사는 `unit.rangeKeySet`(없으면 `new Set(rangeKeys)`). `.has?.()`는 조용히 항상 실패한다(아스카론 S2).
- `SkillRuntime.end()`는 `onEnd` 전에 `ammoLeft`를 0으로 만든다 → 남은 탄약을 쓰려면 키트가 따로 기억한다(왕 S3).
- `beforeAttack`에서 `ctx.profile`을 새 객체로 바꿔도 `ai.js performAttack`은 다시 읽지 않는다 → 유닛 자신의 `unit.profile` 복사본을 바꾼다(사키코 S2).
- 엔진 투사체의 도착 시점·경로를 바꾸려면 엔진을 고치지 않고 `attack` 훅에서 방금 쏜 투사체(`battle.projectiles.list`, `source`·`age 0`)를
  빼서 키트가 날리고 도착 때 그 `onHit`을 부른다(사키코 음표).
- `fromTokens`로 만든 토큰은 소유자별 배치 한도(tokens.js)에 걸려 먼저 놓은 토큰을 퇴각시킨다. 한도에 들면 안 되는 것(투사체 성격)은 `fromTokens` 없이.
- 새 `battle.fx` 종류를 추가하면 `public/js/render/fx/kinds.js FX_KINDS`에 한 줄을 넣는다(테스트 "sim fx coverage").
- 스킬 자동 발동 규칙은 `tools/build-data.mjs resolveTrigger`가 정한다: 공식 표에 없으면 MANUAL + rangeId(공격 범위 변경 포함) →
  `DEFAULT` + `customRangeGrid`(그 상자 안의 적, 치유 스킬도 적), rangeId 없으면 `DEFAULT`(공격 중) — `sim.md` 「스킬 범위 발동」.
  공식 표의 행은 그대로 따른다(중장은 `TAKE_DAMAGE`; 2026-10-28 관리자 결정으로 예외 없음).

**화면·배치** (관리자 제보 2026-11-04, 제시카 더 리버레이티드에서 난 문제. 앞의 넷은 시험이 잡는다)
- 전투 중 `unit.dir`을 바꾸면 `tellDir(battle, unit)`을 부른다(`kits/shared/tier1.js`). `b.snap`에 방향이 없어 안 부르면 사거리만 돌고 모델·방향 원은 처음 방향에 남는다(`test/content/kit-facing.test.js`).
- 문구의 배치 제한(「只能部署…」·「只能放置于…」)은 주석이 아니라 규칙이다: 토큰 필드와 서버 `_legal`·클라 `gameLogic` 둘 다에 넣는다. 새 문구는 시험이 실패한다(같은 파일).
- 다른 오퍼레이터의 fx 사건을 빌려 쓰면 그 사람의 대체 그림이 나온다: `kitofficial.js`에 계획을 넣거나 `test/render/pick-event-list.js`에 무엇이 그리는지 적는다. 투사체 `_mainEffect`·`_effectsWhenStop`은 `fx-unplayed-local-list.js`의 `todo`로 두면 안 보이는 채 남으니 묶음 안에서 잇거나 관리자의 할 일 목록에 올린다.
- 조건이 붙은 자식 능력의 시전 이펙트는 공격마다 틀면 안 된다: `fxmap.js KIT_CAST` + 키트 순간(`test/render/cond-cast-fx.test.js`).
- golden·키트 시험은 소환물을 규칙대로 놓는다(`tools/golden.mjs`의 `ownerBeside`·`ownerRange`). 먼 칸에 놓으면 돌아서기·표식·오라·포탄을 아무 시험도 지나지 않는다.
- 화면 확인은 아레나에서 네 방향으로: 샌드백을 사거리 밖에 두고 모델·방향 원을 본 뒤, 앞에 두고 투사체를 본다(공격 때 몸을 돌리는 동작이 방향 전달 누락을 가린다). 비행 시각은 1배속에서 판단한다.

**동작 근거**
- 출처 순서: 공식 테이블(skill_table blackboard, character_table 재능, battle_equip_table 모듈) → PRTS 비고 → 나무위키 평가.
  PRTS·나무위키는 요약·기계 번역이 틀릴 수 있다(사키코 공격 속도 「자신 제외」 오독). 원문 문장을 인용한다.
- 수치는 단계별 레코드(`data/backups.json` `diy`의 폼)의 레벨 값을 그대로 쓴다. 만렙 값(나무위키)을 박지 않는다.
- 자료에 없는 종료·정지 조건을 만들지 않는다(왕 S3 「놓을 칸 없으면 종료」 → 일찍 끝나는 버그). 추정은 코드와 이 문서에 [추정]으로 남긴다.
- 위수협약에 없는 원작 조작(수동 배치, 수동 스킬 종료)을 옮길 때는 대체 규칙을 [추정]으로 적는다.

**한국어 문구**
- KR 서버에 없는 오퍼레이터의 이름·스킬·재능·특성은 `tools/i18n/diy-ko-manual.json`에 KR 서버 문체로 옮긴다(관리자 결정 2026-11-01) — 방법과
  자주 쓰는 표현은 `docs/I18N.md` 「CN-only texts in Korean」, 대조는 `node tools/i18n/kr-style.mjs <중국어 표현>`. 그 뒤 `build-ko-diy.mjs`·`build-ko-pack.mjs --offline`.

**소환물·표시**
- 토큰 모델은 미러에 없을 수 있다 → `tools/local-extract/extract.py TOKEN_SPINES`에 추가해 클라이언트에서 뽑고 `fetch-assets --local-spines`로 매니페스트에 싣는다.
- HP·SP 바는 손으로 적지 않는다 — 프리팹 `_alwaysHideHp`·`_alwaysHideSp`가 데이터 `hideHp`·`hideSp`로, HP가 가득일 때도 보이는지가 `showHp`로 온다(`docs/rules/ui.md` 「전투 화면 UI」 ①; `tools/local-extract/attack_timing.py --id <token>`, `docs/rules/render.md` 「규정 새 적 모델」). 방향 없이 놓는 소환물은 손으로 적지 않는다 — 프리팹 값이 데이터 `noDir`로 온다(`tools/local-extract/build_direction.py --id <token>`, `docs/rules/ui.md` 「방향 없이 놓는 유닛」).
- 공식 이펙트: 오퍼레이터 번들은 `fx_extract.py --bundle <key>`, 소환물 이펙트는 공용 팩에서 `--pack pkgrps/btl_pfb_fx_token_N.ab --match`.
  게임 이벤트 연결은 `fxgame.js`(왕 `stoneFx` 참고).

**연출 대조** (2026-10-12, 안젤리나 더 멜로우 위시 S2 — 아래 「S2 활공 모션」)
판정 규칙은 테이블·PRTS로 맞춰도 연출은 클라 프리팹에만 있다. 렌더가 스킬마다 begin/loop/end/idle 한 벌만 알아 `Skill_2_Takeoff_*`를 한 번도
틀지 않았고, 몸이 투사체에 실려 가는 것(`_restoreOnEnd`)과 높이 변화(ModifyGraphicHolderHeight)도 빠졌다. 키트를 넣거나 고칠 때 아래를 하나씩 본다.
**선발만이 아니다**(관리자 결정 2026-10-12): 상점 기물·예비 오퍼레이터의 키트·모델·클립을 고칠 때, 그 오퍼레이터의 모션 제보를 볼 때도 같은 항목을 본다.
클립 누락은 모든 오퍼레이터를 테스트가 전수로 잡는다(`render.md` 「Spine 클립 커버리지」).
- **Spine 클립 전수 대조**: `node --test test/render/clip-coverage.test.js`가 `data/assets.json` 모든 오퍼레이터의 앞·뒤 모델 클립을 렌더가 트는 클립
  (역할 `idle`·`deploy`·`die`·`attack`·`move`·`stun`·`run`·`skill`/`skills[i]` — `tools/assets/anim-roles.mjs` + `anim-overrides.mjs SKILL_CLIP_OVERRIDES`,
  `render/units.js FORMS`·`FORTRESS_CLIPS`)과 맞추고, 남는 클립은 `test/render/clip-coverage-list.js`에 상태(`render`/`none`/`todo`)가 있어야 통과한다.
  매니페스트의 `attackDown` 역할과 이름에 `Down`이 든 클립은 렌더가 **안 튼다**(전역 공백, 같은 절). 그 오퍼레이터의 `todo` 항목(`*_Move`, `*_Combat`,
  `*_Restart_*`, `*_Overload_*`, `*_A`/`*_B` 짝, `Start_2`, `Skill_n_Die` 등)은 하나씩 「공식에서 언제 트는지」를 찾아 연결하거나 근거를 붙여 `none`으로
  바꾼다(새로 생긴 클립은 테스트가 실패로 알려 줌). 찾는 곳: 스킬 프리팹(아래), charpack `char_<id>.ab`의 `_modes`(`Modes/<이름>/` 아래 능력의
  `_animKey`·`_endAnimKey`, 모드의 `_replaceAnimPairs` — `tools/local-extract/attack_timing.py`·`char_modes.py`가 읽는 자리), 버프 템플릿(아래).
  앞·뒤 모델 클립 목록이 다를 수 있으니 둘 다 본다.
- **스킬 프리팹**(`battle/prefabs/[uc]skills.ab` `skchr_<code>_<n>`, `skill_cast.py`가 같은 번들을 읽음)의 연출 필드: `_playSkillBeginAnim`·`_beginAnim`(시작
  클립과 그동안의 대기 — 첸 더 던스트릭 S3), `_switchToState`, 吟唱(ChantBeforeSkill 계열) `_animation`의 begin/loop/end와 `_afterEndAnim`·
  `_buffOnAfterEndAnim`·`_interruptProjectileOnEndAnim`, 클립 컴포넌트 `_default {beginAnim, loopAnim, endAnim}`, `switch_mode` 버프 → 그 모드의
  클립(`char_modes.py` `skillMode`, charpack `_replaceAnimPairs`). 기본값이 아닌 필드는 렌더가 그것을 하는지 하나씩 확인한다.
- **투사체**(`battle/prefabs/[uc]projectiles.ab`, 스킬 프리팹의 `_projectileKey`): follower 컴포넌트(`_follower`·`_policy`·`_restoreOnEnd`·
  `_faceToMoveDirection`)가 있으면 시전자의 **몸이 투사체에 실려 간다**. `_restoreOnEnd` 1 = 끝나면 원래 자리로(S2 활공), 0 = 도착한 자리에 남음(S3 비행).
  속도·도달 거리(`_speed`, `_distanceMax` Q32)·수명(`_lifeTimeType`)도 함께 읽는다.
- **버프 템플릿**(`config/buff_template_holder.ab`의 `_templates[]`, `SerializedState`가 `$type` JSON — `tools/local-extract/enemy_bindings.py
  read_buff_templates`가 읽는 방식; EN 전체 추출은 관리자 노트): 그 오퍼레이터 버프(`<code>_s_<n>[…]`, `<code>_t_<n>`)의 ModifyGraphicHolderHeight(그림
  높이·시간), SwitchMode(모드 → 클립), CreateEffect(이펙트 키) 노드. 노드가 거는 블랙보드 값(`height_duration` 등)은 skill_table에서 찾는다.
- **PRTS 备注의 연출 문구**: 「模型」「不改变所在地块」「中心坐标」 같은 말은 모델만 움직이고 판정은 그대로라는 뜻이다. 판정(칸·좌표·사거리)은 시뮬, 모델 위치·높이·
  클립은 렌더로 나눈다(시뮬이 칸을 옮기면 공식과 달라진다). 숨은 주석도 본다(S2 활공의 끝점 규칙이 거기 있었다).
- **소리 뱅크 전수 대조**(2026-11-01, 탈룰라 S3 簇火가 무음이던 원인): `node --test test/audio-bank-coverage.test.js`가 그 오퍼레이터의 공식 뱅크
  (이름에 코드네임이 단어로 든 `battle.` 뱅크 — 투사체·커스텀 트리거·버프 신호도 잡힌다)가 매니페스트에서 나는지 보고, 안 나는 것은
  `test/audio-bank-coverage-list.js`에 상태(`none`/`todo`)가 있어야 통과한다(`audio.md` 「선발 소리 뱅크 커버리지」). 새 오퍼레이터의 표를 옛 캐시에
  옮겨 넣었다면 그 표에 뱅크가 다 들어갔는지부터(옮길 때 빠진 뱅크는 이 시험에도 안 보인다).
- **어느 클라로 확인했는지**: EN 클라에 있는 클래스는 「언제 트는지」(어느 메서드가 그 필드를 읽는지)까지 확인한다. CN 전용 클래스(CN
  클라에서는 메서드를 볼 수 없음)는 필드만 읽고 해석을 [추정]으로 표시한다(이 문서의 근거 줄에 「CN 전용, 필드만」이라고 쓴다).
- **렌더 테스트**: 실제 매니페스트(`data/assets.json`)의 그 항목으로 `SpineActor`를 만들고 클립 순서(`setAnimation`/`addAnimation` 기록), 공격 클립 대기,
  스킬 끝 처리, 뷰 위치·높이를 고정한다(`test/render/aglna2-s2-glide.test.js` 형식, 가짜 PIXI `test/render/fakepixi.js`). 화면 확인(Windows Chrome 디버그
  아레나)은 관리자 노트의 열린 항목 목록에 한 줄로 남긴다.

**테스트** (`test/local-patch.test.js`)
- 범위 피해가 있는 스킬마다 은신 적(예: 隐形弩手)을 맞히지 않는 테스트.
- 함정 소환물은 공격 대상이 안 되는지, 정비 때 놓은 자리가 전투 시작 후에도 같은지.
- 탄약·지속 스킬은 종료 조건과 종료 후 반환값.

## 선발 추가 3명 (2026-10-11, 관리자 결정)
- 관리자 결정 2026-10-11: 선발에 凯尔希·思衡托(`char_1052_kalts2`, 6성 메딕 守望者), 克莱门莎(`char_4231_clemnt`, 6성 가드 本源近卫),
  予愿安洁莉娜(`char_1015_aglna2`, 6성 스페셜리스트 巡空者)를 넣는다(`shared/local-diy.js LOCAL_DIY_PICKS` 끝에 이 순서). 셋 다 한국 서버 출시 전이라
  한국어 이름·문구는 비공식 수동 번역이다(`tools/i18n/diy-ko-manual.json`; 켈시 에스페란타는 2026-11-01부터 KR 공식 테이블): 켈시 에스페란타 · 클레멘티아 · 안젤리나 더 멜로우 위시(글로벌 이격
  이름 규칙 「○○ 더 △△」을 따름), 소환물 전술 앵커 · 「이따 봐!」, 직군 守望者 = 파수꾼, 용어 缚地 = 지면 속박 · 对空庇护 = 대공 가호(KR 표에
  없는 용어. 나머지 용어는 KR `gamedata_const` 그대로: 이륙·정지·실드·공중 부양·무중력·이동·침식 손상·[바다 괴물]).
- 데이터: CN 표 그대로(`tools/build-data.mjs`, 克莱门莎는 2026-10-11 온라인 갱신 `c01e2531`부터 표에 있음). 셋 다 모듈 없음. 맹약: 凯尔希·思衡托 협방,
  克莱门莎 에기르, 予愿安洁莉娜 시라쿠사. 소환물: 战术锚点(S3, 손패 아님 — 아래), “一会儿见！”(S3가 처음 배치 칸에 두는 표식, 손패 아님).
- **전술 앵커(`token_10068_kalts2_mtship`)는 손패로 오지 않는다**(2026-12-11, 관리자 결정 2026-11-26으로 옛 편차를 걷음): 공식 위수 협의 표에서 이 소환물을 적은 곳은 규정 시즌
  `autoChessData.shopStateTokenDict` 하나이고 값은 `HIDDEN`(전투에만 있고 손패로 주지 않는 소환물 — 엑시아 더 뉴 커버넌트의 배달 좌표와 같음). 맹약 표는 그녀보다 오래돼 항목이 없다 → 다른 시즌 표의 값을 읽는다
  (`tools/build-data.mjs summonDisplayType`, 모피어스의 칼튼과 같은 길). 전에는 맹약에서만 손패 1개(「攻击范围外的远程位」)였고 규정 생성물은 이미 손패가 아니었다.
  - 그래서 대전에서 S3는 스탯·공격 간격·치료 대상 +1만 남는다: 「立刻获得战术锚点」로 얻은 앵커는 놓인 자리가 없어 나오지 않고, 그녀는 제자리에 있다. 운반 비행(아래 「S3 운반 이륙」)·앵커 배치 칸
    규칙(`ownerRangeOutside`·`rangedTilesOnly`)·그 이펙트와 소리는 코드에 남아 있지만 지금 두 시즌에서는 쓰이지 않는다(앵커를 손패로 주는 표가 오면 그대로 쓰임).
  - 재발 방지: 원인 제거 — 어느 시즌 표든 적은 소환물이 `UNLISTED_HAND_SUMMONS`에 있으면 `tools/build-data.mjs`가 멈춘다. 실제 대전 경로는 `test/match/feedback5-we2-placement.test.js`(세 스킬 모두 손패 0개).
- 키트: upstream `master`(0.2.4-dev `6bfc0827`)의 `op-kalts2.js`·`op-clemnt.js`·`op-aglna2.js`와 그 테스트를 가져왔다(앞의 둘은 하드 포크 때
  `1fc07616`에서 지운 것). 엔진 쪽(缚地, 起飞 범위 피해 제외, 战术锚点 배치 칸)은 우리에게 이미 있었다. 우리 규칙에 맞춘 것:
  - 자동 발동은 `sim.md` 「스킬 범위 발동」(관리자 결정 2026-10-11 확정) 그대로: 데이터 `DEFAULT` + 스킬 rangeId 상자 안의 **선택 가능한 적**.
    upstream 테스트의 `ACTIVE_RANGE` 단언은 `DEFAULT` + `triggerGrid`로 고쳤다. 凯尔希·思衡托 S2: upstream 키트의 `trigger: ACTIVE_RANGE` +
    `enemies`(upstream 주인 규칙 「치유 스킬은 범위 안 다친 아군」)를 뺐다 — 다친 아군만 있으면 켜지지 않는다(치유 스킬도 적을 센다).
    upstream도 #406 뒤로는 「적으로만 켜짐」을 테스트한다(`heal-triggers-023`). 克莱门莎 S2: upstream #467의 공중 적 추가 발동 범위(사거리 연장 포함
    `addTriggerRange`)는 받지 않았다 — 기본 전략 상자가 이미 공중 적을 세고, 연장은 더하지 않는다.
  - 받은 upstream 0.2.4-dev 수정: 克莱门莎 S2 확산 반경 1.1·공격력 100%(PRTS 2026-10-10).
  - 凯尔希·思衡托 특성 「Mon3tr(凯尔希의 소환물)는 禁疗를 무시하고 치료」: 키트에 그대로 있지만 이 서버에 凯尔希가 없어 쓰일 일이 없다(테스트는 키트 함수만 확인).
  - 소환·스킬 시전이 기본 전략 패스를 타서, 스킬 직전에 한 공격이 먼저 나올 수 있다 — upstream 테스트 중 「시전과 같은 틱의 공격」을 세던 두 곳
    (凯尔希·思衡托 S3 2인 치료, 予愿安洁莉娜 S3 탄약 수)을 시전 뒤부터 세게 고쳤다.
- [추정] 각 키트 머리 주석의 `[ASSUMED]`(upstream 것 그대로): 凯尔希·思衡托 5(S1 오라 전장 전체, S2 의료 유닛 속도·적 사망 시 소멸, S3 待投放 자동
  재배치 등), 클레멘티아 4(S2 放逐 조합·운반 여유 0.4·틱마다 갱신·소용돌이 스킬과 함께 끝; 그 밖에 확산 대상 동률 순서), 予愿安洁莉娜 4(S3 비행 이동
  속도·0.1 s 재선택 등). 클레멘티아 S3는 2026-10-29부터 추정이 없다(아래).
- 클레멘티아 S3 포격(2026-10-29, CN 클라의 스킬 프리팹 `skchr_clemnt_3`·버프 템플릿·포탄 프리팹 `projectile_chr_clemnt_s3`, 공식 클라에서 확인):
  - 발사: 능력 `RocketTrigger`의 버프 `clemnt_s3[rocket_trigger]`가 0.03초마다(`triggerInterval`, `INFINITY`) S3 모드·남은 탄약을 보고
    `ShipLaunchedRocket`(선딜레이·애니메이션·쿨다운 없음)을 쓴다 → **표식 다음 틱에 발사**. 대상은 그녀가 단 `clemnt_s3[ep_break_mark]`가 있고
    `clemnt_s3[hurt_mark]`(맞힌 적, `ep_break_duration`)가 없는 적 1명, **그녀에게 가까운 순**(`_postFilter` DIST_TO_SOURCE_ASC), 포탄이 이미 있는 칸은
    뺀다(`_sameGridBanProjectileKey`, 포탄 수명 `projectile_life_time` 5초). 키트는 쏜 표식을 지워 같은 결과.
  - 포탄: **적이 서 있던 칸에 고정**(`clemnt_s3[emit_projectile]` `_useTileAsTarget`·`_useTargetRootTile`, `_followTarget` 0), 쏘자마자 도착
    (`_immediatelyReach`)하고 타격 타이머가 첫 주기를 기다려(`_waitFirstPeriod`, `_interval` 1) **1초 뒤부터 1초마다 `audio_trigger_cnt`(3)번**
    (키트 `SHELL_FIRST`; 전에는 0.5초 뒤로 추정).
  - 끝: **그녀가 쓰러지거나 퇴각하면 남은 포격이 멈춘다**(`_stopWhenSourceInvalid` 1 — 키트 `shellsStop`; 착탄 이펙트 `clemnt_skill_03_Mark_all_01`도
    `_clearReachedEffectWhenStop`대로 그녀의 'die'에 지우고, 아직 안 난 낙하음도 취소 — `audio.md` 「스킬·재능 투사체 소리」). **스킬이 끝나도 쏜 포탄은
    남는다**: `_managedBySource` 1은 그녀의 관리 투사체 목록에 넣기만 하고, 그 목록을 끝내는 것은 템플릿 노드 `FinishManagedProjectiles`뿐인데
    S2(`clemnt_s2[emit_projectile]` 버프 끝 — 객차)만 쓰고 S3에는 없다.
  - 화면: 포격 자리는 공식 `clemnt_skill_03_Mark_all_01`(fx `lock`, 세 번의 파동을 스스로 가짐), 타격마다의 fx `blast`는 따로 그리지 않는다
    (`public/js/render/fxgame.js`). upstream 공용 폭발 자리표시 `blast`(`public/js/render/fx/kinds.js`)는 그녀의 이펙트 번들이 없을 때만 나온다.
- 공식 이펙트·소리·공격 타이밍·소환물 모델: EN 클라이언트에 없어 CN 클라이언트에서 뽑았다(2026-10-11, `fx.md` 「선발 추가 3명 — CN 클라이언트」).
  공격 타이밍(`tools/assets/local-attack-timing.json`)이 들어가며 세 명의 타격 시점이 공식대로 바뀌었다(golden `diy-009`…`diy-011`만 움직임).
  스킬 시전(`cast`, `skill_cast.py`)과 투사체(`shot`, `op_projectiles.py`)는 그때 손 합치기에서 빠져 클레멘티아·안젤리나 더 멜로우 위시는
  2026-11-01에야 받았다(네 도구가 EN 다음 CN을 읽게 된 뒤, `fx.md` 「선발 추가 토스카·탈룰라」): 클레멘티아 S1 `replace`(다음 공격을 대신함)·
  S2 `state`·S3 `state`(방향 안 바꿈), 안젤리나 더 멜로우 위시 S1 `free`·S2 `state`·S3 `free`(이륙 클립 `Skill_3_Restart_Begin`)와 평타·S1~S3 공식
  투사체(`projectile_chr_aglna2*`; 클레멘티아는 근접이라 투사체 없음). golden은 `diy-011`(안젤리나 더 멜로우 위시) 방향 사건 수만 움직였다(피해·처치 같음).
  클레멘티아 일본어 음성: 우리 음성 색인(`charword_table`, 10-06)이 그녀보다 오래돼 계획에 없었다 → `fetch-assets --refresh-index`로 12칸 모두 들어옴
  (한국어 음성은 셋 다 없음 — 한국 서버 출시 전).
- 키트 사건 이펙트는 2026-10-11 연결(`fx.md` 「선발 추가 3명 — CN 클라이언트」). 그때 CN 추출기 버그(이펙트 컴포넌트 구조 차이)를 고쳐 클레멘티아 S3 범위가
  제자리에 놓였다. 안젤리나 더 멜로우 위시 S3 원(`aglna2_skill_03_range_01`)이 한 칸 아래에 보이던 것은 이륙(起飞) 오퍼레이터를 공중 높이로 그리지 않아서였다
  → 이륙한 오퍼레이터를 비행 높이로 그린다(관리자 결정 2026-10-11, `render.md` 「이륙 높이」). 결과 화면 이름(upstream #469 — 클라이언트 전투 결과에서 선발이 「甄选干员」으로 나옴, `server/match/fields.js`)은 기존 선발에도 있는 별개 버그라 따로 — 2026-10-11 upstream 0.2.4 이식에서 고침(`sim.md` 「upstream 0.2.4 이식」).
- 켈시 에스페란타 S3 운반 이륙(2026-10-14, `7e508db6`; 2026-12-11부터 대전에는 안 나옴 — 위 「전술 앵커는 손패로 오지 않는다」): 운반 시작 뒤 `op-kalts2.js TAKEOFF_PRE` 0.667 s(CN 클라 이륙 클립 `Skill_3_Restart_Begin` 1 s의
  OnAttack — 비행 투사체가 나가는 순간) 동안 제자리에서 이륙 클립, 그 뒤 숨고 비행(그 전엔 즉시 숨음) → `render.md` 「Spine 클립 커버리지」 G.
  그동안 공격 없음은 공식과 같다(2026-11-17, 공식 클라 프리팹에서 확인): `StartTransporting` 능력(charpack `Others/Direction/Talents/-1`) 옆의 `BuffDuringCastingFixed`가
  시전 동안(`_timeMode` 1 = 클립 1초, `TAKEOFF_CLIP`) `kalts2_s_3[disarm]`(FORCE_DISARMED·INVINCIBLE)을 건다 — 휘두름이 끊기고, 떠나기 전 0.667초에도 피해를 받지 않는다(전에는 무적이 없었다).
  착지 뒤에는 스킬을 되살리는 `kalts2_s_3[restore]`가 `RespawnBorn`(클립 `Skill_3_Restart_End` 1초, `OnAttack` 없음 → 대기 상한까지)을 틀고, 그 `BuffDuringCastingFixed`
  `kalts2_s_3[respawn_anim]`(FORCE_DISARMED)이 1초 동안 공격을 막는다(`LAND_CLIP`; 전에는 착지하자마자 쳤다). 같은 꼴 훑기는 `sim.md` 「즉발 스킬의 시전」 벨로네 줄 아래.
- 테스트: `test/content/op_{kalts2,clemnt,aglna2}.test.js`(체크리스트의 은신 적 범위 피해 3개 포함), `test/content/heal-triggers-023.test.js`(S2 발동),
  `test/match/feedback5-we2-placement.test.js`(战术锚点 손패 없음, 손패로 준 자료에서 #26 배치 칸), `test/content/feedback5-we2-summon-hand.test.js`(#24 표식), golden `diy-009`…`diy-011`(새 시나리오, 다른 가족 변화 없음).

## 선발 추가 酒神 (2026-10-26, 관리자 결정)
- 관리자 결정 2026-10-26: 선발에 酒神(`char_1042_phatm2`, 6성 서포터 巫役)을 넣는다(`LOCAL_DIY_PICKS` 끝). 새 시즌에 오퍼레이터가 늘 때 지금 절차로
  넣으면 이펙트 손작업이 얼마나 드는지 보려는 시험이기도 하다(이펙트 쪽 결과 → `fx.md` 「선발 추가 酒神 — EN 클라이언트」). 한국 서버에 있어 이름·문구는
  KR 공식 표 그대로다(트라고디아, 의식술사, 밤의 메아리 · 본능의 부름 · 빈 극장, 소환물 광란의 감옥; `tools/i18n/build-ko-diy.mjs`).
- 데이터: CN 표 그대로. 모듈 RIT-X 酒神之心. 맹약 빅토리아(`victoriaShip`). 소환물 本能的召唤(S2를 고르면 손패 1개, 근접 칸), 迷狂牢笼(S3가 만드는 것, 손패 아님,
  Spine 모델 없음 — 이펙트로만 보임).
- 키트·테스트: upstream `master`(`f07b8965`)의 `op-phatm2.js`·`test/content/op_phatm2.test.js`. 0.2.0 때 우리 트리에도 있던 것을 하드 포크 정리
  (`1fc07616`)에서 지웠다. 바꾼 것:
  - import `attack.js` → `damage.js`(upstream 0.3.2가 정산 모듈을 옮김). 범위 판정은 upstream도 적 0.1 충돌 원(`bodyInRange`)이라 우리 규칙
    (`sim.md` 「적 충돌 반경 0.1」 — 공격·스킬이 치는 범위)과 같다.
  - S3 자동 발동은 `sim.md` 「스킬 범위 발동」: upstream 테스트의 `ACTIVE_RANGE` 단언을 `DEFAULT` + y-8 상자(`triggerGrid`)로 고침. 동작은 같다.
  - 화면용 필드만 더함: 유인 `lure`의 `t`(남은 유인 시간), S2 퇴장 틱 피해의 `moment: 'phatm2_s_2[damage]'`. golden 숫자 영향 없음.
- PRTS 대조(2026-10-26, 酒神·本能的召唤·迷狂牢笼 문서): 溅射半径1.3（中点判定）·S2 1.5, 堕梦 「于敌人成功普通攻击前之前触发」, 召唤 0.4 도착·10초 퇴장·「缓存攻击力」,
  牢笼 「受到3次来自阻挡目标的攻击后消失」「酒神技能结束后额外持续30秒」 — 키트 주석과 같다. S1 「提升至1.5倍」의 대상은 PRTS도 적지 않는다(키트: 속박 동안 받는
  神经损伤).
- [추정] 키트 머리 주석의 `[ASSUMED]` 그대로: T1 손상은 타격 판정 뒤 회피돼도 남음, S1 두 타격 각각 T1, 속박은 두 타격 뒤, 유인 대상 동률은 정예·리더 → 가까운 순.
- 테스트: `test/content/op_phatm2.test.js`(19), 선발 수를 세는 테스트 8 → 9명, golden `diy-012`·`diy-013`(새 시나리오, 다른 가족 변화 없음).
  화면: Windows Chrome 디버그 아레나에서 세 스킬의 이펙트 재생 기록(`fx.md` 같은 절). 실제 판은 아직 → 관리자 노트의 열린 항목.

## 선발 추가 토스카 (2026-11-01, 관리자 결정)
- 관리자 결정 2026-11-01: 선발에 토스카(冻河 `char_4244_tocka`, 6성 서포터 유격수)를 넣는다(`LOCAL_DIY_PICKS` 끝). 다음 위수협의 시즌 대비로 CN에 새로 들어온
  오퍼레이터를 미리 넣되, 지금 시즌 선발에도 공개한다. 모듈·소환물 없음. 맹약: 우르수스는 핵심 맹약이 없어 협방(`emptyShip`).
- 한국어 이름·문구는 한국 서버 출시 전이라 비공식 수동 번역(`tools/i18n/diy-ko-manual.json`): 토스카 · 유격수 · 가진 것 없는 자(一无所有之人) ·
  포효하려는 마음(意欲呼啸之心) · 외로이 걷는 봄(踽踽独行之春) · 밤의 침묵 · 눈의 흔적, 용어 触发型效果 = 발동형 효과(KR 표에 없음. 나머지 용어는 KR 표
  그대로: 보호막·기절·약화). 문구는 KR 서버 스킬 설명 문체(「대미지를 입힘」·「피격 시」·「광역 대미지」·「지속해서 소멸」)에 맞춤(관리자 결정 2026-11-01).
  S3의 晕眩은 기절(나무위키 팬 번역의 「정지」가 아님).
- 데이터: CN 표(79.0) 그대로. 그때 받아 둔 옛 표에는 그녀가 없어, 옛 표에 그녀 항목만 더한 표로 만들었다(관리자 노트). 미러에 모델·그림·스킬 아이콘이 있어
  `tools/fetch-assets.mjs`가 그대로 받는다. 한국어 음성 없음.
- 근거: 표(skill_table 블랙보드, character_table 재능), PRTS 비고(S2 「“自动开启”的实现逻辑为自动触发该技能，不改变其手动触发性质；切换类技能也可触发此效果」 하나뿐),
  CN 클라 전투 데이터(charpack `char_4244_tocka`, 스킬 프리팹 `skchr_tocka_1/2/3`, 투사체 `projectile_chr_tocka_t2`·`_s2`·`_s3`, 버프 템플릿 `tocka_*`).
  그 데이터가 쓰는 클래스·노드는 전부 EN 클라에도 있어 동작이 알려져 있다 — 예외는 S3 고르기의 정렬 `FilterType` 81(CN에만). 키트는 upstream 것 없이
  우리가 새로 썼다(`op-tocka.js` 머리 주석에 규칙 전부).
- 규칙 요약(수치는 단계별 레코드 그대로):
  - 발동형 효과 = 스킬이 아군 오퍼레이터에게 거는 버프. 걸 때마다 토스카에게 재능 2 표식, 발동할 때마다 재능 1(SP +2, 그녀 범위에서 가장 다친 다른
    아군 오퍼레이터 1명 공격력 100% 치유). 소환물·장치 제외(직업 마스크 639), 고립 제외.
  - 재능 2: 표식이 있으면 다음 일반 공격이 `T2Attack` — 맞은 자리 반경 `attack@projectile_range`(1.5) 안 적 전부(공중 포함)에 그 공격 피해 + 약화 20%와
    매초 공격력 80% 마법 지속 피해 8초. **2026-11-01 확인**: 투사체 `projectile_chr_tocka_t2`의 `HitBehaviour` + `CircleRange`(도착 때 원 안 전부),
    `CacheAtkToBBBehaviour`(지속 피해의 공격력을 쏠 때 기록). S3 모드에서는 공격이 S3 것이라 표식이 S3 뒤 공격까지 기다린다.
  - S1·S2(AUTO): SP가 차고 **고를 대상이 있을 때만** 켜진다(`SelectorTrigger` `_minTargetNum` 1, `_recoverSpIfNoTarget`) — 없으면 SP를 찬 채 기다림.
    S1 = 범위 안 효과 없는 아군 오퍼레이터 최대 2명(자신 포함, HP 비율 낮은 순 → 늦게 배치된 순), 첫 피해(원소·지속 피해 제외)에 보호막(걸 때의 공격력 × 배율,
    원소 피해만 통과, 10초에 걸쳐 1초마다 감소, 더 큰 옛 보호막은 그대로)·공격자 기절 3초. S2 = 전장의 패시브 아닌 스킬을 가진 가장 늦게 배치된 아군(자신은
    마지막), 투사체(속도 10)로 걸림, 그 아군 스킬이 켤 수 있게 되면(0.2초마다) 또는 스킬을 켜면 공격 속도 버프 15초 — 그동안 MANUAL 스킬은 0.2초마다
    곧바로 켜진다(`TriggerSkill` → `Character.RemoteTrigSkill`, 위수협의 자동 조작 조건을 거치지 않음 — 공식 클라에서 확인, PRTS 비고와 같음).
  - S3(MANUAL, 데이터 DEFAULT): 공격 4명·기절 0.5초. 시작 때 그녀의 S3 효과가 누군가에게 있으면 그것을 발동, 없으면 범위 안 다른 아군 1명에게
    (패시브 아닌 스킬·스킬 안 켜짐 → 패시브 아닌 스킬 → 아무나, 각 단계 SP 비율 높은 순). 효과를 가진 아군이 스킬을 켜면 그 아군과 토스카에 공격력 버프
    (초기값에서 매초 줄어 15초), 효과는 범위 안 다른 아군에게 옮겨가고 재능 1. SP +1/초는 S3가 켜진 동안만. 효과는 S3 패시브(`S3Passive`)라 그녀가
    퇴장하면 사라진다.
  - **로직 정리 문서와 다른 점**(관리자 노트, 2026-11-01): 거기서는 「옮김은 S3가 켜진 동안만(`is_tocka_use_skill`)」으로 읽었으나, 그 값은 S3 시작
    경로(`tocka_s3[add_trigger]`가 1로 둠)와 옮김 경로를 가르는 것이고 옮김 갈래는 그녀의 스킬을 보지 않는다(`tocka_s3[trigger_listener]` 실패 갈래 —
    SP 증가만 `CheckCharSkillAffecting`을 봄). 스킬 설명에도 조건이 없다. → 옮김은 S3가 꺼져 있어도 일어난다.
- 추정 셋(키트 머리 주석에도 같은 표시): ① `[추정·CN]` S3 고르기 정렬 81 = SP 비율 높은 순(EN enum에 없음, 설명 「技力比例最高」), 같으면 배치 순.
  ② `[추정·엔진]` S1 효과는 그 피해의 보호막 단계 전에 발동해 새 보호막이 그 피해도 막고, 뒤에 회피된 공격도 발동시킴(한 피해 안의 이벤트 순서).
  ③ 같은 토스카가 다시 건 지속 피해는 새 8초 + 둘 중 큰 값. 시간은 공식 클라에서 확인(2026-11-01): 버프가 그녀마다 따로(`independentCharacterSource`)
  덮어쓰기 EXTEND라, 있던 버프가 남고 남은 시간을 새것으로 다시 채운다(값을 새것으로 옮기는 것은 버프 표의 `takeSnapshotWhenExtend`가 켜졌을 때만).
  `[추정·CN]` 큰 값: 그녀 템플릿의 MAX 대입(`AssignBuffBlackboard`의 `_assignMode`·`_includeDisableBuffs`)이 EN 클라에 없는 CN 필드.
- 이펙트·공격 타이밍·투사체·스킬 시전 데이터: CN 클라에서 뽑음(2026-11-01, `fx.md` 「선발 추가 토스카·탈룰라」) — 평타·스킬 시전·타격·꼬리는
  공식 이펙트, 공격 타이밍은 공식 값(golden `diy-013`·`014` 이동). 키트 사건 연결(2026-11-01, 같은 절 「손으로 이은 것」): 발동형 효과의 시작
  이펙트(사건 `tockaFx`)·S2 도착 타격·S3 효과의 이동(`tockaMove`)·재능 1 치유(치유의 `moment` `tocka_t1[heal_core]`)·재능 2 공격(휘두름 신호
  `T2Attack` — 그 능력의 투사체·타격)·아군 쪽 屏障·S2 공격 속도·S3 공격력과 S3 효과가 다녀간 표시(보이는 버프 `tocka:shield`·`:auto`·`:bonus`·
  `:visit` — 표시만, 시뮬 결과 그대로). 화면 확인 전.
- 테스트: `test/content/op_tocka.test.js`(9 — 모든 폼, 세 스킬, 두 재능, 실제 매치 경로 하나), 선발 수를 세는 테스트 9 → 10명, golden `diy-013`
  (그녀의 5티어 행이 함께 실림)·`diy-014`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 탈룰라 (2026-11-01, 관리자 결정)
- 관리자 결정 2026-11-01: CN 클라이언트에 새로 들어온 탈룰라(塔露拉 `char_4247_oxi`, 6성 가드 本源近卫)를 새 시즌 대비로 미리 넣고, 지금 시즌 선발에도
  공개한다(`LOCAL_DIY_PICKS` 끝). 모듈·소환물 없음. EN·KR 서버에 아직 없어 이름·스킬·재능 문구는 비공식 번역(`tools/i18n/diy-ko-manual.json`): 탈룰라,
  찰나의 백야(照霎白夜) · 단절의 폭설(阂断骤雪) · 맹렬한 코로나(日冕重烈), 재능 타협은 없다(绝不妥协) · 나는 곧 불꽃(我即火焰); 문구는 KR 서버 스킬 설명
  문체에 맞추고 특성은 KR 표의 프라이멀 가드 특성문 그대로(관리자 결정 2026-11-01: 이대로 — 한국 서버 출시 때 공식 이름으로 바꾼다).
- 데이터: CN 79.0 표(2026-10-28)의 그녀 항목만 옛 캐시에 더해 만든다(다른 데이터는 그대로; 다음 정식 표 갱신 때 같이 들어온다). 맹약: 우르수스에 이번 시즌
  핵심 맹약이 없어 협방(`emptyShip`).
- 근거: 공식 표(skill_table·character_table 블랙보드) + CN 클라의 전투·스킬 프리팹과 버프 템플릿(`oxi_*`). 그녀만 쓰는 클래스 — 발자국의
  `TimedTileLeaseAbility`, S2의 `TargetCenteredAreaMeleeAttack`·`LinearDecayBuffToOwnerDuringAbility`, S3의 `OxiFireRainSlotBehaviour`·
  `CheckOxiFireRainSlot`·`EmitDirectionalMapEdgeProjectileVolley` — 는 CN 클라에만 있어 직렬화된 필드 이름·값과 스킬 문구로 옮겼다. 나머지 노드는 EN 클라에도
  있는 클래스다. PRTS 비고는 아직 없다(2026-11-01). 키트 `server/sim/content/kits/ops/op-oxi.js`(이 포크가 처음 쓴 것 — upstream에 없음).
- **특성·재능 1 「결코 타협하지 않는다」**: 기본 공격은 마법(Default 모드 `MeleeAttack` `_damageType` 2). 그녀가 주는 지속이 아닌 마법 대미지마다 그 대미지 ×
  `ep_damage_ratio`(13%, 잠재 5 미만 11%)의 소각 손상(`oxi_t_1_burning_damage` `ApplyElementDamageBasedOnDamageValue` FIRE — 손상량 기준은 정산 뒤 HP 대미지,
  `SIM.md` §7.2 원소 관례). 「奥术」 중첩(`oxi_t_1_arcane_manager`): 배치 때와 평타마다 「최근 공격」 표시가 `arcane_idle_delay`(3초) 붙고, 표시가 없으면
  `arcane_step_interval`(0.5초)마다 +1, 최대 round(`arcane_max` / `arcane_step`) = 6. 평타 한 번에 −1(`oxi_t_1_attack_completed`는 Default 모드의 두 공격에만 붙음
  — S1·S2 스킬 공격은 줄이지 않음). 중첩마다 그녀의 지속 아닌 마법·원소 대미지 × (1 + `arcane_step` × 중첩): 층이 쌓이는 `DamageScale`은
  1 + 값 × 유효 층 수를 곱한다(공식 클라에서 확인, 2026-11-01 — 최대 +18%, 잠재 5 미만 +15%).
- **재능 2 「나는 곧 불꽃」**: 그녀가 배치돼 있는 동안 아무 적(은신 포함)의 소각 손상 폭발이 **시작될 때**(`ON_BEFORE_EP_BREAK_START`, 엔진 `elementBurst`)
  그 적에 5초 「흔적」(`oxi_t_2_trail`): 0.5초마다와 서 있는 칸이 바뀔 때마다 그 칸(통행 가능한 지면만, `TileSelector`)을 `field_duration`(4초, 잠재 3
  미만 3초) 동안 발자국으로 잡는다. 최대 `max_count` 25칸, 꽉 차면 새 칸은 받지 않는다(CN 프리팹 `_rejectNewWhenFull` 1 — 관리자 기억 「오래된 칸이 지워짐」
  (추정)과 엇갈려 필드를 따르기로 함, 관리자 결정 2026-11-01 [추정·CN: 필드의 동작은 클래스가 CN에만 있어 이름으로 읽음]). 발자국 위의 지상 적(은신·선택 불가·무적 제외)은
  들어온 때부터 `field_interval`(0.3초)마다 탈룰라 공격력 × `field_atk_scale`(15%, 잠재 3 미만 12%) 마법 대미지(지속 피해 — 재능 1 손상·奥术 대상 아님),
  발자국 여러 칸을 밟아도 타이머 하나(EXTEND 버프 하나), 발자국을 벗어나면 끊긴다. 그녀가 쓰러지거나 물러나면 흔적·발자국이 모두 사라진다.
  [추정·자료 없음: 이미 잡힌 칸을 다시 잡으면 4초가 새로 시작 — 관리자 기억 「아마 새로 시작」(2026-11-01), `TimedTileLeaseAbility`는 CN에만] [추정·CN: 피해의 공격력은 그 틱의 공격력
  — 공식은 `_cachedAtkKey atk`로 기록한 값인데 기록 시점을 모름]
- **S1 「백야를 비추는 섬광」**(AUTO, SP 8): 목표 칸의 모든 지상 적에게 `atk_scale` 마법 대미지 + `fear` 초 공포. SP가 차면 공격을 기다리지 않고 프리팹
  발동기(저지 중이거나 1-1 안 지상 적 1명)가 켠다(sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬).
- **S2 「가로막는 눈보라」**(AUTO, 충전 5, 발동기 `NeverTrigger`): 스스로 켜지지 않고 `oxi_s_2_guard_manager`(HIGH 우선순위)가 켠다 — 키트 `trigger: 'NEVER'` +
  피격 훅. 조건: 피해 마스크 `ANY_ATTACK`(물리·마법·순수·원소 대미지), 지속·BUFF 종류·환경 피해가 아니고, 출처가 있는 적, 회피된 공격도 포함(MISS·HIT_FAILED —
  엔진 `hit` 훅이 회피 판정 전에 돈다), 직전 시전의 보호 시간(`skill_duration` 1.3초) 밖, 충전·행동 가능·침묵 아님. 시전되면 그 피해가 물리·마법이면
  × `damage_remaining_scale`(10%, 노드 목록은 앞 노드가 실패하면 멈춰 시전에 성공했을 때만). 시전: ① `oxi_s_2_stack`(공격력·방어력 + `atk`/`def`, 최대 5층,
  `stack_duration` 5초 — STACK 그룹이라 쌓을 때마다 시간 갱신, INDEX 직접 확인 항목과 같음)을 능력 시작에 받고 ② 공격자 중심 반경 `ability_range_radius`(1, 적의 충돌체로 — `sim.md` 「원 충돌체로 고르는 스플래시」, 은신한 적도)의
  적에게 `retaliate_atk_scale` 마법 대미지(공격자가 사라졌거나 선택 불가면 1-1 안 저지/범위 적 중심, 없으면 피해 없음), 준 대미지마다 `heal_ratio`(5%) 자기
  치유 ③ 가호 `damage_resistance` 90%를 `shelter_hold_duration` 0.2초 유지한 뒤 `skill_duration` 1.3초에 0이 되도록 직선 감소 — 버프 목록이 이중 버퍼라
  시전시킨 그 피해에는 안 걸린다(다음 단계부터). 중첩이 있는 동안 평타는 `BuffedAttack`: 저지 중인 적 전부(`_limitedMaxTargetNumToBlockedCnt` = 엔진
  `hitAllBlocked`). 반격 대상은 피해의 근원(`TriggerAutoSkill` 입력 대상 = 피해 출처, 없으면 투사체 주인), 그녀의 사거리와 상관없이 전장 어디서든
  [추정·CN: 입력 대상 검증기는 원 1 × `ability_range_radius`를 가진 선택자인데, CN에만 있는 클래스가 그 원을 묻는지 대상 조건만 보는지 모름 — 제한 없음으로 둠; 관리자 기억 「아마 맵 전체」(2026-11-01)와 같음]. [추정·자료 없음: 반격 피해는
  시전 즉시 — 공식은 `Skill_2_Cambat`의 공격 이벤트일 수 있음; 관리자 기억 「공격받았을 때」(2026-11-01)]. 시전 동안 평타를 멈춘다: 스킬 프리팹이
  `CastSkill` `_switchToState` 1, 스킬 능력 시간 `_timeMode` 3 = `skill_duration` 1.3초(공식 클라에서 확인 — CN 스킬 시전 표가 들어온 뒤로 엔진의
  `sim.md` 「즉발 스킬의 시전」 'state' 규칙이 하던 휘두름을 끊고 1.3초 동안 공격하지 않음; 공식 플레이 영상에서도 같음, 관리자 확인 2026-11-01).
- **S3 「코로나의 맹렬」**(MANUAL 36초, 과부하 스킬): 공격력 + `atk`, 공격하지 않음(모드 `S3NoAttack` → `disarm`, 저지는 함). 시작에 `normal_interval`(2.67초)마다,
  과부하(진행 절반)부터 `overload_interval`(2초)마다 물결 — 각 물결 버프는 시작하자마자 한 번 쏜다(`waitFirstTriggerInterval` 꺼짐). 물결: 배치 방향을
  가로지르는 줄 `normal_half_width` 2 → 5줄(과부하 `overload_half_width` 6 → 13줄), 그녀 줄 가운데, 전장 끝에서는 묶음을 안으로 민다
  [추정·CN: 필드 `_shiftLaneWindowAtMapEdge` 켜짐을 이름대로 읽음, 관리자 기억 「아마 밀림」(2026-11-01)과 같음], 줄마다 簇火 하나(`_emitSingleTileLane`), 속도 `wave_speed` 2.3칸/초. 簇火는 판정 원 `projectile_range` 0.5에 적의 충돌체가
  닿으면 터져 닿은 적의 자리에서 반경 `range_radius` 1.5의 적에게 `heatwave_atk_scale` 마법 대미지(대상이 소각 손상 폭발 냉각 중이면 원소 대미지), 같은 물결에 이미 맞은 적은
  `same_wave_repeat_damage_scale`(15%); 터진 簇火는 사라진다. 피해의 공격력은 그 물결을 쏜 때의 값. 「언제든 끌 수 있음」은 위수협의에 수동 종료가 없어
  옮기지 않는다. 자동 발동은 SP가 차면 바로(키트 `trigger: 'ALWAYS'` = 엔진 `SP_FULL`, 0.2초 패스·블록은 같음): 새 시즌 `act3autochess`의
  `skillTriggerDataList`에 탈룰라 S3 행(`char_4247_oxi`, 스킬 3)이 `ALWAYS`로 생겼고(공식 CN 표 2026-11-06 판), 공식 클라의 `AutoChessBattleTrigger`는
  `ALWAYS`를 수동(MANUAL) 스킬 확인 뒤 다른 조건 없이 시전한다(집기병·전술가·음유시인 분과·위셔델 S3와 같은 형). 지금 시즌 표에는 그녀 행이 없어(선발
  오퍼레이터) 두 시즌 모두 이 행을 쓴다(관리자 결정 2026-11-08). 2026-11-01~11-08에는 「필드에 적 1명 이상」(`GDGLOW_SKILL_2`)으로 추정했었다. [추정·CN: 簇火는 배치 방향 반대쪽 맵 끝에서 출발(클래스 이름 `EmitDirectionalMapEdgeProjectileVolley`, 관리자 기억 2026-11-01과 같음),
  그녀 뒤 최대 11칸(`_maxBackDistance` — 보통 전장은 이보다 좁아 늘 맵 끝); 적에 안 닿으면 앞쪽 맵 끝 + `wave_exit_distance` 5칸에서 사라짐(관리자 기억
  「아마 맵 끝」)] 공중 적도 맞는다(2026-12-28, 공식 클라에서 확인: 투사체 `projectile_chr_oxi_s_3_heatwave`의 충돌과 폭발 모두 `targetMotion` ALL). [추정·CN: 스킬이
  끝나도 날던 簇火는 계속 — 끝낼 노드가 스킬에 없음] [추정·CN: 첫 물결 시점 = 스킬 시작(공식은 능력 이벤트 4), `CheckOxiFireRainSlot`(여러 탈룰라·물결
  제한으로 보임)은 옮기지 않음]
- 簇火 그림(관리자 결정 2026-11-15, 두 시즌): 날아가는 길 전부를 필드 밖까지, 보스 필드의 장비 구역(규정)·임시 정비 구역(맹약 하반기) 줄(1행)
  위로도 그린다(공식에 가까움) — **보스 필드의 정비 구역 줄(0행)만 빼고**. 그 줄 위 줄은 그리지 않고, 세로로 나는 簇火는 그 줄의 가장자리(0.5)에서
  나타나거나(`d`초 늦게) 거기서 사라진다(`op-oxi.js drawRows`, `fxgame.js` 'oxiWave'). 시뮬의 簇火(피해·시간)는 위처럼 맵 끝에서 맵 끝까지 그대로다.
  같은 날 잠시 필드 안만, 그다음 0·1행을 빼고 그렸다가 이 꼴로 정했다. 재발 방지: `test/content/op_oxi.test.js`.
- 자산: 미러에 모델(앞·뒤)·그림·스킬 아이콘·효과음·CN 음성이 있어 `tools/fetch-assets.mjs`가 그대로 받는다. S2의 클립은 프리팹이 정한
  `Skill_2_Cambat`(`skchr_oxi_2` `TargetCenteredAreaMeleeAttack` `_animKey` — 이름 추측의 `Skill_2_Attack`이 아님; `tools/assets/anim-overrides.mjs`),
  `Skill_2_Attack`은 어느 클라 키도 부르지 않아 `none`(CN 클라 키를 2026-11-01에 메타데이터에 반영, `test/render/clip-coverage-list.js`).
  같은 반영으로 토스카는 아래 방향 평타(`Attack_Down_*`)와 첫 공격 시작 클립을 얻음. 이펙트·공격 타이밍·
  스킬 시전 데이터는 CN 클라에서 뽑음(2026-11-01, `fx.md` 「선발 추가 토스카·탈룰라」 — 공격 타이밍 공식 값, golden `diy-014`·`015` 이동);
  발자국(`zone`, 다시 잡을 때도 보냄)·S3 簇火(`oxiWave`, 폭발 `blast`에 물결·줄 번호)·奥术 중첩(`stacks`에 `max`)·S2 중첩(보이는 버프
  `oxi_s_2_stack`)은 2026-11-01에 공식 이펙트로 이음(같은 절 「손으로 이은 것」).
- 테스트: `test/content/op_oxi.test.js`(12: 모든 폼·잠재, 재능 둘, 세 스킬, 은신 적, 실제 경기 경로 S2), 선발 수를 세는 테스트 10 → 11명, golden
  `diy-014`(토스카 다음 칸들과 다시 묶임)·`diy-015`(새 시나리오). 화면·공식 화면 대조는 아직 — 관리자 노트의 열린 항목.

## 선발 추가 팔라스 (2026-11-02, 관리자 결정)
- 관리자 결정 2026-11-02: 선발에 팔라스(帕拉斯 `char_485_pallas`, 6성 가드 교관)를 넣는다(`LOCAL_DIY_PICKS` 끝). 다음 위수협의 시즌에 나올 오퍼레이터를
  upstream 선발 키트로 미리 넣는 첫 시험이고, 지금 시즌 선발에도 공개한다. 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(팔라스 · 교관 · 승리의 연타 ·
  신념의 채찍 · 용감의 축복, 재능 영웅의 탄생 · 여신의 진작, 모듈 '고향의 바위'(INS-X) · '헬리아의 빛'(INS-Y); `tools/i18n/build-ko-diy.mjs`).
- 데이터: CN 표 그대로. 모듈 둘, 소환물 없음. 맹약: 미노스는 이번 시즌 어느 핵심 맹약에도 없어 협방(`emptyShip`).
- 키트·테스트: upstream의 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`, 2026-10-21)의 `op-pallas.js`·`test/content/op_pallas.test.js`. 그 뒤 upstream이
  이 두 파일을 바꾼 커밋은 없다. 바꾼 것:
  - S2 자동 발동은 `sim.md` 「스킬 범위 발동」: S2 레벨에 rangeId가 없어 공격·저지 상태일 때 켜진다. upstream 테스트의 `ACTIVE_RANGE` 단언(늘어난 범위에만
    적이 있어도 켜짐)을 `DEFAULT` + `triggerGrid` 없음으로 고치고, 늘어난 범위에만 적이 있으면 켜지지 않음을 확인한다.
  - S1 둘째 타격: upstream은 두 타격을 한 공격 안에 함께 넣고 0.1초를 추정으로 남겼다. 공식 클라에서 확인된 `MultiMeleeAttack` 구조(1 + `_additionalTimes`번,
    `_triggerDelta` 간격)대로 둘째 타격을 0.1초 뒤 같은 공격(`attackId`)으로 넣는다 — 그때 대상이 죽었거나 그녀가 행동할 수 없으면 없음. 이 키트에 남은 추정은 없다.
  - 모듈 INS-Y 「원거리 위치에 추가로 배치 가능」: 배치 효과라 위수협의가 끈다(`shared/highGround.js`, PRTS 卫戍协议/帮助 §战斗部署 「干员或召唤物的部署效果在此部署时不生效
    （…携带Y模组的教官仍无法部署至高台位）」 — 2026-11-15 플레이 제보 「Y 모듈인데 고지에 못 놓음」에 다시 확인, 그대로). 키트 주석의 upstream 쪽
    결정 인용을 이 근거로 바꿈. 동작은 같다(근접 칸만).
  - 화면용: S3 효과를 가진 아군의 버프에 상태 키 `pallas:blessing`을 붙여 공식 이펙트(`pallas_s_3[effect]` → `pallas_skill_03_buff_02`)를 그 아군에게 그린다
    (`public/js/render/fxstatus.js`). 시뮬 결과 그대로.
  - 화면용(2026-11-16): 기운 충만(精力充沛) 버프 `talent:pallas:peak`를 보이는 상태로 내고, `fxTag` 비트에 어느 출처의 조건이 맞는지(1 재능 1, 2 S3)를 싣는다. 공격력은
    그대로 높은 쪽 하나. 이펙트는 rules/fx.md 「팔라스 기운 충만 — 출처별 이펙트 (2026-11-16)」.
- 「미노스」 판정: 재능 1·INS-Y 추가 치유의 대상은 맹약이 아니라 소속 태그(국적·그룹·팀·하위 세력, `kits/shared/powers.js` `hasPower`; `sim.md` 「진영 판정은
  소속 태그」) — 팔라스 말고 하위 세력으로 미노스인 퍼퓨머(`char_181_flower`)·티티(`char_4056_titi`)도 받는다.
- 이펙트·공격 타이밍·투사체·스킬 시전 데이터: EN 클라에서 뽑음(2026-11-02, `tools/local-extract/add_operator.py --id char_485_pallas`). 화면 확인 전.
- 테스트: `test/content/op_pallas.test.js`(10 — 모든 폼, 세 스킬, 두 재능, 특성, 두 모듈, 실제 매치 경로 하나), 선발 수를 세는 테스트 11 → 12명, golden
  `diy-015`(그녀의 5티어 일반 칸이 함께 실림)·`diy-016`·`diy-017`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 헬라그 (2026-11-02, 관리자 결정)
- 관리자 결정 2026-11-02: 선발에 헬라그(赫拉格 `char_188_helage`, 6성 가드 솔로블레이드)를 넣는다(`LOCAL_DIY_PICKS` 끝). 팔라스에 이어 다음 위수협의 시즌에
  나올 오퍼레이터를 upstream 선발 키트로 미리 넣는 둘째이고, 지금 시즌 선발에도 공개한다. 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(헬라그 · 솔로블레이드 ·
  초승달 · 그믐달 · 보름달, 재능 달이 차면 별이 진다 · 운주유악, 모듈 '드러내지 않은 칼'(SBL-X) · '뜨거운 눈'(SBL-Y); `tools/i18n/build-ko-diy.mjs`).
- 데이터: CN 표 그대로. 모듈 둘, 소환물 없음. 맹약: 소속 태그는 우르수스(`powers`)인데 이번 시즌 우르수스 핵심 맹약이 없어 협방(`emptyShip`).
- 키트·테스트: upstream 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`)의 `op-helage.js`·`test/content/op_helage.test.js`. 그 뒤 upstream이 두 파일을 바꾼 커밋은
  없다. 바꾼 것:
  - S3 자동 발동은 `sim.md` 「스킬 범위 발동」: S3 레벨에 rangeId가 없어 공격·저지 상태일 때 켜진다. upstream 테스트의 `ACTIVE_RANGE` 단언(늘어난 범위에만
    적이 있어도 켜짐)을 `DEFAULT` + `triggerGrid` 없음으로 고치고, 늘어난 칸에만 적이 있으면 켜지지 않음을 확인한다.
  - S1·S2의 둘째 타격: upstream은 두 타격을 한 순간에 넣었다. 공식 클라에서 둘 다 `MultiMeleeAttack`(S1 `skchr_helage_1`, S2 모드의 공격)이고
    `_additionalTimes` 1·`_waitAttackEventForAllAttacks` 켜짐, 클립에 OnAttack 이벤트가 둘씩 있다(`Skill` 0.567·0.7초, `Skill_2` 0.6·0.667초) → 둘째
    타격을 둘째 이벤트 때(S1 0.133초, S2 0.067초 뒤) 같은 공격(`attackId`)으로, 그때 대상이 살아 있고 그가 행동할 수 있을 때만 넣는다(팔라스 S1과 같은 틀)
    — 공식 클라에서 확인(2026-11-03): 플래그가 켜지면 타격 사이 대기는 `_triggerDelta`가 아니라 클립의 다음 공격 이벤트(`MultiMeleeAttack`의
    전딜·타격 간격 대기, 상한 클립 길이).
  - 재능 2 운주유악의 회복은 공식 클라에서 확인: 재능 2가 `ToggleablePassiveBuffAbility`, 검사기 `BlockedToggleChecker`(저지 수 0~0일 때 켜짐 — `_CheckCondition`
    `LoadData`), 버프 `helage_t_2[a]` 하나가 블랙보드 값으로 속성 `HP_RECOVERY_PER_SEC`(13)를 올린다 → 치료가 아니라 생명 회복 속도(`SIM.md` §4). upstream의
    추정 표시를 지움.
  - SBL-Y 3단계 「적을 저지하지 않거나 HP 30% 미만일 때」: 둘이 동시에 성립해도 90/초 한 번 — 공식 클라에서 확인(2026-11-03): 모듈이 재능 키 `10`을
    덮어쓰는 장비 프리팹 `helage_equip_2_2_p2`·`_2_3_p2`(`[uc]equips`)가 재능 2와 같은 버프 `helage_t_2[a]`(속성 `HP_RECOVERY_PER_SEC`, 최대 1중첩) 하나를
    검사기 하나로 켜고 끈다 — 두 조건이 한 버프.
  - 화면용: S2 버프의 공식 이펙트 `common_ignite_attack`(공용 번들, `overrideEffectKey`)을 그의 이펙트 묶음에 넣음(`fx_extract.py --pack`). S2와 S3는 공식에서 같은 버프
    키 `helage_s_2`를 쓰고 이펙트만 다르다(S3 `helage_skill_03_buff`).
- 이펙트·공격 타이밍·투사체·스킬 시전 데이터: EN 클라에서 뽑음(2026-11-02, `tools/local-extract/add_operator.py --id char_188_helage`). SBL-Y 「쓰러지지 않음」의
  공식 이펙트(`helage_trait_e[heal]` → `uniequip_002_musha_02`)와 모듈 장비 배치 이펙트(`equipment_system_musha_buff_x`·`_y`)는 2026-11-03부터 그린다
  (`fx.md` 「모듈 장비 배치 이펙트·선발 키트 순간 이펙트」). 화면 확인 전.
- 테스트: `test/content/op_helage.test.js`(11 — 모든 폼, 세 스킬, 두 재능, 특성, 두 모듈, 실제 매치 경로 하나), 선발 수를 세는 테스트 12 → 13명, golden
  `diy-017`(그의 5티어 칸이 함께 실림)·`diy-018`·`diy-019`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 만트라 (2026-11-03, 관리자 결정)
- 관리자 결정 2026-11-02(새 시즌 알려진 명단의 upstream 선발 키트를 차례로 넣고 지금 시즌에도 공개): 선발에 만트라(真言 `char_4204_mantra`, 6성 캐스터
  프라이멀 캐스터)를 넣는다(`LOCAL_DIY_PICKS` 끝). 팔라스·헬라그에 이은 셋째. 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(만트라 · 공명붕괴 · 의식 연계 ·
  침묵이 곧 진실, 재능 묵음의 속박 · 전반적 통찰, 모듈 '중추신경 탐지 모듈'(PRI-X); `tools/i18n/build-ko-diy.mjs`).
- 데이터: CN 표 그대로. 모듈 하나, 소환물 없음. 맹약: 사르곤(`sargonShip`, 소속 태그 `sargon`).
- 키트·테스트: upstream 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`)의 `op-mantra.js`·`test/content/op_mantra.test.js`. 그 뒤 upstream이 두 파일을 바꾼 커밋은
  없다. 바꾼 것:
  - S3 자동 발동은 `sim.md` 「스킬 범위 발동」: S3 레벨의 rangeId `3-17` 상자에 선택 가능한 적이 있으면 켜진다(데이터 `DEFAULT` + `customRangeGrid`). 동작은
    upstream과 같고, 테스트의 `ACTIVE_RANGE` 단언을 `DEFAULT` + `triggerGrid` = 그 상자로 고쳤다.
  - S3 【마비 부여】(麻痹付与)는 그녀가 **선택할 수 있는** 적만 받는다: PRTS 비고 「在范围内不存在可选敌方单位时保留可付与次数」, 이 문서 체크리스트 「대상
    선택」(`canTargetEnemy`). upstream은 범위 칸의 숨지 않은 적 모두(선택 불가·수면 포함)에게 주었다. 은신 적은 S3 중 범위에서 드러나므로(【反隐】) 받는다.
    테스트에 선택 불가 적 하나를 더해 확인.
  - 재능 1 묵음의 속박 「麻痹不消耗效果在同类效果中取概率最高」 — 만트라 둘이 한 적에게 걸면 한 번만, 높은 확률로 굴리고 피해는 각자: 공식 클라에서 확인 →
    upstream의 추정 표시를 지움. 마비 템플릿 `palsy[stack]`이 끊긴 공격마다 `DiceByBuffKeys`(`palsy_prob_retain`, `prob`, 반전) 하나를 굴린다
    (`Entity.GetBuffValueMultiplierByKeyFromAllBuffs` — 켜진 버프만 곱함). 그녀의 `palsy_prob_retain`은 덮어쓰기 그룹 DEFAULT(`overrideType` 0)라 한 그룹에 켜진
    버프가 하나(`Buff.OverrideGroup._DoUpdateInternal`: 큐 순서로 끝나지 않은 첫 버프만 켬)이고 `priorityBBKeys` `prob`로 줄을 세운다(그 정렬은 확인 안 함 —
    PRTS 「取概率最高」와 같음). 피해 버프 `mantra_t_1`(`ON_TRIGGER_PALSY` → `AdvancedApplyDamage` ELEMENT)은 `disableOverride`라 만트라마다 하나씩 켜진다.
  - S2 의식 연계의 첫 탄은 S2 모드의 공식 투사체(`projectile_chr_mantra_s2`, 초당 10칸 — 추출 데이터 `shot`, 비고와 같음). upstream은 엔진 기본 탄(11)이었다.
  - S2 튕김의 다음 대상 = 2.0칸 안에서 아직 안 맞은 가장 가까운 적: 공식 클라에서 확인 → upstream의 추정 표시를 지움. 투사체 `projectile_chr_mantra_s2`의
    `BounceHitBehaviour.DoSelectTargetToHit`가 마지막 대상 자리에서 자기 선택기를 부르고, 그 선택기는 `NearestRangeSelector`(적·지상공중)로
    `DoFindTargets_DISPOSE`가 범위의 적을 그 자리와의 거리로 정렬(`LegacySort`, 자리를 잡은 비교 — 비교 함수 본문은 안 읽음)한 뒤 수를 자른다. 이 키트에 남은 추정은 없다.
  - 튕김 속도(2026-12-04, 공식 클라에서 확인해 고침): 튕김 탄의 `BouncedAdvancedMovement._speedAfterFirstReach` — S2 의식 연계 3.2칸/초(PRTS 비고와 같음),
    S3 침묵이 곧 진실의 넘친 마비 튕김 `projectile_chr_mantra_s3_2` **4칸/초**(전에는 PRTS 비고 「速度3.2」). 근거는 `fx.md` 「선발 만트라 키트 순간 이펙트」.
    golden: `diy-019`·`diy-020`, act3-roster `roster-023`. S2의 3.2는 2026-12-16부터 키트가 손 값 대신 투사체 기록 `shot.skills[1].bounce`를 읽는다(`sim.md`
    「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체); S3의 4(첫 구간 30)도 2026-12-16부터 버프가 쏘는 탄의 기록 `shot.emits`의 `bounce`·`speed`(같은 곳).
  - 넘친 마비가 튕김이 되는 때(2026-12-06, 공식 클라에서 확인해 고침): 보유자마다 버프 `mantra_s_3[enemy_trigger]`가 0.1초마다 돈다(부모
    `mantra_s_3[enemy]`가 `mantra_s_3[enemy_trigger].interval`을 0.1로 채움 — 데이터 키 없음; `Buff.Reset`의 블랙보드 `interval`, 처음 한 주기 기다림,
    `PrecisePeriodicTimer`는 나머지를 넘김). 쉬는 중이면 넘친 마비가 있는 첫 틱에 하나를 보내고 한 차례를 시작한다; 차례 안에서는 틱마다 `time`에
    0.1을 더하다가 `time` > `interval_projectile_trigger`(1.5, `MathUtil.GT`는 1e-5 여유라 1.6이 처음 넘음)이면 0으로 되돌리며 다음 하나를 보내고,
    남은 게 없으면 차례를 끝낸다. 그래서 튕김은 보유자가 범위에 든 때부터의 0.1초 격자에서 **1.7초 간격**이고, 차례 중에 새로 넘친 마비는 그 검사를
    기다린다(전에는 얻자마자 하나·1.5초마다, 새로 넘치면 곧바로). 떠날 때·쓰러질 때·스킬이 끝날 때 남은 것은 모두 한꺼번에(`ON_BUFF_FINISH`, 그대로).
    튕김 탄 `projectile_chr_mantra_s3_2` 자체는 튕김 사이에 기다리지 않는다: `BouncedAdvancedMovement`의 대기 = 블랙보드 `delay` 또는
    `_delayToBounce`(0), `SelectorHitBehaviour._interval` 0.5는 `_onlyCheckHitWhenReachTarget`이면 안 쓰이고(`checkHitWhenTick` 거짓, 닿을 때만
    `DoSelectTargetToHit`), `BounceHitBehaviour._perDamageInterval` 0.05는 `_bounceTimesAsDamageTimes`(꺼짐)일 때만 쓰인다 — 문구 「跳跃间存在短暂间隔」은
    위 1.7초다(추론). 재발 방지: `test/content/op_mantra.test.js`(두 S3 시험: 첫 트리거·1.7초 간격·차례 안의 대기). golden: `diy-019`·`diy-020`,
    act3-roster `roster-023`.
  - 보유자 첫 타격은 트리거 다음 틱(2026-12-06, 공식 클라에서 확인해 고침): 튕김 탄 `projectile_chr_mantra_s3_2`의 첫 구간은 보유자에서 보유자로(`_useTargetAsStartPoint`, `_speed` 30) 날아
    첫 `OnTick`에 닿는다 — `AdvancedMovement.OnTick`이 움직인 뒤 `DoCheckReached`. 그 탄은 보유자의 버프 틱 안에서 만들어지므로(`BattleController.CreateProjectile` →
    `Projectile.Init`, 즉시 틱 없음) 그 프레임 처음에 `ObjectManager.OnFixedUpdate`가 `validAndBorned` 개체를 베껴 둔 목록에 없어, 첫 틱은 다음 프레임이다(투사체는
    `OnLateTick`을 덮어쓰지 않음). 그래서 보유자 타격·첫 튕김 출발이 트리거보다 한 틱 늦다(전에는 트리거 그 틱). 키트는 첫 구간을 실제 투사체(`battle.addProjectile`,
    속도 30)로 보내 엔진의 「쏜 다음 단계부터 난다」(`projectiles.js`)를 탄다. 재발 방지: `test/content/op_mantra.test.js`(S3 둘째 시험의 첫 구간 틱 단언).
- 이펙트·공격 타이밍·투사체·스킬 시전 데이터: EN 클라에서 뽑음(2026-11-03, `tools/local-extract/add_operator.py --id char_4204_mantra`). 재능 1 피해는
  공식 이펙트를 그린다: 템플릿 `mantra_t_1`(ON_TRIGGER_PALSY)의 `mantra_bounce_hit_01`을 마비가 끊은 적에게(키트 피해 `moment` → `render/fx/kitofficial.js` `hit`).
  키트 사건 `mantraGate`·`mantraGrant`·`mantraArc`는 지금 절차 이펙트(`render/fx/kinds.js`). 그녀의 맞춤 트리거 소리 6개(`mantra_t_tile`·`mantra_s_1_proj_*`·
  `mantra_s_2_proj_*`·`mantra_s_3_element`)는 아직 안 울린다(`test/audio-bank-coverage-list.js` `todo`). 화면 확인 전.
- 테스트: `test/content/op_mantra.test.js`(11 — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 실제 매치 경로 하나), 선발 수를 세는 테스트 13 → 14명(설정 가능한 오퍼레이터 수의 범위 `test/match/potential.test.js` 110~135), golden
  `diy-019`(그녀의 칸이 함께 실림)·`diy-020`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 스테인리스·하루카·나이팅게일 (2026-11-03, 관리자 결정)
- 관리자 결정 2026-11-02(새 시즌 알려진 명단의 upstream 선발 키트를 차례로 넣고 지금 시즌에도 공개)·2026-11-03(될 수 있으면 묶어서): 선발에 스테인리스(白铁
  `char_4072_ironmn`, 6성 서포터 기능공)·하루카(遥 `char_4202_haruka`, 6성 서포터 비호자)·나이팅게일(夜莺 `char_179_cgbird`, 6성 메딕 멀티 타겟 메딕)을 넣는다
  (`LOCAL_DIY_PICKS` 끝). 한 묶음으로 넣은 까닭: 스테인리스 S3의 게(글룸핀서호 - 프로토타입)를 자동 발동이 적으로 세는지 한 번에 확인(하루카 키트에 그 표시가
  있었음), 나이팅게일은 단순해서 얹음. 셋 다 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`): 스테인리스 · 극한 화력 · 고효율 보급 ·
  글룸핀서호 - 프로토타입, 재능 전장 엔지니어 · 경비 절약, 모듈 글룸핀서호 - 크롤러(CRA-X) · 하이버리의 낙인(CRA-Y), 소환물 스테인리스™ 멀티 플랫폼 ·
  글룸핀서호 - 프로토타입 / 하루카 · 밤의 파울비스트 · 틈새의 반딧불 · 늦여름의 린수, 재능 빛나는 비눗방울 · 솟구치는 불꽃, 모듈 뒤늦은 기념(BLS-Y) /
  나이팅게일 · 치료 강화 γ · 아츠 실드 · 성역, 재능 하얀 악마의 가호 · 덧없는 환상, 모듈 '갇혀버린 희망'(RIN-X) · '밤의 노래'(RIN-Y), 소환물 환영.
- 데이터: CN 표 그대로. 맹약: 스테인리스 빅토리아(`victoriaShip`), 하루카(소속 태그 `higashi`)·나이팅게일(국적 없음)은 이번 시즌 핵심 맹약이 없어 협방(`emptyShip`).
  소환물 4(환영, 장치 셋) — 웹 모델이 없어 EN 클라에서 뽑음(`tools/local-extract/extract.py TOKEN_SPINES`).
- 키트·테스트: upstream 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`)의 `op-ironmn.js`·`op-haruka.js`·`op-cgbird.js`와 테스트 셋. 그 뒤 upstream이 이 파일들을
  바꾼 커밋은 없다. 나이팅게일 키트는 upstream 샤이닝 키트(`op-shining.js`, 우리 선발 아님)의 도우미 둘(사거리 오라·보호막)을 가져다 써서 그 둘만
  `kits/shared/barrier.js`로 옮겼다. 바꾼 것:
  - **게를 적처럼 세는 자동 발동**(공식 클라에서 확인 — `sim.md` 「스킬 범위 발동」의 게 줄): 게 토큰 프리팹이 `_sideType` ENEMY·`_category` DEFAULT라 자동
    조작 상자의 적 옵션에 걸린다 → rangeId 상자는 치유 스킬도 게를 세고, rangeId가 없으면 게를 치는 유닛(공격 상태)이 켠다. 엔진 `skills.js _allyTargetIn`.
    upstream의 「치유 스킬·자기 공격 아닌 스킬은 빼고 키트가 `allyTargets`로 고름」(그쪽 관리자 규칙)과 하루카 키트의 `allyTargets: false` 셋은 받지 않음.
    시험은 스테인리스 테스트의 새 줄(백철 S3·나이팅게일 S3 y-4 상자·하루카 S1은 켜지고, 나이팅게일 S1은 환자가 없어 안 켜짐 — 엔진 변경 없이 실패하는 것 확인).
  - 하루카 S3(rangeId y-8)·나이팅게일 S3(y-4)의 자동 발동: 데이터 `DEFAULT` + 그 상자. upstream 테스트의 `ACTIVE_RANGE`(그쪽 관리자 규칙 — 나이팅게일 S3는 「상자
    안 다친 아군」)를 고침: 나이팅게일 S3도 상자 안 **선택 가능한 적**이 있어야 켜진다(치유 스킬도 적을 셈 — 위 규칙). 하루카 S1·S2, 나이팅게일 S1·S2(AUTO)는
    그대로.
  - 하루카 S2 틈새의 반딧불의 추가 아츠 피해 대상 순서: 스킬 프리팹 `skchr_haruka_2`의 능력 `ExtraSelect` 선택기가 `_postFilter` HATRED_DES(4)라
    도발 높은 적, 그다음 출구에 가까운 적(`Enemy.get_hatred` — `sim.md`에 이미 있는 정의). upstream은 「치유 대상에 가까운 순」 추정이었다. 테스트에 도발이
    높은 먼 적을 하나 더해 확인. 같은 위협도의 순서(출현 순)는 그 정의대로 [추정·엔진].
  - 나이팅게일 S2 아츠 실드: 보호막마다 버프 `cgbird_s_2` 하나(템플릿 `shield_magic` — 아츠 피해 `BlockDamage`, 0이 되면 `FinishBuff`)에 마법 저항 속성
    (`attributeType` 3, 블랙보드 값)이 함께 들어 있고 덮어쓰기 그룹은 DEFAULT(`maxStackCnt` 1) — 그룹에서 큐 순서로 끝나지 않은 첫 버프만 켜지므로
    (`Buff.OverrideGroup._DoUpdateInternal`, 위 「선발 추가 만트라」와 같은 근거) 저항 보너스는 보호막이 하나라도 남아 있는 동안 하나: 공식 클라에서 확인 → upstream의 추정 표시를 지움(동작 같음).
- 하루카의 비눗방울은 그녀가 떠나도 남는다(공식 클라에서 확인, 2026-11-03): 재능 능력(`Talents/1`)의 버프 `haruka_t_1`는 수명 `INFINITY`, 버프 템플릿에
  주인 쪽 이벤트가 없고, 능력은 제 주인에게 건 패시브 버프만 들고 있어(`Ability.m_passiveBuffUids`) 남에게 준 버프를 주인 퇴장 때 걷는 길이 없다.
- 키트 주석에 남은 추정:
  - 스테인리스 장치 재고: 배치마다 재능 +cnt(`charge_token[born]`, ON_OWNER_BORN), 그 뒤 CRA-X의 특성 능력이 붙으며 +1(`trigger_charge_token`), 상한 cnt + CRA-X 1, 상한을 넘는 수는 버림(`Deck.TokenCard.Recharge`가 상한으로 자름) — 공식 클라에서 확인(2026-11-11, 차례는 로베르타 줄). 배치 전 카드에서 도는 CRA-X 한 번은 배치 때 상한에 묻힌다.
  - 게가 SP를 받는 공격: 게를 고른 평타만이 아니라 우리 편의 모든 적 선택자(범위 스킬·스플래시·소환물 공격)가 게를 고른다 — 공식 클라에서 확인
    (2026-11-11, `TargetOptions.VerifyTarget`은 유닛의 `_side`만 봄; 관리자 결정 2026-11-11 「공식대로」, 엔진 변경은 `sim.md` 「스킬 범위 발동」 게 줄).
    게는 `untargetable` 대신 `enemyCamp` 깃발로 적의 선택에서 빠진다.
- 쓰러진 소환물의 복귀(관리자 결정 2026-11-03 「공식대로」, 공식 클라에서 확인): 위수협의 자동 배치(`AutoChessBattleTrigger._TryDeployAvailableCharacter`)는
  정비 때 놓인 말마다 그 카드의 `readyToSpawn`을 묻는다 — 토큰 카드(`Deck.TokenCard`)는 최대 배치 수 미만, 그리고 기본 카드 검사: 숨김 아님(남은 장수
  `remainingCnt` > 0, 주인 생존 `m_hostIsAlive`), 상태 READY·QUEUING(재배치 시간이 지남), DP 충분 — 이면 `_AutoDeploy`가 `freely: false`로 한 장을 쓴다.
  장치 셋·환영·사일런스 드론·망의 바둑돌 모두 카드 정책 `DEFAULT`(토큰 프리팹 `_cardPolicy` 0). 그래서 스테인리스 장치·나이팅게일 환영은 **재고 하나를 쓰고
  DP를 내며 재배치 시간 뒤, 주인이 서 있을 때만** 자기 칸에 돌아온다. 바꾼 것: 나이팅게일 환영이 그녀가 쓰러져 있어도 돌아오던 것(upstream) → 그녀가
  다시 설 때까지 기다림(사일런스 드론·스테인리스 장치와 같음). 떠난 토큰의 카드 장수는 어떤 이유로 떠나도(쓰러짐·철수·발동 소모) 돌아오지 않는다
  (2026-11-11 공식 클라에서 확인): `BattleController.OnCharacterFinished` → `Deck.RecycleCard` → 카드의 `OnRecycle` — `Card.OnRecycle`은 재배치 타이머만
  다시 걸고, `TokenCard.OnRecycle`은 필드 수(`m_spawnedCnt`)만 줄인다; 위수협 모드(`AutoChessGameMode`)는 카드 회수 훅을 덮어쓰지 않는다. 장수는
  `Card.Draw`가 무한 카드(`isInfinity`)가 아니고 무료 배치(`freely`)가 아닐 때 하나 줄인다. 그래서 망의 바둑돌도 복귀 때 재고 하나를 쓴다(관리자 결정
  2026-11-11 「공식대로」 — 아래 「망」 줄).
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD 데이터: EN 클라에서 뽑음(2026-11-03, `tools/local-extract/add_operator.py --id …` 세 명 한 번). 장치 이펙트
  (`token_ironmn_pile*`)는 공용 토큰 팩에서, 나이팅게일 S1의 `common_ignite_support`는 공용 번들에서 따로(`fx_extract.py --pack`). 화면 확인 전.
  하루카 비눗방울 깨짐의 `haruka_talent_02_hit`·스테인리스 장치 회수의 `ironmn_beidong_buff`는 2026-11-03부터 그린다(`fx.md` 「모듈 장비 배치 이펙트·선발 키트
  순간 이펙트」 — 회수 사건은 `spGift`에서 `kitHit` `ironmn_t_2`로).
- 테스트: `test/content/op_ironmn.test.js`(13)·`op_haruka.test.js`(10)·`op_cgbird.test.js`(11) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 소환물, 실제 매치 경로 하나씩(upstream 테스트에 없어 더함);
  선발 수를 세는 테스트 14 → 17명(소환물 6 → 10, 폼 85 → 94), golden `diy-021`~`diy-026`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 페넌스·로고스·비비아나 (2026-11-03, 관리자 결정)
- 관리자 결정 2026-11-02(새 시즌 알려진 명단의 upstream 선발 키트를 차례로 넣고 지금 시즌에도 공개)·2026-11-03(될 수 있으면 묶어서): 선발에 페넌스(斥罪
  `char_4065_judge`, 6성 디펜더 불굴자)·로고스(逻各斯 `char_4133_logos`, 6성 캐스터 코어 캐스터)·비비아나(薇薇安娜 `char_4098_vvana`, 6성 가드 아츠 파이터)를
  넣는다(`LOCAL_DIY_PICKS` 끝). 한 묶음으로 넣은 까닭: upstream의 순서형 피해 판정 커널에 묶인 7명 중 셋 — 커널 직전 판을 우리 `damage.js`로 돌릴 때 같은 덫·같은
  피해 경로를 한 번에 대조. 셋 다 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`): 페넌스 · 최종 판결 · 결의에 찬 고행 · 고난 극복,
  재능 율법 수호자 · 가시의 고리, 모듈 계속되는 가시밭길(UNY-X) · '무죄'(UNY-Y) / 로고스 · 몰망 · 제유 · 확장 시야, 재능 어휘의 진화 · 영혼을 도려내는 말, 모듈
  협곡에서 온 필통(CCR-Δ) · 《의미 범주 백과사전》(CCR-Y) / 비비아나 · 찰나의 그림자 칼날 · 촛불의 그림자 · '명멸', 재능 캔들라이트 · 노바, 모듈 눈이 닿지 않는
  곳(AFT-D) · '마지막 한 줄'(AFT-Y).
- 데이터: CN 표 그대로. 맹약: 페넌스 시라쿠사(`siracusaShip`), 비비아나 카시미어(`kazimierzShip`), 로고스(소속 태그 로도스·엘리트·바벨)는 이번 시즌 핵심 맹약이
  없어 협방(`emptyShip`). 소환물 없음.
- 키트·테스트: upstream 커널 직전 판(`9a3a12ee9^`)의 `op-judge.js`·`op-logos.js`·`op-vvana.js`와 테스트 셋. 커널 직전 판은 우리 `damage.js`의 `dealDamage`로
  돌고, 실패한 6개는 모두 우리 규칙·엔진과 다른 테스트 쪽이었다(피해 경로 차이 없음). 바꾼 것:
  - **자동 발동**(`sim.md` 「스킬 범위 발동」·「중장 스킬 공식 TAKE_DAMAGE」): 페넌스 S2·S3는 중장 TANK 행 `TAKE_DAMAGE`(upstream 테스트의 「중장 예외 →
    DEFAULT」는 그쪽 관리자 규칙 — 관리자 결정 2026-10-28로 예외 없음). S3는 SP를 채우는 피격이 바로 켬(사거리 무관). 로고스 S3는 데이터 `DEFAULT` + rangeId
    3-4 상자(upstream 테스트의 `ACTIVE_RANGE`). 비비아나 S3는 **모든 시전이** 데이터 `DEFAULT` + rangeId 1-1 상자: 공식 `_DefaultTriggerSkill`은 스킬 데이터의
    rangeId를 보고(공식 클라에서 확인), 둘째 시전부터의 3-2는 모드 4의 범위라 상자를 바꾸지 않는다 → upstream의 「첫 시전 뒤 3-2에서 `ACTIVE_RANGE`」(그쪽 관리자
    규칙)를 지움.
  - 페넌스 재능 1 보호막은 **다른 보호막을 다 쓴 뒤에** 깎인다: PRTS 「生效优先级为-1000」, 공식 클라는 버프를 우선순위 내림차순·같으면 얻은 순으로 돌린다
    (`Buff.CompareTo`, 공식 클라에서 확인). 엔진 버프 목록이 사건 우선순위(`prio` −1000)대로 줄 서 다른 보호막 뒤에 깎임(2026-12-12부터 — 전에는 깃발 `shieldLast`; sim.md 「버프 끝 표시와 다음 버프 검사」 버프 목록의 차례).
    upstream은 엔진 순서(먼저 얻은 순)로 두고 추정 표시.
  - 페넌스 재능 2 가시의 고리의 반사 피해는 **적의 회피에 걸린다**: 공식 `InverseDamage`가 만드는 조정값은 `ignoreMissFlag`·`ignoreCancelReasonMask`가 0(공식
    클라에서 확인 — 레이드 「碎铳之簧」 반격과 같은 결론, `sim.md`). upstream은 「호시구마 반격처럼 회피 불가」 추정.
  - 페넌스 S1 대상이 사라진 시전: 엔진 규칙 그대로(`ai.js dropNextAttack` — 헛친 휘두름은 소모, 다시 고르는 공격이 아무도 못 찾으면 충전 반환). upstream 주석의
    「근접 시전과 공격이 한 틱에 끝나 반환 미구현」은 휘두름 모델 이전 이야기라 지움.
  - **로고스 재능 1 어휘의 진화의 추가 타격은 투사체**: charpack 재능 버프 `logos_t_1`의 블랙보드가 투사체 `projectile_chr_logos_t`(PARACURVE, 초당 8칸)와 능력
    `LogosT1Attack`을 이름으로 주고, 그 능력의 선택기는 `RandomSelector`(적, 지상·공중, 하나)·`_excludeTarget` 꺼짐 → 사거리 안 선택 가능한 적 중 무작위,
    방금 공격한 적도 뽑힘(upstream 추정 표시를 지움). 피해는 쏠 때의 공격력(`_cacheAtkToActions`), 맞을 때 법술 피해 + 정지. upstream은 즉시 타격.
    (2026-12-15, 공식 클라에서 확인) 템플릿 `logos_t_1`은 `Dice`(확률 `prob`) 한 번 뒤 `EmitProjectileUseAbilitySelector`가 블랙보드 `emit_count`번 쏜다
    (`Execute`: 발사마다 선택기를 새로 돌림) — CCR-Y 3단계의 `emit_count` 2는 한 번 굴려 두 발, 발마다 따로 뽑은 대상(전: 「두 번 실행」 备注대로 발마다 따로 굴림).
    출발 점은 노드의 `_mountPointGroup`(RANDOM, SPECIAL_0~5 — 그의 둘레 여섯 점)에서 발마다 전투 난수로 하나(`MountPointGroup.GetNextMountPoint`, 대상
    뽑기 뒤), 그 점에서 대상의 명중점으로 기록의 속도로 난다(`sim.md` 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체). CCR-Δ 2단계부터의 템플릿
    `logos_e_002_t_1`(모듈 프리팹 `logos_equip_1_*_p2`)도 같은 투사체·같은 여섯 점.
    탄은 쏜 뒤 0~0.3초 사이 고르게 늦게 태어난다(2026-12-26, 공식 클라에서 확인; 전: 곧바로): 투사체 프리팹의 `_randomDelayToBorn` 0.3 —
    `Projectile._InitInline`이 발마다 전투 난수로 하나 뽑아(점 뽑기 뒤) 그 프레임 수(반올림, 적어도 하나)만큼 전투 코루틴으로 기다린 뒤
    `OnProjectileBorn`(시작 이펙트·쏘는 소리·그 다음 프레임부터 비행). 공격력·출발 점은 쏠 때의 것이고, 기다리는 동안 그가 쓰러져도 태어나며,
    대상이 쓰러졌으면 태어나기는 하되 아무도 맞히지 않는다. 공격이 쏜 것은 다음 걸음부터 세고 S1의 처치가 쏜 것(버프 트리거, 자기 틱)은 한 프레임 이르다.
    값은 자료(`shot.emits` 기록의 `born`, `op_projectiles.py`)에서 읽는다. S1 후속탄 `projectile_chr_logos_s1_2`에는 그 칸이 없어 곧바로 태어난다.
    재발 방지: `test/content/op_logos.test.js` 「each shot is born 0–0.3 s after it is fired」.
  - **로고스 S1 몰망의 후속 타격**: 버프 `logos_s_1[kill]` 순서 = 처형 → 적이 **쓰러졌을 때만**(`CheckUnitAlive` → `IfNot`) 재능 1 굴림(`TriggerBuffsByKeys`) →
    쓰러진 적의 명중점에서(노드 `_hookStartPoint` → 버프 주인, `_mountPoint` HIT; 2026-12-15부터 — 전: 적 발밑) 투사체 `projectile_chr_logos_s1_2`(PARACURVE, 초당 3칸 — 자료 `shot.emits`)가 사거리 안 무작위 적(`LogosS1KillAttack`, `RandomSelector`)의 명중점으로 남은 HP만큼
    법술 피해. upstream은 버틴 적(불사·횟수 제한)에게도 후속 타격을 즉시 쐈다.
  - 로고스 S2 제유의 고정 공격은 투사체 없는 즉시 타격: S2 모드 공격 능력에 투사체 키가 없다(upstream 「조준 광선」 추정 → 확인).
  - 로고스 S2의 휘두름 시점: S2 모드 공격 능력은 클립이 없고 `_preDelay` 0.466초뿐 — 엔진이 클립 없는 공격으로 휘두름 시작 0.466초 뒤에 친다(sim.md 「일반 공격 타이밍」 클립을 틀지 않는 능력).
    키트는 「간격 0.5초 고정」만 맡는다: 휘두름 길이를 0.5초로, 다음 휘두름을 앞 휘두름 시작 0.5초 뒤에(공격 속도 무관).
  - 로고스 S3 확장 시야가 늦추는 투사체는 적 쪽 투사체 전부: 스킬 프리팹 `ProjectileAura` 검사기가 적 쪽만 보고 종류·키를 거르지 않는다(upstream 추정 → 확인). 늦춰진 탄의 수명·이동 조정 가능 여부는 `sim.md` 「`moveScale`」.
  - 비비아나 재능 2 노바의 근접 전용 보호막: 적 콘텐츠가 직접 쏘는 투사체(가상적 비행기 폭탄·리더 곡사 등)도 원거리 경로로 셈 — 엔진이 투사체가 맞을 때 준
    피해에 `isProjectile`을 붙인다(`projectiles.js landing`, `damage.js`; PRTS 작전 기제 「有弹道的攻击固定为10，无弹道的攻击固定为01」). upstream은 엔진 사격만
    표시하고 나머지는 근접 추정. 이그제큐터 디 엑스 포에데레 S2의 회피도 읽는다(`sim.md` 「적 투사체·공식 바인딩용 이벤트 필드」 「피해의 공격 경로」).
  - 테스트 쪽: 비비아나 테스트의 칸 번호를 열 수 21 고정 → `COLS`(우리 넓은 판), 로고스의 枯朽之种 시험을 우리 모델(자폭이 일반 공격 — 휘두름 동안은 표적이 되는
    적)로 다시 씀. 셋 다 실제 매치 경로 시험을 더함(upstream 테스트에 없음).
- 남은 추정: 로고스 S3 [추정·엔진: 그가 쓰러질 때 늦춘 투사체를 지우는지 — 스킬 버프의 끝(`CheckCanUseAtkOrCbt` 갈래)이 쓰러짐에서 어느 쪽을 타는지 안 읽음;
  지금은 지우지 않음(무장 해제와 같음)].
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD 데이터: EN 클라에서 뽑음(2026-11-03, `tools/local-extract/add_operator.py --id …` 세 명 한 번). 화면 확인 전.
  키트 순간 이펙트(장벽 시작·깨짐, 반사, S2 펄스, 처형, 두 투사체, 고정 선, 디버프, S3 끝, 근접 보호막)는 `fx.md` 「선발 페넌스·로고스·비비아나 키트 순간 이펙트」.
- 테스트: `test/content/op_judge.test.js`(10)·`op_logos.test.js`(15)·`op_vvana.test.js`(14) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 실제 매치 경로 하나씩(추출한 공격
  타이밍 뒤에는 「시전 뒤 N틱」이 아니라 「타격이 들어올 때까지」 기다림); 선발 수를 세는 테스트 17 → 20명(폼 94 → 103), 방향 슬롯 오퍼레이터 17 → 20.

## 선발 추가 벨로네·비이·지마 더 레이징 타이드·Mon3tr (2026-11-03, 관리자 결정)
- 관리자 결정 2026-11-02(새 시즌 알려진 명단의 upstream 선발 키트를 차례로 넣고 지금 시즌에도 공개)·2026-11-03(될 수 있으면 묶어서): 선발에 벨로네(贝洛内
  `char_4037_demetr`, 6성 가드 파이터)·비이(维伊 `char_4226_veen`, 6성 캐스터 미스틱 캐스터)·지마 더 레이징 타이드(怒潮凛冬 `char_1051_headb2`, 6성 가드
  어스셰이커)·Mon3tr(`char_4179_monstr`, 6성 메딕 체인 메딕)를 넣는다(`LOCAL_DIY_PICKS` 끝). 알려진 명단의 남은 upstream 선발 키트 넷을 한 묶음으로(같은 생성
  사슬·golden·선발 수 세는 곳). 넷 다 한국 서버에 있어 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`): 벨로네 · 가주의 여유 · 참모의 수단 · 청산,
  재능 패밀리의 수법 · 거리의 직감, 모듈 실용적인 도구(FGT-Y) / 비이 · '부르짖음에서 탄생하라' · '선혈로 정화하라' · '적철에 새겨라', 재능 '칼을 휘두르기 전에' ·
  전쟁 기술, 모듈 무기고(MSC-Y) / 지마 더 레이징 타이드 · 굽힘 없는 긍지 · 꺾임 없는 집념 · 거침없는 기세, 재능 소용돌이 치는 분노 · 만인의 해일, 모듈 언이슈드
  메달(HAM-X) / Mon3tr · 책략: 초연결 · 책략: 과부하 · 책략: 용해, 재능 자가 복구 · 전술 협동, 모듈 기억 파일(XAH-X).
- 데이터: CN 표 그대로. 맹약: 벨로네 시라쿠사(`siracusaShip`), 비이·지마(우르수스)·Mon3tr(로도스)는 이번 시즌 핵심 맹약이 없어 협방(`emptyShip`). 소환물:
  벨로네의 결속(`token_10065_demetr_dmtpos`, S3가 두는 자기 물건 — 손패 아님, Spine 없음·이펙트 `demetr_skill3_token_01`), Mon3tr의 재구성체(`token_10050_monstr_prosts`,
  손패 1, 모델은 EN 클라 토큰 팩 `btl_pfb_tokens_0`, 이펙트는 `btl_pfb_fx_token_1`).
- 키트·테스트: upstream 커널 직전 판(`9a3a12ee9^`)의 `op-demetr.js`·`op-veen.js`·`op-headb2.js`·`op-monstr.js`와 테스트 넷. 실패 6개(1·2·0·3)는 모두 우리 자동 발동·
  시전 시점과 다른 테스트 쪽이었다. 바꾼 것:
  - **자동 발동**(`sim.md` 「스킬 범위 발동」): 벨로네 S2는 데이터 `DEFAULT` + rangeId 3-13 상자(upstream 테스트의 `ACTIVE_RANGE`), Mon3tr S2는 `DEFAULT` + y-2
    상자(upstream `SKILL_RANGE`), S3는 `DEFAULT` + x-4 상자 — 치료 스킬도 상자 안 **적**을 센다(upstream 테스트는 적 없이 켬). S3의 상자 중심은 2026-11-15부터
    그녀가 아니라 **재구성체 칸**(그녀가 옮겨 갈 칸): CN 유저가 공식 규정에서 「재구성체 주변 3×3에 적이 오면 켜짐」을 겪었다는 관리자 전달(2026-11-15)을 따라
    두 시즌 모두, 그녀 주변 상자 대신(관리자 결정 2026-11-15). 기본 전략만이면 공식 클라는 그녀 칸이 중심(`get_gridPosition`)이고, 규정 메딕 줄
    (`ATTACK_RANGE_ALLY + SKILL_RANGE_ALLY`)은 CN 클라만 읽는다. 엔진 `skills.js` `triggerAt`(키트가 상자 중심을 줌). 재발 방지: `test/content/op_monstr.test.js`
    「S3 automatic cast」. 다친 아군만 있고 상자에 적이 없으면 켜지 않는다 — 관리자 잠정 판단(2026-11-15, 추정), 메딕 줄의 아군 조건은 넣지 않음
    (같은 시험 파일 S3 줄의 「an injured ally, no enemy」). 상자는 2026-11-17부터 **지상 적만** 센다: S3 공격은 지상 적만 치므로 공중 적만 든 상자에서
    켜면 칠 대상 없이 스킬이 돈다(관리자 결정 2026-11-17 — 기본 전략의 상자는 지상·공중을 다 센다). 엔진 `skills.js` `triggerProfile`(키트가 상자의 적 조건을 줌).
    재발 방지: 같은 시험 파일 「S3 automatic cast counts ground enemies only」. [화면 미확인: 공식 녹화]
    비이 S2·S3는 rangeId 없는 `DEFAULT` → 공격 상태가 되는 순간(적이 사거리에 들어올 때), 그녀의 공격과 저장 에너지 발사 **앞**이다(테스트의 시점을 그에 맞춤).
    비이 S1·지마 S2는 자기에게 거는 AUTO 스킬이라 SP가 차면 바로(키트 README 체크리스트 5) — 두 스킬 프리팹 모두 `_trigger` 탐색이 없다(공식 클라에서 확인).
  - **벨로네 패밀리의 수법은 벨로네마다 따로 쌓인다**: 버프 템플릿 `demetr_t1[def_dec]`가 층·남은 시간을 출처별로 읽고(`CheckContainsBuff`·
    `AssignBuffBlackboardFromOthers`의 출처 거르기), 방어력 감소인 파생 버프 `demetr_t1[def_dec_core]`는 적마다 하나(`priorityBBKeys` def)라 가장 큰 감소만 듣는다
    (PRTS 「多个贝洛内之间的【手段】间仅防御减少量最高者生效」, 공식 클라에서 확인). 정지(停顿)는 누구든 S2 상한에 닿아 있는 동안. upstream은 층을 함께 쌓고
    큰 쪽 값으로 두고 추정 표시. 같은 판에 벨로네 둘은 공유 필드에서만.
  - 벨로네 S1 가주의 여유의 둘째 타격은 첫 타격 0.2초 뒤(스킬 프리팹 `MultiMeleeAttack` `_additionalTimes` 1·`_waitAttackEventForAllAttacks`, 클립 Skill_1의
    OnAttack 0.233·0.433초 — 헬라그 S1과 같은 꼴). upstream은 두 타격을 한 번에.
  - 벨로네 S2 참모의 수단의 공격은 투사체(`projectile_chr_demetr_s2`, 초당 10칸 — 추출한 S2 모드 사격)로 날아가 닿을 때 맞힌다(티피와 같은 꼴, `sim.md` 「오퍼레이터
    공격 형태」). upstream은 즉시 타격(추정 표시).
  - 벨로네 S3 청산이 끝나 돌아올 때(2026-11-11, 공식 클라에서 확인 — `DemetrS3CastSkill._RespawnToLocatedPos`): 정위치 칸에 서 있거나 그 칸에 자기 결속이 있으면
    그 자리에서 `RespawnEnd` 능력을 시전하고, 아니면 강제 철수. 시전 동안(클립 `Skill_3_ReStart_Begin` 0.2초 — `_timeMode` 0·`_maxAnimScale` 1이라 그의 공격 시간이
    더 짧을 때만 그 시간, `AbstractAnimatedAbility.UpdatePlaybackSpeed`) 버프 `demetr_s3[respawn_end]`(`BuffToOwnerDuringAbility` 시전 시작 → 시전 끝)로 무적·저지 없음·
    SP 회복 정지·스킬 사용 불가·기절과 빙결 면역(`abnormalImmunes`·`abnormalAntis`), 공격 없음. 시전 끝(`ActionToOwner` ON_CAST_END)에 결속을 거두고 정위치로 다시
    배치(SP 비움, 실패하면 즉사 — 결속이나 그가 칸을 지키므로 일어나지 않음)하며 보호도 그때 끝난다: 옮긴 뒤에는 보호가 없다. 이펙트·소리(`demetr_s3[effect_1]`, 'teleport'
    `back`)는 시전 시작에 그가 선 자리에서. 2026-11-03~11-11에는 끝나는 순간 옮기고 그 뒤 0.5초 보호(upstream은 0.5초 불사).
  - 비이 S3 '적철에 새겨라'의 튕김: 이 탄이 **맞힌 횟수가 가장 적은** 적부터, 지금 맞은 적은 다른 적이 닿는 곳에 없을 때만, 같으면 가까운 순
    (투사체 `projectile_chr_veen_s3` `_sortTargetsByHitCountAsc`·`_allowRepetitionIfNoTarget`, 공식 클라에서 확인). upstream은 「아직 안 맞은 적 → 다른 적 → 같은 적」
    (순서를 추정 표시).
  - **비이 S3 튕김과 이네스 S3 회수는 투사체가 닿을 때 친다**(2026-12-17, 공식 클라에서 확인 — `BounceHitBehaviour.DoSelectTargetToHit`·`BouncedAdvancedMovement.OnInit`·
    `ChangeTraceTarget`, `SelectorHitBehaviour.OnProjectileReached`, `HitBehaviour.OnTriggerEnter2D`·`_DoTargetEnter`). 비이: 탄이 적에 닿으면 그 적을 치고(쓰러진 적은 안 침,
    `_dontHitWhenTargetDead`) 곧바로 그 자리에서 다음 적을 고른 뒤, 투사체 블랙보드 `delay`(스킬 `attack@delay` 0.4초)만큼 그 자리에 있다가 `_speedAfterFirstReach`(6, 기록
    `bounce`)로 다음 적의 맞는 점까지 날아가 닿을 때 친다 — 비고의 「弹射间隔0.5」는 이 0.4초와 짧은 비행이다. 2026-11-03~12-16에는 0.5초마다 튕김을 떠날 때 쳤고 그림은
    탄 속도 10으로 날았다. 이네스: 되돌아오는 영초(`projectile_chr_ines_guard_back`, 초당 10칸)의 원(프리팹 1.0 `_scaleble` × `projectile_range`)이 날아가며 처음 겹치는
    적을 그때 친다(최대 `max_target`, 한 번씩) — 2026-10-21~12-16에는 부르는 순간 길 위의 적을 한꺼번에 쳤다. 한 틱에 둘이 들어오면 머리에 가까운 쪽부터 [추정: 한 물리
    단계 안 트리거 사건 차례는 안 읽음]. 그림(2026-12-17): 비이의 사건 `veenBounce`는 탄이 닿을 때 기다림 `wait`(= `attack@delay`)을 싣고 나가고, 이네스의
    맞힘 이펙트는 칠 때마다 'dmg' 순간(`projectile_chr_ines_guard_back`, 회피된 것도)이다 — 부를 때 미리 돈 맞힘 목록(`hits`)은 지움(`fx.md` 「투사체 정지
    이펙트·스킬 투사체 명중」 끝 항목). 재발 방지: test/content/op_veen.test.js, test/sim/talent-shot-events.test.js
  - 비이 재능 2 전쟁 기술의 5초는 중첩마다 새로(`veen_t_2[damage]` overrideType STACK·`clearAllStackCntWhenTimeUp`·`refreshRemainingTimeWhenStackMax`, `Buff._AddStack`은
    남은 시간을 큰 쪽으로 — 공식 클라에서 확인). 그녀는 자기 표식이 있는 적을 고르지 않는다(모든 모드 공격 선택기의 `_buffKeyExcluded` `veen_t_2[damage]`, 출처 거르기).
  - 비이의 저장 에너지와 지마 S2 꺾임 없는 집념의 「둘째 시전부터」는 배치마다 처음부터: 공식은 배치마다 새 유닛(`sim.md` 「누가 막나」 주기 — `OnAllocate` →
    `Character.OnReset`)이고, 지마 S2는 능력 `ActiveOneOfBuffAbility`가 시전 수(`m_spellCnt`)를 센다(공식 클라에서 확인). upstream은 둘 다 추정 표시.
  - **Mon3tr 치료 연쇄는 치료가 닿을 때 이어진다**: 그녀의 치료는 투사체(`projectile_chr_monstr`, 초당 10칸)라 연쇄도 그 착탄에서 — 엔진에 프로필 `afterHeal`(공격
    치료가 대상에 닿고 그 직군 연쇄가 끝난 뒤, `ai.js doHeal`)을 더하고 키트가 거기서 연쇄를 시작. upstream은 공격 순간(투사체 비행 전)에 연쇄.
  - Mon3tr 재구성체: 퇴장하면 재배치 시간 뒤 자기 칸에 DP를 내고 다시 놓인다 — 이 모드의 놓은 소환물 복귀(위 「선발 오퍼레이터」의 망 바둑돌 복귀, 0.2초 루프
    `AUTO_TRIGGER_INTERVAL`; upstream은 0.1초, 추정 표시). 주변 아군 공격력 오라는 매 틱(재구성체 Talents/1 `AuraAbility`에 간격 필드 없음, `AuraAbility.OnTick`;
    upstream 0.1초, 추정 표시).
  - Mon3tr S3 책략: 용해의 路标形态 표식(2026-11-15 고침, 관리자 제보 「에벤홀츠 S2 소환물이 Mon3tr 원래 칸을 차지하면 돌아가지 못함」): 공식은 이동을 마칠 때
    원래 칸에 路标形态 재구성체를 둔다(PRTS S3 비고 「完成移动时在原位置部署另一个路标形态的重构体作为【返回】移动的标志物」; PRTS 재구성체: 무적, 어느 진영도 고를 수
    없고 저지 0). 시뮬은 그 표식이 판에 하는 일만 둔다: 그녀가 떠나 있는 동안 그 칸을 그녀 몫으로 잡아(`Battle.holdTile` → `isReservedTile`) 소환물·장치·재배치가
    그 칸을 못 쓴다 — 에벤홀츠 S2 旧日残影도 적이 선 그 칸에 놓이지 않는다. 그래도 돌아갈 칸이 막히면 그녀는 쓰러진다(같은 비고 「不能返回的场合（地块已不合法/
    标志物已不存在）自身将被击倒」). 2026-11-03~11-15에는 표식이 없어 그 칸을 다른 소환물이 차지했고 그녀는 제자리에 남았다.
    재발 방지: `test/content/op_monstr.test.js` 「S3 路标形态」.
  - 테스트 쪽: 넷의 upstream 테스트가 살아 있는 유닛을 `assert.deepEqual`/`equal`에 넘기던 곳을 id·`===` 비교로(CONTRIBUTING §6), 추출한 공격 타이밍·투사체 뒤에는
    「N초 뒤」가 아니라 「타격·치료가 들어올 때까지」 기다림. 넷 다 실제 매치 경로 시험을 더함(upstream 테스트에 없음).
- 남은 추정:
  - 벨로네 S1 둘째 타격 시점은 공식 클라에서 확인(2026-11-03, 위 「선발 추가 헬라그」와 같은 `_waitAttackEventForAllAttacks` — 클립의 다음 공격 이벤트); S3 이동은 클립 `Skill_3_ReStart_Begin` 끝(0.2초, `sim.md` 「즉발 스킬의 시전」, 2026-11-05 공식 클라에서 확인); 복귀 보호의 길이와 차례는
    위 「돌아올 때」(2026-11-11 공식 클라에서 확인).
  - 지마 S3 거침없는 기세: 망치 스플래시 몫은 블랙보드 `atk_scale_2`(없으면 `_splashAtkScale` 1) × 능력의 `atk_scale`(곱 — `MultiMeleeAttackWithSplashDmg.DoSetData`,
    2026-11-11 공식 클라에서 확인). 확산의 「인접」은 상하좌우 4칸(`Headb2AttackHighlandAOEBase._GetNeighborTiles`, 같은 날 확인 — 키트 그대로).
    그 `atk_scale_2`는 특성의 `attack@atk_scale_2`(0.5)다(2026-12-04, 공식 클라에서 확인 — 키트 그대로): 캐릭터 프리팹의 `UnitDataFlowConfig`가 셋째 스킬에만
    특성 `attack@atk_scale_2` → 스킬 블랙보드 `atk_scale_2`, 특성 `attack@ability_range_radius` → `ability_range_radius`(고지대 고르기 반경 1.0), 재능 1
    `attack@splash_atk_scale` → `splash_atk_scale_base`를 그대로 옮기고(`ASSIGN`), 스킬 버프 `headb2_s_3`이 시작 때 `splash_atk_scale` = base × `splash_atk_scale_bonus`를
    망치 능력 블랙보드에 쓴다. 망치 타격의 공격 종류는 `_attackType` 일반 + 동적(`ApplyDamage._SetAttackTypeByMainTarget`): 주 대상 타격은 普通伤害(NORMAL), 나머지와
    앞에 적이 없을 때의 모든 타격은 SPLASH(스플래시 쪽은 `APPLY_TO_HAMMER_SUBCLASS_SPLASH_TARGET` — 재능 1 `damage_scale`이 읽음). 키트는 주 타격 `isSplash` 없음·스플래시
    `isSplash`라 `damage.js isNormalDamage`가 그대로 가른다. 재발 방지: `test/content/op_headb2.test.js` 「S3 无可抵挡 …」.
    기절·빙결·수면은 스킬을 끝내고 남은 망치도 사라진다(2026-11-05, 공식 클라에서 확인): 망치 다섯은 묶음이 아니라 능력 하나(`headb2_s3`, `_additionalTimes` 4)라, `SkillState.OnTick` → `BasicSkill.InterruptIfNot`이 그 능력을 끊으면 다음 망치가 없고, 능력이 시전 중이 아니니 `BasicSkill.OnTick`이 스킬을 끝낸다(`rules/sim.md` 「즉발 스킬의 시전」의 순차 묶음과 다름). 끊겼을 때 표시·동작은 공식 화면과 대조 안 함.
- Mon3tr의 연쇄 튕김은 치료 금지(禁疗)·고립(孤立) 아군도 고르고 치료한다(2026-11-03, 공식 클라에서 확인): 그녀 치료 투사체의 튕김 선택기
  `ChainedSelectorWithFilter`는 `_ignoreHealFree`·`_ignoreAllyTargetFree`가 켜져 있고, 대상 검사(`TargetOptions`)는 그 옵션이 켜지면 禁疗(치료 목적일 때)·
  아군 대상 불가(이상 상태 `ALLY_TARGET_FREE`) 거름을 건너뛴다 → 엔진 `ai.js chainHealNext`의 옵션 `ignoreAllyTargetFree`(키트 `JUMP_OPTS`)로 孤立 아군을
  고른다. 禁疗 쪽도 같다: 옵션 `ignoreHealFree`로 `noHeal` 깃발 아군을 고르고 치료한다(2026-11-07, `rules/sim.md` 「치료 금지와 孤立」).
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD·모듈 배치 이펙트 데이터: EN 클라에서 뽑음(2026-11-03, `tools/local-extract/add_operator.py --id …` 네 명 한 번,
  `fx_extract.py --equips`). 화면 확인 전. 미연결 이펙트 11줄·비이 저장 탄·`Charge` 클립은 2026-11-03에 이음(`fx.md` 「선발 벨로네·비이·Mon3tr 키트 순간 이펙트」); 소리(20)·클립(14)은 목록 시험의 todo.
- 테스트: `test/content/op_demetr.test.js`(12)·`op_veen.test.js`(9)·`op_headb2.test.js`(11)·`op_monstr.test.js`(11) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 실제 매치
  경로 하나씩, 벨로네 둘의 패밀리의 수법; 선발 수를 세는 테스트 20 → 24명(폼 103 → 115), 소환사 7 → 9(손패 시험에 Mon3tr), 토큰 모델 15 → 16, 방향 슬롯
  오퍼레이터 20 → 21(지마 S3 다섯째 망치).

## 선발 추가 슈·리·유넥티스·에벤홀츠 (2026-11-04, 관리자 결정)
- 관리자 결정 2026-11-02(새 시즌 명단의 upstream 선발 키트를 차례로 넣고 지금 시즌에도 공개)·2026-11-03(될 수 있으면 묶어서)·2026-11-04(새 시즌 핵심
  맹약 명단에서 새로 나온 upstream 선발 키트 열 명 가운데 실패가 적은 넷부터): 선발에 슈(黍 `char_2025_shu`, 6성 디펜더 가디언)·리(老鲤 `char_322_lmlee`,
  6성 스페셜리스트 상인)·유넥티스(森蚺 `char_416_zumama`, 6성 디펜더 결전자)·에벤홀츠(黑键 `char_4046_ebnhlz`, 6성 캐스터 미스틱 캐스터)를 넣는다
  (`LOCAL_DIY_PICKS` 끝). 한 묶음으로 넣은 까닭: 넷 다 손볼 곳이 자동 발동 덮어쓰기뿐이고 실패가 적었다(2·1·1·0). 이름·문구는 KR 공식 표 그대로
  (`tools/i18n/build-ko-diy.mjs`): 슈 · 은택 받은 초목 · 가득 쌓인 곡식 · 우거진 성쇠, 재능 백곡장청 · 천유사시, 모듈 '시간 제정에 관해'(GUA-X) / 리 · 일벌백계 ·
  축귀벽사 · 귀빈내방, 재능 화기생재 · 유비무환, 모듈 '길흉불문'(MER-X) · '단사선악'(MER-Y) / 유넥티스 · 경량형 도끼 · 위압적인 내려찍기 · 강철의 의지, 재능
  용감무쌍 · 임전무퇴, 모듈 주마마 공구 상자(HES-X) · '작고 못생긴 것'(HES-Y) · 유넥티스의 특별 한정 배지(RA-A) / 에벤홀츠 · 급속 변주 · 황량한 메아리 · 침묵의
  소리, 재능 셈여림표 · 꾸밈음, 모듈 오리지늄 주사위 수납함(MSC-X) · '음악이론 해설자'(MSC-Y) · 부패의 전승(MSC-D), 소환물 지난날의 잔상. 슈의 둘째 모듈
  (`uniequip_003_shu`)은 KR 서버에 아직 없어 이름·문구 넷을 KR 문체로 옮김(`tools/i18n/diy-ko-manual.json`, 「좋은 시절」(GUA-Y) — 같은 재능의 KR 문구 「천유사시」
  ·「피격 대미지 -15%」에 맞춤).
- 데이터: CN 표 그대로. 맹약: 슈(염국·세 `yan`·`sui`)·리(용문 `lungmen`) 염국(`yanShip`), 유넥티스 사르곤(`sargonShip`), 에벤홀츠(라이타니엔)는 이번 시즌 핵심
  맹약이 없어 협방(`emptyShip`). 소환물: 에벤홀츠의 지난날의 잔상(`token_10024_ebnhlz_rcube`) — 웹 모델이 없어 EN 클라에서 뽑음(`extract.py TOKEN_SPINES`).
- 키트·테스트: upstream 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`)의 `op-shu.js`·`op-lmlee.js`·`op-zumama.js`·`op-ebnhlz.js`와 테스트 넷. 바꾼 것:
  - 슈 S2·유넥티스 S2·S3의 자동 발동: 중장 행 `TAKE_DAMAGE`(`sim.md` 「중장 스킬 공식 TAKE_DAMAGE」, 관리자 결정 2026-10-28). upstream 키트·테스트의 「중장 예외
    DEFAULT」를 고침(페넌스와 같음).
  - 슈 S1 은택 받은 초목은 사리아 S1 급구와 같은 꼴: 데이터 `DEFAULT` + 스킬 범위 x-4에 HP 절반 이하 아군이 있으면 그 공격이 가장 낮은 아군의 치료가 된다(키트
    명세가 사리아 키트와 같음 — 공식 클라의 스킬 프리팹도 같은 것, 관리자 의견 2026-11-04와도 같음). 치료는 공격의 타격 시점에 들어간다(추출한 공격 타이밍).
  - 슈 재능 2 천유사시의 「세(岁) 오퍼레이터 4명」: charId 목록 대신 소속 태그 `sui`(`kits/shared/powers.js hasPower`, `sim.md` 「진영 판정은 소속 태그」). 시험의 넷째
    세 오퍼레이터는 우리 선발에 없는 총웨 대신 망.
  - 슈 S3 우거진 성쇠의 파종 표식: 적에게 붙는 버프로 옮김. 공식은 표식 버프(`shu_s_3[enemy][mark]`)의 `ON_OWNER_ROOT_TILE_CHANGED`가 기준 칸이 바뀔 때마다
    표식 칸과의 거리를 보고(`FilterRootTileOffset` ≥ max_distance) 바로 되돌린다(`ForceSetToTilePosition`) — 적 자신의 이동 안이라, 그 적이 max_distance 칸에서
    한 틱을 끝내는 일이 없다. upstream은 슈의 스킬 틱에서 봤고, 유닛이 한 줄로 차례대로 도는 지금(`sim.md` 「유닛 틱 차례」)은 먼저 배치된 슈가 적보다 먼저 돌아
    한 틱 늦었다. 이제 표식 버프의 틱(적의 틱 안, 이동 뒤)에서.
  - 슈 S3 우거진 성쇠의 「땅 위 적」 셈(2026-12-12, 공식 클라에서 확인): 공식은 수를 칸 사건으로 센다 — S3 모드의 `EnemyListener`(`BuffToEnemyTileListener`,
    S3 시작에 `RefreshAttachListenerToTileAbility`가 씨 뿌린 칸을 `DoFarm`에서 옮겨 받고, 스킬 중 치유마다 그 칸에도 붙음)가 적의 기준 칸이 바뀔 때
    (`Enemy._UpdateCurrentTile`: 옛 칸 `RemoveEnemy` → 새 칸 `AddEnemy`) 나갈 때 `[enemy][leave]`(`[enter]`에 끝 표시 — 그 끝이 수 −1), 들어올 때
    UNIQUE `[enemy][enter]`(수 +1·표식)를 건다. 둘 다 그 순간 검사기(`_targetValidator`: 지상만 `WALK_ONLY`, 분류 DEFAULT — 소멸·은신은 안 봄)를 통과할
    때만이라, 칸 위에서 떠오른 적은 그 칸을 떠나도 셈에 남는다(스킬 끝까지 또는 쓰러질 때까지). 새로 듣는 칸(S3 시작, 스킬 중 새 파종)은 그 위의 적에게
    바로 `[enter]`(`AttachToTile` → `OnRefresh`). 수가 바뀌면 `[trigger]`가 슈의 다음 버프 틱에 `shu_s_3` ON_BUFF_TRIGGER — 층(min(수,
    `e_max_stack_cnt`))이 바뀌었을 때만 범위 안 오퍼레이터(직업 마스크에 TOKEN·TRAP 없음)에 `[refresh][buff]`. 층 버프 `[in_range]`는 S3 `Aura`가 범위 안
    모든 아군(소환물·고립 포함)에 들 때 붙이고 나갈 때·스킬 끝에 떼며, 값은 붙은 뒤 첫 버프 틱(ON_BUFF_LATE_ENABLE)에 읽는다 — 소환물은 다시 읽지 않아
    범위에 들어올 때의 값을 지닌다. 우리 키트(`op-shu.js listen`·`harvest`)는 슈의 틱에서 적마다 지난번 칸과 비교해 같은 사건을 내므로, 줄에서 슈보다
    먼저 도는 적은 그 틱에, 뒤에 도는 적은 다음 틱에 셈이 바뀐다(공식의 「다음 버프 틱」과 같음). 전에는 매 틱 씨 뿌린 칸의 지상·보이는 적을 세어 범위
    오퍼레이터에만 0.1초 버프를 다시 붙여, 0이 되면 0.1초 남고, 스킬 끝에도 남고, 소환물은 받지 못했다. 소멸 중인 적도 이제 센다(`OnDisappearChanged`는
    칸 목록에서 빼지 않음; 소멸 중 이동이 칸을 갱신하는지는 `UpdateCurrentTile`을 부르는 곳을 안 읽어 추론). 재발 방지:
    `test/content/op_shu.test.js` 「S3 离离枯荣: a ground enemy that entered a sown tile …」.
  - 슈 S3 우거진 성쇠의 「공격 시 치료」(2026-12-07 플레이 제보 「S3 공격 때 회복을 안 함」, 공식 클라에서 확인): 적을 치는 공격마다 S3 범위에서 HP 비율이
    가장 낮은 부상 아군 하나를 공격력만큼 치료하고, **슈 자신도 후보**다. upstream 키트는 자신을 빼서, 슈만 다쳐 있을 때(적을 막는 가디언에게 흔함) 공격해도
    아무도 치료하지 않았다. 공식: S3 모드 공격 능력의 `BuffToOwner`가 `shu_s_3[heal_in_attack]`을 슈 자신에게 걸고, 그 `ON_BUFF_START`의
    `CreateBuffUseAbilitySelector`(`_excludeTarget` 거짓)가 버프 주인(`Buff.OnStart` → `_RunActions`의 `setMeAsTarget`)인 슈의 자리에서 슈의 `Heal` 능력
    선택기를 돌려 찾은 대상에 `heal_on_start`(`ApplyHeal`)를 건다. 그 선택기는 `AdvancedSelector`(아군·`HP_RATIO_NOT_FULL_ASC`·대상 1, `_excludeOwner` 거짓) —
    적이 없을 때의 치료 공격(같은 모드의 `Heal` 능력)과 같은 고르기다. 그 치료에는 이펙트가 없다(템플릿 효과 키 없음, `Heal` 능력의 `shu_skill_03_hit`는
    치료 공격 자신의 것) — 공용 치료음과 숫자만. 재발 방지: `test/content/op_shu.test.js` 「S3 离离枯荣 (SKILL_RANGE …」.
  - 리 재능 1 화기생재의 「주위 8칸에 적이 하나뿐」: 템플릿 `lmlee_t_1`이 범위 x-4의 적 수를 센다(`CheckHasEnemyInRange` EQUALS cnt) — 그가 막는 적도 위치대로
    들어간다 → upstream 추정 표시를 지움(동작 같음). S3 귀빈내방의 밀치기 방향: 템플릿 `knockback[relative]`(`_useSourceDirection` false) — 리에게서 바깥쪽 →
    추정 표시를 지움(동작 같음).
  - 에벤홀츠의 저장 에너지는 본공격과 한 대상에(엔진의 미스틱 캐스터 규칙, 비이와 같음), 재배치 때는 0(공식은 배치마다 새 유닛 — 위 「선발 추가 벨로네·비이…」
    비이 줄). 엔진 `professions.js installMystic`의 같은 추정 표시도 지움.
  - 에벤홀츠 S2 황량한 메아리는 「대체」 시전(스킬 시전 데이터 `replace`, 능력 `Skill_2` 1초·타격 0.367초): 다음 공격을 스킬로 바꾸므로 공격 쿨다운(3초)을
    기다리고 잔상은 그 타격에 나온다. upstream 테스트의 「시전 즉시」를 그 타격까지 기다리게 고침.
  - 에벤홀츠 S1 급속 변주는 적이 사거리에 들어오면 바로 켜지는데, 그때 돌던 공격 쿨다운(3초 간격의 남은 몫)이 그대로라 첫 S1 공격이 그만큼 늦다. 공식은 S1 모드의
    공격 능력이 따로 쿨다운을 가진다 — 엔진이 유닛당 쿨다운 하나인 알려진 차이(`sim.md` 「일반 공격 타이밍」 「아직 공식과 다른 것」). 시험은 그 차이만큼 기다림.
- 공식 클라에서 확인해 고친 것(2026-11-11):
  - 리 S2 축귀벽사의 표식이 세는 타격: `lmlee_s_2[paper]` ON_TAKE_DAMAGE에는 피해 거르기 노드가 없고, 공식 클라는 대상에서 취소된 피해(무적·빗나감·
    회피·보호막이 다 막음)도 모든 버프의 ON_TAKE_DAMAGE를 돌린다(`Entity.OnTakeDamage` → `BuffContainer.OnTakeDamage`). 그래서 보호막이 막은 타격
    (전에도 셈)에 더해 **회피된 타격·무적인 적에 맞은 타격도 센다**. 원소 손상은 다른 길(ON_TAKE_DAMAGE 없음)이라 안 센다. 엔진은 `dealDamage`의
    취소 출구마다 훅 `voidHit`(이유 `why`: invulnerable·cancel·dodge·limit, 듣는 키트가 없으면 내지 않음)을 내고 리 키트가 그것도 센다.
  - 유넥티스 S2: 공식 `BlockedToggleChecker`는 적이 저지 목록에 들어올 때 `_buffsToBlockee`를 한 번 붙이고 빠질 때(또는 스킬 모드가 끝날 때) 뗀다.
    그래서 저지된 채로 무적 + 선택 불가가 된 적도 기절이 **남는다**. 엔진은 그런 유닛에 새 상태를 안 붙이므로 키트가 들고 있는 기절을 늘인다.
  - 에벤홀츠 S2 잔상 칸 순서: 스킬 프리팹 `EbnhlzS2SpawnTokenAbility` + `TileSelector`(`_filterType` 7, `_alwaysRandomInTheEnd`) — ① 적이 선 빈 칸을
    그 칸 적의 가장 높은 위협도(HATRED_DES = 엔진의 기본 오퍼레이터 대상 순서) 순 ② **그의 범위 안** 지상 적을 위협도 순으로, 각 적에게 가장 가까운
    칸(이미 고른 칸이면 건너뜀, 같은 거리는 앞 칸) ③ 남은 칸 무작위. 예전 키트는 ②를 필드 전체 적까지의 거리로 정렬했다. W S2와 같은 선택기
    (`kits/shared/tier1.js betterEnemyTiles`, 위 W 절).
  - 잔상은 정비 구역·장비 구역(`tile_achand`·`tile_acbag`)에 놓이지 않는다(2026-11-15 고침, 관리자 제보 「에벤홀츠 S2 소환물이 장비 구역에도 설치됨」):
    보스 필드의 시뮬 영역(0~5행)에는 정비 구역(0행)·장비 구역(1행)이 들어 있고, 그 타일은 레벨 표에 「높은 지형·전부 배치」로 적혀 있어 모든 자동 배치
    (`grid.canStand` — 소환물 칸·돌격 착지)가 빈 원거리 칸으로 봤다. 공식 `AutoChessBattleUtil.IsBattleField`는 정비 구역 타일을 전장에서 뺀다. 원인 제거:
    격자가 두 타일을 심해 구역처럼 실효 배치 NONE으로 읽는다(`server/sim/grid.js` `HAND_TILES` → `normalizeLegendEntry`) — 다른 키트의 자동 배치도 같이
    막힌다. 재발 방지: `test/content/op_ebnhlz.test.js`(두 시즌 모든 맵의 정비·장비 구역 타일 + 보스 필드 잔상).
  - 잔상: 공격의 `_selectTargetTiming` 1 BEFORE_SPELL_START — 0.93초 뒤 닿을 때 대상을 고른다(키트 그대로). 토큰 프리팹 `_category` 2 TRAP_OR_ITEM이라
    적 선택기(`_targetCategory` 1 DEFAULT)에 걸리지 않는다 — **적이 잔상을 노리지 않게** 고침(W 「적 방향」과 같음).
- 공식 클라에서 확인해 고친 것(2026-12-04): 리 S2 축귀벽사 — 리가 필드를 떠난 뒤(쓰러짐·철수 — 아래 둘째 항목)의 폭발은 **버프 없는 공격력**(기본
  공격력 × 练度)을 쓴다. 예전 키트는 마지막 틱의 공격력(버프 포함)을 썼다. 공식: 유닛이 끝나면 `Entity.OnFinish`가 `BuffContainer.OnOwnerFinish` 뒤
  `BuffContainer.Clear`로 버프를 차례로 끝내고(끝낼 때마다 그 버프의 속성 수정자가 빠짐), 리의 `lmlee_s_2[end]`가 끝나며 표식 `lmlee_s_2[paper]`를 끝내고,
  표식의 ON_BUFF_FINISH `EmitProjectile`(출처 = 리, 아직 null 아님)이 `projectile_chr_lmlee_s2`를 낸다. 그 투사체(`AttachToTarget` 즉시 도착)는
  다음 틱에 맞고, 피해(`RunePaper` = `RangedAttack`, `_useCachedAtkOnly` 꺼짐 → `ApplyDamage`)는 맞는 순간 출처의 공격력을 읽는다
  (`BattleUtil.CalculateDamageBySource`) — 그때 리의 버프는 다 빠져 있다. 출처가 회수돼 없으면 쏠 때 캐시한 공격력(`m_cachedAtk`)을 쓰는데, 캐릭터는
  `m_delayToRecycle` 뒤 회수된다. 재발 방지: `test/content/op_lmlee.test.js` 「S2 驱凶辟邪 bursts early」.
- 공식 클라에서 확인해 고친 것(2026-12-04, 둘째): 리 S2 축귀벽사 — ① **리가 어떤 까닭으로 떠나든 표식이 터진다**(표식 적을 저지하지 않은 채 철수해도). PRTS
  비고는 「저지하지 않고 철수하면 표식이 아무 효과 없이 사라짐」이라 키트가 그대로 따랐으나, 공식 길에는 저지를 묻는 곳이 없다: 철수(`Character.Withdraw` →
  `FinishMe`(이유 4·5·6))와 쓰러짐이 같은 `Character.OnFinish` → `Unit.OnFinish` → `Entity.OnFinish`로 가서 `BuffContainer.OnOwnerFinish`(이유별
  사건만 — 리 템플릿에 그 사건 없음)·`BuffContainer.Clear`를 부르고, 리의 패시브 `lmlee_s_2[end]`(능력 `PassiveS2`, 무한)가 끝나며 ON_BUFF_FINISH
  `CreateBuffToCertainSideUnits`(`_sideMask` ENEMY — 편 전체, 거르는 것 없음)가 모든 적에 `lmlee_s_2[remove]`를 붙이고, 그 ON_BUFF_START
  `FinishBuffsById`(`_checkBuffSource` 꺼짐)가 표식을 끝낸다. 스킬의 `BasicSkill.OnOwnerFinish`도 이유를 보지 않는다. 표식 적이 떠날 때(쓰러짐 말고도)도
  그 적의 `Clear`가 표식을 끝내 터진다 — 투사체가 `_stopIfTargetDead`·`_stopIfTargetDisappeared`에 `_alwaysReachInTheEnd`라 그 자리에서 닿는다.
  ② **모든 폭발은 표식이 끝난 다음 단계에 맞는다**: 표식의 ON_BUFF_FINISH `EmitProjectile`이 `projectile_chr_lmlee_s2`(`AttachToTarget`
  `_immediatelyReach`, 도착 검사는 투사체 틱)를 내고, 한 단계 안에 생긴 투사체는 다음 단계부터 돈다(`ObjectManager.OnFixedUpdate`). 키트는 표식이 끝난 그
  자리에서 피해를 줬다 → 투사체(`server/sim/projectiles.js`)로 내어 대상이 그때 선 자리(떠났으면 마지막 자리)에서 반지름 1, 공격력은 맞는 순간의 것(떠난
  뒤면 버프 없는 것).
  재발 방지: `test/content/op_lmlee.test.js` 「S2 驱凶辟邪 bursts early」(저지하지 않은 철수도 폭발, 다음 단계에 맞음).
- 공식 클라에서 확인해 고친 것(2026-12-04, 셋째): 리 S2 축귀벽사 표식이 끝나는 때 — ① **횟수 상한은 타격 때가 아니라 표식의 0.1초 검사에서 터진다**.
  타격 수는 `lmlee_s_2[count]`의 층이다: 표식 `lmlee_s_2[paper]`의 ON_TAKE_DAMAGE `CreateBuff`가 넘기는 블랙보드는 표식의 것이고(스킬 블랙보드 포함),
  `BuffContainer.EnsureOverrideGroup`은 STACK 묶음의 상한을 버프 블랙보드의 `max_stack_cnt`(없을 때만 `maxStackCnt` 1)로 잡아 층이 20·25에서 멈춘다;
  폭발 배율의 `ResetBuffAbilityAtkScaleWithBuffCnt`와 상한 검사 `FilterByBuffStackCount`(GE `max_stack_cnt`)는 둘 다 `Entity.GetBuffStackCount`(첫
  버프의 층)를 읽는다. 표식 프리팹(`BuffToCastTargets`)은 `triggerInterval` 0.1·`waitFirstTriggerInterval`이라 붙은 뒤 0.1초마다 ON_BUFF_TRIGGER
  → 상한이면 `FinishBuff`(`Buff.MarkFinish`) → 그 적의 `BuffContainer.Tick` 끝의 `_CheckFinishedBuffs`에서 끝나 폭발한다 — 키트는 상한 타격에서 바로
  터뜨렸다 → 표식을 대상의 버프(0.1초 `onTick`, 5초가 대상의 버프 틱에서 끝남)로 두고 상한은 그 검사에서. ② **리가 떠나거나 다시 쓰면 표식은 끝 표시만
  되고 그 적의 다음 버프 검사에서 끝난다**: `lmlee_s_2[remove]`의 `FinishBuffsById`는 `Buff.MarkFinish`만 하고(재시전의 `lmlee_s_2_finish_paper`도
  같은 템플릿 `[end]`), 끝 사건은 그 적의 다음 `_CheckFinishedBuffs` — 자기 버프 틱 끝(`BuffContainer.Tick`, 상태 기계 다음), 그보다 먼저 받는 피해
  (`BuffContainer.OnTakeDamage`)나 새 버프(`NewBuff` — 같은 적에 새 표식) — 에서 돈다. 그 적이 이 단계에 이미 돌았으면 다음 단계에 끝나 폭발은 그다음
  단계에 맞는다(키트는 리가 떠난 단계에 냈다). 끝 표시된 표식은 그 사이 타격을 세지 않는다(`BuffContainer.OnTakeDamage`가 끝난 버프를 건너뜀).
  2026-12-12부터 키트는 상한·떠남·재시전 모두 엔진의 끝 표시(`battle.finishBuff`)를 쓰고 폭발은 표식 버프의 끝(`onRemove`)이다 — 검사 자리는
  엔진의 것(sim.md 「버프 끝 표시와 다음 버프 검사」: 버프 틱 끝·새 버프·피해·떠남; 남이 붙이는 새 버프도 이제 본다). 전에는 키트가 버프 틱·피해·같은 적의
  새 표식만 흉내 냈다. 남은 차이는 엔진의 것(같은 절: 나머지 버프 그릇 사건 30여는 검사하지 않음 — 늦어도 그 적의 다음 버프 틱).
  재발 방지: `test/content/op_lmlee.test.js` 「S2 驱凶辟邪 bursts early」(상한은 0.1초 검사에서·층은 상한에서 멈춤, 떠난 뒤 끝 표시 → 다음 버프 틱, 끝 표시 뒤 피해로 바로 끝남).
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD 데이터: EN 클라에서 뽑음(2026-11-04, `tools/local-extract/add_operator.py --id …` 네 명 한 번). 잔상 이펙트
  (`token_ebnhlz_*` 7개)는 공용 토큰 팩 `pkgrps/btl_pfb_fx_token_0.ab`에서 따로. 화면 확인 전.
- 테스트: `test/content/op_shu.test.js`(10)·`op_lmlee.test.js`(9)·`op_zumama.test.js`(9)·`op_ebnhlz.test.js`(11) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 소환물,
  실제 매치 경로 하나씩(upstream 테스트에 없어 더함); 선발 수를 세는 테스트 24 → 28명(폼 115 → 127), 소환사 9 → 10, 토큰 모델 16 → 17. 유넥티스의 RA-A(생식 연산
  전용)는 편성에서 거부된다(`shared/diy.js validateDiyPicks`: 다른 게임 모드에서만 듣는 ISW·SO·RA 모듈, upstream 0.2.0의 그쪽 관리자 결정 — 우리 선발에서 처음). golden `diy-039`~`diy-047`(새 시나리오), 다른 가족 변화 없음.

## 선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라 (2026-11-04, 관리자 결정)
- 관리자 결정 2026-11-02·2026-11-03·2026-11-04(새 시즌 핵심 맹약 명단의 upstream 선발 키트 열 명을 묶음으로): 선발에 제시카 더 리버레이티드(涤火杰西卡
  `char_1034_jesca2`, 6성 디펜더 센티넬 프로텍터)·파죰카(鸿雪 `char_4055_bgsnow`, 6성 스나이퍼 헤비슈터)·에이야퍄들라(艾雅法拉 `char_180_amgoat`, 6성 캐스터
  코어 캐스터)를 넣는다(`LOCAL_DIY_PICKS` 끝). 한 묶음으로 넣은 까닭: 셋 다 손볼 곳이 자동 발동(업스트림 키트·테스트의 `ACTIVE_RANGE`·`SKILL_RANGE`)이라 고치는
  방식이 같다. 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`, 손 번역 없음): 제시카 더 리버레이티드 · 전선 고수 · 엄폐 호위 · 집중 사격, 재능 유연한
  대응 · 저장 및 방출, 모듈 '나만의 영웅'(SPT-X) · 풍화되지 않은(SPT-Y), 소환물 기동 방패 / 파죰카 · 약강격 · 요약 · 날카로운 스케치, 재능 자동 타자기 · 약점
  속기, 모듈 타자기 리본(ARC-Y) · 의식감(ARC-X), 소환물 '타자기' / 에이야퍄들라 · 듀엣 아리아 · 이그니션 · 볼케이노, 재능 플레임 브레스 · 카오스 플레임, 모듈
  '놓친 소리'(CCR-X) · 애완동물 대회 1위(CCR-Y).
- 데이터: CN 표 그대로. 맹약: 제시카(콜롬비아·블랙스틸·빅토리아) 빅토리아(`victoriaShip`), 파죰카(로도스·사르곤) 사르곤(`sargonShip`), 에이야퍄들라(라이타니엔)는 이번
  시즌 핵심 맹약이 없어 협방(`emptyShip`). 소환물: 기동 방패(`token_10032_jesca2_jckshd`)·'타자기'(`token_10026_bgsnow_subbow`) — 둘 다 손패 소환물(배치 1),
  웹 모델이 없어 EN 클라에서 뽑음(`extract.py TOKEN_SPINES`).
- 키트·테스트: upstream 순서형 피해 판정 커널 직전 판(`9a3a12ee9^`)의 `op-jesca2.js`·`op-bgsnow.js`·`op-amgoat.js`와 테스트 셋. 바꾼 것:
  - 자동 발동: 제시카 S2·S3는 중장 행 `TAKE_DAMAGE`(`sim.md` 「중장 스킬 공식 TAKE_DAMAGE」, 관리자 결정 2026-10-28) — 스킬 범위에만 있는 적으로는 안 켜지고 피격(또는
    자기 사거리의 공격 대상)으로 켜진다. 파죰카 S2·S3·에이야퍄들라 S3는 자기 행이 없어 `DEFAULT` + 스킬 범위 상자(3-1·x-3; `_DefaultTriggerSkill`). upstream
    테스트의 `ACTIVE_RANGE`·`SKILL_RANGE` 단언을 고침. 제시카 S1(AUTO, 자신·방패 강화)은 SP가 차면 켜진다(sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬).
  - 제시카 S3 포탄: 공식 템플릿 `jesca2_s_3[bomb]`의 `InterruptCharacterAttack`(`_resetCD` 뒤 `_resetAndClearCD`)는 그녀의 공격을 끊고 공격 쿨다운을 **비운다**
    (`Ability.ResetCooldown(false)` → `PeriodicTimer.Reset(waitFirstPeriod false)` = 남은 시간 0, 공식 클라에서 확인). 끊은 **뒤** `jesca2_s_3_trigger[extra_bomb]`을 걸고, 그것을 방아쇠로
    공격 묶음의 첫 자식 `ExtraBomb`이 바로 그 공격 차례에 포탄을 쏜다 — 공격 간격을 쓰므로 다음 공격은 한 간격 뒤다(버프 템플릿의 노드 순서와 프리팹 `_cooldownKey` duration;
    전: 포탄은 차례를 안 쓰고 바로 공격). 포탄은 총구에서 떠난다(sim.md 「공격 묶음의 다른 능력」).
  - 제시카가 기동 방패 쪽으로 돌아설 때(재능 1, 방패가 사라져 돌아올 때도)와 방패 자신의 방향: 키트가 `unit.dir`만 바꾸면 사거리만 돌고 모델·방향 원 표시는 처음 방향에
    남았다(관리자 제보 2026-11-04). `b.snap`에는 방향이 없으므로 fx `turnDir`(`shared/protocol.js fxDir`, `stateFx`라 숨은 탭·늦은 입장에도 남음)로 알리고 뷰가
    `setDir`로 따른다. 판정은 그대로, golden 변화 없음. 아레나에서 네 방향과 복귀를 화면으로 확인.
  - 기동 방패 배치: 재능 1 문구 「只能放置于涤火杰西卡四周」대로 그녀의 상하좌우 칸에만 놓는다(관리자 결정 2026-11-04). 토큰 필드 `ownerBeside`(`tools/build-data.mjs`가 재능 문구에서),
    서버 `summonRange`·클라 `gameLogic` 같은 규칙, 그녀의 방향과 무관. 준비 화면의 방향·사거리는 방패를 따라 돌리지 않고 전투 시작 때 돈다(관리자 결정 2026-11-04).
  - S3 포탄 그림: 키트 사건 `bombardShell`·`bombard`에 공식 이펙트 연결(`kitofficial.js`). `ExtraBomb`의 `_castEffects` `jesca2_skill_03_start_02`(바라보는 방향 사본), 투사체
    `projectile_chr_jesca2_s3_bomb`의 `_mainEffect` `jesca2_skill_03_trail_02`가 초당 5칸으로 끝점까지 날고, 먼저 터지면 그 자리에서 끝나며 `_effectsWhenStop` `jesca2_skill_03_hit_02`.
    전엔 범용 포탄이 어느 방향이든 하늘에서 떨어졌다(관리자 제보 2026-11-04). `start_02`는 일반 공격 때 안 튼다(`fxmap.js KIT_CAST`). golden `fx-events` 제시카 세 줄만 변함.
  - 파죰카 '타자기'의 요약(복사본 S2): 그녀의 S2처럼 「즉시」(시전이 다음 공격을 바로 낸다) — 복사본에 없던 `atkCd = 0` 시작을 더함. `DEFAULT` 시전(0.2초 회차)이
    공격 사이에 오면 한 공격 간격을 기다리던 것.
  - 에이야퍄들라 재능 2 카오스 플레임 CCR-Y 3단계: 공속 버프는 배치 동안 계속(템플릿 `amgoat_e_t_2`: `ON_OWNER_LOCATE`에 `amgoat_e_t_2[attack_speed]`, 수명
    INFINITY), 범위에 정예·보스 적이 있으면 SP·공속 = `|최댓값 − factor|`(`CalculateBlackboardValueViaParams` `_finalAbs`) — 19·15, 공식 클라에서 확인. 키트가
    `factor`를 읽게 고침(결과 같음).
  - 파죰카 ARC-Y 특성의 공격력 증가는 그녀의 모든 피해(요약의 지속 피해 두 번 포함)에 걸린다 — 템플릿 `bgsnow_e_trait`가 `ON_CALCULATE_DAMAGE`에서 대상의
    `bgsnow_focus[mark]`만 본다. 재능 2 약점 속기의 「옆 칸」 강화는 타자기가 그녀의 `bgsnow_t[def_down]`을 가질 때(`bgsnow_subbow_token[debuff]`) — 그녀가 필드에
    있을 때만. 제시카의 방패 재배치(PRTS 卫戍协议/帮助 소환물 재배치)·방패 禁疗(PRTS 「持有禁疗」·토큰 프리팹 `jckshd_t`) 추정 표시도 지움.
  - 에이야퍄들라 S3 시험: 그녀가 이미 자기 3-1을 공격하던 중에 켜지므로(`DEFAULT`) 시전 순간 돌던 쿨다운(엔진은 남은 초 그대로 — `sim.md` 「일반 공격 타이밍」
    「아직 공식과 다른 것」)을 지나 첫 용암부터 공격 수를 센다.
- 남았던 추정 9개를 공식 클라에서 확인함(2026-11-11, 능력·투사체·토큰·모듈 프리팹과 투사체 명중 처리):
  - 에이야퍄들라 S2 이그니션: 마법 저항 감소는 **주 대상에게만** 붙는다. S2의 `RangedAttack`이 `_activeBuffs`(감소)를 투사체 `projectile_amgoat_s2`에 넘기고,
    그 투사체의 행동 컨트롤러가 `_onlyAddBuffsToTraceTarget`라 추적 대상 말고는 버프를 안 붙인다. 투사체는 맞힌 대상에 버프를 먼저 붙이고 그 뒤 공격의 피해
    동작을 돌린다 — 주 대상은 감소 뒤 첫 피해(PRTS 비고와 같음), 폭발에 든 다른 적은 감소 없이 ½. 스킬 문구 「命中目标周围的敌人…法术抗性」는 둘레 적의 감소로
    읽히지만 클라와 PRTS 비고는 주 대상만이다. 전엔 둘레 적도 피해 뒤에 감소를 받았다.
  - 에이야퍄들라 CCR-Y 특성 SP: 그녀가 정예·보스 적에게 주는 **피해마다** 1 — 모듈 특성 버프 `v035_common_addsp`가 `ON_CALCULATE_DAMAGE`에서 대상 등급
    (`ELITE_AND_BOSS`)만 보고 공격·범위 거르기가 없다. 그래서 S2 폭발이 정예에게 준 ½과 주 대상의 둘째 ½(`amgoat_s_2`의 `AdvancedApplyDamage`, 출처로 계산 —
    `BattleFormula.CalculateDamage`가 출처의 피해 계산 이벤트를 돌림)도 센다. 피해를 계산하는 때라 회피 전(`hit`)에 센다. 전엔 공격의 첫 타격만 셌다.
  - 에이야퍄들라 S3 볼케이노: 용암에 범위 피해가 없다 — S3 모드 공격(`RandomSelector`)의 투사체 `projectile_amgoat_s3`에 범위 타격(`HitBehaviour`)이 없고 대상
    하나만 친다. 지금 규칙 그대로.
  - 제시카 S3 포탄: 회피한 폭발에도 **기절이 붙는다** — 기절은 `ExtraBomb` 능력의 `_activeBuffs`이고, 포탄 자신은 버프를 안 붙이며(`_dontAddBuffs`) 명중 때
    `projectile_chr_jesca2_s3_explosion`을 내고, 그 폭발 투사체가 맞힌 적마다 기절을 먼저 붙인 뒤 피해를 돌린다. 회피는 피해만 취소한다(빗나감으로 거르는
    `isDamageMissable` 버프는 시전 때 그녀 자신의 명중률 굴림 `damageMissFlag` 기준이지 대상의 회피가 아님). 전엔 회피한 적에게 기절을 안 붙였다.
  - 파죰카 「정면」(ARC-Y 특성·S3 날카로운 스케치가 보는 `bgsnow_focus[mark]`): 그녀의 공통 능력 `Focus` 오라 `ConstBoxRange` `5-1` — **자기 칸과 앞 5칸**. 그녀
    사거리(3-6, S3 3-1)는 앞 3칸까지라 지금 판정(행 0·열 0 이상, S3는 3-2 줄)과 결과가 같고, 키트가 앞 5칸에서 자름.
  - 파죰카 '타자기' 재배치: 그녀가 필드에 있을 때만 — 그녀가 퇴장하면 `BattleController.OnCharacterFinished` → `Deck.RecycleCard`가 소환물 카드의
    `m_hostIsAlive`를 끄고(`TokenCard.OnHostRecycled`), 그 카드는 숨겨진다(`TokenCard.get_isHiddenByCardState`); 그녀가 다시 서면 켜짐(`OnHostSpawned`). 지금 규칙 그대로.
  - 파죰카 '타자기' 禁疗: 없다 — 토큰 프리팹 `token_10026_bgsnow_subbow`에 이상 상태 버프가 없다(수명 퇴장 `bgsnow_subbow_t_1[withdraw]`·카드 재충전·방향·방어 감소뿐).
    공격받지 않아 체력이 안 변하니 치료될 일도 없다. 키트도 禁疗를 걸지 않는다 — 주석만 고침.
  - 파죰카 '타자기' 수명 막대: 없다(2026-12-06, 공식 클라에서 확인). 공식 클라에서 유닛의 HP 막대는 지금 체력 그대로이고(`Unit.get_hpToShow` = `Entity.hp`,
    덮어쓰는 것은 집결 지점뿐), 수명을 보이는 길은 SP 막대 하나다: 버프 템플릿의 노드 `SpShowBuff`가 `Unit.SetSpShowedBuff`로 그 버프를 걸면
    `Character.get_hudPluginMask`가 SP 막대에 그 버프의 남은 시간을 그린다(`SetSpShowedBuff`를 부르는 곳은 그 노드뿐). 타자기의 수명 퇴장
    `bgsnow_subbow_t_1[withdraw]`(재능 블랙보드 `interval` 25초 뒤 `Withdraw`)에는 그 노드가 없어 막대가 없다 — 키트가 부르던 `startCountdown`(아무 일도
    안 하던 호출)도 지웠다. 이 모드 소환물 43개 중 그 노드를 가진 것은 제시카 더 리버레이티드의 기동 방패(`jesca2_jckshd_t[suicide]`)뿐이다.
  - 소환물 수명 막대를 공식대로 고침(2026-12-07): 「HP 막대 = 남은 수명」을 걷었다 — 의료 드론(`token_10000_silent_healrb`)·저주 인형
    (`token_10006_vodfox_doll`)·스카디의 시본(`token_10017_skadi2_dedant`)의 HP 막대는 이제 체력 그대로다(공격받지 않으니 가득 찬 채). 근거: 위 공식 클라 규칙과
    관리자가 공식 게임에서 본 시본(공식 화면에서 확인, 2026-12-07: 체력이 시간에 따라 줄지 않고, 적이 시본을 노리지 않는다). 수명이 끝나면 사라지는 것은 그대로.
    기동 방패의 수명은 SP 막대에 그린다: 추출 `tools/local-extract/token_abnormal.py`가 토큰 프리팹이 늘 가진 버프 중 템플릿이 `SpShowBuff`를 자기에게 거는 것을
    `spShow`로 적고(`_isSkillCountDown` 거짓이면 공식 SP_CAST = 시전 막대), `tools/build-data.mjs tokenLifeBar`가 `lifeBar: 'cast'`로 넣는다 — 손 표였던
    `COUNTDOWN_SUMMONS`는 지움. 스냅숏은 `sp`·`spMax` = 남은 초·전체 수명, 뷰는 주황 시전 막대(`UnitInfo.lifeBar`, `render/units.js lifeCast`). 제시카 S1이
    늘린 수명은 막대 전체에도 더한다(2026-12-07, 공식 클라에서 확인): S1 오라가 거는 `jckshd_t`는 방패가 가진 같은 키 버프의 EXTEND_TIME 덮어쓰기
    (`BuffData.OverrideType` 4)라 새 버프로 붙지 않고, `Buff.OverrideGroup._DoAddInternal` → `Buff._ExtendRemainingTime`이 그 수명을 가진 버프의 남은 시간과
    수명 둘 다에 더한다 — SP 막대(`Unit.get_spShowedBuffProgress`, 보이기 방식 NONE = `Buff.get_remainingRatio` = 남은 시간 ÷ 수명)의 분모는 늘어난 전체 수명.
    재발 방지: `test/content/op_jesca2.test.js` S1 시험(막대 전체 = 수명 + 20초). 무적·禁疗: 시본은 프리팹 `skadi2_dedant[passive]`
    (이상 상태 5·7)대로 확정(무적은 토큰 키트 `holdInvincible`, 禁疗는 데이터 `abnormal`). 드론·인형은 프리팹에 이상 상태 버프가 하나도 없고, 적이 노리지 않는 것은
    루트 `_category` 2(TRAP_OR_ITEM, 시본·위디의 工程蓄水炮와 같음 — 적 선택기가 안 잡음)에서 온다(공식 클라에서 확인). 공식은 무적이 아니라 **닿지 않음**이다
    (2026-12-07, 공식 클라에서 확인): 모든 대상 검사(`TargetOptions.VerifyTarget`·`VerifyTargetWithoutCheckingTargetSide` → `BattleUtil.VerifyTarget`)가
    `_VerifyAdvanced`(선택 불가 무시·`ignoreTargetFree` 포함)보다 먼저 이동 방식과 `targetCategory & 유닛 분류`를 보고, `Token.get_category`는 노드
    `SwitchTokenCategory`가 바꾼 값이 없으면 프리팹 `_category`다(드론·인형·시본은 바꾸는 템플릿 없음). 칸 버프(`BuffTile.OnCharacterEnter`·`OnTokenCategoryChanged`)도
    칸 프리팹 `_targetOptions`를 거치는데 활성 오리지늄·늪·연막·심해(EN `[uc]tiles.ab`)는 모두 `targetCategory` 1. 이 모드 적 344종(EN·CN 적 프리팹 전부)의
    선택기·검사기 중 분류 2를 고르는 것은 꼬리표가 붙은 대상만 고르는 넷(`TRFOOD`·`gunctrl`·`vgctrl`·`tower`)과 원핵의 악생자 `dslntf_s_1[block]` 오라(증식
    갑각에만 효과)뿐, 적 투사체·이 모드 맹약 전역 버프에도 분류 2 피해는 없다. 그래서 피해도 치료(분류 1 선택기)도 칸 효과도 닿지 않아 보기엔 무적+禁疗와 같다.
    시뮬은 분류를 데이터로 읽어 엔진 깃발 `trapCategory`를 주고, 아군 선택·치료 길과 적 선택·피해·상태·칸 효과 길이 모두 그 깃발을 거른다(2026-12-07, docs/rules/sim.md 「치료 금지와 孤立」 고무 불릿) — 무적+禁疗로 대신하던 `tokens.js holdUnhurt`는 걷었다. 같은 까닭으로 위디·트라고디아 키트의 아무 일도
    안 하던 `startCountdown` 호출도 지움. 시험 `test/sim/feedback5-countdown-summons.test.js`·`test/content/op_jesca2.test.js`(방패 SP 막대),
    재발 방지: 원인 제거 — 추출(`token_abnormal.py spShow`) → `tokenLifeBar`, 뷰까지는 `test/render/render-info-fields.test.js`.
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD 데이터: EN 클라에서 뽑음(2026-11-04, `tools/local-extract/add_operator.py --id …` 셋 한 번). 소환물 이펙트
  (`token_jesca2_*` 6개·`token_bgsnow_*` 17개)는 공용 토큰 팩 `pkgrps/btl_pfb_fx_token_1.ab`·`_0.ab`에서 따로. 화면 확인 전.
- 테스트: `test/content/op_jesca2.test.js`(10)·`op_bgsnow.test.js`(8)·`op_amgoat.test.js`(8) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 소환물; 선발 수를 세는 테스트
  28 → 31명(폼 127 → 136), 소환사 10 → 12, 손패 소환물 검사 94 → 142, 토큰 모델 17 → 19. golden `diy-048`~`diy-053`(새 시나리오; `diy-047`은 덜 찬 마지막 판에 제시카가 들어와 바뀜 — 동작 변화 아님), 다른 가족 변화 없음.

## 선발 추가 쏜즈·아이린·위디 (2026-11-04, 관리자 결정)
- 관리자 결정 2026-11-02·2026-11-03·2026-11-04(새 시즌 핵심 맹약 명단의 upstream 선발 키트 열 명을 묶음으로, 이베리아 맹약): 선발에 쏜즈(棘刺 `char_293_thorns`,
  6성 가드 로드)·아이린(艾丽妮 `char_4009_irene`, 6성 가드 소드마스터)·위디(温蒂 `char_400_weedy`, 6성 스페셜리스트 푸셔)를 넣는다(`LOCAL_DIY_PICKS` 끝). 한 묶음으로
  넣은 까닭: 같은 새 맹약(이베리아). 쏜즈는 upstream 순서형 피해 판정 커널에 묶인 7명 중 하나라 커널 직전 판(`9a3a12ee9^`)을 씀(「선발 추가 페넌스·로고스·비비아나」와
  같음). 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`, 손 번역 없음): 쏜즈 · 공격 강화 γ · 호신용 가시 · 데스트레자, 재능 신경 부식 · 고향 땅의
  파도소리, 모듈 '소금과 모래'(LOR-X) · 모래 침식(LOR-D) / 아이린 · 불어오는 바람 · 갈라지는 파도 · 판결, 재능 심판의 불꽃 · 정화의 검, 모듈 두껍고 무거운
  경전(SWO-Y) · 재판관의 보급(SWO-X) · 아이린의 특별 한정 배지(ISW-A) / 위디 · 포관 타격 · 물대포 모드 · 액체 질소 대포, 재능 공학용 저수포 · 저수포 강화, 모듈
  시드래곤 개량형(PUS-X) · 신형 바이오닉 프로토타입(PUS-Y), 소환물 공학용 저수포.
- 데이터: CN 표 그대로. 맹약: 이베리아는 이번 시즌 핵심 맹약이 없어 셋 다 협방(`emptyShip`; 위디는 로도스·이베리아). 소환물: 공학용 저수포
  (`token_10009_weedy_cannon`, 손패 소환물, 배치 1) — 웹 모델이 없어 EN 클라에서 뽑음(`extract.py TOKEN_SPINES`). 아이린의 ISW-A(통합 전략 전용)는 편성에서
  거부된다(`shared/diy.js validateDiyPicks`, 유넥티스 RA-A와 같음).
- 키트·테스트: 커널 직전 판의 `op-thorns.js`·`op-irene.js`·`op-weedy.js`와 테스트 셋. 바꾼 것:
  - 자동 발동: 셋의 MANUAL 스킬(쏜즈 S2 3-1·S3 3-3, 아이린 S2 3-12·S3 x-1, 위디 S3 4-1)은 자기 행이 없어 `DEFAULT` + 스킬 범위 상자(`_DefaultTriggerSkill`).
    upstream 테스트의 `SKILL_RANGE`·`ACTIVE_RANGE` 단언을 고침. 아이린 S2의 「지상 적이 없으면 안 켜짐」 막이(`guardActivation`)는 그대로 — 상자 안 게(铁钳号)는
    지상 대상으로 센다(2026-11-11, 아래 「공식 클라에서 확인한 것」). upstream 아군 대상 깃발(`allyTargets`)은 우리 `skills.js`가 읽지 않아 지움(하루카와 같음).
  - 아이린 재능 1 심판의 불꽃 + SWO-Y(고정 방어 무시 70) 시험: 공식 물리 피해식 `A − (1 − 백분율 관통)·max(0, 방어 − 고정 관통)` — 고정 몫을 먼저 뺀다
    (`research/reference/battle-mechanics-reference.md`); upstream 시험식(백분율 먼저)을 고침, 엔진은 그대로.
  - 아이린 S2 두 번째 충전: 자동 운영의 시전 막이(`BLOCK_SKILL_TICK` 회차 × 0.2초, ≈ 2초 남짓)만큼 떨어짐 — upstream 시험의 「3초」를 우리 규칙으로.
  - 위디: 합성 기록의 `placeOnRanged` 필드는 우리 포크에 없고 고대 규칙은 `shared/highGround.js meleeOnHighGround`(시험이 이미 봄) — 그 단언을 지움. 저수포의
    강제 스킬은 `DEFAULT`라 첫 일반 공격과 같은 틱에 나가 두 밀치기가 겹친다 — 시험은 거리 대신 그 탄의 밀치기 힘(저수포 힘 + 1)을 본다.
  - upstream 시험이 살아 있는 유닛을 `assert.deepEqual`에 넘기던 곳(아이린 넷·쏜즈 하나·위디 하나)은 id로(CONTRIBUTING §6).
- 공식 클라에서 확인한 것(2026-11-11 — 2026-11-04 판의 추정 15개):
  - **쏜즈** 재능 1 신경 부식의 독은 그의 모든 능력의 타격에 붙는다(`PassiveAttachmentAbility` `_targetFamilyMask` 31 = 공격·스킬 등 모든
    갈래 — S2 가시 능력 `Thorn`도). LOR-X 법술 추가 피해는 그 타격의 피해 계산(ON_CALCULATE_DAMAGE) 안의 몫이라 따로 독을 붙이지 않는다 — 키트와 같음.
    그가 떠난 뒤에도 독은 남는다(버프의 틱은 출처를 보지 않고, `FixedValueDamage`는 출처가 없어도 피해를 냄) — 키트와 같음.
    재능 2 고향 땅의 파도소리는 **배치 뒤 2초부터** 켜진다(`AdvancedCompoundToggleChecker`에 `_isInitToggled`가 없어 꺼진 채 붙고, 붙을 때 다음 켜짐
    시각 = 배치 + `_restoreDelay` 2초) — 예전 키트는 배치하자마자 켰다(고침).
  - **아이린** S2의 발동·타격 선택자(`BlockedOrAdvancedSelector`: 쪽 ENEMY·지상만 WALK_ONLY·카테고리 DEFAULT, `_minTargetNum` 1, 수동에서도 씀
    `_useTriggerInManualMode`)는 지상 대상이 없으면 안 켜진다 — 그대로. 스테인리스의 게(글룸핀서호 - 프로토타입)는 프리팹이 쪽 ENEMY·카테고리
    DEFAULT라(`sim.md` 「스킬 범위 발동」) 이 선택자에 걸린다: 게만 있어도 S2가 켜지고 게를 친다(고침, 적 뒤에 — 일반 공격의 차례).
    S3는 묶음 능력(`AbilitySequenceGroup`): 첫 타격(Skill_3_Start 클립의 OnAttack) 뒤 **그 클립이 끝날 때 첫 폭격**, 이어 `multi_hit_interval`마다
    (`MultiRangedAttack`이 `multi_` 접두사로 `times`·`hit_interval`을 읽음) 모두 `multi_times`발. 폭격 대상은 스킬 범위의 적 쪽 대상 가운데 무작위
    (`_postFilter` 14 RANDOM, 공중 포함) — 게도 적과 같이 뽑힌다(예전 키트는 적이 없을 때만 게, 고침). 투사체는 바로 닿는다(`_immediatelyReach`).
    대상이 없는 발은 아무도 안 맞고 수에 든다. 기절하면 남은 폭격이 없다(묶음이 지금 하위 능력도 끊음 `_alsoInterruptCurrentSubAbility`, 0·1번;
    예전 키트는 기절 중에도 쐈다, 고침). 스킬도 거기서 끝나 기절이 풀리면 다시 공격한다: 묶음의 쿨다운이 남아 「효과 중」이어야 하지만 `_resetAbilityCooldownWhenCastEnd` 1이라 시전이 끝나는 까닭과 상관없이 쿨다운이 풀린다(공식 클라에서 확인: `CastSkill.OnCastFinish`; 전에는 3.5초가 그대로 흘렀다). 첫 폭격 시각은 0.267초(클립 끝)로 예전 0.3초와 틱으로 같다.
  - **위디** S2 물대포는 지상만(모드의 선택자·투사체 스플래시 모두 `_targetMotion` WALK_ONLY; 예전 키트는 공중도, 고침). S3 액체 질소 탄은 날아간다
    (`projectile_weedy_s3` 속도 8, `_alwaysHitTraceTargetInTheEnd`, 닿을 때 스플래시; 예전 키트는 바로, 고침) — 저수포의 S3 탄도 같다. 탄이 시전보다
    늦게 닿으므로 그 탄의 이펙트(`_effectsWhenReached` `weedy_skill_03_hit`·`_effectsWhenHit` `weedy_skill_01_hit`, 쫓던 대상에만)는 피해의 `moment`로
    튼다(`render/fx/kitofficial.js` `hit.weedy`).
    밀치기는 쏜 쪽의 방향(`knockback[dir]` `_useSourceDirection`: 대상이 그 방향 45° 안이고 0.25칸보다 멀면 그 방향, 아니면 쏜 쪽에서 멀어지는 쪽으로
    힘 −2 — 엔진 `Battle.push`가 이미 그렇게 함), 저수포 탄은 저수포의 방향. 공학용 저수포: 일반 공격은 지상만(`_targetMotion` WALK_ONLY; 예전 키트는
    공중도, 고침), 무적 표시는 없다(프리팹 이상 상태는 禁疗 7뿐, 적이 못 노리는 것은 `_category` 2 — 키트 주석만 고침), 재배치는 위디가 필드에 있을 때만
    (토큰 카드 `TokenCard.m_hostIsAlive`, 파죰카 '타자기'와 같음), 재능 2 SP 시계는 위디가 둘레에 있는 동안만 돌고 들어올 때마다 새로 시작
    (`AuraAbility` `periodic_sp`, `_removeBuffWhenTargetLeave`) — 키트와 같음. 저수포 S3 피해는 위디의 공격력(`SetAtkScaleAsHostBased`: 시전 때 `atk_scale`
    × 위디 공격력) — 키트와 같음.
- 공식 클라에서 확인해 고친 것(2026-12-04):
  - **쏜즈** S2 가시: 기절해도 나가고, 기절이나 스킬 끝이 0.5초 대기를 끊지 않는다 — 끊는 것은 그가 떠나는 것뿐. 발동 노드(`thorns_s_2`의
    `TriggerAbility`)에 `_checkCanUseAblityFlag`가 없고, 능력의 준비(`Ability.get_isReady`)·시전 시작(`AbilityStandard.CastToTarget`)도 기절을 안 봄.
    시전 중 기절 사건은 재생 속도만 다시 셈(`AbilityStandard.OnStunnedChanged`), 타격 시작(`OnSpellStart`)은 주인이 살아 있는지(`_ignoreIfOwnerDead` 꺼짐)와
    `Entity.CanDoAbilitySpellOn`(오퍼레이터는 늘 허락)만 봄. `Thorn`은 스킬의 `_extraAbilities`라 스킬 끝에 안 떼이고, 스킬 끝의 모드 전환
    (`switch_mode_restart_fsm` → `Unit.SwitchMode`)은 그 모드의 능력만 뗌(`Unit.InactiveMode`). 예전 키트는 기절 중 발동을 막고 기절·스킬 끝에
    대기를 끊었다(고침).
  - **위디** 저수포 S3(저수포 스킬, 위디 S3 때 같이 쏘는 것도)의 피해·移动创伤(이동하면 받는 참 피해)·처치는 **저수포의 것**: `SetAtkScaleAsHostBased`가 배율을
    `atk_scale` × 위디 공격력 ÷ 저수포 공격력으로 바꿔 저수포의 공격으로 계산함 — 공격력만 위디 기준. 예전 키트는 위디 것으로 셈(그녀의 피해 증가·
    맹약 반응을 받음, 고침); 스테인리스의 글룸핀서호 - 프로토타입·W 지뢰와 같은 꼴.
- 키트 주석에 남은 추정:
  - 쏜즈 LOR-X: 일반 공격·S2 가시·맹약과 장비의 부가 대미지에 붙고 독 틱에는 안 붙는다(아래 「부가 대미지 되먹임」의 로드 모듈).
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD 데이터: EN 클라에서 뽑음(2026-11-04, `tools/local-extract/add_operator.py --id …` 셋 한 번). 저수포 이펙트
  (`token_weedy_*` 3개)는 공용 토큰 팩 `pkgrps/btl_pfb_fx_token_2.ab`에서 따로. 화면 확인 전.
- 테스트: `test/content/op_thorns.test.js`(12)·`op_irene.test.js`(10)·`op_weedy.test.js`(10) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 소환물, 실제 매치 경로 하나씩
  (upstream 테스트에 없어 더함); 선발 수를 세는 테스트 31 → 34명(폼 136 → 145), 소환사 12 → 13, 손패 소환물 검사 142 → 166, 토큰 모델 19 → 20. golden `diy-054`~`diy-059`(새 시나리오; `diy-053`은 덜 찬 마지막 판에 쏜즈가 들어와 바뀜 — 동작 변화 아님), 다른 가족 변화 없음.


## 소환물의 SP 0 수동 스킬은 배치마다 한 번 (2026-12-02, 관리자 결정 — 12-02 공식 수정으로 거둠)

- **무엇**: 위디의 공학용 저수포(`token_10009_weedy_cannon`, 스킬 `sktok_weedy_token`)와 파죰카의 '타자기'(S2 사본 `sktok_bgsnow_2`)는
  스킬이 수동(MANUAL)·SP 0이다. 둘 다 엔진의 「SP 0 스킬은 배치마다 한 번」(`server/sim/skills.js`)대로 배치마다 한 번만 쏜다 — 저수포는 4-1 상자에 적이
  들어올 때(스킬 `rangeId`, `DEFAULT`), 타자기 S2 사본은 공격할 때. 위디 S3 때 저수포가 같이 쏘는 것은 그대로다 — 그녀 S3 시작에 저수포가 제 스킬을
  시전하고(`Character.RemoteTrigSkill`, 배치마다 한 번과 무관) Skill 클립 타격 때 쏜다(2026-12-15, sim.md 「투사체의 출발·도착 점」). 다만 저수포 능력이 다시 준비됐을 때만이다(2026-12-17, 공식 클라에서
  확인): `RemoteTrigSkill`의 `BasicSkill.IsTriggerable`은 (`IsAvailable` ∧ 수동) ∨ 멈출 수 있음(`IsDiscardable` — `CastSkill`은 기반의 거짓 —
  ∨ 영창 중 멈춤)이고, `CastSkill.IsAvailable`은 능력 `Ability.get_isReady`(붙어 있음 ∧ 준비 상태 ∧ 쿨다운 타이머 끝 ∧ 효과 중 아님)를 본다. 저수포 능력은
  `_timeMode` 1이라 쿨다운이 Skill 클립의 원래 길이(0.867초)다. 저수포의 공격 속도가 올라도 쿨다운도 클립 재생 속도도 그대로다(2026-12-23, 공식 클라에서 확인:
  `AbstractAnimatedAbility.DoAttach`가 붙을 때 클립 길이를 한 번 적고, `OnAttackTimeChanged`는 `_timeMode` 0일 때만 쿨다운과 재생 속도를 바꾼다. 쿨다운을 다시 적는
  `ApplyAttackTime`은 `UpdateAttackTimeByHost`·`ModifyAbilityAttackTime`만 부르는데 저수포에는 둘 다 없다).
  저수포가 제 스킬을 쏜 지 그만큼이 안 됐거나 그 시전이 안 끝났으면 그녀 S3는 저수포를 부르지 않는다. 두 시즌 모두(같은 키트).
- **저수포 스킬의 시전**(2026-12-23, 공식 클라에서 확인: 프리팹 `sktok_weedy_token`의 `_switchToState` 1·`_waitForProjectileInvalid` 1, `RangedAttack.OnWaitForPostDelay`): 위디 S3와 같은 꼴이다.
  쏘는 동안(클립 0.867초와 탄의 비행 중 늦은 쪽) 하던 공격을 끊고 새로 공격하지 않으며, 탄이 나는 중에 저수포가 떠나면 노린 적만 그 순간 맞는다(sim.md 「투사체를 기다리는 시전」 「채널 없는 기다림」).
  전: 스킬을 쏘면서 일반 공격도 했고, 떠난 뒤에도 탄이 끝까지 날아가 터졌다. 데이터: 추출 `op_projectiles.py`의 `tm` → `build-data.mjs tokenSkillShots`의 `cd`(클립 길이)·`at` →
  키트 `op-weedy.js` `cannonCast`가 시전 기록으로 만듦 → 엔진의 `nextCastAt`을 S3가 봄.
  재발 방지: `test/content/op_weedy.test.js`(「S3 calls the cannon only when its skill is ready again」·「the cannon's own cast …」).
- **거둔 것**: 2026-11-22부터 12-02까지는 공식 클라대로 자동 조작이 이 둘을 2초 막힘마다 다시 시전했다(관리자 결정 2026-11-22, 플레이어들은 공식 버그로
  봄 — 저수포가 일반 공격 대신 액체 질소 대포를 계속 쏨). 공식 클라에서 확인한 그때의 길: `AutoChessBattleTrigger._TryTriggerAvailableSkills`는 소환물을
  포함한 모든 캐릭터를 돌고, `_DoDefaultCheck` → `CastSkill.IsAvailable` → `BasicSkill.get_spEnough`(SP ≥ spCost라 0이면 늘 참) → `CastSkill.UseSkill`
  어디에도 저수포 프리팹의 `_isRemoteControlled`를 보는 곳이 없다. 저수포 능력은 `_timeMode` 1(쿨다운 = Skill 클립)이고 타자기 S2 사본은 공격 능력
  (쿨다운 = 공격 시간)이라 금방 다시 준비됐다. 2026-12-02 규정 패치 공지가 「파죰카·마젤란·위디 소환물 효과 오발」을 고쳤다고 해, 이 재시전으로 보고
  거둔다(관리자 결정 2026-12-02). [추정·CN: 고친 흔적이 표에 없다 — 12-02 판(CN 클라 26-11-27) 자동 조작 표 `skillTriggerDataList`는 그대로이고 두
  소환물의 행도 없으며, 고친 CN 클라가 정확히 무엇을 시전하는지는 못 읽음. 배치마다 한 번(재시전 전의 규칙)이 가장 가깝다고 봄]
- 타자기 S1·S3 사본은 `ActiveBuffAbility`이고, 버프 수명이 INFINITY라 능력 쿨다운도 무한이다(`ActiveBuffAbility.SetLifeTime`) — 공식 클라에서도 배치마다
  한 번이었다.
- 타자기 S3 사본(`sktok_bgsnow_3`)의 모드는 시간으로 끝나지 않는다(2026-12-04, 공식 클라에서 확인): 버프 `subbow_s_3[switch_mode]`는 INFINITY라
  (`Buff.FetchDuration` → `Misc.GetLifeValue`) 표의 `duration`(15~20초)을 읽지 않고, 템플릿 `bgsnow_subbow_s3[switch]`는 시작·끝에 모드만 바꾼다.
  프리팹의 `_checkBuffEarlyFinish`는 `_waitForCasting`이 꺼져 있어 쓰이지 않는다(후딜 1틱). 모드가 끝나는 때는 둘: 타자기가 떠날 때(25초,
  `BuffContainer.Clear`), 그리고 파죰카의 S3가 어떤 이유로든 끝날 때 — 그녀의 `bgsnow_s_3[atk_up]` ON_BUFF_FINISH가 `FinishTokenBuffsById`로 그녀의
  소환물(`Character.FetchTokenOrHost`)에서 `subbow_s_3[switch_mode]`를 지운다(그녀가 전장을 떠나도 `Entity.OnFinish` → `BuffContainer.Clear`로 같은
  ON_BUFF_FINISH). 끝난 뒤에도 능력 쿨다운은 무한이라 다시 시전하지 않는다. 키트는 S3 사본을 `toggle`로 두고 그녀 S3의 `onEnd`에서 끈다(이전: 표의
  `duration`에 끔). 재발 방지: `test/content/op_bgsnow.test.js`(S3 사본이 표 시간을 넘겨 떠날 때까지·그녀의 S3 끝·그녀 퇴장).
- 다른 SP 0 스킬: 표의 SP 0 수동 스킬은 이 둘뿐이다. SP 0 자동(AUTO) 소환물 스킬(`sktok_wang_*`·`sktok_mtship_*`·`sktok_monstr_prosts*`·
  `sktok_cqbw_token`·`sktok_ebnhlz_token`·`sktok_rosmon`)은 자동 조작을 타지 않는다(`_DoDefaultCheck`는 MANUAL만). 이 스킬들도 공식에서 전장에
  있는 동안 한 번만 나간다(2026-12-04, 공식 클라에서 확인). 자동 시전은 `BasicSkill.OnTick`이 아니라 스킬 클래스의 `OnTick`이 한다 —
  `CastSkill.OnTick`은 AUTO 스킬이 `IsAvailable`(사용 횟수 남음·능력 `isReady`·SP ≥ spCost라 0이면 늘 참)이고 `canCastCheck`(트리거)이면
  매번 `UseSkill`하므로, 다시 나가지 않는 까닭은 소환물마다 다르다:
  - 왕(望 `char_2027_wang`)의 棋子·跟子(`sktok_wang_1`~`3`, `CastSkill`): 폭발 능력(`sktok_wang_2`는 세 방향 능력 각각)의 `ActionToOwner`가
    ON_SPELL_END에 `Withdraw` — 터지면 떠난다.
  - W의 적 방향(`token_10008_cqbw_box`, `sktok_cqbw_token`)·에벤홀츠의 지난날의 잔상(`token_10024_ebnhlz_rcube`, `sktok_ebnhlz_token`)
    (`CastSkill`): 능력의 `BuffAfterAffecting`이 시전 시작(ON_CAST_START)부터 지켜보다 능력이 효과 중이 아니게 된 틱에 `suicide` 버프
    (ON_BUFF_START `Withdraw`)를 붙인다 — 한 번 치면 떠난다.
  - 로즈몬티스의 전술 장비(`token_10012_rosmon_shield`, `sktok_rosmon`)·켈시 에스페란타의 战术锚点(`token_10068_kalts2_mtship`, 공식 한국어
    이름 없음, `sktok_mtship_3`): `AppearSkill` — `OnInit`에서 `m_available` 참, `OnBorn`에서 시전, `DoCast`가 거짓으로; `IsAvailable` = `m_available`이고
    `OnTick`을 덮지 않아 다시 시전하지 않는다. `sktok_mtship_1`·`2`는 EN `[uc]skills.ab`에 프리팹이 없고 표 블랙보드도 비었다.
  - Mon3tr의 재구성체(`token_10050_monstr_prosts`, `sktok_monstr_prosts1`~`3`): `PassiveSkill` + `EmptyAbility` — 시전이 없다.
  키트는 넷(재구성체·战术锚点·전술 장비·지난날의 잔상)을 `skill: null`로 두고 효과를 `install`에서, 둘(棋子·적 방향)을 `passive` 스킬의
  `onTick`에서 낸다. 棋子·적 방향·지난날의 잔상은 한 번 치면 떠나고, 전술 장비는 나올 때 한 번, 재구성체·战术锚点은 시전이 없다 — 엔진의
  「SP 0 스킬은 배치마다 한 번」 길을 타는 것은 없고, 공식과 같다.
- 소리: 위디 S3 능력의 HIT 뱅크는 재시전 동안 저수포 사격으로 났다. 2026-12-02부터는 쏠 때 시전의 ON과 같은 순간에 난다(`RangedAttack` — audio.md
  「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」; 도달 시험의 `gap:`도 지움).
- 재발 방지: `test/content/op_weedy.test.js`(4-1에 적이 계속 있어도 저수포는 한 번)·`test/content/op_bgsnow.test.js`(S1·S2·S3 사본 모두 한 번).

## 선발 추가 W·오올헤약·클로저 (2026-11-06, 관리자 결정)
- 관리자 결정 2026-11-02·2026-11-03·2026-11-06(새 시즌 카시미어·핵심 맹약 없음 명단의 upstream 선발 키트 셋을 묶음으로): 선발에 W(`char_113_cqbw`, 6성 스나이퍼 포격수)·오올헤약(霍尔海雅 `char_4027_heyak`, 6성 캐스터 코어)·클로저(可露希尔 `char_4228_closur`, 6성 뱅가드 전술가)를 넣는다(`LOCAL_DIY_PICKS` 끝). 이름·문구는 KR 공식 표 그대로(`tools/i18n/build-ko-diy.mjs`). 소환물은 W 「적 방향」(`token_10008_cqbw_box`)·클로저 「지휘 센터」(`token_10066_closur_ourbase`, 손패 소환물).
- 맹약: 지금 시즌은 셋 다 협방(`emptyShip`). 오올헤약의 ISW-A(통합 전략 전용)는 편성에서 거부된다.
- 키트·테스트: 커널 직전 판(`9a3a12ee9^`)의 키트와 테스트에서 가져와 공식 클라에서 확인한 값으로 바꿨다. PRTS 인용은 upstream 키트 머리 주석 그대로이고 이번에 다시 대조하지 않았다.
- **W**
  - S1 하트 K·S3 D12는 `CastSkill` `_switchToState` 1: 시전이 휘두름을 끊고 대상은 시전 시작에 고른 뒤(`_selectTargetTiming` 0) 클립의 OnAttack 프레임에 효과가 난다(`onStart` + `onStrike`). upstream은 `_shouldCastLikeAttack`을 「다음 공격이 스킬이 됨」으로 읽었으나, 이 값은 공격 트리거 재능용 표시일 뿐이다.
  - S1 유탄: `projectile_chr_cqbw_s1` 속도 8, `_alwaysHitTraceTargetInTheEnd`라 대상이 쓰러져도 그 자리에서 터진다. 대상 선택은 `_postFilter` 4 HATRED_DES, 공중 포함.
  - S2 깜짝 상자: `ReplacementSkill`(`replace`). 지뢰는 다음 공격의 타격 순간에 놓인다. 시전은 SP가 차고 범위에 빈 칸이 있는 틱(적이 없어도), 칸이 없어질 때의 끝은 `sim.md` 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」의 「대상을 스스로 고르는 다음 공격 시전」(2026-12-24).
  - S3 D12: 폭탄은 날지 않는다(`projectile_chr_cqbw_s3` `_immediatelyReach`·`_delayAfterReached`·`_delayTime` 3). 대상은 `_postFilter` 15 HP_DES, 공격력은 시전 시작에 저장(`_useCachedAtkOnly`). upstream의 포탄 비행 추정을 지웠다.
  - 적 방향: 프리팹 `_category` 2 TRAP_OR_ITEM이라 적 선택기(`_targetCategory` 1 DEFAULT)에 걸리지 않는다. upstream의 추정을 공식 값으로 바꿨다.
  - S2 지뢰 칸(2026-11-11, 공식 클라에서 확인): 스킬 프리팹의 `TileSelector`(`_filterType` 7 BETTER_ENEMY_WITH_COLLIDER, `_alwaysRandomInTheEnd`)
    순서 — ① 사람 없는 칸 가운데 선택 가능한 지상 적이 선 칸, 그 칸 적의 가장 높은 위협도(HATRED_DES) 순 ② 모자라면 **그녀 범위 안의** 지상 적을
    위협도 순으로 하나씩, 각 적에게 가장 가까운 칸(이미 고른 칸이면 그 적은 건너뜀, 같은 거리면 앞 칸) ③ 그래도 모자라면 남은 칸 무작위. 예전 키트는
    ②를 필드 전체 적까지의 거리로 봤다. 에벤홀츠 S2와 같은 선택기라 공용 함수 하나(`kits/shared/tier1.js betterEnemyTiles`).
  - ART-Y 3단계 숨은 재능의 공격력 층(2026-11-11, 차례는 2026-12-12, 공식 클라에서 확인): `cqbw_e_003_t` ON_TAKE_DAMAGE가 `IfModifierTarget`(이미 취소된 피해는
    거름) → 층 지움. 이 버프를 주는 모듈 파트 `cqbw_equip_2_*_p2`가 사건 우선순위를 LOWEST(−3000)로 덮어써 그녀의 다른 버프가 모두 먼저 돈다 — 재능 1
    설복(`evade` 템플릿, DEFAULT)이나 다른 회피가 피한 타격, 보호막이 다 막은 타격(BlockDamage가 취소), 무적은 층을 **안 지운다**. 보호막이 일부만 막은 타격은 지운다.
    유실·원소 손상(ON_TAKE_DAMAGE 없음)도 안 지운다. 2026-11-11~12-12의 키트는 덮어쓰기를 몰라 얻은 차례로 보고 회피·다 막은 타격에도 지웠다.
    재발 방지: `test/content/op_cqbw.test.js` 「T1 设伏 …」.
  - 쓰러질 때도 지뢰를 거둔다: 그녀의 공통 능력 버프 `cqbw_c`(템플릿 `die_to_kill_token`)가 ON_OWNER_FINISH에 KillTokens — 이유를 가리지 않고
    필드를 떠날 때(동작은 그대로, 추정 표시만 지움).
- **오올헤약**
  - S2 굽이쳐 흐르는 별들: 모드 `MultiRangedAttack` `_additionalTimes` 8·`_triggerDelta` 0.05 — 9발이 타격부터 0.05초 간격으로 나가고, 각 발이 나갈 때 무작위로 대상을 고른다(`_selectNum` 1, `_selectTargetTiming` 1). 기절하면 남은 발은 없다.
  - S3 박식한 자의 광언: `DEFAULT` + 스킬 범위 상자 3-10(자기 행 없음). 공격은 공격 클립의 타격에 회오리 셋을 낸다(upstream은 타이머로 직접 냄). 태어나는 때와 치는 차례는 `sim.md` 「투사체가 닿고 멈추는 때」의 늦게 태어나는 투사체. 회오리는 속도 1·수명 4초라 **4칸**을 난다: PRTS 「5格远处中心点」은 자기 칸을 세는 값이다. 배율 곡선 `_scaleCurve`가 수명의 0.4428에서 1이 되어 PRTS의 1.77초와 맞는다. 함께 닿은 적은 `_postFilter` 4 HATRED_DES 차례, 공중 포함.
- **클로저**: S1은 SP가 차면 켜진다(sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬). S2·S3은 표의 전술가 행(`ALWAYS`). S1 보호막 버프 키를 클라 키 `closur_s_1[block]`으로 지어 상태 경로가 `closur_skill_01_shied_01`을 튼다.
- **클로저 원군 — 걷는 소환물은 원군이 아님** (#23, 2026-11-21): 지휘 센터 오라 `closur_ourbase_aura`는 직업 마스크 767(오퍼레이터 직군 + 소환물)로 대상을 고르고, 공식 클라에서 확인한 대상 검사는 직업 마스크가 있으면 오퍼레이터가 아닌 아군을 받지 않는다(`TargetOptions`의 고급 검사). 라이타니엔 소환물 「한 마디」·「한 악부」(`enemy_9025_aclts`·`enemy_9026_acltm`)는 적 자료로 만든 걷는 아군(`bonds/walker.js`, `walks`)이라 원군 표식을 받지 않는다 → 그 소환물이 막은 적에게 특성 ×1.5가 붙지 않고, S2·S3 범위에 그 소환물의 범위·막은 적의 칸이 더해지지 않는다. 전에는 지휘 센터 범위의 우리 편 토큰을 다 원군으로 쳐서 S3 레이저가 소환물이 막은 적에게 몰렸다(제보: 소환물을 먼저 친다). 재발 방지: `test/content/op_closur.test.js` 「a walking ally made of an enemy record …」.
- 소환물 이펙트 규칙(`fx.md` 「소환물이 서 있는 동안의 버프」): 소환물 재능의 기간제 버프 `token_*_born[withdraw]`가 서 있는 동안의 이펙트로 이어진다. 이 규칙으로 에벤홀츠 소환물 `token_ebnhlz_buff`와 비즈왁스 소환물 `token_beewax_skill_02_buff`도 켜졌다. 끝 이펙트는 이미 있던 `dead`(`_deadEffect`) 경로로 난다.
- 키트 주석에 남은 추정:
  - W [추정·자료 없음: 지뢰 수 상한].
  - 오올헤약 [추정·엔진: 회피와 부양 버프의 차례]·[추정·자료 없음: 「模组加成」을 모듈 특성으로 봄].
  - 클로저의 배치 코스트 하한은 코스트(DP)의 바닥이다(2026-12-26, sim.md 「편성 버프」)·[추정·엔진: 둔화가 적 능력 쿨다운·상태 시간에 주는 영향은 넣지 않음].
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD: EN 클라에서 뽑음(`add_operator.py --id …` 셋 한 번). 소환물 이펙트는 두 오퍼레이터의 번들에 있어 토큰 팩 추출이 필요 없다. 화면 확인 전이다.
- 테스트: `test/content/op_cqbw.test.js`(12)·`op_heyak.test.js`(11)·`op_closur.test.js`(10) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 소환물, 실제 매치 경로 하나씩(upstream 테스트에 없어 더함). 선발 수 34 → 37명(폼 145 → 154), 소환사 13 → 15, 손패 소환물 검사 166 → 184, 토큰 모델 20 → 22. golden `diy-060`~`diy-065`·`diy-summon-closur`(새 시나리오), 다른 가족 변화 없음. 이펙트 golden은 새 시나리오 외에 `diy-045`~`diy-047`에 `token_ebnhlz_buff` 한 줄씩 더해짐.

## 선발 추가 테리토리야 (2026-11-08, 관리자 결정)
- 관리자 결정 2026-11-08: 国度(`char_4246_dminon`, 6성 스페셜리스트 앰부셔)는 새 시즌 「규정」의 기물 명단에 없어 선발로만 넣는다(`LOCAL_DIY_PICKS` 끝). 키트·테스트는 upstream `dev`의 2026-11-03 판(키트 `4cd22a655` + S3 확산 피해 `2ed8de24a`; 화면 커밋 `b3f13f315`의 「국가」 바닥 그림은 받지 않음 — 이펙트는 CN에서 뽑음)에서 가져왔다. 맹약은 협방(우르수스는 핵심 맹약이 없음).
- 이름·문구: KR 서버에 아직 없는 오퍼레이터라 KR 문체로 손 번역(`tools/i18n/diy-ko-manual.json`) [비공식]. 이름은 비공식 번역에서 널리 쓰는 「테리토리야」(관리자 결정 2026-11-08; KR 출시 때 KR 이름으로 바꿈), 필드 “国度”는 KR 표가 같은 낱말을 옮긴 대로 “국가”(적 스킬 문구 「[국가] 영역」; 관리자 결정 2026-11-08).
- upstream 키트는 순서형 피해 판정 커널 뒤 판이라 우리 엔진에 맞춰 바꿨다(규칙은 같음):
  - 피해 호출 `dealDamage({ source, target, … })` → `dealDamage(source, target, { … })`. S3 확산이 어느 피해에 도는지는 `sim.md`의 `dminon_s_3[spread]`.
  - S2 처형(受戮)의 「회피 불가」: upstream의 취소 사유 표시(`ignoreCancelReasons`) → 그 피해의 `canDodge`를 끔.
  - S3 아무도 없는 국가(无人的国度)의 부상 관찰(버프 `observeInjury`, upstream 엔진 기능): 그 버프를 든 아군이 받는 적 피해를 `damaged`·`dodge` 훅으로 본다(회피된 피해도 — PRTS 「伤判效果」 문서: 대부분의 효과는 그대로 처리).
  - 자동 발동: act2autochess 표에 행이 없어 S2·S3 모두 `DEFAULT` + 스킬 범위 상자(y-3·y-10, `sim.md` 「스킬 범위 발동」). upstream은 `ACTIVE_RANGE`.
- 국가와 스킬의 규칙(2026-12-26, 공식 클라에서 확인 — CN 프리팹과 버프 템플릿 `dminon_*`):
  - 국가 위의 적은 칸이 아니라 공격 범위와 같은 충돌체 판정이고 지상 적만이다(능력 `Kingdom`의 `AutoLoadBoxRange`·`AdvancedSelector`, 다른 테리토리야의 범위는 `SharedCharacterRangeBehaviour`가 충돌체로 합침). 전에는 칸 판정이었다.
  - 재능 1은 배치 순간부터 1초마다 한 번 돈다(기절 중에도): 피해 뒤에 공격 속도 감소를 1초 건다. 국가를 벗어난 적도 그 1초는 느리고, 들어온 적은 다음 박자부터 느리다. 그가 떠나면 바로 풀린다. 여럿이면 가장 큰 감소 하나. 전에는 국가 위에 있는 동안 매 틱 걸었다.
  - 재능 2는 기절 → 피해 차례다.
  - S1은 시작 0.15초 뒤부터 0.15초마다 지상 적을 찾는다(전에는 매 틱, 공중 포함).
  - S2의 회피 불가는 0.15초마다 자신의 공격 범위(다른 테리토리야의 국가는 아님) 안 지상 적에게 0.2초 걸리는 버프다(전에는 국가 전체, 공중 포함).
  - S3의 아군 버프는 0.15초 뒤부터 0.15초마다 0.2초로 걸리고 직업·종류를 가리지 않는다(걷는 아군·소환물도 받음). 확산 피해는 x-5 안의 지상 적만이다(전에는 공중 포함).
- 키트 주석에 남은 추정 [추정·CN: CN에만 있는 클래스라 클라 로직을 못 읽음]: 기습 점프도 퇴장으로 봄, 전투 끝은 퇴장이 아님, S2 2회차를 배치마다 셈, S3 다른 테리토리야의 국가 위 적 동시 공격.
- 테스트: `test/content/op_dminon.test.js`(12) — 모든 폼, 세 스킬, 두 재능, 특성, 모듈, 실제 매치 경로 하나(upstream 테스트에 없어 더함). 선발 수 37 → 38명(폼 154 → 157). golden `diy-066`·`diy-067`(새 시나리오), 다른 가족 변화 없음.
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD·그림: CN 클라에서 뽑음(`add_operator.py`). 연결이 남은 이펙트(`fx-wiring-report.mjs`)는 fx 묶음 몫이다. 화면 확인 전이다.

## 유키 마코토 (2026-11-12, 관리자 결정)
- 관리자 결정 2026-11-12: 结城理(`char_4217_makoto`, 6성 스페셜리스트 인형사, 페르소나 3 리로드 콜라보, CN에만 있음)를 선발에 넣는다(`LOCAL_DIY_PICKS` 끝). upstream은 콜라보 6성을 선발에서 빼고 키트도 없다. 공개 키트가 하나 있으나 출처·라이선스가 밝혀지지 않아 쓰지 않고, 키트 `op-makoto.js`는 공식 CN 표·CN 클라의 프리팹(`char_4217_makoto`·`skchr_makoto_1~3`)과 버프 템플릿 34개(`makoto_*`)로 새로 썼다.
- 공식 규정 표(`act3autochess skillTriggerDataList`)에 그의 S3 행(`INVALID_IN_SKILL + ATTACK_RANGE_ENEMY + SKILL_RANGE_ENEMY`)이 있다 — 규정에서도 공식으로 고를 수 있는 오퍼레이터로 보인다. 이 행은 다른 새 목록 행처럼 읽지 않고 기본 전략(스킬 범위 x-1 상자)으로 둔다 [추정·CN: 목록 조건을 어떻게 합치는지는 CN 클라만 읽음]. 맹약 표에는 행이 없어 세 스킬 모두 `DEFAULT` + x-1 상자.
- 맹약: 맹약은 세력으로 받는다 — 맹약에서는 라테라노(`laterano` 부세력), 규정에서는 라테라노가 없어 협방(`fallbackBondId`). 이를 위해 빌드의 선발 맹약 계산을 그 시즌의 맹약만 보게 고쳤다(`tools/build-data.mjs buildBackups`: 규정의 전역 `bondInfoDict`에는 맹약 시즌의 라테라노가 남아 있어 규정 데이터 검사가 실패했음).
- 특성은 공용 인형사(`professions.js installDollkeeper`, 2초 교체·<대역> 20초·저지 0·교체 때 상태 이상과 기력 비움). 그만의 것:
  - 모든 스킬이 「패시브: <대역> 상태에서 페르소나 소환 / 액티브: 즉시 <대역>으로 교체」 — 발동하면 곧바로 교체(`makoto_s<n>_trigger`), 치명상으로 들어가도 같은 페르소나가 싸운다. 페르소나 범위는 모든 스킬의 x-1(반지름 2 마름모).
  - 재능 1 얽매이지 않는 힘: <대역>에서 공격력 +atk, 공격 딜레이 +0.4초, HP +max_hp_t1(PUM-Y 특성의 +max_hp가 더해짐 — 두 MULTIPLIER의 합). 본체에서 <대역>으로 바뀔 때(`makoto_switchbegin`의 모드 0 검사) x-1 안 적(지상·공중) 정지 sluggish초.
  - S1 오르페우스: 범위에 HP 50% 미만 아군(지상·공중)이 있으면 가장 낮은 비율을 heal_scale×공격력 치료, 없으면 지상 적 1명에 atk_scale×공격력 마법(`AbilitySelectableGroup`의 차례).
  - S2 타나토스: 지상 적 최대 max_target명에 atk_scale×공격력 마법, 맞은 적마다 prob 확률로 공포 fear초. 0.1초마다 범위(지상·공중)의 공포 상태 적 중 HP < kill_atk_scale×공격력이면 kill_damage 무출처 트루 대미지(로고스 S1과 같은 처형).
  - S3 타나토스: 지상·공중 적 최대 max_target명에 약점 대미지(`common_weak_damage` — 물리·마법 중 덜 막는 쪽), 공격 속도 +talent@attack_speed. 타나토스로 치명상을 입으면(`makoto_tr`의 모드 3 분기) 남은 <대역> 시간 동안 오르페우스: 공격 없음, 저지 block_cnt, 범위 안 오퍼레이터(소환물·장치 제외, `professionMask` 639; 자신 포함) 물리·마법 회피 prob, interval초마다 가장 다친 아군 최대 max_target_heal명을 0.5초 뒤 heal_scale×공격력 치료. 이 교체는 1.5초(`Doll_Skill_3_P1toP2_ChangeBegin` 0.5초 + `ChangeEnd` 1초 — 모델 클립 길이, 공용 교체와 같은 순서)이고 남은 시간을 쓰지 않는다(`makoto_assign_standing_time`).
  - S1·S2 페르소나나 오르페우스로 치명상을 입으면 쓰러진다(`makoto_tr`에 갈래 없음).
  - 재능 2 S.E.E.S. 리더: <대역> 시간이 끝나 돌아올 때(쓰러질 때는 아님) 교체 시작 1.6초 뒤(`makoto_allout_attack_damage` triggerInterval) 필드의 모든 유키 마코토(협동의 다른 플레이어 것 포함, 「중첩 가능」) 주변 x-1의 모든 적(지상·공중)에 그의 공격력 × atk_scale 트루 대미지.
- 키트 주석에 남은 추정:
  - [추정·CN: `SetCastSkillManualTriggerOnly`는 CN에만 있는 노드] S3 타나토스에서 스킬로 오르페우스로 바꾸는 길은 수동 발동 전용이라 자동 조작은 쓰지 않는다고 봄 — 치명상으로만 바뀐다(공용 특성의 기력 정지로 어차피 준비되지 않음).
  - [추정·CN] 돌아오는 교체와 총공격 자세(`Switch2Normal` 모드, `enter_normal_duration`) 길이는 표에 값이 없어 공용 2초 교체 안에 넣음. <대역>으로 들어가는 교체는 클립(`SwitchOut` 1초 + `Doll_Skill_<n>_SwitchIn` 1초)으로 공용 2초와 같다.
  - 규정 S3 목록 행은 위.
- 테스트: `test/content/op_makoto.test.js`(10) — 모든 폼·잠재, 세 스킬, 두 재능, 특성, PUM-Y 모듈, 실제 매치 경로(세 스킬). 선발 수 38 → 39명.
- 그림(2026-11-12): 페르소나 클립은 render.md, 이펙트는 fx.md 「유키 마코토 페르소나」. 그 때문에 키트가 S3 오르페우스 교체에 form 'orpheus'(fx `persona`)와 치료마다 `kitHit`을 보내고, 페르소나 공격 피해에 이펙트 순간(`moment`)을 단다.
- 소리(2026-11-13): audio.md 「유키 마코토 페르소나 소리」 — 같은 순간들(교체 fx `substitute`·`persona`·`swap`, `kitHit` `makoto:heal`, 처형·약점 피해의 `moment`, S1 치료 휘두름 신호 `HealAlly_Lt50Per`)에 이었다. 키트는 바꾸지 않았다.

## 선발 추가 사일런스 더 패러디그매틱·외드레르·메커니스트 (2026-11-12, 관리자 결정)
- 관리자 결정 2026-11-12: 규정 기물 셋(사일런스 더 패러디그매틱 `char_1031_slent2`·외드레르 `char_4088_hodrer`·메커니스트 `char_4230_mcnist`)을 선발에도 넣는다(`LOCAL_DIY_PICKS` 끝). 빌드는 시즌마다 그 시즌의 기물 명단을 선발에서 빼므로(`tools/build-data.mjs buildBackups` `roster`) **맹약 시즌 선발에만** 나오고, 규정에서는 지금처럼 기물이다. 키트는 하나: upstream 선발 키트(아래 「새 시즌 사일런스 더 패러디그매틱·외드레르·메커니스트」)를 `SEASON_KIT_FILES`에서 `OPERATOR_KIT_FILES`로 옮겼고, 규정 기물도 같은 키트를 쓴다(2026-12-02부터 키트는 charId 하나로 등록, `kitOf`).
- 선발 폼: 일반(E2 Lv1, 스킬 4, 모듈 없음)·5티어 정예(E2 Lv60, 스킬 7, 모듈 1단계)·6티어 정예(모듈 3단계). 6티어에서는 규정에 없던 3단계 효과가 온다 — 사일런스 BLS-X 최대 HP·BLS-Y 보호막, 외드레르 CRU-X 가호 31%·물리 대미지 +10%·CRU-Y 첫 타격 기절. 메커니스트의 유일한 모듈 SO-A는 통합 전략 모듈이라 선발로는 고를 수 없다(다른 모드 모듈 거부 규칙, `shared/diy.js isDiyModule` — 아이린·오올헤약 ISW-A와 같음): 선발 메커니스트는 모듈 없음. 키트는 SO-A를 1·3단계 모두 능력치만으로 읽는다(특성·재능 변경은 통합 전략 [몰락자의 흑류수해] 전용).
- 맹약: 세 명 모두 맹약 시즌에서 협방(사일런스 콜롬비아·라인 생명, 외드레르 바벨, 메커니스트 로도스·엘리트·콜롬비아 — 맹약 핵심 맹약에 없음).
- 자동 발동은 맹약 데이터대로(`resolveTrigger`): 외드레르 S3 `DEFAULT`(upstream 선발 시험의 `ACTIVE_RANGE`는 이 엔진에서 해당 없음, 규정과 같음), 메커니스트 S2·S3 `TAKE_DAMAGE`(중장 행).
- 한국어: 셋 다 KR 공식 표(메커니스트는 KR 서버 출시 전의 손 번역을 KR 공식으로 바꿈: 이름 「메커니스트」, 소환물 「구조적 원리」, 스킬 「군집 분석」·「협동방어 술식」·「공학 십자성」, 재능 「생명 방정식」, 통합 전략 [침몰자의 블랙 플로우]).
- 소리(2026-11-12, 버프 템플릿·투사체 — 키트가 사건에 싣는 `k`(audio.md 「키트가 사건에 싣는 소리 키」), `tools/assets/kit-sfx.mjs`): 사일런스 S3 불사 = `slent2_s_3`이 거는 버프의 `audioSignal` `slent2_shallow_grave_audio`(`ON_BUFF_START`, `p_imp_slblessbuff`) — sim `undying`. 메커니스트 S2 보호막이 S2 중에 깨질 때 = `mcnist_s_2_shield` ON_TAKE_DAMAGE의 폭발 갈래(`mcnist_s_2`가 있을 때)의 `PlayAudio mcnist_s_2_shield`(`p_imp_megnrshd`) — sim `shieldBreak` `on` 1, S2가 끝난 뒤 깨지는 갈래엔 소리가 없다. S3 구조적 원리의 돌진 = 투사체 BORN(`p_atk_megnrlgrfspt`)·착지 'aoe'의 REACH(`p_imp_megnrlgrfspt`): `mcnist_s_3_projectile_real`이 배치 방향과 좌우(`CheckFaceLOrR`)로 고르는 여섯 투사체 중 뱅크가 있는 넷은 같은 파일, 위·아래로 놓여 오른쪽을 보는 `_up_right`·`_down_right`엔 뱅크가 없어 무음 — sim `charge`에 좌우 `left`(공격한 대상 쪽, 없으면 배치 방향; 렌더가 돌리는 것과 같은 규칙, `op-mcnist.js chargeGraf`)를 실었다. S3 십자 = 던진 뒤 0.8초 착지에 `ON_CUSTOM_TRIGGER.mcnist_skill_attack_hit`(`p_imp_megnrlg_s`) 한 번 [추정·CN: 그 신호를 내는 노드를 버프 템플릿·프리팹·투사체에서 못 찾음 — CN 전용 클래스로 보임, 피해가 나는 착지에 냄]. 확인: `test/audio-season-sounds-third.test.js`·`test/content/op_slent2.test.js`·`op_mcnist.test.js`(사건의 `k`), 목록 `audio-bank-coverage-list.js`·`audio-skill-silence-list.js`의 todo 줄을 지움.
- 시험 `test/content/op_slent2_pick.test.js`(12)·`op_hodrer_pick.test.js`(9)·`op_mcnist_pick.test.js`(10): upstream 선발 시험(`9a3a12ee9^`)을 이 엔진에 맞춤(판 칸 번호 `COLS`, 위 자동 발동) — 모든 선발 폼·모듈, 세 스킬, 재능, 3단계 효과, 소환물, 실제 대전 경로(`test/helpers/diyPickMatch.js`, 세 스킬). 선발 수 39 → 42명.

## 규정 선발 추가 리드 더 플레임 섀도우·엑시아 더 뉴 커버넌트·티티 (2026-11-14, 관리자 결정)
- 관리자 결정 2026-11-14: 맹약에는 기물로 있고 규정에는 기물이 아닌 6성 중 셋(리드 더 플레임 섀도우 `char_1020_reed2`·엑시아 더 뉴 커버넌트 `char_1041_angel2`·티티 `char_4056_titi`)을 선발에 넣는다(`LOCAL_DIY_PICKS` 끝). 위 「선발 추가 사일런스 더 패러디그매틱·외드레르·메커니스트」의 반대 방향이다: 빌드가 시즌마다 그 시즌의 기물을 선발에서 빼므로 **규정 시즌 선발에만** 나오고, 맹약에서는 지금처럼 기물이다. 맹약의 나머지 6성 기물(14명)은 요청이 있을 때만 넣는다(같은 결정).
- 키트: 맹약 기물 키트를 그대로 쓴다 — `ops/op-reed2.js`·`op-angel2.js`·`op-titi.js`는 각 기물 키트(`chess_char_6_08`·`6_13`·`5_02`)를 `shared/chessPick.js chessKitAsPick`으로 감싼 것뿐이다. 기물 키트는 그 기물의 기본 스킬을 키트의 `skill`에, 나머지를 `skills`에 쓰는데 선발 기물은 `skills`에서만 명세를 받으므로(`content/index.js selectSkillSpec`) 기본 스킬(리드 S3·엑시아 S2·티티 S3)을 `skills`에 옮겨 넣고, 선발 기록에는 기본 스킬 표시가 없으므로(백업 폼) 기물의 기본을 표시해 넘긴다 — 리드의 「작열 흔적은 스킬 종료까지」를 S3에만 붙이는 판정(`onDefaultSkill`)이 그 표시를 본다. 수치는 모두 선발 기록에서 읽는다.
- 선발 폼과 기물 폼: 세 기물 모두 E2 Lv1 스킬 4 / E2 Lv60 스킬 7이라 선발 폼과 같다. 리드·엑시아는 6티어 기물이라 모듈 3단계까지 키트에 있고, 5티어 선발 정예의 1단계는 기록이 그 단계 부분만 준다. 티티는 5티어 기물(모듈 1단계)이라 6티어 선발 정예에서 처음 3단계가 오는데, 3단계에서 바뀌는 것은 제1재능의 수치뿐(정지한 적 추가 피해 16% → 31%, 잠든 적 피해 32% → 42%, `talentChanges` 0번)이고 키트는 그 재능 수치를 기록에서 읽는다. 특성은 단계마다 같다.
- 규정 핵심 맹약: 티티 사르곤(세력 태그대로, 공식과 같음), 리드·엑시아 협동방어(`emptyShip`; `backups.json diy.operators[…].bonds`). 관리자 결정 2026-11-15(공식 규정 판에서 확인, 셋 모두): 세력 태그를 전부 보면 리드는 빅토리아(`victoria`), 엑시아는 염국(`lungmen`)이지만 공식은 둘 다 협동방어다. 처음에는 빌드의 예외 표(`DIY_BOND_OVERRIDES`)에 적었고, 2026-12-01에 규정의 판정 규칙을 찾아 표를 지웠다 — 아래 「선발의 핵심 맹약」. 재발 방지: `test/content/diy_act2_chess_picks.test.js` 첫 시험(맹약 확인). 엑시아의 소환물(`token_10056_angel2_target`)은 선발 폼마다 변형이 생긴다.
- 그림·소리·이름: 맹약 기물과 같은 오퍼레이터라 새로 뽑은 것은 없다 [화면 미확인: 규정 선발 화면과 전투에서 확인할 것]. 이름·스킬·재능 설명은 시즌 번역 덮개(`data/i18n/<lang>.act3autochess.json`)에 있어야 보인다 — 선발을 더하면 `node tools/i18n/build-ko-pack.mjs --offline`과 `node tools/build-i18n.mjs --lang <en|ja|zh-TW> --offline`으로 다시 만든다(처음 추가 때 빠져 중국어로 보였음). 재발 방지: `test/i18n-ko-season.test.js` 「every season's 自选 picks read in Korean」(모든 시즌 선발의 이름·스킬·재능·특성).
- 시험 `test/content/diy_act2_chess_picks.test.js`(4): 규정에서만 제공, 키트 일치와 기본 스킬 표시, 모든 선발 폼(6티어 일반, 5·6티어 정예 × 모듈 각각·없음) × 세 스킬을 규정 실제 대전 경로로(`test/helpers/diyPickMatch.js`에 시즌·슬롯·확정 자선 편대 단계를 더함), 티티 3단계 재능 수치. 시즌마다 선발 목록이 다른 것을 보는 시험은 `test/helpers/seasonPicks.js`(목록에서 그 시즌 기물을 뺀 것)를 쓴다. 재발 방지: `test/content/kits_layout.test.js` 「a 自选 kit file op-<codename>.js」가 모든 시즌의 선발을 그 시즌 데이터로 훑어 모든 스킬이 `skills`에 있는지 본다(감싸기를 빼면 티티 S3에서 실패함을 확인). 선발 수 42 → 45명(맹약 42, 규정 12).
- 선발 훑기 시험(2026-11-17): 모든 오퍼레이터 × 스킬을 도는 소리·이펙트 훑기(`test/helpers/audio-sweep.js`를 쓰는 `test/audio-impact-sweep.test.js`·`audio-skill-silence.test.js`·`audio-late-entry.test.js`·`sim/skill-strike.test.js`, `test/render/op-sweep-fx.test.js`)는 맹약 데이터로만 돌아 규정 전용 선발 셋을 뺐었다 — 맹약에서는 셋이 기물이라 선발 폼이 없다. 이제 모든 시즌의 선발을 한 번씩, 그 선발을 처음 내놓는 시즌(맹약 먼저)의 데이터로 돈다: `test/helpers/seasonPicks.js seasonPickList`, 시험 하네스 `makeBattle`의 `season`(그 시즌 데이터 위에 `defs`, 선발·대체 오퍼레이터도 그 데이터로 만듦; 없으면 전과 같이 기본 시즌). 고르기 화면 시험(`test/ui/diy-ui.test.js`)은 시즌마다 모든 슬롯이 그 시즌 선발을 세 스킬로 내놓는지 본다. 소리 훑기(`sweepCases`)의 기물 쪽도 같다(2026-11-17): 맹약 기물은 전과 같이 기물 키 이름으로, 그 뒤 앞 시즌의 기물이 돌리지 않은 오퍼레이터 × 스킬만 그 시즌 데이터로 `<시즌>/<기물 키>` 이름으로 돈다(규정 86건, 예 `act3autochess/chess_char_1_05_b` 무스; 2026-12-25까지는 짝을 대체 기록으로 세어 48건 → `audio.md` 「스킬 타격음 전수」 「무엇을 도는가」). 규정은 맹약의 기물 키를 다른 오퍼레이터에 다시 쓰므로 시즌을 빼면 오류 없이 맹약의 다른 오퍼레이터가 깔린다. 새로 잡힌 넷은 목록에 근거와 함께 적음: 프로스트리프 S2·“레이지 아이언하이드” S1(`test/audio-skill-silence-list.js`), Miss.Christine S2·브리지드 S2(`test/audio-impact-sweep.test.js REPEATED` — 키트 소리 위에 스킬 피해 대체 타격음이 겹침, 둘 다 그 피해에 `k` `[]`가 없음, 공식과는 아직 안 맞춰 봄). 재발 방지: `test/render/op-sweep-fx.test.js` 「the sweep fields every season's picks」(시즌을 빼면 규정 선발에서 실패함을 확인), `test/ui/diy-ui.test.js` 「each season's picker lists that season's picks」, `test/audio-impact-sweep.test.js` 「the sweep fields every season's chess operators, stand-ins and their skills, each on its season's data」(시즌을 빼면 실패함을 확인).

- 엑시아 더 뉴 커버넌트 S2 방벽의 양(2027-01-01, 공식 클라에서 확인): 그녀의 것도, 공격 속도를 빼앗긴 아군의 것도 **그녀의** 최대 체력 × `shield_max_hp_ratio`다 — 템플릿 `angel2_s_2[shield]`의 ON_BUFF_START가
  버프 출처(BUFF_SOURCE)의 MAX_HP를 읽고, 아군 쪽 버프를 만드는 `angel2_s_2[select_target]`의 출처는 탄을 더 받는 그녀다(PRTS 비고 「获得的屏障均以自身生命上限为标准计算」). 전에는 아군의 것을 그 아군의 최대 체력으로 셈했다. 시험 `test/sim/playtest6-skills.test.js`.
- 투사체의 충돌 반지름·수명(2026-12-16): 엑시아 더 뉴 커버넌트 S3 좌표 포격의 반지름(`projectile_chr_angel2_s3_start` 1.8), 재능 폭격의
  반지름·닿는 때(`projectile_chr_angel2_t1` 1.3, 수명 0.3초가 끝날 때)와 제시카 더 리버레이티드(`char_1034_jesca2`, 오퍼레이터) S3 포탄의
  충돌 반지름(`projectile_chr_jesca2_s3_bomb`의 `Selector` 0.5)은 키트의 손 값이 아니라 추출 기록에서 읽는다 — `op_projectiles.py
  collider_radii`가 투사체 프리팹 루트·자식(`Selector`·`Range`)의 `CircleCollider2D` 반지름을 `radius`(중심에서 비켜 있으면 `roff`)로
  적고(한 프리팹에 서로 다른 원이 여럿이면 추출이 멈춤), 키트가 `tier1.js shotRecord`(날지 않는 탄도 — `namedRec`은 나는 것만)로 읽는다.
  값은 전과 같다(손 값 `AIRSTRIKE_RADIUS`·`BOMB_RADIUS`·`BOMB_DELAY`·`BOMB_HIT_RADIUS` 지움). 재발 방지: `test/sim/op-shot.test.js`(기록의
  반지름·수명), `test/content/kits_alt_t6.test.js`·`op_jesca2.test.js`(키트가 기록으로 돔).
  같은 날 넷을 더 옮김: 메테오라이트(`char_219_meteo`) S1·S2 폭발(`projectile_meteo_s1` 2.0·`_s2` 1.2), 포덴코(`char_258_podego`) S2 포자
  구름(`projectile_chr_podego_s2` 0.9, 중심이 `roff` [−0.03, 0.02]만큼 비킴), 위셔델(`char_1035_wisdel`) 특성·S1·S2 과부하·S3의 폭발
  (`projectile_chr_wisdel_default` 0.9·`_s1` 1.1·`_s2` 0.9·`_s3` 2.5 — S2 일반 공격의 여진도 `_s2`의 원으로, 엔진의 그 스플래시는 특성 것),
  첸 더 던스트릭(`char_1050_chen3`) S3 검기(`projectile_chr_chen3_s3`의 `Selector` 1.3). 유닛이 생기기 전 키트를 만들 때 읽는 것(특성·스킬
  `attack`의 `splashRadius`)은 `tier1.js shotCollider(def, key)`(정의의 `raw.shot`; 반지름 없으면 멈춤)로 읽는다. 손 값
  `S1_RADIUS`·`S2_RADIUS`·`SPORE_RADIUS`·`SPORE_OFF`·`WIS_SPLASH`·`WIS_S1_SPLASH`·`WIS_S3_SPLASH`·`QI_RADIUS` 지움, 값 같음(golden 그대로).
  재발 방지: 원인 제거 — 키트가 기록을 읽음(`test/content/op_meteo.test.js`가 기록 값을 봄).
  같은 날 다섯을 더 옮김: 에이야퍄들라(`char_180_amgoat`) S2 폭발(`projectile_amgoat_s2` 1.5), 블레이즈 디 이그나이팅 스파크
  (`char_1040_blaze2`) S3 스플래시(`projectile_chr_blaze2_s3` 1.7 — 절처중연 기절 반경 1.7은 탄이 아니라 재능 반경이라 그대로), 시빌라이트
  에테르나(`char_4134_cetsyr`) 微尘 충돌(`projectile_chr_cetsyr_talent` 0.4), W(`char_113_cqbw`) 일반 공격 스플래시·S1 유탄·S3 폭탄
  (`projectile_chr_cqbw` 1.0·`_s1` 1.2·`_s3` 1.2; 적 방향의 1.35는 투사체가 아니라 소환물 스킬 트리거의 원 — sim.md 「원 트리거」), 골든글로우(`char_377_gdglow`) 信标的愤怒 폭발
  (`projectile_chr_gdglow_funnel_s12_3` / `_s3_4`, 여덟 기록 모두 1.1 — 2026-12-17부터 그 원은 블랙보드로 다시 재어 1.0, 「투사체 원의 반경」). 손 값 `IGNITE_RADIUS`·`BLAZE_S3_SPLASH`·`MOTE_HIT_RADIUS`·`SPLASH`·
  `GRENADE_RADIUS`·`BOMB_RADIUS`·`BLAST_RADIUS` 지움(`BLAST_RADIUS`는 내보내던 것, 시험이 기록에서 읽음), 값 같음(golden 그대로).
  재발 방지: 원인 제거 — 키트가 기록을 읽음(`test/content/op_gdglow.test.js`·`op_cqbw.test.js`·`op_amgoat.test.js`가 키트를 돌림).
  같은 날 다섯을 더 옮김: 그레이 더 라이트닝베어러(`char_1027_greyy2`) S2 신호탄 반경(`projectile_chr_greyy2_s2` 1), 그레이(`char_253_greyy`) 특성
  스플래시(`projectile_greyy` 1), 아이린(`char_4009_irene`) S3 폭격(`projectile_chr_irene_s_3` 1.1), 켈시 에스페란타(`char_1052_kalts2`) S2 의료
  유닛(`projectile_chr_kalts2_s2_dmg` 1.5)과 S3 비행 충돌(`projectile_chr_kalts2_s3_2` 2.2), 리프레사(`char_4031_liesel`) S2 탄(`projectile_chr_liesel_s2_1`
  1.7). 리프레사 S1의 1.7은 대체된 공격에 탄 기록이 없어 PRTS 값 그대로(`S1_SPLASH`로 이름만 바꿈; S2 탄은 재능 계산에서 이미 빠짐). 손 값
  `ORB_RADIUS`·`S3_SPLASH`·`S2_RADIUS`·`TRANSPORT_RADIUS`·`SKILL_SPLASH`와 그레이의 손 1.0 지움, 값 같음(golden 그대로).
  재발 방지: 원인 제거 — 키트가 기록을 읽음(`test/content/op_liesel.test.js` 등 각 키트 시험이 키트를 돌림).
  같은 날 다섯을 더 옮김: 만트라(`char_4204_mantra`) 의식 연쇄 뛰기 반지름(`projectile_chr_mantra_s2` 2)과 무언위진 튕김 반지름(`projectile_chr_mantra_s3_2`
  2, 두 반지름이 한 손 상수 `JUMP_RADIUS`였음), `char_4152_morphs`(KR 이름 없음) S3 스플래시(`projectile_chr_morphs_s3` 1.5), 로즈몬티스(`char_391_rosmon`)
  S2 스플래시(`projectile_chr_rosmon_s2` 1.5), 산탈라(`char_341_sntlla`) S2 얼음 송곳(`projectile_chr_sntlla_s2` 1.5), 위디(`char_400_weedy`) S2 물대포
  (`projectile_weedy_s2` 0.9)와 S3 액체질소(`projectile_weedy_s3` 1.2; 포탑의 탄도 같은 기록이라 주인 위디의 기록에서 읽어 `liquidNitrogen`의 `splash`로 넘김). 손 값
  `JUMP_RADIUS`·`S3_SPLASH_RADIUS`·`ROSMON_S2_SPLASH`·`ICICLE_RADIUS`·`WATER_SPLASH`·`NITRO_SPLASH`(위디 둘은 내보내던 것, 시험은 글로 씀) 지움, 값 같음(golden
  그대로). 로즈몬티스 기본 공격의 0.9는 병과 프로필 줄이라 그대로.
  재발 방지: 원인 제거 — 키트가 기록을 읽음(`test/content/op_weedy.test.js` 등 각 키트 시험이 키트를 돌림).
- **투사체 원의 반경** (2026-12-16, 공식 클라에서 확인 — `HitBehaviour.Init`·`AuraHitBehaviour.Init`·`Range.Reset`·`PhysicsRange.OnInit`·
  `CircleRange.InitCollidersIfNot`·`UpdateExtend`; 판정 줄 `HitBehaviour.Init`·`InitCollidersIfNot`는 2026-12-17 기계어로 대조함): 타격 행동에 `_rangeToLoad`가 있으면 투사체를 만들 때 그 원을 다시 잰다 — 값은 투사체
  블랙보드의 `projectile_range`(없으면 1; 스킬의 `attack@projectile_range`가 공격 투사체의 것)에 `range_scale`을 곱한 것(`HitBehaviour`는
  `_ignoreRangeScale`이 아닐 때). 원(`CircleRange`)이 `_scaleble`이면 반경 = 그 값 × 프리팹 원의 반경, 아니면 반경 = 그 값(프리팹 원의 반경은
  안 쓰임). `_rangeToLoad`가 없는 타격 행동(로즈몬티스 `projectile_chr_rosmon_A`, 선택기·튕김 행동)은 프리팹 원 그대로. 그래서 기록 `radius`
  (`op_projectiles.py collider_radii`)만으로는 반경이 정해지지 않는다: 예비 오퍼레이터 Pith(`char_612_accast`)의 평타 탄은 고정 원 0.9이지만
  특성 `attack@projectile_range` 1.1이 반경이다(PRTS 溅射半径一览의 0.9는 원을 읽은 값). 키트 넷은 공식과 같다: 틴맨(`char_4151_tinman`)
  S1·S2(고정 원, `projectile_range` 1·2), 울피아누스(`char_4145_ulpia`) S3 닻(늘는 원 1.0 × 1.8 — 키트가 기록 원을 곱함), 메커니스트(`char_4230_mcnist`)
  S3(늘는 원 1.0 × 1.5)와 S1(`SelectorHitBehaviour`의 `_resetRangeSelectorByBB`, 늘는 원 1.0 — 그 클래스는 안 읽음, 어느 쪽이든
  1.1), 님프(`char_4146_nymph`) S2(고정 원 1.5 = `projectile_range` 1.5). 키트의 손 기본값(1.5)은 키가 없을 때의 공식 값 1로 바꿈(자료엔 늘
  키가 있어 동작 같음, golden 그대로).
  2026-12-17: 추출(`op_projectiles.py collider_radii`)이 원마다 그 원의 `CircleRange`를 어느 타격 행동이 `_rangeToLoad`로 싣는지와
  `_scaleble`을 읽어 기록에 `load`('scale' = × 프리팹 원, 'set' = 값 그대로)를 싣고, 공식 하나(`server/sim/projectiles.js shotRadius`)가
  반경을 잰다 — `tier1.js shotCollider`(실린 원이면 투사체가 지닌 블랙보드를 꼭 받음, 공격 투사체는 접두 `attack@`)와 병과 프로필
  (`professions.js resolveProfile`: 스플래시 병과는 일반 공격 탄 기록에 원이 있으면 특성 블랙보드로 잰 그 원, 없으면 표의 손 반경)이
  그것을 읽는다. 값이 바뀐 것은 골든글로우(`char_377_gdglow`) 信标的愤怒 폭발 하나: 고정 원 1.1에 키 없음 → 1.0(golden `diy-077` 이동).
  예비 오퍼레이터 Pith(`char_612_accast`) 키트(`standin-accast.js`)는 이미 특성 1.1·S1 1.5·S3 1.2를 읽고 있었고(일반 스킬 내용을
  쓰지 않음) 이제 같은 공식으로 읽는다; 일반 스킬 내용(`generic.js`)으로 도는 유닛 가운데 `projectile_range`를 가진 것은 없다
  (2026-12-17 자료 훑기). 인포서(`char_4036_forcer`) S2·엑시아 더 뉴 커버넌트(`char_1041_angel2`) S3·재능 폭격·메테오라이트(`char_219_meteo`) S1·S2 등 늘는 원을 읽던 키트도
  `shotCollider`로 옮김(값 같음). `range_scale`(속성)은 이 모드에서 그것을 주는 것이 없어 읽지 않는다.
  재발 방지: `test/content/shot_radius.test.js`(공식과, 실린 원의 투사체 키를 이름으로 쓰는 키트가 `shotCollider`를 거치는지 훑기 — 블랙보드를
  스스로 읽는 키트는 까닭과 함께 예외 표).

## 선발의 핵심 맹약 (2026-12-01, 관리자 결정)
- 선발의 핵심 맹약은 표에 적힌 값이 아니다. 오퍼레이터 표(`character_table`)의 소속 태그(`mainPower`·`subPower`의 국가 `nationId`·그룹 `groupId`·팀 `teamId`)를 핵심 맹약의 `powerIdList`(공용 `autoChessData.bondInfoDict`, 시즌마다 같은 한 벌)와 맞춰 정하고, 맞는 것이 없으면 `constData.fallbackBondId`(협동방어 `emptyShip`)다(PRTS 「卫戍协议」 「甄选加入的干员会根据其实际阵营所属分配核心盟约，若没有可匹配的则改为分配协防干员盟约」). 맞는 맹약이 여럿이면 다 받는다. **어느 태그를 보는지는 시즌마다 다르다**(관리자 결정 2026-12-01, 공식 판에서 본 사례로):
  - 맹약(상·하반기): 태그를 전부 본다. 맹약 상반기 선발 리드 더 플레임 섀도우(빅토리아·타라)가 빅토리아였다.
  - 규정(시즌 스위치 `pickBondPerPower`): 주세력·부세력마다 **가장 구체적인 태그 하나**(팀, 없으면 그룹, 없으면 국가)만 본다. 그래서 핵심 맹약 목록에 없는 그룹(타라·펭귄 로지스틱스·라인 생명 등)이 국가를 가린다. 공식 규정 판의 선발 13명이 모두 이 규칙과 맞는다: 안젤리나 더 멜로우 위시 시라쿠사(로도스 / 시라쿠사), 왕 염국(세 `sui`는 염국 목록에 있음), 키린R 야토 `char_1029_yato2` 협동방어, 팬텀 `char_250_phatom` 빅토리아, 크라운슬레이어 `char_1502_crosly` 시라쿠사·우르수스(로도스 / 시라쿠사, 우르수스), 리드 더 플레임 섀도우·네크라스 협동방어(빅토리아·타라), 엑시아 더 뉴 커버넌트 협동방어(룽먼·펭귄 로지스틱스 / 라테라노), 티티 사르곤, 도로시 `char_4048_doroth` 협동방어(콜롬비아·라인 생명), 스와이어 디 엘리건트 위트 `char_1033_swire2` 염국. 태그를 전부 보는 규칙으로는 리드·네크라스(빅토리아)와 엑시아(염국)가 틀린다.
- 같은 표를 두고 결과가 갈리므로 바뀐 것은 서버의 판정이다 [추정·서버: 표에 이를 정하는 필드가 없고, 클라에도 선발 맹약을 정하는 곳이 없음]. 팀과 그룹 중 무엇이 먼저인지는 가를 사례가 아직 없다(둘 다 있는 선발이 없음).
- 맹약 하반기 선발 네크라스(빅토리아·타라)는 공식 확인이 없다 [추정·서버: 맹약 하반기 선발 사례가 없음]. 같은 시즌 묶음인 상반기의 리드를 따라 빅토리아로 둔다(관리자 결정 2026-12-01). 반대쪽 근거: 상반기 일반 기물 네크라스(`chess_char_6_10_a`)의 맹약은 신속(`swiftShip`)뿐이다. 다만 일반 기물의 맹약은 기획이 한 명씩 적은 값이라 선발 규칙의 근거가 되지 못한다 — 타라 소속 기물이 상반기 네크라스는 빅토리아 아님, 하반기 리드는 빅토리아, 규정 브리지드 `char_4177_brigid`는 빅토리아로 시즌마다 다르다.
- 구현: `tools/diy-bonds.mjs`(`bondTagsOf`·`pickCoreBonds`)를 `tools/build-data.mjs buildBackups`가 시즌 스위치 `pickBondPerPower`(`shared/seasons.js`, 규정만 켬)로 불러 `diy.operators[…].bonds`를 만든다. 재능이 쓰는 `powers`(태그 전부)는 그대로다. 예외 표 `DIY_BOND_OVERRIDES`는 지웠다(리드·엑시아가 규칙으로 나옴). 새 시즌은 스위치가 꺼진 채로 맹약 규칙을 받으니, 그 시즌 공식 사례를 보고 정한다.
- 재발 방지: `test/backups.test.js` 「the core-bond rule of each season gives the official game's bonds」(위 공식 사례 12건을 시즌 규칙으로 돌림, 우리 선발이 아닌 오퍼레이터 포함; 규정 스위치를 끄면 실패함을 확인).

## 선발 추가 나란투야·골든글로우·네크라스·이프리트 (2026-11-29, 관리자 결정)
- 관리자 결정 2026-11-29: 맹약 상반기의 6티어 기물 넷(나란투야 `char_4138_narant`·골든글로우 `char_377_gdglow`·네크라스 `char_450_necras`·이프리트 `char_134_ifrit`)을 먼저 선발 키트로 만들고, 지금 시즌 둘(맹약 하반기·규정)의 선발로도 넣는다(`LOCAL_DIY_PICKS` 끝). 두 시즌 모두 넷이 기물이 아니라 양쪽 선발 후보에 나온다(관리자 결정 2026-11-02 「가져온 오퍼레이터는 지금 시즌 선발에도 바로 공개」). 맹약 상반기 기물로 세우는 것은 그 시즌 데이터가 생긴 뒤다.
- 이름·문구: 넷 모두 KR 서버에 있어 KR 공식 표(`tools/i18n/build-ko-diy.mjs`). 나란투야 둘째 모듈 LPS-Y 「'보스에게'」와 스킨 「정직과 진실함」도 KR 공식 표(출시 전의 손 번역은 지움).
- 맹약(세력 태그대로): 나란투야 사르곤, 골든글로우·네크라스 빅토리아, 이프리트 협방(콜롬비아·라인 생명은 핵심 맹약이 없음). 규정은 소속마다 가장 구체적인 태그 하나로 정해 네크라스만 협동방어(빅토리아·타라 → 타라)가 된다 — 아래 「선발의 핵심 맹약」(`backups.json diy.operators[…].bonds`).
- 키트·시험: 커널 직전 판(`9a3a12ee9^`)의 upstream 키트·시험을 가져와 공식 클라에서 확인한 값으로 바꿨다. 발동: 공식 표 `skillTriggerDataList`에 행이 있는 것은 골든글로우 S3(`GDGLOW_SKILL_2`)뿐이고 나머지는 `DEFAULT`(스킬 범위 상자가 있으면 그 상자, `sim.md` 「스킬 범위 발동」). 골든글로우 S2의 `trigger: 'SP_FULL'`은 자신에게만 듣는 AUTO 스킬이라 그대로 둔다(kits README 체크리스트 5).
- **골든글로우**: S1·S2 동안에도 **자기 공격을 계속한다**(공식 클라에서 확인: 스킬 모드 S1·S2의 공격이 `projectile_chr_gdglow_s1`·`_s2` — 기본 공격과 같은 법술·`atk_scale` 1 — 을 쏘고, 그 모드의 `OverrideTrait`가 특성 드론 추가 피해를 끈다). 「공격 중지」는 S3뿐(S3 모드 공격에 투사체가 없음, 스킬 문구 「停止攻击」). upstream은 세 스킬 모두 공격을 멈췄다. 키트는 S1·S2 동안 프로필의 `funnelMul`을 떼어(락락 S2의 꼴) 몸통 사격만 남긴다.
- **네크라스**: S1은 시전 시작이 아니라 `Skill_1` 클립의 OnAttack 프레임(0.5초)에 소환물을 다시 부른다(스킬 능력 `_waitForAttackEvent`, `onStrike`). S2의 연결은 시전 때 고른 대상에게 `_preDelay` 0.63초 뒤 나간 연결 투사체가 닿을 때 시작한다(잠·틱도 그때부터; 그 전에 기절하면 끝; 끝은 sim.md 「투사체를 기다리는 시전」). 소환물 「비탄의 하인」 모델은 로컬 클라에서 뽑았고(`extract.py TOKEN_SPINES`), 클립은 프리팹 키 표가 정한다(손 표는 2026-12-10에 지움): 기본 형태 `Attack_2`·`Idle_2`·`Start_2`·`Die_2`·`Stun_2`, 특수 형태(Dragon 모드) `Attack`·`Idle`·`Start`·`Die`·`Stun`(`anim_keys.py tokens_of` → `anim-keys.mjs tokenKeyRoles`, `fx.md` 「선발 네크라스의 소환물·S1·S2 이펙트」). 특수 형태의 「몸에 두른 분노」(`sktok_necras_skeltn_3`) 첫 타격은 시전 0.7초 뒤다(2026-12-04, 공식 클라에서 확인 — 앞의 「시전 순간」 추정을 거둠): 스킬 능력은 `ActiveBuffAbility`(`_waitForCasting` 꺼짐 → 고정 틱 하나 뒤 `skeltn_s_3[mode]`가 Skill 모드로 바꿈), 바뀐 모드의 공격은 다음 틱에 시전되고, 그 공격 `ChannelingMeleeAttack`(`_waitForAttackEvent` 1, `_triggerDelta` 1초)의 클립을 `ThreePartChannelingAnimation`이 튼다 — `Skill_Begin`(0.567초)에는 OnAttack이 없어 첫 타는 `Skill_Loop`의 OnAttack(0.067초)이고, 그 뒤 1초마다(공속 무관) 8초에 8타. 시작·끝 클립 배율(`UpdatePlaybackSpeed`)은 능력 시간이 두 클립의 합 0.9초 이하일 때만 바뀌어 1로 둔다(능력 시간 = `ChannelingMeleeAttack.get_cooldown` = `duration` 8초; 2026-12-10 공식 클라에서 확인)(`op-necras.js CHANNEL_FIRST`).
- **나란투야**: 남은 추정 여섯을 공식 클라에서 확인했다(2026-12-04). 둘은 키트가 달라 고쳤다 — ① LPS-Y 「회수 5번마다 SP 1」은 S3 한 번에 부메랑 셋을 던져도 **한 번**으로 센다: 모듈 특성 `BoomberangTrait`의 `_activeBuffsWhenProjectileComeback`(`narant_e_003_t_1[come_back_trigger]` → `[handler]`가 `cur_come_back_cnt` +1, `come_back_cnt` 이상이면 0으로 되돌리고 SP)은 `_OnProjectileComeBack`이 나가 있는 부메랑이 0이 될 때만 붙인다(S3 회수 폭발 `narant_s_3[AOE]`도 같은 목록이라 한 번). 앞의 「셋으로 셈」 추정을 거둔다. S3가 켜질 때 이미 날던 일반 부메랑은 S3 중에 회수돼도 하나다. ② 재능 1 「'본 것, 얻은 것'」 훔치기는 S3 회수 폭발에도 일어난다: `narant_t_1[steal]`(정예 LPS-X 2단계 `narant_e_t_1`)은 ON_BEFORE_TARGET_APPLY_MODIFIER의 `IsDamage`(`Modifier.isDamage` = 피해 유형이 없음·치료가 아니고 대상이 HP) 뒤라 공격만이 아니라 그녀의 모든 피해다(앞의 「폭발 제외」 추정을 거둠). 넷은 키트와 같았다 — ③ 훔치기(`StealAttributeAbility` `narant_steal_atk`·`_def`, `_formulaType` 2): 적마다 잃는 양은 따로 상한, 그녀가 얻는 양은 합을 같은 상한으로 자르고 그 적이 쓰러져도 남는다(`_finishOwnerBuffWhenTargetInvalid` 꺼짐); 적의 손실은 그녀 버프의 파생 버프(`_finishTargetBuffWhenInvalid`)라 그녀가 떠날 때 `OnDetached`가 그녀 버프를 지우면 함께 돌아간다. ④ LPS-Y 3단계 「6초 동안 피해 없음」 시계는 배치부터: `narant_e_003_t_2[unharmed_handler]`가 ON_BUFF_START에 6초 타이머를 만들고 피해(`IsDamage`)마다 다시 건다. ⑤ S1은 `ToggleSkill`(지속 버프 INFINITY)이고 이 모드 자동 조작은 켜진 토글 스킬을 다시 쓰지 않아(`_CheckToggleSkill`, 위 「선발 오퍼레이터」 절의 사키코 S2) 떠날 때까지 켜져 있다. ⑥ S3 부메랑 셋은 한 대상에게: 모드 공격 `MultiRangedAttack`(`_additionalTimes` 2)의 추가 시전마다 `AbilityStandard.UpdateTargets`가 `_alwaysIncludeTarget`·대상 1로 입력 대상을 다시 넣는다(살아 있는 동안). 훔친 공격력·방어력은 **양쪽 모두 최종 가산**(FINAL_ADDITION — 퍼센트 버프에 곱해지지 않음, 2026-12-06 공식 클라에서 확인해 고침): 그녀 쪽은 `_RefreshOwnerStatus`가 합을 `_formulaType` 2로 그녀 버프에 고쳐 넣고, 적 쪽은 `CastToTarget`이 블랙보드 `atk`·`def`에 −값을 넣어 붙이는 버프 `steal_attr_target[atk]`·`[def]`(버프 표: 수정자가 FINAL_ADDITION·블랙보드에서 읽음, 지속 `steal_duration` 3600초)다. 프리팹 `_keepTargetAttributeAtLeastOneAfterSteal`은 꺼짐. 키트는 기본 가산(`atkFlat`·`defFlat`)이었다 → `atkFinal`·`defFinal`(엔진에 최종 가산 방어력 키 `defFinal`을 더함, `units.js _recalc`). 재발 방지: `test/content/op_narant.test.js` 「S3 吞日」·「LPS-Y」·「T1 “我见，我得”」(+50 % 버프 아래 훔친 양).
- **이프리트**: S3 灼地의 생명 유실은 이펙트 없는 주기적 유실(`silent`, `fx.md` 「효과 없는 주기적 유실」). 남은 추정 넷을 공식 클라에서 확인했다(2026-12-04). 둘은 키트가 달라 고쳤다 — ① 재능 1 「정신 융해」 저항 감소(charpack `ifrit_t_1`, 저항 FINAL_SCALER)와 S2 炎爆의 `ifrit_s_2`(방어력 감소·灼伤)·S3 灼地의 `ifrit_s_3`(저항 −7/−10 ADDITION)은 모두 `independentCharacterSource`라, 클라가 덮어쓰기 묶음을 버프 키 + 「^」 + 건 오퍼레이터의 카드 uid로 만든다(`Buff.Reset`) — 이프리트 둘이면 각자 하나씩 남아 저항이 ×0.56 × 0.56(최종 곱은 서로 곱함), 방어력 감소·灼伤도 둘. 한 이프리트의 것은 하나(DEFAULT, 최대 1층). 앞의 「여럿이면 가장 센 하나」 추정을 거둔다(키트 `perSource`). ② BLA-D 2단계 이상의 추가 원소 피해(`ifrit_e_003_ele`)는 `PassiveAttachmentAbility` `_targetFamilyMask` 31 = ALL(공격·전투·스킬·재능·일반)이라 대상에게 시전하는 그녀의 모든 능력(평타, 炎爆 공격, 灼地 틱)에 붙고(키트와 같음), `AbilityStandard.OnCastOnTarget`이 덧붙은 버프 → 능력의 버프 → 피해 동작 차례로 돌므로 **그 타격의 피해보다 먼저** 들어간다 — 연소 폭발 검사도 그 타격의 8 % 연소 손상 전이고, 타격이 회피돼도 들어간다. 키트는 타격이 들어간 뒤(`damaged`)에 줬다 → `hit`로. 둘은 키트와 같았다 — ③ S3 저항 감소는 같은 틱 피해보다 먼저(능력 `ChannelingMeleeAttack`의 `_activeBuffs`, 같은 차례). ④ S3 자기 유실(`periodic_damage_by_hp_ratio[skip_modifier_fix]`)은 `DamageViaMaxHpRatio`가 최대 HP × `hp_ratio`를 PURE·공격력 배율 1·더하기 0으로 넘겨 한 번에 표기 2 % 그대로다(PRTS 「略低于标注值」는 한 틱의 크기가 아님). ⑤ S3 灼地는 **19틱**이다(2026-12-06, 공식 클라에서 확인해 고침 — 스킬 프리팹 `skchr_ifrit_3`): 능력 `ChannelingMeleeAttack`의 `_postDelayChecker` 2.4초는 호시구마 S3과 같은 뜻으로(`sim.md` 「즉발 스킬의 시전」 채널 공격), 틱 직후 스킬 `duration` 20초 − 시전부터 지난 시간이 2.4초보다 클 때만 다음 틱이 온다 — 0.4초부터 1초마다 18.4초까지(아래·위 방향은 0.333초부터 18.333초까지). 전에는 20초 동안 20틱. ⑥ S2 炎爆의 대체 공격(`MeleeAttack` `_timeMode` 1·`_waitForAttackEvent` 0·`_preDelay` 1.25)은 공식에서 `Attack` 클립 길이(1.3초, 공속 무관) 동안이고 피해가 시작 1.25초 뒤다(`AbstractAnimatedAbility.UpdatePlaybackSpeed`·`DoAttach`) — 엔진이 그 시각으로 친다(2026-12-12 고침, 전에는 평타 시각 0.333초 × 배율; `sim.md` 「즉발 스킬의 시전」 `replace`의 「공격 덮어쓰기의 휘두름 시각」), 화면도 `Attack`을 제 속도로 튼다. 재발 방지: `test/content/op_ifrit.test.js` 「two 伊芙利特」·「T1 精神融解」의 회피 적·「S3 灼地」(19틱). 이펙트(S2 灼伤의 `buff_burn`, S3 사거리 칸마다의 `ifrit_skill_03_range`)는 `fx.md` 「선발 이프리트의 S2·S3 이펙트」.
- 남은 추정(키트 주석의 ASSUMED 표시):
  - 나란투야: 없음(2026-12-04 위 나란투야 불릿에서 모두 판정; 훔친 양의 계산 자리는 2026-12-06 고침).
  - 골든글로우: 없음(2026-12-04 공식 클라에서 모두 판정; 스킬 모드 S1·S2·S3의 공격은 락락 S2와 같은 `MultiFunnelRemoteAttack`, 드론 투사체 `projectile_chr_gdglow_funnel_s1_1`…`_s3_3`의 행동은 `MultiFunnelHitBehaviour`를 이은 `GdglowHitBehaviour`). 키트와 같은 둘 — 드론의 첫 타격은 잠그는 순간(투사체의 `AttachToTarget`이 대상 위에 두어 첫 틱에 닿고, `_waitFirstPeriod` 0); 그녀의 기절·빙결·침묵 중에도 이미 붙은 드론은 친다(투사체가 따로 틱하고 `_CheckProjectileInValid`는 대상·그녀·대상 조건만 봄). 달라서 고친 둘 — ① 재능 1 「비콘의 분노」 자폭은 그 타격 **대신**이다: `GdglowHitBehaviour.DealHitTarget`이 먼저 굴려 터지면 자폭 투사체를 만들고 드론을 멈춘다 — 그 타격의 피해·램프 한 칸이 없다(앞의 「타격에 더해짐」 추정을 거둠). 그 피해는 그 자리에서가 아니라 **굴린 뒤 11틱(0.367초)**에 들어간다: 자폭 투사체(`projectile_chr_gdglow_funnel_s12_3`~`_6`·`_s3_4`~`_7`)는 `AttachToTarget`으로 대상 자리에 놓여(따라가지 않음) 첫 틱(굴린 다음 단계 — 새 투사체는 다음 단계부터)에 닿고, `_delayAfterReached` `_delayTime` 0.32초는 그때 띄운 전투 코루틴(`AsyncUtil.InvokeAsyncFixedSeconds` → `WaitForFixedSeconds`: 프레임 수 = 0.32 ÷ 틱을 짝수 반올림 = 10)이 세는데 `CoroutineSimulator.StartCoroutine`이 첫 `MoveNext`를 바로 돌리고 대기 목록에 넣어 그 단계의 코루틴 차례(`SimulateTick`, 유닛 뒤)가 첫 프레임을 센다 — 굴린 뒤 10번째 단계의 코루틴 차례에 `Behaviour.Stop`(그 사이 매 틱 `EnsureLifeTime`이 수명을 0.32초로 되돌려 수명으로는 안 멈춤). `HitBehaviour` `_onlyCheckHitWhenStop`라 멈출 때 그 자리 반경 1.0 안 적에게(S3면 정지도) 피해 — 원은 고정 원 1.1(`CircleCollider2D`)이지만 타격 행동이 `_rangeToLoad`로 블랙보드 `projectile_range`를 싣고 그녀의 블랙보드엔 그 키가 없어 1(2026-12-17, 앞의 1.1을 거둠; PRTS 「自爆伤害半径1.1」은 원을 읽은 값으로 봄 — 「투사체 원의 반경」) — 그녀가 그 사이 떠나도 터진다(`_stopWhenSourceInvalid` 없음). 공격력은 맞는 순간 그녀의 것: 피해 노드 `AdvancedApplyDamage`가 `_noSource`·`_forceUseProjectileCachedAtk` 꺼짐이라 출처로 계산(`BattleUtil.CalculateDamageBySource`) — 떠났으면 버프 없는 공격력(리 S2 폭발과 같은 길). `HitBehaviour` `_ignoreCamouflage` 1은 `HitBehaviour.DealHitTarget`의 迷彩(`Entity.isCamouflage`) 검사만 끄는 것이라 키트 `foesInRadius`(迷彩는 보지 않고 隐匿·선택 불가만 거름 — 범위 효과 공통 규칙)와 같다. 키트는 `battle.after(BLAST_LAND)`(11틱 — 다음 단계 첫 차례인 타이머가 그 단계 유닛 뒤와 같음)로 준다. 이펙트는 투사체 시작 때(`_effectsToTargetWhenStart`, `explode` 사건 그대로), 소리는 멈출 때 — 키트가 사건의 `k`에 `[키, BLAST_LAND]`로 실음(전엔 `audio.js KIT_SOUND_DELAY` 0.32에 따로 적었음). ② 드론 배율은 드론(능력)마다 기록 하나(`MultiFunnelTrait.SetFunnelAtkScale`의 `m_funnels`)로, 다시 잠가도 같은 적이면 이어서 +delta, 다른 적이면 init, 배치마다 지운다(`MultiFunnelTrait.Reset`); 모드의 첫 드론은 특성 램프(`m_mainFunnelData`)를 칠 때 이어받고 멈출 때(`OnProjectileStop`) 돌려준다(앞의 「새로 잠글 때마다 처음 배율」 추정을 거둠). 2026-12-04 공식 클라에서 확인해 고친 셋 — ③ 「모드의 첫 드론」(`m_modeFirstFunnel`)은 0번 칸이 아니라 **배치 뒤 타격이 처음 `SetFunnelAtkScale`에 닿은 드론**이다(배치 때만 비움, `MultiFunnelTrait.Reset`) — 0번 드론의 첫 차례가 자폭이면(자폭 길은 `SetFunnelAtkScale`을 부르지 않음) 1번 드론이 특성 램프를 잇는다. 주 드론이 없을 때 다른 드론이 먼저 치면 첫 드론을 주 드론으로 적기만 하고(이어받기 없음) 그 첫 드론은 제 기록으로 친다. ④ 자폭 확률은 `IBattleRandom.DicePRD`(`RandomExtensions.DicePRD`): 드론 능력마다(키 = 그녀 객체 uid + 능력이 처음 굴린 차례) 지난 자폭 뒤 k번째 굴림이 k × `prob`(1.5 %), k가 `max_stack_cnt`(40, `GdglowHitBehaviour.Init`이 투사체 블랙보드에서 읽음)에 닿으면 굴리지 않고 자폭 — **40번째가 반드시**(PRTS 「叠加至40层后下次攻击必定自爆」와 같음; 앞의 키트는 41번째였음). 성공하면 0으로, 실패하면 k를 적음. 배치 때 다시 1부터: 새로 놓인 유닛은 `BObject.OnAllocate`가 새 uid를 주므로 키가 바뀐다(배치마다 새로 놓인다는 것은 PRTS 「澄闪部署时层数重置」로 봄). ⑤ 드론이 나가는 때·타격 간격: 세 스킬 모드의 공격이 `MultiFunnelRemoteAttack`이라 나가 있지 않은 드론은 **그녀의 다음 공격과 함께** 그 공격의 대상에게 나간다(`DoCastOnTargets`: `IsFunnelActive(…, true)`라 복귀 대기 중인 것도) — 대상을 잃은 드론이 곧바로 새 대상을 잡지 않는다. S3의 모드 공격은 투사체·클립이 없어(`_animKey` 없음, `_waitForAttackEvent` 1) 시전한 뒤 오지 않는 공격 사건을 공격 시간 내내 기다려(`EasyToStartAbility.OnWaitForPreDelay`, 클립이 없으면 `UpdatePlaybackSpeed`가 공격 시간 = 쿨다운) 그때 드론을 내보낸다 — S3 첫 드론은 시작 뒤 공격 간격 하나에(모드가 바뀌면 그 공격의 쿨다운은 준비됨); 키트가 그 시전을 따로 센다(공격으로 치지 않음, 기절·缴械가 끊음). 그녀가 공격할 수 없을 때(`canUseAtkOrCbt` 거짓: 기절류·缴械) 공격 쿨이 준비되면 나가 있지도 복귀 대기 중이지도 않은 드론이 자기 선택기의 첫 대상에게 곧바로 나간다(`MultiFunnelRemoteAttack.OnTick` → `CastDirectly`); 복귀 대기는 대상을 잃고 멈춘 드론의 타격 타이머 남은 시간 − 한 프레임(`MultiFunnelHitBehaviour.StopProjectile` → `MultiFunnelTrait.DelayToRestore`, 고정 프레임 max(1, 반올림)), 자폭으로 멈춘 드론은 타이머가 막 찬 때라 없음. 나간 드론은 그녀 공격 간격 − 한 프레임마다 치고(`MultiFunnelHitBehaviour.Init`), 간격이 바뀌면 진행 비율을 지킨다(`OnAttackTimeChanged`) — 락락 S2(`sim.md` 「驭械术师 평타」)와 같은 꼴. 재발 방지: `test/content/op_gdglow.test.js` 「信标的愤怒 replaces the drone's hit」·「信标的愤怒's blast lands 11 ticks after the roll」·「the skill drones go out with her attacks」·「信标的愤怒 is sure on the 40th roll」.
  - 네크라스 [S3가 소모하는 일반 소환물 — 공식 `necras_s_3[after_attack]`의 `CreateBuffToToken`(`_onlyToFirstTarget`, 특수 형태 제외)은 `Character.FetchTokenOrHost`가 전투의 전체 유닛 목록(`UnitManager`의 순서 없는 배열)을 앞에서부터 훑어 처음 만나는 그녀의 소환물을 고른다(2026-12-06, 공식 클라에서 확인). 그 배열은 차례가 바뀐다(2026-12-06, 공식 클라에서 확인): 적까지 모든 유닛이 태어날 때(`Unit.OnBorn` → `BattleController.RegisterUnit` → `UnitManager.Register`) 끝에 붙고, 회수될 때(`Unit.OnRecycle` → `Unregister`) 빠지며 마지막 유닛이 그 빈자리로 옮겨 온다(`UnorderedArray.Remove`가 끝과 맞바꿈). 회수 때(2026-12-06, 공식 클라에서 확인): 유닛이 끝나면(`Entity.FinishMe`) 게임 모드의 `DestroyEntity`가 정한다 — 위수협의 전투 중 기물 카드의 오퍼레이터(`AutoChessDataIndexer.runtimeCard2ChessDict`에 있는 카드)는 곧바로 회수되고 그 자리에 쓰러진 모습의 더미가 선다(`AutoChessBattleUtil.DestroyEntityToDummy`, 이유 RESPAWN_SELF·MOVE_LIKE_RESPAWN_SELF 제외), 그 밖(소환물·적·장치)은 기본 규칙: 죽음 이유(HP_ZERO·FALLDOWN·DEADLIKE_WITHDRAW·HP_ZERO_WITH_NO_SOURCE, `Entity.IfReasonIsDeath`)나 REACH_EXIT면 `delayToRecycle` 뒤(`Entity.RecycleSelfWithDelay` → `BObject.DestroyMe`), 그 밖(WITHDRAW·SILENT_WITHDRAW·OTHER 등)은 곧바로. 지연은 `Character`·`Enemy` 모두 1초(생성자 값)이고, 사망 상태에 들 때(`Character`는 죽음 이유 모두, `Enemy`는 HP_ZERO·HP_ZERO_WITH_NO_SOURCE뿐 — 도착(REACH_EXIT)은 1초 그대로) 프리팹 `_useSpecificDeadAnim`이 켜져 있고 키 「Die」의 클립이 있으면 그 길이(`Entity.GetAnimationTime`; 꺼져 있으면 「Die」를 1초에 맞춰 늘여 재생), 장치(`Trap` 등 `Entity` 기본)는 0. 버프 노드 `Withdraw`는 `_switchToDeadState`면 DEADLIKE_WITHDRAW, 아니면 손으로 물리면 WITHDRAW·저절로면 SILENT_WITHDRAW로 끝낸다(`Character.Withdraw`) — 네크라스 S3가 소모하는 소환물은 `_switchToDeadState`라 지연 뒤 빠진다. EN 클라 프리팹에서 그 플래그가 켜진 것: 우리 풀의 오퍼레이터 0, 소환물 2(`token_10043_necras_skeltn` 悲叹的仆役, `token_10024_ebnhlz_rcube`), 적 20(CN 클라까지 읽으면 소환물에 `token_10069_mcnist_mcgraf`·`token_10073_morphs_ghost`가 더해짐). 「Die」 키는 지금 모드의 훅을 거친다(`UnitAnimator.GetAnimationTime`이 먼저 `_replaceAnimPairs`로 바꿈; 2026-12-07, 공식 클라에서 확인) — 悲叹的仆役은 Default 모드 `Die_2` 0.333초, Dragon·Skill 모드 `Die` 1초. 회수 지연은 데이터에 있다(`recycle`: 추출 `attack_timing.py dead_keys` → `build-data.mjs recycleDelays`, 소환물은 모드별, 적은 모드 길이가 다르면 빌드가 멈춤; 모델이 없는 刺胄之弹 `enemy_9016_acstmr`만 경고와 1초). 엔진은 이를 따른다: `Battle._allUnits`(태어날 때 끝에 붙음 — `_deploy`·`spawnEnemy`·`spawnDevice`)와 자동 시전 차례 `_chars`(아군만)에서 회수 때(`battle/deploy.js recycleDelay`: 오퍼레이터 기물·장치·죽음 아닌 끝은 곧바로, 도착 1초, 죽음은 데이터 `recycle` — 소환물은 키트의 `prefabMode`가 말하는 모드, 없으면 `Default` —, 없으면 1초) 맞바꿔 빠지고, 때가 된 것은 스텝 앞에서 빠진다. 키트는 그 목록 앞에서부터 그녀의 첫 일반 소환물을 고르고 `dying`(`_switchToDeadState`)으로 물린다; 悲叹的仆役의 모드는 일반 형태 Default, 특수 형태 Dragon, 「몸에 두른 분노」 동안 Skill. 공식은 고를 때 살아 있는지 안 본다(2026-12-10, 공식 클라에서 확인): 회수 대기 중인 끝난 소환물이 앞에 있으면 그것을 고르고, 끝난 유닛에도 버프가 붙어 동작이 돈다(`BuffContainer.NewBuff`·`Buff._RunActions`에 생존 검사 없음). 다만 끝날 때 버프가 모두 지워져(`Entity.OnFinish` → `BuffContainer.Clear`) 강화 표식이 없으니 특수 형태는 한 번만 강화되고, `Character.Withdraw`는 끝난 유닛이면 아무것도 안 해 살아 있는 소환물은 소모되지 않는다. 끝난 특수 형태도 제외 표식(`necras_t_4[dragon]`)을 잃어 고를 수 있다. 키트 `s3Prey`가 이대로다. 판 소환물 기물의 카드는 `runtimeCard2ChessDict`(오퍼레이터 카드만)에 없어 더미가 되지 않고 여느 소환물처럼 지연 뒤 회수된다(2026-12-10, 공식 클라에서 확인). 쓰러진 모습의 더미는 태어나지 않아(`MakeDummy`는 `Born`을 안 부름) 목록에 들지 않는다(2026-12-10, 공식 클라에서 확인). 회수 전 재배치는 공식에서 새 캐릭터가 끝에 붙고 옛 것이 지연 동안 남지만, 우리 판에서는 생기지 않는다(오퍼레이터는 곧바로 회수, 소환물의 재배치는 지연보다 몇 초 뒤). 남은 [추정·엔진]: 같은 때 회수되는 것들의 차례(끝난 차례로 둠). 같은 템플릿의 `[kill_checker]`(ON_TARGET_KILLED `CheckTargetTokenOrHost` → `[kill_mark]`)는 표식을 붙이고 지울 뿐 그것을 읽는 버프·능력이 없어 동작에 영향이 없다]. 판정대로 고친 것(2026-12-06, 공식 클라에서 확인 — 토큰 프리팹 `token_10043_necras_skeltn`의 세 모드, charpack `char_450_necras`의 S3 모드): ① 특수 형태의 공격 거리 +1(S3 3·6번째 강화, `necras_upgrade_dragon[interval]`의 `ABILITY_RANGE_FORWARD_EXTEND`)은 「몸에 두른 분노」 범위만 늘린다 — Default·Dragon 모드의 공격 범위(`AutoLoadBoxRange`)는 `_extendable` 꺼짐, Skill 모드만 켜짐이고 `PhysicsRange.UpdateExtend`는 `extendable`이 아니면 아무것도 안 한다(PRTS 「技能攻击距离+1」). 키트는 버프의 `rangeExtend`를 떼고 강화 수를 Skill 모드 범위(1-1)에만 더한다(평타 범위·평타 발동 범위는 그대로; 전에는 둘 다 늘었다). ② S3 두 타격과 「몸에 두른 분노」의 타격은 모드의 공격 능력, 곧 일반 공격이다(PRTS 「进行技能描述的普通攻击」; S3 모드 공격 `_allowNoTarget`·대상 수 제한 없음·투사체 `projectile_chr_necras_s3`는 바로 닿음, Skill 모드 공격 `ChannelingMeleeAttack` 지상만·`_faceToDefault`) — 호시구마 S3처럼 `Battle.forceAttack`(배율은 스킬의 `attack@atk_scale`). 전에는 키트의 스킬 피해(`isSkill`, 일반 공격 수에 안 듦). ③ 기절·빙결·수면은 「몸에 두른 분노」의 채널을 끊고(`Ability.InterruptIfNot`, 쿨다운은 그대로) 스킬은 이어진다(스킬 능력은 `ActiveBuffAbility`라 채널이 곧 스킬이 아님). 풀려도 그 스킬 안에서는 다시 시전하지 않는다(2026-12-10, 공식 클라에서 확인 — 앞의 「쿨다운은 공격 간격」을 거둠): 쿨다운은 끊긴 시전의 시작부터 돌고(`AbilityStandard.CastToTarget`), `ChannelingMeleeAttack`은 `get_cooldown`을 제 지속 시간 `m_duration`(`attack@duration` 8초)으로 덮어써 스킬이 먼저 끝난다. 전에는 기절 중에도 쳤다. 재발 방지: `test/content/op_necras.test.js` 「S3 冠死以冕…」(일반 공격·공격 거리)·「怨火缠身 (the special form's skill)…」·「怨火缠身: a stun cuts the channel…」·「S3 consumes her first normal 悲叹的仆役 of the battle's unit list…」(실제 경기 경로).
  - 이프리트: 없음(2026-12-04 위 이프리트 불릿에서 모두 판정).
- 이펙트·공격 타이밍·투사체·스킬 시전·모드·HUD·그림·스킨: EN 클라에서 뽑음(`add_operator.py --id …` 넷, 소환물 이펙트는 토큰 팩 1). 연결이 남은 이펙트·클립·소리는 목록 시험에 `todo`·`pending`·`stand-in`으로 적었다(`test/render/pick-event-list.js`·`fx-unplayed-local-list.js`·`clip-coverage-list.js`·`mode-switch-list.js`, `test/render/kit-event-fx.test.js` VERDICT, `test/audio-bank-coverage-list.js`). 화면 확인 전이다 [화면 미확인]. 나란투야의 재능 1 표시와 S3 회수 폭발, S1 튕김·S2 앞으로 나아감의 꼬리와 타격은 2026-12-09에 이었다(`fx.md` 「선발 나란투야의 재능·S3 회수 폭발 이펙트」). 네크라스의 재능 2 표시, S1 소환물 둘레 타격, 소환물 강화, S2 연결·틱 타격도 같은 날 이었다(`fx.md` 「선발 네크라스의 소환물·S1·S2 이펙트」). 골든글로우의 `Attack_Start`·`Attack_End`·`Skill_Start`·`Skill_End`는 스킬 프리팹이 아니라 스킨 믹스 표(`_mixSettings`)의 클립이라 같은 날 쉬다가 하는 공격의 시작·공격이 그칠 때의 끝으로 이었다(기본 모드와 S1 모드, `render.md` 「Spine 클립 커버리지」 I).
- 시험: `test/content/op_narant.test.js`(12)·`op_gdglow.test.js`(7)·`op_necras.test.js`(10)·`op_ifrit.test.js`(11), 두 시즌 실제 대전 경로 `test/content/diy_both_season_picks.test.js`(2). 선발 수 42 → 46명(폼 169 → 181), 소환사 17 → 18, 선발 소환물 20 → 21, 토큰 모델 37 → 38. golden `diy-075`~`diy-081`(새 시나리오)과 `diy-074`(마지막 묶음에 나란투야 폼이 더해짐), 다른 가족 변화 없음.

## 선발 추가 모피어스 (2026-12-02, 관리자 결정)
- 관리자 결정 2026-12-02: CN 12-02 업데이트(클라 2.8.01)의 새 오퍼레이터 모피어스 `char_4152_morphs`(6성 캐스터, 셰이퍼 캐스터 `soulcaster` — 네크라스와 같은 분과, 빅토리아; 소환물 칼튼 `token_10073_morphs_ghost`; 모듈 SOC-X 「속삭이는 시간」 `uniequip_002_morphs`)를 지금 시즌 둘(맹약 하반기·규정)의 선발로 넣는다(`LOCAL_DIY_PICKS` 끝). 두 시즌 모두 기물이 아니다. 표: 맹약 하반기 = CN 2.8.01 공식 표, 규정 = 그 시즌의 CN 클라 표. 폼은 다른 선발처럼 `2/1/4/0`·`2/60/7/1`(모듈 1단계: 특성 `atk_scale`만)·`2/60/7/3`(3단계: 재능 2 `damage_scale`·`pen_per_stack`).
- 이름·문구: KR 서버에 아직 없어 KR 표 말투로 손 번역 [비공식](`tools/i18n/diy-ko-manual.json`): 모피어스·칼튼, 스킬 높이 뜬 별들·고요한 자명종·끝없는 단꿈, 재능 칼튼 한 바구니·부딪치기 왈츠, 모듈 속삭이는 시간.
- 키트(`kits/ops/op-morphs.js`, 우리 키트): 공식 표·칼튼 프리팹·스킬과 모듈 프리팹·버프 템플릿(`morphs_t_1[combo]`·`morphs_t_2[penetrate]`·`morphs_s_1[hurt_sleep]`·`morphs_s_2`·`nightmare`·`morphs_s_3`)을 공식 클라에서 확인하고 PRTS 备注로 채웠다. 읽기 어려운 것만 적는다:
  - 특성: 칼튼이 막은 적의 칸도 그녀의 공격 대상(매 틱 `Battle.setExtraRange`). SOC-X는 그 적에게 주는 피해만 ×`atk_scale` 1.15.
  - 재능 1: 그녀 범위에서 쓰러진 적(누가 쓰러뜨렸든)마다 그 칸에 칼튼 하나(0.1초마다 하나씩, 칸이 막히면 범위의 다른 빈 지상 칸 — 지상 적이 선 칸 > 그녀가 고를 수 있는 지상 적에게 가장 가까운 칸 > 무작위, 2026-12-24부터, PRTS 备注; 전에는 적이 선 칸 다음이 곧 무작위). 상한(`max_token_cnt` 4, S2·S3 동안 + `talent@skill_token_cnt_add`)이면 겹침(`[combo]`, 최대 1; 겹칠 칼튼은 그 칸의 것 > 둘레 네 칸의 것 > 나머지, 2026-12-24부터, PRTS 备注 — 전에는 체력이 가장 낮은 것. 모두 겹쳤으면 체력이 가장 낮은 하나를 회복만): 저지 +1·최대 체력까지 회복(금지 회복 무시)·평타마다 공격력 ×1 법술 한 번 더(잠든 적도)·쓰러질 피해를 한 번 버팀(겹침을 잃고 회복). 쓰러진 칼튼은 `spawn_prob` 68 %로 그 칸에 다시 오고, **그녀가 쓰러뜨렸으면** 반드시 온다(`morphs_t_1[token_dead]`가 쓰러뜨린 유닛을 봄 — S1·S3 피해, 2026-12-24부터 S3 전가 피해도: 지금 PRTS 备注 「由三技能传导的真实伤害也可触发」). 겹침만 잃은 것은 그녀의 S1·S3 피해일 때만 반드시이고 전가 피해(무출처)는 68 %다. 「重生」은 제자리 회복이 아니라 소환·겹침을 한 번 더 하는 것이다(템플릿과 PRTS가 같음).
  - 재능 2: 칼튼이 쓰러지거나(1 + 겹침 수 번) 겹침을 잃으면 `x-1`(둘레 12칸과 제 칸, 칼튼 프리팹 `MorphsGhostDeadSelector`; 2026-12-24부터 — 전에는 재능 값 `range_radius` 1.5의 원) 안 무작위 적(잠든 적도)에게 돌진해, 닿으면 (그녀, 적)마다 하나뿐인 지속 피해(0.1초마다 0.5초, 다시 닿으면 처음부터). 칼튼의 모든 피해와 그 틱이 적에게 관통 1겹(최대 18), 겹마다 그녀의 피해가 저항 `pen_per_stack`을 무시.
  - S1: 시전 시작에 고른(2026-12-25부터, sim.md 「타격 때 대상 없음」 「모피어스 S1」; 전에는 타격 때) 범위 안 모든 적(칼튼이 막은 칸 포함, 잠든 적도)과 **필드의 칼튼 전부**(어느 모피어스의 것이든, 2026-12-24부터, PRTS 备注 「不检查卡尔顿所属」; 거리 제한 없음 — 프리팹 `GlobalRange`)에 시전 클립의 OnAttack 프레임에 법술. 별(S1을 든 동안 칼튼이 쓰러질 때 1 + 겹침 수, 겹침을 잃을 때 1, 최대 `max_stack_cnt`)이 다음 시전 배율을 올리고 시전이 비운다. 평소 공격은 S1을 들어도 잠든 적을 못 친다(`[hurt_sleep]`은 스킬 피해의 것).
  - S2: 그녀와 칼튼의 피해가 확률로 잠을 걸고, 잠든 적은 악몽(상태 `nightmare`)이 되며 그 칸에 칼튼 하나(범위 밖이어도). **악몽은 잠이 아니다**(2026-12-24부터; CN 클라의 버프 표 `nightmare` 행: 이상 조합 NIGHTMARE, SLEEPING 면역, `duration` 6, `nightmare_wake_hp_ratio` 0.4 — PRTS 异常效果: NIGHTMARE는 无法行动 하나): 누구나 치고 저지할 수 있고, 잠의 길이와 상관없이 6초이며, 그동안 새 잠이 안 걸린다. 악몽에 든 뒤 받은 피해(누가 준 것이든)가 그때 최대 체력의 40 %에 이르면 깨며 주위 1.0에 S2 중 마지막 공격력 × `attack@wake_atk_scale` 법술. 6초가 다 되면 폭발 없이 끝난다(`TriggerNightmareWake`는 피해 갈래에만 있음; upstream `9c69c82bd`는 이때도 터뜨림). 스킬이 끝나거나 그녀가 떠나도 악몽은 이어진다. 전에는 악몽을 잠으로 다뤄 그녀와 칼튼 말고는 못 쳤고 잠과 함께 3.5초에 끝났다. 화면은 제 이펙트 `common_nightmare_debuff`(CN 클라 `common` 이펙트 번들, 발, 2026-12-25)를 악몽 상태로 그리고 잠 표시(`UF.SLEEP`)는 안 싣는다 — 전에는 `buff_sleep`이 대신 나왔다. `nightmare` 템플릿의 `NightmareShowBuff`가 더 그리는 것이 있는지는 모름 [추정·CN: CN에만 있는 노드라 하는 일을 읽을 수 없음, 필드는 대상과 `_isSelf`뿐 이펙트 이름이 없음]. [화면 미확인]
  - S3: 3-21, 대상 둘 × `attack@atk_scale`과 각 대상 주위 1.5의 다른 적·**칼튼**(어느 모피어스의 것이든, 2026-12-24부터, PRTS 备注)에 × `attack@splash_atk_scale`. 시작에 칼튼 `spawn_cnt_start`. 그녀가 받는 물리·법술 피해(지속 피해 제외)의 90 %를 필드에서 체력이 가장 낮은 칼튼(어느 모피어스의 것이든, 같으면 어그로 높은 것)에 순수·무출처로 넘기고 그녀는 10 %만; 칼튼이 없으면 그대로.
- **S3 「칼튼이 선 칸에 오퍼레이터를 배치하면 그 칼튼이 쓰러진다」는 이 모드에서 일어나지 않아 다루지 않는다**(판정 2026-12-02, 앞의 미조사 추정을 거둠). 공식: S3가 칼튼에 「토큰·장치가 아닌 모든 카드는 이 칸에 겹쳐 놓을 수 있음」을 붙이고(`morphs_s_3[token]`, `ModifyOverlapSourceIdWithAllCardId` `_exceptTokenAndTrap`), 그 칸에 캐릭터가 만들어질 때(`BattleController.CreateCharacter` → `Tile.OnEntityWillBuild` → 칸 위 캐릭터의 `OnEntityWillOverlap`) 칼튼이 `ON_ENTITY_WILL_OVERLAP`으로 즉사한다 — 공식 클라에서 확인. 이 모드는 전투 중 손으로 카드를 놓지 않고, 전투 중 오퍼레이터가 필드에 오는 길은 ① 자기 홈 칸, ② 쓰러져 누운 칸(倒地干员 — 자동 재배치·부활), ③ 키트나 교대(밴드·특질의 손패 교대)가 방금 비운 칸뿐이다. ①·②에는 어떤 자동 배치도 오지 못한다(PRTS 卫戍协议/帮助 「倒地干员所在地块…所有我方单位在此处的部署行为将被阻止」 — `Battle.downOn`; 필드 오퍼레이터의 홈 칸 — `Battle.isReservedTile`), 칼튼도 그렇다. 살아 있는 오퍼레이터를 옮기는 키트(벨로네·Mon3tr·첸 더 던스트릭·안젤리나 더 멜로우 위시의 `moveRedeploy`)도 빈 칸이나 자기 소환물이 방금 비운 칸만 고른다(공식의 그 칸 고르기가 겹침 허용 칸을 고르는지는 안 읽음 — 배치가 아닌 이동이라 PRTS 문구 밖, 추론).
- 남은 추정: 겹칠 칼튼이 같은 순위에 여럿이면 먼저 나온 것 [추정·CN: CN에만 있는 새 규칙이라 클라에서 아직 확인 못 함, PRTS도 안 적음].
- 이펙트·시전·카드 그림·칼튼 모델·소리 신호: CN 클라에서 뽑음(`add_operator.py --id char_4152_morphs`, 칼튼 `extract.py TOKEN_SPINES`·토큰 이펙트 팩). 그녀의 전투 모델은 다른 오퍼레이터처럼 웹(fexli, CN 2.8.01 판)에서 받고 공격 타이밍·투사체·총구 자세를 그 모델로 뽑았다; 소리·음성은 PRTS에서 받는다(둘째 출처). [화면 미확인]
- 이펙트·소리 잇기(2026-12-03, 공식 클라의 버프 템플릿·투사체): 키트 사건이 싣는 것 — 칼튼 겹침 'grow'(새로 겹칠 때만 `k` `morphs:upgrade`: `morphs_t_1[upgrade]`는 이펙트 없이 `PlayAudio morphs_upgrade`만, 모두 겹쳐 회복만 하는 `morphs_token_heal`은 소리도 없음), S1 피해의 순간 `skchr_morphs_1`(`_hitEffects` `morphs_skill_01_hit_01`을 칼튼까지 맞은 유닛마다 — `render/fx/kitofficial.js` 'hit'; 그 프리팹은 `fxgame.js KIT_OWNED`라 스킬 대상 이름 규칙이 적에게 한 번 더 그리지 않음), 악몽이 될 때 'kitHit' `morphs:nightmare`(`morphs_s_2[nightmare]`의 `PlayAudio morphs_nightmare_start`, `nightmare` 템플릿은 이펙트 없음), 깸 'aoe'의 `tgt`·`k` `morphs:wake`(`[nightmare_listener]` ON_NIGHTMARE_WAKE가 그 적에 `morphs_skill_02_hit_01_02`, ON_BUFF_FINISH 폭발의 `morphs_nightmare_wake_aoe`), 재능 2 돌진 'kitHit' `morphs:rush`(`from` 칼튼 — 쓰러졌으면 그 자리 —, `tgt`, 2026-12-15부터 `mount` 0(FOOT)·`flight` — 전 `spd` 3: `projectile_chr_morphs_ghost_dead`의 꼬리 `morphs_ghost_attack_01_trail_01`·닿을 때 `_hit_01`, BORN 소리)와 닿을 때 `morphs:rushHit`(HIT 소리). S2 잠 'sleep'은 그녀를 `src`로 실어 `KIT_NO_STAND_IN`(잠 상태의 `buff_sleep`만 — S2의 잠 버프는 제 이펙트가 없음). 칼튼 탄생·쓰러짐 `morphs_ghost_start_01`은 토큰 `_startEffect`·`_deadEffect`라 배치·죽음 길이 그린다(`modes.json` 토큰 줄, 네크라스와 같은 길). 소리 키 다섯 → `tools/assets/kit-sfx.mjs`(audio.md 「키트가 사건에 싣는 소리 키」). 깸 소리는 시험 판이 닿지 못한다(`test/audio-pick-reach-list.js` OUT_OF_REACH). [화면 미확인]
- 시험: `test/content/op_morphs.test.js`(13 — 모든 폼, 재능·스킬마다, 위 판정의 전제(홈 칸·누운 칸에 칼튼이 안 생김), 두 시즌 실제 대전 경로 하나씩). 선발 수 46 → 47명(폼 181 → 184), 선발 소환물 21 → 22. golden `diy-082`·`diy-083`(새 시나리오), 다른 가족 변화 없음.
- 재발 방지: `test/content/op_morphs.test.js`

## 선발 추가 레이즈 더 썬더브링어·레싱·좌락 (2026-12-13, 관리자 결정)
- 관리자 결정 2026-12-13: 레이즈 더 썬더브링어 `char_1043_leizi2`(6성 가드 「解放者」, 염국; 모듈 LIB-X `uniequip_002_leizi2`)·레싱 `char_4011_lessng`(6성 가드 「无畏者」, 레이타니엔; 모듈 DRE-X·DRE-Y)·좌락 `char_4121_zuole`(6성 가드 「武者」, 염국; 모듈 SBL-X·SBL-Y)을 지금 시즌 둘(맹약 하반기·규정)의 선발로 넣는다(`LOCAL_DIY_PICKS` 끝). 셋 다 두 시즌에서 기물이 아니다. 폼은 다른 선발처럼 `2/1/4/0`·`2/60/7/1`·`2/60/7/3`. 맹약: 레이즈·좌락 염국, 레싱 협방(레이타니엔은 핵심 맹약에 없음).
- 키트: upstream 커널 직전(`9a3a12ee9^`)의 키트·시험을 그대로 가져와(아래 묶음 C2 절차) 이 엔진에 맞췄다. 바꾼 것:
  - 레이즈: S2의 「더 넓은 범위」 자동 발동(`addTriggerRange`, upstream 규칙)을 지움 — 발동은 데이터대로(활동 표 `skillTriggerDataList`의 해방자 분과 행 `SEARCH`가 S1·S2, 레이즈 행 skillIndex 2 `CUSTOM_RANGE_SEARCH_ENEMY` + `skillRangeDict` 2-1이 S3; `build-data.mjs resolveTriggerRule`). S1·S2는 초기 범위 1-2에 적이 있을 때. 스킬 중 첫 공격은 착지 0.5초 뒤 공격 클립(`Skill_2_Loop`)의 OnAttack 0.433초에 온다(엔진의 공격 타이밍; upstream 시험은 착지 끝에 바로 쳤다).
  - 레싱: S2 「2연격」의 둘째 타격을 같은 공격의 둘째 OnAttack 프레임(`Skill_2_Loop` 0.300 / 0.567초 — 0.267초 뒤)에 같은 대상으로. S2 모드 공격은 MultiMeleeAttack(`_additionalTimes` 1, `_waitAttackEventForAllAttacks` 켜짐 — 공격 시간표 `times` 1·`allEv` 1)이라 헬라그 S1·S2와 같은 규칙(공식 클라에서 확인된 것: 둘째는 `_triggerDelta`가 아니라 클립의 다음 OnAttack). 창이 끝나 모드가 바뀌면 남은 둘째는 잃는다(`laterSpell`). upstream은 두 타격을 한 순간에 쳤다(upstream 키트의 추정 표시이던 것).
  - 좌락: S3 「일곱 베기」를 `Skill_3` 클립(2초)의 OnAttack 일곱 프레임(0.2·0.5·0.6·0.7·0.8·0.9·1.2초 × 클립 배율)에 하나씩 — 스킬 능력이 그의 스킬 상태에서 `_timeMode` 1(FROM_ANIMATION)·`_waitForAttackEvent` 1로 시전한다(`skill_cast` 행 `state`). 첫째는 엔진의 `onStrike`, 나머지는 그 뒤를 따르고, 사이에 기절·퇴각·이동으로 스킬 상태가 끝나면 잃는다. upstream은 일곱을 시전 순간 한꺼번에 쳤다(upstream 키트의 추정 표시이던 것). S3 발동은 데이터 `DEFAULT` + 3-2 상자(주석의 SKILL_RANGE를 고침; `import.mjs`의 「발동 덮어쓰기」 보고는 그 주석에 걸린 오탐).
  - 레싱 DRE-Y·좌락 SBL-Y의 쓰러짐 방지: 'fatal' 차례를 모듈 특성의 것(`FATAL_PRIO.trait`, 헬라그 SBL-Y와 같음)으로. 둘 다 不死가 붙어 있으면 쓰지 않는다(`_dontConsumeWhenUndeadable`, `holdsUndying`).
  - 시험: 이 엔진에 없는 `OPERATOR_KITS` 대신 `KITS`; 저지 검색이 몇 틱마다라(`_blockSearchDue`) 한 틱 뒤 저지를 기대하던 곳은 기다림으로; 최대 체력 버프 뒤 HP는 능력치를 먼저 읽고(비율 유지가 읽을 때 일어남); 不死는 `undying` 깃발 버프로; `assert.equal`에 유닛을 넘기던 곳은 `assert.ok(a === b)`로(CONTRIBUTING §6).
- 공식 클라에서 확인해 고친 것(2026-12-14):
  - 레이즈 「명단(明断)」: 기절·빙결 중에도 계수하고 낙뢰를 떨어뜨린다 — thunder 능력(`Leizi2Talent1Ability`)은 제 틱에서 제 주기 타이머로 세고 시전하며 상태를 보지 않고, 능력 틱은 기절 중에도 돈다(전에는 행동할 수 없는 동안 계수를 멈췄다).
  - 레이즈 「추책(追责)」: 낙뢰는 시전 순간 시작한다 — `leizi2_t_1[trigger]`는 그 스킬 모드의 착지 능력(S1 `Skill_1_Begin`, S2·S3 `Skill_N_Begin`)의 `BuffToOwner`가 ON_CAST_START(능력 시전, 전딜 앞)에 붙인다. 클립 이벤트가 아니다.
  - 레이즈 S3 전류: 공격 능력의 `InputTargetProjectileEmitter`가 ON_SPELL_ON(타격)에 첫 전류를 만들고 `_triggerDelta` 0.28초씩 기다려 다음을 만든다 — 첫째는 타격 순간. 스킬이 끝나면 그 능력이 떼어져(ON_DETACHED) 아직 안 만든 전류는 없어지고(전에는 스킬 뒤에도 넷을 다 만들었다), 이미 나간 전류는 남는다(`_managedBySource`는 목록에 넣기만 하고 그녀 쪽에 그 목록을 끝내는 노드가 없음; `_stopWhenSourceInvalid`로 그녀가 떠나면 멈춤).
  - 레이즈 S3 전류의 출발점·되돌기(2026-12-14): 그 `InputTargetProjectileEmitter`는 공격 **시전 시작**(`OnCastStart`)에 입력 대상의 칸(`startTile`) 중심과 네 방향(`FOUR_WAYS`)을 적어 두고 타격 때 거기서 만든다 → 키트가 공격 시작(엔진 'swing')에 대상의 칸을 적고 타격 때 그 칸 중심(땅)에서 냄(전에는 타격 때 대상의 실제 자리). `ReboundMovement.OnTick`은 이동 뒤 칸이 바뀌었을 때 그 칸이 지도 밖·고지대(heightType 1)·**그녀 칸이면서 그녀 `blockMode` 0**(`_reboundWithCharSourceRoot`)이면 방향을 뒤집는데, `leizi2_t_1[fly]`가 이륙해 있는 동안 `blockMode`를 FLY로 바꾸므로 스킬 끝의 이륙 클립 뒤에는 전류가 그녀 칸을 지나간다(전에는 늘 되돌았다; 키트는 이륙 버프로 판정).
  - 레싱 S3: 침묵 중에는 시전되지 않는다 — 공식 `BasicSkill.ownerCanUseSkill`은 이상 상태(침묵·기절·빙결·부유·수면)일 때 `_canUseInAbnormalState`(또는 속성 깃발)를 요구하고 그다음 침묵이면 따로 막는다(전에는 키트가 침묵 중 공격 앞에 시전했다). 기절·빙결·수면은 그를 공격 상태에서 내보내고(`BasicState.ShouldSwitchToAbnormalState`), rangeId 없는 `DEFAULT` 자동 조작은 공격·전투 상태를 요구하므로(`_DefaultTriggerSkill`) 그동안도 시전되지 않는다 — 엔진 그대로(`skills.js _autoDefault`).
  - 좌락 S1: 스킬 능력(`AbilitySelectableGroup`)이 세 공격(추가 2회 `MultiMeleeAttack` `_additionalTimes` 2·추가 1회 `_additionalTimes` 1·단타 `MeleeAttack`) 가운데 트리거(자기 칸 0-1의 자기 편, 최대 HP 비율 < `hp_ratio_tripple`·`hp_ratio_double`, 같으면 아님)가 그를 찾는 첫 것을 시전 때 고른다 — HP는 첫 타격의 특성 회복 전. 추가 타격은 시전 때 고른 같은 대상에 `_triggerDelta` 0.1초씩 뒤(클립 OnAttack을 기다리지 않음, 팔라스 S1과 같은 규칙 — `laterSpell`; 전에는 첫 타격과 한 순간).
- 남은 추정(각 키트 주석의 추정 표시):
  - 레이즈: 그 판의 필드(`rect`) 밖 칸에는 낙뢰·S2 범위·S3 전류가 없다 [추정·엔진: 이 모드의 전투 지도를 그 판의 필드로 보는 엔진 관례].
  - 좌락: S3은 지상 적만, 저지한 적부터 벤다(2026-12-25, 공식 클라에서 확인 — sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「마지막 키트 셋」; 전에는 공중도).
- 이펙트·시전·카드 그림·모델·소리 신호: CN 클라에서 뽑음(`char_points.py --id` → `build_direction.py --id` → build-data → `add_operator.py --id …` → `add_operator.py --finish`). [화면 미확인] 소리는 아직 잇지 않았다 — 공식 뱅크 일곱(레이즈 다섯·레싱·좌락 하나씩)이 `test/audio-bank-coverage-list.js`에, 실행이 닿지 않는 아홉이 `test/audio-pick-reach-list.js`에 `todo:`로 있다.
- 시험: `test/content/op_leizi2.test.js`(12)·`op_lessng.test.js`(10)·`op_zuole.test.js`(10) — 모든 폼·모듈, 세 스킬, 재능. 선발 수 47 → 50명(폼 184 → 193), 선발 소환물 22 그대로. golden: `diy-084`~`diy-088` 새 시나리오, `diy-083`은 내용이 바뀜(그 판의 선발에 레이즈 더 썬더브링어가 들어옴 — 이펙트 golden 차이로 봄), 다른 가족 변화 없음.
- 재발 방지: `test/content/op_leizi2.test.js`·`op_lessng.test.js`·`op_zuole.test.js`

## 안젤리나 더 멜로우 위시 S3 이동 · 「이따 봐!」 표식 (2026-10-11, 관리자 제보)
- 제보 2건: ① S3로 공중 적에게 갈 때 처음 칸에 남는 「이따 봐!」(“一会儿见！”)가 대체 마름모로 보임, ② 공식은 공중 적에게 **직접 날아가는데** 우리는 그 칸에
  **배치**(낙하)됨.
- 근거(CN 클라 데이터, 2026-10-11 설치본 — 이 클래스들은 EN 클라에 없어 데이터 필드만 읽음):
  - 표식 프리팹(`pkgrps/btl_pfb_tokens_5.ab` `token_10071_aglna2_agairp`): 그림이 `EmptyAnimator`(Spine 없음), 그림자 없음, `_alwaysHideHp`·`_alwaysHideSp` 1.
    보이는 것은 이펙트 `token_aglna2_agairp_01`(오렌지 스프라이트 + 바닥 메시, 이미 추출·연결됨)뿐 → **뽑을 모델이 없다**. 대신 마름모·그림자·HP 바·방향 표시를
    그리지 않는다(마름모: 데이터 `noModel` — 2026-12-15부터 손 표가 아니라 추출 `attack_timing.py no_model`; 그림자: `places.json` `shadow` null; HP·SP 바: 데이터 `hideHp`·`hideSp` — 2026-12-16부터 손 표가 아니라 추출 `attack_timing.py token_bars`).
  - 이동(`[uc]skills.ab skchr_aglna2_3`의 재생성 컴포넌트 `_projectileKey projectile_chr_aglna2_s3_fly`, `_tileSelectorAbilityName TileSelectAbility`,
    `_placeholderTokenKey`, `_respawnTargetRow/ColBBKey`): 그녀가 투사체에 실려 날아가고(투사체의 follower 컴포넌트 `_faceToMoveDirection` 1), 도착한 칸에서
    재생성된다. 투사체 컨트롤러가 `_selectorRefreshInterval` 0.1초마다 목표 칸을 다시 고른다(움직이는 공중 적을 따라감). 이동 3종: StrightForward·TurnTarget
    `_speed` 2.4, Comback(복귀) 2.0(`_useDynamicSpeed` 0), 각자 속도 곡선(≈0.8–1.06)과 옆·높이 호(최대 ≈0.3·0.14칸). 비행 중
    `aglna2_s_3[move_mode]`(FORCE_DISARMED, 0.1초 트리거) → 모드 S3Move(`Skill_3_Move` 클립, `aglna2_s_3[fly_passive]` 꼬리 `aglna2_skill_03_fly_trail_01`)
    + 좌우 `aglna2_skill_03_buff_right_01`/`_left_01`(CheckFaceLOrR). 재생성 뒤 `[mode]`는 `aglna2_respawn` > 0이면 이륙 클립 없이 S3 모드로 바로 감.
- 고친 것(`kits/ops/op-aglna2.js`): 비행 중 몸이 매 틱 목표 칸으로 움직이고(2.4칸/초) 0.1초마다 목표 칸을 다시 고른다. 도착하면 【移动】
  (`Battle.moveRedeploy` 새 옵션 `inPlace`: 'deploy' 이벤트에 1, 스냅샷 배치 클립 없음 → 낙하·배치 링·배치음 없음). 스킬이 끝나면 날아서 돌아온다(2.0칸/초,
  그동안 이륙·무적·무장해제, 표식은 착지 때 사라짐). 비행 중 스냅샷 anim = MOVE(플래그 `kitMove`) → 렌더가 `Skill_3_Move`를 틀고 이동 방향을 본다.
  비행 중 0.1초 재선택에서 조건 맞는 칸이 없으면 지금 서 있는 칸으로 되돌아간다(备注 「若已不存在满足条件的目标格，会转而选择当前实际所在位置为目标」).
  착지하면 배치 방향이 마지막 이동 방향에 가까운 쪽(상하좌우)으로 바뀌고(备注 「改变部署方向为与最近一次移动方向接近一致，不影响攻击范围」 — 원래 3-9는
  처음 방향 그대로), 처음 칸으로 돌아오면 처음 방향(`aglna2_located_dir`). 렌더는 fx `aglnaFlight` 끄기의 `dir`로 방향을 맞춘다.
- 실기 제보(2026-10-11, 관리자 「공중 적이 많으면 계속 이동하느라 공격을 안 할 때가 있다 — 공식 의도인지, 이동에 쿨타임은 없는지」): 공식 이동 조건은
  「원래 스킬 범위에 저지되지 않은 저지 가능한 공중 적 + 자신이 아무것도 저지하지 않음」뿐이고(PRTS 备注, `TileSelectAbility` `_cooldown` 0, `_checkOwnerCanBlockEnemy`·
  `_excludeInCombat`), 이동 쿨타임은 없다. 비행 중에는 공식도 무장해제(`[move_mode]` FORCE_DISARMED)라 그동안 공격이 없는 것은 의도. 다만 이동 스킬
  컴포넌트(그녀만 가진 CN 전용 클래스)의 `_availableValidator` 바로 뒤에 `_attackCooldownProgress` 0.85가 있다 → 「공격 쿨다운이 85% 이상 찼을 때만
  이동 시작」으로 읽고 넣었다(`MOVE_ATTACK_PROGRESS`; 그 전엔 0.1초마다 바로 떠서 시작된 공격 동작을 끊고 쿨다운도 처음부터 다시 기다렸다).
  [추정·CN: 이 필드의 뜻 — CN 전용 클래스 `MoveLikeRespawnByProjectileBehaviour`라 메서드를 볼 수 없음; 메서드 이름 `_CheckInAttackAllowProgress`는 「공격 진행도가 허용 범위일 때」로 읽힘, 「착지 뒤 공격 쿨다운을 85%로 둠」일 가능성도 있음]. S3 모드의 공격 능력은 붙을 때 준비 상태라(`Ability.DoAttach` → `Reset`, EN) 이륙 클립 뒤 첫 판정에서 이동이 첫 공격보다 먼저다 [추정·CN: 이동 판정과 공격 상태의 같은 프레임 차례는 그 클래스의 것 — 공식 녹화 요청].
  렌더 fx `aglnaFlight`(켜기/끄기)가 공식 꼬리·좌우 이펙트를 붙이고, `KIT_OWNED`에 S3 세 이펙트를 넣어 `_buff_` 이름 규칙이 좌우 이펙트를 스킬 내내 틀던 것을 막음.
- [추정] 속도 곡선·옆/높이 호 미구현(직선·일정 속도), 착지 직전에 그 칸이 막히면 다음 공중 적 칸, 없으면 제자리로 되돌아감, 좌우 이펙트는 이륙 때 방향 한 번,
  `_attackCooldownProgress`의 뜻(위),
  복귀 비행 중 새 S3 시전이면 그 자리에서 바로 착지.
- 테스트: `test/content/op_aglna2.test.js`(공격 쿨다운 85% 뒤 이륙·비행 중간 위치·2.4/2.0칸/초·'deploy' 1·움직이는 적 추적·착지 방향·목표 소실 시 복귀·
  비행 중 퇴각·표식 'summon' fx). golden 변화 없음(S3 이동 시나리오 없음).
- 착지 다음 틱의 이동 검사(2026-12-04, 이슈 #34 ③ 「공중 적이 둘 이상이면 저지·공격 없이 적 사이를 오감」): 【이동】으로 착지한 틱의 바로 다음 틱에
  0.1초 이동 검사가 오면, 그 검사가 새 유닛의 첫 저지 탐색보다 먼저 돌아 발밑의 공중 적을 아직 저지하지 않은 채로 보고 다른 공중 적 칸으로 다시 날아갔다
  (비행 시간이 같으면 검사 위상이 그대로라 두 칸을 계속 오감 — 실제 판 길 스윕 S3 2,584판 중 207판, 최악 11번 연속·8초 공격 0). 이제 【이동】 뒤 첫 저지
  탐색 전에는 이동 검사를 건너뛴다(`Battle._blockSearchDue`의 틱 카운터가 0인 동안): 공식도 【이동】은 새 유닛이고 그 유닛의 첫 틱이 저지 탐색을 하며,
  이동은 새 스킬의 것이라 그 탐색 뒤에 돈다고 본다(`_tickAlly`: 탐색 → `BasicSkill.Tick`) [추정·CN: 이동 컴포넌트 `MoveLikeRespawnByProjectileBehaviour`가
  CN 전용이라 틱 안 차례를 읽을 수 없음]. 같은 스윕에서 착지 직후 재이륙 0판. 재발 방지: `test/content/op_aglna2.test.js` 「S3 move: landed by a 【移动】,
  she first blocks the flyer under her…」(착지가 검사 1틱 전에 떨어지는 경우가 실제로 돌았는지도 확인).
- 실기 제보(2026-10-11 「S3 범위가 3×3으로 줄어 보임」): 공격 판정은 그대로(원래 3-9 + 주변 8칸)였고 상세 카드 범위 표시만 3×3이었다 — 처음 칸을 떠나면
  원래 3-9가 `setExtraRange`의 절대 칸으로 붙는데 카드(`liveRangeGrid`)는 상대 격자만 그렸다(이번 비행 수정 전부터). `setExtraRange(…, { show: true })`면 그 칸을
  지금 칸·방향 기준 오프셋으로 카드 격자에 더한다(`battle/queries.js`; 다른 키트의 추가 칸 — 레뮤엔 표적 등 — 은 그대로 표시 안 함).
- 표식 이펙트가 그동안 한 번도 안 나왔던 이유: 렌더 연결(`fxgame.js` 'summon' + `token`)은 있었지만 표식은 `spawnToken`으로 나오고 이 경로는 'summon' fx를
  내지 않는다 → 키트가 표식을 둘 때 직접 낸다.

## 안젤리나 더 멜로우 위시 S2 활공 모션 (2026-10-12, 관리자 제보)
- 제보: 우리는 S2를 쓰면 제자리에서 이륙한 뒤 공격한다. 공식은 스킬 범위만큼 앞으로 지팡이를 타고 날아가고, 범위 끝에서 위로 이륙한 뒤 원래 자리로 돌아와 공격을 시작한다.
- 근거(CN 클라 데이터, `[uc]skills.ab skchr_aglna2_2`·`[uc]projectiles.ab projectile_chr_aglna2_s2_fly`·CN 버프 템플릿 — 스킬 클래스는 CN 전용이라 필드만 읽음):
  - 스킬의 吟唱 컴포넌트(EN의 `ChantBeforeSkill`을 이은 CN 클래스): `_animation` = `Skill_2_Takeoff_Begin`(0.333초)·`_Loop`(0.5초)·`_End`(1초),
    `_projectileKey projectile_chr_aglna2_s2_fly`, `_finishWhenProjectileInvalid` 1, `_afterEndAnim Skill_2_Begin`, `_interruptProjectileOnEndAnim` 1,
    `_buffOnAfterEndAnim` = `aglna2_s_2[chant_end]`(`height_duration` 1).
  - 투사체: follower 컴포넌트 `_follower` 0·`_policy` 2·**`_restoreOnEnd` 1**·`_faceToMoveDirection` 0 — S3 비행 투사체와 같은 컴포넌트(그쪽은
    `_restoreOnEnd` 0)로 몸을 싣고 가서, 끝나면 **원래 자리로 되돌린다**. 수명 INFINITY(`_lifeTimeType` 2), 속도 6, 도달 거리 4(`_distanceMax` Q32 4.0,
    `_ignoreInitialTile`), 꼬리 `[flying]`은 출발 때 만들고 도착 때 끝냄.
  - `[chant_end]`: 그녀의 그림 높이를 `height_offset`(이륙 높이)까지 `height_duration` 1초에 올리고 `fly_end_01–03`. 즉 활공 동안은 낮게, 돌아와서 1초에 걸쳐 뜬다.
  - PRTS 备注: 「触发技能后进入持续2.5s的吟唱（滑翔）：期间模型向前方移动（**不改变所在地块及中心坐标**）」, 숨은 주석 「该弹道会沿对于飞行单位可通行的地块至多向前飞行4格
    （不包括本格），弹道终点位于最后可通过的地块的中心」.
- 고친 것: 시뮬은 그녀의 칸·좌표를 그대로 둔다(공식과 같음). `op-aglna2.js glide`가 끝점을 비행 통과 가능 칸(`grid.flyPassable`)을 따라 최대 4칸으로
  계산해 쓸기 길이와 fx `dash`(`tx`/`ty`/`t`)에 같이 쓴다(전에는 맵 끝이어도 4칸). 렌더: `app.js`가 `dash`(`chant` > 0)에서 `UnitView.glide`를 부르고,
  뷰가 모델을 6칸/초로 끝점까지 보내고, 닿자마자 Takeoff_End(1초, 위로 이륙)를 그 자리에서 튼 뒤 그 클립이 끝나면 원래 칸으로 되돌린다
  (`shared/aglnaGlide.js aglGlideBack` = 도착 + 1초, 吟唱 2.5초를 넘지 않음 — 키트의 `Skill_2_Begin` 소리와 `fxgame.js`의 `fly_end_01–03`도 이 함수로 같은 순간, 2026-12-17; 뷰 위치를 바꾸므로 HP 바·그림자·붙은 이펙트도 따라감). 그동안 높이 0, 돌아온 뒤 그녀의
  이륙 높이(아래)까지 1초에 걸쳐 일정하게 오른다. 클립은 `SpineActor.chant`: Takeoff_Begin → Takeoff_Loop → 도착 때 Takeoff_End → 돌아와서 `Skill_2_Begin`
  → 스킬 Idle/Loop. 吟唱 동안 공격 클립은 기다린다(시뮬도 무장해제). 활공 꼬리·`fly_range_01`은 도착까지만, `fly_end_01–03`은 돌아올 때(`fx.md`).
- 실기 후속(2026-10-12 관리자: 「끝점에 닿자마자 이륙」, 「제자리에 돌아왔을 때 이륙 고도가 지금보다 낮다」): 처음 판(`777f8df6`)은 Takeoff_End가 2.5초의 마지막
  1초였고(끝점에서 약 0.8초 머묾) 복귀도 2.5초였다 → 위처럼 도착 즉시·도착 + 1초로. 높이: 그녀의 특성 블랙보드 `height_offset` 0.8(character_table, `[chant_end]`가
  `aglna2_tr`에서 가져와 그 높이로 올림; S3 `[mode]`는 【移动】이 내려놓은 고지대 칸이면 0.4)을 칸 단위로 써서, 비행 적 높이 `FLY_HOVER` 1.3 대신 0.8(그 경우 0.4)로 그린다 —
  기록 `lift`(`tools/build-data.mjs opLift`), S1·S3 이륙에도 적용(`render.md` 「이륙 높이」). 아레나에서 S3 범위 원이 여전히 그녀 칸에 있음을 확인.
- [추정·CN: 吟唱 컴포넌트는 `ChantBeforeSkill`을 이은 CN 전용 `ChantWithProjectileBeforeSkill`(`StartChant`를 덮어씀, 필드 `m_waitByProjectile`·`m_buffOnAfterEndAnim`)이라 메서드를 볼 수 없음. EN `ChantBeforeSkill.StartChant`는 begin·loop·end 클립 뒤 `DoStartSkill`을 부르고 `_afterEndAnim`은 없다] 복귀 = 끝 클립이 끝날 때(`_interruptProjectileOnEndAnim` + `_afterEndAnim` — 도착 0.67 + 1 + `Skill_2_Begin` 1 ≈ 吟唱 2.5초와 맞음), `Skill_2_Begin`이 吟唱 안이고 스킬 시작(공격)이 그 뒤라고 둠(공식 녹화 요청),
  `height_offset`이 칸(월드) 단위(비행 적의 0.35는 0.27 캐릭터 공간), 속도 일정(이동 컴포넌트의 속도 곡선 ≈0.95–1.13·`_speed` 4.8은 안 씀, PRTS 6.0), 복귀는 순간 이동(`_restoreOnEnd`), 활공 중 바닥 높이는 그녀 칸 기준,
  `Skill_2_Begin`(1초)의 마지막 0.17초 남짓 동안 시뮬은 이미 공격할 수 있음(吟唱 2.5초 뒤).
- 테스트: `test/content/op_aglna2.test.js`(맵 끝에서 2칸·열린 곳 4칸, 위치 불변), `test/render/aglna2-s2-glide.test.js`(클립 순서·공격 대기·스킬 끝 처리,
  뷰 이동·도착 즉시 끝 클립·도착 + 1초 복귀·0.8까지 1초 상승).

## 부가 대미지 되먹임 — 안젤리나 더 멜로우 위시 재능 1 (2026-11-23, 관리자 제보)

- 제보: 규정 시즌에서 안젤리나 더 멜로우 위시(`char_1015_aglna2`)가 리더 적 대미지 2727만 중 1817만을 넣음(정밀 200·시라쿠사 200·아케인 50중첩, 정예화 5티어 선발,
  변형 구조체 + 아케인 마법진으로 아케인 소속).
- 원인: 재능 1 「대지 위를 떠다니며」(飘浮大地之上)의 추가 법술 대미지가 맹약·장비의 부가 대미지에도 발동했고, 자기 추가 대미지에는 부가 표시(`'addition'`)가
  없었다. 그래서 「내가 준 대미지마다 부가 대미지를 더하는」 효과와 서로를 다시 발동시켜 엔진의 훅 깊이 제한(32단계)까지 이어졌다 — 공격 한 번이 공격력의 약 24~27배.
  경로: 아케인(규정)·카시미어 6(맹약·규정, 적을 저지하지 않을 때)이 무한 연쇄, 이베리아 뼈가시 칼(伊比利亚骨刺刀, 규정)은 일반이 무한 연쇄이고 금색은 한 번에 두 갈래라
  10초에 대미지 수십만 건(방 처리 정지 수준), 시라쿠사 6(맹약, 은신 중)은 재능 1 추가 대미지가 3% 발동을 한 번 더 굴려 발동이 약 2배, 키네틱 포격 석궁(动能轰击弩, 규정)은
  부가 대미지에 재능 1이 붙는 정도.
- 공식: 버프 템플릿 `aglna2_t_1[self]`(공식 클라에서 확인)는 `FilterDamageModifer`로 공격 유형 ADDITION(부가 대미지)과 공유 플래그 IS_CONTINUOUS(지속 대미지)를
  거르고, 자기 대미지를 `AdvancedApplyDamage` 공격 유형 ADDITION으로 준다 — PRTS 備註 「부가 대미지 이외의 대미지를 줄 때 발동」과 같다.
- 고친 것(`kits/ops/op-aglna2.js`): 재능 1은 태그 `'addition'`·`'item'`(부가)·`'dot'`(지속)인 대미지에 발동하지 않고, 자기 추가 대미지에 `'addition'`을 붙인다.
  다른 ON_OUTPUT 효과(맹약·장비)도 부가 대미지에는 발동하지 않으니 양쪽 어느 쪽에서도 되먹임이 끊긴다.
- 새 키트에서: 「자기가 준 대미지마다」 붙는 추가 대미지는 템플릿의 공격 유형이 ADDITION이면 자기 대미지에 `'addition'`을 붙이고(그 대미지가 `noCalc`여도), 템플릿에 부가 대미지를 거르는 노드가 있을 때만 부가 대미지를 거른다.
  맹약·장비 쪽은 늘 부가 대미지를 거르므로(`FilterDamageModifer` ADDITION), 표시 하나면 고리가 끊긴다.
- 치우바이(`char_4082_qiubai`)도 같은 되먹임이었다(2026-12-26): 모듈 LOR-X의 추가 피해가 계산되는 모든 피해를 따르게 된 뒤(`sim.md` 「타격의 버프는 그 피해보다 먼저 붙는다」 치우바이) 아케인(규정)·카시미어 6·이베리아 뼈가시 칼과 서로를 불렀다(8초에 12만 건).
  - 공식(버프 템플릿): `qiubai_e_002_tr`·`qiubai_t_1[damage]`·`qiubai_e_002_t[damage]`의 `DamageViaAttr`는 모두 공격 유형 ADDITION이고, 그녀의 ON_CALCULATE_DAMAGE에는 거르는 노드가 없다. 그래서 맹약·장비의 부가 대미지에도 재능과 모듈이 한 번 따라붙고, 거기서 끝난다.
  - 재능 '빈틈 포착'의 0.1초 버프는 같은 적에게 겹쳐도 하나씩 다 끝나며 피해를 준다: 덮어쓰기 묶음에서 꺼진 버프도 남은 시간이 줄고 ON_BUFF_FINISH를 돌린다(`Buff.OnTick`·`Buff.OnFinish`, 공식 클라에서 확인).
  - S1의 폭발은 `AOEDamage` 공격 유형 SPLASH라 묶인 대상이 받는 것도 스플래시다(전에는 주변 적만).
- 같은 표시가 빠졌던 키트(2026-12-26, 키트 이름으로 시작하는 버프 템플릿의 ADDITION 피해 노드를 모두 대조): 에이어스카르페(`char_294_ayer`)·실버애쉬(`char_172_svrash`)의 모듈 추가 피해, 무에나(`char_4064_mlynar`) S3의 표식 참 피해, 비비아나(`char_4098_vvana`) 모듈 AFT-D의 원소 피해. 되먹임은 없었지만 맹약·장비가 이 피해에도 한 번 더 붙었다.
- **로드 모듈 LOR-X의 추가 마법 피해**(2026-12-26, `kits/shared/tier1.js onCalcAddition`): 프로스트리프(`char_193_frostl`)·실버애쉬(`char_172_svrash`)·에이어스카르페(`char_294_ayer`)·라플란드(`char_140_whitew`)·쏜즈(`char_293_thorns`)·치우바이의 `*_e_002_tr`는 자신에게 붙은 버프의 ON_CALCULATE_DAMAGE이고 거르는 노드가 없다. 그래서 계산되는 모든 피해(일반 공격, 스킬 피해, 맹약·장비의 부가 대미지, 피한 타격)마다 **그 피해보다 먼저** 한 번 들어간다. 전에는 피해 뒤였고, 일반 공격(쏜즈는 가시도)에만 붙었다. 대상이 이 추가 피해로 쓰러지면 원래 피해는 들어가지 않는다.
  - 배율(`CheckCharacterNextAttackOrCombatSkill`, 공식 클라에서 확인): 지금 도는 능력이 「다음 공격」 스킬의 능력이면 참이다. 실버애쉬 S1·에이어스카르페 S1의 타격에서는 추가 피해에도 그 스킬의 `atk_scale`을 곱한다. 맹약·장비가 그 타격에 더하는 부가 대미지도 같은 능력 안에서 계산되므로 거기 붙는 추가 피해도 같다.
  - 실버애쉬가 정예·보스에게 곱하는 `svrash_e_002_t[atk]`의 `atk_scale`은 모듈 2단계의 버프라 이 모드의 기물(1단계)에는 없다. 없는 키는 ×1로 읽는다.
  - 에이어스카르페의 추가 피해는 능력 `HitBlockee`(S2가 공격마다 저지된 적에게 주는 피해)와 그 피해에 붙은 부가 대미지에는 안 붙는다.
  - 같은 프리팹에서 고친 것: ① 실버애쉬 S1, 에이어스카르페 S1과 S2의 공격에는 `UpdateAtkScaleByTraitData`가 없어 원거리에서도 80%로 줄지 않는다. ② `HitBlockee`의 범위 x-4에는 자기 칸이 들고 선택자(`AllyBlockedAdvancedSelector`)가 자신을 빼지 않으므로, 자신이 저지한 적도 맞는다(전에는 주위 아군이 저지한 적만). ③ 에이어스카르페 S1의 정지는 능력의 `_activeBuffs`라 피해보다 먼저 붙는다.
  - 재발 방지: `test/content/module_addition_calc.test.js`.
- 카시미어 6(맹약, `act2autochess_bond_eff_kazimierz[ex]`)의 추가 트루 대미지는 출처 없는 피해다(`AdvancedApplyDamage`의 `_noSource`, 공식 클라에서 확인): 구성원 자신의 재능·모듈·장비가 따라붙지 않고, 처치와 통계만 구성원의 것이다(전에는 출처가 있었음). 규정의 카시미어·아케인·뼈가시 칼은 출처가 있다.
- 재발 방지: `test/content/addition-rider-loops.test.js`(두 시즌의 부가 대미지 맹약·장비 × 모든 오퍼레이터·선발 스킬, 훅 깊이 오류와 대미지 건수),
  `test/content/op_aglna2.test.js`(재능 1의 부가 표시와 부가 대미지 무시).

## 맹약별 선발 프리셋 (2026-10-09, 관리자 결정)
- 공식에 없는 기능(`feat`). 채팅 맹약(`shared/chat.js CHAT_FACTIONS`, 8개 국가)마다 브라우저에 자선 편성 프리셋을 하나씩 둔다(`public/js/ui/diyPresets.js`).
  저장 `localStorage sp.pref.diyPresets = { v: 3, presets: { [맹약]: picks }, base, active, links }`(각 편성은 선발 편성과 같은 `cleanPicks`, 빈 맹약 편성은 저장하지 않음;
  `base` 없는 v1은 「프리셋 없음」이 보이던 경우 지금 편성을 `base`로 읽음; `links`는 아래 「전략별 선발 프리셋」, v2에는 없음).
- **12칸 편성**(관리자 결정 2026-11-19): 맹약도 규정처럼 선발 편성이 등급마다 6칸, 12칸이고 판 시작에 「3/3 선발 편성 확정」 단계가 있다(아래 「규정 선발 편성 12칸과 선발 편성 확정 단계」). 프리셋 하나가 12칸 편성이다. 4칸이던 때 저장한 편성·맹약별·전략별 프리셋은 같은 칸 id(`chess_char_5|6_diy1·2_a`)라 등급마다 앞 두 칸으로 그대로 읽힌다(저장 형식·버전은 그대로 v3, 옮기는 단계 없음). 이 절의 「지금 판에도 바로 반영」은 이제 그 판의 **선발 편성**(3/3에서 고를 목록)이 바뀐다는 뜻이고, 그 판의 선발은 3/3에서 고른 칸이다.
- 관리자 결정(2026-10-09): 채팅에서 맹약을 고르면 그 맹약 프리셋을 자동 적용하고, 입력칸 위에 「염국 프리셋을 선발 편성에 적용했습니다 · 되돌리기」(10초, `PRESET_NOTICE_MS`)를 띄운다.
  프리셋이 없는 맹약을 고르면 아무것도 바꾸지 않는다(남아 있던 알림도 지움). 브리핑에서 선발 편성을 바꾸는 기능은 넣지 않음(프리셋으로 충분) — 같은 날 아래 「적용 시점」 결정으로 바뀜.
  기본 프리셋은 없고, 플레이어가 맹약별로 만든다.
- 자선 편성 탭(`screens/diy.js DiyPresetBar`) 위의 「맹약 프리셋」 줄: 「프리셋 없음」 + 8개 맹약. 저장된 맹약은 테두리·색이 차고, 빈 맹약은 점선.
  - 「프리셋 없음」과 각 맹약은 **서로 다른 편성**을 갖는다(관리자 제보 2026-10-09: 처음 구현은 빈 맹약을 누르면 지금 편성을 복사했다 — `base`로 고침).
    칩을 누르면 그 편성을 보여 준다. 프리셋이 없는 맹약은 빈 편성에서 시작하고, 거기에 넣으면 그 맹약 프리셋이 된다(다 비우면 다시 프리셋 없음).
  - 보이는 편성을 바꾸면(칸·비우기·모두 비우기·가져오기) 그 칩의 편성에 저장된다(`installDiyPresets`가 `loadoutStore.diy`를 따라감). 다른 칩의 편성은 그대로.
  - 「염국 프리셋 삭제」(그 맹약에 편성이 있을 때만) → 프리셋을 지우고 「프리셋 없음」 편성으로 돌아감.
- 적용 시점(관리자 결정 2026-10-09, 두 번째 — 「사람들은 보통 전략 선택 단계에서 맹약을 고른다」; 2026-11-19부터 3/3 단계의 준비 완료 전도, `ui/factionPick.js presetPickLive`): 맹약 선택이 프리셋을 적용하는 것은 **대기실, 그리고 경기의 브리핑·전략 선택 단계**뿐이고,
  그때는 **지금 판에도** 바로 반영된다(`room.diy` → `server/lobby.js` → `match.setDiy`, `server/match/match/platform.js`). 선발 재고는 정비 단계의 상점·보상·효과에서 처음 쓰이므로
  다시 만들어도 무작위 결과가 달라지지 않는다. 그래도 재고에서 한 장이라도 나갔으면 거부한다. 정비 단계부터는 맹약을 바꿔도 **태그만** 바뀌고 그 판의 선발·저장된 편성·프리셋은 그대로다
  (`ui/factionPick.js presetPickLive`). 자선 편성 탭에서 직접 고친 편성도 같은 규칙(브리핑·전략 선택이면 지금 판, 그 뒤면 다음 판).
  처음 구현은 「판 시작 때 고정, 다음 판·다시 뽑기부터」였다 — 그때의 「브리핑에서 선발 편성 변경은 안 함」은 이 결정으로 바뀜.
- 전략 선택 화면 선택 순서 아래 「맹약 선택」 줄(`DraftFactionPicker`)은 2026-10-13에 뺐다(관리자 요청: 전략별 선발 프리셋 줄이 대신한다, 아래 절).
  그때까지는 협동이면 채팅 맹약과 같은 선택, 싱글은 프리셋만 적용했다.
- 경기 중 맹약 선택기: 이번 판에 꺼진 맹약(`m.public.disabledBonds`)은 흐리게 하고 「금지」 표시. 고를 수는 있다.
- 데이터 사정: 선발 5명 중 국가 맹약이 있는 것은 염국(왕·첸 더 던스트릭)뿐이고 위셔델·토가와 사키코·아스카론은 `emptyShip`이라, 「추천 프리셋」을 데이터로 만들 수 없었다(기본 프리셋이 없는 이유).
- 확인: `test/ui/diy-presets.test.js`(저장 형식, 막대로 만들기·적용·연결·삭제, 연결된 편성 따라가기, 채팅 적용·되돌리기·프리셋 없는 맹약, 막대 그리기, 적용 단계,
  「switching never copies them」, 4칸 저장본이 12칸의 앞 칸으로 읽힘(2026-11-19)), `test/match/diy-choose.test.js`(맹약 연합·1인의 3/3 단계: 4칸 편성이 앞 칸, 3/3에서 바꾼 편성, AI 자리 선발 없음), `test/match/diy-midmatch.test.js`(브리핑·전략 선택에서 setDiy → 선발·재고·m.private, 정비 단계·재고 나감 → 거부),
  `test/lobby-info-reroll.test.js`(실제 서버로 room.diy). Chrome: 탭 막대의 맹약 전환(편성이 서로 섞이지 않음), 협동 전략 선택 줄에서 맹약 선택 →
  그 판 선발·채팅 태그·채팅 선택기가 함께 바뀜, 정비 단계 맹약 선택 → 태그만, 싱글 전략 선택 줄 → 그 판 적용, 대기실 맹약 선택 → 편성 적용·알림,
  꺼진 맹약 흐림 + 결석, 휴대폰 가로(844×390). 결석 카드 깨짐(관리자 제보 2026-10-09)은 선택기 칸 `minmax(0, 1fr)`·글자 줄임으로 고침.

## 전략별 선발 프리셋·편성 확인 (2026-10-12, 관리자 결정; 편성 확인은 2026-10-13에 끔)
- 공식에 없는 기능(`feat`). 관리자 제보: 전략 선택에서 마지막 사람이 고르면 바로 다음 단계라 선발 프리셋을 고를 시간이 없다. 관리자 결정(2026-10-12):
  전략과 맹약 프리셋을 묶고, 마지막 선택 뒤에 편성 확인 10초를 둔다. 시안을 보고 정함(2026-10-12).
- **지금**(관리자 결정 2026-11-19·2026-12-22): 두 시즌 모두 「3/3 선발 편성 확정」 단계가 있고(아래 「규정 선발 편성 12칸과 선발 편성 확정 단계」), 전략 선택 상세 창에는 프리셋 줄이 없다. 내 선택이 확정되면 그 전략의 프리셋(연결 → 추천 → 프리셋 없음, 아래 `bandPresetChoice`)이 그 판의 편성이 되고, 프리셋은 3/3 상자(`screens/diyChoose.js DiyPresetBox`)에서 준비 완료 전까지 바꾼다. 상세 창의 「선발 프리셋」 줄(`DraftPresetRow`: 4칸 미리보기·칸 +/바꾸기/×·「선발 편성 수정」)은 2026-11-13·11-19 결정 뒤로 어느 시즌에도 그려지지 않아 2026-12-22에 지웠다(관리자 결정) — 그 줄만 쓰던 선택 창 바로 열기(`openLoadout`의 `diySlot`)·`choiceRoster`·`clearRosterSlot`·「지금 편성 유지」 항목도 함께.
- 연결: `diyPresets.js links = { [bandId]: 맹약 | 'base' | 'keep' }`(브라우저별, 프리셋과 같은 저장). 전략 하나는 프리셋 하나에만 연결된다. 맹약 프리셋은 그대로 맹약별로 하나.
  `'keep'`은 끈 추천이다(관리자 요청 2026-10-13: 추천으로 연결된 전략도 해제할 수 있게) — 그 전략은 추천 맹약 대신 기본값(2026-10-29부터 「프리셋 없음」), 전략 선택 화면에서도
  연결이 없는 것으로 보인다(「연결됨」·「추천」 태그 없음, 카드 맹약 배지 없음; 관리자 결정 2026-10-13).
- 전략이 고를 편성(`bandPresetChoice`): 이번 판에 고른 값 → 저장된 연결 → **추천**(전략 중심 국가 맹약: `bands.json bondIds` ∩ 채팅 맹약, 40개 중 9개 — 파가니니 → 라테라노 등,
  `bandRecommendation`; 추천을 끈 전략은 건너뜀. 그 맹약 프리셋이 있을 때만) → **「프리셋 없음」**(관리자 결정 2026-10-29). 그전 마지막 단계는 「지금 편성 유지」(`keep`, 아무것도 안 바꿈)였는데,
  판 전에 탭에서 고른 맹약(예: 염국)이 자기 편성이 없는 모든 전략에 그대로 나왔다(관리자 제보 2026-10-29). 「지금 편성 유지」는 이제 그 판 선택 상자에서 고를 때만.
  기본값으로 정해진 「프리셋 없음」은 「이 전략에 기억」이 켜져 있어도 연결로 저장하지 않는다(선택 상자에서 직접 골랐을 때만) — 나중에 추천 맹약 프리셋을 채우면 그게 적용되도록.
  저장된 연결이 빈 맹약을 가리키면 그건 플레이어 설정이라 그대로 두고, 그 맹약의 빈 편성을 적용한다(아래).
- 선택 상자(`screens/bandDraft.js PresetPicker`, 3/3 상자가 씀): 공용 `Dropdown`(rules/ui.md 「공용 드롭다운」)에 맹약 아이콘을 항목 그림으로 넣음(관리자 결정 2026-12-20; 전엔 직접 만든 드롭다운, 관리자 요청 2026-10-13; 목록은 `<body>`에 떠서 창이 커지지 않음. 스크롤·창 크기 변경이면 닫힘). 목록은 프리셋 없음(−) · 시즌 맹약. 글자 대신 아이콘 상태로(관리자 결정 2026-10-13): 빈 맹약은 아이콘에 맹약 색을 칠하지 않음(회색, 관리자 요청 2026-10-13), 결석 맹약은 브리핑과 같은 공식 `img_bond_banned`를 아이콘 오른쪽 위에(로컬 소재가 없으면 흐림). 뜻은 툴팁. 태그는 연결됨 · 추천 · 금지. 연결된 전략 카드 오른쪽 아래에 맹약 배지.
- 맹약의 편성은 비어 있어도 **그 맹약의 편성**이다(관리자 결정 2026-10-29): 전략이 가리키는 빈 맹약을 적용하면 선발이 비워진다(`applyFactionPreset` `orEmpty` — 채팅의 맹약 선택은 그대로 「아무것도 안 바꿈」). 경위: 2026-10-28 제보 두 건 — 빈 맹약이 「안 바꿈」이라 판에 들어간 것은 지금 편성이었다.
- 선택 순서 목록 아래에는 브리핑처럼 「오퍼레이터 설정」 입구(`LoadoutButton`, `from: 'draft'`)가 있다 — 전략 선택이 끝나면 닫힌다(`shouldAutoClose`). 이때 선발 편성 탭의
  안내는 「전략 선택이 끝나기 전까지는 수정하면 이번 판에 바로 적용」(서버 `match.setDiy`가 브리핑·전략 선택 동안 받음). 오퍼레이터 설정(스킬·모듈·잠재능력·육성도, 선발 오퍼의 잠재·육성도 포함)도 같은 창이다:
  서버 `match.setLoadout`이 브리핑·전략 선택 동안 받고, 내 선택을 확정한 뒤에도 전략 선택이 끝날 때까지 이번 판에 들어간다(관리자 결정 2026-10-14 —
  전에는 브리핑이 끝나면 잠겨서, 전략 선택 중 선발 오퍼를 바꾸면 오퍼는 이번 판·그 잠재·육성도는 다음 판으로 갈렸다). 그 뒤 고친 것은 다음 판(화면은 막지 않고 잠김 안내만).
- 적용 시점: **내 선택이 확정될 때**. 「선택 확인」은 적용 → `room.diy` 즉시 전송(`loadoutSync.js flushDiySync`, 싱글은 이 선택으로 전략 선택이 끝나므로) → `g.band` 순서.
  시간 초과·AI 대행으로 정해진 선택도 확정되는 순간 적용(판마다 한 번, `presetAppliedFor`). 강조만 해서는 적용하지 않는다(미리보기만).
- 맹약을 적용하면 **채팅 맹약도 같이 바뀐다**(관리자 결정 2026-10-12, 채팅의 맹약 선택과 같은 `chooseFaction`). 「프리셋 없음」 연결은 `applyBasePreset`(알림 「선발 편성을 「프리셋 없음」으로
  바꿨습니다」, 채팅 맹약은 그대로). 이번 판 결석 맹약도 **그대로 적용**하고 알림에 「금지」(관리자 결정 2026-10-12). 프리셋이 빈 맹약은 그 빈 편성을 적용한다(선발 비움, 관리자 결정 2026-10-29 — 그전엔 편성은 그대로, 채팅 맹약만 바뀜).
  협동에서 서버가 채팅 맹약을 거절해도(재사용 대기·오프라인) 그 맹약 프리셋은 적용한다(`factionPick.js applyPresetChoice`, 2026-10-28 — 전에는 거절되면 편성이 말없이 그대로였다).
- 마지막 선택이 끝나면 바로 다음 단계다. 그 뒤의 편성 확인 10초(2026-10-12에 넣고 10-13에 끔)는 코드까지 지웠다(관리자 결정 2026-12-25, 커밋 ef7135417).
- 판 밖 선발 편성 탭(`screens/diy.js PresetBandLinks`): 맹약 프리셋 줄 아래 「연결된 전략」 — 보이는 편성(맹약·프리셋 없음)을 적용하는 전략 칩(전략 아이콘 + 이름, × 해제),
  그중 연결 없이 추천으로 적용되는 것은 점선 「추천」 칩이고 ×로 추천을 끈다(`toggleBandLink` → `'keep'`, 관리자 요청 2026-10-13). 「+ 전략 연결 ▾」는 전략 40개의
  아이콘 격자를 탭 위에 띄운다(관리자 결정 2026-10-13, 시안 A(아이콘 목록)·B(아이콘 격자) 중 B; 버튼 아래, 자리가 없으면 위 — 아래 칸을 밀지 않음. 바깥 누름·Esc·스크롤·창 크기
  변경이면 닫힘, Esc는 오퍼레이터 구성 화면을 닫지 않음). 타일 하나가 켜고 끄는 단추: 이 편성을 적용하는 전략은 민트 테두리 + ✓(추천이면 점선) — 누르면 해제(추천은 끔),
  다른 편성을 적용하는 전략은 아이콘을 흐리게 하고 오른쪽 위에 그 맹약 아이콘(프리셋 없음은 −) — 누르면 이쪽으로 옮김(이 맹약 추천 전략은 연결을 지워 다시 추천으로), 나머지는
  누르면 연결. 아래에 범례 한 줄(낮은 화면 — 높이 500 이하 — 에서는 빼고 툴팁만). 좁은 창(폭 900 이하)은 10열.
- 확인: `test/ui/diy-presets.test.js`(연결 저장·v2 호환·해제·추천 9개·선택 순서·프리셋 없음 적용·되돌리기·탭 칩·빈 맹약 적용·채팅 맹약 거절 때 적용), `test/ui/bandDraft.test.js`(태그·선택 목록),
  `test/match/draft.test.js`. 화면: 로컬 Windows Chrome(2026-10-13) — 협동 2인에서
  추천 적용(그 판 선발·채팅 맹약·결석 알림)·카드 배지·편성 확인 중 맹약 덮어쓰기·준비 완료 → 협의 시작, 솔로 연결 적용(선택 즉시 그 판 선발), 휴대폰 가로(상세 창 스크롤,
  처음엔 효과 문구가 사라져 `57a46f47`로 고침), 선발 편성 탭 연결 칩. 아이콘 격자(2026-10-13): 1600×900·1280×720·844×390에서 격자 위치·스크롤 없음,
  추천 타일 끄기/켜기·추천 칩 ×·다른 맹약 연결 옮기기·Esc(구성 화면은 그대로)·바깥 누름, 빅토리아 편성의 추천 칩.

## 규정 선발 프리셋 — 시즌별 저장과 3/3 선택 (2026-11-13, 관리자 결정)
- 공식에 없는 기능(`feat`). 위 두 절(맹약별·전략별 선발 프리셋)을 규정의 12칸 편성과 「3/3 선발 편성 확정」에 맞춘 것이다. 2026-11-19부터 맹약도 같은 단계라(관리자 결정) 아래 「3/3에서 고름」은 두 시즌 모두의 동작이다. 저장은 시즌별 그대로.
- **시즌별 저장**: 프리셋·연결은 시즌마다 따로다 — 기본 시즌은 지금 키 `sp.pref.diyPresets`, 다른 시즌은 `sp.pref.diyPresets@<시즌>`(편성 `diy`와 같은 `seasonPref`). 보이는 시즌이 바뀌면 `ui/diyPresets.js setPresetSeason`이 그 시즌 것을 읽고, 그다음에 편성이 바뀐다(`main.js` — 순서가 바뀌면 편성 따라가기가 한 시즌의 편성을 다른 시즌의 프리셋에 저장한다). 규정은 프리셋 없이 시작한다.
- **시즌별 맹약**: 채팅 맹약과 프리셋 맹약은 그 시즌의 나라 맹약(`bonds.json` `bondType` SEASON)이다 — 맹약 8개(라테라노 포함), 규정 10개(라테라노 없음, 우르수스·이베리아·라이타니엔 있음; `shared/chat.js chatFactionsOf`). 새 셋의 색은 우리 것이다(우르수스 #c8ccd2·이베리아 #2fb67a·라이타니엔 #9a6ae0). 서버는 방 시즌의 맹약만 받는다(`server/local-patch.js`, 다른 시즌 맹약은 `BAD_MSG`). 전략의 추천 맹약(`bandRecommendation`)도 그 시즌 목록에서 찾는다.
- **3/3에서 고름**(관리자 결정 2026-11-13, 안 B): 규정의 전략 선택 상세 창에는 프리셋 줄이 없다(공식처럼; 12칸 미리보기가 상세 창을 옆으로 늘이던 관리자 제보). 전략을 고르면 그 전략의 프리셋(연결 → 추천 맹약 프리셋 → 프리셋 없음)이 지금처럼 적용되고, 「3/3 선발 편성 확정」 화면의 카드 줄 위 띠(`screens/diyChoose.js DiyPresetBox`)에는 지금 적용된 편성(`diyPresetStore` `active` — 카드가 보이는 편성과 같다)이 골라져 있다. 전략의 연결값(`bandPresetChoice`)을 보이던 2026-11-21 전에는, 전략 선택 중 새로고침·재접속으로 적용을 놓치거나 이 단계에서 채팅 맹약을 고르면 상자와 카드가 다른 편성을 보였고, 상자의 값을 다시 골라도 같은 값이라 보내지 않았다(재발 방지: `test/ui/diy-choose-preset.e2e.test.js`). 목록은 「프리셋 없음」과 시즌 맹약(「지금 편성 유지」 없음 — 카드가 지금 편성). 바꾸면 그 편성을 적용하고 바로 보내며(채팅 맹약도 같이 바뀜), 서버는 준비 완료 전까지 새 편성을 받는다(위 「규정 선발 편성 12칸과 선발 편성 확정 단계」). 고른 카드는 같은 오퍼레이터가 그 칸에 남을 때만 남는다. 「이 전략에 기억」(기본 켬, 맹약 시즌과 같음, 관리자 결정 2026-11-13)이면 고른 값이 그 전략의 연결이 된다. 준비 완료 뒤에는 잠긴다. 채팅에서 맹약을 골라도 이 단계(준비 전)에는 프리셋이 적용된다(`ui/factionPick.js presetPickLive`).
- 확인: `test/ui/diy-presets.test.js`(시즌별 저장·시즌 맹약·전환 순서·3/3 적용 단계), `test/local-patch.test.js`(시즌 맹약 = 시즌 나라 맹약, 맹약 방에서 우르수스 거부), `test/match/diy-choose.test.js`(3/3 동안 새 편성·같은 오퍼레이터만 고른 채로·준비 뒤 거부). 화면: 로컬 Windows Chrome(2026-11-13) 1600×900·휴대폰 터치 844×390, 규정 연합 4인(AI 셋) — 전략 선택에 줄 없음, 3/3 상자(연결·추천 태그, 목록 10개 맹약), 우르수스로 바꾸면 서버 편성이 바뀌고 고른 카드는 그대로인 「왕」만 남음, 연결 저장·채팅 맹약 전환, 규정 방 채팅 맹약 10개. 준비 뒤 잠김은 화면으로 못 봄(사람 혼자면 준비하자마자 단계가 끝남).

## 선발 기본 스킬 (2026-10-11, 관리자 결정)
- 자선 편성 칸에서 오퍼레이터를 새로 고르면 시작 스킬은 마지막 스킬(S3)이다(`public/js/ui/diyModel.js defaultPick`). 관리자 결정(2026-10-11): 위셔델(维什戴尔)·
  아스카론(阿斯卡纶)·켈시 에스페란타(凯尔希·思衡托)는 **S2**에서 시작한다(`shared/local-diy.js LOCAL_DIY_DEFAULT_SKILL`). 관리자 결정(2026-11-30): 클레멘티아(克莱门莎,
  `char_4231_clemnt`)·안젤리나 더 멜로우 위시(予愿安洁莉娜, `char_1015_aglna2`)도 **S2**. 이 목록은 선발 편성 화면의 시작 선택만 정한다 — 정규 기물의 기본 스킬(규정 시즌의
  클레멘티아는 표 값 S2)은 시즌 자료의 `defaultSkillIndex`이고 이 목록과 무관하다. 시작 선택만 바뀌고 다른 스킬은 그대로 고를 수 있다.
  이미 저장된 편성(`sp.pref.diy`·프리셋)의 스킬은 바꾸지 않는다. 테스트 `test/ui/diy-ui.test.js` 「defaultPick」.

## upstream 0.2.4 이식 — 선발 선택 창 상세 (2026-10-11, 관리자 결정)
- 선발 칸 선택 창의 오른쪽 상세를 upstream `6bfc0827`(0.2.4-dev §29.6)처럼 바꿨다: 고른 오퍼레이터 아래에 「잠재와 육성도」 선택(`screens/cultivation.js
  CultivationSelects`, 슬롯 카드와 같은 설정), 오퍼레이터 구성 화면과 같은 「인게임 능력치」(`public/js/ui/loadoutStats.js LoadoutStats` — 구성 화면에서
  이 파일로 옮김: 능력치 표·공격 범위·특성·재능, 일반/정예화 전환, 정예화가 기본), 스킬 줄마다 SP 줄(회복 방식·초기·소모·지속). 선발 기록은
  `ui/diyModel.js slotRecord(…, { potential })`(그 오퍼레이터의 잠재)로 만들고, 육성도 배수는 `chessLoadout`이 붙인다 — 경기 상세 카드와 같은 길.
- **스킬 수치 = 그 말이 실제로 싸우는 스킬 레벨**: 이전 상세는 스킬 설명을 늘 일반 기록(`s.normal`)으로 보여 줘서 첸 더 던스트릭 S1이 공격력 +65%로만
  나왔다(upstream 0.2.4 화면은 +80%). 둘 다 맞는 값이고 말에 따라 다르다 — 칸의 `_a`(일반) 말은 `status` `2/1/4/0`(스킬 4), `_b`(정예) 말은
  `2/60/7/1`(V단계)·`2/60/7/3`(VI단계)(스킬 7)이고(`data/chess.json` `chess_char_{5,6}_diy{1,2}_{a,b}.status`, `activity_table` diyChessDict),
  sim은 `simdata.getDiy` → `shared/diy.js diyRecordOf` → `unitForm(backups, charId, slot.status)`로 그 칸 형태의 스킬을 쓴다. 赤霄·奔夜:
  `_a` atk 0.65·SP 6/27, `_b` atk 0.8·SP 7/24. 잠재(`atPotential`: 비용·공격력·재배치·재능)와 육성도(`char_attribute_mul`: ATK/DEF/HP 배수)는
  스킬 레벨을 바꾸지 않는다(`shared/potential.js`). 그래서 스킬 줄은 「인게임 능력치」 전환을 따른다 — 일반 = 스킬 4, 정예화 = 스킬 7 — 그리고
  「스킬」 제목 옆에 그 레벨(「정예화 Lv.7」)을 적는다(우리 추가, upstream엔 없음; 구성 화면 스킬 전환의 「일반 Lv.4 / 정예화 Lv.7」과 같은 표기).
- 우리 것 유지: 맹약 프리셋 줄, 선발 드래그 카드, 슬롯 카드의 잠재·육성도 선택, 필터 칩 없음(원형 없음, 관리자 결정 2026-10-07), 목록은 카드 격자
  그대로(upstream은 같은 커밋에서 목록을 구성 화면처럼 한 줄씩 늘어놓는 표로 바꿨다 — 우리 선발은 8명이라 받지 않음), 글자 크기 변수(`--t`)는
  우리 CSS에 없어 그 hunk는 받지 않음.
- 테스트: `test/ui/diy-ui.test.js` 「the picker detail (upstream 0.2.4)」(일반/정예화 전환마다 S1 수치·SP가 sim def와 같음, Lv 표기, 잠재·육성도 줄),
  `test/ui/loadout-stats.test.js`(upstream: `LoadoutStats`가 `ui/loadoutStats.js`에서 옴). [실제 판 이상 없음 2026-10-28]

## 아스카론 死亡拘审 틱 간격 (2026-10-11 확인)
- 키트 `op-ascln.js`의 `interval: 1`(1초마다)은 공식과 같다. 클라 버프 템플릿 `ascln_t_1[debuff]`의 `triggerInterval` 2.0은 기본값일 뿐이다:
  공식 클라 `Buff.Reset`이 틱 타이머 주기를 버프 블랙보드의 `interval`로 읽고(없을 때만 템플릿 값), 재능 블랙보드에 `interval` 1.0이 있다
  (설명 「每秒受到…」과 같음). 이 메서드는 en_US·zh_CN Lua 핫픽스 목록 밖. 다른 키트에서 템플릿 `triggerInterval`을 볼 때도 블랙보드 `interval`을 먼저 확인할 것.

## 새 시즌 기물을 표 전에 만들기 (2026-11-05, 관리자 결정)
- 새 시즌 「규정」의 표가 나오기 전에 키트 없는 오퍼레이터를 미리 만들었다. 기물은 그 시즌에만 두고 선발에는 넣지 않는다.
- 2026-11-08 표가 들어와 임시 시즌 `next`·명단·`tools/next-season.mjs`를 지우고 실제 시즌 `act3autochess`로 바꿨다(`node tools/build-data.mjs --offline --season act3autochess` → `data/seasons/act3autochess/`, 표 읽기는 `docs/DATA.md` 「Seasons」).
  명단의 기물 68개(두 형태)는 모두 실제 기물이 있고, 티어·정예화·레벨·스킬 레벨은 그대로 맞았다. 다른 것은 기본 스킬(예: 바이슨·프랜카·블루포이즌·안드레아나·아스트젠은 1번 스킬)과 새 맹약(이베리아·우르수스·라이타니엔 등)뿐이라, 키트는 스킬을 모두 쓰는 그대로 둔다.
- 키트: `ops/op-<코드명>.js`, 키는 charId, `KIT_FILES`의 규정 묶음(마지막)에 적는다. 선발 후보(`KITTED_CHARS`)에는 들어가지 않는다.
- 시즌 갱신의 표 전(2026-12-02부터): 갱신이 더하는 오퍼레이터는 `tools/build-data.mjs PRE_TABLE_PIECES`(시즌 → charId → 공지된 티어)에 적으면 그 시즌 `backups.json`의 `units`에 `preTable: { tier }`와 그 티어 상점 기물의 두 상태(일반·정예) 형태로 들어간다 — 상점·맹약·특질·선발은 읽지 않는다. 시험은 `test/helpers/seasonPieces.js preTableRec`(그 티어 상점 기물의 정체에 맹약 없이, `pre_<코드명>_a|b`)로 세운다. 표가 그 오퍼레이터를 기물로 내면 생성기가 멈추니 그 줄을 지운다. 칼레이도·지에윈은 2026-12-02 표로 기물이 되어 지웠다(지금 빈 표). 추출 도구(`tools/local-extract/char_modes.py` `pool_char_ids`·`char_skill_prefabs`·`skill_durations`)와 모델 계획(`tools/fetch-assets.mjs dataExtras`)도 시즌 `backups.json`의 `preTable` 유닛을 읽으니 `add_operator.py --id <charId>`·`--finish`가 기물처럼 돈다(시험 `test/local-extract.test.js`·`test/assets-diy.test.js`).
- 규정은 지난 시즌의 기물 ID를 다른 오퍼레이터에 쓴다(두 시즌에 다 있는 오퍼레이터 기물 ID 129개 중 126개 — 2026-12-02 표 전에는 128개 중 125개). 키트는 오퍼레이터당 하나, charId로 등록돼(관리자 결정 2026-12-02) 기물 ID와 상관없이 기물은 제 오퍼레이터의 키트를 받는다(`kitOf`: `tmplId ?? charId`) → `test/seasons-act3.test.js`.
- 아레나에서 보기: `/debug.html?season=act3autochess&op=<charId>`. 시즌 파일은 화면과 전투가 함께 읽고, 공개 시즌만 고르는 방 목록과 달리 `SP_SEASONS`가 필요 없다.
- 실제 대전 경로 시험(`test/helpers/seasonPieces.js realMatch`)은 규정의 기물·맹약·장비·특질을 지금 시즌의 전장·모드·웨이브·적에 놓는다: 키트 시험이 규정 방의 모드 ID(지금 시즌과 다름)나 새 적의 동작에 묶이지 않게. 규정 자기 전장·웨이브·적의 실제 판은 `test/seasons-act3-stages.test.js`(rules/sim.md 「규정 전장을 19×21 틀로」).
- 규정 상점 기물 143명 × 두 형태를 그 시즌 스킬로 세운 시험(`test/seasons-act3-pieces.test.js`): 키트가 있는 136명은 모두 스킬 명세를 키트에서 받고, 시전하고, 적에게 피해를 주거나 아군을 치료하며 처리기 오류가 없다. 키트가 없는 7명은 시험의 목록에 있다(2026-11-08 사일런스 더 패러디그매틱·외드레르·메커니스트의 키트로 10 → 7).
  - 티어가 바뀌며 기본 스킬이 바뀐 오퍼레이터 11명(예: 그라벨 S1, 스카디 S2, 사리아 S1, 실버애쉬 더 레인프로스트 S3)은 모두 키트가 스킬마다 명세를 쓴다. 스킬 하나만 쓴 키트는 지난 시즌 기본 스킬용이라, 규정이 같은 스킬을 줄 때만 그 키트를 쓴다(시험이 지킨다).
  - 모듈은 기물 기록의 블랙보드를 읽어 단계가 바뀌어도(예: 6티어에서 4티어로 내려간 정예의 3단계 → 1단계) 키트를 고칠 곳이 없다. 수르트는 규정에서 모듈 AFT-Y(`uniequip_003_surtr`)로 바뀌는데, 키트가 이미 그 특성(저지한 적 법술 취약)을 읽는다. 실버애쉬 더 레인프로스트가 새로 받은 모듈 CSR-X(`uniequip_002_svash2`)는 배치 비용과 대기 구역 「风雪之眼」 효과뿐이라 이 모드에서는 하는 일이 없다(첫 배치는 무료, 대기 구역 없음 — 팽 더 파이어 샤픈드 재능 1과 같다).
  - 클레멘티아 S3의 `projectile_life_time`은 2026-11-01 표부터 3.5초다(그 전 5초). 키트가 블랙보드를 읽는다. 규정 기물은 S2라 그 값은 선발에서만 쓰이고, 규정의 선발 후보에 그녀는 없다.

## 2026-11-01 표의 오퍼레이터 변화를 지금 시즌에도 (2026-11-08, 관리자 결정)
- 지금 시즌 데이터도 2026-11-01 뒤의 공식 표로 만든다. 전 결정(2026-11-06)은 「그 업데이트의 변화는 새 시즌에만」이었는데, 오퍼레이터 쪽은 두 시즌 모두로 바꿨다. 적 표(`enemy_handbook_table`·`enemy_database`)는 활동 표처럼 그 전 커밋에 고정해 가상적: 총(`enemy_9017_achunt`·`_2`, 저지 불가는 돌진 중에만, 무게 8 → 10)은 지금 시즌에서 옛 동작 그대로다(`tools/gamedata-url.mjs PINNED_GAMEDATA`).
- 그 표로 바뀌는 것은 둘뿐이다(다시 만든 `data/` 대조): 클레멘티아 S3 투사체 수명 5 → 3.5초(선발), 정예 기물이 고를 수 있는 새 모듈 넷.
  - 혼 ISW-A(「혼의 특별 한정 배지」, `uniequip_004_horn`): 특성은 통합전략에서만 효과가 있어 이 모드에서는 능력치만 더한다.
  - 실버애쉬 더 레인프로스트 CSR-X(「초대」, `uniequip_002_svash2`): 배치 비용 효과라 능력치만(위 절). 지금 시즌 정예 기물은 기본 모듈이 없어 「모듈 없음」이 기본이고, CSR-X는 고를 수 있는 것으로만 더해진다.
  - 뮤엘시스 TAC-D(「'뮤엘시스와 친구들'」, `uniequip_004_mlyss`): 그녀와 유동체(그녀의 지원군)가 준 대미지의 12%를 침식 손상으로 더 준다. 재능 「청정수는 생명」 변경: 그녀나 유동체의 공격 범위 안 적이 침식 손상 폭발하면 그 적에게 그녀 공격력의 400% 원소 대미지. 「유동체가 SP 80 획득」은 그녀의 모든 유동체에 주는데 [추정·CN: 어느 유동체인지 문구에 없음, CN에만 있는 모듈], 복사 스킬은 복사 0.667초 뒤 끝나므로(sim.md 「즉발 스킬의 시전」 유동체의 복사) 복사한 유동체와 쓰러졌다 선 유동체가 받는다 — 켜진 스킬은 SP를 받지 않고, 분열한 유동체는 스킬이 없다. SP가 차면 다시 시전하지만 아무것도 복사하지 않고 20초 뒤 끝난다. TAC-D의 숨은 `sp`는 TAC-Y의 「라인 랩 복사 SP」가 아니다(키트가 `sp_other`가 함께 있는 부분만 읽음).
  - 아스트젠 더 라이트체이서 DEC-X(「먼 곳의 인사」, `uniequip_003_halo2`): 특성 「공격 범위에 적이 있을 경우 SP 자연 회복 속도 +0.2/초」. 재능 「에너지원 해석」 변경: 그녀와 주변 4칸(모듈 부분의 칸 표)의 오퍼레이터에게 아츠 충만(`ba.magicarcane`, 「造成的法术伤害提升（同名效果取最高）」) 12% — 마법 대미지 ×1.12, 같은 이름은 한 번만. 취약은 12% → 5초 뒤 21%(표).
  - 시험 `test/content/kits_alt_t5.test.js`·`kits_alt_t6.test.js` 끝. 한국어는 KR 서버에 아직 없는 모듈이라 KR 표의 말투로 손으로 옮겼다(`public/i18n/ko/data.json`, `docs/I18N.md` 「CN-only texts in Korean」; 术法 = KR 표의 「아츠」).

## 규정 선발 편성 12칸과 선발 편성 확정 단계 (2026-11-11, 관리자 결정)
- 새 시즌 「규정」(`act3autochess`)의 공식 규칙이다. 2026-11-11에는 지금 시즌 「맹약」을 그대로 두었다(선발 4칸, 브리핑·전략 선택의 선발 프리셋이 그대로 그 판의 선발) — 관리자 결정 2026-11-11. 2026-11-19부터는 맹약도 이 편성과 단계를 쓴다(다음 줄).
- **맹약에도**(공식에 없는 우리 규칙, 관리자 결정 2026-11-19): 맹약 표(`act2autochess`)에는 선발 칸이 등급마다 `chess_char_<5|6>_diy1·2`뿐이고 이 단계도 없다. 생성기가 표를 읽은 뒤 맹약에만 규정의 편성과 단계를 붙인다(`tools/build-data.mjs extendDefaultSeasonDiy`): 등급 5·6의 diy3~6 칸(각 등급 diy1 기록을 두 형태 모두 본떠 id만 다름 — 규정의 diy3~6도 diy1과 같은 기록이다. 상점 정렬 번호는 diy2 다음, 공식 `identifier`는 없음), `diyCharLimitForLevels` {5: 2, 6: 2}, `enterStepList`의 `CUSTOM_CHECK`(규정 값 30초·안내 10초, 「选择自编」, 전략 선택과 협의 시작 사이). 그래서 `data/backups.json diy.slots`가 12칸, `data/config.json`에 이 단계가 있고 `GameData.diyChoose`가 맹약에서도 켜진다. 표가 바뀌어 이미 그 칸·값이 있거나 본뜰 diy1·2가 없으면 생성기가 멈춘다. AI 자리는 지금처럼 선발이 없다. 서버 흐름(`PHASE.DIY_CHOOSE`, 연합 30초·1인은 시간 제한 없음, 준비 완료 전까지 새 편성을 받음)은 시즌을 가리지 않아 맹약 판도 그대로 이 단계를 거친다. 4칸이던 때 저장한 편성·프리셋은 같은 칸 id라 등급마다 앞 두 칸으로 읽힌다(위 「맹약별 선발 프리셋」). 맹약 머리(n/3)·3/3 그림은 `ui.md`.
- 선발 편성은 등급 5·6에 칸 6개씩, 12칸이다(표 `diyChessDict`의 `chess_char_5|6_diy1~6`, 공식 판 밖 「选择自选编队」 창). `room.diy`의 구조 한도는 12칸(`shared/protocol.js` `DIY_LIMITS.slots`).
- 판 시작이 세 단계다: 「1/3 确认本局信息」 → 「2/3」 전략 선택 → 「3/3 确定自选编队」. 셋째 단계는 공식 표 `enterStepList`의 `CUSTOM_CHECK`(「选择自编」, 30초, 안내 10초)이고, 편성에서 등급마다 최대 2명(`constData.diyCharLimitForLevels` {5: 2, 6: 2}; 편성 창 안내 「每次模拟开始时，可从中选择每等阶各2名，至多4名干员进入模拟」)을 골라 「准备就绪」, 「取消准备」로 다시 고칠 수 있다(공식 화면). 이 단계의 시간은 원작 값 30초 그대로다(협력. 다른 시작 단계처럼 혼자 하는 판은 시간 제한 없음).
- 구현: `PHASE.DIY_CHOOSE`(`server/match/match/diyChoose.js`). 시즌에 이 단계가 있는지는 데이터가 정한다(`GameData.diyChoose`: `CUSTOM_CHECK` 단계와 `diyCharLimitForLevels`가 둘 다 있을 때). 그런 시즌에서 `room.diy`는 편성이고, 판은 이 단계가 끝날 때까지 선발을 하나도 쓰지 않는다(재고도 없음). 고른 칸만 그 판의 선발이 되고 재고를 받는다(`PlayerState.setDiy` + `initDiyStock`, 난수 없음). 브리핑·전략 선택 동안, 그리고 이 단계에서 준비 완료 전까지 바꾼 편성은 그 판의 편성이 되고(고른 칸은 같은 오퍼레이터가 그 칸에 남을 때만 남음 — 이 단계의 프리셋 상자, 관리자 결정 2026-11-13), 준비 완료 뒤·이 단계가 끝난 뒤에는 다음 판에 적용된다. 메시지 `g.diyChoose { slots }`(고른 칸 전체)·`g.diyReady { cancel? }`, `m.private.diyChoose { lineup, chosen, ready, perTier }`, `m.public.diyChoose { seconds }`.
- [추정·서버·화면: 공식 화면은 연합 4인 판의 시작만 봄] 처음엔 아무도 안 고른 채(공식 화면 「0/2」), 시간이 다 되거나 AI 托管·AI 팀원인 자리는 고른 그대로(안 골랐으면 선발 없음), 혼자 하는 판(1인·AI 팀원만 있는 연합)에도 이 단계가 있다. 확인 → mix-Q.
- 화면: 「3/3 선발 편성 확정」 화면(`public/js/screens/diyChoose.js`) — `ui.md` 「규정 선발 편성 확정 화면」. 고르지 않고 준비하면 그 판은 선발 없이 시작한다(공식 화면 「0/2」에서 시작).
- 시험 `test/match/diy-choose.test.js`(실제 대전 경로: 규정 연합·1인, 맹약 연합·1인 — 4칸 편성이 앞 칸, 3/3에서 바꾼 편성, AI 자리 선발 없음), `test/ui/gameLogic.test.js` 「规程's 确定自选编队」. 실제 서버로 판을 도는 브라우저 시험은 전략 선택 뒤 3/3을 화면으로 지나간다(`test/e2e/client.mjs passDiyChoose`: 등급마다 앞 카드를 한도까지 누르고 「准备就绪」 — 1인 판은 시간 제한 없이 그 누름을 기다림). 그 시험들의 브라우저는 맹약을 고른 상태로 연다(`pinSeason`; 고른 적 없는 브라우저는 가장 새 시즌으로 열려 로비의 난이도 카드가 규정 등급 줄로 바뀜).

## 새 시즌 바이슨·쥐·타락사쿰·우요우 (2026-11-06, 관리자 결정 2026-11-05)
규정의 기물(`chess_char_1_14`, `chess_char_2_18`, `chess_char_3_06`, `chess_char_3_20` — 2026-11-08 표 전에는 `next`의 임시 ID). 네 키트는 `KIT_FILES`(규정 묶음)에 있고 선발 후보가 아니다. 수치는 기물 기록의 블랙보드를 읽는다. 시험 `test/content/op_bison.test.js`·`op_ju`·`op_taraxa`·`op_nothin`(두 형태·두 스킬·모듈, 실제 대전 경로).
- 쥐·우요우는 2026-12-02 표(V3_1_1)에서 빠졌다. 키트는 다음 패치에 돌아올 수 있어 남긴다(관리자 결정 2026-12-02 — 같은 표에서 빠진 규정 적 셋도 같음, sim.md). 시험은 표에 없는 동안 건너뛰고 돌아오면 다시 돈다. 매니페스트 항목은 뺐고(`fetch-assets --allow-shrink`) 돌아오면 `fetch-assets`가 다시 넣는다.
- 그림·소리: `tools/fetch-assets.mjs`가 규정 기물 가운데 키트가 있는 오퍼레이터의 황금 기록도 계획에 넣는다(`dataExtras`의 셋째 인자, `data/seasons/act3autochess/chess.json`). 공격 클립(`attackAnim`)·소리(`audio.sfx.units`)는 이 매니페스트에서 나온다. 기본 시즌 항목은 그대로이고 더해지기만 한다.

### 바이슨 `char_325_bison` (T1, 프로텍터)
- 재능 交叉掩护: 자신 방어력 +N(ADDITION). 공식 클라에서 확인: 재능 `AuraAbility`가 자신을 넣고(`_selfOption`), 판정기 `professionMask` 513 = 근위 | 선봉이라 자기 뒤 칸의 근위·선봉에게만 간다. 칸 판정은 재능 `rangeGrid`(방향과 함께 돈다).
- S1 `skcom_def_up[3]`(방어 강화 γ): 방어력 +N%. S2 `skchr_bison_2`(深化阵线): 공격 안 함(PRTS 「자신은 시야를 전부 잃음」, S2 모드의 공격 트리거가 아무도 고르지 않음), 방어력·조롱 등급 `bison_s_2[self]`, 스킬 범위 x-5 안 다른 아군 방어력 `bison_s_2[ally]`. 발동 규칙은 표의 `TAKE_DAMAGE`.
- 모듈 PRO-X: 저지 중 방어력 +20%(특성 bb `def`). 값은 (기본 + 재능 ADDITION) × 비율.
- 이펙트: 두 버프의 상태 키로 재생(`fx.md` 「클라 키로 재생」). 이름 규칙이 S2 시전자에게도 `bison_skill_02_buff`를 켜므로 `KIT_OWNED`에 넣었다.

### 쥐 `char_4221_ju` (T2, 공성 저격수)
- 특성: 공격 선택기 `_postFilter` MASS_DES(우선순위 `heaviest`), `_buffKeyExcluded` cripple(`skipEnemy`). 모듈 SIE-X(재능 변경 bb `atk_scale`, `value`): 무게 등급 3 이상에게 그의 모든 피해의 공격력 ×1.15(`ju_e_002[atk]` ON_CALCULATE_DAMAGE, DEF 앞). 2·3단계의 `ju_e_002_t_scale`은 기록에 값이 있을 때만(이 시즌 기물은 1단계).
- 재능 墨守: `ju_t_1`이 모든 피해를 치명 불가로 하고(`fatal`), HP ≤ 1이면 `cripple`(重伤): 이동 속도 ×(1 + `move_speed`), 禁疗, 저지 불가, 회복 0, `interval`초 뒤 무출처 사망(消失 중에는 아니고 돌아오는 즉시), 처치자 SP +`sp`. 그는 重伤 적을 공격하지 않는다. [추정·서버: 보스 공유 체력 대상에는 重伤을 걸지 않음 — 공식은 보스 피해를 서버로 보내 처리]
- S1 `skchr_ju_1`(良弓难张, AUTO, 충전 2): 공식 클라에서 확인: `ReplacementSkill`, 발동 조건은 자기 선택기(HP 비율 ≤ 0.5, cripple 제외)이고 SP를 그 순간 쓴다. `_cancelIfSearchTargetFailed`가 꺼져 있어 그 선택기가 공격 선택기를 대신한다: 조건에 맞는 적이 없어지면 공격하지 않고 기다린다. 키트는 `trigger: 'NEVER'` + 틱 시전. 선택기 `_maxNum` 2라 두 명까지 친다. [추정·화면: 문구·PRTS에 둘째 대상이 없음, 공식 화면 확인 필요]
- S2 `skchr_ju_2`(良翼难乘): 공격력 +N%, `attack@max_target_s2` 명. 추가 피해(`ju_s_2*`): 범위 안 적마다 0.2초 간격(들어온 때부터) 검사 → 스킬 중·HP 비율 < `hp_ratio`·표지(`ju_s_2[done]`, 모든 쥐 공용, 사라지지 않음) 없음 → 표지 + 0.6초 뒤 대기열 → 쥐마다 0.3초에 하나 시작(`ju_s_2[source]`), 시작 0.3초 뒤 착탄. 스킬이 끝나도 진행하고, 쥐가 떠나면 대기열은 없어진다. 착탄 때 대상이 선택 불가면 없음. 공격력은 착탄 때 값: 공식 클라에서 확인, `AdvancedApplyDamage`의 `_cachedAtkKey`는 `_forceUseProjectileCachedAtk`·`_getCachedAtkFromBlackboard`가 켜질 때만 읽히고 이 노드에서는 꺼져 있다. [추정·엔진: 대기 순서는 먼저 온 순 — 공식은 버프 갱신 순서]
- 이펙트: S1 `ReadySkillEffect`의 `totter_skill_01_weapon_01`·`_buff_01`(충전이 있는 동안, `fx.md` 「스킬 준비 이펙트」), `ju_skill_02_start_02`·`_trail_01`은 EN·CN 클라의 어느 프리팹·템플릿도 안 가리켜 그리지 않는다. S2는 시작 때 `ju_skill_02_hit_01`·`_04`를 번갈아(`ju_s_2[host]` `isFront`, 키트 사건 `juExtra`), 착탄 때 `_hit_02`(moment `ju_s_2[damage]`). 조건 뒤의 프리팹이 둘이라 손 계획. 重伤은 `saga_buff_01_start`만 뽑아 쓴다(키에 밑줄이 없어 `KEY_FX` 한 줄).

### 타락사쿰 `char_4222_taraxa` (T3, 워치맨)
- 모드: `S1_FlyStart`·`S1_FlyLoop`·`S1_FlyEnd`·`S2_…`. 공격하는 모드는 `Loop`: `skillModeIndex`가 `S<k>…Loop` 변형을 다른 변형보다 앞에 둔다(이 이름의 모드는 지금 그녀뿐). `attackAnim.skills`·`shot.skills`·소리 모드가 여기서 나온다.
- 起飞(`taraxa_fly_mode`, 플래그 `liftoff` + `blockFly`): 시전부터 끝 클립이 끝날 때까지. 시작·끝 클립(각 1초, `FLY_CLIP`) 동안 치료 없음(`skillStateUntil`). 끝 클립 중에도 공중.
- 재능 定风絮(`taraxa_t[aura]`): 현재 범위 안 아군(자신 포함) 가운데 차단 모드가 공중인 유닛에게 庇护(공용 `protect`, 같은 효과는 최고값)와 저지 +1(`taraxa_t[block]`). 매 틱 다시 판정(공식은 차단 모드 변경 때 즉시). 실제 비행 유닛은 아니다(PRTS).
- S1 `skchr_taraxa_1`(何处着): 공격 간격 × `attack@base_attack_time`(FINAL_SCALER), 투사체 없는 `Heal` `attack@heal_scale` × 공격력, 대상은 다친 유닛 무작위(`_postFilter` HP_NOT_FULL_RANDOM).
- S2 `skchr_taraxa_2`(扶风起): 공격력 +N%. 주 대상: 공식 클라에서 확인, `_Filter_HpRatioNotFullAscFlyFirst`가 `Character.blockMode`를 읽어 공중 차단 먼저, 그다음 HP 비율. 둘째 치료: `taraxa_s2[second_heal]`의 `CheckBlockMode TARGET FLY` — **주 대상이 공중 차단일 때만** 나가고, 대상은 나머지 다친 유닛 중 HP 비율 최저(`SecondSelector`, 차단 모드를 보지 않음). PRTS 비고 「额外治疗条件」이 이것이다. 주 치료가 닿으면 그 대상 3×3의 다른 다친 유닛 최대 `attack@splash_num` 명에게 `attack@heal_scale_2`(`projectile_chr_taraxa_s2_2`, PARACURVE 5칸/초 — 2026-12-15부터 두 탄 모두 기록으로: sim.md 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체). 둘째 치료에는 퍼짐이 없다(`_activeBuffs`는 공격 능력의 것).
- 높이: 기록 `lift` 0.4(`attack@fly_height`, `tools/build-data.mjs opLift`). 시작·끝 효과는 키트 사건 `taraxaFly`, 둘째 치료는 `taraxaSecond`, 퍼짐은 `taraxaSplash`(탄마다 한 사건, `flight`; 주 치료 대상에서 출발해 궤적 `taraxa_skill_02_trail_02`, 닿으면 `taraxa_skill_02_hit_01`). 이륙 소리는 FlyStart 모드 능력의 시작 뱅크(키트 `kitHit`), 착륙 소리는 FlyEnd의 뱅크(`ends`).

### 우요우 `char_455_nothin` (T3, 상인)
- 특성: 3초마다 DP −3, 모듈 MER-X −2(직업 `merchant`, 특성 bb). 못 내면 퇴각.
- 재능 出其不意: 공식 클라에서 확인: `AdvancedCompoundToggleChecker`(`_isInitToggled` 꺼짐, `_disableWhenAttack`). 배치 때 꺼져 있고 `delay`초 뒤 켜진다. 그가 피해를 줄 때마다 꺼지고 다음 켜짐이 `delay`초 뒤로 밀린다(꺼져 있을 때도). 켜진 채 준 피해는 공격력 ×`atk_scale` + `stun`초 기절. 켜져 있는 동안 `nothin_t_1`·`nothin_t_1[eff]`의 이펙트.
- S1 `skchr_nothin_1`(知难而退, AUTO): 가지고 있으면 저지 +1. HP 비율 ≤ `max_hp_ratio`일 때 시전(선택기 `_checkHpRatioCondition`): 공격·저지 없음, 조롱 등급 −1, 생명 회복 속도(%) `hp_recovery_per_sec_by_max_hp_ratio`, 5초.
- S2 `skchr_nothin_2`(阴晴圆缺, 지속 무한): 토글. 이 모드에서는 저절로 닫지 않아(PRTS 卫戍协议/帮助) 떠날 때까지 간다. 시작 클립(`Skill_2_Begin` 1.1초, 엔진 — `sim.md` 「스킬 시작 클립」) 끝에 셋 중 하나: 공식 클라에서 확인, `PassiveOneOfBuffAbility` `_selectMethod` RANDOM_BUT_NOT_LAST — 이번 배치의 직전 것을 뺀 균등(재배치 때 기억 지움). `nothin_s_2[a]` 피해 직전 대상 공격 속도 감소(5초, 연장·중첩 없음), `[b]` 공격 속도, `[c]` 물리 회피 + 저지 +1. 모두 공격력 +N%. 이펙트는 고른 버프의 상태 키, 이름 규칙은 `KIT_OWNED`로 끈다. 시작 소리 `ON_SKILL_SPECIAL_POINT`(프리팹 `_playExtraSignalAtSkillBegin`)는 시전 때, 스파인 이벤트 `lottery`는 클립 재생 때.

## 새 시즌 레토·이스티나·우쿠시크 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(`chess_char_1_16`, `chess_char_2_21`, `chess_char_3_03`). 키트는 `KIT_FILES`(규정 묶음), 선발 후보 아님. 시험 `test/content/op_leto.test.js`·`op_glassb`·`op_turdus`(두 형태·두 스킬·모듈, 실제 대전 경로). 우쿠시크의 특질과 임시 중첩은 표가 나온 뒤(맹약·특질 묶음)에 한다.

### 레토 `char_194_leto` (T1, 로드)
- 특성: 프로필 `lord`(근접 100%, 원거리 `atk_scale`). 모듈 LOR-Y(재능 bb `cnt`·`attack_speed`, `leto_e_002_tr`): 0.1초마다 초기 범위 3-12의 칸으로 적 수를 세어 `cnt`명 이상이면 공격 속도 +. 칸 판정이고 선택 가능 여부를 보지 않는다(공식 클라에서 확인, `CheckHasEnemyInRange` `_useAttackRange` 꺼짐; PRTS 비고).
- 이펙트: `leto_skill_01_buff_01`(S1은 공용 스킬 `skcom_quickattack[3]`)·`leto_skill_02_start_01_B`는 EN·CN 클라의 어느 프리팹·템플릿도 안 가리켜 그리지 않는다.
- 재능(`leto_t_1[attack_speed]`): 스킬이 켜져 있는 동안(`leto_skill_judge`의 스킬 시작·끝) 필드 전체의 소속 태그 `student`(우르수스 학생 자치단) 아군과 자신에게 공격 속도 +N. 스킬 중 배치된 아군도 받고(PRTS), 그가 떠나면 끝난다(`_removeBuffWhenAbilityDetached`). 판정은 맹약이 아니라 소속 태그다(`sim.md` 「진영 판정은 소속 태그」).
- S1 `skcom_quickattack[3]`: 공격력·공격 속도. S2 `skchr_leto_2`: 공격력 +N%, 대상 `attack@max_target`명, 모드 S2에는 `UpdateAtkScaleByTraitData`가 없어 원거리도 100%.
- S2 시작에 다른 학생의 스킬을 켠다: 공식 클라에서 확인, `leto_s_2[filter_tag]`가 `TriggerSkill`(`_checkBeforeTrigger` 꺼짐) → `Character.RemoteTrigSkill` → `IsTriggerable`. 이 모드의 자동 조작 조건을 거치지 않는다. 토스카 S2의 같은 노드처럼 수동 스킬만(PRTS 「수동 스킬이라는 성질은 바꾸지 않음」). 침묵·충전 중·스킬 진행 중인 아군은 켜지 않는다.

### 이스티나 `char_195_glassb` (T2, 감속자)
- 특성: 프로필 `slower`, 정체 시간은 특성 bb `sluggish`(0.8초, 모듈 DEC-Y 1.2초). 재능은 2정예부터라 일반 형태에는 없다: `glassb_t_1` 방어력 −35%, 공격 속도 +N.
- S1 `skchr_glassb_1`: 기본 공격 간격 + `base_attack_time`초. S2 `skchr_glassb_2`: 공격력 +N%, 범위 x-2, 대상 `attack@max_target`명. S2 모드의 공격은 자기 클립이 없고(`ThreePartChannelingAnimation`이 스킬 내내) `_preDelay` 0.5초에 나간다.

### 우쿠시크 `char_4224_turdus` (T3, 체인 메딕)
- 재능: 자신이 `turdus[free_jump]`·`turdus[atk_scale_up]`을 지니고, 치료 연쇄가 대상의 그 버프를 본다. 그래서 다른 우쿠시크에게도 듣는다(PRTS). 공식 클라에서 확인(`ChainLightningHitBehaviour.DoSelectTargetToHit`, `ChainedSelectorWithFilter`, `ai.js chainHealWalk`): 배율은 도약마다 이어진다. `atk_scale_up` 대상에서 × `chain.atk_scale_2`(그 대상과 이후 도약 모두, PRTS 「이번 연쇄의 이후 도약 전부」, 주 대상이어도), 앞 대상이 `free_jump`면 이번 도약은 감쇠 없음, `free_jump` 대상은 도약 수를 쓰지 않는다. PRTS의 예 100% → 114.75% → 114.75% → 97.54%(135%, 감쇠 85%)와 같다.
- S1 `skchr_turdus_1`: 시작 클립 `Skill_1_Begin` 동안 공격 없음(시전이 휘두름을 끊음), 공격 속도 +N, 연쇄 대상 +`attack@chain.extra_value`. 스킬과 지속 시간은 클립 뒤부터(엔진, `sim.md` 「스킬 시작 클립」 — 2026-11-11 전에는 키트가 공격만 막고 휘두름은 두었으며 지속 시간을 클립만큼 덜 셌다).
- S2 `skchr_turdus_2`(즉발, `Skill_2` 클립): 시전 시작에 현재 HP의 `hp_ratio`를 잃되 죽지 않는다(`ON_CAST_START`, `_isUndeadable`, SP 없음). OnAttack 프레임에 범위 안 HP 비율 최저 > 자신과 가까운 순으로 대상을 고른다(`HP_RATIO_ASC_DIST_TO_SOURCE_ASC_FIRST`, 만피도 대상, 대상 없어도 시전). 투사체(속도 10)가 닿으면 연쇄 치료 100%.
- 연쇄의 모든 대상이 받는 두 버프(`_activeBuffs`): `turdus_s2[continues_heal]`은 1초마다 `heal_scale` × 버프가 시작될 때의 그녀 공격력(첫 틱은 1초 뒤, 시전자별로 따로, 다시 걸면 다시 시작). `turdus_s2[try_camouflage]`는 0.1초마다 저지 중이면 위장을 풀고 아니면 건다(`turdus_s2[camouflage]`, 버프가 끝나면 함께 끝, 다시 걸면 위장이 바로 풀렸다가 다음 검사에서 돌아옴).
- [추정·화면: 지속 치료가 주 대상에게만 가는지. PRTS 문구는 「대상」과 「치료의 모든 대상」을 나눠 적지만, 프리팹은 두 버프를 같은 `_activeBuffs`에 두어 조건 없이 함께 건다 — 프리팹대로 구현] → `mix-Q`

## 새 시즌 블루포이즌·하이모어·홈바운드·안드레아나 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 특성, 첫 모듈을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과는 표 뒤. 키트 `ops/op-bluep.js`·`op-highmo.js`·`op-hbound.js`·`op-cuttle.js`, 시험 `test/content/op_*.test.js`.

### 블루포이즌 `char_129_bluep` (T2, 속사수)
- 재능: 공격마다 대상에 `bluep_t_1`(`_additiveActiveBuffs`, 템플릿 `poison`). 지속 `duration`초, 1초마다 `poison_damage` 마법 대미지, 첫 틱은 1초 뒤, 출처 없는 지속 피해(PRTS 비고). 적마다 하나이고 이미 걸린 적을 맞히면 시간만 처음으로 돌아가고 값은 처음 그대로(PRTS).
- S1 `skchr_bluep_1`(다음 공격 대체): 대상 2명(`_maxNum` 2), `atk_scale`. 독이 없는 적에게 새로 거는 독은 값 × `atk_scale`(PRTS 스킬 비고).
- S2 `skchr_bluep_2`: 공격력 +N%, 모드 S2 대상 3명. 표의 `attack@times` 1은 추가 사격이 아니다: 공식 클라에서 확인, `MultiRangedAttack.DoSetData`가 `times − 1`을 추가 횟수로 삼는다.
- MAR-Y: 범위에 지상 적이 있는 동안 공격 속도 +8(공중 적만 있으면 안 켜짐).

### 하이모어 `char_4066_highmo` (T3, 리퍼)
- 특성은 분과 공통(`professions.js` `reaper`), 값은 기록의 50, REA-X 60. 재능 2 「罹患，浸染」은 `rogue_mizuki` 태그가 있어야 하므로(`_oneOfTags`) 이 모드에서 꺼짐.
- 재능 1: 공격한 적마다, 저지 수까지 자신의 원소 손상 `value` 회복(`highmo_t_2`, `FixedValueElementHeal`, 특성과 같은 꼴, PRTS 「특성과 같다」).
- S1 `skchr_highmo_1`(다음 공격 대체): `atk_scale`, 범위 전체를 두 번 친다(`_additionalTimes` 1, 간격 없음).
- S2 `skchr_highmo_2`: 공격력 +N%, 물리 회피 `prob`. 시작 클립 `Skill_2_Begin`이 프리팹에 있어도 공격을 멈추지 않는다: 공식 클라에서 확인, `CastSkill.UseSkill`은 `_switchToState` 0이면 스킬 상태 없이 바로 시작한다. 켜진 동안 범위 안의 지상 적이나 자신이 저지한 적이 쓰러지면 최대 HP의 `hp_ratio` 회복(`highmo_s_2` `ON_OWNER_KILLED`, PRTS 비고). 누가 쓰러뜨렸든 상관없고, 선택 불가 적도 든다(`ignoreTargetFree`).

### 홈바운드 `char_4232_hbound` (T3, 연금술사, CN 클라)
- 던지기: `Skill_N` 클립의 OnAttack 프레임에 범위 안 첫 지상 적의 자리로(시전 때 있던 적이 그새 없어졌으면 그 적이 있던 자리로). 시전 시작에 지상 적이 없으면(공중 적만 있어 발동한 경우) 정면 가장 먼 칸(sim.md 「다른 키트 여덟을 프리팹과 견줌」): 쏜즈 더 로드스타와 같은 선택기(`DIST_DES_FRONT_FIRST`)이고 그쪽 PRTS 비고가 이 결과를 적는다. 연금 유닛은 총구에서 속도 10으로 그 지점까지 날아가 사람을 따라가지 않으며, 착지부터 `projectile_delay_time`초 작동한다. 공격력은 던질 때 값(`CacheAtkToBBBehaviour`; `_increaseByTime`이 꺼져 있어 S2의 `value`가 범위를 키우지 않는다). 그녀가 쓰러진 뒤에도 작동한다(PRTS 재능 비고).
- 대상: `projectile_range` 안 지상 적. 들어온 때 바로 걸리고 나간 때 바로 풀린다(`AuraHitBehaviour`는 충돌체 이벤트로 들이고, `_tickInterval` 10은 검사에 걸렸던 대상만 다시 본다 — 공식 클라에서 확인, 2026-12-11; 전: 10프레임마다). 유닛이 멈추면 끝난다. 비행·영역은 `shared/tier1.js throwShot`·`landedArea`(sim.md 「투사체가 닿고 멈추는 때」).
- S1 `skchr_hbound_1`(`hbound_s_1[dot]`): 이동 속도 감소(유닛마다 곱함, PRTS 「중첩」), 1초마다 `atk_scale` 마법 대미지(첫 틱은 아래 「이 모드의 첫 틱」), 출처 없음. 충전 수는 표대로 일반 1, 정예 2.
- S2 `skchr_hbound_2`(`hbound_s_2[buff]`): `atk_scale` 같은 주기. 0.1초마다 무게 `value` 이상을 확인해(PRTS 3프레임) 이상이면 `hbound_s_2[heavy_damage]`: 이동 속도 감소와 1초마다 `heavy_atk_scale` 마법 대미지. 무게가 내려가면 풀린다.
- 이 모드의 첫 틱(2.8.01 버프 템플릿, 규정 표와 같은 판): `hbound_s_1[dot]`·`hbound_s_2[buff]`·`[heavy_damage]`는 `FilterGameMode`(AUTOCHESS)로 갈려 이 모드에서는 자기 트리거가 아무것도 안 하고, 시작 때 `AssignRandomValueToBB`가 `first_trigger_interval`을 전투 난수의 `Range(hbound_autochess_delay_min, _max)`(`EnsureBlackboardDefaultValue`가 있던 값 위에 0·1을 씀)로 정한 뒤 파생 `[autochess]` 버프(`[dot][autochess]`·`[heavy_damage][autochess]`)가 그 피해를 1초마다 준다. 파생 버프는 부모의 블랙보드를 받고 `Buff.Reset`이 `first_trigger_interval`을 첫 타이머로 쓴다(공식 클라에서 확인, 노드는 `IBattleRandom.Range(FP, FP)`). 그래서 적이 들어올 때마다(무게 대미지는 다시 붙을 때마다) 첫 틱이 새로 뽑은 0~1초 뒤다 — 템플릿의 0.9초가 아니다. 버프 타이머는 프레임마다 돌아 틱은 그 시각 이후 첫 엔진 걸음(1/30초)에 친다(전에는 키트의 0.1초 걸음이라 최대 3프레임 늦었다). 드나듦(10프레임)·무게 확인(3프레임)은 저마다의 걸음 그대로. 재발 방지: `test/content/op_hbound.test.js` 「the first tick in this mode」
- 재능 `hbound_t_1`: 범위 안 지상 적의 물리·마법 명중률 × (1 + `hitrate`), 무게 `value` 이상이면 `heavy_hitrate`, 0.1초마다 다시 본다. 값은 던질 때 고정. 적마다 하나, 여러 홈바운드면 배율이 가장 높은 쪽(PRTS). 공격 하나에 한 번 굴린다(PRTS 명중률, `standin-acsupo.js`의 재능과 같음).
- ALC-X: 연금 유닛이 전장에 있으면(날아가는 중 포함) SP 자연 회복 +0.1/초. 출처를 가리지 않으므로(PRTS) 쏜즈 더 로드스타·틴맨의 유닛도 센다.
- 한국어 이름·문구는 KR 표에 없어 손 번역(`public/i18n/ko/manual.json`, `docs/I18N.md` 「CN-only texts in Korean」). KR 출시 때 바꾼다.

### 안드레아나 `char_218_cuttle` (T2, 신궁)
- 재능 `cuttle_t_1`(`_deckBuffs`, `filterTag` `abyssal`, `disableOverride`): 모든 플레이어의 어비설 헌터(자신 포함)에게 전투 내내 공격 속도 +N(rules/sim.md 「키트의 범위 오라」의 편성 버프; 2026-12-26 전에는 자기 플레이어만). 배치 여부를 보지 않고, 둘이면 더해진다.
- S1 `skcom_atk_up[3]`: 공격력 +N%.
- S2 `skchr_cuttle_2`(`_switchToState` 1): 시작 클립 `Skill2_Begin` 동안 공격 없음(시전이 휘두름을 끊음, 스킬과 지속 시간은 클립 뒤부터 — 엔진, `sim.md` 「스킬 시작 클립」, 2026-11-11), 공격력 +N%, 모드 S2 선택기가 HP 비율 0.5 이상만 고른다(`_filterMinHp`·`_minHpRatio`). 그런 적이 없으면 쏘지 않는다. 맞은 적은 `attack@duration`초 이동 속도 감소(적마다 하나).
- DEA-X `cuttle_e_trait`: 거리 `min_dist`~`max_dist`에서 피해 × 최대 1 + `damage_scale`, 선형. 표 값이 4.5이고 PRTS 비고는 「4칸 이상」이라 다르지만 표대로 한다.

### 표 전 기물의 만드는 차례
`add_operator.py --id …`로 추출하고 키트를 쓴 뒤, `add_operator.py --finish --id …`가 키트를 읽는 재생성을 의존 순서대로 돌리고(`FINISH_ORDER`) 오퍼레이터마다 클립 키·소재 목록·공격 클립이 들어왔는지, 다른 오퍼레이터의 행이 움직였는지 알린다. 키트가 없거나 목록에 없으면 시작하지 않는다.
`anim_keys.py`는 이제 기물 데이터의 오퍼레이터를 모두 읽는다(2026-11-06). 전에는 소재 목록에 있는 오퍼레이터만 읽어, 키트 등록 전에 돌리면 행이 빠지고 클립 역할이 이름 규칙으로 남았다(바이슨·쥐·타락사쿰·우요우가 그랬고 src ffe4bcd3b에서 바로잡음: 바이슨 S1은 공격 클립, 타락사쿰·우요우의 사망·대기 클립). 타락사쿰의 이착륙 클립은 `S<k>_FlyStart`·`S<k>_FlyEnd` 모드에서 온다(`tools/assets/anim-keys.mjs`, `<stem>Loop` 옆의 `<stem>Start`·`<stem>End`).

## 새 시즌 디아만테·리프레사·체르니·아오스타 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 특성, 첫 모듈을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(라이타니엔·시라쿠사)는 표 뒤. 키트 `ops/op-kaitou.js`·`op-liesel.js`·`op-pianst.js`·`op-aosta.js`, 시험 `test/content/op_*.test.js`.

### 디아만테 `char_499_kaitou` (T2, 프라이멀 캐스터)
- 재능 `kaitou_t_1[check_ep]`: 범위 안 적 하나라도 쇠약 손상(凋亡损伤) 폭발 중이면 공격력 +N%, 여럿이어도 하나(`AuraAbility`, `ignoreTargetFree`라 선택 불가 적도 센다).
- S1 `skchr_kaitou_1`: 공격력 +N%, 모드 S1. 맞을 때마다 그 피해의 `attack@ep_damage_ratio`만큼 쇠약 손상 게이지(`ep_damage_based_on_damage_value`), 폭발 중이면 공격력의 `attack@extra_ep_damage_scale`만큼 원소 대미지(`kaitou_s_1[ep_damage]`, 스킬이 켜진 동안만).
- S2 `skchr_kaitou_2`: 공격 속도 +N, 모드 S2 대상 2명(`_maxNum` 2), 같은 추가 원소 대미지. 게이지는 쌓지 않는다.
- 폭발 판정은 그 타격 **전** 상태다. 공식 클라에서 확인: `Projectile.ActionController.OnHitTarget`이 `_activeBuffs`를 먼저 붙이고 피해 행동을 뒤에 돌린다. 그래서 게이지를 채워 막 폭발시킨 타격에는 추가 대미지가 없고 다음 타격부터 붙는다. 님프 S1 「디얄 일격」(`chess_char_5_22`, 지금 시즌에도 있음)도 같은 꼴이라 같이 고쳤다(2026-11-11, 프리팹 `Modes/S1/Body/Attack`의 `_activeBuffs` `nymph_s_1[ep_damage]`, 같은 ON_BUFF_START 템플릿; 전에는 게이지를 채운 뒤 폭발을 봤다).
- PRI-X: 원소 폭발 중인 적에게 주는 모든 피해 × `damage_scale`(특성 bb, `kaitou_e_002_tr[dmg_up]`).

### 리프레사 `char_4031_liesel` (T2, 스플래시 캐스터)
- 재능 `liesel_t`: 스플래시 안 적이 `min_target_cnt`(3) 이상인 공격의 피해 × `damage_scale`. 지속 피해는 안 받는다(수정자 키 `dot`).
- S1 `skchr_liesel_1`(다음 공격 대체, 충전은 표대로 일반 1·정예 2): `atk_scale`, 스플래시 반경 1.7(PRTS).
- S2 `skchr_liesel_2`: 클립의 OnAttack 프레임에 세 발(`_additionalTimes` 2, `_triggerDelta` 0). 발마다 주 대상을 새로 고르고, 고른 적은 1.5초 동안 그 리프레사의 주 대상이 못 된다(`liesel_s_2[exclude]`). 적이 셋보다 적으면 그만큼 적게 쏜다(`_allowNoTarget`). 공식 클라에서 확인: 선택기 `_filterBuffSource`가 시전자 자신이 건 버프만 보므로 잠금은 리프레사마다 따로다. PRTS 문구는 「어느 리프레사든」이지만 클라대로 한다.
- 착탄: 발사 1.2·1.6·2.0초 뒤(PRTS, 프리팹 `_delayToStart` 1.1·1.5·1.9), 대상을 따라간 자리, 반경 1.7. 그 전에 리프레사가 쓰러지면 없다(`CheckUnitAlive`). 피해는 착탄 때 공격력의 `atk_scale`(PRTS: 캐시 안 씀), 맞은 적이 3 이상이면 × `damage_scale`(수정자 키 `damage_up`, 아니면 `ignore_damage_up`).
- 맞은 적마다 `liesel_s_2[dot]`: 1초마다 발사 때 공격력의 `atk_scale` 마법 대미지, 출처 없음, 재능 배율 없음(PRTS), 시간 연장 + 값 갱신(`EXTEND`, `takeSnapshotWhenExtend`), 리프레사마다 하나(`independentCharacterSource`).
- SPC-Y 1단계: 재능 변경은 2단계부터라 기물에서는 스탯만.

### 체르니 `char_4047_pianst` (T3, 중장 분과 驭法铁卫, 사전에 한국어 이름 없음)
- 특성: 스킬이 켜진 동안 공격이 마법(모드 S1·S2 `_damageType` 2).
- 재능 `pianst_t_1`: 마법 저항 +N, 공격 종류 NORMAL·SPLASH의 마법 피해를 받으면 그 출처에게 그녀 공격력의 `atk_scale` 마법 대미지(PRTS 「普通/溅射」만).
- S1 `skchr_pianst_1`: 공격력 +N%, 마법 저항 ×(1 + N).
- S2 `skchr_pianst_2`: 최대 HP +N%, 도발 +1. NORMAL·SPLASH 공격을 받으면 피해 종류와 상관없이 공격력 +N% 한 겹, `max_stack_cnt`까지, 재능 뒤에(PRTS). 프리팹 값은 20이지만 표와 문구대로 10으로 한다.
- 최종 공격: `interval`(18.6)초에 모드 `Empty`(공격 안 함), 그때 행동할 수 있으면 `_preDelay` 0.5초 뒤 공격력의 `atk_scale` 마법 대미지를 `x-1` 안 모두에게(공중 포함, PRTS). 스턴에 걸려 있거나 그사이 걸리면 없다(`_checkCanUseAblityFlag`).
- 최종 공격의 이펙트·클립 시점은 `fx.md` 「W·클로저·브리지드·크리스틴·체르니·리프레사 키트 순간 이펙트」, `render.md` 「선발 클립 판정」.
- `skill_cast.py`가 이 스킬의 나중 능력을 시전 능력으로 읽어 시작에 1.7초 멈췄다: 빼냄(2026-11-11부터 손 목록 대신 일반 규칙 — `sim.md` 「즉발 스킬의 시전」의 `_extraAbilities`, 같은 꼴 9개도 같이). 클립은 `anim-keys.mjs`가 `FinalAttack`을 끝 클립으로 읽는다.
- AST-X 1단계(`common_damage_on_*`, 수정자 키 `artsprotector_e_002_tr`): 스킬이 켜진 동안 그녀의 공격과 받는 적 피해마다 상대에게 공격력의 `atk_scale` 마법 대미지.

### 아오스타 `char_346_aosta` (T2, 산탄사수)
- 특성은 분과 공통(`professions.js` `reaperrange`). 값은 표의 1.5, RPR-X 1.6.
- 재능 `aosta_t_1`: 공격이 맞힌 적 모두에게 걸린다. 적마다 하나(`EXTEND`). 새로 맞으면 시간과 값(그때 공격력)이 새로워진다(`takeSnapshotWhenExtend`). 1초마다 그때 저지되어 있지 않으면 `atk_scale` 마법 대미지(`CheckBlocked`, 출처 있음, PRTS 지속 마법 피해). 저지된 적도 걸려 있고 풀리면 그때부터 받는다. 특성 배율은 안 받는다.
- S1 `skcom_quickattack[3]`: 공격력 +N%, 공격 속도 +N.
- S2 `skchr_aosta_2`: 공격 간격 ×(1 + `base_attack_time`)(버프 MULTIPLIER, PRTS +50%), 공격력 +N%, 맞은 적 모두 `attack@frozen_duration`초 속박(`aosta_s_2[unmovable]`), 재능 배율 × `talent_scale`(`_applyTalentScale`).

## 새 시즌 미틈·로베르타·클릭·퀘르쿠스 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 특성, 첫 모듈과 소환물 둘을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(예견·아케인·조력·고수)는 표 뒤. 키트 `ops/op-mitm.js`·`op-robrta.js`·`op-cammou.js`·`op-quercu.js`, 시험 `test/content/op_*.test.js`. `next` 소환물은 `data/seasons/next/tokens.json`에 생기고 `test/helpers/nextSeason.js`가 그 표로 세운다.

### 미틈 `char_4147_mitm` (T2, 전술가) · 체리 3호 `token_10037_mitm_trshrb`
- 특성: 미틈의 피해는 자기 소환물이 저지한 적에게 공격력 × `atk_scale`(`mitm_tr_1` ON_CALCULATE_DAMAGE, 방어 앞). 공식 클라에서 확인: `CheckBlocked._checkBlockedBySourceToken`은 저지자가 그 주인의 소환물인지 보므로 잔해가 저지한 적도 든다.
- 체리 3호: 전차 형태는 저지 `block_cnt`, 치료 불가. 쓰러지거나 철수하면 전술 포인트 형태로 `interval`초(1정예 17, 2정예 15, 소환물 재능)를 기다리고, 복귀 능력 `trshrb_switch`의 클립 `ReBorn` 1초(`_preDelay`, 공식 클라에서 확인) 뒤 체력을 채워 그 칸에 돌아온다. 배치도 같은 능력을 거친다(공식 클라에서 확인: 루트 `_category` 2, 모드 0이 `Reborn`, `Passive`의 `trshrb_state_1`이 `ability_name` `trshrb_switch`를 배치 때 바로 시전): 처음 1초 동안 저지 없음, 표적이 안 됨, 공격 안 함이고, S1·S2도 이 동안의 전차를 건너뛴다(`CheckUnitCurrentMode` 1). 다음 프레임에 x-5의 빈 근접 칸 하나에 잔해가 선다(`SpawnTrash`, 선택기 `_alwaysRandomInTheEnd`). 잔해: 공격력·방어력 −100%, 최대 HP −50%, 저지 1, 공격 안 함, 떠나면 끝(`trshrb_t_1[trash_born]`). 미틈이 떠나면 함께 떠난다(`die_to_kill_token`).
- S1 `skchr_mitm_1`: 시작에 코스트 +`cost`. 타격 시점에 전차가 있으면 x-5의 지상 적에게 미틈 공격력 × `aoe_damage_scale` 물리(`mitm_s_1` AOEDamage `targetMotion` WALK_ONLY, 특성 곱함), 그 뒤 철수: 잔해는 피해 뒤(PRTS). 전차가 없으면 코스트만.
- S2 `skchr_mitm_2`: 공격력 +`atk`, `mitm_s_2[cost].interval`초마다 코스트 1(모두 `display`). 시작에 선 전차만 공격을 멈추고 저지 2·방어력 +`def`, 끝나면 철수(`mitm_s_2[to_token]`). 스킬 중에 돌아온 전차는 보통 전차다. 표의 `mitm_s_2[to_token].hp`는 프리팹 속성에 없어 쓰지 않는다.
- TAC-Y: 소환물이 저지한 적은 저지 동안 조롱 +`taunt_level`(비질 TAC-Y와 같은 방식). 1단계라 잔해 체력 변화·`mitm_e_002_[sp]`는 없다.

### 로베르타 `char_484_robrta` (T3, 기능공) · 전자동 스타일러 `token_10018_robrta_mach`
- 재능: 배치 때 보유 수를 `cnt`로 **맞춘다**. 공식 클라에서 확인: `charge_token[refresh]`의 `_refreshRemainingCnt`면 `Deck.TokenCard.Recharge`가 더하지 않고 cnt로 놓는다(상한 안에서). CRA-X는 상한 +1, 비용 −2(소환물 표). CRA-X의 `trigger_charge_token`(모듈의 TRAIT 부분 `robrta_equip_1_*_p1`)은 특성 능력이 붙을 때마다 +`cnt`: 배치 전 카드에서 한 번(`_attachPassiveBuffsOnDummy`), 그리고 배치마다 맞추기 **뒤**. 공식 클라에서 확인(2026-11-11): `Ability.DoAttach`는 주인이 더미이고 그 플래그가 꺼졌을 때만 패시브 버프를 건너뛰고, `Character.OnBorn`은 `Entity.OnBorn` → `BuffContainer.OnOwnerBorn`(재능 `charge_token[refresh]`, ON_OWNER_BORN)을 먼저 돌린 뒤 `m_traitAbility`를 붙인다. 그래서 CRA-X면 배치마다 보유 cnt + 1(= 상한). 놓인 기계는 전투 시작에 무료로 서고, 떠난 기계는 재배치 시간 뒤 보유 1·비용을 내고 제자리로(`deviceReturn`, 스테인리스와 같음).
- 기계: 공격 안 함, 치료 불가·무적, 지정 안 됨. 배치마다 `duration`초 뒤 떠난다(`robrta_mach_withdraw`). 바라보는 칸의 근접 칸 유닛(오퍼레이터·소환물, 장치 아님 — `professionMask`·PRTS)에게 방어력 +`def`(한 기계 것만: 다른 기계가 뒤를 잇는다), 실드 횟수는 **기계의 것**이라 다음 유닛은 남은 만큼만 받는다(PRTS). 횟수는 재능 문구의 것(표 칸 없음, 프리팹 `Talents/1`·`1+`). 두 기계가 한 유닛을 보면 실드는 둘 다 붙고 먼저 붙은 것부터 쓴다: 프리팹의 두 버프(`robrta_mach_t`·`robrta_mach_t[def]`)가 `disableOverride` 0·`overrideType` 0이라 같은 키 버프를 줄 세우고 끝나지 않은 첫 것만 켠다(`Buff.OverrideGroup._DoUpdateInternal`, 공식 클라에서 확인) — 엔진의 「먼저 생긴 횟수 실드부터」(`absorbShields`)와 같다.
- S1 공격력·방어력. S2 공격 안 함, 저지 +`block_cnt`, 방어력 +`def`, 끝날 때 보유 +1(`trigger_charge_token`).
- 봇은 캐서린 장치처럼 오퍼레이터를 향해 놓는다(`bot.js FRONT_SUPPORT_TOKENS`).

### 클릭 `char_328_cammou` (T1, 메카 캐스터)
- 재능: 공격 속도 +N, 드론은 그의 간격으로 친다. 특성 드론 경사 상한은 FUN-Y에서 120%(특성 bb).
- S1 공격력만(모드 S1은 그림만 다름). S2: 범위 3-3, 공격력 +N. 드론은 그의 대상을 잠가 범위 밖이어도 그 적이 죽거나 스킬이 끝날 때까지 친다. 그동안 붙은 드론 추가 피해는 꺼진다. 자기 공격과 드론 타격이 각각 `attack@prob`로 `attack@stun`초 기절(`cammou_s_2`가 두 능력에 있음). 그의 상태 이상으로 멈추지 않는다(PRTS). 공식 클라에서 확인(2026-11-12, `FunnelRemoteAttack`의 `_funnelAction` → 투사체 `projectile_chr_cammou_funnel_s2`의 `FunnelHitbehaviour`): 드론은 그의 공격이 나갈 때(`DoCastOnTargets`) 그 공격의 대상에게, 나가 있는 드론이 없을 때만 풀린다. 그 적이 죽거나 대상 조건(`_targetOptions`)에서 벗어나거나 그가 쓰러지면 드론이 멈추고, 다음 드론은 그의 다음 공격을 기다린다(전에는 곧바로 그의 첫 대상에게 다시 붙었다). 그가 공격할 수 없을 때(`canUseAtkOrCbt` 거짓: 기절류·缴械) 그 공격의 쿨이 준비되면 나가 있지 않은 드론이 자기 선택기의 첫 대상에게 곧바로 나간다(2026-12-04 공식 클라에서 확인, `FunnelRemoteAttack.OnTick` → `_funnelAction`의 `CastDirectly`; 프리팹에 `_alwaysUseFunnelSelector` 없음) — 여러 드론 판(`MultiFunnelRemoteAttack`)과 달리 복귀 대기가 없다(`m_hasFireFunnel`은 드론이 돌아올 때 그의 사건으로 꺼짐, `_RecycleFunnel`). 재발 방지: `test/content/op_cammou.test.js` 「while she cannot attack」. 타격은 드론 자신의 타이머로: 붙자마자 한 번(`_waitFirstPeriod` 0), 그 뒤 그의 공격 간격(`Entity.attackTime`)마다, 그 간격이 바뀌면 남은 시간 × 새 간격 ÷ 옛 간격(`RangedAttack.OnAttackTimeChanged` → `PeriodicTimer.ResetButKeepProgress`, 일반 공격 쿨다운과 같음 — sim.md 「일반 공격 타이밍」; 전에는 타격 때 정한 대기 그대로). 타격마다 특성 경사(`CammouTrait.SetFunnelAtkScale`: 대상이 바뀌면 처음 값, 같으면 한 단계씩 상한까지).

### 퀘르쿠스 `char_492_quercu` (T1, 비호자)
- 특성: 스킬 중 공격은 범위에서 HP 비율이 가장 낮은 아군 치료(공격력 × `heal_scale`, BLS-X 1.0, 모드 S1·S2 `_postFilter` 3).
- 재능: 범위 안 아군(자신 포함) HP 비율 ≥ `hp_ratio`이면 공통 가호 `damage_resistance`(가장 센 값), 0.1초마다 검사(`damage_resistance_GE[aura]`, PRTS).
- S1 공격력 +N, 끝 없음(`lifeTimeType` 2, 자동 전투는 안 끔). S2 공격 속도 +N, 치료마다 대상 SP +`sp`(`demkni_t_2`).

## 새 시즌 팽 더 파이어 샤픈드·폰사이러스·프로스트리프·바르카리스 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 첫 모듈을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(카시미어·고수·신속·불굴)는 표 뒤. 키트 `ops/op-fang2.js`·`op-buildr.js`·`op-frostl.js`·`op-varkis.js`, 시험 `test/content/op_*.test.js`(두 형태·두 스킬, 실제 대전 경로). 묶음의 물음이던 「코스트 스킬」은 다른 기물과 같다: 이 모드에도 재배치 비용이 있어 `battle.addDp`로 그대로 준다.

### 팽 더 파이어 샤픈드 `char_1036_fang2` (T3, 차저)
- 특성: 처치 때 코스트 +`cost`(일반 1, 돈틀리스 CHG-X 2). 분기 공통(`installCharger`).
- 재능 가벼운 무장·특성의 철수 환급: 효과 없음. 첫 배치는 전투에서 공짜이고(`fang2_t_1`의 값은 첫 배치 비용뿐), 환급과 「다음 오퍼레이터 비용 −1」은 철수(`WITHDRAW`)에서만 나는데 이 모드에는 수동 철수가 없고 그의 맹약에 철수시키는 효과도 없다. 텍사스·그라벨과 같은 판단.
- S1 적을 뚫는 창 `skchr_fang2_1`(충전 1 / 2회): 다음 공격이 `atk_scale`로 두 번 친다. 공식 클라에서 확인: `MultiMeleeAttack`, `_additionalTimes` 1, `_triggerDelta` 0.25(`_waitAttackEventForAllAttacks` 없음 — 클립 `Skill_1`의 둘째 프레임 0.5가 아니라 첫 타격 0.25초 뒤). 대상이 살아 있고 그가 움직일 수 있을 때만. 이 공격의 처치는 특성과 별도로 `cost`를 더 준다(`fang2_s_1` ON_TARGET_KILLED). PRTS 비고대로 머리 위 숫자는 없다.
- S2 전선 사수 `skchr_fang2_2`(패시브, `ON_DEPLOY`): 배치마다 처음부터 `duration`(14 / 18초) 동안 공격력·방어력·저지 수 증가, 저지한 적 모두 공격. 끝나면 다음 배치까지 없다. PRTS 「배치 보호 무효」는 이 시뮬에 배치 보호가 없어 할 일이 없다.

### 폰사이러스 `char_488_buildr` (T3, 파이오니어)
- 재능 철거팀 수칙(`buildr_t_1`): 배치 `interval`초 뒤 한 번, 떠날 때까지 최대 HP ×(1 + `max_hp`). 【이동】도 배치라 기다림과 보너스가 처음으로 돌아간다(공식 이동 = 철수 + 배치, 다른 키트와 같음).
- S1 돌격 지령 γ: 코스트 `cost`, 텍사스와 같은 무대상 AUTO(`SP_FULL`).
- S2 공사자의 소원 `skchr_buildr_2`: 공식 클라에서 확인: `ActiveOneOfBuffAbility`가 시전 횟수로 묶음을 고른다. 첫 시전: 코스트 `cost`, 공격력·방어력, `duration`초. 둘째부터: 같은 값에 끝이 없고(`buildr_s_2[b].duration` −1) `buildr_s_2[b].interval`초마다 코스트 `buildr_s_2[b].cost`; 시전 코스트도 다시 준다(`buildr_s_2[c]`). 횟수는 배치마다 새로 센다(PRTS 비고). 쏜즈 S3·헤드브레이커 이격 S2와 같은 꼴(`kind: 'toggle'` + `onTick`).
- 모듈 SOL-X: 저지 중 공격력·방어력 ×(1 + 특성 `atk`·`def`)(`buildr_trait[e_002]` ON_OWNER_BLOCKEE_CHANGED).

### 프로스트리프 `char_193_frostl` (T1, 로드)
- 특성: 분기 공통(근접 범위 밖이면 ×`atk_scale`). 재능 엄호 공격은 2정예(정예 형태)만: 공격 간격 +`base_attack_time`, 재능 범위(3-1)가 기본 범위(3-12)를 대신한다(`_overrideDefaultRangeId`, PRTS 비고). 공식 클라에서 확인: 모드마다 범위를 정할 때 스킬 범위가 없으면 이 재능의 범위를 쓴다(`Character.GetModeRangeId`). 규정 표(2026-11-08)에는 기물의 범위가 따로 없어 기록의 범위는 캐릭터 표의 3-12 그대로 두고, 재능에 `attackRange` 표시를 단다: 추출기가 캐릭터 팩 `Talents/<prefabKey>`의 `_overrideDefaultRangeId`를 읽어(`tools/local-extract/char_modes.py` `rangeTalents`) `tools/build-data.mjs`가 범위가 있는 그 재능에 붙인다. 정비 화면 카드·판의 범위·배치 미리보기·AI 배치(`shared/loadoutRecord.js attackRangeGrid`)가 전투 유닛과 같은 3-1을 보인다(전투는 키트의 `unit.rangeGrid`). 두 시즌 기물 전부(EN·CN 팩)에서 이 표시가 켜진 재능은 셋이고, 표의 재능에 범위가 있는 것은 프로스트리프뿐이다(프틸롭시스 `Talents/2`·이그제큐터 `Talents/1`은 표에 범위 있는 재능이 없어 아무것도 바뀌지 않음; 프틸롭시스 모듈 RIN-X의 범위는 `rangeUp`이 이미 그림). 재발 방지: `test/content/op_frostl.test.js`.
- 모듈 LOR-X: 계산되는 피해마다 그 앞에 공격력 × `atk_scale_m` 법술 추가 피해(`frostl_e_002_tr`, PRTS 「예계산 추가 피해」; 위 「부가 대미지 되먹임」의 로드 모듈). 한기는 모듈 2단계부터라 이 시즌 기물(1단계)에 없다.
- S1 서리창 `skchr_frostl_1`: 다음 공격이 사거리와 상관없이 `atk_scale`, 특성의 ×0.8 없음(PRTS 비고), `duration`초 이동 속도 ×(1 + `move_speed`). 공식 클라에서 확인: 스킬 능력이 `RangedAttack`이라 저지 중인 적에게도 투사체로 날아간다.
- S2 빙결창 `skchr_frostl_2`: 공격 속도 +`attack_speed`, 타격마다 `debuff`초 이동 속도 감소(`frostl_s_2[slow]`), 확률 `prob`로 `debuff`초 속박(`frostl_s_2[frozen]`, `UNMOVABLE`). 근접·원거리 공격 모두(`_targetFamilyMask` 3), ×0.8은 그대로. 모드가 바뀔 때 진행 중이던 휘두름은 끊기지 않아(`sim.md` 「모드가 바뀌면」, 그의 `det` 0) 시전 직후 두 번 치는 일이 있다.

### 바르카리스 `char_4166_varkis` (T1, 센추리온)
- 특성: 분기 공통(저지한 적 모두 공격). 모듈 귀갓길 CEN-Y: HP 비율이 `hp_ratio` 초과면 받는 물리 피해 ×(1 − `damage_resistance`)(`varkis_e_002_trait` ON_TAKE_DAMAGE).
- 재능 영세불망(`varkis_t1[minos_atk_up]`): 그가 서 있는 동안 미노스 오퍼레이터(그 자신 포함, 소환물 제외)의 모든 피해가, 대상의 HP 비율이 자기 이하일 때 공격력 × `talent_atk_scale`(방어 앞, 피해마다 그 순간 비율, PRTS 비고). 여럿이면 곱하지 않고 먼저 배치한 바르카리스의 값 하나이고, 값이 더 높아도 나중 것은 꺼져 있다가 먼저 것이 떠나면 켜진다: 같은 키 버프는 덮어쓰기 그룹 DEFAULT의 큐에서 끝나지 않은 첫 버프만 켜지고(`Buff.OverrideGroup._DoUpdateInternal`), 이 버프는 `priority` −1에 `priorityBBKeys`와 속성 수정이 없어 우선순위가 같으므로 `instanceUid`가 작은 것, 곧 먼저 붙은 버프가 앞선다(`Buff._CalculatePriority`·`Buff.CompareTo`, 공식 클라에서 확인). 어느 오라가 먼저 붙는지도 공식 클라에서 확인(2026-11-12, `GlobalAuraAbility`): 재능은 `Character.OnInit`에서 붙어 `DoAttach`가 이미 선 유닛 모두에게 버프를 주고, 그 뒤 `ON_UNIT_BORN`(`Unit.OnBorn`이 유닛을 등록한 다음 냄)을 들어 새로 선 유닛에게 곧바로 준다. 듣는 쪽은 더한 차례로 불리므로(`EventPool`의 콜백 모음 `HashSet`, 지운 칸이 없을 때) 먼저 배치한 바르카리스의 버프가 모든 대상에 먼저 붙는다 — 이미 선 기물, 둘이 다 선 뒤 배치한 기물, 나중 바르카리스 자신(자기 오라는 붙을 때 아직 등록되지 않은 자신을 못 본다). 키트 그대로. 공식은 전투 중 떠난 유닛이 비운 콜백 칸을 나중 것이 다시 쓰면 그 뒤 선 유닛에게는 차례가 뒤집힐 수 있는데, 이 모드는 기물이 전투 시작에 다 서므로 따르지 않는다.
- S1 급류 `skchr_varkis_1`: 다음 공격이 저지한 대상마다 `atk_scale`로 세 번. 공식 클라에서 확인: `_additionalTimes` 2, `_waitAttackEventForAllAttacks`라 간격은 클립 `Skill`의 공격 프레임(0.467·0.5·0.533).
- S2 동포의 의지 `skchr_varkis_2`(`_switchToState` 1, `_beginAnim` `Skill_2_Begin` 0.333초): 시전이 휘두름을 끊고 시작 클립 동안 공격하지 않으며 스킬과 지속 시간은 그 뒤부터(엔진, `sim.md` 「스킬 시작 클립」). 공격 배율 `attack@s2_atk_scale`, 공격마다 한 번 자신 최대 HP의 `attack@hp_ratio` 치료(ON_SPELL_ON, PRTS 「반드시 치료」).
- 보호막: S2 중 자신에게 들어온 치료의 넘친 양(생명 복원 제외)이 보호막으로(`varkis_s2[shield]` `HEAL_CAN_GENERAL_SHIELD`, `ON_ES_OVER_ZERO`), 상한 최대 HP × `max_hp_ratio`. 다른 보호막 뒤에 소모(우선순위 −1000, PRTS 비고, 버프 `prio`). 스킬이 끝나도 남고 스킬 밖에서 1초마다 `dynamic_dec_per_sec`씩 준다.

## 새 시즌 그레이스롯·아스트젠·그레이 더 라이트닝베어러·키치세이 (2026-11-07, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 첫 모듈을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(정밀·기민·조력)는 표 뒤. 키트 `ops/op-swllow.js`·`op-halo.js`·`op-greyy2.js`·`op-kichi.js`, 시험 `test/content/op_*.test.js`(두 형태·두 스킬, 실제 대전 경로).

### 그레이스롯 `char_367_swllow` (T1, 명사수)
- 재능 순풍: 공격 속도 +`attack_speed`. 정예에서 피해 하나마다 따로 확률 `prob`로 공격력 ×`atk_scale`(`critical_atkscale`, 방어 앞). 어느 피해든 된다(PRTS 비고). 일반 형태는 `prob` 0.
- S1 날개깃(충전 `ct`): 다음 공격 2연사, 한 발마다 `atk_scale`. S2 역류: 공격력, 공격마다 3연사. 공식은 화살이 따로 날아가지만(`_additionalTimes`, S1 간격 0.05초) 여기서는 한 도착에 몰린다. 엑시아 S1·S2와 같은 처리.
- 모듈 MAR-Y(`swllow_equip_1_1_p1`, 재능 10): 범위 안에 지상 적이 있으면 공격 속도 +`attack_speed`. 선택기가 지상 + `ignoreTargetFree`라 은신 적도 센다. 적이 여럿이어도 한 번(파생 버프 하나).

### 아스트젠 `char_135_halo` (T2, 체인 캐스터)
- 특성: 분기 공통. 일반 형태 3명·감쇠 15%, 정예 CHA-Y 4명·감쇠 없음(`attack@chain.atk_scale`, 문구의 명수).
- 재능 연구 열정(`halo_t_1`): 배치 뒤 `interval`초마다 공격 속도 +`attack_speed`, 최대 `max_stack_cnt`번. 첫 중첩은 `interval`초 뒤, 새 배치면 처음부터. 다 차면 버프 `halo_t_1[effect]`.
- S1 양단 유도(충전 `ct`): 다음 공격 `atk_scale`, `max_target`명, 대상마다 사슬 `chain.max_target`명. 투사체가 대상마다 하나라 두 사슬이 같은 적을 칠 수 있다. 감쇠는 특성 것(CHA-Y의 `skill@chain.atk_scale` 1).
- S2 별무리 집결(범위 3-3): 공격력, `attack@max_target`명, 대상마다 특성의 사슬.

### 그레이 더 라이트닝베어러 `char_1027_greyy2` (T2, 투척수)
- 특성: 분기 공통 + 여진. 공식 클라에서 확인: `projectile_chr_greyy2`의 둘째·셋째 타격은 둘 다 투사체가 멈출 때(도착 0.15초 뒤) 난다. 그래서 BOM-X의 여진 둘은 같은 순간이다(`shockTogether`, 로즈몬티스의 0.15초 간격과 다름). 셋째 타격은 `enable_third_attack`일 때만.
- 재능 빛의 사슬(`greey2_t_1`): 일반 공격만. 첫 피해와 여진을 맞은 적마다 따로 굴려(PRTS 비고) 확률 `attack@prob`로 `attack@sluggish`초 정지.
- S1 신속 공격 γ: 공격력·공격 속도.
- S2 햇살의 지표(충전 `ct`): 스킬 클립의 타격 프레임에 범위 안 지상 적에게 구체를 쏜다(속도 8, 도착까지 대상을 따라감). 그때 대상이 없으면 SP를 돌려준다(`_recoverSpIfNoTarget`). 도착하면 그 자리에서 `projectile_delay_time`초 동안 바로 한 번, 그 뒤 `interval`초마다(`SelectorHitBehaviour`, `_waitFirstPeriod` 꺼짐) 반경 1칸(PRTS)의 지상 적에게 지금 공격력 × `atk_scale` 법술 피해, 확률 `prob`로 `sluggish`초 정지. 8초면 6번, 10초면 7번이다. 오퍼레이터가 나가도 끝까지 남는다(PRTS 비고). 화면은 사건 `zone`으로 쏠 때 대상 자리로 공식 구체를 날리고(`fxgame.js zoneFx`, 홈바운드와 같은 길), 판정은 대상을 따라간 도착 자리라 대상이 움직이면 조금 어긋날 수 있다.
- 모듈 BOM-X의 「정지 중인 적에게 주는 피해 증가」는 2단계부터라 이 기물(1단계)에는 없다.

### 키치세이 `char_4203_kichi` (T3, 산탄사수)
- 특성: 분기 공통(범위 안 적 모두, 앞줄 칸 `atk_scale`, RPR-X 1.6).
- 재능 행운 연타!(`kichi_t`): 처치한 적의 ID가 새로우면 중첩 +1, 최대 `max_stack_cnt`. 자신의 모든 피해 × (1 + `damage_scale` × 중첩)(`DamageScale` `_isStackable`). 퇴각하면 기록을 지운다(PRTS 비고).
- S1 어서 오세요!: 공격 간격 +`base_attack_time`초. 공격이 끝날 때마다 공격력 +`atk` 중첩, 최대 `max_stack_cnt`. 스킬이 끝나면 모두 사라진다(`_decCntIfStack` 꺼짐).
- S2 운수대통!: 공격력, 공격 간격 +`base_attack_time`초. 한 공격에 맞은 적 모두에게 같은 상태를 걸고, 공격이 끝나면 다음으로 바뀐다: 정지 → 속박(`attack@unmoveable`) → 기절. 시전마다 정지부터(PRTS 비고, `kichi_skchr_02[listener]`의 플래그).

## 새 시즌 아스테시아·콘트레일·에단 (2026-11-07, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 첫 모듈(콘트레일은 모듈 없음)을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(기적·아케인·기습)는 표 뒤. 키트 `ops/op-astesi.js`·`op-ctrail.js`·`op-ethan.js`, 시험 `test/content/op_*.test.js`(두 형태·두 스킬, 실제 대전 경로). 묶음의 물음이던 「S1이 패시브인 특수 직군」은 둘이 다르다: 콘트레일 S1은 배치마다 켜지는 기간제, 에단 S1은 기간 없이 배치 내내 도는 패시브다.

### 아스테시아 `char_274_astesi` (T2, 아츠 파이터)
- 재능 거친 하늘의 몸짓(`astesi_t_1`): 배치 뒤 `interval`초마다 공격 속도 +`attack_speed`, 최대 `max_stack_cnt`번. 첫 중첩은 `interval`초 뒤, 새 배치면 처음부터. 간격은 표의 20초다. 프리팹의 30은 블랙보드 `interval`이 없을 때의 기본값이다(공식 클라에서 확인). 템플릿의 둘째 수정자(방어력)는 표에 키가 없어 0이다.
- S1 성좌의 수호자: 공격력·방어력. S2 빛나는 별의 검: 공격력·방어력·저지 수 +`block_cnt`, 저지한 적 모두 공격(선택기 `_limitedMaxTargetNumToBlockedCnt`).
- 모듈 AFT-Y 예측 불가능한 별자리표: 저지한 적에게 마법 취약 `damage_scale` − 1(`astesi_e_002_trait`, 저지가 끝나면 사라짐). 비비아나 AFT-Y와 같은 처리.

### 콘트레일 `char_4165_ctrail` (T2, 스카이레인저)
- 티피·안젤리나 더 멜로우 위시와 같은 이륙이다: 플래그 `liftoff` + `blockFly`, 사건 `takeoff`, 기록 `lift`(0.8, `attack@height_offset`, `tools/build-data.mjs opLift`), 클립은 `tools/assets/anim-keys.mjs`의 `_TakeOff`·`_Landing`. 모드 구성은 티피와 같고 `Default_S1`이 더 있다.
- 다른 점은 클립 시간이다. 프리팹에서 이륙·착륙 모드의 공격 능력은 그 클립이라(`_timeMode` 1, `_allowNoTarget`) 그동안 공격하지 않는다. 그래서 타락사쿰처럼 `FLY_CLIP`(네 클립 모두 1초) 동안 공격을 막고, 착륙 클립이 끝날 때 지상으로 돌아온다. 배치 때의 이륙 클립은 배치 직후 상태(`bornUntil`)가 끝난 뒤에 돈다. 티피(S1·S2 이륙·착륙 1초)와 안젤리나 더 멜로우 위시(S1·S2·S3 착륙, S3 이륙 1초)도 같다(2026-11-11, `kits/shared/liftoff.js`): 클립 동안 공격하지 않고, 이륙·착륙 모드로 바뀌며 휘두름이 끊기고(모든 모드 공격 능력 `_interruptAbilityOnDetach`), 착륙 클립 동안은 아직 공중이다. 안젤리나 더 멜로우 위시 S2에는 이륙 모드가 없고 시작 클립 `Skill_2_Begin`이 그 자리다(엔진, `sim.md` 「스킬 시작 클립」). 그녀 S1의 배치 때 이륙(`S1_TakeOff`, 클립 `Start_2`)은 배치 직후 상태 뒤에 1초 돈다(2026-11-11, 공식 클라에서 확인): S1의 `_defaultModeIndex` 5 = `S1_TakeOff`라 그 모드로 배치되고, 그 모드는 `Born` 클립을 바꾸지 않으며(`_excludeAnimKeys` Born, 배치 이펙트만 `aglna2_birth_type_02_01`) 이륙 클립은 그 모드의 공격 능력이라 배치 직후 상태가 끝나야 돈다. 공중 저지는 처음부터다(`aglna2_tr`: Default 모드가 아니면 FLY). 콘트레일·타락사쿰의 이륙·착륙도 같은 도우미다: 이륙·착륙 모드로 바뀌며 진행 중 휘두름이 끊긴다(전에는 두 키트가 착륙 때 안 끊었다; 이륙 때는 스킬 공격 모드로 바뀌며 엔진이 끊었다). S3이 끝나 집으로 날아가면 착륙 클립은 도착한 뒤다.
- 지상에서는 지상 적만, 공중에서는 공중 적만 저지한다. 모든 모드의 공격이 투사체다(`projectile_chr_ctrail`, `_s2`).
- 재능 저공 난류(`ctrail_t_1`): 지상 모드(`Default`·`Default_S1`)에서 방어력 +`def`, 그 밖의 모드에서 모든 피해의 공격력 ×`atk_scale`(방어 앞).
- S1 긴급 이륙(패시브, `_castOnLocate`): 배치마다 `duration`초 동안 공격력·물리 회피 `prob`(`ctrail_s_1` Evade). 공식 클라에서 확인: `_defaultModeIndex` 7이고 `_extraRangeIdModeIndices`에 7이 있어, S1을 고르면 착륙 뒤 지상(`Default_S1`)에서도 사거리가 스킬 범위 2-3이다. 키트는 `unit.rangeGrid`로 둔다. 정비 화면 카드·판 범위·배치 미리보기·AI 배치도 S1을 고르면 2-3이다(2026-11-16): 추출기 `char_modes.py range_skill_modes`가 스킬 프리팹의 `_defaultModeIndex`가 그 스킬의 범위 모드(`_rangeIdModeIndex`·`_extraRangeIdModeIndices`)인 스킬을 `local-char-modes.json` `rangeSkills`로 적고, `build-data.mjs skillDeployRange`가 표 범위가 있는 그 스킬 기록에 `passiveRange`를 달아 `shared/loadoutRecord.js attackRangeGrid`가 그 범위를 그린다(프로스트리프 재능 `attackRange`와 같은 길). 풀 전체(두 시즌·선발, EN 먼저 CN)에서 표시가 붙는 것은 콘트레일 S1, 안젤리나 더 멜로우 위시 S1(3-6: `S1_TakeOff`로 배치, 스킬 60초 동안), 쏜즈 더 로드스타 S3(3-9, 문구 「被动效果：攻击范围扩大」로 이미 표시)이고, 벨로네 S3은 표 범위가 없어 그대로다. 공식 정비 카드가 이 범위를 보이는지는 공식 화면 확인 전이다(전투 범위와 같게 맞춘 것). 재발 방지: `test/content/op_ctrail.test.js` 「the prep card and the board draw the range she fights with」.
- S2 하늘을 가르는 비행(범위 3-1): 공격력. 대상은 PRTS 비고대로 공중 최대 3·지상 최대 2를 고른 뒤 그중 3명(자신이 저지한 적 먼저, 그다음 어그로). 엔진에 `attack.pickEnemies`를 더했고 쓰는 키트는 이것뿐이다. 맞은 공중 적은 `attack@sluggish`초 정지(`ctrail_s_2[sluggish]`, 지상 적은 없음).

### 에단 `char_355_ethan` (T3, 매복자)
- 특성: 분기 공통(범위 안 적 모두, 회피 50%, 어그로 −1).
- 재능 휘감기(`ethan_t_1`): 맞은 대상마다 확률 `prob`로 `frozen_duration`초 속박. S2 모드에서 확률 ×`talent_scale`(`_applyTalentScale`).
- S1 요요(패시브, `_defaultModeIndex` 1): 공격에 맞은 대상에게 `attack@duration`초 동안 초당 `attack@poison_damage` 법술 피해, 첫 틱은 1초 뒤, 무출처. 다시 맞으면 시간만 처음으로 돌아가고 값은 그대로다(PRTS 비고). 블루포이즌과 같은 처리.
- S2 크로스 훅: 공격력. 독은 없다(S2 모드 공격에 `ethan_s_1`이 없음).
- 모듈 AMB-X 슈퍼 스프레이 페인트 세트: 범위 안 지상 적 이동 속도 ×(1 + `move_speed`). 에단이 둘이어도 한 번만 걸리고, 다른 매복자의 AMB-X와는 곱해진다(2026-12-25, 공식 클라에서 확인 — `sim.md` 「키트의 범위 오라」).

## 새 시즌 무스·미스 크리스틴·브리지드·오로라 (2026-11-06, 관리자 결정 2026-11-05)
규정(`act3autochess`)의 기물(선발 아님). 형태 둘, 스킬 둘, 재능, 특성, 첫 모듈을 기록의 표·클라 프리팹·버프 템플릿·PRTS로 구현했다. 맹약 효과(빅토리아·쉐라그)는 표 뒤. 키트 `ops/op-frncat.js`·`op-christ.js`·`op-brigid.js`·`op-aurora.js`, 시험 `test/content/op_*.test.js`.

### 무스 `char_185_frncat` (T1, 아츠 파이터)
- 재능 연속 공격(`ProbReplaceNextAtkTalent`, `_probKey`): `prob` 확률로 그 공격이 재능의 `MultiMeleeAttack`(`_additionalTimes` 1)이 된다. 휘두름을 시작할 때 굴린다(`OnBeforeAttack`). 클립 `Attack_2`의 OnAttack 두 프레임(0.367·0.633초)에 한 공격의 두 타격이 나간다.
- 그 공격은 `_timeMode` 1이라 시간이 클립 길이(1.2초)다. 공격 속도가 올라도 빨라지지 않는다. 그래서 `swing` 훅에 `timing { strike, action, cooldown }`을 더했다(`ai.js`, 다른 키트는 쓰지 않아 움직인 것 없음). 클립은 `SIGNAL_CLIPS`의 `T.1`.
- S1 할퀴기! `skchr_frncat_1`(`PassiveAttachmentAbility`): PRTS 「특수한 패시브, 자동 발동이 아니고 시작·끝 사건이 없음. 공격 전에 SP를 쓰고 그 공격이 끝나면 사라짐, 그 공격은 SP를 안 줌」. 공격력 +N%는 그 공격의 타격 동안만(두 타격이면 둘 다), 맞은 적은 `frncat_s_1[debuff]` 공격력 −N%, 무스마다 하나(`independentCharacterSource`).
- S2 고양이의 분노 `skchr_frncat_2`: 공격력·방어력 +N%.
- AFT-X 1단계: 저지하는 적이 없으면 공격 속도 +8(특성 bb).

### 미스 크리스틴 `char_4198_christ` (T2, 프라이멀 캐스터)
- 재능 진수성찬(`christ_t_1[damage]`, 사거리 안 적에게 `AuraAbility`): 적이 PALSYING이 되는 순간 그녀 공격력의 `atk_scale` 원소 대미지. PRTS 「마비를 얻을 때가 아니라 마비가 공격을 끊을 때」라 엔진 훅 `palsyTrigger`로 잇는다. 크리스틴마다 따로.
- S1 식사 에티켓 `skchr_christ_1`: 공격력 +N%, 대상 2, 맞을 때마다 그 피해의 `attack@ep_damage_ratio`만큼 신경 손상 게이지(`ActiveEP`, 원소 SANITY).
- S2 과음의 연회 `skchr_christ_2`(`ProjectileToTileAbility`, 모드 S2는 공격 없음): `_preDelay` 0.267초 뒤 정령이 대상이 있는 칸으로 날아간다(`PARACURVE`, 속도 8, `_fixOnProjectileReached`). `SelectorHitBehaviour` `_hitPasserby`가 꺼져 있어 도착 전에는 아무도 안 맞는다. 도착부터 `interval`초마다 `projectile_range`(PRTS 1.5) 안 모두에게 공격력의 `atk_scale` 마법 대미지, 신경 폭발 중인 적에게는 그 앞에 `atk_scale_ep` 원소 대미지(`christ_s_2`, `IsTargetInEPBreakRecovery`). 머무는 시간은 `projectile_delay_time`, 대상이 없어져도 그 칸에 남는다. 칸은 시전을 시작할 때 대상이 있던 칸이다(`_selectTargetTiming` 0). 첫 타격은 도착한 차례, 그 뒤 31틱마다(1초, `_ignoreSmallEps` 없음). 스킬은 지에윈 S2처럼 정령을 기다리는 시전이라(`_waitForProjectileInvalid`·`_fireAttackFinishWhenProjectileInvalid`·`_earlySkillFinishAtAttackFinished`) 정령이 사라질 때 끝나고, 그녀가 쓰러지거나 떠나 시전이 끊기면 날아가던 것·머물던 것 모두 거둔다(`ProjectileToTileAbility.OnCastEnd` — 공식 클라에서 확인, 2026-12-11; 전: `_stopWhenSourceInvalid`만 보고 쓰러져도 남겼고, 스킬은 정령보다 먼저 20초에 끝났다). 사전 지연 중에 쓰러지면 안 나간다. 이펙트(2026-12-09, 지에윈 S2와 같은 길): 키트가 던질 때 `zone`에 비행 시간 `flight`를 실어 보내고(`shared/tier1.js throwShot`, 타격은 도착부터), 렌더가 모드 표 `skills[1].throw`의 꼬리 `christ_skill_02_trail_01`(`projectile_chr_christ_s2`의 `_mainEffect`)을 그 시간만큼 날린 뒤 도착 이펙트 `christ_skill_02_range`를 머무는 동안 튼다(`fxgame.js zoneFx`). 도착 소리 `christ:s2reach`(`ON_PROJECTILE_REACH`)는 도착 때의 `kitHit`가 싣는다. 꼬리는 공식 `PARACURVE` 높이 0.6의 호로 난다(2026-12-09): 정령의 움직임 기록(키·`move`·속도·`height` 0.6·`noRaise` 0.3)은 기물 기록의 `shot.throws[1]`(`tools/build-data.mjs opShot` — 시간 있는 스킬이 프리팹 능력으로 따로 던지는 투사체, 모드의 공격인 `shot.skills[i]`와 별개)이고, 키트의 비행 속도와 렌더의 호(`fxgame.js skillShotOut`의 `thrown`, `lobOf`)가 둘 다 그것을 읽는다. 같은 기록을 울피아누스 S3 닻(`projectile_chr_ulpia_s3`)·선발 첸 더 던스트릭 S3 검기(`projectile_chr_chen3_s3`)·선발 안젤리나 더 멜로우 위시 S2 활공(`projectile_chr_aglna2_s2_fly`)의 키트도 읽는다(`shared/tier1.js thrownSpeed`, 기록이 없으면 오류로 멈춤; 손 상수 `ANCHOR_SPEED`·`QI_SPEED`·`GLIDE_SPEED` 없앰, 값 15·1.5·6 그대로). 재발 방지: `test/content/kits_thrown_speed.test.js`. 재발 방지: `test/content/op_christ.test.js` 「the spirit is told as it is thrown」·「the spirit's record」, `test/render/season-pieces-fx.test.js` 「미스 크리스틴 S2」·「the thrown projectile flies on its own record's lob」.
- PRI-X: 원소 폭발 중인 적에게 주는 피해 × `damage_scale`(원소 대미지 제외, `burstDamageUp`).

### 브리지드 `char_4177_brigid` (T3, 루프슈터)
- 특성은 분과 공통(`professions.js` `loopshooter`).
- 재능 매듭 고수(`brigid_t[evade_trigger]`): 그녀가 준 피해를 모두 센다(PRTS 「모든 피해」). `trigger_damage_count`에 이르면 물리 회피 `prob`, 그 배치 동안 유지.
- S1 익숙한 것 `skchr_brigid_1`(`ReplacementSkill`): 다음 공격이 `atk_scale`, 그 뒤 투사체가 튕긴다. 첫 타격까지 모두 `times`번이고 나란투야 S1과 같은 코드다(`shared/bouncing.js`) → 아래 「튕기는 부메랑」. 타격마다 `atk_scale`. 마지막 타격 자리에서 돌아온다.
- **튕기는 부메랑** (나란투야 S1·브리지드 S1, 2026-12-11 공식 클라에서 확인해 고침): 두 투사체는 같은 `BounceHitBehaviour`·`BouncedWithParacurveMovement` 값을 쓴다. ① `BounceHitBehaviour.Init`의 튕김 수는 블랙보드 `times` **− 1**이라 첫 타격까지 `times`번 맞힌다(나란투야 3, 브리지드 일반 2·정예 3; 전에는 첫 타격 + `times`로 하나 많았다). 같은 클래스를 쓰는 만트라 S2가 `times` 3에 문구 「다른 적 2명에게 튕김」인 것과 맞는다. ② 다음 대상은 1.7칸 안에서 이번에 안 맞은 가장 가까운 적, 없으면 지금 맞힌 적이 **아닌** 가장 가까운 적(`DoSelectTargetToHit`의 되풀이 갈래가 지금 대상을 거름) → 혼자 있는 적은 한 번만 맞는다(전에는 브리지드가 같은 적을 이어서 쳤다). ③ 되돌아와 다시 맞혀도 피해는 그대로다: `BounceProjectile.CheckTargetAlreadyHitAndUpdate`는 늘 거짓이라 프리팹 `_keepAlreadyHitTime` 0.7을 쓰지 않는다. 재발 방지: 원인 제거(두 키트가 `shared/bouncing.js bouncing` 하나를 씀), `test/content/op_narant.test.js` S1·`test/content/op_brigid.test.js` S1.
- S2 조련 가능한 것 `skchr_brigid_2`: 공격력 +N%. 맞은 적에게 `attack@sluggish`초 정지와 `brigid_s2[cut]`: `attack@cut_duration`초 동안 `attack@interval`초마다 공격력의 `attack@cut_scale` 물리 대미지(첫 틱은 간격 뒤, 4회). 그녀를 선택할 수 없는 적이 되거나 그녀가 쓰러지면 끝(`VertifyTarget`). 투사체는 `attack@projectile_delay_time`초 머문 뒤 돌아오므로 다음 공격도 그만큼 늦다.
- LPS-X 1단계: 주위 8칸의 적을 공격할 때 공격력 × `atk_scale`(특성 bb, `chess_char_1_09` 키트와 같은 규칙).

### 오로라 `char_422_aurora` (T3, 듀얼리스트)
- 특성: 저지 중이 아니면 SP 회복 없음(`SP_RECOVER_STOPPED`). HES-X는 대신 SP 회복 ×(1 + `sp_recover_ratio`)(PRTS).
- 재능 저온 휴식(Default 모드의 `ToggleablePassiveBuffAbility` + `SpRatioToggleChecker`): 스킬이 꺼져 있고 SP가 최대치의 `sp_ratio` 이하(같아도)이면 공격 불가(`DISARMED`)와 최대 HP의 N% 초당 회복. PRTS 「생명 회복 속도 속성, 치료 보너스·치료 불가와 무관」이라 `hpRegenRatio`.
- S1 터전 고수 `skchr_aurora_1`(`_switchToState` 1, `_beginAnim` `Skill_Begin` 0.5초): 저지 수 +2, 방어력 +N%, 저항(`one_minus_status_resistance`). 시전이 진행 중인 휘두름을 끊고 시작 클립 동안 공격하지 않으며, 스킬(수치·저항)과 지속 시간은 그 뒤부터(`BasicSkill.PlayBeginAnimation`, 엔진 — `sim.md` 「스킬 시작 클립」; 2026-11-11 전에는 수치가 시전 때부터). 클립 동안 기절하면 시전이 사라져 끝의 자기 기절도 없다. 끝나면 자신 `stun`초 기절.
- S2 인공 강설 `skchr_aurora_2`(`Skill_2_Begin` 0.667초, 9회: `_triggerTimeCount`): 공격력 +N%, 공격 간격 ×(1 + `base_attack_time`). 빙결이 아닌 적에게는 그 타격에 `attack@cold`초 한기(`aurora_s_2[freezeattack]`, 두 번째 한기는 엔진 규칙대로 빙결), 빙결 중인 적에게는 그 공격의 공격력 × `atk_scale`(`aurora_s_2[freezeattack2]`, `AtkScaleUp`: 방어력 앞에서).

## 규정 12-02 칼레이도 — 표 전 (2026-12-02)
칼레이도(镜匠 `char_4169_caledo`, CN 전용, 4성 중장 본원 철위 — 이름·스킬·재능·모듈 이름은 KR 표 말투 손 번역 `public/i18n/ko/manual.json` 「규정 12-02 칼레이도」, 狂躁는 KR 표에 아직 없어 「광조」 [비공식]). 공지된 1티어 기물을 12-02 표 전에 만들었다(위 「새 시즌 기물을 표 전에 만들기」의 `PRE_TABLE_PIECES`). 일반 = 정예 1 Lv55·스킬 4, 정예 = 정예 2 Lv50·스킬 7·PRP-X 1단계. 기물이 쓰는 스킬·특질·맹약·번호는 표 뒤라 키트는 두 스킬을 다 쓴다. 키트 `ops/op-caledo.js`(`KIT_FILES`(규정 묶음)), 근거 = 표 + CN 프리팹·규정 버프 템플릿(클래스는 모두 EN에도 있음 — 공식 클라에서 확인).
- 표 뒤(2026-12-02, CN 클라 2.8.01 표 `V3_1_1`): 기물 `chess_char_1_20_a|b`(1티어, 맹약 공허, 특질 `garrison_252`, 기본 스킬 2번)가 표 전 유닛을 대신한다 — `PRE_TABLE_PIECES`에서 지움. 상태(일반 정예 1 Lv55·스킬 4, 정예 정예 2 Lv50·스킬 7·PRP-X 1단계)는 공지대로 맞았다. 특질 처리기는 sim 쪽(`node tools/season-coverage.mjs act3autochess`).
- 재능 「장인의 소양」(`caledo_t_1`): 자신이 원소 폭발 중(폭발 시작~끝, `burstElementOf`·훅 `elementBurst`·`elementBurstEnd`)이면 초당 최대 HP의 `hp_ratio_1`, 광조 폭발이면 `hp_ratio_2` 회복(`hpRegenRatio`). `max_hp`(1단계 0)는 최대 HP +%. S2가 작열·침식 폭발의 타격을 광조로 바꿔 그 안에서 광조가 함께 터지면 폭발 원소는 광조라 `hp_ratio_2`(재능 备注 「同时有多个元素爆发」 — sim.md 「한 유닛의 원소 폭발은 한 번에 하나」), 주기 검사 없음(템플릿은 ON_EP_BREAK_START에서만 고름). 두 폭발 중 먼저 끝난 뒤 ~ 남은 쪽 끝은 냉각이 아니라 꺼짐(같은 절).
- S1 「무공차 절단」(다음 공격 대체, 피격 회복, 대상이 죽으면 SP 돌려줌): 저지한 적 모두에게 `atk_scale` 물리, 맞은 적마다 공격력 × `ep_damage_ratio` 광조 손상(`caledo_s_1[damage]`).
- S2 「“다면경”」(모드 S2): 공격력 +`atk`·최대 HP +`max_hp`, 저지한 적 모두 공격, 타격마다 공격력 × `attack@ep_damage_ratio` 광조 손상. 받는 물리·마법 피해(훅 `takeDamage`의 계산된 값)마다 그 값 × `ep_damage_ratio`를 자신에게 광조 손상으로 먼저 주고(`ApplyElementDamageBasedOnDamageValue`), 그 피해를 `damage_resistance`만큼 줄인다(`DamageScale`). 거르기(`FilterDamageModifer`)는 피해 종류만 본다 — 출처·공유 플래그는 켜는 필드가 꺼져 있다. `caledo_s_2[self_ep]`은 거는 곳이 없어 넣지 않았다.
- PRP-X(정예, 특성 `ep_damage_scale`): 저지 중 그녀가 주는 원소 손상 × 1.15 — 여의 AFT와 같은 규칙이라 S2가 자신에게 준 광조도 커진다.
- 광조 폭발 소리: CN 버프 표 행 `ep_break_*_char`(오퍼레이터 쪽)는 어느 원소도 `audioSignal`이 없다(적 쪽 `ep_break_anger_enemy`만 `ep_break_anger_audio`) → 오퍼레이터의 광조 폭발에 소리를 내지 않는 지금이 공식과 같다.
- [추정·CN: 템플릿 `ApplyElementDamage._epDamageScale`은 CN에만 있는 필드 이름(EN `_fixedEpDamageScale`·`_baseOnHostAtk`) — 스킬 문구대로 공격력 × 그 키로 읽음]
- 한국어가 화면에 닿는 길(2026-12-02): 표 전 유닛은 chess.json 기록이 없어 클라가 현지화된 `backups.json`의 `units[charId]`로 기록을 짠다(`shared/standIn.js composeUnitRecord`). 그 현지화 = 기본 오버레이(`data/i18n/ko.json`) 위에 시즌 오버레이(`data/i18n/ko.act3autochess.json` `files.backups.units.char_4169_caledo`: 이름·모듈 이름·스킬·재능·특질, 손 번역 `manual.json`이 `tools/i18n/build-ko-pack.mjs`로 들어감)를 덮은 것(`public/js/data.js`). KR 출시 뒤: 그 도구는 KR 표의 글을 먼저, 우리 사전(`--dict`)을 그 뒤에 쓰고 글마다 중국어 원문과 맞는지 보므로(`docs/I18N.md` 「CN-only」), KR 표를 새로 받아 `node tools/i18n/build-ko-pack.mjs`를 다시 돌리면 같은 길로 KR 글로 바뀐다 — 그때 `manual.json`의 「규정 12-02 칼레이도」 줄(광조 포함)을 지운다. [추정·자료 없음: KR 표에 칼레이도가 아직 없어 — KR 표가 CN 원문을 바꿔 내면 그 글의 해시가 안 맞아 우리 손 번역이 남는다 — 칼레이도가 KR에 나올 때 돌려 보지 않았다] 시험은 지에윈 절 「재발 방지」의 같은 시험이 둘 다 훑는다.
- 12-02 CN 클라(26-11-27 판)로 다시 뽑아 대조(2026-12-02): `add_operator.py --id char_4169_caledo`·`--finish`가 낸 이펙트 다섯·모드·마운트 점·소리·공격 시점·시전·HUD·바인딩 행·클립 키·카드 그림이 앞 추출과 모두 같다(CN 추출 JSON 골든 12/12도 그대로). 이 판부터 CN 번들 이름에 해시가 붙어(`battle/prefabs/effects/caledo.<해시>.ab`) 추출 도구가 이름으로 못 찾으므로, 이번 대조는 해시 없는 이름을 덧붙인 링크 폴더로 돌렸다. PRTS 备注에 「模型」 문구는 없고, 재능 备注(생명 회복 속도 속성 — 치료 증가·치료 금지와 무관, 광조 폭발이 끼면 큰 회복)와 S2 备注(받은 피해의 15 %를 자신에게 광조 손상, 그 뒤 피해 70 %)는 키트와 같다. 다만 备注가 말하는 「여러 원소 폭발이 한꺼번에」는 지금 엔진에서 일어나지 않는다 — 폭발 냉각 동안 다른 원소가 차지 않음(sim.md 「오퍼레이터의 광조 폭발」).
- 재발 방지: `test/content/op_caledo.test.js`(두 형태·두 스킬·재능·PRP-X·실제 대전 경로 — 기록을 시즌 데이터에 넣어 사고 놓고 싸움), `test/seasons-act3.test.js`(표 전 기물도 키트 파일 규칙).

## 규정 12-02 지에윈 — 표 전 (2026-12-02)
지에윈(截云 `char_4078_bdhkgt`, 5성 범위 저격 — KR 서버에 있음: 스킬 「앞길 탐색」·「과거의 먼지」, 재능 「황야 초출」, 모듈 ART-Y 「돌맹이」). 공지된 2티어 기물을 12-02 표 전에 만들었다(위 「새 시즌 기물을 표 전에 만들기」의 `PRE_TABLE_PIECES`). 일반 = 정예 1 Lv60·스킬 4, 정예 = 정예 2 Lv55·스킬 7·ART-Y 1단계. 기물이 쓰는 스킬·특질·맹약·번호는 표 뒤라 키트는 두 스킬을 다 쓴다. 키트 `ops/op-bdhkgt.js`(`KIT_FILES`(규정 묶음)), 근거 = 표 + EN 프리팹(전투·스킬·투사체)·버프 템플릿(공식 클라에서 확인).
- 표 뒤(2026-12-02, CN 클라 2.8.01 표 `V3_1_1`): 기물 `chess_char_2_24_a|b`(2티어, 맹약 염국·정밀, 특질 `garrison_35`, 기본 스킬 1번)가 표 전 유닛을 대신한다 — `PRE_TABLE_PIECES`에서 지움. 상태(일반 정예 1 Lv60·스킬 4, 정예 정예 2 Lv55·스킬 7·ART-Y 1단계)는 공지대로 맞았다.
- 재능 「황야 초출」(`bdhkgt_t_1`, `CheckBuildCnt` ≤ 1 — 카드의 배치 횟수): 첫 배치 동안만 공격력 +`atk`. 쓰러진 뒤 재배치·【移动】(새 배치)에는 없다. `runtime_cost`는 배치 비용이라 이 모드에서 하는 일이 없다. 배치 횟수(`BattleCharacterData.SharedData.buildCnt`, 배치마다 +1)는 전투마다 새로 센다 — 공식 클라에서 확인: 이 모드는 전투(자기 전투·보스·협방)를 준비할 때마다 판의 기물을 새 캐릭터 데이터로 바꾸고(`AutoChessBattleDataModel._LoadBattlePlayerData` → `BattleDataConverter.ConvertToBattlePlayerData`), 새 데이터는 새 공유 데이터를 가진다. 그래서 키트는 이 전투의 배치만 센다(와일드메인 「一致向前」의 첫 배치도 같은 셈).
- S1 「앞길 탐색」(모드 S1): 공격력 +`atk`·공격 속도 +`attack_speed`. 모드의 공격은 투사체 그림만 다르다.
- S2 「과거의 먼지」(`ProjectileToTileAbility`, 선딜 0.367초, 모드 2 = 공격 없음): 원반이 그녀 앞 `_fixedDistance` 3칸 칸으로 간다 — `TileSelector` `FIXED_DIST_IN_FRONT_LINE_FALLBACK_FARTHEST`(공식 클라에서 확인: 사거리 칸 중 그녀 방향 일직선 칸과 제 칸만 남기고 먼 순, 3칸 안의 가장 먼 칸 — 전장 끝에서는 더 가까이). 속도 11로 날아가 `projectile_delay_time`초 머물며(`_delayAfterReached` −1 → 블랙보드; 원반 `SimpleProjectile`의 수명 `_lifeTime` 10초는 머묾을 자르지 않는다 — 공식 클라에서 확인, 2026-12-02: 도착할 때 `AdvancedMovement.DoCheckReached`가 `Projectile.EnsureLifeTime(머묾)`으로 남은 수명을 머묾 시간으로 다시 맞추고, 수명 틱(`Projectile.OnTick`: 지난 시간 ≥ 수명이면 `StopMe`)은 그 뒤 15초에 원반을 끝낸다), 원 `projectile_range`(충돌체 겹침, 지상·공중) 안의 적마다 공격력 × `atk_scale` 물리 피해와 이동 속도 × (1 + `move_speed`) `slow_down_duration`초(`bdhkgt_s_2`)를 준다 — 같은 적은 `_keepAlreadyHitTime` 1초 뒤에야 다시. 원반은 날아가는 길에서도 친다(공식 클라에서 확인, 2026-12-02): 원의 크기는 원반이 만들어질 때 `HitBehaviour.Init`이 블랙보드 `projectile_range`로 정하고, `MultiHitBehaviour`는 충돌체 안의 적을 `_onlyCheckHitWhenReachTarget`·`_onlyCheckHitWhenStop`이 아니면 언제나 치며, 원반 프리팹엔 `_hitAfterReached`가 없다 — 총구에서 던지는 순간부터 원이 원반과 함께 움직이고(키트는 날아가는 투사체의 자리를 원의 중심으로 씀), 같은 적 1초(31틱) 간격은 비행과 머묾을 이어서 센다. 스킬은 원반을 기다려(`_waitForProjectileInvalid`·`_fireAttackFinishWhenProjectileInvalid`·`_earlySkillFinishAtAttackFinished`) 원반이 사라질 때 끝나고, 시전이 어떤 까닭으로든 끝나면(그녀가 필드를 떠나도) 원반을 거둔다(`ProjectileToTileAbility.OnCastEnd`: `_waitForProjectileInvalid`면 살아 있는 투사체마다 `Interrupt`).
- ART-Y(정예, 특성 `def_penetrate_fixed`): 그녀의 피해가 방어력 100을 무시한다(`defIgnoreFlat`).
- `_yun` 이펙트와 `_graphic`·`_logic` 투사체 짝은 스킨 「Away From Dust」(`char_4078_bdhkgt@yun#2`)의 것이다(공식 클라에서 확인: 그 스킨 프리팹의 `CharacterSkinHooker` `_replaceEffectPairs`·`_fakeProjectileConfigs`).
- 추출(2026-12-02, EN 클라, 위 「새 시즌 기물을 표 전에 만들기」의 도구 길): 이펙트 10개와 S1 버프 `common_ignite_attack`, 모드 Default·S1·S2(S1 시전 이펙트 `bdhkgt_skill_01_start_01`, S2 원반 도착 `bdhkgt_skill_02_loop_01`·맞음·감속 이펙트), 평타 `Attack` 2.8초·타격 0.5(S1 모드도 같은 클립, 투사체 속도 12·총구에서), S1 시전 state, S2 시전 `Skill_2_Begin`(선딜 0.367, 채널 클립 `Skill_2_Begin/Loop/End`, 아래 모델은 `Skill_Down_2_*`, 그동안 쓰러지면 `Skill_2_Die`), 소리 뱅크 7개(평타·투사체 맞음·S1·S2 시작·원반 맞음·원반 머무는 동안의 반복음 — 모두 매니페스트에 있음), 카드 그림. 스킨 「Away From Dust」는 스킨 소재 길(`render.md` 「스킨 모델 소재」)로: 모델·그림·키 표·부착점·이펙트 짝과 스킨 이펙트 14개. PRTS 备注에 「模型」 문구는 없고, S2 备注(「始终以截云正前方第3格地块…中心为目标」, 「影响半径1.3，飞行速度11」, 「技能期间，自身丢失全部视野」)는 키트와 같다.
- 이펙트 잇기(2026-12-02, 공식 클라에서 확인): S2 시전 `bdhkgt_skill_02_start_01`은 시전 동안(모드 표 `castLoop`). 원반은 키트 `zone`이 던질 때 시뮬의 비행 시간 `flight`를 실어 보내고, 렌더가 `projectile_chr_bdhkgt_s2`의 `_mainEffect` `bdhkgt_skill_02_trail_01`을 그 시간만큼 날린 뒤 도착 이펙트 `bdhkgt_skill_02_loop_01`을 그 칸에 머무는 동안 튼다(`fxgame.js zoneFx`). 꼬리는 모드 표 `skills[1].throw` — 시간 있는 스킬은 `shot`을 안 가지므로(그 스킬의 투사체는 따로 도는 능력) 투사체를 기다리는 능력(`_waitForProjectileInvalid`)이 한 번 던지는 것만 `throw`로 남긴다(`char_modes.py`; 같은 꼴인 미스 크리스틴 S2도 2026-12-09부터 같은 길 — 아래 그 절, 글래디아 S3도 생기지만(`common_empty`) 그 키트의 `zone`엔 `flight`가 없어 그림은 그대로). 맞을 때마다 `_effectsWhenHit` `bdhkgt_skill_02_hit_01`(키트 피해의 `moment` `projectile_chr_bdhkgt_s2` → `render/fx/kitofficial.js` `hit`), 감속은 `bdhkgt_s_2`의 `overrideEffectKey` `bdhkgt_skill_02_dubuff_01`(`fxstatus.js SOURCE_FX` `slow` — 다른 감속은 공용 그대로). 비행 시간은 시뮬의 것이고, 키트가 그 속도(11, 투사체 `_speed`)를 기물 기록의 `shot.throws[1]`(`tools/build-data.mjs opShot`)에서 읽는다(2026-12-09, 손 상수 `DISC_SPEED` 없앰). 원반은 `TRACE_TARGET_WITH_SPEED`라 호 없이 곧게 난다.
- 한국어(2026-12-02): KR 표에 있는 유닛이라 이름·스킬·재능·모듈·스킨 이름이 `data/i18n/ko.act3autochess.json` `files.backups.units.char_4078_bdhkgt`에 이미 들어 있다(표 전 유닛은 시즌 `backups.json`의 기록이라 `tools/build-i18n.mjs`가 읽는다). 화면(상점 카드·상세)이 읽는 것은 현지화된 `backups.units`로 짠 기록(`shared/standIn.js composeUnitRecord`)이고 그 기록이 오버레이를 쓴다 — 시험 `test/i18n-ko-season.test.js` 「a pre-table piece …」가 표 전 유닛 전부(지에윈·칼레이도)의 모든 형태·스킬 선택에서 이름·특질·스킬·재능·모듈 이름·세부 직군에 중국어가 없음과 오버레이의 낡은 글 0을 봄(지에윈 한 형태의 재능을 오버레이에서 지우면 실패함을 봄). ko 팩은 `node tools/i18n/build-ko-pack.mjs --offline`으로 만든다(`build-i18n.mjs --lang ko`는 번역이 대거 빠짐). 실제 화면은 안 봄.
- 재발 방지: `test/content/op_bdhkgt.test.js`(두 형태·두 스킬·전장 끝의 원반 칸·재능·ART-Y·실제 대전 경로 — 1초 재타격을 바꾸면 실패함을 봄), `test/seasons-act3.test.js`(표 전 기물도 키트 파일 규칙), `test/render/season-pieces-fx.test.js` 「지에윈 S2」(꼬리·도착·맞음·감속 — `zoneFx`의 `flight` 길을 되돌리면 실패함을 봄), `test/render/skill-shot-trail.test.js`(`throw`는 시간 있는 스킬에만).

## 새 시즌 사일런스 더 패러디그매틱·외드레르·메커니스트 (2026-11-08, 관리자 결정)
- 2026-11-12부터 맹약 시즌 선발이기도 하다 → 위 「선발 추가 사일런스 더 패러디그매틱·외드레르·메커니스트」. 이 절은 규정 기물로서의 키트다.
규정의 기물 사일런스 더 패러디그매틱(淬羽赫默 `char_1031_slent2`, `chess_char_4_20`, 4티어)·외드레르(赫德雷 `char_4088_hodrer`, `chess_char_4_21`, 4티어)·메커니스트(机械师 `char_4230_mcnist`, `chess_char_6_15`, 6티어 — 예비 오퍼레이터 Mechanist `char_610_acfend`와 다름). 키트는 upstream 선발 키트(커널 직전 `9a3a12ee9^`)를 가져와 `KIT_FILES`(규정 묶음)에 둔다 — 선발 추가는 나중(관리자 결정 2026-11-08). 수치는 기물 기록의 블랙보드를 읽는다. 메커니스트의 이름은 KR 공식 표의 것이다(출시 전에 쓰던 국내 사이트 이름과 같음).
- 폼: 일반 A(E2 Lv1, 스킬 4, 모듈 없음)·정예 B(E2 Lv60, 스킬 7). B의 모듈은 1단계에서 고른다(사일런스 BLS-X 기본·BLS-Y·없음, 외드레르 CRU-X 기본·CRU-Y·없음), 메커니스트는 SO-A 3단계 기본·없음. 사일런스·외드레르의 2·3단계 효과(BLS-X 최대 HP, BLS-Y 보호막, CRU-X 가호 31%·물리 대미지, CRU-Y 첫 타격 기절)는 규정에 없어 나오지 않는다(키트는 그대로 둠).
- 자동 발동은 규정 표대로: 외드레르 S3 `DEFAULT`(규정 표에 그의 행이 없음 — 선발 표의 `ACTIVE_RANGE`는 해당 없음), 메커니스트 S2·S3 중장 행 `TAKE_DAMAGE`.
- 키트에서 바꾼 것: upstream의 `allyTargets: false`(스테인리스 게를 자동 발동의 적으로 안 셈)를 지웠다 — 게는 공식 상자 판정에 걸린다(「선발 추가 스테인리스·하루카·나이팅게일」). 메커니스트 구조성 원리의 수명은 토큰 재능 자신의 `skill@duration`(30초)으로: 규정 정예의 토큰 변형에는 SO-A 3단계가 바꾼 값(−1, 통합전략 전용 「무한」)만 있어 일반 기물의 변형에서 읽는다.
- 공식 클라에서 확인한 것(2026-12-04, 키트가 이미 같아 동작 변화 없음):
  - 외드레르 S2·S3 기절은 회피된 타격에도 붙는다 — 공격 능력이 대상마다 `_activeBuffs`(기절)를 먼저 붙이고 그 뒤 피해 동작을 돌리며(`AbilityStandard.OnCastOnTarget`), 거르는 것은 능력 자신의 빗나감(`damageMissFlag`)과 `isDamageMissable` 버프뿐이다(두 기절 버프는 아님). 대상의 회피는 피해만 취소한다. 그래서 그 타격의 재능 1도 기절한 대상으로 읽는다.
  - 외드레르 S3 매초 생명 손실(`hodrer_s_3[damage]`의 `FixedValueDamage`, 순수 피해·피해 사건 건너뜀)은 `_undeadable`이 꺼져 있어(공유 깃발 `DAMAGE_IS_UNDEADABLE_THIS_TIME`을 안 붙임) 그를 쓰러뜨릴 수 있다.
  - 사일런스 BLS-Y 보호막(2·3단계, 규정엔 없음)은 소환물이 받지 않는다 — 그 오라(`slent2_equip_2_*_p2`)의 대상 검사가 `professionMask` 639(오퍼레이터 직군만)다. BLS-X 최대 HP 오라는 이 마스크가 없어 소환물도 받는다(키트와 같음).
  - 사일런스 S2 시작 때 이미 선 야등(전투 시작 배치)이 그 스킬의 드론이다 — 스킬 끝의 `slent2_s_2` `WithdrawTokens`(`_checkContainsBuff` 꺼짐)가 그녀의 소환물을 모두(`Character.FetchTokenOrHost`) 거둬들이므로 전투 시작 배치는 첫 S2가 끝날 때까지 선다.
  - 외드레르 S3 생명 손실은 무적도 뚫는다(2026-12-06): 그 `FixedValueDamage`는 `_skipModifierEvent` 켜짐·`_considerUnhurtable` 꺼짐이라 공유 깃발 7(SKIP_MODIFIER_EVENT)만 붙고 15(SKIP_MODIFIER_CONSIDER_UNHURTABLE)는 안 붙는다. `Entity.ApplyModifier`는 7이 붙은 피해에서 15가 있을 때만 `IsUnhurtableWithModifier`(무적 등)로 취소하고, 그 뒤 `DoApplyModifier`(캐릭터는 덮어쓰지 않음)와 게임 모드 `OnEntityApplyModifier`(위수협의: 단계 모드에서만 일함)도 무적을 보지 않는다. 키트의 `loseHp`도 무적을 보지 않아 같다.
  - 사일런스 BLS-Y 보호막은 치료 금지 오퍼레이터도 받고 孤立 오퍼레이터는 못 받는다(2026-12-06) → `rules/sim.md` 「치료 금지와 孤立」 고무 불릿.
  - 재발 방지: `test/content/op_hodrer.test.js` 「S2 / S3 stun lands on a dodged hit…」(무적이어도 쓰러짐), `test/content/op_slent2_pick.test.js` 「BLS-Y stage 3…」(소환물 줄)·「BLS-Y stage 3 barrier: a 禁疗 operator…」, `op_slent2.test.js` 「S2 俯瞰视界 + 夜灯…」.
- 키트 주석에 남은 추정:
  - 메커니스트 [추정·CN: CN에만 있는 오퍼레이터라 클라 로직을 못 읽음] — 구조성 원리 금지 치료 깃발, 자동 재배치, 그녀가 쓰러진 사이의 돌진, 착지할 칸이 없을 때(4곳; S2 폭발의 전율은 회피된 타격에도 붙는 것이 확인돼 빠짐 — 그 `AOEDamage`가 버프를 피해보다 먼저 붙임).
- 메커니스트의 보호막 둘(재능 2 생명 방정식·S2)은 모든 종류의 대미지를 막는다(2026-12-24): 버프 템플릿 `mcnist_t_2`·`mcnist_s_2_shield`의 `BlockDamage`는 `_filterDamageType`이 꺼져 있어 `_damageMask` PHYSICAL_AND_MAGICAL을 읽지 않는다(`rules/sim.md` 「최종 공세·히든 코어 보스 패턴」의 频次护盾 `actrpc_t_1`과 같은 꼴). 트루 대미지·원소 대미지도 보호막이 받고, 보호막을 깨는 타격을 통째로 막는 超额防护도 종류를 가리지 않는다. 옛 동작: 물리·마법만 막고 트루·원소는 HP로 통과. 재발 방지: `test/content/op_mcnist.test.js`·`op_mcnist_pick.test.js` 「T2 生命方程…」.
- 시험 `test/content/op_slent2.test.js`(11)·`op_hodrer.test.js`(8)·`op_mcnist.test.js`(9): 두 폼·모듈 선택, 세 스킬, 두 재능, 특성, 소환물, 실제 대전 경로(`seasonPieces.js realMatch`). 선발 시험을 규정 기록으로 옮기는 틀은 `seasonPieces.js pieceForms`. 소환물 모델 야등(`token_10029_slent2_protrb`, EN)·구조성 원리(`token_10069_mcnist_mcgraf`, CN)를 `extract.py TOKEN_SPINES`에 더했다.

## 새 시즌 메테오라이트·올가·아미야 (2026-11-08, 관리자 결정 2026-11-05)
규정의 기물 메테오라이트(陨星 `char_219_meteo`, `chess_char_1_17`, 1티어)·올가(奥尔佳 `char_4245_alga`, `chess_char_3_26`, 3티어, CN에만 있는 오퍼레이터)·아미야(阿米娅 `char_002_amiya`, `chess_char_5_26`, 5티어, 의료 형태). 세 키트는 `KIT_FILES`(규정 묶음)(`op-meteo.js`·`op-alga.js`·`op-amiya3.js`)에 있고 선발 후보가 아니다. 수치는 기물 기록의 블랙보드를 읽는다. 시험 `test/content/op_meteo.test.js`(5)·`op_alga.test.js`(6)·`op_amiya3.test.js`(6): 두 폼, 두 스킬, 재능, 특성·모듈, 실제 대전 경로.

### 메테오라이트 `char_219_meteo` (T1, 포격사수)
- 특성 「공격 시 범위 물리 대미지」: 분과 프로필 `aoesniper`(`professions.js`)가 맞은 적 둘레 1.0 안의 모든 적에게 같은 대미지를 준다. 공식 클라에서 확인: 포격사수 평타 투사체(`projectile_meteo`, W의 `projectile_chr_cqbw`)의 폭발 범위 `Range` CircleCollider2D 반경 1.0(PRTS 溅射半径一览 1.0과 같음). 프로필은 그전 1.1(스플래시 캐스터 값)이었다 — 지금 시즌에 포격사수 기물이 없고 선발 W 키트는 1.0을 따로 써서 드러나지 않았다. 고쳐도 W와 지금 시즌 전투는 그대로다.
- 모듈 ART-Y: 공격 시 적 방어력 100 무시(특성 bb `def_penetrate_fixed`, 정예 폼만).
- 재능 폭발물 부착 개조(`ProbAdditionNextAtkTalent`, `_probKey` prob, 계열 마스크 15 — 평타와 스킬): 공격마다 한 번 굴려 성공하면 그 공격(범위 대미지 포함, S2 포탄도)이 `meteo_t_1`(공격력 +atk, MULTIPLIER)을 지닌 채 나간다.
- S1 `skchr_meteo_1`(다음 공격, 공격 SP): 공격력 × `atk_scale`, 투사체 `projectile_meteo_s1`의 폭발 반경 2.0(「폭발 범위 확대」).
- S2 `skchr_meteo_2`(즉발, `_switchToState` 1, `_shouldCastLikeAttack`): 클립의 OnAttack 프레임에 평타가 고를 적 하나에게 포탄(`projectile_meteo_s2`, 속도 8)을 쏘고, 떨어진 곳 1.2 안의 모든 적에게 공격력 × `atk_scale` 물리 대미지와 `meteo_s_2`(방어력 +def — 음수 고정값, `duration`초, 메테오라이트마다 따로: `independentCharacterSource`).

### 올가 `char_4245_alga` (T3, 교관, CN 클라)
- 특성 「자신이 저지하지 않은 적 공격 시 공격력 120%」(`alga_tr`): 분과 프로필 `instructor`. 모듈 INS-X가 130%로(특성 bb). 공격 선택기는 지상만(`_targetMotion` 1).
- 재능 선제 기선(先声夺人): 재능 칸(자신과 주변 8칸, 방향과 함께 돎)의 오퍼레이터(`professionMask` 639 = 모든 직군, 소환물·장치 제외)에게 0.1초마다 `alga[check_enemy]`: 공격력 +`alga[atk_up].atk`(MULTIPLIER), 그녀의 공격 범위에 정예·리더 적이 있거나 그녀가 그런 적을 저지 중이면 + `alga[check_enemy].atk`(`CheckEnemyLevelMaskInRange`·`CheckBlockEnemysLevelType`). 올가마다 따로(`independentCharacterSource`).
- 그녀는 공격력이 가장 높은 정예·리더 적을 먼저 친다(대상 순서 `eliteAtk`, `targeting.js`; 저지한 적이 먼저인 규칙은 그대로). [추정·CN: 공격 선택기의 `_postFilter` 80은 EN 클라에 없는 새 필터라 이름을 못 봄 — 순서는 재능 문구대로]
- S1 교차 압박(交叉施压, `ReplacementSkill`, 공격 SP, `MultiMeleeAttack` `_additionalTimes` 1, `_triggerDelta` 0.1): 다음 공격이 공격력 × `atk_scale`로 0.1초 간격 두 번(같은 대상, 그 대상이 살아 있고 그녀가 움직일 수 있을 때).
- S2 오직 나의 답을 위해(只为我的答案, 15초): 모드 Skill2(스킬 범위 3-2 — 「공격 범위 확대」), 공격력 +atk(`alga_2[mode]`), 재능 값 × `talent_scale`(Skill2 모드 재능의 `_applyTalentScale`). 그녀의 물리 공격 대미지(`alga_2[try_add]` ON_AFTER_OUTPUT_DAMAGE)가 대상에게 `alga_2`를 `debuff_duration`초: 정지(`sluggish`)와 `alga_2[taunt]`(도발 등급 + `attack@taunt_level` — 「아군에게 더 쉽게 공격받음」). 그 도발은 그녀가 건 다른 적에게서 사라진다(`FinishBuffsOfEveryEnemyById`, 출처 확인). 도발 등급은 그녀 자신의 대상 순서에도 들어가므로, 그 적이 범위에 있는 동안 그녀도 계속 그 적을 친다.
- 그녀의 프리팹은 S2 모드를 `S2`가 아니라 `Skill2`로 부른다(모드 Default·Skill2). 스킬 모드 이름 규칙(`shared/skill-modes.js skillModeIndex`, `char_modes.py SKILL_MODE_NAME`)이 `S<n>`·`Sk<n>`에 더해 `Skill<n>`도 읽게 해, S2의 공격 클립 `Skill_2_Loop`·이펙트·모드 전환이 그 모드에서 나온다. 이런 이름은 지금 그녀뿐이다(숫자 없는 `Skill`인 미틈은 그대로).
- 한국어 이름·문구는 KR 서버에 아직 없어 KR 표의 말투로 손으로 옮겼다(`public/i18n/ko/manual.json`, `docs/I18N.md` 「CN-only texts in Korean」).

### 아미야 `char_002_amiya` 의료 형태 `char_1037_amiya3` (T5, 주술 메딕)
- 템플릿 기물: 기물은 오퍼레이터 `charId` `char_002_amiya`(이름·맹약·소유)를 들고, 몸은 템플릿 `tmplId` `char_1037_amiya3`(char_patch_table: 능력치·스킬·재능·모듈·모델)이다. 공식 클라는 그 몸의 charpack·이펙트·스킬 프리팹·버프 템플릿을 템플릿 ID로 찾는다. 그래서 키트는 몸의 ID로 둔다(`op-amiya3.js`, 키 `char_1037_amiya3`; `content/index.js kitOf`가 `tmplId`를 먼저 본다). 추출·생성 도구도 기물을 몸으로 읽는다(`shared/standIn.js chessBody`, `char_modes.py body_id` — `fetch-assets`·`build-fx-templates`·`add_operator.py`). 그녀의 기물은 PRESET이라 대체 기물(补位) 경로를 타지 않고, 대체 기록(`backup.tmplId`)이 기물과 같은지는 `build-data`의 짝 검사가 본다.
- 특성 「법술 대미지, 공격 시 범위 안 아군 1명을 대미지의 50%만큼 치료」(`amiya3_tr` + `TraitHealRange`): 분과 프로필 `incantationmedic`. 모듈 INC-X가 60%로(특성 bb `scale`).
- 재능 诚挚期许(KR 이름은 KR 표의 char_patch_table에 있음 — 시즌 한국어 덧씌우기 때): 그녀가 전장에 있는 동안 모든 아군 유닛 최대 HP +`max_hp`(`amiya3_t_1`, MULTIPLIER, 범위 없음). 그녀의 스킬이 켜진 동안(S1·S2 모드의 Talents/1) 모든 아군 유닛이 초당 최대 HP의 `hp_recovery_per_sec_by_max_hp_ratio`를 회복(`amiya3_t_1[s]`). [추정·엔진: 오라 갱신 주기 0.2초 — 나중에 배치된 유닛도 곧바로 받게]
- S1 슬픔의 공감(哀恸共情, 50초, 모드 S1): 공격 속도 +`attack_speed`. 그녀의 공격 대미지마다(`amiya3_s_1` ON_CALCULATE_DAMAGE, 계열 ATTACK) 스킬 범위 x-1 안의 다른 아군 유닛 모두를 공격력 × `heal_scale`만큼 치료(`amiya3_s_1[heal]`, 능력 `amiya3_skill1`; `_excludeTargetType` SOURCE라 자신은 아님).
- S2 자비의 비전(慈悲愿景, 32초, 전투당 한 번 — `skill_max_trigger_time` 1, `_limitGlobalTriggerTime`): 클립(`S2Attack`, `Skill_2_Begin`)의 OnAttack 프레임에 공격 범위 안 모든 적에게 공격력 × `atk_scale` 법술 대미지와 `amiya3_s_2[debuff]`(공격 속도 + `…attack_speed`, 이동 속도 ×(1 + `…move_speed`), 그 지속 시간). 맞힌 적 하나마다 공격력 +atk(최대 `max_stack_cnt`번, `amiya3_s_2[atk]` — 스킬이 끝날 때 사라짐: `amiya3_s_2[passive]` ON_SKILL_FINISH). 남은 시간은 모드 S2: 공격이 트루 대미지(`_damageType` 3)이고 적 2명을 동시에 친다(그 선택기 `_maxNum` 2). 한 번 쓴 뒤로는 SP가 다시 차지 않는다.

## 새 시즌 재키·체스트넛·시데로카·레이지 아이언하이드 (2026-11-10, 관리자 결정 2026-11-05)
규정의 기물 재키(杰克 `char_347_jaksel`, `chess_char_1_12`, 1티어)·체스트넛(褐果 `char_4041_chnut`, `chess_char_1_15`, 1티어)·시데로카(铸铁 `char_333_sidero`, `chess_char_2_22`, 2티어)와 숨김 기물 레이지 아이언하이드(“暴躁铁皮” `char_618_acrbot`, `chess_char_5_22`, 5티어 — 유넥티스 리더 전략 【暴躁铁皮】 `band_mech`이 1라운드에 줌, CN에만 있는 오퍼레이터). 네 키트는 `KIT_FILES`(규정 묶음)(`op-jaksel.js`·`op-chnut.js`·`op-sidero.js`·`op-acrbot.js`)에 있고 선발 후보가 아니다. 수치는 기물 기록의 블랙보드를 읽는다. 시험 `test/content/op_jaksel.test.js`(5)·`op_chnut.test.js`(5)·`op_sidero.test.js`(5)·`op_acrbot.test.js`(7): 두 폼, 스킬, 재능, 특성·모듈, 실제 대전 경로.

### 재키 `char_347_jaksel` (T1, 파이터)
- 재능 급속 회피(极速闪避): 물리 회피 `prob`(`jaksel_t_1[evade]`, `evade_physical`). 물리 공격을 회피할 때마다 공격 속도 +N, `duration`초(`charge_atk_speed_on_evade`, 겹치지 않고 다시 시작). 모듈 FGT-X(정예): 특성의 물리 회피 15%는 따로 굴리는 회피다(합 = 1 − Π(1 − p)).
- S1 한 방 먹여주마!(给你一拳！): 다음 공격이 공격력 × `atk_scale`.
- S2 정신 집중!(全神贯注！): 시작 클립 `Skill_Start`(0.333초) 뒤 모드 S2. 그 모드의 능력은 `StrikeBack` 하나라 공격하지 않는다. 물리 회피 +`prob`(`jaksel_skill_2[evade]`). 물리 공격을 회피하면 `StrikeBack`을 시전한다(`charge_ability_on_evade`, 쓸 수 있을 때만): 평타가 고를 적 1명에게 공격력 × `attack@atk_scale` 물리 대미지, 클립 `Skill_Loop`의 타격 프레임(0.333초)에. 다음 반격은 공격 간격 × `base_attack_time` 뒤부터(스킬 버프가 공격 간격에 `BASE_ATTACK_TIME` FINAL_SCALER로 곱함 — 문구 「반격 빈도는 공격 간격의 N% 이상」).

### 체스트넛 `char_4041_chnut` (T1, 방랑 메딕)
- 특성: 치료와 함께 원소 손상을 공격력 × `ep_heal_ratio` 회복(분과 프로필 `wandermedic`, WDM-X가 0.6으로).
- 재능 차근차근(脚踏实地): 낮은 지대에 선 아군에게 주는 원소 손상 회복 × `ep_heal_scale`(`chnut_t_1`: `IsElementHeal` + 대상 칸의 `CheckHeightTypeOfCharacterRootTile` LOWLAND).
- S1 적미성저(积微成著): 충전(일반 1·정예 2). 스킬 클립 `Skill`의 타격 프레임에 스킬 선택기가 고른 아군 1명(HP 비율 먼저, 다음 원소 손상 — `_postFilter` HP_RATIO_ASC_EP_MIN_ASC_FIRST_NOT_ALL_FULL)에게 공격력만큼 치료, 원소 손상 회복 × `trait_scale`(`chnut_s_1`). 재능도 붙는다.
- S2 후토분출(厚土迸发): 모드 S2(아래를 향하면 S2(Down) — 같은 공격), 스킬 범위 3-2, 공격 속도 +N. 공격은 `ContinuouslyRangedHeal`이다: 바로 앞 치료와 같은 아군이면 HP 치료와 원소 손상 회복 × `attack@heal_continuously_scale`. 공식 클라에서 확인: `ContinuouslyRangedHeal.OnCastStart`가 입력 대상이 지난 대상과 같을 때만 그 배율을 치료와 원소 치료(`_applyScaleForEPHeal`)에 넣고, 다르면 원래 배율로 두고 지난 대상을 바꾼다. 모드가 붙을 때 능력의 `Reset`이 지난 대상을 비우므로 스킬마다 첫 치료는 배율이 없다.
- 엔진: 치료 프로필의 `heal.scaleOn(battle, unit, target)`(`ai.js doHeal`)이 그 치료의 HP·원소 회복 배율을 준다.

### 시데로카 `char_333_sidero` (T2, 아츠 파이터)
- 특성: 마법 공격(분과 프로필 `artsfghter`). 모듈 AFT-Y(정예): 저지한 적이 마법 취약 `damage_scale` − 1(`sidero_e_002_trait`: 저지 대상이 바뀔 때 다시 붙는 파생 버프, 아스테시아의 AFT-Y와 같은 꼴).
- 재능 용병의 근성(佣兵之韧, 정예만 — 일반 폼 기록에 재능이 없음): 적을 `times`명 처치하면(`sidero_t_1[stack]`이 처치마다 한 겹 줄고 다 줄면) 공격 속도 +N과 저항(`status_resistance[inf]`, −`one_minus_status_resistance`), 그 배치 끝까지, 한 번.
- S1 HP 회복 γ(`skcom_heal_self[3]`, 프리팹은 제 것 `skchr_sidero_1`): 즉시 최대 HP × `heal_scale` 회복(`_isHpRatio`).
- S2 파도 가르기(破浪回神): 모드 S2, 스킬 범위 0-1(자기 칸 — 저지한 적만 친다), 공격력 +N, 초당 최대 HP × `hp_recovery_per_sec_by_max_hp_ratio`(생명 회복 속도 속성).

### 레이지 아이언하이드 `char_618_acrbot` (T5 숨김, 저거너트, CN 클라)
- 특성 「아군의 치료를 받을 수 없음」: 분과 프로필 `unyield`(`noHeal`; 클라는 `acrbot[equip-vfx]`의 HEAL_FREE). 모듈 UNY-X(정예): 자신이 저지한 유닛에게 받는 대미지 × `damage_scale`(`acrbot_e_002_tr`: `CheckBlocked` + `DamageScale`).
- 공격: Default·Sk1의 `Combat`·`Attack` 선택기가 모두 대상 수 제한 없이(`_limitTargetNum` 0) `_limitedMaxTargetNumToBlockedCnt`를 단다 → 저지 가능 수만큼 동시에 친다(저지한 적 먼저 — 공격수 규칙, `hitAllBlocked`). 같은 분과 머드락의 기본 공격 선택기에는 이 표시가 없다(그녀 S2에만 있음).
- 재능 야만의 심장(荒蛮之心, `acrbot[t2]`): 쓰러지면 제 칸에서 `projectile_chr_acrbot_t2`가 터져 `projectile_range`(1.7) 안 모든 적에게 쓰러질 때의 공격력 × `atk_scale` 마법 대미지(`_forceUseProjectileCachedAtk`)와 기절 `stun`초.
- 재능 족장의 위엄(酋长之威, `acrbot[t1]`): 저지 가능 수 +`block_cnt`, 공격 범위가 앞으로 `ability_range_forward_extend`칸(일반 1·정예 2). 장비 칸(4·6, 기록 `equipSlotNum`)은 이 키트가 아니라 장비 규칙 쪽이다.
- S1 거대하고 못생긴 것의 분노(大丑的愤怒, 20초, `acrbot[sk1]` → 모드 Sk1): 기본 공격 시간 −0.6초(ADDITION), 공격력 +N, 최대 HP +N, 기절·동결·침묵·공중 띄우기·수면·혼수 면역(`abnormalImmunes` STUNNED FROZEN SILENCED LEVITATE DOZE, 콤보 SLEEPING; 이 엔진에 혼수 상태는 없음). 모드 Sk1의 선택기는 자신 말고 양쪽 진영을 고른다(`_targetSide` ALL, `_excludeOwner`): 범위 안 아군도 치고, 적이 없어도 친다. 엔진: 공격 프로필 `alliesToo`(`ai.js acquireTargets`)가 범위의 아군을 적 뒤에 붙인다. [추정·CN: 적과 아군이 한 목록일 때의 순서(`_postFilter` HATRED_DES)는 CN에만 있는 선택기 클래스라 읽지 못함 — 적 먼저. 대상 수가 저지 가능 수(4)라 2~3칸 범위에서는 보통 모두 맞는다]
- 한국어: KR 표에 있는 이름(레이지 아이언하이드, 거대하고 못생긴 것, 「…의 배지」)과 말투로 손 번역했다(`public/i18n/ko/manual.json`, `docs/I18N.md` 「CN-only texts in Korean」).

## 쏜즈 더 로드스타·르무엔 새 모듈 (2026-12-03, CN 2.8.01 표·클라)

2026-12-02 표 갱신(클라 2.8.01)으로 정예 르무엔(蕾缪安 `char_4193_lemuen`)에 DEA-X `uniequip_003_lemuen`, 정예 쏜즈 더 로드스타(引星棘刺 `char_1039_thorn2`)에 ALC-Y `uniequip_003_thorn2`가 생겨 두 시즌 오퍼레이터 구성의 모듈 선택지에 나온다. 맹약은 쏜즈 더 로드스타 1단계·르무엔 3단계, 규정은 둘 다 3단계다(값은 생성된 기록의 `modules[]`, 키트는 구성을 반영한 기록을 읽는다). 근거: `battle_equip_table`, 모듈 프리팹 `lemuen_equip_2_*`·`thorn2_equip_2_*`, 규정 캐시의 버프 템플릿 — 공식 클라에서 확인.
- 르무엔 DEA-X 특성 「攻击越远的敌人造成的伤害越高（最高提升15%）」: 숨은 재능 −1의 `lemuen_e_003[tr]`(ON_OUTPUT_DAMAGE `DamageScaleBaseOnDistance`)라 평타만이 아니라 그녀가 내는 모든 피해(S2 저격, S3 포격 포함)가 × 1 + `damage_scale` × (거리 − `min_dist`) / (`max_dist` − `min_dist`)(0~1로 자름), 거리는 그녀와 대상 사이. 특성 칸(`TRAIT_DATA_ONLY`)은 같은 수치의 표시라 두 번 곱하지 않는다.
- 르무엔 DEA-X 2·3단계 재능 1 「跨境追缉许可」: 수배된 적이 라테라노 오퍼레이터에게서 받는 피해 × `damage_scale`, 르무엔(`FilterId char_4193_lemuen`)에게서는 × `damage_scale` + `damage_scale_add`(`char_lemuen_laterano_range_e_003`의 `BlackboardAdd` → `damage_scale_lemuen`). 수배 버프는 적마다 하나이고 `damage_scale`이 가장 큰 르무엔의 것이 이긴다(`priorityBBKeys`) — 르무엔의 피해도 그 르무엔의 값을 쓴다. 그 적을 수배한 르무엔끼리만 견주고 같으면 먼저 건 것이 남으며(2027-01-01, 전에는 아직 수배하지 않은 르무엔의 값도 들었음), 버프는 이긴 르무엔을 `source`로 실어 그녀의 스킨으로 그린다. 지속 버프(`isDurableBuff`)라 적의 부활에도 남는다. 시험 `test/content/lemuen-wanted-023.test.js`. 배율이 걸리는 피해는 출처가 라테라노인 모든 피해다(평타·스킬만이 아니라 재능·지속 피해도, 모듈과 상관없이): `char_lemuen_range_aim`(·`_e_003`)의 ON_TAKE_DAMAGE는 출처의 소속 태그(`CheckCharacterGroupTag` MODIFIER_SOURCE `laterano`)만 보고, `DamageScale`은 피해 종류·적용 방식·모디파이어 키 거르기가 모두 꺼져 있다 — 출처 없는 피해(无来源)에는 안 걸린다(공식 클라에서 확인, 2026-12-03 — 그 전 키트는 평타·스킬 피해에만 걸었음).
- 쏜즈 더 로드스타 ALC-Y 특성 「每次投掷炼金单元的瞬间，攻击力提升至115%」: `thorn2_e_003[tr]`가 스킬 투사체(S1·S2·S3의 연금 유닛)가 던질 때 담는 공격력에 `atk_up`을 곱한다. 세 투사체(`projectile_chr_thorn2_s1`·`_s2`·`_s3_polygon`)는 모두 `CacheAtkToBBBehaviour`를 달아 생길 때(던질 때, S3은 영역 투사체가 생기는 스킬 발동 때) 그녀의 공격력을 담고 끝까지 그 값을 쓴다 — 키트도 유닛마다 던질 때의 공격력 × `atk_up`을 담아(`op-thorn2.js` 구역의 `atk`) 피해·회복에 쓰며, 던진 뒤 그녀가 받거나 잃는 공격력 버프는 이미 나간 유닛에 닿지 않는다(공식 클라에서 확인, 2026-12-03 CN 2.8.01 프리팹). ALC-Y가 아니어도 같다.
- 쏜즈 더 로드스타 ALC-Y 2·3단계(규정) 재능 2 「视界」: 값(공격 속도 ±10, 직선 길 5칸)은 재능 변경으로 그대로 읽히고, 숨은 재능 −1의 `thorn2_e_003_deploy`가 배치될 때(ON_OWNER_BORN, 앞의 것은 `RetireThorn2ExtraProjectile`로 거둠) 공격 범위 안 정면 가장 먼 칸(`AssignFarthestForwardTileInAnchorRangeToBB` — S2의 「적이 없으면 정면 가장 먼 칸」과 같은 고르기)에 특수 연금 유닛을 던진다. 범위는 늘림 없는 제 범위(`battle.ownRangeKeys`, 2026-12-06 — 전에는 늘어난 지금 범위) [추정·CN: 노드 본문은 CN 클라의 보호된 코드에만 있고 필드(`_useOwnerAsAnchor`·`_useCachedAnchor`·`_rowKey`·`_colKey`)에 범위가 없음 — 유닛의 공격 범위를 읽는 EN 노드(`CreateBuffInRange` `_useAttackRange`)는 능력의 범위 id를 늘림 없이 쓰고, 배치 때는 스킬이 돌지 않으므로 제 범위로 짐작]. 그 칸과 둘레 8칸의 아군·적도 직선 길처럼 공격 속도 효과가 두 배다(두 배 버프 `thorn2_t_2_advance_*`는 재능 2의 칸 오라만 붙이므로 그 9칸이 칸 묶음에 들어간다고 봄). 두 배는 유닛이 그 칸에 닿은 뒤부터 센다 — 던진 뒤 0.5초(투사체 `_onlyReachedInTime` — 추출 기록 `inTime`, 키트가 `tier1.js shotRecord`로 읽음) 날아가는 동안은 세지 않음. [추정·CN: 새 클래스 `Thorn2ExtraProjectile`·`Thorn2CardTalent`의 본문은 CN 클라의 보호된 코드에만 있어 읽지 않음 — 이름으로는 9칸이 칸 오라의 덧붙인 칸(`ChoseTileDatas.extraTiles`)이 되는 것까지만 받쳐지고 「날아가는 동안 세는지」는 안 나와, 닿은 뒤부터로 짐작(maintainer decision 2026-12-03).] 닿은 특수 유닛의 칸은 S3 「“我的海疆”」 영역의 점이 된다: 스킬 타격 때(영역 투사체가 생기며 칸을 정할 때) 그녀의 지금 특수 유닛이 칸에 닿아 있으면 그 칸을 대상 오퍼레이터 칸들에 한 점 더한다(이미 대상 칸이면 그대로 — 대상 3 + 1로 최대 4점). 대상이 하나·둘이라 한 점·두 점 영역이 될 때도 더해 각각 선·삼각형이 된다. 모듈 문구 「自身离场时，未构成围绕区域的特殊炼金单元消失」(S3 문구의 「围绕区域」)와 CN 새 이름 `Thorn2PolygonProjectile.AddRangeTiles`·`_AddTileIfNot`·`m_extraAnchor`, `Thorn2ExtraProjectile.RegisterLink`·`m_links`로 보아 영역이 특수 유닛을 꼭짓점으로 잡고, 영역에 이어진 특수 유닛은 그녀가 떠나도 영역이 끝날 때까지 남는다(영역은 타격 때 점을 정해 끝까지 쓰므로 그녀가 떠난 뒤 전투는 같음; 그림은 2026-12-09부터 시뮬 'seaArea'의 `link`로 착지 이펙트를 그때까지 남김 — `fx.md`의 引星棘刺 줄). [추정·CN: 본문은 CN 클라의 보호된 코드에만 있어 읽지 않음 — 몇 개(단수 `m_extraAnchor`라 지금 유닛 하나)·어느 때(칸을 정하는 타격 때, 닿기 전이면 안 더함 — 위 판정과 같은 때)·한 점·두 점 영역(이름에 조건이 없어 늘 더함)은 이름에 가장 가까운 단순한 짐작(maintainer decision 2026-12-03).] 그리기(2026-12-03, 공식 클라에서 확인 — CN 2.8.01 프리팹): 배치 때 시뮬 `'thorn2Extra'`(그 칸, `reach` 닿는 때) → 투사체 `projectile_chr_thorn2_e003_s1`~`_s3`(그녀의 스킬 번호)의 꼬리 `thorn2_attack_trail`이 `reach`(0.5초) 동안 날고(거리와 상관없이 — 2026-12-16, `fx.md` 「능력이 쏘는 투사체의 그림 속도」 다섯째 묶음), 그때 착지 이펙트 `thorn2_token_01_buff`~`03_buff`가 그 칸에 그녀가 떠날 때까지; 9칸에도 재능 2의 칸 이펙트 `thorn2_buff` — 직선 길 칸은 배치 때, 9칸 중 나머지는 닿을 때 두 번째 `'roadTiles'` `cells`로 [추정·CN: 위 판정을 따름] — 자세한 것은 `fx.md` 「키트 이벤트의 공식 이펙트」의 引星棘刺 줄. [화면 미확인]
- 맹약 1단계 ALC-Y에는 재능 변경이 없다(특성만). 두 모듈은 오퍼레이터 구성 화면에서 다시 고를 수 있다(`public/js/ui/loadoutModel.js MODULES_PENDING_KIT` 비움). 재발 방지: `test/content/modules_2801.test.js`.

## 걷는 아군은 직업 마스크에 걸린다 (2026-12-04)

- 공식 클라에서 확인: 아군 선택의 직업 단계(`TargetOptions._VerifyAdvanced`, 선택자·검사기가 고급 옵션을 켜면 돈다)는 직업 마스크가 0이면 모든 아군을 받고, 캐릭터(오퍼레이터·소환물·장치)는 그 직군 비트가 마스크에 있을 때 받으며, 캐릭터가 아닌 아군은 마스크가 있으면 받지 않는다. 대상을 캐릭터로 읽는 검사기(`AdvancedCharacterValidator`, `OriginCostTargetValidator`)는 마스크와 상관없이 캐릭터 아닌 대상을 거른다. 라이타니엔 소환물 「한 마디」·「한 악부」(`enemy_9025_aclts`·`enemy_9026_acltm`)와 쉐라그 설산 거인(`enemy_9024_acsgnt`)은 적 자료로 만든 걷는 아군(`bonds/walker.js`, `walks`)이라 캐릭터가 아니다. 엔진의 한 곳: `targeting.js` `professionTakes(mask, a)`·`isCharacter(a)`.
- 고친 것(걷는 아군이 받던 효과): 벤델라(刺玫 `char_494_vendla`) 재능(土壤基肥改良)의 받는 치료 증가 대상과 S2(荆藤庇荫) 도발 대상 — 두 선택자 모두 마스크 639라 오퍼레이터만(소환물도 빠짐); 비나 빅토리아(`char_1019_siege2`) 재능(诸王的叹息) 피해 감소 — 검사기 마스크 767(오퍼레이터 + 소환물); 그라벨(`char_237_gravel`) 재능 방어력 — `OriginCostTargetValidator`; 스와이어(`char_308_swire`) 재능 공격력 — `AdvancedCharacterValidator`. 클로저 원군(위 「선발 추가 W·오올헤약·클로저」 줄, 마스크 767)은 그전에 고침.
- 더 고친 것(2026-12-04, 둘째 훑기): 스킬 프리팹 아군 대상 트리거(`skills.js _trigAllies`, 데이터 `cast.trig.prof`)도 `professionTakes`로 거름 — 지금 데이터의 마스크는 모두 639라 걷는 아군은 이미 빠졌고(TOKEN 비트 없음), 767 같은 마스크가 와도 빠짐. 프틸롭시스(白面鸮 `char_128_plosis`) 재능(技力光环) — 전역 오라 검사기 마스크 639라 오퍼레이터만(소환물·걷는 아군 빠짐); 쏜즈 더 로드스타 S1(度算浪波) 연금 유닛을 던질 아군 — 선택자 마스크 767(소환물은 받고 걷는 아군·장치는 빠짐)에 `_ignoreAllyTargetFree`라 孤立 아군도 고름. 규정 장비(CN 동적 능력 프리팹 `[uc]dynamicabilities`, 공식 클라에서 확인): 聚合急救箱(`act3autochess_equip_acarm136_ability`) — 검사기 고급 옵션·마스크 639라 오퍼레이터만; 莱塔尼亚小鼓(`acarm134`) — 검사기 쪽 7(아군·적·중립)·고급 옵션 없음·`_selfOption` EXCLUDE라 범위 안에서 쓰러진 아군·걷는 아군도 기력을 줌(전에는 적만). 둘 다 [추정·CN]을 걷음.
- 공식과 같은 것(둘째 훑기): 규정 맹약 聚合(`act3autochess_bond_doc_ability`)의 오라 검사기는 쪽 아군·마스크 1023이지만 고급 옵션이 꺼져 있어 직업·孤立·禁疗 검사가 돌지 않음 — 걷는 아군도 받음(전과 같음); 그래서 孤立 아군도 받게 고침(`bonds/nation/doc.js alliesInRange`, 전에는 `allySelectable`로 거름). 규정 장비·맹약의 다른 동적 능력은 적 쪽이거나 주인 하나에게 붙고, 전역 버프(`[uc]globalbuffs`)의 아군 쪽은 고급 옵션 + 639(오퍼레이터만)이거나 템플릿이 맹약·장치 표식으로 거름(주둔 15개는 아래 「규정 주둔」 줄); 템플릿의 아군 `CreateBuffInRange`(에기르 삼킴, 전투 시작 때)는 마스크 없음. 남은 폼(기물의 기본 폼 `_a`, 선발의 정예 폼 × 모듈 하나하나) 훑기에서 걷는 아군이 받은 효과는 프틸롭시스를 빼면 모두 위 첫 훑기 목록과 같은 오퍼레이터의 같은 효과 — 사일런스 더 패러디그매틱 모듈 BLS-X의 최대 HP(재능 1 오라, 마스크 0), 규정 투르두스(`char_4224_turdus`) S2(선택자 마스크 0)도 공식과 같음.
- 공식과 같은 것(마스크 0, 걷는 아군도 받음): 훑기에서 걷는 아군이 받은 효과는 모두 공식 선택이 마스크 0 — 틴맨 S2 구역(투사체 `AuraHitBehaviour`), 퍼퓨머 재능, 스즈란 S3, 시빌라이트 에테르나(`char_4134_cetsyr`) 특성 치료·S2/S3 고무(`FilterBuffTargetValidator`, `immune_to_encourage`만 거름), 쏜즈 더 로드스타 재능 2·S2 구역, 안젤리나 재능, 스카디 더 커럽팅 하트 S2/S3 고무·특성 치료, 에이야퍄들라 더 크비트 아스카 재능 2, 퀘르쿠스 재능, 사일런스 더 패러디그매틱 재능 1(S3 오라는 639이고 키트도 오퍼레이터만), 외드레르 재능 2, 아미야(의료) 재능, 나이팅게일 재능·S3, 하루카 S1 보호막, Mon3tr 소환물 재능. 거꾸로 공식이 마스크를 둔 쏜즈 더 로드스타 재능 1(639)·스카디 더 커럽팅 하트 재능 2(639)·시빌라이트 에테르나 재능 2(767)는 키트가 이미 걷는 아군에게 주지 않음(훑기에서 안 받음).
- 훑은 방법: 모든 기물·선발 오퍼레이터 × 스킬(`test/helpers/audio-sweep.js sweepCases`)을 10,5에 두고 둘레 11칸에 움직이지 않는 걷는 아군, 14초 동안 스킬을 쓰며 걷는 아군이 받은 버프·능력치 변화를 모음 → 위 오퍼레이터마다 EN 프리팹(charpack, `[uc]skills`, `[uc]projectiles`, 소환물 묶음)의 선택자·검사기를 읽음. 버프가 아닌 선택(바닐라 재능)은 훑기가 못 잡아 키트를 읽어 찾음.
- 늘지 않는 범위 상자(2026-12-06, 공식 클라에서 확인): 莱塔尼亚小鼓(`acarm134`)·聚合急救箱(`acarm136`) 동적 능력, 쏜즈 더 로드스타 S1(度算浪波) 선택자, S2(解构涌潮)의 두 선택자(적·칸), 재능 1(心相) 오라의 범위 상자는 `AutoLoadBoxRange`에 `_extendable` 꺼짐 — `PhysicsRange.UpdateExtend`가 공격 거리 늘림을 무시하고, 상자는 능력의 범위 id를 씀. 동적 능력(장비)의 범위 id는 유닛 초기화 때 한 번 정하는 기본 모드의 범용 능력 범위(`Unit.InitDynamicAbilities` → `Character.GetModeRangeId`: 고른 스킬이 그 모드에 범위를 넣으면 스킬 범위 — 쏜즈 더 로드스타 S3처럼 —, 아니면 재능의 범위 덮어쓰기, 아니면 기본 범위)이고 스킬이 도는 동안 바뀌지 않음(`Unit.UpdateAttackRange`는 모드의 공격·공격 트리거만 바꿈); 스킬 범위 id가 없는 스킬 능력은 기본 범위(`BasicSkill.AssignData`). 그래서 이 다섯은 늘림 없는 제 범위로 셈(엔진 `battle.ownRangeKeys`, `alliesInGrid(…, { own })`) — 전에는 늘어난 공격 범위·스킬 범위로 셈. 心相 오라 검사기는 `ignoreAllyTargetFree`라 孤立 오퍼레이터도 셈(`_selfOption` EXCLUDE — 자신은 빠짐). S2의 고르기(2026-12-06, 공식 클라에서 확인): 스킬의 `AbilitySelectableGroup`은 설정을 차례로 보며 능력이 준비되고 트리거가 대상을 찾은 첫 것을 쓴다(`_DoCastInternal`) — [0] `Token`(`RangedAttack`, 선택자 `AdvancedSelector` `_targetMotion` 1 = 지상 적만), [1] `Mark`(`ProjectileToTileAbility`, 자기 트리거라 늘 찾음). 그래서 시전 시작 때 범위에 지상 적이 있으면 그 적, 없으면(적이 없거나 공중 적뿐이면) 칸으로 던진다 — 전에는 지상 적이 없으면 공중 적에게 던졌음. 칸은 `TileSelector` `_filterType` 29 DIST_DES_FRONT_FIRST: 범위 칸을 정면과 이루는 각이 작은 차례, 같으면 먼 차례로 안정 정렬해 하나(`_DoFilter`, `_options`는 모든 칸을 받음) — 정면 칸이 있으면 정면 가장 먼 칸. Token은 타격 때 다시 고른다(`_selectTargetTiming` 1·`_selectTargetSource` 2): 대상이 살아 있으면 그 적, 쓰러졌으면 범위 상자를 그 적 자리로 옮겨(`PhysicsRange.DoFindTargets_DISPOSE`) 지상 적을 찾고, 없으면 그 적의 마지막 자리 칸으로(`RangedAttack` `_emitToInputRootTileWhenTargetIsInvalid`, 입력 위치는 타격 때 갱신) — 전에는 정면 가장 먼 칸. 상자를 옮기는 자리는 그 적의 칸으로 셈(키트 `op-thorn2.js`). 聚合 맹약 오라(`act3autochess_bond_doc_ability`, 2026-12-06, 공식 클라에서 확인)는 `_extendable` 켜짐: 같은 동적 능력 범위 id라 스킬이 도는 동안의 스킬 범위·키트가 덧붙인 칸은 따르지 않고, 공격 거리(속성 `ABILITY_RANGE_FORWARD_EXTEND`)만큼 늘어남 — 속성이 바뀌면 `Entity.OnAttributeDirty`가 붙은 능력 모두에 알리고 `AuraAbility.OnAbilityExtendUpdated`(붙을 때는 `AuraAbility.Reset`)가 범위의 `Range.UpdateExtend`를 부름. 스킬 블랙보드의 `ability_range_forward_extend`도 이 속성이다: 스킬 프리팹의 `ActiveBuffAbility` 버프가 `attributeType` 15를 블랙보드에서 읽어 유닛에 건다(수르트 S2·아르케토 S3·헬라그 S3·팔라스 S2·위디 S2·패신저 S2 스킬 프리팹에서 봄). 그래서 오라는 제 범위 + 버프의 공격 거리 + 도는 스킬의 블랙보드 늘림(엔진 `battle.ownRangeKeys(u, { extend: true })`, `battle.attackDistance`) — 전에는 스킬 범위·덧붙인 칸까지 셈.
- 염우도 캐릭터가 아니다(2026-12-24, 공식 클라에서 확인): 염우(炎佑 `enemy_9012_acloon`)의 프리팹 뿌리도 `Enemy`라 걷는 아군과 같이 직업 마스크와 캐릭터 검사기에 걸린다 — 우리 소환물 자료가 직군 TOKEN·코스트 0으로 적어 `isCharacter`(전에는 `walks`만 봄)가 캐릭터로 받았음. 이제 적 자료로 만든 아군(`defId`가 `enemy_`로 시작, `targeting.js ENEMY_RECORD`)은 모두 캐릭터가 아님. 염우는 孤立이라 孤立을 거르는 선택(그라벨·스와이어·비나 빅토리아 재능, 에이야퍄들라 더 크비트 아스카, 클로저 원군)은 전에도 닿지 않았고, 바뀐 것은 孤立도 고르는 둘: 쏜즈 더 로드스타 S1(度算浪波, 767 + `_ignoreAllyTargetFree`)이 범위 안 염우에게 연금 유닛을 던지지 않고, 규정 주둔의 범위 안 배치 사건(`act3autochess_gar_event_onstart_inrange`, `Character.OnLocate`만 부름)이 염우의 등장을 세지 않는다. 클로저 원군(`op-closur.js`)의 `walks` 검사도 `isCharacter`로 바꿈(동작 같음).
- 테리토리야(国度 `char_4246_dminon`) S3(无人的国度) 버프도 마스크 0이라 걷는 아군이 받는다(2026-12-26, CN 버프 템플릿 `dminon_s_3[ally]`).
- 규정 주둔(특질)의 범위(2026-12-10, 공식 클라에서 확인 — CN 프리팹 `[uc]globalbuffs`·`[uc]dynamicabilities`와 버프 템플릿):
  - 전역 버프 15개(`act3autochess_gar_effect_*`·`gar_event_*`)는 `_options`에 고급 옵션이 없지만 룬 `env_gbuff_new_with_verify`가 카드 id로 걸러(`LGlobalBuffNewWithUnitVerify.UnitVerify` → `Rune.Verify` → `VerifyCharacterCardUid`) **그 기물 하나에만** 붙는다 — 다른 아군·걷는 아군·소환물에는 안 붙고, 우리와 같음.
  - 그 템플릿이 범위의 아군을 고르는 효과 셋(SP `…addsp_inrange`, 능력치 `…attrbybond_inrange`, 중첩 상한 `…bondstackmax`)은 `CreateBuffInRange`가 쪽 아군·카테고리 DEFAULT·고급 옵션 켜짐·직업 마스크 0으로 고른다: 소환물·걷는 아군도 받고, 孤立 아군과 분류 TRAP_OR_ITEM 소환물·장치는 빠지며, 플레이어는 안 본다(한 전장의 동료 오퍼레이터도 받음). 아무도 빼지 않으므로(`_excludeTarget` 꺼짐) 주인도 든다 — 비비아나의 중첩 상한은 문구가 「其他」여도 주인 자신의 상한도 올린다. `bond_id`·`filter_bond_ids`가 있으면 맹약이 없는 소환물·걷는 아군은 빠진다. `garrisons/effects/triggered.js rangeAllies`(전에는 주인 플레이어의 오퍼레이터만, 孤立도 받음).
  - 동적 능력의 오라 중 범위 안 배치(`…onstart_inrange`)와 미즈키의 감속(`…attackslow_inrange`)은 검사기에 마스크 639가 적혀 있으나 고급 옵션이 꺼져 있어 직업·孤立 검사가 안 돈다: 소환물·걷는 아군·孤立·동료도 듦(`garrisons/shared.js auraTakes`). 배치 사건(`ON_OWNER_LOCATE`)은 `Character.OnLocate`만 부르므로 소환물의 배치는 세고 걷는 아군의 등장은 안 센다. 수면·기절 진입(`act2autochess_gar_event_allyenemy_sleepstun_inrange`)과 탄약 소비(`act1autochess_gar_event_consume_ammo`)는 고급 옵션 + 639라 오퍼레이터만 — 전과 같음.
- 재발 방지: `test/content/walker_profession_mask.test.js`, `test/content/garrisons_act3.test.js`(규정 주둔의 범위), `test/content/items_act3_battle.test.js`(늘지 않는 범위 상자), `test/content/kits_t5.test.js`(쏜즈 더 로드스타 S2의 고르기), `test/content/bonds_act3.test.js`(聚合 오라의 범위).

## 모듈 재능의 유닛 모드 (2026-12-24)

- `battle_equip_table`의 모듈 재능 후보에 있는 `validModeIndices`는 게임 모드가 아니라 그 오퍼레이터 프리팹의 **유닛 모드 번호**(기본 0, 스킬 모드 1…)다. 공식 클라에서 확인: `UniEquipUtil.ReplaceTalentPrefab`은 후보의 `prefabKey`와 이름이 같은 재능을 모듈 재능 프리팹으로 바꾸는데, 뿌리 재능은 목록이 비었거나 그 재능의 부모 모드 번호(없으면 −1)가 목록에 있을 때만 바꾸고, 바꿀 재능이 하나도 없으면(새 재능) 목록에 든 모드마다(빈 목록 = 모든 모드) 그 모드 아래에 재능 `e<prefabKey>`를 새로 붙인다. 위수 협의만의 갈래는 없다 — 모듈을 낀 유닛이면 어느 콘텐츠에서나 같다.
- 값이 있는 후보는 셋(2026-12-24 표). 우리 키트는 모드별 갈래를 따로 읽지 않고 한 블랙보드로 읽으며(`moduleBb`, 재능 병합), 지금은 그것으로 맞다:
  - 위 `char_2026_yu` PRP-X `uniequip_002_yu` 2·3단계: 파트 2(`prefabKey` 20, 모드 `[3]` = S3)와 파트 3(21, 모드 `[0,1,2]`)은 수치가 같고(3단계 4명·×1.14) 프리팹만 다르다. 20은 인원 검사기(`ProfessionCntToggleChecker`, 마스크 639) 아래 전역 오라(`GlobalAuraAbility`, 아군·마스크 639·孤立도 받음·자신 포함)가, 21은 같은 검사기 아래 자신에게만 버프 `yu_e_002[t]`(템플릿 `damage_scale[target_in_fire_break][magic]`: 대상이 작열 폭발 회복 중일 때 마법 피해 배율)를 준다. 한 번에 한 모드의 것만 붙어 있고 버프 키도 같아(최대 1중첩) 겹치지 않는다. 키트(`op-yu.js`)는 배율을 한 번만 곱하고, S3 모드일 때만 같은 플레이어의 모든 오퍼레이터에게 넓힌다 — 같음.
  - 치우바이 `char_4082_qiubai` `uniequip_003_qiubai`의 숨은 재능(`prefabKey` −1, `[0,1,2]`): 그녀의 모드는 셋(기본·S2·S3)뿐이라 모든 모드다. 프리팹은 범위 상자 오라(`AuraAbility`, 지상·공중 적)로 범위 안 적마다 `qiubai_e_003_tr[mark]`를 붙이고, 그 버프의 시작·끝이 주인의 `qiubai_e_003_tr[self]` 셈을 ±1 한 뒤 바로 다시 판정한다: 셈 ≥ `cnt`(2)이면 공격 속도 +`attack_speed`(12), 아니면 그 버프를 끝냄. 고친 것: 키트가 0.25초마다 보고 0.4초짜리 버프를 갱신하던 것을(최대 0.25초 늦게 켜지고 0.4초까지 남음) 매 틱 켜고 끄게 함(`op-qiubai.js`).
  - 아 `char_225_haak` `uniequip_003_haak`(`[0]`)은 이 서버 데이터에 없다.
- `tools/build-data.mjs`는 이 칸을 읽지 않는다(읽는 코드가 없음). 모드별 갈래의 수치가 서로 다른 모듈이 생기면 그때 키트가 모드를 갈라 읽어야 한다.
- 재발 방지: `test/content/kits_alt_t6.test.js` 「module 仇白 欲雪时…」(첫 틱에 켜지고, 적이 하나로 줄어든 틱에 꺼짐).

## 선발 추가 아프리사 (2026-12-29, 관리자 결정)

- 결정·데이터: 아프리사(`char_4229_aphris`, 6성 캐스터 — 폭격 술사)를 맹약 하반기와 규정의 선발에. 소환물은 「중계기」(`token_10070_aphris_pc`, 손패에서 방향을 정해 배치). 맹약은 협동(컬럼비아에 핵심 맹약이 없음).
- 키트(`server/sim/content/kits/ops/op-aphris.js`): upstream 키트를 가져와 공식 클라에서 확인한 값으로 고쳤다.
  - 사거리(`AphrisRange`): 데이터 칸이 아니라 자기 칸에서 앞으로 한 칸씩 뻗는 길. 칸 수는 5-1과 같고, 칸이 남아 있을 때 다음 칸에 자기 중계기가 서 있으면 +2칸하고 그 방향으로 꺾인다. 이미 지난 칸·맵 끝에서 끝난다. 적은 칸 위의 유닛으로 고른다(충돌 원 아님, 프로필 `rangeTiles`).
  - 공격(`AphrisMeleeAttack`): 길이 k번 꺾인 뒤의 적은 0.05초 × k 뒤에 맞는다(프로필 `hitLater` — 같은 시전의 뒤 타격이라 시전이 끊기면 안 나감).
  - S2: 0.167초 뒤부터 0.5초마다, 길이 제한 없이, 아군 오퍼레이터에서도 꺾인다. 재능 2는 자기도 받는다. 기절·빙결·수면이면 스킬 상태가 끝나 채널과 스킬도 끝난다. 다만 첫 타 전(선딜)에는 끊기지 않아 첫 타를 치고 끝난다(공식 클라에서 확인: `CastSkill.get_stateUninterruptible` — `_uninterruptibleOnAbilityPredelay` 1이면 능력의 `isPredelay`, 자료 `cast.keepPre` → sim.md 「주문 전에는 안 끊기는 시전」; 전에는 기절 중에도 8초 내내 쐈다).
  - S3: 3초 충전 뒤에 공격력·공격 간격이 바뀐다. 꺾인 길을 여러 번 때려도 공격 한 번이 탄 하나(`AbilityEventCounter`의 `_ignoreTriggerOnce`가 꺼짐). 마지막 탄은 그 공격의 시전이 끝나야 스킬이 끝난다(`_resetAfterEnd`: `ON_CAST_END`에 되돌릴 준비 → `CastSkillWithLimitTimes.OnTick`이 끝냄). 그래서 마지막 탄의 둘째 타격도 들어간다. 모든 탄약 스킬의 규칙은 `sim.md` 「탄약 스킬의 끝」.
- [추정·서버] S3가 주는 중계기 2개(`token_recharge_cnt`)는 쓰지 않는다: 자동 전투는 플레이어가 놓은 것만 재배치한다.
- 소리: `audio.md` 「선발 아프리사 소리」. 이펙트: `fx.md` 「아프리사의 꺾이는 선」. 클립(S3 충전, 아래로 배치한 S1): `render.md` 「충전으로 여는 스킬」.
- 시험: `test/content/op_aphris.test.js`(실제 경기 경로 포함).

## 선발 추가 린 (2026-12-29, 관리자 결정)

- 결정·데이터: 린(`char_4080_lin`, 6성 캐스터 — 진법 술사)을 맹약 하반기와 규정의 선발에. 맹약은 염(용문). 소환물 없음. 한국어 문구는 KR 공식 표.
- 키트(`server/sim/content/kits/ops/op-lin.js`): upstream 키트를 가져와 공식 클라에서 확인한 값으로 고쳤다.
  - 재능 1의 유리벽(`lin_t_1`): `BlockDamage`의 고정값(`_useFixedValue`)이라 HP 막대의 보호막이 아니다. 피해 한 번마다 200까지 막고 닳지 않는다(버프 `blockFixed`, `damage.js absorbShields`). 우선도 HIGH라 횟수형 보호막보다 먼저 막는다. 200을 넘으면 넘은 만큼 들어오고 깨진다. 취소된 타격(회피)은 막지도 깨지도 않는다.
  - 깨질 때: 피해가 HP에 닿기 전에 둘레(린의 지금 공격 범위, 지닌 유닛 중심)의 적을 기절시키고, 마법 피해는 그 버프의 첫 틱(`ON_BUFF_LATE_ENABLE`)에 들어간다. 그래서 쓰러지는 타격에도 터진다. 8초(PLX-Y 3단계 6초) 뒤에 다시 생긴다.
  - S2: 린을 뺀 범위 안의 아군(소환물 포함)마다 린별로 하나씩. 범위를 벗어나면 사라지지만 깨진 뒤의 시계는 남고, 스킬이 끝나면 모두 지워진다.
  - S3(`lin_t_1_s_3`): 문턱 ×2 / ×2.5, 우선도 DEFAULT. 깨지는 것은 능력(`lin_t_1_s_3[common]`)이라 다음 틱에 터진다(PRTS 「伤害应用后」). 쓰러지는 타격에는 터지지 않는다. 공격으로 적을 쓰러뜨리면 0.2초 뒤(`lin_t_1_s_3[refresh]`)에 서 있는 유리벽은 터지고 남고, 깨져 있으면 바로 생긴다.
  - 재능 2: 유리벽이 다 막은 타격에도 굴린다(`BuffContainer.OnTakeDamage`는 취소된 피해에도 모든 버프를 돌림).
- S1은 전환형이라 배치마다 한 번 켜고 유지한다(PRTS 卫戍协议/帮助). 끝 클립 `Skill_1_End`는 나오지 않는다.
- 이펙트·소리: 유리벽 `lin_buff_01`(상태 `lin:glass`), 막음 `lin_block_01`, 깨짐 `lin_passive_range_01`(S3 `_02`)·`lin_passive_hit_01`, 소리 `lin_t_1[audio]`. S3 공격 클립 셋의 시전 이펙트는 공격마다만 나온다(fx.md 「공격 묶음의 시전 이펙트」). [화면 미확인]
- golden: 새 선발의 줄은 새 전투에서 시작한다(`tools/golden.mjs DIY_OPENS_BATTLE`) — 자리가 남은 앞 전투에 섞이면 저장된 전투가 움직인다.
- 시험: `test/content/op_lin.test.js`(실제 경기 경로 포함).

## 선발 추가 티폰 (2026-12-29, 관리자 결정)

- 결정·데이터: 티폰(`char_2012_typhon`, 6성 스나이퍼 — 공성사수)을 맹약 하반기와 규정의 선발에. 맹약은 협동(사미는 핵심 맹약이 없음). 소환물 없음. 한국어 문구는 KR 공식 표.
- 키트(`server/sim/content/kits/ops/op-typhon.js`): upstream 키트를 가져와 공식 클라에서 확인한 값으로 고쳤다.
  - 재능 1(`typhon_t_1`): 공격마다가 아니라 피해 계산(`ON_CALCULATE_DAMAGE`)마다 한 중첩 — S2의 두 화살이 하나씩. 그 피해부터 적용되고, 회피된 타격도 쌓는다. S3에서는 화살비가 떨어질 때만(`typhon_s_3[t_1_flag]` 0.03초).
  - 재능 2(`typhon_t_2[first_damage]`): 피해 계산에서 표식·배율·정지를 함께 건다. 회피된 타격도 표식을 쓰고 정지를 건다. 시전 전에 쏜 화살이 스킬 중에 맞아도 쓴다.
  - 모듈 SIE-X(`typhon_trait_e`)·SIE-Y(`typhon_e_003_tr`): 거르기가 없어 S3 화살비에도 곱한다(upstream은 일반 공격만). ISW-A는 통합 전략 전용이라 능력치만.
  - S2: 기절은 피해보다 먼저(`_activeBuffs`). 배치 뒤 첫 사용은 20초, 그 뒤는 끝나지 않음.
  - S3: 모드가 바뀌며 공격이 바로 준비되고(`_restartFSM`), 조준하는 1.05초 동안 공격하지 않는다(`typhon_s_3[Disarmed]`). 표식(반경 1.3)이 0.2초마다 적에게 `typhon_s_3[flag]`(0.21초)를 걸고, 공격 대상은 그 가운데 가장 무거운 적. 화살은 0.1초마다 무작위 적을 고르고(0.7초 안에서 4발까지) 0.23초 뒤 피해와 기절을 준다. 취소된 피해면 기절은 없다.
- 데이터 도구: 시전 클립이 없는 능력(S2의 둘째 화살 `S2SecondShot`)의 투사체는 그 모드의 공격 클립에서 나간다(`tools/build-data.mjs throwClip`). 스킬 트리거 정렬 27(MASS_DES)을 `targeting.js trigFirst`가 안다.
- 이펙트·소리: 표식 `typhon_skill_03_mark_01`·`_02`, 화살 `typhon_skill_03_hit_01`·`_02`, 재능 1 `typhon_buff_01`, 화살비 소리 `s3_hit_audio`. [화면 미확인]
- S2 둘째 사용부터의 모드 `S2+` 클립: `render.md` 「둘째 시전부터 다른 모드」.
- 시험: `test/content/op_typhon.test.js`(실제 경기 경로 포함).
