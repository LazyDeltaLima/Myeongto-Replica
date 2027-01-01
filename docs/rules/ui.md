# 화면 UI

## 디자인 원칙 (관리자 결정 2026-11-20)

UI를 만들거나 고치는 사람이 모두 같은 기준으로 만들게 하려고 정한 원칙이다. 만드는 사람마다 결과가 달랐고, 같은 지적(정렬, 높이, 부품 재사용, 색)이 매번 관리자에게서 나왔다. 이미 있는 화면은 그 화면을 고칠 때 이 원칙에 맞춘다(관리자 결정 2026-11-20: 한꺼번에 소급하지 않음).

### 부품을 만드는 세 단계

부품(판·단추·꼬리표·아이콘·목록 칸)마다 아래에서 먼저 맞는 단계를 고른다. 시안 설명과 PR 설명에는 부품마다 단계와 근거(프리팹·노드 이름 또는 따른 우리 부품)를 적는다.

1. **공식 프리팹을 쓴다.** 그 화면·부품에 맞는 공식 프리팹이 있고, 위수협의가 실제로 그 프리팹을 쓰는 경우다(바깥 화면 `autochessouter`, 전투 `autochessbattle`, 공용 `autochesscommon`, 시즌 테마 묶음). 그 스프라이트와 프리팹 숫자를 그대로 쓴다.
   - 크기·자리·글자 크기·색·정렬은 `tools/local-extract/ui_inspect.py layout` 값을 `--ui-u` 단위(공식 1280×720 캔버스의 1단위, `css/hud-art.css` 머리)로 옮긴다. 눈대중이나 머리로 푼 RectTransform 값은 쓰지 않는다.
   - 스프라이트의 9-slice 테두리와 preserveAspect는 프리팹 그대로 둔다. 웹 PNG는 투명 여백을 잘라 낸 텍스처라서 sprite rect와 텍스처 크기를 비교해야 한다(`ui_inspect.py sprites`).
   - 흰 스프라이트는 바탕으로 깔지 않는다. 프리팹 Image의 색을 입히거나 `mask-image`로 쓴다.
2. **비슷한 공식 부품을 CSS로 옮긴다.** 그 화면이 공식에 없거나 그 부품이 공식 화면에 없지만, 같은 역할의 공식 부품이 있는 경우다. 그 부품의 치수·색·글자·그림자를 CSS로 옮긴다.
   - 찾는 순서는 같은 묶음의 다른 화면 → 위수협의의 다른 묶음 → 게임 공용 UI다.
   - 아이콘은 공식 스프라이트를 `mask-image`로 빌린다.
   - 본보기: 협의 선택의 규칙·인원 줄 `.rtrack`(`css/screens/room.css`)은 공식 난이도 선택 창의 매칭 범위 스위치(`range_bg`·`range_selectbg`)를 옮긴 것이다.
3. **우리 CSS를 따른다.** 참조할 공식 부품도 없는 경우다. 우리 공용 부품(`js/ui/components.js`의 `Button`·`Icon` 등, `css/components.css`)과 `css/theme.css` 토큰을 쓰고, 가장 가까운 우리 화면 하나를 정해 크기·간격을 따른다.
   - 새 색, 새 단추 모양, 새 그림자는 만들지 않는다. 꼭 필요하면 토큰을 먼저 더한다.

모든 단계에 공통: 공식 그림은 선택 자료다(`public/assets/`는 git 밖, DESIGN §13). 1단계로 만든 부품도 그림이 없을 때는 2·3단계 CSS로 같은 자리와 크기가 나와야 한다. 그림은 그림이 있을 때만 붙는 상위 클래스(`.has-hud-art` 등, `js/ui/hudArt.js`) 아래에서 얹는다.

### 같이 지키는 것

- **있는 부품을 먼저 쓴다.** 같은 개념은 모든 화면에서 같은 부품으로 그린다(장비 알약, 박사 이름 뒤 「#번호」 `doctorNo`, 나가기 단추, 범위 트랙). 새로 그리기 전에 다른 화면에 같은 것이 있는지 찾는다. 지난 지적: 팀원 정보 창의 장비 알약을 새로 그림, 대기실 나가기 단추가 브리핑의 단추와 다름.
- **맞춤선을 맞춘다.**
  - 한 판 안의 왼쪽 시작선은 하나만 둔다.
  - 나란한 단추·카드는 높이를 맞추고, 같은 역할이면 폭도 맞춘다(`grid` `1fr 1fr`).
  - 다른 곳의 폭과 같아야 하는 폭은 변수 하나로 묶는다(본보기 `--hub-side-w`).
  - 패딩은 위아래·좌우를 대칭으로 둔다.
- **색을 아낀다.** 공식 바깥 화면은 어두운 평면에 강조색 하나다.
  - 색은 뜻이 있을 때만 쓴다: 민트는 고름·진행, 금색은 값, 빨강은 위험·끝내기, 등급 색은 등급에만.
  - 채팅의 민트는 그대로 둔다(머리 글·아이콘, 접힌 단추 아이콘, 떠 있는 줄 왼쪽 테, 내 이름; 글자 기호 「–」·「ⓘ」도 그대로, 관리자 결정 2026-12-23).
  - 항목마다 다른 색 바탕, 알약 속 알약, 그라데이션·빛 번짐, 이모지 아이콘은 쓰지 않는다(관리자 지적 2026-11-08, 배지가 「생성형 AI 느낌」).
  - 아이콘은 공식 스프라이트를 먼저 쓰고, 없으면 우리 SVG 아이콘(`Icon`)을 쓴다.
- **글자가 잘리지 않게 한다.**
  - 가장 긴 언어(한국어·영어)로 확인한다.
  - 짧은 낱말이 든 가로 줄은 `white-space: nowrap`을 준다(아래 「한국어 줄바꿈」).
  - 넘치는 글은 그 부분에만 스크롤을 둔다. 그림·이름·단추까지 한 스크롤 상자에 넣지 않는다.
- **문구에 em dash와 사족을 쓰지 않는다**(관리자 결정 2026-12-07, 모든 언어의 화면 문구: 중국어 원문, `en.json`, `ko/*.json`). 「생성형 AI 느낌」이 강하다는 지적이다.
  - em dash `—`는 쓰지 않는다. 일반 대시 `-`는 써도 된다.
  - 항목을 잇는 가운뎃점 `·`도 피한다(글 중간에 마구 쓰인 것이 이유라, 줄 앞 글머리표 `•`는 써도 된다). 대신 글에 맞게 쉼표, 빗금 `/`, 소괄호 `( )`, 대괄호 `[ ]`, 문장 나누기를 골라 쓴다(본보기: 결정 라운드 설명 줄 「물자 보급: I–IV 등급 장비 / 비밀 상점: …」).
  - 공식 녹화를 따라 그린 맹약 입장 장면 그림 속 장식 글 「ALLIED OPERATIONS ·」(`ui/allianceScene.js`)의 끝 점은 항목을 잇는 점이 아니라 글 끝의 장식이라 둔다 (추론: 공식 녹화의 그 글 끝 점은 다시 안 봄). `lobby.css`의 효과 줄 글머리 `content: '·'`도 줄 앞 글머리라 둔다.
  - 덧붙이는 말(사족)을 넣지 않는다. 본보기: 같은 설명 줄 끝의 「— 둘 다 무료」를 뺐다(카드 문구가 이미 말함).
  - 지금 있는 문구는 한꺼번에 고치지 않는다. 그 문구를 쓰는 부품을 고칠 때 같이 고친다.
- **상태를 다 정한다.** 기본·hover·눌림·고름·꺼짐을 모두 정한다. 공식에 고름·꺼짐 스프라이트가 있으면 그것을 쓴다(1단계). 공용 `Button`의 `ghost`(글자 단추)는
  꺼지거나 요청 중이어도 바탕·테두리 없이 글자만 흐려진다(관리자 결정 2026-12-22, `css/components.css .btn--ghost:disabled`).
- **휴대폰에서 겹치지 않게 한다.** 가로 휴대폰(844×390 등)에서 부품이 서로 겹치지 않아야 한다.
  - 터치 화면에서 누르는 영역(터치 영역)은 44×44 CSS px 이상이다(`css/devices.css` `--tap-min`). 근거는 Apple HIG의 최소 누름 영역 44pt와 WCAG 2.5.5(AAA)의 44px이다. 이 값은 누르는 영역의 크기이고 보이는 단추의 크기가 아니다(Material Design도 누름 영역 48dp와 보이는 크기를 나눈다).
  - 보이는 크기는 공식대로(공식에 없는 부품은 그 화면의 이웃 부품에 맞춰) 두고, 보이지 않는 터치 영역(`devices.css` 「touch targets」 목록이나 `.tapx`)으로 넓힌다. 터치 화면이라고 보이는 `height`·`min-height`를 `--tap-min`으로 키우지 않는다. 가로 휴대폰(높이 390 px)에서 44 px은 화면 높이의 11 %가 넘어, 키운 부품만 두꺼워지고 이웃 부품과 높이가 들쭉날쭉해진다(maintainer decision 2026-12-19). 이미 보이는 높이를 키운 화면은 그 화면을 고칠 때 되돌린다.
  - 촘촘한 목록·메뉴 항목·스테퍼처럼 44 px 터치 영역이 이웃의 터치 영역과 겹칠 수밖에 없는 곳은 겹치지 않는 만큼만 넓힌다. 그래도 44 px에 못 미치면 24×24 CSS px 이상(WCAG 2.2 2.5.8, AA)으로 두고 측정 spec의 `tap.except`에 이유를 적는다.
  - 터치 영역이 이웃 단추 위로 넘어가지 않게 넓힐 방향(`--tap-w`·`--tap-h`·`--tap-top`…)을 정한다(아래 「휴대폰 화면 조정」).
- **숫자로 확인한다.** `tools/ui-check.mjs measure`(잘린 글자, 이웃 칸 높이, 가운데 맞춤, 패딩 대칭, 깨진 그림, 터치 칸)를 돌리고, 공식 화면이나 시안이 있으면 `compare`도 돌린다.
  - 터치 칸 검사는 spec의 `touch: true` 보기마다 저절로 돈다. `roots` 아래 누르는 요소(button·a·input·select·`[role=button|switch|tab|…]`·`.tapx`)의 터치 영역이 가로나 세로로 `--tap-min`보다 작으면 실패다. 터치 영역은 자기 상자와 절대 배치 `::before`·`::after`를 합치고, 그것을 자르는 조상의 `overflow`로 자른 것이다(화면 가장자리는 자르지 않음). 스크롤 목록에 반쯤 가려 작은 것은 `scroll`로 따로 낸다.
  - 알고 두는 것은 spec `tap.except`에 `{ sel, why }`로 적는다. 이웃 단추와 겹치는지는 이 검사가 아니라 `test/ui/devices.e2e.test.js`가 본다.

### 공용 드롭다운 (관리자 결정 2026-12-18)

- 고르는 칸은 네이티브 `<select>` 대신 공용 부품 `Dropdown`(`ui/components.js`, 모양 `css/components.css` 「dropdown」) 하나로 쓴다. 네이티브 `<option>`에는 그림을 넣을 수 없어서다(맹약 아이콘, 티어 칩). 공식 위수협의에 드롭다운이 없어 3단계(우리 CSS)이고, 단추는 옛 오퍼레이터 설정 맹약 필터(`.lo-select`)의 모양, 펼친 목록은 툴팁과 같은 판이다.
- 쓰는 곳: 커스텀 규칙 프리셋, 오퍼레이터 설정 필터 줄의 맹약(「핵심 맹약」/「부가 맹약」 묶음 머리 — 커스텀 규칙 맹약 탭과 같은 순서·이름, 항목 앞 맹약 아이콘), 목록 줄의 잠재능력·육성도(작은 크기 `size="sm"`).
  선발 프리셋 고르기(3/3 선발 편성 확정의 프리셋 상자, `screens/bandDraft.js PresetPicker`, 관리자 결정 2026-12-20): 항목 앞 맹약 아이콘(프리셋 없음 = 회색 아이콘, 본 판에서 금지 = 공식 `img_bond_banned` 겹침 — 금지여도 고를 수 있어 `off`가 아님), 「프리셋 없음」 − 글리프. 「이 전략에 기억」 체크 상자는 `accent-color` 민트. 재발 방지: 시험 `test/ui/diy-choose-preset.e2e.test.js`(항목은 `.dd-list [role="option"][data-value]`).
  타이틀·설정의 언어 고르기(언어가 다섯 개 이상일 때, `ui/lang.js LangToggle`)와 콘솔 라운드 탭 「완성 보드」의 맹약(`ui/consolePanel.js`, 항목은 `bondDropdownItems`)도 같은 부품이다(관리자 결정 2026-12-22). 언어 항목은 `lang`·`title`을 갖는다(자국어 글꼴, 영어 이름 도움말). 언어 단추는 그 줄의 높이·글자를 그대로 쓰고, 휴대폰에서 단추가 목록 글자보다 좁으면 목록만 넓어진다(`.dd-list.lang-list { min-width: max-content }`, 아래 「단추 폭 = 목록 폭」의 예외: 타이틀 단추의 보이는 크기를 안 키움, 관리자 결정 2026-12-22).
- **바깥 누름으로 닫히는 판 안의 드롭다운**: 목록이 `<body>`에 있어 판의 바깥 누름 처리기가 항목 누름을 「바깥」으로 보고 판을 닫으면 고르기가 사라진다. 처리기의 「안」에 목록을 넣는다 — 그 판의 목록만이면 `listClass`로 표시(콘솔 `cxp-dd`), 아니면 `.dd-list`(오퍼레이터 설정 덱 보기의 「筛选」 팝오버).
- **단추 폭 = 펼친 목록 폭.** 단추는 네이티브 `<select>`처럼 가장 긴 항목이 안 잘리는 폭 이상이다(항목마다 보이지 않는 사본이 폭을 잡는다, 굵은 글자 기준). 자리가 좁아 단추가 그보다 좁을 때만 목록 글자가 말줄임으로 끝난다. 작은 크기는 줄의 열 폭이 정해져 있어 글자만으로 폭을 잡고, 목록의 여백·✓을 단추의 여백 합과 같게 줄였다.
- 목록은 `<body>`에 띄운다(창의 overflow·transform에 안 잘림). 아래에 다 들어가거나 아래가 더 넓으면 아래, 아니면 위로 펼친다. 높이는 남은 화면과 6.4rem 중 작은 것, 고른 항목이 가운데 오게 스크롤한다.
- 키보드: 위·아래·Home·End로 옮기고 Enter·Space로 고른다. Esc는 창의 Esc보다 먼저 목록만 닫는다. Tab, 바깥 누름, 목록 밖 스크롤, 화면 크기 바뀜에도 닫힌다. 터치 화면에서도 목록 항목은 데스크톱과 같은 높이이고(`max(.36rem, 24px)` — 항목끼리 붙어 있어 44 px 터치 영역으로 넓히면 이웃의 누름을 가져가므로, 촘촘한 칸 예외로 24 px 이상 + 측정 spec `tap.except`, 관리자 결정 2026-12-20), 단추는 보이는 크기 그대로 `devices.css` 터치 영역 목록에 들어 있다(옆으로는 넓히지 않음).
- 시험이 고르는 법: 단추(`data-cult`·`data-testid` 같은 `data-*`와 `data-value`가 단추에 붙음)를 누르고 `.dd-list [role="option"][data-value="…"]`를 누른다. 근거·시안: 관리자 노트(공용 드롭다운 시안).

## 전투 포기 (관리자 결정 2026-11-18, PR #21)

- 전투 중 준비완료와 동일한 우측 상단 자리에 「전투 포기」. 준비완료 단축키로는 실행하지 않는다.
- 개인 전장은 확인창을 거쳐 이번 내 전투만 포기한다. AI와 함께 싸우는 전장에 사람 한 명만 남은 경우도 확인창을 쓴다.
- 공동 전장은 해당 전장에 참여하는 사람 전원 동의. AI·AI 위임 중인 자리·관전자·다른 전장의 플레이어는 투표하지 않는다.
  배너는 재시작 투표와 같은 공용 부품 `MatchVoteBanner`(`ui/restartVote.js`, 제목·설명·아이콘·`onVote`를 받음)라 디자인이 같다(금색 배너·참여자 아이콘·동의 수·남은 시간·반대/동의·제안자 취소).
  투표 중 전투는 계속하고, 반대·30초 만료·취소·접속 끊김·투표자 구성 변경 시 포기하지 않는다. 리방 투표와 겹치면 그 아래 줄에 표시한다.
- 살아 있는 적과 아직 등장하지 않은 적을 누수로 처리하며, 이미 얻은 처치·자금·층수는 보존한다. 연합방어와 생명 차감은 기존 규칙을 따른다.
  보스전도 동의한 전장만 종료한다. 다른 전장은 계속 싸우며, 공유 보스/생명 및 최종 승패 규칙은 그대로 적용한다.
- 경기 규칙(투표자·누수·연합 방어·보스 전장)은 `sim.md` 「전투 포기」.
- 구현: `ui/surrender.js`, `match/surrender.js`. 브라우저 확인: `test/ui/surrender.e2e.test.js`(개인 확인/취소·공동 동의/반대/취소·전장 외 인원·폰 배치·리방 동시 표시).

옛 `docs/LOCAL-PATCH.md`에서 2026-10-09에 나눈 파일이다. 옛 절 이름은 `docs/LOCAL-PATCH.md` 색인에서 찾는다.
본문의 「캡처 N」·「KR 캡처 N」·「이미지 N」은 관리자가 준 공식 화면 캡처 묶음(비공개)의 번호다.

## 콘솔 모드 (2026-11-15; 옛 「게임 내 디버그 패널」 2026-10-06을 합침)
단독 시뮬레이션에서만 켜는 게임 안 콘솔(관리자 요청·결정 2026-11-15). 옛 로컬 디버그 패널을 넓혀 합쳤고(관리자 결정 2026-11-15: 로컬 디버그
모드에선 협동 방에서도 같은 콘솔 패널), 운영 서버에서도 누구나 단독 방에서 켠다. 공식 게임에 없는 기능이다.
- **켜기**: 단독 대기실 「오퍼레이터 설정」(`LoadoutButton`) 오른쪽 「콘솔 모드」 버튼(같은 모양, 켜면 민트 — 관리자 결정 2026-12-22, 그 전 주황; `ui/consoleToggle.js`) → `room.setConsole { on }`
  (`server/local-patch.js setConsole`: 단독 방의 자기 자리만, 판 시작 전만, 협동 방은 `BAD_TARGET`). 방 상태 `room.state.console`(방의 다음 판들에도
  남음, 서버를 옮기는 대기실 인계 `roomSnapshot`/`adoptRoom`도 들고 감). 켜면 브리핑에 한 줄, 위 「1인 전용」 옆에 「CONSOLE」. 규칙(클래식·캐주얼·
  사용자 지정)과 따로 켠다. 판 시작 때 `localPatch.onMatchCreate`가 `match.console = true`(판 동안 고정, 판 도중 켜고 끄기 없음).
- **누가 쓰나** (`server/local-console.js consoleAllowed`·`consoleIntent`, 문 하나): 콘솔 판의 사람 자리, 또는 로컬 디버그 모드의 모든 사람 자리.
  그 밖의 `con.*`는 `BAD_MSG`(서버는 패널을 믿지 않음). **로컬 디버그 모드** = `SP_DEBUG_PAGE=1` 또는 올바른 `SP_DEBUG_FUNDS`(0..999), 그리고
  `NODE_ENV`가 `production`이 아닐 때(`debugMode`; Docker 이미지는 `NODE_ENV=production`이라 배포 서버는 절대 아님). `SP_DEBUG_FUNDS` 재화 고정도 이 조건.
- **화면에 보내는 것**: 그 자리에만 `m.private.console = { console, fundsPin, pinValue, bandUnlimited, candidates, enemies, bountyBosses, boss, rounds,
  layers, layersEdited, layersBase, layerCap, note }`(`bandUnlimited`은 액티브 지령이 있는 전략이 없는 시즌 — 맹약 — 에선 `null`, `bountyBosses`는 아래 `con.addEnemy`), 콘솔 판이면 `m.public.console = true`(기록 제외에 씀; HUD 난이도 아래 「CONSOLE」 표시는 없앰 — 패널이 표시, 관리자 결정 2026-11-15).
- **명령** (`shared/protocol.js` C2S, 처리는 `consoleIntent` 한 곳; 정비 단계만인 것은 준비 완료 뒤에도 됨):
  - `con.funds { on }` 재화를 `SP_DEBUG_FUNDS`(없으면 99)로 고정 / 실제 재화로(그 값에서 이어감). 플레이어별 `ps.debugFundsPin`, 봇은 항상 실제 재화.
    기본은 꺼짐(관리자 결정 2026-11-15): `SP_DEBUG_FUNDS`를 주고 서버를 띄울 때만 시작부터 고정된다.
    `funds` 접근자는 처음 고정할 때(또는 시작 때 `SP_DEBUG_FUNDS`가 있으면) 설치된다 — 그 전 서버 경로는 원본 그대로.
  - `con.bandUnlimited { on }` 규정 액티브 전략(지령)의 사용 제한을 끔 / 켬(관리자 요청 2026-11-23, 기본 꺼짐): 라운드당·판당 횟수(`ROUND_RESET`·`ALL_LIMIT`)와
    쿨다운(`COOLDOWN`)을 보지 않는다 — `_bandSkillState` 감싸기가 `usesLeft`를 `null`(HUD 초상 아래 숫자 없음)·`cooldown`을 0으로. 비용·정비 단계·준비 완료·
    특수 상품 등 다른 문과 효과는 그대로. 사용 수는 계속 세므로 끄면 그때까지 쓴 만큼으로 원래 제한이 돌아온다. 플레이어별 `ps.consoleBandUnlimited`, 봇은 늘 원래대로.
  - `con.addChess { chessId, golden? }` `data/chess.json`의 일반 기물(숨김 포함; 선발 칸·정예 id는 거부)을 `acquireChess(…, { source: 'grant', fromPool: false })`로
    정비 구역에. 정비 구역이 차면 합성이 되는 경우가 아니면 `HAND_FULL`. 풀 복사본을 쓰지 않지만 3장 합성이면 `_mergeChess`가 정예 몫을 풀에서 채운다(모든 합성과 같음).
  - `con.addDiy { charId, tier, golden?, skill?, module? }` 선발 후보(`debugCandidates`, 맹약 필터용 `bonds` 포함) V·VI. 그 티어에서 같은 오퍼레이터의 칸 →
    빈 칸 → 기물이 하나도 없는 칸 순으로 고르고(`debugDiySlot`), 그 칸 하나만 `checkDiyPicks`로 검사해 픽을 넣는다(`debugSetPick`; 「소유한 오퍼레이터는 한 칸」
    규칙을 적용하지 않아 같은 오퍼레이터가 두 티어에 설 수 있다). 두 칸 모두 기물을 가진 오퍼레이터면 거부, 패널은 서버 `detail`을 `diySlotsFullOf`로 읽어
    이름과 함께 토스트(관리자 요청 2026-10-11). 스킬 0–2, 모듈은 정예 형태의 모듈 또는 `none`.
  - `con.addItem { itemId, golden? }` 장비(「강화」면 강화형)를 `acquireItem(…, { noPool: true })`로 — 공유 장비 재고를 쓰지 않고(특질 고정 장비와 같은 표시),
    정비 구역(규정은 장비 구역)이 차면 합성이 되는 경우가 아니면 `HAND_FULL`.
  - `con.addEnemy { enemyKey, count? }`(1–20) 보낸 사람의 **다음 전투**에 그 적을 더 넣는다: 0코인·1전투 현상 수배(`Match.addBounty`, `debugEnemies`)라
    공식 추가 적(悬赏)과 같은 길 — 템플릿 첫 보행/비행 행동에 끼움(`waves.js bountyPlan`), 라운드 배율, 敌情 미리보기·효과 목록(「DEBUG」), 그 전투 정산이 지움.
    토큰 전용 적은 거부. `con.clearEnemies { enemyKey? }` 대기 중인 것 전부 / 그 적만 지움.
    패널 목록은 일반·정예에 더해, 그 시즌 현상 수배 카드(`choices.json cards.bounty`, 뽑기에 안 나오는 `draft: false` 카드 포함)가 부르는 `BOSS` 등급 적 —
    현상 수배로 나오는 중간 보스(스컬슈레더 `enemy_1500_skulsr` 등 두 시즌 다 23종, 관리자 요청 2026-11-23) — 만 넣는다(`bountyBosses`, `local-console.js bountyBossKeys`). 그 밖의 `BOSS` 등급은 리더라
    빠지고 리더는 라운드 탭에서 고른다.
  - `con.jumpRound { round }` 1..마지막 라운드(히든 코어가 있는 판은 히든 코어 라운드, 없으면 최종 공세) 어느 라운드든 앞뒤로 바로 그 라운드 시작으로
    (`Match.startRound`). 가진 것은 그대로, 리더 라운드 상태(팀 생명·리더 풀·종료 표시·초과 시간)는 지우고, 히든 코어 라운드로 가면 `hiddenReached`.
    그 사이 라운드의 수입·결정·전투는 건너뛴다. 결정 라운드로 가면 그 결정이 열린다. 뒤로 가도 상점 레벨·업그레이드 가격·쌓인 카운터는 그대로
    이어간다(공식에 없는 기능; 도착한 라운드의 수입은 받는다).
  - `con.presetBoard { bondId?, layers }` 완성 보드(관리자 결정 2026-11-15 안 A: 라운드 이동과 따로): 지금 정비 단계에서 살아 있는 모든 자리(AI 포함)의
    기물을 돌려보내고 맹약 하나 중심 보드를 넣는다(`server/local-debug-board.js`): 그 맹약의 상점 기물을 높은 티어부터 배치 인원 안의 가장 높은 발동
    단계까지, 남는 칸은 저지 2·치료 1·대공 1 → 맹약 공유 → 티어 순(난수 없음), 전원 정예·장비 없음·풀 복사본 안 씀, AI 배치 계획(`bot.js arrange`)으로 배치.
    보낸 사람은 `bondId`(없으면 뽑기), 나머지는 이 판의 다른 핵심 맹약. 층수 `keep` 그대로 · `normal` R14 기준(BALANCE.md §1.1: 핵심 150, 그 밖 90) ·
    `strong` ×1.4 · `max` 상한 — 라운드와 상관없이 늘 R14 수준. 이렇게 놓인 AI 자리는 진행 중이던 정비를 멈추고(`_botPrepToken`) 이후 준비 완료만 한다(`ps.debugLocked`).
  - `con.setBoss { final?, hidden? }` 최종 공세 / 히든 코어 리더(이 모드의 리더 목록, `gd.bossWeights`). 다음 리더 라운드부터; 그 리더 라운드 정비 중이면 필드를 다시 계획.
  - `con.setLayers { bondId, layers }`(0..상한) 맹약 하나의 층수를 바로(`ps.layers`), `con.resetLayers {}` 모든 맹약을 0으로(관리자 결정 2026-11-15; 예전엔 첫 `con.setLayers` 전 층수로). 바뀐 줄 표시는 첫 변경 전 층수(`ps.consoleLayersBase`)와 비교.
    중첩이 없는 맹약(`bonds.json` `noStack`: 조화·협동방어·독행·궁극기)은 거부하고, 패널도 조절 칸 대신 「중첩 없음」.
  - `con.end { to: 'lobby' | 'result', victory? }` 콘솔 판은 `reason: 'consoleLobby'`(화면은 결산 없이 바로 대기실) / `'console'`(결산 화면만 보여 줌);
    콘솔이 아닌 로컬 디버그 판의 `'result'`는 옛 디버그 결산(`victory`로 승리 / 패배, 기록도 평소대로).
- **콘솔 판은 규칙으로 끝나지 않는다** (관리자 결정 2026-11-15, `server/local-console.js` 끝의 감싸기들):
  - 리더 클리어·리더 라운드 패배 → `Match.finish` 대신 같은 라운드 정비(`startRound(round)`, 생명이 0이면 시작 값으로) + 알림(`note`: 「최종 공세 클리어 —
    결산 없이 14라운드 정비로 돌아왔습니다」). 최종 공세 클리어가 히든 코어 조건을 넘으면 공식대로 히든 코어로 간다(결산이 아니므로).
  - 일반 라운드에서 생명 0 → 탈락하지 않는다(`PlayerState.eliminate` 감싸기: 생명을 시작 값으로), 그 정산 뒤 같은 라운드를 다시(`afterSettle` 감싸기) + 알림.
    탈락 토스트·티커(정산의 그 문구)는 콘솔 판에서 보내지 않는다.
  - 끝나는 길: `con.end`, 나가기(`Match._quit` — 진짜 탈락), 오류. 결과는 기록에 넣지 않는다: 서버 `[stats]` 줄 없음(`onMatchEnd`가 `summary.console`을 봄),
    화면은 통계·업적·전적(`recordResult`)에 넣지 않음(`main.js`: `reason` 'console*' 또는 `m.public.console`).
  - 성공한 명령은 `m.consoleLog`(라운드·명령·값, 최근 300개)에 남고, 판 도중 「제보」(결산 화면의 피드백 창 그대로 + 「콘솔 판에서 보내는 제보」 안내)로
    보내면 서버가 `console` 항목으로 붙인다 — `fb.send`의 「끝난 판 1시간 안」 문을 진행 중인 콘솔 판의 자리에도 연다(`local-patch.js liveConsoleFeedback`).
    끝난 콘솔 판에서 결산 화면 피드백을 보내도 같은 기록이 붙는다.
- **패널** (`public/js/ui/consolePanel.js` + `css/console-panel.css`, 목록 함수는 `ui/consoleLists.js`): 데스크톱은 왼쪽(단독은 팀 목록이 비어 자리가 있음),
  탭 5개 가로 — 오퍼레이터(등급 칩 공식 `chessLevelSprite/chess_level_icon_N`, 일반/정예, 종류 전체·선발 + 핵심/부가 맹약 버튼
  — 위 단추(`.cxp__seg`) 모양의 네모 안에 공식 문양 `icon_<맹약>`(mask, 고르면 민트 바탕에 어두운 문양) + 이름, 한 줄 8칸 격자라 첫 버튼이 위 등급·종류 단추와 같은
  선에서 시작, 5자 이름(라이타니엔)은 한 단계 작게, 휴대폰은 묶음마다 한 줄을 옆으로 넘김(끝 칸이 반쯤 보임; 관리자 결정 2026-11-22 시안 C2 — 그 전엔 이름 없는
  `bondBoardIcon/1_0`·`1_1` 원판 칩), 검색, 칸은 장비 교체 창과 같은 판(`ui/equipReplace.js swapAvatarArt`: 로컬 `equip_replace_avatart_bg`·`_frame`, 없으면 웹 목록의 같은 그림) 위 초상, 등급은 공용 `TierChip`;
  선발은 작은 창: 단계·일반/정예·스킬·모듈, 누른 칸 바로 아래(아래가 모자라면 위)에 뜨고 이름은 페이지의 번역된 `backups`에서) ·
  장비(희귀도 원판 `itemRarity/rN`, 일반/강화 — 강화는 합성되는 장비만: `upgradeNum` 100인 변형 구조체·호출 모듈 등은 맹약 표에 같은 글의
  강화 레코드가 있어도 없는 것으로, `shared/itemRecord.js strengthenedItemId`, 서버 `con.addItem`도 같음) ·
  적(일반/정예/보스 — 보스는 현상 수배 중간 보스, 칸에 빨간 「보스」 꼬리표, 수량, 다음 전투 대기열; 우리 편 유닛 — 모든 적 효과의 `enemy_exclude`가 함께 적는 키: 염의 가호, 규정은 맹약 소환물과 “모의 보물” — 은 빠지고,
  이름이 같은 공식 레코드 둘(덕로드·고프닉·눈물 흘리는 사내·동글이와 전략 '신비한 고객'이 바꿔 넣는 `_2` 형태)은 HP로 구분) · 라운드(1–마지막 네모 칸, 「N라운드 정비로 이동」, 완성 보드 블록, 리더 초상, 「기타」는 누를 수 있는 자금 고정·규정의 「액티브 전략 사용 횟수 무제한」(맹약에선 숨김)·콘솔 끝내기만 —
  콘솔 판의 고정 규칙(리더 라운드 승리·생명 0도 결산 없이 같은 라운드 정비)은 탭 아래 안내 한 줄, 관리자 결정 2026-11-15) ·
  맹약(HUD 맹약 칸 `.bslot`·`bondBoardOf`를 작게, 핵심/부가 나눔, −10/−/값/+/+10/최대, 「초기화」; 걸러 보기 전체 · 배치 중 N(보드의 오퍼레이터) ·
  보유 중 N(보드·대기석·임시 구역) — 수는 두 칸에만, 선발은 고른 오퍼레이터의 맹약, 변형 구조체가 주는 맹약 포함, `consoleLists.js ownedBondSets`).
  탭은 글자만(아이콘 없음, 관리자 결정 2026-11-15).
  `` ` `` 키로 접고 펴기, 패널 바깥을 누르면 접힘(누른 것은 그대로 동작 — 대기석에서 끌기·상점 누르기가 한 번에; 제보·콘솔 끝내기 창이 열린 동안은 아님;
  관리자 결정 2026-11-15)(브라우저별 기억), 접으면 왼쪽 위 「CONSOLE」 탭(머리의 태그·글자와 같은 크기·자리). 머리 부제는 「통계·업적·전적에 남지 않음」,
  머리 오른쪽은 제보와 접기(패널 모양 아이콘의 네모 버튼, 단축키는 그 툴팁에; 관리자 결정 2026-11-15 시안 A) 한 높이. 휴대폰(짧은 화면 + 터치)은 왼쪽 전체 높이 시트, 탭은 세로 레일, ±10 없음; 시안이 CSS px라 `--cpx`는 1px
  (데스크톱 단위 1rem/83.33을 쓰면 0.48px가 되어 시트가 반 크기였다), 시트가 열린 동안 왼쪽 아래 「소통」·⋯은 숨김.
  조작 칸은 데스크톱 시트의 높이 그대로이고 터치 칸은 보이지 않는 44 px(`css/devices.css` 「touch targets」의 `.cxp__*` 목록과 입력 칸의 투명 위아래 테두리; 관리자 결정 2026-12-21, 「디자인 원칙」 터치 줄이 먼저라 2026-11-15의 「조작 칸 34px 이상」을 거둠: 보이는 높이를 34–40 px로 키웠던 검색·맹약 고르기·스테퍼·최대·초기화·버튼·접기·접힌 탭은 데스크톱 높이로 돌아감). 휴대폰의 접힌 「CONSOLE」 탭은 왼쪽 8 px에 두어 터치 칸이 팀 목록 첫 아바타의 누름을 가져가는데, 배포 서버에서 콘솔 모드는 솔로에서만 켜져 그 목록이 없으므로 그대로 둔다(관리자 결정 2026-12-21).
  「콘솔 끝내기」는 공식 확인 창(`battleArt('confirm')`, `.bcd`) 모양에 취소 / 로비로 / 결산 화면으로 — 초록 단추는 공식처럼 화면 절반, 나머지 둘이 반씩 나눔(글은 초록 그림의 기계 무늬 앞 가운데), 「로비로」는 우리 `Icon` exit(관리자 결정 2026-12-22 안 A; `css/battle-art.css` `.cxp-end`). 고른 시안: 관리자 노트 「콘솔 모드 시안」.
  그리기: 매 프레임 비용 없음(`m.private` 바뀔 때만, 아이콘 격자는 열린 탭만).
  **색**(관리자 결정 2026-12-22 안 B, 「색을 아낀다」): 평면 바탕(`--bg-0` 95 %, 그라데이션·머리 민트 띠·왼쪽 민트 테 없음). 민트는 고른 것에만 — 탭·등급·일반/정예·맹약·스킬·리더·갈 라운드(민트 칠). 지금 라운드는 흰 테, 리더 라운드 칸은 둘 다 빨강 토큰(글 「최종 공세」·「히든 코어」로 갈림), 리더 칸은 적 칸과 같은 틀, 작은 창·대기열·맹약 구역 머리는 무채색. 주황은 「CONSOLE」 표시·「선발」 꼬리표·바꾼 층수 줄(+ 알림·제보 안내 테). 아이콘은 글자 기호 대신 우리 `Icon`(edit·refresh·close·check).
  **칸 이름**(관리자 결정 2026-12-22 안 A): 칸 수·글자 크기 그대로, 자르지 않고 낱말 사이에서 줄을 바꿈(칸 사이 틈으로 3단위 넓힘, 점·하이픈 뒤에서도 꺾임 — `consolePanel.js breakable`). 그림: 관리자 노트 「콘솔 시안」.
  칸 꼬리표(선발 주황·특수·강화·정예·보스·HP)는 초상 오른쪽 아래(HP는 왼쪽 위)의 작은 글자 띠이고 종류는 `cxp__flag--*` 클래스다: 맨 이름 `diy`가
  오퍼레이터 설정의 `.diy` 블록 규칙(`css/screens/loadout.css`)을 받아, 높이 560 px 이하 화면에서 그 두 칸 격자가 「선발」 띠를 110 px로 늘려 초상을 가렸다
  (2026-11-19부터, 관리자 제보 2026-12-21). 재발 방지: 원인 제거 — 꼬리표 종류는 콘솔 접두사 클래스만 씀.
- 재발 방지: `test/local-console.test.js`(누가 쓰나·대기실 켜기·명령마다 실제 판 경로·규칙으로 안 끝남·끝내기·기록 제외·판 도중 제보).

## 정비 화면 HUD (2026-10-06)
상점과 같은 방식(관리자 요청: 정비 화면 나머지도 실제 게임과 같게). 근거는 EN 클라이언트 `[uc]autochessbattle.ab`의 `autochess_hud_panel`,
`autochess_hud_bond_item`, `panel_prep_ready`와 관리자 스크린샷(한국 서버). 그림은 모두 웹 소재(`hudPanel/*`, `hudBondItem/*`, `prepReady/*`,
`bondBoardIcon/*`)라 모든 플레이어에게 같다. 크기 단위는 클라이언트 값(아래 「크기 단위」): 1단위 = 1920×1080 기준 1.5px(`--u` .015rem).
- 라운드 띠: 판(`bg_board`)·양 끝 원·장식 상자·장식 글자, 그 뒤 어두운 띠(프리팹의 `frame_left` 옆판 — 스크린샷의 어두운 띠를 CSS로),
  가운데 단계 알약(`bg_rest`/`bg_battle`/`bg_coop` + `frame_mid_normal`, 글자 17px #40b196), 라운드 숫자 `bg_round`(20px #171717), LP 20px #a8a8a8,
  🔍 버튼은 `bg_check_btn` 판 위.
- 맹약 원: 판은 프리팹이 실행 중에 고르는 `_imgBoard` = `bondBoardIcon/<최대단계(최대 4)>_<도달 단계>`, 비활성은 `1_0`(스크린샷과 대조). 최고 단계면
  아이콘이 검정, 아니면 밝은 회색. 숫자(층수)는 `matte_num` 위 12.4단위(프리팹 16px는 우리 글꼴에서 링 지름의 .22 높이, CN 캡처는 .17 → 16 × .17/.22,
  관리자 결정 2026-10-12), 이름 14px. 원본의 "개수/다음 단계" 배지는 공식 원에 없어 숨기고 툴팁에만 둔다.
  맹약 줄은 라운드 띠 아래 가운데(`bond_list_info_view`), 뒤에 `matte`.
- 준비 완료: `ready_bg`(+`ready_frame`) + `ready_icon` + 18px 검정, 준비한 뒤(취소)는 `cancel_bg` + `cancel_icon` + #2f2f2f. 단축키 칸은 버튼 아래.
- 번역: 스크린샷의 한국 서버 표기로 「휴식 기간」(休息一下), 「배치 가능 인원」(剩余可放置角色).
- 맹약 원 판은 **단계 기준**(2026-10-06 후속 확인): 판 그림은 `1_0`과 `<최대>_1`…`<최대>_<최대>`뿐이라 층수로는 고를 수 없다. 원 위 숫자는
  층수(`_stackText`, 라운드마다 쌓임)라, 막 활성화된 맹약은 첫 호가 청록인데 숫자는 0 — 스크린샷의 「층수 0 + 청록 호」는 이것이다(지금 코드 그대로).
  비활성 색은 프리팹 `_inactiveColorConfig`대로 이름 #f4f4f4 70 %, 숫자 #b2b2b2.
- **맹약 원 판 고침(2026-10-06 2차, 위 「단계 기준」을 대체)**: 호의 칸 수 = **활성화에 필요한 인원**(공식 `act2autochess bondInfoDict activeCount`
  = `thresholds[0]`: 주요 3, 서브 2, 조화 1·독행 1·투자인 3), 켜진 칸 = 지금 인원, 활성화되면 단계와 관계없이 꽉 찬 원(`<n>_<n>`, 아이콘 검정).
  인원 0(또는 독행 상한 초과)은 `1_0`. KR 캡처: 빅토리아 3칸 중 2칸 + 회색 아이콘 = 2/3 비활성, 3명이면 꽉 찬 원 / 아케인 2칸 중 1칸.
  이전 코드는 칸 수 = 단계 개수(`thresholds.length`: 빅토리아 [3,6] → 2칸, 신속 [2] → 1칸)라 틀렸다. `hudArt.js bondBoardOf`.
  심의 활성 인원은 공식과 같다(23개 모두 `thresholds[0]` = `activeCount`) — 게임 데이터는 안 바꿨다.
- 활성/비활성 원 크기 차이(2026-10-06 2차): 클라이언트의 `bondBoardIcon` 스프라이트는 모두 77×77인데 고리(`1_0`, 덜 찬 `<n>_<k>`)는
  tight 패킹이라 텍스처가 64.86×64.86(가운데)이고 웹 PNG는 그 텍스처(65px)다. 같은 상자에 늘려 그려서 고리가 꽉 찬 원보다 14 % 컸다 →
  고리는 판(80)의 84.2 %, 꽉 찬 원만 100 %(`[data-full]`). 맹약 팝업 원도 같게.
- 맹약 문양 크기·이름 간격, 플레이어 목록 이름(2026-10-07, 관리자 제보: 중국 서버 联防 캡처와 비교): 문양 스프라이트(`[uc]autochesscommon` `icon_<맹약>`)는
  128×128 rect 안에 ~100px 텍스처가 tight 패킹이고 웹 PNG는 그 텍스처라, 36단위 상자를 꽉 채우면 공식보다 약 25 % 컸다 → 원래 px × 36/128단위,
  가운데(`components.js natSizeVars`가 `--nw`/`--nh`를 넣는다: `BondDisc` img, `gameComponents.js` `Img` onLoad·`BondGlyph`; 팝업 원도 같게).
  이름은 `text_name`(14px, UpperCenter, 상자 위가 중심 20 아래)대로 위쪽 정렬 → 원 중심에서 글자 중심 ≈36(전에는 42). 왼쪽 플레이어 목록의 이름은
  공식 항목에 없어 숨김(툴팁에는 남음, DOM에도 남아 e2e 테스트는 그대로).
  층수 숫자는 중국 서버 정비 캡처(고화질)에서 링 지름의 .35 아래(링 아래 끝에 걸침) → 15단위에서 19.5단위로 내림. `matte_num` 받침은
  캡처에서도 보인다(숫자 주위가 위쪽 같은 자리보다 약 40 % 어두움 = 검정 알파 .4) — 그대로 둔다.
- 맹약 줄 가로 스크롤(2026-10-06 2차): `bond_list_info_view` `scroll_view`(ScrollRect 가로) — viewport는 항목만큼 넓어지다 `_limitedWidth` 600에서
  멈추고(RectMask2D, 좌우 softness 15), 항목 폭은 LayoutElement 선호 80(RectTransform 83 아님) → 7개가 다 보이고 8번째부터 잘림(KR 캡처 7개 + 라테 절반).
  matte는 `.gm__bond-list`로 옮기고 `.bstrip`이 스크롤(스크롤바 숨김, 세로 휠도 가로로 — `bondStrip.js stripWheel`).
  마우스 왼쪽 버튼으로 끌어도 넘어간다(ScrollRect 드래그와 같음, #6): 5px 넘게 움직이면 드래그로 보고 놓을 때의 클릭은 막아 상세 창이
  안 열린다(키보드 클릭은 그대로), 터치는 브라우저 기본 스크롤 그대로(`bondStrip.js stripPointerDown` 등).
- 크기 비교(2000×1125, 같은 측정법): 고리 바깥 지름 수정 전 88px·꽉 찬 원 74px → 수정 후 81·82px, 간격 130 → 125px. KR 캡처(3838 폭을 2000으로 환산)는
  고리 73.5px·간격 112.7px — 남은 약 0.9배는 맹약 줄만이 아니라 라운드 띠(🔍 버튼 간격 우리 955px 대 캡처 859px)도 같아서, 그 캡처 전체 UI가
  1단위 ≈ 1.41px(2000 폭 기준, 우리 1.5625)로 그려진 것 = PC판 UI 배율 0.9 → 아래 「PC UI 배율 + 해상도 반응형」으로 해결(2000×1125 간격 113px).
- 오른쪽 위 카운트다운(2026-10-06 후속): **공식에 있다.** `auto_chess_battle_ui_page`의 `panel_countdown`(오른쪽 위 고정, 초기 패널)에
  `[uc]autochesscommon.ab`의 `auto_chess_countdown_view`가 들어간다. 준비 완료 버튼은 멀티일 때 그 아래(`multi_ref` −107.7), 혼자일 때 위(`single_ref` −52)
  — 스크린샷에 없던 것은 [추정] 혼자 하는 판이었기 때문. 원본(7세그 숫자 + COUNTDOWN + 막대)이 이미 같은 배치라 위치는 두고, 로컬 추출 그림이 있으면
  (`has-hud-cd`, ui/common) `countdown` 글자 그림, 막대 `bar_solid`/`bar_shadow`(#00ffc4, 마지막 몇 초 #ef5510 = `_colGreen`/`_colOrange`), 오른쪽 가장자리
  빛(light_green #187d65 2초 / light_orange #b94d22 0.5초 깜빡임 — [추정] 모양은 부드러운 타원, 머티리얼 미추출). 막대는 원본의 5칸 단위 그대로.
- 맹약 줄 접기(2026-10-06 후속, `has-hud-fold`, 웹 소재): `bond_list_info_view` `btn_synergy` — 펼친 동안 matte 아래 가장자리 가운데에 작은 `btn_close`(37×17 「︽」),
  접으면 `btn_open`(102×37) + `btn_open_arrow` 두 개(#94ffe2 50 %/100 %). 접힌 버튼의 자리는 [추정] 라운드 띠 바로 아래. 글자는 화면 낭독용으로만, 터치 영역은 원본 44px.
- 왼쪽 플레이어 목록(2026-10-06 후속, `has-hud-team`, 로컬 추출 ui/battle): `panel_player_status`·`player_status_item` — 80×80 초상 17 간격, 뒤에 `bg_player_list`,
  목록은 왼쪽 가운데에서 34 위. 초상마다 `bg_team_border`(100×100) — 보고 있는 판 #59ffd2, 나머지 흰색([추정] 아이템의 view/other 그룹을 이렇게 읽음),
  자기 칸은 왼쪽 위에 `icon_self`, LP는 초상 아래쪽 `bg_hp`(57×24, icon_hp, 16px #f3f3f3), 상태 아이콘(21×21)은 초상 오른쪽 아래 바깥. 공식 칸에는 이름이 없지만
  원본 기능이라 이름·联防 태그·눈·前往查看은 옆에 남겼다(상점과 같은 원칙). 로컬 추출이 없으면 원본 목록.
- 소통(이모티콘) 버튼: 원본이 이미 공식 `emoji_btn`(151×55)·왼쪽 아래 배치라 그대로.
- 크기 단위(2026-10-06 후속, 관리자 결정 「클라 추출 근거면 공식 단위」): `auto_chess_battle_ui_page`의 Canvas는 ScreenSpace-Camera(`m_RenderMode` 1) +
  CanvasScaler ScaleWithScreenSize, 기준 1280×720, `m_ScreenMatchMode` 0, `m_MatchWidthOrHeight` 0(가로). 그 아래 `panel_ui` → `panel_below`/`panel_hud`/
  `panel_shop` → 프리팹 루트(`autochess_hud_panel`, `autochess_shop`) → `player_info_view`·`bond_list_info_view`까지 localScale은 모두 1(상점 안에서 크기가
  다른 것은 마스코트 Spine 0.42와 말풍선 0.87뿐). → 1920×1080에서 1단위 = 1920/1280 = 1.5px. 이전 값 1.08(= 1.5 × 0.72)은 스크린샷에서 맞춘 것이고
  0.72배 부모는 없다. 관리자 CN 캡처(846×528, 16:10)로 확인: 두 🔍 버튼 중심 간격 457px / 611단위 = 0.75px/단위 ≈ 528/720(세로 기준) — 16:9에서는
  가로·세로 모두 1.5라 같다. 준비 완료 161단위 = 캡처 약 118px(0.73), 카드 간격 약 123px = 164단위(카드 158 + 간격 6). 우리 rem(1920×1080 기준
  `min(vw/19.2, vh/10.8)`)은 16:10에서 가로를 따라 공식보다 약 10 % 작다(16:10 스크린샷 기준 808px 대 915px).
- 프리팹·스프라이트 읽기 도구(2026-10-07): `tools/local-extract/ui_inspect.py` (`src/.venv-extract`, `python -I`).
  `prefab <번들> <GameObject>` = RectTransform 트리(앵커·위치·크기·피벗) + Image 스프라이트·색, Text 글자 크기·정렬·줄 간격·레이아웃 값,
  `sprites <번들> [이름 일부…]` = 스프라이트 rect·텍스처 rect·오프셋(tight 패킹이면 웹 PNG에 여백이 없다 — 맹약 문양 128 rect / 텍스처 ~100).
  번들은 경로 또는 클라이언트 `PersistentData/Bundles` 아래 경로(예: `ui/autochess/[uc]autochessbattle.ab`).
  `layout <번들> <GameObject> [--canvas WxH --match M] [--screen WxH] [--css-px-per-unit K]` = 같은 트리를 앵커·피벗·배율·레이아웃 그룹·자기 조절 순서대로 풀어 칸마다 절대 rect(캔버스 단위, `--screen`이면 화면 px)와 Image·Text 값을 JSON으로(형식은 도구 머리 「Output (layout)」, 못 푼 값은 「모름」) — 공식 치수는 머리로 풀지 않고 이것에서 읽는다(관리자 결정 2026-11-19). 게임이 채우는 목록(GridLayoutGroup — 맹약·기물 칸 같은 `Content`)은 프리팹에 칸이 없으니 `--grid-items <경로>=N`으로 칸 N개를 더해 푼다(빈 그리드는 `unsure`에 그 안내가 나옴).
  `draw <layout.json> <스크린샷> <out.png>` = 그 `screen` rect를 공식 스크린샷 위에 상자로 그려 푼 값이 화면과 맞는지 본다.
- 공식 화면 대조 도구(관리자 결정 2026-11-19): `tools/ui-check.mjs`(실제 Chrome, 머리에 쓰는 법). `compare <spec.json>` = 우리 화면을 공식 스크린샷 크기·배율로 열어 `layout` 칸과 CSS 선택자 짝의 가장자리 차이를 재고 겹친 그림(`overlay.png`)을 냄 — 시안을 보이기 전과 UI 줄 커밋 전에.
  `measure <spec.json>` = 우리 화면만으로 잘린 글자·같은 줄 칸 높이·가운데 맞춤·패딩 대칭·깨진 그림·실패 요청·데이터 칸 채움을 잼 — UI 줄 커밋 전에. 둘 다 종료 0 = 통과.
- **PC UI 배율 + 해상도 반응형(2026-10-06 2차, 관리자 요청 「해상도 기준 반응형」)**: 단위는 한 곳 — `css/hud-art.css` `:root --ui-u`
  = `clamp(.0135rem, .0105rem + .3px, .015rem)`. hud-art `--u`, shop-art `--u`(기존 폭 상한 `min(…)` 유지), phase-art `--pu`(세로 상한 유지)가 모두 이것을 쓴다.
  - 데이터 확인: EN(PC) 클라이언트 — `StandaloneCanvasScaleHelper`(`NotifySettingChange`, `_SetAllCanvasScale`)의 상수
    `MIN_SCALE_FACTOR` 0.9 · `MAX_SCALE_FACTOR` 1.0 · `DEFAULT_SCALE_FACTOR` 1.0(클라 필드 기본값), 설정 키 `UI_SCALER`(SettingManager, SLIDER).
    즉 PC판은 1280×720 캔버스 단위에 **플레이어가 설정하는 UI 배율 0.9~1.0(기본 1.0)**을 곱한다. 적용 방식(2026-10-11 공식 클라): `StandaloneCanvasScaleHelper._SetAllCanvasScale`이 설정값을 `UICanvasScalerHandlerSingleton.SetCanvasScaler`로 넘기고, 캔버스마다 `UICanvasScalerAspects.CalcFactorFloat`가 기본 배율 × 그 값 — **모든 캔버스에 같은 배율을 곱한다**(예전 [추정]과 같음). 예외: `OverrideStandaloneCanvasScalerInfo`가 붙은 캔버스는 자기 기준값에 곱한다(어느 캔버스인지는 프리팹, 미확인). `Reset`은 1.0.
  - KR 캡처(3838×2158, PC)는 🔍 버튼 간격 1649px = 610단위 × 2.70px = 0.9 × 3838/1280 → 그 플레이어는 최소 0.9로 둔 것. 해상도별 공식 표는 못 찾았다.
  - 곡선 [추정]: 1280×720 프레임(rem 66.7px) 이하는 1.0(=지금 크기 — 폰·작은 창은 그대로, 줄이지 않음), 1920×1080(rem 100px)에서 0.9, 그 사이 직선,
    그 위는 0.9. 1단위 = 1280 이하 `.015rem`, 1920×1080 1.35px, 2560×1440 1.8px, 3840×2160 2.7px.
  - **설정 「UI 크기」(관리자 결정 2026-10-06)**: 공식 PC판 UI_SCALER처럼 90~100 % 슬라이더(1 % 단위, 기본 90 = 위 곡선). 값 k는 곡선의 끝값을 바꾼다 —
    1280×720 이하는 늘 1.0, 1920×1080 이상은 k, 사이는 직선: `--ui-u = clamp(.015k rem, (.045k − .03) rem + (3 − 3k) px, .015 rem)`(k .9 = 위 식,
    k 1 = 예전 `.015rem` 고정). 그래서 폰은 어떤 값에서도 지금보다 작아지지 않는다. `ui/hudArt.js` `UiScaleSetting`·`uiScaleStore`(localStorage
    `sp.pref.uiScale`, `loadPref`/`savePref`라 저장소 오류는 무시)이 `<html>`에 `--ui-k`를 바로 넣어 슬라이더를 움직이는 동안 화면이 바뀐다.
    `ui/settings.js` 2줄(import, 화면 품질 아래 행), `i18n/ko/ui.json` 1줄(界面大小 → UI 크기). 확인: 2000×1125에서 90 → 🔍 859px, 95 → 907, 100 → 955, 새로고침 뒤 유지.
  - 「준비 완료 n/4」와 EFFECTS 겹침(모든 크기, 1280×720에서 Space 힌트까지): 효과 목록은 원본의 고정 `top: 2.4rem`이었고 준비 열은 단위로 커져서 겹쳤다.
    준비 열 아래끝 = 1.21rem + 113.3단위(모든 해상도에서 측정)라 `.gm.has-hud-art .gm__effects { top: max(2.4rem, 1.31rem + 114단위) }`(사유 줄이 있으면
    원본처럼 한 줄 더). 간격 1280×720 7px · 1920 11px · 3840 22px · 844×390 5px(이전 −20~−68px 겹침).
  - 맹약 팝업(`.bpop`)의 캡처 맞춤 값은 0.9 캡처 기준이라 `--ui-u`로 환산(.71 → .789, top 132.5 → 147.2): 1920 이상에서 크기 그대로.
  - 바꾸지 않은 것: 배치 기물 정보 창(1920 캔버스, `.01rem` 직접 값)과 이모티콘(`.01rem`)은 스크린샷에 맞춘 rem 값이라 이 단위를 안 쓴다.
  - 확인(headless, 목 화면 맹약 10개): 2000×1125 🔍 간격 860px(캡처 환산 859), 맹약 간격 113px(112.7), 3840×2160 1650px·216px(캡처 3838 폭 1649·216),
    모든 해상도에서 맹약 7개 + 8번째 잘림. 준비 완료 버튼은 맹약 줄과 겹치지 않음.
- 배치 기물 정보 창(2026-10-06 후속, 같은 날 2차로 다시 짬 — 관리자 제보, `ui/detailArt.js`): 상자 없이 화면 왼쪽 끝에
  전체 높이로 오퍼레이터 아트, 오른쪽으로 투명해지는 가로 마스크(55 %→100 %), 글자 뒤·탭 아래는 어둡게. 그 위에 `act2autochess_character_info_subpanel_status`·
  `…_tabgroup`(735단위 폭, 클라이언트 1920×1080 캔버스라 1단위 = .01rem — 스크린샷의 직군 아이콘 중심 x≈79와 일치)과 관리자 스크린샷(深巡·乌尔比安·斯卡蒂·
  盟约·辅助干员) 순서: 금색 틀 직군 아이콘(소환물·보조 오퍼레이터는 청록 틀 [추정]), 이름 33px, 등급 | 정예 아이콘 LV n(`chess.json status`의 phase·level =
  공식 charChessDataDict status, 예: 深巡 LV 55·乌尔比安 LV 1), 능력치 목록(攻击 防御 法抗 阻挡 费用 21px — 원본의 攻击间隔·再部署는 작게 이어서), 攻击范围 칸
  (136×105)과 맹약 칸(112×105, 원본 맹약 칩: 同构·本局禁用·팝업 — 개수는 안 보임, 아래 「상세 카드 세부」), 얇은 파란 체력 막대(555)와 끝의 「生命」+파란 값 상자, 탭 特质 / 技能(+모듈) / 特性 /
  天赋(650 폭, 열린 탭 흰 글자·어두운 칸), 탭 내용(재능 이름은 회색 칩, 特质는 초록 作战能力 칩 + `acbattle_img_bg_bond_desc` 판, 장착 장비). 出售는 공식처럼
  보드의 언더프레임(원본 기능)에만 둔다. 아트: 로컬 추출 `chararts/<charId>`가 있으면 그 立绘, 없으면 웹 소재의 180×360 반신 초상.
  - 立绘 추출(2026-10-06): `.venv-extract/bin/python tools/local-extract/chararts_extract.py`(기본 `--game` = EN 클라이언트 Bundles). 클라이언트
    `chararts/<charId>.ab`의 기본 아트 `<charId>_1`(정사각 1200/2048, BC7 + 때로 `[alpha]` 텍스처 → 알파로 합침)을 캔버스 그대로 긴 변 ≤1024,
    WebP q85(알파 유지)로 `public/assets/local/chararts/<charId>.webp`에, `data/local-assets.json` 그룹 `chararts` → `{ <charId>: { path, w, h,
    kind: 'Illust', frame } }`(쓰기 직전에 다시 읽어 병합). 대상: chess.json의 charId와 backups.json의 선발 오퍼레이터(`diy.ownedPool`), 토큰은 아트 번들이
    있을 때만(2026-10-06 실행: 128명, 합계 18.1MB). 0.2.0 병합으로 `data/diy.json`이 없어진 뒤 기본 대상에서 선발 5명이 빠져 있었다 → 2026-10-09
    `backups.json`을 읽게 고침(선발 5명의 立绘는 병합 전 실행분이 남아 있어 화면에는 빠진 적이 없다).
  - 원본 해상도판(2026-11-16, 관리자 결정 「휴대폰 기본 1024, 데스크톱 기본 원본, q85 그대로」): 카드는 1024판을 데스크톱 배율 1에서도 1.3~2.4배로 늘려
    그려 흐렸다. 추출기(`save_illust`)가 그림이 1024보다 크면 클라 텍스처 크기 그대로(카드 창으로 잘라 낸 판, 아래 「배치 근거」)도 `chararts/full/<charId>.webp`(q85)로
    쓰고 항목에 `full: { path, w, h }`를 단다(틀은 틀 단위라 두 판이 같다). 스킨 일러스트도 같은 함수로 쓴다(`render.md` 「스킨 모델 소재」). 어느 판을 그릴지는
    플레이어가 고른다(2026-11-17 관리자 결정, 시안 A — `public/js/illust-res.js`): 「일러스트 화질 [표준 | 고화질]」(표준 = 1024판, 고화질 = `full`)을
    미리 받기 동의 카드(음성 언어 줄 아래)와 설정 「리소스」 탭(아래 「설정 리소스 탭」)에서 바꾸고, 누르는 즉시 저장한다(`sp.pref.illustRes` 'lo' | 'hi' —
    카드에서 고르고 「나중에」를 눌러도 남고, 그때그때 받는 그림도 그 화질). 고르기 전에는 기기가 정한다: 휴대폰(주 포인터가 거칠고 화면 짧은 변 600 CSS px
    미만 — 창 크기·회전이 아니라 화면으로 재서 방문마다 바뀌지 않음)은 표준, 나머지(데스크톱·태블릿)는 고화질. `cardArt`·`buildSkinCatalog`가 `illustEntry`로
    고르고, 미리 받기 목록은 두 판에 `r: 'lo' | 'hi'`(`tools/build-browser-resources.mjs`: `<폴더>/full/<이름>.webp`와 짝 `<폴더>/<이름>.webp`)를 달아
    `resources.js`가 고른 판만 받고 다른 판은 캐시에서 지운다(페이지는 다른 판을 요청하지 않으므로 그때그때 받은 것을 잃지 않음). 바꾸면 음성 언어를 바꿀 때처럼
    다시 맞춘다(`illustStore` 구독 → `resync`: 동의했으면 새 판을 받고, 동의 카드의 합계가 따라 바뀜). 이미 그린 그림도 곧바로 바뀐다 — 열린 상세 카드
    (`ChessDetailArt`가 `illustStore`를 구독)와 스킨 고르기 미리보기(`skins.js`가 받아 둔 목록 둘로 카탈로그를 다시 만듦).
    재발 방지: `test/ui/illust-res.test.js`(기기 기본·저장·바꾸면 다시 맞춤·카탈로그 다시 만들기·목록 필터), `test/local-extract-skins.test.js`(짝 표시),
    `test/local-extract.test.js`(이 기기의 추출에 원본판).
  - 배치 근거: 그림 프리팹 `illust_<charId>_2`(없으면 `_1`, 스킨은 `illust_<스킨>`)마다 클라가 그 그림을 그릴 크기와 프레임 중심에서의 오프셋(y 위)을
    갖고 있다 — 캐릭터마다 얼굴 위치를 맞추는 값. 전투의 유닛 카드(`UICharacterInfoPanel._LoadIllust`, 공식 클라에서 확인)는 프리팹에
    StoreValueComponent의 `ILLUST_SIZE`·`ILLUST_OFFSET`이 있으면 그 값으로 크기·자리를 덮어쓰고, 없을 때만 프리팹 RectTransform(`m_SizeDelta`,
    `m_AnchoredPosition`)대로 그린다. 추출기(`chararts_extract.py illust_frame`, 스킨은 `skin_extract.py`가 같은 함수로)가 이 순서로 읽어 틀로 적고 카드는
    그 틀로 그린다(`--fx/--fy/--fw/--fh`). 대부분의 2정예화 그림과 스킨 그림에 저장된 쌍이 있고 RectTransform과 다르다(스노우헌터 2정예화: 저장 1770.9 @
    (−112.3, 59.3), RectTransform 2048 @ (−118.4, 56)). 2026-11-17 첫 구현(97107d52b)은 RectTransform만 읽고 카드 단위를 스노우헌터 한 장에 맞춰서
    스노우헌터만 맞고 다른 오퍼레이터·스킨은 틀렸다(같은 날 고침 — 수르트 스킨이 공식보다 10% 작게, 해럴드 스킨이 7% 크게 나옴).
    위치 값(`m_AnchoredPosition`이든 그것을 덮어쓰는 `ILLUST_OFFSET`이든)은 그림 중심이 아니라 RectTransform 기준점(`m_Pivot`)의 자리다 — 틀의 중심 =
    위치 + (0.5 − 기준점) × 크기. 기본 그림 206장 중 무에나(`char_4064_mlynar`) 2정예화 하나만 기준점이 (0.389, 0.271)이고(스킨 그림 533장은 모두 가운데,
    2026-11-20 전수), 기준점을 무시하던 동안 그 그림이 왼쪽으로 약 165·아래로 약 340단위 밀려 카드에 무에나 대신 뒤의 갑옷 팔과 검만 보였다(관리자 제보
    2026-11-20).
    재발 방지: `test/local-extract.test.js` 「illust_frame」·「the frame is the picture's centre」, `test/local-extract-skins.test.js` 「illust_picture」.
  - 2정예화 그림을 클라 2정예화 틀 그대로(2026-11-17, 관리자 결정 — 시안 (가)): 카드 그림은 2정예화 그림 `<charId>_2`를 그 그림의 틀 `illust_<charId>_2`
    그대로 그린다. 2정예화 그림·틀이 없을 때만(2정예화가 없는 오퍼레이터·토큰) `<charId>_1`과 `illust_<charId>_1`. 근거는 관리자가 준 공식 카드
    스크린샷 둘(스노우헌터 `char_4211_snhunt` 2정예화, 1920×1080, 전투 중·정비): 클라 텍스처를 배율별로 맞추면 얼굴 일치 0.96(1정예화 그림은 0.37), 텍스처
    1화소 = 1.001 px — 클라 2정예화 틀 그대로이고 1정예화 얼굴 크기에 맞추지 않는다. 카드 단위·중심은 공식 스크린샷 셋을 위 틀(저장된 쌍)로 맞춰 잰다
    — 스노우헌터 2정예화, 수르트 스킨 「컬러풀 원더랜드 CW03」(전투 중), 해럴드 스킨 「눈의 초대」(정비; 관리자가 준 캡처 2026-11-17): 틀 1단위 = 1.448 px,
    틀 중심 = 화면 (359.3, 605.7) px, 셋 모두 크기 0.5%·자리 2 px 안. 그래서 카드는 `--k` .01448rem, (`--cx`, `--cy`) = (3.593rem, 6.057rem)(1920×1080에서
    1rem = 100 px). 측정: 관리자 노트. 2026-10-06부터 2026-11-17까지는
    2정예화 그림을 웹 초상 맞추기(OpenCV)로 1정예화 얼굴 자리·크기에 맞춰 키워(최대 1.65배, 맞추기가 약하면 1정예화 그림) 그렸고, 단위·중심(.012rem,
    3.35rem·5.53rem)은 KR 캡처(플레이어 스킨)에 눈대중으로 맞춘 값이었다 — 그래서 원본판으로도 1080p에서 늘려 그려 흐렸다(사용자 제보 2026-11-17, 스펙터
    디 언체인드 `char_1023_ghost2`·스노우헌터). 측정·시안: 관리자 노트. 1정예화 그림만 있는 오퍼레이터도 같은 단위·중심과 같은 틀 읽기로 그린다 — 카드가
    같은 함수로 같은 자리에 붙인다 [추정·화면: 공식 1정예화 카드는 재지 않음 — 이 모드의 카드는 2정예화가 있으면 2정예화 그림이라 해당은 2정예화 없는
    오퍼레이터뿐].
  - 카드 창으로 자르기: 추출기(`card_crop`)가 그림마다 카드가 보여 줄 수 있는 부분 — 패널 폭 8.6rem × 4:3 화면의 패널 높이 14.4rem(`theme.css` 1rem
    = min(vw / 19.2, vh / 10.8)라 더 넓은 화면은 덜 보임) — 만 남기고 그 부분의 틀을 적는다(그려지는 자리는 같음). 표준판(긴 변 1024)이 화면 밖 화소에
    해상도를 쓰지 않는다. 창 값(`CARD_*`)은 CSS를 두 번 적은 것이라 `test/local-extract.test.js` 「chararts card window」가 같은지 본다 — 카드 그림의
    단위·중심·패널 폭을 바꾸면 `CARD_*`를 같이 고치고 `chararts_extract.py`를 다시 돌린다(안 하면 잘린 가장자리가 보임).
    (`_skinOffset`이라는 또 다른 위치·크기 값도 있으나 어느 화면용인지 확인 못 해 쓰지 않음.)
    재발 방지: `test/local-extract.test.js` 「chararts card window」·「card_crop」. 블록은 원본 `ChessDetail`의 것을 옮겨 실시간 태그·±차이·병합 안내·调配 태그가 남는다. `has-hud-art`일 때만.
  크기는 KR 캡처(2000×1125, 1rem = 104px) 기준: 직군 아이콘 위 1.97rem·x .24rem, 능력치 줄 .22rem, 체력 막대 0–5.0rem + 「체력」·값 상자(≈1.25rem), 탭 폭 5.86rem,
  아트는 ≈6.7–8.6rem에서 사라짐. 공격 범위 칸 1.1rem·맹약 칸 .91rem 폭(높이 .93rem; 2026-10-14 관리자 결정, 공식 플레이 영상 16:10 화면을 가로 1920
  단위로 잰 ≈110 / ≈91 — 예전 1.2 / 1rem; 같은 영상에서 체력 막대 497·값 상자 125·탭 줄 583×35는 우리와 맞음, 화면이 16:9보다 좁으면 공식·우리 모두
  UI를 가로 폭에 맞춰 줄이고 보드는 높이에 맞추므로 카드가 보드보다 작아 보인다). 한국 서버 표기: 공격 / 방어 / 마항 / 저지 / 비용(ko 「法抗」→마항, 「费用」→비용), 공격 범위, 체력, 특질 / 스킬 / 특성 / 재능.
  **배치 중에도**(드래그 중·방향 고르는 중, `screens/game.js` 2줄 + `detailArt.js placingDetail`) 같은 카드를 띄우고 아트를 더 투명하게(.55), 포인터는 받지 않는다
  (`.dart-placing`) — KR 캡처대로. 보드 쪽(배치 가능 칸·방향 마름모·범위 미리보기)은 다른 작업.
- 맹약 팝업(2026-10-06 후속, 같은 날 다시 짬 — KR 인게임 캡처 21·22): **클라이언트 `autochess_hud_bond_detail_dialog` 그대로.** 처음의 흰 타일·
  「핵심 맹약」·「활성화 필요 인원」 모양(관리자가 준 이미지 1·6)은 도감 화면 것이라 HUD에서는 쓰지 않는다. 캡처 대조: 맹약 줄 간격 170px = 83단위 →
  패널 602×391단위(프리팹 584×379), 위 ≈135(프리팹 132.5).
  - 패널: 위 가운데 고정, 중심이 화면 위에서 322 → 윗변 132.5, 584×379, `detail_bg`. 머리 104 높이(스크롤해도 고정): 맹약 원판(80×80, `bondBoardIcon` +
    아이콘 36, 중심 왼쪽 위에서 43.4 / 49.2), 이름(24, x 80부터), 인원 알약(중심 61.9 아래, x 81.3: 비활성 = `bond_inactive_bg` 빨강 + `title_char_icon`
    #b6b6b6 + 「n/m」 Novecento 18 + 「비활성화」 #fd6969 16, 활성 = `bond_active_bg` + 아이콘 #00f0b4 + `active_icon` ✓),
    오른쪽 위 「중첩 수 n」(25 왼쪽, 34.5 아래, #d0d0d0 / 흰색).
  - 「n/m」(2026-10-10 공식 클라로 확인): n = 그 맹약 인원(`GarrisonBond.charCnt`), m = **맹약마다 하나뿐인 발동 인원** `activeCount`
    (`AutoChessBondItemModel.LoadData`: requireCount = `ActAutoChessBondInfo.activeCount`) — 단계가 여럿인 맹약도 같다(炎 4명 = 「4/3」,
    예전 우리 「4/6」). `AutoChessBattleUIBondDetailView._RenderTitleInfo`가 활성이면 `AUTO_CHESS_BATTLE_BOND_ACTIVE_CHAR_COUNT_FORMAT`, 아니면
    `…INACTIVE_…`을 `String.Format(fmt, n, m)`로 채움; 문자열(CN `main_text`): 활성 `<color=#25FFCD>{0}</color><color=#B0B0B0>/{1}</color>`, 비활성
    `<color=#F0F0F0>{0}</color><color=#A3A3A3>/{1}</color>` — 두 경우 모두 m을 찍는다(색은 hud-art.css `.bpop__needn`/`.bpop__needm`). 공식 HUD 맹약 줄
    (`AutoChessBattleUIBondItemView`)에는 인원 숫자가 없다(중첩 수·이름만 — 공식 모양에서 `.bslot__count`를 숨기는 것과 같음). 같은 m을 upstream 모양의
    줄·팝업 사실 줄·기물 카드 맹약 칩에도 씀(`gameLogic bondRequireCount`); 단계 진행은 단계 칸·점으로 본다.
  - 스크롤 내용(여백 24 / 20 / 30, 간격 19): 맹약 설명 하나(18, 공식 rich text 색 ba.vup #0098DC, ba.vdown #FF6237, ba.rem #F49800, ba.kw #00B0FF,
    ba.acrem #727272, autochess.gray #777777, autochess.dgreen #40B196 — Kengxxiao zh_CN `gamedata_const`)와 구성원 격자
    (`autochess_hud_bond_char_item`: 칸 88, 한 줄 5, 간격 25.5 × 38, 아바타 76 + `avatar_border` 83, 켜진 구성원은 `avatar_active_border` 92×90,
    나머지는 #3b3b3b 50 % 어둡게 — 회색 처리 없음, 등급 배지 30×30 왼쪽 아래 — 스프라이트 rect = 텍스처 45라 상자 그대로, 이름 16 아래). 얇은 스크롤바.
  - **구성원 이름**(2026-12-19, 공식 클라에서 확인): `char_name_text`는 112.39×35.52 상자, 16, 위 가운데, 줄 간격 0.8, 가로 Wrap·세로 Truncate이고
    bestFit 대신 옆의 `Torappu.UI.MultilineBestFit`(`_binary` 꺼짐, `_minSize` 0)가 글자 크기를 정한다: `Awake`가 bestFit을 끄고, 원래 크기 16에서
    한 크기씩 내려가며(`_DecreaseFind`) 상자 폭으로 감싼 글의 높이가 35.52 이하인 첫 크기를 쓴다(`_CheckSuitable`: `TextGenerator.GetPreferredHeight`).
    그래서 긴 이름은 줄을 늘리지 않고 글자가 작아진다. 우리: 이름 칸(`css/hud-art.css .bpop__mname`)의 `max-height`가 그 상자(35.52 + 잉크 여백 4 + 4)이고
    `ui/fitLine.js fitLines`가 그 높이에 들 때까지 글자를 1단위씩 줄인다(`ui/bondInfo.js BondOps`의 ref, 창 크기가 바뀌거나 글꼴이 늦게 오면 다시). 전에는
    줄 수 제한이 없어 리드 더 플레임 섀도우(오퍼레이터, `char_1020_reed2`)가 16에서 세 줄로 접혀 아래 줄 구성원 초상 위에 겹쳤다 — 이제 15단위 두 줄
    (1920×1080·844×390 터치, 모의 화면 정밀 12명). [추정·엔진: 한 줄 높이는 우리 CSS 줄 상자 1.1배로 잰다 — Unity `TextGenerator`의 이 글꼴 줄 높이 × 0.8과
    같은지는 안 봄, 다르면 두 줄 이름이 한 크기 작아질 수 있음.] CSS 대체 모양(공식 그림 없음)은 한 줄 말줄임 그대로. 재발 방지: `test/ui/fit-lines.test.js`.
  - **아이콘 바탕판 없음**(관리자 결정 2026-12-06, 공식 프리팹 대조): 공식 구성원 칸(`autochess_hud_bond_char_item` `img_char_avatar` 76)과 상세 카드의 장착 장비(`act3autochess_char_equip_pair` `icon_equip` 100)는 프리팹에 바탕 노드가 없다. **장비 아이콘 바탕**(2026-12-06, 관리자의 공식 스크린샷 — 아이템을 고른 상세 카드의 스킬 칸): 공식 카드는 장비를 아이템 그림이 아니라 그 함정의 **스킬 아이콘**(`skill_icon_sktok_acarm<번호>_1`·`_2`, 128×128)으로 그리고, 회색 판·옅은 「^」 무늬·오른쪽 아래 점선 「^」 표식·흰 테두리가 그림에 들어 있다. 장착 장비 줄(`UICharacterInfoTabGroupSubPanelInAutochess._UpdateEquip`)은 `ArtCollection.GetSkillIcon(장비 기물 데이터의 mainSkill)`을 `icon_equip`에 넣고, 그 기물의 `skillIndex`는 표 `trapChessDataDict`의 `status.skillIndex`를 그대로 받는다(`AutoChessSquadModel._GatherTrapConfig`) — 공식 클라에서 확인. 표에서 강화 전 장비는 0(→ `_1` 회색), 둘을 합친 강화 후 장비는 1(→ `_2` 금빛)이고, 규정의 조합 결과 장비 5개(`chess_item_6_05/06/08/10/12_e_a`)는 `isGolden`이 참인데도 표 값이 0이다 — 우리는 금빛 장비로 보고 `_2` 자리 스킬의 금빛 아이콘으로 그린다(관리자 결정 2026-12-06: 합성 장비는 금빛 장비 취급이니 바탕도 `_2`; 표 값대로면 `_1` 회색). 우리: `tools/build-data.mjs buildItems`가 아이템 기록에 `skillIconId`(그 스킬의 `iconId` 또는 skillId; 표 `skillIndex`가 0인 금빛 장비는 1 자리; 자리에 스킬이 없으면 생성이 멈춤)를 넣고, `tools/fetch-assets.mjs itemSkillIconIds` → `tools/assets/plan.mjs`가 그 아이콘을 스킬 아이콘(`skills[iconId]`)으로 받는다. `UnitThumb`은 장비의 스킬 아이콘을 `--uthumb-skill`·`has-skill-icon`으로 넘기고 공식 모양 카드의 장비 줄(`.dart__pane .ditem`, `css/hud-art.css`)만 그것을 바탕으로 그린다(아이템 그림은 숨김; CSS 대체 카드와 다른 화면은 그대로). 아이템 카드의 스킬 칸(`ui/detailArt.js ItemDetailArt`)도 같은 아이콘을 CSS 테·판 없이(`.dskill__icon--item.is-plate`) — 아이콘이 없는 서버는 전처럼 아이템 그림에 CSS 판. 화면(2026-12-06, 모의 화면 PREP `render=fallback`, Windows Chrome 1920×1080·844×390 터치): 장비 줄의 강화 전 `_1`·강화 후 `_2`, 아이템 카드 스킬 칸의 `_2`; 휴대폰은 카드 칸이 스크롤되어 끝까지 내리면 두 줄이 다 보임. 판 위 장비 칸 팝업(`act3autochess_equip_slot_panel`, 장비를 끌어 오퍼레이터 위에 올릴 때)도 같은 아이콘이다: `UIAutoChessDragEquipPanel._GetEquipIconSprite`가 칸의 장비 기물로 `ArtCollection.GetSkillIcon(AutoChessBattleUtil.GetCharacterChessData(chessId).mainSkill)`을 고르고, 그 데이터는 장착 장비 줄과 같은 `ChessSquad.inst` → `ConvertToRuntimeCharacterData`라 `_1`·`_2`도 같다 — 공식 클라에서 확인(관리자 공식 스크린샷 2026-12-06과 일치). 우리 팝업(`ui/equipHover.js` `Slot`)도 `itemSkillIconUrl`을 90 칸 그대로 그리고, 아이콘이 없는 서버만 아이템 그림. 팝업 그림(`img_EquipSlot_*`)은 로컬 클라 그림이 없으면 공개 미러 사본(`data/assets.json` `ui['equipSlot/img_equipslot_*']`)으로 그린다(전에는 로컬 그림이 없으면 팝업이 아예 안 떴음). 대체 판(`ui/fallbackField.js`, WebGL 없음)의 `tileHover`는 칸에 `area`가 없어 팝업이 안 떴다 — `area` 없는 칸은 판 칸으로 본다. 화면(2026-12-19, 모의 화면 PREP 대체 판, Windows Chrome 1920×1080·844×390 터치): 장비 하나 쥔 기물 위 팝업의 회색 `_1` 아이콘, 꽉 찬 「장비 교체」 상태; measure `equip-hover/spec.json` 종료 0. 재발 방지: `test/ui/icon-plate.test.js`, `test/local-patch-map.test.js`. 장비 줄의 등급 배지는 공식에 없어 그리지 않는다(관리자 결정 2026-12-06). 장비 교체 창은 자기 판(`equip_replace_avatart_bg` 110 + 초상 70 + `avatart_frame` 74)을 따로 그린다. 그런데 공용 썸네일 `UnitThumb`(`ui/gameComponents.js`)은 upstream 모양 — 티어 색 그라데이션 판, 티어 색 테두리, 깎은 모서리, 정예 금빛 테두리, 장비 아이콘 84 % — 이라 그 판이 세 곳에 남아 있었다(관리자 제보). 이제 `UnitThumb`의 `plate={false}`(`.uthumb--bare`, `css/screens/game-panels.css`)가 그림만 그리고, 공식 그림이 깔린 동안만 쓴다: 맹약 팝업(`hudArt().cls`), 장비 교체 창(`equip_replace_bg`·`avatart_bg`가 있을 때), 공식 모양 상세 카드의 장비 줄(`.dart__pane .ditem` — 그 줄 `detailPanel.js ItemRow`는 CSS 대체 카드와 같이 써서 같은 규칙에 자리로 묶음). 공식 그림이 없는 서버의 CSS 대체 모양은 판 그대로. 콘솔의 장비 원판 `itemRarity/rN`은 본편 창고 그림이라 위수협의 프리팹에는 없다(콘솔은 우리 화면이라 그대로). 화면(2026-12-06, 모의 화면 맹약 PREP, Windows Chrome 1920×1080): 구성원 초상이 `avatar_border` 안에 판·깎은 모서리 없이, 상세 카드 장비 둘이 판 없이 아이콘만. 재발 방지: `test/ui/icon-plate.test.js`.
  - **선택 카드의 그림**(관리자 결정 2026-12-21, 공식 클라에서 확인): 机变·悬赏·机密商店 카드(`card_small_item`)의 컴포넌트
    `AutoChessBattleEffectChooseDraftItemView`는 카드 종류마다 `icon`(86, 프리팹에 바탕 노드 없음)을 채운다 — 아이템은 그 함정의 스킬 아이콘
    (`_RenderEquipItem`, 위 「장비 아이콘 바탕」과 같은 `_1`·`_2`), 悬赏은 적 아이콘(`_RenderEnemyItem`), 机变은 표
    `effectInfoDataDict[effectId].effectDecoIconId`를 버프 아이콘에서(`_RenderBuffItem`). 우리 `ui/choiceOverlay.js resolveSpCard`도 그대로:
    아이템은 `itemSkillIconUrl`(스킬 아이콘이 없는 서버만 아이템 그림), 공식 그림이 깔린 카드에서 스킬 아이콘은 우리 판·테·그림자 없이
    (`css/phase-art.css .spcard__icon.is-skill`); 机变은 `effects.json`의 `decoIconId` 하나만 읽는다. 전에는 전략 종류(`choices.json` tactic
    `kind`·`team`)로 아이콘을 골라 맹약 시즌의 판결 셋(`enemydebuff_select_7/8/9`, 표 `icon_boss_debuff`)을 `icon_enemy_debuff`로 그렸다.
    `tools/build-data.mjs`는 `effectDecoIconId`가 없는 机变 카드에서 멈춘다. 공식 그림이 없는 서버의 CSS 대체 상세 카드 머리
    (`ui/detailPanel.js .dhead__icon`)도 같은 결정으로 가장 가까운 공식 칸을 빌린다: 아이템은 스킬 아이콘만(판·테 없음, `--skill`), 소환물·지도
    유닛은 맹약 팝업 구성원 칸 `avatar_border`(초상 76 둘레 83)를 CSS로 옮긴 회색 안쪽 테(`--token`, ②), 적은 悬赏 카드 아이콘 칸(#1b1b1b, 테
    없음, `--enemy` ② — 등급은 꼬리표 `drank`가 말해 보스·정예 테는 뺌). 시안과 결정: 관리자의 연구 노트 「판 안 무리 — 클라 확인과 시안」.
    재발 방지: `test/ui/icon-plate.test.js`(「the choice cards draw the official card's icon」).
  - 구성원이 켜지는 조건(2026-10-22 공식 클라로 확인, 관리자 제보: 투자자 팝업에서 정비 구역의 실버애쉬 더 레인프로스트가 어둡게): 맹약의
    `activeType`을 따른다 — `AutoChessBattleUIBondCharItemView.Render`가 `AutoChessBondCharModel.isActive`로 `_activeBorderObj`를 켜고
    `_inactiveMaskObj`를 끄며, isActive = `AutoChessBattleUtil.CheckIfCharBondActive`: 그 플레이어의 ChessInst 중 일반 id가 같은 것이
    ALL(투자자·예견·기적)이면 어디에 있든, BATTLE·MANI면 전투 중(필드)일 때. 정예(`_b`)도 일반 id로 맞춘다. 그래서 투자자·예견·기적은 정비 구역
    구성원도 켜진다(전에는 모든 맹약에서 필드 구성원만 켬). 임시 칸 5개도 소유로 켠다 [추정]: 클라는 ChessInst를 전부 도는데 임시 칸이 ChessInst인지는
    안 읽음. 코드 `gameLogic memberLit`.
  - 결석(본판 금지) 구성원은 **목록에서 뺀다**(2026-10-13 관리자 결정, 관리자가 공식 화면에서 확인 2026-11-16): 공식
    `autochess_hud_bond_char_item`·`AutoChessBondCharModel`에 결석 상태가 없다. 맹약이 전부 꺼진 선발 pick(`m.private.diyBanned`)도 같이 빠진다
    (`gameLogic bondMembers`; 예전 빨간 원 ✕ 표시는 없앰). 「成员 x/y」의 y도 그만큼 줄고, 머리의 「n/m」(`activeCount`)은 그대로.
  - 변형 구조체 + 맹약 장비를 낀 선발 오퍼레이터(2026-10-13, 관리자 제보: 그 맹약 목록에 빈 칸 「선」): `bondMembers`의 변형 구조체 행도 선발 행처럼
    오퍼레이터의 합성 기록(일반형)·동료의 pick을 단다 → 그 오퍼레이터 그림·이름, 누르면 그 오퍼레이터 카드.
  - 설명은 **현재 효과만**(2026-10-13, 사용자 KR 캡처 「기민」 + 공식 클라): `_RenderContent`가 `_descText` 하나에
    `AutoChessBattleUtil.GetBondDesc(bondId, stack)`(맹약 효과 문구의 자리표시를 기본값 + 층당 값 × 중첩 수로 채움 = 우리 `formatBondEffect`,
    원본의 当前效果)를 쓴다. 원본의 단계 칸·当前效果 제목·맹약 전체 문구는 공식 모양에서 숨김(本局禁用 맹약은 当前效果가 없어 전체 문구를 남김). 글자색은
    스크립트 `_activeDescColor` 흰색 .9 / `_inactiveDescColor` 흰색 .8, `test_desc` 줄 간격 .9.
  - 패널 밖 < > (`btn_prev`/`btn_next` 100×100, `arrow` 87×86, 중심에서 −344 / +339): 맹약 줄 순서의 이전 / 다음 맹약(`hudArt.js BondNav`, game.js 1줄).
  - 맹약 줄에서 연 원: `group_select` — 좌우 괄호 `select_frame`(21×61, ±34.5, 8.4 위).
  - 그림: 웹 소재(`hudBondItem/select_frame`)와 로컬 추출(ui/battle `detail_bg`, `bond_inactive_bg`, `bond_active_bg`, `title_char_icon`, `active_icon`,
    `avatar_border`, `avatar_active_border`, `arrow`), 없으면 CSS 색. `bondStrip.js` 훅: 원판 style, 알약, 중첩 수. ko 「尚未激活」 → 「비활성화」.
- 전투 HUD(2026-10-06, KR 캡처 18): 라운드 띠 가운데는 `bg_battle` + `icon_battle` + 처치 수 「6/9」(이미 공식 모양, 처치 수만 호박색으로). DP 표시는
  기본 게임의 전투 코스트 패널이라 오토체스 번들에 프리팹·그림이 없어 캡처대로 [추정·화면]: 상자 없이 흰 마름모 「C」 + 숫자(Novecento ≈.66rem) + 흰 밑줄,
  오른쪽 끝. 높이는 공식 CN 규정 전투 화면(1920×1080, 관리자 캡처 2026-11-27)대로 아래 가운데 「누구의 전장」 막대(`panel_ob_info`,
  `.obinfo__bar`: 아래 84·높이 40 단위)와 같은 높이 — 칸 가운데를 104 단위에 둔다. 전에 KR 캡처에서 읽은 2.3rem은 약 120 px 높았고,
  그 위에 얹은 지령 초상도 같이 높아 보스전 순위 창 셋째 줄과 겹쳤다. 원본 「COST」 글자는 숨김.
  막대와 코스트는 둘 다 화면 아래에서 잰다: 관전 막대(`ObInfo`)는 클라 전투 HUD의 `.chud__bottom` 안에 그려지는데, 그 상자가 가운데 맞춤을
  `transform`으로 하면 막대의 `position: fixed` 부품(`.obinfo__bar`·`__self`·`__lost`)이 화면 대신 그 상자를 기준으로 놓여 막대가 .3rem 높아지고
  (코스트 숫자가 막대보다 낮아 보임, 관리자 로컬 확인 2026-11-27) 「이 박사는 시뮬레이션을 떠났습니다」 창(`ob_player_lost`)이 화면 아래로 빠졌다 — `.chud`·`.chud__bottom`에는
  transform·filter·contain·will-change를 쓰지 않는다. 고친 뒤 1920×1080에서 숫자 가운데가 막대 가운데보다 2.4 px 아래(공식 캡처 2.5 px).
  재발 방지: `test/ui/obinfo-fixed-place.test.js`
- 왼쪽 플레이어 목록: 솔로 모드에서는 **숨긴다** — `teamPanel.js` 훅에 `is-solo`(플레이어 한 명). 공식 클라에서 확인(2026-11-16): 목록 패널
  (`AutoChessBattlePlayerStatusPanel`)은 `AutoChessBattlePlayerStatusGroupModel.isAvatarListVisible` = `canDisplayAvatar`(로딩 중이 아님 등)이고
  모드 종류(`ActAutoChessModeData.modeType`)가 `SINGLE`이 아닐 때만 보인다 — 멀티(AI 팀원이 있는 협동 포함)는 그대로 보임, KR 솔로 캡처(정비·전투)와 같음.
  같은 모델의 관전 패널(`isObPanelVisible`, `_UpdateObPanelVisible`)은 다른 것이다: 연합 방어·보스 전투 상태에서는 그 주 하위 상태일 때, 그 밖에는
  관전 중 보는 플레이어 색인(`playerViewIndex`)이 0보다 클 때만 켜진다(플레이어 수는 안 봄).
- 저지 수(阻挡)와 에기르 포식(2026-10-06 확인): 실제 대전 경로(매치 하네스 정비 → `m._normalOpts` → 실제 `Battle`)에서 深巡·幽灵鲨·斯卡蒂 + 앞 칸 오퍼레이터를
  한 줄로 놓으면 深巡 3 → 7(먹은 셋의 기본 저지 2+1+1), 斯卡蒂 1 → 2(관리자 스크린샷의 斯卡蒂 2와 같은 +1). 카드가 읽는 값 — 전투 중 `unitStatsEntry(u, u._s)`,
  정비 중 「开战时」 미리보기 `Match._unitStatsOf`(battleStart 훅까지 실행) — 둘 다 7·2이고 원본 카드도 같은 값(초록 +4)을 보인다. 시뮬레이터 문제 없음.
- 위치 수정(2026-10-06 2차): 라운드 띠 중심을 화면 위에서 34단위로(`player_info_view` 위 고정 156 높이, `group_hud` +44 — 전에는 약 62단위라 위 공백이 컸다),
  🔍 버튼은 띠 중심보다 6.5 위, 맹약 줄은 위에서 55(`bond_list_info_view`, 원 중심 88), matte 96 높이·최소 420 폭, 준비 완료는 틀(161×57) 안에서 판이
  3.1 왼쪽·1.3 아래이고 아이콘·글자는 `panel_content` 기준(글자 중심 판 중심 +17.6, 아이콘은 글자 왼쪽 끝에서 19.7), 플레이어 목록 판은 초상 왼쪽 17(전에는 8.5).
- 그대로 둔 것: 단축키(원본).
- 관리자 제보 수정(2026-10-06 3차):
  - 왼쪽 벤치 칸 선택 불가: 정보 카드의 탭 내용(`.dart__pane`, pointer-events auto)이 벤치 줄(y ≈ 620–790, 2000×1125)과 겹쳐 0–2번 칸
    (x ≈ 300–630)을 누르면 카드가 받았다(elementFromPoint = `.dgarrison__head` 등). 이제 탭 내용은 누름을 보드로 넘기고 버튼·링크·`[title]`·
    썸네일만 받는다(hud-art.css). 탭 줄·머리·능력치 칸은 그대로 받는다.
    → 2026-10-14 관리자 제보로 머리·능력치 칸도 넘긴다: 협동 보스 정비의 오른쪽 절반은 보드가 좌우로 뒤집혀(열 c → 20 − c) 보드 6–10열이 카드
    밑(화면 x < 8.6rem)에 깔리고, 그 칸의 기물은 누르지도 끌지도 못했다(1920×1080, elementFromPoint = `.dart__head` / `.dart__mid`; 왼쪽 절반·
    일반 정비는 덜 쓰는 0–4열). 공식 플레이 영상에서도 오른쪽 절반의 카드는 왼쪽이라 카드를 옮기지 않는다. 이제 카드에서 누름을 받는 것은 닫기·탭
    줄과 머리·능력치 칸 안의 버튼(맹약 칩)·`[title]`(능력치 툴팁)·썸네일뿐이다. 실제 서버 보스 정비 오른쪽 절반에서 카드를 연 채 카드 밑 기물 선택,
    카드 밑 ↔ 밖 이동(`g.move`), 맹약 칩 팝업, 탭 전환을 확인. 남는 막힘: 탭 줄이 임시 줄(보드 8행) 몇 칸을, 맹약 칩이 9–10행 한두 칸을 덮는다.
    탭 스크롤(관리자 제보 2026-10-12 「장착 아이템 설명이 잘림」): 공식 카드는 탭마다 세로 ScrollRect(`detailedPanels`의 `group_*` `scroll_desc`)라,
    탭 내용(`.dart__pane`)을 카드 남은 높이(최소 1.6rem)에서 따로 스크롤하는 칸으로 바꿨다(스크롤바 없음, 더 있는 쪽 가장자리 흐림, 끝은 왼쪽 아래
    모서리 버튼 위까지 여백). 위 누름 넘김은 그대로 두고, 글이 넘쳐 스크롤이 필요할 때만(`is-scroll`) 탭 내용이 휠·터치를 받는다 — 그때는 그 아래
    벤치 칸을 카드를 닫거나 탭을 바꿔야 누를 수 있다. 세트 효과 줄이 붙은 아이템 두 개면 1920×1080에서도 넘친다.
  - 선택 마름모가 카드를 덮음: `Underframe`이 마름모를 따로 그린다(`.uframe.uframe--dia`, 버튼 없는 층). 공식 모양에서는 z 8로
    카드(z 9) 아래, 撤退·出售 버튼(`.uframe[data-uid]`)은 그대로 z 12. 원본 모양은 둘 다 z 12라 보이는 것은 같다.
  - 채팅 자동 스크롤: 원본 `ChatLog`는 맨 아래에서 24px 넘게 올라가 있으면 새 줄에 따라가지 않는다 → 내가 보낸 줄이면 항상 맨 아래로,
    한 프레임 뒤에 한 번 더(줄바꿈·글꼴이 늦게 잡힐 때). headless에서는 맨 아래에 있을 때 원본도 따라갔으므로 제보 때는 조금 올려 둔 상태였다고 본다 [추정].
    관리자 제보 2026-10-25(협동 방에서 입력하는 동안 남의 새 줄에 스크롤이 안 따라감): 로그가 클라이언트 보관 한도(60줄)에 차면 새 줄마다
    맨 위 줄이 빠지고, Chrome의 스크롤 앵커링이 scrollTop을 옮기면서 생긴 scroll 이벤트를 「읽는 사람이 위로 올림」으로 읽어 따라가기가
    꺼졌다(입력 여부와 무관, 내 줄은 늘 내려 주므로 입력 중에 드러남). `.chat__log`에 `overflow-anchor: none`. Windows Chrome에서 재현·확인
    (`test/ui/chat-scroll.e2e.test.js`: 수정 전 맨 아래에서 200px, 수정 뒤 0px). 위로 올려 읽는 중에는 맨 위 줄이 빠질 때 글이 한 줄씩 위로 밀린다.

## 상점 화면 (2026-10-06)
관리자 요청: 상점을 실제 게임과 같게. 근거는 EN 클라이언트 `ui/autochess/[uc]autochessbattle.ab`의 프리팹(`autochess_shop`, `autochess_shop_card_item`,
`autochess_shop_cost_item`, `autochess_shop_bond_item`)과 관리자가 준 실제 게임 스크린샷 3장.
- 그림: 웹 소재(`data/assets.json` ui `shopPanel/*`·`shopCard/*`·`garrisonTypeIcon/*`)라 로컬 클라이언트가 없는 플레이어도 같다. 가격 육각형
  (`cost_bg_1`/`cost_bg_2`)만 로컬 추출본(ui/battle)이라 없으면 원본 CSS 육각형. 웹 그림이 없으면 `has-shop-art`가 붙지 않아 원본 모양 그대로.
- 크기: 프리팹 단위(카드 158×176, 승급 111×175, 접기 상자 168×184, 버튼 128×55). 1단위 = 1920×1080 기준 1.5px(클라이언트 값, 근거는 「정비 화면 HUD」
  「크기 단위」; 2026-10-06까지 스크린샷으로 맞춘 1.08px). 단 6칸 상점(약 1270단위)이 왼쪽 아래 원본 버튼(소통·채팅·설정·설명·전체 화면, 약 4.4rem —
  공식 정비 화면에는 없음)을 덮지 않도록 `min(.015rem, (100vw − 4.75rem) / 1270)`: 16:9에서 6칸이면 약 1.15px로 그려진다.
- 상점 줄의 상자(`.shopbar__row`)는 누름을 받지 않고 그 안의 부품(승급·카드·자금)만 받는다: 21:9 화면(2560×1080)에서 줄의 위 여백 — 바 그림자
  `shadow_total`의 거의 투명한 끝(알파 7/255 이하) — 이 대기열 칸 아래 끝 3px과 겹쳐, 보이지 않는데 누름만 막았다.
  재발 방지: `test/ui/playtest5-ui.e2e.test.js`.
- 정렬 수정(2026-10-06 2차, 관리자 제보): 원인 둘. ① 클라이언트에서 9-slice(`m_Type` 1 + `m_Border`)인 그림을 `100% 100%`로 늘려 그렸다 —
  가장자리 빛·여백까지 늘어나 판과 틀이 어긋남. 이제 `border-image`로: `ready_bg` 48×49(테두리 23), `ready_frame` 23×20(l 9 / b 7 / r 10 / t 8),
  `cancel_bg` 51×49, `frame_mid_normal`(t 18 / b 12), `matte`(l·r 178), `bg_player_list`(l·r 30, t·b 25), `acbattle_img_bond_title`(l·r 9, t 8, b 6).
  (`bg_board`도 9-slice지만 균일한 반투명이라 그대로.) 웹 소재 PNG 크기는 `battle_repeatline`·`repeat_line`(1px 작음) 말고 모두 스프라이트 rect와 같다.
  ② 손으로 맞춘 위치가 프리팹과 달랐다: `upgrade_disable`/`upgrade_max` 그림에 LEVEL·잠금 아이콘이 박혀 있는데 우리 LEVEL 글자를 또 그림(→ 그 상태에서는 숨김),
  LEVEL·숫자·「승급」 위치(상자 위에서 51.5 / 75.5 / 157.6, 프레임 안 기준 18.5 / 42.5), 자금 알약(접기 상자 윗변에 중심, −18.8), 접기 상자 그림(3.5 왼쪽·위),
  동결/갱신 아이콘(중심 −26.5)·글자(+18.5, 1 위)·갱신 판(147 폭, 1 왼쪽).
- 카드: 오른쪽 위 초상화, 왼쪽 흐린 워터마크 = 기물의 첫 特质의 유형 아이콘(프리팹 `garrison_icon` 65×65·35 %, `garrisons.json eventTypeIcon`
  → `garrisonTypeIcon/icon_*`; 스크린샷의 에스텔·아르케토·锡人과 맞음. 刺玫는 우리 데이터 icon_bond인데 스크린샷은 icon_gold — 2026-10-06 확인:
  프리팹 `garrison_icon`은 그림이 비어 있고 카드 스크립트 `_garrisonIcon`이 실행 중에 채운다(채우는 규칙은 아직 안 읽음). CN 표는 두 시즌 모두 icon_bond
  (act1 `garrison_25` 获得时 盟约+2, act2 `garrison_154` 休整期结束时 维多利亚+1)이고, 한국 서버 표는 구할 수 없다(Kengxxiao YoStar 저장소는
  2025-11에서 멈췄고 `act1vautochess`만 있음, 클라이언트 표는 `anon/*.bin` 암호화). **해결(2026-10-06, 관리자 KR 캡처):** 지금 시즌 KR 벤델라(刺玫)
  카드 워터마크는 사슬(icon_bond), 정보 카드 特质 칩은 「지속 중첩」 <휴식 기간 종료 시> 활성화된 [빅토리아] 중첩 수 +1 = 우리 데이터(act2 `garrison_154`)와 같음
  → 규칙·데이터 모두 맞다. 처음 스크린샷의 icon_gold는 다른 시즌·다른 카드였던 것으로 본다. 정비 능력 特质(예: 락락 <획득 시>)는 마름모(icon_gold)),
  맹약 줄(14px #b7b7b7) 위에 이름 띠(직군 아이콘 + 이름 16px), 아이템은 설명 없이 그림 + 이름, 팔린 칸 `[ NO INFO ]`, 돈이 모자라면 회색 막.
  업로드 화면에 없는 원본 기능(스킬·모듈 표시, 두 번 눌러 사기)은 남겼다(승진 가능 표시는 2026-11-29에 지움 — 아래 「상점 카드 칩」). 스킬 아이콘은 오른쪽 아래(관리자 요청).
- 동결 카드(2026-10-14, 관리자 제보 「자금이 적을 때 동결 효과가 다르다」): 프리팹에서 `state_fx_frozen`(아래쪽 `ice_matte` 159×67 + `icon_ice`)은
  `disable_matte`(#5b5b5b 60 %)와 따로 있는 층이고 그보다 위(그리고 `group_char`의 이름 띠보다 위, `btn_double_check`보다 아래)다. 우리 CSS는 둘을
  카드의 `::after` 하나에 넣어 살 수 없는 카드(또는 잠긴 상점)에서는 회색 막이 얼음 매트를 덮어썼다 → 얼음은 `.scard__ice`(매트 = 배경, 눈송이 =
  `::before`, z 6)가 그리고 `::after`는 회색 막만. 디버그 자금(넉넉함)에서는 회색 막이 안 붙어 보이지 않았다.
- 카드 테두리(2026-11-10): 공식 카드(`AutoChessBattleShopCardView`)는 오퍼레이터 카드의 `group_frame`(`_charLevelFrame`, 세 상태)을 기물 단계로
  고른다 — VI단계 `frame_lv3`(주황), V단계 `frame_lv2`(금), 그 밖 `frame_lv1`(청록)(공식 클라에서 확인). 우리는 그때까지 금 테두리를 선택 중·
  정예 승진 가능 카드에 썼다 → 단계대로(관리자 결정 2026-11-10). 선택 표시는 첫 탭 확인(`btn_double_check`)이 맡는다(승진 표시는 아래 「상점 카드 칩」대로 없음).
  아이템 카드는 공식이 테두리를 고르지 않아 그 칸의 이전 상태가 남는다 — 우리는 늘 `frame_lv1` [추정·화면: 이전 상태가 남는 화면을 공식에서 못 봄].
- 상점 카드 칩(2026-11-29, 관리자 결정 2026-11-29 「공식처럼」, 기본·우르수스 두 테마): upstream이 카드에 붙인 칩 셋 — 보유 수 마름모 줄
  `.scard__pips`(「보유 n/m」), 「정예 승진 가능」 띠 `.scard__mergetag`와 금 테두리 빛 `.scard.is-merge`, 값 0 카드의 「FREE」 배지 `.scard__free` —
  를 지웠다. 공식 카드 `autochess_shop_card_item`(기본 `ac_n_initial`·우르수스 `ac_n_iron` 두 프리팹)에 그런 노드가 없고, 컨트롤러
  `AutoChessBattleShopCardView`의 필드(`_cost`·`_emptyToggle`·`_charToggle`·`_level`·`_notEnoughNode`·`_freezeNode`·`_enoughToggle`·`_twoPhase`·
  `_repeatedFxNode`·초상·직군·특질·이름·맹약 줄·`_charLevelFrame`·`_diffTag`/`_diffSprites`·장비 그림·이름)에도 보유 수·승진 표시가 없다
  (`root_square_fx/square_fx`는 `_diffTag` — `ChessSquad.diff`가 NONE이 아닐 때만 켜지는데 그 값을 채우는 곳을 못 찾음, 아래 「우르수스 단결단 테마 HUD」 상점) — 공식 클라에서 확인.
  같은 기물은 공식처럼 카드 빛(`_repeatedFxNode` = `state_fx_triple`)으로만 보이고, 승진 뒤 자리는 첫 탭이 여는 상세 카드의 「정예 승진 가능: …」 줄이 말한다
  (`mergeHint`; 카드의 `is-merge`는 시험이 고르는 상태 이름으로만 남음 — 그리지 않음). 가격 자리 `root_cost`는 `AutoChessBattleShopCostView`가
  늘 그린다: `Render(price, coins)`가 숫자를 쓰고 `_enoughToggle`(price ≤ 자금)을 고를 뿐 공짜 상태가 없다 → 보상 제안 카드(특수 상품, 우리
  `shop.rewardOffer`)도 가격 육각에 「0」. 숫자 색은 `AutoChessBattleShopViewModel.CalcPriceColor(price, 기물 purchasePrice)` — 시즌 표
  `autoChessData.constData`의 `normalColor`(#ffc600)·값이 낮으면 `discountColor`(#59f4ca)·높으면 `premiumColor`(#ff5454), `SetPriceColor`가
  자금이 될 때의 숫자에 칠함; 그래서 0인 보상 카드는 할인 색이다. 우리: `shopArt.js`가 `data/config.json constants`의 두 색을
  `--sa-price-discount`·`--sa-price-premium`으로 넘기고 `css/shop-art.css`가 `.scard__price.hex--discount`·`--premium`의 숫자에만 쓴다(손 색 없음;
  보통 색은 그전 규칙 #ffc600 그대로). 보상 카드 가격은 서버가 보내는 값(우리 `economy.rewardOffer.price` 0) [추정·서버: 공식 서버가 특수 상품에 보내는 가격은 클라에 없음 — 0으로 봄].
  전에는 우르수스 테마에서 「FREE」 배지가 좁은 자리(`.scard__price` 자리)에 끼어 글자가 세로로 쌓였다(관리자 모의 화면 2026-11-29).
  화면(2026-11-29, 모의 화면 규정 PREP, 데스크톱 1920×1080·휴대폰 터치 844×390): 우르수스 `roll-spec`·`shop-spec`(비공개 조사 기록) `measure` 실패 0
  — 보상 카드 3장 가격 「0」·`cost_bg_1` 판; 기본 테마도 같은 spec(테마만 바꿔)으로 칩 없음·「0」을 봄(그때 실패 2였던 승급 칸 로마 숫자 `.lvcard__num`의 글자 상자 넘침은 아래 「승급 칸 레벨 숫자 칸」에서 고침). 공식 화면이 없어 `compare`는 못 함.
  안 쓰게 된 번역 키 `已拥有 {copies}/{need}`·`可晋升`은 번역 파일에 남아 있다.
- **승급 칸 레벨 숫자 칸**(2026-11-29): 규정 기본 테마의 공식 레벨 글자(`ac_n_initial` `group_upgrade` `text_num`·`text_num_before`)는 84×52 Text(Bold 50, MiddleCenter, 세로 넘침 Overflow)가
  84×54 `RectMask2D`(`root_dynamic_text`) 안에 있고, 가운데가 승급 칸(112×188) 가운데보다 1 왼쪽·위에서 76(공식 클라에서 확인). 우리 `.has-shop-theme .lvcard__num`은 폭 84·1 왼쪽,
  줄은 프레임(위에서 35) 안 46 — 아래 「HUD 숫자 글꼴」 ④의 0.07 em(3.5)과 Krona One 1.5를 더한 자리(전에는 맹약 EN 값 47.5를 그대로 써 1.5 아래). 두 판 모두 줄 높이는
  `normal`(Krona One 올림·내림 1.25 em, 줄 간격 0 — 46에서 57.5): `1`이면 46 상자가 글자 줄 위아래를 5.75씩 잘라 `tools/ui-check.mjs measure`가 넘침으로 잡았다(「IV」, 데스크톱·휴대폰).
  상자는 `top`에 가운데 맞춤이라 높이가 바뀌어도 글자는 그대로. 화면(2026-11-29, 모의 화면 규정·맹약 PREP, 데스크톱 1920×1080·휴대폰 터치 844×390): `.lvcard__num` 예외를 뗀
  `triple-default`·`triple-act2-default`·`levelup-default`·`levelup-act2-default` spec(비공개 조사 기록) `measure` 실패 0. 공식 화면이 없어 `compare`는 못 함.
  재발 방지: `test/ui/playtest6-elite.test.js` 「a merge-completing card carries no chip …」·「a pick-one offer's card shows its price 0 …」·「the shop CSS styles none of those chips …」(FREE 배지와 승진 띠를 되돌리면 앞의 둘이 실패하는 것을 봄); 색은 원인 제거 — `shopArt.js`가 표의 색을 읽음(`test/ui/shop-iron.test.js` 「a card's price colours come from the season table's constData …」)
- 같은 기물 빛 — 기본 테마(2026-11-29, 관리자 결정 2026-11-29 「우르수스 판 부품을 쓰기 전에 기본 테마 프리팹과 대조, 다르면 기본 테마대로」):
  공식 카드 컨트롤러의 `_repeatedFxNode` = `state_fx_triple`은 기본 테마에도 있다(규정 `ac_n_initial`, EN 클라 `autochessbattle.ab`의
  `autochess_shop_card_item` 모두 — 공식 클라에서 확인). 켜는 조건(`canComb`·`hasSame`, 우리 `sameChessLit`)은 아래 「우르수스 단결단 테마 HUD」 상점과 같다.
  대조(규정 기본 `ac_n_initial` ↔ 우르수스 `ac_n_iron`): 같음 — 클립 `loop_triple`(2.5초, 쓸기 offset·알파 곡선), 층 둘의 재질(`m_triple_sweep`·
  `m_card_triple_outline`, `img_uifx_sweep_03`, 타일 1 × 0.6, 색 #FF9400 8C·#FFD83D CC), 입자 셋(`particle_1`–`_3`의 기록 전부). 다름 — 노드 상자
  (기본 155×187 카드 그대로, 우르수스 156×190.2·(0.5, −2.4)), `fx_loop`·`fx_outline`의 자리(기본: 아래에 붙고 피벗이 윗변이라 y 뒤집기가 윗변을
  축으로 카드 위로 접힘, 155×186·154.5×186 / 우르수스: 늘이기·가운데 피벗), outline 마스크(기본 `frame_outline_notag`, 우르수스 `frame_outline`),
  `particle_ctrl` 자리(기본 카드 가운데에서 57 아래, 우르수스 아래 변에서 39 위). EN 맹약 하반기 판은 같은 짜임에 클립 이름(`loop_line`)·상자
  (155×131, 20 아래)·입자 자리가 또 다르다. 우리: 규정 기본 판(`has-shop-theme`, 테마 없음)이 추출기의 기본 테마 부분 추출
  (`tools/local-extract/autochess_themes.py` `PARTS` → `themes/ac_n_initial/prefabs.json`, `part` 1 — 효과 노드는 통째로, 조상은 상자만)을
  `ui/prefab/view.js useGroupPack`으로 받아 `shopArt.js cardTriple`(우르수스와 같은 함수 — 자리·마스크·입자는 팩에서)로 그림; 뒤집기는 Unity처럼 피벗을
  축으로(`transform-origin`). 「主题动画」 설정은 테마에만 걸림(기본 판은 reduce-motion만). 맹약 하반기 기본 판(2026-11-29): EN 클라의 전투 번들
  `ui/autochess/[uc]autochessbattle.ab`(CN 클라는 규정으로 넘어감)의 같은 노드 — 재질·그림·입자 기록·클립 곡선이 같고(클립 이름만 `loop_line`), 노드는
  158×176 `btn_card` 안 155×131(가운데에서 20 아래), 층 둘은 158×175 가운데 피벗으로 뒤집기, `particle_ctrl`은 노드 가운데(공식 클라에서 확인). 우리:
  추출기 `PARTS`의 `autochessbattle`(EN 클라·EN CAB 색인, 프리팹 키는 번들 뿌리 밑 `shop/…` — `Prefabs/` 밑이 아님, 쓰는 클립만 읽음 — 번들의 다른
  클립에 읽는 이가 없는 곡선이 있음, 효과 노드가 가리키는 그림·재질만 씀)이 `themes/autochessbattle/prefabs.json`을 쓰고, 테마 없는 상점 막대가
  `has-shop-art`만이면 그 팩을 받아(`shopBar.js defaultFxGroup`) 같은 `cardTriple`이 그 판의 상자·자리로 그린다; 빛 CSS(`.scard__triple*`·
  `.lvcard__lvup*`)는 `.has-shop-art` 밑. 화면(2026-11-29, 모의 화면 맹약 PREP): `triple-act2-default-spec.json` `measure` 실패 0. 규정 화면(2026-11-29,
  모의 화면 규정 PREP, 데스크톱·휴대폰 터치): `triple-default-spec`(비공개 조사 기록)
  `measure` 실패 0(층 둘·입자 14–15칸). 재발 방지: `test/ui/shop-iron.test.js` 「a shop bar without a theme takes the part extract of its default
  look …」·「the 盟约 default card's same-chess light is the battle bundle's state_fx_triple …」, `test/local-extract-themes.test.js` 「a part writes
  only what its effect node uses …」·「盟约's battle bundle read in part …」, `test/ui/shop-iron.test.js` 「the 规程 default card's same-chess light is ac_n_initial's …」(피벗 축을
  빼면 실패하는 것을 봄), `test/local-extract-themes.test.js` 「a theme read in part …」·「the default theme read in part …」.
- 레벨 업 빛 — 기본 테마(2026-11-29, 같은 관리자 결정): 승급 칸 컨트롤러는 기본 테마에서도 상점 레벨이 오르면 `_upgradeAnim` = `btn_upgrade_level_up`을
  튼다(규정 `ac_n_initial`·EN 맹약 `autochessbattle.ab` 모두 — 공식 클라에서 확인). 노드 `fx_level_up`은 우르수스 판과 전혀 다르다: RectMask2D 상자
  112×188(1 아래) 안에 `matte`(Image `img_uifx_alphamask_01`, z 180° 회전, #004C47, `img.a` 0 → 0.796 → 0, 보통 섞기), `grad`(같은 그림, `m_add`
  더하기 #ADFFF0, 180°, `ay` −6.7 → 103.8·`img.a`), 빈 상자 `root_arrow`(`ay` −166 → 162, 0.233초에 상자 밖) 밑 `arrow1`·`arrow2`(`fx_arrow`, `m_add`
  #9BFFDF α .53), `outline`(`check_frame_fill`, 재질 `m_upgrade_outline`) — 클립 0.333초(우르수스 1.17초). `outline`의 셰이더는
  `Torappu/UI/Dissolve/UI-DoubleDissolve-Tex`이고 `_ImageControl` 1이라 Image 색 #000000은 색이 아니라 녹이기 문턱이다: 문턱1 = 2·R − 1(클립 `img.r`
  0 → 1로 −1 → 1), 문턱2 = 2·G − 1(G 0, 둘째 녹이기 텍스처 없음 = 흰색이라 늘 남김), 남김 = smoothstep(sat((잡음 r − 문턱) ÷ `_Dissolve1Smooth` 0.449)),
  색 = 그림 × 재질 `_Color` #DFFFFA × `_ColIntensity` 1, α = 그림 α × 정점 α(`img.a` 0 → 0.392) × 남김, 섞기 SrcAlpha/One(더하기) — 공식 클라에서 확인.
  곧 테두리가 0.07초에 켜졌다가 문턱이 잡음을 넘으며 0.3초까지 녹아 사라진다. 우리: 추출기가 재질의 셰이더 이름을 셰이더 번들에서 읽어 그 셰이더면
  조절값을 `dd`로 남기고(`tools/local-extract/autochess_themes.py DOUBLE_DISSOLVE` — 재질은 예전 셰이더의 속성을 그대로 지녀 `m_add`에도
  `_ImageControl` 1이 있어 속성만으로는 못 가림), `ui/shopArt.js ironLevelUp`(우르수스와 같은 함수)이 기본 테마 부분 추출 팩으로 그린다 — 부분 추출은
  조상의 컨트롤러가 없어 클립은 노드 자신의 Animation의 한 클립, 회전은 피벗을 축으로, 움직이는 상자(`ay`)는 제 높이에 대한 `translate` 백분율(값만,
  합성기 속성), 빈 상자의 자식은 그 상자의 움직임을 저마다 받는 층으로 펼침(묶으면 그 묶음이 쌓임 맥락이 되어 더하기가 안에서만 섞임), `outline`은
  그림 알파 × 틴트 색. 녹이기는 CSS에 낱 칸 문턱이 없어 잡음을 0–1 고른 분포로 본 평균 남김을 α에 곱해 그린다(테두리가 알갱이째가 아니라 흐려지며
  사라짐 — 낱 칸 녹이기는 관리자 메모의 남은 일). 「主题动画」은 테마에만, 기본 판은 reduce-motion만. 맹약 하반기 기본 판의 같은 노드는 짜임·재질·
  클립 이름이 같고 상자(112×176, 0)·`matte` 자리(−68.43)·`outline` 높이(175)·`root_arrow` 곡선 값(−160.9 → 149.7)만 다르다(공식 클라에서 확인) — 같은
  함수가 그 판의 팩(`themes/autochessbattle`, 위 같은 기물 빛 — 노드는 `autochess_shop`의 `main_view/state_unfold/…`, 꺼져 있음)을 그대로 그린다
  (2026-11-29, 맹약 PREP `levelup-act2-default-spec.json` `measure` 실패 0 — 휴대폰 보기에서 0.333초 클립의 80 ms 순간에 층이 둘만 잡힌 적이 한 번
  있음, 잼 때의 시각 탓; 재발 방지 `test/ui/shop-iron.test.js` 「the 盟约 default upgrade box's level-up light …」 — 두 번째 자리를 빼면 실패하는 것을
  봄). 화면(2026-11-29, 모의 화면 규정 PREP, 승급 칸을 두 번 눌러 80 ms 뒤, 데스크톱·휴대폰 터치):
  `levelup-default-spec`(비공개 조사 기록) `measure` 실패 0(층 다섯). [화면 미확인: 공식 화면과 나란히 본 적 없음]
  재발 방지: `test/ui/shop-iron.test.js` 「the 规程 default upgrade box's level-up light is ac_n_initial's fx_level_up …」(`dd` 처리를 끄면 실패하는 것을 봄),
  `test/local-extract-themes.test.js` 「a material keeps the double-dissolve controls only when its shader is that one …」(셰이더 검사를 빼면 실패하는 것을 봄).
- 첫 탭(선택) 상태(2026-10-06, KR 캡처 20): `btn_double_check` group_able — 카드 아래쪽에 `bg_doublecheck1`(158×125, 청록, 카드 중심보다 25.5 아래),
  「구매 확인」 22 Heavy #dcfff7(중심보다 62 아래), 아트 어둡게; 살 수 없을 때 group_disable(`bg_doublecheck2` 회색, #e4e4e4). 원본의 「한 번 더 누르기」와
  들어 올림은 남김. 동시에 왼쪽 기물 정보 카드가 그 오퍼레이터(立绘 포함)로 열린다(원본 동작 그대로). 그림 변수는 `hudArt.js`(`--ha-dc1/2`), CSS는
  hud-art.css. ko 「确认购买」 → 「구매 확인」(ui.json이 official.json의 「구매한다」를 덮음).
- 단축키는 원본 그대로(D 승급 · F 동결 · R 갱신): 스크린샷의 G/S/D/A는 그 플레이어가 바꾼 설정일 수 있다(관리자 판단 2026-10-06).
  → 2026-10-24 확인: G/S/D/A는 공식 기본값이었다 — 기본값을 공식대로 바꿈(관리자 결정 2026-10-24, 「적 미리보기 단축키」 절).
- 갱신 애니메이션(2026-10-09, 관리자 요청 「갱신하면 카드가 아래에서 위로」): 같은 번들의 클립. 카드 프리팹 `autochess_shop_card_item`의 Animation
  `card_item_refresh` = root y −135 → −25.92(4/60초) → 0(14/60초), 접선 0 → 444.3 → 0, `root_layout`의 `card_whole_refresh_normal` =
  `group_slots`(카드 줄, 승급 상자 제외) alpha 0 → 1(0.1초). 60fps Hermite(가중치 1/3)를 구간마다 cubic-bezier로 옮겨 그대로 씀(game-shop.css
  `shop-card-rise`). 공식 계기(공식 클라 `AutoChessBattleShopMainView._RenderUnfoldView`, 2026-10-10 확인): 서버가 보낸
  `refreshSeq`가 바뀌면 카드마다 `card_item_refresh`를 **동시에**(`AutoChessBattleShopCardView.PlayRefreshAnim`, 지연 없음) 틀고, 줄은
  상품이 특수(`isSpecialRecruit` = 서버 `isSpecialGoods` ≠ NORMAL — `AutoChessBattleShopGoodsType` COMB 1 / BUFF 2)면 `card_whole_refresh_special`,
  아니면 `_normal`. 같은 플래그가 켜져 있으면 刷新·冻结은 「请选择奖励」로 거절된다(`AutoChessBattleUIController._OnShopRefresh`) —
  즉 특수 상품 = 골라야 하는 보상 상품. 우리: 수동 갱신(`m.private.shop.refreshes` = `stats.refreshes`, 버튼·R 키 모두 — 전략의 「特殊刷新」
  갱신도 상품은 보통이라 normal) → normal, 보상 제안(`shop.rewardOffer`: 晋升奖励 = COMB, 전략·아이템·특질이 여는 제안 = BUFF)이 새로 상점 줄을
  차지하면 → special(서버가 제안마다 번호(`PlayerState.offerSeq`)를 매겨 `shop.rewardOffer.seq`로 보냄; 「稍后」 뒤 다시 펼 때는 같은 번호라 재생
  안 함 — 공식도 접힌 동안 바뀐 것만 펼칠 때 재생). 라운드 시작의 다시 뽑기·상점이 처음 그려질 때는 재생하지 않음: 공식에서 그때 `refreshSeq`가
  바뀌는지는 서버 로직이라 클라에 없다(클라만 보면 첫 펼침에 seq ≠ 0이면 재생하는 쪽) — 우리 동작 유지. 보상 제안 중의 刷新·冻结 거절은 아직 안
  옮김(우리는 「稍后」로 미뤄 두고 상점을 쓸 수 있다).
  - 특수 상품 클립(2026-10-09 관리자 제보로 처음 넣음 — 그때는 전략 「特殊刷新」 수동 갱신에 걸었으나 2026-10-10 위 공식 클라대로 보상 제안으로 옮김):
    클립 = normal + `root_fx`(카드 줄 영역, RectMask2D, 카드처럼 −135 → 0)의 ① `grad`:
    `img_uifx_sweep_03`(arts/ui/[uc]fxcommon.ab)을 180° 돌려 982 × 721.83, × #ffb500, 가산(`m_colordodge2` One One), 2/60 → 34/60초에 켜지고
    y −473 → −143.61(0.1초) → 76.67(0.2초) → 457.5(0.567초) — 그림 세로 단면을 CSS 그라데이션으로 옮겨 그림이 필요 없음(game-shop.css
    `.shopbar__sweep`). ② `particle_ctrl`(UIParticle, 1/60 → 80/60초) 별 3개 시스템, 텍스처 `img_uifx_star_4`(로컬 추출 `ui/fxcommon`, 없으면
    둥근 점): star1 상자 6.64 × 1.25에서 3개씩 5번, star2·star3 줄 왼쪽·오른쪽 끝에 큰 별 1개씩 — 값은 `public/js/ui/shopRollFx.js` 머리말.
    [추정] 파티클 1단위 = 프리팹 100단위(Local 크기 + 0.01 캔버스로 봄), 크기·알파 곡선은 키 사이를 직선으로(접선 안 읽음). 보상 카드 줄
    (`.shopbar__rwcards`)에 그린다.
  - `root_fx` 오름(2026-11-29, 공식 클라에서 확인): 쓸기와 별을 담은 가림 상자(`.shopbar__rollfx`)가 통째로 오른다 — 전에는 제자리라 쓸기·별이
    처음에 카드와 같이 오르지 않았다. 맹약 하반기(EN `[uc]autochessbattle.ab` `card_whole_refresh_special`)의 `root_fx ay`는 `card_item_refresh`와
    같은 키(−135 → −25.92 → 0, 0.233초)라 카드와 같은 `shop-card-rise`; 규정(CN `[uc]ac_n_initial.ab`·`ac_n_iron.ab` `whole_card_refresh_special`,
    두 번들이 같은 클립)은 1/60초까지 −143.35, 5/60초에 제 자리 −8.35(135 오름, 접선 3776.2 → 0) — `.has-shop-theme`의 `shop-rootfx-rise-n`.
    두 기본 판은 부분 추출에 이 클립이 없어 CSS에 옮겨 적었다. 우르수스 테마는 제 클립을 `shopArt.js ironRoll`이 읽어 같은 바깥 상자(`is-clip`,
    `root_fx` 자기 높이 200.7)를 움직인다. 재발 방지: `test/ui/shop-iron.test.js` 「the special refresh's root_fx …」.
- 동결 버튼 (2026-10-06 프리팹으로 확인): `btn_frozen`의 3상태 스위치가 `_unselect` = `group_disable`(`bg_lock` + `frozen_icon_lock`),
  `_firstSelect` = `group_lock`(`frozen_bg_normal` 파랑 + `frozen_icon` 눈송이), `_secondSelect` = `group_unlock`(`frozen_bg_unselect` 흰 파랑 + `frozen_icon2`
  빗금 친 눈송이)이다. 그룹 이름은 상태가 아니라 누르면 하는 동작(잠그기·풀기)이고, 원본도 동결 중에 `frozen_icon2`를 쓴다 → 평소 파랑 + 눈송이,
  동결 중 흰 파랑 + 빗금 눈송이(지금 코드 그대로). 어느 그룹을 켜는지는 클라 규칙을 아직 안 읽어 아이콘 짝으로 판단했다. 비활성(관전 등)은 `bg_lock` +
  회색 아이콘(`*_icon_lock`과 같은 그림이라 CSS 회색 필터로 근사, 갱신 버튼도 같음).
- 아직 없는 것: 접기 상자의 마스코트 Spine(`trap_1096_acshopup`, 텍스처 미추출 — PIXI로 따로 그려야 함), 웹 소재의 `shopPanel/level`이 다른 그림이라
  승급 상자의 "LEVEL"은 글자로 그림.

### 접힌 상점 (2026-12-29)

- **무엇**: 접힌 상점(`.shopbar-tab.has-fold-art`)을 공식 프리팹의 접힌 상태 `state_able`로 그린다 — 맹약은 EN `autochess_shop`의 `main_view/state_able/btn_open`, 규정은 테마 `ac_n_initial`의 `panel_shop_main/state_able/btn_open`, 우르수스 단결단 테마는 `ac_n_iron`의 같은 프리팹(아래). 그림은 `ui/shopArt.js shopFoldArt`가 `--sf-*`로 주고 배치는 `css/shop-art.css` 「the folded shop」. 그림이 하나라도 없으면 원본 CSS 탭이고, 테마 팩에 그림이 하나라도 없으면 규정 기본 판이다.
- **자리와 크기**: 접는 클립(`layout_fold`·`shop_fold`)이 끝난 자세의 숫자다. 화면 오른쪽 아래 모서리에 붙고, 단위는 펼친 상점과 같은 `--u`다. 판은 맹약 182×195 · 규정 195×212, LEVEL 칸은 75×73(숫자 38) · 91×85(숫자 34, 옅은 띠 `loop_bar` 포함), 자금 판은 110×37 · 120×47, 누르는 곳은 `entry_enable_hotspot`(168×184 · 186×210). 맹약 판은 화면 끝에서 1.2 · 0.6 밖으로 나가 있어 단추는 화면 끝에서 자른다: 밖으로 나온 단추를 누르거나 초점을 주면 브라우저가 그것을 보이게 하려고 경기 화면(`.gm`) 전체를 1–2 px 밀었다(재발 방지: `test/ui/playtest5-ui.e2e.test.js` 「the camera follows the shop's height …」).
- **둘이 다른 것**: 맹약에는 펼치기 글자가 없고 손 모양 말풍선(`root_bubble`, 자금이 있을 때만 — 클라 `AutoChessBattleShopMainView`의 `_popTips`)이 있다. 규정은 「상점 펼치기」 글자와 화살표(`root_text_unfold`)다. 두 프리팹의 글자 칸은 비어 있어 문구는 쓰던 우리 문구다. 기물을 들거나 고른 동안은 펼칠 수 없으므로 판만 남고 단추(글자·말풍선)는 없다.
- **우르수스 단결단 테마**(`.has-shop-iron`, 규정 기본 판의 짜임 위에): 판 `btn_big_close` 186×207(오른쪽 끝에서 3 안쪽), 왼쪽에 걸친 LEVEL 칸 `bg_lv` 136×104, 초상 `char_2` 127×157(LEVEL 칸 위에 겹침), 펼치기 글자는 펼친 상점의 「접기」와 같은 알약(`bg_close` + 좌우로 뒤집은 `arrow_close`, 글자 18 Heavy 흰색, 가운데가 왼쪽 92 · 위 61), 누르는 곳 194×210. 레벨은 글자가 아니라 그림이다: skin_config 허브 `shop_level_text_hub`의 `lv_N`을 `img_text_num` 칸(71×39)에 그 노드 색(#B9E2D6)으로 칠한다. 자금 판은 프리팹에 빈 칸(`root_main_money`)만 있어 펼친 상점처럼 규정 기본 판의 것을 쓴다. 이 테마에는 마스코트가 없다.
- **잔여 배치 인원**도 접힌 동안 남는다(`panel_remaining_available_character`, 가운데가 아래에서 230 · 253). 전에는 접으면 사라졌다.
- **안 그리는 것**: 판 안의 Spine 마스코트와 그 그늘(`fold_mask_spine`).
- **잠긴 상점**(관리자 결정 2026-12-29: 공식대로 잠근다): 공식은 정비 본단계이고 준비 완료를 누르지 않았을 때만 상점이 열린다(공식 클라에서 확인: `AutoChessGameStatus.get_shopValid`). 우리도 정비 단계가 아닐 때(라운드 시작·특별 준비)와 준비 완료 뒤에는 상점이 접힌 채 잠긴다(`gameLogic shopShut`). 단추·단축키·보상 알약 어느 것으로도 펼쳐지지 않고, 누르면 공식 안내 「보급센터를 이용할 수 없습니다」(`AUTO_CHESS_SHOP_DISABLE_TIPS`)만 뜬다. 카메라도 접힌 상점의 것이다(`AutoChessCameraPlugin`이 `shopOpened`를 봄). 라운드 시작과 특별 준비에 접힌 카메라였다가 정비에서 상점 카메라로 가는 것은 그래서다.
  - 플레이어가 접고 편 상태(`shopOpened`)는 잠금과 따로다. 준비를 취소하면 누르기 전 그대로 돌아온다: 펴 두었으면 펴지고, 접어 두었으면 접힌 채다(공식 클라에서 확인: `ReqSelfReady`는 그 상태를 안 바꿈). 전에는 접어 두었어도 취소하면 펴졌다. 전투가 시작되면 우리는 편 상태로 되돌린다.
  - 그림은 프리팹의 `state_disable/btn_disable`이다. 맹약 `bg_lock` 180×182(LEVEL 칸이 그림에 있음, 숫자 #a1a1a1, 누르는 곳 168×184) · 규정 `bg_lock` 195×212 + `level_lock` 91×85(숫자 #9b9b9b, 누르는 곳 186×210) · 우르수스 `btn_big_disable` 226×207(LEVEL 칸과 초상이 그림에 있음, `lv_N`에 #cdcdcd, 누르는 곳 192×210). `ui/shopArt.js shopLockArt`가 프리팹 노드에서 그림과 색을 읽는다: `bg_lock`은 한 번들에 이름이 같은 그림이 둘(회색 단추 판)이라 이름으로 찾으면 안 된다. 맹약·규정 것은 `tools/local-extract/autochess_themes.py PARTS`가 뽑는다. 추출한 그림이 없으면 열린 판을 회색으로만 낮춘다.
  - 자금 판·잔여 배치 인원·「상점 펼치기」 글자·손 말풍선은 두 상태 밖의 노드라 잠겨도 남긴다. 공식 화면으로는 보지 못했다 [추정·화면: 맹약은 클라가 잠글 때 말풍선을 건드리지 않는 것까지 확인, 규정의 글자는 프리팹에 끄는 참조가 없는 것만 확인하고 CN 코드는 못 읽음].
  - 우르수스 그림의 LEVEL 손잡이 끝(3단위)은 최종 공세 오른쪽 진지의 맨 오른쪽 아래 칸 모서리에 닿는다. 잠긴 동안은 놓을 수 없고 누름도 받지 않는다.
  - 재발 방지: `test/ui/ready-fold.test.js`(조건), `test/ui/ready-fold.e2e.test.js`(누름·단축키·취소), `test/ui/shop-fold.test.js`(그림과 자리)
- **카메라**: 접힌 카메라가 비우는 띠(`ui/fieldHost.js hudBands`)는 그대로다. 판은 그 띠보다 높지만 대기열과 전장 칸의 오른쪽에 서서 어느 칸도 가리지 않는다(우르수스 LEVEL 칸은 최종 공세 오른쪽 진지의 맨 오른쪽 아래 칸 모서리에 부드러운 그림자만 닿고, 누름은 받지 않는다).
  재발 방지: `test/ui/shop-fold.test.js`(화면 여덟 크기 × 일반 정비·최종 공세 양쪽의 칸 — 단위의 상한을 풀면 실패하는 것을 봄; 스타일이 읽는 `--sf-*` = 코드가 쓰는 것)

## 정비 카메라와 상점 높이 (2026-12-25, 관리자 결정)

- 정비 카메라(일반 정비·최종 공세 준비)는 어느 화면에서나 **상점이 실제로 그려지는 높이만큼** 비우고 전장을 잡는다(maintainer decision 2026-12-25). 전에는 그림 없는 상점의 높이를 옮겨 적은 상수(2.64rem + 3 px)여서 21:9의 「UI 크기」 100 %, 넓은 휴대폰, 우르수스 단결단 테마에서는 카드·가격이 대기열 칸을 가렸고, 작은 휴대폰에서는 남아서 전장이 괜히 작았다. 카메라를 HUD에 맞추는 것 자체는 우리 화면 편의다(공식 카메라 값은 그대로, 그림만 옮기고 줄임 — `render/projection.js clearHud`).
- **높이의 집은 상점 CSS 한 곳**: `css/screens/game-shop.css`의 `--sb-bottom`(바닥에서 띄움)·`--sb-under`(카드 아래 여백)·`--sb-card`(가장 높은 카드)·`--sb-over`(카드 위로 나온 것), 공식 모양의 값은 `css/shop-art.css`(기본 176 + 가격 6, 규정·테마 188, 우르수스 단결단은 가격이 10 나옴). 상점의 부품과 빈 상자 `.shopbar-top`(`ui/shopBar.js ShopTop`)이 같은 변수를 읽고, `ui/fieldHost.js hudBands`는 그 상자를 잰다. 상자는 상점이 접히거나 없어도(탈락) 언제나 정비 화면에 있어 접고 펴도 값이 같다. 접힌 상점의 띠(탭·왼쪽 아래 단추)는 따로다.
- 대기열 칸의 윗면도 그 전장의 실제 높이로 본다: `render/app.js targetCamera`가 `tileTop('bench', …)`를 `presetCamera`의 `benchTop`으로 넘긴다(공식 배경 0.38~0.40칸, 우리 배경 0.16칸).
- 다시 잡는 때(`view.reframe`): 상자의 높이가 바뀔 때(`ResizeObserver` — 「UI 크기」, 테마, 늦게 온 상점 그림), 공식 배경이 늦게 와 칸 높이가 바뀔 때(`showStage`), 창 크기·회전(`resize`). 프레임마다 재지 않는다.
- 잰 값(대기열에서 가장 많이 가린 칸의 누름, 전장 크기): 2560×1080 「UI 크기」 100 % 85 → 100 %, −3.6 %; 960×411 86 → 100 %, −4.1 %; 테마 960×411 59 → 100 %, −8.6 %; 740×360 99 %, +13.6 %(칸 폭 38 → 43 px). 1920×1080과 2560×1080의 기본 「UI 크기」(기본 모양 상점)는 공식 카메라 그대로다.
- 받아들인 것: 2560×1080 「UI 크기」 100 %에서 맹약 줄 접기 탭 밑의 맨 뒷줄 한 칸은 누름이 75 → 67 %, 두 번 눌러 사는 카드가 떠오르는 동안 휴대폰에서 칸에 약 6 px 겹침(740×360·756×366은 전에 0). 공식 게임의 21:9·넓은 휴대폰 화면은 확인하지 못했다.
- 재발 방지: `test/ui/playtest5-ui.e2e.test.js`(화면마다 칸이 99 % 이상 보임, 상자 높이 = 상점 부품 높이, 「UI 크기」를 바꾸고 접었다 펴도 맞음), `test/ui/playtest5-ui.test.js`, `test/render/projection.test.js`.

## 휴식 진입·현상 수배·전투 종료 화면 (2026-10-06)
관리자 요청: 휴식 시간 진입, 현상 수배 선택, 전투 종료를 실제 게임(KR 클라이언트 영상 캡처)과 같게. 근거는 EN 클라이언트
`ui/autochess/[uc]autochessbattle.ab`의 프리팹 좌표(1280×720 캔버스, 1단위 = 1920 기준 1.5px, `--pu`)와 9-slice 테두리(스프라이트 `m_Border`).
- 라운드 시작 배너(`round_start_dialog`): ROUND_START의 PhaseBanner 대신. 어두운 판 `round_bg`(9-slice 79/82/75/79) + 등고선 `round_bg_line`(#31543b),
  왼쪽 픽셀 마스코트(`round_emoji_head/body/hand`, 클립보드 `round_emoji_book`은 `book_mask` 상자(11.6° 기울임) 안에서 머리 위에, 떠다니는 #1aad88 네모 5개, 모서리 `round_cross`, `common_frame` 괄호, `round_text_01/02`),
  [回合] 상자(라운드 두 자리, 40 #dfdfdf — 글꼴은 「HUD 숫자 글꼴」) · [获得] 상자(#ffbc09, `round_sources_icon` + `round_plus` + 이번 라운드 시작에 들어온 자금 #ffba00).
  자금은 `useRoundGold`: ROUND_START가 되기 직전 마지막으로 알던 자금과의 차이(소득 + 미지급분 + onRoundStart 지급 — 서버는 `Match.startRound`에서
  한 번에 보냄). 웹 소재(`roundStartDialog/*`)라 모든 플레이어에게 같다. 프리팹의 `round_countdown`(보스까지 남은 라운드 안내)은 넣지 않았다.
  [추정] 금색 입자·글로우(프리팹은 ext 스프라이트·ui_particle)는 CSS로 비슷하게.
- 机变/悬赏 선택 화면(`autochess_battle_effect_choose_panel`): 배경 `bg_grad` + `repeat_line` + #242424 45 %, 제목 40(가족 색 typeTxtColor #35d8b4,
  특수 #f2bd3e) 뒤 `title` 장식, 3단위 세로줄, 설명 18 + 공지 15 「选择后不可更改」(KR 「선택 후 변경 불가」, CN 원문 [추정]). 원본의 시간 안내 줄은
  공식 모양에서는 숨김. 오른쪽 차례 표시는 다른 사람 차례만 #c2c2c2 + `tip_wait`(내 차례는 「내 차례」 오버레이가 알려 주므로 원본의 「내 차례입니다」 띠를 숨김 — KR 캡처에서
  오른쪽 위가 비어 있음; 프리팹의 `root_self`(`tip_glow` + #00ffc4)는 쓰지 않음).
  카드(`card_small_item` 307×271): 판 `card_bg_normal`(종이 겹친 모양), 아이콘 86, 이름 20 흰색, 설명 16 #cecece 80 %.
  긴 설명(관리자 결정 2026-10-12 「공식대로 카드 안 스크롤」): 글은 줄 수로 자르지 않고 카드 안에서 세로 스크롤 — 공식 `group_layout`(286×236, 판 위·아래
  17.5 안쪽)이 아이콘·이름·설명을 함께 담은 세로 ScrollRect(Clamped, 스크롤바 없음, 화살표 칸 `_topArrow`/`_downArrow`는 비어 있음, `_btnExpand`도 비어 있음).
  세트 효과 줄이 붙은 아이템(패밀리 배지·사막 나침반 등)은 데스크톱에서도 넘친다. 글은 공식 원문 그대로(`effectDesc` = 장치 스킬 설명; 한국어도 KR 클라
  `activity_table` 문장과 같음 — 우리가 늘린 글이 아님). 우리 추가: 더 있는 쪽 가장자리를 흐리게 하고 작은 ▲/▼(관리자가 고른 안), 스크롤하면 등급 칩이
  내용과 함께 빠짐(공식은 칩도 스크롤 내용 안). 휠·드래그로 스크롤, 드래그는 카드를 고르지 않음, 탭은 그대로 두 번 탭 선택. 선택(첫 탭)하면 `card_select_glow`
  (9-slice 44) + `card_select_frame`(9-slice 8) + 아래 막대 `card_btn_bg`(9-slice 292|38, 354 폭) + `card_btn_icon` + 「确认选择」(KR 「선택 확인」) — 막대를
  다시 누르면(카드 두 번째 탭) 확정. 막대 위치는 프리팹 −122가 아니라 카드 아래쪽에 맞춤(KR 캡처, `card_small_select` 애니메이션이 올리는 양 [추정]).
  가져간 카드: `card_bg_selected` 회색 판 + 회색 줄무늬, 오른쪽 위 둥근 아바타(`avatar_head_bg` + 청록 고리 `avatar_head_outline`). 헤더의 확인 버튼은 공식
  모양에서는 숨김(카드 막대와 같은 동작). 6장은 3×2(16:9 한 화면에 맞게 `--pu` ≤ .125vh), 3장(혼자)은 한 줄.
  「轮到你了」(KR 「내 차례」, `panel_player_select`): 멀티에서 내 차례가 되면 1.333초(공식 클라에서 확인 2026-11-16: `_PlayPlayerTurnAnim`이 클립
  `panel_your_turn_show`(30 fps, 마지막 키 40프레임 = 1.333초 — 뿌리 알파가 1.167초에서 0으로)를 클립 길이 그대로 선형으로 한 번 틀고 끝나면 패널을 끔;
  전에는 어림한 1.6초) — `bg_circle`, 고리 3개(관리자 결정 2026-11-16: CSS `radial-gradient`로 공식 셰이더 모양을 그림 — 소재 없음.
  공식 클라에서 확인 2026-11-16: 고리는 그림이 아니라 셰이더다 — 스프라이트 `img_uifx_circle`(`arts/ui/[uc]fxcommon.ab`)은 흰 원판이고, 머티리얼
  `m_wipe_circle`(`Torappu/UI/Dissolve/UI-DoubleDissolve-Tex`, `_ImageControl` 1)이 Image 색의 G로 문턱(2G − 1)을 정해 방사 마스크
  `img_uifx_basicmask_07`(`_Revert2` 1, 부드러움 0.015)의 바깥 띠만 남긴다; R = 0이라 첫 마스크는 늘 통과. 색은 머티리얼 `_Color` #18e6b8(Image 색의
  RGB는 문턱으로만 쓰임 — 프리팹의 #00e9ff 등을 칠하면 틀림), 알파는 Image α. 끝 키의 안쪽 반지름은 바깥의 0.823·0.948·0.683(circle1·2·3, 상자
  300.97·206.97·175.47; 마스크를 4000점으로 잘라 잰 값 — 시안의 0.825·0.948·0.685는 600화소 표본), 띠 안쪽 가장자리 폭 ±0.4 %.
  클립 `panel_your_turn_show`(시각 ÷ 1.333초 = 키프레임 %, 키의 Hermite 기울기는 `cubic-bezier`로 그대로): 세 고리 α 0(0.067초) → 0.15(0.167) → 0.102(0.5);
  크기 0.3(0.067) → 0.922 → 1 — circle1 0.2·0.533초, circle2 0.233·0.633초, circle3 0.267·0.733초; circle1·2는 G가 올라(0.700 → 0.915, 0.841 → 0.989)
  안쪽 반지름이 0.50 → 0.823, 0.71 → 0.948로 줄어듦(마스크가 선형이 아니어서 G 곡선을 30 fps로 반지름에 옮겨 키프레임으로; 등록한 `@property`라
  부드럽게 움직이고, 없는 브라우저는 단계로); circle3은 G 키 없음(0.8196); `root_circle` 1 → 1.05(1.167초) → 1.2(1.333초) 선형.
  같은 패널의 빛 번짐 `glow_behind`(655×608, plus 위·큐브 아래)·`glow_front`(333×309, 맨 위): `img_uifx_basicglow_01`(흰색, 알파가 반지름의 가우스꼴
  — 1 · 0.73(¼) · 0.29(½) · 0.06(¾) · 0) + `m_add`(`Torappu/UI/AlphaBlend`: rgb = 텍스처 × Image 색, SrcAlpha + One = 더하기) → CSS 타원
  `radial-gradient` + `mix-blend-mode: plus-lighter`, 색 #004435·#adffed, α 0 → 1 → 0(0.1·0.167·0.833초)·0 → 0.3 → 0(0.1·0.167·0.5초).
  재생 중 `.pcturn` 뿌리가 겹침 층을 만들어 더하기는 그 층 안(배경 원판·고리·plus)에만 더해지고 층 밖 카드 위에는 보통 섞기로 얹힘 — 어두운 바탕이라
  차이가 작아 둠. 움직임 줄이기 설정이면 고리는 끝 키 그대로, 빛 번짐은 안 보임. 재발 방지: `test/ui/turn-flash-rings.test.js`),
  `plus` 4개 #18e6b8, 큐브 `square_1` + `square_2`, 글자 49 #00ffc4, `bottom` 막대. 나머지 요소도 같은 클립의 키 그대로(공식 클라에서 확인
  2026-11-16: `m_FloatCurves`·`m_ScaleCurves`, 첫 키 전은 첫 키 값, 기본 스타일 = 끝 키): 패널 뿌리는 크기 키가 없고 α가 1.167초까지 1(전에는
  어림한 투명 → 불투명·1.12배 → 1로 들어옴); `bg` α 0(0.033) → 0.9(0.1) → 1(0.433), 크기 0 → 0.917(0.133) → 1(0.7); `root_plus` 묶음 α 0(0.067) → 1(0.167),
  `m_SizeDelta` 158×96(0.1) → 228.6×139.9 → 248×152(0.433)이라 모서리 plus가 밖으로 벌어지고, plus 4개 색 흰색(0.167) → #18e6b8(0.833);
  `square2`(불꽃, 프리팹 순서대로 `square1` 아래) 크기 0.164(0.1) → 1.406 → 0.845 → 1(0.3), α 0 → 1(0.1 → 0.133); `square1`(큐브) y 511 → … → −1.2(0.133) →
  17 → 6(0.267)로 위에서 떨어지며 x·y 크기를 따로(0.89×1.12 → 0.55×2.69(0.1) → 1.12×0.92 → 1(0.2); 기울기가 달라 y는 `scale`, x는 `transform`),
  α 0 → 1(0.067); 둘의 자식 `add`(`square_fill_1`·`_2`, `m_add` 더하기) α 0(0.1) → 0.5·0.47(0.133) → 0(0.5) — Image α는 자식에 안 걸려 큐브 상자는 움직임만,
  그림과 `add`가 각자 α; `root_bottom` 묶음 α 0(0.067) → 1(0.167), y −11 → −43.5 → −49.4 → −51.9(0.2) → −50(0.267); `text` 색 #abffec(0.167) → #00ffc4(0.5);
  `bottom/add`(흰 `white_sprite`, `m_add`) α 0.502(0.167) → 0(0.5). `root_bottom`은 프리팹대로 막대 다음에 글자. 공식 모양일 때는 机变 진입의 PhaseBanner 띠를 띄우지 않는다(겹침).
  1인 판에서는 띄우지 않는다(`screens/game.js` `!solo`) — 공식 1인 녹화(3라운드 임기응변에 「轮到你选」 없음, upstream PR #950이 #946에 붙인 것)와 같음.
  웹 소재(`effectChoose/*`, `shopCard/repeat_line`)라 모든 플레이어에게 같다.
- 전투 종료 배너(`round_result_dialog`): 내 일반 전투(COMBAT)의 결과가 오면. 스크립트의 애니메이션 3개(`_allPrefectAnim` panel_perfect,
  `_perfectAnim`·`_missAnim` panel_miss)를 이렇게 맞춤: 완벽한 작전 → panel_perfect(청록 빛 판 `bg_all` 9-slice 95/95/86/85, X 눈 큐브 + 검 #39d3a5,
  「战斗结束」/「完美作战！」 #2ce3b8), 셈하는 누수가 있으면 → panel_miss(어두운 판, 해골 큐브 `miss_emoji_head` + 몸 + 내린 검 #1aad88,
  「目标生命值减少」 #f24549 + `blood_icon` + 잃을 LP #ff3b3b — `Match.settle`처럼 `counted !== false`인 누수 수를 라운드 상한(`lpCapPerRound` 10)으로 자른 값, 联防이 다시 배분하기 전 값;
  2026-10-09 관리자 제보 전까지 상한 없이 누수 수를 그대로 띄워 실제 LP −10인데 배너만 17로 보였다),
  잃은 LP 없이 완벽 아님 → panel_miss 제목만 — 공식 클라 `AutoChessBattleUIRoundResultDialog.OnRender`(2026-10-10 확인):
  `_panelPerfect` = `isAllPrefect`, `_panelMiss` = 그 반대, 잃은 HP 글자는 `lostHp > 0`일 때만; 애니·소리는 완벽 → `_allPrefectAnim` + NOREDUCE,
  완벽 아님·`lostHp ≤ 0` → `_perfectAnim`(panel_miss) + NORMAL, 그 밖 → `_missAnim` + REDUCE(우리 소리 짝 `audioOfficial.js`와 같음). 갈림은 누수
  「셈」이 아니라 잃은 HP — **관리자 결정 2026-10-11: 클라대로 「이번 결과에 든 플레이어별 LP 손실」**(공식 클라
  `AutoChessBattleUIViewModel.GetBattleResultStatus`: `isAllPrefect` = 모든 플레이어 `hpCost ≤ 0`, `lostHp` = 보고 있는 플레이어의 것).
  그래서 panel_perfect는 모두 0일 때만, 셈하지 않는 누수만 있는 솔로 판은 손실 0이라 panel_perfect, **협동에서 나는 0인데 팀원이 잃으면 panel_miss
  제목만 + NORMAL**(옛 동작은 완벽한 작전). 협동 값은 SETTLE의 `m.public.roundLosses`(살아 있는 모든 플레이어의 이번 라운드 차감 [추정: 「결과에 든」
  범위]) — `audio.md` 「작전 종료 효과음」(되돌리기 포함). 공식 결과 창 최대 표시 `MAX_SHOW_TIME` 4초, 실제로는 클립 3.0초가
  끝나면 닫힌다(우리 배너도 같다 — 「공식 위수협약 UI」의 「공식 창이 뜨고 닫히는 모습」). 공통: 모서리 `left_cross`, `left_frame` 괄호, `doc_text_01/02`(#18e6b8),
  오른쪽 SIGNAL `doc_01` · 점 2×3 `dot_blank`(#28c79f, 알파 .6/1/.2/.6/.4/1) · 오른쪽 위 점(#279481). 보스전(최종 공세·隐秘核心)은 공식에 다른 프리팹
  (`panel_win_*`, `panel_lose_*`)이 있어 이 배너를 띄우지 않는다. **이 그림들은 웹 소재에 없어 로컬 추출(ui/battle)이 있을 때만 배너가 뜬다**(없으면 upstream의
  「作战结束」 상자). 내 전투 결과가 오지 않은 라운드(서버 전투 모드·재접속)는 SETTLE에 띄우고, 라운드마다 한 번만 — `upstream.md` 「0.2.0 병합」.
- 9-slice 판은 `::before`로 그린다(판 자체에 테두리를 주면 자식 위치 기준 상자가 테두리만큼 줄어든다).
- 번역(ui.json): 「选择后不可更改」「轮到你了」「确认选择」(공식표의 「확인」 대신 KR 캡처의 「선택 확인」 — 모든 确认选择에 적용) 「战斗结束」「完美作战！」「目标生命值减少」.
  CN 원문 문자열은 클라이언트 문자열표에서 못 찾아 [추정](KR 캡처 문구로 역추정).
- 개발 목업: `dev/game-mock.html`에 ROUND_START(라운드 3, 자금 +6) 추가.
- 관리자 제보 수정(2026-10-06 3차):
  - [获得]가 늘 0: 서버는 `m.private`(새 자금)를 먼저, 10/s로 묶인 `m.public`(단계 ROUND_START)을 나중에 보낸다 → `useRoundGold`가 단계가
    바뀔 때 잡는 기준값이 이미 새 자금이라 차이 0(디버그 고정 99가 아니어도, 실제 서버에서 1–3라운드 모두 0 확인). 또 배너는 단계가 PREP로 바뀐 뒤에도
    떠 있어 그때 0으로 떨어졌다. 수정: 서버가 `Match.startRound` 동안의 `addFunds`를 모아 `m.private.roundGold { round, gain }`로
    보내고(자금 고정 중에는 고정 전 금액 합), `useRoundGold`는 이 라운드의 값이 있으면 그것을, 없으면(원본 서버) 예전 차이를 쓴다. 배너는 한 번 받은
    값을 끝까지 유지. 확인: 실제 솔로 판 1–3라운드 +4/+5/+6(고정 없음·`SP_DEBUG_FUNDS=99` 모두).
  - 선택 화면 배경: 원본은 왼쪽 2.8rem(플레이어 목록 칸)을 비운다 → 공식 모양에서는 화면 전체(`.gm > .spov.has-phase-art`).
  - 왼쪽 아래 버튼(소통·채팅·설정·설명·전체 화면): `.gm__corner`를 `.gm__hud`(z 3 쌓임 맥락) 밖, 선택 화면 뒤로 옮겼다(`screens/game.js`).
    평소 z 3(HUD 위 — 정보 카드에 가려지지 않음, 방향 휠 z 6 아래), 선택 화면이 있으면 `is-over-choice`로 z 21. 위치는 안전 영역만큼 띄운다.
- 관리자 제보 수정(2026-10-15, 悬赏 선택 중):
  - 왼쪽 플레이어 목록과 이모티콘 말풍선이 선택 화면 배경(z 20)에 가렸다 — 목록이 `.gm__hud`(z 3 쌓임 맥락) 안에 있었기 때문.
    목록을 HUD 앞의 자기 층 `.gm__side`(HUD와 같은 상자·안전 영역, z 3 — DOM에서 HUD 앞이라 정보 카드 등 HUD 판 아래)로 옮기고,
    선택 화면이 있으면(`.gm.has-sp`, 교편 개인 선택 포함) z 21. 모서리 버튼(z 21, DOM에서 뒤)은 그 위. 선택 중에도 초상을 눌러 볼 수 있다(원본 모양과 같음).
  - 제목이 위에서 1.14rem(원본의 위 띠 자리) 내려와 있었다 → 공식 `panel_choice` 배치: `group_title` 왼쪽 위 (124.2, 0)·800×145, 제목 줄
    (`root_multi`, 56)은 x 124.2 + 400 − 342.9 = 181.3부터, 중심은 위에서 72.5 − 13.3 = 59.2. 플레이어 목록(≈ 123까지) 오른쪽이다.
    우리 차례 줄(공식에 없음)도 181.3부터. 카드(`group_card_small`)는 화면 가운데에서 27 오른쪽.
  - 말풍선이 초상에서 약 50단위 떨어져 떴다(행 폭 — 숨긴 이름·LP·태그 — 의 오른쪽 기준). 공식: `autochess_emoji_pop_item`(112×100, 피벗
    (0.08, 0.52) = 꼬리 끝)을 `player_status_item`의 `emoji_ref_rect`(초상 가운데 87×87)에 — 꼬리 끝을 초상 오른쪽 3.5 바깥, 초상 높이 가운데에
    ([추정] 기준 사각형의 오른쪽 가운데에 피벗을 둔다고 읽음 — 위치를 정하는 곳은 공식 클라에서 못 찾음). 말풍선 크기는 그대로(1.08rem, 공식 112단위보다 작음).

## 배치 UI (2026-10-06)
관리자 요청: 보드에 기물을 배치할 때(드래그·방향 선택)를 실제 게임과 같게. 근거는 관리자가 준 KR 클라이언트 플레이 영상 캡처 2장(2000×1125,
드래그 중 / 방향 선택 중)과 EN 클라이언트 `battle/[pack]common.ab`(`panel_direction_selector`, `range_material`), `arts/ui/[uc]battlecommon.ab`(그림).
- 추출: `tools/local-extract/extract.py` JOBS 2줄 → `assets/local/ui/battlecommon/`(`sprite_direction_arrow`·`sprite_direction_thumb`·
  `sprite_rectangle_frame_triangle`·`btn_cancel`·`btn_drag_back`), `assets/local/battle/common/sprite_attack_range.png`, `data/local-assets.json` 그룹
  `ui/battlecommon`·`battle/common`. 다시 뽑기: `.venv-extract/bin/python tools/local-extract/extract.py --game <…/StreamingAssets/AB/Windows> --only ui/battlecommon --only battle/common`.
- 배치 가능 칸(3D 보드, `board3d/tileOverlay.js` tint, 공식 클라에서 확인 2026-12-27): 칸이 켜지면 공식은 그 칸의 원래 씬 머티리얼을 복사해 색만 바꾼다(`MeshTileGraphic`).
  `_Color`는 초록 (0.5, 1, 0.5)(`SharedConsts.BUILDABLE_COLOR`) — 바닥 무늬가 비친 채 **곱해진다** — 이고, `_EmissionColor` (0.0068, 0.13, 0)(`EMISSION_COLOR`, 발광 그림은 비움)이 **더해져**
  1.5초 동안 0까지 줄었다가 1.5초 동안 돌아오기를 되풀이한다(InQuad, 배속·일시 정지와 상관없음). 칸 메시 전체라 높은 칸은 옆면까지 물든다. 테마 표(`stage_table` `mapThemes`)에 배치 색·발광색이
  따로 있는 테마는 여덟 개뿐이고 「규정」 전장의 테마(DESERT_DAY·SYRACUSE_METRO·ICEWILD·LTNYTOWER)는 그 안에 없다. 맹약 시즌 씬은 지금 클라에 없어 테마 이름을 못 읽었다 — 같은 맵 그림이라 기본값으로 둔다(추론).
  우리 보드는 칸들이 한 메시로 합쳐져 있어, 그린 칸 위에 곱하는 메시와 더하는 메시를 같은 기둥 모양으로 겹친다(칸 머티리얼의 반사광·자체 발광까지 같이 곱해지는 것만 공식과 다르다).
  KR 캡처의 회색 높은 칸 윗면 128,125,113 → 66,130,66이 이 값의 맥동 안에 든다. 셰이더 `Torappu/Scene/Special/HighlightTile`은 이 강조가 아니다(씬 장식 칸 `HighlightTile`의 것). 테두리 없음, 놓을 칸의
  흰 표시·출발 칸 표시도 없음(빨간 불가 표시는 유지). 방향을 고르는 동안에도 초록이 남는다(캡처 그대로, `holdPiece`가 다시 켜고 닫힐 때 끔).
  확정하면 놓은 결과가 상태(`m.private`)에 보일 때 끈다. 서버는 바뀐 것이 없는 이동(자기 칸에 같은 방향)에는 상태를 보내지 않으므로, 확정이 받아들여진 때에도
  지금 상태가 이미 그 결과인지 본다(`ui/gameLogic/facing.js placementLanded`). 전에는 이 경우 1.5초 유예가 끝날 때까지 초록이 남았다. 재발 방지: `test/ui/facing.e2e.test.js`·`test/ui/facing.test.js`.
- 공격 범위(3D 보드, stripes: 방향 선택 `facing`, 선택한 기물 `selRange` 등): `range_material`(셰이더 `Torappu/Battle/AttackRange`: 알파 블렌드,
  깊이 쓰기 없음, `_Color.a` 0.749, `_AnimationSpeed` 0.5, `_ZOffset` 0.2)대로 `sprite_attack_range`(대각선 흰 줄 3개/칸) × 색. 무늬는 보드 위쪽(행이 커지는 쪽)으로 초당 반 칸 흐르고(셰이더가 세로 좌표에서 속도 × 시간을 뺀다),
  칸마다 윗면 네모 하나뿐이라 높은 칸의 옆면에는 없고, 깊이는 0.2칸 위의 점으로 잰다(공식 클라에서 확인 2026-12-27 — 전에는 오른쪽으로 흐르고 옆면에도 그렸다). 그림이 없으면 같은 모양의 절차 텍스처. 이전의 Pixi 주황 칠·SVG 줄무늬는 3D에서 안 그린다.
  색(2026-11-11, 공식 클라에서 확인): 전투 씬의 `GridRangeDrawer`가 실행 중에 머티리얼 색을 정한다 — 보여 줄 범위(`Unit.rangeToShow` = 지금 모드의 `_rangeToShow`, 없으면 공격 트리거)의 능력이 치료 능력(`BattleUtil.IsAbilityHeal`: `Abilities.Heal` 계열)이면 `_healRangeColor` (0, 200, 255), 아니면 `_attackRangeColor` (255, 128, 0). 두 시즌 모든 전장 씬이 같은 값(전에 쓰던 주황 255,140,0은 캡처로 맞춘 근사였다). 오퍼레이터의 공격 능력은 그 범위의 부모 오브젝트 `Attack`(또는 `Heal`)의 첫 능력 컴포넌트다: 두 시즌 풀의 오퍼레이터·대체 오퍼레이터 전원을 프리팹으로 대조하니 `Heal`/`RangedHeal`인 것은 정확히 직업 메딕 중 주술 의료(incantationmedic: 공격 능력이 피해 공격)를 뺀 것이고, 바드(스카디 더 커럽팅 하트·이디아)는 `AuraAbility`라 주황이다 → `ui/gameLogic/facing.js healRange`. 방향 선택(`FACING_HEAL_STYLE`)과 상세 카드의 범위(`SEL_RANGE_HEAL`, 정비·전투 모두)가 쓰고, 3D 판은 파란 층(`tileOverlay` `healStripes`)을 하나 더 둔다. CN 「규정」 캡처에서 해럴드(메딕, 공격 오브젝트에 능력 셋 — 첫째가 `RangedHeal`)의 방향 선택 범위가 파랗다(≈ 40,170,230, 초록 칸과 섞임). 필드 메뉴의 스킬 범위 토글(`GridRangeDrawer.TurnOnSkill`)은 직업과 상관없이 늘 `_skillRangeColor` (255, 0, 0) 빨강이다(공식 클라에서 확인) → `SEL_RANGE_SKILL`, 빨간 층 `skillStripes`.
- 끄는 기물과 원래 자리(관리자 확인 2026-11-16, 공식 영상 캡처: 「끌 때 투명해지지 않고 원래 모습 그대로, 필드에 있던 기물이면 원래 자리에 외곽선과 음영」):
  끄는 기물은 불투명 그대로 — 끌 때도 방향을 고를 때도. 전에는 반투명 `GHOST_ALPHA` 0.6(옛 관리자 제보 「배치 중에는 더 투명하다」를 따른 추정)이었는데
  이번 확인과 어긋나 뺐다. 공식 클라에서 확인(2026-11-16): 공식 끌기(`AutoChessDragState`)는 기물을 옮기지 않는다 — 들어올 때(`OnEnter`) 시작 칸의
  캐릭터를 `AutoChessDummyManager.MarkLeaving`으로 받아 `_CreateOutline`이 몸 색에 상태의 `_overlapColor`(회색 .667, 프리팹 값)를 곱하고
  (`Unit.ModifyDefaultColor`) Spine 외곽선(`BattleSpineOutlineManager.ResetMeshByAnimator`)을 켜며, 포인터는 그것으로 만든 더미(`_CreateDummy` →
  `AutoChessDummyManager.CreateDummy` → `BattleController.CreateCharacterDummy` → `Character.MakeDummy`)가 따라간다. 더미 길과 놓은 뒤의 방향 선택
  (`_TryMoveToNextState`: 더미를 놓을 칸에 세움 → `UIDirectionSelector.Show` → `BattleController.OnDummyTouchedToTile`, 이 모드는 플러그인·게임 모드 기본
  구현)에는 알파·머티리얼·색 호출이 없다 — 그래서 방향을 고를 때도 불투명으로 둔다. 상태를 나갈 때(`OnExit`: `MarkReturned` + `_ClearOutline`) 색과
  외곽선이 돌아온다 — 방향 선택도 같은 상태 안이라 그때까지 원래 자리 표시가 남는다. 시작 칸이 대기석이어도 같은 길이다(`MarkLeaving`이 없으면 끌기가
  시작되지 않음).
  우리는 뷰 자체가 움직이므로 끌기 시작 때 그 모습을 한 번 그려 원래 자리에 남긴다(`render/home-mark.js`, `UnitView.markHome`·`clearHome`, `render/app.js
  startDragVisual`·`releaseHome`): 몸(모델·임포스터·초상 마름모)을 스냅숏으로 그리고, 스냅숏을 원 둘레 12곳에 밀어 그려 외곽선 색으로 채운 위에
  회색(170, 170, 170)을 곱한 스냅숏을 얹은 텍스처 하나 — 끄는 동안은 스프라이트 하나를 칸 자리에 놓기만 한다. 놓고 방향 선택이 없거나 끌기를 취소하면
  (`pieceDragEnd` 뒤, 방향 휠이 잡지 않았을 때), 방향을 고르거나 취소하면(`holdPiece(uid, null)`) 지운다.
  외곽선 값: 이 모드의 설정(`AutoChessGameMode.OUTLINE_CONFIG`)은 크기 0.04·색 `#00928388`·8방향이고 셰이더는 `Spine-Skeleton-BattleOutline`인데,
  셰이더의 섞기와 크기 단위는 안 읽었다 [추정·화면: 공식 영상 캡처에서 잼] — 색은 손 칸 장비 고리와 같은 `COLORS.heldOutline`(캡처 외곽선 ≈ 70–100,220–245,190–220),
  두께는 같은 약 1/64칸(캡처 칸 약 170 px에 2–3 px). 원래 자리 표시에는 그림자가 없다(`MarkLeaving`이 그림자와 방향 표시를 끈다, 공식 클라에서 확인).
  - 정비 HUD(티어 칩·장비 막대·소환물 개수·엘리트 표시)는 원래 자리에 남고 끄는 더미에는 없다(2026-11-16 공식 캡처): 표시가 서 있는 동안 `UnitView`가 HUD를
    원래 자리(`_homeAt`, 끌기 들림 뺀 자리)에 그린다(`update` → `_updateHud`의 `at`). 표시가 지워지면 다시 뷰를 따라간다.
  - 다른 캐릭터가 선 전장 칸에 놓아 방향을 고를 때(맞바꾸기, 공식 클라에서 확인 — `_TryMoveToNextState`): 놓을 칸의 캐릭터(`AutoChessDummyManager.GetCharacter`)가
    있고 전장 칸이면 더미를 칸 자리 + `_overlapOffset`(0, 0, −0.45)에 세운다 — 전투 좌표계의 z는 −높이라 0.45칸 **위로** 띄운다. 시작 칸 ≠ 놓을 칸이면
    그 캐릭터의 몸 색에 `_overlapColor`를 곱한다(`_DoBattleOverlap`, 외곽선 없음), 상태를 나갈 때 `_RevertBattleOverlap`이 되돌린다. `MarkLeaving`이 끄는
    캐릭터를 더미 목록에서 빼므로 제 칸에 다시 놓을 때(방향만 바꿈)는 칸이 빈 것으로 보여 띄우지도 어둡게 하지도 않는다. 우리: `render/app.js holdPiece`가
    그 칸의 다른 정비 기물을 찾아 들고 있는 자리(`held`)를 `HOME_MARK.overlapLift`만큼 올리고 그 기물에 `setOverlap(true)`(모델·임포스터·초상 마름모 색 ×
    회색), `holdPiece(uid, null)`이나 다시 부를 때 되돌린다.
  - 손 칸 장비도 같은 끌기 상태라(공식 클라에서 확인) 칸에 남는 장비 모델·아이콘 판에 같은 회색을 곱한다(`ItemView` 끄는 동안, 고리와 끄는 사본은 그대로).
  재발 방지: `test/render/home-mark.test.js`.
- 모듈로 늘어나는 공격 범위(관리자 제보 2026-10-10: 정예 「시」 SPC-X가 방향 선택 줄무늬·배치 중 카드에서 3×3으로 보임): `shared/loadoutRecord.js
  attackRangeGrid`가 중국어 문구(`trait.moduleDesc` 「攻击范围扩大」, 스킬 「被动效果：攻击范围扩大」, `traitRangeExtend`의 「集成战略」)로 판단했는데 클라는
  한국어 등 게임 문구 덮어쓰기(`data/i18n`)를 입힌 기록을 쓰므로 한국어에서 늘 실패. 이제 `tools/build-data.mjs`가 같은 판단을 언어와 상관없는 표시
  (`trait.rangeUp` / `otherMode`, 스킬 `passiveRange`)로 데이터에 넣고 그것을 먼저 읽는다(없으면 예전처럼 문구). 서버·전투는 중국어 데이터라 원래 맞았다
  (배치 뒤 클릭이 맞게 보인 이유: 전투·서버 값). 테스트 `test/ui/range-i18n.test.js`(ko/en/ja/zh-TW 모든 기물·모듈·스킬이 중국어와 같은 범위).
- 방향 선택(`ui/placeArt.js`, 공식 그림이 있을 때만 — 없으면 원본 휠): 클라이언트 `panel_direction_selector` 구성대로
  - 마름모(`offset` 426 회전 −45°, 반대각 301단위)의 네 꼭짓점 쪽 L자 테두리(흰색, 고른 방향은 `_highlightColor` 255,226,176) + 고른 꼭짓점에
    `sprite_direction_arrow`(빛나는 V). 마름모 밖은 검정 39 %(`mask_*`, HUD까지 — 캡처에서 밖이 0.61배).
  - `panel_cancel_hint`(회전한 사각형의 (−327, 0) = 왼쪽 위 변 바깥): 방향이 없을 때 `btn_cancel`(빨간 변 + ✕ 태그, 눌러서 취소), 방향을 고르면
    `btn_drag_back`(검은 말풍선), 0.16초 페이드. EN 그림의 영어 글자는 잘라내고 게임 문자열을 그린다: 取消 → 취소, 拖回中心区域取消 → 「방향을 가운데로
    되돌려 취소」(KR 캡처 문구로 ko 번역 변경).
  - 사분면 테두리는 `sprite_rectangle_frame_triangle`(18², 9-slice 테두리 6) — 흰색이 테두리 6단위 중 바깥 4단위라, 마름모 변에서 2단위 안쪽에
    중심을 둔 4단위 선(2026-10-31, 전에는 변 위 3.6). 고른 방향은 색만 바뀐다(전에 있던 빛 번짐은 프리팹에 없어 뺐다).
  - [추정] 마름모를 바닥 평면에 투영(아래 칸의 화면 모양으로 기울임)하고 반대각 2.6칸(`DIR_HALF_TILES`, 캡처: 약 325 px / 칸 125 px). 말풍선은
    글자가 눌리지 않게 화면에 똑바로. 엄지(`sprite_direction_thumb`)는 캡처에 안 보여 그리지 않음.
- **방향 없이 놓는 유닛**(2026-12-07, 관리자 제보 — 나이팅게일의 소환물 환영(`token_10003_cgbird_bird`, 새장 모양)·사일런스의 메딕프로브(`token_10000_silent_healrb`)는 공식에서 방향을 고르지 않음): 공식 정비 판은
  전장 칸에 놓을 때 끄는 더미의 `Character.buildCondition.needSpecifyDirection`이 거짓이면(또는 놓은 곳이 대기석이면) 방향 선택기를 띄우지 않고
  바로 오른쪽(RIGHT)으로 놓는다(`AutoChessDragState._TryMoveToNextState` → `_OnDirectionSelected(true, RIGHT)`, 공식 클라에서 확인). 그 값은
  프리팹 루트의 `Character._buildCondition`(직렬화 필드; `get_buildCondition`이 합치는 `AdditionalBuildCondition`에는 방향 칸이 없음)이고 표에는 없다.
  奇术도 같은 길이다(더미 = 함정 프리팹; 장비는 같은 단계 뒤 `_EquipCharacter`). 두 클라 프리팹을 읽은 결과(`tools/local-extract/build_direction.py`
  → `tools/assets/local-build-direction.json`, 360개): 오퍼레이터는 전원 방향을 고름, 소환물 31개는 고르지 않음(메딕프로브·환영·望의 바둑돌·
  伺夜의 狼群 등), 장비 함정 전부와 奇术 중 「神秘顾客」·「教鞭」은 고르지 않음, 画卷만 고름. 우리: `tools/build-data.mjs placeDirection`이 그 소환물·
  아이템 기록에 `noDir: true`를 싣고(표에 줄이 없으면 생성이 멈춤; 방향 없는 오퍼레이터가 생기면 `checkOperatorDirections`가 멈춤 — 기물 쪽은 아직
  `noDir`를 읽지 않음), 클라 `ui/gameLogic/facing.js hasFacing`이 방향 휠과(`needsFacing`) 판 위 방향 표시(`render/units.js`)를 그것으로 끄며, 서버
  `PlayerState.move`·`useArt`는 그런 유닛에 온 방향을 RIGHT로 바꾼다(공식 클라가 늘 RIGHT를 보내므로). 전에는 손 표 `FACINGLESS_TOKENS`(바둑돌·
  메딕프로브)와 奇术의 범위 칸 수로 정했다 — 표를 지움. 규정의 `tokens.json`·`backups.json`은 아직 다시 생성하지 않아 그 시즌 소환물에는 `noDir`가 없다(그 생성에 앞선 생성기 변경 — 회수 지연 `recycle`, 수명 막대 `lifeBar` — 이 같이 실려 규정 전투 golden이 움직이므로 따로 한다). 재발 방지: 원인 제거 — 프리팹 값을 `build_direction.py`가 읽고 생성기가 없는 줄에서 멈춤;
  서버 쪽은 `test/match/facing.test.js`(방향 없는 소환물은 RIGHT). [화면 미확인]
- **준비 단계의 놓기와 맞바꾸기**(2026-12-25, 공식 클라에서 확인 — 판정 `AutoChessDragState._CheckDummyBuildable`, 정비 구역에 놓을 때와 실제 옮김
  `BattleDragOperationHandler`의 `_DealWith…Swap` 함수들과 `Withdraw`): 놓은 칸·자리에 이미 기물이 있을 때.
  - **판 → 정비 구역**(퇴각 단추도 같음): 놓은 자리가 비었으면 그 자리, 차 있으면 맞바꾸지 않고 **첫 빈자리**로 물러난다. 빈자리가 없으면 거절
    (`isHandCntFull`은 정비 구역의 오퍼레이터·소환물 묶음·장비·비술을 모두 센다) — 물러나면 없어질 제 소환물 묶음이 자리를 차지하고 있어도, 제 묶음이
    정비 구역에 있는 소환물이어도 거절. 전에는 정비 구역 오퍼레이터와 맞바꿨고(가득 차도), 제 묶음 자리를 빈자리로 쳤다.
  - **첫 빈자리는 화면에서 가장 오른쪽 빈칸**(공식 클라에서 확인): `ChessMapInfo.GetFirstEmptyHand`는 정규 칸 다음에 임시 칸을 보고, 칸은
    `TileIndexer._CollectTilePositions`가 모은 차례 — 지금 보는 맵의 아래 행부터, 한 행에서는 열이 큰 쪽부터 — 로 훑는다. 최종 공세·히든 코어 정비에서
    오른쪽 절반에 서는 플레이어는 거울로 놓인 정비 구역(열 11–20)을 보므로 우리 칸 번호로는 0번부터다. 자리를 정하지 않고 들어오는 기물
    (`_AddNoPositionChess`)과 임시 → 정규(`OptimizeHandMap`)도 같은 함수다. 우리: `shared/drop.js fillSlot`·`freeSlot` 하나를 서버(구매·지급·밀려난 기물·임시 구역),
    AI, 퇴각 단추가 읽는다. 전에는 퇴각 단추만 늘 왼쪽부터 찾았고, 나머지는 보스 맵 오른쪽 절반에서도 9번부터 채웠다. 규정 장비 구역도 같은 차례로 둔다 [추정·CN].
    재발 방지: 원인 제거 — 차례는 `fillSlot`만 정함; 두 절반은 `test/match/placement-swaps.test.js`.
  - **오퍼레이터 → 판의 오퍼레이터**: 맞바꾼다. 상대가 원래 칸에 설 수 없으면(지상 유닛 ↔ 고지대) 거절이 아니라 상대가 정비 구역 첫 빈자리로 간다
    (`_DealWithBattleCharacter2BattleCharacterSwap`). 정비 구역에서 놓았으면 상대는 그 빈 자리로.
  - **오퍼레이터 → 소환물**: 소환물은 원래 칸으로 가지 않고 제 묶음(없으면 정비 구역)으로 돌아간다.
  - **소환물 → 오퍼레이터·소환물**: 놓이고, 거기 있던 기물이 정비 구역으로 간다(오퍼레이터의 소환물은 함께 없어짐). 정비 구역의 소환물을 찬 칸에 놓아도
    같다(전에는 거절). 단 **제 소환자 칸에는 못 놓는다**(전에는 자리를 바꿨음).
  - 정비 구역이 꽉 차 밀려난 기물이 갈 자리가 없으면 임시 정비 구역(`GetFirstEmptyHand`가 그다음에 보는 칸)으로, 우리는 그 뒤 대기열까지.
  - **비술**: 배치할 수 있는 칸(지상·고지대, 프리팹 `buildableType` ALL)이면서 **빈 칸**에만 쓴다. 전에는 오퍼레이터가 선 칸도, 배치할 수 없는 칸도 받았다.
    그래서 두루마리(`chess_item_6_02_m`)는 늘 옆 칸에서 대상을 보고 쓴다.
  - 우리: 판정은 `shared/drop.js`(`judgeMove`·`judgeEquip`·`judgeArt`) 한 벌 — 서버 `server/match/player/placement.js move`·`items.js equip`·`useArt`가 그대로 옮기고, 클라 `ui/gameLogic/placement.js canPlace`가 까닭을 문구로 바꾼다. 퇴각 단추의 자리는 `ui/gameLogic/facing.js retreatSlot`(`freeSlot`),
    AI `bot.js copySpot`. 규정은 클라 본문을 읽을 수 없어 같은 규칙으로 둔다 [추정·CN]. 재발 방지: `test/match/placement-swaps.test.js`. [화면 미확인]
- 2D 보드(WebGL2·로컬 그림 없음)는 초록·주황 강조가 원본 그대로(방향 선택 그림만 공식).
- 확인: `public/dev/game-mock.html?stage=act1autochess_m02`(사막)·`act2autochess_m01`, 2000×1125·1920×1080 headless 캡처를 관리자 캡처와 나란히 비교,
  취소 태그 누르기·방향 확정 동작. 테스트 `test/render/placement-ui.test.js`.
- git 밖 생성물: `public/assets/local/ui/battlecommon/`, `public/assets/local/battle/common/`, `data/local-assets.json`(바뀌면 `node tools/build-browser-resources.mjs`).

## 선택 메뉴 — 퇴각·판매 (2026-10-31)
관리자 요청: 기물을 눌렀을 때 나오는 퇴각·판매 버튼을 공식 UI(프리팹)로. 전에는 점선 마름모 + 민트 모서리 + 팔각 판(자체 디자인, `ui/underframe.js`)이었다.
이제 로컬 그림이 있으면 `ui/underframeArt.js`가 그리고, 없으면 예전 모양 그대로(원본 PR 가능).
- 근거: `ui/autochess/[uc]autochessbattle.ab` `act2autochess_panel_character_menu`(`AutoChessCharacterMenuPanel`, 캔버스 `m_RenderMode` 2 = 월드 공간)와
  그것이 필드 기물에 띄우는 `arts/ui/[uc]battlecommon.ab` `underframe_panel`(`UIBattleUnderframePanel`). 공식 클라에서 확인한 분기
  (`_RenderBattleField` / `_RenderHand` / `_RenderDestoryMagic`, `UIBattleUnderframePanel.Render`, `AutoChessUnderFramePanelButton.Render`):
  - 필드 기물 → `underframe_panel`을 발밑(`footMountPoint`)에: 빛나는 흰 마름모 `sprite_character_menu_frame`(그 밑에 검정 35 % 사본), 왼쪽 위 변
    가운데에 퇴각 `btn_escape`(누름 `hotspot` 220², 그림 190²) — 장비·마법 기물이면 그림이 `icon_withdraw_magic`이고 누르면 파기. 판매 판(`util_btn`)은
    소환물이 아니고 정비 중일 때만, `_underFramePanelBtnParamSellPos` (208, 219)에: `btn_bg_yellow` + 검정 `icon_sell`(`_defaultIconColor`) + 「판매」
    (검정 0.9) + 가격 `img_bg_price_enough` 「+N」(#e8e8e8), 누름은 `collider` 155×124. DESTROY는 같은 판을 빨강(`btn_bg_red` + `icon_destory`)으로
    퇴각 자리(−195, 195)에 두고 퇴각 그림자를 끈다. `dontBlockClick`이 켜져 막는 판(`block_mask`)은 꺼진다 — 패널 밑 다른 기물도 눌린다.
  - 스킬 버튼(관리자 요청, 같은 날): `showSkillBtn` = 오퍼레이터 + 정비 중일 때 `group_skill`(`AutoChessUnderFrameSkillButton`, 190²)을
    오른쪽 아래 변 가운데 (195, −195)에. 공식 클라에서 확인(`Show`·`_SetData`·`_UpdateData`·`OnSkillButtonClicked`·`OnSkillRangeToggled`·
    `_DoUpdateRangeToShow`·`_UpdateSkillCount`, `BasicSkill`/`SkillData.get_needToDisplay`, `Character.GetRangeOfSkill`·`get_rangeToShow`,
    `Unit.get_rangeToShow`, `BasicSkill`/`CastSkill`/`NextAttackOrCombatSkill`/`ReplacementSkill.get_rangeToShow`). 이 메뉴 클래스들은
    위수협의 전용(`AutoChess…`)이라 읽은 동작이 곧 위수협의 동작이고, 거기서 부르는 스킬·범위 함수는 전투 공용 코드에 위수협의 분기가 없다.
    켜진 Lua 핫픽스(en_US·zh_CN)도 이 메서드들을 덮지 않는다. 필드 기물 메뉴 전체(`_RenderBattleField`): 퇴각은 늘, 판매 판은 소환물이 아니고
    정비 중일 때, 스킬 버튼은 오퍼레이터이고 정비 중일 때(장비·마법 기물은 퇴각 자리가 파기).
    - 판은 스킬이 있고 `needToDisplay`이고 `skillType`이 PASSIVE가 아닐 때만. `needToDisplay` = 스킬 프리팹의 `_hidden`이 꺼짐 ∧ `skillId`가
      비지 않음 — 풀 스킬 프리팹 전부(302개)에서 `_hidden`이 켜진 것은 없어 패시브가 아니면 늘 그린다. 소환물·아이템·대기석 기물에는 없다.
    - 아이콘 `btn_skill` 168×176 = 로드아웃이 고른 스킬의 아이콘(상세 카드와 같은 계산, `assetUrls.js loadoutSkillIconUrl`). 누름은 아무것도 안 한다
      (`OnSkillButtonClicked`가 빈 함수). 그 밑 준비 안 됨 막대 `sprite_skill_notready`(늘 켜짐)와 SP 글자 `text_sp_progress`(30, 흰색)
      「0/N」(`"{0}/{1}"`에 `"0"`·`spCost`).
    - 범위 토글 `toggle_skill_range`(136×138 @ (165, −10), 왼쪽 끝에 잇는 막대 `image_link`): `Character.GetRangeOfSkill`(= 스킬의
      `rangeToShow`)이 있고 유닛의 `rangeToShow`(지금 모드의 범위)와 **다른 객체**일 때만 보이고 꺼진 채 시작 — 칸 모양이 아니라 객체를 견준다.
      스킬 범위는 `rangeId`가 있으면 프리팹의 `_rangeToShow`(대상 선택기)나 `_trigger`라 유닛 범위와 늘 다른 객체 → 공격 범위와 칸이 같아도
      토글이 나온다(그레인버즈 S2). 없는 경우: `rangeId`가 비었음, CastSkill `_hideRangeToShow`(스와이어 디 엘리건트 위트 S3·이그제큐터 디 엑스
      포에데레 S2·쏜즈 더 로드스타 S3; 실행 중 값은 `AssignData`가 이 프리팹 값을 그대로 옮긴다 — 그 밖에 끄는 것은 버프 노드
      `ForceHideSkillRangeToShow`뿐이고 안젤리나 더 멜로우 위시 S3 모드 버프·풀 밖 재능이 쓴다, 정비 중엔 해당 없음). `_forceUseBaseShowRange`는
      기반 경로: 스킬 능력의 `_selector`(`Ability.rangeToShow`) → `_rangeIdModeIndex` 모드의 범위(`Unit.GetRangeOfMode`) → 기본 모드 범위 — 끝이
      지금 모드면 같은 객체라 토글 없음. 이그제큐터 디 엑스 포에데레 S1·S3은 선택기가 없고 `_rangeIdModeIndex` 1·3(모드 S1·S3, 정비 중 모드는
      Default)이라 **토글이 나오고** 그 모드의 범위를 그린다 [추정·엔진: 모드 범위 = 스킬 `rangeId`(2-5)로 봄 — `UnitMode.rangeToShow`는 안
      읽음]. 켜면 필드 범위
      표시가 스킬 범위(`GridRangeDrawer.TurnOnSkill`), 끄면 공격 범위(`TurnOn`). 우리: 스킬 `rangeGrid`가 있고 `showRange`가 false가 아닐 때
      (`screens/game/range.js skillButton`; `showRange: false`는 `tools/local-extract/skill_cast.py`의 `range` 0 → `tools/build-data.mjs`),
      켬 상태는 그 선택에만(다른 기물을 고르거나 다시 고르면 꺼짐). 상세 카드의 범위 칸은 그대로 공격 범위.
    - 그리지 않는 것: AUTO 표시 `text_auto_mark`·정지 `sprite_skill_stop`은 프리팹에서 GameObject가 꺼져 있고 스크립트는 `enabled`만 바꾼다 → 화면에
      안 나온다. 충전 수 `panel_skill_amount`는 `hasSkill` ∧ 스킬 `IsAvailable` ∧ `maxChargeTime` > 1일 때 켜지고 글자는 「0」(SP 글자
      「0/N」의 「0」도 상수라 유닛 SP와 무관). `IsAvailable` = 다 안 씀 ∧ 능력 `isReady` ∧ skillType ≠ 0 ∧ `spEnough`(유닛 SP ≥ spCost) ∧
      `ownerCanUseSkill`(이상 상태·침묵·`SKILL_NOT_ACTIVATABLE` — 위수협의 정비에 이 표시를 거는 버프 없음). 정비 중 유닛 SP는 기물을 지을 때
      들어간다(공식 클라에서 확인, 2026-11-16): `Character._BuildAtInternal`(`BuildAt`·`BuildAsPredefined`·`BuildAsRuntimeInst`가 모두 지나는 곳)이
      `Entity.Init(…, mainSkill.spData)`를 부르고, 거기서 SP = min(`SpData.maxSp` = spCost × maxChargeTime, initSp)·최대 SP = `maxSp`
      (`Entity.UpdateSpData`·`SpController.Reset`은 소모·증가량만 바꾸고 SP 값은 안 넣음; 켜진 Lua 핫픽스(en_US·zh_CN)에 이 메서드들 없음).
      풀의 충전 스킬 기록 중 initSp ≥ spCost는 비르투오사 정예 S1(`chess_char_6_09_b`, initSp 12·spCost 6·충전 2 → SP 12)뿐 — 지은 그때 SP가
      넉넉한 것은 그 하나다. 그런데 관리자 기억으로 공식은 정비 중에 이 칸을 띄우지 않았다(충전 스킬 오퍼레이터도 정비 중에는 충전 수가
      안 보임) → 어느 기물에도 그리지 않는다(관리자 결정 2026-11-16) [추정·화면: 위 조건대로면 그 기물만 켜질 텐데 기억과 갈리는 까닭은
      모름 — 지은 뒤 정비 동안 SP가 바뀌는지(SP 회복 틱)와 그 스킬 능력의 `isReady`는 안 읽음].
  - 대기석·임시 정비 구역 기물 → 마름모 없이 메뉴 버튼(`btn_panel_root`, `AutoChessCharacterMenuButton`): 검은 깃발 `img_btn_bg_all`
    (325×225 × 0.66) + 같은 판을 0.66배로. 아이템은 빨간 파기 판, 소환물은 아무것도 없다. 두 표시 설정 모두 `needRotate`라 `_RotateIfNeed`가
    `bg_offset`을 90° 돌려(왼쪽을 가리키던 깃발 끝이 아래 = 기물 쪽) `rotatedOffsetPos` (0, 60)에 두고, 판은 돌리지 않고
    `btn_util_root`.TransformPoint(`rotatedPos` (−100, −6)) = (6, 190)에 둔다 — **판은 기물 위**, 깃발 끝(▼)은 기물 위 94단위.
    처음 구현(2026-10-31 오전)은 이 회전을 빼서 판이 기물 오른쪽에 있었다 — 관리자가 공식 영상 캡처로 짚음. 누름은 이 프리팹의 `collider`
    151.89×130(필드 판의 것과 조금 다름).
  - 플랫폼 차이(관리자 질문): 공식 클라에서 확인 — `Render`는 `Follower2D.Follow` 뒤 늘 `_RotateIfNeed`를 부르고 플랫폼 분기가 없다. 갈림은
    프리팹의 `needRotate`뿐이고 EN·CN PC 클라 모두 두 설정이 1(같은 `rotatedPos`·`rotatedOffsetPos`), 켜진 Lua 핫픽스(en_US·zh_CN)도 이 클래스들을
    덮지 않는다 → PC는 늘 위. 모바일 번들은 여기 없어 직접 보지 못했다 [추정·자료 없음: 같은 프리팹이라 모바일도 위로 봄]. 원본(upstream 첫
    가져오기)의 「대기석도 마름모 + 오른쪽 위 판매」는 그쪽 자체 디자인이었고 모바일 화면을 따른 것이 아니다.
  - 단축키: 각 버튼의 `pc_key_holder` 자리에 키 글자(퇴각 Q, 판매 X — 설정의 키). [추정·자료 없음: 키 표시 프리팹이 이 번들에 없어 작은 검은 키 모양]
- 크기·자리: 방향 선택 마름모(위 「배치 UI」)처럼 바닥 평면에 투영한다(공식 영상 캡처에서 대기석 판의 정사각 아이콘이 세로 0.82로 눌려 보임).
  대기석 메뉴의 배율은 그 캡처로 잼: 판의 노란 부분(101단위)이 ≈ 0.99칸(칸 182 px에 180 px) → 1단위 ≈ 0.0098칸(방향 선택 단위의 2.83배);
  같은 배율로 깃발 끝 94단위(165 px)·판 가운데 200단위가 캡처와 맞는다. 필드 하부 패널은 방향 선택과 같은 단위(301단위 × 2.5 = 2.6칸)로 —
  마름모 반대각 ≈ 2.8칸, 판의 노란 부분 1.06칸(대기석 판과 거의 같은 크기). [추정·화면: 필드 기물 메뉴의 공식 캡처가 아직 없음 — 하부 패널을 붙이는
  부모의 배율은 프리팹에 없다] 자리는 프리팹 그대로: `Param.DEFAULT`의 `offset` (0, 0), `Follower2D`가 패널 중심을 발밑에 둔다.
  최종 공세(最终攻势) 정비의 거울 반쪽에서도 퇴각은 왼쪽(뒤집지 않음). 상세 카드·맹약 팝업 자리 계산(`underframeRect`)은 마름모가 아니라 버튼들의 범위를
  쓴다(마름모는 카드 밑 층, 버튼은 위 층 — 예전과 같음).
- 버튼 색 반응은 프리팹 `Button` 전환값: 올림 .96, 누름 .78, 비활성 .78 · 반투명.
- **빠른 연타 막기**(2026-12-30): 퇴각·판매·파기는 시계 하나를 같이 쓴다 — 마지막으로 받아들인 누름에서 0.15초 안의 다음 누름은 어느 버튼이든,
  어느 기물이든 말없이 버린다. 버린 누름은 시간을 늘리지 않고, 받아들인 누름은 그 뒤에 거절돼도(정비 구역이 꽉 참) 센다. 단축키도 같은 길이다. 공식 클라에서
  확인: `AutoChessCharacterMenuPanel._CheckUtilFastClicked`(`FAST_CLICK_SWALLOW_TIME` 0.15)를 `_OnWithdrawClicked`·`_OnSellClicked`·`_OnDestroyClicked`가
  맨 먼저 같은 키 `"common"`으로 부른다. 프리팹에 있는 단추 자체의 막기 `UIButton._clickGuard.seconds` 0.5초는 **쓰이지 않는다**: 켜는 값 `cooldown`이 퇴각·판매·
  대기석 메뉴 단추 모두 0(EN·CN 클라)이고, 꺼져 있으면 `ClickGuardModule.IsInCooldown`이 늘 거짓이다(0.5는 그 필드의 기본값). 스킬 범위 토글에는 막기가 없다.
  우리: `ui/gameLogic/facing.js menuClickGuard`를 `screens/game.js retreatSel`·`sellSel`이 맨 먼저 부른다. 전에는 막기가 없고 서버 답을 기다리는 동안 메뉴 전체를
  잠가서, 답이 0.15초보다 빠르면 공식이 버리는 누름을 받았고 느리면 다른 기물의 누름까지 버렸다 — 공식은 누르자마자 메뉴를 닫고 다음 기물을 받는다. 이제
  답을 기다리는 그 기물만 잠그고(`selBusy`), 그사이 고른 다른 기물의 선택도 풀지 않는다. 도구 파기의 확인 창은 우리 것이라 막지 않는다(여는 누름만 센다).
  규정은 클라 본문을 읽을 수 없어 같은 값으로 둔다 [추정·CN]. 시험: `test/ui/facing.test.js`.
- 추출: `tools/local-extract/extract.py` battlecommon 줄에 `sprite_character_menu_frame`·`btn_escape`, 스킬 버튼의 `sprite_skill_notready`·
  `sprite_skill_range_off`·`sprite_skill_range_on`·`sprite_mask` 추가(`--game <…>/PersistentData/Bundles --only ui/battlecommon`; StreamingAssets
  판에는 없다; 스킬 버튼 그림이 없는 예전 추출이면 스킬 버튼만 빠진다). 나머지 판 그림은 이미 `ui/battle`에 있었다.
- 확인: 목업 판 3D 필드(`/dev/game-mock.html?render=engine&phase=PREP`, Windows Chrome 1920×1080) 필드 기물·대기석 기물 선택 캡처를 관리자가 준
  공식 영상 캡처(대기석 판매)와 대조, 스킬 버튼은 같은 판에서 필드 오퍼레이터 7명(토글 있는 3명은 켜고 끔 — 실버애쉬 S3 범위로 바뀜) 캡처
  [화면 미확인: 공식 캡처와의 대조 없음],
  테스트 `test/render/placement-ui.test.js`(배치·거울·버튼 범위·스킬 버튼 자리), `test/ui/inspect-range.test.js`(스킬 버튼 조건·토글 범위 —
  그레인버즈 S2·이그제큐터 디 엑스 포에데레 S1·S3 토글 있음, 쏜즈 더 로드스타 S3 없음).

## 전투 화면 UI (2026-10-07)
관리자 요청 「전투 화면 UI를 공식 인게임과 똑같이」: ① 아군 체력·SP·탄환 바 + 기물 레벨 → ② 적 HP(보스 포함) → ③ 원소 원형 바 → ④ 데미지·회복 숫자 순서,
상태 표시(寒冷 눈꽃·冻结 얼음 블록·战栗 주먹·은신·위장)도 관리자 요청으로 뒤에 추가.
근거: EN 클라이언트 `arts/ui/[uc]battlecommon.ab`(바 프리팹·스프라이트), `battle/[pack]common.ab`(`hud_unit`, `damage_text`, `heal_text`),
`ui/autochess/[uc]autochessbattle.ab`·`battlecommon`의 `act1autochess_battle_dummy_hud_plugin`(정비 칩) — `tools/local-extract/ui_inspect.py`로 읽음 —
과 관리자 중국 서버 캡처(2000×1125, numpy 측정).

**크기 단위 (관리자 결정 2026-10-07 「제시한 기준대로」)**: 공식 유닛 HUD는 화면 공간 캔버스라 카메라·원근과 상관없이 같은 크기다 —
캡처에서 앞뒤 줄(칸 간격 168 / 177 px)의 바가 모두 128~129 px = 프리팹 125단위 × 2000/1920. → 1단위 = `min(폭/1920, 높이/1080)` CSS px
(`hud-bars.js hudUnit`; 16:9보다 넓으면 높이에, 좁으면 폭에 맞추는 것은 공식 클라에서 확인 2026-12-27 — `UICanvasScalerHelper.UpdateScalerFitMode`, 기준 1920×1080). 해상도에 비례: 1280×720 83px, 1920×1080 125px, 4K 250px.
예전 바는 칸 크기 × 0.64(24~96px 제한)라 뒷줄이 작고 4K에서 공식의 약 40 %였다.

**① 아군 바** (`AllyBars`, 아군 = 오퍼레이터·소환물):
- 위치: 프리팹의 줄 자리는 `hud_unit` 중심에서 HP 51 · SP 58단위 아래(두 줄의 가운데 54.5), 한 줄뿐이면 54.5(`plugins`의 `GridLayoutGroup`이 켜진
  줄만 놓음). 공식은 `hud_unit` 중심이 유닛 점(「뜨는 높이」)이고, 오퍼레이터·소환물 모델은 프리팹 위치값만큼 아래에 서므로 HP 중심이 신발 밑 약
  28단위다. 잰 값(2026-12-27): 공식 화면 두 장(1920×1080, 두 줄인 오퍼레이터 여덟)에서 카메라를 바닥에 맞춘 유닛 점 → HP 중심 47.4–48.1 px, 바 폭
  120.6 px(1단위 0.965 px)이라 51이면 49.2, 54.5면 52.6 px — 남은 1.3 px는 공식 모델이 우리보다 1.4 px 위에 선 것. 같은 날 관리자 결정 「공식대로」로
  54.5 / 61.5에서 옮김(`AllyBars.update`). 한 줄의 54.5는 공식 화면의 예가 없어 프리팹 값이다. 2026-10-23부터 오퍼레이터·소환물은 `hud_unit` = 유닛 점(`units.js hudAnchor` 0,
  render.md 「모델 위치값·그림자 — 오퍼레이터·토큰 전부」; 적도 2026-10-24부터, 「— 적 전부」). 모델이 점에 서 있는 유닛(장치)은 그대로 점 위 24.5단위(`HUD_ANCHOR`, [캡처]) —
  2026-10-07, 모델이 점에 서 있을 때 점 = `hud_unit`로 54.5 아래에 그렸더니 낮아서(관리자 확인 + 캡처 13) 「신발 밑 약 30단위」에 맞춘 값이다.
  정비 칩·장비 바·원소 고리·피해 숫자도 같은 기준점(캡처 4의 칩도 프리팹 자리보다 약 16단위 위였다 — 모델이 점에 서 있을 때). 예전에는 머리 위.
- HP 125×7 `#49b2e3` α.7, 그 뒤에 최근 깎인 만큼 흰색 α.7(`slider_back`; 1초에 바의 90 %씩 따라 줄어듦, 예전 잔상 계산 그대로).
  흰 잔상은 HP 값이 아니라 최대 HP에 대한 몫으로 들고 있는다(적 바도 같음): 최대 HP가 타격 횟수로 바뀌는 적(쓰러져 5회짜리 불씨가 되는 더블린 불꽃 전사, HP 배율에서 보급라인 몫을 빼는 빈도 물체)은
  옛 최대 HP 크기의 값이 남아 흰 바가 줄지 않았다. 재발 방지: 원인 제거 — `render/units.js` `ghost`(0–1 몫). 30 % 미만 노랑은 공식에 없어 뺐다.
  SP 125×7을 HP 바로 아래(간격 0): 충전 `#caec46` α.7, 지속형 스킬 중 남은 시간 `#ffa800` α.7(`char_sp_cast_slider`).
  받침 = `sprite_bg`(9-slice, 테두리 4/5): 검정 α.70 가운데 + 4~5px 부드러운 그림자, 검정 α.5 틴트 → 가운데 α.35. 프리팹은 받침을 바보다 8.6 × 10.32 크게
  (133.6 × (14 + 10.32)) 두는데 그 여분이 바로 그림자 폭이라, 가운데는 바 밑에 깔리고 바깥엔 부드러운 그림자만 보인다 — 관리자 제보
  (캡처 14). 처음엔 딱딱한 1단위 여백을 줬다가 테두리처럼 보여 없앴었다. 그림(로컬 추출)이 없으면 바 크기 그대로 α.35 사각형.
- SP 가득 참 빛 없음(관리자 결정: 캡처에 없고 자동 발동이라 순간).
- 언제 보이나(2026-12-27, 공식 클라에서 확인 — `Character.get_hudPluginMask`·`Token.get_showHpSlider`·`UIUnitHUD.Update`): HP와 SP는 따로 켜진다.
  HP 바는 오퍼레이터·맵 캐릭터(예비 오퍼레이터)는 늘; 소환물(뿌리 `Token`)은 `_alwaysHideHp`면 없고, 아니면 `_alwaysShowHp`이거나 카드가
  UNIQUE(`_cardPolicy` 1)일 때 늘, 그 밖에는 **HP나 원소 게이지가 가득이 아닐 때만**. 이 모드 소환물 43개 중 늘 보이는 것은 16개(`_alwaysShowHp`
  여섯, UNIQUE 카드이고 안 숨기는 아홉, 뿌리가 `Token`이 아니라 `Character`인 환영 `token_10003_cgbird_bird`), 늘 숨기는 것 아홉, 나머지 18개
  (늑대 무리·메딕프로브·왕의 바둑돌 …)는 다쳐야 보인다. `attack_timing.py token_bars` → `build-data.mjs tokenBars` → 기록 `showHp` →
  `units.js fullHpBar`(왕의 바둑돌을 숨기던 손 표 `NO_HP_TOKENS`는 지움 — 피해를 안 받으니 이 규칙으로 안 보인다). HP 바 없이 SP만 있으면 SP 줄이
  두 줄의 가운데 자리에 선다(위 「위치」). 재발 방지: 원인 제거 — 추출이 읽고, 행이 없는 소환물은 build-data가 멈춤;
  `test/render/summon-hpbar.test.js`
- 적 기록으로 만든 아군('염의 가호' 炎佑, 걷는 아군)은 적과 같은 `Enemy.get_hudPluginMask`라 HP 바는 다쳤을 때만, SP 줄은 없음(2026-12-27, 공식
  클라에서 확인 — 2026-10-23 관리자 제보 「공식은 SP 바 없이 HP 바만」과 같음): sim이 SP를 보내도 렌더가 안 그림(`units.js noSp`).
  바 자체도 적의 것 `enemy_hp_slider`(105×7, 자리 55.3, 원소 링도 적의 것)이고 색만 아군 색 `#49b2e3` α.7(2026-12-27, 공식 클라에서 확인 —
  `UIHudEnemyHpSlider._SetHpSliderFillColorBySide`: 편이 아군이면 `isEnemyLikeNeutral`(보통 `Enemy`는 거짓)이 아닌 한 `ColorRes.COLOR_FOR_ALLY_HP`).
  `units.js enemyHud`(적 기록인가)가 `EnemyBars`를 고른다 — 전에는 편으로 골라 오퍼레이터 바(125×7, 54.5)였다. 재발 방지: `test/render/summon-hpbar.test.js`
  [실제 판 이상 없음 2026-10-28]
  '염의 가호'의 HP 바도 HP가 가득이 아닌 동안 늘 보인다(관리자 결정 2026-12-27 「공식대로」). 2026-10-23부터 기억에 따라 HP가 바뀐 뒤 2초만
  보이던 예외는 지움 — 공식 마스크에는 타이머가 없다. 시험 `test/render/summon-hpbar.test.js`
- 탄환형 스킬(관리자 제보): `char_bullet_bar` 받침 `#e56d00` α.31 위에 남은 탄환마다 칸. 칸은 코드(UIBulletBar)가 만든다(프리팹에 칸 없음).
  칸의 색은 머티리얼 `ui_battle_ally_bullet_bar`의 `_BulletColor` `#ebaa2d` — 셰이더 `Torappu/UI/BulletBar`는 그 색을 그대로 내고(알파 = 칸
  가장자리 부드럽게 × `_BulletColor` α × 정점 α, 정점 색 RGB는 칸 수·간격 값을 나를 뿐), `fill` Image는 흰색 불투명 — 공식 클라에서 확인 2026-11-01
  (그 전엔 캡처로 잰 `#ffa800`, G 168만 맞았다).
  칸 나누기는 셰이더의 식(2026-12-27, 공식 클라에서 확인 — `UIBulletBar.ShowBulletCount`, `hud-bars.js bulletCells`): 간격 몫 g = (최대/5 + 1) × 프리팹 `_gapFactor`
  (아군 0.06, 적 0.04, 사냥꾼 0.09; 한 발이거나 40발부터 0), 한 칸의 주기 = 길이 / (최대 − g), 그중 g만큼 빔 — 마지막 칸이 막대 끝에 닿는다(7발: 15.6단위 칸, 2.6 간격;
  전의 캡처로 잰 2단위 간격은 걷어냄). 10~39발은 칸 가장자리가 부드러워(`USE_SMOOTH_COUNT`) 절반 그려지는 자리인 주기의 0.025만큼 안쪽에 그린다. 칸이 1px보다 좁아지면 남은 비율 한 줄.
  탄환 수는 시뮬레이션이 `b.snap.ammo = [[id, 남은, 최대]]`로 넘긴다(`server/sim/local-hud.js`; 시뮬레이션은 브라우저에서 돈다 — `battle/runner.js`).
  - **언제 탄환 칸인가 = 스킬 프리팹의 `_showSpAsBulletMode`** (upstream 0.2.4 이식 2차, 관리자 결정 2026-10-11 「공식대로」): 공식 클라
    `Character.get_hudPluginMask`가 HUD 줄을 고른다 — 스킬이 효과 중(`BasicSkill.isAffecting`)이면 플래그
    (`BasicSkill._showSpAsBulletMode`, `get_showSpAsBulletMode`)가 켜졌을 때 `BULLET`(16, `char_bullet_bar`), 아니면 `SP_CAST`(8,
    남은 시간·탄환 비율 막대), 효과 중이 아니면 `SP`(4)·영창 `CHANT`(32). 탄환 칸(`UIHudCharBulletBar.UpdatePlugin`)은 스킬이 탄환형
    (`CastSkillWithLimitTimes`)이면 남은 탄환 / 전체, **아니면 유닛의 SP / 최대 SP**(`UIBulletBar.ShowBulletCount(maxSp, sp)`)를 한 칸씩.
    플래그는 클라에서 뽑아 추적 파일로: `tools/local-extract/skill_hud.py`(EN 클라 먼저, EN에 없는 선발 오퍼레이터는 CN 클라 `--client` 두 번) →
    `tools/assets/local-skill-hud.json`(풀 스킬 305개 전부 읽힘, 켜진 것 21개) → `tools/build-data.mjs`가 스킬 기록에 `bulletMode` 0/1 →
    `local-hud.js bulletView`. 패시브 스킬은 배치된 동안 늘 효과 중(PASSIVE·ON_DEPLOY, 지속 무한).
  - 그래서 **琳琅诗怀雅(스와이어 디 엘리건트 위트) 금화 = 탄환 칸**: 금화는 그녀의 SP(버프 템플릿 `swire2_tr` `ModifySp` `swire2_add_coin`, `swire2_t_1`
    `ON_SKILL_CAST_SUCCEED` `ClearCharacterSp`), 세 스킬 모두 플래그 켜짐. 칸 수 = 고른 스킬의 블랙보드 `sp`(「携带此技能时金币上限为N」; 표 spCost는 0),
    찬 칸 = 지금 금화(키트 `mem.coins`, 첫 금화 전 0). S1·S2(패시브)는 배치된 내내, S3(千金一掷)는 켜져 있는 동안만 탄환 칸이고 충전 중에는 보통 SP 막대
    (0/5). 칸 수는 표의 스킬 레벨을 따른다: 우리 기물은 스킬 레벨 4(S1 2·S2 3·S3 10)와 7(2·4·10)을 쓰고, 표 마지막 레벨 10은 3·5·10. 1차 이식의 금색
    숫자 줄(`CoinPurse`, `[ASSUMED]`)은 걷어냄(`docs/rules/render.md` 「upstream 0.2.4 이식 — 렌더」).
  - 탄환형인데 플래그가 꺼진 스킬은 탄환 칸이 아니라 남은 비율 막대(`#ffa800`, 스냅숏 SP 그대로): 新约能天使(엑시아 더 뉴 커버넌트) S2 开火成瘾症·S3
    使命必达！, 予愿安洁莉娜(안젤리나 더 멜로우 위시) S3. 전에는 칸으로 그렸다. 플래그를 못 읽은 스킬(`bulletMode` 없음)은 예전처럼 탄환형이면 칸.
  - 칸 그리기(`UIBulletBar.ShowBulletCount`): 40발부터(`IGNORE_GAP_COUNT`) 간격 없음 → 남은 비율 한 줄(`hud-bars.js BULLET_NO_GAP`; 우리 풀에서는
    信仰搅拌机(산크타 믹사파라토) S2 八臂电锯侠 42·45발 — 30발인 S3는 칸).
  - 테스트 `test/render/sp-bullets.test.js`. 스와이어 디 엘리건트 위트의 금화 칸(2/2)·S3 충전 중 SP 막대 → 켜진 뒤 10칸은 Windows Chrome 실제 화면으로 확인(2026-10-11).
    **[실제 판 이상 없음 2026-10-28]** 엑시아 더 뉴 커버넌트 S2·S3 비율 막대(코드 근거만 — 공식 화면을 볼 기회가 있을 때).
- **사냥꾼의 탄 막대**(2026-12-27, 공식 클라에서 확인 — `HunterBulletBarPluginTalent`·`UIFollowHunterBulletSlider`, 프리팹 `hunter_bullet_bar_plugin`; 관리자 결정
  2026-11-17 「공식 플러그인·스크린샷대로」): 스노우헌터의 남은 탄을 유닛 오른쪽의 세로 막대로 보인다. `hud_unit` 중심에서 오른쪽 52.9·아래 6.7단위에 받침 `sprite_hunter_bullet`
  22.1×52.38, 그 안 14.73×45.02에 남은 탄이 아래부터 흰 α.6 칸(위 칸 나누기 식). 공식 1920×1080 화면(2/6발)과 받침·칸 자리가 2px 안(그 화면의 UI 배율 0.965와 유닛 높이 차이).
  - 언제: 등장 상태(BORN)가 끝난 뒤부터, 탄약 스킬이 도는 동안은 빼고(`get_needDisplay`). 나타남·사라짐 모두 0.2초 — 프리팹의 사라짐 1초(`_fadeOutTime`)는 클라가 고르지 않는다(막대가 보일지가
    아니라 재능이 있는지를 봄). 탄 늘기 0.7초(`_targetAddTime`)도 다음 프레임에 끝내져 보이지 않는다: 탄 수는 바로 바뀐다.
  - 길: `local-hud.js hunterRounds` → `b.snap.hunt = [[id, 남은, 최대]]` → `interp.js` → `units.js` → `hud-bars.js HunterBar`. 그림은 `extract.py --only ui/battlecommon`, 없으면 어두운 받침.
  - 가득 찰 때: 막대가 보이던 중에 마지막 탄이 들어 최대가 되면(`UpdateCharacter` — 탄마다가 아니고, 가득 찬 채 나타날 때도 아님) `_effectKey` `common_hunter_bullet_01`(별빛·불티·섬광, 길어야 1초)을 한 번 튼다.
    자리는 플러그인의 `root`, `hud_unit` 중심에서 오른쪽 56.5단위: `BattleController.CreateEffectOn`이 이펙트를 그 밑에 붙이고 `Misc.Reset`으로 자리·크기를 되돌리므로 프리팹 루트의 (−3.1, −6.8)은 쓰이지
    않는다(공식 클라에서 확인). 크기는 UI 카메라의 월드 단위(1080 화면에서 1 = 100 px): 입자계 셋이 모두 Local 크기 방식이라 캔버스의 배율을 안 받는다. 막대가 사라지면 같이 안 보인다(`root`가 꺼짐).
    그리는 길: `HunterBar.update`가 참을 돌려줌 → `ctx.hudFx` → `fxgame.js playHud`(`fx.md` 「HUD 위의 이펙트」). 프리팹은 스노우헌터 번들에 추출(`fx_extract.py --bundle snhunt --pack battle/prefabs/effects/common.ab`), 없거나 품질 낮음이면 안 나온다.
  - 테스트 `test/render/hunter-bar.test.js`.
- **과부하 스킬**(관리자 요청 2026-11-01 「과부하 모드에 들어가면 SP 바가 붉은색 — 공식 클라대로」): 스킬 프리팹의 `_isOverloadSkill`
  (`CastSkillWithLimitTimes`·`CastSkillWithSuspendable`의 `get_isOverloadSkill`)이 켜진 스킬은 진행이 과부하 비율(`BasicSkill.get_overloadRatio`
  0.5)에 닿으면 HUD 줄이 바뀐다 — 공식 클라에서 확인. 우리 풀에서는 혼(포트리스) S2·S3, 락락(메카 캐스터) S2, 위셔델 S2, 탈룰라 S3(`char_4247_oxi`, CN
  클라) 다섯. 남은 진행도 r(지속형 = 남은 시간 / 지속, 탄환형 = 남은 탄 / 전체; 스냅숏 SP 비율과 같다)로:
  - 과부하 전(r > ½): 스킬 막대(`UIHudCharSpCastSlider`, `#ffa800` α.7)가 앞 절반의 남은 몫 clamp01((r − ½) / ½)만, 그 뒤 빈 자리를
    `char_sp_overload_tint_cast_slider`(`UIHudCharOverloadSpTintSlider`, 값 1 − 그 몫, 방향 RightToLeft)가 `#bd5a00` α.4로 오른쪽부터 채운다.
  - 과부하(r ≤ ½, `isOverloaded`): `char_overload_sp_cast_slider`(`UIHudCharOverloadSpCastSlider`, `get_remainingOverloadProgress` = r / ½)가
    `#d04500` 불투명으로 줄어든다. 틴트는 사라진다.
  - 탄환 칸 스킬(혼 S2, `_showSpAsBulletMode` 켜짐): 과부하 전엔 탄환 칸이 (1 − ½)·최대 칸 중 max(0, 남은 − ½·최대)만(`UIHudCharBulletBar.UpdatePlugin`,
    과부하면 숨김), 과부하면 `char_overload_bullet_bar`(`UIHudCharOverloadBulletBar`)가 ½·최대 칸 중 남은 탄을 받침 `#4b4b4b` α.31 위
    `ui_battle_ally_overload_bullet_bar` 머티리얼 `_BulletColor` `#d04500`로(남은 탄 0이면 안 보임).
  - 길: 클라 플래그 → `tools/local-extract/skill_hud.py`(EN, 탈룰라는 CN `--client`) → `tools/assets/local-skill-hud.json` `overload` →
    `tools/build-data.mjs`가 스킬 기록에 `overload: 1` → 시뮬레이션이 켜진 동안 `b.snap.ovl = [[id]]`(`local-hud.js overloadMark`) →
    `hud-bars.js` `AllyBars`(`OVERLOAD_RATIO`)가 비율로 나눠 그린다. 시뮬레이션의 과부하 효과도 다섯 키트 모두 절반에서 시작한다(락락 S2 40초 중 20초,
    `test/render/overload-bar.test.js`). 그리기 호출은 그대로(바 20개 1회, `bench/draw` 장면 `overload`).
  - 혼 S2(탄환형, 스킬 프리팹 `BurstCastSkill`)의 과부하 시점 — 공식 클라에서 확인 2026-11-01: 남은 진행도 = (최대 탄 + 추가 탄 − 쏜 탄) ÷ (최대 탄 +
    추가 탄)(`CastSkillWithLimitTimes.get_remainingProgress` → 주 공격의 `AbilityEventCounter.GetProgress`; 탄은 `_countEvent` 4 `ON_SPELL_ON`,
    사격 순간에 셈), 과부하 판정은 스킬 틱마다(`BasicSkill.OnTick`) 한 번 켜지면 끝까지(`horn_s_2[overload_mark]`는 `ON_CAST_END`까지). 추가 마법 피해는
    S2 원거리 공격(`RangedAttackWithConditionalActions`)의 조건부 동작으로, 주인이 `[overload_mark]`를 가졌는지를 포탄이 생길 때
    (`Projectile.ActionController.Init` → `GetProjectileActions`) 정한다. 그래서 10발이면 6~10발째, 시작 때 탄이 늘면(라테라노 맹약) 그 발동의 전체 탄
    기준, 과부하 중 재장전(장비 `chess_item_4_08_e` 등. 혼에게 탄을 주는 다른 출처는 라테라노 오퍼레이터 몫이라 닿지 않음)으로 남은 탄이 절반을 넘어도 과부하는 그대로.
    그때 HUD도 공식처럼 과부하 탄환 칸을 유지한다: `UIBulletBar.ShowBulletCount`는 칸 수보다 많은 값을 무시하므로 마지막 그림이 남고(칸이 0이 되는 것이 아니다), 다시 절반 아래로 내려오면 그 수를 그린다(`b.snap.ovl` 둘째 칸, 공식 클라에서 확인 2026-11-06). 키트: `chess_char_5_08-horn.js` `ammoUsed`에서 켬
    (`test/content/kits_alt_t5.test.js` 「号角 S2 过载 counts」). 프리팹의 `_burstOnOverload`는 수동 종료 `Full Burst`를 과부하 중에만 허용 — 자동 전투엔 없음.
  - [화면 미확인] 실제 판에서 위 다섯의 바를 아직 못 봤다(그림 비교만).
- 배리어(屏障·护盾, 관리자 요청 2026-10-10 「배리어도 HP 바처럼」): 공식 클라 `UIHudCharHpSlider.UpdatePlugin`이 유닛의 `shieldUIController.shieldToShow`(s)를
  읽어 HP 바를 (HP + s) / (최대 HP + s)로 채우고, 채운 부분 중 끝쪽 s / (HP + s)(`UIHpFillImage.splitValue`)를 바 머티리얼 `ui_battle_ally_hp_bar`(셰이더
  `Torappu/UI/Hp`, 클라 셰이더: uv.x > 1.003 − split이면 `_Color2`)의 `#bcdbdf` 불투명으로 그린다 — 따로 막대가 있는 게 아니라 HP 바가 배리어만큼 늘어난다. 아군만
  (적 HP 바에는 이 호출·머티리얼이 없다). 시뮬레이션이 `b.snap.shield = [[id, 남은 배리어]]`(버프 `shield` 합, `local-hud.js`)를 넘기고
  `hud-bars.js shieldedBar`가 같은 계산. 예: 烛煌(블레이즈 디 이그나이팅 스파크, 프라이멀 캐스터) 绝处重燃 쓰러짐 중 배리어 6000. 횟수형 배리어(`shieldHits`)는
  양이 없어 안 그린다(아래 「횟수형 护盾」).
  성능(관리자 요청 점검): 유닛 48개 전투에서 `ammoList` 0.5µs/스냅샷 = 스냅샷 전체(22.5µs)의 2.2 %, 칸은 `Texture.WHITE` 스프라이트라 배치가 늘지 않는다.
- **적의 보호막은 HP 막대에 안 보인다**(2026-12-27, 사용자 제보 — '툼스톤'; 공식 클라에서 확인): `UIHudEnemyHpSlider.UpdatePlugin`은 `hpToShow` / `maxHp`와 색만 넣고, 배리어 몫을 넣는
  것(`UIFollowHpSlider.SetSplitValue`)은 아군 바 둘뿐이다. 적의 보호막은 그 버프의 몸 이펙트로 보인다(`docs/rules/fx.md` 「적 상태의 버프 이펙트」 — '툼스톤'·알리스테어·'즈자이' 등). 그래서 HP 바 위
  흰 띠(`shieldBar`)를 모두 지움. 적 기록으로 만든 아군('염의 가호', 걷는 아군)도 클래스가 `Enemy`라 같은 바이고 배리어 몫이 없다(`local-hud.js`가 `shield`를 안 실음).
  재발 방지: `test/sim/leader-barrier-layers.test.js`, `test/render/barrier-bar.test.js`.
- 상태 아이콘 줄은 머리 위 그대로(상태 표시 단계에서 바꿈).
- 횟수형 护盾(1회 피해를 통째로 막는 층, `shieldHits`; 2026-10-11 사용자 제보 「켈시 에스페란타 실드가 HP 바 위 가는 흰 줄 — 인게임과 다름」): 클라 버프 템플릿의
  `BlockDamage`가 `_showShieldUI` false — 아르케토 `archet_t_2`(EN), 켈시 에스페란타 `kalts2_t_2[shield]`(CN `buff_template_holder`), 머드락 `mudrok_t_1[shield_a/b/c]`,
  니어 더 래디언트 나이트 `nearl2_s_2[shield]` 모두 — 라 HP 바에는 아무것도 안 붙는다. 그래서 아군 공식 바의 띠를 뺐다(`units.js`). 보이는 것은 버프 자체 이펙트와
  막을 때의 이펙트뿐(`docs/rules/fx.md` 「횟수형 护盾 이펙트」).
- 원소 줄은 ③ 전까지 바 받침 아래로만 옮김.

**기물 레벨**: 전투 중에는 없다(캡처 5·6·8 — 관리자 확인 「전투중에는 안나와」). 정비 중은 `shop_hud`의 `chess_level_icon`
(`autochess_level_N`, rect 42 / 텍스처 37.85, 루트 배율 1.25, 발에서 (-45.5, +128)단위). 그 그림은 38px라 1.25배로 키우면 흐렸다(관리자 제보) →
같은 디자인의 상점 카드 칩 `img_chess_level_N`(45px; 숫자가 어두운 안쪽의 0.53 × 0.70 — 두 그림 같고 캡처 4는 0.51 × 0.69)을 쓰고, 안쪽 39px를 공식
30 × 1.25 = 37.5단위에 맞춘다(캡처 4 안쪽 39px = 37.4단위). 웹 manifest `shopCard/` → 로컬 `ui/battle` → `autochess_level_N` → 없으면 원래 그린 칩(PR 가능 유지).
칩 위치·크기는 관리자가 직접 확인하기로 함(2026-10-07 「일단 지금 그대로」).
2026-10-08: 모델이 클라이언트 크기(0.864배, 「유닛 모델 크기」)로 작아진 뒤 관리자 제보 → 발에서 칩까지 높이를
같은 비율로: (24.5 + 128) × 0.864 − 24.5 = 107.3단위(`PREP_CHIP.y`). 프리팹 128과 다르다 [관리자 결정].
같은 날 관리자 비교 캡처(望, 우리 ↔ 공식 영상; 관리자 제보: 칩이 조금 낮다):
칩 크기(화면 고정)를 단위로 재면 칩 중심 → 눈 높이가 공식 53.7 / 우리 45.8단위 → `PREP_CHIP.y` 115. 모델 크기(얼굴 폭 44 / 45단위)·칩 x 오프셋은 같다.
수정 전·후·공식을 나란히 비교. [추정: 공식 프레임은 공격 동작 중이라 머리 위치 ±2px].
2026-10-23: 오퍼레이터·소환물의 `hud_unit`이 유닛 점으로 내려가(24.5단위) 칩도 같이 내려간다 — 모델도 프리팹 위치값만큼(공식 카메라 약 26단위)
내려갔으므로 칩 → 눈 거리는 거의 그대로(약 +1.5단위)라 `PREP_CHIP.y` 115는 두었다. [화면 미확인: 정비 중 칩·장비 바]
2026-11-16: 정비 구역·보드에 놓인 **장비**도 같은 칩을 단다(관리자 공식 스크린샷 2026-11-14, 두 시즌 공통). 공식 클라에서 확인: 정비 중
`AutoChessUIPlugin._SetDummyHud`가 타일·정비 구역에 있는 기물의 더미마다 같은 `shop_hud`를 `DEFAULT_SHOPSTATE_BATTLE`(레벨 칩 켬)과
`GetChessItemLevel`(기물의 `itemLevel`, 장비도)로 채우고, 더미의 변환점에 붙인다(`_SetHandDummy`·`_SetBattleFieldDummy`; 장비 알약만 오퍼레이터일 때). 그래서
그림·크기·자리는 오퍼레이터 칩과 같다 — 장비 점에서 `PREP_CHIP`만큼(`render/units.js ItemView` `chip`, 단계는 `items.json` `tier` = 상점 `itemLevel`),
공식 그림이 없으면 그린 칩을 같은 자리에. 장착된 장비는 자기 더미가 없어(정비 구역에도 타일에도 없음) 칩이 없다. 정예(금색) 장비도 칩은 단계 그림 그대로.
[화면 미확인: 장비 칩 — 장비 모델 위 높이] 재발 방지: `test/render/unitview.test.js` 「hand items wear the operators' prep chip」

**장비 바 (정비 중)**: 관리자 제보(캡처). `shop_hud`의 `equip_bg`(74×30, shop_hud 안 (13, 29.4) —
칩 오른쪽, × 1.25)와 칸 `equip_0`/`equip_1`(23×6, ±12.8 / 13): 아이템마다 흰 알약(`equip_normal_icon`), [추정] 금색 아이템이면 빛나는 금색 알약(`equip_gold_icon` 31×14,
제 크기). 높이는 티어 칩과 같은 줄 — 프리팹에서 막대(29.4)와 칩 `chess_level_icon`(28.2)이 한 줄이고, 칩은 위 「기물 레벨」대로 프리팹 128에서 115로
내려와 있으므로 막대도 칩 높이 + 1.2 × 1.25 = 116.5단위(`render/hud-bars.js PREP_EQUIP.y`; 처음 프리팹 높이 129.5에 두어 칩보다 14.5단위 떠 보였음,
2026-11-16 관리자가 준 공식 영상 캡처에서 흰 알약 막대가 「V」 칩 바로 오른쪽에 같은 높이 — 소환물 묶음 개수 판과 같은 원인).
재발 방지: `test/local-patch-hud.test.js` 「the equip bar fills one slot per item」 이 바가 그려지면 예전 아이템 아이콘(item pips)은 숨긴다(캡처에 아이콘 없음). 그림은 로컬 추출(`extract.py --only ui/battlecommon`)만 있어서
없는 서버는 예전 아이콘 그대로. 금색 여부는 `render/app.js`의 `setItems` 옆 `setEquip` 한 줄씩(2곳)이 넘긴다. 장비 바 그림은 git 밖 로컬 소재(`public/assets/local/ui/battlecommon`)다.
공식은 오퍼레이터 기물이 장비 칸 0·1 중 하나라도 장비를 가졌을 때만 알약을 켠다(공식 클라에서 확인: `AutoChessDummyHud` `displayEquipPart` = 기물이 오퍼레이터, 칸 아이콘 둘).
장비 칸이 둘보다 많은 기물(규정 레이지 아이언하이드 `chess_char_5_22`: 일반 4·정예 6, 기록의 `equipSlots`)은 머리 위 알약을 **아예 그리지 않는다**(예전 아이템 아이콘도 없음) —
CN 플레이 제보, 관리자 결정 2026-11-14(2026-11-12의 「칸 둘마다 알약을 위로 쌓기」를 대신함; 칸 수로 끄는 조건은 CN 전용이라 EN 클라에서 읽지 못함).
`EquipBar`의 여러 알약 그리기는 남아 있으나 필드에서는 쓰지 않는다. 끌기 팝업·교체 창·상세 카드의 칸 수는 그대로.
상세 카드의 장비 절도 그 칸 수로 「EQUIP n/칸 수」·「최대 n개」, WebGL 없는 대체 필드는 장비 점을 모두 그린다.

**재배치 카운트다운 (쓰러진 오퍼레이터)** (2026-10-31, 관리자 요청 「공식처럼 똑같이」): 같은 프리팹의 `battle_state`(공식 클라 `AutoChessDummyHud._UpdateBattleState`).
- 카드를 아직 쓸 수 없는 동안(재배치 시간이 도는 중): `countdown_bg`(`countdown_background` 85×85 × 0.7, (0, 105), 루트 × 1.25 → 지름 74.4단위,
  `hud_unit` 위 131.25단위 — 빨간 원판에 시계 그림) 위에 `countdown_fill`(흰 고리 47×47)을 Image Filled **Radial360·위에서 시작·시계 방향**으로,
  채움 = 1 − 카드의 `respawnProgress` — 남은 시간만큼 고리가 남고 시계 방향 끝에서 위쪽으로 줄어든다. **숫자는 없다**(프리팹에 글자 칸 없음).
- 시간이 끝났지만 카드가 `readyToSpawn`이 아닐 때(DP 부족 — `BattleController.IsCostEnough` —, 또는 배치 수 상한) `cost_lack`(같은 원판에 코스트 그림)만.
  `readyToSpawn`이면 아무것도 안 그린다. 이 판정에 칸 검사는 없어서, 누운 칸이 막혀 기다리는 경우(우리 `DOWN_STATE.WAIT_TILE`)에도 아무것도 안 나온다.
- 구현: `hud-bars.js RespawnHud`(채움은 원소 고리와 같은 `RadialFill` 부채꼴 메시 — 스텐실 마스크 없이 스프라이트와 한 번에 그려짐: 12개 떠 있을 때 그리기 호출 36 → 1), `units.js _updateDownRing`. 그림은 로컬 추출(`extract.py --only ui/battlecommon`)이고,
  없으면 예전에 그리던 링(민트 호 + 남은 초, 「DP」/「!」)을 그대로 쓴다. 단독 그림 캡처(Windows Chrome)로 채움 방향·모양 확인, 디버그 아레나 확인 2026-10-31(관리자: 「공식이랑 거의 비슷」).

**② 적 HP** (`EnemyBars`; 맞기 전 숨김, 보스도 — 거대 보스 패널만 늘 보임):
- 언제 보이나(2026-12-16, 공식 클라에서 확인 — `Enemy.get_hudPluginMask`·`get_hideHp`): HUD에 HP 슬라이더를 넣는 조건은 「프리팹 뿌리 `_alwaysHideHp`가 꺼져 있고, HP가 가득이 아니거나 `_alwaysShowHp`가 켜짐」. 두 시즌 적 프리팹 341개(EN, 없으면 CN) 중 `_alwaysShowHp`는 성당 검사(`enemy_10087_hlchgr`)와 규정의 寻路者 셋(`enemy_1213_mtrsnp`·`enemy_1216_cansld`·`enemy_1219_mtrbty`, 넷 다 탄환 SP `_showSpAsBulletMode`)만 켜지고 `_alwaysHideHp`는 하나도 없다(모드가 정의한 값도 없음). `attack_timing.py enemy_bars` → 적 행 `showHp`·`hideHp` → `build-data.mjs enemyBarsOf` → `enemies.json` `showHp`·`hideHp: true` → `render/units.js` `fullHpBar`·`noHp`. 전에는 넷도 맞기 전에 바가 없었다. 재발 방지: 원인 제거 — 추출이 읽음; `test/render/enemy-hud-point.test.js`. [화면 미확인]
- 보스도 같은 조건(2026-12-27, 공식 클라에서 확인): `Enemy.get_hudPluginMask`에 보스 갈래가 없고, `hud_plugin_holder`에서 보스 바
  `enemy_boss_hp_slider`의 마스크도 일반 바와 같은 HP 비트다. 이 모드 보스 프리팹은 모두 `_alwaysShowHp` 0이라 맞기 전에는 바가 없다(전에는 늘 그림).
  HP 비트를 따로 켜는 `m_showSpUIFlag`는 버프 노드 `ModifyEnemySpUIFlag`만 켜고, 그것을 쓰는 템플릿 셋(`enemy_dhnzzh_passive_mark`·`enemy_xdagt_t[undead]`·
  `xb2animal_show_sp`)의 적은 이 모드에 없다. 거대 보스는 마스크 0이고 패널이 따로라 늘 보인다. 보스 바를 쓰는 적은 `levelType` BOSS 전부다
  (`UIUnitHUD.Attach` → `Enemy.get_isBoss`) — 일반 라운드에 나오는 W·쇄골 등도(전에는 리더 적만). 재발 방지: `test/render/enemy-hud-point.test.js`
- 일반·정예: `enemy_hp_slider` 105×7 `#ea4800` α.7(색은 프리팹이 아니라 붙을 때 코드가 정함 — `ColorRes.COLOR_FOR_ENEMY_HP`, 2026-12-27), 흰 α.7 잔상, `sprite_bg` 받침 8 × 8.55 크게(`enemy_slider_background`; 위 그림자 설명), `hud_unit` 아래 55.3(캡처 ≈110px).
- 보스(거대 패널이 아닌 보스 — 铳·卢西恩 등): `enemy_boss_hp_slider` 130×9 `#ea2727` α.8(`ColorRes.COLOR_FOR_ENEMY_BOSS_HP`, 2026-12-27 — 전의 α.85는 프리팹 값), `hud_unit` 아래 43, `sprite_bg` 받침 10×8 크게
  (처음엔 딱딱한 사각형이라 테두리로 보였다 — 관리자 캡처 14로 그림자 받침임을 확인); 문양 `sprite_enemy_boss_hud_small`(57×65, 바 중심 7 아래)이 바 뒤에;
  SP(`enemy_boss_sp_slider` 130×6 `#ebc9ff` α.7, 받침 10×7 크게)는 HP 바로 아래 [추정 위치] — SP 있는 보스만.
- 거대 보스(관리자 제보): 보스 프리팹에 `_bossHudScale`이 있는 적(`EnemyGiantBoss`)은 `battle/[pack]common.ab`의
  `panel_enemy_boss_info`를 쓴다 — HP 798×10 × x 배율(胄·管·阿利斯泰尔·萨米的意志 0.35, 昆图斯 0.765; 관 캡처 ≈281 × 9.3단위 ✓) `#ff2b2b` α.8,
  흰 α.7 잔상, 검정 α.39 딱딱한 받침(800×12 — 캡처 14의 SP 바 둘레 검은 테가 이것)과 흰 α.39 테(`sprite_enemy_boss_hp_bg` 9-slice 816×28: 회색 가운데 위아래에
  어두운 선; 테두리도 가로 배율로 눌림), SP(`default_sp_slider` 798×8 `#cab2d4` α.8, 받침 800×12, 테 816×24)는 HP 중심 15 아래, 문양은 `avatar_small` = `sprite_enemy_boss_hud_large` 59×67 × 1.5(가로로 안 눌림, HP 중심 11.6 아래 — 2026-12-27, 프리팹 값; 전의 16.3·폭 39는 캡처에서 그림의 진한 부분만 잰 값),
  맞을 때 빛(`hit_effect` = `sprite_bar_glow` 9-slice 818×31 `#ff0000` α.784 — 관리자 결정; 길이는 아래 「거대 보스 패널의 움직임」). 자리는 아래 「거대 보스 패널의 자리」. 값은 enemies.json `giantBoss`(프리팹 뿌리가 `EnemyGiantBoss`인 적 전부를 `enemy_bindings.py`가 읽음, 2026-11-20 — 그전 손 표 `GIANT_BOSS`에는 규정의 기계·고치가 빠져 있었다; sim.md 「거대 보스」).
- **거대 보스 패널의 자리**(2026-12-27, 공식 클라에서 확인 — `UIEnemyGiantBossInfoPanel.Attach`·`_DoAttach`, `UIFollower`, 프리팹 `panel_enemy_boss_info`): 패널의 위 가운데(피벗 (0.5, 1), 높이 200)가
  보스의 유닛 점(`uiPoint` — 프리팹에서 비어 자기 transform)을 따라가고, 거기에 `_bossHudOffset`을 **UI 카메라의 월드 단위**로 더한다(`ui_camera` 직교 크기 5.4 → 화면 높이 = 10.8, 곧 1 = 1080 높이에서 100단위.
  타일이 아니다). 패널 안에서 HP 바는 가운데 위 15라 유닛 점 **아래 85**, SP는 아래 100, 원소 링(`ep_slider`, ×1.8)은 아래 135단위. '사미의 의지' 위 1.4(HP 바가 점 위 55단위), 쿠인투스 위 1.02, 관 II 오른쪽 1.4.
  `_lockHudPosition`이 켜진 보스만 화면에 고정되는데 이 모드에는 없다. 전에는 HP 바 중심을 발에 두고 타일 단위로 옮겼다. 공식 CN 규정 보스전 화면(1920×1080)의 바는 왼쪽 끝 1585.8·중심 y 522.5 px, 이 규칙(그 화면의
  UI 배율 0.965)으로는 1585.3·524 px. 그 화면의 보스 몸은 이펙트에 가려 못 알아봤고, 위 1.4·폭 0.35가 맞는 보스가 '사미의 의지'뿐이라 그 보스로 봤다 [추정·화면]. 구현 `hud-bars.js uiWorldPx`·`GIANT_BAR`·`GIANT_EP`,
  재발 방지: `test/local-patch-hud.test.js`
- **거대 보스 패널의 움직임**(2026-12-27, 공식 클라에서 확인 — `UIEnemyGiantBossInfoPanel._DoAttach`·`_StartTweenAnim`·`_StartPostTweenScaleX`·`_StartHpSliderTweenAnim`·
  `_StartSpSliderTweenAnim`·`_StartExtraTween`·`_InitHitTween`·`_UpdateInternal`; 시간은 게임 시간, 곡선은 DOTween 기본 OutQuad): ① 보스가 나오고 `_hudDelayToAppear` 뒤(쿠인투스·'사미의 의지' 0.5초, 나머지 0 —
  `enemy_bindings.py` → enemies.json `giantBoss.delay`) 받침과 테가 가운데에서 0.5초에 펼쳐지고 문양이 같이 켜짐 → HP가 왼쪽 끝에서 0.7초에 차고 α는 0.4에서 제 값까지 3초, 빛이 한 번(1.5초: 앞 절반에 켜지고 뒤 절반에 꺼짐).
  SP 줄은 처음부터 있고 α 0.4 → 제 값 1.5초. ② 맞을 때마다 빛이 α.85에서 다시 시작해 절반에 .784, 1.5초에 꺼짐(전에는 0.35초). 처음 빛과 겹치면 맞은 빛 [추정·엔진: 두 트윈의 갱신 순서]. ③ SP를 쓰는 스킬을
  시전하는 동안 SP 줄 자리에 시전 막대 `default_sp_cast_slider`(798×8 흰색 α.784, 받침 800×8, 테 α1)가 남은 몫을 보임 = 1 − 능력의 쿨다운 진행(`_timeMode` 1이면 클립 길이 — 관·알리스테어,
  0이면 공격 간격 — 기계). 스냅숏 `b.snap.bsp`의 넷째 값(`local-hud.js spCast`). 구현 `hud-bars.js GIANT_ANIM`, 재발 방지: `test/local-patch-hud.test.js`
- **적의 탄환 칸**(2026-12-27, 공식 클라에서 확인 — 프리팹 `enemy_bullet_bar`·`enemy_slider_background`, `UIHudEnemyBulletBar`; 관리자 결정 2026-12-27 「공식 그림대로」): SP가 탄약인 적(프리팹 `_showSpAsBulletMode` — 성당 검사,
  규정의 패스파인더 스나이퍼·진지 파괴자·전달자)은 HP 바 바로 아래 105×7에 남은 탄마다 칸 하나. 칸은 머티리얼 `ui_battle_enemy_bullet_bar`의 `_BulletColor` `#ebc9ff`(불투명), `_gapFactor` 0.04(위 「칸 나누기」 식)이고,
  아군 같은 색 받침은 없이 HP 바와 같이 쓰는 검은 판 위에 바로 놓인다(판은 두 줄을 다 덮음). 탄이 남은 동안(`get_needToShow`: SP > 0) HP 바 51.8 · 탄환 58.8단위, 다 쓰면 줄이 없어지고 HP 바만 55.3(슬라이더 격자가 보이는 줄을 가운데로 모음).
  탄 수는 시뮬 `content/enemies/helpers.js spAmmo`(`e.lpAmmo`, 키트가 쓰는 바로 그 수)가 스냅숏 SP로 보낸다. 전에는 성당 검사만, 아군 그림(주황 칸과 받침, HP 바 고정)이었다. 구현 `hud-bars.js ENEMY_BAR.bullets`·`EnemyBars.update`.
  재발 방지: `test/local-patch-hud.test.js`, `test/seasons-act3-enemies.test.js`
- **보스 SP 바와 관·현의 공식 SP** (관리자 결정 2026-10-07 「공식과 같은 a안」): 공식은 쿨다운이 아니라 SP다(`enemy_database` spData: 管 INCREASE_WITH_TIME
  0/50 +1/s, 裂管之奏 spCost 50·cooldown 50·initCooldown 40; PRTS 「技力 0/50 自动回复 1.0 SP/s」; 阿利斯泰尔 maxSp 25; 胄·萨米的意志·昆图斯·铳·卢西恩은 spData 없음
  → SP 바 없음). 시뮬레이션 `content/bosses.js skillSp`(공식 클라에서 확인 2026-11-20): 스킬은 쿨다운이 끝나고 **SP ≥ 비용**일 때 발동한다(`EnemySkill.CheckAvailable` —
  켜짐·쿨·횟수·`_ignoreSilence`가 아니면 침묵/기절 아님·스킬 가능·SP 모두), 시전 시작에 비용만큼 소모(`CastToTarget` → `TryReduceSp`). SP는 초당 increment로 오르고
  (`SpController.OnTick`) 멈추는 것은 이상 상태 SP_RECOVER_STOPPED뿐이다 — 기절·失衡은 그것을 걸지 않아 그동안에도 오르고, 그 적의 스킬이 시전 중이면(시전 시작부터
  `_OnCastFinish`까지 `registeredAsModifier`, 적 스킬은 늘 `recoverSpWhenAffecting` 거짓) 멈춘다(`spGain`; 이전: 기절 중 멈춤, 시전 중 오름). 그래서 쿨다운 0인
  SP 스킬(阿利斯泰尔 王权号令, 규정 械 洪流攻势·衰颓与复兴)은 시전이 **끝난 뒤** 비용만큼의 초에 다시 준비된다. 管 첫 발동 40초 → 50초(테스트). 같은 구조의 弦(엘리트,
  spData 0/35, 断弦之奏 25·icd 12)도 같은 규칙(첫 발동 12초 → 25초). 阿利斯泰尔은 키트가 SP를 세고(같은 `spGain`) 값을 노출. 공식 SP 값은 주기 타이머로 1씩 오르는 정수이고
  우리 값은 매끈하게 오른다(준비되는 때는 같음). 공식 막대가 그 정수대로 끊어 차는지는 화면으로 안 봤다 [화면 미확인]. 막대는 `b.snap.bsp`(`local-hud.js hudLists` — `ammo`와 한 번에 돈다).
  성능(관리자 요청 점검): SP 틱 0.06µs = 전투 한 스텝(88µs)의 0.07 %, `hudLists` = 스냅샷의 2.2 %(이전 `ammoList`와 같음).
  [추정] 凋亡 폭발 「15秒内无法开启技能，每秒损失1点技力」(적 쪽)은 아직 없음.
- 맞을 때 흔들림(원본 `shake`)은 새 바에 적용하지 않는다(공식 없음).

**③ 원소 원형 바** (관리자 제보; `hud-bars.js ElementRing`): 클라이언트 `char_ep_slider`·`enemy_ep_slider`. 그 스크립트
(UIHudUnitEpSlider)의 `_elementDatas`가 시뮬레이션 `ELEMENT_ORDER`(neural, erosion, burn, apoptosis) 순서로 원소별 색·아이콘을 갖는다 —
아군: `#00ffd8` + `sprite_ep_icon` / `#3da1ff` + 물 / `#ff4901` + 불 / `#474747` + 어둠, 적: `#149882` / `#266ad0` / `#e3531a` / `#7c7c7c`(폭발 색 `#1c1c1c`).
- 아군: 전체 ×1.2, `hud_unit` 아래 25.9(= 발 근처; 캡처 8에서 링이 HP 바 29단위 위). 아래부터 ep_hit_spread(76×78, 원소 색 — 맞을 때 퍼짐 [추정 애니]),
  ep_center_color(28 원판, 원소 색), ep_back(54, α.784 어두운 고리+그림자), 뒤 슬라이더(slider_ep_fill 28, 흰 α.3 — HP 바 잔상처럼 늦게 따라옴),
  채움(slider_ep_fill 28, 흰색), 아이콘(14×14). 채움은 Image Filled **Radial360, 시작 위(FillOrigin 2), 시계 방향** — 빈 부분이 12시 왼쪽(캡처 8·10과 같음).
  부채꼴 메시(SimpleMesh, 48칸)로 그린다.
- 적: ×1.2, 26.5 아래, ep_back(51), 원판(slider_ep_color_enemy — 51 rect 안 27px), 어두운 바탕(17), 채움(12, `#d5d5d5`), 아이콘 없음(PRTS 「小尺寸图标」과 같음);
  폭발 때 ep_break_spread(41×42, 폭발 색) + ep_break_hint(33) [추정 애니 0.6초].
- 값은 기존 `elementLeft()`(남은 元素值, 爆发冷却 동안 다시 차오름 — PRTS 「以白条显示剩余的元素值」「元素条显示缓慢恢复至上限」); 爆发 중 원소 색 채움·원판 깜빡임
  (예전 줄의 [ASSUMED])은 공식 링에 없어서 흰 채움 그대로.
- 그림(로컬 추출 14개)이나 SimpleMesh가 없으면 예전 줄(원판 + 흰 막대)을 바 아래에 그린다.
- 그림을 아직 받는 중이면 둘 다 그리지 않는다(2026-11-15, 사용자 제보 「원소 손상을 처음 입힐 때 대체 줄이 잠깐 보였다가 공식 게이지」): 그림은 원소가 처음 생길 때에야 요청돼, 디코딩 전 몇 프레임 동안 예전 줄이 먼저 보였다. `hud-bars.js epRingState`가 받음·받는 중·못 씀(설치 안 됨, 받기 실패, `EP_WAIT_MS` 3초 넘게 받는 중 — 게이지가 사라지지 않게)을 가르고, 줄은 「못 씀」일 때만 그린다. 정비·전투에 들어갈 때 `render/app.js`가 두 편의 그림 14개를 미리 요청한다(`prewarmEpRings`). 재발 방지: `test/local-patch-hud.test.js`(받는 중의 첫 원소 손상에 줄·고리 없음 → 받은 뒤 고리, 실패·시간 초과는 줄).
- 디버그 아레나에서 `battle.dealDamage(…, { type: 'element' })`로 凋亡(아군)·灼燃(적) 확인(25 %, 폭발, 회복 중).

**④ 데미지·회복 숫자** (관리자 결정 2026-10-07: 표시 조건은 제안대로, 모양은 공식 프리팹대로, 「지금 표시 방식도 설정에서 고를 수 있게」):
- 프리팹(`battle/[pack]common.ab`): `damage_text`(UIDamageText) Novecentowide 30 `#ff3a00`, Shadow 검정 α.5 (1, −1), `_randomRange` (10, 5), `_lifeTime` 0.5,
  `_upOffset`/`_downOffset` 30, `_fontSizeScale` 1.5; `heal_text`(UIHealText) `#00ff95` "+n", `_floatOffset` 40; `hud_unit`의 `popup`(중심 위 150)에서 생김.
- 언제(데이터 전수 조사 69,123개 컴포넌트, 비공개 조사 기록): 숫자 표시를 데이터가 강제하는 건 극소수 — 로스터에선 蕾缪안 S3 포탄
  (`lemuen_s3_attack` FixedValueDamage `_forceDisplayDamageNum`)과 적 xi·mdrock·mousek 보호막 흡수(`BlockDamage._showDamageNumber`, **아직 안 함**).
  나머지는 코드: `Modifier.isCritical`, `BattleConsts.MODIFIER_CRIT_THRESHOLD = 1.5`, `UIDamageText.CRITICAL_FONT_SIZE_SCALE = 1.1`(메타데이터 기본값).
  치명타 = PRTS 作战机制 「伤害红字（暴击）」 「单位在造成的伤害不低于预期伤害的1.5倍时，会在造成伤害后弹出红色的数字…官方称呼为Critical」 —
  실제 피해 = 배율·脆弱·피해 배율·穿透까지 넣은 값, 예상 피해는 아래 「예상 피해」. 강제 표시는 PRTS 「强制红字」의 蕾缪安 归乡邀约(瞄准射击时 — 우리 S3 'snipe'·'bombard' 태그).
  보호막: PRTS 「强制红字与蓝字」 — 강제로 빨간 숫자를 띄우는 타격이 屏障/护盾을 못 뚫으면 그 막기 방식이 허용하면 파란 숫자(클라 `block_text` `#3a35d9`, 나머지는
  damage_text와 같음), 거부하면 글자 「BLOCK」 → 막힌 타격에 빨간 숫자는 없다(관리자 기억과 같음). 허용 플래그 = `BlockDamage._showDamageNumber`(115개 중 17개,
  로스터에선 xi·mdrock·mousek 보호막). **구현(관리자 결정 「파란 숫자랑 BLOCK 넣어줘」)**: 시뮬레이션이 강제 표시 타격을 보호막이 전부 막으면(보통 치명타는 2026-12-26부터 아무것도 안 띄움 — 아래 「머리 위 SP·코스트 글자」 막힘)
  'blk' 이벤트 [id, 피해, 1 파란 / 0 BLOCK] — `damage.js absorbShields`(흡수한 버프 키를 `info`로 돌려줌)와 `enemies.js artsBarrier`(법술 장벽, 취소 시);
  허용 키 = `local-hud.js BLOCK_SHOWN`(`ab:xiShield`, `ab:sandDef` 鼠王, `ab:rockPower` 泥岩). 렌더: `num-official.js` 파란 숫자 `#3a35d9`(block_text),
  「BLOCK」은 아래 「머리 위 SP·코스트 글자」의 글자(주황 `#ffa500`), 공식 숫자 방식에서만. 보호막을 뚫은 타격은 남은 값이 예상 피해의 1.5배 이상일 때만 치명타 숫자(흡수 뒤 HP 감소량).
  「卫戍协议：盟约」 전 동시 10개 제한은 안 함(그 뒤 버전은 제한 없음). 회복 `+n`은 데이터에 끄는 플래그가 없어 늘 표시 [추정;
  PRTS·나무위키 언급 없음]. 전투 공식 정리는 관리자 노트.
- **예상 피해** (2026-12-27, 공식 클라에서 확인 — `Modifier.originValue`): 피해를 만든 함수가 정한다.
  - 공격력으로 셈하는 피해(`BattleUtil.CalculateDamageBySource`: 공격과 스킬의 피해, `AdvancedApplyDamage`, `AOEDamage`): 출처의 공격력 × 1을 대상의 방어력·마법 저항으로 깎은 값. 스킬 배율·관통·계산 사건의 공격 배율은 안 든다 → 배율이 1.5배쯤 넘는 스킬 타격은 취약 없이도 빨간 숫자가 뜬다.
  - 쏠 때의 공격력으로 맞는 투사체(`CalculateCachedAtkDamageFromProjectile`, `sim.md` 「공격 배율과 피해 배율」): 그 공격력 그대로, 방어력·마법 저항도 안 본다.
  - 값을 받아 내는 피해(`CalculateDamageByAtk…`: `FixedValueDamage`·`DamageViaAttr`·출처 없는 피해 등): 계산된 피해 자신 → 그 뒤의 배율(취약 등)이 1.5배 이상일 때만.
  - PRTS는 예상 피해를 「공격력 × 배율」로 적지만 클라와 다르다. PRTS가 든 리 S2의 예는 첫째 경우이고, 어느 쪽으로 셈해도 빨간 숫자라 둘을 가르지 못한다. [화면 미확인]
  - 지속 피해와 출처 없는 피해도 똑같이 가른다(`Modifier.get_isCritical`은 종류를 안 본다). 유실은 피해가 아니다.
- 시뮬레이션: `server/sim/damage.js expectedOf`가 예상 피해를, `local-hud.js damageNumberFlag(dmg, 예상, 실제)`가 'dmg' 이벤트 5번째 칸(0 / 1 치명타 / 2 강제)을 정한다. 어느 경우인지는 피해 정보로 가린다: `noCalc`나 출처 없음은 셋째, `expect`가 나머지(`'own'` 셋째, `{ cached }` 둘째, `{ atk }`는 주인의 공격력으로 때리는 소환물의 첫째), 아무것도 없으면 첫째.
  재발 방지: `test/sim/expected-damage.test.js`(세 경우, 그리고 `cached` 투사체를 쏘는 모든 선발 오퍼레이터).
- 렌더: `render/num-official.js` — 피해는 플래그 있을 때만, 회복은 늘. 30단위(화면 고정 hudUnit), 치명타 글자 ×1.1, 흩어짐 ±(10, 5), 0.5초.
  움직임은 공식 클라(DOTween, 2026-10-10 확인): 피해(`UIDamageText.SetTweens`) = 앞 절반(0.25초) OutExpo로 위로 `_upOffset` 30·크기
  1 → `_fontSizeScale` 1.5, 뒤 절반 InExpo로 시작점보다 `_downOffset` 30 아래(두 목표 모두 시작 위치 기준)·크기 1.5 → 0, 투명도 트윈 없음(파란 숫자도
  같은 움직임). 회복(`UIHealText.SetTweens`) = 0.5초 OutCubic로 위로 `_floatOffset` 40, 글자 알파 1 → 0 InExpo, 크기 트윈 없음
  (예전 1.5배 팝은 없음). 피해 쪽은 2026-10-07 사용자 영상 측정(처음 0.87배, 마지막 0.13초에 줄며 떨어짐 — `fx.md` 「데미지 숫자」)과 같은 모양이고
  그때 「최종 크기」로 잰 것이 최고 크기(30 × 1.5)다 — 크기가 예전보다 1.5배. 핫픽스(DefinedFix.lua) 없음. Bitmap 글꼴(Novecento Wide, 이미
  `public/fonts`에 있음).
- 뜨는 높이(관리자 「좀 높아 보임」, 2026-10-10 공식 클라로 확인 — 바꾸지 않음): `UIUnitHUD.Attach`가 `hud_unit`을 `UIFollower.Follow(unit.uiPoint,
  unit.hudOffset)`로 붙이고, `uiPoint` = 유닛 `_uiMountPoint`(프리팹에서 비어 있으면 `Unit.OnAwake`가 유닛 자신의 transform으로 채움 — 아미야·적 예시 모두 비어
  있음; 두 시즌 적 프리팹 341개 중 채워진 것은 스카이브레이크 탄산음료 `enemy_10146_nscola`·스카이베일 토스트기 `enemy_10147_nsbomb`뿐 — 2026-12-16, 아래), `hudOffset` 기본 0, 위치는 전투 카메라 뷰포트 → UI 카메라(`UIFollower._GetTargetPosition`). 숫자는 `_ShowDamageText` → `UIController.ShowModifierText` →
  `ShowNumericText`가 UI 글자 층에 붙이고 `UIPopup.InitPosition`이 `popup`(`hud_unit` 중심 위 150, 크기·배율 1)의 위치 + 흩어짐으로 **한 번** 놓는다.
  → HP 바(중심 아래 54.5)와 숫자(위 150)의 거리 204.5단위는 우리와 같다. `hud_unit` 중심은 오퍼레이터·소환물이 유닛 점(2026-10-23부터, 공식대로),
  적도 2026-10-24부터 유닛 점(모델이 프리팹 자리에 섬 — render.md 「모델 위치값·그림자 — 적 전부」); 모델이 점에 서 있는 장치만 점 위 24.5(`HUD_ANCHOR`,
  바 캡처로 맞춤 — 「① 아군 바」).
  달랐던 것 하나: 우리 숫자는 유닛을 따라 움직였다 — 공식은 생긴 자리에 남는다(2026-10-10 고침).
  `_uiMountPoint`가 몸에 있는 적(2026-12-16, 공식 클라에서 확인 — EN `battle/enm_pfb_29.ab`): 두 적의 점은 `Graphic/FaceSwitcher/Spine/UIPoint`, 스켈레톤
  `root` 뼈를 따르는 BoneFollower(`followZPosition` 켜짐 → z 0)이고 그 뼈는 두 모델의 셋업 자세·모든 클립에서 원점이라, 점은 몸이 그려지는 `Graphic` 원점(몸 기울기
  `spineDY`·`spineDZ` 포함 — render.md 「적 몸의 높이」)이다. `enemy_bindings.py`가 뿌리 `_uiMountPoint`를 점 `ui`로 싣고(`local-enemy-bindings.json`),
  `build-data.mjs enemyUiPoint`가 `enemies.json` `uiPoint` [du, dv](모델 면 위 칸, Graphic 원점부터)를 쓰며(모델 밖 점이나 `root` 아닌 뼈를 따르는 점이면 멈춤),
  `render/units.js`가 `hudPt`(HUD·`num-official.js` 피해 숫자의 점)를 몸 원점 + 그 점으로 둔다. 전에는 바·숫자가 뿌리(곧게 든 높이)에 있었다. 재발 방지: 원인 제거 — 추출이 읽음;
  `test/render/enemy-hud-point.test.js`. [화면 미확인]
- 설정 「伤害数字样式 / 대미지 숫자 방식」: 공식(기본) / 전부 표시(예전 숫자 — 유형별 색·합산·줄 배치), `sp.pref.dmgNumberStyle`(`render/number-style.js`);
  「대미지 숫자 표시」를 켰을 때만 보인다. 2D 대체 화면(`ui/fallbackField.js floatOf`)도 이 설정을 따른다(2026-12-27): 공식이면 치명타·강제 표시만 빨강 `#ff3a00`, 회복은 늘.
- 합치기: 공식 클라는 피해마다 숫자를 따로 띄운다(`UIController.ShowNumericText`가 매번 새 글자를 냄). 0.3초 안의 숫자를 합치는 것(`render/fx/numbers.js` `NUM_MERGE_GAP`)은 「전부 표시」 방식에만 있다.
- **정해진 횟수만큼 맞아야 쓰러지는 적**(频次 — 청동 거울 등)의 치명타에는 깎인 HP 1이 아니라 계산된 피해가 뜬다(2026-12-27, 공식 클라에서 확인): `PropLikeEnemy.DoApplyModifier`가 피해를 1로 바꾸는 것도, 받지 않는 피해 유형을 거르는 것도 `Entity.OnTakeDamage`가 화면에 사건을 보낸 뒤다. 우리는 'dmg' 사건을 HP 1·플래그 없음으로 두고 숫자만 사건 'num' [id, 피해, 1 치명타 / 2 강제]로 따로 보낸다(`damage.js countedNumber`). 보호막이 통째로 막으면 없다. '여음'(`enemy_9023_acdums`)·쓰러진 뒤 잔불·꼭두각시로 바뀌는 적(`enemy_1288_duskls`, `enemy_9010_acpupp` — 그 모드에서만)도 같은 클래스다(프리팹 확인). '갑주를 꿰뚫는 탄환'(`enemy_9016_acstmr`)은 아니다: 버프 `enemy_acstmr[check]`가 타격을 취소하고 고정 피해 1을 대신 줘 「0」이 뜬다(`mem.hitReplaced`). 전에는 이 적들에게 숫자가 없었다. 재발 방지: `test/sim/head-text.test.js`.
- 숫자를 정하는 순간(공식 클라에서 확인, 2026-12-27): `UIUnitHUD`는 `Entity.OnTakeDamage` 끝의 사건에서 그때의 값을 읽는다. 무적의 취소(이유 `UNHURTABLE`)는 그 앞이라 값이 0으로 뜨고, 타격의 값과 예상 피해는 무적을 보지 않아 치명타일 때만 뜬다 — PRTS 作战机制의 「무적이면 예상 피해 ×0이라 늘 뜬다」와 다르다. 관리자 결정 2026-12-27로 클라대로 한다. 사건은 위의 'num'이고 `damage.js redNumber` 하나가 보낸다. 재발 방지: `test/sim/head-text.test.js`(손으로 취소하는 콘텐츠의 목록 포함). [화면 미확인]
  - **빨간 「0」**: 무적·수면(`UNHURTABLE`)과 대상의 버프가 `ON_TAKE_DAMAGE`에서 `CancelModifier`로 취소한 타격(이유는 상관없음)이 치명타이거나 강제 표시일 때. 키트의 취소는 `damage.js cancelHit`를 부른다: 변형의 베이스 α(`enemy_mpplai_passive_p0`), 엔텔레키아의 촛불(`entlec_a[damage_etlchi_only]`), 스테인리스의 게(`ironmn_pile3_trait`). '갑주를 꿰뚫는 탄환'(`enemy_acstmr[check]`), 겹침을 잃고 버티는 칼튼(`morphs_ghost_t_1[guard]`), 늑대 하나를 잃고 버티는 늑대 무리(`vigil_wolf_t_1[listener]`)도 0이다. 앞의 셋 같은 취소가 아니라 피해 자체가 없는 공격(탄을 빼앗는 공격, 던져 둔 포탄)은 `cancel`만 세우고 아무것도 안 뜬다.
  - **원래 값**: 리더 한 번 피해 상한(`IGameMode.OnEntityApplyModifier`)은 사건 뒤라, 취소된 타격이 치명타면 들어갔을 피해(30만 이상)가 뜬다. 보통 타격은 아무것도 안 뜬다.
  - 출처의 배율(계산 사건, `ON_OUTPUT_DAMAGE`)은 취소 앞이라 이 값에 들어 있다: 무적·수면 대상에게도 도는 `calc` 처리기로 단다(2026-12-27, 목록과 빠진 다섯은 `sim.md` 「무적·수면 대상에게 간 피해의 계산」). 대상의 `ON_TAKE_DAMAGE` 배율은 안 든다.
- 디버그 아레나·mock: 회복 `+180`만 뜨고 일반 피해는 숫자 없음; 테스트: 蕾缪안 S3 강제 표시, 같은 전투에 脆弱 ×1.6을 걸면 빨간 숫자가 생김.

**머리 위 SP·코스트 글자** (빗나감·막힘 글자도; 관리자 결정 2026-12-26 「공식 글자만」, 공식 클라에서 확인):
- 모양: EN `battle/[pack]common.ab` `message_text`(`UIMessageText`) — Novecentowide 30, Shadow 검정 α.5 (1, −1), `_color` `#ffa500`, `_randomRange` (10, 5), `_lifeTime` 0.5, `_floatOffset` (0, 20). 피해 숫자와 같은 `popup`에서 생겨 그 자리에 남고, 위로 20 OutCubic, 알파 1 → 0 InExpo, 크기 트윈 없음, 배속과 무관. 이 글꼴은 소문자를 대문자 모양으로 그린다.
- SP: `UIUnitHUD._OnAppliedModifier`가 받은 유닛 위에 청록 (0, 1, 1) 「SP n」. 버프 노드 `ModifySp`의 지급이 실제로 SP를 늘렸을 때만이고, n은 늘어난 양이 아니라 지급량이다. 자연·공격·피격 회복은 `SpController`가 바로 더해 글자가 없다. 노드의 `_dontShowSpUI`가 켜진 지급도 없다: 토가와 사키코(`char_4182_oblvns`) S1 피버, 위셔델의 영혼의 잔영(`token_wisdel_skill_end`·`wisdel_s_3_token[add_sp]`), 유물 「얼음 숫돌」(`rogue_3_relic_fight_8`, `double_Initial_sp`), 대상이 없어 취소된 시전이 돌려주는 SP(`CastSkill`이 코드로 숨김).
- 코스트: `ModifyCost`의 `_forceToDisplayNumber`가 켜진 템플릿만 지급한 유닛 위에 주황 「Cost n」. 우리 풀에서는 돌격수의 처치(`kill_to_add_cost`), 이네스(`char_4087_ines`) S1·S2·S3, 비질(`char_427_vigil`) S2의 늑대 무리(글자는 늑대 위). 스킬로 바로 얻는 코스트(`charge_cost` 등)는 꺼져 있어 유닛 위에 아무 표시도 없다.
- 코스트를 내는 쪽: `_forceToDisplayNegativeNumber`가 켜진 행상인의 특성(`strong_tr`·`nothin_tr`·`lmlee_tr`·`swire2_tr`)과 스와이어 디 엘리건트 위트의 부활 재능(`swire2_t_2`)은 빨강 「Cost -n」.
- 막힘: `UIController.ShowModifierText`가 통째로 막힌 이유(3 `BLOCKED`·4 `BLOCKED_WITH_DAMAGE_NUMBER`)에 따라 같은 글자 「block」(`_color` 그대로 주황)이나 파란 숫자를 고른다. 전에는 `#ff9000`에 피해 숫자처럼 커졌다 떨어졌다.
- **보통 치명타가 막히면 글자가 없다**(2026-12-26, 공식 클라에서 확인): `BlockDamage`는 막고 남은 값을 타격에 되쓰고(통째로 막으면 0), 표시는 그 뒤에 `Modifier.isCritical`(남은 값 ≥ 예상 피해 × 1.5)을 묻는다. 그래서 통째로 막힌 타격은 강제 표시(`FORCE_TO_DISPLAY_CRITICAL_NUMBER` — 우리 풀에서는 르무엔(`chess_char_6_01`) S3 포탄)일 때만 「block」·파란 숫자가 뜨고, 보호막이 일부만 깎은 타격은 남은 값으로 치명타를 다시 본다(`damage.js numberLeft`, 피해를 깎는 `takeDamage` 처리기 뒤도 같음). PRTS 「强制红字与蓝字」도 강제 표시 타격의 이야기다. 그 전에는 보호막이 막은 모든 치명타에 띄웠다.
- 키트·적의 막기: 템플릿이 `BlockDamage`인 것은 `damage.js blockHit` 하나로 취소한다 — 호시구마(`hsguma_e_002_t`), 리스캄 S1(`liskam_s_1[b]`, `damage_block_once`), 비비아나(`vvana_t_2[block_melee]`), 적의 횟수 방패(`enemy_lysdb[damage_block_once]`·`enemy_acpupp[aura][interval]`), `actrpc_t_1`. 글자와 별개로 막을 때마다 막기 이펙트·소리(사건 `parry` → `common_buff_parry_01`·`ON_DAMAGE_BLOCK`)가 나고, 호시구마의 우리 줄 그림(`block`)은 뺐다. 메커니스트의 보호막을 깬 타격의 나머지는 `CancelModifier`(이유 `BLOCKED`)라 값이 남아, 그 나머지가 치명타면 「block」이 뜬다(이펙트 없음).
- 라플란드(`char_140_whitew`) S1은 막기가 아니라 회피다: 스킬 글은 「막는다」지만 버프 `whitew_s_1`의 템플릿이 `evade_physical`(`Evade`)이라 「miss」.
- 빗나감: 같은 `ShowModifierText`가 치명타·강제 표시 타격이 빗나가면 맞을 뻔한 유닛 위에 「miss」를 띄운다. 색은 취소 이유에 따른다. 대상이 회피(버프 노드 `Evade`, 이유 `MISS`)하면 글자 원래 색인 주황 `#ffa500`, 공격한 쪽의 명중률이 깎여 빗나가면(`AbstractBasicAttack.OnCastStart`가 굴린 `damageMissFlag`, 이유 `HIT_FAILED`) 노랑 (1, .92, .016)이다. 취소는 먼저 걸린 이유 하나만 남는다. 보통 타격의 회피에는 아무 글자도 그림도 없다: 흰 점과 줄은 뺐다. 플레임테일의 회피 이펙트는 공식 것이라 그대로다.
- 빗나간 타격이 치명타인지는 난수 없이 안다: 공식도 피해를 다 계산한 뒤 취소하므로, `damage.js voided`가 빗나간 타격에 같은 계산(`calculated`)을 해 `lpNum`을 본다. 키트의 회피는 `evadeHit`, 명중률은 `resolveDamage`가 이유를 `dmg.cancelBy`에 적는다. 회피를 듣는 훅 `dodge`(ON_EVADE_DAMAGE)도 `evadeHit`이 낸다: 노드 `Evade`가 취소에 성공하면 늘 `Entity.OnEvadeDamage`를 부른다(공식 클라에서 확인). 명중률로 빗나간 것은 회피가 아니라 안 낸다. 명중률로 빗나간 공격에는 적 자신의 배율까지 넣고 가른다(2026-12-27 — sim.md 「명중률 감소는 한 우선순위에서 굴린다」).
- 코드: `Battle.headText` → 사건 'text' [id, 'sp' | 'cost', n] · [id, 'miss' | 'hitFailed'] → `num-official.js message`. SP는 `skills.js gainSp` 한곳에서 나오고 숨김 지급만 `noText`를 준다. 새 키트의 코스트 지급은 템플릿의 `_forceToDisplayNumber`를 보고 켜져 있으면 `headText`를 부른다. 「대미지 숫자 표시」를 끄면 안 뜨고, 「대미지 숫자 방식」과는 무관하다. 전의 대체 그림(SP의 파란 점, 코스트의 파편과 `+n`)은 뺐다.
- 막힘의 파란 숫자와 「block」은 2026-12-26까지 화면에 한 번도 안 떴다: 이펙트 시스템(`render/fx/system.js`)이 메서드를 손으로 적은 이름 목록으로 설치했고 `blocked`가 목록에 없었다(날아가는 탄의 속도를 바꾸는 `shotSlow`도). 재발 방지: 원인 제거 — 부품 클래스의 메서드를 모두 설치한다.
- [화면 미확인] 공식 화면과 나란히 보지는 않았다.
- 재발 방지: `test/sim/head-text.test.js`, `test/local-patch-hud.test.js`. 키트마다 훅을 내던 것은 원인 제거 — `damage.js evadeHit`이 낸다.

**⑤ 상태 이펙트** (관리자 요청 「冷氣·冻结·战栗·은신·위장 … 그 외 상태도 확인 후 같이」, 방법 1 = 공식 이펙트 그대로; `render/fxstatus.js` → `fxgame.js statusOn/Off`):
공식은 상태를 아이콘 줄이 아니라 이펙트 프리팹으로 보인다(캡처 9·10). 프리팹은 `battle/prefabs/effects/buff.ab`·`common.ab`(`fx_extract.py --bundle buff/common`,
index.json에 두 번들 추가 — 기존 125개 그대로), 전부 루프(`_isLoop` 1), 붙는 곳은 `_spawnLocation`(1 발, 2 몸 HIT, 4 머리, 5 바닥 중앙 — 데이터).
공식 클라에는 상태 → 프리팹 표가 없다(2026-12-28, 공식 클라에서 확인): 상태를 거는 버프가 제 `overrideEffectKey`(`loadFromDB` 버프는 클라 버프 표의 행)로 이펙트를 부른다. 상수 `COMMON_EFFECT_PREFIX`(`common_`)는 상태와 무관하고, 스킨이 바꾸지 않을 이펙트를 거르는 `CharacterSkinHooker.GatherEffectsBlackList`만 읽는다. 아래는 여러 버프가 같이 부르는 이펙트이고, 제 이펙트가 있는 버프는 「버프마다 제 상태 이펙트」:
晕眩 `buff_stun`(머리) · 冻结은 아래 「클라 버프 표의 이펙트」 · 寒冷 `buff_cold`(머리 눈꽃 — 冻结 중에도) · 沉睡 `buff_sleep`(몸) · 沉默 `buff_silence`(머리) ·
恐惧 `common_buff_fear` · 战栗 `common_buff_thrill`(머리 주먹 — 캡처 10; 예전엔 공포 아이콘으로 잘못 연결) · 缴械 `common_disarm_icon` · 减速·虚弱 없음(2026-12-25 — 아래 「약화·감속의 이펙트」) · 噩梦 `common_nightmare_debuff`(발, 2026-12-25) ·
迟缓 `buff_sluggish`(발) · 攻速下降 `buff_attack_speed_reduction_01`(발) · 防御下降 `buff_defdown` · 法抗下降 `buff_magic_resistance_down` ·
脆弱(4종) 없음(관리자 결정 2026-10-31 — 아래 「클라 버프 표의 이펙트」; 클라 버프 `weak[limit]`인 脆弱은 자기 `buff_weak[limit]`(머리) — docs/rules/fx.md 「`weak[limit]`의 이펙트」) · 浮空 `common_levitate_01`(바닥) · 적 隐匿 `common_invisible`(발; 그 ColorModifier대로 모델 회색 .5·α .894 — 예전 45 % 반투명 대신) ·
아군 隐匿도 `common_invisible`(시라쿠사 맹약·위장복의 버프가 부르는 것) · 迷彩 `common_buff_micai_01`(몸, 공용 迷彩 버프들이 부르는 것).
**버프마다 제 상태 이펙트** (2026-12-28, 공식 클라에서 확인 — 버프 템플릿 전부, 오퍼레이터·스킬·모듈·소환물·적 프리팹의 버프(EN·CN)): 전에는 상태 이름만 보고 공용 이펙트를 그리거나 제 이펙트 위에 겹쳐 그렸다. 키트가 상태에 클라 키를 `fxTag`로 달고 `fxstatus.js HINT_FX`가 그린다.
  - 부양: 아이린 S1·S2·S3 `irene_wind_01`, 하루카 S3 `haruka_skill_03_hit_buff`. 기절: 모스티마 S2 `mostma_skill_02_buff`, 유넥티스 S2 `zumama_skill_02_buff_02`(S3 뒤 자기 기절은 공용), 선원·갑판장(`enemy_1160_hvyslr`) `enemy_hvyslr_2_buff`. 수면: 블레미샤인 S2 `blemsh_skill_02_buff_02`, 티티가 재우는 아군은 수면이 아니라 버프 표의 `doze[inf]` → `buff_doze`(적은 `sleep` 그대로).
  - 패스파인더 전달자(`enemy_1219_mtrbty`)의 사격은 무장 해제와 침묵을 한 버프(`disarmed_and_cant_use_skill`)로 걸어 `common_disarm_01` 하나만 나온다. 텍사스 디 오메르토사 S1의 지속 피해 `texas2_s_1[dot]`은 맞은 적에게 `texas2_skill_01_hit_buff`(전에는 이름 규칙이 본인에게 그림).
  - 숨는 스킬: 크루스 더 킨 글린트 S1 `kroos2_skill_01_buff`, 이네스 S2 `ines_skill_02_buff_01`만 나온다(`SKILL_HIDDEN`; 공용 이펙트는 다른 은신·위장이 같이 있을 때만).
  - 모델 색: 모델을 회색(.5, α .894)으로 만드는 ColorModifier는 `common_invisible`과 데겐블레허의 두 번째 모습 `enemy_blkswb_buff_03`에만 있다(`fxstatus.js COLOR_MODIFIER_FX`). 위장, 칸 은신, 이네스 S2, 제 이펙트로 숨는 다른 적(아마추어 경연자·축제 재즈 연주가 `enemy_cnvsld_buff_01`, 패밀리 멸살자 `enemy_sgkill_buff`, 산해중 두목 `enemy_ymkilr_buff_01`, 가상적: 골극 `enemy_acbunn_buff`)은 모델을 그대로 둔다. 45 % 반투명은 이펙트 층이 꺼졌을 때의 대체 표시다. [화면 미확인]
  - 기절·수면 이펙트는 그 상태가 걸렸을 때만 그린다. 시뮬의 STUNNED 표시는 부양과 적의 부활 중에도 켜져, 전에는 그때도 `buff_stun`이 나왔다.
  - 같은 상태를 두 버프가 같이 걸면 둘 다 그리고, 저마다 제 시간이 끝나면 꺼진다(기절한 적을 모스티마 S2가 치면 `buff_stun`과 `mostma_skill_02_buff`). 시뮬의 상태는 여전히 이름당 하나고 판정은 그대로다. 버프는 태그(`fxTag`)와 건 유닛의 종류로 구분하고(`Buff.looks`, `battle/status.js _addLook`), 상태 사건은 그때 걸려 있는 것을 모두 싣는다(`also`). 같은 버프를 다시 걸면 사건이 없다. 세기를 겨루는 상태(감속·취약 …)에서 져서 기다리는 약한 효과는 다시 켜질 때 그린다.
  - 화면이 열릴 때 걸려 있는 상태: `UnitInfo.status`(`battle/status.js statusesOf`)가 상태와 중첩 수를 싣고, 화면은 유닛을 만들 때 그것부터 켠다. 관전, 재접속, 숨겼다 돌아온 탭과, 전투를 만들 때 붙는 듀얼 모드 기계팔·천사의 고정의 이펙트(전에는 한 번도 안 나옴)가 이 길이다. [화면 미확인]
  - 재발 방지: `test/render/status-buff-fx.test.js` 「a status is drawn by the effect its buff names」, `test/render/status-looks.test.js`(두 버프, 열릴 때의 상태), `test/render/tile-stealth-fx.test.js`(모델 색).
**약화·감속의 이펙트** (2026-12-25, 공식 클라에서 확인 — 클라 버프 표, 버프 템플릿 전부, 오퍼레이터·스킬·모듈·소환물 프리팹의 버프(EN·CN)): 공격력 감소(`attr_down[atk]`)와 이동 속도 감소에는
  공용 이펙트가 없다. 버프마다 제 `overrideEffectKey`가 있을 때만 나온다. 전에는 상태 이름만 보고 약화에 `buff_weak`, 감속에 `buff_slowdown`을 늘 그렸다(토스카·메커니스트·아스카론 S2·모스티마 재능·왕 S2 …).
  - `buff_weak`를 부르는 버프 가운데 시뮬이 상태로 거는 것은 마운틴의 재능 '거력중권' `f12yin_t_1[reduceAtk]`와 무스 S1 `frncat_s_1[debuff]`(버프 이름이 클라 키)뿐이다. 마운틴은 약화 상태의 `fxTag`로 가린다(`fxstatus.js HINT_FX`). 상태가 아닌 버프로는 프라마닉스 S1의
    공격 속도 감소 `slbell_s_1[aura]`(버프 이름이 클라 키; 공용 공격 속도 감소 이펙트가 아님).
  - `buff_slowdown`: 프로스트리프 S2 `frostl_s_2[slow]`(버프 이름이 클라 키), 매복자 모듈 AMB-X의 범위 감속 넷 — 에단 `ethan_e_trait[slowdown]`, 미즈키 `miuzki_e_trait[slowdown]`(공식 철자), 아스카론 `ascln_e_tr`,
    테리토리야 `dminon_e_tr`(CN 클라의 프리팹). 키트의 버프 이름은 `<클라 키>:<주인 id>`이고 `fxstatus.js KEY_FX`가 그린다: 모듈 부품 프리팹(`<코드 이름>_equip_1_*_p1`)은 바인딩 표에 없어서다. 지에윈 S2의 감속은 제 이펙트(`SOURCE_FX.slow`).
  - 방어력 감소 `defDown`은 그대로다: 이 상태를 거는 둘(스컬슈레더 `skulsr_attack`, 파죰카의 '타자기' `bgsnow_token[def_down]_1`·`_2`)이 모두 `buff_defdown`을 부른다.
  - 집착의 넝쿨(`enemy_2052_smgia`)의 자연 피해 취약(`ab:natureWeak`)은 `enemy_smgia_t_weak`가 만드는 두 버프의 것: `buff_weak[limit]`와 `enemy_smgia_debuff`(전에는 이름의 `weak`로 `buff_weak`).
  - 재발 방지: `test/render/status-buff-fx.test.js` 「虚弱 and 噩梦」·「AMB-X slows and 初雪 S1」, `test/render/season-pieces-fx.test.js`(아스카론의 감속),
    키트가 상태를 보내는 것은 `test/content/op_ethan.test.js`·`op_dminon.test.js`·`kits_t4.test.js`·`kits_alt_t3.test.js`·`test/local-patch-diy-ascln.test.js`. [화면 미확인]
- **클라 버프 표의 이펙트**(2026-10-31, 공식 클라에서 확인): 冻结·麻痹는 `loadFromDB` 버프라 그 모양은 클라 버프 표(BuffDB) 행의 `overrideEffectKey`다 —
  이름 맞춤을 이것으로 바꿨다. 冻结: 오퍼레이터(적의 寒冷 짝, `e2c_freeze`) `buff_frozen`(발), 적(오퍼레이터의 寒冷 짝, `c2e_freeze`) `buff_frozen_to_enemy` —
  빈 루트에 `OnPlayEmitter` 둘이 재생 순간의 이동 방식을 봐서 지상이면 `buff_frozen_to_walk`(발), 비행이면 `buff_frozen_to_fly`(몸). 예전 `buff_autochess_frozen`은
  어느 버프도 부르지 않는 이름이었다(셋 다 같은 짜임의 발 얼음 덩어리 — 노드 10개가 같고, `_to_walk`는 얼음 재질 셋이 따로). 麻痹: `palsy[stack]` → `common_061_numb_01`(머리)인데,
  그 프리팹의 `SwitchableMultiEffectByBuffStackCnt`가 2층(EQUALS)이면 `_02`, 3층부터(GE) `_03`을 만들고 자기는 멈춘다(멈춘 파티클은 꺼짐) — 한 번에
  하나(`fxstatus.js STACK_FX palsy`; 시뮬이 층이 바뀔 때마다 fx `stacks`를 보냄). 麻痹震颤 0.5 s는 `palsying` → `common_061_numb_hit_01`(HIT 지점, 한 번,
  `_delayToFinish` 0.5; `fxgame.js palsyFx`, 그리면 2D 표시 대신). 缴械 `common_disarm_icon`은 그대로: 이 모드에서 缴械를 거는 것은 `enemy_1525_blkswb`의
  `enemy_blkswb_s[clear_sp]`뿐이고 그 버프가 이 이펙트를 부른다(표의 `disarmed_and_cant_use_skill` → `common_disarm_01`은 `common_disarm_icon`을
  띄우는 껍데기 + 발 부분 — 패스파인더 전달자의 사격이 걺, 위 「버프마다 제 상태 이펙트」). 战栗 `disarmed_combat` → `common_buff_thrill`, 晕眩·沉默·沉睡·迟缓·恐惧·寒冷도 표와 같다.
  脆弱: 표의 취약 행(`weak`·`weak[phy]`·`weak[magic]`·`weak[ep]`의 `[inf]`/`[limit]`)은 `weak[limit]` 말고 이펙트가 없고, 예전에 모든 脆弱에 그리던
  공용 `buff_ fragile_01`은 클라 전체에서 `sktok_mine`·`sktok_dqmine`(이 모드에 없는 지뢰 토큰)의 `take_damage_scale_up[mine]`만 부른다 → 관리자 결정
  2026-10-31로 지움(이펙트 층이 꺼졌을 때의 아이콘은 그대로).
- 머리 높이 = 모델 높이 × 1.1 [추정 — 캡처 10의 주먹이 머리 위], 몸 .5, 발 0(`fx.js bodyZ`). 늘 위 캔버스(유닛 위)에 그린다: 이펙트 세션의 렌더러별
  위/아래 나누기(1f5ecd41, sortingOrder > 0 또는 0 + fudge < 0 = 위)를 상태 프리팹에 쓰면 冻结 얼음(전부 order 0·fudge 0)이 유닛 뒤로 가서 캡처 9와 달랐다
  — 클라는 order 0을 깊이로 정렬해 덩어리가 모델 앞에 온다 → 상태 이펙트는 나누지 않는다(`playStatus` `split = false`).
  **단 sortingOrder < 0만 모델 뒤**(관리자 제보 2026-10-14 「이네스와 카넬리안 S2의 속박 이펙트가 이질적」, 유튜브 캡처 두 장: 이네스는 몸을 감는 가는 붉은 줄과
  흰 점, 카넬리안은 다리·허리를 감는 금빛 모래 줄기만 앞에 보이고 붉은·금빛 기운은 실루엣 둘레에만): 통째로 위에 그리면 이네스 글로우(-1, 몸통만 한 붉은 Additive)와
  카넬리안 모래 판(-2·-3)·모래 파티클(-5)이 몸 전체를 칠했다. 'high'(나누기 켜짐)에서 음수 순서 렌더러가 있는 상태 프리팹만 `split: 'backOnly'`
  (`fxplayer.js hasBackOrder`; order < 0 → FX_BACK, 나머지는 예전처럼 앞 — 冻结 얼음은 그대로 앞). 바뀌는 상태 프리팹 17개는 바닥 그늘 `andi`(冻结·인디고),
  고리·소용돌이 뒤쪽(`ring_back` 시빌라이트 에테르나, `qixuan_back` 수르트, `ice_back` 실버애쉬 더 레인프로스트), 글로우·바탕판(치우바이 `darkglow`, 뮤엘시스
  `bg_01`, 浮空·迷彩·隐匿·抵抗·감속 꼬리 등) — 이름대로 뒤쪽 것들. 'medium'은 나누기가 없어 예전대로 전부 위. 디버그 아레나 전후 비교(Windows Chrome)로
  이네스·카넬리안 덮개가 사라지고 줄·줄기만 남는 것, 冻结 얼음이 앞에 남는 것 확인. 테스트 `test/render/status-buff-fx.test.js` 「sortingOrder < 0 behind」.
  **키트 이벤트가 유닛에 트는 프리팹도 같다**(2026-10-24, 관리자 아레나 확인 「노시스 S2 충전 1의 푸른 막」): `fxgame.js spawn`(`render/fx/kitofficial.js` 계획)은
  유닛 위 재생을 통째로 위 캔버스에 그려, 노시스 S2 충전 1 `gnosis_skill_02_buff_01`의 어두운 바탕 `andi`(Plane 1.34×1.39칸, AlphaBlend, order −1)가 몸
  전체를 푸르게 덮었다 → 'high'에서 음수 순서 렌더러가 있으면 `split: 'backOnly'`(나머지는 예전처럼 앞), 없으면 그대로 위. 아레나(Windows Chrome) 전후:
  모델이 또렷해지고 바탕은 몸 뒤, 흰 바람 줄기는 앞 — 공식 녹화와 같은 모양. 테스트 같은 파일 「a kit's play on a unit splits the same way」.
- 일부 프리팹은 파티클이 한 번만 돌아(`buff_silence` 1초) 상태가 남아 있으면 다시 시작한다. 파일을 못 읽으면 그 상태는 예전 아이콘.
- **중첩 수정**(관리자 제보 2026-10-08, 26108991): `statusOff`가 멈춘
  인스턴스의 `again`(다시 시작)을 남겨 두어, 파티클이 다 죽은 뒤 상태가 다시 켜져 있으면(다음 기절) 새 인스턴스 옆에 복사본을 하나 더
  틀었다 — 다시 걸릴 때마다 하나씩 늘었다(아레나 1 2 3 4…, 실제 솔로 판 최대 8). 또 방출만 멈춰서 `buff_stun`의 표시(수명 10초 파티클 1개)가
  상태가 끝난 뒤 최대 10초 머리 위에 남았다. → `statusOff`가 `again`을 지우고, `fxstatus.js`는 `now`로 끝낸다(정비 금빛은 예전처럼 서서히).
  **끝내는 시점**(2026-10-11 공식 클라): `Entity.OnBuffFinish` → `RemoveBuffEffect` → `Effect.FinishMe` —
  구성 요소마다 `OnFinish`(방출 정지) 뒤 `delayToRecycle`이 0보다 크고 즉시 끝내기가 아니면 그만큼 뒤에 회수, 아니면 바로 회수. 파티클 이펙트의
  `delayToRecycle`은 프리팹 `_delayToFinish`(`ParticleEffect.get_delayToRecycle`). 그래서 `now`는 「방출을 멈추고 프리팹 `_delayToFinish` 뒤
  제거」(`fxgame.js statusOff`, 프레임마다 `finishAt`; 2026-10-23부터 멈추는 것은 첫 시스템과 `_inactiveOnFinish`만 — docs/rules/fx.md 「투사체 꼬리
  끝내기」 버프 이펙트의 끝)이고, 값이 0이거나 없으면 예전처럼 바로 제거. 값은 `fx_extract.py delay_to_finish`가 프리팹 JSON의
  `finish`로 뽑는다(루트 이펙트 구성 요소의 raw float #5): buff_stun·buff_autochess_frozen(2026-10-31부터 안 씀)·buff_sleep·buff_silence·buff_sluggish·common_buff_fear·
  common_buff_thrill·common_disarm_icon·common_levitate_01 0, buff_cold 0.06, buff_attack_speed_reduction_01 0.3, buff_slowdown·buff_weak·buff_defdown·
  buff_magic_resistance_down·buff_ fragile_01·common_invisible·common_buff_micai_01·lemuen_talent_buff_01 0.5 — 기절 표시는 공식도 바로 사라진다.
  `immediately`(즉시 끝내기)를 고르는 쪽(버프가 끝난 이유)은 안 봄 [추정: 시간이 다 된 상태는 즉시 아님]. `playStatus`는 같은 유닛·같은 키의 살아 있는
  인스턴스가 있으면 새로 만들지 않는다(로드 중 꺼졌다 켜지면 로드가 둘 걸리던 것). 같은 경로라 목록 전체에 적용 — 수정 전 아레나에서
  18종 중 13종이 겹쳤다(기절·冻结·寒冷·沉睡·减速·攻速下降·虚弱·防御下降·法抗下降·脆弱·浮空·隐匿·迷彩; 沉默·恐惧·战栗·缴械·迟缓은 파티클 수명이
  짧아 거의 안 보였음), 수정 후 18종 모두 최대 1개·상태가 끝나면 0개. 테스트 `test/local-patch-status-boomerang.test.js`.
- **상태 아이콘 줄은 대체 표시만**(관리자 결정 2026-10-14 「낮은 품질 옵션용 fallback만 남기고 제거」): 공식 전투 화면에는 상태 아이콘이 없다(아래 「버프 이펙트」).
  머리 위 원형 아이콘 줄(`units.js _iconKeys`, 원본이 만든 것)은 이펙트 층이 꺼졌을 때만 그린다 — 품질 낮음, WebP 없음, 추출 이펙트 없음(`fxgame.js statusLayer`
  → `fxstatus.js syncStatusFx`가 매 프레임 `view._statusIcons`). 층이 켜져 있으면 이펙트가 없는 상태(嘲讽, 无敌, 일반 护盾, 麻痹, 折射, 替身 …)도 아이콘 없이
  아무것도 안 그린다(공식과 같음). 冻结·寒冷 파란 틴트는 그 이펙트가 켜진 동안만 쉰다(예전 그대로). 예전(2026-10-07~10-14)에는 이펙트로 그린 상태만 아이콘이 빠졌다.
  이펙트 색인을 아직 받는 중이면 아이콘도 이펙트도 안 그린다(2026-11-15, 사용자 제보 「대체 그림이 잠깐 보였다가 공식」 — 색인 전에는 층이 꺼진 것으로 보여 아이콘이 먼저 떴다): `fxgame.js statusStandIn`(품질 낮음·층 실패·추출 이펙트 없음일 때만 참)을 `syncStatusFx`가 읽는다. 정예 기물의 바닥 고리(fx.md 「정예 기물 금빛」)도 같은 답을 쓴다. 재발 방지: `test/render/status-stand-in-wait.test.js`.
- **버프 이펙트**(관리자 결정 2026-10-14 「공식 프리팹 연결 시작」): 클라에는 상태별 공용 이펙트 표가 없다 — 버프마다 데이터의 `overrideEffectKey`(템플릿
  `effectKey`)로 자기 이펙트를 정하고(`Entity.AddBuffEffect`, 이름당 하나), 없으면 아무것도 안 그린다. 공식 클라 문자열에 상태 이름 → 프리팹 표는 없고 접두어
  `common_`만 있다. EN 버프 템플릿 전수: INVINCIBLE 버프 46개 중 21개, UNMOVABLE 22개 중 12개, 키에 shield가 든 110개 중 42개, taunt 10개 중 9개가 이펙트 없음;
  공용처럼 보이는 `common_invincible_01~03`·`common_unmovable_01`·`common_shield_01`은 특정 적·장비 하나·케언 S2만 쓴다. 그래서 같은 상태라도 건 쪽에 따라 다르다:
  - 건 쪽별(`fxstatus.js SOURCE_FX`, sim 'status' 켬 이벤트에 건 유닛 id·버프 힌트 `fxTag`·방패 층 `n` — `battle/status.js statusOnEvent`, 골든 다이제스트는 이벤트를 종류별로만 셈):
    束缚 — 인디고 재능 `indigo_buff_01_start`, 카넬리안 S2 강화 `billro_skill_02_buff_03`, 미즈키 S2 `mizuki_skill_02_buff_02`, 시빌라이트 에테르나 S2
    `cetsyr_skill_02_tie`, 이네스 재능 `ines_imprison_01`, 글래디아 S3 `glady_skill_03_buff_to_enemy`(`skchr_glady_3/ChantAttack1`), 뮤엘시스 S3 `token_10030_mlyss_wtrman_c3_debuff_01`,
    치우바이 `qiubai_skill_01_buff`(S1과 재능·모듈 낙화의 속박이 모두 템플릿 `qiubai_s_1[unmovable_effect]`, 2026-12-26 고침); 안젤리나 더 멜로우 위시 缚地는 없음. 抵抗 — 노시스 재능 2(谢拉格 대상)
    `common_ resistance_01`; 루멘·베토치키·적의 抵抗은 없음. 禁疗 — 수르트 재능 2 `surtr_buff_01_start`.
  - 키트 버프 키별(`KEY_FX`): 파피루스 재능 `papyrs_talent_01`, 실버애쉬 더 레인프로스트 S1 배치 屏障 `svash2_skill_01_shield_01`, 캐서린 장치 `token_cathy_catsld_shield_01`,
    레코드키퍼 S2 `reckpr_skill2_hit_buff`, 산탈라 재능(`sntlla:born`) `common_ resistance_01`, 카넬리안 S3 표식 `billro_skill_03_buff_03_01`([part]; 스택이 가득 찬
    [full] `_03_02`는 스택 수가 이벤트에 없어 안 씀 [추정]), 엑시아 더 뉴 커버넌트 S2 屏障 — 본인 `angel2_skill_2_buff_01`([trigger]), 공속을 뺏긴 팀원 `_02`([select_target])
    [추정: 주인 짝]; 원소 폭발 — 凋亡 양쪽 `common_darkdamage_debuff`, 오퍼레이터의 灼燃 `buff_burn`·侵蚀 방어 감소 `buff_defdown`(적의 灼燃·侵蚀은 타격 이펙트뿐).
    폭발 순간의 타격(2026-10-21, `fxgame.js burstFx`, 시뮬 fx 'burst' {id, element}): EN 버프 템플릿 `ep_break_<원소>_char`/`_enemy`의 ON_BUFF_START
    `CreateEffect`(BUFF_OWNER) — 灼燃 적 `common_firedamage_hit`(오퍼레이터는 없음), 侵蚀 오퍼레이터 `common_waterElementExplosion`·적
    `common_waterdamage_hit`, 凋亡 양쪽 `common_darkdamage_hit`; 神经 오퍼레이터는 `ep_break_sanity[epfree]`의 overrideEffectKey
    `common_nerve_injury_01_hit`(적은 palsy[stack], 없음). 공식 것이 나오면 옛 절차 'burst'는 안 그림. 추출 `--bundle common --prefab …` 5개. [실제 판 이상 없음 2026-10-28]
  - 층별(`LAYER_FX`): 니어 더 래디언트 나이트 S2 `nearl2_s_2[shield][a..d]` = 남은 횟수 ≥ 1..4마다 `nearl2_skill_02_buff_02..05` 하나씩, 'parry' fx마다 하나 줄임.
  - 일반 스킬 보호막(`generic:shield:*`)·아이템·인연 보호막 층·우리 키트의 무적(첸 더 던스트릭 S2, 머드락 S3 闭锁, 데겐블레허 S3, 튤립, 카제마루 교체)·도발(벤델라)·
    메테오 파쇄·비질 늑대 표식(공식 이펙트는 늑대 쪽)은 공식 버프에 이펙트가 없어 아무것도 안 그린다.
  - 아이콘 시절 `statusFxKey`가 'invulnerable'을 `/vulner/`로 脆弱 이펙트에 잇던 것도 막음(그 상태를 거는 곳은 없었음).
  - 추출(git 밖): `fx_extract.py --bundle qiubai --prefab qiubai_skill_01_buff`, `--bundle mlyss_token`·`--bundle cathy_token --pack pkgrps/btl_pfb_fx_token_0.ab
    --match '^token_10030_mlyss_wtrman_c3_debuff_01$'`/`'^token_cathy_catsld_shield_01'`, `--bundle common --prefab 'common_ resistance_01' --prefab common_darkdamage_debuff`,
    `--bundle buff --prefab buff_burn`. 나머지는 이미 뽑혀 있었다(오퍼레이터 번들). 근거 추출: EN `config/buff_template_holder.ab`(관리자 노트의 2026-10-10 추출),
    charpack MonoBehaviour, `[uc]skills.ab`, CN 공개 `battle/buff_template_data.json`.
  - 확인: 단위 `test/render/status-buff-fx.test.js`, `test/local-patch-hud.test.js` ⑤. [실제 판 이상 없음 2026-10-28]
- 디버그 아레나 확인: 寒冷+战栗(눈꽃 위·주먹 아래, 캡처 10과 같음), 冻结+寒冷(캡처 9의 얼음), 沉默 ✕, 脆弱, 沉睡, 迷彩. 아레나에서 WebGL 경고
  `drawElementsInstanced: no buffer is bound` — 상태를 하나도 안 걸어도 나와서 이번 작업과 무관(조사 안 함).
- git 밖 생성물: `public/assets/local/fx/buff/`, `fx/common/`, 새 텍스처·메시, `fx/index.json`.

**배치 방향 표시** (관리자 요청 「배치 방향 표시 화살표도 실제 인게임과 동일하게」, `facing.js`): 오퍼레이터 프리팹의 `Others/Direction/DirectionIndicator` —
땅에 눕힌 SpriteRenderer 2장(배율 0.55): 링 `sprite_direction_ring`(rect 128, ppu 100 → 지름 0.704타일, 흰 α.502)과 화살표 `sprite_direction_arrow`
(rect 128에 65×112가 (31, 8)에 패킹, 바깥쪽 0.333타일, `#FF9900`). 매 프레임 네 모서리를 카메라로 투영한 SimpleMesh라 보드에 눕는다. 그림은 웹 manifest
`ui/battle/sprite_direction_*`(이미 있음); 없으면 예전 주황 셰브런. 공식 화면과 맞음(2026-12-27):
네 방향 모두 프리팹 값으로 그린 외곽이 공식 화살표와 겹치고 크기 차이는 재는 오차(±3%) 안이다. 아래를 볼 때 공식 화면에서 끝이 짧아 보이는 것은 HP 바가 끝을 덮어서다(바는 화면 단위라
UI 배율이 작을수록 더 덮음). 왼쪽을 볼 때 끝이 잘려 보이는 것은 공식이 이 스프라이트를 맵과 깊이로 견줘 칸 테두리·옆 높은 칸 뒤로 숨기기 때문이고, 우리는 그 위에 그린다(아직 안 함). 청록 링(캡처 13)은 방향을 정할 때 잠깐 뜨는 `common_direction_hint_*` 이펙트로 별개(안 함).

## 위장 아이콘 (2026-10-06, 관리자 결정 「위장에 다른 아이콘을 붙여줘」)
- 迷彩(위장)과 隐匿(은신)은 둘 다 반투명 + 같은 `stealth` 아이콘이라 구분이 안 됐다(위 "은신 아군이 적 스플래시에 맞음" — 迷彩는 스플래시를 맞는 게 공식).
- 서버: b.snap 유닛 플래그에 `UF.CAMOU`(1024, `shared/constants.js`)를 더한다 — `server/sim/snapshot.js flagsOf` 1줄. 迷彩이고 효력 있는 隐匿가 없을 때만
  (둘 다면 은신 아이콘). 반투명(`UF.STEALTH`)은 그대로 둘 다 켠다.
- 클라이언트: `render/units.js _iconKeys`가 `UF.CAMOU`면 `camou` 아이콘(올리브색 원판에 위장 무늬, 은신은 회색 눈에 빗금), 상태 이름 `*:camou`는
  `style.js` 추측표에서 `camou`로(이전엔 `stealth`) 가고 플래그가 정하므로 아이콘을 두 번 그리지 않는다. 아이콘 그림 `textures.js drawStatusIcon` `camou`
  (`STATUS_KEYS.push('camou')`, 원본처럼 캔버스에 그린 아이콘).
- 공식 아이콘: 없음. 공식 전투 화면은 오퍼레이터 위에 상태 아이콘을 그리지 않고(이 원본의 아이콘 행은 원본이 만든 것), 클라이언트 UI에서 찾은 것은 적 도감
  유형 아이콘 `enemyTypeIcon/invisible_icon`(隐匿 적)뿐이다. 반투명 표현은 둘 다 유지 [추정: 공식도 迷彩 오퍼레이터를 반투명으로 그린다].
- 한국어 이름표·툴팁: 상태 아이콘에 이름표가 없어서 추가하지 않았다(용어는 `ba.camou` = 위장).
- 2026-10-14부터 상태 아이콘 줄 전체가 이펙트 층이 꺼졌을 때의 대체 표시다(「전투 화면 UI」 ⑤).
- 확인: `test/local-patch-camou.test.js`(寒芒克洛丝 S1 迷彩 → `UF.CAMOU`, 叙拉古 隐匿 → 없음; 유닛 뷰 아이콘), headless Chromium 렌더 데모(포트 3103,
  寒芒克洛丝 S1 옆에 隐匿 오퍼레이터): 위장 무늬 아이콘과 은신 아이콘이 나란히 보임.

## 협동 방 초대 링크 문구 (2026-10-06)
- 「复制链接」이 클립보드에 넣는 문구(`room.js copy`)는 DOM 번역을 거치지 않아 중국어로 나갔다 → `tr()`로 감싸고 ko `patterns.json`에
  「{0}邀请你加入卫戍协议：盟约【{1}】」→「{0} 님이 위수 협의: 맹약【{1}】에 초대했습니다」(난이도 이름은 data.json 번역).
- 2026-10-23(관리자 요청): 문구 다음 줄에 방 크기와 규칙 모드(「4인 연합 / 클래식」), 커스텀 방이면 그 아래 「커스텀 규칙」과 공식과 다른
  설정을 한 줄씩(`- …`, 매치 화면의 커스텀 규칙 요약 `ui/customSummary.js`와 같은 문구; 다른 설정이 없으면 「커스텀 규칙: 공식 규칙과 같음」).
  손으로 바꾼 라운드는 결정 라운드와 적 강화 효과를 라운드별로 묶어 「- 라운드 설정」 아래에 라운드마다 한 줄씩 글머리표로 적는다. 한 줄 안은
  결정 다음 적 효과, 둘 사이는 빗금(`  • 5라운드: 결정 상점 / 적 효과 공략 전술 XIX (공격력 +10%, 체력 +20%)`, 히든 코어는 이름으로; 관리자 결정
  2026-12-19, 2026-12-07의 「- 적 강화 효과」 아래 효과만 적던 것을 바꿈). 화면의 「라운드 설정」 칩과 빠른 매칭 확인 창도 같은 줄(`customSummary`의
  `enemies.rounds` 한 줄의 `items`)을 읽는다(아래 「판 화면」).
  `room.js inviteMessage`, 확인: `test/client-static.test.js` 「inviteMessage」.

## 링크 미리보기(OG 태그) (2026-10-10, 관리자 결정)
- 증상: 링크를 붙여넣으면 미리보기가 중국어(`index.html`의 `<title>`·`description`, OG 태그 없음). 미리보기 봇은 JS를 돌리지 않아
  `ui/lang.js`의 한국어 전환이 닿지 않는다.
- 처리(관리자 결정 「공개 레포는 기본이 한국어, 배포 url은 노출하지 말고 상대경로」): `index.html` 머리를 한국어로(`<html lang="ko">`,
  title·description·`apple-mobile-web-app-title`, 첫 방문 언어와 같은 문구 — ko 팩의 「卫戍协议：盟约 / STRONGHOLD PROTOCOL」 번역) +
  `og:type/site_name/locale/title/description/image`, `twitter:card`. `og:url`은 넣지 않는다(절대 주소여야 해서). `og:image`는 상대 경로
  `/assets/ui/loading/loading_ac_core.png`(공식 위수 협의 로딩 그림, 에셋 파이프라인 `data/assets.json`; 에셋 없는 체크아웃은 그림 없음).
  탭 제목·`lang`은 지금도 부팅 뒤 `ui/lang.js`가 고른 언어로 바꾼다.
- `[ASSUMED]` OG 규격은 `og:image`를 절대 URL로 요구한다. 카카오톡·디스코드 등이 상대 경로를 페이지 주소 기준으로 풀어 주는지는 미확인 —
  그림이 안 뜨면 서버가 요청 Host로 절대 주소를 채우는 방식이 대안(저장소에는 여전히 주소가 남지 않음).

## 휴대폰 화면 조정 (2026-10-06, 관리자 요청)
- **터치 화면의 단축키 칸·방향 선택 취소 태그**(관리자 결정 2026-12-22): 키 글자 칸(준비 완료·적 보기·승급·동결·갱신·선택 메뉴의 퇴각/판매/파기)은 터치 화면(`pointer: coarse` 또는 `hover: none`)에서 테마와 상관없이 그리지 않는다 — `css/devices.css`의 한 규칙. 설정 → 단축키 목록은 그대로(키보드를 붙인 태블릿). 데스크톱은 그대로. 방향 선택 취소 태그의 대체 모양(공식 그림이 없을 때 `.fwheel__cancel`)은 오른쪽 아래 모서리 파임이 없는 네모다: `clip-path`가 보이지 않는 44 px 터치 칸(`::before`)까지 잘라 휴대폰에서 28.9×28.3이었다(파임 때문에 안 보이던 그림자 선언도 뺌). 재발 방지: `test/ui/touch-keycaps.test.js`(새 키 칸을 규칙에 안 넣으면 실패).
- **결산 화면의 글자 하한·터치 칸·채팅 단추**(관리자 결정 2026-12-22, `screens/result.js`, `css/screens/result.css`): 글자는 모두 `max(rem 크기, px)`라 큰 화면은 안 바뀌고 휴대폰에서 작은 말 10·이름표와 보통 글 11·카드 수치 12·이름 13 px(변수 `--rs`·`--rm`·`--rv`·`--rn`, `.result`)로 읽힌다. 동맹 멤버 카드는 844×390에서 셋 + 넷째 머리가 보이고 나머지는 스크롤. 방 채팅 단추(협동 방)는 떠 있지 않고 「방으로 돌아가기」·「피드백 보내기」 묶음의 아래 줄 첫 칸(`ResultView`의 `chat`, `.has-chat`) — 왼쪽 아래에 떠 있으면 두 단추의 누름을 가져갔다. 1인과 통계의 다시 보기는 단추가 그대로. 낮은 화면(높이 500 이하)의 큰 제목은 한 줄(.72rem), 그래도 넘치면 로고만 줄어든다. 터치 영역은 `devices.css`(탭·열 머리·「전체 36명 보기」·라운드 고르기·칩·채팅)이고 844×390에서 모두 44 px이다: 채팅은 왼쪽 여백으로, 라운드 고르기의 첫 칸 「합계」는 왼쪽 글 위로, 대미지·연합 방어 탭의 칩은 위 막대 쪽으로 넓힌다. 칩의 영역은 모든 칩 상자의 **아래**에 깔려(`.rch-legend` `isolation: isolate`, `z-index: -1`) 8인 판에서 여러 줄이어도 위·옆 칩의 누름을 가져가지 않는다. 재발 방지: 원인 제거 — 채팅이 단추 격자의 칸이고, 이웃 누름은 `test/ui/devices.e2e.test.js`가 「피드백 보내기」를 켠 결산의 세 탭까지 본다.
- **채팅 단추의 터치 칸은 자리마다 방향이 다르다**(2026-12-23, `css/devices.css` 「touch targets」, 보이는 크기·자리는 그대로): 떠 있는 채팅(`.gchat-float`, 브리핑·전략 선택·선발 편성)은 왼쪽으로만(오른쪽 2 px에 「오퍼레이터 설정」), 판 안 한 줄 모서리(`.gm__corner`)는 옆 간격 .1rem까지, 좁은 휴대폰(폭 767 이하)의 두 줄 모서리는 팀 목록 아래 빈 곳인 위로(아래는 「소통」). 8인 판은 목록 끝이 채팅 옆까지 내려와 위로 넓히지 않는다(`.gm__corner.is-8`, 44×34). 재발 방지: `test/ui/devices.e2e.test.js` 「touch areas never take a neighbour's press」(화면을 다 돈 뒤 한꺼번에 알림; 상자 끝 1 px은 누름 판정이 정수 픽셀로 맞춰져 세지 않음).
- **업적 통계 창·전적 기록의 휴대폰 글자·터치 칸**(관리자 결정 2026-12-22, `screens/achievements.css`·`screens/stats.css`, 터치 칸은 `devices.css`): 글자는 `max(rem 크기, px)`나 낮은 화면(높이 520 이하) 조건이라 1920×1080은 그대로다. 규칙 스위치는 규칙 고르기 창과 같은 11 px·높이 24(커진 만큼 업적 창의 칭호 육각형을 14 px 내림), 「전체 통계 보기」와 안내 글 11, 전적 기록의 장식 영문 9 px. 닫기는 보이는 크기 그대로 터치 44×44(배너와 창 본문의 `overflow`를 터치 화면에서만 엶), 탭은 위로만 44(칸 `min-width: --tap-min`, 띠 위에 14 px 여유). 가로 휴대폰(높이 520 이하·폭 681 이상)의 업적 창 모드 표는 모드 이름이 세 수 위의 머리 줄이다(아이콘 옆 한 줄): 왼쪽 좁은 칸에서는 「단독 시뮬레이션」의 끝 글자, 영어 「Simulation」이 다음 줄로 넘어갔고, 칸을 넓히면 육각형이 좁아져 칭호 이름이 낱말 중간에서 갈리고 스위치가 수를 덮었다. 같은 조건에서 칭호 이름 폭 30 %.
- 지원하는 가장 작은 휴대폰은 가로 **740×360** CSS px(관리자 결정 2026-11-08). upstream에서 물려받은 640×360은 폭 640인 16:9 구형 기기 기준이라 뺐다.
  높이 360은 요즘 Android(갤럭시 S 가로 약 780×360)에도 흔해 그대로 둔다. 브라우저 시험의 최소 기기(`devices.e2e`의 `phone-min`,
  `playtest6-ui.e2e`·`hotkeys.e2e`·`bond-collapse.e2e`·`spectator.e2e`)도 740×360이다. 아이폰 SE·8(667×375)은 이 범위 밖이다.
  CSS의 더 좁은 분기(`max-width: 700/720px` 등)는 작은 창을 위해 남긴다. 아래와 다른 절의 640×360 확인 기록은 그때 잰 값이다.
- 맹약 줄 「︽」 접기 탭: 터치 화면(`pointer: coarse` 또는 높이 ≤540)에서는 터치 영역 = 그림(`btn_close` 37×17단위, 최소 폭 24px).
  예전 102×26단위 상자(844×390에서 61×16px)가 12번째 줄 4–6칸 끝을 덮어 그 칸의 오퍼를 누르면 줄이 접혔다 → 24×10px. 접힌 `btn_open`은 그대로. (hud-art.css)
- 리소스 미리 받기 카드: 높이 ≤540에서 화면 전체를 어둡게 막던 대화 상자 → 오른쪽 위 작은 카드(폭 min(240px, 30vw), 글자 11.5px),
  나머지 화면은 그대로 누를 수 있다. 동의해야 받는 동작은 같음. (resources.css)
- 타이틀 설정·전체 화면 버튼(upstream #183): 터치 화면에서 16px 버튼 두 개의 44px 터치 영역이 겹쳐 전체 화면 버튼이 설정 버튼을 가렸다 →
  28px + 간격 14px. (devices.css)
- 타이틀 로그인 상자 아래 연결 줄은 한 줄(관리자 요청 2026-10-13, 시안 중 「접속자 제거 + 연결 글자 숨김 + 휴대폰에서만 상자 넓힘」 선택): 접속자 수 알약은
  타이틀에서 빼고(로비에만), 연결된 뒤 핑이 재지면(이름 입력 전 `connected`에서도 소켓이 핑을 보냄) 「서버에 연결됨」 글자를 숨겨 초록 점 + 핑만
  (글자는 화면 낭독기용 `sr-only`와 툴팁으로 남음), 첫 핑 전과 연결 중·재연결·닫힘은 글자 그대로. 터치 화면은 위 28px 버튼·14px 간격이 커진 만큼 상자를 넓힌다(`--login-w`, 844×390에서 196 → 243px; 전체 화면 안내 폭도 이 값을 읽음).
  한국어 재연결 문구는 「연결 끊김, 재연결 중」으로 줄였다(예전 문구는 한 줄을 5–9px 넘침). 영어 등 다른 언어는 두 줄이 될 수 있다(관리자: 당분간 신경 쓰지 않음).
  (title.js·title.css·devices.css) 확인: Windows Chrome 한국어·중국어 1920×1080·1600×900·1280×720·1180×820(터치)·932×430·844×390·740×360·667×375에서
  연결됨·연결 중·재연결·닫힘·대기 모두 한 줄.
- 타이틀 라이선스 고지(관리자 결정 2026-10-13, 중국 포크 서버들이 로그인 창 아래에 둔 「公告」「关于本服务器」 버튼 줄을 따름): 로그인 상자 **밖** 바로 아래
  글자 버튼 「서버 정보」(`服务器信息`, 아이콘 없음) 하나, 상자 오른쪽 끝에 맞춤(버튼이 하나뿐이라; 관리자 요청 2026-10-13 — 버튼 이름은 「이 서버에 대하여」 →
  「라이선스」 → 「서버 정보」로 정함) — 상자 안 연결 줄에 넣으면 그 줄이 다시 두 줄이 된다. 누르면 모달(`ui/about.js AboutModal`, 제목 「이 서버에 대하여」 `关于本服务器`)에
  NOTICE.md 요약 다섯 항목(비공식·무관 / 비상업 한정: 학습·학술 연구·개인 오락, 수익화 금지 / 게임 소재 저작권은 Hypergryph·Yostar, 코드 라이선스 대상 아님 /
  코드 GPL-3.0-or-later·무보증·LICENSE 등은 저장소에 / 권리자 삭제 요청은 저장소 Issue) + 소스 저장소 링크(관리자: 넣기; 주소는 `settings.js ISSUES_URL`의
  저장소, 공개 저장소 첫 push 전에는 열리지 않음) + 저작권 줄. 「공지」 버튼은 두지 않음(관리자: 라이선스 버튼만). 하단 저작권 한 줄(`title-foot`)은 누르지 않아도 보이는
  고지라 「비공식 팬 복각 · Hypergryph / Yostar와 무관 · 비상업 용도 한정 · 게임 소재 저작권은 원 권리자에게」로 보강(관리자 요청 2026-10-13; ja·zh-TW 팩도 번역).
  휴대폰 가로(높이 ≤600 터치)는 엠블렘을 줄여(844×390에서 높이 68 → 38px) 버튼 줄 자리를 만든다(관리자 지시: 중국 서버도 이 방식). (title.js·title.css·devices.css)
  확인: Windows Chrome 한국어·중국어·영어, 연결 줄 확인과 같은 8개 크기에서 버튼 줄 한 줄·하단 저작권 줄과 안 겹침(740×360에서 간격 3px로 가장 좁음)·연결 줄 한 줄 유지,
  1600·844·667 폭에서 모달이 열리고 Esc로 닫힘(휴대폰은 본문 스크롤).
- 확인: Chrome(GPU) 844×390·740×360·932·430·1920×1080 — 설정 버튼 중심이 자기 버튼, 접기 탭 24×10.
- 터치 영역이 옆 버튼을 가져가지 않음(관리자 제보 2026-10-17 「버튼 그려지는 위치와 눌리는 위치가 어긋남」): 작은 버튼마다 붙는 44px 터치 영역(`devices.css`
  「touch targets」 `::before`)이 붙어 있는 이웃 버튼 상자 위로 넘어가면, 나중 버튼의 영역이 앞 버튼 위에 그려져 그 버튼의 누름을 가져갔다 — 844×390에서 방 화면
  난이도 버튼 아래 절반(54%, 가운데를 눌러도 「클래식/캐주얼」), 음성 언어 「끄기」 가운데(→「한국어」), 정비 위 맹약 칩 가운데(→「적 정보」), 설정 창 아래쪽 줄
  (→「게임 방법」), 맹약 선택 「금지 맹약 보기」 아래쪽, 협동 방 「키 복사」·「오퍼레이터 설정」 아래쪽 등. 공통 규칙을 변수로 바꾸고(`--tap-w`/`--tap-h` 100% = 그
  방향으로 안 넓힘, `--tap-top`·`--tap-ty`·`--tap-left`·`--tap-tx` = 한쪽으로만) 묶음마다 넓힐 방향을 정함: 나란한 줄(난이도·규칙, 음성 언어, 탭, 왼쪽 아래 모서리)은
  옆으로 안 넓힘, 위아래로 쌓인 쌍은 위 버튼은 위로·아래 버튼은 아래로, 상단 「시뮬레이션 정보」·「적 정보」는 위로(아래는 맹약 칩까지 틈 안에서만), 모서리 버튼은
  아래로(좁은 폰에서 두 줄로 접히면 펼친 도구는 세로로 안 넓히고 ⋯는 오른쪽으로), 대화 상자 아래 줄·타이틀 연결 줄·「서버 정보」는 아래로. 목록의 `.uf__btn`은 이미
  없는 이름이라 뺐다(선택한 기물의 撤退/出售 버튼 `.uframe__btn`에는 원래 터치 영역이 없다). 회귀 테스트: `test/ui/devices.e2e.test.js` 「touch areas never take
  a neighbour's press」(iPhone 14·Pixel 7·640×360·iPad, 타이틀·설정 창·협동 방·목업 정비(⋯ 펼침)·전투·맹약 선택·결과 — 버튼 상자 가장자리 3px 안쪽의 모든 점이 자기
  버튼으로 가는지; 고치기 전 CSS면 실패). 목업 `game-mock.html`에 `loadout.css`·`chat.css`를 더함(빠져 있어 「오퍼레이터 설정」 아이콘이 42px로 그려지고 채팅
  버튼이 23×17이던 목업 전용 차이).
- 공식 모양 상세 카드(2026-12-19, 「디자인 원칙」의 터치 규칙): 탭(`.dart__tab`, 높이 .34rem — 휴대폰 13.6 px)은 서로 붙은 칸이라 옆으로 안 넓히고, 위로는 타일 줄과
  탭 사이 빈 띠(.57rem, 생명 막대와 값은 누르는 칸이 아님)의 .5rem까지·아래로는 칸 위 여백 .12rem까지 넓혀 휴대폰 38.4 px(`devices.css` `.dart__tabs`); 생명 막대가 없는
  카드(적·장치·소환물의 수치를 아직 모를 때, 타일 줄이 탭 .06rem 위)는 같은 칸이 타일 줄 아래쪽을 덮지만 거기엔 단추가 없음(공격 범위 타일·수치 줄 — 맹약 타일은 늘 생명
  막대가 있는 오퍼레이터 카드에만; `:has()`는 `client-static` 시험이 막음). 탭이 칸(`.dart__pane`, 스크롤하면 누름을 받음)보다 위에 오도록 터치 화면에서 `z-index` 2. 맹약 타일(`.dart__tiles
  .dbond`, .91×.93rem — 휴대폰 36.4×37.2)은 이웃 타일과 .06rem 간격이고 아래 빈 띠는 탭 몫이라 넓히지 않음 — 둘 다 24 px 이상이라 측정 spec `tap.except`에 이유.
  레벨 숫자(`.dart__lv b`)는 줄 높이 .8이 글자를 자기 상자에서 3~9 px 잘라 1.2로 두고 늘어난 반행간만큼 음수 여백(-.2em)으로 글자 자리를 그대로 둠.
- 판 화면 왼쪽 아래 ⚙·📖·⛶ 접기(관리자 요청 2026-10-12): 휴대폰(높이 ≤600 또는 폭 ≤767의 터치 화면)에서는 세 버튼이 ⋯ 하나 뒤로 접히고(기본 접힘, 도구를
  누르면 다시 접힘), 기기와 상관없이 机变/悬赏 화면 위에 있을 때(`is-over-choice`)도 접힘 — 휴대폰에선 아래 줄 카드가 그 밑에 깔렸고 1920×1080에서도 왼쪽 아래
  카드 아래쪽을 가렸다. 소통·채팅 버튼은 그대로. 펼치면 예전 배치. (`screens/game.js toolsOpen`, `game.css`·`devices.css`)
- **휴대폰 터치 칸 — 오퍼레이터 설정·브리핑·정비 HUD·선택 메뉴**(2026-12-21, 「디자인 원칙」의 보이지 않는 터치 영역): 844×390 터치에서 `css/devices.css` 「touch targets」 목록에 넣었다 — 오퍼레이터 설정의 탭 `.lo-tab`·`.lo-toggle`·카드 보기 ⓘ `.lo-info`·필터·…·「오퍼레이터 보유」·「빠른 설정」 `.lo-tbtn`·목록 줄 `.lo-card__pick`·스킬·모듈 `.lo-q`·보유 카드 `.own-card`·아래 티어 `.lo-bbar__tier`(구분선이 `::before`라 터치 칸은 `::after`)·선발 고르기 창 「상세 ›」, 1인 규정 브리핑 돋보기 `.brief2-map__zoom`, 채팅 `.gchat__btn`, 접힌 상점 「상점 펼치기」, 방향 선택 취소(공식 그림 위 보이지 않는 칸은 태그가 숨은 동안 누름을 받지 않음), 소통 판 탭 `.ewheel__tab`, 선택 메뉴 `.ufa__hit`(퇴각·판매·파기). 보이는 크기·배치는 그대로(소통 판 탭은 그 뒤 낮은 터치 화면에서 보이는 크기를 키움, 아래 「휴대폰 터치 칸 — 채팅」 다음 항목). 넓힐 방향은 그 파일의 주석에 있다(탭·티어는 옆으로 안 넓힘, 탭·티어를 담은 옆 스크롤 띠는 위아래 여유를 안쪽 여백(+같은 크기 음수 바깥 여백)으로 가짐, `.lo-viewbtn`·`.lo-dhead__reset`·선발 고르기 창 아래 단추는 아래로만, 검색 입력은 상자 밖으로 위아래 5 px씩만). **44 px에 못 미치는 것은 24 px 이상 + 측정 spec `tap.except`**: 티어·직군 칩(폭 26 px 이상 × 28, 2 px 간격; 기울어진 `clip-path`가 보이지 않는 칸까지 잘라 보이는 칸이 곧 누르는 칸), 필터·…(34×44), 아래 티어(34×43), 검색 입력(135×38), 접기 줄(255×30), 특훈 적 줄(207×26.6), 채팅·⋯(34×44), 「나중에」(43 — 판이 `overflow: hidden`), 소통 판 ‹ ›·쪽 점(칸이 보이는 줄 안). 측정·장치: 844×390 터치 `measure` 실패 0, 이웃 누름 가져감 0(`touchAreaThefts`와 같은 검사).
- **휴대폰 터치 칸 — 빠른 설정·가져오기·내보내기·콘솔 작은 창·끝내기 창·스킬 범위**(2026-12-21, 「디자인 원칙」의 터치 줄): 같은 목록(`css/devices.css` 「touch targets」)에 카드 보기 빠른 설정 막대(지금은 `.lo-seg button`, 옆으로 안 넓힘)·「설정 확인」 `.lo-confirm`을 넣었다. 가져오기·내보내기 창의 단추는 공용 `.btn`이라 이미 44 px(측정으로 확인). 선택 메뉴의 스킬 범위 토글 `.uframe__btn--range`는 `.ufa__hit`라 44 px(범위 있는 스킬의 오퍼레이터로 바꾼 상태 `tap:<곳>.range`로 확인), 협동 브리핑의 남은 시간 칩 `.lo-deadline`은 누르는 부품이 아니라 터치 칸 없음(사람이 둘 앉은 방이 아니면 서버가 시간을 안 붙이므로 장치가 화면 쪽 마감만 붙임). 콘솔 끝내기 창(`ConsoleEndDialog`)·준비 확인 창(`ReadyTipDialog`)의 단추 셋은 칸이 붙어 있고 각자의 바탕 그림 `.bcd__btnbg`가 단추 상자 밖으로 9 px 나와 이웃의 누름을 가져갔다 — 터치 화면에서 바탕 그림은 누름을 받지 않고(`.sp-coarse .bcd__btnbg`) 단추 상자가 칸. 콘솔 오퍼레이터 추가 작은 창 `.cxp__pop`은 휴대폰에서 목록(레일 옆 359 px)보다 넓게 128 px 안쪽에 떠서 닫기 ×와 「정예」가 잘렸다 — 휴대폰 블록에서 왼쪽 40 px로 옮김(보이는 위치가 바뀜). 그 창의 닫기·「대기석에 추가」는 목록의 `.cxp__*`로 44 px, 스킬 줄 `.cxp__sk span`(28 px, 3 px 간격)과 단계·일반/정예 갈래 `.cxp__seg b`(27 px)는 24 px 바닥을 넘어 터치 칸 없음. 측정·장치: 844×390 터치 `measure` 실패 0, 이웃 누름 가져감 0(선택 메뉴는 상세 카드 탭 `.dart__tab`이 팀 목록을 가져가는 알려진 것 하나만).
- **오퍼레이터 설정 위 막대 한 높이·휴대폰의 보이는 높이**(관리자 결정 2026-12-22, 시안 둘 다 A; `css/screens/loadout.css`): 위 막대의 돌아가기·ⓘ·필터·…·「오퍼레이터 보유」·「빠른 설정」·내보내기·가져오기·전부 되돌리기·동기화 칩·빠른 설정 구간은 `--lo-bar-h` 하나(`max(.36rem, 28px)`, 허브 위 막대와 같은 값)를 쓴다. 카드 보기의 「오퍼레이터 보유」·「빠른 설정」은 필터와 같은 단추(`.lo-tbtn`, 왼쪽 아이콘 + 이름)이고 미보유가 있을 때만 목록 보기 탭과 같은 수 배지(`.lo-tab__n`)가 붙는다(③). 빠른 설정 구간은 `.lo-seg`, 고름과 「설정 확인」(진행)은 민트. 협동 브리핑에서 연 막대의 남은 시간 이름은 `overflow-wrap: normal`(한국어 팩의 `anywhere`가 글자를 한 자씩 세로로 세워 막대를 키웠음). 터치 화면에서 보이는 크기를 키우지 않는다(2026-12-19 규칙의 되돌리기): 칩·「조정한 것만 보기」·맹약 고르기는 `max(.4rem, 28px)`, 스킬·모듈 칸은 32 px에 간격 12(`.sp-coarse .lo-list --qg`; 칸마다 44×44), 구간 단추·줄 안의 잠재능력·육성도 고르기는 22 px에 보이지 않는 44 px 칸. 구간 단추의 칸은 위로만, 위에 눌리는 것이 있는 곳(육성도 줄·게임 내 수치 절·필터 창)은 아래로만, 위 막대에서는 가운데(`css/devices.css` 「touch targets」). 확인: 1920×1080·844×390·740×360 터치 `measure` 실패 0(아홉 상태), 844·740 이웃 누름 가져감 0.
- **휴대폰 터치 칸 — 채팅**(2026-12-21, 「디자인 원칙」의 터치 줄): 같은 목록(`css/devices.css` 「touch targets」)에 대기실 채팅 접기 `.chat__x`(위로만 — 아래 로그 첫 줄이 눌리는 줄이라 그 누름을 가져감)와 차단 단추 `.chat__block`(가운데로, 44 px; 이웃 눌리는 줄의 누름을 가져가지 않음을 확인)을 넣었다. **44 px에 못 미치는 것은 24 px 이상 + 측정 spec `tap.except`**: 차단 해제 `.chat__unblock`(24 px — 「已屏蔽」 줄이 눌리는 줄 둘 사이라 위아래로 넓히면 이웃 줄의 누름을 가져감), 진영 고르기 칸 `.chat__facs button`(111.8×28, 2열로 붙은 칸). 입력 줄(관리자 결정 2026-12-23, 터치 화면): 줄 높이 45 px(위 선 포함)에 보이는 칸은 진영 칩·입력·보내기 모두 28 px, 사이·좌우 8 px, 누름은 44 px — 칩·보내기는 같은 목록, 입력은 가짜 요소를 못 가져 입력 상자 자체가 44 px이고 위아래 투명 테두리 + 안쪽 선(`.sp-coarse .chat__input`, 초점은 민트 안쪽 선; 16 px 글자는 iOS가 확대하지 않게 유지). 입력 줄은 `--tap-*`를 되돌려(`.chat__form`) 판 안 모서리의 방향을 물려받지 않는다. 접힌 「채팅」 단추 `.chat-fold`는 글자 11 px, 보이는 높이 24, 누름 44이고, 낮은 화면은 아래로만(위에 나가기 단추), 태블릿은 위로만(아래 「오퍼레이터 설정」) 넓힌다. 재발 방지: `test/ui/devices.e2e.test.js` 「touch areas never take a neighbour's press」가 판 안 열린 채팅·접은 대기실 채팅도 본다.
- **휴대폰 터치 칸 — 소통 판 탭**(관리자 결정 2026-12-23, `css/devices.css`): 낮은 터치 화면(높이 600 이하)에서 탭 「공식」·「유저」의 보이는 높이 24 px·글자 11 px(판이 1.3배라 `--ew-scale`로 나눔), 누름은 아래 이모트 칸까지 27 px. 위는 팀 목록이라 P3 단추를 더 가리는 것은 괜찮다(844×390에서 33, 740×360에서 18 px 남음). 태블릿은 보이는 크기를 두고 누름만 위 19 px·아래 이모트 칸까지(약 37 px). 둘 다 44 px에 못 미쳐 측정 spec `tap.except`.

## iPhone 전체 화면 안내 (2026-10-10, 관리자 요청)
- 증상: iOS Safari 가로 모드에서 주소창·탭 막대가 사라지지 않는다. 원인: iPhone Safari에는 요소 전체 화면 API가 없고(전체 화면 버튼은
  `device.js`가 숨김), Safari는 사용자가 문서를 아래로 스크롤할 때만 막대를 접는데 우리 페이지는 스크롤이 없다(`theme.css` html·body
  `height: 100%`, body `overflow: hidden`, `.screen` absolute). 페이지 코드로 막대를 숨길 방법은 없다(`scrollTo`로는 안 접힘).
- 처리(관리자 결정 2026-10-10 「홈 화면에 추가하라고만, iOS 사파리 유저에게만」): 타이틀 로그인 상자 아래 안내 한 줄 「전체 화면으로 즐기려면
  Safari에서 「공유」 → 「홈 화면에 추가」…」(`index.html` `apple-mobile-web-app-capable`로 홈 화면 아이콘은 막대 없이 열림). iPhone·iPod의
  Safari 자체일 때만(`device.js isIosSafari` — 이 파일의 유일한 UA 판별: 다른 iOS 브라우저와 Safari를 가를 기능 감지가 없다), 홈 화면
  실행(standalone)에서는 안 뜸. Chrome·Firefox·Edge for iOS, 카카오톡·네이버 등 앱 내 브라우저, iPad(전체 화면 버튼 있음)는 제외.
  ✕로 닫으면 `sp.pref.fsNoteClosed`에 기억. (title.js·title.css, test/ui/devices.test.js)
- `[ASSUMED]` 홈 화면 실행에서 막대가 실제로 사라지는지, 안내 위치가 실기기 가로에서 가리는 것이 없는지는 iPhone 실기기 미확인.
- 남은 일: rem 배율이 `100svh` 기준이라 막대가 접혀도 UI가 커지지 않는다(`theme.css` html font-size) — 별건.

## 서버 재시작 예고 (2026-10-09, 관리자 결정)
- 관리자 결정(2026-10-09): 배포 때 바로 재시작하지 않고 30분 뒤에 재시작하며, 그동안 진행 중인 판·대기실에 30·10·5·3·1분 전 예고를 보낸다. 카운트가 끝나면 배포한다.
  공식 게임에는 없는 기능(우리 서버 운영용)이다.
- 서버 `server/local-restart.js` `RestartNotice`: `SIGUSR2`(`server/http/boot.js`, 서버 시작 전에 등록 — 처리기 없는 SIGUSR2는 프로세스를 끝내고, 시작 중에 온 신호는 시작 뒤에 읽는다)를 받으면 `SP_RESTART_FILE`(기본 `<tmpdir>/stronghold-restart`, 컨테이너는 tmpfs `/tmp`)에서
  분(`30`) 또는 `0`/`cancel`을 읽는다. 시작할 때와 `RESTART_MARKS_MIN` 30·10·5·3·1분 전에 hello를 마친 **모든 소켓**(타이틀·로비·대기실·판·관전)에
  `server.restart { inMs, mark }`, 취소는 `{ inMs: null }`. 카운트다운 중에 새로 접속하거나 다시 연결하면 `welcome.restart { inMs }`.
  `inMs`는 남은 시간이라 클라이언트 시계가 틀려도 맞다. 서버는 재시작을 직접 하지 않는다. 끝나고 10분이 지나도 재시작이 오지 않으면 취소로 본다.
  내부 `/healthz`에 `restartInSec`(없으면 null, 프록시 경유 응답에는 없음).
- 마지막 5분(`shared/constants.js RESTART_FINAL_MIN`, 관리자 제보 2026-10-09):
  - 새 판 시작 막기: `room.start`를 `ERR.RESTARTING`(「서버가 곧 재시작되어 지금은 새 시뮬레이션을 시작할 수 없습니다」)으로 거부. 이미 진행 중인 판은 그대로.
    `SP_RESTART_NO_START_MIN`이 있으면 그 분(0 = 막지 않음). (같은 날 앞서 「일단 구현만 해놓고 활성화하진 마」로 꺼 두었다가 이 결정으로 켬.)
  - 연결 띠(`ui/connBanner.js`): 「서버 재시작까지 m:ss · 진행 중인 시뮬레이션은 종료됩니다」(0이 되면, 그리고 재시작한 서버에 다시 붙는 동안에는 연결 끊김 문구 대신 「서버를 재시작하는 중입니다 · 재시작이 끝나면 페이지가 자동으로 새로고침됩니다」, 관리자 요청 2026-10-11). 판 밖 = 아래 가운데,
    판 안 = 라운드 캡슐 아래 한 줄(토스트는 그 아래로 밀림). 휴대폰 가로(844×390)에서도 한 줄.
  - 이 5분 동안은 토스트를 띄우지 않는다(5·3·1분 표시, 접속 때 토스트 모두 — 관리자 제보 2026-10-09). 서버는 5·3·1분에도 `server.restart`를 보내지만(남은 시간 갱신) 클라이언트가 토스트를 거른다.
- 클라이언트 `public/js/ui/restartNotice.js`: 그 전까지는 **토스트만**(관리자 제보 2026-10-09 — 처음 구현의 30분 내내 띠는 뺐다).
  5분보다 큰 `mark`(30·10분)마다 경고 토스트 「N분 후 서버가 재시작됩니다. 진행 중인 시뮬레이션은 종료됩니다」(6초), 카운트다운 중에 접속한 페이지는 welcome에서 남은 분으로 한 번(남은 시간이 5분보다 클 때만)
  (`ui.restartAt`로 이미 알던 페이지의 재연결은 다시 띄우지 않음), 취소되면 알던 페이지에만 「서버 재시작이 취소되었습니다」. 판 밖에서는 위쪽 가운데, 판 안
  (`html.sp-in-match`)에서는 라운드 캡슐 아래(기존 토스트 자리). 재시작 뒤에는 기존 흐름 그대로: `room.closed shutdown` → 재연결 → buildGuard가 새 빌드로 새로고침. 서버가 브라우저를 밖에서 새로고침시킬 방법은 없고 페이지가 스스로 한다. 카운트다운을 알던 페이지(`ui.restartAt`)가 `restart` 없는 welcome을 받으면 재시작이 끝난 것으로 보고(`onRestarted`) buildGuard가 60초 간격을 기다리지 않고 3초 간격으로 최대 4번 바로 확인한다(`burst()`, 두 번 연속 같은 새 빌드·판 중이면 대기 규칙은 그대로 — 관리자 요청 2026-10-11). 카운트다운 내내 끊겨 있던 페이지는 예전처럼 60초 확인으로 1~2분 뒤.
- 배포 쪽(배포 스크립트, 이 저장소에 없음): 이미지를 먼저 빌드하고(옛 컨테이너는 계속 서비스), 접속자가 있으면 컨테이너 안에서
  `echo 30 > /tmp/stronghold-restart && kill -USR2 1`로 카운트다운을 시작하고, 내부 healthz의 `restartInSec`가 0이 되면 컨테이너를 다시 만든다.
  접속자가 없으면 카운트다운 없이 바로 진행하고, 도중에 모두 나가면 앞당긴다. 실패하면 취소 공지를 보낸다.
- 방별 진행 상황(2026-10-09, 관리자 결정 「방별 진행 상황 정도면 충분해」·방 코드는 그대로 표시): 내부 `GET /healthz/rooms`(`server/local-rooms.js`, 프록시 경유는 404)가
  방마다 `{ code, mode, difficulty, phase, round, stageId, bossId, humans, connected, bots, spectators, ageMin, matchMin, awayMin }`를 준다(진행 중인 판 먼저, 라운드 높은 순).
  `awayMin`(2026-10-12)은 방의 마지막 사람이 연결을 잃은 뒤 지난 분(`lobby.js` onDisconnect의 `seat.awayAt`), 누가 연결돼 있거나 끊긴 시각을 모르면 `null`.
  배포 스크립트는 연결된 사람이 있거나 끊긴 지 10분이 안 된 방만 기다린다(관리자 결정 2026-10-12: 세워 둔 솔로 판은 연결 0, 잠깐 끊긴 판은 곧 돌아옴).
  카운트다운 동안 이 목록을 「ABCD 협동 극한 R7 휴식 기간 · 사람 2(접속 1) 봇 2 · 판 23분」(끊긴 방은 「· 끊긴 지 3분」을 덧붙임)처럼 보여 준다.
  지금 상태만 보여 줄 뿐 로그에는 남기지 않는다(판 결과는 `[stats]` 줄).
  확인: `test/local-patch-rooms.test.js`(실제 서버·실제 Match로 대기실·판 시작 뒤 목록, 프록시 헤더면 404).
- 확인: `test/local-restart.test.js`(시점·취소·만료는 가짜 타이머, 실제 서버의 방송·welcome·healthz·판 시작 거부, 실제 프로세스에 `SIGUSR2`, 클라이언트 토스트 조건).
  Chrome(로컬 서버 + `SIGUSR2`): 로비 30분, 정비 화면 10분 토스트(전투 중 5분 토스트는 그 뒤 뺌), 협동 판(AI 3명) 정비·전투·휴대폰 가로에서 5분 띠 위치 확인(2026-10-09).
  띠는 보드 배치 칸·상점·팀원 목록·준비 완료 버튼을 가리지 않는다 [관리자 화면 미확인].

## 무중단 배포 — 서버 세대 (2026-10-14, 관리자 결정)
- 관리자 결정(2026-10-14): 배포가 진행 중인 판을 끊지 않는다. 옛 서버는 그 위에서 돌던 판이 끝날 때까지 남고(드레인), 새 손님은 처음부터 새 서버로 간다.
  같은 날 정한 것: 옛 서버는 **스스로** 끝난다(상한 3시간 — 2시간 30분에 남은 판에 위 「서버 재시작 예고」 30분 카운트다운), 세워 둔 판(연결 0, 끊긴 지 10분 이상)은 기다리지 않는다(위 절의 2026-10-12 규칙과 같음),
  옛 서버의 대기실은 닫고 새로고침 안내(3초 뒤 자동), 같은 브라우저의 다른 탭이 옛 서버에서 판 중이면 그 판이 끝날 때까지 기다린다.
  30분 재시작 예고는 예비로 남는다(이 기능이 없는 서버에서 넘어오는 첫 배포, 상한, 급한 배포). 공식 게임에는 없는 기능(우리 서버 운영용)이다.
- 서버 `server/local-generation.js` `Generation`: `SP_GEN`(짧은 이름, 예 `a`/`b`)이 없으면 아무것도 하지 않는다(로컬·`npm start`는 지금과 같음).
  상태 `standby`(떴지만 새 손님 없음) → `accept` → `drain`(되돌릴 수 없음). 시작 상태 `SP_GEN_START`(기본 accept). 바꾸기는 재시작 예고와 같은 `SIGUSR2` + 파일, 파일에 `accept`·`drain`·`standby`.
  - 쿠키: 페이지(`/`, `*.html`) 응답에 `sp_gen=<이름>`(1일, `SameSite=Lax`, 프록시가 https면 `Secure`). 리버스 프록시가 이 쿠키와 `?gen=`으로 요청을 그 세대로 보낸다(배포 쪽, 이 저장소에 없음).
  - `GET /healthz/accept`: accept면 200, 아니면 503(프록시의 새 손님 헬스체크, 프록시 경유로도 답함 — 예/아니오뿐). `/healthz` 내부 `gen`·`genState`, 프록시 경유 `gen`·`draining`. welcome `gen { id, state }`.
  - drain이 되면: 진행 중인 판이 없는 방(대기실)을 모두 `room.closed {reason:'newVersion'}`으로 닫고(새 서버에 넘겼으면 `moved: true` — 그때 끊겨 있던 사람도 옛 서버에 다시 붙을 때 같은 표시로 받는다, 아래 「대기실 넘기기」), 랜덤 매칭 대기열을 비우고, 모든 소켓에 `server.gen { id, state }`.
    `room.create`·`join`·`spectate`·`queue`·`queueAccept`와 판 시작(`room.start`, 재투표 새 판, 매칭 완성)은 `ERR.NEW_VERSION`(「새 버전이 나왔습니다. 페이지를 새로고침해 주세요」).
  - 끝내기: 15초마다 「이 서버가 필요한 방」을 센다 — 진행 중인 판은 연결된 사람이 있거나 마지막 끊김이 10분 미만(끊긴 시각을 모르면 판 60분 미만),
    드레인 중에 판이 끝난 방은 정산 화면을 위해 연결된 사람이 있는 동안 10분까지. 0이면 SIGTERM과 같은 정상 종료(exit 0 — 배포 쪽은 컨테이너를 정상 종료 때 다시 띄우지 않는 정책으로 둔다).
    150분에 아직 있으면 30분 재시작 예고를 걸고, 0이 되면 끝낸다(최대 180분).
- **대기실 넘기기**(관리자 결정 2026-10-17: 업데이트로 새로고침된 대기실 사람들을 새 버전의 같은 대기실로 다시 모은다): 서버 `SP_GEN_HANDOFF_DIR`(두 슬롯이 같이 쓰는 폴더, 없으면 넘기지 않음 — 1.4.6까지와 같음).
  드레인하는 서버는 닫는 대기실마다, 그리고 드레인 중에 판이 끝나 대기실로 돌아온 방마다 파일 하나(`<세대>-<ms>-<방 코드>.json`, 0600)에 방을 적는다 — 방 코드·모드·난이도·규칙 모드·「AI 팀원 마지막 선택」·방장·좌석(AI 포함)·관전석, 사람마다 재접속 토큰(`Lobby.roomSnapshot`).
  다른 서버는 모르는 토큰으로 hello가 오면 그 폴더에서 그 토큰이 든 파일을 찾아(`HandoffInbox`, 폴더가 바뀌었거나 2초 지났을 때만 다시 읽음) 지우고 방을 다시 세운다(`Lobby.adoptRoom`):
  같은 방 코드(새 서버에 이미 있으면 새 코드), 같은 방장·좌석·AI 좌석, 준비는 풀림, 사람은 모두 끊긴 상태로 **3분** 동안 자리를 지킨다(보통 대기실 끊김은 60초 [ASSUMED] — 휴대폰 백그라운드 탭의 새로고침이 늦음).
  그 hello는 재접속처럼 자리를 이어받고(같은 playerId), 다른 사람들도 새로고침 뒤 자기 토큰으로 돌아온다. 30분 넘은 파일은 읽지 않고 지운다. 드레인 중인 서버는 받지 않는다.
  드레인 중에 판이 끝난 방은 정산 화면 때문에 옛 서버에도 남지만, 정산을 마치고 옮겨 온 사람부터 새 서버의 같은 방으로 모인다.
- 클라이언트 `public/js/ui/generation.js`: welcome의 `gen`을 기억해 웹소켓 재연결(`/ws?gen=`)과 buildGuard의 `/healthz?gen=`에 붙인다(탭마다 자기 세대; 쿠키는 브라우저 전체).
  `server.gen drain`·draining welcome·`room.closed newVersion`·`NEW_VERSION` 오류를 받으면 닫을 수 없는 창 「서버가 새 버전으로 업데이트됩니다」(「곧 페이지가 자동으로 새로고침됩니다」, 대기실을 넘겼으면 「대기실도 그대로 새 버전으로 옮겨집니다」, 못 넘겼으면 「대기실은 새 버전으로 옮기지 못합니다. 새 버전에서 방을 다시 만들어 주세요」, `public/js/ui/updateNotice.js`), 3초 뒤
  쿠키를 지우고 새로고침(→ 새 서버). 닫힌 대기실은 넘겼든 못 넘겼든 그동안 화면에 그대로 두고 토스트를 띄우지 않는다(관리자 결정 2026-10-17: 창과 토스트가 겹쳐 토스트가 창 뒤로 흐려졌다 — 안내는 창 문구로만). 판 화면(정산 포함)이면 창 없이 판이 끝날 때까지 기다리고, 끝나면 같은 창을 띄워 3초 뒤 옮긴다
  (관리자 결정 2026-10-17: 판 내내 남는 띠가 플레이·관전을 가린다 — 옛 서버가 그 판을 끝까지 돌리니 플레이어가 할 일이 없다. 1.4.5까지는 buildGuard의 「서버가 업데이트되었습니다. 이번 시뮬레이션이 끝나면 새로고침합니다」 띠를 판 내내 띄웠다).
  옮기기 전에 BroadcastChannel `sp-gen`으로 다른 탭에 묻고, 같은 세대에서 판 중인 탭이 있으면 쿠키를 그대로 두고 「다른 탭의 시뮬레이션이 끝나면 자동으로 새로고침됩니다」로 10초마다 다시 묻는다.
  새로고침 직전 sessionStorage `sp-gen-moved`에 옛 버전과 방에 있었는지를 남기고, 새로고침된 페이지는 새 서버가 답한 뒤 1.5초에 창 「새 버전으로 업데이트되었습니다」를 띄운다
  (관리자 결정 2026-10-17: 그냥 새로고침만 되면 연결이 끊긴 것으로 보인다): 「서버 업데이트: v옛 → v새」(같은 판이면 「서버가 최신 버전으로 업데이트되었습니다」), 방에 있었으면
  「대기실을 그대로 새 버전으로 옮겼습니다」 또는 「대기실을 옮기지 못했습니다. 방을 다시 만들거나 참가해 주세요」(옮기는 것은 「대기실」, 다시 할 일은 버튼 이름 「방 만들기」·「방 참가」대로 「방」 — 관리자 결정 2026-10-17), 버튼 「업데이트 내용 보기」(로비의 업데이트 기록 창)·「확인」. 판 화면 위에는 띄우지 않고, 5분 넘은 기록은 버린다.
  토스트 「새 버전이 나왔습니다. 새 버전에서 방을 다시 만들어 주세요」는 세대 없는 서버의 페이지에만 남는다. 새 세대에서 옛 세대 방 코드를 넣으면 「방 없음」(관리자 결정 2026-10-14: 옛 쪽 안내로 충분 — 넘긴 방은 같은 코드로 새 세대에 있다).
  (1.4.6까지: 대기실은 닫기만 하고 아래쪽 연결 띠 「새 버전이 나왔습니다 · 곧 페이지가 자동으로 새로고침됩니다」 3초 뒤 새로고침, 새로고침 뒤 안내 없음. 연결 띠는 이제 「다른 탭의 시뮬레이션이 끝나면 자동으로 새로고침됩니다」만.)
- 로비·대기실 화면의 토스트(이 화면들의 모든 토스트)는 화면 위 가운데가 아니라 위쪽 바(`.topbar`, 대기실은 더 높음) 바로 아래에 뜬다(`html.sp-topbar`·`sp-topbar-tall`,
  관리자 제보 2026-10-17: 위쪽 바의 화면 제목을 덮었다). 1280×800·844×390 로비·대기실에서 확인(2026-10-17).
- 확인: `test/local-generation.test.js`(기다릴 방 판단, 150·180분, 실제 서버의 쿠키·`/healthz/accept`·welcome·거부·대기실 닫기·판 유지, 실제 프로세스의 `SIGUSR2` 단어와 exit 0, 페이지의 3초·판 대기·다른 탭 대기;
  대기실 넘기기: 실제 서버 둘이 폴더를 같이 써서 방 코드·방장·AI·규칙·준비 풀림·같은 playerId·파일 0600과 삭제·넘긴 방에서 판 시작, 판이 끝난 방, 30분 넘은 파일, 새로고침 기록과 창 문구).
  2026-10-17 리허설 경로판(Caddy + 슬롯 컨테이너 둘, 폴더 공유)에서 Windows Chrome 두 탭으로 대기실(방장·손님·AI) → 드레인 → 「업데이트됩니다」 창 → 새로고침 뒤 같은 방 코드·좌석·같은 playerId, 쿠키 b, 「업데이트되었습니다」 창·업데이트 내용 보기, 휴대폰 가로(844×390) 두 창 확인.
  판 화면이 판 끝까지 기다리는 것·다른 탭 대기 띠는 브라우저와 실제 프록시로 아직 [실제 판 이상 없음 2026-10-28].

## upstream 0.2.1·0.2.2 이식 — UI (2026-10-09)

upstream v0.2.0 이후 UI 수정(비공개 비교 기록). 첫 묶음 15건은 대부분 upstream 버그 수정을
그대로 받은 것이고, 우리 규칙과 맞물리는 것만 적는다.
- 준비 완료 시 상점 접기(`7c962241` ← `7fb41f4f`, 관리자 결정 2026-10-09: 공식도 준비 완료 때 상점이 접힌다 — 관리자의 공식 화면 스크린샷,
  「준비 완료, 시뮬레이션 대기 중」 띠 + 대기석만). 지금은 접기만 하지 않고 잠근다 → 「접힌 상점」 「잠긴 상점」.
  공식 모양 접기 상자(상점 화면 「접기 상자」)는 그 접힌 상태를 따른다. 「준비 완료, 시뮬레이션 대기 중」 띠 자체는 아직 없다.
- 공용 `Modal` 포커스 가두기(`b0718c38` ← `e2503c7f`): 맨 위 대화상자 안에서만 Tab이 돌고, 밖으로 나간 포커스는 첫 버튼으로 돌아온다(가이드가 위에 열려 있으면 양보).
  채팅 패널(z-index 6–40)·디버그 패널은 `.modal` 배경(z 80) 아래라 대화상자가 열린 동안 클릭으로 포커스를 못 가져간다 [추정, CSS로만 판단].
- 방향 선택 중 Enter(`8fb22cca` ← `a1bc37ed`): 공식 선택기(`placeArt.js` `PlaceWheelArt`)의 ✕도 `.fwheel__cancel`이라 `facingEnter`가 두 그림 모두에 맞는다.
  선택기가 열리면 루트가 포커스를 가져가고 테두리는 그리지 않는다(`.fwheel:focus-visible`).
- 진단 복사(`57dd2e62` ← `3f884412`, 관리자 결정 2026-10-09): 설정 → 「문제 제보」. 안내 주소와 PLAYING.md §12는 upstream이 아니라 우리 저장소
  `LazyDeltaLima/Myeongto-Replica/issues`(관리자 결정 2026-10-09).
- 선발 선택 창 테스트(`4c41ab62`·`cafff52f`)는 우리 5명(아스카론·왕)과 필터 칩 없는 선택 창(관리자 결정 2026-10-07)에 맞춰 고쳐 넣었다.
- 브라우저 e2e(`SP_E2E=1`)로 들어온 테스트(`mock` `settings-entry` `diy` `facing` `modal` `loadout` `i18n` `ready-fold`) [실제 판 이상 없음 2026-10-28].

### 두 번째 묶음 — 잠재·练度 UI, 통계 페이지 등

upstream UI 12건 + `66297106`의 테스트 조각(관리자 결정 2026-10-09). **upstream 커밋 순서로** 이식했다(뒤 커밋이 앞 커밋 문맥을 전제): `41fd3c7e` →
`c623550f` → `438a6b52` `51e0e60b` → `0ca2a9c2` → `56a7b918` → `7a0937e3` `519f04e2` `dc336f24` `4f8f5d2a` `9f36db32` `4d63e9d5`.
- 맹약 팝업의 선발 행(`70f7ea01` ← `41fd3c7e`, 관리자 결정: 공식도 사기 전부터 맹약 목록에 흐리게): 「自选」 태그는 없다(`upstream.md` 「0.2.0 병합」).
  우리 선발 다섯은 맹약이 하나씩이라 upstream의 「두 맹약에 다 나오는」 경우가 없다 — 테스트를 赤刃明霄陈(炎)·阿斯卡纶(无)로 바꿈.
- Touch·预备干员-医疗 카드(`bfb6d39c` ← `c623550f` UI 부분): 공식 모양 카드 `ChessDetailArt`는 `ChessDetail`의 블록을 그대로 쓰므로
  恳切福音 아래 PRTS 정정 줄도 공식 모양에서 나온다.
- 통계 페이지(`c9dc046b` ← `438a6b52`, `c7e31c1d` ← `51e0e60b`, 관리자 결정): upstream 화면 그대로(공식 모양은 나중). 결산 다시 보기
  (`ResultView` `quiet`)는 정산 효과음과 우리 결과 음성(`playMatchEndVoice`)을 둘 다 내지 않는다. 대기실 윗줄은 「统计」 다음에 우리
  설정 버튼, 로비에서는 오른쪽 끝 닉네임 칩(`me-chip`, 끝에 차트 표시)이 통계 입구(관리자 결정 2026-10-13; 타이틀·대기실 버튼은 그대로). 판 기록의 마지막 칸은 「정산 보기」 버튼(누르는 곳은 지금처럼 행 전체, 행에 올리면 버튼이 채워짐), 다시 볼 수 없는 판은
  흐린 글자로 이유(「정산 없음」 중도 퇴장 · 「요약만」 최신 30판 밖)(관리자 결정 2026-10-13). PLAYING.md는 우리 §12 「反馈问题」가 있어 통계가 **§13**. 서버가 끝낸 판은 기록하지 않는다(「본판 정보 다시 뽑기」도 이 규칙). 게임 중 재시작 투표로 끝난 판은 중도 퇴장으로 기록한다(이 파일 「게임 중 재시작 투표」).
- 상세 카드 공격 범위(`121d801f` ← `0ca2a9c2`, 관리자 결정): 정비 중 「선택한 기물 범위」 효과를 대체한다. 우리도 탭이 카드를 여므로 정비 중
  범위 표시는 그대로. 같은 `SEL_RANGE` 그룹이라 3D 판은 공식 `tileOverlay` 줄무늬. upstream 테스트의 自由的杰西卡(우리에게 없는 선발 kit)
  경우는 실제 전투(能天使, `unitStatsEntry` `dir`) 경우로 바꿈.
- 교편 3택 클라이언트(`6205800d` ← `56a7b918`, 관리자 결정): 개인 선택에는 「轮到你」(`YourTurn`)를 띄우지 않는다 — `normalizePersonalChoice`가
  `turn` = 자신이라 `useTurnFlash`에서 `personal`을 뺐다. 안내 「从候选中选择一项战术特训」은 `is-personal`(upstream `is-mine`은 우리
  phase-art CSS가 숨기고 game-panels.css가 차례 표시로 깜빡임). 공식 개인 선택 화면 캡처는 없다 [추정: 제목·안내 배치는 upstream대로].
- 잠재·练度 UI(`065019ca` `90d6379d` `dd650a42` `24e43a05` `d1f72488` ← `7a0937e3` `519f04e2` `dc336f24` `4f8f5d2a` `9f36db32`): upstream에 없는
  우리 카드 두 곳도 맞춤 — 공식 모양 카드 `ChessDetailArt`(수치 줄을 스스로 계산)가 `cultOpts`를, 배치 중 카드(`dart-placing`)가 `ops`를
  받는다. 한국어: 潜能 = **잠재능력**, 练度 = **육성도**(공식 KR 클라이언트 「练度和潜能均为…」 → 「육성도와 잠재능력은…」), 未精英化 /
  精英阶段n = 비정예화 / n차 정예화. 「特许干员」 = 특별 허가 오퍼레이터 [추정: KR 표기 근거 못 찾음]. 우리 선발 풀에는 프로토타입이 없어
  (2026-10-07) 「原型干员没有潜能与练度」 줄은 우리 데이터로는 나오지 않는다. 선발 카드 수치 = 전투 합성(维什戴尔 潜能1 583 / 25, 潜能6 615 / 23).
- 고른 스킬 테두리(`963f5584` ← `4d63e9d5`, #398): 첫 묶음에서 넘긴 CSS 1줄 — 로컬 클라이언트 그림 `image_skill_select_outline`이 있을 때만 보임.
- 실제 경기 경로: `test/ui/ui2-real-match.test.js`(`54a1f5ac`) — 교편 제안(서버 m.private) → 클라이언트 선택지 → 준비 거부 → `g.choice` →
  준비 완료, 그리고 `m.private.ops`로 만든 카드 = 같은 판의 전투 수치(팀원 정찰 유닛도). 브라우저 e2e(`SP_E2E=1`: `stats` `inspect-range`
  `mock` `playtest2.real` `loadout*` `teammate-loadout`) [실제 판 이상 없음 2026-10-28].

## 통계 기록의 자리 수 (2026-11-18, 관리자 제보)
- 통계 기록 한 판이 담는 플레이어 줄의 상한(`public/js/ui/stats.js MAX_PLAYERS`)은 게임의 가장 큰 방(`shared/constants.js LARGE_SEATS`, 8인 협동)을 그대로 쓴다.
  예전 상한 6(4인 게임 때 값)은 8인 판의 7·8번 자리를 잘랐고, 그 자리가 본인이면 `selfRowOf`가 다른 사람 줄로 넘어가
  판 기록·전략 통계·결산 다시 보기가 남의 전략(제보: 덕로드를 골랐는데 두요야)과 수치를 보였다. 실시간 결산 화면은 결과를 그대로 그려 잘리지 않았다.
- `selfId`가 있는 기록은 그 줄만 본인으로 본다. 예전 상한으로 저장돼 본인 줄이 없는 기록은 본인 줄 없음(전략·수치 집계에서 빠짐, 잘린 줄은 되살릴 수 없음).
- 재발 방지: 원인 제거 — 상한은 `LARGE_SEATS`를 읽음; `test/ui/stats.test.js` 「an 8-player co-op settlement keeps every seat」.

## upstream 0.2.3 이식 — UI (2026-10-11)
- 대화 상자 안 복사(`8a8db0eb`, GitHub #433): 클립보드 API가 없을 때(LAN) 쓰는 textarea 대체 경로가 모달 포커스 가두기 안에서 선택을 잃어
  「복사됨」인데 실제로는 안 되던 것 → textarea를 열린 모달·안내 안에 두고, 포커스와 전체 선택을 확인한 뒤에만 복사, 성공·실패 모두 정리하고 포커스를
  돌려준다. 실패하면 원래의 손 복사 화면. 브라우저 테스트 `test/ui/modal.e2e.test.js`(SP_E2E) [실제 판 이상 없음 2026-10-28].
- 렌더러를 못 불러온 토스트 문구(`708caf7d`): `sim.md` 「upstream 0.2.3 이식」.
- 공개 이슈 #1 「AI가 내 진영 피하기」: 팀원 주력 핵심 맹약에 −6을 주는 지금 규칙(`server/match/bot.js`)으로 충분하다(관리자 결정 2026-11-05).
- AI 팀원 구매 양보(`f3658a0d` 중 `server/match/bot.js`, upstream PR #407, 관리자 결정 2026-10-11): 공식 규칙이 아니라 AI 휴리스틱(`feat`).
  5·6단계 공용 카드(정예·선발 제외)의 맹약이 살아 있는 다른 팀원의 시작 전략(`gd.bandBondIds`, 모드가 끈 맹약 제외)과 겹치면 구매 점수 −18.
  사람·AI 팀원 같게, 여럿이어도 한 번, 재고를 잡아 두지 않고 바로 되는 자기 합성은 그대로. `[ASSUMED]` 점수 크기.
  확인: `test/match/bot-smarter.test.js`(upstream 두 사례). golden `coop2-NORMAL-14-standins`가 움직인다.
  - 시작 전략 예약(upstream `e376f254` + `3f18347f`, upstream #514, 관리자 결정 2026-10-17, `git cherry-pick -x`): 살아 있는 다른 팀원이 고른 전략의 맹약은
    배치 전부터 AI의 전략 선택(`botPickBand`, 같은 맹약 전략은 가중치 0)과 주력 맹약 계획(`bondPlan`, 팀원 주력 맹약처럼 −6)에서 피한다. 그 팀원이 탈락하면
    풀린다. 같은 AI 휴리스틱(`feat`). 확인: `test/match/bot-smarter.test.js`(upstream #514 두 사례).
  - 홀로 선 가드 옮기기(upstream `0a09b5d6`, PR #452, upstream #315, 관리자 결정 2026-10-17, `git cherry-pick -x`): 배치를 다 짠 뒤 적 길 위의 자기 칸 사거리
    가드(`rangeGrid` 1칸)가 아군 화력 엄호 밖이면, 그 가드 칸과 들어오는 지상 경로마다 앞 칸을 함께 치는 아군이 있는 빈 합법 길 칸으로 옮긴다(경로마다 다른
    아군이어도 됨, 노출 점수가 줄지 않을 때만 `[ASSUMED]`). 확인: `test/match/bot.test.js`(upstream 세 사례 — 두 갈래 경로 사례는 우리 전투 엔진이 upstream과
    달라 같은 배치에서도 100초에 방패병 하나가 지나가므로 「세 마리 처치」 대신 계획이 보장하는 엄호를 확인, 바꾸기 전에는 실패). golden `matches` 18개가 움직인다.
  - 막는 메딕·구매 추정·리허설(upstream `ed44ce4d`, upstream #577·#315, upstream PR #606·#607·#608의 생각, 관리자 결정 2026-10-17, 손 이식): (1) 저지하는 메딕은
    길 밖 칸 → 아군 화력이 그 칸과 들어오는 지상 경로마다 앞 칸을 함께 치는 길 칸 → 아무 합법 칸 순(가드 옮기기와 같은 `supportedContact`), 보스 라운드는 넓은
    치료 범위 먼저·같은 점수면 다른 메딕이 아직 안 덮은 아군 DPS. (2) 구매 추정(`lineupScore`)이 실제 빈 손패 칸 수만큼만 빠지는 판 기물을 손패로 셈하고, 살 카드의
    칸을 먼저 잡고, 1e-9 안의 동점은 싼 카드, 배치 상한보다 많이 가졌을 때만 미리 판다. (3) 리허설은 진짜 정비 입력(`Match._normalOpts`: 전투 시작 효과·鸭爵 적
    교체·팀원 메딕·판 시드·전투 중 층 획득)으로, 후보마다 메타 RNG 복제(`rng.clone`)와 떨어진 사본(`server/match/preview.js previewPlayer`·`previewContext`: 읽기만
    복사해 주고 쓰기는 아무것도 안 함, 오류는 판 진단에 안 들어감) — 진짜 판·손패·방향·더티 표시를 건드리지 않는다. 모두 `[ASSUMED]` AI 휴리스틱(`feat`).
    받지 않은 것: upstream 플러그인(스크립트 예산·DSL) 테스트 둘. 우리 엔진에서 같은 승부가 안 나는 upstream 테스트 하나(鸭爵·팀원 메딕 리허설 비교)는 칸을
    9,9 → 11,7로 바꿈. 확인: `test/match/bot.test.js`·`bot-smarter.test.js`·`test/sim/core.test.js`(`rng.clone`)·`test/golden-standins.test.js`(새 golden
    `coop2-NORMAL-1-unowned-roster`: 일반 오퍼레이터를 하나도 안 가진 자리). golden `matches` 16개가 움직인다.
- AI 팀원 표정 반응(`f3658a0d` 중 `server/match/botEmotes.js`, upstream PR #444, 관리자 결정 2026-10-11): 공식에 없는 기능(`feat`), 서버만.
  사람과 AI가 섞인 판에서만, 기존 `m.emote`(공식 36개 화이트리스트·1초 쿨다운) 그대로. 기본 켜짐, `SP_BOT_EMOTES=0`이면 모든 진입점이 꺼진다.
  사람의 표정에 쿨다운이 아닌 AI 하나만 답함(고마워·미안해 → 没问题, 合作愉快 → 고마워 등 upstream 표), 현상 수배 카드를 고르면 思考,
  연합 방어 도우미가 되면 合作愉快, 결산 때 라운드마다 한 번(이번 라운드 격파 1위 → 欢呼, 누수 → 害怕, 무손실 → 酷, 보상 → 고마워),
  한 라운드 세 번째 합성 때 害怕 한 번, 진짜 플레이어의 선물(CHAR_GIFT)을 받으면 그 플레이어에게 고마워. 난수·타이머·게임 결정에 손대지 않는다.
  우리 쪽 차이: (1) 사람이 **유저 그림 탭**(`shared/emote-art.js`)으로 보낸 표정에도 그 id대로 답한다(관리자 결정 2026-10-11 — 처음 이식은 답하지 않게 했음).
  AI의 답은 늘 공식 그림. (2) upstream은 연합 방어 시작 반응을 서버 전투 경로(`startUnite`)에만 달아 기본값 `SP_COMBAT=client`에서는
  안 나왔다 — 클라이언트 전투 경로(`_startUniteClient`)에도 단다. `[ASSUMED]` 반응 고르기는 사회적 휴리스틱.
  확인: `test/match/bot-emotes.test.js`(upstream 사례 + 유저 그림에도 답하는 사례) [실제 판 이상 없음 2026-10-28].
- 닫은 창의 판 복구(「恢复本机对局」, `f3658a0d` + 경쟁 조건 수정 `ba5b998a`, upstream GitHub #431, 관리자 결정 2026-10-11): 공식에 없는 기능(`feat`).
  같은 브라우저에서 판을 하던 창을 닫아 버렸을 때, 다른 창의 타이틀 아래쪽(저작권 줄 왼쪽)이나 로비 머리(「설정」 왼쪽)의 「이 기기의 판 복구」 →
  저장된 자리(닉네임 · 동맹 코드)를 골라 그 창에서 다시 접속한다. 복구할 것이 없으면 버튼이 없다. `public/js/net.js`·`ui/resumeMatch.js`는 upstream 그대로.
  - 신원: 서버가 준 토큰(`sp.tokens` 최근 4개)만, 닉네임·IP로는 찾지 않는다. 아직 살아 있는 창(새로고침·초기화 중 포함)의 자리는 빼앗지 않는다
    (BroadcastChannel로 묻고, 서버 쪽은 `hello.noReplace`/`claimAt` → `SESSION_IN_USE`). BroadcastChannel이 없는 브라우저는 복구하지 않는다.
  - 우리 재접속 규칙과의 관계: 서버 재접속 창(협동 10분, 솔로 판 24시간 `singleReconnectTime`)은 그대로이고, 복구는 그 창 안에서 같은 토큰으로
    다시 들어가는 것뿐이다. 우리는 나가기 창에 「暂离」가 없어 나가면 자리를 포기하므로(README 기능 목록), 이 창이 방을 떠나면
    (「放弃模拟」·「离开同盟」·자리에서 빠짐) 복구 목록에서 지운다(`main.js` 스토어 구독 — upstream은 로비 복귀·새 세션 때만 지워, 포기한 자리가 목록에 남았다).
  - 버튼 자리: 공식 위수협약 UI 작업(아래 「공식 위수협약 UI」)은 판 안 화면이라 겹치지 않는다. upstream이 같이 넣은 설치 버튼(PWA)은 넣지 않는다(「iPhone 전체 화면 안내」의 결정: 홈 화면 안내만).
  - 확인: `test/client-static.test.js` 「explicit local match recovery」(살아 있는 창 보호·닫힌 창 복구·동시 복구·새로고침 중·welcome 전 저장 안 함),
    `test/client-identity-handshake.test.js`(실제 클라·서버 hello 처리, 늦게 온 welcome). upstream 브라우저 테스트(`followup-023.e2e`)는 가져오지 않았다 [실제 판 이상 없음 2026-10-28].
  - **다른 창이 쥔 자리 가져오기** (관리자 결정 2026-10-25, 제보 「휴대폰에서 튕긴 뒤 재접속이 안 된다」): 같은 브라우저의 다른 창이 아직 자리를 쥐고 있으면
    새 창은 지금까지 말없이 새 플레이어가 됐다(서버 기록: 자리는 「연결됨」인데 새 창은 `token not known, new session`). 이제는
    ① 창 사이 선택에서 가장 최근 자리를 잃었거나 ② `SESSION_IN_USE` 거절이 재시도(2·4·8초) 뒤에도 남으면, 복구 창이 그 자리로 저절로 열려
    「이 시뮬레이션은 이 브라우저의 다른 창에서 진행 중…」과 「이 페이지에서 계속」을 보인다. 누르면 `hello.takeover`로 자리를 가져오고 다른 창은
    4001(「다른 페이지에서 같은 계정으로 접속해…」)로 끊기며, 그 창은 welcome 시각을 버려 새로고침해도 자리를 되찾지 않는다(그 창의 「이 페이지에서 계속」을
    누르면 되찾는다). 누르지 않으면 아무것도 빼앗지 않는다.
  - **잠든 소켓**: 서버는 거절할 때 쥔 소켓에 ping을 보내고, 1.5초 넘게 지난 다음 hello 때까지 답이 없으면 그 소켓을 죽은 것으로 보고 새 창에 넘긴다
    (잠든 휴대폰은 소켓이 열린 채 아무 답도 안 한다 — 10-24 사례는 거절 0.2초 뒤에 옛 소켓이 끊겼다). 서버 로그 `took the session over` /
    `replaced a socket that did not answer a probe`.
  - 확인: `test/connection-log.test.js`(실서버: takeover, 답 없는 소켓은 교체·답하는 소켓은 계속 거절), `test/client-identity-handshake.test.js`
    (재시도 세 번 뒤에만 오류, 새 창의 가져오기·옛 창 새로고침이 되찾지 않음) [실제 판 이상 없음 2026-10-28].

## 누수 때 위 HP 숫자 (2026-10-11, upstream #479, 관리자 결정 「위 방향대로 고쳐」)
- 전에는 적이 파란 문에 들어가면 위 HP 숫자가 바로 `lp − 대기 손실`(빨간 글자)로 내려가고 옆에 「−N」이 붙었다(user playtest #3 item 2).
  공식 클라는 숫자를 깎지 않는다 → 숫자는 정산된 LP 그대로, 「−N」만 늘어나고, 정산된 `m.private`가 오면 새 LP(`ui/hud.js liveLp` `shown` = lp,
  `LpTower`는 `value`를 그대로, 빨간 숫자 CSS 삭제). 팀 칸(`teamPanel.js`)도 같은 `LpTower`라 같이 바뀐다.
- 근거(EN 공식 클라, 관리자 노트 「#479」 + 이번 확인):
  `AutoChessHUDStageInfoModel.UpdateData`는 큰 숫자에 `ScenePlayerData.hp`(보스전은 `bossRoundModel.playerTotalHp`)를,
  「−x」에 `AutoChessBattleStatusDataModel.lostHpDisplay`(= 지금 라운드 상태의 값)를 넣고, 보스전이 아니면 `actData`의 한 값
  (라운드 상한으로 봄 [추정])으로 자른다. `_RenderStatus`에 `hp − lost` 계산이 없다. `_loseHpGrp`는 `lostHpDisplay > 0`일 때만 보인다.
- 보스전(최종 공세·은밀한 핵심): 큰 숫자는 그 보스 단계를 처음 본 때의 합산 LP로 고정, 「−N」 = 그 뒤로 줄어든 팀 LP(누수·초과 시간 감소 모두,
  상한 없음 — 클라 `BossBattleRoundStatus.lostHpDisplay` = `playerTotalHp − battleTeamHp`, 보스전은 상한 분기를 건너뜀). `ui/hud.js bossLp`.
  전투 중 재접속하면 그때 본 값부터 [ASSUMED]. 툴팁 「全队目标生命值 {lp}：本场战斗已损失 {pending} 点，战斗结束后扣除」.
- **초과 시간 경고**(`ui/hud.js OvertimeWarning`, `css/screens/game.css .otwarn`): 공식에 전용 경고가 없는 우리 부품(관리자 결정 2026-12-22: 둠, 색·글자만). 이웃 HUD 판과
  같은 어두운 판, 빨강은 아이콘·줄어드는 숫자·줄어드는 중의 테두리에만(「색을 아낀다」), 그라데이션·빛·맥박·「DOT」 꼬리표 없음. 휴대폰 글자 하한 본문 11·숫자 13·「잃은 HP」 10 px,
  폭 760 이하는 「잃은 HP」를 뺀다(위 막대의 −N이 같은 수).
- **공식과 다르게 남긴 것(관리자 결정 2026-10-11, 「공식대로」 삭제를 되돌림)**: 자기 전투(일반 라운드 COMBAT) 중 「−N」. 클라 `SelfBattleRoundStatus.lostHpDisplay`는
  늘 0이라 공식은 자기 전투 동안 「−x」를 아예 띄우지 않고, 联防(`HelpBattleRoundStatus.lostHpDisplay` =
  `selfEnemyEscapedCntInHelpBattleState`, 상한 적용)과 보스전에서만 띄운다. 우리 「−N」은 user playtest #3 item 2 요청이라 그대로 둠(한때 공식대로 지웠다가 관리자 요청으로 복원). 클라로 확인된 공식 로직이 옛 편차를 이기는 규칙(관리자 결정 2026-11-26, CONTRIBUTING 3절)에서도 화면 편의라 예외로 남김(같은 날 관리자 결정).
- 확인: `test/ui/playtest3.test.js`(liveLp·LpTower·bossLp), `test/ui/playtest6-unite.test.js` [화면 미확인].
- **팀 칸의 ×N·−N 자리(관리자 결정 2026-10-16, 시안 비교 후 「안 1」)**: 공식 플레이어 칸(`AutoChessBattlePlayerStatusItemView`)의 HP 묶음은
  아이콘·숫자뿐이고(×N 주황 알약 `tag_miss`는 단계 알약에만, −x 판 `_loseHpGrp`는 위쪽 LP에만), 팀 칸의 ×N·−N은 우리 추가(user playtest #3 item 2,
  #6 item 7)다. 예전엔 ×N이 초상 옆 글 줄에 남아 초상과 떨어진 오른쪽 위에 떴고, −N은 HP 알약 바깥에 CSS 빨간 판으로 떠 있었다. 지금:
  ×N(`MissTag`)은 초상 버튼 안에서 **초상 윗변 가운데에 걸침**(공식 모양 64×20 = `bg_miss_enemy` 77×24 축소, 아래 HP 알약과 위아래 짝);
  −N은 **공식 `bg_lose_hp` 판**(웹 소재 `hudPanel/bg_lose_hp`, `--ha-lose-hp`)으로 HP 알약 오른쪽 끝에 틈 없이 붙고(42×24) 둘을 합친 묶음이 초상
  아래 가운데; 위쪽 LP의 −N도 같은 판. **같은 숫자면 −N을 뺌**(`teamPanel.js samePlate`: 联防에서 남은 적 ≤ 라운드 상한이면 ×N = −N) — 숫자는 툴팁에 남음;
  ×13 / −10처럼 다르면 둘 다. 잃을 LP가 있는 동안(전투·联防) HP 아이콘·숫자를 공식 **「줄어드는 중」 색 #ec4645**로, 평소 아이콘은 공식 #3bd8b5로
  (EN 클라 `[uc]autochessbattle.ab` 프리팹 값: `_colorHpIconNormal` #3bd8b5, `_colorHpIconTweening`·`_colorHpTextTweening` #ec4645, `_colorHpTextNormal`
  #f3f3f3, `_hpTweenDuration` 0.8초 — 공식은 정산 때 숫자가 줄어드는 동안만 이 색, 우리는 대기 손실 동안 [추정: 같은 뜻으로 씀]); 아이콘은 `LpTower tint`의
  `icon_hp` 마스크. 내 칸에서는 ×N 알약이 내 표시(`icon_self`)의 오른쪽 아래를 조금 덮는다(시안에서 확인, 그대로 둠).
  확인: `test/ui/playtest6-unite.test.js` 「the ×N tag on the portrait…」, 개발 목업 `?phase=UNITE&variant=leaker` Windows Chrome 데스크톱·휴대폰
  (같은 숫자 = −N 없음, ×13 / −10 = 판 붙음, 위쪽 판 `bg_lose_hp`).

## upstream 0.2.4 이식 — UI (2026-10-11)
- **장치 탭 설명** (upstream `df540b62`, GitHub #228·PR #229 by @rickylxw, + `6bfc0827` §29.14 「같은 전투 재입장 때 장치 카드」, 관리자 결정 2026-10-11):
  阻隔工事·“双眼皮”·射击台·源石流发生装置를 누르면 그때의 지형 카드(#184, 지금은 토스트 — 아래 「보드에서 연 카드가 벤치를 가림」)와 같은 자리에 장치 카드(`gameLogic/terrain.js deviceInfo`·`deviceTipAt`,
  `detailPanel.js DeviceDetail`). 정비·정찰 판은 관 데이터의 장치 위치로, 전투 중에는 상자·포탑이 장치 **유닛**이라 그 유닛이 선 칸으로 찾고(관 밖 포탑은
  다른 칸에 섬), 카드에 실시간 HP, 부서지면 카드가 닫힌다. 같은 전장의 메타가 다시 와도(관전 `g.watch`·`reshow`) 이미 받은 장치 유닛을 렌더러와 카드
  양쪽에 되돌린다(`deviceUnitsForEntry` — 안 그러면 다음 HP 묶음이 모르는 적이 되어 탭을 가로챔). 숨은 포탑(机械援助·机变 전)·机变으로 치운 상자는 안 그려지므로 말하지 않는다.
  - 공식 근거: EN 클라 `btl_pfb_tokens_4.ab`·`_0.ab`의 이 넷 프리팹은 `Character._disableClickCharacterInfo`·`_disableCharInfoPanel`이 0(盟约寒风
    `trap_1112_acblzd`은 `_disableClickCharacterInfo` 1) — 공식 전투에서 누르면 유닛과 같은 정보 패널(`UICharacterInfoPanel`: 이름·HP·공격/방어/
    마법 저항/저지·공격 범위·스킬 탭)이 열린다. 그래서 우리 카드는 upstream 글 위에 **장치 자신의 공식 스킬 글**(관 데이터 `devices[].skill`, 한국어는 데이터
    오버레이의 공식 KR 문구)과 포탑의 **공격 범위**(관 데이터 `rangeGrid`)를 더했다. 모양은 처음엔 우리 적·소환물 카드와 같은 일반 카드였고, 2026-10-14부터
    공식 모양 HUD에서는 오퍼레이터 카드와 같은 공식 모양(아래 「보드에서 연 카드가 벤치를 가림」). `[ASSUMED]` 공식 패널의 실제 배치·정비 단계에서 누를 수 있는지(공식 정비 화면 캡처 없음), upstream의 「装置机制」 설명 글(우리 sim 수치)은 upstream 것.
  - **염괴포**(盐坨子炮 `trap_196_cnnon`, 규정 m10 장치; 2026-12-05): 공식은 대포를 누르면 장치 정보 창이 열리고 공격력 900·체력 60000과
    오른쪽 위에 다음 포격까지의 카운트다운이 보인다(관리자가 공식 화면에서 확인 2026-12-05). 우리는 눌러도 아무것도 열리지 않았다 — 관 데이터가 이 장치에
    역할(`role`)을 주지 않아(시뮬은 키로 찾음) 카드 표에 항목이 없었고, 전투 중에는 대포가 적 편 유닛이라 누름이 유닛 누름으로 가서 적 자료에 없는
    키로 끝났다. 지금은 ① 카드 표가 역할이 없는 장치를 키로 찾고(`terrain.js DEVICE_KEY_TIPS`·`tipKey`), 대포 카드는 이름·장치 설명 글·공식 스킬 글과
    체력·공격력·방어력을 보인다 — 수치는 관의 룬을 얹은 값으로 시뮬과 같은 계산(`shared/stage-cannon.js cannonStats`). ② 전투 중 렌더러는 대포 유닛을
    유닛 누름에서 빼서(`render/app.js battleUnitAt`) 누름이 그 칸의 장치 카드로 가고, 카드는 상자·포탑처럼 대포 유닛으로 찾아 실시간 HP를 보이며
    부서지면 닫힌다. 그 전투의 것이 아닌 대포(보스 판 쪽)는 유닛이 없어 관 데이터 위치로 답한다(수치만). ③ 카운트다운(능력치 줄 끝 「다음 포격 N초」,
    카드가 1초에 4번 다시 읽음): 이 브라우저가 돌리는 전투에서는 시뮬의 대포 충전(`Battle.cannonCharge` → `battle/runner.js cannonCountdown`),
    정비·정찰 판에서는 스스로 쏘는 화면 대포의 다음 포격 시각(`fxgame.js cannonCountdown`; rules/fx.md 「규정 대포 「염괴포」」 정비 중). 이펙트 품질
    「낮음」은 정비 중 대포가 쏘지 않아 카운트다운 줄이 없고, 브라우저가 시뮬을 돌리지 않는 전투도 줄이 없다. 시안 없이 지금의 장치 카드를 그대로 쓴다
    (관리자 결정 2026-12-05) — 공식의 카운트다운 자리(오른쪽 위)는 따르지 않았다. 상점을 편 정비 화면에서는 자기 판 위 가장자리의 대포 칸이 맹약 줄
    아래에 가려 누르기 어렵다(상점을 접으면 보임). 재발 방지: `test/ui/device-tip.test.js`(카드 수치·전투 중 유닛·충전·부서진 뒤),
    `test/ui/device-tip.e2e.test.js`(정비 화면에서 누름이 카드까지, 카운트다운 줄). [화면 미확인: 전투 중 대포 누름과 카운트다운 — 실제 판에서는 아직 안 봄]
  - 문구: `en.json`·`ko/ui.json` 16개(ja·zh-TW 팩은 이번에 안 넣음 — 영어로 떨어짐). 한국어 「스테이지 장치」·「장치 효과」(지형 카드의 「지형 효과」에 맞춤).
  - 확인: `test/ui/device-tip.test.js`(upstream v0.2.4 판, 언어는 zh/en/ko + 공식 스킬 글·범위 사례), `test/ui/device-tip.e2e.test.js`(SP_E2E, upstream 그대로 + 공식 글 한 줄),
    dev mock `?variant=devices&stage=act1autochess_m01`·`__MOCK__.hurtDevice(i, dmg)` [실제 판 이상 없음 2026-10-28].
- **간이 보기 재시도** (`6bfc0827`의 `ui/fieldHost.js` + 같은 커밋의 `screens/game.js` 새 view 다시 들어가기): `render.md` 「모바일 3D 보드 복구」.

## 본판 정보 다시 뽑기 (2026-10-09, 관리자 결정)
- 공식에 없는 기능(`feat`). 싱글에서 결석 맹약·리더 적을 보고 나갔다가 새로 시작하는 일이 많아서 넣었다(관리자 2026-10-09).
  2026-10-15부터 **캐주얼 규칙 모드에서만** 있다(이 파일 「규칙 모드 — 클래식·캐주얼」): 클래식 브리핑에는 버튼이 없고 서버가 `BAD_TARGET`으로 거부한다.
  INFO_CHECK(「确认本局信息」, `screens/briefing.js`) 아래쪽, 준비 완료 버튼 왼쪽에 「다시 뽑기」(`重新抽取`, `g.infoReroll`).
- 투표 규칙(`server/match/match/phases.js maybeEndInfo`, 관리자 결정 2026-10-09, 2026-10-13에 바꿈):
  - 준비 완료와 다시 뽑기는 **따로 센다**(관리자 결정 2026-10-13). 한 자리가 둘 다 누를 수 있다(다시 뽑기를 누른 뒤 준비 완료, 준비 완료 뒤 다시 뽑기 모두 됨).
    준비 완료는 바꿀 수 없다. 다시 뽑기는 투표가 끝나기 전까지 취소할 수 있다(관리자 결정 2026-10-12, `g.infoReroll { cancel: true }`): 버튼이 「다시 뽑기 취소」로 바뀐다.
    준비 완료한 자리도 다시 뽑기를 취소할 수 있고, 준비 완료는 그대로 남는다.
  - AI 팀원·나간 자리·AI 대행(`autoplay`) 중인 자리는 투표하지 않는다(AI는 들어오자마자 준비 완료라 넣으면 만장일치가 안 된다). 관전석은 자리가 아니다.
  - **다시 뽑기는 만장일치일 때만**: 투표하는 자리가 모두 다시 뽑기를 누르면 그 순간 다시 뽑는다(준비 완료 여부와 상관없이). **모두 준비 완료하면** 전략 선택으로,
    협동 브리핑 시간이 끝나도 전략 선택으로(그때까지 만장일치가 아니었으므로). 사람이 혼자면(싱글, AI 팀원만 있는 협동 방) 누르는 즉시 결정된다.
    예전: 둘 중 하나만 누르고, 모두 투표하면 다시 뽑기가 많을 때 다시 뽑음(2026-10-09), 같으면 전략 선택(2026-10-12, 그 전엔 대기실로).
  - 협동 브리핑 시간(`config.timers.infoCheck`)은 맹약 45초, 규정 50초. 맹약 45초(`tools/build-data.mjs SEASON_INFO_CHECK_SECONDS`, 관리자 결정 2026-10-12: 25초는 확인하고 팀원과 다시 뽑기를 상의하기에 짧다). 공식 단계는 25초
    (`autoChessData.enterStepList`, `config.timers.enterSteps`)라 리메이크 값이다. 규정은 그 시즌 표의 `INFO_CHECK` 50초 그대로(관리자 결정 2026-12-29). 다시 뽑아 새 판이 되면 처음부터 다시 센다. 헤더 게이지 길이는 `m.public.infoSeconds`.
  - 처음 다시 뽑기를 누른 사람 표시(관리자 결정 2026-10-12): 협동이면 발 아래 줄 바로 위에 「{이름} 님이 다시 뽑기를 제안했습니다」와 「다시 뽑기 n/N: 모두 동의하면 다시 뽑습니다」
    (N = 투표하는 자리). 발 아래 줄 안에 절대 위치로 두어 화면 아래쪽 위에 겹쳐 뜬다 — 예전엔 본문과 발 아래 줄 사이의 줄이라 아래쪽이 늘어나 보였다(관리자 제보 2026-10-13).
    발 아래 줄의 준비 완료 x/N(전체 자리)과 별도로 「다시 뽑기 n/N」. 사람 아이콘은 준비 완료면 초록, 다시 뽑기만이면 금색, 둘 다면 초록에 다시 뽑기 아이콘.
    `m.public.rerollBy` = 아직 다시 뽑기에 투표 중인 자리 중 가장 먼저 누른 자리(`phases.js rerollProposer`, 투표 순서 `infoRerollers`).
    그 사람이 취소하면 다음 사람으로 넘어가고, 아무도 없으면 사라진다.
  - 무엇을 다시 뽑나: **새 시드로 판 전체** — 리더 적·숨은 리더·전장·특훈 적·결석 맹약·공유 풀·선발 재고. 표준 난이도는 전장이 하나라(「战场固定」) 전장은 그대로다.
  - 횟수 제한 없음. 브리핑이 시작되고 1초 동안은 `RATE`(`INFO_REROLL_MIN_MS`, 버튼을 계속 눌러 판을 연달아 만들지 않게). 클라이언트 버튼도 1.1초 뒤에 켜진다.
- 서버 경로: 판은 `m.result` 없이 끝나고(`_endInfo`, 마지막 m.public에 `infoOutcome` `reroll`) `onEnd({ reason })`.
  `server/lobby.js onMatchEnd`: 다시 뽑기면 같은 방에서 `startMatch`를 바로 다시 부른다(새 시드, matchNo + 1, `room.start`의 준비 확인 없이 — 투표가 합의).
  남은 일 정리는 보통 판 끝과 같다(나간 자리 비우기 등). `lastSummary`·리플레이를 남기지 않아 `[stats]` 줄도 없다.
  채팅 맹약은 두 경우 모두 지운다(사람들이 결석 맹약을 보고 맹약을 고르므로). 재시작 예고 마지막 5분(`startRefusal`)이면 새 판을 못 만들어 대기실로 돌아간다.
- `room.state.matchNo`(새 필드): 다시 뽑기는 `inMatch`가 true인 채로 판을 바꾸므로, 클라이언트 `main.js onRoomState`가 matchNo가 바뀌면 경기 상태를 비운다(협동이면 토스트 「시뮬레이션 정보를 다시 뽑았습니다」).
  시작 실패(재시작 예고)로 `inMatch`가 false가 되면 「시뮬레이션 종료」 창 없이 바로 대기실로 가고 경고 토스트를 띄운다(동률 → 대기실은 2026-10-12에 없앰).
- **아래 줄의 단추 높이**(관리자 결정 2026-12-22, `css/screens/briefing.css` `.brief__foot`): 「오퍼레이터 설정」·「다시 뽑기」·「준비 완료」는 모두
  `Button` xl(.84rem, 공식 준비 단추 `btn_confirm` 66단위에 가까움). 글자 간격 .1em·옆 여백 .34rem이 셋 같고(xl의 .24em은 중국어 네 글자용),
  높이 520 이하는 .04em·.28rem, 글자 하한 12 px. 준비 수·다시 뽑기 제안 띠의 글자는 `max(rem, px)`로 휴대폰 10–11 px 아래로 안 내려간다.
  사람 표식은 넷씩 두 줄(`max-width: 1.4rem`) — 8인 협동에서 한 줄이면 「오퍼레이터 설정」이 왼쪽 아래 채팅 단추 밑으로 들어간다.
- 화면: 다시 뽑기를 누른 사람의 칸 아이콘은 금색 새로고침 아이콘, 협동이면 「다시 뽑기 N」 수를 준비 완료 수 옆에 표시한다.
- 확인: `test/match/info-reroll.test.js`(투표 규칙·서로 배타·취소·`rerollBy`·45초·동률 → 전략 선택·AI 제외·나간 자리), `test/lobby-info-reroll.test.js`(실제 서버·실제 Match:
  새 시드·matchNo 2·리플레이/[stats] 없음, 협동 동률 → 같은 판 전략 선택), `test/match/draft.test.js`(45초). 화면: 로컬 Windows Chrome 협동 2인으로 45초·제안 배너·
  취소 버튼·동률 → 전략 선택 확인(2026-10-13).

## 게임 중 재시작 투표 (2026-10-31, 관리자 결정)
- 대기실 복귀 선택지(관리자 결정 2026-11-18, PR #20): 같은 나가기 창에서 「대기실로 돌아가기」(혼자) / 「대기실 복귀 투표」(여럿)를 고른다.
  `g.restart`의 선택 필드 `target: room | restart`로 목적지를 정하며 생략하면 기존 재시작이다. 열린 투표의 목적지는 바꿀 수 없고,
  두 목적지는 한 번에 하나의 투표와 같은 무산 후 대기 시간을 공유한다. 배너와 무산 알림에도 대기실 복귀임을 표시한다.
  `restartVote.target`, 통과 뒤 `restartTarget`으로 목적지를 전달한다. `room`이면 새 판을 시작하지 않고 방·초대 코드·설정·자리·관전석을 유지하며
  준비를 해제한다. 자리 예약도 일반 종료처럼 처리한다. 정산·리플레이 없이 중도 종료로 기록하며, 복귀 성공 토스트를 띄운다.
  PC는 버튼 네 개를 한 줄에 놓고, 터치 환경은 설명 글자 13px 이상·버튼 높이 44px 이상으로 표시한다.
  단추는 설명 문단 순서대로 [취소] 「대기실 복귀」 → 「재시작」 → 「시뮬레이션 포기」(혼자일 때도 같은 순서, 관리자 결정 2026-11-18 — 설명 문구와 그 순서는 PR대로,
  단추만 옮김, 색 라벨 없음) [화면 미확인]. 영어 `RATE` 토스트는 두 목적지에 맞게 「You can propose again in a moment」.
  재발 방지: `test/ui/uiFixes.test.js`(나가기 창 단추·설명 순서), `test/ui/restart-vote.e2e.test.js`(실제 단추 순서).
  검증: `test/lobby-restart-vote.test.js`(실제 서버: 전원 동의 전까지 유지, 목적지 고정, 준비 해제, 방 보존, 수동 재시작),
  `test/ui/restart-vote.e2e.test.js`(PC·휴대폰 가로 화면의 실제 선택지와 투표 배너).
- 공식에 없는 기능(`feat`). 나가지 않고 판을 처음부터(브리핑, 새 시드로 새 풀) 다시 시작한다. **규칙 모드와 상관없이** 있다(편의 기능, 관리자 결정 2026-10-31) —
  브리핑의 「다시 뽑기」는 그대로 캐주얼 전용(관리자 결정 2026-10-31).
- 언제: **1라운드부터**(`BATTLE_CHECK` 이후, 결과 화면 전까지 — 휴식 기간·전투·연합 방어·최종 공세 모두). 브리핑에는 「다시 뽑기」가 있고,
  **전략 선택에서는 열지 않는다**(관리자 결정 2026-10-31: 화면마다 수단 하나, 차례를 시간 안에 고르는 화면을 가리지 않게). 서버가 그 밖의 단계는 `WRONG_PHASE`.
  **대기실 복귀만은 시작 단계에서도**(관리자 결정 2026-11-26): 시뮬레이션 정보 확인(1/3)·전략 선택(2/3)·선발 편성 확정(3/3)의 나가기 창에도 「대기실로 돌아가기」/「대기실 복귀 투표」가
  있고(「재시작」은 없음 — 새 판은 브리핑 「다시 뽑기」 몫), 투표 배너는 세 화면 공통 머리(`StepHeader`) 바로 아래 가운데에 화면 위로 뜬다. 투표는 단계가 바뀌어도
  이어진다(브리핑에서 제안 → 전략 선택에서 통과 가능). 브리핑 「다시 뽑기」가 통과한 뒤에는 열 수 없고, 대기실 복귀가 통과한 뒤에는 「다시 뽑기」·전략 선택 시작이 막힌다.
  단계 목록은 `shared/constants.js ROOM_VOTE_START_PHASES` 하나(서버 `restart.js`와 클라 `ui/restartVote.js canProposeRoomReturn`이 읽음).
  재발 방지: `test/match/restart-vote.test.js`(시작 단계 세 곳·다시 뽑기와 서로 막기), `test/ui/restart-vote.e2e.test.js`(브리핑·전략 선택 화면의 단추와 배너 자리).
- 여는 곳: 왼쪽 위 나가기 버튼의 「시뮬레이션 나가기」 창(`ui/matchChrome.js ExitModal`). 사람이 혼자면(싱글, AI 팀원만) 「재시작」(`重新开始`) — 누르면 바로 끝나고 새 판,
  협동이면 「재시작 투표」(`发起重新开始投票`). 설명 문단은 금색으로 「재시작」/「재시작 투표」. 투표가 열려 있으면 버튼이 꺼진다. 관전석에는 없다.
- 투표 규칙(`server/match/match/restart.js`, `g.restart { op: propose | yes | no | cancel }`):
  - 투표하는 자리 = 방에 남은 사람 중 AI 대행(`autoplay`)이 아닌 자리, **탈락한 사람도 포함**(관리자 결정 2026-10-31: 방 전체가 다시 시작하므로). AI 팀원·나간 자리·관전석은 없다.
  - 제안한 사람은 동의한 것으로 센다. **모두 동의**하면 그 순간 끝난다. **반대 한 표**면 바로 무산, **30초**(`RESTART_VOTE_MS`)가 지나도 무산,
    제안자가 취소하거나 나가거나 AI 대행으로 바뀌어도 무산. 다른 자리가 나가거나 AI 대행이 되면 다시 센다(남은 사람이 모두 동의했으면 통과).
  - 무산되면 제안자는 **60초**(`RESTART_RETRY_MS`) 동안 다시 제안할 수 없다(`RATE`, 토스트 「잠시 후 다시 제안할 수 있습니다」). 다른 자리는 바로 제안할 수 있다. 투표는 한 번에 하나.
  - 게임은 멈추지 않는다(투표 중에도 휴식 기간·전투 시계가 그대로 간다).
- 화면(`ui/restartVote.js`, 시안을 거쳐 관리자 결정 2026-10-31): 맹약 줄 아래 가운데에 **한 줄 배너** — 금색 새로고침 아이콘, 「{이름} 님이 재시작을 제안했습니다」
  (제안자는 「재시작을 제안했습니다」), 「모두 동의하면 처음부터 다시 시작」(휴대폰 가로에서는 생략), 투표하는 자리마다 사람 아이콘, n/N, 남은 초, 아래쪽 금색 진행 막대.
  사람 아이콘은 공식 본판 정보 화면의 `ui/outer` `img_player_bg`(아직)·`img_player_confirmed`(동의) 모양을 마스크로 써서 배너의 금색으로 칠한다(체크 표시 대신, 관리자 요청 2026-10-31).
  아직 답하지 않은 투표자에게 [반대] [동의], 제안자에게 [투표 취소], 답한 사람에게는 버튼 없음.
- 결과: 무산은 서버 토스트(`m.toast`) — 「{이름} 님이 재시작에 반대했습니다」 / 「{이름} 님이 재시작 제안을 취소했습니다」 / 「재시작 투표가 성립되지 않았습니다」.
  통과하면 마지막 `m.public`에 `restarted`, `onEnd({ reason: 'restart' })` → `server/lobby.js onMatchEnd`가 「다시 뽑기」와 같은 길로 새 판을 바로 시작한다
  (새 시드, matchNo + 1, `m.result`·리플레이·`[stats]` 줄 없음, 재시작 예고 마지막 5분이면 대기실로). 8인 방에서 판 중에 사람이 나가 박사가 5명 아래로
  남았으면 투표는 통과해도 새 판 대신 대기실로 돌아가고(`Room.seatsOpen`, 관리자 결정 2026-11-02 — 시작 조건과 같게) 토스트 「8인 연합은 박사 5명 이상이어야
  시작할 수 있어 대기실로 돌아왔습니다」; 브리핑 「다시 뽑기」도 같다. 거기서 사람을 더 모으거나 4인으로 바꿔 시작한다. 클라이언트 `main.js onRoomState`는 판을 비우기 전에
  **중도 종료로 기록**하고(`ui/stats.js recordQuit`, 관리자 결정 2026-10-31; 라운드를 하나 넘겼으면 통계에 들어간다) 협동이면 토스트 「모두 동의했습니다. 처음부터 다시 시작합니다」.
- `m.public.restartVote` = `{ by, yes, deadline, ms }`(열린 투표), `m.public.restarted`(통과).
- 확인: `test/match/restart-vote.test.js`(단계 제한·싱글 즉시·만장일치·AI 제외·클래식·반대·취소·60초·30초·탈락자 포함·AI 대행·제안자 이탈),
  `test/lobby-restart-vote.test.js`(실제 서버: 새 시드·matchNo 2·브리핑·리플레이/[stats] 없음). 화면: 단독 실제 판(1라운드 재시작 → 새 브리핑, 중도 종료 기록 1건)과
  목업 하네스의 배너·나가기 창(데스크톱·휴대폰 가로)은 Windows Chrome으로 확인(2026-11-02). 8인 판의 투표자 8명 배너(사람 아이콘 8개 — 투표자·제안자·7/8, 1920·1280·휴대폰 가로 844×390)도 목업에
  사람 8명을 넣어 확인(2026-11-02): 한 줄에 들어가고 잘림·겹침 없음, 1920에서 4명보다 48px 넓을 뿐. 사람 둘 이상 협동 판의 투표·토스트 [화면 미확인].

## 결산 화면 피드백 보내기 (2026-10-09, 관리자 결정)
- 공식에 없는 기능(`feat`). 관리자 요청 2026-10-09: 「게임이 종료된 후 결산화면에 버그 제보나 기능 제안 등 피드백을 할 수 있게」.
  설정 → 「문제 제보」(upstream PR #321 이식, 위 「upstream 0.2.1·0.2.2 이식 — UI」)는 클립보드 복사만 하고, 판이 끝나면 전투 실행기가 전투를 지워(`runner.js clear()`)
  결산 화면에서는 전투를 붙일 수 없었다.
- 관리자 결정(2026-10-09): **1단계 = 서버에 보관하고 운영자가 가져간다**. 보관 90일, IP는 저장하지 않고 키 해시만.
  **2단계(같은 날, 관리자 결정: 모든 제보 자동 등록, 창의 안내 문구도 공개에 맞게)**: 공개 저장소 `LazyDeltaLima/Myeongto-Replica`의 issue로
  모든 제보를 자동 등록한다(운영자가 고르는 반자동 아님). 아래 「GitHub issue 자동 등록」.
- 화면(`public/js/ui/feedback.js`, `screens/result.js`): 실시간 결산 화면의 「返回同盟」 옆 「피드백 보내기」(통계 페이지에서 다시 보는 결산에는 없음).
  서버가 `welcome.feedback`을 줄 때만 보인다(`SP_FEEDBACK_DIR`가 없는 로컬 서버는 버튼 없음). 창: 종류(버그·제안·기타), 내용(2000자),
  「진단 정보 첨부」(기본 켬, `diag.js diagnosticsText`), 「이번 판 전투 데이터 첨부(N전)」(버그일 때 기본 켬), 보관·가림 안내.
  보내면 접수 번호(8자)를 보여 준다. 실패하면 이유(너무 자주·1시간 지남·연결 끊김)와 「내용 복사」.
  안내 문구는 서버가 저장소를 알려 줄 때(welcome `feedbackIssues`) 공개 안내(호박색): 내용과 진단 정보가 공개 GitHub 저장소의 issue로 자동 등록되어
  누구나 볼 수 있으니 개인 정보를 쓰지 말 것, 이름·동맹 코드는 바뀜, 전투 데이터는 공개하지 않고 서버에만 90일, IP는 구분 코드만.
  그렇지 않으면 1단계 문구(「서버에 저장되어 개발자만 보고 90일 뒤 삭제」). 공개 안내일 때 접수 화면에 「몇 분 뒤 GitHub에 공개로 등록」 +
  「GitHub에서 보기」(그 저장소 issue 검색 `is:issue <접수 번호>`).
  버튼은 「返回同盟」과 같은 크기로 그 아래에 쌓는다(관리자 제보 2026-10-09; 나란히는 5.6rem 칸에 안 들어감 — 1600×900에서 226 px 중 247 px 필요).
  높이 500 px 이하(휴대폰 가로 844×390)에서는 왼쪽 칸 간격을 줄여 두 번째 버튼이 화면 안에 들어오게 한다. 창은 결산 바닥줄 안에서 그려지므로
  `result.css`의 버튼 최소 폭은 바닥줄 바로 아래 버튼에만(`.result__foot > .btn`) — 전에는 창의 취소·전송까지 3.4rem이 되어 창 밖으로 나갔다(관리자 제보 2026-10-09).
- 창의 휴대폰 배치(2026-12-23, 관리자 결정: 한 단, 폭 600): 창은 `.set-modal`이라 제목·장식 영문·단추 크기를 설정 창에서 읽고, 글자는 `max(rem, px)`(하한은
  「휴대폰 화면 조정」). 높이 600 이하에서는 폭 `min(600px, 94vw)`, 창이 보이는 높이(`--sp-vh`, 화면 키보드가 올라오면 줄어듦) 안에 들고, 글자 수는
  종류 줄 오른쪽 끝, 첨부 둘은 한 줄, 실패 줄은 글 칸 바로 아래(스크롤 아래에 가리지 않게). 첨부 줄의 터치 칸은 낮은 화면에서는 아래(안내 글)로 넓히고,
  높은 터치 화면(태블릿)에서는 줄 자체가 `--tap-min` 높이다. 데스크톱은 그대로. 실제 휴대폰의 화면 키보드는 [화면 미확인].
  재발 방지: `test/ui/devices.e2e.test.js` 「touch areas never take a neighbour's press」(결산에서 이 창을 연 상태).
- 전투 데이터(`diag.js rememberBattle`·`matchBattles`): 전투 실행기가 받은 자기 전투(관전 `watch` 제외)의 b.start를 판 끝까지 보관하고, battleId 앞부분
  (`<seed36>[-<matchNo36>]`)이 바뀌면(다음 판) 비운다. 오류 기록에 그때 화면의 battleId를 붙여 전투마다 오류 수(`errors`)를 센다.
  이름·방 코드는 설정의 진단 복사와 같은 방식(값이 정확히 같을 때만)으로 바꾼다. 브라우저 `CompressionStream` gzip + base64로 보내고,
  소켓 수신 한도 64 KB 안(`FEEDBACK_BATTLES_MAX` 38000자)에 안 들어가면 오류 없는 오래된 전투부터 뺀다.
  측정(2026-10-09, 실제 매치 경로 1인+봇 3, 25전): 일반 전투 3–9 KB(gzip 약 1.2 KB), 연합 방어 8–18 KB(약 2 KB), 한 판 약 250 KB(합계 gzip 약 35 KB).
  「오류가 난 전투만」은 따로 고르지 않는다: 규칙이 틀린 버그는 오류 기록이 없어서 빠지기 때문.
- 서버(`server/local-feedback.js`, `fb.send`는 `shared/protocol.js`): 판이 끝난 사람 자리·관전석(`onMatchEnd`)만 1시간 안에 보낼 수 있다.
  한 판 3건, 주소당 하루 10건, 전체 하루 200건(메모리, 재시작하면 초기화). `SP_FEEDBACK_DIR/inbox/FB-<UTC 날짜>-<id>.json` 하나에
  종류·내용(제어 문자 제거, 줄바꿈 유지)·진단·전투(풀어서, 4 MB 넘으면 버림)·버전·빌드·이 판의 `[stats]` 기록(이름 뺌, 방 코드·판 번호로 로그와 이어짐)·
  `sender`(주소의 HMAC-SHA256 앞 16자, 키는 `SP_FEEDBACK_DIR/.key`)를 쓴다. 90일 지난 파일은 시작할 때와 6시간마다 지운다.
- 확인: `test/local-feedback.test.js`(검증·꺼짐·저장 내용·주소 해시·제한·정리·전투 묶기·실제 서버에서 판 끝난 뒤 전송). [실제 판 이상 없음 2026-10-28]
- **GitHub issue 자동 등록**(2단계, `server/feedback-relay.js`, `node server/feedback-relay.js`): 게임 서버와 따로 도는 프로세스. 게임 서버는 네트워크
  밖으로 나가지 않고 보관함에 쓰기만 하고, relay가 `SP_FEEDBACK_DIR/inbox/`를 읽어(읽기 전용이어도 됨) 올린 기록을 `SP_FEEDBACK_DIR/issues/`에 쓴다.
  작성자는 사람 계정이 아니라 그 저장소 하나에만 설치한 GitHub App(권한 Issues 읽기·쓰기)의 봇. 설정: 두 쪽 모두 `SP_FEEDBACK_REPO=owner/name`,
  relay에만 `SP_GITHUB_APP_ID`·`SP_GITHUB_APP_KEY`(비밀 키 PEM 경로)·선택 `SP_GITHUB_INSTALLATION`·`SP_RELAY_POLL_S`(기본 300초 = 5분, 관리자 결정 2026-10-09 — 검사는 보관함만 읽고 GitHub에는 제보가 있을 때만 묻는다). 키는 저장소에 두지 않는다.
  - 올리는 것: `public: true`로 저장된 제보만 — 창이 공개 안내를 보였을 때만 클라이언트가 `public`을 보내고, 서버는 `SP_FEEDBACK_REPO`가 있을 때만 그 값을
    남긴다. 1단계 안내(「개발자만 봄」)를 보고 보낸 제보, 옛 화면에서 보낸 제보는 공개되지 않는다.
  - issue 내용: 제목 `[버그|제안|기타] <첫 줄 60자>`, 본문은 접수 번호·종류·버전·받은 때·내용·(첨부했으면) 접힌 진단 정보·전투 수 한 줄, 끝에
    `<!-- FB-<날짜>-<id> -->`. 라벨 `feedback`(없으면 만듦) + 버그 `bug`·제안 `enhancement`. 공개하지 않는 것: 전투 데이터, `[stats]` 기록(방 코드),
    보낸 사람 해시. 내용은 GitHub 마크다운이 그대로 보이게 바꾼다(문장 부호 `\` 처리, `<`·`&`는 엔터티, `@` 뒤 폭 없는 공백 — 아무도 멘션하지
    않음, 웹 주소는 그대로 — 자동 링크에 `\`가 끼지 않게). GitHub `/markdown` API로 렌더 확인(2026-10-09).
  - 한 번만 올림: 요청 전 `issues/<id>.posting`(배타 생성), 성공하면 `issues/<id>.json { number, url, at }`. HTTP 응답이 201이 아니거나 연결 자체가
    안 열렸으면 표시를 지우고 기다림을 두 배로 늘려(최대 1시간) 다시. 응답 없이 끊긴 요청(시간 초과 등)과 중단으로 남은 표시는 저장소의 issue 목록에서
    본문의 `<!-- FB-… -->`를 찾아 정리하고, 3분이 지나도 없으면 안 만들어진 것으로 보고 다시 올린다. 기록 파일은 보관함과 같이 90일.
  - 확인: `test/feedback-relay.test.js`(가짜 GitHub API: JWT 서명, 본문 가림, 공개분만·한 번만, 재시도 대기, 응답 없는 요청 정리). 배포 서버에서 App 설치·relay 가동은
    2026-10-09에 했고, 실제 저장소에 첫 issue가 등록되는지는 [미확인].

## 공식 위수협약 UI (2026-10-10, 관리자 요청 「제안대로 진행」)
공식 클라 위수협약 UI 중 빠져 있던 것을 공식 프리팹대로 넣는다. 근거: EN 클라 `ui/autochess/[uc]autochessbattle.ab` 프리팹(`tools/local-extract/ui_inspect.py`,
커스텀 Text의 `m_InputText` = 중국어 원문, `m_TextId` = 번역 키), 프리팹 애니메이션 클립의 마지막 키프레임(표시 길이), 공식 클라의 메서드 이름. 한국어는 관리자가 본 공식 KR 문구, 나머지는 관리자 「적절하게 번역」 지시로 우리가 정함(KR 번역 표는 클라에 없음).
그림은 로컬 추출(`data/local-assets.json` ui/battle)에 있어야 뜨고, 없으면 upstream 배너가 그대로 남는다(`ui/battleArt.js battleArt`).
코드: `public/js/ui/battleArt.js`, `public/css/battle-art.css`, 연결은 `screens/game.js`. 뜨고 닫히는 움직임은 공식 클립의 키 그대로다(아래 「공식 창이 뜨고 닫히는 모습」).
- 로딩 화면(BATTLE_CHECK, 3D 화면 로딩 중 — 엔진이 필드 첫 프레임을 그릴 때까지, render.md 「필드 첫 프레임 미리 올리기」): 공식 일반 전투 로딩 `UIBattleLoading` + `UIStageInfo`(공식 클라 `UIStageInfo.SetData`: 「Operation」 + 코드 + 이름).
  그림 = 모드의 `loadingPicId`(`data/config.json modes[].loadingPic`, 웹 소재 `loading/loading_ac_*` — AC-1 노랑 … AC-4 빨강, 1024² 그림을 공식처럼 16:9로 늘려 그림 — 관리자 확인 2026-10-12),
  글자 배치는 `act2autochess_battle_ui_plugin`의 `panel_battlestart`(Operation 30 · 코드 90 · 이름 60, Novecento wide / Noto), 아래 팁 = 공식 `gameTipsList`
  무작위 하나, 오른쪽 아래 「Loading」 + 점. 이름은 모드 이름 그대로 — 「AC-4 초월 시뮬레이션」(관리자 결정 2026-10-11: 「시뮬레이션」을 붙임. 2026-10-10에는 KR 캡처
  「AC-3 극한」을 보고 「시뮬레이션」을 뺐었음 — 클라가 시작 매개변수로 넘겨 출처를 끝까지 못 따라감). upstream의 BATTLE_CHECK 「协议启动」 띠는 그림이 있으면 띄우지 않는다.
- 시작 배너(`game_start_dialog`, 3.42초, 소리 `target` = ON_ACT1AUTOCHESS_TARGET): BATTLE_CHECK에서 1라운드 ROUND_START로 넘어갈 때 한 번(재접속은 다시 안 띄움),
  라운드 시작 배너는 그 뒤에. 「全局作战目标」(27, #1bf0b1) / 「通过14回合，消灭领袖」(35, 흰색) — KR 「전역 작전 목표」 / 「리더 적 섬멸!」(관리자 KR 캡처).
  라운드 1 배너가 ROUND_START(2초) 뒤에 뜨므로 그 라운드의 「획득」 값을 라운드 단위로 기억해 넘긴다(`roundGoldRef`).
- 아래 안내 띠(`panel_bottom_tips`, 공식 클라 `AutoChessBattleUIBottomTipsViewModel.UpdateData`): 정비 중(남의 판을 보는 중이 아님) — 내가 준비함 →
  PREP_READY(#18a486, `icon_ready`, 「준비 완료, 시뮬레이션 대기 중」), 아니면 임시 정비 구역에 단위 → HAND_OVERFLOW(#d22e2e, `icon_red`, 「정비 구역 초과,
  넘친 자원은 다음 라운드에 파기됩니다」 — 우리 번역), 아니면 정비 구역 가득 → HAND_FULL(#ff9000, `icon_yellow`, 「정비 구역이 가득 차 구매할 수 없습니다」);
  그 밖(전투·联防·관전)에는 내 전투가 끝났고 탈락 전이면 → WAIT_FINISH(#171717, `icon_waiting`, 「전투 종료, 팀원의 전투 대기 중」 — 이때 upstream의
  「作战结束，等待队友完成作战」 글은 숨기고 진행 목록만 둔다). 54 높이 배치 상자(안쪽 여백 30, 아이콘 32 + 글 18, 폭 410~690)에 바탕 `img_bg`(104×54 9분할, 종류 색 입힘)를
  깐다. `img_bg`는 가장자리가 흐린 그림이라 보이는 것은 높이 33의 둥근 띠(54 중 위 10·아래 11, 양 끝 10 안쪽, 흰색 알파 70 %)와 그 둘레 10 폭의 옅은 번짐(25 %에서 0으로, 82 % 회색)뿐이다 —
  상자 54를 통째로 칠하면 띠가 공식보다 1.6배쯤 두꺼워 보인다(관리자 제보 2026-11-16, 공식 KR 영상 캡처: 주황 띠 80px · 글 약 41px · 아이콘 약 75px — 글 18·아이콘 32와 같은 비율이면
  띠 상자 54 ≈ 123px, 보이는 띠 33 ≈ 75~80px). 규정 시즌의 장비·오퍼레이터 가득 띠(종류 5·6)도 같은 패널(CN 프리팹의 같은 `panel_bottom_tips`, `img_bg` 같은 크기)이라 같은 크기. 재발 방지: `test/ui/official-ui-gaps.test.js`. 화면 아래에서 47.7,
  상점이 펼쳐져 있으면 172 위(`battle_bottom_tips_shop_show`). KR 문구는 관리자 KR 캡처(넘침만 우리 번역).
  공식도 시간 제한 없이 조건이 맞는 동안 떠 있고 바뀔 때 0.16초 페이드뿐이다(공식 클라에서 확인 2026-11-13: `UpdateData`·`_RenderWithShowType`·`OnValueChanged`).
  **휴대폰**도 PC와 같은 공식 자리·크기(관리자 결정 2026-11-16 — 관리자가 휴대폰 화면을 보고 정함): 휴대폰 띠도 누름을 받지 않고(공식에 접기 없음), 상점을 펼치면
  172 위로 오른다. 2026-11-13~16에는 공식 자리 띠가 정비 구역 기물(끌어 오는 줄) 위에 놓여(관리자 제보 2026-11-13 「모바일에서 상점 조작·기물 배치 때 거슬림」)
  휴대폰에서 왼쪽 아래 「소통」·「⋯」 위의 접는 칩으로 두었으나(관리자 결정 2026-11-13, 시안 A·B), 띠가 공식 크기(보이는 띠 33)로 줄어 칩을 없앴다.
  재발 방지: `test/ui/official-ui-gaps.test.js`(화면 크기·포인터 질의가 띠를 고치지 않음, 띠에 접기 없음).
- 대기 창(`battle_waiting_dialog`, 공식 클라 `AutoChessBattleUIViewModel.IsWaitingPanelShow` = 정비·전투 상태의 END 단계, 즉 내 몫은 끝났는데 단계가 안 넘어감):
  우리는 정비·机变·라운드 시작·SETTLE의 마감이 0.8초 넘게 지났는데 단계가 그대로일 때(서버·팀원 대기, 재접속 직후). 부드러운 판 `banner_back`(9분할 169/170),
  모래시계 얼굴(`face_main` + `shallow_main`, 모래가 3초 주기로 위 → 아래, `battle_waiting_loop_anim` 키 값대로), 「시뮬레이션이 곧 계속됩니다」(33, #e4e5e8) /
  「현재 단계가 끝나기를 기다리는 중……」(19, #71ccb7) — 둘 다 우리 번역.
- 준비 막대(`panel_prep_ready` → `panel_player`): 내가 준비한 뒤(취소 버튼일 때) 「준비 완료 n/4」 글자 대신 `player_bg` 판 + `player_frame` 괄호 + 사람마다
  `player_ready`(흰색 15 % → 준비한 수만큼 앞에서부터 #00ffc4 72 %, 클라처럼 사람별이 아니라 수로 켬). 그림은 로컬 추출(`has-hud-ready`).
- 연합 방어 배너(`help_battle_dialog`, 3.0초): UNITE에 upstream 띠 대신. `round_result_dialog` 틀의 주황판 — `round_bg` + 등고선 #6c5e48, 왼쪽 괄호·모서리 #ffa421 안에
  픽셀 둘 `assist_emoji_01/02`, 오른쪽으로 가는 화살표 `arrow` 4개(알파 .4/1/.4/.2), 점 #ffb134 · SIGNAL #ffb135, 「联防阶段」(40, #ffaa24) — KR 「연합 방어」(관리자 KR
  캡처; 같은 msgid라 단계 이름 「联防阶段」도 「연합 방어」로 바뀜).
- 보는 판 표시(`panel_ob_info`, 공식 클라 `AutoChessBattleObInfoPanel`): 联防·보스 판의 ‹ › 전환기(클라 전투 모드 `ClientHud`)와 팀원 관전 표시를 공식 모양으로 — 화면
  아래 가운데 84 위 318×40, `bg_ob_self` + `icon_ob_self` + 「你自己」(KR 「자신」, 관리자 KR 캡처 — 팀원 목록 내 칸 툴팁도 같은 msgid) / `bg_ob_other` +
  `icon_ob_other` + 이름(클라의 `#번호`는 우리에게 없음) / 「无人在家」(#cfcfcf 70 %) / 「全景」(공식 「全屏」 자리, 우리 단어 유지), 좌우 `left_arrow_active`(48×68, ±207).
  보는 반쪽의 플레이어가 나갔으면(`status` 'left') `ob_player_lost` 판(589×356) + 「当前玩家已离开」/「可自行切换查看其他玩家」(우리 번역). 「返回战场」은 upstream 버튼을 오른쪽에 둔다.
- 라운드 띠 전환(`player_info_view` `trans_rest/battle/coop/boss`, 4.23/2.67/3.27/4.37초): 단계가 휴식·전투·联防·보스로 바뀔 때 띠 안에서 1단계(전투: 픽셀 전사가 뛰어들고
  벌레가 기어 옴, 칼을 휘두름 / 联防: 전사가 겁먹고 칼을 떨어뜨리면 동료가 뛰어듦 / 보스: 경고 표시 둘이 리더 표시 옆으로 벌어짐 / 휴식: 컵 셋이 통통) → 2단계(칼 아이콘 → 왼쪽,
  글이 주황 받침 위로 오른쪽으로: 「开始作战」 KR 「전투 시작」, 「联防开始」 KR 「연합 방어」 — 관리자 KR 캡처) → 위로 빠지고 띠 원래 내용이 아래에서 올라옴. 키 시각은
  클립 값, 움직임 곡선은 [추정]. 보스 띠의 넓어지는 HP 바 부분(`group_normal`)은 우리 보스 띠가 공식 모양이 아니라 넣지 않았다.
- 맹약 줄 「暂停叠层」(`bond_list_info_view root_pause`: `matte_pause` 157×47, 15 #d7fff3) — KR 「중첩수 사용제한」(관리자 KR 캡처): 联防·보스 라운드(맹약 층이 쌓이지 않는
  때)에 맹약 줄 가운데. upstream의 툴팁 「层数叠加已禁用」은 그대로. 규정의 보스 라운드는 층이 쌓이므로(sim.md 「규정 맹약」) 표시도 툴팁도
  없다 — 공식 규정 보스 영상의 맹약 줄에 이 표시가 없다(관리자 확인 2026-11-13; `gameLogic` `bondLayersPaused`, 연합 방어는 그대로).
- 왼쪽 플레이어 카드 상태(`player_status_item`, `has-hud-card`): 탈락 = `mask_dead`(#565656 80 % + `icon_dead`), 나감(`status` 'left') = `mask_quit`(#303030 80 % +
  `icon_lost_connect`; 나가면 탈락도 되어 `alive` false가 같이 오므로 카드는 'left'를 먼저 본다 — 2026-11-27 전에는 나간 유저에게 탈락 덮개가 그려졌다, 재발 방지: `test/ui/quit-card-mask.test.js`), 연결 끊김(`connected` false) = `mask_reconnect`(#303030 80 % + `icon_reconnect` — 예전에는 끊김에 `icon_lost_connect`를 잘못 씀), 내가 보고 있는 팀원
  카드 오른쪽 위 `icon_observing`(upstream 눈 표시 대신), 카드 오른쪽 아래 밖 `icon_complete`(준비·완료 — 준비도 공식처럼 체크) 또는 `icon_doing` 점 셋(깜빡임: 공식 클립 `player_status_moving_part_loop` — 1초 반복, 점마다 알파 1 → 0 → 1, 0.25초씩 늦게), 「返回战场」은 초상 위 공식 사각 버튼(`btn_return_self` 98×98; 「前往查看」은 2026-11-19부터 팀원 정보 창에서 팀원 아바타를 덮는 공식 틀 — 아래 「팀원 정보 창」). 점 셋은 전투(联防 포함)가 아직 진행 중인 플레이어에게만
  (`status` combat / helping), 휴식·机变 중 아직 준비 안 한 플레이어(결정·행동 중)는 아무것도 없음, 점에는 테두리·받침 없음 — 관리자 제보 2026-10-10(공식 카드의
  `ActionState`도 IDLE/MOVING/COMPLETE 셋뿐). 처음 넣을 때(29f65de4)는 결정·행동 중에도 점을 띄우고 upstream 상태 칸의 테두리가 남았다.
- 방송(`broadcast_panel`, 공식 클라 `AutoChessBattleBroadcastPanel`): 로컬 그림이 있으면 upstream 띠 대신 화면 위에서 165 아래, 9분할 `broadcast_bkg`(l/r 20, t 14, b 11)
  + `broadcast_icon` + 18 흰 글, `auto_chess_broadcast`대로 34 아래에서 떠오르고 2.0초부터 사라져 한 줄 2.33초(upstream 5.2초). 문구·우선순위·대기열은 그대로(`ui/ticker.js`).
  - 오퍼레이터 대미지 방송(CHAR_DAMAGE 「…造成的伤害量达到{2}」)의 대미지량은 표 숫자(200000 / 500000 / 1000000) 그대로가 아니라 `fmtNum`으로 줄여
    보인다 — KR 「20만」「50만」「100만」(관리자 결정 2026-10-24; `ui/lang.js tickerText`). 서버가 보내는 `text`·`args`는 그대로 숫자.
  - 큰 숫자의 단위(`fmtNum`: 이 방송, 결산의 입힌 대미지·리더 적 대미지·대미지 탭, 상세 창의 HP, 기록 화면): 한국어 팩은 중국어·일본어처럼
    만 / 억(`_meta.numberUnits`, `tools/i18n/build-ko-pack.mjs`), 10만 미만은 자릿수 쉼표. 설정 → 화면 「숫자 단위」(`numberUnits`)로 만·억 / K·M / 전체 숫자
    (`200,000`)를 고른다 — 고르기 전에는 언어의 방식, 단위가 없는 언어(영어)에서는 만·억 칸이 없다. 줄인 숫자는 소수 한 자리까지, 끝의 「.0」은
    뺀다(98.0만 → 98만, 40.2만은 그대로; 관리자 결정 2026-10-24).
- 보스 라운드 시작 창(혼자 `single_boss_prepare_dialog` / 협동 `multi_boss_prepare_dialog` / 숨은 라운드 `hidden_boss_prepare_dialog`): 보스 라운드(숨은 라운드)의
  **ROUND_START**, 즉 그 라운드의 휴식 전에(관리자 제보 2026-10-10 「보스 라운드의 휴식시간에 들어가기 전」; 공식 클라 `AutoChessGameStateType.BOSS_PREPARE_WAITING`(101)
  상태의 `AutoChessBattleUIController.PendingBossPrepareWaitingTask.CalcTabId`가 `tab_single/multi/hide_boss_prepare`를 고름 — 보스 전투가 아니라 그 앞의 대기),
  BOSSROUND 소리와 함께, 라운드 시작 배너(「라운드 14 / 획득 +N」)는 창이 끝난 뒤(시작 배너와 같은 순서 — 공식도 보스 카드 다음에 라운드 시작 배너: maintainer confirmation 2026-10-10 (official play memory)). 보스 전투
  (FINAL_ASSAULT·HIDDEN_CORE)가 시작될 때는 띠·창 없이 라운드 띠 전환만(`ui/battleArt.js bossOpening`). 처음 넣을 때(8527a6d7)는 보스 전투 시작에 띄웠다.
  그림이 없으면 upstream 띠가 전투 시작에 그대로. 공통 판 `team_boss_start_bg`(숨은 라운드 `bg_type_01`)는 `bg_mask`(RectMask2D 패딩)대로 잘라 띠로 보인다. 혼자: 리더 표시(`icon_boss_normal_white`
  #e6612c) + 열리는 괄호 + 리더 초상(`boss_bg_normal`, 그림은 `bosses.json` 적 아이콘), 「决战回合」(18) / 「迎击首领敌人」(32 #ec6b38) — KR 「최종 공세 / 리더 적 섬멸!」.
  협동(관리자 설명: 남은 팀원 HP를 합산해 보여 주고 같은 배너가 바뀌며 보스가 나옴): `in_01`(1.27초) 살아 있는 플레이어 줄(아바타, 내 표시 `team_boss_player_mine`,
  LP)과 가운데 원(합산 LP), 선이 깜빡이며 들어옴 → `in_02`(1.17초) 팀이 왼쪽(−96)으로, 오른쪽에 리더, 「决战回合」 / 「合力迎击领袖！」(#22e8bd) — KR 「최종 공세 /
  힘을 합쳐 리더 적 섬멸!」. 플레이어 2·3·4명의 자리와 피 선은 공식 배치 셋(`group_team_02`·`_03`·`group_team`) 그대로, 1명은 공식 배치가 없어 3명의 가운데 줄 [추정·자료 없음]. 숨은 라운드: 경고 표시, `boss_sp_icon`, 「隐藏回合已解锁」(34 #09d7e3) / 「挑战失败不影响
  胜利结算」(19 #a0b2b3) — KR 「히든 코어 개방 / 실패해도 정산에 지장 없음」.
- 판 끝 연출(`settle_ending_dialog`, 공식 클라 `AutoChessSettleDataModel.EndingStatus` + `_PlayAudio`): `m.result`가 진행 중인 판에 도착하면 결과 화면 전에(필드는 그대로
  두고; 서버는 RESULT 단계의 m.public을 m.result보다 먼저 보내므로 그 사이에도 필드를 둔다 — 전에는 결과 없는 결과 화면이 「模拟失败」를 잠깐 띄우고(숨은 라운드까지 깨도),
  연출 때문에 필드가 다시 마운트되며 로딩 화면(`AC-n`)이 떴다: 관리자 제보 2026-10-10, `screens/game.js GameScreen` `onField`) — 승리·숨은 라운드 없음 = NORM_BOSS_WIN(`panel_win_first_boss`, 소리 `killBossNormal`), 승리·숨은 라운드 실패 = HIDE_BOSS_FAIL(`panel_lose_break_one_boss`,
  `killBoss`), 둘 다 = HIDE_BOSS_WIN(`panel_win_all_boss`, `killBossAll`), 패배·전멸 = GAME_OVER(`panel_lose_all_out`, `disconnect`); 중도 포기·오류는 없음. 글:
  「已击败首个领袖！」 KR 「위수 성공!」(관리자 KR 캡처; 숨은 라운드 실패도 클라 CN 원문이 같아 같은 문구 [추정]), 모두 처치는 클라에선 그림 글자 `img_text_win_all`(EN
  「All Leader Enemies Defeated!」) — 번역하려고 글자로 그림, 우리 CN 「已击败全部领袖！」, KR 「모든 리더 적 처치 완료!」(관리자 KR 캡처), 중단 「模拟中断」 KR 「시뮬레이션
  중단」(우리 번역). 길이는 클립 그대로(1.97 / 1.97 / 3.0 / 2.1초; 4초는 상한).
- 탈락 창(`self_dead_dialog`, 공식 클라 `AutoChessBattleUISelfDeadDialog`): 판 도중 내 자리가 탈락하는 순간 한 번(관전석·재접속 제외) — 검정 80 %, 붉은 띠(`bg_type_01`을
  RectMask로 자름), 깨지는 픽셀 얼굴(`icon_01`…`04`), 「防线已被突破」 KR 「방어선이 뚫렸습니다」(기존 번역 재사용), 「继续观战」 「계속 관전」(창 닫기) / 「退出模拟」
  「시뮬레이션 나가기」(나가기 확인 창) — 클라 문구표가 없어 우리 번역.
  두 단추 글은 단추에 맞춰 줄인다(`ui/fitLine.js`, 관리자 결정 2026-12-22, 문구는 그대로): 단추 그림의 얼굴 아이콘(왼쪽 65/218단위)이 공식 글
  상자(160×45, 가운데에서 +16) 안까지 들어와 긴 번역이 그 밑에 깔렸으므로 글 상자를 아이콘 오른쪽부터 공식 오른쪽 끝까지 132단위로 잡고, 짧은 글은 `::after` 빈칸(28)으로
  공식 가운데에 둔다(`css/battle-art.css .bsd__btntext`; 「시뮬레이션 나가기」는 1920에서 29.7 px보다 작아짐).
- **공식 창이 뜨고 닫히는 모습**(2026-12-28, 공식 클라에서 확인: EN 전투 번들의 클립 키와 창 클래스). 관리자 결정 2026-12-28 「공식대로」: 곡선·길이·접히는
  부품·떠 있는 시간을 모두 공식 값으로 바꿨다(2026-12-26의 `--ease-in-out` 결정을 대신함). 움직임은 `public/css/window-clips.css` 한 곳에 있고, 이 파일은
  `tools/local-extract/window_clips.py`가 클립에서 만든다: 손으로 고치지 않고 그 안의 `WINDOWS` 표(창 → 클립, 우리 부품 → 프리팹 노드)를 고쳐 다시 돌린다
  (`--check`는 견주기만). 클립은 일정한 빠르기로 재생되고 키 사이는 3차 에르미트 곡선이라 `cubic-bezier(1/3, y1, 2/3, y2)`와 똑같다. 한 속성의 두 축이 다른 곡선이면
  1초 60장으로 끊는다. 값은 보이는 자세와의 차이로 적는다(우리 상자가 그 자세로 놓여 있음).

  | 창 | 떠 있는 시간 | 닫힘(뿌리 투명도 1 → 0)과 같이 움직이는 것 |
  |---|---|---|
  | 라운드 시작 `round_start_dialog_in`·`_out` | 2.5초(1.167 + `_normalWaitTime` 1.0 + 0.333) | 마지막 0.2초. 판 높이 298.6 → 38, 왼쪽 부품이 가운데로 |
  | 전투 종료 `round_result_dialog_perfect`·`_miss`·`_done` | 3.0초 | 마지막 0.2초. 판 높이 298.6 → 139.1(완벽 291.6 → 132.1) |
  | 연합 방어 `help_battle_dialog` | 3.0초 | 전투 종료와 같은 꼴, 화살표는 오른쪽으로 빠짐 |
  | 시작 배너 `game_start_dialog_show` | 3.417초 | 2.7초부터 0.45초. 판 0.81배, 글 마스크 폭 525 → 0 |
  | 보스 시작: 혼자·숨은 라운드 `…_start_in` | 2.667초 | 마지막 0.3초. 띠 높이 520 → 161과 0.79배, 바탕이 어두워짐 |
  | 보스 시작: 협동 `panel_team_boss_start_in_01`·`_in_02`·`_out` | 3.8초(1.4 + 1.4 + 1.0) | 위와 같음 |
  | 판 끝 `battle_win_*`·`battle_lose_break_one_boss`·`battle_lose_all_out` | 1.967 / 3.0 / 1.967 / 2.1초 | 0.3초(전멸은 0.117초), 보스 시작과 같은 띠 |
  | 탈락 `battle_lose_you_out_show`·`_hide` | 단추를 누를 때까지 | 0.267초 접힌 뒤 단추의 일(관전·나가기)을 한다 |
  | 대기 창·아래 안내 띠 | 조건이 이어지는 동안 | 0.16초 투명도(`DefaultDialogSwitchTween`, OutQuad) |

  - 우르수스 단결단(`ui/prefab/banners.js`)의 라운드 시작도 들어옴 + 1.0초 + 나감이고 나감 클립을 제 길이로 재생한다. 테마 움직임을 끄면 나감 클립의 뿌리 투명도만 쓴다.
  - 라운드 시작에서 앞 라운드 수가 작아지며 이번 수로 바뀐다(`text_round_before`). 숫자 없는 전투 종료(`_done`)는 제목이 아래(`panel_right` y −15.1)에 있다.
  - 탈락 창의 얼굴은 `icon_02`·`icon_03`이 깜빡이며 사라지고 `icon_01`·`icon_04`가 남는다(전에는 반대로 그렸음).
  - **부품**(2027-01-01, 공식 클라 프리팹 — 전부 ① 공식 부품): 라운드 시작의 보스 예고 줄은 글을 판 아이콘 오른쪽 가림(`mask` 140×30, x +36) 안에 두고, 열릴 때만 켜지는
    더하기 빛 둘(`light_1`·`light_2`)을 판의 앞뒤에 둔다. 판 끝·탈락 창은 `group_dec_back`(옆줄·숫자·읽을거리 글), 가운데에서 좌우로 달리는 `line_left`·`_right`,
    쓰러뜨린 리더의 체크(`dec_right`·`_bg`), 리더 그림의 번쩍임 `img_glow`, 「처치」 도장의 빛 `desc_02`·`desc_03`, 전부 처치의 삼각형·막대·선, 전멸의 두 번째 십자,
    탈락 글씨를 여는 막대 `sprite_01`·`_02`까지 그린다. 9분할 십자·아래 글은 네 모서리(양 끝) 크기를 지키게 요소를 나눈다(전에는 늘어남).
  - **얼굴 반복**(`*_emoji_loop` 1.0초, 두 자세): `WINDOWS`의 `loop` 줄이 만든다. 우리가 지어낸 손 흔들기·떠다니기는 뺐다. 전투 종료의 불꽃 각도(0·45·90°)와 놓친 쪽의 칼(왼쪽, 24.2°)도 프리팹 값.
  - 판 끝·탈락 창의 가림은 `RectMask2D` softness(88×86, 붉은 두 창 88×66)만큼 가장자리가 흐려진다. 흐려지는 폭은 그 절반 [추정·엔진: Unity 기본 UI 셰이더의 식].
  - 빛 그림 셋(`ui/fxcommon`: `img_fx_light_sheet_soft`·`img_uifx_sweep_02`·`img_uifx_basicmask_05`)은 `extract.py --only ui/fxcommon`으로 뽑고, 없으면 그 빛만 안 그린다(`battleArt.js fxVars`).
  - **보스 라운드 시작의 부품**(2027-01-01, 전부 ① 공식 부품): 양옆 숫자 셋(`dec_num_*`)과 리더 표시 옆 00(`num_00`), 아래 두 읽을거리(제 가림 안의 끝부분만), 초상 뒤 그늘, 글 폭 + 186의 제목 그늘(협동에는 없음),
    숨은 라운드의 판 둘(0.6초에 `bg` → `bg_sp` + `sp_bg_doc_line`)과 경고 표시 빛 `glow`. 협동은 사람마다 피 선과 점, LP는 0.55초에 사라져 선을 타고(`_playerHpAnimDelay`), 가운데 네모가 0.82~1.2초에
    왼쪽부터 차며(`blood`) 합산 LP가 0.8초부터 0.36초 동안 0에서 오른다(`_totalHpAnimDelay`·`_totalHpAnimDuration`). 가운데는 원이 아니라 둥근 네모(`team_boss_blood`)와 빛나는 테두리 `team_boss_blood_frame`이다.
  - **셰이더·입자로 그리는 부품**(2027-01-01, 공식 클라에서 확인: 재질 값과 셰이더의 식 — 전부 ① 공식 부품): `ui/windowFx.js`가 부품마다 작은 캔버스에 공식 재질의 식(`ui/uiMaterial.js`의 `cd`·`ds`·`sc`, `ui/fxCommon.js`)으로 그린다.
    부품의 노드·색·곡선·재질 값은 손으로 적지 않고 `window_clips.py`의 `FX`·`PARTICLES` 표가 `ui/windowFxData.js`로 만든다. 판 끝 세 창: 리더 표시 위를 훑는 줄무늬 빛 `icon_add`, 표시에서 퍼지는 고리 `img_shape_circle`, 클리어 도장의 빛 `desc_01`;
    전부 처치의 줄무늬로 나타나는 두 표시 `icon_boss_*`(0.7초부터 — 전에는 0.45초에 그냥 떴다), 흐르는 판 빛 `effect`, 양옆 붉은 빛 `side_01`·`02`, 선 끝의 깜빡이는 점 `point_*`; 라운드 시작의 「획득」 빛 `glow`와 금빛 점 `dot`(0.833초부터 15개).
    시계는 그 창의 CSS 애니메이션이라 다른 부품과 어긋나지 않고, 알파가 0이거나 바뀐 것이 없으면 그리지 않는다(WebGL 렌더러는 페이지에 하나). WebGL이나 로컬 그림(`ui/battlefx`·`ui/fxcommon`)이 없으면 빛만 빠지고 표시는 그림 그대로다.
    함께 바로잡은 것: 판을 어둡게 하는 클립이 판 위의 빛까지 어둡게 하던 것, 표시 그림의 크기(추출 그림은 투명한 가장자리가 잘려 있다), 공식에 없던 리더 표시의 붉은 번짐. 점이 나오는 상자 면의 고르기는 [추정·엔진]. 재발 방지: `test/ui/window-fx.test.js`. [화면 미확인: 공식 화면과 나란히 본 적 없음]
  - **보스 라운드 시작의 셰이더 부품**(2027-01-01, 공식 클라에서 확인: 재질 값과 셰이더의 식 — 전부 ① 공식 부품, 그리는 길은 위와 같음): 리더 표시는 검은 덮개 `icon_boss`가 가운데부터 녹아(초록 0.896 → 0.129) 드러나고
    주황 빛 `icon_boss_add`가 번쩍인다. 숨은 라운드의 표시 `icon_boss_sp`는 줄무늬로 나타나고 `icon_add`가 번쩍인다. 창 전체의 빛 `color`, 숨은 라운드의 붉은 모자이크 `color_mosaic`, 초상의 빛 `desc_01`.
    고리 셋 `round_01`~`03`(지름 180·210·294)과 `round_add`는 꼭짓점 색이 아니라 재질 색(청록 #22e8bd, 숨은 라운드 #db331c)이고, 꼭짓점의 빨강은 고리 안쪽 반지름이다(문턱 = 2 × 빨강 − 1, `_DissolveNSmooth` 0이라 딱 끊김).
    그래서 고리는 원판으로 퍼졌다가 얇은 고리로 남는다. 전의 자홍 고리는 꼭짓점 색을 그대로 본 것이라 틀렸다. 협동은 사람마다 카드 옆 빛 `glow_out`이 0.55초에 선으로 밀려 나가고, 피 선의 빛 `add`가 0.63~1.02초에 선을 타고 가운데로 간다
    (9분할 그림이라 `uiMaterial.js`의 `slice`가 양 끝 크기를 지킨다). 초상은 둥근 그림 `mat_boss_img_mask`로 가장자리가 흐려진다(판 끝 창도 같은 재질). 공식에 없던 리더 표시의 주황 번짐은 뺐다.
    WebGL이나 그림이 없으면 고리와 빛만 빠진다. 재발 방지: `test/ui/window-fx.test.js`. [화면 미확인: 공식 화면과 나란히 본 적 없음]
  - **협동 보스 시작의 제목**(2027-01-01, 공식 프리팹 `panel_desc/text_desc`): 228×68.9 칸, 32, 줄 간격 0.7이라 한국어는 두 줄이다(전에는 600폭 한 줄). 한국어 제목의 첫 줄이 칸 폭과 1단위 안쪽으로 같아 어디서 끊기는지는 화면 크기마다
    갈리므로 두 줄을 고르게 나눈다(「힘을 합쳐 / 리더 적 섬멸!」) [추정·엔진: 공식이 끊는 자리]. 두 줄에 안 들어가는 번역은 글자가 작아진다(`fitLinesRef`).
  - 아직 안 그리는 것: 완벽한 작전의 `ui_particle`.
  - 추정: 「획득」 빛이 켜지는 때(0.8초, 색 키에서 읽음 — 재질을 안 읽음), 8인 협동의 팀 줄어듦과 1명일 때의 자리(공식 배치 없음).
  - 「움직임 줄이기」에서는 보이는 자세로 떴다가 같은 시간 뒤 사라진다.
  - 재발 방지: `test/ui/window-clips.test.js`(창의 타이머 = 클립 길이, 움직이는 부품이 마크업에 있음).
- **글 상자 넘침(measure `clipped text`)은 0으로 둔다**: 빽빽한 줄 높이의 글이 자기 상자를 넘으면, flex 안의 낱글 칸(놓친 수, 확인 창 단추 글, 전투 종료
  안내 `.btip__text` — 이것은 `overflow: hidden`이라 실제로 잘림)은 `line-height`를, 배치를 움직이면 안 되는 블록 글(결산 큰 제목·라운드 수·카드 숫자)은
  `padding-bottom` + 같은 크기의 음수 `margin-bottom`을 쓴다. 공식 크기 그대로인 flex 상자 안에 글을 바로 둔 배너 제목(`.prb__title`·`.prb__desc`·
  `.bhelp__title`·`.bbp__big`)은 줄 높이로 안 줄어들고 화면에서 안 잘리며, 번역이 공식 고정 폭을 넘는 것(결말 「시뮬레이션 중단」, 탈락 창 제목, 우르수스
  전투 종료)과 함께 상자를 안 바꾸고 spec `text.except`에 이유를 적는다.
- 라운드 시작 배너의 보스 예고 줄(`round_countdown`, 공식 클라 `CheckIfNeedRoundRemainTip`): 보스 라운드 − 현재 라운드가 1~`constants.bossTrailerStartRound`(3)일 때
  배너 위 91.6에 「剩余 N 回合」(20 #a6a6a6, 숫자 #ff682d) — KR 「남은 라운드 N」(우리 번역). 예전에 일부러 뺐던 것(위 「휴식 진입…」 절)을 2026-10-10 관리자 요청으로 넣음.
- 로딩 화면은 판 시작(BATTLE_CHECK, 3D 화면 처음 로딩)에만 — RESULT 단계에는 띄우지 않는다(위 판 끝 연출의 제보).
- 전투 시작 띠 없음: COMBAT의 upstream 「作战开始 / 各自行动阶段」 띠를 뺐다(관리자 제보 2026-10-10 「공식은 전투 시작 시 배너가 없음」) — 전투 시작은 라운드 띠의
  `trans_battle`(「전투 시작」)과 소리뿐. 휴식(PREP) 띠를 뺀 2026-10-08 결정과 같은 꼴.
- 남은 자금으로 준비할 때 묻는 창(관리자 제보 2026-10-10 「공식 UI로」): 공식 클라 `AutoChessBattleUIController._GetPreReadyTipGoldDialogTabInput` = 공식 확인 창
  `AutoChessConfirmDialogInPage`(`[uc]autochesscommon.ab` `auto_chess_confirm_with_cancel_view`) — 뒤 화면 흐림, 화면 너비 어두운 띠 `img_confirm_dialog_bg`(9분할
  40/40/42/42, 257 높이, y +39), 글 26 흰색, 그 아래 체크 줄(`img_confirm_dialog_check_box` / `_check_small` 21 + 22 #dcdcdc 「本局不再提示」), 띠 아래(y −140) 화면 반씩
  두 버튼(103 높이): 취소 = 회색 `img_confirm_dialog_btn_gray_bg`(9분할 20/20) + `img_confirm_dialog_cancel`, 확인 = 초록 `img_confirm_dialog_btn_green_bg`(22/322) +
  검게 칠한 `img_confirm_dialog_check` + #051511 글(뷰의 `_colGreenBtnText`/`_colGreenBtnIcon`). 조건은 그대로(클라 `IsNeedToShowPreReadyTipGold` = 자금 > 0, 전략이
  `noMoneyTipsBand` 밖). 체크하고 확인하면 이번 판에는 다시 묻지 않는다(클라 `AutoChessLocalCache.DataInScene.isPrevReadyGoldTipDisable` — 장면(판) 단위). 공식 문구
  (`AUTO_CHESS_BATTLE_PREP_READY_TIP_2` / `…_NOMORE`)는 클라 문구표가 없어 본문은 예전 우리 문장 [추정], 체크 글 「本局不再提示」 KR 「이번 판에는 다시 묻지 않기」는 우리 번역.
  흐림 세기·어둡게 하는 정도 [추정]. 그림(`ui/common`)이 없으면 예전 확인 창.
- 임시 정비 구역이 넘친 채 준비(관리자 결정 2026-10-10 「공식 창을 같은 모양으로, 문구는 우리 번역」): 공식 클라
  `AutoChessBattleUIController._EventOnPrepReadyBtnClick`은 준비를 누르면 `isHandOverflow`면 `tab_pre_ready_tip_hand_overflow`
  (`_GetPreReadyTipHandOverflowDialogTabInput`: 같은 확인 창, `AUTO_CHESS_BATTLE_PREP_READY_TIP_1`, 체크 없음 — 글은 띠 가운데 1080×200) →
  확인하면(`_HandleTabPrepReadyTipHandOverflow`) 이어서 남은 자금 창 조건을 보고 → `ReqPrepareReady`. 즉 공식은 **넘친 채로 준비할 수 있다**
  (아래 띠 HAND_OVERFLOW 「넘친 자원은 다음 라운드에 파기」와 같은 뜻). 그래서 서버 규칙도 바꿨다: `server/match/player/prep.js setReady`의
  `TEMP_NOT_EMPTY` 거절(upstream 원래 규칙, `docs/PLAYING.md` 「临时整备区有单位时不能准备就绪」)을 빼고, `m.private.canReady`도 임시 칸을 안 본다
  (`player/views.js`). 준비할 때 이미 있던 것은 그 휴식이 끝날 때(모두 준비해 일찍 끝나도) 마감 때와 똑같이 처리 — 오퍼레이터는 카드 풀로, 장비는 파기
  (`endPrep → resolveTemp`, 테스트 `test/match/temp.test.js` 실제 대전 경로). 준비 뒤에 들어온 것은 예전처럼 다음 휴식까지. 창 순서도 클라대로 넘침 →
  남은 자금(`screens/game.js toggleReady`). 글 「临时整备区中仍有单位，休整期结束时将被销毁。确定准备就绪吗？」 KR 「임시 정비 구역에 유닛이 남아 있습니다.
  휴식 기간이 끝나면 파기됩니다. 준비 완료하시겠습니까?」(우리 번역). 준비 버튼 아래 「임시 정비 구역 N개 대기」는 알림으로 남기되 버튼은 막지 않고, 판 위 줄
  설명(`underframe.js tempRowRule`)도 새 규칙대로. 감사(`tools/lib/audit.js`)의 「비지 않은 임시 칸으로 준비」 검사는 뺐다. AI는 예전처럼 스스로 비운 뒤 준비.
  임시 칸 뒤 숨은 대기열(2026-10-17, `sim.md` 「임시 정비 구역 뒤 숨은 대기열」)도 준비를 막지 않는다 — upstream `92b97ecb`의 대기열 준비 거절은 안 받음.
- 재접속 대기 마스크(관리자 요청 2026-10-12, 공식 클라 `AutoChessBattleUIController._reconnectWaitContainer` + common `auto_chess_reconnect_mask`): 판 안에서
  소켓이 다시 붙는 중(`reconnecting`)이면 연결 띠 대신(`ui/connBanner.js`) 화면 전체를 막는 판(`bg_block`) + 아래 `bg_lower_tile`(218) + 바닥에서 80 위 60 높이 띠 —
  양옆 주황 `banner_orange_tile`, 가운데 540 폭 `banner_black_tile`, 옆 선 `banner_frame`(9분할 8|18, 오른쪽 뒤집음, ±197.5), `banner_dec`, 가운데 `icon_waiting`(35,
  #ef7c39) + 「等待重连中......」(22 #ef7c39, 프리팹 원문) — KR 「재연결 대기 중......」(우리 번역). 공식처럼 「立即重连」 버튼이 없다(포커스·온라인 때 즉시 재시도는
  그대로). 아이콘 깜빡임 [추정]. 서버 재시작 카운트다운 뒤의 「재시작하는 중」 띠는 그대로.
- 서버 끊김 창(공식 클라 `_HandleServerLost` → `tab_server_lost_dialog`, `_GetServerLostDialogTabInput`: `AutoChessConfirmDialogInPage` 확인 버튼 하나,
  `AUTO_CHESS_BATTLE_SERVER_LOST_TIP` 또는 비활동 종료 `…_TIP_NEGATIVE_PLAY`, 확인 → `QuitGame`): 진행 중인 판(RESULT 전)에서 `room.closed`가 오거나 새 세션(서버
  재시작)이 되면 바로 로비로 보내지 않고 판 화면 위에 확인 하나짜리 창(`auto_chess_only_confirm_view`: 띠·글은 확인 창과 같고 버튼이 화면 너비 하나, 초록 판
  [추정 — 빨간 판도 있음])에 이유 글(닫힘 이유 문구, 모르면 「与服务器的连接已断开」 KR 「서버와 연결이 끊겼습니다」 — 우리 번역)을 띄우고, 확인해야 로비로
  (`main.js serverLost`). 브리핑·전략 선택 화면에서도 같은 창이 뜬다(`screens/game.js GameScreen`; 판 화면에만 있어서 그 두 화면은 안내 없이 멈춰 있었다, 2026-11-07). 그림이 없으면 예전처럼 로비 + 토스트.
- 혼자 판 이어하기 창(공식 클라 `EventOnShowSingleResumeDialog` → `tab_single_resume_dialog`, `_GetSingleResumeDialogTabInput`: 확인 버튼 하나,
  `AUTO_CHESS_BATTLE_SINGLE_RESUME_DIALOG`, 확인 → `ReqResumeSingleMode`): 판 화면이 이미 진행 중인 혼자 판으로 열릴 때(새로고침·새 탭; INFO_CHECK·BAND_DRAFT·
  BATTLE_CHECK·RESULT 제외, `battleArt.js soloResumeDue`) 같은 창에 「存在进行中的模拟，是否继续？」 KR 「진행 중인 시뮬레이션이 있습니다. 이어서
  진행하시겠습니까?」(우리 번역). 전투 중이면 창이 떠 있는 동안 일시정지(`g.pause`, 일시정지 화면은 창 뒤에 안 띄움)하고 확인하면 이어 감. 서버 규칙은 그대로
  (끊긴 동안 혼자 판은 예전처럼 서버가 이어 감 — 공식은 멈춰 둠 [추정 차이]); 휴식은 시간 제한이 없어 창만.
- 핑 판(`panel_ping`, `AutoChessBattleUIPingPanel`): 위 왼쪽 나가기 버튼 옆 `img_delay_bkg` 76×24, 글 흰색 16(best fit 1–16 — 「9999ms」까지 16에 들어감) — 글은
  숫자와 「ms」만(`autoChessData.constData.pingConds` 「<@ping.low>{0}</>ms」, CN 표 2026-11-01부터, 공식 CN 화면 2026-11-18; 예전 표·KR·EN 클라는
  「当前延迟{0}ms」·「PING {0}ms」·「Current ping: {0}ms」), 숫자 색 `gamedata_const` richTextStyles `ping.low/medium/high` #7fa826 / #ec7a00 / #ff3d3d
  (1 / 60 / 200 ms 기준). 그림이 없으면 upstream 알약. 모드 표시 아래(아래 「규정 전투 HUD 모드 표시」, 두 시즌).
- 위수협약 토스트(`auto_chess_notify_taost`, 공식 클라 `AutoChessUtil.ShowTextToast` — 전투·상점·방·결산의 토스트가 모두 이것): 판 화면이 열려 있고 그림이 있으면
  모든 토스트를 346×114 판(`img_toast_bg`, 「i」 표시 포함, 텍스처는 rect 379×181 안 18/19) + 글 230×80(+40, 20 흰색)으로. `html.sp-ac-toast`(`screens/game.js`).
  - 자리와 움직임(판 화면의 모든 토스트, 그림이 없어도; `css/components.css` `.sp-in-match .toast-host`, `ui/toasts.js` `MATCH`): 화면 오른쪽 끝에 붙고 위에서 61.5단위, 간격 10. 0.4초에
    오른쪽 밖에서 밀려 들어오고, 3초 뒤 0.4초에 되돌아 나가며 그 아래 토스트가 올라온다. 새 토스트는 맨 아래, 5개를 넘으면 가장 오래된 것부터 나간다. 떠 있는 것과 같은 글은
    다시 띄우지 않고 시간도 늘리지 않는다. 눌러서 닫히지 않고 밑의 보드가 눌린다(프리팹의 그림·글이 모두 raycast 대상이 아님). 준비 단추 위를 잠깐 덮지만 눌린다.
  - 근거(EN 공식 클라): `UINotification.HostImpl.SelectLayouter`(`UITextNotifyView`는 `IFloatNotifyView`가 아니라 `UINotificationSlideLayouter`), 씬의 `ui_notification/slide_layout`(위끝 −61.5,
    `VerticalLayoutGroup` 오른쪽 위 정렬·간격 10), `UINotificationSlideLayouter`(`TWEEN_DURATION` 0.4), `NotifyViewHost`(`DEFAULT_DURATION` 3, `MAX_TOAST_COUNT` 5),
    `AutoChessUtil.ShowTextToast`(`useDeduplicate` 기본 참), 새 것은 `SetAsLastSibling`. 움직임의 가속은 클라 `DOTweenSettings`의 `defaultEaseType` 6(OutQuad).
  - 노치 쪽 여백(`--sa-r`·`--sa-t`)만큼 안으로 들인다(우리 휴대폰 규칙). 판 밖(로비·대기실) 토스트는 예전대로 위 가운데.
  - 확인: `test/toasts.test.js`, `test/ui/mock.e2e.test.js`(자리·연결 배너), `test/ui/devices.e2e.test.js`(노치 여백).
- 결산 「战斗中...」(`auto_chess_settle_game_player_item` `panel_battle`, 19 #e4e4e4 on `round_battle_bg`): 공식은 탈락해 먼저 결산으로 나간 사람에게 아직 싸우는
  팀원을 보여 주지만, 우리 서버는 판이 끝날 때 모두에게 한 번 결과를 보내 이 상태가 생기지 않는다 — 넣지 않음(먼저 나간 사람의 중간 결산이 서버 기능으로 생기면 그때).
  결산 좋아요는 서버 기능이 필요해 관리자 결정 2026-10-12로 빼 둠(관리자 노트).

## 본판 정보의 맹약·결장 오퍼레이터를 공식 정보 화면 모양으로 (2026-10-11, 관리자 요청)

브리핑(「1/2 确认本局信息」) 오른쪽 열과 전략 선택의 「本局信息」 창(둘 다 `public/js/ui/matchInfo.js`)을 클라의 정보 화면
(`ui/autochess/[uc]autochessouter.ab` `auto_chess_stage_info_dialog` / `_state` → `prefab_auto_chess_stage_info_view`)대로 그린다. 2단 배치는 그대로
(관리자 결정 2026-10-11 「지금 2단 배치 유지」 — 공식은 적 → 결장 → 핵심 → 부가 세로 한 줄).

- 맹약 칸(`prefab_auto_chess_stage_info_bond_item` 110 × 160): 켜진 맹약은 민트 원판 `img_bond_bkg`(131 × 130, 가운데에서 15 위) 위에 어두운 문양
  (60 칸, 색 #031712), 꺼진 맹약(뽑힌 집합 D)은 회색 `img_bond_banned_bkg` + 회색 문양(#c9c9c9) + 금지 표시 `img_bond_banned`(38, 원판 가운데에서
  (29, 32)), 이름은 가운데 50 아래 19 크기 #f4f4f4 60 %. 예전 upstream 원판(SVG 단계 고리·✕·빨간 결장 인원 배지)은 뺐다 — 인원은 툴팁(아래 「맹약 아이콘의 상세 툴팁」)과
  아래 맹약별 목록에 있다. 그림은 로컬 클라 추출물 `ui/outer`, 없으면 CSS 원.
- 제목 줄(`perm_bond_title` = 핵심 맹약 / `temp_bond_title` = 부가 맹약 / `chess_banned_title`): 바 그림 `img_group_title_perm_bond`(핵심, 가로 반복) /
  `img_group_title`(9칸 늘이기 — 경계 L41 R492라 「RHODES ISLAND STRONGHOLD PROTOCOL」 로고가 오른쪽 끝에 한 번; 예전 가로 반복은 로고가 막대 가운데에도 찍혀
  제목 뒤 칩과 겹쳤다)과 아이콘 — **핵심 맹약 = 빛살 `img_title_icon_temp_bond`, 부가 맹약 = 날개 `img_title_icon_perm_bond`**(그림 이름과 반대; 모든 모드,
  브리핑·전략 선택·선발 편성 확정 3/3의 「시뮬레이션 정보」 창 모두). 공식 CN 규정 화면 셋(2026-11-18)이 그렇고, 관리자가 맹약 하반기 공식 화면도 같음을 확인했다
  (관리자 결정 2026-11-18, 공식 화면 확인; 클라가 어느 제목 프리팹을 어느 목록에 붙이는지는 읽지 않음). 예전엔 프리팹 이름대로 핵심 = 날개였다. 결장 수는 제목 바로 뒤(바 그림
  오른쪽 로고와 겹치지 않게). 재발 방지: `test/ui/match-info.test.js`(「the title icons as the official screens」).
- 결장 오퍼레이터는 **맹약별**(`prefab_auto_chess_stage_info_chess_banned_group`): 왼쪽 꺼진 맹약(110 × 130, 문양 45), 구분선 `img_bond_banned_split`, 그 맹약의
  결장 오퍼레이터(130 칸, 7 간격). 오퍼레이터 그림(`matchInfo.js ChessIcon`, 전략 선택의 선발 프리셋 칸과 판 안 「시뮬레이션 정보」 탭도 같은 것)은 공식 `auto_chess_outer_common_chess`(이 항목이 불러오는
  `AutoChessCommonChessView`)와 `chess_banned_item` 값대로: 그림 90, 그 뒤 흰 카드 `img_chess_bkg`(색 변경 없음, 109 × 107 = 카드 96 × 95 + 오른쪽·아래 옅은 그림자, 그림 왼쪽 위에서 2.5 밖),
  단계 그림 35가 그림 왼쪽 아래 모서리에서 9.1씩 밖으로, 결석이면 30 % 회색 `img_chess_banned_mask`(94 × 95)가 그림과 카드를 덮고 `img_chess_banned`(73, 그림 가운데에서 (33, 32))의
  빨간 삼각형(34)이 카드 오른쪽 위 모서리에 닿는다(관리자 요청 2026-10-13, 공식 화면 대조). 공식 클라 근거: `AutoChessStageInfoGroupViewModel._LoadBondDataFromIdRange`가
  `bannedBondList`의 맹약마다 `AutoChessStageInfoChessGroupModel`을 만들고, `LoadData`가 그 맹약 멤버 중 `CalculateBannedChessIdList`에 든 것을 넣는다 →
  두 맹약이 다 꺼진 오퍼레이터는 두 묶음에 다 나온다. `_RefreshChess`는 멤버 수가 0이어도 묶음을 넣고, 6명마다 줄을 나눈다(두 번째 줄부터 맹약 칸 없음 — 우리는
  가로 폭에 맞춰 감싼다).
- 모드가 끄는 맹약(표준 시뮬레이션의 10개 — 라테라노·에기르·카시미어 등, 규정 시즌 모드의 8개)은 맹약 줄에도 결장 묶음에도 **아예 없다**(2026-11-16 공식 클라에서 확인:
  `_LoadBondDataFromIdRange`가 모드 `activeBondIdList`에 없는 맹약을 건너뜀). 그래서 회색은 뽑힌 맹약(D)뿐이고 범례의 「或本模式禁用」도 뺐다. 결장 묶음은 D의 맹약마다
  하나(비어도, 위 `_RefreshChess`), 모드가 끈 맹약으로만 결장된 오퍼레이터는 어느 묶음에도 없어 목록에 안 나온다. 제목 옆 결장 수(공식 `chess_banned_title`에는 수 칸이
  없음 — 우리 것)는 목록에 나온 오퍼레이터 수다(`matchInfoModel` `banned`; 판 안 「시뮬레이션 정보」 탭의 수도 같은 값). D 맹약과 모드가 끈 맹약을 함께 가진 결장 오퍼레이터는
  D 묶음에 나온다 [추정·서버: 공식 서버의 팀 정보 `bannedBond`에 모드 비활성 맹약도 드는지 모름 — 안 들면 `CalculateBannedChessIdList`가 그 오퍼레이터를 결장으로 안 셀 수 있음].
- 순서(같은 날 공식 클라에서 확인, `AutoChessStageInfoBondViewModel.CompareTo`·`AutoChessStageInfoChessGroupModel.CompareTo`): 맹약 줄(핵심·부가 각각)은 안 꺼진 맹약 먼저,
  꺼진(D) 맹약 뒤, 그 안은 표 `identifier` → `bondId`(문자열 순). 결장 묶음도 같은 비교(모두 꺼졌으니 `identifier` → `bondId`) — 핵심·부가가 `identifier`로 이어진다.
  예전엔 `bondOrder` → `identifier`로 꺼진 칸이 제자리였고 조화(`maniShip`, `bondOrder` 1)가 부가 맨 앞이었다. 시즌 갈래 없음 — 읽은 EN 클라는 맹약 시즌 코드이고, 관리자가
  맹약 시즌 옛 공식 영상에서 꺼진 맹약이 뒤인 것을 확인해 두 시즌 모두 클라대로(관리자 결정 2026-11-16).
  재발 방지: `test/ui/match-info.test.js`(`assertClientOrder` — 합성·표준·극한 시뮬레이션 판에서 모드가 끈 맹약이 줄에 없는지, 줄·묶음 순서).
- 판 안 「시뮬레이션 정보」 서랍(`ui/enemyDrawer.js InfoTab`)도 결장 오퍼레이터 묶음을 브리핑과 같은 공식 `chess_banned_group` 모양으로 그린다(`matchInfo.js BannedGroups`:
  꺼진 맹약 원판 → 구분선 → 결장 오퍼레이터, 서랍 폭에 맞춘 작은 단위; 오퍼레이터를 누르면 카드가 열림. 관리자 요청 2026-10-31 — 그날 먼저 넣은 맹약 칩 + 결장 수 배지 모양을 대신함). 서랍은 ✕·왼쪽 돋보기·Esc 말고
  서랍 밖을 눌러도 닫힌다(서랍이 연 카드·맹약 팝업·대화상자 안은 그대로, `gameLogic/shortcuts.js drawerClosesOnPress`; 관리자 요청 2026-10-31).
  결장 오퍼레이터 위에는 핵심 맹약·부가 맹약(관리자 결정 2026-11-18 — 공식 판 안 플레이어 정보 창 `autochess_hud_player_info_dialog`에는 맹약 칸도
  결장 칸도 없어 우리가 더한 것). 같은 날 관리자 결정(시안 A)으로 내 전략 칸 아래는 전략 선택 「맹약 정보」 창의 내용을 그대로 쓴다(`matchInfo.js MatchInfo`
  하나 — 서랍만의 맹약 줄·제목을 없앰): 핵심 맹약·부가 맹약·금지 오퍼레이터가 각각 공식 제목 막대 그림이 있는 칸이고, 회색 범례 줄, 커스텀 판의 규칙 차이,
  1인 규정의 두 핵심 묶음(읽기 전용)도 그 창과 같다. 다른 점은 크기(`--ou` = max(.0064rem, .46px) — 1920×1080에서 .64 px(데스크톱·휴대폰 844·740 모두 핵심 맹약 첫 줄 8개, 부가 맹약 1920 9개·844·740 8개), 휴대폰은 창과 같은 하한이라
  카시미어·라이타니엔 같은 긴 이름이 옆 이름에 닿지 않음)와 결장 오퍼레이터를 누르면 카드가 열리는 것(`onChess`)뿐. 「전장: …」 줄은 없앴다(관리자 결정
  2026-11-18 — 필드에 이미 보임). 1인 규정 부가 맹약 제목의 「일부 맹약의 오퍼레이터 편성이 불완전함」 칩은 맹약 줄 칸의 단위(`--ou`)로 그린다 — 게임 화면의
  HUD 단위 `--u`가 물려 내려와 칩이 HUD 크기(22 px)로 커지고 제목이 한 글자씩 세로로 밀렸다(관리자 제보 2026-11-18). 제목 줄은 늘 한 줄이다(관리자 결정
  2026-11-18 — 처음엔 휴대폰에서 칩이 다음 줄로 내려갔다): 제목은 줄지 않고, 영문 작은 글자가 먼저 비켜나고, 그래도 넘치면 칩 글자가 줄어들며(`matchInfo.js fitTip`,
  8 px까지) 끝에는 「…」(전체 문구는 툴팁). 휴대폰 740·844 서랍에서 칩 9 px 한 줄. 1인 규정 묶음 칸 [화면 미확인].
  재발 방지: `test/ui/match-info.test.js` 「the drawer on a phone」.
  재발 방지: `test/ui/match-info.test.js`(「the in-game 本局信息 tab on a real match」 — 실제 판 경로에서 서랍이 창과 같은 `MatchInfo`·모델·`onChess`를 쓰는지, 전장 줄 없음).
- 서랍의 틀·전략 칸·색(관리자 결정 2026-12-22, 시안 A): 틀은 공식 판 안 플레이어 정보 창 `autochess_hud_player_info_dialog/view_root`(바탕
  `bg_player_info`), 내 전략 칸은 그 창의 `mode_info_group`(판 `band_info_board` 88×87, 그림 81, 꼬리표 `team_info`·`info` 52×12, 이름 20 흰, 설명 16 흰 60 %)이다. 예전 CSS 틀(호박색 모서리)과 민트 바탕 전략 띠를 대신한다.
  **자리와 폭은 공식과 일부러 다르다**(관리자 결정 2026-12-22): 공식 창은 왼쪽 위 (129.5, 62.5)의 417×443단위인데, 우리 창은 화면 가운데 위 정렬(위 1.08rem)에 폭 7.4rem(1920에서 740×640,
  높이 상한 `100% - 4.4rem`)이고 휴대폰(높이 600 이하 터치)은 글자 하한 때문에 폭 max(7.4rem, 480px)이다. 단위 `--iu` = `--ui-u`(휴대폰은 .83 px 이상), 글자는 px 하한(본문 11–12, 작은 말 10). 그림이 없으면 같은 자리에 평면 바탕과 글자 꼬리표.
  그 밖에 공식과 일부러 다른 것: 바탕 뒤에 어두운 색 60 %, 탭과 ✕(공식 창에 없음, 모드 줄 자리), 맹약·금지 오퍼레이터 칸, 전략 이름 옆 효과 이름,
  모드 줄과 빠진 맹약 칸 없음. 팀원을 정찰할 때는 `team_info` 꼬리표 자리에 「{이름}의 전략」. 재발 방지: `test/ui/match-info.test.js`(전략 칸의 꼬리표).
  - 「적 정보」 탭은 줄 모양 그대로 색만: 빨강은 리더(테두리·꼬리표·리더 칸), 금색은 수배 글자에만, 정예·공중·호위·특훈 꼬리표는 한 회색, 적 수는 흰색. 긴 적 이름은 말줄임 없이 줄을 바꾼다.
  - 「적 정보」 탭의 리더 칸은 지금 라운드의 리더다(`gameLogic leaderIdOf`): 히든 코어 라운드는 정비부터 히든 코어 리더와 「{r}라운드, 히든 코어」, 그 전은 최종 공세의 리더. 적 목록은 자기 것(`m.private.nextEnemies`)이고, 자기 것이 없는 관전석·탈락한 박사는 보고 있는 박사의 것이다 — 정비는 `m.field`, 전투는 `b.start`의 `nextEnemies`(`server/match/match/watch.js _followedEnemies`). 재발 방지: `test/ui/enemy-drawer.test.js`.
  - 서랍이 연 카드(적·금지 오퍼레이터)는 다른 카드처럼 화면 왼쪽 끝에 붙어 열리고(관리자 결정 2026-12-22), 서랍 왼쪽 일부와 겹친다.
  - 휴대폰 터치 칸: 「적 정보」 탭은 최소 폭 44 px, 적 줄은 보이는 높이 43.5 px 그대로 위아래로만 넓힌다(`devices.css`, 줄 간격 5 px 안).
- 공식 제목·안내 문구는 프리팹에 없고(실행 중 문구표 키로 채움) 클라 문구표도 없어 예전 우리 문구(核心盟约 / 附加盟约 / 本局禁用干员)를 그대로 쓴다.
  `perm/temp_bond_title`의 `text_tip`(`hasBondBanned`일 때 뜨는 안내) 내용은 모른다 — 대신 범례 한 줄. 1인 규정은 공식 화면에 보인 대로 부가 맹약 제목 뒤 칩
  「部分盟约所含干员阵容不完整」이고 범례 줄이 없다(아래 「1인 규정 브리핑 두 단」).
- **맹약 아이콘의 상세 툴팁**(관리자 결정 2026-12-27, 시안 A; 공식 화면에는 이 툴팁이 없다): 맹약 아이콘에 마우스를 올리면(휴대폰은 길게 누르면) 맹약의 내용이 나온다 — `ui/matchInfo.js BondHover`(자리)·`BondTip`(내용).
  브리핑, 전략 선택·선발 편성 확정의 「맹약 정보」 창, 판 안 「시뮬레이션 정보」 탭의 맹약 줄과 금지 오퍼레이터 묶음, 1인 규정의 두 묶음과 부가 맹약이 모두 이것을 쓴다. 누르기는 그대로다(1인 규정은 묶음 고르기).
  - 내용: 원판(맹약 칸과 같은 `img_bond_bkg`·`img_bond_banned_bkg`), 이름, 핵심/부가, 활성화 필요 인원, 뽑힌 맹약(D)이면 등장하지 않는 오퍼레이터 수, 설명, 해당 오퍼레이터(`ChessIcon` + 이름 — 툴팁 위에는 마우스를 올릴 수 없어 이름을 따로 적는다).
  - 해당 오퍼레이터(`gameLogic bondRoster`, S.W.E.E.P. 보고서의 맹약 판도 같은 함수)는 내 선발을 포함하고, 금지된 오퍼레이터를 빼지 않고 금지 표시로 뒤에 둔다. 등장하는 쪽 먼저, 그 안은 판 안 맹약 팝업과 같은 순서(`bondMembers`: 티어 낮은 순, 관리자 결정 2026-12-27). 지금 배치한 인원은 판 안 맹약 팝업의 몫이라 넣지 않는다.
  - 크기: 폭 `max(5.6rem, 420px)`, 휴대폰의 초상 34 px. 이름은 가장 긴 낱말이 칸보다 넓을 때만 7 px까지 줄고, 그래도 넓으면 낱말 안에서 줄을 바꾼다(`fitLine`; 한국어 팩의 `overflow-wrap: anywhere`를 이 칸에서 되돌려야 줄어든다).
  - 자리(`components.js tipPosition`, 모든 툴팁 공통): 위 → 아래 → 둘 다 안 들어가면 넓은 쪽 옆, 늘 화면 안.
  - 재발 방지: `test/ui/match-info.test.js`(「BondTip」·「tipPosition」).
- **맹약을 보여 주는 공용 부품**(관리자 결정 2026-12-28; `ui/bondInfo.js`): 판 안 맹약 팝업(`bondStrip.js BondPopup`), 위 툴팁(`BondTip`), S.W.E.E.P. 보고서의 맹약 판(`screens/sweep.js BondPanel`)은 원판과 문양(`BondEmblem`), 핵심/부가(`bondKind`), 설명과 임계 조력의 규칙 글(`BondText`), 오퍼레이터 목록(`BondOps`)을 이 부품으로 그린다. 무엇을 읽고 어떤 구조로 두는지는 부품이 정하고, 화면은 `look`(CSS 클래스 이름)과 초상만 준다 — 팝업은 전투 창, 보고서는 도감의 공식 그림을 따르므로 모양은 화면마다 다르다. 배치 인원·중첩·현재 효과·누르기는 팝업에만, 「대체」 표시는 보고서에만, 금지 표시와 안내 문구는 툴팁에만 있다. 맹약의 내용을 보여 주는 화면을 더할 때는 `look`을 하나 더한다.
- 창은 이제 데스크톱에서도 본문이 스크롤된다(공식도 스크롤 뷰). 테스트: `test/ui/match-info.test.js`, 브라우저 `test/ui/match-info.e2e.test.js`.
- 맵 미리보기(관리자 요청 「맵 이름 아래에 어떤 맵인지」; 2026-10-15부터 전장 카드 전체가 캐주얼 규칙 모드만 — 클래식은 「미확인 전장」, 이 파일 「규칙 모드 — 클래식·캐주얼」): 공식 일반 스테이지는 `arts/ui/stage_mappreview_*.ab`
  (`dyn/arts/ui/stage/mappreviews/<stage>.png`, 512 × 512, 실제 3D 장면을 위에서 약간 기울여 찍은 그림 + 빨강 침입·파랑 보호 지점 상자)를 쓰는데, EN·CN 클라 모두
  위수협약 전장(`act1autochess_m01`…`act2autochess_m04`)의 그림이 없다(2026-10-11 전수 확인). 관리자 결정(2026-10-11 「도구로 한 번 캡처」):
  `tools/map-previews.mjs`가 실제 Chrome(GPU)로 우리 3D 보드(`render/board3d` + 공식 장면 추출물)를 공식 미리보기처럼 그린다 — 왼쪽 일반 전장
  (프레임 r7–13 c0–10: 행 13은 빨강 침입 상자, 조명 영역 `AREAS.normal[0]`, 그 밖은 게임처럼 어둡게), 피치 30°(클라 전투 카메라), 빨강 침입·파랑 보호 상자 포함.
  공식은 정사각이지만 브리핑 배치 때문에 가로 1024 × 448(16:7) WebP(관리자 결정 2026-10-11 「맵 이미지를 가로로 긴 비율로」; 세로로 길게는 「보기 좋지
  않음」으로 뺐다): 필드는 가운데 3.6:1 띠(`BAND`, 게이트 상자 높이 여유) 안에 맞추고 위아래·좌우는 주변 풍경 — 카드가 잘라도 필드는 안 잘린다.
  결과는 로컬 추출물과 같이 `public/assets/local/stage/preview/<stageId>.webp` + `data/local-assets.json` `stage/preview`(`webp: 'lossy'`, PNG 짝 없음;
  git 밖, deploy.sh가 내용 비교로 복사), 다시 만든 뒤 `tools/build-browser-resources.mjs`. 카메라·범위는 일반 스테이지 그림을 눈으로 맞춘 것 [추정].
- 전장 이름(카드 제목 줄, 「본 판 정보」 탭, 커스텀 규칙의 전장 목록): 공식 표(`stageDatasDict`는 `stageId`·`mode`·`weight`뿐)에도 공식 정보 화면에도 전장 이름이 없다 — 규정 공식 브리핑은 맵 미리보기(돋보기)만 보인다(공식 화면 2026-11-11). 전투 시작 띠 `panel_battlestart`의 `text_stage_name`은 모드 이름(표준 시뮬레이션 등, `UIStageInfo`)이다. 그래서 이름은 PRTS가 붙인 번호 + 그 전장의 특수 지형·환경 장치다: 맹약은 PRTS 卫戍协议 조사 (「战场#05(下半) 源石流发生装置」), 규정은 PRTS 卫戍协议·规程/战场一览(#01–#06·#09–#12, 2026-11-15 확인 — 번호는 장치·타일로 맞춤: m04 활성 오리지늄, m05 오리지늄 기류 발생 장치, m06 늪지대 제어, m09 은신 모듈(`tile_duel_grassland`), m10 염괴포, m12 최적화 모듈(`tile_speedup`); m01–m03·m11은 번호만). 모두 `docs/research/05-maps.json` `stages[id].name`에 두고 `tools/build-data.mjs stageDisplayName`이 읽는다. 한국어는 `public/i18n/ko/manual.json`(규정 타일 이름 「은신 모듈」·「최적화 모듈」은 KR 표에 없어 KR 말투로 — 隐匿 → 은신, 模块 → 모듈), 영어는 `tools/i18n/fallback-remake.json`. 이름 없는 전장은 2026-11-15까지 브리핑 카드에 `act3autochess_m01` 같은 ID를 보였다. 공식 규정 브리핑엔 이름 줄이 없지만 규정 카드도 맹약처럼 이름 줄을 둔다(관리자 결정 2026-11-15: 어느 맵인지 바로 보이고 두 시즌 화면이 같다).
  재발 방지: 원인 제거 — `stageDisplayName`이 조사 목록에 이름이 없는 전장에서 ID로 떨어지지 않고 빌드를 멈춘다.
- 브리핑 왼쪽 열(관리자 결정 2026-10-11, 오른쪽 맹약 열과 높이 맞춤): 위에서부터 적 정보 블록(제목·보스·특훈 적) → 전장 카드(라벨과 이름 한 줄, 그 아래 가로
  미리보기). 전장 카드가 열의 남은 높이를 다 차지하고 그림이 그 높이를 채워(`object-fit: cover`), 왼쪽 열 끝이 맹약 열 끝과 같다(1920 × 1080·844 × 390, 보스
  글 길이와 상관없이). 그림 최소 높이 1.82rem(≈ 카드 안쪽 폭 / 3.2)이라 상자가 띠보다 넓어지지 않는다. 그림이 없으면 예전 한 줄 카드. 넘치면 열이 스크롤.
  테스트 `test/map-previews.test.js`(도구 상수·연결만 — 그림은 Chrome과 추출물이 있어야 함).
- 적 정보는 공식 정보 화면대로(관리자 요청 2026-10-11 「공식 UI가 있으면 그거 쓰고」): 제목 줄 `enemy_title`(`img_group_title` + `img_title_icon_enemy`,
  글 「敌方情报」), 보스 칸 `panel_boss`(213 × 208 `img_boss_bkg` 안에 165 아이콘, 그 아래 `img_boss_name_bkg` 이름표 #ffae13 — 공식 이름표 글은 모름, 우리는
  「第 N 回合 · 最终攻势」, 오른쪽에 이름·능력 목록 — 글자는 관리자 요청으로 공식보다 한 단계 크게: 이름 31·능력 17 단위). 예전 upstream 주황 실루엣 원은 뺐다.
- 특훈 적: 공식은 `panel_enemy`(`img_normal_enemy_bkg`) 위 140 × 195 아이템(아이콘 128 + 이름 21, 설명 글 없음)인데 너무 휑하다는 관리자 의견으로, 보스 아래
  가로 3칸 카드(관리자 결정 2026-10-11): `img_content_bkg` 타일 + 보스 이름표의 주황 위쪽 선, 아이콘은 보스와 같은 `img_boss_bkg` 틀, 이름 #f4f4f4는
  「特训敌人·」 앞말을 뺀 종류만(게임 안 적 서랍 `enemyDrawer.js`와 같은 방식, 전체 이름은 툴팁), 설명은 `text_desc`처럼 60 %. 머리글 「SPECIAL ENEMIES 特训敌人」.
  공식 화면은 보스와 특훈 적이 한 줄(670 + 486)이지만 우리 열이 좁아 보스 아래로 내렸다. 글자 크기는 화면 비율대로(px 하한 없음 — 폰에서도 스크롤 없이 들어감).

## 결산 대미지 · 연합 방어 탭 (2026-10-12, 관리자 결정)
- 공식에 없는 기능(`feat`). 관리자 요청 2026-10-12: 「결산화면에 오퍼레이터별로 보스에게 데미지를 입힌 수치를 그래프로」, 이어서 「동맹 유저가 놓친 적들을
  누가 얼마나 많이 잡아줬는지도」, 「보스별 데미지와 전체 데미지도 같이」. 시안 세 개(카드 안 막대·탭 분리·플레이어별 누적 막대) 중 탭 분리로 진행.
- 화면(`public/js/screens/resultCharts.js`, 계산은 `public/js/ui/gameLogic/resultCharts.js`): 결산 오른쪽 머리가 「同盟成员 | 伤害 | 联防」 탭이 된다.
  결과에 오퍼레이터별 수치가 없으면(옛 결과·옛 통계 기록) 지금처럼 머리글만.
  - 伤害: 보기 하나에 막대 하나(관리자 결정 2026-12-29). 고르는 칸은 「시뮬레이션 전체 / 리더 적 합계 / 최종 공세 / 히든 코어」이고 치른 리더 라운드만
    나온다(히든 코어를 안 치렀으면 「시뮬레이션 전체 / 최종 공세」, 리더 적과 안 싸웠으면 칸 없이 전체). 처음 보기는 리더 적 합계(하나만 치렀으면 그 라운드).
    목록은 고른 보기의 대미지가 0보다 큰 오퍼레이터만: 전에는 전체 대미지 열을 늘 나란히 그려서, 리더 적을 때린 적 없는 판매된 오퍼레이터가 리더 적 보기에도
    남았다. 최종 공세에서 때린 뒤 판 오퍼레이터는 그 보기에 「판매됨」으로 남는다. 호위 적에게 준 대미지는 리더 적 대미지가 아니라 전체 대미지에만 든다.
    줄 끝은 비중: 리더 적 보기는 리더 적 HP, 전체 보기는 동맹의 입힌 대미지에 대한 것. 위 막대: 리더 HP를 플레이어 몫으로 나눈 것(전체 보기면 동맹 입힌 대미지 몫),
    남은 HP는 빗금. 솔로는 막대 없이 「领袖生命值 400万 / 400万 · 已击败」 글자만(관리자 결정). 상위 10명, 「显示全部」.
    재발 방지: `test/ui/result-charts.test.js`.
  - 联防(협동만, 솔로는 탭을 숨김 — 관리자 결정): 연합 방어 횟수 · 넘어간 적 · 동맹이 처치(%) · 돌파, 「协助方 / 受助方」 둘 다(관리자 결정),
    오퍼레이터별 처치 순위(상위 8). 受助方 막대 = 넘어간 적: 처치한 플레이어 색 칸 + 「其他」(오퍼레이터 외) + 빗금(돌파).
  - 소환물이 준 대미지·처치는 소환한 오퍼레이터에 합치고 「含召唤物」(관리자 결정). 판매된 오퍼레이터도 나오고 흐리게 「已出售」.
    「已出售」는 결산 때 가지고 있지 않은 오퍼레이터에 붙는다. 탈락하거나 중도 퇴장한 플레이어는 나가는 순간에 가지고 있던 것으로 가린다
    (`PlayerState.ownedAtOut`): 탈락 처리가 편성·정비 구역·임시 정비 구역을 비우고 기물을 공용 풀에 돌려주므로, 결산 때 세면 팔지 않은 오퍼레이터까지 전부
    「판매됨」이 된다. 재발 방지: `test/match/result-units.test.js`.
  - 결산 화면의 토스트(`html.sp-result`)는 화면 위 가운데가 아니라 왼쪽 큰 제목 칸 위(로고 자리)에, 그 칸 폭까지만 뜬다. 위 가운데의 토스트가 탭 줄을
    덮어 「대미지」·「연합 방어」가 눌리지 않았다(관리자 제보 2026-10-12 — 토스트는 눌러서 닫는 것이라 클릭을 가져감). 실제 앱 협동 방 + 디버그 승리로
    재현·확인(1920·1280·844×390).
  - 플레이어 색: 채팅에서 고른 맹약 색(`shared/chat.js CHAT_FACTIONS`, 채팅에 보이는 그대로 — 관리자 결정), 안 고른 플레이어·AI(고를 수 없음)는
    기본 4색을 좌석 순서대로. 앞 좌석 색과 가까우면(OKLab 색차 × 100 < 15: 같은 맹약, 그리고 8색 중 쉐라그–에기르·염국–라테라노·염국–빅토리아·
    사르곤–빅토리아·쉐라그–시라쿠사·에기르–시라쿠사) 뒤 좌석이 기본색. 기본색도 쓰인 맹약 색과 가까우면 다음 기본색, 넷 다 가까우면 보라(맹약에 없는 색).
    좌석 순서로 정한다(관리자 결정: 누가 봐도 같은 색). 기본 4색끼리는 어두운 결산 배경에서 색약 구분을 검사한 묶음. 동맹 멤버 카드의 전략 줄 앞에 같은 색 점.
  - 대미지 탭의 오퍼레이터 막대는 피해 유형별로 쌓는다(물리·마법·트루·원소, 관리자 결정 2026-12-27): 모든 보기에서, 순위 위에 범례,
    줄에 마우스를 올리면 유형별 수치. 색·범례·칸은 라운드 대미지 패널과 한 부품이다(`public/js/ui/damageTypes.js`, 색은 `css/components.css .dty--*`).
    리더 적의 부속('총을 부수는 리드' 셋, '갑주를 베는 검'·'갑주를 부수는 해머')이 리더에게 넘긴 대미지는 부속이 받은 대미지의 유형으로 센다(관리자 결정
    2026-12-30, 라운드 대미지 패널도 같음). 넘어간 것은 규칙으로는 순수 유실이라(sim.md 「피해 전달」) 전에는 트루로 세어, 트루 대미지를 넣는 오퍼레이터가
    없어도 가상적: 총의 히든 코어에서 트루가 절반을 넘었다. 원소 손상이 넘어간 것은 원소, 원래 대미지가 없는 것(치유가 넘어간 것, 드론 격추 몫)은 트루.
    부속을 때린 한 타는 입힌 대미지(「시뮬레이션 전체」, 카드의 입힌 대미지, 라운드 대미지 패널)에 한 번만 센다(관리자 결정 2026-12-30): 부속이 잃은 HP를
    세고, 리더가 잃은 HP는 그보다 큰 만큼만 더한다(부속을 쓰러뜨린 타격의 넘친 몫, 게이지·치유가 넘어간 것). 전에는 둘을 다 더해 두 배였다. 리더 대미지는
    넘어간 것 전부 그대로다. 드론 격추 몫은 드론이 받은 대미지와 다른 값(리더 HP의 2 %)이라 따로 더한다. 공식 결산의 입힌 대미지가 이것을 어떻게 세는지는
    서버 쪽 계산이라 자료가 없다. 바뀐 것은 집계뿐이고 전투는 그대로다. 재발 방지: `test/match/bosshp.test.js`, `test/match/round-damage.test.js`.
    플레이어는 이름 앞의 점과 위 막대의 색으로 읽는다. 유형 값이 없는 옛 통계 기록은 범례 없이 전처럼 플레이어 색 막대.
  - 오퍼레이터 칸(동맹 멤버 카드의 편성, 두 탭의 순위 줄)은 팀원 정보 창·라운드 대미지 패널과 한 부품이다(`public/js/ui/gameComponents.js OperatorCell`, 관리자 결정
    2026-12-27): 공식 `autochess_player_detail_chess_item`의 초상·틀·왼쪽 아래 티어, 금빛 기물은 주황 틀. 전에는 `UnitThumb`의 우리 판(티어 색 테·깎은 모서리)이라
    공식 그림이 있어도 여기만 모양이 달랐다. 대체 오퍼레이터는 오른쪽 위에 「替补」.
- 데이터(`server/match/unitTally.js`): sim이 유닛마다 리더 풀에 들어간 피해(`stats.boss`, `damage.js` — 플레이어 `bossDamage`와 같은 자리)와
  연합 방어에서 다른 플레이어가 놓친 적의 처치(`stats.assist`, 놓친 플레이어별 — `sourcePlayerId`가 있고 그 전장이 예약한 적 `inTotal`만, 분열체·
  소환된 적은 빼서 「넘어간 적」을 넘지 않게)를 세고, 결과 `unitStats`에 `boss`·`assist`·`ownerUid`(전투 중에 생긴 유닛의 가장 가까운 보드 소환자)를 싣는다.
  라운드 정산(자기 전투·연합 방어)과 보스 라운드 끝마다 오퍼레이터(기본 체스 ID, 자선은 charId — 정예화·재구매해도 한 줄)별로 판 전체를 모아
  `m.result`의 `players[].units`(최대 24줄, 넘치면 리더 적에게 대미지를 준 오퍼레이터를 먼저 남긴다 — `shared/roundDamage.js topUnitRows`)·`unite { sent, through }`·`faction`, `bossPools { final, hidden: { maxHp, dealt } }`, `uniteRounds`로 보낸다.
  유형별 값은 `byType`·`finalByType`·`hiddenByType`(sim의 `stats.byType`·`stats.bossByType`, `damage.js` — 리더 보정 비율도 같이 곱함)이고 있을 때만 싣는다.
  새 필드는 `stats` 밖에 둔다(评语 계산과 골든 다이제스트가 `stats`를 읽음 — 이 변경으로 다이제스트는 그대로, `GOLDEN_FULL` 확인).
  - 넘어간 적 = 연합 방어에 다시 들어간 적 + 못 들어간 적, 돌파 = 생명으로 청구된 생존 수(라운드 상한 전). 카드의 「未击倒」(`stats.leaks`)와는 다르다
    (연합 방어가 안 열린 라운드의 누수까지 셈).
  - [ASSUMED] 오퍼레이터가 쓰러뜨리지 않은 적(지형 등)은 처치로 세지 않는다(受助方의 「其他」).
  - 리더 대미지 보정: 브라우저가 돌리는 보스전은 공유 풀의 자기 복제본으로 세므로, 두 필드가 마지막 타를 동시에 치면 남은 HP를 둘 다 센다(서버는 한 번만
    인정). 그 라운드에 풀이 그 플레이어에게 인정한 값보다 오퍼레이터 합이 크면 같은 비율로 줄여, 막대 합이 카드의 「领袖伤害」를 넘지 않게 한다.
    입힌 대미지·처치는 플레이어 합계와 같은 보고에서 나오므로 그대로.
  - 채팅 맹약은 판이 끝나면 서버가 지우므로(`server/local-patch.js onMatchEnd`), 결과를 만들 때 `Match opts.factionOf`(로비 → `chatFactionOf`)로 읽어 싣는다.
  - 통계 페이지 기록(`public/js/ui/stats.js`): 16줄(같은 `topUnitRows`) · unite · faction · bossPools · uniteRounds를 보관해 다시 보기에서도 탭이 나온다(압축된 기록은 없음).
- 확인: `test/match/result-units.test.js`(실제 매치 경로 — 클라이언트 전투, 서버 전투 + 히든 코어 — 합계 일치·연합 방어 처치 ≤ 넘어간 적·맹약;
  보정·소환 합산·정예/판매 한 줄·b.result 검사), `test/ui/result-charts.test.js`(색 배정 9⁴ 경우 전부, 순위, 흐름, 통계 기록).
  모의 화면(`/dev/game-mock.html?phase=RESULT`, `&variant=hidden`)을 Windows Chrome 1920·1280에서 세 탭·정렬·라운드 전환 확인(가로 넘침 없음, 콘솔 오류 없음).
  모의 화면은 언어를 바꾸지 않아 중국어로만 봤다 — 한국어 문구와 실제 판의 결산은 [화면 미확인].

## 랜덤 매칭 (2026-10-13, 관리자 결정)
- 공식 게임에 있는지는 확인하지 않은 우리 기능이다(upstream 설계는 매칭 큐를 v1 범위 밖으로 뺐다, `docs/design/overview.md`). 기존 방 만들기·코드 참가는 그대로 두고, 협동 로비에 「랜덤 매칭」 버튼을 더했다.
- 2026-10-15부터 큐는 **난이도 × 규칙 모드**(관리자 결정: 판 사람들의 규칙이 같아야 하므로, 이 파일 「규칙 모드 — 클래식·캐주얼」): `room.queue { difficulty, ruleset? }`(없으면 클래식), 새로 만드는 방은 큐의 규칙 모드. `room.queueState`·`room.matchFound`에 `ruleset`. 로비의 모든 박사(판 중이 아닌)에게 `lobby.queueCounts { counts: { [규칙 모드]: { [난이도]: 사람 수 } } }`(대기 중 항목만, 수락 중인 그룹 제외; 바뀔 때만, 최대 1초에 한 번 `countsMinGapMs`; 접속(hello)·판이 끝나 돌아올 때 한 번). 로비 「규칙」 스위치의 클래식 / 캐주얼 옆에 그 규칙의 대기 인원 합, 「연합 매칭」의 난이도 카드마다 「n명 매칭 중」, 협동 방 방장의 「빈자리 매칭」 버튼에도 그 방의 난이도 × 규칙 모드 큐 대기 인원 배지(숫자만, 툴팁은 그대로; 관리자 요청 2026-10-15 — 방에 있는 박사도 판 중이 아니면 `lobby.queueCounts`를 받음)(관리자 결정 2026-10-15: 규칙 모드 × 난이도로 보임; 같은 날 관리자 요청으로 앞의 「박사」를 뺌). 로비 대기 인원은 Windows Chrome 확인 2026-10-15(데스크톱·휴대폰 가로), 실제 사람 4명이 규칙 모드별로 모이는 것은 [화면 미확인].
- 관리자 결정(2026-10-13): ① 큐는 **난이도별**로 나눈다. ② **항상 사람 4명이 모여야 시작**한다(처음 결정 「오래 기다리면 AI로 채워 시작 / 2명 이상이면 시작 중 고름」은 같은 날 철회: 60초가 큐에 들어간 때부터 세어져 사람마다 다르게 보였다). ③ 4명이 모이면 **수락 단계**를 둔다. ④ **협동 방의 빈자리를 랜덤 매칭으로 채운다**(처음엔 보류했다가 같은 날 요청): 아는 사람과 방을 만든 뒤 방장이 별도 버튼으로 큐에 넣는다 — 2026-11-20 관리자 결정으로 지움(`room.queueRoom` 없음), 공개방이 그 일을 한다(아래 「공개방」).
- 서버 `server/matchmaking.js` `Matchmaker`(규칙 전체는 파일 머리말, `server/lobby.js`가 메시지와 접속·방 이벤트를 넘김):
  - 큐 항목은 혼자 들어온 사람뿐이다(2026-11-20부터; 그 전에는 방 하나도 항목이었다). `room.queue { difficulty }`로 혼자 들어간다. 로비 방에 있으면 방을 떠나고(`room.create`와 같음), 판 중이면 `ROOM_STARTED`. 다른 난이도로 다시 보내면 그 큐 맨 뒤로 옮긴다.
  - `room.unqueue`로 나간다(`left`). 큐가 바뀔 때마다 대기자 모두에게 `room.queueState { queued, difficulty, count, waitedMs }`(`count` = 그 난이도에서 기다리는 사람 수), 빠질 때는 `{ queued: false, reason }`(`left`·`declined`·`timeout`·`offline`·`restarting`·`full`·`room`). 방 항목이 있던 때의 `party`·`partyDeclined`·`partyTimeout`·`changed`와 `by`는 2026-11-20에 없어졌다.
  - 그룹은 언제나 사람 4명. 큐 순서대로 앞의 넷을 고른다. 연결이 끊긴 사람과 공개방 제안에 답하는 중인 사람은 건너뛴다.
  - 그룹이 생기면 사람마다 `room.matchFound { players, accepted, mine, inMs }`, `room.queueAccept { accept }`를 `queueConfirmMs`(15초) 안에. 모두 수락하면 준비 확인 없이 바로 새 협동 방에서 판을 시작한다(큐 순서대로 앉고 첫 사람이 방장). 거절하거나 시간 안에 답하지 않은 사람의 항목은 큐에서 빠지고, 다른 항목은 원래 순서·대기 시간 그대로 큐 앞으로 돌아간다.
  - 혼자 대기 중 연결이 끊기면 그룹에 넣지 않고 `queueGraceMs`(10초) 뒤 큐에서 뺀다. 그 안에 다시 붙으면 자리를 지키고 상태를 다시 받는다. 재접속 창이 끝나면 바로 뺀다. 공개방 목록·초대 링크·키로 방에 앉거나 방을 직접 만들거나 관전석에 앉은 사람은 그때 큐에서 빠진다(`room`; `Lobby.join`·`Lobby.create`·`Lobby.spectate` → `onSeated`, 새 방의 상태가 큐를 다시 훑기 전에 — 수락 대기 중인 그룹이면 거절로 쳐서 나머지는 큐 앞으로).
  - 한 네트워크의 혼자 대기자는 `maxQueuedPerAddr`(4)까지(인터넷 접속만, `ERR.RATE`). 8인 대기열에 들어갈 때는 그 두 배(8)까지 — 한 네트워크에서 8명이 다 올 수 있게(관리자 결정 2026-10-19; 세는 것은 모든 대기열 합). 배포 카운트다운의 마지막 5분에는 큐 등록과 매칭 시작을 막는다(`ERR.RESTARTING`, 완성된 그룹은 `restarting`으로 해산). 큐는 메모리에만 있어 서버 재시작 때 사라진다. 배포 카운트다운을 건너뛰는 기준(방 단위)에는 혼자 대기자가 들어가지 않는다.
- **빠른 매칭**(快速匹配, 관리자 결정 2026-11-07): 규칙 모드와 인원에 상관없이 난이도(와 시즌)만 보고 기다리는 혼자 항목이다. `room.queue { difficulty, quick: true, season? }`(ruleset·size는 무시). 같은 난이도·시즌의 대기열 전체가 한 풀이고, 풀의 어느 대기열이 바뀌든 다음 차례로 그룹을 만든다(`server/matchmaking.js` 머리말 「快速匹配」, `tryPool`·`pickWith`).
  - ① 일반 대기열(클래식/캐주얼 × 4인/8인)을 가장 오래 기다린 항목이 있는 대기열부터 본다. 그 대기열 사람을 되도록 많이 쓰고, 모자란 만큼만 오래 기다린 빠른 매칭 박사로 채운다. 8인 대기열도 채운다. ② 그다음 빠른 매칭 박사끼리 4명이 모이면 **클래식 4인** 방을 만든다.
  - 그룹의 규칙 모드와 인원은 그 일반 대기열의 것이다. 자리는 일반 박사가 먼저, 빠른 매칭 박사가 뒤에 앉는다(새 방의 방장은 일반 박사).
  - 8인 대기열의 「바로 시작」 투표에는 들어가지 않고 제안도 못 한다(`BAD_TARGET`). 빠른 매칭 박사가 든 8인 판은 정확히 8명이 모일 때만 생긴다.
  - **커스텀 방의 빈자리 매칭**(관리자 결정 2026-11-07)은 2026-11-20에 「빈자리 매칭」과 같이 지웠다. 빠른 매칭 박사만 커스텀 방에 들어가는 규칙은 공개방이 이어받는다(아래 「공개방」).
  - 메시지: 빠른 매칭 항목의 `room.queueState`에는 `quick: true`가 붙고 ruleset·size가 없으며, `count`는 그 풀에서 기다리는 사람 전체다(수락 중인 그룹은 뺌). `room.matchFound`는 그룹의 ruleset·size를 싣고, 빠른 매칭 박사에게는 `quick: true`를 더한다(수락 창에 정해진 규칙·인원을 보이기 위해). `lobby.queueCounts`에 `quick: { [난이도]: 사람 수 }`(빠른 매칭 대기열만 셈, 다른 시즌은 `seasons[id].quick`)가 더해진다. 일반 대기열의 숫자는 그대로이고, 빠른 매칭 쪽 화면에는 그 난이도 전체(빠른 매칭 + 모든 일반 대기열)를 보인다.
  - 한 네트워크 제한은 4인 대기열과 같은 `maxQueuedPerAddr`.
  - 화면(입구, 대기·수락 창의 규칙·인원 표시)은 아직 없다. 새 로비 허브의 협의 선택 화면과 같이 들어간다 [화면 미확인].
  - 확인: `test/lobby-matchmaking-quick.test.js`(실제 서버·StubMatch: 빠른 매칭 4명 → 클래식 4인, 캐주얼 3 + 빠른 1 → 캐주얼·일반 박사가 방장, 일반 대기열 먼저(캐주얼 1 + 빠른 3, 해산된 빠른 매칭 그룹이 8인 대기열을 채움 — 차례를 뒤집으면 실패함을 확인), 가장 오래 기다린 대기열 먼저, 8인 대기열 6 + 빠른 2, 투표 제외·제안 거부, 빠른 매칭 박사의 거절, 빠른 매칭 ↔ 일반 대기열 이동, `lobby.queueCounts`의 `quick`; 대기 방·커스텀 방의 경우는 2026-11-20에 지움).
- 로비 진입(2026-10-13, 관리자 요청 「열려 있는 다른 포크 서버의 UI를 따라」, 그 서버 화면 캡처 기준): 방식 카드가 셋 — 단독 시뮬레이션 · 연합 시뮬레이션 · **연합 매칭**(同盟匹配, ALLIANCE MATCHMAKING, 신호 막대 아이콘). 문구 「혼자 공개 매칭에 들어가 다른 박사들과 동맹을 맺은 뒤 시뮬레이션을 시작합니다.」, 요점 「혼자 참가 · 팀원 자동 매칭」 「사람만 매칭 · 4명이 모이면 시작」(그 서버의 「仅匹配真人 · 满四人后开始」; 결정 ②를 바꾸기 전에는 「오래 기다리면 AI 보충 선택」이었다). 이 카드를 고르면 오른쪽 큰 버튼이 「매칭 시작」이 된다(처음 구현의 별도 버튼은 오른쪽 칸이 길어져 스크롤이 생겨 뺐다).
- 접속자 수(같은 요청): 핑 오른쪽에 「👥 N 접속」(`components.js OnlinePill`, 로비; 타이틀에서는 2026-10-13에 뺐다 — 「휴대폰 화면 조정」의 연결 줄 항목). 서버 `pong`의 `n` = 지금 소켓이 붙어 있는 세션 수(`server/net.js onlineCount`, 1초에 한 번만 셈) — 타이틀·로비·방·판·관전 모두 포함, 끊겨서 재접속을 기다리는 세션은 뺀다. 핑(4초마다)과 같이 갱신.
- 클라이언트 `public/js/ui/matchQueue.js`: 로비의 「연합 매칭」 카드 + 「매칭 시작」(선택한 난이도). 혼자 대기 창은 기다린 시간·대기 인원(`n/4`)·「박사 4명이 모이면 시작합니다」·취소. 그룹이 생기면 수락 창(카운트다운, 사람 수, 수락 수, 수락·거절) — 로비와 방 화면 둘 다. 판의 `room.state`가 오면 닫히고 평소 방·판 화면으로, 새 서버 세션의 welcome이면 지운다. 큐에서 빠진 이유는 토스트(직접 나가거나 거절한 경우는 없음; `party` 「{이름} 박사가 매칭을 취소했습니다」, `partyDeclined` 「{이름} 박사가 수락을 거절해 매칭이 취소되었습니다」, `partyTimeout` 「동맹의 박사가 시간 안에 수락하지 않아 매칭이 취소되었습니다」, `changed` 「{이름} 박사가 동맹을 떠나 매칭이 취소되었습니다」; `by`가 없으면 이름 없는 문구), 그룹이 해산돼 큐로 돌아오면 「수락하지 않은 박사가 있어 매칭을 계속합니다」.
- (2026-11-20 지움 — 아래 「공개방」) 방 화면 `public/js/screens/room.js`: 협동 방 방장(사람 4명 미만)에게 「빈자리 매칭」(신호 아이콘; 다른 박사가 준비 전이면 비활성, 툴팁 「랜덤 매칭으로 박사를 찾아 빈자리를 채웁니다(AI 팀원은 빠집니다)」). 그 사이 「오퍼레이터 설정」과 위아래로 겹쳐 놓는다(셋을 나란히 두면 1600×900에서 오른쪽 칸이 넘쳐 가운데 상태 줄을 덮었다). 이 두 단 묶음이 있으면 「시뮬레이션 시작」은 묶음 높이로 늘어 위아래 끝이 맞는다(관리자 요청 2026-10-15; `.room-bar__right--stack`, 두 단 1.08rem = 0.5 × 2 + 간격). 매칭 중에는 아래 줄 상태가 「빈자리 매칭 중 · m:ss · 대기 중인 박사: n/4」, 큰 버튼이 모두에게 「매칭 취소」, 빈자리 카드는 「랜덤 매칭 중」, 난이도는 읽기 전용(「매칭 중에는 바꿀 수 없음」), AI 추가 버튼은 숨김.
- 서버 부하: 큐 자체는 무시할 만하다. 매칭 판에는 AI가 없다.
- 확인: `test/lobby-matchmaking.test.js`(실제 서버·StubMatch: 4명 매칭·수락·시작, 난이도 분리·나가기·난이도 이동, 거절 뒤 재편성, 3명은 그룹이 안 됨, 방에서 큐로·판 중 거절, 큐에서 방을 만들거나 관전석에 앉으면 빠짐·그룹 해산, 수락 시간 초과, 끊김 유예·재접속; 방 큐의 경우들은 2026-11-20에 지움).
  Chrome(로컬 서버, 2026-10-13 처음 구현): 로비 버튼, 대기 창, 수락 창, 휴대폰 가로 대기 창·취소, 카드 셋·접속 수. 결정 ②·④ 반영 뒤(같은 날, Windows Chrome 1600×900·1280×720·휴대폰 가로 844×390): 2명 방(AI 1) → 준비 전 「빈자리 매칭」 비활성 → 「빈자리 매칭」 → AI 자리 비움·방장·팀원 아래 줄 매칭 상태·「매칭 취소」 → 로비에서 혼자 2명 큐 → 방 화면 수락 창 → 넷 수락 → 그 방(같은 코드, 방장 그대로)에서 판 시작, 휴대폰 가로 방 화면 버튼·매칭 상태·취소(가로 스크롤 없음), 카드 「사람만 매칭 · 4명이 모이면 시작」. 이름 표시 뒤: 3명 방에서 팀원이 취소 → 방장 토스트 「친구B 박사가 매칭을 취소했습니다」(누른 사람은 토스트 없음), 다시 큐 → 한 명이 나감 → 「친구C 박사가 동맹을 떠나 매칭이 취소되었습니다」. 실제 사람 넷의 판은 [관리자 화면 미확인].

### 공개방 (2026-11-20, 관리자 결정)
- 공식 클라에는 방 목록이 없다(`auto_chess_room_select_state`는 키 입력·초대뿐, 시안 조사). 우리 기능이다. 결정 내용과 시안: 관리자 노트의 공개방 시안(구현 명세). 서버 규칙 전체는 `server/lobby.js` 머리말 「공개방」·`server/matchmaking.js` 머리말 「공개방」.
- 용어(관리자 결정 2026-11-20, 시안 「답 열째」 6): 한국어 화면은 공식 KR 클라대로 房间 = **방**(群组 = 단체방, 群主 = 방장, 编号 = 방번호) — 「연합」은 모드 이름(联合模拟 = 연합 시뮬레이션)에만. 그래서 방 하나하나는 「공개방」, 비공개 방 안내도 「비공개 방」(빈 목록·확인 창 방장 줄·연합 시뮬레이션 안내의 「공개 연합」·「비공개 연합」을 고침). 영어도 room(en.json 문구, 공개방 만들기 머리의 장식 글자 `PUBLIC ROOM`). 다만 연합 매칭 **목록 머리**(公开联合)는 목록이라는 자리의 이름이라 「공개 연합」 — 영어 「Public alliances」, 장식 `PUBLIC ALLIANCES`(관리자 결정 2026-11-20, 시안 「답 열째」 7).
- **대기실 「빈자리 매칭」을 지운 까닭**: 공개방이 그 일 대부분을 한다(사람을 찾아 빈자리를 채움). 남는 차이 둘 — 큐 방은 다 차면 확인 뒤 저절로 시작, 큐에 있는 동안 설정이 잠김 — 중 앞의 것은 공개방의 「가득 차면 자동 시작」이 대신하고, 뒤의 것은 필요 없어졌다(공개방 방장이 설정을 바꾸면 목록이 바로 바뀌고 앉은 박사의 준비가 풀린다). 그래서 `room.queueRoom`·`room.state.matching`·`ERR.MATCHING`(대기실 잠금)이 없어지고, 큐는 혼자 든 박사만 남는다.
- 공개 표시: 기본 **비공개**. `room.create { public: true }`(협동만, 1인 방은 `BAD_MSG`) 또는 대기실에서 방장이 `room.setPublic { on }`(판 중에도 됨 — 진행 중인 공개방은 목록에 「진행 중」으로). `room.state.public`.
- 목록: 연합 매칭 화면이 열린 동안 `lobby.watchRooms { on }` → `lobby.rooms { rooms }`(구독할 때 한 번, 그 뒤 바뀔 때만 통째로, 최대 1초에 한 번). 압축(관리자 결정 2026-12-07): 페이지가 압축을 풀 수 있으면(`DecompressionStream`, `public/js/net.js` `INFLATES`) `z: true`로 구독하고, 서버는 그 목록 JSON을 deflate-raw로 줄인 바이너리 프레임 하나로 보낸다(`server/net.js` `deflateFrame` — 바뀔 때마다 한 번 압축해 그런 구독자 모두에게; 방 30개 목록 24 KB → 약 2.6 KB). `z`가 없는 페이지는 지금처럼 글자 프레임. 웹소켓 전체 압축(per-message deflate)은 쓰지 않는다 — 전투 프레임이 같은 소켓으로 간다. 받은 쪽은 압축을 푸는 동안 그 뒤 프레임을 기다리게 해 온 순서대로 처리한다. 재발 방지: `test/lobby-public-rooms.test.js` 「lobby.rooms compressed」, `test/client-binary-frames.test.js`. 모든 시즌의 공개방(대기실·판 중), 비공개 방과 `playerId`는 절대 안 실림 — 방장은 이름과 「#번호」(`shared/doctorNo.js`, 대기실·팀원 정보 창과 같은 번호). 방 한 줄: `code`·`season?`·`host { name, no }`·`difficulty`·`ruleset { preset }`·`custom?`(커스텀 방의 설정)·`size`·`seats [{ kind: human|bot|empty, host?, card?, skin? }]`(`host`: 방장 자리 — 목록의 왕관; `skin`: 그 박사가 명함 오퍼레이터에 고른 스킨, 대기실 좌석 카드가 입는 `seats[].skins`의 그 몫)·`state: lobby|match`·`round?`·`spectators`·`spectatorSeats`·`since`(공개로 바꾼 때와 판이 끝나 돌아온 때 중 늦은 것). 허브 입구의 「공개방 N」은 `lobby.queueCounts.rooms { [시즌]: 대기실인 공개방 수 }`를 모든 시즌 더한 값(관리자 결정 2026-11-20 — 목록이 모든 시즌의 방을 보이므로; 클라는 `ui/matchQueue.js` → store `ui.queueRooms`).
- 목록의 「참가」 = `room.join`(확인 없음). 큐에 있던 박사는 그때 큐에서 빠진다(`room`).
- 매칭 후보: 같은 시즌(`room.queue { anySeason: true }`면 모든 시즌 — 아래 「매칭 대상 시즌」)·난이도, 대기실, 방장 접속 중, 빈자리 또는 AI 자리(다른 제안이 잡지 않은 것), 그 박사가 10분 안에 강퇴되지 않음, 그 방을 5분 안에 거절하지 않음. 정밀 매칭은 규칙 프리셋·인원까지 같아야 하고, 빠른 매칭은 난이도만 — 커스텀 공개방은 빠른 매칭 박사만 받는다.
- 순서: 큐 사람만으로 그룹이 바로 차면 그 그룹이 먼저. 아니면 남은 대기자를 오래 기다린 순으로, 맞는 공개방 중 사람이 가장 많은 방(같으면 먼저 공개된 방)에 제안한다. 큐가 바뀔 때, 공개방이 생기거나 설정이 바뀌거나 자리가 나거나 방장이 돌아오거나 판이 끝날 때 다시 훑는다.
- 제안: 그 박사에게만 `room.matchFound`(`room { code, host, ruleset, custom?, size, seats }`, `players` 1), `room.queueAccept`로 15초. 제안 하나가 그 방 자리 하나를 매칭 쪽에만 잡는다(목록 참가는 막지 않음). 수락 → `room.join`과 같은 길로 입장, 큐에서 조용히 빠짐; 그 사이 찼거나 시작했으면 그 거절 코드(`ROOM_FULL` 등)가 답이고 큐에 그대로(건너뜀 없음). 거절·시간 초과 → 큐에 남고 그 방만 5분 건너뜀(사람 그룹 거절이 큐에서 빼는 것과 다름). 5분이 끝나면 `Matchmaker.refuseOffer`의 타이머가 자기가 건 건너뜀을 지우고 큐를 다시 훑는다 — 건너뜀 끝은 `lobby.now()`(벽시계)로 재는데 Node 타이머는 이벤트 루프가 캐시한 시각부터 세어 부하가 있으면 그 끝보다 먼저 울리므로, 끝 시각만 보고 고르면 「아직 건너뜀」으로 남고 다시 훑을 일이 없어 그 방을 다시 권하지 않았다(공개 CI의 전체 실행에서 드러남). 재발 방지: `test/lobby-public-rooms.test.js` 「the skip timer ends its own skip」. 방이 비공개가 되거나 설정·판 시작·없어짐으로 안 맞게 되면 제안을 거둔다(`room.queueState` queued:true). 제안이 도는 동안 그 박사에게는 `room.queueState`를 보내지 않는다 — 클라는 그것을 받으면 확인 창을 닫는데 서버는 제안을 쥔 채 시간이 끝나면 거절로 쳐 그 방을 건너뛴다(같은 큐에 다른 박사가 들거나 끊긴 박사의 유예가 끝나 큐 상태를 다시 보낼 때 일어났음). `Matchmaker.broadcastQueue`가 제안을 쥔 항목을 건너뛰고, 그 박사의 대기 인원은 제안이 끝날 때 보낸다. 재발 방지: `test/lobby-public-rooms.test.js` 「holding an offer」.
- AI 비켜 주기: 공개방에 빈자리가 없고 AI 자리가 있으면, 들어오는 박사(매칭·목록·키)에게 가장 늦게 넣은 AI가 자리를 내준다. 비공개 방의 AI 자리는 지금처럼 찬 자리.
- 강퇴 재입장: `room.kick` 뒤 10분 동안 그 박사의 그 방 `room.join`은 `ERR.KICKED`(공개·비공개 모두), 그 방은 그 박사의 목록·매칭에서 빠진다. (2026-10의 「차단 없음」을 바꿈.)
- 가득 차면 자동 시작: `room.setAutoStart { on }`(방장, 공개방만 — 아니면 `BAD_TARGET`; 비공개로 바꾸면 꺼짐) — 「빈자리 매칭」의 저절로 시작을 대신하므로 공개방에서만(구현 명세의 판단, 시안 줄에서 관리자에게 보임). 모든 자리가 차고(AI 포함) 방장 말고 모두 연결·준비면 10초 세고(`room.state.autoStartAt`, 서버 시각) 시작과 같은 길. 준비 해제·나감·설정 바꿈이면 멈추고, 다시 차고 준비되면 새로 센다. 연합 매칭에서 만든 공개방(목록의 「공개방 만들기」, 매칭 대기 창의 「공개방으로 열고 기다리기」)은 **켜진 채로** 만들어진다(관리자 결정 2026-11-20 — 처음엔 목록에서 만든 방은 꺼짐이었다가 같은 날 넘긴 방과 같게 바뀜; 클라가 `room.create { public: true }` 뒤 `room.setAutoStart { on: true }`, `screens/lobby.js openPublicRoom`). 대기실에서 공개로 바꾼 방은 꺼진 채.
- 남용: 한 네트워크(인터넷 접속)의 `room.join`은 30초에 10번까지(`joinRateMax`·`joinRateWindowMs`, 넘으면 `ERR.RATE`; 실패한 시도도 셈 — 공개방 키는 목록에 있으니 키를 맞히려는 반복만 막음).
- 드레인 인계: `public`·`publicSince`·`autoStart`·AI 넣은 차례·남은 강퇴 기록을 싣는다. 강퇴 기록은 `playerId`로 남는데, 강퇴된 박사의 세션은 넘어가지 않아(방에 없음) 새 서버에서는 사실상 풀린다.
- 화면(관리자 결정 2026-11-20, 시안 A 목록형·필터 F2·공개 토글 T3; 구현 명세는 관리자 노트의 공개방 시안):
  - **연합 매칭 목록**(`public/js/ui/publicRooms.js`): 「시뮬레이션 선택」(연합 매칭)의 왼쪽 그림·설명을 흐리게 하고 그 위에 목록. 열려 있는 동안 `lobby.watchRooms`(다시 붙으면 다시 구독), `lobby.rooms` → `ui.publicRooms`. 줄마다 모드 캡슐(대기실 모드 막대와 같은 부품 `ui/modeCapsule.js`, 공식 `group_mode` 그림) · 방장 「이름 #번호」와 그 아래 「매칭 대상」(지금 고른 시즌·난이도·규칙·인원·빠른/정밀로 매칭이 고를 방, 민트 테두리)·「빠른 매칭 대상」·커스텀 방의 「커스텀 · 규칙 N개 다름 ▾」(누르거나 마우스를 올리면 다른 규칙 줄 `CustomRulesInfo`와 「전체 설정 보기」 = 읽기 전용 커스텀 설정 창; 방 줄이 아니라 목록 옆에 그려 목록 틀에 띄움 — 아래 「커스텀 패널이 놓이는 곳」, 아래 자리가 모자라면 위로) · 자리(명함 오퍼레이터 아바타 — 그 박사가 고른 스킨을 입음(`skin`, 다른 박사 것이라 「다른 플레이어 스킨」이 켜져 있고 스킨 자료를 받았을 때만, 대기실 좌석 카드와 같음; 2026-11-20 전엔 기본 그림), 없으면 사람 아이콘 — 목록엔 `playerId`가 없어 기본 명함을 못 고름; AI·빈자리, 방장 왕관; 캡슐과 같은 높이; 매칭 제안 확인 창의 자리도 같은 부품) · 「대기 n분」/「진행 중 · n라운드」 · 「참가 n/인원」(`room.join`, 확인 없음; 찬 방은 비활성)과 관전(`room.spectate`). 지금 시즌 방이 위(매칭 대상 → 빠른 매칭 대상 → 나머지, 대기실 → 진행 중), 다른 시즌 방은 시즌마다 구분 줄 「<시즌> · 다른 시즌 · 참가하면 「<시즌>」 시즌으로 바뀝니다」 아래, 캡슐 앞에 시즌 칸. 참가하면 초대 링크처럼 클라 시즌이 방 시즌으로 바뀐다(`ui/season.js installSeasons`). 표 머리 없음, 방 표시 문구 없음(보류).
  - **필터 F2**: 시즌 드롭다운(로비 시즌 칩과 같은 모양 — 모든 시즌 / 시즌마다 「방 N」·「지금 시즌」 표시; 목록을 거르고 매칭 대상 시즌도 정함 — 아래 「매칭 대상 시즌」, 클라 시즌은 안 바꿈) + 켬/끔 「매칭 대상만」(드롭다운 시즌의 매칭 대상, 2026-11-20 처음엔 다른 시즌을 고르면 비활성)·「진행 중(관전)」. 휴대폰 가로(높이 520 이하)는 드롭다운 + 「필터 n」 단추가 켬/끔 둘을 펼침.
  - **매칭 대상 시즌**(관리자 결정 2026-11-20, 관리자 노트의 공개방 시안 「답 아홉째」 1–5 — 처음엔 드롭다운이 목록만 걸렀고 매칭·카드 숫자는 로비 칩 시즌): 목록의 시즌 드롭다운이 「매칭 시작」이 찾는 시즌도 정한다(`ui/publicRooms.js queueTarget`). 특정 시즌 = 그 시즌의 공개방 + 그 시즌 사람끼리 큐(`room.queue { season }`). 「모든 시즌」 = 공개방 후보만 모든 시즌(`anySeason: true`)이고 사람끼리 큐는 로비 칩 시즌 그대로. 드롭다운의 처음 값은 로비 칩 시즌이고 매칭 화면을 열 때마다 그 값으로(공개방 만들기에 갔다 돌아오면 그대로; `screens/lobby.js`). 로비 칩은 드롭다운을 따르지 않고, 다른 시즌 방에 앉을 때(제안 수락·그 시즌 큐의 판)만 초대 링크처럼 시즌을 바꾸고 알림(`ui/season.js installSeasons`). 서버: 같은 큐에 `anySeason`만 바꿔 다시 들면 자리는 그대로 두고 범위만 바꾼다. 다른 시즌 공개방이 생기거나 바뀌면 그 난이도의 `anySeason` 박사가 든 큐도 다시 훑는다(`server/matchmaking.js` 「공개방」). 드롭다운 아래 안내 「「매칭 시작」은 여기서 고른 시즌에서 찾습니다 · …」.
  - **매칭 대상 표시**(관리자 결정 2026-11-20, 관리자 노트의 공개방 시안 여섯째 판 「답 열째」 1·5): 「매칭 시작」 단추 둘째 줄(작은 글자, 이름은 굵게; `screens/lobby.js` `targetLine` → `ProtocolSelect` `sub`) — 「모든 시즌」이면 「**모든 시즌** 공개방 · **새 방** 칩 시즌」(맞는 공개방이 없으면 칩 시즌으로 새 방이 꾸려진다는 뜻; 「칩 시즌 박사」는 뜻이 안 와닿아 바꿈), 칩 시즌이면 「**시즌** 시즌」, 다른 시즌이면 「**시즌** 시즌 · 잡히면 시즌이 바뀝니다」. 대기 중에는 아래 대기 칸의 대상 캡슐이 이어 받는다(서버 `room.queueState`에 `anySeason: true` — 큐에 든 때의 대상이라 드롭다운을 바꿔도 그대로).
  - **난이도 카드**: 「대기 N」 옆 「방 N」. 둘 다 드롭다운을 따른다: 「방 N」 = 드롭다운 시즌의 그 난이도 대기실 방 수(「모든 시즌」 = 모든 시즌 합), 「대기 N」과 규칙·인원 줄의 대기 수 = 위 큐 시즌의 사람(「모든 시즌」 = 로비 칩 시즌). 허브 입구 「대기 N명」은 로비 칩 시즌 그대로. 휴대폰과 고른 카드는 「N · 방 N」 배지 하나(휴대폰은 둘이면 고른 카드 이름이 잘림; 데스크톱 1600×900 고른 카드는 머리가 「선택됨」 도장 앞에서 끝나 둘이면 「방 N」이 도장 고리 밑으로 들어감 — `lobby.css` `.pcard.is-on .pcard__head.has-both` — `:has()`는 Firefox ESR 115·Safari 15.4 전이 무시해 클래스로).
  - **대기실 공개 토글 T3**(`screens/room.js PublicToggle`): 바닥 줄 시작 단추 앞, 공식 난이도 선택 창의 매칭 범위 알약(`btn_range_switch`, 트랙 237×50 — 고른 칸 흰 알약에 아이콘 26 + 이름 19 #242424, 안 고른 칸은 회색 아이콘 23만)을 모드 막대와 같은 1280×720 단위로 높이 50, 막대 57과 세로 가운데. 방 만들기 「공개」 줄과 한 부품(`screens/lobby.js PublicSwitch`, 대기실은 `fold` — 관리자 결정 2026-11-20): 트랙 너비는 두 상태 모두 178 단위(비공개 상태의 너비; 공식 237이면 1600×900에서 모드 막대의 난이도 이름이 잘림), 고른 칸이 다른 `.rtrack`처럼 `flex-grow`로 3분의 2까지 늘어나고, 안 고른 칸 이름은 DOM에 남은 채 너비 0으로 접혀 바꿀 때 너비가 툭 바뀌지 않는다. 아이콘은 두 곳 모두 그 칸 글자 색(공식 알약처럼, 호박색 아님). 「비공개」(자물쇠) | 「공개」(신호). 방장만 바꿈(`room.setPublic`), 다른 박사는 읽기 전용. 터치는 칸마다 위쪽으로만 44px(`devices.css`). 공개방 방장의 상태 줄은 「공개방 · 연합 매칭 목록에 보이고, 조건이 맞는 박사가 매칭으로 들어옵니다」. 공식 대기실에는 이 토글이 없다(공식 알약을 공식 크기로 빌림).
  - **두 입구를 공개 여부로 나눔**(관리자 결정 2026-11-20, 시안 다섯째 판 — 공개방 뒤로 두 입구의 경계가 흐려져서): 「연합 시뮬레이션」 = 비공개(초대 코드·AI 팀원) — 시뮬레이션 선택에 「공개」 줄이 없고(2026-11-20 처음 구현엔 있었음), 안내 「비공개 연합 · 만든 뒤 초대 코드로 친구를 부르거나 AI 팀원을 넣습니다」. 「연합 매칭」 = 공개방의 모든 것(목록 · 매칭 · 공개방 만들기). 허브 카드 툴팁(`MODE_CARDS.desc`)도 그 뜻으로: 연합 시뮬레이션 「초대 코드로 친구를 부르거나 AI 팀원과 함께하는 비공개 연합입니다.」, 연합 매칭 「공개방을 찾아 참가하거나, 자동 매칭하거나, 공개방을 열어 다른 박사를 기다립니다.」 비공개 방을 대기실에서 공개로 바꾸는 토글은 그대로.
  - **공개방 만들기**: 연합 매칭 목록 머리(시즌 드롭다운 앞, 늘 보임)의 「＋ 공개방 만들기」 — 필터 토글과 같은 알약(`.dpick__opt.pubrooms__tog`)을 목록의 행동색(「참가」의 호박색)으로, 시즌 칩과 높이·위아래가 같음(부품 단계 ③, 우리 부품 재사용). 공개방이 하나도 없으면 목록 가운데 「지금 열린 공개방이 없습니다」 + 안내 + 큰 「공개방 만들기」(필터로 다 걸러진 때는 예전 한 줄). 누르면 같은 시뮬레이션 선택 화면이 공개방 만들기로 바뀐다(`screens/lobby.js` `open` 'pa'): 머리 「공개방 만들기 PUBLIC ROOM」(신호 아이콘), 규칙에 커스텀 ⚙(연합 매칭과 달리 잠기지 않음), 인원, 왼쪽 설명에 커스텀 요약, 안내 「공개방 · 연합 매칭 목록에 보이고 매칭하는 박사가 들어옵니다」, 큰 단추 「공개방 만들기」 → `room.create { public: true }` + 자동 시작 켬. 매칭 화면의 난이도·규칙(클래식/캐주얼)·인원을 들고 오고, 뒤로(Esc) = 목록. 매칭 화면과 공개방 만들기는 한 창 안에서 내용만 바뀐다(`ProtocolSelect`의 같은 `key`) — 창을 새로 마운트하면 불투명 배경(`.modal.proto-veil`)이 투명에서 다시 페이드 인해(`modal-fade`) 오갈 때마다 허브가 잠깐 비쳤다. 재발 방지: `test/ui/public-rooms-ui.test.js` 「two entries by who plays」. 매칭 화면 안에서 커스텀을 고르는 안(시안 pb)은 안 함 — 큰 단추의 뜻이 상태에 따라 바뀌어서.
  - **대기 표시 W1**(관리자 결정 2026-11-20, 같은 시안 「답 열째」 2·3 — 전엔 화면 가운데 대기 창(모달)이 목록의 「참가」를 덮어 「대기 중에도 목록을 쓰고 참가하면 큐에서 빠짐」과 어긋났다): 연합 매칭 화면이 열려 있으면 대기는 창이 아니라 오른쪽 칸이다(`ui/matchQueue.js` `QueueWait`, `ProtocolSelect` `wait`): 안내 줄 자리에 「매칭 중에도 목록을 쓸 수 있습니다 · 목록에서 참가하면 매칭에서 빠집니다」(휴대폰은 안내 줄이 원래 안 보임), 정밀 스위치 자리에 「매칭 대상」 + 캡슐(목록 줄과 같은 `ModeCapsule` — 「모든 시즌」 칸은 흰 글자, 빠른 매칭이면 규칙 칸이 「빠른 매칭」이고 인원 칸 없음), 시작 단추 자리(같은 상자·테두리·사선, 바탕만 어두운 민트)에 시계 · 「박사를 찾는 중」과 「n/4 · 4명이 모이면 시작」(8인은 「n/8 · 5명부터 투표로 바로 시작」, 빠른 매칭은 「같은 난이도 n명 · 규칙·인원 상관없음」) · 「매칭 취소」. 그동안 규칙·인원 줄과 난이도 카드는 흐리게 잠긴다(`locked`, 바꾸려면 취소 뒤 다시). 확인 창·「바로 시작」 투표는 지금처럼 창(`MatchQueueDialog` `inline`이 대기 가지만 뺌). 화면을 닫았거나(뒤로) 대기 중에 다시 접속해 허브에 있으면 예전 대기 창이 그대로 뜬다 — 시안이 정하지 않은 곳이라 있던 것을 둠. 공식 매칭 화면(`auto_chess_matching`)은 화면을 막는 배너다 — 공식엔 공개방 목록이 없어서, 막지 않는 것은 일부러 다르다.
  - **매칭 대기 → 공개방**(`ui/matchQueue.js` `PUBLIC_OFFER_MS`): 큐는 사람이 정확히 4명(8명) 모여야 시작해 접속자가 적으면 기다리기만 하므로, 대기 칸은 **1분** 뒤 안내 줄이 호박색 「1분 넘게 모이지 않았습니다 · 공개방으로 열어 두면 같은 조건으로 매칭하는 박사가 들어옵니다」로 바뀌고, 상자 안이 시계 · 「공개방으로 열고 기다리기」(primary, 신호 아이콘, 취소와 같은 높이) · 아이콘만 남은 취소가 된다(8인 큐의 「바로 시작 제안」이 있으면 그것이 먼저). 대기 창(위의 화면 밖 경우)은 예전처럼 호박색 안내 줄과 「매칭 취소」 옆 단추. 누르면 `room.unqueue` → 그 큐의 조건(난이도·규칙·인원, 빠른 매칭이면 로비에 기억된 규칙·인원, 그 큐의 시즌)으로 공개방 → 자동 시작 켬: 다음에 매칭하는 박사가 그 방으로 들어오고 빈자리는 AI로 채울 수 있다. 로비 화면의 대기 창에만(`MatchQueueDialog` `onPublic`). 클라가 먼저 `room.unqueue`로 큐에서 뺀다(`openPublicRoom`; `left`라 토스트 없음). 서버도 `room.create`에서 만든 박사를 큐에서 빼지만(`room`, 위 「혼자 대기 중」 줄) 그 길은 「방에 참가해 매칭이 취소되었습니다」 토스트를 낸다.
  - **매칭 확인 창**(`ui/matchQueue.js`): `room.matchFound`에 `room`이 있으면 방장 「이름 #번호 박사의 공개방」·모드 캡슐(시즌 칸이 늘 앞에 — 관리자 결정 2026-11-20 「답 열째」 4: 「모든 시즌」으로 찾으면 어느 시즌인지가 늘 의미 있음; 시즌은 `room.matchFound` `season`)·자리·「수락하면 이 방에 들어가고, 시뮬레이션은 생성자가 시작합니다」, 페이지 시즌과 다른 시즌 방이면 호박색 「수락하면 「시즌」 시즌으로 바뀝니다」, 커스텀이면 설정 요약. 모드 줄 끝에 「모든 시즌」으로 찾았으면 「· 모든 시즌」. 캡슐은 시즌 칸만큼 넓어져도 줄지 않는다(`.queue-dialog__room .rs-mode { max-width: none }`, 목록 줄과 같음 — 없으면 난이도 이름이 잘림). 제안이 거절·시간 초과·철회로 끝나면 알림 없이 대기 창으로. 어떤 `room.state`든 받으면 큐 창을 닫는다(앉았음).
  - **커스텀 패널이 놓이는 곳**(2026-12-10 관리자 제보: 위쪽 방의 「규칙 N개 다름」에 마우스를 올리면 패널이 아래쪽 방 밑으로 들어갔음): z-index 값이 낮아서가 아니라, 패널을 방 줄 안에서 그렸는데 진행 중인 방의 줄은 `opacity: .82`(`.pubroom.is-live`)라 쌓임 맥락이 되어 패널의 `z-index: 60`이 그 줄 안에서만 통했다 — 진행 중인 방이 위아래로 있으면 아래 줄이 패널을 덮고, 패널도 82 %로 비쳤다(대기 중인 방의 패널은 멀쩡). 이제 `PublicRooms`가 `CustomPanel`을 목록(`ol`) 옆, 목록 틀에 바로 그려 방 줄의 투명도·쌓임을 물려받지 않는다; 목록과 패널을 함께 감싼 `.pubrooms__body`(`display: contents`)는 「밖을 누르면 닫힘」의 안쪽 범위다. Windows Chrome 2026-12-10(1920×1080, 휴대폰 가로 844×390 터치; 대기·진행 중 방 둘의 네 조합): 패널 자리의 칸이 모두 패널(고치기 전 진행 중 둘은 3192/5244·1332/2590), 불투명, 「전체 설정 보기」 열림, 밖을 누르면 닫힘. 재발 방지: 원인 제거 — 패널이 방 줄 안에 없음.
  - **커스텀 요약의 이름**(2026-11-22 관리자 제보: 목록 칩을 펼치면 「정밀」 맹약이 `preciShip`, 규정 보스 「가상적: 지느러미」가 `boss_16`으로 보였음): 목록 칩과 확인 창의 요약(`customFound`)은 맹약·리더·전장·특훈 적 이름과 리더 분류(은밀 핵심인지), 공식 금지 수·라운드 수를 **방의 시즌** 파일에서 읽는다 — 페이지 시즌이 아닌 방이면 `data.seasonStore(시즌)`. 이름을 못 찾으면 ID가 그대로 나간다. 원인은 둘이었다: ① 로비는 `bonds`·`bosses`·`stages`를 받지 않는다(방에 들어갈 때 `main.js warmGameData`, 또는 커스텀 설정 창이 받음) — 그래서 칩이 `useCustomNames`로 직접 받고 도착하면 다시 그린다; ② 다른 시즌 방을 페이지 시즌 파일로 찾아, 그 시즌에만 있는 리더는 파일을 받아도 ID였다. 재발 방지: `test/ui/room-cards.test.js` 「names a 规程 room's bonds and leaders」.
  - **「빈자리 매칭」 지움**: 대기실 단추·매칭 중 상태 줄·「매칭 취소」·잠금 표시(「매칭 중에는 바꿀 수 없음」)·「랜덤 매칭 중」 빈자리 카드·큐 이탈 이유의 파티 문구가 없어졌다.
  - **「AI 팀원은 마지막에 선택」**(관리자 결정 2026-11-20): 앉은 AI 팀원이 있을 때만 보이고(넣으면 나타나고 다 빼면 사라짐, 켜 둔 값은 서버에 남음), 높이는 옆 관전석 수 단추(`.specseats__btn`)와 같다.
  - **강퇴 확인 창** 문구: 「10분 동안 다시 들어올 수 없습니다」(`ERR.KICKED`).
  - **자동 시작 스위치**(관리자 결정 2026-11-20, `screens/room.js AutoStartToggle`): 상태 줄의 「AI 팀원은 마지막에 선택」 바로 뒤, 같은 부품(`.ailast > .dpick__opt.ailast__opt`, 같은 높이), 이름은 화면 크기와 상관없이 「자동 시작」. 공개 협동방의 **방장에게만** 보이고(다른 박사에게는 숨김), 마우스를 올리면 「자리가 다 차고 모든 박사가 준비되면 카운트다운이 끝난 뒤 시뮬레이션이 자동으로 시작됩니다」. 방장의 상태 줄은 켜져 있고 아직 세지 않는 동안 「자동 시작」만(지금 시작할 수 있어도). 서버가 세는 동안(`autoStartAt`)은 모두에게 모래시계 + 「n초 뒤 자동 시작」(서버 시각 보정 `serverNow`, 1초마다, 숫자는 tabular-nums).
  - **허브 「연합 매칭」 입구**(관리자 결정 2026-11-20, 시안 넷째 판 in-chip): 세 입구 카드 위 줄(「박사 1명 · 시간 제한 없음」 등)을 지우고, 연합 매칭 카드 안 왼쪽 위(오른쪽 위 신호 아이콘 맞은편, 아이콘 앞에서 멈춤)에 칩 둘 「대기 N명」(고른 시즌) · 「공개방 N」(모든 시즌 합). 칩은 예전 줄의 배지(`.hub-entry__wait`, 민트 바탕) 그대로, 0이면 그 자리에 흐리게(바탕 없이 흐린 테두리 — 난이도 카드 「방 N」이 0이면 `is-on`이 없는 것과 같은 규칙). 휴대폰(높이 520 이하)은 칩 글자를 예전 줄 크기 `.22·--t`(약 8.8px; 예전 배지는 `.13·--t` 그대로라 5px로 거의 안 읽혔음). 카드 크기는 그대로. 공식에 없는 부품(허브 입구가 우리 것) — 3단계(우리 부품 `.hub-entry__wait`).
- 확인: `test/ui/public-rooms-ui.test.js`(매칭 대상 계산·목록 순서·필터·카드 「방 N」, 드롭다운이 정하는 매칭 대상 시즌, 매칭 대상 표시·대기 칸 W1·잠금·확인 창 시즌 칸, 공개 토글, 두 입구(연합 시뮬레이션에 「공개」 줄 없음·공개방 만들기·`openPublicRoom`이 큐 빼기 → `public` 방 → 자동 시작 켬 차례·대기 창 1분), 자동 시작 스위치(방장만·남은 초·상태 줄 「자동 시작」), 허브 칩(`ui.queueRooms` 모든 시즌 합·0은 흐리게·카드 위 줄 없음), 목록 프레임 → 저장소·제안의 방·`room.state`로 큐 닫힘, 문구), `test/ui/ai-picks-last.test.js`(AI가 앉았을 때만·관전석 단추와 같은 높이 규칙), `test/lobby-public-rooms.test.js`(실제 서버·StubMatch: 공개 표시·권한, 목록 프레임 — 비공개 안 실림·`playerId` 없음·방장 자리 `host`·다른 시즌·커스텀 설정·강퇴된 박사에게 숨김, `queueCounts.rooms`, 후보(정밀·빠른·커스텀), `anySeason`(다른 시즌 방 제안·`room.queueState`의 `anySeason`·같은 큐 자리 유지·시즌 큐는 그 시즌 방만), 순서(사람 많은 방·먼저 공개된 방·잡힌 자리), 사람 그룹 먼저, 거절·시간 초과 5분 건너뜀, 수락·찬 방, 제안이 자리 잡기, AI 비켜 주기(비공개는 아님), 목록 참가로 큐에서 빠짐·제안 거둠, 자동 시작 세기·멈춤, 빈도 제한, 드레인 인계; 실제 경로 한 판: `server/match/Match.js`로 공개방 → 매칭 박사가 AI 자리에 → 방장 시작 → 둘 다 `m.public`), `test/lobby-kick.test.js`(`KICKED` 뒤 풀림).

## 로비 업데이트 소식 (2026-10-13, 관리자 결정)
- 공식 게임과 무관한 이 서버의 기능이다. 관리자가 넣을 곳 세 가지를 화면 시안으로 비교했다(작전 팁 칸의 탭 · 상단 왼쪽 버튼 · 「01 시뮬레이션 방식」 제목 줄의 한 줄 소식). 고른 것은 **작전 팁 칸의 탭**이다. 로비 아래에 카드를 따로 두면 로비가 길어진다(휴대폰 가로 844×390은 지금 스크롤 없이 딱 맞음). 타이틀과 로비 상단에는 두지 않는다.
- 원문은 `CHANGELOG.md` 하나다. 서버가 `GET /changelog.json`(`server/http/changelog.js`, `routes.js`)으로 1.0.0 이상 판만 내준다. 0.x는 원본의 중국어 기록이라 뺀다. 파일이 바뀌면(mtime) 다시 읽고, 파일이 없으면 빈 목록을 준다. Docker 이미지에 `CHANGELOG.md`를 복사한다(`Dockerfile`). 쓰는 Markdown은 `## 버전 — 날짜`·`### 묶음`·`- 항목`(들여쓴 줄은 이어짐)·문단, 그리고 `**굵게**`·`` `코드` ``다. 링크는 글자만 남긴다.
- (2026-11-08까지, 새 허브에서 바뀜 — 아래 「새 시즌 UI 다듬기 — 허브·연합 입구·협의 선택」) 작전 팁 칸(`screens/lobby.js TipsPanel`, `public/js/ui/patchNotes.js`)에는 「작전 팁 | 업데이트」 탭이 있다. 탭은 외곽선 없는 ghost 버튼이라 호버하면 다른 버튼처럼 모서리 브래킷이 나오고(관리자 요청), 고른 탭은 민트 글자에 옅은 바탕이다. 업데이트 탭은 최신 판을 한 줄씩 넘겨 보여 준다(관리자 결정 2026-10-13, 시안 비교 뒤): 첫 장은 `v버전 · 월-일 · 첫 문단 첫 문장`, 다음 장부터 항목마다 `[묶음 이름] **굵은 제목**: 첫 줄 …`(한 줄 말줄임, 칸 높이 고정). 작전 팁과 같은 `01/15 < >`가 있고, 8초마다 다음 장으로 넘어간다. 작전 팁(5초)보다 느린 것은 항목이 팁보다 길어서다. 마우스가 칸 위에 있거나 「업데이트 소식」 창이 열려 있으면 멈추고, `< >`를 한 번 누르면 그 뒤로는 자동으로 넘기지 않는다. 오른쪽 끝에는 늘 「전체 보기 ›」가 있다. 「전체 보기」를 누르면 「업데이트 소식」 창(PATCH NOTES)이 열린다. 판마다 `<details>`를 두고, 최신 판은 펼치고 이전 판은 접는다. 창 안에서만 스크롤된다.
- 새 판이 나온 뒤 처음 로비에 들어오면 업데이트 탭이 열려 있고 「NEW」 표시가 붙는다. 본 판은 브라우저 설정 `patchNotesSeen`에 저장한다. 다음 방문부터는 작전 팁이 열린다. 기록이 없는 새 플레이어에게도 한 번은 그렇게 보인다. 따로 뜨는 창은 없다(배포 뒤 자동 새로 고침마다 방해가 되므로).
- (2026-11-08까지) 휴대폰 가로(높이 460px 이하)에서는 원래 작전 팁 칸을 숨겼다. 업데이트 소식이 있으면 칸을 줄여(여백·한 줄 말줄임) 동맹 참가 아래에 둔다(`devices.css`). `/changelog.json`을 받지 못하면 탭이 없고 예전 그대로다(휴대폰에서도 숨김).
- 확인: `test/changelog.test.js`(인라인·문단·묶음·이어지는 항목, 실제 CHANGELOG의 첫 판 = `APP_VERSION`, 라우트·파일 변경 재읽기·파일 없음, 클라이언트 요약 문장·넘길 줄 목록·본 판·한 번만 받기). Windows Chrome(로컬 서버, 2026-10-13): 1600×900·1280×720·휴대폰 가로 844×390·740×360·667×375에서 로비 스크롤 높이가 넣기 전과 같다(808/808 · 647/647 · 346/346 · 316/316 · 331/331). 첫 방문은 업데이트 탭과 NEW, 다시 들어오면 작전 팁이고 NEW가 없다. 작전 팁 탭 호버 브래킷과 데스크톱·휴대폰 「업데이트 소식」 창도 확인했다. 한 줄씩 넘기기(같은 날): 8.6초 뒤 01→02, 호버 9초 동안 그대로, 마우스가 떠나면 다시 넘김, `>` 두 번 뒤 9초 동안 그대로, `<`로 하나 뒤로. 1600과 휴대폰 844에서 스크롤이 생기지 않는다.

## 보드에서 연 카드가 벤치를 가림 (GitHub #3, 2026-10-14, 관리자 결정)

- 제보(1.4.2, 협동 심연 15라운드 = 숨은 보스 라운드, 3D 보드, 1920×1080): 라운드 개막 연출 중 보드를 연타하다 보스·장치·지형이 눌리면 보드 맨 아랫줄(벤치)과
  상호작용이 안 됨. 원인: 그 누름이 왼쪽에 상세 카드를 연다. 적·장치·지형 카드는 불투명 상자(`.dpanel`, 1920×1080에서 x 230–720·y 210–978)라 그 밑의 벤치 칸
  (왼쪽 절반 플레이어: 6칸 중 4칸)과 배치 칸이 눌리지 않고, 보스(적) 카드는 보드를 눌러도 닫히지 않았다(`closesOnFieldPress`가 `enemy`를 정보 서랍 카드로 봄).
- 결정 1: **보드에서 연 적 카드는 다음 보드 누름에 닫힌다.** 미리보기 적·보스 필드의 라운드 리더를 눌러 연 카드는 `{ kind: 'enemy', fromField: true }`
  (`screens/game.js` `pieceClick`), `gameLogic/shortcuts.js closesOnFieldPress`가 그것도 닫는다. 敌方情报 서랍에서 연 적 카드(`fromField` 없음)는 그대로 남는다.
- 결정 2: **장치 카드는 오퍼레이터 카드와 같은 공식 모양**(`ui/detailArt.js DeviceDetailArt`, `detailPanel.js`가 공식 모양 HUD일 때 `dpanel--chess`
  클래스를 같이 붙임): 상자 없이 화면 왼쪽 전체 높이, 이름·태그·능력치 줄·공격 범위 칸(포탑)·HP 막대·탭 「技能」(장치 자신의 공식 스킬 글)·「装置机制」(우리
  설명 줄 + 이 칸). 누름 통과도 오퍼레이터 카드와 같다(머리·능력치 칸·짧은 탭 내용은 보드로 넘김, 탭·버튼만 받음; 「관리자 제보 수정(2026-10-06 3차)」).
  - 공식 근거(EN 공식 클라): 장치는 `Trap : Token : Character`다. 칸을 누르면 `AutoChessHighlightState._OnTileClicked`가 `AutoChessDummyManager.GetCharacter`
    → `Tile.GetCharacter`로 그 칸의 캐릭터를 찾고(`_disableClickCharacterInfo`면 끝), 보는 쪽이 맞으면 `AutoChessUIPlugin.ReqShowCharacterMenu` →
    `UICharacterInfoPanel.ShowCharacter`. 이 패널의 하위 패널(`UICharacterInfoStatusSubPanelInAutochess`·`…TabGroupSubPanelInAutochess`)은 플러그인이
    캐릭터 종류와 상관없이 건다(`_hookedCharacterInfoSubPanels`, `HookedCharacterInfoType` STATUS/TAB_GROUP/ADDITION) → 오퍼레이터와 같은 틀. 관리자 기억과도 맞음.
  - `[ASSUMED]` 장치에는 그림이 없다(함정은 立绘가 없음 — 클라 패널이 그때 무엇을 그리는지는 안 봄). 직업 칸은 TRAP 직업 그림(아래 「상세 카드 세부」 결정 4). 정비 중
    阻隔工事처럼 관 데이터에 HP 수치가 없는 장치는 HP 막대가 없다(전투 중에는 실시간 HP). 기본 탭은 「技能」(스킬 글이 없으면 「装置机制」).
- 결정 4(관리자 결정 2026-10-14): **특수 지형은 카드가 아니라 화면 위쪽 토스트**(`ui/tileToast.js TileToast`, `screens/game.js` `tileClick` → `tileTip`).
  지형 카드(`TerrainDetail`, `{ kind: 'terrain' }`)는 없앴다. 토스트 = 지형 이름·태그(이름과 같으면 생략)·설명 줄(그 판 수치)·「这一格」 사실, 위쪽 가운데
  — 라운드 캡슐 아래, 공식 모양 HUD에서는 그 아래 맹약 줄 밑(`.ttoast`, `css/screens/game-panels.css`), **누름을 받지 않음**(`pointer-events: none` — 밑의 보드를 그대로 누를 수 있음).
  판 화면의 일반 토스트(`.toast`)도 누름을 받지 않는다(`css/components.css`; 거절 토스트 위에 다시 놓으면 조용히 되돌아가고 방향 휠도 눌리지 않던 것, 2026-11-07). 판 밖에서는 예전처럼 탭으로 닫힌다.
  - 공식 근거(EN 공식 클라): 캐릭터 없는 칸은 `_OnTileClicked`가 거짓이고, 일반 경로 `UIController.OnBottomMaskDown` → `TileInfoController._SelectTile`이
    `Tile.isFunctional`이면 `IGameMode.TryShowTileInfoToast`(위수협약 모드는 덮어쓰지 않아 기본 = 거짓) 뒤 `UIToastController.Show(Options{ name: tileName,
    description: tileDescription, lastTime 0 }, needHide: false)`. 같은 칸을 다시 누르면 아무것도 안 함(그대로), 다른 곳을 누르면 `_ClearSelectedTile` →
    `UIToastController.Hide(popupId)`. 그래서 우리도 **다음 보드 누름에 사라지고**(같은 칸이면 놓을 때 다시 — 등장 애니메이션 없이, `again`), 시간으로는
    안 사라진다. 단계(정비 ↔ 전투)·보는 필드가 바뀌거나 Esc에도 사라진다.
  - `[ASSUMED]` 위수협약 UI 상태가 이 경로의 상태 검사(`stateMachine` 비교)를 통과하는지는 안 읽음. 토스트 프리팹(`UIToastController._infoPanel`)의 크기·모양·
    위치는 못 찾음(전투 UI 프리팹 번들 미확인) — 어두운 띠 + 왼쪽 금색 선, 라운드 캡슐 아래(판 안 일반 토스트 자리). 클라가 고른 칸에 거는 강조
    (`Tile.highlightType`)는 넣지 않음(렌더러 쪽).
- 적 클릭: 공식 `_OnTileClicked`는 `Character`만 찾는다(적 `Enemy : Unit`은 Character가 아님) — 적·보스를 눌러도 아무 패널도 안 열린다(관리자 기억과 같음).
  결정 5(관리자 결정 2026-10-14): **적 카드는 남기되 공식 모양 카드로**. 공식에 없는 카드이므로 관리자 선택이다. 공식 모양 HUD일 때 적 카드(보드의 라운드 리더·
  적 미리보기·전투 중 적, 敌方情报 서랍의 적 줄 모두)는 `ui/detailArt.js EnemyDetailArt` + `dpanel--chess` 클래스(`detailPanel.js` `artEnemy`): 상자 없이
  왼쪽 전체 높이, 누름 통과는 오퍼레이터·장치 카드와 같다. 직업 칸 자리에 적 아이콘(테두리: 일반 회색·정예 금색·리더 빨강), 등급 줄 자리에 등급·지상/공중·
  수(서랍), 그 아래 진영, 능력치 줄(공격+피해 종류·방어·법저·이동 속도·공격 범위·목표 가치·공격 간격, 전투 중 실시간 색), 빨간 HP 막대, 탭 「能力」(면역 +
  능력 줄) / 「说明」(능력이 없을 때 설명). `[ASSUMED]` 배치·색 전부(측정할 공식 적 카드가 없음). 공식 모양이 아닐 때는 예전 상자(`EnemyDetail`).
  서랍에서 연 카드는 화면 왼쪽 끝에 붙어 서랍 왼쪽 일부와 겹친다(위 「본판 정보의 맹약·결장 오퍼레이터를 공식 정보 화면 모양으로」). 서랍 카드가 닫히는 규칙은 아래 「카드에 닫기 단추 없음」.
- 결정 3(개막 연출 건너뛰기 없음, 연출 중 보드 누름 막기는 보류): 1·2로 제보가 고쳐지지 않을 때만.
- 확인: `test/ui/uiRepair3.test.js`(보드에서 연 적 카드 닫힘·서랍 카드 유지·`fromField` 소스), `test/ui/official-ui-gaps.test.js`(장치 카드 공식 모양·클래스·CSS),
  `test/ui/device-tip.e2e.test.js`(공식 모양에서도 이름·스킬·장치 효과·HP — 탭 전환, `lang=zh`). Windows Chrome(실서버 fastServer `startRound: 'hidden'`,
  협동 심연, 3D 보드): 고치기 전 1920×1080 호스트 — 연타로 장치·적(보스)·지형 카드가 열리고, 적 카드 밑 벤치 4칸 누름·끌기 안 됨, 카드 밖 보드 누름에도 적 카드
  유지. 고친 뒤 — 적 카드가 카드 밖 보드 누름에 닫힘(1920×1080), 장치 카드(`act1autochess_m01`, 3라운드)는 공식 모양·벤치 6칸 모두 캔버스가 받음, 그 밑 기물
  누름 → 선택·그 기물 카드, 끌기 → 방향 단계까지, 카드 밖 누름에 닫힘(1920×1080·1920×940, 호스트·손님).
  결정 4·5 뒤: `test/ui/terrain-detail.test.js`(토스트 내용·게임 화면 연결·누름 통과 CSS), `test/ui/terrain-tip.e2e.test.js`(`.ttoast`, `lang=zh`),
  `test/ui/official-ui-gaps.test.js`(적 카드 공식 모양). Windows Chrome: 목업 보스 정비 1920×1080 — 특수 칸 누름에 토스트(맹약 줄 아래, 그 자리
  `elementFromPoint` = 캔버스), 같은 칸 다시 누름에 그대로(`is-again`), 다른 칸 누름에 사라짐, 상세 카드 안 열림. 실서버 협동 보스 라운드(fastServer
  `startRound: 'boss'`) 1920×1080 호스트 — 리더(卢西恩，“猩红血钻”)를 누르면 공식 모양 적 카드, 카드 밑 보드 칸 35개 중 33개가 캔버스(나머지 2개는 탭 줄 —
  오퍼레이터 카드와 같은 남은 막힘), 카드 밖 보드 누름·카드 밑 보드 누름 모두 닫힘. 서랍 적 카드도 공식 모양(목업).

## 카드에 닫기 단추 없음 (GitHub #3 후속, 2026-10-14, 관리자 결정)

- 결정: **상세 카드(오퍼레이터·장치·적·아이템·소환물, 공식 모양과 예전 상자 모두)에 ✕ 닫기 단추가 없다**(`detailPanel.js`의 `.dpanel__close`를 없앰,
  CSS도). 카드는 단추 없이 닫힌다:
  - 보드에서 연 카드(기물·전투 유닛·장치·보드의 적, `fromField`) — 다음 보드 누름(`gameLogic/shortcuts.js closesOnFieldPress`, 그대로).
  - 상점·보상 카드 — 다른 곳 누름(`ui/shopBar.js`, 그대로).
  - **창에서 연 카드** — 敌方情报 서랍의 적 줄·本局信息의 금지 오퍼레이터(`{ from: 'drawer' }`), 맹약 팝업의 멤버(자기·동료·관전 모두, `{ from: 'bond' }`,
    `screens/game.js`): 카드 자신·다른 카드를 여는 줄(`.erow`·`.ibanned__one`·`.bpop__member`·`button.bpop__harmony`)·대화상자 밖을 누르면 닫힌다
    (`closesOnOutsidePress`, 보드·창의 빈 곳·HUD 모두). 서랍 카드는 그 카드의 맹약 칸이 연 팝업 안을 눌러도 남고, 맹약 팝업 카드는 팝업의 빈 곳을 누르면 닫힌다
    (팝업이 그 카드의 창). **창이 닫히면 같이 닫힌다**(`windowCardGone`: 서랍 닫힘·팝업 닫힘). 맹약 팝업의 바깥 누름 닫기는 카드(`.dpanel`) 안 누름을 바깥으로
    보지 않는다(멤버 카드의 탭을 눌러도 팝업·카드가 남음).
  - Esc는 그대로(맹약 멤버 카드는 팝업보다 먼저 닫힘 — 카드가 위). 터치 기기(Esc 없음)는 위 누름으로 닫는다.
  - 공식 모양 카드는 누를 것이 없는 곳을 통과시키므로 그곳을 누르면 밑(보드·서랍)이 받고, 그 누름이 위 규칙대로 카드를 닫는다.
- 예전 상자(공식 모양 HUD가 아닐 때의 `.dpanel`)도 같은 규칙으로 단추를 없앴다: 위의 닫는 길이 모두 같게 동작하고, 상자 위를 누르면 그대로 남는다(밖을 누르면 닫힘).
- 공식 근거(EN 클라): `UICharacterInfoPanel` 필드는 `m_tweenTime`·`_illustHandler`·`_statusSubPanel`·`_tabGroupSubPanel`·캔버스 그룹·
  하위 패널 사전뿐 — `Button` 필드도 닫기 메서드도 없다(`ShowCard`·`ShowCharacter`·`Hide(Deck.Card)`). 하위 패널 `UICharacterInfoStatusSubPanel(InAutochess)`·
  `UICharacterInfoTabGroupSubPanel(InAutochess)`에도 `Button` 필드가 없고, 프리팹 `act2autochess_character_info_subpanel_status`·`…_tabgroup`
  (`ui/autochess/[uc]autochessbattle.ab`, `tools/local-extract/ui_inspect.py prefab`)의 오브젝트는 직업 아이콘·공격 범위·HP/SP 막대·이름·능력치·맹약 칸과
  탭 단추(`tab_button_autochess_equip`·`_skill`·`_subprofession_trait`·`_trait`·`_talent`)·`detailedPanels`뿐, 닫기 오브젝트가 없다. 관리자 기억과 같음.
  `[추정]` 상위 패널 프리팹(전투 공용 UI 번들)은 안 봄 — 필드에 단추가 없어 거기에도 없다고 봄.
- 확인: `test/ui/card-close.test.js`(누름·창 닫힘 규칙, 게임 화면 연결, ✕ 없음), `test/ui/official-ui-gaps.test.js`(CSS), `test/ui/uiRepair3.test.js`.
  Windows Chrome(목업 정비 화면, 공식 모양 HUD) 1920×1080 마우스·932×430 터치: 서랍 적 줄·本局信息 금지 오퍼레이터·맹약 멤버·상점 아이템·손의 아이템 카드 모두 ✕ 없음.
  서랍 카드 — 카드 탭 누름에 남음, 서랍 빈 곳 누름에 닫힘(서랍은 남음), 보드 누름에 닫힘, 서랍 닫기에 같이 닫힘, Esc 한 번에 카드·두 번에 서랍. 맹약 멤버 카드 —
  카드 탭 누름에 카드·팝업 남음, 팝업 빈 곳 누름에 카드만 닫힘, Esc에 카드 먼저, 팝업 닫기에 같이 닫힘, 보드 누름에 둘 다 닫힘. 상점·손 아이템 카드 — 보드 누름에 닫힘.
## 아이템 카드도 공식 모양 (GitHub #3 후속, 2026-10-14, 관리자 결정)

- 결정: **장비·奇术(아이템) 카드는 오퍼레이터 카드와 같은 공식 모양**(`ui/detailArt.js ItemDetailArt`, `detailPanel.js`가 공식 모양 HUD일 때
  `artItem` → `dpanel--chess` 클래스: 상자 없이 왼쪽 전체 높이, 누름 통과도 같음). 손·임시 칸의 아이템, 상점·보상 카드, 정찰한 보드의 아이템 모두.
  공식 모양이 아닐 때는 예전 상자(`ItemDetail`).
- 공식 근거: 우리 `data/items.json`의 아이템 115개(장비 112·奇术 3)는 모두 `trapId`가 있고, 클라 `character_table`에서 그 함정은 `profession: TRAP`
  (`Trap : Token : Character` — 장치와 같은 경로로 `UICharacterInfoPanel`이 열림, 위 「보드에서 연 카드가 벤치를 가림」 결정 2). 함정 수치는 전부
  1단계 LV 1·HP 100·공격/방어/법저/저지 0, 비용은 장비 0·奇术 5(“神秘顾客”·画卷·教鞭), 사거리 `0-1`(画卷만 `1-1` — 아이템 `rangeGrid`와 같음), 스킬
  `sktok_<id>_1`/`_2`(일반·진급)는 모두 `PASSIVE`이고 이름 = 효과 이름, 글 = 아이템 효과 글. 관리자 캡처(不屈弹射器 = `chess_item_2_01_e_a`, 함정
  `trap_1056_acarm056`)와 같다: 왼쪽 위 검은 네모 직업 칸, 이름, 등급 II | LV 1, 공격·방어·법저·저지·비용 0, 「攻击范围」 칸(한 칸), 파란 HP 막대 「生命
  100/100」, 탭 「技能」 — 아이템 그림을 스킬 아이콘(흰 테)으로, 이름, 회색 「被动」 꼬리표, 효과 글.
- 우리 카드: 위 그대로(`itemTrapStats` = 위 함정 수치, 진급 아이템은 「进阶」 꼬리표), 탭 「技能」(효과 + 맹약을 주는 아이템의 「与变形同构体一同装备时…」
  줄 + `note`), 变形同构体만 「天赋」(짝 목록), 「说明」(flavor 글·쓰는 법·상점에 없는 아이템의 획득 경로). 장비의 쓰는 법에
  든 수는 시즌 데이터에서 읽는다(`detailPanel.js equipHint`, 두 모양의 카드가 같이 씀): 칸 수 `economy.equipPerChess`, 칸이 더 많은 기물(규정의 레이지 아이언하이드
  4칸, 정예 6칸)은 이름과 `equipSlots`, 합치는 수 `itemMerge().need`. 문구는 우리 것이다: 공식 표(`activity_table`, 장비 함정의 `character_table`)에는 이런
  안내가 없고 합성만 로딩 도움말(`gameTipsList` 「동일한 장비 2개를 더 강한 장비 1개로 합성할 수 있습니다」)에 있다(카드 프리팹의 고정 글은 안 봄). 재발 방지: `test/ui/item-equip-hint.test.js`. 销毁는 하단 프레임(underframe)의 것 —
  카드는 `editable`·`onDestroy`를 넘기는 호출자에게만 단추를 그린다(게임 화면은 넘기지 않음, 예전과 같음).
- 직업 칸 안 그림: 클라의 TRAP 직업 그림(캡처의 흰 드론 그림, 아래 「상세 카드 세부」 결정 4). `[ASSUMED]` 그 밖의 크기·색은 캡처만 보고 맞춤
  (`css/hud-art.css .dart.is-item`, `.dskill__icon--item`). 진급 아이템이 공식에서 몇 레벨로 보이는지는 안 봄(함정 1단계 LV 1로 둠).
- 확인: `test/ui/item-card-art.test.js`(아이템 115개의 함정 수치·`PASSIVE`·사거리를 공식 표와 대조 — 표가 없으면 건너뜀, 카드 구성·CSS),
  `test/ui/official-ui-gaps.test.js`. Windows Chrome(목업 정비, 손의 아이템을 바꿔 누름) 1920×1080·932×430 터치: 不屈弹射器 카드가 캡처와 같은 배치
  (이름·II|LV 1·능력치 0·攻击范围 한 칸·生命 100/100·技能 탭의 흰 테 아이콘·被动), 变形同构体 「天赋」 탭에 짝 목록, 画卷 비용 5·범위 두 칸, 维式重锤(진급) 「进阶」;
  카드 밑 보드 칸이 캔버스(누름 통과), ✕ 없음, 하단 프레임에 销毁.


## 상세 카드 세부: 맹약 칸·공격 범위 색·소환물 카드 (GitHub #3 후속, 2026-10-14, 관리자 결정)

- 결정 1(**맹약 칸은 아이콘과 이름만**): 공식 모양 오퍼레이터 카드의 맹약 칸에서 활성 개수(`.dbond__count`)와 활성 표시(아래 초록 줄)를 뺐다
  (`css/hud-art.css .dart__tiles .dbond`). 칸을 누르면 그 맹약 팝업이 열리는 것, 同构·本局禁用 꼬리표, 칸의 title(개수·단계·활성 여부)은 그대로.
  - 공식 근거: 관리자 캡처(刺玫 — 维多利亚·助力 칸에 아이콘과 이름뿐). 프리팹 `act2autochess_character_info_subpanel_status`의
    `panel_camp_tag` → `camp_tag_group_basic`·`_extra_1..3` = `camp_tag`(63×63 그림)·`text_camp`(20px) 둘뿐, 둘 다 색 `#d0d0d0` — 우리 아이콘·이름도
    그 색으로. `UICharacterInfoStatusSubPanelInAutochess.SetData`는 `AutoChessBattleUtil.GetCharBondIds`의 맹약마다 `_SetCampIcon(bondId, image, text)`만
    부르고, 맹약이 없으면 칸 배경을 `_campGroupBkgImgColorWhenEmpty`(알파 0)로 지운다. 공식 칸은 누르는 곳이 아니다
    (2026-12-28 확인): 칸과 그 안의 그림·글자에 `Button`이 없고 `m_RaycastTarget`이 모두 0이며, 위 클래스에도 누름을 받는 필드가 없다. 눌러서 팝업을 여는 것은
    우리 편의라 유지한다. 휴대폰 터치 칸 36.4×37.2 px의 예외는 「휴대폰 화면 조정」의 상세 카드 항목.
  - **아이콘 자리·크기**(2026-12-28, 관리자 제보 「아이콘이 살짝 위에 있다」): 프리팹의 칸 112×105에서 `camp_tag` 63×63의 중심은 칸 가운데보다 18 위, `text_camp`의
    중심은 32 아래다. 우리 칸 높이 .93rem에 맞춰 아이콘 상자 .56rem, 중심은 칸 위에서 .305rem. 맹약 문양은 128×128 스프라이트의 투명 여백이 빠진 그림이라
    `--nw`·`--nh`로 여백을 되살린다. 관리자 공식 캡처와도 맞는다(칸 위 끝에서 그림까지 칸 높이의 약 11 %).
    원인은 둘: 나중에 읽는 `css/screens/game-panels.css`의 `.dbonds--top .dbond`가 칸의 위 안쪽 여백 .07rem을 .03rem으로 덮었고, 그림이 상자를 꽉 채웠다.
    그래서 칸 규칙의 선택자에 `.dbonds`가 들어 있다. 「구조체」·「금지」 꼬리표가 붙은 칸도 세 줄이 칸 안에서 끝난다.
    재발 방지: `test/ui/card-details.test.js`
- 결정 2(**공격 범위 칸 색은 공식대로**): 공식 모양 카드(오퍼레이터·장치·아이템·소환물 — 적 카드에는 범위 칸이 없음)의 「攻击范围」 칸을 민트에서 클라
  색으로(`css/hud-art.css .dart__range .rgrid`): 자기 칸 흰색, 범위 칸 주황 테 `#fe7800` + 안 `rgba(253,122,63,.4)`, 빈 칸은 안 보임. 테 두께는 칸의 1/8.
  예전 상자 카드(공식 모양 HUD가 아닐 때)·干员调配 화면의 범위 칸은 그대로.
  - 공식 근거: 프리팹 `panel_atk_range_grid` = `GridLayoutGroup`(칸 18.7, 간격 1.5) + `UICharacterAttackRangeWidget`의 스프라이트 셋(외부 번들
    `arts/ui/[uc]battlecommon.ab`): `_tileStand` = `attack_range_stand`(16×16 흰색 불투명), `_tileAttack` = `attack_range_attack`(16×16, 가장자리 2px
    `#fe7800`, 안 `rgba(253,122,63,.4)`), `_tileEmpty` = `sprite_mask`. `RenderAttackRange`는 범위 칸을 흰색(1,1,1,1)으로 칠하고 빈 칸은
    `Colors.TRANSPARENT`. 관리자 캡처 두 장(刺玫: 주황 테 칸 + 흰 자기 칸, 不屈弹射器: 흰 칸 하나)과 픽셀이 맞음. 칸 사이 간격은 칸의 1/7(1920에서 2px).
- **큰 범위는 타일 안에서 한 배율로 줄임**(2026-12-22 관리자 결정): 타일은 안 키우고, 그리드 자리(타일 폭 1.1rem × 글 위에 남는 높이 .55rem)를 넘는 범위는
  칸·간격을 같은 배율로 줄인다(`css/hud-art.css .dart__range .rgrid`, 크기 = `detailPanel.js rangeGridStyle`의 `--rg-cols`·`--rg-rows`). 원래 크기로는 7열 × 3행까지
  (르무엔 5×5는 .71배). 간격도 화면에 따라 같이 줄어 844×390에서는 0.8px(전에는 고정 2px). 공식 모양이 아닌 상자 카드·干员调配 화면은 예전대로(`RANGE_FIT`, 상자가 늘 수 있음).
  - 공식 근거: `panel_atk_range_grid`에 `UISizeConstrainLayoutE`(`_maxSize` 142×63) — 배율 = min(1, 142 / w, 63 / h)를 그리드 전체에 적용, 판은 그대로
    (원래 크기로 7열 × 3행까지).
  - 재발 방지: `test/ui/feedback1e-range.test.js` 「the official-form card's tile scales a grid into its slot」
- 결정 3(**소환물 카드도 공식 모양**): 공식 모양 HUD일 때 소환물 카드(벤치·보드의 소환물 말, 전투 중 소환물, 밴드 맵 캐릭터 预备干员-医疗 등 —
  `detail.type === 'token'`)는 `ui/detailArt.js TokenDetailArt` + `dpanel--chess`(`detailPanel.js` `artToken`): 상자 없이 왼쪽 전체 높이, 누름 통과도
  같음. 직업 칸(TOKEN 직업 그림, 결정 4) · 이름 · 등급 | 정예 아이콘 LV n(소환물은 주인 변형의 phase·level) · 공격·방어·법저·저지·비용(+ 작게 공격 간격·재배치,
  전투 중 실시간 색) · 「攻击范围」 칸 · 파란 HP 막대, 맹약 칸 없음. 탭 「技能」(스킬 줄 — 아이콘·태그·글) / 「特性」(캐릭터 설명) / 「天赋」, 그리고 우리
  「说明」(놓은 소환물이 언제 나오는지). 「召唤物」·「干员」(맵 캐릭터: 직군 · 위치)·×개수 꼬리표는 등급 옆. 공식 모양이 아닐 때는 예전 상자(`TokenDetail`).
  - 공식 근거: 소환물은 클라 `character_table`의 캐릭터(`profession: TOKEN`; 맵 캐릭터는 오퍼레이터)라 누르면 오퍼레이터와 같은 `UICharacterInfoPanel`
    (위 「보드에서 연 카드가 벤치를 가림」 결정 2의 경로). 프리팹의 직업 아이콘 쌍(`_professionIcons`)에서 TOKEN(128)과 TRAP(256)은 같은 그림(장비 캡처의
    흰 그림). `SetData`는 맹약이 없는 캐릭터에 맹약 칸을 그리지 않는다(위 결정 1의 `_campGroupBkgImgColorWhenEmpty`). `UpdateData`는 캐릭터의
    블랙보드 `autochess_chess_id`가 없으면 비용 「0」·등급 그림 `_chessLevelSprites[0]`(I), 있으면 그 말의 등급.
  - `[ASSUMED]` 등급은 주인 말의 등급, 주인을 모르면 I(소환물에 `autochess_chess_id`가 붙는지는 안 봄). 비용은 소환물 자신의 비용. 맵 캐릭터의
    직업 칸은 그 직군 아이콘. 그림(立绘) 없음.
- 확인: `test/ui/card-details.test.js`(맹약 칸 CSS·팝업 연결, 범위 칸 색, 소환물 카드 구성·연결), `test/ui/official-ui-gaps.test.js`·`item-card-art.test.js`.
  Windows Chrome(목업 정비 화면, 공식 모양 HUD) 1920×1080 마우스·932×430 터치: 오퍼레이터 카드 — 맹약 칸에 아이콘·이름만(이름 #d0d0d0, 개수 숨김,
  누르면 팝업), 범위 칸 주황 테·흰 자기 칸; 아이템 카드 — 흰 칸 하나; 소환물 카드(손의 소환물 말을 狼群·诅咒娃娃·医疗探机로 바꿔 누름) — 공식 모양
  (`dpanel--chess`), 맹약 칸 없음, 탭 전환, 카드 밑 보드 칸이 캔버스(누름 통과, 오퍼레이터 카드와 같은 비율). `[화면 미확인]` 맵 캐릭터(预备干员-医疗)
  카드·장치(射击台) 카드의 범위 색(같은 CSS).
- 결정 4(관리자 결정 2026-10-14, **TRAP·TOKEN 직업 칸 = 클라의 직업 그림**): 장치·아이템(둘 다 TRAP)·소환물(TOKEN) 카드의 직업 칸은
  `icon_profession_token_lighten`(`ui/detailArt.js ClassBox`, 직업이 TOKEN·TRAP인 말을 오퍼레이터 카드로 열 때도). 이 스프라이트가 칸 전체(빛나는 흰
  테·반투명 검은 바탕·흰 드론 그림, 128)라 우리 칸의 테·바탕·빛은 지움(`css/hud-art.css .dart__prof.is-sprite` — 금빛 아이템·소환물 청록 틀도). 맵
  캐릭터는 그대로 직군 아이콘.
  - 공식 근거: `UICharacterInfoStatusSubPanelInAutochess._professionIcons`에서 TOKEN(128)·TRAP(256)이 같은 스프라이트이고 프리팹
    `act2autochess_character_info_subpanel_status`의 `image_profession`(128×128) 기본 스프라이트도 이것(`arts/ui/[uc]battlecommon.ab`). 관리자 캡처
    (不屈弹射器 카드)의 그림과 같음.
  - 추출: `tools/local-extract/extract.py`의 `ui/battlecommon` 작업(이름 정규식에 추가) → `public/assets/local/ui/battlecommon/` + `data/local-assets.json`
    (`extract.py --only ui/battlecommon`으로 그 묶음만 다시 뽑을 수 있음). 클라이언트에서 뽑은 그림이 없거나 못 읽으면 예전 그림: 장치·아이템은 정보
    아이콘, 소환물은 아바타(테·바탕 그대로).
  - 확인: `test/ui/card-details.test.js`(ClassBox 연결·대체 그림·CSS·추출 작업). Windows Chrome(목업, 1920×1080): 아이템(坚固维式重锤)·소환물(狼群·
    医疗探机)·장치(阻隔工事, 전투 목업) 카드의 직업 칸이 캡처와 같은 그림(96px 칸에 꽉 참, 테 없음), 매니페스트에서 항목을 지우면 정보 아이콘·아바타로 돌아감.

## 설정 창을 기능별 절로 (2026-10-14, 관리자 결정)

- 공식에 없는 화면(우리 설정 창). 단축키·문제 제보만 제목이 있고 나머지 위쪽 줄은 제목 없이 이어져 있었다. 기능별 절로 나눔(`ui/settings.js SetSection`,
  절 머리는 단축키·문제 제보와 같은 모양: 제목 + 작은 영문 + 위 구분선, 첫 절은 구분선 없음 — `css/screens/game.css .set-sec`):
  - 「通用」(일반, GENERAL): 언어(+ 기계 번역 안내), 리소스 미리 받기.
  - 「声音」(사운드, SOUND): 배경 음악·오퍼레이터 음성·효과음 크기, 음성 언어, 음소거.
  - 「聊天提示」(채팅 알림, CHAT ALERTS): PR #4의 채팅 알림음·알림음 크기·알림 간격·맹약 선택 알림.
  - 「画面」(화면, DISPLAY): 대미지 숫자 표시·대미지 숫자 스타일, 화면 품질, UI 크기.
  - 그 뒤 기존 단축키·문제 제보, 맨 아래 조작 안내 한 줄은 그대로.
- 문구: 절 제목 4개 `en.json`·`ja.json`·`zh-TW.json`·`ko/ui.json`(PR #4처럼 설정 문구를 가진 팩 모두). 리소스 미리 받기가 맨 위 「일반」으로 올라감(예전엔 UI 크기 아래).
- 확인: `test/ui/settings-sections.test.js`(절 순서·줄 소속·CSS·팩 4개 번역). Windows Chrome(목업 판 화면, 한국어): 1920×1080, 휴대폰 가로 932×430·640×360(터치)에서
  절 6개 순서대로, 창 본문 세로 스크롤로 끝까지(2026-10-14).
- 2026-10-24부터 절마다 탭 하나(아래 「설정 창을 탭으로」). 절 머리와 위 구분선은 탭이 대신함.
- 2026-11-16부터 리소스 미리 받기는 「일반」이 아니라 「리소스」 탭(아래 「설정 리소스 탭」).

## 설정 창을 탭으로 (2026-10-24, 관리자 결정)

- 항목이 늘어 창이 길어짐 → 위 절 여섯을 탭으로(`ui/settings.js SETTINGS_TABS`, 공용 `Tabs` 작은 크기): 일반 · 사운드 · 채팅 알림 · 화면 · 단축키 · 문제 제보.
  고른 탭의 패널만 그림(`SetPanel`, `role="tabpanel"`). 단축키·문제 제보는 자기 머리(기본값으로·진단 정보 복사 버튼)를 그대로 두고 위 구분선만 뺌.
  맨 아래 조작 안내 한 줄(터치 조작 / 우클릭 상세)은 단축키 탭 아래로.
- 창을 닫았다 열면 마지막 탭(이 페이지 안에서만, 저장 안 함). 창 높이는 보이는 패널을 따라감(관리자 요청 2026-10-24: 처음엔 가장 긴 화면 탭을
  최소 높이로 두었으나 고정된 크기로 보여 뺌; `css/screens/game.css .set-sec`). 넓이는 고정 `max(7.4rem, min(600px, 94vw))`(`--set-w`, 아래 휴대폰 글자 줄). 탭 줄은 길면 줄바꿈(가로 스크롤은 창이 첫 탭에 주는 포커스 테두리를 잘라서 안 씀).
- 문구: 새 문자열 없음(탭 이름 = 절 제목 4개 + 기존 「快捷键」「问题反馈」; ja·zh-TW는 이 둘이 없어 영어로 떨어지는 것도 전과 같음).
- 확인: `test/ui/settings-sections.test.js`(탭 순서·패널 소속·CSS·번역), `SP_E2E` `test/ui/hotkeys.e2e.test.js` 두 건(단축키 탭을 눌러 들어감).
  Windows Chrome(목업 판 화면, 한국어): 1920×1080에서 창 높이 일반 322 · 사운드 562 · 채팅 알림 681 · 화면 801 · 단축키 600 · 문제 제보 416px, 932×430·640×360(터치)에서 탭 한 줄, 가로 스크롤 없음,
  긴 탭(화면·채팅 알림)은 본문 세로 스크롤(2026-10-24).
- **터치 영역**(2026-12-19, 「디자인 원칙」의 터치 줄): 분할 버튼(`.set-seg button`)은 서로 붙어 있어 옆으로 넓히지 않는다(`devices.css`의 `--tap-w: 100%`) — 휴대폰(844×390)에서 폭 29–43 px(높이 44)인 촘촘한 칸 예외(24 px 이상)이고, 측정 spec의 `tap.except`에 이유를 적는다. 슬라이더(`input.set-range`, 소리·채팅 알림·화면 탭)는 입력 상자에 ::before를 달 수 없어 상자 자체를 `--tap-min`(44 px) 높이로 하고 보이는 줄은 얇게(휴대폰 8 px) 둔다 — 투명한 위·아래 테두리가 누르는 영역이고, 줄이 그만큼 늘어 이웃 줄을 덮지 않는다(`devices.css` `:where(.sp-coarse) .set-range`와 휴대폰 미디어 줄). 확인 2026-12-19: 소리·채팅 알림·화면 탭 데스크톱 1600×900·휴대폰 844×390 터치 `tools/ui-check.mjs measure` 종료 0. 재발 방지: 원인 제거 — 설정 창 터치 칸은 `devices.css` 한 곳에서 정한다.
- **휴대폰 글자와 창 폭**(2026-12-22, 관리자 결정: 창을 넓힌다): 창은 `.set-modal`이고 폭은 `--set-w`(최소 600 px — 영어 탭 여덟 개가 한 줄, 이름 칸 `--set-label` 최소 210 px에 영어의 가장 긴 줄 이름이 들어감). 글자는 모두 `max(rem, px)`: 설명 11 · 줄 이름 13 · 탭·단추·분할 단추 12 · 제목 17 · 장식 영문 9 px. 1600×900 위에서는 px 바닥이 안 걸려 그대로이고, 1280×720은 창이 493 → 600으로 넓어지고 작은 글만 커진다. 이름이 길면 장식 영문이 이름 아래로 접힌다. 테마 카드 크기(`.tm-cell`)도 `--set-w`를 읽는다. `.set-seg`·`.set-hint`를 같이 쓰는 「피드백 보내기」 창과 리소스 동의 카드도 같은 크기가 된다.
- **휴대폰 터치 칸 더**(2026-12-22, 보이는 크기는 그대로): 탭은 본문 상자가 위를 잘라 본문 위 여백 +7 px·머리 아래 여백 0으로 44 px를 냄. 리소스 받기 `.res-set__btn`·단축키 펼치기 `summary`·키 칸 `button.set-key`는 `devices.css` 「touch targets」 목록에 넣음 — 키 칸은 이름 쪽(왼쪽)으로만 44, 위아래는 줄 간격 안(34). 44에 못 미치는 셋(탭 폭 35부터, 키 칸 높이 34, 분할 단추 폭 34부터)은 측정 spec의 `tap.except`.

## 전투 중 고른 오퍼레이터의 카메라 (2026-12-30, maintainer decision 2026-12-30)

- **규정**: 전투 중 오퍼레이터나 소환물을 고르면 전투 카메라가 그 칸 바로 위로 간다. x·y는 칸의 가운데, 높이는 지금 보던 카메라(일반 전투, ‹ › 반쪽, 「전경」)의 것, 기울기는 없다. 공식 화면 한 장(m05, (9행, 5열)의 스노우헌터를 고름)의 카메라가 (−5.000, 0.000, −1.50)이고, 우리 카메라로 그 칸은 화면 (960, 606.0)에 와서 공식 화면과 0.5 px 안이다.
- **맹약**: 카메라의 자리는 그대로 두고 측면 카메라(「기물을 고르고 집을 때의 측면 카메라」의 `SIDE_BY`)만 걸린다. 정비에서 고를 때와 달리 그 칸 위로 가지 않는다. 공식 한국 서버 화면 두 장(act2 m02, 같은 전투에서 고르지 않은 것과 (9행, 5열)의 스와이어 디 엘리건트 위트를 고른 것)에 맞춘 값: 고르지 않은 화면은 레벨의 `left_battle_camera_param` 그대로(대응점 752, rms 0.7 px), 고른 화면은 같은 컨트롤러 (−4.000, 1.910, −0.599)에 측면 카메라(대응점 476, rms 0.7 px; 각도를 풀면 −9.99°). 그 칸 위로 간 측면 카메라라면 평균 270 px 어긋난다.
  - 공식 클라에서 확인: 전투에서 칸을 누르는 것도 정비와 같은 `AutoChessHighlightState`가 받는다(`isGameStatusStateValid`는 전투 상태면 참). 그 상태인 동안 `inUserInteract`가 참이라 `AutoChessCameraPlugin._RefreshSideBy`가 측면 카메라를 걸고, 전투의 `_RefreshPosition`은 고른 유닛을 안 본다. 적이 남았는지는 따지지 않는다. 두 화면은 마지막 적을 잡은 뒤지만 카메라가 정비 자리(`BATTLE_WAITING`이면 그리로 간다)가 아니라 전투 자리라 아직 전투 상태다. 적이 있는 동안 고른 공식 화면은 없다 [추정·화면].
  - **반쪽**: 보고 있는 반쪽의 칸을 고를 때만 기운다(`AutoChessHighlightState._OnTileClicked`: 왼쪽은 레벨의 `leftNormal`·`leftBoss` 0–10열, 오른쪽은 11열부터; 「전경」은 왼쪽으로 친다). 다른 반쪽의 유닛은 카드만 열린다. [추정·화면: 연합 방어·보스 전투에서 고른 공식 화면이 없음] 8인 방의 넓은 연합 방어(공식에 없음)는 반쪽 보기면 늘 기운다.
  - 설정 「拿起棋子时侧面镜头」의 「꺼짐」은 전투에도 걸린다. 「켜짐」은 규정 전투를 바꾸지 않는다.
- **누구를 고를 때**: 필드에 선 아군이면 자기 것도 팀원 것도 된다(공식은 누른 칸의 오퍼레이터를 고르고 주인을 가리지 않음 — `AutoChessHighlightState._OnTileClicked`). 적, 적처럼 걷는 아군(`walks`), 장치는 아니다. 적 카드를 여는 것은 우리 쪽 편의라 카메라를 옮기지 않는다.
- **돌아오는 때**: 카드를 닫음, 그 유닛이 쓰러지거나 퇴각함(공식은 고른 상태가 유닛이 없어지면 끝나며 메뉴도 닫음 — 공식 클라 `AutoChessHighlightState.OnTick`·`OnExit` → `AutoChessUIPlugin.ReqHideCharacterMenu`. 우리도 카드를 닫아 그 유닛이 다시 배치돼도 카드와 카메라가 돌아오지 않음: `gameLogic cardUnitGone`. 적·적처럼 걷는 아군의 카드와 정비 카드는 남고, 상자·포탑 카드는 부서지면 닫힘), 정비로 넘어감. 다른 유닛을 고르면 그 자리에서 새 비행이 시작된다. 고른 동안 ‹ ›를 누르면 고른 칸에 머물고 높이와 돌아갈 카메라만 바뀐다.
- **비행**: 정비에서 기물을 고를 때와 같은 0.25초 OutQuart(레벨 `move_time`, 플러그인 프리팹 `_moveTween`). 전장 끝에서 막는 제한은 없다(공식 맹약 클라의 `CameraController.FocusFree`에 없음).
- [추정·CN: 규정 클라의 본문은 못 읽는다. 카메라 플러그인에 `_CheckCustomCharacterView`가 따로 있고 `CUSTOM_CHARACTER` 자리가 남아 있어, 비행 시간·돌아오는 때·팀원 유닛은 정비와 맹약 클라의 동작을 그대로 옮긴 것이다. 공식 화면으로 확인한 것은 멈춘 자리뿐이다]
- 코드: 시즌 스위치 `shared/seasons.js` `selectMovesBattleCamera`·`noSideCamera`, `ui/gameLogic/camera.js battleSelectedTile`·`battleCamera`, `screens/game.js`(카드가 열린 유닛의 마지막 스냅숏 칸).
- 확인: `test/ui/battle-select-camera.test.js`, 카드가 닫히는 규칙은 `test/ui/card-close.test.js`(재발 방지). Windows Chrome 실제 규정 솔로 판(1920×1080, 740×360 터치): 고름·다른 유닛·닫음·다시 고름이 칸과 전투 카메라에 정확히 맞고, 맹약 판(act2 m02 솔로, 두 크기)은 기운 판에서 오퍼레이터 다섯을 차례로 눌러 모두 그 카드가 열리고 닫으면 돌아옴, 우리 화면과 공식 화면의 판이 rms 0.6 px. 맹약 보스전 솔로와 2인 연합 방어(「전경」·오른쪽 반쪽)도 위 규칙대로이고, 고른 유닛이 쓰러지면 돌아옴.

## 박사 한 명 연합 방어의 첫 카메라 (upstream #635, 2026-10-15, 관리자 결정)

- 연합 방어(联防) 판에 박사가 한 명뿐이면 처음 카메라가 그 박사의 반쪽(‹ › 반쪽 보기와 같은 `half: true`)이다. 박사가 둘이면 예전처럼 全景에서 시작하고
  ‹ LEFT / 全景 / RIGHT › 전환도 그대로. 박사 한 명일 때는 全景 층도 그 반쪽을 비춘다(`battle/observe.js layerCamera` — upstream PR #637 그대로).
  보스 판의 혼자 판(솔로 모드·최종 공세의 남는 한 명)은 예전부터 반쪽으로 시작(아래 진입 코드).
- upstream PR은 `layerCamera`만 바꿨는데, 전장에 들어갈 때(`screens/game.js` 전장 진입)는 층을 全景으로 되돌리고 카메라를 직접 정해서, 층이 이미 全景이면
  `[layer]` 효과가 돌지 않아 첫 카메라가 그대로 전체였다. 그래서 진입 때 联防 판의 카메라도 `layerCamera(field, 'ALL', side)`로 정한다.
- 근거: 관리자 결정 2026-10-15(관리자 기억, 공식 녹화 없음). 공식 클라·녹화로는 확인하지 않음 `[ASSUMED]`.
- 확인: `test/match/observe.test.js`(박사 한 명·둘, `sides` 없는 메타, 보스 판, 진입 코드 고정). [실제 판 이상 없음 2026-10-28] 박사 한 명 연합 방어 첫 카메라.

## 규칙 모드 — 클래식·캐주얼 (2026-10-15, 관리자 결정)
- 방마다 **규칙 모드**를 고른다: **클래식**(经典) = 공식 위수협약 그대로, **캐주얼**(休闲) = 이 리메이크의 편의 기능을 켠다. 공식 게임에는 이런 선택이 없다(공식에 없는 편의 기능을 한곳에서 끄고 켜기 위한 우리 기능).
- 옵션 표는 `shared/ruleset.js` `RULE_OPTIONS` 하나다. 옵션마다 공식 값과 캐주얼 값을 적고, 클래식은 **모든 옵션의 공식 값**으로 만든다(옵션을 더해도 클래식은 저절로 공식 그대로). 나중에 옵션을 하나씩 고르는 「커스텀」을 더할 수 있게 서버·클라가 모두 옵션 이름으로 읽는다(관리자 요청 2026-10-15 「확장성 있게」). 커스텀은 2026-10-18에 더했다(아래 「규칙 모드 — 커스텀」).

| 옵션 | 클래식(공식) | 캐주얼 | 어디서 | 근거 |
|---|---|---|---|---|
| `battlefieldInfo` 브리핑 전장 카드(이름·전장 수·미리보기 그림) | 「미확인 전장」 카드(규정은 보임) | 보임 | `public/js/screens/briefing.js` | 맹약: 공식 정보 화면 입력 `AutoChessStageInfoGroupViewModel.Input`에 전장 값이 없다(actId·bossId·enemyTypes·bannedBondList·trainingBondList·modeId — 공식 클라). 규정: 공식 정보 화면(`auto_chess_stage_info_state`)에 맵 미리보기가 새로 들어가 공식 화면도 늘 보여 준다 → 규정은 모든 규칙 모드에서 카드를 보인다(시즌 기능 `stagePreview` → `shared/ruleset.js seasonOfficialOptions`, 관리자 결정 2026-11-13; 툴팁의 캐주얼 줄에서도 빠짐) |
| `infoReroll` 브리핑 「다시 뽑기」 투표 | 없음(서버가 거부, 버튼 없음) | 있음 | `server/match/match/phases.js voteReroll` | 공식 브리핑에는 准备就绪뿐(이 파일 「본판 정보 다시 뽑기」) |
| `bossRoutePreview` 보스 경로 미리보기 | 없음(서버가 경로를 보내지 않음) | 있음 | `server/match/match/views.js nextEnemiesFor` | 공식에 없는 편의 기능(`render.md` 「보스 경로 미리보기」) |
| `bossHitClamp` 리더 피해 상한 완화(限伤放宽) | 없음(30만 이상 한 방은 통째로 무효) | 있음(30만 이상 한 방은 300,000으로 들어감) | `server/sim/damage.js leaderHitLimit` ← 전투 spec `flags.bossHitClamp` | 공식 限伤(`sim.md` 「캐주얼 규칙 모드의 리더 피해 상한 완화」, `docs/research/11-limits-official.md` §2); 절삭은 공식에 없음 |

- 관리자 결정(2026-10-15): 이름은 클래식 / 캐주얼, 보스 경로 미리보기도 캐주얼 쪽, 처음 기본값은 클래식이고 그 뒤로는 로비에서 마지막에 고른 값을 기억, 공개 매칭은 규칙 모드별로 나눔, 통계는 규칙 모드별로 나누고 이 기능 전의 판 기록은 캐주얼로 셈.
- 브리핑 전장 카드(관리자 결정 2026-10-15, 시안 비교 뒤): 카드를 빼면 왼쪽 열이 비어 보여서, 같은 자리에 **「미확인 전장」** 카드를 둔다 — 제목 줄은 전장 이름 대신 「미확인 전장」(전장 수 문구 없음), 그림 자리에는 줄무늬 어두운 상자와 보스 칸의 「?」와 같은 주황 「?」, 그 아래 「전투가 시작되면 공개됩니다」. 두 모드의 화면 틀이 같다. 비교한 다른 안(결장 오퍼레이터 묶음을 왼쪽 열로 옮겨 공식 순서 적 → 결장 → 핵심 → 부가를 따르기)은 결장이 많은 판에서 왼쪽만 길어지고 오른쪽 아래가 비어 고르지 않았다. 처음 요청한 「공식의 미클리어 스테이지 맵 미리보기」는 없다: 공식 스테이지 정보 패널(`StagePreviewInfoBasicPanel` `_LoadStagePreviewMap`)은 클리어 여부와 상관없이 같은 미리보기를 불러온다.
- 방(`server/lobby.js`): `room.create { ruleset? }`(없으면 클래식), 방장이 판 전에 `room.setRuleset { preset }`로 바꾼다(바꾸면 다른 박사의 준비가 풀림 — 난이도와 같음). `room.state.ruleset = { preset, options }`, 판은 `opts.ruleset`로 받아 `m.public.ruleset`에 싣는다. 다시 뽑기로 새로 시작한 판도 방의 규칙 모드를 그대로 쓴다.
- 리더 피해 상한 완화: 캐주얼이면 보스전 spec의 `flags`에 `bossHitClamp`이 붙고(`shared/ruleset.js simRuleFlags`, 공식 값과 다를 때만), 브라우저 전투와 서버 검증이 같은 spec을 읽는다. 클래식 보스전의 spec은 예전과 같아 골든이 움직이지 않는다.
- 통계(관리자 결정 2026-10-15, `public/js/ui/stats.js`·`screens/stats.js`): 기록마다 `ruleset`(그 판의 `m.public.ruleset` 프리셋)을 남기고(봉투 v2, 저장 예산 85만 자로 — 실제 크기 협동 판 1000개에서 900개 넘게 남게), 통계 페이지 왼쪽 위 「규칙」 스위치(열 때 로비의 현재 값)로 모든 탭이 그 규칙 모드의 기록만 센다. 이 기능 전의 기록(v1 또는 필드 없음)은 캐주얼(`LEGACY_RULESET`: 그때 다시 뽑기와 전장 미리보기가 있었음). 내보내기·가져오기·비우기는 여전히 모든 기록. `test/ui/stats.test.js`. Windows Chrome 확인 2026-10-15(v1 기록이 캐주얼 탭에).
- 로비(`public/js/screens/lobby.js`, `public/js/ui/ruleset.js`): 「시뮬레이션 난이도」 제목 줄 오른쪽 끝에 「규칙」 스위치(클래식 / 캐주얼, 툴팁 같음; 제목 아래 따로 한 줄을 두었더니 데스크톱 모든 크기에서 로비가 약 14px 넘쳐 스크롤이 생겨 제목 줄로 올림, 관리자 요청 2026-10-15) — 방 만들기·단독 시뮬레이션·연합 매칭 모두 이 값으로, `lobby.ruleset`에 기억(처음은 클래식). 매칭 큐와 대기 인원은 「랜덤 매칭」 절.
- 스위치 툴팁(로비·방 같음, `public/js/ui/ruleset.js rulesetTips`; 관리자 요청 2026-10-15): 프리셋마다 한 줄 「[클래식] 공식 규칙과 같음」 · 「[캐주얼] 전장 정보, 다시 뽑기, 이동형 리더 적 경로 미리보기, 리더 적 대미지 상한 완화 사용」 — 줄 안에는 콜론을 쓰지 않는다(예전 「캐주얼: 켜짐: …」은 콜론이 겹쳐 「꺼짐」이 다른 규칙처럼 읽혔다). 그 아래 옵션 표의 `note`가 있는 옵션마다 각주 한 줄 「※ 리더 적 대미지 상한 완화 — 리더 적에게 한 번에 300,000 이상 들어가는 공격은 공식 규칙에선 통째로 무효가 되지만, 완화하면 300,000으로 계산됩니다」(이 상한을 모르는 플레이어가 많아서; 수치는 `BOSS_HIT_LIMIT`). 「이동형」은 걸어 다니는 리더의 경로라는 뜻(관리자 요청 2026-10-15).
- 방 화면(`public/js/screens/room.js`): 아래 줄 난이도 밑에 「규칙」 선택(클래식 / 캐주얼, 방장만, 매칭 중 잠김; 툴팁이 프리셋마다 공식과 다른 옵션을 나열), 위 제목의 난이도 옆에 규칙 모드 표. 아래 줄 왼쪽 옵션 칸은 가장 넓은 줄 폭에 맞추고 모든 줄이 그 폭을 채운다(관리자 요청 2026-10-15): 난이도 넷이 같은 폭으로 나누고, 그 아래 줄은 「규칙」 | 「AI 팀원은 마지막에 선택」 반반(단독 방은 규칙이 한 줄 전체) — 2026-10-18부터는 규칙 스위치가 그 줄 전체이고 AI 팀원 선택은 가운데 준비 완료 수 아래(아래 「규칙 모드 — 커스텀」). 방장 아닌 박사의 「생성자가 설정」은 AI 팀원 버튼 옆 글자에서 툴팁 둘째 줄로 옮겼다(반 칸에서 버튼이 두 줄로 눌렸다).
- 확인: `test/ruleset.test.js`(표·프리셋), `test/lobby-ruleset.test.js`(방), `test/match/ruleset-match.test.js`(실제 판: `m.public.ruleset`, 캐주얼에서 999층 炎 보드의 30만 이상 타격이 300,000으로 리더와 공유 풀에 들어감), `test/match/info-reroll.test.js`(클래식은 투표 거부), `test/match/boss-path.test.js`(클래식은 경로 없음), `test/lobby-matchmaking-ruleset.test.js`(규칙 모드별 큐·방 항목·새 방의 규칙 모드·`lobby.queueCounts`). 화면: Windows Chrome 2026-10-15 — 로비 규칙 스위치·대기 인원, 방 아래 줄 선택·제목 표시·툴팁, 클래식 / 캐주얼 솔로 브리핑(「미확인 전장」·다시 뽑기 없음 / 전장 그림·다시 뽑기), 통계 규칙 탭, 1600×900과 휴대폰 가로 844×390(가로 넘침 없음).

## 규칙 모드 — 커스텀 (2026-10-18, 관리자 결정)
- 규칙 스위치의 세 번째 **커스텀**(自定义): 방장이 항목마다 정한다. 혼자 들어가는 공개 매칭에서는 쓸 수 없다 — 서버가 `room.queue`의 커스텀을 `BAD_MSG`로 거부한다(`shared/ruleset.js QUEUE_PRESETS` = 클래식·캐주얼). 단독 시뮬레이션과 코드로 만드는 대기실에서만 고른다. 커스텀 방의 빈자리 매칭(`room.queueRoom`, 관리자 결정 2026-11-07)은 2026-11-20에 빈자리 매칭과 같이 없어졌고, 커스텀 공개방에 빠른 매칭 박사만 들어가는 것으로 이어진다(「랜덤 매칭」 절의 「공개방」). 공식 게임에는 없다.
- 설정(`shared/ruleset.js CUSTOM_OFFICIAL`, 기본은 모두 공식 값; `sanitizeCustom`이 숫자를 범위에 맞추고 모르는 값·키를 버리며 id 목록을 정렬): **맹약** — 무작위 금지 수(시즌 공식 범위: 맹약 핵심 0–3·보조 0–4, 규정 0–5·0–5 — `customBanLimits`; 비우면 난이도 값), 999중첩 상한 해제, 맹약별 무작위 / 금지 / 허용(금지는 공식 결석 방식: 그 맹약만 가진 오퍼레이터만 상점·선발에서 빠지고, 다른 맹약을 같이 가진 오퍼레이터로는 여전히 발동 — `server/match/pool.js drawDisabledBonds`와 같음). **오퍼레이터**(관리자 결정 2026-12-18, 아래 「「오퍼레이터」 탭」) — 오퍼레이터별 기본 / 금지 / 허용(`ops.pick`). **라운드**(「回合」 탭 — 관리자 결정 2026-12-04·2026-12-07: 일반 적의 체력·공격력·방어력·마법 저항·이동 속도 % 행과 라운드별 단계 배율(`stepHp`·`stepAtk`)·「빠른 설정」(공식 / 완만 / 가파름 / 평탄)·옛 `curve`는 없앴고, 공식 적 강화 효과(`effectType` `ENEMY`의 `aceffect_enemy_*`)를 라운드에 직접 붙이게 했다. 배율과 효과 중 하나를 고르는 전환은 두지 않는다. 일반 적의 방어력·마법 저항을 커스텀에서 바꿀 수 없게 되는 것은 알고 정했다) — 라운드 수 6–20(`flow.rounds`; 「진행」 탭에서 옮김), **바탕 순서**(`enemies.base`: `null` = 방 난이도 자신의 공식 순서, 표준·험지·극한·초월 = 방과 같은 종류(연합 / 단독)의 그 난이도 공식 순서, 「비우기」 `'none'` = 효과도 결정 라운드도 없음), **바꾼 라운드**(`enemies.rounds`: 판의 라운드 번호 1–21 — 히든 코어는 마지막 + 1 — 에 바꾼 칸만 저장; 기본값과 같은 값은 저장하지 않아 공식 순서가 업데이트로 바뀌면 손대지 않은 칸은 따라간다) — 결정 라운드(机变) `sp`(없음 · 무작위 · 현상 수배 · 물자 보급 · 비밀 상점 · 전략 전술), 무작위의 가중치 `w`(네 종류 각 0–100 정수), 적 강화 효과 `fx`(효과 하나 또는 없음). 값의 뜻과 판의 읽기는 아래 「적 강화 효과」·「결정 라운드」. 옛 설정(저장 프리셋·규칙 코드)이 든 일반 적 %·단계 배율·`curve`는 읽을 때 버리고 공식 순서로 읽는다(`sanitizeCustom`; `CUSTOM_VERSION` 3 — 2에 `ops.pick`이 더해짐; 규칙 코드 상한 `CUSTOM_MAX_JSON` 16384자라 모든 라운드와 시즌의 모든 오퍼레이터를 바꿔도 들어간다). **적 유형**(관리자 결정 2026-11-15, 시안 B = 자기 탭, 유형 수 + 유형별 3단) — 판마다 뽑는 특훈 적 유형 수 0–5(공식 3, `specialEnemyNum`; 유형 하나가 15라운드 칸 중 3칸이라 5가 끝, 남는 칸은 「특이」), 시즌의 추첨 대상 유형(`factions.json` `involveRandom`: 맹약 6, 규정 8)마다 무작위 / 금지(뽑히지 않음) / 고정(매 판 뽑힘); 다른 공개 시즌에만 있는 유형(맹약 방에서 규정의 치명 `CRITIC`·소생 `REBORN`; 관리자 요청 2026-11-15)은 아래 따로 빠짐(기본) / 무작위(`allow`, 추첨에 넣음) / 고정. **리더 적** — 맨 위 절에 최종 공세·히든 코어의 리더 적과 소환물의 체력(공유 풀에 곱함)·공격력·방어력·마법 저항 % 넷(각 10–1000 %, 마법 저항은 곱해도 100을 넘지 않음; 일반 적에는 곱하지 않음, 「라운드」 탭에서 옮김), 그 아래 최종 공세 리더 7·히든 코어 리더 3 금지(묶음마다 1명은 남김, 나머지는 공식 가중치), 대미지 상한 무효(공식) / 상한으로 계산 / 제한 없음, 값 100,000–5,000,000(제목에 「限伤」 한자는 쓰지 않음). **전장** — 전장 정보 미리 보기, 브리핑 「다시 뽑기」, 「상반기 전장 포함」(`stages.firstHalf`, 기본 끔: `CUSTOM_FIRST_HALF_STAGES` = 战场#06 沙尘暴/土石结构를 전장 #01과 같은 가중치로 풀에 넣음 — 공식 act1 표에서 #01–#04·#06이 같은 60 [ASSUMED·자료 없음: 두 시즌을 섞어 뽑은 적은 없음]; 끄면 그 전장 금지도 지움; 기믹은 `sim.md` 「战场#06(上半) 沙尘暴 · 土石结构」), 전장 풀 금지(1곳은 남김; 상반기 #05·#07은 기믹을 구현하기 전이라 목록에 없음, #06은 스위치를 켤 때만), 다른 시즌 전장 추가(`stages.extra`, 관리자 요청 2026-11-15: 눌러 넣고 뺌, 기본은 없음 — 같은 전장은 목록에 없음, 아래; 규정 방에는 맹약 하반기 #05 오리지늄 기류·#07 배기 격자·#08 밀물 제어와 상반기 #06, 맹약 방에는 규정 m05·m09–m12). **진행** — 휴식 기간 공식 / ×1.5 / ×2 / 고정 초(연합만: 단독은 공식대로 시간 제한 없음), 목표 HP 라운드당 감소 상한 해제·모든 라운드 공유(연합만), 이동형 리더 경로 미리 보기, 상점 풀(`pool`, 아래 「판 흐름」) — 오퍼레이터 풀·장비 재고 각 10–1000%.
- **판이 읽는 것**: 모든 설정. 캐주얼 편의 기능 넷(전장 정보 미리 보기 → `battlefieldInfo`, 다시 뽑기 → `infoReroll`, 이동형 리더 경로 → `bossRoutePreview`, 대미지 상한 「상한으로 계산」 → `bossHitClamp`, `optionsOfCustom`), 판 흐름 설정(아래 「판 흐름」), 전투 설정(아래 「전투」). 설정 창의 「다음 업데이트에서 적용」 표는 전투 설정까지 들어가면서 없앴다.
- 판 흐름(`server/match/gamedata.js`: `Match`가 커스텀 설정을 `GameData`에 넘기고 접근자가 적용; 설정이 없으면 모든 접근자가 공식 값이라 클래식·캐주얼 판은 그대로):
  - 맹약(`server/match/pool.js drawDisabledBonds`): 「금지」 맹약은 매 판 결석 목록에 들어가고(공식 결석 방식), 「허용」 맹약은 뽑히지 않으며, 무작위 금지 수(`gd.bans`, 비우면 난이도 값)는 「무작위」로 둔 맹약에서만 뽑는다 — 금지 맹약은 그 수에 더해진다. 공식과 같은 목록을 같은 rng로 섞고 앞에서부터 조건에 맞는 것을 고르므로 rng 흐름이 공식과 같다. 결석 맹약이 늘어 상점이 마르는 것을 막는 최소 조건은 없다(공식 추첨과 같음). AI와 전략 선택은 공식처럼 모드의 꺼진 맹약만 본다(결석 맹약은 꺼지지 않으므로).
  - 특훈 적 유형(`server/match/waves.js setupMatchWaves` → `shared/ruleset.js customEnemyTypes`): 고정 유형을 먼저 넣고, 무작위로 둔 유형을 판의 추첨 rng로 섞어 유형 수까지 채운다. 고정이 유형 수보다 많으면 유형 수가 그만큼 늘고(최대 5), 금지 뒤 남은 유형이 모자라면 적게 뽑아 남는 라운드 칸이 「특이」가 된다(공식 일정 `makeTypeSchedule`이 채움). 유형 설정이 없으면(유형 수 공식·고를 것 없음) 공식 추첨을 그대로 타서 rng 흐름도 같다 — 클래식·캐주얼과 다른 커스텀 판 golden이 움직이지 않는다. 브리핑의 유형 셋 자리는 뽑힌 수만큼 보인다 [화면 미확인: 0개·5개 브리핑].
  - 다른 시즌 전장·특훈 적 유형(관리자 요청 2026-11-15, 시안 「각 탭 아래 별도 칸」; `shared/seasonBorrow.js`): 설정이 다른 시즌 것을 고르면(`customBorrowIds`) `Match`가 판 데이터를 그 시즌 데이터와 섞은 것으로 바꾼다(`server/match/borrow.js borrowedData`; 이펙트 레지스트리는 원래 시즌 것). 빌려 오는 것은 이 시즌에 없는 id만(`borrowPlan`) — 전장 기록(장치·지형·룬이 기록 안에 있음, `borrowed: <시즌>`), 유형과 그 `factions.json` 항목, 그리고 이 시즌에 없는 적 기록 전부(그 유형의 적과 소환물); 두 시즌에 다 있는 적은 이 시즌 기록을 쓴다 [ASSUMED·자료 없음: 공식 게임은 두 시즌을 섞은 적이 없음]. 웨이브 템플릿·경로는 두 시즌이 같은 판 모양이라 라운드 것을 그대로 쓴다. 빌린 전장은 모드 자기 전장 중 가장 큰 가중치(두 시즌 모두 50)로 풀에 들고 [ASSUMED·자료 없음: 위와 같음], 이 시즌 전장과 같은 전장은 빌리지 않는다(`sameField`, 관리자 확인 2026-11-15: 규정 m01–m04·m06 = 맹약 #01–#04·하반기 #06 늪지대 제어 — 크기·적 경로·배치 칸·지형 수치·룬·전역 버프·옵션·대기석과 경계 줄(`a`/`A`/`X`/`#`/`I`만인 줄)을 뺀 모든 타일과 그 뜻·장치가 같다. 장치에서 빼는 것: 쉐라그 한풍(자리와 관계없이 구역 전체), 늪지대 제어 장치(숫자만; 늪은 `m` 타일), 숨은 「쌍꺼풀」 포탑(켜는 「기계 지원」 `aceffect_band_43`을 두 시즌의 어떤 전략·기변 카드·주둔·장비도 주지 않음 — 시험이 확인). 다른 것은 3D 배경 장면·대기석 배치·한풍 장치 자리뿐이라 해 보면 같은 맵; 규정 m05는 맹약 하반기 #05에 구역마다 울타리 칸이 2칸 더 있어 다른 전장). 빌린 유형은 공식 추첨 목록(`involveRandom`)에서 빠져 설정이 고른 것만 `customEnemyTypes(…, borrowed)`로 들어간다 — 고르지 않으면 데이터에 있어도 추첨이 클래식과 같다. 브라우저는 같은 병합을 데이터 저장소에서 한다: `main.js`가 방 규칙을 따라 `data.setBorrow`를 부르면 다른 시즌 저장소(`seasonStore`, 같은 언어)의 파일을 받아 `get`·`lookup`·`list`가 빌린 기록까지 읽고, 전투 로더(`battle/runner.js loadBrowserSim`)는 `borrowRaw`로 서버와 같은 기록으로 시뮬레이션한다(빌림이 바뀌면 시뮬레이터를 다시 읽음). 방 밖 요약·설정 창의 이름은 `data.lendable`이 다른 시즌에서 찾는다.
    `stages.extra`에 이 시즌 자기 전장이 들어 있으면 넣지 않는다(2026-11-19, 관리자 요청): 자기 전장은 모드의 전장 풀과 「상반기 전장 포함」으로만 들어오고, 「상반기 전장 포함」도 이 시즌 데이터에 그 전장이 있을 때만 넣는다. 전에는 다른 시즌에서 만든 설정(그 시즌에서 빌린 이 시즌 전장)이 자기 무게로 들어가, 전장이 #01 하나뿐인 쉬움에서 다른 난이도 전장이 뽑혔다(규정 쉬움 + `act3autochess_m09`: 200판 중 101판). 서버 추첨(`waves.js`)·설정 창 전장 탭·브리핑 전장 수(`matchIntel.js`)가 모두 `customStagePool(ids, custom, ownStage)`를 거치고, `ownStage`(이 시즌 자기 기록인가; 빌린 기록은 아님)가 없으면 이 함수가 멈춘다. 재발 방지: 원인 제거 — `customStagePool`이 자기 전장을 `extra`에서 받지 않음; `test/match/custom-borrow.test.js` 「settings made in another season」.
  - 리더 적·전장(`gd.bossWeights`, `server/match/waves.js setupMatchWaves`, `shared/ruleset.js keepUnbanned`): 금지한 것을 가중치 목록에서 빼고 한 번 뽑는다(뽑는 횟수가 같아 그 뒤 추첨이 그대로). 묶음(최종 공세 리더 · 히든 코어 리더 · 전장 풀)마다 모두 금지된 코드라면 금지를 무시하고 공식 목록.
  - 다른 시즌 리더 적(관리자 요청 2026-11-25, 시안 없이 「적 유형」 탭의 「다른 시즌의 …」 절과 같은 꼴; `bosses.extra`, `shared/seasonBorrow.js`): 「리더 적」 탭 아래 다른 시즌마다 「다른 시즌 리더 적 · <시즌>」 절에 이 시즌에 없는 리더 적(`lendableBoss`: 그 시즌 `bosses.json` `weight` > 0, 같은 id는 이 시즌 것)을 최종 공세·히든 코어로 나눠 보이고, 누르면 그 묶음 추첨에 넣는다(지금: 맹약 ← 규정 「가상적: 기계」 boss_11·「가상적: 고치」 boss_12·「가상적: 지느러미」 boss_13·「쥐서우」 boss_17과 히든 코어의 같은 이름 셋 boss_14–16, 규정 ← 맹약 「루시안, '블러드 다이아몬드'」 boss_5). 빌려 오는 것은 그 시즌 리더 기록(`borrowed: <시즌>`), 그 리더의 웨이브 템플릿(`waves.json`의 `bossId` — 보스 필드의 경로·장치·호위), 이 시즌에 없는 적 기록 전부(본체·부속·소환물); 키트는 적 키로 찾는 한 표(`server/sim/content/bosses.js BOSS_KITS`)라 그대로 돈다. 판(`server/match/gamedata.js`): 빌린 리더는 그 묶음의 자기 리더 뒤에 그 묶음 자기 가중치의 평균으로 들고(`bossWeights`, 반올림 없이 — 가중 추첨 `weightedPick`이 소수를 받음; 맹약 하반기 연합 어려움 최종 공세 43/7 ≈ 6.1·히든 코어 130/3 ≈ 43.3, 규정은 모두 10이라 10; 묶음이 없는 난이도 — 히든 코어 없는 쉬움·규정 등급 1–4·고속 — 에서는 안 듦, 창에는 「이 난이도에 없음」) [ASSUMED·자료 없음: 공식 게임은 두 시즌을 섞은 적이 없음, 평균은 관리자 결정 2026-11-26 — 빌린 전장의 최댓값 규칙과 다름], 라운드 config의 `bossTemplates`에 그 시즌 템플릿이 붙는다(`roundCfg`·`borrowedTemplate`: 이 모드의 것, 없으면 그 기록의 첫 템플릿 — 단독 `_s`/짝은 `buildBossWave`가 고름). 공유 체력 풀은 그 시즌 값 × 인원 몫 × 리더 적 체력 %(`bossBloodPoint`: 이 모드 값 → 난이도 값 → 그 시즌의 같은 난이도 연합 모드 `mode_multi_<난이도>` 값 — 맹약 단독 보통·어려움·극한에서 규정 리더가 쓰는 값; 규정 등급에서 맹약 리더는 그 등급 난이도의 `bloodPoint`) [ASSUMED·자료 없음: 위와 같음], 리더 배율(`leaderScale`)·대미지 상한은 자기 리더와 같다. 빌린 리더는 금지 목록에 넣지 않고(넣고 빼기가 곧 켜고 끄기), 「한 묶음에 최소 1명」은 빌린 리더까지 센다. 다른 시즌에서 만든 설정은 `fitCustomToSeason`이 이 시즌에 빌려 줄 수 있는 리더만 남긴다. 브라우저(`public/js/data.js setBorrow`·`lendable('bosses', id)`)가 같은 기록·템플릿·적을 섞어 브라우저 전투도 같은 필드를 돈다. 요약: 「추가한 다른 시즌 최종 공세 리더 적 「…」」·「추가한 다른 시즌 히든 코어 리더 적 「…」」, 차이 `bosses.extra.<id>`. 확인: `test/match/custom-borrow-bosses.test.js`(설정·차이·빌림 계획, 가중치·라운드 템플릿·풀 HP 대체값, 실제 판 경로로 맹약 연합 「가상적: 기계」 최종 공세·히든 코어 — 두 짝 필드의 템플릿·풀 HP × 150 %·리더 공격 배율·필드에 선 리더의 체력이 그 풀 — 와 규정 등급 7 단독의 루시안, `fitCustomToSeason`, 요약, 브라우저 데이터). 공개 방 목록·매칭 확인 창의 요약(`ui/matchQueue.js customFound`)도 빌린 리더를 방 시즌 저장소 다음 `data.lendable('bosses', id)`로 이어 찾아 이름으로 보인다(`test/ui/room-cards.test.js`). 재발 방지: `test/ui/room-cards.test.js`.
  - 라운드 수(`customRoundPlan` → `gd.plan`, `gd.srcRound(r)`): 라운드마다 원래 라운드(`src`)를 정하고(모드는 `customPlanMode`가 만든 것 — 바탕 순서의 결정 라운드를 가진 방 모드), 라운드 키 표는 모두 그 라운드로 읽는다 — config `rounds[r]`(웨이브 템플릿·전투 제한 시간·휴식 기간·리더 레벨 시간), 수입, 결정 라운드의 기변 일정(`choices.js generateDraft`, 커스텀 판은 `gd.customSp`를 먼저 읽음 — 아래 「결정 라운드」), 15칸 적 일정의 그 라운드 뽑기(`waves.js roundPick`, 상·하반기 적 풀 포함), 적 배율(`gd.baseEnemyScale`: 라운드나 효과가 공식과 다른 판은 계획에 효과를 쌓은 `gd.enemyRows` — 추가 라운드·뒤로 밀린 최종 공세·히든 코어는 계획대로 오른 값, 아래 「적 강화 효과」). `gd.lastRound`·`bossRound`(= 라운드 수)·`hiddenRound`(+1)·`spRounds()`(`gd.customSp`의 라운드: 바탕 순서의 결정 라운드와 손으로 정한 것)가 바뀐다. 전략·주둔 효과의 「n라운드에」·「n라운드마다」는 실제 라운드 번호로 읽는다 [ASSUMED·자료 없음: 공식에 라운드 수를 바꾸는 규칙이 없음]. `m.public.srcRound`(계획이 있을 때)로 클라의 타이머 게이지가 원래 라운드의 config를 읽고, 최종 공세 라운드 표시(브리핑·적 정보·리더 예고)는 `m.public.bossRound`를 따른다.
  - 휴식 기간(`gd.prepTime`, `customPrepSeconds`): 연합에서 공식 초 × 1.5 / × 2(반올림) 또는 고정 초; 단독 시뮬레이션과 사람이 한 명뿐인 방은 공식대로 시간 제한 없음. `m.public.prepSeconds`가 게이지 길이.
  - 목표 HP 감소 상한 해제(`gd.lpCapPerRound` = Infinity, 연합만): 정산(`settle.js`)·진행 중 −n 표시(`views.js pendingLp`)·연합 방어가 상한 없이 센다. 클라는 `public/js/ui/hud.js matchLpCap`으로 같은 값을 쓰고, 툴팁에서 「라운드당 최대 n」을 뺀다.
  - 상점 풀(관리자 결정 2026-10-20: 오퍼레이터·장비를 하나씩 고르지 않고 풀 크기만 늘리거나 줄임; `gd.poolCopies`·`gd.itemPoolCopies`, `shared/ruleset.js customPoolCount`): 그 판 인원의 공식 수량 — 오퍼레이터는 단독 표(티어별 12/14/18/16/8/5와 오퍼레이터별 예외) × 연합 2 · 8인 연합 4, 장비 재고는 티어별 4/6/7/8/7/3과 예외 × 8인 연합 2 — 에 오퍼레이터 풀 % · 장비 재고 %를 곱해 반올림하고, 공식 수량이 1 이상이면 1 아래로 내려가지 않는다. 같은 설정이 단독·4인·8인에 그대로 맞는다(배율은 인원이 정하고 %는 그 위에). 선발 오퍼레이터의 개인 재고도 오퍼레이터 풀 %를 따른다(`player/diy.js`가 `gd.poolCopies`를 읽음 — 공용 풀과 같은 비율이라 상점에서 선발 오퍼레이터가 나오는 몫이 그대로). 상점 장비가 아닌 효과 전용 장비는 계속 재고 없음. 풀에 드는 오퍼레이터(맹약 결석 규칙)와 추첨 순서는 그대로라 rng 흐름이 공식과 같다. 풀이 작으면 공식처럼 이미 보인 카드·보상·합성이 재고를 넘겨 가져간다(`pool.js` `overdraw`). 설정 창은 「진행」 탭의 「상점 풀」 묶음: 두 %와, 그 방(로비에서는 고른 모드·인원, 방의 「모의 프로토콜 선택」에서는 방장이 바꾸고 있는 인원) 기준 티어별 공식 · 커스텀 수량 표 [화면 미확인]. 8석 방의 표는 지금 앉은 인원으로 셈한다(관리자 요청 2026-12-09 — 판의 배율이 시작 인원을 따르므로: 5명 미만이면 시작 최소 인원 5명, 창이 열린 동안 들고 나는 것도 따라감; 로비·공개 방 목록에서는 8명). 배율은 판과 같은 함수(`shared/ruleset.js poolMultipliers`, `gd.poolCopies`·`gd.itemPoolCopies`가 읽음)라 손으로 맞추는 표가 없다.
  - 목표 HP 공유(`gd.lpShared`, 연합만): 전략을 모두 고른 뒤(`phases.js enterBattleCheck`) 최종 공세와 같은 방식으로 살아 있는 박사의 목표 HP를 하나로 합친다(`m.teamLp`, 각자의 시작 값은 `lpStart`). 정산은 각자의 감소량(상한·연합 방어 규칙 그대로)을 모두 연합 목표 HP에서 빼고, 각자의 `lp`는 그 몫으로 다시 쓴다(`_syncTeamLp`, 최종 공세와 같음 — AI가 읽는 자기 목표 HP는 연합 값 × 자기 몫, 시작 값이 같으면 ÷ 인원). 혼자 탈락하지 않고, 0이 되면 모두 그 라운드에 탈락한다. 중도 퇴장은 `연합 목표 HP × 그 사람 시작 값 ÷ (아직 남은 사람들의 시작 값 합)`(반올림)을 빼고 — 다른 사람이 남아 있으면 1은 남긴다 [ASSUMED] — 공식 최종 공세는 퇴장해도 풀을 그대로 둔다. 최종 공세는 그 몫들을 다시 합친다(합 = 연합 값). 화면: 위 목표 HP 탑이 연합 값(팀 색)과 자기 전투의 −n, 팀 목록의 줄마다 그 사람의 몫과 −n.
  - 전략 중복 선택 허용(`flow.bandDup`, 「진행」 탭의 「전략」 절, 연합 방에서만 그려진다 — 단독에서는 절 자체가 없고 절 머리에 「연합만」 글자도 없다(관리자 요청 2026-11-25), `Match.bandDup`, 관리자 결정 2026-11-25): 공식 전략 선택은 팀원이 고른 전략을 「팀원 선택 완료」(队友已选)로 막지만, 이 설정이 켜지면 `phases.js bandTaken`이 언제나 「안 잡힘」이라 직접 고르기·시간 초과(하이라이트한 전략, 없으면 팀원이 들고 있어도 공식 기본값 「와파린」 `band_bldsk`)·나간 자리·AI 선택 모두 같은 전략을 받는다. 화면(`screens/bandDraft.js`)은 팀원 아바타만 남기고 잠금을 푼다. 팀 전체에 한 번만 적용되는 전략 — 터치 「외근 의료」(`band_amedic`, 누군가 들고 있으면 모든 필드에 맵 캐릭터 하나), 「덕로드」(`duckGlobal`, 팀 한 번 교체) — 은 「누군가 들고 있으면」으로 판정하므로 여럿이 들어도 겹쳐 적용되지 않는다; 규정의 「지휘 교체」 후보에서 그런 전략을 빼는 규칙(`bandSkill.js isTeamUnique`)도 그대로. AI는 원래대로 팀원 전략의 맹약과 겹치지 않는 쪽을 무겁게 고르므로 저절로 겹치는 일은 드물다. 확인: `test/match/custom-band-dup.test.js`(설정·차이·요약, 실제 판 경로의 같은 전략 두 번·시간 초과 기본값, 꺼짐이면 거절, AI 자리 4판, 단독은 무시).
- 전투(`server/match/gamedata.js`·`shared/ruleset.js simRuleFlags`; 설정이 공식 값이면 배율 객체와 전투 spec이 클래식과 같아 골든이 움직이지 않는다):
  - 적 강화 효과(`gd.enemyScale(r)` = `gd.baseEnemyScale(r)`; 일반 적에 곱하는 설정은 없다 — 관리자 결정 2026-12-04): 모든 설정이 공식 값이면(바탕 순서가 방 난이도, 바꾼 라운드·라운드 수 없음) 모드의 `config.json` `enemyScale` 줄을 그대로 읽어 클래식과 같다(golden 불변). 아니면 `gd.enemyRows`(`shared/ruleset.js customEnemyRows` — 판과 설정 창이 같은 함수)가 계획의 라운드마다 효과를 ×1에서 쌓는다. 라운드가 더하는 효과 = **바탕 순서**(`customBaseMode`: 방 난이도와 같으면 방 모드, 아니면 config 순서로 방과 같은 종류의 그 난이도 첫 모드 — 시즌에 없으면 방 모드, 「비우기」는 효과 없음)의 `enemyEffects`(생성 자료, `sim.md` 「라운드별 효과 ID」)를 그 라운드의 계획 `fx` 라운드들에 대해 모은 것, 또는 **바꾼 라운드**의 `fx`(그 효과 하나, `''` = 없음 — 한 라운드에 효과 0~1개, 약화 효과도 고를 수 있음; 다른 공개 시즌에만 있는 효과도 고를 수 있음 — 아래 「다른 시즌 적 강화 효과」; 어느 시즌에도 없는 `ENEMY` 효과 id는 판이 무시하고 `fitCustomToSeason`도 버림). 효과를 접는 함수는 하나(`enemyEffectStep`, `tools/build-data.mjs`와 같은 것): `enemy_attribute_mul`의 `atk`·`max_hp`는 곱하고, `env_gbuff_new`의 이동 속도 증가(`move_speed`)는 1에 더하고(`sim.md` 「이동 속도의 칸」), `enemy_attribute_add`의 `attack_speed`는 `aspdAdd`로 더하고, 체력 효과 중 `enemy_exclude` 목록이 그 시즌 보급라인 II(`aceffect_enemy_2_2`)의 목록을 모두 담은 것은 체력 몫 `supplyHpMul`에도 곱한다(`enemySupplyBuff` — 器物 횟수형 적은 그 몫을 받지 않음, `archetypes.js times`; 한 시즌 안에서는 보급라인 II와 같은 목록뿐이고, 규정 보급라인의 목록은 맹약의 15개에 규정 기물 6개를 더 담아 맹약 판에 빌려 와도 보급라인 몫). 첫 바꾼 라운드나 추가 라운드 전까지는 바탕 모드의 `enemyScale` 줄을 그대로 쓴다(그 줄은 접은 값을 반올림한 것이라 손대지 않은 판은 마지막 자리까지 공식과 같다). 효과 하나로 풀리지 않는 라운드(맹약 다인 초월 6·7·13·14, 규정 1인 등급 9~14의 13·14)는 자료가 그 라운드의 몫(`{atk,hp,speed,supplyHp,aspdAdd}` — 앞 라운드에 곱함)을 싣고, 설정 창은 그 라운드의 효과 칸을 「공식 값」 카드로 보인다(잠그지 않음; 방장이 효과를 고르면 그 몫만 그 효과로 바뀜 — 관리자 결정 2026-12-04 5). 맹약 초월의 몫은 PRTS 「卫戍协议：盟约 下半」의 이용자 제공 표에서 푼 값이고 공식 화면 실측은 없다. 규정 1인 등급 방은 바탕 순서에 순서 근거가 없어(`enemyEffectsAssumed`) 설정 창이 [추정·자료 없음]을 적어 보인다(결정 6). 방어력·마법 저항은 일반 적에게 바뀌지 않는다. 일반 전투·현상금 적·연합 방어로 넘어간 적·최종 공세의 부속·호위가 모두 이 배율이다. AI 판단(`bot.js`)도 같은 값을 읽는다. 재발 방지: `test/ruleset.test.js` 「customEnemyRows」(손대지 않은 계획 = `config.json` 줄, 추가 라운드), `test/match/custom-battle.test.js`(모든 공식 값이면 클래식과 같음; 바꾼 라운드·바탕 순서·시즌에 없는 효과; 실제 판 경로의 스폰 능력치).
  - 다른 시즌 적 강화 효과(관리자 요청 2026-12-12, 시안 없이 효과 고르기 창에 더함; `shared/seasonBorrow.js`): 바꾼 라운드의 `fx`는 다른 공개 시즌에만 있는 `ENEMY` 효과여도 된다(`lendableEffect`; 지금: 맹약 방 ← 규정의 49개 — 맹약에 없는 공략 전술 46개와 보급라인 VI~VIII). 설정은 라운드의 `fx` 그대로이고 따로 켜는 칸이 없다(`customBorrowIds`의 `effects`가 라운드들의 효과 id를 모으고, `borrowPlan`이 이 시즌에 없는 것만 빌림). 빌려 오는 것은 그 시즌 `effects.json` 기록(`borrowed: <시즌>`, 그 시즌의 수치)이고, 두 시즌에 같은 id가 있으면 이 시즌 기록을 쓴다(공략 전술·보급라인 II·강행군 등 여섯은 규정 값이 다르지만 맹약 방은 맹약 값) [ASSUMED·자료 없음: 공식 게임은 두 시즌의 효과를 섞은 적이 없음]. 판은 빌린 기록을 이 시즌 효과와 같은 접기(`customEnemyRows`)로 쌓아 공격 속도 가산(`aspdAdd`)·보급라인 몫도 그대로 든다. 효과 고르기 창은 이 시즌 효과 뒤에 다른 시즌 효과를 넣어 한 목록으로 보이고(`customRules.js editorEffects` — 걸러 보기·묶음은 위 「라운드」 탭 ③, 빌린 효과는 「공식 순서에 쓰이는 효과」에 들지 않음), 카드에 시즌 꼬리표(「규정」)를 단다. 다른 시즌에서 만든 설정은 `fitCustomToSeason`이 빌려 줄 수 있는 효과를 남긴다. 브라우저(`public/js/data.js setBorrow`·`lendable('effects', id)`)가 같은 기록을 섞어 방 요약·매칭 확인 창(`ui/matchQueue.js customFound`)이 빌린 효과의 이름과 값을 보인다. 재발 방지: `test/match/custom-borrow-effects.test.js`(설정·빌림 계획, `GameData` 배율과 보급라인 몫, 실제 판 경로의 스폰 능력치, `fitCustomToSeason`, 브라우저 데이터).
  - 결정 라운드(机变; `gd.customSp` = `shared/ruleset.js customSpRound`, 기본값 `customSpDefault`, 계획의 모드 `customPlanMode` — 관리자 결정 2026-12-07 2·3·4·6·7): 바탕 순서가 결정 라운드와 효과를 함께 정한다. 계획의 결정 라운드는 바탕 모드(`customBaseModeId`)의 `spRounds`이고 라운드 수를 줄여도 남는다. 한 라운드의 종류는 손댄 `sp`가 없으면 그 모드 일정(`choices.json` `schedule`)의 것 — 한 종류 또는 여러 종류를 섞는 라운드면 「무작위」 — 이고, 「비우기」는 결정 라운드가 없다. 최종 공세·히든 코어·추가 라운드·계획 밖의 라운드는 기본이 없고(최종 공세·히든 코어는 못 고름), 일정에 항목이 없는 공식 결정 라운드는 물자 보급(`supply`)으로 뽑는다(`choices.js scheduleFor`). 바꾼 라운드의 `sp`는 없음 · 무작위 · 현상 수배(`bounty`) · 물자 보급(`supply`) · 비밀 상점(`shop`) · 전략 전술(`tactic`)이고 단독 시뮬레이션도 연다(카드 3장). 손으로 만든 결정 라운드는 「판의 라운드 번호」 키라 라운드를 줄여도 그 자리(마지막 앞)가 남는다(줄이기는 원래 라운드를 빼지 자리를 빼지 않음 — 결정 4). **무작위의 가중치**(`w`, 결정 3·7): 손댄 값이 없으면 그 라운드가 섞는 라운드일 때 자기 가중치, 아니면 바탕 모드 일정에서 가장 가까운 섞는 라운드(같으면 앞 라운드)의 것, 없으면 네 종류 25씩(맹약 단독 표준·험지, 규정 단독 등급 5–8); 0은 허용(공식 11라운드의 물자 보급 0)하되 0이 아닌 종류가 둘 아래이면 `sanitizeCustom`이 가중치를 지운다(`CUSTOM_SP_MIN_FAMILIES`: 한 종류만 남은 「무작위」는 그 종류로 고정한 것과 같음). 손대지 않은 공식 섞는 라운드는 자료의 목록을 그대로 뽑아 난수 흐름이 공식과 같다. **카드 구성**(`cards[종류]`): 그 종류가 공식으로 나오는 가장 가까운 라운드(바탕 모드 일정, 없으면 같은 종류 방의 다른 모드에서 가장 가까운 것 — 거리가 같으면 config 순서)의 구성을 쓴다 — 극한 6라운드의 비밀 상점은 11라운드 공식 비밀 상점(6칸), 극한의 물자 보급은 표준 3라운드(I–IV 등급). 판: `choices.js generateDraft`가 종류 목록과 카드 구성 라운드(`draftRound`; `shopDraft`·`tacticDraft`의 11라운드 판정도 그 번호)를 읽는다. 편집 창은 물자 보급이나 비밀 상점을 고른 라운드의 설명 줄(무작위면 가중치 편집 아래)에 두 종류가 그 라운드에서 내는 장비를 나란히 적는다 — 공식 카드 문구가 둘 다 「无需消耗资金，获得装备补给。」라 차이가 안 보여서(관리자 요청 2026-12-07). 같은 카드 구성 라운드(`customSpCards`)에서 물자 보급은 `supplyTiers`, 비밀 상점은 `shopDraft` 칸(한 등급만 든 칸 = 「위주」, 섞인 칸 = 「나머지」, 맹약코인 포함)이고 `shopDraft` 라운드가 아니면 I–VI. [ASSUMED·자료 없음: 바탕이 방 난이도와 다를 때 공식 일정에 없는 라운드의 가중치는 결정 3의 「그 방의 난이도」 대신 바탕 모드 일정에서 찾음(바탕 = 방이면 같고 「비우기」이면 방) — 결정 3이 이 경우를 따로 정하지 않았다.] 재발 방지: `test/match/custom-sp.test.js`(손대지 않은 판의 기변이 두 시즌 모든 모드에서 공식과 같음; 기본 종류·가중치; 손으로 바꾼 라운드·카드 구성; 바탕 순서·「비우기」·줄인 라운드; 실제 판 경로의 연합 6장·단독 3장).
  - 리더 적(`gd.leaderScale(r)` = 그 라운드의 적 배율(효과) × 리더 적 %; 일반 적에는 곱하는 %가 없음): 리더 본체는 공격·방어·마법 저항(`waves.js leaderMods`; 체력은 공식대로 라운드 배율을 받지 않고 공유 풀), 이동 속도는 라운드 값 그대로. 공유 풀은 `bloodPoint × 인원 몫 × 리더 체력 %`(`gd.bossHpMul`, `finalAssault.bossPoolHp`). 리더의 전투 중 소환물은 보스전 spec의 `flags.enemyScale`(이제 `gd.leaderScale`)로 체력·공격·방어·마법 저항을 받는다(`server/sim/content/bosses.js summonMods`) — 공식에서 소환물이 라운드 배율을 받는 것과 같은 자리에 리더 적 %를 얹은 것 [ASSUMED·자료 없음: 설정 묶음은 관리자 결정, 소환물의 묶음은 그 결정의 「리더 적과 그 소환물」].
  - 대미지 상한(`server/sim/damage.js leaderHitLimit`, `shared/constants.js bossHitLimitOf`): 커스텀 값이 300,000과 다르면 보스전 spec의 `flags.bossHitLimit`에 그 값, 「제한 없음」이면 `bossHitLimit: 0`(상한 없음; spec이 JSON으로 브라우저에 가므로 Infinity 대신 0). 「무효」는 그 값 이상인 한 방을 통째로 무효, 「상한으로 계산」은 `bossHitClamp`과 함께 그 값으로 계산.
  - 중첩 상한 해제(`flags.noLayerCap`, `gd.layerCap` = Infinity, `shared/constants.js layerCapOf`·`layerGainRoom(before, n, cap)`): 휴식 기간 쪽 증가(`player/economy.js`), 정산(`settle.js`), 정산 전 표시(`bondsMeta.bondsWithGains`), 연합 방어 도우미 순서(`unite.js`), 전투 중 실시간 사본(`sim/battle/economy.js`), 클라 결과 검사(`fields.js`, spec의 플래그로), 검사기(`invariants.js`), 클라 맹약 줄(`public/js/ui/watchBonds.js layerCapOfView`)이 모두 같은 상한을 쓴다. 10·100중첩마다 주는 보상(예견·기적 등)은 999를 넘어도 계속 나온다(관리자 결정에서 받아들임).
  - 규칙 플래그(`simRuleFlags`: `bossHitClamp`·`bossHitLimit`·`noLayerCap`, 공식 값과 다른 것만)는 이제 판이 만드는 모든 전투에 붙는다 — 일반(`combat.js`)·연합 방어(`unitePhase.js`)·보스전(`bossRounds.js`)·능력치 미리 보기(`intents.js`). 리더 경로 미리 보기(`bossPath.js`)는 전장별로 캐시하는 경로 계산이라 붙이지 않는다(상한과 무관).
- 라운드 수(관리자 결정; 「回合」 탭 맨 위 절): 줄이면 적 강화 효과 단계(`enemyScale`의 `kHp`·`kAtk`)가 다른 남은 라운드와 같은 중반 일반 라운드부터 뺀다(1라운드·최종 공세·바탕 순서의 결정 라운드는 남김). 빠진 라운드의 효과는 그다음 남은 라운드가 같이 더해, 남은 라운드는 공식 배율에 선다. 늘리면 1 … (마지막 − 1)라운드는 공식 그대로, 그 앞 후반 웨이브 셋(극한 연합 11–13)을 돌려 쓰는 추가 라운드를 최종 공세 앞에 붙이고, 추가 라운드는 자기가 되풀이하는 그 후반 라운드의 적 강화 효과를 한 번 더 얹는다(관리자 결정 2026-12-04 7: 빈 칸으로 두지 않고 뒤쪽 라운드의 효과를 되풀이해 채움; 최종 공세·히든 코어도 그 위에 자기 효과) [ASSUMED·자료 없음: 공식에 라운드를 늘리는 규칙이 없음]. `customRoundPlan`(방 모드가 아니라 `customPlanMode`가 만든 모드를 넘김)이 이 표를 만들고, 설정 창의 라운드 띠·누적 표·그래프·휴식 기간 표와 판이 같은 계획을 쓴다(설정 창의 계획 하나라도 `customPlanMode` 없이 만들면 바탕의 결정 라운드가 빠진다). 설정 창의 그래프도 판이 쓰는 값(`customEnemyRows`)을 그린다. 커스텀 선이 공식 선과 같을 때(바탕 순서가 방 난이도, 바꾼 라운드·라운드 수 없음)는 공식 점선만 그린다(관리자 요청 2026-10-18).
- 전달: `room.create { ruleset: 'custom', custom }`·`room.setRuleset { preset: 'custom', custom }`(평범한 객체, JSON 4096자 이하 — `shared/protocol.js isCustomWire`), `room.state.ruleset = { preset, options, custom }`, 판은 `opts.ruleset`·`m.public.ruleset`에 그대로. 정리한 뒤 같은 설정이면 아무것도 바뀌지 않고, 하나라도 다르면 다른 박사의 준비가 풀린다(`sameRuleset`). 드레인 넘기기(`Lobby.roomSnapshot`)는 `{ preset, custom }`을 적고, 프리셋 이름만 적힌 예전 파일도 읽는다.
- 로비(`public/js/screens/lobby.js`): 스위치의 커스텀 오른쪽 ⚙가 설정 창을 열고, 「이 규칙으로 적용」이 로비 설정(브라우저 저장)을 바꾸며 커스텀을 고른다. 커스텀을 고르면 쓰는 프리셋 이름과 「공식과 다른 항목 n개」(난이도 기본값과 같은 값은 셈에서 뺌)가 협의 선택의 왼쪽 설명판 끝 줄에 나온다. 연합 매칭 모드에서는 커스텀이 🔒로 잠기고 툴팁 맨 위에 이유가 나오며, 매칭은 마지막에 고른 클래식 / 캐주얼로 한다(`lobby.queueRuleset`).
- 대기실(`public/js/screens/room.js`): 방장의 ⚙는 방 설정(방이 커스텀이 아니면 로비 설정)을 열고 적용하면 `room.setRuleset`; 방장이 아닌 박사는 커스텀 방에서만 ⚙가 보이고 보기 전용 창(방장이 바꾸면 따라 바뀜)에 「내 프리셋으로 저장」. 아래 줄은 시안 비교 뒤 관리자가 고른 배치: 규칙 스위치(클래식·캐주얼·커스텀 ⚙)가 난이도 아래 줄 전체를 같은 폭으로 나눠 쓰고, 「AI 팀원은 마지막에 선택」은 가운데 준비 완료 수 바로 아래. 커스텀 방의 「빈자리 매칭」은 꺼지고 툴팁에 이유. 제목 옆 규칙 표시는 보라색 「커스텀」.
- 설정 창(`public/js/ui/customRules.js`): 탭 일곱(맹약 · 오퍼레이터 · 라운드 · 적 유형 · 리더 적 · 전장 · 진행, 탭마다 공식과 다른 항목 수), 위에 프리셋 줄(프리셋 선택 · 저장 · 새 프리셋 · 이름 · 삭제, 공식과 다른 항목 수와 「저장 안 됨」, 코드 복사 · 코드 붙여넣기), 아래 「캐주얼 값으로」 · 「공식 값으로」 · 취소 · 「이 규칙으로 적용」. 그 난이도에 없는 리더·전장과 그 난이도에서 꺼진 맹약은 흐리게, 단독 방에서는 휴식 기간·목표 HP가 잠긴다. 휴대폰 가로에서는 제목을 빼고 프리셋 버튼을 아이콘만으로. 창을 연 화면을 떠나면 창도 닫힌다.
- 「오퍼레이터」 탭(관리자 결정 2026-12-18 — 시안 A안: 「맹약」 다음 새 탭, 걸러 보기는 공용 드롭다운; `customRules.js OpsPane`, 시안은 관리자 기록): 시즌의 상점 오퍼레이터(`shared/ruleset.js customOperators` — `isShopChess`, 서버 `GameData.visibleChess`와 같은 판정; 티어·`shopSortId` 순)와 이 서버의 선발 오퍼레이터(`data/backups.json diy.operators`)를 티어 묶음 「상점 n티어 (수)」·「선발 오퍼레이터 (수) — 금지하면 선발 편성 확정에서 고를 수 없음」으로, 칸마다 아이콘(고른 스킨 — `skinAvatarUrl`; 기본 그림은 기물 기록의 `assets.avatar`를 먼저 — 아미야(오퍼레이터, `char_002_amiya`)는 그림이 charId가 아닌 `char_1037_amiya3`에 있어 charId만으로 찾으면 빈칸이었다, 관리자 제보 2026-12-19; 재발 방지: `test/ruleset.test.js` 「every operator of every season draws an avatar」)·이름·맹약 아이콘(휴대폰에서는 아바타 28px, 이름 아래 맹약 아이콘 12px — 관리자 결정 2026-12-19 시안 C, 전에는 740 폭에서 14·6px이었다)과 기본 / 금지 / 허용(맹약 탭 카드 `crx-bond`·`crx-tri` 그대로, 「기본」은 무작위 색). 위에 범례, 걸러 보기 넷 — 티어 드롭다운(모든 티어 · 1–6티어 — 공식 티어 칩 `TierChip` — · 선발 오퍼레이터), 맹약 드롭다운(오퍼레이터 설정과 같은 「핵심 맹약」/「부가 맹약」 묶음, `gameComponents.js bondDropdownItems` 하나를 둘이 씀), 두 드롭다운의 수는 다른 쪽 거르기를 따른다; 전체 / 바꾼 것만 n, 이름 검색 —, 아래 「항상 금지 n명, 항상 허용 n명」. 설정 키는 charId(상점과 선발이 같은 오퍼레이터를 갖지 않음 — 2026-12-19 데이터 확인)이고 차이는 한 명당 하나(`ops.pick.<charId>`, 탭 배지). 판: 금지는 매 판 상점 풀에서 빠지고(`pool.js bannedChessFor`, `m.public.bannedChess`에 듦) 선발이면 재고가 없다(`player/diy.js initDiyStock` → `diyBanned`); 허용은 맹약이 모두 빠져도 남는다. 셋 다 `shared/seasons.js operatorOff` 하나로 판정하고(설정 → 없으면 `bondsOff`), 선발 확정·전략 선택 프리셋 미리 보기(`gameLogic/diy.js diyPickOff`, 규칙은 `diyOffRule`이 `m.public.ruleset`에서)도 같은 함수다. 결석은 지금처럼 상점·선발에서 빼는 데만 쓰여 허용된 오퍼레이터를 놓으면 그 맹약이 평소처럼 세어지고 발동한다(모드가 늘 끄는 맹약은 그대로 안 됨). 다른 시즌에서 만든 설정은 `fitCustomToSeason`이 그 시즌에 없는 charId를 버린다. 휴대폰 가로: 탭 열 84 → 96 px(「오퍼레이터」가 두 줄로 꺾여서), 걸러 보기 넷 한 줄, 새 단추는 보이는 크기 그대로 터치 영역만 넓힌다(아래 「커스텀 규칙 창의 터치 영역」). 브리핑·전략 선택 「본 판 정보」·게임 중 「본 판 정보」 탭의 「본 판 금지 오퍼레이터」에는 빠진 맹약 묶음들 뒤에 「개별 금지」 묶음을 하나 더 그린다(관리자 요청 2026-12-19, 시안 없이 기존 묶음과 같은 모양: 회색 금지 원 안에 맹약 그림 대신 커스텀 규칙 ⚙ 단추와 같은 톱니바퀴 `GIcon gear`를 옆 맹약 그림 높이로(관리자 결정 2026-12-19, 시안 다섯 안 중 — 공식 그림 후보는 금지 표시와 겹치거나 작아 흐렸음) — `matchInfo.js InfoBond` `glyph`, 이름 「개별 금지」, 툴팁 「커스텀 규칙에서 개별 금지한 오퍼레이터 (n)」; `matchInfoModel` `customBanned` = `m.public.bannedChess` 중 `ruleset.custom.ops.pick`이 금지한 상점 오퍼레이터, 티어 순). 맹약 묶음에도 드는 오퍼레이터는 두 곳에 다 나오고(공식 묶음이 두 맹약 아래 같은 오퍼레이터를 두는 것과 같음), 수는 겹치지 않게 센다. 공식 화면에는 이 묶음이 없다(공식에 커스텀 규칙이 없음). 확인: `test/ui/match-info.test.js` 「个别禁用」, 모의 판 `dev/game-mock.html?phase=INFO_CHECK&variant=opban`. 재발 방지: `test/match/custom-ops.test.js`(실제 판 경로: 상점 풀·선발 재고의 금지·허용).
- 「라운드」 탭(`customRules.js RoundsPane`·`CumSec`·`EffectPicker`, 관리자 결정 2026-12-07 시안 안 B; 부품은 모두 공식에 없는 창의 우리 CSS(③)로 이 창의 다른 탭 부품을 재사용: `Sec`·`Row`·`Seg`·`Stepper`·`CurveChart`·`crx-ptable`·`crx-dot`, 새로 쓴 것은 `crx-rstrip`·`crx-rpanel`·`crx-wline`·`crx-wgrid`): 탭 이름 「적 능력치」 → 「라운드」, 탭 배지·「공식과 다른 항목」은 바꾼 칸 수(결정 라운드 `sp`·무작위 가중치 `w`·효과 `fx`를 따로 셈, 바탕 순서가 방 난이도와 다르면 1). ① 「라운드」 절 = 라운드 수 스테퍼(「진행」 탭에서 옮김; 줄이면 중반 일반 라운드를, 늘리면 추가 라운드). ② 「라운드 구성」 절 = 바탕 순서 분할 버튼(표준 · 험지 · 극한 · 초월 · 비우기 — 방과 같은 종류에 그 난이도 모드가 있는 것만; 바꾸면 결정 라운드와 효과가 함께 바뀌고 바꾼 라운드는 남음), 띠(넓은 화면은 한 줄에 15칸 — 공식 14라운드와 히든 코어 — 까지, 넘으면 칸을 고르게 나눈 여러 줄(라운드 20은 11 + 10, `customRules.js STRIP_ROW`), 좁은 화면은 칸이 저절로 줄을 바꿈; 칸마다 라운드 / 결정 라운드 종류 줄임말 「수배」·「보급」·「상점」·「전술」·「무작위」 / 효과 줄임말 「전술 XIV」·「보급 VI」; 색은 「진행」 탭 띠와 같음 — 민트 결정 라운드·빨강 최종 공세·주황 히든 코어·보라 점선 바꾼 칸; 추가 라운드는 「←원 라운드」), 고른 라운드의 편집 칸(결정 라운드 분할 버튼 「없음」·「무작위」·네 종류 — 이름과 설명은 `choices.json` `families`, 최종 공세·히든 코어에는 없음; 적 강화 효과 두 줄 단추 + 그 라운드 앞까지 누적 공격력·체력; 「무작위」를 고르면 비율 한 줄(「공식 비율 · 수배 64 % · …」, 공식에 없는 라운드는 「기본 = n라운드 공식」)과 「가중치 편집」 단추 — 누르면 네 칸 스테퍼(0–100, 칸마다 비율 %), 0이 아닌 칸이 둘이면 그 칸의 최소가 1이 되고 안내 줄, 바꾸면 접혀도 「바꾼 비율」 보라 + `crx-dot`; 라운드를 고를 때마다 접힘 — 결정 8), 바꾼 칸 행(결정 라운드·무작위 가중치·효과를 따로, 공식 값과 지금 값, 「되돌리기」; 지금 라운드 수 밖의 칸은 「지금 라운드 수에 없음」). ③ 효과 고르기 창(`EffectPicker`, `Modal`): 효과 없음, 효과 하나로 풀리지 않는 라운드는 「공식 값」 카드, 규정은 55개라 계열(공략 전술 49 · 보급라인 5 · 강행군 1)·바꾸는 것(전체 · 공격력 · 체력 · 약화 · 공격 속도)으로 거르고 공식 순서에 쓰이는 효과를 위에, 「공식 순서에 없는 효과」를 아래에 두며(두 묶음 안에서 고른 바꾸는 것의 값이 큰 순, 같은 단추를 다시 누르면 작은 순 — 고른 단추 글자 옆 꺾쇠 아이콘 `chevronDown`·`chevronUp`(`components.js ICONS`, ③); 약화는 깎는 폭, 전체는 계열 안의 순서; 창을 열 때마다 「전체」 큰 순, maintainer decision 2026-12-07), 체력이 보급라인 몫인 공략 전술에는 「횟수형 제외」 꼬리표(횟수형 적이 그 체력 증가를 받지 않음); 맹약 방은 규정 효과 49개를 더해 같은 55개 창이고 그 카드에는 「규정」 꼬리표(위 「다른 시즌 적 강화 효과」, 관리자 요청 2026-12-12 — 그 전에는 6개라 거르는 줄 없이 한 화면). 다른 시즌 자료를 받기 전이나 빌려 줄 시즌이 없으면 이 시즌 효과만 보이고, 10개 이하면 거르는 줄 없이 한 화면. 값은 판과 같은 접기 함수(`enemyEffectStep`)로 센다. ④ 「누적 배율」 절 = 5·10라운드·최종 공세·히든 코어의 공격력 · 체력 표(공식 / 커스텀 두 줄)와 그래프(분할 버튼 체력 / 공격력). 「리더 적」 탭은 옮겨 온 % 넷 절을 리더 적 고르기(다른 시즌 리더 적 절 포함) 아래, 「리더 대미지 상한」 절 위에 둔다(고를 리더를 정한 뒤 그 능력치·대미지 상한 순서, maintainer decision 2026-12-07). 새 부품의 터치 칸은 아래 「커스텀 규칙 창의 터치 영역」. 구현 뒤 measure는 데스크톱·휴대폰 터치 모두 종료 0이거나 스크롤 칸이 가린 글자뿐이며, 옮겨 온 「리더 적」 % 스테퍼도 같은 부품이라 같은 터치 영역이다. 재발 방지: `test/ui/custom-rules.test.js` 「the 回合 tab」 둘·「every round plan of the dialog is the match's」.
- **커스텀 규칙 창의 터치 영역**(maintainer decision 2026-12-19, 「디자인 원칙」의 터치 줄): 터치 화면에서도 보이는 크기는 데스크톱·휴대폰 배치 그대로다 — 2026-12-04부터 「라운드」·「오퍼레이터」 탭 부품의 보이는 높이를 44 px로 키우던 `.sp-coarse` 줄은 지웠다. 분할 버튼·스테퍼 ± ·기본/금지/허용·스위치·효과 고르기 단추·효과 카드는 `devices.css` 「touch targets」의 보이지 않는 터치 영역을 받는다. 분할 버튼·± ·기본/금지/허용은 서로(±는 숫자 칸과) 붙어 있어 옆으로 넓히지 않고(`--tap-w: 100%`, ±가 숫자 칸 위로 넓어지면 숫자 칸 누름을 가져감), 프리셋 줄 단추도 옆으로 넓히지 않으며(휴대폰에서 아이콘만이라 서로의 누름을 가져갔음), 「되돌리기」·가중치 「접기」는 바로 위 분할 버튼을 덮어 세로로 넓히지 않는다. 그래서 휴대폰(844×390)에서 44 px에 못 미치는 칸은 촘촘한 칸 예외(24 px 이상)다: 분할 버튼 폭 29–43 px(높이 44), ± 26×44, 숫자 칸 26 px 높이(가중치 숫자 칸은 폭 17 px이라 좁은 화면에서 32 px로 넓힘), 이름 검색 칸 높이 28, 「되돌리기」·「접기」 높이 24(전에는 14 px라 44 px 키움에 가려져 있었음). 확인 2026-12-19: 「라운드」(편집 칸·라운드 수·가중치·효과 고르기·누적 배율)·「오퍼레이터」·「진행」·「리더 적」 상태를 데스크톱 1920×1080·휴대폰 844×390 터치 `tools/ui-check.mjs measure` 종료 0(예외는 spec `tap.except`에 이유와 함께), 휴대폰·태블릿 1180×820 터치에서 이웃 누름 가져감(`test/ui/devices.e2e.test.js`의 `touchAreaThefts`와 같은 검사) 0. 재발 방지: 원인 제거 — 이 창의 터치 칸은 `devices.css` 「touch targets」 목록 한 곳에서 넓힌다.
- 프리셋(관리자 결정: 브라우저 저장 + 공유 코드, 서버·계정 저장 없음; `public/js/ui/customRulesStore.js`): localStorage `sp.pref.customRules = { v, presets: [{ id, name, rules }], active, draft }`(최대 30개, 이름 24자; 읽을 때 모든 설정을 `sanitizeCustom`), `draft` = 로비가 방 만들기·단독에 쓰는 마지막 적용 설정. 설정과 프리셋은 시즌마다 따로 둔다(2026-11-19, 관리자 요청 — 편성·선발 프리셋과 같은 `seasonPref`: 기본 시즌 맹약은 `sp.pref.customRules` 그대로라 전에 저장한 것은 맹약 것, 규정은 `sp.pref.customRules@act3autochess`). 설정이 그 시즌의 맹약·리더 적·전장·유형 id와 다른 시즌에서 빌리는 것을 적으므로, 한 벌을 두 시즌이 같이 쓰면 한 시즌에서 빌린 전장이 다른 시즌에서 자기 전장이 되고, 금지 수가 그 시즌 범위를 넘고, 그 시즌에 없는 id가 목록·요약에 남았다. `main.js`가 화면의 시즌(방이면 방의 시즌)을 따라 `setCustomRulesSeason`을 불러, 로비의 방 만들기와 방의 `room.setRuleset`은 그 방 시즌의 설정을 보낸다. 재발 방지: `test/ui/custom-rules.test.js` 「per season」. 다른 시즌에서 만든 설정은 그 시즌 데이터로 거른다(2026-11-19, 관리자 요청 — `shared/seasonBorrow.js fitCustomToSeason`): 이 시즌에 있는 맹약(`bonds.pick`)·리더 적(`bosses.ban`)만, 금지 수는 이 시즌 범위로(`customBanLimits`), 「상반기 전장 포함」은 이 시즌 데이터에 그 전장이 있을 때만, `stages.extra`는 다른 시즌이 빌려주는 것만(`borrowPlan`: 자기 전장·같은 전장은 아님), `stages.ban`은 자기 전장과 그 추가 전장만, `types.pick`은 자기 추첨 유형의 금지·고정과 빌려 오는 유형의 무작위·고정만 남긴다. 공유 코드는 만든 시즌을 적고(`s`, 모르는 버전은 무시), 다른 시즌 코드에서 그 시즌이 고른 유형은 그 시즌의 자기 유형이었으므로 빌려 오는 유형으로 바꾸지 않고 뺀다(규정에서 고정한 치명 `CRITIC`이 맹약에서 「빌려 와서 고정」이 되던 것); 그 시즌이 빌려 온 이 시즌 유형의 고정은 자기 유형 고정으로 남는다. 시즌을 적지 않은 예전 코드는 데이터로만 거른다. 거르는 곳은 둘: 설정 창의 코드 붙여넣기(뺀 것이 있으면 「이 시즌에서 쓸 수 없는 설정 n개는 뺐습니다」 알림)와 서버의 `room.create`·`room.setRuleset`(`Lobby.seasonRuleset`, 방 시즌 데이터로) — 판은 거른 것을 원래도 무시하므로(모르는 id는 버리고 금지 수는 범위로 깎음) 같은 판이 되고, 방 상태·요약·「공식과 다른 설정 n항」이 판이 실제로 쓰는 것만 보인다. 재발 방지: 원인 제거 — 방의 설정은 서버가 방 시즌으로 거른 것뿐; `test/match/custom-borrow.test.js` 「fitCustomToSeason」·「lobby: room.create」(거르기를 빼면 실패함을 확인), `test/ui/custom-rules.test.js` 「share code」. 공유 코드는 `SPC1.` + 공식과 다른 설정만 담은 JSON을 deflate-raw로 줄인 base64url(대개 100자 안팎; CompressionStream이 없으면 `SPC1j.` 비압축), 붙여 넣은 코드도 `sanitizeCustom`을 거치고, 더 새 버전의 코드는 읽되 경고한다.
- 통계(관리자 결정: 커스텀 판은 별도 탭): 기록은 `ruleset: 'custom'`으로 남고 통계 페이지의 규칙 스위치에 커스텀 탭이 생긴다(⚙ 없음).
- 판 화면(`public/js/ui/customSummary.js`): 브리핑 오른쪽 열 맨 위, 전략 선택의 「본 판 정보」 창(둘 다 `ui/matchInfo.js MatchInfo`), 게임 중 「본 판 정보」 탭(`ui/enemyDrawer.js`, 작은 판)에 「커스텀 규칙」 묶음 — 공식과 다른 설정을 묶음마다 한 줄씩 값과 함께(예: 「바탕 순서: 극한」, 「라운드 설정」 칩 하나(관리자 결정 2026-12-19, 시안 B: 결정 라운드 칩과 적 강화 효과 칩 두 개를 바꿈 — 관리자 노트의 라운드 칩 시안): 줄 전체 폭에 손으로 바꾼 라운드마다 한 줄 「• 5라운드: 결정 무작위 (수배 64 %, 상점 18 %, 전술 18 %) / 적 효과 공략 전술 XIX (공격력 +10%, 체력 +20%)」(결정 다음 적 효과, 한쪽만 바꿨으면 그쪽만; 무작위의 비율은 가중치를 바꾼 칸만; 효과 이름은 자료의 한국어, 괄호는 그 효과가 바꾸는 값 — 설정 창과 같은 `fxVals`; 없음으로 바꾼 칸은 「결정 없음」·「적 효과 없음」; 히든 코어 칸은 번호 대신 「히든 코어」). 네 줄을 넘으면 세 줄과 「외 n개 ⌄」로 접고, 누르면 펼쳐 「접기 ⌃」(`customSummary.js RoundsChip`, `ROUND_ITEMS_MAX`; 칩의 색 그대로, 터치 영역 `.tapx`), 「공식 극한 대비 최종 공세: 공격력 ×1.24, 체력 ×1.11」·「공식 극한 대비 히든 코어: …」(아래 「배율 줄」), 「리더 적: 체력 150%」, 「항상 금지 맹약: 염국」, 「항상 금지 오퍼레이터: …」·「항상 허용 오퍼레이터: …」(열 명이 넘으면 「… 등 n명」), 「금지 최종 공세 리더 적 「가상적: 갑주」 「가상적: 총」」·「금지 히든 코어 리더 적 「가상적: 관」」(가상적 셋은 두 묶음에 같은 이름으로 있어 묶음마다 따로), 「리더 적 대미지 상한: 제한 없음」(설정 창과 같은 말)·「…: 500,000 (상한으로 계산)」·「…: 1,000,000」, 「라운드 수 10」), 설정 창 탭 순서(「라운드」 묶음은 라운드 수 → 바탕 순서 → 결정 라운드 → 적 강화 효과; 지금 라운드 수 밖에 남은 바꾼 칸도 나옴). 칩을 짧게 두려고 공식 값은 적지 않는다(관리자 요청 2026-10-18; 리더 적 이름에는 「：」가 들어 있어 이름마다 「」로 묶고 제목 뒤 콜론을 뺌). 맹약·리더 적·전장은 이름으로, 난이도 기본값과 같은 금지 수·라운드 수·바탕 순서(방 난이도)는 빼고, 단독 판에서는 연합 전용(휴식 기간·목표 HP)을 뺀다. 모두 공식 값이면 「공식 규칙과 같음」. 맹약별 결석은 아래 맹약 줄의 회색 표시로도 보인다. 전장 정보 미리 보기가 켜진 판의 브리핑 전장 카드 「전장 무작위 (총 n개)」는 커스텀 전장 금지 뒤 남은 수(서버 추첨과 같은 `keepUnbanned`; 하나만 남으면 「전장 고정」, 관리자 요청 2026-10-18). 브리핑·전략 선택의 위 머리줄 난이도 옆에 규칙 표시(캐주얼·커스텀; 클래식은 예전처럼 없음).
- 배율 줄(관리자 요청 2026-12-07): 효과 이름만으로는 얼마나 강해졌는지 알 수 없어, 방 난이도의 공식 순서에 견준 적 공격력·체력 배율을 적는다(`shared/ruleset.js customMatchRows` — 설정 창의 누적 배율 표와 같은 계산; 바탕 순서·바꾼 칸·라운드 수가 모두 반영, 리더 적 %는 아님). 최종 공세 값을 적되 둘 다 ×1.00이면 줄이 없고, 히든 코어는 최종 공세와 값이 다를 때만 덧붙인다. 고른 효과는 그 칸의 공식 효과를 대체하므로 +% 가 커 보여도 배율은 1보다 작을 수 있다. 라운드 효과는 방어력을 바꾸지 않아 방어력 배율은 없다. 확인: `test/ui/custom-summary.test.js`.
- 용어(관리자 요청 2026-10-18): 화면 문구의 领袖는 모두 「리더 적」(KR 공식 용어) — 「리더」만 쓰던 한국어 문구(알 수 없는 리더 적·리더 적 대미지·리더 적 HP·리더 적 전장·히든 코어 리더 적·이동형 리더 적 경로 미리보기·리더 적 대미지 상한(완화)·브리핑 다시 뽑기 설명·지도 범례)를 고쳤다. 限伤은 「대미지 상한」으로 통일(캐주얼 툴팁의 「피해 상한 완화」도). 적 이름의 组长·队长(「유령 리더」 등)은 다른 말이라 그대로.
- 확인: `test/ruleset.test.js`(설정 정리·옵션·`customDiffs`(바꾼 라운드의 칸마다 하나)·`sameRuleset`·라운드 표(`customRoundPlan`)·`customEnemyRows`(손대지 않은 계획은 `config.json` 줄과 마지막 자리까지 같음, 추가 라운드)·`withCustomRound`(기본값은 저장 안 함)·`enemySupplyBuff`), `test/lobby-ruleset.test.js`(커스텀 방: 설정 전달·준비 풀림·판 opts·빈자리 매칭 대기 중 설정 잠김·드레인 넘기기), `test/match/ruleset-match.test.js`(실제 판: `m.public.ruleset.custom`, 다시 뽑기가 설정을 따름, 적 능력치 설정은 추첨을 바꾸지 않음), `test/match/custom-battle.test.js`(모든 설정이 공식 값이면 모든 모드·라운드의 적·리더 배율과 공유 풀이 클래식과 같음, 바꾼 라운드의 효과가 그 라운드부터 쌓임·바탕 순서(다른 난이도의 줄, 비우기, 시즌에 없는 효과 무시)·리더 적 %, 보스 웨이브의 리더·부속 배율, 실제 판 경로의 일반 전투에서 스폰된 적 능력치와 마법 저항 100 상한, 실제 보스 필드의 상한 값·제한 없음·상한으로 계산, 중첩 999 넘김: 휴식 기간·정산·전투 실시간 사본·판의 모든 전투 spec), `test/match/custom-flow.test.js`(실제 판: 모든 설정이 공식 값이면 추첨·라운드·타이머가 클래식과 같음, 맹약 금지·허용·금지 수, 리더 적·전장 금지와 모두 금지일 때, 6·20라운드의 원래 라운드 표와 끝까지 돈 판의 검사기 위반 0, 휴식 기간, 감소 상한 해제, 목표 HP 공유·전원 탈락·퇴장 몫, 8라운드 공유 판 전체), `test/match/custom-enemy-types.test.js`(특훈 적 유형: 설정 정리·차이, 고정·금지·유형 수, 설정이 없으면 클래식과 같은 추첨, 맹약 40판·규정 등급 판의 실제 경로 — 추첨 연결을 빼면 실패함을 확인), `test/match/custom-borrow.test.js`(다른 시즌 전장·유형과 배율 지정: 설정·차이, 이 시즌에 없는 것만 빌림·이 시즌 적 기록 유지·고르지 않은 빌린 유형은 추첨을 안 바꿈, 실제 판 경로 — 맹약 판이 규정 전장 #10(대포 장치)에서 싸움, 고정한 규정 치명 유형의 규정 전용 적이 나옴, 「무작위」로 둔 소생만 40판 중 일부에 나오고 고르지 않은 치명은 안 나옴, 규정 판이 맹약 하반기 #07(배기 격자)에서 싸움, `sameField`가 다섯 짝만 같다고 보고 빌리지 않음(판별을 빼면 실패함을 확인)·「기계 지원」을 주는 기록이 없음; 규정 판의 보급라인 효과는 체력 몫에 들고 횟수형 적이 받는 攻坚装备는 아님; 브라우저 데이터 저장소의 병합이 서버 판과 같은 전장·적 기록 — waves.js의 빌린 유형 연결을 빼면 실패함을 확인), `test/match/custom-pool.test.js`(상점 풀: 단독·4인·8인 GameData의 모든 오퍼레이터·상점 장비 수량, 100%는 공식과 같음, 실제 판 경로의 공용 풀·장비 재고 수량과 공식과 같은 추첨, 선발 오퍼레이터 재고, 10% 풀로 끝까지 돈 연합 판의 오류·검사기 위반 0), `test/match/custom-sp.test.js`(결정 라운드 — 위 「결정 라운드」), `test/ui/custom-rules.test.js`(프리셋 저장소·공유 코드·화면 연결·「回合」 탭의 차이·라운드 수의 자리·무작위 비율·효과 값), `test/ui/custom-summary.test.js`(판 화면의 요약: 줄·값·이름, 난이도 기본값, 단독, 「回合」 줄 셋, 실제 판 경로의 `m.public`), `test/ui/stats.test.js`(커스텀 기록). 골든(`test/golden/matches.json`): `custom-coop2-HARD-11-flow`(연합 9라운드, 맹약·리더 적·전장 금지, 목표 HP 공유·감소 상한 해제, 휴식 ×1.5 — 8라운드에 연합 목표 HP가 바닥나 모두 탈락)·`custom-solo-ABYSS-12-battle-boosted`(단독 16라운드, 바탕 순서 험지에 5·8·15라운드 효과를 바꿈, 리더 적 %, 대미지 상한 없음, 중첩 상한 해제 + 첫 휴식에 맹약마다 1200중첩 — 히든 코어까지 깸); 클래식·캐주얼 시나리오는 그대로. 화면: Windows Chrome 2026-10-18 — 로비 스위치·⚙·요약, 설정 창 다섯 탭(1920×1080, 휴대폰 가로 844×390), 대기실 아래 줄(1920·1280), 손님의 보기 전용 창, 연합 매칭 모드의 잠금 툴팁; 판 화면의 요약 — 단독 커스텀 브리핑(1920×1080, 휴대폰 가로 844×390, 13줄), 연합 커스텀 브리핑·전략 선택의 「본 판 정보」 창·게임 중 「본 판 정보」 탭(1600×900, 6줄), 캐주얼 브리핑의 머리줄 표시(요약 없음); 가로 넘침·페이지 오류 없음.

## 하드웨어 가속 꺼짐 안내 (2026-10-16, 관리자 요청)
- 배경: 「가끔 화면이 안 그려진다」는 제보. 페이지는 브라우저의 「그래픽 가속 사용」 설정을 직접 읽을 수 없어서 두 신호로 판단한다(`public/js/gpu.js`): `failIfMajorPerformanceCaveat`로 만든 WebGL 문맥이 거부되면(가속 꺼짐, 차단된 GPU·드라이버, GPU 없는 원격 데스크톱) 소프트웨어, 렌더러 이름이 SwiftShader·llvmpipe·softpipe·Microsoft Basic Render Driver여도 소프트웨어, WebGL이 아예 없으면 `none`. 공식 게임에는 없는 우리 안내다.
- 안내: 로비에 들어오면 한 번 경고 토스트(15초, 눌러 닫기) — 「브라우저의 하드웨어 가속이 꺼져 있는 것 같습니다 … 「그래픽 가속 사용」을 켠 뒤 브라우저를 다시 시작해 주세요」(WebGL이 없으면 간단한 화면 안내와 최신 브라우저 권유), 같은 문장이 설정 「화면」 절 맨 아래에 경고색으로 계속 남는다(`public/js/ui/gpuNotice.js`). 토스트는 언어 팩을 읽은 뒤(첫 렌더 뒤) 띄운다. 가속이 켜져 있으면 둘 다 없다.
- 진단 보고서(설정 「문제 제보」): `gpu:` 줄에 소프트웨어면 ` | software rendering`, WebGL이 없으면 `gpu: no WebGL`. 3D 보드가 꺼진 이유(`render:` 줄의 `3d off: …`)도 `WebGL2 unavailable: software rendering` / `WebGL2 unavailable: no WebGL2`로 나눈다(예전에는 둘 다 `WebGL2 unavailable`).
- 확인: `test/ui/gpu-notice.test.js`. Windows Chrome 2026-10-16 — 보통 실행은 hardware(안내 없음), `--disable-gpu`는 Microsoft Basic Render Driver로 software, `--disable-gpu --enable-unsafe-swiftshader`는 SwiftShader로 software, `--disable-webgl --disable-3d-apis`는 none; 소프트웨어 실행에서 로비 토스트와 설정 줄이 한국어로 보임.

## upstream 0.2.5–0.3.1 버그 수정 이식 — UI (2026-10-17, 관리자 결정)
upstream v0.2.4 → 0.3.1 사이 버그 수정 커밋 중 우리에게도 있던 클라 결함. 공식 규칙은 바뀌지 않는다(공식과 무관한 결함 수정).
- **마지막 사람의 전략 「跳过」** (upstream `c9197947`, PR #546): 공개 `draft.order`는 이미 고른 사람도 남겨(표시용) 그 길이로 켜던 「跳过」가 마지막으로
  고르는 사람에게도 켜져, 누르면 서버가 `BAD_TARGET 'nobody to pass to'`로 거부했다(`match/phases.js skipBand`). 이제 아직 안 고른 다른 사람이 있을 때만
  켠다(`screens/bandDraft.js draftCanPass`). 확인: `test/ui/bandDraft.test.js` 「skip requires a successor」(2·3·4명, 서버 거부 + 클라 판정). upstream의
  e2e(`band-draft-skip.e2e.test.js`)는 안 옮김 — 단위 시험이 같은 판정을 서버 공개 상태로 본다.
- **갱신 연타 한 번만** (upstream `289a454f`, upstream #501): 지연이 클 때 응답 전에 「刷新」을 다시 누르면 `g.refresh`가 여러 번 가 여러 번 과금됐다. 이제
  앞 요청이 응답을 받을 때까지 같은 요청은 버리고(`ui/gameActions.js actions.refresh`·`onRefreshBusy`), 그동안 갱신 버튼이 꺼지고 툴팁이 「갱신 중…」,
  R 단축키도 같은 함수라 함께 막힌다. upstream은 `screens/game.js`가 상태를 내려 주지만 우리는 `ui/shopBar.js`가 직접 구독한다. 확인:
  `test/ui/refresh-tap.test.js`(upstream 판 + 거부된 갱신도 풀림). upstream e2e(`refresh-tap.e2e.test.js`)는 안 옮김.
- **연결 복구 버튼이 AI 托管 화면 위** (upstream `10e1461c`): 연결 배너(`ui/connBanner.js`, 「在此页面继续」·「重新连接」)의 `--z-conn`이 60이라 AI 托管 화면
  (`.awayov` 70) 아래에 깔려 누를 수 없었다. 75로 올림(창 80·토스트 90 아래 그대로). 같은 변수를 쓰는 재연결 가림막(`.brc`)도 托管 화면 위로 온다.
  우리는 나가기 창의 「暂离」을 숨겼지만(`ui/matchChrome.js AWAY_OPTION`) 서버 자동 托管(`autoplay`)에서도 같은 화면이 뜬다. 확인: `test/ui/mock.e2e.test.js`
  「session replacement」(SP_E2E, 브라우저 — 托管 화면은 `awayStore`로 띄움).
- **선발 데이터 없이 편성 가져오기** (upstream `70151d08`·`52b70434`, PR #538): `ops`(잠재·练度)가 든 편성 파일은 현재 잠재·练度를 통째로 바꾸는데, 선발
  오퍼레이터는 `backups.json`만 이름을 안다. 그 파일이 안 받아진 채 가져오면 선발 오퍼레이터 몫이 버려진 채 저장돼 그들의 练度가 지워졌다. 이제 `ops`가 있으면
  (빈 `ops`도) 선발 편성과 같은 데이터 검사(`screens/loadout/gameData.js loadoutOpsImportRefusal` → `importRefusal('diy')`)를 먼저 하고, 모자라면 아무것도 안 바꾼다.
  확인: `test/ui/loadout-ops-import.test.js`(upstream 판).
- **선발 오퍼레이터만 바꾼 편성의 「导出」** (upstream `7a65577c`): 「导出」는 바꾼 오퍼레이터 수(`ui/loadoutModel.js changedCount`, 일반 명단만 셈)가 0이면
  꺼져, 선발 편성 탭에서 선발 오퍼레이터의 잠재·练度만 바꾼 경우 내보낼 수 없었다. 이제 `ops`가 비어 있지 않으면 켠다(`screens/loadout.js`). 「全部恢复默认」는
  그대로 일반 명단만 되돌린다(선발 몫은 선발 편성 탭 것). 확인: `test/ui/loadout-ops-import.test.js` 마지막 사례(소스 검사; upstream e2e는 안 옮김).
- **「全部恢复默认」을 옛 동기화가 덮어씀** (upstream `19c854c1`·`52b70434`, PR #540): 편성 동기화(`ui/loadoutSync.js installPrefSync`)의 `prepare()`가
  `chess`·`backups` 데이터를 기다리는 동안 「全部恢复默认」(또는 다른 수정)이 빈 편성을 먼저 보내도, 늦게 끝난 옛 준비가 옛 편성을 다시 보내 서버 사본을
  되돌렸다. 이제 수정·`welcome`마다 리비전을 올리고, 준비가 끝났을 때 리비전이 바뀌었으면 보내지도 상태를 바꾸지도 않는다(선발 편성·소유 동기화도 같은 함수).
  확인: `test/ui/loadout-sync-stale.test.js`(upstream 판, 수정 전 코드로 7건 실패 확인). 52b70434의 `tools/package.mjs`(#530 #531)는 우리에게 없음.
- **관전 중 팀원 전투의 맹약 팝업에 선발 오퍼레이터** (upstream `1188a980`): 팀원 전투를 볼 때 맹약 팝업의 멤버는 전투 중 유닛 목록(`battle/runner.js ownerOps`)에서
  오는데, 선발 오퍼레이터의 고른 오퍼레이터(`u.def.loadout.diy`)를 버려 `ui/watchBonds.js ownerBoard`가 그 유닛을 빈 선발 칸으로 보고 멤버에서 뺐다. 이제
  `ownerOps`가 선발 유닛에 고른 것의 사본(`diy`)을 싣는다(UnitInfo와 같음). 확인: `test/match/watch-bonds.test.js` 「watched normal/elite DIY operator」
  (upstream 판; 우리 선발 풀에 煌·推进之王이 없어 赤刃明霄陈(炎)·阿斯卡纶으로 바꿈, 수정 전 2건 실패 확인).
- **HEAD 요청의 Range** (upstream `d1d72185`, 서버 정적 파일): `server/http/files.js serveFile`이 HEAD에도 `Range`를 읽어 206·`Content-Range`로 답하고
  gzip 표현을 고르지 않았다(같은 파일의 GET과 ETag가 달라짐). RFC 9110 §14.2대로 `Range`는 GET에서만 읽는다. 우리는 gzip만(`acceptsGzip`, upstream은 br도)이라 손으로
  같은 한 줄. 확인: `test/lobby.test.js` 「HEAD ignores Range」(upstream 판, br 사례 뺌; 수정 전 6건 실패 확인).
- **한국어에서 글래디아·클리프하트·인포서를 고지대에 못 놓음** (upstream #676, PR #694): 고지대 판정(`shared/highGround.js meleeOnHighGround`)은 특성 원문
  「可以放置于远程位」을 읽는데, 클라 배치 판정(`screens/game.js placeCtx`)이 현지화된 기물 레코드(`gd.chess`)를 넘겨, 중국어(간체)가 아닌 언어 — 우리 기본인
  한국어도 — 에서는 칸 강조가 안 되고 놓기가 거부됐다(서버는 원문이라 맞음). 이제 배치 판정은 내려받은 그대로의 레코드를 읽는다(`ui/gameLogic/placement.js
  placementRecords`: `data.lookupRaw`·`getRaw`, 자기 선발 오퍼레이터도 원문으로 조립). 카드·상세는 그대로 현지화 레코드. 모듈 단 정예(`traitBase`)도 같은 길이라
  함께 풀림. 확인: `test/ui/high-ground-i18n.test.js`(한국어 오버레이로 원문 판정 6개 기물, 일반·정예 글래디아의 고지대 `canPlace` — 현지화 레코드로는 거부되던
  것도 확인). upstream의 브라우저 e2e(`high-ground-i18n.e2e.test.js`, 5개 언어 드래그)는 안 옮김.

## 시뮬레이션 알림 끄기 (2026-10-17, 관리자 결정)

- 공식에 없는 설정(플레이어 요청 「토스트 알림이 거슬린다」). 설정 → 「画面」에 「对局通知」(시뮬레이션 알림, MATCH NOTICES) 켜기/끄기, 기본 켜짐
  (`ui/gameLogic/settings.js matchNotices`, 이 기기 `sp.pref.settings`에 저장).
- 끄면 판 중 토스트가 모두 사라진다(`showMatchToast`; 처음엔 경고·오류는 남겼으나 같은 날 관리자 결정으로 전부 끔):
  - 서버가 보내는 토스트(`main.js`의 `m.toast`) 전 종류: 소환물 배치 범위 밖이라 정비 구역으로 돌아감, 지형 변화로 철수, 장비 재고 부족, 같은 맹약의 얻을
    오퍼레이터 없음, 탈락, 재시작 투표의 무산.
  - 조작이 거부된 이유: 서버가 거절한 판 중 요청(`gameActions.js act` → `ui/matchToast.js matchToastError`, 자금 부족 등)과 게임 화면이 직접 띄우는
    거부 사유(`screens/game.js matchToast`: 정비 구역 가득, 지급 장비 파괴 불가, 관전 불가, 배치·장착 불가, 준비 완료 불가, 상점 구매 불가).
    거부 효과음은 그대로 나고, 거절된 요청은 문제 제보용 오류 기록(`diag.js`)에 계속 남는다.
- **얻은 것은 토스트로 알리지 않는다**(관리자 결정 2026-12-28): 기물 획득(특질·맹약·전략·아이템·선택), 빅토리아 해머·쉐라그 만년빙, 부가 맹약의 중첩 수 달성
  자금, 예견의 구매 가격 인하, 기적의 다음 갱신 무료. 보상과 방송 띠는 그대로다.
  - 근거: 공식 클라의 판 안 토스트(`AutoChessUtil.ShowTextToast`를 부르는 곳)는 모두 자기 조작이 막혔을 때다 — 자금 부족, 정비 구역 가득, 특별 모집 중 새로고침·동결,
    막힌 상점, 관전 불가, 전략·특별 준비 선택 불가. 획득·보상·가격 인하를 알리는 문구 키가 없다.
  - 위의 돌아감·재고 부족·얻을 오퍼레이터 없음·탈락 토스트도 공식에는 없지만, 까닭을 모르고 잃는 일이라 남긴다(같은 결정).
  - 재발 방지: `test/content/garrisons_meta.test.js`, `test/match/bond-light-up.test.js`.
- 설정과 무관한 것: 렌더러 간이 화면 전환 안내(`game.js`의 유일한 `toast`), 연결·재시작·복사 등 판 밖 토스트, 지형 칸 안내(`TileToast`).
- 확인: `test/ui/gameLogic.test.js` 「对局通知 …」 두 건(설정 값, 판 중 경로가 스위치를 거치는지), `test/ui/settings-sections.test.js`(「画面」 절 안).
  문구 `en`·`ja`·`zh-TW`·`ko/ui.json`. [실제 판 이상 없음 2026-10-28]

## 충전 스킬 표식 (2026-10-17, 관리자 제보)

- 제보: 블레미샤인·사리아 S1처럼 여러 번 충전되는 스킬(「可充能N次」)이 충전돼도 오퍼레이터 위에 아무 표시가 없어, 쌓였는지 사라졌는지 알 수 없다.
  SP 바는 한 번 충전될 때마다 0부터 다시 차므로 쌓인 충전이 화면에 전혀 안 보였다.
- 공식 클라 `UIHudCharSkillMarkPanel.UpdatePlugin`: 스킬이 AUTO(`SkillData.skillType` 2)이고 `spData.maxChargeTime` > 1이며 스킬
  프리팹의 `_hideHudSkillStackCount`(BasicSkill)가 꺼져 있으면 `_skillCntLabel` = `BasicSkill.availableCnt`(쌓인 충전 수), `_autoSkillMark`는
  그 수가 0보다 클 때만 켠다. 풀 스킬 중 이 플래그를 켠 것은 없다(EN `[uc]skills.ab` 확인 2026-10-17; `_showProgressToNext`·`_hideSkillStackCount`가
  켜진 것은 전부 MANUAL). MANUAL 스킬의 준비 표식은 `UIController.HasFunction(UNIT_HUD_SKILL_CAST_MASK 0x1000)`을 거치는데 卫戍协议는
  `AutoChessUIPlugin.OnGameInit`이 `DisableFunction(0xF07B)`로 끈다 — 그래서 卫戍协议에서 수가 보이는 것은 AUTO 충전 스킬뿐(锡人 S2·锏 S2 같은
  MANUAL 충전 스킬은 표식 없음).
- 모양(`arts/ui/[uc]battlecommon.ab` `char_skill_mark_panel` → `auto_skill_ready`): `sprite_circle` 36×36 `#404040` α.39 위에 화살표 고리
  `sprite_auto` 50×50 `#ffd900`, 가운데 `text_skill_cnt`(크기 26, 3단위 위, `#ffd900`, 글꼴 `Novecentowide-Normal`, Shadow 검정 α.5 (1, −1)).
  고리는 정지 그림이 아니다(2026-10-17 관리자 제보 「공식은 숫자를 둘러싼 화살표가 돈다」): `mark_skill_ready`에 `TweenRotate`(from 0 → to z 360,
  10초, Ease 1 Linear, loop −1 Restart, `_ignoreTimeScale` 켬)가 붙어 있고 `ConstructTweener`는 `DORotate(…, RotateMode 3 LocalAxisAdd)`
  — 10초(실시간, 배속·일시정지와 무관)에 한 바퀴, 화면에서 반시계 방향. 표식이 나타날 때 0°부터 돈다 [추정: 트윈 위상].
  숫자 높이(2026-10-17 관리자 제보 「숫자가 원 가운데에 있지 않다」): 클라 글꼴 자산 `Novecentowide-Normal`(sharedassets1, 크기 16에 `m_Ascent` 16.8·
  `m_LineSpacing` 19.2 = 1.05·1.2 em, 우리 OTF hhea와 같음)으로 Unity가 한 줄을 놓으면 1.2 em 줄 상자가 글 상자 가운데, 기준선은 그 위에서 1.05 em
  아래 — 크기 26이면 글 상자 가운데보다 11.7 아래이고 프리팹의 3 위를 더해 **고리 중심 아래 8.7**, 숫자(대문자 높이 0.7 em)는 거의 정중앙
  [추정: Unity 레거시 Text의 줄 배치를 이 모델로 봄 — 디자이너의 3 위 보정과 맞아떨어짐]. Pixi는 글리프로 잰 ascent와 그림자 크기를 더한 상자를
  가운데 맞춰 숫자가 약 3.7단위 위에 떴다 → `SkillMark._placeLabel`이 기준선(8.7 아래)과 전진 폭 가운데로 놓는다. 자리는 `_FollowPosition`: 유닛 머리 지점의 UI
  위치 + (0, 0.3, 0)(생성자의 `m_defaultSkillMarkLocalPositionOffset` 0.3). 우리는 `fxpoints.js`의 `head`(char_points.py `_headTransform`,
  130명 중 128명이 뼈대 400단위 위)를 그려진 모델에 올리고 30단위 위 [추정: UI 카메라 0.3 = 캔버스 30단위]; 머리 지점·모델이 없으면 프리팹 자리
  (hud_unit 위 154.7).
- 구현: 시뮬 `local-hud.js chargeMark` → `b.snap.charge = [[id, n]]` → `interp.js`가 표본의 `.charge`로 → `units.js` → `hud-bars.js SkillMark`.
  그림은 로컬 추출(`extract.py` ui/battlecommon에 `sprite_auto`·`sprite_circle` 추가); 없으면 어두운 원 위 숫자만.
- 충전이 실제로 쌓이고 이어서 쓰이는지(같은 제보 「저장되지 않고 사라지는지」): 풀의 충전 스킬 전부(chess.json `maxChargeTime` > 1, 63개 기물·스킬 조합)를
  적 없이 80초 → 적을 그녀 칸에 두고(치료 스킬은 아군을 계속 다친 채로) 20초 돌려 봄 — 모두 최대까지 쌓이고, 조건이 서면 AUTO는 공격마다 연달아
  (瑕光·塞雷娅 S1 1.2초 간격), MANUAL은 자동 조작 간격(2.2초, `BLOCK_SKILL_TICK`)으로 쌓인 만큼 쓴다. 공격 SP 스킬(华法琳 S1·锏 S2)은 공격이 없으면
  안 쌓이는 것이 맞음. 조건이 사라지면(치료 뒤 아군이 다 참) 남은 충전은 그대로 남는다. 시뮬 수정 없음.
- 확인: `test/render/charge-mark.test.js`(규칙, 실제 전투의 쌓임·연속 시전·목록, 실제 판 경로 至简 S2, interp, 그림 자리·색, 머리 지점). Windows Chrome
  디버그 아레나(2026-10-17): 瑕光·塞雷娅 정예 S1에 충전 2·1을 넣으면 머리 위 노란 고리 안 2·1, 풀어 두면 瑕光은 2 → 1 → 0으로 연달아 쓰고 표식이
  사라짐(塞雷娅는 다친 아군이 없어 2 유지), 오류 0. 고리 회전(2026-10-17): 같은 아레나에서 사리아·블레미샤인 정예 S1 충전 1, 전투를 멈춘 채
  1.25초 간격 세 장 — 고리가 돌고 「1」이 Novecento 글꼴로 보임, 오류 0. 숫자 높이: 4배 화면에서 숫자 중심이 고리 중심보다 8px(수정 전) → 1.5px(수정 뒤, 약 0.8단위) 위. [화면 미확인: 공식 녹화와 높이·회전 대조]

## 선택을 놓으면 단축키도 놓음 (2026-10-17, 플레이어 제보, 관리자 결정)

- 제보: 「기물을 팔 때 X 단축키가 안 먹히고, 다시 누르면 다른 오퍼레이터가 팔린다」. 撤退·出售 단축키(Q·X, upstream #114)는 마우스 아래 기물이
  아니라 **선택한**(탭한) 기물에 작동한다(`screens/game.js` keydown → `L.sel`). 그런데 선택이 남아 있어도 표시는 언더프레임의 작은 마름모뿐이라,
  Esc로 카드를 닫거나 필드 밖(채팅, 플레이어 목록 등)을 눌러 「선택을 놓았다」고 여긴 기물이 그다음 X에 팔렸다. 아무것도 선택하지 않고 마우스만
  올린 채 누른 X는 아무 일도 하지 않는다(그대로).
- 관리자 결정: 선택을 놓으면 마지막으로 선택된 기물도 지운다. 선택이 풀리는 곳:
  - 필드를 누름(전부터): 같은 기물을 다시 탭하면 해제, 다른 기물을 탭하면 그 기물로, 빈 칸이나 오른쪽 클릭이면 해제.
  - Esc: 카드·팝업 같은 것을 닫을 때 선택도 함께 풀고, 닫을 것이 없으면 선택만 푼다.
  - 필드 밖을 누름: 채팅, 플레이어 목록, 위쪽 줄 등. 선택이 남는 곳은 그 기물의 언더프레임(撤退 / 出售 / 销毁 단추), 그 기물의 카드(맹약 칸 등),
    대화 상자(销毁 확인)뿐(`.uframe, .dpanel, .modal`).
- 공식: 이 규칙(선택을 놓으면 단축키도 놓음)은 우리 단축키의 규칙이다. 공식 PC 클라에도 卫戍协议 단축키가 있지만(아래 「적 미리보기 단축키」), 出售(X)가
  선택 해제와 어떻게 맞물리는지는 확인하지 않았다.
- 확인: `test/ui/select-letgo.e2e.test.js`(목업 판, DOM 필드: Esc 뒤·채팅을 누른 뒤 X는 아무것도 팔지 않음, 카드의 맹약 칸을 눌러도 선택이 남아 X가
  그 기물만 팖, 언더프레임 出售; 수정 전 코드에서는 실패). Windows Chrome 목업 판 3D 필드에서도 같은 결과(선택 → X 판매, 채팅을 누름·Esc 뒤 X 무반응).
  [화면 미확인: 실제 서버 판]

## 적 미리보기 단축키 (2026-10-24, 관리자 요청)

- 요청: 「적 미리보기 단축키를 넣고, 설정창에서도 편집 가능하게」. 적 미리보기 = 위쪽 줄 오른쪽 🔍▶▶(휴식 기간에 카메라를 적 미리보기 구역으로
  옮기고, 거기서 다시 누르면 돌아옴, `ui/hud.js checkButtons`).
- 공식: 공식 표 `display_meta_table.pcKeyData`의 `keySettingData.autoChess`(이름 「卫戍协议」, `gameModeTag` autochess)에 단축키 7개가 있고,
  그중 `autochessViewEnemy` 「查看敌人」 기본 W(`alphaW`, 다시 지정 가능). 공식 클라에서 확인: HUD 프리팹
  `autochess_hud_panel/player_info_view/btn_check_enemy`의 가상 버튼 설정(`KeyBoardVirtualButtonConfig` groupId `autoChess` · funcId
  `autochessViewEnemy`)이 이 키를 그 버튼 누름으로 바꾼다 — 우리 오른쪽 🔍와 같은 버튼이다.
- 구현: 다시 지정 가능한 동작 `viewEnemy`(`gameLogic/shortcuts.js HOTKEY_ACTIONS` 맨 끝, 기본 `KeyW`), 설정 → 단축키 탭에 「查看敌人」(ko 적 미리보기)
  한 줄. `screens/game.js` keydown: 미리보기 중이면 돌아오고, 아니면 버튼을 누를 수 있을 때(`penAvail`: 휴식 기간, 보드 화면이 있음)만 옮긴다 —
  버튼과 같은 동작이고, 회색일 때(전투 중 등) 키는 아무것도 안 한다. 대화 상자·本局信息 서랍 뒤에서는 다른 단축키처럼 막힌다(`shortcutBlocked`).
  🔍 툴팁 끝에 지금 키(「다가오는 적 보기 · W」).
- 저장된 키 배치(0.2.0부터 `sp.pref.settings.keys`)에는 `viewEnemy`가 없다: 기본 W가 비어 있으면 W, 플레이어가 W를 다른 동작에 줬으면 비어 있는 첫
  키(A부터)를 준다(`LATER_ACTIONS`) — 두 동작이 한 키를 나누면 전체를 기본값으로 되돌리는 기존 규칙 때문에 플레이어의 배치가 지워지지 않게.
- 공식 기본값(`pcKeyData`)과 우리 기본값 — 관리자 결정 2026-10-24 「공식대로 수정, 없는 것도 추가」로 같게 맞춤:

  | 동작 | 공식 funcId · 이름 | 공식 기본 | 우리 기본(전 → 지금) |
  |---|---|---|---|
  | 갱신 | `autochessRefresh` 刷新 | D | R → D |
  | 동결 | `autochessFreeze` 冻结 | S | F → S |
  | 승급 | `autochessLevelUp` 升级 | G | D → G |
  | 상점 펼치기/접기 | `autochessShop` 调度中心 | A | (없음) → A |
  | 준비 완료 | `autochessReady` 准备就绪 | C | Space → C |
  | 판매 | `autochessSale` 出售 | X | X |
  | 적 미리보기 | `autochessViewEnemy` 查看敌人 | W | W |
  | 퇴각 | 일반 전투 묶음 `retreatChar` 撤退干员 | Q | Q |
  | 일시정지(단독) | 일반 전투 묶음 `pauseBattle` 暂停 | Space | 준비 키 겸용 → 따로 Space |

  설정 줄 순서도 공식 순서(卫戍协议 묶음 7개 → 퇴각 → 일시정지, `HOTKEY_ACTIONS`). 퇴각·일시정지는 卫戍协议 묶음이 아니라 일반 전투
  묶음(`normalBattle`)에 있어 공식 卫戍协议 안에서도 먹히는지는 모른다 — 우리는 전부터 있던 두 키를 그 기본값으로 둠 [ASSUMED].
- 상점 키(`shop`): 프리팹에서 상점 접기(`btn_close`)·펼치기(`btn_open`) 두 버튼에 붙어 있다 → 우리 상점 줄의 收起 / 展开商店과 같은 상태(`collapsed`)를
  뒤집는다. 상점 줄이 보일 때만(`showShop`), 적 미리보기 중에는 안 함(미리보기가 상점을 따로 접어 둠). 두 단추 툴팁·`aria-keyshortcuts`에 지금 키.
- 일시정지 키(`pause`): 예전에는 준비 키가 단독 전투 일시정지를 겸했다. 이제 따로 — 일시정지 단추 툴팁도 이 키. 휴식 기간에 누르면 아무 일도 없다.
- 옛 저장 배치: 예전 기본값(R·F·D·Q·X·Space, 적 미리보기 W는 있어도 됨)을 그대로 저장한 배치는 한 번도 안 바꾼 것으로 보고 공식 기본값으로 바꾼다
  (`OLD_DEFAULTS`). 직접 바꾼 배치는 그대로 두고, 새 동작(적 미리보기·상점·일시정지)만 기본 키가 비어 있으면 그 키, 아니면 A부터 빈 첫 키
  (예: 준비를 Space로 둔 옛 배치 → 일시정지는 빈 키).
- 확인: `test/ui/feedback5-hotkeys.test.js`(기본값·저장된 옛 배치·game.js 연결), `SP_E2E` `test/ui/hotkeys.e2e.test.js` 2/2(Windows Chrome,
  설정 줄 10개). 공식 기본값으로 바꾼 뒤 실제 단독 판: A → 상점 접힘 → A → 펼침, 휴식 기간 Space 무반응, C → 남은 자금 확인 → 준비·전투,
  전투 중 Space → 일시정지 → Space → 재개. 실제 단독 판(Windows Chrome 1920×1080, 한국어, 3D 보드): 휴식 기간 W → 미리보기(`.gtop.is-pen`, 오른쪽 버튼 회색) → W → 보드,
  툴팁 「다가오는 적 보기 · W」, 설정 단축키 탭에 「적 미리보기 W」.

## 8인 협동 모드 화면 (관리자 결정 2026-10-16·2026-10-19·2026-11-01, 공식에 없는 기능)

규칙·수치는 `sim.md` 「8인 협동 모드」. 공식 화면은 4명까지라 아래 배치는 모두 **[추정]**이고, 클라우드에서 짜서 화면 확인을 못 했다
(**[화면 미확인]** 전부 — 로컬 Windows Chrome에서 1920×1080·1280×720·휴대폰 가로로 볼 것).

- **로비**: 「01 시뮬레이션 방식」 제목 줄 오른쪽 끝에 「인원 4인 | 8인」 스위치(02 줄의 「규칙」과 같은 모양·자리, `lobby.size`에 기억; 툴팁에 8인
  규칙 요약; 관리자 결정 2026-10-19 — 처음의 카드 아래 줄은 「방 참가」를 밀어 옮김, 카드 안 안과 비교 시안을 보고 고름). 단독 시뮬레이션에서는 고를 것이
  없어 스위치를 감추되 자리는 남김(`visibility: hidden`, 관리자 결정 2026-10-23; 처음에는 4인에 잠그고 8인에 자물쇠) — 줄 높이가 늘 같아 두 열의 카드가 같은 높이에서 시작.
  8을 고르면 `room.create`·`room.queue`에 `size: 8`(`screens/lobby.js sizeFields`, 단독은 없음), 카드 문구가 8석 기준(「최대 박사 7명과…」「박사
  5–8명이면 시작 · AI 팀원 없음」「사람만 매칭 · 8명이 모이면 시작」), 툴팁 「…상점 풀·적 수치·연합 방어 인원은 시작 인원에 맞춰집니다」, 만들기 안내
  「만든 뒤 친구를 초대하세요(박사 5–8명)」(2026-11-01부터; 그 전엔 8석을 다 채워야 시작). 매칭에서는 스위치 옆에
  크기별 대기 인원(고른 규칙의 합), 규칙 스위치·난이도 카드의 대기 인원은 고른 크기의 대기열(`lobby.queueCounts` `counts8` → store `ui.queueCounts8`).
  커스텀 요약·설정 창은 8인 공식 밴과 비교(2026-10-22부터 4인과 같은 난이도별 표). 규칙 모드 셋은 크기와 따로 고름(매칭은 클래식·캐주얼).
- **대기 창**(`ui/matchQueue.js`): 8인 대기열의 메시지는 `size: 8`(store `ui.queue.size`), 창 제목에 「8인 연합」, 「대기 중인 박사: n/8」 「박사 8명이
  모이면 시작합니다」 「5명 이상 모이면 투표로 바로 시작할 수 있습니다」.
- **바로 시작 투표**(관리자 결정 2026-11-02, 규칙 `sim.md` 「8인 협동 모드」): 8인 대기열에 5명 이상이면 대기 창(혼자 대기)과 방 아래 줄의 상태 줄(방째 대기,
  `screens/room.js`)에 「바로 시작 제안」(`room.queueVote`, `canProposeStart`). 투표는 수락 창 자리의 「바로 시작 투표」 창(`room.matchFound`의 `vote`):
  제안자 이름, 「찬성 n · 반대 n / 인원」, 「찬성이 5명 이상이면 찬성한 박사끼리 시작하고, 나머지는 매칭을 계속합니다」, 15초 카운트다운, 「계속 기다리기」 ·
  「찬성 · 시작」(답한 뒤에는 「찬성함/계속 기다리기로 함 · 다른 박사의 투표를 기다리는 중…」). 끝난 뒤 남은 사람에게 토스트 — 「찬성한 박사 n명이 먼저
  시작했습니다. 매칭을 계속합니다」(`vote: 'started'`)·「찬성이 5명이 안 되어 매칭을 계속합니다」(`'failed'`). 소리는 그룹 수락 창과 같음
  (`queueCue`: 처음 `room.matchFound`에 matchSucceed, 대기열로 돌아오면 matchFail) [화면 미확인].
- **방**(`screens/room.js`): 연합 방의 아래 줄 「규칙」 스위치 오른쪽에 「4인 | 8인」 스위치(`room.setSize`, 관리자 결정 2026-11-02; 로비의 인원
  스위치와 같은 모양): 방장만 누르고 매칭 중엔 잠김, 다른 사람에겐 툴팁에 「생성자가 설정」. 자리에 5명 이상 앉아 있으면 「4인」이 잠기고 툴팁에
  「자리에 5명 이상 앉아 있으면 4인 연합으로 바꿀 수 없습니다」. AI 팀원이 있는 4인 방을 8인으로 바꿀 때는 「AI 팀원 {n}명이 빠집니다」 확인 창을 먼저
  띄운다(Windows Chrome 2026-11-02 — 1920·1280·휴대폰 가로 844×390, 방장·손님 툴팁). 8석을 4석씩 두 줄(`.seats--8`: 카드 높이 반, 초상·글자 축소), 제목 옆 「8인 연합」 태그. AI 추가 단추·「AI 팀원 마지막
  선택」 없음, 빈자리는 「빈자리」. 박사가 5명(`LARGE_MIN_PLAYERS`) 앉기 전 방장의 「시뮬레이션 시작」은 잠기고 상태 줄·툴팁 「8인 연합은 박사 5명
  이상이 앉아야 시작할 수 있습니다」(서버 `SEATS_OPEN`과 같은 문구, 관리자 결정 2026-11-01) [화면 미확인]. 초과 시간 경고의 초당 LP는
  `m.public.overtimeDrain`(8석 판, 시작 인원의 값)을 먼저 읽는다(`ui/gameLogic/matchStatus.js overtimeDrainPerSec`). 「빈자리 매칭」은 준비 조건만 보고(빈자리가 있어야 하므로) 8인 대기열 인원을 배지로, 매칭 중 상태 줄
  「대기 중인 박사: n/8」.
- **본판**:
  - 왼쪽 플레이어 목록: 5명 이상이면 `is-8` — 공식 그림 모양은 단위(`--u`)를 0.6배로 줄여 초상 48·간격 10(8줄이 위 줄과 상점 줄 사이에 들어감),
    기본 모양은 초상 0.44rem·간격 0.05rem.
  - 좌석 색: 5–8번 좌석에 장미·라임·파랑·주홍(`components.js SEAT_HUES`, 앞 넷은 그대로). 결산 그래프 색: 기본 넷 + 보라 다음에 라임 `#a3e635`·분홍
    `#e88fd0`(기본 넷·보라와 OKLab ΔE ≥ 15), 밝은 회색이 마지막 — 진영 없이 8명이 다 다른 색(`gameLogic/resultCharts.js`).
  - 전략 선택 순서 열: 5명 이상이면 이름 카드를 줄임(카드 높이 0.62rem·초상 0.42rem — 1600×900에서 8줄이 단추 위에 들어감, 칸 넘치면 줄 목록이 스크롤).
  - 기변 선택: 카드 12장은 4열 × 3줄(`spov__grid--12`; 공식 모양은 카드 그림 그대로 단위만 줄여 `min(0.64 × UI 단위, 0.08vh)`), 결정 순서 8명은 줄바꿈.
    카드 정리(`gameLogic/draft.js normalizeSp`)는 12장까지 그대로 넘김(처음엔 6장에서 잘라 8인 판의 7–12번째 카드가 안 보였음, 2026-10-22).
  - 작전 끝난 뒤 팀원 진행: 5명 이상이면 끝난 사람을 「작전 종료 n/N」 한 알약으로 접고 아직 싸우는 사람만 하나씩(`combatHud.js progressRows`).
  - 최종 공세 진입(`battleArt.js BossPrepare` multi): 5명 이상이면 앞 넷은 가운데 고리 왼쪽, 나머지는 오른쪽에 좌우 대칭(LP 판도 뒤집음; 관리자
    결정 2026-10-16 「왼쪽 4명 / 오른쪽 4명」). in_01은 고리를 화면 가운데에, in_02에서 팀이 0.62배로 줄며 왼쪽으로 가 오른쪽 열이 리더 그림 왼쪽에서
    끝남(`@keyframes bbp-team8`).
  - 결산: 카드 등장 지연을 9번째 자식까지(목록은 원래 스크롤), 칭호 6종이라 두 명은 칭호 없음(빈 칸, 그대로).
- 그대로 둔 것: 관전 ‹ › 전환(한 칸씩; 왼쪽 목록에서 바로 고를 수 있음), 결산 대미지 표 10·연합 방어 표 8(「전부 보기」 있음). 29·37열 넓은 필드의
  시점 단추는 도우미마다 절반 하나 + 가운데 全景(`render.md` 「8인 넓은 연합 방어 필드 그리기」).
- 확인: `test/ui/eight-player-ui.test.js`(로비 `size` 필드, 대기 창 크기·`counts8`, 8석 방의 좌석·시작·빈자리 매칭·AI 없음, 좌석 색 8개, 결산 색이
  진영 없이 8개·무작위 진영 배치 400개에서 겹침 없음, 진행 목록 접기, 본판 클래스, en·ko 문구).

## 오퍼레이터 구성 기본 스킬·모듈 (2026-10-22, 관리자 결정)
- 오퍼레이터 구성(干员调配)의 기본 선택을 공식 기본값(`defaultSkillIndex`·`defaultUniEquipId`) 대신 이렇게 둔다: **그라벨(砾) S1·모듈 없음**,
  **스와이어 디 엘리건트 위트(琳琅诗怀雅) S1**(모듈은 공식 기본 그대로). 이격 이그제큐터(圣约送葬人)는 공식 기본이 이미 S2라 그대로.
- 규정(act3autochess, 2026-11-14 관리자 결정): **그레이 더 라이트닝베어러(承曦格雷伊) S1**, **오올헤약(霍尔海雅) S1**, **지마 더 레이징 타이드(怒潮凛冬) S3**,
  **폰사이러스(青枳) S2**, **만트라(真言) S1**, **프로스트리프(霜叶) S1**, **실버애쉬 더 레인프로스트(凛御银灰) S2**(모듈은 모두 공식 기본 그대로), **그라벨(砾) 모듈 없음**(규정 기물 `chess_char_2_06_a`, 스킬은 공식 기본 S1 그대로).
  기본값은 시즌 자료에 있다: `tools/build-data.mjs LOADOUT_DEFAULTS`(시즌별, 일반 chess id + charId)가 그 시즌 일반 기물 기록의 `loadoutDefault`로
  적고(시즌마다 같은 chess id에 다른 오퍼레이터가 오므로 — 규정의 `chess_char_2_12_a`는 그라벨이 아니라 쿠오라(蛇屠箱) — 항목의 charId가 기록과 다르거나
  고를 수 없는 스킬·모듈이면 빌드가 멈춘다, 2026-12-03 시즌 정보는 시즌 자료에만), `shared/protocol.js loadoutDeviation`·`loadoutOptions`가 읽는다 — 구성 화면의 「기본」 표시, 저장 때 기본과 같은
  항목 버리기(`checkLoadout`), 경기의 전투 입력(`resolveLoadout`: 따로 고르지 않은 플레이어와 AI 팀원)이 모두 이 기본을 따른다.
- `data/chess.json`(`skill`·`module`·`stats`)과 키트의 기본 스펙은 공식 그대로다: sim은 고른 스킬·모듈을 명시적으로 받고, 공식 기본(그라벨 S2·모듈,
  스와이어 디 엘리건트 위트 S2)은 고를 수 있는 선택으로 남는다. 데이터의 기본을 바꾸지 않은 까닭: 키트는 데이터 기본 스킬을 `skill`, 나머지를
  `skills` 맵으로 쓰고, 소환물 표(`tokens.json`)도 기본 스킬이 만드는 소환물에서 시작한다(스와이어 디 엘리건트 위트 S2의 香槟炸弹).
- 이미 저장된 구성 중 그라벨 S2+모듈·스와이어 디 엘리건트 위트 S2는 예전엔 기본이라 저장되지 않았으므로, 이제 새 기본(S1)으로 열린다.
- 테스트 `test/ui/loadout.test.js` 「loadoutDefault」·「loadoutDefault across seasons」(모든 시즌의 기물을 훑어 기본이 제 기록에만 붙는지, 두 시즌 2·8개),
  `test/match/loadout.test.js`, `test/sim/loadout.test.js`(로비 기본 = 기록 기본, `loadoutDefault`만 예외).
  재발 방지: 원인 제거 — 시즌들이 같이 쓰던 chess id 열쇠 표가 없어지고 각 시즌 자료가 제 기본을 들고 있음; 남의 오퍼레이터를 적은 항목은 `tools/build-data.mjs applyLoadoutDefaults`가 멈춤.

## 아직 키트가 읽지 않는 모듈 (관리자 요청 2026-12-02, 임시)
- 2026-12-02 공식 표 갱신(클라 2.8.01)으로 정예 르무엔(`uniequip_003_lemuen`)과 정예 쏜즈 더 로드스타(`uniequip_003_thorn2`)에 새 모듈이
  하나씩 생겨 두 시즌 오퍼레이터 구성의 모듈 선택지에 나타났지만, 그 키트(`op-lemuen.js`·`op-thorn2.js`)는 그때
  이 모듈을 읽지 않아 골라도 전투에서 달라지는 것이 없다. 그래서 화면에서만 빼 둔다: `public/js/ui/loadoutModel.js MODULES_PENDING_KIT`(id 목록
  한 곳)를 목록 보기·카드 보기의 빠른 설정·상세의 모듈 칸이 모두 거치고(`chessOptions`·`effectiveChoice`·`setChoice`), 이미 저장된 그 선택은
  기본 모듈로 열리며 서버로 보내지 않는다(`sanitizeEntries`). 「고를 수 없음」 꼴을 새로 그리지 않고 선택지에서 뺀 것은 모듈 칸에 비활성 표시가
  따로 없어서다. 서버 검증(`shared/protocol.js loadoutOptions`·`checkLoadout`)은 그대로 받아 준다 — AI 팀원은 구성을 보내지 않아 늘 기본 모듈이다.
- 2026-12-03 두 키트가 새 모듈을 읽어(`docs/rules/diy.md` 「쏜즈 더 로드스타·르무엔 새 모듈」) 목록은 비었다 — 다음 표 갱신에서 키트가 아직 읽지 않는 모듈이 생기면 다시 넣는다.
- 키트가 그 모듈을 읽게 되는 커밋에서 목록의 id를 지운다. 재발 방지: `test/ui/loadout.test.js` 「MODULES_PENDING_KIT」(두 시즌의 모든 기물을 훑어
  목록의 모듈이 화면 선택지에 없고 저장·전송되지 않으며 서버는 여전히 받는지; 키트 파일이 그 id를 적으면 목록에서 지우라고 실패).

## 채팅 메시지 시각 (2026-11-21)

- 대기실과 경기 중 채팅 패널에서 각 메시지 오른쪽에 서버가 기록한 메시지 시각 기준의 경과 시간을 표시한다. 30분이 지나면 보낸 시각으로 바뀐다.
  마우스를 올리거나 Tab으로 초점을 맞추면 게임 언어와 브라우저 시간대에 맞춘 정확한 날짜와 시각을 볼 수 있다.
- 경기 중 「최근 메시지 3개 항상 표시」를 켜면 채팅 버튼 위에 30분 미만인 최근 메시지를 최대 세 개까지 경과 시간과 함께 표시한다.
  30분이 된 메시지는 자동으로 사라진다. 정확한 날짜와 시각은 패널을 열어 확인한다.
- 설정 → 채팅 알림 → 「채팅 시간 표시」로 대기실·경기 중 채팅창과 고정 메시지의 시간 표시를 즉시 켜거나 끌 수 있다.
  기본값은 켜짐이며 선택은 이 브라우저에 저장한다(`sp.pref.settings.chatShowTime`). 고정 메시지는 시간 표시 설정과 관계없이 30분 뒤 사라진다.
- 근거는 `room.chat`과 `room.chatlog`의 서버 메시지 시각(`at`)이다. 30분 기준은 이 포크 채팅 UI의 표시 규칙이다.
  재발 방지: `test/ui/chat-scroll.e2e.test.js`(실제 경기의 시간 표시, 툴팁, 30분 경계)와
  `test/local-patch.test.js`(고정 메시지 필터).

## 채팅 최근 3줄 고정 표시 (2026-10-22, 관리자 결정)

- 공식에 없는 기능(우리 채팅). 설정 「聊天提示」 절에 「常驻最近 3 条消息」(최근 메시지 3개 항상 표시, PIN RECENT) 스위치, 기본 꺼짐
  (`ui/gameLogic/settings.js chatPinRecent`). 켜면 판 중(브리핑·드래프트·결과 화면 포함, `GameChat`) 채팅을 닫아 둔 동안 채팅 버튼 위에
  30분 미만인 최근 채팅이 최대 3줄 보인다(`ui/chat.js pinnedLines`). 떠오르는 새 줄(6초 뒤 사라짐)과 같은 자리를 쓴다
  (`css/chat.css .gchat__pop.is-pinned`).
- 내 줄과 입장 때 받은 이전 기록도 시간 조건을 충족하면 표시한다. 맹약 선택 알림 줄은 빠진다. 스위치가 켜져 있으면 6초짜리
  떠오름은 쓰지 않는다(새 줄이 곧 고정 3줄에 들어가므로). 읽음 표시는 그대로: 고정 줄을 본 것은 읽음으로 치지 않아 버튼 배지가 남는다.
  방 화면 채팅(`RoomChat`)은 펼침/접힘뿐이라 바뀌지 않는다.
- 문구: `en.json`·`ja.json`·`zh-TW.json`·`ko/ui.json`(→ `ko.json`).
- 확인: `test/local-patch.test.js` 「chat: … pinnedLines …」, `test/ui/gameLogic.test.js` 「sanitizeSettings」, `test/ui/settings-sections.test.js`
  (스위치가 「聊天提示」 절 안). 화면: 관리자가 로컬에서 확인(2026-10-22).

## 채팅 차단 (2026-11-18, 관리자 결정)

공식에 없는 기능(우리 채팅). 채팅으로 분란을 일으키는 사람을 막는 세 겹이다. IP만으로 막으면 통신사 공유 주소(CGNAT)를 쓰는 휴대폰
사용자가 함께 막히므로, 서버 차단의 기준은 브라우저 ID이고 IP는 보조 신호로만, 하루 동안만 쓴다.

- **개인 차단**(`ui/chat.js` 「Blocking」): 채팅 로그에서 남의 줄을 누르면(이름만이 아니라 줄 전체 — 휴대폰 터치 대상, 글자를 끌어 고르는
  동작은 제외) 그 줄 아래에 「屏蔽 {name}」(ko 「{name} 차단하기」) 단추가 열린다. 차단하면 그 사람의 줄이 로그·떠오르는 줄·고정 3줄·안 읽음
  수·알림음에서 빠지고, 첫 줄이 있던 자리에 「已屏蔽 {name}（{n} 条）· 解除屏蔽」(「{name} 님을 차단했습니다 (n줄) · 차단 해제」) 한 줄만 남는다.
  새로 말해도 이 줄은 하나로 유지되고 줄 수만 는다. 내 화면에서만 적용되고 상대에게는 알리지 않는다. 그 방에 있는 동안 유지되며
  (탭의 sessionStorage `sp.chatBlocked`에 방 코드와 함께 둠), 새로고침해도 같은 탭이면 남는다.
- **기록 고지**: 방에 들어오거나 다시 연결해 지난 대화를 받으면, 그 뒤에 본인에게만 보이는 ⓘ 줄 「聊天内容会在服务器保存 15 天。」
  (「채팅 내역은 서버에 15일 동안 보관됩니다.」)이 붙는다(`logEntries`, store.chat `noticeAfter`; 서버로 가지 않음). 로그 맨 위에
  고정하는 안은 대화가 많은 방에 나중에 들어온 사람이 못 보므로 버렸다.
- **브라우저 ID**(`server/local-moderation.js`): 서버가 서명한 `<id>.<발급 시각>.<MAC>`를 `welcome.bid`로 주고, 페이지는 localStorage `sp.bid`에
  두었다가 매 `hello.bid`로 돌려보낸다. 서명이 맞지 않거나 없으면 새로 발급한다. 시크릿 창·사이트 데이터 삭제·다른 브라우저는 새 ID가 되며,
  이를 막는 장치(새 ID의 채팅 유예 등)는 두지 않는다(관리자 결정). 브라우저 지문은 쓰지 않는다(같은 기종 휴대폰끼리 겹침, 관리자 결정).
- **로그**: 연결의 첫 hello마다 `[id] <playerId> b=<id> net=<네트워크 키> "<이름>"`, 채팅 줄마다 `[chat] <방> <playerId> b=<id> "<이름>": "<글>"`,
  사람이 협동 방에 들어갈 때마다 `[room] <방> <playerId> b=<id> net=<네트워크 키> <경로> "<이름>"`(경로: `created` 방 만들기 · `joined` 입장 ·
  `spectating` 관전석 · `reserved` 예약한 자리 · `matched` 빠른 매칭, 관리자 결정 2026-11-18 — 문제가 된 방의 사람들을 방 코드 하나로 찾는다).
  솔로 방은 채팅도 다른 사람도 없으므로 남기지 않는다(관리자 결정 2026-11-18).
  운영 서버는 이 줄들을 15일 동안 보관한다(관리자 결정 2026-11-18, 처음 30일에서 줄임). 차단된 사람은 예외다(관리자 결정 2026-12-28, 차단 근거를
  남기려고): 그 사람이 채팅한 방의 대화 전체(다른 사람의 줄 포함)와 본인의 접속·입장 줄을 차단이 이어지는 동안, 그리고 끝난 뒤 90일까지 보관한다.
  위 기록 고지의 문구는 그대로 둔다(같은 결정).
- **채팅 차단**(채팅만, 관리자 결정): 차단 목록 `bans.json`(폴더는 `SP_BAN_DIR`, 없으면 `SP_MODERATION_DIR`)에 `chat`으로 적힌 브라우저 ID의 채팅은 그림자 처리된다. 보낸 사람(같은 브라우저의
  다른 세션 포함)에게는 평소처럼 보이고 다시 받는 기록에도 있지만, 다른 사람에게는 가지 않는다. 방 입장과 게임은 막지 않는다. 서버는 파일이
  바뀌면 10초 안에 다시 읽으므로 재시작이 필요 없다. 두 배포 칸이 같은 폴더를 쓴다. 게임 서버는
  목록을 읽기만 하고, 자기가 본 차단된 브라우저의 네트워크는 `SP_MODERATION_DIR/ban-nets.json`에 따로 적는다(목록을 쓰는 쪽을 운영 도구 하나로).
- **같은 네트워크 따라가기**: 차단된 브라우저가 나타난 네트워크 키(IPv4 주소 또는 IPv6 /64)를 시각과 함께 적어 둔다. 차단 뒤에 발급된
  ID가 그 키에서 마지막 목격 후 24시간 안에 채팅하면 그 ID도 그림자 처리하고 `[mod] net mute` 줄을 남긴다(사이트 데이터를 지운 같은 사람일 가능성이
  큼). 차단 전부터 있던 ID — 같은 통신사 주소 뒤의 다른 사용자 — 는 건드리지 않는다. 같은 주소에서 차단 뒤 처음 들어온 다른 사람이 하루 동안
  함께 막힐 수 있으며, 관리자가 그 ID를 `allow`에 넣어 풀 수 있다.
- **공유 주소에서는 따라가지 않음**(2026-11-18, 관리자 결정 「자동 판별로」): PC방·회사·학교·휴대폰 통신사 공유 주소에서 처음 온 다른 사람이 함께
  막히지 않도록, IPv4 키가 공유 주소이면 따라가기를 하지 않고 `[mod] shared net=<키> (<이유>): no follow-up …` 줄만 남긴다. 공유 주소는 셋 중
  하나다. ① **셈**: 지난 24시간 그 키에서 서버가 본 서로 다른 브라우저 ID(차단된 ID는 빼고)가 `SHARED_IDS` = 3개를 넘음(관리자 결정 — 가족이
  같이 쓰는 집은 대개 단독으로 남음). 셈은 `identify` 때 서버 메모리에 하고 24시간이 지나면 버리며, 넘은 때 `[mod] shared net=<키>: n browser ids`
  줄을 남긴다. 두 배포 칸은 따로 세는데, 이 때문에 판단이 보수적으로 될 뿐이다. ② **휴대폰 통신사 대역** `MOBILE_V4`: 출처는 나무위키 「통신사 IP」의
  「목록」 절(2026-11-09 판)이고, 대역마다 소유 기관을 KRNIC WHOIS로 확인했다(2026-11-18). SK텔레콤은 가정 유선이 없어(유선은 SK브로드밴드)
  모두 넣었다. KT·LG U+는 할당 안에 유선과 모바일이 섞여 있어 목록이 모바일 데이터로 적은 블록만 넣었고, 125.188(WHOIS상 LG 파워콤 Xpeed,
  가정 유선)·61.43(3G 종료)·211.235(WHOIS 기록 없음)는 뺐다. 대역을 잘못 넣으면 그곳에서 따라가기를 놓칠 뿐 남을 막지는 않으며, 휴대폰은
  비행기 모드만 켜도 주소가 바뀌어 따라가기가 원래 잘 듣지 않는다. ③ **차단 파일의 `shared` 목록**(IPv4 CIDR): 배포 없이 대역을 더할 때 쓰며,
  10초 안에 다시 읽힌다. IPv6 /64는 가입자 한 명의 것이라 공유로 보지 않는다. 공유 주소에서 차단된 사람이 사이트 데이터를 지우고 오면 놓치고,
  자기 집에서 데이터를 여러 번 지워 집 주소를 공유로 만들 수도 있다. 이 놓침은 받아들였다(관리자 결정 — 운영자가 로그를 보고 새 ID를 직접 차단).
- 재발 방지: `test/local-moderation.test.js`(서명·발급, 차단·네트워크 따라가기·하루 만료·allow, 공유 주소 셈·하루 뒤 초기화·통신사 대역·`shared`
  목록·IPv6 제외, 실제 서버에서 그림자 줄이 방·늦게 온 사람·기록에 가지 않음, 차단 줄·고지 위치). 화면: [화면 미확인] 관리자가 로컬에서 확인.

## 브라우저 밴과 IP 밴 (2026-12-23, 관리자 결정)

공식에 없는 기능. 채팅 차단과 같은 목록(`bans.json`)의 다른 종류이고, 게임 서버 접속 자체를 막는다(방, 솔로, 관전 모두).

- **브라우저 밴**(`browser`): 브라우저 ID가 기준이고 「채팅 차단」의 같은 네트워크 따라가기와 공유 주소 예외를 그대로 쓴다. **IP 밴**(`ip`): 네트워크 키
  (IPv4 주소 또는 IPv6 /64)를 쓰는 모두를 막고, `allow`에 적힌 브라우저 ID만 지나간다. `allow`는 자기 자신에게 걸린 밴은 풀지 않는다.
- **막는 때**: `hello`마다, 세션을 만들거나 이어 주기 전(`server/net.js onHelloMsg`). 거절된 페이지는 브라우저 ID를 받지 않고 공유 주소의 셈에도 들지
  않는다(거절을 되풀이해 집 주소를 공유 주소로 만들 수 없게). 목록이 바뀌면 이미 접속한 사람도 10초 안에 끊는다(`checkBlocks`, 게임 중이어도 바로).
  그 자리는 연결이 끊긴 사람의 자리와 같게 남는다.
- **알리는 것**: 소켓을 4003으로 닫고 이유 칸에 끝나는 시각만 넣는다(영구면 빈 칸). 화면은 「접속이 제한되었습니다」 창 하나(`ui/blockedNotice.js`)로 기간만 보이며,
  **어느 밴인지와 사유는 화면에도 메시지에도 넣지 않는다**(관리자 결정). 「문의하기」는 저장소의 이슈 주소다. 스스로 다시 접속하지 않고, 다시 접속하는
  단추도 두지 않는다(창에도 연결 배너에도; 다른 네트워크로 바꿔 눌러 보라는 뜻으로 읽힐 수 있다). 새로고침하면 다시 확인한다.
- **로그**: 거절은 `[mod] refused <browser|ip|net> b=<id|-> net=<키> "<이름>"`(같은 거절은 10분에 한 번), 끊음은 `[mod] disconnected …`.
- 재발 방지: `test/local-moderation.test.js`(종류, 기간, 따라가기, 거절과 공유 주소 셈, `allow`, 실제 서버에서 끊김·토큰으로 돌아오기 거절·종류가 새지 않음),
  `test/client-static.test.js`(4003 뒤 자동 재접속 없음),
  `test/ui/devices.test.js`(연결 배너가 안 뜸).

## 전투 중 팀원 전장 보기 (2026-10-25, 관리자 결정 「편의 기능으로 지금 시즌에도 적용」)

- 공식 지금 시즌은 자기 일반 전투(各自行动)가 도는 동안 팀원을 못 본다(「当前无法查看」, `docs/research/09-ux-official.md` §6.3). 새 시즌
  위수협의(CN 업데이트 방송에서 소개)는 자기 전투 중에도 다른 전장을 본다 — 공식 지금 시즌과 다르지만 편의 기능으로 모든 시즌에 먼저 켠다.
  팀원 아바타 → 팀원 정보 창의 「前往查看」(아래 「팀원 정보 창」) → 그 전장의 표시 사본, 「返回战场」/자기 행으로 돌아온다. 联防·最终攻势의 ‹ › 절반 전환은
  그대로(다른 조 보스 필드는 아래 2026-11-20 줄).
- 최종 공세·히든 코어에서 다른 조(짝)의 보스 필드도 본다(관리자 결정 2026-11-20 「편의 기능으로 모든 시즌에」, 히든 코어 포함). 공식은 못 본다 —
  활동 설명 「最终攻势中，两名参与者会处于同一个战场，但无法查看另一组队友的战场情况」(최종 공세에서 2인 1조로 같은 전장에 위치하지만, 다른 조의 전장
  상황은 확인할 수 없습니다). 위 각자 행동 풀기와 같은 길: 서버 `watch.js`의 `watch`(서버 계산 판)·`_watchClient` 두 곳의 `other group hidden`
  거절, 클라 `observeTarget`·`gameLogic/watch.js watchTarget`·`public/dev/game-mock.js`의 거절을 없앴다(문구 「无法查看另一组队友的战场」는 언어
  파일에 남김). 다른 조 팀원 행에 前往查看 틀이 붙고(`teamPanel.js` goTag ← `observeTarget`), 누르면 그 보스 필드의 표시 사본, 자기 행 「返回战场」으로
  자기 짝 필드에 돌아온다. 자기 보스 전투는 화면 밖에서 돌고(권한이면 끝까지 돌아 보고, 짝의 표시 사본이면 돌아올 때 따라잡음), 리더 HP 막대·팀
  LP·초과 시간 LP 감소는 원래 매치 전체 값(b.pool·m.public)이라 어느 필드를 보든 같다. 일시정지(단독)는 원래 매치 전체를 멈춘다. 새로고침·재연결
  때 서버가 보던 필드를 다시 보내면 화면이 그것을 보는 필드로 받는다(`resumedWatch`가 최종 공세·히든 코어의 다른 조 보스 필드도 받음). 시험:
  `test/match/runner.test.js` 「watching the other pair's boss field」(실제 g.watch 경로, 화면 밖 자기 보스 전투가 끝까지 돌고 결과가 서버 계산과 같음,
  돌아오기), `test/match/finalAssault.test.js`(서버 계산 판), `test/match/observe.test.js`, `test/ui/uiFixes.test.js`, `test/ui/mock.e2e.test.js`
  「the other pair of the Final Assault may be watched」.
- 「放弃战斗」(전투 포기, `ui/surrender.js`)은 늘 자기 필드를 끝내므로 다른 필드를 보는 동안에는 숨긴다(관리자 결정 2026-11-20): 다른 조 보스 필드,
  각자 행동의 팀원 전투 모두(`screens/game.js` `watchingOther` → `ui/hud.js TopBar`). 자기 짝 필드의 반쪽을 ‹ ›로 보는 것은 자기 필드라 그대로 보이고,
  짝이 낸 포기 투표 띠도 그대로 뜬다. 재발 방지: `test/ui/mock.e2e.test.js` 「the other pair of the Final Assault may be watched」.
- 계산은 브라우저만 한다(관리자 결정 2026-10-24: 보는 전투를 서버가 계산해 보내는 안은 버림). 자기 전투는 화면 밖에서 그리지 않고 계속 돌아
  보고하고(`battle/runner.js`: 권한 전투는 `cur`가 아니어도 매 프레임 진행 — 숨은 탭과 같은 길), 보는 전투는 받은 b.start로 따라잡아 그린다.
  비용은 시뮬 하나 더(틱당 0.01–0.058 ms 측정, 2026-10-15)와 보기 시작할 때의 따라잡기(프레임당 ≤ 240틱), 그리는 양은 그대로.
- 자기 전투가 화면 밖에서 끝나도 화면이 알도록 실행기 `state().mine`(가장 최근 자기 전투 `{ battleId, fieldId, kind, done }`)을 내보내고,
  `game.js localDone`이 그것을 읽는다(대기 띠 WAIT_FINISH·일시정지·`myDone`). 보는 동안 자기 전투 진행(처치/총수, 끝나면 ✓,
  `battle/observe.js ownProgress` → `ui/combatHud.js`): 공식 그림이 있으면 관전 캡션(초록 ob_other) 오른쪽 10 간격에 공식 ob_self 모양 칩
  (`bg_ob_self` + `icon_ob_self` + 「你自己」, 숫자는 금색 숫자 글꼴, `ui/battleArt.js ObInfo own`, 관리자 요청 2026-10-25 「공식 UI와 더 비슷하게」)
  — 공식 지금 시즌엔 없는 칩이라 자리·모양은 [추정]; 그림이 없으면 관전 줄 아래 진행 칸. 위 LP 표시의 −N은 원래 자기 필드 기준이라 그대로 보인다.
- 「返回战场」은 팀 패널 자기 행의 공식 버튼(`btn_return_self`)만 — 하단(관전 캡션 옆·联防 ‹ › 줄)의 「返回战场」 버튼은 없앴다(관리자 결정
  2026-10-25). 관전 중이면 자기 행에 늘 있다(`ui/teamPanel.js` `observe.observing`).
- 서버 `server/match/match/watch.js _watchClient`의 「own battle running」 거절과 클라 `observeTarget`의 「作战中无法查看队友」 거절을
  없앴다(그 문구는 언어 파일에 남김 — 한국어 팩은 지운 항목을 upstream 기계 번역으로 채운다). 보는 중 새로고침·끊김은 원래대로 끊길 때
  서버가 그 필드를 넘겨받는다(takeover) — 다시 들어오면 그 필드는 표시 사본.
- 시험: `test/match/runner.test.js` 「watching a teammate while the own battle runs」(화면 밖 진행·결과가 서버 계산과 같음·`mine`·돌아오기),
  `test/match/observe.test.js`, `test/match/clientCombat.test.js` 「observing」, `test/match/watch-bonds.test.js`. 화면: Windows Chrome
  1920×1080·844×390(2026-10-25, 협동+AI 팀원 2라운드) — 전투 중 「前往查看」, 「你自己」 칸, 화면 밖 자기 전투 끝 → WAIT_FINISH 띠·팀 행 ✓,
  「返回战场」으로 끝난 자기 전장; ob_self 칩·하단 버튼 없앰도 같은 두 크기(진행 중 「자신 0/6」, 끝 「자신 ✓」).

## 라운드 대미지 패널 (2026-10-25, 관리자 결정)

- 공식에 없는 기능(`feat`). 관리자 요청 2026-10-25: 「라운드가 끝났을 때 오퍼레이터별로 넣은 대미지를 보여주는 기능」. 시안 비교 뒤 관리자 결정:
  PC는 자세히(초상·이름·막대·대미지·비율), 휴대폰은 간단(초상·막대·대미지), 설정에서 바꿀 수 있게; 기본은 접힘; 소환물은 소환한 오퍼레이터에
  합산; 연합 방어 전투는 넣지 않음; 내 오퍼레이터만; PC 자리는 오른쪽(시안: 효과 아이콘 줄 아래 칩, 왼쪽으로 패널); 휴대폰은 칩이 상점 「갱신」을
  가려서(시안 1차, 관리자 제보) 팀 초상 줄 아래 칩, 오른쪽으로 패널; 설정에서 끄고 켬; 서버는 라운드마다 대미지만 보냄.
- 화면(`public/js/ui/roundDamage.js`, 계산은 `public/js/ui/gameLogic/roundDamage.js`): 「伤害」 칩(교차한 칼 표시)을 누르면 패널이 열리고, 머리의
  「–」이나 칩으로 닫는다. 열림 여부는 브라우저에 기억(`sp.pref.roundDamageOpen`, 기본 닫힘). 보여주는 값의 우선순위: 이번 라운드의 정산 값
  (`m.roundDmg`) > 전투 단계에서 자기 전투의 실시간 값(「实时」 빨간 점, 칩에도 점) > 지난 라운드의 정산 값(「回合 N」). 자기 전투가 끝나 연합 방어를
  기다리는 동안은 브라우저가 끝까지 센 값(점 없음). 라운드 번호가 지금 라운드나 바로 앞이 아닌 메시지(앞 판의 것)는 보이지 않는다. 줄은 대미지
  순, 1위는 금색, PC 8줄·휴대폰 5줄까지(나머지는 「另外 N 名 · 合计」). 팔린 오퍼레이터는 보드에 없어 줄은 없고 합계에만 든다. 숫자는
  `fmtNum`(설정 「숫자 단위」를 따름). 관전자·설정 끔이면 없음, 첫 정산 전에도 칩 없음.
  - PC 자리: `.gm__effects` 안, 첫 효과 아이콘 왼쪽에 칩, 패널은 칩 왼쪽에 위를 맞춰. 시안의 「효과 줄 아래」는 효과가 쌓이면(최대 10개, 판 후반
    결정 등) 칩이 내려가 「동결」·「갱신」에 닿아서 고정 자리로 옮겼다(구현 중 판단, 관리자 확인 필요). 휴대폰(모서리 도구를 ⋯로 접는 `css/devices.css`와 같은 미디어
    쿼리): `ui/teamPanel.js`의 `after` 칸(팀 목록 아래 칩, 목록 오른쪽에 패널). 모양 「自动」은 이 미디어 쿼리로 자세히/간단을 고른다.
    단독 판은 공식 그림이 있으면 팀 목록을 숨기는데(`css/hud-art.css .team.is-solo`, 공식 단독 화면에 목록 없음) 목록 통째로 숨기면 그 안의 칩도
    사라졌다(관리자 제보 2026-10-25 「모바일에서 칩이 안 보임」) — 목록의 행·바탕만 숨기고 빈 목록을 위쪽(나가기 단추 아래)에 두어, 칩은 그 자리,
    패널은 칩 아래로 연다.
  - 설정 → 화면: 「回合伤害统计」(켬/끔, 기본 켬)·「伤害统计样式」(自动 / 详细 / 简洁, 기본 自动; 끔이면 숨김) — `DEFAULT_SETTINGS.roundDamage`
    / `roundDamageStyle`(`ROUND_DAMAGE_STYLES`).
- 데이터: 합산 규칙은 결산 대미지 탭과 같다(`shared/roundDamage.js foldRoundDamage` — 보드 체스 uid, 보드 소환물 말은 `ownerUid`의 체스, 전투 중에
  생긴 유닛은 결과 `unitStats`의 `ownerUid`; 뒤에 오퍼레이터가 없는 유닛(맹약 소환물)은 아무에게도 안 셈).
  - 서버(`server/match/match/settle.js _sendRoundDamage`, 보스 라운드는 `bossRounds.js`): 라운드 정산마다 사람 플레이어에게
    `m.roundDmg { round, units: [[uid, dmg, heal, 물리, 마법, 트루, 원소], …] }`(자기 전투만, 대미지 순). 플레이어에 남겨(`ps.roundDmg`) 다시 연결·재동기화 때 다시 보낸다
    (`platform.js _resync`) — 정비 중 새로고침해도 지난 라운드가 보임. 봇·관전자에게는 없음. `m.private`에 넣지 않은 까닭: `m.private`는 바뀔
    때마다 통째로 가므로(차분 없음) 라운드에 여러 번 같은 값이 실린다.
  - 트래픽(측정 2026-10-25, 봇 매치 험지 — 사람 자리는 AI 대행, 단독 3판·4인 3판·8인 2판): 메시지 평균 106–116 B·최대 154 B(오퍼레이터 7–10명),
    그 라운드에 서버가 플레이어 한 명에게 보내는 양(평균 35.9 / 50.1 / 69.3 KB, 대부분 `m.private`·`b.start`·`m.public`)의 0.17–0.30%, 한 판
    1인 약 1.4–1.5 KB. 웹소켓 압축은 꺼져 있어 그대로 전송량. 처치·치유까지 실으면 최대 464 B(1% 미만)였으나 패널이 대미지만 써서 대미지만(관리자 결정).
  - 실시간(`public/js/battle/runner.js ownDamage`): 가장 최근의 자기 전투(연합 방어 제외, 화면 밖에서 도는 것 포함)의 내 유닛을 `liveUnitDamage`
    (`ownerUnit`을 보드 uid가 있는 소환자까지 거슬러 감)로 읽고 패널이 같은 규칙으로 합산. 전투 단계 동안 0.5초마다 읽는다(읽기만, 전투를 바꾸지 않음).
  - 보스전 짝의 복제본(제보 2026-11-20, 8인 보스전에서 1위가 오락가락): 보스 필드는 두 명이 함께 쓰고 전투는 좌석이 낮은 쪽 브라우저(authority)가
    돌린다. 짝의 브라우저는 같은 전투를 표시용 복제본으로 돌리고 패널도 그것을 읽는다. 복제본은 서버 시계로 달려서, authority가 서버 시계보다
    늦으면(느린 폰, 백그라운드 탭) 아직 일어나지 않은 몇 초를 미리 보였다. 측정(사람만 8인, authority 시계 0.6배): 복제본은 13초까지 싸웠고
    authority는 8초에 끝났다. 숫자는 정산의 최대 2.5배였고 1위도 바뀌었다. 지연만으로는 갈라지지 않았다(좌석마다 30·150 ms, 정산과 차이 0건).
    고침: 서버가 `b.pool`에 필드마다 authority가 보고한 전투 시각(`gt`, 클라이언트가 돌리는 필드만)을 싣는다. 러너는 복제본을 그 시각 +
    `REPLICA_LEAD_S`(2초, 보고가 도착한 뒤 흐른 시간만큼 늘어 `REPLICA_LEAD_MAX_S` 3초까지)보다 앞으로 돌리지 않는다. 서버가 돌리는 필드(`gt` 없음)는
    전처럼 서버 시계를 따른다. 상한은 authority가 제때 보고하는 동안 걸리지 않게 넉넉히 잡았다. 보고마다 복제본을 멈췄다 풀거나 authority 뒤에
    두면, 다른 필드의 피해(`b.pool` hp)를 authority와 다른 전투 시각에 받아 전투가 다르게 흘렀다(짝의 숫자가 절반까지 어긋남). 그래서
    authority가 느린 판에서도 복제본은 2~3초 앞설 수 있다(정산과 20~50% 차이). 그래서 짝의 패널 숫자는 복제본이 아니라 전투를 맡은 쪽에서
    받는다(다음 항목). 일반 라운드에서는 정산 때 1위가 바뀐 경우가 728번 중 16번이었고, 모두 0.5초 읽기 사이에 들어간 마지막 타격이었다.
    재발 방지: `test/match/runner.test.js`(「REPLICA_LEAD_MAX_S」), `test/match/clientCombat.test.js`(`b.pool` `gt`).
  - 보스전 짝의 패널 숫자는 전투를 맡은 쪽의 것(관리자 결정 2026-12-30): authority가 보스 필드의 `b.progress`에 짝의 유닛별 대미지·치유·유형(`units`,
    `shared/roundDamage.js packUnitDamage`)을 0.5초마다, 바뀌었을 때만 싣고 마지막 보고에는 늘 싣는다. 서버는 정산과 같은 규칙으로 그 사람의
    보드에 합산해 `b.unitDmg`로 넘기고(`bossRounds.js _sendUnitDamage`), 패널은 복제본 대신 그 줄을 보인다(`ownDamage`의 `pairs`). 전투 화면은
    전처럼 앞설 수 있어 패널이 화면보다 늦다. 서버가 돌리는 보스 필드는 서버가 자기 전투의 숫자를 같은 간격으로 보낸다. 재동기화 때는 마지막 숫자를
    `b.start` 뒤에 다시 보내고, 짝이 전투를 넘겨받으면 자기 전투의 숫자를 쓴다. `units`가 없는 옛 화면이 authority면 짝은 전처럼 복제본을 읽는다.
    측정(사람만 4·8인, 시드 5~7, 지연 60 ms, authority 시계 0.6배): 짝의 패널이 authority보다 앞선 표본은 8인 세 판 2705개 가운데 935개에서 0개로,
    보인 숫자는 가장 오래된 것이 1초 전 것이었다. 정산이 도착할 때 짝의 숫자가 정산과 다른 경우는 없었다. 접전이면 마지막 0.5초에 1위가 바뀔 수
    있다. 전송량: 올림 한 번 평균 약 240 B(최대 316 B), 내림 평균 약 240 B(최대 285 B), 한 사람에 초당 0.5 KB 안쪽.
    재발 방지: `test/match/runner.test.js`·`test/match/clientCombat.test.js`(「round damage panel」).
  - 자기 전투를 자기 브라우저가 맡지 않을 때(제보 2026-11-20 「일반 라운드도」): 자기 화면에 머무는 동안은 재접속, 새로고침, 서버 인계(12초 무응답)
    뒤에도 패널 숫자가 정산과 같았다. 같은 spec을 다시 돌리면 같은 전투가 나오기 때문이다. 틀린 숫자는 세 곳에서 나왔다.
    ① 팀원 전투를 보는 중에 자기 전투가 서버로 넘어가면, 화면 밖의 자기 전투가 멈춰 그 순간의 숫자가 「실시간」 점을 단 채 정산까지 남았다.
    보스전 짝(복제본 쪽)이 다른 조의 전투를 볼 때도 같았다. ② 팀원 전투를 보는 중에 새로고침하면 서버가 보던 전투만 다시 보내, 패널이 지난
    라운드의 값을 보였다. ③ 연합 방어 중에 새로고침해도 지난 라운드의 값이었다.
    고침: 러너는 연합 방어가 아닌 자기 전투를 누가 맡았든 화면 밖에서 계속 돌린다(`runner.js ownBattle`, 패널이 읽는 전투와 같은 함수). 다시 동기화할
    때 다른 전투를 보고 있으면 서버가 자기 전투도 `b.start aside`로 보내고, 러너는 화면을 바꾸지 않고 그것을 돌린다(`_sendOwnAside`). 연합 방어
    중의 재동기화는 이번 라운드의 `m.roundDmg`를 보낸다(`platform.js _resync`). 남는 것: 브라우저가 필드 시계보다 많이 늦어 기한(제한 시간 + 15초)에
    서버로 넘어가면, 화면의 전투도 그만큼 뒤에 있어 정산 때 숫자가 뛴다. 재발 방지: `test/match/runner.test.js`(「steps off screen as a display
    replica too」), `test/match/runner-pending.test.js`(「b.start aside」), `test/match/round-damage.test.js`(「a resync while a teammate is watched」).
- 시험: `test/match/round-damage.test.js`(실제 매치 경로 — 클라이언트 전투·서버 전투: 사람에게만 라운드마다 한 번, 최종 공세 라운드 포함, 보드
  오퍼레이터만·한 번씩·대미지 순, 합 ≤ 그 전투의 대미지, 다시 연결 때 재전송; 합산·`liveUnitDamage` 단위), `test/ui/round-damage.test.js`(값 우선순위·
  앞 판 메시지 무시·줄·설정·문구). 화면: 모의 화면(`/dev/game-mock.html` — `m.roundDmg`를 보내고, 모의 전투는 브라우저 시뮬이 아니라
  `ownDamage`를 40초 동안 커지는 값으로 대신함)을 Windows Chrome 1600×900·844×390(2배율) 한국어로: 정비·전투 × 접힘·펼침, 휴대폰 자세히, 설정
  화면 탭; 휴대폰 단독(`&variant=solo`) 칩 y 52–70·패널 그 아래, 휴대폰 칩(y 304–322)이 「갱신」(y 244–274)과 겹치지 않음, PC 칩은 효과 3개·10개 모두 같은 자리(1435–1514, 261–291), 페이지 오류 없음.
  (덤으로 본 것: 효과가 10개면 효과 줄 자체가 「갱신」 아래까지 내려간다 — 이 변경 전부터.) 실제 판(브라우저 시뮬의 실시간 값·연합 방어 라운드·8인
  협동의 긴 팀 목록 아래 칩)은 [화면 미확인].

- **치료 탭과 유형별 막대 (관리자 결정 2026-11-06, 시안 2안)**: 머리의 제목 자리에 「伤害」·「治疗」 탭(고른 탭은 브라우저에 기억, `sp.pref.roundDamageTab`).
  - 대미지 탭: 막대를 피해 유형별로 쌓고(물리·마법·트루·원소, 색은 범례 줄과 같음) 넓이는 오퍼레이터 자기 대미지 안의 비율이다. 유형 값이 없는 보고면 범례 없이 전과 같은 막대.
  - 치료 탭: 치료한 오퍼레이터만, 치료량 순, 초록 막대, 1위 금색 없음. 합계에는 팔린 오퍼레이터의 치료량도 든다.
  - 집계: `u.stats.byType`(`server/sim/damage.js`, `stats.dmg`와 같은 자리에서 같은 값을 더함). 침식 폭발 같은 `elemental`은 원소, 유실(流失)은 트루. 읽기 전용 값이라 전투 결과와 golden은 움직이지 않는다.
  - 브라우저 전투의 보고에도 실린다(`server/sim/spec.js compactResult`, `shared/protocol.js`, `server/match/fields.js`).
  - 트래픽(측정 2026-11-06, 2인+봇 2 협동, 서버 전투 2판 58건, 오퍼레이터 최대 8명): 메시지 평균 221 B·최대 292 B(전: 평균 약 113 B·최대 134 B). 2026-10-25에 「대미지만」으로 줄였던 것을 탭을 위해 되돌렸다.
  - 이 패널은 공식에 없는 기능이다. 근거는 xinhai 포크의 통계 확장(포크의 네 수치 대신 관리자가 고른 2안).
- **초상 칸 (관리자 결정 2026-12-21, 시안 A)**: 줄의 초상은 팀원 정보 창의 오퍼레이터 칸 `autochess_player_detail_chess_item`(초상 56 +
  `char_avatar_frame` 64, 금빛 기물은 #e9871c 틀)을 줄 상자 크기(데스크톱 24·휴대폰 26 `--q`) 그대로 빌린다 — 이 패널은 공식에 없어 칸만 빌림.
  두 곳이 한 규칙(`css/player-detail.css .avfr`, 틀 그림은 `ui/playerDetail.js avatarFrameVar`의 `--pd-frame`; 그림이 없으면 2단위 회색 테)을 쓴다.
  티어 칸·장비 막대·금빛 그라데이션은 넣지 않음(줄이 작고 이 패널의 값이 아님).

## 기물을 고르고 집을 때의 측면 카메라 (2026-11-06, 측면 카메라 2026-11-07, 시즌별 2026-11-11)

- 공식 동작(공식 클라에서 확인, 비공개 녹화와 대조 — 재투영 오차 1~4 px). 관리자 결정 2026-11-07로 옮겼다. 공식 카메라의 `Offset` 노드가 `Placeholders/SideBy`(위치 (−0.75, −0.5, −1.0), Y축 −10°)로 옮겨 가며 돈다(`render/projection.js SIDE_BY`, `Camera.yaw`). 판의 세로축 기준 회전이라 앞뒤로 숙이는 `tilt`와 달리 판이 옆으로 기운다.

  | 상태 | 조건 | 컨트롤러 | `Offset` |
  |---|---|---|---|
  | 상점 열림 / 접힘 | 기본 | `left_shop` / `left_prepare` | 기본 |
  | 기물 고름 | 자기 기물을 탭함 | 그 칸의 x, y + 상점 상태의 높이 z | SideBy |
  | 기물 집음·방향 휠 | 드래그, 합법 드롭의 방향 휠 | 상점 접힘(`left_prepare`) | SideBy |

- **규정에는 측면 카메라가 없다**(관리자 결정 2026-11-11). CN 「규정」 녹화(1920×1080, 오퍼레이터·장비 끌기와 방향 선택 4장)에서 판이 기울지 않고, 같은 전장의 세 장은 카메라가 같다. 규정을 돌리는 공식 CN 클라에는 측면 카메라를 거는 `AutoChessCameraPlugin._RefreshSideBy`가 없고 플러그인이 새 설정(`AutoChessCameraPlugin.CameraSettings`)을 받는다(공식 클라에서 확인). 카메라 프리팹(`cameracontroller` `SideBy`)·플러그인 프리팹(`act3autochess_battle_camera_plugin` `_moveTween` 12·`_scaleTween` 9)·레벨 카메라 값(`configBlackBoard`)은 맹약과 같다. 맹약은 지금 시즌을 돌리는 EN 클라대로 측면 카메라. 시즌 스위치 `shared/seasons.js` `noSideCamera`, 고르는 곳 `ui/gameLogic/camera.js sideCameraOn`·`sideCamera`(`tilt`).
  - 규정에서도 기물을 집으면 상점이 접히고, 고르면 카메라가 그 칸으로 간다(위 표에서 `Offset`만 기본). 집을 때 접히는 것은 녹화 4장이 모두 접힌 상점이라 맞다. [추정·CN: 고를 때 칸으로 가는 것(`CUSTOM_CHARACTER`)은 CN 클라에도 그 이름이 남아 있지만 규정 코드를 못 읽고 탭으로 고르는 녹화가 없음]
  - 설정 → 화면 「拿起棋子时侧面镜头」(`sideCamera`): 자동(기본, 시즌대로) · 켜짐 · 꺼짐. 두 시즌에 같은 값이 걸린다. 공식에 없는 선택지지만 관리자 요청으로 둔다(관리자 결정 2026-11-11).
- 고쳐 쓴 값은 공식 값에서 나온다: 집은 상태 카메라 5.93열·3.99행·높이 11.10, 상점 카메라 대비 필드 중앙 칸 ×1.116(녹화 측정 ×1.108~1.113), 고른 상태 (6열, 7행) ×0.916(측정 ×0.918). 별도 확대 값은 없다(`test/render/projection.test.js`).
- 비행(공식 클라에서 확인, 녹화의 멈춘 비행 프레임과 맞음): 컨트롤러는 레벨의 `move_time` 0.25초, `Offset`의 위치·회전은 `_moveTime` 0.2초, 둘 다 OutQuart. 둘을 따로 보간한다(`flyRig`, `render/app.js stepCamera`). 손으로 상점을 접고 펼 때(전 0.75초 InOutCubic)와 적 대기열을 오갈 때(전 0.25초 InOutCubic)도 같은 비행이다(관리자 결정 2026-11-07). 고른 뒤 다른 기물을 고르거나 집으면 그 자리에서 새 비행이 시작된다. 방향 휠은 카메라를 더 옮기지 않는다.
- 모델: 공식 모델은 판에 붙은 `Graphic` 평면이라 측면 카메라에서 화면 왼쪽으로 약 5° 기운다(녹화의 대기열 모델과 대조). 우리 모델도 `Unit.body`를 `Camera.lean`만큼 돌린다. 머리 위 표시는 공식처럼 똑바로 선다.
- 집는 동안과 합법 드롭의 방향 휠이 열린 동안 상점이 접히고, 끝나면 플레이어 자신의 접기 상태로 돌아온다(`public/js/ui/gameLogic/camera.js deployFoldsShop`, `sideCamera`, `foldCamera`, `public/js/screens/game.js`). `collapsed`는 쓰지 않고 상호작용에서 유도한다. 관리자 확인 2026-11-06: 공식에서도 접힌다(upstream #602, PR #646과 같은 동작).
- 기물을 고른 동안에도 상점이 접힌다(공식 녹화의 대기열·필드 기물 탭, 관리자 확인 2026-11-07). 카메라 높이만은 상점 상태 그대로다. 필드를 누르면 선택은 곧 풀리지만 상점과 카메라는 손을 뗄 때까지 기다린다(`selectedTile`). 다른 기물을 탭하는 사이에 상점이 손가락 밑에서 열리지 않게 하려는 것으로, 우리 쪽 조작 처리다.
- 고른 동안·집은 동안·방향 휠이 열린 동안에는 상점 펼치기 버튼이 없다(공식 녹화, 관리자 확인 2026-11-07, `ShopBar canExpand`). 자금 표시는 남는다. 공식 상점 키(`autochessShop`)는 그 버튼 노드(`btn_open/entry_enable_hotspot`)에 붙어 있어(공식 클라에서 확인) 우리도 이 동안 키를 받지 않는다. [추정·화면: 버튼이 숨은 동안 키를 눌러 본 공식 화면은 없음]
- 손으로 접는 것(`foldCamera`)은 그대로 드래그가 끝날 때까지 미룬다. 적 대기열 위(`pen`), 팀원 보드, 전투, 준비 완료 뒤에는 접거나 돌리지 않는다(전투의 카메라는 아래 「전투 중 고른 오퍼레이터의 카메라」).
- 플레이어의 접기 상태로 돌아오는 것은 [추정·화면: 공식에서 상점을 접어 둔 채 집었다 놓는 경우를 화면으로 보지 않음].
- HUD: 공식 비율 그대로이되 `clearHud`가 보드 띠를 HUD 밖에 둔다. 측면 카메라의 줄은 기울어 있어 띠는 시선 축 위의 점으로 잰다(왼쪽 끝이 낮지만 그 위에는 HUD가 없다). 대기열 칸은 그 전장의 실제 높이로 본다(「정비 카메라와 상점 높이」): 공식 배경에서 1920×1080 집은 상태는 공식 카메라 그대로, 844×390은 위로 약 19 px 옮겨진다. 고른 상태는 그 칸만 HUD 밖에 두므로 데스크톱에서는 공식 그대로다.
- 비행 중에 포인터가 멈춰 있어도 잡은 기물과 드롭 칸이 따라오도록 `render/drag.js refresh`가 포인터 아래 칸을 다시 읽는다.
- 설정 「拿起棋子时收起商店」(`deployFold`)은 공식에 없는 선택지라 주석 처리했다(관리자 결정 2026-11-07; 측면 카메라 설정은 위 규정 줄). 토글은 `ui/settings.js`에 주석으로 남고, 저장된 끔도 더는 읽지 않는다.
- 필드 기물 탭의 카메라 위치, 상점을 접어 둔 채 고르기, 보스 라운드, 오른쪽 보드는 공식 클라에서 확인했지만 조사한 녹화에는 없다. [화면 미확인]
- 확인: `test/render/projection.test.js` 「the official side camera」, `test/ui/issue5-fold-camera.test.js`(시즌·설정: 「sideCameraOn」), `test/render/drag.test.js`. Windows Chrome 모의 판(1920×1080, 844×390): 탭·집기·휠·취소 뒤 카메라가 시작값과 정확히 같음, 휠 칸이 측면 카메라의 드롭 칸과 같음. 그림 드로콜 프레임당 17.5(상점)→17.4(측면), 15개 유닛.

## 알뜰살뜰 인형 효과 아이콘 하나 (2026-10-25, 관리자 결정)

- 관리자 요청 2026-10-25: 알뜰살뜰 인형(精打细算玩偶, 장착하면 사라지고 라운드 시작마다 자금 +1, 정예 +2)을 쓴 만큼 오른쪽 효과 줄에 아이콘이
  하나씩 쌓였다 — 하나만 보이고, 툴팁에 실제로 라운드마다 받는 자금을 보여 달라.
- 서버의 효과는 그대로 인형마다 하나(`server/match/builtinMeta.js gain_coin_when_round_start`, 게임 동작 변화 없음). 보이는 목록
  (`server/match/player/views.js effectsView`)만 `effect:builtin_round_coin` 효과들을 첫 인형 자리의 한 항목으로 합치고 `roundFunds`(합한
  라운드당 자금)·`stack`(쓴 개수)을 싣는다. 목록 줄(`public/js/ui/effectsList.js`; 2026-11-12까지는 툴팁)은 아이템 설명 대신 「每回合开始时额外获得 {n} 资金」과, 둘 이상이면
  「已使用 {n} 个」. 아이콘에 숫자 배지는 달지 않는다(배지는 다른 효과에서 남은 횟수라 헷갈림). 효과 줄은 10개까지라 인형이 다른 효과를 밀어내던
  것도 없어진다.
- 시험: `test/content/items.test.js` 「精打细算玩偶 used three times」(일반 둘 + 정예 하나 → 한 항목, `roundFunds` 4 = 다음 라운드 시작에 실제로 받은 자금).

## 위수협의 시즌 고르기 (2026-11-01, 관리자 결정)

- 공식 게임에는 두 시즌이 함께 열린 적이 없어 고르는 화면이 없다 — 이 서버의 기능이다. 새 시즌을 지금 시즌 옆에 방마다 고르게 두기로 한
  관리자 결정(2026-10-24, `shared/seasons.js` 머리말)의 화면 쪽이다. 서버가 시즌을 둘 이상 열 때만 보이고, 하나면 아무것도 보이지 않는다
  (지금 공개 서버는 하나).
- 시즌 이름: 등록부의 `name`(제목 「위수 협의：<이름>」의 시즌 낱말, 번역되는 msgid)과 `mark`(위 라틴 글자). 지금 시즌 `act2autochess`는
  표에서 상·하반기 모두 「卫戍协议:盟约」이고 이 서버에는 하반기만 있어 화면에는 「맹약」만 쓴다(관리자 결정 2026-11-01). 새 시즌
  卫戍协议【规程】은 활동 ID와 데이터가 나오기 전이라 자리표시 `next`(공개 안 됨, 이름 「규정」 — 공식 KR이 없어 임시 번역, `mark`
  REGULATION; 데이터는 지금 시즌 것)로 두고 `SP_SEASONS=next`인 서버만 연다. 데이터가 나오면 이 항목을 진짜 ID로 바꾼다.
- 관리자 결정(2026-11-01): ① 타이틀(닉네임 화면)에서 고른다. ② 오퍼레이터 설정과 통계는 시즌마다 따로. ③ 처음 온 사람은 이전 시즌(지금
  시즌, `DEFAULT_SEASON`). ④ 업데이트 소식과 작전 팁은 같이 쓴다. 나머지(로비 칩, 방 표시, 초대는 방의 시즌, 시즌별 매칭 인원, 지난번
  시즌 기억, 하나면 숨김)는 제안대로. 꼴은 시안 셋 중 **C**(로그인 상자 맨 위 시즌 탭). BGM·배경 그림이 시즌을 따라 바뀔지는 새 시즌
  데이터를 보고 정한다. → 관리자 결정(2026-11-13)으로 ①·③을 바꿈: 시즌은 **로비의 시즌 칩에서만** 고르고(타이틀의 시즌 탭 없앰, 타이틀은
  고른 시즌의 그림·BGM·글자를 그림), 처음 온 사람(고른 적 없음)은 **가장 새 공개 시즌**(`shared/seasons.js newestPublicSeason` — 등록부의
  마지막 공개 항목, 서버 응답 전에 정해져 타이틀이 깜빡이지 않음 — 서버 응답 전의 열린 시즌은 아래 클라이언트 항목). 로비 칩으로 바꾸면 화면 전체가 암전된다(아래 「로비 시즌 전환」).
- 서버: 소켓의 첫 `pong`에 `seasons`(방이 쓸 수 있는 시즌, 둘 이상일 때만; `Lobby.connectInfo` → `server/net.js`). 닉네임 전(hello 전)
  이라 타이틀도 안다. 랜덤 매칭은 시즌마다 따로 큐(`room.queue { season }`, 방 큐는 방의 시즌, 매칭으로 만든 방은 큐의 시즌;
  `server/matchmaking.js` 머리말), `lobby.queueCounts`는 기본 시즌을 지금처럼 `counts`·`counts8`로, 다른 시즌은
  `seasons: { [id]: { counts, counts8 } }`로 더 싣는다.
  오퍼레이터 설정·보유·선발(`room.loadout`·`room.ownership`·`room.diy`)은 어느 시즌의 것인지 `season`을 싣고(기본 시즌이면 없음, 열지 않은
  시즌은 거절) 그 시즌 데이터로 검사해 세션에 시즌별로 둔다(`server/lobby.js settingsOf`: 기본 시즌은 원래 필드, 다른 시즌은
  `session.seasonal`). 좌석은 방 시즌의 설정을 받고, 방과 다른 시즌의 메시지는 세션에만 남아 좌석·경기에 닿지 않는다 — 시즌이 기물 ID를
  바꾸면 다른 시즌 데이터로 검사해 설정이 통째 거절되거나 빠지는 것을 막는다.
- 클라이언트 `public/js/ui/season.js`: 고른 시즌은 브라우저 설정 `season`(서버가 열지 않으면 기본 시즌). 첫 `pong` 전(`ui.seasons`가
  `null` = 아직 모름)에는 공개 시즌과 기억한 시즌을 열린 것으로 보고, `pong`이 그 시즌을 안 싣으면 그때 고친다(`offeredSeasonsOf`; `pong`에
  `seasons`가 없으면 기본 시즌 하나). 예전엔 모를 때 기본 시즌 하나로 봐서, 규정을 고른 사람의 페이지가 처음 몇 순간 맹약이었고
  `main.js`가 부팅 때 정한 입장 영상(맹약)이 시즌이 바뀌자 끊겨 탭 화면·규정 영상이 안 나왔다(2026-11-13 관리자 제보). 화면의 시즌(`activeSeason`) =
  방에 있으면 방의 시즌, 초대 링크를 기다리는 동안은 링크의 시즌, 아니면 고른 시즌 — 그 시즌의 데이터(`data.setSeason`)·오퍼레이터 설정
  (설정·보유·선발 셋, `ui/loadoutSync.js setLoadoutSeason`: 기본 시즌은 원래 키, 다른 시즌은 `<키>@<시즌>`)·통계(기록에 `season`, 기본
  시즌은 없음 = 예전 기록과 같음; 통계 창은 그 시즌 기록만)를 쓴다. 방 만들기는 고른 시즌으로, 랜덤 매칭은 연합 매칭 목록의 시즌 드롭다운 시즌으로 보낸다(처음 값 = 고른 시즌; 「랜덤 매칭」 절 「공개방」의 「매칭 대상 시즌」).
  - 전환 중의 옛 파일(2026-11-16 관리자 제보): `data.setSeason`은 시즌을 바로 바꾸지만 파일은 그 시즌 번역 파일을 받은 뒤 다시 받는다 —
    그 사이 `load()`·조회는 앞 시즌 파일을 돌려주고, 두 시즌은 같은 기물 ID(공식 표의 `chess_char_<등급>_<번호>_<a|b>` 칸)에 다른
    오퍼레이터를 둔다. 맹약 브라우저가 규정 방을 관전하거나 초대 링크로 진행 중인 방에 들어가면(거절 → 고른 시즌으로 잠깐 → 관전 →
    방 시즌) `b.start`가 바로 그 사이에 와서, 브라우저 전투 시뮬레이션이 맹약 파일로 만들어져 규정 것으로 남았고(관전·관전 전투의
    오퍼레이터 모델과 전투 자체가 다른 오퍼레이터), 준비 화면 기물도 그때 읽은 것을 다음 동기화까지 그렸다. 이제
    `battle/runner.js loadBrowserSim`은 `seasonSettled`·`borrowSettled`가 바뀌지 않을 때까지 기다린 뒤 파일을 읽고, `render/app.js`는
    `chess`·`tokens`·`items`·`backups`가 다시 준비되면 준비 화면 기물을 다시 읽으며(`setPrep`), 선발 기록 캐시(`render/app/host.js diy`)는
    기물 기록·`backups` 파일마다 둔다. 재발 방지: `test/seasons.test.js` 「a sim loaded while a season switch waits」.
  - 타이틀: 시즌 탭 없음(2026-11-13) — 고른 시즌(초대를 기다리는 동안은 링크의 시즌)의 제목·그림.
  - 브라우저 탭 제목: 화면의 시즌을 따른다(관리자 결정 2026-11-13; `season.js seasonTitle` → `lang.js setDocTitle`, 언어를 바꿔도) —
    「위수 협의: 규정 · STRONGHOLD PROTOCOL」. `index.html`의 고정 제목은 맹약 것.
  - 로비: 위 막대 왼쪽(접속 수 옆) 시즌 칩 「시즌 맹약 ▾」, 누르면 시즌 목록과 「오퍼레이터 설정·통계는 시즌마다 따로, 작전 팁·업데이트
    소식은 함께 씁니다」. 난이도 카드의 「n명 매칭 중」과 규칙 스위치의 대기 인원은 고른 시즌의 큐(2026-11-20부터 연합 매칭 목록의 시즌 드롭다운의 큐 — 「공개방」 「매칭 대상 시즌」).
  - 방: 제목 아래 「시즌 · 규정」 표시(기본 시즌이 아니면 금색). 빈자리 매칭 배지는 방 시즌의 큐.
  - 초대: 기본 시즌이 아닌 방의 초대 링크는 `&season=<id>`를 붙이고 초대 문구도 그 시즌 이름. 그런 링크로 온 타이틀은 초대
    카드에 「이 연합은 「규정」 시즌입니다 — 그 시즌으로 들어갑니다」. 고른 것과 다른 시즌의 방에 들어가면(링크·키 입력·관전) 막지 않고
    고른 시즌을 그 방 시즌으로 바꾸고 알림 「이 연합은 「규정」 시즌입니다 — 시즌을 바꿨습니다」. `&season`이 없는 방 링크는
    맹약 방으로 읽는다(`ui/season.js inviteSeasonOf`) — 처음 온 사람의 기본이 최신 시즌이어도 맹약 방 초대가 그 시즌으로 보이지 않게.
- 확인: `test/seasons.test.js`(첫 pong에만 `seasons`, 시즌 하나면 없음; 시즌별 큐·대기 인원·매칭으로 만든 방의 시즌; 열지 않은 시즌의
  `room.queue`·`room.ownership` 거절; 설정이 시즌 데이터로 검사되고 시즌마다 따로, 방은 그 시즌 것만), `test/ui/season-picker.test.js`(고른 시즌·화면 시즌·큐 인원·초대 링크·pong·방 시즌 따라 바꿈·설정 키·설정 메시지의 `season`·통계 기록).
  Windows Chrome(로컬 서버 `SP_SEASONS=next`, 2026-11-01, 데스크톱 1920×1080·휴대폰 가로 844×390, 한국어): 타이틀 탭과 고른 뒤 제목,
  로비 칩·메뉴, 방 만들기 → 방 「시즌 · 규정」, 다른 브라우저(기본 시즌)가 초대 링크로 와서 초대 카드의 시즌 줄 → 들어가 알림·시즌 바뀜,
  `/data/s/next/*.json`을 읽음, 페이지 오류 없음. 시즌이 하나인 서버에서 아무것도 안 보이는 것은 시험으로만 확인(`pong`에 `seasons` 없음).

## 플레이 중 관전자 수·명단 (관리자 결정 2026-11-18, PR #19)

- 두 시즌의 플레이 화면 상단, PC·모바일 모두 적 미리보기 버튼 바로 오른쪽에 눈 아이콘과 관전자 수를 표시한다. 관전자가 1명 이상일 때만 그린다(관리자 결정 2026-11-18). 누르면 기존 강화 효과 목록 창과 같은 바탕·테두리·숫자 글꼴의 작은 명단을 연다.
- 서버의 `room.state.spectators`를 그대로 구독한다. 수와 이름의 별도 복사본을 두지 않아 입장·퇴장·재접속 때 함께 갱신된다. 대기실과 같은 관전석 기준이므로, 연결이 끊긴 채 유지되는 좌석은 수에 포함하고 행을 흐리게 표시한다. 다른 팀원의 전장을 보는 플레이어는 관전석 명단에 더하지 않는다.
- 폭과 여백을 줄인 창에서 4명을 한 번에 표시하고, 5명부터 세로 스크롤만 사용한다. 가로 스크롤은 없다. 0명이 되면 단추가 사라지고 열려 있던 창도 함께 닫힌다(다음에 생기면 닫힌 채로). 이름은 텍스트로 그리며 긴 이름은 줄바꿈한다. 닫기·Esc·바깥 누르기로 닫는다.
- 명단은 관전자 아이콘 아래에 오른쪽 끝을 맞춰 열며, 핑·준비 완료·갱신·동결 버튼과 겹치지 않는다. 버튼은 막대 왼쪽 강화 효과 단추의 거울이다(관리자 결정 2026-11-19, 돋보기 높이에 맞추던 2026-11-18 결정을 바꿈): 같은 90×55 칸을 중앙 HUD 오른쪽 끝에 붙이고, 같은 59×37 판을 6단위 위에, 눈 아이콘은 그 판의 큐브 자리, 수는 강화 효과 수 자리. 판은 강화 효과 단추 그림(`buffBtnSprite`)에서 큐브와 그 빛(x 9–33)을 판만 있는 x 40 열로 덮어 만든다(`ui/spectators.js cubeFreePlate`, 캔버스 — 늘리지 않아 테두리가 원본 픽셀 그대로; 59×37이 아닌 그림이면 만들지 않고 우리 모양 상자). 칸이 돋보기 오른쪽 끝 위로 넘어가므로 칸은 누름을 통과시키고 단추·명단만 받는다(휴대폰에서 돋보기 끝 2 px를 삼켰음). 휴대폰 844·740 터치에서 돋보기와 관전 단추의 44 px 누름 영역 사이는 4 px 떨어져 겹치지 않는다(시안 때 1 px씩 잼) [화면 미확인].
- 실제 서버와 관전자 WebSocket 5개를 연결해 두 시즌의 휴식 기간·전투 중 관전자 수/이름, 입퇴장·재접속, 4명 표시·세로 스크롤·가로 스크롤 없음, 휴대폰 가로 화면을 확인한다. PC·모바일 7개 크기(667–1920 px)에서 핑 9999ms, 준비 완료·적 미리보기·상점 버튼과 아이콘/명단이 겹치지 않는지, 단추가 강화 효과 단추의 거울 자리·크기인지, 돋보기 오른쪽 끝을 누르면 돋보기가 받는지 확인한다. 720 px 이하 가로 화면은 단추가 보일 때만 중앙 HUD 폭을 줄여 오른쪽 버튼 공간을 확보한다(`.gtop__center.has-spectators`) — 관전자가 없으면 막대는 PR #19 전과 같은 폭이다 [화면 미확인].
- 예약 표시(관리자 결정 2026-12-02, 시안 없이 구현): 관전자의 `reserved`(자리 예약 순번, `room.state.spectators[].reserved`)를 대기실 명단과 같은 부품으로 보인다 — 줄 끝에 호박색 「예약 n」(`.specbar__res`, 대기실 `screens/room.js`와 같은 문구·설명), 창 머리의 수 옆에 「예약 n명」(예약이 있을 때만). 예약한 사람이 순번대로 위, 나머지는 서버가 준 순서 그대로(`rosterOrder`). 줄은 이름 칸이 줄어 긴 이름이 두 줄이 될 수 있어 높이를 `min-height`로 두고(한 줄이면 전과 같은 높이), 이름 칸에 위아래 1 px을 줘 두 줄 글자가 칸에 잘리지 않게 했다. 휴대폰 터치에서는 ✕의 44 px 누름 영역이 창 위 가장자리에 잘려 머리 위아래 여백을 10 px로 한다(전부터 있던 모자람). 측정: 정비 화면에 관전자 4명(예약 3명)을 넣어 데스크톱 1600×900·휴대폰 844×390 터치 `measure` 0 실패 [화면 미확인: 공식 화면 대조 없음 — 이 포크만의 기능].
- 재발 방지: `test/ui/spectators-live.e2e.test.js`(명단·스크롤), `test/ui/spectators-order.test.js`(예약 순서).

## 관전자의 자리 예약 (2026-11-04, 관리자 결정)

공식 방에는 관전석이 없어 이 포크만의 기능이다. 관전자가 자리를 예약해 두면 시뮬레이션이 끝나거나 재시작될 때 빈자리에 자동으로 앉는다.

- 관전석 수: 방장이 판 시작 전에 2~6석 중에서 고른다(`room.setSpectatorSeats`, 관리자 결정 2026-11-05, 기본 2석 — 그 전까지의 수). 이미 앉은 관전자보다 적게는 안 되고(`ROOM_FULL`), 경기 규칙이 아니므로 준비는 풀리지 않는다. 다음 판과 드레인 인계에 유지된다.

- 메시지: `room.reserveSeat { on }`(`server/lobby.js` 머리말 「Seat reservation」). 먼저 예약한 사람이 먼저 앉고, `room.state.spectators[].reserved`가 그 순번이다. 취소하거나 관전석을 떠날 때까지 유지된다. 플레이어가 보내면 `ALREADY`.
- 앉는 때(`fillReservedSeats`): 판이 끝날 때(나간 사람의 자리를 비운 뒤), 재시작·브리핑 재추첨의 새 판이 시작되기 전(8인 방의 5명 조건도 앉힌 뒤에 센다), 대기실에서 자리가 빌 때(퇴장·강퇴·접속 만료, AI 제거, 4인 → 8인). 대기실에서 빈자리가 있는데 예약하면 바로 앉는다.
- 빈자리만 채운다. AI 자리는 방장이 일부러 넣은 자리라 넘기지 않고, 방장이 AI를 빼면 그 자리에 앉는다.
- 재시작의 새 판에는 준비 확인 없이 바로 참가한다(예약 자체를 동의로 본다). 일반 종료 뒤에는 준비 해제 상태로 앉아, 방장은 다른 박사처럼 그 사람의 준비를 기다린다.
- 접속이 끊긴 예약자는 건너뛰고 순번을 유지한다. 재접속 뒤 다음 시점에 앉거나 「착석」으로 직접 앉는다. 사람이 아무도 남지 않으면 예약이 있어도 방은 닫힌다(관전자는 방을 유지하지 못한다).
- `room.join`을 쓰지 않는 이유: `removeMember`가 `dropReplay`를 불러 재접속 때 다시 보낼 결과 화면이 지워진다. 결과 화면은 그대로 보고 방으로 돌아오면 자리에 앉아 있다.
- 드레인 인계: `roomSnapshot`·`adoptRoom`이 순서(`reservedSeq`)를 넘긴다.
- 화면(관리자 결정 2026-11-05): 대기실 하단 큰 버튼은 빈자리가 있으면 「착석」, 없으면 「자리 예약」/「예약 취소」, 매칭 중이면 비활성 「관전 중」. 관전석 줄에 「예약 n」, 방장은 관전자가 없어도 이 줄이 보이고 여기서 드롭다운으로 관전석 수를 고른다(하단 줄은 자리가 없어 세 줄로 밀리면 아래가 잘림). 드롭다운은 위로 펼치고(아래는 하단 줄·화면 끝), 휴대폰에서 버튼은 작게 두고 터치 영역만 넓힌다(`.tapx`). 다른 사람은 「n/m」으로 읽는다. 관전석 줄은 좌석처럼 채팅창을 피해 좌석 영역 가운데에 놓고, 상태 줄 전체가 관전자 수와 관계없이 한 줄이다(관리자 결정 2026-11-08 — 이름 칩을 줄에 늘어놓으면 여섯 명에서 상태 줄이 세 줄로 꺾여 좌석 카드가 낮아졌다): 이름은 「명단 · 예약 k명 ▴」 단추 하나로 접고(관전자 수는 「관전석 n」에 있고, 폭 700 px 이하에서는 예약 수도 목록에만), 누르면 단추 오른쪽 끝에서 위·왼쪽으로 펼치는 목록에 이름 전체·「예약 n」·방장의 ✕가 있다(Esc·바깥 누르기로 닫힘; 터치 화면은 줄마다 32 px, ✕가 줄 높이를 다 씀). 판 화면에서는 왼쪽 아래 버튼 줄에 전 단계 공통으로 두고, 브리핑·전략 선택 화면에서는 관전 나가기 창에서 누른다. 끝나는 판의 엔딩이 도는 동안 막 앉은 사람은 그 판에 행도 `m.private`도 없으므로 화면은 계속 관전으로 그린다(`screens/game.js` `spectator`).
- 확인: `test/lobby-seat-reserve.test.js`(실제 `Match`), `test/ui/spectator.e2e.test.js`(Windows Chrome: 대기실·판 중 예약, 재시작 뒤 플레이, 결과 화면 뒤 착석).

## 대기실 호출 (관리자 결정 2026-12-01·2026-12-02, 공식에 없는 기능)

공식 대기실에는 자리 비움 표시도 호출도 없다. 다른 탭에 가 있거나 창을 내려 둔 박사를 방장이 불러 오게 하려고 넣었다(관리자 결정 2026-12-01: 범위는 ① 자리 비움 표시 ② 받는 쪽의 단계별 알림 ③ 방장만·시작 전만·대상마다 쿨다운 1분. Web Push는 하지 않음). 「자리 비움」은 숨긴 지 1분 뒤부터(관리자 결정 2026-12-02).

- 서버(`server/lobby.js` 머리말 「Room nudge」): 방의 모든 멤버(좌석·관전석)가 `room.presence { hidden }`을 보낸다. 숨긴 시각은 좌석이 아니라 멤버마다 두므로, 숨긴 채 예약으로 앉은 관전자도 숨긴 시각부터 센다. `room.state` 좌석의 `awaySince`·`nudgeUntil`(서버 시각). `room.nudge { seat, playerId }`는 방장만, 시작 전만, 접속 중인 사람이고 본인이 아니며 `ROOM_AWAY_MS`(1분) 넘게 숨긴 박사에게만(준비 여부는 보지 않음), 대상마다 `NUDGE_COOLDOWN_MS`(1분)에 한 번(`ERR.RATE`). 대상에게만 `room.nudged { by }`.
- 보내기(`public/js/ui/roomNudge.js`): 방에 있는 동안(판 전·중) `visibilitychange`마다 보내되 1초에 한 번까지다. 서버의 heavy 버킷이 초당 2개라, 몰아친 전환은 마지막 값만 간다. 방에 들어가거나 돌아올 때와 재접속(`welcome`) 뒤에는 늘 지금 값을 보낸다. 서버가 들고 있는 값을 「보임」으로 넘겨짚지 않는다: 새로고침하면 닫히는 페이지가 「숨김」을 보내고, 그 기록은 좌석과 함께 남아 새 페이지가 이어받는다(제보: 자리를 비운 적 없는 박사가 「자리 비움」으로 보임). 서버가 거절한 보고(`ERR.RATE`, 시간 초과)는 그때의 값으로 다시 보낸다. 재발 방지: `test/ui/room-nudge.test.js`. hook이 아니라 `main.js`가 한 번 부르는 설치 함수다. 어느 화면이 그려져 있든 방에 있는 동안 내내 돌아야 하기 때문이다.
- 받기: 설정 「방장 호출 알림」(`callAlert`, 기본 켜짐)이 켜져 있으면 단계별로 알린다.
  - 숨은 탭: 탭 제목이 1초마다 「방장이 호출했습니다」와 번갈아 깜박인다(`ui/titleFlash.js`, 랜덤 매칭의 깜박임과 같은 모듈 — 한 번에 하나, 주인이 끝낼 때 남의 깜박임은 끄지 않음). 효과음이 나고, 브라우저 알림 권한이 있으면 시스템 알림(`tag: 'room-nudge'`, 다시 울림)을 띄운다. 돌아오면 깜박임이 멈추고 알림을 닫으며, 토스트로 누가 불렀는지 알린다.
  - 보이는 탭: 효과음과 토스트만.
  - 소리: 숨은 탭은 `audio.js`가 컨텍스트를 멈추므로, 시작 전 대기실에 앉아 있는 동안(설정이 켜져 있을 때) `audio.keepAwake(true, 'nudge')`로 깨워 둔다. 이유별로 따로 켜고 끄며, 하나라도 켜 두면 깨어 있다(랜덤 매칭은 `'queue'`). 숨은 탭에서는 그동안 BGM·음성이 0이다.
  - 소리는 랜덤 매칭 성사음 `matchSucceed`(`ui.ON_ACT1AUTOCHESS_MATCH_SUCCEED`)를 그대로 쓴다. 숨은 탭의 박사를 화면으로 불러 오는 같은 역할이고(랜덤 매칭 대기 중 숨은 탭에서 이미 울림), 대기실에 앉은 박사는 큐에 있지 않아 헷갈릴 일이 없다. 새 음원은 넣지 않았다.
  - 시스템 알림은 등록된 서비스 워커(`resource-worker.js`)의 `showNotification`으로 띄운다. 그 워커의 `notificationclick`이 열린 창을 앞으로 가져오고, 없으면 `/`를 연다. 워커는 `/assets/browser-resources.json`이 있는 서버에서만 등록되므로(`resources.js install`), `navigator.serviceWorker.ready`는 기다리지 않는다. `getRegistration()` 뒤 없으면 페이지의 `new Notification`을 쓰고, 안드로이드 크롬처럼 생성자가 예외를 내면 알림 없이 넘어간다.
  - `room.nudged`의 `reason`으로 알림이 갈린다(`NUDGE_ALERTS`). 없으면 방장 호출이다. 이 페이지가 모르는 이유는 버린다.
- 예약 = 알림 동의(관리자 결정 2026-12-02): 예약한 관전자는 판이 끝날 때 자동으로 앉는데, 투표로 바로 다음 판이 시작되면 대기실을 거치지 않아 방장 호출을 쓸 틈이 없다. 그래서 예약을 그 착석 알림에 대한 동의로 본다.
  - 묻기: 예약하는 클릭(판 중 나가기 창의 「좌석 예약」 `SeatReserveButton`, 대기실의 「좌석 예약」, 초대 링크 관전 제안 창의 예약 체크를 켠 「관전으로 입장」)이 맨 앞에서 `await` 전에 `askNotifyOnReserve()`를 부른다. 브라우저가 아직 묻지 않았을 때(`default`)만 권한 창이 뜬다. 예약 단추의 설명은 「자리가 나면 자동으로 앉고 알림으로 알려 줍니다」라 창이 갑자기 뜨는 것처럼 보이지 않는다(남의 「예약 n」 배지의 설명은 그대로).
  - 서버: `fillReservedSeats`가 앉힐 때 그 박사의 숨김 시각이 있으면(`Room.away`) 그 박사에게만 `room.nudged { reason: 'seated' }`. 방장 호출의 쿨다운과 따로이고, 설정 「방장 호출 알림」과도 따로다.
  - 받기(`seated`): 숨은 탭에서만 알린다 — 제목 「예약한 자리에 앉았습니다」 깜박임, 소리, 권한이 있으면 시스템 알림, 돌아오면 토스트. 보이는 탭은 원래 있던 토스트 「예약한 자리에 앉았습니다」(`main.js`)뿐이다. 관전자의 숨은 탭은 소리 컨텍스트가 멈춰 있으므로 소리 동안만 깨운다(`keepAwake(true, 'cue')`, `CUE_AWAKE_MS` 4초 또는 돌아올 때까지). 방장 호출의 깜박임은 판이 시작되면 끝나지만(`lobby`), 착석 알림은 투표로 바로 시작한 판에서도 이어진다. 권한이 거부됐거나 API가 없으면 깜박임과 소리만 남는다. [추정·화면: 멈춘 소리 컨텍스트를 숨은 탭에서 다시 켜는 것을 브라우저가 허용하는지(이미 사용자 동작으로 켠 컨텍스트라 허용으로 봄)는 실제 브라우저에서 안 봄]
- 권한(`public/js/ui/notifyPermission.js`): `Notification.permission`을 store로 두고, 묻기는 클릭 처리기에서 `await` 전에 한다(사파리·파이어폭스는 사용자 동작 안에서만 창을 띄움). API가 없는 브라우저(iOS 사파리 탭 등)는 `null`이다.
- 설정(`public/js/ui/settings.js` `CallAlertSection`, 채팅 알림 탭의 채팅 알림음 절 다음): 「방장 호출 알림」 켜고 끄기, 그 아래 「브라우저 알림」 줄이 권한 상태(허용 안 함·허용됨·차단됨)를 보이고 아직 묻지 않았을 때만 「알림 허용」 단추를 둔다. 알림 API가 없는 페이지에는 이 줄이 없다. 브라우저 설정에서 바꾼 권한은 설정 창을 열 때 다시 읽는다. 부품은 모두 우리 것(3단계: 설정 `Toggle`·`set-row`, `Button` secondary)이다. 공식에 짝이 없기 때문이다.
- 방 화면(`public/js/screens/room.js`, 시안 B안 — 관리자 결정 2026-12-02): 숨긴 지 `ROOM_AWAY_MS`가 지난 좌석(`seatAway`: 접속 중인 사람만 — 연결이 끊긴 좌석은 원래 「연결 중단」 띠)에 「자리 비움」 띠를 모두에게(본인 카드 포함) 보인다. 자리·크기는 연결 중단 띠와 같은 공식 `player_solt_item_room/group_disconnect`(2단계, 색만 중립 회색 — 빨강은 위험)이고, 초상은 어둡게 한다. 띠 안 단추는 방장에게만, 남의 카드에만 있다: 「호출」(`room.nudge`, 우리 `Button` secondary sm, 3단계), 쿨다운 동안(`nudgeUntil`) 꺼진 「호출함(n초)」(`nudgeLeft`, 올림). 띠는 누름을 받지 않고 단추만 받는다(`.rseat__away` `pointer-events: none`, 단추 `auto`). 좌석에 `awaySince`·`nudgeUntil`이 있는 동안 화면은 1초마다 다시 그린다. 앉아 있는 손님(방장·관전자 아님)은 설정 「방장 호출 알림」이 켜져 있고 브라우저가 아직 묻지 않았을 때(`default`) 상태 줄 끝에 「호출 알림 받기」(`Button` ghost sm, 3단계)를 보고, 누르면 그 클릭 안에서 권한을 묻는다.
- 확인: `test/lobby-nudge.test.js`(실제 서버·`Match`; 예약 착석 알림은 판 끝·대기실 두 길, 보이는 탭·예약 없음이면 안 감), `test/ui/room-nudge.test.js`(보내기 간격·재접속·숨은 탭 알림·설정·모르는 이유·깜박임 주인, 방 화면의 띠·단추 조건·문구, 예약 클릭의 권한 묻기·`seated` 알림), `test/ui/match-sounds.test.js`(`keepAwake` 이유별), 설정 줄은 `test/ui/room-nudge.test.js` 「settings → 聊天提示」·`test/ui/settings-sections.test.js`(순서). 방 화면은 커밋 전에 시안 상태(방장 B안·손님)로 데스크톱 1600×900·휴대폰 844×390 터치를 한 번 재어 시안과 글자 자리가 같음을 봤다.

## 박사 자리에서 관전석으로 옮기기 (2026-11-15, 관리자 결정)

관전석과 같이 이 포크만의 기능이다. 관전자가 「착석」(`room.join`)으로 박사 자리에 앉는 것의 반대 방향이다.

- 서버(`server/lobby.js seatToSpectator`, 머리말 「Spectator seats」): 대기실에서 박사 자리에 앉은 사람이 자기 방 코드로 `room.spectate`를 보내면 박사 자리를 비우고 관전석에 앉는다. 생성자였으면 남은 박사에게 생성자 권한이 넘어가고(`migrateHost`), 자리를 예약한 관전자가 있으면 비운 자리에 바로 앉는다(`fillReservedSeats`). `removeMember`를 쓰지 않아 방에 그대로 있고 결과 화면 재전송(`replay`)도 남는다. 박사 자리로 돌아올 때는 새 자리라 준비가 풀려 있다.
- 거절: 판 진행 중(`ROOM_STARTED`), 1인 방이거나 관전석이 다 참(`ROOM_FULL`), 방에 남은 마지막 박사(`BAD_TARGET` — 관전자는 방을 유지하지 못해 방이 바로 닫힌다. AI 팀원만 남는 경우도 같다).
- 화면(시안 A, 관리자 결정 2026-11-15): 내 좌석 카드의 ⋯ 메뉴에서 「일러스트 변경」 아래 「관전석으로 이동」(눈 아이콘). 두 버튼은 넓은 쪽에 맞춘 같은 폭이고, 아이콘은 왼쪽 같은 자리, 글자는 아이콘 오른쪽 공간의 가운데에 놓는다(`.rseat__menu-list`; 버튼 전체 기준 가운데면 긴 글자가 아이콘에 닿음). 위 거절 조건에서는 항목이 없고(`toSpectateOption`), 관전석이 다 찼으면 비활성에 「관전석이 모두 찼습니다」 툴팁. 생성자가 누르면 「생성자 권한이 다른 박사에게 넘어갑니다」 확인 창을 먼저 띄운다.
- 확인: `test/lobby.test.js`(「a player moves to a spectator seat」), `test/ui/room-to-spectate.test.js`, Windows Chrome에서 박사 두 명 방의 메뉴·이동(데스크톱 1600×900, 휴대폰 844×390 터치).
- 방장이 다른 박사를 옮기기(관리자 결정 2026-12-02): `room.moveToSpectator { seat, playerId }`(`server/lobby.js moveToSpectator`). 방장만, 시작 전만, 확인한 사람 그대로(`room.kick`처럼 그사이 자리 주인이 바뀌면 `BAD_TARGET`), AI 자리·자기 자신은 `BAD_TARGET`, 관전석이 다 찼으면 `ROOM_FULL`. 연결이 끊긴 박사도 옮길 수 있고 관전석에서도 끊긴 상태로 남는다. 자리를 비우는 일은 자기 이동과 같은 함수(`seatToSpectatorSeat`)이고, 예약한 관전자가 있으면 비운 자리에 앉는다. 옮겨진 박사에게만 `room.nudged { reason: 'spectated', by: 방장 이름 }` — 설정 「방장 호출 알림」과 상관없이 알리고(자기 화면이 갑자기 관전으로 바뀌므로), 보이는 탭에도 소리와 토스트 「관전석으로 옮겨졌습니다 · ○○ 님이 관전석으로 옮겼습니다」. 관전자이므로 빈자리가 있으면 「착석」으로 다시 앉는다.
  - 화면(시안 B, 관리자 결정 2026-12-02): 방장에게는 남의 카드(사람 박사, 연결이 끊긴 박사 포함 — AI 자리는 없음) 이름표에도 내 카드와 같은 ⋯ 꼬리표(1단계: 공식 `btn_card/tag`)가 있고, 누르면 같은 메뉴(1단계: 공식 `group_unfold`)에 항목 「관전석으로 이동」 하나(눈 아이콘)가 있다. 공식 메뉴에서 남에게 하는 일(친구 추가 `root/btn_friend`)이 놓이는 자리이고, 이 포크에는 친구가 없어 그 자리를 이 일에 쓴다 [추정·화면: 공식 ⋯ 메뉴가 남의 카드에서도 열린다는 것은 프리팹 구조로 본 것, 공식 화면으로는 확인 안 함]. 손님에게는 남의 카드에 ⋯가 없다(넣을 항목이 없음). 관전석이 다 찼으면 항목이 비활성에 「관전석이 모두 찼습니다」 툴팁. 확인 창 없이 바로 보낸다 — ⋯를 열고 항목을 누르는 것이 이미 두 번째 누름이다(「호출」도 확인 창이 없다; 관리자 결정 2026-12-02). 「자리 비움」 띠에는 「호출」만 있다(같은 일을 하는 단추는 한 곳에).
  - 터치: ⋯와 메뉴 항목은 보이지 않는 터치 칸(`.tapx`)으로 44 px까지 넓힌다(내 카드 것도 같은 부품이라 같이). ⋯의 칸은 아래로만 넓힌다(아래는 누를 것이 없는 이름표) — 가운데로 넓히면 내 카드(다른 카드 위에 그려짐)의 ⋯ 칸이 오른쪽 카드의 열린 메뉴 항목 아래 끝을 덮었다. 메뉴 항목은 서로 14단위(휴대폰 약 6 px) 떨어져 있어 칸이 위아래로 넘어가지 않게 하고(`.rseat__menu-list` `--tap-h: 100%`), 터치 화면에서도 항목 높이는 데스크톱과 같다(41단위, 24 px 이상 — 칸이 못 넓어지니 촘촘한 칸 예외로 24 px 이상 + 측정 spec `tap.except`, 관리자 결정 2026-12-20).
  - 확인: `test/lobby-host-spectate.test.js`(실제 서버·`Match`: 옮김·알림·다시 앉기, 예약 착석, 끊긴 박사, 거절 여섯 가지), `test/ui/room-to-spectate.test.js`(남의 카드 ⋯·항목 조건·비활성·바로 보냄·터치 칸), `test/ui/room-nudge.test.js`(띠에는 「호출」만, `spectated` 알림). 커밋 전에 실제 서버의 방(방장 + 박사 셋, 한 명은 자리 비움, 관전석 1/2)으로 데스크톱 1600×900·휴대폰 844×390 터치를 메뉴를 연 상태까지 한 번 재었다(`tools/ui-check.mjs measure`).

## 자리 비운 방장을 관전석으로 (관리자 결정 2026-12-05, 공식에 없는 기능)

방장이 자리를 비우면(「대기실 호출」의 「자리 비움」: 페이지를 숨긴 지 `ROOM_AWAY_MS` 1분) 방장만 할 수 있는 시작·설정이 멈춘다. 방장을 부를 사람은 방장뿐이라 호출도 쓸 수 없다. 그래서 남은 박사들이 방장을 관전석으로 옮길 수 있게 했다. 옮겨지면 생성자 권한은 남은 박사에게 넘어간다.

- 서버(`server/lobby.js` 머리말 「Away host」, `voteHostAway`·`settleHostVote`): 박사 자리에 앉은 사람이 `room.voteHostAway { playerId }`를 보낸다(`playerId` = 본 방장 — 그사이 방장이 바뀌면 `BAD_TARGET`). 정하는 사람은 방장을 뺀, 접속 중인 박사 자리의 사람 전부(`Room.hostVoters` — AI 팀원·관전자·연결이 끊긴 박사는 세지 않음)이고, 그 전부가 투표하면 옮긴다. 한 명뿐이면 그 한 표로 바로 옮긴다. 옮기는 일은 방장이 스스로 옮길 때와 같다(`seatToSpectatorSeat` → `migrateHost` → 예약한 관전자가 빈자리에 앉음). 옮겨진 방장에게만 `room.nudged { reason: 'voted' }`.
- 표는 그 방장의 그 자리 비움에만 유효하다(`Room.hostVote`가 방장과 숨긴 시각을 같이 둠). 방장이 돌아오거나 방장이 바뀌면 표는 따로 지우는 단계 없이 세지 않고, 다시 자리를 비우면 0표부터다. 정하는 박사가 나가거나 연결이 끊기거나 관전석으로 가서 남은 사람이 모두 투표한 상태가 되면 그때 옮긴다. 투표를 거둘 수는 없다(방장이 돌아오면 사라짐).
- 거절: 관전자(`SPECTATOR`), 판 진행 중(`ROOM_STARTED`), 방장 본인·방장이 아닌 id·연결이 끊긴 방장·자리 비움이 아닌 방장(`BAD_TARGET` — 연결이 끊긴 방장은 원래대로 재접속 대기 시간이 지나면 방을 나가고 권한이 넘어감), 관전석이 다 참(`ROOM_FULL`).
- `room.state`의 `hostVote { ids, of }`: 열린 투표가 있을 때만, 투표한 박사와 정하는 사람 수.
- 화면(`public/js/screens/room.js` `hostVoteOption`·`SeatCard`; 시안 없이 구현 — 관리자 결정 2026-12-05 「방장이 자리 비움일 때는 호출 단추 대신 관전석 이동」): 방장 카드의 「자리 비움」 띠에, 앉아 있는 손님에게만, 방장의 「호출」과 같은 자리·같은 부품(3단계: 우리 `Button` secondary sm, 눈 아이콘)으로 단추를 둔다. 열린 투표가 없으면 「관전석으로 이동」, 다른 박사가 투표했으면 「이동 투표 n/m」, 내가 투표했으면 꺼진 「투표함 n/m」. 휴대폰(844×390)의 띠가 약 107 px라 세는 문구는 짧게 했다. 관전석이 다 찼으면 비활성에 「관전석이 모두 찼습니다」 툴팁, 그 밖에는 툴팁이 조건을 말한다. 확인 창은 없다(「호출」·방장의 「관전석으로 이동」과 같음). 방장 본인과 관전자에게는 단추가 없다.
- 받기(`public/js/ui/roomNudge.js` `NUDGE_ALERTS.voted`): 방장의 옮김(`spectated`)과 같이 설정 「방장 호출 알림」과 상관없이 알린다 — 숨은 탭은 제목 깜박임·소리·시스템 알림, 돌아오면 토스트 「관전석으로 옮겨졌습니다 · 자리를 비운 동안 다른 박사들이 관전석으로 옮겼습니다」. 빈자리가 있으면 「착석」으로 다시 앉는다(권한은 돌아오지 않음).
- 확인: `test/lobby-host-vote.test.js`(실제 서버·`Match`: 한 명이면 바로·여럿이면 전원·열린 투표의 `hostVote`·방장이 돌아오면 0표부터·나가거나 끊긴 박사가 투표를 완성·거절 여섯 가지), `test/ui/room-nudge.test.js`(「away host」: 단추 조건·세 상태, `voted` 알림). 커밋 전에 세 상태를 데스크톱 1600×900·휴대폰 844×390 터치로 한 번 재었다(`tools/ui-check.mjs measure`: 글자 잘림·터치 칸 44 px).

## 초대 링크로 자리 없는 방에 들어갈 때 관전 제안 (2026-11-14, 관리자 결정)

관전석과 같이 공식 방에는 없는 이 포크만의 기능이다. 초대 링크(`?room=`)의 자동 참가(`main.js schedulePendingJoin`의 `room.join`)가 박사 자리 때문에 거절되면 오류 토스트 대신 관전 제안 창을 띄운다(`ui/inviteSpectate.js`).

- 서버: 협동 방이 `room.join`을 `ROOM_FULL`(자리 없음)·`ROOM_STARTED`(판 진행 중)으로 거절하면 오류 프레임에 `room { players, seats, round, spectators, spectatorSeats }`를 붙인다(`Room.joinRefusalInfo`, `server/net.js errorMsg`). `players`는 AI를 포함해 찬 자리 수, `round`는 대기실이면 0. 1인 방과 없는 방 코드에는 붙이지 않는다(관전석이 없음).
- 창(시안 A, 관리자 결정 2026-11-14): 제목은 거절 이유(「방이 가득 찼습니다」 / 「시뮬레이션이 이미 시작되었습니다」 / 「방이 매칭 중입니다」), 설명 한 줄, 방 정보 줄 「코드 박사 4/4 · 대기실(또는 n라운드) · 관전석 n/m」, 「빈자리가 나면 자동으로 앉기 (자리 예약)」 체크(기본 켜짐; 판 진행 중이면 「작전이 끝나고 빈자리가 나면 자동으로 앉기」, 매칭 중이면 예약이 거절되므로 체크 없음), [닫기] / [관전으로 입장]. 입장은 `room.spectate`, 체크가 켜져 있으면 이어서 `room.reserveSeat { on: true }`.
- 관전석도 다 찼으면 창 없이 「초대받은 방은 박사 자리와 관전석이 모두 찼습니다」 토스트. 다른 오류는 예전처럼 오류 토스트.
- `room.spectate`는 heavy 버킷(초당 2, 최대 6)에서 꺼내는데, 초대 시즌 전환이 방금 `room.loadout`·`ownership`·`diy`로 대부분 썼다. 바로 누르면 `RATE`로 거절되므로 0.7초 뒤 한 번 다시 보낸다(e2e에서 재시도를 빼면 실패하는 것 확인).
- 창이 떠 있는 동안 다른 방에 들어가면 제안은 지워진다(방을 나와도 다시 뜨지 않음).
- 확인: `test/lobby-invite-spectate.test.js`(실제 서버·`Match`: 거절 프레임의 방 정보, 판 중 예약, 1인 방·없는 코드), `test/ui/spectator.e2e.test.js` 「invitation link to a full room」(Windows Chrome: 창·방 정보 줄·체크 기본값, 관전 입장과 예약, `RATE` 재시도).

## upstream 0.3.3 화면 가져오기 — 타이틀·로비 허브·협의 선택 (관리자 결정 2026-11-07)

upstream 0.3.3(`dev` eff7d93ab)의 공식 느낌 화면을 손으로 이식한다(GPL-3.0, 그림·동작의 출처는 upstream PR #878·isomerpoi의 허브 작업). upstream은 병합하지 않으므로(하드 포크) 화면별로 다시 짜고, 우리 요소(시즌, 접속 인원, 연합 매칭, 방 참가·관전, 업데이트 소식)는 유지한다. 새 시즌 「규정」 공개(2.0.0)와 함께 나갔다.

- **타이틀**: 첫 방문은 검은 「탭하여 시작」 화면(소리 재생 허락을 받는 탭) → 공식 행사 입장 영상(`ui/allianceScene.js` `mountAllianceIntro`, 30 fps 공식 녹화를 따라 공식 스프라이트 `entry/*`·`prepareBkg/*`를 움직임) → 타이틀. 영상의 효과음은 공식 `act1autochess_g_ui_load`(녹화 1.686 s), 로비 음악은 녹화 2.144 s에 처음부터 시작(`ui/entryFilm.js`). 탭·키로 건너뛴다. 동작 줄이기 설정, 세로 휴대폰, 스프라이트 하나라도 못 받은 경우, 방·판으로 복귀하는 경우에는 영상 없이 바로 타이틀. 전환 막대·케이블·INPUT 판·글자 줄과 조준 상자의 등고선 고리는 스프라이트가 없어 녹화를 보고 그린 평면 도형이다 [추정·화면].
- **규정 시즌 입장 영상**(관리자 결정 2026-11-13, 「공식처럼」): 시즌마다 자기 행사의 영상을 튼다(`ui/entryFilm.js` `filmFor`: 맹약은 위 영상, 규정은 아래, 영상을 추출하지 않은 시즌은 없음). 규정은 공식 클라에서 확인한 허브 패널 `panel_act3autochess_on_entry`의 진입 클립 `autochess_entry_season_on`(legacy Animation, 3.17 s)을 그대로 재생한다(`ui/clipFilm.js`). `tools/local-extract/season_ui.py`가 영상 노드 `canvas_front/entry_anim_season_on`과 검은 덮개 `cover_black_in`의 RectTransform 트리·Image(스프라이트·종류·색·재질)·CanvasGroup 알파, 재질이 그리는 것(셰이더 속성으로 판별: 숫자·ID 시트, 원, 디졸브, 가산 합성), 클립의 모든 키프레임(접선 포함)을 `season/act3autochess/entry/film`에 쓰고, 재생기는 Unity처럼 배치(1280×720 캔버스를 화면에 Expand)하고 Hermite 곡선으로 값을 구한다.
  - 0–2.57 s: 로딩 화면(로고·안내문·ID 카드 넷·로딩 막대와 숫자) → 지도로 확대 → 원과 로고. 2.57 s에 영상 노드가 꺼진다.
  - 2.23–3.17 s: 클립의 허브 부분을 타이틀에 옮겨 튼다(`data-reveal`, `clipFilm.js` `titleReveal`): `canvas_back` → 시즌 배경(배율 1.4→1, 알파), `title_effect/root_title` → 로고(배율 1.15→1, 아래에서 올라옴), `bottom_view` → 로그인 상자(아래에서 올라옴), `top_menu` → 양쪽 위 모서리, `panel_left` → 소개 글·아래 링크·바닥 줄. 공식 허브의 앞 건물 층 `bg_front`가 검정에서 밝아지는 것(2.43–2.77 s)은 우리 배경이 한 장으로 합성돼 있어 빠진다.
  - 소리: 클립 0 s의 `EventPlayUI ON_AUTOCHESS_LOAD3` = `autochess_b_ui_load_3`(`audio.sfx.ui.load3`)을 녹화대로 영상 0.25 s에 튼다. 로비 음악은 녹화(3.1 s까지)에 들리지 않아 클립이 끝나는 3.17 s에 시작한다 [추정·화면].
  - [추정·화면] 공식 녹화(규정, CN, 2026-11)에 맞춘 것: 원 셰이더 중 `mat_shape_circle_soft`는 제 색의 얇은 선, `mat_shape_circle_tile_add`는 옅은 주사선 띠로 그린다. `mat_entry_map_dissolve`의 주사선 지도는 디졸브가 가운데를 지날 때 가장 밝다. `ui_particle`의 입자는 지도 표식을 지나 도는 청록 빛줄기 셋(1.2–1.85 s)으로 그린다. 다른 번들의 스프라이트인 로딩 막대 섬광은 붉은 빛으로 그린다.
  - 탭하여 시작·건너뛰기·동작 줄이기·세로 휴대폰·방·판 복귀 규칙은 맹약과 같다. 그림을 하나라도 못 받으면 영상 없이 타이틀.
- 타이틀 배경은 행사 로비의 밤·노을 20초 순환(`AllianceBackdrop`, 스프라이트를 다 받은 뒤에만; 그 전과 실패 때는 예전 산맥·레이더 배경). 맹약 시즌에서는 점 문장 대신 공식 로고 `entry/season_logo`를 영상이 끝나는 크기로 둔다. 다른 시즌(규정)은 그 시즌에서 추출한 허브 배경과 로고(`ui/seasonArt.js`), 추출이 없으면 점 문장. 휴대폰에서는 로고가 점 문장과 같은 자리를 쓴다(`devices.css`).
- 영상 건너뛰기: 자동화 브라우저(`navigator.webdriver`)에서는 영상을 틀지 않는다 — 탭을 기다리며 화면을 몇 초 덮어 브라우저 시험이 멈춘다. 화면 확인 스크립트는 페이지가 열리기 전에 `__SP_ENTRY_FILM__ = true`를 두면 영상을 본다.
- **로비 허브**(`screens/lobby.js`): upstream 허브 배치에 우리 요소를 넣은 시안대로(관리자 결정 2026-11-07). 가운데 레이더 속 문장과 시즌 제목, 왼쪽 위 「업적 통계」 카드(박사 이름·번호, LV·트로피, 아래 「업적 통계」 절의 창을 엶), 그 아래 방 참가 칸(초대 코드·방 참가·관전·최근 코드)과 작전 팁 | 업데이트, 오른쪽 위 S.W.E.E.P. 보고서(아래 「S.W.E.E.P. 보고서」 절)·오퍼레이터 설정 판(입구 두 개 폭 그대로), 오른쪽 아래 입구 셋: 단독 / 연합 / 연합 매칭(카드 안 왼쪽 위에 그 시즌 전체 대기 인원과 모든 시즌의 공개방 수 — 「랜덤 매칭」 절 「공개방」; 카드 위 줄은 2026-11-20에 지움). 위 막대: 돌아가기·핑·접속 인원·설정(네모)·전체 화면(네모, 브라우저가 전체 화면을 못 하면 없음 — iPhone Safari), 오른쪽에 시즌 칩. 전체 화면 자리는 게임 방법 단추였다(관리자 요청 2026-11-18, 대기실도 같음). 게임 방법은 타이틀과 판 시작 단계 머리, 판 안 메뉴에 남는다. upstream의 로비 배경·음악 바꾸기(자체 그림)와 판(버전) 고르기는 가져오지 않았다. 높이 520 px 이하(가로 휴대폰)는 upstream처럼 왼쪽 열을 숨기고 오른쪽 판에 「업적 통계」와 「방 참가 · 관전」을 더한다 — 2026-11-08부터는 폭 760 px 미만 휴대폰만(아래 「새 시즌 UI 다듬기」).
- **흐름**: 단독·연합 매칭 → 시뮬레이션 선택(협의 선택, 전체 화면) → 시작. 연합 → 시뮬레이션 선택(연합, 관리자 결정 2026-11-08): 시즌·규칙·인원 줄과 난이도 카드에서 고른 값으로 「방 만들기」(`room.create`), 대기실 아래 막대가 같은 창을 열어 바꾼다(아래 「대기실·협의 가동」). 공식 방 만들기 화면 `auto_chess_room_select_state`는 만들 때 설정이 없고 방에서 고친다 — upstream과 2026-11-08까지의 우리도 기억된 난이도·규칙으로 바로 방을 만들었지만, 방을 만든 뒤 따로 고쳐야 해 바꿈. 방 참가는 허브 왼쪽 칸(2026-11-08까지는 이 화면에도 참가 카드가 있었다 — 아래 「새 시즌 UI 다듬기」).
- **협의 선택의 규칙 줄**(오른쪽 열 위, 관리자 결정 2026-11-08): 단독은 규칙(클래식/캐주얼/커스텀 ⚙), 연합 매칭은 규칙(커스텀 잠김)·인원 두 줄, 대기실의 협의 선택은 규칙·인원. 줄 상자는 난이도 카드 열과 같은 폭(목록의 좌우 여백 .5rem / .06rem)이고 라벨은 가장 긴 라벨 폭에 글자를 벌려 맞춘다. 단추는 공식 난이도 선택 창 `auto_chess_mode_choice_pop_view`의 매칭 범위 스위치(`btn_range_switch`) 모양 — 어두운 캡슐 트랙(`range_bg`: #0d0d0d, 1 px 흰 24 % 테두리) 안에서 고른 칸이 흰 캡슐(아래 그림자)이고 가장 넓다(두 칸이면 공식처럼 약 75 %, 세 칸이면 약 반), 안 고른 칸은 회색 글자(`.rtrack`, css/screens/room.css). 고른 칸의 캡슐은 빗금 없는 흰 80 % 단색 — 공식 허브의 개인/연합 모의 스위치 그림(`panel_act3autochess_on_entry` `btn_select`: `btn_mode_select`)과 같게(관리자 요청 2026-11-18, 공식 CN 허브 스크린샷). 매칭 범위 스위치 자체의 `range_selectbg`에는 옅은 빗금이 있어(CN·EN 같음) 「빠른 매칭」 스위치(`.qrange`)만 그 빗금을 쓴다. 커스텀을 고르면 프리셋 이름·공식과 다른 설정 수는 왼쪽 설명판 끝 줄 「커스텀 규칙 · …」(`CustomBrief`) — 오른쪽 열은 규칙과 관계없이 같은 배치. 규칙·인원·난이도 카드마다 그 대기열의 대기 인원, 단추는 「매칭 시작」.
- **빠른 매칭 스위치**(관리자 결정 2026-11-08): 공식 매칭 범위 「넓게 / 정확」 = 빠른 매칭 켬(난이도만 맞춤) / 끔(규칙·인원까지). 그래서 공식 자리와 모양 그대로 시작 단추 바로 위 가운데의 범위 스위치 「빠른 매칭 | 정밀 매칭」(`QuickRange`, role switch): 고른 쪽 흰 캡슐이 트랙의 74 %에 아이콘·이름, 다른 쪽은 회색 아이콘만(공식 `wide_icon` / `accurate_icon`, 소재 `room/*` — 미러가 대기실 프리팹 아래에 둠; 아이콘이 없으면 이름). 그 위 안내 줄은 공식 tips처럼 가운데: 끔 「같은 난이도·규칙·인원을 고른 박사들과 동맹을 맺습니다」, 켬 「규칙과 인원은 매칭된 대기열을 따릅니다」.
- **빠른 매칭 화면**(서버 규칙은 위 「랜덤 매칭」의 「빠른 매칭」): 켜면(A3, 관리자 결정 2026-11-07) 규칙·인원 줄은 그대로 단추만 비활성, 난이도 카드에는 그 난이도 전체 대기 인원(`lobby.queueCounts`의 `quick` + `counts` + `counts8`, `quickWaiting`), 단추는 「빠른 매칭 시작」(`room.queue { quick: true }`). 켬/끔은 `lobby.quick`에 기억한다. 대기 창은 「같은 난이도 대기 중인 박사: n」, 수락 창은 그룹의 규칙·인원(「클래식 · 4인 · 빠른 매칭」). 스위치만 남긴 A4는 화면을 본 뒤 바꿀 수 있는 후보다.
- 1600×900에서 연합 매칭(규칙·인원 두 줄 + 시작 단추 위 빠른 매칭 스위치)도 난이도 카드 네 장 전체(full)가 들어간다(빠른 매칭이 세 번째 줄이던 2026-11-07 배치는 「설명을 왼쪽 요약으로」 단계였다).

## 전략 선택 중 적 정보·전장 다시 보기 (관리자 결정 2026-11-18, PR #18)

- 왼쪽 결정 순서 아래 한 줄에 「적 정보 | 맹약 정보」 두 단추(관리자 결정 2026-11-18, 시안 2 — 처음 PR의 「시뮬레이션 정보」 위 「적 정보 · 전장」 단추를 바꿈), 그 아래 「오퍼레이터 설정」. 적 정보(`敌方情报`, 아이콘은 그 창의 적 칸 머리 아이콘 `img_title_icon_enemy`를 다른 단추 아이콘 색으로 — 관리자 결정 2026-11-18, 그림이 없는 설치에서는 `target`)는 보스·특훈 적·전장 창을, 맹약 정보(`盟约信息`, 전에는 「시뮬레이션 정보」 `本局信息`)는 지금까지의 핵심·부가 맹약·금지 오퍼레이터 창을 연다. 두 창 제목은 단추 이름을 따르되 화면에는 내지 않고 화면 낭독기에만 남긴다(`Modal`의 `hideTitle` → `sr-only`; 창 안 칸 머리가 이미 「적 정보」 등을 적어 같은 글이 두 번 나오므로, 관리자 결정 2026-11-18). 규정 3/3 「선발 편성 확정」 화면(`diyChoose.js`)도 같은 줄·같은 두 창을 쓴다(`bandDraft.js DraftInfoButtons` 하나를 두 화면이 그림 — 처음에는 3/3에 옛 「시뮬레이션 정보」 단추 하나만 남아 적 정보가 없었다, 관리자 제보 2026-11-18). `MatchInfoDialog`의 `title` 기본은 「시뮬레이션 정보」이고 게임 화면 서랍의 「시뮬레이션 정보」 탭은 그대로. 아래 「오퍼레이터 설정」 단추는 브리핑 화면처럼 아이콘·글을 가운데로(같은 날 결정). 두 단추는 반씩 나눠 좌우 여백을 줄여, 휴대폰 가로에서도 「맹약 정보」가 잘리지 않는다. 적 정보 창은 시뮬레이션 정보 창의 틀·상태 줄·닫기 단추를 같이 쓰되 폭은 `intel-dlg`(`max(8.5rem, 640px)`)로 더 좁고, 보스·특훈 적 아래 전장을 세로로 놓는다.
- `ui/matchIntel.js MatchIntel`을 브리핑과 전략 선택 창에서 같이 사용한다. 최종 공세 라운드·보스 능력·특훈 적·커스텀 전장 풀과 시즌별 공개 규칙은 브리핑과 같다. 맹약 클래식의 전장은 미확인, 규정 시즌은 기존처럼 공개한다. 공개 전장의 그림 리소스가 없으면 「전장 미리보기가 없습니다」를 표시한다.
- 차례 변경·자신의 전략 선택 시 창이 닫히며, 하단에는 기존 시뮬레이션 정보와 같은 차례·남은 시간 또는 선택 완료 상태를 표시한다. 닫기·Esc·바깥 클릭은 기존 `Modal` 동작을 따른다.
- 로컬 화면 확인: `/dev/game-mock.html?phase=BAND_DRAFT&ruleset=casual&variant=intel&lang=ko&shot=1`. `ruleset=classic`으로 전장 비공개를 확인한다. 기존 브리핑과의 표시 일치, 창 열기·닫기·차례 변경, 데스크톱과 휴대폰 가로·세로를 브라우저로 확인했다.
- 휴대폰 가로 화면은 글자·보스 그림·여백을 줄이고 전장 제목과 이름을 한 줄에 놓아, 보스·특훈 적·전체 지도를 스크롤 없이 함께 표시한다. 세로 화면도 작은 보스 그림과 적 유형 목록으로 축소한다. PR 캡처는 창 열림 애니메이션이 끝난 뒤 촬영한다.
- 재발 방지: `test/ui/match-intel.e2e.test.js`, `test/ui/match-info.test.js`(「the briefing, the strategy draft and the in-game 本局信息 tab all read ui/matchInfo.js」 — 전략 선택·3/3 두 화면이 같은 줄과 두 창을 그리고 옛 `本局信息` 단추가 없음).

## upstream 0.3.3 화면 가져오기 — 전략 선택 (관리자 결정 2026-11-07)

전략 선택(BAND_DRAFT, `screens/bandDraft.js`·`css/screens/draft.css`)의 본문을 upstream 행사 화면 배치(upstream PR #643)로 손 이식했다. 시안을 고른 뒤 구현했고, 새 시즌 「규정」 공개(2.0.0)와 함께 나갔다.

- **배치**: 왼쪽 결정 순서는 이름 카드 줄(초상·이름·상태, 옆에 전략 칸 — 결정 중 ⌛, 대기 •••, 고른 전략 — 과 칸 밖 ✓; 결정 중인 줄은 민트 테두리와 ▶; 공식 그림이 있으면 아래 「다듬기」). 가운데는 전략 초상 4열 벽(이름은 아래 띠, 고른 것은 SELECTED 모서리 괄호와 아래 삼각, 팀원이 고른 것은 붉은 띠 「팀원 선택 완료」와 그 팀원 아바타). 오른쪽 상세는 upstream과 달리 **항상 열려** 있고(선택이 처음부터 시간 초과 기본 전략에 있으므로) 괄호 친 큰 그림, 「초기 HP」 칸, 이름, 【효과】 설명, 그 아래 선발 프리셋 줄, 맨 아래 「건너뛰기」(연합)와 「선택 확인」(흰 단추).
- **우리 것 유지**: 위 머리줄은 브리핑과 같이 쓰는 우리 `StepHeader` 그대로(관리자 결정 2026-11-07 — upstream 머리줄의 「전략을 선택하세요」·건너뛰기 줄은 없음). 금지 맹약을 보는 입구는 왼쪽 아래 하나, 이름은 「시뮬레이션 정보」(`本局信息`, 같은 결정; 창은 우리 `MatchInfoDialog` 그대로 — 2026-11-18부터 「적 정보」 옆 「맹약 정보」, 위 「전략 선택 중 적 정보·전장 다시 보기」). 그 아래 오퍼레이터 설정, 연합의 시간 초과 안내. 선발 프리셋 줄·연결 배지(카드 오른쪽 위)·8인 압축 줄·편성 확인 칸도 그대로. 카드의 LP 숫자는 뺐다(상세의 「초기 HP」에 있음).
- **휴대폰**(높이 500 px 이하): 상세의 그림을 줄이고 선발 프리셋 줄은 「선발 프리셋 · <선택>」 드롭다운 한 줄만(시안대로).
- **가져오지 않은 것**: 상세를 누를 때만 여는 동작, 선택 뒤 벽을 「已选定策略」로 바꾸는 화면(선택 뒤에도 선발 프리셋을 바꿀 수 있어야 함), 내 차례 띠(`ui/turnBanner.js`), 전략 업적 배지·통과 횟수(업적 통계와 함께), 선택이 끝난 뒤 잠깐 붙잡는 화면(협의 가동이 BATTLE_CHECK 3초를 다 쓰므로 넣지 않음, 아래 「대기실·협의 가동」).
- **다듬기**(관리자 결정 2026-11-08, 시안 뒤): 상세는 공식 `panel_team_detail`처럼 **설명만** 스크롤하고(아래 끝이 흐려짐) 그림·이름·선발 프리셋은 고정, 프리셋 칸은 조금 작게 해 티어 판 오른쪽에 여백. 「건너뛰기」와 「선택 확인」은 같은 폭 두 칸(우리 단추), 건너뛰기 아이콘만 공식 화살표 — 공식 클라는 이 화살표를 따로 두지 않고 `btn_skip` 캡슐 안에 그려 두므로 그 자리를 한 번 잘라 흰 글리프로 바꿔 쓴다(`cutSkipArrow`). 다 쓴 건너뛰기는 「(사용 완료)」를 이름 아래 작게. 왼쪽 열은 장식·이름 카드·단추·안내문이 한 시작선에서 시작하고, 상태 칸은 카드 높이와 같은 정사각. 결정 중 칸은 누구 차례든 공식 모래시계 `shallow_main`(손가락 `youturn_finger`는 공식에선 위 막대 「당신의 차례」 쪽 그림이라 이 칸에서 뺌; 8인 압축 줄은 모래시계만). 공식 그림(`data/assets.json` ui `bandChoose/*`)이 모두 있을 때만 두 부분을 공식 소재로 그리고, 없으면 위 CSS 모양 그대로: 상세는 `team_info_back` 바탕·`team_icon_frame`(Sliced) 그림 틀·`team_hp_back` HP 칸·`team_id_title`/`team_intro_title` 제목 판, 왼쪽 열은 `prefab_auto_chess_band_choose_player_card_item`대로 줄 배경 #373737 32 %, 카드 81 · 상태 칸 81(줄 100 기준), 대기 = #505050 40 % 위 `player_card_waiting` 점, 결정 중 = `player_card_selecting` 판(111) 위 모래시계와 「결정 중」, 고른 전략 = `player_card_team_frame` 안 + 옆 `player_card_ready`, 내 줄 = `myself_highlight`(`player_card_self_frame` Sliced를 줄 위에, `icon_self_room` 꼬리표, 왼쪽 `team_list_selected_arrow`), 판은 `panel_player`의 `player_list_back`(Sliced)·`player_list_back_dec`·`player_list_dec_back`. 크기는 줄 높이에 맞춘 단위라 휴대폰에서도 같은 비율. [추정·화면: 내 줄 화살표의 방향(오른쪽을 가리키게 90° 돌림)·흔들림, 결정 중 칸 안 모래시계와 글자의 자리, 상세 제목 판의 크기는 공식 화면과 나란히 보지 않음]
- 「건너뛰기」 아이콘과 글자 간격은 다른 `Button`과 같은 `.1rem`(`components.css .btn`), 옆 안쪽 여백도 `.1rem`(휴대폰 절반 폭 칸 79.6 px의 안쪽 66.4 px에 아이콘·간격·글자가 한 줄로 들어가야 함 — 더 넓으면 아이콘이 윗줄로 꺾임)(관리자 결정 2026-12-21, 시안 비교 뒤 A안). 화면: `css/screens/draft.css .draft-skip`.
- 확인: `test/ui/bandDraft.test.js`·`match-info.test.js`·`eight-player-ui.test.js`·`diy-presets.test.js`, 브라우저(Windows Chrome) `test/ui/mock.e2e.test.js` 「band pick」·`devices.e2e.test.js` 「match HUD … fits」(네 기기). 화면: 단독 실제 판(1600×900, 휴대폰 가로 844×390)과 목업 하네스의 연합 4인(같은 두 크기), 목업 하네스에 8명을 넣은 연합 8인(같은 두 크기; 휴대폰은 줄 목록이 스크롤) — 시안과 같은 배치, 휴대폰의 「건너뛰기」가 넘치던 것을 고침.

## 전략 효과 이름은 한 번 (2026-12-21, 관리자 제보)

- 전략 설명(`bands.json` `desc`·`descRaw`)은 모든 언어에서 효과 이름 머리로 시작한다: 중국어 「【协力共进】」, 한국어·영어 표는 「[협력 전진]」·「[Joint Advance]」. 효과 이름을 제목으로 따로 보이는 화면은 설명의 그 머리를 떼고 보인다 — 「본 판 정보」 서랍의 전략 칸(전략 이름 옆 작은 효과 이름), 강화 효과 목록(항목 이름), S.W.E.E.P. 보고서 전략 상세(효과 이름 제목). 전에는 셋 다 「협력 전진」을 두 번 보였다(관리자 제보 2026-12-21: 전략 팽 `band_fang`). 전략 선택 화면의 설명은 제목이 전략 이름이라 거꾸로, 머리가 없는 설명에만 「【효과】」를 앞에 붙인다.
- 한 곳에서 판정한다: `ui/gameComponents.js` `namesHead`(설명이 이미 이름을 머리로 다는지 — 【…】와 [ … ] 둘 다)·`withoutNameHead`(맨 앞 머리와 그 뒤 빈칸·줄바꿈을 뗌), 전략 이름을 제목으로 단 곳의 「【효과】」 머리 `bandEffectHead`(전략 선택은 아직 `screens/bandDraft.js`의 같은 함수, 팀원 정보 창 전략 창은 `ui/gameComponents.js`)도 `namesHead`를 읽는다. 이름과 똑같은 머리만 뗀다 — 규정 단계 머리 「【溃心领域-1级】」(단계가 붙음)는 그대로. 액티브 전략 툴팁은 제목이 전략 이름이라 설명을 그대로 둔다.
- 재발 방지: `test/ui/bandDraft.test.js` 「views titled with the effect name drop the text's own head」(두 시즌·모든 언어의 전략 전부), `test/ui/player-detail.test.js` 「the strategy 🔍 opens a small window…」(전략 창의 실제 설명).

## upstream 0.3.3 화면 가져오기 — 대기실·협의 가동 (관리자 결정 2026-11-07)

대기실(`screens/room.js`·`css/screens/room.css`)을 upstream 행사 대기실 배치(upstream PR #643·0.3.3)로 손 이식하고 우리 요소를 시안대로 넣었다. 판 시작에는 upstream 「协议启动！」 화면을 upstream 순서대로(우리 로딩 화면보다 먼저) 붙였다. 새 시즌 공개 때 함께 공개한다.

- **좌석 카드**(관리자 결정 2026-11-08, 4차 시안 A): 공식 좌석 카드 `player_solt_item_room`을 그 배치와 소재로 그린다 — 카드 234×486 단위(room.css `--u`, 열 폭과 줄 높이 안에서 가장 크게; 줄 높이는 `useSeatBox`가 잰다), 칸마다 프리팹 자리·크기: 카드 바탕 `bg_normal2`(9분할), 위 띠 `bg_top_normal`(준비하면 `bg_top_ready`)과 위로 뻗은 선 `select_deco_line`, 초상(명함 오퍼레이터, 공식은 모델) 위 막 `front_matte_normal`과 틀, 카드 아래쪽에 겹친 명함(`btn_card`: 아바타·이름·DOCTOR #번호; 내 것은 `card_deco_self` 틀·왼쪽 `icon_self_room`·오른쪽 위 ⋯ `btn_card_detail`), 방장의 내보내기·AI 빼기 `btn_kick`(오른쪽 위 모서리), 연결 끊김 띠 `bg_disconnect`·`icon_disconnect`. 준비한 카드(그리고 준비하지 않는 방장 카드)는 민트 막(`front_matte_select2`·`front_matte_select1`)·민트 틀·카드 밑 갈래선(`select_deco_down1`·`select_deco_down2`)과 상태 「준비 완료」(`icon_prepared`)·왕관 「생성자」 — 민트는 공식보다 옅게(관리자 결정 2026-11-08). [추정·화면: 프리팹의 막·선 색은 애니메이션 자리표시라 실제 색과 세기는 화면으로만 앎 — 민트는 우리 것] 준비하지 않은 박사는 상태 글자 없음(공식처럼 회색 띠·틀만, 관리자 결정 2026-11-08). 위 「생성자」 배지(`tag_host`)는 두지 않는다(두 번 보였다, 관리자 결정 2026-11-08). 빈자리는 `bg_empty`, 「+ 초대」(`bg_plus`, 초대 코드 복사; 첫 빈자리는 아래에 그 설명 한 줄 — 공식 `variant_first_empty`), 선 `card_line`, 빈 명함 자리 `card_empty` 안에 방장의 「AI 팀원 추가」; 관전자·매칭 중에는 공식 대기 그림 `bg_guest`. 소재가 하나라도 없는 설치는 같은 칸을 CSS로 그린다(`seatArt`). 8인 방은 두 줄 네 장, 짧은 화면(높이 520 px 이하)은 한 줄 여덟 장(두 줄이면 카드 폭 55 px라 못 읽음, 관리자 결정 2026-11-08; 640 px 폭에선 준비 글자 대신 아이콘만).
- **명함 오퍼레이터**(`ui/seatArt.js`, 서버 `room.card`): 내 명함의 ⋯ → 메뉴(공식 `group_unfold`: `unfold_matte`·`unfold_bg_normal`)의 「일러스트 변경」(명함 아이콘 `icon_card`; 관리자 결정 2026-11-08, 그림 위 단추에서 옮김)이 고르기 창(검색·희귀도·「기본」)을 연다. 고른 것은 이 브라우저에 기억하고(`room.card` 설정) `ui/cardSync.js`가 접속할 때마다 보낸다. 고를 수 있는 오퍼레이터는 이 서버가 내놓은 시즌 어느 것이든의 보이는 비선발 기물과 이 서버가 내놓은 선발 오퍼레이터다 — 방의 시즌과 상관없이(관리자 요청 2026-11-18, 스킨 `room.skins`와 같은 방식). 예외로 어느 시즌에도 없는 오퍼레이터를 `shared/cardOperators.js CARD_EXTRA_OPERATORS`에 둔다(관리자 결정 2026-11-20, 플레이어 요청: 로도스 아일랜드 그림자 부대 `char_4215_buddy`; 2026-11-21 허드벨스 `char_4170_hdbell` — CN 전용이라 立绘는 CN 클라 번들에서 `chararts_extract.py --id`로) — 모든 시즌의 목록에 들고 기본 풀에는 들지 않는다. 이름·희귀도는 생성기가 캐릭터 표에서 읽고(`cardExtra`, 표에 없으면 생성이 멈춘다), 그림은 아바타·초상·전투 정면 모델(`tools/assets/plan.mjs cardOperators`: 뒷모습·스킬·음성 없이; 정면 모델은 아래 「협의 가동 VS 화면」이 그림, 관리자 결정 2026-11-28)과 E0 立绘(`chararts_extract.py`가 `cards.json`을 읽는다), 이름 번역은 `tools/build-i18n.mjs`가 이름 표에 넣는다(KR 캐릭터 표에 없는 동안은 `public/i18n/ko/manual.json`, 영어는 `tools/i18n/fallback-remake.json`). 스킨은 시즌 오퍼레이터만 고르므로 기본 그림만 나온다. 목록은 생성기가 한 번 만든다: `tools/build-data.mjs`가 모든 시즌의 기물·선발 자료로 `data/cards.json`을 쓰고(`shared/cardOperators.js buildCards`, docs/DATA.md §19), 서버(`server/lobby.js cardAllowed`, 다른 것은 BAD_MSG)와 고르기 창(`ui/seatArt.js cardOperators`, 이름은 덮어쓰기의 이름 표 `data.localeName` — 기물 기록과 같은 이름, 2026-11-18 네 언어 560개 기록에서 대조)이 그 파일만 읽는다. 세션과 좌석에 두어 방 전체에 `seats[].card`로 보인다. 판에는 겉모습으로만 넘긴다 — 규정 협의 가동 VS 화면이 그리는 `players[].card`(아래 「협의 가동 VS 화면」; 고르지 않은 사람은 아래 기본 오퍼레이터를 서버가 같은 규칙으로 채움), 규칙은 읽지 않는다. 같은 그림이 전략 선택의 결정 순서 이름 카드 뒤에도 깔린다(upstream처럼, 방의 `seats[].card`, 같은 `ui/seatCards.js useCardOperators`). 고르지 않으면 박사 번호의 해시로 방 시즌의 5★·6★ 기물 하나(`cards.json`의 `pool`) — 모든 화면에서 같다(기본 풀에 다른 시즌을 섞으면 내놓는 시즌에 따라 기본 그림이 달라진다). 그 규칙은 `shared/cardOperators.js cardPool`·`defaultCard` 한 곳이고 좌석 카드(`ui/seatArt.js`)와 서버(`server/lobby.js matchCard`)가 같이 쓴다. 재발 방지: 원인 제거 — 목록 규칙은 `buildCards` 한 곳(서버·클라의 손 규칙을 지움); `test/ui/room-cards.test.js`(`cards.json`이 지금 자료와 같은지·기본 풀), `test/lobby-card.test.js`(다른 시즌 오퍼레이터, 예외 오퍼레이터), 예외 목록은 `test/ui/room-cards.test.js` 「CARD_EXTRA_OPERATORS」·`test/assets.test.js` 「buildPlan cardOperators」·`test/local-extract.test.js` 「chararts on this machine」(立绘 추출 빠짐, 추출물 있는 곳에서만). [추정·자료 없음: 공식 카드는 계정 비서(名片形象)를 보이는데 이 리메이크엔 계정이 없어 자리에서 고른다; 기본 오퍼레이터 규칙은 리메이크 규칙]
  - 그림(관리자 결정 2026-11-18, 사용자 제보 「너무 크게 확대된다」): 카드는 180×360 반신 초상이 아니라 立绘를 그 그림 프리팹 `illust_*`의 RectTransform(`m_SizeDelta`·`m_AnchoredPosition`) 틀로 그린다 — 상세 카드가 쓰는 저장 쌍(`ILLUST_SIZE`·`ILLUST_OFFSET`)이 아니다. 근거: 관리자가 준 공식 결산 화면(좋아요를 누르는 플레이어 카드 넷, 1920×1080) — 카드 폭 338 px = 234단위, 그림을 맞추면 엑시아 더 뉴 커버넌트의 스킨(`char_1041_angel2@iteration#6`)과 모스티마의 스킨(`char_213_mostma@ambienceSynesthesia#6`)이 RectTransform으로는 같은 배율(틀 1단위 = 카드 .7295단위, 두 장 1% 안)과 같은 중심(그림 칸 중심에서 아래로 39.5단위, 2단위 안)에 오고, 저장 쌍으로는 배율 2%·중심 12단위가 어긋났다. 추출기 `chararts_extract.py illust_rect`(스킨은 `skin_extract.py`가 같은 함수로)가 틀을 `rect`로 적고(상세 카드 창으로 자른 그림이면 그 조각의 자리로 옮겨서, `part_in`), 카드는 `ui/seatArt.js seatIllust`·`cardSkinArt(…, { by: 'rect' })`로 고른다. 고르는 순서: 스킨 立绘(스킨 자료를 받고 그 판이 캐시에 있을 때) → 스킨 초상 → 기본 立绘 → 기본 초상. 초상은 칸 폭에 맞춰 위에 붙인다(초상 자체가 이미 가까이 자른 그림). [추정·화면: 대기실 카드는 결산 카드와 같은 크기·같은 배치로 본다 — 공식 대기실은 모델을 띄워 그림을 재지 못함] 재발 방지: `test/ui/room-cards.test.js` 「seat card 立绘 placement」(측정값), `test/local-extract.test.js` 「illust_rect + part_in」, `test/local-extract-skins.test.js` 「illust_picture」.
- **위 막대**: 나가기(공식 그림, 아래 「판 밖 나가기 단추」), 「연합/단독 시뮬레이션」, 통계·설정·전체 화면(네모 단추, 아이콘은 셋 다 흰색 22 px이고 민트는 눌린 상태 — 전체 화면 켜짐 — 에만, 관리자 결정 2026-12-21 시안 tools A: 민트는 「고름·진행」이라 설정·전체 화면의 전역 민트 규칙(`game.css`)을 없앴고 허브 위 막대의 같은 두 단추도 흰색이 됐다(그 두 부품은 방·허브에만 쓰인다; 타이틀 연결 줄과 전투 HUD 모서리의 설정·전체 화면은 별도 부품이라 그대로); 터치에서도 보이는 크기를 키우지 않는다(2026-12-19 규칙, 터치 칸은 `devices.css`의 보이지 않는 칸); 전체 화면은 지원하는 브라우저만, 관리자 요청 2026-11-18 전에는 게임 방법), 오른쪽에 초대 코드(복사·링크). 시즌 배지는 두지 않는다 — 아래 모드 막대에 있다(관리자 결정 2026-11-08, 11-07 시안 A의 「위 막대 배지」를 바꿈). 짧은 화면(높이 520 px 이하)에서는 설정 단추들(공식 그림이 없는 설치에서는 「초대 코드」 글자도)이 빠지고 오퍼레이터 설정 단추(글자 포함)가 초대 코드 왼쪽에 온다 — 그 글자는 11 px 한 줄(`.rs-top__right .rs-loadout`, 관리자 결정 2026-12-21 시안 loadout A; 전에는 7.2 px, 판 93→121×34). 재발 방지: `test/ui/hub-polish.test.js` 「the room's tool squares」.
- **대기실 초대 코드 상자·시작 단추의 공식 모양**(관리자 결정 2026-12-22, 시안 A·공식 단추): 로컬 클라 그림 여덟(`screens/room.js roomArt`, `ui/outer`)이 다 있으면 `.rs`에 `has-room-art`가 붙어 `css/screens/room.css`의 공식 모양을 쓰고, 하나라도 없으면 지금까지의 CSS 판(`.proto-start`·`.rs-key`)이다. 공식 `auto_chess_room_state/view/panel_detail`, `--k` = 1단위(`--ui-u`). 상자 `btn_room_id`: 바탕 `bg_room_id` 높이 42, 화면 오른쪽에서 18·위에서 가운데 42, 제목 18 #b5b5b5, 세로선 2×20 흰 20 %, 번호 25 흰 50 %(글꼴은 우리 숫자 글꼴, 공식은 OpenSans-Semibold), 복사 `btn_bg_duplicate` 135×53(보이는 판 117×34) 글자 22 #0d0d0d. 링크 복사 단추는 공식에 없어 같은 판을 46×34로 줄여 복사 오른쪽. 단독 방의 「1인 전용」도 같은 바탕·높이. 휴대폰에서도 제목이 보이고, 옆 「오퍼레이터 설정」·「콘솔 모드」 단추는 상자 높이(42단위)에 맞춘다. 터치: 보이는 크기 그대로, 복사의 누르는 칸이 상자 전체(공식 `hotspot`) × 44 px — 터치에서는 번호 글자를 골라 복사할 수 없다. 시작 단추 `btn_ready_launch_toggle` 318×70: 방장 가능 `group_able_game`(`btn_match_normal` + 방장 아이콘), 불가 `group_disable_game`(`btn_match_grey`, 글자 #b4b4b4), 손님 준비 전 `group_ready`(손님 아이콘), 준비함 `group_cancel_ready`(`btn_match_cancel`, 라벨 「준비 취소」 #1e1e1e). 관전 「착석」·「자리 예약」·「예약 취소」는 앞의 판을 쓴다(착석 아이콘은 우리 `Icon user`), 꺼진 손님은 회색 판 + 같은 아이콘을 뒤집어 밝게. 글자 칸 133.56×58.9, 29부터 bestFit(`ui/fitLine.js fitLinesRef`, 두 줄). 공식과 일부러 다른 것: 단추의 세로 자리(우리 모드 막대·공개 토글과 같은 줄), 링크 단추, 번호 글꼴, 상자 누르기 복사는 터치에서만. 공식 대기실 화면은 못 봤고 프리팹 값과 `compare`(단추 네 상태 2 px 안)로 맞췄다 [화면 미확인]. 재발 방지: `test/ui/room-official-art.test.js`.
- **채팅과 오퍼레이터 설정**: 채팅은 좌석 왼쪽 열(좌석이 그만큼 좁아짐), 접으면 그 자리의 단추. 데스크톱은 채팅 아래, 시작 단추와 같은 줄에 채팅 폭의 오퍼레이터 설정 단추(관리자 결정 2026-11-08, 안 A: 오른쪽 위는 방을 공유하는 정보 자리이고, 준비 → 시작이 아래 줄에 모이며, 브리핑도 오퍼레이터 설정이 「준비 완료」 옆이다). 짧은 화면도 채팅은 같은 왼쪽 열(위 막대 단추가 아님), 좌석과 아래 줄은 그 오른쪽, 상태 줄은 가운데 정렬(관리자 결정 2026-11-08).
- **아래**: 준비 수·상태 줄·관전석(방장은 좌석 수 고르기)·「AI 팀원은 마지막에 선택」이 한 줄, 그 아래 모드 막대, 공개 토글(2026-11-20 「빈자리 매칭」 대신 — 「랜덤 매칭」 절 「공개방」)과 큰 「시뮬레이션 시작 / 준비 완료」 단추(관전자는 입석·좌석 예약). 모드 막대는 이름을 줄이지 않는다(관리자 결정 2026-12-22): 난이도 이름이 자리보다 길면(영어 「Ultimate Simulation」) 낱말 사이에서 두 줄로 쓰고, 높이 520 px 이하·폭 780 px 이하 휴대폰에서는 칸 간격을 좁히고 모드 코드를 뺀다(`.rs-foot .rs-mode`; 공개방 줄의 캡슐은 그대로). 좌석 카드의 글자(상태·이름·「나」·「초대」와 그 설명·그림 없는 아바타의 첫 글자)는 줄 높이 1.45로 한글 글꼴의 글자 높이를 담는다.
- **모드 막대**(관리자 결정 2026-11-08): 공식 대기실 `auto_chess_room_state`의 `group_mode`를 그 소재로 그린다 — 어두운 캡슐 하나(`bg_mode` 9분할), 흰 20 % 세로선(2×23), 「시즌 | 규칙 | 난이도 | 인원」, 난이도는 공식 아이콘(`icon_easy|normal|hard|abyss`)과 그 색의 글자·빛(`light_mode`; 표준 #ffa015, 험지 #f25203, 극한 #e32525, 초월 #ff0024 — 프리팹의 root_easy·normal·hard·abyss를 난이도 순서대로 맞춤), 끝에 둥근 전환 단추(`btn_switch_mode`). 칸 이름 글자는 없다(공식처럼). 크기는 공식 1280×720 캔버스 단위(.015rem)의 0.8배(칸이 공식 둘 → 넷), 짧은 화면은 단추 옆에 들어가게 .013rem. 막대 전체가 단추 하나다 — 공식 `btn_switch`의 터치 영역이 막대 폭(378×60)이라 어디를 눌러도 협의 선택(`ProtocolSelect`)이 방 위에 열린다. 방장은 규칙·인원·난이도를 고르고 「확인」으로 보내고(규칙 → 인원 → 난이도 순, 인원 4 → 8은 AI 자리가 빠지면 먼저 물음, 서버가 받으면 닫힘), 커스텀 규칙은 규칙 줄의 ⚙로 편집·보기. 다른 박사와 매칭 중인 방장은 읽기만 하고 전환 단추가 없다. [추정·화면: 방장이 아닌 박사의 공식 화면은 녹화가 없다] 인원 줄은 방에서만 쓰는 협의 선택의 줄(5명 이상 앉았으면 8에 고정). 소재가 없는 설치에선 어두운 캡슐과 우리 아이콘. 옛 ⚙ 「연합 설정」 창은 없앴다 — 같은 설정이 막대와 협의 선택에 다 있었다(관리자 결정 2026-11-08).
- **시즌**(관리자 결정 2026-11-07, 시안 A): 방의 시즌은 모드 막대 맨 앞에 보이기만 한다 — 방은 만든 시즌을 끝까지 쓰고, 다른 시즌은 방을 새로 만든다. 연합 방식 선택의 「방 만들기」 칸에 인원 옆 「시즌」 스위치(로비의 시즌 고르기와 같은 값). 공개 시즌이 하나면 둘 다 없다(위 「위수협의 시즌 고르기」).
- **커스텀 방의 빈자리 매칭**(2026-11-20 지움 — 「공개방」; 위 「랜덤 매칭」의 「커스텀 방의 빈자리 매칭」): 커스텀 방에도 「빈자리 매칭」 단추가 켜지고, 배지는 그 난이도의 빠른 매칭 대기 인원(커스텀 방은 빠른 매칭 박사만 채움). 빠른 매칭 박사의 수락 창은 `room.matchFound`의 `custom`으로 「커스텀 · 공식과 다른 설정 n개」와 요약 줄(`ui/customSummary.js`)을 보인다.
- **협의 가동**(`ui/protocolBoot.js`·`css/screens/protocol-boot.css`; 설정 → 화면 「협의 가동 VS 화면」을 껐을 때만, 시즌과 상관없이 — 켜져 있으면(기본) 아래 「협의 가동 VS 화면」): 공식 표의 BATTLE_CHECK 단계(「协议启动」, 3초)의 첫 프레임부터 「협의 가동!」 화면(공식 `battleReady/*`·`settle/common_logo` 소재: 로도스 함선, 등고선, 산, 고리, 참가자 카드 「01 COMPLETE ✓」, 「협의 가동!」·STRONGHOLD PROTOCOL·「연결 중…」)이 최소 2.3초, BATTLE_CHECK가 끝날 때까지 덮고(필드는 그 뒤에서 로드) 0.35초에 걸쳐 사라진다. 그 뒤 필드가 아직 로딩 중이면(느린 기기) 우리 로딩 화면(모드 그림)이 이어서 필드가 뜰 때까지 덮는다 — upstream 순서 협의 가동 → 로딩 그림(관리자 결정 2026-11-08; 2026-11-07의 로딩 그림 → 협의 가동 순서를 되돌림). 1라운드 시작 배너는 협의 가동이 사라지기 시작할 때 뜬다. 다시 불러온 화면이 BATTLE_CHECK 중에 열리면 소재가 받아질 때까지 로딩 화면, 받아지면(BATTLE_CHECK 안에서) 협의 가동(`protocolBoot.js whenBootArt`). 소재가 없으면 지금처럼 BATTLE_CHECK 동안 로딩 화면만. [추정·화면: 배치·움직임·길이는 upstream이 행사 영상(7:43–7:51)에서 읽은 것이고, 공식 `AutoChessBattleReadyState` 프리팹은 읽지 않았다; 8인 방 카드 네 줄은 우리가 정함]
- 확인: `test/lobby-card.test.js`(실제 서버의 `room.card`), `test/ui/room-cards.test.js`(명함 규칙·동기화·협의 가동 배치·수락 창 요약), `test/ui/room-seat-card.test.js`(좌석 소재 전부 있을 때만·⋯ 메뉴·준비 안 함 글자 없음·옅은 민트·짧은 화면 8인 한 줄), `test/ruleset.test.js`(빈자리 매칭 배지), `test/ui/custom-rules.test.js`(모드 막대가 단추 하나, ⚙ 없음, 인원은 협의 선택), 화면은 Windows Chrome으로 데스크톱 1600×900·폰 844×390 터치(연합 대기실, 단독 실제 판의 로딩 → 협의 가동 → 1라운드).

## 협의 가동 VS 화면 (관리자 결정 2026-11-28 — 시안 그대로)

BATTLE_CHECK(「协议启动」)는 규정 시즌의 공식 CN 프리팹 `autochess_battle_ready_state`를 그대로 그린다(`ui/battleReady.js`·`css/screens/battle-ready.css`; 관리자 결정 2026-11-28). 어느 화면인지는 시즌이 아니라 설정 → 화면 「협의 가동 화면」의 「VS 연출」·「간단」 두 버튼(`协议启动画面`, `ui/gameLogic/settings.js vsLoading`, VS 연출이 기본; 설명은 「전투 전 로딩 화면」)이 정한다(관리자 결정 2026-11-29): 켜면 맹약 하반기 시즌에서도 이 화면, 끄면 어느 시즌이든 위 「협의 가동」(`ui/protocolBoot.js`). 덮개가 시작될 때 읽어 그 덮개 동안은 바꾸지 않는다(`screens/game.js bootScreen`·`boot.vs`, 앞 단계 미리 만들기 `battleReady.js warmFromStore`도 같은 설정을 본다); 공식 맹약 하반기에는 이 화면이 없어 켜짐은 공식과 일부러 다르다(관리자 결정 2026-11-29); 덮는 시간·사라짐·소재가 없을 때 로딩 화면만 보이는 규칙은 위와 같다(BOOT_MIN_MS·BOOT_LEAVE_MS — 3초 단계가 3.73초 진입 클립 안에서 끝난다). 시안·결정·측정 → 관리자 노트 「협의 가동(VS) 화면 시안」.

- **그리는 법**: `tools/local-extract/season_ui.py`가 뽑은 film JSON 넷(`season/act3autochess/battleready`: 상태·명함·플레이어 Spine 칸·적 Spine 칸)의 노드를 div로 만들고 RectTransform을 `ui/clipFilm.js rectOf`로(1280×720 캔버스를 화면에 Expand, `canvasFit` — 16:9보다 넓은 화면에서는 높이 맞춤과 같음; 「UI 크기」(`--ui-k`)는 이 화면에 안 먹인다 [추정·엔진: 공식 PC 캡처가 배율 1.0으로 맞고 0.9로는 15~30px 어긋남]), 클립을 `sampleClip`·`evalCurve`로 그 초에 읽는다: 진입 `autochess_ready_entry` 3.73초, 점 반복 `autochess_ready_connect_loop` 2초, 명함 `autochess_show_name_card`, Spine 칸 `autochess_show_spine`. 플레이어 i와 적 i의 칸·명함이 1.26 + i×0.05초에 같이(`_slotEnterStartDelay`·`_slotEnterInterval`), 플레이어 root_1(맨 왼쪽)부터, 적 root_1(리더, 맨 오른쪽)부터 [추정·CN: 차례를 정하는 새 그룹 뷰는 CN 클라에만 있어 못 읽음 — 관리자 확인 2026-11-28]. 3.8초 뒤에는 「연결 중」 점과 Spine Idle만 돌고, 프레임마다 바뀐 스타일만 쓴다(`clipFilm.js setter`).
- **셰이더 층**(①, 2026-11-29 — 셰이더 셈은 공식 클라에서 확인): 명함 아래의 그래픽 전부 — `common_bg_matte`·`black_matte`와 `group_bg`·`group_chain_line`(띠·지형·큰 고리·극좌표 고리·로도스 그림과 덧그림·빛·터지는 원·사슬 선과 점, 재질 없는 장식까지) — 를 명함 아래의 배경 캔버스 하나(PIXI)에 프리팹 차례대로 그 재질의 셰이더 셈 그대로 그린다(`ui/uiMaterial.js`·`ui/fxCommon.js`, `battleReady.js vsBackdropNodes`). 재질 없는 Image = 그림 × 정점 색. `Torappu/UI/Dissolve/UI-DoubleDissolve-Tex` = 디졸브 둘(`_DissolveTexN`.r, `_RevertN`이면 1 − r; 문턱 = `_ImageControl`이면 2·정점 R(첫째)·G(둘째) − 1, 아니면 `_DissolveNClip`; smoothstep(sat((d − 문턱) ÷ `_DissolveNSmooth`))) × 그림.a·`_ColIntensity`·정점 α, 색 = 그림·`_ColIntensity`·(`_ImageControl`이면 `_Color`, 아니면 정점 색), 섞기 SrcAlpha / `_Dst`. `Torappu/UI/AlphaBlend`(`m_add`·`m_add2`) = 2·그림·정점 색·`_TintColor`, α는 0–1로 자르고 0.001 밑은 버림, 섞기 SrcAlpha / `_DstBlend`(둘 다 더하기). `UI-Fx-Common`은 아래 「빛 기둥」의 셈에 더해 `_Distortion`이 키워드가 아니라 값이다 — 지형 `m_terrain_1`이 쓴다: `_Distortion_Tex`.r(흐름 속도·시간, `_Distortion_Dir` 1이면 2r − 1, × lerp(1, 정점 R, `_RgbCtrl`))만큼 uv를 흔들고, `_DissolveN_Distortion`인 디졸브도 흔든 uv에서 읽는다; `_MainTex`(= Image의 스프라이트)는 바탕과 같은 uv에서 곱해지고 `_BaseTex_Channel` 1이면 둘 다 빨강을 네 채널로. uv0은 스프라이트가 제 텍스처 안에 놓인 자리다(아틀라스가 아니라 스프라이트마다 텍스처, 2026-11-29 확인 — 텍스처에 여백이 있는 `white_sprite`(36 안의 32)의 자리는 추출이 아직 내지 않아 `black_matte`의 지우기 띠가 3 % 어긋난다; 추출 필름의 스프라이트 `uv`가 있으면 그것을 읽는다). 정점 색 = 그래픽 색 × 위 CanvasGroup α의 곱, 자리 = div와 같은 RectTransform·회전·배율을 부모부터 쌓은 행렬(`vsNodeMatrix`); div는 배치(`tools/ui-check.mjs`)용으로만 남는다. 색과 α는 각각 0–1로 자른 뒤 섞는다(Unity의 8비트 대상처럼). 캔버스가 바탕(어두운 청록 `VS_BACKDROP`, ③ — 클라에서는 앞 화면)부터 그리므로 더하기 재질이 그 아래에 정확히 더해진다(예전 CSS 근사의 `mix-blend-mode: screen`은 부모 `opacity`의 쌓임 맥락 안에서만 섞였다). 시계로 움직이는 층(띠 `_BaseTex_SpeedU` −1.2, 지형 왜곡, 로도스 테두리 디졸브)은 화면 시계로 돌고, 3.8초 뒤에는 그런 층이 보이는 동안만 캔버스를 다시 그린다 [추정·엔진: 공식 `_Time.y`는 엔진 시계라 흐름의 처음 위상은 다를 수 있음]. 그리는 법이 모르는 셰이더·키워드·설정이 오면 그 층만 빼고 콘솔에 한 번 알린다. PIXI의 공용 `Texture.WHITE`를 이 단계들의 샘플러에 쓰면 다른 샘플러의 CLAMP 텍스처가 반복으로 그려졌다(빛 기둥 마스크가 띠 20줄, 2026-11-29) — 빈 슬롯의 흰색·검정은 우리 텍스처(`uiMaterial.js whiteOf`·`blackOf`). 배경 캔버스의 렌더러와 재질마다의 단계는 앞 단계에서 한 번 그려 둔다(아래 「끊김 없이 열기」, `prewarmBattleReady`). Spine 칸의 빛 기둥도 같은 셈이다(아래). `_RgbCtrl` 1인 재질의 색에는 정점 색이 들지 않는다(lerp(정점 rgb, 1, `_RgbCtrl`) — 공식 클라에서 다시 확인 2027-01-01; 전에는 1 − 정점 rgb로 잘못 읽어 지형·연결선의 청록이 어긋났다).
- **빛 기둥**(①, 관리자 제보 2026-11-29 「공식은 위에서 아래로, 입체감」): Spine 칸 프리팹의 RawImage 둘 — `root_fx_behind/fx`(100×500, 재질 `spine_fx_behind`)·`root_fx_front/fx`(100×400, `spine_fx_front`, 색 α 0.8), 둘 다 바닥 가운데 피벗 — 을 공식 셰이더 `Torappu/UI/UI-Fx-Common`의 키워드 없는 픽셀 단계 그대로 Spine 캔버스(PIXI)에 그린다(`ui/fxCommon.js`, 공식 클라에서 확인 2026-11-29): 바탕 텍스처 `img_uifx_sweep_03`(밝은 앞머리 + 위로 옅어지는 꼬리, 가로로 같음)을 uv × (1, 0.5) + (0, 오프셋)에서, 알파 = 디졸브 둘(`basicmask_01` 세로 — 아래가 밝음, 문턱 −0.06·부드러움 1; `basicmask_05` 가로 종 모양, 문턱 −0.17·부드러움 0.3(뒤)/1(앞)) × 마스크 `alphamask_01`(×(1, 20)+0.03, 뒤집음 — 텍스처가 반복이 아니라 끝을 늘이므로(clamp) 아래 5 %만 옅어짐; 줄무늬가 아님) × 정점 α(그래픽 색 α × 그 노드의 CanvasGroup α), 색 = 텍스처 × `_Color`(#49d6b0), 섞기 SrcAlpha/One(더하기). 클립 `autochess_show_spine`의 `UIRawImageMatAnimWrapper`가 `_BaseTex` 오프셋 v를 −0.4 → 0.732(0.5초)로 올리고(공식 클라에서 확인: 값이 바뀔 때 `Material.SetTextureOffset`) 텍스처의 밝은 앞머리는 v = (0.18 − 오프셋) ÷ 0.5에 있으므로 빛이 기둥 위에서 아래로 쓸고 내려간다; CanvasGroup α는 0.05초에 1, 0.33초부터 0.5초에 0. 같은 클립에서 모델은 73단위 위에서 내려앉으며 (0.7, 1.4) → 1로 눌린다(이미 그림). 각 칸은 프리팹 차례대로 뒤 기둥 → 모델 → 앞 기둥으로 그리고(앞 기둥이 모델에 빛을 더함), 칸의 차례는 모델의 차례(아래 「칸에 드는 사람」·「적 쪽」)를 따른다. 뒷줄 칸은 0.8배를 칸 가운데로, 적 칸은 x −1(uv 좌우 뒤집음). Unity uv의 v는 그림의 아래 줄부터이고 PIXI는 위 줄부터 올리므로 셰이더가 텍스처를 읽을 때 v를 뒤집는다(빠뜨리면 빛이 아래에서 위로 솟고 거의 안 보임). 셰이더는 앞 단계 미리 만들기에서 한 번 그려 컴파일하고 텍스처를 올린다(`prewarmBattleReady`; 그 자리가 없으면 캔버스가 붙을 때 한 번). 그리지 못하는 설정(키워드·왜곡·UI 애니 스위치·알파 자르기·다른 섞기·두 축 감기가 다른 텍스처)이 오면 그 층을 빼고 콘솔에 알린다. 공식과 다른 점 하나: 캔버스가 페이지 위에 겹쳐지므로(보통 알파 합성) 더하기 층의 캔버스 알파를 빛의 가장 밝은 채널로 둔다 — 어두운 칸은 페이지를 그대로 두고, 밝은 칸은 그 밝기만큼 아래 페이지를 덮는다(공식은 페이지에 그대로 더함: 기둥 아래 어두운 바탕이 최대 그 밝기 × 빛의 밝기만큼 어두워짐) [추정·엔진: 캔버스 합성의 한계로 정한 근사]. 매 프레임 층 하나에 그리기 호출 하나, 할당 없음(유니폼은 제자리 배열, 사각형 하나를 변환으로 옮김), 칸이 나오기 전·클립이 끝난 뒤(α 0)는 그리지 않는다. 측정(`perf/vs-jank.mjs pre`, 1920×1080, 판마다 새 탭, 같은 부하에서 고치기 전 `git stash`와 번갈아): 34 ms 넘는 프레임 — 4인 전 150/0/0 → 뒤 125/0/0, 8인 전 131/0/0 → 뒤 150/0/0(첫 판 1.32–1.35 s의 GPU 끊김은 전후 같음 — 「8인 배치의 첫 판 GPU 끊김」 줄), 844×390 터치 8인 뒤 0/0/0. 그림 → 관리자 노트 「협의 가동(VS) 화면 시안」 `columns/`. 재발 방지: `test/ui/battle-ready.test.js` 「the Spine slots' light columns」(두 재질을 셰이더로 그림·텍스처가 자원 목록에 있음·모델이 두 기둥 사이·클립 오프셋 곡선; 빛의 밝은 줄이 오프셋이 오르면 내려감; 셰이더의 텍스처 읽기가 모두 v를 뒤집음).
- **칸에 드는 사람**: 사람 플레이어만, `m.public players` 차례로 root_1부터 여덟까지(AI 자리 없음, 솔로 1칸; 관리자 결정 2026-11-28 — 다섯 이상은 아래 「8인 협동」). 이름 = 플레이어 이름, 아바타 = 그 사람의 명함 오퍼레이터의 아바타(공식은 계정 아바타 — 우리는 계정이 없음, 관리자 결정 2026-11-28) — 칸이 스킨을 입으면 그 스킨의 아바타(`battleReady.js vsSkinAvatars`: 내 것은 늘, 남의 것은 「다른 플레이어의 스킨」이 켜져 있을 때, 스킨 자료를 받았고 그 그림이 캐시에 있을 때 — `ui/skins.js skinPicture`, 다른 화면의 오퍼레이터 그림과 같은 문; 관리자 제보 2026-12-02 「아이콘이 기본 모습」). Spine = 명함 오퍼레이터가 싸우는 몸(`cards.json` `body`: 기물 기록의 `tmplId` — 아미야 `char_002_amiya` → `char_1037_amiya3`)의 전투 정면 Idle, 칸 배율 0.5, 좌석이 고른 그 오퍼레이터의 스킨을 입힘(스킨 자료가 받아져 있을 때, `render/skin-gate.js`). 명함 오퍼레이터는 방 시즌과 상관없이 고르므로 좌석·판의 스킨 표는 방 시즌의 오퍼레이터에 더해 그 명함 오퍼레이터의 스킨을 지닌다(`server/lobby.js seatSkins`·`card()`, 판은 시작 때의 명함 `PlayerState.setSkins`) — 전에는 방 시즌 것만 남겨 다른 시즌 명함(규정 방의 혼 `char_4039_horn` 등, 규정 방 43명·맹약 하반기 방 31명)이 VS와 남의 대기실 좌석 카드에서 기본 모습이었다(관리자 제보 2026-12-02) [추정·CN: 플레이어 칸의 어댑터는 CN 전용 클래스라 못 읽음 — 공식 두 캡처의 모습이 전투 정면]. 명함 오퍼레이터는 서버가 판 시작 때 `players[].card`로 낸다(`server/lobby.js matchCard`): 좌석의 명함, 없으면 대기실 좌석 카드와 같은 기본 오퍼레이터(`shared/cardOperators.js defaultCard`, 판마다 바뀌지 않음 — 관리자 결정 2026-11-28; 매치 난수를 쓰지 않아 골든이 안 움직인다). 명함 전용 오퍼레이터 둘(허드벨스 `char_4170_hdbell`, 로도스 아일랜드 그림자 부대 `char_4215_buddy`)도 전투 정면 모델을 공개 저장소에서 받는다(`tools/assets/plan.mjs cardOperators`, 관리자 결정 2026-11-28) — Idle만 트니 다른 클립은 `test/render/clip-coverage-list.js`에 「none」으로, 스킨은 뽑지 않는다(`tools/local-extract/skin_extract.py card_only`).
- **8인 협동, 사람 다섯 이상**(관리자 결정 2026-11-28·29 — 넷 이하는 위 공식 배치 그대로) [추정·화면: 공식 프리팹·화면은 4인까지라 넷을 넘는 배치는 모두 우리 것]: 사람 5–8은 **뒷줄** — 앞줄 칸 root_1–4의 사본 root_5–8을 앞줄 칸 간격 100의 반(+50) 오른쪽, 칸 높이 하나(+100) 위에 두고 칸 뿌리를 0.8배로(모델과 빛 기둥이 같이 줄고 발 = 칸 가운데는 제자리; 칸 가운데 x 153/253/353/453, 8의 오른쪽 끝 503 < `group_player` 폭 510), 상태 필름의 노드 목록 사본에서 `group_player` 바로 뒤에 넣어 앞줄이 덮는다(`battleReady.js vsBackNodes`, 공유 필름은 안 고침). Spine은 뒷줄 → 앞줄 → 적 차례로 그리고, 뒷줄을 어둡게 하지 않는다(관리자 결정 2026-11-29, 잠정 — 시안의 색 곱하기 0.8을 뺌). 등장은 앞뒤 짝: 사람 i가 사람 i mod 4와 같이(1·5 → 2·6 → 3·7 → 4·8, 1.26 + k×0.05초; `vsEntryIndex`, 관리자 결정 2026-11-29). 명함은 2열 × 4행(첫 열 1–4, 둘째 열 5–8, 같은 줄 높이). **둘째 열의 x는 첫 열 이름을 따른다**(관리자 결정 2026-11-29, 시안의 고정값을 대신함 — `vsColumnLeft`): 첫 열 네 이름 가운데 가장 긴 것의 오른쪽 끝(명함 왼쪽 + `text_name` 왼쪽 55 + 글자 폭), 다만 명함 장식 `card_deco_left`의 오른쪽 끝(132)보다 왼쪽은 아님, 에 목록의 왼쪽 패딩 5를 더한 곳 — 첫 열이 목록 가장자리에서 떨어진 만큼 둘째 열이 첫 열에서 떨어진다(이름 끝 → 둘째 열 아바타 13단위: 1920×1080 19.5px, 844×390 7.1 CSS px). 위 한도는 이름 상자 오른쪽 끝(55 + 226.5, 12자 이름 — 시안의 고정값)이고, 이름이 14px 하한으로 커지는 화면에서는 글자 폭·상자가 같은 비율로 커진다(휴대폰 위 한도 363). 수치 55·226.5·19·132는 명함 필름에서 읽는다(`vsCardGeom`). 글자 폭은 캔버스 `measureText`로 첫 렌더와 글꼴이 들어올 때(`document.fonts` ready·`loadingdone`)만 잰다 — 매 프레임 재지 않음. 적 넷·제목·「연결 중」·플레이어 쪽 사슬 점 넷은 그대로. 시안·측정 → 관리자 노트 「협의 가동 VS 8인 시안」.
- **적 쪽**: 리더(`bossId`, 아이콘 `autochess_icon_boss`), 이어 그 판의 특훈 적 유형(`factions`, 특이는 빼고 셋까지) — 유형마다 대표 적 하나를 손 표로(`shared/battleReady.js VS_TYPE_ENEMIES`; 공식이 짝을 정하는 곳은 CN 클라에만 있어 못 읽음, 은신·굴절은 관리자가 고름 — 관리자 결정 2026-11-28). 표는 시즌마다 따로 두지 않고 하나다: 맹약 하반기의 특훈 적 유형 여섯(특이 빼고)이 모두 규정에도 같은 이름·아이콘으로 있어 맹약 하반기 판도 규정의 대표 적을 그린다(관리자 결정 2026-11-29; 대표 적은 맹약 하반기의 유형 풀에는 없다). 재발 방지: `test/ui/battle-ready.test.js` 「the 盟约 season uses the same table」(맹약 하반기 유형이 표에 다 있고 이름·아이콘이 규정과 같음)·「every card operator of both seasons」(두 시즌 명함 오퍼레이터의 전투 정면 Idle). 이름·아이콘은 `factions.json` `types[키].name|icon`. Spine은 칸 배율 0.375를 420×390(`_spineBoundsMaxSize`) 안에 맞추고 왼쪽을 본다, 리더가 맨 앞. 2초 안에 못 받은 Spine은 넣지 않는다(`_spineLoadTimeout`, 빛 기둥만).
- **명함**: 목록은 VerticalLayoutGroup(위 패딩 21, 플레이어 왼쪽 5, 간격 −1 → 59단위). [추정·CN: 공식 캡처의 간격은 약 56.9단위 — 프리팹 값 59를 둠] 이름 글자는 프리팹 19단위, 휴대폰처럼 그것이 14 CSS px보다 작아지는 화면에서는 14px로 키우고 커진 만큼 위로 올리며 상자가 정렬 반대쪽으로 늘어 12자 이름이 잘리지 않는다(관리자 결정 2026-11-28 — 공식과 일부러 다름).
- **글자**: 「협의 가동!」(`协议启动！`)·「연결 중」(`正在连接`)은 UI 번역, 특훈 적 유형·리더 이름은 데이터 번역(CN 전용 「특훈 적 - 치명」·「특훈 적 - 소생」·「가상적: 군생」·「살카즈 후예 기생자」는 `public/i18n/ko/manual.json`).
- 확인: 공식 밝은 캡처와 겹쳐 보기(`tools/ui-check.mjs compare`, 짝 47 — 2px 넘는 칸 0, 「연결 중」 가로 셋은 도구가 「모름」) · `measure` 데스크톱 1920×1080·휴대폰 844×390 터치·12자 이름 판 — 상태는 `dev/game-mock.html?phase=BATTLE_CHECK&season=act3autochess&variant=vs4|vslong`; 8인 배치는 `variant=vs8|vs6`(12자 이름 하나)·`vs8,vsshort`(짧은 이름만)로 같은 `compare`(짝 47 — 앞줄·첫 열·적) 2px 넘는 칸 0과 `measure` 데스크톱·휴대폰 터치. [화면 미확인] 실제 판에서의 등장 움직임.
- **끊김 없이 열기**: 이 화면은 매 프레임 JS로 그리므로 메인 스레드를 막는 작업이 그대로 끊김으로 보인다. 그래서 ① 시계는 마운트 뒤 첫 프레임에서 시작한다(마운트 시간만큼 첫머리의 검은 막을 건너뛰지 않음), ② 첫 프레임들에서 하던 일 — Spine 캔버스의 WebGL 렌더러, 칸 8개의 Spine 파싱·Idle 준비, 그 페이지를 GPU에 올리는 한 번의 그리기, 필름 스프라이트·아바타·유형 아이콘의 디코드(`img.decode()`) — 을 BATTLE_CHECK 앞 단계(시뮬레이션 정보 확인·전략 선택·선발 편성 확정; 사람의 명함과 적 유형은 그때 이미 앎)에서 미리 한다(`battleReady.js prewarmBattleReady`, 진입점 `ui/beforeBattle.js`: 앞 단계 동안 스토어가 바뀔 때마다 등록된 준비 함수를 부름 — 판마다 한 번, 다만 칸과 카드가 입을 스킨이 그 뒤에 달라지면(목록·카탈로그·받은 파일이 늦게 옴) 다음 스토어 변화 때 바뀐 모델·아바타만 다시 만듦: `createVsWarmPlan`·`vsWarmSpines`, 배경·빛 기둥 그리기는 렌더러마다 한 번). 화면은 미리 만든 렌더러와 모델을 받아 쓰고(없으면 지금처럼 스스로 만듦: 새로고침으로 BATTLE_CHECK 안에서 열린 경우), 모델은 첫 프레임 뒤에 붙이며 아직 안 보이는 칸의 모델은 갱신하지 않는다. 스킨 목록은 1.5초까지만 기다린다(자원 받기가 없는 http 판은 목록이 끝내 안 옴; 그 뒤에 온 목록은 위 다시 준비가 넣음). 목록(과 아바타의 스킨 카탈로그)을 갖지 못한 채 열린 화면(미리 만들기가 없었던 새로고침, 늦게 오는 목록)은 첫 칸이 나오기 0.3초 전(0.96초)까지 기다렸다가 그 사이 온 스킨 모델·아바타를 칸과 카드에 넣는다(`mountBattleReady` `later`; 전에는 마운트 때 목록이 없으면 그 화면 내내 기본 모습). 측정(Windows Chrome 헤드리스, mock 판, 전장 엔진을 막아 VS 몫만): 34 ms 넘는 프레임이 판마다 둘(마운트 36–38 ms, 약 185 ms 뒤 38–50 ms) → 하나(마운트 37–38 ms), long-animation-frame 0 — 관리자 노트 「협의 가동(VS) 화면 시안」 「끊김 측정」. 전장도 앞 단계에서 미리 만든다(두 시즌 모두, 관리자 결정 2026-11-28): `ui/fieldHost.js prewarmField`가 같은 진입점에서 판마다 한 번 전장 view를 화면 밑 숨은 자리(뷰포트 크기, 보이지 않고 눌리지 않음)에 만들어 무대(`setStage`)까지 넣고 세워 둔다(`render/app.js park` — `render.md` 「필드 첫 프레임」). 경기 화면의 `useFieldView`가 첫 마운트에서 그 view를 받아 호스트째 `.gm__field` 안으로 옮기고 다시 돌린 뒤 `resize()`한다 — 3D 보드 캔버스·이펙트 층은 그 호스트 안에 있어 같이 옮겨지고, 필드 누르기는 `.gm__field`까지 올라온다. 아직 만드는 중이면 그 마운트를 그대로 받는다(늦은 엔진·간이 보기 포함). 재시도는 새로 마운트한다. 방을 나가거나 다른 판이 되면 받지 않은 view는 버린다(재접속으로 m.public이 잠깐 비는 것은 그대로 둠). 측정(같은 도구, 전장을 막지 않은 mock 판 1920×1080, 판마다 새 탭): 34 ms 넘는 프레임 8–10개(38–119 ms; `app.js`·`boardArt.js`·`scene.js`) → 1–4개(세 판 중 둘은 1개: MatchScreen 첫 렌더 + VS 마운트 약 60 ms; 남는 것은 기물 Spine 파싱 약 70 ms), 844×390 터치 1–2개. 그 뒤 미리 만든 전장에 손·보드 기물도 넣고(편집 끔; 배치 소리 없이 첫 상태로 — `render.md` 「미리 만든 필드」), 같은 무대를 다시 받으면 적 미리보기 모델을 다시 만들지 않게 했다: 1920×1080 마운트 프레임 56 ms + 기물 Spine 67–77 ms → 34 ms 넘는 프레임 0–1개(37–40 ms), 844×390 터치 55–63 ms + 38–50 ms → 1개(37–38 ms), long-animation-frame 0. 남은 한 프레임(37–44 ms)은 VS 마운트와 경기 화면의 첫 렌더가 한 프레임에 든 것이었다 — HUD의 스타일·레이아웃(`ModePanel`의 글자 맞추기가 그 레이아웃을 그 자리에서 당겨 부름)과, 첫 페인트 뒤의 효과 단계에서 만들던 VS의 DOM을 전장의 `resize()`가 강제 레이아웃으로 잼. 그래서 ③ 경기 화면이 협의 가동 화면(두 시즌의 VS·`protocolBoot.js`) 밑에서 마운트되면 HUD를 세 부분(윗줄 `TopBar`·나머지 패널·구석 단추)으로 나눠 마운트 뒤 30프레임부터 8프레임 간격으로 하나씩 붙이고(`screens/game.js useUnderCover`; 늦어도 0.8초쯤, 화면은 최소 2.3초 덮음), 덮개가 걷히면 남은 부분을 그 자리에서 다 그린다 — 걷힌 뒤 늦게 나오는 HUD는 없다; 덮개 없이 마운트한 화면(새로고침으로 다른 단계에서 연 판)은 처음부터 다 그린다. ④ VS는 자신을 마운트하는 커밋 안에서(`useLayoutEffect`) DOM을 만들어 그 레이아웃이 첫 프레임의 몫이 되고 효과 단계의 `resize()`는 이미 끝난 레이아웃을 읽는다. 측정(같은 도구, 판마다 새 탭): 34 ms 넘는 프레임 1920×1080 판마다 하나(37–50 ms, 6판) → 0(6판), 844×390 터치 하나(38–44 ms, 3판) → 0(3판); 마운트 작업 25–43 → 17–19 ms(HUD 없이 VS DOM까지), HUD 부분의 첫 렌더는 각각 13 ms 안팎 — 관리자 노트 「협의 가동(VS) 화면 시안」 「HUD를 나눠 붙인 뒤」. ⑤ 화면이 도는 중에 처음 나오는 CSS 그림은 그림·마스크·단색·불투명도만 쓴다 — 그러디언트·섞기 모드·필터·잘라내기·둥근 모양은 브라우저의 래스터(Chrome Graphite/Dawn)가 GPU 프로세스에서 새 파이프라인을 컴파일하게 해 그 한 프레임이 멈춘다. 2026-11-29 GPU 트레이스(Windows Chrome 헤드리스, 1920×1080, 8인, 새로 띄운 브라우저): 터지는 원의 CSS 방사 그러디언트(노드 변환 아래, `AnalyticRRect + RadialGradient`)가 1.2초쯤 처음 그려질 때 파이프라인 하나에 147 ms(D3D11 셰이더 컴파일 45 + 100 ms)가 걸려 1.3초쯤 113–156 ms 한 프레임 — 메인 스레드는 6–9 ms뿐이라 long-animation-frame에는 스크립트로 안 보인다. 그 층들을 공식 셰이더로 배경 캔버스에 옮긴 뒤(셰이더 층, 앞 단계에서 한 번 그림)에는 같은 조건에서 34 ms 넘는 프레임이 GPU 프로세스를 데우지 않은 판 0–1개(37–44 ms, 0.3초쯤 HUD 글자 파이프라인 — 덮개 밑)·VS를 한 번 연 탭 뒤의 판 0–1개(마운트 38 ms), 화면 중 느린 컴파일 없음(전: 데우지 않은 판마다 셋 — 0.16초쯤 144–156 ms, 1.3초 113–119 ms, 1.44초 106–112 ms; 데운 판 1.33초 131–144 ms). 파이프라인은 GPU 프로세스 안에서만 남으므로 사용자에게는 브라우저를 띄운 뒤 첫 VS에서만 보이던 끊김이다 — 관리자 노트 「협의 가동(VS) 화면 시안」 「첫 판 GPU 끊김」. 재발 방지: `test/ui/battle-ready.test.js` 「the work ahead is made again when the skin lists come late」(늦은 목록), 「the CSS the screen paints mid-way」(예외 둘 — 마운트 때부터 있는 바탕 그러디언트, 아바타의 둥글지 않은 안쪽 선 — 은 까닭과 함께), `test/ui/fieldHost-lifecycle.test.js` 「made ahead」, `test/render/made-ahead.browser.test.js`, `test/ui/hud-under-vs.e2e.test.js`(VS 마운트 때 HUD 없음·VS DOM이 이미 있음·걷히기 전에 HUD 다 있음, 덮개 없는 마운트는 처음부터).
- 재발 방지: `test/ui/battle-ready.test.js`(배경 캔버스 — 추출 필름의 명함 아래 그래픽마다 그리는 단계가 있음, DoubleDissolve·AlphaBlend·Fx-Common의 왜곡·`_MainTex`·채널 셈과 8비트 자르기를 클라 읽기와 대조, 노드 행렬; 사람 여덟까지·아홉째 빠짐, 뒷줄 칸 사본의 자리·배율·그리는 차례와 공유 필름이 안 바뀜, 명함 필름에서 읽은 둘째 열의 아래·위 한도, 앞뒤 짝 등장, 실제 서버 경로의 8인 방 `players[].card` 여덟; 유형 표가 `factions.json`의 특이 아닌 모든 유형을 덮고 각 적이 그 유형 풀에 있으며 Spine이 있음, 표에만 있는 키는 실패; 규정 명함 오퍼레이터 전부의 몸에 전투 정면 Idle, 아미야가 실제로 검사됨; 실제 서버 경로의 `players[].card`; 칸이 입는 스킨의 아바타 — 몸·명함 오퍼레이터로 찾음(아미야), 남의 것은 설정, 자료·캐시 없으면 기본; 앞 단계의 준비 함수가 시뮬레이션 정보 확인·전략 선택·선발 편성 확정에서만 불림).

## upstream 0.3.3 화면 가져오기 — 오퍼레이터 설정 (관리자 결정 2026-11-07)

위 절과 같은 방식(손 이식, 새 시즌과 함께 공개). 출처는 upstream PR #811(isomerpoi, 카드 보기)과 그 후속 1e89f523·ec9c5ef1·0e455721, PR #610(선발 창을 오퍼레이터 설정 목록으로).

- **연필 아이콘**: 오퍼레이터 설정 탭과 모든 입구 단추(로비 허브·대기실·브리핑·전략 선택)가 공식 `operator_preset` 스프라이트 대신 upstream의 연필(`Icon edit`)을 쓴다.
- **카드 보기**(`screens/loadout.js` `DeckView`·`DeckCard`·`DeckBar`): 오퍼레이터 설정 탭의 목록 위 「카드 보기」로 바꾸는 선택 보기. 티어별 반신 카드가 가로로 흐르고, 왼쪽에 티어 표식(공식 `shopLevelSprite/shop_level_tag_N`, 없으면 CSS 표식), 카드에는 일반·정예 레벨과 승급 단계 아이콘(공식 `elite/elite_N`, 표의 `status.phase`), 장착 스킬·모듈, 잠재능력 점, 맹약. 아래 막대는 티어 이동(5·6티어는 빈 선발 칸 수), 카드를 누르면 왼쪽 서랍에 목록 보기와 같은 상세. 「빠른 설정」은 카드 옆에 스킬 / 모듈 / 잠재능력·육성도 열을 펴고, 바꾼 것은 바로 저장된다. 목록이 기본이고, 고른 보기는 브라우저에 남는다(`sp.pref.loadout.view`). 잠긴 설정은 아래 막대의 칩 한 곳에서만 알린다. 카드 틀·색·두 줄 흐름·아래 막대·빠른 설정 열·전환 효과는 upstream이 행사의 물자 배치 화면을 보고 그린 것이고 공식 화면과 대조하지 않았다 [추정·화면: upstream 자체 그림]. 티어 표식 스프라이트를 공식 화면이 이 자리에 쓰는지도 upstream의 추정이다 [추정·화면].
- 가져오지 않은 것: upstream의 스킨(카드에는 오퍼레이터 기본 그림), 판(버전)별 자료, 文字大小(`var(--t)`; 글자 크기는 이 화면의 다른 곳처럼 rem + px 하한).
- **상세의 특질 칸**(`screens/loadout.js LoadoutGarrisons`, 2026-12-02): 대전 상세 카드(`detailPanel.js`)처럼 기물의 특질 기록 중 첫째만 그린다. 규정 12-02 표에서 특질이 둘 이상인 기물(데겐블레허 `6_14`·해럴드 `2_10`·플레임테일 `5_24`·토스카 `5_25`·재키 `1_12` 등)은 첫 기록 `desc`에 기물의 전체 문구를 두고 뒤 기록은 그 일부(상한이나 발동이 따로인 부분)라, 다 그리면 같은 줄이 두 번 나왔다(지난 시즌 표도 같은 짜임). 재발 방지: `test/ui/loadout-quick.test.js` 「loadout attributes draw the first 特质 record only」. 화면(측정만, 2026-12-02): 데겐블레허 상세, 데스크톱 1920×1080·휴대폰 844×390 터치 — 특질 칸 하나에 두 줄(획득 시·전투 중), 글자 넘침·그림 실패 0.
- **선발 선택 창**(`screens/diy.js` `DiyPickerView`): 창 모양만 upstream을 따른다(관리자 결정 2026-11-07, 프리셋 오퍼레이터 규칙은 받지 않음 — 선발 후보는 그대로 보유 6★, `shared/local-diy.js`). 왼쪽은 오퍼레이터 설정 목록과 같은 줄(초상·이름·맹약·직군, 스킬 셋, 모듈(미장착 먼저), 잠재능력·육성도)과 직군 칩·검색, 오른쪽은 같은 상세(잠재능력과 육성도, 스킬, 게임 내 수치, 모듈 — `screens/loadoutSections.js`). 줄의 스킬·모듈은 그 오퍼레이터의 항목에 쓰이고(확인으로 저장, 취소·Esc로 버림), 잠재능력·육성도는 목록처럼 바로 저장된다. 전체·프리셋·보유 필터는 없다(보유 6★만 고르므로). 2026-11-19부터 한 칸이 아니라 **티어 하나를 여러 명 고르는 창** — 아래 「선발 편성 탭」.
- **오퍼레이터 설정 썸네일**(관리자 결정 2026-12-20·2026-12-21, 시안 C — 시안·측정 `research/ui/2026-12-06-icon-plate` 관리자 노트): 이 화면 무리에는 공식 화면이 없어(upstream 0.3.3) 오퍼레이터 그림 상자를 가장 가까운 공식 부품인 바깥 화면 기물 아이콘 `auto_chess_outer_common_chess`로 그린다 — 전략 선택 프리셋·브리핑 결장이 쓰는 `ui/matchInfo.js ChessIcon` 그대로(3단계 CSS 상자·`UnitThumb` 판은 쓰지 않음). 목록 줄(`screens/loadout.js RosterRow`)·선발 고르기 창 줄(`screens/diy.js`)·보유 카드 둘(`screens/ownership.js OwnCard`)·카드 보기의 「선발 오퍼레이터」 얼굴들(`DiyDeckCard`)이 한 클래스 `.chessico.lo-chess`(`css/screens/loadout.css`)를 쓴다: 흰 카드(96×95단위)가 예전 상자(`--art`, 보유 `max(.46rem, 28px)`, 카드 보기 얼굴은 카드 안쪽 폭을 나눠 씀 — `.lo-diy__faces`의 `--lo-art`를 `--opw`에서 풀어 쓴 값, 컨테이너 쿼리는 호환 시험이 막음; 6개까지 차므로 데스크톱 2칸 × 3줄, 높이 520 px 이하 3칸 × 2줄, 얼굴이 있으면 틀 `.lo-diy__frame.has-faces`의 양옆 세로선을 뺌, 관리자 결정 2026-12-22)를 채우게 아바타를 90/96으로 줄이고 카드가 아바타 왼쪽 위 2.5단위에서 시작하게 마진으로 밀어 줄 높이·열 폭은 그대로. 티어 그림은 **목록 줄에만**(공식 위치 — 아바타 왼쪽 아래; 줄 왼쪽 테도 티어 색), 고르기 창(창 하나가 한 티어)·보유·카드 보기 얼굴(카드 티어가 이미 있음)은 `tier={0}`. 보유의 미보유 대체 칸은 예전의 `--ice` 아바타 테 없이 줄이 밝아지는 것(`opacity`)·`--ice` 줄 테·스위치로 알린다(시안 C에 테 없음). 아이콘은 `pointer-events: none`이라 줄 단추의 툴팁·누름이 그대로다. 그림은 줄이 이미 고르던 스킨 그림을 `src`로 넘긴다(`skinAvatarUrl`/`skinPic`).
- **오퍼레이터 설정 이름은 자르지 않는다**(관리자 결정 2026-12-22, 시안 A): 자리를 넓히고 글자 크기는 그대로, 말줄임 없이 모자란 이름만 두 줄. 카드 보기(`.lo-op__name`)는 이름 줄이 왼쪽 티어·레벨 칸 밑까지 카드 폭을 다 쓰고, 「조정함」 마름모 `.lo-op__mark`는 맹약 줄의 빈 왼쪽 끝에 둔다. 보유 탭(`.own-grid`)은 카드 최소 폭 `max(6rem, 340px)`(1920 한 줄 셋, 휴대폰 가로 둘), 부제도 자르지 않는다. 카드 보기 위 안내 `.lo-top__note`는 폭 제한이 없고 모자란 창에서 두 줄.
- **바탕은 평면, 민트는 고름·진행에만**(관리자 결정 2026-12-23, 「색을 아낀다」): 오퍼레이터 설정은 위·아래 막대(`--bar-bg`), 안내 줄, 카드 판, 선발 카드, 티어 표식 CSS, 목록 머리·고른 줄(민트 8 %), 상세 판, 모듈 그림 바탕, 고른 스킬(파랑)·모듈(금색), 특질 판(이 화면에서만 공용 `.dgarrison`을 덮음), 필터 창, 선발 고르기 창의 고른 줄이 모두 단색이다. 카드 초상 칸만 밝은 평면 `#c4cac7`(검은 옷 오퍼레이터의 윤곽이 보이게, 첫 글자 `.lo-op__glyph`는 그 밝은 칸의 어두운 글자 그대로). 빛 번짐(고른 카드·「조정함」 마름모·고른 모듈)은 뺐고 구역 머리 막대·육성도 판 왼쪽 선·「조정됨」 수·안내 아이콘·효과 이름은 무채색이다. 화면 배경의 안개·격자, 접기 단추의 결, 조정함 귀퉁이 표시, 「동기화됨」 칩은 그대로. 전적 기록(`css/screens/stats.css`)도 같다: 위 막대 `--bar-bg`에 아래 선 하나, 안내 줄 평면·회색 아이콘(경고 줄만 주황), 「승리」 카드는 다른 카드와 같은 무채색(「승률」만 금색), 통계 규칙 줄 아이콘은 회색.

## 새 시즌 UI 다듬기 — 허브·연합 입구·협의 선택 (관리자 결정 2026-11-08)

관리자가 새 UI를 보고 지적한 것(허브 왼쪽 열 폭, 최근 방이 늘면 방 참가 칸이 커짐, 업데이트가 한 줄, 방 만들기의 시즌·인원 단추, 방 참가가 두 곳, 규칙 줄과 난이도 카드 사이, 시즌 메뉴 잘림)을 시안으로 고르고 그대로 구현했다. 공식 게임과 무관한 이 서버의 배치다.

- **허브 왼쪽 열**(데스크톱, 높이 521 px 이상): 폭 = 위 막대 왼쪽 묶음 폭(공통 변수 `--hub-side-w` 4.84rem). 위 막대의 마지막 단추(전체 화면)는 열 끝에 붙고, 열의 왼쪽 여백도 위 막대와 같은 .44rem이다. 가운데 제목은 이 폭만큼 양쪽을 비운다.
- **허브 위 막대 한 높이와 오른쪽 여백**(관리자 결정 2026-12-20, 시안 hub-new A): 위 막대 왼쪽 줄(돌아가기 `Button` sm·핑·접속자 수 알약·설정·전체 화면 네모)과 시즌 칩은 변수 `--hub-bar-h` 하나(데스크톱 .36rem = 돌아가기 단추 높이)를 쓴다. 휴대폰(터치)은 `max(.36rem, 28px)`이고 핑·접속자 수 알약만 지금 높이(`--hub-pill-h` .32rem, 높이 520 px 이하)를 그대로 둔다 — 28 px로 맞추면 6 px 숫자가 빈 알약 안에 떠 보여서. 설정·전체 화면 네모를 터치에서 40 px로 키우던 것은 없앴다(보이는 높이를 터치 때문에 키우지 않는다는 2026-12-19 규칙; 터치 칸은 `devices.css` 「touch targets」의 보이지 않는 칸). 허브 판의 오른쪽 여백은 .44rem으로 왼쪽과 대칭이라 오른쪽 판·입구 카드 끝이 위 막대 끝과 같은 선이다. 타이틀 로그인 상자의 연결 줄(`.title-conn`: 핑 알약·「게임 방법」·설정·전체 화면 네모)도 같은 높이(`--conn-h` .36rem, 휴대폰은 네모 `max(.36rem, 28px)`, 알약은 .26rem 그대로). 재발 방지: `test/ui/hub-polish.test.js` 「the top bar row shares one height」.
- **허브·「加入同盟 · 观战」의 터치 영역**(2026-12-21, 「디자인 원칙」의 터치 줄): 오른쪽 판 `.hub-plate`(판 간격 ≈5 px — 가운데로 2 px씩), 업적 통계 띠 `.hub-ach`(위가 잘려 아래로만), 작전 팁의 탭 `.tips__tab`(위·아래 가운데), ‹ › `.tips__nav`(붙어 있어 옆으로 안 넓히고 위로만, 26×44 — 측정 spec `tap.except`에 이유), 「전체 보기」 `.tips__more`(아래로만), 돌아가기 판 `.proto-back`, 「玩法说明」 `.ally-guide`, 「观战」 `.ally-key__spec`, 「加入同盟」 줄 `.ally-card__bar`(카드 끝이라 위로만)를 `devices.css` 「touch targets」 목록에 더하고 방향은 그 뒤 줄에 둔다. 초대 코드 입력칸(허브 `.hub-join`·`.ally-key`의 `.field__input`)은 ::before를 달 수 없어 입력칸 자체를 `--tap-min` 높이로 하고 투명하게 상자 위·아래로 넘치게 한다(보이는 칸은 그대로, 캐럿 위치 누름도 그대로 입력칸이 받는다). 방 화면: 카드가 12 px 간격으로 붙은 휴대폰(740×360)에서 ⋯ `.rseat__more`는 아래·왼쪽으로만(옆 카드의 「添加 AI 队友」를 안 덮음), 관전석 수 `.specseats`는 위로만 — 아래 끝은 단추 3 px 밑(큰 「开始」 단추와 「添加 AI 队友」 사이). 재발 방지: `test/ui/devices.e2e.test.js` 「touch areas never take a neighbour's press」(허브·加入同盟 · 观战·방 포함).
- **방 참가 칸의 최근 방**: 한 줄만. 들어가지 않는 코드는 통째로 숨긴다(칸 높이가 늘지 않는다). 최근 방은 최대 4개.
- **작전 팁·업데이트**(`screens/lobby.js HubNotes`): 데스크톱은 카드 둘 — 작전 팁(넘김 `07/48 ‹ ›`, 5초마다, 최대 3줄)과 업데이트(버전·날짜·NEW, 주요 4줄, 「전체 보기」). 주요 줄은 판의 묶음(`### 전투`·`### 새 기능` …)마다 첫 항목을 먼저, 그다음 나머지를 순서대로 고르고 「기여」 묶음은 빼며(`newsLines`), 한 줄 말줄임이다. 업데이트 카드의 ‹ ›는 이전 판으로 넘긴다(자동으로 넘기지 않음). NEW는 아직 안 본 최신 판에 그 방문 동안 붙는다(`patchNotesSeen`, 위 「로비 업데이트 소식」).
- **휴대폰 허브**(높이 520 px 이하, 폭 760 px 이상): 왼쪽 열에 카드 셋 — 업적 통계 띠(그림 없이 이름 줄만), 방 참가(초대 코드·방 참가·관전 같은 높이 34 px, 최근 방 칩 32 px 한 줄 4개 — 칩은 제 폭(최소 48 px)이라 하나여도 줄을 다 차지하지 않음, 초대 코드 안내 글자 13 px(관리자 요청 2026-11-08), 「최근 방」 글자 없음), 작전 팁 | 업데이트 탭 한 카드(업데이트 탭은 판 3줄, 「전체 보기」는 버전 줄 끝, NEW는 탭에만; 새 판이면 업데이트 탭이 열린 채 시작). 오른쪽 판은 S.W.E.E.P. 보고서·오퍼레이터 설정만. 폭 760 px 미만 휴대폰은 왼쪽 열이 들어가지 않아 예전처럼 오른쪽 판에 「업적 통계」·「방 참가 · 관전」을 둔다. [추정·자료 없음: 236 px 열 폭과 760 px 경계 — 844×390·740×360에서 맞춤]
- **연합 입구 = 시뮬레이션 선택(연합)**(관리자 결정 2026-11-08, 같은 날의 「방 만들기」 카드 — 연합 설정 머리·시즌·인원 두 줄·「난이도·규칙은 방에서 변경」 — 를 바꿈): 단독·연합 매칭과 같은 화면에 규칙·인원(맨 위 「시즌」 줄은 관리자 결정 2026-11-13으로 없앰 — 시즌은 로비 칩 한 곳에서만 고르고, 새 방은 칩에서 고른 시즌; 그 줄을 누르면 창 뒤 로비가 암전 없이 바뀌었다), 난이도 카드, 안내 「만든 뒤 친구를 초대하거나 AI 팀원을 추가할 수 있습니다」, 단추 「방 만들기」(브라우저 시험이 누르는 `.ally-create__go`). 참가 카드는 없다 — 데스크톱과 넓은 휴대폰은 허브 왼쪽 칸에서, 좁은 휴대폰은 「방 참가 · 관전」 판이 참가 화면(`AllianceSelect`, 레이더 + 참가 카드만)을 연다.
- **협의 선택**: 규칙 줄과 난이도 카드를 한 묶음으로 오른쪽 열의 빈 높이 가운데에 두고, 시작 단추는 아래 끝(`.proto-side`의 첫 자식·시작 단추 `margin-top: auto`, 목록은 카드 높이만큼 — 넘칠 때만 줄어들어 스크롤하고 `pickCardFit`이 단계를 고른다). 지금까지는 카드만 목록 상자 가운데여서 규칙 줄 아래가 비었다. 대기실에서 방장이 여는 협의 선택도 같다.
- **난이도 카드 이름은 자르지 않는다**(관리자 결정 2026-12-22): 자리(고른 카드의 「선택됨」 도장, 연합 매칭의 대기 배지)에 모자란 이름만 두 줄이고 말줄임은 없다(`lobby.css .pcard__name`). 1920 영어 단독의 「Ultimate Simulation」이 잘렸다. 영어 연합 매칭은 1920에서 세 장, 휴대폰에서도 세 장이 두 줄이라 844·740 목록은 스크롤이 길다(90·120 px).
- **협의 선택·대기실의 시작 단추 라벨**(관리자 결정 2026-12-21, 시안 B): 라벨은 한 줄로 맞춘다 — `ui/fitLine.js useFitLine`(`min` 14 px; `screens/lobby.js ProtocolSelect`, `screens/room.js GoButton`)가 CSS 글자 크기에서 시작해 줄이고, 14 px에서도 안 들어갈 때만 `is-wrap`으로 접힌다(단추가 그만큼 자람). 오른쪽 빗금 장식 `.proto-start__deco`는 단추 폭의 14 %(전엔 26 %)이고 라벨 `padding-right`는 `calc(14% + 10px)`라 글자가 빗금 위에 안 놓인다. 둘째 줄이 있는 라벨(`has-sub`, 연합 매칭의 「매칭 대상」)은 맞춤을 안 걸고 접힘 그대로. 한국어 「단독 시뮬레이션 시작」은 1920×1080에서 한 줄(글자 40 → 약 32 px), 영어·일본어도 한 줄(확인: 협의 선택 단독·대기실 en·ja). 글자 상자(`line-height` 1.1인 라벨·`[` `]`, 난이도 카드 이름, 대기실 명함 글자)는 글꼴 상자가 글자 크기의 약 1.45배라 `measure`가 2–8 px 넘침으로 세지만 `overflow: visible`이라 화면에서 안 잘린다 — 관리자 결정 2026-12-21: `line-height`를 안 올리고 측정 spec의 `text.except`(`why` 필수)로 둔다.
- **규정 등급 줄 두 줄**(관리자 결정 2026-12-21, 시안 B; `screens/lobby.js GradeRow`, `css/screens/lobby.css .grow`): 위 줄 「규정 등급 n」 + 라운드(오른쪽), 아래 줄 난이도 작은 이름 + 코드(오른쪽, 라운드 밑). 한 줄일 때 작은 이름이 말줄임되고 줄마다 칸 폭을 따로 정해 코드·라운드 칸 x가 줄마다 달랐다. `.grow__name`은 `display: contents`로 풀어 글자를 줄의 격자 칸에 놓고(마크업 그대로), 글자는 `line-height` 1.45. 데스크톱 줄 높이 약 60 px, 휴대폰(높이 520 이하)은 44 px(터치 칸 44) — 글자 이름 12 px·작은 이름·라운드 9 px(전엔 5–7 px)이고 코드는 휴대폰에서 숨김. 등급 목록은 스크롤이라 가려진 줄을 `measure`가 목록·`modal__body` 둘 다에 잘린 것으로 세어 실패로 잡는다 → 측정 spec `text.except`(`.proto-list--grades .grow`, 이유 적음)로 두고, 가려지지 않은 줄의 말줄임은 중간 줄을 `style` 단계로 숨긴 probe spec으로 본다.
- **시즌 메뉴**: 위 막대 오른쪽의 칩에서는 오른쪽 끝에 맞춰 왼쪽으로 펼친다(오른쪽으로 펼쳐 화면 밖으로 잘렸다). 기본 시즌이 아닌 시즌의 「NEW」는 그 브라우저가 그 시즌을 처음 만난 로비 방문에만 붙는다(관리자 결정 2026-12-27, 업데이트 소식의 「NEW」와 같은 방식): 로비에 들어오면 브라우저 설정 `seasonsSeen`에 적고, 다음 방문부터는 없다. 나중에 더해지는 시즌도 한 번은 붙는다(`ui/season.js takeNewSeasons`, 시험 `test/ui/season-picker.test.js`).
- 확인: `test/ui/hub-polish.test.js`(주요 줄 고르기, 허브·연합 화면의 두 보기, CSS 배치). Windows Chrome(로컬 서버, 2026-11-08): 1600×900·1280×720·1024×768, 휴대폰 터치 844×390·740×360 — 허브, 시즌 메뉴, 업데이트 탭, 방 만들기, 참가 보기, 단독·연합 매칭의 협의 선택. 근거·시안: 관리자의 작업 노트.

## 새 시즌 「규정」의 타이틀·허브 그림과 로고 (관리자 결정 2026-11-08)

규정(`act3autochess`)은 지난 시즌 그림을 쓰지 않고 입구·허브를 새로 그렸다. 공식 그림을 새 시즌에만 쓴다. 맹약 화면은 그대로다.

- **그림**: 공개 미러에 아직 없어 공식 CN 클라에서 뽑는다(`tools/local-extract/season_ui.py`, 선택; 없으면 맹약 그림·점 문양 그대로 — `public/js/ui/seasonArt.js`). 허브 배경은 행사 입구 패널 `panel_act3autochess_on_entry`(시즌 중; 시즌 밖 패널은 안 씀, 관리자 결정)의 세 층 — `bkg_season_on`·`bg_season_on`·`bg_front_season_on`(가운데에서 아래로 149) — 을 1559×960에 그 순서로 겹친 것이다. 첫 두 층 사이에는 효과 메시 셋(`effect_holder/effect_season_on/mask/mesh_1~3`, 메시 `mesh_trapezoid`·재질 `mat_bg_mesh`)이 만드는 붉은 번개 줄기를 클라가 그리는 대로 넣는다(2026-11-18, 관리자 제보 — 공식 허브 스크린샷 위쪽): 사다리꼴을 노드 폭에 맞추고 y 180° 뒤집기·노드 배율·z 회전(±65°)·위치, 셰이더 `Torappu/UI/UI-Fx-Common`의 키워드 없는 픽셀 단계 — 색 = 그래픽 색 (154, 46, 32), 알파 = 디졸브 텍스처 둘(`bg_mesh_img` 문턱 0·Smooth 0.1, `fxcommon`의 `img_uifx_basicmask_09` 문턱 −0.18·Smooth 0.748)의 smoothstep 곱, 보통 알파 섞기. 메시를 놓는 클래스는 `Torappu.UI.UIMeshImage`(메시 경계 폭을 노드 폭에 맞춤, `_targetRotation` 오일러 회전 — 공식 클라에서 확인, 2026-11-19). 공식은 줄기가 흐른다: 키워드 없는 변형도 디졸브 UV에 `_Dissolve_Speed` × `_Time.y`(UnityPerCamera 시계)를 더해, 첫 텍스처(`bg_mesh_img`, 반복 감기)가 v로 초당 −0.1 = 10초 한 바퀴로 움직인다(둘째는 속도 0). 우리도 흐르게 그린다(2026-11-19): 추출이 합친 JPEG(`backdrop/title`) 말고도 메시 아래 층(`base`, JPEG)·위 층(`front`, 알파 WebP)·메시와 재질 값(`rays`, 메시 하나 + 사본마다 배경 픽셀로 옮기는 행렬)·디졸브 텍스처(`tex_<이름>`)를 내고, 페이지가 배경 크기(1559×960) 캔버스 하나에 WebGL로 `season_ui.py` `draw_mesh`와 같은 셈을 한다(`public/js/ui/seasonRays.js`, 타이틀·허브 공용, 캔버스도 JPEG과 같은 CSS 클래스라 `object-fit`·`object-position`이 같음). 한 프레임에 그리기 세 번(아래 층, 같은 재질의 사본 셋을 한 버퍼로, 위 층), 할당 없음, 초당 60번까지; 화면을 떠나면 컨텍스트를 놓는다. JPEG은 그 고리의 한 순간 `_Time.y` = 2.64 s(`season_ui.py` `time`)를 멈춘 그림 — 관리자의 공식 CN 허브 스크린샷(2026-11-18)의 무늬와 맞는 순간(열린 붉은 칸에서 알파 평균 차 0.04, 0초는 0.42; 줄기·틈 색은 스크린샷과 1단위 안) — 이고 캔버스 밑에 남아 동작 줄이기·WebGL 없음·조각을 받기 전·컨텍스트를 잃었을 때 보인다. 캔버스는 그 순간에서 시작해 바뀌는 것이 보이지 않는다. 같은 조각으로 Python이 그린 판과 WebGL 첫 프레임(헤드리스 Chromium 소프트웨어 GL, 2.64 s·7 s)이 150만 픽셀 중 8 넘게 다른 것 50개(최대 17, 줄기 가장자리) [화면 미확인: 실제 GPU 화면·움직임]. 추출기는 다른 셰이더 설정·키워드·돌린 부모를 만나면 멈춘다. 층 사이의 연기·먼지 입자는 그리지 않는다 [추정·화면: 입자 연출 미재현].
- **로고**: 타이틀·허브 가운데에 공식 로고 `title_season`만 두고, 글자 제목(「STRONGHOLD PROTOCOL REGULATION」·「위수 협의：규정」)은 화면 읽기용으로만 남긴다(관리자 결정 2026-11-08 — 로고 안에 같은 글이 있다). 공식 허브도 로고만 둔다. 한국어 화면은 로고의 중국어 「卫戍协议」·「规程」 두 줄만 그 줄의 판 색으로 지우고 같은 자리에 「위수 협의」·「규정」(`public/i18n/ko.json`의 같은 msgid)을 공식 UI 글꼴(게임 안 Font 자산 중 한글이 있는 유일한 것, EN 클라 `SourceHanSansSC-Bold`)로 쓴 판을 쓴다(관리자 결정 2026-11-08). 러시아어 「РЕГЛАМЕНТ」·작은 영어 줄·문양은 공식 그대로. 다른 언어는 공식 그림. 로고가 안 받아지면 글자 제목이 돌아온다.
  공식 그림은 395×282뿐이라(클라의 같은 시즌 그림 중 이보다 큰 로고는 없다) 1080p 타이틀에서 1.7배 넘게 늘어나 흐렸다: 추출 도구가 2배·3배 판(`title_season_2x`·`_3x`, 한국어 `title_season_ko_2x`·`_3x`)을 더 만들고 — 바탕은 AI 업스케일(Real-ESRGAN `realesrgan-x4plus`)의 윤곽에 공식 그림의 거친 질감(그레인)을 다시 얹은 것, 피라미드와 작은 영어 두 줄은 AI가 글자·점 무늬를 틀리게 그려서 공식 그림을 키운 그대로(관리자 결정 2026-11-13), 한국어 글자는 그 크기에서 글꼴로 새로 쓴다 — `<img srcset>`(너비 기술자, `sizes`는 CSS 높이 × 로고 비율)로 브라우저가 화면 크기와 픽셀 밀도에 맞는 판 하나만 받는다(관리자 요청 2026-11-13; 1080p → 2배, 1440p → 3배, 844×390·밀도 3 휴대폰 → 2배).
- **결과 화면 로고**: 규정 판은 `season_logo_settle_game`(이 시즌 것, 중국어 없음).
- **시즌 탭 그림**(관리자 결정 2026-11-10, 시안 A): 2026-11-13에 타이틀의 시즌 탭과 함께 없앰(`seasonTabArt`도). 규정의 `season_ui.py` `banner` 추출은 지금 쓰는 곳이 없다.
- **크기**: 타이틀 로고 높이 `min(44vh, 28vw)`(터치 휴대폰 30vh), 허브 로고 `min(42vh, 26vw)`(높이 520 px 이하 34vh), 허브의 레이더 원은 로고 뒤에서 뺀다. 배경 위에 위·아래와 로그인 상자 둘레를 어둡게 하는 막. [추정·자료 없음: 크기·막 — 1600×900·844×390·740×360에서 맞춤]
- **로비 시즌 전환**(관리자 결정 2026-11-02 타이틀 → 2026-11-13 로비로 옮기고 화면 전체): 로비 위 막대의 시즌 칩으로 바꾸면 화면 전체가 0.35 s 동안 검게 되고, 검은 동안 고르기가 일어나 그 시즌 데이터가 다 읽히고(`data.seasonSettled`) 새 허브 배경이 디코드되면(최대 3 s) 0.45 s에 밝아진다(`ui/seasonFade.js pickSeasonThroughDark`, 고정 검은 막 하나의 투명도). 새 막은 투명도 0의 스타일을 한 번 계산한 뒤 1로 바꾼다 — 안 그러면 전환의 시작점이 없어 바로 검어진다(requestAnimationFrame 한 번으로는 모자람: 휴대폰 가로 844×390 Windows Chrome에서 매번 바로 검어짐, 2026-11-13). 배경·로고·제목·모드 목록·BGM·오퍼레이터 설정·통계가 검은 동안 한 번에 바뀐다(배경만 암전하면 앞의 글자·카드가 툭 바뀌고 데이터를 다시 읽는 빈칸이 보임 — 제안 근거). 막은 그동안 입력을 막는다(약 0.8 s). 연타는 마지막 고름이 이긴다. 동작 줄이기 설정이면 바로 바뀐다.
- **로딩 그림**: 규정 모드의 `loading_ac_normal`·`loading_ac_funny`는 맹약의 `loading_ac_core`·`loading_ac_prototype`과 픽셀이 같은 그림이라 그 파일을 쓴다(`ui/battleArt.js LOADING_SAME`; `hard`·`abyss`는 이름도 같음). 공식 CN 클라 로딩 그림 번들에서 확인(2026-11-08).
- **아이콘**(관리자 결정 2026-11-08 「새 훈장·아이콘은 새 시즌에만」): 규정 화면은 같은 추출의 시즌 아이콘을 맹약 그림 위에 쓴다 — 전략·맹약은 이 시즌 기록의 `iconId`로(규정은 전략 아이콘 이름이 전략 ID에서 나오지 않음, 예: `band_survive` → `icon_gvial2`), 장비는 기물(trap) ID로, 그리고 훈장(1~8단계 — 6~8은 규정에만)·적 종류·버프·특질 종류·상점/기물 단계 그림(`public/js/data.js`가 시즌 판의 `data.get('assets')`를 `assetUrls.js withSeasonArt`로 만든다; 맹약 판은 파일 그대로). 규정의 모드 문양(흰색, 더 큼)과 맹약 원판 고리(조각 그림, 기본 테마가 그림)는 모양이 달라 덧씌우지 않는다 — 그 화면을 새 프리팹으로 다시 그릴 때(협의 선택 창·HUD 테마).
- **아미야 의료 형태**: 몸 `char_1037_amiya3`은 E2 그림만 있다(형태가 E2부터) — 아바타·초상은 정예화와 관계없이 그 E2 그림, 카드 립화는 몸(`tmplId`)의 것을 쓴다.
- **기본 테마 상점·HUD**(관리자 결정 2026-11-10, 시안대로 — 「크기·그림을 새 시즌에만」 2026-11-08): 규정 판은 기본 테마 `ac_n_initial`(activity_table
  `skinConsts.defaultAutoChessSkinId`)의 그림과 프리팹 크기로 그린다. 테마 번들의 프리팹 14개 중 우리 화면에 닿는 차이는 셋 — 나머지(HUD 판·카운트다운·
  준비 완료·배너 넷)는 배치·그림이 EN과 같다.
  - 상점(`panel_shop_main`·`autochess_shop_card_item`, `ui/shopArt.js` `has-shop-theme`·css/shop-art.css 끝 절): 카드 155×187(테두리 155×191,
    바탕 `bg_black`, 무늬 없음), 초상 112×224를 카드 오른쪽 위로 9.5·29.5 넘겨 놓고 `root_char`의 소프트 마스크(`mask_char` 빨강 채널)로 흐림, 특질
    물자국 70·α 0.2(`skinColorDataDict.garrisonIconColor`), 티어 칩 26, 이름 줄 25 위·직군 아이콘 24, 갱신·동결 144×49(그림 168×72), 접기 상자
    192×213(자금 120×47이 상자 안 위쪽), 승급 칸 112×188. 테두리는 테마도 단계로(`chess_frame_hub`: normal·level_five·level_six — 「상점 화면」 카드 테두리).
    테마의 `level`은 접힌 상점의 LEVEL 칸이라 승급 칸에 쓰지 않는다.
  - 티어 칩은 화면 어디서나 시즌 것(`chessLevelSprite/chess_level_icon_N`, 테마의 `chess_level_icon_hub` — EN과 픽셀이 조금 다름).
  - 🔍 단추: CN `autochess_hud_panel`의 `btn_check_player`·`btn_check_enemy`는 받침(`bg_check_btn`) 없이 `img_normal` 73×41(6 아래)에 테마 그림
    (`skin_config` `img_check_player`·`img_check_enemy`)만 — 테마에 그림이 있는 평소 상태만 그렇고, 돌아가기·회색 상태는 지금 그림(`ui/hud.js` `checkSprite`).
  - 맹약 원판(`bond_icon_view_item`): `bg_active`(활성)/`bg_inactive` 위에 모든 칸 고리(`bg_total`, #a1a1a1 α 0.8)와 켜진 칸(`bg_actual`)을 흰 조각
    `bondboardicon/<칸>_<켜진 수>`로 겹친다 — 추출이 상태마다 한 장으로 합성(`season/<id>/bondboard/<칸>_<n>`, n = 0 포함), 80 판에 93.75 %.
    켜진 칸 색은 테마 표의 `skinDarkColor`(기본 테마 #00FFC4)다. 프리팹은 흰색이고 실행 중에 칠한다. 공식 CN 화면(2026-11-10)에서 확인: 테마 둘이 한
    화면에 함께 보였다. 기본 테마는 #00FFC4, 구매 테마 「“전능한” 클로저」(`ac_s_closur`)는 `skinLightColor` #00D2FF가 아닌 `skinDarkColor` #2E38FF로
    켜졌다. 같은 화면에서 활성 원판의 문양은 `bondIconColor`(기본 #031712, 클로저 #69FDFF), 꺼진 원판의 문양은 두 테마 모두 회색이었다.
  - 추출: 테마 스프라이트는 텍스처를 꽉 잘라 담은 것이 있어(`shop_level_*`·`bg_inactive` 등 10장, `bondboardicon` 10장) 스프라이트 사각형 크기로 되돌려
    저장한다(`textureRectOffset`). 다른 아이콘 폴더는 그대로(맹약 문양 크기 계산이 잘린 텍스처 크기를 쓴다).
  - 안 그린 것: 접힌 상점의 Spine 마스코트(판과 LEVEL 칸은 「상점 화면」의 「접힌 상점」), 끌어서 팔기 판(`img_sell_*`, 우리
    게임에 없음), 새 HUD 단추 `btn_check_buff`·아바타의 연승·보스 피해 순위 표시(새 시즌 기능).
- 확인: `test/ui/season-art.test.js`(맹약은 안 씀, 추출 없으면 null, 한국어 로고 고르기, 로딩 그림 잇기, 암전 시간, 전체 추출이 시즌 그룹을 남김, 시즌 아이콘 덧씌우기와 데이터 저장소의 다시 알림, 아미야 의료 형태 그림), `test/ui/season-rays.test.js`(흐르는 줄기의 조각은 다 있거나 없음, 못 그리는 파일은 거부, 같은 재질 사본은 한 묶음, 흐름 오프셋이 [0, 1) 안). Windows Chrome(로컬 서버, 2026-11-08): 1600×900 한국어·중국어, 휴대폰 터치 844×390·740×360 — 타이틀·허브, 탭 전환 중 막의 투명도를 프레임마다 잼(0.37 s에 1, 0.45 s 뒤 0). 2026-11-10: 규정을 고른 페이지에서 전략 61·맹약 26·장비 116개 아이콘과 훈장 1~8이 모두 받아짐.

## upstream 0.3.3 화면 가져오기 — S.W.E.E.P. 보고서 (관리자 결정 2026-11-07)

위 절들과 같은 방식(손 이식, 새 시즌과 함께 공개). 출처는 upstream 0.3.3의 `screens/sweep.js`·`css/screens/sweep.css`(isomerpoi, 행사 영상 2:17–3:03을 보고 그린 것).

- **화면**(`screens/sweep.js`): 로비 허브의 S.W.E.E.P. 판이 여는 전체 화면 창, 읽기 전용. 탭 셋 — 맹약 보고서(핵심 맹약·부가 맹약 타일, 왼쪽에 활성화 필요 인원·단계·설명·해당 오퍼레이터, 보유하지 않은 오퍼레이터는 「대체」 표시), 전략 보고서(전략 타일, 초기 HP·나오는 모드·관련 맹약), 적 자료(리더 적과 전술 특훈 적 타일, 「보기」가 적 도감을 엶: 전체·일반·정예·지도자, 이름·번호 검색, 능력치마다 등급과 실제 수치). ⓘ는 게임 방법의 심화 도감 장을 연다. 보이는 시즌(`data.setSeason`)의 자료를 쓴다. 고른 탭은 브라우저에 남는다(`sp.pref.sweep.tab`).
- **색**: upstream의 밝은 회색 들판 대신 우리 어두운 톤(관리자 결정 2026-11-07 안 B). 맹약 문양은 공식 도감의 원판 위에 그린다(관리자 요청 2026-11-13, 공식 녹화 기준 — 그 전의 민트 원판 `ui/outer` `img_bond_bkg`은 시뮬레이션 정보 화면 것이었다). 공식 클라에서 확인: 이 보고서는 행사 번들(`activity/[uc]act2autochess.ab`)의 `act_auto_chess_handbook_state`이고, 타일 `prefab_act_auto_chess_handbook_bond_item`(148×148)은 흰 원판 `img_bond_item_bkg`(117, 가운데보다 12 위) 위에 72 칸의 짙은 문양(`img_icon_bond` #051b17), 왼쪽 판 `panel_bond_detail`은 회색 원판 `img_left_bond_icon_bkg`(200×184) 위에 150 칸의 흰 문양(원판 가운데에서 왼쪽 3·아래 4). 두 원판은 `extract.py`의 `ui/handbook` 묶음으로 뽑고(없으면 CSS 원), 문양은 128 단위 스프라이트 기준 크기(「공식 UI 크기 맞추기」). **도감 판 그림**(관리자 결정 2026-12-21, 시안 B — 공식 그림 그대로): 같은 `ui/handbook` 묶음의 타일 판 `img_list_item_bkg`(148, 둥근 판 118×118이 가운데보다 10 위, 아래는 그림자)·선택 테 `img_item_bkg_selected`(153, 가운데보다 9 위 — 테 가운데가 판 가운데)·왼쪽 판 `img_left_bkg`(356×210: 20 % 검정 판에 밝은 괄호 선·모서리 십자 — 밝은 회색 판이 아님, 픽셀로 확인)를 그대로 깐다. 세 그림이 다 있을 때만 `screens/sweep.js handbookArt`가 `.sw-body`에 `has-hb-art`와 `--hb-*` 그림 변수를 붙이고, `css/screens/sweep.css`가 그 클래스 아래에서만 그린다(없으면 지금까지의 CSS 타일과 괄호 상자). 타일 이름은 판 아래 띠(123–148)에, 안의 그림(문양·초상·적 그림·아이템)은 판 안 가운데에; 왼쪽 큰 그림은 괄호 칸 가운데(판 가운데에서 왼쪽 30, 높이 140/210), 맹약 원판(200)은 판 가운데에서 (−27, 위 4). 그림·크기는 2026-11-17에 읽은 프리팹 값이고, 안쪽 배치는 스프라이트 픽셀로 잰 것이다 [추정·자료 없음: EN 클라에서 행사 번들이 2026-12-21에 빠져 프리팹 배치를 다시 읽을 수 없음 — 공식 타일 이름 자리, 전략·적·장비 타일이 맹약 타일과 같은 판인지, 큰 그림의 크기]. **민트는 고름에만**(관리자 결정 2026-12-22, 「디자인 원칙」 「색을 아낀다」): 이 화면에서 민트는 고른 보고서 탭·고른 적 도감 등급 탭·켜진 거르기 칩·hover·타일 고름의 CSS 대체에만 쓰고, 구역 머리·상자와 탭 테두리·「활성화 필요 인원」·「초기 HP」·타일의 HP·전략 효과 이름은 무채색이다. 그라데이션 바탕은 없다(돌아가기·ⓘ는 오퍼레이터 설정 ⓘ와 같은 평면, 「적 도감」 줄은 왼쪽 상자 바탕, 「기본 효과」·「랭크업 효과」는 적 도감 「능력」과 같은 회색 가로 머리). 해당 오퍼레이터는 공용 `ChessIcon`(`ui/matchInfo.js`, 흰 카드 + 티어 그림, 브리핑과 같은 부품), 「대체」 꼬리표는 다른 화면의 대체 표시와 같은 하늘색. 타일 판·배경 안개·설명 글의 게임 데이터 강조색·능력치 등급 글자색·적 썸네일 테두리는 그대로. 들판은 우리 어두운 톤 그대로라 20 % 검정 판이 옅게 보인다(시안 C의 민트 테·괄호 칸 바탕은 고르지 않음). hover는 공식에 없어(터치 게임) 밝기만 올린다. 시안·측정: 관리자 노트의 창 감사 1 「S.W.E.E.P. 도감 그림 시안」.
- **적 도감 등급**: 공식 적 도감 표(enemy_handbook_table `levelInfoList`, E … SS 열 단계)를 `tools/build-data.mjs`가 `data/factions.json` `handbookLevels`로 옮긴다. 한 능력치는 `최소 ≤ 값 < 최대`인 단계를 받고, 최대가 음수면 위가 열려 있다 — 경계값은 거기서 시작하는 단계(공식 클라에서 확인: 적 도감의 능력치 등급 매기기). 공격 간격은 적의 `baseAttackTime`을 그대로 매긴다(공속을 곱하지 않음, 공식 클라에서 확인 — upstream은 공속을 곱해 공속 0인 적 5종이 「—」였다).
- 이름 「S.W.E.E.P.」과 탭 이름(맹약 보고서·전략 보고서·적 자료)은 upstream이 CN 행사 영상에서 옮긴 것이고 act2autochess 표에는 없다. 한국 서버 이름은 모른다 — 한국어는 우리 번역 [추정·화면: KR 화면 미확인].
- 배치·배경·구역 머리는 upstream이 영상을 보고 CSS로 그린 것이고, 공식 프리팹(`ActAutoChessHandbook*`)과 대조하지 않았다 [추정·화면: upstream 자체 그림].
- **휴대폰 터치 칸**(2026-12-21, 「디자인 원칙」의 보이지 않는 터치 영역): 위 막대(돌아가기·ⓘ·보고서 탭)와 적 도감 위 막대(돌아가기·거르기 칩·검색 칸), 「보기」, 적 썸네일, 적 도감 등급 탭을 `css/devices.css` 「touch targets」 목록에 넣었다. 보이는 크기는 그대로이고, 넓힐 방향(탭·등급 탭은 옆으로 안 넓힘, 「보기」는 위로만 — 바로 아래가 적 썸네일, 등급 탭은 아래로만 — 바로 위가 검색 칸)은 그 파일의 주석에 있다. 측정: 844×390 터치에서 보고서 네 탭·적 도감 둘의 `measure` 실패 0, 이웃 누름 가져감 0.

## upstream 0.3.3 화면 가져오기 — 업적 통계 (관리자 결정 2026-11-07)

위 절들과 같은 방식(손 이식, 새 시즌과 함께 공개). 출처는 upstream 0.3.3의 `screens/stats.js` `AchievementDialog`와 로비 카드(upstream PR #643, 행사 영상 1:28–1:43의 「위수 협의: 맹약」 업적 창을 보고 그린 것), 공식 통계 웹페이지 소재(`tools/assets/stats-template.mjs`).

- **창**(`screens/achievements.js`): 허브의 업적 통계 카드와 좁은 휴대폰의 「업적 통계」 판이 연다. 행사 띠(보이는 시즌의 문양·라틴 표기·「위수 협의: 시즌 이름」 — 맹약은 `entry/season_logo`, 다른 시즌은 그 시즌 추출 문양 `season/<id>/logo` `season_logo`; 2026-11-13 전에는 규정에서도 맹약으로 나왔다) 아래 한 장으로 스크롤 — 박사 이름과 트로피(연합 시뮬레이션 정산의 트로피 합, 공식 메달 단계 `config.trophies.medals`), 단독·연합별 총 시뮬레이션·위수 성공·히든 코어 돌파, 평가 여섯 개의 육각 그림(20회에서 가득) / 위수 업적(맹약 중첩이 가장 높았던 판의 라인업 10칸과 그 판의 활성 맹약, 한 판 최다 사용 자금·승급 횟수·처치 수 — 이름은 「최다 사용 자금」처럼 「한 판」 없이, 관리자 결정 2026-11-08) / 맹약 기록(정산 때 활성이었던 횟수 상위 셋, 1위 맹약의 오퍼레이터) / 전략 기록(많이 쓴 전략 셋, 표의 `victorCount`번 이상 이긴 전략의 특별 표식, 입문 협의 제외). 「전체 통계 보기」는 통계 화면을 연다. 이 브라우저의 기록 중 **보이는 시즌의 것만** 센다(통계 화면과 같음). 규칙 모드(클래식·캐주얼·커스텀)도 나눠 센다(관리자 결정 2026-11-08): 창 본문 왼쪽 위(휴대폰은 오른쪽 위)에 모드마다 판 수를 단 규칙 스위치(협의 선택과 같은 공식 범위 트랙 모양 `.rtrack`)가 떠 있고(흐름 밖이라 아래 블록을 밀지 않음), 숫자 전부가 고른 모드의 기록이다. 처음 보이는 모드는 창에서 마지막에 고른 모드와 마지막으로 플레이한 판의 모드 중 나중 것(둘 다 없으면 클래식; `ui/stats.js achievementRuleset`, 고른 것은 `achv.ruleset`). 허브 카드의 LV·트로피도 같은 모드로 세고 LV 앞에 모드 이름을 단다.
- **그림·글꼴**: 공식 행사 전적 웹페이지의 소재(`ui/statistics/*`: 육각 틀·빛, 기록 아이콘, 머리 띠, 등급·정예 표식, 장비 칸, 전략 표식, 라벨 글꼴 Source Han Sans CN Medium). 없으면 글자·CSS로 그린다. 공식 업적 단추는 웹페이지를 열고(`constData.webBusType` `ak_act2autochess`) 그 숫자 글꼴은 Novecento Wide Medium이다(글꼴 파일 이름표로 확인) — 무료 사용권이 웹 삽입을 막아 받지 않고, 숫자는 HUD와 같이 Lexend Exa 500·자간 −0.06em(관리자 결정 2026-11-13, 「HUD 숫자 글꼴」과 같은 이유). 트로피·모드별 판 수(upstream에서 온 줄)도 같은 글꼴, 모드 표의 칸은 가운데 정렬(관리자 요청 2026-11-13). 행사 띠의 시즌 문양은 높이 0.46rem 상자에 맞춰 그린다 — 규정 문양(138×167)은 세로로 길어, 그리드 칸 안 그림의 퍼센트 높이가 먹지 않던 때 제 크기로 띠 아래까지 잘려 나왔다(2026-11-13 고침).
- **LV**(`ui/level.js`): 카드의 LV는 기록의 위수 인증(정산 줄의 `reward`)에, 일일 방어 목표(`config.rewards.daily`: 하루 200을 모으면 300 추가, 04:00 넘김)를 그날 한 번 더해 `config.rewards.milestones`(act2autochess `milestoneList`, 누적) 단계로 센다.
- **저장**: 압축된 옛 기록도 활성 맹약 id·트로피·위수 인증을 남기고(업적·LV가 읽음), 맹약 중첩이 가장 높은 기록은 라인업을 그리기 위해 압축하지 않는다. 그만큼 1000판을 꽉 채운 연합 기록에서 남는 판 수가 줄어든다(활성 맹약 12개인 최악에서 약 4분의 3).
- 공식은 업적을 계정에 서버로 쌓는다. 이 서버에는 계정이 없어 브라우저 기록으로 센다 — 기록을 지우면 LV 0부터 [추정·서버: 공식은 계정 기록]. 어느 판이 위수 업적인지(정산 때의 활성 맹약 중첩), 무엇을 한 판 기록으로 세는지, 육각 그림의 20회 기준, 일일 목표 보너스가 레벨에 들어가는지와 그 점수가 난이도·모드와 무관한지는 upstream이 영상·웹페이지를 보고 정한 것이다 [추정·화면: upstream 해석, 공식 화면과 대조 안 함]. 한 판 최다 처치 수는 우리 정산의 `stats.kills`(upstream은 연합 방어 실제 처치를 더한 값).


## 규정 선발 편성 확정 화면 (관리자 결정 2026-11-11)

새 시즌 「규정」의 판 시작 셋째 단계 「3/3 선발 편성 확정」(`PHASE.DIY_CHOOSE`, 규칙은 `diy.md` 「규정 선발 편성 12칸과 선발 편성 확정 단계」)의 화면이다(`public/js/screens/diyChoose.js`, `public/css/screens/diychoose.css`). 공식 화면 2장(연합 4인 판, 고르기 전·준비 뒤)과 공식 프리팹 `auto_chess_diy_choose_state`·`_level_view`·`_char_view`를 따라 그렸다(관리자 결정 2026-11-11: 공식 배치 그대로, 카드는 판 밖 오퍼레이터 설정의 공용 카드로, 맹약은 민트 원판 위 문양, 준비 인원은 사람 아이콘).

- **맹약 하반기도 이 화면**(관리자 결정 2026-11-19): 맹약에도 이 단계가 생겨(`diy.md` 같은 절) 본문은 규정 3/3 그대로 쓰고 시안은 따로 없다. 그림도 규정 추출물 그대로 — 맹약 클라에는 이 화면이 없어, 맹약 판의 3/3은 `assetUrls.js withDiyChooseArt`가 규정 추출물의 `diychoose`·`diychooselevelsprite` 두 묶음만 맹약 그림 목록 위에 붙여 그린다(전에는 기본 시즌에 `withSeasonArt`가 돌지 않아 CSS 기본 채움이었음). 머리만 맹약 머리(아래 「판 시작 단계 머리」, 규정 캐릭터·말풍선·`pop`은 쓰지 않음). 전략 선택 상세 창의 선발 프리셋 줄은 빠지고 3/3 프리셋 띠로 옮겨 감(규정과 같음, `hasDiyChooseStep`). 곡은 시즌과 상관없이 판 시작 곡(`audio.js bgmKeyFor`). 재발 방지: `test/ui/season-art.test.js` 「the 3/3 确定自选编队 art」.
- **배치**: 위는 전략 선택과 같은 단계 머리(「n/3」 — 시즌의 시작 단계 수는 데이터 `config.timers.enterSteps`에서, 두 시즌 모두 3(맹약은 2026-11-19부터); 브리핑·전략 선택도 같이 1/3·2/3). 왼쪽은 전략 선택의 플레이어 줄(고른 전략, ✓ = 이 단계의 준비)과 「시뮬레이션 정보」. 가운데는 등급 줄 둘(Ⅴ 위·Ⅵ 아래, 공식 `doc_color` 띠): 오른쪽에 큰 등급 문양(`diy_choose_level_icon_<등급>_c`, 편성에 그 등급이 없으면 `_g`)과 「고른 수/한도」(`num_bg`), 카드는 오른쪽부터. 그 등급 편성이 없으면 빈 사람 그림과 「n티어 선발 편성이 없습니다」. 아래는 안내(「*일부 소속 오퍼레이터가 등장하지 않는 맹약은 시뮬레이션에서 활성화하기 어렵습니다」), 준비 인원(브리핑의 사람 아이콘 `img_player_bg` → 준비하면 `img_player_confirmed`), 「준비 완료」/「준비 취소」 단추(`btn_confirm`/`cancel`).
- **카드**: 판 밖 오퍼레이터 설정의 공용 카드 `auto_chess_deploy_char_item_view`(140×266 단위)의 배치 — 바탕 판, 초상 받침·아래 그늘·테두리, 왼쪽 위 직군 칸, 스킬·모듈 칸(비면 `img_module_no`), 등급 문양, 별, 이름, 맹약(`auto_chess_deploy_char_card_bond_item`: 민트 원판 `bkg_char_card_bond_active` 위 #051c17 문양), 왼쪽 기둥(`obj_left_info_part` — 아래 「선발 편성 탭」의 「카드」; 2026-11-11에는 뺐다가 관리자 결정 2026-11-19로 넣음). 이름은 공식 `txt_char_name` bestFit처럼 칸에 맞을 때까지 글자를 줄인다(최소 4 px — maintainer decision 2026-12-21, 휴대폰 3/3의 긴 이름이 6 px에서도 넘쳤음; `ui/diyCard.js CARD_NAME_FIT`; 말줄임 없음 — 2026-11-19 전에는 「…」). 카드는 선발 편성 탭과 같은 부품(`ui/diyCard.js DiyCard`). 고른 카드는 공식 선택 테두리를 등급색으로(Ⅴ #ebb85e, Ⅵ #fb752a — 프리팹 `obj_select_outline_5|6`의 색). 맹약이 모두 이번 판에서 꺼진 카드는 「금지」(검정 80 % 덮개와 `ban`)이고 고를 수 없다(서버가 그런 선발을 상점에서 빼므로 — `initDiyStock`).
  - 초상과 직군 칸(관리자 제보 2026-11-19): 초상은 창(80.5)보다 넓은 102 그림이라 `max-width: none` — 없으면 `css/theme.css`의 `img { max-width: 100% }`가 80.5로 줄여 오른쪽에 창 바탕이 보였다. 직군 칸은 공식 `img_profession` 16×16(`panel_profession` 22, Image 색 #999999)이라 정사각 문양 `prof.large`(흰 바탕 검은 문양)를 뒤집어 #999로 낮추고 screen으로 얹는다 — 가로 띠 `prof.icon`(「CASTER 术师」 197×88)을 16×16에 눌러 넣어 깨져 보였다. [추정·미조사: 공식이 이 칸에 런타임에 넣는 스프라이트 이름은 안 봄]. 재발 방지: `test/ui/diy-ui.test.js` 「the card portrait keeps its full width」.
- **고르기**: 카드를 누르면 고르고, 다시 누르면 뺀다. 한도(등급마다 2)가 찬 등급에서 다른 카드를 누르면 그 등급에서 가장 먼저 고른 카드가 빠지고 새 카드가 들어간다(관리자 결정 2026-11-11) [추정·화면: 공식 화면에 찬 등급을 누르는 장면이 없음]. 누를 때마다 고른 칸 전체를 보낸다(`g.diyChoose`). 「준비 완료」 뒤에는 바꿀 수 없고, 가운데가 공식 `panel_team_selected`(「선발 편성 선택 완료」 문양, `select_doc_*`)로 바뀌며 등급 줄에는 고른 카드만 남는다(하나도 없는 등급은 `none` 「⌀NONE」). 「준비 취소」로 다시 고친다.
- **화면은 서버가 가진 선택을 보인다**(플레이어 제보 2026-11-20: 3/3에서 고른 선발이 판에 없음): 누른 카드는 요청이 오가는 동안만 화면 쪽 순서로 바로 보이고, 보낸 요청이 모두 끝나면(답·실패·시간 초과) 서버의 `m.private.diyChoose.chosen`으로 맞춘다 — 둘이 같은 칸은 누른 순서를 지켜 찬 등급의 「가장 먼저 고른 것」이 그대로다(`gameLogic settleDiyChoice`). 실패한 요청은 알림을 띄운다. 「준비 완료」 뒤 등급 줄은 서버 값만 그린다. 전에는 화면이 서버 값이 **바뀔 때만** 다시 읽어서, 연결이 끊기거나 시간이 지나 서버에 닿지 않은 요청은 알림 없이 「골랐음」으로 남았고(서버 값은 계속 빈 채라 고쳐지지 않음) 판은 그 선발 없이 시작했다. 재발 방지: `test/ui/diy.e2e.test.js`(실제 서버: 닿지 않은 `g.diyChoose`의 카드가 다시 빠짐), `test/ui/gameLogic.test.js` 「settled requests」.
- **「고른 수/한도」**: 공식 `text_phase_now`(27, #00ffc4)·`text_phase_total`(19, #959595)은 같은 기준선, 판(`num_bg`) 가운데 줄 — 글꼴은 `Novecentowide-Medium`(Lexend Exa로, 「HUD 숫자 글꼴」). 2026-11-13 전에는 Bender에 위 여백 0.1rem(처음 만들 때 기준선 정렬이 줄을 상자 위에 붙이는 것을 내리려던 값)이라 숫자가 아래로 밀렸다; 이제 여백 없이 줄 하나를 `align-content: center`로 가운데.
- **그림**: 규정 클라의 추출물(`tools/local-extract/season_ui.py`의 `prefabs` — 위 프리팹들이 보여 주는 그림을 그 프리팹의 참조대로: 보통 이미지, 그리고 공식 클라의 아틀라스 이미지(`_initAtlas`·`_initSpriteId`)는 아틀라스 텍스처에서 잘라 냄)이 `diyChooseArt/…`로 들어온다(맹약 판도 같은 추출물, 위). 추출이 없으면 CSS 색으로 그린다.
- 이 단계 동안 「오퍼레이터 설정」은 없다. 편성 바꾸기는 카드 줄 위의 선발 프리셋 띠(준비 완료 전까지, 관리자 결정 2026-11-13 — `diy.md` 「규정 선발 프리셋 — 시즌별 저장과 3/3 선택」).
- **프리셋 상자와 준비**(2026-11-21, 3/3 선택이 판에 안 들어가던 제보 뒤 점검에서): 상자가 편성을 적용하는 동안(연합은 `room.chatFaction` 왕복 뒤 `room.diy`) 카드와 「준비 완료」도 기다리고, 「준비 완료」는 보낼 편성이 남았으면 먼저 보낸 뒤 준비를 보낸다(`ui/loadoutSync.js flushDiySync` — 같은 편성이 이미 가는 중이면 그 답을 기다림). 전에는 상자를 바꾸고 바로 「준비 완료」를 누르면 준비가 먼저 서버에 닿아 편성이 거절되었고(`Match.setDiy` WRONG_PHASE), 카드는 옛 편성인 채 알림은 「전략 선택이 끝났다」고 했다. 그래도 준비 중에 거절된 편성은 「준비 취소」 때 다시 보낸다(`resendDiySync`). 잠김 알림은 이제 「이번 시뮬레이션 선발 편성이 잠겼습니다」 — 두 시즌 모두 편성은 전략 선택이 아니라 이 단계에서 잠긴다. 상자가 보이는 값은 `diy.md` 「규정 선발 프리셋 — 시즌별 저장과 3/3 선택」. 재발 방지: `test/ui/diy-choose-preset.e2e.test.js`(실제 서버, 사람 둘), `test/ui/diy-ui.test.js` 「flushDiySync waits」.
- 확인: `test/ui/gameLogic.test.js` 「规程's 确定自选编队」(찬 등급에서 가장 먼저 고른 것이 빠짐, 등급 줄·금지, 단계 수). Windows Chrome(로컬 서버, 2026-11-11): 1600×900·휴대폰 터치 844×390, 규정 연합 4인(AI 셋) — 들어가기, 셋 고르기(서버의 `chosen`과 같음), 찬 Ⅴ에서 넷째를 누르면 가장 먼저 고른 칸이 빠짐(2/2·1/2), 준비 화면, 준비하면 다음 단계로. 맹약(2026-11-19, 실제 서버·Windows Chrome, 1600×900 연합 2인·844×390 터치 1인): 규정 3/3과 본문 배치가 같고 그림이 규정 추출물(`--dc-doc` = 규정 `doc_color`), 머리 「3/3 선발 편성 확정」은 맹약 머리, 레이아웃 측정(잘린 글자·그림·요청) 통과. [화면 미확인: 맹약 실제 판]

## 선발 편성 탭 (관리자 결정 2026-11-19 — 시안 3차까지 그대로)

오퍼레이터 설정의 셋째 탭 「선발 편성」(`screens/diy.js`, `css/screens/loadout.css` `.diy*`). 공식 선발 편성 창 `auto_chess_deploy_diy_lineup_state`(CN 클라, 팝업)의 판을 탭 안에 그린다 — 팝업·제목·닫기·흐린 바탕 없이 탭 자리 그대로, 위의 맹약 프리셋 줄·연결된 전략도 그대로(관리자 결정 2026-11-19). 경위: 빈 칸과 찬 칸의 높이가 달라 한 칸이 차면 그 줄만 커져 칸이 어긋났음(관리자 제보 2026-11-19); 공식은 빈 칸·카드가 같은 123×266이라 이 문제가 없다. 시안·공식 치수·검사는 관리자 노트의 연구 문서(2026-11-19 선발 편성).
- **줄 묶음**(`DiyLineup`): 공식 캔버스 단위 × `--lu`. 티어마다 줄(860×250, 위 간격 270) — 띠 `pop_diy_level_tag_bg`(흰 그림 × Ⅴ #ffd600 / Ⅵ #ff7c00, 늘림), 표식 `pop_diy_level_5|6_tag_short`(146×277, 줄 기준 −40, −21.5), 칸 여섯(123×266, x 80부터 143마다, y −10 — `HorizontalLayoutGroup` 간격 20). 묶음 전체 958×547.5를 탭 본문 가로 가운데에. `--lu`는 HUD 단위(`--ui-u`)이고, 본문 높이(·폭)가 모자라면 15 %까지만 줄여 맞추고 그보다 더 모자라면 줄이지 않고 본문이 넘어간다(데스크톱 1600×900은 설명 1줄 덕에 줄이지 않음). 휴대폰(높이 560 px 이하)은 늘 본문에 맞춰 줄인다(두 줄이 넘김 없이; 844×390에서 0.581 px). `DiyPanel`이 본문 크기를 보고 px로 정한다(이 프로젝트 CSS는 컨테이너 쿼리를 쓰지 않음 — `test/client-static.test.js`).
- **칸**: 찬 칸은 3/3 「선발 편성 확정」과 같은 카드(`ui/diyCard.js DiyCard`, 아래 「카드」)를 칸 폭 123으로 — 공식 칸의 `card_view_parent`가 카드를 칸 폭으로 늘리므로 오른쪽에 붙는 별·이름·맹약이 3/3의 140폭 카드보다 8.5단위 왼쪽(이름 오른쪽 18·폭 102.23·가운데 y 206, 별 오른쪽 17.4·가운데 y 187, 맹약 오른쪽 18.5). 빈 칸은 공식 그림 `pop_diy_item_add`(138×255, 칸 기준 −7.5, 10.5) 한 장. 찬 칸에 ✕는 없다(공식 프리팹에 노드 없음 — 빼기는 고르기 창에서, 관리자 결정 2026-11-19). 지금 판에서 쓸 수 없는 저장된 선발은 칸 오른쪽 위 경고 표시(글은 그 `title`). 칸을 누르면 **그 칸의 티어** 고르기 창. 잠재·육성도 선택은 탭에 없고 고르기 창의 줄·상세에만.
- **카드**(`DiyCard`, 3/3과 탭 공용): 공식 `auto_chess_deploy_char_item_view` — 위 「규정 선발 편성 확정 화면」의 카드 + 왼쪽 기둥 `obj_left_info_part`(140폭 카드 좌표 (12, 76) 30×98: `img_char_level_normal_bg`, 일반 레벨 #acacac 16을 `char_elite_base_<단계>` 위에, 정예 레벨 #fff3b6 17을 `char_elite_gold_<단계>` 위에, 잠재 `potential_<잠재−1>_small`을 `potential_bg`(#4f4f4f) 위에). 레벨·단계는 그 칸의 두 형태(`slotRecord` 일반·정예: 2정예 Lv1 / Lv60), 잠재는 오퍼레이터 설정의 값(`opsOf`). 레벨 숫자 글꼴은 시안대로 Bender 굵게 [추정·화면: 공식 `txt_lv_num`의 글꼴 이름은 안 봄]. 이름은 공식 bestFit(1–18)처럼 줄여 다 보인다(`ui/fitLine.js`, 최소 4 px — maintainer decision 2026-12-21, `CARD_NAME_FIT`). 그림은 규정 추출물(`season/act3autochess/diylineup`·`diychoose`, `withDiyChooseArt`로 맹약 하반기도 빌림); 없으면 CSS 색.
- **위쪽**: 데스크톱은 설명을 1줄로(긴 원래 글은 마우스를 올리면 보이는 `title`), 연결된 전략은 프리셋 칩 줄 오른쪽 끝, 그 아래 프리셋 안내 한 줄. **휴대폰**(높이 560 px 이하)은 설명·프리셋 줄·연결된 전략을 왼쪽 접기 단추(`DiyFold`, 폭 96 px) 하나로 접는다 — 모양은 공식 줄 표식의 결(세로 가는 줄 판, 민트 ✕◆◇ 표식, 「NO.」 모서리 틀, 세로 영문 「BOND PRESET / LINKED STRATEGY」 — 그림에 티어 글자가 박혀 있어 CSS로) 안에 「맹약 프리셋 / 지금 프리셋 / 연결된 전략 / n개·없음」, 맨 아래 「펼치기 ▾」(관리자 결정 2026-11-19, 시안 가). 누르면 그 셋이 칸 묶음 위에 떠서 열리고(칸을 밀지 않음), 다시 누르거나 바깥 누름·Esc로 접힌다. 처음엔 접힘(저장 안 함).
- **고르기 창**(`DiyPicker`, 모양은 위 「upstream 0.3.3 … 오퍼레이터 설정」의 선발 선택 창): 한 티어를 **여러 명** 고른다. 머리는 공식 `pool_view/panel_title`의 값을 HUD 단위로 — 「선발 편성 [티어]」 #ff9d04 22 · 안내 「오퍼레이터를 n명까지 골라 편성에 넣습니다」 #e4e4e4 60 % 18 · 「선택」 #e68e06 17 · 「n/6」 #ae761f 27(Bold 자리 → Lexend Exa 700). 제목과 안내는 공식처럼 두 줄이 아니라 한 줄에 나란히(줄에 자리가 남음), 머리에 닫기 단추는 없다 — 아래 「취소」와 Esc가 닫는다(관리자 결정 2026-11-19). 줄을 누르면 넣거나 빼고, 넣은 차례 번호가 줄의 스킬 왼쪽에 붙는다(공식 `select_index` 모양: 어두운 굵은 숫자 + 2 px #e9e9e9 테두리, 숫자 높이 = 스킬 아이콘 — 관리자 결정 2026-11-19 「나」). 창을 열 때 그 티어 칸의 오퍼레이터를 칸 차례대로 목록 맨 위에 모으고, 창 안에서 새로 누른 줄은 제자리. **확인**은 그 티어의 칸 1~n을 고른 차례대로 채우고 나머지를 비운다(한 번에 저장·동기화). 「선택 비우기」(공식 `btn_clear`, 왼쪽 아래)는 창 안의 고른 것만 비움(확인 전까지 칸 그대로). 한 티어 6명이 찬 뒤 일곱째를 누르면 **거절**하고 알림 하나(「Ⅴ티어 선발 편성은 6명까지입니다. 고른 오퍼레이터를 다시 눌러 빼세요」), 「n/6」이 한 번 붉게 깜박인다 — 3/3처럼 먼저 고른 사람을 빼지 않는다(관리자 결정 2026-11-19) [추정·화면: 공식 화면에 일곱째를 누르는 장면이 없음]. 같은 티어 다른 칸의 오퍼레이터는 고를 수 있는 줄이고, **다른 티어**에 든 오퍼레이터만 흐리고 못 누른다(「이미 n티어 선발에 있음」) [추정·화면: 공식 고르기 화면에 다른 티어 편성의 카드가 보이지만 누를 수 있는지는 화면에 없음]. 오른쪽 상세는 마지막에 누른 줄. 폭 1000 px 이하(목록만 보이는 폭)는 줄 끝에 「상세 ›」 단추(38 px 띠, 줄 높이 전부)가 있어 그것만 상세를 연다 — 줄 누름은 넣기/빼기라서(관리자 결정 2026-11-19). 상세가 목록을 덮은 동안 바닥 줄은 상세 몫으로 바뀐다 — 「취소」(상세에서 바꾼 그 오퍼레이터의 스킬·모듈·잠재능력·육성도·스킨을 열 때로 되돌림 — 잠재능력·육성도·스킨은 오퍼레이터 설정처럼 누르는 즉시 저장되지만 상세의 취소는 그것까지 되돌린다, 관리자 결정 2026-11-19)·「확인」(바꾼 것을 두고) 둘 다 목록으로 돌아가며 편성을 확정하지 않는다; 「오퍼레이터 목록」 단추는 없고, Esc는 상세의 「취소」(관리자 결정 2026-11-19 — 전에는 목록과 바닥 줄을 같이 써서 상세의 「확인」이 편성을 확정했다).
- **머리 「선택됨 n/12」**: 오퍼레이터 설정 머리의 분모는 칸 수(`diySlotList`; 데이터가 없으면 `DIY_LIMITS.slots`). 2026-11-19 전에는 「/4」가 박혀 있어 12칸인데 「7/4」로 보였다(관리자 제보 2026-11-19).
- 공식과 일부러 다른 것(관리자 결정 2026-11-19): 팝업 대신 탭, 고르기 창은 공식 카드 격자·왼쪽 상세 대신 우리 목록 + 오른쪽 상세(공식 모양은 오퍼레이터 설정 개편과 같이), 찬 칸 ✕ 없음, 일곱째 거절, 별은 `img_rarity` 그림 대신 ★ 글자(3/3 그대로), 차례 번호는 초상 위가 아니라 스킬 왼쪽, 휴대폰 접기 단추와 「상세 ›」 단추(공식은 팝업·카드 격자라 해당 노드 없음). 고르기 화면의 예비 오퍼레이터 꼬리표는 없음(이 서버의 선발에 예비 오퍼레이터가 없음).
- 확인: 커밋 전 Windows Chrome 한 번(1600×900 + 844×390 터치 — 탭·접기 연 모습·고르기 창 5명·휴대폰 상세): 레이아웃 측정 통과, 공식 CN 선발 편성 창 스크린샷과 겹쳐 보기 93짝 모두 2 px 안. [화면 미확인: 맹약 하반기 탭, 실제 판에서 연 고르기 창] 재발 방지: `test/ui/diy-ui.test.js` 「自选编队 tab」(여러 명 고르기·거절·확인으로 칸 채우기·다른 티어만 흐림·공용 카드·bestFit·휴대폰 상세의 바닥 줄·취소가 되돌리는 것), `test/ui/diy.e2e.test.js` 「picker on a phone」(실제 서버·844×390), `test/ui/season-art.test.js` 「the 3/3 确定自选编队 art」(맹약 하반기도 줄 묶음 그림), `test/ui/diy.e2e.test.js`(실제 서버·브라우저).

## 판 밖 나가기 단추 (2026-11-13, 관리자 결정)
- 대기실과 판 시작 단계(브리핑·전략 선택·3/3)의 왼쪽 위 나가기는 공식 그림이다(`ui/matchChrome.js ExitTile`, `css/components.css .exit-tile`). 공식 클라에서 확인: 대기실 프리팹 `auto_chess_prepare_page`의 `outer_top_menu_view` 왼쪽 위(100×100) — 나가기 `leave_btn` 54×56(`img_return`: 회색 둥근 칸에 흰 문·화살표, 아래 그림자), 핑 `ping_part` 63×22(`img_delay_bg`, 흰 글자 16)는 단추 중심 40.4 아래(단추 아래 끝과 1.4 간격). 그림은 EN·CN이 같고 로컬 추출물 `ui/outer`에 있다(없으면 회색 CSS 칸 + 아이콘). 판 시작 단계도 공식 CN 화면(관리자 캡처 2026-11-13)에서 같은 회색 단추에 핑이 아래다. 판 시작 단계에서 단추 오른쪽은 아래 「판 시작 단계 머리」의 사슬(2026-11-18).
- 2026-11-08의 「브리핑과 같은 빨간 정사각 단추」를 되돌린 것이다(upstream의 대기실 회색 단추가 공식에 가까웠음). 전투 HUD의 나가기는 공식대로 빨강 그대로(관리자 결정 2026-11-13).
- **전투 HUD 나가기는 공식 그림**(관리자 결정 2026-12-22, 데스크톱 크기·자리는 2026-12-23, `ui/hud.js TopBar`·`css/screens/game.css .gtop__exit`): 공식 클라 `auto_chess_battle_ui_page/panel_info/panel_back`
  (두 클라 같은 배치, CN 자리 19, 13.6 · 84×79, 누름 칸 `hotspot` 114.69×99.02), 그림 로컬 추출물 `ui/battle/btn_exit`(`battleArt('exit')`; 없으면 같은 자리·크기의 빨간 단추).
  단추 상자는 보이는 판(73.4×69.8 비율)이고 그림자는 안 눌린다. 누르는 칸은 화면 모서리부터 판 끝까지(아래로는 안 넓힘 — 바로 아래가 팀 목록).
  공식과 일부러 다른 것: 데스크톱은 공식 크기·자리(판 99×94 px, 한국 서버 화면에서 1920 환산 약 101 px) 대신 판 높이 `.64rem`(1920에서 약 67×64 px)을 `.gtop` 여백 자리(.26rem, .2rem)에
  두고 모드 표시·핑을 그 높이에 맞춤(`--exit-h`, 관리자 결정 2026-12-23: 구현 화면을 보고 고름, 그림만 공식). 휴대폰(`css/devices.css`, 높이 600 이하)은 공식 비율로 줄여 위로 붙임(판 높이 36 px, 폭 760 이하·높이 375 이하·8인 판은 31 px — 공식 크기면
  P1과 8 px로 붙음), 단축키 칸 없음. 740×360 8인 판은 P1 위 6 px이 아직 가림(묶음의 새 줄).
- 휴대폰(높이 520 이하): 단추 30×31, 핑 38×13으로 줄여 45 px 머리와 대기실 위 막대에 들어가고, 누르는 곳은 투명하게 넓혀 32 px 이상. 대기실 채팅 판은 핑 아래에서 시작(데스크톱 1.24rem, 휴대폰 55 px).
- 확인: Windows Chrome(2026-11-13) 1600×900·844×390 — 대기실·브리핑·3/3, 핑과 단추 간격, 채팅 판과 겹치지 않음. `test/ui/stats.e2e.test.js`가 단계 머리의 나가기를 `.exit-tile__btn`로 누른다.

## 시뮬레이션을 나갈 때 비우는 것 (2026-12-27)

방이나 시뮬레이션을 떠나는 길은 모두 `store.js`의 두 함수를 부른다: `leaveMatch()`(방에는 남음 — 결과 창 닫기, 새 시뮬레이션 시작, 대기실 복귀)와 `leaveRoom()`(로비로 — 방 나가기, 시뮬레이션 포기). 둘 다 시뮬레이션 상태와 함께 방송 줄 `ticker`와 감정 표현 `emotes`를 비운다. 서버가 방을 없앤 길(`main.js` `backToLobby`: 방 닫힘, 새 세션, 자리에서 빠짐)은 `leaveRoom()`에 열린 창과 복구 대기를 더 닫는다. 남겨 두면 다음 시뮬레이션의 팀 목록에 지난 말풍선(규정)과 3초 안의 감정 표현이 다시 뜬다; 방송 띠는 화면이 새로 뜰 때 있던 줄을 건너뛰어 영향이 없다. 전투 소리는 스토어를 따라 끊긴다(`docs/rules/audio.md` 「스킬 효과음」).

재발 방지: `test/ui/leave-state.test.js`(실제 판의 방송 줄·감정 표현과 개막 음성, `store.js` 밖에서 시뮬레이션 상태를 손으로 비우는 파일 없음).

## 판 시작 단계 머리 (2026-11-18, 관리자 결정 — 시안 1판)
- 공식 클라에서 확인: 브리핑 `auto_chess_stage_info_state`의 `panel_top`(두 클라 같은 틀), 전략 선택 `auto_chess_band_choose_state`·3/3 `auto_chess_diy_choose_state`(CN만)의
  `panel_choose_topbar/group_game_info`. 머리는 왼쪽 74단위(나가기 자리)를 비우고 왼쪽으로 붙은 사슬이다: 모드 판(1단계 `img_title_mode_*`, 2·3단계 `mode_*` —
  문양이 그림 안에, 폭 = max(175, 왼쪽 59/61 + 글자 + 오른쪽 30/43), 글자 21/22) | 구분선(`img_split_line` 2×41; 그림 없는 것은 #e4e4e4 α0.2) | 규정: 캐릭터 칸
  `img_char_spine` 113×96 + 말풍선(1·2단계 `img_chat_babble`, 3단계 `pop`) 안 「n」(40 #4ed8af) 「/3」(28 #9c9c9c) + 제목(흰 24) / 맹약: 「n/2」(우리는 2026-11-19부터 「n/3」, 아래) + 제목(1단계만 39 #23daaf ·
  29, 제목 #e4e4e4 23 — EN `panel_title`). 캐릭터 칸은 이름과 달리 스파인이 아니라 테마 `skin_config.json`의 `char_spine_outer` 정지 그림 한 장(기본 테마
  `ac_n_initial`). 2·3단계 공식 막대는 모드 판과 단계 칸 사이에 「本局信息」 단추(`btn_game_detail`)가 41.6씩 겹쳐 들어간다. 공식 KR 맹약 화면·CN 규정 1/3 화면
  (관리자 2026-11-18): 모드 이름은 문양과 같은 색, 모드 글자의 세로 가운데 = 나가기 단추 가운데, 말풍선 가운데는 그보다 약 8단위 위, 캐릭터는 머리 위 끝부터 머리
  높이를 거의 다 씀.
- 우리(`ui/matchChrome.js StepChain`·`stepHeadArt`, `css/screens/briefing.css .stephead__chain`): 가운데 제목과 그 위 영문 작은 글자를 없애고 나가기 칸
  오른쪽에 위 사슬을 그린다(관리자 결정 2026-11-18). 모드 판 = 이름(규정 등급 n·고속 시뮬레이션·난이도 이름) + 색(표 `modeColor`), 그림은 `modeDifficulty`로
  (입문 = 1단계 `guide`·2단계 `train`). 규칙 모드 꼬리표(캐주얼·커스텀)는 모드 판 바로 뒤 — 모드에 딸린 말이라 구분선 앞에 둠. 「本局信息」 단추는 넣지 않는다
  (관리자 결정 2026-11-18: 2·3단계 모두; 3/3 왼쪽 아래는 전략 선택과 같은 「적 정보 | 맹약 정보」 줄 — 위 「전략 선택 중 적 정보·전장 다시 보기」) — 그래서 2·3단계도 구분선은 판 뒤 3단위, 캐릭터·말풍선은 시안 간격.
  맹약은 2026-11-19부터 「3/3 선발 편성 확정」 단계가 있어(위 「규정 선발 편성 확정 화면」) 「1/3」·「2/3」·「3/3」이고, 3단계도 맹약 머리 그대로 글자만
  「3/3」 + 규정과 같은 제목 — 규정 머리 그림(캐릭터·말풍선·`pop`)은 쓰지 않는다(관리자 결정 2026-11-19). 수는 데이터의 시작 단계 수(`startStepCount`).
  그림: 규정은 시즌 추출물(`season/<id>/stageinfo`·`diychoose`·`skin`), 맹약 1단계는 EN 추출물(`ui/outer`) 다음 공개 사본(`stageInfo/*`), 2·3단계는 공개 사본의 전략 선택 화면 그림(`bandChoose/mode_*`)만 — `ui/outer`는 이름 공간이 하나라 모드 목록의 147×40 단추 `mode_normal`·`mode_abyss`가 같은 이름을 차지해, 그 그림을 68 높이 판으로 9분할해 늘이면 문양이 세로로 늘어나고 배경이 꽉 찬 알약이 됐다(험지·초월, 관리자 제보 2026-11-18); 판 그림이
  없으면 난이도 꼬리표(`DifficultyTag`), 말풍선 그림이 없으면 어두운 둥근 상자, 캐릭터 그림이 없으면 칸 없음.
- 세로 자리: 모든 칸을 나가기 **단추**의 가운데에 맞춘다(관리자 결정 2026-11-18 — 단추+핑 묶음의 가운데가 아님). 나가기 칸(단추 + 그 아래 핑)이 머리
  가운데에 있으므로 단추 가운데 = (머리 높이 − 핑 간격·높이) ÷ 2(`--c`; 핑 크기는 `css/components.css`의 `--exit-ping-gap`·`--exit-ping-h` 하나에서 읽음 —
  휴대폰 높이 520 이하는 1 px·13 px). 모드 판 가운데 = `--c`, 구분선 2 아래, 캐릭터는 머리 위 끝부터(우리 머리는 약 91단위로
  공식 100단위보다 낮고 단추 가운데도 약 11단위 높아, 프리팹의 「사슬 가운데 + 9.7」로 두면 위가 잘림). 말풍선도 같은 까닭으로 공식의 「8 위」를
  옮기지 않는다 — 그대로 두니 데스크톱 1600×900·휴대폰 844×390 모두 말풍선 윗변과 「n」 윗부분이 머리 위 끝에서 잘렸다(구현 화면 2026-11-18). 고른
  시안대로 말풍선 몸통(66 중 위 50, 꼬리는 그 아래)의 가운데 = `--c`, 위 끝은 머리 위 끝 아래(`max(0px, …)`); 「n/3」과 제목은 몸통 가운데 한 줄,
  사이 8단위(프리팹 `panel_icon` 70은 우리 숫자 글꼴의 「n/3」보다 좁아 고정 폭이면 간격이 없어짐). 공식 CN 1/3 화면(관리자 캡처 2026-11-18): 「n」과 제목의 글자 모양은
  몸통 가운데, 「/3」은 「n」과 같은 기준선, 「/」와 「3」은 위아래 끝이 같고 「/3」은 흰 제목보다 작아 보인다. 우리: 아래 여백을 프리팹 15가 아니라 17단위로
  해 줄 상자가 아니라 글자 모양(잉크)의 가운데를 몸통 가운데에 둔다(1600×900에서 「2」·제목 ±0.5 px). 우리 숫자 글꼴의 「/」는 기준선 아래로 0.14em 내려가
  위 끝에서 숫자 높이(0.71em)로 줄이고(`.sh-num__sl`), 숫자가 공식 글꼴보다 넓어 28이면 「/3」이 제목만큼 커 보여 26으로 쓴다(관리자 결정 2026-11-18).
- 테마: 캐릭터는 그 판 테마의 `char_spine_outer` 그림(관리자 결정 2026-11-18 — 우르수스 단결단 테마 `ac_n_iron`은 자기 그림). 우리: `StepHeader`가 판 HUD와
  같은 규칙으로 입은 테마를 읽어(설정 `uiTheme` + 시즌, `ui/prefab/theme.js matchTheme`; 이 기계에 테마 추출물이 없으면 기본 모습) `stepHeadArt`에 넘기고,
  캐릭터는 그 테마 팩의 `slots.char_spine_outer` 그림(`packSlot` — 손으로 쓴 경로 없음; 우르수스 그림도 113×96 정지 그림 한 장이라 스파인이 아님). 팩을
  읽는 동안은 칸만 두고 비워 기본 테마 그림이 잠깐 비치지 않게 한다. 슬롯에 그림이 없으면 기본 테마 그림. 1·2·3단계 모두 같음(맹약은 캐릭터 칸이 없음).
- 재발 방지: `test/ui/step-header.test.js`(두 시즌 모든 모드의 판 그림·규정 캐릭터·구분선·말풍선 훑기 — 추출물이 없으면 건너뜀; 판 그림이 이 기계에 있으면 높이 68인지, 맹약 2·3단계는 `bandChoose/` 그림인지; 우르수스 테마의 캐릭터가 팩 슬롯 그림인지·읽는 동안 빈 칸인지; 맹약 「n/3」과 3단계 사슬; 사슬 순서·색·대체 모양·가운데
  제목과 「本局信息」 단추가 없음; 단추 가운데 계산; 말풍선이 뿌리 글자 크기 40–240 px·휴대폰에서 머리 안에 드는지와 「/3」 뒤 간격). 화면 [화면 미확인: 실제 판].

## 임시 중첩 표시 (2026-11-11, 공식 CN 화면)

- 근거: 관리자가 준 CN 서버 전투 화면 한 장(「클로저」 테마, 규정 우르수스 6명). 맹약 줄 원판 숫자는 고정 + 임시 중첩의 합계(우르수스 193)를 **노란 글자**로, 임시 중첩이 없는 맹약(견수 61)은 흰 글자. 맹약 상세 창 오른쪽 위는 「层数 49」(고정) 아래 한 줄에 노란 「+ 144」(임시). 효과 수치(공격력 +180% 등)는 합계 기준.
- 구현: 전투 중 중첩은 브라우저가 돌리는 전투에서 읽는다(`battle/runner.js noteLayers` → `state().bondLayers`). 임시 중첩(`Battle.tempLayerGainsOf`, 결과의 `tempLayerGains`와 같은 장부)을 그 옆에 `state().bondTemp`로 내보내고, `ui/watchBonds.js withLiveLayers`가 그 합계를 쓰는 맹약 항목에 `tempLayers`로 붙인다(보이는 합계를 넘지 않음, 서버 정산이 이미 더 큰 값이면 붙이지 않음). 맹약 줄은 `has-temp`면 숫자가 노란색(#f2c510, 캡처에서 뽑음), 상세 창은 `层数` 뒤에 고정 중첩, 그 아래에 `+ n`(`bpop__temp`, 공식 그림 HUD) — 공식 그림이 없는 화면은 정보 줄에 `层数 49 + 144`. 효과 설명은 합계로 셈. 보고 있는 팀원의 맹약 줄과 카드 맹약 칩에서 연 상세 창도 같다.
- 시험: `test/ui/temp-layers.test.js`, `test/match/watch-bonds.test.js`(runner `bondTemp`).

## HUD 숫자 글꼴 (2026-11-11, 관리자 결정)

- 공식 클라에서 확인: HUD 프리팹의 Text는 글꼴 칸이 비어 있고 같은 오브젝트의 `DynFontLoader._fontName`이 이름으로 글꼴을 정한다. 숫자는 대부분 `Novecentowide-Medium` — 맹약 원판 수(`autochess_hud_bond_item` `text_num` 16), 맹약 상세 창의 중첩 수·인원(`text_cur_stack` 16·`text_char_cnt` 18), 위쪽 라운드·LP·처치 수(`root_round` `text_num`·`root_hp` `text_hp`·`group_battle` `text_num` 20), 상점 비용·자금·레벨, 라운드 시작 창, 보스 준비 창의 체력. 오퍼레이터 카드 스탯·레벨은 `Novecentowide-Normal`, 글자는 `NotoSansHans-Medium`·`SourceHanSansCN-Heavy`, 카운트다운만 비트맵 숫자 글꼴(`auto_chess_num_font`, 테마마다 따로).
- 우리 공개 글꼴(`tools/assets/fonts.mjs`)은 Novecento Wide Normal 하나뿐이고, 무료 배포판에도 Medium은 없다(유료). 무료판의 사용권(Synthview Desktop EULA)은 웹 글꼴 삽입을 금지한다. 그래서 Medium 자리는 **Lexend Exa**(SIL OFL 1.1, google/fonts 커밋 고정, `tools/assets/fonts.mjs`가 다른 공개 글꼴과 함께 받음)로 대신한다(관리자 결정 2026-11-11). 공개 OFL 후보의 숫자를 겹쳐 비교해 가장 가까운 것: 숫자 높이는 같고(0.724 대 0.729 em) 숫자 폭이 0.06 em 넓어 크기는 그대로, 굵기 500, 자간 −0.06 em. 글꼴이 안 오면 Novecento Wide Normal로 그린다. Normal 자리(카드 스탯 등)는 지금 그대로 Novecento Wide Normal.
- 이번에 바꾼 곳(공식 그림 HUD): 맹약 원판 수는 Bender 굵게 12.4 → Medium 자리 글꼴 500 **16**(프리팹 크기 — 12.4는 Bender가 커 보여 줄였던 값, 공식 글꼴로는 캡처의 숫자 폭이 16에서 맞음, 관리자 결정 2026-11-11 시안 B), 상세 창 중첩 수·임시 중첩·인원 400 → 500, 위쪽 라운드·LP·처치 수 Bender → Medium 자리 글꼴 500. 상점·라운드 시작 창·보스 준비 창·카드 스탯은 아직 지금 글꼴.
- 2026-11-13 더 바꾼 곳(관리자 보고 「숫자가 아래로 밀림·공용 글꼴」): 상점 비용 숫자·자금(`autochess_shop_cost_item` `text_num`·자금 `coin_num`), 3/3 선발 편성 확정의 「고른 수/한도」(`text_phase_now`·`text_phase_total`), 업적 통계의 트로피·모드별 판 수 — 모두 프리팹의 `DynFontLoader`가 `Novecentowide-Medium`(`tools/local-extract/ui_inspect.py`가 `dynFont=`로 찍음). 자리: 공식 비용 숫자는 마름모 가운데보다 위(EN 22 px·6 위, 규정 20 px·5 위), 규정 자금은 판 가운데보다 4 위(프리팹 99×39 판 기준) — 클라 글꼴의 MiddleCenter 줄은 숫자를 줄 가운데보다 약 0.09 em 아래에 두므로(Novecento Wide의 올림·내림 105·15) 보이는 숫자는 비용 약 4(EN)·3.2(규정) 위, 규정 자금은 그림의 보이는 판(47 중 위 43) 가운데. 우리 줄은 숫자를 0.02 em 아래에 두어 비용 4.4·3.6, 규정 자금 3(120×47로 그리므로) 단위 올린다; 공식 CN 녹화의 자금 숫자가 판 가운데인 것과 맞음. 맹약 자금(EN `coin_num`은 판과 같은 높이)은 높이 그대로. 전에는 Bender 굵게(가짜 굵기)·상자 가운데라, 규정 판(보이는 부분이 위로 치우침)에서 숫자가 내려가 보였다. [추정·화면: 상점 비용 숫자의 공식 자리 — Unity 줄 배치를 글꼴 높이로 계산했고 공식 상점 화면과 나란히 보지 않음] 레벨 숫자·라운드 시작 창·보스 준비 창·카드 스탯은 아직 지금 글꼴(관리자 노트의 공용 글꼴 조사로).
- **2026-11-13 공식 짝이 없는 화면·Bold 자리**(관리자 결정 2026-11-13, 시안을 보고 정함): ① 공식 위수협의에 같은 화면이 없는 우리 화면(통계·로비·설정·채팅·패치 노트·커스텀 규칙·피드백 등)의 숫자도 Medium 자리와 같은 Lexend Exa 500 — 숫자 글꼴 `--font-num`(`css/theme.css`)이 Bender에서 **`'Lexend Exa 500'`**으로 바뀜. 이 이름은 Lexend Exa 파일을 굵기 100–900 전체에 걸쳐 `font-variation-settings: "wght" 500`으로 고정한 글꼴 정의라, 규칙이 700·900을 달라 해도 500으로 그리고 가짜 굵기도 생기지 않는다(시안의 「모두 500」을 규칙마다 고치지 않고 그대로 옮김). Bender는 이 파일이 안 올 때의 대체로만 남는다. 자간은 `.num`과, `--font-num`을 쓰면서 자간을 따로 정하지 않은 규칙 모두 −0.06 em(Lexend 숫자가 Novecento보다 0.06 em 넓음); 자간을 일부러 벌린 라틴 표식(NEW·SELECTED·단축키 등)은 그대로. ② 공식 `Novecentowide-Bold` 자리는 Lexend Exa **700**(Novecento 굵기 사다리에서 Medium ≈ 500, Bold ≈ 700이라 둘의 차이를 그대로 둠): 상점 승급 숫자(`panel_shop_main` `text_num` 50 — 2026-11-19부터 로마 숫자라 Krona One, 아래 2026-11-19 줄), 정산 클리어 라운드(`text_round` 94 — 「/14」와 줄의 ROUNDS는 Medium), 브리핑 준비 완료 수(`text_confirmed_count` 37 — 「/4」 `text_total_count`는 Medium), 규정 연승 배지(`panel_win_streak` `text_streak_count`). 협의 선택(`auto_chess_room_select_state` `text_degree`·`text_desc_*`)과 오퍼레이터 설정(`auto_chess_deploy_*` `select_index`·`text_info`·`txt_assist_info`)의 Bold 자리는 그 화면이 공식 프리팹대로 바뀔 때 같이 따른다(지금 화면은 우리 배치라 ①). ③ `Novecentowide-Normal` 자리는 Novecento Wide Normal, 자간 0: 오퍼레이터 상세의 LV·스탯 다섯·HP(`act3autochess_character_info_subpanel_status` `text_lvl` 54·`text_lvl_prefix`·스탯 21·`text_hp` 22), 상점 「배치 가능 인원」 수(`panel_remaining_available_character` `text_cnt` 18). (2026-11-19 관리자 결정: 승급 상자의 레벨은 로마 숫자 Ⅰ~Ⅵ(`ui/components.js roman`) — 공식 `text_num`은 그림이 아니라 글자이고, 팀원 정보 창·로비의 상점 레벨 그림(`shop_level_n`·`shop_level_icon_n`·`shop_level_tag_n`)은 로마 숫자; 팀원 정보 창의 그림 없는 대체도 로마 숫자.) ④ 상점 승급 숫자가 「LEVEL」 글자에 겹치던 것: 공식(EN 프리팹, 상자 111×175)은 LEVEL 글자가 위에서 51.5, 숫자 줄(Bold 50, MiddleCenter)이 75.5 가운데 — 클라 줄은 숫자를 줄 가운데보다 0.09 em, 웹 줄은 0.02 em 아래에 두므로 우리 줄은 79(`lvcard__frame` 안에서 46), 크기 50(2026-11-19 Krona One으로 47.5·46, 아래 줄). 전에는 Bender 56을 75.5에 두어 숫자 윗부분이 LEVEL에 닿았다. 캔버스·Pixi로 필드에 그리는 숫자(기물 개수·재배치 카운트다운·티어 칩)는 아래 2026-11-16 줄. [추정·화면: Bold 자리의 굵기 700 — 공식 Bold와 나란히 맞춰 보지 않음, 연승 배지 캡처와 눈으로만 비교]
- **2026-11-16 라운드 시작 창과 필드 숫자**(관리자 결정 2026-11-16, 시안 `1 B · 2 B · 3 예 · 4 그대로`):
  ① 라운드 시작 창(`round_start_dialog`)의 라운드 수 `text_round` 40과 획득 수 `group_sources/text_num` 26은 `Novecentowide-Medium` 자리 → Lexend Exa 500·자간 −0.06 em(위 Medium 자리와 같은 규칙, 전에는 Novecento Wide Normal 자간 +0.04 em). 높이: 클라 줄은 Novecento 숫자를 줄 가운데보다 0.09 em, 웹 줄은 Lexend 숫자를 0.02 em 아래에 두어, 글꼴만 바꾸면 숫자가 0.07 em(획득 수 26에서 1.8 단위) 떠서 왼쪽 `round_plus`·`round_sources_icon`보다 올라가 보였다(관리자가 시안에서 본 「+6의 6이 +보다 높음」 — 시안만이 아니라 구현에서도 같음, Novecento Normal은 클라와 같은 0.09 em이라 전에는 맞았음). 두 숫자를 0.07 em 내리고, 프리팹이 묶음(`group_sources`) 가운데에서 재는 더하기(−9.4, −3.6)·자금 그림(−37.7, −1.5)은 그 가운데에 그대로 둔다. 공식 배치에서도 더하기의 가운데는 숫자 가운데보다 약 1.4 단위 아래(숫자 위끝이 더하기보다 3.6 단위 위)라 완전히 같은 높이는 아니다.
  ② 정비 구역 소환물 묶음 개수(`act1autochess_battle_dummy_hud_plugin` `shop_hud/token_bg/token_cnt`): 공식은 숫자 글꼴이 아니라 `NotoSansHans-Medium` 22, 흰색, MiddleCenter, 글은 `AutoChessDummyHud`의 `"X{0}"`(라틴 대문자 X) — 공식 클라에서 확인. 우리: Noto Sans SC 500(게임 페이지가 이미 받는 글꼴; 필드를 열 때 `render/app.js`가 라틴 부분을 미리 받고, 늦게 오면 다시 그림) 흰색 「X{n}」. ③ 바탕은 공식 `token_cnt_bg`(76×31 × 0.75, 장비 막대와 같은 자리 (13, 29), 루트 배율 1.25 — `render/hud-bars.js PREP_TOKEN`), 글은 그 가운데 22 × 0.75 × 1.25 단위; 높이는 티어 칩과 같은 줄 — 프리팹에서 판(29)과 칩 `chess_level_icon`(28.2)이 한 줄이고, 칩은 「전투 화면 UI」 기물 레벨대로 프리팹 128에서 115로 내려와 있으므로 판도 칩 높이 + 0.8 × 1.25 = 116단위(처음 프리팹 높이 129에 두어 칩보다 14단위 떠 보였음, 관리자 화면 확인 2026-11-16 공식 영상 캡처 「X7」이 칩과 같은 높이); 소재는 로컬 추출(`tools/local-extract/extract.py`의 `ui/battlecommon`). 소재가 없는 서버는 전처럼 검은 외곽선 글을 기물 오른쪽 아래에 그린다(글꼴·글은 ②대로). [추정·화면: 판 안 글자의 세로 자리 — Pixi 글 상자 가운데에 맞췄고 공식 화면과 나란히 보지 않음]
  ④ 재배치 카운트다운 숫자와 정비 중 티어 칩 글자는 Bender 그대로: 공식은 카운트다운에 숫자 칸이 없고(「재배치 카운트다운」) 티어 칩 글자는 그림(`autochess_level_N`)에 박혀 있어 대응 글꼴이 없다 — 둘 다 공식 그림이 없는 서버의 대체 그림에서만 보인다. 공식에 대응 글꼴 없음, 관리자 결정 2026-11-16으로 유지.
- **2026-11-19 상점 레벨 로마 숫자 글꼴**(관리자 결정 2026-11-19): 승급 상자 레벨(`lvcard__num`, 로마 숫자 Ⅰ~Ⅵ)과 팀원 정보 창의 그림 없는 레벨 대체(`.pdetail__shop`)는 **Krona One**(SIL OFL 1.1, Reserved Font Name 「Krona」 — 이름을 그대로 쓰므로 글꼴 자료는 고치지 않는다: WOFF2는 표를 그대로 담는 변환, google/fonts 같은 커밋 고정, `tools/assets/fonts.mjs`). 까닭: 공식 로마 숫자 그림(`shop_level_n`·`shop_level_icon_n`)의 I는 세리프 없는 막대인데 Lexend Exa의 대문자 I는 위아래 가로대가 있어 「Ⅲ」이 「工」 줄로 보였다. OFL 후보 11개를 공식 그림과 획/높이·Ⅱ 틈·폭/높이 일곱 비율로 견줘 Krona One이 가장 가깝다(모두 공식 ±10 % 안, 자간 0 그대로). Krona One은 굵기가 400 하나라 400·자간 0, 대문자 높이 0.763 em(Novecento 0.70)이라 크기 46이 공식 50의 숫자 높이, 줄은 프레임 안 46 → 47.5(Krona One 줄이 대문자를 Lexend보다 1.5 위에 두어 — 데스크톱·휴대폰 승급 상자에서 잼, 숫자 자리는 전과 같음). 대체 상점 표시(`game-shop.css`)는 0.66 → 0.6 rem, 팀원 정보 창 대체는 22 → 20. 아라비아 숫자는 그대로 Lexend Exa. [추정·화면: 공식 Novecento Wide Bold 로마 숫자와 나란히 보지 않음 — 같은 시즌의 공식 로마 숫자 그림과만 견줌] 같은 날 늘 글자로 보이는 우리 화면의 티어 로마 숫자도 같은 글꼴(관리자 결정 2026-11-19): 오퍼레이터 설정의 티어 거르기 단추·티어 막대, S.W.E.E.P. 보고서 오퍼레이터 티어(2026-12-22부터 그 칸은 `ChessIcon`의 티어 그림), 커스텀 규칙의 계급 줄, 디버그 콘솔의 티어 표시 — 한 부품 `ui/components.js Roman`(`css/theme.css .roman`: Krona One 400, 칸 크기의 0.92 em, 자간 0). 공식 그림이 있고 글자는 그 대체일 뿐인 곳(티어 칩·필드 티어 칩·오퍼레이터 설정 티어 표식·선발 꼬리표와 문양·규정 맹약 단계)은 그대로(보류).
- 시험: `test/ui/hud-number-font.test.js`(2026-11-13 자리 포함; 숫자 글꼴·Bold·Normal 자리·승급 숫자 높이는 「the numeral face」), `test/ui/official-ui-gaps.test.js`(원판 수 16), `test/stats-template-assets.test.js`(업적 창 숫자 규칙 9개), 라운드 시작 창은 같은 파일 「the round-start banner」, 소환물 묶음 개수는 `test/render/unitview.test.js` 「hand token stack count」.

## 규정 액티브 전략 — 초상·클릭·드래그 (2026-11-12, 공식 CN 화면 3장, 관리자 결정)

- 서버 쪽은 `server/match/match/bandSkill.js`(`g.bandSkill`, 보기 `m.private.bandSkill`), 규칙은 [sim.md](sim.md) 「규정 전략」 「액티브 지령 사용」. 화면은 `ui/bandSkill.js`.
- **공식 클라에서 확인**(CN 전투 HUD 번들의 `autochess_hud_panel` `panel_skill`): 지령 초상 `skill_view`(160×100)는 오른쪽 끝, 정비 중에는 위(`skill_layout_prepare`), 전투 중에는 아래(`skill_layout_battle`, 아래에서 180). 둥근 초상(바탕 원 79, 아이콘 85를 원으로 가림), 왼쪽으로 뻗은 막대(168×60) 위 🔍 + 「查看」, 초상 위 비용 원(`group_cost`), 아래 횟수 알약(`group_counter`: 자물쇠 `ic_skill_lock` / 시계 `ic_skill_cooldown` + 숫자), 테두리 셋(`variant_active`·`variant_passive`·`variant_invalid`), 누르는 곳 둘(`btn_active_no_target` 클릭 지령, `active_target_trigger` 드래그 시작). 설명 창 `autochess_hud_skill_detail_dialog`(폭 375, 초상 왼쪽: 전략 이름 · 줄 · 스킬 설명). 드래그 위젯 `autochess_skill_drag_widget`: 초상에서 포인터까지 청록 띠 + 점 무늬 + 화살촉(촉이 포인터), 위 가운데 안내 칸 `drag_tip`.
- **공식 화면**(관리자가 준 CN 「绝境模拟」 3장, 2026-11-12): 드래그 중 안내 「请指向 战场或整备区的干员」(강조 청록) — 「내 오퍼레이터」 대상은 전장 위와 정비 구역 기물 둘 다. 강조는 **가리킨 대상 하나의 발밑 타일만** 밝게 빛나고 다른 대상은 그대로. 비용 0인 지령은 위 숫자 원이 없다(비용 5인 지령은 「5」, 같은 지령이 우르수스를 사서 내려가면 「1」). 전투 중에는 초상이 오른쪽 아래 자금 숫자 위로 내려가고 테두리가 흐리다. 이름표는 없다. 전투 자리는 공식 HUD 테마에서도 프리팹 값(초상 칸 가운데가 아래에서 180, 아래 끝 130 단위)이다 — 코스트 표시 위에 얹던 `calc(2.3rem + .95rem)`은 공식 CN 규정 보스전 화면(2026-11-27)보다 약 125 px 높아 순위 창과 겹쳐 뺐다.
- 구현: 정비 중 자리는 효과 아이콘 열이 있던 자리(준비 인원 줄 아래)이고 효과 열은 그 아래로 내려간다(`.gm.has-bskill`). 클릭 지령은 초상을 누르면 바로 쓴다(확인 없음, 관리자 결정 2026-11-12). 드래그 지령은 초상에서 끌기 시작(8 px), 대상 판정은 기물 끌기와 같은 판정(`view.pickAt` → render/app.js `pieceAt`·`pickBoardTile`) — 기물은 `m.private`의 `board`·`hand`에 있는 것만(필터 `CHAR`면 오퍼레이터만), 보급센터 카드는 `.shopbar__cards [data-slot]`(보상 카드 줄 아님, 칸 종류 `EQUIP`/`CHAR`), 지형 칸은 전장 칸. 가리킨 대상의 타일만 흰빛(`BAND_SKILL_HL`, 묶음 `bandSkill`), 보급센터 카드는 흰 테두리. **지형 칸 지령**(님프 「붕괴의 영역」·보물 사냥꾼 「宝藏探机」)만은 끌기를 시작할 때 쓸 수 있는 칸 전부를 소환물 배치 끌기와 같은 모양(`'legal'` — 3D 보드는 배치 칸 덧그림, 2D 대체 화면은 같은 칸 색)으로 칠하고, 가리킨 칸은 그 위에 흰빛; 칠하지 않은 칸은 대상이 아니다(관리자 결정 2026-11-13 — 오퍼레이터·보급센터 대상은 공식 화면대로 가리킨 것만). 칸 목록은 서버 판정 `_bandSkillTile`(지상 통행, 켜진 장애 장치 없음 — 기물이 있어도 됨; `PASSABLE_AND_BUILDABLE`은 배치 가능·빈칸·보물 상자 없음)을 브라우저가 같은 입력으로 따라 한 것(`gameLogic/placement.js bandSkillTiles`, 시험이 모든 맵·두 필터·보스 필드 양쪽에서 서버와 같은지 본다). 대상 위에서 놓으면 `g.bandSkill`, 다른 곳에서 놓거나 Esc면 취소. 못 쓰는 지령(쿨·다 씀·자금 부족·잠김·준비 완료 뒤·전투 중)은 테두리가 흐리거나(잠김은 회색) 누르면 설명이 열린다. 비용이 자금보다 크면 비용 숫자가 빨강, 남은 횟수 0은 빨강.
- 폰: 대상은 손가락 바로 밑(띄움 없음, 이름표 없음 — 관리자 결정 2026-11-12). 초상의 `touch-action: none`이 css/devices.css의 `[role="button"] { touch-action: manipulation }`에 지면 첫 이동에서 브라우저가 터치를 가져가 `pointercancel`이 난다(선택자를 한 단계 높임).
- 효과 아이콘 열은 공식에 없는 우리 기능이라 폰에서는 「EFFECTS n」 단추로 접혔다가, 같은 날 두 시즌 모두 공식 규정 HUD의 강화 효과 단추로 바뀌었다(아래 「규정 HUD 새 요소」).
- [ASSUMED·화면] 안내 문구 셋 — 보급센터 오퍼레이터·보급센터 장비·지형 칸(표의 `targetTip` 키만 있고 글은 클라 문자열): 「请指向调度中心的干员」·「请指向调度中心的装备」·「请指向战场的可用地块」로 우리가 씀. 지형 칸 지령에서 공식이 어느 칸을 쓸 수 있게 보이는지도 공식 화면 전 — 지금은 위의 「쓸 수 있는 칸 전부」(관리자 결정 2026-11-13, 공식 화면이 다르면 그쪽으로).
- **패시브 전략·진행·맹약 방향**(관리자 결정 2026-11-12): 공식 초상에는 패시브 테두리 `variant_passive`가 있어, 액티브 지령이 없는 규정 전략도 같은 초상을 띄운다(어두운 청록 테두리, 끌기·사용 없음, 누르면 설명만). 서버는 그때도 `m.private.bandSkill`을 보낸다(`_bandPassiveView`: `usable` false, `blocked` `'passive'`; 단계 표가 없는 기본 시즌은 null). 표의 `showTag`가 `value_target`인 단계는 진행 `tag {value, target}`(`server/sim/content/bands/progress.js` — 각 전략 처리기의 카운터를 읽기만 함): 나란투야 얻은 【사르곤】 수/3, 락락 산 【빅토리아】 수/3, 무에나 이번 라운드 자금/3, 피구리노 이번 라운드 수동 갱신/1, 키아베 갱신/4, 그리고 문구에 「{@tag}」 자리가 없는 시우루스·샤마르·리프레사는 이번 라운드 「라운드마다 첫 ○○」 횟수/1. 다음 단계가 있는 단계는 해제 진행 `unlock`(라운드·보급센터 레벨·사용한 자금·맹약 인원). 보이는 곳: 진행은 **초상 알약과 문구 둘 다** — 알약에 「값/목표」(잠긴 단계는 자물쇠 뒤에, 액티브 단계는 남은 횟수 그대로), 문구의 「{@tag}」·「{@unlock}」 자리에 「(값/목표)」 강조. 단계가 오르는 패시브(와파린 집중 케어 1·2·3단계)의 단계는 **문구에만**(알약 없음). [ASSUMED·화면] 공식이 이 값을 어디에 어떤 꼴로 띄우는지는 표에 없다(값/목표를 알약·문구 자리에 — 관리자 결정 2026-11-12).
- 맹약 방향을 바꾸는 전략(`auto_chess_effect_replace` — 나란투야·쉐라·피구리노·플레임테일·왕, 전투가 그 방향을 돌리는 것만: `_bandBondSwaps`, 서버 `bondSwaps {bondId: effectId}`)을 든 플레이어의 맹약 창은 그 방향 효과(`effects.json`의 이름·문구, `bondStrip.js swappedBond`)를 보이고, 문구 위에 「⇄ 전략 「…」: 이 맹약은 다른 방향 효과로 적용」 한 줄(관리자 결정 2026-11-12). 관전 중인 팀원의 창은 그 팀원의 전략을 모르므로 바꾸지 않는다.
- **지령 변경**(更换指令 — 전략 '추종자들' 「의뢰가 잔뜩!」·투기 주사위, 서버 규칙은 [sim.md](sim.md) 「규정 전략」 「지령 바꾸기」; 관리자 결정 2026-11-12, 시안 A): 개인 선택 `m.private.personalChoice`의 `kind` `'bandSkill'`은 교편 창이 아니라 자기 화면이다(`gameLogic/draft.js normalizePersonalChoice` → `family` `'command'`, `ui/choiceOverlay.js`). 공식 클라에서 확인: CN에 이 선택만의 창은 없고 공용 선택 창 `autochess_battle_effect_choose_panel`과 공용 카드 `card_small_item`(위 가운데 비용 칸 `group_cost`, 아이콘 칸 86, 이름, 설명)뿐이다. 우리: 제목 「更换指令 | 请选择一项指令」, 아래 줄에 연 것(투기 주사위 = 장비 이름, 의뢰가 잔뜩! = 자기 전략 이름)과 「被动效果保留」, 카드 위에 **바뀔 지금 지령**(받은 지령 — 패시브 지령도, 관리자 결정 2026-11-15 —, 없으면 자기 전략의 액티브 단계; 자기 전략이 패시브이고 받은 지령이 없으면 「当前没有指令」 — 관리자 결정 2026-11-12 「넣기」). 패시브 지령 카드는 비용 칸이 없다(서버 `cost` null). 카드는 공식 카드 그대로 아이콘 칸에 전략 초상(청록 테두리), 이름 = 지령 이름, 그 아래 「전략 이름 · n/m阶段」(단계가 둘 이상일 때), 위 가운데 비용 칸에 지령 비용(금색 알약 — `cost_bg_1` 그림은 안 뽑아 CSS), 설명은 단계 문구에서 맨 앞 「【이름】」 줄을 뺀 것. 고르기·자동 선택·준비 막기는 교편과 같다. 고른 뒤 HUD 초상·이름·설명은 받은 전략의 것(`m.private.bandSkill.commandBandId`). [ASSUMED·화면] 공식 화면에서 이 선택 카드에 무엇이 들어가는지는 못 봄(위 배치는 공용 카드 칸에 맞춘 우리 읽기).
- 아직 아님: 공식 그림(테두리·막대·화살표 스프라이트를 그대로 쓰는 것 — 관리자 결정 2026-11-11 후순위), 단계가 오를 때·쓸 때의 연출(`unlock_anim`·`activate_anim`), 다음 전투 표식 이펙트(`m.private.bandSkill.marks`).
- 시험: `test/ui/band-skill.test.js`, `test/ui/band-command-choice.test.js`(지령 변경 화면·HUD), `test/content/band_progress_act3.test.js`(진행 값은 실제 구매·갱신·판매로 — 카운터 이름이 바뀌면 실패).

## 규정 HUD 새 요소 — 강화 효과 단추·완벽 연승·보스 피해 순위·맹약 단계 (2026-11-12, 공식 CN 화면, 관리자 결정)

CN 11-01부터 들어온 전투 HUD 요소 넷(EN 10-14 클라에는 없음). 공식 클라에서 확인: CN 전투 HUD 번들의 `autochess_hud_panel`·`autochess_hud_buff_dialog`·`autochess_hud_buff_item`·`autochess_hud_bond_item`·`boss_damage_stats_panel`·`boss_damage_stats_item`, 기본 테마(`ac_n_initial`)의 `panel_win_streak`·`panel_boss_damage`, 활동 표 `autoChessData.constData`·`bossDamageStatsStyleList`·`skinEffectPreviewDict`.

- **강화 효과 단추·목록 창**(`ui/effectsList.js BuffButton`, 관리자 결정 2026-11-12: **두 시즌 모두** — 오른쪽 효과 아이콘 열을 없앰): 🔍(시뮬레이션 정보) 바로 왼쪽(`btn_check_buff`, 🔍 중심에서 90 왼쪽, 같은 90×55 칸), 테마 그림 `buff_btn_clickable` 59×37(6 위) + 효과 수(19, #03FBB9), 펼치면 `buff_btn_opened` + 수 #02140F. 누르면 아래에 목록 창(417 폭, 최대 410 높이, 넘치면 스크롤, 바탕 `bg_player_info`) — 줄마다 아이콘 바탕(76×75) + 아이콘 · 이름(20) · 설명(16, 흰 60%). 종류·남은 횟수(현상금의 「남은 작전 N」)는 이름 옆 작은 글씨로 우리가 더함. 목록은 `m.private.effects`(관전 중에는 그 팀원의 것). 맹약 하반기는 공식 HUD에 이 단추가 없어 규정 기본 테마 그림을 빌려 쓴다(`buffBtnSprite`: 시즌 테마 그림 → 규정 `season/act3autochess/skin`, 관리자 결정 2026-11-19); 로컬 추출물이 없는 서버는 같은 자리에 우리 모양 단추. [ASSUMED·화면] 효과가 없으면 단추를 숨김(13라운드 공식 화면에 단추가 없음 — 비었을 때만인지는 못 봄). [ASSUMED·CN] 어떤 효과가 목록에 드는지는 CN 코드라, 우리 효과 목록 그대로.
  - 설명 글의 언어: 서버는 기록의 중국어 글을 그대로 보내고, 화면(`effectsList.js effectDesc`)이 그 기록의 현지어 글로 바꾼다. 기록은 항목의 `effectId`(효과 `data.effectId`, `player/views.js effectsView`)·`id`·`iconId` 차례로 찾는다 — 결정(机变) 카드 항목은 `id`가 `<카드>#<번호>`, 아이콘이 카드 종류 그림(`icon_team_buff`·`icon_player_buff`…)이라 둘 다 기록이 아니어서, `effectId` 전에는 팀 버프 「치유」(`allybuff_select_11`) 같은 카드 글이 한국어에서도 중국어로 보였다(관리자 제보 2026-11-16). 관전 중인 전투의 목록(`battle/observe.js spectateEffects`)도 같은 `data.effectId`로 이름·글·아이콘을 찾는다. 재발 방지: `test/i18n-server.test.js` 「every 机变 card's effect entry」(모든 카드를 실제 대전에서 고른 뒤 한국어 목록에 한자가 없는지).
- **완벽 연승 배지**(`ui/avatarBadges.js`, 규정만): 표 `playerAvatarWinStreakThresholds` [3, 5] — 3·4는 노란 삼각(`win_streak_1_base`, 수 검정), 5 이상은 별(`win_streak_2_base`, 수 #F68A25), 왼쪽 팀 목록 초상의 오른쪽 위. 수(`text_streak_count`)는 삼각에서 바탕 가운데(pos 0, 0), 별에서 68×68 바탕 가운데보다 3.2 위(pos 0, 3.2) — 두 그림 모두 모양이 바탕 가운데에 그려져 있다. 테마 그림이 없을 때의 CSS 삼각·별만 수를 그 모양의 무게중심까지 내린다(전에는 그림이 있을 때도 이 내림이 남아 별의 수가 아래로 치우쳤다, 관리자 제보 2026-12-12). 세는 것은 테마 효과 목록 이름 「完美连胜」대로 **완벽 작전(누수 없음)이 이어진 라운드 수**(공식 화면 두 장의 4 삼각·5 별과 맞음; 관리자 2026-11-11 「배지는 연승」). 서버 `PlayerState.winStreak`(정산 `settle.js`에서 자기 전투가 완벽이면 +1, 센 누수가 있으면 0) → `m.public players[].winStreak`(1 이상일 때만, 표에 문턱이 있는 시즌만). 보스전(최후 공세·숨은 핵)은 연승을 더하지도 끊지도 않는다 — 정산 `settle.js`를 타지 않음(공식 규정 녹화 BV13LWM6BEvY와 같음, upstream `98c54d37`이 같은 녹화로 확인).
- **보스 피해**(규정만, 순위 창은 맹약 하반기도 — 아래): 보스 라운드 동안 각 초상이 그 플레이어의 리더 피해 몫으로 빛남 — 표 `playerAvatarBossDamageThresholds` [0.2, 0.5, 0.8](방송 「…超过20%/50%/80%!」와 같은 몫, `SharedBossPool.byPlayer`) 1·2·3단계: `scan_light` #FFC500 69 % / #FFAE51 55 % / #FF9A5E에 `damage_fx_middle_light`, 3단계는 `damage_fx_frame_cross` 틀(81.54 ↔ 88, 0.75초 맥동)과 위아래 `damage_fx_dec`. 움직임은 단계 클립(`autochess_player_damage_rank_1|2|3`, 6초 반복)대로: 스캔 상자(80.04×82.48)와 가로줄(162.69×25.5, #f3ad71 78 %, 폭 155–198로 떨림)이 **처음 3초 동안 함께 초상 위 30.2에서 아래 32.5로 내려가고**, 알파는 1단계 0.083–0.833초에 들어와 2.2–2.9초에 빠짐, 2·3단계 0.233–0.983 / 2.017–2.717초, 나머지 3초는 아무것도 움직이지 않음. 스캔 상자는 재질 `damage_rank_scan_light`가 그림 `damage_fx_scan_light`(위로 흐르는 주사선, 밝은 주황·붉은 왼쪽·오른쪽 가장자리 — 사용자가 본 「붉은 세로줄」)를 첫째 디졸브 `img_uifx_basicmask_09`(위아래가 어두운 띠)로 가린 모양 — 재질과 두 디졸브 텍스처를 읽어 확인(2026-11-27): 클립·재질 어디에도 왼쪽 → 오른쪽 움직임은 없다. 둘째 디졸브(`img_ui_fx_flow_soft_01`, 가로 0.05·세로 2.31 타일, V −1.1/초)는 그리지 않음 [추정·엔진: 디졸브의 정확한 가장자리 — 띠는 CSS 그라데이션]. 그림은 `season_ui.py`가 테마 재질의 스프라이트 아닌 텍스처도 `skin`으로 뽑음. 몫의 숫자는 아래 「규정 아바타 말풍선」의 보스 타격 말풍선이 단계마다 한 번 보인다(관리자 결정 2026-11-27 — 그 전에는 내 초상 옆 「✗ n%」가 보스 라운드 내내). 오른쪽 가운데 순위 창(`boss_damage_stats_panel`): **경기 전체에서 리더에게 피해를 가장 많이 준 오퍼레이터 3**을 줄마다 — 그 플레이어 이름(내 줄 #5AF2C2, 남의 줄 #F0F0F0) · 그 오퍼레이터의 칼 아이콘 n% · 초상과 등급(모양은 아래 「순위 창의 그림」). 나도 들고, 한 플레이어가 두 줄을 가질 수 있다(관리자 결정 2026-11-15: 공식 규정 녹화 BV13LWM6BEvY 1판 46:05의 세 줄 「明久 22% / Lyncis 6% / 明久 4%」 — 그 전의 「나 밖 플레이어별 줄 + 그 플레이어의 1위 기물」을 바꿈; upstream `a7c0dcea`·`f772ae6b`와 같은 결론, 화면은 우리 창 그대로 = 사용자가 고른 시안 A). n%는 그 오퍼레이터 피해 ÷ 리더 풀 최대 HP(녹화의 줄이 전투 중 늘기만 하고 셋의 합이 100에 한참 못 미침), 정수 내림, 줄에 든 오퍼레이터는 1 % 이상 [추정·화면: 공식의 반올림 방식]. 위 「숨김/표시」 단추, 보스전 시작 `bossDamageStatsShowDelayTime` 5초 뒤에 뜸. 서버 `m.public players[].bossPct`(몫, 정수 % 내림 — 20 %에 닿을 때 빛이 켜짐)와 `m.public.leaderTop`(`[{pid, chess, pct, diy?, standInFor?}]` 최대 3, `views.js _leaderTopView`). 선발 칸의 줄은 그 플레이어가 고른 오퍼레이터(`diy`), 대체 오퍼레이터의 줄은 대체 표시(`standInFor`)를 결산 줄(`unitTally.js rowOf`)처럼 함께 싣고, 창은 결산 화면과 같은 `FieldedThumb`(`ui/gameComponents.js`)로 그린다 — 기물 id만 보내던 때는 선발 칸 기록(그림 없음)의 첫 글자 「선」만 보였다(관리자 제보 2026-11-24). 재발 방지: `test/match/avatar-badges.test.js`·`test/ui/diy-ui.test.js`. 오퍼레이터별 피해는 전투가 셈(`spec.js bossTopUnits`: 플레이어마다 전체 리더 피해 `s`와 상위 3 기물 `r`, 소환물 피해는 보드 기물에, 결산 차트와 같은 방식) — 브라우저 전투는 보고 `b.progress`의 `top`(바뀔 때만 보냄, 4 Hz 보고에 덧붙임), 서버 전투는 그 전투에서 바로. 서버는 한 플레이어의 줄들을 풀이 그 플레이어에게 인정한 피해(`SharedBossPool.byPlayer`)를 넘지 않게 줄인다(보고는 피해를 나눌 뿐 더하지 못함). 같은 값이면 앞 좌석, 그다음 그 플레이어 안의 순서. 살아 있는 플레이어만. 표 `bossDamageStatsStyleList`(30 / 60 / 100 → `bg_1~3`)는 줄 꾸밈 단계의 **위쪽 끝**이다: 30 %까지 1단계, 60 %까지 2단계, 그 위 3단계(`rowStyleOf`).
  - **순위 창의 그림**(2026-12-27, 관리자 결정: 공식 프리팹대로): 공식 프리팹 `boss_damage_stats_panel`·`boss_damage_stats_item`의 그림과 배치. 줄 238×75, 간격 4. 퍼센트는 `icon_damage`(칼) + 숫자 18 + `icon_percent`이고 초상 왼쪽 칸 가운데에 놓인다. 초상은 바탕 #151515, 틀 `char_avatar_frame` #5B5B5B, 정예면 틀 #F68E1E와 아래쪽 `char_avatar_gold_gradient`(상태 `NORMAL`/`GOLD`), 왼쪽 아래 등급은 `common_chess_level`의 `img_chess_level_N`(37×37, 0.5배; 상점의 테두리 있는 등급 그림과 다름). 이름 색은 상태 `SELF` #5AF2C2 / `OTHER` #F0F0F0 — `SELF`를 화면 주인으로 봄 [추정·CN]. 퍼센트 뒤 빛은 단계마다 `group_ranks/rank_N` 하나만 켜진다: 1단계 주황 빛, 2단계 붉은 빛과 양옆으로 흐르는 삼각, 3단계 더 진한 빛·삼각과 `high_damage_dec`. 근거: 프리팹의 상태 목록, 공식 CN 규정 보스전 화면에서 4 %·2 % 줄은 주황 빛, 43 % 줄은 붉은 빛(그 전에는 30을 아래쪽 끝으로 읽어 30 % 아래 줄에 꾸밈이 없었다). 정확히 30·60 %인 줄이 어느 단계인지는 [추정·화면]. 빛은 파티클을 CSS 애니메이션으로 옮긴 것이다(동시에 떠 있는 수 = 초당 수 × 평균 수명, 자리는 고정).
    「숨김/표시」는 창을 접는 공식 클립(`autochess_battle_operator_damage_rank_show_switch`, 0.5초)대로 목록이 오른쪽으로 102 가며 사라지고, 화살표가 뒤집히고, 단추 바탕이 검게 되며 칼 아이콘이 나온다. 단추는 제자리에 있다(그 전에는 접으면 세로 가운데로 옮겨 갔다).
    크기는 단위 `--bu`(.0096rem, 휴대폰 .009rem) 하나로 정해지며 공식의 약 3분의 2다(1080p에서 0.96 px, 공식 화면은 1.443 px): 공식 크기면 「숨김」이 우리 라운드 대미지 단추와 겹친다. 크기와 자리는 지금대로 두고, 필요하면 나중에 조절한다(관리자 결정 2026-12-27). 그림은 `season_ui.py` 묶음 `bossrank`(`--only bossrank`로 이것만 뽑음)이고 맹약 하반기도 같은 그림을 쓴다. 하나라도 없으면 같은 자리·크기의 CSS 모양. 시험: `test/match/avatar-badges.test.js`(단계), `test/ui/season-art.test.js`(그림 묶음).
  - **맹약 하반기에도 순위 창**(관리자 결정 2026-11-27, 공식 맹약 HUD에는 없음): 같은 창·같은 줄 규칙으로 보스 라운드에 뜬다. 맹약 표에는 순위 상수가 없어 생성기가 규정의 생성된 설정(`data/seasons/act3autochess/config.json`)에서 줄 꾸밈 단계와 지연 두 값을 빌려 맹약 `config.constants`에 넣고(`tools/build-data.mjs borrowedBossListConstants`, 없으면 멈춤), 창과 서버(`_leaderTopView`)는 `bossDamageRowThresholds`가 있으면 켠다. 초상은 그 판 시즌의 기물 자료로 그린다. 초상 빛·완벽 연승 배지는 규정만(`bossDamageThresholds`·`winStreakThresholds`는 맹약 표에 없음). 규정 표의 값이 바뀌면 기본 시즌도 다시 생성한다 — 두 시즌의 값이 다르면 `test/match/avatar-badges.test.js`가 실패한다. 휴대폰 가로(높이 600 미만, 터치)에서는 창을 오른쪽 위 「전투 포기」 단추 아래(`top: calc(2.2rem + 8px)`)에 두고 — 1.25rem일 때 그 단추가 첫 줄을 가렸고, 2.1rem일 때는 「숨김」이 단추 아래 4 px와 그 44 px 터치 영역 안에 들었다(관리자 제보 2026-11-27) —, 「숨김/표시」 단추의 44 px 터치 영역은 아래로만 자란다(`devices.css .bdmg`, 위로 자라면 전투 포기의 누름을 빼앗음). 두 시즌 같은 CSS. 확인 2026-11-27: `tools/ui-check.mjs measure`, 모의 화면 최종 공세 1600×900·844×390 터치, 종료 0.
- **맹약 단계 Ⅰ·Ⅱ·Ⅲ**(`bondStrip.js bondPhaseOf`, 시즌 스위치 `bondPhase` — 규정만, 관리자 결정 2026-11-12): 켜진 맹약 원판 위(`img_level` 24×24, 그림 `bondphaseicon/bond_level_N`)에 단계, 맹약 창의 인원 알약 뒤에 「단계 Ⅱ」(`bond_phase/phase_text`). 단계는 공식 표 `effectDescParamDataDict[효과]`의 `phaseType`과 `bondPhaseCountList`가 정한다(2026-11-22, 생성기가 읽어 `bonds.json`·`effects.json` `phase`): `PEOPLE_COUNT`는 인원, `STACK_COUNT`는 중첩이 목록의 값 중 몇 개에 닿았는지가 단계이고, `NONE`(독행·조화·협동방어)은 표시가 없다. 중첩으로 세는 맹약은 부가 맹약 여섯: 기민·신속 [0, 40], 기적·투자자 [0, 100], 기습 [0, 50], 예견 [80, 150] — 0부터 있는 맹약은 켜지면 바로 Ⅰ. 나머지 맹약은 모두 인원이고 목록이 문턱과 같다. 밴드 스킬로 방향이 바뀐 맹약은 바뀐 효과의 목록(염국 다른 방향 [3, 6, 9]); 팀원의 방향 전환은 서버가 보내지 않아 팀원 맹약 띠는 맹약 자체의 것. 공식 CN 화면: 우르수스 [3, 6] 6·8명 Ⅱ, 궁극기 [2, 5] Ⅱ·Ⅰ, 아케인 [2, 3] Ⅰ, 고수 Ⅰ, 독행 없음, 꺼진 맹약은 없음(2026-11-12); 예견 12중첩 없음·999중첩 Ⅱ, 기적 267중첩 Ⅱ, 투자자 382중첩 Ⅱ, 기민·기적 중첩 따라 표시(관리자 확인 2026-11-22). 전에는 「문턱이 둘 이상인 맹약의 도달 문턱 수」로 읽어 중첩으로 세는 여섯에 표시가 없었다. 재발 방지: 원인 제거 — `tools/build-data.mjs effectPhase`가 표를 읽고 모르는 `phaseType`에서 멈춤, `test/match/avatar-badges.test.js` 「规程 bond phase」.
- 테마 그림은 시즌 그림(`seasonSkin/*`, `bondPhaseIcon/*`)에서 찾고, 없으면 CSS 모양(삼각·별·빛 테두리·글자 Ⅱ).
- 네트워크: `bossPct`는 `m.public` 행 델타로, `leaderTop`은 맨 위 필드로(보스 라운드 ~1 Hz, 바뀐 필드만), `top`은 바뀔 때만 — 플레이어마다 수 몇 개. 따로 줄일 것 없음(관리자 요청으로 검토 2026-11-12). 이 판 전의 페이지가 보내는 `top`(chess id 하나)은 받되 버린다(그 `b.progress`가 거절되지 않게).
- 시험: `test/match/avatar-badges.test.js`(표 상수, 실제 경기 경로로 연승 세기·초기화, 보스 몫 내림·리더 순위 3줄(인정 피해로 줄이기·1 % 아래·살아 있는 플레이어·맹약 하반기는 순위만, 실제 경기 경로로 두 시즌), 소환물 귀속·상위 3 기물, `b.progress top` 검사, 화면 단계·맹약 단계).

## 규정 아바타 말풍선 (2026-11-27, 관리자 결정)

규정에서는 한 플레이어의 소식을 방송 띠(`ui/ticker.js`) 대신 왼쪽 목록의 그 플레이어 초상 오른쪽 말풍선으로 2.5초 한 번 보인다 — 공식 `player_status_item`의 `bubble_cont`와 말풍선 프리팹(공식 CN `autochessbattle.ab`, 사용자가 본 공식 화면: 탈락 이모티콘). 시즌 스위치 `avatarBubbles`(`shared/seasons.js`, 규정만), 구현 `public/js/ui/statusBubbles.js`, CSS `css/hud-art.css` 「규정 아바타 말풍선」.

- **다섯 가지**: 완벽 작전(`PERFECT_BATTLE` → `player_status_perfect_battle_bubble`), 정예 기물(`GOLDEN_CHAR` → `_golden_char_bubble`: 합치기 화살표 셋이 모인 뒤 그 오퍼레이터 초상 — 선발·보충 대리는 결산·순위 창처럼 고른 오퍼레이터·대체 그림, `PlayerState.fieldedAs`), 상점 레벨(`SHOP_LEVEL` → `_shop_level_bubble`, 새 레벨 숫자 15 #6fe6ca), 탈락(우리 줄 `PLAYER_OUT` → `_dead_bubble`), 보스 타격(`BOSS_HIT` → `_boss_hit_bubble` / `autochess_system_emoji_damage_1|2|3`: ✗ 20 / 50 / 80 % — 넘은 단계의 값, 8인은 줄인 단계 값). 보스 타격은 단계를 넘은 **모든 플레이어**에게(사용자가 본 공식 영상: 팀원이 먼저 20 %를 넘으면 그 사람에게도 떴음).
- **띠에서 뺌**: 그 다섯과 중도 퇴장 줄(`PLAYER_LEFT` — 나간 자리는 카드의 `mask_quit`이 말함). `CHAR_DAMAGE`·`CHAR_GIFT`·나머지 우리 줄은 띠에 남는다. 말풍선은 목록이 보일 때(플레이어 둘 이상 — 1인은 목록을 숨김)와 말풍선 그림이 있을 때만이고, 아니면 띠가 모든 줄을 그대로 보인다.
- **크기·시간**: 말풍선 루트 112×100을 초상(80) 왼쪽 위 (69, −8)에(`player_status_item`·말풍선 layout, 1280×720), 안쪽 부품은 각 layout 상자, 시간은 말풍선 클립(알파 0.167초에 들어와 2.0초까지, 2.5초에 0; 얼굴 1.252 → 1, 정예 화살표 0.48초에 초상으로, 상점 아이콘 1.3 → 1, 탈락 눈 세 번 깜빡임·입 0.5초마다). 그림 `season/act3autochess/statusbubble`(`season_ui.py` `statusbubble`). 말풍선은 우리 목록의 HP·상태 칸 위를 2.5초 덮는다(공식 목록엔 그 칸이 없음).
- **서버가 싣는 것**: 정예 줄에 `chess`와 `diy`/`standInFor`, 보스 타격 줄에 `step`·`pct`, 탈락·퇴장 줄에 `playerId`와 종류(`tickerText`의 `type`), 완벽 작전 줄(규정 표에만 있는 방송 — 맹약 판은 보내지 않음).
- **완벽 작전은 매 판, 그 플레이어의 전투가 끝날 때**(관리자 2026-11-27, 공식 게임에서): 정산 때가 아니라 그 플레이어 필드의 결과가 나오는 순간 — 서버 전투는 `FieldRunner._ended`, 브라우저 전투는 `_fieldDone`이 `Match.fieldEnded`(`settle.js`)를 부른다. 셈하는 누수가 없을 때(정산의 완벽 연승과 같은 판정), 일반 라운드(`COMBAT`)만.
- **소리**(관리자 요청 2026-11-27 — 공식 영상에서 상점 레벨·정예화 말풍선마다 소리가 남): 말풍선이 뜰 때 그 말풍선의 소리를 한 번, 모든 플레이어의 것에 낸다. 방송 띠의 알림음(`ui.ON_ACT1AUTOCHESS_BROADCASTHINT`)은 말풍선으로 옮긴 줄에는 나지 않는다(띠에 그 줄이 없음). 어느 소리인지는 `docs/rules/audio.md` 「규정 아바타 말풍선 소리」.
- [추정·CN] 한 플레이어의 말풍선이 겹치면 차례로 2.5초씩, 같은 판의 새 보스 타격 단계가 차례를 기다리는 이전 단계를 대신하고 판이 바뀌면 남은 보스 타격 말풍선은 버림. 감정 표현 말풍선과 같은 자리에 겹치면 이 말풍선이 위.

재발 방지: `test/ui/status-bubbles.test.js`(규정 실제 판 경로의 완벽 작전 — 서버·브라우저 전투 둘 다 그 필드가 끝날 때, 정산 전 —·탈락·퇴장 줄, 맹약은 없음, 차례), `test/match/bosshit-ticker.test.js`(단계·퍼센트), `test/match/standin-ownership.test.js`(정예 줄의 기물·대체).

## 규칙 모드 — 임계 (2026-12-22, 관리자 결정 2026-12-21)
- 공식에 없는 단계식 상위 난이도(`feat`). 맹약(`act2autochess`)의 규칙 줄에서 **캐주얼 자리에 「임계」**(`临界`, 영어 Critical; 관리자 결정 2026-12-23 — 그 전의 가제는 「승천」`飞升`이었고 코드 식별자 `ascension`은 그대로 둔다)이 들어가 클래식 / 임계 / 커스텀이 된다. 다른 시즌(규정)의 규칙 줄은 그대로다. 시즌 기능 `shared/seasons.js ascension`(맹약만 켬), 프리셋 목록 `shared/ruleset.js seasonPresets`·`seasonQueuePresets`. **단계 표기는 「임계 n단계」다**(`临界 {n}阶`, 짧은 꼴 「n단계」 `{n}阶`, 영어 Stage n; 관리자 결정 2026-12-23 — 그 전의 「A{n}」은 가제 Ascension의 머리글자였다. 브리핑 규칙 상자의 칸은 「10단계」를 다 써서 데스크톱에서도 두 줄이 될 수 있고, 로비 요약의 규칙 줄은 「n단계: 규칙」으로 쌍점을 둔다). 코드와 서버 로그의 `A${step}`, 골든 시나리오 이름은 그대로.
- **공개**(관리자 결정 2026-12-27): 모든 서버가 맹약에서 임계를 제공한다. 공개 전 시즌 기능을 숨기는 장치는 목록이 빈 채로 다음 기능을 위해 둔다: `shared/seasons.js HIDDEN_FEATURES`에 든 기능은 서버의 환경 변수 `SP_FEATURES`(쉼표 목록, `SP_SEASONS` 꼴)가 이름을 댈 때만 켜지고(`offeredFeatures`·`seasonOpen`, `server/lobby.js features`), 켠 것이 있으면 서버가 첫 pong에 `features`를 싣는다. 시험은 `hideFeature`로 기능 하나를 숨겨 이 장치를 본다(`test/lobby-ascension.test.js` 「a hidden switch」, `test/ui/season-picker.test.js`).
- 임계는 **클래식 규칙에 리더 피해 상한 완화만 켠 것**이다(`resolveRuleset('ascension')`: `bossHitClamp`만 참, 나머지 옵션은 공식 값 — `RULE_OPTIONS`의 옵션이 `ascension` 값을 가지면 그 값, 없으면 공식 값). 상한 완화는 관리자 결정 2026-12-23: 임계의 유물은 한 방을 따로 곱하고(첫 타격 300%, 스킬 직후 최종 공격력, 거리 비례) 그 배율이 타격마다 달라 플레이어가 30만 선을 미리 알 수 없으며, 더 어려운 적 카드를 고르고 받은 보상이 그 한 방을 무효로 만들어서는 안 된다. 그래서 30만 이상의 한 방은 300,000으로 들어간다(`sim.md` 「캐주얼 규칙 모드의 리더 피해 상한 완화」). 999중첩 상한은 공식대로 둔다(같은 날 결정). 규칙 줄 툴팁의 임계 줄은 끝에 「리더 피해 상한 완화 사용」을 붙이고 각주(공식 규칙의 설명)가 따라온다(`ui/ruleset.js rulesetTip`; `test/ruleset.test.js`, 실제 매치의 전투 깃발은 `test/match/ruleset-match.test.js`). 나머지 캐주얼 편의 기능 셋은 커스텀 창의 「캐주얼 값으로」(`CUSTOM_CASUAL`)에만 남는다. 그 시즌에 없는 프리셋은 클래식으로 읽는다(`seasonPreset`): 임계가 켜진 맹약의 기억된·인계된 `casual`, 임계가 없는 곳의 `ascension`.
- 방(`server/lobby.js` 머리말 「临界」): 임계 방은 솔로·협동(4인·8인) 모두 **단계 1–10**(`ascension`, `shared/constants.js MAX_ASCENSION`)을 갖고 난이도는 **초월 고정**이다. `room.create { ascension? }`·`room.setDifficulty { ascension? }`(없으면 1, 또는 그 방의 단계; 다른 방이면 `BAD_MSG`), `room.state`·공개방 목록·매칭 제안의 방 카드·인계 스냅숏·`m.public`에 `ascension`. **AI 팀원 없음**: `room.addBot`은 `ROOM_FULL`, 임계로 바꾸면 AI 좌석이 비고, 인계된 AI 좌석은 버린다. 서버는 해금을 검증하지 않는다(해금은 브라우저 기록). 손님 화면의 「방장이 해금한 n단계까지」를 위해 방장 페이지가 자기 해금을 `room.create`·`room.setDifficulty { ascensionOpen }`으로 보내고 `room.state`·인계 스냅숏에 `ascensionOpen`으로 실린다(준비 상태는 안 풀림, 방장이 바뀌거나 임계가 아니게 되면 비움 — 새 방장 페이지가 다시 보냄). 재발 방지: `test/lobby-ascension.test.js` 「the host's unlocked steps」.
- 매칭(`server/matchmaking.js` 머리말 「临界」): 임계 대기열은 초월이고, **그룹을 만들지 않으며**(사람끼리도, 빠른 매칭 박사와도) 8인 「바로 시작」 투표도 없다(`BAD_TARGET`) — 아무도 고르지 않은 단계로 방이 서지 않게. 맞는 임계 공개방(같은 인원)이 생길 때까지 기다리고, 제안은 **먼저 공개된 방부터**다(사람 수를 보지 않음). 빠른 매칭 박사는 지금처럼 임계 공개방도 받는다(잠정). 맹약의 캐주얼 대기열은 없어지고 `casual`로 줄을 서면 클래식 대기열이다. `lobby.queueCounts`의 그 시즌 칸은 `classic`·`ascension`.
- 사다리 수치는 `docs/rules/sim.md` 「임계 사다리」.
- **판 화면**(관리자 결정 2026-12-21, 시안 그림 4): 브리핑(과 같은 부품을 쓰는 전략 선택·선발 편성 확정의 「본판 정보」 창, 판 안 「본판 정보」 탭)의 핵심 맹약 위, 커스텀 규칙 상자 자리에 **「임계 n단계 규칙」 상자**(`ui/matchInfo.js AscensionRulesInfo`, ③ 커스텀 상자 `.crs` + `.crs--asc`) — 지금 걸린 규칙만(뒤 단계가 바꾼 줄은 빠짐, 결정 94), 줄마다 단계 「n단계」를 임계 색으로 따로 두고 글은 `ui/ruleset.js ascensionStackRows`(로비 요약과 같은 사다리 표·버프 값; 리더 체력은 협동·솔로 값). **모든 단계에 걸리는 규칙**은 상자 맨 앞에 단계 자리에 「공통」(임계 색이 아니라 흰 글자 `--text-hi`)을 둔 줄로 적는다(관리자 결정 2026-12-24, `ui/ruleset.js ascensionCommonLines`): 고르기 라운드(`shared/ascensionCards.js ASCENSION_PICKS`)와, 프리셋이 켠 동안의 리더 적 대미지 상한 완화(`RULE_OPTIONS.bossHitClamp`의 `label`·`noteN`). `ascensionStackRows`에는 섞지 않는다(로비의 단계 요약이 같이 읽는다). 조력 2단계는 상자가 아니라 조력 맹약의 설명에 있다: 판 안 맹약 팝업(`ui/bondInfo.js ascensionDeputLines`)과, 같은 글을 브리핑·정보 창의 조력 맹약 툴팁 설명 끝(`ui/matchInfo.js BondTip`, 휴대폰은 길게 누름). 휴대폰의 상자 글자는 11 px. 난이도 꼬리표는 그 판의 단계(`m.public`·`m.result`의 `ascension`)가 있으면 이름 「임계 n단계」(`components.js ascensionName`), 색 `--ascension`, 문양은 초월 그림 그대로: 결산 히어로·꼬리표 대신 쓰는 곳의 `DifficultyTag`(`ascension`), 판 시작 단계 머리의 판(`ui/matchChrome.js StepChain` — 판 이름이 임계를 말하므로 옆의 규칙 꼬리표 「임계」는 두지 않음), 전투 HUD의 모드 판(`ui/battleArt.js ModePanel`). 전투 로딩 화면은 모드 이름 자리에 「임계 n단계」를 쓰고 코드(AC-4)와 흰 글자는 그대로다(`ui/battleArt.js loadingArt`, 관리자 결정 2026-12-27). 재발 방지: `test/ui/ascension-briefing-ui.test.js`.
- **로비·대기실 화면**(관리자 결정 2026-12-21, 시안 안 A): 규칙 줄(`RulesetSwitch`)은 그 시즌의 프리셋(`seasonPresets`, 대기실은 방의 시즌)이고, 기억된 `casual`은 화면에서도 `seasonPreset`으로 클래식이다. 임계 방의 「시뮬레이션 선택」은 난이도 카드 대신 **단계 목록**(`screens/lobby.js AscList`, 규정 등급 줄 `.grow` 그대로): 줄마다 「임계 An」과 그 단계가 더하는 것(`ui/ruleset.js ascensionStepLine` — 사다리 표와 `config.json ascension.effects`의 버프 값에서 만든 글, 그 단계의 증가분만 적는다; 적을 강화하지 않는 협동 1단계는 「적 강화 카드와 유물 선택」이고, 판 안 상자에서는 「공통」 줄이 같은 말을 하므로 줄이 없다, maintainer decision 2026-12-30), 상태 칸 클리어 / 새 단계 / 잠김(해금 너머는 흐리고 자물쇠, 고를 수 없음). 왼쪽 요약은 「임계 n단계」, 두 줄(「초월 시뮬레이션 규칙에 An까지의 규칙을 더합니다.」 또는 손님은 「방장이 고릅니다 (방장이 해금한 n단계까지)」 / 「내 최고 기록 n단계」), 효과 줄은 지금 걸린 규칙(`shared/ruleset.js ascensionStack`), 힌트 「클리어하면 (n+1)단계가 열립니다」·협동 「방 전원이…」. 단계는 `lobby.ascension`에 기억하고 해금까지로 자른다. 만들기·확인은 `room.create`·`room.setDifficulty { difficulty: 'ABYSS', ascension, ascensionOpen }`(대기실 「확인」은 임계면 늘 보냄 — 규칙을 임계로 바꾸면 서버가 1단계·해금 없음으로 둠), 방장을 넘겨받은 페이지는 `ascensionOpen`이 없으면 한 번 보낸다. 손님 화면의 잠김은 방장의 해금(없으면 방의 단계)까지, 상태 칸은 자기 기록. 모드 캡슐(대기실 막대·공개방 줄·매칭 제안)의 난이도 칸은 「n단계」(코드 없음, 이름·빛은 임계 색, 문양은 초월 그림 그대로, `ui/modeCapsule.js ModeSegs`). 임계 방은 빈자리의 「AI 팀원 추가」가 없고 「AI 팀원 한도 도달」 안내도 없다(`roomFacts.canAddBot`, `SeatCard`). 연합 매칭에서 임계를 고르면 난이도 카드 넷 대신 「임계 시뮬레이션」 카드 하나(초월 `DifficultyCard`, 글 「초월 고정」·「단계는 방장이 정합니다 (1–10단계)」·「내 최고 기록」), 대기열·공개방 맞춤은 초월로 찾고, 힌트 「가장 오래 기다린 임계 공개방부터 들어갑니다」. 임계 대기는 처음부터 「공개방으로 열고 기다리기」와 임계용 문구(「凑齐 n 名」·「AI 队友补上」 없음), 8인 「바로 시작」 제안 없음(`ui/matchQueue.js ascensionQueue`); 그 공개방의 단계는 페이지의 가장 높은 해금. 화면: 2026-12-22 Windows Chrome 데스크톱 1600×900·휴대폰 740×360 터치 measure(단독 단계 목록, 연합 매칭 임계, 공개방 목록, 대기실 막대, 손님 화면 — 공개방 줄과 손님 화면은 store에 넣은 값). 재발 방지: `test/ui/ascension-lobby-ui.test.js`.
- **화면의 프리셋 목록과 임계 색**: 화면의 프리셋 목록은 모두 `shared/ruleset.js seasonPresets(season, ui.features)` 하나를 읽는다(`ui.features` = 서버가 켠 숨긴 기능, 첫 pong의 `features`; 없으면 `[]`, 받기 전 `null` — `public/js/ui/season.js installSeasons`; 임계는 숨긴 기능이 아니라 pong 전에도 보인다) — 통계의 규칙 줄, 업적 창(`screens/achievements.js`)과 로비 업적 카드의 규칙 꼬리표(`achievementRuleset`의 `presets`: 목록에 없는 값은 클래식). 맹약의 옛 캐주얼 기록은 지우지 않고 보이지 않는다(기억된 `casual`은 `seasonPreset`으로 클래식, 관리자 결정 2026-12-21). 임계 색은 토큰 `--ascension: #d21fff`(보라; `theme.css`, 관리자 결정 2026-12-21, 값은 2026-12-27 — 커스텀 연보라 `#b48cff`와 색상 각도 27° 떨어짐) 하나: `.rtag--ascension`, `.crs--asc`(커스텀 규칙 상자 `.crs`의 보라를 그 색으로), `.hub-ach__rs.rtag--ascension`. 임계 자리의 초월 아이콘도 이 색이다(관리자 결정 2026-12-27): 붉은 공식 그림의 모양만 `mask`로 쓰고 색을 칠한다 — `DifficultyIcon`의 `tint`(단계 목록, 연합 매칭의 임계 카드, 이름표), 모드 막대 `.rs-mode__ico.is-tint`, 전투 상단 `.bmode.is-tint`, 브리핑 이름판 `.sh-mode.is-tint`(9분할 그림이라 `-webkit-mask-box-image`; 그것이 없는 Firefox는 그림을 화면 위로 옮기고 그 `drop-shadow`를 임계 색으로 제자리에 그린다). 난이도 색으로 칠하는 화면은 단계가 있으면 임계 색을 주는 `components.js difficultyColor(난이도, 단계)`로 색을 얻는다: 이름표, 대기실(솔로 요약의 제목), 공개방 목록 줄의 왼쪽 띠. 「시뮬레이션 선택」은 화면(`.proto__body`)이 임계 색이고(왼쪽의 이름 상자 「임계 n단계」, 제목 아래의 모드 이름, 「공개 연합」 머리), 함선 그림과 그 배경은 초월의 붉은색 그대로다(관리자 결정 2026-12-27). 초월 난이도 자신의 아이콘은 바뀌지 않는다. 재발 방지: `test/ui/ascension-briefing-ui.test.js`.
- **결산 상자**(라이브 결산만, 기록 다시 보기는 없음): 이긴 임계 판이면 `.result__players` 맨 위(탭 아래, 동맹 구성원 카드 위)에 「{n}단계 클리어」 상자 — 「{n+1}단계 해금」(협동은 「(방 전원)」, 10단계 다음은 없음)·「최고 기록 {앞}단계 → {n}단계」(새 최고일 때)·협동 「트로피 초월 보상 ×(1 + 0.05n)」. 「앞」은 이 판 기록(`recordId`)을 뺀 그 시즌 기록의 `ascensionProgress`(main.js가 결산 기록을 먼저 저장하므로; `screens/result.js ascensionOutcome`).
- **새로 해금한 단계가 골라진다**(관리자 결정 2026-12-26): n단계를 이겨 n+1단계가 새로 열리면 n+1단계가 골라진다(판정은 결산 상자의 「해금」과 같은 `shared/constants.js ascensionUnlock`). 이미 깼던 단계를 다시 깨면 그대로다. 방은 서버가 시뮬레이션이 끝날 때 방장의 해금(`ascensionOpen`)으로 재어 옮기고(`server/lobby.js selectNextAscension`, `ascensionOpen`도 같이; 방장의 해금을 모르면 — 시뮬레이션 중에 방장이 바뀜 — 그대로), 로비가 기억하는 단계(`lobby.ascension`)는 결산을 받은 페이지마다 자기 기록으로 재어 옮긴다(`ui/stats.js newlyUnlockedStep`, 손님도; 관전자와 결산 다시 받기는 아님). 패배·재시작 투표·콘솔 모드는 그대로 둔다. 재발 방지: `test/lobby-ascension.test.js` 「a won match that unlocks the next step」, `test/ui/stats.test.js` 「the lobby selects the step a clear newly unlocks」.
- **통계**(관리자 결정 2026-12-21): 임계 보기면 첫 카드 「최고로 깬 단계」(「{best}단계」, 없으면 —), 난이도 표가 단계 표(첫 열 「단계」, 행 「임계 {n}단계」 임계 색, 「히든 코어 클리어」 열은 그대로), 기록 탭 난이도 칸도 「임계 {n}단계」. 개요의 히든 코어 카드는 모든 규칙 모드에서 하나(값 「클리어 / 도달」, 도달은 작게). 화면: 2026-12-22 Windows Chrome 데스크톱 1600×900·휴대폰 740×360 터치 measure(결산 협동·솔로, 통계 임계·클래식).
- **보상·해금 기록**(관리자 결정 2026-12-21, 협동 배율은 잠정): 솔로 임계는 다른 솔로 판처럼 트로피가 없다. 협동 임계의 트로피는 초월 표 값 × (1 + 0.05 × 단계)(반올림, `shared/ruleset.js ascensionTrophyMul` — 결산 `server/match/results.js trophiesFor`와 화면이 같이 읽음). `m.result`에 그 판의 `ascension`이 실리고, 브라우저 기록(`public/js/ui/stats.js`)이 그 단계를 기록마다 지닌다(그만두기 기록은 `m.public`에서). 해금은 따로 저장하지 않고 기록에서 센다(`ascensionProgress`): 「최고로 깬 단계」 = 팀이 이긴 정산된 임계 기록의 가장 높은 단계(솔로·협동 하나, 탈락한 팀원과 방장 해금으로 깬 손님도 팀의 클리어를 받음), 해금 = 그다음 단계까지(처음 1단계, 최대 10단계). 그 최고 기록은 기록 수 상한·저장 예산에 밀려 지워지지 않는다(`capRecords`, `fitToBudget`); 「비우기」는 해금도 지운다. 서버는 해금을 검증하지 않는다.
- 줄인 기록(최근 30판 밖)이 시즌을 잃던 것을 고침: 줄인 꼴이 `season`을 빼먹어 규정 기록이 맹약 통계에 섞였다.
- 재발 방지: `test/lobby-ascension.test.js`, `test/ui/stats.test.js` 「临界 progress」, `test/match/results.test.js` 「临界」, `test/ui/season-picker.test.js` 「features」, `test/ui/achievements.test.js` 「규칙 모드 apart」.

### 임계 고르기 화면 (2026-12-24, 관리자 결정 2026-12-21·2026-12-24·2026-12-28)

- 4·7·10라운드 휴식 기간 앞 고르기 단계(`ASCENSION_PICK`, 위쪽 막대의 이름 「카드 선택」)의 적 강화 카드 3택과 이어지는 유물 3택(규칙은 [sim.md](sim.md) 「임계 세 회차의 카드」)은 교편·지령 변경과 같은 개인 선택 화면(`ui/choiceOverlay.js`, 공식
  `autochess_battle_effect_choose_panel`·`card_small_item`)이다. 갈래는 `m.private.personalChoice.kind`의 `enemyCard`·`relic`이고, 두 걸음의 말(제목·부탁·안내·시간이 끝났을 때·접힌 단추 이름·준비가
  막힌 이유)은 `gameLogic/draft.js ASCENSION_STEPS` 한 표에서 온다. 준비 막힘 문구는 지령 변경도 제 이름으로 나온다(그 전에는 셋 다 「먼저 교편 선택을 마치세요」).
- **두 걸음**: 카드 위의 걸음 줄(`PickSteps`) 「1 적 강화 카드 › 2 유물」. 둘째 걸음에서는 첫 칸이 고른 카드의 이름·눈금·라운드로 바뀐다(`enemyCards`의 마지막).
- **등급은 말로 쓰지 않는다**: 그림 칸 테두리와 눈금(기울어진 막대 셋 중 찬 칸)의 색으로만. 색은 `theme.css`의 `--grade-1`(약 `#f6a329`)·`--grade-2`(중 `#e85a1a`)·`--grade-3`(강 `#e73118`)이고
  임계 모드 색(`--ascension`)과 따로 둔다. `data-grade`가 붙은 요소 안에서 `--grade`로 읽는다.
- **어디서나 같은 부품**(`ui/ascensionPicks.js`): `GradeMark`(글자 크기 1칸 높이), `PickArt`(그림 칸, 크기는 부르는 쪽 클래스), `enemyCardText`·`enemyCardRounds`·`relicText`. 카드 설명은 `rule`의
  수치로 만들고 문구에 숫자를 따로 적지 않는다. 「구성: 증원」의 글은 규칙(등장 행동의 일부에 +1명, 5명까지)이 아니라 결과를 말한다: 「라운드마다 적이 보통 N~M명 증가 (A~B명, 미리보기에 「추가」
  표시)」. 등장 행동은 화면에 보이지 않는 단위라 「무리마다」로 쓰니 무엇을 세는지 읽히지 않았다(maintainer decision 2026-12-24). N~M은 카드표의 `from`·`to`이고, 그 회차 라운드의
  실제 웨이브 넷 중 셋이 드는 가장 좁은 범위와 같아야 한다(나머지는 대개 이미 5명인 행동이 많아 덜 느는 라운드). A~B는 `least`·`most`, 어느 라운드에서든 느는 가장 적은 수와 가장 많은 수다: 1회차 카드는 한 명도 안 느는 라운드가 약 14%라, 보통 범위만 적으면 틀린 글이 된다. 「내습」 교체 카드도 같은 까닭으로 「일반 적 일부 대신 {적 이름} 등장 
  (미리보기에 「교체」 표시)」. 「정예」·「격상」은 굴절·원소 라운드에 약해지는 것([sim.md](sim.md) 「임계 세 회차의 카드」)을 뒤에 한 문장으로 덧붙인다: 「특훈 적이 굴절이면 가장 낮은 단계는 그대로」. 세 특훈 적의 라운드(카드의 `at`)는 적 이름으로: 「특훈 적이 가상적: 흑운이면 가장 낮은 단계 적의 4분의 1만 …」(그 시즌에 없는 적은 적지 않는다).
  3회차 「증원」의 빈도 라운드도 같은 꼴이다: 「특훈 적이 빈도이면 보통 4~6명」
  (유형은 규칙 표 `eliteRuleTypes`에서, 이름은 특훈 적 표에서 — `gameLogic enemyTypeName`). 740×360에서 「격상」은 넘쳐 카드 안에서 스크롤한다.
  리더 라운드에서 하는 일([sim.md](sim.md) 「임계 세 회차의 카드」의 리더 라운드)은 맨 뒤 문장으로 붙는다(`withLeaderRounds`): 중·강 카드의 「리더 적 HP +N%」(협동은 「팀 평균」), 3회차 카드는 호위에 하는 일과 함께 「리더 라운드: …」 한 문장으로 묶는다(maintainer decision 2026-12-30: 긴 글을 줄임), 3회차 카드가 호위에 하는 일, `지연`이 호위에 걸리지 않는 라운드와 그때의 리더 적 HP(maintainer decision 2026-12-26). 늘어난 글은 1600×900과 740×360(터치)에서 카드 안 스크롤로 들어간다(2026-12-30 모의 화면 `?phase=ASCENSION_PICK&asc=…`에서 확인).
- **카드 글은 「정예 적」이라고 하지 않는다**(maintainer decision 2026-12-30: 적용은 그대로 두고 글만 고침): 카드는 웨이브의 칸(일반·정예·특수)으로 가르는데, 화면의 「정예」 표시는 적 자체의 등급이라 둘이 다르다. 정예 칸의 적은 약 4분의 3이 일반 등급이고, 특훈 적은 대부분 정예 등급이지만 부여를 받지 않는다(4–13라운드에서 「정예」 표시가 있는 적 가운데 부여를 받는 것은 회차마다 25~38%). 그래서 부여는 「일부 적(미리보기에 「부여」 표시)에게 부여」, 회피(일반+정예)는 「특훈 적 외의 적」, 구성은 세 칸을 「가장 낮은 단계」·「한 단계 위」·「특훈 적」으로 부른다. 「더 강한 적」은 쓰지 않는다: 위 칸의 적이 더 약한 짝이 있다. 오라 셋(지연·견고·항마)은 침묵되면 멈춘다는 것을, 협동의 3회차 카드는 고른 박사의 구역을 먼저 지나는 호위에만 걸린다는 것을 적는다. 재발 방지: `test/ui/ascension-choice.test.js`(어느 카드 글에도 「精英」이 없음).
- **그림**: 내습은 그 적의 초상, 구성·부여는 공식 적 효과 문양(`ui/buffIcon/icon_enemy_debuff`)을 마스크로 써 등급 색으로 칠함, 유물은 클라 추출물 `local/relic/<id>.png`, 없으면 공개 미러에서 받은 `ui/relic/<id>.png`(`data.js artUrls`; 투명한 가장자리를 잘라 낸 그림이라 칸에 조금 더 크게 참 — 그대로 둠, maintainer decision 2026-12-24), 둘 다 없으면 번개 기호. 재발 방지: `test/assets.test.js` 「the pictures of every 临界 relic」(유물이 표에 늘었는데 받는 목록·`data/assets.json`에 없으면 실패), `test/ui/ascension-choice.test.js` 「a relic's picture」.
- **둘째 글**(`.spcard__sub`): 내습은 공식 적 설명(적 표의 `desc`, 작고 흐린 기울임꼴로 카드 효과와 구별 — 기울임꼴은 이 글에만 쓰고 카드 효과 글과 적 정보 카드의 글은 곧게 둔다, maintainer decision 2026-12-24), 협동에서 적을 약하게 하는 유물은 협동 안내. 넘치면 카드 안에서 스크롤한다.
- **시간**: 오른쪽 위에 시간이 끝났을 때의 결과(카드는 왼쪽 = 가장 약한 카드, 유물은 무작위). 시간 제한이 없으면 「시간 제한 없음」. 카운트다운은 자기 걸음의 것이고(`personalChoice.deadline`), 고르는 동안 위쪽 막대의 카운트다운도 같다.
- **유물 다시 뽑기 단추**(maintainer decision 2026-12-31, 시안 A; `choiceOverlay.js RerollButton`, 규칙은 [sim.md](sim.md) 「임계 세 회차의 카드」): 유물 셋 아래 가운데. 판은 같은 화면의 「접기」, 아이콘은 상점 갱신 단추의 공식 `refresh_icon`(없으면 `Icon` `refresh`), 이름은 브리핑과 같은 「다시 뽑기」에 「시뮬레이션당 1회」(maintainer decision 2026-12-31: 「1회 남음」은 세 번 있는 유물 고르기마다 1회로 읽히고, 휴대폰에는 도움말이 없다). 한 번뿐이고 되돌릴 수 없어 카드처럼 두 번 누른다(첫 번째에 「한 번 더 눌러 확정」; 카드를 누르거나 다른 곳을 누르거나 Esc면 풀림). 쓴 뒤에도 「사용 완료」로 꺼진 채 남아 다음 회차에서 이미 썼음을 알린다. 적 강화 카드 걸음에는 없다.
- **다 고르고 기다리기**(maintainer decision 2026-12-28, 시안 A; `choiceOverlay.js PicksDoneOverlay`, `gameLogic normalizePicksDone`): 두 걸음을 마쳤는데 아직 고르는 팀원이 있으면 고르기 화면에 남는다. 고른 카드와 유물 두 장, 그 위에 남아 있는 사람마다의 걸음(「적 강화 카드」·「유물」·「완료」), 오른쪽 위에 휴식 기간이 가장 늦게 시작될 때까지의 시간. 접으면 전장과 공식 아래 띠(`BottomTips` `PICKS_DONE`, 전투 종료 대기 띠의 색·아이콘) 「선택 완료, 팀원의 선택을 기다리는 중」이 보인다. 모두 고르면 닫힌다. 상점은 이 단계 동안 없다. 공식에 없는 단계라 화면 전체가 우리 것이다.
- **적 미리보기는 두 걸음이 끝날 때까지 꺼져 있다**(maintainer decision 2026-12-25): 고르기 화면을 접어도 위쪽 오른쪽 🔍 단추와 단축키가 듣지 않는다(결정 단계와 같은 꺼진 모양, `gameLogic pickWait` → `screens/game.js penAvail`). 도움말은
  「준비 완료」가 막힌 이유와 같은 말(「먼저 적 강화 카드를 고르세요」)이다. 서버가 보내는 적 목록과 필드의 적은 그대로이고, 교편·지령 변경을 고르는 동안에는 켜져 있다.
- **동료의 고르는 중**: 팀원 카드의 상태 자리에 공식 카드 프리팹의 진행 중 부품인 깜빡이는 점 셋(`player_status_item` `action_status`의 `moving_part`), 다 고르면 ✓(`complete_part`; `teamPanel.js cardState`, `m.public.players[].choosing`). 그 프리팹의 상태는 이 둘뿐이다(maintainer decision 2026-12-28, 전에는 다른 자리의 모래시계 `icon_waiting`).
  고르는 중인 본인 줄에는 없다. 공식 결정 단계는 한 사람씩 차례라 팀원 카드에 이런 표시가 없다(일부러 다름).
- **휴대폰**: 카드를 걸음 줄 바로 아래로 붙여 왼쪽 아래 단추 위에서 끝나게 하고, 글자 하한을 둔다. 접기·펼치기 단추의 터치 영역은 44 px(`devices.css` 「touch targets」), 펼치기 단추는 준비 막힘 문구와
  「배치 가능 인원」 사이(위에서 42 %)에 선다. 모든 선택 화면에 공통이다. 740×360에서 8인의 걸음 이름은 숨기고 ✓·모래시계만 둔다.
- 재발 방지: `test/ui/ascension-choice.test.js`(모든 카드·유물의 글, 실제 매치의 두 걸음과 그동안 꺼진 적 미리보기 단추), `test/match/ascension-cards.test.js` 「the card says how many enemies a round of its pick gains」(「구성: 증원」의 `from`·`to`·`least`·`most`가 웨이브에서 나오는 범위와 같은지).

### 임계 판 안 표시 (2026-12-24, 관리자 결정 2026-12-24)

공식에 없는 모드라 화면 전부가 우리 것이다. 고른 것을 판 안에서 다시 보는 자리는 둘이고, 그림 칸·눈금·글은 고르기 화면의 부품(`ui/ascensionPicks.js`)을 그대로 쓴다.

- **무엇이 보이나**(`heldPicks`): 지금 라운드에 걸린 적 강화 카드 한 장(그 회차의 라운드 `shared/ascensionCards.js pickPlaysIn`, 최종 공세와 히든 코어에서는 호위에 걸리는 3회차 카드)과 가진 유물(많아야 셋). 아직 아무것도 없으면 자리 자체가 없다.
- **본인 — 「적용 중인 효과」 목록의 맨 위**(`ui/effectsList.js BuffButton`의 `picks`): 카드, 유물 순서로 목록의 줄 그대로(`PickRow` = `.buffs__row`). 아이콘 칸이 등급 색 테두리의 그림 칸으로 바뀌고, 이름 뒤에 눈금, 갈래 글은 「적 강화 카드 / 10-13라운드」·「유물」. 단추의 숫자도 그만큼 는다. 동료의 전장을 보는 동안에는 효과처럼 그 동료의 것(`m.public.players[]`)을 보인다.
- **동료 — 팀원 정보 창**(`ui/playerDetail.js Picks`): 전략 칸 왼쪽에 그림 칸 넷(54 단위, 간격 5, 목록과 같은 판). 줄마다 네 칸 폭을 잡아 줄끼리 맞춘다. 칸을 누르면 그 칸의 목록 줄이 칸 아래에 뜨고(아래쪽 절반의 줄은 위로), 바깥을 누르거나 Esc면 그것만 닫힌다. 터치 영역은 위아래로만 44 px(칸이 가로로 붙어 있음).
- **쌓이는 유물의 지금 값**: 서버가 `m.private`·`m.public.players[]`의 `relicNow`(유물 id → `{ stat, value, n, max }` 또는 `{ used }`)로 보낸다. 값은 전투가 읽는 것과 같은 식(`server/sim/content/relics.js`의 `STACKS` → `relicNow`)에서 나오고 화면은 계산하지 않는다. 목록 줄에서는 설명 아래 한 줄(「지금 공격 속도 +45 (3/5회)」), 팀원 정보 창에서는 칸 모서리의 숫자(8인 방 휴대폰은 칸이 20 px쯤이라 숫자를 숨기고 누른 줄에서 보임). 대상: Friston.P(센 전투 수: `sim.md` 「임계의 유물」), 살생부(처치 수로 오른 공격력 — 늘 있는 최종 공격력 +2%는 빼고), 승리의 거문고(잃은 목표 HP), 생존자 협약(고른 뒤 지난 라운드), 자금 소모 유물 셋(이번 라운드에 쓴 자금, 라운드마다 0부터), '시간의 끝'(쓴 뒤 「사용함」). 한 전투 안에서만 쌓이는 값(공훈을 새기는 손 등)은 보이지 않는다.
- **리더 적 HP가 카드로 얼마나 올랐나**(관리자 결정 2026-12-27): 최종 공세와 히든 코어의 정비에서만, 카드 줄의 설명 아래에 유물의 지금 값과 같은 흰 굵은 글 한 줄(`.buffs__now`). 솔로는 「지금 리더 적 HP +15% (카드 3장 합계)」, 협동은 「지금 리더 적 HP +18.2% (생존한 팀 평균, 내 카드 +25%)」, 동료의 전장을 보는 동안에는 「이 박사의 카드」. 오른 것이 없으면(모두 약 카드) 줄이 없다. 숫자는 **카드의 몫만**이다: 유물의 감소와 임계 단계의 배율은 저마다 제 줄이 있어 넣지 않는다.
  - 셈은 서버의 `finalAssault.js leaderCardsMul`(생존한 사람마다의 `leaderHpOf`의 기하평균) 한 곳이고, 리더 HP 풀(`leaderHpMul`)도 같은 함수를 읽는다. 화면은 리더 라운드의 특훈 적과 정예(「부여: 지연」의 예외)를 모르므로 셈하지 않고 `leaderHp`를 받는다: `m.public.leaderHp` = 평균, `m.private`·`m.public.players[]`의 `leaderHp` = 그 사람의 몫(탈락한 사람은 없음). 정비 중에 누가 나가면 다음 `m.public`에서 평균이 바뀐다.
  - 글은 `heldPicks`가 한 번 만들고(`leaderHp`) 목록의 줄과 적 미리보기의 띠가 같이 쓴다. 팀원 정보 창에서 누른 칸의 줄에는 없다.
- 목록의 이름과 단추 숫자의 줄 높이를 1.45로 올렸다(한글 받침이 글자 상자를 3 px 넘던 것).
- 화면(2026-12-24, 모의 화면 `?held=1`·`?held=8`, Windows Chrome 1600×900·740×360 터치): `tools/ui-check.mjs measure` 세 상태(목록, 팀원 정보 창에서 칸을 누름, 8인 방) 종료 0. 공식 화면이 없어 `compare`는 없음. [화면 미확인: 동료의 전장을 볼 때의 목록, 최종 공세에서 카드가 빠진 모습 — 시험만]
- 재발 방지: `test/ui/ascension-held.test.js`(실제 매치의 `relicNow`와 `leaderHp`, 걸린 카드 고르기, 값의 글, 목록 줄, 팀원 정보 창의 칸), `test/match/ascension-leader-cards.test.js`(정비에서 보낸 `leaderHp`가 전투의 리더 HP 풀과 같음).

### 맹약 팝업의 유물 줄 (2026-12-26, 관리자 결정 2026-12-26)

공식에 없는 표시다(`feat`). 임계의 중·상급 최대 HP·방어력 유물은 고수·조력의 인원수를 더하므로(`docs/rules/sim.md` 「임계의 유물」 「맹약 인원수」) 구성원 1명에 인원수가 2로 보인다. 맹약 띠의 툴팁 「(유물 +n 포함)」은 터치 화면에서 볼 수 없어, 조화의 +1처럼 팝업 안에서 푼다.

- **모양**(3단계, 우리 조화 줄을 따름): 구성원 칸 바로 위의 한 줄(`ui/bondStrip.js BondPopup`의 `.bpop__relic`). 조화 줄(`.bpop__harmony`)과 바탕·점선 테두리·글자 크기·굵은 금색 머리가 같은 규칙이고(`css/screens/game-panels.css`에서 선택자를 같이 씀), 맹약 문양 자리에 그 유물들의 그림 칸(`ui/ascensionPicks.js PickArt`, 등급 색 테두리, `max(.3rem, 20px)`, 간격 .04rem)이 온다. 글은 「유물 +n」과 「<유물 이름들> 보유: <맹약> 활성화 인원 수 +n」이다. 유물이 몇 장이어도 한 줄이고 좁으면 글만 줄을 바꾼다.
- **누르는 칸이 아니다**(`role="note"`). 누르는 단추로 바꿀 때는 조화 줄처럼 휴대폰 터치 칸(`css/devices.css` 「touch targets」)을 같이 넣는다.
- **읽는 곳**: 더한 수는 서버가 맹약 항목에 실은 `relic`이고, 화면은 가진 유물로 다시 세지 않는다(`relic`이 없으면 그 맹약의 유물을 들고 있어도 줄이 없다: 구성원이 보드에 없는 경우). 이름과 그림은 그 팝업의 플레이어가 가진 유물(`ui/watchBonds.js popupView`의 `relics`: 본인은 `m.private.relics`, 동료의 팝업은 `m.public.players[].relics`) 가운데 기록의 `bond`가 이 맹약인 것이다(`ascensionPicks.js bondRelics`). 어느 유물이 어느 맹약을 세는지는 `shared/ascensionRelics.js`의 `bond` 한 곳에 있고 서버의 핸들러도 그것을 읽는다. 가진 유물을 알 수 없으면 이름과 그림 없이 「유물 +n」과 「<맹약> 활성화 인원 수 +n」만 보인다.
- **덧말**(관리자 결정 2026-12-26): 조화의 덧말이 붙는 두 자리에도 같은 꼴로 「(유물 +n 포함)」을 붙인다: 공식 그림이 없는 화면의 팝업 머리 「배치 n/m」 뒤(`.bpop__hnote`)와 상세 패널 맹약 칸의 설명(`ui/detailPanel.js`). 문구는 맹약 띠 툴팁의 것 하나를 같이 쓴다.
- 이번 시뮬레이션에서 금지된 맹약의 팝업(`off`)에는 없다.
- 개발용 화면: `dev/game-mock.html?relics=<유물 id들>`(구성원 1명 + 그 유물들).
- 재발 방지: `test/ui/ascension-relic-row.test.js`(실제 경로: 본인·동료의 팝업, `relic` 없는 항목, 금지된 맹약), `test/content/ascension_relics.test.js`(표의 `bond`).

### 임계 적 미리보기 (2026-12-24, 관리자 결정 2026-12-24)

걸린 적 강화 카드가 이번 라운드의 적을 어떻게 바꿨는지를 적 미리보기와 적 정보에서 보인다. 공식에 없는 모드라 모두 우리 것이다.

- **미리보기 목록의 새 필드**(`server/match/waves.js previewOf`, `m.private.nextEnemies`와 동료 전장의 `m.field.nextEnemies`): `added` = 그 줄의 `count` 가운데 카드가 늘린 수(「구성: 증원」의 무리마다 한 명, 「내습」 추가 카드의 적 전부), `swapped` = 카드가 그 무리 자리에 넣은 적(「구성: 정예」·「구성: 승격」·「내습」 교체), `grant` = 그 적이 지니는 「부여」 카드의 id. 카드가 없으면 필드도 없다. `added`·`swapped`는 `cardWave`가 무리를 바꾸는 자리에서 스폰 줄의 `preview`에 적고(보여 주기용이라 전투는 읽지 않음), `grant`는 전투와 같은 함수(`grantSpawns`)로 붙인다. 그래서 「부여」가 닿는 적은 전투와 같다: 그 라운드의 정예 자리(E / EF) 적이고, 도감 등급이 일반인 적도 그 자리면 받는다.
- **발밑 글자**(`render/pen.js penMarks`, 관리자 결정 2026-12-24: 문양이 아니라 글자): 미리보기의 적 모형 발밑에 「추가」·「교체」·「부여」. 「교체」와 「부여」는 그 무리의 모형 전부, 「추가」는 무리의 뒤쪽 모형에 늘어난 수만큼(50명 넘어 솎을 때는 같은 비율, 적어도 하나). 모드 색(`--ascension`) 판에 흰 글자, 크기는 HUD 14단위(11 px 이상). 렌더러는 낱말마다 한 번 그린 글자 텍스처를 모든 표시가 같이 쓴다(`render/penLabels.js`, `render.md` 「함정」 매 프레임 그리기). WebGL 없는 단순 보기는 같은 표시를 CSS로(`.penmark`).
- **카드 띠**(`ui/ascensionPicks.js PenCardBand`): 미리보기 카메라일 때 화면 아래 가운데에 걸린 카드의 그림 칸·이름·등급 눈금·라운드·설명. 바탕과 테두리는 효과 목록의 판, 누름을 받지 않는다. 동료의 전장을 보는 동안에는 그 동료의 카드. 최종 공세·히든 코어에서는 3회차 카드이고, 설명 아래에 리더 적 HP가 카드로 얼마나 올랐는지 한 줄(`.penband__now`, 위 「임계 판 안 표시」)이 붙는다. 카드가 없으면 없다(`heldPicks`).
- **「부여: ○○」 꼬리표**(`grantText`): 적 정보 목록(`ui/enemyDrawer.js`)의 줄과 적 정보 카드(`ui/detailArt.js EnemyDetailArt`, 그림 없는 서버의 `detailPanel.js EnemyDetail`)의 세력 줄에 카드 이름 그대로, 카드의 능력 칸 맨 위에 효과 한 줄. 미리보기의 적을 눌러 연 카드, 목록에서 연 카드, 전투 중 그 적을 눌러 연 카드(스냅숏의 `grant`)가 모두 보인다. 목록은 같은 적이라도 부여받은 무리와 아닌 무리를 다른 줄로 묶는다.
- 시안과 다른 것: 시안 그림의 표시는 주황빨강(#ff5a3c)이었고 구현은 모드 색 토큰이다(새 색을 만들지 않음, 「디자인 원칙」).
- 화면(2026-12-24, 모의 화면 `?held=1`과 `&card=<카드 id>`, Windows Chrome 1600×900·740×360 터치): `tools/ui-check.mjs measure` 다섯 상태(추가 카드의 미리보기, 부여 카드의 미리보기, 단순 보기의 미리보기, 적 정보 목록, 적 정보 카드) 종료 0. 공식 화면이 없어 `compare`는 없음. 휴대폰에서는 띠의 설명이 두 줄로 접힌다. 단순 보기의 발밑 글자는 겹쳐 선 뒤 모형에 일부 가린다. [화면 미확인: 실제 판의 미리보기(모의 화면의 가짜 적 구성으로만 봄), 동료의 전장을 볼 때의 띠, 전투 중 연 적 카드의 꼬리표 — 시험만]
- 재발 방지: `test/ui/ascension-preview.test.js`(실제 매치의 미리보기 목록과 전투의 부여 대상이 같음, 모형의 표시, 목록 묶기, 카드의 꼬리표, 띠).

### 임계 결산의 카드와 유물 (2026-12-24, 관리자 결정 2026-12-24)

임계 시뮬레이션의 결산에 사람마다 고른 적 강화 카드와 유물을 남긴다. 공식에 없는 모드라 모두 우리 것이다.

- **새 필드**(`server/match/results.js buildResult`): `m.result`의 `players[]`에 `enemyCards`·`relics`(`[{ id, round }]`, 고른 차례대로, `round`는 고른 휴식 기간의 라운드). 임계일 때만 있고 다른 시뮬레이션에는 필드가 없다. 유물이 전투에서 쌓은 값은 싣지 않는다(쌓이는 유물의 마지막 값은 결산에 보이지 않음).
- **탭 「카드와 유물」**(`screens/resultPicks.js PicksTab`, `ResultView`의 `tabs` 끝 칸): 누군가 카드나 유물을 하나라도 골랐을 때만 생긴다(4라운드 전에 끝난 시뮬레이션은 탭이 없음). 대미지 탭의 줄 바탕에 사람마다 한 줄, 회차마다 한 열(머리 글 「4-6라운드」처럼 그 카드가 걸리는 라운드, `shared/ascensionCards.js ASCENSION_PICKS`), 칸마다 카드 위 유물 아래로 그림 칸과 이름. 졌을 때도, 먼저 탈락한 사람도 그때까지 고른 만큼 보이고 못 간 회차의 칸은 비어 있다. 자기 줄은 왼쪽 민트 띠. 대미지 수치가 없는 결과라도 임계면 탭 줄이 생긴다.
- **누르면 설명**: 줄을 누르면 효과 목록의 줄(`ui/ascensionPicks.js PickRow`: 그림 칸, 이름, 등급 눈금, 「적 강화 카드 / 7-9라운드」 또는 「유물 / 7라운드에 획득」, 설명)이 그 사람 줄 아래에 뜬다(아래쪽 절반의 줄은 위로). 창 폭은 회차 열들의 폭을 넘지 않고, 누른 회차 쪽으로 붙는다. 같은 줄을 다시 누르거나 바깥을 누르거나 Esc면 닫히고 결산은 그대로다.
- **기록**: 브라우저 기록의 행(`ui/stats.js normalizePlayerRow`)이 두 필드를 id와 라운드만, 회차 수만큼 지닌다. 그래서 통계의 「정산 보기」로 다시 연 결산에도 같은 탭이 보인다. 기록 목록에는 열을 더하지 않았고, 줄인 기록(최근 30회 밖, `compactRecord`)에는 남지 않는다.
- 그림 칸·등급 색·글은 고르기 화면의 부품 그대로다(위 「임계 고르기 화면」). 줄에는 눈금을 두지 않고 그림 칸 테두리의 등급 색만 둔다.
- 터치: 카드 줄과 유물 줄이 세로로 붙어 있어 줄의 터치 영역은 줄 높이 그대로다(44 px로 넓히면 이웃 줄을 가져감).
- 화면(2026-12-24, 모의 화면 `?phase=RESULT&held=1`, Windows Chrome 1600×900·740×360 터치): `tools/ui-check.mjs measure` 세 상태(탭, 둘째 줄의 유물을 누름, 넷째 줄의 카드를 누름 = 위로 뜸) 종료 0. 공식 화면이 없어 `compare`는 없음. [화면 미확인: 「정산 보기」로 다시 연 결산의 탭, 8인 방, 솔로 한 줄 — 시험만]
- 재발 방지: `test/ui/ascension-result.test.js`(실제 매치의 결산 행, 회차별 읽기, 기록에 남고 줄인 기록에는 없음, 탭의 줄과 누른 설명).

### 임계 유물 보고서 (2026-12-28, 관리자 결정 2026-12-28)

S.W.E.E.P. 보고서(위 「upstream 0.3.3 화면 가져오기 — S.W.E.E.P. 보고서」)의 넷째 탭 「유물 보고서」. 공식에 없는 모드라 우리 것이고(`feat`), 모양은 규정의 장비 보고서를 따른다.

- **보이는 때**: 임계가 있는 시즌에만(`screens/sweep.js reportTabs`, `shared/ruleset.js hasAscension` — 서버가 아직 숨긴 임계면 없음). 기억된 탭이 유물인데 규정을 보면 맹약 보고서로.
- **오른쪽**: 등급마다 한 절, 절 안은 표(`shared/ascensionRelics.js`)의 차례. 등급은 말로 쓰지 않으므로(위 「임계 고르기 화면」) 절 이름 자리에 눈금과 개수만 둔다. 타일은 장비 타일에 이름을 더한 것이고, 휴대폰에서는 다른 탭처럼 이름을 숨긴다.
- **왼쪽**: 그림(`ui/ascensionPicks.js RelicArt`, 고르기 화면의 그림 칸과 같은 그림), 이름, 눈금, 효과(`relicText`), 유물이 인원수를 더하는 맹약, 적을 약하게 하는 유물이면 협동 안내.
- **검색**: 절 위의 줄에 유물을 고르는 때와 함께. 화면에 보이는 이름과 효과 글(수치를 채운 것)에서 찾고, 맞는 것이 없는 등급의 절은 빠진다(`relicReportGroups`). 고른 유물이 걸러지면 왼쪽은 첫 결과다(적 도감과 같음).
- 재발 방지: `test/ui/sweep.test.js` 「藏品报告」 둘.

## 규정 모드 — 규정 등급 1~20·고속 시뮬레이션, 해금 없음, 8인, 커스텀 (2026-11-12, 관리자 결정 2026-11-08·2026-11-11·2026-11-15·2026-11-16)

- **모드**(관리자 결정 2026-11-08): 규정의 다인 모드는 지난 시즌처럼 난이도 넷(`mode_multi_funny`~`abyss`, 혼자·팀). 1인은 공식 규정의 단계식 모드 — 규정 등급 1~20(`mode_single_1`~`20`; 표의 `modeDifficulty`로 1~4 표준·5~8 험지·9~14 극한·15~20 초월)과 고속 시뮬레이션(极速模拟 `mode_single_funny`, 9라운드). 훈련 모드(入门协议)·시즌 상점·주기 보상·칭호는 넣지 않는다. 지금 시즌(맹약)은 난이도 넷 그대로.
- 서버: 시즌 스위치 `soloGrades`(`shared/seasons.js`)가 켜진 시즌의 1인 방은 `grade`(0 = 고속, 1~20)를 갖는다(`room.create`·`room.setDifficulty { grade }`, `room.state`·인계 스냅숏에 실림; 없으면 고른 난이도의 첫 등급). 방의 난이도는 등급의 것, 경기는 `modeIdFor(mode, difficulty, grade)` → `mode_single_<grade>`. 다른 방에 `grade`가 오면 BAD_MSG. 경기의 난이도 규칙(밴·보스 체력·히든 코어)은 모드 기록(`gd.difficulty` = 모드의 `difficulty`)을 따른다 — 고속은 표에서 FAST라 밴 표에 자기 칸(핵심 0·부가 2, 공식 녹화 BV1MyWn6TEBq — `docs/rules/sim.md` 「판마다 결석 맹약 수」)을 둔다; 모드의 `inactiveBondIds` 8개도 적용된다.
- **해금 없음**(관리자 결정 2026-11-08): 모든 등급·난이도를 처음부터 연다. 모드 설명의 해금 문구(「解锁时可开放至【…】」)는 데이터를 만들 때 뺀다(`tools/build-data.mjs modeDescNoUnlock`; 그 문구뿐인 설명은 null). `unlockText`는 화면에 쓰지 않는다.
- **전략 목록**: 규정 전략의 모드별 제외(`bands.json inactiveModeIds`)를 화면 목록도 본다(`bandDraft.js allowedBands`, 서버 `GameData.bandAllowed`와 같게).
- **8인**(관리자 요청 2026-11-16; 2026-11-11부터는 「나중에」로 시즌 스위치 `noLargeRoom`이 막고 있었다 — 그 스위치는 없앴다): 규정의 연합 시뮬레이션·연합 매칭도 맹약처럼 4인·8인을 고른다(`room.create`·`room.setSize`·`room.queue`의 `size` 8). 8인 수치는 시즌 설정의 `eightPlayer`(맹약과 같은 값, `tools/build-data.mjs`가 두 시즌에 같이 넣음)이고 규칙은 `docs/rules/sim.md` 「8인 협동 모드」. 맹약 밴은 8인도 그 시즌의 4인 표(규정 핵심 5·보조 5).
- **커스텀**(관리자 요청 2026-11-15; 2026-11-11까지는 8인과 같이 막혀 스위치 이름이 `noCustomOrLarge`였다): 규정에서도 커스텀 규칙을 고른다 — 단독(규정 등급)·연합 시뮬레이션의 규칙 줄에 클래식·캐주얼·커스텀 ⚙, 연합 매칭은 다른 시즌처럼 커스텀 잠김. 설정 창의 목록은 시즌 데이터를 따른다: 맹약은 규정 핵심 10·보조 11, 특훈 적 유형 8(치명·소생 포함), 리더 적·전장은 규정 표. 규정 등급 방은 그 등급의 모드(`mode_single_<n>`)·난이도와 비교한다(`openCustomRules`·`CustomSummary`의 `grade`). 무작위 금지 수는 그 시즌 공식 범위(`shared/ruleset.js customBanLimits`: 규정 0–5·0–5, 맹약 0–3·0–4 — 판도 `GameData.bans`에서 같은 범위로 자른다). 「상반기 전장 포함」은 맹약 상반기 전장(전장 #06)을 더하는 설정이라 그 전장이 시즌 데이터에 없는 규정에서는 칸과 상·하반기 꼬리표가 없다. 「전장 정보 미리 보기」는 규정 공식 브리핑이 늘 전장을 보이므로(`seasonOfficialOptions`) 켜진 채 잠긴다. 화면: 2026-11-15 Windows Chrome 1600×900 — 규정 단독의 커스텀 스위치·설정 창 여섯 탭·적 유형 탭·전장 탭·금지 수 5 [휴대폰 화면 미확인].
- 한국어 임시 이름(관리자 결정 2026-11-12, KR 서버 출시 때 교체): 「规程等级N」 = 「규정 등급 N」, 「极速模拟」 = 「고속 시뮬레이션」.
- **화면**(관리자 결정 2026-11-12, 시안 B — 실제 화면에 띄운 두 시안 중): 규정의 단독 시뮬레이션은 「시뮬레이션 선택」의 난이도 카드 넷 대신 한 줄짜리 목록 21줄(고속 시뮬레이션 + 규정 등급 1~20, `screens/lobby.js GradeRow`). 줄마다 난이도 문양·이름과 난이도(고속은 설명)·코드·라운드(+ 히든 코어), 왼쪽 띠는 모드 기록의 색, 고른 줄이 그 색으로 밀려 나오고 ✓; 목록은 늘 스크롤되고 열 때 고른 줄이 가운데로. 왼쪽 요약·그림은 고른 등급의 것. 고른 등급은 `lobby.grade`로 기억. 휴대폰(높이 520 이하)은 코드 열을 뺀다. 대기실: 단독 방 요약·모드 막대에 등급 이름과 코드, 방장이 모드 막대로 여는 같은 화면에서 등급을 바꾼다(`room.setDifficulty { grade }`). 경기 화면(브리핑 머리·HUD·결산)의 난이도 꼬리표는 경기의 `modeId`로 등급 이름을 쓴다(`DifficultyTag modeId`, `shared/seasons.js modeGrade`).
- 「시뮬레이션 선택」의 인원 줄은 두 시즌 모두 있다(연합 시뮬레이션·연합 매칭; 기억된 인원 `lobby.size`도 두 시즌이 같이 쓴다). 8인 방·본판 화면은 「8인 협동 모드 화면」 그대로.
- [추정·화면] 줄의 모양·간격·색 띠 — 공식 규정 등급 목록(`auto_chess_mode_choice_view` + `autochess_difficulty_item`)은 아직 그리지 않았다. 그 프리팹 그림·규정 모드 아이콘은 후순위(관리자 결정 2026-11-11).
- 시험: `test/season-grades.test.js`(모드 ID, 프로토콜, 실제 경기 경로의 등급 모드, 로비의 등급·8인 받기·커스텀 받기·인계, 전략 목록, 설명 문구), `test/ui/season-grades-ui.test.js`(등급 목록·모드 기록 읽기·경기 화면 꼬리표), `test/match/custom-enemy-types.test.js`(규정 등급 12 커스텀 판의 실제 경로: 고정 적 유형·금지 수 5, 맹약은 3·4로 자름).

## 1인 규정 브리핑 두 단 (2026-11-18, 관리자 결정 — 시안 2판)

1인 규정(`m.public.bondGroups`가 있는 판 — 서버 규칙은 `sim.md` 「1인 규정 핵심 맹약 두 묶음」)의 판 시작 1/3 「시뮬레이션 정보 확인」은 공식 정보 화면
(`ui/autochess/[uc]autochessouter.ab` `auto_chess_stage_info_state` → `prefab_auto_chess_stage_info_view`)의 두 단으로 그린다(`screens/briefing.js GroupsMain`,
`css/screens/briefing.css` `.brief2`·`.bgrp`). 기준은 공식 CN 화면 셋(규정 등급 5·20·4, 2026-11-18)과 프리팹 값. 맹약 하반기·협동 규정 등 두 묶음이 없는 판은 예전 배치
그대로(위 「본판 정보의 맹약·결장 오퍼레이터를 공식 정보 화면 모양으로」).

- **크기**: 공식 캡처에서 이 화면은 1280 × 720 캔버스의 0.9배로 그려진다(프리팹 단위 = 화면 높이 / 800 — 묶음 판 428.7 → 386 px 등). 왼쪽 880(+ 스크롤 자리 14) ·
  사이 12 · 오른쪽 350(`panel_enemy_info`). 그 배율이면 16:9 화면 좌우 여백이 넓어, 우리 `--u`는 화면 폭 − 좌우 .2rem을 1256단위에 맞추고 화면 높이 / 730에서 멈춘다
  (관리자 결정 2026-11-18 — 공식 배치 비율은 그대로, 크기만 약 1.1배). 휴대폰도 두 단 그대로, 오른쪽 열을 좁히지 않는다(관리자 결정 2026-11-18) — 우리 `html` 글자 크기 하한 때문에 공식 비율보다 큼.
  안내 문구는 한 줄에 맞게 글자를 줄인다(공식 bestFit; 칸이 글 폭만큼 늘지 않게 `min-width: 0`).
- **왼쪽(스크롤)**: 핵심 맹약 제목(`img_group_title` 9칸 + 빛살 아이콘) → 안내 문구(`text_tips`, 한 줄 bestFit — 줄어들다 9 px에서 줄바꿈) → 두 묶음
  (`auto_chess_single_mode_bond_group`: 판 428.7 × 264.64 둘, 바탕 `img_single_choose_bg`; 묶음 목록의 1·3·5번째가 위 줄, 2·4번째가 아래 줄 — `item_container_1…5`;
  고른 판은 `Image_select_text`(「ALLIANCE ACTIVATED」 + 체크, 맹약 칸보다 **뒤** 층) · 아래에서 올라오는 `img_blur_bond` · 아래 막대 `img_bond_group_select` · 왼쪽 위 빗금
  `img_select_decorate`(#01f5bc 20 %), 안 고른 판은 바탕만에 회색 맹약 + 금지 표시) → 부가 맹약 제목(날개 아이콘 + D에 든 부가 맹약이 있으면 칩
  「部分盟约所含干员阵容不完整」, `img_bond_title_tip_bkg`) → 부가 맹약 한 줄 10칸(피치 86, 줄 간격 141) → 금지 오퍼레이터(예전 맹약별 묶음 그대로). 맹약 이름은 켜짐·꺼짐 모두
  #828282(공식 실측). 그림은 CN 클라 추출물 `season/act3autochess/stageinfo`(`tools/local-extract/season_ui.py`의 `prefabs` 한 줄), 없으면 단색.
- **누르기**(관리자 결정 2026-11-18): 묶음 판을 누르면 그 묶음을 고른다(`g.bondGroup`, 준비 완료 전까지 몇 번이든, 서버 답을 기다려 바뀜); 판 안 맹약 아이콘을
  눌러도 그 판을 고르는 것이고, 맹약 상세 창은 열리지 않는다(브리핑의 핵심·부가, 아래 「다른 곳」의 읽기 전용 칸 모두, 관리자 결정 2026-11-18 — 시안 2판의 「아이콘은 상세」를 바꿈; 맹약의 내용은 툴팁, 「맹약 아이콘의 상세 툴팁」). 처음은 왼쪽 묶음 [추정·화면: 관리자 기억 — 누르는 장면·첫 화면 녹화 없음]. 공식 화면에 「激活第N组」
  단추는 없다.
- **오른쪽**: 전장 미리보기(`map_preview` 330 × 187 + `bg_map` 틀 + 돋보기 `img_check` — 누르면 큰 그림 창), 리더(`enemy_leader`: `img_enemy_frame` 안 초상,
  「敌方领袖」 꼬리표 `bg_enemy_title` #f4a710, 이름), 특훈 적 줄(`enemy_type`: `bg_enemy_type`, 아이콘, 이름). 전장 이름·「전장 무작위 (총 N개)」 꼬리표는 없다(공식처럼, 관리자 결정
  2026-11-18). 리더 줄·특훈 적 줄을 누르면 그 아래에 우리 설명(리더: 「N라운드 · 최종 공세」와 능력, 특훈 적: 설명 글)이 열린다(관리자 결정 2026-11-18 — 공식은 누르면 무엇이
  나오는지 모름 [추정·화면]).
- **다른 곳**: 전략 선택·선발 편성 확정 3/3의 「시뮬레이션 정보」 창(`matchInfo.js MatchInfo`)은 핵심 줄 대신 같은 두 묶음 칸을 읽기 전용으로(고른 판 표시, 상세·
  고르기 없음), 부가 맹약 제목에 칩, 회색 범례 줄 없음. 판 안 서랍 「시뮬레이션 정보」 탭(`enemyDrawer.js InfoTab`)은 그 창과 같은 `MatchInfo`라 같은 칸이 읽기 전용으로 나온다(누르기 없음 — 판 중
  맹약 상세는 맹약 줄에 있음). 모두 관리자 결정 2026-11-18, 1인 규정에서만.
  휴대폰 서랍(740 터치: 그때 서랍 296 px, 칸 걸음 31 px, 2026-12-22부터 서랍 346 px)에서는 9 px 하한의 맹약 이름(4–5글자 36–41 px)이 서로 붙어(「우르수스빅토리아」), 이름이 칸 걸음보다 넓으면
  (`BondGroupsView`가 재서 `.is-narrow`) 묶음마다 다섯 맹약을 목록 순서로 한 줄, 두 묶음을 위아래로 그린다 — 걸음 54 px, 고른 판은 민트 테두리 + 아래 막대,
  ALLIANCE ACTIVATED·흐림·빗금은 뺀다(관리자 결정 2026-11-18, 시안 B: 다른 안은 서랍 넓히기·이름 줄임표). 전략 선택 창(걸음 64 px)과 데스크톱 서랍은 두 줄 그대로.
  재발 방지: `test/ui/match-info.test.js` 「the drawer on a phone」.
- **한국어**: 안내 문구 「이번 시뮬레이션에서 활성화할 맹약 묶음을 하나 선택하세요. 선택하지 않은 맹약은 이번 시뮬레이션에 등장하지 않습니다」, 칩 「일부 맹약의 오퍼레이터 편성이
  불완전함」 — KR 서버에 없는 CN 전용 문구의 손 번역(관리자 결정 2026-11-18) [추정·자료 없음: KR 클라 문구가 나오면 바꿈]. 영어도 우리 번역.
- 공식과 아직 다른 점(이 절 밖): 위 띠(ui-T)·아래 준비 줄·두 열 사이 스크롤 막대·안내 문구 색(프리팹 #1f7663, 캡처가 더 밝아 #4a8a78)·부가 맹약 줄마다 바탕·금지
  오퍼레이터 칸 모양(공식은 「本局禁用干员」 한 칸 — 끝까지 본 공식 화면 없음).
- 시험: `test/ui/match-info.test.js`(실제 경기 경로의 규정 등급 5·4 판 — 모델의 두 묶음과 고르기 뒤, `MatchInfo`의 읽기 전용 칸·칩·범례 없음, 묶음 칸 배치·누르기, 제목 아이콘).
  화면 [화면 미확인].

## 규정 전투 HUD 모드 표시 (2026-11-18, 관리자 결정)

- 공식: CN 클라 전투 화면 `auto_chess_battle_ui_page`의 `panel_info/panel_mode`(왼쪽 위에서 116.2 / −20, 76×24 — 맹약 하반기 EN 클라에서 핑이 있던 자리)에
  `mode_info_panel`, 핑 `panel_ping`은 그 아래(109.7 / −56). EN 클라에는 이 프리팹이 없다. 공식 CN 화면(2026-11-18, 험지 시뮬레이션): 나가기 버튼 오른쪽에
  모드 문양 + 「险境模拟」, 그 아래 「100ms」 — **모드 표시와 핑을 합친 높이가 나가기 버튼 높이와 같고**, 모드 이름은 문양과 같은 색이며, 핑에 「PING」 같은
  말이 없다.
- 프리팹: `img_mode_title` 175×68(scale 0.8, 상자 가운데) + `text_mode_name`(16, best fit 1–16, 폭 86, 가운데에서 오른쪽 25). 그림 `modeinfotitle`
  `img_title_mode_<training|funny|normal|hard|abyss|fast>` 여섯 장 = 표 `modeDataDict[].modeDifficulty` 여섯 값(우리 `config.modes[].difficulty`).
- 우리(`ui/battleArt.js ModePanel`·`modePanelArt`, `ui/hud.js`): 시즌 추출에 그 모드의 그림이 있으면(규정) 작은 난이도 글자(`DifficultyTag`) 대신 이 표시를
  맨 위에, 핑을 아래에 두고 둘을 나가기 버튼 높이에 맞춘다(프리팹 24 + 12 + 24 = 60 단위를 버튼 높이 `--exit-h`로 — 문양 위가 버튼 위, 핑 아래가 버튼 아래; 관리자 결정
  2026-12-23, 프리팹 자리 모드 116.2, 20 · 핑 109.7, 56은 공식 크기 단추 옆 자리라 쓰지 않음). 휴대폰(높이 600 이하)은 60단위 = 줄인 나가기 판 높이(아래 「판 밖 나가기 단추」). 이름은 우리 화면의 모드 이름(규정 등급 n·고속 시뮬레이션·협동 난이도 이름), 색은 표 `modeColor`(`config.modes[].color`). 문양이 상자 왼쪽
  8.8 단위 밖으로 나와 나가기 단추에 닿지 않게 상자를 9 단위(휴대폰 6.5) 안으로. 배지 크기가 바뀌면(8인 휴대폰) 글자를 다시 맞춘다(`ResizeObserver`). 좁은 휴대폰(740)에서는 글자가 위 가운데 막대 4 px 앞에서 멈추고 줄어든다
  (best fit). 맹약 하반기도 같은 배치(관리자 결정 2026-11-18): EN 클라에는 이 패널이 없어 맹약 자기 난이도 아이콘(`modeIcon/mode_<난이도>_icon`, 최대
  35×35 — 난이도 글자가 쓰던 것)을 규정 그림의 문양 자리(높이 24, 상자 왼쪽에서 3.6 단위가 가운데)에 그리고, 그림의 빛 대신 모드 색 빛을 두른다. 이름은 그
  난이도 이름, 색은 맹약 표 `modeColor`. 아이콘이 없으면 예전 난이도 글자.
- 그림을 `modeDifficulty`로, 이름 색을 `modeColor`로 고르는 것은 공식과 같다(공식 클라에서 확인). 패널 `AutoChessBattleUIModeInfoPanel`이 받는
  `AutoChessBattleUIModeInfoModel`에는 `modeName`·`modeThemeColor`(색)·`difficultyType`(표 `modeDifficulty`와 같은 enum) 셋뿐이고, 그림은
  `AutoChessUtil.LoadModeTitleInfo(diffType)`가 `img_title_mode_{0}` 이름으로 고른다. 색은 `ui_color_graphic`에 들어가는데 이 노드가 물들이는 것은
  `text_mode_name` 하나라 그림은 물들지 않는다. 채우는 함수의 본문은 CN 전용이라 읽지 못했다. 표의 모드 줄에 색은 `modeColor` 하나뿐이고, 같은 세 값을 채우는
  판 시작 화면의 두 모델(EN `AutoChessStageInfoViewModel`·`AutoChessBandChooseViewModel`)은 표의 `name`·`modeColor`·`modeDifficulty`를 그대로 옮긴다.
- 재발 방지: `test/ui/official-ui-gaps.test.js` 「规程 mode badge over the ping」(모든 규정 모드의 `modeDifficulty`에 그림이, 모든 맹약 모드에 `modeIcon`이 있는지 — 추출물이 없으면 건너뜀,
  HUD 배치·핑 글자·높이 규칙). 시안·공식 화면·구현 캡처는 관리자 기록. 화면 [화면 미확인: 실제 판].

## 규정 특질 문구의 숫자 `{showtag_value_1}` (2026-11-13)

- 규정 표의 특질 8종(일반·정예 16개)과 장비 정기 예금 통장(`chess_item_3_15_e_a`, 효과 `eff_acarm129`·`eff_acgarm129`)은 문구에 숫자 자리 `{showtag_value_1}`를 둔다(표의 `showTag` 'single'). 아스트젠 더 라이트체이서(`garrison_121`) 「이번 라운드에서 자금을 3 소모할 때마다(소모: 자금 N)」, 타락사쿰·클로저·시(`garrison_36`·`125`·`128`) 「획득: N명」, 안젤리나(`garrison_91`·`236`) 「갱신: N회」, 오로라(`garrison_50`) 「+N」, 불피스폴리아(`garrison_74`) 「N회 무료 갱신」, 정기 예금 통장 「자금 N 획득」. 전에는 이 자리를 채우는 곳이 없어 변수 이름이 그대로 보였다.
- **공식 표에서 확인**: 같은 기물의 카드 문구(`charChessDataDict` `desc`)에는 셈 괄호가 없고, 자라는 특질은 첫 값(오로라 +1, 불피스폴리아 1회)이 적혀 있다. 그래서 숫자를 모르는 곳은 그 모양을 따른다.
- 구현(`shared/showTag.js`): 서버가 플레이어의 숫자를 보낸다 — `m.private.showTags {garrisonId: n}`(이번 라운드 `ps.round`의 소모 자금·갱신·획득 수, 자라는 특질은 다음 발동이 줄 값: sim의 `growingValue`와 같은 식), 장비 조각 보기의 `showTag`(정기 예금 통장이 지금 주는 자금: `items/meta.js`가 주는 값과 같은 식). 화면은 자기 기물·자기 상점 카드의 특질(`detailPanel.js garrisonText`, `resolveDetail`이 `showTags`를 붙임)과 장비 카드(`itemText`, 보상 카드는 `choiceOverlay.js`)를 그 숫자로 채운다. 남의 기물·편성 화면처럼 숫자가 없으면 셈 괄호를 빼고 자라는 특질은 첫 값, 정기 예금 통장은 들어온 라운드의 값(0)을 쓴다. 그래도 남은 자리는 `richText.js parseRichText`가 지워 변수 이름은 어디에도 나오지 않는다.
- 시험: `test/ui/show-tag.test.js`(실제 구매·갱신·획득 경로의 숫자, 보이는 값 = 실제로 주는 값, 시즌의 모든 중국어·한국어 문구에 변수 이름이 남지 않음).

## 화면 켜짐 유지 (2026-11-13, 관리자 결정)
- 설정 「일반」 탭 「화면 켜짐 유지」(`保持屏幕常亮`, `screenWakeLock`): 꺼짐 / **전투 중**(기본) / 항상. 공식에 없는 편의 기능이다. upstream PR #574(`e37af906a`·`b21f11869`·`be6f35dad`·`db1998eba`)를 손으로 옮겼는데, upstream의 「전투 중 자동 + 전체 화면에서 켜짐 유지」 토글 대신 세 갈래 하나로 바꿨다(관리자가 고른 시안 B). 이유: iPhone에는 요소 전체 화면이 없어(홈 화면 앱도) upstream 토글이 iPhone에서 아무 일도 하지 않는다. 「항상」은 전체 화면과 상관없이 페이지가 보이는 동안 잡는다.
- 자리: 「화면」 탭이 아니라 「일반」 탭 — 그림이 아니라 기기 동작이라 언어·리소스 받기와 같은 부류이고, 휴대폰에서 탭을 열자마자 보인다(관리자 결정).
- 모든 기기에 같다: PC 브라우저(크롬·엣지 84+, 사파리 16.4+, 파이어폭스 126+)에서도 모니터 절전·화면 보호기를 막는다. 페이지가 숨으면 놓는다.
- 잡는 곳은 앱 하나(`main.js App` → `ui/device.js useScreenWakeLock`): 「전투 중」 = 판 화면이고 결과가 없고 `isCombatPhase`(작전·연합 방어·최후 공세·숨은 핵)인 동안, 자리든 관전이든. `installScreenWakeLock`은 upstream 그대로 — 보일 때 요청, 숨으면 놓고 다시 보이면 새로 요청, 실패하면 다음 터치·포인터에서 한 번 더, 그래도 안 되면 조용히 넘어감, 늦게 온 잠금은 바로 놓음.
- iOS(`ui/device.js isIOS`: iPhone·iPad·iPod, 터치 Mac 모습의 iPadOS)에서는 안내 끝에 「홈 화면에 추가한 앱은 iOS 18.4 이상에서 작동하며, 저전력 모드에서는 작동하지 않을 수 있습니다」. WebKit 버그 254545: 홈 화면 앱에서 Wake Lock이 요청은 받지만 화면이 꺼짐 — iOS 18.4에서 고쳐짐. 저전력 모드는 시스템이 무시한다. [화면 미확인] 실제 iPhone·Android에서 꺼지지 않는지.
- 시험: `test/ui/wake-lock.test.js`(값과 기본, 문구, 일반 탭 자리와 App 연결, 잠금의 생애, `isIOS`), `test/ui/gameLogic.test.js` 「sanitizeSettings」. Windows Chrome(2026-11-13, 1920×1080): 기본 「전투 중」은 판 밖에서 요청하지 않음, 「항상」이 요청, 「꺼짐」이 놓음, 선택이 저장됨.

## 한국어 줄바꿈 (2026-11-14, 관리자 제보)
- 한국어 팩은 `word-break: keep-all; overflow-wrap: anywhere`로 줄을 바꾼다(`public/i18n/ko/ko.css`). `anywhere`에서는 상자의 최소 폭(min-content)이
  글자 하나라, 글이 직접 들어 있는 가로 flex 줄이 1–2 px만 모자라도 항목들이 줄어들며 짧은 낱말을 글자마다 끊는다. 제보 셋: 단계 헤더(브리핑·전략 선택)
  「2 / 2 · 전략 / 선택」(`.stephead__title`), 오퍼레이터 상세 카드 스킬 탭의 「초 / 기」와 SP 숫자(`.dsp__num`), 줄일 수 없는 라벨은 반대로 단추 밖으로
  나감 — 전략 선택에서 팀원이 고른 전략의 「팀원 선택 완료」(队友已选)가 「건너뛰기」 위로. 관리자 화면에서 왜 모자랐는지(글꼴·브라우저)는 재현하지 못함:
  Windows Chrome 목업에서는 1600×900–380 px 폭 모두 헤더가 한 줄이었고, 줄을 1–2 px 좁히면 제보와 똑같이 깨졌다.
- 고침: 짧은 낱말을 담는 flex 줄에 `white-space: nowrap` — `.stephead__title`, `.dsp__num`, 같은 검사가 더 찾은 `.draft-detail__hp`(「초기 HP 45」의
  숫자)와 `.funds__collapse`(「접기」). 「팀원 선택 완료」는 ✓ 없이 작은 글씨로, 낱말 사이에서만 줄을 바꾼다(`.draft-pick--taken`). 목업
  (`public/dev/game-mock.html`)도 `index.html`처럼 `ko.css`를 불러 `?lang=ko`가 한국어 화면 그대로 보인다.
- 함정: 글이 직접 들어 있는 가로 flex 줄(단추·꼬리표·숫자 칸)에 짧은 낱말을 넣을 때는 `white-space: nowrap`을 준다. 화면 폭에서 재현되지 않아도 줄이
  1 px 모자라면 깨진다. 긴 단추 라벨은 nowrap 대신 낱말 사이 줄바꿈을 허락한다.
- 재발 방지: `test/ui/ko-linebreak.e2e.test.js`(SP_E2E; 목업 화면 넷 × 1920·1280·960 폭 — 끊긴 짧은 낱말, 2 px 좁히면 끊기는 flex 줄, 단추 밖 라벨).

## 번역 짝: 다른 서버가 번역한 CN 문장 (2026-11-22, 관리자 제보)
- 제보 「의태 물질」: 규정 장비 의태 물질(`chess_item_5_03_e_a`, 스킬 `sktok_acarm069_1`)의 한국어 설명이 「같은 맹약」인데 규정 원문은
  「同阶」(같은 티어)이고 동작도 같은 티어다. 원인은 `tools/build-i18n.mjs`의 짝짓기: 지금 CN 표와 KR 표를 같은 경로(ID)로 짝짓는데, 규정은
  맹약의 장비 스킬 ID(`sktok_acarm*`)를 그대로 두고 문장만 바꿨고, KR 표의 그 ID는 맹약 문장(「同盟约」)의 번역이다. 그래서 규정 문장에 맹약
  번역이 붙었다(페가수스의 랜스·투구의 수치와 조합, 호출 모듈·간이 통신기의 「첫 번째 맹약」, 박사의 홀로그램·비콘, 「HP」 → 「최대 HP」 등 18문장).
- 고침(원인 제거): 다른 서버의 표는 CN 표를 몇 달 늦게 번역하므로, 대상 문장은 그것이 번역한 CN 문장과 짝짓는다 — 맹약 마지막 데이터인
  `tools/gamedata-url.mjs` `TRANSLATED_GAMEDATA`(활동 표를 고정한 커밋)의 CN 표. 지금 CN 문장은 같은 경로의 그 문장과 같을 때만(태그·공백 차이는
  같은 문장) 짝을 얻는다. 바뀐 문장은 손 번역(`public/i18n/ko/manual.json` 「규정 장비 설명 — 임시 번역」, KR 표 문장을 바뀐 데까지 그대로)으로
  간다. 기본 시즌(`data/i18n/ko.json`)은 한 칸도 바뀌지 않았고, 규정 시즌 파일은 틀린 짝 86칸이 손 번역으로, 맞는 짝 12칸(협동방어·투자자·
  조화·독행 효과 — 규정 문장이 옛 CN 문장과 같음)이 새로 붙었다. 영어·일본어·번체 팩은 같은 86칸이 중국어로 돌아갔다(그 언어엔 규정 손 번역이
  없음). `tools/i18n/kr-style.mjs`도 같은 CN 표로 짝짓는다.
- 남는 것: 고정 커밋보다 먼저 CN이 바꾼 문장을 KR이 아직 옛 문장으로 둔 경우는 잡지 못한다(그때는 두 CN 표가 같음). KR 서버에 규정이 나오면 손
  번역은 KR 표로 바꾼다(그때 KR 표가 번역한 CN 커밋으로 `TRANSLATED_GAMEDATA`를 옮긴다).
- 재발 방지: 원인 제거 — `build-i18n.mjs`가 `TRANSLATED_GAMEDATA`의 CN 표를 읽어 짝을 고른다; 시험 `test/i18n-data.test.js` 「a text the current CN
  tables rewrote under the same id is not paired」.

## 데이터를 다시 만들면 모든 언어의 게임 문구 덧씌우기도 (2026-12-13)
- 증상: `data/`에 새 기록(선발 오퍼레이터·새 모듈)이 들어간 커밋 뒤 영어·일본어·번체 화면에서 그 이름·스킬이 중국어로 보였다. 선발 넷을 넣을 때 한국어 팩만
  다시 만들어 en·ja·zh-TW에서 그랬고, 이날 다시 만들자 모피어스(오퍼레이터, `char_4152_morphs`)와 기물 둘(`chess_char_5_15_b`·`chess_char_6_01_b`)의 새
  모듈 특성이 네 언어 파일에 새로 들어왔다(빠진 칸만, 없어진 칸 0).
- 원인: 덧씌우기(`data/i18n/<언어>.json`과 시즌 파일)는 `tools/build-i18n.mjs`(한국어는 `tools/i18n/build-ko-pack.mjs`)를 따로 돌려야 만들어지는데,
  `test/i18n-data.test.js`는 번역의 중국어 원문이 바뀐 칸(낡은 칸)만 잡고 새 기록의 빠진 번역은 못 잡는다.
- 지금: `tools/build-data.mjs`가 저장소의 `data/`에 쓴 뒤 en·ja·zh-TW 덧씌우기와 한국어 팩을 이어서 다시 만든다(약 10초, `--offline`·`--quiet`를 넘김;
  다른 `--out`(시험)은 건드리지 않고, `--no-i18n`이면 건너뜀). 하나가 실패하면 build-data도 1로 끝난다.
- 재발 방지: 원인 제거 — `tools/build-data.mjs rebuildTextOverlays`.

## upstream v0.4.0 규정 화면 작은 것들 (2026-11-15, 손 이식)

upstream v0.4.0 대조에서 받은 화면 수정(`docs/rules/upstream.md` 「하드 포크 뒤 손 이식한 기능」).
- **시뮬레이션 포기가 실패하면 판에 남음**(upstream PR #879 `f681850d`·`c6c30652`): `ui/matchChrome.js quitMatch`는 `g.leave`가 받아들여지면(또는 이미 방 밖
  `NOT_IN_ROOM`) 그것으로 끝 — 서버가 그 요청에서 이미 자리를 뺀다(`server/lobby.js routeGame`). `room.leave`는 돌아가는 판이 없을 때(`WRONG_PHASE`)만 보낸다.
  요청이 실패하면(`OFFLINE`·`TIMEOUT` 등) 토스트만 띄우고 화면을 그대로 둔다 — 서버가 자리를 놓았다는 근거가 없으므로 다시 누르거나 재접속하면 된다. 전에는 실패해도
  로비로 보내 자리는 판에 남은 채 화면만 떠났다. 시험: `test/ui/quit-failure.test.js`(upstream 그대로).
- **「클라이언트 버전이 서버와 다릅니다」 문구는 hello 거절에만**(upstream `c3524c1e`): `net.js NetError`는 서버 hello의 프로토콜 검사(`BAD_MSG`
  「version mismatch: server N」)일 때만 새로 고침 문구로 바꾸고, 설명에 「version」이 들어 있을 뿐인 다른 거절은 제 문구를 쓴다. 시험: `test/client-static.test.js` 「errorText / NetError」.
- **적 웨이브 미리보기에서 숨은 맹약 원판이 클릭을 가로챔**(upstream #892 `72caf0888`): 미리보기(`.gm.is-pen`)에서 흐려진 맹약 줄·효과 열은 흐려진 뒤
  `visibility: hidden`(돌아오면 바로 보임). `pointer-events: none`만으로는 Windows Chrome이 흐려진 원판을 눌러 맹약 창이 열렸다.
- 함정: 화면에서 흐리게 숨기는 층(opacity 0)은 `pointer-events: none`만 믿지 말고 흐림이 끝난 뒤 `visibility: hidden`을 함께 준다(위 #892).
- 재발 방지: `test/ui/pen-hidden-hud.e2e.test.js`(CSS 검사는 늘, 두 렌더러의 실제 클릭은 SP_E2E).
- **적 웨이브 미리보기와 정찰**(2026-12-25): 미리보기를 연 채로 카메라가 다른 보드에 들어가면 미리보기는 닫힌다(`screens/game.js setCam`). 예외는
  미리보기를 **연 바로 그 보드**(`penRef.over`: 정찰하는 필드 id, 자기 정비 보드는 null)가 들어올 때다. 정찰을 시작하면 배너가 먼저 뜨고 보드는 `g.watch` 답으로
  늦게 오며, 정찰한 팀원의 보드·대기열·효과가 바뀔 때마다 서버가 보드를 다시 보낸다(`Match._notifyPrepScouts`). 전에는 그때마다 미리보기가 저절로 닫혔다. 미리보기를
  연 채로 다른 팀원을 보거나 「돌아가기」를 누르면 전처럼 닫히고 그 보드가 보인다. 재발 방지: `test/ui/mock.e2e.test.js` 「scouting a teammate in prep」(SP_E2E).
- 받지 않음: 리더 순위 글자의 「文字大小」(upstream `fe5b2228`) — 우리 포크에는 글자 크기 설정이 없다(순위 창도 우리 것 `.bdmg`).
- **전략 선택의 「범용형 전략」·「맹약형 전략」 머리**(관리자 결정 2026-11-15, 시안 A; upstream `042f47d3`·`7a52854a`, 공식 녹화 BV11NW869ELq 4부 0:28·
  BV13LWM6BEvY 1판 1:36): 규정 전략은 표 `bandType`이 GENERAL 44 / BONDRELEVANT 17이고 `sortId`가 GENERAL을 앞에 둔다. 전략 격자(`screens/bandDraft.js`
  `BAND_SECTIONS`)는 종류가 바뀌는 자리에 네 칸 너비 머리를 넣는다 — 작은 아이콘 칸(왕관 / 고리) + 대괄호 [ 이름 ]. `bandType`이 없는 시즌(맹약 하반기)은 머리 없음.
  한국어 「범용형 전략」·「맹약형 전략」은 KR 서버 말투로 손 번역(CN 전용; 「泛用」 → 「범용」).
- **임기응변 창 접기·펼치기**(관리자 결정 2026-11-15, 시안대로; upstream `7a9d225f`·`d4dd2318`, 공식 비밀 상점 BV13LWM6BEvY 9판 29:44): 카드 격자 마지막 열 바로
  오른쪽에 「접기」(`ui/choiceOverlay.js`, 격자의 넷째 열(8인은 다섯째)에 0 폭으로 넣어 카드 자리는 그대로). 누르면 창이 사라져 보드가 보이고, 화면 오른쪽 끝
  가운데(휴대폰은 36 %, 상점의 배치 인원 글자 위)에 「펼치기」 단추 — 그 임기응변의 이름, 내가 아직 고를 차례면 민트빛. 새 임기응변(다른 종류·라운드·카드)은 펼친 채로
  열린다. 교편(개인 선택)·지령 바꾸기·임계의 두 걸음도 같다. 접힌 모양은 우리 것이다: 공식은 CN 규정 판의 프리팹 `autochess_battle_effect_choose_panel`에만 있고(EN 판에는 접기가 없음) 같은 자리의 단추 하나(`btn_close`,
  가운데에서 오른쪽 600, 100×100, `part_close` ↔ `part_show`)와 접힌 층 `group_hide`(검정 30 %, 가로줄 무늬, 아래쪽 안내 띠 `waiting`)다.
  접힌 동안에는 선택 화면이 없는 때와 같은 HUD다: 선택 화면이 가리던 맹약 줄과 「적용 중인 효과」 줄이 다시 보이고 왼쪽 아래 단추도 평소대로다. 접힘은 게임 화면이 갖고(`useChoiceFold`)
  `.has-sp`·`.is-over-choice`는 펼친 동안(`choiceOpen`)에만 붙는다. 공식 화면에서 선택 패널(`panel_effect_choose`)은 HUD(`panel_hud`) 위에 겹치는 층이고, EN 판에서 선택 화면이 열렸는지를 읽는 것은
  그 패널뿐이라 맹약 줄은 꺼지지 않는다. [추정·CN: 접을 때의 코드는 못 읽었고, 층 순서와 30 % 어둡기로 보아 맹약 줄이 비쳐 보인다] 재발 방지: `test/ui/bond-collapse.e2e.test.js`(임계 고르기와 임기응변, 데스크톱·휴대폰).
- **S.W.E.E.P. 넷째 탭 「장비 보고서」**(관리자 결정 2026-11-15, 시안대로; upstream `377fb09c`·`2f07ea84`, 공식 보고서 BV11NW869ELq 1부 ≈ 33:20): 시즌 스위치
  `equipReport`(규정)일 때만(`screens/sweep.js reportTabs`). 오른쪽은 기본(진급 아님) 장비를 티어 1–6 절로, 절 안은 `shopSortId` 순(상점에서 빠진 것도 넣음 —
  공식 4티어 줄에 상점이 안 파는 것이 있음). 왼쪽은 아이콘(티어 칩)·이름·「기본 효과」·「랭크업 효과」(`goldenId` 기록의 글, 없으면 칸 없음)·설명글. 「进阶」은 KR 공식어
  「랭크업」. 기억된 탭이 장비인데 맹약 하반기를 보면 맹약 보고서로.
- 함정: 그리드 칸(auto 줄) 안 상자의 퍼센트 높이는 auto로 풀려, 그 안 이미지의 `height: 100%`가 듣지 않는다 — 장비 보고서의 세로로 긴 아이콘이 칸 밖으로
  나갔다(Windows Chrome에서 잼, 관리자가 시안에서 「카드 안에 안 잘리게」). 아이콘 상자는 `position: absolute; inset` + flex로 높이를 정한다.
- 재발 방지: `test/ui/sweep.test.js`(장비 보고서 탭·행·아이콘 상자), `test/ui/bandDraft.test.js`(규정 전략의 종류마다 머리 하나), `test/ui/playtest4.test.js`(접기·펼치기).

## 설정 리소스 탭 (2026-11-16, 관리자 결정 — 리소스 받기 2안 시안 그대로)

- 공식에 없는 화면(우리 리소스 받기). 스킨 데이터가 리소스 목록의 묶음이 되어(`docs/rules/render.md` 「스킨 모델 소재」 「리소스 목록의 묶음」) 설정에
  「리소스」 탭을 「일반」 바로 뒤에 둔다(`ui/settings.js SETTINGS_TABS`). 시즌은 나누지 않는다(관리자 결정 2026-11-07·2026-11-13). 음성 언어는 「사운드」 탭 그대로.
  탭은 미리 받기가 되는 곳에서만 보인다 — 보안 연결이 아니거나 서버에 목록이 없으면(`resources.js` `phase: 'off'`) 탭이 없고, 그 탭이 마지막이었으면 「일반」으로 연다.
- 머리 두 개(작은 영문 GAME·SKIN, 둘째부터 위 구분선 — `css/resources.css .res-group`), 줄마다 설명은 조작 열 밑(라벨 열 3.3rem + 간격만큼 들여 씀):
  - 「리소스 미리 받기」(`ui/resourceUi.js ResourceSetting`, 「일반」에서 옮김): 묶음 밖 파일만 센다 — 받을 것이 있으면 「받기 N MB」, 받는 중이면 「리소스 받는 중 N%」,
    다 받았으면 「모두 받음」과 전체 크기. 설명: 전장·오퍼레이터·이펙트·음성을 모두 받고 새 시즌도 함께 받는다는 것과 음성 언어는 「사운드」 탭.
  - 「스킨 데이터」(`SkinPackSetting`, 상태는 `skinPackState`): 꺼짐이면 켜기 스위치와 「약 N MB」(묶음 전체). 켜면 `setResourcePack('skin', true)`로
    받고, 받는 중이면 스위치 대신 「스킨 받는 중 N%」·막대·「받은 / 전체 MB」·「일시정지」 단추, 일시정지면 스위치·막대·「계속 받기」, 다 받았으면 스위치와 크기.
    끄면 `setResourcePack('skin', false)`로 받은 스킨 파일을 지운다.
  - 「일러스트 화질」(2026-11-17 관리자 결정, 시안 A, `ui/resourceUi.js IllustChoice`, 위 「정비 화면 HUD」의 원본 해상도판): GAME 머리 아래 「리소스 미리 받기」
    다음 줄, 음성 언어 줄과 같은 두 칸 단추 [표준 | 고화질]. 설명(문구 관리자 확정): 「고화질은 원본 크기로, 표준보다 약 {N} MB를 더 받습니다. 스킨 데이터를
    받았다면 {M} MB가 더 늘어납니다.」 — N·M은 손 숫자가 아니라 리소스 목록에서 계산한다(`illustDiff`: 묶음마다 `r: 'hi'` 크기 − `r: 'lo'` 크기, `resStore.illust`;
    목록에 스킨 묶음의 짝이 없으면 둘째 문장 없음, 짝이 하나도 없으면 줄 자체가 없음). 같은 단추가 미리 받기 동의 카드에도 있다(카드에는 스킨 데이터 줄을
    넣지 않음 — 관리자 결정 2026-11-17, 스킨은 이 탭에서만).
  - 「다른 플레이어 스킨」(설정 `otherSkins`, 기본 켬, upstream 「显示其他玩家的皮肤」과 같은 이름): 스킨 데이터를 고르기 전에는 흐리게 막아 두고 「스킨 데이터를 받으면
    쓸 수 있습니다」. 이 값을 읽어 남의 유닛을 기본 모습으로 그리는 것은 렌더 쪽 일이다(아직 없음 — 묶음 mix-D 렌더 게이트).
- 크기를 나눠 보임: 미리 받기 동의 카드의 크기(`pendingBytes`)는 고른 묶음의 파일도 센다. 탭은 `resStore.sizes`(묶음 밖 `''`과 묶음마다 `{ total, left }`,
  `left` = 목록 해시대로 캐시에 없는 것; 받는 동안 파일마다 줄임)로 둘을 나눠 보인다. 고른 적 없는 묶음도 `total`이 있어 「약 N MB」를 보인다.
- 일시정지(시안의 「일시 중지」 단추, 낱말은 게임의 「일시정지」와 같게): 이 페이지에서만(저장 안 함, 다음 방문은 다시 받음). 받는 중인 대기열에서 그 묶음 파일은
  건너뛰고 남은 것이 그것뿐이면 받기를 끝낸다. 「계속 받기」는 다시 받기를 시작하고, 받는 중이면 끝난 뒤 다시 맞춘다. 묶음을 다시 켜면 일시정지도 풀린다.
  시안에 없던 일시정지 상태에서는 스위치를 함께 보여 받는 도중에도 끌 수 있게 했다. 스킨만 받는 중에 「리소스 미리 받기」를 눌러도 끝난 뒤 이어서 받는다.
- 문구: 탭 이름 「资源」(리소스)과 줄·설명 열둘을 `en.json`·`ko/ui.json`에(ja·zh-TW는 영어로 떨어짐), 한국어는 시안 문구 그대로.
- 확인: `test/ui/settings-sections.test.js`(탭 순서·패널 소속·`resOn` 거르기·「资源」 번역), `test/resource-packs.test.js` 「the resource tab…」(크기 나눔·일시정지·
  계속 받기·동의 뒤 나머지)·「skinPackState」, `test/ui/gameLogic.test.js`(`otherSkins` 기본·정리), `test/ui/illust-res.test.js`(일러스트 화질의 크기 계산·설명 문구). 화면은 관리자가 확인(구현 뒤 전후 캡처 반복 없이).
- 재발 방지: `test/resource-packs.test.js` 「the resource tab: sizes in no pack and per pack apart…」 — 일시정지를 빼면(`held`가 늘 거짓) 실패함을 봄.

## 스킨 고르기 (2026-11-16, 관리자 결정 — 리소스 받기 2안의 시안 s4·s5 그대로)

- 공식 위수협약 모드에는 판 밖에서 스킨을 고르는 화면이 없다. upstream `ui/skinPicker.js`의 배치(상세 패널의 「스킨」 칸, 기본 타일 + 세로 초상화 타일)·크게
  보기 창·폰 얼굴 그림 전환·시험을 옮기고, 목록의 출처와 잠금·받기 상태만 우리 것이다. 고른 스킨은 표시 전용이고 시즌을 나누지 않는다(관리자 결정 2026-11-07,
  서버 쪽은 `docs/rules/upstream.md` 「오퍼레이터 스킨 — 선택·공개·전달」).
- 자리: 오퍼레이터 설정(`screens/loadout.js` 상세)과 선발 편성(`screens/diy.js` 상세)의 맨 위, 「잠재능력과 육성도」 앞(`ui/skinPicker.js SkinSection`). 열쇠는
  기물 ID가 아니라 오퍼레이터 charId — 일반·정예·선발 기물이 한 오퍼레이터다. 스킨 목록의 주인은 스킨이 붙는 형태(`tmplId`, 없으면 charId — `docs/rules/render.md`
  「스킨 모델 소재」)라, 다른 형태로 그려지는 기물(`tmplId` ≠ `charId`: 2026-11-21 데이터 전체에서 규정 시즌의 아미야(의료) `char_002_amiya` →
  `char_1037_amiya3` 하나)은 칸이 기물의 `tmplId`도 받아 그 형태의 스킨을 함께 보인다(`ui/skins.js skinRows(catalog, charId, tmplId)`). 선택은 그대로 charId 열쇠
  아래 저장된다(서버 `skinFor`가 charId로 읽음). 2026-11-21 관리자 제보 「아미야 스킨을 추가했는데 스킨 버튼이 안 나옴」: 주인을 형태로 바꾼 뒤에도 칸은 charId로만
  찾아 「기본」 타일만 나왔다. 재발 방지: `test/ui/skin-picker.test.js` 「a chess drawn as another form」(두 화면의 `SkinSection`이 `tmplId`를 넘기는지 포함)·「every
  chess of every season lists the skins of the form it is drawn as」(되돌려 봄).
- 목록(`ui/skins.js buildSkinCatalog`): 스킨 데이터의 두 목록 — `local/spine/skin/skins.json`(스킨마다 주인·일러스트 `illust`)과 `art.json`(아바타·초상화,
  `docs/rules/render.md` 「스킨 모델 소재」 「그림을 받는 곳」). 둘 다 리소스 목록에 있는 작은 파일이라 스킨 데이터를 안 골랐어도 칸을 처음 열 때 받는다(어떤
  스킨이 있는지는 잠긴 채로도 보여야 함). 주인이 소환물인 스킨은 고르지 않는다 — 주인 오퍼레이터의 스킨을 따라간다. 목록이 없는 서버면 칸이 없다.
- 상태(`skinSectionState`, `resources.js skinPackState`에서):
  - 칸 없음: 리소스 받기가 안 되는 곳(`phase: 'off'` — 보안 연결 아님, 목록 없음), 목록에 스킨 묶음이 없음, 스킨 목록 없음.
  - 잠김(스킨 데이터를 안 고름, 시안 s4): 기본 타일이 「사용」, 스킨 타일은 오퍼레이터 자기 그림을 흐리게(회색) 자물쇠 아래 두고 눌러도 아무것도 안 한다. 머리
    오른쪽 「지금은 기본 스킨만 쓸 수 있습니다」, 밑 상자 「스킨 데이터를 받으면 다른 플레이어가 고른 스킨도 보입니다.」 + 「받기 약 N MB」(`setResourcePack('skin',
    true)`, 묶음 전체 크기). 저장된 선택이 있어도 기본으로 보인다.
  - 받는 중(고름, 남은 파일 있음): 고를 수 있다. 밑 상자는 설정 탭과 같은 「다 받을 때까지는 기본 스킨으로 보이고…」와 받은 %.
  - 다 받음(시안 s5): 머리 오른쪽 「내가 고른 스킨은 스킨 데이터를 받은 플레이어에게 보입니다」, 상자 없음.
- 타일: 아트 상자에 그 모습의 1:2 초상화(머리 쪽으로 잘림)와 1:1 아바타를 함께 싣고, 폰 가로(`max-width: 1000px` 그리고 `max-height: 520px`)에서는 아바타를
  그린다(upstream의 전환 — 그 화면의 상세 패널은 약 200 px). 스킨 그림이 없으면 오퍼레이터 그림을 흐리게. 고른 타일은 민트 테두리와 「사용」. 고른 스킨 타일을 다시
  누르면 그 일러스트를 창으로 크게 본다(기본 타일은 안 열림). 크기는 시안의 작은 타일(`max(.96rem, 66px)` 폭, 그림 `max(1.28rem, 70px)`), upstream의 5칸 1:2보다 작다.
- 이름: 스킨 목록 기록의 `name`을 스킨 ID로 번역해(`data.localeSkinName(id, name)`) 쓰고, 없으면 「스킨 N」(목록 순서). `name`은 공식 스킨 표
  `displaySkin.skinName`(중국어)을 `skin_extract.py`가 싣는다(모든 실행, 이름만은 `--only names` — 클라 없이 몇 초). 다른 언어 이름은 손 표 없이
  `tools/build-i18n.mjs skinNameRows`가 두 언어의 `skin_table.json`을 스킨 ID로 짝지어 겹침 자료의 `skins`(스킨 ID → 이름)에 넣는다(`data/` 기록이 아님;
  `data/assets.json` `chars`의 모든 이름 있는 스킨이라 추출을 기다리지 않음). 중국어로 열쇠를 잡는 `names`에는 넣지 않는다 — 스킨 이름이 데이터 이름과 같으면
  데이터 쪽 번역이 보였다(스카디 더 커럽팅 하트 스킨 「升华」 `char_1012_skadi2@boc#4`가 KR 표의 「서블리메이션」이 아니라 효과 `allybuff_select_6` 이름 「승화」로,
  266벌 중 1벌 — 2026-11-17 고침). 겹침 자료에 `skins`가 없거나 그 스킨이 없으면 중국어 이름 그대로. KR 표에 없는 CN 전용 스킨(2026-11-16: 266벌 중 26벌, 2026-12-29: CN 2.8.01 표의 헬라그 「严霜之下」·키치세이 「幻梦奇境」, CN 12-17 자원 표의 로고스 「栖玄羽」·아스카론 「驻玉台」 추가)은 `public/i18n/ko/manual.json` 「오퍼레이터 스킨 이름」 절에 KR 스킨 이름 말투로 손 번역
  [비공식](docs/I18N.md "CN-only texts in Korean" — 시리즈 이름은 KR 표 그대로: 서머 그라스 FA…, 한가로운 휴일 HD…), KR 출시 때 KR 표 이름으로 바뀐다.
  재발 방지: `test/i18n-data.test.js` 「data/i18n/ko.json names every operator skin」(새 CN 전용 스킨이 사전 줄 없이 오면 실패, 「升华」 스킨이 「서블리메이션」),
  「build-i18n skin names」(스킨 이름이 `names`에 들어가면 실패), 「data.js setLocale」(`localeSkinName`이 ID로), `test/ui/skin-picker.test.js`
  「the real skin lists」(이름 없는 목록이면 실패)·「a tile's name is looked up by the skin id」(타일이 중국어 이름으로 찾으면 실패 — 되돌려 봄).
- 보내기(`ui/loadoutSync.js installSkinsSync`, `main.js`): `room.skins { skins }`를 welcome·고칠 때마다(같은 동기화 엔진), 시즌을 붙이지 않는다(`seasonless`).
  스킨 데이터를 고르지 않았으면 빈 맵을 보낸다 — 잠긴 칸이 「지금은 기본 스킨만」이라 말하는 것이 다른 플레이어 화면에서도 맞도록. 선택은 저장해 두었다가 다시
  고르면 보낸다(`resStore.chosen.skin`을 따라 다시 보냄). 저장 값은 선에 맞는 모양만(`parseStoredSkins`: charId → 스킨 ID, 256쌍).
- 저장 자리: 이 브라우저의 `sp.pref.skins`(`ui/skins.js SKINS_PREF`, 시즌을 나누지 않는 맵 하나 — 오퍼레이터 설정의 시즌별 `loadout` 맞춤과 따로)와 서버
  세션(`session.skins`, 방마다 좌석 `seatSkins`, 경기 `players[].skins`). 고르는 즉시 저장되고 새로 고침·방 다시 만들기·「시뮬레이션 포기」 뒤에도 남는다
  (2026-11-17 관리자 제보 「싱글에서 포기하고 다시 들어가면 기본 스킨」을 서버 실제 경로로 재현해 봄: 두 번째 싱글 방의 좌석·`m.public`에도 그대로 있었다).
  게임에서 기본 모습이던 원인은 렌더 쪽 — 새 경기 필드의 첫 장면이 스킨 목록보다 먼저 시작함(`docs/rules/render.md` 「스킨 렌더 게이트」 「첫 장면 전에 목록」).
- 내보내기·가져오기(관리자 요청 2026-11-17): 오퍼레이터 설정의 「내보내기」(`screens/loadout.js openExport`)가 스킨 선택도 담는다 — 봉투의 `skins`
  (`ui/loadoutModel.js exportPayload`, charId → 스킨 ID, 선에 맞는 쌍만). 창의 글 상자와 「복사」는 한 줄 문자열(`encodeLoadoutCode`:
  `SPL<판>.` + 압축한(`deflate-raw`) JSON `{ v, entries, ops, skins }`의 base64url — CompressionStream이 없는 브라우저는 압축 없이 `SPL<판>j.`; 커스텀 규칙 공유
  코드와 같은 방식)이고, 「파일 다운로드」는 예전처럼 JSON 봉투다. 해시가 아니라 내용 자체라 되돌릴 수 있다. 「가져오기」는 문자열·JSON·파일 모두 받는다
  (`expandLoadoutCode` → `parseImport`; 문자열 안의 빈칸·줄바꿈은 무시 — 채팅 앱이 줄을 접음, 풀어 256 KB를 넘거나 깨진 문자열은 「알 수 없는 내용」으로 거절).
  `skins`가 있으면 스킨 선택을 통째로 바꾸고(빈 맵이면 모두 기본 스킨, 잠재능력·육성도 `ops`와 같은 규칙), 스킨이 담기기 전의 내보내기는 지금 선택을 그대로 둔다.
  스킨만 담긴 것도 가져올 수 있고 그때 스킬·모듈과 잠재능력·육성도는 그대로다. 스킨 ID는 목록과 대조하지 않는다 — 목록에 없는 스킨은 기본 모습으로 그려진다(`chosenSkin`).
  스킨만 골랐어도 「내보내기」가 켜진다. 확인: `test/ui/loadout.test.js` 「the one-line code」, `test/ui/loadout-ops-import.test.js`(켜짐 조건),
  `test/ui/loadout.e2e.test.js`(브라우저, 문자열로 왕복).
- 대기실 좌석 카드(`ui/seatArt.js seatCardSkin`, `screens/room.js`): 카드의 오퍼레이터가 그 좌석이 고른 스킨의 초상화를 입는다 — 내 카드는 이 브라우저 선택을 곧바로,
  남의 카드는 `room.state seats[].skins`를 「다른 플레이어 스킨」이 켜져 있을 때만, 스킨 데이터를 안 골랐으면 아무도 입지 않는다. 그림은 한 장씩 워커가 받으므로
  다 받기를 기다리지 않는다(모델은 다 받아야 그림 — `docs/rules/render.md` 「스킨 렌더 게이트」). 스킨 초상화가 안 열리면 기본 초상화(`seatArtSrc`).
- 게임 안 상세 카드(`ui/detailArt.js ChessDetailArt` → `ui/skins.js cardSkinArt`, 2026-11-17 관리자 제보 「스킨을 골라도 상세 카드는 기본 스킨」):
  내 기물(대기열·보드·배치 중, 전투 중 내 유닛 — 카드가 받는 `piece`)이 입은 스킨(`pieceView.skin` — 서버가 그리는 몸에 붙인 것, 필드가 그리는 스킨과 같음)이
  그 몸(`tmplId`·`charId`)의 스킨이고, 스킨 데이터를 다 받았고(`skinPackState` 'done' — 안 받았거나 받는 중이면 기본 그림, 관리자 결정 2026-11-17) 그
  일러스트(고른 화질 판)가 캐시에 있으면 그 스킨 일러스트를 그 그림의 카드 틀로 그린다(위 「정비 화면 HUD」 배치 근거 — 공식 스크린샷 둘로 잼). 스킨
  일러스트는 카드 창으로 자르지 않는다(고르기 화면의 크게 보기도 같은 파일). 기물 없이 연 내 카드(상점 칸·내 맹약 팝업의 줄 — `resolveDetail`이
  `skin: { own: true }`)는 이 브라우저의 선택을, 유닛 카드는 그 유닛이 입은 스킨(`UnitInfo.skin` → `skin: { id, mine }`)을 쓰되 남의 유닛은 「다른 플레이어
  스킨」이 켜져 있을 때만(필드의 모델과 같은 규칙, `docs/rules/render.md` 「스킨 렌더 게이트」) — `ui/skins.js cardWorn`. 팀원 맹약 팝업의 줄에서 연 카드·금지 목록은 기본 그림.
  재발 방지: `test/ui/skin-picker.test.js` 「detail card skin 立绘」(받기 전·캐시 없음·다른 오퍼레이터면 기본, 카드가 입은 스킨을 몸 ID로 묻는지,
  `cardWorn`)·「resolveDetail hands the card its skin」·「the real skin lists」(카드 틀 없는 스킨 일러스트면 실패).
- 오퍼레이터 그림(2026-11-17 관리자 요청 「스킨을 고르면 상점 카드·아이콘도」): 내 오퍼레이터의 초상(1:2)·아바타(1:1)가 나오는 곳은 고른 스킨의 그림을 쓴다 —
  상점·보상 카드, 맹약 팝업의 내 줄, 장비 교체 창, 라운드 대미지 패널, 결산의 내 진형·대미지 표의 내 줄, 정비 화면 대체 필드(WebGL 없음), 기본 모양 상세 카드,
  오퍼레이터 설정·선발 편성·선발 선택의 목록과 머리 그림, 전략 고르기의 선발 미리보기, 그리고(관리자 요청 2026-11-17 「스킨 설정을 하면 아이콘이나 초상화가
  보이는 모든 곳이 스킨」) 브리핑·판 정보의 금지 오퍼레이터(`ui/matchInfo.js ChessIcon`), 업적 통계의 오퍼레이터 초상·맹약 오퍼레이터, S.W.E.E.P. 보고서의 맹약
  오퍼레이터, 콘솔의 오퍼레이터 목록·선발 창, 명함 오퍼레이터 고르기 목록, 오퍼레이터 보유 목록(오퍼레이터와 대체 오퍼레이터 모두 — 각자 고른 스킨).
  기물이 있으면 그 기물이 입은 스킨(`pieceView.skin`), 없으면 이 브라우저의 선택(`ui/skins.js skinPic`·`skinPicture`; 아바타는 화면마다 `skinAvatarUrl` 하나로 — 스킨, 없으면 기본 아바타 — 업적 기록에는 입은 스킨이 남지 않으므로
  지난 판의 오퍼레이터도 지금 선택). 그림은 스킨 데이터의 `art.json`(공개 그림 저장소에서 받은 것, 위 「목록」 — 오퍼레이터 스킨 모두 있음, 추출 불필요)이고,
  스킨 데이터를 다 받았고('done') 그 그림이 캐시에 있을 때만 — 안 받았거나 받는 중이면 기본 그림(관리자 결정 2026-11-17). 전략 고르기 순서 줄의 좌석 초상은 대기실
  좌석 카드와 같은 스킨(`seatCardSkin`)을 같은 'done' 조건으로. 그대로 기본 그림인 곳은 고르기 칸의 「기본」 타일뿐이다(기본 모습을 고르는 칸, 관리자 결정
  2026-11-17).
  남의 오퍼레이터 아이콘(보스 대미지 순위의 남의 줄, 결산의 남의 진형·대미지 표·연합 방어 표의 남의 줄, 지켜보는 팀원의 맹약 팝업 줄)은 「다른 플레이어 스킨」이 켜져
  있으면 그 플레이어가 공개한 선택(`m.public players[].skins` — 서버 `skinFor`와 같이 그려지는 몸의 charId로: 대체 오퍼레이터면 그 몸, 선발이면 고른
  오퍼레이터)을, 꺼져 있으면 기본 그림(관리자 요청 2026-11-17) — `ui/skins.js playerSkins` → `UnitThumb skinsOf`. 기물이 따로 없는 목록이라 지금 선택을 따르고
  (전투 중에 바꾼 스킨은 필드의 유닛은 그대로, 아이콘은 새 선택), 보스 대미지 순위의 내 줄은 이 브라우저 선택. 스킨 데이터를 안 받았으면 모두 기본 그림.
  잎 컴포넌트는 훅 없이 `skinArt()`로 지금 값을 읽고, 앱 뿌리(`main.js App`의 `useSkinArt`)가 선택·목록·받기 상태가 바뀔 때 트리 전체를 다시 그리고 목록을
  받는다(스킨 데이터를 다 받기 전에는 목록도 받지 않음). WebGL 없는 대체 필드는 다음 그리기에서 바뀐다.
  재발 방지: `test/ui/skin-picker.test.js` 「every operator picture goes through the skin」(`chessAvatarUrl`·`chessPortraitUrl`·`skinAvatarUrl`을 부르는 줄은 같은 줄에
  `skinPic`·`skinAvatarUrl`이 있거나 파일이 이유와 함께 예외 목록에 있어야 함 — 상점 카드를 되돌려 실패를 봄; 2026-11-17부터 예외는 부르는 쪽이 기본으로 돌아가는 자리와
  「기본」 타일뿐, S.W.E.E.P. 줄을 되돌려 실패를 봄)·「skinPicture」·「wornSkin / skinPic」·「another player's operator
  icon」·「the leader ranking, the result's lineups and a teammate's bond popup」(`UnitThumb`의 `of: skinsOf`를 빼서 실패를 봄).
- 오퍼레이터 설정의 「기본값으로」·「모두 기본값으로」(관리자 요청 2026-11-17): 스킨 선택도 오퍼레이터의 설정이다 — 스킨을 고른 오퍼레이터는 스킬·모듈·잠재능력·
  육성도와 같이 「조정됨」(목록 표시·상세 머리·「조정된 것만」 거르기·조정 수·입구 단추 숫자, `ui/loadoutModel.js skinSetOf` → `changedCount`·`filterRoster`,
  `screens/loadout.js badgeCount`), 「기본값으로」가 그 오퍼레이터의 스킨을 지우고(`clearSkin`), 「모두 기본값으로」가 그 시즌 오퍼레이터 목록에 있는 오퍼레이터의
  스킨을 지운다(선발 전용 오퍼레이터의 스킨은 잠재능력·육성도처럼 남김 — 선발 편성 탭의 것). 스킨 데이터를 안 받아 기본으로 보이는 동안에도 저장된 선택은 설정으로
  센다(다시 받으면 그대로 보내므로). 재발 방지: `test/ui/potential-ui.test.js` 「a chosen skin is one of the operator's settings」.
- 문구 아홉(`en.json`·`ko/ui.json`), 한국어는 시안 문구 그대로.
- 확인: `test/ui/skin-picker.test.js`(목록·선택·상태·타일·상자·크게 보기·두 화면 자리·폰 전환·보내기·좌석 카드, 그리고 이 체크아웃에 목록이 있으면 실제 목록에서
  고르기 화면이 그리는 그림이 모두 리소스 목록 파일인지). 화면은 관리자가 확인(구현 뒤 전후 캡처 반복 없이).
- 재발 방지: `test/ui/skin-picker.test.js` 「skins sync (room.skins)」 — 보낼 때 시즌을 붙이거나 스킨 데이터 없이 선택을 보내게 되돌리면 실패함을 봄.

## 팀원 정보 창 (2026-11-19, 관리자 결정 2026-11-15 — 시안 그대로)

- 공식 규정의 새 창 `autochess_player_detail_dialog`(CN 전투 번들; 공식 화면 2장 — 표준 11라운드 정비, 극한 1라운드 정비): 왼쪽 플레이어 목록에서
  아바타를 누르면 열린다(공식 영상). 우리는 두 시즌 모두에 넣는다(관리자 결정 2026-11-15 — 맹약 하반기 공식에는 없는 편의 기능). 아바타 누르기가 이 창을
  열고 닫으며, 예전의 「누르면 진지 보기 / 전투 중 「前往查看」 팝오버」는 창이 열린 동안 팀원 아바타의 「前往查看」으로 옮겼다(공식 「前往观战」, 관리자 결정
  2026-11-15). 모양은 공식 규정 `player_status_item`의 `normal_ob_part`(관리자 제보 2026-11-19 「아바타 전체 테두리에 외곽선, 글자는 아이콘 위쪽 폭 전체」):
  흰 틀+위 띠 그림 `btn_ob_other`(CN 87×79 9분할 — EN은 98×98 네모라 다른 그림)를 72 아바타 위 93×84.6, 중심 4 위로 덮고, 띠 안에 `ob_arrow`와 검은 글자를
  아바타 폭 전체로; 누르는 범위는 그 틀 전체(아바타 전체). 틀 색 #03d0fd는 프리팹이 흰색으로 두어 CN 캡처에서 잼 [추정·화면]. 꼬리표가 없는 아바타(자기 줄,
  볼 수 없는 팀원)는 창이 열린 동안 목록 테두리 `bg_team_border`를 #59ffd2로 밝힘 [추정·화면: 공식 11라운드 화면의 자기 줄 테두리로 읽음]. 볼 수 없는
  팀원(같은 전장·다른 조 보스 필드·탈락·나감)과 보고 있는 팀원에게는 틀이 없다. 「返回战场」은 그대로 자기 행(서버 전투 모드에서도 다른 전장을 보는 동안).
  아바타 모서리의 연승 표시(삼각형·별)는 이 틀 위에 그린다 — 공식 `player_status_item`이 `win_streak_holder`를 `normal_ob_part` 뒤(위)에 두고(공식 클라에서
  확인), 보스 라운드 빛(`damage_fx_holder`)은 그 앞(틀 아래)이라 그대로 둔다(관리자 제보 2026-11-19 「연승 삼각형이 더 위로」; `playerDetail.js streakTopStyle`).
  `ui/teamPanel.js`, `ui/playerDetail.js`(`goFrameStyle`), `css/player-detail.css`.
- 줄: 왼쪽 목록 차례 그대로 한 사람 한 줄, 첫 칸은 목록의 아바타 그대로(목록 아바타를 창 위로 올림), 그 다음 명함(이름과 회색 「#번호」, 완벽 연승 n, 보급센터 레벨 그림
  `playerdetailshoplevel/shop_level_n` — 기본 테마 번들, 이름이 상점의 `shop_level_n`과 같아 따로 뽑음), 켜진 맹약, 필드의 오퍼레이터, 고른 전략 초상.
  줄 높이 = 목록 줄 높이 + 줄 간격(줄끼리 틈 없이 닿음 — 관리자 결정 2026-11-15: 공식 줄은 80 높이·간격 4지만 바탕 `row_back`이 120이라 이웃 바탕이
  간격을 덮는다). 명함·맹약 목록·오퍼레이터 목록은 왼쪽 아바타와 높이·위아래가 같다(관리자 제보 2026-11-19 — 공식은 72 아바타 옆 명함 78·목록 82.6이지만
  우리 목록 아바타에 맞춤). 크기는 공식 줄(명함 257×78, 목록 `detail_list_back` #2f2f2f 60 %, 오퍼레이터 칸 64, 전략 칸 88×80)을 아바타 높이/78 배로.
  - 「#번호」: 공식은 계정 번호(「川 #9512」). 우리는 계정이 없어 로비 첫 화면·방 좌석 카드의 「DOCTOR #번호」를 그대로 쓴다(관리자 제보 2026-11-19 「로비에서
    나오는 숫자를 그대로」; 같은 함수 `ui/components.js doctorNo(playerId)` — 접속(세션) 동안 같고, 창이 따로 번호를 만들지 않는다). AI 팀원은 로비에 번호가
    없지만(「AUTONOMOUS UNIT」) 창에서는 같은 함수로 그 id의 번호를 단다.
  - 바탕: 클라가 Image 색으로 칠하는 흰 스프라이트(`detail_list_back`, `char_avatar_frame`, `btn_ob_other`)는 CSS 마스크로 그 색을 칠한다 — 그대로 바탕으로
    깔면 흰 판이 된다(관리자 제보 2026-11-19 「배경이 흰색으로 깨진듯이」, 처음 넣을 때(d50ffb0ee) 목록 바탕이 그랬음).
    `detail_list_back`은 Sliced(64×68, 테두리 왼 7·아래 10·오른 9·위 11)라 9-slice 마스크(`-webkit-mask-box-image`, --k 단위)로 칠한다 — 한 장을 100 % × 100 %로
    늘린 마스크는 5단위 모서리가 상자와 같이 늘어 길고 납작한 곡선이 됐다(관리자 제보 2026-11-19 「모서리 라운드 처리가 이상해」). 그림이 없거나 마스크
    테두리를 못 쓰는 브라우저(Firefox)는 같은 색의 둥근 상자(반지름 5단위). 재발 방지: `test/ui/player-detail.test.js` 「white sprites the client tints are masks」.
- 전략 🔍(관리자 결정 2026-12-21, 시안 C — 처음의 「본 판 정보」 서랍 열기를 바꿈): 줄 끝 전략 칸(`part_team_info`: 초상 `team_avatar`·틀
  `team_check_frame`·🔍 `team_check_icon`) 전체가 단추이고(누름 영역 최소 44 px), 그 플레이어의 전략 이름·설명만 보이는 작은 창을 이 창 위에 같이 띄운다.
  창은 오른쪽 HUD 전략 「보기」 설명 판(`.bskill__detail`)과 한 부품(`ui/gameComponents.js BandTip`)이고 크기도 같음(이름 20·설명 16단위·폭 375,
  관리자 결정 2026-12-21), 다만 휴대폰에서 13·11 px 아래로 안 감, 긴 설명은 판 안에서만 스크롤. 자리는 「보기」처럼 누른 🔍 왼쪽 12단위, 위는 🔍 가운데에서 80단위 위,
  화면 밖이면 안으로. 열고 닫기: 마우스를 🔍에 올리면 뜨고 🔍와 창에서 떠나면 닫힘(사이를 건너는 0.15초), 누르면 열려 남음(마우스가 올라가 있던
  🔍를 눌러도 남음 — 닫히면 누른 뜻과 반대), 남은 창은 그 🔍를 다시 누르거나 창 밖을 누르거나 Esc로 닫음; 창 밖 누르기·Esc는 작은 창만 닫고 이 창은
  남는다(다른 줄의 🔍를 누르면 그 줄로 옮김). 설명 머리는 제목이 전략 이름이라 「【효과】」를 한 번(`bandEffectHead`, 위 「전략 효과 이름은 한 번」).
  전략이 없는 줄은 그림만. [추정·화면: 공식 🔍가 여는 것은 못 봄 — 같은 이름의 공용 전략 상세 창 `auto_chess_band_detail_dialog`(박사 아바타·이름·
  「의 전략」·#번호, 전략 초상·초기 체력, 전략 이름, 설명)로 읽히나 그 창은 크다는 관리자 판단으로 쓰지 않음, mix-Q 「팀원 정보 화면」 ③]
  `ui/playerDetail.js BandLook`·`nextBandLook` ← `ui/teamPanel.js`(상태). 재발 방지: `test/ui/player-detail.test.js` 「the strategy 🔍 opens a small window」.
- 맹약 칸 = 위 HUD 맹약 칸(`.bslot`: 원판·문양·중첩 수·이름, 같은 글꼴)을 줄 높이의 0.8로 줄인 것, 단계 Ⅰ·Ⅱ와 「n/m」은 뺀다(관리자 결정 2026-11-15 — 공식
  `autochess_player_detail_bond_item`에 단계 노드가 없음). 하나도 없으면 공식 `icon_noinfo`(「NO INFO」).
- 맹약·오퍼레이터 목록이 칸을 넘으면 가로로 넘긴다 — 공식 `part_bond`·`part_operator`는 Scroll View, 넘칠 때 오른쪽에 `list_arrow`. 위 HUD 맹약 칸과 같은 처리기(`ui/bondStrip.js H_SCROLL`)로 세로 휠이 가로로 넘기고 마우스로 끌어 넘기며, 터치는 브라우저 기본 스크롤(관리자 제보 2026-11-20 「맹약이 길어지면 스크롤이 안 됨」 — 전에는 `overflow-x`만 있어 마우스로는 넘길 수 없었다). 재발 방지: `test/ui/player-detail.test.js` 「the bond and operator lists scroll」.
- 오퍼레이터: 서버가 `m.public players[].lineup`으로 보낸다(`server/match/match/views.js _lineupView` — 보이는 몸(补位·선발은 그 오퍼레이터)의 `char`·`avatar`,
  등급, 정예, 장비 `equip`(장비마다 하나, 황금 장비 1)·`slots`(2가 아닐 때만); 보기 전용, 규칙은 안 읽음 — 전투 golden 무관). 칸은 초상 56·
  `char_avatar_frame`(회색, 정예는 #e9871c + `gold_gradient`)·왼쪽 아래 등급 Ⅰ~Ⅵ·초상 위 장비 막대. 장비 막대는 이 창 프리팹의 막대(칸마다 16×5, 찬 칸
  #f9dc27)가 아니라 필드의 정비 장비 막대를 그대로 쓴다(관리자 제보 2026-11-19 「기존 공식 알약 재활용」; `render/hud-bars.js EquipBar` — `equip_bg` 위
  장비마다 흰 알약 `equip_normal_icon`, 황금 장비는 `equip_gold_icon`, 장비가 없거나 칸이 둘보다 많으면 없음)를 0.6배로. 다른 플레이어의 초상은 그 사람이
  공개한 스킨(「다른 플레이어의 스킨」이 켜져 있을 때).
- 그림은 CN 전투 번들의 네 프리팹과 그 첫 칸의 아바타 칸 `player_status_item`이 쓰는 스프라이트(`season/act3autochess/playerdetail`,
  `tools/local-extract/season_ui.py`의 `prefabs`), 기본 테마의 `playerdetailshoplevel`, 장비 막대는 `ui/battlecommon` — 로컬 추출이 없으면 CSS 모양. 명함 그림은 넣지 않음(어두운 판; 우리 명함은 다른 묶음 거리), 맹약 원판은 그 줄 플레이어가 입은 테마(기본이면 우리 기본 테마 색, 아래 「우르수스 단결단 테마 HUD」 다른 플레이어).
- [추정·화면: 켜진 맹약만 나오는지(1라운드 화면의 팀원 NOINFO·내 줄 독행으로 읽음), 오퍼레이터가 필드만인지 정비 구역까지인지와 차례(우리는 필드만, 등급 →
  정예 → 필드 차례), 장비 막대가 장비 없는 오퍼레이터에게도 있는지(우리는 장비 있는 오퍼레이터만), 전략 초상의 🔍가 여는 것(우리는 아래 「전략 🔍」 — 공식 공용 전략 상세 창 `auto_chess_band_detail_dialog`로 읽힘),
  닫기(우리는 창 밖·아바타 누르기, 단계·라운드가 바뀌거나 보는 전장이 바뀌면 닫음), 탈락한 줄의 `row_dead_cover`(우리는 어두운 덮개), 1인 판(목록이 숨어 창도
  없음)] — 공식 캡처로 볼 것은 `bundles/` mix-Q 「팀원 정보 화면」 줄.
- 확인: `test/match/player-detail.test.js`(실제 판 길에서 `lineup` — 필드만·등급 차례·정예·장비 알약(황금)·탈락 뒤 빈 목록), `test/ui/player-detail.test.js`(켜진
  맹약만·줄 자리·아바타 높이·#번호 = 로비 번호·완벽 연승·상점 레벨·장비 알약, 아바타 누르기 = 창, 「前往查看」 틀과 그 위 연승 표시, 흰 스프라이트는 마스크로만,
  스타일 연결, 전략 🔍 = 그 플레이어의 전략 서랍). 화면:
  Windows Chrome 1600×900·휴대폰 터치 844×390(2026-11-19, 개발 모의 화면 PREP 규정) — 잘린 글자 0(가로로 밀리는 오퍼레이터 목록 밖 칸 제외), 세 카드 높이·위아래 =
  아바타 ±0px, 가운데 맞춤 ±0px, 실패한 요청 0. 실제 판은 관리자가 확인.
  재발 방지: `test/ui/player-detail.test.js` 「white sprites the client tints are masks」

## 우르수스 단결단 테마 HUD (관리자 결정 2026-11-15 — upstream v0.4.0 손 이식)

- **무엇**: 공식 규정 테마 「우르수스 단결단」(`ac_n_iron`, 공식은 시즌 상점 「功勋兑换处」 보상)을 그 테마 번들의 프리팹 그대로 그린다. 관리자 결정 2026-11-15: 받음, 설정에서 자유 선택, **규정만**(맹약 하반기 판에서는 안 걸림 — 그 스킨은 규정 시즌 번들이고 맹약 하반기 클라에는 테마가 없다), 공식을 따름. 기본 테마(`ac_n_initial`)는 우리 손 HUD 그대로, 클로저 테마는 구현하지 않는다. 테마 팩 가져오기·직접 만든 테마·IndexedDB는 받지 않음.
- **그리는 것**(이 절): 위 막대 `group_hud`(510×68 — 라운드·LP·잃을 LP·처치 수·연합 방어 남은 적·보스 체력은 클라 컨트롤러 필드 `_roundText`·`_playerHpText`·`_loseHpGrp`·`_lostHpText`·`_enemyCurCountText`·`_enemyTotalCountText`·`_lostEnemyGrp`·`_bossHpSlider` 자리에, 상태는 `hud_rest_settled`·`hud_battle_settled`·`hud_coop`·`hud_boss_settled` — 처음 그릴 때는 `_settled`, 바뀐 뒤에는 `trans_*` 클립이 도는 판), 카운트다운 `panel_countdown`(비트맵 숫자 글꼴 `font_ac_s_iron_1`, `cd_color_last`는 경고 시각부터 — 우리 `countdownWarnAt`), 결정 단계 카운트다운 `panel_countdown_effect_choose`(우르수스에만 있음), 준비 단추 `panel_prep_ready`(`btn_ready_switch` 끝 = 준비 취소, 처음 = 준비 완료), 배너 넷 — 라운드 시작 `round_start`(라운드 수 넘어감·획득·보스까지 남은 라운드), 라운드 결과 `round_result`(완벽한 작전 / 목표 HP 감소 −N / 제목만, 우리 기본 배너와 같은 갈림), 연합 방어 `help_battle`, 결정 단계 차례 `effect_choose_self_select` — 와 맹약 원판(`bond_icon_view_item`), 그리고 상점(아래 「상점」). 다른 플레이어의 테마는 아래 「다른 플레이어」, 효과 음성은 `docs/rules/audio.md` 「테마 효과 음성」, 판 시작 머리는 묶음의 다음 줄.
- **어떻게**(`public/js/ui/prefab/`): `layout.js`(RectTransform·레이아웃 그룹·ContentSizeFitter·LayoutElement·슬라이더·CanvasGroup), `anim.js`(클립 Hermite 곡선, 상태 드라이버), `player.js`(클립을 Web Animations 키프레임으로 — upstream `6870c725b`대로 직선 보간이 되살리는 프레임은 버림), `view.js`(DOM으로 그리기), `hud.js`·`banners.js`(붙일 곳), `theme.js`(테마 표·아는 필드 표). 한 프리팹 단위 = 우리 손 HUD 단위 `--ui-u`(`css/hud-art.css`, 공식 1280×720 캔버스 단위·「UI 크기」 설정 따름 — upstream의 고정 1.44배 아님): CSS가 길이 둘을 나눌 수 없어 `view.js installPrefabUnit`이 `--ui-u` 100개 폭의 탐침을 지켜보며 `--pf-k`를 쓴다. 공식 글꼴 이름은 위 「HUD 숫자 글꼴」 대응(Medium → Lexend Exa 500·자간 −0.06 em, Bold → 700, Normal → Novecento Wide). 컨트롤러가 없는 글자(라운드·휴식 기간·전투 시작·연합 방어·준비 완료/취소·배너 제목)는 우리 손 HUD·배너가 같은 자리에 쓰는 글자. 원판은 테마의 `bg_active`(켜짐)·`bg_inactive` 위에 규정 battle 번들의 흰 고리 조각 `bondboardicon`을 칸 전체는 프리팹 `bg_total` 색(#535353 α .8), 켜진 칸은 테마 `skinDarkColor`로 — 기본 테마 원판(`season_ui.py`)과 같은 짜임을 CSS로; 다 켜진 원판 문양은 `bondIconColor`(#BAD7CF) — 문양 그림이 `<img>`라 색을 칠할 수 없어 필터로 그 색을 만든다(아래). 색 값은 추출기(`tools/local-extract/autochess_themes.py`)가 규정 시즌 activity 표 `autoChessData.skinColorDataDict`의 테마 줄(`skinDarkColor`·`bondIconColor`·상점이 쓸 `bondColor`·`chessNameColor` 등 14색)을 prefabs.json `colors`로 쓰고 화면은 거기서 읽는다(`hud.js themeBondBacks` ← `pack.doc.colors`; 페이지 쪽 색 표 없음). 캐시된 표(`.cache/gamedata-act3autochess`, `node tools/build-data.mjs --season act3autochess`)가 없거나 그 줄·색이 아니면 추출기가 멈춘다. 다 켜진 문양의 필터(2026-11-29): `ui/prefab/color.js tintFilter`가 `colors.bondIconColor`에서 CSS 필터 행렬(sepia·saturate·hue-rotate, sRGB, 단계마다 0–1로 자름)을 풀어 `brightness(0) invert(x) sepia(s)` 뒤 `hue-rotate`·`saturate`로 만들고(채널마다 1 이내 — 회색이면 invert만), `themeBondBacks`가 `glyph`·`glyphFilter`로 넘겨 `bondBoardStyle`이 원판 칸에 `--bbg-c`·`--bbg-f`로 싣는다; CSS는 그 변수만 읽는다(손 필터 사슬 없음). Windows Chrome에서 그 필터를 건 흰 칸이 (186, 215, 207) = #BAD7CF 그대로 칠해짐을 봄. 전에는 손 사슬 규칙(`.gm__bonds--pf .bslot[data-full] .bond__icon`, 클래스 넷)이 기본 테마의 검은 문양 규칙(`css/hud-art.css .gm.has-hud-art .bslot[data-full] .bond__icon`, 클래스 다섯)에 져 HUD 띠·팀원 정보 창 모두 문양이 검게 나왔다 — 이제 `.gm.has-hud-art` 아래로 써서 이김(맹약 상세 창 규칙은 원래 이겼음). 맹약 상세 창의 원판(`autochess_hud_bond_detail_dialog title_group/icon_view` 80×80 — 프리팹에서는 HUD 칸 `root_icon`처럼 비어 있고 실행 중에 테마 원판이 들어감, 그 코드는 안 읽음)도 같은 원판: `BondPopup`이 `theme`(`bondTheme`)를 받아 `bondBoardOf`에 넘기고 창이 `bpop--pf`를 받아 `css/prefab-theme.css`가 같은 고리 규칙을 건다. 다른 플레이어의 창은 그 플레이어의 테마(아래 「다른 플레이어」).
- **매 프레임 규칙**(`render.md` 「함정」): 트윈과 클립은 CSS 애니메이션·Web Animations로만 돌고(값을 그대로 적은 키프레임 — `var()` 없음), 숨은 층(알파 0 아래)에서는 돌리지 않는다. 설정 키 `themeMotion`(「主题动画」, 기본 켬)이 거짓이거나 시스템 reduce-motion이면 멈춘 그림. 테마는 설정 「테마」 탭에서 고른다(아래 「고르기」); 개발 모의 화면은 `?theme=ac_n_iron`.
- **상태 클립의 크기 프레임은 끝나면 놓는다**(제보 #33, 2026-12-02: 테마를 입으면 위쪽 보스 체력이 줄지 않음): 크기 곡선이 있는 클립(`trans_boss`의 `hp_slider`·`bg` 폭)은 그 아래 상자를 프레임마다 다시 배치해 키프레임으로 거는데(`player.js layoutKeyframes`), 그 프레임은 클립이 시작될 때의 배치(그때의 슬라이더 값·글자)다. 이를 `fill: both`로 끝난 뒤까지 붙잡으면 채움이 최종 공세 전환 때의 체력에 굳어, 슬라이더 값이 바뀌어도 그려진 폭은 그대로였다. 상태의 클립은 `buildPose`가 이미 끝 포즈로 그리므로(`enteredClips`의 `settled`), `runClips`는 그 클립의 다시 배치한 프레임을 `fill: backwards`로만 걸고 끝나면 그려진 배치에 넘긴다. `play`로 도는 배너 클립은 끝 포즈가 그려진 배치에 없어 지금처럼 붙잡는다.
  재발 방지: `test/ui/prefab-hud.test.js` 「a status clip holds none of its laid-out frames after the run …」(합성 프리팹, 추출 없이 돎)·「every status clip that resizes a node lets its laid-out frames go at the end …」(추출한 우르수스 테마의 그리는 프리팹 × 상태 전부, 보스 체력 채움이 실제로 돈 것을 확인)
- **카운트다운 자리**(관리자 제보 2026-11-29: 오른쪽 위 카운트다운이 화면 위·오른쪽 가장자리에서 떨어져 있음): 공식 클라에서 확인 — 전투 페이지(`auto_chess_battle_ui_page`)의 `panel_countdown` 홀더는 페이지를 꽉 채우는 앵커(0–1, 크기 0)이고 테마 프리팹을 제 자리에 그린다(`_prefabDisplay`·`_rt`가 자기 자신, 준비 단추 `group_prep_ready`·결정 단계 `panel_effect_choose_countdown`도 같은 꼴). 테마 루트도 그 홀더를 꽉 채우고, `auto_chess_countdown_view`(280×160)는 앵커·피벗 (1, 1)에 `anchoredPosition` (0, 0) — 곧 그림의 오른쪽 위 모서리가 화면(안전 영역)의 오른쪽 위 모서리다. 기본 테마 `panel_countdown`(180×100, 앵커 (1, 1)·중심 (−90, −50))도 모서리에 붙는다. 여백은 우리 잘못이었다: 테마 카운트다운이 위 막대 `.gtop`의 여백(.2rem 위·.3rem 오른쪽) 안에 서 있었다 → `css/prefab-theme.css` `.gtop__clock--pf`가 그 여백을 되돌려 HUD 층(`.gm__hud`, 안전 영역 안)의 모서리에 붙임(띠가 위 여백을 되돌리는 것과 같은 식). 준비 단추는 카운트다운 상자에서 잰 자리(`cornerOffset`)라 같이 옮겨진다. 기본 테마의 손 카운트다운(`has-hud-cd`)도 `css/hud-art.css`가 `.gtop__clock`의 같은 여백을 되돌려 모서리에 붙임(2026-11-29). **카운트다운 상자 안**(2026-11-29, 공식 클라에서 확인): 상자는 180×100, 오른쪽 위가 모서리. 안의 부품은 내용 가운데 C에서 잰다 — 맹약 하반기(EN 전투 페이지)는 `AutoChessBattleUICountdownPanel`이 `auto_chess_countdown_view`(`[uc]autochesscommon.ab`)를 `_viewContainer` = `panel_container`(166.56×102.96, 오른쪽 위가 모서리에서 22.4 오른쪽·12.3 위) 안에 제 앵커 그대로 만들므로 C = 그림 가운데 = 모서리에서 (−67.6, 37.7)(아래로 +), 규정 기본 테마 `ac_n_initial`(`has-hud-cd-skin`, 시즌의 `seasonSkin/countdown`이 있을 때)은 그림이 `panel_countdown`을 채우고 부품이 6 위로 올라간 `panel_timer` 안이라 C = (−90, 44). C에서: 숫자 `text_count_down`(124×80, MiddleRight)의 오른쪽 끝 3.2 오른쪽·줄 가운데 10 아래 — 공식은 비트맵 글꼴 `auto_chess_num_font`(칸 32×68, 보이는 숫자 48 높이, 칸 위에서 5 아래부터)라 우리 7세그는 숫자 48 높이(상자 50)로 C에서 20 위부터 [추정·엔진: 비트맵 글꼴 칸을 줄 가운데에 둠 — 우르수스 테마 그리기 `BitmapText`와 같음]; 글자 그림 `desc`(70×21) 가운데 C + (−31.9, 41.8); 막대 `countdown_slider`(24×73) 가운데 C + (20.81, 6.1), 그 안 `Fill`(bar_solid 24×63)은 가운데, `Background`(bar_shadow)는 32×74.13으로 늘여 7.89 아래; 빛 `light_green`·`light_orange`(344.85×265.77) 가운데 C + (113.6, 0). 준비 단추(`panel_prep_ready` `multi_ref`, 틀 161×57이 모서리에서 77.9 아래부터)도 모서리에서 재는 자리라 카운트다운 상자 높이에 밀리지 않게 `.gtop__clock` 줄 높이를 그만큼(77.9 − 열 간격)으로 둠 — 공식처럼 단추 틀 위끝이 `COUNTDOWN` 그림 아래쪽과 조금 겹친다. 혼자 하는 판의 일시정지 단추는 카운트다운 상자 왼쪽(`order: -1`) — 전에는 오른쪽에 붙어 카운트다운을 단추 폭만큼 안으로 밀었다. 줄의 flex 칸은 단추가 아니라 그 툴팁 앵커(`ui/hud.js PauseButton`의 `.pausebtn-anchor`)라 규칙은 앵커에 건다(처음 `.pausebtn`에 걸었을 때는 듣지 않았음, 2026-11-29). 우르수스 테마(`.gtop__clock--pf`)에서는 카운트다운 상자(그린 부분의 합)가 약 700 단위로 넓어 상자 왼쪽이면 단추가 위 막대 띠 위로 가므로, 단추를 줄 밖으로 빼 준비 단추 자리(`cornerOffset`, 튜브 아래)에 둔다 — 일시정지 단추는 전투 단계에만(`ui/gameLogic/matchStatus.js pauseAvailable`, 서버는 전투 단계가 끝나면 일시정지를 푼다), 준비 단추는 정비(PREP)에만 떠 둘이 같은 자리를 다투지 않는다(우리 단추라 공식 자리 없음, 2026-11-29). 재발 방지: `test/ui/prefab-hud.test.js` 「the default theme's hand countdown lays its parts out …」·「a solo pause button takes the ready face's place under the theme countdown …」. **결정 단계 카운트다운**(`panel_countdown_effect_choose`, 2026-11-29): 같은 꼴로 공식 홀더가 페이지를 채우고 그림 오른쪽 위가 화면(안전 영역)의 오른쪽 위 모서리 — `ui/choiceOverlay.js`가 테마 카운트다운을 결정 단계 머리 밖, `.spov`의 직계 자식(`.spov__clock--pf`)으로 두고 `css/prefab-theme.css`가 `top: var(--sa-t)`·`right: var(--sa-r)`로 붙임. 제목 줄은 오른쪽 안쪽 여백 200 단위(`.has-pfclock`)로 비켜 있어 겹치지 않음. 테마가 없으면 예전대로 머리 안 줄 흐름의 손 카운트다운. 재발 방지: `test/ui/prefab-hud.test.js` 「the 机变 pick's countdown hangs …」.
  재발 방지: `test/ui/prefab-hud.test.js` 「the default theme's hand countdown hangs from the same corner …」·「the theme countdown hangs from the HUD layer's top right corner …」(여백 되돌림을 빼면 실패하는 것을 봄)·「the countdowns: …」(추출물의 그림 오른쪽 위 = 루트의 것); 화면은 `measure` spec의 `heights` 「countdown corner」(`.gm__hud`와 오른쪽·위 가장자리 같음)
- **크기 곡선**(2026-11-29): 클립의 `sw`/`sh`(sizeDelta)는 Unity에서 상자 크기를 바꾸고 자식은 제 앵커를 따른다 — 배율이 아니다. 그래서 배율로 그려도 같은 노드(글자·마스크·레이아웃·피터·슬라이더가 없고, 그림이 없거나 단순(simple, 비율 유지 아님)이며, 자식이 모두 부모를 꽉 채우는 앵커·크기 0인 같은 노드)만 합성기 배율로 두고(`player.js resizesLikeScale` — 준비 단추의 `light` 반복), 나머지(마스크·sliced 판·앵커로 붙은 자식이 있는 상자·슬라이더)와 `maxw`(LayoutElement의 `maxWidth`)는 표본 프레임(30 fps)마다 프리팹을 그 시각의 크기로 다시 배치해 상자가 바뀌는 노드에만 left·top·width·height(부드러운 마스크는 `mask-size`도) 키프레임을 준다(`layoutKeyframes`, 배치는 `view.js layoutRelay`). 위치 곡선(`ax`/`ay`)은 그대로 이동 변환. 라운드 시작 `iron_round_start_in`: `round_countdown/mask`(피벗 왼쪽)가 1→140으로 열리며 안의 「남은 라운드 N」을 늘이지 않고 드러내고, sliced 판 `bg`가 291→384, 획득 줄 `group_sources`가 `maxw` 0→50으로 열리며 `plus`·`icon`이 왼쪽으로 간다; `trans_boss`의 `root_stencil`·`hp_slider`·sliced `bg`도 같은 길. 부드러운 마스크 그림은 가장자리마다 고정 길이 경사를 곱해(intersect) 상자 크기와 무관하게 했다 — 폭이 부드러움 두 배 이상이면 예전 비율 경사와 같은 그림. 레이아웃 속성 애니메이션은 메인 스레드에서 돌므로 한 번 도는 클립의 몇 노드에만 쓰인다(반복 클립 `btn_ready_frame_loop`는 배율 그대로). 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`에서 ROUND_START, 데스크톱·휴대폰 터치): `measure` 실패 0(`banner-spec`(비공개 조사 기록) — 그 모의 판엔 보스 예고 줄이 없어 마스크는 탐침으로 봄: 150·250·400 ms에 폭 41.9·101·132.5, 안의 글자 칸 159 그대로). 공식 화면이 없어 `compare`는 못 함. [화면 미확인: 공식 화면과 나란히 본 적 없음 — 획득 숫자 `text_num`은 줄이 열리기 전(250 ms)엔 안 보임 — Unity Text의 가로 넘침 설정은 추출하지 않아 공식도 그런지 모름]
  재발 방지: `test/ui/prefab-hud.test.js` 「a size clip scales only what scaling draws the same …」·「the round start's in clip lays its mask, sliced plate and gains row out per frame …」(`relaidNodes`가 빈 집합을 내게 바꾸면 둘 다 실패하는 것을 봄)
- **원판 고리 조각의 자리**(관리자 제보 2026-11-29: 1칸·2칸 켜진 원판의 밝은 호가 회색 칸과 어긋남 — 쉐라그 3·염국 2): `bond_icon_view_item`의 `bg_total`·`bg_actual`은 75×75 Simple Image이고 실행 중에 `bondboardicon/<칸>_<n>`을 받는다 — 채우기(fillAmount)가 아니라 조각 그림이 곧 호다. 그 스프라이트는 모두 75×75 사각형인데 텍스처는 꽉 잘라 담겨 있다(공식 클라에서 확인: `3_1` 27×40이 사각형의 (10, 10), `3_2` 51×55, 다 켜진 `<n>_<n>` 55×55). 추출(`season_ui.py`의 `icons`)이 잘린 텍스처를 그대로 저장해 CSS 마스크(판의 93.75 %)가 조각을 원판 전체로 늘였다 — 1칸 호는 엉뚱한 각도, 2칸은 오른쪽 아래가 어긋나고 고리 전체도 75/55배 컸다. 이제 그 항목만 `{'full': True}`로 사각형 크기에 제자리로 저장한다(다른 아이콘 폴더는 문양 크기 계산 때문에 잘린 그대로). 기본 테마의 합성 원판(`bondboard`)은 처음부터 사각형 크기 조각으로 합성해 맞았다. 재발 방지: 원인 제거 — 추출기가 사각형으로 저장, `test/ui/prefab-hud.test.js` 「the ring pieces the theme board lays over its back are whole sprite rects …」(로컬 매니페스트의 조각 크기 = 프리팹 `bg_total` 크기; 조각 하나를 27×40으로 되돌리면 실패하는 것을 봄).
- **켜진 칸이 없는 원판**(관리자 제보 2026-11-29: 규정 시즌 우르수스 테마에서 꺼진(0/3 비활성화) 맹약의 위 맹약 칸과 맹약 상세 창 머리의 원판이 옅은 민트색 네모로 보임 — 투자자·기민): 구성원이 없는 꺼진 맹약(중첩만 남음)과 이 판에서 금지된 맹약(本局禁用)은 켜진 조각이 없어 `bondBoardStyle`이 `--bba`를 싣지 않는다(기본 테마 합성 원판의 `<칸>_0`도 켜진 층 없이 판과 회색 고리뿐, `bondboardicon`에 `<칸>_0` 조각은 없음). 그런데 `css/prefab-theme.css`의 켜진 층(`::after`)이 `mask-image: var(--bba, none)`이라 변수가 없으면 마스크가 없어져 상자 전체가 켜진 색(`skinDarkColor` 칠, 대체 #BAD7CF)으로 칠해졌다. 이제 대체값이 투명 그림이라 켜진 층은 아무것도 안 그리고, 판(`bg_inactive`)과 회색 고리만 남는다. 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron&variant=idlebond` — 구성원이 다 빠지고 중첩 9가 남은 맹약 하나, 데스크톱·휴대폰 터치): `bond-idle-spec`(비공개 조사 기록) `measure` 실패 0, 띠 칸과 상세 창 머리 모두 어두운 판 + 회색 고리. 공식 화면이 없어 `compare`는 못 함. 재발 방지: `test/ui/prefab-hud.test.js` 「a theme layer whose mask variable is absent shows nothing …」(이 파일의 `var(--x, none)` 마스크 쓸기 — 대체값을 `none`으로 되돌리면 실패하는 것을 봄).
- **모르는 필드**: 그리는 프리팹과 그 클립이 가진 필드는 모두 그리거나(`theme.js PREFAB_FIELDS`의 `true`) 까닭과 함께 적는다 — 파티클 칸(`fx`·`uiParticle` — 아래 「입자」대로 그리는 프리팹의 홀더는 `view.js`가, 상점은 `shopArt.js`가 그리고, 못 그리는 시스템은 까닭과 함께 `skipped`), 애니메이션 클립 목록(`clips`), 단추 색 묶음(`colorGroup`, 우리 단추 hover가 맡음), 빌린 스프라이트의 출처(`image.from`), 리치 텍스트·세로 넘침(`rich`·`vov`), 레이아웃 그룹의 자식 배율(`layout.scale` — 그 자식이 모두 배율 1일 때만, 검사가 확인), LayoutElement 폭 곡선(`maxw`는 아래 「크기 곡선」대로 재생). 추출기가 새 필드를 내면 `unknownPrefabFields`가 콘솔과 시험에서 이름을 댄다. 상점 프리팹(`shop/panel_shop_main`·`shop/autochess_shop_card_item`)도 같은 검사를 받는다 — 초상의 소프트 마스크(`softMask`·`softMaskable`)는 CSS 마스크로 그리고, 초상 아틀라스(`atlas`)·목록 칸(`listOf`)은 까닭과 함께 적어 두고, 승급 칸 레벨 업 빛의 RawImage(`raw`와 그 재질 `raw.material`, 재질 래퍼 `matAnim`, 클립 `mat.float1`·`mat.texture1.offset.y`)는 아래 「상점」대로 그린다 — 카드의 같은 기물 빛(`state_fx_triple`)의 RawImage 둘도 같은 길.
- **상점**(2026-11-29): 캔버스 상점(upstream PR #973)은 가져오지 않고, 우리 DOM 상점(`ui/shopBar.js`)에 테마 프리팹의 그림과 배치를 `ui/shopArt.js ironShopVars`·`css/shop-art.css` 「乌萨斯齐心团」로 더한다 — 테마일 때 막대가 `has-shop-theme`(규정 기본 테마의 짜임) 위에 `has-shop-iron`을 받는다. 그림은 그것을 보여 주는 프리팹 노드에서 읽는다(같은 이름 `char`가 둘: 닫기 판 초상은 `state_unfold/group_bg/char` = `char_2`, 카드 첫 탭 그림은 다른 것); 단계 테두리·단계 배지·승급 숫자는 skin_config 허브(`chess_frame_hub`·`chess_level_icon_hub`·`shop_level_text_hub`의 `upgrade_lv_N`, 승급 칸 `_levelImages`). 색은 `colors`의 `chessNameColor`(이름)·`bondColor`(맹약 줄 글자와 문양 — 문양은 `ui/prefab/color.js tintFilter(bondColor)`를 `ironShopVars`가 `--sa-bond-f`로 넘기고 CSS는 그 변수만 읽음, 손 필터 없음)·`garrisonIconColor1`(특질 워터마크, 그림을 마스크로 그 색을 칠함; 세 값이 같아 단계별 구분은 보지 않음). 카드: 바탕 없이 단계 테두리(173×200, 이름 띠가 그려진 종이 면)가 먼저 깔리고 그 위에 워터마크·초상(`root_char` 150 폭 소프트 마스크)·맹약·이름(`root_name` 32 위)·단계 배지 `chess_level_icon_N`(59×34, 아이템 카드도)·가격(`root_cost`, 중심에서 오른쪽 35); 빈·팔린 칸 `card_empty`. 보유 수·승진 띠·「FREE」 칩은 없다 — 위 「상점 화면」의 「상점 카드 칩」(가격은 보상 카드도 `root_cost` 육각에 「0」). 승급 칸: 판 `upgrade_normal`/`_disable`/`_max`(136×205, 6.8 왼쪽) + LEVEL·frame1·frame2(첫 탭 뒤 `*_certain`·`glow_certain`), 숫자는 `upgrade_lv_N`을 img_num 색(#B8E1D6 / 꺼짐 #E3E3E3 / 최고 #809E96)으로, 「升级」 16 Heavy #CAF7EB. 동결·새로 고침: 문양이 판에 들어 있어 아이콘 없음, 판은 우리 상자(공식 hotspot)보다 14 아래, 동결 글자 #F4EEE2(꺼짐 #A09D96). 닫기 상자: `btn_big_close` 판 + 자금 칸 초상 `char_2`, 「收起」는 `bg_close`(32×25, 좌우 15 9-slice) 알약 + `arrow_close`, 누르는 칸은 상자 전체(공식 `fold_hot_spot` 182×205.5). 막대 아래 왼쪽 끝에 `deco_left`(`back_left` 863×112), 그림자 `shadow_total`. 첫 탭 확인(`btn_double_check`, 2026-11-29): 카드 위에 155×187 — group_able은 `matte`·`matte_glow`·`bg_deco`(15 왼쪽)·카드 쪽 `char`(104×109, 25.5 오른쪽)·`bottom_deco`·`bottom_bar`(노드 색 #BCFCEA를 마스크로 칠함), 글자 19 Heavy(중심 66 아래, 노드 글자색), group_disable은 회색 쌍(`matte_grey`·`bg_deco_grey`·`char_grey`·`bottom_deco_grey`, 막대 #6F6F6F, 글자 #A3A3A3); 색은 `IRON_NODE_COLORS`가 노드에서 읽음; 판이 어둡게 하므로 그림은 따로 안 어둡힘, 우리 「한 번 더 누르기」 힌트는 글자 아래에 남김. 승급 칸 레벨 업 빛(`fx_level_up`, 2026-11-29): 승급 칸 컨트롤러(`AutoChessBattleShopUpgradeView`)는 그린 적이 있는 상자에서 상점 레벨이 오르면(앞 레벨 > 0, 새 레벨이 더 큼) `_upgradeAnim` = `btn_upgrade_level_up`(1.17초)을 한 번 튼다(공식 클라에서 확인) — 우리 `LevelUpFx`(`ui/shopBar.js`)도 첫 그림에서는 안 틀고 레벨이 오를 때만, 설정 「主题动画」 끔·reduce-motion이면 안 틈. 층은 `ui/shopArt.js ironLevelUp`이 프리팹 노드와 클립에서 만든다(키프레임은 30 fps 표본에서 직선이 되살리는 프레임을 뺀 것, 값만 — `var()` 없음; 쉬는 동안 `hidden`이라 도는 것 없음): `matte`는 RawImage 재질 `m_lvlup`의 바탕 텍스처 `matte_grad`(Clamp, 타일 1×0.8)를 밝기 마스크로 깔고 클립의 `mat.texture1.offset.y`(1.06 → −0.57)로 올려 보내며 재질 마스크 `mask_screen`으로 자르고, 색은 RawImage 색 × 클립 `mat.float1`(`_Intensity` 1 → 1.5)을 더하기 빛(우리 다른 효과 층처럼 `screen`)으로; `add`(`m_add`)는 그림 알파로 자른 색; `frame`(`m_lvlup_frame`, 보통 섞기, `_BaseTex_Channel` 1)은 그림 `mask_screen2`의 빨강 채널을 알파로 읽은 검은 테 [추정·엔진: 그 채널 스위치의 뜻은 셰이더를 안 읽음 — 그림이 불투명하고 빨강이 테 모양]; `noise`(`m_lvlup_noise`)는 다른 번들의 잡음 텍스처로 녹이는 층이라 `view.js`가 그런 층을 다 빼듯 뺀다 — 공식은 `Torappu/UI/UI-Fx-Common`(`_RgbCtrl` 0, `_Dissolve` 1, 바탕 텍스처 없음 = 흰색): 스프라이트 없는 Image의 색 #799990(클립 `img.a` 0 → 0.4 → 0, 0.17·0.67초) × 남김 × 재질 마스크 `mask_screen` 알파, 남김 = smoothstep(sat((d − 0.422) ÷ 0.605)), d = fxcommon `uifx_dissolve_3`(128×128, 타일 1 × 1.652, 흐름 없음)의 r × a, 더하기(SrcAlpha/One) — 공식 클라에서 확인(셰이더는 아래 「입자」의 UI-Fx-Common과 같은 키워드 없는 변형). 문턱이 재질 값이라 칸마다 남김이 정해진 잡음 무늬가 0.5초 떠올랐다 사라지는 층이다. 더하기 층(`matte`·`add`)이 승급 판 그림을 밝히도록(2026-11-29) 빛의 상자 `.lvcard__lvup`은 쌓임 맥락을 만들지 않고(z-index·opacity·transform·filter·isolation·mask 없음 — 전에는 `z-index: 4`가 맥락이라 안쪽 `screen`이 빈 상자 안에서만 섞였다) 층 순서(판·가격 위)는 `.lvcard__lvup-layer`가 `z-index: 4`를 직접 가진다. Windows Chrome에서 빛을 1.17초 클립 600 ms에 멈춰 찍어 보니 전에는 섞기를 보통으로 바꿔도 밝아진 칸이 4989/27178(빛 층끼리), 고친 뒤 16608. 상자 자리는 `group_upgrade`의 LayoutElement(112×190) 가운데에서 1 아래, `RectMask2D`대로 넘치는 것은 자름. 추출기가 RawImage의 재질(`m_Material`)도 읽게 했다(`tools/local-extract/autochess_themes.py _material` — 전에는 `raw`에 재질이 없어 어느 텍스처를 쓰는지 데이터에 없었다). `square_fx`(`group_char/root_square_fx`)는 같은 기물 표시가 아니라 카드 컨트롤러의 `_diffTag`다: 카드 모델의 `diff`(`ChessBackupCharDiff` — 없음·노랑·초록·파랑, 그림 `square_fx_1~3`을 `_diffSprites`로 고름)가 없음이 아닐 때만 켜고, 그 값은 기물 구성 `ChessSquad.diff`에서 온다(공식 클라에서 확인). 읽은 EN 클라에서는 기물 구성(`AutoChessSquadModel._GetChessSquadConfig`)이 그 값을 채우지 않아 늘 없음이고, 우리 게임에도 그 값이 없어 그리지 않는다(규정 CN 클라는 C#을 못 읽어 다를 수 있음). 같은 기물 빛(2026-11-29): 카드 컨트롤러는 `_repeatedFxNode` = `state_fx_triple`을 `canComb` && `hasSame`일 때 켠다 — `canComb`는 오퍼레이터 카드면 늘 참, 아이템 카드면 그 아이템의 `upgradeNum` < 100, `hasSame`은 데이터 센터가 그 플레이어 자신의 기물을 chessId별로 센 수(`chessCntDict`, 오퍼레이터·장비·마법 기물; 정예는 다른 chessId)가 0보다 클 때(공식 클라에서 확인). 곧 합쳐지는지(우리 「정예 승진 가능」 띠)와는 다르게 한 장만 가져도 켜진다. 우리 `sameChessLit`(`ui/shopBar.js`)은 보드·손·임시 칸의 같은 id, 아이템은 오퍼레이터가 낀 것까지 센다 — 우리 아이템 합치기(`_itemLocations`)가 끼운 것도 세는 것에 맞춤 [추정·자료 없음: 공식 장비 기물 목록(`equipChesses`)에 낀 것이 드는지는 그 목록을 채우는 곳을 안 읽음 — 같은 색인 함수가 낀 장비의 instId → chessId를 그 목록에서만 채우므로 든다고 봄]. 상점 줄의 카드(오퍼레이터·아이템)와 보상 카드 줄(정예화 보상·특질·전략·아이템이 여는 제안) 모두(2026-12-01): 공식의 보상 제안은 상점의 특수 상품(`isSpecialGoods` COMB·BUFF, 위 「상점 화면」)이라 같은 카드 뷰 모델 `UpdateGoods`를 거치므로 같은 조건으로 켜진다 — 전에는 우리 `RewardCards`가 빛을 안 받아 보상 카드에서 안 켜졌다(관리자 제보 2026-12-01). 재발 방지: `test/ui/shop-iron.test.js` 「the same-chess light: …」(보상 카드 셋 중 가진 오퍼레이터·아이템만 켜짐, 상점 막대가 빛을 넘김). 그림은 `ui/shopArt.js cardTriple`이 노드와 그 노드가 혼자 도는 `loop_triple`(2.5초 반복)에서 만든다: RawImage `fx_loop`(#FF9400 α .549, 재질 `m_triple_sweep`)·`fx_outline`(#FFD83D α .8, `m_card_triple_outline`, 재질 마스크 `frame_outline` 알파로 자름) — 둘 다 공유 번들 fxcommon의 세로 쓸기 텍스처 `img_uifx_sweep_03`(Clamp, 타일 1×0.6)을 밝기 마스크로 쓴 그 색, y 배율 −1(뒤집힘), 더하기 빛(`screen`). 더하기는 카드 그림을 밝혀야 하므로(2026-11-29) 빛의 상자 `.scard__triple`과 입자 홀더 `.scard__triple-fx`는 쌓임 맥락을 만들지 않는다(z-index·opacity·transform·filter·isolation·mask 없음) — 전에는 `.scard__triple`의 `z-index: 2`가 쌓임 맥락이라 안쪽 `screen`이 그 빈 상자 안에서만 섞여 카드 위에는 보통 겹침(알파)으로 놓였다. 카드 층 순서(이름 위·단계 배지 아래)는 섞는 층들(`.scard__triple-layer`·입자 섞기 층)이 `z-index: 2`를 직접 가진다. Windows Chrome에서 빛을 멈춰 찍어 보니 전에는 섞기를 보통으로 바꿔도 그림이 같았고(밝아진 칸 1106/37488 — 빛 층끼리만), 고친 뒤에는 빛이 닿는 칸 32584 중 32444가 보통 겹침보다 밝다(보통 겹침 그림은 고치기 전과 같음 — 층 순서 그대로). 클립의 `mat.texture1.offset.y`(−0.53 → 1)는 텍스처 범위(상자의 1/0.6 높이) 요소를 `transform`으로(오프셋 o면 제 높이의 (0.6 − 1 + o)만큼 아래), `raw.a`는 `opacity`로 — 다섯 장까지 반복하는 효과라 합성기 속성만 움직인다(`render.md` 「함정」). 「主题动画」 끔·reduce-motion이면 1초 프레임에 멈춘 그림(빛은 상태라 끄지 않음). 그 위에 입자 셋(`particle_ctrl`, 아래 「입자」). 빼는 것: 꺼진 `fx_matte`, outline 재질의 녹이기(fxcommon 잡음 `uifx_dissolve_2`가 흐름 — `view.js`가 녹이기를 다 빼듯). 그 녹이기의 공식 식(`m_card_triple_outline` = `Torappu/UI/UI-Fx-Common`, `_RgbCtrl` 0, 규정 기본 `ac_n_initial`의 같은 재질도): α에 남김 = smoothstep(sat((d − 0.05) ÷ 1)), d = `uifx_dissolve_2`(256×256)의 r × a를 uv0 × 타일 0.6 × 0.6에 `_Dissolve_Speed` (−0.15, 0.42) × 시간(초)을 더한 자리에서 읽음(녹이기마다 d = r × a, 뒤집기면 1 − d; 둘째 녹이기는 텍스처 없음 = 흰색이라 늘 남김) — 문턱이 재질 값이라 잡음 무늬가 테두리 안에서 끝없이 흐르며 테두리를 고르지 않게 깎는다; 공식 클라에서 확인. 우리가 아직 안 그리는 까닭은 공식 식을 몰라서가 아니라 낱 칸 문턱을 합성기 속성만으로 그리는 길을 아직 안 만들어서다(남은 일 — 관리자 메모). 추출기는 RawImage 재질의 바탕·마스크 텍스처가 다른 번들에 있으면 CAB·객체로 적어 두었다가 그 번들에서 뽑는다(`autochess_themes.py _material`·`Externals.texture`·`resolve_externals` — 전에는 `uic.material_info`가 다른 번들 텍스처를 말없이 버려 재질에 `base`가 없었다). 접힌 상점(`state_able`)은 위 「상점 화면」의 「접힌 상점」. 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`, 데스크톱 1920×1080·휴대폰 844×390 터치): `tools/ui-check.mjs measure` 실패 0 — 남은 글자 상자 넘침(가격·「升级」·자금 숫자·긴 이름 말줄임)은 기본 테마에서도 같음. 공식 화면이 없어 `compare`는 못 함. [화면 미확인: 꺼짐·최고 단계·동결 상태 — 시험만; 첫 탭은 measure 실패 0(데스크톱·휴대폰 터치, 첫 카드 탭), 살 수 없음 판은 못 봄; 레벨 업 빛은 measure 실패 0(승급 칸을 두 번 눌러 레벨을 올리고 250 ms 뒤, 층 셋이 켜짐) — 공식 화면과 나란히 본 적 없음; 같은 기물 빛은 measure 실패 0(`triple-spec.json`, 모의 판이 가진 기물의 첫 카드, 데스크톱·휴대폰 터치) — 쓸기 방향·빛 세기를 공식 화면과 나란히 본 적 없음]
  재발 방지: `test/ui/shop-iron.test.js`(그림은 노드에서 — 닫기 판 초상을 첫 탭의 `char`로 바꾸면 실패하는 것을 봄; CSS 블록이 읽는 `--sa-*`는 모두 `shopArt.js`가 씀 — 변수 이름 하나를 틀리게 바꿔 실패를 봄; 레벨 업 빛은 노드·클립에서 「the upgrade box's level-up light …」; 같은 기물 빛은 「the card's same-chess light comes from state_fx_triple …」·조건과 카드 「the same-chess light: the player owns that very chess id …」 — 조건을 빼면 실패하는 것을 봄; 섞기가 카드에 닿는 짜임은 같은 「the card's same-chess light …」의 쌓임 맥락 검사 — `.scard__triple`에 `z-index: 2`를 되돌리면 실패하는 것을 봄; 레벨 업 빛의 섞기가 판에 닿는 짜임은 「the upgrade box's level-up light …」의 쌓임 맥락 검사 — `.lvcard__lvup`에 `z-index: 4`를 되돌리면 실패하는 것을 봄); 레벨 업 빛의 재질은 원인 제거 — 추출기가 RawImage 재질을 읽음(`test/local-extract-themes.test.js` 「a RawImage keeps its own material …」, 읽기를 끄면 실패하는 것을 봄), 다른 번들 텍스처도 원인 제거(「a RawImage material's base texture in another bundle is exported …」, 읽기를 끄면 실패하는 것을 봄)
- **입자**(2026-11-29): 테마 프리팹의 입자는 Coffee `UIParticle`(노드 `uiParticle`, `scale`)이 제 ParticleSystem과 자식들의 것을 캔버스에 그린다. 다섯 곳 — 카운트다운 `bg_2/ui_particle`(두 카운트다운 프리팹), 라운드 시작 `panel_sources/ui_particle`, 상점 카드 같은 기물 빛 `state_fx_triple/particle_ctrl`(`particle_1`·`_2`·`_3`), 상점 카드 줄의 특수 갱신 `state_unfold/panel_unfold/root_layout/root_fx/particle_ctrl`(`particle_star1~3` — 펼침 상태 안의 노드이고 펼칠 때가 아니라 아래 특수 갱신 클립이 켬) — 에 ParticleSystem 11개. 추출기(`tools/local-extract/autochess_themes.py particle_system`)가 노드마다 `fx`를 전장 이펙트 추출기의 같은 읽기(`fx_extract.py particle_system` — 전장 이펙트 재생기 `render/fxplayer.js`가 읽는 꼴: `life`·`speed`·`size`·`color`·`rate`·`bursts`·`shape`·`mods`(sizeOL·colorOL·noise·velOL·limit)·`render`)로 쓰고, 렌더러 재질(`render.mat` = 이름·`blend`·`_MainTex`)의 텍스처는 다른 번들(fxcommon)의 것도 뽑아 `textures`에 넣는다(`uifx_particle_point_1`·`img_uifx_star_4`·`img_uifx_common_white_32px`). 재질의 셰이더 이름(`mat.shader`)도 적는다(2026-11-29, 공식 클라에서 확인): 테마 입자 재질은 `Torappu/UI/AlphaBlend`(그림 × 정점 색, 섞기 SrcAlpha/`_DstBlend` — `_DstBlend` 1이면 더하기)와 카운트다운 `light`의 `mat_fx_ready_filled` = `Torappu/UI/UI-Fx-Common` 둘뿐이고 다른 셰이더면 추출이 멈춘다(`PS_SHADERS`). UI-Fx-Common은 그 조절 값 `fxc`(`_RgbCtrl`·`_Dissolve`·녹이기 둘의 텍스처 유무·문턱·부드러움·뒤집기, 못 그리는 바탕 텍스처·마스크·왜곡·채널·UI 애니 스위치)를 같이 쓴다 — 셰이더의 픽셀 단계는 색 = 텍스처 × `_Color` × lerp(정점 색, 1, `_RgbCtrl`), 알파 = 텍스처 α × 정점 α × 녹이기(문턱 = lerp(재질 문턱, 2 × 정점 초록·파랑 − 1, `_RgbCtrl`)), 섞기 SrcAlpha/`_Dst`. `light`는 `_RgbCtrl` 1·`_Dst` 10이라 colorOL의 색(노랑 → 주황, 초록 1 → 0.43)은 색이 아니라 첫째 녹이기의 문턱(1 → −0.15: 다 녹은 데서 다 보이는 데로, 녹이기 텍스처는 fxcommon 것·부드러움 0.013)이고, 둘째(텍스처 없음 = 흰색, 파랑 0 → 문턱 −1)는 늘 다 보이며, 색은 텍스처(노란 고리 `iflled_img_ready`) 그대로, 섞기는 보통이다. 그리기(2026-11-29, `particles.js shaderOf`·`fxCommon`): UI-Fx-Common 재질은 `_RgbCtrl` 1·`_Color` 흰색·`_Intensity` 1이고 바탕 텍스처·마스크·왜곡·채널·UI 애니 스위치가 다 꺼졌을 때만 그린다 — 칸은 마스크 + 배경색이 아니라 텍스처를 `background`로 깔고(정점 색은 색에 안 듦), 알파 = 시작 α × colorOL α × 녹이기마다 남는 몫(문턱 2 × 정점 초록·파랑 − 1; 정점 색 = 시작 색 × colorOL 색). 녹이기 텍스처가 있는 것은 픽셀마다 문턱을 못 넘기니 잡음을 0–1 고른 분포로 본 평균 남김(`ui/prefab/color.js dissolveCover` — 승급 칸 outline의 `shopArt.js`와 같은 함수)으로, 없는 것은 흰색(1)으로 셈한다 [추정·엔진: 녹이기 텍스처의 실제 분포는 안 읽음 — 픽셀 단위 녹는 결 대신 고른 페이드]. 키프레임은 colorOL 색 키 시각에도 둔다. `light`(생 0.6초): 초록 1인 0.14까지 다 녹아 안 보이고, 0.222에 0.35·0.5에 1(초록 0.5 아래부터 다 남음), 그 뒤 colorOL 알파대로 0.83에 0.30 → 1에 0. 그 밖의 UI-Fx-Common과 두 셰이더 밖은 `skipped`(셰이더 이름이 없는 재질은 AlphaBlend로 읽음). RectTransform이 아닌 Transform 노드(입자 시스템)는 부모 피벗에서의 자리 `pos`를 쓴다(`light` (−4.6, −4.1, 0)) — 그리는 쪽(`particles.js particleHolder`)은 rect 없는 시스템을 홀더 피벗 + `pos`(x 오른쪽, y 위 → CSS 아래)에 놓는다(2026-11-29). 모양 모듈이 꺼진 시스템(`shape` 없음 — `light`)은 모든 입자가 제 원점에서 +z로 나간다(평면에서는 안 움직임). 테마 시스템이 켠 적 없는 모듈(꼬리·하위 방출기·UV 시트 등), 빌보드·없음이 아닌 그리기 방식, 이 번들 밖 재질은 멈춘다. 카드 입자의 크기로 본 단위: 제 배율로만 크기가 바뀌는 시스템(scaling 1 Local — 카드·상점 별)은 입자 1 = 캔버스 100 × 제 노드 배율(카드 `particle_3` 상자 모양 1.43×1.63 ↔ 카드 빛 칸 156×190, `particle_1·2` 원뿔 반지름 0.75·길이 1.25 ↔ 카드 폭·높이) [추정·엔진: UI 카메라·캔버스 배율은 안 읽음]; 계층 배율을 받는 시스템(scaling 0 Hierarchy — 라운드 시작 `spot`, 노드 배율 20)은 입자 1 = 홀더 아래 노드 배율, 홀더의 UIParticle `scale`은 크기에 들지 않는다(2026-11-29, 공식 클라에서 확인: 클라의 `UIParticleRenderer.UpdateMesh`는 시스템의 월드 기하 — 크기 × 계층이면 lossy 배율, 제 배율이면 local 배율 — 를 홀더 자리 렌더러의 월드→로컬 행렬로만 옮기고, `scale`은 월드 공간 시스템을 시뮬하는 동안 자리를 옮길 때와 보임 검사에만 쓴다. 카운트다운 `light`는 `scale` 10·노드 배율 104라 전에는 1040으로 읽었지만 공식은 104 — 텍스처 `iflled_img_ready` 104×104와 같은 크기) [추정·엔진: 캔버스 자신의 배율(카드에 맞는 1/100)은 안 읽음; `spot`은 이렇게 놓으면 타원이 획득 줄(50×29)만 하고 100배면 화면 밖까지]. x·y 배율이 다른 노드는 `skipped`. 그리기(2026-11-29, 상점 카드 같은 기물 빛 — `ui/prefab/particles.js particleHolder`·`ParticleHolder`, `shopArt.js cardTriple`의 `particles`, `shopBar.js TripleFx`): 홀더의 시스템을 그리기 순서(`render.order`, 다음 계층)로 DOM 칸에 담고, 칸마다 Web Animations 트랙 하나(transform·opacity만, 값 그대로 — `var()` 없음)가 반복한다 — 매 프레임 계산 없음, 시드 고정 난수로 한 번 만든다(시스템의 고정 시드 `seed`가 있으면 그것). 방출이 상한을 늘 채우는 시스템(초당 × 수명 ≥ 최대 — `particle_1` 3칸·`particle_2` 10칸)은 최대만큼 칸이고 칸마다 생 넷을 잇달아 두며(생의 양 끝이 알파 0이라 자리 옮김이 안 보임), 상한 아래인 시스템(`particle_3`)은 한꺼번에 살 수 있는 수(초당 최대 × 수명 최대, 올림 — 2칸)가 방출을 번갈아 받고 사이는 숨어 기다린다. prewarm은 칸마다 시드로 정한 음수 지연. 모양: 원뿔(4 바닥·8 부피 — 전장 이펙트 재생기 `fxplayer.js`의 공식 StartCone 그대로: 바닥 점은 반지름의 √lerp(1, max(0.01, 1 − thick), 난수), 방향은 (ρ sin 각 cos θ, ρ sin 각 sin θ, cos 각) 정규화, 부피는 그 방향으로 난수 × 길이; 모양 배율은 점에만 — 2026-11-29 전에는 카드 원뿔 부피의 반지름을 면적 균등 √lerp((1 − thick)², 1, 난수)로 뽑아 안쪽까지 퍼졌다)와 상자(부피 어디서나), 회전은 Unity 오일러(z→x→y) 뒤 z를 버림(z는 limit가 재는 속도에만 남김). 크기 = 시작 크기 × sizeOL, 알파 = 시작 알파 × colorOL 알파, 재질 텍스처를 마스크로 한 시작 색 — 두 색 무작위는 칸마다 한 번(합성기 속성만이라 생마다 색을 못 바꿈 — 근사). noise는 시스템마다 한 방향의 느린 흐름 [추정·엔진: 잡음장은 재생마다 무작위 오프셋이고 그 크기(1/주파수 = 5)가 시스템보다 훨씬 커서 입자가 거의 같이 움직인다고 봄]. 더하기 재질은 칸마다가 아니라 이어진 같은 섞기의 시스템을 한 층에 담아 `screen` 한 번. 다섯 장 카드는 같은 트랙을 쓰고, 고정 시드가 없는 시스템만 카드 칸 번호로 위상을 옮긴다(공식은 카드마다 제 난수, `particle_2`는 고정 시드라 같음). 「主题动画」 끔·reduce-motion이면 칸마다 시작 위상의 한 프레임. 한 번 방출(loop 끔)에 버스트만 있는 시스템(2026-11-29): 버스트가 내는 입자마다 칸 하나(주기마다 확률대로, 동시에 사는 수는 최대까지), 그 생 하나를 버스트 시각부터 한 번 돈다; 「主题动画」 끔이면 아무것도 안 보임(한 번 방출은 멈춘 그림이 없음). velOL은 축마다 상수·두 상수(시스템 자기 공간, 입자마다 한 번 뽑음)를 시작 속도에 더하고, 크기 곡선 두 개(sizeOL m 2)는 입자마다 둘 사이 몫, 구 모양(type 0)은 바깥 `thick` 부피에서. 홀더가 자리에 늘어나면(앵커가 벌어짐) 홀더 상자는 자리 크기(100 %)이고 시스템은 그 몫 + 단위로 놓인다. 상점 카드 줄의 특수 갱신(아래 「상점 화면」 갱신 애니메이션 — 새 보상 제안이 줄을 차지할 때): 테마 `root_layout`의 `_refreshSpecAnim` 클립(`whole_card_refresh_special`)이 `root_fx/particle_ctrl`을 1/60초에 켜고 80/60초에 끄며(켬·끔은 계단 키의 시각 그대로), `root_fx`를 카드처럼 135 아래에서 올린다 — `shopArt.js ironRoll`이 그 클립에서 켬·끔·오름을 읽고, `shopRollFx.js RollFx`가 기본 테마의 손 표 별 대신 `root_fx` 상자(카드 줄 폭, 자기 높이 200.7, 오름은 transform 키프레임) 안에 홀더를 그린다(별1 3×5, 별2·별3 하나씩 — 17칸). 주황 쓸기(`grad`)는 기본 테마와 같은 값이라 기본 CSS 그대로이고, 같은 `root_fx` 상자(가림) 안에서 별과 같이 오른다(2026-11-29 — 전에는 별만 올랐다; 「상점 화면」 갱신 애니메이션 `root_fx` 오름). 라운드 시작 획득 줄의 불티(2026-11-29, `banner/round_start`의 `panel_sources/ui_particle` → `spot`): 프리팹 홀더는 `view.js PrefabView`가 노드 상자 안에 그린다(`holderParticles` — 팩·노드마다 한 번 만듦, 길이는 무대 단위라 무대 배율을 그대로 받음). 홀더를 켜는 것은 클립의 `m_IsActive` 계단 키라 `particleStarts`가 한 번 도는 클립(`play`)에서 홀더를 켜는 첫 키 시각을 읽어(재생 속도·지연 반영) 그때부터 튼다 — in 클립 `iron_round_start_in`이 0.8333초에 켜고(획득 줄이 열리는 때), 시스템은 켜질 때 돈다(`playOnAwake`, 공식 클라에서 확인); 켜지 않고 끄기만 하는 클립(out)이면 그리지 않는다(다시 안 튼다). 상태가 바뀌며 도는 클립도 같다(2026-11-29, `view.js enteredClips`·`carryStarts` — `PrefabView`가 새로 들어온 상태의 클립을 트는 셈과 같은 것: 앞으로 도는 것만, `fast`는 끝에 있어 안 셈): 카운트다운 `bg_2/ui_particle`은 프리팹에서 켜져 있고 `countdown` 상태(`countdown_continue_switch` 역재생의 끝)가 끄며, `ready_continue`로 들어올 때 앞으로 도는 같은 클립이 0.0333초에 켠다 — 그래서 `light`는 준비 완료를 누른 뒤 33 ms부터 한 번 돈다. 상태에서 얻은 시각은 홀더가 그려져 있는 동안 남아, 뒤에 들어오는 다른 상태(마지막 초 색 `cd_color_last`)가 다시 틀지 않는다. 처음 그릴 때(바로 ready 상태)는 그릴 때부터. `spot`(공식 클라에서 확인: 셰이더 `Torappu/UI/AlphaBlend` — 보통 섞기, 텍스처 `img_uifx_common_white_32px`는 꽉 찬 흰 32×32라 입자가 네모 점): 한 번 방출, 버스트 6·6·10(0·0.14·0.26초, 최대 20이라 마지막 둘은 안 남), 시뮬 속도 2(제 시간이 두 배로 — 생 0.3–0.68초가 화면 0.15–0.34초, 버스트 0·70·130 ms), 원뿔 바닥(반지름 0.54, 두께 0 → 가장자리, 각 6.1°, 모양 배율 2.7×1.14 → 획득 줄 둘레의 ±29×±12 타원), 속도 1–12(대부분 화면 밖 +z라 평면에는 sin 6.1°만큼), 색 #F8B70A, 크기 곡선, colorOL 알파 깜빡임(0→1→0 세 번 — 키 시각마다 키프레임을 둬 꼭대기가 1에 닿음). limit(크기 1–4, dampen 0.88, drag 6.9 — 크기·속도 곱하기 둘 다 켬, 공식 클라에서 확인): `fxplayer.js`와 같은 셈(크기를 넘으면 한 걸음에 1 − (1 − dampen)^(30 dt)만큼 다가가고, drag × π(크기/2)² × 속력² × dt를 뺌)을 제 시간 1/60 × 시뮬 속도 걸음으로 밟아 키프레임마다 자리를 둔다(매 프레임 계산 없음). 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`에서 ROUND_START, Windows Chrome): `measure` 데스크톱·휴대폰 터치 종료 0(`spark-spec`(비공개 조사 기록) — measure는 단계 뒤 검사에 1초 넘게 걸려 입자 창을 놓쳐 배너 상태만), 입자는 탐침으로 봄: 칸 20개, 홀더는 700 ms까지 숨음, 보이는 칸 800 ms 6·900 ms 11·1000 ms 4·1200 ms 0, 획득 아이콘 둘레에 노란 네모 점. [화면 미확인: 공식 화면과 나란히 본 적 없음 — 점의 크기(단위 추정)·흩어짐] 아직 안 그리는 것(도는 시스템의 버스트·속도로 방출하는 한 번 방출·생 동안 색 바뀜(UI-Fx-Common 녹이기 문턱인 것 말고)·위 조건 밖의 UI-Fx-Common·다른 셰이더·다른 모듈·limit 곡선·velOL 곡선/방사/궤도/월드·시작 지연/회전/중력·다른 모양·모양의 무작위 방향/퍼짐·Hierarchy/Local 밖의 배율 방식·빌보드 아닌 그리기·홀더 손자 시스템)은 그 시스템을 `skipped`에 까닭과 함께 넣고 그리지 않는다. 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`, 데스크톱·휴대폰 터치): `measure` 실패 0(`triple-spec`(비공개 조사 기록), 칸 15개가 그림과 함께 뜸). 공식 화면이 없어 `compare`는 못 함. [화면 미확인: 입자 크기·밝기·흐름을 공식 화면과 나란히 본 적 없음] 재발 방지: `test/ui/prefab-particles.test.js`(칸 수·생 넘김의 알파 0·위로 오름·시드·못 그리는 것의 까닭 — 원뿔 축 회전이나 버스트 검사를 빼면 실패하는 것을 봄; 「a one-shot burst system …」 — 한 번 방출을 다시 막으면 실패하는 것을 봄; 「a burst at simulation speed 2 with limit velocity on a cone base …」 — limit를 건너뛰거나, 시뮬 속도로 나누지 않거나, 계층 배율 대신 100을 쓰거나, UIParticle `scale`을 곱하면 실패하는 것을 봄), `test/ui/prefab-hud.test.js` 「the round start's gains sparks …」(실제 추출물: `spot` 20칸·버스트 0·70·130 ms·홀더 켬 833 ms·out 클립은 안 틂)·「the countdowns' light …」(실제 추출물 두 카운트다운: `pos` 자리·모양 없음·`ready_continue` 33 ms·색 바뀜이 다시 안 틂 — 모양 없음을 다시 막거나, rect 없는 노드를 홀더 가운데에 두거나, 상태 시각을 남기지 않으면 실패하는 것을 봄; 텍스처 색·녹이기 알파 — colorOL 색 바뀜을 다시 막거나 녹이기 몫을 빼면 실패하는 것을 봄), 「a UI-Fx-Common system …」(조건 밖이면 까닭별 `skipped`·문턱 2G − 1·파랑 둘째 문턱·녹이기 끔 — 같은 두 되돌림에 실패하는 것을 봄), `test/ui/prefab-particles.test.js` 「a system on a plain Transform …」. 탐침(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`, colorOL 색만 흰색 하나로 바꾼 추출물로, 준비 완료 뒤): 칸 1, 홀더 피벗에서 (−4.59, +4.11)·104, 지연 33 ms·길이 600 ms 한 번; 색 바뀜을 그린 뒤(같은 상태, 추출물 그대로) 칸 1·마스크 없이 `iflled_img_ready` 배경, 불투명 150 ms 0 → 250 ms 0.33 → 350 ms 0.93 → 450 ms 1 → 700 ms 0.06, 카운트다운 둘레에 노란 고리, `measure`(`spec.json`, 데스크톱·휴대폰 터치) 실패 0 [화면 미확인: 공식 화면과 나란히 본 적 없음 — 녹는 결], `test/ui/shop-iron.test.js` 「the card's same-chess light …」(카드의 세 시스템이 다 그려짐·칸 수 3·10·2·자리)·「the special refresh's stars …」(켬 17 ms·끔 1333 ms·칸 15·1·1·`root_fx` 오름). 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`에서 F8 = 번호 붙은 보상 제안, 0.3초 뒤): `measure` 데스크톱·휴대폰 터치 종료 0(`roll-spec`(비공개 조사 기록), 별 칸 17개). [화면 미확인: 특수 갱신 별의 크기·밝기를 공식 화면과 나란히 본 적 없음] 추출 쪽 재발 방지: 원인 제거 — 추출기가 ParticleSystem을 읽음(`test/local-extract-themes.test.js` 「a ParticleSystem is read by the effect extractor's reader …」 — 모듈 검사를 빼면 실패하는 것을 봄; 같은 시험이 셰이더 이름·`fxc`·Transform `pos`도 봄 — `PS_SHADERS` 검사를 빼면 실패하는 것을 봄, 「particles: every UIParticle holder's systems …」)
- **🔍 두 단추·강화 효과 단추**(2026-11-29): 테마 팩의 skin_config 칸(prefabs.json `slots`)을 우리 단추에 씌운다(`ui/hud.js CheckBtn`·`effectsList.js BuffButton`, 읽기 `prefab/theme.js packSlot`). 🔍 둘은 `img_check_player`(`btn_check_player_normal`)·`img_check_enemy`(`btn_check_enemy`) — 칸이 있는 두 상태(보통·적 보기)만이고, 되돌아가기·펼침·회색 상태는 칸이 없어 규정 기본 그림 그대로. 강화 효과 단추는 `img_check_buff_normal`/`_back`(`buff_btn_clickable`/`_opened`)이고 숫자 색은 `_count` 칸의 `color`(닫힘 #03FBB9 · 열림 #02140F)에서 읽어 `--buff-n`으로 준다(손 색 없음; 테마가 아니면 CSS 기본값 같은 색). 크기·자리는 기존 `is-theme` 규칙(73×41, 6 아래)·`buffs__btn`(59×37) 그대로 — 칸의 size·pos가 같다. 화면(2026-11-29, 모의 화면 규정 PREP `?theme=ac_n_iron`, 데스크톱·휴대폰 터치): `measure` 실패 0. 공식 화면이 없어 `compare`는 못 함. [화면 미확인: 눌림·열림 상태의 단추]
  재발 방지: `test/ui/prefab-hud.test.js` 「the 🔍 and 强化效果 buttons come from the theme's skin_config slots」(CSS가 `--buff-n`을 읽는지까지)
- **upstream과 다른 점**: Radial360 채우기의 시작점·방향(`fillOrigin`·`clockwise`)을 읽고(upstream은 위·시계 방향 고정), RectMask2D의 `padding`을 읽고(라운드 시작의 보스 예고 줄 마스크가 양옆 24 넓음), `_RgbCtrl` 재질(`mat_light_add`, 획득 빛)은 흰색이 아니라 재질 tint 색으로(색 채널이 녹이기 값이라는 해석은 upstream과 같음 [추정·엔진]). 결정 단계 차례 배너 글자는 실행 중에 들어가 프리팹에 없다 — 기본 테마 `panel_your_turn`의 「轮到你了」(내 차례) [추정·CN]. 준비 단추는 카운트다운과 두 뿌리가 만나는 한 점에 둔다 [추정·화면: 테마 미리보기와 나란히 보지 않음]. `ready_continue`(준비한 뒤의 카운트다운 그림) 뜻 [추정·CN], `root_sp`의 손(튜토리얼 손짓)은 숨김 [추정·화면], DOTween 감속 번호 [추정·엔진]은 upstream 그대로.
- **다른 플레이어**(2026-11-29, 관리자 결정 2026-11-15 「다른 플레이어 화면에도 그 플레이어의 테마」): 페이지가 입은 테마를 `g.theme { theme }`로 서버에 알리고(`screens/game.js` — m.public의 내 값과 다를 때만, 다시 보내기는 라운드에 한 번까지), 서버는 판의 시즌이 그 테마를 입을 때만(`shared/protocol.js UI_THEME_SEASONS`·`wornUiTheme` — 규정만, 맹약 하반기 판은 늘 기본) `m.public players[].theme`에 싣는다(`server/match/match/intents.js setUiTheme`, 아무 단계·탈락 뒤에도, 봇·관전석은 없음; 표시만이라 규칙은 안 읽음). 목록에 없는 id는 기본으로 떨어뜨리지 않고 `BAD_MSG`로 거부. 클라는 그 값으로 팀원 정보 창의 줄마다 맹약 원판을 그 플레이어 테마로 그린다(공식: 줄마다 그 플레이어 테마의 원판 — research/upstream/2026-11-15-v0.4.0 README 「3. 공식 화면」; `ui/prefab/hud.js useSeatBondBacks`·`seatThemes`, `ui/playerDetail.js` `.pdetail__bonds--pf`). 팀원의 맹약을 보이는 띠(팀원 진지 보기)와 그 맹약 상세 창도 그 팀원의 테마 [추정·화면: 공식은 팀원 정보 창만 봄 — 팀원을 볼 때 내 HUD 띠의 원판이 누구 테마인지 공식 화면 없음]. 내 띠·내 상세 창·위 막대·상점은 내 설정의 테마(서버 왕복을 기다리지 않음). 테마 팩은 누가 입고 있을 때만 불러온다(공식 테마마다 훅 하나, 같은 차례). 재발 방지: `test/match/ui-theme.test.js`(실제 판 경로: 규정 판의 `g.theme` → 팀원 m.public, 모르는 id 거부, 기본으로 돌리면 필드가 빠짐, 맹약 하반기는 늘 기본), `test/ui/player-detail.test.js` 「each row's bond discs wear the theme its player wears」(원판에 테마를 안 넘기면 실패하는 것을 봄), `test/ui/prefab-hud.test.js` 「other players wear their own theme …」.
- **고르기**(관리자 결정 2026-11-29, 시안 B): 입은 테마의 단추 글 使用中(「사용 중」)은 공식 글과 상태를 확인하지 않은 우리 글이다 [추정·화면]. 설정 「画面」 뒤 「主题」 탭(`ui/themePicker.js ThemeSection`, 늘 보임)에 공식 카드 둘(`auto_chess_variant_skin_list_item` — 기본 「위수 협의 단말」 = 설정 `uiTheme` '', 「우르수스 단결단」 = `ac_n_iron`; 한 번 누르면 바로 입음), 「규정 시뮬레이션에만 적용됩니다.」, 「테마 미리보기」(전체 화면 `auto_chess_variant_skin_list_state` = `ThemePicker`, 누르면 보기만·「테마 설정」으로 입고 바로 닫혀 설정으로 돌아감 — 관리자 결정 2026-11-29)와 「테마 애니메이션」(`themeMotion`). 목록·이름·설명·음성 여부는 CN 표 `autoChessData.skinDataDict`를 `tools/build-data.mjs uiThemesOf`가 config `uiThemes`로 낸 것(손 표 없음), 그림은 `season/act3autochess/themeselect`. 효과 보기·정렬 상자·자물쇠·클로저 카드는 뺌(관리자 결정 2026-11-29).
  - 다시 확인(upstream `f2fea2d80` prepareTheme recheck): 탭이 열릴 때마다 `data/local-assets.json`을 캐시 없이 다시 읽고(`rereadGroups` — 데이터 저장소의 사본은 그대로라 다른 그림이 깜빡이지 않고, 읽기에 실패하면 지금 것을 둠), 입은 공식 테마의 그룹(`themes/<id>`의 prefabs.json)이 없으면 기본으로 돌리고 「이 테마가 손상되어 위수 협의 단말로 돌아갔습니다.」를 띄운다(`prefab/theme.js recheckTheme`). 그룹이 없는 테마 카드를 누르면 입지 않고 같은 안내(`canWearTheme` — upstream은 내놓는 테마만 카드로 보여 안내 없이 거절, 우리는 표의 테마를 다 보여 까닭을 말함); 바르게 고르면 안내를 지운다. 얇은 판: 그룹 목록만 보고, 그룹은 있는데 prefabs.json 읽기가 실패하는 경우는 보지 않는다(그때는 기본 모양으로 그려짐).
  재발 방지: `test/ui/theme-revalidate.test.js`(탭 마운트의 다시 읽기 호출을 빼면 실패하는 것을 봄), `test/ui/theme-picker.test.js`
- **화면**(2026-11-29, 개발 모의 화면 규정 PREP `?theme=ac_n_iron`, Windows Chrome 1920×1080·휴대폰 터치 844×390): `tools/ui-check.mjs measure` 실패 0 — 띠·카운트다운·준비 단추·원판 그림이 모두 뜨고 실패한 요청 0. HUD 쪽은 견줄 공식 화면이 없어 `compare`는 못 함(테마 고르기 화면의 미리보기 그림 `skin_pre_iron`은 이제 추출되지만 HUD 상태의 공식 화면은 아님). [화면 미확인: 전투·연합 방어·보스 상태의 띠와 배너 넷 — 시험만]
- 시험: `test/ui/prefab-hud.test.js`(upstream 합성 프리팹 시험 + 우리 몫: Radial360 방향·마스크 패딩·`_RgbCtrl`·글자·시즌 걸림·설정 키, 로컬 추출물이 있으면 그리는 프리팹의 필드 전부·상태별 띠·카운트다운·원판 색과 문양 필터 = `tintFilter(colors.bondIconColor)`), `test/local-extract-themes.test.js`(색 줄을 못 찾으면 멈춤, 추출물 `colors` = 캐시된 공식 줄).
  재발 방지: 원인 제거 — `public/js/ui/prefab/theme.js unknownPrefabFields`가 모르는 필드를 이름으로 댐(시험 「every field the drawn prefabs and their clips carry is drawn or listed with a reason」, 한 줄을 빼고 실패를 본 뒤 되돌림); 색은 원인 제거 — 추출기가 `skinColorDataDict`를 읽어 prefabs.json `colors`로 씀(손 표 `OFFICIAL_THEMES.colors` 지움), 문양 필터도 원인 제거 — `tintFilter`가 `colors`에서 만듦(손 CSS 사슬 지움; 시험 「tintFilter: the filter chain paints a white sprite in the colour asked …」), 검게 지던 우선순위는 `test/ui/prefab-hud.test.js` 「the full theme disc's glyph: its colour and filter come from the board style and outrank hud-art.css's black glyph」(`.gm.has-hud-art`를 빼면 실패하는 것을 봄)

## 안 쓰는 번역 키 (2026-12-27)

`public/i18n/en.json`의 키는 모두 코드에 있는 글이다. `tools/i18n.mjs check`는 다른 완성 팩에 든 키를 아는 키로 쳐서 완성 팩끼리 서로의 죽은 키를
살려 두므로 이것을 알리지 못한다. 문구를 지우면 같은 커밋에서 키도 en·ja·zh-TW와 `ko/ui.json`에서 지우고 `node tools/i18n/build-ko-pack.mjs --offline`으로
`ko.json`을 다시 만든다(이 스크립트는 `en.json`의 키만 쓴다). 변수로 `t()`에 들어가는 글(기변 종류 이름, 투표 문구)은 코드에 따옴표로 적힌 것으로 찾고,
데이터에서 오는 글은 시험의 목록에 둔다. 재발 방지: `test/ui/i18n-unused-keys.test.js`.

## 함정

화면 컴포넌트(`public/js/ui/`·`screens/`)를 고치기 전에 읽는 목록. 쓰는 법은 `fx.md` 「함정」과 같다.

- **Preact 11의 `style` 객체 숫자**(2026-11-22, Preact 10 → 11): 11은 `style=${{ width: 12 }}` 같은 객체 값에 `px`를 붙이지 않아, 길이 속성에 숫자를 주면 브라우저가 그 값을 버린다(`opacity`·`zIndex` 같은 단위 없는 속성은 그대로). 길이는 문자열(`'12px'`)이나 문자열 `style`로 쓴다. 올릴 때 우리 코드에서 객체 `style`은 3곳이었고 값은 모두 문자열이었다.
- **Preact 11의 `useEffect` 정리 시점**: 컴포넌트를 내릴 때 `useEffect` 정리는 다음 그림 뒤에 돈다(새 컴포넌트의 `useLayoutEffect`보다 늦게). 화면 밖 공유 상태를 되돌리는 정리, 곧 보드 강조 묶음(`highlightTiles`의 `facing`·`legal`)이나 Preact 밖에서 붙인 DOM은 `useLayoutEffect`에 두어야 다음 컴포넌트가 막 그린 것을 지우지 않고 한 프레임 더 남지도 않는다(`facingWheel.js`의 범위 지우기와 줄무늬 `<svg>`, `bandSkill.js`의 `legal` 지우기). 리스너·타이머를 푸는 정리는 `useEffect`에 그대로 둔다.
- **매 프레임 JS로 그리는 화면의 시작**(2026-11-28, 협의 가동 VS): CSS 애니메이션과 달리 메인 스레드가 막힌 만큼 그대로 멈춰 보이고, 시각을 벽시계로 재면 멈춘 만큼 건너뛴다. 시계는 마운트가 아니라 첫 rAF에서 시작하고, 첫 프레임들에서 할 무거운 일(WebGL 컨텍스트·Spine 파싱·그림 디코드·GPU 올리기)은 앞 화면에서 미리 한다 — 위 「협의 가동 VS 화면」 「끊김 없이 열기」(`ui/beforeBattle.js`).
- **설정으로 칸 수가 늘어나는 줄**(2026-12-07, 커스텀 규칙 「라운드 구성」 띠): 칸을 `flex: 1 1 0; min-width: 0`으로 나누고 글자를 `nowrap` + `overflow: hidden`으로 두면, 칸이 늘어날수록 칸 폭이 줄어 글자가 소리 없이 잘린다 — 라운드 수를 20(히든 코어까지 21칸)으로 올리자 데스크톱 칸 폭이 약 50 px가 되어 「전술 XLVIII」 같은 효과 줄임말이 잘렸다. 이런 줄은 설정 한계의 칸 수로 화면을 재고, 한 줄에 들어갈 칸 수를 넘으면 고르게 나눈 여러 줄로 둔다(`customRules.js STRIP_ROW`). 재발 방지: 기계 검사 없음 — 칸 수가 바뀌는 부품을 고치면 설정 한계 값의 상태로 `tools/ui-check.mjs measure`(잘린 글자)를 데스크톱·휴대폰에서 돌린다.
- **성능 HUD의 Preact 내부 훅**: 컴포넌트별 시간은 문서에 없는 `options.__b`(diff 앞 훅)를 쓴다. Preact에 그 자리의 공개 훅이 없기 때문이다. 재발 방지: `test/ui/perf-hud.test.js` 「the installed Preact still calls options.__b」.
- **CSS가 오류 없이 넘기는 이름 둘**(2026-12-26): ① 아무 데서도 넣지 않는 변수를 대체값 없이 `var(--x)`로 쓰면 브라우저가 그 선언을 통째로 버린다 — 정의된 적 없는 `--ease-in` 때문에 라운드 시작·전투 종료 알림(`.parb`), 공식 모양 전투 창(`.bart`), 테마 알림(`.mpop--pf`)의 닫힘 애니메이션이 처음부터 안 돌고 한 번에 사라졌다. 지금 이 셋은 공식 클립의 움직임을 쓴다(「공식 위수협약 UI」의 「공식 창이 뜨고 닫히는 모습」). ② 페이지는 스타일시트를 한꺼번에 읽어, 이름이 같은 `@keyframes`는 마지막 것이 모든 화면에서 이긴다. 로비 카드의 입장은 `lobby.css`의 `tr-zoom`(로고)·`tr-rise`(입장 카드)이고, 결산의 `card-in`과 이름만 겹치던 안 쓰는 줄은 지웠다(움직임은 그대로, 관리자 결정 2026-12-26). 재발 방지: `test/client-static.test.js` 「stylesheets: names that fail without an error」.
