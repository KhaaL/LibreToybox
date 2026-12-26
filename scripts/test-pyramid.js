#!/usr/bin/env node
// Tests Number Pyramid's solver and generator. The game is one self-contained
// index.html, so this pulls the DOM-free block between the pyramid-logic
// markers out of the page and runs it in Node. Dependency-free.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PER_LEVEL = 1000;
const html = fs.readFileSync(path.join(__dirname, '..', 'number-pyramid', 'index.html'), 'utf8');
const block = /\/\* ===== pyramid-logic =====[\s\S]*?\/\* ===== end pyramid-logic ===== \*\//.exec(html);
assert(block, 'pyramid-logic block not found in number-pyramid/index.html');
const { CONFIG, Pyramid } = vm.runInThisContext(`(() => { ${block[0]}\nreturn { CONFIG, Pyramid }; })()`);

// The spec for the practice puzzle and the three levels, written out here so a config edit that
// drifts from it fails.
const SPEC = {
  practice: { rows: 3, max: 5,  clues: 3, subs: [0, 0] },   // tutorial
  easy:     { rows: 4, max: 6,  clues: 5, subs: [1, 2] },
  medium:   { rows: 5, max: 10, clues: 6, subs: [2, 3] },
  hard:     { rows: 6, max: 20, clues: 6, subs: [3, 5] }
};
const LEVELS = { practice: CONFIG.practice, ...CONFIG.sizes };
assert.deepStrictEqual(Object.keys(LEVELS), Object.keys(SPEC));

function checkPuzzle(size, p, label) {
  const spec = SPEC[size];
  assert.strictEqual(p.solution.length, spec.rows, `${label}: rows`);
  p.solution.forEach((row, r) => {
    assert.strictEqual(row.length, spec.rows - r, `${label}: row ${r} length`);
    row.forEach((v, c) => {
      assert(Number.isInteger(v) && v > 0, `${label}: ${v} is not a positive whole number`);
      if (r === 0) assert(v <= spec.max, `${label}: bottom value ${v} over ${spec.max}`);
      else assert.strictEqual(v, p.solution[r - 1][c] + p.solution[r - 1][c + 1], `${label}: sum rule`);
      const clue = p.clues[r][c];
      assert(clue === 0 || clue === v, `${label}: clue differs from the solution`);
    });
  });
  const clues = p.clues.flat().filter(Boolean).length;
  assert.strictEqual(clues, spec.clues, `${label}: clue count`);

  // Replays the recorded steps, checking each is legal and that no
  // subtraction was used while an addition was open.
  const s = Pyramid.solve(p.clues);
  assert(s.solved, `${label}: not solvable`);
  assert.deepStrictEqual(s.rows, p.solution, `${label}: solver result`);
  const g = p.clues.map(row => row.slice());
  let subs = 0;
  for (const step of s.steps) {
    const open = g.some((row, r) => r > 0 && row.some((v, c) => !v && g[r - 1][c] && g[r - 1][c + 1]));
    if (step.op === '+') assert.strictEqual(step.value, step.a + step.b);
    else {
      subs++;
      assert(!open, `${label}: subtraction used while an addition was open`);
      assert.strictEqual(step.value, step.a - step.b);
    }
    const [r, c] = step.target;
    assert.strictEqual(g[r][c], 0, `${label}: step fills a known block`);
    for (const [kr, kc] of step.cells) if (kr !== r || kc !== c) assert(g[kr][kc] > 0, `${label}: step reads a blank`);
    g[r][c] = step.value;
  }
  assert.strictEqual(subs, s.subtractions);
  assert(subs >= spec.subs[0] && subs <= spec.subs[1], `${label}: ${subs} subtractions`);
}

for (const size of Object.keys(SPEC)) {
  let fallbacks = 0;
  const seen = new Set();
  for (let seed = 1; seed <= PER_LEVEL; seed++) {
    const p = Pyramid.generate(LEVELS[size], seed);
    checkPuzzle(size, p, `${size} seed ${seed}`);
    if (p.fallback) fallbacks++;
    seen.add(JSON.stringify(p.clues));
  }
  assert.strictEqual(fallbacks, 0, `${size}: ${fallbacks} seeds hit the fallback`);
  if (size === 'practice') {
    assert(Pyramid.generate(LEVELS[size], 1).clues[0].every(Boolean), 'practice: clues are the bottom row');
  }
  assert.deepStrictEqual(Pyramid.generate(LEVELS[size], 42), Pyramid.generate(LEVELS[size], 42), `${size}: same seed, same puzzle`);
  const stored = Pyramid.generate(LEVELS[size], 1, 0);
  assert(stored.fallback);
  checkPuzzle(size, stored, `${size} fallback`);
  console.log(`${size}: ${PER_LEVEL} puzzles OK, ${seen.size} different`);
}

// The 6-row reference puzzle (also Hard's fallback): solvable with exactly 4 subtractions.
const ref = Pyramid.solve([
  [20, 0, 14, 0, 0, 20], [35, 0, 0, 20, 0], [0, 0, 0, 49], [0, 0, 0], [0, 0], [0]
]);
assert(ref.solved);
assert.deepStrictEqual(ref.rows, [
  [20, 15, 14, 11, 9, 20], [35, 29, 25, 20, 29], [64, 54, 45, 49], [118, 99, 94], [217, 193], [410]
]);
assert.strictEqual(ref.subtractions, 4);
console.log('reference puzzle: OK, 4 subtractions');

// Unique, but only algebra finds it (1 + 2x + 3 = 10): the solver must not finish.
assert.strictEqual(Pyramid.solve([[1, 0, 3], [0, 0], [10]]).solved, false);
// Clues that force a non-positive block are rejected.
assert.strictEqual(Pyramid.solve([[5, 0], [4]]).solved, false);
console.log('algebra-only and contradictory puzzles: rejected');
