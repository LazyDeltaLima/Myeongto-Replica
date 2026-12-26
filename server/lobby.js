// server/lobby.js — rooms, seats, host, AI seats, ready/start, reconnect, and room → Match wiring
// (DESIGN §2, §6.1 LOBBY, §8.1). Implements the handler interface consumed by server/net.js.
//
// Rules (the choices where DESIGN is silent are marked ▸):
//   * Rooms are keyed by 4-letter codes from an unambiguous alphabet (no I/O, letters only). Join codes are
//     case-insensitive.
//   * 'solo' rooms hold exactly one human and never bots. 'coop' rooms have 4 seats (humans + AI bots).
//     Humans and bots take the lowest free seat index; seat indexes never compact.
//   * The 8-player mode (maintainer decisions 2026-10-16, 2026-10-19; shared/constants.js LARGE_SEATS): room.create
//     { mode: 'coop', size: 8 } (or room.setSize, below) makes a co-op room of 8 seats (room.state `size`; every other room is 4). It holds humans
//     only — room.addBot is refused (ROOM_FULL) and a handed-over AI seat is dropped — and room.start needs at least
//     LARGE_MIN_PLAYERS (5) Doctors seated (SEATS_OPEN; maintainer decision 2026-11-01, until then all eight), connected and
//     ready like any start. The new match of a passed vote (the briefing's reroll, the in-match restart) needs them too:
//     short of five — someone left the match — the room goes back to LOBBY instead (maintainer decision 2026-11-02). Local debug mode (server/local-patch.js largeBots) lets AI seats count toward it for testing
//     (room.state `largeBots`). The match gets `size` 8 and its seats (its numbers: config.eightPlayer, scaled by the head
//     count — server/match/gamedata.js largeAt).
//   * ▸ Being in a LOBBY room and sending room.create / room.join implicitly leaves it. While your room is
//     in a match, create/join of another room fails with ROOM_STARTED (send g.leave or room.leave first).
//   * Host-only: room.setDifficulty, room.setRuleset, room.setAiPicksLast, room.setSize, room.addBot, room.removeBot, room.kick,
//     room.moveToSpectator, room.start, room.setPublic, room.setAutoStart. ▸ Changing the difficulty, the ruleset, the AI-picks-last option
//     (co-op only) or the size un-readies the other humans.
//   * room.setSize { size } (maintainer decision 2026-11-02): the host of a co-op room switches it between 4 and 8 seats
//     before the match. 4 → 8 frees the AI seats (the
//     8-player mode has none; local debug mode keeps them); 8 → 4 is refused while more than four seats are taken
//     (ROOM_FULL) and moves the seated players into the first four seats in seat order. Spectators stay.
//   * 규칙 모드 (shared/ruleset.js, maintainer decisions 2026-10-15, 2026-10-18): every room has a ruleset — classic
//     (the official rules), casual (this remake's conveniences) or custom (the host's settings, `custom`). room.create
//     { ruleset?, custom? } picks it (default classic), the host changes it before the match with room.setRuleset
//     { preset, custom? }, room.state carries it, the drain hand-over keeps it and every match of the room (a briefing
//     reroll's too) gets it.
//   * 规程等级 (maintainer decision 2026-11-08; shared/seasons.js `soloGrades`, shared/constants.js MAX_GRADE): a solo room
//     of such a season has a `grade` (room.state, the hand-over) — 1–20 or 极速模拟 (FAST_GRADE) — chosen by room.create /
//     room.setDifficulty { grade } (absent: the first grade of the difficulty asked), every grade open (no unlocks). Its
//     difficulty is the grade's, and its matches play `mode_single_<grade>` (modeIdFor). A grade in any other room is
//     BAD_MSG. Its co-op rooms have 4 or 8 seats as in every season (maintainer request 2026-11-16) and its custom ruleset
//     is open.
//   * 临界 (feat, maintainer decisions 2026-12-21; shared/ruleset.js `ascension`, shared/seasons.js `ascension` — hidden:
//     only a server whose SP_FEATURES names it, Lobby.features, offers it; the first pong says `features`): in a season
//     with it the 规则 presets are classic / ascension / custom (seasonPresets), and a preset the room's season lacks — a
//     remembered or handed-over casual there, an ascension elsewhere — reads as classic (seasonPreset, seasonRuleset). A
//     临界 room, solo or co-op (4 or 8 seats), carries a step 1–10 (`ascension`: room.state, the hand-over, the public
//     room list, m.public) chosen by room.create / room.setDifficulty { ascension } (absent: the first, or the room's
//     own on setDifficulty; in any other room BAD_MSG) and plays 终极模拟 whatever difficulty is asked. It has no AI
//     teammates: room.addBot is refused (ROOM_FULL), turning a room 临界 frees its AI seats and a handed-over one is
//     dropped. The server does not check which steps a player has unlocked (the page keeps that). The host's page sends
//     its unlocked steps with room.create / room.setDifficulty { ascensionOpen } (room.state `ascensionOpen`, the
//     hand-over), so a guest's 选择模拟协议 shows how far the host may go; it goes with the 临界 preset and the host.
//     A won match that unlocks the host's next step leaves the room on it (selectNextAscension; maintainer decision
//     2026-12-26).
//     ▸ room.start requires every other human to be connected and ready; the host's start counts as the host's
//     ready (the host may still toggle room.ready for display).
//   * room.kick {seat, playerId} (community report #17, owner approved): before the match only, the host removes another
//     human like an AI seat (an AI seat stays room.removeBot's; never the host itself). `playerId` names the player the
//     host confirmed: a seat that changed hands meanwhile (left, someone else joined) is refused with BAD_TARGET. The
//     seat is freed at once and the player gets `room.closed {reason:'kicked'}` — now, or on the next resume when
//     offline (with the result replay, as the grace timeout) —, so the reconnect token no longer leads back to the seat
//     (it stays the player's identity: net.js sessions belong to players, not seats). For `kickBlockMs` (10 min,
//     maintainer decision 2026-11-20) the player's room.join of that room is refused (ERR.KICKED; Room.kicks), and a
//     public room hides from that player's list and matchmaking (공개방 below); public or not.
//   * Host migration: when the host leaves (or is removed), the lowest-seat remaining human (connected
//     ones first) becomes host; in LOBBY a guest's ready does not pass into the host role (migrateHost). A room
//     without humans is disposed (bots never keep a room alive).
//   * Disconnect in LOBBY: the seat shows connected=false and is freed after `lobbyGraceMs` (60 s); a
//     session that comes back after that gets `room.closed {reason:'timeout'}`.
//     Disconnect in a match: the seat is kept and match.onDisconnect(playerId) is called.
//   * Reconnect: `hello` with a known token (reconnect window, 10 min, see net.js) rebinds the session;
//     the lobby then broadcasts room.state and, in a match, calls match.onReconnect(playerId).
//     Solo runs (下半: "休整期及机变阶段没有时间限制…24小时内随时返回", research 01 §1 / 06 §17): a session that drops
//     while its solo room's match runs stays resumable for the official `config.constants.singleReconnectTime`
//     (86400 s; option `soloReconnectWindowMs` overrides it) instead of the 10-minute window — the untimed solo match
//     simply waits (net.js session.resumeWindowMs, set at every disconnect). Only after that does expiry turn into
//     match.onLeave ('abandoned'). The extension outlives the match, so a run that ended meanwhile (e.g. a server-run
//     Final Assault) still shows its result on the player's return.
//     A repeated hello on a live connection is a full resync: room.state goes to the requester only
//     (broadcast only when the seat visibly changed, e.g. a rename in LOBBY); the heavy part (match.onReconnect,
//     or the result replay below) runs at most once per `resyncMinGapMs` per session — extra requests inside
//     that window coalesce into one deferred resync, so hello spam cannot amplify into ~15 KB per request.
//   * Result replay: the match's final m.public and each human's m.result are kept after the match ends. A
//     human who resyncs (resume after a drop, a reloaded tab, a repeated hello) while the room is back in LOBBY
//     gets room.state followed by those two frames again, until they act in the room (ready, difficulty, the
//     AI-picks-last option, AI seats, start), leave it, or a new match starts. A human removed by the lobby grace
//     gets them right after `room.closed {timeout}` on their next resume (Match.onReconnect cannot do this: the
//     lobby drops the match reference at onEnd and disposes it on the next macrotask).
//   * Per-network limits (internet clients only, see net.js clientAddress): at most `maxRoomsPerAddr` rooms
//     created from one network may exist at once and at most `maxMatchesPerAddr` matches started from one
//     network may run at once (room.create / room.start → ERR.RATE). Without them a socket loop could fill
//     `maxRooms` or keep hundreds of unattended matches simulating for the whole reconnect window. At most
//     `joinRateMax` (10) room.join from one network within `joinRateWindowMs` (30 s; ERR.RATE, maintainer decision
//     2026-11-20): a public room's key is on the list for anyone, a key guessed in a loop is not.
//   * Permanent departure during a match (room.leave, g.leave, reconnect window expired): the seat is
//     marked departed (shown as connected=false), match.onLeave(playerId) is called, and the seat is freed
//     when the match ends. 'g.leave' is handled here and never reaches match.handle().
//   * All other 'g.*' messages go to room.match.handle(playerId, msg); its {ok}/{error} becomes the reply.
//   * Match lifecycle: room.start → new Match({...}) → room.state (inMatch=true) → match.start(). The match gets
//     `matchNo` = the room's match number (1, 2, …): with the seed it keeps battleIds unique across the room's
//     matches, so a late b.progress / b.result of the previous match is ignored by the next one (DESIGN §14).
//     onEnd(summary) → room back to LOBBY (departed seats freed, humans un-readied, disconnected humans
//     get the lobby grace), dispose() on the next macrotask. Players can start again.
//   * room.closed reasons: 'timeout' (removed after lobby grace), 'kicked' (room.kick, room.removeSpectator), 'empty' (a
//     spectator whose room lost its last player), 'shutdown' (server stopping), 'newVersion' (a draining server closed
//     its waiting room; `moved: true` when the room was handed to the new server — server/local-generation.js).
//   * Deploy handoff (server/local-generation.js): roomSnapshot(room) is a waiting room as the new server rebuilds it
//     (settings, seats, host, AI seats, each human's reconnect token); adoptRoom(snapshot) rebuilds it there with every
//     human disconnected (net.js SessionRegistry.adopt) for a longer lobby grace, so each player's reloaded page resumes
//     its seat with its old token like a reconnect. ▸ The room keeps its code unless the new server already uses it.
//   * Operator loadout (DESIGN §16): room.loadout { entries } is checked strictly against the game data
//     (shared/protocol.js checkLoadout: known visible chess, a skill index legal for the normal AND the elite status, a
//     module of the elite or 'none'; any bad entry rejects the whole message, nothing is stored). ▸ It is stored on the
//     session (it follows the player into every room they create/join, and survives a resume) and on the seat; the
//     match receives seats[].loadout (bots: none — they fight with the defaults). ▸ Accepted any time: in a LOBBY room
//     (or outside a room) it simply replaces the stored one; while the room's match runs it is also handed to
//     match.setLoadout(playerId, loadout), which accepts it during INFO_CHECK / BAND_DRAFT (the 干员调配 entries of the
//     briefing and the strategy draft, maintainer decision 2026-10-14) and refuses it afterwards (WRONG_PHASE: the
//     match's loadout is locked, the stored one applies to the next match).
//     ▸ Its `ops` (0.2.2: the per-operator 潜能 / 练度, shared/protocol.js checkLoadoutOps — an operator of the 干员调配
//     roster or the 自选 owned pool, strict like the entries) travel with it: session.ops / seat.ops / seats[].ops and
//     match.setLoadout(playerId, loadout, ops); a message without `ops` sets none (every operator 潜能 6, 精英2 Lv.60).
//   * Operator ownership (干员持有, 0.2.0 补位, owner's decision 2026-10-05): room.ownership { notOwned } — the base chess
//     ids the player marked as not owned — is checked leniently (shared/protocol.js checkNotOwned: anything that is not
//     a droppable NORMAL chess is dropped, never the whole list; only a malformed list is BAD_MSG) and stored on the
//     session and the seat like the loadout. The match receives seats[].notOwned when it starts (bots: none — they own
//     every operator) and keeps it for its whole length: the setting is out of match ("局外设置，下一局生效"), so while
//     the room's match runs a new list is only stored for the next match (ROOM_STARTED 'stored for the next match',
//     never handed to the match). A spectator's list stays on its session.
//   * 自选编队 (0.2.0 DIY, the owner's decisions of 2026-10-05): room.diy { picks } — the player's picks for the four DIY
//     slots ({ [slotBaseId]: { charId, skillIndex?, uniEquipId? } | null }) — is checked leniently (shared/protocol.js
//     checkDiyPicks against the game data and the kit registry, server/sim/content/kits/index.js KITTED_CHARS: an
//     illegal pick — an operator without a kit, another tier's prototype, a prototype off its locked skill, a second slot
//     of one owned operator, the same operator twice in a tier, an unknown slot / skill / module — is dropped, never the
//     whole roster; only malformed picks are BAD_MSG) and stored on the session and the seat exactly like the
//     not-owned list: the match receives seats[].diy when it starts (bots: none — they field no 自选 piece [ASSUMED]),
//     and a change while it runs reaches it during its briefing / strategy draft (match.setDiy, 맹약별 선발 프리셋 —
// maintainer decision 2026-10-09), else is stored for the next match (ROOM_STARTED 'stored for the next match'). Every
//     `welcome` carries `diyKitted` (welcomeInfo): the operators a DIY slot may field, so the client's picker offers
//     exactly what the server accepts.
//   * These three settings are kept per 卫戍协议 season (maintainer decision 2026-11-01, shared/seasons.js): room.loadout /
//     room.ownership / room.diy name the season they belong to (`season`, absent = the default; one the server does not
//     offer → BAD_MSG), are checked against that season's data and stored on the session under it (settingsOf: the
//     default season's in the session's own fields, another's in session.seasonal). A seat takes those of its room's
//     season (humanSeat); a message of another season than the room's is only stored on the session (OK), never on the
//     seat or the match.
//   * 名片干员 (after upstream 0.3.3, the seat cards of the waiting room): room.card { charId } — the operator whose
//     portrait fills the player's seat card, '' for none — is kept only when data/cards.json (shared/cardOperators.js:
//     the visible, non-自选 chess and this server's 自选 picks of every season, and the few operators of
//     CARD_EXTRA_OPERATORS no season fields, listed for every season) lists it for a season the server offers,
//     whatever the room's season (cardAllowed; maintainer request 2026-11-18, as room.skins; another id: BAD_MSG, the
//     stored one stays). Stored on the session (it
//     follows the player into the next room) and the seat; the room's members see it as room.state seats[].card (human
//     seats with a card only). Checked again when the player takes a seat (humanSeat): a card no offered season has is
//     left off the seat, never cleared from the session. Cosmetic: any phase, spectators too (stored on the session).
//     A match gets it as the human seat's `card` (startMatch, matchCard): the seat's card, else the default card of the
//     room's season (shared/cardOperators.js cardPool / defaultCard — the one the waiting room's card shows), public as
//     m.public players[].card for the 协议启动！ screen (public/js/ui/battleReady.js); it reads no match random number
//     and no rule reads it. [ASSUMED·자료 없음:
//     the event's card shows the account's assistant (名片形象); this remake has no accounts, so the pick is made on
//     one's own seat card and kept in the browser — ui/seatArt.js]
//   * Operator skins (upstream 0.3.1 / 0.3.2 by hand; docs/rules/upstream.md 「오퍼레이터 스킨」): room.skins { skins } —
//     `{ [charId]: skinId }`, the official outfit each operator wears — is a plain map of at most SKIN_LIMITS.entries
//     pairs; a bad shape is BAD_MSG and keeps the stored map (shared/protocol.js checkSkinSelection). Not per season
//     (an outfit belongs to the operator): the session keeps the operators of any offered season and every seat card
//     operator (cardAllowed), a seat those of its
//     room's season and its 名片干员's of any season (humanSeat, skins(), card(): seatSkins), a match those of its
//     season and the card it started with (PlayerState.setSkins), a charId none of these has is dropped — so the seat card,
//     the matchmaking offer and the 协议启动！ screen wear the card's skin when the card operator is not in the room's
//     season (a 맹약-only card in a 规程 room). The skinId is never checked against an
//     asset list: the server has none to trust, and an unknown one draws the default model on the client. No phase
//     gate, unlike the settings above: a match receives seats[].skins when it starts AND takes a later change at once
//     (match.setSkins, any phase) — it is public (a teammate sees your outfit) and changes no rule. The room's members
//     see a human seat's non-empty map as room.state seats[].skins (the seat cards may wear it); a changed map is
//     broadcast while the room waits, during a match m.public carries it. Spectators: kept on the session only.
//   * Spectator seats (community report #26, owner's decision 2026-10-04 — a remake feature, the official room has none):
//     room.spectate { code } takes one of a co-op room's spectator seats (`spectatorSeats`, below), in its lobby or while its
//     match runs (▸ solo rooms: ROOM_FULL). A spectator is not a player: never in `seats`, never counted for the 1–4 players
//     or the start gate, never host, never keeps a room alive (a room whose last human leaves closes with room.closed
//     {empty} for its spectators). It receives room.state (`spectators: [{ playerId, name, connected }]`) and every match
//     broadcast (m.public, m.ticker, m.emote, b.pool — public data); the match registers it (opts.spectators /
//     addSpectator) and shows it fields like an eliminated player (b.start watch / m.field), never an m.private. It may
//     only g.watch (the heavy bucket, like every watcher), g.leave / room.leave, and room.loadout / room.ownership /
//     room.diy (stored for its session, never handed to the match); anything else → SPECTATOR (▸ emotes too). Host: room.removeSpectator { playerId } any
//     time → room.closed {kicked} to it. A room.join a co-op room refuses for want of a player seat (ROOM_FULL, ROOM_STARTED)
//     carries `room` { players, seats, round, spectators, spectatorSeats } in its error frame, so an invited page
//     can offer a spectator seat instead (maintainer decision 2026-11-14). A spectator in a LOBBY room may take a free player seat with room.join of the same
//     code, and a player of a LOBBY room may move to a free spectator seat with room.spectate of its own room (maintainer
//     decision 2026-11-15; the host role passes on, a reserved spectator takes the freed seat; refused during a match —
//     ROOM_STARTED —, with no spectator seat free — ROOM_FULL — and for the room's last
//     Doctor — BAD_TARGET: a spectator keeps no room alive). Disconnect / grace / reconnect / expiry work as for
//     a player seat (the seat is kept and given back on resume). The host may move another Doctor the same way:
//     room.moveToSpectator { seat, playerId } (maintainer decision 2026-12-02; the confirmed player as room.kick, before
//     the match, a free spectator seat — ROOM_FULL otherwise —, connected or not); the moved Doctor gets room.nudged
//     { reason: 'spectated', by: the host's name } and may take a seat again with room.join like any spectator.
//   * room.setSpectatorSeats { seats } (maintainer decision 2026-11-05): the host of a co-op room picks SPECTATOR_SEATS (2–6,
//     default MIN_SPECTATORS) before the match, kept across its matches and the drain hand-over (room.state `spectatorSeats`).
//     Refused below the spectators already seated (ROOM_FULL); nobody's ready changes: it is no rule of the match.
//   * Seat reservation (maintainer decision 2026-11-04, a remake feature): room.reserveSeat { on } — a spectator asks for
//     the next free player seat, or takes the request back; first asked, first seated, kept until it is taken back or its
//     spectator seat goes (room.state `spectators[].reserved`: the place in that order); a player gets ALREADY.
//     fillReservedSeats seats the connected ones
//     whenever seats are free outside a match: a match's end (before a vote's new match and its seat count, so the
//     spectator plays it without room.start's ready check — the reservation was the agreement) and a seat freed in LOBBY
//     (a human gone, an AI removed, the size raised). Only free seats: an AI seat stays the host's to remove. A dropped
//     spectator is skipped and keeps the place. Being seated keeps the session's replay (a result screen still owed).
//   * 랜덤 매칭 (maintainer decisions 2026-10-13, a remake feature): room.queue / room.unqueue / room.queueAccept /
//     room.queueVote go to the Matchmaker (server/matchmaking.js, its header has the rules): a per-difficulty co-op
//     queue of single players; a confirmed group of four gets a room of its own (queue order = seat order, the first is
//     host) and a match started at once, and a waiting player may be offered a seat in a public room (below). Its
//     session events come from onHello / onDisconnect / onExpire / shutdown here, a seat taken through room.join,
//     room.create or room.spectate from join / create / spectate (onSeated), a room's changes from broadcastState / disposeRoom (onRoom). room.queueRoom (a room's 빈자리
//     매칭, room.state `matching`, ERR.MATCHING) is gone (maintainer decision 2026-11-20): a public room does its work.
//   * 공개방 (maintainer decisions 2026-11-20, a remake feature — the official client has no room list): a co-op room is
//     private by default; room.create { public: true } or room.setPublic { on } (host, any phase; solo rooms: BAD_MSG /
//     BAD_TARGET) puts it on the list (room.state `public`; `publicSince` = when it was made public or its last match
//     ended, the later). lobby.watchRooms { on } subscribes the session (the 연합 매칭 screen, while it is open) to
//     lobby.rooms { rooms: [roomRow] } — every public room of every season, in LOBBY or in a match, never a private
//     one and never a playerId (Lobby.roomRow: code, season?, host { name, no = the 「#번호」 of shared/doctorNo.js },
//     difficulty, ruleset { preset }, custom? (a custom room's settings), size, seats [{ kind, host?, card?, skin? }], state, round?,
//     spectators, spectatorSeats, since) — sent on subscribing and then whole, at most once per `countsMinGapMs` and
//     only when it changed; a room that kicked the watcher within `kickBlockMs` is left out of that watcher's list.
//     A watcher that subscribed with `z: true` (its page reads binary frames: public/js/net.js) gets the list as one
//     binary frame, the JSON compressed with deflate-raw (server/net.js deflateFrame) — about an eighth of the text,
//     compressed once per change for every such watcher; the others get the text frame.
//     room.join of a public room is the list's 「참가」 (no confirmation); matchmaking offers its seats too
//     (server/matchmaking.js 「공개방」). A Doctor who comes into a public room with no free seat takes the seat of the
//     AI added last (AI seats give way; a private room's AI seat stays taken). room.setAutoStart { on } (host, public
//     rooms only — BAD_TARGET; going private turns it off): with every seat taken (AI seats too) and every other Doctor
//     connected and ready, the room counts `autoStartMs` (10 s, room.state `autoStartAt` in server time) and starts as
//     room.start would; a ready dropped, a Doctor leaving or a setting changed stops the count (a new count begins when
//     the room is full and ready again). The drain hand-over keeps `public`, `publicSince`, `autoStart` and the kick
//     records (by playerId: a kicked Doctor's own session is not handed over, so on the new server a record only holds
//     for a playerId that comes back — in practice the block ends with the deploy).
//   * Room nudge (대기실 호출, maintainer decisions 2026-12-01 and 2026-12-02, a remake feature — the official room shows
//     neither): every member (player or spectator seat) reports room.presence { hidden } when its page hides or shows
//     (public/js/ui/roomNudge.js), in LOBBY and during a match; a repeated value is ignored. The time it hid is kept per
//     member, not per seat (Room.away by playerId), so a spectator who hid and is seated later (fillReservedSeats, a
//     spectator taking a seat) shows as away from when it hid — visibilitychange is not sent again. room.state carries
//     it as seats[].awaySince (server time) — the room screen shows 「자리 비움」 once ROOM_AWAY_MS (1 min) has passed and
//     a disconnected seat shows 连接中断 instead; a change is broadcast only in LOBBY for a seated member. Leaving the
//     room forgets it. room.nudge { seat, playerId } (host, before the match): the confirmed player as room.kick, a
//     connected human who is not the host and whose page has been hidden `awayMs` (ROOM_AWAY_MS) — ready or not —, at most
//     once per `nudgeCooldownMs` (NUDGE_COOLDOWN_MS) per Doctor (ERR.RATE; room.state seats[].nudgeUntil, server time);
//     the Doctor alone gets room.nudged { by: the host's name }. A spectator whose page is hidden when fillReservedSeats
//     seats it gets room.nudged { reason: 'seated' } (maintainer decision 2026-12-02: the reservation is the consent to
//     it — no host, no cooldown, not gated by the page's call setting); the page alerts it only while hidden. Neither is
//     handed over on a deploy (the pages report again to the new server).
//   * Away host (maintainer decision 2026-12-05, a remake feature): room.voteHostAway { playerId } — a seated Doctor
//     votes to move the room's host, whose page has been hidden `awayMs`, to a spectator seat (before the match;
//     playerId = the host the Doctor saw: BAD_TARGET when the host changed, is offline or is not away; ROOM_FULL with
//     no spectator seat free; a spectator: SPECTATOR). The Doctors who decide are the connected seated humans other
//     than the host (Room.hostVoters): when every one of them has voted — at once when there is one — the host's seat
//     is freed as its own room.spectate would (seatToSpectatorSeat, migrateHost, a reservation takes the seat) and the
//     moved host alone gets room.nudged { reason: 'voted' }. A vote counts against that host and that absence only
//     (Room.hostVote keeps both: the host showing its page, or another host, drops the votes without a step of its
//     own), and a deciding Doctor who leaves, drops or moves to a spectator seat may complete it (settleHostVote).
//     room.state `hostVote` { ids, of } = who voted and how many decide, while a vote is open. Not handed over on a
//     deploy.
//   * Seat log (maintainer decision 2026-10-17: a "could not reconnect" report had nothing to go on): one info line per
//     seated human (player or spectator) who drops, comes back (and after how long), leaves a running match, or whose
//     reconnect window expires — `[lobby] <code> <name> (<playerId>) <event>`, with `R<round> <phase>` during a match.
//     A resume whose room is gone says why (the room.closed notice). Players outside rooms are not logged.

