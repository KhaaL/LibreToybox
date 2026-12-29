#!/usr/bin/env node
// Guards the conventions that have historically drifted (see AUDIT.md / the
// 2026 review): every page must carry the shared PWA scaffolding and mark its
// modal overlays as dialogs. The whole toybox is ONE PWA — a single root
// manifest.webmanifest + one root sw.js — so this checks that every page links
// the shared manifest and sets a theme-color, and that the single root worker
// exists once (not a per-directory worker). It also keeps copied shared code
// blocks identical across games (see SHARED_START below). Dependency-free, in
// the spirit of check-links.js. Run over every page (index.html plus */index.html).
'use strict';

const fs = require('fs');
const path = require('path');

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node scripts/check-design.js <game/index.html> ...');
  process.exit(1);
}

let errors = 0;

// Code shared between games is copied into each file, because every game is
// one self-contained index.html. Each copy sits between
//   /* ===== shared:<name> v<N> =====   and   /* ===== end shared:<name> v<N> ===== */
// and every copy of a name must match line for line (indentation aside), so
// a fix to one copy can't silently skip the other.
const SHARED_START = /\/\* ===== shared:([a-z0-9-]+) (v\d+) =====/g;
const sharedCopies = new Map(); // name -> [{ file, version, lines }]

// The unified service worker lives once at the repo root (scope "/"), not per
// game directory. Check it exists a single time, relative to this script.
const ROOT = path.join(__dirname, '..');
let precached = [];
if (!fs.existsSync(path.join(ROOT, 'sw.js'))) {
  console.error('sw.js: missing root service worker (the unified PWA needs one at the repo root)');
  errors++;
} else {
  // PAGES is what an install downloads, so every page has to be in it.
  const list = /const PAGES = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'));
  if (list) precached = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  else { console.error('sw.js: PAGES array not found'); errors++; }
  for (const p of precached) {
    if (!fs.existsSync(path.join(ROOT, p, 'index.html'))) {
      // One missing file makes every install and update fail.
      console.error(`sw.js: PAGES lists ${p}, which has no index.html`);
      errors++;
    }
    // An install downloads each game's picture too.
    if (p !== './' && !fs.existsSync(path.join(ROOT, p, 'icon.svg'))) {
      console.error(`sw.js: ${p} has no icon.svg`);
      errors++;
    }
  }
}

// Installing from any page must install the whole toybox, opening on the hub.
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
for (const key of ['id', 'start_url', 'scope']) {
  if (manifest[key] !== '/') { console.error(`manifest.webmanifest: ${key} must be "/"`); errors++; }
}

for (const file of files) {
  const html = fs.readFileSync(file, 'utf8');
  const fail = (msg) => { console.error(`${file}: ${msg}`); errors++; };

  // PWA scaffolding (design principle 7 / "Adding a New Game"): every page sets
  // a theme-color and links the ONE shared manifest (not a per-game blob).
  if (!/<meta\s+name="theme-color"/i.test(html)) fail('missing <meta name="theme-color">');
  if (!/<link\s+rel="manifest"[^>]*\bhref="[^"]*manifest\.webmanifest"/i.test(html)) {
    fail('missing <link rel="manifest" href="...manifest.webmanifest"> (every page must link the shared manifest)');
  }

  const dir = path.relative(ROOT, path.dirname(path.resolve(file))).split(path.sep).join('/');
  const up = dir ? '../' : '';
  for (const icon of [`rel="icon" href="${up}icon.svg"`, `rel="apple-touch-icon" href="${up}icon-ios.png"`]) {
    if (!html.includes(icon)) fail(`missing <link ${icon}>`);
  }
  if (!precached.includes(dir ? dir + '/' : './')) fail('not in the PAGES array of sw.js, so it would not be installed');
  if (!html.includes('/* ===== shared:pwa v')) fail('missing the shared:pwa block (installs and updates the toybox)');

  // Games also need the shared dialog, sound and header code, inside its markers:
  // a copy without them would escape the comparison below.
  for (const name of dir ? ['modal', 'tone', 'header-css'] : []) {
    if (!html.includes(`/* ===== shared:${name} v`)) fail(`missing the shared:${name} block`);
  }

  // One name per difficulty level, in the same order everywhere (principle 9).
  const levels = [...html.matchAll(/class="size-btn"[^>]*data-size="([^"]*)"/g)].map(l => l[1]).join(' ');
  if (levels && levels !== 'easy medium hard') fail(`levels are "${levels}", expected "easy medium hard"`);

  // Every modal overlay must expose dialog semantics (AUDIT B4). Match each
  // element carrying class="overlay" and confirm the same tag sets role="dialog".
  const TAG_RE = /<[a-z][^>]*\bclass="[^"]*\boverlay\b[^"]*"[^>]*>/gi;
  let m;
  while ((m = TAG_RE.exec(html))) {
    if (!/\brole="dialog"/.test(m[0])) {
      fail(`overlay without role="dialog": ${m[0].slice(0, 80)}...`);
    }
  }

  for (const s of html.matchAll(SHARED_START)) {
    const [, name, version] = s;
    const endMarker = `/* ===== end shared:${name} ${version} ===== */`;
    const end = html.indexOf(endMarker, s.index);
    if (end < 0) { fail(`shared:${name} ${version} has no end marker`); continue; }
    const lines = html.slice(s.index, end).split('\n').map(l => l.trim());
    if (!sharedCopies.has(name)) sharedCopies.set(name, []);
    sharedCopies.get(name).push({ file, version, lines });
  }
}

for (const [name, copies] of sharedCopies) {
  const [first, ...rest] = copies;
  for (const other of rest) {
    if (other.version !== first.version) {
      console.error(`shared:${name}: ${first.file} has ${first.version}, ${other.file} has ${other.version}`);
      errors++;
      continue;
    }
    const at = first.lines.findIndex((l, i) => l !== other.lines[i]);
    if (at >= 0 || first.lines.length !== other.lines.length) {
      const line = at >= 0 ? at : Math.min(first.lines.length, other.lines.length);
      console.error(`shared:${name} ${first.version}: ${other.file} differs from ${first.file} at block line ${line + 1}`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`\n${errors} design-convention issue(s) found.`);
  process.exit(1);
}
console.log(`Design conventions OK across ${files.length} game file(s).`);
