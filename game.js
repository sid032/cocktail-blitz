/* Blitz engine — shared by Pastry Blitz & Cocktail Blitz.
   Reads window.BLITZ_CONFIG (per-game) and window.BLITZ_ITEMS (content pack). */
(function () {
  "use strict";

  var CFG = window.BLITZ_CONFIG;
  var ITEMS = window.BLITZ_ITEMS;

  // Surface a fatal init failure to the player instead of leaving a broken,
  // silent screen. Safe to call before the rest of the DOM wiring exists.
  function showFatalError(message) {
    var host = document.body || document.documentElement;
    var banner = document.getElementById("fatal-error");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "fatal-error";
      banner.setAttribute("role", "alert");
      banner.style.cssText =
        "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;" +
        "justify-content:center;padding:24px;text-align:center;background:#070b1d;" +
        "color:#fff;font:600 18px/1.5 system-ui,sans-serif;";
      host.appendChild(banner);
    }
    banner.textContent = message;
  }

  var params = new URLSearchParams(location.search);
  var RUN_SECONDS = Math.max(3, parseInt(params.get("t") || "60", 10) || 60);
  var FEEDBACK_MS = 520;          // FR-5: never block input longer than 600ms
  var COUNTDOWN_TICK_MS = 640;    // FR-1: 3-2-1 in under 2s
  var PRELOAD_READY_COUNT = 24;   // enough for any first run before Play unlocks
  var BOARD_SIZE = 10;

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- storage (private browsing safe — FR edge case) ----------
  var store = {
    get: function (k, fallback) {
      try {
        var v = localStorage.getItem(CFG.key + "." + k);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) {
        // Unavailable (private mode) or corrupt value — fall back, but don't
        // fail silently: a corrupt key would otherwise reset without a trace.
        console.warn("[blitz] could not read stored '" + k + "':", e);
        return fallback;
      }
    },
    set: function (k, v) {
      try {
        localStorage.setItem(CFG.key + "." + k, JSON.stringify(v));
      } catch (e) {
        // Storage unavailable/full — gameplay continues, but log so lost
        // persistence (best score, leaderboard) is observable.
        console.warn("[blitz] could not persist '" + k + "':", e);
      }
    },
  };

  // ---------- dom ----------
  function $(id) { return document.getElementById(id); }
  var elScreens = {
    start: $("screen-start"),
    game: $("screen-game"),
    results: $("screen-results"),
  };
  var elTimer = $("timer"), elScore = $("score"), elPhoto = $("photo");
  var elAnswers = Array.prototype.slice.call(document.querySelectorAll(".btn-answer"));
  var elStreak = $("streak"), elStreakN = $("streak-n");
  var elPlusOne = $("plus-one"), elLive = $("feedback-live");
  var elCountdown = $("countdown"), elCountNum = $("count-num");

  // ---------- run state ----------
  var run = null; // { score, qIndex, used:Set, misses:[], streak, deadline, lock, endAfterFeedback }
  var timerHandle = null;

  // ================================================================
  // Boot
  // ================================================================
  function boot() {
    // Fail loudly if a content/config script did not load or is malformed,
    // rather than throwing an opaque TypeError on a blank screen.
    if (!CFG || typeof CFG !== "object") {
      throw new Error("BLITZ_CONFIG is missing — config.js failed to load.");
    }
    if (!Array.isArray(ITEMS) || ITEMS.length === 0) {
      throw new Error("BLITZ_ITEMS is missing or empty — data/items.js failed to load.");
    }

    document.title = CFG.title;
    $("title-emoji").textContent = CFG.emoji;
    var main = CFG.title.replace(" " + CFG.titleAccent, "");
    $("title-main").innerHTML =
      escapeHtml(main) + ' <span class="accent">' + escapeHtml(CFG.titleAccent) + "</span>";
    $("tagline").textContent = CFG.tagline;
    buildDecor();
    renderStartBest();
    preloadImages();

    $("btn-play").addEventListener("click", onPlay);
    $("btn-again").addEventListener("click", onPlay);
    $("btn-home").addEventListener("click", function () { showScreen("start"); renderStartBest(); });
    $("btn-show-board").addEventListener("click", function () {
      renderBoard($("start-board"), loadBoard(), null);
      $("board-sheet").hidden = false;
    });
    $("btn-close-board").addEventListener("click", function () { $("board-sheet").hidden = true; });
    $("board-sheet").addEventListener("click", function (e) {
      if (e.target === $("board-sheet")) $("board-sheet").hidden = true;
    });

    elAnswers.forEach(function (btn) {
      btn.addEventListener("click", function () { onAnswer(parseInt(btn.dataset.i, 10)); });
    });

    // PRD edge case: backgrounding mid-run abandons the run (no pause-cheating)
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && run && (run.phase === "playing" || run.phase === "countdown")) {
        abandonRun();
      }
    });

    $("name-form").addEventListener("submit", onClaimName);
    $("btn-skip-name").addEventListener("click", onSkipName);

    // testing hook (not part of gameplay)
    window.__blitz = { state: function () { return run; }, items: ITEMS.length };
  }

  function buildDecor() {
    var host = $("decor");
    for (var i = 0; i < 10; i++) {
      var s = document.createElement("span");
      s.textContent = CFG.decor[i % CFG.decor.length];
      s.style.left = (4 + (i * 37) % 92) + "%";
      s.style.top = (6 + (i * 53) % 86) + "%";
      s.style.animationDelay = (i * 0.7) + "s";
      s.style.animationDuration = (8 + (i % 5)) + "s";
      host.appendChild(s);
    }
  }

  // ================================================================
  // Preload (FR-30 / quality baseline: no mid-game image fetches)
  // ================================================================
  var loadedCount = 0, playReady = false;
  var failedImages = [];
  function preloadImages() {
    var total = ITEMS.length;
    var fill = $("preload-fill"), text = $("preload-text");
    function update() {
      var pct = Math.round((loadedCount / total) * 100);
      fill.style.width = pct + "%";
      text.textContent = playReady
        ? "All " + total + " " + CFG.itemNoun + "s loaded"
        : CFG.loadingVerb + "… " + pct + "%";
      if (loadedCount >= total) $("preload").classList.add("done");
    }
    function maybeReady() {
      if (!playReady && loadedCount >= Math.min(PRELOAD_READY_COUNT, total)) enablePlay();
      update();
    }
    // A broken image still counts toward "loaded" so Play unlocks, but we
    // record the failure instead of swallowing it — a whole missing asset
    // pack would otherwise surface only as blank photos mid-game.
    ITEMS.forEach(function (item) {
      var img = new Image();
      img.onload = function () { loadedCount++; maybeReady(); };
      img.onerror = function () {
        failedImages.push(item.id);
        console.warn("[blitz] image failed to preload: " + item.img);
        loadedCount++;
        maybeReady();
      };
      img.src = item.img;
      item._pre = img; // hold reference so the browser keeps it cached
    });
    setTimeout(function () {
      if (failedImages.length) {
        console.warn("[blitz] " + failedImages.length + "/" + total + " images failed to load.");
      }
      if (!playReady) enablePlay();
    }, 8000); // slow-network safety
    update();
  }
  function enablePlay() {
    playReady = true;
    $("btn-play").disabled = false;
  }

  // ================================================================
  // Run lifecycle
  // ================================================================
  function onPlay() {
    if (!playReady) return;
    run = {
      phase: "countdown",
      score: 0,
      qIndex: 0,
      used: {},
      misses: [],
      streak: 0,
      lock: true,
      endAfterFeedback: false,
      hardUnlocked: !!store.get("played", false), // FR-10a
    };
    showScreen("game");
    elScore.textContent = "0";
    elStreak.hidden = true;
    renderTime(RUN_SECONDS);
    elTimer.classList.remove("warn");
    countdown(3);
  }

  function countdown(n) {
    elCountdown.hidden = false;
    elCountNum.classList.toggle("go", n === 0);
    elCountNum.textContent = n === 0 ? "GO!" : String(n);
    // retrigger the zoom animation
    elCountNum.style.animation = "none";
    void elCountNum.offsetWidth;
    elCountNum.style.animation = "";
    if (n === 0) {
      setTimeout(function () {
        elCountdown.hidden = true;
        if (run && run.phase === "countdown") startRun();
      }, 420);
    } else {
      setTimeout(function () {
        if (run && run.phase === "countdown") countdown(n - 1);
      }, COUNTDOWN_TICK_MS);
    }
  }

  function startRun() {
    run.phase = "playing";
    run.deadline = Date.now() + RUN_SECONDS * 1000;
    nextQuestion();
    timerHandle = setInterval(tick, 100);
  }

  function tick() {
    var remainMs = run.deadline - Date.now();
    var remain = Math.max(0, Math.ceil(remainMs / 1000));
    renderTime(remain);
    if (remain <= 10) elTimer.classList.add("warn"); // FR-17 urgency
    if (remainMs <= 0) {
      clearInterval(timerHandle);
      timerHandle = null;
      if (run.lock) {
        // FR edge case: feedback in flight — point already counted; results after window
        run.endAfterFeedback = true;
      } else {
        finishRun(); // FR-7: question in progress is discarded
      }
    }
  }

  function renderTime(s) {
    elTimer.textContent = String(s);
  }

  function abandonRun() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
    run = null;
    elCountdown.hidden = true;
    showScreen("start");
    renderStartBest();
  }

  function finishRun() {
    run.phase = "done";
    run.lock = true;
    store.set("played", true); // FR-10a: hard tier unlocks for future runs
    showResults();
  }

  // ================================================================
  // Questions (FR-9..13)
  // ================================================================
  function tierTarget(i, hardUnlocked) {
    if (i < 5) return "E";
    if (i < 12) return Math.random() < 0.45 ? "E" : "M";
    if (!hardUnlocked) return "M";
    return Math.random() < 0.5 ? "M" : "H";
  }
  var FALLBACK = { E: ["E", "M", "H"], M: ["M", "E", "H"], H: ["H", "M", "E"] };

  function unusedOfTier(tier) {
    return ITEMS.filter(function (it) { return it.tier === tier && !run.used[it.id]; });
  }

  function pickAnswerItem() {
    var want = tierTarget(run.qIndex, run.hardUnlocked);
    var order = FALLBACK[want];
    for (var i = 0; i < order.length; i++) {
      var pool = unusedOfTier(order[i]);
      if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    }
    return null; // entire library exhausted (not reachable in a 60s run)
  }

  function namesOf(item) {
    var set = {};
    set[item.name.toLowerCase()] = true;
    (item.aliases || []).forEach(function (a) { set[a.toLowerCase()] = true; });
    return set;
  }

  // FR-12: never offer a synonym/alias of the correct answer as a distractor
  function conflicts(a, b) {
    if (a.xgroup && a.xgroup === b.xgroup) return true;
    var na = namesOf(a), nb = namesOf(b);
    for (var k in na) if (nb[k]) return true;
    return false;
  }

  function sameGroupChance(i) {
    if (i < 5) return 0.15;
    if (i < 12) return 0.55;
    return 0.9; // FR-11: distractors get trickier late
  }

  function pickDistractors(answer) {
    var candidates = ITEMS.filter(function (it) {
      return it.id !== answer.id && !conflicts(it, answer);
    });
    var sameGroup = candidates.filter(function (it) { return it.group === answer.group; });
    var rest = candidates.filter(function (it) { return it.group !== answer.group; });
    shuffle(sameGroup); shuffle(rest);
    var picked = [];
    while (picked.length < 2) {
      var useGroup = sameGroup.length && Math.random() < sameGroupChance(run.qIndex);
      var pool = useGroup ? sameGroup : (rest.length ? rest : sameGroup);
      var next = pool.shift();
      if (!next) break;
      var clash = picked.some(function (p) { return conflicts(p, next) || p.id === next.id; });
      if (!clash) picked.push(next);
    }
    return picked;
  }

  function nextQuestion() {
    if (run.endAfterFeedback) { finishRun(); return; }
    var answer = pickAnswerItem();
    if (!answer) { finishRun(); return; }
    run.used[answer.id] = true; // FR-6: no repeats within a run
    var choices = [answer].concat(pickDistractors(answer));
    shuffle(choices); // FR-13
    run.current = { answer: answer, choices: choices };
    elPhoto.src = answer.img;
    elAnswers.forEach(function (btn, i) {
      btn.className = "btn btn-answer";
      btn.querySelector(".choice").textContent = choices[i] ? choices[i].name : "";
      btn.disabled = !choices[i];
    });
    run.lock = false;
  }

  // ================================================================
  // Answering (FR-4/5, FR-14/15)
  // ================================================================
  function onAnswer(i) {
    if (!run || run.phase !== "playing" || run.lock) return; // double-tap guard
    run.lock = true;
    run.qIndex++;
    var q = run.current;
    var chosen = q.choices[i];
    var correct = chosen.id === q.answer.id;
    var correctIdx = q.choices.indexOf(q.answer);

    if (correct) {
      run.score++;
      run.streak++;
      elScore.textContent = String(run.score);
      popScore();
      showPlusOne();
      if (run.streak >= 2) { elStreak.hidden = false; elStreakN.textContent = "x" + run.streak; }
      if (navigator.vibrate && !reducedMotion) navigator.vibrate(12);
      elLive.textContent = "Correct! " + q.answer.name;
    } else {
      run.streak = 0;
      elStreak.hidden = true;
      run.misses.push({ img: q.answer.img, name: q.answer.name, picked: chosen.name });
      elLive.textContent = "Wrong — it was " + q.answer.name;
    }

    elAnswers.forEach(function (btn, idx) {
      if (idx === correctIdx) btn.classList.add("correct");       // FR-15: reveal answer
      else if (idx === i) btn.classList.add("wrong");
      else btn.classList.add("dim");
    });

    setTimeout(function () {
      if (!run || run.phase !== "playing") return;
      if (run.endAfterFeedback) { finishRun(); return; }
      nextQuestion();
    }, FEEDBACK_MS);
  }

  function popScore() {
    var pill = elScore.parentElement;
    pill.classList.remove("pop");
    void pill.offsetWidth;
    pill.classList.add("pop");
  }

  function showPlusOne() {
    elPlusOne.hidden = false;
    elPlusOne.style.animation = "none";
    void elPlusOne.offsetWidth;
    elPlusOne.style.animation = "";
    setTimeout(function () { elPlusOne.hidden = true; }, 580);
  }

  // ================================================================
  // Results (FR-16, FR-18..24c)
  // ================================================================
  function showResults() {
    showScreen("results");
    var score = run.score;
    var prevBest = store.get("best", null);
    var isNewBest = score > 0 && (prevBest === null || score > prevBest);
    if (prevBest === null || score > prevBest) store.set("best", score); // a 0 first run still records a best


    countUp($("final-score"), score);
    var bestLine = $("best-line");
    if (isNewBest && score > 0) {
      bestLine.innerHTML = '<span class="new-best">🎉 NEW BEST!</span>';
      fireConfetti(); // FR-16
    } else {
      bestLine.textContent = "Personal best: " + (prevBest === null ? score : Math.max(prevBest, score));
    }

    // leaderboard
    var board = loadBoard();
    var lowest = board.length < BOARD_SIZE ? 0 : board[board.length - 1].score;
    var qualifies = score >= 1 && (board.length < BOARD_SIZE || score >= lowest); // tie → newer ranks above
    run.qualifies = qualifies;
    $("qualify").hidden = !qualifies;
    $("gap-line").hidden = true;

    if (qualifies) {
      var rank = insertionRank(board, score);
      $("qualify-title").textContent = "You made the board! #" + rank;
      var input = $("name-input");
      input.value = store.get("name", "");
      renderBoard($("results-board"), board, null);
    } else {
      renderBoard($("results-board"), board, null);
      var gap = lowest - score + (score >= lowest ? 0 : 0);
      var need = Math.max(1, lowest - score);
      var gl = $("gap-line");
      gl.hidden = false;
      gl.textContent = score === 0
        ? "Score a point to chase the board — one more run?"
        : "You: " + score + " — " + need + " point" + (need === 1 ? "" : "s") + " from the board. One more run?";
    }

    // FR-24a–c: collapsible miss recap, hidden on a perfect run
    var recap = $("recap");
    if (run.misses.length) {
      recap.hidden = false;
      recap.open = false;
      $("recap-summary").textContent = "What you missed (" + run.misses.length + ")";
      var list = $("recap-list");
      list.innerHTML = "";
      run.misses.forEach(function (m) {
        var li = document.createElement("li");
        li.innerHTML =
          '<img src="' + m.img + '" alt="">' +
          '<div class="recap-info"><div class="recap-correct">' + escapeHtml(m.name) + "</div>" +
          '<div class="recap-picked">You picked <s>' + escapeHtml(m.picked) + "</s></div></div>";
        list.appendChild(li);
      });
    } else {
      recap.hidden = true;
    }
  }

  function onClaimName(e) {
    e.preventDefault();
    if (!run || !run.qualifies) return;
    var name = $("name-input").value.trim();
    if (name.length < 2 || name.length > 14) {
      $("name-input").focus();
      return;
    }
    store.set("name", name);
    var board = loadBoard();
    var idx = insertionRank(board, run.score) - 1;
    board.splice(idx, 0, { name: name, score: run.score, you: true });
    board = board.slice(0, BOARD_SIZE); // FR-20: lowest entry drops off
    saveBoard(board);
    run.qualifies = false;
    $("qualify").hidden = true;
    renderBoard($("results-board"), board, null);
    if (!reducedMotion && window.confetti) {
      window.confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } });
    }
  }

  function onSkipName() {
    // FR-21: skipping records no leaderboard entry
    if (run) run.qualifies = false;
    $("qualify").hidden = true;
  }

  // tie rule: newest entry ranks above equal scores → insert before first <= score
  function insertionRank(board, score) {
    for (var i = 0; i < board.length; i++) {
      if (board[i].score <= score) return i + 1;
    }
    return board.length + 1;
  }

  function loadBoard() {
    var b = store.get("board", null);
    if (!b) b = CFG.seeds.map(function (s) { return { name: s.name, score: s.score, you: false }; });
    return b;
  }
  function saveBoard(b) { store.set("board", b); }

  var MEDALS = ["🥇", "🥈", "🥉"];
  function renderBoard(host, board, _) {
    host.innerHTML = "";
    board.forEach(function (entry, i) {
      var li = document.createElement("li");
      if (entry.you) li.className = "you";
      li.innerHTML =
        '<span class="rank">' + (i < 3 ? MEDALS[i] : i + 1) + "</span>" +
        '<span class="b-name">' + escapeHtml(entry.name) + "</span>" +
        (entry.you ? '<span class="you-badge">YOU</span>' : "") +
        '<span class="b-score">' + entry.score + "</span>";
      host.appendChild(li);
    });
  }

  function renderStartBest() {
    var best = store.get("best", null);
    $("start-best").textContent = best === null ? "—" : String(best);
  }

  function countUp(el, target) {
    if (reducedMotion || target === 0 || document.hidden) { el.textContent = String(target); return; }
    var t0 = performance.now(), dur = 700;
    function step(t) {
      var p = Math.min(1, (t - t0) / dur);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    setTimeout(function () { el.textContent = String(target); }, dur + 120); // rAF-stall safety
  }

  function fireConfetti() {
    if (reducedMotion || !window.confetti) return;
    var end = Date.now() + 900;
    (function frame() {
      window.confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0, y: 0.7 } });
      window.confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1, y: 0.7 } });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
    window.confetti({ particleCount: 120, spread: 100, origin: { y: 0.6 } });
  }

  // ================================================================
  // utils
  // ================================================================
  function showScreen(name) {
    Object.keys(elScreens).forEach(function (k) { elScreens[k].hidden = k !== name; });
    window.scrollTo(0, 0);
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  try {
    boot();
  } catch (e) {
    console.error("[blitz] failed to start:", e);
    showFatalError("Something went wrong loading the game. Please refresh to try again.");
  }
})();