import { randomBytes, randomInt } from 'node:crypto';
import { DIFFICULTIES, ERR, LARGE_MIN_PLAYERS, LARGE_SEATS, MAX_SEATS, MIN_SPECTATORS, NUDGE_COOLDOWN_MS, ROOM_AWAY_MS, ROOM_CODE_LEN, SPECTATOR_SEATS, ASCENSION_DIFFICULTY, FIRST_ASCENSION, ascensionUnlock, firstGrade, gradeDifficulty, isAscensionStep, isGrade, modeIdFor, seatsOf } from '../shared/constants.js';
import { checkLoadout, checkLoadoutOps, cultivationCharIds, checkNotOwned, checkDiyPicks, checkSkinSelection, operatorCharIds } from '../shared/protocol.js';
import { deflateFrame, encode, isDroppable, isErrCode, sendRaw, sendSession } from './net.js';
import { getData as defaultGetData, lookup } from './data.js';
import { Match as DefaultMatch } from './match/Match.js';
import * as localPatch from './local-patch.js'; // local patch: room chat, chat factions, SP_MAX_BOTS
import { isLocalDiyPick } from '../shared/local-diy.js'; // local patch: the 自选 picks offered
import { KITTED_CHARS } from './sim/content/kits/index.js';
import { cardPool, defaultCard } from '../shared/cardOperators.js';
import { Matchmaker } from './matchmaking.js';
import { ASCENSION_PRESET, resolveRuleset, sameRuleset, rulesetWire, seasonPreset } from '../shared/ruleset.js';
import { borrowSeasons, fitCustomToSeason } from '../shared/seasonBorrow.js';
import { DEFAULT_SEASON, offeredFeatures, offeredSeasons, seasonFeature, seasonOf } from '../shared/seasons.js';
import { BOT_NAMES } from '../shared/botNames.js';
import { doctorNo } from '../shared/doctorNo.js';

/** Room code alphabet: uppercase letters without I and O (and no digits, so no 0/1). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * @typedef {{ lobbyGraceMs: number, maxRooms: number, maxRoomsPerAddr: number, maxMatchesPerAddr: number,
 *   resyncMinGapMs: number, soloReconnectWindowMs: number|null, joinRateMax: number, joinRateWindowMs: number,
 *   kickBlockMs: number, autoStartMs: number, awayMs: number, nudgeCooldownMs: number, seasons?: string[], features?: string[] }} LobbyOptions
 *   `seasons`: the seasons a room may name (default: the public ones and SP_SEASONS); `features`: the hidden season
 *   switches it runs (shared/seasons.js HIDDEN_FEATURES; default: those SP_FEATURES names)
 */
/** Tunables. @type {Readonly<LobbyOptions>} */
export const LOBBY_DEFAULTS = Object.freeze({
  lobbyGraceMs: 60_000,   // disconnected humans keep their lobby seat this long
  maxRooms: 1000,
  maxRoomsPerAddr: 16,    // rooms created from one client network that may exist at once (0 = unlimited)
  maxMatchesPerAddr: 8,   // matches started from one client network that may run at once (0 = unlimited)
  resyncMinGapMs: 1000,   // heavy resyncs (match state / result replay) per session at most this often on repeated hellos
  soloReconnectWindowMs: null, // a dropped solo run stays resumable this long (null = data singleReconnectTime, 24 h)
  joinRateMax: 10,        // room.join from one client network within joinRateWindowMs (0 = unlimited; header)
  joinRateWindowMs: 30_000,
  kickBlockMs: 600_000,   // a kicked player's room.join of that room is refused this long (header: room.kick)
  autoStartMs: 10_000,    // a public room's auto start counts this long (header 「공개방」)
  awayMs: ROOM_AWAY_MS,   // room.nudge: the target's page hidden at least this long (header 「Room nudge」)
  nudgeCooldownMs: NUDGE_COOLDOWN_MS, // room.nudge: per Doctor, at most once this often
});

/** Display names for AI teammates (shared/botNames.js: the client shows them in its language). */
export { BOT_NAMES };

const OK = Object.freeze({ ok: true });
/** @param {string} code @param {string} [detail] */
const fail = (code, detail) => (detail ? { error: code, detail } : { error: code });
/** What a draining generation refuses (server/local-generation.js): everything that would bring a player into a room. */
const DRAIN_REFUSED = new Set(['room.create', 'room.join', 'room.spectate', 'room.queue', 'room.queueAccept', 'room.queueVote']);
const noopLog = { info() {}, warn() {}, error() {}, debug() {} };

/**
 * @typedef {{ seat: number, playerId: string, name: string, isBot: boolean, ready: boolean,
 *             connected: boolean, left: boolean, awayAt?: number, loadout?: Record<string, { skill: number, module: string|null }> | null,
 *             ops?: Readonly<Record<string, { potential: number, cultivate: number }>> | null,
 *             notOwned?: readonly string[] | null, diy?: Readonly<Record<string, DiyLoadout>> | null,
 *             skins?: Readonly<Record<string, string>> | null, card?: string | null, botSeq?: number }} Seat
 *   `card`: a human seat's 名片干员 (room.card); `botSeq`: an AI seat's number (Room.botSeq)
 * @typedef {{ playerId: string, name: string, connected: boolean, awayAt?: number, reservedSeq?: number,
 *             isBot?: undefined, left?: undefined }} Spectator
 *   a spectator seat (Room.spectators); `isBot` / `left` are never set: the code reads them on seats and spectators alike
 * @typedef {{ charId: string, skillIndex: number, uniEquipId: string|null }} DiyLoadout
 * @typedef {import('./net.js').Session} Session
 * @typedef {{ live: boolean, ended: boolean, disposed: boolean, match: Match | null, lastPublic: string | null,
 *   sharedResult: string | null, results: Map<string, string> }} MatchCtx
 *   a running match's wiring (startMatch): `lastPublic` / `results` / `sharedResult` = the frames kept for the replay
 * @typedef {{ t: string, [key: string]: unknown }} MatchMsg a frame a match sends
 * @typedef {import('./match/Match.js').Match} Match a running match (opts.MatchClass: the real one or a test stand-in)
 * @typedef {ReturnType<typeof defaultGetData>} GameData the game data of a season (server/data.js getData)
 * @typedef {{ error?: unknown, detail?: unknown, then?: unknown, [key: string]: unknown } | null | undefined} MatchReply
 *   what a match's handle / setLoadout / setDiy returned, read defensively (a stand-in may break the contract)
 */

/**
 * Deep-frozen copy of a checked loadout (shared by the session, the seat and the match's PlayerState).
 * @param {Record<string, { skill: number, module?: string | null }> | null | undefined} loadout
 */
function freezeLoadout(loadout) {
  /** @type {Record<string, { skill: number, module: string | null }>} */
  const out = {};
  for (const [id, e] of Object.entries(loadout || {})) out[id] = Object.freeze({ skill: e.skill, module: e.module ?? null });
  return Object.freeze(out);
}

/**
 * Deep-frozen copy of checked operator settings (0.2.2 潜能 / 练度; shared by the session, the seat and the match).
 * @param {Record<string, { potential: number, cultivate: number }> | null | undefined} ops
 */
function freezeOps(ops) {
  /** @type {Record<string, { potential: number, cultivate: number }>} */
  const out = {};
  for (const [id, e] of Object.entries(ops || {})) out[id] = Object.freeze({ potential: e.potential, cultivate: e.cultivate });
  return Object.freeze(out);
}

/** The charIds a player may set a potential / 练度 for, per data object (shared/protocol.js cultivationCharIds). */
const OPS_IDS = new WeakMap();
/** @param {GameData | null | undefined} data */
function opsCharIds(data) {
  if (!data || typeof data !== 'object') return new Set();
  let ids = OPS_IDS.get(data);
  if (!ids) { ids = cultivationCharIds(data.chess, data.backups); OPS_IDS.set(data, ids); }
  return ids;
}

/** data/cards.json (shared/cardOperators.js) as charId → the seasons whose seat cards may show it (room.card's whitelist). */
const CARD_SEASONS = new WeakMap();
/** @param {GameData | null | undefined} data @returns {Map<string, string[]>} */
function cardSeasons(data) {
  const file = data && typeof data === 'object' ? data.cards : null;
  if (!file || typeof file !== 'object') return new Map();
  let m = CARD_SEASONS.get(file);
  if (m) return m;
  m = new Map();
  for (const o of Array.isArray(file.operators) ? file.operators : []) {
    if (o && typeof o.charId === 'string' && Array.isArray(o.seasons)) m.set(o.charId, o.seasons);
  }
  CARD_SEASONS.set(file, m);
  return m;
}

/** data/cards.json's default card pool per season (shared/cardOperators.js cardPool). @type {WeakMap<object, Map<string, { charId: string }[]>>} */
const CARD_POOLS = new WeakMap();
/**
 * The 名片干员 a human seat takes into a match (header 「名片干员」): its card, else the default card of the room's season
 * for the player (the waiting room's card); null without cards.json or a pool.
 * @param {{ cards?: unknown } | null | undefined} data the default season's data (cards.json is one file) @param {string} season
 * @param {{ playerId: string, card?: string | null }} seat
 * @returns {string | null}
 */
function matchCard(data, season, seat) {
  if (typeof seat.card === 'string' && seat.card) return seat.card;
  const file = data?.cards && typeof data.cards === 'object' ? /** @type {{ operators?: unknown }} */ (data.cards) : null;
  if (!file || !Array.isArray(file.operators)) return null;
  let pools = CARD_POOLS.get(file);
  if (!pools) CARD_POOLS.set(file, (pools = new Map()));
  let pool = pools.get(season);
  if (!pool) {
    /** @type {{ charId: string, pool?: unknown }[]} */
    const ops = file.operators.filter((/** @type {unknown} */ o) => !!o && typeof (/** @type {{ charId?: unknown }} */ (o)).charId === 'string');
    pools.set(season, (pool = cardPool(ops, season)));
  }
  return defaultCard(pool, seat.playerId)?.charId ?? null;
}

/**
 * Deep-frozen copy of checked 自选 picks (shared by the session, the seat and the match's PlayerState).
 * @param {Record<string, { charId: string, skillIndex: number, uniEquipId?: string | null }> | null | undefined} picks
 */
function freezeDiy(picks) {
  /** @type {Record<string, DiyLoadout>} */
  const out = {};
  for (const [id, p] of Object.entries(picks || {})) out[id] = Object.freeze({ charId: p.charId, skillIndex: p.skillIndex, uniEquipId: p.uniEquipId ?? null });
  return Object.freeze(out);
}

