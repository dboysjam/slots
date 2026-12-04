/* Fits model.PAY_DIVISOR so every level of every cabinet lands on the same RTP, then reports.
     node test/sim.js tune [theme] [spins]   |   node test/sim.js report [theme] [spins]

   Every payline is drawn from the same symbol distribution, so expected return per line
   is the unit that matters: RTP = lineReturn / bet no matter how many lines are active.
   Estimating one line per spin is also ~20x cheaper than simulating a whole board. */
const M = require('../js/model.js');

const TARGET = 0.92;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Mine field EV under optimal play, in units of the total bet. */
function mineEv(mines) {
  const ladder = M.mineLadder(mines);
  const safe = M.MINE_TILES - mines;
  const value = new Array(ladder.length + 1).fill(0);
  for (let k = ladder.length - 1; k >= 0; k--) {
    if (k >= safe) { value[k] = ladder[k]; continue; }
    const survive = (M.MINE_TILES - k - mines) / (M.MINE_TILES - k);
    value[k] = Math.max(ladder[k], survive * value[k + 1]);
  }
  return value[0];
}

/* Expected return of one payline, computed exactly by walking the symbol distribution
   forward. A win is the run that starts at the first non-wild symbol and ends at the first
   mismatching symbol, so it is paid the moment the run breaks (or when the line ends).
   States: leading wilds, or (base symbol, run length, multiplier product). Exact, so the
   fit below carries no sampling error. */
function exactLine(level, theme, scaleOverride) {
  const size = M.gridSize(level);
  const pool = M.buildPool(level, theme);
  const scale = scaleOverride === undefined ? M.payScale(level, size, theme) : scaleOverride;
  const needed = M.minRun(size);
  const byKey = M.theme(theme).byKey;

  const prob = new Map();
  pool.forEach(s => prob.set(s.key, (prob.get(s.key) || 0) + 1 / pool.length));

  const payout = (base, k, m) => (k < needed ? 0 : Math.round(M.symbolPay(byKey[base], k, scale) * m));

  /* Leading wilds carry no base symbol yet, so they are keyed by multiplier alone and
     their run length is simply the number of reels consumed so far. */
  let leading = new Map([[1, 1]]);
  let alive = new Map();
  let ev = 0;
  let hit = 0;

  function harvest(st) {
    const pay = payout(st.base, st.k, st.m);
    if (pay <= 0) return;
    ev += st.p * pay;
    hit += st.p;
  }

  for (let reel = 0; reel < size; reel++) {
    const next = new Map();
    const leadingNext = new Map();
    const k = reel + 1;

    function add(base, run, m, p) {
      const id = base + '|' + run + '|' + m;
      const slot = next.get(id);
      if (slot) slot.p += p;
      else next.set(id, { base: base, k: run, m: m, p: p });
    }

    function extend(st, sym, key, ps) {
      if (sym.isWild) add(st.base, st.k + 1, Math.min(M.MAX_MULT, st.m * sym.mult), st.p * ps);
      else if (sym.key === st.base) add(st.base, st.k + 1, st.m, st.p * ps);
      else harvest({ base: st.base, k: st.k, m: st.m, p: st.p * ps });
    }

    prob.forEach((ps, key) => {
      const sym = byKey[key];
      leading.forEach((p, m) => {
        if (sym.isWild) {
          const nm = Math.min(M.MAX_MULT, m * sym.mult);
          leadingNext.set(nm, (leadingNext.get(nm) || 0) + p * ps);
        } else {
          add(key, k, m, p * ps);
        }
      });
      alive.forEach(st => extend(st, sym, key, ps));
    });

    alive = next;
    leading = leadingNext;
  }

  /* Runs still open at the end of the line pay out too. */
  alive.forEach(harvest);

  return { ev: ev, hit: hit };
}

/* Monte Carlo cross check of the exact solver above. */
function lineStats(level, spins, seed, theme) {
  const size = M.gridSize(level);
  const pool = M.buildPool(level, theme);
  const scale = M.payScale(level, size, theme);
  const needed = M.minRun(size);
  const line = M.buildLines(size)[0];
  const rnd = mulberry(seed);

  let sum = 0;
  let sumSq = 0;
  let hits = 0;

  for (let i = 0; i < spins; i++) {
    const cols = M.randomColumns(size, pool, rnd);
    const res = M.evaluateLine(cols, line, scale, needed);
    const pay = res && res.pay ? res.pay : 0;
    sum += pay;
    sumSq += pay * pay;
    if (pay > 0) hits++;
  }

  const mean = sum / spins;
  return {
    mean: mean,
    stderr: Math.sqrt(Math.max(0, sumSq / spins - mean * mean) / spins),
    hit: hits / spins
  };
}

