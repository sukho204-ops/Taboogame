(() => {
  "use strict";

  const ALL_WORDS = Array.isArray(window.TABOO_WORDS) ? window.TABOO_WORDS : [];
  const WORD_BY_ID = new Map(ALL_WORDS.map((w) => [w.id, w]));
  const TEAM_COLORS = ["#f43f5e", "#38bdf8", "#10b981", "#f59e0b"];
  const PLAYER_COLORS = ["#f43f5e", "#38bdf8", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6", "#fb923c"];
  const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const LS_FB_KEY = "taboo_firebase_config_v1";
  const LS_NICK_KEY = "taboo_nickname_v1";
  const LS_UID_KEY = "taboo_player_uid_v1";

  const { sfx, showScreen, launchConfetti, escapeHtml, shuffle } = window.TabooShared;
  const $ = (id) => document.getElementById(id);

  // ==================== LOCAL PLAYER IDENTITY ====================
  function getOrCreateUid() {
    let uid = localStorage.getItem(LS_UID_KEY);
    if (!uid) {
      uid = "p_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem(LS_UID_KEY, uid);
    }
    return uid;
  }

  const mp = {
    uid: getOrCreateUid(),
    nickname: localStorage.getItem(LS_NICK_KEY) || "",
    db: null,
    serverOffsetMs: 0,
    roomCode: null,
    roomRef: null,
    roomListener: null,
    roomData: null,
    timerInterval: null,
    lastEventId: null,
    lastPhase: null,
    lastBeepSecond: null,
    actionBusy: false,
  };

  // ==================== DOM REFS ====================
  const els = {
    tabModeMp: $("tab-mode-mp"),
    tabModeLocal: $("tab-mode-local"),
    mpEntryView: $("mp-entry-view"),
    localSetupView: $("local-setup-view"),

    fbStatusDot: $("fb-status-dot"),
    fbStatusText: $("fb-status-text"),
    btnOpenFbModal: $("btn-open-fb-modal"),
    modalFirebase: $("modal-firebase"),
    fbConfigInput: $("fb-config-input"),
    fbConfigError: $("fb-config-error"),
    btnFbSave: $("btn-fb-save"),
    btnFbClear: $("btn-fb-clear"),

    mpNickname: $("mp-nickname"),
    mpEntryFormat: $("mp-entry-format"),
    mpRoomCodeInput: $("mp-room-code-input"),
    btnMpCreate: $("btn-mp-create"),
    btnMpJoin: $("btn-mp-join"),
    mpEntryError: $("mp-entry-error"),

    // Lobby
    mpLobbyCode: $("mp-lobby-code"),
    btnMpCopyLink: $("btn-mp-copy-link"),
    btnMpLeave: $("btn-mp-leave"),
    mpLobbyRosterTitle: $("mp-lobby-roster-title"),
    mpLobbyRosterHelper: $("mp-lobby-roster-helper"),
    mpPlayerCount: $("mp-player-count"),
    btnMpAddTeam: $("btn-mp-add-team"),
    mpLobbyTeams: $("mp-lobby-teams"),
    mpRoleBadge: $("mp-role-badge"),
    mpHostSettings: $("mp-host-settings"),
    mpGuestSettings: $("mp-guest-settings"),
    btnMpStartGame: $("btn-mp-start-game"),
    mpGuestWaitMsg: $("mp-guest-wait-msg"),
    mpLobbyError: $("mp-lobby-error"),

    // Ready
    mpReadyRound: $("mp-ready-round"),
    mpReadyScoreboard: $("mp-ready-scoreboard"),
    mpReadyLastResult: $("mp-ready-last-result"),
    mpReadyGiver: $("mp-ready-giver"),
    mpMyRoleBanner: $("mp-my-role-banner"),
    mpReadyCardsLeft: $("mp-ready-cards-left"),
    btnMpBeginTurn: $("btn-mp-begin-turn"),
    mpReadyWait: $("mp-ready-wait"),
    btnMpReadyEnd: $("btn-mp-ready-end"),

    // Play
    mpPlayTeamDot: $("mp-play-team-dot"),
    mpPlayTeamName: $("mp-play-team-name"),
    mpHudTimer: $("mp-hud-timer"),
    mpTimerDisplay: $("mp-timer-display"),
    mpTimerBarFill: $("mp-timer-bar-fill"),
    mpPlayTurnScore: $("mp-play-turn-score"),
    btnMpPause: $("btn-mp-pause"),
    mpPlayRoleStrip: $("mp-play-role-strip"),
    mpLiveToast: $("mp-live-toast"),

    mpCardArena: $("mp-card-arena"),
    mpTabooCard: $("mp-taboo-card"),
    mpCardDifficulty: $("mp-card-difficulty"),
    mpCardCategory: $("mp-card-category"),
    mpCardWord: $("mp-card-word"),
    mpCardTabooList: $("mp-card-taboo-list"),

    mpGuesserArena: $("mp-guesser-arena"),
    mpGuesserGiverName: $("mp-guesser-giver-name"),
    mpGuesserFeed: $("mp-guesser-feed"),

    mpDockGiver: $("mp-dock-giver"),
    btnMpPass: $("btn-mp-pass"),
    btnMpCorrect: $("btn-mp-correct"),
    mpPassSub: $("mp-pass-sub"),

    mpDockGiverFfa: $("mp-dock-giver-ffa"),
    mpFfaPlayers: $("mp-ffa-players"),
    btnMpFfaTaboo: $("btn-mp-ffa-taboo"),
    btnMpFfaPass: $("btn-mp-ffa-pass"),
    mpFfaPassLabel: $("mp-ffa-pass-label"),

    mpDockWatcher: $("mp-dock-watcher"),
    btnMpTaboo: $("btn-mp-taboo"),
    mpTabooSub: $("mp-taboo-sub"),

    mpDockGuesser: $("mp-dock-guesser"),

    mpPauseOverlay: $("mp-pause-overlay"),
    mpPauseControls: $("mp-pause-controls"),
    btnMpResume: $("btn-mp-resume"),
    btnMpEndTurn: $("btn-mp-end-turn"),

    // Summary
    mpSummaryTitle: $("mp-summary-title"),
    mpSummaryDelta: $("mp-summary-delta"),
    mpSummaryEditHint: $("mp-summary-edit-hint"),
    mpSummaryList: $("mp-summary-list"),
    mpSummaryScoreboard: $("mp-summary-scoreboard"),
    btnMpNextTurn: $("btn-mp-next-turn"),
    btnMpFinishNow: $("btn-mp-finish-now"),
    mpSummaryWait: $("mp-summary-wait"),

    // Game Over
    mpWinnerHeadline: $("mp-winner-headline"),
    mpWinnerSubtext: $("mp-winner-subtext"),
    mpFinalStandings: $("mp-final-standings"),
    btnMpRematch: $("btn-mp-rematch"),
    btnMpGameoverLeave: $("btn-mp-gameover-leave"),
  };

  // ==================== FIREBASE INITIALIZATION ====================
  function getActiveFirebaseConfig() {
    // 1. Check localStorage override first
    try {
      const saved = localStorage.getItem(LS_FB_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.databaseURL) return parsed;
      }
    } catch (_) {}

    // 2. Check firebase-config.js
    if (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.databaseURL) {
      return window.FIREBASE_CONFIG;
    }
    return null;
  }

  function initFirebase() {
    const cfg = getActiveFirebaseConfig();
    if (!cfg || typeof window.firebase === "undefined") {
      mp.db = null;
      els.fbStatusDot.className = "status-dot offline";
      els.fbStatusText.textContent = "Firebase 연결 설정이 필요합니다 (무료 5분 설정)";
      return false;
    }

    try {
      if (firebase.apps && firebase.apps.length > 0) {
        // Re-use if same databaseURL, otherwise create named app
        const existing = firebase.apps.find((a) => a.options && a.options.databaseURL === cfg.databaseURL);
        const app = existing || firebase.initializeApp(cfg, "taboo_" + Date.now());
        mp.db = firebase.database(app);
      } else {
        const app = firebase.initializeApp(cfg);
        mp.db = firebase.database(app);
      }

      // Sync clock offset with Firebase server
      mp.db.ref(".info/serverTimeOffset").on("value", (snap) => {
        mp.serverOffsetMs = snap.val() || 0;
      });

      els.fbStatusDot.className = "status-dot online";
      els.fbStatusText.textContent = "Firebase Realtime Database 연결됨 ✓";
      return true;
    } catch (err) {
      mp.db = null;
      els.fbStatusDot.className = "status-dot offline";
      els.fbStatusText.textContent = "Firebase 설정 오류: " + err.message;
      return false;
    }
  }

  function serverNow() {
    return Date.now() + mp.serverOffsetMs;
  }

  function parseFirebaseConfigInput(raw) {
    const trimmed = raw.trim();
    if (!trimmed) throw new Error("설정값을 입력해 주세요.");

    // Allow pasting just the databaseURL directly
    if (/^https:\/\/.+\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(trimmed)) {
      return { databaseURL: trimmed.replace(/\/$/, "") };
    }

    // Extract object if user pasted `const firebaseConfig = { ... };`
    const match = trimmed.match(/\{[\s\S]*\}/);
    const jsonLike = match ? match[0] : trimmed;

    // Support JS object literal keys without double quotes
    const normalized = jsonLike
      .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?\s*:/g, '"$2":')
      .replace(/'/g, '"')
      .replace(/,\s*}/g, "}");

    const obj = JSON.parse(normalized);
    if (!obj.databaseURL) {
      throw new Error("설정값에 databaseURL이 반드시 포함되어야 합니다.");
    }
    return obj;
  }

  // ==================== ROOM HELPERS ====================
  function generateRoomCode() {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    return code;
  }

  function getDeckWordIds(difficulty) {
    return ALL_WORDS.filter((w) => difficulty === "All" || w.difficulty === difficulty).map((w) => w.id);
  }

  function isHost(room = mp.roomData) {
    return !!(room && room.hostId === mp.uid);
  }

  function getPlayersArray(room = mp.roomData) {
    if (!room || !room.players) return [];
    return Object.values(room.players).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  }

  function getTeamsArray(room = mp.roomData) {
    if (!room || !room.teams) return [];
    return Object.values(room.teams).sort((a, b) => a.order - b.order);
  }

  function isFfa(room = mp.roomData) {
    return !!(room && room.settings && room.settings.gameFormat === "ffa");
  }

  function getMyRole(room = mp.roomData) {
    if (!room || !room.turn) return "guesser";
    const me = room.players && room.players[mp.uid];
    if (!me) return "guesser";
    if (room.turn.clueGiverId === mp.uid) return "giver";
    if (isFfa(room)) return "guesser";
    if (me.teamId === room.turn.teamId) return "guesser";
    return "watcher";
  }

  function computeMpTurnDelta(room = mp.roomData) {
    if (!room || !room.turn || !room.turn.log) return 0;
    const penalty = room.settings ? room.settings.tabooPenalty : -1;
    const entries = Array.isArray(room.turn.log) ? room.turn.log : Object.values(room.turn.log);
    return entries.reduce((acc, item) => {
      if (!item) return acc;
      if (item.result === "correct") return acc + 1;
      if (item.result === "taboo") return acc + penalty;
      return acc;
    }, 0);
  }

  // ==================== CREATE / JOIN / LEAVE ====================
  async function createRoom() {
    els.mpEntryError.textContent = "";
    if (!mp.db && !initFirebase()) {
      els.modalFirebase.classList.remove("hidden");
      return;
    }

    const nick = els.mpNickname.value.trim();
    if (!nick) {
      els.mpEntryError.textContent = "먼저 닉네임을 입력해 주세요!";
      els.mpNickname.focus();
      return;
    }
    mp.nickname = nick;
    localStorage.setItem(LS_NICK_KEY, nick);

    const selectedFormatBtn = els.mpEntryFormat && els.mpEntryFormat.querySelector("button.active");
    const chosenFormat = selectedFormatBtn ? selectedFormatBtn.dataset.value : "team";

    const code = generateRoomCode();
    const initialRoom = {
      code,
      hostId: mp.uid,
      phase: "lobby",
      createdAt: serverNow(),
      settings: {
        gameFormat: chosenFormat,
        turnSeconds: 60,
        totalRounds: 3,
        passLimit: 0,
        tabooPenalty: -1,
        difficulty: "All",
      },
      teams: {
        team_0: { id: "team_0", order: 0, name: "Team A", color: TEAM_COLORS[0], score: 0, cursor: 0, stats: { correct: 0, taboo: 0, pass: 0 } },
        team_1: { id: "team_1", order: 1, name: "Team B", color: TEAM_COLORS[1], score: 0, cursor: 0, stats: { correct: 0, taboo: 0, pass: 0 } },
      },
      players: {
        [mp.uid]: {
          uid: mp.uid,
          name: nick,
          teamId: "team_0",
          joinedAt: serverNow(),
        },
      },
    };

    try {
      await mp.db.ref(`rooms/${code}`).set(initialRoom);
      subscribeToRoom(code);
    } catch (err) {
      els.mpEntryError.textContent = "방 생성 실패: " + err.message;
    }
  }

  async function joinRoom(codeOverride) {
    els.mpEntryError.textContent = "";
    if (!mp.db && !initFirebase()) {
      els.modalFirebase.classList.remove("hidden");
      return;
    }

    const nick = els.mpNickname.value.trim();
    if (!nick) {
      els.mpEntryError.textContent = "먼저 닉네임을 입력해 주세요!";
      els.mpNickname.focus();
      return;
    }
    mp.nickname = nick;
    localStorage.setItem(LS_NICK_KEY, nick);

    const code = (codeOverride || els.mpRoomCodeInput.value).trim().toUpperCase();
    if (code.length < 4) {
      els.mpEntryError.textContent = "4자리 방 코드를 입력해 주세요.";
      return;
    }

    try {
      const snap = await mp.db.ref(`rooms/${code}`).once("value");
      const room = snap.val();
      if (!room) {
        els.mpEntryError.textContent = `'${code}' 방을 찾을 수 없습니다. 코드를 다시 확인해 주세요.`;
        return;
      }

      // Assign to the team with fewest players if new player
      const existingPlayer = room.players && room.players[mp.uid];
      let targetTeamId = existingPlayer ? existingPlayer.teamId : "team_0";
      if (!existingPlayer) {
        const teams = getTeamsArray(room);
        const players = getPlayersArray(room);
        let minCount = Infinity;
        teams.forEach((t) => {
          const c = players.filter((p) => p.teamId === t.id).length;
          if (c < minCount) {
            minCount = c;
            targetTeamId = t.id;
          }
        });
      }

      await mp.db.ref(`rooms/${code}/players/${mp.uid}`).set({
        uid: mp.uid,
        name: nick,
        teamId: targetTeamId,
        joinedAt: existingPlayer ? existingPlayer.joinedAt : serverNow(),
      });

      subscribeToRoom(code);
    } catch (err) {
      els.mpEntryError.textContent = "참여 실패: " + err.message;
    }
  }

  function subscribeToRoom(code) {
    detachRoomListener();
    mp.roomCode = code;
    mp.roomRef = mp.db.ref(`rooms/${code}`);
    mp.lastEventId = null;
    mp.lastPhase = null;

    // Update URL cleanly with ?room=CODE
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("room", code);
      window.history.replaceState({}, "", url.toString());
    } catch (_) {}

    mp.roomListener = mp.roomRef.on("value", (snap) => {
      const data = snap.val();
      if (!data) {
        leaveRoom(true);
        return;
      }
      mp.roomData = data;
      onRoomUpdate(data);
    });
  }

  function detachRoomListener() {
    stopMpTimer();
    if (mp.roomRef && mp.roomListener) {
      mp.roomRef.off("value", mp.roomListener);
    }
    mp.roomRef = null;
    mp.roomListener = null;
    mp.roomCode = null;
    mp.roomData = null;
  }

  async function leaveRoom(silent = false) {
    const code = mp.roomCode;
    const room = mp.roomData;
    detachRoomListener();

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    } catch (_) {}

    if (!silent && code && mp.db) {
      try {
        await mp.db.ref(`rooms/${code}/players/${mp.uid}`).remove();
        // If host leaves in lobby, transfer host to another player if any
        if (room && room.hostId === mp.uid) {
          const remaining = getPlayersArray(room).filter((p) => p.uid !== mp.uid);
          if (remaining.length > 0) {
            await mp.db.ref(`rooms/${code}/hostId`).set(remaining[0].uid);
          }
        }
      } catch (_) {}
    }

    showScreen("setup");
  }

  // ==================== ROOM STATE DISPATCHER ====================
  function onRoomUpdate(room) {
    // Handle live event sounds & toasts
    if (room.lastEvent && room.lastEvent.id !== mp.lastEventId) {
      const isInitialSync = mp.lastEventId === null;
      mp.lastEventId = room.lastEvent.id;
      if (!isInitialSync) {
        triggerEventFeedback(room.lastEvent);
      }
    }

    // Play phase transition sounds
    if (mp.lastPhase && mp.lastPhase !== room.phase) {
      if (room.phase === "summary") sfx.timeUp();
      if (room.phase === "gameover") {
        sfx.fanfare();
        launchConfetti();
      }
    }
    mp.lastPhase = room.phase;

    if (room.phase === "lobby") {
      stopMpTimer();
      renderLobby(room);
      showScreen("mp-lobby");
    } else if (room.phase === "ready") {
      stopMpTimer();
      renderReady(room);
      showScreen("mp-ready");
    } else if (room.phase === "playing") {
      renderPlay(room);
      showScreen("mp-play");
      ensureMpTimerRunning();
    } else if (room.phase === "summary") {
      stopMpTimer();
      renderSummary(room);
      showScreen("mp-summary");
    } else if (room.phase === "gameover") {
      stopMpTimer();
      renderGameOver(room);
      showScreen("mp-gameover");
    }
  }

  let toastTimer = null;
  function triggerEventFeedback(ev) {
    if (ev.type === "correct") sfx.correct();
    else if (ev.type === "taboo") sfx.taboo();
    else if (ev.type === "pass") sfx.pass();

    if (mp.roomData && mp.roomData.phase === "playing") {
      clearTimeout(toastTimer);
      els.mpLiveToast.className = `mp-live-toast ${ev.type}`;
      els.mpLiveToast.textContent = ev.message;
      els.mpLiveToast.classList.remove("hidden");
      toastTimer = setTimeout(() => els.mpLiveToast.classList.add("hidden"), 2000);

      els.mpTabooCard.classList.remove("anim-correct", "anim-taboo", "anim-pass");
      void els.mpTabooCard.offsetWidth;
      els.mpTabooCard.classList.add(`anim-${ev.type}`);
    }
  }

  // ==================== LOBBY RENDERING & ACTIONS ====================
  function renderLobby(room) {
    els.mpLobbyCode.textContent = room.code;
    const players = getPlayersArray(room);
    const teams = getTeamsArray(room);
    const host = isHost(room);
    const ffa = isFfa(room);

    els.mpLobbyRosterTitle.innerHTML = ffa
      ? `🙋 참가자 목록 <span class="count-inline">${players.length}명</span>`
      : `👥 팀 & 참가자 <span class="count-inline">${players.length}명</span>`;
    els.mpLobbyRosterHelper.innerHTML = ffa
      ? "<strong>개인전 모드:</strong> 돌아가며 설명하고, 맞춘 사람 이름을 눌러 점수를 주면 바로 다음 사람으로 넘어갑니다!"
      : "각자 원하는 팀의 <strong>참여</strong> 버튼을 눌러 팀을 나눌 수 있어요.";

    els.mpRoleBadge.textContent = host ? "👑 방장" : "참가자";
    els.btnMpAddTeam.classList.toggle("hidden", ffa || !host || teams.length >= 4);

    els.mpLobbyTeams.innerHTML = "";
    if (ffa) {
      const box = document.createElement("div");
      box.className = "mp-team-box";
      box.innerHTML = `
        <div class="mp-player-chips">
          ${players
            .map((p, idx) => {
              const col = PLAYER_COLORS[idx % PLAYER_COLORS.length];
              return `
                <span class="player-chip ${p.uid === mp.uid ? "is-me" : ""}">
                  <span class="team-dot" style="background:${col}; color:${col}; width:9px; height:9px;"></span>
                  ${p.uid === room.hostId ? "👑 " : ""}${escapeHtml(p.name)}${p.uid === mp.uid ? " (나)" : ""}
                </span>`;
            })
            .join("")}
        </div>
      `;
      els.mpLobbyTeams.appendChild(box);
    } else {
      teams.forEach((team) => {
        const members = players.filter((p) => p.teamId === team.id);
        const amInTeam = members.some((p) => p.uid === mp.uid);

        const box = document.createElement("div");
        box.className = "mp-team-box";
        box.style.borderColor = amInTeam ? team.color : "";
        box.innerHTML = `
          <div class="mp-team-box-head">
            <div class="mp-team-title">
              <span class="team-dot" style="background:${team.color}; color:${team.color};"></span>
              <span>${escapeHtml(team.name)}</span>
              <small style="color:var(--text-muted); font-weight:600;">(${members.length}명)</small>
            </div>
            <button class="small-ghost-btn" type="button" ${amInTeam ? "disabled" : ""}>
              ${amInTeam ? "현재 팀" : "이 팀으로 이동"}
            </button>
          </div>
          <div class="mp-player-chips">
            ${
              members.length === 0
                ? `<span style="font-size:0.8rem; color:var(--text-muted);">아직 팀원이 없어요</span>`
                : members
                    .map(
                      (p) => `
                    <span class="player-chip ${p.uid === mp.uid ? "is-me" : ""}">
                      ${p.uid === room.hostId ? "👑 " : ""}${escapeHtml(p.name)}${p.uid === mp.uid ? " (나)" : ""}
                    </span>`
                    )
                    .join("")
            }
          </div>
        `;

        const joinBtn = box.querySelector(".small-ghost-btn");
        if (!amInTeam) {
          joinBtn.addEventListener("click", () => {
            mp.roomRef.child(`players/${mp.uid}/teamId`).set(team.id);
          });
        }
        els.mpLobbyTeams.appendChild(box);
      });
    }

    // Settings UI
    els.mpHostSettings.classList.toggle("hidden", !host);
    els.mpGuestSettings.classList.toggle("hidden", host);
    els.btnMpStartGame.classList.toggle("hidden", !host);
    els.mpGuestWaitMsg.classList.toggle("hidden", host);

    const s = room.settings || {};
    if (host) {
      document.querySelectorAll("[data-mp-setting]").forEach((group) => {
        const key = group.dataset.mpSetting;
        const currentVal = key === "gameFormat" ? s.gameFormat || "team" : String(s[key]);
        group.querySelectorAll("button").forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.value === currentVal);
        });
      });
    } else {
      els.mpGuestSettings.innerHTML = `
        <div class="guest-setting-pill" style="grid-column:1/-1;"><small>경기 방식</small><strong>${ffa ? "🙋 개인전 (맞춘 사람 점수 할당)" : "👥 팀전"}</strong></div>
        <div class="guest-setting-pill"><small>턴 시간</small><strong>${s.turnSeconds || 60}초</strong></div>
        <div class="guest-setting-pill"><small>라운드</small><strong>${s.totalRounds > 0 ? s.totalRounds + "라운드" : "무제한"}</strong></div>
        <div class="guest-setting-pill"><small>패스 제한</small><strong>${s.passLimit > 0 ? s.passLimit + "회" : "무제한"}</strong></div>
        <div class="guest-setting-pill"><small>금지어 감점</small><strong>${s.tabooPenalty === -1 ? "-1점" : "없음"}</strong></div>
        <div class="guest-setting-pill" style="grid-column:1/-1;"><small>난이도</small><strong>${s.difficulty === "All" ? "전체 (400 단어)" : s.difficulty + " (200 단어)"}</strong></div>
      `;
    }
  }

  async function hostStartMatch() {
    const room = mp.roomData;
    if (!room || !isHost(room)) return;
    els.mpLobbyError.textContent = "";

    const players = getPlayersArray(room);
    const deckIds = shuffle(getDeckWordIds(room.settings.difficulty || "All"));

    if (isFfa(room)) {
      if (players.length === 0) {
        els.mpLobbyError.textContent = "참가자가 없습니다.";
        return;
      }
      const playerOrder = players.map((p) => p.uid);
      const updatedPlayers = {};
      players.forEach((p, idx) => {
        updatedPlayers[p.uid] = {
          ...p,
          color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
          score: 0,
          stats: { guessed: 0, taboo: 0, pass: 0 },
        };
      });
      const firstPlayer = updatedPlayers[playerOrder[0]];

      await mp.roomRef.update({
        phase: "ready",
        round: 1,
        activePlayerIndex: 0,
        playerOrder,
        players: updatedPlayers,
        drawPile: deckIds,
        lastTurnBanner: null,
        turn: {
          teamId: null,
          clueGiverId: firstPlayer.uid,
          clueGiverName: firstPlayer.name,
          baseScore: 0,
          passesUsed: 0,
          cardId: null,
          endAt: null,
          pausedRemaining: null,
          log: [],
        },
        lastEvent: null,
      });
      return;
    }

    const teams = getTeamsArray(room);
    const activeTeams = teams.filter((t) => players.some((p) => p.teamId === t.id));

    if (activeTeams.length === 0) {
      els.mpLobbyError.textContent = "최소 1명 이상 팀에 참여해야 시작할 수 있어요.";
      return;
    }

    const firstTeam = activeTeams[0];
    const firstTeamMembers = players.filter((p) => p.teamId === firstTeam.id);
    const firstGiver = firstTeamMembers[0];

    const updatedTeams = {};
    activeTeams.forEach((t, idx) => {
      updatedTeams[t.id] = {
        ...t,
        order: idx,
        score: 0,
        cursor: 0,
        stats: { correct: 0, taboo: 0, pass: 0 },
      };
    });

    await mp.roomRef.update({
      phase: "ready",
      round: 1,
      activeTeamOrder: 0,
      teams: updatedTeams,
      drawPile: deckIds,
      lastTurnBanner: null,
      turn: {
        teamId: firstTeam.id,
        clueGiverId: firstGiver.uid,
        clueGiverName: firstGiver.name,
        baseScore: 0,
        passesUsed: 0,
        cardId: null,
        endAt: null,
        pausedRemaining: null,
        log: [],
      },
      lastEvent: null,
    });
  }

  // ==================== READY SCREEN ====================
  function renderMpScoreboard(container, room, highlightTeamId) {
    const teams = getTeamsArray(room);
    container.innerHTML = "";
    teams.forEach((team) => {
      const tile = document.createElement("div");
      tile.className = `score-tile${team.id === highlightTeamId ? " active-turn" : ""}`;
      tile.style.setProperty("--tile-color", team.color);
      tile.innerHTML = `
        <div class="score-tile-name">
          <span class="team-dot" style="background:${team.color}; color:${team.color}; width:10px; height:10px;"></span>
          <span>${escapeHtml(team.name)}</span>
        </div>
        <div class="score-tile-val">${team.score || 0}</div>
      `;
      container.appendChild(tile);
    });
  }

  function renderMpFfaScoreboard(container, room, highlightUid) {
    const players = getPlayersArray(room);
    container.innerHTML = "";
    players.forEach((p, idx) => {
      const col = p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length];
      const tile = document.createElement("div");
      tile.className = `score-tile${p.uid === highlightUid ? " active-turn" : ""}`;
      tile.style.setProperty("--tile-color", col);
      tile.innerHTML = `
        <div class="score-tile-name">
          <span class="team-dot" style="background:${col}; color:${col}; width:10px; height:10px;"></span>
          <span>${escapeHtml(p.name)}</span>
        </div>
        <div class="score-tile-val">${p.score || 0}</div>
      `;
      container.appendChild(tile);
    });
  }

  function renderReady(room) {
    const totalR = room.settings.totalRounds;
    els.mpReadyRound.textContent =
      totalR > 0 ? `ROUND ${room.round} / ${totalR}` : `ROUND ${room.round} (무제한)`;

    const turn = room.turn;
    const ffa = isFfa(room);

    if (room.lastTurnBanner && room.lastTurnBanner.text) {
      els.mpReadyLastResult.className = `last-result-banner ${room.lastTurnBanner.type || "win"}`;
      els.mpReadyLastResult.textContent = room.lastTurnBanner.text;
      els.mpReadyLastResult.classList.remove("hidden");
    } else {
      els.mpReadyLastResult.classList.add("hidden");
    }

    if (ffa) {
      renderMpFfaScoreboard(els.mpReadyScoreboard, room, turn.clueGiverId);
      const giverObj = room.players && room.players[turn.clueGiverId];
      els.mpReadyGiver.textContent = turn.clueGiverName;
      els.mpReadyGiver.style.color = (giverObj && giverObj.color) || "#38bdf8";
    } else {
      const team = room.teams[turn.teamId];
      renderMpScoreboard(els.mpReadyScoreboard, room, turn.teamId);
      els.mpReadyGiver.textContent = `${turn.clueGiverName} (${team ? team.name : ""})`;
      els.mpReadyGiver.style.color = team ? team.color : "#fff";
    }

    const pileLen = Array.isArray(room.drawPile) ? room.drawPile.length : 0;
    els.mpReadyCardsLeft.textContent = pileLen;

    const role = getMyRole(room);
    els.mpMyRoleBanner.className = `my-role-banner role-${role}`;
    if (role === "giver") {
      els.mpMyRoleBanner.innerHTML = ffa
        ? `<strong>🎤 당신의 역할: 설명자 (개인전)</strong><br/>제시어를 설명하고, <b>맞춘 사람의 이름</b>을 누르면 점수가 올라가고 바로 다음 사람 차례로 넘어갑니다!`
        : `<strong>🎤 당신의 역할: 설명자</strong><br/>화면에 뜨는 제시어를 금지어 없이 설명하고, 팀원이 맞추면 <b>✅ 정답!</b>을 누르세요.`;
    } else if (role === "watcher") {
      els.mpMyRoleBanner.innerHTML = `<strong>🚨 당신의 역할: 상대팀 감시자</strong><br/>당신 폰에도 카드가 보입니다! 설명자가 금지어를 말하면 즉시 <b>🚨 금지어 버저</b>를 누르세요!`;
    } else {
      els.mpMyRoleBanner.innerHTML = ffa
        ? `<strong>🤔 당신의 역할: 정답 맞추기 (개인전)</strong><br/>당신 폰에는 카드가 숨겨집니다. 가장 먼저 정답을 외쳐 <b>+1점</b>을 획득하세요!`
        : `<strong>🤔 당신의 역할: 맞추는 팀원</strong><br/>당신 폰에는 카드가 숨겨집니다. 설명자의 말을 듣고 빠르게 정답을 외치세요!`;
    }

    const canStart = role === "giver" || isHost(room);
    els.btnMpBeginTurn.classList.toggle("hidden", !canStart);
    els.mpReadyWait.classList.toggle("hidden", canStart);
    els.btnMpReadyEnd.classList.toggle("hidden", !isHost(room));
  }

  async function beginMpTurn() {
    const room = mp.roomData;
    if (!room) return;
    sfx.ensureContext();

    let pile = Array.isArray(room.drawPile) ? room.drawPile.slice() : [];
    if (pile.length === 0) {
      pile = shuffle(getDeckWordIds(room.settings.difficulty || "All"));
    }
    const firstCardId = pile.pop();
    const team = !isFfa(room) && room.teams ? room.teams[room.turn.teamId] : null;
    const endAt = serverNow() + (room.settings.turnSeconds || 60) * 1000;

    await mp.roomRef.update({
      phase: "playing",
      drawPile: pile,
      "turn/cardId": firstCardId,
      "turn/baseScore": team ? team.score || 0 : 0,
      "turn/passesUsed": 0,
      "turn/log": [],
      "turn/endAt": endAt,
      "turn/pausedRemaining": null,
    });
  }

  // ==================== ACTIVE PLAY SCREEN ====================
  function renderPlay(room) {
    const turn = room.turn;
    const ffa = isFfa(room);
    const role = getMyRole(room);

    if (ffa) {
      const giverObj = room.players && room.players[turn.clueGiverId];
      const col = (giverObj && giverObj.color) || "#38bdf8";
      els.mpPlayTeamDot.style.background = col;
      els.mpPlayTeamDot.style.color = col;
      els.mpPlayTeamName.textContent = `개인전 · ${turn.clueGiverName}`;
      els.mpPlayTurnScore.textContent = `${(giverObj && giverObj.score) || 0}`;
    } else {
      const team = room.teams[turn.teamId];
      els.mpPlayTeamDot.style.background = team.color;
      els.mpPlayTeamDot.style.color = team.color;
      els.mpPlayTeamName.textContent = `${team.name} · ${turn.clueGiverName}`;
      const delta = computeMpTurnDelta(room);
      els.mpPlayTurnScore.textContent = delta > 0 ? `+${delta}` : `${delta}`;
    }

    const canControlPause = isHost(room) || role === "giver";
    els.btnMpPause.classList.toggle("hidden", !canControlPause);

    // Role strip
    els.mpPlayRoleStrip.className = `play-role-strip role-${role}`;
    if (role === "giver") {
      els.mpPlayRoleStrip.textContent = ffa
        ? "🎤 설명자 (개인전) — 맞춘 사람 이름을 탭하면 점수가 올라가고 다음 사람으로 넘어갑니다!"
        : "🎤 설명자 화면 — 금지어 없이 설명하세요!";
    } else if (role === "watcher") {
      els.mpPlayRoleStrip.textContent = "🚨 상대팀 감시자 — 금지어 사용 시 즉시 버저를 누르세요!";
    } else {
      els.mpPlayRoleStrip.textContent = ffa
        ? "🤔 개인전 — 카드는 숨겨져 있습니다! 가장 먼저 정답을 외치세요!"
        : "🤔 맞추는 팀원 — 카드는 숨겨져 있습니다!";
    }

    // Show card to giver & watcher, hide from guesser
    const showCard = role === "giver" || role === "watcher";
    els.mpCardArena.classList.toggle("hidden", !showCard);
    els.mpGuesserArena.classList.toggle("hidden", showCard);

    if (showCard) {
      const card = WORD_BY_ID.get(turn.cardId);
      if (card) {
        els.mpCardDifficulty.textContent = card.difficulty;
        els.mpCardDifficulty.className = `diff-tag ${card.difficulty.toLowerCase()}`;
        els.mpCardCategory.textContent = card.category;
        els.mpCardWord.textContent = card.word;
        els.mpCardTabooList.innerHTML = card.taboo.map((t) => `<li>${escapeHtml(t)}</li>`).join("");
      }
    } else {
      els.mpGuesserGiverName.textContent = turn.clueGiverName;
      if (ffa) {
        const sorted = getPlayersArray(room).sort((a, b) => (b.score || 0) - (a.score || 0));
        els.mpGuesserFeed.innerHTML = sorted
          .map(
            (p) =>
              `<div class="feed-row"><span>${escapeHtml(p.name)}${p.uid === mp.uid ? " (나)" : ""}</span><span>${p.score || 0}점</span></div>`
          )
          .join("");
      } else {
        const log = Array.isArray(turn.log) ? turn.log : turn.log ? Object.values(turn.log) : [];
        if (log.length === 0) {
          els.mpGuesserFeed.innerHTML = `<p class="muted" style="text-align:center; margin:10px 0;">아직 완료된 카드가 없습니다.</p>`;
        } else {
          const badgeMap = { correct: "✅ 정답 (+1)", taboo: "🚨 금지어", pass: "⏭️ 패스" };
          els.mpGuesserFeed.innerHTML = log
            .slice()
            .reverse()
            .map((item) => {
              const c = WORD_BY_ID.get(item.cardId);
              return `<div class="feed-row"><span>${escapeHtml(c ? c.word : "")}</span><span>${badgeMap[item.result] || ""}</span></div>`;
            })
            .join("");
        }
      }
    }

    // Role-specific action docks
    els.mpDockGiver.classList.toggle("hidden", ffa || role !== "giver");
    els.mpDockGiverFfa.classList.toggle("hidden", !ffa || role !== "giver");
    els.mpDockWatcher.classList.toggle("hidden", ffa || role !== "watcher");
    els.mpDockGuesser.classList.toggle("hidden", role !== "guesser");

    const passLimit = room.settings.passLimit || 0;
    const passesUsed = turn.passesUsed || 0;
    const passRemaining = passLimit > 0 ? Math.max(0, passLimit - passesUsed) : Infinity;

    if (ffa && role === "giver") {
      const others = getPlayersArray(room).filter((p) => p.uid !== turn.clueGiverId);
      els.mpFfaPlayers.innerHTML = "";
      if (others.length === 0) {
        const soloBtn = document.createElement("button");
        soloBtn.type = "button";
        soloBtn.className = "ffa-winner-btn";
        soloBtn.textContent = "✅ 정답! (+1점 · 혼자 연습)";
        soloBtn.addEventListener("click", () => awardFfaPointAndAdvance(mp.uid));
        els.mpFfaPlayers.appendChild(soloBtn);
      } else {
        others.forEach((p, idx) => {
          const col = p.color || PLAYER_COLORS[idx % PLAYER_COLORS.length];
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ffa-winner-btn";
          btn.innerHTML = `<span class="team-dot" style="background:${col}; color:${col}; width:10px; height:10px;"></span><span>${escapeHtml(p.name)}</span>`;
          btn.addEventListener("click", () => awardFfaPointAndAdvance(p.uid));
          els.mpFfaPlayers.appendChild(btn);
        });
      }
      els.mpFfaPassLabel.textContent =
        passLimit > 0 ? `⏭️ 패스 (${passRemaining}/${passLimit})` : "⏭️ 패스";
      els.btnMpFfaPass.disabled = passRemaining === 0;
    }

    if (passLimit > 0) {
      els.mpPassSub.textContent = `남음 ${passRemaining}/${passLimit}`;
      els.btnMpPass.disabled = passRemaining === 0;
    } else {
      els.mpPassSub.textContent = "무제한";
      els.btnMpPass.disabled = false;
    }

    els.mpTabooSub.textContent =
      room.settings.tabooPenalty === -1
        ? "금지어를 말하면 즉시 누르세요 (-1점)"
        : "금지어를 말하면 즉시 누르세요 (감점 없음)";

    // Pause overlay
    const isPaused = turn.pausedRemaining !== null && turn.pausedRemaining !== undefined;
    els.mpPauseOverlay.classList.toggle("hidden", !isPaused);
    els.mpPauseControls.classList.toggle("hidden", !canControlPause);

    updateMpTimerVisuals();
  }

  function ensureMpTimerRunning() {
    if (mp.timerInterval) return;
    mp.lastBeepSecond = null;
    mp.timerInterval = setInterval(updateMpTimerVisuals, 250);
  }

  function stopMpTimer() {
    if (mp.timerInterval) {
      clearInterval(mp.timerInterval);
      mp.timerInterval = null;
    }
  }

  function updateMpTimerVisuals() {
    const room = mp.roomData;
    if (!room || room.phase !== "playing" || !room.turn) return;

    const total = room.settings.turnSeconds || 60;
    let remainingSec;

    if (room.turn.pausedRemaining !== null && room.turn.pausedRemaining !== undefined) {
      remainingSec = Math.ceil(room.turn.pausedRemaining / 1000);
    } else if (room.turn.endAt) {
      const msLeft = Math.max(0, room.turn.endAt - serverNow());
      remainingSec = Math.ceil(msLeft / 1000);

      if (remainingSec > 0 && remainingSec <= 10 && mp.lastBeepSecond !== remainingSec) {
        mp.lastBeepSecond = remainingSec;
        sfx.tick(remainingSec <= 3);
      }

      if (msLeft <= 0 && (isHost(room) || getMyRole(room) === "giver")) {
        finishMpTurn();
      }
    } else {
      remainingSec = total;
    }

    const pct = Math.max(0, (remainingSec / total) * 100);
    els.mpTimerDisplay.textContent = remainingSec;
    els.mpTimerBarFill.style.width = `${pct}%`;

    const isDanger = remainingSec <= 10;
    const isWarning = !isDanger && remainingSec <= Math.min(20, Math.ceil(total * 0.3));
    els.mpHudTimer.classList.toggle("danger", isDanger);
    els.mpHudTimer.classList.toggle("warning", isWarning);
    els.mpTimerBarFill.classList.toggle("danger", isDanger);
    els.mpTimerBarFill.classList.toggle("warning", isWarning);
  }

  async function handleMpCardAction(result) {
    const room = mp.roomData;
    if (!room || room.phase !== "playing" || mp.actionBusy) return;
    if (room.turn.pausedRemaining !== null && room.turn.pausedRemaining !== undefined) return;

    if (result === "pass") {
      const limit = room.settings.passLimit || 0;
      if (limit > 0 && (room.turn.passesUsed || 0) >= limit) return;
    }

    mp.actionBusy = true;
    try {
      const currentCardId = room.turn.cardId;
      const card = WORD_BY_ID.get(currentCardId);
      let pile = Array.isArray(room.drawPile) ? room.drawPile.slice() : [];
      if (pile.length === 0) {
        pile = shuffle(getDeckWordIds(room.settings.difficulty || "All"));
      }
      const nextCardId = pile.pop();

      const prevLog = Array.isArray(room.turn.log)
        ? room.turn.log.slice()
        : room.turn.log
          ? Object.values(room.turn.log)
          : [];
      prevLog.push({ cardId: currentCardId, result, by: mp.nickname });

      let msg = "";
      if (result === "correct") msg = `✅ 정답! "${card ? card.word : ""}" (+1점)`;
      else if (result === "taboo") msg = `🚨 ${mp.nickname}님이 금지어를 적발했습니다! ("${card ? card.word : ""}")`;
      else msg = `⏭️ 패스 ("${card ? card.word : ""}")`;

      await mp.roomRef.update({
        drawPile: pile,
        "turn/cardId": nextCardId,
        "turn/log": prevLog,
        "turn/passesUsed": (room.turn.passesUsed || 0) + (result === "pass" ? 1 : 0),
        lastEvent: {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: result,
          message: msg,
        },
      });
    } finally {
      setTimeout(() => {
        mp.actionBusy = false;
      }, 220);
    }
  }

  async function toggleMpPause(pause) {
    const room = mp.roomData;
    if (!room || room.phase !== "playing") return;
    if (pause) {
      const msLeft = Math.max(1000, (room.turn.endAt || serverNow()) - serverNow());
      await mp.roomRef.update({
        "turn/pausedRemaining": msLeft,
        "turn/endAt": null,
      });
    } else {
      const msLeft = room.turn.pausedRemaining || 10000;
      await mp.roomRef.update({
        "turn/endAt": serverNow() + msLeft,
        "turn/pausedRemaining": null,
      });
    }
  }

  async function awardFfaPointAndAdvance(winnerUid) {
    const room = mp.roomData;
    if (!room || room.phase !== "playing" || mp.actionBusy) return;
    mp.actionBusy = true;
    try {
      const card = WORD_BY_ID.get(room.turn.cardId);
      const winner = room.players && room.players[winnerUid];
      const winnerName = winner ? winner.name : "참가자";
      const newScore = ((winner && winner.score) || 0) + 1;
      const newGuessed = ((winner && winner.stats && winner.stats.guessed) || 0) + 1;

      const updates = {
        [`players/${winnerUid}/score`]: newScore,
        [`players/${winnerUid}/stats/guessed`]: newGuessed,
        lastEvent: {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "correct",
          message: `🎉 ${winnerName}님이 "${card ? card.word : ""}" 정답! (+1점)`,
        },
        lastTurnBanner: {
          type: "win",
          text: `🎉 ${winnerName}님이 "${card ? card.word : ""}" 정답! (+1점)`,
        },
      };

      await advanceFfaTurnUpdates(room, updates);
    } finally {
      setTimeout(() => {
        mp.actionBusy = false;
      }, 250);
    }
  }

  async function handleMpFfaSecondary(result) {
    const room = mp.roomData;
    if (!room || room.phase !== "playing" || mp.actionBusy) return;
    if (result === "pass") {
      const limit = room.settings.passLimit || 0;
      if (limit > 0 && (room.turn.passesUsed || 0) >= limit) return;
    }
    mp.actionBusy = true;
    try {
      const card = WORD_BY_ID.get(room.turn.cardId);
      let pile = Array.isArray(room.drawPile) ? room.drawPile.slice() : [];
      if (pile.length === 0) {
        pile = shuffle(getDeckWordIds(room.settings.difficulty || "All"));
      }
      const nextCardId = pile.pop();
      const giverId = room.turn.clueGiverId;
      const giver = room.players && room.players[giverId];
      const updates = {
        drawPile: pile,
        "turn/cardId": nextCardId,
      };

      if (result === "taboo") {
        const penalty = room.settings.tabooPenalty || 0;
        updates[`players/${giverId}/score`] = ((giver && giver.score) || 0) + penalty;
        updates[`players/${giverId}/stats/taboo`] = ((giver && giver.stats && giver.stats.taboo) || 0) + 1;
        updates.lastEvent = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "taboo",
          message: `🚨 ${giver ? giver.name : ""}님 금지어! ("${card ? card.word : ""}")`,
        };
      } else {
        updates["turn/passesUsed"] = (room.turn.passesUsed || 0) + 1;
        updates[`players/${giverId}/stats/pass`] = ((giver && giver.stats && giver.stats.pass) || 0) + 1;
        updates.lastEvent = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "pass",
          message: `⏭️ 패스 ("${card ? card.word : ""}")`,
        };
      }
      await mp.roomRef.update(updates);
    } finally {
      setTimeout(() => {
        mp.actionBusy = false;
      }, 220);
    }
  }

  async function advanceFfaTurnUpdates(room, extraUpdates = {}) {
    const order = Array.isArray(room.playerOrder) && room.playerOrder.length > 0
      ? room.playerOrder
      : getPlayersArray(room).map((p) => p.uid);
    const activeIdx = room.activePlayerIndex || 0;
    const isLastPlayer = activeIdx >= order.length - 1;
    const isFinalRound = room.settings.totalRounds > 0 && room.round >= room.settings.totalRounds;

    if (isLastPlayer && isFinalRound) {
      await mp.roomRef.update({
        ...extraUpdates,
        phase: "gameover",
        "turn/endAt": null,
        "turn/pausedRemaining": null,
      });
      return;
    }

    const nextIdx = isLastPlayer ? 0 : activeIdx + 1;
    const nextRound = isLastPlayer ? room.round + 1 : room.round;
    const nextUid = order[nextIdx];
    const nextPlayer = (room.players && room.players[nextUid]) || getPlayersArray(room)[0];

    await mp.roomRef.update({
      ...extraUpdates,
      phase: "ready",
      round: nextRound,
      activePlayerIndex: nextIdx,
      turn: {
        teamId: null,
        clueGiverId: nextPlayer.uid,
        clueGiverName: nextPlayer.name,
        baseScore: 0,
        passesUsed: 0,
        cardId: null,
        endAt: null,
        pausedRemaining: null,
        log: [],
      },
    });
  }

  async function finishMpTurn() {
    const room = mp.roomData;
    if (!room || room.phase !== "playing") return;

    if (isFfa(room)) {
      const card = WORD_BY_ID.get(room.turn.cardId);
      await advanceFfaTurnUpdates(room, {
        lastTurnBanner: {
          type: "timeout",
          text: `⏰ 시간 초과! 정답: "${card ? card.word : ""}"`,
        },
      });
      return;
    }

    const teamId = room.turn.teamId;
    const newScore = (room.turn.baseScore || 0) + computeMpTurnDelta(room);

    await mp.roomRef.update({
      phase: "summary",
      "turn/endAt": null,
      "turn/pausedRemaining": null,
      [`teams/${teamId}/score`]: newScore,
    });
  }

  // ==================== SUMMARY SCREEN ====================
  function renderSummary(room) {
    const turn = room.turn;
    const team = room.teams[turn.teamId];
    const delta = computeMpTurnDelta(room);
    const canEdit = isHost(room) || turn.clueGiverId === mp.uid;

    els.mpSummaryTitle.textContent = `${team.name} (${turn.clueGiverName}) 턴 종료`;
    els.mpSummaryDelta.textContent = `${delta > 0 ? "+" : ""}${delta}점`;
    els.mpSummaryDelta.className = `turn-delta ${
      delta > 0 ? "positive" : delta < 0 ? "negative" : "neutral"
    }`;
    els.mpSummaryEditHint.classList.toggle("hidden", !canEdit);

    const log = Array.isArray(turn.log) ? turn.log : turn.log ? Object.values(turn.log) : [];
    if (log.length === 0) {
      els.mpSummaryList.innerHTML = `<p class="muted" style="text-align:center; margin:16px 0;">이번 턴에 완료된 카드가 없습니다.</p>`;
    } else {
      els.mpSummaryList.innerHTML = "";
      const labelMap = {
        correct: "✅ 정답 (+1)",
        taboo: room.settings.tabooPenalty === -1 ? "🚨 금지어 (-1)" : "🚨 금지어 (0)",
        pass: "⏭️ 패스 (0)",
      };
      log.forEach((entry, idx) => {
        const card = WORD_BY_ID.get(entry.cardId);
        const row = document.createElement("div");
        row.className = "summary-item";
        row.innerHTML = `
          <div class="summary-item-word">
            <strong>${escapeHtml(card ? card.word : "")}</strong>
            <small>${escapeHtml(card ? card.category : "")} · ${card ? card.difficulty : ""}</small>
          </div>
          <button class="status-toggle-btn ${entry.result}" type="button" ${canEdit ? "" : "disabled"}>
            ${labelMap[entry.result] || ""}
          </button>
        `;
        if (canEdit) {
          row.querySelector(".status-toggle-btn").addEventListener("click", async () => {
            const order = ["correct", "taboo", "pass"];
            const nextRes = order[(order.indexOf(entry.result) + 1) % order.length];
            const updatedLog = log.slice();
            updatedLog[idx] = { ...entry, result: nextRes };
            const newDelta = updatedLog.reduce((acc, it) => {
              if (it.result === "correct") return acc + 1;
              if (it.result === "taboo") return acc + (room.settings.tabooPenalty || 0);
              return acc;
            }, 0);
            await mp.roomRef.update({
              "turn/log": updatedLog,
              [`teams/${turn.teamId}/score`]: (turn.baseScore || 0) + newDelta,
            });
          });
        }
        els.mpSummaryList.appendChild(row);
      });
    }

    renderMpScoreboard(els.mpSummaryScoreboard, room, turn.teamId);

    const host = isHost(room);
    els.btnMpNextTurn.classList.toggle("hidden", !host);
    els.btnMpFinishNow.classList.toggle("hidden", !host);
    els.mpSummaryWait.classList.toggle("hidden", host);

    if (host) {
      const teams = getTeamsArray(room);
      const isLastTeam = room.activeTeamOrder >= teams.length - 1;
      const isFinalRound = room.settings.totalRounds > 0 && room.round >= room.settings.totalRounds;
      if (isLastTeam && isFinalRound) {
        els.btnMpNextTurn.textContent = "🏆 최종 결과 보기";
      } else {
        const nextTeam = teams[(room.activeTeamOrder + 1) % teams.length];
        els.btnMpNextTurn.textContent = `다음 차례: ${nextTeam.name} →`;
      }
    }
  }

  async function hostAdvanceFromSummary(forceFinish = false) {
    const room = mp.roomData;
    if (!room || !isHost(room)) return;

    const turn = room.turn;
    const team = room.teams[turn.teamId];
    const log = Array.isArray(turn.log) ? turn.log : turn.log ? Object.values(turn.log) : [];

    const stats = { ...(team.stats || { correct: 0, taboo: 0, pass: 0 }) };
    log.forEach((item) => {
      if (item.result === "correct") stats.correct += 1;
      else if (item.result === "taboo") stats.taboo += 1;
      else if (item.result === "pass") stats.pass += 1;
    });

    const teams = getTeamsArray(room);
    const isLastTeam = room.activeTeamOrder >= teams.length - 1;
    const isFinalRound = room.settings.totalRounds > 0 && room.round >= room.settings.totalRounds;

    if (forceFinish || (isLastTeam && isFinalRound)) {
      await mp.roomRef.update({
        [`teams/${team.id}/stats`]: stats,
        phase: "gameover",
      });
      return;
    }

    const nextOrder = isLastTeam ? 0 : room.activeTeamOrder + 1;
    const nextRound = isLastTeam ? room.round + 1 : room.round;
    const nextTeam = teams[nextOrder];
    const nextTeamMembers = getPlayersArray(room).filter((p) => p.teamId === nextTeam.id);

    // Advance clue giver cursor for the team that just finished
    const updatedPrevCursor = (team.cursor || 0) + 1;
    const nextCursor = nextTeam.id === team.id ? updatedPrevCursor : nextTeam.cursor || 0;
    const nextGiver =
      nextTeamMembers.length > 0
        ? nextTeamMembers[nextCursor % nextTeamMembers.length]
        : { uid: room.hostId, name: "방장" };

    await mp.roomRef.update({
      [`teams/${team.id}/stats`]: stats,
      [`teams/${team.id}/cursor`]: updatedPrevCursor,
      phase: "ready",
      round: nextRound,
      activeTeamOrder: nextOrder,
      turn: {
        teamId: nextTeam.id,
        clueGiverId: nextGiver.uid,
        clueGiverName: nextGiver.name,
        baseScore: nextTeam.score || 0,
        passesUsed: 0,
        cardId: null,
        endAt: null,
        pausedRemaining: null,
        log: [],
      },
    });
  }

  // ==================== GAME OVER SCREEN ====================
  function renderGameOver(room) {
    const ffa = isFfa(room);
    const sorted = ffa
      ? getPlayersArray(room).sort((a, b) => (b.score || 0) - (a.score || 0))
      : getTeamsArray(room).sort((a, b) => (b.score || 0) - (a.score || 0));
    const topScore = sorted[0] ? sorted[0].score || 0 : 0;
    const winners = sorted.filter((t) => (t.score || 0) === topScore);

    if (sorted.length === 1) {
      els.mpWinnerHeadline.textContent = `${sorted[0].name}: ${topScore}점!`;
      els.mpWinnerSubtext.textContent = "멀티플레이 게임이 완료되었습니다.";
    } else if (winners.length > 1) {
      els.mpWinnerHeadline.textContent = `무승부! (${winners.map((w) => w.name).join(" · ")})`;
      els.mpWinnerSubtext.textContent = `모두 ${topScore}점으로 동점을 기록했어요!`;
    } else {
      els.mpWinnerHeadline.textContent = `${winners[0].name} 우승!`;
      els.mpWinnerSubtext.textContent = `${topScore}점으로 최종 승리를 거두었습니다!`;
    }

    const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣"];
    els.mpFinalStandings.innerHTML = sorted
      .map((t, idx) => {
        const st = t.stats || { correct: 0, guessed: 0, taboo: 0, pass: 0 };
        const col = t.color || PLAYER_COLORS[idx % PLAYER_COLORS.length];
        const statText = ffa
          ? `정답 ${st.guessed || 0} · 금지어 ${st.taboo || 0} · 패스 ${st.pass || 0}`
          : `정답 ${st.correct || 0} · 금지어 ${st.taboo || 0} · 패스 ${st.pass || 0}`;
        return `
          <div class="standing-row ${idx === 0 ? "rank-1" : ""}">
            <div class="standing-left">
              <span class="rank-medal">${medals[idx] || idx + 1}</span>
              <span class="team-dot" style="background:${col}; color:${col};"></span>
              <div class="standing-meta">
                <strong>${escapeHtml(t.name)}</strong>
                <small>${statText}</small>
              </div>
            </div>
            <div class="standing-score">${t.score || 0}<small style="font-size:0.8rem; color:var(--text-muted); margin-left:3px;">점</small></div>
          </div>`;
      })
      .join("");

    els.btnMpRematch.classList.toggle("hidden", !isHost(room));
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Mode switcher
    els.tabModeMp.addEventListener("click", () => {
      els.tabModeMp.classList.add("active");
      els.tabModeLocal.classList.remove("active");
      els.tabModeMp.setAttribute("aria-selected", "true");
      els.tabModeLocal.setAttribute("aria-selected", "false");
      els.mpEntryView.classList.remove("hidden");
      els.localSetupView.classList.add("hidden");
    });

    els.tabModeLocal.addEventListener("click", () => {
      els.tabModeLocal.classList.add("active");
      els.tabModeMp.classList.remove("active");
      els.tabModeLocal.setAttribute("aria-selected", "true");
      els.tabModeMp.setAttribute("aria-selected", "false");
      els.localSetupView.classList.remove("hidden");
      els.mpEntryView.classList.add("hidden");
    });

    // Firebase modal
    els.btnOpenFbModal.addEventListener("click", () => {
      const cfg = getActiveFirebaseConfig();
      els.fbConfigInput.value = cfg ? JSON.stringify(cfg, null, 2) : "";
      els.fbConfigError.textContent = "";
      els.modalFirebase.classList.remove("hidden");
    });

    els.modalFirebase.addEventListener("click", (e) => {
      if (e.target === els.modalFirebase) els.modalFirebase.classList.add("hidden");
    });

    els.btnFbSave.addEventListener("click", () => {
      els.fbConfigError.textContent = "";
      try {
        const parsed = parseFirebaseConfigInput(els.fbConfigInput.value);
        localStorage.setItem(LS_FB_KEY, JSON.stringify(parsed));
        if (initFirebase()) {
          els.modalFirebase.classList.add("hidden");
        }
      } catch (err) {
        els.fbConfigError.textContent = err.message;
      }
    });

    els.btnFbClear.addEventListener("click", () => {
      localStorage.removeItem(LS_FB_KEY);
      els.fbConfigInput.value = "";
      initFirebase();
    });

    // Entry format selector (팀전 / 개인전)
    if (els.mpEntryFormat) {
      els.mpEntryFormat.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          els.mpEntryFormat.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
        });
      });
    }

    // Create / Join
    els.btnMpCreate.addEventListener("click", createRoom);
    els.btnMpJoin.addEventListener("click", () => joinRoom());
    els.mpRoomCodeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") joinRoom();
    });

    // Lobby controls
    els.btnMpCopyLink.addEventListener("click", async () => {
      if (!mp.roomCode) return;
      const url = new URL(window.location.href);
      url.searchParams.set("room", mp.roomCode);
      try {
        await navigator.clipboard.writeText(url.toString());
        els.btnMpCopyLink.textContent = "✅ 링크 복사됨!";
        setTimeout(() => {
          els.btnMpCopyLink.textContent = "🔗 초대 링크 복사";
        }, 1800);
      } catch (_) {
        prompt("아래 초대 링크를 복사해 친구에게 보내세요:", url.toString());
      }
    });

    els.btnMpLeave.addEventListener("click", () => leaveRoom(false));

    els.btnMpAddTeam.addEventListener("click", () => {
      const room = mp.roomData;
      if (!room || !isHost(room)) return;
      const teams = getTeamsArray(room);
      if (teams.length >= 4) return;
      const idx = teams.length;
      const id = `team_${idx}`;
      mp.roomRef.child(`teams/${id}`).set({
        id,
        order: idx,
        name: `Team ${String.fromCharCode(65 + idx)}`,
        color: TEAM_COLORS[idx % TEAM_COLORS.length],
        score: 0,
        cursor: 0,
        stats: { correct: 0, taboo: 0, pass: 0 },
      });
    });

    document.querySelectorAll("[data-mp-setting]").forEach((group) => {
      const key = group.dataset.mpSetting;
      group.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!mp.roomRef || !isHost()) return;
          const raw = btn.dataset.value;
          const val = key === "difficulty" || key === "gameFormat" ? raw : Number(raw);
          mp.roomRef.child(`settings/${key}`).set(val);
        });
      });
    });

    els.btnMpStartGame.addEventListener("click", hostStartMatch);

    // Ready
    els.btnMpBeginTurn.addEventListener("click", beginMpTurn);
    els.btnMpReadyEnd.addEventListener("click", () => {
      if (mp.roomRef && isHost()) mp.roomRef.child("phase").set("gameover");
    });

    // Active Play
    els.btnMpCorrect.addEventListener("click", () => handleMpCardAction("correct"));
    els.btnMpPass.addEventListener("click", () => handleMpCardAction("pass"));
    els.btnMpTaboo.addEventListener("click", () => handleMpCardAction("taboo"));
    els.btnMpFfaTaboo.addEventListener("click", () => handleMpFfaSecondary("taboo"));
    els.btnMpFfaPass.addEventListener("click", () => handleMpFfaSecondary("pass"));
    els.btnMpPause.addEventListener("click", () => toggleMpPause(true));
    els.btnMpResume.addEventListener("click", () => toggleMpPause(false));
    els.btnMpEndTurn.addEventListener("click", finishMpTurn);

    // Summary
    els.btnMpNextTurn.addEventListener("click", () => hostAdvanceFromSummary(false));
    els.btnMpFinishNow.addEventListener("click", () => hostAdvanceFromSummary(true));

    // Game Over
    els.btnMpRematch.addEventListener("click", () => {
      if (mp.roomRef && isHost()) mp.roomRef.child("phase").set("lobby");
    });
    els.btnMpGameoverLeave.addEventListener("click", () => leaveRoom(false));
  }

  // ==================== INIT ====================
  function init() {
    els.mpNickname.value = mp.nickname;
    initFirebase();
    bindEvents();

    // Auto-fill room code if opened via invite link (?room=XXXX)
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get("room");
      if (roomParam) {
        els.mpRoomCodeInput.value = roomParam.trim().toUpperCase();
        els.mpNickname.focus();
      }
    } catch (_) {}
  }

  init();
})();
