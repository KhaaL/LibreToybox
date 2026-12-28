#!/usr/bin/env node
// Fit It! and Path Home: a hold on a placed piece fills a ring and puts the
// piece back in the tray, as a hold clears a square in Mini-Sudoku. A tap, a
// drag, a tray piece and a new game must not be caught by it.
// Dev-only, and it finds Chrome the same way as test-layout.js.
'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const HOLD = 2000;
const problems = [];

async function check(browser, dir, level, touch) {
  const at = `${dir} ${level} ${touch ? 'touch' : 'mouse'}`;
  const ok = (good, what) => { if (!good) problems.push(`${at}: ${what}`); };
  const context = await browser.newContext({ viewport: { width: 412, height: 800 }, hasTouch: touch });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${at}: ${e.message}`));
  await page.goto(pathToFileURL(path.join(__dirname, '..', dir, 'index.html')).href);
  const app = (code) => page.evaluate((c) => window.eval(c), code);
  ok(await app('PieceDrag.HOLD_MS') === 500, 'the hold is not 500 ms');
  // A longer hold here, so a busy machine can't turn a tap into a hold.
  await app(`PieceDrag.HOLD_MS = ${HOLD}; 0`);
  await app(`App.size = '${level}'; App.newGame(); 0`);
  await page.waitForTimeout(900);

  const cdp = await context.newCDPSession(page);
  const send = async (type, x, y) => {
    if (touch) {
      const name = { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type];
      await cdp.send('Input.dispatchTouchEvent', { type: name, touchPoints: type === 'up' ? [] : [{ x, y }] });
    } else if (type === 'move') await page.mouse.move(x, y);
    else if (type === 'down') { await page.mouse.move(x, y); await page.mouse.down(); }
    else await page.mouse.up();
  };
  // Puts piece 0 at the first spot it fits, and returns the middle of one of its squares.
  const place = async () => app(`(() => {
    const p = App.pieces[0];
    if (!p.placed) for (let r = 0; r < App.N && !p.placed; r++) for (let c = 0; c < App.N && !p.placed; c++)
      if (App.fits(p, r, c)) PieceDrag.place(p, r, c, 'drop');
    const q = p.cells[0], b = App.board.getBoundingClientRect(), s = b.width / App.N;
    return { x: b.left + (p.placed.c + q.c + .5) * s, y: b.top + (p.placed.r + q.r + .5) * s, s };
  })()`);
  const placed = () => app('!!App.pieces[0].placed');
  const rings = () => page.locator('.hold-ring').count();

  let s = await place();
  await page.waitForTimeout(300);
  await send('down', s.x, s.y);
  await page.waitForTimeout(250);
  ok(await rings() === 1, 'no ring while held');
  ok(await placed(), 'removed too early');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, `hold-${dir}-${level}.png`) });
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

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  const runs = [];
  for (const dir of ['shape-fit', 'through-the-woods'])
    for (const level of ['easy', 'medium', 'hard']) for (const touch of [true, false]) runs.push(check(browser, dir, level, touch));
  await Promise.all(runs);
  await browser.close();
  problems.sort().forEach((p) => console.error(p));
  if (problems.length) process.exit(1);
  console.log('Hold to remove OK in Fit It! and Path Home.');
})().catch((e) => { console.error(e); process.exit(1); });
