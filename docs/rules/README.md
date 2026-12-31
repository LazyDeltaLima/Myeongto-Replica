# 우리 규칙과 근거 (docs/rules)

이 포크가 원본(`upstream` = sganggs/Stronghold-Protocol)과 다르게 정한 규칙·기능과 그 **근거**(공식 테이블·EN 클라이언트 데이터·PRTS·관리자 결정과 날짜·[추정] 표시·측정)를 적는 곳이다.
2026-10-09까지는 `docs/LOCAL-PATCH.md` 한 파일이었고, 하드 포크(2026-10-07) 뒤 영역별 파일로 나눴다. `docs/LOCAL-PATCH.md`는 코드·테스트 주석에 남은 옛 참조(「LOCAL-PATCH.md 「절 이름」」)를 지금 파일·절로 이어 주는 **색인**이다.

- **관리자**: 이 문서들에서 「관리자」는 이 포크를 운영하는 사람이다. 관리자 결정·요청은 날짜와 함께 적고, 관리자 제보(플레이하며 발견한 문제)는 날짜만 적는다.
- **비공개 조사 기록**: 근거가 된 캡처·녹화·조사 메모 가운데 저장소에 없는 것은 「(비공개 조사 기록)」·「(비공개 녹화)」로만 적는다. 날짜 없는 `docs/research/NN-…`은 이 저장소에 있는 조사 문서다.
- 이 저장소의 파일에는 홈 폴더 절대 경로(`/home/…`, `C:\Users\…`)·관리자 노트 폴더의 경로와 PC 계정 이름을 쓰지 않는다(`test/public-repo.test.js`).

| 파일 | 영역 |
|---|---|
| `README.md` | 이 안내, 원칙, 기능별 목록, 버전 표기, **테스트(실패 0 기준선)** |
| `sim.md` | 전투·경기 규칙: 게임 수치 수정, 상점 칸·보스전 시간, 적 비행 공격, 전투 버그 수정, 스킬 범위 발동(미확정), upstream 0.2.1·0.2.2 이식(전투·경기), 8인 협동 모드 |
| `diy.md` | 선발 오퍼레이터 — **「새 선발 오퍼레이터 키트 체크리스트」** |
| `ui.md` | 화면 UI: 디버그 패널, 정비 화면 HUD, 상점, 휴식 진입·현상 수배·전투 종료 화면, 배치 UI, 전투 화면 UI, 위장 아이콘, 초대 링크, 휴대폰, 서버 재시작 예고, 무중단 배포(서버 세대), 결산 화면 피드백, 로비 업데이트 소식, 규칙 모드(클래식·캐주얼·커스텀), 8인 협동 모드 화면, 전투 중 팀원 전장 보기 |
| `render.md` | 보드·유닛 렌더링·연출: 공식 맵, 공식 스테이지 3D 씬, 배치 낙하, 유닛 모델 크기, 적 경로 미리보기(전투 시작), 보스 경로 미리보기, 성능 표시, 3D 보드 첫 그리기 미리 준비, 필드 첫 프레임 미리 올리기·튕긴 페이지 기록, 8인 넓은 연합 방어 필드 그리기 |
| `fx.md` | 공식 전투 이펙트: 추출·재생기·붙는 자리·마운트·방향·정예 금빛·제보별 수정 |
| `audio.md` | 소리·음성: 오퍼레이터 음성, 스킬 효과음·믹서, 작전 종료 효과음, 배치 효과음, 랜덤 매칭·방 알림음, 카운트다운 경고음, 채팅 알림음, 맹약 층 효과음 |
| `upstream.md` | upstream과의 관계: 0.2.0 병합(옛 경로 대응표 포함), 0.2.0 전에 미리 가져온 원본 수정, upstream에서 이식할 때 비교할 우리 패치 |

