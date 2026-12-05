(function () {
  "use strict";

  var suits = [
    { key: "spades", glyph: "♠", color: "black" },
    { key: "hearts", glyph: "♥", color: "red" },
    { key: "clubs", glyph: "♣", color: "black" },
    { key: "diamonds", glyph: "♦", color: "red" }
  ];
  var ranks = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var names = ["", "Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight",
    "Nine", "Ten", "Jack", "Queen", "King"];
  var dialog = document.getElementById("solitaire-dialog");
  var board = document.getElementById("solitaire-board");
  var modeSelect = document.getElementById("solitaire-mode");
  var status = document.getElementById("solitaire-status");
  var movesLabel = document.getElementById("solitaire-moves");
  var undoButton = document.getElementById("solitaire-undo");
  var game = null;
  var selected = null;
  var undoStack = [];
  var nextId = 0;

  function makeDeck(suitKeys, copies) {
    var deck = [];
    var i, suitIndex, rank, copy;
    for (copy = 0; copy < copies; copy++) {
      for (suitIndex = 0; suitIndex < suitKeys.length; suitIndex++) {
        var suit = suits.filter(function (item) { return item.key === suitKeys[suitIndex]; })[0];
        for (rank = 1; rank <= 13; rank++) {
          deck.push({
            id: nextId++,
            suit: suit.key,
            glyph: suit.glyph,
            color: suit.color,
            rank: rank,
            faceUp: false
          });
        }
      }
    }
    for (i = deck.length - 1; i > 0; i--) {
      var swap = Math.floor(Math.random() * (i + 1));
      var card = deck[i];
      deck[i] = deck[swap];
      deck[swap] = card;
    }
    return deck;
  }

  function createKlondike() {
    var deck = makeDeck(suits.map(function (suit) { return suit.key; }), 1);
    var tableau = [];
    for (var pile = 0; pile < 7; pile++) {
      tableau[pile] = [];
      for (var row = 0; row <= pile; row++) {
        var card = deck.pop();
        card.faceUp = row === pile;
        tableau[pile].push(card);
      }
    }
    return {
      mode: "klondike",
      stock: deck,
      waste: [],
      tableau: tableau,
      foundations: { spades: [], hearts: [], clubs: [], diamonds: [] },
      moves: 0
    };
  }

  function createSpider() {
    var deck = makeDeck(["spades"], 8);
    var tableau = [];
    for (var pile = 0; pile < 10; pile++) {
      tableau[pile] = [];
      var count = pile < 4 ? 6 : 5;
      for (var row = 0; row < count; row++) {
        var card = deck.pop();
        card.faceUp = row === count - 1;
        tableau[pile].push(card);
      }
    }
    return { mode: "spider", stock: deck, tableau: tableau, completedRuns: 0, moves: 0 };
  }

  function createPyramid() {
    var deck = makeDeck(suits.map(function (suit) { return suit.key; }), 1);
    var pyramid = [];
    for (var row = 0; row < 7; row++) {
      pyramid[row] = [];
      for (var col = 0; col <= row; col++) {
        var card = deck.pop();
        card.faceUp = true;
        pyramid[row].push(card);
      }
    }
    return { mode: "pyramid", stock: deck, waste: [], pyramid: pyramid, moves: 0 };
  }

  function startGame() {
    selected = null;
    undoStack = [];
    nextId = 0;
    if (modeSelect.value === "spider") game = createSpider();
    else if (modeSelect.value === "pyramid") game = createPyramid();
    else game = createKlondike();
    setStatus(instructions());
    render();
  }

  function instructions() {
    if (game.mode === "spider") return "Build same-suit runs from King to Ace. Empty columns accept any card.";
    if (game.mode === "pyramid") return "Pair exposed cards to make 13. Kings clear alone; recycle the stock when needed.";
    return "Build down in alternating colors; build foundations up by suit: Ace, 2, 3 … King.";
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function saveUndo() {
    undoStack.push(JSON.stringify(game));
    if (undoStack.length > 150) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    game = JSON.parse(undoStack.pop());
    selected = null;
    setStatus("Move undone.");
    render();
  }

  function cardName(card) {
    var suit = suits.filter(function (item) { return item.key === card.suit; })[0];
    return names[card.rank] + " of " + suit.key;
  }

  function cardMarkup(card, zone, pile, index, extraAttrs, isSelected) {
    var attrs = extraAttrs || "";
    if (!card.faceUp) {
      return '<button class="solitaire-card is-back" type="button" disabled aria-label="Face-down card"' +
        attrs + '></button>';
    }
    var selectedClass = isSelected ? " is-selected" : "";
    var colorClass = card.color === "red" ? " is-red" : "";
    var suitClass = " is-suit-" + card.suit;
    var foundationClass = zone === "foundation" ? " is-foundation" : "";
    var destination = zone ? ' data-zone="' + zone + '"' : "";
    if (pile !== undefined && pile !== null) destination += ' data-pile="' + pile + '"';
    if (index !== undefined && index !== null) destination += ' data-index="' + index + '"';
    return '<button class="solitaire-card is-face-up' + colorClass + suitClass + foundationClass + selectedClass +
      '" type="button" aria-label="' + cardName(card) + '"' + destination + attrs + '>' +
      '<span class="solitaire-card__corner"><b>' + ranks[card.rank] + '</b><i>' + card.glyph +
      '</i></span><span class="solitaire-card__pip" aria-hidden="true">' + card.glyph +
      '</span><span class="solitaire-card__corner is-bottom" aria-hidden="true"><b>' +
      ranks[card.rank] + '</b><i>' + card.glyph + '</i></span></button>';
  }

  function isSelectedCard(zone, pile, index) {
    if (!selected || selected.zone !== zone) return false;
    if (zone === "tableau" && selected.pile === pile) return index >= selected.index;
    return selected.pile === pile && selected.index === index;
  }

  function pileMarkup(pile, index, zone) {
    var attrs = zone === "tableau"
      ? ' data-drop-zone="tableau" data-pile="' + index + '"'
      : ' data-drop-zone="spider" data-pile="' + index + '"';
    var html = '<div class="solitaire-pile" role="group" aria-label="Column ' + (index + 1) + '"' + attrs + '>';
    if (!pile.length) {
      html += '<span class="solitaire__empty">Empty</span>';
    } else {
      pile.forEach(function (card, cardIndex) {
        html += cardMarkup(card, zone, index, cardIndex, "",
          isSelectedCard(zone, index, cardIndex));
      });
    }
    return html + "</div>";
  }

  function pileGrid(piles, zone, minWidth) {
    return '<div class="solitaire__piles" style="--pile-count:' + piles.length +
      ";--min-pile-w:" + minWidth + 'px">' +
      piles.map(function (pile, index) { return pileMarkup(pile, index, zone); }).join("") +
      "</div>";
  }

  function slotMarkup(suit) {
    var pile = game.foundations[suit.key];
    if (!pile.length) {
      return '<button class="solitaire__slot" type="button" data-drop-foundation="' + suit.key +
        '" aria-label="' + suit.key + ' foundation">' + suit.glyph + "</button>";
    }
    return '<div class="solitaire__slot" data-drop-foundation="' + suit.key + '" role="group" aria-label="' +
      suit.key + ' foundation">' + cardMarkup(pile[pile.length - 1], "foundation", suit.key,
        pile.length - 1, "", isSelectedCard("foundation", suit.key, pile.length - 1)) + "</div>";
  }

  function stockMarkup(label, action, count, canRecycle) {
    var text = count > 0 ? '<span class="solitaire__stock-count">' + count + "</span>" :
      canRecycle ? "↻" : "—";
    var back = count > 0 ? '<span class="solitaire-card is-back" aria-hidden="true"></span>' : "";
    return '<button class="solitaire__stock" type="button" data-action="' + action +
      '" data-count="' + count + '" aria-label="' + label + (count ? ", " + count + " cards" : "") +
      '"' + (count || canRecycle ? "" : " disabled") + ">" + back + text + "</button>";
  }

  function renderKlondike() {
    var wasteCard = game.waste.length ? game.waste[game.waste.length - 1] : null;
    var html = '<div class="solitaire__topline">';
    html += stockMarkup("Draw or recycle stock", "klondike-stock", game.stock.length,
      game.stock.length === 0 && game.waste.length > 0);
    html += '<div class="solitaire__slot" data-drop-zone="waste" aria-label="Waste pile">' +
      (wasteCard ? cardMarkup(wasteCard, "waste", 0, game.waste.length - 1, "",
        isSelectedCard("waste", 0, game.waste.length - 1)) : "Waste") + "</div>";
    html += '<span class="solitaire__spacer"></span>';
    suits.forEach(function (suit) { html += slotMarkup(suit); });
    html += "</div>" + pileGrid(game.tableau, "tableau", 40);
    board.innerHTML = html;
  }

  function renderSpider() {
    var html = '<div class="solitaire__topline">' +
      stockMarkup("Deal one card to each column", "spider-stock", game.stock.length, false) +
      '<span class="solitaire__moves">Completed runs: ' + game.completedRuns + " / 8</span></div>";
    html += pileGrid(game.tableau, "tableau", 31);
    board.innerHTML = html;
  }

  function isPyramidExposed(row, col) {
    if (!game.pyramid[row][col]) return false;
    if (row === 6) return true;
    return !game.pyramid[row + 1][col] && !game.pyramid[row + 1][col + 1];
  }

  function renderPyramid() {
    var wasteCard = game.waste.length ? game.waste[game.waste.length - 1] : null;
    var html = '<div class="solitaire__topline">' +
      stockMarkup("Draw or recycle stock", "pyramid-stock", game.stock.length,
        game.stock.length === 0 && game.waste.length > 0) +
      '<div class="solitaire__slot" data-zone="waste" data-pile="0" aria-label="Waste pile">' +
      (wasteCard ? cardMarkup(wasteCard, "waste", 0, game.waste.length - 1, "",
        isSelectedCard("waste", 0, game.waste.length - 1)) : "Waste") + "</div></div>";
    html += '<div class="solitaire-pyramid">';
    game.pyramid.forEach(function (row, rowIndex) {
      html += '<div class="solitaire-pyramid__row">';
      row.forEach(function (card, colIndex) {
        if (!card) {
          html += '<span class="solitaire__slot" aria-hidden="true"></span>';
          return;
        }
        var covered = !isPyramidExposed(rowIndex, colIndex);
        var extra = ' data-zone="pyramid" data-row="' + rowIndex + '" data-col="' + colIndex + '"' +
          (covered ? " disabled" : "");
        var markup = cardMarkup(card, null, null, null, extra,
          isSelectedCard("pyramid", rowIndex, colIndex));
        if (covered) markup = markup.replace('is-face-up', 'is-face-up is-covered');
        html += markup;
      });
      html += "</div>";
    });
    html += "</div>";
    board.innerHTML = html;
  }

  function render() {
    if (!game) return;
    if (game.mode === "spider") renderSpider();
    else if (game.mode === "pyramid") renderPyramid();
    else renderKlondike();
    movesLabel.textContent = "Moves: " + game.moves;
    undoButton.disabled = undoStack.length === 0;
  }

  function describeMove() {
    if (game.mode === "klondike") return "Build down in alternating colors; foundations go Ace up by suit.";
    if (game.mode === "spider") return "Build a same-suit descending run to clear it.";
    return "Only exposed cards can be paired.";
  }

  function clearSelection() {
    selected = null;
  }

  function setSelection(source) {
    selected = source;
    setStatus(describeMove());
    render();
  }

  function flipTableauTop(pile) {
    if (pile.length && !pile[pile.length - 1].faceUp) pile[pile.length - 1].faceUp = true;
  }

  function selectedCards() {
    if (!selected) return [];
    if (selected.zone === "waste") {
      return game.waste.length ? [game.waste[game.waste.length - 1]] : [];
    }
    if (selected.zone === "foundation") {
      var foundation = game.foundations[selected.pile];
      return foundation && foundation.length ? [foundation[foundation.length - 1]] : [];
    }
    if (selected.zone === "tableau") return game.tableau[selected.pile].slice(selected.index);
    return [];
  }

  function removeSelectedCards() {
    if (selected.zone === "waste") return [game.waste.pop()];
    if (selected.zone === "foundation") return [game.foundations[selected.pile].pop()];
    var cards = game.tableau[selected.pile].splice(selected.index);
    flipTableauTop(game.tableau[selected.pile]);
    return cards;
  }

  function isKlondikeRun(pile, index) {
    for (var i = index; i < pile.length; i++) {
      if (!pile[i].faceUp) return false;
      if (i > index && (pile[i - 1].rank !== pile[i].rank + 1 ||
          pile[i - 1].color === pile[i].color)) return false;
    }
    return true;
  }

  function canPlaceKlondike(cards, pile) {
    if (!cards.length) return false;
    if (!pile.length) return cards[0].rank === 13;
    var top = pile[pile.length - 1];
    return top.faceUp && top.rank === cards[0].rank + 1 && top.color !== cards[0].color;
  }

  function tryKlondikeTableau(pileIndex) {
    if (!selected || selected.zone === "pyramid" || pileIndex === selected.pile &&
        selected.zone === "tableau") return false;
    var cards = selectedCards();
    if (!cards.length) return false;
    if (selected.zone === "tableau" && !isKlondikeRun(game.tableau[selected.pile], selected.index)) return false;
    if (!canPlaceKlondike(cards, game.tableau[pileIndex])) return false;
    saveUndo();
    var moved = removeSelectedCards();
    Array.prototype.push.apply(game.tableau[pileIndex], moved);
    game.moves++;
    clearSelection();
    setStatus("Card moved.");
    render();
    return true;
  }

  function tryFoundation(suitKey) {
    if (!selected || game.mode !== "klondike") return false;
    var cards = selectedCards();
    if (cards.length !== 1) return false;
    var card = cards[0];
    var foundation = game.foundations[suitKey];
    var needed = foundation.length ? foundation[foundation.length - 1].rank + 1 : 1;
    if (card.suit !== suitKey || card.rank !== needed) return false;
    if (selected.zone === "tableau" &&
        selected.index !== game.tableau[selected.pile].length - 1) return false;
    saveUndo();
    removeSelectedCards();
    foundation.push(card);
    game.moves++;
    clearSelection();
    setStatus(gameWon() ? "Classic Solitaire cleared!" : "Card moved to its foundation.");
    render();
    return true;
  }

  function isSpiderRun(pile, index) {
    for (var i = index; i < pile.length; i++) {
      if (!pile[i].faceUp) return false;
      if (i > index && (pile[i - 1].rank !== pile[i].rank + 1 ||
          pile[i - 1].suit !== pile[i].suit)) return false;
    }
    return true;
  }

  function clearSpiderRun(pile) {
    if (pile.length < 13) return false;
    var run = pile.slice(-13);
    if (run[0].rank !== 13) return false;
    for (var i = 1; i < run.length; i++) {
      if (run[i].rank !== 13 - i || run[i].suit !== run[0].suit) return false;
    }
    pile.splice(-13, 13);
    flipTableauTop(pile);
    game.completedRuns++;
    return true;
  }

  function trySpiderTableau(pileIndex) {
    if (!selected || selected.zone !== "tableau" || selected.pile === pileIndex) return false;
    var source = game.tableau[selected.pile];
    var cards = source.slice(selected.index);
    var target = game.tableau[pileIndex];
    if (!isSpiderRun(source, selected.index)) return false;
    if (target.length && target[target.length - 1].rank !== cards[0].rank + 1) return false;
    saveUndo();
    source.splice(selected.index);
    flipTableauTop(source);
    Array.prototype.push.apply(target, cards);
    clearSpiderRun(target);
    game.moves++;
    clearSelection();
    setStatus(gameWon() ? "Spider Solitaire cleared!" : "Run moved.");
    render();
    return true;
  }

  function gameWon() {
    if (game.mode === "klondike") {
      return suits.every(function (suit) { return game.foundations[suit.key].length === 13; });
    }
    if (game.mode === "spider") return game.completedRuns === 8;
    return game.pyramid.every(function (row) {
      return row.every(function (card) { return !card; });
    });
  }

  function drawStock(action) {
    if (game.mode === "spider") {
      if (!game.stock.length || game.tableau.some(function (pile) { return !pile.length; })) {
        setStatus(game.stock.length ? "Fill every empty column before dealing." : "No cards remain in the stock.");
        return;
      }
      saveUndo();
      game.tableau.forEach(function (pile) {
        var card = game.stock.pop();
        card.faceUp = true;
        pile.push(card);
        clearSpiderRun(pile);
      });
    } else if (game.stock.length) {
      saveUndo();
      var drawn = game.stock.pop();
      drawn.faceUp = true;
      game.waste.push(drawn);
    } else if (game.waste && game.waste.length) {
      saveUndo();
      while (game.waste.length) {
        var recycled = game.waste.pop();
        recycled.faceUp = false;
        game.stock.push(recycled);
      }
    } else {
      setStatus("No cards remain in the stock.");
      return;
    }
    game.moves++;
    clearSelection();
    setStatus(gameWon() ? "Solitaire cleared!" : "Stock updated.");
    render();
  }

  function selectKlondikeCard(zone, pileIndex, cardIndex) {
    if (selected && tryKlondikeTableau(pileIndex)) return;
    var pile = game.tableau[pileIndex];
    if (!pile || !pile[cardIndex] || !pile[cardIndex].faceUp) return;
    if (!isKlondikeRun(pile, cardIndex)) {
      setStatus("That stack is not a valid alternating-color run.");
      return;
    }
    setSelection({ zone: zone, pile: pileIndex, index: cardIndex });
  }

  function handleKlondikeCard(button) {
    var zone = button.dataset.zone;
    var pileIndex = zone === "foundation" ? button.dataset.pile : Number(button.dataset.pile);
    var cardIndex = Number(button.dataset.index);
    if (selected && zone === "tableau" && cardIndex === game.tableau[pileIndex].length - 1 &&
        tryKlondikeTableau(pileIndex)) return;
    if (zone === "waste") {
      if (selected && selected.zone === "waste") clearSelection();
      else setSelection({ zone: "waste", pile: 0, index: game.waste.length - 1 });
      render();
      return;
    }
    if (zone === "foundation") {
      var foundation = game.foundations[pileIndex];
      if (selected && selected.zone !== "foundation" && tryFoundation(pileIndex)) return;
      if (foundation && cardIndex === foundation.length - 1) {
        if (selected && selected.zone === "foundation" && selected.pile === pileIndex) {
          clearSelection();
          render();
          return;
        }
        setSelection({ zone: "foundation", pile: pileIndex, index: cardIndex });
        render();
      }
      return;
    }
    selectKlondikeCard(zone, pileIndex, cardIndex);
  }

  function removePyramidCard(row, col) {
    game.pyramid[row][col] = null;
  }

  function handlePyramidCard(row, col) {
    if (!isPyramidExposed(row, col)) return;
    var card = game.pyramid[row][col];
    if (card.rank === 13) {
      saveUndo();
      removePyramidCard(row, col);
      game.moves++;
      clearSelection();
      setStatus(gameWon() ? "Pyramid cleared!" : "King removed.");
      render();
      return;
    }
    if (selected) {
      var selectedCard = selected.zone === "waste"
        ? game.waste[game.waste.length - 1]
        : game.pyramid[selected.pile][selected.index];
      if (selectedCard && selectedCard.id !== card.id && selectedCard.rank + card.rank === 13) {
        saveUndo();
        removePyramidCard(row, col);
        if (selected.zone === "waste") game.waste.pop();
        else removePyramidCard(selected.pile, selected.index);
        game.moves++;
        clearSelection();
        setStatus(gameWon() ? "Pyramid cleared!" : "Pair removed.");
        render();
        return;
      }
      if (selected.zone === "pyramid" && selected.pile === row && selected.index === col) {
        clearSelection();
        render();
        return;
      }
    }
    setSelection({ zone: "pyramid", pile: row, index: col });
  }

  function handleWasteCard() {
    if (game.mode !== "pyramid" || !game.waste.length) return;
    var card = game.waste[game.waste.length - 1];
    if (selected) {
      var selectedCard = selected.zone === "waste"
        ? game.waste[game.waste.length - 1]
        : game.pyramid[selected.pile][selected.index];
      if (selectedCard && selectedCard.id !== card.id && selectedCard.rank + card.rank === 13) {
        saveUndo();
        game.waste.pop();
        if (selected.zone === "waste") game.waste.pop();
        else removePyramidCard(selected.pile, selected.index);
        game.moves++;
        clearSelection();
        setStatus(gameWon() ? "Pyramid cleared!" : "Pair removed.");
        render();
        return;
      }
    }
    setSelection({ zone: "waste", pile: 0, index: game.waste.length - 1 });
  }

  function handleBoardClick(event) {
    var action = event.target.closest("[data-action]");
    if (action) {
      if (action.dataset.action === "klondike-stock" ||
          action.dataset.action === "spider-stock" ||
          action.dataset.action === "pyramid-stock") drawStock(action.dataset.action);
      return;
    }

    var card = event.target.closest(".solitaire-card[data-zone]");
    if (card) {
      if (game.mode === "klondike") handleKlondikeCard(card);
      else if (game.mode === "spider") {
        var pileIndex = Number(card.dataset.pile);
        var cardIndex = Number(card.dataset.index);
        if (selected && cardIndex === game.tableau[pileIndex].length - 1 &&
            trySpiderTableau(pileIndex)) return;
        if (!isSpiderRun(game.tableau[pileIndex], cardIndex)) {
          setStatus("Choose a same-suit descending run.");
          return;
        }
        setSelection({ zone: "tableau", pile: pileIndex, index: cardIndex });
      } else if (card.dataset.zone === "pyramid") {
        handlePyramidCard(Number(card.dataset.row), Number(card.dataset.col));
      } else {
        handleWasteCard();
      }
      return;
    }

    var foundation = event.target.closest("[data-drop-foundation]");
    if (foundation && game.mode === "klondike") {
      if (!tryFoundation(foundation.dataset.dropFoundation)) setStatus("That card cannot go to this foundation.");
      return;
    }

    var pile = event.target.closest(".solitaire-pile[data-pile]");
    if (pile && selected) {
      var destination = Number(pile.dataset.pile);
      if (game.mode === "klondike" && !tryKlondikeTableau(destination)) {
        setStatus("That card cannot be placed there.");
      } else if (game.mode === "spider" && !trySpiderTableau(destination)) {
        setStatus("That run cannot be placed there.");
      }
    }
  }

  document.getElementById("solitaire-open").addEventListener("click", function () {
    if (!game) startGame();
    dialog.showModal();
    document.getElementById("solitaire-close").focus();
  });
  document.getElementById("solitaire-close").addEventListener("click", function () { dialog.close(); });
  document.getElementById("solitaire-new").addEventListener("click", startGame);
  document.getElementById("solitaire-undo").addEventListener("click", undo);
  modeSelect.addEventListener("change", startGame);
  board.addEventListener("click", handleBoardClick);

  window.Solitaire = {
    open: function () {
      if (!game) startGame();
      dialog.showModal();
    },
    close: function () { dialog.close(); }
  };
})();