/* Sticky wilds EV in units of the total bet: a 5x3 board with three respins where a landing
   wild locks in place and refills the counter, paid on the level's own pay scale, capped at
   STICKY_MAX_SPINS. STICKY_BASE then prices the round. Respins are free and every respin
   pays a non-negative amount, so playing to the end always beats cashing out early in
   expectation: the option only trades variance, never adds expectation. */
function stickyEv(level, spins, seed, theme) {
  const reels = M.STICKY_REELS;
  const rows = M.STICKY_ROWS;
  const lines = M.stickyLines(reels, rows);
  const pool = M.buildPool(level, theme);
  const scale = M.payScale(level, reels, theme);
  const wild = M.theme(theme).baseWild;
  const rnd = mulberry(seed);
  let sum = 0;
  let wilds = 0;
  let used = 0;

  for (let i = 0; i < spins; i++) {
    const locked = [];
    for (let c = 0; c < reels; c++) locked.push([false, false, false]);
    let left = M.STICKY_SPINS;
    let roundSpins = 0;

    while (left > 0 && roundSpins < M.STICKY_MAX_SPINS) {
      const cols = M.stickyColumns(reels, rows, pool, locked, rnd, wild);
      let fresh = 0;
      for (let c = 0; c < reels; c++) {
        for (let r = 0; r < rows; r++) {
          if (!locked[c][r] && cols[c][r].isWild) { locked[c][r] = true; fresh++; }
        }
      }
      sum += M.evaluate(cols, lines, level, 1, scale, theme).total;
      left = fresh > 0 ? M.STICKY_SPINS : left - 1;
      roundSpins++;
    }

    locked.forEach(col => col.forEach(on => { if (on) wilds++; }));
    used += roundSpins;
  }

  return { ev: (sum / spins) * M.STICKY_BASE, wilds: wilds / spins, spins: used / spins };
}

/* Feature wilds need a whole board to land, so their share is solved exactly. */
function featureStats(level, seed, theme) {
  seed = seed === undefined ? 4242 : seed;
  const size = M.gridSize(level);
  const pool = M.buildPool(level, theme);
  const expectedHuntMatches = M.HUNT_EXPECTED_MATCHES * M.HUNT_CHOICES / 2;
  const hunt = (M.HUNT_PRIZES.reduce((a, b) => a + b, 0) / M.HUNT_PRIZES.length) *
    M.HUNT_BASE * M.HUNT_MATCH_SCALE * expectedHuntMatches;
  const mine = mineEv(M.mineCount(level));
  const hasSticky = M.wildsAt(level, theme).some(w => w.feature === 'sticky');
  const sticky = hasSticky ? stickyEv(level, 20000, seed, theme).ev : 0;
  const need = M.featureNeeded(size);

  /* A trigger only asks whether each feature wild count reached `need`, so the joint
     distribution is tracked exactly with counters saturated at `need`. That keeps the state
     space at (need+1)^4 regardless of board size, where sampling whole boards would be far
     too noisy at the trigger rates the upper levels reach. */
  const cells = size * size;
  const weight = { hunt: 0, mine: 0, sticky: 0, oracle: 0, other: 0 };
  pool.forEach(s => {
    const key = s.feature && weight[s.feature] !== undefined ? s.feature : 'other';
    weight[key] += 1 / pool.length;
  });

  let dist = new Map([['0,0,0,0', 1]]);
  for (let c = 0; c < cells; c++) {
    const next = new Map();
    const put = (key, p) => {
      if (p <= 0) return;
      next.set(key, (next.get(key) || 0) + p);
    };
    const feats = ['hunt', 'mine', 'sticky', 'oracle'];
    dist.forEach((p, key) => {
      for (const feature of feats) {
        if (weight[feature] <= 0) continue;
        const bumped = key.split(',').map(Number);
        const idx = feats.indexOf(feature);
        if (bumped[idx] < need) bumped[idx]++;
        put(bumped.join(','), p * weight[feature]);
      }
      put(key, p * weight.other);
    });
    dist = next;
  }

  let triggers = 0;
  let payoff = 0;
  dist.forEach((p, key) => {
    const [h, m, s, o] = key.split(',').map(Number);
    let kind = null;
    if (o >= need) kind = 'oracle';
    else if (h >= need) kind = 'hunt';
    else if (s >= need) kind = 'sticky';
    else if (m >= need) kind = 'mine';
    if (!kind) return;
    triggers += p;
    const value = kind === 'oracle'
      ? (hunt + mine + sticky) / M.FEATURE_GAMES.length
      : kind === 'hunt' ? hunt : kind === 'mine' ? mine : sticky;
    payoff += p * value;
  });

  return { rate: triggers, ev: payoff, need: need, sticky: sticky };
}

