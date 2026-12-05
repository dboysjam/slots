(function () {
  "use strict";

  var M = window.SlotModel;

  // Balances, bets and payouts are stored as whole cents.
  var BET_MIN_CENTS = 1;
  var START_BALANCE_CENTS = 1000;
  var STORE_KEY = "neonreels.v4";
  var balanceClickCount = 0;
  var STRIP_PAD = 16;
  var SPIN_BASE = 1080;
  var SPIN_PER_ROW = 26;
  var STAGGER_BASE = 240;
  var STAGGER_PER_ROW = 12;
  var STAGGER_MIN = 110;
  var SPIN_EASE = "cubic-bezier(.16,.84,.28,1.04)";
  var CELL_MAX = 200;
  var SYMBOL_RATIO = 0.74;

  var QUESTS = [
    { chapter: "CULTURE 1 · FIRST DIVISION", title: "Learn the Reels", copy: "Five spins and the specimen takes hold.", stat: "spins", goal: 5 },
    { chapter: "CULTURE 2 · FEEDING TRAIL", title: "Find Your Fortune", copy: "Three winning plates. It is learning you.", stat: "wins", goal: 3 },
    { chapter: "CULTURE 3 · MUTATION", title: "Awaken the Wilds", copy: "Force one mutation — a bonus round.", stat: "features", goal: 1 },
    { chapter: "CULTURE 4 · SIDE CULTURES", title: "Walk the Side Paths", copy: "Run a side culture: Rune Recall or Ember Run.", stat: "sideGames", goal: 1 },
    { chapter: "CULTURE 5 · THE GATES", title: "Slay a Gatekeeper", copy: "Break a gatekeeper. Wins feed it damage.", stat: "bosses", goal: 1 },
    { chapter: "CULTURE 6 · FULL BLOOM", title: "A Name in the Stars", copy: "Ten winning plates and it names itself.", stat: "wins", goal: 10 }
  ];

  var LEGACY_BOSS_LEVELS = {
    "ember-wyrm": 5,
    "thorn-queen": 10,
    "stone-colossus": 15,
    "storm-herald": 20,
    "void-keeper": 25,
    "crown-dragon": 30
  };

  var BOSSES = {
    neon: [
      { id: "ember-wyrm", name: "The Ember Wyrm", glyph: "🐉", level: 5, reward: 150 },
      { id: "thorn-queen", name: "The Thorn Queen", glyph: "👑", level: 10, reward: 250 },
      { id: "stone-colossus", name: "The Stone Colossus", glyph: "🗿", level: 15, reward: 350 },
      { id: "storm-herald", name: "The Storm Herald", glyph: "🌩️", level: 20, reward: 500 },
      { id: "void-keeper", name: "The Void Keeper", glyph: "🌌", level: 25, reward: 700 },
      { id: "crown-dragon", name: "The Crown Dragon", glyph: "🔥", level: 30, reward: 1000 }
    ],
    brickquest: [
      { id: "brickquest-pixel-ogre", name: "The Pixel Ogre", glyph: "👾", level: 5, reward: 150 },
      { id: "brickquest-iron-golem", name: "The Iron Golem", glyph: "🧱", level: 10, reward: 250 },
      { id: "brickquest-glitch-king", name: "The Glitch King", glyph: "👑", level: 15, reward: 350 },
      { id: "brickquest-dungeon-mimic", name: "The Dungeon Mimic", glyph: "📦", level: 20, reward: 500 },
      { id: "brickquest-lava-hydra", name: "The Lava Hydra", glyph: "🐲", level: 25, reward: 700 },
      { id: "brickquest-8bit-overlord", name: "The 8-Bit Overlord", glyph: "🕹️", level: 30, reward: 1000 }
    ],
    realmquest: [
      { id: "realmquest-ashen-lich", name: "The Ashen Lich", glyph: "💀", level: 5, reward: 150 },
      { id: "realmquest-briar-witch", name: "The Briar Witch", glyph: "🧙", level: 10, reward: 250 },
      { id: "realmquest-moonfang", name: "The Moonfang Beast", glyph: "🐺", level: 15, reward: 350 },
      { id: "realmquest-crystal-titan", name: "The Crystal Titan", glyph: "💎", level: 20, reward: 500 },
      { id: "realmquest-dread-knight", name: "The Dread Knight", glyph: "🛡️", level: 25, reward: 700 },
      { id: "realmquest-world-serpent", name: "The World Serpent", glyph: "🐍", level: 30, reward: 1000 }
    ],
    turbodash: [
      { id: "turbodash-track-phantom", name: "The Track Phantom", glyph: "👻", level: 5, reward: 150 },
      { id: "turbodash-turbo-tyrant", name: "The Turbo Tyrant", glyph: "🏎️", level: 10, reward: 250 },
      { id: "turbodash-voltage-viper", name: "The Voltage Viper", glyph: "🐍", level: 15, reward: 350 },
      { id: "turbodash-gear-crusher", name: "The Gear Crusher", glyph: "⚙️", level: 20, reward: 500 },
      { id: "turbodash-nitro-dragon", name: "The Nitro Dragon", glyph: "🐲", level: 25, reward: 700 },
      { id: "turbodash-grand-prix-reaper", name: "The Grand Prix Reaper", glyph: "🏁", level: 30, reward: 1000 }
    ]
  };

  var EXTRA_BOSSES = {
    deepcurrent: [
      ["reef-warden", "The Reef Warden", "🪸"], ["coral-queen", "The Coral Queen", "🧜‍♀️"],
      ["abyss-shark", "The Abyss Shark", "🦈"], ["trench-kraken", "The Trench Kraken", "🐙"],
      ["tidal-emperor", "The Tidal Emperor", "👑"], ["leviathan", "The Leviathan", "🐋"]
    ],
    candycascade: [
      ["gumdrop-golem", "The Gumdrop Golem", "🍬"], ["sour-serpent", "The Sour Serpent", "🐍"],
      ["taffy-titan", "The Taffy Titan", "🍭"], ["licorice-witch", "The Licorice Witch", "🧙"],
      ["fudge-behemoth", "The Fudge Behemoth", "🍫"], ["sugar-dragon", "The Sugar Dragon", "🐲"]
    ],
    wildwood: [
      ["vine-stalker", "The Vine Stalker", "🐆"], ["thornback-boar", "The Thornback Boar", "🐗"],
      ["canopy-sentinel", "The Canopy Sentinel", "🦍"], ["spore-matriarch", "The Spore Matriarch", "🍄"],
      ["elder-treant", "The Elder Treant", "🌳"], ["jungle-queen", "The Jungle Queen", "🐅"]
    ],
    corsaircove: [
      ["barnacle-buccaneer", "The Barnacle Buccaneer", "🦀"], ["ghost-captain", "The Ghost Captain", "👻"],
      ["kraken-corsair", "The Kraken Corsair", "🦑"], ["cannonback-brute", "The Cannonback Brute", "🦍"],
      ["blacktide-queen", "The Blacktide Queen", "🏴‍☠️"], ["dread-admiral", "The Dread Admiral", "☠️"]
    ],
    sunscarab: [
      ["dune-sphinx", "The Dune Sphinx", "🦁"], ["scarab-king", "The Scarab King", "🪲"],
      ["sand-wraith", "The Sand Wraith", "👻"], ["obelisk-guardian", "The Obelisk Guardian", "🗿"],
      ["sun-pharaoh", "The Sun Pharaoh", "👑"], ["tomb-devourer", "The Tomb Devourer", "🐍"]
    ],
    moonlitmidway: [
      ["jinx-jester", "The Jinx Jester", "🤡"], ["phantom-ringmaster", "The Phantom Ringmaster", "🎩"],
      ["carousel-wraith", "The Carousel Wraith", "🎠"], ["mirror-beast", "The Mirror Beast", "🪞"],
      ["ticket-eater", "The Ticket Eater", "🎟️"], ["midnight-master", "The Midnight Master", "🎪"]
    ],
    clockworkcoast: [
      ["brass-basilisk", "The Brass Basilisk", "🐍"], ["soot-golem", "The Soot Golem", "⚙️"],
      ["boiler-baron", "The Boiler Baron", "🧔"], ["gear-griffin", "The Gear Griffin", "🦅"],
      ["iron-automaton", "The Iron Automaton", "🤖"], ["clockwork-dragon", "The Clockwork Dragon", "🐉"]
    ],
    frostfall: [
      ["frost-wolf", "The Frost Wolf", "🐺"], ["glacier-troll", "The Glacier Troll", "🧌"],
      ["snow-witch", "The Snow Witch", "🧙‍♀️"], ["ice-colossus", "The Ice Colossus", "🗿"],
      ["blizzard-king", "The Blizzard King", "👑"], ["polar-wyrm", "The Polar Wyrm", "🐉"]
    ],
    skybound: [
      ["cloud-raider", "The Cloud Raider", "🏴‍☠️"], ["thunder-roc", "The Thunder Roc", "🦅"],
      ["sky-serpent", "The Sky Serpent", "🐍"], ["storm-corsair", "The Storm Corsair", "👻"],
      ["airship-leviathan", "The Airship Leviathan", "🚢"], ["gale-emperor", "The Gale Emperor", "🌪️"]
    ],
    starvoyage: [
      ["lunar-sentinel", "The Lunar Sentinel", "🧑‍🚀"], ["comet-kraken", "The Comet Kraken", "🦑"],
      ["nebula-queen", "The Nebula Queen", "👑"], ["void-oracle", "The Void Oracle", "🔮"],
      ["supernova-titan", "The Supernova Titan", "🌟"], ["cosmic-dragon", "The Cosmic Dragon", "🐉"]
    ]
  };
  var BOSS_REWARDS = [150, 250, 350, 500, 700, 1000];
  Object.keys(EXTRA_BOSSES).forEach(function (themeKey) {
    BOSSES[themeKey] = EXTRA_BOSSES[themeKey].map(function (boss, index) {
      return {
        id: themeKey + "-" + boss[0],
        name: boss[1],
        glyph: boss[2],
        level: (index + 1) * 5,
        reward: BOSS_REWARDS[index]
      };
    });
  });

  var BOSS_ART = {
    neon: {
      "ember-wyrm": {
        base: "assets/bosses/ember-wyrm.jpeg",
        damaged1: "assets/bosses/ember-wyrm-damaged1.webp",
        damaged2: "assets/bosses/ember-wyrm-damaged2.webp",
        damaged3: "assets/bosses/ember-wyrm-damaged3.webp",
        damaged4: "assets/bosses/ember-wyrm-damaged4.webp",
        damaged5: "assets/bosses/ember-wyrm-damaged5.webp",
        damaged6: "assets/bosses/ember-wyrm-damaged6.webp",
        damaged7: "assets/bosses/ember-wyrm-damaged7.webp"
      },
      "thorn-queen": {
        base: "assets/bosses/thorn-queen.jpeg",
        damaged1: "assets/bosses/thorn-queen-damaged1.webp",
        damaged2: "assets/bosses/thorn-queen-damaged2.webp"
      },
      "stone-colossus": {
        base: "assets/bosses/stone-colossus.jpeg",
        damaged1: "assets/bosses/stone-colossus-damaged1.webp",
        damaged2: "assets/bosses/stone-colossus-damaged2.webp"
      },
      "storm-herald": {
        base: "assets/bosses/storm-herald.jpeg",
        damaged1: "assets/bosses/storm-herald-damaged1.webp",
        damaged2: "assets/bosses/storm-herald-damaged2.webp"
      },
      "void-keeper": {
        base: "assets/bosses/void-keeper.jpeg",
        damaged1: "assets/bosses/void-keeper-damaged1.webp",
        damaged2: "assets/bosses/void-keeper-damaged2.webp"
      },
      "crown-dragon": {
        base: "assets/bosses/crown-dragon.jpeg",
        damaged1: "assets/bosses/crown-dragon-damaged1.webp",
        damaged2: "assets/bosses/crown-dragon-damaged2.webp"
      }
    }
  };

  var ACHIEVEMENTS = [
    { id: "first-spin", name: "First Footsteps", desc: "Play your first spin.", icon: "👣", test: function (s) { return s.spins >= 1; } },
    { id: "lucky-break", name: "Lucky Break", desc: "Land your first winning spin.", icon: "🍀", test: function (s) { return s.wins >= 1; } },
    { id: "wild-caller", name: "Wild Caller", desc: "Trigger a bonus round.", icon: "✨", test: function (s) { return s.features >= 1; } },
    { id: "relic-seeker", name: "Relic Seeker", desc: "Finish a side quest.", icon: "🔮", test: function (s) { return s.sideGames >= 1; } },
    { id: "gate-breaker", name: "Gate Breaker", desc: "Defeat your first boss.", icon: "⚔️", test: function (s) { return s.bosses >= 1; } },
    { id: "jackpot-legend", name: "Jackpot Legend", desc: "Hit a jackpot.", icon: "🏆", test: function (s) { return s.jackpots >= 1; } },
    { id: "reel-veteran", name: "Reel Veteran", desc: "Play 100 spins.", icon: "🎖️", test: function (s) { return s.spins >= 100; } }
  ];

  function newAdventure() {
    return {
      spins: 0,
      wins: 0,
      features: 0,
      sideGames: 0,
      bosses: 0,
      jackpots: 0,
      questIndex: 0,
      achievements: []
    };
  }

  function newCabinetProgress() {
    return { level: 1, xp: 0, defeatedBosses: [], activeBoss: null };
  }

  var state = {
    balance: START_BALANCE_CENTS,
    bet: BET_MIN_CENTS,
    level: 1,
    xp: 0,
    cabinetProgress: {},
    lineCount: 0,
    theme: M.DEFAULT_THEME,
    grid: null,
    spinning: false,
    auto: false,
    autoTimer: null,
    relayout: false,
    pendingRebuild: false,
    adventure: newAdventure()
  };

  var el = {
    grid: document.getElementById("grid"),
    reels: document.getElementById("reels"),
    paylines: document.getElementById("paylines"),
    linelegend: document.getElementById("linelegend"),
    marquee: document.getElementById("marquee"),
    balance: document.getElementById("balance"),
    balanceAmount: document.getElementById("balance-amount"),
    controlsBalanceAmount: document.getElementById("controls-balance-amount"),
    controlsLevel: document.getElementById("controls-level"),
    overlayBalance: document.getElementById("overlay-balance"),
    overlayLevel: document.getElementById("overlay-level"),
    bet: document.getElementById("bet"),
    betTotal: document.getElementById("bet-total"),
    betUp: document.getElementById("bet-up"),
    betDown: document.getElementById("bet-down"),
    betMaxButton: document.getElementById("bet-max"),
    spin: document.getElementById("spin"),
    auto: document.getElementById("auto"),
    autoCount: document.getElementById("auto-count"),
    sound: document.getElementById("sound"),
    help: document.getElementById("help"),
    paytableClose: document.getElementById("close-paytable"),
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
    questChapter: document.getElementById("quest-chapter"),
    questTitle: document.getElementById("questbook-title"),
    questCopy: document.getElementById("quest-copy"),
    questCounter: document.getElementById("quest-counter"),
    questBar: document.querySelector(".questbar"),
    questFill: document.getElementById("quest-fill"),
    bossStatus: document.getElementById("boss-status"),
    bossName: document.getElementById("boss-name"),
    bossDetail: document.getElementById("boss-detail"),
    bossMark: document.getElementById("boss-mark"),
    bossGlyph: document.getElementById("boss-glyph"),
    bossImage: document.getElementById("boss-image"),
    bossBar: document.getElementById("bossbar"),
    bossFill: document.getElementById("boss-fill"),
    bossHp: document.getElementById("boss-hp"),
    bossAction: document.getElementById("boss-action"),
    bossPrompt: document.getElementById("boss-prompt"),
    bossPromptGlyph: document.getElementById("boss-prompt-glyph"),
    bossPromptGate: document.getElementById("boss-prompt-gate"),
    bossPromptTitle: document.getElementById("boss-prompt-title"),
    bossPromptFight: document.getElementById("boss-prompt-fight"),
    bossPromptLater: document.getElementById("boss-prompt-later"),
    memoryGame: document.getElementById("memory-game"),
    dashGame: document.getElementById("dash-game"),
    achievementCount: document.getElementById("achievement-count"),
    achievementList: document.getElementById("achievement-list"),
    cabinet: document.querySelector(".cabinet"),
    bossBackdropGlyph: document.getElementById("boss-backdrop-glyph"),
    bossBackdropImage: document.getElementById("boss-backdrop-image"),
    machine: document.querySelector(".machine"),
    logo: document.getElementById("logo"),
    cabinets: document.getElementById("cabinets")
  };

  var reelEls = [];
  var toastTimer = null;
  var pendingBossPrompt = null;

  /* ---------- cabinet ---------- */

  function theme() {
    return M.theme(state.theme);
  }

  function cabinetJourney() {
    return state.cabinetProgress[state.theme];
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
      /* Each swatch shows its own hue before the cabinet is even selected. */
      btn.style.setProperty("--chip", "oklch(0.86 0.24 " + t.hue + ")");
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
      var progress = on ? { level: state.level } : state.cabinetProgress[btn.dataset.cabinet] || { level: 1 };
      var tag = btn.querySelector(".cabinetbtn__tag");
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.disabled = state.spinning || window.MiniGames.isOpen();
      tag.textContent = "LV " + progress.level + " · " + M.theme(btn.dataset.cabinet).tagline;
    });
  }

  function setTheme(key) {
    var next = M.themeKey(key);
    if (next === state.theme) return;
    stopAuto();
    var currentProgress = cabinetJourney();
    currentProgress.level = state.level;
    currentProgress.xp = state.xp;
    state.theme = next;
    var progress = state.cabinetProgress[next] || newCabinetProgress();
    state.cabinetProgress[next] = progress;
    state.level = progress.level;
    state.xp = progress.xp;
    state.bet = Math.min(state.bet, betMax());
    clampLineCount();
    state.pendingRebuild = false;
    poolCache = { theme: "", level: 0, pool: null };
    applyPalette(next);
    renderLogo();
    document.title = theme().name + " — XENO Specimen Reels";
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

  /* How much of the viewport the chrome above and below the reels owns, so the board
     can be centred in the band that is actually free. */
  function chromeSpace() {
    var head = document.querySelector(".machine__head");
    var menu = document.querySelector(".game-menu");
    var controls = document.querySelector(".controls");
    var keys = document.querySelector(".keys");
    return {
      top: (head ? head.offsetHeight : 54) + (menu ? menu.offsetHeight : 40) + 16,
      bottom: (controls ? controls.offsetHeight : 200) + (keys ? keys.offsetHeight : 18) + 16
    };
  }

  function layout() {
    var n = size();
    var gap = n >= 8 ? 3 : n >= 5 ? 4 : 5;
    var chrome = chromeSpace();
    var availWidth = el.grid.clientWidth || 320;
    var availHeight = (el.grid.clientHeight || window.innerHeight) - chrome.top - chrome.bottom;
    /* Square cells in a contained chamber: symbols never float in a stretched void. */
    var maxBoard = Math.min(availWidth - 16, n * CELL_MAX);
    var cellWidth = Math.floor((maxBoard - gap * (n - 1)) / n);
    var cellHeight = Math.floor((Math.max(140, availHeight) - gap * (n - 1)) / n);
    var cell = Math.max(12, Math.min(cellWidth, cellHeight));
    /* The ceiling has to clear the largest cell, or big boards keep small glyphs. */
    var symbolSize = Math.max(11, Math.min(Math.round(CELL_MAX * SYMBOL_RATIO), Math.round(cell * SYMBOL_RATIO)));

    setVar("--gap", gap + "px");
    setVar("--row", cell + "px");
    setVar("--sym-size", symbolSize + "px");
    setVar("--n", String(n));
    setVar("--chrome-top", chrome.top + "px");
    setVar("--chrome-bottom", chrome.bottom + "px");
    el.reels.style.gridTemplateColumns = "repeat(" + n + ", minmax(0, 1fr))";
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
      if (sym.feature === "column") {
        node.classList.add("is-column");
        node.setAttribute("aria-hidden", "true");
      }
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
    reelEls.forEach(function (reel, i) {
      restStrip(reel, columns[i]);
      renderColumnBanner(reel, columns[i]);
    });
    clearWins();
    hidePaylines();
    setLegend([]);
  }

  function renderColumnBanner(reel, column) {
    var hasColumnBanner = column.length === size() &&
      column.every(function (symbol) { return symbol.feature === "column"; });
    reel.classList.toggle("is-column-wild", hasColumnBanner);
    var banner = reel.querySelector(".column-banner");
    if (hasColumnBanner && !banner) {
      banner = document.createElement("div");
      banner.className = "column-banner";
      banner.setAttribute("role", "img");
      banner.setAttribute("aria-label", column[0].name);
      banner.textContent = column[0].glyph;
      reel.appendChild(banner);
    } else if (!hasColumnBanner && banner) {
      banner.remove();
    }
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
      setMarquee("Balance too low — press reset", "");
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

    var columnWild = M.wildsAt(state.level, state.theme).filter(function (wild) {
      return wild.feature === "column";
    })[0];
    var columns = M.randomColumns(size(), pool(), undefined, columnWild);
    var bannerIndexes = M.columnIndexes(columns);
    var suspense = bannerIndexes.length >= 2;
    var revealOrder = [];
    if (suspense) {
      revealOrder = bannerIndexes.slice(0, 2);
      for (var orderReel = 0; orderReel < size(); orderReel++) {
        if (bannerIndexes.indexOf(orderReel) === -1) revealOrder.push(orderReel);
      }
      for (var extraBanner = 2; extraBanner < bannerIndexes.length; extraBanner++) {
        revealOrder.push(bannerIndexes[extraBanner]);
      }
    } else {
      for (var normalReel = 0; normalReel < size(); normalReel++) revealOrder.push(normalReel);
    }
    var revealPositions = [];
    revealOrder.forEach(function (reel, index) { revealPositions[reel] = index; });
    var ms = spinMs();
    var lag = stagger();
    var suspenseStep = 260;
    var stopStep = suspense ? suspenseStep : lag;

    reelEls.forEach(function (reel, i) {
      renderColumnBanner(reel, []);
      var strip = buildStrip(columns[i]);
      mountStrip(reel, strip);
      reel.classList.add("is-spinning");
      strip.style.transition = "none";
      strip.style.transform = "translateY(0)";

      void strip.offsetHeight;
      var position = revealPositions[i];
      var delay = position * stopStep;
      strip.style.transition =
        "transform " + ms + "ms " + SPIN_EASE + " " + delay + "ms";
      strip.style.transform = "translateY(" + -stopDistance(reel) + "px)";

      if (suspense && position >= 2) {
        window.setTimeout(function () {
          reel.classList.add("is-suspense");
        }, ms + (position - 1) * suspenseStep);
      }
      window.setTimeout(function () {
        reel.classList.remove("is-spinning");
        reel.classList.remove("is-suspense");
        window.Sfx.reelStop(i);
        if (suspense && bannerIndexes.indexOf(i) !== -1) {
          renderColumnBanner(reel, columns[i]);
        }
      }, ms + delay);
    });

    window.setTimeout(function () {
      state.spinning = false;
      setControls(false);
      settle(columns);
    }, ms + stopStep * (size() - 1) + 140);
  }

  function settle(columns) {
    state.grid = columns;
    if (state.relayout) { state.relayout = false; layout(); renderRest(columns); }

    var bannerIndexes = M.columnIndexes(columns);
    var kind = M.featureTrigger(columns);
    if (bannerIndexes.length) renderRest(columns);
    var result = M.evaluate(columns, lines(), state.level, state.bet, undefined, state.theme);
    var won = result.total;
    var litCells = result.cells;
    var jackpot = won > 0 && won >= totalBet() * 20;

    if (won > 0) {
      state.balance += won;
      renderBalance(true);
      paintWins(litCells);
      drawPaylines(result.wins);
      setLegend(result.wins.map(function (w) {
        return { line: w.lineIndex, count: w.count, amount: w.amount };
      }));

      setMarquee(jackpot ? "★ JACKPOT " + M.formatCurrency(won) + " ★" : "WIN " + M.formatCurrency(won),
        jackpot ? "is-jackpot" : "is-win");
      el.cabinet.classList.add("celebrate");
      window.setTimeout(function () { el.cabinet.classList.remove("celebrate"); }, 1400);
      if (jackpot) window.Sfx.jackpot();
      else { window.Sfx.win(won / M.CENTS_PER_DOLLAR); window.Sfx.coin(); }
    } else {
      setMarquee(state.balance < totalBet() ? "Balance too low — press reset" : "No win this spin", "");
    }

    state.adventure.spins++;
    if (won > 0) state.adventure.wins++;
    if (kind) state.adventure.features++;
    if (jackpot) state.adventure.jackpots++;

    var bossHit = damageBoss(won, totalBet());
    if (bossHit) {
      if (bossHit.defeated) {
        state.balance += bossHit.boss.reward;
        renderBalance(true);
        setMarquee("BOSS DEFEATED · +" + M.formatCurrency(bossHit.boss.reward), "is-jackpot");
      } else if (won > 0) {
        setMarquee("BOSS HIT · " + bossHit.damage + " damage", "is-win");
      }
    }

    var xp = Math.max(1, Math.round(totalBet())) + Math.floor(won / 2);
    if (bossHit && bossHit.defeated) xp += 60;
    awardXp(xp);
    advanceQuest();
    checkAchievements();
    renderQuest();
    if (bannerIndexes.length === 2 && !kind) {
      setMarquee("TWO BANNERS · ONE MORE FOR STICKY WILDS", "is-feature");
    }

    save();
    if (kind) runFeature(kind, won > 0);
    if (showPendingBossPrompt()) return;
    if (!kind && state.auto) scheduleAuto();
  }

  function runFeature(kind, hadWin) {
    var cost = totalBet();
    setMarquee(theme().announce[kind] || "Bonus round!", "is-feature");

    var options = { base: cost, level: state.level };
    if (kind === "column") options.initialColumns = M.columnIndexes(state.grid);
    window.MiniGames[kind](options).then(function (res) {
      var amount = res.amount || 0;
      if (amount > 0) {
        state.balance += amount;
        renderBalance(true);
      }
      awardXp(Math.max(2, Math.round(cost * 0.5)));
      renderQuest();
      save();
      if (amount > 0) {
        setMarquee((hadWin ? "WIN · " : "") + kind.toUpperCase() + " " + M.formatCurrency(amount), "is-win");
      } else if (!hadWin) {
        setMarquee("No win this spin", "");
      }
      if (showPendingBossPrompt()) return;
      if (state.auto) scheduleAuto();
    });
  }

  /* ---------- progress ---------- */

  function awardXp(amount) {
    var gate = nextBoss();
    if (gate && state.level >= gate.level) {
      state.xp = 0;
      renderProgress();
      return;
    }

    state.xp += amount;
    var gained = 0;
    while (state.level < M.LEVEL_MAX && (!gate || state.level < gate.level) &&
        state.xp >= M.xpNeeded(state.level)) {
      state.xp -= M.xpNeeded(state.level);
      state.level++;
      gained++;
    }
    if (gate && state.level >= gate.level) state.xp = 0;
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
    var gate = nextBoss();
    if (gate && state.level >= gate.level) {
      pendingBossPrompt = gate;
      stopAuto();
    }
  }

  function showPendingBossPrompt() {
    if (!pendingBossPrompt || state.spinning || window.MiniGames.isOpen() || el.bossPrompt.open) return false;
    var gate = nextBoss();
    if (!gate || gate.id !== pendingBossPrompt.id || state.level < gate.level) {
      pendingBossPrompt = null;
      return false;
    }
    el.bossPromptGlyph.textContent = gate.glyph;
    el.bossPromptGate.textContent = "BOSS GATE · LV " + gate.level;
    el.bossPromptTitle.textContent = gate.name;
    pendingBossPrompt = null;
    el.bossPrompt.showModal();
    el.bossPromptFight.focus();
    return true;
  }

  function applyPendingGrid() {
    if (!state.pendingRebuild) return;
    state.pendingRebuild = false;
    buildReels(M.randomColumns(size(), pool()));
  }

  function questProgress(quest) {
    return Math.min(quest.goal, state.adventure[quest.stat] || 0);
  }

  function bossesFor(themeKey) {
    return BOSSES[themeKey] || BOSSES[M.DEFAULT_THEME];
  }

  function bossArtPath(themeKey, bossId, damageState, hp) {
    var cabinetArt = BOSS_ART[themeKey];
    var art = cabinetArt && cabinetArt[bossId];
    if (!art) return "";
    if (damageState === 0) return art.base;
    var stageCount = 0;
    while (art["damaged" + (stageCount + 1)]) stageCount++;
    if (stageCount > 2) {
      var stage = Math.min(stageCount, Math.ceil((100 - hp) * stageCount / 100));
      return art["damaged" + stage] || art["damaged" + stageCount];
    }
    if (damageState >= 3) return art.damaged2;
    return damageState > 0 ? art.damaged1 : art.base;
  }

  function bossFromSavedId(themeKey, id) {
    var bosses = bossesFor(themeKey);
    var boss = bosses.find(function (item) { return item.id === id; });
    if (boss) return boss;
    var legacyLevel = LEGACY_BOSS_LEVELS[id];
    return legacyLevel
      ? bosses.find(function (item) { return item.level === legacyLevel; }) || null
      : null;
  }

  function nextBossFor(progress, themeKey) {
    var defeatedBosses = progress.defeatedBosses;
    var bosses = bossesFor(themeKey);
    for (var i = 0; i < bosses.length; i++) {
      if (defeatedBosses.indexOf(bosses[i].id) === -1) return bosses[i];
    }
    return null;
  }

  function nextBoss() {
    return nextBossFor(cabinetJourney(), state.theme);
  }

  function clampProgressToBossGate(progress, themeKey) {
    var boss = nextBossFor(progress, themeKey);
    if (boss && progress.level > boss.level) {
      progress.level = boss.level;
      progress.xp = 0;
    }
  }

  function renderQuest() {
    var quest = QUESTS[state.adventure.questIndex];
    if (quest) {
      var progress = questProgress(quest);
      var pct = Math.round(progress / quest.goal * 100);
      el.questChapter.textContent = quest.chapter;
      el.questTitle.textContent = quest.title;
      el.questCopy.textContent = quest.copy;
      el.questCounter.textContent = progress + " / " + quest.goal;
      el.questFill.style.width = pct + "%";
      el.questBar.setAttribute("aria-valuenow", String(pct));
    } else {
      el.questChapter.textContent = "EPILOGUE · SPECIMEN SELF-SUSTAINING";
      el.questTitle.textContent = "A Name Among the Stars";
      el.questCopy.textContent = "It no longer needs feeding. Hunt every mutation, break every gate, and run all fourteen cultures.";
      el.questCounter.textContent = "COMPLETE";
      el.questFill.style.width = "100%";
      el.questBar.setAttribute("aria-valuenow", "100");
    }

    var active = cabinetJourney().activeBoss;
    var activeBoss = active && bossesFor(state.theme).find(function (boss) { return boss.id === active.id; });
    var boss = activeBoss || nextBoss();
    el.cabinet.classList.toggle("is-boss-fight", Boolean(activeBoss));
    if (boss) {
      var defeated = cabinetJourney().defeatedBosses.indexOf(boss.id) !== -1;
      var unlocked = state.level >= boss.level;
      el.bossName.textContent = boss.name;
      el.bossStatus.textContent = activeBoss ? "BOSS ENCOUNTER" : defeated ? "GATE CLEARED" : "BOSS GATE · LV " + boss.level;
      el.bossDetail.textContent = activeBoss
        ? "Your next winning spin strikes the boss. Leveling is paused at this gate."
        : defeated ? "This gatekeeper has fallen." : unlocked ? "Defeat this boss to continue leveling."
          : "Reach level " + boss.level + " to challenge this gatekeeper.";
      el.bossBar.hidden = !activeBoss;
      var damageState = 0;
      if (activeBoss) {
        var hp = Math.max(0, active.hp);
        damageState = hp <= 33 ? 3 : hp <= 66 ? 2 : hp < 100 ? 1 : 0;
        el.bossFill.style.width = hp + "%";
        el.bossHp.textContent = hp + " / 100 HP";
      }
      var artPath = bossArtPath(state.theme, boss.id, damageState, activeBoss ? hp : 100);
      var hasBossArt = Boolean(artPath);
      el.bossImage.hidden = !hasBossArt;
      el.bossBackdropImage.hidden = !hasBossArt;
      el.bossGlyph.hidden = hasBossArt;
      el.bossBackdropGlyph.hidden = hasBossArt;
      el.bossGlyph.textContent = boss.glyph;
      el.bossBackdropGlyph.textContent = boss.glyph;
      if (hasBossArt) {
        el.bossImage.src = artPath;
        el.bossBackdropImage.src = artPath;
      }
      el.bossMark.dataset.damage = String(damageState);
      el.bossAction.textContent = activeBoss ? "Retreat" : unlocked ? "Fight" : "Locked";
      el.bossAction.disabled = state.spinning || window.MiniGames.isOpen() || (!activeBoss && !unlocked);
    } else {
      el.bossGlyph.textContent = "🏆";
      el.bossBackdropGlyph.textContent = "🏆";
      el.bossGlyph.hidden = false;
      el.bossBackdropGlyph.hidden = false;
      el.bossImage.hidden = true;
      el.bossBackdropImage.hidden = true;
      el.bossMark.dataset.damage = "0";
      el.bossName.textContent = "All gates cleared";
      el.bossStatus.textContent = "BOSS SLAYER";
      el.bossDetail.textContent = "Every gatekeeper has fallen. Your legend is complete.";
      el.bossBar.hidden = true;
      el.bossAction.textContent = "Victorious";
      el.bossAction.disabled = true;
    }

    el.memoryGame.disabled = state.level < 3 || state.spinning || window.MiniGames.isOpen() ||
      state.balance < totalBet();
    el.dashGame.disabled = state.level < 8 || state.spinning || window.MiniGames.isOpen() ||
      state.balance < totalBet();
    el.memoryGame.title = state.level < 3 ? "Unlocks at level 3" : "Wager " + M.formatCurrency(totalBet());
    el.dashGame.title = state.level < 8 ? "Unlocks at level 8" : "Wager " + M.formatCurrency(totalBet());

    el.achievementList.innerHTML = "";
    ACHIEVEMENTS.forEach(function (achievement) {
      var earned = state.adventure.achievements.indexOf(achievement.id) !== -1;
      var item = document.createElement("li");
      item.className = "achievement" + (earned ? " is-earned" : "");
      var icon = document.createElement("span");
      icon.className = "achievement__icon";
      icon.textContent = earned ? achievement.icon : "🔒";
      var copy = document.createElement("span");
      var name = document.createElement("strong");
      name.className = "achievement__name";
      name.textContent = achievement.name;
      var desc = document.createElement("span");
      desc.className = "achievement__desc";
      desc.textContent = achievement.desc;
      copy.appendChild(name);
      copy.appendChild(desc);
      item.appendChild(icon);
      item.appendChild(copy);
      el.achievementList.appendChild(item);
    });
    el.achievementCount.textContent = state.adventure.achievements.length + " / " + ACHIEVEMENTS.length;
  }

  function damageBoss(won, cost) {
    var journey = cabinetJourney();
    var active = journey.activeBoss;
    if (!active || won <= 0) return null;
    var boss = bossesFor(state.theme).find(function (item) { return item.id === active.id; });
    if (!boss) {
      journey.activeBoss = null;
      return null;
    }

    var damage = Math.min(35, Math.max(8, Math.floor(won / cost * 12)));
    active.hp = Math.max(0, active.hp - damage);
    if (active.hp > 0) return { boss: boss, damage: damage, defeated: false };

    journey.defeatedBosses.push(boss.id);
    state.adventure.bosses++;
    journey.activeBoss = null;
    return { boss: boss, damage: damage, defeated: true };
  }

  function toggleBoss() {
    var journey = cabinetJourney();
    if (journey.activeBoss) {
      journey.activeBoss = null;
      renderQuest();
      save();
      setMarquee("You left the boss gate", "");
      return;
    }
    var boss = nextBoss();
    if (!boss || state.level < boss.level) return;
    journey.activeBoss = { id: boss.id, hp: 100 };
    renderQuest();
    save();
    setMarquee(boss.name + " blocks the way — win spins to strike!", "is-feature");
    window.Sfx.feature();
  }

  function advanceQuest() {
    var completed = 0;
    while (state.adventure.questIndex < QUESTS.length) {
      var quest = QUESTS[state.adventure.questIndex];
      if ((state.adventure[quest.stat] || 0) < quest.goal) break;
      state.adventure.questIndex++;
      completed++;
    }
    if (completed) {
      awardXp(completed * 30);
      showToast(completed > 1 ? completed + " quest chapters complete · +" + completed * 30 + " XP"
        : "Quest complete · +" + completed * 30 + " XP");
      renderQuest();
    }
  }

  function checkAchievements() {
    var unlocked = [];
    ACHIEVEMENTS.forEach(function (achievement) {
      if (achievement.test(state.adventure) &&
          state.adventure.achievements.indexOf(achievement.id) === -1) {
        state.adventure.achievements.push(achievement.id);
        unlocked.push(achievement.name);
      }
    });
    if (unlocked.length) {
      showToast("Achievement unlocked · " + unlocked.join(", "));
      renderQuest();
    }
  }

  function playSideGame(kind, unlockLevel) {
    if (state.spinning || window.MiniGames.isOpen() || state.level < unlockLevel) return;
    var cost = totalBet();
    if (state.balance < cost) {
      setMarquee("Balance too low for this side quest", "");
      return;
    }
    stopAuto();
    state.balance -= cost;
    renderBalance();
    renderQuest();
    window.Sfx.click();

    window.MiniGames[kind]({ base: cost, level: state.level }).then(function (res) {
      var amount = res.amount || 0;
      state.adventure.sideGames++;
      if (amount > 0) state.balance += amount;
      renderBalance(amount > 0);
      awardXp(10);
      advanceQuest();
      checkAchievements();
      renderQuest();
      save();
      setMarquee(amount > 0 ? "SIDE QUEST · +" + M.formatCurrency(amount) : "SIDE QUEST · NO REWARD", amount > 0 ? "is-win" : "");
      showPendingBossPrompt();
    });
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
    el.controlsLevel.textContent = String(state.level);
    el.overlayLevel.textContent = String(state.level);
    el.gridSize.textContent = size() + " × " + size() + " grid";
    el.xpFill.style.width = pct.toFixed(1) + "%";
    el.xpText.textContent = state.level >= M.LEVEL_MAX
      ? "MAX LEVEL"
      : Math.floor(state.xp) + " / " + needed + " XP";
    renderQuest();
    renderCabinets();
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
    if (w.feature === "column") return "three full-column banners open " + theme().games.column.title;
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
      "for " + need + " in a row. Amounts are per line at a $0.01 bet; your bet multiplies them. " +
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
        return M.formatCurrency(M.symbolPay(s, count, scale));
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

  /* Both axes are measured from the grid's own box, which is the payline canvas origin,
     and drawing happens before the celebrate transform is applied. */
  function reelGeometry() {
    var gb = el.grid.getBoundingClientRect();
    var n = size();
    return reelEls.map(function (reel) {
      var rb = reel.getBoundingClientRect();
      var rh = rb.height / n;
      var top = rb.top - gb.top;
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
      chip.textContent = "Line " + (e.line + 1) + " · " + e.count + "× · " + M.formatCurrency(e.amount);
      el.linelegend.appendChild(chip);
    });
  }

  /* ---------- controls ---------- */

  function renderBalance(bump) {
    var formatted = M.formatCurrency(state.balance);
    el.balanceAmount.textContent = formatted;
    el.controlsBalanceAmount.textContent = formatted;
    el.overlayBalance.textContent = formatted;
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
    el.bet.textContent = M.formatCurrency(state.bet);
    el.betTotal.textContent = M.formatCurrency(totalBet()) + " total";
    el.betUp.disabled = state.bet >= betMax() || state.spinning;
    el.betDown.disabled = state.bet <= BET_MIN_CENTS || state.spinning;
    el.betMaxButton.disabled = state.bet === betMax() || state.spinning;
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
    var v = Math.max(BET_MIN_CENTS, Math.min(betMax(), next));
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
        setMarquee("Auto stopped — balance too low", "");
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
      var cabinetProgress = Object.assign({}, state.cabinetProgress);
      cabinetProgress[state.theme] = Object.assign({}, cabinetJourney(), {
        level: state.level,
        xp: state.xp
      });
      localStorage.setItem(STORE_KEY, JSON.stringify({
        balance: state.balance,
        bet: state.bet,
        level: state.level,
        xp: state.xp,
        lineCount: state.lineCount,
        theme: state.theme,
        cabinetProgress: cabinetProgress,
        adventure: state.adventure
      }));
    } catch (e) {}
  }

  function validBosses(list, themeKey) {
    if (!Array.isArray(list)) return [];
    var valid = [];
    list.forEach(function (id) {
      var boss = typeof id === "string" && bossFromSavedId(themeKey, id);
      if (boss && valid.indexOf(boss.id) === -1) valid.push(boss.id);
    });
    return valid;
  }

  function validActiveBoss(active, defeatedBosses, themeKey) {
    if (!active || typeof active.id !== "string" ||
        typeof active.hp !== "number" || !isFinite(active.hp)) return null;
    var boss = bossFromSavedId(themeKey, active.id);
    var hp = Math.floor(active.hp);
    if (!boss || hp <= 0 || hp > 100 || defeatedBosses.indexOf(boss.id) !== -1) return null;
    return { id: boss.id, hp: hp };
  }

  function loadCabinetEntry(saved, defaultLevel, defaultXp, themeKey) {
    var entry = newCabinetProgress();
    entry.level = saved && typeof saved.level === "number" && isFinite(saved.level)
      ? M.clampLevel(saved.level) : defaultLevel;
    entry.xp = saved && typeof saved.xp === "number" && isFinite(saved.xp) && saved.xp >= 0
      ? Math.floor(saved.xp) : defaultXp;
    entry.defeatedBosses = validBosses(saved && saved.defeatedBosses, themeKey);
    entry.activeBoss = validActiveBoss(saved && saved.activeBoss, entry.defeatedBosses, themeKey);
    return entry;
  }

  function loadCabinetProgress(data, activeTheme, legacyLevel, legacyXp, legacyAdventure) {
    var progress = {};
    M.themes().forEach(function (t) {
      progress[t.key] = newCabinetProgress();
    });

    if (data && typeof data === "object" && !Array.isArray(data)) {
      M.themes().forEach(function (t) {
        var saved = data[t.key];
        if (!saved || typeof saved !== "object") return;
        progress[t.key] = loadCabinetEntry(saved, 1, 0, t.key);
      });
    } else {
      progress[activeTheme] = loadCabinetEntry(null, legacyLevel, legacyXp, activeTheme);
    }

    var activeSave = data && data[activeTheme];
    if (!activeSave || !Array.isArray(activeSave.defeatedBosses)) {
      progress[activeTheme].defeatedBosses = validBosses(
        legacyAdventure && legacyAdventure.defeatedBosses, activeTheme);
    }
    if (!activeSave || !Object.prototype.hasOwnProperty.call(activeSave, "activeBoss")) {
      progress[activeTheme].activeBoss = validActiveBoss(
        legacyAdventure && legacyAdventure.activeBoss,
        progress[activeTheme].defeatedBosses,
        activeTheme
      );
    }
    M.themes().forEach(function (t) {
      clampProgressToBossGate(progress[t.key], t.key);
    });
    return progress;
  }

  function loadAdventure(data) {
    var adventure = newAdventure();
    if (!data || typeof data !== "object") return adventure;
    ["spins", "wins", "features", "sideGames", "bosses", "jackpots"].forEach(function (key) {
      if (typeof data[key] === "number" && isFinite(data[key]) && data[key] >= 0) {
        adventure[key] = Math.floor(data[key]);
      }
    });
    if (typeof data.questIndex === "number" && isFinite(data.questIndex)) {
      adventure.questIndex = Math.max(0, Math.min(QUESTS.length, Math.floor(data.questIndex)));
    }
    if (Array.isArray(data.achievements)) {
      adventure.achievements = data.achievements.filter(function (id) {
        return ACHIEVEMENTS.some(function (item) { return item.id === id; });
      });
    }
    return adventure;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (typeof data.balance === "number" && data.balance >= 0) state.balance = Math.floor(data.balance);
        var legacyLevel = typeof data.level === "number" ? M.clampLevel(data.level) : 1;
        var legacyXp = typeof data.xp === "number" && isFinite(data.xp) && data.xp >= 0
          ? Math.floor(data.xp) : 0;
        if (typeof data.lineCount === "number") state.lineCount = data.lineCount;
        if (typeof data.theme === "string") state.theme = M.themeKey(data.theme);
        state.cabinetProgress = loadCabinetProgress(
          data.cabinetProgress, state.theme, legacyLevel, legacyXp, data.adventure);
        state.level = state.cabinetProgress[state.theme].level;
        state.xp = state.cabinetProgress[state.theme].xp;
        if (typeof data.bet === "number") state.bet = Math.max(BET_MIN_CENTS, Math.min(betMax(), Math.floor(data.bet)));
        state.adventure = loadAdventure(data.adventure);
      }
    } catch (e) {}
    if (!Object.keys(state.cabinetProgress).length) {
      state.cabinetProgress = loadCabinetProgress(null, state.theme, state.level, state.xp, null);
    }
    clampLineCount();
  }

  function resetGame() {
    stopAuto();
    state.balance = START_BALANCE_CENTS;
    state.bet = BET_MIN_CENTS;
    save();
    renderBalance();
    renderBet();
    renderCabinets();
    clearWins();
    hidePaylines();
    setLegend([]);
    setMarquee("Bank reset to " + M.formatCurrency(START_BALANCE_CENTS), "");
  }

  function resetProgress() {
    stopAuto();
    state.pendingRebuild = false;
    state.level = 1;
    state.xp = 0;
    cabinetJourney().level = 1;
    cabinetJourney().xp = 0;
    cabinetJourney().defeatedBosses = [];
    cabinetJourney().activeBoss = null;
    state.lineCount = 0;
    clampLineCount();
    buildReels(M.randomColumns(size(), pool()));
    buildLineSeg();
    buildPaytable();
    renderProgress();
    renderBet();
    renderBalance();
    save();
    setMarquee("Level and boss progress reset", "");
    showToast("Level and bosses reset");
  }

  /* ---------- events ---------- */

  function bind() {
    function togglePaytable(e) {
      var open = el.paytable.hasAttribute("hidden");
      if (open) el.paytable.removeAttribute("hidden");
      else el.paytable.setAttribute("hidden", "");
      el.help.setAttribute("aria-pressed", String(open));
      e.currentTarget.blur();
    }

    el.spin.addEventListener("click", startSpin);
    el.betUp.addEventListener("click", function () { setBet(state.bet + 1); el.betUp.blur(); });
    el.betDown.addEventListener("click", function () { setBet(state.bet - 1); el.betDown.blur(); });
    el.betMaxButton.addEventListener("click", function () { setBet(betMax()); el.betMaxButton.blur(); });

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
    el.balanceAmount.addEventListener("click", function () {
      if (state.spinning || window.MiniGames.isOpen()) return;
      balanceClickCount += 1;
      if (balanceClickCount < 10) return;
      balanceClickCount = 0;
      state.balance += 100 * M.CENTS_PER_DOLLAR;
      renderBalance(true);
      save();
      setMarquee("TEST CREDIT · +$100", "is-win");
    });
    el.progressReset.addEventListener("click", function () { resetProgress(); el.progressReset.blur(); });
    el.bossAction.addEventListener("click", function () { toggleBoss(); el.bossAction.blur(); });
    el.bossPromptFight.addEventListener("click", function () {
      el.bossPrompt.close();
      toggleBoss();
    });
    el.bossPromptLater.addEventListener("click", function () { el.bossPrompt.close(); });
    el.memoryGame.addEventListener("click", function () { playSideGame("memory", 3); });
    el.dashGame.addEventListener("click", function () { playSideGame("dash", 8); });

    el.sound.addEventListener("click", function () {
      var on = el.sound.getAttribute("aria-pressed") !== "true";
      el.sound.setAttribute("aria-pressed", String(on));
      el.sound.textContent = "Sound: " + (on ? "on" : "off");
      window.Sfx.setEnabled(on);
      if (on) window.Sfx.coin();
      el.sound.blur();
    });

    el.help.addEventListener("click", togglePaytable);
    el.paytableClose.addEventListener("click", togglePaytable);

    document.addEventListener("keydown", function (e) {
      if (window.MiniGames.isOpen()) return;
      var target = e.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return;
      }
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
    document.title = theme().name + " — XENO Specimen Reels";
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
    grantXp: function (n) { awardXp(n); save(); showPendingBossPrompt(); }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
