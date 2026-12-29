#!/usr/bin/env node
// Holds that remove something, as a hold clears a square in Mini-Sudoku:
// a placed piece in Fit It! and Path Home, a line in Pair Up!, and the
// drawing under Fold & Draw's 🗑️. Taps, drags and a new game must not
// be caught by them.
// Dev-only, and it finds Chrome the same way as test-layout.js.
'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const HOLD = 2000;
const problems = [];

// Opens a game, with a finger or a mouse to press it with.
async function open(browser, dir, level, touch) {
  const at = `${dir} ${level} ${touch ? 'touch' : 'mouse'}`;
  const ok = (good, what) => { if (!good) problems.push(`${at}: ${what}`); };
  const context = await browser.newContext({ viewport: { width: 412, height: 800 }, hasTouch: touch });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${at}: ${e.message}`));
  await page.goto(pathToFileURL(path.join(__dirname, '..', dir, 'index.html')).href);
  const app = (code) => page.evaluate((c) => window.eval(c), code);
  const cdp = await context.newCDPSession(page);
  const send = async (type, x, y) => {
    if (touch) {
      const name = { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type];
      await cdp.send('Input.dispatchTouchEvent', { type: name, touchPoints: type === 'up' ? [] : [{ x, y }] });
    } else if (type === 'move') await page.mouse.move(x, y);
    else if (type === 'down') { await page.mouse.move(x, y); await page.mouse.down(); }
    else await page.mouse.up();
  };
  const rings = () => page.locator('.hold-ring').count();
  const shoot = async () => { if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, `hold-${dir}-${level}.png`) }); };
  return { ok, context, page, app, send, rings, shoot };
}

async function pieces(browser, dir, level, touch) {
  const { ok, context, page, app, send, rings, shoot } = await open(browser, dir, level, touch);
  ok(await app('PieceDrag.HOLD_MS') === 500, 'the hold is not 500 ms');
  // A longer hold here, so a busy machine can't turn a tap into a hold.
  await app(`PieceDrag.HOLD_MS = ${HOLD}; 0`);
  // An easy Path Home can have one tile, and a won board ignores holds.
  await app('App.checkWin = () => {}; 0');
  await app(`App.size = '${level}'; App.newGame(); 0`);
  await page.waitForTimeout(900);

  // Puts piece 0 at the first spot it fits, and returns the middle of one of its squares.
  const place = async () => app(`(() => {
    const p = App.pieces[0];
    if (!p.placed) for (let r = 0; r < App.N && !p.placed; r++) for (let c = 0; c < App.N && !p.placed; c++)
      if (App.fits(p, r, c)) PieceDrag.place(p, r, c, 'drop');
    const q = p.cells[0], b = App.board.getBoundingClientRect(), s = b.width / App.N;
    return { x: b.left + (p.placed.c + q.c + .5) * s, y: b.top + (p.placed.r + q.r + .5) * s, s };
  })()`);
  const placed = () => app('!!App.pieces[0].placed');

  let s = await place();
  await page.waitForTimeout(300);
  await send('down', s.x, s.y);
  await page.waitForTimeout(250);
  ok(await rings() === 1, 'no ring while held');
  ok(await placed(), 'removed too early');
  await shoot();
  await page.waitForTimeout(HOLD);
  ok(!await placed(), 'a hold did not remove the piece');
  ok(await rings() === 0, 'the ring stayed');
  await page.waitForTimeout(400);
  await send('move', s.x + 60, s.y);
  await send('up');
  ok(await app('App.pieces[0].el.parentNode === App.pieces[0].slotEl && !PieceDrag.drag'), 'the piece is not in its slot');

  s = await place();
  await page.waitForTimeout(300);
  await send('down', s.x, s.y);
  await page.waitForTimeout(60);
  await send('up');
  await page.waitForTimeout(HOLD + 200);
  ok(await placed() && await rings() === 0, 'a tap removed the piece');

  s = await place();
  await send('down', s.x, s.y);
  await send('move', s.x + 14, s.y);
  ok(await rings() === 0, 'the ring stayed during a drag');
  await page.waitForTimeout(HOLD + 200);
  ok(await app('!!(PieceDrag.drag && PieceDrag.drag.moved)'), 'a hold ended a drag');
  await send('up');
  await page.waitForTimeout(400);

  s = await place();
  await send('down', s.x, s.y);
  await page.waitForTimeout(100);
  await app('App.newGame(); 0');
  await page.waitForTimeout(HOLD);
  await send('up');
  ok(await rings() === 0, 'the ring outlived the game');

  // A tray piece stays where it is.
  const box = await page.locator('.slot').first().boundingBox();
  await send('down', box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(300);
  ok(await rings() === 0, 'a tray piece got a ring');
  await send('up');

  await place();
  await app('App.pieces[0].el.focus(); 0');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(400);
  ok(!await placed(), 'Delete did not remove the piece');
  await context.close();
}

// Pair Up!
async function lines(browser, level, touch) {
  const { ok, context, page, app, send, rings, shoot } = await open(browser, 'pair-up', level, touch);
  ok(await app('App.HOLD_MS') === 500, 'the hold is not 500 ms');
  await app(`App.HOLD_MS = ${HOLD}; App.size = '${level}'; App.newGame(); 0`);
  await page.waitForTimeout(900);
  const line = () => app('App.lines[0].length');
  // Draws line 0 but for its last square, and returns the middle of its squares.
  const draw = () => app(`(() => {
    const path = App.pairs[0].path, b = App.board.getBoundingClientRect(), s = b.width / App.n;
    App.lines = App.lines.map((l, i) => i ? l : path.slice(0, -1).length > 1 ? path.slice(0, -1) : path);
    App.render();
    return path.map(x => ({ x: b.left + (x % App.n + .5) * s, y: b.top + (Math.floor(x / App.n) + .5) * s }));
  })()`);

  // On the line, on its figure and on the twin the line has not reached.
  const all = await draw();
  for (const s of [all[1], all[0], all[all.length - 1]]) {
    await draw();
    await send('down', s.x, s.y);
    await page.waitForTimeout(250);
    ok(await rings() === 1, 'no ring while held');
    ok(await line() > 1, 'removed too early');
    await shoot();
    await page.waitForTimeout(HOLD);
    ok(await line() === 0 && await rings() === 0, 'a hold did not remove the line');
    await send('move', s.x + 60, s.y);
    await send('up');
    ok(await line() === 0 && await app('!App.drag'), 'the finger still held the line');
    await send('down', s.x, s.y);
    ok(await rings() === 0, 'a square without a line got a ring');
    await send('up');

    await draw();
    const full = await line();
    await send('down', s.x, s.y);
    await page.waitForTimeout(60);
    await send('up');
    await page.waitForTimeout(HOLD + 200);
    ok(await line() === full && await rings() === 0, 'a tap removed the line');

    await send('down', s.x, s.y);
    await send('move', s.x + 14, s.y);
    ok(await rings() === 0, 'the ring stayed after a move');
    await page.waitForTimeout(HOLD + 200);
    ok(await line() === full, 'a moved finger removed the line');
    await send('up');
  }

  // A line brought back to its figure leaves nothing to hold.
  await app('App.lines = App.lines.map(() => []); App.render(); 0');
  await send('down', all[0].x, all[0].y);
  await send('move', all[1].x, all[1].y);
  ok(await line() === 2, 'the figure was not pulled');
  await send('move', all[0].x, all[0].y);
  await send('up');
  ok(await line() === 0, 'a line of one square was left');

  await draw();
  await send('down', all[1].x, all[1].y);
  await page.waitForTimeout(100);
  await app('App.newGame(); 0');
  await page.waitForTimeout(HOLD);
  await send('up');
  ok(await rings() === 0, 'the ring outlived the game');
  await context.close();
}

// Fold & Draw's 🗑️. Its hold is a fixed 500 ms, so a tap here is as short as can be.
async function bin(browser, touch) {
  const { ok, context, page, app, send, shoot } = await open(browser, 'exquisite-corpse', 'bin', touch);
  const strokes = () => app('App.strokes.length');
  await app("App.strokes = [{ color: '#000', size: 14, points: [{ x: .2, y: .1 }, { x: .8, y: .1 }] }]; App.redrawCanvas(); 0");
  const box = await page.locator('#clear-btn').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.evaluate(() => {
    const btn = document.getElementById('clear-btn');
    for (const type of ['pointerdown', 'pointerup', 'click']) btn.dispatchEvent(new PointerEvent(type, { bubbles: true }));
  });
  await page.waitForTimeout(800);
  ok(await strokes() === 1, 'a tap cleared the drawing');
  await send('down', x, y);
  await page.waitForTimeout(250);
  await shoot();
  await page.waitForTimeout(800);
  ok(await strokes() === 0, 'a hold did not clear the drawing');
  await send('up');
  await context.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  const runs = [];
  for (const dir of ['shape-fit', 'through-the-woods'])
    for (const level of ['easy', 'medium', 'hard']) for (const touch of [true, false]) runs.push(pieces(browser, dir, level, touch));
  for (const touch of [true, false]) {
    for (const level of ['easy', 'medium', 'hard']) runs.push(lines(browser, level, touch));
    runs.push(bin(browser, touch));
  }
  await Promise.all(runs);
  await browser.close();
  problems.sort().forEach((p) => console.error(p));
  if (problems.length) process.exit(1);
  console.log('Hold to remove OK in Fit It!, Path Home, Pair Up! and Fold & Draw.');
})().catch((e) => { console.error(e); process.exit(1); });