/* RTP = line return per bet + feature contribution, both in bet units.
   Feature payout does not depend on the payout scale, so it is measured once per level. */
function levelRtp(level, featureEv, theme) {
  const line = exactLine(level, theme);
  return { level: level, line: line, rtp: line.ev + featureEv };
}

/* No feature wilds exist before level 12, so skip the sampling entirely. */
function hasFeature(level, theme) {
  return M.wildsAt(level, theme).some(w => w.feature);
}

function featureEv(level, theme) {
  if (!hasFeature(level, theme)) return 0;
  return featureStats(level, undefined, theme).ev;
}

/* One bisection pass from a given seed divisor: bracket the crossing of the target RTP,
   then scan the bracket for whichever side of a rounding step lands closest.
   Payouts round to whole cents, so line EV is a step function of the divisor and the
   target often falls inside a step rather than on it. */
function fitOnce(level, theme, feat, seed) {
  const table = M.divisorTable(theme);

  let lo = 0.02;
  let hi = 400;
  let mid = seed;

  for (let pass = 0; pass < 24; pass++) {
    table[level - 1] = mid;
    const rtp = exactLine(level, theme).ev + feat;
    if (rtp > TARGET) lo = mid; else hi = mid;
    mid = Math.sqrt(lo * hi);
  }

  let winner = seed;
  let gap = Infinity;
  /* Rounding can leave the target inside a step whose window is far narrower than the
     bisection bracket, so the scan is widened well past the crossing. */
  const samples = 160;
  const from = lo * 0.75;
  const to = hi * 1.25;
  for (let i = 0; i <= samples; i++) {
    const d = from * Math.pow(to / from, i / samples);
    table[level - 1] = d;
    const delta = Math.abs(exactLine(level, theme).ev + feat - TARGET);
    if (delta < gap) { gap = delta; winner = d; }
  }

  table[level - 1] = winner;
  return { divisor: winner, gap: gap };
}

/* The sticky round is paid on the level's own pay scale, so its EV moves as the divisor
   does: RTP = lineEv(divisor) + featEv(divisor) is a fixed point, not a plain crossing.
   Each pass re-measures the feature EV, and because the step function can offer several
   near-ties the whole pass is repeated from a spread of seed divisors, keeping whichever
   converges closest. A single seed can settle on a local step well short of the target. */
function tune(level, theme) {
  const table = M.divisorTable(theme);
  const movesWithScale = M.wildsAt(level, theme).some(w => w.feature === 'sticky');
  const seeds = [table[level - 1], 1, 8, 20, 45].map(v => (v > 0 && v < 400 ? v : 1));

  let bestDiv = table[level - 1] || 1;
  let bestGap = Infinity;

  seeds.forEach(seed => {
    let feat = featureEv(level, theme);
    let current = seed;
    for (let round = 0; round < 3; round++) {
      const fit = fitOnce(level, theme, feat, current);
      current = fit.divisor;
      if (fit.gap < bestGap) { bestGap = fit.gap; bestDiv = fit.divisor; }
      if (fit.gap < 0.001) break;
      if (!movesWithScale) break;
      const next = featureEv(level, theme);
      if (Math.abs(next - feat) < 0.0005 && round > 0) break;
      feat = next;
    }
  });

  table[level - 1] = bestDiv;
  return bestDiv;
}