## 쓰는 법
- 규칙을 바꾸거나 새 기능을 넣으면 그 영역 파일의 해당 절에 적는다: 무엇을, 근거(어느 데이터·문서로 확인했는지 / 추론이면 `[추정·이유]`), 관리자 결정·요청은 날짜와 원문, 확인 방법(실제 판·디버그 아레나·단위 테스트·Chrome).
- `[추정]`에는 왜 정하지 못했는지를 단다(관리자 결정 2026-10-26): `서버`(서버가 정하는 규칙이라 클라에 없음) · `엔진`(Unity 엔진·셰이더 안쪽 동작) · `CN`(CN 클라에만 있는 동작) · `화면`(공식 녹화·캡처로만 정해짐) · `자료 없음`(어느 자료에도 없음: 번역·관리자 기억 등) · `미조사`(공식 클라로 정해질 수 있는데 아직 확인 안 함). 꼴은 `[추정·엔진]`, 설명은 `[추정·엔진: …]`, 둘이면 `[추정·엔진·화면]`(`[ASSUMED·…]`도 같음). 공식 동작을 아는 것은 `[추정]`으로 남기지 않고 그대로 구현한다. 옛 `[추정]`은 그 줄을 고칠 때 이유를 단다.
- 이름은 공식 한국어로 쓴다(관리자 결정 2026-10-29): 오퍼레이터·적·전략·아이템·스킬·재능과 게임 용어(소각·쇠약·침식·신경 손상, 마법·트루 대미지, 무출처, 휴식 기간, 연합 방어 등)는 한국어 서버 이름으로, 사전은 `public/i18n/ko/data.json`(중국어 원문 → 한국어). 처음 나올 때 데이터를 찾기 쉽게 ID(`char_4151_tinman`, `enemy_1204_msfhu`, 버프 템플릿 키)를 붙인다. 공식 한국어 이름이 없는 것은 뜻을 한국어로 풀고 「공식 한국어 이름 없음」이라 적는다. 근거 인용(PRTS·적 문구)도 한국어로 옮겨 적는다. 옛 글의 중국어 이름은 그 줄을 고칠 때 바꾼다. 코드·주석·시험 이름은 영어 + 공식 중국어 그대로다(`CONTRIBUTING.md`).
- 관리자 제보는 문장을 인용하지 않고 「관리자 제보」와 날짜만 적는다(관리자 결정 2026-10-09). 무엇이 틀렸는지는 우리 말로 쓴다.
- 작업 과정은 적지 않는다: 작업 세션 이름, 확인용 스크립트 이름·인자·포트, 캡처 파일 이름, 배포 절차, 제보·결정의 내부 번호. 확인은 「실제 솔로 판에서 확인」처럼 방법과 결과만. `test/public-repo.test.js`(`tools/public-scan.mjs`)가 「사용자/user 결정」 표현·세션 이름·결정 번호를 잡는다.
- 클라 근거는 클라가 무엇을 하는지(표·프리팹 필드, 클래스·메서드 이름)로 적고 어떻게 읽었는지는 적지 않는다: 코드 주소, 클라의 코드 발췌, 읽은 도구에 관한 표현 없이 「공식 클라에서 확인」까지만(관리자 결정 2026-10-22). 옛 글은 2026-10-23에 모두 고쳤고, `tools/public-scan.mjs`가 그런 표현과 코드 주소를 트리 전체와 커밋 메시지에서 막는다.
- 아직 안 끝난 일·화면으로 확인하지 못한 것은 해당 줄에 `[화면 미확인]`·`[브라우저 미확인]`(소리)처럼 표시만 하고, 할 일 목록은 이 문서에 두지 않는다. 화면 확인을 따로 할 일로 남기지 않으며, 이 표시는 관리자가 실제 판에서 공식과 다르게 느끼거나 제보가 왔을 때 먼저 의심할 곳이다(관리자 결정 2026-11-19). 확인되면 표시를 지우거나 「실제 판 확인 YYYY-MM-DD」로 바꾼다(2026-10-12). `[실제 판 이상 없음 YYYY-MM-DD]`는 따로 짚어 보지는 않았지만, 배포가 세 번 이상 지나는 동안 관리자가 실제 판에서 큰 이상을 못 느끼고 제보도 없어 확인을 닫은 줄이다. 공식 녹화와 나란히 대조한 것은 아니며, 제보가 오면 `[화면 미확인]`으로 되돌린다(관리자 결정 2026-10-28).
- 배포 상태(「미배포」, 배포 때 필요한 옵션)는 적지 않는다 — git 태그와 배포 스크립트가 안다(관리자 결정 2026-10-12).
- 다시 생길 수 있는 원인을 고쳤으면 그 절 끝에 `재발 방지: <시험 파일>`을 적는다(관리자 결정 2026-11-14; 장치를 고르는 순서는 `CONTRIBUTING.md` 2절 「Regression guards」). 원인 자체를 없앴으면(추출·생성 단계가 읽게 하고 손으로 적던 표를 지움, 생성기가 모르는 값에서 멈춤, 진입점 하나) 시험 대신 `재발 방지: 원인 제거 — <이제 무엇이 읽나>`를 적는다 — 없앨 수 있으면 그쪽이 먼저다(관리자 결정 2026-11-15). 시험의 실패 메시지에는 원인과 이 절 이름을 적는다. 기계가 못 잡는 원인만 그 영역 파일의 「함정」 절(`fx.md`·`render.md`·`audio.md`, 없으면 파일 끝에 만든다)에 한 줄 더한다. 시험이 지키게 된 줄은 원인 한 구절과 시험 이름만 남긴다.
- 새 절(`##`)을 만들거나 절 이름을 바꾸면 `docs/LOCAL-PATCH.md` 색인도 고친다.
- 다른 파일의 절은 `sim.md 「절 이름」`처럼 파일 이름과 함께 가리킨다.

## 원칙
**2026-10-07부터 하드 포크**: upstream v0.2.0 병합이 마지막이다(관리자 결정 2026-10-07). 그래서 예전의
병합용 규칙(원본 파일에는 연결 한 줄만, 원본 테스트는 고치지 않기, 의도된 실패 목록 유지)은 풀었다.
- 원본 파일도 필요한 만큼 고친다. 새 기능은 여전히 따로 된 파일이 읽기 쉬우면 새 파일에 둔다.
- `// local patch` 주석은 새로 달 필요가 없다. 이미 있는 것은 그대로 두거나, 그 줄을 다시 고칠 때 지운다(관리자 결정의 근거 같은 설명은 남긴다).
- 원본 테스트도 우리 것이다. 우리 동작과 다르면 고치거나 지우고, 의도된 실패 목록을 늘리지 않는다.
- upstream의 버그 수정은 골라서 이식한다(`git cherry-pick -x` 또는 손으로, `upstream.md`). 이 문서는 우리가 원본과 다르게 정한 것과 그 근거를 적는 곳이다.

## 기능별 목록

