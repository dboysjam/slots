/* Mini games opened by feature wilds. Each returns a promise that resolves with the
   credits won once the player continues out of the round. */
(function () {
  "use strict";

  var M = window.SlotModel;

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

    var cashBtn = h("button", "btn minigame__cash", "Cash out 0");
    cashBtn.type = "button";
    cashBtn.disabled = true;
    opts.extra.appendChild(cashBtn);

    function current() {
      return Math.round(opts.base * ladder[step]);
    }

    function refresh() {
      var amt = busted ? 0 : current();
      meterAmount.textContent = String(amt);
      meterLadder.textContent = busted ? "bust" : "x" + ladder[step];
      cashBtn.textContent = "Cash out " + amt;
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
    var prizes = shuffle(M.HUNT_PRIZES);
    var picked = false;

    var hcopy = cab("hunt");
    var body = open(hcopy.title, hcopy.sub);
    var row = h("div", "chests");
    body.appendChild(row);

    prizes.forEach(function (prize, i) {
      var chest = h("button", "chest", hcopy.glyph);
      chest.type = "button";
      chest.setAttribute("aria-label", "Chest " + (i + 1));
      chest.addEventListener("click", function () {
        if (picked) return;
        picked = true;
        var amount = Math.round(prize * opts.base * M.HUNT_BASE);
        Array.prototype.forEach.call(row.children, function (node, j) {
          node.disabled = true;
          if (j === i) node.classList.add("is-open");
        });
        if (amount > 0) { window.Sfx.reveal(); window.Sfx.coin(); } else window.Sfx.bust();
        opts.end(amount, amount > 0 ? "is-win" : "is-bust",
          prize > 1 ? hcopy.best : prize > 0 ? hcopy.good : hcopy.empty);
      });
      row.appendChild(chest);
    });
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
        extra: foot,
        end: function (value, cls, label) {
          if (settled) return;
          settled = true;
          amount = value;
          var row = h("div", "minigame__result " + cls);
          row.appendChild(h("span", "minigame__amount", (value > 0 ? "+" : "") + value));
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
    var pool = M.buildPool(opts.level, theme);
    var lines = M.stickyLines(reels, rows);
    var scale = M.payScale(opts.level, reels, theme);
    var unit = opts.base * M.STICKY_BASE;
    var locked = [];
    var i, r;

    for (i = 0; i < reels; i++) locked.push([false, false, false]);

    var spinsLeft = spins;
    var used = 0;
    var roundWin = 0;
    var spinning = false;
    var done = false;

    var scopy = cab("sticky");
    var body = open(scopy.title, fill(scopy.sub, { spins: spins }));

    var meter = h("div", "sticky__meter");
    var meterWin = h("span", "sticky__amount", "0");
    var meterState = h("span", "sticky__left", spins + " respins left");
    meter.appendChild(meterWin);
    meter.appendChild(meterState);
    body.appendChild(meter);

    var grid = h("div", "sticky__grid");
    grid.style.gridTemplateColumns = "repeat(" + reels + ", 1fr)";
    body.appendChild(grid);

    var spinBtn = h("button", "btn minigame__spin", "Spin");
    spinBtn.type = "button";
    var collectBtn = h("button", "btn minigame__done", "Collect 0");
    collectBtn.type = "button";
    collectBtn.disabled = true;
    opts.extra.appendChild(spinBtn);
    opts.extra.appendChild(collectBtn);

    var reelEls = [];
    var cellEls = [];

    for (i = 0; i < reels; i++) {
      var reel = h("div", "sticky__reel");
      var column = [];
      for (r = 0; r < rows; r++) {
        var cell = h("div", "sticky__cell", "");
        cell.setAttribute("aria-label", "Reel " + (i + 1) + " row " + (r + 1));
        reel.appendChild(cell);
        column.push(cell);
      }
      grid.appendChild(reel);
      reelEls.push(reel);
      cellEls.push(column);
    }

    function paint(cols) {
      for (var reel = 0; reel < reels; reel++) {
        for (var row = 0; row < rows; row++) {
          var cell = cellEls[reel][row];
          cell.textContent = cols[reel][row].glyph;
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
      meterWin.textContent = String(amount);
      meterState.textContent = refilled
        ? spins + " respins back · " + wilds + " wild" + (wilds === 1 ? "" : "s") + " locked"
        : spinsLeft + " respin" + (spinsLeft === 1 ? "" : "s") +
          " left · " + wilds + " wild" + (wilds === 1 ? "" : "s") + " locked";
      refilled = false;
      spinBtn.textContent = spinsLeft > 0 ? "Respin (" + spinsLeft + ")" : "No respins left";
      spinBtn.disabled = spinning || done || spinsLeft <= 0;
      collectBtn.textContent = "Collect " + amount;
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

    spinBtn.addEventListener("click", function () {
      if (spinning || done || spinsLeft <= 0) return;
      spinning = true;
      refresh();
      reelEls.forEach(function (reel, index) {
        window.setTimeout(function () { reel.classList.add("is-spinning"); }, index * 70);
      });

      window.setTimeout(function () {
        reelEls.forEach(function (reel) { reel.classList.remove("is-spinning"); });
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
    sticky: function (opts) { return play(sticky, opts); },
    close: close,
    isOpen: function () { return !!overlay && !overlay.hidden; }
  };
})();
