/* Mini games opened by feature wilds. Each returns a promise that resolves with the
   cents won once the player continues out of the round. */
(function () {
  "use strict";

  var M = window.SlotModel;
  var HUNT_GLYPHS = ["🍒", "🍋", "🍉", "🔔", "⭐", "💎", "7️⃣", "👑", "🪙",
    "🎁", "🧿", "🗝️", "🧪", "🪄", "🛡️", "💠", "🌙", "🔥"];

  function h(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function shuffle(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  var overlay = document.getElementById("overlay");
  var panel = document.getElementById("minigame");

  /* Each cabinet names its own rounds, hazards and rewards, so the copy and the tile
     glyphs are read from the active theme rather than written into the builders. */
  function cab(key) {
    return window.SlotModel.theme(window.NeonReels && window.NeonReels.state.theme).games[key];
  }

  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (whole, name) {
      return vars[name] === undefined ? whole : String(vars[name]);
    });
  }

  function money(cents) {
    return M.formatCurrency(cents);
  }

  function open(title, subtitle) {
    overlay.hidden = false;
    panel.innerHTML = "";
    panel.appendChild(h("h2", "minigame__title", title));
    panel.appendChild(h("p", "minigame__sub", subtitle));
    panel.setAttribute("tabindex", "-1");
    panel.focus();
    return panel;
  }

  function close() {
    overlay.hidden = true;
    panel.innerHTML = "";
  }

  function mine(opts) {
    var mines = M.mineCount(opts.level);
    var tiles = M.MINE_TILES;
    var ladder = M.mineLadder(mines);
    var bombAt = {};
    var bag = [];
    var i;
    for (i = 0; i < tiles; i++) bag.push(i);
    shuffle(bag).slice(0, mines).forEach(function (idx) { bombAt[idx] = true; });

    var step = 0;
    var busted = false;
    var landed = 0;

    var copy = cab("mine");
    var body = open(copy.title, fill(copy.sub, { mines: mines, tiles: tiles }));

    var meter = h("div", "mine__meter");
    var meterAmount = h("span", "mine__amount", "0");
    var meterLadder = h("span", "mine__ladder", "x1");
    meter.appendChild(meterAmount);
    meter.appendChild(meterLadder);
    body.appendChild(meter);

    var grid = h("div", "mine__grid");
    body.appendChild(grid);

    var cashBtn = h("button", "btn minigame__cash", "Cash out " + money(0));
    cashBtn.type = "button";
    cashBtn.disabled = true;
    opts.extra.appendChild(cashBtn);

    function current() {
      return Math.round(opts.base * ladder[step]);
    }

    function refresh() {
      var amt = busted ? 0 : current();
      meterAmount.textContent = money(amt);
      meterLadder.textContent = busted ? "bust" : "x" + ladder[step];
      cashBtn.textContent = "Cash out " + money(amt);
      cashBtn.disabled = busted || step === 0;
    }

    cashBtn.addEventListener("click", function () {
      if (busted || step === 0) return;
      var amount = current();
      window.Sfx.coin();
      opts.end(amount, "is-win", "Cashed out at x" + ladder[step]);
    });

    for (i = 0; i < tiles; i++) addTile(i);

    /* One closure per tile: sharing a loop variable would make every click hit the last tile. */
    function addTile(idx) {
      var tile = h("button", "mine", "");
      tile.type = "button";
      tile.dataset.tile = String(idx);
      tile.setAttribute("aria-label", "Tile " + (idx + 1));
      tile.addEventListener("click", function () {
        if (busted || tile.disabled) return;
        tile.disabled = true;
        if (bombAt[idx]) {
          busted = true;
          tile.textContent = copy.bomb;
          tile.classList.add("is-bomb");
          Array.prototype.forEach.call(grid.children, function (node) {
            node.disabled = true;
            if (bombAt[Number(node.dataset.tile)] && !node.textContent) node.textContent = copy.bomb;
          });
          window.Sfx.bust();
          refresh();
          opts.end(0, "is-bust", copy.busted);
          return;
        }
        landed++;
        step++;
        tile.textContent = copy.safe;
        tile.classList.add("is-gem");
        window.Sfx.reveal();
        if (landed >= tiles - mines) opts.end(current(), "is-win", copy.cleared);
        else refresh();
      });
      grid.appendChild(tile);
    }

    refresh();
  }

  function hunt(opts) {
    var hcopy = cab("hunt");
    var choicesLeft = M.HUNT_CHOICES;
    var body = open(hcopy.title,
      hcopy.sub + " Pick two tiles per choice. You get " + M.HUNT_CHOICES +
      " choices; matched pairs don't use one.");
    var meter = h("div", "hunt__meter");
    var grid = h("div", "hunt__grid");
    var pairCount = M.HUNT_TILES / 2;
    var prizes = M.HUNT_PRIZES.slice().sort(function (a, b) { return b - a; });
    var pairPrizes = [];
    var cards = [];
    var first = null;
    var matches = 0;
    var total = 0;
    var bestLabel = "";
    var locked = false;
    var done = false;
    var highPrize = Math.max.apply(null, M.HUNT_PRIZES);

    prizes.forEach(function (prize) {
      for (var i = 0; i < pairCount / prizes.length; i++) pairPrizes.push(prize);
    });
    pairPrizes = shuffle(pairPrizes);

    shuffle(HUNT_GLYPHS.slice(0, pairCount)).forEach(function (glyph, index) {
      var card = { glyph: glyph, pair: index, prize: pairPrizes[index] };
      cards.push(card, card);
    });
    cards = shuffle(cards);

    function refresh() {
      meter.textContent = "Choices " + (M.HUNT_CHOICES - choicesLeft) + " / " +
        M.HUNT_CHOICES + " · Matches " + matches;
    }

    function finishRound() {
      if (done) return;
      done = true;
      Array.prototype.forEach.call(grid.children, function (tile) { tile.disabled = true; });
      var amount = Math.round(total);
      var label = amount > 0
        ? matches + (matches === 1 ? " pair matched · " : " pairs matched · ") + bestLabel
        : hcopy.empty;
      opts.end(amount, amount > 0 ? "is-win" : "is-bust", label);
    }

    body.appendChild(meter);
    body.appendChild(grid);

    cards.forEach(function (card, index) {
      var tile = h("button", "hunt__tile", hcopy.glyph);
      tile.type = "button";
      tile.setAttribute("aria-label", "Covered tile " + (index + 1));
      tile.addEventListener("click", function () {
        if (done || locked || tile.disabled) return;
        tile.disabled = true;
        tile.textContent = card.glyph;
        tile.setAttribute("aria-label", "Tile " + (index + 1) + " showing " + card.glyph);
        tile.classList.add("is-revealed");

        if (!first) {
          first = { tile: tile, card: card };
          return;
        }

        var prior = first;
        first = null;

        if (prior.card.pair === card.pair) {
          matches++;
          prior.tile.classList.add("is-match");
          tile.classList.add("is-match");
          prior.tile.setAttribute("aria-label", "Matched " + card.glyph);
          tile.setAttribute("aria-label", "Matched " + card.glyph);
          var amount = Math.round(card.prize * opts.base * M.HUNT_BASE * M.HUNT_MATCH_SCALE);
          total += amount;
          if (card.prize >= highPrize) bestLabel = hcopy.best;
          else if (card.prize > 0 && !bestLabel) bestLabel = hcopy.good;
          window.Sfx.reveal();
          if (amount > 0) window.Sfx.coin();
          refresh();
          if (matches >= pairCount) finishRound();
          return;
        }

        choicesLeft--;
        refresh();
        locked = true;
        prior.tile.classList.add("is-mismatch");
        tile.classList.add("is-mismatch");
        window.Sfx.click();
        window.setTimeout(function () {
          [prior.tile, tile].forEach(function (node, choice) {
            node.disabled = false;
            node.textContent = hcopy.glyph;
            node.setAttribute("aria-label", "Covered tile " + (Number(node.dataset.tile) + 1));
            node.classList.remove("is-revealed", "is-mismatch");
          });
          locked = false;
          refresh();
          if (choicesLeft <= 0) finishRound();
        }, 650);
      });
      tile.dataset.tile = String(index);
      grid.appendChild(tile);
    });

    refresh();
  }

  function runeRecall(opts) {
    var glyphs = shuffle(["🔮", "💎", "🗝️"]).reduce(function (cards, glyph) {
      return cards.concat([{ glyph: glyph }, { glyph: glyph }]);
    }, []);
    var body = open("RUNE RECALL", "Find all three matching pairs. Fewer turns earn a bigger relic haul.");
    var meter = h("div", "questgame__meter", "Pairs 0 / 3 · Turns 0");
    var grid = h("div", "memory__grid");
    body.appendChild(meter);
    body.appendChild(grid);

    var first = null;
    var locked = false;
    var pairs = 0;
    var turns = 0;
    var matched = 0;
    var cards = shuffle(glyphs);

    function refresh() {
      meter.textContent = "Pairs " + pairs + " / 3 · Turns " + turns;
    }

    cards.forEach(function (card, index) {
      var tile = h("button", "memory__tile", "✦");
      tile.type = "button";
      tile.setAttribute("aria-label", "Hidden rune " + (index + 1));
      tile.dataset.card = String(index);
      tile.addEventListener("click", function () {
        if (locked || tile.disabled || tile === first) return;
        tile.textContent = card.glyph;
        tile.setAttribute("aria-label", card.glyph);
        tile.disabled = true;

        if (!first) {
          first = tile;
          return;
        }

        turns++;
        var firstIndex = Number(first.dataset.card);
        if (cards[firstIndex].glyph === card.glyph) {
          first.classList.add("is-match");
          tile.classList.add("is-match");
          matched += 2;
          pairs++;
          first = null;
          refresh();
          window.Sfx.reveal();
          if (matched === cards.length) {
            var multiplier = turns <= 5 ? 4 : turns <= 7 ? 2 : 1;
            opts.end(Math.round(opts.base * multiplier), "is-win",
              multiplier + "× relic haul · " + turns + " turns");
          }
          return;
        }

        locked = true;
        var prior = first;
        first = null;
        refresh();
        window.setTimeout(function () {
          [prior, tile].forEach(function (node) {
            node.disabled = false;
            node.textContent = "✦";
            node.setAttribute("aria-label", "Hidden rune " + (Number(node.dataset.card) + 1));
          });
          locked = false;
        }, 650);
      });
      grid.appendChild(tile);
    });
  }

  function emberRun(opts) {
    var stage = 0;
    var hazard = Math.floor(Math.random() * 3);
    var body = open("EMBER RUN", "Choose a safe trail through the ash. The reward rises each step, but one wrong turn ends the run.");
    var meter = h("div", "questgame__meter", "Trail 1 / 3 · Reward " + money(Math.round(opts.base * 1.5)));
    var grid = h("div", "dash__grid");
    body.appendChild(meter);
    body.appendChild(grid);

    var cash = h("button", "btn minigame__cash", "Cash out " + money(0));
    cash.type = "button";
    cash.disabled = true;
    opts.extra.insertBefore(cash, opts.extra.firstChild);

    function amount() {
      return Math.round(opts.base * (1 + stage * 0.5));
    }

    function paint() {
      grid.innerHTML = "";
      for (var lane = 0; lane < 3; lane++) {
        (function (choice) {
          var tile = h("button", "dash__tile", "➜");
          tile.type = "button";
          tile.setAttribute("aria-label", "Trail " + (choice + 1));
          tile.addEventListener("click", function () {
            if (choice === hazard) {
              tile.textContent = "🔥";
              tile.classList.add("is-hazard");
              Array.prototype.forEach.call(grid.children, function (node) { node.disabled = true; });
              window.Sfx.bust();
              opts.end(0, "is-bust", "The ash claimed this run");
              return;
            }

            tile.textContent = "✨";
            tile.classList.add("is-safe");
            Array.prototype.forEach.call(grid.children, function (node) { node.disabled = true; });
            stage++;
            window.Sfx.reveal();
            if (stage === 3) {
              opts.end(amount(), "is-win", "Trail conquered · 2.5×");
              return;
            }
            meter.textContent = "Trail " + (stage + 1) + " / 3 · Reward " + money(Math.round(opts.base * (1 + (stage + 1) * 0.5)));
            cash.textContent = "Cash out " + money(amount());
            cash.disabled = false;
            hazard = Math.floor(Math.random() * 3);
            window.setTimeout(paint, 450);
          });
          grid.appendChild(tile);
        })(lane);
      }
    }

    cash.addEventListener("click", function () {
      if (stage < 1) return;
      opts.end(amount(), "is-win", "Escaped with the trail reward");
    });

    paint();
  }

  /* play wires the overlay chrome once, then hands the builder an api with end()/extra. */
  function play(builder, opts) {
    return new Promise(function (resolve) {
      var cont = h("button", "btn minigame__done", "Continue");
      cont.type = "button";
      cont.disabled = true;
      var foot = h("div", "minigame__foot");
      foot.appendChild(cont);

      var settled = false;
      var amount = 0;

      function cleanup() {
        overlay.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey);
      }

      function leave() {
        if (!settled) { cleanup(); close(); resolve({ amount: 0 }); return; }
        cleanup();
        close();
        resolve({ amount: amount });
      }

      function onBackdrop(e) {
        if (e.target !== overlay) return;
        if (!settled) return;
        leave();
      }

      function onKey(e) {
        if (e.key !== "Escape") return;
        e.preventDefault();
        if (settled) leave();
      }

      var api = {
        base: opts.base,
        level: opts.level,
        initialColumn: opts.initialColumn,
        initialColumns: opts.initialColumns,
        extra: foot,
        end: function (value, cls, label) {
          if (settled) return;
          settled = true;
          amount = value;
          var row = h("div", "minigame__result " + cls);
          row.appendChild(h("span", "minigame__amount", (value > 0 ? "+" : "") + money(value)));
          row.appendChild(h("span", "minigame__label", label));
          foot.parentNode.insertBefore(row, foot);
          cont.disabled = false;
          window.Sfx.feature();
          cont.focus();
        }
      };

      overlay.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey);

      builder(api);
      panel.appendChild(foot);
      if (!overlay.contains(document.activeElement)) panel.focus();

      cont.addEventListener("click", function () {
        if (!settled) return;
        leave();
      });
    });
  }

  /* Sticky wilds: a 5x3 board with three respins. Any wild that lands locks in place and
     keeps substituting for later respins, and a fresh wild refills the counter, so the round
     keeps going for as long as the board keeps giving something back. */
  function sticky(opts) {
    var reels = M.STICKY_REELS;
    var rows = M.STICKY_ROWS;
    var spins = M.STICKY_SPINS;
    var theme = window.NeonReels && window.NeonReels.state.theme;
    var baseWild = M.theme(theme).baseWild;
    var initialColumns = Array.isArray(opts.initialColumns)
      ? opts.initialColumns
      : opts.initialColumn >= 0 && opts.initialColumn < reels ? [opts.initialColumn] : [];
    var columnMode = initialColumns.length > 0;
    var scopy = columnMode ? cab("column") : cab("sticky");
    var pool = M.buildPool(opts.level, theme);
    var lines = M.stickyLines(reels, rows);
    var scale = M.payScale(opts.level, reels, theme);
    var unit = opts.base * M.STICKY_BASE;
    var locked = [];
    var i, r;

    for (i = 0; i < reels; i++) {
      var isInitialColumn = columnMode && initialColumns.indexOf(i) !== -1;
      locked.push([isInitialColumn, isInitialColumn, isInitialColumn]);
    }

    var spinsLeft = spins;
    var used = 0;
    var roundWin = 0;
    var spinning = false;
    var done = false;

    var body = open(scopy.title, fill(scopy.sub, { spins: spins }));

    var meter = h("div", "sticky__meter");
    var meterWin = h("span", "sticky__amount", money(0));
    var meterState = h("span", "sticky__left", spins + " respins left");
    meter.appendChild(meterWin);
    meter.appendChild(meterState);
    body.appendChild(meter);

    var grid = h("div", "sticky__grid");
    grid.style.gridTemplateColumns = "repeat(" + reels + ", 1fr)";
    body.appendChild(grid);

    var spinBtn = h("button", "btn minigame__spin", "Spin");
    spinBtn.type = "button";
    var collectBtn = h("button", "btn minigame__done", "Collect " + money(0));
    collectBtn.type = "button";
    collectBtn.disabled = true;
    opts.extra.appendChild(spinBtn);
    opts.extra.appendChild(collectBtn);

    var reelEls = [];
    var cellEls = [];
    var glyphEls = [];
    var reelStartTimers = [];
    var reelSpinTimers = [];

    for (i = 0; i < reels; i++) {
      var reel = h("div", "sticky__reel");
      var column = [];
      var glyphColumn = [];
      for (r = 0; r < rows; r++) {
        var cell = h("div", "sticky__cell", "");
        var glyph = h("span", "sticky__glyph", "");
        cell.setAttribute("aria-label", "Reel " + (i + 1) + " row " + (r + 1));
        cell.appendChild(glyph);
        reel.appendChild(cell);
        column.push(cell);
        glyphColumn.push(glyph);
      }
      grid.appendChild(reel);
      reelEls.push(reel);
      cellEls.push(column);
      glyphEls.push(glyphColumn);
    }

    function paint(cols) {
      for (var reel = 0; reel < reels; reel++) {
        for (var row = 0; row < rows; row++) {
          var cell = cellEls[reel][row];
          glyphEls[reel][row].textContent = cols[reel][row].glyph;
          cell.classList.toggle("is-sticky", !!locked[reel][row]);
        }
      }
    }

    function lockWilds(cols) {
      var fresh = 0;
      for (var reel = 0; reel < reels; reel++) {
        for (var row = 0; row < rows; row++) {
          if (!locked[reel][row] && cols[reel][row].isWild) { locked[reel][row] = true; fresh++; }
        }
      }
      return fresh;
    }

    function lockedCount() {
      var n = 0;
      locked.forEach(function (col) { col.forEach(function (on) { if (on) n++; }); });
      return n;
    }

    var refilled = false;

    function refresh() {
      var amount = Math.round(roundWin);
      var wilds = lockedCount();
      meterWin.textContent = money(amount);
      meterState.textContent = refilled
        ? spins + " respins back · " + wilds + " wild" + (wilds === 1 ? "" : "s") + " locked"
        : spinsLeft + " respin" + (spinsLeft === 1 ? "" : "s") +
          " left · " + wilds + " wild" + (wilds === 1 ? "" : "s") + " locked";
      refilled = false;
      spinBtn.textContent = spinsLeft > 0 ? "Respin (" + spinsLeft + ")" : "No respins left";
      spinBtn.disabled = spinning || done || spinsLeft <= 0;
      collectBtn.textContent = "Collect " + money(amount);
      collectBtn.disabled = done || spinning || roundWin <= 0;
    }

    function land() {
      var cols = M.stickyColumns(reels, rows, pool, locked, undefined, baseWild);
      var result = M.evaluate(cols, lines, opts.level, 1, scale, theme);
      roundWin += result.total * unit;
      spinsLeft--;
      used++;

      var fresh = lockWilds(cols);
      /* A fresh wild refills the counter, so the round only ends when a spin gives nothing
         new to lock. The cap keeps that from running forever. */
      refilled = fresh > 0;
      if (refilled) spinsLeft = spins;
      if (used >= M.STICKY_MAX_SPINS) spinsLeft = 0;
      paint(cols);
      result.cells.forEach(function (key) {
        var parts = key.split(":");
        cellEls[Number(parts[0])][Number(parts[1])].classList.add("is-lit");
      });

      if (result.total > 0) window.Sfx.reveal(); else window.Sfx.click();
      refresh();
      if (spinsLeft <= 0) finishRound();
    }

    function finishRound() {
      done = true;
      spinBtn.disabled = true;
      collectBtn.disabled = true;
      var amount = Math.round(roundWin);
      var wilds = lockedCount();
      opts.end(amount, amount > 0 ? "is-win" : "is-bust",
        amount > 0 ? used + " spins · " + wilds + " wilds locked" : scopy.empty);
    }

    function startReelSpin(reelIndex) {
      var frame = reelIndex * rows;
      reelEls[reelIndex].classList.add("is-spinning");
      reelSpinTimers[reelIndex] = window.setInterval(function () {
        for (var row = rows - 1; row >= 0; row--) {
          if (!locked[reelIndex][row]) {
            var sourceRow = row - 1;
            glyphEls[reelIndex][row].textContent =
              sourceRow >= 0 && !locked[reelIndex][sourceRow]
                ? glyphEls[reelIndex][sourceRow].textContent
                : pool[frame++ % pool.length].glyph;
          }
        }
      }, 70);
    }

    function stopReelSpins() {
      for (var reel = 0; reel < reels; reel++) {
        window.clearTimeout(reelStartTimers[reel]);
        window.clearInterval(reelSpinTimers[reel]);
        reelEls[reel].classList.remove("is-spinning");
      }
    }

    spinBtn.addEventListener("click", function () {
      if (spinning || done || spinsLeft <= 0) return;
      spinning = true;
      refresh();
      reelEls.forEach(function (reel, index) {
        reelStartTimers[index] = window.setTimeout(function () {
          if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          startReelSpin(index);
        }, index * 70);
      });

      window.setTimeout(function () {
        stopReelSpins();
        Array.prototype.forEach.call(grid.querySelectorAll(".sticky__cell"), function (cell) {
          cell.classList.remove("is-lit");
        });
        spinning = false;
        land();
      }, 850 + reels * 70);
    });

    collectBtn.addEventListener("click", function () {
      if (done || spinning || roundWin <= 0) return;
      window.Sfx.coin();
      finishRound();
    });

    paint(M.stickyColumns(reels, rows, pool, locked, undefined, baseWild));
    refresh();
  }

  window.MiniGames = {
    hunt: function (opts) { return play(hunt, opts); },
    mine: function (opts) { return play(mine, opts); },
    memory: function (opts) { return play(runeRecall, opts); },
    dash: function (opts) { return play(emberRun, opts); },
    sticky: function (opts) { return play(sticky, opts); },
    column: function (opts) {
      var initialColumns = [];
      if (Array.isArray(opts.initialColumns)) {
        for (var i = 0; i < Math.min(opts.initialColumns.length, M.STICKY_REELS); i++) {
          initialColumns.push(i);
        }
      } else if (opts.column >= 0) {
        initialColumns.push(opts.column % M.STICKY_REELS);
      }
      return play(sticky, {
        base: opts.base,
        level: opts.level,
        initialColumns: initialColumns
      });
    },
    close: close,
    isOpen: function () { return !!overlay && !overlay.hidden; }
  };
})();
