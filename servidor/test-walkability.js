#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const MAPS_DIR = path.join(__dirname, 'mapas');
const TOTAL = 290;

function loadMapFile(n) {
  const p = path.join(MAPS_DIR, `mapa_${n}.json`);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8'))[n]; } catch (e) { return null; }
}

function isWater(g1) {
  const WATER = [[1505,1520],[5665,5680],[13547,13562]];
  if (!g1) return false;
  return WATER.some(([lo,hi]) => g1 >= lo && g1 <= hi);
}

function buildKnownWalkable() {
  const walkableMaps = {};
  for (let n = 1; n <= TOTAL; n++) {
    const tiles = loadMapFile(n);
    if (!tiles) continue;
    const seenW = new Set();
    for (let y = 1; y <= 100; y++) for (let x = 1; x <= 100; x++) {
      const t = tiles[y] && tiles[y][x];
      if (!t || !t.graphics || !t.graphics[1]) continue;
      const g1 = t.graphics[1];
      if (!t.blocked && x !== 1 && x !== 100 && y !== 1 && y !== 100 && !isWater(g1)) seenW.add(g1);
    }
    for (const g of seenW) { walkableMaps[g] = walkableMaps[g] || new Set(); walkableMaps[g].add(n); }
  }
  const known = new Set();
  for (const [g, maps] of Object.entries(walkableMaps)) {
    if (maps.size >= 3) known.add(Number(g));
  }
  return known;
}

function fixMapB(n) {
  const known = buildKnownWalkable();
  const p = path.join(MAPS_DIR, `mapa_${n}.json`);
  if (!fs.existsSync(p)) { console.error('map file not found:', p); process.exit(2); }
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const tiles = raw[n];
  const fixes = [];
  for (let y = 2; y <= 99; y++) for (let x = 2; x <= 99; x++) {
    const t = tiles[y] && tiles[y][x];
    if (!t) continue;
    if (!t.blocked || t.tileExit) continue;
    const g = t.graphics || {};
    if (g[2] || g[3] || g[4]) continue;
    if (g[1] && known.has(g[1])) {
      fixes.push({ x, y, g1: g[1] });
      t.blocked = 0;
    }
  }
  if (fixes.length === 0) { console.log('No fixes needed'); return 0; }
  // backup
  const bak = p + `.bak.${Date.now()}`;
  fs.copyFileSync(p, bak);
  fs.writeFileSync(p, JSON.stringify(raw, null, 2), 'utf8');
  console.log(`Applied ${fixes.length} fixes to mapa_${n}.json (backup: ${path.basename(bak)})`);
  return fixes.length;
}

function usage() {
  console.log('Usage: node test-walkability.js <mapNum> [--fix-b]');
}

const args = process.argv.slice(2);
if (args.length < 1) { usage(); process.exit(1); }
const mapNum = Number(args[0]) || 1;
const doFixB = args.includes('--fix-b');
if (doFixB) {
  const n = fixMapB(mapNum);
  process.exit(n > 0 ? 0 : 0);
} else {
  console.log('No action specified. Use --fix-b to modify files.');
  process.exit(0);
}
