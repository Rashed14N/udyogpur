// End-to-end checks in a real Chrome: boots the city and verifies walking, stairs, doors, shopping,
// language, sound, analytics, click-to-walk, touch controls and (on the production build) offline mode.
//
//   npm run test:e2e              builds must exist (npm run build); serves dist/ itself
//   CITY_URL=http://localhost:5173/ npm run test:e2e     test a running dev server instead
//   CHROME_PATH=...               if Chrome is not found automatically
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { start } from '../../scripts/serve.mjs';

const CHROME =
  [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find((p) => p && existsSync(p)) ?? null;
if (!CHROME) {
  console.error('Chrome not found. Install Chrome or set CHROME_PATH.');
  process.exit(2);
}

let server = null;
let base = process.env.CITY_URL;
const prod = !base;
if (prod) {
  if (!existsSync(new URL('../../dist/index.html', import.meta.url))) {
    console.error('dist/ is missing. Run "npm run build" first (or set CITY_URL to a running server).');
    process.exit(2);
  }
  server = await start(0);
  base = `http://localhost:${server.address().port}/`;
}

/** A valid minimal .glb: one tall box, 0.2 × 0.6 × 0.2 m, positions only. */
function makeGlb() {
  const v = [];
  for (const x of [-0.1, 0.1]) for (const y of [-0.3, 0.3]) for (const z of [-0.1, 0.1]) v.push(x, y, z);
  const idx = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  const pos = Buffer.from(new Float32Array(v).buffer);
  const ind = Buffer.from(new Uint16Array(idx).buffer);
  const bin = Buffer.concat([pos, ind, Buffer.alloc((4 - ((pos.length + ind.length) % 4)) % 4)]);
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-0.1, -0.3, -0.1], max: [0.1, 0.3, 0.1] },
      { bufferView: 1, componentType: 5123, count: idx.length, type: 'SCALAR' },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 }, { buffer: 0, byteOffset: pos.length, byteLength: ind.length, target: 34963 }],
    buffers: [{ byteLength: bin.length }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
  const ch = (len, type) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(len, 0);
    b.writeUInt32LE(type, 4);
    return b;
  };
  return Buffer.concat([head, ch(j.length, 0x4e4f534a), j, ch(bin.length, 0x004e4942), bin]);
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '  ok ' : ' FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (v, target, tol) => Math.abs(v - target) <= tol;
/** Poll until fn() is truthy (a slow machine just takes longer); resolves to the last value. */
const until = async (fn, ms = 8000, every = 100) => {
  const end = Date.now() + ms;
  let v = await fn();
  while (!v && Date.now() < end) {
    await sleep(every);
    v = await fn();
  }
  return v;
};

const gpuArgs = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: [...gpuArgs, '--ignore-gpu-blocklist', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1280, height: 720 },
});

const errors = [];
const watch = (page, label) => {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
};
const ready = (page, ms = 120000) =>
  page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), { timeout: ms });
/** The city's URL. Tests never talk to the real Supabase database: offline unless a test asks for the local one. */
const city = (q = '', backend = 'offline') => `${base}?backend=${backend}${q}`;
const visible = (page, sel) => page.$eval(sel, (e) => !e.classList.contains('hidden'));
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());

