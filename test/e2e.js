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
  const bossIdsByTheme = {
    neon: ['ember-wyrm', 'thorn-queen', 'stone-colossus', 'storm-herald', 'void-keeper', 'crown-dragon'],
    brickquest: ['brickquest-pixel-ogre', 'brickquest-iron-golem', 'brickquest-glitch-king',
      'brickquest-dungeon-mimic', 'brickquest-lava-hydra', 'brickquest-8bit-overlord'],
    realmquest: ['realmquest-ashen-lich', 'realmquest-briar-witch', 'realmquest-moonfang',
      'realmquest-crystal-titan', 'realmquest-dread-knight', 'realmquest-world-serpent'],
    turbodash: ['turbodash-track-phantom', 'turbodash-turbo-tyrant', 'turbodash-voltage-viper',
      'turbodash-gear-crusher', 'turbodash-nitro-dragon', 'turbodash-grand-prix-reaper'],
    deepcurrent: ['deepcurrent-reef-warden', 'deepcurrent-coral-queen', 'deepcurrent-abyss-shark',
      'deepcurrent-trench-kraken', 'deepcurrent-tidal-emperor', 'deepcurrent-leviathan'],
    candycascade: ['candycascade-gumdrop-golem', 'candycascade-sour-serpent', 'candycascade-taffy-titan',
      'candycascade-licorice-witch', 'candycascade-fudge-behemoth', 'candycascade-sugar-dragon'],
    wildwood: ['wildwood-vine-stalker', 'wildwood-thornback-boar', 'wildwood-canopy-sentinel',
      'wildwood-spore-matriarch', 'wildwood-elder-treant', 'wildwood-jungle-queen'],
    corsaircove: ['corsaircove-barnacle-buccaneer', 'corsaircove-ghost-captain', 'corsaircove-kraken-corsair',
      'corsaircove-cannonback-brute', 'corsaircove-blacktide-queen', 'corsaircove-dread-admiral'],
    sunscarab: ['sunscarab-dune-sphinx', 'sunscarab-scarab-king', 'sunscarab-sand-wraith',
      'sunscarab-obelisk-guardian', 'sunscarab-sun-pharaoh', 'sunscarab-tomb-devourer'],
    moonlitmidway: ['moonlitmidway-jinx-jester', 'moonlitmidway-phantom-ringmaster',
      'moonlitmidway-carousel-wraith', 'moonlitmidway-mirror-beast', 'moonlitmidway-ticket-eater',
      'moonlitmidway-midnight-master'],
    clockworkcoast: ['clockworkcoast-brass-basilisk', 'clockworkcoast-soot-golem',
      'clockworkcoast-boiler-baron', 'clockworkcoast-gear-griffin', 'clockworkcoast-iron-automaton',
      'clockworkcoast-clockwork-dragon'],
    frostfall: ['frostfall-frost-wolf', 'frostfall-glacier-troll', 'frostfall-snow-witch',
      'frostfall-ice-colossus', 'frostfall-blizzard-king', 'frostfall-polar-wyrm'],
    skybound: ['skybound-cloud-raider', 'skybound-thunder-roc', 'skybound-sky-serpent',
      'skybound-storm-corsair', 'skybound-airship-leviathan', 'skybound-gale-emperor'],
    starvoyage: ['starvoyage-lunar-sentinel', 'starvoyage-comet-kraken', 'starvoyage-nebula-queen',
      'starvoyage-void-oracle', 'starvoyage-supernova-titan', 'starvoyage-cosmic-dragon']
  };
  const progressionStore = (level, theme = 'neon') => {
    const defeatedBosses = bossIdsByTheme[theme].filter((_, index) => (index + 1) * 5 < level);
    return {
      balance: 100000,
      bet: 1,
      level,
      xp: 0,
      lineCount: M_LINE(level),
      theme,
      cabinetProgress: {
        [theme]: { level, xp: 0, defeatedBosses, activeBoss: null }
      }
    };
  };
  const readBalance = () => page.locator('#balance').innerText()
    .then(text => Math.round(Number(text.replace(/[$,]/g, '')) * 100));
  const parseMoney = text => Math.round(Number(text.replace(/[^0-9.-]/g, '')) * 100);
  const finishHunt = () => page.evaluate(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const tiles = [...document.querySelectorAll('.hunt__tile')];
    const meter = document.querySelector('.hunt__meter');
    const initialChoices = meter && meter.textContent.startsWith('Choices 0 / 10');
    if (!tiles.length || !meter) return { completed: false, initialChoices: false };
    const usedChoices = () => Number(meter.textContent.match(/^Choices (\d+)/)[1]);
    const tried = new Set();
    let firstMatchChoiceUsage = null;
    let firstMismatchChoices = null;
    let pairsTried = 0;

    while (!document.querySelector('.minigame__result') && pairsTried < 100) {
      const available = tiles.filter(tile => !tile.disabled);
      let pair = null;
      for (let left = 0; left < available.length && !pair; left++) {
        for (let right = left + 1; right < available.length; right++) {
          const ids = [Number(available[left].dataset.tile), Number(available[right].dataset.tile)]
            .sort((a, b) => a - b);
          const key = ids.join(':');
          if (!tried.has(key)) {
            tried.add(key);
            pair = [available[left], available[right]];
            break;
          }
        }
      }
      if (!pair) break;

      const before = usedChoices();
      pair[0].click();
      pair[1].click();
      pairsTried++;
      if (pair[0].classList.contains('is-match')) {
        if (firstMatchChoiceUsage === null) {
          firstMatchChoiceUsage = { before, after: usedChoices() };
        }
      } else {
        if (firstMismatchChoices === null) firstMismatchChoices = usedChoices();
        await wait(700);
      }
    }

    const result = document.querySelector('.minigame__result');
    const completed = Boolean(result);
    const data = {
      initialChoices,
      firstMatchChoiceUsage,
      firstMismatchChoices,
      finalChoices: meter.textContent,
      matches: document.querySelectorAll('.hunt__tile.is-match').length / 2,
      shown: result ? result.querySelector('.minigame__amount').textContent : null,
      label: result ? result.querySelector('.minigame__label').textContent : null,
      completed
    };
    if (completed) {
      document.querySelector('.minigame__done').click();
      await wait(120);
    }
    data.closed = !window.MiniGames.isOpen();
    return data;
  });

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  // ---- level 1 board ----
  ok('level shows 1', (await page.locator('#level').innerText()) === '1');
  ok('grid label 3 x 3', (await page.locator('#grid-size').textContent()) === '3 × 3 grid');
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
  ok('minimum bet is one cent', (await page.locator('#bet').innerText()) === '$0.01');
  ok('bet total is eight cents', (await page.locator('#bet-total').innerText()) === '$0.08 total');
  ok('8 wild tiers listed', await page.locator('#features .feature').count() === 8);
  ok('column banner is available from level 1',
    await page.locator('#features .feature').filter({ hasText: 'Column Banner' })
      .evaluate(el => el.classList.contains('is-on')));
  ok('balance is formatted as dollars',
     (await page.locator('#balance').innerText()) === '$10.00');
  for (let click = 0; click < 9; click++) await page.click('#balance-amount');
  ok('balance clicks do not award credit before the tenth click', await readBalance() === 1000);
  await page.keyboard.type('debugfund');
  ok('typing the former secret phrase does not award credit', await readBalance() === 1000);
  await page.click('#balance-amount');
  ok('ten balance clicks award $100', await readBalance() === 11000);
  for (let click = 0; click < 10; click++) await page.click('#balance-amount');
  ok('another ten balance clicks award another $100', await readBalance() === 21000);
  await page.reload();
  await page.waitForTimeout(100);
  ok('test credit persists across reload', await readBalance() === 21000);
  await page.click('#reset');
  ok('test credit can be reset to the normal bankroll', await readBalance() === 1000);
  ok('Neon first boss uses supplied artwork',
     await page.locator('#boss-image').evaluate(img => !img.hidden && img.complete && img.naturalWidth === 675) &&
     (await page.locator('#boss-image').getAttribute('src')).endsWith('ember-wyrm.jpeg'));
  await setStore({ balance: 1000, bet: 1, level: 1, xp: 0, lineCount: 8 });
  await page.reload();
  await page.waitForTimeout(100);
  ok('saved 1000-unit balance and 1-unit bet load as dollars and cents',
     await page.locator('#balance').innerText() === '$10.00' &&
     await page.locator('#bet').innerText() === '$0.01');
  await page.setViewportSize({ width: 620, height: 650 });
  await page.locator('#spin').scrollIntoViewIfNeeded();
  ok('balance and level stay visible when scrolled to spin', await page.evaluate(() => {
    const header = document.querySelector('.machine__head').getBoundingClientRect();
    const balance = document.getElementById('balance').getBoundingClientRect();
    const level = document.getElementById('level').getBoundingClientRect();
    const controlsStatus = document.querySelector('.controls__status').getBoundingClientRect();
    const controlsBalance = document.getElementById('controls-balance-amount').parentElement.innerText;
    const controlsLevel = document.getElementById('controls-level').innerText;
    const spin = document.getElementById('spin').getBoundingClientRect();
    return header.top >= 0 && header.top <= 2 &&
      balance.top >= 0 && balance.bottom <= innerHeight &&
      level.top >= 0 && level.bottom <= innerHeight &&
      controlsStatus.bottom <= spin.top && controlsStatus.top >= 0 &&
      controlsBalance === '$10.00' && controlsLevel === '1' &&
      spin.top >= 0 && spin.bottom <= innerHeight;
  }));
  await page.setViewportSize({ width: 620, height: 1100 });
  await page.evaluate(() => scrollTo(0, 0));
  ok('journey starts with first quest', (await page.locator('#questbook-title').textContent()) === 'Learn the Reels');
  ok('side quest is locked before level 3', await page.locator('#memory-game').isDisabled());

  // ---- quest side game and boss encounter ----
  await page.evaluate(() => NeonReels.grantXp(150));
  ok('Rune Recall unlocks at level 3', await page.locator('#memory-game').isEnabled());
  ok('spin HUD level updates on level-up',
     await page.locator('#controls-level').innerText() === await page.locator('#level').innerText());
  await page.click('#game-menu > summary');
  const memoryStart = await readBalance();
  await page.evaluate(() => {
    const real = Math.random;
    Math.random = () => 0.999;
    document.getElementById('memory-game').click();
    Math.random = real;
  });
  ok('Rune Recall opens', await page.locator('.memory__tile').count() === 6);
  ok('mini-game keeps balance and level visible',
     await page.locator('#overlay-balance').isVisible() &&
     await page.locator('#overlay-balance').innerText() === '$9.92' &&
     await page.locator('#overlay-level').innerText() === '3');
  for (const index of [0, 1, 2, 3, 4, 5]) await page.locator('.memory__tile').nth(index).click();
  await page.waitForSelector('.minigame__result');
  const memoryReward = parseMoney(await page.locator('.minigame__amount').innerText());
  await page.click('.minigame__done');
  await page.waitForFunction(() => !MiniGames.isOpen());
  ok('Rune Recall resolves a reward', memoryReward > 0, memoryReward);
  ok('side quest charges one total bet and credits reward',
     await readBalance() === memoryStart - 8 + memoryReward);
  ok('side quest achievement unlocks',
     await page.locator('#achievement-count').innerText().then(v => v.startsWith('1 /')));
  await page.click('#game-menu > summary');

  await setStore(progressionStore(8));
  await page.reload();
  await page.waitForTimeout(200);
  await page.click('#game-menu > summary');
  const dashStart = await readBalance();
  await page.evaluate(() => {
    const real = Math.random;
    Math.random = () => 0.999;
    document.getElementById('dash-game').click();
    Math.random = real;
  });
  await page.locator('.dash__tile').nth(0).click();
  await page.waitForTimeout(500);
  ok('Ember Run offers a cash-out after a safe trail', await page.locator('.minigame__cash').isEnabled());
  await page.click('.minigame__cash');
  await page.waitForSelector('.minigame__result');
  const dashReward = parseMoney(await page.locator('.minigame__amount').innerText());
  await page.click('.minigame__done');
  await page.waitForFunction(() => !MiniGames.isOpen());
  ok('Ember Run safely pays out', dashReward > 0 &&
     await readBalance() === dashStart - 10 + dashReward, dashReward);
  await page.click('#game-menu > summary');

  await setStore({ balance: 100000, bet: 1, level: 4, xp: 149, lineCount: 8 });
  await page.reload();
  await page.waitForTimeout(250);
  ok('boss gate stays locked just below level 5', await page.locator('#boss-action').isDisabled());
  await page.click('#spin');
  await page.waitForFunction(() => !NeonReels.state.spinning, null, { timeout: 10000 });
  ok('boss unlocks immediately on reaching level 5',
     Number(await page.locator('#level').innerText()) >= 5 && await page.locator('#boss-action').isEnabled());
  ok('level-up asks whether to fight the boss',
     await page.locator('#boss-prompt').isVisible() &&
     await page.locator('#boss-prompt-title').innerText() === 'The Ember Wyrm');
  ok('boss gate unlocks at level 5', await page.locator('#boss-action').isEnabled());
  await page.evaluate(() => NeonReels.grantXp(500));
  ok('leveling pauses at an undefeated boss gate',
     await page.locator('#level').innerText() === '5' &&
     await page.locator('#xp-text').textContent() === '0 / 180 XP');
  await page.click('#boss-prompt-later');
  ok('later closes the boss prompt without starting a fight',
     !(await page.locator('#boss-prompt').isVisible()) &&
     await page.locator('#boss-status').textContent() === 'BOSS GATE · LV 5');
  await page.click('#game-menu > summary');
  await page.click('#boss-action');
  await page.click('#game-menu > summary');
  ok('boss encounter starts', (await page.locator('#boss-status').textContent()) === 'BOSS ENCOUNTER');
  ok('boss artwork appears behind translucent reels', await page.locator('#boss-backdrop').isVisible() &&
     await page.locator('.cabinet').evaluate(el => el.classList.contains('is-boss-fight')) &&
     await page.locator('#boss-backdrop-glyph').textContent() === await page.locator('#boss-glyph').textContent());
  ok('Ember Wyrm artwork fills the boss fight backdrop',
     await page.locator('#boss-backdrop-image').isVisible() &&
     (await page.locator('#boss-backdrop-image').getAttribute('src')).endsWith('ember-wyrm.jpeg') &&
     await page.locator('#boss-backdrop-image').evaluate(img => img.complete && img.naturalWidth === 675));
  ok('boss HP bar is visible below the reels and above the controls',
     await page.locator('#bossbar').isVisible() &&
     await page.locator('#bossbar').evaluate(el => {
       const bar = el.getBoundingClientRect();
       const reels = document.getElementById('grid').getBoundingClientRect();
       const controls = document.querySelector('.controls').getBoundingClientRect();
       return el.parentElement === document.querySelector('.controls') &&
         bar.top > reels.top + reels.height * 0.65 &&
         bar.bottom <= controls.top &&
         controls.top - bar.bottom <= 12;
     }));
  await page.evaluate(() => {
    const real = Math.random;
    Math.random = () => 0;
    document.getElementById('spin').click();
    Math.random = real;
  });
  await page.waitForFunction(() => !NeonReels.state.spinning, null, { timeout: 10000 });
  ok('winning spin damages boss', (await page.locator('#boss-hp').innerText()) === '65 / 100 HP');
  ok('Ember Wyrm shows stage 3 art at 65 HP',
     (await page.locator('#boss-image').getAttribute('src')).endsWith('ember-wyrm-damaged3.webp') &&
     await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 675));
  ok('boss portrait shows damage as HP falls',
     await page.locator('#boss-mark').getAttribute('data-damage') === '2' &&
     await page.locator('.boss-card__wounds i').evaluateAll(nodes =>
       nodes.filter(node => getComputedStyle(node).display !== 'none').length === 2));
  await page.reload();
  await page.waitForTimeout(200);
  ok('boss encounter persists across reload',
     await page.evaluate(() => NeonReels.state.cabinetProgress.neon.activeBoss.hp) === 65);
  for (let hit = 0; hit < 2; hit++) {
    await page.evaluate(() => {
      const real = Math.random;
      Math.random = () => 0;
      document.getElementById('spin').click();
      Math.random = real;
    });
    await page.waitForFunction(() => !NeonReels.state.spinning, null, { timeout: 10000 });
    if (hit === 0) {
      ok('Ember Wyrm shows stage 5 art at 30 HP',
         (await page.locator('#boss-image').getAttribute('src')).endsWith('ember-wyrm-damaged5.webp') &&
         await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 675));
    }
  }
  ok('boss defeat resumes leveling', await page.evaluate(() =>
    NeonReels.state.cabinetProgress.neon.defeatedBosses.includes('ember-wyrm') &&
    (NeonReels.state.level > 5 || NeonReels.state.xp > 0)) &&
     !(await page.locator('.cabinet').evaluate(el => el.classList.contains('is-boss-fight'))));

  const emberDamageStages = {
    balance: 100000,
    bet: 1,
    level: 5,
    xp: 0,
    lineCount: 8,
    cabinetProgress: {
      neon: { level: 5, xp: 0, defeatedBosses: [], activeBoss: null }
    }
  };
  for (const [hp, stage] of [[92, 1], [78, 2], [64, 3], [50, 4], [36, 5], [22, 6], [8, 7]]) {
    await setStore({
      ...emberDamageStages,
      cabinetProgress: {
        neon: {
          ...emberDamageStages.cabinetProgress.neon,
          activeBoss: { id: 'ember-wyrm', hp }
        }
      }
    });
    await page.reload();
    await page.waitForTimeout(200);
    ok(`Ember Wyrm damage stage ${stage} loads`,
       (await page.locator('#boss-image').getAttribute('src')).endsWith(`ember-wyrm-damaged${stage}.webp`) &&
       await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 675));
  }

  const thornQueenSave = {
    balance: 100000,
    bet: 1,
    level: 10,
    xp: 0,
    lineCount: 8,
    cabinetProgress: {
      neon: { level: 10, xp: 0, defeatedBosses: ['ember-wyrm'], activeBoss: null }
    }
  };
  await setStore(thornQueenSave);
  await page.reload();
  await page.waitForTimeout(200);
  ok('Thorn Queen uses its supplied base art',
     await page.locator('#boss-name').textContent() === 'The Thorn Queen' &&
     (await page.locator('#boss-image').getAttribute('src')).endsWith('thorn-queen.jpeg') &&
     await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 414));

  await setStore({
    ...thornQueenSave,
    cabinetProgress: {
      neon: { level: 10, xp: 0, defeatedBosses: ['ember-wyrm'], activeBoss: { id: 'thorn-queen', hp: 65 } }
    }
  });
  await page.reload();
  await page.waitForTimeout(200);
  ok('Thorn Queen first damage stage loads',
     (await page.locator('#boss-image').getAttribute('src')).endsWith('thorn-queen-damaged1.webp') &&
     await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 414));

  await setStore({
    ...thornQueenSave,
    cabinetProgress: {
      neon: { level: 10, xp: 0, defeatedBosses: ['ember-wyrm'], activeBoss: { id: 'thorn-queen', hp: 30 } }
    }
  });
  await page.reload();
  await page.waitForTimeout(200);
  ok('Thorn Queen second damage stage loads',
     (await page.locator('#boss-image').getAttribute('src')).endsWith('thorn-queen-damaged2.webp') &&
     await page.locator('#boss-image').evaluate(img => img.complete && img.naturalWidth === 414));

  const remainingNeonBosses = [
    { id: 'stone-colossus', name: 'The Stone Colossus', level: 15, width: 316,
      defeatedBosses: ['ember-wyrm', 'thorn-queen'] },
    { id: 'storm-herald', name: 'The Storm Herald', level: 20, width: 578,
      defeatedBosses: ['ember-wyrm', 'thorn-queen', 'stone-colossus'] },
    { id: 'void-keeper', name: 'The Void Keeper', level: 25, width: 370,
      defeatedBosses: ['ember-wyrm', 'thorn-queen', 'stone-colossus', 'storm-herald'] },
    { id: 'crown-dragon', name: 'The Crown Dragon', level: 30, width: 335,
      defeatedBosses: ['ember-wyrm', 'thorn-queen', 'stone-colossus', 'storm-herald', 'void-keeper'] }
  ];
  for (const boss of remainingNeonBosses) {
    const bossSave = {
      balance: 100000,
      bet: 1,
      level: boss.level,
      xp: 0,
      lineCount: 8,
      cabinetProgress: {
        neon: { level: boss.level, xp: 0, defeatedBosses: boss.defeatedBosses, activeBoss: null }
      }
    };
    await setStore(bossSave);
    await page.reload();
    await page.waitForTimeout(200);
    ok(`${boss.name} uses its supplied base art`,
       await page.locator('#boss-name').textContent() === boss.name &&
       (await page.locator('#boss-image').getAttribute('src')).endsWith(`${boss.id}.jpeg`) &&
       await page.locator('#boss-image').evaluate((img, width) => img.complete && img.naturalWidth === width, boss.width));

    for (const [hp, stage] of [[65, 1], [30, 2]]) {
      await setStore({
        ...bossSave,
        cabinetProgress: {
          neon: {
            level: boss.level,
            xp: 0,
            defeatedBosses: boss.defeatedBosses,
            activeBoss: { id: boss.id, hp }
          }
        }
      });
      await page.reload();
      await page.waitForTimeout(200);
      ok(`${boss.name} damage stage ${stage} loads`,
         (await page.locator('#boss-image').getAttribute('src')).endsWith(`${boss.id}-damaged${stage}.webp`) &&
         await page.locator('#boss-image').evaluate((img, width) => img.complete && img.naturalWidth === width, boss.width));
    }
  }

  await setStore({ balance: 100000, bet: 1, level: 19, xp: 20, lineCount: 8 });
  await page.reload();
  await page.waitForTimeout(200);
  ok('legacy save is capped at its next undefeated boss',
     await page.locator('#level').innerText() === '5' &&
     await page.locator('#xp-text').textContent() === '0 / 180 XP');

  await setStore({ balance: 1000, bet: 1, level: 1, xp: 0, lineCount: 8 });
  await page.reload();
  await page.waitForTimeout(200);

  // ---- line selection ----
  await page.click('[data-lines="1"]');
  ok('1 line total', (await page.locator('#bet-total').innerText()) === '$0.01 total');
  await page.click('[data-lines="4"]');
  ok('4 lines total', (await page.locator('#bet-total').innerText()) === '$0.04 total');
  ok('half preset marks 4 chips', await page.locator('#linegrid .linechip.is-on').count() === 4);
  await page.click('[data-lines="8"]');

  // ---- bet controls ----
  await page.click('#bet-max');
  ok('max bet uses the level 1 per-line ceiling',
     (await page.locator('#bet').innerText()) === '$0.06' &&
     (await page.locator('#bet-total').innerText()) === '$0.48 total');
  ok('max bet disables at the ceiling', await page.locator('#bet-max').isDisabled());
  for (let step = 0; step < 5; step++) await page.click('#bet-down');
  ok('bet can be lowered after max bet', (await page.locator('#bet').innerText()) === '$0.01');
  await page.click('#bet-up');
  await page.click('#bet-up');
  ok('bet per line three cents', (await page.locator('#bet').innerText()) === '$0.03');
  ok('total equals bet times lines', (await page.locator('#bet-total').innerText()) === '$0.24 total');

  // ---- spin mechanics ----
  const b0 = await readBalance();
  await page.click('#spin');
  ok('spin disabled while spinning', await page.locator('#spin').isDisabled());
  await page.waitForFunction(() => !NeonReels.state.spinning, null, { timeout: 10000 });
  await page.waitForTimeout(120);
  ok('spin re-enabled', await page.locator('#spin').isEnabled());
  ok('spin HUD balance updates with gameplay',
     await page.locator('#controls-balance-amount').innerText() ===
     await page.locator('#balance-amount').innerText());
  ok('balance moved', (await readBalance()) !== b0);
  ok('xp awarded', !(await page.locator('#xp-text').textContent()).startsWith('0 /'),
     await page.locator('#xp-text').textContent());

  await page.click('#reset');
  ok('reset restores ten dollar bankroll', (await page.locator('#balance').innerText()) === '$10.00');
  ok('reset returns bet to one cent', (await page.locator('#bet').innerText()) === '$0.01');

  // ---- deterministic win: every pick lands on pool[0] (cherry) ----
  const cost = parseMoney(await page.locator('#bet-total').innerText());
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
      balance: NeonReels.state.balance
    };
  });
  ok('forced spin pays', /^WIN \$\d[\d,]*\.\d{2}$|^★ JACKPOT \$\d[\d,]*\.\d{2} ★$/.test(winSpin.marquee),
     winSpin.marquee);
  ok('winning cells lit', winSpin.lit >= 9, winSpin.lit);
  ok('winning line drawn', winSpin.polylines >= 1, winSpin.polylines);
  ok('legend names the line', winSpin.legend.length >= 1, JSON.stringify(winSpin.legend));
  const won = parseMoney(winSpin.marquee);
  ok('balance = 1000 cents - cost + win', winSpin.balance === 1000 - cost + won,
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
  await setStore({
    balance: 100000,
    bet: 1,
    level: 5,
    xp: 0,
    lineCount: 8,
    cabinetProgress: {
      neon: { level: 5, xp: 0, defeatedBosses: ['ember-wyrm'], activeBoss: null }
    }
  });
  await page.reload();
  await page.waitForTimeout(200);
  const levelUp = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const before = document.getElementById('level').textContent;
    const beforeSize = document.getElementById('grid-size').textContent;
    // Reach level 6 exactly so the following spin does not cross a second grid boundary.
    let remaining = 0;
    for (let level = NeonReels.state.level; level < 6; level++) {
      remaining += NeonReels.model.xpNeeded(level) - (level === NeonReels.state.level ? NeonReels.state.xp : 0);
    }
    NeonReels.grantXp(remaining);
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
  await setStore(progressionStore(30));
  await page.reload();
  await page.waitForTimeout(400);
  ok('level 30 label', (await page.locator('#grid-size').textContent()) === '10 × 10 grid');
  ok('10 reels at level 30', await page.locator('.reel').count() === 10);
  ok('22 paylines at level 30', await page.locator('#linegrid .linechip').count() === 22);
  ok('all wild tiers unlocked', await page.locator('#features .feature.is-on').count() === 8);
  await page.click('#bet-max');
  ok('max bet scales with level', (await page.locator('#bet').innerText()) === '$0.35');
  ok('wild rows visible in paytable', await page.locator('#wildlist .wildrow').count() === 8);

  const columnModel = await page.evaluate(() => {
    const level = 1;
    const wild = NeonReels.model.wildsAt(level, NeonReels.state.theme)
      .find(symbol => symbol.feature === 'column');
    const pool = NeonReels.model.buildPool(level, NeonReels.state.theme);
    const makeColumns = count => {
      const countRoll = [0.1, 0.5, 0.9][count - 1];
      const rolls = Array(9).fill(0.5).concat([0.01, countRoll, 0, 0, 0]);
      const columns = NeonReels.model.randomColumns(3, pool, () =>
        rolls.length ? rolls.shift() : 0.5, wild);
      return {
        columns,
        indexes: NeonReels.model.columnIndexes(columns),
        trigger: NeonReels.model.featureTrigger(columns)
      };
    };
    const one = makeColumns(1);
    const two = makeColumns(2);
    const three = makeColumns(3);
    const full = three.indexes.length === 3 && three.indexes.every(index =>
      three.columns[index].length === 3 &&
      three.columns[index].every(symbol => symbol.feature === 'column'));
    return {
      oneCount: one.indexes.length,
      oneTrigger: one.trigger,
      twoCount: two.indexes.length,
      twoTrigger: two.trigger,
      threeCount: three.indexes.length,
      threeTrigger: three.trigger,
      full,
      poolExcludesColumn: !pool.some(symbol => symbol.feature === 'column'),
      bannerName: wild.name,
      partialTrigger: NeonReels.model.featureTrigger(three.columns.map((column, i) => {
        if (!three.indexes.includes(i)) return column;
        const copy = column.slice();
        copy[0] = pool[0];
        return copy;
      }))
    };
  });
  ok('one or two banners do not unlock Sticky Wilds',
    columnModel.oneCount === 1 && columnModel.oneTrigger === null &&
      columnModel.twoCount === 2 && columnModel.twoTrigger === null,
    JSON.stringify(columnModel));
  ok('three full banner columns unlock Sticky Wilds',
    columnModel.threeCount === 3 && columnModel.threeTrigger === 'column' &&
      columnModel.full && columnModel.poolExcludesColumn &&
      columnModel.bannerName === 'Column Banner' &&
      columnModel.partialTrigger !== 'column',
    JSON.stringify(columnModel));

  const bannerNearMiss = await page.evaluate(async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const size = NeonReels.model.gridSize(NeonReels.state.level);
    const originalRandom = Math.random;
    let calls = 0;
    Math.random = () => {
      calls++;
      if (calls <= size * size) return 0.5;
      if (calls === size * size + 1) return 0.01;
      if (calls === size * size + 2) return 0.5;
      return 0;
    };
    document.getElementById('spin').click();
    Math.random = originalRandom;

    const revealOrder = [];
    let maxLitReels = 0;
    let bannersAtFirstLight = null;
    let shinyLight = false;
    while (NeonReels.state.spinning) {
      const active = Array.from(document.querySelectorAll('.reel.is-suspense'))
        .map(reel => Number(reel.dataset.reel));
      maxLitReels = Math.max(maxLitReels, active.length);
      if (active.length) {
        if (bannersAtFirstLight === null) {
          bannersAtFirstLight = document.querySelectorAll('.reel.is-column-wild').length;
        }
        const activeReel = active[0];
        if (revealOrder[revealOrder.length - 1] !== activeReel) revealOrder.push(activeReel);
        const style = getComputedStyle(document.querySelector('.reel.is-suspense'));
        shinyLight = shinyLight || style.animationName === 'banner-suspense-glow';
      }
      await sleep(20);
    }

    return {
      size,
      bannerCount: NeonReels.model.columnIndexes(NeonReels.state.grid).length,
      revealOrder,
      maxLitReels,
      bannersAtFirstLight,
      shinyLight,
      bonusOpened: MiniGames.isOpen()
    };
  });
  ok('two banners reveal remaining reels sequentially with a shiny light',
    bannerNearMiss.bannerCount === 2 &&
      bannerNearMiss.revealOrder.length === bannerNearMiss.size - 2 &&
      bannerNearMiss.maxLitReels === 1 &&
      bannerNearMiss.bannersAtFirstLight === 2 &&
      bannerNearMiss.shinyLight &&
      !bannerNearMiss.bonusOpened,
    JSON.stringify(bannerNearMiss));

  const columnGame = await page.evaluate(async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const size = NeonReels.model.gridSize(NeonReels.state.level);
    const originalRandom = Math.random;
    let calls = 0;
    Math.random = () => {
      calls++;
      if (calls <= size * size) return 0.5;
      if (calls === size * size + 1) return 0.01;
      if (calls === size * size + 2) return 0.9;
      return 0;
    };
    document.getElementById('spin').click();
    Math.random = originalRandom;
    for (let i = 0; i < 120 && !window.MiniGames.isOpen(); i++) await sleep(100);
    if (!window.MiniGames.isOpen()) return { opened: false };
    const title = document.querySelector('.minigame__title').textContent;
    const bannerColumns = NeonReels.model.columnIndexes(NeonReels.state.grid);
    const fullColumns = bannerColumns.length === 3 && bannerColumns.every(column =>
      NeonReels.state.grid[column].every(symbol => symbol.feature === 'column'));
    const banners = document.querySelectorAll('.reel.is-column-wild .column-banner');
    const banner = banners[0];
    const bannerHeight = banner ? banner.getBoundingClientRect().height : 0;
    const reelHeight = banner ? banner.parentElement.getBoundingClientRect().height : 0;
    const startingWilds = document.querySelectorAll('.sticky__cell.is-sticky').length;
    const bonusRandom = Math.random;
    Math.random = () => 0.5;
    const cells = Array.from(document.querySelectorAll('.sticky__cell'));
    const beforeSpin = cells.map(cell => ({ sticky: cell.classList.contains('is-sticky'), glyph: cell.textContent }));
    document.querySelector('.minigame__spin').click();
    await sleep(500);
    const visibleMotion = cells.some((cell, index) =>
      !beforeSpin[index].sticky && cell.textContent !== beforeSpin[index].glyph);
    const lockedStayedStill = cells.every((cell, index) =>
      !beforeSpin[index].sticky || cell.textContent === beforeSpin[index].glyph);
    const activeReels = Array.from(document.querySelectorAll('.sticky__reel'))
      .filter(reel => Array.from(reel.querySelectorAll('.sticky__cell'))
        .some(cell => !cell.classList.contains('is-sticky')));
    const rollingDown = activeReels.length > 0 && activeReels.every(reel => {
      const rollingCells = Array.from(reel.querySelectorAll(
        '.sticky__cell:not(.is-sticky) .sticky__glyph'));
      return reel.classList.contains('is-spinning') && rollingCells.length > 0 &&
        rollingCells.every(cell => {
          const style = getComputedStyle(cell);
          return style.animationName === 'sticky-roll' && style.animationDirection === 'normal';
        });
    });
    await sleep(900);
    Math.random = bonusRandom;
    const collect = Array.from(document.querySelectorAll('.minigame__foot button'))
      .find(button => button.textContent.startsWith('Collect'));
    const won = !!collect && !collect.disabled;
    if (won) collect.click();
    const continueButton = Array.from(document.querySelectorAll('.minigame__foot button'))
      .find(button => button.textContent === 'Continue');
    if (continueButton && !continueButton.disabled) continueButton.click();
    await sleep(100);
    return { opened: true, title, bannerColumns, fullColumns, bannerCount: banners.length,
      bannerLabel: banner && banner.getAttribute('aria-label'), bannerHeight, reelHeight,
      startingWilds, won,
      visibleMotion, lockedStayedStill, rollingDown,
      closed: !window.MiniGames.isOpen() };
  });
  ok('three banners start Sticky Wilds with three locked reels',
    columnGame.opened && columnGame.title === 'STICKY COLUMN' &&
      columnGame.fullColumns &&
      columnGame.startingWilds === 9 && columnGame.won && columnGame.closed,
    JSON.stringify(columnGame));
  ok('all three banner icons span their landed reels',
    columnGame.bannerCount === 3 && columnGame.bannerLabel === 'Column Banner' &&
      columnGame.reelHeight > 0 &&
      columnGame.bannerHeight > columnGame.reelHeight - 12 &&
      columnGame.bannerHeight <= columnGame.reelHeight,
    JSON.stringify(columnGame));
  ok('sticky column respin visibly cycles unlocked reel symbols', columnGame.visibleMotion);
  ok('locked wilds stay still during the respin', columnGame.lockedStayedStill);
  ok('every available reel rolls from top to bottom', columnGame.rollingDown);

  // ---- bonus hunt mini game ----
  let hunt = await page.evaluate(async () => {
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
    const before = NeonReels.state.balance;
    const title = document.querySelector('.minigame__title').textContent;
    const tileCount = document.querySelectorAll('.hunt__tile').length;
    const choices = document.querySelector('.hunt__meter').textContent;
    return {
      opened: true,
      title,
      before,
      tileCount,
      choices
    };
  });
  if (hunt.opened) {
    const result = await finishHunt();
    hunt = Object.assign(hunt, result, { gained: await readBalance() - hunt.before });
  }
  ok('gift wilds open Bonus Hunt', hunt.opened, JSON.stringify(hunt));
  ok('hunt offers ten choices on the 6 x 6 board',
     hunt.title === 'BONUS HUNT' && hunt.tileCount === 36 &&
       hunt.choices === 'Choices 0 / 10 · Matches 0' &&
       hunt.finalChoices.startsWith('Choices 10 / 10'),
     hunt.title + ' tiles=' + hunt.tileCount + ' ' + hunt.finalChoices);
  ok('a mismatch uses one choice', hunt.firstMismatchChoices === 1, hunt.firstMismatchChoices);
  ok('a match does not use a choice',
     hunt.firstMatchChoiceUsage === null ||
       hunt.firstMatchChoiceUsage.before === hunt.firstMatchChoiceUsage.after,
     JSON.stringify(hunt.firstMatchChoiceUsage));
  ok('hunt reports a USD amount', hunt.shown !== null && /^\+?\$\d[\d,]*\.\d{2}$/.test(hunt.shown), hunt.shown);
  ok('hunt credits the balance', hunt.gained === parseMoney(hunt.shown), hunt.gained + ' vs ' + hunt.shown);
  ok('hunt completes and closes after ten mismatches', hunt.completed && hunt.closed === true);

  const matchedHunt = await page.evaluate(async () => {
    const realRandom = Math.random;
    Math.random = () => 0.999999;
    const pending = window.MiniGames.hunt({ base: 100, level: 30 });
    Math.random = realRandom;
    const tiles = document.querySelectorAll('.hunt__tile');
    const meter = document.querySelector('.hunt__meter');
    tiles[0].click();
    tiles[1].click();
    const firstPairMatched = tiles[0].classList.contains('is-match') &&
      tiles[1].classList.contains('is-match');
    const choicesAfterFirstMatch = meter.textContent;
    for (let pair = 1; pair < tiles.length / 2; pair++) {
      tiles[pair * 2].click();
      tiles[pair * 2 + 1].click();
    }
    const result = document.querySelector('.minigame__result');
    const shown = result.querySelector('.minigame__amount').textContent;
    const matches = document.querySelectorAll('.hunt__tile.is-match').length / 2;
    const finalChoices = meter.textContent;
    document.querySelector('.minigame__done').click();
    const actual = (await pending).amount;
    const pairsPerPrize = window.SlotModel.HUNT_TILES / 2 /
      window.SlotModel.HUNT_PRIZES.length;
    const totalPrize = window.SlotModel.HUNT_PRIZES.reduce((sum, prize) => sum + prize, 0) *
      pairsPerPrize;
    const expected = Math.round(100 * totalPrize * window.SlotModel.HUNT_BASE *
      window.SlotModel.HUNT_MATCH_SCALE);
    return {
      firstPairMatched,
      choicesAfterFirstMatch,
      finalChoices,
      matches,
      shown,
      actual,
      expected
    };
  });
  ok('a match leaves all ten choices available',
    matchedHunt.firstPairMatched && matchedHunt.choicesAfterFirstMatch.startsWith('Choices 0 / 10'),
    matchedHunt.choicesAfterFirstMatch);
  ok('matching all pairs completes and awards the scaled prizes',
    matchedHunt.matches === 18 && matchedHunt.finalChoices.startsWith('Choices 0 / 10') &&
      matchedHunt.actual === matchedHunt.expected &&
      parseMoney(matchedHunt.shown) === matchedHunt.expected,
    JSON.stringify(matchedHunt));

  // ---- mine field mini game ----
  const mine = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const realRandom = Math.random;
    const pool = NeonReels.model.buildPool(30, NeonReels.state.theme);
    const bombIndex = pool.findIndex(s => s.feature === 'mine');
    Math.random = () => (bombIndex + 0.5) / pool.length;
    document.getElementById('spin').click();
    Math.random = () => 0;
    for (let i = 0; i < 60 && !window.MiniGames.isOpen(); i++) await sleep(100);
    Math.random = realRandom;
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
      const before = NeonReels.state.balance;
      document.querySelector('.minigame__cash').click();
      await sleep(60);
      const shown = document.querySelector('.minigame__result .minigame__amount').textContent;
      document.querySelector('.minigame__done').click();
      await sleep(120);
      return {
        opened: true, tiles, cashBefore, cashEnabled, label, shown, attempts: attempt,
        gained: NeonReels.state.balance - before,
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
  ok('mine credits the balance', mine.gained === parseMoney(mine.shown), mine.gained + ' vs ' + mine.shown);
  ok('mine overlay closes', mine.closed === true);

  // ---- bust path ----
  const bust = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    MiniGames.mine({ base: 10, level: 1 }).then(() => {});
    await sleep(80);
    const before = NeonReels.state.balance;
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
      delta: NeonReels.state.balance - before
    };
  });
  ok('hitting a bomb busts the round', bust.busted === true, JSON.stringify(bust));
  ok('bust pays nothing', bust.shown === '$0.00' && bust.delta === 0, bust.shown + ' / ' + bust.delta);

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

    const before = NeonReels.state.balance;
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
      gained: NeonReels.state.balance - before,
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
  ok('sticky pays out', parseMoney(sticky.shown) > 0, sticky.shown);
  ok('sticky hands the payout to its caller', sticky.settled === parseMoney(sticky.shown),
     sticky.settled + ' vs ' + sticky.shown);
  ok('sticky overlay closes', sticky.closed === true);

  // ---- paytable, sound, reset level ----
  await page.click('#help');
  ok('paytable visible', await page.locator('#paytable').isVisible());
  ok('paytable symbol rows', await page.locator('#paylist li').count() === 8);
  await page.click('#close-paytable');
  await page.click('#sound');
  ok('sound toggles on', (await page.locator('#sound').getAttribute('aria-pressed')) === 'true');

  await page.click('#game-menu > summary');
  await page.click('#progress-reset');
  await page.click('#game-menu > summary');
  await page.waitForTimeout(200);
  ok('reset level returns to 1', (await page.locator('#level').innerText()) === '1');
  ok('reset level rebuilds 3 reels', await page.locator('.reel').count() === 3);
  ok('reset level clears xp', (await page.locator('#xp-text').textContent()).startsWith('0 /'));

  // ---- persistence ----
  await page.evaluate(() => NeonReels.grantXp(70));
  await page.waitForTimeout(100);
  const beforeReload = await page.locator('#level').innerText();
  await page.reload();
  await page.waitForTimeout(300);
  ok('level persists across reload', (await page.locator('#level').innerText()) === beforeReload, beforeReload);
  ok('balance persists across reload', (await readBalance()) > 0);

  // ---- auto play ----
  await page.click('#auto');
  ok('auto engaged', (await page.locator('#auto').getAttribute('aria-pressed')) === 'true');
  await page.click('#auto');
  await page.waitForFunction(() => !NeonReels.state.spinning);
  ok('auto stopped', (await page.locator('#auto').getAttribute('aria-pressed')) === 'false');

  // ---- cabinets ----
  await setStore({
    balance: 100000,
    bet: 1,
    level: 12,
    xp: 0,
    lineCount: 12,
    cabinetProgress: {
      neon: { level: 12, xp: 0, defeatedBosses: ['ember-wyrm'], activeBoss: null }
    }
  });
  await page.reload();
  await page.waitForTimeout(300);
  ok('fourteen cabinets offered', await page.locator('#cabinets .cabinetbtn').count() === 14);
  ok('one cabinet active', await page.locator('#cabinets .cabinetbtn.is-on').count() === 1);
  ok('cabinet menu starts collapsed', !(await page.locator('#game-menu').evaluate(el => el.open)));
  await page.click('#game-menu > summary');
  ok('cabinet menu reveals the cabinet picker',
     await page.locator('#cabinets [data-cabinet="neon"]').isVisible());
  await page.click('#game-menu > summary');
  ok('neon cabinet active by default',
     (await page.locator('#cabinets .cabinetbtn.is-on').getAttribute('data-cabinet')) === 'neon');

  const cabinetLevels = await page.evaluate(() => {
    NeonReels.setTheme('brickquest');
    const freshLevel = NeonReels.state.level;
    NeonReels.grantXp(60);
    const advancedLevel = NeonReels.state.level;
    const brickBossName = document.getElementById('boss-name').textContent;
    const brickBossImageHidden = document.getElementById('boss-image').hidden;
    NeonReels.setTheme('neon');
    const neonLevel = NeonReels.state.level;
    const neonNextBoss = document.getElementById('boss-name').textContent;
    NeonReels.setTheme('brickquest');
    const restoredLevel = NeonReels.state.level;
    NeonReels.grantXp(360);
    const brickBossPromptOpened = document.getElementById('boss-prompt').open &&
      document.getElementById('boss-prompt-title').textContent === 'The Pixel Ogre';
    document.getElementById('boss-prompt-fight').click();
    const brickBossReady = NeonReels.state.level === 5 &&
      document.getElementById('boss-status').textContent === 'BOSS ENCOUNTER' &&
      document.getElementById('boss-name').textContent === 'The Pixel Ogre';
    document.getElementById('progress-reset').click();
    const brickBossReset = NeonReels.state.level === 1 &&
      NeonReels.state.cabinetProgress.brickquest.defeatedBosses.length === 0 &&
      NeonReels.state.cabinetProgress.brickquest.activeBoss === null &&
      document.getElementById('boss-name').textContent === 'The Pixel Ogre' &&
      document.getElementById('boss-action').disabled;
    NeonReels.setTheme('neon');
    return {
      freshLevel, advancedLevel, neonLevel, restoredLevel, neonNextBoss, brickBossReady, brickBossName,
      brickBossReset, brickBossPromptOpened, brickBossImageHidden
    };
  });
  ok('new cabinet starts at level 1', cabinetLevels.freshLevel === 1, cabinetLevels.freshLevel);
  ok('cabinet keeps its own level and restores it',
     cabinetLevels.advancedLevel === 2 && cabinetLevels.restoredLevel === 2, JSON.stringify(cabinetLevels));
  ok('legacy cabinet progress stops at the next boss gate',
     cabinetLevels.neonLevel === 10 && await page.locator('#level').innerText() === '10',
     cabinetLevels.neonLevel);
  ok('boss ladder is independent for each cabinet',
     cabinetLevels.neonNextBoss === 'The Thorn Queen' &&
     cabinetLevels.brickBossName === 'The Pixel Ogre' && cabinetLevels.brickBossReady,
     JSON.stringify(cabinetLevels));
  ok('Ember Wyrm artwork is Neon-only', cabinetLevels.brickBossImageHidden === true);
  ok('boss prompt can start that cabinet-specific fight',
     cabinetLevels.brickBossPromptOpened && cabinetLevels.brickBossReady,
     JSON.stringify(cabinetLevels));
  ok('reset level clears only the active cabinet boss progress',
     cabinetLevels.brickBossReset && cabinetLevels.neonLevel === 10,
     JSON.stringify(cabinetLevels));
  ok('cabinet picker shows each level',
     (await page.locator('[data-cabinet="brickquest"] .cabinetbtn__tag').textContent()).includes('LV 1'));

  /* Each cabinet is the one XENO theme at its own --tp-h, and repaints its symbol table. */
  const expected = {
    brickquest: { logo: 'BRICKQUEST', hue: '205', low: '🧱', wild: 'Clover', boss: 'The Pixel Ogre' },
    realmquest: { logo: 'REALMQUEST', hue: '108', low: '🛡️', wild: 'Windleaf', boss: 'The Ashen Lich' },
    deepcurrent: { logo: 'DEEPCURRENT', hue: '225', low: '🐚', wild: 'Surge Wild', boss: 'The Reef Warden' },
    candycascade: { logo: 'CANDYCASCADE', hue: '330', low: '🍭', wild: 'Sugar Wild', boss: 'The Gumdrop Golem' },
    wildwood: { logo: 'WILDWOOD', hue: '88', low: '🍃', wild: 'Canopy Call', boss: 'The Vine Stalker' },
    corsaircove: { logo: 'CORSAIRCOVE', hue: '172', low: '🪙', wild: 'Jolly Wild', boss: 'The Barnacle Buccaneer' },
    sunscarab: { logo: 'SUNSCARAB', hue: '62', low: '🪲', wild: 'Sun Wild', boss: 'The Dune Sphinx' },
    moonlitmidway: { logo: 'MOONLITMIDWAY', hue: '295', low: '🎟️', wild: 'Big Top Wild', boss: 'The Jinx Jester' },
    clockworkcoast: { logo: 'CLOCKWORKCOAST', hue: '45', low: '⚙️', wild: 'Gearshift Wild', boss: 'The Brass Basilisk' },
    frostfall: { logo: 'FROSTFALL', hue: '240', low: '❄️', wild: 'Frost Wild', boss: 'The Frost Wolf' },
    skybound: { logo: 'SKYBOUND', hue: '188', low: '🪶', wild: 'Cloud Wild', boss: 'The Cloud Raider' },
    starvoyage: { logo: 'STARVOYAGE', hue: '275', low: '🌟', wild: 'Cosmic Wild', boss: 'The Lunar Sentinel' },
    turbodash: { logo: 'TURBODASH', hue: '28', low: '👟', wild: 'Vortex', boss: 'The Track Phantom' }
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
        boss: document.getElementById('boss-name').textContent,
        logo: document.getElementById('logo').textContent,
        title: document.title,
        hue: getComputedStyle(document.documentElement).getPropertyValue('--tp-h').trim(),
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
    ok(`${key}: re-hues the one theme`, seen.hue === want.hue, seen.hue + ' vs ' + want.hue);
    ok(`${key}: uses its own boss ladder`, seen.boss === want.boss, seen.boss);
    ok(`${key}: cabinet attribute set`, seen.cabinetAttr === key, seen.cabinetAttr);
    ok(`${key}: own symbol set`, seen.lowGlyph === want.low && seen.paytableFirst === want.low,
       seen.lowGlyph + ' / ' + seen.paytableFirst);
    ok(`${key}: pool draws from its own symbols`, seen.poolLow === seen.lowName,
       seen.poolLow + ' vs ' + seen.lowName);
    ok(`${key}: paytable has 8 rows`, seen.paytableSyms === 8, seen.paytableSyms);
    ok(`${key}: wild rail uses its own name`, seen.wildRail === want.wild, seen.wildRail);
  }

  // ---- a spin in a switched cabinet actually settles ----
  const switched = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const before = NeonReels.state.balance;
    document.getElementById('spin').click();
    for (let i = 0; i < 120 && NeonReels.state.spinning; i++) await sleep(100);
    await sleep(250);
    return {
      theme: NeonReels.state.theme,
      marquee: document.getElementById('marquee').textContent,
      balance: NeonReels.state.balance,
      before,
      glyphs: [...new Set([...document.querySelectorAll('.reel .symbol')]
        .map(n => n.textContent))].length
    };
  });
  ok('switched cabinet spins', switched.theme === 'turbodash', switched.theme);
  ok('switched cabinet shows a settled result',
     /^WIN \$\d[\d,]*\.\d{2}$|^★ JACKPOT \$\d[\d,]*\.\d{2} ★$|No win this spin|.* (CACHE|VAULT|RUN|HUNT|FIELD) /.test(switched.marquee) ||
     switched.marquee.length > 0, switched.marquee);
  ok('switched cabinet has its own symbol pool', switched.glyphs >= 3, switched.glyphs + ' distinct glyphs');
  ok('switched cabinet moves the balance', switched.balance !== switched.before,
     switched.balance + ' vs ' + switched.before);

  // ---- feature rounds speak the cabinet's language ----
  for (const [key, title] of [['brickquest', 'ITEM CACHE'], ['realmquest', 'RELIC CACHE'],
                              ['turbodash', 'DART BOARD']]) {
    const round = await page.evaluate(async ({ key, bossIds }) => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      NeonReels.setTheme(key);
      NeonReels.state.cabinetProgress[key].defeatedBosses = bossIds.slice(0, 2);
      let xpToTwelve = 0;
      for (let level = NeonReels.state.level; level < 12; level++) {
        xpToTwelve += NeonReels.model.xpNeeded(level) -
          (level === NeonReels.state.level ? NeonReels.state.xp : 0);
      }
      if (xpToTwelve > 0) NeonReels.grantXp(xpToTwelve);
      await sleep(80);
      const pool = NeonReels.model.buildPool(NeonReels.state.level, key);
      const idx = pool.findIndex(s => s.feature === 'hunt');
      const real = Math.random;
      Math.random = () => (idx + 0.5) / pool.length;
      document.getElementById('spin').click();
      Math.random = real;
      for (let i = 0; i < 80 && !window.MiniGames.isOpen(); i++) await sleep(100);
      if (!window.MiniGames.isOpen()) return { opened: false };
      const shown = document.querySelector('.minigame__title').textContent;
      const tiles = document.querySelectorAll('.hunt__tile');
      const glyph = tiles[0].textContent;
      const choices = document.querySelector('.hunt__meter').textContent;
      return { opened: true, shown, glyph, choices };
    }, { key, bossIds: bossIdsByTheme[key] });
    const finished = round.opened ? await finishHunt() : { completed: false, closed: false };
    ok(`${key}: feature round opens themed`, round.opened, JSON.stringify(round));
    ok(`${key}: hunt titled ${title}`, round.shown === title, round.shown);
    ok(`${key}: hunt uses its own glyph`, round.glyph && round.glyph.length > 0, round.glyph);
    ok(`${key}: hunt starts with ten choices`,
      round.choices === 'Choices 0 / 10 · Matches 0' && finished.initialChoices,
      round.choices);
    ok(`${key}: hunt completes after ten mismatches`,
      finished.completed && finished.finalChoices.startsWith('Choices 10 / 10'),
      finished.finalChoices);
    ok(`${key}: feature round closes`, finished.closed === true);
  }

  // ---- theme persists ----
  await setStore(progressionStore(12, 'realmquest'));
  await page.reload();
  await page.waitForTimeout(300);
  ok('cabinet persists across reload', await page.evaluate(() => NeonReels.state.theme) === 'realmquest');
  ok('palette restored from save',
     (await page.locator('#cabinets .cabinetbtn.is-on').getAttribute('data-cabinet')) === 'realmquest');
  await setStore(progressionStore(12));
  await page.reload();
  await page.waitForTimeout(300);

  // ---- responsive sweep at both ends of the progression ----
  for (const [level, width] of [[1, 900], [1, 620], [1, 460], [1, 380], [1, 320],
                                [30, 900], [30, 620], [30, 460], [30, 380], [30, 320]]) {
    await setStore(progressionStore(level));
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
    const immersive = await page.evaluate(() => {
      const machine = document.querySelector('.machine').getBoundingClientRect();
      const grid = document.getElementById('grid').getBoundingClientRect();
      return {
        viewport: document.documentElement.clientWidth,
        machine: machine.width,
        grid: grid.width,
        gridTop: grid.top,
        gridHeight: grid.height,
        gridBottom: grid.bottom,
        viewportHeight: window.innerHeight
      };
    });
    ok(`immersive reels fill screen @${width}px level ${level}`,
       immersive.machine >= immersive.viewport - 1 &&
       immersive.grid >= immersive.viewport - 50 &&
       immersive.gridTop <= immersive.viewportHeight * 0.05 &&
       immersive.gridHeight >= immersive.viewportHeight * 0.85 &&
       immersive.gridBottom >= immersive.viewportHeight * 0.85,
       JSON.stringify(immersive));
  }

  // ---- standalone solitaire variants ----
  await page.evaluate(() => { document.getElementById('game-menu').open = true; });
  await page.click('#solitaire-open');
  ok('Solitaire opens from the game menu', await page.locator('#solitaire-dialog').isVisible());
  const classic = await page.evaluate(() => ({
    piles: document.querySelectorAll('#solitaire-board .solitaire-pile').length,
    cards: document.querySelectorAll('#solitaire-board .solitaire-pile .solitaire-card').length,
    faceUp: document.querySelectorAll('#solitaire-board .solitaire-pile .solitaire-card.is-face-up').length,
    stock: Number(document.querySelector('[data-action="klondike-stock"]').dataset.count)
  }));
  ok('Classic deals seven piles, 28 tableau cards and a 24-card stock',
    classic.piles === 7 && classic.cards === 28 && classic.faceUp === 7 && classic.stock === 24,
    JSON.stringify(classic));
  await page.click('#solitaire-board [data-action="klondike-stock"]');
  ok('Classic draws from stock and supports undo',
    await page.locator('#solitaire-board [data-action="klondike-stock"]').getAttribute('data-count') === '23' &&
      await page.locator('#solitaire-undo').isEnabled(),
    await page.locator('#solitaire-moves').innerText());
  await page.click('#solitaire-undo');
  ok('Classic undo restores the stock and move count',
    await page.locator('#solitaire-board [data-action="klondike-stock"]').getAttribute('data-count') === '24' &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 0');
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => 0;
    document.getElementById('solitaire-new').click();
    Math.random = random;
  });
  await page.click('#solitaire-board .solitaire-pile .solitaire-card[aria-label="Ace of spades"]');
  await page.click('#solitaire-board [data-drop-foundation="spades"]');
  ok('Classic moves an Ace to its matching foundation',
    await page.locator('#solitaire-board [data-drop-foundation="spades"] .solitaire-card').getAttribute('aria-label') ===
      'Ace of spades' && (await page.locator('#solitaire-moves').innerText()) === 'Moves: 1');
  await page.click('#solitaire-undo');
  ok('Classic undo reverses a foundation move',
    await page.locator('#solitaire-board [data-drop-foundation="spades"] .solitaire-card').count() === 0 &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 0');
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => 0;
    document.getElementById('solitaire-new').click();
    Math.random = random;
  });
  await page.click('#solitaire-board .solitaire-pile .solitaire-card[aria-label="Ace of spades"]');
  await page.click('#solitaire-board [data-drop-foundation="spades"]');
  const drawUntilWasteCard = async label => {
    for (let draw = 0; draw < 24; draw++) {
      await page.click('#solitaire-board [data-action="klondike-stock"]');
      const wasteCard = page.locator('#solitaire-board .solitaire__slot[aria-label="Waste pile"] .solitaire-card');
      if (await wasteCard.count() && await wasteCard.getAttribute('aria-label') === label) return true;
    }
    return false;
  };
  const foundTwoOfSpades = await drawUntilWasteCard('Two of spades');
  if (foundTwoOfSpades) {
    await page.click('#solitaire-board .solitaire__slot[aria-label="Waste pile"] .solitaire-card');
    await page.click('#solitaire-board [data-drop-foundation="spades"] .solitaire-card');
  }
  ok('Classic stacks the Two of Spades onto its Ace foundation',
    foundTwoOfSpades &&
      await page.locator('#solitaire-board [data-drop-foundation="spades"] .solitaire-card')
        .getAttribute('aria-label') === 'Two of spades');
  const foundThreeOfSpades = foundTwoOfSpades && await drawUntilWasteCard('Three of spades');
  if (foundThreeOfSpades) {
    await page.click('#solitaire-board .solitaire__slot[aria-label="Waste pile"] .solitaire-card');
    await page.click('#solitaire-board [data-drop-foundation="spades"] .solitaire-card');
  }
  ok('Classic continues the foundation sequence with the Three',
    foundThreeOfSpades &&
      await page.locator('#solitaire-board [data-drop-foundation="spades"] .solitaire-card')
        .getAttribute('aria-label') === 'Three of spades');

  await page.locator('#solitaire-mode').selectOption('spider');
  const spider = await page.evaluate(() => ({
    piles: document.querySelectorAll('#solitaire-board .solitaire-pile').length,
    tableauCards: document.querySelectorAll('#solitaire-board .solitaire-pile .solitaire-card').length,
    faceUp: document.querySelectorAll('#solitaire-board .solitaire-pile .solitaire-card.is-face-up').length,
    stock: Number(document.querySelector('[data-action="spider-stock"]').dataset.count)
  }));
  ok('Spider deals 54 cards across ten columns with 50 in stock',
    spider.piles === 10 && spider.tableauCards === 54 && spider.faceUp === 10 && spider.stock === 50,
    JSON.stringify(spider));
  await page.click('#solitaire-board [data-action="spider-stock"]');
  ok('Spider deals one card to every column',
    await page.locator('#solitaire-board .solitaire-pile .solitaire-card').count() === 64 &&
      await page.locator('#solitaire-board [data-action="spider-stock"]').getAttribute('data-count') === '40');
  await page.click('#solitaire-undo');
  ok('Spider undo restores the stock deal',
    await page.locator('#solitaire-board .solitaire-pile .solitaire-card').count() === 54 &&
      await page.locator('#solitaire-board [data-action="spider-stock"]').getAttribute('data-count') === '50');

  await page.locator('#solitaire-mode').selectOption('pyramid');
  const pyramid = await page.evaluate(() => ({
    rows: document.querySelectorAll('#solitaire-board .solitaire-pyramid__row').length,
    cards: document.querySelectorAll('#solitaire-board .solitaire-pyramid__row .solitaire-card').length,
    stock: Number(document.querySelector('[data-action="pyramid-stock"]').dataset.count),
    exposed: document.querySelectorAll('#solitaire-board .solitaire-pyramid__row .solitaire-card:not([disabled])').length
  }));
  ok('Pyramid deals 28 cards in seven rows with 24 in stock',
    pyramid.rows === 7 && pyramid.cards === 28 && pyramid.stock === 24 && pyramid.exposed === 7,
    JSON.stringify(pyramid));
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => 0.999999999;
    document.getElementById('solitaire-new').click();
    Math.random = random;
  });
  await page.click('#solitaire-board .solitaire-pyramid__row:last-child .solitaire-card[aria-label="Ace of clubs"]');
  await page.click('#solitaire-board .solitaire-pyramid__row:last-child .solitaire-card[aria-label="Queen of hearts"]');
  ok('Pyramid removes an exposed pair totaling 13',
    await page.locator('#solitaire-board .solitaire-pyramid__row .solitaire-card').count() === 26 &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 1');
  await page.click('#solitaire-undo');
  ok('Pyramid undo restores a removed pair',
    await page.locator('#solitaire-board .solitaire-pyramid__row .solitaire-card').count() === 28 &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 0');
  await page.click('#solitaire-board .solitaire-pyramid__row:last-child .solitaire-card[aria-label="King of hearts"]');
  ok('Pyramid clears an exposed King by itself',
    await page.locator('#solitaire-board .solitaire-pyramid__row .solitaire-card').count() === 27 &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 1');
  await page.click('#solitaire-undo');
  ok('Pyramid undo restores a cleared King',
    await page.locator('#solitaire-board .solitaire-pyramid__row .solitaire-card').count() === 28 &&
      (await page.locator('#solitaire-moves').innerText()) === 'Moves: 0');
  await page.setViewportSize({ width: 320, height: 800 });
  const solitaireMobile = await page.evaluate(() => {
    const dialog = document.getElementById('solitaire-dialog').getBoundingClientRect();
    const card = document.querySelector('#solitaire-board .solitaire-card.is-face-up');
    const rank = card.querySelector('.solitaire-card__corner');
    return {
      right: dialog.right,
      width: window.innerWidth,
      visible: dialog.width > 0,
      cardWidth: card.getBoundingClientRect().width,
      rankSize: Number.parseFloat(getComputedStyle(rank).fontSize)
    };
  });
  ok('Solitaire dialog fits a narrow mobile viewport',
    solitaireMobile.visible && solitaireMobile.right <= solitaireMobile.width + 1,
    JSON.stringify(solitaireMobile));
  ok('Solitaire card faces keep readable print on mobile',
    solitaireMobile.cardWidth >= 44 && solitaireMobile.rankSize >= 15,
    JSON.stringify(solitaireMobile));
  await page.locator('#solitaire-close').click();
  await page.setViewportSize({ width: 620, height: 1100 });

  await setStore(progressionStore(1));
  await page.reload();
  await page.waitForTimeout(100);
  await page.click('#game-menu > summary');
  await page.click('#lucid-open');
  ok('Lucid Circuit opens from the side-game menu', await page.locator('#lucid-dialog').isVisible());
  const lucidBoard = await page.evaluate(() => ({
    cells: document.querySelectorAll('#lucid-board > *').length,
    source: document.querySelectorAll('#lucid-board .is-source').length,
    beacon: document.querySelectorAll('#lucid-board .is-beacon').length,
    prisms: document.querySelectorAll('#lucid-board .is-prism').length,
    gates: document.querySelectorAll('#lucid-board .is-gate').length,
    junctions: document.querySelectorAll('#lucid-board .is-junction').length,
    fragments: document.querySelectorAll('#lucid-board .lucid-tile[data-index]').length
  }));
  ok('Lucid starts with a simple five-by-five circuit',
    lucidBoard.cells === 25 && lucidBoard.source === 1 && lucidBoard.beacon === 1 &&
      lucidBoard.prisms === 1 && lucidBoard.gates === 2 && lucidBoard.junctions === 2 &&
      (await page.locator('#lucid-tier').innerText()).startsWith('EASY · LEVEL 1') &&
      lucidBoard.fragments > 0,
    JSON.stringify(lucidBoard));
  const openSides = label => {
    const match = label.match(/open sides ([NESW](?:, [NESW]){0,3})/);
    if (!match) throw new Error(`Could not read circuit ports from: ${label}`);
    return match[1].split(', ');
  };
  const orientFragment = async (index, required, forbidden = []) => {
    const fragment = page.locator(`#lucid-board .lucid-tile[data-index="${index}"]`);
    for (let turn = 0; turn < 4; turn++) {
      if ((await page.locator('#lucid-status').innerText()).includes('reached the beacon.')) return;
      const sides = openSides(await fragment.getAttribute('aria-label'));
      if (required.every(side => sides.includes(side)) &&
          forbidden.every(side => !sides.includes(side))) return;
      await fragment.click();
    }
    const sides = openSides(await fragment.getAttribute('aria-label'));
    if (!required.every(side => sides.includes(side)) ||
        !forbidden.every(side => !sides.includes(side))) {
      throw new Error(`Could not orient circuit fragment ${index} to ${required.join(",")}`);
    }
  };
  const branchSide = row => row < 4 ? 'N' : 'S';
  const centerSide = row => row < 4 ? 'S' : 'N';
  const oppositeBranchSide = row => row < 4 ? 'S' : 'N';

  await page.locator('#lucid-board .lucid-tile[data-index]').first().click();
  ok('Lucid fragments rotate and can be undone',
    (await page.locator('#lucid-moves').innerText()) === 'Rotations: 1' &&
      await page.locator('#lucid-undo').isEnabled());
  await page.click('#lucid-undo');
  ok('Lucid undo restores the prior circuit',
    (await page.locator('#lucid-moves').innerText()) === 'Rotations: 0' &&
      !(await page.locator('#lucid-undo').isEnabled()));
  await orientFragment(16, [], ['N']);
  await orientFragment(11, ['W', 'N'], ['S']);
  await orientFragment(6, ['S', 'E']);
  await orientFragment(7, ['W', 'E']);
  await orientFragment(8, ['W', 'S']);
  /* 13's east port opens the beacon. Keep it shut while the decoy branch is probed, or
     the circuit can complete before the gate ever rejects the cyan pulse. */
  await orientFragment(13, ['N', 'S'], ['E']);
  ok('Lucid easy tier teaches that cyan cannot pass a violet gate',
    (await page.locator('#lucid-status').innerText()) ===
      'Violet gate rejected the cyan pulse. Route through the first prism.',
    await page.locator('#lucid-status').innerText());
  await orientFragment(11, ['W', 'S'], ['N']);
  await orientFragment(16, ['N', 'E']);
  await orientFragment(17, ['W', 'E']);
  await orientFragment(18, ['W', 'N']);
  await orientFragment(13, ['E', 'S'], ['N']);
  ok('Lucid easy tier is solvable with one phase prism',
    (await page.locator('#lucid-status').innerText()) === 'Violet reached the beacon. Circuit solved.' &&
      await page.locator('#lucid-dialog').evaluate(dialog => dialog.classList.contains('is-solved')));

  await page.locator('#lucid-close').click();
  await setStore(progressionStore(5));
  await page.reload();
  await page.waitForTimeout(100);
  await page.click('#game-menu > summary');
  await page.click('#lucid-open');
  const mediumBoard = await page.locator('#lucid-board > *').count();
  ok('Lucid expands to a seven-by-seven circuit at level 5',
    mediumBoard === 49 &&
      (await page.locator('#lucid-tier').innerText()).startsWith('MEDIUM · LEVEL 5') &&
      await page.locator('#lucid-board .is-prism').count() === 1);
  await page.locator('#lucid-close').click();
  await setStore(progressionStore(10));
  await page.reload();
  await page.waitForTimeout(100);
  await page.click('#game-menu > summary');
  await page.click('#lucid-open');
  const prismIndices = await page.locator('#lucid-board .lucid-tile.is-prism')
    .evaluateAll(tiles => tiles.map(tile => Number(tile.dataset.index)));
  const hardCounts = await page.evaluate(() => ({
    cells: document.querySelectorAll('#lucid-board > *').length,
    gates: document.querySelectorAll('#lucid-board .is-gate').length,
    junctions: document.querySelectorAll('#lucid-board .is-junction').length
  }));
  ok('Lucid reaches a two-stage, three-phase nine-by-nine circuit at level 10',
    hardCounts.cells === 81 && hardCounts.gates === 4 && hardCounts.junctions === 4 &&
      prismIndices.length === 2 &&
      (await page.locator('#lucid-tier').innerText()).startsWith('EXPERT · LEVEL 10'));
  const lowerRow = Math.floor(prismIndices[0] / 9);
  const upperRow = 8 - lowerRow;
  const connectorRow = row => row < 4 ? row + 1 : row - 1;
  const lowerEntryOne = lowerRow * 9 + 1;
  const upperConnector = connectorRow(upperRow);
  const lowerConnector = connectorRow(lowerRow);

  await orientFragment(lowerEntryOne, [], [centerSide(lowerRow)]);
  await orientFragment(37, ['W', branchSide(upperRow)], [oppositeBranchSide(upperRow)]);
  await orientFragment(upperConnector * 9 + 1, ['N', 'S']);
  await orientFragment(upperRow * 9 + 1, [centerSide(upperRow), 'E']);
  await orientFragment(upperRow * 9 + 2, ['W', 'E']);
  await orientFragment(upperRow * 9 + 3, ['W', centerSide(upperRow)]);
  await orientFragment(upperConnector * 9 + 3, ['N', 'S']);
  await orientFragment(39, ['E', branchSide(upperRow)], [oppositeBranchSide(upperRow)]);
  ok('Lucid violet gates block the direct cyan branch',
    (await page.locator('#lucid-status').innerText()) ===
      'Violet gate rejected the cyan pulse. Route through the first prism.');

  await orientFragment(37, ['W', branchSide(lowerRow)], [oppositeBranchSide(lowerRow)]);
  await orientFragment(lowerConnector * 9 + 1, ['N', 'S']);
  await orientFragment(lowerRow * 9 + 1, [centerSide(lowerRow), 'E']);
  await orientFragment(prismIndices[0], ['W', 'E']);
  await orientFragment(lowerRow * 9 + 3, ['W', centerSide(lowerRow)]);
  await orientFragment(lowerConnector * 9 + 3, ['N', 'S']);
  await orientFragment(39, ['E', branchSide(lowerRow)], [oppositeBranchSide(lowerRow)]);
  await orientFragment(40, ['W', 'E']);
  await orientFragment(41, ['W', branchSide(upperRow)], [oppositeBranchSide(upperRow)]);
  const lowerEntryTwo = lowerRow * 9 + 5;
  await orientFragment(lowerEntryTwo, [], [centerSide(lowerRow)]);
  await orientFragment(upperConnector * 9 + 5, ['N', 'S']);
  await orientFragment(upperRow * 9 + 5, [centerSide(upperRow), 'E']);
  await orientFragment(upperRow * 9 + 6, ['W', 'E']);
  await orientFragment(upperRow * 9 + 7, ['W', centerSide(upperRow)]);
  await orientFragment(upperConnector * 9 + 7, ['N', 'S']);
  await orientFragment(43, ['E', branchSide(upperRow)], [oppositeBranchSide(upperRow)]);
  ok('Lucid amber gates reject violet before the second prism',
    (await page.locator('#lucid-status').innerText()) ===
      'Amber gate rejected the violet pulse. Route through the second prism.');

  await orientFragment(41, ['W', branchSide(lowerRow)], [oppositeBranchSide(lowerRow)]);
  await orientFragment(lowerConnector * 9 + 5, ['N', 'S']);
  await orientFragment(lowerEntryTwo, [centerSide(lowerRow), 'E']);
  await orientFragment(prismIndices[1], ['W', 'E']);
  await orientFragment(lowerRow * 9 + 7, ['W', centerSide(lowerRow)]);
  await orientFragment(lowerConnector * 9 + 7, ['N', 'S']);
  await orientFragment(43, ['E', branchSide(lowerRow)], [oppositeBranchSide(lowerRow)]);
  const solvedStatus = await page.locator('#lucid-status').innerText();
  ok('Lucid two-prism chain unlocks the amber beacon',
    solvedStatus === 'Amber reached the beacon. Two-stage circuit solved.' &&
      await page.locator('#lucid-dialog').evaluate(dialog => dialog.classList.contains('is-solved')),
    solvedStatus);
  await page.setViewportSize({ width: 320, height: 800 });
  const lucidMobile = await page.evaluate(() => {
    const dialog = document.getElementById('lucid-dialog').getBoundingClientRect();
    const board = document.getElementById('lucid-board').getBoundingClientRect();
    return { right: dialog.right, boardRight: board.right, width: window.innerWidth };
  });
  ok('Lucid Circuit fits a narrow mobile viewport',
    lucidMobile.right <= lucidMobile.width + 1 && lucidMobile.boardRight <= lucidMobile.width + 1,
    JSON.stringify(lucidMobile));
  await page.locator('#lucid-close').click();
  await page.setViewportSize({ width: 620, height: 1100 });

  function M_LINE(level) {
    const size = level <= 5 ? 3 : level <= 9 ? 4 : level <= 13 ? 5 : level <= 17 ? 6
      : level <= 21 ? 7 : level <= 25 ? 8 : level <= 29 ? 9 : 10;
    return size * 2 + 2;
  }

  await setStore(progressionStore(30));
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
