(() => {
  "use strict";

  const ALL_WORDS = Array.isArray(window.TABOO_WORDS) ? window.TABOO_WORDS : [];
  const TEAM_COLORS = ["#f43f5e", "#38bdf8", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6", "#fb923c"];

  // ==================== SOUND ENGINE (Web Audio API) ====================
  class SoundFX {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, duration, type = "sine", gainVal = 0.16, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    correct() {
      this.playTone(587.33, 0.12, "triangle", 0.2, 0);
      this.playTone(880, 0.22, "triangle", 0.22, 0.09);
    }

    taboo() {
      this.playTone(150, 0.32, "sawtooth", 0.22, 0);
      this.playTone(138, 0.32, "sawtooth", 0.18, 0.04);
    }

    pass() {
      this.playTone(340, 0.09, "sine", 0.12, 0);
      this.playTone(260, 0.11, "sine", 0.1, 0.07);
    }

    tick(urgent = false) {
      this.playTone(urgent ? 980 : 660, 0.055, "square", urgent ? 0.1 : 0.05, 0);
    }

    timeUp() {
      this.playTone(440, 0.18, "sawtooth", 0.2, 0);
      this.playTone(349.23, 0.18, "sawtooth", 0.2, 0.18);
      this.playTone(261.63, 0.45, "sawtooth", 0.22, 0.36);
    }

    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => this.playTone(n, 0.26, "triangle", 0.2, idx * 0.11));
    }
  }

  const sfx = new SoundFX();

  // ==================== STATE ====================
  const allCategories = [...new Set(ALL_WORDS.map((w) => w.category))].sort();

  const state = {
    screen: "setup",
    settings: {
      gameFormat: "team", // "team" | "ffa"
      turnSeconds: 60,
      totalRounds: 3, // 0 = unlimited
      passLimit: 0, // 0 = unlimited
      tabooPenalty: -1,
      difficulty: "All",
      selectedCategories: new Set(allCategories),
    },
    teams: [
      { id: 1, name: "Team A", color: TEAM_COLORS[0], score: 0, stats: { correct: 0, taboo: 0, pass: 0 } },
      { id: 2, name: "Team B", color: TEAM_COLORS[1], score: 0, stats: { correct: 0, taboo: 0, pass: 0 } },
    ],
    nextTeamId: 3,

    // Match runtime
    deckPool: [],
    drawPile: [],
    currentRound: 1,
    currentTeamIndex: 0,
    lastResultBanner: null,

    // Turn runtime
    timerId: null,
    timeLeft: 60,
    isPaused: false,
    currentCard: null,
    passesUsed: 0,
    turnLog: [], // [{ card, result: 'correct' | 'taboo' | 'pass' }]
    turnBaseScore: 0,
  };

  // ==================== DOM REFS ====================
  const $ = (id) => document.getElementById(id);

  const els = {
    globalHeader: $("global-header"),
    brandHome: $("brand-home"),
    btnOpenDeck: $("btn-open-deck"),
    btnOpenRules: $("btn-open-rules"),
    btnSoundToggle: $("btn-sound-toggle"),
    soundIcon: $("sound-icon"),

    // Setup
    localRosterTitle: $("local-roster-title"),
    localRosterHelper: $("local-roster-helper"),
    teamList: $("team-list"),
    btnAddTeam: $("btn-add-team"),
    difficultySelector: $("difficulty-selector"),
    categoryChips: $("category-chips"),
    selectedDeckCount: $("selected-deck-count"),
    btnCatAll: $("btn-cat-all"),
    btnCatNone: $("btn-cat-none"),
    btnStartGame: $("btn-start-game"),
    setupError: $("setup-error"),

    // Ready
    readyRoundPill: $("ready-round-pill"),
    readyScoreboard: $("ready-scoreboard"),
    readyLastResult: $("ready-last-result"),
    readyTeamName: $("ready-team-name"),
    readyCardsLeft: $("ready-cards-left"),
    btnBeginTurn: $("btn-begin-turn"),
    btnReadyEndGame: $("btn-ready-end-game"),

    // Play
    playTeamDot: $("play-team-dot"),
    playTeamName: $("play-team-name"),
    hudTimer: $("hud-timer"),
    timerDisplay: $("timer-display"),
    timerBarFill: $("timer-bar-fill"),
    playTurnScore: $("play-turn-score"),
    btnPause: $("btn-pause"),
    tabooCard: $("taboo-card"),
    cardDifficulty: $("card-difficulty"),
    cardCategory: $("card-category"),
    cardWord: $("card-word"),
    cardTabooList: $("card-taboo-list"),
    cardFeedbackBadge: $("card-feedback-badge"),
    localDockTeam: $("local-dock-team"),
    localDockFfa: $("local-dock-ffa"),
    localFfaPlayers: $("local-ffa-players"),
    btnLocalFfaTaboo: $("btn-local-ffa-taboo"),
    btnLocalFfaPass: $("btn-local-ffa-pass"),
    localFfaPassLabel: $("local-ffa-pass-label"),
    btnActionTaboo: $("btn-action-taboo"),
    btnActionPass: $("btn-action-pass"),
    btnActionCorrect: $("btn-action-correct"),
    tabooBtnSub: $("taboo-btn-sub"),
    passBtnSub: $("pass-btn-sub"),

    // Pause overlay
    pauseOverlay: $("pause-overlay"),
    btnResume: $("btn-resume"),
    btnEndTurnEarly: $("btn-end-turn-early"),
    btnQuitToSetup: $("btn-quit-to-setup"),

    // Summary
    summaryTitle: $("summary-title"),
    summaryTurnDelta: $("summary-turn-delta"),
    summaryCardList: $("summary-card-list"),
    summaryScoreboard: $("summary-scoreboard"),
    btnNextTurn: $("btn-next-turn"),
    btnFinishNow: $("btn-finish-now"),

    // Game over
    winnerHeadline: $("winner-headline"),
    winnerSubtext: $("winner-subtext"),
    finalStandings: $("final-standings"),
    btnPlayAgain: $("btn-play-again"),
    btnBackSetup: $("btn-back-setup"),

    // Deck Browser Modal
    modalDeck: $("modal-deck"),
    deckSearchInput: $("deck-search-input"),
    deckFilterDiff: $("deck-filter-diff"),
    deckFilterCat: $("deck-filter-cat"),
    deckBrowserStats: $("deck-browser-stats"),
    deckBrowserGrid: $("deck-browser-grid"),

    // Rules Modal
    modalRules: $("modal-rules"),

    // Confetti
    confettiCanvas: $("confetti-canvas"),
  };

  // ==================== UTILITIES ====================
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function showScreen(name) {
    state.screen = name;
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    const target = $(`screen-${name}`);
    if (target) target.classList.add("active");
    els.globalHeader.classList.toggle("hidden-in-play", name === "play" || name === "mp-play");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function getFilteredWords() {
    const { difficulty, selectedCategories } = state.settings;
    return ALL_WORDS.filter((w) => {
      const diffOk = difficulty === "All" || w.difficulty === difficulty;
      const catOk = selectedCategories.has(w.category);
      return diffOk && catOk;
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== SETUP RENDERING ====================
  function isLocalFfa() {
    return state.settings.gameFormat === "ffa";
  }

  function renderTeams() {
    const ffa = isLocalFfa();
    const maxCount = ffa ? 8 : 4;
    if (els.localRosterTitle) {
      els.localRosterTitle.textContent = ffa ? "🙋 참가자 설정 (개인전)" : "👥 팀 설정";
    }
    if (els.btnAddTeam) {
      els.btnAddTeam.textContent = ffa ? "+ 참가자 추가" : "+ 팀 추가";
    }
    if (els.localRosterHelper) {
      els.localRosterHelper.textContent = ffa
        ? "개인전: 설명자가 맞춘 참가자의 이름을 누르면 +1점이 올라가고 바로 다음 사람으로 넘어갑니다."
        : "1팀만 남기면 혼자 연습(솔로) 모드로 플레이할 수 있어요.";
    }

    els.teamList.innerHTML = "";
    state.teams.forEach((team, idx) => {
      const row = document.createElement("div");
      row.className = "team-row";
      row.innerHTML = `
        <span class="team-dot" style="background:${team.color}; color:${team.color};"></span>
        <input class="team-input" type="text" maxlength="20" value="${escapeHtml(team.name)}" aria-label="${ffa ? "참가자" : "팀"} ${idx + 1} 이름" />
        ${
          state.teams.length > 1
            ? `<button class="team-remove-btn" type="button" title="삭제">✕</button>`
            : ""
        }
      `;
      const input = row.querySelector(".team-input");
      input.addEventListener("input", (e) => {
        team.name = e.target.value;
      });
      input.addEventListener("blur", () => {
        if (!team.name.trim()) {
          team.name = ffa ? `플레이어 ${idx + 1}` : `Team ${String.fromCharCode(65 + idx)}`;
          input.value = team.name;
        }
      });

      const removeBtn = row.querySelector(".team-remove-btn");
      if (removeBtn) {
        removeBtn.addEventListener("click", () => {
          state.teams.splice(idx, 1);
          renderTeams();
        });
      }
      els.teamList.appendChild(row);
    });

    els.btnAddTeam.disabled = state.teams.length >= maxCount;
  }

  function renderCategoryChips() {
    const diff = state.settings.difficulty;
    els.categoryChips.innerHTML = "";

    allCategories.forEach((cat) => {
      const countInDiff = ALL_WORDS.filter(
        (w) => w.category === cat && (diff === "All" || w.difficulty === diff)
      ).length;

      const chip = document.createElement("button");
      chip.type = "button";
      const isSelected = state.settings.selectedCategories.has(cat);
      chip.className = `cat-chip${isSelected ? " selected" : ""}${countInDiff === 0 ? " empty-in-diff" : ""}`;
      chip.innerHTML = `
        <span>${escapeHtml(cat)}</span>
        <span class="chip-count">${countInDiff}</span>
      `;
      chip.addEventListener("click", () => {
        if (state.settings.selectedCategories.has(cat)) {
          state.settings.selectedCategories.delete(cat);
        } else {
          state.settings.selectedCategories.add(cat);
        }
        renderCategoryChips();
        updateDeckCount();
      });
      els.categoryChips.appendChild(chip);
    });
  }

  function updateDeckCount() {
    const count = getFilteredWords().length;
    els.selectedDeckCount.textContent = `${count}장 선택됨`;
    els.selectedDeckCount.style.background =
      count > 0 ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.2)";
    els.selectedDeckCount.style.color = count > 0 ? "#6ee7b7" : "#fda4af";
    els.setupError.textContent = "";
  }

  // ==================== SCOREBOARD HELPER ====================
  function renderScoreboard(container, highlightIndex = -1) {
    container.innerHTML = "";
    state.teams.forEach((team, idx) => {
      const tile = document.createElement("div");
      tile.className = `score-tile${idx === highlightIndex ? " active-turn" : ""}`;
      tile.style.setProperty("--tile-color", team.color);
      tile.innerHTML = `
        <div class="score-tile-name">
          <span class="team-dot" style="background:${team.color}; color:${team.color}; width:10px; height:10px;"></span>
          <span>${escapeHtml(team.name)}</span>
        </div>
        <div class="score-tile-val">${team.score}</div>
      `;
      container.appendChild(tile);
    });
  }

  // ==================== GAME FLOW ====================
  function startNewMatch() {
    const filtered = getFilteredWords();
    if (filtered.length === 0) {
      els.setupError.textContent = "최소 1개 이상의 카드가 선택되도록 난이도와 카테고리를 골라주세요!";
      return;
    }

    // Normalize team names & reset scores
    state.teams.forEach((t, idx) => {
      t.name = t.name.trim() || `Team ${String.fromCharCode(65 + idx)}`;
      t.score = 0;
      t.stats = { correct: 0, taboo: 0, pass: 0 };
    });

    state.deckPool = filtered;
    state.drawPile = shuffle(filtered);
    state.currentRound = 1;
    state.currentTeamIndex = 0;
    state.lastResultBanner = null;

    openReadyScreen();
  }

  function openReadyScreen() {
    const team = state.teams[state.currentTeamIndex];
    const totalR = state.settings.totalRounds;
    els.readyRoundPill.textContent =
      totalR > 0 ? `ROUND ${state.currentRound} / ${totalR}` : `ROUND ${state.currentRound} (무제한)`;

    renderScoreboard(els.readyScoreboard, state.currentTeamIndex);

    if (els.readyLastResult) {
      if (state.lastResultBanner && state.lastResultBanner.text) {
        els.readyLastResult.className = `last-result-banner ${state.lastResultBanner.type || "win"}`;
        els.readyLastResult.textContent = state.lastResultBanner.text;
        els.readyLastResult.classList.remove("hidden");
      } else {
        els.readyLastResult.classList.add("hidden");
      }
    }

    els.readyTeamName.textContent = team.name;
    els.readyTeamName.style.color = team.color;
    els.readyCardsLeft.textContent = state.drawPile.length;

    showScreen("ready");
  }

  function drawNextCard() {
    if (state.drawPile.length === 0) {
      state.drawPile = shuffle(state.deckPool);
    }
    return state.drawPile.pop();
  }

  function beginTurn() {
    sfx.ensureContext();
    const team = state.teams[state.currentTeamIndex];

    state.timeLeft = state.settings.turnSeconds;
    state.isPaused = false;
    state.passesUsed = 0;
    state.turnLog = [];
    state.turnBaseScore = team.score;
    state.currentCard = drawNextCard();

    els.playTeamDot.style.background = team.color;
    els.playTeamDot.style.color = team.color;
    els.playTeamName.textContent = team.name;
    els.pauseOverlay.classList.add("hidden");

    els.tabooBtnSub.textContent =
      state.settings.tabooPenalty === -1 ? "-1점 · ←" : "0점 · ←";

    const ffa = isLocalFfa();
    els.localDockTeam.classList.toggle("hidden", ffa);
    els.localDockFfa.classList.toggle("hidden", !ffa);

    if (ffa) {
      renderLocalFfaButtons();
    }

    updatePlayHUD();
    renderCurrentCard();
    showScreen("play");
    startTimer();
  }

  function renderLocalFfaButtons() {
    els.localFfaPlayers.innerHTML = "";
    const others = state.teams.filter((_, idx) => idx !== state.currentTeamIndex);
    if (others.length === 0) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ffa-winner-btn";
      btn.textContent = "✅ 정답! (+1점 · 혼자 연습)";
      btn.addEventListener("click", () => awardLocalFfaPointAndAdvance(state.currentTeamIndex));
      els.localFfaPlayers.appendChild(btn);
      return;
    }
    state.teams.forEach((p, idx) => {
      if (idx === state.currentTeamIndex) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ffa-winner-btn";
      btn.innerHTML = `<span class="team-dot" style="background:${p.color}; color:${p.color}; width:10px; height:10px;"></span><span>${escapeHtml(p.name)}</span>`;
      btn.addEventListener("click", () => awardLocalFfaPointAndAdvance(idx));
      els.localFfaPlayers.appendChild(btn);
    });
  }

  function awardLocalFfaPointAndAdvance(winnerIdx) {
    if (state.screen !== "play" || state.isPaused || !state.currentCard) return;
    stopTimer();
    sfx.correct();

    const winner = state.teams[winnerIdx];
    const word = state.currentCard.word;
    winner.score += 1;
    winner.stats.correct += 1;
    state.lastResultBanner = {
      type: "win",
      text: `🎉 ${winner.name}님이 "${word}" 정답! (+1점)`,
    };
    advanceLocalFfaTurn();
  }

  function handleLocalFfaSecondary(result) {
    if (state.screen !== "play" || state.isPaused || !state.currentCard) return;
    const giver = state.teams[state.currentTeamIndex];

    if (result === "pass") {
      if (state.settings.passLimit > 0 && state.passesUsed >= state.settings.passLimit) return;
      state.passesUsed += 1;
      giver.stats.pass += 1;
      sfx.pass();
      flashFeedback("pass", "PASS ⏭️");
    } else if (result === "taboo") {
      giver.score += state.settings.tabooPenalty;
      giver.stats.taboo += 1;
      sfx.taboo();
      flashFeedback("taboo", state.settings.tabooPenalty === -1 ? "-1 금지어! 🚨" : "금지어! 🚨");
    }

    state.currentCard = drawNextCard();
    updatePlayHUD();
    renderCurrentCard(`anim-${result}`);
  }

  function advanceLocalFfaTurn() {
    const isLastPlayer = state.currentTeamIndex >= state.teams.length - 1;
    const isFinalRound =
      state.settings.totalRounds > 0 && state.currentRound >= state.settings.totalRounds;

    if (isLastPlayer && isFinalRound) {
      openGameOverScreen();
      return;
    }

    if (isLastPlayer) {
      state.currentRound += 1;
      state.currentTeamIndex = 0;
    } else {
      state.currentTeamIndex += 1;
    }
    openReadyScreen();
  }

  function startTimer() {
    stopTimer();
    updateTimerUI();
    state.timerId = setInterval(() => {
      if (state.isPaused) return;
      state.timeLeft -= 1;
      updateTimerUI();

      if (state.timeLeft > 0 && state.timeLeft <= 10) {
        sfx.tick(state.timeLeft <= 3);
      }

      if (state.timeLeft <= 0) {
        stopTimer();
        sfx.timeUp();
        finishTurn();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateTimerUI() {
    const total = state.settings.turnSeconds;
    const pct = Math.max(0, (state.timeLeft / total) * 100);
    els.timerDisplay.textContent = state.timeLeft;
    els.timerBarFill.style.width = `${pct}%`;

    const isDanger = state.timeLeft <= 10;
    const isWarning = !isDanger && state.timeLeft <= Math.min(20, Math.ceil(total * 0.3));

    els.hudTimer.classList.toggle("danger", isDanger);
    els.hudTimer.classList.toggle("warning", isWarning);
    els.timerBarFill.classList.toggle("danger", isDanger);
    els.timerBarFill.classList.toggle("warning", isWarning);
  }

  function computeTurnDelta() {
    return state.turnLog.reduce((acc, item) => {
      if (item.result === "correct") return acc + 1;
      if (item.result === "taboo") return acc + state.settings.tabooPenalty;
      return acc;
    }, 0);
  }

  function updatePlayHUD() {
    if (isLocalFfa()) {
      const giver = state.teams[state.currentTeamIndex];
      els.playTurnScore.textContent = `${giver.score}`;
    } else {
      const delta = computeTurnDelta();
      els.playTurnScore.textContent = delta > 0 ? `+${delta}` : `${delta}`;
    }

    const limit = state.settings.passLimit;
    if (limit > 0) {
      const rem = Math.max(0, limit - state.passesUsed);
      els.passBtnSub.textContent = `남음 ${rem}/${limit} · ↓`;
      els.btnActionPass.disabled = rem === 0;
      els.localFfaPassLabel.textContent = `⏭️ 패스 (${rem}/${limit})`;
      els.btnLocalFfaPass.disabled = rem === 0;
    } else {
      els.passBtnSub.textContent = "무제한 · ↓";
      els.btnActionPass.disabled = false;
      els.localFfaPassLabel.textContent = "⏭️ 패스";
      els.btnLocalFfaPass.disabled = false;
    }
  }

  function renderCurrentCard(animClass = "") {
    const card = state.currentCard;
    if (!card) return;

    els.cardDifficulty.textContent = card.difficulty;
    els.cardDifficulty.className = `diff-tag ${card.difficulty.toLowerCase()}`;
    els.cardCategory.textContent = card.category;
    els.cardWord.textContent = card.word;

    els.cardTabooList.innerHTML = card.taboo
      .map((t) => `<li>${escapeHtml(t)}</li>`)
      .join("");

    els.tabooCard.classList.remove("anim-correct", "anim-taboo", "anim-pass");
    if (animClass) {
      void els.tabooCard.offsetWidth; // trigger reflow
      els.tabooCard.classList.add(animClass);
    }
  }

  let feedbackTimer = null;
  function flashFeedback(type, text) {
    clearTimeout(feedbackTimer);
    els.cardFeedbackBadge.className = `feedback-badge ${type} show`;
    els.cardFeedbackBadge.textContent = text;
    feedbackTimer = setTimeout(() => {
      els.cardFeedbackBadge.classList.remove("show");
    }, 420);
  }

  function handleCardAction(result) {
    if (state.screen !== "play" || state.isPaused || !state.currentCard) return;

    if (result === "pass") {
      if (state.settings.passLimit > 0 && state.passesUsed >= state.settings.passLimit) {
        return;
      }
      state.passesUsed += 1;
      sfx.pass();
      flashFeedback("pass", "PASS ⏭️");
    } else if (result === "correct") {
      sfx.correct();
      flashFeedback("correct", "+1 정답! ✅");
    } else if (result === "taboo") {
      sfx.taboo();
      flashFeedback("taboo", state.settings.tabooPenalty === -1 ? "-1 금지어! 🚨" : "금지어! 🚨");
    }

    state.turnLog.push({ card: state.currentCard, result });
    state.currentCard = drawNextCard();
    updatePlayHUD();
    renderCurrentCard(`anim-${result}`);
  }

  function setPaused(paused) {
    if (state.screen !== "play") return;
    state.isPaused = paused;
    els.pauseOverlay.classList.toggle("hidden", !paused);
  }

  function finishTurn() {
    stopTimer();
    state.isPaused = false;
    els.pauseOverlay.classList.add("hidden");

    if (isLocalFfa()) {
      const word = state.currentCard ? state.currentCard.word : "";
      state.lastResultBanner = {
        type: "timeout",
        text: `⏰ 시간 초과! 정답: "${word}"`,
      };
      advanceLocalFfaTurn();
      return;
    }

    applyTurnScoresToCurrentTeam();
    renderSummaryScreen();
    showScreen("summary");
  }

  function applyTurnScoresToCurrentTeam() {
    const team = state.teams[state.currentTeamIndex];
    team.score = state.turnBaseScore + computeTurnDelta();
  }

  function renderSummaryScreen() {
    const team = state.teams[state.currentTeamIndex];
    const delta = computeTurnDelta();

    els.summaryTitle.textContent = `${team.name} 턴 종료`;
    els.summaryTurnDelta.textContent = `${delta > 0 ? "+" : ""}${delta}점`;
    els.summaryTurnDelta.className = `turn-delta ${
      delta > 0 ? "positive" : delta < 0 ? "negative" : "neutral"
    }`;

    if (state.turnLog.length === 0) {
      els.summaryCardList.innerHTML = `<p class="muted" style="text-align:center; margin:16px 0;">이번 턴에 완료된 카드가 없습니다.</p>`;
    } else {
      els.summaryCardList.innerHTML = "";
      state.turnLog.forEach((entry) => {
        const row = document.createElement("div");
        row.className = "summary-item";
        const labelMap = {
          correct: "✅ 정답 (+1)",
          taboo: state.settings.tabooPenalty === -1 ? "🚨 금지어 (-1)" : "🚨 금지어 (0)",
          pass: "⏭️ 패스 (0)",
        };
        row.innerHTML = `
          <div class="summary-item-word">
            <strong>${escapeHtml(entry.card.word)}</strong>
            <small>${escapeHtml(entry.card.category)} · ${entry.card.difficulty}</small>
          </div>
          <button class="status-toggle-btn ${entry.result}" type="button" title="클릭하여 상태 변경">
            ${labelMap[entry.result]}
          </button>
        `;
        row.querySelector(".status-toggle-btn").addEventListener("click", () => {
          const order = ["correct", "taboo", "pass"];
          entry.result = order[(order.indexOf(entry.result) + 1) % order.length];
          applyTurnScoresToCurrentTeam();
          renderSummaryScreen();
        });
        els.summaryCardList.appendChild(row);
      });
    }

    renderScoreboard(els.summaryScoreboard, state.currentTeamIndex);

    const isLastTeamInRound = state.currentTeamIndex === state.teams.length - 1;
    const isFinalRound =
      state.settings.totalRounds > 0 && state.currentRound >= state.settings.totalRounds;

    if (isLastTeamInRound && isFinalRound) {
      els.btnNextTurn.textContent = "🏆 최종 결과 보기";
    } else {
      const nextTeam = state.teams[(state.currentTeamIndex + 1) % state.teams.length];
      els.btnNextTurn.textContent = `다음 차례: ${nextTeam.name} →`;
    }
  }

  function commitTurnStatsAndAdvance() {
    const team = state.teams[state.currentTeamIndex];
    state.turnLog.forEach((item) => {
      if (item.result === "correct") team.stats.correct += 1;
      else if (item.result === "taboo") team.stats.taboo += 1;
      else if (item.result === "pass") team.stats.pass += 1;
    });

    const isLastTeamInRound = state.currentTeamIndex === state.teams.length - 1;
    const isFinalRound =
      state.settings.totalRounds > 0 && state.currentRound >= state.settings.totalRounds;

    if (isLastTeamInRound && isFinalRound) {
      openGameOverScreen();
      return;
    }

    if (isLastTeamInRound) {
      state.currentRound += 1;
      state.currentTeamIndex = 0;
    } else {
      state.currentTeamIndex += 1;
    }
    openReadyScreen();
  }

  function openGameOverScreen() {
    stopTimer();
    const sorted = state.teams.slice().sort((a, b) => b.score - a.score);
    const topScore = sorted[0].score;
    const winners = sorted.filter((t) => t.score === topScore);

    if (state.teams.length === 1) {
      els.winnerHeadline.textContent = `${sorted[0].name}: ${topScore}점!`;
      els.winnerSubtext.textContent = "솔로 연습 라운드가 완료되었습니다.";
    } else if (winners.length > 1) {
      els.winnerHeadline.textContent = `무승부! (${winners.map((w) => w.name).join(" · ")})`;
      els.winnerSubtext.textContent = `모두 ${topScore}점으로 동점을 기록했어요!`;
    } else {
      els.winnerHeadline.textContent = `${winners[0].name} 우승!`;
      els.winnerSubtext.textContent = `${topScore}점으로 최종 승리를 거두었습니다!`;
    }

    const medals = ["🥇", "🥈", "🥉", "4️⃣"];
    els.finalStandings.innerHTML = sorted
      .map(
        (t, idx) => `
        <div class="standing-row ${idx === 0 ? "rank-1" : ""}">
          <div class="standing-left">
            <span class="rank-medal">${medals[idx] || idx + 1}</span>
            <span class="team-dot" style="background:${t.color}; color:${t.color};"></span>
            <div class="standing-meta">
              <strong>${escapeHtml(t.name)}</strong>
              <small>정답 ${t.stats.correct} · 금지어 ${t.stats.taboo} · 패스 ${t.stats.pass}</small>
            </div>
          </div>
          <div class="standing-score">${t.score}<small style="font-size:0.8rem; color:var(--text-muted); margin-left:3px;">점</small></div>
        </div>
      `
      )
      .join("");

    showScreen("gameover");
    sfx.fanfare();
    launchConfetti();
  }

  // ==================== CONFETTI ====================
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#f43f5e", "#f59e0b", "#10b981", "#38bdf8", "#a855f7", "#fde047"];
    const particles = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 7 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 4,
      vy: 2.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2,
    }));

    let frame = 0;
    function step() {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let active = false;
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.rot += p.vrot;
        if (p.y < canvas.height + 30) active = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (active && frame < 220) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestAnimationFrame(step);
  }

  // ==================== DECK BROWSER MODAL ====================
  function initDeckBrowserFilters() {
    allCategories.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      els.deckFilterCat.appendChild(opt);
    });
  }

  function renderDeckBrowser() {
    const q = els.deckSearchInput.value.trim().toLowerCase();
    const diff = els.deckFilterDiff.value;
    const cat = els.deckFilterCat.value;

    const matches = ALL_WORDS.filter((w) => {
      if (diff !== "All" && w.difficulty !== diff) return false;
      if (cat !== "All" && w.category !== cat) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q) ||
        w.taboo.some((t) => t.toLowerCase().includes(q))
      );
    });

    els.deckBrowserStats.textContent = `총 ${matches.length}개 카드 표시 중`;

    if (matches.length === 0) {
      els.deckBrowserGrid.innerHTML = `<p class="muted" style="grid-column:1/-1; text-align:center; padding:24px;">검색 결과가 없습니다.</p>`;
      return;
    }

    els.deckBrowserGrid.innerHTML = matches
      .map(
        (c) => `
        <div class="mini-card">
          <div class="mini-card-head">
            <div class="mini-card-meta">
              <span>#${c.id} · ${escapeHtml(c.category)}</span>
              <span class="diff-tag ${c.difficulty.toLowerCase()}">${c.difficulty}</span>
            </div>
            <div class="mini-card-word">${escapeHtml(c.word)}</div>
          </div>
          <ul class="mini-card-taboos">
            ${c.taboo.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
          </ul>
        </div>
      `
      )
      .join("");
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Header
    els.brandHome.addEventListener("click", () => {
      if (state.screen === "setup") return;
      if (confirm("진행 중인 게임을 종료하고 설정 화면으로 돌아갈까요?")) {
        stopTimer();
        showScreen("setup");
      }
    });

    els.btnOpenDeck.addEventListener("click", () => {
      els.modalDeck.classList.remove("hidden");
      renderDeckBrowser();
    });

    els.btnOpenRules.addEventListener("click", () => {
      els.modalRules.classList.remove("hidden");
    });

    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $(btn.dataset.close).classList.add("hidden");
      });
    });

    [els.modalDeck, els.modalRules].forEach((overlay) => {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) overlay.classList.add("hidden");
      });
    });

    els.btnSoundToggle.addEventListener("click", () => {
      sfx.enabled = !sfx.enabled;
      els.soundIcon.textContent = sfx.enabled ? "🔊" : "🔇";
      els.btnSoundToggle.setAttribute("aria-pressed", String(sfx.enabled));
      if (sfx.enabled) sfx.correct();
    });

    // Teams / Players
    els.btnAddTeam.addEventListener("click", () => {
      const ffa = isLocalFfa();
      const maxCount = ffa ? 8 : 4;
      if (state.teams.length >= maxCount) return;
      const idx = state.teams.length;
      state.teams.push({
        id: state.nextTeamId++,
        name: ffa ? `플레이어 ${idx + 1}` : `Team ${String.fromCharCode(65 + idx)}`,
        color: TEAM_COLORS[idx % TEAM_COLORS.length],
        score: 0,
        stats: { correct: 0, taboo: 0, pass: 0 },
      });
      renderTeams();
    });

    // Segmented settings
    document.querySelectorAll(".segmented[data-setting]").forEach((group) => {
      const key = group.dataset.setting;
      group.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          group.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          state.settings[key] = key === "gameFormat" ? btn.dataset.value : Number(btn.dataset.value);
          if (key === "gameFormat") {
            const ffa = btn.dataset.value === "ffa";
            if (ffa && state.teams.length === 2 && state.teams[0].name === "Team A" && state.teams[1].name === "Team B") {
              state.teams[0].name = "플레이어 1";
              state.teams[1].name = "플레이어 2";
              state.teams.push({
                id: state.nextTeamId++,
                name: "플레이어 3",
                color: TEAM_COLORS[2],
                score: 0,
                stats: { correct: 0, taboo: 0, pass: 0 },
              });
            } else if (!ffa && state.teams.length > 4) {
              state.teams = state.teams.slice(0, 4);
            }
            renderTeams();
          }
        });
      });
    });

    // Difficulty selector
    els.difficultySelector.querySelectorAll(".diff-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        els.difficultySelector.querySelectorAll(".diff-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.settings.difficulty = btn.dataset.diff;
        renderCategoryChips();
        updateDeckCount();
      });
    });

    els.btnCatAll.addEventListener("click", () => {
      state.settings.selectedCategories = new Set(allCategories);
      renderCategoryChips();
      updateDeckCount();
    });

    els.btnCatNone.addEventListener("click", () => {
      state.settings.selectedCategories.clear();
      renderCategoryChips();
      updateDeckCount();
    });

    els.btnStartGame.addEventListener("click", startNewMatch);

    // Ready screen
    els.btnBeginTurn.addEventListener("click", beginTurn);
    els.btnReadyEndGame.addEventListener("click", openGameOverScreen);

    // Play screen
    els.btnActionCorrect.addEventListener("click", () => handleCardAction("correct"));
    els.btnActionTaboo.addEventListener("click", () => handleCardAction("taboo"));
    els.btnActionPass.addEventListener("click", () => handleCardAction("pass"));
    els.btnLocalFfaTaboo.addEventListener("click", () => handleLocalFfaSecondary("taboo"));
    els.btnLocalFfaPass.addEventListener("click", () => handleLocalFfaSecondary("pass"));

    els.btnPause.addEventListener("click", () => setPaused(true));
    els.btnResume.addEventListener("click", () => setPaused(false));
    els.btnEndTurnEarly.addEventListener("click", finishTurn);
    els.btnQuitToSetup.addEventListener("click", () => {
      stopTimer();
      setPaused(false);
      showScreen("setup");
    });

    // Summary screen
    els.btnNextTurn.addEventListener("click", commitTurnStatsAndAdvance);
    els.btnFinishNow.addEventListener("click", () => {
      const team = state.teams[state.currentTeamIndex];
      state.turnLog.forEach((item) => {
        if (item.result === "correct") team.stats.correct += 1;
        else if (item.result === "taboo") team.stats.taboo += 1;
        else if (item.result === "pass") team.stats.pass += 1;
      });
      openGameOverScreen();
    });

    // Game over screen
    els.btnPlayAgain.addEventListener("click", startNewMatch);
    els.btnBackSetup.addEventListener("click", () => showScreen("setup"));

    // Deck browser filters
    els.deckSearchInput.addEventListener("input", renderDeckBrowser);
    els.deckFilterDiff.addEventListener("change", renderDeckBrowser);
    els.deckFilterCat.addEventListener("change", renderDeckBrowser);

    // Keyboard shortcuts during play
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!els.modalDeck.classList.contains("hidden")) {
          els.modalDeck.classList.add("hidden");
          return;
        }
        if (!els.modalRules.classList.contains("hidden")) {
          els.modalRules.classList.add("hidden");
          return;
        }
        if (state.screen === "play") {
          setPaused(!state.isPaused);
        }
        return;
      }

      if (state.screen !== "play" || state.isPaused) return;
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

      if (isLocalFfa()) {
        if (e.key === "ArrowLeft" || e.key === "Backspace") {
          e.preventDefault();
          handleLocalFfaSecondary("taboo");
        } else if (e.key === "ArrowDown" || e.key.toLowerCase() === "p") {
          e.preventDefault();
          handleLocalFfaSecondary("pass");
        }
        return;
      }

      if (e.code === "Space" || e.key === "ArrowRight") {
        e.preventDefault();
        handleCardAction("correct");
      } else if (e.key === "ArrowLeft" || e.key === "Backspace") {
        e.preventDefault();
        handleCardAction("taboo");
      } else if (e.key === "ArrowDown" || e.key.toLowerCase() === "p") {
        e.preventDefault();
        handleCardAction("pass");
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    renderTeams();
    renderCategoryChips();
    updateDeckCount();
    initDeckBrowserFilters();
    bindEvents();
  }

  // Expose shared helpers for multiplayer.js
  window.TabooShared = {
    sfx,
    showScreen,
    launchConfetti,
    escapeHtml,
    shuffle,
  };

  init();
})();
