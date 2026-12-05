(function () {
  "use strict";

  var dialog = document.getElementById("lucid-dialog");
  if (!dialog) return;

  var board = document.getElementById("lucid-board");
  var status = document.getElementById("lucid-status");
  var movesLabel = document.getElementById("lucid-moves");
  var undoButton = document.getElementById("lucid-undo");
  var gridSize = 5;
  var sourceIndex;
  var beaconIndex;
  var phaseNames = ["cyan", "violet", "amber"];
  var directions = ["N", "E", "S", "W"];
  var clockwise = { N: "E", E: "S", S: "W", W: "N" };
  var vectors = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  var opposite = { N: "S", E: "W", S: "N", W: "E" };
  var puzzle;
  var history = [];

  function cellIndex(row, col) {
    return row * gridSize + col;
  }

  function directionBetween(from, to) {
    for (var i = 0; i < directions.length; i++) {
      var direction = directions[i];
      if (from[0] + vectors[direction][0] === to[0] &&
          from[1] + vectors[direction][1] === to[1]) return direction;
    }
    return null;
  }

  function rotatePorts(ports, rotation) {
    return ports.map(function (port) {
      var side = port;
      for (var i = 0; i < rotation; i++) side = clockwise[side];
      return side;
    });
  }

  function playerLevel() {
    var level = window.NeonReels && window.NeonReels.state
      ? Number(window.NeonReels.state.level)
      : 1;
    return Number.isFinite(level) && level > 0 ? Math.floor(level) : 1;
  }

  function difficultyForLevel(level) {
    return level < 5 ? "Easy" : level < 10 ? "Medium" : "Expert";
  }

  function createPuzzle() {
    var level = playerLevel();
    var difficulty = difficultyForLevel(level);
    var config;
    if (difficulty === "Easy") {
      config = {
        gridSize: 5,
        phaseCount: 2,
        source: [2, 0],
        beacon: [2, 4],
        junctions: [[2, 1], [2, 3]],
        prisms: [[3, 2]],
        gates: [[1, 3, 1], [3, 3, 1]],
        spurs: 4,
        paths: [
          [[2, 0], [2, 1]],
          [[2, 1], [1, 1], [1, 2], [1, 3], [2, 3]],
          [[2, 1], [3, 1], [3, 2], [3, 3], [2, 3]],
          [[2, 3], [2, 4]]
        ]
      };
    } else if (difficulty === "Medium") {
      config = {
        gridSize: 7,
        phaseCount: 2,
        source: [3, 0],
        beacon: [3, 6],
        junctions: [[3, 1], [3, 4]],
        prisms: [[5, 2]],
        gates: [[1, 4, 1], [5, 4, 1]],
        spurs: 12,
        paths: [
          [[3, 0], [3, 1]],
          [[3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [1, 4], [2, 4], [3, 4]],
          [[3, 1], [4, 1], [5, 1], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4]],
          [[3, 4], [3, 5], [3, 6]]
        ]
      };
    } else {
      var upperRow = Math.random() < 0.5 ? 2 : 6;
      var lowerRow = 8 - upperRow;
      var upperConnector = upperRow < 4 ? upperRow + 1 : upperRow - 1;
      var lowerConnector = lowerRow < 4 ? lowerRow + 1 : lowerRow - 1;
      config = {
        gridSize: 9,
        phaseCount: 3,
        source: [4, 0],
        beacon: [4, 8],
        junctions: [[4, 1], [4, 3], [4, 5], [4, 7]],
        prisms: [[lowerRow, 2], [lowerRow, 6]],
        gates: [[upperRow, 3, 1], [lowerRow, 3, 1],
          [upperRow, 7, 2], [lowerRow, 7, 2]],
        spurs: 22,
        paths: [
          [[4, 0], [4, 1]],
          [[4, 1], [upperConnector, 1], [upperRow, 1], [upperRow, 2], [upperRow, 3],
            [upperConnector, 3], [4, 3]],
          [[4, 1], [lowerConnector, 1], [lowerRow, 1], [lowerRow, 2], [lowerRow, 3],
            [lowerConnector, 3], [4, 3]],
          [[4, 3], [4, 4], [4, 5]],
          [[4, 5], [upperConnector, 5], [upperRow, 5], [upperRow, 6], [upperRow, 7],
            [upperConnector, 7], [4, 7]],
          [[4, 5], [lowerConnector, 5], [lowerRow, 5], [lowerRow, 6], [lowerRow, 7],
            [lowerConnector, 7], [4, 7]],
          [[4, 7], [4, 8]]
        ]
      };
    }

    gridSize = config.gridSize;
    sourceIndex = cellIndex(config.source[0], config.source[1]);
    beaconIndex = cellIndex(config.beacon[0], config.beacon[1]);
    var cellCount = gridSize * gridSize;
    var junctions = config.junctions.map(function (cell) {
      return cellIndex(cell[0], cell[1]);
    });
    var prisms = config.prisms.map(function (cell) {
      return cellIndex(cell[0], cell[1]);
    });
    var gatePhases = {};
    config.gates.forEach(function (gate) {
      gatePhases[cellIndex(gate[0], gate[1])] = gate[2];
    });
    var portsByCell = {};
    config.paths.forEach(function (path) {
      for (var i = 0; i < path.length - 1; i++) {
        var fromIndex = cellIndex(path[i][0], path[i][1]);
        var toIndex = cellIndex(path[i + 1][0], path[i + 1][1]);
        var fromPort = directionBetween(path[i], path[i + 1]);
        var toPort = opposite[fromPort];
        portsByCell[fromIndex] = portsByCell[fromIndex] || [];
        portsByCell[toIndex] = portsByCell[toIndex] || [];
        if (portsByCell[fromIndex].indexOf(fromPort) === -1) portsByCell[fromIndex].push(fromPort);
        if (portsByCell[toIndex].indexOf(toPort) === -1) portsByCell[toIndex].push(toPort);
      }
    });

    var tiles = [];
    for (var cell = 0; cell < cellCount; cell++) {
      if (!portsByCell[cell]) {
        tiles.push({ kind: "empty", ports: [], rotation: 0, fixed: true });
        continue;
      }
      var kind = cell === sourceIndex ? "source" : cell === beaconIndex ? "beacon" :
        junctions.indexOf(cell) !== -1 ? "junction" :
          prisms.indexOf(cell) !== -1 ? "prism" :
            gatePhases[cell] !== undefined ? "gate" : "pipe";
      tiles.push({
        kind: kind,
        ports: portsByCell[cell],
        rotation: kind === "source" || kind === "beacon" ? 0 : Math.floor(Math.random() * 4),
        requiredPhase: gatePhases[cell] !== undefined ? gatePhases[cell] :
          kind === "beacon" ? config.phaseCount - 1 : null,
        fixed: kind === "source" || kind === "beacon"
      });
    }

    var emptyCells = [];
    tiles.forEach(function (tile, index) {
      if (tile.kind === "empty") emptyCells.push(index);
    });
    for (var spur = 0; spur < config.spurs; spur++) {
      var pick = Math.floor(Math.random() * emptyCells.length);
      var spurIndex = emptyCells.splice(pick, 1)[0];
      tiles[spurIndex] = {
        kind: "spur",
        ports: [directions[Math.floor(Math.random() * directions.length)]],
        rotation: Math.floor(Math.random() * 4),
        fixed: false
      };
    }

    return {
      tiles: tiles,
      moves: 0,
      level: level,
      tier: difficulty,
      phaseCount: config.phaseCount
    };
  }

  function portsAt(index) {
    return rotatePorts(puzzle.tiles[index].ports, puzzle.tiles[index].rotation);
  }

  function recordPhase(phases, index, phase) {
    phases[index] = phases[index] || {};
    phases[index][phase] = true;
  }

  function traceSignal() {
    var powered = {};
    var blocked = {};
    var queue = [{ index: sourceIndex, phase: 0 }];
    var seen = {};
    var complete = false;
    seen[sourceIndex + ":0"] = true;
    recordPhase(powered, sourceIndex, 0);

    while (queue.length) {
      var signal = queue.shift();
      var row = Math.floor(signal.index / gridSize);
      var col = signal.index % gridSize;
      portsAt(signal.index).forEach(function (port) {
        var nextRow = row + vectors[port][0];
        var nextCol = col + vectors[port][1];
        if (nextRow < 0 || nextRow >= gridSize || nextCol < 0 || nextCol >= gridSize) return;
        var next = cellIndex(nextRow, nextCol);
        if (next === sourceIndex || portsAt(next).indexOf(opposite[port]) === -1) return;

        var tile = puzzle.tiles[next];
        if (tile.kind === "gate" || tile.kind === "beacon") {
          if (signal.phase !== tile.requiredPhase) {
            recordPhase(blocked, next, signal.phase);
            return;
          }
          recordPhase(powered, next, signal.phase);
          if (tile.kind === "beacon") {
            complete = true;
            return;
          }
        }

        var nextPhase = tile.kind === "prism" ? (signal.phase + 1) % puzzle.phaseCount : signal.phase;
        recordPhase(powered, next, nextPhase);
        var state = next + ":" + nextPhase;
        if (seen[state]) return;
        seen[state] = true;
        queue.push({ index: next, phase: nextPhase });
      });
    }
    return { powered: powered, blocked: blocked, complete: complete };
  }

  function pathMarkup(tile) {
    return rotatePorts(tile.ports, tile.rotation).map(function (port) {
      var end = { N: "50 13", E: "87 50", S: "50 87", W: "13 50" }[port];
      return '<path d="M50 50 L' + end + '"></path>';
    }).join("");
  }

  function tileMarkup(tile, index, powered, blocked, complete) {
    if (tile.kind === "empty") {
      return '<span class="lucid-void" aria-hidden="true"></span>';
    }
    var classes = "lucid-tile is-" + tile.kind;
    if (tile.kind === "gate") {
      classes += tile.requiredPhase === 1 ? " is-violet-gate" : " is-amber-gate";
    }
    if (powered[0]) classes += " is-powered-cyan";
    if (powered[1]) classes += " is-powered-violet";
    if (powered[2]) classes += " is-powered-amber";
    if (Object.keys(blocked).length) classes += " is-blocked";
    if (complete) classes += " is-complete";
    var svg = '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      pathMarkup(tile) + '<circle cx="50" cy="50" r="7"></circle></svg>';
    var icon = tile.kind === "source" ? '<span aria-hidden="true">✦</span>' :
      tile.kind === "beacon" ? '<span aria-hidden="true">✧</span>' :
        tile.kind === "prism" ? '<span aria-hidden="true">◈</span>' :
          tile.kind === "gate" ? '<span aria-hidden="true">' +
            phaseNames[tile.requiredPhase].charAt(0).toUpperCase() + "</span>" :
            tile.kind === "junction" ? '<span aria-hidden="true">✣</span>' : "";

    if (tile.fixed) {
      var label = tile.kind === "source" ? "Cyan signal source" :
        phaseNames[tile.requiredPhase].charAt(0).toUpperCase() +
          phaseNames[tile.requiredPhase].slice(1) + " beacon";
      return '<div class="' + classes + '" role="img" aria-label="' + label + '">' +
        svg + icon + "</div>";
    }
    var sides = rotatePorts(tile.ports, tile.rotation).join(", ");
    var description = tile.kind === "spur" ? "dead-end fragment" :
      tile.kind === "prism" ? "phase prism" :
        tile.kind === "gate" ? phaseNames[tile.requiredPhase] + " phase gate" :
          tile.kind === "junction" ? "three-way junction" : "circuit fragment";
    var phaseHint = tile.kind === "prism" ? ", advances the signal one phase" :
      tile.kind === "gate" ? ", opens for " + phaseNames[tile.requiredPhase] + " only" : "";
    return '<button class="' + classes + '" type="button" data-index="' + index +
      '" aria-label="' + description + ", open sides " + sides + phaseHint + ', rotate clockwise"' +
      (complete ? " disabled" : "") + ">" +
      svg + icon + "</button>";
  }

  function render() {
    var trace = traceSignal();
    board.style.setProperty("--lucid-grid-size", gridSize);
    board.setAttribute("aria-label", gridSize + " by " + gridSize + " " +
      puzzle.tier.toLowerCase() + " phase circuit");
    board.innerHTML = puzzle.tiles.map(function (tile, index) {
      return tileMarkup(tile, index, trace.powered[index] || {}, trace.blocked[index] || {},
        trace.complete);
    }).join("");
    document.getElementById("lucid-tier").textContent =
      puzzle.tier.toUpperCase() + " · LEVEL " + puzzle.level + " · " + gridSize + " × " + gridSize;
    document.getElementById("lucid-instructions").textContent = puzzle.phaseCount === 3
      ? "Route CYAN → VIOLET → AMBER through both prism stages. Gates pass only their matching signal."
      : "Route CYAN → VIOLET through one prism. Gates pass only violet; one branch is a decoy.";
    document.getElementById("lucid-amber-gate-legend").hidden = puzzle.phaseCount !== 3;
    document.getElementById("lucid-beacon-legend").textContent = puzzle.phaseCount === 3
      ? "AMBER BEACON"
      : "VIOLET BEACON";
    movesLabel.textContent = "Rotations: " + puzzle.moves;
    undoButton.disabled = history.length === 0;
    var rejectedCyan = false;
    var rejectedViolet = false;
    Object.keys(trace.blocked).forEach(function (index) {
      rejectedCyan = rejectedCyan || !!trace.blocked[index][0];
      rejectedViolet = rejectedViolet || !!trace.blocked[index][1];
    });
    status.textContent = trace.complete
      ? phaseNames[puzzle.phaseCount - 1].charAt(0).toUpperCase() +
        phaseNames[puzzle.phaseCount - 1].slice(1) + " reached the beacon. " +
        (puzzle.phaseCount === 3 ? "Two-stage circuit solved." : "Circuit solved.")
      : puzzle.phaseCount === 3 && rejectedViolet
        ? "Amber gate rejected the violet pulse. Route through the second prism."
        : rejectedCyan
          ? "Violet gate rejected the cyan pulse. Route through the first prism."
          : puzzle.phaseCount === 3
            ? "Route cyan through two prisms: violet, then amber."
            : "Connect cyan to the violet beacon through one prism.";
    dialog.classList.toggle("is-solved", trace.complete);
  }

  function newPuzzle() {
    puzzle = createPuzzle();
    history = [];
    if (traceSignal().complete) {
      var entry = sourceIndex + 1;
      while (portsAt(entry).indexOf("W") !== -1) {
        puzzle.tiles[entry].rotation = (puzzle.tiles[entry].rotation + 1) % 4;
      }
    }
    render();
  }

  function rotateTile(index) {
    var tile = puzzle.tiles[index];
    if (!tile || tile.fixed || traceSignal().complete) return;
    history.push({ index: index, rotation: tile.rotation });
    tile.rotation = (tile.rotation + 1) % 4;
    puzzle.moves++;
    render();
  }

  board.addEventListener("click", function (event) {
    var tile = event.target.closest(".lucid-tile[data-index]");
    if (tile) rotateTile(Number(tile.dataset.index));
  });
  document.getElementById("lucid-open").addEventListener("click", function () {
    var level = playerLevel();
    if (!puzzle || puzzle.tier !== difficultyForLevel(level)) {
      newPuzzle();
    } else {
      puzzle.level = level;
      render();
    }
    dialog.showModal();
    document.getElementById("lucid-close").focus();
  });
  document.getElementById("lucid-close").addEventListener("click", function () {
    dialog.close();
  });
  document.getElementById("lucid-new").addEventListener("click", newPuzzle);
  undoButton.addEventListener("click", function () {
    var move = history.pop();
    if (!move) return;
    puzzle.tiles[move.index].rotation = move.rotation;
    puzzle.moves--;
    render();
  });
})();