/**
 * Frozen copy of a skin selection (header 「Operator skins」) keeping the charIds `hasOperator` accepts, or null when
 * the map is malformed (the caller answers BAD_MSG and keeps what it stored).
 * @param {unknown} skins @param {(charId: string) => boolean} hasOperator
 * @returns {Readonly<Record<string, string>> | null}
 */
function freezeSkins(skins, hasOperator) {
  const res = checkSkinSelection(skins, hasOperator);
  return res.ok ? Object.freeze({ ...res.skins }) : null;
}

/**
 * Do two skin selections hold the same pairs (a resend of the same map is not broadcast again)?
 * @param {Readonly<Record<string, string>> | null | undefined} a @param {Readonly<Record<string, string>> | null | undefined} b
 */
function sameSkins(a, b) {
  const ka = a ? Object.keys(a) : [], kb = b ? Object.keys(b) : [];
  return ka.length === kb.length && ka.every((k) => /** @type {Readonly<Record<string, string>>} */ (a)[k] === /** @type {Readonly<Record<string, string>>} */ (b)[k]);
}

/**
 * Where a session keeps its loadout / ops / notOwned / diy of a season (header): the default season's in the session's
 * own fields (they predate seasons), another's in session.seasonal[season].
 * @param {Session} session @param {string} season
 */
function settingsOf(session, season) {
  if (season === DEFAULT_SEASON) return session;
  session.seasonal ??= {};
  return (session.seasonal[season] ??= { loadout: null, ops: null, notOwned: null, diy: null });
}

/** One room: 4 seat slots (8 in the 8-player mode), host, difficulty, optional running match. */
export class Room {
  /**
   * @param {string} code @param {'solo'|'coop'} mode @param {string} difficulty @param {number} now
   * @param {number} [size] a co-op room's seat count (ROOM_SIZES; header), 4 otherwise
   */
  constructor(code, mode, difficulty, now, size = MAX_SEATS) {
    this.code = code;
    this.mode = mode;
    /** seat count: 4, or 8 for an 8-player co-op room */
    this.size = mode === 'coop' ? seatsOf(size) : MAX_SEATS;
    this.difficulty = difficulty;
    /**
     * 「AI 队友最后选择」 (room.setAiPicksLast, GitHub #338; co-op only, off by default): the match's strategy and 机变 drafts
     * put every human seat before every AI seat (Match opts.aiPicksLast). Kept across the room's matches.
     */
    this.aiPicksLast = false;
    /** 규칙 모드 (shared/ruleset.js): { preset, options }, the default preset until room.create / room.setRuleset picks one */
    this.ruleset = resolveRuleset(null);
    /** the 卫戍协议 season (shared/seasons.js) whose data the room's matches run on; set by room.create */
    this.season = DEFAULT_SEASON;
    /** @type {number | null} 规程等级 (header): a solo room of a season with `soloGrades` plays this grade's mode, else null */
    this.grade = null;
    /** @type {number | null} 临界 (header): the step of a room of the ascension preset, else null */
    this.ascension = null;
    /** @type {number | null} 临界 (header): the host's unlocked steps (1..n) as the host's page sent them, else null */
    this.ascensionOpen = null;
    /** 공개방 (header): on the room list and a matchmaking candidate; `publicSince` = made public / back from a match */
    this.public = false;
    this.publicSince = 0;
    /** 공개방 auto start (header): room.setAutoStart; `autoStartAt` = when the running count starts the match */
    this.autoStart = false;
    /** @type {number | null} */
    this.autoStartAt = null;
    /** @type {NodeJS.Timeout | null} */
    this.autoTimer = null;
    /** @type {Map<string, number>} kicked playerId → until when its room.join is refused (header: room.kick) */
    this.kicks = new Map();
    /** @type {Map<string, number>} member playerId → when its page hid (room.presence, header 「Room nudge」) */
    this.away = new Map();
    /** @type {Map<string, number>} nudged playerId → until when the host's next room.nudge of it is refused */
    this.nudges = new Map();
    /** @type {{ hostId: string, since: number, ids: Set<string> } | null} the votes to move the away host (header
     * 「Away host」): against this host, for the absence that began at `since` */
    this.hostVote = null;
    /** the last AI seat's number: `botSeq` orders the AI seats, the last added gives way first (header 「공개방」) */
    this.botSeq = 0;
    /** @type {string | null} */
    this.hostId = null;
    /** @type {(Seat | null)[]} */
    this.seats = new Array(this.size).fill(null);
    /** @type {Spectator[]} spectator seats, ≤ spectatorSeats (header) */
    this.spectators = [];
    /** how many spectator seats the room has (room.setSpectatorSeats, header) */
    this.spectatorSeats = MIN_SPECTATORS;
    /** the last seat reservation's number: `reservedSeq` orders them (header) */
    this.reserveSeq = 0;
    /** @type {Match | null} running Match instance */
    this.match = null;
    /** @type {MatchCtx | null} */
    this.matchCtx = null;
    this.matchCount = 0;
    /** @type {any} summary passed to onEnd by the last match — any: free-form JSON (StubMatch), read by the local modules by their own fields */
    this.lastSummary = null;
    /**
     * Frames of the last match's end, replayed on resync to humans who have not moved on yet.
     * @type {{ publicFrame: string | null, frames: Map<string, string>, pending: Set<string> } | null}
     */
    this.replay = null;
    /** @type {string | null} per-network limit key of the creator (net.js clientAddress) */
    this.ownerKey = null;
    /** @type {string | null} per-network limit key of whoever started the running match */
    this.matchKey = null;
    this.createdAt = now;
    this.disposed = false;
  }

  /** @param {string} playerId @returns {Seat | null} */
  seatOf(playerId) {
    for (const s of this.seats) if (s && s.playerId === playerId) return s;
    return null;
  }

  /** @param {string} playerId @returns {Spectator | null} */
  spectatorOf(playerId) { return this.spectators.find((s) => s.playerId === playerId) || null; }

  /** The spectators with a seat reservation, first asked first (header). */
  reservedSpectators() { return this.spectators.filter((s) => s.reservedSeq).sort((a, b) => /** @type {number} */ (a.reservedSeq) - /** @type {number} */ (b.reservedSeq)); }

  /** Lowest free seat index, or -1. */
  freeSeat() { return this.seats.indexOf(null); }

  /**
   * What a refused room.join of a co-op room carries (`room` of the error frame, header 「Spectator seats」): the seats
   * taken / the seat count, the running match's round (0 in LOBBY), the spectator seats taken / offered — so the
   * invited page can offer a spectator seat instead (ui/inviteSpectate.js).
   */
  joinRefusalInfo() {
    return {
      players: this.seats.filter((s) => s && !s.left).length,
      seats: this.seats.length,
      round: this.match ? (this.match.round ?? 0) : 0,
      spectators: this.spectators.length,
      spectatorSeats: this.spectatorSeats,
    };
  }

  /** Humans that have not departed, in seat order. @returns {Seat[]} */
  activeHumans() { return /** @type {Seat[]} */ (this.seats.filter((s) => s && !s.isBot && !s.left)); }

  /** The Doctors who decide room.voteHostAway (header 「Away host」): the connected seated humans other than the host. @returns {Seat[]} */
  hostVoters() { return this.activeHumans().filter((s) => s.connected && s.playerId !== this.hostId); }

  /**
   * The votes that count now (header 「Away host」): cast against the present host for its present absence, by Doctors
   * who still decide. @returns {string[]} playerIds
   */
  hostVotes() {
    const v = this.hostVote;
    if (!v || this.match || v.hostId !== this.hostId || this.away.get(v.hostId) !== v.since) return [];
    if (!this.seatOf(v.hostId)?.connected) return [];
    return this.hostVoters().map((s) => s.playerId).filter((id) => v.ids.has(id));
  }

  /**
   * An 8-seat room that may not start yet: fewer than LARGE_MIN_PLAYERS Doctors, or an AI seat (header; local debug
   * mode: AI seats count toward the five — server/local-patch.js largeBots). room.start, and the new match of a vote.
   */
  seatsOpen() {
    if (this.size <= MAX_SEATS) return false;
    const humans = this.activeHumans().length;
    const bots = this.seats.filter((s) => s && s.isBot).length;
    return localPatch.largeBots() ? humans + bots < LARGE_MIN_PLAYERS : humans < LARGE_MIN_PLAYERS || bots > 0;
  }

  /** `room.state` frame (DESIGN §8.1) plus `inMatch`. */
  toState() {
    const reserved = this.reservedSpectators();
    const hostVotes = this.hostVotes();
    return {
      t: 'room.state',
      code: this.code,
      hostId: this.hostId,
      mode: this.mode,
      size: this.size,
      difficulty: this.difficulty,
      ruleset: this.ruleset,
      aiPicksLast: this.aiPicksLast,
      ...(this.console ? { console: true } : {}), // local patch: 콘솔 모드 of a solo room (room.setConsole, local-patch.js)
      // the season, only when it is not the default (shared/seasons.js): the page loads that season's data
      ...(this.season !== DEFAULT_SEASON ? { season: this.season } : {}),
      // 规程等级 (header), only in a graded room
      ...(this.grade !== null ? { grade: this.grade } : {}),
      // 临界 (header), only in a 临界 room
      ...(this.ascension !== null ? { ascension: this.ascension } : {}),
      ...(this.ascension !== null && this.ascensionOpen !== null ? { ascensionOpen: this.ascensionOpen } : {}),
      // 공개방 (header): the list, its auto start and the running count (server time)
      public: this.public,
      autoStart: this.autoStart,
      ...(this.autoStartAt != null ? { autoStartAt: this.autoStartAt } : {}),
      // an open vote to move the away host (header 「Away host」): who voted, and how many decide
      ...(hostVotes.length ? { hostVote: { ids: hostVotes, of: this.hostVoters().length } } : {}),
      inMatch: !!this.match,
      // the room's match number (DESIGN §14): a briefing reroll replaces the match while inMatch stays true
      matchNo: this.matchCount,
      maxBots: localPatch.maxBotsSetting(), // local patch
      ...(this.size > MAX_SEATS && localPatch.largeBots() ? { largeBots: true } : {}), // AI seats in an 8-player room (local debug)
      seats: this.seats.map((s) => (s
        ? { seat: s.seat, playerId: s.playerId, name: s.name, isBot: s.isBot, ready: s.ready, connected: s.connected && !s.left,
          // 名片干员 (room.card): only a human seat with a card carries the key
          ...(!s.isBot && s.card ? { card: s.card } : {}),
          // operator skins (room.skins, PUBLIC like m.public players[].skins): only a human seat with a non-empty map
          ...(!s.isBot && s.skins && Object.keys(s.skins).length ? { skins: s.skins } : {}),
          // 대기실 호출 (header 「Room nudge」): since when the page has been hidden, and the host's nudge cooldown
          ...(!s.isBot && this.away.has(s.playerId) ? { awaySince: this.away.get(s.playerId) } : {}),
          ...(!s.isBot && this.nudges.has(s.playerId) ? { nudgeUntil: this.nudges.get(s.playerId) } : {}) }
        : null)),
      spectatorSeats: this.spectatorSeats,
      spectators: this.spectators.map((s) => ({ playerId: s.playerId, name: s.name, connected: s.connected,
        ...(s.reservedSeq ? { reserved: reserved.indexOf(s) + 1 } : {}) })),
    };
  }
}

/** Room registry + lobby message handlers. Pass an instance as the `handler` of net.js Network. */
export class Lobby {
  /**
   * @param {{
   *   registry: import('./net.js').SessionRegistry,
   *   log?: { info: Function, warn: Function, error: Function, debug?: Function },
   *   MatchClass?: new (opts: import('./match/Match.js').MatchOpts) => Match,
   *   getData?: (opts?: { season?: string }) => object,
   *   now?: () => number,
   *   seedFn?: () => number,
   *   options?: Partial<LobbyOptions>,
   * }} opts
   */
  constructor({ registry, log = noopLog, MatchClass = DefaultMatch, getData = defaultGetData, now = Date.now, seedFn, options = {} }) {
    this.registry = registry;
    this.log = log;
    this.MatchClass = MatchClass;
    this.getData = getData;
    this.now = now;
    this.seedFn = seedFn || (() => randomInt(2 ** 32));
    this.opts = { ...LOBBY_DEFAULTS, ...options };
    /** the seasons a room may name (shared/seasons.js): the public ones and SP_SEASONS, or options.seasons */
    this.seasons = new Set(Array.isArray(this.opts.seasons) ? this.opts.seasons : offeredSeasons(process.env.SP_SEASONS));
    /** the hidden season switches this server runs (header 「临界」): SP_FEATURES, or options.features */
    this.features = new Set(offeredFeatures(Array.isArray(this.opts.features) ? this.opts.features.join(',') : process.env.SP_FEATURES));
    /** @type {Map<string, Room>} */
    this.rooms = new Map();
    /** @type {Map<string, NodeJS.Timeout>} lobby grace timers by playerId */
    this.graceTimers = new Map();
    /** @type {Map<string, NodeJS.Timeout>} deferred (coalesced) resyncs by playerId */
    this.resyncTimers = new Map();
    /** per-network limit warnings: at most one log line per 10 s (the rest are counted) */
    this.limitLog = { at: -Infinity, suppressed: 0 };
    /** 랜덤 매칭 (header) */
    this.queue = new Matchmaker(this, { Room, options: this.opts });
    /** @type {Map<string, number[]>} room.join times per client network (header: per-network limits) */
    this.joinLog = new Map();
    /** @type {string | null} lobby.rooms pacing (header 「공개방」): the last list sent (JSON), when, and the pending send */
    this.roomsSent = null;
    this.roomsAt = -Infinity;
    /** @type {NodeJS.Timeout | null} */
    this.roomsTimer = null;
    this.roomsDue = 0;
    /** @type {WeakSet<Session>} the watchers that take lobby.rooms compressed (lobby.watchRooms `z`, header 「공개방」) */
    this.roomsZ = new WeakSet();
    /** set by shutdown: nothing goes out after it */
    this.closed = false;
  }

  /** @param {string} code @returns {Room | null} */
  getRoom(code) { return this.rooms.get(String(code).toUpperCase()) || null; }

  /** Counters for /healthz. */
  stats() {
    let matches = 0;
    let humans = 0;
    let bots = 0;
    let spectators = 0;
    for (const r of this.rooms.values()) {
      if (r.match) matches++;
      for (const s of r.seats) if (s && !s.left) (s.isBot ? bots++ : humans++);
      spectators += r.spectators.length;
    }
    return { rooms: this.rooms.size, matches, humans, bots, spectators };
  }

  // ---------------------------------------------------------------------------------------------------
  // net.js handler interface
  // ---------------------------------------------------------------------------------------------------

  /**
   * After `welcome`: resend room state / match state for resumed (or repeated) hellos.
   * @param {import('./net.js').Session} session
   * @param {{ resumed: boolean, repeat: boolean }} info
   */
  onHello(session, { resumed, repeat }) {
    if (!this.roomOf(session)?.match) this.sendQueueCounts(session); // the lobby's matchmaking counts (matchmaking.js header)
    if (!resumed && !repeat) return;
    this.queue.onResume(session);
    if (session.watchRooms) this.sendRooms(session); // the 연합 매칭 screen's list (header 「공개방」)
    const room = this.roomOf(session);
    if (!room) {
      if (resumed && session.notice) this.log.info(`[lobby] ${session.name} (${session.playerId}) back, room gone: ${session.notice}`);
      if (session.notice) {
        const info = session.noticeInfo?.for === session.notice ? { ...session.noticeInfo, for: undefined } : null;
        sendSession(session, { t: 'room.closed', reason: session.notice, ...info });
        session.notice = null;
        session.noticeInfo = null;
      }
      if (session.pendingResult) {
        for (const frame of session.pendingResult) if (frame) sendRaw(session.ws, frame);
        session.pendingResult = null;
      }
      return;
    }
    session.notice = null;
    // A result kept for a seat that dropped during its match (onMatchEnd) must survive this resume too: the room may be
    // emptied and disposed meanwhile, and its replay dies with it (disposeRoom clears room.replay). Hold the frames and
    // send them after this resume's state, in the order a player who stayed connected gets them (room.state, m.public
    // RESULT, m.result) — unless the room still replays them itself (runResync), so they never come twice.
    const kept = session.pendingResult;
    session.pendingResult = null;
    // a player seat, or a spectator seat (header): both carry `connected` / `name`
    const seat = /** @type {Seat | Spectator} */ (room.seatOf(session.playerId) || room.spectatorOf(session.playerId));
    this.clearGrace(session.playerId);
    // Only a visible change (reconnect, rename, new host) is broadcast; a plain resync (repeated hello on a
    // live socket) answers the requester alone, so hello spam cannot amplify into room-wide traffic.
    let changed = !seat.connected;
    if (changed) this.seatLog(room, session, Number.isFinite(seat.awayAt) ? `back after ${Math.round((this.now() - /** @type {number} */ (seat.awayAt)) / 1000)} s` : 'back');
    else if (resumed && !repeat) this.seatLog(room, session, 'back on a new socket (the old one had not closed)');
    seat.connected = true;
    if (!room.match && seat.name !== session.name) { seat.name = session.name; changed = true; }
    if (!room.hostId) { this.migrateHost(room); changed = true; }
    if (changed) this.broadcastState(room);
    else this.sendState(room, session);
    // the room no longer replays this player's result (disposed, or its replay dropped): the kept frames are the only copy
    if (kept && !room.match && !this.replayFor(room, session.playerId)) for (const frame of kept) if (frame) sendRaw(session.ws, frame);
    this.resync(session, !resumed);
  }

