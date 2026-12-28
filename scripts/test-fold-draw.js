#!/usr/bin/env node
// Fold & Draw: pulls one line down each of the three sections, as far as the
// paper lets it, and checks the finished picture. A blank row between the
// first and the last ink means that part of a section could not be reached.
// Dev-only, and it finds Chrome the same way as test-layout.js.
'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const PAGE = pathToFileURL(path.join(__dirname, '..', 'exquisite-corpse', 'index.html')).href;
const SCREENS = [[1920, 1200], [1280, 800], [960, 600], [1200, 1920], [600, 960], [375, 667], [844, 390]];
const problems = [];

async function draw(browser, [width, height], mode, turn) {
  const page = await browser.newPage({ viewport: { width, height } });
  const at = `${width}x${height} ${mode}${turn ? ', turned after section 1' : ''}`;
  page.on('pageerror', (e) => problems.push(`${at}: ${e.message}`));
  await page.goto(PAGE);
  await page.evaluate((m) => window.eval('App').setCanvasMode(m), mode);
  if (process.env.TRY) await page.evaluate(process.env.TRY);   // for isolating a cause by hand
  for (let section = 0; section < 3; section++) {
    const box = await page.locator('#canvas-wrap').boundingBox();
    const x = box.x + box.width / 2;
    // Two strokes from the middle, because one stroke that turns back is
    // smoothed and stays short of the edge.
    for (const edge of [box.y + 1, box.y + box.height - 1]) {
      await page.mouse.move(x, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, edge, { steps: 8 });
      await page.mouse.up();
    }
    // The line on the paper must reach the section's last row as well, since
    // that is what the next player joins onto.
    const reaches = await page.evaluate(() => {
      const app = window.eval('App');
      const y = Math.round(app.toCanvasY(app.activeSectionBotN())) - 5;
      return app.ctx.getImageData(0, y, app.canvas.width, 1).data.some((v, i) => i % 4 === 3 && v > 250);
    });
    if (!reaches) problems.push(`${at}: the line in section ${section + 1} stops short on the paper`);
    await page.evaluate(() => window.eval('App').doneTapped());
    await page.waitForTimeout(section < 2 ? 520 : 200);
    if (turn && section === 0) {
      await page.setViewportSize({ width: height, height: width });
      await page.waitForTimeout(100);
    }
  }
  const { gaps, rows } = await page.evaluate(() => {
    const art = window.eval('App').artworkCanvas;
    const { data } = art.getContext('2d').getImageData(0, 0, art.width, art.height);
    const ink = [];
    for (let y = 0; y < art.height; y++) {
      let any = false;
      for (let x = 0; x < art.width && !any; x++) any = data[(y * art.width + x) * 4 + 3] > 250;
      ink.push(any);
    }
    const gaps = [];
    for (let y = 0; y < ink.length; y++) {
      if (ink[y]) continue;
      const from = y;
      while (y < ink.length && !ink[y]) y++;
      gaps.push([from, y - from]);
    }
    return { gaps, rows: art.height };
  });
  // A few px at the very top and bottom are the border and the pen's distance from it.
  const bad = gaps.filter(([from, n]) => n > ((from === 0 || from + n === rows) ? 4 : 0));
  if (bad.length) problems.push(`${at}: blank ${bad.map(([from, n]) => `${n}px at row ${from} of ${rows}`).join(', ')}`);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  await Promise.all(SCREENS.map(async (screen) => {
    for (const mode of ['tall', 'wide']) await draw(browser, screen, mode, false);
    await draw(browser, screen, 'tall', true);
  }));
  await browser.close();
  problems.sort().forEach((p) => console.error(p));
  if (problems.length) process.exit(1);
  console.log(`Fold & Draw OK: no gaps between sections on ${SCREENS.length} screen sizes.`);
})().catch((e) => { console.error(e); process.exit(1); });