try {
  // ---------------------------------------------------------------- boot ---
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  watch(page, 'city');
  await page.goto(city(), { waitUntil: 'load' });
  await ready(page);
  console.log('\nBoot');
  check('city is ready', await page.evaluate(() => !!window.city));
  check('menu is shown', await visible(page, '#menu'));
  check('both shops are built next to the spawn point', (await page.evaluate(() => window.city.buildings.length)) === 2);

  // -------------------------------------------------------------- physics ---
  console.log('\nWalking, stairs, doors');
  const phys = await page.evaluate(() => {
    const { player, physics, streamer } = window.city;
    const V = player.feet.constructor;
    const fake = (x, y, sprint = false) => ({ move: () => ({ x, y, sprint }) });
    const run = (inp, seconds, each) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        player.fixedStep(1 / 60, inp);
        each?.();
        physics.world.step();
      }
    };
    const A = streamer.building(0);
    const r = {};
    run(fake(0, 0), 1);
    run(fake(0, 1), 3);
    r.walk = player.speed;
    run(fake(0, 1, true), 3);
    r.sprint = player.speed;
    run(fake(0, 0), 2);
    r.stopped = player.speed;
    player.teleport(new V(30, 0, -3), 0); // curb
    run(fake(0, 1), 4);
    r.curbY = player.feet.y;
    const s = A.spawn(8.6, 0, -2.8, 0); // stair
    player.teleport(s.pos, s.yaw);
    run(fake(0, 0), 0.5);
    run(fake(0, 1), 8);
    r.stairFloor = A.floorAt(player.feet);
    r.stairY = A.toLocal(player.feet).y;
    const f = A.spawn(5, 0, 2.0, 0); // glass
    player.teleport(f.pos, f.yaw);
    run(fake(0, 1), 4);
    r.glassZ = A.toLocal(player.feet).z;
    const d = A.spawn(0, 0, 3.0, 0); // door
    player.teleport(d.pos, d.yaw);
    run(fake(0, 1), 6, () => A.doors[0].step(1 / 60, player.feet));
    r.doorZ = A.toLocal(player.feet).z;
    const w = A.spawn(0, 0, -14.0, 0); // into the back wall (local z = −16): must not fall or tunnel
    player.teleport(w.pos, w.yaw);
    run(fake(0, 1), 3);
    r.insideY = player.feet.y;
    return r;
  });
  check('walk speed is 1.4 m/s', near(phys.walk, 1.4, 0.1), phys.walk.toFixed(2));
  check('sprint speed is 3.2 m/s', near(phys.sprint, 3.2, 0.15), phys.sprint.toFixed(2));
  check('stops when keys are released', phys.stopped < 0.05, phys.stopped.toFixed(3));
  check('steps up the 0.15 m curb', phys.curbY > 0.12 && phys.curbY < 0.22, phys.curbY.toFixed(3));
  check('walks up the stairs to floor 2', phys.stairFloor === 1 && phys.stairY > 3.5, `floor ${phys.stairFloor}, y ${phys.stairY.toFixed(2)}`);
  check('glass facade blocks the way', phys.glassZ > 0.15 && phys.glassZ < 0.7, `z ${phys.glassZ.toFixed(2)}`);
  check('automatic door lets you through', phys.doorZ < -3, `z ${phys.doorZ.toFixed(2)}`);
  check('does not fall through the floor', near(phys.insideY, 0.15, 0.08), phys.insideY.toFixed(2)); // the shop floor is level with the 0.15 m curb

  // ------------------------------------------------------------ streaming ---
  console.log('\nShop streaming');
  const stream = await page.evaluate(() => {
    const { streamer, player } = window.city;
    const before = streamer.loaded.length;
    const again = streamer.ensure(0) === streamer.building(0);
    const far = new (player.feet.constructor)(500, 0, 0);
    return { before, after: streamer.loaded.length, again, farBuilds: streamer.update(far, 5), slots: streamer.slots.length };
  });
  check('asking for a built shop again does not rebuild it', stream.again && stream.before === stream.after);
  check('nothing is built when no shop is near', stream.farBuilds === false);
  check('every configured shop has a place', stream.slots === 2);

  // ------------------------------------------------- enter, sound, walking ---
  console.log('\nSound, click-to-walk, language');
  await page.evaluate(() => {
    const s = window.city.sound;
    window.spy = { steps: 0, doors: 0, ui: [] };
    const fs = s.footstep.bind(s);
    s.footstep = (...a) => ((window.spy.steps += 1), fs(...a));
    const dr = s.door.bind(s);
    s.door = (...a) => ((window.spy.doors += 1), dr(...a));
    const ui = s.ui.bind(s);
    s.ui = (k) => (window.spy.ui.push(k), ui(k));
  });
  await page.click('#enter-btn');
  await sleep(700);
  check('pointer lock engages and the HUD shows', (await visible(page, '#hud')) && !(await visible(page, '#menu')));
  check('audio starts after the first click', (await page.evaluate(() => window.city.sound.ctx?.state)) === 'running');
  await page.evaluate(() => window.city.teleport('2'));
  await sleep(300);
  await page.keyboard.down('KeyW');
  await until(() => page.evaluate(() => window.spy.steps >= 4), 10000);
  await page.keyboard.up('KeyW');
  const spy = await page.evaluate(() => window.spy);
  check('footsteps make sound', spy.steps >= 3, `${spy.steps} steps`);
  check('teleport has a sound', spy.ui.includes('teleport'));

  await page.evaluate(() => window.city.teleport('2'));
  await sleep(300);
  await page.evaluate(() => window.city.player.look(0, -0.35));
  await sleep(400);
  const before = await page.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  const started = await page.evaluate(() => window.city.walkToScreen({ x: 0, y: -0.3 }));
  await until(() => page.evaluate(() => !window.city.player.autoWalking), 15000); // wait for arrival
  const after = await page.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z, auto: window.city.player.autoWalking }));
  const moved = Math.hypot(after.x - before.x, after.z - before.z);
  check('clicking the floor starts a walk', started === true);
  check('the visitor walks there by themselves', moved > 2, `${moved.toFixed(1)} m`);
  check('the walk ends on arrival', after.auto === false);
  await page.evaluate(() => window.city.walkToScreen({ x: 0, y: -0.3 }));
  await page.keyboard.down('KeyS');
  const cancelled = await until(() => page.evaluate(() => !window.city.player.autoWalking), 3000);
  await page.keyboard.up('KeyS');
  check('a movement key cancels the walk', cancelled);

  const lang = () => page.$eval('html', (e) => e.lang);
  await page.keyboard.press('KeyL');
  await until(async () => (await lang()) === 'bn');
  await until(async () => /নিচতলা/.test(await text(page, '#location-text')));
  check('L switches to Bangla', (await lang()) === 'bn' && /নিচতলা/.test(await text(page, '#location-text')));
  await page.keyboard.press('KeyL');
  await until(async () => (await lang()) === 'en');
  await until(async () => /Floor 1/.test(await text(page, '#location-text')));
  check('L switches back to English', (await lang()) === 'en' && /Floor 1/.test(await text(page, '#location-text')));
  await page.keyboard.press('KeyM');
  const muted = await page
    .waitForFunction(() => window.city.sound.isEnabled === false, { timeout: 3000 })
    .then(() => true, () => false);
  check('M mutes the sound', muted);
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.city.sound.isEnabled === true, { timeout: 3000 }).catch(() => {});

  await page.evaluate(() => window.city.teleport('1'));
  await page.evaluate(() => window.city.teleport('2'));
  await page.evaluate(() => {
    const s = window.city.streamer.building(0).spawn(0, 0, 3.0, 0);
    window.city.player.teleport(s.pos, s.yaw); // facing the door, 3 m out
  });
  await page.keyboard.down('KeyS'); // walk backwards into the door's sensor range
  await until(() => page.evaluate(() => window.spy.doors >= 1), 8000);
  await page.keyboard.up('KeyS');
  check('the sliding door makes sound', (await page.evaluate(() => window.spy.doors)) >= 1);

  // ------------------------------------------------------------- shopping ---
  console.log('\nInspector, bag, checkout');
  await page.evaluate(() => window.city.streamer.building(0).displays.find((d) => d.product.id === 'volta-pulse').interactable.activate());
  await sleep(600);
  check('the product inspector opens', (await visible(page, '#inspector')) && /Pulse/.test(await text(page, '#insp-name')));
  check('the link follows the product', page.url().includes('product=volta-pulse'));
  await page.click('#insp-cta');
  await page.click('#insp-cta');
  check('add to bag counts items', (await text(page, '#insp-bag .bag-count')) === '2');
  check('the added message is visible', await visible(page, '#toast'));
  await page.click('#insp-bag');
  check('the bag opens with the right total', (await visible(page, '#cart')) && (await text(page, '#cart-subtotal')) === '$698');
  await page.click('#cart-checkout');
  await page.click('#cart-step-form button[type=submit]');
  check('checkout refuses an empty form', await visible(page, '#cart-step-form'));
  await page.type('input[name=name]', 'Test Buyer');
  await page.type('input[name=phone]', '01700 000000');
  await page.type('textarea[name=address]', 'House 1, Road 2, Dhaka');
  check('spaces can be typed in the address', (await page.$eval('textarea[name=address]', (e) => e.value)) === 'House 1, Road 2, Dhaka');
  await page.click('#cart-step-form button[type=submit]');
  await sleep(200);
  const why = await page.evaluate(() => {
    const f = document.getElementById('cart-step-form');
    return `valid=${f.checkValidity()} count=${window.city.cart.count} invalid=${[...f.elements].filter((e) => e.willValidate && !e.validity.valid).map((e) => e.name + ':' + e.value).join(',')} active=${document.activeElement?.tagName}`;
  });
  check('placing an order confirms it', (await visible(page, '#cart-step-done')) && /^MS-/.test(await text(page, '#cart-order-id')), why);
  check('the bag is empty afterwards', (await text(page, '#bag-btn .bag-count')) === '0');

  // ------------------------------------------------------------ analytics ---
  console.log('\nAnalytics');
  await page.evaluate(() => window.city.analytics.flush());
  const names = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-city-analytics-v1')).events.map((e) => e.n));
  for (const n of ['session_start', 'zone_enter', 'product_inspect', 'add_to_bag', 'checkout_start', 'order_placed', 'click_walk', 'language']) {
    check(`records "${n}"`, names.includes(n));
  }
  const heat = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('virtual-city-analytics-v1')).heat).length);
  check('records where the visitor walked', heat > 0, `${heat} squares`);
  const dash = await ctx.newPage();
  watch(dash, 'dashboard');
  await dash.goto(base + 'analytics.html', { waitUntil: 'load' });
  await sleep(500);
  const tiles = await dash.$$eval('.tile', (t) => t.map((e) => e.innerText.replace(/\n/g, ' ')).join(' | '));
  check('the dashboard shows the order', /Orders 1/.test(tiles), tiles.slice(0, 60));
  check('the dashboard draws the heatmap', await dash.$eval('#heat', (c) => c.width > 0));
  await dash.close();

  // ------------------------------------------------- city map, sky, plots ---
  console.log('\nCity map, sky view and plots');
  const cp = await ctx.newPage();
  watch(cp, 'cityplan');
  await cp.goto(city(), { waitUntil: 'load' });
  await ready(cp);
  await cp.click('#enter-btn');
  await sleep(500);
  await cp.keyboard.press('KeyN');
  await sleep(400);
  check('N opens the city map', await visible(cp, '#map'));
  const nDist = await cp.$$eval('#map-districts button', (b) => b.length);
  check('the map lists the nine districts', nDist === 9, `${nDist}`);
  await cp.click('#map-districts li:first-child button');
  await sleep(900);
  const mapMid = await cp.$eval('#map-canvas', (c) => {
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await cp.mouse.click(mapMid.x, mapMid.y);
  await sleep(300);
  check('clicking the map shows a place card', await visible(cp, '#place-card'));
  const farFrom = await cp.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  await cp.click('#pc-go');
  await sleep(1500);
  const farTo = await cp.evaluate(() => ({ x: window.city.player.feet.x, y: window.city.player.feet.y, z: window.city.player.feet.z }));
  check('"Go here" leaves the map and travels', !(await visible(cp, '#map')) && Math.hypot(farTo.x - farFrom.x, farTo.z - farFrom.z) > 100, `${Math.hypot(farTo.x - farFrom.x, farTo.z - farFrom.z).toFixed(0)} m`);
  await sleep(1500);
  const farY = await cp.evaluate(() => window.city.player.feet.y);
  check('the visitor stands on the ground far away', farY > -0.3 && farY < 3, `y=${farY.toFixed(2)}`);
  check('the location names a district', (await text(cp, '#location-text')).length > 3, await text(cp, '#location-text'));
  await cp.evaluate(() => window.city.goTo({ kind: 'plot', plot: window.city.plotById('N-07') }));
  await sleep(1200);
  const onPlot = await cp.evaluate(() => ({ y: window.city.player.feet.y, signs: window.city.layout.visibleSigns }));
  check('a plot teleport lands on the ground', onPlot.y > -0.3 && onPlot.y < 3, `y=${onPlot.y.toFixed(2)}`);
  check('plot signs appear around the visitor', onPlot.signs.length > 0 && onPlot.signs.includes('N-07'), onPlot.signs.slice(0, 4).join(','));
  check('the city is called Udyogpur', /Udyogpur/.test(await cp.title()) && /Udyogpur/.test(await text(cp, '#map .cart-head h2')));
  const world = await cp.evaluate(() => {
    const { layout, gfx } = window.city;
    const roads = [];
    gfx.scene.traverse((o) => o.name.startsWith('road-') && !o.name.startsWith('road-lines') && o.name !== 'road-medians' && roads.push(o.name));
    return { roads, boards: layout.signboardCount, trees: layout.roadsideCounts.trees, lamps: layout.roadsideCounts.lamps };
  });
  check('every district paves its roads in its own style', world.roads.length === 10, world.roads.join(','));
  check('every free plot has a signboard', world.boards === 254, `${world.boards}`);
  check('roads are lined with trees and lamps', world.trees > 500 && world.lamps > 500, `${world.trees} trees, ${world.lamps} lamps`);
  await cp.evaluate(() => window.city.goTo({ kind: 'spot', x: -700, z: 800 }));
  await sleep(400);
  check('the location names the road and the district', /Meghna Avenue/.test(await text(cp, '#location-text')), await text(cp, '#location-text'));
  await cp.keyboard.press('KeyT');
  await sleep(2200);
  const skyInfo = await cp.evaluate(() => ({ alt: window.city.sky.altitude, fov: window.city.gfx.camera.fov }));
  check('T flies up into the sky view', (await visible(cp, '#sky-ui')) && skyInfo.alt > 100, `${skyInfo.alt.toFixed(0)} m`);
  await cp.keyboard.press('KeyT');
  await sleep(2200);
  const walkCam = await cp.evaluate(() => ({ fov: window.city.gfx.camera.fov, far: window.city.gfx.camera.far }));
  check('leaving the sky view restores the walking camera', !(await visible(cp, '#sky-ui')) && walkCam.fov === 72 && walkCam.far === 1500, JSON.stringify(walkCam));
  await cp.keyboard.press('KeyL');
  await sleep(200);
  await cp.keyboard.press('KeyN');
  await sleep(300);
  check('the map follows the language toggle', /[\u0980-\u09FF]/.test(await text(cp, '#map-districts li:first-child button')));
  await cp.keyboard.press('KeyN'); // close the map, back to walking
  await sleep(300);
  await cp.keyboard.press('KeyL'); // English again (the language is remembered between pages)
  await sleep(200);
  await cp.evaluate(() => window.city.analytics.flush());
  const cityNames = await cp.evaluate(() => JSON.parse(localStorage.getItem('virtual-city-analytics-v1')).events.map((e) => e.n));
  for (const n of ['map_open', 'sky_open', 'teleport']) check(`records "${n}"`, cityNames.includes(n));
  await cp.close();

  // ---------------------------------------------------------------- people ---
  console.log('\nPeople of Udyogpur');
  const pp = await ctx.newPage();
  watch(pp, 'people');
  await pp.goto(city(), { waitUntil: 'load' });
  await ready(pp);
  await pp.click('#enter-btn');
  await sleep(500);
  const crowd = await pp.evaluate(() => {
    const c = window.city.crowd;
    const people = c.agents.filter((a) => a.person);
    return {
      n: people.length,
      cats: [...new Set(people.map((a) => a.person.category))].sort().join(','),
      parts: window.city.gfx.scene.getObjectByName('people').children.filter((o) => o.isInstancedMesh).length,
      onMain: people.filter((a) => Math.abs(a.x) < 60 && Math.abs(a.z) < 10).length,
    };
  });
  check('50 people live in the city', crowd.n === 50, `${crowd.n}`);
  check('viral creators, scientists and billionaires', crowd.cats === 'billionaire,scientist,viral', crowd.cats);
  check('bodies are drawn from shared instanced parts', crowd.parts >= 15 && crowd.parts <= 30, `${crowd.parts} meshes`);
  check('Main Street is busy', crowd.onMain >= 15, `${crowd.onMain}`);
  const startX = await pp.evaluate(() => window.city.crowd.agents.filter((a) => a.person && a.person.mode === 'walk').map((a) => a.x));
  await sleep(4000);
  const walkersMoved = await pp.evaluate((xs) => window.city.crowd.agents.filter((a) => a.person && a.person.mode === 'walk').filter((a, i) => Math.abs(a.x - xs[i]) > 0.5 && Math.abs(a.z - a.home.z) < 1).length, startX);
  check('walkers walk along the pavement', walkersMoved >= 8, `${walkersMoved} of ${startX.length} moved`);
  // Stand in front of the tea-stall singer and talk to him.
  await pp.evaluate(() => {
    const c = window.city;
    const a = c.crowd.agents.find((x) => x.person && x.person.id === 'babul');
    const V = c.player.feet.constructor;
    c.player.teleport(new V(a.x - Math.sin(a.home.yaw) * 2.2, a.y, a.z - Math.cos(a.home.yaw) * 2.2), a.home.yaw + Math.PI);
    c.player.look(0, -0.08);
  });
  // A passer-by may step in between: wait for a clear view of him.
  let talkPrompt = '';
  for (let i = 0; i < 12 && !/Talk to Babul/.test(talkPrompt); i++) {
    await sleep(600);
    talkPrompt = await text(pp, '#prompt');
  }
  check('looking at someone offers a chat', /Talk to Babul/.test(talkPrompt), talkPrompt);
  await pp.keyboard.press('KeyE');
  await sleep(500);
  check('E opens what they say', (await visible(pp, '#npc-card')) && /tea/i.test(await text(pp, '#npc-line')), await text(pp, '#npc-line'));
  check('the card says the character is fictional', /fictional/i.test(await text(pp, '#npc-note')));
  await sleep(1200);
  const facing = await pp.evaluate(() => {
    const c = window.city;
    const a = c.crowd.agents.find((x) => x.person && x.person.id === 'babul');
    const want = Math.atan2(-(c.player.feet.x - a.x), -(c.player.feet.z - a.z));
    return Math.abs(Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)));
  });
  check('they turn to face the visitor', facing < 0.3, `${facing.toFixed(2)} rad off`);
  await pp.keyboard.press('KeyL');
  await sleep(300);
  check('what they say switches to Bangla', /[\u0980-\u09FF]/.test(await text(pp, '#npc-line')), await text(pp, '#npc-line'));
  await pp.keyboard.press('KeyL');
  await sleep(200);
  // People are solid: walking into a stander stops at them.
  const bump = await pp.evaluate(async () => {
    const c = window.city;
    const a = c.crowd.agents.find((x) => x.person && x.person.id === 'faisal');
    const V = c.player.feet.constructor;
    c.player.teleport(new V(a.x - 3, a.y, a.z), -Math.PI / 2);
    c.player.walkTo(new V(a.x + 3, a.y, a.z));
    await new Promise((r) => setTimeout(r, 3500));
    return { px: c.player.feet.x, ax: a.x };
  });
  check('people are solid (the visitor cannot walk through them)', bump.px < bump.ax, `stopped ${(bump.ax - bump.px).toFixed(2)} m before`);
  // Your own character, seen in third person.
  await pp.keyboard.press('KeyV');
  await sleep(600);
  const own = await pp.evaluate(() => {
    const c = window.city;
    const m = c.gfx.scene.getObjectByName('person-torso');
    const M = c.gfx.camera.matrix.clone();
    m.getMatrixAt(c.crowd.agents.length - 1, M);
    return M.elements[5];
  });
  check('V shows your own character', own > 0.1, `torso scale ${own.toFixed(2)}`);
  await pp.keyboard.press('KeyV');
  // Kodomtola Park: the gate, the benches, sitting down and standing up.
  await pp.keyboard.press('Digit6');
  await sleep(900);
  check('key 6 takes you to the park', /Kodomtola Park/.test(await text(pp, '#location-text')), await text(pp, '#location-text'));
  const sitters = await pp.evaluate(() => {
    const c = window.city;
    const s = c.crowd.agents.filter((a) => a.person && a.sitting);
    return { n: s.length, onlyPark: c.crowd.agents.filter((a) => a.sitting && a.person).every((a) => a.person.spot === 'park') };
  });
  check('people sit on the park benches (and only there)', sitters.n >= 8 && sitters.onlyPark, `${sitters.n} sitting`);
  // Walk in from Main Street through the gate.
  const gateWalk = await pp.evaluate(async () => {
    const c = window.city;
    const V = c.player.feet.constructor;
    c.player.teleport(new V(33, 0.2, 22), Math.PI);
    await new Promise((r) => setTimeout(r, 200));
    c.player.walkTo(new V(33, 0, 37));
    await new Promise((r) => setTimeout(r, 13000));
    return c.player.feet.z;
  });
  check('you can walk from Main Street through the park gate', gateWalk > 33, `z=${gateWalk.toFixed(1)}`);
  // Stand in front of a free seat and sit.
  await pp.evaluate(() => {
    const c = window.city;
    // The free seat at the end of the first north-walk bench, approached from the front.
    const b = { x: -36, z: 43, yaw: Math.PI };
    const V = c.player.feet.constructor;
    c.player.teleport(new V(b.x + 0.45, 0.05, b.z + 1.3), b.yaw + Math.PI);
    c.player.look(0, -0.5);
  });
  await sleep(700);
  check('a free bench offers a seat', /Sit on the bench/.test(await text(pp, '#prompt')), await text(pp, '#prompt'));
  await pp.keyboard.press('KeyE');
  await sleep(600);
  const sat = await pp.evaluate(() => ({ seat: !!window.city.player.seat }));
  check('E sits you down', sat.seat && /Sitting on a bench/.test(await text(pp, '#location-text')), await text(pp, '#location-text'));
  await sleep(800);
  check('the view drops to sitting height', (await pp.evaluate(() => window.city.gfx.camera.position.y)) < 1.35);
  await pp.keyboard.down('KeyW');
  await sleep(300);
  await pp.keyboard.up('KeyW');
  await sleep(300);
  check('W stands you up again', !(await pp.evaluate(() => !!window.city.player.seat)));
  await pp.evaluate(() => window.city.analytics.flush());
  const pNames = await pp.evaluate(() => JSON.parse(localStorage.getItem('virtual-city-analytics-v1')).events.map((e) => e.n));
  check('records "npc_talk"', pNames.includes('npc_talk'));
  check('records "park_sit"', pNames.includes('park_sit'));
  await pp.close();

  // ---------------------------------------------------------- City Center ---
  console.log('\nCity Center: register, book, agree, buy, live');
  const cc = await ctx.newPage();
  watch(cc, 'centre');
  await cc.goto(city('', 'local'), { waitUntil: 'load' });
  await ready(cc);
  await cc.click('#enter-btn');
  await sleep(400);
  const at = (x, y, z, yaw = 0) => cc.evaluate((x, y, z, yaw) => { const c = window.city; c.player.teleport(new c.player.feet.constructor(x, y, z), yaw); c.player.look(0, 0); }, x, y, z, yaw);
  const prompt = () => text(cc, '#prompt').catch(() => '');
  const panelOpen = () => visible(cc, '#centre');
  const backToCity = async () => {
    await cc.keyboard.press('Escape');
    await sleep(250);
    if (await visible(cc, '#menu')) await cc.click('#enter-btn');
    await sleep(250);
  };
  check('the City Center stands north of Main Street', await cc.evaluate(() => !!window.city.gfx.scene.getObjectByName('city-centre')));
  // Walk from Main Street through the gate in the north hedge to the front door.
  await at(-12, 0.3, -12, 0);
  await cc.keyboard.down('KeyW');
  const reached = await until(() => cc.evaluate(() => window.city.player.feet.z < -40), 35000, 250);
  await cc.keyboard.up('KeyW');
  check('you walk in from Main Street through the hedge gate', reached, `z = ${(await cc.evaluate(() => window.city.player.feet.z)).toFixed(1)}`);
  await at(0, 0.4, -50, 0);
  await sleep(400);
  check('inside, the location says City Center', /City Center/.test(await text(cc, '#location-text')), await text(cc, '#location-text'));

  // Register at the ground-floor counter.
  await at(0, 0.4, -58.4, 0);
  await until(async () => /register/i.test(await prompt()), 3000);
  check('the registration counter offers E', /register/i.test(await prompt()), await prompt());
  await cc.keyboard.press('KeyE');
  await until(panelOpen, 3000);
  await cc.type('#centre-body input[name=nameEn]', 'Cha Bari Tech');
  await cc.type('#centre-body input[name=founder]', 'Rafi Ahmed');
  await cc.click('#centre-body button[type=submit]');
  await until(async () => /10,000/.test(await text(cc, '#wallet-text')), 4000);
  check('registering gives 10,000 UC', /10,000/.test(await text(cc, '#wallet-text')), await text(cc, '#wallet-text'));
  await backToCity();
  check('the wallet shows in the HUD', await visible(cc, '#wallet-btn'));
  await cc.evaluate(() => window.city.openCentre('daily'));
  await cc.click('#centre-body button[data-act=daily]');
  await until(async () => /10,500/.test(await text(cc, '#wallet-text')), 4000);
  check('daily coins: +500 once a day', /10,500/.test(await text(cc, '#wallet-text')) && (await cc.$eval('#centre-body button[data-act=daily]', (b) => b.disabled)));
  await backToCity();

  // The lift to the booking office.
  await at(-17.5, 0.4, -64.4, 0);
  await until(async () => /lift/i.test(await prompt()), 3000);
  await cc.keyboard.press('KeyE');
  await until(panelOpen, 3000);
  await cc.click('#centre-body button[data-act=lift][data-arg="2"]');
  await sleep(600);
  const liftY = await cc.evaluate(() => window.city.player.feet.y);
  check('the lift goes up to the second floor', liftY > 9 && liftY < 10.2, liftY.toFixed(2));
  if (await visible(cc, '#menu')) await cc.click('#enter-btn');

  // Book plot N-01, whole building, 1 month: read, sign, pay.
  const signsBefore = await cc.evaluate(() => window.city.layout.signboardCount);
  await at(-4, 9.5, -60.6, 0);
  await until(async () => /book a space/i.test(await prompt()), 3000);
  await cc.keyboard.press('KeyE');
  await until(panelOpen, 3000);
  await cc.click('#centre-body button[data-act=plot][data-arg="N-01"]');
  await sleep(150);
  check('the price is rent + one month deposit', /4,000 UC/.test(await text(cc, '#centre-body .cc-sum')));
  await cc.click('#centre-body button[data-act=to-sign]');
  await sleep(150);
  check('the agreement is shown before signing', /Space agreement/.test(await text(cc, '#centre-body .cc-agreement')) && /N-01/.test(await text(cc, '#centre-body .cc-agreement')));
  await cc.type('#centre-body input[name=signature]', 'Someone Else');
  await cc.click('#centre-body input[name=agree]');
  await cc.click('#centre-body button[type=submit]');
  await until(async () => !!(await cc.$('#centre-body .cc-msg.err')), 3000);
  check('a wrong signature is refused', /founder/i.test(await text(cc, '#centre-body .cc-msg.err').catch(() => '')));
  await cc.$eval('#centre-body input[name=signature]', (i) => (i.value = ''));
  await cc.type('#centre-body input[name=signature]', ' rafi  ahmed ');
  if (!(await cc.$eval('#centre-body input[name=agree]', (i) => i.checked))) await cc.click('#centre-body input[name=agree]');
  await cc.click('#centre-body button[type=submit]');
  await until(async () => /6,500/.test(await text(cc, '#wallet-text')), 4000);
  const booked = await cc.evaluate(() => ({ status: window.city.plotById('N-01').status, slot: window.city.streamer.tenantIndex('N-01'), no: window.city.centrePanel.me?.agreements[0]?.no }));
  check('signing pays and books: 6,500 UC left', /6,500/.test(await text(cc, '#wallet-text')), await text(cc, '#wallet-text'));
  check('the agreement has a number', /^UCC-\d{4}-\d{6}$/.test(booked.no ?? ''), booked.no);
  check('plot N-01 is occupied in the city', booked.status === 'occupied' && booked.slot >= 0);
  check('its BUILD HERE sign is gone', (await cc.evaluate(() => window.city.layout.signboardCount)) === signsBefore - 1);
  check('the signed agreement can be printed and downloaded', !!(await cc.$('#centre-body button[data-act=print]')) && !!(await cc.$('#centre-body button[data-act=download]')));
  await backToCity();

  // The market: a desk is delivered into the building.
  await cc.evaluate(() => window.city.openCentre('furniture'));
  await cc.click('#centre-body button[data-act=buy][data-arg="desk"]');
  await until(async () => /6,200/.test(await text(cc, '#wallet-text')), 4000);
  check('buying a desk costs 300 UC', /6,200/.test(await text(cc, '#wallet-text')), await text(cc, '#wallet-text'));
  await backToCity();
  await cc.evaluate(() => window.city.goTo({ kind: 'plot', plot: window.city.plotById('N-01') }));
  await sleep(600);
  const tenant = await cc.evaluate(() => {
    const b = window.city.buildings.find((x) => x.store.id === 'tenant-N-01');
    const f = b?.root.getObjectByName('tenant-furniture');
    return { built: !!b, name: b?.store.brandName, items: f?.children.map((c) => c.name) ?? [] };
  });
  check('the startup\'s building stands on its plot with its name', tenant.built && tenant.name === 'Cha Bari Tech', tenant.name);
  check('the desk is inside it', tenant.items.includes('item-desk'), tenant.items.join(','));

  // A service slot, then someone else takes the next one.
  await cc.evaluate(() => window.city.openCentre('services'));
  await cc.click('#centre-body button[data-act=slot][data-arg="0"]');
  await until(async () => /5,900/.test(await text(cc, '#wallet-text')), 4000);
  check('booking a service slot pays for it', /5,900/.test(await text(cc, '#wallet-text')), await text(cc, '#wallet-text'));
  await cc.evaluate(async () => {
    const other = window.city.backend.asUser('someone-else');
    await other.registerStartup({ nameEn: 'Nodi Foods', nameBn: '', sector: 'food', founder: 'Nadia Islam', colour: '#3fa86b', monogram: 'NF' });
    await other.bookService('internet', (await other.publicState()).today, 1);
    await other.bookSpace({ plotId: 'N-02', space: 'floor:0', months: 1, signedName: 'Nadia Islam' });
  });
  const liveSlot = await until(() => cc.evaluate(() => document.querySelector('#centre-body button[data-act=slot][data-arg="1"]')?.disabled), 3000);
  check('another visitor\'s slot shows as taken, live', liveSlot);
  const liveRent = await until(() => cc.evaluate(() => window.city.plotById('N-02').status === 'occupied'), 3000);
  check('another visitor\'s booking appears in your city, live', liveRent);
  check('… with a message about it', /Nodi Foods/.test(await text(cc, '#toast')), await text(cc, '#toast'));
  await backToCity();
  await cc.evaluate(() => window.city.openCentre('booking', { plotId: 'N-02' }));
  await sleep(100);
  check('one space per startup: the office offers renew or end instead', !!(await cc.$('#centre-body button[data-act=end]')));
  await backToCity();
  await cc.evaluate(() => window.city.openCentre('agreements'));
  check('your agreements are listed', new RegExp(booked.no).test(await text(cc, '#centre-body')));
  await backToCity();
  // ---- Civic row: Admin Building · City Center · Bank. ----
  console.log('\nCivic row: Admin Building, City Center, Bank');
  await backToCity();
  check('the Admin Building and the Bank stand either side of the City Center', await cc.evaluate(() => {
    const s = window.city.gfx.scene;
    const a = s.getObjectByName('admin-building');
    const b = s.getObjectByName('bank');
    return !!a && !!b && !!s.getObjectByName('city-centre') && !!s.getObjectByName('to-bank-sign');
  }));
  const civic = await cc.evaluate(() => window.city.civic.CIVIC.map((b) => ({ id: b.id, x0: b.x0, x1: b.x1, z1: b.z1, gate: b.gate.x, door: b.door.x, y1: b.y0 + b.floorH, lift: b.lift })));
  const ADMIN = civic.find((b) => b.id === 'admin');
  const BANK = civic.find((b) => b.id === 'bank');
  const feetNow = () => cc.evaluate(() => { const f = window.city.player.feet; return { x: f.x, y: f.y, z: f.z }; });
  await cc.keyboard.press('Digit8');
  await sleep(500);
  const tp8 = await feetNow();
  await cc.keyboard.press('Digit9');
  await sleep(500);
  const tp9 = await feetNow();
  check('teleport 8 and 9 land in front of the Admin Building and the Bank', Math.abs(tp8.x - ADMIN.door) < 0.5 && Math.abs(tp9.x - BANK.door) < 0.5 && Math.abs(tp8.z - (ADMIN.z1 + 8)) < 0.5 && Math.abs(tp9.z - (BANK.z1 + 8)) < 0.5, JSON.stringify({ tp8, tp9 }));
  // Walk in through each new gate to the forecourt, and back out to Main Street.
  const walks = [];
  for (const b of civic) {
    await at(b.gate, 0.3, -12, 0);
    await cc.keyboard.down('KeyW');
    const inn = await until(() => cc.evaluate(() => window.city.player.feet.z < -40), 35000, 250);
    await cc.keyboard.up('KeyW');
    await at(b.gate, 0.3, -42, Math.PI);
    await cc.keyboard.down('KeyW');
    const back = await until(() => cc.evaluate(() => window.city.player.feet.z > -14), 35000, 250);
    await cc.keyboard.up('KeyW');
    walks.push({ id: b.id, inn: !!inn, back: !!back });
  }
  check('you can walk in through each civic gate (Admin, City Center, Bank) and back out to Main Street', walks.every((w) => w.inn && w.back), JSON.stringify(walks));
  // Inside the Bank: the location, and the balance counter's prompt.
  await at(34, 0.4, -60.4, 0);
  await sleep(400);
  check('inside, the location says Udyogpur Bank — Banking Hall', /Udyogpur Bank — Banking Hall/.test(await text(cc, '#location-text')), await text(cc, '#location-text'));
  await until(async () => /balance/i.test(await prompt()), 3000);
  check('the Bank\'s balance counter offers E', /balance/i.test(await prompt()), await prompt());
  await cc.keyboard.press('KeyE');
  await until(panelOpen, 3000);
  const bal = await cc.evaluate(() => {
    const b = window.city.centrePanel.me.booking;
    return { body: document.getElementById('centre-body').innerText, title: document.getElementById('centre-title').textContent, deposit: b.deposit, rent: b.rent };
  });
  const uc = (v) => `${v.toLocaleString('en-US')} UC`;
  check('the balance counter shows the deposit, paid-until and next renewal', bal.title === 'Udyogpur Bank' && bal.body.includes(`Deposit held\t${uc(bal.deposit)}`) && bal.body.includes(`Next renewal (1 month)\t${uc(bal.rent)}`) && /Rent paid until/.test(bal.body), bal.body.slice(0, 300));
  await backToCity();
  // The HUD wallet button opens the Bank's balance wherever you are, without moving you.
  await at(26, 0.3, 0, Math.PI / 2);
  await sleep(300);
  const pos0 = await feetNow();
  await cc.click('#wallet-btn');
  await until(panelOpen, 3000);
  const pos1 = await feetNow();
  check('the wallet button opens the Bank\'s balance, without moving you', (await cc.evaluate(() => window.city.centrePanel.currentView)) === 'balance' && (await text(cc, '#centre-title')) === 'Udyogpur Bank' && Math.hypot(pos1.x - pos0.x, pos1.z - pos0.z) < 0.3);
  await backToCity();
  // The statement: more than one page, and the filter goes back to page 1.
  await cc.evaluate(async () => {
    for (let i = 0; i < 16; i++) await window.city.backend.buyItem('desk', 1);
    await window.city.refreshAll();
  });
  await cc.evaluate(() => window.city.openCentre('statement'));
  await until(async () => !!(await cc.$('#centre-body .cc-page')), 4000);
  const p1 = await text(cc, '#centre-body .cc-page');
  // Live updates from the buys above redraw the panel; click inside the page, once the button is there and enabled.
  const tap = (sel) => until(() => cc.evaluate((sel) => { const el = document.querySelector(sel); if (!el || el.disabled) return false; el.click(); return true; }, sel), 4000);
  await tap('#centre-body button[data-act=page][data-arg="1"]');
  await until(async () => /Page 2/.test(await text(cc, '#centre-body .cc-page')), 4000);
  const p2 = await text(cc, '#centre-body .cc-page');
  const nextOff = await cc.$eval('#centre-body button[data-act=page][data-arg="1"]', (b) => b.disabled);
  await tap('#centre-body button[data-act=filter][data-arg="out"]');
  await until(async () => /Page 1/.test(await text(cc, '#centre-body .cc-page')), 4000);
  const outRows = await cc.$$eval('#centre-body .cc-ledger td.neg, #centre-body .cc-ledger td.pos', (tds) => tds.map((t) => t.className));
  check('the statement pages (more than 20 rows) and the "out" filter goes back to page 1', /Page 1 of 2/.test(p1) && /Page 2 of 2/.test(p2) && nextOff && outRows.length > 0 && outRows.every((c) => c === 'neg'), JSON.stringify({ p1, p2, nextOff, outRows: outRows.length }));
  // Slow replies must not land out of order: click "in" (slow) then "out" (fast); the table has to match the tab that is lit.
  await cc.evaluate(() => {
    const be = window.city.backend; const orig = be.statement.bind(be);
    window.__origStatement = orig;
    be.statement = async (f, pg) => { const r = await orig(f, pg); if (f === 'in') await new Promise((ok) => setTimeout(ok, 700)); return r; };
  });
  await tap('#centre-body button[data-act=filter][data-arg="in"]');
  await tap('#centre-body button[data-act=filter][data-arg="out"]');
  await sleep(1500);
  const lit = await cc.evaluate(() => document.querySelector('#centre-body .cc-tabs button.primary')?.dataset.arg);
  const slowKinds = await cc.$$eval('#centre-body .cc-ledger td.neg, #centre-body .cc-ledger td.pos', (tds) => [...new Set(tds.map((t) => t.className))]);
  check('a slow "in" reply cannot overwrite the "out" tab you clicked after it', lit === 'out' && slowKinds.length === 1 && slowKinds[0] === 'neg', JSON.stringify({ lit, slowKinds }));
  await cc.evaluate(() => { window.city.backend.statement = window.__origStatement; });
  await backToCity();
  // The Admin Building's lift goes to its own first floor.
  const lf = { x: ADMIN.lift.x, z: ADMIN.lift.z + ADMIN.lift.d / 2 + 1.4 };
  await at(lf.x, 0.4, lf.z - 0.2, 0);
  await until(async () => /lift/i.test(await prompt()), 3000);
  await cc.keyboard.press('KeyE');
  await until(panelOpen, 3000);
  const liftNames = await text(cc, '#centre-body');
  await cc.click('#centre-body button[data-act=lift][data-arg="1"]');
  await sleep(600);
  if (await visible(cc, '#menu')) await cc.click('#enter-btn');
  await sleep(400);
  const up = await feetNow();
  check('the Admin Building\'s lift goes to its own first floor', /Room Planning/.test(liftNames) && up.x > ADMIN.x0 && up.x < ADMIN.x1 && Math.abs(up.y - ADMIN.y1) < 0.4 && /Room Planning/.test(await text(cc, '#location-text')), `${JSON.stringify(up)} ${await text(cc, '#location-text')}`);
  // The Admin counters open in the next update, and send you to the booking office.
  await cc.evaluate(() => window.city.openCentre('design-rooms'));
  await until(panelOpen, 3000);
  const soon = /next update/.test(await text(cc, '#centre-body'));
  await cc.click('#centre-body button[data-act=view][data-arg="booking"]');
  await sleep(300);
  check('the Admin counters say they open next update, and lead to the booking office', soon && (await cc.evaluate(() => window.city.centrePanel.currentView)) === 'booking' && (await text(cc, '#centre-title')) === 'Udyogpur City Center');
  await backToCity();
  // A Bank view in Bangla, with Bangla digits.
  await cc.keyboard.press('KeyL');
  await sleep(300);
  await cc.evaluate(() => window.city.openCentre('balance'));
  await until(panelOpen, 3000);
  const bnBody = await text(cc, '#centre-body');
  const bnTitle = await text(cc, '#centre-title');
  check('a Bank view redraws in Bangla, with Bangla digits', bnTitle === 'উদ্যোগপুর ব্যাংক' && /[০-৯]/.test(bnBody) && !/[0-9]/.test(bnBody.replace(/N-\d+/g, '')), bnBody.slice(0, 120));
  await backToCity();
  await cc.keyboard.press('KeyL');
  await sleep(300);
  // A visitor with no startup: every Bank counter says register first.
  const fresh = await ctx.newPage();
  watch(fresh, 'no-startup-bank');
  await fresh.goto(city('', 'local'), { waitUntil: 'load' });
  await ready(fresh);
  await fresh.click('#enter-btn');
  await sleep(300);
  const notes = [];
  for (const v of ['balance', 'statement', 'daily']) {
    await fresh.evaluate((v) => window.city.openCentre(v), v);
    await sleep(300);
    notes.push(/register/i.test(await text(fresh, '#centre-body .cc-note').catch(() => '')));
  }
  check('with no startup, every Bank counter says register first', notes.every(Boolean), JSON.stringify(notes));
  await fresh.close();

  // ---- Building types: the Design Gallery, the picker, tall buildings, the lift, going back to default. ----
  // The picker: six family tabs, five types each; a dear type shows how many coins are missing and cannot be confirmed.
  await cc.evaluate(() => window.city.openCentre('choose-type'));
  await sleep(300);
  const fams = await cc.evaluate(() => [...document.querySelectorAll('#centre-body [data-act=fam]')].map((b) => b.dataset.arg));
  const perFam = [];
  for (const f of fams) {
    await cc.click(`#centre-body [data-act=fam][data-arg=${f}]`);
    perFam.push(await cc.evaluate(() => document.querySelectorAll('#centre-body [data-act=pick]').length));
  }
  check('the picker has six families of five types', fams.length === 6 && perFam.every((c) => c === 5), JSON.stringify({ fams, perFam }));
  await cc.click('#centre-body [data-act=fam][data-arg=mall]');
  await cc.click('#centre-body [data-act=pick][data-arg=mall-5]');
  const dear = await cc.evaluate(() => ({ off: document.querySelector('#centre-body [data-act=build]')?.disabled, note: document.getElementById('centre-body').innerText }));
  check('a type dearer than the balance cannot be confirmed and says how much is missing', dear.off === true && /more coins/.test(dear.note), dear.note.slice(-120));
  // A fitting one: Green Eco 2 (500 coins fee); the building is rebuilt in the new style.
  const walletBefore = await text(cc, '#wallet-text');
  await cc.click('#centre-body [data-act=fam][data-arg=eco]');
  await cc.click('#centre-body [data-act=pick][data-arg=eco-2]');
  await cc.click('#centre-body [data-act=build]');
  await until(async () => (await text(cc, '#wallet-text')) !== walletBefore, 4000);
  await backToCity();
  await cc.evaluate(() => window.city.goTo({ kind: 'plot', plot: window.city.plotById('N-01') }));
  await sleep(2500);
  const rebuilt = await cc.evaluate(() => {
    const c = window.city;
    const b = c.buildings.find((x) => x.store.id === 'tenant-N-01');
    return { typeId: c.plotById('N-01').typeId, floors: b?.type?.floors, wallet: document.getElementById('wallet-text').textContent };
  });
  check('confirming rebuilds the plot in the new style and takes the fee', rebuilt.typeId === 'eco-2' && rebuilt.floors === 2 && rebuilt.wallet !== walletBefore, JSON.stringify({ rebuilt, walletBefore }));

  // Four floors on foot, and a six-floor building's lift, in someone else's plots.
  const tall = await cc.evaluate(async () => {
    const c = window.city;
    const u = c.backend.asUser('tall-founder');
    await u.registerStartup({ nameEn: 'Meghna Works', nameBn: '', sector: 'tech', founder: 'Farid Ahmed', colour: '#2f9e8f', monogram: 'MW' });
    await u.bookSpace({ plotId: 'N-11', space: 'floor:0', months: 1, signedName: 'Farid Ahmed' });
    await u.chooseBuildingType('N-11', 'glass-5');
    await c.refreshAll();
    c.goTo({ kind: 'plot', plot: c.plotById('N-11') });
    return c.plotById('N-11').typeId;
  });
  await sleep(2500);
  const climbs = [];
  for (let k = 0; k < 3; k++) {
    const r = await cc.evaluate((k) => {
      const c = window.city;
      const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
      const at = b.stairFoot(k);
      const s = b.spawn(at.x, at.y + 0.05, at.z, at.yaw);
      c.player.teleport(s.pos, s.yaw);
      return { y0: c.player.feet.y };
    }, k);
    await sleep(400);
    await cc.keyboard.down('KeyW');
    const got = await until(() => cc.evaluate((k) => {
      const c = window.city;
      const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
      return b.floorAt(c.player.feet) === k + 1 && c.player.feet.y - 0.15 > (k + 1) * 3.9 - 0.4;
    }, k), 20000, 200);
    await cc.keyboard.up('KeyW');
    climbs.push({ k, up: !!got, y0: +r.y0.toFixed(2) });
  }
  check('all three flights of a four-floor building can be climbed on foot', tall === 'glass-5' && climbs.every((x) => x.up), JSON.stringify(climbs));

  // The same startup goes to a six-floor Super Mall: a lift to every floor.
  const lifted = await cc.evaluate(async () => {
    const c = window.city;
    await c.backend.asUser('tall-founder').chooseBuildingType('N-11', 'mall-1');
    await c.refreshAll();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(1500);
    const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
    return { floors: b?.type?.floors, lobby: !!b?.liftLobby(0), lobbyTop: !!b?.liftLobby(5) };
  });
  check('a six-floor Super Mall has a lift door on every floor', lifted.floors === 6 && lifted.lobby && lifted.lobbyTop, JSON.stringify(lifted));
  const ride = [];
  for (const f of [5, 3, 0]) {
    await cc.evaluate(() => {
      const c = window.city;
      const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
      const at = b.liftLobby(0);
      const s = b.spawn(at.x, at.y + 0.05, at.z, at.yaw);
      c.player.teleport(s.pos, s.yaw);
    });
    await sleep(500);
    await cc.evaluate(() => window.city.openCentre('lift', { plotId: 'N-11' }));
    await sleep(200);
    await cc.click(`#centre-body [data-act=lift][data-arg="${f}"]`);
    await sleep(500);
    ride.push(await cc.evaluate((f) => {
      const c = window.city;
      const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
      return { f, at: b.floorAt(c.player.feet), y: +(c.player.feet.y - 0.15).toFixed(1), want: +(f * 3.9).toFixed(1) };
    }, f));
  }
  check('the lift panel takes you to the floor you pick, up to the sixth', ride.every((r) => r.at === r.f && Math.abs(r.y - r.want) < 0.6), JSON.stringify(ride));
  await backToCity();

  // A guest inside a rebuilt building ends up on the pavement, not under a floor.
  const inside = await cc.evaluate(async () => {
    const c = window.city;
    const b = c.buildings.find((x) => x.store.id === 'tenant-N-11');
    const at = b.liftLobby(0);
    const s = b.spawn(at.x, at.y + 0.05, at.z, at.yaw);
    c.player.teleport(s.pos, s.yaw);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(500);
    const wasIn = b.floorAt(c.player.feet) === 0;
    await c.backend.asUser('tall-founder').chooseBuildingType('N-11', 'brick-2');
    await c.refreshAll();
    await wait(1500);
    const nb = c.buildings.find((x) => x.store.id === 'tenant-N-11');
    return { wasIn, nowIn: nb?.floorAt(c.player.feet), y: +c.player.feet.y.toFixed(2), type: nb?.type?.id };
  });
  check('a guest inside a rebuilt building is put on the pavement in front of it', inside.wasIn && inside.type === 'brick-2' && inside.nowIn === null && inside.y > 0 && inside.y < 0.5, JSON.stringify(inside));

  // The last booking ends: the plot is the default again, and nothing invisible is left standing.
  const gone = await cc.evaluate(async () => {
    const c = window.city;
    await c.backend.asUser('tall-founder').endBooking();
    await c.refreshAll();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(1200);
    const p = c.plotById('N-11');
    const V = c.player.feet.constructor;
    // Stand where the building's front wall was and walk straight in.
    const door = new V(p.frontX - Math.sin(p.yaw) * 3 * -1, 0.3, p.frontZ);
    return { typeId: String(p.typeId), index: c.streamer.tenantIndex('N-11'), door: [door.x, door.z] };
  });
  check('when the last booking ends the type resets and the building is gone', gone.typeId === 'undefined' && gone.index === -1, JSON.stringify(gone));
  const walked = await cc.evaluate(async () => {
    const c = window.city;
    const p = c.plotById('N-11');
    const V = c.player.feet.constructor;
    const a = c.plan.plotArrival(p);
    c.player.teleport(new V(a.x, a.y + 0.1, a.z), a.yaw);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(600);
    const x0 = c.player.feet.x, z0 = c.player.feet.z;
    return { x0, z0, yaw: a.yaw };
  });
  await cc.keyboard.down('KeyW');
  await sleep(4500);
  await cc.keyboard.up('KeyW');
  const movedIn = await cc.evaluate((w) => Math.hypot(window.city.player.feet.x - w.x0, window.city.player.feet.z - w.z0), walked);
  check('no invisible walls remain where the building stood: you can walk 5 m straight in', movedIn > 5, movedIn.toFixed(1));

  // ---- Street map: junctions, a plot facing east or west, walking off a junction. ----
  const kinds = await cc.evaluate(() => window.city.plan.JUNCTIONS.reduce((m, j) => ((m[j.kind] = (m[j.kind] ?? 0) + 1), m), {}));
  check('the map has T-junctions and crossroads', kinds.T >= 9 && kinds.X >= 9, JSON.stringify(kinds));
  const ewPlot = await cc.evaluate(async () => {
    const p = window.city.plan.PLOTS.find((x) => !x.street && x.status === 'available' && Math.abs(Math.abs(x.yaw) - Math.PI / 2) < 1e-6);
    const u = window.city.backend.asUser('ew-founder');
    await u.registerStartup({ nameEn: 'Pubali Labs', nameBn: '', sector: 'tech', founder: 'Tania Akter', colour: '#8a5cf6', monogram: 'PL' });
    await u.bookSpace({ plotId: p.id, space: 'whole', months: 1, signedName: 'Tania Akter' });
    await window.city.refreshAll();
    window.city.goTo({ kind: 'plot', plot: window.city.plotById(p.id) });
    return p.id;
  });
  await sleep(1500);
  const ewFacing = await cc.evaluate((id) => {
    const c = window.city;
    const p = c.plotById(id);
    const b = c.buildings.find((x) => x.store.id === `tenant-${id}`);
    if (!b) return { built: false };
    const front = b.root.position.clone();
    const back = b.root.localToWorld(new front.constructor(0, 0, -16));
    const me = c.player.feet;
    const look = { x: -Math.sin(c.player.yaw), z: -Math.cos(c.player.yaw) };
    return {
      built: true,
      doorToStreet: Math.hypot(front.x - me.x, front.z - me.z) < Math.hypot(back.x - me.x, back.z - me.z),
      looksIn: (p.x - me.x) * look.x + (p.z - me.z) * look.z > 0,
      yaw: p.yaw,
    };
  }, ewPlot);
  check('a plot facing east or west can be booked; its door faces the street and you arrive looking at it', ewFacing.built && ewFacing.doorToStreet && ewFacing.looksIn, `${ewPlot} ${JSON.stringify(ewFacing)}`);
  const walkOff = await cc.evaluate(async () => {
    const c = window.city;
    const V = c.player.feet.constructor;
    const j = c.plan.JUNCTIONS.find((x) => x.kind === 'T' && Math.abs(x.x) < 380 && Math.abs(x.z) > 150 && Math.abs(x.z) < 380);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const arrive = async () => { for (let i = 0; i < 80 && c.player.autoWalking; i++) await wait(100); await wait(300); };
    c.player.teleport(new V(j.x, 0.2, j.z), 0);
    await wait(600);
    const road = c.player.feet.y;
    c.player.walkTo(new V(j.x + j.hx + 2, 0, j.z + j.hz + 2));
    await arrive();
    const corner = c.player.feet.y;
    const p = c.plan.PLOTS.find((x) => !x.street && x.status === 'available' && Math.abs(x.x) < 380 && Math.abs(x.z) < 380 && Math.abs(x.z) > 120);
    const a = c.plan.plotArrival(p);
    c.player.teleport(new V(a.x, a.y + 0.1, a.z), a.yaw);
    await wait(500);
    const pave = c.player.feet.y;
    c.player.walkTo(new V(p.x, 0, p.z));
    await arrive();
    return { road, corner, pave, pad: c.player.feet.y, at: `${j.x},${j.z} / ${p.id}` };
  });
  const nearY = (y, want) => Math.abs(y - want) < 0.2;
  check('walking off a junction onto the pavement and onto a plot never falls through', nearY(walkOff.road, 0) && nearY(walkOff.corner, 0.15) && nearY(walkOff.pave, 0.15) && nearY(walkOff.pad, 0.15), JSON.stringify(walkOff));

  const ccNames = await cc.evaluate(() => (window.city.analytics.save(), JSON.parse(localStorage.getItem('virtual-city-analytics-v1')).events.map((e) => e.n)));
  check('records register, coins_daily, book, buy and service_book', ['register', 'coins_daily', 'book', 'buy', 'service_book'].every((n) => ccNames.includes(n)), [...new Set(ccNames)].filter((n) => /reg|book|buy|coins/.test(n)).join(','));
  await cc.close();

  const off = await ctx.newPage();
  watch(off, 'offline-centre');
  await off.goto(city(), { waitUntil: 'load' });
  await ready(off);
  await off.click('#enter-btn');
  await sleep(300);
  await off.evaluate(() => window.city.openCentre('register'));
  check('without the database the counters say "offline"', /offline/i.test(await text(off, '#centre-body')));
  await off.evaluate(() => window.city.openCentre('statement'));
  check('offline: the Bank\'s counters say offline too', /offline/i.test(await text(off, '#centre-body')));
  await off.close();

  // ------------------------------------------------------------ deep links ---
  console.log('\nShared links');
  const link = await ctx.newPage();
  watch(link, 'link');
  await link.goto(city('&product=nord-tote'), { waitUntil: 'load' });
  await ready(link);
  await sleep(500);
  check('a product link opens that product', (await visible(link, '#inspector')) && /Tote/.test(await text(link, '#insp-name')));
  await link.goto(city('&product=does-not-exist'), { waitUntil: 'load' });
  await ready(link);
  check('an unknown product link falls back to the menu', (await visible(link, '#menu')) && !(await visible(link, '#inspector')));
  await link.close();

  // --------------------------------------------------------- real models ---
  console.log('\nReal product models (.glb)');
  const glbPage = await ctx.newPage(); // no console-error watch: the missing-file test logs a 404 on purpose
  const glbErrors = [];
  glbPage.on('pageerror', (e) => glbErrors.push(e.message));
  const glbLog = [];
  glbPage.on('console', (m) => (m.type() === 'warning' || m.type() === 'error') && glbLog.push(m.text().slice(0, 200)));
  const glb = makeGlb();
  let glbRequests = 0;
  await glbPage.setBypassServiceWorker(true); // the worker would make the request itself, out of the test's reach
  await glbPage.setRequestInterception(true);
  glbPage.on('request', (r) => {
    if (r.url().endsWith('/models/test.glb')) {
      glbRequests += 1;
      r.respond({ status: 200, contentType: 'model/gltf-binary', body: glb });
    } else if (r.url().endsWith('/models/missing.glb')) r.respond({ status: 404, contentType: 'text/plain', body: 'no' });
    else r.continue();
  });
  await glbPage.goto(city(), { waitUntil: 'load' });
  await ready(glbPage);
  await glbPage.evaluate(() => {
    const [pulse, one] = ['volta-pulse', 'volta-one'].map((id) => window.city.streamer.building(0).displays.find((d) => d.product.id === id));
    pulse.product.modelUrl = '/models/test.glb';
    one.product.modelUrl = '/models/missing.glb';
    window.pulse = pulse;
    window.one = one;
    window.city.teleport('1'); // far from every product
  });
  await sleep(1200);
  check('nothing is downloaded while the visitor is far away', glbRequests === 0 && !(await glbPage.evaluate(() => window.pulse.model.userData.shared)));
  await glbPage.evaluate(() => window.city.teleport('2')); // a few metres from the display
  const swapped = await until(() => glbPage.evaluate(() => window.pulse.model.userData.shared === true), 15000);
  check('the model downloads when the visitor walks close', glbRequests === 1 && swapped, `requests=${glbRequests} ${glbLog.filter((l) => !/missing/.test(l)).join(' | ')}`);
  const info = await glbPage.evaluate(() => {
    const m = window.pulse.model.getObjectByProperty('isMesh', true);
    return { vertices: m?.geometry.attributes.position.count, shadows: m?.castShadow, pickable: !!window.pulse.model.userData.interactable || !!m?.userData.interactable };
  });
  check('it replaces the built-in shape and stays interactive', info.vertices === 8 && info.pickable, JSON.stringify(info));
  const fallback = await until(() => glbPage.evaluate(() => !window.one.model.userData.shared && window.one.modelState === 'failed'), 15000);
  check('a missing file keeps the built-in model', fallback);
  await glbPage.evaluate(() => window.pulse.interactable.activate()); // open its inspector (uses the downloaded model)
  await sleep(500);
  const inspectorOk = await visible(glbPage, '#inspector');
  await glbPage.keyboard.press('Escape');
  await sleep(300);
  check('the inspector shows and releases a downloaded model', inspectorOk && glbErrors.length === 0, glbErrors.join(' | '));
  await glbPage.close();

  // ---------------------------------------------------------------- touch ---
  await page.close(); // only one animated page at a time, so frame timing is not halved
  console.log('\nTouch controls (emulated phone)');
  const touch = await ctx.newPage();
  watch(touch, 'touch');
  await touch.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await touch.goto(city(), { waitUntil: 'load' });
  await ready(touch);
  check('menu says "Tap to enter"', /Tap/.test(await text(touch, '#enter-btn')));
  await touch.tap('#enter-btn');
  await sleep(500);
  check('touch controls appear', await visible(touch, '#touch-ui'));
  const t0 = await touch.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  const stick = await touch.$eval('#stick-base', (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const finger = await touch.touchscreen.touchStart(stick.x, stick.y);
  await finger.move(stick.x, stick.y - 45);
  const dist = (a) => touch.evaluate((a) => Math.hypot(window.city.player.feet.x - a.x, window.city.player.feet.z - a.z), a);
  await until(async () => (await dist(t0)) >= 1.2, 6000, 150);
  await finger.end();
  const t1 = await touch.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  check('the on-screen stick walks the visitor', Math.hypot(t1.x - t0.x, t1.z - t0.z) > 0.8, `${Math.hypot(t1.x - t0.x, t1.z - t0.z).toFixed(1)} m`);
  await touch.evaluate(() => window.city.player.look(0, -0.4));
  await sleep(300);
  const tapFrom = await touch.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  await touch.touchscreen.tap(700, 250); // lower right of the screen: the floor
  await until(async () => (await dist(tapFrom)) >= 1.2, 6000, 150);
  const tapTo = await touch.evaluate(() => ({ x: window.city.player.feet.x, z: window.city.player.feet.z }));
  check('tapping the floor walks there', Math.hypot(tapTo.x - tapFrom.x, tapTo.z - tapFrom.z) > 0.8, `${Math.hypot(tapTo.x - tapFrom.x, tapTo.z - tapFrom.z).toFixed(1)} m`);
  await touch.close();

  // ------------------------------------------------------------------ PWA ---
  if (prod) {
    console.log('\nInstallable app and offline');
    const pwa = await (await browser.createBrowserContext()).newPage();
    watch(pwa, 'pwa');
    await pwa.goto(city(), { waitUntil: 'load' });
    await ready(pwa);
    const man = await pwa.evaluate(async () => {
      const link = document.querySelector('link[rel=manifest]');
      const m = await (await fetch(link.href)).json();
      const icons = await Promise.all(m.icons.map(async (i) => (await fetch(i.src)).ok));
      return { name: m.name, display: m.display, icons };
    });
    check('has a web app manifest with working icons', man.name && man.icons.length >= 3 && man.icons.every(Boolean), man.display);
    await pwa.evaluate(() => navigator.serviceWorker.ready);
    check('the service worker is active', await pwa.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
    // The page hands the worker its files after load; wait until the physics chunk is cached.
    let cached = false;
    for (let i = 0; i < 40 && !cached; i++) {
      cached = await pwa.evaluate(async () => {
        for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) if (/rapier-.*\.js/.test(req.url)) return true;
        return false;
      });
      if (!cached) await sleep(500);
    }
    check('the physics chunk is cached for offline use', cached);
    await pwa.setOfflineMode(true);
    await pwa.reload({ waitUntil: 'load' });
    let offlineOk = true;
    try {
      await ready(pwa, 60000);
    } catch {
      offlineOk = false;
    }
    check('the city opens with no network', offlineOk);
    await pwa.setOfflineMode(false);
    await pwa.close();
  } else {
    console.log('\n(skipping installable-app checks: they need the production build)');
  }

  console.log('\nConsole');
  check('no console errors or exceptions anywhere', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  check('test run completed', false, String(err?.stack ?? err).split('\n').slice(0, 3).join(' '));
} finally {
  await browser.close();
  server?.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('Failed:\n' + failed.map((f) => `  - ${f.name}${f.detail ? ` (${f.detail})` : ''}`).join('\n'));
  process.exit(1);
}
