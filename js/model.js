/* Pure game model: cabinets, levels, grid geometry, wild tiers, paylines and payout maths.
   No DOM access, so the browser build and the Monte Carlo harness share one source of truth.

   Four cabinets ship here. They share one progression ladder (3x3 at level 1 up to 10x10 at
   level 30), one wild ladder and one payout maths, and differ only in palette, symbol set,
   feature glyphs and the copy their mini games speak. Each cabinet carries its own fitted
   PAY_DIVISOR table so every board still lands on the same RTP. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SlotModel = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LEVEL_MAX = 30;
  var POOL_TOTAL = 101;
  var MIN_RUN = 3;
  var MAX_MULT = 40;
  var DEFAULT_THEME = "neon";

  /* Every board pays on 3 in a row: bigger grids get busier, not rarer, which keeps the
     hit rate high while the fitted divisor shrinks the payouts to match. */
  function minRun() {
    return MIN_RUN;
  }

  /* Mini games pay a fraction of the total bet, so bonus rounds add RTP without
     letting it run away. HUNT_PRIZES is one prize per chest. */
  var HUNT_PRIZES = [0, 0.75, 2.25];
  var HUNT_BASE = 0.9;
  var MINE_HOUSE = 0.86;
  var MINE_TILES = 25;

  /* Sticky wilds: a 5x3 board, three respins, wilds lock where they land. */
  var STICKY_REELS = 5;
  var STICKY_ROWS = 3;
  var STICKY_SPINS = 3;
  /* A landing wild refills the counter, so the round could in principle go on for a very long
     time. This caps the total spins per round. */
  var STICKY_MAX_SPINS = 30;
  var STICKY_BASE = 0.0075;

  var FEATURE_GAMES = ["hunt", "mine", "sticky"];

  function mineCount(level) {
    return clampLevel(level) >= 26 ? 4 : 3;
  }

  /* Ladder of fair multipliers for revealing gems, marked down by the house factor.
     Ladder[k] pays after k safe reveals; each step compounds the odds of surviving it. */
  function mineLadder(mines) {
    var safe = MINE_TILES - mines;
    var ladder = [];
    var mult = MINE_HOUSE;
    for (var k = 0; k < safe; k++) {
      ladder.push(Math.round(mult * 100) / 100);
      mult *= (MINE_TILES - k) / (safe - k);
    }
    return ladder;
  }

  /* ---------- cabinets ----------
     Weight ladder (26 22 18 14 11 8 4 2) is shared so hit frequency behaves the same in
     every cabinet, but the pay ladders are deliberately shaped differently per cabinet,
     which is why each one needs its own fitted divisor rather than a shared one. */

  var NEON = {
    key: "neon",
    name: "Neon Reels",
    logo: ["NEON", "REELS"],
    tagline: "Original fruit cabinet",
    marquee: "Press spin to play",
    palette: {
      "--bg": "#07060f", "--panel": "#120f26", "--panel-2": "#1b1638", "--edge": "#2c2456",
      "--neon": "#22d3ee", "--neon-2": "#a855f7", "--gold": "#fbbf24", "--text": "#e9e6ff",
      "--muted": "#9b95c9", "--win": "#34d399", "--deep": "#0c0a1c",
      "--reel-a": "#171238", "--reel-b": "#0d0a20", "--face-a": "#241a4a", "--face-b": "#120d2a",
      "--glow-1": "rgba(168, 85, 247, .30)", "--glow-2": "rgba(34, 211, 238, .22)",
      "--glow-3": "rgba(251, 191, 36, .14)"
    },
    symbols: [
      { key: "cherry", glyph: "🍒", name: "Cherry", weight: 26, pay: { 3: 8, 4: 22, 5: 70 } },
      { key: "lemon", glyph: "🍋", name: "Lemon", weight: 22, pay: { 3: 7, 4: 22, 5: 65 } },
      { key: "melon", glyph: "🍉", name: "Melon", weight: 18, pay: { 3: 6, 4: 18, 5: 55 } },
      { key: "bell", glyph: "🔔", name: "Bell", weight: 14, pay: { 3: 6, 4: 16, 5: 45 } },
      { key: "star", glyph: "⭐", name: "Star", weight: 11, pay: { 3: 9, 4: 28, 5: 70 } },
      { key: "diamond", glyph: "💎", name: "Diamond", weight: 8, pay: { 3: 22, 4: 70, 5: 200 } },
      { key: "seven", glyph: "7️⃣", name: "Seven", weight: 4, pay: { 3: 45, 4: 160, 5: 550 } },
      { key: "crown", glyph: "👑", name: "Crown", weight: 2, pay: { 3: 110, 4: 440, 5: 1750 } }
    ],
    wilds: [
      { key: "wild", glyph: "🃏", name: "Wild", unlock: 1, mult: 1, ramp: 8 },
      { key: "wild2", glyph: "💎", name: "Wild x2", unlock: 6, mult: 2, ramp: 8 },
      { key: "gift", glyph: "🎁", name: "Gift", unlock: 12, mult: 1, feature: "hunt", ramp: 12 },
      { key: "wild5", glyph: "🌈", name: "Wild x5", unlock: 18, mult: 5, ramp: 10 },
      { key: "sticky", glyph: "📌", name: "Sticky", unlock: 21, mult: 1, feature: "sticky", ramp: 11 },
      { key: "bomb", glyph: "💣", name: "Bomb", unlock: 24, mult: 1, feature: "mine", ramp: 12 },
      { key: "oracle", glyph: "🔮", name: "Oracle", unlock: 28, mult: 1, feature: "any", ramp: 14 }
    ],
    announce: {
      hunt: "🎁 Gift wilds — bonus round!",
      mine: "💣 Bombs found — mine field!",
      sticky: "📌 Sticky wilds — respins!"
    },
    games: {
      hunt: {
        title: "BONUS HUNT",
        sub: "Three chests, one prize. Gift wilds opened this round.",
        glyph: "🎁",
        best: "Jackpot chest", good: "Nice haul", empty: "Empty chest"
      },
      mine: {
        title: "MINE FIELD",
        sub: "{mines} bombs in {tiles} tiles. Reveal gems, then cash out whenever you like.",
        safe: "💎", bomb: "💣", busted: "Boom — no gems this round", cleared: "Field cleared"
      },
      sticky: {
        title: "STICKY WILDS",
        sub: "{spins} respins. Any wild that lands stays locked and refills the counter, and keeps paying on later spins.",
        empty: "No gems this round"
      }
    }
  };

  /* An original 8-bit platformer cabinet: brick, spore, coin, boot, flag. No character,
     no logo, no pipe-and-mushroom pairing — just the genre's furniture. */
  var BRICKQUEST = {
    key: "brickquest",
    name: "Brickquest",
    logo: ["BRICK", "QUEST"],
    tagline: "8-bit platformer cabinet",
    marquee: "Press start to jump in",
    palette: {
      "--bg": "#0e1526", "--panel": "#17233d", "--panel-2": "#1f3050", "--edge": "#33507d",
      "--neon": "#4cc9f0", "--neon-2": "#f77f00", "--gold": "#ffd60a", "--text": "#f2f7ff",
      "--muted": "#a8bede", "--win": "#57cc57", "--deep": "#0a1120",
      "--reel-a": "#1d3050", "--reel-b": "#0f1e33", "--face-a": "#2a4470", "--face-b": "#14243d",
      "--glow-1": "rgba(76, 201, 240, .28)", "--glow-2": "rgba(247, 127, 0, .20)",
      "--glow-3": "rgba(87, 204, 87, .16)"
    },
    symbols: [
      { key: "brick", glyph: "🧱", name: "Brick", weight: 26, pay: { 3: 6, 4: 18, 5: 60 } },
      { key: "spore", glyph: "🍄", name: "Spore Cap", weight: 22, pay: { 3: 8, 4: 24, 5: 68 } },
      { key: "coin", glyph: "🪙", name: "Coin", weight: 18, pay: { 3: 7, 4: 20, 5: 58 } },
      { key: "boot", glyph: "👢", name: "Work Boot", weight: 14, pay: { 3: 6, 4: 16, 5: 44 } },
      { key: "raptor", glyph: "🦖", name: "Raptor", weight: 11, pay: { 3: 10, 4: 30, 5: 76 } },
      { key: "moon", glyph: "🌙", name: "Moon Coin", weight: 8, pay: { 3: 20, 4: 64, 5: 190 } },
      { key: "flag", glyph: "🏁", name: "Goal Flag", weight: 4, pay: { 3: 42, 4: 150, 5: 520 } },
      { key: "trophy", glyph: "🏆", name: "Trophy Case", weight: 2, pay: { 3: 100, 4: 400, 5: 1600 } }
    ],
    wilds: [
      { key: "wild", glyph: "🍀", name: "Clover", unlock: 1, mult: 1, ramp: 8 },
      { key: "wild2", glyph: "⚡", name: "Bolt x2", unlock: 6, mult: 2, ramp: 8 },
      { key: "gift", glyph: "📦", name: "Crate", unlock: 12, mult: 1, feature: "hunt", ramp: 12 },
      { key: "wild5", glyph: "🔥", name: "Blaze x5", unlock: 18, mult: 5, ramp: 10 },
      { key: "sticky", glyph: "🕸️", name: "Web", unlock: 21, mult: 1, feature: "sticky", ramp: 11 },
      { key: "bomb", glyph: "🧨", name: "Dynamite", unlock: 24, mult: 1, feature: "mine", ramp: 12 },
      { key: "oracle", glyph: "🌠", name: "Shooting Star", unlock: 28, mult: 1, feature: "any", ramp: 14 }
    ],
    announce: {
      hunt: "📦 Crates stacked — item cache!",
      mine: "🧨 Dynamite found — dig site!",
      sticky: "🕸️ Web shot — stuck wilds!"
    },
    games: {
      hunt: {
        title: "ITEM CACHE",
        sub: "Three crates, one prize. Crate wilds opened this round.",
        glyph: "📦",
        best: "Jackpot crate", good: "Nice haul", empty: "Empty crate"
      },
      mine: {
        title: "DIG SITE",
        sub: "{mines} sticks in {tiles} tiles. Dig up loot, then cash out whenever you like.",
        safe: "🪙", bomb: "🧨", busted: "Fuse blown — no loot this round", cleared: "Site cleared"
      },
      sticky: {
        title: "STUCK WILDS",
        sub: "{spins} respins. Any wild that lands stays webbed in place and refills the counter, and keeps paying on later spins.",
        empty: "No loot this round"
      }
    }
  };

  /* An original sword-and-sorcery quest cabinet: shields, bows, wands and a dragon.
     Deliberately avoids the trinity, the blade-and-hilt hero prop and every proper noun
     from the games it nods at. */
  var REALMQUEST = {
    key: "realmquest",
    name: "Realmquest",
    logo: ["REALM", "QUEST"],
    tagline: "Sword-and-sorcery cabinet",
    marquee: "Press spin to begin the quest",
    palette: {
      "--bg": "#0a1410", "--panel": "#12241c", "--panel-2": "#1a3327", "--edge": "#2f5a41",
      "--neon": "#7bd389", "--neon-2": "#c9a227", "--gold": "#e0b64a", "--text": "#eef6ea",
      "--muted": "#9dbba6", "--win": "#86d96b", "--deep": "#08110d",
      "--reel-a": "#1a3226", "--reel-b": "#0e1f17", "--face-a": "#24422f", "--face-b": "#10241a",
      "--glow-1": "rgba(123, 211, 137, .26)", "--glow-2": "rgba(201, 162, 39, .18)",
      "--glow-3": "rgba(230, 182, 74, .14)"
    },
    symbols: [
      { key: "shield", glyph: "🛡️", name: "Shield", weight: 26, pay: { 3: 7, 4: 20, 5: 64 } },
      { key: "bow", glyph: "🏹", name: "Yew Bow", weight: 22, pay: { 3: 6, 4: 18, 5: 58 } },
      { key: "torch", glyph: "🔥", name: "Torch", weight: 18, pay: { 3: 8, 4: 24, 5: 66 } },
      { key: "wand", glyph: "🪄", name: "Wand", weight: 14, pay: { 3: 7, 4: 19, 5: 46 } },
      { key: "flask", glyph: "🧪", name: "Flask", weight: 11, pay: { 3: 9, 4: 27, 5: 72 } },
      { key: "key", glyph: "🗝️", name: "Rusty Key", weight: 8, pay: { 3: 21, 4: 68, 5: 196 } },
      { key: "griffin", glyph: "🦅", name: "Griffin", weight: 4, pay: { 3: 44, 4: 158, 5: 540 } },
      { key: "dragon", glyph: "🐉", name: "Dragon", weight: 2, pay: { 3: 105, 4: 420, 5: 1680 } }
    ],
    wilds: [
      { key: "wild", glyph: "🍃", name: "Windleaf", unlock: 1, mult: 1, ramp: 8 },
      { key: "wild2", glyph: "💫", name: "Starfall x2", unlock: 6, mult: 2, ramp: 8 },
      { key: "gift", glyph: "📜", name: "Scroll", unlock: 12, mult: 1, feature: "hunt", ramp: 12 },
      { key: "wild5", glyph: "🌪️", name: "Tempest x5", unlock: 18, mult: 5, ramp: 10 },
      { key: "sticky", glyph: "⛓️", name: "Chain", unlock: 21, mult: 1, feature: "sticky", ramp: 11 },
      { key: "bomb", glyph: "🪤", name: "Snare Trap", unlock: 24, mult: 1, feature: "mine", ramp: 12 },
      { key: "oracle", glyph: "👁️", name: "Omensight", unlock: 28, mult: 1, feature: "any", ramp: 14 }
    ],
    announce: {
      hunt: "📜 Scrolls opened — relic cache!",
      mine: "🪤 Snares sprung — trap vault!",
      sticky: "⛓️ Chains up — bound wilds!"
    },
    games: {
      hunt: {
        title: "RELIC CACHE",
        sub: "Three urns, one relic. Scroll wilds opened this round.",
        glyph: "📜",
        best: "Ancient relic", good: "Fair find", empty: "Empty urn"
      },
      mine: {
        title: "TRAP VAULT",
        sub: "{mines} snares in {tiles} tiles. Claim relics, then cash out whenever you like.",
        safe: "🧪", bomb: "🪤", busted: "Snare sprung — no relics this round", cleared: "Vault cleared"
      },
      sticky: {
        title: "BOUND WILDS",
        sub: "{spins} respins. Any wild that lands stays chained in place and refills the counter, and keeps paying on later spins.",
        empty: "No relics this round"
      }
    }
  };

  /* An original high-speed cabinet: sneakers, clouds, skate wheels and a rocket.
     The mascot, the rival, the collectible rings and every logo cue are left out. */
  var TURBODASH = {
    key: "turbodash",
    name: "Turbodash",
    logo: ["TURBO", "DASH"],
    tagline: "High-speed cabinet",
    marquee: "Press spin to boost",
    palette: {
      "--bg": "#061024", "--panel": "#0c1b3a", "--panel-2": "#12274f", "--edge": "#1f4278",
      "--neon": "#35a7ff", "--neon-2": "#ff4d5e", "--gold": "#ffd93d", "--text": "#eef5ff",
      "--muted": "#9db4d8", "--win": "#3ddc97", "--deep": "#050c1c",
      "--reel-a": "#12305c", "--reel-b": "#0a1c36", "--face-a": "#1c3f70", "--face-b": "#0c1e38",
      "--glow-1": "rgba(53, 167, 255, .30)", "--glow-2": "rgba(255, 77, 94, .20)",
      "--glow-3": "rgba(255, 217, 61, .16)"
    },
    symbols: [
      { key: "sneaker", glyph: "👟", name: "Sneaker", weight: 26, pay: { 3: 6, 4: 19, 5: 62 } },
      { key: "cloud", glyph: "☁️", name: "Cloud", weight: 22, pay: { 3: 7, 4: 21, 5: 60 } },
      { key: "wave", glyph: "🌊", name: "Wave", weight: 18, pay: { 3: 6, 4: 17, 5: 54 } },
      { key: "spark", glyph: "⚡", name: "Spark", weight: 14, pay: { 3: 8, 4: 25, 5: 68 } },
      { key: "medal", glyph: "🥇", name: "Medal", weight: 11, pay: { 3: 10, 4: 29, 5: 72 } },
      { key: "skate", glyph: "🛼", name: "Skate Wheel", weight: 8, pay: { 3: 21, 4: 66, 5: 192 } },
      { key: "comet", glyph: "☄️", name: "Comet", weight: 4, pay: { 3: 43, 4: 155, 5: 530 } },
      { key: "rocket", glyph: "🚀", name: "Rocket", weight: 2, pay: { 3: 102, 4: 410, 5: 1650 } }
    ],
    wilds: [
      { key: "wild", glyph: "🌀", name: "Vortex", unlock: 1, mult: 1, ramp: 8 },
      { key: "wild2", glyph: "💥", name: "Boost x2", unlock: 6, mult: 2, ramp: 8 },
      { key: "gift", glyph: "🎯", name: "Bullseye", unlock: 12, mult: 1, feature: "hunt", ramp: 12 },
      { key: "wild5", glyph: "☄️", name: "Comet x5", unlock: 18, mult: 5, ramp: 10 },
      { key: "sticky", glyph: "🧲", name: "Magnet", unlock: 21, mult: 1, feature: "sticky", ramp: 11 },
      { key: "bomb", glyph: "🌋", name: "Eruption", unlock: 24, mult: 1, feature: "mine", ramp: 12 },
      { key: "oracle", glyph: "🌌", name: "Nova", unlock: 28, mult: 1, feature: "any", ramp: 14 }
    ],
    announce: {
      hunt: "🎯 Bullseyes hit — dart board!",
      mine: "🌋 Eruption brewing — lava run!",
      sticky: "🧲 Magnets on — held wilds!"
    },
    games: {
      hunt: {
        title: "DART BOARD",
        sub: "Three boards, one prize. Bullseye wilds opened this round.",
        glyph: "🎯",
        best: "Bullseye board", good: "Nice hit", empty: "Blank board"
      },
      mine: {
        title: "LAVA RUN",
        sub: "{mines} vents in {tiles} tiles. Dash across the cool tiles, then cash out whenever you like.",
        safe: "💠", bomb: "🌋", busted: "Burst through — no credits this round", cleared: "Run cleared"
      },
      sticky: {
        title: "HELD WILDS",
        sub: "{spins} respins. Any wild that lands stays held in place and refills the counter, and keeps paying on later spins.",
        empty: "No credits this round"
      }
    }
  };

  var THEME_LIST = [NEON, BRICKQUEST, REALMQUEST, TURBODASH];

  /* Fitted per cabinet per level by test/sim.js so every board lands on the same RTP.
     Index = level - 1. Line wins are i.i.d. across paylines, so one fit serves them all.
     Filled in below by fitTables(); kept here so the shipped file is readable. */
  var PAY_DIVISOR = {
    neon: [
      0.3242, 0.3242, 0.3242, 0.3242, 0.3242, 0.6104, 0.6104, 0.6976, 0.6976, 0.8445,
      0.8445, 0.9674, 1.3329, 1.4189, 1.4189, 1.5835, 1.5835, 3.2091, 3.2091, 3.2091,
      4.68, 4.7963, 5.3315, 6.7675, 6.7675, 6.6644, 12.2702, 13.3867, 16.9173, 17.9938
    ],
    brickquest: [
      0.2984, 0.2984, 0.2984, 0.2984, 0.2984, 0.5731, 0.5731, 0.6664, 0.6664, 0.8109,
      0.8109, 0.9257, 1.2723, 1.3329, 1.3329, 1.5084, 1.5084, 3.0835, 3.0835, 3.0835,
      4.4429, 4.4571, 5.1747, 6.6644, 6.6644, 6.474, 11.9809, 12.5671, 16.3209, 16.8831
    ],
    realmquest: [
      0.306, 0.306, 0.306, 0.306, 0.306, 0.5804, 0.5804, 0.6686, 0.6686, 0.8232,
      0.8232, 0.936, 1.2764, 1.3371, 1.3371, 1.555, 1.555, 3.1209, 3.1209, 3.1209,
      4.6532, 4.6651, 5.2495, 6.7345, 6.7345, 6.474, 12.0342, 12.9257, 16.559, 17.1031
    ],
    turbodash: [
      0.2908, 0.2908, 0.2908, 0.2908, 0.2908, 0.5712, 0.5712, 0.6449, 0.6449, 0.8023,
      0.8023, 0.9257, 1.2723, 1.3329, 1.3329, 1.5146, 1.5146, 3.0641, 3.0641, 3.0641,
      4.4571, 4.5439, 5.1411, 6.6184, 6.6184, 6.5241, 11.906, 12.7028, 16.6528, 17.1918
    ]
  };

  /* Every cabinet is stamped once: wild flags, lookups and a 1s divisor placeholder so a
     missing fit shows up as "payouts at face value" rather than a crash. */
  THEME_LIST.forEach(function (t) {
    t.symbols.forEach(function (s) { s.isWild = false; });
    t.wilds.forEach(function (s) { s.isWild = true; });
    t.byKey = {};
    t.symbols.concat(t.wilds).forEach(function (s) { t.byKey[s.key] = s; });
    t.baseWild = t.wilds.filter(function (w) { return !w.feature; })[0];
    if (!PAY_DIVISOR[t.key]) {
      PAY_DIVISOR[t.key] = [];
      for (var i = 0; i < LEVEL_MAX; i++) PAY_DIVISOR[t.key].push(1);
    }
  });

  var byKeyOf = {};
  THEME_LIST.forEach(function (t) { byKeyOf[t.key] = t; });

  function themeKey(key) {
    return byKeyOf[key] ? key : DEFAULT_THEME;
  }

  function theme(key) {
    return byKeyOf[themeKey(key)];
  }

  function themes() {
    return THEME_LIST.slice();
  }

  function divisorTable(key) {
    return PAY_DIVISOR[themeKey(key)];
  }

  /* ---------- progression ---------- */

  function clampLevel(level) {
    var n = Math.floor(Number(level) || 1);
    return Math.max(1, Math.min(LEVEL_MAX, n));
  }

  /* Level 1 plays a 3x3 grid, level 30 a 10x10 grid. */
  function gridSize(level) {
    return 3 + Math.floor((clampLevel(level) - 1) * 7 / (LEVEL_MAX - 1));
  }

  function xpNeeded(level) {
    return 60 + (clampLevel(level) - 1) * 30;
  }

  function lineCount(size) {
    return size * 2 + 2;
  }

  /* More wilds means more hits, and payouts are fitted per level to offset that. */
  function wildDensity(level, key) {
    var t = theme(key);
    var l = clampLevel(level);
    var total = 0;
    wildsAt(l, t).forEach(function (w) { total += wildWeight(w, l); });
    return total / POOL_TOTAL;
  }

  /* RTP is independent of how many paylines are active, since every line is drawn from
     the same distribution, so one divisor per level covers all line selections. */
  function payScale(level, size, key) {
    var table = divisorTable(key);
    var divisor = table[clampLevel(level) - 1] || 1;
    return 1 / divisor;
  }

  function wildWeight(wild, level) {
    return 1 + Math.floor(Math.max(0, level - wild.unlock + 1) / wild.ramp);
  }

  function wildsAt(level, key) {
    var t = theme(key);
    return t.wilds.filter(function (w) { return w.unlock <= clampLevel(level); });
  }

  /* Wilds take weight away from the base symbols so hit frequency stays sane at high levels. */
  function buildPool(level, key) {
    var l = clampLevel(level);
    var t = theme(key);
    var wildTotal = 0;
    wildsAt(l, t).forEach(function (w) { wildTotal += wildWeight(w, l); });

    var baseTotal = t.symbols.reduce(function (a, s) { return a + s.weight; }, 0);
    var scale = Math.max(0.15, (POOL_TOTAL - wildTotal) / baseTotal);

    var pool = [];
    t.symbols.forEach(function (s) {
      var count = Math.max(1, Math.round(s.weight * scale));
      for (var i = 0; i < count; i++) pool.push(s);
    });
    wildsAt(l, t).forEach(function (w) {
      var count = wildWeight(w, l);
      for (var j = 0; j < count; j++) pool.push(w);
    });
    return pool;
  }

  /* rnd may be a number in [0,1) or a generator, so the sim can drive reproducible spins. */
  /* Clamped so a random source that returns something outside [0,1) still yields a symbol
     rather than undefined, which would otherwise break the round halfway through. */
  function pickSymbol(pool, rnd) {
    var r = typeof rnd === "function" ? rnd() : (rnd === undefined ? Math.random() : rnd);
    var i = Math.floor(r * pool.length);
    if (!(i >= 0) || i >= pool.length) i = Math.floor(Math.random() * pool.length);
    return pool[i];
  }

  function randomColumns(size, pool, rnd) {
    var cols = [];
    for (var i = 0; i < size; i++) {
      var col = [];
      for (var r = 0; r < size; r++) col.push(pickSymbol(pool, rnd));
      cols.push(col);
    }
    return cols;
  }

  /* ---------- paylines ---------- */

  /* Every row, every column and both diagonals pay left to right (columns top to bottom). */
  function buildLines(size) {
    var lines = [];
    var i, r, c;

    for (r = 0; r < size; r++) {
      var row = [];
      for (i = 0; i < size; i++) row.push(r);
      lines.push(row);
    }
    for (c = 0; c < size; c++) {
      var col = [];
      for (i = 0; i < size; i++) col.push(c);
      lines.push(col);
    }
    var down = [];
    var up = [];
    for (i = 0; i < size; i++) { down.push(i); up.push(size - 1 - i); }
    lines.push(down);
    lines.push(up);
    return lines;
  }

  /* 1 / half / all, deduped for small grids. */
  function linePresets(size) {
    var total = lineCount(size);
    var presets = [1, Math.round(total / 2), total];
    return presets.filter(function (v, i) { return presets.indexOf(v) === i; });
  }

  function presetLines(size, count) {
    var total = lineCount(size);
    var take = Math.max(1, Math.min(total, count));
    return buildLines(size).slice(0, take);
  }

  /* ---------- payouts ---------- */

  function symbolPay(sym, count, scale) {
    if (!sym || !sym.pay) return 0;
    var base;
    if (count <= 5) base = sym.pay[count];
    else base = sym.pay[5] * (1 + 0.6 * (count - 5));
    return Math.max(1, Math.round(base * scale));
  }

  function evaluateLine(columns, line, scale, runNeeded) {
    var syms = [];
    var i;
    for (i = 0; i < line.length; i++) syms.push(columns[i][line[i]]);

    var base = null;
    var allWild = true;
    for (i = 0; i < syms.length; i++) {
      if (!syms[i].isWild) { base = syms[i]; allWild = false; break; }
    }

    if (!base) {
      if (!allWild) return null;
      return { count: syms.length, sym: null, pay: 0, mult: MAX_MULT, line: line, cells: [] };
    }

    var count = 0;
    var mult = 1;
    for (i = 0; i < syms.length; i++) {
      var s = syms[i];
      if (s.key === base.key || s.isWild) {
        count++;
        if (s.isWild) mult *= s.mult || 1;
      } else break;
    }
    if (count < (runNeeded || MIN_RUN)) return null;

    mult = Math.min(MAX_MULT, mult);
    var cells = [];
    for (i = 0; i < count; i++) cells.push(line[i]);

    return {
      count: count,
      sym: base,
      mult: mult,
      pay: Math.round(symbolPay(base, count, scale) * mult),
      line: line,
      cells: cells
    };
  }

  function evaluate(columns, activeLines, level, bet, scaleOverride, key) {
    var size = columns.length;
    var scale = scaleOverride === undefined ? payScale(clampLevel(level), size, key) : scaleOverride;
    var needed = minRun(size);
    var wins = [];
    var total = 0;
    var cells = [];

    activeLines.forEach(function (line, index) {
      var res = evaluateLine(columns, line, scale, needed);
      if (!res || !res.pay) return;
      res.lineIndex = index;
      res.amount = res.pay * bet;
      total += res.amount;
      wins.push(res);
      res.cells.forEach(function (row, reel) {
        var k = reel + ":" + row;
        if (cells.indexOf(k) === -1) cells.push(k);
      });
    });

    return { wins: wins, total: total, cells: cells, scale: scale };
  }

  /* ---------- features ---------- */

  function featuresIn(columns) {
    var found = { hunt: 0, mine: 0, sticky: 0, oracle: 0 };
    columns.forEach(function (col) {
      col.forEach(function (s) {
        if (!s.feature) return;
        if (found[s.feature] !== undefined) found[s.feature]++;
      });
    });
    return found;
  }

  /* Feature wilds need a bigger cluster on a bigger board, else bonuses fire every spin. */
  function featureNeeded(size) {
    return size >= 9 ? 5 : size >= 7 ? 4 : 3;
  }

  /* Returns a mini game key or null. Oracle picks between the three games. */
  function featureTrigger(columns, rnd) {
    var found = featuresIn(columns);
    var need = featureNeeded(columns.length);
    var roll = rnd === undefined ? Math.random : rnd;
    if (found.oracle >= need) {
      return FEATURE_GAMES[Math.floor(roll() * FEATURE_GAMES.length) % FEATURE_GAMES.length];
    }
    if (found.hunt >= need) return "hunt";
    if (found.sticky >= need) return "sticky";
    if (found.mine >= need) return "mine";
    return null;
  }

  /* A sticky wild board: unlocked cells re-roll on every respin, wilds lock where they land.
     The wild to plant is passed in because each cabinet names its own. */
  function stickyColumns(reels, rows, pool, locked, rnd, wild) {
    var cols = [];
    for (var i = 0; i < reels; i++) {
      var col = [];
      for (var r = 0; r < rows; r++) {
        if (locked[i] && locked[i][r]) col.push(wild || byKeyOf[DEFAULT_THEME].baseWild);
        else col.push(pickSymbol(pool, rnd));
      }
      cols.push(col);
    }
    return cols;
  }

  /* The three horizontal lines of a sticky board. */
  function stickyLines(reels, rows) {
    var lines = [];
    for (var r = 0; r < rows; r++) {
      var line = [];
      for (var i = 0; i < reels; i++) line.push(r);
      lines.push(line);
    }
    return lines;
  }

  return {
    LEVEL_MAX: LEVEL_MAX,
    MIN_RUN: MIN_RUN,
    MAX_MULT: MAX_MULT,
    DEFAULT_THEME: DEFAULT_THEME,
    PAY_DIVISOR: PAY_DIVISOR,
    MINE_HOUSE: MINE_HOUSE,
    MINE_TILES: MINE_TILES,
    HUNT_PRIZES: HUNT_PRIZES,
    HUNT_BASE: HUNT_BASE,
    STICKY_REELS: STICKY_REELS,
    STICKY_ROWS: STICKY_ROWS,
    STICKY_SPINS: STICKY_SPINS,
    STICKY_MAX_SPINS: STICKY_MAX_SPINS,
    STICKY_BASE: STICKY_BASE,
    FEATURE_GAMES: FEATURE_GAMES,
    clampLevel: clampLevel,
    theme: theme,
    themeKey: themeKey,
    themes: themes,
    divisorTable: divisorTable,
    gridSize: gridSize,
    xpNeeded: xpNeeded,
    mineCount: mineCount,
    mineLadder: mineLadder,
    minRun: minRun,
    wildDensity: wildDensity,
    featureNeeded: featureNeeded,
    featureTrigger: featureTrigger,
    stickyColumns: stickyColumns,
    stickyLines: stickyLines,
    lineCount: lineCount,
    payScale: payScale,
    wildWeight: wildWeight,
    wildsAt: wildsAt,
    buildPool: buildPool,
    pickSymbol: pickSymbol,
    randomColumns: randomColumns,
    buildLines: buildLines,
    linePresets: linePresets,
    presetLines: presetLines,
    symbolPay: symbolPay,
    evaluateLine: evaluateLine,
    evaluate: evaluate,
    featuresIn: featuresIn
  };
});
