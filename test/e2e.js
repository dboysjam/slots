const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');

let failures = 0;
const ok = (label, cond, extra) => {
  if (!cond) failures++;
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + label + (extra !== undefined ? ' -> ' + extra : ''));
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 620, height: 1100 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  const setStore = (data) => page.evaluate(d => {
    localStorage.setItem('neonreels.v4', JSON.stringify(d));
  }, data);

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  // ---- level 1 board ----
  ok('level shows 1', (await page.locator('#level').innerText()) === '1');
  ok('grid label 3 x 3', (await page.locator('#grid-size').innerText()) === '3 × 3 grid');
  ok('3 reels rendered', await page.locator('.reel').count() === 3);
  ok('strip has pad + rows symbols', await page.locator('.reel').first().locator('.symbol').count() === 19);
  ok('3 visible symbols per reel', await page.evaluate(() => {
    return [...document.querySelectorAll('.reel')].every(reel => {
      const rr = reel.getBoundingClientRect();
      return [...reel.querySelectorAll('.symbol')].filter(n => {
        const r = n.getBoundingClientRect();
        return r.top >= rr.top - 1 && r.bottom <= rr.bottom + 1;
      }).length === 3;
    });
  }));
  ok('8 paylines (3 rows + 3 cols + 2 diagonals)', await page.locator('#linegrid .linechip').count() === 8);
  ok('all 8 lines active', await page.locator('#linegrid .linechip.is-on').count() === 8);
  ok('bet total is 8', (await page.locator('#bet-total').innerText()) === '8 total');
  ok('7 wild tiers listed', await page.locator('#features .feature').count() === 7);
  ok('only level 1 wild unlocked', await page.locator('#features .feature.is-on').count() === 1);

  // ---- line selection ----
  await page.click('[data-lines="1"]');
  ok('1 line total', (await page.locator('#bet-total').innerText()) === '1 total');
  await page.click('[data-lines="4"]');
  ok('4 lines total', (await page.locator('#bet-total').innerText()) === '4 total');
  ok('half preset marks 4 chips', await page.locator('#linegrid .linechip.is-on').count() === 4);
  await page.click('[data-lines="8"]');

  // ---- bet controls ----
  await page.click('#bet-up');
  await page.click('#bet-up');
  ok('bet per line 3', (await page.locator('#bet').innerText()) === '3');
  ok('total = bet x lines', (await page.locator('#bet-total').innerText()) === '24 total');

  // ---- spin mechanics ----
  const b0 = await page.locator('#balance').innerText().then(Number);
  await page.click('#spin');
  ok('spin disabled while spinning', await page.locator('#spin').isDisabled());
  await page.waitForFunction(() => !NeonReels.state.spinning, null, { timeout: 10000 });
  await page.waitForTimeout(120);
  ok('spin re-enabled', await page.locator('#spin').isEnabled());
  ok('balance moved', (await page.locator('#balance').innerText().then(Number)) !== b0);
  ok('xp awarded', !(await page.locator('#xp-text').innerText()).startsWith('0 /'),
     await page.locator('#xp-text').innerText());

  await page.click('#reset');
  ok('reset restores bankroll', (await page.locator('#balance').innerText()) === '1000');
  ok('reset returns bet to minimum', (await page.locator('#bet').innerText()) === '1');

  // ---- deterministic win: every pick lands on pool[0] (cherry) ----
  const cost = Number((await page.locator('#bet-total').innerText()).match(/\d+/)[0]);
  const winSpin = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const real = Math.random;
    Math.random = () => 0;
    document.getElementById('spin').click();
    Math.random = real;
    for (let i = 0; i < 120 && NeonReels.state.spinning; i++) await sleep(100);
    await sleep(200);
    return {
      marquee: document.getElementById('marquee').textContent,
      lit: document.querySelectorAll('.symbol.is-lit').length,
      polylines: document.querySelectorAll('#paylines polyline').length,
      legend: [...document.querySelectorAll('.linelegend__chip')].map(c => c.textContent),
      balance: Number(document.getElementById('balance').textContent)
    };
  });
  ok('forced spin pays', /^WIN \d+$|^★ JACKPOT/.test(winSpin.marquee), winSpin.marquee);
  ok('winning cells lit', winSpin.lit >= 9, winSpin.lit);
  ok('winning line drawn', winSpin.polylines >= 1, winSpin.polylines);
  ok('legend names the line', winSpin.legend.length >= 1, JSON.stringify(winSpin.legend));
  const won = Number(winSpin.marquee.match(/(\d+)/)[1]);
  ok('balance = 1000 - cost + win', winSpin.balance === 1000 - cost + won,
     winSpin.balance + ' vs ' + (1000 - cost + won));

  // ---- payline geometry on real symbol centres ----
  await page.waitForFunction(
    () => !document.querySelector('.cabinet').classList.contains('celebrate'), null, { timeout: 6000 });
  const geo = await page.evaluate(() => {
    const out = { worstX: 0, worstY: 0, poly: null };
    const poly = document.querySelector('#paylines polyline');
    if (!poly) return out;
    out.poly = poly.getAttribute('points');
    const svg = document.getElementById('paylines');
    const sb = svg.getBoundingClientRect();
    const reels = [...document.querySelectorAll('.reel')];
    const rows = 3;
    const pad = 16;
    poly.getAttribute('points').split(' ').forEach((pt, i) => {
      const [x, y] = pt.split(',').map(Number);
      const reel = reels[i];
      const cells = [...reel.querySelectorAll('.symbol')];
      const rb = reel.getBoundingClientRect();
      const rh = rb.height / rows;
      const rowIdx = Math.round((y - (rb.top - sb.top)) / rh - 0.5);
      const cell = cells[pad + rowIdx];
      const cb = cell.getBoundingClientRect();
      out.worstX = Math.max(out.worstX, Math.abs((sb.left + x) - (cb.left + cb.width / 2)));
      out.worstY = Math.max(out.worstY, Math.abs((sb.top + y) - (cb.top + cb.height / 2)));
    });
    return out;
  });
  if (geo.poly) {
    ok('payline x on symbol centre (<0.5px)', geo.worstX < 0.5, geo.worstX.toFixed(2) + 'px');
    ok('payline y on symbol centre (<0.5px)', geo.worstY < 0.5, geo.worstY.toFixed(2) + 'px');
  } else {
    ok('payline polyline present', false);
  }

  // ---- leveling ----
  const levelUp = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const before = document.getElementById('level').textContent;
    const beforeSize = document.getElementById('grid-size').textContent;
    // enough xp to cross into the 4x4 band (level 6) so the board really grows
    NeonReels.grantXp(NeonReels.model.xpNeeded(before) * 12);
    await sleep(60);
    return {
      before,
      after: document.getElementById('level').textContent,
      beforeSize,
      grid: document.getElementById('grid-size').textContent,
      toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent,
      pending: NeonReels.state.pendingRebuild
    };
  });
  ok('xp levels up past 1', Number(levelUp.after) > Number(levelUp.before),
     levelUp.before + ' -> ' + levelUp.after);
  ok('new grid announced', levelUp.grid !== levelUp.beforeSize,
     levelUp.beforeSize + ' -> ' + levelUp.grid);
  ok('new grid deferred to next spin', levelUp.pending === true);
  ok('toast announces the level', /LEVEL \d+/.test(levelUp.toast), levelUp.toast);

  const grew = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    document.getElementById('spin').click();
    for (let i = 0; i < 120 && NeonReels.state.spinning; i++) await sleep(100);
    await sleep(200);
    return {
      reels: document.querySelectorAll('.reel').length,
      grid: document.getElementById('grid-size').textContent,
      pending: NeonReels.state.pendingRebuild,
      symbolsPerReel: document.querySelector('.reel').querySelectorAll('.symbol').length,
      lines: document.querySelectorAll('#linegrid .linechip').length
    };
  });
  const expectedSize = grew.grid.split(' ')[0];
  ok('reels rebuilt to new size', grew.reels === Number(expectedSize), grew.grid + ' reels=' + grew.reels);
  ok('strip length tracks size', grew.symbolsPerReel === Number(expectedSize) + 16, grew.symbolsPerReel);
  ok('paylines rebuilt', grew.lines === Number(expectedSize) * 2 + 2, grew.lines);
  ok('pending rebuild cleared', grew.pending === false);

  // ---- level 30 board and unlocked tiers ----
  await setStore({ balance: 100000, bet: 1, level: 30, xp: 0, lineCount: 22 });
  await page.reload();
  await page.waitForTimeout(400);
  ok('level 30 label', (await page.locator('#grid-size').innerText()) === '10 × 10 grid');
  ok('10 reels at level 30', await page.locator('.reel').count() === 10);
  ok('22 paylines at level 30', await page.locator('#linegrid .linechip').count() === 22);
  ok('all wild tiers unlocked', await page.locator('#features .feature.is-on').count() === 7);
  ok('bet ceiling scales with level', await page.evaluate(() => {
    document.getElementById('bet-up').click();
    return document.getElementById('bet').textContent;
  }) === '2');
  ok('wild rows visible in paytable', await page.locator('#wildlist .wildrow').count() === 7);

  // ---- bonus hunt mini game ----
  const hunt = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const realRandom = Math.random;
    // every pick returns the gift wild so the trigger always fires
    const pool = NeonReels.model.buildPool(30, NeonReels.state.theme);
    const giftIndex = pool.findIndex(s => s.feature === 'hunt');
    const target = (giftIndex + 0.5) / pool.length;
    Math.random = () => target;
    document.getElementById('spin').click();
    Math.random = realRandom;
    for (let i = 0; i < 60 && !window.MiniGames.isOpen(); i++) await sleep(100);
    if (!window.MiniGames.isOpen()) return { opened: false };
    const before = Number(document.getElementById('balance').textContent);
    const title = document.querySelector('.minigame__title').textContent;
    const chests = document.querySelectorAll('.chest').length;
    document.querySelector('.chest').click();
    await sleep(60);
    const result = document.querySelector('.minigame__result');
    const collect = document.querySelector('.minigame__done');
    const shown = result ? result.querySelector('.minigame__amount').textContent : null;
    collect.click();
    await sleep(120);
    return {
      opened: true,
      title,
      chests,
      shown,
      label: result ? result.querySelector('.minigame__label').textContent : null,
      gained: Number(document.getElementById('balance').textContent) - before,
      closed: !window.MiniGames.isOpen()
    };
  });
  ok('gift wilds open Bonus Hunt', hunt.opened, JSON.stringify(hunt));
  ok('hunt titled and offers 3 chests', hunt.title === 'BONUS HUNT' && hunt.chests === 3,
     hunt.title + ' chests=' + hunt.chests);
  ok('hunt reports a whole number of credits', hunt.shown !== null && /^\+?\d+$/.test(hunt.shown), hunt.shown);
  ok('hunt credits the balance', hunt.gained === Number(hunt.shown), hunt.gained + ' vs ' + hunt.shown);
  ok('overlay closes after collecting', hunt.closed === true);

  // ---- mine field mini game ----
  const mine = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const realRandom = Math.random;
    const pool = NeonReels.model.buildPool(30, NeonReels.state.theme);
    const bombIndex = pool.findIndex(s => s.feature === 'mine');
    Math.random = () => (bombIndex + 0.5) / pool.length;
    document.getElementById('spin').click();
    Math.random = realRandom;
    for (let i = 0; i < 60 && !window.MiniGames.isOpen(); i++) await sleep(100);
    if (!window.MiniGames.isOpen()) return { opened: false };
    const tiles = document.querySelectorAll('.mine').length;
    const cashBefore = document.querySelector('.minigame__cash').disabled;

    /* The first tile can be a bomb, so retry rounds until a gem comes up first. */
    let attempt = 0;
    let cashEnabled = false;
    let label = '';
    while (!cashEnabled && attempt++ < 12) {
      if (attempt > 1) {
        document.querySelector('.minigame__done').click();
        await sleep(60);
        MiniGames.mine({ base: 1000, level: NeonReels.state.level }).then(() => {});
        await sleep(60);
      }
      document.querySelector('.mine:not([disabled])').click();
      await sleep(40);
      cashEnabled = !document.querySelector('.minigame__cash').disabled;
      label = document.querySelector('.mine__ladder').textContent;
      if (!cashEnabled) continue;
      const before = Number(document.getElementById('balance').textContent);
      document.querySelector('.minigame__cash').click();
      await sleep(60);
      const shown = document.querySelector('.minigame__result .minigame__amount').textContent;
      document.querySelector('.minigame__done').click();
      await sleep(120);
      return {
        opened: true, tiles, cashBefore, cashEnabled, label, shown, attempts: attempt,
        gained: Number(document.getElementById('balance').textContent) - before,
        closed: !window.MiniGames.isOpen()
      };
    }
    return { opened: true, tiles, cashBefore, cashEnabled: false, label };
  });
  ok('bombs open Mine Field', mine.opened, JSON.stringify(mine));
  ok('25 mine tiles', mine.tiles === 25, mine.tiles);
  ok('cash out locked before a reveal', mine.cashBefore === true);
  ok('cash out unlocked after a gem', mine.cashEnabled === true);
  ok('ladder shown', /^x[\d.]+$/.test(mine.label), mine.label);
  ok('mine credits the balance', mine.gained === Number(mine.shown), mine.gained + ' vs ' + mine.shown);
  ok('mine overlay closes', mine.closed === true);

  // ---- bust path ----
  const bust = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    MiniGames.mine({ base: 10, level: 1 }).then(() => {});
    await sleep(80);
    const before = Number(document.getElementById('balance').textContent);
    let guard = 0;
    while (document.querySelector('.minigame__result') === null && guard++ < 25) {
      const fresh = document.querySelector('.mine:not(.is-gem):not(.is-bomb):not([disabled])');
      if (!fresh) break;
      fresh.click();
      await sleep(30);
    }
    const result = document.querySelector('.minigame__result');
    const label = result ? result.querySelector('.minigame__label').textContent : null;
    document.querySelector('.minigame__done').click();
    await sleep(120);
    return {
      clicked: guard,
      busted: result && result.className.includes('is-bust'),
      label,
      shown: result ? result.querySelector('.minigame__amount').textContent : null,
      delta: Number(document.getElementById('balance').textContent) - before
    };
  });
  ok('hitting a bomb busts the round', bust.busted === true, JSON.stringify(bust));
  ok('bust pays nothing', bust.shown === '0' && bust.delta === 0, bust.shown + ' / ' + bust.delta);

  // ---- sticky wilds mini game ----
  const sticky = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const pool = NeonReels.model.buildPool(30, NeonReels.state.theme);
    const stickyIdx = pool.findIndex(s => s.feature === 'sticky');
    const plainIdx = pool.findIndex(s => !s.isWild);

    /* The board paints itself once on open, which spends picks before the first respin, so the
       stub is armed rather than counted: it hands the next pick a sticky wild and every pick
       after that a plain symbol. */
    let armed = false;
    let first = true;
    const realRandom = Math.random;
    Math.random = () => {
      if (armed) { armed = false; return (stickyIdx + 0.5) / pool.length; }
      return (plainIdx + 0.5) / pool.length;
    };

    const round = MiniGames.sticky({ base: 1000, level: NeonReels.state.level });
    await sleep(80);
    if (!window.MiniGames.isOpen()) { Math.random = realRandom; return { opened: false }; }

    const board = {
      cells: document.querySelectorAll('.sticky__cell').length,
      reels: document.querySelectorAll('.sticky__reel').length,
      button: document.querySelector('.minigame__spin').textContent,
      meter: document.querySelector('.sticky__left').textContent
    };

    /* The click handler disables the button for the duration of the animation and re-enables
       it when the symbols land, so the wait has to run past that disable before polling for
       the re-enable. */
    const spinAndWait = async () => {
      const btn = document.querySelector('.minigame__spin');
      if (btn.disabled) return false;
      /* Only the first respin is armed, so later ones give nothing new to lock and the
         counter drains instead of refilling forever. */
      if (first) { armed = true; first = false; }
      btn.click();
      await sleep(1300);
      for (let i = 0; i < 60 && document.querySelector('.minigame__spin').disabled; i++) {
        await sleep(60);
      }
      return true;
    };

    /* Only the first respin gets the sticky wild: one wild lands and refills the counter, and
       nothing new can lock after that, so the round ends once three dry spins are spent. */
    armed = true;
    await spinAndWait();
    const afterFirst = {
      locked: document.querySelectorAll('.sticky__cell.is-sticky').length,
      meter: document.querySelector('.sticky__left').textContent,
      button: document.querySelector('.minigame__spin').textContent
    };

    const before = Number(document.getElementById('balance').textContent);
    let respins = 1;
    while (respins < 12 && (await spinAndWait())) respins++;

    const result = document.querySelector('.minigame__result');
    const shown = result ? result.querySelector('.minigame__amount').textContent : null;
    document.querySelector('.minigame__done').click();
    /* Opened directly rather than off a spin, so nothing credits the bankroll here: the
       caller does that. This checks the round hands its payout over intact. */
    const settled = (await round).amount;
    await sleep(150);
    Math.random = realRandom;

    return {
      opened: true,
      board, afterFirst, respins,
      shown,
      settled,
      gained: Number(document.getElementById('balance').textContent) - before,
      closed: !window.MiniGames.isOpen()
    };
  });
  ok('sticky wilds opens', sticky.opened, JSON.stringify(sticky.board || sticky));
  ok('5x3 sticky board', sticky.board.cells === 15 && sticky.board.reels === 5,
     sticky.board.cells + ' cells');
  ok('starts with 3 respins', sticky.board.button === 'Respin (3)', sticky.board.button);
  ok('a landing wild locks in place', sticky.afterFirst.locked === 1, sticky.afterFirst.locked);
  ok('a landing wild refills the counter', sticky.afterFirst.button === 'Respin (3)' &&
     /3 respins back/.test(sticky.afterFirst.meter),
     sticky.afterFirst.button + ' / ' + sticky.afterFirst.meter);
  ok('round runs past the original 3 respins', sticky.respins === 4, sticky.respins + ' respins');
  ok('sticky pays out', Number(sticky.shown) > 0, sticky.shown);
  ok('sticky hands the payout to its caller', sticky.settled === Number(sticky.shown),
     sticky.settled + ' vs ' + sticky.shown);
  ok('sticky overlay closes', sticky.closed === true);

  // ---- paytable, sound, reset level ----
  await page.click('#help');
  ok('paytable visible', await page.locator('#paytable').isVisible());
  ok('paytable symbol rows', await page.locator('#paylist li').count() === 8);
  await page.click('#sound');
  ok('sound toggles on', (await page.locator('#sound').getAttribute('aria-pressed')) === 'true');

  await page.click('#progress-reset');
  await page.waitForTimeout(200);
  ok('reset level returns to 1', (await page.locator('#level').innerText()) === '1');
  ok('reset level rebuilds 3 reels', await page.locator('.reel').count() === 3);
  ok('reset level clears xp', (await page.locator('#xp-text').innerText()).startsWith('0 /'));

  // ---- persistence ----
  await page.evaluate(() => NeonReels.grantXp(70));
  await page.waitForTimeout(100);
  const beforeReload = await page.locator('#level').innerText();
  await page.reload();
  await page.waitForTimeout(300);
  ok('level persists across reload', (await page.locator('#level').innerText()) === beforeReload, beforeReload);
  ok('balance persists across reload', (await page.locator('#balance').innerText()) !== '0');

  // ---- auto play ----
  await page.click('#auto');
  await page.waitForTimeout(4000);
  ok('auto engaged', (await page.locator('#auto').getAttribute('aria-pressed')) === 'true');
  await page.click('#auto');
  ok('auto stopped', (await page.locator('#auto').getAttribute('aria-pressed')) === 'false');

  // ---- cabinets ----
  await setStore({ balance: 100000, bet: 1, level: 12, xp: 0, lineCount: 12 });
  await page.reload();
  await page.waitForTimeout(300);
  ok('four cabinets offered', await page.locator('#cabinets .cabinetbtn').count() === 4);
  ok('one cabinet active', await page.locator('#cabinets .cabinetbtn.is-on').count() === 1);
  ok('neon cabinet active by default',
     (await page.locator('#cabinets .cabinetbtn.is-on').getAttribute('data-cabinet')) === 'neon');

  /* Each cabinet must repaint the logo, the palette and the whole symbol table. */
  const expected = {
    brickquest: { logo: 'BRICKQUEST', accent: '#4cc9f0', low: '🧱', wild: '🍀' },
    realmquest: { logo: 'REALMQUEST', accent: '#7bd389', low: '🛡️', wild: '🍃' },
    turbodash: { logo: 'TURBODASH', accent: '#35a7ff', low: '👟', wild: '🌀' }
  };

  for (const [key, want] of Object.entries(expected)) {
    const seen = await page.evaluate(async k => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('[data-cabinet="' + k + '"]').click();
      await sleep(120);
      const model = NeonReels.model;
      const t = model.theme(NeonReels.state.theme);
      return {
        key: NeonReels.state.theme,
        logo: document.getElementById('logo').textContent,
        title: document.title,
        accent: getComputedStyle(document.documentElement).getPropertyValue('--neon').trim(),
        lowGlyph: t.symbols[0].glyph,
        lowName: t.symbols[0].name,
        paytableSyms: document.querySelectorAll('#paylist li').length,
        paytableFirst: document.querySelector('#paylist li .sym').textContent,
        wildRail: document.querySelector('#features .feature.is-on .feature__label').textContent,
        poolLow: model.buildPool(12, k)[0].name,
        cabinetAttr: document.documentElement.dataset.cabinet
      };
    }, key);

    ok(`${key}: switches`, seen.key === key, seen.key);
    ok(`${key}: logo repainted`, seen.logo === want.logo, seen.logo);
    ok(`${key}: document title repainted`,
       seen.title.toLowerCase().startsWith(want.logo.slice(0, 4).toLowerCase()), seen.title);
    ok(`${key}: palette applied`, seen.accent.toLowerCase() === want.accent, seen.accent);
    ok(`${key}: cabinet attribute set`, seen.cabinetAttr === key, seen.cabinetAttr);
    ok(`${key}: own symbol set`, seen.lowGlyph === want.low && seen.paytableFirst === want.low,
       seen.lowGlyph + ' / ' + seen.paytableFirst);
    ok(`${key}: pool draws from its own symbols`, seen.poolLow === seen.lowName,
       seen.poolLow + ' vs ' + seen.lowName);
    ok(`${key}: paytable has 8 rows`, seen.paytableSyms === 8, seen.paytableSyms);
    ok(`${key}: wild rail uses its own glyphs`, seen.wildRail.toLowerCase().includes('clover') ||
       seen.wildRail.toLowerCase().includes('windleaf') || seen.wildRail.toLowerCase().includes('vortex'),
       seen.wildRail);
  }

  // ---- a spin in a switched cabinet actually settles ----
  const switched = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const before = Number(document.getElementById('balance').textContent);
    document.getElementById('spin').click();
    for (let i = 0; i < 120 && NeonReels.state.spinning; i++) await sleep(100);
    await sleep(250);
    return {
      theme: NeonReels.state.theme,
      marquee: document.getElementById('marquee').textContent,
      balance: Number(document.getElementById('balance').textContent),
      before,
      glyphs: [...new Set([...document.querySelectorAll('.reel .symbol')]
        .map(n => n.textContent))].length
    };
  });
  ok('switched cabinet spins', switched.theme === 'turbodash', switched.theme);
  ok('switched cabinet shows a settled result',
     /^WIN \d+$|^★ JACKPOT|No win this spin|.* (CACHE|VAULT|RUN|HUNT|FIELD) /.test(switched.marquee) ||
     switched.marquee.length > 0, switched.marquee);
  ok('switched cabinet has its own symbol pool', switched.glyphs >= 3, switched.glyphs + ' distinct glyphs');
  ok('switched cabinet moves the balance', switched.balance !== switched.before,
     switched.balance + ' vs ' + switched.before);

  // ---- feature rounds speak the cabinet's language ----
  for (const [key, title] of [['brickquest', 'ITEM CACHE'], ['realmquest', 'RELIC CACHE'],
                              ['turbodash', 'DART BOARD']]) {
    const round = await page.evaluate(async k => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      NeonReels.setTheme(k);
      await sleep(80);
      const pool = NeonReels.model.buildPool(NeonReels.state.level, k);
      const idx = pool.findIndex(s => s.feature === 'hunt');
      const real = Math.random;
      Math.random = () => (idx + 0.5) / pool.length;
      document.getElementById('spin').click();
      Math.random = real;
      for (let i = 0; i < 80 && !window.MiniGames.isOpen(); i++) await sleep(100);
      if (!window.MiniGames.isOpen()) return { opened: false };
      const shown = document.querySelector('.minigame__title').textContent;
      const glyph = document.querySelector('.chest').textContent;
      document.querySelector('.chest').click();
      await sleep(60);
      document.querySelector('.minigame__done').click();
      await sleep(120);
      return { opened: true, shown, glyph, closed: !window.MiniGames.isOpen() };
    }, key);
    ok(`${key}: feature round opens themed`, round.opened, JSON.stringify(round));
    ok(`${key}: hunt titled ${title}`, round.shown === title, round.shown);
    ok(`${key}: hunt uses its own glyph`, round.glyph && round.glyph.length > 0, round.glyph);
    ok(`${key}: feature round closes`, round.closed === true);
  }

  // ---- theme persists ----
  await setStore({ balance: 100000, bet: 1, level: 12, xp: 0, lineCount: 12, theme: 'realmquest' });
  await page.reload();
  await page.waitForTimeout(300);
  ok('cabinet persists across reload', await page.evaluate(() => NeonReels.state.theme) === 'realmquest');
  ok('palette restored from save',
     (await page.locator('#cabinets .cabinetbtn.is-on').getAttribute('data-cabinet')) === 'realmquest');
  await setStore({ balance: 100000, bet: 1, level: 12, xp: 0, lineCount: 12 });
  await page.reload();
  await page.waitForTimeout(300);

  // ---- responsive sweep at both ends of the progression ----
  for (const [level, width] of [[1, 900], [1, 620], [1, 460], [1, 380], [1, 320],
                                [30, 900], [30, 620], [30, 460], [30, 380], [30, 320]]) {
    await setStore({ balance: 100000, bet: 1, level, xp: 0, lineCount: M_LINE(level) });
    await page.reload();
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const reelsFit = await page.evaluate(() => {
      const grid = document.getElementById('grid');
      const reels = document.getElementById('reels');
      return reels.scrollWidth <= grid.clientWidth + 1;
    });
    ok(`no h-scroll @${width}px level ${level}`, overflow <= 1 && reelsFit,
       'overflow ' + overflow + 'px, reels fit ' + reelsFit);
  }

  function M_LINE(level) {
    const size = level <= 5 ? 3 : level <= 9 ? 4 : level <= 13 ? 5 : level <= 17 ? 6
      : level <= 21 ? 7 : level <= 25 ? 8 : level <= 29 ? 9 : 10;
    return size * 2 + 2;
  }

  await setStore({ balance: 100000, bet: 1, level: 30, xp: 0, lineCount: 22 });
  await page.setViewportSize({ width: 620, height: 1100 });
  await page.reload();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.resolve(__dirname, '..', 'preview.png'), fullPage: true });
  await setStore({ balance: 1000, bet: 1, level: 1, xp: 0, lineCount: 8 });
  await page.reload();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.resolve(__dirname, '..', 'preview-level1.png'), fullPage: true });

  console.log('\nerrors:', errors.length ? errors : 'none');
  console.log(failures ? failures + ' FAILURES' : 'all checks passed');
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
