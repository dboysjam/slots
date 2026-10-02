(function () {
  "use strict";

  var M = window.SlotModel;

  var BET_MIN = 1;
  var START_BALANCE = 1000;
  var STORE_KEY = "neonreels.v4";
  var STRIP_PAD = 16;
  var SPIN_BASE = 1080;
  var SPIN_PER_ROW = 26;
  var STAGGER_BASE = 240;
  var STAGGER_PER_ROW = 12;
  var STAGGER_MIN = 110;
  var SPIN_EASE = "cubic-bezier(.16,.84,.28,1.04)";

  var state = {
    balance: START_BALANCE,
    bet: 1,
    level: 1,
    xp: 0,
    lineCount: 0,
    theme: M.DEFAULT_THEME,
    grid: null,
    spinning: false,
    auto: false,
    autoTimer: null,
    relayout: false,
    pendingRebuild: false
  };

  var el = {
    grid: document.getElementById("grid"),
    reels: document.getElementById("reels"),
    paylines: document.getElementById("paylines"),
    linelegend: document.getElementById("linelegend"),
    marquee: document.getElementById("marquee"),
    balance: document.getElementById("balance"),
    bet: document.getElementById("bet"),
    betTotal: document.getElementById("bet-total"),
    betUp: document.getElementById("bet-up"),
    betDown: document.getElementById("bet-down"),
    spin: document.getElementById("spin"),
    auto: document.getElementById("auto"),
    autoCount: document.getElementById("auto-count"),
    sound: document.getElementById("sound"),
    help: document.getElementById("help"),
    reset: document.getElementById("reset"),
    linesSeg: document.getElementById("lines-seg"),
    paytable: document.getElementById("paytable"),
    paylist: document.getElementById("paylist"),
    wildlist: document.getElementById("wildlist"),
    linegrid: document.getElementById("linegrid"),
    paytableNote: document.getElementById("paytable-note"),
    level: document.getElementById("level"),
    gridSize: document.getElementById("grid-size"),
    xpFill: document.getElementById("xp-fill"),
    xpText: document.getElementById("xp-text"),
    features: document.getElementById("features"),
    progressReset: document.getElementById("progress-reset"),
    toast: document.getElementById("toast"),
    cabinet: document.querySelector(".cabinet"),
    machine: document.querySelector(".machine"),
    logo: document.getElementById("logo"),
    cabinets: document.getElementById("cabinets")
  };

  var reelEls = [];
  var toastTimer = null;

  /* ---------- cabinet ---------- */

  function theme() {
    return M.theme(state.theme);
  }

  /* Palettes live in the model, so switching cabinets is one pass over the css variables
     rather than a second stylesheet. */
  function applyPalette(key) {
    var palette = M.theme(key).palette;
    Object.keys(palette).forEach(function (name) {
      document.documentElement.style.setProperty(name, palette[name]);
    });
    document.documentElement.dataset.cabinet = key;
  }

  function buildCabinets() {
    el.cabinets.innerHTML = "";
    M.themes().forEach(function (t) {
      var btn = document.createElement("button");
      btn.className = "cabinetbtn";
      btn.type = "button";
      btn.dataset.cabinet = t.key;
      btn.style.setProperty("--chip", t.palette["--neon"]);
      btn.setAttribute("aria-pressed", String(t.key === state.theme));
      btn.title = t.name + " — " + t.tagline;

      var logo = document.createElement("span");
      logo.className = "cabinetbtn__logo";
      var first = document.createElement("i");
      first.textContent = t.logo[0];
      logo.appendChild(first);
      logo.appendChild(document.createTextNode(t.logo[1]));

      var tag = document.createElement("span");
      tag.className = "cabinetbtn__tag";
      tag.textContent = t.tagline;

      btn.appendChild(logo);
      btn.appendChild(tag);
      el.cabinets.appendChild(btn);
    });
  }

  function renderCabinets() {
    Array.prototype.forEach.call(el.cabinets.children, function (btn) {
      var on = btn.dataset.cabinet === state.theme;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.disabled = state.spinning || window.MiniGames.isOpen();
    });
  }

  function setTheme(key) {
    var next = M.themeKey(key);
    if (next === state.theme) return;
    stopAuto();
    state.theme = next;
    state.pendingRebuild = false;
    poolCache = { theme: "", level: 0, pool: null };
    applyPalette(next);
    renderLogo();
    document.title = theme().name + " — Level Up Slots";
    buildReels(M.randomColumns(size(), pool()));
    buildLineSeg();
    buildPaytable();
    renderProgress();
    renderBet();
    renderBalance();
    renderCabinets();
    setMarquee(theme().name + " — " + theme().tagline.toLowerCase(), "");
    save();
    window.Sfx.click();
  }

  function renderLogo() {
    el.logo.innerHTML = "";
    el.logo.appendChild(document.createTextNode(theme().logo[0]));
    el.logo.appendChild(document.createElement("span")).textContent = theme().logo[1];
  }

  /* ---------- geometry ---------- */

  function size() {
    return M.gridSize(state.level);
  }

  /* Bigger boards pay smaller amounts per line, so the bet ceiling grows with level. */
  function betMax() {
    return 5 + state.level;
  }

  function lines() {
    return M.presetLines(size(), state.lineCount || M.lineCount(size()));
  }

  function totalBet() {
    return state.bet * lines().length;
  }

  function spinMs() {
    return SPIN_BASE + size() * SPIN_PER_ROW;
  }

  function stagger() {
    return Math.max(STAGGER_MIN, STAGGER_BASE - size() * STAGGER_PER_ROW);
  }

  function setVar(name, value) {
    el.machine.style.setProperty(name, value);
  }

  function layout() {
    var n = size();
    var gap = n >= 8 ? 3 : n >= 5 ? 4 : 5;
    var avail = el.grid.clientWidth || 320;
    var cell = Math.floor((avail - gap * (n - 1)) / n);
    var maxHeight = Math.max(240, Math.min(520, window.innerHeight * 0.62));
    cell = Math.min(cell, Math.floor(maxHeight / n));
    cell = Math.max(18, Math.min(44, cell));

    setVar("--gap", gap + "px");
    setVar("--cell", cell + "px");
    setVar("--row", cell + "px");
    setVar("--sym-size", Math.round(cell * 0.58) + "px");
    setVar("--n", String(n));
    /* Fixed square columns, centred, so cells stay square at any board size. */
    el.reels.style.gridTemplateColumns = "repeat(" + n + ", " + cell + "px)";
  }

  function stripLength() {
    return size() + STRIP_PAD;
  }

  function stopDistance(reel) {
    var n = size();
    return (stripLength() - n) * (reel.clientHeight / n);
  }

  /* ---------- reels ---------- */

  function buildStrip(column) {
    var n = column.length;
    var total = stripLength();
    var strip = document.createElement("div");
    strip.className = "strip";
    var symbols = [];
    var i;

    for (i = 0; i < total - n; i++) symbols.push(M.pickSymbol(pool()));
    for (i = 0; i < n; i++) symbols.push(column[i]);

    symbols.forEach(function (sym) {
      var node = document.createElement("div");
      node.className = "symbol";
      node.textContent = sym.glyph;
      strip.appendChild(node);
    });
    return strip;
  }

  function mountStrip(reel, strip) {
    var old = reel.querySelector(".strip");
    reel.appendChild(strip);
    if (old) old.remove();
  }

  function restStrip(reel, column) {
    var strip = buildStrip(column);
    strip.style.transition = "none";
    mountStrip(reel, strip);
    strip.style.transform = "translateY(" + -stopDistance(reel) + "px)";
  }

  function buildReels(columns) {
    var n = size();
    el.reels.innerHTML = "";
    reelEls = [];
    for (var i = 0; i < n; i++) {
      var reel = document.createElement("div");
      reel.className = "reel";
      reel.dataset.reel = String(i);
      el.reels.appendChild(reel);
      reelEls.push(reel);
    }
    layout();
    if (columns) renderRest(columns);
  }

  function renderRest(columns) {
    state.grid = columns;
    reelEls.forEach(function (reel, i) { restStrip(reel, columns[i]); });
    clearWins();
    hidePaylines();
    setLegend([]);
  }

  /* ---------- pool ---------- */

  var poolCache = { theme: "", level: 0, pool: null };

  function pool() {
    if (poolCache.theme !== state.theme || poolCache.level !== state.level) {
      poolCache = { theme: state.theme, level: state.level, pool: M.buildPool(state.level, state.theme) };
    }
    return poolCache.pool;
  }

  /* ---------- spin ---------- */

  function startSpin() {
    if (state.spinning || window.MiniGames.isOpen()) return;
    var cost = totalBet();
    if (state.balance < cost) {
      setMarquee("Not enough credits — reset to play again", "");
      return;
    }

    applyPendingGrid();

    state.spinning = true;
    state.relayout = false;
    setControls(true);
    setMarquee("Good luck…", "");
    clearWins();
    hidePaylines();
    setLegend([]);

    state.balance -= cost;
    renderBalance();
    window.Sfx.click();

    var columns = M.randomColumns(size(), pool());
    var ms = spinMs();
    var lag = stagger();

    reelEls.forEach(function (reel, i) {
      var strip = buildStrip(columns[i]);
      mountStrip(reel, strip);
      reel.classList.add("is-spinning");
      strip.style.transition = "none";
      strip.style.transform = "translateY(0)";

      void strip.offsetHeight;
      strip.style.transition =
        "transform " + ms + "ms " + SPIN_EASE + " " + i * lag + "ms";
      strip.style.transform = "translateY(" + -stopDistance(reel) + "px)";

      window.setTimeout(function () {
        reel.classList.remove("is-spinning");
        window.Sfx.reelStop(i);
      }, ms + i * lag);
    });

    window.setTimeout(function () {
      state.spinning = false;
      setControls(false);
      settle(columns);
    }, ms + lag * (size() - 1) + 140);
  }

  function settle(columns) {
    state.grid = columns;
    if (state.relayout) { state.relayout = false; layout(); renderRest(columns); }

    var result = M.evaluate(columns, lines(), state.level, state.bet, undefined, state.theme);
    var kind = M.featureTrigger(columns);
    var won = result.total;
    var litCells = result.cells;

    if (won > 0) {
      state.balance += won;
      renderBalance(true);
      paintWins(litCells);
      drawPaylines(result.wins);
      setLegend(result.wins.map(function (w) {
        return { line: w.lineIndex, count: w.count, amount: w.amount };
      }));

      var jackpot = won >= totalBet() * 20;
      setMarquee(jackpot ? "★ JACKPOT " + won + " ★" : "WIN " + won,
        jackpot ? "is-jackpot" : "is-win");
      el.cabinet.classList.add("celebrate");
      window.setTimeout(function () { el.cabinet.classList.remove("celebrate"); }, 1400);
      if (jackpot) window.Sfx.jackpot();
      else { window.Sfx.win(won); window.Sfx.coin(); }
    } else {
      setMarquee(state.balance < totalBet() ? "Out of credits — press reset" : "No win this spin", "");
    }

    var xp = Math.max(1, Math.round(totalBet())) + Math.floor(won / 2);
    awardXp(xp);

    save();
    if (kind) runFeature(kind, won > 0);
    else if (state.auto) scheduleAuto();
  }

  function runFeature(kind, hadWin) {
    var cost = totalBet();
    setMarquee(theme().announce[kind] || "Bonus round!", "is-feature");

    window.MiniGames[kind]({ base: cost, level: state.level }).then(function (res) {
      var amount = res.amount || 0;
      if (amount > 0) {
        state.balance += amount;
        renderBalance(true);
      }
      awardXp(Math.max(2, Math.round(cost * 0.5)));
      save();
      if (amount > 0) {
        setMarquee((hadWin ? "WIN + " : "") + kind.toUpperCase() + " " + amount, "is-win");
      } else if (!hadWin) {
        setMarquee("No win this spin", "");
      }
      if (state.auto) scheduleAuto();
    });
  }

  /* ---------- progress ---------- */

  function awardXp(amount) {
    state.xp += amount;
    var gained = 0;
    while (state.level < M.LEVEL_MAX && state.xp >= M.xpNeeded(state.level)) {
      state.xp -= M.xpNeeded(state.level);
      state.level++;
      gained++;
    }
    if (state.level >= M.LEVEL_MAX) state.xp = Math.min(state.xp, M.xpNeeded(M.LEVEL_MAX));
    if (gained) onLevelUp(gained);
    renderProgress();
  }

  function onLevelUp(gained) {
    var previousLevel = state.level - gained;
    var previousSize = M.gridSize(previousLevel);
    clampLineCount();

    /* The finished grid stays on screen until the next spin, so a win is never yanked away. */
    if (size() !== previousSize) state.pendingRebuild = true;

    var unlocked = theme().wilds.filter(function (w) {
      return w.unlock > previousLevel && w.unlock <= state.level;
    });

    var bits = ["LEVEL " + state.level, size() + " × " + size() + " grid"];
    if (state.pendingRebuild) bits.push("on next spin");
    if (unlocked.length) bits.push("new: " + unlocked.map(function (w) { return w.glyph; }).join(" "));
    showToast(bits.join(" · "));
    window.Sfx.levelup();
    buildLineSeg();
    buildPaytable();
    renderProgress();
  }

  function applyPendingGrid() {
    if (!state.pendingRebuild) return;
    state.pendingRebuild = false;
    buildReels(M.randomColumns(size(), pool()));
  }

  function clampLineCount() {
    var presets = M.linePresets(size());
    var value = state.lineCount || presets[presets.length - 1];
    var best = presets[0];
    presets.forEach(function (p) {
      if (Math.abs(p - value) < Math.abs(best - value)) best = p;
    });
    state.lineCount = best;
  }

  function renderProgress() {
    var needed = M.xpNeeded(state.level);
    var pct = state.level >= M.LEVEL_MAX ? 100 : Math.min(100, (state.xp / needed) * 100);
    el.level.textContent = String(state.level);
    el.gridSize.textContent = size() + " × " + size() + " grid";
    el.xpFill.style.width = pct.toFixed(1) + "%";
    el.xpText.textContent = state.level >= M.LEVEL_MAX
      ? "MAX LEVEL"
      : Math.floor(state.xp) + " / " + needed + " XP";
  }

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    el.toast.classList.add("is-on");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.classList.remove("is-on");
      window.setTimeout(function () { el.toast.hidden = true; }, 260);
    }, 2600);
  }

  function buildFeatureRail() {
    el.features.innerHTML = "";
    theme().wilds.forEach(function (w) {
      var on = state.level >= w.unlock;
      var li = document.createElement("li");
      li.className = "feature" + (on ? " is-on" : " is-locked");
      li.title = on ? w.name + " · live at level " + state.level
        : w.name + " · unlocks at level " + w.unlock;
      var glyph = document.createElement("span");
      glyph.className = "feature__glyph";
      glyph.textContent = on ? w.glyph : "🔒";
      var label = document.createElement("span");
      label.className = "feature__label";
      label.textContent = on ? w.name : "LV " + w.unlock;
      li.appendChild(glyph);
      li.appendChild(label);
      el.features.appendChild(li);
    });
  }

  /* ---------- paytable ---------- */

  function wildEffect(w) {
    if (w.feature === "hunt") return "3 or more on the grid opens " + theme().games.hunt.title;
    if (w.feature === "mine") return "3 or more on the grid opens " + theme().games.mine.title;
    if (w.feature === "sticky") return "3 or more opens " + theme().games.sticky.title +
      " — three respins, wilds lock in place";
    if (w.feature === "any") return "5 or more opens one of the three mini games at random";
    if (w.mult > 1) return "substitutes and multiplies the line win by " + w.mult;
    return "substitutes for any symbol";
  }

  function buildPaytable() {
    var scale = M.payScale(state.level, size(), state.theme);
    var n = size();
    var need = M.minRun(n);
    var runs = [];
    for (var c = need; c <= Math.min(5, n); c++) runs.push(c);

    el.paytableNote.innerHTML =
      "Wins pay left to right on any active payline — every row, every column and both diagonals, " +
      "for " + need + " in a row. Amounts are per line at bet 1; your bet multiplies them. " +
      "<span class=\"wildnote\">Wilds substitute</span> and x-wilds multiply the line win. " +
      "Longer runs pay more, and payouts scale down as the board grows to hold the odds steady.";

    el.paylist.innerHTML = "";
    theme().symbols.forEach(function (s) {
      var li = document.createElement("li");
      var sym = document.createElement("span");
      sym.className = "sym";
      sym.textContent = s.glyph;
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = s.name;
      var val = document.createElement("span");
      val.className = "val";
      val.textContent = runs.map(function (count) {
        return M.symbolPay(s, count, scale);
      }).join(" / ");
      li.appendChild(sym);
      li.appendChild(name);
      li.appendChild(val);
      el.paylist.appendChild(li);
    });

    el.wildlist.innerHTML = "";
    theme().wilds.forEach(function (w) {
      var li = document.createElement("li");
      li.className = "wildrow" + (state.level >= w.unlock ? " is-on" : " is-locked");
      var sym = document.createElement("span");
      sym.className = "sym";
      sym.textContent = state.level >= w.unlock ? w.glyph : "🔒";
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = w.name + (state.level >= w.unlock ? "" : " · LV " + w.unlock);
      var val = document.createElement("span");
      val.className = "val val--text";
      val.textContent = wildEffect(w);
      li.appendChild(sym);
      li.appendChild(name);
      li.appendChild(val);
      el.wildlist.appendChild(li);
    });

    el.linegrid.innerHTML = "";
    M.buildLines(n).forEach(function (line, i) {
      var chip = document.createElement("div");
      chip.className = "linechip";
      chip.dataset.line = String(i);
      chip.textContent = "L" + (i + 1);
      chip.title = line.map(function (row, reel) { return reel + ":" + row; }).join("  ");
      el.linegrid.appendChild(chip);
    });

    buildFeatureRail();
  }

  /* ---------- paylines ---------- */

  function paintWins(litCells) {
    var n = size();
    var pad = stripLength() - n;
    reelEls.forEach(function (reel, r) {
      var strip = reel.querySelector(".strip");
      if (!strip) return;
      var nodes = strip.children;
      for (var row = 0; row < n; row++) {
        var node = nodes[pad + row];
        if (node && litCells.indexOf(r + ":" + row) !== -1) node.classList.add("is-lit");
      }
    });
  }

  function clearWins() {
    reelEls.forEach(function (reel) {
      var strip = reel.querySelector(".strip");
      if (!strip) return;
      Array.prototype.forEach.call(strip.children, function (node) {
        node.classList.remove("is-lit");
      });
    });
  }

  /* Vertical values come from offsetTop, which ignores the celebration transform,
     so paylines never drift off the symbols they mark. */
  function reelGeometry() {
    var gb = el.grid.getBoundingClientRect();
    var n = size();
    return reelEls.map(function (reel) {
      var rb = reel.getBoundingClientRect();
      var rh = reel.offsetHeight / n;
      var top = reel.offsetTop;
      var rows = [];
      for (var i = 0; i < n; i++) rows.push(top + rh * (i + 0.5));
      return { x: rb.left - gb.left + rb.width / 2, rows: rows };
    });
  }

  function drawPaylines(wins) {
    var geo = reelGeometry();
    var svgNS = "http://www.w3.org/2000/svg";
    el.paylines.innerHTML = "";

    var winning = {};
    wins.forEach(function (w) { winning[w.lineIndex] = true; });
    var toShow = Object.keys(winning).length ? wins.map(function (w) { return w.lineIndex; }) : [];

    toShow.forEach(function (lineIndex) {
      var line = lines()[lineIndex];
      var pts = line.map(function (row, i) { return geo[i].x + "," + geo[i].rows[row]; }).join(" ");
      var poly = document.createElementNS(svgNS, "polyline");
      poly.setAttribute("points", pts);
      el.paylines.appendChild(poly);
    });
  }

  function hidePaylines() { el.paylines.innerHTML = ""; }

  function setLegend(entries) {
    el.linelegend.innerHTML = "";
    entries.forEach(function (e) {
      var chip = document.createElement("span");
      chip.className = "linelegend__chip";
      chip.textContent = "Line " + (e.line + 1) + " · " + e.count + "× · " + e.amount;
      el.linelegend.appendChild(chip);
    });
  }

  /* ---------- controls ---------- */

  function renderBalance(bump) {
    el.balance.textContent = String(state.balance);
    el.balance.classList.toggle("is-low", state.balance < totalBet());
    if (bump) {
      el.balance.classList.add("is-bump");
      window.setTimeout(function () { el.balance.classList.remove("is-bump"); }, 160);
    }
  }

  function buildLineSeg() {
    el.linesSeg.innerHTML = "";
    M.linePresets(size()).forEach(function (count) {
      var btn = document.createElement("button");
      btn.className = "seg__btn" + (count === state.lineCount ? " is-on" : "");
      btn.type = "button";
      btn.dataset.lines = String(count);
      btn.textContent = String(count);
      el.linesSeg.appendChild(btn);
    });
  }

  function renderBet() {
    el.bet.textContent = String(state.bet);
    el.betTotal.textContent = totalBet() + " total";
    el.betUp.disabled = state.bet >= betMax() || state.spinning;
    el.betDown.disabled = state.bet <= BET_MIN || state.spinning;
    Array.prototype.forEach.call(el.linesSeg.children, function (btn) {
      btn.disabled = state.spinning;
      btn.classList.toggle("is-on", Number(btn.dataset.lines) === state.lineCount);
    });
    Array.prototype.forEach.call(el.linegrid.children, function (chip) {
      chip.classList.toggle("is-on", Number(chip.dataset.line) < state.lineCount);
    });
  }

  function setControls(spinning) {
    el.spin.disabled = spinning;
    el.spin.textContent = spinning ? "…" : "SPIN";
    renderCabinets();
    renderBet();
  }

  function setMarquee(text, cls) {
    el.marquee.textContent = text;
    el.marquee.className = "marquee__text" + (cls ? " " + cls : "");
  }

  function setBet(next) {
    var v = Math.max(BET_MIN, Math.min(betMax(), next));
    if (v === state.bet) return;
    state.bet = v;
    renderBet();
    renderBalance();
    window.Sfx.click();
    save();
  }

  function setLineCount(count) {
    var presets = M.linePresets(size());
    if (presets.indexOf(count) === -1) return;
    if (state.lineCount === count) return;
    state.lineCount = count;
    renderBet();
    renderBalance();
    window.Sfx.click();
    save();
  }

  function scheduleAuto() {
    if (state.autoTimer) window.clearTimeout(state.autoTimer);
    state.autoTimer = window.setTimeout(function () {
      state.autoTimer = null;
      if (!state.auto) return;
      if (state.balance < totalBet()) {
        stopAuto();
        setMarquee("Out of credits — auto stopped", "");
        return;
      }
      startSpin();
    }, 650);
  }

  function stopAuto() {
    state.auto = false;
    if (state.autoTimer) { window.clearTimeout(state.autoTimer); state.autoTimer = null; }
    el.auto.setAttribute("aria-pressed", "false");
    el.autoCount.textContent = "";
  }

  function toggleAuto() {
    if (state.auto) { stopAuto(); setMarquee("Auto play off", ""); return; }
    state.auto = true;
    el.auto.setAttribute("aria-pressed", "true");
    el.autoCount.textContent = "▶";
    window.Sfx.click();
    if (!state.spinning) startSpin();
  }

  /* ---------- persistence ---------- */

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        balance: state.balance,
        bet: state.bet,
        level: state.level,
        xp: state.xp,
        lineCount: state.lineCount,
        theme: state.theme
      }));
    } catch (e) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (typeof data.balance === "number" && data.balance >= 0) state.balance = Math.floor(data.balance);
        if (typeof data.bet === "number") state.bet = Math.max(BET_MIN, Math.min(betMax(), Math.floor(data.bet)));
        if (typeof data.level === "number") state.level = M.clampLevel(data.level);
        if (typeof data.xp === "number" && data.xp >= 0) state.xp = Math.floor(data.xp);
        if (typeof data.lineCount === "number") state.lineCount = data.lineCount;
        if (typeof data.theme === "string") state.theme = M.themeKey(data.theme);
      }
    } catch (e) {}
    clampLineCount();
  }

  function resetGame() {
    stopAuto();
    state.balance = START_BALANCE;
    state.bet = BET_MIN;
    save();
    renderBalance();
    renderBet();
    clearWins();
    hidePaylines();
    setLegend([]);
    setMarquee("Bank reset to " + START_BALANCE + " credits", "");
  }

  function resetProgress() {
    stopAuto();
    state.level = 1;
    state.xp = 0;
    state.lineCount = 0;
    clampLineCount();
    buildReels(M.randomColumns(size(), pool()));
    buildLineSeg();
    buildPaytable();
    renderProgress();
    renderBet();
    renderBalance();
    save();
    setMarquee("Back to level 1 — 3 × 3 grid", "");
    showToast("Progress reset");
  }

  /* ---------- events ---------- */

  function bind() {
    el.spin.addEventListener("click", startSpin);
    el.betUp.addEventListener("click", function () { setBet(state.bet + 1); el.betUp.blur(); });
    el.betDown.addEventListener("click", function () { setBet(state.bet - 1); el.betDown.blur(); });

    el.cabinets.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-cabinet]");
      if (!btn || btn.disabled) return;
      setTheme(btn.dataset.cabinet);
      btn.blur();
    });

    el.linesSeg.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-lines]");
      if (!btn || btn.disabled) return;
      setLineCount(Number(btn.dataset.lines));
      btn.blur();
    });

    el.auto.addEventListener("click", function () { toggleAuto(); el.auto.blur(); });
    el.reset.addEventListener("click", function () { resetGame(); el.reset.blur(); });
    el.progressReset.addEventListener("click", function () { resetProgress(); el.progressReset.blur(); });

    el.sound.addEventListener("click", function () {
      var on = el.sound.getAttribute("aria-pressed") !== "true";
      el.sound.setAttribute("aria-pressed", String(on));
      el.sound.textContent = "Sound: " + (on ? "on" : "off");
      window.Sfx.setEnabled(on);
      if (on) window.Sfx.coin();
      el.sound.blur();
    });

    el.help.addEventListener("click", function () {
      var open = el.paytable.hasAttribute("hidden");
      if (open) el.paytable.removeAttribute("hidden");
      else el.paytable.setAttribute("hidden", "");
      el.help.setAttribute("aria-pressed", String(open));
      el.help.blur();
    });

    document.addEventListener("keydown", function (e) {
      if (window.MiniGames.isOpen()) return;
      var active = document.activeElement;
      if (active && active.tagName === "BUTTON" && active !== el.spin &&
          (e.code === "Space" || e.code === "Enter")) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        startSpin();
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        setBet(state.bet + 1);
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        setBet(state.bet - 1);
      }
    });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      hidePaylines();
      if (state.spinning) { state.relayout = true; return; }
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        layout();
        if (state.grid) renderRest(state.grid);
      }, 60);
    });
  }

  /* ---------- boot ---------- */

  function init() {
    load();
    applyPalette(state.theme);
    renderLogo();
    document.title = theme().name + " — Level Up Slots";
    buildCabinets();
    renderCabinets();
    buildLineSeg();
    buildReels(M.randomColumns(size(), pool()));
    buildPaytable();
    renderProgress();
    renderBalance();
    renderBet();
    bind();
    setMarquee(theme().marquee, "");
  }

  window.NeonReels = {
    state: state,
    model: M,
    spin: startSpin,
    size: size,
    setTheme: setTheme,
    theme: theme,
    grantXp: function (n) { awardXp(n); save(); }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
