#!/usr/bin/env node
// Opens every game in Chrome, at each level and several screen sizes, and
// fails if the page can scroll, or if the board or paper is under 120 px. A game that scrolls hides its controls, and a
// drag on the board can't bring them back. Dev-only: the games ship without
// dependencies. CI uses the runner's own Chrome. Anywhere else, set
// CHROME_PATH or let playwright-core find the browser Playwright installed.
'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..');
const SCREENS = [[320, 568], [375, 553], [375, 667], [390, 844], [568, 320], [667, 375], [844, 390], [768, 1024], [1024, 768]];
const DEALS = 12;   // boards per level, because Math fun's height depends on the numbers

const games = fs.readdirSync(ROOT).filter((d) => fs.existsSync(path.join(ROOT, d, 'index.html')));
const problems = [];

async function check(browser, game, [width, height]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const at = `${game} ${width}x${height}`;
  page.on('pageerror', (e) => problems.push(`${at}: ${e.message}`));
  // Same boards on every run, so a failure can be repeated.
  await page.addInitScript(() => {
    let a = 7;
    Math.random = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.goto(pathToFileURL(path.join(ROOT, game, 'index.html')).href);
  const levels = await page.$$eval('.size-btn[data-size]', (els) => els.map((e) => e.dataset.size));
  for (const level of levels.length ? levels : [null]) {
    const over = await page.evaluate(([size, deals]) => {
      /* global App */
      const root = document.documentElement;
      let x = 0, y = 0, board = Infinity;
      if (size) App.size = size;
      for (let i = 0; i < deals; i++) {
        App.newGame();
        // Reading a size makes the browser lay the page out first.
        x = Math.max(x, root.scrollWidth - innerWidth);
        y = Math.max(y, root.scrollHeight - innerHeight);
        const el = document.querySelector('#board, #grid, #canvas-wrap');
        if (el) board = Math.min(board, el.offsetWidth, el.offsetHeight);
      }
      return { x, y, small: board < 120 ? board : null };
    }, [level, DEALS]);
    if (over.x > 0 || over.y > 0) problems.push(`${at} ${level || ''}: ${over.x}px too wide, ${over.y}px too tall`);
    if (over.small !== null) problems.push(`${at} ${level || ''}: the board is only ${over.small}px`);
  }
  await page.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  await Promise.all(games.map(async (game) => {
    for (const screen of SCREENS) await check(browser, game, screen);
  }));
  await browser.close();
  problems.forEach((p) => console.error(p));
  if (problems.length) process.exit(1);
  console.log(`Layout OK: ${games.length} games on ${SCREENS.length} screen sizes, no page scrolls.`);
})().catch((e) => { console.error(e); process.exit(1); });