function report(lineSpins, theme) {
  const t = M.theme(theme);
  console.log('=== ' + t.name + ' (' + theme + ') ===');

  if (lineSpins > 0) {
    console.log('exact solver vs monte carlo:');
    for (const level of [1, 12, 24, 30]) {
      const exact = exactLine(level, theme);
      const mc = lineStats(level, lineSpins, 8080, theme);
      console.log(' level', String(level).padStart(2),
        'exact', (exact.ev * 100).toFixed(2) + '%',
        'mc', (mc.mean * 100).toFixed(2) + '% ±', (mc.stderr * 100).toFixed(2),
        'hit', (exact.hit * 100).toFixed(2) + '% vs', (mc.hit * 100).toFixed(2));
    }
  }

  console.log('\nlvl size lines wilds%  lineHit%  lineRTP  featRTP  totalRTP  bonus every  rawRoundEV');
  console.log('sticky round EV at level 21/24/28/30:',
    [21, 24, 28, 30].map(l => l + '=' + stickyEv(l, 20000, 909, theme).ev.toFixed(3)).join(' '),
    '(x total bet, respins per round',
    [21, 24, 28, 30].map(l => l + '=' + stickyEv(l, 20000, 909, theme).spins.toFixed(1)).join(' ') + ')');
  let worst = { gap: 0, level: 0 };
  for (let level = 1; level <= M.LEVEL_MAX; level++) {
    const size = M.gridSize(level);
    const feat = featureEv(level, theme);
    const stats = hasFeature(level, theme) ? featureStats(level, undefined, theme) : null;
    const r = levelRtp(level, feat, theme);
    if (Math.abs(r.rtp - TARGET) > Math.abs(worst.gap)) {
      worst = { gap: r.rtp - TARGET, level: level };
    }
    const rate = stats ? stats.rate : 0;
    console.log(
      String(level).padStart(3),
      String(size).padStart(4),
      String(M.lineCount(size)).padStart(5),
      (M.wildDensity(level, theme) * 100).toFixed(1).padStart(7),
      (r.line.hit * 100).toFixed(1).padStart(8),
      (r.line.ev * 100).toFixed(1).padStart(8),
      (feat * 100).toFixed(1).padStart(8),
      (r.rtp * 100).toFixed(1).padStart(8),
      (rate > 0 ? (1 / rate).toFixed(0) + ' spins' : 'never').padStart(12),
      (stats && stats.sticky > 0 ? stats.sticky.toFixed(2) + 'x' : '-').padStart(11)
    );
  }
  console.log('\nworst level gap:', (worst.gap * 100).toFixed(2) + 'pt at level', worst.level);

  console.log('\nboard validation (full grid, all lines active, 150000 spins):');
  for (const level of [1, 6, 12, 20, 26, 30]) {
    const size = M.gridSize(level);
    const pool = M.buildPool(level, theme);
    const lines = M.presetLines(size, M.lineCount(size));
    const rnd = mulberry(31337);
    const scale = M.payScale(level, size, theme);
    const spins = 150000;
    let win = 0;
    let hits = 0;
    for (let i = 0; i < spins; i++) {
      const cols = M.randomColumns(size, pool, rnd);
      const res = M.evaluate(cols, lines, level, 1, scale, theme);
      win += res.total;
      if (res.total > 0) hits++;
    }
    const exact = exactLine(level, theme);
    console.log(' level', String(level).padStart(2), 'size', size,
      'lines', lines.length,
      'boardRTP', ((win / (spins * lines.length)) * 100).toFixed(1) + '%',
      'expected', (exact.ev * 100).toFixed(1) + '%',
      'hit', ((hits / spins) * 100).toFixed(1) + '%');
  }

  const low = t.symbols[0], high = t.symbols[t.symbols.length - 1];
  console.log('\npaytable (bet 1, from the run length needed up to a full board):');
  for (const level of [1, 12, 20, 30]) {
    const size = M.gridSize(level);
    const scale = M.payScale(level, size, theme);
    const need = M.minRun(size);
    const fmt = s => {
      const vals = [];
      for (let c = need; c <= size; c++) vals.push(M.symbolPay(s, c, scale));
      return s.name.padEnd(7) + vals.join(' / ');
    };
    console.log(' level', String(level).padStart(2), 'size', size,
      'scale', scale.toFixed(4), 'needs', need, 'in a row');
    console.log('   low    ', fmt(low));
    console.log('   high   ', fmt(high));
  }
}

const mode = process.argv[2] || 'report';
const argTheme = M.themes().find(t => t.key === process.argv[3]);
const theme = argTheme ? argTheme.key : M.DEFAULT_THEME;
const lineSpins = Number((argTheme ? process.argv[4] : process.argv[3]) || 400000);

if (mode === 'tune') {
  const out = [];
  for (let level = 1; level <= M.LEVEL_MAX; level++) {
    out.push(Number(tune(level, theme).toFixed(4)));
  }
  console.log('/* ' + theme + ' */\n' + theme + ': [\n' + out.map(v => '      ' + v).join(',\n') + '\n    ],');
  report(lineSpins, theme);
} else if (mode === 'tune-all') {
  const tables = {};
  for (const t of M.themes()) {
    const out = [];
    for (let level = 1; level <= M.LEVEL_MAX; level++) {
      out.push(Number(tune(level, t.key).toFixed(4)));
    }
    tables[t.key] = out;
    console.error('tuned ' + t.key);
  }
  console.log('  var PAY_DIVISOR = {');
  const keys = Object.keys(tables);
  keys.forEach((k, i) => {
    const rows = [];
    for (let r = 0; r < M.LEVEL_MAX; r += 10) rows.push('      ' + tables[k].slice(r, r + 10).join(', '));
    console.log('    ' + k + ': [\n' + rows.join(',\n') + '\n    ]' + (i === keys.length - 1 ? '' : ','));
  });
  console.log('  };');
} else {
  console.log('mine EV (optimal play, x total bet): 3 bombs',
    mineEv(3).toFixed(3), '| 4 bombs', mineEv(4).toFixed(3));
  report(lineSpins, theme);
}