  /**
   * Validated client message from an identified session.
   * @param {import('./net.js').Session} session
   * @param {any} msg any: checked by shared/protocol.js validateC2S for its `t`; each handler takes its own fields
   * @returns {{ ok: true } | { error: string, detail?: string }}
   */
  onMessage(session, msg) {
    const local = localPatch.onMessage(this, session, msg); if (local) return local; // local patch
    if (this.generation?.draining && DRAIN_REFUSED.has(msg.t)) return fail(ERR.NEW_VERSION); // server/local-generation.js
    switch (msg.t) {
      case 'room.create': return this.create(session, msg);
      case 'room.join': return this.join(session, msg);
      case 'room.leave': return this.leave(session);
      case 'room.ready': return this.ready(session, msg);
      case 'room.setDifficulty': return this.setDifficulty(session, msg);
      case 'room.setRuleset': return this.setRuleset(session, msg);
      case 'room.setAiPicksLast': return this.setAiPicksLast(session, msg);
      case 'room.setSize': return this.setSize(session, msg);
      case 'room.addBot': return this.addBot(session);
      case 'room.removeBot': return this.removeBot(session, msg);
      case 'room.kick': return this.kick(session, msg);
      case 'room.start': return this.start(session);
      case 'room.loadout': return this.loadout(session, msg);
      case 'room.ownership': return this.ownership(session, msg);
      case 'room.diy': return this.diy(session, msg);
      case 'room.card': return this.card(session, msg);
      case 'room.skins': return this.skins(session, msg);
      case 'room.spectate': return this.spectate(session, msg);
      case 'room.removeSpectator': return this.removeSpectator(session, msg);
      case 'room.moveToSpectator': return this.moveToSpectator(session, msg);
      case 'room.reserveSeat': return this.reserveSeat(session, msg);
      case 'room.presence': return this.presence(session, msg);
      case 'room.nudge': return this.nudge(session, msg);
      case 'room.voteHostAway': return this.voteHostAway(session, msg);
      case 'room.setSpectatorSeats': return this.setSpectatorSeats(session, msg);
      case 'room.setPublic': return this.setPublic(session, msg);
      case 'room.setAutoStart': return this.setAutoStart(session, msg);
      case 'lobby.watchRooms': return this.watchRooms(session, msg);
      case 'room.queue': return this.queue.queue(session, msg);
      case 'room.unqueue': return this.queue.unqueue(session);
      case 'room.queueAccept': return this.queue.accept(session, msg);
      case 'room.queueVote': return this.queue.vote(session);
      default:
        if (typeof msg.t === 'string' && msg.t.startsWith('g.')) return this.routeGame(session, msg);
        return fail(ERR.BAD_MSG, `unhandled type ${String(msg.t).slice(0, 32)}`);
    }
  }

  /** The session's socket closed. @param {import('./net.js').Session} session */
  onDisconnect(session) {
    this.clearResync(session.playerId); // the next resume resyncs immediately
    this.queue.onDisconnect(session);
    const room = this.roomOf(session);
    // a solo run may be resumed within singleReconnectTime (24 h); everything else keeps the registry's window
    session.resumeWindowMs = room && room.match && room.mode === 'solo' ? this.soloResumeWindowMs() : null;
    if (!room) return;
    const player = room.seatOf(session.playerId);
    const seat = /** @type {Seat | Spectator} */ (player || room.spectatorOf(session.playerId));
    seat.connected = false;
    seat.awayAt = this.now(); // the room's `awayMin` (server/local-rooms.js): how long ago it lost its last connection
    this.seatLog(room, session, player ? 'dropped' : 'dropped (spectator)');
    // a spectator's seat is kept like a player's (nothing to tell the match: it plays no field)
    if (room.match) { if (player) this.callMatch(room, 'onDisconnect', session.playerId); } else this.startGrace(room, seat);
    // a deciding Doctor dropped: the others' votes may be all of them now (header 「Away host」)
    if (!this.settleHostVote(room)) this.broadcastState(room);
  }

  /** The session's reconnect window elapsed (already removed from the registry). @param {Session} session */
  onExpire(session) {
    session.notice = null;
    session.pendingResult = null;
    this.clearResync(session.playerId);
    this.queue.onExpire(session);
    const code = session.roomCode;
    session.roomCode = null;
    const room = code ? this.rooms.get(code) : null;
    if (!room) return;
    if (room.seatOf(session.playerId) || room.spectatorOf(session.playerId)) this.seatLog(room, session, 'reconnect window expired, removed');
    this.removeMember(room, session.playerId);
  }

  /**
   * Dispose every room (notifying members with room.closed) — used on server shutdown.
   * @param {string} [reason]
   */
  shutdown(reason = 'shutdown') {
    this.closed = true; // no lobby.rooms / lobby.queueCounts after this (noteRooms)
    this.queue.shutdown();
    if (this.roomsTimer) { clearTimeout(this.roomsTimer); this.roomsTimer = null; }
    for (const room of [...this.rooms.values()]) this.disposeRoom(room, reason);
    for (const t of this.graceTimers.values()) clearTimeout(t);
    this.graceTimers.clear();
    for (const t of this.resyncTimers.values()) clearTimeout(t);
    this.resyncTimers.clear();
  }

  // ---------------------------------------------------------------------------------------------------
  // room.* handlers
  // ---------------------------------------------------------------------------------------------------

