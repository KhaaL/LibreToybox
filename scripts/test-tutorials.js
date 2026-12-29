#!/usr/bin/env node
// Plays the ❓ tutorial of every game with a sped-up clock. The scenes must
// follow each other by themselves, play once, and stop on the last picture.
// Replay starts over, and ✕ closes. Number Pyramid ends in its practice puzzle.
// Dev-only, and it finds Chrome the same way as test-layout.js.
'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

const root = path.join(__dirname, '..');
const problems = [];

async function check(browser, dir, reducedMotion) {
  const ok = (good, what) => { if (!good) problems.push(`${dir} (motion: ${reducedMotion}): ${what}`); };
  const context = await browser.newContext({ viewport: { width: 412, height: 800 }, reducedMotion });
  const page = await context.newPage();
  page.on('pageerror', (e) => ok(false, e.message));
  await page.clock.install();
  await page.goto(pathToFileURL(path.join(root, dir, 'index.html')).href);
  await page.clock.runFor(1000);

  const open = () => page.locator('#tutorial-overlay.show').count();
  const look = () => page.evaluate(() => ({
    scene: [...document.querySelectorAll('#tut-dots span')].findIndex((d) => d.classList.contains('on')),
    stage: document.getElementById('tut-stage').innerHTML
  }));
  // Runs until nothing has changed for 5 seconds, and returns the scenes seen.
  const watch = async () => {
    const seen = [];
    let last = '', still = 0;
    for (let i = 0; i < 400 && still < 20 && await open(); i++) {
      const now = await look();
      if (seen[seen.length - 1] !== now.scene) seen.push(now.scene);
      still = now.stage === last ? still + 1 : 0;
      last = now.stage;
      await page.clock.runFor(250);
    }
    ok(still >= 20 || !await open(), 'it never ends');
    return seen.join();
  };

  const practice = dir === 'number-pyramid';
  const scenes = await page.evaluate(() => window.eval('typeof TUTORIAL === "undefined" ? 2 : TUTORIAL.length'));
  const all = [...Array(scenes).keys()].join();
  await page.click('#tutorial-btn');
  ok(await page.locator('#tutorial-overlay button').count() === 2, 'it should have two buttons');
  ok(await watch() === all, 'the scenes did not play once, in order');
  if (practice) {
    ok(!await open() && await page.evaluate(() => window.eval('!!App.paused')), 'the practice puzzle did not start');
    await page.click('#tutorial-btn');   // ✕ while practising
    await page.click('#tutorial-btn');
    await page.clock.runFor(7000);
  }
  ok((await look()).scene === (practice ? 1 : scenes - 1), 'it did not stay on the last scene');
  await page.click('#tut-replay');
  await page.clock.runFor(100);
  ok((await look()).scene === 0, 'replay did not start over');
  ok(await watch() === all, 'the replay did not play once, in order');

  if (practice) await page.click('#tutorial-btn');
  else await page.click('#close-tutorial');
  await page.click('#tutorial-btn');
  await page.clock.runFor(2000);
  await page.click('#close-tutorial');
  await page.clock.runFor(20000);
  ok(!await open(), '✕ did not close it');
  if (practice) ok(await page.evaluate(() => window.eval('!App.paused')), 'the practice puzzle started after ✕');
  await context.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  const games = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'index.html')));
  await Promise.all(games.flatMap((dir) => ['no-preference', 'reduce'].map((motion) => check(browser, dir, motion))));
  await browser.close();
  problems.sort().forEach((p) => console.error(p));
  if (problems.length) process.exit(1);
  console.log(`Tutorials OK in ${games.length} games.`);
})().catch((e) => { console.error(e); process.exit(1); });
