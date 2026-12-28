#!/usr/bin/env node
// Tests Pair Up!'s generator. Like test-pyramid.js, it runs the DOM-free
// block between the pairs-logic markers of the page in Node. Dependency-free.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PER_LEVEL = 500;
const html = fs.readFileSync(path.join(__dirname, '..', 'pair-up', 'index.html'), 'utf8');
const block = /\/\* ===== pairs-logic =====[\s\S]*?\/\* ===== end pairs-logic ===== \*\//.exec(html);
assert(block, 'pairs-logic block not found in pair-up/index.html');
const { CONFIG, Pairs } = vm.runInThisContext(`(() => { ${block[0]}\nreturn { CONFIG, Pairs }; })()`);

// Written out here so a config edit that drifts from the spec fails.
const SPEC = {
  easy:   { n: 4, pairs: [3, 3], detours: [0, 1] },
  medium: { n: 5, pairs: [4, 5], detours: [1, 2] },
  hard:   { n: 6, pairs: [5, 6], detours: [3, 6] }
};
assert.deepStrictEqual(CONFIG.sizes, SPEC);

// The solver itself: two pairs that must cross, one way, and several ways.
assert.strictEqual(Pairs.count(2, [[0, 3], [1, 2]]), 0, 'crossing pairs');
assert.strictEqual(Pairs.count(2, [[0, 1], [2, 3]]), 1, 'two rows');
assert.strictEqual(Pairs.count(2, [[0, 3]]), 2, 'two ways round');

for (const [size, { n, pairs, detours }] of Object.entries(SPEC)) {
  const seen = new Set();
  let slowest = 0;
  for (let seed = 1; seed <= PER_LEVEL; seed++) {
    const label = `${size} seed ${seed}`, start = performance.now();
    const p = Pairs.generate(CONFIG.sizes[size], seed);
    slowest = Math.max(slowest, performance.now() - start);
    assert(!p.fallback, `${label}: hit the fallback`);
    assert(p.paths.length >= pairs[0] && p.paths.length <= pairs[1], `${label}: ${p.paths.length} pairs`);
    // The paths cover every cell exactly once, one side step at a time.
    assert.deepStrictEqual(p.paths.flat().sort((a, b) => a - b), [...Array(n * n).keys()], `${label}: cover`);
    for (const line of p.paths) {
      assert(line.length >= CONFIG.minPath, `${label}: short path`);
      for (let i = 1; i < line.length; i++) {
        const dr = Math.abs(Math.floor(line[i] / n) - Math.floor(line[i - 1] / n)), dc = Math.abs(line[i] % n - line[i - 1] % n);
        assert.strictEqual(dr + dc, 1, `${label}: jump in a path`);
      }
    }
    const d = Pairs.detours(n, p.paths);
    assert(d >= detours[0] && d <= detours[1], `${label}: ${d} detours`);
    assert.strictEqual(Pairs.count(n, Pairs.ends(p.paths).reverse(), 2, 1e8), 1, `${label}: not exactly one solution`);
    seen.add(JSON.stringify(Pairs.ends(p.paths)));
  }
  assert.deepStrictEqual(Pairs.generate(CONFIG.sizes[size], 42), Pairs.generate(CONFIG.sizes[size], 42), `${size}: same seed, same puzzle`);
  assert(Pairs.generate(CONFIG.sizes[size], 1, 0).fallback);
  console.log(`${size}: ${PER_LEVEL} puzzles OK, ${seen.size} different, slowest ${slowest.toFixed(0)} ms`);
}