| 기능 | 주요 파일 | 자세히 |
|---|---|---|
| 한국어 번역 (UI·데이터·공식 문구) | `public/js/i18n/*`, `public/i18n/ko/*`, `tools/i18n/*` | — |
| 협동 방 채팅, 채팅 맹약 (8개국, 맹약 아이콘) | `server/local-patch.js`, `shared/chat.js`, `public/js/ui/chat.js`, `public/js/ui/faction.js`, `public/css/chat.css` | — |
| 채팅 알림음 (다른 참가자의 새 채팅에 이모티콘 효과음, 설정에서 끄기·볼륨·간격·맹약 선택 알림) | `public/js/audio.js` `chatNotification`, `public/js/ui/chat.js`, `public/js/ui/settings.js` | `audio.md` 「채팅 알림음」 |
| 로비 업데이트 소식 (허브의 「업데이트」 카드 — 휴대폰은 작전 팁 칸의 탭 — + 「업데이트 소식」 창, 원문 `CHANGELOG.md`) | `server/http/changelog.js`, `public/js/ui/patchNotes.js`, `public/js/screens/lobby.js`, `test/changelog.test.js` | `ui.md` 「로비 업데이트 소식」 |
| 서버 재시작 예고 (배포 전 카운트다운, 마지막 5분 판 시작 거부) | `server/local-restart.js`, `public/js/ui/restartNotice.js`, `test/local-restart.test.js` | `ui.md` 「서버 재시작 예고」 |
| 무중단 배포: 서버 세대(`SP_GEN`, accept·drain·standby, `sp_gen` 쿠키, `/healthz/accept`), 드레인 중 새 방·참가·판 시작 거부, 옛 서버 스스로 종료(최대 3시간), 페이지 옮겨 가기(3초·판 끝·다른 탭) | `server/local-generation.js`, `public/js/ui/generation.js`, `test/local-generation.test.js` | `ui.md` 「무중단 배포 — 서버 세대」 |
| `SP_MAX_BOTS` (방마다 AI 팀원 한도), `SP_MAX_BOTS_TOTAL`·`SP_MAX_BOTS_PER_ADDR` (서버 전체·네트워크별 AI 팀원 한도, 연결된 사람이 앉은 방의 AI만 셈, 거절은 `BOT_LIMIT`) | `server/local-patch.js` `botCap` | — |
| 관전자의 자리 예약 (판이 끝나거나 재시작될 때 빈자리에 자동 착석) | `server/lobby.js` `fillReservedSeats`, `public/js/screens/room.js`, `public/js/ui/matchChrome.js`, `test/lobby-seat-reserve.test.js` | `ui.md` 「관전자의 자리 예약」 |
| AI 팀원 표정 반응 (`SP_BOT_EMOTES=0`이면 끔, upstream 0.2.3) | `server/match/botEmotes.js` | `ui.md` 「upstream 0.2.3 이식 — UI」 |
| 닫은 창의 판 복구 (타이틀·로비 「이 기기의 판 복구」, 같은 브라우저 토큰, upstream 0.2.3) | `public/js/net.js` `createIdentity`, `public/js/ui/resumeMatch.js`, `server/net.js` (`SESSION_IN_USE`) | `ui.md` 「upstream 0.2.3 이식 — UI」 |
| 이모티콘 공식/유저 탭 | `shared/emote-art.js`, `public/img/emotes/*`, `public/js/ui/emotes.js` | — |
| 코드 주소에 빌드 태그 (`/b/<tag>/r/…`, 배포 사이 코드·CSS 영구 캐시, 재방문 때 모듈마다 확인 요청 없음; `node --watch`·`SP_VERSIONED_URLS=0`이면 끔. upstream은 모든 코드 `no-cache`) | `server/http/buildTag.js`, `server/http/static.js`, `server/http/files.js`, `test/lobby.test.js` | — |
| 리소스 미리 받기 (음성 언어 선택 포함) | `public/js/resources.js`, `public/resource-worker.js`, `tools/build-browser-resources.mjs`, `public/css/resources.css` | `render.md` 「제보 #10 조사 중 찾은 이펙트 계층·리소스 캐시 버그」·「배포 직후 리소스 캐시 정리·다시 받기와 판 진입」 |
| 오퍼레이터 음성 언어 선택(한국어/일본어/끄기)과 정비 단계 대사(선택·배치) — 원본 #73 「干员战斗语音」 위에 | `tools/assets/voice.mjs`, `public/js/voice.js`, `public/js/voicePolicy.js` | `audio.md` 「음성」 |
| 선발 오퍼레이터 (0.2.0부터 upstream 自选 틀, 후보 = 望·赤刃明霄陈·维什戴尔·丰川祥子·阿斯卡纶) | `shared/local-diy.js`, `server/sim/content/kits/ops/op-{wang,chen3,wisdel,oblvns,ascln}.js`, `tools/build-data.mjs DIY_LOCAL_INCLUDED` | `diy.md` |
| 규정 선발 편성 12칸·「선발 편성 확정」 단계(3/3, 등급마다 2명, 규정만) | `server/match/match/diyChoose.js`, `server/match/gamedata.js diyChoose`, `shared/protocol.js DIY_LIMITS`·`g.diyChoose`·`g.diyReady`, `public/js/screens/diyChoose.js`, `public/js/ui/gameLogic/draft.js toggleDiyChoice`·`diyChooseRows` | `diy.md` 「규정 선발 편성 12칸과 선발 편성 확정 단계」, `ui.md` 「규정 선발 편성 확정 화면」 |
| 선발 소환물 모델 (望 바둑돌·维什戴尔 혼령의 그림자: 웹 미러에 모델이 없어 클라이언트에서 추출) | `tools/local-extract/extract.py TOKEN_SPINES` → `public/assets/local/spine/token/<id>/`, `node tools/fetch-assets.mjs --local-spines` → `tools/assets/local-token-spines.json` | `diy.md` 「소환물 모델」 |
| 소환물 HP·SP 바가 보이는 때 (프리팹 값, 손 표 없음) | `tools/build-data.mjs tokenBars`, `public/js/render/units.js` `fullHpBar`·`noHp`·`noSp` | `ui.md` 「전투 화면 UI」 ① |
| 정비 화면 HUD 공식 모양 (라운드 띠·맹약 원·준비 완료 버튼·카운트다운·플레이어 목록·맹약 팝업·기물 정보 창) | `public/js/ui/hudArt.js`, `public/js/ui/detailArt.js`, `public/css/hud-art.css` | `ui.md` 「정비 화면 HUD」 |
| 상점 화면 공식 모양 (카드·버튼·자금·접기·승급·가격, 카드 워터마크 = 特质 유형 아이콘) | `public/js/ui/shopArt.js`, `public/css/shop-art.css` | `ui.md` 「상점」 |
| 배치 UI 공식 모양 (배치 가능 칸 틴트, 공격 범위 줄무늬, 배치 중 반투명, 공식 방향 선택기) | `public/js/render/board3d/tileOverlay.js`, `public/js/ui/placeArt.js`, `public/css/place-art.css`, `test/render/placement-ui.test.js` | `ui.md` 「배치 UI」 |
| 전투 화면 UI 공식 모양 (아군 체력·SP·탄환 바와 레벨 칩, 적·보스 HP 바, 배치 방향 표시, 원소 원형 바, 데미지·회복 숫자, 상태 이펙트, 정비 중 장비 바) | `public/js/render/hud-bars.js`, `public/js/render/facing.js`, `public/js/render/num-official.js`, `public/js/render/number-style.js`, `public/js/render/fxstatus.js`, `public/js/ui/numberStyleSetting.js`, `server/sim/local-hud.js`, `test/local-patch-hud.test.js` | `ui.md` 「전투 화면 UI」 |
| 휴식 진입·현상 수배·전투 종료 화면 공식 모양 (라운드 시작 배너, 机变/悬赏 선택 화면, 전투 종료 배너) | `public/js/ui/phaseArt.js`, `public/css/phase-art.css` | `ui.md` |
| 공식 전투 이펙트 (클라이언트에서 추출한 이펙트 프리팹 재생) | `tools/local-extract/fx_extract.py` → `public/assets/local/fx/**`, `public/js/render/fxplayer.js`·`fxgame.js`·`fxmap.js` | `fx.md` |
| 스킬 중 매 공격 이펙트(공식 모드 바인딩)·이펙트 배속·투사체 꼬리·시전자 이펙트는 유닛 아래 | `shared/skill-modes.js`, `tools/local-extract/char_modes.py` → `public/assets/local/fx/modes.json`(git 밖), `test/local-patch-fxmodes.test.js` | `fx.md` |
| 战场#06(상반기) 沙尘暴·土石结构: 2초마다 바람 피해·감속, 구조물 가림, 화면·유닛·구조물 모래 연출, 구조물 공식 모델 | `server/sim/content/devices.js`(`tickStorm`·`stormView`), `public/js/render/fxgame.js setStorm`·`fxstatus.js`, `tools/local-extract/scene_extract.py` `DEVICE_EFFECT_MESHES` | `sim.md`·`fx.md` |
| 공식 스테이지 3D 씬 (스테이지별 사막·카시미어·시라쿠사 씬, 라이트맵, 필드별 숨김 세트) | `tools/local-extract/scene_extract.py` → `public/assets/local/scene/**`, `public/js/render/board3d/official.js`, `test/render/board3d-official.test.js` | `render.md` 「공식 스테이지 3D 씬」 |
| 오퍼레이터 배치 낙하 연출 (각 모델의 Start 클립으로 하늘에서 떨어짐) | `public/js/render/units.js` `onDeploy` | `render.md` 「배치 낙하」 |
| 성능 표시 `?perf=1` (fps·시뮬레이션·그리기·이펙트·3D 드로우콜, 멈춤·한 프레임 최대·설명 안 되는 시간, 프레임 구간·UI·메시지 시간·들고 있는 객체 수, 진단 정보의 라운드별 `perf:` 줄) | `public/js/ui/perfHud.js`, `public/js/diag.js setPerfSource`, `public/js/render/app.js takePeaks·stats().parts·census()`, `public/js/net.js rx`, `test/ui/perf-hud.test.js` | `render.md` 「성능 표시」 |
| 3D 보드 첫 그리기 미리 준비 (셰이더 컴파일·텍스처 업로드를 보이기 전에: 새 3D 보드는 스테이지로 준비될 때까지 2D, 공식 씬은 화면 밖에서 지어 준비 뒤 교체) | `public/js/render/board3d/scene.js _prepare·warm·_warmOfficial`, `public/js/render/app.js warm3d`, `test/render/board3d-official-retry.test.js` | `render.md` 「3D 보드 첫 그리기 미리 준비」 |
| 필드 첫 프레임 미리 올리기 (로딩 화면 뒤에서 텍스처를 프레임마다 올린 뒤 필드를 그림, `ready`까지 로딩 화면 유지) · 튕긴 페이지 기록 (보고서 줄을 localStorage에 두고 다음 페이지 진단에 `previous page:`·`prev …`) · `setup` 부분·첫 프레임 계측 | `public/js/render/app.js` 「first frame」, `public/js/screens/game.js fieldLoading`, `public/js/diag.js installPageRecord·mountTimer part`, `test/diag-page.test.js`, `test/render/fieldview.browser.test.js` | `render.md` 「필드 첫 프레임 미리 올리기·튕긴 페이지 기록」 |
| 심해 구역의 지상 적을 0.7칸(잠수원 0.2칸) 내려 그리고 수면 아래 몸을 물빛으로 칠함 (공식 `trap_sea_drown[enemy]`·물 셰이더) | `public/js/render/units.js deepSink`, `test/render/deep-sink.test.js` | `render.md` 「심해 구역 잠김」 |
| 심해 구역에 잠긴 몸을 향하거나 거기서 나오는 탄·이펙트는 도로 높이에서 자르지 않음 (수면은 아무것도 가리지 않음) | `public/js/render/fx/projectiles.js flightSink`, `fxplayer.js FxInstance.setSink`, `test/render/deep-water-fx.test.js` | `fx.md` 「심해 구역의 바닥 자르기」 |
| 적 경로 미리보기 (공식: 전투 시작에 표시된 레벨 액션의 경로를 커서 2개가 달림, 첫 유닛 3초 전 — 행동개시 대사가 여기서 남) | `server/sim/routePreview.js`, `public/js/battle/runner.js`, `public/js/render/fxroute.js createBattleCursors`, `test/match/route-preview.test.js` | `render.md` 「적 경로 미리보기」 |
| 규칙 모드 클래식·캐주얼 (방마다: 클래식 = 공식 그대로, 캐주얼 = 브리핑 전장 카드·다시 뽑기·보스 경로 미리보기를 켜고 리더 피해 상한을 무효 대신 30만 절삭으로; 옵션 표 하나; 랜덤 매칭 큐도 규칙 모드별, 로비에 큐별 대기 인원) | `shared/ruleset.js`, `server/lobby.js setRuleset`, `server/matchmaking.js counts`, `public/js/ui/ruleset.js`, `public/js/screens/room.js`, `public/js/screens/lobby.js`, `public/js/screens/briefing.js`, `test/ruleset.test.js`, `test/lobby-ruleset.test.js` | `ui.md` 「규칙 모드 — 클래식·캐주얼」 |
| 규칙 모드 커스텀 (방장이 항목마다 정함: 맹약·라운드·적 유형·리더 적·전장·진행 설정 창, 브라우저 프리셋·공유 코드; 혼자 공개 매칭 불가, 커스텀 공개방은 빠른 매칭 박사만(2026-11-20); 판이 모든 설정을 읽음 — 캐주얼 편의 기능 넷, 판 흐름(맹약·리더 적·전장 금지, 라운드 수, 휴식 기간, 목표 HP), 전투(라운드별 적 강화 효과(바탕 순서 + 바꾼 라운드)·결정 라운드(机变)·리더 적 능력치, 대미지 상한, 999중첩 해제); 브리핑·본 판 정보에 공식과 다른 항목 요약) | `shared/ruleset.js`, `shared/protocol.js`, `server/lobby.js`, `server/matchmaking.js fits`, `server/match/gamedata.js`, `server/match/pool.js drawDisabledBonds`, `server/match/match/settle.js`, `server/sim/damage.js leaderHitLimit`, `shared/constants.js layerGainRoom`, `public/js/ui/customRules.js`, `public/js/ui/customRulesStore.js`, `public/js/ui/customSummary.js`, `public/js/ui/ruleset.js`, `test/ui/custom-rules.test.js`, `test/ui/custom-summary.test.js`, `test/match/custom-flow.test.js`, `test/match/custom-battle.test.js`, `test/match/custom-sp.test.js` | `ui.md` 「규칙 모드 — 커스텀」 |
| 8인 협동 모드 (별도 방 크기 8: 사람만·5명 이상이면 시작, 8인 전용 대기열 — 5명 이상이면 바로 시작 투표; 1인당 체감을 4인과 같게 한 수치 `config.eightPlayer`, 시작 인원 5–8명에 맞춰 4인 값과 직선 보간; 연합 방어 도우미 3명 = 2인 필드 + 1인 맵(29열, 시간 ×1.5), 4명 = 2인 필드 두 벌(37열, ×2); 규칙 모드 셋 다 고름) | `server/lobby.js`, `server/matchmaking.js`, `server/match/gamedata.js`, `server/sim/wideStage.js`, `server/match/unite.js`, `tools/build-data.mjs`, `test/eight-player.test.js`, `test/queue-vote.test.js` | `sim.md` 「8인 협동 모드」 |
| 8인 협동 모드 화면 (로비 「인원」 4인/8인 스위치·크기별 대기 인원, 방 8석 두 줄·5명 이상 앉으면 시작, 대기 창 n/8, 본판 8줄 플레이어 목록·좌석 색 8개·기변 12장 4×3·최종 공세 진입 4+4, 결산 색 8개) | `public/js/screens/lobby.js`, `public/js/screens/room.js`, `public/js/ui/matchQueue.js`, `public/js/ui/teamPanel.js`, `public/js/ui/choiceOverlay.js`, `public/js/ui/battleArt.js`, `test/ui/eight-player-ui.test.js` | `ui.md` 「8인 협동 모드 화면」 |
| 8인 넓은 연합 방어 필드 그리기 (29·37열 무대 기록, 2D·3D 격자 폭, 공식 3D 씬 사본, 全景·절반 카메라, ‹ › H0–H3) | `shared/wideField.js`, `public/js/render/app.js`, `public/js/render/board3d/official.js`, `public/js/render/projection.js`, `public/js/battle/observe.js`, `test/render/wide-field.test.js` | `render.md` 「8인 넓은 연합 방어 필드 그리기」 |
| 보스 경로 미리보기 (공식에 없는 편의 기능, 캐주얼 규칙 모드만: 최종 공세·숨겨진 핵심 준비 단계에서 걷는 보스의 이번 판 경로, 대사 없음) | `server/match/bossPath.js`, `public/js/render/fxroute.js`, `tools/boss-route-map.mjs`, `test/match/boss-path.test.js` | `render.md` 「보스 경로 미리보기」 |
| 스킬 효과음 보강 (ON_SKILL_START가 없는 스킬은 ON_ABILITY_START/ON_CUSTOM_TRIGGER [start]/ON_ABILITY_ON/HIT 뱅크) | `tools/assets/skill-sfx.mjs` | `audio.md` |
| 스킬 모드 공격·타격음 + 공식 믹서 그룹 볼륨 + 믹서 스냅샷 | `public/js/audioOfficial.js`, `public/js/audioSnapshot.js`, `tools/assets/skill-mode-sfx.mjs`, `test/local-patch-audio.test.js`, `test/local-patch-skill-music.test.js`, `test/local-patch-skill-snapshot.test.js` | `audio.md` |
| 더빙 효과음 (浊心斯卡蒂: 음성 언어의 더빙판 배치·스킬 시작음에 대사가 섞여 있음 — 공식 `soundFxVoiceLang`; 그 스킬은 작전중 대사 없음 `charWord: false`) | `tools/assets/skill-mode-sfx.mjs dubbedSfx`, `public/js/audio.js unitDub`, `public/js/voicePolicy.js`, `tools/local-extract/skill_cast.py`, `test/audio-dub.test.js` | `audio.md` 「더빙 효과음」 |
| 라운드 작전 종료 효과음 (내 일반 전투 결과에 공식 `ui.ON_ACT1AUTOCHESS_BATTLEOVER_*`) | `public/js/ui/gameLogic/phases.js battleOverOf` | `audio.md` 「작전 종료 효과음」 |
| 랜덤 매칭 성사·실패·취소음, 방 입장음, 대기 중 숨은 탭에서도 소리 유지 + 탭 제목 깜빡임 | `public/js/ui/matchQueue.js queueCue`, `public/js/screens/room.js joinedDoctors`, `public/js/audio.js keepAwake` | `audio.md` 「랜덤 매칭·방 알림음」 |
| 카운트다운 경고음을 공식대로 주황이 되는 순간 1회 (단계별 공식 경고 시간) | `public/js/ui/gameLogic/phases.js countdownWarnAt`, `public/js/ui/components.js Countdown onWarn` | `audio.md` 「카운트다운 경고음」 |
| 갱신 버튼 강조 (전략이 다음 수동 갱신에 작용할 때 테두리가 빛남: 두요야 라운드 첫 2회, 오키드 매번, 페페 특수 갱신 대기, 키아베 N번째 갱신 직전, 규정 피구리노 라운드 첫 갱신; '추종자들'·투기 주사위로 받은 지령도 같음 — 전략 처리기의 `onNextRefresh`가 `onRefresh`와 같은 판정으로 답한다) | `server/sim/content/bands/meta.js` `onNextRefresh`, `server/match/player/views.js` `refreshBoost`, `public/css/refresh-boost.css`, `test/local-patch.test.js` | — |
| 상점 칸을 바꾸는 효과는 그 칸의 얼림을 따름 (원본은 `setShopSlot`이 항상 `frozen: false`; 佩佩·杜遥夜 특수 갱신은 수동 갱신이라 upstream #584 이식 뒤엔 동결이 먼저 풀림) | `server/match/effectsMeta.js setShopSlot` | — |
| 디버그용 재화 고정 (`SP_DEBUG_FUNDS=<0..999>`이면 사람 플레이어 재화가 그 값으로 고정, 봇은 그대로) | `server/local-patch.js debugFunds` | `ui.md` 「디버그 패널」 |
| 콘솔 모드 (단독 방에서 켬, 로컬 디버그 모드는 모든 방: 오퍼레이터·선발·장비·적 추가, 라운드 이동, 완성 보드, 리더 변경, 맹약 층수, 재화 고정, 리더·탈락 뒤 같은 라운드 정비, 기록 제외, 판 도중 제보; 옛 게임 내 디버그 패널) | `server/local-console.js`, `server/local-patch.js` `setConsole`·`onMatchCreate`, `server/local-debug-board.js`, `public/js/ui/consolePanel.js`·`consoleLists.js`·`consoleToggle.js`, `public/css/console-panel.css` | `ui.md` 「콘솔 모드」 |
| 이펙트·사운드 디버그 페이지 = 샌드백 아레나 (`SP_DEBUG_PAGE=1`일 때만, 그 밖에는 404 — `/js/debug/*` 포함) | `public/debug.html`, `public/js/debug.js`, `public/js/debug/arena.js`·`sandbag.js`, `server/http/guards.js debugPageHidden`, `test/local-patch-debug.test.js` | — |
| `/healthz` 축소 (프록시를 거친 요청은 `ok`·`version`·`app`·`build`만, 접속자·방 수는 서버 안에서만) | `server/http/guards.js proxiedRequest` | — |
| 방별 진행 상황 (내부 `GET /healthz/rooms`: 방 코드·모드·난이도·단계·라운드·사람/접속/봇 수·끊긴 뒤 지난 분, 프록시 경유는 404) | `server/local-rooms.js`, `test/local-patch-rooms.test.js` | `ui.md` 「서버 재시작 예고」 |
| 게임 결과 통계 로그 (판이 끝날 때마다 `[stats] {JSON}` 한 줄 — 모드·난이도·스테이지·보스·승패·도달 라운드·시간, 플레이어별 닉네임·봇 여부·라운드·LP·편성·맹약·전투 통계. playerId·시드는 뺌) | `server/local-stats.js`, `test/local-patch-stats.test.js` | — |
| 밸런스 로그 (관리자 결정 2026-12-23: 난이도 조정용. 맹약의 초월·임계와 규정의 초월(협동, 솔로 등급 15–20) 판만, 커스텀 규칙·콘솔 판은 뺌. `[stats-round] {JSON}`을 1라운드 시작·라운드 정산마다·판 끝에 한 줄씩 — LP·샌 적·연합 방어·맹약 중첩·상점 레벨·배치 수, 임계의 제시된 카드·유물과 고른 것, 리더 체력과 깎은 양. 라운드마다 남기므로 재시작 투표나 배포로 끊긴 판도 그때까지는 남음. 플레이어는 닉네임과 브라우저 ID를 서버 키로 바꾼 값으로만 구분) | `server/match/roundLog.js`, `server/local-stats.js`, `server/local-moderation.js statsId`, `test/match/round-log.test.js`, `test/local-patch-stats.test.js` | — |
| 서버 지연 로그 (이벤트 루프가 `SP_LAG_LOG_MS`(기본 30 ms, 0 = 끔) 넘게 밀린 초가 이어지면 `[lag] {JSON}` 한 줄 — 가장 긴 지연, 이어진 초, CPU, 매치 계산의 종류(AI 정비 `bot-plan`·`bot-rehearsal`, AI 전투 `bot-battle`, 이어받기 `takeover`, 검증 `verify`, 항복 `surrender`, 리더전 `boss-battle`, 나머지 `match`)별 시간과 방 코드. 무거운 계산을 새로 넣을 때는 `Match.later`의 셋째 인자로 종류를 적는다) | `server/loop-lag.js`, `server/match/match/infra.js` `later`·`guardTimed`, `test/loop-lag.test.js` | — |
| 결산 화면 피드백 보내기 (버그·제안을 서버 `SP_FEEDBACK_DIR`에 보관, `SP_FEEDBACK_REPO`가 있으면 relay가 GitHub issue로 등록) | `server/local-feedback.js`, `server/feedback-relay.js`, `public/js/ui/feedback.js`, `public/css/feedback.css`, `test/local-feedback.test.js`, `test/feedback-relay.test.js` | `ui.md` 「결산 화면 피드백 보내기」 |
| 스킬 범위 발동 — **확정**(관리자 결정 2026-10-11): 클라 `AutoChessBattleTrigger` 그대로(0.2 s 패스·패스당 한 번·2.2 s 블록, rangeId 상자의 적). 옛 `ACTIVE_RANGE`(2026-10-07)는 되돌리기 기록만 | `tools/build-data.mjs resolveTrigger`, `server/sim/skills.js autoTrigger`, `server/sim/battle/lifecycle.js _autoTriggerPass`, `server/sim/content/kits/README.md` 「5. Auto-cast trigger」 | `sim.md` 「스킬 범위 발동」 |
| 중장 스킬 공식 `TAKE_DAMAGE` (관리자 결정 2026-10-28): 深巡·雷蛇·号角·灰毫·余 편차와 补位·자선 중장 DEFAULT 예외를 없앰 — 피격 또는 공격할 적(범위 안·저지)으로 시전 | `tools/build-data.mjs resolveTrigger`·`validateAll` | `sim.md` 「중장 스킬 공식 TAKE_DAMAGE」 |
| iframe 차단 헤더 | `server/http/common.js setSecurityHeaders` | — |
| 나가기 창에서 「暂离（AI 托管）」 숨김 — 나가면 자리를 포기한다 | `public/js/ui/matchChrome.js` (`AWAY_OPTION = false`) | — |
| 맹약 스택 세 자리 줄바꿈 수정 | `public/i18n/ko/ko.css` | — |
| 제국의 갑주 등장 폭격·3연타 PRTS 수치, 성당 검사(圣堂剑士) 탄약 소모 스킬·탄약 표시, 일반 공격 선택자가 지상만인 적은 비행 아군을 공격하지 않음(프리팹을 추출이 읽은 `attackMotion`) | 키트 `server/sim/content/enemies/special.js`·`server/sim/content/enemies.js` (`kitForeverEnhance`), 비행 규칙 `server/sim/content/enemies.js` (`holdAttackMotion`, `refilterAttackMotion`) | `sim.md` |
| 频次(특수 HP, "N회 피해로 격파") 적에게 隐德来希 효과가 한 번에 여러 칸을 깎던 것: 萃血 최대 HP 흡수는 频次 적에게 안 걸림(PRTS 萃血 비고 「无法对…拥有特殊生命值机制的敌人…生效」), 心烛가 받은 피해를 원래 적에게 넘길 때 频次 적이면 출처 없는 진실 피해 1회(=1)(PRTS 비고 「无来源真实伤害…如特殊生命值机制」) | `server/sim/content/kits/ops/op-etlchi.js` | — |

`server/sim/`은 서버와 브라우저(클라이언트가 돌리는 보스·히든 전투) 양쪽에서 실행된다.
`server/local-patch.js`는 서버 전용이다.

## 버전 표기 (2026-10-06, 관리자 결정; 2026-10-09 하나로 합침)
- 이 포크는 **자체 버전**(semver)을 쓴다. 1.0.0부터(공식 화면 재현판이 첫 정식판).
- **1.2.0부터 버전은 하나**(관리자 결정 2026-10-09): 하드 포크로 원본 기반 숫자가 0.2.0에 멈췄고(0.2.1·0.2.2 수정은 이미 옮겨 와서 오히려
  틀린 정보), 그래서 `shared/constants.js APP_VERSION` 자체를 우리 버전으로 쓴다. `package.json`·`package-lock.json`·`CHANGELOG.md` 첫 항목이 같은 값
  (`test/version.test.js`). `localVersion()`(`shared/constants.js`)은 `APP_VERSION`을 그대로 돌려주며, 호환을 위해 `/healthz`·피드백 기록의 `local` 칸에 남는다.
  언어 팩의 `app` 범위 `>=0.2.0`은 1.2.0도 만족하므로 그대로 둔다.
- 올리는 규칙(관리자 결정 2026-12-02 — 자리를 공식 위수협의의 업데이트 단위에 맞춘다. 그 전 규칙은 아래 「옛 규칙」):
  - **첫 자리(x.0.0)는 완전히 새로운 시즌이 추가될 때.** 2.0.0 = 「규정」 공개와 공식 행사 화면 이식(관리자 결정 2026-11-12).
  - **가운데 자리(x.y.0)는 공식 위수협의의 업데이트 단위가 들어올 때**: ① CN 공식의 위수협의 패치를 옮김(2.1.0 = 2026-12-02 CN
    「규정」 표 갱신) ② 한 시즌 안의 갈래가 나뉨 — 「맹약」의 상반기·하반기, 「규정」의 시퀀스 1(지금)·시퀀스 2(앞으로) — 의 새 갈래를 추가함.
    CN의 변경이 단순 수치 조절뿐이면 끝자리다(관리자 결정 2026-12-31, 2.2.1 = 2026-12-23 난이도 조정).
  - **끝자리(x.y.z)가 그 밖의 모든 배포**: 공식 재현 수정, 이펙트·소리, 새 화면·모드·설정, 선발 오퍼레이터 추가, 전투 규칙의 큰 손질도 끝자리다.
  - `CHANGELOG.md`의 `### 새 기능` 절은 버전 자리와 상관없다. 끝자리 판에도 새로 생긴 기능이 있으면 쓴다(관리자 결정 2026-10-13).
  - 버전은 배포 횟수와 무관하다. 커밋 종류(`feat`/`fix`)의 정의는 그대로이고 버전 판정에만 쓰지 않는다. 버전 숫자를 읽는 코드는 없고,
    언어 팩의 `app` 범위 `>=0.2.0`도 그대로 맞는다.
  - 옛 규칙(2.0.16까지; 관리자 결정 2026-10-12, 2026-10-13·2026-10-26 고침): 끝자리가 기본이고, 가운데 자리는 고를 수 있는 콘텐츠(전장·적)
    추가·전투 규칙 체계 교체·관리자가 큰 판으로 정한 묶음일 때였다(1.6.0 = 저지·행동 순서 교체). 그 전(2026-10-12 전)에는 `feat` 커밋이 하나라도 있으면 가운데 자리였다.
- 보이는 곳: 타이틀 `v1.2.0 / WEB SIMULATION`(title.js 1줄, 영어 — 관리자 결정), `/healthz`의 `app`·`local`, 서버 시작 로그.
- **버전 올리는 법:** `APP_VERSION`, `package.json`·`package-lock.json`의 version, `CHANGELOG.md` 첫 항목(`## x.y.z — 날짜`), 저장소 `README.md`의 버전 배지와
  `v… / WEB SIMULATION` 문구를 함께 고쳐 커밋한다(`test/version.test.js`가 확인. README에 배포 버전을 쓰기로 한 관리자 결정 2026-10-09).

## 테스트
- 전체 `node --test`: **실패 0이 기준.** 하드 포크부터 upstream 테스트도 우리 것이라, 로컬 동작 변경으로 깨지던 원본 테스트는 「의도한 실패」로
  두지 않고 고쳤다. 고친 곳마다 `local patch` 주석이 근거 절을 가리킨다:
  - 동작 변경에 맞춘 것: `render/unitview` 등급 칩(전투 중 없음), `render/playtest6_elembar`(원소 줄은 공식 발밑 바 `lpBars` 아래),
    `render/feedback3-leader-prep`(보스는 `lpBars`), `sim/battle` 'dmg' 5번째 칸(숫자 플래그), `content/enemies_bosses` 管·弦 첫 발동(공식 SP
    50초 / 25초, `firstCast`), `sim/feedback1f-liftoff` 제국의 갑주 포격(1.33초부터 0.53초 간격, 5.5초 동안 8발), `docs-consistency` 음성 경로
    `/voice/kr/`·결산 대사 보관(`holdResultVoice`), `asset-network` 음성 기본 `kr`, `version` 자체 버전 표기, `ui/feedback3-audio-mix`
    공식 믹서 게인(`officialGain`), `ui/standin-ui` 모델 서명 뒤 소환물 칩, `docs-paths`(옛 설계 문서 15.1절 인용을 문장으로).
  - EN 클라이언트에 없는 것 허용: `ui/emotes`·`ui/localArt`(愚人节 이모티콘 테마 — fooldoctor 등 — `emoticon_foolsday_*` 번들이 EN에 없음: 추출 안 된
    테마는 건너뜀), `ui/moduleIcons`(INC-Y 아이콘이 EN `ui_equip_type_hub_h2_0.ab`·`ui_equip_type_direction_hub_h2_0.ab`에 없고 `inc-x`만 있음 →
    글자 타일), `render/board3d-extract` 立绘(`chararts`는 WebP만 — `ui.md` 「정비 화면 HUD」의 立绘 추출). fooldoctor·INC-Y는 CN 클라이언트가 있어야 뽑을 수 있다.
  - 고친 버그: `render/board3d-extract` 노멀 맵 — EN 클라이언트의 `TX_autochessi_N`은 Unity DXT5nm(R=1, X는 A, Y는 G)인데 BC5(R=X)로 읽어
    파생 노멀이 평평했다(z 평균 128). `tools/local-extract/extract.py derive_normal_rg`가 R이 전부 255이면 A를 X로 쓴다(다시 파생한 노멀 맵은
    B 평균 249); 기존 PNG에서 다시 파생(`run_derived` + `run_webp`, 클라이언트 불필요).
  - 가끔 시간 문제로만 실패(단독 실행은 통과): `lobby` 「solo resume window」, `lobby-integration` 재접속, `match/realtime` 「real-time co-op over websockets」.
  - golden 다이제스트는 전투 규칙을 바꾸면 `npm run golden:update`로 다시 만든다(바뀐 결과가 의도한 것인지 먼저 확인).
- 영역별 테스트 예: `test/local-patch.test.js`(서버 쪽 로컬 기능), `test/local-patch-battle.test.js`(전투 버그: 우타게 S2 그림·저지, 魔王 S3 재분배,
  은신·위장 vs 스플래시, 污染秽蚀 vs 은신), `test/local-patch-camou.test.js`(위장 아이콘 `UF.CAMOU`), `test/local-patch-status-boomerang.test.js`
  (상태 이펙트 중첩, 回环射手 부메랑), `test/local-patch-hud.test.js`(전투 화면 UI: 화면 고정 단위, 아군 바 위치·색, 탄환 칸, 정비 칩, 장비 바, 적·보스 바,
  보스 SP, 원소 링, 공식 숫자, 상태 이펙트, 방향 표시).
