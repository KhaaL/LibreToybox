#!/usr/bin/env node
// Types numbers in Number Pyramid. The last expected digit must bring the
// answer at once, without ✓, and a number that is too short is judged when the
// child leaves the block. A wrong number empties its block after the shake, and
// after 💡 a digit goes to the block with the "?". Dev-only, and it finds Chrome like test-layout.js.
'use strict';

const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CI && !process.env.CHROME_PATH ? 'chrome' : undefined
  });
  const page = await browser.newPage({ viewport: { width: 412, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, '..', 'number-pyramid/index.html')).href + '#seed=42&level=hard');
  await page.waitForTimeout(1200);

  const open = await page.evaluate(() => window.eval(`App.solution.flatMap((row, r) =>
    row.flatMap((v, c) => App.clues[r][c] ? [] : [{ r, c, v }]))`));
  const at = ({ r, c }) => page.locator(`.block[data-r="${r}"][data-c="${c}"]`);
  const type = async (n) => { for (const d of String(n)) await page.click(`.key[data-key="${d}"]`); };
  const state = async (b) => {
    const cls = (await at(b).getAttribute('class')).split(' ');
    return ['selected', 'wrong', 'right'].filter((c) => cls.includes(c)).join(' ');
  };
  const number = (b) => at(b).locator('.num').textContent();
  const ringed = () => page.locator('.key.ready').count();
  const two = open.find((b) => b.v > 9 && b.v < 99), other = open.find((b) => b !== two);

  // The first digit of two says nothing yet, the second one does.
  await at(two).click();
  await type(String(two.v)[0]);
  assert.equal(await state(two), 'selected', 'judged too early');
  await type((two.v + 1) % 10);
  assert.equal(await state(two), 'selected wrong', 'a wrong number');
  await type(two.v);
  assert.equal(await state(two), 'right', 'the next digits replace a wrong number, and a right one lets go');

  // A wrong number leaves by itself, and the block stays chosen.
  await at(two).click();
  await type((two.v + 1) % 100 || 98);
  assert.equal(await state(two), 'selected wrong');
  await page.waitForTimeout(900);
  assert.equal(await state(two), 'selected', 'the wrong mark stays');
  assert.equal(await number(two), '', 'the wrong number stays');
  // A new number typed before that is left alone.
  await type((two.v + 1) % 100 || 98);
  await type(String(two.v)[0]);
  await page.waitForTimeout(900);
  assert.equal(await number(two), String(two.v)[0], 'a new number was emptied');
  await at(two).click();

  // Too short: judged on leaving the block.
  await at(two).click();
  await type(String(two.v)[0]);
  await at(other).click();
  assert.equal(await state(two), 'wrong', 'a short number was not judged');
  assert.equal(await state(other), 'selected');
  await at(two).click();
  await page.click('.key[data-key="back"]');
  assert.equal(await state(two), 'selected', '⌫ takes the mark away');

  // A half typed number is gone when the own puzzle comes back from practice.
  await type(String(two.v)[0]);
  await page.evaluate(() => window.eval('App.startPractice(); App.endPractice()'));
  assert.equal(await state(two), '');
  assert.equal(await number(two), '', 'a half typed number came back from practice');

  // 💡 takes over from the chosen block, and digits go to the "?".
  const { target, value } = await page.evaluate(() => window.eval('Pyramid.nextStep(App.values)'));
  const asked = { r: target[0], c: target[1], v: value };
  await at(open.find((b) => b.r !== asked.r || b.c !== asked.c)).click();
  await page.click('#help-btn');
  assert.equal(await page.locator('.block.selected').count(), 0, '💡 keeps another block chosen');
  assert.ok(await at(asked).evaluate((b) => b.classList.contains('hint-target')));
  await type(asked.v);
  assert.equal(await number(asked), String(asked.v), 'the digits did not go to the "?"');
  assert.equal(await page.locator('.block.hint').count(), 0, 'the hint stays');

  // A full board with a short number asks for ✓. The last right digit wins.
  for (const b of open) if (b !== two && !(await number(b))) { await at(b).click(); await type(b.v); }
  assert.equal(await ringed(), 0, '✓ asks although every number is judged');
  await at(two).click();
  await type(String(two.v)[0]);
  assert.equal(await ringed(), 1, '✓ does not ask');
  await page.click('.key[data-key="ok"]');
  assert.equal(await state(two), 'wrong', '✓ does not judge');
  await at(two).click();
  await type(two.v);
  assert.ok(await page.evaluate(() => window.eval('App.won')), 'the last right digit does not win');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('Number Pyramid answers at once.');
})().catch((e) => { console.error(e); process.exit(1); });