  /**
   * @param {Session} session
   * @param {{ mode: 'solo' | 'coop', difficulty: string, ruleset?: string, custom?: unknown, size?: number, season?: string,
   *   grade?: number, public?: boolean, ascension?: number, ascensionOpen?: number }} msg
   */
  create(session, { mode, difficulty, ruleset, custom, size, season = DEFAULT_SEASON, grade, public: listed = false, ascension, ascensionOpen }) {
    if (size === LARGE_SEATS && mode !== 'coop') return fail(ERR.BAD_MSG, 'only a co-op room has 8 seats');
    if (listed && mode !== 'coop') return fail(ERR.BAD_MSG, 'only a co-op room is public'); // 공개방 (header)
    if (!this.seasons.has(season)) return fail(ERR.BAD_MSG, 'season not offered');
    const rules = this.seasonRuleset(resolveRuleset({ preset: ruleset, custom }), season);
    // 临界 (header): a step, 终极模拟, no 规程等级
    const asc = rules.preset === ASCENSION_PRESET;
    if ((ascension !== undefined || ascensionOpen !== undefined) && !asc) return fail(ERR.BAD_MSG, 'only an ascension room has a step');
    const graded = mode === 'solo' && seasonFeature(season, 'soloGrades') && !asc;
    if (grade !== undefined && !graded) return fail(ERR.BAD_MSG, 'only a graded solo room has a grade');
    const roomGrade = graded ? (grade ?? firstGrade(difficulty)) : null;
    if (roomGrade !== null) difficulty = gradeDifficulty(roomGrade);
    if (asc) difficulty = ASCENSION_DIFFICULTY;
    const cur = this.roomOf(session);
    if (cur && cur.match) return fail(ERR.ROOM_STARTED, 'leave your running match first');
    if (this.rooms.size >= this.opts.maxRooms) return fail(ERR.INTERNAL, 'too many rooms');
    const key = session.limitKey || null;
    if (key && this.opts.maxRoomsPerAddr > 0) {
      // The room being left disappears with this create when the creator is its only human (a spectator is none).
      const leaving = cur && cur.ownerKey === key && cur.activeHumans().length === 1 && !cur.spectatorOf(session.playerId) ? 1 : 0;
      if (this.countRooms((r) => r.ownerKey === key) - leaving >= this.opts.maxRoomsPerAddr) {
        this.limitWarn(`room limit (${this.opts.maxRoomsPerAddr}) reached for ${session.addr}`);
        return fail(ERR.RATE, 'too many rooms from your network');
      }
    }
    const code = this.genCode();
    if (!code) return fail(ERR.INTERNAL, 'no room code available');
    if (cur) this.removeMember(cur, session.playerId);
    const room = new Room(code, mode, difficulty, this.now(), size);
    room.ruleset = rules;
    room.season = season;
    room.grade = roomGrade;
    room.ascension = asc ? (ascension ?? FIRST_ASCENSION) : null;
    room.ascensionOpen = asc ? (ascensionOpen ?? null) : null;
    room.public = listed === true;
    room.publicSince = room.public ? this.now() : 0;
    room.ownerKey = key;
    room.seats[0] = this.humanSeat(0, session, season);
    room.hostId = session.playerId;
    this.rooms.set(code, room);
    session.roomCode = code;
    session.notice = null;
    session.pendingResult = null;
    this.log.info(`[lobby] ${code} created (${mode}${room.size > MAX_SEATS ? room.size : ''}/${difficulty}${roomGrade !== null ? `#${roomGrade}` : ''}/${room.ruleset.preset}${room.ascension !== null ? ` A${room.ascension}` : ''}${room.public ? ', public' : ''}) by ${session.name}`);
    localPatch.roomEntry(this, room, session, 'created');
    this.queue.onSeated(session); // like join: out of the 랜덤 매칭 queue before the new room's state walks it
    this.broadcastState(room);
    return OK;
  }

  /**
   * room.join — also the 공개방 list's 「참가」 and an accepted matchmaking offer (`viaQueue`: server/matchmaking.js
   * answerOffer, outside the per-network join limit).
   * @param {Session} session @param {{ code: unknown }} msg @param {{ viaQueue?: boolean }} [how]
   */
  join(session, { code }, { viaQueue = false } = {}) {
    if (!viaQueue && this.joinRefused(session)) return fail(ERR.RATE, 'too many room.join from your network');
    const norm = String(code).trim().toUpperCase();
    const room = norm.length === ROOM_CODE_LEN ? this.rooms.get(norm) : undefined;
    if (!room) return fail(ERR.ROOM_NOT_FOUND);
    const cur = this.roomOf(session);
    // idempotent for members; a spectator of this room goes on below: it may take a free player seat (header)
    if (cur === room && !room.spectatorOf(session.playerId)) { this.sendState(room, session); return OK; }
    if (cur && cur.match) return fail(ERR.ROOM_STARTED, 'leave your running match first');
    if (this.kickedFrom(room, session.playerId)) return fail(ERR.KICKED); // header: room.kick
    // a co-op room that has no player seat for this one says how full it is: the page may offer a spectator seat
    /** @param {string} code @param {string} [detail] */
    const refused = (code, detail) => (room.mode === 'solo' ? fail(code, detail) : { ...fail(code, detail), room: room.joinRefusalInfo() });
    if (room.match) return refused(ERR.ROOM_STARTED);
    if (room.mode === 'solo') return fail(ERR.ROOM_FULL, 'solo room');
    let idx = room.freeSeat();
    // a public room's AI seats give way to a Doctor, the last added first (header 「공개방」)
    const yielded = idx < 0 && room.public ? this.lastBot(room) : null;
    if (yielded) idx = yielded.seat;
    if (idx < 0) return refused(ERR.ROOM_FULL);
    if (cur) this.removeMember(cur, session.playerId);
    if (yielded) this.log.info(`[lobby] ${room.code} ${yielded.name} gives way to ${session.name}`);
    room.seats[idx] = this.humanSeat(idx, session, room.season);
    session.roomCode = room.code;
    session.notice = null;
    session.pendingResult = null;
    if (!room.hostId) room.hostId = session.playerId;
    localPatch.roomEntry(this, room, session, viaQueue ? 'matched' : 'joined');
    this.queue.onSeated(session); // out of the 랜덤 매칭 queue before the room's state walks it again
    this.broadcastState(room);
    localPatch.onJoin(this, room, session); // local patch
    return OK;
  }

  /** @param {Session} session */
  leave(session) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.match) this.seatLog(room, session, 'left the match');
    this.removeMember(room, session.playerId);
    return OK;
  }

  /**
   * room.spectate: one of a co-op room's spectator seats, in its lobby or during its match (header). In a
   * running match the match registers the spectator and resends what it may see (Match.addSpectator).
   * @param {Session} session @param {{ code: string }} msg
   */
  spectate(session, { code }) {
    const norm = String(code).trim().toUpperCase();
    const room = norm.length === ROOM_CODE_LEN ? this.rooms.get(norm) : undefined;
    if (!room) return fail(ERR.ROOM_NOT_FOUND);
    const cur = this.roomOf(session);
    if (cur === room) {
      if (!room.spectatorOf(session.playerId)) return this.seatToSpectator(room, session);
      this.sendState(room, session);
      return OK;
    }
    if (cur && cur.match) return fail(ERR.ROOM_STARTED, 'leave your running match first');
    if (room.mode === 'solo') return fail(ERR.ROOM_FULL, 'solo room');
    if (room.spectators.length >= room.spectatorSeats) return fail(ERR.ROOM_FULL, 'no free spectator seat');
    if (cur) this.removeMember(cur, session.playerId);
    room.spectators.push({ playerId: session.playerId, name: session.name, connected: session.connected });
    session.roomCode = room.code;
    session.notice = null;
    session.pendingResult = null;
    localPatch.roomEntry(this, room, session, 'spectating');
    this.queue.onSeated(session); // like join: a spectator seat is a seat, out of the 랜덤 매칭 queue first
    this.broadcastState(room);
    localPatch.onJoin(this, room, session); // local patch
    if (room.match) this.callMatch(room, 'addSpectator', session.playerId);
    return OK;
  }

  /**
   * room.spectate of one's own room by a player (header): in LOBBY the player seat is freed and a spectator seat taken,
   * the room's other way round from a spectator's room.join. Not removeMember: the session stays in the room and keeps
   * its replay (a result screen still owed).
   * @param {Room} room @param {Session} session
   */
  seatToSpectator(room, session) {
    const seat = room.seatOf(session.playerId);
    if (!seat || seat.isBot || seat.left) return fail(ERR.ALREADY, 'not a player of this room');
    if (room.match) return fail(ERR.ROOM_STARTED, 'a player of a running match stays seated');
    if (room.mode === 'solo') return fail(ERR.ROOM_FULL, 'solo room');
    if (room.spectators.length >= room.spectatorSeats) return fail(ERR.ROOM_FULL, 'no free spectator seat');
    // a spectator keeps no room alive: the last Doctor stays seated (the room would close under it)
    if (room.activeHumans().length <= 1) return fail(ERR.BAD_TARGET, 'the last Doctor of the room');
    this.seatToSpectatorSeat(room, seat, session.connected);
    if (room.hostId === session.playerId) this.migrateHost(room);
    this.seatLog(room, session, 'moved to a spectator seat');
    this.fillReservedSeats(room); // a spectator with a reservation takes the freed seat
    if (!this.settleHostVote(room)) this.broadcastState(room); // one Doctor fewer decides (header 「Away host」)
    return OK;
  }

  /**
   * room.moveToSpectator (host, before the match; header 「Spectator seats」): another Doctor's seat is freed and a
   * spectator seat taken for it, as its own room.spectate would. The confirmed player as room.kick.
   * @param {Session} session @param {{ seat: number, playerId: string }} msg
   */
  moveToSpectator(session, { seat, playerId }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    const target = room.seats[seat];
    if (!target || target.left) return fail(ERR.BAD_TARGET, 'seat holds no player');
    if (target.playerId !== playerId) return fail(ERR.BAD_TARGET, 'seat changed hands');
    if (target.isBot) return fail(ERR.BAD_TARGET, 'seat holds an AI (room.removeBot)');
    if (target.playerId === session.playerId) return fail(ERR.BAD_TARGET, 'the host moves itself with room.spectate');
    if (room.mode === 'solo') return fail(ERR.ROOM_FULL, 'solo room');
    if (room.spectators.length >= room.spectatorSeats) return fail(ERR.ROOM_FULL, 'no free spectator seat');
    const moved = this.registry.byId(playerId);
    const here = !!moved && moved.roomCode === room.code;
    this.seatToSpectatorSeat(room, target, here ? /** @type {Session} */ (moved).connected : target.connected);
    const host = room.seatOf(session.playerId);
    if (here) this.sendToPlayer(room, playerId, { t: 'room.nudged', reason: 'spectated', by: host?.name ?? session.name ?? '' });
    this.log.info(`[lobby] ${room.code} ${target.name} (${playerId}) moved to a spectator seat by the host`);
    this.fillReservedSeats(room); // a spectator with a reservation takes the freed seat
    this.broadcastState(room);
    return OK;
  }

  /**
   * Free a human's player seat and give it a spectator seat (room.spectate of one's own room, room.moveToSpectator).
   * @param {Room} room @param {Seat} seat @param {boolean} connected
   */
  seatToSpectatorSeat(room, seat, connected) {
    room.seats[seat.seat] = null;
    room.spectators.push({ playerId: seat.playerId, name: seat.name, connected, ...(Number.isFinite(seat.awayAt) ? { awayAt: seat.awayAt } : {}) });
  }

  /**
   * room.removeSpectator (host, any time): the spectator gets room.closed {kicked} and its seat is freed.
   * @param {Session} session @param {{ playerId: string }} msg
   */
  removeSpectator(session, { playerId }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (!room.spectatorOf(playerId)) return fail(ERR.BAD_TARGET, 'not a spectator of this room');
    const target = this.registry.byId(playerId);
    const wasHere = !!target && target.roomCode === room.code;
    const replay = this.replayFor(room, playerId);
    this.removeMember(room, playerId);
    if (wasHere) {
      // like room.kick: now, or on the next resume (with the result replay, as after the grace timeout)
      if (/** @type {Session} */ (target).connected) sendSession(target, { t: 'room.closed', reason: 'kicked' });
      else { /** @type {Session} */ (target).notice = 'kicked'; /** @type {Session} */ (target).pendingResult = replay; }
    }
    return OK;
  }

  /** room.setSpectatorSeats (host, before the match): how many spectator seats the room has (header). @param {Session} session @param {{ seats: number }} msg */
  setSpectatorSeats(session, { seats }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    if (room.mode === 'solo') return fail(ERR.BAD_TARGET, 'solo rooms have no spectator seats');
    if (seats < room.spectators.length) return fail(ERR.ROOM_FULL, `${room.spectators.length} spectators seated`);
    this.dropReplay(room, session.playerId);
    if (room.spectatorSeats !== seats) {
      room.spectatorSeats = seats;
      this.broadcastState(room);
    }
    return OK;
  }

  /** room.reserveSeat: a spectator asks for the next free player seat, or takes that back (header). @param {Session} session @param {{ on: boolean }} msg */
  reserveSeat(session, { on }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    const s = room.spectatorOf(session.playerId);
    if (!s) return fail(ERR.ALREADY, 'seated as a player');
    if (on === !!s.reservedSeq) return OK;
    if (on) {
      s.reservedSeq = ++room.reserveSeq;
      this.fillReservedSeats(room);
    } else delete s.reservedSeq;
    this.broadcastState(room);
    return OK;
  }

  /**
   * Seat the connected spectators with a reservation on the free seats, first asked first (header). The caller
   * broadcasts the state (startMatch does). Not removeMember + room.join: that would drop the replay of the result screen.
   * @param {Room} room
   */
  fillReservedSeats(room) {
    if (room.match || room.disposed) return;
    for (const s of room.reservedSpectators()) {
      const idx = room.freeSeat();
      if (idx < 0) return;
      const session = this.registry.byId(s.playerId);
      if (!s.connected || !session || session.roomCode !== room.code) continue;
      room.spectators.splice(room.spectators.indexOf(s), 1);
      room.seats[idx] = this.humanSeat(idx, session, room.season);
      this.seatLog(room, session, 'took a reserved seat');
      localPatch.roomEntry(this, room, session, 'reserved');
      // its page is hidden (header 「Room nudge」): 「자리에 앉았습니다」, outside the host's cooldown
      if (room.away.has(s.playerId)) this.sendToPlayer(room, s.playerId, { t: 'room.nudged', reason: 'seated' });
    }
  }

  /**
   * room.presence (header 「Room nudge」): the member's page hid or showed. Kept per member; a seated member's change
   * reaches the room only while it waits (the room screen's 「자리 비움」).
   * @param {Session} session @param {{ hidden: boolean }} msg
   */
  presence(session, { hidden }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    const id = session.playerId;
    if (hidden === room.away.has(id)) return OK;
    if (hidden) room.away.set(id, this.now());
    else room.away.delete(id);
    if (!room.match && room.seatOf(id)) this.broadcastState(room);
    return OK;
  }

  /**
   * room.nudge (header 「Room nudge」): the host calls back a Doctor whose page has been hidden `awayMs`.
   * @param {Session} session @param {{ seat: number, playerId: string }} msg
   */
  nudge(session, { seat, playerId }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    const target = room.seats[seat];
    if (!target || target.left) return fail(ERR.BAD_TARGET, 'seat holds no player');
    if (target.playerId !== playerId) return fail(ERR.BAD_TARGET, 'seat changed hands');
    if (target.isBot) return fail(ERR.BAD_TARGET, 'seat holds an AI');
    if (target.playerId === session.playerId) return fail(ERR.BAD_TARGET, 'cannot nudge yourself');
    if (!target.connected) return fail(ERR.BAD_TARGET, 'offline');
    const now = this.now();
    const since = room.away.get(playerId);
    if (since == null || now - since < this.opts.awayMs) return fail(ERR.BAD_TARGET, 'not away');
    if ((room.nudges.get(playerId) ?? 0) > now) return fail(ERR.RATE, 'nudged a moment ago');
    room.nudges.set(playerId, now + this.opts.nudgeCooldownMs);
    const host = room.seatOf(session.playerId);
    this.sendToPlayer(room, playerId, { t: 'room.nudged', by: host?.name ?? session.name ?? '' });
    this.broadcastState(room);
    this.log.info(`[lobby] ${room.code} ${target.name} nudged by the host`);
    return OK;
  }

  /**
   * room.voteHostAway (header 「Away host」): a seated Doctor votes to move the host, whose page has been hidden
   * `awayMs`, to a spectator seat. playerId = the host the Doctor saw.
   * @param {Session} session @param {{ playerId: string }} msg
   */
  voteHostAway(session, { playerId }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.spectatorOf(session.playerId)) return fail(ERR.SPECTATOR);
    if (room.match) return fail(ERR.ROOM_STARTED);
    if (room.hostId === session.playerId) return fail(ERR.BAD_TARGET, 'the host moves itself with room.spectate');
    if (room.hostId !== playerId) return fail(ERR.BAD_TARGET, 'the host changed');
    if (!room.seatOf(playerId)?.connected) return fail(ERR.BAD_TARGET, 'offline');
    const since = room.away.get(playerId);
    if (since == null || this.now() - since < this.opts.awayMs) return fail(ERR.BAD_TARGET, 'not away');
    if (room.spectators.length >= room.spectatorSeats) return fail(ERR.ROOM_FULL, 'no free spectator seat');
    this.dropReplay(room, session.playerId);
    if (!room.hostVote || room.hostVote.hostId !== playerId || room.hostVote.since !== since) room.hostVote = { hostId: playerId, since, ids: new Set() };
    room.hostVote.ids.add(session.playerId);
    if (!this.settleHostVote(room)) this.broadcastState(room);
    return OK;
  }

  /**
   * Move the away host to a spectator seat once every deciding Doctor has voted (header 「Away host」): after a vote,
   * and when a deciding Doctor leaves, drops or moves to a spectator seat. Broadcasts the state when it moved.
   * @param {Room} room @returns {boolean} whether the host was moved
   */
  settleHostVote(room) {
    if (room.disposed) return false;
    const votes = room.hostVotes();
    if (!votes.length || votes.length < room.hostVoters().length) return false;
    if (room.spectators.length >= room.spectatorSeats) return false;
    const host = /** @type {Seat} */ (room.seatOf(/** @type {string} */ (room.hostId)));
    room.hostVote = null;
    this.seatToSpectatorSeat(room, host, host.connected);
    this.migrateHost(room);
    this.sendToPlayer(room, host.playerId, { t: 'room.nudged', reason: 'voted' });
    this.log.info(`[lobby] ${room.code} ${host.name} (${host.playerId}) moved to a spectator seat by the room's vote (${votes.length}) while away`);
    this.fillReservedSeats(room); // a spectator with a reservation takes the freed seat
    this.broadcastState(room);
    return true;
  }

  /** @param {Session} session @param {{ ready: boolean }} msg */
  ready(session, { ready }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.spectatorOf(session.playerId)) return fail(ERR.SPECTATOR);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    const seat = /** @type {Seat} */ (room.seatOf(session.playerId));
    if (seat.ready !== ready) {
      seat.ready = ready;
      this.broadcastState(room);
    }
    return OK;
  }

  /** @param {Session} session @param {{ difficulty: string, grade?: number, ascension?: number, ascensionOpen?: number }} msg */
  setDifficulty(session, { difficulty, grade, ascension, ascensionOpen }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    if (grade !== undefined && room.grade === null) return fail(ERR.BAD_MSG, 'only a graded solo room has a grade');
    if ((ascension !== undefined || ascensionOpen !== undefined) && room.ascension === null) return fail(ERR.BAD_MSG, 'only an ascension room has a step');
    // the host's unlocked steps (header 「临界」): what the guests' 选择模拟协议 shows, no setting — nobody's ready changes
    const openMoved = ascensionOpen !== undefined && ascensionOpen !== room.ascensionOpen;
    if (openMoved) room.ascensionOpen = ascensionOpen;
    // a graded room (header): the grade, or the first one of the difficulty; its difficulty follows
    const nextGrade = room.grade !== null ? (grade ?? firstGrade(difficulty)) : null;
    if (nextGrade !== null) difficulty = gradeDifficulty(nextGrade);
    // a 临界 room (header): the step asked, or its own; always 终极模拟
    const nextAsc = room.ascension !== null ? (ascension ?? room.ascension) : null;
    if (nextAsc !== null) difficulty = ASCENSION_DIFFICULTY;
    this.dropReplay(room, session.playerId);
    if (room.difficulty !== difficulty || room.grade !== nextGrade || room.ascension !== nextAsc) {
      room.difficulty = difficulty;
      room.grade = nextGrade;
      room.ascension = nextAsc;
      this.cancelAutoStart(room); // a setting changed: the count starts again (header 「공개방」)
      for (const s of room.seats) if (s && !s.isBot && s.playerId !== room.hostId) s.ready = false;
      this.broadcastState(room);
    } else if (openMoved) this.broadcastState(room);
    return OK;
  }

  /**
   * lobby.queueCounts (server/matchmaking.js header) to every connected session outside a running match.
   * @param {object} [counts] Matchmaker.countsMsg(): `counts` / `counts8` (+ `seasons`)
   */
  broadcastQueueCounts(counts = this.queue.countsMsg()) {
    const frame = encode({ t: 'lobby.queueCounts', ...counts });
    for (const session of this.registry.all()) {
      if (!session.connected || this.roomOf(session)?.match) continue;
      sendRaw(session.ws, frame);
    }
  }

  /** lobby.queueCounts to one session (hello, back from a match). @param {Session | null | undefined} session */
  sendQueueCounts(session) {
    if (session && session.connected) sendSession(session, { t: 'lobby.queueCounts', ...this.queue.countsMsg() });
  }

  /** 규칙 모드 (header): host-only, before the match. @param {Session} session @param {{ preset?: string, custom?: unknown }} msg */
  setRuleset(session, { preset, custom }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    const next = this.seasonRuleset(resolveRuleset({ preset, custom }), room.season);
    const changed = !sameRuleset(room.ruleset, next);
    this.dropReplay(room, session.playerId);
    if (changed) {
      room.ruleset = next;
      this.fitAscension(room);
      this.cancelAutoStart(room);
      for (const s of room.seats) if (s && !s.isBot && s.playerId !== room.hostId) s.ready = false;
      this.broadcastState(room);
    }
    return OK;
  }

  /**
   * 「AI 队友最后选择」 (GitHub #338): host-only, before the match, co-op rooms only (a solo room has no AI seat).
   * @param {Session} session @param {{ on: boolean }} msg
   */
  setAiPicksLast(session, { on }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    if (room.mode === 'solo') return fail(ERR.BAD_TARGET, 'solo rooms have no AI teammates');
    this.dropReplay(room, session.playerId);
    if (room.aiPicksLast !== on) {
      room.aiPicksLast = on;
      this.cancelAutoStart(room);
      for (const s of room.seats) if (s && !s.isBot && s.playerId !== room.hostId) s.ready = false;
      this.broadcastState(room);
    }
    return OK;
  }

  /** The room's size (header: room.setSize): host-only, before the match, co-op rooms only. @param {Session} session @param {{ size: number }} msg */
  setSize(session, { size }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    if (room.mode === 'solo') return fail(ERR.BAD_TARGET, 'a solo room has one seat');
    this.dropReplay(room, session.playerId);
    if (room.size === size) return OK;
    const taken = /** @type {Seat[]} */ (room.seats.filter(Boolean));
    // the 8-player mode has no AI teammates (local debug mode aside: server/local-patch.js largeBots)
    const keep = size > MAX_SEATS && !localPatch.largeBots() ? taken.filter((s) => !s.isBot) : taken;
    if (keep.length > size) return fail(ERR.ROOM_FULL, `${keep.length} seats taken`);
    this.cancelAutoStart(room); // after the refusal, which sends no room.state: the pages would keep showing a count that is gone
    // seat indexes stay unless a seat is beyond the new size: then everybody moves up, in seat order
    const fits = keep.every((s) => s.seat < size);
    room.size = size;
    room.seats = new Array(size).fill(null);
    keep.forEach((s, i) => { s.seat = fits ? s.seat : i; room.seats[s.seat] = s; });
    for (const s of keep) if (!s.isBot && s.playerId !== room.hostId) s.ready = false;
    this.log.info(`[lobby] ${room.code} size → ${size}${keep.length < taken.length ? ` (${taken.length - keep.length} AI seat(s) freed)` : ''}`);
    this.fillReservedSeats(room);
    this.broadcastState(room);
    return OK;
  }

  /** @param {Session} session */
  addBot(session) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    if (room.mode === 'solo') return fail(ERR.ROOM_FULL, 'solo rooms cannot have AI teammates');
    if (room.ascension !== null) return fail(ERR.ROOM_FULL, 'an ascension room has no AI teammates'); // 临界 (header)
    if (room.size > MAX_SEATS && !localPatch.largeBots()) return fail(ERR.ROOM_FULL, 'the 8-player mode has no AI teammates');
    const capped = localPatch.botCap(room, this, session); if (capped) return capped; // local patch: SP_MAX_BOTS(_TOTAL/_PER_ADDR)
    const idx = room.freeSeat();
    if (idx < 0) return fail(ERR.ROOM_FULL);
    const used = new Set(room.seats.filter((s) => s && s.isBot).map((s) => /** @type {Seat} */ (s).name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || `AI·${idx + 1}`;
    room.seats[idx] = { seat: idx, playerId: this.newBotId(room), name, isBot: true, ready: true, connected: true, left: false, botSeq: ++room.botSeq };
    this.broadcastState(room);
    return OK;
  }

  /** @param {Session} session @param {{ seat: number }} msg */
  removeBot(session, { seat }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    const target = room.seats[seat];
    if (!target || !target.isBot) return fail(ERR.BAD_TARGET, 'seat does not hold an AI');
    room.seats[seat] = null;
    this.fillReservedSeats(room);
    this.broadcastState(room);
    return OK;
  }

  /** Host removes another human before the match (header: room.kick). @param {Session} session @param {{ seat: number, playerId: string }} msg */
  kick(session, { seat, playerId }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    this.dropReplay(room, session.playerId);
    const target = room.seats[seat];
    if (!target || target.left) return fail(ERR.BAD_TARGET, 'seat holds no player');
    if (target.playerId !== playerId) return fail(ERR.BAD_TARGET, 'seat changed hands'); // the confirmed player left meanwhile
    if (target.isBot) return fail(ERR.BAD_TARGET, 'seat holds an AI (room.removeBot)');
    if (target.playerId === session.playerId) return fail(ERR.BAD_TARGET, 'cannot kick yourself');
    const kicked = this.registry.byId(target.playerId);
    const wasHere = !!kicked && kicked.roomCode === room.code;
    const replay = this.replayFor(room, target.playerId);
    room.kicks.set(target.playerId, this.now() + this.opts.kickBlockMs); // its room.join is refused meanwhile (header)
    this.removeMember(room, target.playerId);
    if (wasHere) {
      if (/** @type {Session} */ (kicked).connected) sendSession(kicked, { t: 'room.closed', reason: 'kicked' });
      else { /** @type {Session} */ (kicked).notice = 'kicked'; /** @type {Session} */ (kicked).pendingResult = replay; }
    }
    this.log.info(`[lobby] ${room.code} ${target.name} removed by the host`);
    return OK;
  }

  /** @param {Session} session */
  start(session) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.match) return fail(ERR.ROOM_STARTED);
    const humans = room.activeHumans();
    for (const s of humans) {
      if (s.playerId !== room.hostId && (!s.connected || !s.ready)) return fail(ERR.NOT_READY);
    }
    const bots = room.seats.filter((s) => s && s.isBot);
    if (humans.length < 1 || (room.mode === 'solo' && (humans.length !== 1 || bots.length > 0))) {
      return fail(ERR.BAD_MSG, 'invalid seat configuration');
    }
    // the 8-player mode starts with LARGE_MIN_PLAYERS Doctors or more (header)
    if (room.seatsOpen()) return fail(ERR.SEATS_OPEN, `${humans.length}/${LARGE_MIN_PLAYERS}+ Doctors`);
    const key = session.limitKey || null;
    if (key && this.opts.maxMatchesPerAddr > 0 && this.countRooms((r) => !!r.match && r.matchKey === key) >= this.opts.maxMatchesPerAddr) {
      this.limitWarn(`match limit (${this.opts.maxMatchesPerAddr}) reached for ${session.addr}`);
      return fail(ERR.RATE, 'too many running matches from your network');
    }
    const late = this.restartNotice?.startRefusal(); // the deploy countdown's last minutes (local-restart.js)
    if (late) return late;
    return this.startMatch(room, key);
  }

  // ---------------------------------------------------------------------------------------------------
  // 공개방 (header)
  // ---------------------------------------------------------------------------------------------------

  /**
   * room.setPublic (host, any phase, co-op only): the room list and matchmaking take the room, or let it go.
   * @param {Session} session @param {{ on: boolean }} msg
   */
  setPublic(session, { on }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (room.mode !== 'coop') return fail(ERR.BAD_TARGET, 'a solo room is never public');
    if (room.public === on) return OK;
    room.public = on;
    if (on) room.publicSince = this.now();
    else { room.autoStart = false; this.cancelAutoStart(room); }
    this.log.info(`[lobby] ${room.code} ${on ? 'public' : 'private'}`);
    this.noteRooms(); // a room leaving the list too
    this.broadcastState(room);
    return OK;
  }

  /** room.setAutoStart (host, public co-op rooms): start by itself when full and ready (header). @param {Session} session @param {{ on: boolean }} msg */
  setAutoStart(session, { on }) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (room.hostId !== session.playerId) return fail(ERR.NOT_HOST);
    if (on && (room.mode !== 'coop' || !room.public)) return fail(ERR.BAD_TARGET, 'a public room only');
    if (room.autoStart === on) return OK;
    room.autoStart = on;
    if (!on) this.cancelAutoStart(room);
    this.broadcastState(room);
    return OK;
  }

  /**
   * lobby.watchRooms: the session's 연합 매칭 screen opens (the list goes out at once) or closes (header); `z`: its page
   * takes the list compressed.
   * @param {Session} session @param {{ on: boolean, z?: boolean }} msg
   */
  watchRooms(session, { on, z }) {
    session.watchRooms = on;
    if (on && z === true) this.roomsZ.add(session);
    else this.roomsZ.delete(session);
    if (on) this.sendRooms(session);
    return OK;
  }

  /** Was the player kicked from the room within `kickBlockMs` (header: room.kick)? @param {Room} room @param {string} playerId */
  kickedFrom(room, playerId) {
    const until = room.kicks.get(playerId);
    if (until == null) return false;
    if (until > this.now()) return true;
    room.kicks.delete(playerId);
    return false;
  }

  /** The AI seat that gives way to a Doctor in a public room: the last added (header). @param {Room} room @returns {Seat | null} */
  lastBot(room) {
    /** @type {Seat | null} */
    let pick = null;
    for (const s of room.seats) if (s && s.isBot && (!pick || (s.botSeq ?? 0) >= (pick.botSeq ?? 0))) pick = s;
    return pick;
  }

  /**
   * A public room as matchmaking's offer shows it (room.matchFound `room`, header): no playerId — the host's 「#번호」
   * only (shared/doctorNo.js); a Doctor's seat carries its 名片干员 (`card`) and the skin that operator wears (`skin`,
   * its seats[].skins entry — what the waiting room's seat card wears). @param {Room} room
   */
  roomCard(room) {
    const host = room.hostId ? room.seatOf(room.hostId) : null;
    const rs = rulesetWire(room.ruleset);
    return {
      code: room.code,
      host: { name: host?.name ?? '', no: host ? doctorNo(host.playerId) : '' },
      ruleset: { preset: rs.preset },
      ...(rs.custom ? { custom: rs.custom } : {}),
      // 临界 (header): the room's step
      ...(room.ascension !== null ? { ascension: room.ascension } : {}),
      size: room.size,
      seats: room.seats.map((s) => (!s ? { kind: 'empty' } : s.isBot ? { kind: 'bot' }
        : { kind: 'human', ...(s.playerId === room.hostId ? { host: true } : {}), ...(s.card ? { card: s.card } : {}),
          ...(s.card && s.skins?.[s.card] ? { skin: s.skins[s.card] } : {}) })),
    };
  }

  /** One row of lobby.rooms (header 「공개방」). @param {Room} room */
  roomRow(room) {
    const { code, host, ruleset, custom, ascension, size, seats } = this.roomCard(room);
    return {
      code, ...(room.season !== DEFAULT_SEASON ? { season: room.season } : {}), host, difficulty: room.difficulty, ruleset,
      ...(custom ? { custom } : {}), ...(ascension !== undefined ? { ascension } : {}), size, seats, state: room.match ? 'match' : 'lobby', ...(room.match ? { round: room.match.round ?? 0 } : {}),
      spectators: room.spectators.length, spectatorSeats: room.spectatorSeats, since: room.publicSince,
    };
  }

  /** The public rooms in LOBBY per offered season: lobby.queueCounts `rooms` (server/matchmaking.js 「공개방」). */
  publicRoomCounts() {
    /** @type {Record<string, number>} */
    const out = Object.fromEntries([...this.seasons].map((id) => [id, 0]));
    for (const r of this.rooms.values()) if (r.public && r.mode === 'coop' && !r.match && r.season in out) out[r.season]++;
    return out;
  }

  /**
   * A public room changed: lobby.rooms to the watchers when the list did, at most once per `countsMinGapMs` (header);
   * lobby.queueCounts follows its `rooms`. @param {number} [delay] the earliest send from now
   */
  noteRooms(delay = 0) {
    if (this.closed) return;
    if (!delay) this.queue.noteCounts();
    const now = this.now();
    const due = Math.max(now + delay, this.roomsAt + this.queue.opts.countsMinGapMs);
    if (this.roomsTimer && this.roomsDue <= due) return;
    if (this.roomsTimer) clearTimeout(this.roomsTimer);
    this.roomsDue = due;
    this.roomsTimer = setTimeout(() => { this.roomsTimer = null; this.sendRooms(); }, Math.max(0, due - now));
    this.roomsTimer.unref?.();
  }

  /**
   * lobby.rooms (header 「공개방」): to one watcher (`only`: it subscribed or resumed), or to every watcher outside a
   * running match when the list changed. A room that kicked the watcher lately is left out of its copy.
   * @param {import('./net.js').Session | null} [only]
   */
  sendRooms(only = null) {
    const rooms = [...this.rooms.values()].filter((r) => r.public && r.mode === 'coop' && !r.disposed)
      .sort((a, b) => (a.match ? 1 : 0) - (b.match ? 1 : 0) || a.publicSince - b.publicSince);
    const rows = rooms.map((r) => this.roomRow(r));
    /** @type {Map<string, Buffer | null>} each text frame compressed once (header 「공개방」: `z`) */
    const packed = new Map();
    const frameFor = (/** @type {Session} */ session, /** @type {string | null} */ shared) => {
      const hidden = rooms.filter((r) => r.kicks.size && this.kickedFrom(r, session.playerId));
      const text = hidden.length ? encode({ t: 'lobby.rooms', rooms: rows.filter((_, i) => !hidden.includes(rooms[i])) }) : shared;
      if (text == null || !this.roomsZ.has(session)) return text;
      if (!packed.has(text)) packed.set(text, deflateFrame(text));
      return packed.get(text) ?? null;
    };
    if (only) {
      if (only.connected) sendRaw(only.ws, frameFor(only, encode({ t: 'lobby.rooms', rooms: rows })));
      return;
    }
    const watchers = [...this.registry.all()].filter((x) => x.watchRooms && x.connected && !this.roomOf(x)?.match);
    if (!watchers.length) { this.roomsSent = null; return; } // nobody looks: the next watcher gets it on subscribing
    const json = JSON.stringify(rows);
    if (json !== this.roomsSent) {
      this.roomsSent = json;
      this.roomsAt = this.now();
      const shared = encode({ t: 'lobby.rooms', rooms: rows });
      for (const session of watchers) sendRaw(session.ws, frameFor(session, shared));
    }
    // a running match's round moves without a room.state: look again in a while
    if (rows.some((r) => r.state === 'match')) this.noteRooms(5000);
  }

  /** Every seat taken (AI seats too) and every other Doctor connected and ready: the auto start may count (header). @param {Room} room */
  autoStartReady(room) {
    if (!room.autoStart || !room.public || room.mode !== 'coop' || room.match || room.disposed) return false;
    if (room.freeSeat() >= 0 || room.seatsOpen()) return false;
    const host = room.hostId ? room.seatOf(room.hostId) : null;
    if (!host || !host.connected) return false;
    for (const s of room.activeHumans()) if (s.playerId !== room.hostId && (!s.connected || !s.ready)) return false;
    return !this.restartNotice?.startRefusal();
  }

  /** broadcastState: start the auto start's count when the room is ready for it, stop it when it is not (header). @param {Room} room */
  refreshAutoStart(room) {
    if (!this.autoStartReady(room)) { this.cancelAutoStart(room); return; }
    if (room.autoTimer) return;
    room.autoStartAt = this.now() + this.opts.autoStartMs;
    room.autoTimer = setTimeout(() => { room.autoTimer = null; room.autoStartAt = null; this.autoStartFire(room); }, this.opts.autoStartMs);
    room.autoTimer.unref?.();
  }

  /** @param {Room} room */
  cancelAutoStart(room) {
    if (room.autoTimer) clearTimeout(room.autoTimer);
    room.autoTimer = null;
    room.autoStartAt = null;
  }

  /** The auto start's count ran out: the match starts as room.start would (the host's network limit included). @param {Room} room */
  autoStartFire(room) {
    if (!this.autoStartReady(room)) { this.broadcastState(room); return; }
    const key = this.registry.byId(/** @type {string} */ (room.hostId))?.limitKey || null;
    if (key && this.opts.maxMatchesPerAddr > 0 && this.countRooms((r) => !!r.match && r.matchKey === key) >= this.opts.maxMatchesPerAddr) {
      this.limitWarn(`match limit (${this.opts.maxMatchesPerAddr}) reached for ${room.code}'s auto start`);
      room.autoStart = false; // no count every 10 s against the limit: the host turns it on again
      this.broadcastState(room);
      return;
    }
    this.log.info(`[lobby] ${room.code} auto start`);
    this.startMatch(room, key);
  }

  /** The per-network room.join limit (header): true when this join is one too many. @param {Session} session */
  joinRefused(session) {
    const key = session.limitKey || null;
    const max = this.opts.joinRateMax;
    if (!key || !(max > 0)) return false;
    const now = this.now();
    const since = now - this.opts.joinRateWindowMs;
    const times = (this.joinLog.get(key) ?? []).filter((t) => t > since);
    if (times.length >= max) {
      this.joinLog.set(key, times);
      this.limitWarn(`join limit (${max} / ${this.opts.joinRateWindowMs / 1000} s) reached for ${session.addr}`);
      return true;
    }
    times.push(now);
    this.joinLog.set(key, times);
    if (this.joinLog.size > 4096) for (const [k, v] of this.joinLog) if (!v.length || v[v.length - 1] <= since) this.joinLog.delete(k);
    return false;
  }

  /**
   * room.loadout (DESIGN §16): check the operator loadout — and its per-operator 潜能 / 练度 `ops` (0.2.2) — against the
   * game data, store both on the session and the seat, and — while a match runs — hand them to the match (accepted
   * during its briefing and strategy draft, see the header). Either part refused: nothing is stored.
   * @param {Session} session @param {{ entries: unknown, ops?: unknown, season?: string }} msg
   */
  loadout(session, { entries, ops, season = DEFAULT_SEASON }) {
    if (!this.seasons.has(season)) return fail(ERR.BAD_MSG, 'season not offered');
    const data = this.safeData(season);
    const res = checkLoadout(entries, (id) => lookup('chess', id, data));
    if (!res || res.error) return fail(res && isErrCode(res.error) ? res.error : ERR.BAD_MSG, res && res.detail);
    const ids = opsCharIds(data);
    const resOps = checkLoadoutOps(ops, (id) => ids.has(id));
    if (!resOps || resOps.error) return fail(resOps && isErrCode(resOps.error) ? resOps.error : ERR.BAD_MSG, resOps && resOps.detail);
    const loadout = freezeLoadout(res.loadout);
    const opsSet = freezeOps(resOps.ops);
    const kept = settingsOf(session, season);
    kept.loadout = loadout;
    kept.ops = opsSet;
    const room = this.roomOf(session);
    if (!room || room.season !== season) return OK;
    const seat = room.seatOf(session.playerId);
    if (seat) { seat.loadout = loadout; seat.ops = opsSet; }
    if (!room.match || !seat) return OK; // a spectator's loadout stays on its session, never reaching the match
    if (typeof room.match.setLoadout !== 'function') return fail(ERR.ROOM_STARTED, 'stored for the next match');
    /** @type {MatchReply} */
    let r;
    try {
      r = room.match.setLoadout(session.playerId, loadout, opsSet);
    } catch (e) {
      this.log.error(`[lobby] ${room.code} match.setLoadout threw`, e);
      return fail(ERR.INTERNAL);
    }
    if (r && typeof r === 'object' && r.error) {
      return fail(typeof r.error === 'string' && isErrCode(r.error) ? r.error : ERR.INTERNAL, typeof r.detail === 'string' ? r.detail : undefined);
    }
    return OK;
  }

  /**
   * room.ownership (0.2.0 补位): keep the droppable chess of the not-owned list, store it on the session and the seat
   * (see the header). A running match never takes it: it keeps the list its seat had at its start.
   * @param {Session} session @param {{ notOwned: unknown, season?: string }} msg
   */
  ownership(session, { notOwned, season = DEFAULT_SEASON }) {
    if (!this.seasons.has(season)) return fail(ERR.BAD_MSG, 'season not offered');
    const data = this.safeData(season);
    const res = checkNotOwned(notOwned, (id) => lookup('chess', id, data));
    if (!res || res.error) return fail(ERR.BAD_MSG, res && res.detail);
    const list = Object.freeze(res.notOwned.slice());
    settingsOf(session, season).notOwned = list;
    const room = this.roomOf(session);
    if (!room || room.season !== season) return OK;
    const seat = room.seatOf(session.playerId);
    if (seat) seat.notOwned = list;
    if (room.match && seat) return fail(ERR.ROOM_STARTED, 'stored for the next match');
    return OK;
  }

  /**
   * room.diy (0.2.0 自选编队): keep the legal picks (checkDiyPicks against the data and KITTED_CHARS), store them on the
   * session and the seat (see the header). A running match takes them only while its briefing or strategy draft runs
   * (match.setDiy, 맹약별 선발 프리셋 — maintainer decision 2026-10-09); otherwise it keeps the picks its seat had at its start
   * and these wait for the next match (ROOM_STARTED).
   * @param {Session} session @param {{ picks: unknown, season?: string }} msg
   */
  diy(session, { picks, season = DEFAULT_SEASON }) {
    if (!this.seasons.has(season)) return fail(ERR.BAD_MSG, 'season not offered');
    const res = checkDiyPicks(picks, { data: this.safeData(season), kitted: KITTED_CHARS.filter(isLocalDiyPick) }); // local patch: our picks only
    if (!res || !('ok' in res)) return fail(ERR.BAD_MSG, res && res.detail);
    const kept = freezeDiy(res.picks);
    settingsOf(session, season).diy = kept;
    const room = this.roomOf(session);
    if (!room || room.season !== season) return OK;
    const seat = room.seatOf(session.playerId);
    if (seat) seat.diy = kept;
    if (room.match && seat) {
      /** @type {MatchReply} */
      let r = null;
      try { r = typeof room.match.setDiy === 'function' ? room.match.setDiy(session.playerId, kept) : null; } catch (e) { this.log.error(`[lobby] ${room.code} match.setDiy threw`, e); }
      if (!r || r.error) return fail(ERR.ROOM_STARTED, 'stored for the next match');
    }
    return OK;
  }

  /**
   * 名片干员 (room.card, header): the operator on the player's seat card, '' for none — a data/cards.json operator of an
   * offered season (cardAllowed). Kept on the session and the seat; a change is broadcast to the room. Cosmetic:
   * accepted in any phase, never touches a match.
   * @param {Session} session @param {{ charId: string }} msg
   */
  card(session, { charId }) {
    const room = this.roomOf(session);
    if (charId && !this.cardAllowed(charId)) return fail(ERR.BAD_MSG, 'unknown operator');
    session.card = charId || null;
    const seat = room ? room.seatOf(session.playerId) : null;
    if (seat && !seat.isBot && seat.card !== session.card) {
      seat.card = session.card;
      // the seat's outfits follow its card (seatSkins): the new card's skin, of any season, shows on the seat card
      seat.skins = this.seatSkins(session, /** @type {Room} */ (room).season, seat.card);
      this.broadcastState(/** @type {Room} */ (room));
    }
    return OK;
  }

  /** May a seat card show `charId` (header 「名片干员」): a data/cards.json operator of a season the server offers. @param {unknown} charId */
  cardAllowed(charId) {
    const seasons = typeof charId === 'string' && charId ? cardSeasons(this.safeData(DEFAULT_SEASON)).get(charId) : null;
    return !!seasons && seasons.some((s) => this.seasons.has(s));
  }

  /**
   * room.skins (header 「Operator skins」): store the outfits this player chose on the session (the operators of any
   * offered season) and the seat (those of the room's season), and hand them to a running match. A waiting room is
   * shown a changed map (room.state seats[].skins).
   * @param {Session} session @param {{ skins: unknown }} msg
   */
  skins(session, { skins }) {
    const kept = freezeSkins(skins, (id) => [...this.seasons].some((s) => operatorCharIds(this.safeData(s)).has(id)) || this.cardAllowed(id));
    if (!kept) return fail(ERR.BAD_MSG, 'bad skin selection');
    session.skins = kept;
    const room = this.roomOf(session);
    const seat = room ? room.seatOf(session.playerId) : null;
    if (!room || !seat || seat.isBot) return OK; // a spectator's outfits stay on its session
    const mine = this.seatSkins(session, room.season, seat.card ?? null);
    const changed = !sameSkins(seat.skins, mine);
    seat.skins = mine;
    if (!room.match) {
      if (changed) this.broadcastState(room);
      return OK;
    }
    if (typeof room.match.setSkins !== 'function') return fail(ERR.ROOM_STARTED, 'stored for the next match');
    /** @type {MatchReply} */
    let r;
    try {
      // the session's whole map: the match keeps its season's operators and the card it started with (PlayerState.setSkins),
      // which a seat card changed since is no longer
      r = room.match.setSkins(session.playerId, kept);
    } catch (e) {
      this.log.error(`[lobby] ${room.code} match.setSkins threw`, e);
      return fail(ERR.INTERNAL);
    }
    if (r && typeof r === 'object' && r.error) {
      return fail(typeof r.error === 'string' && isErrCode(r.error) ? r.error : ERR.INTERNAL, typeof r.detail === 'string' ? r.detail : undefined);
    }
    return OK;
  }

  /**
   * The session's outfits for a seat in a room of `season`: its operators, and the seat card's operator `card` of any
   * season (header 「Operator skins」), or null.
   * @param {Session} session @param {string} [season] @param {string | null} [card] the seat's 名片干员
   */
  seatSkins(session, season = DEFAULT_SEASON, card = null) {
    if (!session.skins) return null;
    const ids = operatorCharIds(this.safeData(season));
    return freezeSkins(session.skins, (id) => ids.has(id) || id === card);
  }

  /** Extra fields of every `welcome` (net.js): the operators a 自选 slot may field (shared/diy.js `kitted`). */
  /**
   * The first pong of every socket (net.js connectInfo, before any hello): `seasons` = the 卫戍协议 seasons rooms may name
   * (shared/seasons.js), only when there are several — the title and the lobby then show the season picker; `features`
   * = the hidden season switches this server runs (header 「临界」), only when there are any.
   */
  connectInfo() {
    const info = { ...(this.seasons.size > 1 ? { seasons: [...this.seasons] } : {}), ...(this.features.size ? { features: [...this.features] } : {}) };
    return Object.keys(info).length ? info : null;
  }

  welcomeInfo() {
    // + a running restart countdown (local-restart.js, set by server/index.js)
    return { diyKitted: KITTED_CHARS.filter(isLocalDiyPick), ...this.restartNotice?.welcomeInfo(), ...this.generation?.welcomeInfo(), ...localPatch.welcomeInfo(this) }; // local patch: the picker offers our picks only; feedback
  }

  /** net.js, every hello: the browser id for `welcome.bid` (local patch: server/local-moderation.js). */
  /** @param {Session} session @param {Parameters<typeof localPatch.identify>[2]} info */
  identify(session, info) { return localPatch.identify(this, session, info); }

  /** net.js: browser and IP bans (server/local-moderation.js blocked / blockedSession / version). */
  /** @param {{ bid?: unknown, key?: string | null, name: string }} hello */
  blocked(hello) { return localPatch.moderationOf(this).blocked(hello); }
  /** @param {Session} session */
  blockedSession(session) { return localPatch.moderationOf(this).blockedSession(session); }
  blockVersion() { return localPatch.moderationOf(this).version; }

  // ---------------------------------------------------------------------------------------------------
  // Match wiring
  // ---------------------------------------------------------------------------------------------------

  /** @param {Room} room @param {string | null} [key] per-network limit key of the starter */
  startMatch(room, key = null) {
    this.cancelAutoStart(room);
    const host = room.seatOf(/** @type {string} */ (room.hostId));
    if (host) host.ready = true;
    const seats = /** @type {Seat[]} */ (room.seats.filter(Boolean)).map((s) => ({
      seat: s.seat, playerId: s.playerId, name: s.name, isBot: s.isBot, connected: s.connected,
      // DESIGN §16: the human's checked operator loadout and (0.2.2) per-operator 潜能 / 练度 (bots fight with the defaults)
      loadout: s.isBot ? null : s.loadout || null,
      ops: s.isBot ? null : s.ops || null,
      // 0.2.0 补位: the chess the human marked as not owned (bots own every operator)
      notOwned: s.isBot ? null : s.notOwned || null,
      // 0.2.0 自选编队: the human's checked DIY picks (bots field no 自选 piece [ASSUMED])
      diy: s.isBot ? null : s.diy || null,
      // operator skins (header): the outfits the human wears, by operator charId (bots: the default models)
      skins: s.isBot ? null : s.skins || null,
      // 名片干员 (header): the operator of the human's seat card, the default one when none is picked (bots: none)
      card: s.isBot ? null : matchCard(this.safeData(DEFAULT_SEASON), room.season, s),
    }));
    // lastPublic / results: the latest m.public broadcast and the m.result frames (encoded), kept for the replay.
    /** @type {MatchCtx} */
    const ctx = { live: true, ended: false, disposed: false, match: null, lastPublic: null, sharedResult: null, results: new Map() };
    let seed = 0;
    try { seed = this.seedFn() >>> 0; } catch { seed = randomInt(2 ** 32); }
    try {
      const match = new this.MatchClass({
        roomCode: room.code,
        mode: room.mode,
        // the room size: 8 = the 8-player mode (config.eightPlayer)
        size: room.size,
        difficulty: room.difficulty,
        modeId: modeIdFor(room.mode, room.difficulty, room.grade),
        // 규칙 모드 (shared/ruleset.js): fixed for the match
        ruleset: room.ruleset,
        // 临界 (header): the step of a 临界 room (m.public `ascension`)
        ...(room.ascension !== null ? { ascension: room.ascension } : {}),
        // 「AI 队友最后选择」 (GitHub #338): fixed for the match
        aiPicksLast: room.mode !== 'solo' && room.aiPicksLast === true,
        seats,
        // the spectator seats (header): watched like eliminated players, never players
        spectators: room.spectators.map((s) => s.playerId),
        seed,
        // the room's match number: with the seed it keeps battleIds unique across the room's matches (DESIGN §14)
        matchNo: room.matchCount + 1,
        data: this.safeData(room.season),
        // the 卫戍协议 season (shared/seasons.js): its data above, its rule switches
        season: room.season,
        // another season's data: a custom ruleset's borrowed battlefields / 特训敌人 types (server/match/borrow.js)
        seasonData: (/** @type {string} */ s) => this.safeData(s),
        log: this.log,
        now: this.now,
        send: (/** @type {string} */ playerId, /** @type {MatchMsg} */ msg) => (ctx.live ? this.matchSend(room, ctx, playerId, msg) : false),
        broadcast: (/** @type {MatchMsg} */ msg) => { if (ctx.live) this.matchBroadcast(room, ctx, msg); },
        onEnd: (/** @type {Record<string, unknown> | null | undefined} */ summary) => this.onMatchEnd(room, ctx, summary),
        // the balance log of the matches it covers (server/local-stats.js)
        ...(localPatch.logsRounds(room) ? { onRound: (/** @type {import('./match/roundLog.js').StartRecord | import('./match/roundLog.js').RoundRecord} */ rec) => localPatch.onMatchRound(this, room, rec) } : {}),
        factionOf: (/** @type {string} */ playerId) => localPatch.chatFactionOf(room, playerId), // local patch: the result screen's player colors
      });
      ctx.match = match;
      room.match = match;
      room.matchCtx = ctx;
      room.matchKey = key;
      room.replay = null;
      room.matchCount++;
      this.log.info(`[lobby] ${room.code} match #${room.matchCount} starting (${room.mode}${room.size > MAX_SEATS ? room.size : ''}/${room.difficulty}/${room.ruleset.preset}${room.ascension !== null ? ` A${room.ascension}` : ''}, ${seats.length} seats, seed ${seed})`);
      this.broadcastState(room);
      localPatch.onMatchCreate(room, match); // local patch: a console room's match is a console match (local-console.js)
      match.start();
    } catch (e) {
      this.log.error(`[lobby] ${room.code} match failed to start`, e);
      if (room.matchCtx === ctx) { room.match = null; room.matchCtx = null; room.matchKey = null; }
      this.disposeMatchCtx(ctx);
      this.broadcastState(room);
      return fail(ERR.INTERNAL, 'match failed to start');
    }
    return OK;
  }

  /**
   * onEnd callback: return the room to LOBBY and dispose the match on the next macrotask. The briefing's vote
   * (Match phases.js maybeEndInfo) ends a match before its first round with reason 'reroll', the in-match 重新开始 vote
   * (Match restart.js) any time after with reason 'restart' — a new match with a new seed starts at once, without
   * room.start's ready check (the vote was the agreement; back to the room only when the restart countdown refuses new
   * matches, or when an 8-seat room is left with fewer than LARGE_MIN_PLAYERS Doctors because someone left the match —
   * Room.seatsOpen, maintainer decision 2026-11-02). A restart vote with target 'room' returns to the waiting room
   * by choice (maintainer decision 2026-11-18). Neither was settled, so no lastSummary ([stats] line) and no replay (a restarted match is the page's
   * 中途退出 record, public/js/main.js). The chat factions are cleared either way (players pick
   * one after seeing the banned bonds, maintainer 2026-10-09).
   * @param {Room} room @param {MatchCtx} ctx @param {Record<string, unknown> | null | undefined} summary
   */
  onMatchEnd(room, ctx, summary) {
    if (ctx.ended || !ctx.live || room.matchCtx !== ctx || room.disposed) return;
    ctx.ended = true;
    const vote = summary?.reason === 'reroll' || summary?.reason === 'restart';
    const returnToRoom = vote && summary?.target === 'room';
    const key = room.matchKey;
    room.lastSummary = vote ? null : summary ?? null;
    room.match = null;
    room.matchCtx = null;
    room.matchKey = null;
    room.replay = vote ? null : this.buildReplay(room, ctx);
    setImmediate(() => this.disposeMatchCtx(ctx));
    this.log.info(`[lobby] ${room.code} match #${room.matchCount} ended${summary?.reason === 'restart' ? ` (restart vote, round ${summary.round})` : ''}`);
    localPatch.onMatchEnd(this, room, { round: ctx.match?.round, ...summary }); // local patch: chat factions last one match
    this.selectNextAscension(room, summary); // after the [stats] lines, which name the step played
    // back outside a match: the matchmaking counts they missed while playing (matchmaking.js header)
    if (!vote || returnToRoom) for (const s of room.activeHumans()) this.sendQueueCounts(this.registry.byId(s.playerId));
    this.generation?.onMatchEnd(room); // a draining server keeps this room for its settlement screen
    for (let i = 0; i < room.seats.length; i++) {
      const s = room.seats[i];
      if (!s || s.isBot) continue;
      if (s.left) { room.seats[i] = null; continue; }
      s.ready = false;
      if (!s.connected) this.startGrace(room, s);
    }
    for (const s of room.spectators) if (!s.connected) this.startGrace(room, s);
    // A seat that dropped during the match never got its m.result (sendSession drops frames of a disconnected session),
    // and the room's replay dies with the room: when no connected human is left it is disposed right below (reason
    // 'empty', no room.closed notice), so the returning client got nothing and sat on the paused board. Keep the frames
    // on the session itself; onHello hands them over whether the room still exists or not (← upstream PR #912).
    for (const s of room.seats) {
      if (!s || s.isBot || s.left || s.connected) continue;
      const session = this.registry.byId(s.playerId);
      const frames = session ? this.replayFor(room, s.playerId) : null;
      if (frames && frames.length) /** @type {Session} */ (session).pendingResult = frames;
    }
    const host = room.hostId ? room.seatOf(room.hostId) : null;
    if (!host || host.isBot || host.left) this.migrateHost(room);
    if (room.activeHumans().length === 0) {
      this.disposeRoom(room, 'empty');
      return;
    }
    // after the departed seats went, before the new match of a vote counts them (header)
    this.fillReservedSeats(room);
    // 공개방 (header): its waiting time on the list counts from its return; a vote's new match never waits
    if (!vote || returnToRoom || room.seatsOpen() || this.restartNotice?.startRefusal()) room.publicSince = this.now();
    if (returnToRoom) {
      this.broadcastState(room);
    } else if (vote && room.seatsOpen()) {
      this.log.info(`[lobby] ${room.code} back to the room: ${room.activeHumans().length}/${LARGE_MIN_PLAYERS}+ Doctors for an 8-seat match`);
      this.broadcastState(room);
    } else if (vote && !this.restartNotice?.startRefusal()) {
      // the old match goes now: the new one may reuse nothing of it (startMatch broadcasts the room.state)
      this.disposeMatchCtx(ctx);
      this.startMatch(room, key);
    } else this.broadcastState(room);
  }

  /** Match unicast; m.result frames are also kept for the replay. @param {Room} room @param {MatchCtx} ctx @param {string} playerId @param {MatchMsg} msg */
  matchSend(room, ctx, playerId, msg) {
    if (msg && msg.t === 'm.result') {
      const data = encode(msg);
      if (data != null) ctx.results.set(playerId, data);
    }
    return this.sendToPlayer(room, playerId, msg);
  }

  /** Match broadcast; the latest m.public and a broadcast m.result are also kept for the replay. @param {Room} room @param {MatchCtx} ctx @param {MatchMsg} msg */
  matchBroadcast(room, ctx, msg) {
    const data = this.broadcastRoom(room, msg);
    if (data == null) return;
    if (msg.t === 'm.public') ctx.lastPublic = data;
    else if (msg.t === 'm.result') ctx.sharedResult = data;
  }

  /**
   * Replay record for the humans still seated when a match ends (null when the match produced no m.result,
   * e.g. it was abandoned: those clients then see "simulation closed").
   * @param {Room} room @param {MatchCtx} ctx @returns {Room['replay']}
   */
  buildReplay(room, ctx) {
    /** @type {Map<string, string>} */
    const frames = new Map();
    for (const s of [...room.seats, ...room.spectators]) {
      if (!s || s.isBot || s.left) continue;
      const frame = ctx.results.get(s.playerId) || ctx.sharedResult;
      if (frame) frames.set(s.playerId, frame);
    }
    if (frames.size === 0) return null;
    return { publicFrame: ctx.lastPublic, frames, pending: new Set(frames.keys()) };
  }

  /** The replay frames still owed to a player (null when they moved on). @param {Room} room @param {string} playerId @returns {string[] | null} */
  replayFor(room, playerId) {
    const r = room.replay;
    if (!r || !r.pending.has(playerId)) return null;
    return /** @type {string[]} */ ([r.publicFrame, r.frames.get(playerId)].filter(Boolean));
  }

  /** The player moved on from the result screen (acted in the room, left): stop replaying it. @param {Room} room @param {string} playerId */
  dropReplay(room, playerId) {
    const r = room.replay;
    if (!r || !r.pending.delete(playerId)) return;
    r.frames.delete(playerId);
    if (r.pending.size === 0) room.replay = null;
  }

  /**
   * The heavy part of a resync — full match state (match.onReconnect) or, back in LOBBY, the result replay.
   * Immediate after a (re)connect; for repeated hellos on a live socket at most once per resyncMinGapMs
   * (requests inside the window coalesce into one deferred resync).
   * @param {import('./net.js').Session} session @param {boolean} coalesce
   */
  resync(session, coalesce) {
    const pid = session.playerId;
    if (coalesce) {
      if (this.resyncTimers.has(pid)) return; // the scheduled resync answers this request too
      const wait = (Number.isFinite(session.resyncAt) ? session.resyncAt : -Infinity) + this.opts.resyncMinGapMs - this.now();
      if (wait > 0) {
        const t = setTimeout(() => { this.resyncTimers.delete(pid); this.runResync(session); }, wait);
        t.unref?.();
        this.resyncTimers.set(pid, t);
        return;
      }
    } else {
      this.clearResync(pid);
    }
    this.runResync(session);
  }

  /** @param {import('./net.js').Session} session */
  runResync(session) {
    if (!session.connected || this.registry.byId(session.playerId) !== session) return;
    const room = this.roomOf(session);
    if (!room) return;
    session.resyncAt = this.now();
    localPatch.onJoin(this, room, session); // local patch
    if (room.match) {
      this.callMatch(room, room.spectatorOf(session.playerId) ? 'addSpectator' : 'onReconnect', session.playerId);
      return;
    }
    const frames = this.replayFor(room, session.playerId);
    if (frames) for (const frame of frames) sendRaw(session.ws, frame);
  }

  /** @param {string} playerId */
  clearResync(playerId) {
    const t = this.resyncTimers.get(playerId);
    if (t) { clearTimeout(t); this.resyncTimers.delete(playerId); }
  }

  /** Log a per-network limit refusal without letting a refusal loop flood the log. @param {string} text */
  limitWarn(text) {
    const now = this.now();
    if (now - this.limitLog.at < 10_000) { this.limitLog.suppressed++; return; }
    const more = this.limitLog.suppressed ? ` (+${this.limitLog.suppressed} similar refusals)` : '';
    this.limitLog.at = now;
    this.limitLog.suppressed = 0;
    this.log.warn(`[lobby] ${text}${more}`);
  }

  /** One seat-log line (header 「Seat log」). @param {Room} room @param {import('./net.js').Session} session @param {string} event */
  seatLog(room, session, event) {
    const m = room.match;
    const at = m ? ` (R${m.round ?? 0} ${m.phase ?? '?'})` : '';
    this.log.info(`[lobby] ${room.code} ${session.name} (${session.playerId}) ${event}${at}`);
  }

  /** Number of rooms matching a predicate. @param {(room: Room) => boolean} pred */
  countRooms(pred) {
    let n = 0;
    for (const r of this.rooms.values()) if (pred(r)) n++;
    return n;
  }

  /** Route a 'g.*' intent to the running match. @param {Session} session @param {MatchMsg} msg */
  routeGame(session, msg) {
    const room = this.roomOf(session);
    if (!room) return fail(ERR.NOT_IN_ROOM);
    if (!room.match) return fail(ERR.WRONG_PHASE, 'no running match');
    if (msg.t === 'g.leave') {
      this.seatLog(room, session, 'left the match');
      this.removeMember(room, session.playerId);
      return OK;
    }
    // a spectator only watches (header): nothing else of it ever reaches the match
    if (msg.t !== 'g.watch' && room.spectatorOf(session.playerId)) return fail(ERR.SPECTATOR);
    /** @type {MatchReply} */
    let res;
    try {
      res = room.match.handle(session.playerId, msg);
    } catch (e) {
      this.log.error(`[lobby] ${room.code} match.handle(${msg.t}) threw`, e);
      return fail(ERR.INTERNAL);
    }
    if (res && typeof res.then === 'function') {
      // Contract violation (handle must be synchronous): never let the rejection go unhandled.
      this.log.error(`[lobby] ${room.code} match.handle(${msg.t}) returned a Promise; it must be synchronous`);
      Promise.resolve(res).catch((e) => this.log.error(`[lobby] ${room.code} match.handle(${msg.t}) rejected`, e));
      return OK;
    }
    if (res && typeof res === 'object' && res.error) {
      return fail(typeof res.error === 'string' && isErrCode(res.error) ? res.error : ERR.INTERNAL, typeof res.detail === 'string' ? res.detail : undefined);
    }
    return OK;
  }

  /** Call an optional match hook without letting it throw. onLeave falls back to onDisconnect. @param {Room} room @param {string} method @param {...unknown} args */
  callMatch(room, method, ...args) {
    const m = room.match;
    if (!m) return undefined;
    const hooks = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (m)); // a hook a stand-in may lack
    let fn = hooks[method];
    if (typeof fn !== 'function' && method === 'onLeave') fn = hooks.onDisconnect;
    if (typeof fn !== 'function') return undefined;
    try {
      return fn.apply(m, args);
    } catch (e) {
      this.log.error(`[lobby] ${room.code} match.${method} threw`, e);
      return undefined;
    }
  }

  /** @param {MatchCtx} ctx */
  disposeMatchCtx(ctx) {
    if (ctx.disposed) return;
    ctx.disposed = true;
    ctx.live = false;
    try { ctx.match?.dispose?.(); } catch (e) { this.log.error('[lobby] match.dispose threw', e); }
  }

  /**
   * A room's custom ruleset with only what its season's data can use (shared/seasonBorrow.js fitCustomToSeason:
   * settings made in another season name that season's bonds, leaders, stages and types); other presets as they are.
   * The match ignores what this drops, so it plays the same — the room's state, its summary and its diff count show
   * what the match plays. A preset the season lacks on this server reads as classic (header 「临界」, shared/ruleset.js
   * seasonPreset). @param {ReturnType<typeof resolveRuleset>} rs @param {string} season
   */
  seasonRuleset(rs, season) {
    const preset = seasonPreset(rs.preset, season, this.features);
    if (preset !== rs.preset) return resolveRuleset(preset);
    if (rs.preset !== 'custom') return rs;
    const foreign = borrowSeasons(season).map((s) => /** @type {[string, GameData]} */ ([s, this.safeData(s)]));
    const { rules, dropped } = fitCustomToSeason(rs.custom, this.safeData(season), foreign, { season });
    return dropped ? resolveRuleset({ preset: 'custom', custom: rules }) : rs;
  }

  /**
   * A room whose ruleset just changed (room.setRuleset) takes the 临界 fields that go with it (header 「临界」): turned
   * 临界 — the first step, 终极模拟, no 规程等级, its AI seats freed; turned back — no step (a solo room of a graded
   * season takes the first grade of its difficulty). @param {Room} room
   */
  fitAscension(room) {
    const asc = room.ruleset.preset === ASCENSION_PRESET;
    if (asc === (room.ascension !== null)) return;
    room.ascensionOpen = null; // the host's page sends it with the step (room.setDifficulty)
    if (!asc) {
      room.ascension = null;
      if (room.mode === 'solo' && seasonFeature(room.season, 'soloGrades')) room.grade = firstGrade(room.difficulty);
      return;
    }
    room.ascension = FIRST_ASCENSION;
    room.difficulty = ASCENSION_DIFFICULTY;
    room.grade = null;
    const bots = room.seats.filter((s) => s && s.isBot).length;
    if (bots) {
      room.seats = room.seats.map((s) => (s && s.isBot ? null : s));
      this.log.info(`[lobby] ${room.code} → ascension (${bots} AI seat(s) freed)`);
      this.fillReservedSeats(room);
    }
  }

  /**
   * A 临界 room whose won match unlocked the host's next step stands on that step (header 「临界」), and so does what the
   * host has unlocked; a step cleared before leaves the room where it is, and so does a room whose host's unlocks are not
   * known. A console match keeps no record on the page, so it unlocks nothing.
   * @param {Room} room @param {Record<string, unknown> | null | undefined} summary Match onEnd's
   */
  selectNextAscension(room, summary) {
    if (room.ascension === null || room.ascensionOpen === null || summary?.victory !== true || summary.console) return;
    const next = ascensionUnlock(room.ascension, room.ascensionOpen);
    if (next !== null) room.ascension = room.ascensionOpen = next;
  }

  /**
   * The game data (of a season other than the default: that season's, shared/seasons.js), never throwing.
   * @returns {GameData}
   */
  safeData(season = DEFAULT_SEASON) {
    try { return season === DEFAULT_SEASON ? this.getData() : this.getData({ season }); } catch (e) { this.log.error('[lobby] getData failed', e); return Object.freeze({}); }
  }

  /** How long a dropped solo run stays resumable (ms): the option, else the data's singleReconnectTime (24 h; match/configCheck.js). */
  soloResumeWindowMs() {
    const o = this.opts.soloReconnectWindowMs;
    if (typeof o === 'number' && Number.isFinite(o) && o > 0) return o;
    return this.safeData().config.constants.singleReconnectTime * 1000;
  }

  // ---------------------------------------------------------------------------------------------------
  // Membership helpers
  // ---------------------------------------------------------------------------------------------------

  /** The session's current room (self-heals stale `roomCode`). @param {Session} session @returns {Room | null} */
  roomOf(session) {
    if (!session.roomCode) return null;
    const room = this.rooms.get(session.roomCode);
    const seat = room ? room.seatOf(session.playerId) : null;
    if (room && !seat && room.spectatorOf(session.playerId)) return room; // a spectator seat
    if (!room || !seat || seat.left || seat.isBot) { session.roomCode = null; return null; }
    return room;
  }

  /** A playerId for a new AI seat of the room. @param {Room} room */
  newBotId(room) {
    let playerId;
    do playerId = 'ai_' + randomBytes(4).toString('hex'); while (room.seatOf(playerId));
    return playerId;
  }

  /**
   * A human's seat with the session's settings of the room's season (header).
   * @param {number} idx @param {Session} session @param {string} [season] @returns {Seat}
   */
  humanSeat(idx, session, season = DEFAULT_SEASON) {
    /** @type {{ loadout?: Seat['loadout'], ops?: Seat['ops'], notOwned?: Seat['notOwned'], diy?: Seat['diy'] }} */
    const kept = season === DEFAULT_SEASON ? session : session.seasonal?.[season] || {};
    const card = session.card && this.cardAllowed(session.card) ? session.card : null;
    return {
      seat: idx, playerId: session.playerId, name: session.name, isBot: false, ready: false, connected: session.connected, left: false,
      loadout: kept.loadout || null,
      ops: kept.ops || null,
      notOwned: kept.notOwned || null,
      diy: kept.diy || null,
      // 名片干员 (room.card, header): the session's card when an offered season has that operator (any room's season)
      card,
      // operator skins (header): the session's outfits of the room's season's operators and of the card's (PUBLIC:
      // room.state, the match)
      skins: this.seatSkins(session, season, card),
    };
  }

  /**
   * Remove a human from a room permanently (leave, grace timeout, expiry, switching rooms).
   * In LOBBY the seat is freed; during a match it is marked departed and match.onLeave is called.
   * @param {Room} room @param {string} playerId
   */
  removeMember(room, playerId) {
    const session = this.registry.byId(playerId);
    if (session && session.roomCode === room.code) session.roomCode = null;
    this.clearGrace(playerId);
    this.dropReplay(room, playerId);
    room.away.delete(playerId); // 대기실 호출 (header 「Room nudge」): its page is reported again in the next room
    room.nudges.delete(playerId);
    if (this.freeSpectatorSeat(room, playerId)) return;
    const seat = room.seatOf(playerId);
    if (!seat || seat.isBot || seat.left || room.disposed) return;
    if (room.match) {
      seat.left = true;
      seat.connected = false;
      seat.ready = false;
      this.callMatch(room, 'onLeave', playerId);
    } else {
      room.seats[seat.seat] = null;
    }
    if (room.disposed) return; // onLeave may have ended the match and emptied the room
    if (room.hostId === playerId) this.migrateHost(room);
    if (room.activeHumans().length === 0) this.disposeRoom(room, 'empty');
    else {
      this.fillReservedSeats(room); // no-op during a match: the seat stays the departed player's until it ends
      if (!this.settleHostVote(room)) this.broadcastState(room); // one Doctor fewer decides (header 「Away host」)
    }
  }

  /**
   * Free a spectator seat (removeMember): the match forgets the spectator; never a host change or a disposal — a
   * spectator neither holds the host nor keeps a room alive. @param {Room} room @param {string} playerId
   * @returns {boolean} true when it was a spectator seat
   */
  freeSpectatorSeat(room, playerId) {
    const i = room.spectators.findIndex((s) => s.playerId === playerId);
    if (i < 0) return false;
    room.spectators.splice(i, 1);
    if (room.disposed) return true;
    this.callMatch(room, 'removeSpectator', playerId);
    this.broadcastState(room);
    return true;
  }

  /**
   * Lowest-seat connected human becomes host (else lowest-seat human, else null). In LOBBY the new host's ready is
   * cleared: the host never readies (start counts as the host's ready), and a guest's ready kept into the host role
   * showed the seat as 已就绪 instead of 创建者 — the room looked hostless — with no ready button left to undo it.
   * @param {Room} room
   */
  migrateHost(room) {
    const humans = room.activeHumans();
    const pick = humans.find((s) => s.connected) || humans[0] || null;
    const prev = room.hostId;
    room.hostId = pick ? pick.playerId : null;
    // 临界 (header): the unlocked steps were the old host's; the new host's page sends its own
    if (prev !== room.hostId) room.ascensionOpen = null;
    if (pick && prev !== pick.playerId) {
      if (!room.match) pick.ready = false;
      this.log.info(`[lobby] ${room.code} host → ${pick.name}`);
    }
  }

  /** @param {Room} room @param {Seat | Spectator} seat */
  startGrace(room, seat, ms = this.opts.lobbyGraceMs) {
    const playerId = seat.playerId;
    this.clearGrace(playerId);
    const t = setTimeout(() => {
      this.graceTimers.delete(playerId);
      if (room.disposed || room.match) return;
      const s = room.seatOf(playerId) || room.spectatorOf(playerId);
      if (!s || s.connected) return;
      const session = this.registry.byId(playerId);
      if (session && session.roomCode === room.code) {
        session.notice = 'timeout';
        session.pendingResult = this.replayFor(room, playerId); // still shown after room.closed on resume
      }
      this.removeMember(room, playerId);
    }, ms);
    t.unref?.();
    this.graceTimers.set(playerId, t);
  }

  /** @param {string} playerId */
  clearGrace(playerId) {
    const t = this.graceTimers.get(playerId);
    if (t) { clearTimeout(t); this.graceTimers.delete(playerId); }
  }

  /**
   * Delete a room, detach its members (room.closed unless the room simply emptied) and dispose its match.
   * @param {Room} room @param {string} reason @param {object | null} [info] extra fields of the room.closed frame
   */
  disposeRoom(room, reason, info = null) {
    if (room.disposed) return;
    room.disposed = true;
    this.cancelAutoStart(room);
    if (this.rooms.get(room.code) === room) this.rooms.delete(room.code);
    this.queue.onRoom(room); // its matchmaking offers are withdrawn
    if (room.public) this.noteRooms();
    const ctx = room.matchCtx;
    room.match = null;
    room.matchCtx = null;
    room.matchKey = null;
    room.replay = null;
    for (const s of room.seats) {
      if (!s || s.isBot) continue;
      this.clearGrace(s.playerId);
      const session = this.registry.byId(s.playerId);
      if (!session || session.roomCode !== room.code) continue;
      session.roomCode = null;
      if (s.left || reason === 'empty') continue;
      if (session.connected) sendSession(session, { t: 'room.closed', reason, ...info });
      else { session.notice = reason; session.noticeInfo = info ? { ...info, for: reason } : null; }
    }
    // spectators did not leave: they are told whatever closed the room (its last human leaving included)
    for (const s of room.spectators) {
      this.clearGrace(s.playerId);
      const session = this.registry.byId(s.playerId);
      if (!session || session.roomCode !== room.code) continue;
      session.roomCode = null;
      if (session.connected) sendSession(session, { t: 'room.closed', reason, ...info });
      else { session.notice = reason; session.noticeInfo = info ? { ...info, for: reason } : null; }
    }
    if (ctx) this.disposeMatchCtx(ctx);
    this.log.info(`[lobby] ${room.code} disposed (${reason})`);
  }

  // ---------------------------------------------------------------------------------------------------
  // Deploy handoff (header; server/local-generation.js)
  // ---------------------------------------------------------------------------------------------------

  /** A token net.js does not know: a session the deploy's previous server handed over with its room, or null. @param {string} token */
  adoptSession(token) { return this.generation?.adopt(token) ?? null; }

  /**
   * A waiting room as the new server rebuilds it (adoptRoom). Departed seats and humans without a session are left out.
   * @param {Room} room
   */
  roomSnapshot(room) {
    const person = (/** @type {Seat | Spectator} */ s) => {
      const session = this.registry.byId(s.playerId);
      return session && session.roomCode === room.code ? { playerId: s.playerId, name: s.name, token: session.token } : null;
    };
    return {
      code: room.code, mode: room.mode, size: room.size, difficulty: room.difficulty, ruleset: rulesetWire(room.ruleset), aiPicksLast: room.aiPicksLast,
      // 공개방 (header): the list, its waiting time, the auto start, the kicks still running
      ...(room.public ? { public: true, publicSince: room.publicSince } : {}),
      ...(room.autoStart ? { autoStart: true } : {}),
      kicks: [...room.kicks].filter(([, until]) => until > this.now()).map(([playerId, until]) => ({ playerId, until })),
      ...(room.season !== DEFAULT_SEASON ? { season: room.season } : {}),
      ...(room.grade !== null ? { grade: room.grade } : {}),
      ...(room.ascension !== null ? { ascension: room.ascension } : {}),
      ...(room.ascensionOpen !== null ? { ascensionOpen: room.ascensionOpen } : {}),
      ...(room.console ? { console: true } : {}), // local patch: 콘솔 모드
      hostId: room.hostId,
      spectatorSeats: room.spectatorSeats,
      seats: room.seats.map((s) => {
        if (!s || s.left) return null;
        if (s.isBot) return { seat: s.seat, playerId: s.playerId, name: s.name, isBot: true, ...(s.botSeq ? { botSeq: s.botSeq } : {}) };
        const p = person(s);
        return p ? { seat: s.seat, isBot: false, ...p } : null;
      }),
      spectators: room.spectators.map((s) => {
        const p = person(s);
        return p && s.reservedSeq ? { ...p, reservedSeq: s.reservedSeq } : p;
      }).filter(Boolean),
    };
  }

  /**
   * Rebuild a handed-over waiting room (roomSnapshot of the previous server): its humans get sessions with their own
   * tokens, disconnected, and keep their seats for `graceMs` (the lobby grace) — their pages resume them on hello.
   * @param {any} snap any: the previous server's roomSnapshot, untrusted JSON checked field by field below
   * @param {number} [graceMs] @returns {Room | null} null when nothing could be taken
   */
  adoptRoom(snap, graceMs = this.opts.lobbyGraceMs) {
    const mode = snap?.mode === 'solo' ? 'solo' : snap?.mode === 'coop' ? 'coop' : null;
    if (!mode || !DIFFICULTIES.includes(snap.difficulty) || !Array.isArray(snap.seats)) return null;
    if (this.rooms.size >= this.opts.maxRooms) return null;
    const asked = typeof snap.code === 'string' ? snap.code.toUpperCase() : '';
    const code = asked.length === ROOM_CODE_LEN && [...asked].every((c) => CODE_ALPHABET.includes(c)) && !this.rooms.has(asked) ? asked : this.genCode();
    if (!code) return null;
    const now = this.now();
    const room = new Room(code, mode, snap.difficulty, now, snap.size);
    room.ruleset = resolveRuleset(snap.ruleset);
    room.aiPicksLast = mode === 'coop' && snap.aiPicksLast === true;
    room.console = mode === 'solo' && snap.console === true; // local patch: 콘솔 모드
    // 공개방 (header): co-op rooms only; an old snapshot without the fields is private
    room.public = mode === 'coop' && snap.public === true;
    room.publicSince = room.public && Number.isFinite(snap.publicSince) ? snap.publicSince : room.public ? now : 0;
    room.autoStart = room.public && snap.autoStart === true;
    for (const k of Array.isArray(snap.kicks) ? snap.kicks : []) {
      if (k && typeof k.playerId === 'string' && Number.isFinite(k.until) && k.until > now) room.kicks.set(k.playerId, k.until);
    }
    if (SPECTATOR_SEATS.includes(snap.spectatorSeats)) room.spectatorSeats = snap.spectatorSeats;
    // a season this server does not offer: the room goes on in the default one
    room.season = this.seasons.has(seasonOf(snap.season)) ? seasonOf(snap.season) : DEFAULT_SEASON;
    // a preset the season lacks here (a casual room where 临界 took its place, a 临界 one this server does not run): classic
    room.ruleset = this.seasonRuleset(room.ruleset, room.season);
    if (room.ruleset.preset === ASCENSION_PRESET) {
      // 临界 (header): its step, 终极模拟, no AI seat
      room.ascension = isAscensionStep(snap.ascension) ? snap.ascension : FIRST_ASCENSION;
      room.ascensionOpen = isAscensionStep(snap.ascensionOpen) ? snap.ascensionOpen : null;
      room.difficulty = ASCENSION_DIFFICULTY;
    } else if (mode === 'solo' && seasonFeature(room.season, 'soloGrades')) {
      room.grade = isGrade(snap.grade) ? snap.grade : firstGrade(snap.difficulty);
      room.difficulty = gradeDifficulty(/** @type {number} */ (room.grade));
    }
    const ids = new Map(); // the previous server's playerId → this one's
    const take = (/** @type {{ playerId?: unknown, token: unknown, name?: unknown }} */ p) => {
      const session = this.registry.adopt(p);
      if (!session) return null;
      session.roomCode = code;
      ids.set(p.playerId, session.playerId);
      return session;
    };
    for (const s of snap.seats) {
      if (!s || !Number.isInteger(s.seat) || s.seat < 0 || s.seat >= room.size || room.seats[s.seat]) continue;
      if (s.isBot) {
        if (mode === 'coop' && room.size === MAX_SEATS && room.ascension === null && typeof s.playerId === 'string' && typeof s.name === 'string') {
          const botSeq = Number.isInteger(s.botSeq) && s.botSeq > 0 ? s.botSeq : s.seat + 1;
          room.seats[s.seat] = { seat: s.seat, playerId: s.playerId, name: s.name, isBot: true, ready: true, connected: true, left: false, botSeq };
          room.botSeq = Math.max(room.botSeq, botSeq);
        }
        continue;
      }
      if (mode === 'solo' && room.activeHumans().length) continue;
      const session = take(s);
      if (session) room.seats[s.seat] = { ...this.humanSeat(s.seat, session, room.season), awayAt: now };
    }
    if (!room.activeHumans().length) return null;
    for (const p of Array.isArray(snap.spectators) ? snap.spectators : []) {
      if (mode !== 'coop' || room.spectators.length >= room.spectatorSeats) break;
      const session = p && take(p);
      if (!session) continue;
      const reservedSeq = Number.isInteger(p.reservedSeq) && p.reservedSeq > 0 ? p.reservedSeq : 0;
      room.spectators.push({ playerId: session.playerId, name: session.name, connected: false, awayAt: now, ...(reservedSeq ? { reservedSeq } : {}) });
      room.reserveSeq = Math.max(room.reserveSeq, reservedSeq);
    }
    room.hostId = ids.get(snap.hostId) ?? null;
    if (!room.hostId || !room.seatOf(room.hostId)) this.migrateHost(room);
    this.rooms.set(code, room);
    if (room.public) this.noteRooms();
    for (const s of [...room.seats, ...room.spectators]) if (s && !s.isBot) this.startGrace(room, s, graceMs);
    this.log.info(`[lobby] ${code} adopted (${mode}/${room.difficulty}/${room.ruleset.preset}, ${room.activeHumans().length} human(s))`);
    return room;
  }

  genCode() {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LEN; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    return null;
  }

  // ---------------------------------------------------------------------------------------------------
  // Sending
  // ---------------------------------------------------------------------------------------------------

  /** Connected, non-departed human sessions of a room — its spectators included (room.state, match broadcasts). */
  /** @param {Room} room @returns {Generator<Session>} */
  *memberSessions(room) {
    for (const s of [...room.seats, ...room.spectators]) {
      if (!s || s.isBot || s.left) continue;
      const session = this.registry.byId(s.playerId);
      if (session && session.connected && session.roomCode === room.code) yield session;
    }
  }

  /** @param {Room} room */
  broadcastState(room) {
    if (room.disposed) return;
    this.refreshAutoStart(room); // its count, in the state below (header 「공개방」)
    const data = encode(room.toState());
    for (const session of this.memberSessions(room)) sendRaw(session.ws, data);
    if (room.public) this.noteRooms();
    this.queue.onRoom(room); // its matchmaking offers (server/matchmaking.js 「공개방」)
  }

  /** @param {Room} room @param {Session} session */
  sendState(room, session) {
    sendSession(session, room.toState());
  }

  /** Match broadcast: encode once, send to every connected member. @param {Room} room @param {{ t: string }} msg @returns {string | null} the encoded frame */
  broadcastRoom(room, msg) {
    if (room.disposed) return null;
    const data = encode(msg);
    if (data == null) { this.log.error(`[lobby] ${room.code} unserializable broadcast ${msg && msg.t}`); return null; }
    const droppable = isDroppable(msg);
    for (const session of this.memberSessions(room)) sendRaw(session.ws, data, { droppable });
    return data;
  }

  /** Match unicast. @param {Room} room @param {string} playerId @param {MatchMsg} msg @returns {boolean} */
  sendToPlayer(room, playerId, msg) {
    if (room.disposed) return false;
    const seat = room.seatOf(playerId) || room.spectatorOf(playerId);
    if (!seat || seat.isBot || seat.left) return false;
    const session = this.registry.byId(playerId);
    if (!session || session.roomCode !== room.code) return false;
    return sendSession(session, msg);
  }
}
